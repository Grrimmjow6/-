# 🎬 استوديو الأنميشن — Animation Agent

يحوّل **أفكارك المكتوبة** و**صورك** إلى **فيديو أنميشن** بتسعة ستايلات، من موقع عربي أو من بوت تيليجرام.
يعمل بنماذج **مجانية** بالكامل، وهو مصمم للنشر على Vercel و Supabase (الخطط المجانية).

## كيف يعمل؟

| الخطوة | الأداة | التكلفة |
| --- | --- | --- |
| ① كتابة السيناريو وتقسيم المشاهد | نماذج `:free` على OpenRouter (ينتقل إلى التالي إذا كان أحدها مزدحماً) | مجاني |
| ② رسم الشخصيات وأول لقطة لكل مشهد (أو تحويل صورتك إلى الستايل) | FLUX.2 klein على Hugging Face | مجاني |
| ③ تحريك المشاهد مع الصوت | LTX-2.5 (حتى 5 ثوانٍ) و LTX-2.3 (حتى 10) على Hugging Face | مجاني |
| ④ التكبير إلى 1080p (720p إذا تجاوز الفيديو 90 ثانية) وجمع المشاهد | ffmpeg | مجاني |
| الحفظ | Supabase (قاعدة بيانات + ملفات خاصة بروابط مؤقتة) | مجاني |

- **ثبات الشخصيات:** تُرسم كل شخصية مرة واحدة، ثم تُرسم أول لقطة في كل مشهد من هذه الرسمة، ويتكرر وصفها حرفياً في كل مشهد. ويمكن حفظ الشخصية واستخدامها في فيديوهات أخرى.
- **لقطة متواصلة (اختياري):** يبدأ كل مشهد من آخر لقطة في المشهد السابق.
- **طريقة التحريك:** حركة كاملة، أو صور بحركة كاميرا (لا تحتاج GPU)، أو مزيج، أو مقاطع ترفعها أنت (من Google Flow مثلاً) ويجمعها الموقع. ويمكن اختيارها لكل مشهد، ورفع صورة أو فيديو لأي مشهد.
- يمكنك تعديل السيناريو قبل الإنتاج، وإعادة مشهد واحد بعده دون بقية المشاهد.

## حدود الخطة المجانية

- تمنح Hugging Face الحساب المجاني **5 دقائق GPU كل 24 ساعة**، ومعها حد لعدد مرات التشغيل. إذا انتهت يبقى كل ما أُنجز محفوظاً، ويكمل الإنتاج وحده بعد تجددها (بمجدول قاعدة البيانات، راجع آخر `supabase/schema.sql`).
- الفيديو 180 ثانية كحد أقصى (`MAX_TOTAL_SECONDS`)، والفيديو الطويل يحتاج أكثر من يوم.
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
