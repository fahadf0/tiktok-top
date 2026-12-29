import { formatNumber, type Locale } from "@/lib/i18n";

const NAMES: Record<string, [string, string]> = {
  spend: ["المصروف", "Spend"],
  impressions: ["مرات الظهور", "Impressions"],
  reach: ["الوصول", "Reach"],
  video_play_actions: ["مشاهدات الفيديو", "Video views"],
  clicks: ["النقرات", "Clicks"],
};

export function Metrics({ data, locale }: { data: unknown; locale: Locale }) {
  if (!data || typeof data !== "object") return null;
  const m = data as Record<string, unknown>;
  const rows = Object.entries(NAMES).filter(([k]) => m[k] != null && Number.isFinite(Number(m[k])));
  if (rows.length === 0) return null;
  return (
    <div>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {rows.map(([k, [ar, en]]) => (
          <div key={k}>
            <dt className="text-sm text-muted">{locale === "ar" ? ar : en}</dt>
            <dd className="font-display text-xl font-bold">{formatNumber(Number(m[k]), locale)}</dd>
          </div>
        ))}
      </dl>
      {typeof m.from === "string" && (
        <p className="mt-3 text-sm text-muted">{locale === "ar" ? "الفترة:" : "Period:"} <bdi dir="ltr">{m.from} – {String(m.to)}</bdi></p>
      )}
    </div>
  );
}
