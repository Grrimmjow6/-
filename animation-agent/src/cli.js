// Quick terminal use:  npm run cli -- "فكرتك" --style anime --len 5 --aspect 9:16 [--image photo.jpg] [--yes]
import fs from 'node:fs/promises';
import { createPlan, startProduction, runJob } from './pipeline.js';
import { store } from './store.js';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const idea = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--')).join(' ');
const imagePath = opt('image');

const image = imagePath
  ? { buffer: await fs.readFile(imagePath), mimetype: imagePath.endsWith('.png') ? 'image/png' : 'image/jpeg' }
  : undefined;

const job = await createPlan(
  {
    idea,
    styleId: opt('style', 'anime'),
    totalSeconds: opt('len', 5),
    aspect: opt('aspect'),
    resolution: opt('res'),
    sceneCount: opt('scenes'),
  },
  { image, source: 'cli' },
);
console.log(JSON.stringify(job.plan, null, 2));
console.log(`Estimate: ${job.estimate.seconds}s ≈ $${job.estimate.usd}`);
if (!args.includes('--yes')) {
  console.log('Plan only. Add --yes to produce the video.');
  process.exit(0);
}

await startProduction(job.id);
const done = await runJob(job.id, { budget: Infinity });
if (done.status !== 'done') {
  console.error(`Stopped: ${done.error}`);
  process.exit(1);
}
await fs.writeFile(`${job.id}.mp4`, await store.getFile(job.id, done.output));
console.log(`Done: ${job.id}.mp4`);
