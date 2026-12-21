import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const list = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);

export const config = {
  root,
  dataDir: path.join(root, 'data'),
  apiKey: process.env.OPENROUTER_API_KEY || '',
  apiOrigin: process.env.OPENROUTER_API_ORIGIN || 'https://openrouter.ai',
  videoModel: process.env.VIDEO_MODEL || 'alibaba/happywan',
  directorModel: process.env.DIRECTOR_MODEL || 'anthropic/claude-sonnet-5.5',
  imageModel: process.env.IMAGE_MODEL || 'google/gemini-3.1-flash-image',
  defaultResolution: process.env.DEFAULT_RESOLUTION || '720p',
  defaultAspect: process.env.DEFAULT_ASPECT || '9:16',
  maxTotalSeconds: Number(process.env.MAX_TOTAL_SECONDS || 60),
  port: Number(process.env.PORT || 3000),
  appPassword: process.env.APP_PASSWORD || '',
  telegramToken: process.env.TELEGRAM_BOT_TOKEN || '',
  allowedTelegramUsers: list(process.env.ALLOWED_TELEGRAM_USERS),
  mock: process.env.MOCK === '1' || process.env.MOCK === 'true',
};

// HappyWan limits and price per second of output (USD), from OpenRouter's catalog.
export const VIDEO_LIMITS = {
  minScene: 2,
  maxScene: 45,
  resolutions: ['480p', '720p', '1080p'],
  aspects: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
  pricePerSecond: { '480p': 0.05, '720p': 0.1, '1080p': 0.2 },
};

const ALLOWED_ORIGINS = ['https://openrouter.ai', 'https://eu.openrouter.ai', 'https://us.openrouter.ai'];
if (!ALLOWED_ORIGINS.includes(config.apiOrigin)) {
  throw new Error(`OPENROUTER_API_ORIGIN must be one of ${ALLOWED_ORIGINS.join(', ')}`);
}
