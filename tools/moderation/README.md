# فلترة التعليقات

- `backend/moderation.sql`: الفحص كله داخل قاعدة البيانات. يُشغَّل بعد `supabase-schema.sql`، وإعادة تشغيله لا تحذف تقييماً أو كلمة أو حظراً.
- **قائمة الكلمات ليست هنا.** المستودع عام، وكل ملف فيه يمكن لأي زائر فتحه. القائمة محفوظة في قاعدة البيانات فقط وتُدار من لوحة الإدارة، تبويب «التعليقات».
- `model.py`: يولّد درجات أزواج الحروف التي تميّز الكلام المفهوم من الحروف العشوائية (`kmod.model`).
  البيانات من [wordfreq](https://github.com/rspeer/wordfreq) (Robyn Speer)، ورخصتها CC BY-SA 4.0. الدرجات المشتقة منها في ملف SQL بالرخصة نفسها.

الاختبار على قاعدة PostgreSQL محلية وفارغة، وليس على قاعدة الموقع:

```bash
psql -v ON_ERROR_STOP=1 -f tools/test/moderation-stub.sql -f backend/supabase-schema.sql -f backend/moderation.sql -f tools/test/moderation.sql
```
