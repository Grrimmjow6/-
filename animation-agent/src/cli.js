// Quick terminal use:  npm run cli -- "فكرتك" --style anime --len 8 --aspect 9:16 [--image photo.jpg] [--yes]
import fs from 'node:fs/promises';
import { loadJobs, createPlan, startProduction, events, jobFile } from './pipeline.js';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const idea = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--')).join(' ');
const imagePath = opt('image');

await loadJobs();
const image = imagePath
  ? { buffer: await fs.readFile(imagePath), mimetype: imagePath.endsWith('.png') ? 'image/png' : 'image/jpeg' }
  : undefined;

const job = await createPlan(
  {
    idea,
    styleId: opt('style', 'anime'),
    totalSeconds: opt('len', 8),
    aspect: opt('aspect'),
    resolution: opt('res'),
    sceneCount: opt('scenes'),
  },
  { image, source: 'cli' },
);
if (job.status === 'failed') {
  console.error(job.error);
  process.exit(1);
}
console.log(JSON.stringify(job.plan, null, 2));
console.log(`Estimate: ${job.estimate.seconds}s ≈ $${job.estimate.usd}`);
if (!args.includes('--yes')) {
  console.log('Plan only. Add --yes to produce the video.');
  process.exit(0);
}

events.on('update', (j) => {
  if (j.id !== job.id) return;
  if (j.status === 'done') {
    console.log(`Done: ${jobFile(j, j.output)}`);
    process.exit(0);
  }
  if (j.status === 'failed') {
    console.error(`Failed: ${j.error}`);
    process.exit(1);
  }
});
startProduction(job);
