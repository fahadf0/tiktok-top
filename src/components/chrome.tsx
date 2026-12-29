import { Menu } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/actions/account";
import { href, translator, type Locale } from "@/lib/i18n";
import { LocaleSwitch } from "./locale-switch";

export function Mark({ brand }: { brand: string }) {
  return (
    <span className="flex items-center gap-2.5 font-display text-lg font-bold">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" width={32} height={32} className="rounded-md ring-1 ring-white/15" />
      {brand}
    </span>
  );
}

const link = "rounded-md px-3 py-2 text-sm hover:bg-white/10";

export function Header({ locale, brand, user }: { locale: Locale; brand: string; user: { name: string; staff: boolean } | null }) {
  const t = translator(locale);
  const items = (
    <>
      <Link className={link} href={href(locale, "/services")}>{t("الخدمات", "Services")}</Link>
      {user && <Link className={link} href={href(locale, "/orders")}>{t("طلباتي", "My orders")}</Link>}
      {user?.staff && <Link className={link} href={href(locale, "/admin")}>{t("لوحة التحكم", "Dashboard")}</Link>}
      {user ? (
        <form action={signOut}>
          <input type="hidden" name="locale" value={locale} />
          <button className={`${link} w-full text-start`}>{t("خروج", "Sign out")}</button>
        </form>
      ) : (
        <>
          <Link className={link} href={href(locale, "/login")}>{t("دخول", "Sign in")}</Link>
          <Link className="rounded-md bg-white px-3.5 py-2 text-sm font-medium text-ink hover:bg-white/90" href={href(locale, "/register")}>
            {t("إنشاء حساب", "Create account")}
          </Link>
        </>
      )}
    </>
  );
  return (
    <header className="on-ink relative z-20 bg-ink text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
        <Link href={href(locale, "/")} className="me-auto"><Mark brand={brand} /></Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label={t("الرئيسية", "Main")}>{items}</nav>
        <LocaleSwitch locale={locale} />
        <details className="md:hidden">
          <summary className="grid size-10 list-none place-items-center rounded-md hover:bg-white/10" aria-label={t("القائمة", "Menu")}>
            <Menu className="size-5" />
          </summary>
          <nav className="absolute inset-x-0 top-16 flex flex-col gap-1 border-t border-white/10 bg-ink p-4">{items}</nav>
        </details>
      </div>
    </header>
  );
}

export function Footer({ locale, brand, email }: { locale: Locale; brand: string; email: string }) {
  const t = translator(locale);
  return (
    <footer className="mt-16 border-t bg-surface text-sm text-muted">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 md:flex-row md:items-start md:justify-between">
        <p className="max-w-md leading-relaxed">
          {t(
            `${brand} خدمة مستقلة وليست تابعة لـ TikTok أو معتمدة منها. TikTok علامة تجارية لمالكها.`,
            `${brand} is an independent service, not affiliated with or endorsed by TikTok. TikTok is a trademark of its owner.`,
          )}
        </p>
        <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label={t("روابط قانونية", "Legal")}>
          <Link className="hover:text-ink" href={href(locale, "/terms")}>{t("الشروط", "Terms")}</Link>
          <Link className="hover:text-ink" href={href(locale, "/privacy")}>{t("الخصوصية", "Privacy")}</Link>
          <Link className="hover:text-ink" href={href(locale, "/refunds")}>{t("الاسترداد", "Refunds")}</Link>
          {email && <a className="hover:text-ink" href={`mailto:${email}`} dir="ltr">{email}</a>}
        </nav>
      </div>
    </footer>
  );
}
