import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, VIDEO_LIMITS } from './config.js';
import { STYLES } from './styles.js';
import { createPlan, updatePlan, startProduction, getJob, listJobs, mediaUrl } from './pipeline.js';

const upload = multer({
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
});

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function auth(req, res, next) {
  if (!config.appPassword) return next();
  if (safeEqual(req.get('x-app-password') || '', config.appPassword)) return next();
  res.status(401).json({ error: 'كلمة السر غير صحيحة' });
}

/** What the browser sees: job plus links to its media files. */
function view(job) {
  const media = (f) => (f ? mediaUrl(job, f) : null);
  return {
    ...job,
    log: job.log.slice(-30),
    inputImageUrl: media(job.input.imageFile),
    styledImageUrl: media(job.styledImage),
    videoUrl: media(job.output),
    plan: job.plan && {
      ...job.plan,
      scenes: job.plan.scenes.map((s) => ({ ...s, videoUrl: media(s.file) })),
    },
  };
}

const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => res.status(400).json({ error: err.message }));

export function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(express.static(path.join(config.root, 'public')));

  app.get('/api/config', (_req, res) =>
    res.json({
      styles: STYLES.map(({ id, name, emoji }) => ({ id, name, emoji })),
      resolutions: VIDEO_LIMITS.resolutions,
      aspects: VIDEO_LIMITS.aspects,
      pricePerSecond: VIDEO_LIMITS.pricePerSecond,
      maxTotalSeconds: config.maxTotalSeconds,
      defaults: { resolution: config.defaultResolution, aspect: config.defaultAspect },
      passwordRequired: !!config.appPassword,
      mock: config.mock,
      videoModel: config.videoModel,
    }),
  );

  // Media files: job ids are random, so links are unguessable but shareable.
  app.use('/media/:id', (req, res, next) => {
    if (!/^[a-f0-9]{8}$/.test(req.params.id) || !/\.(mp4|jpg|png|webp)$/.test(req.path)) return res.sendStatus(404);
    express.static(path.join(config.dataDir, 'jobs', req.params.id), { index: false, dotfiles: 'deny' })(req, res, next);
  });

  app.post('/api/plan', auth, upload.single('image'), wrap(async (req, res) => {
    const image = req.file ? { buffer: req.file.buffer, mimetype: req.file.mimetype } : undefined;
    const job = await createPlan(req.body, { image, source: 'web' });
    res.json(view(job));
  }));

  app.put('/api/jobs/:id/plan', auth, wrap(async (req, res) => {
    const job = getJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'غير موجود' });
    res.json(view(await updatePlan(job, req.body.scenes)));
  }));

  app.post('/api/jobs/:id/generate', auth, wrap(async (req, res) => {
    const job = getJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'غير موجود' });
    if (req.body?.scenes) await updatePlan(job, req.body.scenes);
    res.json(view(startProduction(job)));
  }));

  app.get('/api/jobs/:id', auth, (req, res) => {
    const job = getJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'غير موجود' });
    res.json(view(job));
  });

  app.get('/api/jobs', auth, (_req, res) => res.json(listJobs().slice(0, 50).map(view)));

  return app;
}
