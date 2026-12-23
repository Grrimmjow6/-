import crypto from 'node:crypto';
import { Bot, InlineKeyboard, InputFile, webhookCallback } from 'grammy';
import { waitUntil } from '@vercel/functions';
import { config, LIMITS } from './config.js';
import { STYLES, getStyle } from './styles.js';
import { createPlan, startProduction, STARTABLE } from './pipeline.js';
import { store } from './store.js';
import { kick } from './runner.js';

export const bot = config.telegramToken ? new Bot(config.telegramToken) : null;

/** Telegram echoes this back on each webhook call, proving the call is really from Telegram. */
export const webhookSecret = crypto.createHash('sha256').update(`webhook:${config.telegramToken}`).digest('hex');

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const price = (usd) => (config.engine === 'free' ? '💚 مجاني' : `💵 تقريباً $${usd}`);
const allowed = (ctx) => config.allowedTelegramUsers.includes(String(ctx.from?.id || ''));

function planText({ plan, estimate, input }) {
  return [
    `🎬 <b>${esc(plan.title_ar)}</b>`,
    esc(plan.logline_ar),
    '',
    ...plan.scenes.map((s, i) => `${i + 1}. (${s.duration} ث) ${esc((s.caption_ar || s.prompt).slice(0, 200))}`),
    '',
    `🎨 ${getStyle(input.styleId).name} · 📐 ${input.aspect} · ⏱ ${estimate.seconds} ثانية · ${price(estimate.usd)}`,
  ].join('\n');
}

function progressText(job) {
  const icon = { done: '✅', generating: '⏳' };
  const scenes = job.plan.scenes.map((s, i) => `${icon[s.status] || '▫️'} مشهد ${i + 1}`).join('\n');
  return `🎞 <b>${esc(job.plan.title_ar)}</b>\n\n${scenes}\n\n${esc(job.log.at(-1)?.msg || '')}`;
}

/** Called after every saved change of a job; keeps its Telegram message up to date. */
export async function notifyTelegram(job) {
  if (!bot || !job.telegram) return;
  const { chatId, messageId } = job.telegram;
  if (job.status === 'done') {
    const video = new InputFile(await store.getFile(job.id, job.output), 'animation.mp4');
    await bot.api.sendVideo(chatId, video, { caption: `🎬 ${job.plan.title_ar}`, supports_streaming: true });
    await bot.api.deleteMessage(chatId, messageId).catch(() => {});
  } else if (job.status === 'failed' || job.status === 'waiting') {
    const kb = new InlineKeyboard().text('▶️ متابعة', `go:${job.id}`);
    await bot.api.editMessageText(chatId, messageId, `⏸ توقف الإنتاج: ${job.error}`, { reply_markup: kb });
  } else {
    await bot.api.editMessageText(chatId, messageId, progressText(job), { parse_mode: 'HTML' });
  }
}

if (bot) {
  bot.use(async (ctx, next) => {
    if (allowed(ctx)) return next();
    if (ctx.callbackQuery) await ctx.answerCallbackQuery();
    if (ctx.chat?.type === 'private') {
      await ctx.reply(`هذا البوت خاص. رقم حسابك: ${ctx.from?.id}\nصاحب البوت يضيفه إلى ALLOWED_TELEGRAM_USERS.`);
    }
  });

  bot.command('start', (ctx) => ctx.reply(
    'أهلاً بك في استوديو الأنميشن 🎬\n\n• اكتب فكرتك (مثلاً: قطة صغيرة تتعلم تطير بين الغيوم)\n• أو أرسل صورة مع وصف، وسأحوّلها إلى فيديو أنميشن.',
  ));

  const styles = () => {
    const kb = new InlineKeyboard();
    STYLES.forEach((s, i) => {
      kb.text(`${s.emoji} ${s.name}`, `style:${s.id}`);
      if (i % 3 === 2) kb.row();
    });
    return { reply_markup: kb };
  };

  bot.on('message:text', async (ctx) => {
    if (ctx.message.text.startsWith('/')) return;
    await store.saveSession(ctx.chat.id, { idea: ctx.message.text });
    await ctx.reply('اختر الستايل:', styles());
  });

  bot.on('message:photo', async (ctx) => {
    await store.saveSession(ctx.chat.id, { idea: ctx.message.caption || '', photoId: ctx.message.photo.at(-1).file_id });
    await ctx.reply('وصلت الصورة 👌 اختر الستايل:', styles());
  });

  bot.callbackQuery(/^style:(\w+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const s = await store.getSession(ctx.chat.id);
    await store.saveSession(ctx.chat.id, { ...s, styleId: ctx.match[1] });
    const kb = new InlineKeyboard().text('📱 طولي', 'aspect:9:16').text('🖥 عرضي', 'aspect:16:9').text('⬛ مربع', 'aspect:1:1');
    await ctx.editMessageText('اختر شكل الفيديو:', { reply_markup: kb });
  });

  bot.callbackQuery(/^aspect:(\d+:\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const s = await store.getSession(ctx.chat.id);
    await store.saveSession(ctx.chat.id, { ...s, aspect: ctx.match[1] });
    const kb = new InlineKeyboard();
    [5, 10, 15, 30, 60].filter((n) => n <= config.maxTotalSeconds).forEach((n) => kb.text(`${n} ث`, `len:${n}`));
    await ctx.editMessageText('كم مدة الفيديو؟', { reply_markup: kb });
  });

  bot.callbackQuery(/^len:(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const s = await store.getSession(ctx.chat.id);
    if (!s.idea && !s.photoId) return ctx.editMessageText('أرسل فكرتك أو صورتك من جديد.');
    await ctx.editMessageText('✍️ المخرج يكتب السيناريو…');
    try {
      const job = await createPlan(
        { idea: s.idea, styleId: s.styleId, aspect: s.aspect, totalSeconds: ctx.match[1] },
        { image: s.photoId && (await downloadPhoto(ctx, s.photoId)), source: 'telegram', owner: String(ctx.chat.id) },
      );
      const kb = new InlineKeyboard().text('🎬 أنتج الفيديو', `go:${job.id}`).row().text('🔁 خطة أخرى', `len:${ctx.match[1]}`);
      await ctx.editMessageText(planText(job), { parse_mode: 'HTML', reply_markup: kb });
    } catch (err) {
      const kb = new InlineKeyboard().text('🔁 حاول مرة أخرى', `len:${ctx.match[1]}`);
      await ctx.editMessageText(`حدث خطأ: ${err.message}`, { reply_markup: kb });
    }
  });

  bot.callbackQuery(/^go:([a-f0-9]{8})$/, async (ctx) => {
    const job = await store.getJob(ctx.match[1]);
    if (job?.owner !== String(ctx.chat.id)) return ctx.answerCallbackQuery('الطلب غير موجود');
    if (!STARTABLE.includes(job.status)) return ctx.answerCallbackQuery('هذا الطلب بدأ أو انتهى');
    await ctx.answerCallbackQuery('بدأ الإنتاج 🎬');
    await ctx.editMessageReplyMarkup();
    const msg = await ctx.reply('⏳ بدأ الإنتاج… سأرسل لك الفيديو فور جاهزيته.');
    try {
      await startProduction(job.id, { extra: { telegram: { chatId: ctx.chat.id, messageId: msg.message_id } } });
      kick(job.id);
    } catch (err) {
      await ctx.reply(`حدث خطأ: ${err.message}`);
    }
  });

  bot.catch((err) => console.error('telegram error:', err.message));
}

async function downloadPhoto(ctx, fileId) {
  const file = await ctx.api.getFile(fileId);
  const res = await fetch(`https://api.telegram.org/file/bot${config.telegramToken}/${file.file_path}`);
  if (!res.ok) throw new Error('تعذّر تحميل الصورة');
  return { buffer: Buffer.from(await res.arrayBuffer()), mimetype: 'image/jpeg' };
}

const handle = bot && webhookCallback(bot, 'express', { secretToken: webhookSecret, timeoutMilliseconds: 280_000 });

/** Vercel route. Answers Telegram at once and works afterwards, so Telegram never re-sends. */
export async function telegramWebhook(req, res) {
  if (!bot) return res.sendStatus(404);
  if (req.get('x-telegram-bot-api-secret-token') !== webhookSecret) return res.sendStatus(401);
  if (!config.onVercel) return handle(req, res);
  waitUntil((async () => {
    await bot.init();
    await bot.handleUpdate(req.body);
  })().catch((err) => console.error('telegram update failed:', err.message)));
  res.sendStatus(200);
}
