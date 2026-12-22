# 🎬 استوديو الأنميشن — Animation Agent

يحوّل **أفكارك المكتوبة** و**صورك** إلى **فيديو أنميشن** بـ 9 ستايلات، من موقع عربي أو من بوت تيليجرام.
يشتغل بموديلات **مجانية** بالكامل، ومصمم للنشر على Vercel و Supabase (الخطط المجانية).

## شلون يشتغل؟

| الخطوة | الأداة | الكلفة |
| --- | --- | --- |
| ① كتابة السيناريو وتقسيم المشاهد | موديلات `:free` على OpenRouter (تنتقل للتالي إذا واحد مزدحم) | مجاني |
| ② تحويل صورتك للستايل | FLUX.2 klein على Hugging Face | مجاني |
| ③ توليد المشاهد مع الصوت | LTX-2.5، وإذا فشل LTX-2.3، على Hugging Face | مجاني |
| ④ ربط المشاهد بفيديو واحد | ffmpeg | مجاني |
| الحفظ | Supabase (قاعدة بيانات + ملفات خاصة بروابط مؤقتة) | مجاني |

كل مشهد يبدأ من آخر لقطة بالمشهد اللي قبله، وتقدر تعدّل السيناريو قبل الإنتاج.

## حدود المجاني

- Hugging Face تعطي الحساب المجاني **5 دقايق GPU كل 24 ساعة**. إذا خلصت، الإنتاج يتوقف والمشاهد الجاهزة تبقى محفوظة، وتضغط **كمّل** بعد ما ترجع الحصة.
- كل مشهد 5 ثواني كحد أقصى، وأقصى طول للفيديو 30 ثانية (`MAX_TOTAL_SECONDS`).
- الموديلات مشتركة ويا ناس ثانين، فأحياناً أكو طابور أو تتوقف مؤقتاً.
- Supabase توقف المشاريع المجانية بعد أسبوع بدون استعمال (ترجّعها من لوحة التحكم)، ومساحة الملفات 1GB.

## التشغيل على جهازك

```bash
npm install
cp .env.example .env    # وحط OPENROUTER_API_KEY و HF_TOKEN
npm start               # http://localhost:3000
MOCK=1 npm start        # تجربة بدون أي مفاتيح
npm test
```

## النشر

1. **Supabase**: مشروع جديد ← SQL Editor ← الصق [`supabase/schema.sql`](supabase/schema.sql) ← Run.
2. **Vercel**: Add New Project ← اختار الريبو ← **Root Directory = `animation-agent`** ← Framework = Other.
3. حط المتغيرات: `OPENROUTER_API_KEY`، `HF_TOKEN`، `SUPABASE_URL`، `SUPABASE_SECRET_KEY`، `APP_PASSWORD`، وبعدها Deploy.

`SUPABASE_SECRET_KEY` من Supabase ← Settings ← API Keys ← Secret key. لا تحطه بأي مكان غير متغيرات Vercel.

**تيليجرام (اختياري):** خذ توكن من [@BotFather](https://t.me/BotFather)، ضيف `TELEGRAM_BOT_TOKEN` و `ALLOWED_TELEGRAM_USERS` على Vercel، وشغّل مرة وحدة من جهازك (ونفس التوكن بملف `.env`):
`PUBLIC_URL=https://your-site.vercel.app npm run webhook`

## هيكل المشروع

```
api/index.js     مدخل Vercel
src/
  director.js    فكرة ← سيناريو
  spaces.js      الموديلات المجانية على Hugging Face
  openrouter.js  المخرج، و HappyWan المدفوع (ENGINE=openrouter)
  pipeline.js    الإنتاج بخطوات قصيرة تنحفظ وتستكمل
  runner.js      التشغيل بالخلفية على Vercel ومحلياً
  store.js       Supabase أو ملفات محلية
  ffmpeg.js  server.js  telegram.js  styles.js  config.js  cli.js
public/          الواجهة
supabase/        الجداول
```
