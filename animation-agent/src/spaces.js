// Free generation on public Hugging Face Spaces (ZeroGPU), through Gradio's HTTP API.
// Usage counts against the HF_TOKEN account's free daily GPU minutes.
import { config } from './config.js';

export class QuotaError extends Error {}

const VIDEO_SPACES = [
  {
    name: 'LTX-2.5',
    origin: 'https://lightricks-ltx-2-5.hf.space',
    endpoint: 'run',
    // prompt, image, height, width, seconds, seed, decoder, auto length, random seed, enhance prompt
    args: (o, image) => [o.prompt, image, o.height, o.width, o.seconds, 42, 'conv', false, true, false],
  },
  {
    name: 'LTX-2.3',
    origin: 'https://lightricks-ltx-2-3.hf.space',
    endpoint: 'generate_video',
    // image, prompt, seconds, enhance prompt, seed, random seed, height, width
    args: (o, image) => [image, o.prompt, o.seconds, false, 42, true, o.height, o.width],
  },
];
const IMAGE_SPACE = { name: 'FLUX.2 klein', origin: 'https://black-forest-labs-flux-2-klein-4b.hf.space', endpoint: 'infer' };

const QUOTA_MESSAGE = () => (config.hfToken
  ? 'انتهت حصة اليوم المجانية. المشاهد الجاهزة محفوظة، وسيكمل الإنتاج تلقائياً عند تجدد الحصة.'
  : 'النماذج المجانية تحتاج HF_TOKEN (مجاني من huggingface.co/settings/tokens).');

const auth = () => (config.hfToken ? { Authorization: `Bearer ${config.hfToken}` } : {});

/** Parse the end of a Gradio /call stream: returns its data, or throws the Space's error. */
export function parseEvents(text) {
  for (const block of text.split(/\r?\n\r?\n/)) {
    const event = block.match(/^event: *(.+)$/m)?.[1]?.trim();
    const raw = block.match(/^data: *(.*)$/m)?.[1];
    if (event === 'complete') return JSON.parse(raw);
    if (event === 'error') {
      let info = null;
      try { info = JSON.parse(raw); } catch { /* not JSON */ }
      const msg = String(info?.error || info?.title || 'أعاد النموذج خطأً بدون تفاصيل').replace(/<[^>]+>/g, '');
      if (/quota|runs limit/i.test(`${msg} ${info?.title || ''}`)) throw new QuotaError(msg);
      throw new Error(msg);
    }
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

async function call(space, data, signal) {
  const base = `${space.origin}/gradio_api/call/${space.endpoint}`;
  const res = await fetch(base, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify({ data }), signal,
  });
  if (!res.ok) throw new Error(`${space.name}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const { event_id: id } = await res.json();
  const stream = await fetch(`${base}/${id}`, { headers: auth(), signal });
  if (!stream.ok) throw new Error(`${space.name}: ${stream.status}`);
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

/** One clip, text→video or image→video. Tries each Space in turn. */
export async function generateClip({ prompt, seconds, width, height, image, timeoutMs }) {
  const signal = AbortSignal.timeout(timeoutMs);
  const errors = [];
  for (const space of [...VIDEO_SPACES, ...VIDEO_SPACES]) {
    if (errors.length === VIDEO_SPACES.length) {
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
  if (errors.some((e) => e instanceof QuotaError)) {
    throw new QuotaError(QUOTA_MESSAGE());
  }
  throw new Error(errors.slice(-VIDEO_SPACES.length).map((e, i) => `${VIDEO_SPACES[i].name}: ${e.message}`).join(' | '));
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
    if (err instanceof QuotaError) throw new QuotaError(QUOTA_MESSAGE());
    throw err;
  }
}
