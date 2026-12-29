import type { Metadata } from "next";
import { register } from "@/app/actions/account";
import { AuthPage } from "@/components/auth-page";
import { asLocale, href, safeNext, translator } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: translator(asLocale((await params).locale))("إنشاء حساب", "Create account") };
}

export default async function Register({ params, searchParams }: Props) {
  const locale = asLocale((await params).locale);
  const t = translator(locale);
  const next = safeNext((await searchParams).next, "");
  return (
    <AuthPage
      locale={locale}
      title={t("إنشاء حساب", "Create account")}
      submit={t("إنشاء الحساب", "Create account")}
      action={register}
      hidden={{ next }}
      fields={[
        { name: "name", label: t("الاسم", "Name"), type: "text", autoComplete: "name" },
        { name: "email", label: t("البريد الإلكتروني", "Email"), type: "email", autoComplete: "email" },
        { name: "password", label: t("كلمة المرور", "Password"), type: "password", autoComplete: "new-password", minLength: 10, hint: t("10 أحرف على الأقل", "At least 10 characters") },
      ]}
      links={[{ href: href(locale, `/login${next ? `?next=${encodeURIComponent(next)}` : ""}`), label: t("لدي حساب بالفعل", "I already have an account") }]}
    />
  );
}
