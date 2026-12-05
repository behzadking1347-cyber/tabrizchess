# اتصال واقعی نظرات به Cloudflare Worker و D1

این پوشه deploy-ready است، اما عمداً هیچ حساب، دامنه، database ID، Site Key یا secret حدس‌زده نشده است. تا زمانی که `commentsEndpoint` و `turnstileSiteKey` پر نشوند، سایت در حالت local demo باقی می‌ماند.

## ۱) ساخت D1 و schema

```bash
npx wrangler login
npx wrangler d1 create tabrizchess-comments
# شناسه database را در wrangler.toml قرار دهید
cp wrangler.toml.example wrangler.toml
npx wrangler d1 execute tabrizchess-comments --remote --file=schema.sql
```

در پروژه Worker اجرا کنید یا مسیر فایل را اصلاح کنید. برای پروژه‌های چندمرحله‌ای بهتر است schema به migrationهای شماره‌دار منتقل شود:

```bash
npx wrangler d1 migrations create tabrizchess-comments init
npx wrangler d1 migrations apply tabrizchess-comments --remote
```

## ۲) تنظیم Worker

`wrangler.toml.example` را به `wrangler.toml` کپی کنید و فقط origin واقعی سایت و hostname واقعی Turnstile را وارد کنید. مقدار `ALLOWED_ORIGINS` هرگز `*` نباشد. اگر GitHub Pages و دامنه سفارشی هر دو فعال‌اند، هر دو origin دقیق را با کاما بنویسید.

Secretها را داخل مخزن ننویسید:

```bash
npx wrangler secret put TURNSTILE_SECRET
npx wrangler secret put ADMIN_API_TOKEN
npx wrangler deploy
```

`TURNSTILE_SECRET` کلید مخفی داشبورد Turnstile است. `ADMIN_API_TOKEN` یک توکن طولانی و تصادفی برای endpoint مدیریت است؛ آن را در frontend یا localStorage عمومی قرار ندهید.

## ۳) تنظیم frontend

در `comments-config.js` فقط کلید عمومی Site Key و URL عمومی Worker قرار می‌گیرد:

```js
window.TABRIZCHESS_CONFIG = Object.freeze({
  turnstileSiteKey: "SITE_KEY_PUBLIC واقعی",
  commentsEndpoint: "https://WORKER_HOST/api/comments"
});
```

Site Key عمومی است؛ secret نیست. پس از تغییر، build و انتشار GitHub Pages انجام شود.

## ۴) رفتار API

`GET /api/comments?articleId=home` فقط نظرهای `approved` را برمی‌گرداند. `POST /api/comments` نام، متن، شناسه مقاله، honeypot و Turnstile token را بررسی می‌کند، token را با Siteverify اعتبارسنجی می‌کند و رکورد را با وضعیت `pending` در D1 ذخیره می‌کند.

برای moderation واقعی، endpoint زیر به توکن backend نیاز دارد و برای استفاده از پنل عمومی طراحی نشده است:

```bash
curl -X POST "https://WORKER_HOST/api/admin/comments" \
  -H "Authorization: Bearer ADMIN_API_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"id":"comment-...","action":"approve"}'
```

مقدار action یکی از `approve`، `reject` یا `delete` است. پنل فعلی localStorage برای demo باقی می‌ماند؛ قبل از استفاده عمومی باید UI مدیریت به یک backend احراز‌شده یا Cloudflare Access متصل شود.

## ۵) تست بدون لو دادن secret

```bash
curl -i "https://WORKER_HOST/api/comments?articleId=home"
curl -i -X OPTIONS "https://WORKER_HOST/api/comments" \
  -H "Origin: https://YOUR_GITHUB_USERNAME.github.io"
```

برای POST واقعی باید token تازه Turnstile از مرورگر ارسال شود؛ tokenها حداکثر پنج دقیقه عمر دارند و single-use هستند. هیچ secret یا token را در Git commit نکنید.

## تفاوت دو حالت

در local demo، داده فقط در localStorage همان مرورگر است و بازدیدکننده دیگر آن را نمی‌بیند. در حالت Worker/D1، نظر به‌صورت مشترک در D1 ذخیره می‌شود، public GET فقط approved را نشان می‌دهد و secret Turnstile فقط در Worker باقی می‌ماند.
