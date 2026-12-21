import fs from 'node:fs/promises';
import { config } from './config.js';

const api = (p) => `${config.apiOrigin}/api/v1${p}`;

function headers() {
  if (!config.apiKey) throw new Error('OPENROUTER_API_KEY is not set (see .env.example)');
  return {
    Authorization: `Bearer ${config.apiKey}`,
    'Content-Type': 'application/json',
    'X-Title': 'Animation Agent',
  };
}

async function request(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { ...headers(), ...(init.headers || {}) }, redirect: 'error' });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    if (res.status === 402) {
      throw new Error('رصيد OpenRouter ما يكفي. اشحن رصيد من openrouter.ai/settings/credits أو قلل الطول/الجودة.');
    }
    if (res.status === 401) throw new Error('مفتاح OpenRouter غير صحيح أو ملغى.');
    throw new Error(`OpenRouter ${res.status}: ${body.slice(0, 500)}`);
  }
  return res;
}

// Only ever send our key to OpenRouter's own video URLs.
function assertVideoUrl(url) {
  if (typeof url !== 'string' || !url.startsWith(api('/videos/'))) {
    throw new Error(`Unexpected video URL: ${url}`);
  }
}

/** Chat completion. With json=true the reply is parsed as a JSON object. */
export async function chat({ model, messages, json = false, temperature = 0.7, maxTokens = 3000 }) {
  const body = { model, messages, temperature, max_tokens: maxTokens };
  if (json) body.response_format = { type: 'json_object' };
  const res = await request(api('/chat/completions'), { method: 'POST', body: JSON.stringify(body) });
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!json) return text;
  return parseJson(text);
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error(`Director did not return JSON: ${text.slice(0, 300)}`);
  }
}

/** Image generation/editing via an image-output chat model. Returns a data URL. */
export async function generateImage({ prompt, imageDataUrl }) {
  const content = [{ type: 'text', text: prompt }];
  if (imageDataUrl) content.push({ type: 'image_url', image_url: { url: imageDataUrl } });
  const res = await request(api('/chat/completions'), {
    method: 'POST',
    body: JSON.stringify({
      model: config.imageModel,
      modalities: ['image', 'text'],
      messages: [{ role: 'user', content }],
    }),
  });
  const data = await res.json();
  const url = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!url) throw new Error('Image model returned no image');
  return url;
}

/** Submit a video job. Returns { id, polling_url, status }. */
export async function submitVideo(payload) {
  const res = await request(api('/videos'), { method: 'POST', body: JSON.stringify(payload) });
  return res.json();
}

export async function getVideoStatus(pollingUrl) {
  assertVideoUrl(pollingUrl);
  const res = await request(pollingUrl);
  return res.json();
}

/** Poll until the job ends. Calls onTick(status) after each poll. */
export async function waitForVideo(pollingUrl, { intervalMs = 10000, timeoutMs = 30 * 60 * 1000, onTick } = {}) {
  const start = Date.now();
  for (;;) {
    const s = await getVideoStatus(pollingUrl);
    onTick?.(s);
    if (s.status === 'completed') return s;
    if (['failed', 'cancelled', 'expired'].includes(s.status)) {
      throw new Error(`Video ${s.status}: ${typeof s.error === 'string' ? s.error : JSON.stringify(s.error || {})}`);
    }
    if (Date.now() - start > timeoutMs) throw new Error('Video generation timed out');
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

export async function downloadVideo(url, outPath) {
  assertVideoUrl(url);
  const res = await request(url);
  await fs.writeFile(outPath, Buffer.from(await res.arrayBuffer()));
  return outPath;
}
