"use client";

import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";

export default function ErrorPage() {
  const en = /^\/en(\/|$)/.test(usePathname());
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">{en ? "Something went wrong on our side" : "حدث خطأ لدينا"}</h1>
      <p className="mt-2 text-muted">{en ? "If you were paying, check your orders before trying again." : "إن كنت تدفع، فراجع طلباتك قبل المحاولة مجدداً."}</p>
      <Button className="mt-5" onClick={() => window.location.reload()}>{en ? "Reload" : "إعادة التحميل"}</Button>
    </div>
  );
}
