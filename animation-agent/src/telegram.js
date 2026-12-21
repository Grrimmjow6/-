import { Bot, InlineKeyboard, InputFile } from 'grammy';
import { config, VIDEO_LIMITS } from './config.js';
import { STYLES, getStyle } from './styles.js';
import { createPlan, startProduction, getJob, events, jobFile } from './pipeline.js';

const sessions = new Map(); // chatId -> { idea, image, styleId, aspect, resolution }
const watchers = new Map(); // jobId -> { chatId, messageId, lastText, lastAt }

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const session = (chatId) => {
  if (!sessions.has(chatId)) sessions.set(chatId, { resolution: config.defaultResolution });
  return sessions.get(chatId);
};

function allowed(ctx) {
  const id = String(ctx.from?.id || '');
  return config.allowedTelegramUsers.includes(id);
}

function styleKeyboard() {
  const kb = new InlineKeyboard();
  STYLES.forEach((s, i) => {
    kb.text(`${s.emoji} ${s.name}`, `style:${s.id}`);
    if (i % 3 === 2) kb.row();
  });
  return kb;
}

function planText(job) {
  const { plan, estimate, input } = job;
  const lines = [
    `🎬 <b>${esc(plan.title_ar)}</b>`,
    plan.logline_ar ? esc(plan.logline_ar) : '',
    '',
    ...plan.scenes.map((s, i) => `${i + 1}. (${s.duration} ث) ${esc(s.caption_ar || s.prompt.slice(0, 120))}`),
    '',
    `🎨 ${getStyle(input.styleId).name} · 📐 ${input.aspect} · 🖥 ${input.resolution}`,
    `⏱ ${estimate.seconds} ثانية · 💵 تقريباً $${estimate.usd}`,
  ];
  return lines.filter((l, i) => l !== '' || i > 0).join('\n');
}

function progressText(job) {
  const scenes = job.plan.scenes
    .map((s, i) => `${s.status === 'done' ? '✅' : s.status === 'generating' ? '⏳' : '▫️'} مشهد ${i + 1}`)
    .join('\n');
  const last = job.log[job.log.length - 1]?.msg || '';
  return `🎞 <b>${esc(job.plan.title_ar)}</b>\n\n${scenes}\n\n${esc(last)}`;
}

export function startTelegram() {
  if (!config.telegramToken) return null;
  const bot = new Bot(config.telegramToken);

  bot.command('start', (ctx) => {
    if (!allowed(ctx)) {
      return ctx.reply(
        `أهلاً! هذا البوت خاص.\nرقم حسابك: ${ctx.from.id}\nأضفه إلى ALLOWED_TELEGRAM_USERS في ملف .env وأعد تشغيل البوت.`,
      );
    }
    return ctx.reply(
      'هلا بيك في استوديو الأنميشن 🎬\n\n' +
        '• اكتب فكرتك (مثلاً: قطة صغيرة تتعلم تطير بين الغيوم) أو\n' +
        '• ارسل صورة مع وصف، وأنا أحولها لفيديو أنميشن.\n\n' +
        'أوامر: /quality للجودة',
    );
  });

  // Everything below is for allowed users only.
  bot.use(async (ctx, next) => {
    if (allowed(ctx)) return next();
    if (ctx.callbackQuery) await ctx.answerCallbackQuery();
    return ctx.reply(`البوت خاص. رقم حسابك: ${ctx.from?.id}`);
  });

  bot.command('quality', (ctx) => {
    const kb = new InlineKeyboard();
    VIDEO_LIMITS.resolutions.forEach((r) => kb.text(`${r} ($${VIDEO_LIMITS.pricePerSecond[r]}/ث)`, `res:${r}`));
    return ctx.reply(`الجودة الحالية: ${session(ctx.chat.id).resolution}`, { reply_markup: kb });
  });

  bot.on('message:text', (ctx) => {
    if (ctx.message.text.startsWith('/')) return;
    const s = session(ctx.chat.id);
    Object.assign(s, { idea: ctx.message.text, image: null });
    return ctx.reply('اختار الستايل:', { reply_markup: styleKeyboard() });
  });

  bot.on('message:photo', async (ctx) => {
    const photo = ctx.message.photo[ctx.message.photo.length - 1];
    const file = await ctx.api.getFile(photo.file_id);
    const res = await fetch(`https://api.telegram.org/file/bot${config.telegramToken}/${file.file_path}`);
    if (!res.ok) return ctx.reply('ما كدرت أحمّل الصورة، جرب مرة ثانية.');
    const s = session(ctx.chat.id);
    Object.assign(s, {
      idea: ctx.message.caption || '',
      image: { buffer: Buffer.from(await res.arrayBuffer()), mimetype: 'image/jpeg' },
    });
    return ctx.reply('وصلت الصورة 👌 اختار الستايل:', { reply_markup: styleKeyboard() });
  });

  bot.callbackQuery(/^res:(.+)$/, async (ctx) => {
    session(ctx.chat.id).resolution = ctx.match[1];
    await ctx.answerCallbackQuery(`الجودة: ${ctx.match[1]}`);
    return ctx.editMessageText(`الجودة الحالية: ${ctx.match[1]}`);
  });

  bot.callbackQuery(/^style:(.+)$/, async (ctx) => {
    const s = session(ctx.chat.id);
    if (!s.idea && !s.image) return ctx.answerCallbackQuery('ارسل فكرة أو صورة أولاً');
    s.styleId = ctx.match[1];
    await ctx.answerCallbackQuery();
    const kb = new InlineKeyboard()
      .text('📱 طولي 9:16', 'aspect:9:16')
      .text('🖥 عرضي 16:9', 'aspect:16:9')
      .text('⬛ مربع 1:1', 'aspect:1:1');
    return ctx.editMessageText(`الستايل: ${getStyle(s.styleId).emoji} ${getStyle(s.styleId).name}\nاختار شكل الفيديو:`, { reply_markup: kb });
  });

  bot.callbackQuery(/^aspect:(.+)$/, async (ctx) => {
    const s = session(ctx.chat.id);
    s.aspect = ctx.match[1];
    await ctx.answerCallbackQuery();
    const kb = new InlineKeyboard();
    [5, 10, 15, 30, 45].filter((n) => n <= config.maxTotalSeconds).forEach((n) => kb.text(`${n} ث`, `len:${n}`));
    return ctx.editMessageText('كم طول الفيديو؟', { reply_markup: kb });
  });

  bot.callbackQuery(/^len:(\d+)$/, async (ctx) => {
    const s = session(ctx.chat.id);
    if (!s.styleId) return ctx.answerCallbackQuery('ابدأ من جديد: ارسل فكرتك');
    await ctx.answerCallbackQuery();
    await ctx.editMessageText('✍️ المخرج يكتب السيناريو…');
    const job = await createPlan(
      { idea: s.idea, styleId: s.styleId, aspect: s.aspect, resolution: s.resolution, totalSeconds: Number(ctx.match[1]) },
      { image: s.image, source: 'telegram', owner: String(ctx.chat.id) },
    );
    if (job.status === 'failed') return ctx.editMessageText(`صار خطأ: ${job.error}`);
    const kb = new InlineKeyboard().text('🎬 أنتج الفيديو', `go:${job.id}`).row().text('🔁 خطة ثانية', `len:${ctx.match[1]}`);
    return ctx.editMessageText(planText(job), { parse_mode: 'HTML', reply_markup: kb });
  });

  bot.callbackQuery(/^go:([a-f0-9]{8})$/, async (ctx) => {
    const job = getJob(ctx.match[1]);
    if (!job || job.owner !== String(ctx.chat.id)) return ctx.answerCallbackQuery('الطلب غير موجود');
    if (job.status !== 'planned') return ctx.answerCallbackQuery('هذا الطلب بدأ أو انتهى');
    await ctx.answerCallbackQuery('بدأ الإنتاج 🎬');
    await ctx.editMessageReplyMarkup({ reply_markup: undefined });
    const msg = await ctx.reply('⏳ بدأ الإنتاج… راح أرسلك الفيديو أول ما يجهز (عادة كم دقيقة).');
    watchers.set(job.id, { chatId: ctx.chat.id, messageId: msg.message_id, lastText: '', lastAt: 0 });
    try {
      startProduction(job);
    } catch (err) {
      watchers.delete(job.id);
      return ctx.reply(`صار خطأ: ${err.message}`);
    }
  });

  events.on('update', async (job) => {
    const w = watchers.get(job.id);
    if (!w) return;
    try {
      if (job.status === 'done') {
        watchers.delete(job.id);
        await bot.api.deleteMessage(w.chatId, w.messageId).catch(() => {});
        const cost = job.actualCostUsd ? ` · 💵 $${job.actualCostUsd}` : '';
        await bot.api.sendVideo(w.chatId, new InputFile(jobFile(job, job.output)), {
          caption: `🎬 ${job.plan.title_ar}${cost}`,
          supports_streaming: true,
        });
      } else if (job.status === 'failed') {
        watchers.delete(job.id);
        await bot.api.editMessageText(w.chatId, w.messageId, `❌ فشل الإنتاج: ${job.error}`);
      } else {
        const text = progressText(job);
        if (text === w.lastText || Date.now() - w.lastAt < 3000) return;
        w.lastText = text;
        w.lastAt = Date.now();
        await bot.api.editMessageText(w.chatId, w.messageId, text, { parse_mode: 'HTML' });
      }
    } catch (err) {
      console.error('telegram update failed:', err.message);
    }
  });

  bot.catch((err) => console.error('telegram error:', err.message));
  bot.start({ onStart: (me) => console.log(`Telegram bot @${me.username} is running`) });
  if (!config.allowedTelegramUsers.length) {
    console.warn('ALLOWED_TELEGRAM_USERS is empty: the bot will only tell people their id until you add yours.');
  }
  return bot;
}
