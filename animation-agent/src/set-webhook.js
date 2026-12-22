// Point the Telegram bot at the deployed site:  PUBLIC_URL=https://… npm run webhook
import { config } from './config.js';
import { bot, webhookSecret } from './telegram.js';

if (!bot || !config.publicUrl) throw new Error('Set TELEGRAM_BOT_TOKEN and PUBLIC_URL');
await bot.api.setWebhook(`${config.publicUrl}/api/telegram`, {
  secret_token: webhookSecret,
  allowed_updates: ['message', 'callback_query'],
});
console.log('Webhook set.');
