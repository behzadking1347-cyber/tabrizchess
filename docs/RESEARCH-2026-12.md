# منابع بررسی‌شده در ۲۰۲۶-۱۲-۰۸

- Cloudflare local environment variables and `.dev.vars`: https://developers.cloudflare.com/workers/local-development/environment-variables/
- Cloudflare Worker secrets and `wrangler secret put`: https://developers.cloudflare.com/workers/configuration/secrets/
- Cloudflare D1 Wrangler commands including remote execute and migrations: https://developers.cloudflare.com/d1/wrangler-commands/
- Cloudflare Worker security headers example: https://developers.cloudflare.com/workers/examples/security-headers/
- Cloudflare Worker Rate Limiting binding: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- Cloudflare Turnstile server-side validation: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- Cloudflare D1 migrations: https://developers.cloudflare.com/d1/reference/migrations/
- Cloudflare D1 Worker Binding API: https://developers.cloudflare.com/d1/worker-api/
- Public react-chess repository requested by the user: https://github.com/rexxars/react-chess
- react-chess live demo: https://rexxars.github.io/react-chess/

یافته‌های فنی ثبت‌شده: Cloudflare برای توسعه محلی `.dev.vars` یا `.env` را کنار فایل Wrangler می‌خواند؛ secretهای production با `wrangler secret put` تنظیم می‌شوند؛ D1 از `d1 execute --remote` و migrationهای شماره‌دار پشتیبانی می‌کند؛ rate limit binding تقریبی است و برای جلوگیری از سوءاستفاده مناسب است، نه شمارنده حسابداری دقیق. react-chess به‌عنوان مرجع رفتار board و orientation بررسی شد، اما این پروژه static است و برای رفع باگ، همان الگوی جداسازی مختصات منطقی از ترتیب نمایش را در JavaScript فعلی نگه می‌دارد.
