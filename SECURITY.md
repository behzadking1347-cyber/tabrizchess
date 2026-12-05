# برنامه امنیتی ۲۳ مرحله‌ای شطرنج تبریز

این پروژه روی GitHub Pages استاتیک میزبانی می‌شود. بنابراین اقدامات سمت مرورگر قابل اجرا هستند، اما احراز هویت واقعی مدیر، ذخیره مشترک نظرات، rate limit قابل اعتماد و اعتبارسنجی CAPTCHA باید در Worker یا API انجام شوند. این فایل ادعای «امنیت مطلق» ندارد و مرزهای واقعی را مشخص می‌کند.

1. فقط HTTPS: آدرس عمومی GitHub Pages با HTTPS استفاده می‌شود.
2. حذف secret از مخزن: کلید مخفی Turnstile نباید در `comments-config.js` یا frontend قرار گیرد.
3. CSP: صفحات اصلی meta CSP محدودکننده دارند؛ نسخه کامل آن باید به‌صورت response header روی Cloudflare اعمال شود.
4. MIME امن: `X-Content-Type-Options: nosniff` باید در header سرور/Cloudflare تنظیم شود.
5. جلوگیری از framing: `frame-ancestors 'none'` و `X-Frame-Options: DENY` فقط به‌صورت header قابل اتکا هستند.
6. Referrer Policy: `strict-origin-when-cross-origin` در تنظیمات header اضافه شود.
7. HSTS: پس از اطمینان از HTTPS همه زیر‌دامنه‌ها، HSTS روی Cloudflare فعال شود.
8. محدودسازی منابع: script، font، connect و frame در CSP به مبدأهای لازم محدود شده‌اند.
9. نسخه‌گذاری dependency: chess.js با نسخه مشخص `1.4.0` بارگذاری می‌شود.
10. اعتبارسنجی حرکت: خطوط پازل دریافتی قبل از نمایش با chess.js دوباره بررسی می‌شوند.
11. fallback معتبر: پازل‌های آفلاین با حرکت‌های قانونی و قابل اجرا نگهداری می‌شوند.
12. خروجی‌گذاری امن: نام، متن مقاله و نظر با `escapeHtml` نمایش داده می‌شوند.
13. ممنوعیت HTML کاربر: متن نظرات با `textContent`/escape وارد DOM می‌شود.
14. محدودیت طول ورودی: نام و متن نظر سقف طول دارند.
15. Honeypot ضدربات: فرم نظر فیلد نامرئی برای ربات‌های ساده دارد.
16. Cooldown ارسال: ارسال‌های نزدیک به هم در حالت محلی رد می‌شوند.
17. صف moderation: نظر جدید مستقیماً عمومی نمی‌شود و با وضعیت `pending` ذخیره می‌شود.
18. تأیید مدیر: پنل دکمه تأیید، مخفی‌سازی و حذف نظر دارد.
19. CAPTCHA واقعی: Turnstile فقط با Site Key عمومی در frontend و Siteverify سمت سرور معتبر است.
20. اعتبارسنجی CAPTCHA: Worker باید token، hostname، action، زمان و single-use بودن را بررسی کند.
21. rate limit سمت سرور: برای IP، شناسه ناشناس و endpoint نظر باید در Worker/KV محدودیت قرار گیرد.
22. ذخیره امن: نظرات و session مدیر باید از localStorage به API/Database منتقل شوند؛ localStorage فعلی فقط حالت تک‌مرورگر است.
23. پایش و پاسخ: لاگ خطا، گزارش CSP، backup، بررسی dependency و برنامه حذف/مسدودکردن محتوای سوءاستفاده‌گرانه باید در backend فعال شود.

## وضعیت نظرات در نسخه فعلی

بدون Site Key و endpoint، سایت در حالت local demo کار می‌کند: نظر در همان مرورگر به صف pending می‌رود و مدیر همان مرورگر می‌تواند آن را تأیید کند. این مدل برای انتشار عمومی امن نیست. برای فعال‌سازی واقعی، `turnstileSiteKey` را در `comments-config.js` قرار دهید، `commentsEndpoint` را به Worker تنظیم کنید و secret را فقط در secret store همان Worker بگذارید.
