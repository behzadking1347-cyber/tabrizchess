# راه‌اندازی نهایی نظرات با Cloudflare Worker و D1

این Worker برای سایت «شطرنج تبریز | استاد غنی افشرد» نوشته شده است. هیچ دامنه، شناسه حساب، Site Key یا secret در این repository حدس زده نشده است.

## معماری نهایی

فرم عمومی سایت به `POST /api/comments` درخواست می‌فرستد. Worker ابتدا origin، طول ورودی، honeypot، rate limit و Turnstile را بررسی می‌کند و سپس نظر را با `status='pending'` در D1 ذخیره می‌کند. `GET /api/comments?articleId=home` فقط نظرهای `approved` را می‌دهد.

پنل `/admin/` دو حالت دارد. اگر آدرس API و Bearer Token وارد نشود، moderation محلی با localStorage فعال می‌ماند. برای حالت واقعی، مدیر در پنل آدرس `https://WORKER_HOST/api/admin/comments` و token را فقط در همان نشست مرورگر وارد می‌کند؛ پنل ابتدا فهرست را با GET می‌گیرد و دکمه‌های تأیید، مخفی‌کردن و حذف را با POST به Worker می‌فرستند.

Bearer Token در این مدل به JavaScript مرورگر داده می‌شود و بنابراین باید فقط روی دستگاه مدیر و ترجیحاً پشت Cloudflare Access استفاده شود. اگر پنل عمومی است یا چند مدیر دارید، Cloudflare Access، OAuth یا یک backend session کوتاه‌عمر از Bearer Token دائمی مناسب‌تر است. token را در GitHub، `comments-config.js` یا localStorage قرار ندهید.

## مرحله ۱: آماده‌سازی Wrangler

در ترمینال:

```bash
cd /path/to/tabrizchess/worker
npx wrangler login
cp wrangler.toml.example wrangler.toml
```

در `wrangler.toml` فقط این موارد را با مقدار واقعی جایگزین کنید:

- `name`: نام یکتای Worker.
- `ALLOWED_ORIGINS`: origin دقیق سایت، مانند `https://USERNAME.github.io` یا دامنه واقعی شما؛ مسیر `/tabrizchess/` را در origin ننویسید.
- `TURNSTILE_HOSTNAMES`: hostname دقیق ثبت‌شده در Turnstile، بدون `https://`.
- `database_id`: شناسه‌ای که Cloudflare هنگام ساخت D1 برمی‌گرداند.

هرگز مقدار `ALLOWED_ORIGINS` را `*` نگذارید.

## مرحله ۲: ساخت D1

اگر database هنوز وجود ندارد:

```bash
npx wrangler d1 create tabrizchess-comments
```

خروجی شامل `database_id` است. همان مقدار را در `wrangler.toml` وارد کنید. سپس schema فعلی را اعمال کنید:

```bash
npx wrangler d1 execute tabrizchess-comments --remote --file=schema.sql
```

برای بررسی جدول:

```bash
npx wrangler d1 execute tabrizchess-comments --remote \
  --command="SELECT name FROM sqlite_master WHERE type='table';"
```

برای توسعه آینده، migrationها را شماره‌گذاری کنید:

```bash
npx wrangler d1 migrations create tabrizchess-comments add-index
npx wrangler d1 migrations list tabrizchess-comments --remote
npx wrangler d1 migrations apply tabrizchess-comments --remote
```

اگر schema اولیه را با `d1 execute --file` اعمال کرده‌اید، همان schema را دوباره به‌عنوان migration اجرا نکنید؛ migration بعدی فقط تغییرات جدید را شامل شود.

## مرحله ۳: متغیرهای معمولی و secretها

متغیرهای غیرمحرمانه در `[vars]` فایل Wrangler هستند:

- `ALLOWED_ORIGINS`: originهای مجاز با کاما.
- `TURNSTILE_HOSTNAMES`: hostnameهای مجاز Turnstile.

این‌ها secret نیستند، اما باید دقیق باشند.

سه مقدار زیر secret هستند و فقط با Wrangler secret store تنظیم می‌شوند:

```bash
npx wrangler secret put TURNSTILE_SECRET
npx wrangler secret put ADMIN_API_TOKEN
npx wrangler secret put IP_HASH_SALT
```

Wrangler برای هر فرمان از شما مقدار را می‌پرسد؛ مقدار را در shell history یا repository ننویسید. `ADMIN_API_TOKEN` را با حداقل ۳۲ کاراکتر تصادفی بسازید، مثلاً در یک ترمینال محلی:

```bash
python3 -c 'import secrets; print(secrets.token_urlsafe(48))'
```

این خروجی را فقط برای پاسخ به `wrangler secret put ADMIN_API_TOKEN` استفاده کنید. `IP_HASH_SALT` نیز باید تصادفی و خصوصی باشد.

فایل `worker/.dev.vars.example` فقط نمونه است. برای توسعه محلی:

```bash
cp .dev.vars.example .dev.vars
# مقدارهای واقعی تستی را در .dev.vars وارد کن
npx wrangler dev
```

`.dev.vars` در `.gitignore` است و نباید commit شود. برای محیط نام‌گذاری‌شده، از `.dev.vars.staging` استفاده کنید و با `npx wrangler dev --env staging` اجرا کنید. وقتی فایل `.dev.vars.<environment>` وجود دارد، مقدارهای secret آن محیط باید کامل داخل همان فایل باشند.

## مرحله ۴: اتصال D1 و deploy

قبل از deploy مطمئن شوید binding دقیقاً `DB` است، چون کد از `env.DB` استفاده می‌کند:

```toml
[[d1_databases]]
binding = "DB"
database_name = "tabrizchess-comments"
database_id = "DATABASE_ID_REAL"
```

سپس deploy کنید:

```bash
npx wrangler deploy
```

نمونه `wrangler.toml.example` بخش `[secrets].required` دارد؛ بنابراین اگر هر سه secret تنظیم نشده باشند، deploy باید با خطای واضح متوقف شود.

بعد از deploy، URL Worker را از خروجی Wrangler بردارید. فقط مسیر API را به frontend بدهید:

```js
window.TABRIZCHESS_CONFIG = Object.freeze({
  turnstileSiteKey: "PUBLIC_TURNSTILE_SITE_KEY",
  commentsEndpoint: "https://WORKER_HOST/api/comments"
});
```

Site Key عمومی است. `TURNSTILE_SECRET` هرگز نباید در این فایل قرار بگیرد. سپس build و انتشار GitHub Pages انجام شود.

## استفاده از پنل واقعی نظرات

۱. به `/admin/` سایت بروید و با رمز محلی پنل وارد شوید. این رمز فقط قفل UI محلی است و احراز هویت backend محسوب نمی‌شود.

۲. در کارت «نظرات در انتظار تأیید»، در فیلد «آدرس API مدیریت» مقدار زیر را وارد کنید:

```text
https://WORKER_HOST/api/admin/comments
```

۳. در فیلد Bearer Token همان مقداری را وارد کنید که هنگام `wrangler secret put ADMIN_API_TOKEN` ثبت کردید.

۴. «بارگذاری نظرات backend» را بزنید. پنل این درخواست را می‌فرستد:

```http
GET /api/admin/comments?status=all
Authorization: Bearer <ADMIN_API_TOKEN>
```

۵. برای هر نظر، عملیات‌ها چنین هستند:

```http
POST /api/admin/comments
Authorization: Bearer <ADMIN_API_TOKEN>
Content-Type: application/json

{"id":"comment-...","action":"approve"}
```

`action` می‌تواند `approve`، `reject` یا `delete` باشد. approve باعث می‌شود نظر در GET عمومی دیده شود؛ reject آن را مخفی نگه می‌دارد؛ delete رکورد را حذف می‌کند.

پنل token را در localStorage ذخیره نمی‌کند و فقط در session فعلی استفاده می‌کند. با خروج از پنل یا بستن نشست، دوباره واردکردن token لازم است. با این حال، چون token در مرورگر استفاده می‌شود، آن را روی کامپیوتر عمومی وارد نکنید و پنل را ترجیحاً با Cloudflare Access محدود کنید.

## تست API بدون نمایش secret

GET عمومی:

```bash
curl -i "https://WORKER_HOST/api/comments?articleId=home"
```

GET مدیریتی با token؛ token را در shell history ننویسید و به‌جای `<TOKEN>` از روش امن محیطی استفاده کنید:

```bash
export ADMIN_API_TOKEN='فقط-در-ترمینال-محلی'
curl -i "https://WORKER_HOST/api/admin/comments?status=pending" \
  -H "Authorization: Bearer ${ADMIN_API_TOKEN}"
unset ADMIN_API_TOKEN
```

تأیید یک نظر:

```bash
curl -i -X POST "https://WORKER_HOST/api/admin/comments" \
  -H "Authorization: Bearer ${ADMIN_API_TOKEN}" \
  -H "Content-Type: application/json" \
  --data '{"id":"comment-ID","action":"approve"}'
```

POST عمومی واقعی نیازمند token تازه Turnstile است؛ tokenها پنج دقیقه اعتبار دارند و single-use هستند. تست‌های ناموفق باید `401` برای token مدیر، `403` برای CAPTCHA/origin و `429` برای rate limit برگردانند.

## عیب‌یابی سریع

- `401 unauthorized`: token دقیق نیست، کوتاه‌تر از ۳۲ کاراکتر است یا secret روی همان Worker deploy نشده است.
- `403 origin_not_allowed`: origin بدون مسیر و دقیقاً مطابق `ALLOWED_ORIGINS` تنظیم نشده است.
- `403 captcha_failed`: Site Key و secret متعلق به همان widget نیستند، hostname/action تطابق ندارد یا token منقضی شده است.
- `500 internal_error`: binding با نام `DB` وجود ندارد یا schema روی database درست اجرا نشده است.
- خطای CORS: origin frontend را در `[vars]` اصلاح کنید و preflight `OPTIONS` را با همان origin تست کنید.
- برای log زنده از `npx wrangler tail` استفاده کنید و secret یا token را در log چاپ نکنید.

## تفاوت حالت محلی و واقعی

local demo نظرات را فقط در localStorage همان مرورگر نگه می‌دارد. Worker/D1 داده را مشترک می‌کند، Turnstile را سمت سرور بررسی می‌کند و public GET فقط approved را برمی‌گرداند. پنل محلی قبلی برای مقاله‌ها همچنان localStorage است؛ اتصال backend حاضر فقط moderation نظرات را واقعی می‌کند.

## منابع رسمی

- https://developers.cloudflare.com/workers/local-development/environment-variables/
- https://developers.cloudflare.com/workers/configuration/secrets/
- https://developers.cloudflare.com/d1/wrangler-commands/
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
