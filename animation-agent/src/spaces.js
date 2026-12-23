// Free generation on public Hugging Face Spaces (ZeroGPU), through Gradio's HTTP API.
// Usage counts against the HF_TOKEN account's free daily GPU minutes.
import { config } from './config.js';

export class QuotaError extends Error {
  /** @param {number|null} retryAt when there should be enough quota again, if the service said so */
  constructor(message, retryAt = null, detail = '') {
    super(message);
    this.detail = detail; // the service's own words, for debugging
    this.retryAt = retryAt;
  }
}

const VIDEO_SPACES = [
  {
    name: 'LTX-2.5',
    origin: 'https://lightricks-ltx-2-5.hf.space',
    endpoint: 'run',
    maxSeconds: 5,
    // prompt, image, height, width, seconds, seed, decoder, auto length, random seed, enhance prompt
    args: (o, image) => [o.prompt, image, o.height, o.width, o.seconds, 42, 'conv', false, true, false],
  },
  {
    name: 'LTX-2.3',
    origin: 'https://lightricks-ltx-2-3.hf.space',
    endpoint: 'generate_video',
    maxSeconds: 10,
    // image, prompt, seconds, enhance prompt, seed, random seed, height, width
    args: (o, image) => [image, o.prompt, o.seconds, false, 42, true, o.height, o.width],
  },
];
const IMAGE_SPACE = { name: 'FLUX.2 klein', origin: 'https://black-forest-labs-flux-2-klein-4b.hf.space', endpoint: 'infer' };

/** The user-facing version of a quota error. */
function quotaStop(soonest, detail) {
  const retryAt = Number.isFinite(soonest) && soonest ? soonest : null;
  if (!config.hfToken) return new QuotaError('النماذج المجانية تحتاج HF_TOKEN (مجاني من huggingface.co/settings/tokens).');
  const hours = retryAt && (retryAt - Date.now()) / 3600_000;
  const when = !hours ? 'عند تجدد الحصة' : hours < 1 ? 'خلال ساعة تقريباً' : `بعد ${Math.ceil(hours)} ساعة تقريباً`;
  return new QuotaError(`انتهت حصة اليوم المجانية. كل ما أُنجز محفوظ، وسيكمل الإنتاج تلقائياً ${when}.`, retryAt, detail);
}

const auth = () => (config.hfToken ? { Authorization: `Bearer ${config.hfToken}` } : {});

/** Read a Gradio queue stream: returns the job's data, or throws the Space's own error. */
export function parseEvents(text) {
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue;
    let m;
    try { m = JSON.parse(line.slice(5)); } catch { continue; }
    if (m.msg === 'unexpected_error') throw new Error(m.message || 'تعطل النموذج');
    if (m.msg !== 'process_completed') continue;
    if (m.success !== false) return m.output.data;
    const msg = String(m.output?.error || 'أعاد النموذج خطأً بدون تفاصيل').replace(/<[^>]+>/g, '');
    if (/quota|runs limit/i.test(`${msg} ${m.title || ''}`)) {
      const t = msg.match(/try again in (?:(\d+) days?, )?(\d+):(\d+):(\d+)/i);
      const [d, h, min, sec] = (t || []).slice(1).map((n) => Number(n || 0));
      throw new QuotaError(msg, t ? Date.now() + (((d * 24 + h) * 60 + min) * 60 + sec) * 1000 : null);
    }
    throw new Error(msg);
  }
  throw new Error('انقطع الاتصال بالنموذج قبل اكتمال العمل');
}

async function upload(space, buffer, mimetype, signal) {
  const fd = new FormData();
  const ext = mimetype.split('/')[1].replace('jpeg', 'jpg');
  fd.append('files', new Blob([buffer], { type: mimetype }), `image.${ext}`);
  const res = await fetch(`${space.origin}/gradio_api/upload`, { method: 'POST', body: fd, headers: auth(), signal });
  if (!res.ok) throw new Error(`${space.name}: فشل رفع الصورة (${res.status})`);
  const [path] = await res.json();
  return { path, orig_name: `image.${ext}`, mime_type: mimetype, meta: { _type: 'gradio.FileData' } };
}

// Gradio's queue protocol, not its simpler /call one: only this one says why a run was refused.
async function call(space, data, signal) {
  const ok = async (res) => {
    if (!res.ok) throw new Error(`${space.name}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res;
  };
  if (!space.fnIndex) {
    const { dependencies } = await (await ok(await fetch(`${space.origin}/config`, { headers: auth(), signal }))).json();
    space.fnIndex = dependencies.find((d) => d.api_name === space.endpoint)?.id;
    if (space.fnIndex === undefined) throw new Error(`${space.name}: تغيّرت واجهة النموذج`);
  }
  const session = crypto.randomUUID();
  await ok(await fetch(`${space.origin}/gradio_api/queue/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...auth() },
    body: JSON.stringify({ data, fn_index: space.fnIndex, session_hash: session }),
    signal,
  }));
  const stream = await ok(await fetch(`${space.origin}/gradio_api/queue/data?session_hash=${session}`, { headers: auth(), signal }));
  return parseEvents(await stream.text());
}

/** Find the file in a Gradio output and download it, only ever from the Space itself. */
async function fetchOutput(space, output, signal) {
  const file = output?.video || output?.image || output;
  const url = file?.url || (file?.path && `${space.origin}/gradio_api/file=${file.path}`);
  if (!url || new URL(url).origin !== space.origin) throw new Error(`${space.name}: لم يُرجع ملفاً`);
  const res = await fetch(url, { headers: auth(), signal });
  if (!res.ok) throw new Error(`${space.name}: فشل تحميل الملف (${res.status})`);
  return { buffer: Buffer.from(await res.arrayBuffer()), contentType: (res.headers.get('content-type') || '').split(';')[0] };
}

/**
 * One clip, text→video or image→video. Tries each Space that can make this length, twice.
 * The free quota also limits the number of runs a day, so long clips give the most video.
 */
export async function generateClip({ prompt, seconds, width, height, image, timeoutMs }) {
  const signal = AbortSignal.timeout(timeoutMs);
  const errors = [];
  const spaces = VIDEO_SPACES.filter((s) => seconds <= s.maxSeconds);
  for (const space of [...spaces, ...spaces]) {
    if (errors.length === spaces.length) {
      if (errors.some((e) => e instanceof QuotaError)) break;
      await new Promise((r) => setTimeout(r, 4000));
    }
    try {
      const file = image ? await upload(space, image.buffer, image.mimetype, signal) : null;
      const out = await call(space, space.args({ prompt, seconds, width, height }, file), signal);
      return { buffer: (await fetchOutput(space, out[0], signal)).buffer, model: space.name };
    } catch (err) {
      if (signal.aborted) throw new Error('النموذج المجاني مزدحم واستغرق وقتاً طويلاً. حاول المتابعة بعد قليل.');
      console.error(`${space.name}: ${err.message}`);
      errors.push(err);
    }
  }
  const quota = errors.filter((e) => e instanceof QuotaError);
  if (quota.length) throw quotaStop(Math.min(...quota.map((e) => e.retryAt || Infinity).filter(Number.isFinite)), quota.map((e) => e.message).join(' | '));
  throw new Error(errors.slice(-spaces.length).map((e, i) => `${spaces[i].name}: ${e.message}`).join(' | '));
}

/** Free Spaces fail now and then for no reason: give them a few chances, except when quota is gone. */
export async function withRetries(work, { tries = 3, pauseMs = 4000 } = {}) {
  for (let n = 1; ; n++) {
    try {
      return await work();
    } catch (err) {
      if (err instanceof QuotaError || n >= tries) throw err;
      console.error(`attempt ${n} failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, pauseMs * n));
    }
  }
}

/** One picture from a text, optionally guided by reference pictures (characters, places, a photo). */
export async function generatePicture({ prompt, references = [], width, height, timeoutMs }) {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    return await withRetries(async () => {
      if (signal.aborted) throw new Error('نموذج الرسم مزدحم الآن. حاول المتابعة بعد قليل.');
      const files = await Promise.all(references.map((r) => upload(IMAGE_SPACE, r.buffer, r.mimetype, signal)));
      const out = await call(
        IMAGE_SPACE,
        [prompt, files.map((image) => ({ image, caption: null })), 'Distilled (4 steps)', 0, true, width, height, 4, 1, false],
        signal,
      );
      return fetchOutput(IMAGE_SPACE, out[0], signal);
    });
  } catch (err) {
    if (err instanceof QuotaError) throw quotaStop(err.retryAt, err.message);
    throw err;
  }
}
