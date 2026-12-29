import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { href, type Locale } from "@/lib/i18n";
import { auth } from "./auth";
import { db } from "./db";

/** Always re-reads the user row, so a role change or a ban applies at once. */
export const currentUser = cache(async () => {
  const session = await auth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true, disabled: true },
  });
  return user && !user.disabled ? user : null;
});

export async function requireUser(locale: Locale, next: string) {
  const user = await currentUser();
  if (!user) redirect(`${href(locale, "/login")}?next=${encodeURIComponent(next)}`);
  return user;
}

export type StaffLevel = "SUPPORT" | "ADMIN";

/** Everyone else gets a 404, so the dashboard's existence is not advertised. */
export async function requireStaff(level: StaffLevel = "SUPPORT") {
  const user = await currentUser();
  if (!user || user.role === "CUSTOMER" || (level === "ADMIN" && user.role !== "ADMIN")) notFound();
  return user;
}
