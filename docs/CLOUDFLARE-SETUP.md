# راه‌اندازی Cloudflare Worker و نظرات سایت

این راهنما اتصال واقعی نظرات سایت «شطرنج تبریز | استاد غنی افشرد» را به Cloudflare Worker، D1 و Turnstile توضیح می‌دهد. secretها فقط در Cloudflare یا فایل محلی خارج از Git نگه‌داری می‌شوند و هرگز در frontend یا GitHub قرار نمی‌گیرند.

## ساخت D1 و آماده‌سازی Worker

در Cloudflare یک دیتابیس D1 بسازید و شناسه آن را کپی کنید:

```bash
npx wrangler login
npx wrangler d1 create tabrizchess-comments
```

فایل نمونه `worker/wrangler.toml.example` را به `worker/wrangler.toml` کپی کنید. مقدار `database_id` را با شناسه واقعی D1 جایگزین کنید و مقدار `ALLOWED_ORIGINS` را فقط به origin واقعی سایت بدهید. برای GitHub Pages مقدار آن معمولاً چنین است:

```toml
name = "tabrizchess-comments"
main = "comments-worker.js"
compatibility_date = "2026-12-01"

[vars]
ALLOWED_ORIGINS = "https://behzadking1347-cyber.github.io"
TURNSTILE_HOSTNAMES = "behzadking1347-cyber.github.io"

[[d1_databases]]
binding = "DB"
database_name = "tabrizchess-comments"
database_id = "DATABASE_ID واقعی"
```

دامنه شخصی را حدس نزنید. اگر بعداً دامنه Cloudflare اضافه شد، آن origin را جداگانه و با مقدار واقعی به allowlist اضافه کنید.

برای اعمال schema روی دیتابیس production:

```bash
cd worker
npx wrangler d1 execute tabrizchess-comments --remote --file=./schema.sql
```

برای پروژه‌های چندمرحله‌ای بهتر است schema را به migration شماره‌دار تبدیل کنید و از migrationها استفاده کنید:

```bash
npx wrangler d1 migrations create tabrizchess-comments initial-schema
npx wrangler d1 migrations apply tabrizchess-comments --remote
```

## secretها و فایل توسعه محلی

سه secret لازم است. `TURNSTILE_SECRET` از داشبورد Turnstile می‌آید. `ADMIN_API_TOKEN` یک token تصادفی طولانی برای endpointهای `/api/admin/comments` است. `IP_HASH_SALT` یک مقدار تصادفی مستقل برای hash کردن IP است تا IP خام در D1 ذخیره نشود.

توکن مدیر را روی Cloudflare تنظیم کنید:

```bash
openssl rand -hex 32
npx wrangler secret put TURNSTILE_SECRET
npx wrangler secret put ADMIN_API_TOKEN
npx wrangler secret put IP_HASH_SALT
```

هر دستور مقدار secret را از ورودی تعاملی می‌گیرد. خروجی این دستورها و خود token را در Git commit نکنید. برای دیدن نام secretهای ثبت‌شده از `npx wrangler secret list` استفاده کنید.

برای توسعه محلی `worker/.dev.vars.example` را به `worker/.dev.vars` کپی کنید و مقدارهای واقعی تستی را در آن بنویسید:

```dotenv
TURNSTILE_SECRET=secret-محلی
ADMIN_API_TOKEN=توکن-مدیریت-محلی
IP_HASH_SALT=نمک-تصادفی-محلی
```

فایل `.dev.vars` در `.gitignore` قرار دارد. برای environment جداگانه می‌توان از `.dev.vars.staging` یا `.env` مطابق نسخه Wrangler استفاده کرد. secret production را داخل این فایل‌ها کپی نکنید مگر روی دستگاه امن و موقت.

`ADMIN_API_TOKEN` را هر چند ماه یک‌بار یا بلافاصله پس از افشا rotate کنید. هنگام rotation، token جدید را با `wrangler secret put` ثبت کنید و token قبلی را از پنل و همه ابزارها کنار بگذارید. token در localStorage پنل ذخیره نمی‌شود و فقط در همان session مرورگر استفاده می‌شود.

## Turnstile و frontend

در داشبورد Cloudflare یک Turnstile widget برای origin واقعی بسازید. site key عمومی در frontend مجاز است، اما secret key فقط در `TURNSTILE_SECRET` قرار می‌گیرد. مقدار public را در `comments-config.js` وارد کنید:

```js
window.COMMENTS_CONFIG = {
  commentsEndpoint: "https://worker-subdomain.workers.dev",
  turnstileSiteKey: "0x4AAAAA..."
};
```

`commentsEndpoint` باید origin Worker باشد، بدون حدس زدن دامنه. Worker مقدار `Origin` را با `ALLOWED_ORIGINS` تطبیق می‌دهد و Turnstile را سمت سرور با `TURNSTILE_SECRET` اعتبارسنجی می‌کند. پاسخ CAPTCHA از frontend به‌تنهایی قابل اعتماد نیست.

## deploy و اتصال پنل

پس از تنظیم D1 و secretها، Worker را منتشر کنید:

```bash
cd worker
npx wrangler deploy
```

پنل `/admin/` دو مقدار می‌گیرد: endpoint مدیریت و Bearer Token. endpoint مدیریت همان آدرس Worker با مسیر `/api/admin/comments` است. برای فهرست pendingها، پنل درخواست زیر را می‌فرستد:

```http
GET /api/admin/comments?status=pending
Authorization: Bearer ADMIN_API_TOKEN
```

برای approve یا reject نیز همان header ارسال می‌شود و body شامل `id` و `status` است. token را در URL، query string، HTML، GitHub Actions log یا screenshot قرار ندهید.

## تست‌های curl

تست سلامت عمومی و فهرست نظرات تأییدشده:

```bash
curl -i "https://WORKER_ORIGIN/api/comments?articleId=home"
```

فهرست moderation با token:

```bash
curl -i "https://WORKER_ORIGIN/api/admin/comments?status=pending" \
  -H "Authorization: Bearer $ADMIN_API_TOKEN"
```

تأیید یک نظر:

```bash
curl -i -X POST "https://WORKER_ORIGIN/api/admin/comments" \
  -H "Authorization: Bearer $ADMIN_API_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"action":"approve","id":123}'
```

ثبت نظر واقعی باید از خود frontend و با token Turnstile انجام شود. برای تست backend، مقدار ساختگی CAPTCHA نباید به‌عنوان تست موفق استفاده شود؛ در محیط محلی secret تستی یا Turnstile test key استفاده کنید.

## تفسیر خطاها

`401` یعنی Bearer Token وجود ندارد یا نادرست است. `403` یعنی origin مجاز نیست، honeypot پر شده، یا Turnstile اعتبارسنجی نشده است. `429` یعنی rate limit فعال شده و باید پس از پایان بازه دوباره امتحان شود. rate limit Cloudflare تقریبی و وابسته به location است، بنابراین جایگزین احراز هویت یا محدودیت دقیق حسابداری نیست. `500` معمولاً از binding اشتباه D1، schema اجرا نشده، secret ناقص یا خطای runtime Worker می‌آید؛ لاگ‌ها را با `npx wrangler tail` بررسی کنید.

## بررسی امنیتی قبل از انتشار

`wrangler.toml` واقعی، `.dev.vars`، token مدیریت، Turnstile secret و database credential نباید commit شوند. در production فقط originهای لازم را در CORS بگذارید. برای Worker و صفحات، HTTPS، `X-Content-Type-Options: nosniff`، `Referrer-Policy` و CSP مناسب فعال هستند. نام و متن نظر با text node نمایش داده می‌شود تا HTML کاربر اجرا نشود. D1 فقط نظرهای approved را به endpoint عمومی برمی‌گرداند.

## منابع رسمی

جزئیات متغیرهای محلی و `.dev.vars` در [مستندات Cloudflare Workers](https://developers.cloudflare.com/workers/local-development/environment-variables/) آمده است. روش ثبت secret در [راهنمای Secrets](https://developers.cloudflare.com/workers/configuration/secrets/) و اجرای D1 در [دستورات Wrangler برای D1](https://developers.cloudflare.com/d1/wrangler-commands/) مستند شده است. اعتبارسنجی سمت سرور Turnstile در [راهنمای رسمی Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) و headerهای امنیتی در [نمونه رسمی Security Headers](https://developers.cloudflare.com/workers/examples/security-headers/) توضیح داده شده‌اند. الگوی عمومی برد درخواست‌شده در [rexxars/react-chess](https://github.com/rexxars/react-chess) با مجوز MIT منتشر شده است؛ این پروژه بدون مهاجرت غیرضروری به React، جداسازی state، مختصات و orientation آن الگو را در برد static پیاده می‌کند.
