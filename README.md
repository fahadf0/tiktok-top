# منصة خدمات تسويق TikTok

موقع لبيع خدمات التسويق لحسابات TikTok: بحث عن الحساب، واختيار المنشور، وطلب ودفع ومتابعة، مع لوحة تحكم كاملة. عربي RTL وإنجليزي.

**التقنيات:** Next.js 16، TypeScript، Tailwind CSS 4، مكونات shadcn/ui، PostgreSQL، Prisma 7، Better Auth.

## التشغيل محلياً

تحتاج Node.js 22.12 أو أحدث، وPostgreSQL.

```bash
npm install
cp .env.example .env        # ثم املأ القيم المطلوبة
npm run db:deploy           # إنشاء الجداول
npm run db:seed             # خدمات مبدئية (الأسعار للتجربة، عدّلها من لوحة التحكم)
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='كلمة-مرور-قوية' npm run admin:create
npm run dev
```

الموقع على `http://localhost:3000` ولوحة التحكم على `/admin`.

## كيف يُنفّذ الطلب

1. ينشئ العميل الطلب، والسعر يُحسب في الخادم.
2. يدفع. لا يتحول الطلب إلى «مدفوع» إلا بإشعار موقّع من Tap أو بسؤال Tap مباشرة، مع مطابقة المبلغ والعملة.
3. **إعلانات TikTok:** ينشئ فريقك الحملة في TikTok Ads Manager برمز الإعلان الذي أرسله العميل، ثم يربط رقمها من صفحة الطلب. إذا ضبطت مفتاح الإعلانات تُقرأ حالة الحملة وأرقامها تلقائياً.
4. **يدوي:** ينفذ الفريق العمل ويحدّث الحالة.

### منع تكرار الإرسال

لكل طلب سجل تنفيذ واحد. الإرسال يحجزه بعملية واحدة في قاعدة البيانات، فلا يرسله إلا طرف واحد مهما تكررت الإشعارات أو الضغطات. إذا انقطع الاتصال أثناء الإرسال يصبح الطلب «نتيجة غير مؤكدة»، ولا يُعاد إرساله حتى يؤكد موظف أنه لم يصل إلى المزود.

### إضافة مزود بإرسال آلي

نفّذ `submit` و`sync` و`test` في `src/server/providers.ts` حسب توثيق المزود الرسمي وأضفه إلى `registry`. مزود `sandbox` في الملف نفسه مثال كامل. لم يُربط smmcost.com لأن خدماته لـ TikTok تفاعل يُباع بالعدد، وهو ما تمنعه سياسات TikTok.

## البيانات التي تعرضها صفحة الحساب

| الحالة | المتاح |
| --- | --- |
| أي حساب عام | بطاقة TikTok الرسمية: الصورة والوصف والمتابعون والإعجابات وحتى 10 منشورات حديثة |
| حساب ربطه صاحبه | ما سبق، وعدد المنشورات، وصورة كل منشور وتاريخه ومشاهداته وإعجاباته وتعليقاته |
| حساب خاص | لا شيء |

## المفاتيح

| الخدمة | من أين | الإعداد |
| --- | --- | --- |
| Tap | حساب تاجر على tap.company | `PAYMENT_PROVIDER=tap` و`TAP_SECRET_KEY`. عنوان الإشعارات `APP_URL/api/webhooks/tap` يُرسل تلقائياً مع كل دفعة |
| ربط حسابات TikTok | تطبيق على developers.tiktok.com مع Login Kit والصلاحيات `user.info.basic` و`user.info.profile` و`user.info.stats` و`video.list` | `TIKTOK_CLIENT_KEY` و`TIKTOK_CLIENT_SECRET` |
| إعلانات TikTok | تطبيق على business-api.tiktok.com | متغيرات البيئة، أو لوحة التحكم حيث يُحفظ المفتاح مشفراً |

متغيرات البيئة لها الأولوية على ما يُحفظ في لوحة التحكم.

## النشر على Vercel

1. أنشئ قاعدة PostgreSQL مُدارة، واستخدم رابط الاتصال المجمّع (pooled).
2. استورد المستودع في Vercel وأضف متغيرات البيئة.
3. من جهازك، وبرابط قاعدة الإنتاج المباشر: `DATABASE_URL='...' npm run db:deploy`، ثم `db:seed` و`admin:create`. كرر `db:deploy` عند كل تحديث يضيف ملفات إلى `prisma/migrations`.
4. المزامنة المجدولة في `vercel.json` يومية لأن الخطة المجانية لا تسمح بأكثر. في الخطة المدفوعة غيّرها إلى `*/10 * * * *`.

## النشر على VPS

```bash
cp .env.example .env        # املأه، وأضف سطر POSTGRES_PASSWORD بأحرف وأرقام فقط
docker compose up -d --build
docker compose run --rm migrate npm run db:seed
docker compose run --rm -e ADMIN_EMAIL=you@example.com -e ADMIN_PASSWORD='...' migrate npm run admin:create
```

ضع Nginx أو Caddy أمام المنفذ 3000 مع شهادة HTTPS. في Nginx اكتب عنوان الزائر بنفسك، وإلا أمكن تزويره لتجاوز حد المحاولات:

```nginx
proxy_set_header Host $host;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-For $remote_addr;
```

ثم أضف المزامنة إلى cron:

```cron
*/10 * * * * curl -fsS -H "Authorization: Bearer CRON_SECRET" https://example.com/api/cron/sync
```

خذ نسخة احتياطية يومية من قاعدة البيانات، واحفظ `ENCRYPTION_KEY` في مكان منفصل عنها.

## الاختبارات

```bash
npm run typecheck
npm test                              # تحتاج قاعدة ينتهي اسمها بـ _test، في TEST_DATABASE_URL
npm run build && npm run test:e2e     # متصفح حقيقي على نسخة الإنتاج
```

## قبل الإطلاق

- عدّل الأسعار والحدود، واسم العلامة وبريد الدعم من لوحة التحكم، والشعار في `public/icon.svg`.
- راجع صفحات الشروط والخصوصية والاسترداد مع مختص، فنصوصها مسودة.
- جرّب دفعة واسترداداً بمفتاح Tap التجريبي ثم بمبلغ صغير حقيقي.
