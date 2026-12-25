import test from 'node:test';
import assert from 'node:assert/strict';
process.env.MOCK = '1';
process.env.ENGINE = 'free';
process.env.APP_PASSWORD = 'secret';
const { createPlan, startProduction, runJob, redoScene, resumeWaiting, sceneUpload, useUpload } = await import('../src/pipeline.js');
const { parseEvents, QuotaError, withRetries } = await import('../src/spaces.js');
const { normalizePlan } = await import('../src/director.js');
const { mockImage, mockClip, videoSeconds } = await import('../src/ffmpeg.js');
const { store } = await import('../src/store.js');
const { createServer } = await import('../src/server.js');
const { config } = await import('../src/config.js');

test('a job runs in resumable steps and finished scenes are not redone', async () => {
  const { id } = await createPlan({ idea: 'قطة', totalSeconds: 10, sceneCount: 2 });
  await startProduction(id);
  // One step per invocation, as on Vercel: character, then every frame, then every clip, then join.
  let job;
  for (let i = 0; i < 3; i++) job = await runJob(id, { budget: 0 });
  assert.ok(job.plan.cast[0].ref && job.plan.scenes.every((s) => s.frame && s.status === 'pending'));
  job = await runJob(id, { budget: 0 });
  assert.deepEqual(job.plan.scenes.map((s) => s.status), ['done', 'pending']);
  job = await runJob(id, { budget: 0 });
  assert.equal(job.status, 'generating');
  job = await runJob(id, { budget: 0 });
  assert.equal(job.status, 'done');
  assert.ok((await store.getFile(id, 'final.mp4')).length > 10_000);

  // Redoing one scene keeps the other and gives a new final video.
  const [kept, old] = job.plan.scenes.map((s) => s.file);
  await redoScene(id, 1, { prompt: 'new' });
  job = await runJob(id, { budget: Infinity });
  assert.equal(job.output, 'final-2.mp4');
  assert.equal(job.plan.scenes[0].file, kept);
  assert.notEqual(job.plan.scenes[1].file, old);
  await store.deleteJob(id);
  assert.equal(await store.getJob(id), null);
});

test('flow mode chains scenes on the last frame', async () => {
  const { id } = await createPlan({ idea: 'x', totalSeconds: 10, sceneCount: 2, mode: 'flow' });
  await startProduction(id);
  const job = await runJob(id, { budget: Infinity });
  assert.equal(job.status, 'done');
  assert.ok(job.plan.scenes.every((s) => !s.frame));
  assert.ok((await store.getFile(id, 'last-1.jpg')).length > 1000);
});

test('a saved character is reused as the reference, and waiting jobs resume by themselves', async () => {
  await store.putFile('characters', 'abcd1234.jpg', await mockImage({ width: 64, height: 64 }), 'image/jpeg');
  await store.saveCharacter({ id: 'abcd1234', name: 'ليلى', look: 'red scarf', file: 'characters/abcd1234.jpg' });
  const { id, plan } = await createPlan({ idea: 'x', totalSeconds: 5 }, { characterIds: ['abcd1234'] });
  assert.equal(plan.cast[0].ref, 'characters/abcd1234.jpg');
  for (const j of await store.listByStatus('waiting', 99)) await store.deleteJob(j.id);
  await store.saveJob({ ...(await store.getJob(id)), status: 'waiting' });
  assert.equal(await resumeWaiting(), null);
  assert.equal(await resumeWaiting(-1), id);
  assert.equal((await runJob(id, { budget: Infinity })).status, 'done');
  await store.deleteCharacter('abcd1234');
  assert.ok(!(await store.listCharacters()).some((c) => c.id === 'abcd1234'));
});

test('plans repeat the same look in every scene and add up to the asked length', () => {
  const plan = normalizePlan(
    { cast: [{ id: 'a', name: 'Layla', look: 'red scarf' }], scenes: [{ duration: 5, cast: ['a'], action: 'runs' }, { duration: 2, cast: ['a'], action: 'stops' }, { duration: 9, cast: [], action: 'rain' }] },
    { style: { prompt: 'anime' }, count: 3, total: 15 },
  );
  assert.deepEqual(plan.scenes.map((s) => s.prompt.includes('Layla: red scarf')), [true, true, false]);
  assert.equal(plan.scenes.reduce((n, s) => n + s.duration, 0), 15);
  assert.throws(() => normalizePlan({ scenes: [{ action: 'x' }] }, { style: { prompt: 'a' }, count: 10 }));
});

test('only one worker holds a job, and a started job cannot start twice', async () => {
  const { id } = await createPlan({ idea: 'x', totalSeconds: 5 });
  await startProduction(id);
  await assert.rejects(startProduction(id));
  const [a, b] = await Promise.all([runJob(id), runJob(id)]);
  assert.equal([a, b].filter((j) => j === null).length, 1);
});

test('failed jobs keep finished scenes and can resume', async () => {
  const { id } = await createPlan({ idea: 'x', totalSeconds: 10, sceneCount: 2 });
  await startProduction(id);
  await runJob(id, { budget: 0 });
  const job = await store.getJob(id);
  await store.saveJob({ ...job, status: 'failed', error: 'quota' });
  await startProduction(id);
  const done = await runJob(id, { budget: Infinity });
  assert.equal(done.status, 'done');
});

test('Gradio event streams', () => {
  const done = (o) => `data: {"msg":"estimation"}\n\ndata: ${JSON.stringify({ msg: 'process_completed', ...o })}\n\n`;
  assert.deepEqual(parseEvents(done({ success: true, output: { data: [1] } })), [1]);
  assert.throws(() => parseEvents(done({ success: false, output: { error: null } })), (e) => !(e instanceof QuotaError));
  assert.throws(
    () => parseEvents(done({ success: false, output: { error: 'You have exceeded your GPU quota (170s requested vs. 90s left). Try again in 2:00:00' } })),
    (e) => e instanceof QuotaError && Math.abs(e.retryAt - Date.now() - 7200_000) < 5000,
  );
  assert.throws(() => parseEvents('data: {"msg":"heartbeat"}\n\n'));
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

test('passing failures are retried, a finished quota is not', async () => {
  let n = 0;
  assert.equal(await withRetries(async () => { if (++n < 3) throw new Error('x'); return n; }, { pauseMs: 1 }), 3);
  n = 0;
  await assert.rejects(withRetries(async () => { n++; throw new QuotaError('q'); }, { pauseMs: 1 }), QuotaError);
  assert.equal(n, 1);
});

test('camera scenes, own clips and own pictures', async () => {
  const { id } = await createPlan({ idea: 'x', totalSeconds: 9, sceneCount: 3, motion: 'camera' });
  const clip = await mockClip({ seconds: 4, width: 320, height: 180 });
  await startProduction(id, { scenes: ['camera', 'mine', 'camera'].map((motion) => ({ prompt: 'p', duration: 3, motion })) });
  let job = await runJob(id, { budget: Infinity });
  // Everything else gets made, then it waits for the user's clip.
  assert.equal(job.status, 'media');
  assert.deepEqual(job.plan.scenes.map((s) => s.status), ['done', 'pending', 'done']);
  assert.ok(job.plan.scenes[1].frame); // the opening frame to use in the other tool
  await assert.rejects(useUpload(id, 1, '../job.json'));
  await assert.rejects(sceneUpload(id, 1, 'text/html'));
  const { name } = await sceneUpload(id, 1, 'video/mp4');
  await store.putFile(id, name, clip);
  await useUpload(id, 1, name);
  job = await runJob(id, { budget: Infinity });
  assert.equal(job.status, 'done');
  assert.equal(job.plan.scenes[1].duration, 4); // the clip's own length
  const total = await videoSeconds(await store.getFile(id, job.output));
  assert.ok(Math.abs(total - 10) < 0.2, `joined length ${total}`);

  const picture = await sceneUpload(id, 0, 'image/jpeg');
  await store.putFile(id, picture.name, await mockImage({ width: 300, height: 500 }));
  await useUpload(id, 0, picture.name);
  job = await runJob(id, { budget: Infinity });
  assert.equal(job.status, 'done');
  assert.equal(job.plan.scenes[0].frame, picture.name);
});

test('mixed motion animates only some scenes', async () => {
  const { plan } = await createPlan({ idea: 'x', totalSeconds: 60, sceneCount: 6, motion: 'mix' });
  assert.deepEqual(plan.scenes.map((s) => s.motion), ['ai', 'camera', 'camera', 'ai', 'camera', 'camera']);
});

test('a character that a scene mentions is always in its cast', () => {
  const plan = normalizePlan({
    cast: [{ id: 'S', name: 'Sara', look: 'red scarf' }, { id: 'H', name: 'Hawk', look: 'brown' }],
    scenes: [
      { duration: 5, cast: ['S'], still: "Sara holds a small hawk's wing", action: 'she smiles' },
      { duration: 5, cast: ['S'], still: 'Sara alone', action: 'she looks at the hawks' },
    ],
  }, { style: { prompt: 'anime' }, count: 2, total: 10 });
  assert.deepEqual(plan.scenes.map((s) => s.cast), [['S', 'H'], ['S']]);
  assert.match(plan.scenes[0].prompt, /Hawk: brown/);
});

test('every picture is painted before the first clip', async () => {
  const { id } = await createPlan({ idea: 'x', totalSeconds: 9, sceneCount: 3 });
  await startProduction(id);
  const job = await runJob(id, { budget: Infinity });
  assert.equal(job.status, 'done');
  const msgs = job.log.map((l) => l.msg);
  const lastPicture = msgs.findLastIndex((m) => m.startsWith('رسم'));
  assert.ok(lastPicture > 0 && lastPicture < msgs.findIndex((m) => m.startsWith('تحريك')));
});

test('when the quota is too small for a picture, clips that still fit are made', async (t) => {
  const { id } = await createPlan({ idea: 'x', totalSeconds: 6, sceneCount: 2 });
  await startProduction(id);
  for (let i = 0; i < 2; i++) await runJob(id, { budget: 0 }); // character and the first frame
  const clip = await mockClip({ seconds: 3, width: 320, height: 180 });
  const refused = `data:${JSON.stringify({ msg: 'process_completed', success: false, output: { error: 'You have exceeded your free ZeroGPU quota (142s requested vs. 136s left). Try again in 23:00:00' } })}`;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const { origin, pathname } = new URL(url);
    const json = (x) => new Response(JSON.stringify(x));
    if (pathname === '/config') return json({ dependencies: ['infer', 'generate_video'].map((api_name, n) => ({ api_name, id: n })) });
    if (pathname.endsWith('/upload')) return json(['p.jpg']);
    if (pathname.endsWith('/join')) return json({});
    if (pathname.endsWith('/data')) {
      return new Response(origin.includes('flux') ? refused
        : `data:${JSON.stringify({ msg: 'process_completed', success: true, output: { data: [{ url: `${origin}/v.mp4` }] } })}`);
    }
    return new Response(clip);
  });
  const { mock, hfToken } = config;
  Object.assign(config, { mock: false, hfToken: 'x' });
  try {
    const job = await runJob(id, { budget: Infinity });
    assert.equal(job.status, 'waiting');
    assert.deepEqual(job.plan.scenes.map((s) => s.status), ['done', 'pending']);
    assert.match(job.errorDetail, /142s requested/);
    assert.ok(job.retryAt > Date.now() + 22 * 3600_000);
    assert.equal(job.paused, null);
  } finally {
    Object.assign(config, { mock, hfToken });
  }
});

test('with Modal, all scenes are made in one batch, and a failed one falls back', async (t) => {
  const { gpu, modalSize } = await import('../src/modal.js');
  const real = { ...gpu };
  Object.assign(config, { modalTokenId: 'ak-x', modalTokenSecret: 'as-x' });
  t.after(() => { Object.assign(gpu, real); Object.assign(config, { modalTokenId: '', modalTokenSecret: '' }); });
  assert.deepEqual(modalSize('fast', '16:9'), { width: 1280, height: 704 });
  assert.deepEqual(modalSize('high', '9:16'), { width: 896, height: 1536 });

  const batches = [];
  gpu.render = async (clips) => { batches.push(clips); return `run-${batches.length}`; };
  const paints = [];
  gpu.paint = async (pictures) => { paints.push(pictures); return `paint-${paints.length}`; };
  let polls = 0;
  const finish = (events) => { // the first look comes before the log is complete
    if (polls++ % 2 === 0) return { exitCode: 0, events: events.slice(0, 1), tail: '' };
    return { exitCode: 0, events: [...events, { finished: true }], tail: '' };
  };
  let broken = [];
  let brokenPicture = null;
  gpu.status = async (run) => {
    if (run.startsWith('paint')) {
      const events = [];
      for (const p of paints[run.split('-')[1] - 1]) {
        if (p.id === brokenPicture) { events.push({ failed: p.id }); continue; }
        const [, id, name] = p.upload.match(/jobs\/([^/]+)\/upload\/(.+)$/);
        await store.putFile(id, name, await mockImage({ width: 64, height: 64 }), 'image/jpeg');
        events.push({ done: p.id });
      }
      return finish(events);
    }
    const clips = batches[run.split('-')[1] - 1];
    const events = [];
    for (const c of clips) {
      if (broken.includes(c.id)) { events.push({ failed: c.id, error: 'x' }); continue; }
      const [, id, name] = c.upload.match(/jobs\/([^/]+)\/upload\/(.+)$/);
      if ((await store.getJob(id)).plan.scenes[c.id].status !== 'done') await store.putFile(id, name, await mockClip({ seconds: c.seconds, width: 320, height: 180 }), 'video/mp4');
      events.push({ done: c.id });
    }
    return finish(events);
  };

  const a = await createPlan({ idea: 'x', totalSeconds: 9, sceneCount: 3 });
  await startProduction(a.id);
  let job = await runJob(a.id, { budget: Infinity });
  assert.equal(job.status, 'done');
  assert.equal(batches.length, 1);
  assert.ok(batches[0].length === 3 && batches[0].every((c) => c.image && c.prompt));
  assert.equal(job.modal, null);
  // One painting run: the character first, then every frame drawn from it.
  assert.equal(paints.length, 1);
  assert.deepEqual(paints[0].map((p) => p.id), ['cast-0', 'frame-0', 'frame-1', 'frame-2']);
  assert.deepEqual(paints[0][1].references[0], { id: 'cast-0' });
  assert.match(job.plan.scenes[0].frame, /^frame-1-t1-/);

  // Scene 2 always fails there: the others are kept, and it is made with the free quota.
  broken = ['1'];
  batches.length = 0;
  const b = await createPlan({ idea: 'x', totalSeconds: 9, sceneCount: 3 });
  await startProduction(b.id);
  job = await runJob(b.id, { budget: Infinity });
  assert.equal(job.status, 'done');
  assert.equal(batches.length, 1);
  assert.equal(job.modalFails, 1);

  // A picture that fails there is painted the old way; the rest are kept.
  broken = [];
  brokenPicture = 'frame-2';
  paints.length = 0;
  const d = await createPlan({ idea: 'x', totalSeconds: 9, sceneCount: 3 });
  await startProduction(d.id);
  job = await runJob(d.id, { budget: Infinity });
  assert.equal(job.status, 'done');
  assert.equal(paints.length, 1);
  assert.equal(job.plan.scenes[2].frame, 'frame-3-t1.jpg');
  brokenPicture = null;

  // The free quota said no before Modal did the work: that must not hold back the finished video.
  const e = await createPlan({ idea: 'x', totalSeconds: 9, sceneCount: 3 });
  await startProduction(e.id);
  await store.saveJob({ ...(await store.getJob(e.id)), paused: { pictures: { message: 'q', retryAt: Date.now() + 3600_000 } } });
  assert.equal((await runJob(e.id, { budget: Infinity })).status, 'done');

  // Short videos do not start the big GPU.
  batches.length = 0;
  const c = await createPlan({ idea: 'x', totalSeconds: 6, sceneCount: 2 });
  await startProduction(c.id);
  assert.equal((await runJob(c.id, { budget: Infinity })).status, 'done');
  assert.equal(batches.length, 0);
  for (const x of [a, b, c, d, e]) await store.deleteJob(x.id);
});
