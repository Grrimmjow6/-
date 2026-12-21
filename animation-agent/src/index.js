import { config } from './config.js';
import { loadJobs } from './pipeline.js';
import { createServer } from './server.js';
import { startTelegram } from './telegram.js';

await loadJobs();

if (!config.apiKey && !config.mock) {
  console.warn('⚠️  OPENROUTER_API_KEY is not set. Put it in .env, or run with MOCK=1 to try the app for free.');
}
if (config.mock) console.log('🧪 MOCK mode: no paid API calls for video, placeholder clips only.');
if (!config.appPassword) console.warn('⚠️  APP_PASSWORD is empty: anyone who can open the site can spend your credits.');

createServer().listen(config.port, () => console.log(`🌐 Web app: http://localhost:${config.port}`));
startTelegram();
