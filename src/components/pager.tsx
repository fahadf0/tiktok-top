import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";

export const PAGE_SIZE = 25;
export const pageOf = (v?: string) => Math.min(Math.max(1, Math.trunc(Number(v)) || 1), 10_000);

export function Pager({ page, total, path, query, locale }: { page: number; total: number; path: string; query: Record<string, string | undefined>; locale: Locale }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pages === 1) return null;
  const to = (p: number) => {
    const q = new URLSearchParams(Object.entries({ ...query, page: String(p) }).filter((e): e is [string, string] => Boolean(e[1])));
    return `${path}?${q}`;
  };
  const ar = locale === "ar";
  return (
    <nav className="flex items-center gap-3 text-sm" aria-label={ar ? "الصفحات" : "Pages"}>
      {page > 1 && <Button asChild size="sm" variant="outline"><Link href={to(page - 1)}>{ar ? "السابق" : "Previous"}</Link></Button>}
      <span>{ar ? `صفحة ${page} من ${pages}` : `Page ${page} of ${pages}`}</span>
      {page < pages && <Button asChild size="sm" variant="outline"><Link href={to(page + 1)}>{ar ? "التالي" : "Next"}</Link></Button>}
    </nav>
  );
}
