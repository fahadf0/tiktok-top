import { Badge, Empty, Table } from "@/components/ui/card";
import type { ApiLog } from "@/generated/prisma/client";
import { formatDate, translator, type Locale } from "@/lib/i18n";

export function ApiLogTable({ logs, locale }: { logs: ApiLog[]; locale: Locale }) {
  const t = translator(locale);
  if (logs.length === 0) return <Empty>{t("لا توجد عمليات مسجلة.", "No calls logged.")}</Empty>;
  return (
    <Table head={[t("العملية", "Call"), t("النتيجة", "Result"), t("المدة", "Time"), t("التاريخ", "Date"), t("المحتوى", "Content")]}>
      {logs.map((l) => (
        <tr key={l.id}>
          <td dir="ltr" className="text-start">{l.provider}<br /><span className="text-muted">{l.operation}</span></td>
          <td>
            <Badge tone={l.ok ? "good" : "bad"}>{l.ok ? t("نجاح", "OK") : t("خطأ", "Error")}{l.statusCode ? ` ${l.statusCode}` : ""}</Badge>
            {l.error && <p className="mt-1 max-w-xs text-xs break-words text-rose-dark" dir="auto">{l.error}</p>}
          </td>
          <td className="whitespace-nowrap">{l.durationMs == null ? "–" : `${l.durationMs} ms`}</td>
          <td className="whitespace-nowrap">{formatDate(l.createdAt, locale, true)}</td>
          <td>
            <details>
              <summary className="text-teal underline">{t("عرض", "Show")}</summary>
              <pre dir="ltr" className="mt-2 max-h-72 max-w-md overflow-auto rounded-md bg-paper p-3 text-start text-xs whitespace-pre-wrap">
                {JSON.stringify({ method: l.method, url: l.url, request: l.request, response: l.response }, null, 2)}
              </pre>
            </details>
          </td>
        </tr>
      ))}
    </Table>
  );
}
