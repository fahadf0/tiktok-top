"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function AdminNav({ links, label }: { links: { href: string; label: string }[]; label: string }) {
  const path = usePathname();
  const active = links.reduce((best, l) => ((path === l.href || path.startsWith(`${l.href}/`)) && l.href.length > best.length ? l.href : best), "");
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto lg:flex-col">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={l.href === active ? "page" : undefined}
          className={cn("rounded-md px-3.5 py-2.5 text-sm font-medium whitespace-nowrap", l.href === active ? "bg-ink text-white" : "text-muted hover:bg-ink/5 hover:text-ink")}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
