const $ = (id) => document.getElementById(id);
const state = { styleId: null, aspect: null, resolution: null, image: null, mode: 'cast', motion: 'ai', characters: [], picked: new Set(), job: null, cfg: null, timer: null };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function password() {
  return localStorage.getItem('appPassword') || '';
}

async function api(path, opts = {}) {
  const headers = { 'x-app-password': password(), ...(opts.headers || {}) };
  const res = await fetch(path, { ...opts, headers });
  if (res.status === 401 && state.cfg?.passwordRequired) {
    const p = prompt('كلمة سر الاستوديو:');
    if (p !== null) {
      localStorage.setItem('appPassword', p);
      return api(path, opts);
    }
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `خطأ ${res.status}`);
  return data;
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 6000);
}

function chips(el, values, current, onPick, label = (v) => v) {
  el.innerHTML = '';
  for (const v of values) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (v === current ? ' on' : '');
    b.textContent = label(v);
    b.onclick = () => {
      onPick(v);
      [...el.children].forEach((c) => c.classList.toggle('on', c === b));
      updateCostHint();
    };
    el.appendChild(b);
  }
}

const RESOLUTION_LABEL = { fast: '⚡ سريعة', high: '💎 عالية (تستهلك حصة أكثر)' };
const MODES = {
  cast: ['🎭 ثبات الشخصيات', 'تُرسم كل شخصية مرة واحدة، ثم يبدأ كل مشهد بلقطة مرسومة منها. الأفضل للقصص والفيديوهات الطويلة.'],
  flow: ['🎞 لقطة متواصلة', 'يبدأ كل مشهد من آخر لقطة في المشهد السابق. مناسبة للمقاطع القصيرة، وقد تتغير الأشكال إذا طال الفيديو.'],
};
const MOTIONS = {
  ai: ['🎬 حركة كاملة', 'الذكاء الاصطناعي يحرّك كل المشاهد. الأجمل، لكنه يستهلك الحصة اليومية بسرعة.'],
  mix: ['⚖️ مزيج', 'المشاهد المهمة بحركة كاملة، والباقي صور بحركة كاميرا هادئة. يوفّر الحصة للفيديوهات الطويلة.'],
  camera: ['🖼 صور بحركة كاميرا', 'كل مشهد صورة تقترب منها الكاميرا أو تتحرك عليها. وإذا رفعت صورك بنفسك فلا تُستهلك الحصة.'],
  mine: ['📤 مقاطعي أنا', 'الموقع يكتب المشاهد ويرسم أول لقطة لكل مشهد، ثم تحركها في Google Flow أو غيره وترفع المقاطع ليجمعها.'],
};
const SCENE_MOTIONS = { ai: '🎬 حركة كاملة', camera: '🖼 صورة بحركة كاميرا', mine: '📤 مقطع من عندي' };
const UPLOAD_TYPES = 'video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp';
const clock = (n) => (n < 60 ? `${n} ثانية` : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')} دقيقة`);
const ASPECT_LABEL = { '9:16': '📱 9:16', '16:9': '🖥 16:9', '1:1': '⬛ 1:1', '4:3': '4:3', '3:4': '3:4', '21:9': '🎞 21:9' };

async function init() {
  const cfg = (state.cfg = await api('/api/config'));
  state.styleId = cfg.styles[0].id;
  state.aspect = cfg.defaults.aspect;
  state.resolution = cfg.defaults.resolution;
  $('meta').textContent = `${cfg.engine}${cfg.mock ? ' · وضع تجريبي' : cfg.free ? ' · مجاني' : ''}`;
  $('resolutionBox').hidden = cfg.resolutions.length < 2;
  $('len').max = cfg.maxTotalSeconds;

  const st = $('styles');
  cfg.styles.forEach((s) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'style' + (s.id === state.styleId ? ' on' : '');
    b.innerHTML = `<span class="e">${s.emoji}</span>${esc(s.name)}`;
    b.onclick = () => {
      state.styleId = s.id;
      [...st.children].forEach((c) => c.classList.toggle('on', c === b));
    };
    st.appendChild(b);
  });
  chips($('aspects'), cfg.aspects.filter((a) => ASPECT_LABEL[a]), state.aspect, (v) => (state.aspect = v), (v) => ASPECT_LABEL[v]);
  chips($('resolutions'), cfg.resolutions, state.resolution, (v) => (state.resolution = v), (v) => RESOLUTION_LABEL[v] || v);
  const showMode = (v) => {
    state.mode = v;
    $('modeHint').textContent = MODES[v][1];
  };
  const showMotion = (v) => {
    state.motion = v;
    $('motionHint').textContent = MOTIONS[v][1];
  };
  chips($('motions'), Object.keys(MOTIONS), state.motion, showMotion, (v) => MOTIONS[v][0]);
  showMotion(state.motion);
  chips($('modes'), Object.keys(MODES), state.mode, showMode, (v) => MODES[v][0]);
  showMode(state.mode);
  $('len').oninput = updateCostHint;
  updateCostHint();
  setupImage();
  setupCharacters();
  await loadGallery(); // asks for the password once, before anything else needs it
  api('/api/characters').then(showCharacters).catch(() => {});
}

function updateCostHint() {
  const len = Number($('len').value);
  const price = state.cfg.pricePerSecond[state.resolution] ?? 0;
  $('lenOut').textContent = clock(len) + (len > 30 ? ' (قد يكتمل على أكثر من يوم)' : '');
  $('planBtn').textContent = price ? `✍️ اكتب السيناريو  ·  الفيديو تقريباً $${(len * price).toFixed(2)}` : '✍️ اكتب السيناريو';
}

function setupImage() {
  const input = $('image');
  const drop = $('drop');
  const set = async (file) => {
    if (!file) return;
    try {
      state.image = await shrink(file);
    } catch {
      return toast('تعذّر فتح هذه الصورة');
    }
    $('preview').src = URL.createObjectURL(state.image);
    $('preview').hidden = false;
    $('clearImage').hidden = false;
    $('dropText').textContent = file.name;
  };
  input.onchange = () => set(input.files[0]);
  drop.ondragover = (e) => (e.preventDefault(), drop.classList.add('over'));
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    set(e.dataTransfer.files[0]);
  };
  $('clearImage').onclick = (e) => {
    e.preventDefault();
    state.image = null;
    input.value = '';
    $('preview').hidden = true;
    $('clearImage').hidden = true;
    $('dropText').textContent = '📷 أضف صورة (اختياري) — ستتحرك وتصبح أول لقطة';
  };
}

/** Shrink a photo in the browser: uploads are limited to 4.5MB and the models use ~1MP anyway. */
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1536 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error('toBlob'))), 'image/jpeg', 0.9));
}

function setupCharacters() {
  const form = $('newChar');
  $('charCancel').onclick = () => (form.hidden = true);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const file = $('charImage').files[0];
    if (!$('charName').value.trim() || !file) return toast('اكتب الاسم واختر صورة');
    const fd = new FormData();
    fd.append('name', $('charName').value);
    fd.append('look', $('charLook').value);
    const save = form.querySelector('.primary');
    save.disabled = true;
    try {
      fd.append('image', await shrink(file), 'character.jpg');
      showCharacters(await api('/api/characters', { method: 'POST', body: fd }));
      form.reset();
      form.hidden = true;
    } catch (err) {
      toast(err.message || 'تعذّر فتح هذه الصورة');
    } finally {
      save.disabled = false;
    }
  };
}

function showCharacters(list) {
  state.characters = list;
  state.picked = new Set([...state.picked].filter((id) => list.some((c) => c.id === id)));
  const box = $('characters');
  box.innerHTML = list
    .map((c) => `<div class="char${state.picked.has(c.id) ? ' on' : ''}" data-id="${esc(c.id)}" role="button" tabindex="0">
      <img src="${esc(c.imageUrl)}" alt="" /><span>${esc(c.name)}</span><button type="button" class="x" aria-label="حذف ${esc(c.name)}">✕</button></div>`)
    .join('') + '<div class="char add" role="button" tabindex="0"><b>＋</b><span>إضافة</span></div>';
  $('castHint').textContent = state.picked.size ? `اخترت ${state.picked.size}` : '(اختياري) اضغط على الشخصية لاستخدامها';
  box.querySelectorAll('.char').forEach((el) => {
    el.onkeydown = (e) => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); el.click(); } };
    el.onclick = async (e) => {
      const { id } = el.dataset;
      if (!id) return void ($('newChar').hidden = false);
      if (e.target.closest('.x')) {
        if (!confirm('حذف هذه الشخصية نهائياً؟')) return;
        return api(`/api/characters/${id}`, { method: 'DELETE' }).then(showCharacters).catch((err) => toast(err.message));
      }
      if (state.picked.has(id)) state.picked.delete(id);
      else if (state.picked.size >= state.cfg.maxCast) return toast(`يمكنك اختيار ${state.cfg.maxCast} شخصيات كحد أقصى`);
      else state.picked.add(id);
      showCharacters(state.characters);
    };
  });
}

async function makePlan() {
  const idea = $('idea').value.trim();
  if (!idea && !state.image) return toast('اكتب فكرة أو أضف صورة');
  const fd = new FormData();
  fd.append('idea', idea);
  fd.append('styleId', state.styleId);
  fd.append('aspect', state.aspect);
  fd.append('resolution', state.resolution);
  fd.append('totalSeconds', $('len').value);
  fd.append('audio', $('audio').checked);
  fd.append('mode', state.mode);
  fd.append('motion', state.motion);
  fd.append('characterIds', [...state.picked].join(','));
  fd.append('stylizeImage', $('stylize').checked);
  if ($('scenes').value) fd.append('sceneCount', $('scenes').value);
  if (state.image) fd.append('image', state.image, 'photo.jpg');

  const btn = $('planBtn');
  btn.disabled = true;
  btn.textContent = '✍️ المخرج يكتب…';
  try {
    const job = await api('/api/plan', { method: 'POST', body: fd });
    showPlan(job);
  } catch (err) {
    toast(err.message);
  } finally {
    btn.disabled = false;
    updateCostHint();
  }
}

const uploadButton = (i, label) => `<label class="button ghost upload">${label}<input type="file" accept="${UPLOAD_TYPES}" data-i="${i}" hidden /></label>`;

/** Send a clip or picture straight to storage (it can be too big for the site itself), then use it. */
async function sendMedia(job, i, file) {
  let body = file;
  if (file.type.startsWith('image/')) body = await shrink(file);
  if (body.size > 49 * 1024 * 1024) throw new Error('الملف أكبر من 50 ميجابايت');
  const post = (path, data) => api(`/api/jobs/${job.id}/scenes/${i}/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const type = body.type || (/\.mov$/i.test(file.name) ? 'video/quicktime' : 'video/mp4');
  const { url, name } = await post('upload', { type });
  if (url.startsWith('/')) await api(url, { method: 'PUT', headers: { 'Content-Type': type }, body });
  else {
    const res = await fetch(url, { method: 'PUT', headers: { 'Content-Type': type }, body });
    if (!res.ok) throw new Error('تعذّر رفع الملف، حاول مرة أخرى');
  }
  return post('media', { name });
}

function wireUploads(root, job, done) {
  root.querySelectorAll('.upload input').forEach((el) => {
    el.onchange = async () => {
      const file = el.files[0];
      if (!file) return;
      const label = el.parentElement;
      const text = label.firstChild.textContent;
      label.firstChild.textContent = '⏳ يُرفع…';
      label.classList.add('busy');
      try {
        done(await sendMedia(job, Number(el.dataset.i), file), Number(el.dataset.i));
      } catch (err) {
        toast(err.message);
        el.value = '';
        label.firstChild.textContent = text;
        label.classList.remove('busy');
      }
    };
  });
}

function showPlan(job, scroll = true) {
  state.job = job;
  $('planCard').hidden = false;
  $('resultCard').hidden = true;
  $('planTitle').textContent = job.plan.title_ar;
  $('logline').textContent = job.plan.logline_ar;
  $('planCast').innerHTML = job.plan.cast.filter((c) => c.look).map((c) => `<p><b>🎭 ${esc(c.name)}</b> <span dir="ltr">${esc(c.look)}</span></p>`).join('');
  $('sceneList').innerHTML = job.plan.scenes
    .map(
      (s, i) => `
    <div class="scene" data-i="${i}">
      <div class="scene-head"><b>مشهد ${i + 1}</b><span class="muted">${esc(s.caption_ar)}</span>
        <span style="margin-inline-start:auto" class="muted">ثواني</span><input type="number" class="dur" min="${state.cfg.minScene}" max="${state.cfg.maxScene}" value="${s.duration}" /></div>
      <textarea class="prompt" rows="4">${esc(s.prompt)}</textarea>
      <div class="scene-foot"><select class="motion" aria-label="طريقة تحريك المشهد ${i + 1}">${Object.entries(SCENE_MOTIONS)
        .map(([v, label]) => `<option value="${v}"${v === s.motion ? ' selected' : ''}>${label}</option>`).join('')}</select>
        ${uploadButton(i, s.uploaded || (i > 0 && s.frameUrl) ? '✅ تم الرفع (تغيير)' : '📤 ارفع صورة أو فيديو')}</div>
    </div>`,
    )
    .join('');
  wireUploads($('sceneList'), job, (updated, i) => {
    // Keep what was typed in the other scenes.
    const edits = editedScenes();
    updated.plan.scenes.forEach((s, n) => Object.assign(s, edits[n], n === i ? { motion: s.motion } : {}));
    showPlan(updated, false);
  });
  $('sceneList').querySelectorAll('.dur').forEach((el) => (el.oninput = renderEstimate));
  renderEstimate();
  if (scroll) $('planCard').scrollIntoView({ behavior: 'smooth' });
}

function editedScenes() {
  return [...$('sceneList').querySelectorAll('.scene')].map((el, i) => ({
    prompt: el.querySelector('.prompt').value,
    duration: Number(el.querySelector('.dur').value),
    motion: el.querySelector('.motion').value,
    caption_ar: state.job.plan.scenes[i].caption_ar,
  }));
}

function renderEstimate() {
  const secs = editedScenes().reduce((n, s) => n + (s.duration || 0), 0);
  const price = state.cfg.pricePerSecond[state.job.input.resolution] ?? 0;
  $('estimate').innerHTML = `⏱ <b>${clock(secs)}</b> · ${price ? `💵 تقريباً <b>$${(secs * price).toFixed(2)}</b>` : '💚 <b>مجاني</b>'}`;
}

async function produce() {
  const btn = $('goBtn');
  btn.disabled = true;
  try {
    const job = await api(`/api/jobs/${state.job.id}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenes: editedScenes() }),
    });
    $('planCard').hidden = true;
    follow(job);
  } catch (err) {
    toast(err.message);
  } finally {
    btn.disabled = false;
  }
}

function follow(job) {
  state.job = job;
  $('resultCard').hidden = false;
  renderProgress(job);
  $('resultCard').scrollIntoView({ behavior: 'smooth' });
  clearInterval(state.timer);
  if (job.status === 'generating') {
    // Restarts a job whose worker died; does nothing while one is running.
    api(`/api/jobs/${job.id}/continue`, { method: 'POST' }).catch(() => {});
    let polls = 0;
    state.timer = setInterval(async () => {
      try {
        const j = await api(`/api/jobs/${job.id}`);
        if (++polls % 20 === 0) api(`/api/jobs/${job.id}/continue`, { method: 'POST' }).catch(() => {});
        renderProgress(j);
        if (j.status !== 'generating') {
          clearInterval(state.timer);
          loadGallery();
          if (j.status !== 'done') toast(j.error);
        }
      } catch (err) {
        toast(err.message);
      }
    }, 4000);
  }
}

function renderProgress(job) {
  const icon = (s) => (s.status === 'done' ? '✅' : s.status === 'generating' ? '<span class="spin"></span>' : '▫️');
  const busy = job.status === 'generating';
  const { cast, scenes } = job.plan;
  // Every scene is one unit of work, every opening frame about a fifth of one.
  const done5 = scenes.reduce((n, s) => n + (s.status === 'done' ? 6 : s.frameUrl ? 1 : 0), 0);
  $('bar').hidden = !busy;
  $('bar').firstElementChild.style.width = `${Math.max(3, Math.round((done5 / (scenes.length * 6 + 1)) * 100))}%`;

  $('resultCast').innerHTML = cast.filter((c) => c.imageUrl)
    .map((c) => `<div class="char"><img src="${esc(c.imageUrl)}" alt="" /><span>${esc(c.name)}</span>
      ${c.saved ? '' : `<button type="button" class="ghost keep" data-id="${esc(c.id)}">💾 حفظ</button>`}</div>`).join('');
  $('resultCast').querySelectorAll('.keep').forEach((el) => (el.onclick = () => keepCharacter(job, cast.find((c) => c.id === el.dataset.id))));

  $('progress').innerHTML = scenes
    .map((s, i) => `<div class="prog">${icon(s)} <div>مشهد ${i + 1}<br /><span class="muted">${esc(s.caption_ar)}</span></div>
      <div class="side">${!busy && job.editable && job.status !== 'planned' && (s.status === 'done' || s.frameUrl || job.status === 'failed') ? `<button type="button" class="ghost redo" data-i="${i}">🔄 إعادة</button>` : ''}
      ${s.videoUrl ? `<video src="${esc(s.videoUrl)}" ${s.frameUrl ? `poster="${esc(s.frameUrl)}"` : ''} preload="metadata" muted loop playsinline></video>`
        : s.frameUrl ? `<img src="${esc(s.frameUrl)}" alt="" />` : ''}</div></div>
      ${job.status === 'media' && s.motion === 'mine' && s.status !== 'done' ? `<div class="mine">
        ${s.frameUrl ? `<a class="button ghost" href="${esc(s.frameUrl + (s.frameUrl.startsWith('http') ? `&download=scene-${i + 1}.jpg` : ''))}" download="scene-${i + 1}.jpg">⬇️ أول لقطة</a>` : ''}
        <button type="button" class="ghost copy" data-i="${i}">📋 انسخ الوصف</button>
        ${uploadButton(i, `📤 ارفع مقطع المشهد ${i + 1}`)}</div>` : ''}`)
    .join('');
  $('progress').querySelectorAll('video').forEach((v) => (v.onclick = () => (v.paused ? v.play() : v.pause())));
  $('progress').querySelectorAll('.redo').forEach((el) => (el.onclick = () => openRedo(job, Number(el.dataset.i), el.closest('.prog'))));
  wireUploads($('progress'), job, follow);
  $('progress').querySelectorAll('.copy').forEach((el) => (el.onclick = async () => {
    try {
      await navigator.clipboard.writeText(scenes[el.dataset.i].prompt);
      toast('تم النسخ');
    } catch {
      prompt('انسخ الوصف:', scenes[el.dataset.i].prompt);
    }
  }));
  $('log').innerHTML = job.log.slice().reverse().map((l) => `<li>${new Date(l.t).toLocaleTimeString('ar')} — ${esc(l.msg)}</li>`).join('');
  const done = job.status === 'done';
  $('finalVideo').hidden = !done;
  const waiting = job.status === 'waiting';
  const media = job.status === 'media';
  const failed = job.status === 'failed' || waiting || media;
  $('resultActions').hidden = !(done || failed);
  $('resumeBtn').hidden = !failed || media;
  $('stopNote').hidden = !failed;
  $('stopNote').textContent = failed ? `${waiting ? '🌙' : media ? '📤' : '⏸'} ${job.error}` : '';
  $('download').hidden = !done;
  if (done && $('finalVideo').getAttribute('src') !== job.videoUrl) {
    $('finalVideo').src = job.videoUrl;
    // Supabase links are cross-origin, where only its own parameter forces a download.
    $('download').href = job.videoUrl + (job.videoUrl.startsWith('http') ? '&download=animation.mp4' : '');
    $('download').download = `${job.plan.title_ar}.mp4`;
  }
}

function openRedo(job, i, row) {
  document.querySelector('.redoBox')?.remove();
  const box = document.createElement('div');
  box.className = 'redoBox';
  box.innerHTML = `<p class="muted">عدّل وصف المشهد إذا أردت، أو اتركه كما هو لمحاولة جديدة.</p>
    <textarea rows="5" dir="ltr">${esc(job.plan.scenes[i].prompt)}</textarea>
    <select class="motion" aria-label="طريقة التحريك">${Object.entries(SCENE_MOTIONS)
      .map(([v, label]) => `<option value="${v}"${v === job.plan.scenes[i].motion ? ' selected' : ''}>${label}</option>`).join('')}</select>
    <div class="actions"><button type="button" class="primary">🔄 أعد المشهد ${i + 1}</button>${uploadButton(i, '📤 أو ارفع ملفك')}<button type="button" class="ghost">إلغاء</button></div>`;
  wireUploads(box, job, follow);
  const [go, cancel] = box.querySelectorAll('button');
  cancel.onclick = () => box.remove();
  go.onclick = async () => {
    go.disabled = true;
    try {
      follow(await api(`/api/jobs/${job.id}/scenes/${i}/redo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: box.querySelector('textarea').value, motion: box.querySelector('.motion').value }),
      }));
    } catch (err) {
      toast(err.message);
      go.disabled = false;
    }
  };
  row.after(box);
}

async function keepCharacter(job, c) {
  const name = prompt('اسم الشخصية:', c.name);
  if (!name?.trim()) return;
  const fd = new FormData();
  fd.append('name', name);
  fd.append('jobId', job.id);
  fd.append('castId', c.id);
  try {
    showCharacters(await api('/api/characters', { method: 'POST', body: fd }));
    toast('تم الحفظ. تجدها في «شخصياتك المحفوظة»');
  } catch (err) {
    toast(err.message);
  }
}

async function loadGallery() {
  try {
    const jobs = await api('/api/jobs');
    $('galleryCard').hidden = !jobs.length;
    $('gallery').innerHTML = jobs
      .map(
        (j) => `<div class="thumb" data-id="${j.id}">
        ${j.videoUrl ? `<video src="${j.videoUrl}#t=0.5" muted preload="metadata"></video>` : `<div class="ph">${j.status === 'failed' ? '⚠️' : j.status === 'waiting' ? '🌙' : j.status === 'media' ? '📤' : j.status === 'planned' ? '📝' : '⏳'}</div>`}
        <div>${esc(j.plan?.title_ar || j.input.idea || '…')}</div></div>`,
      )
      .join('');
    $('gallery').querySelectorAll('.thumb').forEach((el) => {
      el.onclick = async () => {
        const j = await api(`/api/jobs/${el.dataset.id}`).catch((err) => toast(err.message));
        if (!j) return;
        if (j.status === 'planned') showPlan(j);
        else if (j.plan) follow(j);
      };
    });
  } catch {
    /* gallery is optional */
  }
}

$('planBtn').onclick = makePlan;
$('replanBtn').onclick = makePlan;
$('goBtn').onclick = produce;
$('resumeBtn').onclick = async () => {
  $('resumeBtn').disabled = true;
  try {
    follow(await api(`/api/jobs/${state.job.id}/generate`, { method: 'POST' }));
  } catch (err) {
    toast(err.message);
  } finally {
    $('resumeBtn').disabled = false;
  }
};
$('deleteBtn').onclick = async () => {
  if (!confirm('حذف هذا الفيديو وكل ملفاته نهائياً؟')) return;
  try {
    await api(`/api/jobs/${state.job.id}`, { method: 'DELETE' });
    $('resultCard').hidden = true;
    loadGallery();
  } catch (err) {
    toast(err.message);
  }
};
$('newBtn').onclick = () => {
  $('resultCard').hidden = true;
  $('idea').value = '';
  $('create').scrollIntoView({ behavior: 'smooth' });
  $('idea').focus();
};

init().catch((err) => toast(err.message));
