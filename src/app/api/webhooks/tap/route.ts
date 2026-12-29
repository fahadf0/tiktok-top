import { env } from "@/server/env";
import { handleTapWebhook } from "@/server/payments";

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!env().TAP_SECRET_KEY) return new Response(null, { status: 404 });
  const raw = await request.text();
  if (raw.length > 100_000) return new Response(null, { status: 413 });
  return new Response(null, { status: await handleTapWebhook(raw, request.headers.get("hashstring")) });
}
