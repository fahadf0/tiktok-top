import { cn } from "@/lib/utils";

export const Card = ({ className, ...p }: React.ComponentProps<"section">) => (
  <section className={cn("rounded-xl border bg-surface p-5 sm:p-6", className)} {...p} />
);

const tones = {
  neutral: "bg-ink/7 text-ink",
  info: "bg-cyan/20 text-teal",
  good: "bg-emerald-100 text-emerald-900",
  warn: "bg-amber-100 text-amber-900",
  bad: "bg-rose/10 text-rose-dark",
};
export type Tone = keyof typeof tones;
export const Badge = ({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) => (
  <span className={cn("inline-block rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap", tones[tone])}>{children}</span>
);

export const Notice = ({ tone = "neutral", className, ...p }: { tone?: Tone } & React.ComponentProps<"div">) => (
  <div className={cn("rounded-md px-4 py-3 text-sm leading-relaxed", tones[tone], className)} {...p} />
);

export const Table = ({ head, children }: { head: string[]; children: React.ReactNode }) => (
  <div className="overflow-x-auto rounded-xl border bg-surface">
    <table className="w-full text-sm [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_tr+tr]:border-t">
      <thead className="border-b bg-paper text-start text-muted">
        <tr>
          {head.map((h, i) => (
            <th key={i} className="px-4 py-2.5 text-start font-medium whitespace-nowrap">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-xl border border-dashed bg-surface px-6 py-12 text-center text-muted">{children}</div>
);
