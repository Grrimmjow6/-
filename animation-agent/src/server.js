import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, LIMITS, ASPECTS } from './config.js';
import { STYLES } from './styles.js';
import { createPlan, startProduction } from './pipeline.js';
import { store, usingSupabase } from './store.js';
import { kick } from './runner.js';
import { telegramWebhook } from './telegram.js';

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
  const names = (j) => [j.output, ...(scenes ? [j.input.imageFile, j.styledImage, ...j.plan.scenes.map((s) => s.file)] : [])];
  const links = await store.links(jobs.flatMap((j) => names(j).filter(Boolean).map((n) => `${j.id}/${n}`)));
  return jobs.map((j) => {
    const link = (name) => (name && links.get(`${j.id}/${name}`)) || null;
    return {
      id: j.id, createdAt: j.createdAt, status: j.status, error: j.error, input: j.input, estimate: j.estimate,
      log: j.log.slice(-30),
      styledImageUrl: link(j.styledImage),
      videoUrl: link(j.output),
      plan: {
        ...j.plan,
        scenes: j.plan.scenes.map(({ prompt, duration, caption_ar, status, file }) => ({
          prompt, duration, caption_ar, status, videoUrl: link(file),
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
      defaults: { resolution: config.defaultResolution, aspect: config.defaultAspect },
      passwordRequired: !!config.appPassword,
      free: config.engine === 'free',
      mock: config.mock,
      engine: LIMITS.label,
    }));

  app.param('id', (_req, res, next, id) => (/^[a-f0-9]{8}$/.test(id) ? next() : res.status(404).json({ error: 'غير موجود' })));

  app.post('/api/plan', auth, upload.single('image'), wrap(async (req, res) => {
    const image = req.file && { buffer: req.file.buffer, mimetype: req.file.mimetype };
    res.json(await viewOne(await createPlan(req.body, { image })));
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

  app.get('/api/jobs', auth, wrap(async (_req, res) => res.json(await view(await store.listJobs(30), { scenes: false }))));

  app.post('/api/telegram', telegramWebhook);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'غير موجود' }));

  if (!config.onVercel) {
    app.use(express.static(path.join(config.root, 'public')));
    if (!usingSupabase) {
      app.use('/media', (req, res, next) => {
        if (!/^\/[a-f0-9]{8}\/[\w-]+\.(mp4|jpg|png|webp)$/.test(req.path)) return res.sendStatus(404);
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
