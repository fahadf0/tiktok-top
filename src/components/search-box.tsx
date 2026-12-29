"use client";

import { Search } from "lucide-react";
import { useActionState } from "react";
import { searchAccount } from "@/app/actions/account";
import type { Locale } from "@/lib/i18n";
import { SubmitButton } from "./action-form";

export function SearchBox({ locale }: { locale: Locale }) {
  const [result, run] = useActionState(searchAccount, null);
  const ar = locale === "ar";
  return (
    <form action={run} role="search" onReset={(e) => e.preventDefault()}>
      <input type="hidden" name="locale" value={locale} />
      <div className="offset-duo flex items-center gap-2 rounded-xl bg-white p-2 text-ink">
        <Search className="ms-2.5 size-5 shrink-0 text-muted" aria-hidden />
        <input
          name="q"
          required
          dir="auto"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-label={ar ? "اسم المستخدم أو رابط الحساب" : "Username or account link"}
          placeholder={ar ? "اسم المستخدم أو رابط الحساب" : "Username or account link"}
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none sm:text-lg"
        />
        <SubmitButton className="h-12 px-5 sm:px-7">{ar ? "ابحث" : "Search"}</SubmitButton>
      </div>
      <p role="alert" className="mt-4 min-h-6 text-sm text-white">{result && !result.ok ? result[locale] : ""}</p>
    </form>
  );
}
