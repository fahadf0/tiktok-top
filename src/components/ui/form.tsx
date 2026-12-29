import { cn } from "@/lib/utils";

const field =
  "w-full rounded-md border border-line bg-surface px-3.5 text-base placeholder:text-muted/70 disabled:bg-paper disabled:text-muted";

export const Input = ({ className, ...p }: React.ComponentProps<"input">) => <input className={cn(field, "h-11", className)} {...p} />;
export const Textarea = ({ className, ...p }: React.ComponentProps<"textarea">) => (
  <textarea className={cn(field, "min-h-24 py-2.5", className)} {...p} />
);
export const Select = ({ className, ...p }: React.ComponentProps<"select">) => <select className={cn(field, "h-11", className)} {...p} />;

export function Field({ label, hint, children, className }: { label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-sm text-muted">{hint}</span>}
    </label>
  );
}
