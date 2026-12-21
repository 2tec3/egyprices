# اسعار مصر — نشر تلقائي

- `site/` ملفات الموقع الثابتة (اللي بتتنشر على Surge).
- `tools/make-snapshot.py` بيبني `site/snap/` من قاعدة Supabase (أسعار + أخبار + ملف لكل مقال).
- `tools/compare-snapshot.py` بيقارن الملف المبني باللي على الموقع، والنشر بيحصل بس لو اتغير.
- `.github/workflows/publish-surge.yml` بيشغّل الاتنين كل 15 دقيقة، أو يدوي من تبويب Actions (مع خيار force).

## أسرار ومتغيرات الريبو
| النوع | الاسم | القيمة |
|---|---|---|
| Secret | `SURGE_TOKEN` | توكن Surge (`surge token`) |
| Secret | `SURGE_LOGIN` | إيميل حساب Surge |
| Secret | `SUPABASE_URL` | رابط المشروع |
| Secret | `SUPABASE_KEY` | المفتاح العام (publishable) |
| Variable | `SITE_DOMAIN` | الدومين اللي بيتنشر عليه |
| Variable | `SITE_URL` | نفس الدومين ببداية https:// |

## ملاحظات
- المفتاح العام (publishable) مش سر، بس سايبه secret عشان مايتلزقش في الكود.
- توكن Surge **سر فعلًا**: بيتحط في Secrets بس، ومش بيوصل للمتصفح أبدًا.

## المسار الفوري (اختياري)
`supabase/notify-publish.sql` بيعمل triggers على جداول المحتوى، وكل تعديل بينادي
`repository_dispatch` (event_type = content_changed) على GitHub. التوكن بيتقرا من
Supabase Vault (`github_dispatch_token`)، مش من الكود ومش من المتصفح.
`supabase/_test-rollback.sql` اختبار داخل transaction بيترجع بـrollback، على URL وهمي.
