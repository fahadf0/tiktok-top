import type { FulfillmentState, OrderStatus, PaymentStatus, Role, ServiceCategory } from "@/generated/prisma/enums";
import type { Tone } from "@/components/ui/card";

type Label = { ar: string; en: string };

export const ORDER_STATUS: Record<OrderStatus, Label & { tone: Tone }> = {
  PENDING_PAYMENT: { ar: "بانتظار الدفع", en: "Awaiting payment", tone: "warn" },
  PAID: { ar: "مدفوع", en: "Paid", tone: "info" },
  IN_PROGRESS: { ar: "قيد التنفيذ", en: "In progress", tone: "info" },
  COMPLETED: { ar: "مكتمل", en: "Completed", tone: "good" },
  PAUSED: { ar: "متوقف", en: "Stopped", tone: "neutral" },
  REFUNDED: { ar: "مسترد", en: "Refunded", tone: "bad" },
};

export const FULFILLMENT: Record<FulfillmentState, Label & { tone: Tone }> = {
  QUEUED: { ar: "بانتظار الإرسال", en: "Waiting", tone: "warn" },
  SENDING: { ar: "جارٍ الإرسال", en: "Sending", tone: "info" },
  SENT: { ar: "أُرسل", en: "Sent", tone: "good" },
  FAILED: { ar: "فشل الإرسال", en: "Failed", tone: "bad" },
  UNKNOWN: { ar: "نتيجة غير مؤكدة", en: "Outcome unknown", tone: "bad" },
  CANCELLED: { ar: "ملغى", en: "Cancelled", tone: "neutral" },
};

export const PAYMENT: Record<PaymentStatus, Label & { tone: Tone }> = {
  INITIATED: { ar: "لم يكتمل", en: "Started", tone: "warn" },
  CAPTURED: { ar: "تم الدفع", en: "Captured", tone: "good" },
  FAILED: { ar: "فشل", en: "Failed", tone: "bad" },
  REFUND_PENDING: { ar: "استرداد قيد المعالجة", en: "Refund pending", tone: "warn" },
  REFUNDED: { ar: "مسترد", en: "Refunded", tone: "neutral" },
};

export const CATEGORY: Record<ServiceCategory, Label> = {
  VIEWS: { ar: "الترويج للمشاهدات", en: "View promotion" },
  REACH: { ar: "حملات زيادة الوصول", en: "Reach campaigns" },
  CONTENT: { ar: "التسويق والترويج للمحتوى", en: "Content marketing" },
  ADS: { ar: "إدارة الحملات الإعلانية", en: "Ad management" },
  INFLUENCER: { ar: "التسويق عبر المؤثرين", en: "Influencer marketing" },
  ANALYTICS: { ar: "تحليل الحسابات والتفاعل", en: "Account analytics" },
};

export const ROLE: Record<Role, Label> = {
  CUSTOMER: { ar: "عميل", en: "Customer" },
  SUPPORT: { ar: "دعم", en: "Support" },
  ADMIN: { ar: "مدير", en: "Admin" },
};
