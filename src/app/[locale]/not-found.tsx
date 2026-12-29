"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NotFound() {
  const en = /^\/en(\/|$)/.test(usePathname());
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">{en ? "This page does not exist" : "هذه الصفحة غير موجودة"}</h1>
      <Link href={en ? "/en" : "/"} className="mt-4 inline-block text-teal underline">{en ? "Go to the home page" : "العودة إلى الرئيسية"}</Link>
    </div>
  );
}
