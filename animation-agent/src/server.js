import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, LIMITS, ASPECTS, MAX_CAST } from './config.js';
import { STYLES } from './styles.js';
import { createPlan, startProduction, redoScene, resumeWaiting, sceneUpload, useUpload } from './pipeline.js';
import { store, usingSupabase } from './store.js';
import { kick } from './runner.js';
import { telegramWebhook } from './telegram.js';
import { GPUS, downloadModels, downloadPainter, renderBatch, sandboxStatus, runningSandboxes, stopSandbox } from './modal.js';

const upload = multer({
  limits: { fileSize: 4 * 1024 * 1024 }, // Vercel rejects bodies over 4.5MB; the page shrinks photos first
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
});

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

function auth(req, res, next) {
  if (!config.appPassword) {
    // A public site without a password would let anyone use up the owner's quota.
    if (config.onVercel) return res.status(503).json({ error: 'APP_PASSWORD غير مضبوط على السيرفر' });
    return next();
  }
  if (same(req.get('x-app-password') || '', config.appPassword)) return next();
  res.status(401).json({ error: 'كلمة السر غير صحيحة' });
}

/** What the browser sees: the job plus temporary links to its media. */
async function view(jobs, { scenes = true } = {}) {
  const paths = (j) => [
    j.output, ...(scenes ? [j.input.imageFile, j.styledImage, ...j.plan.scenes.flatMap((s) => [s.file, s.frame])] : []),
  ].filter(Boolean).map((n) => `${j.id}/${n}`).concat(scenes ? (j.plan.cast || []).map((c) => c.ref).filter(Boolean) : []);
  const links = await store.links([...new Set(jobs.flatMap(paths))]);
  return jobs.map((j) => {
    const link = (name) => (name && links.get(`${j.id}/${name}`)) || null;
    return {
      id: j.id, createdAt: j.createdAt, status: j.status, error: j.error, input: j.input, estimate: j.estimate,
      log: j.log.slice(-30), editable: j.version === 2,
      styledImageUrl: link(j.styledImage),
      videoUrl: link(j.output),
      plan: {
        ...j.plan,
        cast: (j.plan.cast || []).map(({ id, name, name_ar, look, ref }) => ({
          id, name: name_ar || name, look, imageUrl: (ref && links.get(ref)) || null, saved: !!ref?.startsWith('characters/'),
        })),
        scenes: j.plan.scenes.map(({ prompt, duration, caption_ar, status, file, frame, motion = 'ai', source }, i) => ({
          prompt, duration, caption_ar, status, motion, uploaded: !!source, videoUrl: link(file),
          frameUrl: link(frame || (i === 0 && (j.styledImage || j.input.imageFile))),
        })),
      },
    };
  });
}
const viewOne = async (job) => (await view([job]))[0];

const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => {
    console.error(err);
    res.status(400).json({ error: err.message });
  });

export function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/config', (_req, res) =>
    res.json({
      styles: STYLES.map(({ id, name, emoji }) => ({ id, name, emoji })),
      resolutions: LIMITS.resolutions,
      aspects: ASPECTS,
      pricePerSecond: LIMITS.pricePerSecond,
      minScene: LIMITS.minScene,
      maxScene: LIMITS.maxScene,
      maxTotalSeconds: config.maxTotalSeconds,
      maxCast: MAX_CAST,
      defaults: { resolution: config.defaultResolution, aspect: config.defaultAspect },
      passwordRequired: !!config.appPassword,
      free: config.engine === 'free',
      mock: config.mock,
      engine: LIMITS.label,
    }));

  app.param('id', (_req, res, next, id) => (/^[a-f0-9]{8}$/.test(id) ? next() : res.status(404).json({ error: 'غير موجود' })));

  app.post('/api/plan', auth, upload.single('image'), wrap(async (req, res) => {
    const image = req.file && { buffer: req.file.buffer, mimetype: req.file.mimetype };
    res.json(await viewOne(await createPlan(req.body, { image, characterIds: String(req.body.characterIds || '').split(',').filter(Boolean) })));
  }));

  // Approve a plan, or resume a job that stopped (finished scenes are kept).
  app.post('/api/jobs/:id/generate', auth, wrap(async (req, res) => {
    const job = await startProduction(req.params.id, { scenes: req.body?.scenes });
    kick(job.id);
    res.json(await viewOne(job));
  }));

  // Carry on a running job. Harmless to repeat: a job is only ever worked on once at a time.
  app.post('/api/jobs/:id/continue', auth, (req, res) => {
    kick(req.params.id);
    res.status(202).json({ ok: true });
  });

  app.get('/api/jobs/:id', auth, wrap(async (req, res) => {
    const job = await store.getJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'غير موجود' });
    res.json(await viewOne(job));
  }));

  app.delete('/api/jobs/:id', auth, wrap(async (req, res) => {
    // Hold the job first, so nothing is still writing files into it.
    if (!(await store.claim(req.params.id, 60_000))) throw new Error('انتظر حتى ينتهي الإنتاج');
    await store.deleteJob(req.params.id);
    res.json({ ok: true });
  }));

  app.post('/api/jobs/:id/scenes/:index/redo', auth, wrap(async (req, res) => {
    const job = await redoScene(req.params.id, Number(req.params.index), { prompt: req.body?.prompt, motion: req.body?.motion });
    kick(job.id);
    res.json(await viewOne(job));
  }));

  // The user's own clip or picture for a scene: 1) ask where to send it, 2) send it there, 3) use it.
  app.post('/api/jobs/:id/scenes/:index/upload', auth, wrap(async (req, res) => {
    res.json(await sceneUpload(req.params.id, Number(req.params.index), req.body?.type));
  }));
  app.post('/api/jobs/:id/scenes/:index/media', auth, wrap(async (req, res) => {
    const job = await useUpload(req.params.id, Number(req.params.index), String(req.body?.name));
    if (job.status === 'generating') kick(job.id);
    res.json(await viewOne(job));
  }));
  if (!usingSupabase) {
    app.put('/api/jobs/:id/upload/:name', auth, express.raw({ type: () => true, limit: '50mb' }), wrap(async (req, res) => {
      if (!/^up-\d+-[a-f0-9]{8}\.\w+$/.test(req.params.name)) throw new Error('ملف غير صالح');
      await store.putFile(req.params.id, req.params.name, req.body);
      res.json({ ok: true });
    }));
  }

  // The Modal engine: fetch the models once, make a few clips on their own, look at a run, stop it.
  const id = /^[\w-]{4,60}$/;
  app.post('/api/modal/models', auth, wrap(async (_req, res) => res.json({ run: await downloadModels() })));
  app.post('/api/modal/painter', auth, wrap(async (_req, res) => res.json({ run: await downloadPainter() })));
  app.post('/api/modal/clips', auth, wrap(async (req, res) => {
    const folder = `clips-${crypto.randomUUID().slice(0, 8)}`;
    const clips = await Promise.all((Array.isArray(req.body?.clips) ? req.body.clips : []).slice(0, 6).map(async (c, n) => ({
      id: `${n + 1}`,
      prompt: String(c.prompt).slice(0, 4000),
      seconds: Math.min(10, Math.max(2, Number(c.seconds) || 5)),
      width: Math.min(1920, Math.max(512, Math.round(c.width / 64) * 64 || 1024)),
      height: Math.min(1920, Math.max(512, Math.round(c.height / 64) * 64 || 576)),
      upload: await store.uploadUrl(folder, `${n + 1}.mp4`),
    })));
    if (!clips.length) throw new Error('لا توجد مشاهد');
    res.json({ run: await renderBatch(clips, GPUS.includes(req.body.gpu) ? req.body.gpu : undefined), folder });
  }));
  app.get('/api/modal/clips/:folder', auth, wrap(async (req, res) => {
    if (!/^clips-[a-f0-9]{8}$/.test(req.params.folder)) throw new Error('غير صالح');
    res.json(Object.fromEntries(await store.links([1, 2, 3, 4, 5, 6].map((n) => `${req.params.folder}/${n}.mp4`))));
  }));
  app.get('/api/modal/runs', auth, wrap(async (_req, res) => res.json(await runningSandboxes())));
  app.get('/api/modal/runs/:run', auth, wrap(async (req, res) => {
    if (!id.test(req.params.run)) throw new Error('غير صالح');
    res.json(await sandboxStatus(req.params.run));
  }));
  app.delete('/api/modal/runs/:run', auth, wrap(async (req, res) => {
    if (!id.test(req.params.run)) throw new Error('غير صالح');
    await stopSandbox(req.params.run);
    res.json({ ok: true });
  }));

  // Saved characters: from an uploaded picture, or from a character drawn for a video.
  const characters = async () => {
    const all = await store.listCharacters();
    const links = await store.links(all.map((c) => c.file));
    return all.map(({ id, name, look, file }) => ({ id, name, look, imageUrl: links.get(file) || null }));
  };
  app.get('/api/characters', auth, wrap(async (_req, res) => res.json(await characters())));
  app.post('/api/characters', auth, upload.single('image'), wrap(async (req, res) => {
    const { jobId, castId } = req.body;
    let look = String(req.body.look || '').trim().slice(0, 500);
    let picture = req.file;
    if (!picture && /^[a-f0-9]{8}$/.test(jobId || '')) {
      const member = (await store.getJob(jobId))?.plan.cast?.find((c) => c.id === castId);
      if (!member?.ref) throw new Error('صورة الشخصية غير جاهزة');
      const [dir, file] = member.ref.split('/');
      look ||= member.look;
      picture = { buffer: await store.getFile(dir, file), mimetype: { png: 'image/png', webp: 'image/webp' }[file.split('.').pop()] || 'image/jpeg' };
    }
    const name = String(req.body.name || '').trim().slice(0, 40);
    if (!name || !picture) throw new Error('الشخصية تحتاج اسماً وصورة');
    const id = crypto.randomUUID().slice(0, 8);
    const file = `${id}.${picture.mimetype.split('/')[1].replace('jpeg', 'jpg')}`;
    await store.putFile('characters', file, picture.buffer, picture.mimetype);
    await store.saveCharacter({ id, name, look, file: `characters/${file}` });
    res.json(await characters());
  }));
  app.delete('/api/characters/:id', auth, wrap(async (req, res) => {
    await store.deleteCharacter(req.params.id);
    res.json(await characters());
  }));

  // Called every hour by the database's scheduler. Needs no password: all it can do is go on
  // with a video the owner already started, and never twice within 25 minutes.
  app.post('/api/cron', wrap(async (_req, res) => {
    const id = await resumeWaiting();
    if (id) kick(id);
    res.json({ resumed: !!id });
  }));

  app.get('/api/jobs', auth, wrap(async (_req, res) => res.json(await view(await store.listJobs(30), { scenes: false }))));

  app.post('/api/telegram', telegramWebhook);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'غير موجود' }));

  if (!config.onVercel) {
    app.use(express.static(path.join(config.root, 'public')));
    if (!usingSupabase) {
      app.use('/media', (req, res, next) => {
        if (!/^\/(?:[a-f0-9]{8}|characters)\/[\w-]+\.(mp4|jpg|png|webp)$/.test(req.path)) return res.sendStatus(404);
        express.static(path.join(config.dataDir, 'jobs'))(req, res, next);
      });
    }
  }

  app.use((err, _req, res, _next) => {
    const tooBig = err.code === 'LIMIT_FILE_SIZE';
    if (!tooBig) console.error(err);
    res.status(400).json({ error: tooBig ? 'الصورة أكبر من 4MB' : 'طلب غير صالح' });
  });
  return app;
}
