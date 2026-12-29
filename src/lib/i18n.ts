export const locales = ["ar", "en"] as const;
export type Locale = (typeof locales)[number];

export function asLocale(value: string): Locale {
  return value === "en" ? "en" : "ar";
}

export type T = (ar: string, en: string) => string;

/** Both languages live side by side at the call site, so neither can go missing. */
export function translator(locale: Locale): T {
  return (ar, en) => (locale === "ar" ? ar : en);
}

/** Arabic is the default and has no prefix; English lives under /en. */
export function href(locale: Locale, path: string): string {
  if (locale === "ar") return path;
  return path === "/" ? "/en" : `/en${path}`;
}

/** Only same-site absolute paths survive; anything else becomes the fallback. */
export function safeNext(value: string | undefined | null, fallback: string): string {
  if (!value || !/^\/(?![/\\])[^\\\x00-\x1f]*$/.test(value)) return fallback;
  return value;
}

export function formatDate(date: Date, locale: Locale, withTime = false): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn-ca-gregory" : "en-GB", {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Riyadh",
  }).format(date);
}

export function formatNumber(n: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-u-nu-latn" : "en").format(n);
}

export function formatCompact(n: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-u-nu-latn" : "en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
}
