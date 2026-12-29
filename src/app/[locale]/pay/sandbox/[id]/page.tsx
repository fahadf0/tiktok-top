import { notFound } from "next/navigation";
import { finishSandboxPayment } from "@/app/actions/sandbox";
import { SubmitButton } from "@/components/action-form";
import { Card, Notice } from "@/components/ui/card";
import { asLocale, href, translator } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { db } from "@/server/db";
import { env, sandboxAllowed } from "@/server/env";
import { requireUser } from "@/server/session";

export default async function SandboxPay({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const p = await params;
  const locale = asLocale(p.locale);
  const t = translator(locale);
  if (env().PAYMENT_PROVIDER !== "sandbox" || !sandboxAllowed()) notFound();
  const user = await requireUser(locale, href(locale, `/pay/sandbox/${p.id}`));
  const payment = await db.payment.findFirst({ where: { id: p.id, provider: "sandbox", order: { userId: user.id } }, include: { order: true } });
  if (!payment) notFound();
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <Card className="space-y-5 text-center">
        <Notice tone="warn">{t("صفحة دفع تجريبية. لا يُخصم أي مبلغ.", "Test payment page. No money moves.")}</Notice>
        <h1 className="font-display text-3xl font-bold">{formatMoney(payment.amount, payment.currency, locale)}</h1>
        <p className="text-muted" dir="ltr">{payment.order.number}</p>
        {[
          ["approve", t("محاكاة دفع ناجح", "Simulate success"), "accent"],
          ["decline", t("محاكاة دفع مرفوض", "Simulate a decline"), "outline"],
        ].map(([result, label, variant]) => (
          <form key={result} action={finishSandboxPayment}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={payment.id} />
            <input type="hidden" name="result" value={result} />
            <SubmitButton className="w-full" variant={variant as "accent" | "outline"}>{label}</SubmitButton>
          </form>
        ))}
      </Card>
    </div>
  );
}
