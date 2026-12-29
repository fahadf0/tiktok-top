import type { Metadata } from "next";
import Link from "next/link";
import { disconnectTikTok } from "@/app/actions/account";
import { Button } from "@/components/ui/button";
import { Card, Notice } from "@/components/ui/card";
import { asLocale, href, translator } from "@/lib/i18n";
import { db } from "@/server/db";
import { requireUser } from "@/server/session";
import { loginKitEnabled, ownAccount } from "@/server/tiktok";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ error?: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: translator(asLocale((await params).locale))("ربط حساب TikTok", "Connect TikTok") };
}

export default async function Connect({ params, searchParams }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const user = await requireUser(locale, href(locale, "/connect"));
  const row = await db.tikTokConnection.findUnique({ where: { userId: user.id } });
  const own = row ? await ownAccount(user.id) : null;
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-2xl font-bold">{t("ربط حساب TikTok", "Connect TikTok")}</h1>
      <Card className="mt-6 space-y-4">
        {(await searchParams).error && <Notice tone="bad">{t("لم يكتمل الربط. حاول مرة أخرى.", "The connection was not completed. Try again.")}</Notice>}
        <p className="leading-relaxed text-muted">{t("نقرأ ملفك العام وإحصاءاته ومنشوراتك العامة فقط، ولا ننشر شيئاً باسمك. يمكنك إلغاء الربط في أي وقت.", "We only read your public profile, its statistics and your public posts, and never post for you. You can disconnect at any time.")}</p>
        {!loginKitEnabled() && <Notice tone="warn">{t("الربط غير متاح حالياً. يمكنك الطلب بلصق رابط المنشور.", "Connecting is not available yet. You can still order by pasting a post link.")}</Notice>}
        {own?.profile.username && <Button asChild><Link href={href(locale, `/account/${own.profile.username}`)}>{t("اعرض حسابي ومنشوراتي", "Show my account and posts")}</Link></Button>}
        {row && !own && <Notice tone="warn">{t("تعذر قراءة الحساب المربوط. أعد ربطه.", "The connected account could not be read. Connect it again.")}</Notice>}
        <div className="flex flex-wrap gap-3">
          {loginKitEnabled() && !own && <Button asChild variant="accent"><a href={`/api/tiktok/start?locale=${locale}`}>{t("المتابعة إلى TikTok", "Continue to TikTok")}</a></Button>}
          {row && (
            <form action={disconnectTikTok}><input type="hidden" name="locale" value={locale} /><Button variant="danger">{t("إلغاء الربط", "Disconnect")}</Button></form>
          )}
        </div>
      </Card>
    </div>
  );
}
