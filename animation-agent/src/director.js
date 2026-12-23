import { chatJson } from './openrouter.js';
import { config, LIMITS, MAX_SCENES } from './config.js';
import { getStyle } from './styles.js';

const SYSTEM = `You are the director of an AI animation studio. The user gives an idea (often in Arabic, any dialect) and optionally a reference image. You turn it into a shot plan for a text-to-video model (${LIMITS.label}) that also generates sound.

Rules:
- Write every scene "prompt" in ENGLISH, 40-110 words, as one vivid paragraph: subject and action, setting, camera movement and framing, lighting, mood. One clear action per scene.
- Start every prompt with the given STYLE text verbatim, so all scenes share one look.
- Define the main characters once in "characters" (age, build, face, hair, clothes, colors) and repeat the SAME description inside every scene prompt where they appear, so they stay consistent.
- If a reference image is given, scene 1 starts exactly from that image: describe what is in it and how it starts to move. Keep its subjects and composition.
- If dialogue or narration fits, put spoken lines inside the prompt as: The character says in Arabic: "...". Keep lines short (about 2.5 words per second). Only add speech when the idea calls for it.
- Never use real celebrities, real brand logos, or named copyrighted characters; describe original characters instead.
- Scene durations are whole seconds between ${LIMITS.minScene} and ${LIMITS.maxScene}, never longer. Durations must add up to the requested total (±1s).
- Write exactly the requested number of scenes. Each one continues from the last frame of the one before.
- All Arabic text is in clear Modern Standard Arabic. "caption_ar" is a short Arabic summary of the scene for the user's UI.

Return ONLY a JSON object:
{"title_ar": string, "logline_ar": string, "characters": string, "scenes": [{"duration": int, "prompt": string, "caption_ar": string}]}`;

/**
 * Turn an idea into a shot plan.
 * @param {object} o
 * @param {string} o.idea
 * @param {string} o.styleId
 * @param {number} o.totalSeconds
 * @param {number} [o.sceneCount]  force a number of scenes
 * @param {string} [o.imageDataUrl] reference image the video starts from
 * @param {string} [o.aspect]
 */
export async function planVideo({ idea, styleId, totalSeconds, sceneCount, imageDataUrl, aspect }) {
  const style = getStyle(styleId);
  const total = clamp(Math.round(totalSeconds || 5), LIMITS.minScene, config.maxTotalSeconds);
  const fewest = Math.ceil(total / LIMITS.maxScene);
  const most = Math.min(MAX_SCENES, Math.floor(total / LIMITS.minScene));
  const count = clamp(sceneCount || (config.engine === 'free' ? fewest : Math.ceil(total / 8)), fewest, most);

  const brief = [
    `IDEA: ${idea || '(no text: animate the reference image in a natural, delightful way)'}`,
    `STYLE: ${style.prompt}`,
    `TOTAL DURATION: ${total} seconds`,
    `ASPECT RATIO: ${aspect || config.defaultAspect} (compose shots for it)`,
    `NUMBER OF SCENES: exactly ${count}`,
    imageDataUrl ? 'A reference image is attached: scene 1 starts from it.' : 'No reference image.',
  ].join('\n');

  const userContent = [{ type: 'text', text: brief }];
  if (imageDataUrl) userContent.push({ type: 'image_url', image_url: { url: imageDataUrl } });

  // For models without eyes: guessing what the picture shows would contradict it.
  const blindBrief = `${brief}\nYou cannot see the image. Never invent or describe the looks of its subjects: call them "the character from the first frame" in every scene, and leave "characters" empty. Describe only the action, camera, light and new elements.`;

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
      return { ...normalizePlan(plan, style), model };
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

export function normalizePlan(plan, style) {
  const scenes = (Array.isArray(plan?.scenes) ? plan.scenes : [])
    .slice(0, MAX_SCENES)
    .map((s) => ({
      duration: clamp(Math.round(Number(s.duration) || LIMITS.maxScene), LIMITS.minScene, LIMITS.maxScene),
      prompt: String(s.prompt || '').trim().replace(/^STYLE:\s*/i, ''),
      caption_ar: String(s.caption_ar || '').trim(),
    }))
    .filter((s) => s.prompt);
  if (!scenes.length) throw new Error('Director returned no scenes');
  // Make sure the style text leads every prompt even if the model forgot it.
  for (const s of scenes) {
    if (!s.prompt.toLowerCase().startsWith(style.prompt.slice(0, 25).toLowerCase())) s.prompt = `${style.prompt}. ${s.prompt}`;
  }
  return {
    title_ar: String(plan.title_ar || 'فيديو أنميشن'),
    logline_ar: String(plan.logline_ar || ''),
    characters: String(plan.characters || ''),
    scenes,
  };
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}
