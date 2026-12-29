import { translator, type Locale } from "@/lib/i18n";

type Section = { title: string; body: string };

export function Legal({ locale, title, sections }: { locale: Locale; title: string; sections: Section[] }) {
  const t = translator(locale);
  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-muted">{t("آخر تحديث: ديسمبر 2026", "Last updated: December 2026")}</p>
      {sections.map((s) => (
        <section key={s.title} className="mt-8">
          <h2 className="text-lg font-semibold">{s.title}</h2>
          <p className="mt-2 leading-loose whitespace-pre-line">{s.body}</p>
        </section>
      ))}
    </article>
  );
}
