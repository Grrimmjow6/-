// The second video engine: LTX-2.3 on a GPU of the owner's Modal account, paid from its monthly free credits.
// Everything runs in short-lived sandboxes, so nothing costs anything while no video is being made.
import fs from 'node:fs/promises';
import path from 'node:path';
import { ModalClient, AlreadyExistsError } from 'modal';
import { config } from './config.js';

const LTX_COMMIT = 'ae855f8538843825f9015a419cf4ba5edaf5eec2';
export const GPUS = ['H100', 'A100-80GB'];
const APP = 'animation-agent';

let client;
const shape = (v = '') => `${v.length} حرف، ${/^a[ks]-/.test(v.trim()) ? `يبدأ بـ ${v.trim().slice(0, 3)}` : 'بداية غير متوقعة'}`; // never the value itself
function modal() {
  if (!config.modalTokenId || !config.modalTokenSecret) {
    throw new Error(`مفتاح Modal غير مكتمل. MODAL_TOKEN_ID: ${shape(process.env.MODAL_TOKEN_ID)}. MODAL_TOKEN_SECRET: ${shape(process.env.MODAL_TOKEN_SECRET)}`);
  }
  return (client ||= new ModalClient({ tokenId: config.modalTokenId, tokenSecret: config.modalTokenSecret }));
}

const image = () => modal().images.fromRegistry('python:3.11-slim')
  .dockerfileCommands(['RUN apt-get update && apt-get install -y --no-install-recommends git libgl1 libglib2.0-0 && pip install --no-cache-dir uv'])
  .dockerfileCommands(['RUN uv pip install --system --no-cache torch==2.8.0 torchaudio==2.8.0'])
  .dockerfileCommands([
    'RUN uv pip install --system --no-cache transformers==4.57.6 accelerate einops scipy av pillow tqdm safetensors sentencepiece "scikit-image>=0.25.2" "huggingface_hub[hf_xet]<1.0"',
    `RUN git init -q /ltx && cd /ltx && git remote add origin https://github.com/Lightricks/LTX-2.git && git fetch -q --depth 1 origin ${LTX_COMMIT} && git checkout -q FETCH_HEAD`,
    'ENV PYTHONPATH=/ltx/packages/ltx-core/src:/ltx/packages/ltx-pipelines/src PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True',
  ]);

// The picture model needs newer libraries than the video model, so it has an image of its own.
const painterImage = () => modal().images.fromRegistry('python:3.11-slim')
  .dockerfileCommands(['RUN pip install --no-cache-dir uv && uv pip install --system --no-cache torch==2.8.0'])
  .dockerfileCommands(['RUN uv pip install --system --no-cache diffusers==0.41.0 transformers==5.24.1 accelerate==1.16.0 safetensors==0.8.0 sentencepiece==0.2.3 pillow==13.0.0 hf-xet==1.8.2']);

const PROGRAMS = {
  download: ['worker.py', image], render: ['worker.py', image], 'paint-models': ['painter.py', painterImage], paint: ['painter.py', painterImage],
};

/** Start a sandbox and return its id at once. `mode`: one of PROGRAMS. */
async function start(mode, { timeoutMs, readOnly = false, ...params }) {
  const [program, machine] = PROGRAMS[mode];
  const app = await modal().apps.fromName(APP, { createIfMissing: true });
  const volume = await modal().volumes.fromName('ltx-models', { createIfMissing: true });
  const script = await fs.readFile(path.join(config.root, 'modal', program), 'utf8');
  const sandbox = await modal().sandboxes.create(app, machine(), {
    command: ['python', '-u', '-c', script, mode],
    volumes: { '/models': readOnly ? volume.withMountOptions({ readOnly: true }) : volume },
    tags: { mode },
    name: mode, // one of each at a time: a repeated request cannot spend twice
    timeoutMs,
    ...params,
  });
  return sandbox.sandboxId;
}

export const downloadModels = async () => start('download', {
  cpu: 4, memoryMiB: 8192, timeoutMs: 60 * 60_000, secrets: [await modal().secrets.fromObject({ HF_TOKEN: config.hfToken })],
});

export const downloadPainter = () => start('paint-models', { cpu: 2, memoryMiB: 4096, timeoutMs: 30 * 60_000 });

/** pictures: [{id, prompt, width, height, seed, references: [{url} | {id}], upload}], made in order */
export const paintBatch = async (pictures) => start('paint', {
  gpu: ['A10', 'L40S'], cpu: 1, memoryMiB: 4096, readOnly: true,
  timeoutMs: (6 + pictures.length * 0.75) * 60_000,
  secrets: [await modal().secrets.fromObject({ SPEC: JSON.stringify({ pictures }) })],
});

/** clips: [{id, prompt, seconds, width, height, image, upload}] */
export const renderBatch = async (clips, gpu = GPUS[0]) => start('render', {
  gpu, cpu: 1, memoryMiB: 8192, readOnly: true, // it can use more when needed; a big reservation is billed even when idle
  timeoutMs: (6 + clips.length * 1.5) * 60_000, // a hard stop, so a hanging run cannot eat the credits
  secrets: [await modal().secrets.fromObject({ SPEC: JSON.stringify({ clips }) })],
});

/** → {exitCode: null while running, events, tail} */
export async function sandboxStatus(id) {
  const sandbox = await modal().sandboxes.fromId(id);
  const exitCode = await sandbox.poll();
  const read = async (params) => {
    let text = '';
    for await (const entry of sandbox.logs.tail(params)) text += entry.message;
    return text.split('\n');
  };
  const [out, lines] = await Promise.all([read({ entries: 300, source: 'stdout' }), read({ entries: 100 })]);
  const events = out.filter((l) => l.startsWith('@{')).flatMap((l) => {
    try { return [JSON.parse(l.slice(1))]; } catch { return []; }
  });
  return { exitCode, events, tail: lines.slice(-25).join('\n').slice(-3000) };
}

export async function runningSandboxes() {
  const app = await modal().apps.fromName(APP, { createIfMissing: true });
  const runs = [];
  for await (const s of modal().sandboxes.list({ appId: app.appId })) runs.push({ run: s.sandboxId, ...(await s.getTags()) });
  return runs;
}

export const stopSandbox = async (id) => (await modal().sandboxes.fromId(id)).terminate();

export const modalReady = () => !!(config.modalTokenId && config.modalTokenSecret);
export const isBusy = (err) => err instanceof AlreadyExistsError;

/** What the pipeline calls; tests replace these. */
export const gpu = { render: renderBatch, paint: paintBatch, status: sandboxStatus };

// The model needs multiples of 64. Areas measured on an H100: 25 s and 41 s of work for a 10-second clip.
const AREA = { fast: 1280 * 704, high: 1536 * 896 };
export function modalSize(resolution, aspect) {
  const [a, b] = aspect.split(':').map(Number);
  const side = (ratio) => Math.round(Math.sqrt((AREA[resolution] || AREA.fast) * ratio) / 64) * 64;
  return { width: side(a / b), height: side(b / a) };
}
