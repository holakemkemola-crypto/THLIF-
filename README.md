# THLIF — Cloudflare Pages

هذه النسخة مبنية على الواجهة الموسّعة من ملفاتك، مع اعتماد AniList للكتالوج وMangaDex كمصدر الفصول الفعلي، وإزالة اعتماد Netlify ووسائط CORS العامة وخدمة Suwayomi العامة.

## ما الذي يعمل في هذه النسخة؟

- كتالوج الأعمال وبياناته من AniList.
- البحث عن العمل المقابل في MangaDex، مع محاولة المطابقة باستخدام AniList ID ثم العناوين والبدائل.
- جلب قائمة فصول MangaDex الحقيقية، بحد أقصى 500 فصل في كل طلب، مع زر تحميل المزيد حتى نهاية النتائج المتاحة.
- عرض الفصول بكل اللغات المتاحة، مع فلاتر العربية والإنجليزية والكل.
- فتح صفحات الفصل من MangaDex At-Home داخل القارئ.
- تمرير طلبات MangaDex عبر Cloudflare Pages Function من نفس النطاق، دون الاعتماد على Netlify أو CORS proxies عامة.
- تقييد نتائج MangaDex إلى تصنيف `safe`.

## حدود مهمة

- لا توجد قاعدة بيانات واحدة تضمن أن كل مانجا في AniList لها نسخة في MangaDex. إذا لم يكن العمل موجوداً في MangaDex أو لم توجد له فصول منشورة هناك، فلن يستطيع THLIF اختراعها أو جلبها من مصدر غير متصل.
- كلمة «كل الفصول» تعني كل الفصول التي يعيدها MangaDex لهذا العمل وتسمح بها واجهته؛ تُحمّل النتائج على دفعات، لأن واجهة MangaDex تستخدم pagination وحدود طلبات.
- بعض الصفحات قد تتأخر أو تفشل مؤقتاً بسبب توفر خوادم MangaDex At-Home أو حدود الطلبات. زر إعادة المحاولة متاح.
- لا توجد ترجمة آلية مضمونة للفصول. لا نعرض فصولاً وهمية.
- لا تستخدم بيانات اعتماد أو كلمات مرور تجريبية على أنها تسجيل دخول آمن؛ تسجيل الدخول المحلي القديم ليس مصادقة خادمية.
- يجب الالتزام بسياسة MangaDex: إظهار نسبة المصدر واسم فريق الترجمة عند توفره، واحترام طلبات إزالة المحتوى، وعدم تشغيل إعلانات أو خدمات مدفوعة على موقع يعتمد على API الخاص بهم. راجع سياسة MangaDex قبل النشر.

## بنية المشروع

```text
THLIF/
├── index.html
├── functions/
│   └── api/
│       └── mangadex.js
├── _routes.json
├── _headers
├── wrangler.toml
├── package.json
└── README.md
```

## النشر على Cloudflare Pages

### الطريقة الموصى بها: GitHub

1. ارفع محتويات هذا المجلد إلى مستودع GitHub جديد.
2. من Cloudflare Dashboard افتح **Workers & Pages → Create → Pages → Connect to Git**.
3. اختر مستودع THLIF.
4. إعدادات البناء:
   - Framework preset: `None`
   - Build command: اتركه فارغاً
   - Build output directory: `.`
   - Root directory: `/`
5. انشر الموقع وانتظر نجاح بناء Pages Functions.
6. افتح رابط `pages.dev`، ثم افتح عملاً في THLIF وتحقق من ظهور صندوق فصول MangaDex.

### النشر باستخدام Wrangler

يتطلب Node.js وWrangler وتسجيل الدخول إلى حساب Cloudflare:

```bash
npx wrangler login
npx wrangler pages project create thlif
npx wrangler pages deploy . --project-name thlif
```

**مهم:** رفع ZIP بالسحب والإفلات من لوحة Cloudflare لا يفعّل مجلد `functions` حالياً. استخدم Git integration أو Wrangler حتى يعمل مسار `/api/mangadex`.

## اختبار سريع بعد النشر

افتح هذا المسار على نطاق موقعك:

```text
/api/mangadex?path=%2Fmanga%3Flimit%3D1%26contentRating%255B%255D%3Dsafe
```

يجب أن تحصل على JSON من MangaDex. ثم افتح عملاً معروفاً في الموقع، وتأكد من:
- ظهور الفصول العربية إن كانت موجودة في MangaDex.
- ظهور زر «تحميل 500 فصل أقدم» عندما توجد دفعات إضافية.
- فتح الفصل وتحميل الصفحات.
- ظهور رسالة واضحة عند انقطاع API أو عدم وجود تطابق.

