import { NextResponse, type NextRequest } from "next/server";
import { asLocale, href } from "@/lib/i18n";
import { safeEqual } from "@/server/crypto";
import { env } from "@/server/env";
import { currentUser } from "@/server/session";
import { connect, loginKitEnabled } from "@/server/tiktok";

export async function GET(request: NextRequest) {
  const [state, userId, lang] = (request.cookies.get("tiktok_oauth")?.value ?? "").split(".");
  const page = `${env().APP_URL}${href(asLocale(lang ?? "ar"), "/connect")}`;
  const q = request.nextUrl.searchParams;
  const user = await currentUser();
  const code = q.get("code");
  let ok = false;
  if (loginKitEnabled() && user && state && user.id === userId && code && safeEqual(q.get("state") ?? "", state)) {
    ok = await connect(user.id, code).then(() => true, () => false); // Reason is in the API log.
  }
  const response = NextResponse.redirect(ok ? page : `${page}?error=1`);
  response.cookies.set("tiktok_oauth", "", { path: "/api/tiktok", maxAge: 0 });
  return response;
}
