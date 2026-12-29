"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";

const SCRIPT = "https://www.tiktok.com/embed.js";

/** TikTok's official creator card: https://developers.tiktok.com/docs/en/embed-creator-profiles */
export function CreatorEmbed({ username, locale }: { username: string; locale: Locale }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // The script scans the page once per load, so each visit needs a fresh tag.
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onerror = () => setFailed(true);
    document.body.append(script);
    const timer = setTimeout(() => {
      if (!box.current?.querySelector("iframe")) setFailed(true);
    }, 10_000);
    return () => {
      clearTimeout(timer);
      script.remove();
    };
  }, [username]);
  const url = `https://www.tiktok.com/@${username}`;
  return (
    <>
      <div ref={box} hidden={failed}>
        <blockquote className="tiktok-embed" cite={url} data-unique-id={username} data-embed-type="creator" style={{ maxWidth: 780, minWidth: 288 }}>
          <section className="rounded-xl border bg-surface p-8 text-center text-muted">
            <a href={url} target="_blank" rel="noreferrer" dir="ltr">@{username}</a>
            <p className="mt-2">{locale === "ar" ? "جارٍ تحميل البطاقة من TikTok…" : "Loading the card from TikTok…"}</p>
          </section>
        </blockquote>
      </div>
      {failed && (
        <div className="rounded-xl border border-dashed bg-surface p-8 text-center text-muted">
          {locale === "ar"
            ? "لم تُحمَّل بطاقة TikTok. قد يكون الحساب خاصاً، أو أن متصفحك يمنع محتوى TikTok. افتح الحساب من الزر أعلاه."
            : "TikTok's card did not load. The account may be private, or your browser may block TikTok content. Open the account with the button above."}
        </div>
      )}
    </>
  );
}
