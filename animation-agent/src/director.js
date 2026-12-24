import { chatJson } from './openrouter.js';
import { config, LIMITS, MAX_CAST, MAX_SCENES } from './config.js';
import { getStyle } from './styles.js';

const SYSTEM = `You are the director of an AI animation studio. The user gives an idea (often in Arabic, any dialect) and optionally a reference image. You turn it into a shot plan. For every scene an image model first paints the opening frame, then a video model (${LIMITS.label}) animates it with sound.

Rules:
- "cast": the recurring characters, at most ${MAX_CAST}. "look" is in ENGLISH, 25-45 words, only permanent looks that stay true in every scene (no injuries, bandages or held objects): species or age and build, face, hair, exact clothes, exact colors. No actions, no mood. Minor characters stay out of the cast.
- "scenes": exactly the requested number. Each scene lists in "cast" the ids of the characters visible in it, and in "place" a short id of its location; reuse the same place id whenever the story is in the same location.
- "still": ENGLISH, 25-45 words: the opening frame as a photograph would show it: who is where, pose, setting details, framing, lighting.
- "action": ENGLISH, 30-70 words: what moves during the scene, plus one camera move and the sounds heard. Up to 5 seconds: one clear action. Longer: two or three small connected actions in order, so the scene never stands still.
- Refer to cast members by their English name everywhere. Never describe their looks again in "still" or "action", and never mention the style: both are added automatically.
- Tell a real story: opening, development, turning point, ending. Vary the framing (wide, medium, close-up) between neighbouring scenes.
- If dialogue or narration fits, put spoken lines inside "action" as: <cast name> says in Arabic: "...". Only cast members of this story speak. Keep lines short (about 2 words per second). Only add speech when the idea calls for it.
- Everything is family friendly. Children are always fully dressed, shown in everyday poses (standing, sitting, walking, playing), in neutral framing; never lying down, never described with words like "intimate".
- In "still" and "action" use only a character's cast name, never a second word for it (not "the bird" next to "Falcon").
- Never use real celebrities, real brand logos, or named copyrighted characters; describe original characters instead.
- Scene durations are whole seconds between ${LIMITS.minScene} and ${LIMITS.maxScene}, adding up to the requested total.
- All Arabic text is in clear Modern Standard Arabic. "caption_ar" is a short Arabic summary of the scene for the user's UI.

Return ONLY a JSON object:
{"title_ar": string, "logline_ar": string, "cast": [{"id": string, "name": string, "name_ar": string, "look": string}], "scenes": [{"duration": int, "cast": [string], "place": string, "still": string, "action": string, "caption_ar": string}]}`;

/**
 * Turn an idea into a shot plan.
 * @param {object} o
 * @param {string} o.idea
 * @param {string} o.styleId
 * @param {number} o.totalSeconds
 * @param {number} [o.sceneCount]  force a number of scenes
 * @param {string} [o.imageDataUrl] reference image the video starts from
 * @param {string} [o.aspect]
 * @param {{id:string,name:string,look:string}[]} [o.saved] the user's saved characters to use
 */
export async function planVideo({ idea, styleId, totalSeconds, sceneCount, imageDataUrl, aspect, saved = [], motion }) {
  const style = getStyle(styleId);
  const total = clamp(Math.round(totalSeconds || 5), LIMITS.minScene, config.maxTotalSeconds);
  const fewest = Math.ceil(total / LIMITS.maxScene);
  const most = Math.min(MAX_SCENES, Math.floor(total / LIMITS.minScene));
  const count = clamp(sceneCount || (config.engine === 'free' ? fewest : Math.ceil(total / 8)), fewest, most);

  const brief = [
    `IDEA: ${idea || '(no text: animate the reference image in a natural, delightful way)'}`,
    `STYLE (for your information): ${style.prompt}`,
    `TOTAL DURATION: ${total} seconds`,
    `ASPECT RATIO: ${aspect || config.defaultAspect} (compose shots for it)`,
    `NUMBER OF SCENES: exactly ${count}`,
    ...(motion === 'mix' ? ['Also give every scene a "motion": "ai" for the few scenes whose action matters most (about one in three), "camera" for calm scenes that work as a still picture with a slow camera move.'] : []),
    ...(saved.length ? [
      'SAVED CHARACTERS: the story is about them. Put them in "cast" with exactly these ids, names and looks:',
      ...saved.map((c) => `- id "${c.id}", name "${c.name}", look "${c.look || 'exactly as in the reference picture'}"`),
    ] : []),
    imageDataUrl
      ? 'A reference image is attached. Scene 1 starts exactly from it: its "action" says how that picture starts to move. Its main subject is the first cast member, with the id "photo".'
      : 'No reference image.',
  ].join('\n');

  const userContent = [{ type: 'text', text: brief }];
  if (imageDataUrl) userContent.push({ type: 'image_url', image_url: { url: imageDataUrl } });
  // For models without eyes: guessing what the picture shows would contradict it.
  const blindBrief = `${brief}\nYou cannot see the image. Do not guess: set the look of "photo" to an empty string and never state its colors, clothes or features.`;

  const ask = async (model, signal) => {
    const send = (content) => chatJson({
      model, signal,
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content }],
    });
    try {
      const plan = await send(userContent).catch((err) => {
        // Retry without the picture only when this model cannot read pictures.
        if (imageDataUrl && !signal.aborted && /image/i.test(err.message)) return send(blindBrief);
        throw err;
      });
      return { ...normalizePlan(plan, { style, count, total, saved, hasImage: !!imageDataUrl }), model };
    } catch (err) {
      if (!signal.aborted) console.error(`director ${model}: ${err.message}`);
      throw err;
    }
  };
  try {
    return await firstAnswer(config.directorModels, ask);
  } catch (err) {
    throw new Error(`نماذج كتابة السيناريو مزدحمة الآن، حاول بعد دقيقة. (${err.message.slice(0, 160)})`);
  }
}

/**
 * Free models are often busy or slow. Try them in order, moving on when one fails or has
 * been silent for `patienceMs`; the first usable answer wins and the others are cancelled.
 */
export async function firstAnswer(models, ask, { patienceMs = 20_000, limitMs = 200_000 } = {}) {
  const abort = new AbortController();
  return new Promise((resolve, reject) => {
    let next = 0;
    let running = 0;
    let lastError = new Error('no model');
    let patience;
    const finish = (fn, value) => {
      clearTimeout(patience);
      clearTimeout(limit);
      abort.abort();
      fn(value);
    };
    const limit = setTimeout(() => finish(reject, new Error('timeout')), limitMs);
    const start = () => {
      clearTimeout(patience);
      if (abort.signal.aborted) return;
      if (next >= models.length) {
        if (!running) finish(reject, lastError);
        return;
      }
      running++;
      patience = setTimeout(start, patienceMs);
      ask(models[next++], abort.signal).then(
        (answer) => finish(resolve, answer),
        (err) => {
          running--;
          lastError = err;
          start();
        },
      );
    };
    start();
  });
}

const text = (v) => String(v ?? '').trim();
const sentence = (v) => text(v).replace(/[\s.]*$/, '.');

/** Check the model's answer and build the final prompts, so every scene repeats the same looks. */
export function normalizePlan(plan, { style, count = 1, total, saved = [], hasImage = false }) {
  const byId = new Map(saved.map((c) => [c.id, c]));
  const cast = (Array.isArray(plan?.cast) ? plan.cast : [])
    .filter((c) => text(c?.id))
    .map((c) => {
      const own = byId.get(text(c.id));
      return {
        id: text(c.id),
        name: own?.name || text(c.name) || text(c.id),
        name_ar: own?.name || text(c.name_ar) || text(c.name),
        look: own ? own.look : text(c.look).slice(0, 500),
        ...(own && { ref: own.file }),
      };
    });
  // Characters the user chose are in the video whatever the model did.
  for (const c of saved) if (!cast.some((x) => x.id === c.id)) cast.unshift({ id: c.id, name: c.name, name_ar: c.name, look: c.look, ref: c.file });
  if (hasImage && !cast.some((c) => c.id === 'photo')) cast.unshift({ id: 'photo', name: 'the main character', name_ar: 'شخصية الصورة', look: '' });
  cast.sort((a, b) => (b.id === 'photo' || !!b.ref) - (a.id === 'photo' || !!a.ref));
  cast.length = Math.min(cast.length, Math.max(MAX_CAST, saved.length + (hasImage ? 1 : 0)));

  const scenes = (Array.isArray(plan?.scenes) ? plan.scenes : [])
    .slice(0, MAX_SCENES)
    .filter((s) => text(s?.action) || text(s?.prompt))
    .map((s) => {
      // Models sometimes forget to list a character that the scene does mention. It would then be
      // drawn from imagination, as a second, different one.
      const words = `${text(s.still)} ${text(s.action || s.prompt)}`.toLowerCase().split(/[^\p{L}\p{N}]+/u).join(' ');
      const here = cast.filter((c) => (Array.isArray(s.cast) && s.cast.map(text).includes(c.id))
        || (c.id !== 'photo' && ` ${words} `.includes(` ${c.name.toLowerCase()} `)));
      return {
        duration: clamp(Math.round(Number(s.duration) || LIMITS.maxScene), LIMITS.minScene, LIMITS.maxScene),
        cast: here.map((c) => c.id),
        ...(['ai', 'camera'].includes(s.motion) && { motion: s.motion }),
        place: text(s.place).slice(0, 60),
        still: text(s.still).slice(0, 1000),
        prompt: [
          sentence(style.prompt),
          sentence(s.action || s.prompt),
          ...here.filter((c) => c.look).map((c) => sentence(`${c.name}: ${c.look}`)),
        ].join(' '),
        caption_ar: text(s.caption_ar),
      };
    });
  if (!scenes.length) throw new Error('Director returned no scenes');
  if (scenes.length < count * 0.7) throw new Error(`Director returned ${scenes.length} of ${count} scenes`);
  if (total) fitDurations(scenes, total);
  return {
    title_ar: text(plan.title_ar) || 'فيديو أنميشن',
    logline_ar: text(plan.logline_ar),
    cast,
    scenes,
  };
}

/** Models add badly: stretch or shrink scenes, one second at a time, until the total is right. */
function fitDurations(scenes, total) {
  let diff = total - scenes.reduce((n, s) => n + s.duration, 0);
  for (let moved = true; diff && moved;) {
    moved = false;
    for (const s of scenes) {
      const next = s.duration + Math.sign(diff);
      if (!diff || next < LIMITS.minScene || next > LIMITS.maxScene) continue;
      s.duration = next;
      diff = total - scenes.reduce((n, x) => n + x.duration, 0);
      moved = true;
    }
  }
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}
