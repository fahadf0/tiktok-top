import Link from "next/link";
import { ActionForm, SubmitButton, type FormAction } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import type { Locale } from "@/lib/i18n";

type FieldSpec = { name: string; label: string; type: string; autoComplete: string; minLength?: number; hint?: string };

export function AuthPage(p: {
  locale: Locale;
  title: string;
  submit: string;
  action: FormAction;
  fields: FieldSpec[];
  hidden?: Record<string, string>;
  links?: { href: string; label: string }[];
}) {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold">{p.title}</h1>
      <Card className="mt-6">
        <ActionForm action={p.action} locale={p.locale} className="space-y-4">
          {Object.entries({ locale: p.locale, ...p.hidden }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {p.fields.map(({ label, hint, ...f }) => (
            <Field key={f.name} label={label} hint={hint}><Input {...f} required dir={f.type === "text" ? "auto" : "ltr"} /></Field>
          ))}
          <SubmitButton className="w-full">{p.submit}</SubmitButton>
        </ActionForm>
      </Card>
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {p.links?.map((l) => <Link key={l.href} href={l.href} className="text-teal underline">{l.label}</Link>)}
      </p>
    </div>
  );
}
