"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import type { Locale } from "@/lib/i18n";

function Switch({ locale }: { locale: Locale }) {
  const path = usePathname();
  const query = useSearchParams().toString();
  const base = path.replace(/^\/(en|ar)(?=\/|$)/, "") || "/";
  const target = locale === "ar" ? (base === "/" ? "/en" : `/en${base}`) : base;
  const other = locale === "ar" ? "en" : "ar";
  // A full page load, because lang and dir sit on <html>.
  return (
    <a href={query ? `${target}?${query}` : target} hrefLang={other} lang={other} className="rounded-md px-2.5 py-2 text-sm hover:bg-white/10">
      {locale === "ar" ? "English" : "العربية"}
    </a>
  );
}

export const LocaleSwitch = (p: { locale: Locale }) => (
  <Suspense>
    <Switch {...p} />
  </Suspense>
);
