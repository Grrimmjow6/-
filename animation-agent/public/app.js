const $ = (id) => document.getElementById(id);
const state = { styleId: null, aspect: null, resolution: null, image: null, job: null, cfg: null, timer: null };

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

const ASPECT_LABEL = { '9:16': '📱 9:16', '16:9': '🖥 16:9', '1:1': '⬛ 1:1', '4:3': '4:3', '3:4': '3:4', '21:9': '🎞 21:9' };

async function init() {
  const cfg = (state.cfg = await api('/api/config'));
  state.styleId = cfg.styles[0].id;
  state.aspect = cfg.defaults.aspect;
  state.resolution = cfg.defaults.resolution;
  $('meta').textContent = `${cfg.videoModel}${cfg.mock ? ' · وضع تجريبي (مجاني)' : ''}`;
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
  chips($('resolutions'), cfg.resolutions, state.resolution, (v) => (state.resolution = v));
  $('len').oninput = updateCostHint;
  updateCostHint();
  setupImage();
  loadGallery();
}

function updateCostHint() {
  const len = Number($('len').value);
  const price = state.cfg.pricePerSecond[state.resolution] ?? 0.1;
  $('lenOut').textContent = `${len}`;
  $('planBtn').textContent = `✍️ اكتب السيناريو  ·  الفيديو تقريباً $${(len * price).toFixed(2)}`;
}

function setupImage() {
  const input = $('image');
  const drop = $('drop');
  const set = (file) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast('الصورة أكبر من 10MB');
    state.image = file;
    $('preview').src = URL.createObjectURL(file);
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
    $('dropText').textContent = '📷 أضف صورة (اختياري) — راح تتحرك وتصير أول لقطة';
  };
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
  fd.append('continuity', $('continuity').checked);
  fd.append('stylizeImage', $('stylize').checked);
  if ($('scenes').value) fd.append('sceneCount', $('scenes').value);
  if (state.image) fd.append('image', state.image);

  const btn = $('planBtn');
  btn.disabled = true;
  btn.textContent = '✍️ المخرج يكتب…';
  try {
    const job = await api('/api/plan', { method: 'POST', body: fd });
    if (job.status === 'failed') throw new Error(job.error);
    showPlan(job);
  } catch (err) {
    toast(err.message);
  } finally {
    btn.disabled = false;
    updateCostHint();
  }
}

function showPlan(job) {
  state.job = job;
  $('planCard').hidden = false;
  $('resultCard').hidden = true;
  $('planTitle').textContent = job.plan.title_ar;
  $('logline').textContent = job.plan.logline_ar;
  $('sceneList').innerHTML = job.plan.scenes
    .map(
      (s, i) => `
    <div class="scene" data-i="${i}">
      <div class="scene-head"><b>مشهد ${i + 1}</b><span class="muted">${esc(s.caption_ar)}</span>
        <span style="margin-inline-start:auto" class="muted">ثواني</span><input type="number" class="dur" min="2" max="45" value="${s.duration}" /></div>
      <textarea class="prompt" rows="4">${esc(s.prompt)}</textarea>
    </div>`,
    )
    .join('');
  $('sceneList').querySelectorAll('.dur').forEach((el) => (el.oninput = renderEstimate));
  renderEstimate();
  $('planCard').scrollIntoView({ behavior: 'smooth' });
}

function editedScenes() {
  return [...$('sceneList').querySelectorAll('.scene')].map((el, i) => ({
    prompt: el.querySelector('.prompt').value,
    duration: Number(el.querySelector('.dur').value),
    caption_ar: state.job.plan.scenes[i].caption_ar,
  }));
}

function renderEstimate() {
  const secs = editedScenes().reduce((n, s) => n + (s.duration || 0), 0);
  const price = state.cfg.pricePerSecond[state.job.input.resolution] ?? 0.1;
  $('estimate').innerHTML = `⏱ <b>${secs}</b> ثانية · 💵 تقريباً <b>$${(secs * price).toFixed(2)}</b>`;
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
    state.timer = setInterval(async () => {
      try {
        const j = await api(`/api/jobs/${job.id}`);
        renderProgress(j);
        if (j.status !== 'generating') {
          clearInterval(state.timer);
          loadGallery();
          if (j.status === 'failed') toast(j.error);
        }
      } catch (err) {
        toast(err.message);
      }
    }, 4000);
  }
}

function renderProgress(job) {
  const icon = (s) => (s.status === 'done' ? '✅' : s.status === 'generating' ? '<span class="spin"></span>' : '▫️');
  $('progress').innerHTML =
    (job.styledImageUrl ? `<div class="prog">🎨 الصورة بعد التحويل <img src="${job.styledImageUrl}" style="width:70px;border-radius:6px;margin-inline-start:auto"></div>` : '') +
    job.plan.scenes
      .map(
        (s, i) => `<div class="prog">${icon(s)} مشهد ${i + 1} <span class="muted">${esc(s.caption_ar)}</span>
        ${s.videoUrl ? `<video src="${s.videoUrl}" muted loop autoplay playsinline></video>` : ''}</div>`,
      )
      .join('');
  $('log').innerHTML = job.log.slice().reverse().map((l) => `<li>${new Date(l.t).toLocaleTimeString('ar')} — ${esc(l.msg)}</li>`).join('');
  const done = job.status === 'done';
  $('finalVideo').hidden = !done;
  $('resultActions').hidden = !(done || job.status === 'failed');
  $('download').hidden = !done;
  if (done && $('finalVideo').getAttribute('src') !== job.videoUrl) {
    $('finalVideo').src = job.videoUrl;
    $('download').href = job.videoUrl;
    $('download').download = `${job.plan.title_ar}.mp4`;
  }
}

async function loadGallery() {
  try {
    const jobs = await api('/api/jobs');
    $('galleryCard').hidden = !jobs.length;
    $('gallery').innerHTML = jobs
      .map(
        (j) => `<div class="thumb" data-id="${j.id}">
        ${j.videoUrl ? `<video src="${j.videoUrl}#t=0.5" muted preload="metadata"></video>` : `<div class="ph">${j.status === 'failed' ? '⚠️' : j.status === 'planned' ? '📝' : '⏳'}</div>`}
        <div>${esc(j.plan?.title_ar || j.input.idea || '…')}</div></div>`,
      )
      .join('');
    $('gallery').querySelectorAll('.thumb').forEach((el) => {
      el.onclick = () => {
        const j = jobs.find((x) => x.id === el.dataset.id);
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
$('newBtn').onclick = () => {
  $('resultCard').hidden = true;
  $('idea').value = '';
  $('create').scrollIntoView({ behavior: 'smooth' });
  $('idea').focus();
};

init().catch((err) => toast(err.message));
