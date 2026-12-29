const USERNAME = /^[a-z0-9_](?:[a-z0-9_.]{0,22}[a-z0-9_])$/;
const HOSTS = new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com"]);
const SHORT_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com"]);

export type ParsedPost = { username: string; postId: string; url: string };

function parseUrl(input: string): URL | null {
  const text = input.trim();
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (url.username || url.password || url.port) return null;
    return url;
  } catch {
    return null;
  }
}

/** Accepts "name", "@name", or a profile/post link. */
export function parseUsername(input: string): string | null {
  const text = input.trim();
  const bare = text.replace(/^@/, "").toLowerCase();
  if (USERNAME.test(bare) && !HOSTS.has(bare)) return bare;
  const url = parseUrl(text);
  if (!url || !HOSTS.has(url.hostname)) return null;
  const m = /^\/@([^/]+)/.exec(url.pathname);
  const name = m?.[1]?.toLowerCase();
  return name && USERNAME.test(name) ? name : null;
}

export function parsePost(input: string): ParsedPost | null {
  const url = parseUrl(input);
  if (!url || !HOSTS.has(url.hostname)) return null;
  const m = /^\/@([^/]+)\/(video|photo)\/(\d{8,25})\/?$/.exec(url.pathname);
  const username = m?.[1]?.toLowerCase();
  if (!m || !username || !USERNAME.test(username)) return null;
  return { username, postId: m[3]!, url: `https://www.tiktok.com/@${username}/${m[2]}/${m[3]}` };
}

/** vm.tiktok.com share links and tiktok.com/t/... need one redirect lookup. */
export function shortLink(input: string): string | null {
  const url = parseUrl(input);
  if (!url) return null;
  const short = SHORT_HOSTS.has(url.hostname) || (HOSTS.has(url.hostname) && url.pathname.startsWith("/t/"));
  return short ? `https://${url.hostname}${url.pathname}` : null;
}

export const profileUrl = (username: string) => `https://www.tiktok.com/@${username}`;
