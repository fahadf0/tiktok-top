import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { asLocale, href } from "@/lib/i18n";
import { env } from "@/server/env";
import { currentUser } from "@/server/session";
import { loginKitEnabled, redirectUri, SCOPES } from "@/server/tiktok";

export async function GET(request: NextRequest) {
  const locale = asLocale(request.nextUrl.searchParams.get("locale") ?? "ar");
  const user = await currentUser();
  if (!user || !loginKitEnabled()) return NextResponse.redirect(`${env().APP_URL}${href(locale, "/connect")}`);
  const state = randomBytes(24).toString("base64url");
  const url = new URL("https://www.tiktok.com/v2/auth/authorize/");
  url.search = new URLSearchParams({
    client_key: env().TIKTOK_CLIENT_KEY!,
    scope: SCOPES,
    response_type: "code",
    redirect_uri: redirectUri(),
    state,
  }).toString();
  const response = NextResponse.redirect(url);
  response.cookies.set("tiktok_oauth", `${state}.${user.id}.${locale}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: env().APP_URL.startsWith("https://"),
    path: "/api/tiktok",
    maxAge: 600,
  });
  return response;
}
