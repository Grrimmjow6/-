import crypto from 'node:crypto';
import { config, LIMITS, ASPECTS, MAX_CAST, MAX_SCENES } from './config.js';
import { getStyle } from './styles.js';
import { planVideo } from './director.js';
import { generateImage, submitVideo, getVideoStatus, downloadVideo } from './openrouter.js';
import { generateClip, generatePicture, QuotaError } from './spaces.js';
import {
  lastFrame, finishClip, joinClips, mockClip, mockImage, cameraClip, videoSeconds, frameSize, pictureSize, clipFormat, fitsInFile,
} from './ffmpeg.js';
import { store } from './store.js';
import { gpu, isBusy, modalReady, modalSize } from './modal.js';

// A Vercel function lives at most 300s, so production is a series of short steps whose
// results are saved. Any later invocation can pick the job up where it stopped.
const STEP_TIMEOUT = 215_000;
const RUN_BUDGET = 50_000; // start another step only this early in an invocation
const LEASE = 310_000;
const BATCH_FROM = 3; // starting the Modal GPU costs as much as two clips, so fewer go to the free Space first
const BATCH_MAX = 20;
const PAINT_FROM = 2; // the same for pictures: a cheap GPU, about a minute to load
const MODAL_TRIES = 3;
const SHORT_SCENE = 5; // every free video model can make this length

/**
 * How a scene moves. 'ai': a video model animates it. 'camera': a still picture with a camera
 * move. 'mine': the user uploads a clip made elsewhere (Google Flow, Kling…).
 */
const MOTIONS = ['ai', 'camera', 'mine'];

/** A job in one of these can be started (again). "waiting" = the free quota ran out, "media" = clips from the user are missing. */
export const STARTABLE = ['planned', 'failed', 'waiting', 'media'];

const sleep = (ms) => new Promise((r) => setTimeout(r, config.mock ? Math.min(ms, 20) : ms));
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
    // 'cast': every scene opens on a frame painted from the character pictures.
    // 'flow': every scene goes on from the last frame of the one before, as one long take.
    motion: ['mix', ...MOTIONS].includes(input.motion) ? input.motion : 'ai',
    mode: input.mode === 'flow' ? 'flow' : 'cast',
    stylizeImage: on(input.stylizeImage),
  };
}

/** Step 1: the director writes the shot plan. image: optional { buffer, mimetype } */
export async function createPlan(rawInput, { image, source = 'web', owner = '', characterIds = [] } = {}) {
  const input = normalizeInput(rawInput);
  if (!input.idea && !image) throw new Error('اكتب فكرة أو ارفع صورة');
  const saved = characterIds.length ? (await store.listCharacters()).filter((c) => characterIds.includes(c.id)).slice(0, MAX_CAST) : [];
  const job = {
    version: 2,
    id: crypto.randomUUID().slice(0, 8),
    createdAt: Date.now(),
    source, owner, input,
    status: 'planned',
    plan: null, estimate: null, output: null, error: null, log: [],
  };
  // Nothing is stored if planning fails: the error goes straight back to the user.
  job.plan = config.mock ? mockPlan(input, saved) : await planVideo({ ...input, saved, imageDataUrl: image && dataUrl(image) });
  if (image) {
    input.imageFile = `input.${extOf(image.mimetype)}`;
    await store.putFile(job.id, input.imageFile, image.buffer, image.mimetype);
  }
  const chosen = job.plan.scenes.filter((s) => s.motion === 'ai').length;
  const sensible = chosen > 0 && chosen <= Math.ceil(job.plan.scenes.length / 2);
  job.plan.scenes.forEach((s, i) => {
    s.status = 'pending';
    if (input.motion !== 'mix') s.motion = input.motion;
    else if (!sensible || !s.motion) s.motion = i % 3 === 0 ? 'ai' : 'camera';
  });
  job.estimate = estimateCost(job.plan.scenes, input.resolution);
  log(job, `الخطة جاهزة: ${job.plan.scenes.length} مشهد، ${job.estimate.seconds} ثانية`);
  await store.saveJob(job);
  return job;
}

/** Step 2: approve the plan (with the user's edits), or resume a job that stopped. */
export async function startProduction(id, { scenes, extra } = {}) {
  if (!(await store.claim(id, 30_000))) throw new Error('هذا الطلب قيد التنفيذ حالياً');
  try {
    const job = await store.getJob(id);
    if (!job) throw new Error('الطلب غير موجود');
    if (job.status === 'planned' && scenes) applyEdits(job, scenes);
    else if (!STARTABLE.includes(job.status)) throw new Error('هذا الطلب بدأ أو انتهى');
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
  job.plan.scenes = scenes.slice(0, MAX_SCENES).map((s, i) => {
    const old = job.plan.scenes[i];
    const prompt = String(s.prompt || old?.prompt || '').slice(0, 4000);
    const motion = MOTIONS.includes(s.motion) ? s.motion : old?.motion || 'ai';
    return {
      motion,
      frame: old?.frame || null, // before production starts, only a picture the user uploaded
      ownFrame: old?.ownFrame,
      source: motion === 'mine' ? old?.source : null,
      cast: old?.cast || [],
      place: old?.place || '',
      still: prompt === old?.prompt ? old.still : '', // the old opening frame no longer fits
      prompt,
      caption_ar: String(s.caption_ar ?? old?.caption_ar ?? '').slice(0, 300),
      duration: clamp(Math.round(Number(s.duration) || LIMITS.maxScene), LIMITS.minScene, LIMITS.maxScene),
      status: 'pending',
    };
  });
  job.estimate = estimateCost(job.plan.scenes, job.input.resolution);
}

/** Make one scene again, with a new prompt if given, and rebuild the final video. */
export async function redoScene(id, index, { prompt, motion } = {}) {
  if (!(await store.claim(id, 30_000))) throw new Error('هذا الطلب قيد التنفيذ حالياً');
  try {
    const job = await store.getJob(id);
    const scene = job?.plan.scenes[index];
    if (!scene) throw new Error('المشهد غير موجود');
    if (job.version !== 2) throw new Error('هذا الفيديو من نسخة قديمة ولا يمكن تعديل مشاهده');
    if (!['done', ...STARTABLE].includes(job.status) || job.status === 'planned') throw new Error('انتظر حتى ينتهي الإنتاج');
    if (prompt && prompt !== scene.prompt) {
      scene.prompt = String(prompt).slice(0, 4000);
      scene.still = '';
    }
    if (MOTIONS.includes(motion)) scene.motion = motion;
    if (!scene.ownFrame) scene.frame = null;
    reopen(job, scene);
    scene.source = null;
    log(job, `إعادة المشهد ${index + 1}`);
    await store.saveJob(job);
    return job;
  } finally {
    await store.release(id);
  }
}

/** Put a scene of a started video back to work. */
function reopen(job, scene) {
  scene.take = (scene.take || 1) + 1;
  Object.assign(scene, { status: 'pending', file: null });
  Object.assign(job, { status: 'generating', error: null, output: null });
}

const MEDIA_TYPES = {
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
};

/** Where the browser should send its own clip or picture for a scene. */
export async function sceneUpload(id, index, type) {
  const job = await store.getJob(id);
  if (!job?.plan.scenes[index]) throw new Error('المشهد غير موجود');
  if (!MEDIA_TYPES[type]) throw new Error('ارفع فيديو (MP4 أو MOV) أو صورة (JPG أو PNG)');
  const name = `up-${index + 1}-${crypto.randomUUID().slice(0, 8)}.${MEDIA_TYPES[type]}`;
  return { name, url: await store.uploadUrl(id, name) };
}

/** Use an uploaded clip as the scene, or an uploaded picture as its opening frame. */
export async function useUpload(id, index, name) {
  if (!new RegExp(`^up-${index + 1}-[a-f0-9]{8}\\.(mp4|mov|webm|jpg|png|webp)$`).test(name)) throw new Error('ملف غير صالح');
  if (!(await store.claim(id, 30_000))) throw new Error('انتظر حتى ينتهي الإنتاج');
  try {
    const job = await store.getJob(id);
    const scene = job?.plan.scenes[index];
    if (!scene || job.version !== 2) throw new Error('المشهد غير موجود');
    if (!['done', ...STARTABLE].includes(job.status)) throw new Error('انتظر حتى ينتهي الإنتاج');
    if (/\.(mp4|mov|webm)$/.test(name)) {
      Object.assign(scene, { motion: 'mine', source: name });
    } else {
      Object.assign(scene, { frame: name, ownFrame: true, source: null });
      if (scene.motion === 'mine') scene.motion = 'camera';
    }
    if (job.status !== 'planned') reopen(job, scene);
    log(job, `أضفت ملفك إلى المشهد ${index + 1}`);
    await store.saveJob(job);
    return job;
  } finally {
    await store.release(id);
  }
}

/** Resume the job that has waited longest for free quota. Returns its id, if any. */
export async function resumeWaiting(minWaitMs = 25 * 60_000) {
  const jobs = await store.listByStatus('waiting', 20);
  const job = jobs.find((j) => Date.now() >= (j.retryAt || j.updatedAt + minWaitMs));
  if (!job) return null;
  await startProduction(job.id);
  return job.id;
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
        job.status = err instanceof QuotaError && config.hfToken ? 'waiting' : 'failed';
        job.error = err.message;
        job.errorDetail = err.detail || null;
        job.retryAt = err.retryAt || null;
        job.paused = null;
        job.modal = null;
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

const pathOf = (job, name) => `${job.id}/${name}`;
async function readPicture(path) {
  const [dir, name] = path.split('/');
  return { buffer: await store.getFile(dir, name), mimetype: mimeOf(name) };
}

/** Make a picture, store it as `<name>.<ext>` and return the file name. */
async function paint(job, name, { prompt, references = [], ...size }) {
  let out;
  if (config.mock) out = { contentType: 'image/jpeg', buffer: await mockImage(size) };
  else out = await generatePicture({ prompt, references, ...size, timeoutMs: 120_000 });
  const mime = /^image\/(png|webp|jpeg)$/.test(out.contentType) ? out.contentType : 'image/png';
  const file = `${name}.${extOf(mime)}`;
  await store.putFile(job.id, file, out.buffer, mime);
  return file;
}

/**
 * Do the next missing piece of work: restyle the photo, draw each character once, paint the
 * opening frame of every scene from those drawings, then animate them, and at the end join.
 * Pictures come first because they reserve the most quota (142 s, a clip about 112 s) but use
 * almost none: once a few clips are made, a picture would be refused while a clip still fits.
 * One thing at a time: a clip reserves over half of the free daily quota while it runs
 * (it is charged much less), so a second one next to it would be refused.
 */
async function step(job, save) {
  const { input, plan } = job;

  if (input.imageFile && input.stylizeImage && !job.imageReady) {
    job.imageReady = true; // one try only; on failure the original photo is used
    if (!config.mock && input.styleId !== 'cinematic') {
      log(job, 'تحويل الصورة إلى الستايل المختار…');
      await save();
      return stylize(job);
    }
  }

  if (job.modal) return collectBatch(job, save);

  const { scenes } = plan;
  const open = (s) => s.status !== 'done';
  const painted = isPainted(job);
  const savedCast = (plan.cast || []).some((c) => c.ref);
  const needsFrame = (s, i) => open(s) && !s.source && !s.frame && !startsFromPhoto(job, i)
    && (painted || (s.motion || 'ai') !== 'ai' || (savedCast && i === 0));
  // When the quota refuses one kind of work, the other kind may still fit in what is left.
  const paused = (job.paused ||= {});
  const unlessPaused = async (kind, work) => {
    try {
      await work();
    } catch (err) {
      if (!(err instanceof QuotaError)) throw err;
      scenes.forEach((s) => s.status === 'generating' && (s.status = 'pending'));
      paused[kind] = { message: err.message, retryAt: err.retryAt, detail: err.detail };
    }
  };

  const unpainted = scenes.findIndex(needsFrame);
  if (unpainted >= 0 && modalUsable(job)) {
    const wanted = scenes.flatMap((s, i) => (needsFrame(s, i) ? [i] : []));
    if (wanted.length >= PAINT_FROM || paused.pictures) return startPainting(job, wanted, save);
  }
  if (unpainted >= 0 && !paused.pictures) {
    return unlessPaused('pictures', async () => {
      if (!(await drawCast(job, scenes.filter(needsFrame), save))) await paintFrame(job, unpainted, save);
    });
  }
  const canRender = (s, i) => {
    if (!open(s) || needsFrame(s, i)) return false;
    if (s.source || s.motion === 'camera') return true; // needs no GPU
    if (s.motion === 'mine' || paused.clips) return false;
    return painted || i === 0 || !!s.frame || !open(scenes[i - 1]); // else it goes on from the scene before
  };
  if (modalUsable(job)) {
    const ready = scenes.flatMap((s, i) => {
      const ai = open(s) && !s.source && (s.motion || 'ai') === 'ai' && !needsFrame(s, i);
      return ai && (painted || i === 0 || s.frame || !open(scenes[i - 1])) ? [i] : [];
    });
    if (ready.length >= BATCH_FROM || (ready.length && paused.clips)) return startBatch(job, ready.slice(0, BATCH_MAX), save);
  }
  const next = scenes.findIndex(canRender);
  if (next >= 0) return unlessPaused('clips', () => renderScene(job, next, painted, save));
  // An old refusal no longer matters once Modal has done that work.
  const blocked = scenes.some((x, i) => needsFrame(x, i) || (open(x) && (x.source || x.motion !== 'mine')));
  const stop = blocked && (paused.clips || paused.pictures);
  if (stop) throw new QuotaError(stop.message, stop.retryAt, stop.detail);

  const missing = scenes.flatMap((s, n) => (open(s) && s.motion === 'mine' && !s.source ? [n + 1] : []));
  if (missing.length) {
    job.status = 'media';
    job.error = `بانتظار مقاطعك للمشاهد: ${missing.join('، ')}`;
    log(job, job.error);
    return;
  }

  log(job, 'تركيب الفيديو النهائي…');
  await save();
  const clips = await Promise.all(plan.scenes.map((s) => store.getFile(job.id, s.file)));
  const version = (job.finals = (job.finals || 0) + 1); // a new name, so no old copy is served from a cache
  const name = version === 1 ? 'final.mp4' : `final-${version}.mp4`;
  await store.putFile(job.id, name, await joinClips(clips), 'video/mp4');
  job.output = name;
  job.status = 'done';
  log(job, 'الفيديو جاهز 🎉');
}

/** Every scene opens on its own painted picture, instead of going on from the scene before. */
const isPainted = (job) => config.engine === 'free' && job.input.mode !== 'flow' && job.plan.scenes.length > 1;
const startsFromPhoto = (job, i) => i === 0 && !!job.input.imageFile;

const modalUsable = (job) => config.engine === 'free' && modalReady() && (job.modalFails || 0) < MODAL_TRIES;

/** Draw the next missing character. Returns false when nobody is missing. */
async function drawCast(job, scenes, save) {
  const { input, plan } = job;
  const style = getStyle(input.styleId).prompt;
  const used = new Set(scenes.flatMap((s) => s.cast || []));

  for (const [i, c] of (plan.cast || []).entries()) {
    if (c.ref || !used.has(c.id)) continue;
    if (c.id === 'photo') {
      c.ref = pathOf(job, job.styledImage || input.imageFile);
      continue;
    }
    log(job, `رسم الشخصية: ${c.name_ar}`);
    await save();
    c.ref = pathOf(job, await paint(job, `cast-${i + 1}`, characterPicture(style, c)));
    return true;
  }

  return false;
}

const characterPicture = (style, c) => ({
  prompt: `${style}. Character design reference of one single character: ${c.look}. Full body from head to feet, neutral standing pose, facing the viewer, plain light gray background, soft even light. Only this character, shown once. No text, no watermark.`,
  width: 768, height: 1024,
});

/** Paint the opening frame of scene i from the characters' pictures. */
async function paintFrame(job, i, save) {
  const { input, plan } = job;
  const scene = plan.scenes[i];
  log(job, `رسم أول لقطة للمشهد ${i + 1}/${plan.scenes.length}`);
  await save();
  const cast = (plan.cast || []).filter((c) => c.ref && scene.cast?.includes(c.id));
  const placeFrame = placeOf(job, i, (s) => s.frame)?.frame;
  const references = await Promise.all([...cast.map((c) => c.ref), ...(placeFrame ? [pathOf(job, placeFrame)] : [])].map(readPicture));
  const prompt = framePrompt(job, scene, cast, !!placeFrame);
  try {
    scene.frame = await paint(job, `frame-${i + 1}-t${scene.take || 1}`, { prompt, references, ...pictureSize(input.aspect) });
  } catch (err) {
    if (err instanceof QuotaError) throw err;
    // The image model gives no reason when its content filter says no.
    throw new Error(`لم يقبل نموذج الرسم المشهد ${i + 1}: قد يكون مزدحماً، أو أن وصف المشهد لا يناسب فلتر المحتوى. اضغط «متابعة»، وإن تكرر الرفض فاضغط «إعادة» بجانب المشهد وعدّل وصفه.`);
  }
}

/** An earlier frame in the same location keeps the scenery the same too. */
const placeOf = (job, i, has) => job.plan.scenes[i].place
  && job.plan.scenes.find((s, n) => n !== i && s.place === job.plan.scenes[i].place && has(s, n));

function framePrompt(job, scene, cast, placeFrame) {
  return [
    `${getStyle(job.input.styleId).prompt}.`,
    `A single full-frame film still, not a collage: ${scene.still || `the opening frame of this shot: ${scene.prompt}`}`,
    ...cast.map((c, n) => `${c.name} is the character in image ${n + 1}${c.look ? ` (${c.look})` : ''}. Keep the same face, hair, clothes, colors and proportions as in image ${n + 1}, but take the pose, size and background from the description.`),
    ...(placeFrame ? [`Image ${cast.length + 1} shows the same location earlier in the film: keep only its scenery, colors and light. The people and animals in it are the same characters at an earlier moment, not extra ones: do not copy them from it.`] : []),
    cast.length ? `There are exactly ${cast.length} main characters in the whole picture: ${cast.map((c) => c.name).join(' and ')}. Any other word for them in the description means the same one. Never draw a character twice.` : '',
    'No text, no watermark, no borders.',
  ].join(' ');
}

/** Paint every missing character and opening frame in one go on a Modal GPU, which has no daily quota. */
async function startPainting(job, wanted, save) {
  const { input, plan } = job;
  const style = getStyle(input.styleId).prompt;
  const stamp = Date.now().toString(36);
  const items = [];
  const pictures = [];
  try {
    const link = async (path) => {
      const url = (await store.links([path])).get(path);
      if (!url) throw new Error(`no link to ${path}`);
      return { url };
    };
    const add = async (item, picture) => {
      items.push(item);
      pictures.push({ id: item.id, seed: crypto.randomInt(2 ** 31), references: [], ...picture, upload: await store.uploadUrl(job.id, item.file) });
    };
    const used = new Set(wanted.flatMap((i) => plan.scenes[i].cast || []));
    for (const [n, c] of (plan.cast || []).entries()) {
      if (c.ref || !used.has(c.id)) continue;
      if (c.id === 'photo') c.ref = pathOf(job, job.styledImage || input.imageFile);
      else await add({ id: `cast-${n}`, cast: n, file: `cast-${n + 1}-${stamp}.jpg` }, characterPicture(style, c));
    }
    const inBatch = (i) => items.some((x) => x.scene === i);
    for (const i of wanted) {
      const scene = plan.scenes[i];
      const cast = (plan.cast || []).filter((c) => scene.cast?.includes(c.id));
      const place = placeOf(job, i, (s, n) => s.frame || inBatch(n));
      const references = await Promise.all(cast.map((c) => (c.ref ? link(c.ref) : { id: `cast-${plan.cast.indexOf(c)}` })));
      if (place) references.push(place.frame ? await link(pathOf(job, place.frame)) : { id: `frame-${plan.scenes.indexOf(place)}` });
      await add({ id: `frame-${i}`, scene: i, file: `frame-${i + 1}-t${scene.take || 1}-${stamp}.jpg` },
        { prompt: framePrompt(job, scene, cast, !!place), references, ...pictureSize(input.aspect) });
    }
    job.modal = { kind: 'pictures', run: await gpu.paint(pictures), items };
    log(job, `رسم ${items.length} من الصور دفعة واحدة…`);
  } catch (err) {
    if (isBusy(err)) return sleep(15_000);
    giveUpOnModal(job, err.message);
  }
  await save();
}

async function stylize(job) {
  const { input } = job;
  try {
    const image = await readPicture(pathOf(job, input.imageFile));
    const prompt = `Redraw this image in this style: ${getStyle(input.styleId).prompt}. Keep the same subjects, poses, composition and framing. No text, no watermark.`;
    if (config.engine === 'free') {
      job.styledImage = await paint(job, 'styled', { prompt, references: [image], ...pictureSize(input.aspect) });
      return;
    }
    const m = (await generateImage({ imageDataUrl: dataUrl(image), prompt: `${prompt} Aspect ratio ${input.aspect}.` }))
      .match(/^data:(image\/(?:png|webp|jpeg));base64,(.+)$/);
    if (!m) throw new Error('Image model returned no image data');
    const name = `styled.${extOf(m[1])}`;
    await store.putFile(job.id, name, Buffer.from(m[2], 'base64'), m[1]);
    job.styledImage = name;
  } catch (err) {
    if (err instanceof QuotaError) {
      job.imageReady = false; // try again when there is quota
      throw err;
    }
    log(job, `تعذّر تحويل الصورة، سنستخدم الأصلية (${err.message})`);
  }
}

/** Send every ready scene to the Modal GPU at once: the model is loaded one time for all of them. */
async function startBatch(job, ready, save) {
  const { input, plan } = job;
  const size = modalSize(input.resolution, input.aspect);
  const stamp = Date.now().toString(36);
  try {
    const items = ready.map((i) => ({ i, raw: `raw-${i + 1}-${stamp}.mp4` }));
    const clips = await Promise.all(items.map(async ({ i, raw }) => {
      const scene = plan.scenes[i];
      const start = openingPicture(job, i, isPainted(job));
      const image = start && (await store.links([pathOf(job, start)])).get(pathOf(job, start));
      if (start && !image) throw new Error('no link to the opening picture');
      return { id: String(i), prompt: scene.prompt, seconds: scene.duration, ...size, image, upload: await store.uploadUrl(job.id, raw) };
    }));
    job.modal = { run: await gpu.render(clips), items };
    for (const i of ready) plan.scenes[i].status = 'generating';
    log(job, `تحريك ${ready.length} من المشاهد دفعة واحدة…`);
  } catch (err) {
    if (isBusy(err)) { // another video is using the GPU
      await sleep(15_000);
      return;
    }
    giveUpOnModal(job, err.message);
  }
  await save();
}

function giveUpOnModal(job, reason) {
  console.error(`[${job.id}] Modal: ${reason}`);
  job.modal = null;
  job.modalFails = (job.modalFails || 0) + 1;
  job.plan.scenes.forEach((s) => s.status === 'generating' && (s.status = 'pending'));
  log(job, job.modalFails < MODAL_TRIES ? 'تعذّر جزء من الدفعة، سيُعاد' : 'المحرك السريع غير متاح الآن، سنكمل بالحصة المجانية');
}

/** Take the clips that are ready, one per call; wait a little when there are none yet. */
async function collectBatch(job, save) {
  const { run, items } = job.modal;
  let state;
  try {
    state = await gpu.status(run);
    job.modal.errors = 0;
  } catch (err) {
    job.modal.errors = (job.modal.errors || 0) + 1;
    if (job.modal.errors >= 5) giveUpOnModal(job, err.message);
    else await sleep(5000);
    return;
  }
  // The log arrives a few seconds late: a run without its last line may only look unfinished.
  if (state.exitCode !== null && !state.events.some((e) => e.finished) && (job.modal.late = (job.modal.late || 0) + 1) <= 4) {
    state.exitCode = null;
  }
  const done = new Set(state.events.map((e) => e.done).filter(Boolean));
  if (job.modal.kind === 'pictures') return collectPictures(job, state, done, save);
  const item = items.find((x) => done.has(String(x.i)) && job.plan.scenes[x.i].status !== 'done');
  if (item) {
    const raw = await store.getFile(job.id, item.raw);
    await finishScene(job, item.i, raw, isPainted(job));
    job.plan.scenes[item.i].model = 'LTX-2.3';
    await store.deleteFile(job.id, item.raw).catch(() => {});
    return;
  }
  if (state.exitCode === null) return sleep(6000);
  if (items.every((x) => job.plan.scenes[x.i].status === 'done')) job.modal = null;
  else giveUpOnModal(job, JSON.stringify(state.events.filter((e) => e.failed)) + state.tail);
  await save();
}

async function collectPictures(job, state, done, save) {
  const { plan } = job;
  const { items } = job.modal;
  for (const x of items.filter((y) => done.has(y.id) && !y.taken)) {
    x.taken = true;
    if (x.scene === undefined) plan.cast[x.cast].ref = pathOf(job, x.file);
    else plan.scenes[x.scene].frame = x.file;
    log(job, x.scene === undefined ? `رُسمت الشخصية: ${plan.cast[x.cast].name_ar}` : `رُسمت أول لقطة للمشهد ${x.scene + 1}`);
  }
  if (items.every((x) => x.taken)) job.modal = null;
  else if (state.exitCode !== null) giveUpOnModal(job, JSON.stringify(state.events.filter((e) => e.failed)) + state.tail);
  else {
    await save();
    return sleep(4000);
  }
  await save();
}

/** The picture a scene starts from, if any. */
function openingPicture(job, i, painted) {
  const { input, plan } = job;
  if (plan.scenes[i].frame) return plan.scenes[i].frame;
  if (startsFromPhoto(job, i)) return job.styledImage || input.imageFile;
  return !painted && i > 0 ? `last-${i}.jpg` : null;
}

async function renderScene(job, i, painted, save) {
  const { input, plan } = job;
  const scene = plan.scenes[i];
  let size = frameSize(input.resolution, input.aspect);
  scene.status = 'generating';
  log(job, scene.source ? `تجهيز مقطعك للمشهد ${i + 1}…` : `تحريك المشهد ${i + 1}/${plan.scenes.length}…`);
  await save();

  const startName = openingPicture(job, i, painted);
  const image = startName && !scene.source ? await readPicture(pathOf(job, startName)) : null;

  const total = () => estimateCost(plan.scenes, input.resolution).seconds;
  job.format ||= clipFormat(input.resolution, input.aspect, total());

  let raw;
  if (scene.source) {
    raw = await store.getFile(job.id, scene.source);
    const planned = scene.duration;
    scene.duration = Math.min(30, Math.max(1, Math.floor((await videoSeconds(raw)) * 2) / 2));
    if (scene.duration > planned && !fitsInFile(job.format, total())) scene.duration = planned;
  } else if (scene.motion === 'camera') {
    raw = await cameraClip(image.buffer, { width: job.format.width, height: job.format.height, seconds: scene.duration, move: i + (scene.take || 1) - 1 });
  } else if (config.mock) {
    raw = await mockClip({ seconds: scene.duration, ...size });
  } else if (config.engine === 'free') {
    const make = () => generateClip({ prompt: scene.prompt, seconds: scene.duration, ...size, image, timeoutMs: STEP_TIMEOUT });
    const out = await make().catch((err) => {
      if (!(err instanceof QuotaError) && scene.duration > SHORT_SCENE) {
        log(job, `تعذّر المشهد ${i + 1} بطول ${scene.duration} ثوانٍ، سيُنتج بطول ${SHORT_SCENE}`);
        scene.duration = SHORT_SCENE;
        return make();
      }
      if (!(err instanceof QuotaError) || input.resolution !== 'high') throw err;
      log(job, `الحصة المتبقية لا تكفي للجودة العالية، سيُنتج المشهد ${i + 1} بالجودة السريعة`);
      size = frameSize('fast', input.aspect);
      return make();
    });
    raw = out.buffer;
    scene.model = out.model;
  } else {
    raw = await paidClip(job, scene, image, save);
    if (!raw) return; // still rendering remotely: the next step keeps waiting for it
  }

  await finishScene(job, i, raw, painted);
}

/** Fit a raw clip to the finished video's format and save it. */
async function finishScene(job, i, raw, painted) {
  const { input, plan } = job;
  const scene = plan.scenes[i];
  job.format ||= clipFormat(input.resolution, input.aspect, estimateCost(plan.scenes, input.resolution).seconds);
  if (!painted && i < plan.scenes.length - 1) {
    await store.putFile(job.id, `last-${i + 1}.jpg`, await lastFrame(raw), 'image/jpeg');
  }
  const clip = await finishClip(raw, { ...job.format, audio: input.audio, seconds: scene.duration });
  const name = `scene-${i + 1}-t${scene.take || 1}.mp4`;
  await store.putFile(job.id, name, clip, 'video/mp4');
  scene.file = name;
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

function mockPlan(input, saved) {
  const n = clamp(input.sceneCount || Math.ceil(input.totalSeconds / LIMITS.maxScene), 1, MAX_SCENES);
  const cast = saved.length
    ? saved.map((c) => ({ id: c.id, name: c.name, name_ar: c.name, look: c.look, ref: c.file }))
    : [{ id: 'hero', name: 'Hero', name_ar: 'البطل', look: 'a small orange cat with a blue scarf' }];
  return {
    title_ar: 'خطة تجريبية',
    logline_ar: input.idea.slice(0, 120),
    cast,
    scenes: Array.from({ length: n }, (_, i) => ({
      duration: clamp(Math.round(input.totalSeconds / n), LIMITS.minScene, LIMITS.maxScene),
      cast: cast.map((c) => c.id), place: 'park', still: `Mock frame ${i + 1}`,
      prompt: `${getStyle(input.styleId).prompt}. Mock scene ${i + 1}: ${input.idea}`,
      caption_ar: `مشهد ${i + 1}`,
    })),
  };
}
