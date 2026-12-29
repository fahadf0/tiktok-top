"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/components/action-form";
import { asLocale, href, safeNext } from "@/lib/i18n";
import { parseUsername } from "@/lib/tiktok-url";
import { toMinor } from "@/lib/money";
import { auth } from "@/server/auth";
import { env } from "@/server/env";
import { mailEnabled } from "@/server/mail";
import { createOrder, type OrderError } from "@/server/orders";
import { startCheckout } from "@/server/payments";
import { allow, clientIp } from "@/server/rate-limit";
import { currentUser } from "@/server/session";
import { disconnect, resolveInput } from "@/server/tiktok";

const text = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
const localeOf = (d: FormData) => asLocale(text(d, "locale"));
const fail = (ar: string, en: string): ActionResult => ({ ok: false, ar, en });
const slowDown = fail("محاولات كثيرة. انتظر قليلاً ثم حاول مجدداً.", "Too many attempts. Wait a little and try again.");

function authFailure(e: unknown, ar: string, en: string): ActionResult {
  if (!(e instanceof APIError)) throw e;
  if (e.status === "TOO_MANY_REQUESTS") return slowDown;
  if (e.body?.code === "ACCOUNT_DISABLED") return fail("هذا الحساب موقوف. تواصل مع الدعم.", "This account is disabled. Contact support.");
  return fail(ar, en);
}

export async function signIn(_: ActionResult, d: FormData): Promise<ActionResult> {
  const locale = localeOf(d);
  const email = text(d, "email").toLowerCase();
  if (!(await allow("login-ip", await clientIp(), 30, 600)) || !(await allow("login", email, 10, 600))) return slowDown;
  try {
    await auth().api.signInEmail({ body: { email, password: String(d.get("password") ?? "") }, headers: await headers() });
  } catch (e) {
    return authFailure(e, "البريد أو كلمة المرور غير صحيحة.", "The email or password is wrong.");
  }
  redirect(safeNext(text(d, "next"), href(locale, "/orders")));
}

export async function register(_: ActionResult, d: FormData): Promise<ActionResult> {
  const locale = localeOf(d);
  const parsed = z
    .object({ name: z.string().min(2).max(80), email: z.email().max(200), password: z.string().min(10).max(128) })
    .safeParse({ name: text(d, "name"), email: text(d, "email").toLowerCase(), password: String(d.get("password") ?? "") });
  if (!parsed.success)
    return fail("تحقق من الاسم والبريد، واختر كلمة مرور من 10 أحرف على الأقل.", "Check the name and email, and use a password of at least 10 characters.");
  if (!(await allow("register", await clientIp(), 10, 3600))) return slowDown;
  try {
    await auth().api.signUpEmail({ body: parsed.data, headers: await headers() });
  } catch (e) {
    return authFailure(e, "تعذر إنشاء الحساب. إن كان لديك حساب بهذا البريد فسجّل الدخول.", "The account could not be created. If you already have one with this email, sign in.");
  }
  redirect(safeNext(text(d, "next"), href(locale, "/orders")));
}

export async function signOut(d: FormData) {
  await auth().api.signOut({ headers: await headers() });
  redirect(href(localeOf(d), "/"));
}

export async function forgotPassword(_: ActionResult, d: FormData): Promise<ActionResult> {
  if (!mailEnabled()) return fail("استعادة كلمة المرور غير مفعلة. تواصل مع الدعم.", "Password reset is not enabled. Contact support.");
  const email = text(d, "email").toLowerCase();
  if (!(await allow("forgot", email, 3, 3600)) || !(await allow("forgot-ip", await clientIp(), 10, 3600))) return slowDown;
  try {
    await auth().api.requestPasswordReset({ body: { email, redirectTo: `${env().APP_URL}${href(localeOf(d), "/reset")}` }, headers: await headers() });
  } catch (e) {
    if (!(e instanceof APIError)) throw e;
  }
  return { ok: true, ar: "إن كان البريد مسجلاً لدينا فسيصلك رابط خلال دقائق.", en: "If that email has an account, a link will arrive within minutes." };
}

export async function resetPassword(_: ActionResult, d: FormData): Promise<ActionResult> {
  try {
    await auth().api.resetPassword({ body: { token: text(d, "token"), newPassword: String(d.get("password") ?? "") }, headers: await headers() });
  } catch (e) {
    return authFailure(e, "الرابط منتهٍ أو كلمة المرور أقصر من 10 أحرف.", "The link has expired, or the password is shorter than 10 characters.");
  }
  redirect(href(localeOf(d), "/login"));
}

export async function searchAccount(_: ActionResult, d: FormData): Promise<ActionResult> {
  if (!(await allow("search", await clientIp(), 30, 60))) return slowDown;
  const found = await resolveInput(text(d, "q"));
  if (!found) return fail("اكتب اسم مستخدم مثل ‎@name‎ أو الصق رابطاً من TikTok.", "Enter a username like @name, or paste a TikTok link.");
  const post = found.post ? `?post=${encodeURIComponent(found.post.url)}` : "";
  redirect(href(localeOf(d), `/account/${found.username}${post}`));
}

/** Checks a pasted post link against the account being viewed, then opens the order form. */
export async function choosePost(_: ActionResult, d: FormData): Promise<ActionResult> {
  if (!(await allow("search", await clientIp(), 30, 60))) return slowDown;
  const username = parseUsername(text(d, "username"));
  const found = await resolveInput(text(d, "post"));
  if (!found?.post) return fail("هذا ليس رابط منشور على TikTok.", "That is not a link to a TikTok post.");
  if (found.username !== username) return fail(`هذا المنشور يعود إلى ‎@${found.username}‎ وليس لهذا الحساب.`, `That post belongs to @${found.username}, not this account.`);
  redirect(href(localeOf(d), `/account/${username}?post=${encodeURIComponent(found.post.url)}`));
}

export async function disconnectTikTok(d: FormData) {
  const user = await currentUser();
  if (user) await disconnect(user.id);
  redirect(href(localeOf(d), "/connect"));
}

const ORDER_ERRORS: Record<OrderError, ActionResult> = {
  service: fail("هذه الخدمة لم تعد متاحة.", "This service is no longer available."),
  quantity: fail("الكمية خارج الحدود المسموحة.", "The quantity is outside the allowed range."),
  budget: fail("الميزانية خارج الحدود المسموحة.", "The budget is outside the allowed range."),
  total: fail("إجمالي الطلب خارج الحد المسموح.", "The order total is outside the allowed range."),
  post: fail("أضف رابط منشور صحيحاً.", "Add a valid post link."),
  postOwner: fail("المنشور لا يعود إلى هذا الحساب.", "The post does not belong to this account."),
  adCode: fail("أضف رمز الإعلان للمنشور.", "Add the ad code for the post."),
  priceChanged: fail("تغيّر السعر منذ فتحت الصفحة. حدّث الصفحة وراجع الإجمالي.", "The price changed since you opened this page. Reload and check the total."),
};

export async function placeOrder(_: ActionResult, d: FormData): Promise<ActionResult> {
  const locale = localeOf(d);
  const user = await currentUser();
  if (!user) return fail("انتهت جلستك. سجّل الدخول ثم أعد المحاولة.", "Your session ended. Sign in and try again.");
  const username = parseUsername(text(d, "username"));
  if (!username) return fail("اسم المستخدم غير صحيح.", "The username is not valid.");
  const submissionKey = text(d, "submissionKey");
  if (!z.uuid().safeParse(submissionKey).success) return fail("حدّث الصفحة وأعد المحاولة.", "Reload the page and try again.");
  if (d.get("agree") !== "on") return fail("وافق على الشروط للمتابعة.", "Agree to the terms to continue.");
  if (!(await allow("order", user.id, 20, 3600))) return slowDown;

  const post = text(d, "post");
  const resolved = post ? await resolveInput(post) : null;
  if (post && !resolved?.post) return ORDER_ERRORS.post;
  const budget = text(d, "budget") ? toMinor(text(d, "budget"), env().CURRENCY) : 0;
  if (budget === null) return ORDER_ERRORS.budget;

  const result = await createOrder({
    userId: user.id,
    submissionKey,
    serviceSlug: text(d, "service"),
    tiktokUsername: username,
    postUrl: resolved?.post?.url,
    adCode: text(d, "adCode").slice(0, 300),
    notes: text(d, "notes").slice(0, 1000),
    quantity: Number(text(d, "quantity")),
    budget,
    expectedTotal: Number(text(d, "expectedTotal")),
  });
  if (!result.ok) return ORDER_ERRORS[result.error];
  redirect(href(locale, `/orders/${result.number}`));
}

export async function pay(_: ActionResult, d: FormData): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return fail("انتهت جلستك. سجّل الدخول ثم أعد المحاولة.", "Your session ended. Sign in and try again.");
  if (!(await allow("pay", user.id, 20, 3600))) return slowDown;
  const result = await startCheckout(text(d, "number"), user.id, localeOf(d) === "en" ? "/en" : "");
  if (!result.ok)
    return result.error === "notPayable"
      ? fail("هذا الطلب لا ينتظر الدفع. حدّث الصفحة لرؤية حالته.", "This order is not awaiting payment. Reload to see its status.")
      : fail("تعذر فتح صفحة الدفع. لم يُخصم أي مبلغ، حاول بعد قليل.", "The payment page could not be opened. Nothing was charged; try again shortly.");
  redirect(result.url);
}
