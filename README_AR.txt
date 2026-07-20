إصلاح روابط تنزيل مكتبة SUST

هذا المشروع خاص بـCloudflare Worker وليس Netlify.

اسم Worker:
sust-library-api

R2 Bucket:
sust-elibrary

Binding:
SUST_LIBRARY

طريقة النشر:
1. فك الضغط.
2. ارفع الملفات الموجودة داخل الحزمة إلى مستودع GitHub الخاص بالـWorker.
3. اضغط Commit changes.
4. انتظر نجاح Cloudflare Deploy.

بعد النشر اختبر:
https://sust-library-api.sust88.workers.dev/files/chemical-engineering/semester-5/fluid-mechanics/lectures/lecture-1.pdf

هذا الإصدار يدعم روابط /files/ ويدعم الروابط القديمة المباشرة.
كما يدعم lecture وlectures.
