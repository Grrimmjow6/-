import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { config, VIDEO_LIMITS } from './config.js';
import { getStyle } from './styles.js';
import { planVideo } from './director.js';
import { generateImage, submitVideo, waitForVideo, downloadVideo } from './openrouter.js';
import { extractLastFrame, concatClips, mockClip, frameSize } from './ffmpeg.js';

/** Progress events: events.emit('update', job) after every change. */
export const events = new EventEmitter();
const jobs = new Map();

const jobDir = (id) => path.join(config.dataDir, 'jobs', id);
export const jobFile = (job, name) => path.join(jobDir(job.id), name);
export const mediaUrl = (job, name) => `/media/${job.id}/${name}`;

export function getJob(id) {
  return jobs.get(id);
}

export function listJobs({ owner } = {}) {
  return [...jobs.values()]
    .filter((j) => !owner || j.owner === owner)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function loadJobs() {
  const dir = path.join(config.dataDir, 'jobs');
  await fs.mkdir(dir, { recursive: true });
  for (const id of await fs.readdir(dir)) {
    try {
      const job = JSON.parse(await fs.readFile(path.join(dir, id, 'job.json'), 'utf8'));
      // A job that was running when the server stopped cannot resume.
      if (['planning', 'generating'].includes(job.status)) {
        job.status = 'failed';
        job.error = 'توقف السيرفر أثناء التوليد';
      }
      jobs.set(job.id, job);
    } catch {
      /* skip broken job folders */
    }
  }
}

async function save(job) {
  job.updatedAt = Date.now();
  await fs.writeFile(jobFile(job, 'job.json'), JSON.stringify(job, null, 2));
  events.emit('update', job);
}

function log(job, msg) {
  job.log.push({ t: Date.now(), msg });
  console.log(`[${job.id}] ${msg}`);
}

export function estimateCost(scenes, resolution) {
  const seconds = scenes.reduce((n, s) => n + s.duration, 0);
  const usd = seconds * (VIDEO_LIMITS.pricePerSecond[resolution] ?? 0.1);
  return { seconds, usd: Math.round(usd * 100) / 100 };
}

function normalizeInput(input) {
  const resolution = VIDEO_LIMITS.resolutions.includes(input.resolution) ? input.resolution : config.defaultResolution;
  const aspect = VIDEO_LIMITS.aspects.includes(input.aspect) ? input.aspect : config.defaultAspect;
  const totalSeconds = Math.max(2, Math.min(config.maxTotalSeconds, Math.round(Number(input.totalSeconds) || 8)));
  const sceneCount = input.sceneCount ? Math.max(1, Math.min(12, Math.round(Number(input.sceneCount)))) : undefined;
  return {
    idea: String(input.idea || '').trim().slice(0, 4000),
    styleId: getStyle(input.styleId).id,
    aspect,
    resolution,
    totalSeconds,
    sceneCount,
    audio: input.audio !== false && input.audio !== 'false',
    continuity: input.continuity !== false && input.continuity !== 'false',
    stylizeImage: input.stylizeImage !== false && input.stylizeImage !== 'false',
  };
}

/**
 * Step 1: create a job and have the director write the shot plan.
 * image: optional { buffer, mimetype }
 */
export async function createPlan(rawInput, { image, source = 'web', owner = '' } = {}) {
  const input = normalizeInput(rawInput);
  if (!input.idea && !image) throw new Error('اكتب فكرة أو ارفع صورة');
  const job = {
    id: crypto.randomUUID().slice(0, 8),
    createdAt: Date.now(),
    source,
    owner,
    status: 'planning',
    input: { ...input, hasImage: !!image },
    plan: null,
    estimate: null,
    output: null,
    error: null,
    log: [],
  };
  jobs.set(job.id, job);
  await fs.mkdir(jobDir(job.id), { recursive: true });

  let imageDataUrl;
  if (image) {
    const ext = image.mimetype === 'image/png' ? 'png' : image.mimetype === 'image/webp' ? 'webp' : 'jpg';
    job.input.imageFile = `input.${ext}`;
    await fs.writeFile(jobFile(job, job.input.imageFile), image.buffer);
    imageDataUrl = `data:${image.mimetype || 'image/jpeg'};base64,${image.buffer.toString('base64')}`;
  }
  log(job, 'المخرج يكتب السيناريو…');
  await save(job);

  try {
    job.plan = config.mock && !config.apiKey ? mockPlan(input) : await planVideo({ ...input, imageDataUrl });
    job.plan.scenes.forEach((s) => (s.status = 'pending'));
    job.estimate = estimateCost(job.plan.scenes, input.resolution);
    job.status = 'planned';
    log(job, `الخطة جاهزة: ${job.plan.scenes.length} مشهد، ${job.estimate.seconds} ثانية`);
  } catch (err) {
    job.status = 'failed';
    job.error = err.message;
    log(job, `فشل التخطيط: ${err.message}`);
  }
  await save(job);
  return job;
}

/** Let the user edit the plan (prompt / duration per scene) before producing. */
export async function updatePlan(job, scenes) {
  if (job.status !== 'planned') throw new Error('لا يمكن تعديل الخطة الآن');
  if (!Array.isArray(scenes) || !scenes.length) throw new Error('الخطة فارغة');
  job.plan.scenes = scenes.slice(0, 12).map((s, i) => ({
    prompt: String(s.prompt || job.plan.scenes[i]?.prompt || '').slice(0, 4000),
    caption_ar: String(s.caption_ar ?? job.plan.scenes[i]?.caption_ar ?? ''),
    duration: Math.max(VIDEO_LIMITS.minScene, Math.min(VIDEO_LIMITS.maxScene, Math.round(Number(s.duration) || 5))),
    status: 'pending',
  }));
  job.estimate = estimateCost(job.plan.scenes, job.input.resolution);
  await save(job);
  return job;
}

/** Step 2: produce the video. Runs in the background; follow progress via events. */
export function startProduction(job) {
  if (job.status !== 'planned') throw new Error('هذا الطلب ليس جاهزاً للإنتاج');
  const total = job.plan.scenes.reduce((n, s) => n + s.duration, 0);
  if (total > config.maxTotalSeconds) throw new Error(`المدة الكلية أكثر من ${config.maxTotalSeconds} ثانية`);
  job.status = 'generating';
  produce(job).catch(async (err) => {
    job.status = 'failed';
    job.error = err.message;
    log(job, `فشل: ${err.message}`);
    await save(job);
  });
  return job;
}

async function produce(job) {
  const { input, plan } = job;
  const size = frameSize(input.resolution, input.aspect);
  await save(job);

  // Optional: restyle the user's photo into the chosen style, then animate that.
  let firstFrame = null;
  if (input.imageFile) {
    const buf = await fs.readFile(jobFile(job, input.imageFile));
    firstFrame = `data:image/${input.imageFile.split('.').pop().replace('jpg', 'jpeg')};base64,${buf.toString('base64')}`;
    if (input.stylizeImage && !config.mock && input.styleId !== 'cinematic') {
      log(job, 'تحويل الصورة إلى الستايل المختار…');
      await save(job);
      try {
        const style = getStyle(input.styleId);
        firstFrame = await generateImage({
          imageDataUrl: firstFrame,
          prompt: `Redraw this image in this style: ${style.prompt}. Keep the same subjects, poses, composition and framing. Aspect ratio ${input.aspect}. No text, no watermark.`,
        });
        const m = firstFrame.match(/^data:image\/(\w+);base64,(.+)$/);
        if (m) {
          job.styledImage = `styled.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
          await fs.writeFile(jobFile(job, job.styledImage), Buffer.from(m[2], 'base64'));
        }
      } catch (err) {
        log(job, `تعذّر تحويل الصورة، سنستخدم الأصلية (${err.message})`);
      }
    }
  }

  const renderScene = async (scene, i, startFrame) => {
    scene.status = 'generating';
    log(job, `توليد المشهد ${i + 1}/${plan.scenes.length}…`);
    await save(job);
    const file = `scene-${i + 1}.mp4`;
    if (config.mock) {
      await mockClip(jobFile(job, file), { seconds: scene.duration, ...size, label: `SCENE ${i + 1}` });
    } else {
      const payload = {
        model: config.videoModel,
        prompt: scene.prompt,
        duration: scene.duration,
        resolution: input.resolution,
        aspect_ratio: input.aspect,
        generate_audio: input.audio,
        session_id: job.id,
      };
      if (startFrame) {
        payload.frame_images = [{ type: 'image_url', image_url: { url: startFrame }, frame_type: 'first_frame' }];
      }
      const sub = await submitVideo(payload);
      scene.remoteId = sub.id;
      await save(job);
      const done = await waitForVideo(sub.polling_url, {
        onTick: (s) => {
          if (s.status !== scene.remoteStatus) {
            scene.remoteStatus = s.status;
            save(job).catch(() => {});
          }
        },
      });
      if (done.usage?.cost != null) scene.cost = done.usage.cost;
      await downloadVideo(done.unsigned_urls[0], jobFile(job, file));
    }
    scene.file = file;
    scene.status = 'done';
    log(job, `المشهد ${i + 1} جاهز`);
    await save(job);
    return file;
  };

  const files = [];
  if (input.continuity && plan.scenes.length > 1) {
    // Sequential: each scene starts on the last frame of the one before, for continuity.
    let startFrame = firstFrame;
    for (const [i, scene] of plan.scenes.entries()) {
      files.push(await renderScene(scene, i, startFrame));
      if (i < plan.scenes.length - 1) {
        const jpg = jobFile(job, `frame-${i + 1}.jpg`);
        await extractLastFrame(jobFile(job, files[i]), jpg);
        startFrame = `data:image/jpeg;base64,${(await fs.readFile(jpg)).toString('base64')}`;
      }
    }
  } else {
    // Parallel: faster, each scene is a fresh shot (hard cuts).
    files.push(...(await Promise.all(plan.scenes.map((s, i) => renderScene(s, i, i === 0 ? firstFrame : null)))));
  }

  log(job, 'تركيب الفيديو النهائي…');
  await save(job);
  await concatClips(files.map((f) => jobFile(job, f)), jobFile(job, 'final.mp4'), size);
  job.output = 'final.mp4';
  job.status = 'done';
  const cost = plan.scenes.reduce((n, s) => n + (s.cost || 0), 0);
  if (cost) job.actualCostUsd = Math.round(cost * 100) / 100;
  log(job, 'الفيديو جاهز 🎉');
  await save(job);
}

function mockPlan(input) {
  const n = input.sceneCount || (input.totalSeconds > 10 ? Math.ceil(input.totalSeconds / 6) : 1);
  const per = Math.max(2, Math.round(input.totalSeconds / n));
  const style = getStyle(input.styleId);
  return {
    title_ar: 'خطة تجريبية',
    logline_ar: input.idea.slice(0, 120),
    characters: '',
    scenes: Array.from({ length: n }, (_, i) => ({
      duration: per,
      prompt: `${style.prompt}. Mock scene ${i + 1}: ${input.idea}`,
      caption_ar: `مشهد ${i + 1}`,
    })),
  };
}
