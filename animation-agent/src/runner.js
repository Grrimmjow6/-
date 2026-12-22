// Starts background work on a job, from a request handler, both on Vercel and locally.
import { waitUntil } from '@vercel/functions';
import { config } from './config.js';
import { runJob } from './pipeline.js';
import { notifyTelegram } from './telegram.js';

export function kick(id) {
  const work = config.onVercel ? runThenHandOver(id) : runJob(id, { budget: Infinity, onUpdate: notifyTelegram });
  const safe = work.catch((err) => console.error(`[${id}] run failed:`, err));
  if (config.onVercel) waitUntil(safe);
}

async function runThenHandOver(id) {
  const job = await runJob(id, { onUpdate: notifyTelegram });
  if (job?.status !== 'generating' || !config.publicUrl) return;
  // Time is nearly up: a fresh invocation carries on with the next step.
  await fetch(`${config.publicUrl}/api/jobs/${id}/continue`, {
    method: 'POST',
    headers: { 'x-app-password': config.appPassword },
    signal: AbortSignal.timeout(20_000),
  });
}
