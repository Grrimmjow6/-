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

  // Free models are often busy, so go down the list until one returns a usable plan.
  const deadline = Date.now() + 240_000;
  let lastError;
  for (const model of config.directorModels) {
    if (Date.now() > deadline - 30_000) break;
    for (const withImage of imageDataUrl ? [true, false] : [false]) {
      try {
        const plan = await chatJson({
          model,
          messages: [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: withImage ? userContent : brief },
          ],
        });
        return { ...normalizePlan(plan, style), model };
      } catch (err) {
        lastError = err;
        console.error(`director ${model}: ${err.message}`);
        // Retry without the picture only when this model cannot read pictures.
        if (!/image/i.test(err.message)) break;
      }
    }
  }
  throw new Error(`نماذج كتابة السيناريو مزدحمة الآن، حاول بعد دقيقة. (${lastError?.message.slice(0, 160)})`);
}

export function normalizePlan(plan, style) {
  const scenes = (Array.isArray(plan?.scenes) ? plan.scenes : [])
    .slice(0, MAX_SCENES)
    .map((s) => ({
      duration: clamp(Math.round(Number(s.duration) || LIMITS.maxScene), LIMITS.minScene, LIMITS.maxScene),
      prompt: String(s.prompt || '').trim(),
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
