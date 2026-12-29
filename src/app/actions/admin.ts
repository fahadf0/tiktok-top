"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/components/action-form";
import { OrderStatus, Role, ServiceCategory } from "@/generated/prisma/enums";
import { asLocale, href } from "@/lib/i18n";
import { toMinor } from "@/lib/money";
import { ApiError } from "@/server/api-log";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { confirmNotSent, dispatch, linkExternal, syncAll, syncOrder } from "@/server/fulfillment";
import { setStatusByStaff } from "@/server/orders";
import { reconcilePayments, refund } from "@/server/payments";
import { provider, providerChoices } from "@/server/providers";
import { requireStaff } from "@/server/session";
import { clearSetting, saveSetting } from "@/server/settings";

const text = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
const say = (ok: boolean, ar: string, en: string): ActionResult => ({ ok, ar, en });
const refresh = () => revalidatePath("/[locale]/admin", "layout");
const stale = say(false, "تغيّر الطلب منذ فتحت الصفحة. حدّثها وراجع حالته.", "The order changed since you opened this page. Reload and check it.");

export async function changeStatus(_: ActionResult, d: FormData): Promise<ActionResult> {
  const user = await requireStaff();
  const to = z.enum(OrderStatus).safeParse(text(d, "to"));
  if (!to.success) return say(false, "اختر حالة.", "Choose a status.");
  const ok = await setStatusByStaff(text(d, "orderId"), to.data, user.id, text(d, "note").slice(0, 500) || undefined);
  refresh();
  return ok ? say(true, "تغيّرت الحالة.", "Status changed.") : stale;
}

export async function linkCampaign(_: ActionResult, d: FormData): Promise<ActionResult> {
  const user = await requireStaff();
  const id = text(d, "externalId");
  if (!/^[\w.:-]{1,100}$/.test(id)) return say(false, "أدخل رقم الحملة كما يظهر لدى المزود.", "Enter the campaign ID as the provider shows it.");
  const orderId = text(d, "orderId");
  if (!(await linkExternal(orderId, id, user.id))) return stale;
  await syncOrder(orderId);
  refresh();
  return say(true, "تم ربط الحملة بالطلب.", "The campaign is linked to the order.");
}

export async function retryDispatch(_: ActionResult, d: FormData): Promise<ActionResult> {
  await requireStaff();
  const result = await dispatch(text(d, "orderId"), "FAILED");
  refresh();
  if (result === "sent") return say(true, "أُرسل الطلب.", "The order was sent.");
  if (result === "failed") return say(false, "رفض المزود الطلب مجدداً. راجع الخطأ أدناه.", "The provider refused it again. See the error below.");
  if (result === "unknown") return say(false, "لم نتأكد من النتيجة. تحقق لدى المزود قبل أي إعادة.", "The outcome is unclear. Check with the provider before any retry.");
  if (result === "manual") return say(false, "هذه القناة يدوية. اربط الحملة بعد إنشائها.", "This channel is manual. Link the campaign after creating it.");
  return stale;
}

export async function markNotSent(_: ActionResult, d: FormData): Promise<ActionResult> {
  const user = await requireStaff();
  const ok = await confirmNotSent(text(d, "orderId"), user.id);
  refresh();
  return ok ? say(true, "يمكنك الآن إعادة الإرسال.", "You can now retry.") : stale;
}

export async function syncOne(_: ActionResult, d: FormData): Promise<ActionResult> {
  await requireStaff();
  const ok = await syncOrder(text(d, "orderId"));
  refresh();
  return ok ? say(true, "تم التحديث.", "Updated.") : say(false, "تعذر التحديث. راجع الخطأ أدناه.", "Update failed. See the error below.");
}

export async function syncEverything(): Promise<ActionResult> {
  await requireStaff("ADMIN");
  const payments = await reconcilePayments();
  const r = await syncAll();
  refresh();
  return say(
    r.errors === 0,
    `أُرسل ${r.sent}، وحُدّث ${r.synced}، وفُحصت ${payments.checked} دفعة، والأخطاء ${r.errors}.`,
    `Sent ${r.sent}, updated ${r.synced}, checked ${payments.checked} payments, ${r.errors} errors.`,
  );
}

export async function refundPayment(_: ActionResult, d: FormData): Promise<ActionResult> {
  const user = await requireStaff("ADMIN");
  const result = await refund(text(d, "paymentId"), user.id);
  refresh();
  switch (result) {
    case "refunded":
      return say(true, "تم الاسترداد.", "Refunded.");
    case "pending":
      return say(true, "أُرسل طلب الاسترداد وينتظر التأكيد. إعادة الضغط آمنة ولا تكرر الاسترداد.", "The refund was requested and is waiting for confirmation. Pressing again is safe and will not refund twice.");
    case "refused":
      return say(false, "رفضت بوابة الدفع الاسترداد. راجع سجل API.", "The payment gateway refused the refund. See the API log.");
    case "blocked":
      return say(false, "لا يمكن استرداد هذه الدفعة الآن. حدّث الصفحة.", "This payment cannot be refunded right now. Reload the page.");
  }
}

const serviceSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60),
    category: z.enum(ServiceCategory),
    nameAr: z.string().min(2).max(100),
    nameEn: z.string().min(2).max(100),
    descriptionAr: z.string().min(2).max(500),
    descriptionEn: z.string().min(2).max(500),
    unitAr: z.string().min(1).max(30),
    unitEn: z.string().min(1).max(30),
    unitCost: z.number().int().min(0),
    unitPrice: z.number().int().min(0),
    minQuantity: z.number().int().min(1),
    maxQuantity: z.number().int().max(1_000_000),
    usesBudget: z.boolean(),
    minBudget: z.number().int().min(0),
    maxBudget: z.number().int().min(0),
    budgetFeeBps: z.number().int().min(0).max(10_000),
    requiresPost: z.boolean(),
    requiresAdCode: z.boolean(),
    active: z.boolean(),
    sortOrder: z.number().int().min(-10_000).max(10_000),
    provider: z.string(),
    providerServiceId: z.string().max(100).nullable(),
  })
  .refine((s) => s.minQuantity <= s.maxQuantity, { path: ["maxQuantity"] })
  .refine((s) => !s.usesBudget || (s.minBudget > 0 && s.minBudget <= s.maxBudget), { path: ["maxBudget"] })
  .refine((s) => s.unitPrice > 0 || (s.usesBudget && s.budgetFeeBps > 0), { path: ["unitPrice"] })
  .refine((s) => providerChoices().some((p) => p.id === s.provider), { path: ["provider"] });

const FIELD_NAMES: Record<string, [string, string]> = {
  slug: ["المعرّف في الرابط", "link name"],
  unitCost: ["التكلفة", "cost"],
  unitPrice: ["السعر", "price"],
  minQuantity: ["أقل كمية", "minimum quantity"],
  maxQuantity: ["أكبر كمية", "maximum quantity"],
  minBudget: ["أقل ميزانية", "minimum budget"],
  maxBudget: ["أكبر ميزانية", "maximum budget"],
  budgetFeeBps: ["رسوم الإدارة", "management fee"],
};

export async function saveService(_: ActionResult, d: FormData): Promise<ActionResult> {
  await requireStaff("ADMIN");
  const currency = env().CURRENCY;
  const money = (k: string) => (text(d, k) === "" ? 0 : (toMinor(text(d, k), currency) ?? NaN));
  const int = (k: string) => (text(d, k) === "" ? NaN : Number(text(d, k)));
  const on = (k: string) => d.get(k) === "on";
  const usesBudget = on("usesBudget");
  const parsed = serviceSchema.safeParse({
    ...Object.fromEntries(["slug", "category", "nameAr", "nameEn", "descriptionAr", "descriptionEn", "unitAr", "unitEn", "provider"].map((k) => [k, text(d, k)])),
    unitCost: money("unitCost"),
    unitPrice: money("unitPrice"),
    minQuantity: int("minQuantity"),
    maxQuantity: int("maxQuantity"),
    usesBudget,
    minBudget: usesBudget ? money("minBudget") : 0,
    maxBudget: usesBudget ? money("maxBudget") : 0,
    budgetFeeBps: usesBudget ? Math.round(Number(text(d, "budgetFee") || 0) * 100) : 0,
    requiresPost: on("requiresPost"),
    requiresAdCode: on("requiresAdCode"),
    active: on("active"),
    sortOrder: int("sortOrder"),
    providerServiceId: text(d, "providerServiceId") || null,
  });
  if (!parsed.success) {
    const key = String(parsed.error.issues[0]?.path[0] ?? "");
    const [ar, en] = FIELD_NAMES[key] ?? [key, key];
    return say(false, `تحقق من الحقل: ${ar}.`, `Check this field: ${en}.`);
  }
  const id = text(d, "id");
  try {
    if (id) await db.service.update({ where: { id }, data: parsed.data });
    else await db.service.create({ data: parsed.data });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return say(false, "المعرّف في الرابط مستخدم لخدمة أخرى.", "Another service already uses this link name.");
    throw e;
  }
  refresh();
  redirect(href(asLocale(text(d, "locale")), "/admin/services"));
}

export async function toggleService(_: ActionResult, d: FormData): Promise<ActionResult> {
  await requireStaff("ADMIN");
  const active = text(d, "active") === "true";
  await db.service.update({ where: { id: text(d, "id") }, data: { active } });
  refresh();
  return active ? say(true, "الخدمة مفعلة.", "Service enabled.") : say(true, "الخدمة معطلة.", "Service disabled.");
}

/** Hidden rather than erased: past orders still point at it. */
export async function deleteService(_: ActionResult, d: FormData): Promise<ActionResult> {
  await requireStaff("ADMIN");
  const id = text(d, "id");
  await db.service.update({ where: { id }, data: { deletedAt: new Date(), active: false, slug: `deleted-${id}` } });
  refresh();
  return say(true, "حُذفت الخدمة.", "Service deleted.");
}

export async function saveAdsKeys(_: ActionResult, d: FormData): Promise<ActionResult> {
  await requireStaff("ADMIN");
  const token = text(d, "token");
  const advertiserId = text(d, "advertiserId");
  if (advertiserId && !/^\d{5,30}$/.test(advertiserId)) return say(false, "معرّف المعلن أرقام فقط.", "The advertiser ID is digits only.");
  if (token.length > 500) return say(false, "المفتاح أطول من المتوقع.", "The key is longer than expected.");
  if (token) await saveSetting("tiktokAdsToken", token, true);
  if (advertiserId) await saveSetting("tiktokAdsAdvertiserId", advertiserId);
  refresh();
  return say(true, "حُفظت الإعدادات. اختبر الاتصال للتأكد.", "Settings saved. Test the connection to be sure.");
}

export async function clearAdsKeys(): Promise<ActionResult> {
  await requireStaff("ADMIN");
  await clearSetting("tiktokAdsToken");
  await clearSetting("tiktokAdsAdvertiserId");
  refresh();
  return say(true, "حُذف المفتاح المحفوظ.", "The saved key was removed.");
}

export async function testConnection(_: ActionResult, d: FormData): Promise<ActionResult> {
  await requireStaff("ADMIN");
  const channel = providerChoices().find((p) => p.id === text(d, "provider"));
  if (!channel?.test) return say(false, "لا يوجد اتصال لاختباره.", "There is no connection to test.");
  try {
    const r = await provider(channel.id).test!();
    const balance = r.balance == null ? "" : `${r.balance} ${r.currency ?? ""}`.trim();
    refresh();
    return say(true, `الاتصال يعمل: ${r.name}. الرصيد: ${balance || "غير متاح"}.`, `Connected: ${r.name}. Balance: ${balance || "not available"}.`);
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    refresh();
    return say(false, `فشل الاتصال: ${e.message}`, `Connection failed: ${e.message}`);
  }
}

export async function updateCustomer(_: ActionResult, d: FormData): Promise<ActionResult> {
  const me = await requireStaff("ADMIN");
  const id = text(d, "id");
  const role = z.enum(Role).safeParse(text(d, "role"));
  const disabled = d.get("disabled") === "on";
  if (!role.success) return say(false, "اختر صلاحية.", "Choose a role.");
  // You cannot lock yourself out, which also keeps at least one admin.
  if (id === me.id) return say(false, "لا يمكنك تغيير صلاحياتك أو إيقاف حسابك بنفسك.", "You cannot change your own role or disable yourself.");
  await db.$transaction([
    db.user.update({ where: { id }, data: { role: role.data, disabled } }),
    ...(disabled ? [db.session.deleteMany({ where: { userId: id } })] : []),
  ]);
  refresh();
  return say(true, "حُفظت التغييرات.", "Changes saved.");
}

export async function saveBrand(_: ActionResult, d: FormData): Promise<ActionResult> {
  await requireStaff("ADMIN");
  const parsed = z
    .object({ brandAr: z.string().min(1).max(40), brandEn: z.string().min(1).max(40), supportEmail: z.union([z.literal(""), z.email()]) })
    .safeParse({ brandAr: text(d, "brandAr"), brandEn: text(d, "brandEn"), supportEmail: text(d, "supportEmail") });
  if (!parsed.success) return say(false, "تحقق من الاسمين والبريد.", "Check both names and the email.");
  for (const [k, v] of Object.entries(parsed.data)) await saveSetting(k, v);
  revalidatePath("/", "layout");
  return say(true, "حُفظت الإعدادات.", "Settings saved.");
}
