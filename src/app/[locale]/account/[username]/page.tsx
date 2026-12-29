import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { choosePost } from "@/app/actions/account";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SearchBox } from "@/components/search-box";
import { CreatorEmbed } from "@/components/tiktok-embed";
import { Button } from "@/components/ui/button";
import { Card, Empty, Notice } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { asLocale, formatCompact, formatDate, href, translator } from "@/lib/i18n";
import { parsePost, parseUsername, profileUrl } from "@/lib/tiktok-url";
import { currentUser } from "@/server/session";
import { loginKitEnabled, ownAccount, publicPost, publicProfile } from "@/server/tiktok";

type Props = { params: Promise<{ locale: string; username: string }>; searchParams: Promise<{ post?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `@${parseUsername(decodeURIComponent((await params).username)) ?? ""}`, robots: { index: false } };
}

export default async function Account({ params, searchParams }: Props) {
  const p = await params;
  const locale = asLocale(p.locale);
  const t = translator(locale);
  const username = parseUsername(decodeURIComponent(p.username));
  if (!username) notFound();
  const user = await currentUser();
  const own = user ? await ownAccount(user.id) : null;
  const mine = own?.profile.username === username ? own : null;

  const requested = parsePost((await searchParams).post ?? "");
  const post = requested?.username === username ? requested : null;
  const [profile, chosen] = await Promise.all([mine ? null : publicProfile(username), post ? publicPost(post) : null]);

  const orderHref = (url: string) => href(locale, `/order?u=${username}&post=${encodeURIComponent(url)}`);
  const count = (n?: number) => (n == null ? t("غير متاح", "Not available") : formatCompact(n, locale));

  if (profile?.state === "missing")
    return (
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-12">
        <Empty>
          <h1 className="text-xl font-bold text-ink">{t("لم نجد هذا الحساب", "We could not find this account")}</h1>
          <p className="mt-2">{t("تحقق من كتابة", "Check the spelling of")} <bdi dir="ltr">@{username}</bdi>. {t("الحسابات الخاصة وحسابات القاصرين لا تظهر أيضاً.", "Private and under-age accounts do not show either.")}</p>
        </Empty>
        <div className="on-ink rounded-xl bg-ink p-6"><SearchBox locale={locale} /></div>
      </div>
    );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Card className="flex flex-wrap items-center gap-5">
        {mine?.profile.avatar_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mine.profile.avatar_url} alt="" width={80} height={80} referrerPolicy="no-referrer" className="size-20 rounded-full" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold break-words">{mine?.profile.display_name ?? (profile?.state === "found" ? profile.data.name : `@${username}`)}</h1>
          {(mine || profile?.state === "found") && <p className="text-muted"><bdi dir="ltr">@{username}</bdi></p>}
          {mine?.profile.bio_description && <p className="mt-2 max-w-prose whitespace-pre-line">{mine.profile.bio_description}</p>}
        </div>
        <Button asChild variant="outline"><a href={profileUrl(username)} target="_blank" rel="noreferrer">{t("افتح في TikTok", "Open in TikTok")}<ExternalLink /></a></Button>
        {mine && (
          <dl className="grid w-full grid-cols-3 gap-4 border-t pt-5">
            {[
              [t("المتابعون", "Followers"), mine.profile.follower_count],
              [t("الإعجابات", "Likes"), mine.profile.likes_count],
              [t("المنشورات", "Posts"), mine.profile.video_count],
            ].map(([label, n]) => (
              <div key={label as string}><dt className="text-sm text-muted">{label}</dt><dd className="font-display text-2xl font-bold">{count(n as number | undefined)}</dd></div>
            ))}
          </dl>
        )}
      </Card>

      {post && (
        <Card className="mt-6 flex flex-wrap items-center gap-4 border-teal">
          {chosen?.state === "found" && chosen.data.thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={chosen.data.thumbnail} alt="" referrerPolicy="no-referrer" className="h-28 w-20 rounded-md object-cover" />
          )}
          <div className="min-w-0 flex-1 basis-56">
            <h2 className="font-semibold">{t("المنشور المختار", "Chosen post")}</h2>
            <p className="mt-1 line-clamp-2 text-muted">{chosen?.state === "found" ? chosen.data.title : null}</p>
            <a href={post.url} target="_blank" rel="noreferrer" className="text-sm text-teal underline" dir="ltr">tiktok.com/…/{post.postId}</a>
            {chosen?.state === "missing" && <p className="mt-1 text-sm text-rose-dark">{t("تعذر العثور على هذا المنشور. تأكد من أنه عام.", "This post could not be found. Make sure it is public.")}</p>}
          </div>
          <Button asChild variant="accent"><Link href={orderHref(post.url)}>{t("روّج لهذا المنشور", "Promote this post")}</Link></Button>
        </Card>
      )}

      {mine ? (
        <section className="mt-10">
          <h2 className="text-xl font-bold">{t("اختر المنشور الذي تريد الترويج له", "Choose the post to promote")}</h2>
          {mine.videos.length === 0 && <div className="mt-4"><Empty>{t("لا توجد منشورات عامة في هذا الحساب.", "This account has no public posts.")}</Empty></div>}
          <ul className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            {mine.videos.map((v) => (
              <li key={v.id} className="flex flex-col overflow-hidden rounded-xl border bg-surface">
                {v.cover_image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.cover_image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-[3/4] w-full object-cover" />
                ) : <div className="aspect-[3/4] bg-paper" />}
                <div className="flex flex-1 flex-col gap-2 p-3 text-sm">
                  <p className="line-clamp-2 flex-1">{v.title || v.video_description}</p>
                  {v.create_time && <p className="text-muted">{formatDate(new Date(v.create_time * 1000), locale)}</p>}
                  <p className="text-muted">{t("مشاهدات", "Views")} {count(v.view_count)}<br />{t("إعجابات", "Likes")} {count(v.like_count)}<br />{t("تعليقات", "Comments")} {count(v.comment_count)}</p>
                  <a className="text-teal underline" href={`${profileUrl(username)}/video/${v.id}`} target="_blank" rel="noreferrer">{t("عرض المنشور", "View post")}</a>
                  <Button asChild size="sm"><Link href={orderHref(`${profileUrl(username)}/video/${v.id}`)}>{t("روّج له", "Promote")}</Link></Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
          <CreatorEmbed username={username} locale={locale} />
          <div className="space-y-4">
            <Card>
              <h2 className="font-semibold">{t("اختر منشوراً للترويج", "Choose a post to promote")}</h2>
              <ActionForm action={choosePost} locale={locale} className="mt-4 space-y-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="username" value={username} />
                <Field label={t("رابط المنشور", "Post link")} hint={t("من المنشور في TikTok، اضغط مشاركة ثم نسخ الرابط.", "On the post in TikTok, tap Share, then Copy link.")}>
                  <Input name="post" required dir="ltr" placeholder="https://www.tiktok.com/@…/video/…" />
                </Field>
                <SubmitButton className="w-full">{t("اختر المنشور", "Choose post")}</SubmitButton>
              </ActionForm>
            </Card>
            <Notice>
              <p className="font-medium">{t("ما الذي لا يظهر هنا؟", "What is missing here?")}</p>
              <p className="mt-1">{t("بطاقة TikTok العامة لا تعطي عدد المنشورات الكلي، ولا تاريخ كل منشور وعدد تعليقاته. هذه البيانات تتاح لصاحب الحساب فقط بعد ربطه.", "TikTok's public card does not give the total number of posts, or each post's date and comment count. Those are only available to the account owner after connecting.")}</p>
              {loginKitEnabled() && <Link href={href(locale, "/connect")} className="mt-2 inline-block font-medium text-teal underline">{t("هذا حسابي، أريد ربطه", "This is my account, connect it")}</Link>}
            </Notice>
          </div>
        </div>
      )}
    </div>
  );
}
