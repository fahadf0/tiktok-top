const THREE_DECIMALS = new Set(["BHD", "KWD", "OMR", "JOD"]);

export function decimalsOf(currency: string): 2 | 3 {
  return THREE_DECIMALS.has(currency) ? 3 : 2;
}

/** 12345 minor SAR -> "123.45". Integer maths only, so no float drift. */
export function toMajorString(minor: number, currency: string): string {
  const d = decimalsOf(currency);
  const sign = minor < 0 ? "-" : "";
  const digits = Math.abs(minor).toString().padStart(d + 1, "0");
  return `${sign}${digits.slice(0, -d)}.${digits.slice(-d)}`;
}

/** Parses "1,250.5" into minor units. Returns null when it is not a valid amount. */
export function toMinor(input: string | number, currency: string): number | null {
  const d = decimalsOf(currency);
  const text = String(input).trim().replace(/,/g, "");
  const m = /^(\d{1,9})(?:\.(\d+))?$/.exec(text);
  if (!m) return null;
  const frac = m[2] ?? "";
  if (frac.length > d && /[1-9]/.test(frac.slice(d))) return null;
  const value = Number(m[1]) * 10 ** d + Number(frac.slice(0, d).padEnd(d, "0") || 0);
  return Number.isSafeInteger(value) && value <= 2_000_000_000 ? value : null;
}

export function formatMoney(minor: number, currency: string, locale: "ar" | "en"): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-u-nu-latn" : "en", {
    style: "currency",
    currency,
    minimumFractionDigits: minor % 10 ** decimalsOf(currency) === 0 ? 0 : decimalsOf(currency),
    maximumFractionDigits: decimalsOf(currency),
  }).format(Number(toMajorString(minor, currency)));
}
