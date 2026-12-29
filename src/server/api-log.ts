import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";

const SECRET_KEY = /token|secret|authorization|password|api[_-]?key|^key$|card|cvc|cvv/i;
const PERSONAL_KEY = /^(email|phone|first_name|middle_name|last_name|ip)$/i;

/** Deep copy with secrets and personal data masked, and long strings cut. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[deep]";
  if (typeof value === "string") return value.length > 2000 ? `${value.slice(0, 2000)}…` : value;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        v != null && (SECRET_KEY.test(k) || PERSONAL_KEY.test(k)) ? "[redacted]" : redact(v, depth + 1),
      ]),
    );
  return value;
}

type Entry = {
  provider: string;
  operation: string;
  direction?: "OUT" | "IN";
  method?: string;
  url?: string;
  request?: unknown;
  response?: unknown;
  statusCode?: number;
  ok: boolean;
  error?: string;
  durationMs?: number;
  orderId?: string;
};

const json = (v: unknown) => (v == null ? undefined : (redact(v) as Prisma.InputJsonValue));

/** Logging must never break the operation it describes. */
export async function logApi(entry: Entry): Promise<void> {
  try {
    await db.apiLog.create({
      data: { ...entry, error: entry.error?.slice(0, 1000), request: json(entry.request), response: json(entry.response) },
    });
  } catch (e) {
    console.error("api log write failed", e instanceof Error ? e.message : e);
  }
}

/**
 * `ambiguous` means the request may have reached the other side. Callers that
 * create something must not retry blindly after one of these.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly ambiguous: boolean,
    readonly status?: number,
    readonly body?: unknown,
  ) {
    super(message);
  }
}

type CallOptions = {
  provider: string;
  operation: string;
  method?: "GET" | "POST";
  url: string;
  headers?: Record<string, string>;
  json?: unknown;
  form?: Record<string, string>;
  orderId?: string;
  timeoutMs?: number;
};

export async function callApi<R>(o: CallOptions): Promise<R> {
  const started = Date.now();
  const method = o.method ?? "GET";
  const base = { provider: o.provider, operation: o.operation, method, url: o.url, request: o.json ?? o.form, orderId: o.orderId };
  let status: number | undefined;
  let body: unknown;
  try {
    const res = await fetch(o.url, {
      method,
      headers: { accept: "application/json", ...(o.json ? { "content-type": "application/json" } : {}), ...o.headers },
      body: o.json ? JSON.stringify(o.json) : o.form ? new URLSearchParams(o.form) : undefined,
      signal: AbortSignal.timeout(o.timeoutMs ?? 15_000),
      redirect: "error",
      cache: "no-store",
    });
    status = res.status;
    const text = await res.text();
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      throw new ApiError(`Response is not JSON (HTTP ${status})`, status < 400 || status >= 500, status, text.slice(0, 500));
    }
    if (!res.ok) throw new ApiError(`HTTP ${status}`, status >= 500, status, body);
    await logApi({ ...base, response: body, statusCode: status, ok: true, durationMs: Date.now() - started });
    return body as R;
  } catch (e) {
    const err = e instanceof ApiError ? e : new ApiError(e instanceof Error ? `${e.name}: ${e.message}` : "Network error", true, status);
    await logApi({ ...base, response: body ?? err.body, statusCode: status, ok: false, error: err.message, durationMs: Date.now() - started });
    throw err;
  }
}
