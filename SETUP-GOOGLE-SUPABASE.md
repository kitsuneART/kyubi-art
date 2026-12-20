# تفعيل تسجيل الدخول بـ Google عبر Supabase — KYUBI ART

النظام جاهز في الكود. يبقى الموقع يعمل بالوضع المحلي كما هو حتى تضع مفتاحَي Supabase في `js/config.js`.
اتبع الخطوات بالترتيب. في الأمثلة استبدل:
- `<USER>.github.io/kyubi-art` برابط موقعك على GitHub Pages (أو الدومين الخاص بك).
- `<REF>` بمعرّف مشروع Supabase (يظهر في رابط المشروع `https://<REF>.supabase.co`).

---

## أولاً: Supabase (الجزء 1)
1. أنشئ حساباً على [supabase.com](https://supabase.com) ثم **New project**. اختر منطقة قريبة (مثل Frankfurt) وكلمة مرور قوية لقاعدة البيانات واحفظها عندك.
2. افتح **SQL Editor → New query**، والصق محتوى الملف `backend/supabase-schema.sql` كاملاً، ثم اضغط **Run**.
   هذا ينشئ الجداول وقواعد الحماية (RLS) والملف الشخصي التلقائي ومخزن الصور.
3. استعلام جديد: الصق محتوى `backend/seed.sql` واضغط **Run**. هذا ينقل محتوى الموقع الحالي (المنتجات والإعدادات) إلى قاعدة البيانات.
4. افتح **Authentication → Sign In / Providers → Google**. **انسخ رابط Callback URL** الظاهر هناك، وشكله:
   `https://<REF>.supabase.co/auth/v1/callback`. ستحتاجه في Google. لا تغلق الصفحة.

## ثانياً: Google Cloud
1. افتح [console.cloud.google.com](https://console.cloud.google.com) وأنشئ مشروعاً جديداً باسم `KYUBI ART`.
2. **Google Auth Platform** (أو APIs & Services → OAuth consent screen):
   - **Branding:** اسم التطبيق `KYUBI ART`، وبريد الدعم، وشعار اختياري. في **Authorized domains** أضف `supabase.co` و`github.io` (أو دومينك).
   - **Audience:** اختر **External**، ثم **Publish app** حتى يستطيع أي زائر الدخول.
     الصلاحيات المطلوبة هي الاسم والصورة والبريد فقط، فلا تحتاج مراجعة من Google.
   - **Data Access:** اترك الصلاحيات الافتراضية (`openid`، `email`، `profile`).
3. **Clients → Create client:**
   - **Application type:** Web application، والاسم `KYUBI ART Web`.
   - **Authorized JavaScript origins:** `https://<USER>.github.io` (ودومينك إن وجد).
   - **Authorized redirect URIs:** الصق رابط Supabase من الخطوة أولاً-4: `https://<REF>.supabase.co/auth/v1/callback`.
4. اضغط **Create** وانسخ **Client ID** و**Client secret**.
   ⚠️ الـ Client secret سرّي: يوضع في Supabase فقط، ولا يوضع أبداً في ملفات الموقع أو GitHub.

## ثالثاً: Supabase (الجزء 2)
1. ارجع إلى **Authentication → Sign In / Providers → Google**. فعّل **Enable**، والصق **Client ID** و**Client secret**، ثم **Save**.
2. **Authentication → URL Configuration:**
   - **Site URL:** `https://<USER>.github.io/kyubi-art/`
   - **Redirect URLs:** أضف `https://<USER>.github.io/kyubi-art/`. وللتجربة على جهازك أضف أيضاً `http://localhost:8765/`.
3. **Project Settings → API Keys:** انسخ **Project URL** والمفتاح العام (**anon public** أو **publishable**).
   ⚠️ لا تنسخ **service_role** أو **secret**. هذه مفاتيح سرّية ولا توضع في الموقع أبداً.

## رابعاً: ربط الموقع
1. في `js/config.js` ضع القيمتين:
   ```js
   supabaseUrl:'https://<REF>.supabase.co',
   supabaseAnonKey:'<المفتاح العام anon / publishable>'
   ```
   المفتاح العام مصمَّم ليكون ظاهراً في المتصفح. الحماية الحقيقية تأتي من قواعد RLS في قاعدة البيانات.
2. تأكد أن `localAdmin:false`، ثم ارفع التعديل (commit) إلى GitHub. سينشر GitHub Pages الموقع تلقائياً.

## خامساً: اجعل حسابك أنت المالك (المدير)
1. افتح موقعك، واضغط أيقونة الحساب ثم **المتابعة باستخدام Google**، وادخل بحسابك أنت.
2. في Supabase افتح **SQL Editor** ونفّذ (ضع بريدك):
   ```sql
   insert into public.admins(user_id) select id from auth.users where email = 'بريدك@gmail.com';
   ```
3. حدّث الصفحة. سيظهر لك رابط لوحة التحكم.
   هذه الطريقة الوحيدة لإعطاء صلاحية الإدارة: لا يستطيع أي زائر إضافة نفسه، لأن جدول `admins` لا يمكن الوصول إليه من الموقع إطلاقاً.

## سادساً: تجربة
- افتح الموقع في نافذة خاصة (Incognito) وادخل بحساب Google آخر. يجب أن يظهر الاسم والصورة في أعلى الصفحة وفي «حسابي»، وألا يظهر رابط لوحة التحكم.
- قيّم منتجاً واحفظ مفضلة. ستظهر في **Table Editor → docs** باسم `reviews/<id>` و`profiles/<id>`.
- اضغط **تسجيل الخروج**، ثم أعد فتح الموقع: يجب أن تبقى خارج الحساب. وبعد الدخول مرة أخرى تبقى الجلسة محفوظة عند إعادة فتح الموقع.

---

## ما الذي يحمي بيانات الزوار؟
| البيانات | من يقرأها | من يعدّلها |
|---|---|---|
| الموقع المنشور `pub/*` وقائمة الإشراف | الجميع | المالك فقط |
| المسودة `draft/*` وسجل النسخ `versions/*` | المالك فقط | المالك فقط |
| تقييمات زائر `reviews/<id>` | الجميع (لتظهر تحت المنتج) | صاحبها فقط (والمالك للإشراف) |
| ملف زائر `profiles/<id>` (الاسم المستعار، النبذة، المفضلة) | صاحبه فقط (والمالك) | صاحبه فقط |
| جدول `members` (الاسم، الصورة، البريد) | صاحبه فقط (والمالك) | صاحبه: الاسم والصورة فقط |
| أسماء كاتبي التقييمات | الجميع: **الاسم الأول فقط** عبر `member_names` | — |
| الصور في Storage | الجميع | المالك فقط |
| جدول `admins` | لا أحد من الموقع | من SQL Editor فقط |

هذه القواعد مطبقة داخل قاعدة البيانات نفسها، فلا يمكن تجاوزها من المتصفح، حتى لو عدّل أحدهم كود الصفحة.
جرّبتها على قاعدة PostgreSQL محلية بسيناريوهات: زائر يحاول قراءة أو تعديل أو حذف بيانات زائر آخر، أو يكتب في الموقع، أو يجعل نفسه مديراً، أو يرفع صوراً. كلها رُفضت.

## ملاحظات
- **ما لم يُختبر:** لم أختبر على مشروع Supabase حقيقي ولا على Google فعلياً، لأن بيئة العمل لا تصل إليهما. اختبرت قواعد قاعدة البيانات على PostgreSQL محلية، والواجهة على محاكاة لـ Supabase.
- **رفع الصور:** صور المنتجات الجديدة من لوحة التحكم تُرفع إلى Storage (bucket باسم `images`).
- **المساعد الذكي:** يبقى كما هو، ويعمل فقط إذا وضعت `aiEndpoint`.
- **حذف حساب:** إذا أردت حذف حساب زائر: **Authentication → Users → Delete user**. يُحذف معه سجله في `members` تلقائياً.
