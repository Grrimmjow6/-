# 🎬 استوديو الأنميشن — Animation Agent

يحوّل **أفكارك المكتوبة** و**صورك** إلى **فيديو أنميشن** بتسعة ستايلات، من موقع عربي أو من بوت تيليجرام.
يعمل بنماذج **مجانية** بالكامل، وهو مصمم للنشر على Vercel و Supabase (الخطط المجانية).

## كيف يعمل؟

| الخطوة | الأداة | التكلفة |
| --- | --- | --- |
| ① كتابة السيناريو وتقسيم المشاهد | نماذج `:free` على OpenRouter (ينتقل إلى التالي إذا كان أحدها مزدحماً) | مجاني |
| ② تحويل صورتك إلى الستايل | FLUX.2 klein على Hugging Face | مجاني |
| ③ توليد المشاهد مع الصوت | LTX-2.5، وإذا فشل LTX-2.3، على Hugging Face | مجاني |
| ④ جمع المشاهد في فيديو واحد | ffmpeg | مجاني |
| الحفظ | Supabase (قاعدة بيانات + ملفات خاصة بروابط مؤقتة) | مجاني |

يبدأ كل مشهد من آخر لقطة في المشهد السابق، ويمكنك تعديل السيناريو قبل الإنتاج.

## حدود الخطة المجانية

- تمنح Hugging Face الحساب المجاني **5 دقائق GPU كل 24 ساعة**. إذا انتهت يتوقف الإنتاج وتبقى المشاهد الجاهزة محفوظة، ثم تضغط **متابعة** بعد تجدد الحصة.
- مدة كل مشهد 5 ثوانٍ كحد أقصى، والفيديو 30 ثانية (`MAX_TOTAL_SECONDS`).
- النماذج مشتركة مع مستخدمين آخرين، فقد يوجد طابور انتظار أو توقف مؤقت.
- توقف Supabase المشاريع المجانية بعد أسبوع بلا استخدام (تعيد تشغيلها من لوحة التحكم)، ومساحة الملفات 1GB.

## التشغيل على جهازك

```bash
npm install
cp .env.example .env    # ثم أضف OPENROUTER_API_KEY و HF_TOKEN
npm start               # http://localhost:3000
MOCK=1 npm start        # تجربة بدون أي مفاتيح
npm test
```

## النشر

1. **Supabase**: مشروع جديد ← SQL Editor ← الصق [`supabase/schema.sql`](supabase/schema.sql) ← Run.
2. **Vercel**: Add New Project ← اختر المستودع ← **Root Directory = `animation-agent`** ← Framework = Other.
3. أضف المتغيرات `OPENROUTER_API_KEY` و `HF_TOKEN` و `SUPABASE_URL` و `SUPABASE_SECRET_KEY` و `APP_PASSWORD`، ثم Deploy.

تجد `SUPABASE_SECRET_KEY` في Supabase ← Settings ← API Keys ← Secret key. لا تضعه في أي مكان غير متغيرات Vercel. ويمكن الاستغناء عنه بحساب محدود الصلاحيات (راجع `.env.example`).

**تيليجرام (اختياري):** خذ توكن من [@BotFather](https://t.me/BotFather)، وأضف `TELEGRAM_BOT_TOKEN` و `ALLOWED_TELEGRAM_USERS` في Vercel، ثم شغّل مرة واحدة من جهازك (مع التوكن نفسه في `.env`):
`PUBLIC_URL=https://your-site.vercel.app npm run webhook`

## هيكل المشروع

```
api/index.js     مدخل Vercel
src/
  director.js    فكرة ← سيناريو
  spaces.js      النماذج المجانية على Hugging Face
  openrouter.js  المخرج، و HappyWan المدفوع (ENGINE=openrouter)
  pipeline.js    الإنتاج بخطوات قصيرة تُحفظ ويمكن استكمالها
  runner.js      التشغيل في الخلفية على Vercel ومحلياً
  store.js       Supabase أو ملفات محلية
  ffmpeg.js  server.js  telegram.js  styles.js  config.js  cli.js
public/          الواجهة
supabase/        الجداول
```
