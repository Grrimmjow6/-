import crypto from 'node:crypto';
import { config, LIMITS, ASPECTS, MAX_SCENES } from './config.js';
import { getStyle } from './styles.js';
import { planVideo } from './director.js';
import { generateImage, submitVideo, getVideoStatus, downloadVideo } from './openrouter.js';
import { generateClip, restyleImage } from './spaces.js';
import { lastFrame, concatClips, mockClip, frameSize } from './ffmpeg.js';
import { store } from './store.js';

// A Vercel function lives at most 300s, so production is a series of short steps whose
// results are saved. Any later invocation can pick the job up where it stopped.
const STEP_TIMEOUT = 215_000;
const RUN_BUDGET = 60_000; // start another step only this early in an invocation
const LEASE = 310_000;

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const log = (job, msg) => {
  job.log = [...job.log, { t: Date.now(), msg }].slice(-60);
  console.log(`[${job.id}] ${msg}`);
};
const dataUrl = ({ buffer, mimetype }) => `data:${mimetype};base64,${buffer.toString('base64')}`;
const mimeOf = (name) => ({ png: 'image/png', webp: 'image/webp', mp4: 'video/mp4' })[name.split('.').pop()] || 'image/jpeg';
const extOf = (mime) => ({ 'image/png': 'png', 'image/webp': 'webp' })[mime] || 'jpg';

export function estimateCost(scenes, resolution) {
  const seconds = scenes.reduce((n, s) => n + s.duration, 0);
  return { seconds, usd: Math.round(seconds * (LIMITS.pricePerSecond[resolution] ?? 0) * 100) / 100 };
}

const on = (v) => v !== false && v !== 'false';

function normalizeInput(input) {
  return {
    idea: String(input.idea || '').trim().slice(0, 4000),
    styleId: getStyle(input.styleId).id,
    aspect: ASPECTS.includes(input.aspect) ? input.aspect : config.defaultAspect,
    resolution: LIMITS.resolutions.includes(input.resolution) ? input.resolution : config.defaultResolution,
    totalSeconds: clamp(Math.round(Number(input.totalSeconds) || 5), LIMITS.minScene, config.maxTotalSeconds),
    sceneCount: input.sceneCount ? clamp(Math.round(Number(input.sceneCount)) || 1, 1, MAX_SCENES) : undefined,
    audio: on(input.audio),
    continuity: on(input.continuity),
    stylizeImage: on(input.stylizeImage),
  };
}

/** Step 1: the director writes the shot plan. image: optional { buffer, mimetype } */
export async function createPlan(rawInput, { image, source = 'web', owner = '' } = {}) {
  const input = normalizeInput(rawInput);
  if (!input.idea && !image) throw new Error('اكتب فكرة أو ارفع صورة');
  const job = {
    id: crypto.randomUUID().slice(0, 8),
    createdAt: Date.now(),
    source, owner, input,
    status: 'planned',
    plan: null, estimate: null, output: null, error: null, log: [],
  };
  // Nothing is stored if planning fails: the error goes straight back to the user.
  job.plan = config.mock ? mockPlan(input) : await planVideo({ ...input, imageDataUrl: image && dataUrl(image) });
  if (image) {
    input.imageFile = `input.${extOf(image.mimetype)}`;
    await store.putFile(job.id, input.imageFile, image.buffer, image.mimetype);
  }
  job.plan.scenes.forEach((s) => (s.status = 'pending'));
  job.estimate = estimateCost(job.plan.scenes, input.resolution);
  log(job, `الخطة جاهزة: ${job.plan.scenes.length} مشهد، ${job.estimate.seconds} ثانية`);
  await store.saveJob(job);
  return job;
}

/** Step 2: approve the plan (with the user's edits), or resume a job that stopped. */
export async function startProduction(id, { scenes, extra } = {}) {
  if (!(await store.claim(id, 30_000))) throw new Error('هذا الطلب شغّال حالياً');
  try {
    const job = await store.getJob(id);
    if (!job) throw new Error('الطلب غير موجود');
    if (job.status === 'planned' && scenes) applyEdits(job, scenes);
    else if (!['planned', 'failed'].includes(job.status)) throw new Error('هذا الطلب بدأ أو انتهى');
    const { seconds } = estimateCost(job.plan.scenes, job.input.resolution);
    if (seconds > config.maxTotalSeconds) throw new Error(`المدة الكلية أكثر من ${config.maxTotalSeconds} ثانية`);
    Object.assign(job, extra, { status: 'generating', error: null });
    await store.saveJob(job);
    return job;
  } finally {
    await store.release(id);
  }
}

function applyEdits(job, scenes) {
  if (!Array.isArray(scenes) || !scenes.length) throw new Error('الخطة فارغة');
  job.plan.scenes = scenes.slice(0, MAX_SCENES).map((s, i) => ({
    prompt: String(s.prompt || job.plan.scenes[i]?.prompt || '').slice(0, 4000),
    caption_ar: String(s.caption_ar ?? '').slice(0, 300),
    duration: clamp(Math.round(Number(s.duration) || LIMITS.maxScene), LIMITS.minScene, LIMITS.maxScene),
    status: 'pending',
  }));
  job.estimate = estimateCost(job.plan.scenes, job.input.resolution);
}

/**
 * Work on a job until it ends or this invocation should hand over.
 * Returns the job, or null when another invocation already holds it.
 */
export async function runJob(id, { onUpdate = async () => {}, budget = RUN_BUDGET } = {}) {
  const started = Date.now();
  let job = null;
  do {
    if (!(await store.claim(id, LEASE))) return job;
    try {
      job = await store.getJob(id);
      if (job?.status !== 'generating') return job;
      const save = async () => {
        await store.saveJob(job);
        await onUpdate(job).catch((e) => console.error('onUpdate:', e.message));
      };
      try {
        await step(job, save);
      } catch (err) {
        job.status = 'failed';
        job.error = err.message;
        job.plan.scenes.forEach((s) => s.status === 'generating' && (s.status = 'pending'));
        log(job, `توقف: ${err.message}`);
      }
      await save();
    } finally {
      await store.release(id);
    }
  } while (job.status === 'generating' && Date.now() - started < budget);
  return job;
}

/** Do the next missing piece of work: restyle the photo, render one scene, or join. */
async function step(job, save) {
  const { input, plan } = job;
  const size = frameSize(input.resolution, input.aspect);

  if (input.imageFile && input.stylizeImage && !job.imageReady) {
    job.imageReady = true; // one try only; on failure the original photo is used
    if (!config.mock && input.styleId !== 'cinematic') {
      log(job, 'تحويل الصورة إلى الستايل المختار…');
      await save();
      await stylize(job, size);
      return;
    }
  }

  const i = plan.scenes.findIndex((s) => s.status !== 'done');
  if (i >= 0) return renderScene(job, i, size, save);

  log(job, 'تركيب الفيديو النهائي…');
  await save();
  const clips = await Promise.all(plan.scenes.map((s) => store.getFile(job.id, s.file)));
  await store.putFile(job.id, 'final.mp4', await concatClips(clips, { ...size, audio: input.audio }), 'video/mp4');
  job.output = 'final.mp4';
  job.status = 'done';
  log(job, 'الفيديو جاهز 🎉');
}

async function stylize(job, size) {
  const { input } = job;
  try {
    const image = { buffer: await store.getFile(job.id, input.imageFile), mimetype: mimeOf(input.imageFile) };
    const prompt = `Redraw this image in this style: ${getStyle(input.styleId).prompt}. Keep the same subjects, poses, composition and framing. No text, no watermark.`;
    let out;
    if (config.engine === 'free') {
      out = await restyleImage({ prompt, image, ...size, timeoutMs: 120_000 });
    } else {
      const m = (await generateImage({ imageDataUrl: dataUrl(image), prompt: `${prompt} Aspect ratio ${input.aspect}.` }))
        .match(/^data:(image\/\w+);base64,(.+)$/);
      if (!m) throw new Error('Image model returned no image data');
      out = { contentType: m[1], buffer: Buffer.from(m[2], 'base64') };
    }
    const mime = /^image\/(png|webp|jpeg)$/.test(out.contentType) ? out.contentType : 'image/png';
    const name = `styled.${extOf(mime)}`;
    await store.putFile(job.id, name, out.buffer, mime);
    job.styledImage = name;
  } catch (err) {
    log(job, `ما كدرنا نحوّل الصورة، راح نستعمل الأصلية (${err.message})`);
  }
}

async function renderScene(job, i, size, save) {
  const { input, plan } = job;
  const scene = plan.scenes[i];
  scene.status = 'generating';
  log(job, `توليد المشهد ${i + 1}/${plan.scenes.length}…`);
  await save();

  let startName = null;
  if (i === 0) startName = job.styledImage || input.imageFile;
  else if (input.continuity) startName = `frame-${i}.jpg`;
  const image = startName ? { buffer: await store.getFile(job.id, startName), mimetype: mimeOf(startName) } : null;

  let clip;
  if (config.mock) {
    clip = await mockClip({ seconds: scene.duration, ...size });
  } else if (config.engine === 'free') {
    const out = await generateClip({ prompt: scene.prompt, seconds: scene.duration, ...size, image, timeoutMs: STEP_TIMEOUT });
    clip = out.buffer;
    scene.model = out.model;
  } else {
    clip = await paidClip(job, scene, image, save);
    if (!clip) return; // still rendering remotely: the next step keeps waiting for it
  }

  if (input.continuity && i < plan.scenes.length - 1) {
    await store.putFile(job.id, `frame-${i + 1}.jpg`, await lastFrame(clip), 'image/jpeg');
  }
  await store.putFile(job.id, `scene-${i + 1}.mp4`, clip, 'video/mp4');
  scene.file = `scene-${i + 1}.mp4`;
  scene.status = 'done';
  log(job, `المشهد ${i + 1} جاهز`);
}

/** HappyWan (paid). The remote job is saved first, so resuming never pays twice. */
async function paidClip(job, scene, image, save) {
  const { input } = job;
  if (!scene.pollingUrl) {
    const sub = await submitVideo({
      model: config.videoModel,
      prompt: scene.prompt,
      duration: scene.duration,
      resolution: input.resolution,
      aspect_ratio: input.aspect,
      generate_audio: input.audio,
      ...(image && { frame_images: [{ type: 'image_url', image_url: { url: dataUrl(image) }, frame_type: 'first_frame' }] }),
    });
    scene.pollingUrl = sub.polling_url;
    await save();
  }
  const until = Date.now() + STEP_TIMEOUT - 30_000;
  while (Date.now() < until) {
    const s = await getVideoStatus(scene.pollingUrl);
    if (s.status === 'completed') return downloadVideo(s.unsigned_urls[0]);
    if (['failed', 'cancelled', 'expired'].includes(s.status)) {
      delete scene.pollingUrl;
      throw new Error(`HappyWan ${s.status}: ${typeof s.error === 'string' ? s.error : JSON.stringify(s.error || '')}`);
    }
    await new Promise((r) => setTimeout(r, 10_000));
  }
  return null;
}

function mockPlan(input) {
  const n = clamp(input.sceneCount || Math.ceil(input.totalSeconds / LIMITS.maxScene), 1, MAX_SCENES);
  return {
    title_ar: 'خطة تجريبية',
    logline_ar: input.idea.slice(0, 120),
    characters: '',
    scenes: Array.from({ length: n }, (_, i) => ({
      duration: clamp(Math.round(input.totalSeconds / n), LIMITS.minScene, LIMITS.maxScene),
      prompt: `${getStyle(input.styleId).prompt}. Mock scene ${i + 1}: ${input.idea}`,
      caption_ar: `مشهد ${i + 1}`,
    })),
  };
}
