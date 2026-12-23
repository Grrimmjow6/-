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
  const res = await fetch(url, { signal: AbortSignal.timeout(90_000), ...init, headers: { ...headers(), ...(init.headers || {}) }, redirect: 'error' });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    if (res.status === 402) {
      throw new Error('رصيد OpenRouter غير كافٍ. اشحنه من openrouter.ai/settings/credits أو قلل الطول/الجودة.');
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

/** Chat completion that must answer with a JSON object. */
export async function chatJson({ model, messages, temperature = 0.7, maxTokens = 16000, signal }) {
  const body = { model, messages, temperature, max_tokens: maxTokens, reasoning: { effort: 'low' } };
  // Long thinking on the slow free models can outlast a Vercel function.
  if (config.engine === 'free') body.reasoning = { enabled: false };
  // Second lock on free mode: OpenRouter itself refuses any endpoint that costs money.
  if (config.engine === 'free') body.provider = { max_price: { prompt: 0, completion: 0 } };
  const res = await request(api('/chat/completions'), { method: 'POST', body: JSON.stringify(body), ...(signal && { signal }) });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || 'OpenRouter error');
  return parseJson(data.choices?.[0]?.message?.content ?? '');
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

export async function downloadVideo(url) {
  assertVideoUrl(url);
  return Buffer.from(await (await request(url)).arrayBuffer());
}
