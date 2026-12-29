import "@fontsource-variable/alexandria";
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-500.css";
import "@fontsource/ibm-plex-sans-arabic/latin-400.css";
import "@fontsource/ibm-plex-sans-arabic/latin-500.css";
import "../globals.css";
import type { Metadata, Viewport } from "next";
import { Footer, Header } from "@/components/chrome";
import { asLocale, translator } from "@/lib/i18n";
import { currentUser } from "@/server/session";
import { publicSettings } from "@/server/settings";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#12131a" };

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = asLocale((await params).locale);
  const s = await publicSettings();
  const t = translator(locale);
  const brand = t(s.brandAr, s.brandEn);
  return {
    title: { default: t(`${brand} | تسويق لحسابات TikTok بإعلانات رسمية`, `${brand} | TikTok marketing with official ads`), template: `%s | ${brand}` },
    description: t(
      "روّج لمنشورات TikTok عبر الإعلانات الرسمية، مع أسعار واضحة ومتابعة لكل طلب.",
      "Promote TikTok posts through official ads, with clear prices and tracking for every order.",
    ),
    icons: { icon: "/icon.svg" },
  };
}

export default async function Layout({ children, params }: Props & { children: React.ReactNode }) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const [settings, user] = await Promise.all([publicSettings(), currentUser()]);
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <body className="flex min-h-dvh flex-col antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:p-3">{t("انتقل إلى المحتوى", "Skip to content")}</a>
        <Header locale={locale} brand={t(settings.brandAr, settings.brandEn)} user={user && { name: user.name, staff: user.role !== "CUSTOMER" }} />
        <main id="main" className="flex-1">{children}</main>
        <Footer locale={locale} brand={t(settings.brandAr, settings.brandEn)} email={settings.supportEmail} />
      </body>
    </html>
  );
}
