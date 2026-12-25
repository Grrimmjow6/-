import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const list = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);
const flag = (v) => v === '1' || v === 'true';

// "free" = open models on Hugging Face ZeroGPU. "openrouter" = paid HappyWan.
const engine = env.ENGINE === 'openrouter' ? 'openrouter' : 'free';

const FREE_DIRECTORS = [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'z-ai/glm-5.3:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
];

export const ENGINES = {
  free: {
    label: 'LTX-2.5',
    minScene: 2,
    maxScene: 10,
    resolutions: ['fast', 'high'],
    pricePerSecond: { fast: 0, high: 0 },
  },
  openrouter: {
    label: 'HappyWan',
    minScene: 2,
    maxScene: 15,
    resolutions: ['480p', '720p', '1080p'],
    pricePerSecond: { '480p': 0.05, '720p': 0.1, '1080p': 0.2 },
  },
};
export const ASPECTS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];
export const LIMITS = ENGINES[engine];
export const MAX_SCENES = 40;
export const MAX_CAST = 3;

const directors = list(env.DIRECTOR_MODELS);

// The two halves of the Modal key are easy to paste with extra text or in each other's box.
const modalKey = (prefix) =>
  `${env.MODAL_TOKEN_ID || ''}\n${env.MODAL_TOKEN_SECRET || ''}`.match(new RegExp(`(?<![A-Za-z0-9])${prefix}-[A-Za-z0-9]+`))?.[0] || '';

export const config = {
  root,
  dataDir: path.join(root, 'data'),
  engine,
  onVercel: !!env.VERCEL,
  publicUrl: env.PUBLIC_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : ''),
  apiKey: env.OPENROUTER_API_KEY || '',
  apiOrigin: 'https://openrouter.ai',
  hfToken: env.HF_TOKEN || '',
  modalTokenId: modalKey('ak'),
  modalTokenSecret: modalKey('as'),
  videoModel: env.VIDEO_MODEL || 'alibaba/happywan',
  // In free mode anything that is not a ":free" model is dropped, so it can never bill.
  directorModels:
    engine === 'free'
      ? [...directors.filter((m) => m.endsWith(':free')), ...FREE_DIRECTORS]
      : directors.length ? directors : ['anthropic/claude-sonnet-5.5'],
  imageModel: env.IMAGE_MODEL || 'google/gemini-3.1-flash-image',
  defaultResolution: LIMITS.resolutions.includes(env.DEFAULT_RESOLUTION) ? env.DEFAULT_RESOLUTION : LIMITS.resolutions[0],
  defaultAspect: ASPECTS.includes(env.DEFAULT_ASPECT) ? env.DEFAULT_ASPECT : '9:16',
  maxTotalSeconds: Number(env.MAX_TOTAL_SECONDS || (engine === 'free' ? 180 : 30)),
  port: Number(env.PORT || 3000),
  appPassword: env.APP_PASSWORD || '',
  supabaseUrl: env.SUPABASE_URL || '',
  // Either a secret key, or a publishable key plus the server's own limited login.
  supabaseKey: env.SUPABASE_SECRET_KEY || env.SUPABASE_PUBLISHABLE_KEY || '',
  supabaseLogin: env.SUPABASE_SECRET_KEY ? null : { email: env.SUPABASE_SERVER_EMAIL || '', password: env.SUPABASE_SERVER_PASSWORD || '' },
  telegramToken: env.TELEGRAM_BOT_TOKEN || '',
  allowedTelegramUsers: list(env.ALLOWED_TELEGRAM_USERS),
  mock: flag(env.MOCK),
};
