import { parsePost, parseUsername, profileUrl, shortLink, type ParsedPost } from "@/lib/tiktok-url";
import type { TikTokConnection } from "@/generated/prisma/client";
import { ApiError, callApi, logApi } from "./api-log";
import { decrypt, encrypt } from "./crypto";
import { db } from "./db";
import { env } from "./env";

const OPEN_API = "https://open.tiktokapis.com/v2";
export const SCOPES = "user.info.basic,user.info.profile,user.info.stats,video.list";

type OEmbed = { title?: string; author_name?: string; author_url?: string; thumbnail_url?: string };
export type Lookup<D> = { state: "found"; data: D } | { state: "missing" } | { state: "unavailable" };

/** Official, public, no account needed. Cached for ten minutes. */
async function oembed(url: string): Promise<Lookup<OEmbed>> {
  const target = `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`;
  try {
    const res = await fetch(target, { signal: AbortSignal.timeout(6000), next: { revalidate: 600 } });
    if (res.status === 400 || res.status === 404) return { state: "missing" };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as OEmbed & { status_msg?: string };
    // TikTok can answer 200 with only an error message for links it cannot embed.
    return data.author_url || data.author_name ? { state: "found", data } : { state: "missing" };
  } catch (e) {
    await logApi({ provider: "tiktok", operation: "oembed", url: target, ok: false, error: e instanceof Error ? e.message : "failed" });
    return { state: "unavailable" };
  }
}

export async function publicProfile(username: string): Promise<Lookup<{ name: string }>> {
  const r = await oembed(profileUrl(username));
  return r.state === "found" ? { state: "found", data: { name: r.data.author_name || username } } : r;
}

export async function publicPost(post: ParsedPost): Promise<Lookup<{ title: string; thumbnail: string | null }>> {
  const r = await oembed(post.url);
  if (r.state !== "found") return r;
  return { state: "found", data: { title: r.data.title ?? "", thumbnail: tiktokImage(r.data.thumbnail_url) } };
}

function tiktokImage(url: string | undefined): string | null {
  return url && /^https:\/\//.test(url) ? url : null;
}

/** Follows one redirect from a TikTok share link; the target must itself be a TikTok link. */
async function expand(input: string): Promise<string> {
  const link = shortLink(input);
  if (!link) return input;
  try {
    const res = await fetch(link, { redirect: "manual", signal: AbortSignal.timeout(6000), cache: "no-store" });
    return res.headers.get("location") ?? input;
  } catch {
    return input;
  }
}

export async function resolveInput(input: string): Promise<{ username: string; post: ParsedPost | null } | null> {
  const text = await expand(input.slice(0, 500));
  const post = parsePost(text);
  if (post) return { username: post.username, post };
  const username = parseUsername(text);
  return username ? { username, post: null } : null;
}

// --- Login Kit and Display API: the account owner's own data, with consent ---

export const loginKitEnabled = () => Boolean(env().TIKTOK_CLIENT_KEY && env().TIKTOK_CLIENT_SECRET);
export const redirectUri = () => `${env().APP_URL}/api/tiktok/callback`;

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_expires_in?: number;
  open_id?: string;
  scope?: string;
  error?: string;
  error_description?: string;
};

async function token(operation: string, form: Record<string, string>) {
  const e = env();
  const r = await callApi<TokenResponse>({
    provider: "tiktok",
    operation,
    method: "POST",
    url: `${OPEN_API}/oauth/token/`,
    form: { client_key: e.TIKTOK_CLIENT_KEY!, client_secret: e.TIKTOK_CLIENT_SECRET!, ...form },
  });
  if (r.error || !r.access_token || !r.refresh_token || !r.open_id) throw new ApiError(r.error_description ?? r.error ?? "No token", false);
  const now = Date.now();
  return {
    openId: r.open_id,
    scope: r.scope ?? "",
    accessTokenEnc: encrypt(r.access_token),
    refreshTokenEnc: encrypt(r.refresh_token),
    accessExpiresAt: new Date(now + (r.expires_in ?? 86_400) * 1000),
    refreshExpiresAt: new Date(now + (r.refresh_expires_in ?? 31_536_000) * 1000),
  };
}

export async function connect(userId: string, code: string) {
  const data = await token("oauth.token", { grant_type: "authorization_code", code, redirect_uri: redirectUri() });
  await db.tikTokConnection.upsert({ where: { userId }, create: { userId, ...data }, update: { ...data, username: null } });
}

export async function disconnect(userId: string) {
  const row = await db.tikTokConnection.findUnique({ where: { userId } });
  if (!row) return;
  const e = env();
  if (loginKitEnabled())
    await callApi({
      provider: "tiktok",
      operation: "oauth.revoke",
      method: "POST",
      url: `${OPEN_API}/oauth/revoke/`,
      form: { client_key: e.TIKTOK_CLIENT_KEY!, client_secret: e.TIKTOK_CLIENT_SECRET!, token: decrypt(row.accessTokenEnc) },
    }).catch(() => undefined); // The local copy goes away either way.
  await db.tikTokConnection.delete({ where: { userId } });
}

async function accessToken(row: TikTokConnection): Promise<string> {
  if (row.accessExpiresAt.getTime() - Date.now() > 60_000) return decrypt(row.accessTokenEnc);
  const data = await token("oauth.refresh", { grant_type: "refresh_token", refresh_token: decrypt(row.refreshTokenEnc) });
  await db.tikTokConnection.update({ where: { id: row.id }, data });
  return decrypt(data.accessTokenEnc);
}

export type OwnProfile = {
  username?: string;
  display_name?: string;
  avatar_url?: string;
  bio_description?: string;
  follower_count?: number;
  likes_count?: number;
  video_count?: number;
};
export type OwnVideo = {
  id: string;
  title?: string;
  video_description?: string;
  cover_image_url?: string;
  create_time?: number;
  view_count?: number;
  like_count?: number;
  comment_count?: number;
};
type Reply<D> = { data?: D; error?: { code: string; message: string } };

function unwrap<D>(r: Reply<D>): D {
  if ((r.error && r.error.code !== "ok") || !r.data) throw new ApiError(r.error?.message || "TikTok returned no data", false);
  return r.data;
}

export async function ownAccount(userId: string): Promise<{ profile: OwnProfile; videos: OwnVideo[] } | null> {
  const row = await db.tikTokConnection.findUnique({ where: { userId } });
  if (!row || !loginKitEnabled() || row.refreshExpiresAt < new Date()) return null;
  try {
    const headers = { authorization: `Bearer ${await accessToken(row)}` };
    const has = (s: string) => row.scope.split(",").includes(s);
    const fields = [
      "display_name,avatar_url",
      has("user.info.profile") && "username,bio_description",
      has("user.info.stats") && "follower_count,likes_count,video_count",
    ].filter(Boolean);
    const [info, list] = await Promise.all([
      callApi<Reply<{ user: OwnProfile }>>({ provider: "tiktok", operation: "user.info", url: `${OPEN_API}/user/info/?fields=${fields.join(",")}`, headers }),
      has("video.list")
        ? callApi<Reply<{ videos?: OwnVideo[] }>>({
            provider: "tiktok",
            operation: "video.list",
            method: "POST",
            url: `${OPEN_API}/video/list/?fields=id,title,video_description,cover_image_url,create_time,view_count,like_count,comment_count`,
            headers,
            json: { max_count: 20 },
          })
        : null,
    ]);
    const profile = unwrap(info).user;
    const username = profile.username?.toLowerCase();
    if (username && username !== row.username) await db.tikTokConnection.update({ where: { id: row.id }, data: { username } });
    return { profile: { ...profile, username }, videos: list ? (unwrap(list).videos ?? []) : [] };
  } catch (e) {
    if (e instanceof ApiError) return null;
    throw e;
  }
}
