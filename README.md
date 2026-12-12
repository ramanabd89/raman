# RamanPhone — متجر موبايلات وإكسسوارات (PHP 8.1+ · MySQL · Vanilla JS)

متجر كامل بثلاث لغات (**کوردی، العربية، English**)، مكتوب بـ **PHP صافي بنظام MVC** — بدون Composer، بدون أطر عمل، وبدون Node.js.
يشتغل مباشرة على استضافة **Hostinger Shared Hosting** (أو أي استضافة PHP/MySQL عادية) بالدومين الرئيسي أو داخل مجلد فرعي.

## الرفع والتشغيل على Hostinger (3 خطوات)

1. **ارفع الملفات** إلى `public_html` (أو مجلد فرعي مثل `public_html/shop`).
2. **أنشئ قاعدة البيانات وارفع SQL:**
   - من لوحة Hostinger ← **Databases ← Management** أنشئ قاعدة بيانات ومستخدم لها.
   - افتح **phpMyAdmin** ← اختر القاعدة ← **Import** ← ارفع الملف `database/ramanphone.sql`.
3. **أدخل بيانات القاعدة في `config.php`:**
   - انسخ `config.sample.php` إلى `config.php` (أو عدّل `config.php` مباشرة) وضع `db_host`, `db_name`, `db_user`, `db_pass` وغيّر `admin_path` لرابط لوحة تحكم خاص بك.

**الدخول الأول للوحة التحكم:**
- الرابط: `https://دومينك/admin` (أو المسار الذي وضعته في `admin_path`).
- رقم المدير الافتراضي: `07500000000` — كلمة المرور: `admin123` (**غيّر كلمة المرور فوراً بعد الدخول** وفعّل التحقق بخطوتين من تبويب الأمان).
- من **الإعدادات**: أضف مفتاح OTPIQ (وتأكّد من إطفاء `otp_test_mode` قبل الافتتاح)، وأضف توكن بوت تيليجرام، وانسخ أمر **Cron اليومي** وضعه في Hostinger ← Advanced ← Cron Jobs.

## التركيب

```
index.php            نقطة الدخول الوحيدة (كل الطلبات تمر من هنا عبر .htaccess)
config.sample.php    نموذج ملف الإعدادات (انسخه إلى config.php وأدخل بيانات MySQL)
app/Config           الإعدادات والاتصال بالقاعدة
app/Core             Router · Request · Response · Auth · Csrf · Lang · View · Validator · RateLimiter · SqlRunner …
app/Middleware       Auth · StaffRbac · Csrf · Maintenance · RateLimit
app/Models           Product · Order · Repair · TradeIn · Coupon · Setting · Wishlist · StockMovement …
app/Controllers      واجهات الزبون + Admin/ + SeoController (صفحات SSR، sitemap، robots، الطباعة)
app/Services         Otpiq · Telegram · ImageUpload · Totp · Backup · Search · Seo · HttpClient
app/Views            قوالب PHP (المتجر، الأخطاء، الطباعة A4/80mm، شهادة الضمان، اللوحة)
js/store/            وحدات واجهة المتجر (core · chrome · cart · catalog · product · account · repair · tools · main)
admin/js/            وحدات لوحة التحكم (core · dashboard · orders · products · catalog · repairs · settings · main)
lang/{ku,ar,en}.php  نصوص السيرفر  —  js/i18n.js و admin/i18n.js نصوص الواجهات
database/            ramanphone.sql (ملف الرفع الكامل) + schema.sql + seed.sql + migrations
storage/backups      النسخ الاحتياطية اليومية (محمي من الوصول)
uploads/             الصور المرفوعة (ممنوع تشغيل أي سكربت فيه)
```

## أهم المميزات

- **روابط SEO بكل لغة:** `/ku/…` `/ar/…` `/en/…`، صفحات منتجات وأقسام بأسماء مقروءة، `/p/12` يحوّل 301 للرابط الصحيح، canonical و hreflang و Open Graph و JSON-LD، `sitemap.xml` و `robots.txt`.
- **الأسعار بالدينار فقط** للزبون (مساعد الدولار للمدير فقط).
- **رمز التحقق عبر OTPIQ** مع حماية: رمز عشوائي، تخزين مشفّر، 5 دقائق صلاحية، 5 محاولات، 60 ثانية بين الإرسال، وحدود لكل IP ولكل رقم.
- **تيليجرام:** طلبات جديدة، طلبات بقيمة عالية، إلغاء، تصليح، مخزون قليل — تختار اللغة والأحداث من الإعدادات.
- **المستعمل والمجدد + إكسسوارات موبايلي + التبديل + التصليح + الكاش باك والدعوات** مع صلاحيات الموظفين و2FA ونسخ احتياطي يومي.

- **حسابات العمال والبيع بالمحل:** من «مدراء النظام» تضيف عامل برقمه واسمه وكلمة سر وتختار صلاحيته (مثل «بائع»). البائع يدخل للوحة التحكم ويبيع من صفحة «🧾 البيع بالمحل» (بحث، سلة، خصم بحد أعلى من الإعدادات، وصل 80mm)، والمخزون ينقص تلقائياً. يكدر يضيف منتجات بدون ما يشوف أسعار الشراء، وما يكدر يحذف أو يغيّر الأسعار بالجملة، ويعدّل بس المنتجات اللي ضافها. المالك يشوف مبيعات كل عامل هذا الشهر ويكدر يغيّر كلمة سره.
