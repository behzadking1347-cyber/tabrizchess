# منابع فنی امنیت و شطرنج

این منابع برای اصلاح منطق معما، طراحی شطرنج آنلاین و معماری نظرات بررسی شدند.

`chess.js` منبع اصلی تولید و اعتبارسنجی حرکت، FEN و تشخیص وضعیت بازی است. مخزن عمومی آن قابلیت‌های حرکت و اعتبارسنجی را توضیح می‌دهد و با مجوز BSD-2-Clause منتشر شده است: https://github.com/jhlywa/chess.js

`Chessground` رابط صفحه شطرنج متن‌باز Lichess است. برای توسعه آینده اتاق بازی می‌تواند استفاده شود، اما مجوز GPL-3.0 آن باید در صورت ادغام مستقیم رعایت شود: https://github.com/lichess-org/chessground

مستندات رسمی Cloudflare تصریح می‌کند که Turnstile بدون اعتبارسنجی سمت سرور از فرم محافظت نمی‌کند؛ token پنج دقیقه اعتبار دارد و برای استفاده یک‌باره است. بنابراین frontend به‌تنهایی برای CAPTCHA عمومی کافی نیست: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

راهنمای OWASP هدرهایی مانند CSP، `X-Content-Type-Options`، `Referrer-Policy` و HSTS را برای کاهش XSS، clickjacking و MIME confusion توضیح می‌دهد: https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html

OWASP توصیه می‌کند CSP ترجیحاً به‌صورت response header اعمال شود. در CDN استاتیک می‌توان meta CSP داشت، اما قابلیت‌هایی مانند `frame-ancestors` فقط با header قابل اتکا هستند: https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html
