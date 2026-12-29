import { NextResponse, type NextRequest } from "next/server";

function csp(nonce: string, dev: boolean, https: boolean): string {
  return [
    "default-src 'self'",
    // strict-dynamic lets our own code load TikTok's official embed.js.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://*.tiktokcdn.com https://*.tiktokcdn-us.com https://*.ttwstatic.com",
    // Covers come from TikTok's changing CDN hosts.
    "img-src 'self' data: https:",
    "font-src 'self'",
    `connect-src 'self' https://www.tiktok.com${dev ? " ws:" : ""}`,
    "frame-src https://www.tiktok.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  const { pathname } = url;
  // Arabic has one address per page: without a prefix.
  if (pathname === "/ar" || pathname.startsWith("/ar/")) {
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  const nonce = btoa(crypto.randomUUID());
  const policy = csp(nonce, process.env.NODE_ENV === "development", (process.env.APP_URL ?? "").startsWith("https://") || Boolean(process.env.VERCEL));
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", policy);

  const english = pathname === "/en" || pathname.startsWith("/en/");
  if (!english) url.pathname = `/ar${pathname === "/" ? "" : pathname}`;
  const response = english ? NextResponse.next({ request: { headers } }) : NextResponse.rewrite(url, { request: { headers } });
  response.headers.set("content-security-policy", policy);
  return response;
}

export const config = { matcher: ["/((?!api/|_next/|favicon.ico|icon.svg|robots.txt|sitemap.xml).*)"] };
