"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";

export type ActionResult = { ok: boolean; ar: string; en: string } | null;
export type FormAction = (prev: ActionResult, data: FormData) => Promise<ActionResult>;

type ButtonProps = React.ComponentProps<typeof Button>;

export function SubmitButton({ children, ...props }: ButtonProps) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled} aria-busy={pending}>
      {children}
    </Button>
  );
}

/** Asks once more in place. The armed state times out, so a stray click later is harmless. */
export function ConfirmButton({ children, confirm, ...props }: ButtonProps & { confirm: string }) {
  const { pending } = useFormStatus();
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(t);
  }, [armed]);
  return armed ? (
    <Button key="yes" type="submit" {...props} variant="accent" disabled={pending}>{confirm}</Button>
  ) : (
    <Button key="ask" {...props} type="button" onClick={() => setArmed(true)} disabled={pending || props.disabled}>{children}</Button>
  );
}

export function ActionForm({
  action,
  locale,
  children,
  className,
}: {
  action: FormAction;
  locale: Locale;
  children: React.ReactNode;
  className?: string;
}) {
  const [result, run] = useActionState(action, null);
  return (
    <form
      className={className}
      // React resets the form after an action; keep what the person typed.
      action={run}
      onReset={(e) => e.preventDefault()}
    >
      {children}
      <p role="status" className={result ? `mt-2 text-sm ${result.ok ? "text-teal" : "text-rose-dark"}` : "sr-only"}>
        {result ? result[locale] : ""}
      </p>
    </form>
  );
}
