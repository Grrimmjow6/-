import test from 'node:test';
import assert from 'node:assert/strict';
process.env.MOCK = '1';
process.env.ENGINE = 'free';
process.env.APP_PASSWORD = 'secret';
const { createPlan, startProduction, runJob } = await import('../src/pipeline.js');
const { parseEvents, QuotaError } = await import('../src/spaces.js');
const { store } = await import('../src/store.js');
const { createServer } = await import('../src/server.js');
const { config } = await import('../src/config.js');

test('a job runs in resumable steps and finished scenes are not redone', async () => {
  const { id } = await createPlan({ idea: 'قطة', totalSeconds: 10 });
  await startProduction(id);
  let job = await runJob(id, { budget: 0 }); // one step per invocation, as on Vercel
  assert.deepEqual(job.plan.scenes.map((s) => s.status), ['done', 'pending']);
  job = await runJob(id, { budget: 0 });
  assert.equal(job.status, 'generating');
  job = await runJob(id, { budget: 0 });
  assert.equal(job.status, 'done');
  assert.ok((await store.getFile(id, 'final.mp4')).length > 10_000);
});

test('only one worker holds a job, and a started job cannot start twice', async () => {
  const { id } = await createPlan({ idea: 'x', totalSeconds: 5 });
  await startProduction(id);
  await assert.rejects(startProduction(id));
  const [a, b] = await Promise.all([runJob(id), runJob(id)]);
  assert.equal([a, b].filter((j) => j === null).length, 1);
});

test('failed jobs keep finished scenes and can resume', async () => {
  const { id } = await createPlan({ idea: 'x', totalSeconds: 10 });
  await startProduction(id);
  await runJob(id, { budget: 0 });
  const job = await store.getJob(id);
  await store.saveJob({ ...job, status: 'failed', error: 'quota' });
  await startProduction(id);
  const done = await runJob(id, { budget: Infinity });
  assert.equal(done.status, 'done');
});

test('Gradio event streams', () => {
  assert.deepEqual(parseEvents('event: heartbeat\ndata: null\n\nevent: complete\ndata: [1]\n\n'), [1]);
  assert.throws(() => parseEvents('event: error\ndata: {"error":"You have exceeded your ZeroGPU runs limit."}\n\n'), QuotaError);
  assert.throws(() => parseEvents('event: heartbeat\ndata: null\n\n'));
});

test('free mode never uses a paid model', () => assert.ok(config.directorModels.every((m) => m.endsWith(':free'))));

test('the API needs the password, and job files are not exposed', async (t) => {
  const server = createServer().listen(0);
  t.after(() => server.close());
  const url = `http://localhost:${server.address().port}`;
  assert.equal((await fetch(`${url}/api/jobs`)).status, 401);
  const res = await fetch(`${url}/api/jobs`, { headers: { 'x-app-password': 'secret' } });
  assert.equal(res.status, 200);
  const [job] = await res.json();
  assert.equal((await fetch(`${url}/media/${job.id}/job.json`)).status, 404);
  assert.equal((await fetch(`${url}/media/..%2f..%2f.env`)).status, 404);
  assert.equal((await fetch(`${url}/api/telegram`, { method: 'POST' })).status, 404);
});

test('director moves past busy and silent models and cancels the losers', async () => {
  const { firstAnswer } = await import('../src/director.js');
  let cancelled = false;
  const ask = (model, signal) => {
    if (model === 'busy') return Promise.reject(new Error('429'));
    if (model === 'fast') return Promise.resolve('plan');
    return new Promise((_, no) => signal.addEventListener('abort', () => { cancelled = true; no(new Error('aborted')); }));
  };
  assert.equal(await firstAnswer(['busy', 'silent', 'fast'], ask, { patienceMs: 20 }), 'plan');
  assert.equal(cancelled, true);
  await assert.rejects(firstAnswer(['busy', 'busy'], ask), /429/);
});
