// Local entry point (Vercel uses api/index.js).
import { config, LIMITS } from './config.js';
import { createServer } from './server.js';
import { bot } from './telegram.js';

console.log(config.mock ? '🧪 MOCK: placeholder clips, no AI calls.' : `🎞 Video engine: ${LIMITS.label}`);
if (!config.mock && !config.apiKey) console.warn('⚠️  OPENROUTER_API_KEY is missing (the director needs it; free models cost nothing).');
if (!config.mock && config.engine === 'free' && !config.hfToken) console.warn('⚠️  HF_TOKEN is missing: anonymous use of the free models is very limited.');

createServer().listen(config.port, () => console.log(`🌐 http://localhost:${config.port}`));
bot?.start({ onStart: (me) => console.log(`🤖 Telegram bot @${me.username}`) });
