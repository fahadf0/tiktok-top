import type { Metadata } from "next";
import { signIn } from "@/app/actions/account";
import { AuthPage } from "@/components/auth-page";
import { asLocale, href, safeNext, translator } from "@/lib/i18n";
import { mailEnabled } from "@/server/mail";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: translator(asLocale((await params).locale))("تسجيل الدخول", "Sign in") };
}

export default async function Login({ params, searchParams }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const next = safeNext((await searchParams).next, "");
  return (
    <AuthPage
      locale={locale}
      title={t("تسجيل الدخول", "Sign in")}
      submit={t("دخول", "Sign in")}
      action={signIn}
      hidden={{ next }}
      fields={[
        { name: "email", label: t("البريد الإلكتروني", "Email"), type: "email", autoComplete: "email" },
        { name: "password", label: t("كلمة المرور", "Password"), type: "password", autoComplete: "current-password" },
      ]}
      links={[
        { href: href(locale, `/register${next ? `?next=${encodeURIComponent(next)}` : ""}`), label: t("إنشاء حساب جديد", "Create an account") },
        ...(mailEnabled() ? [{ href: href(locale, "/forgot"), label: t("نسيت كلمة المرور", "Forgot your password") }] : []),
      ]}
    />
  );
}
