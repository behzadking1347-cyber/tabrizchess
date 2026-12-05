# برنامه امنیتی ۲۳ مرحله‌ای شطرنج تبریز

این سایت frontend استاتیک و فعلاً روی GitHub Pages است. امنیت واقعی نظرات، CAPTCHA، rate limit و مدیریت مشترک فقط بعد از استقرار Worker و D1 کامل می‌شود. هیچ secret، دامنه یا شناسه حساب در این فایل حدس زده نشده است.

## وضعیت و دستور اجرای ۲۳ مرحله

### ۱) فقط HTTPS
GitHub Pages باید با آدرس HTTPS استفاده شود. در Cloudflare نیز حالت SSL/TLS روی `Full (strict)` قرار گیرد؛ اگر دامنه سفارشی هنوز مشخص نیست، این مرحله فقط برای URL فعلی GitHub Pages بررسی می‌شود.

### ۲) حذف secret از مخزن
در frontend فقط `turnstileSiteKey` عمومی قرار می‌گیرد. secret واقعی را با دستور زیر در Worker ذخیره کنید و هرگز در Git commit نکنید:

```bash
npx wrangler secret put TURNSTILE_SECRET
npx wrangler secret put ADMIN_API_TOKEN
```

### ۳) CSP
meta CSP فعلی برای GitHub Pages وجود دارد. پس از قرارگرفتن سایت پشت Worker یا Cloudflare، CSP را به response header منتقل کنید تا `frame-ancestors` و سیاست کامل قابل اتکا باشد. منبع‌های لازم فعلی شامل self، jsDelivr، Lichess، Google Fonts و Turnstile هستند؛ هر منبع جدید باید آگاهانه افزوده شود.

### ۴) MIME امن
در Cloudflare Worker جلوی پاسخ HTML/API این header را بگذارید:

```http
X-Content-Type-Options: nosniff
```

برای GitHub Pages خالص، تنظیم response header کامل در اختیار repository نیست؛ بنابراین این مرحله به proxy یا Cloudflare Rules نیاز دارد.

### ۵) جلوگیری از framing
در header لایه proxy تنظیم کنید:

```http
Content-Security-Policy: frame-ancestors 'none';
X-Frame-Options: DENY
```

اگر Preview داخل iframe توسعه استفاده می‌شود، `X-Frame-Options: DENY` را روی Preview فعال نکنید؛ این محدودیت برای انتشار عمومی است.

### ۶) Referrer Policy
در Cloudflare Transform Rule یا Worker اضافه کنید:

```http
Referrer-Policy: strict-origin-when-cross-origin
```

### ۷) HSTS
فقط پس از اطمینان از HTTPS تمام زیر‌دامنه‌ها، HSTS را در Cloudflare فعال کنید. قبل از انتخاب `includeSubDomains` و `preload` همه زیر‌دامنه‌ها را بررسی کنید؛ فعال‌سازی شتاب‌زده می‌تواند دسترسی HTTP به زیر‌دامنه‌ای را قطع کند.

### ۸) محدودسازی منابع
`script-src`، `connect-src`، `font-src` و `frame-src` را فقط به مبدأهای لازم محدود کنید. برای endpoint Worker، origin واقعی Worker را به `connect-src` اضافه کنید. wildcard نگذارید.

### ۹) نسخه‌گذاری dependency
نسخه `chess.js@1.4.0` ثابت شده است. هر به‌روزرسانی باید با changelog، بررسی مجوز و تست حرکت‌های قانونی انجام شود. Stockfish محلی نیز باید همراه مجوز GPL خود باقی بماند.

### ۱۰) اعتبارسنجی حرکت
هر خط Lichess قبل از نمایش از FEN با `chess.js` اجرا می‌شود. حرکت UI نیز ابتدا با `game.move()` بررسی می‌شود و سپس UCI مورد انتظار مقایسه می‌گردد؛ حرکت نادرست undo می‌شود.

### ۱۱) fallback معتبر
fallbackها در `app.js` با خطوط قانونی نگهداری می‌شوند. هنگام تغییر هر fallback، آن را با نسخه pin شده chess.js و یک اجرای کامل از FEN تا انتهای solution بررسی کنید.

### ۱۲) خروجی‌گذاری امن
نام و متن نظر با `escapeHtml` نمایش داده می‌شوند و تاریخ قبل از استفاده اعتبارسنجی می‌شود. هر داده جدید backend نیز باید قبل از قرارگرفتن در HTML همین مسیر را طی کند.

### ۱۳) ممنوعیت HTML کاربر
متن نظر با `textContent`/escape وارد DOM می‌شود. هرگز از `innerHTML` برای متن خام کاربر استفاده نکنید؛ templateهای فعلی فقط بعد از escape شدن مقدارها ساخته می‌شوند.

### ۱۴) محدودیت طول ورودی
frontend و Worker هر دو سقف دارند: نام ۶۰، متن ۱۲۰۰ و شناسه مقاله ۸۰ کاراکتر. Worker محدودیت را دوباره اعمال می‌کند چون frontend قابل دورزدن است.

### ۱۵) Honeypot ضدربات
فیلد `website` برای ربات‌های ساده مخفی است. Worker نیز پرشدن آن را رد می‌کند. این روش CAPTCHA نیست و جای Turnstile یا rate limit را نمی‌گیرد.

### ۱۶) Cooldown ارسال
frontend بین دو ارسال ۳۰ ثانیه فاصله می‌گذارد. Worker علاوه بر آن، با KV اختیاری یا fallback حافظه‌ای، حداکثر ۵ درخواست در دقیقه برای IP را می‌پذیرد. برای چند instance، KV را به‌صورت واقعی bind کنید؛ fallback حافظه‌ای تضمین سراسری ندارد.

### ۱۷) صف moderation
POST عمومی هیچ‌گاه `approved` نمی‌نویسد و رکورد D1 را با status=`pending` ذخیره می‌کند. GET عمومی فقط رکوردهای approved را برمی‌گرداند.

### ۱۸) تأیید مدیر
پنل `/admin/` علاوه بر حالت localStorage، اکنون می‌تواند با واردکردن endpoint و Bearer Token در همان نشست مرورگر به `GET /api/admin/comments?status=all` وصل شود و عملیات approve، reject و delete را با `POST /api/admin/comments` انجام دهد. این token در localStorage ذخیره نمی‌شود، اما چون در مرورگر استفاده می‌شود باید فقط روی دستگاه مدیر و ترجیحاً پشت Cloudflare Access وارد شود؛ برای پنل عمومی چندمدیره، OAuth یا session کوتاه‌عمر مناسب‌تر است.

### ۱۹) CAPTCHA واقعی
Site Key در frontend و secret در Worker است. Worker به Siteverify درخواست می‌فرستد. بدون پاسخ موفق Siteverify، نظر وارد D1 نمی‌شود.

### ۲۰) بررسی کامل CAPTCHA
Worker این موارد را بررسی می‌کند: وجود و طول token، `success`، action برابر `comment`، hostname در فهرست `TURNSTILE_HOSTNAMES` و زمان challenge حداکثر پنج دقیقه. Turnstile token ذاتاً single-use است و token تکراری باید رد شود.

### ۲۱) rate limit سمت سرور
محدودیت واقعی باید در KV، Durable Object یا قابلیت Rate Limiting کلادفلر اعمال شود. اسکفولد حاضر binding اختیاری `RATE_LIMIT` دارد. اگر چند instance مهم است، KV را بسازید و شناسه آن را در `wrangler.toml` قرار دهید.

### ۲۲) ذخیره امن و مشترک
D1 محل مشترک نظرات است. IP خام ذخیره نمی‌شود و Worker hash یک‌طرفه آن را با `IP_HASH_SALT` ثبت می‌کند؛ salt را نیز secret کنید:

```bash
npx wrangler secret put IP_HASH_SALT
```

localStorage فقط fallback تک‌مرورگر است و برای داده عمومی محسوب نمی‌شود.

### ۲۳) پایش و پاسخ
لاگ‌های Worker را با `npx wrangler tail` بررسی کنید. برای D1 backup/export دوره‌ای، بررسی dependency، گزارش CSP و فرایند حذف نظر سوءاستفاده‌گر برنامه داشته باشید. خطاهای داخلی به کاربر پیام عمومی می‌دهند و جزئیات فقط در log ثبت می‌شود.

## راه‌اندازی D1 و Worker

```bash
cd worker
cp wrangler.toml.example wrangler.toml
npx wrangler d1 create tabrizchess-comments
# database_id واقعی را در wrangler.toml بنویسید
npx wrangler d1 execute tabrizchess-comments --remote --file=schema.sql
npx wrangler secret put TURNSTILE_SECRET
npx wrangler secret put ADMIN_API_TOKEN
npx wrangler secret put IP_HASH_SALT
npx wrangler deploy
```

پس از deploy، در `comments-config.js` فقط `turnstileSiteKey` عمومی و `commentsEndpoint` مانند `https://WORKER_HOST/api/comments` قرار می‌گیرد. origin واقعی GitHub Pages یا دامنه سفارشی باید دقیقاً در `ALLOWED_ORIGINS` تنظیم شود؛ دامنه‌ای را حدس نزنید.

برای moderation، در `/admin/` آدرس `https://WORKER_HOST/api/admin/comments` و مقدار secret `ADMIN_API_TOKEN` را وارد کنید و «بارگذاری نظرات backend» را بزنید. پنل token را فقط در `sessionStorage` نشست فعلی نگه می‌دارد و آن را در repository قرار نمی‌دهد.

## تفاوت local demo و backend واقعی

در local demo، نظر در کلید `tabrizchess:comments:v1` همان مرورگر و با وضعیت pending ذخیره می‌شود؛ بازدیدکننده دیگر آن را نمی‌بیند. در backend واقعی، Worker Turnstile را اعتبارسنجی می‌کند، D1 نظر pending را بین همه بازدیدکنندگان نگه می‌دارد و فقط approved را public می‌کند.
