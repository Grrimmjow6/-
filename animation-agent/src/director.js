import { chat } from './openrouter.js';
import { config, VIDEO_LIMITS } from './config.js';
import { getStyle } from './styles.js';

const SYSTEM = `You are the director of an AI animation studio. The user gives an idea (often in Arabic, Iraqi or other dialect) and optionally a reference image. You turn it into a shot plan for a text-to-video model (Alibaba HappyWan).

Rules:
- Write every scene "prompt" in ENGLISH, 40-110 words, as one vivid paragraph: subject and action, setting, camera movement and framing, lighting, mood. One clear action per scene.
- Start every prompt with the given STYLE text verbatim, so all scenes share one look.
- Define the main characters once in "characters" (age, build, face, hair, clothes, colors) and repeat the SAME description inside every scene prompt where they appear, so they stay consistent.
- If a reference image is given, scene 1 starts exactly from that image: describe what is in it and how it starts to move. Keep its subjects and composition.
- If dialogue or narration fits, put spoken lines inside the prompt as: The character says in Arabic: "...". Keep lines short (about 2.5 words per second). Only add speech when the idea calls for it.
- Never use real celebrities, real brand logos, or named copyrighted characters; describe original characters instead.
- Scene durations are whole seconds between ${VIDEO_LIMITS.minScene} and 15. Durations must add up to the requested total (±1s).
- Respect the requested number of scenes when given; otherwise choose: ≤10s total -> 1 scene, longer -> about one scene per 5-8 seconds.
- "caption_ar" is a short Arabic summary of the scene for the user's UI.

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
  const total = clamp(Math.round(totalSeconds || 8), VIDEO_LIMITS.minScene, config.maxTotalSeconds);

  const brief = [
    `IDEA: ${idea || '(no text: animate the reference image in a natural, delightful way)'}`,
    `STYLE: ${style.prompt}`,
    `TOTAL DURATION: ${total} seconds`,
    `ASPECT RATIO: ${aspect || config.defaultAspect} (compose shots for it)`,
    sceneCount ? `NUMBER OF SCENES: exactly ${sceneCount}` : 'NUMBER OF SCENES: you decide',
    imageDataUrl ? 'A reference image is attached: scene 1 starts from it.' : 'No reference image.',
  ].join('\n');

  const userContent = [{ type: 'text', text: brief }];
  if (imageDataUrl) userContent.push({ type: 'image_url', image_url: { url: imageDataUrl } });

  const plan = await chat({
    model: config.directorModel,
    json: true,
    temperature: 0.8,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: userContent },
    ],
  });

  return normalizePlan(plan, { total, style });
}

export function normalizePlan(plan, { total, style }) {
  let scenes = Array.isArray(plan.scenes) ? plan.scenes : [];
  if (!scenes.length) throw new Error('Director returned no scenes');
  scenes = scenes.map((s) => ({
    duration: clamp(Math.round(Number(s.duration) || 5), VIDEO_LIMITS.minScene, 15),
    prompt: String(s.prompt || '').trim(),
    caption_ar: String(s.caption_ar || '').trim(),
  }));
  // Make sure the style text leads every prompt even if the model forgot it.
  for (const s of scenes) {
    if (style && !s.prompt.toLowerCase().startsWith(style.prompt.slice(0, 25).toLowerCase())) {
      s.prompt = `${style.prompt}. ${s.prompt}`;
    }
  }
  // A single scene simply takes the full requested length (HappyWan does up to 45s).
  if (scenes.length === 1 && total) scenes[0].duration = clamp(total, VIDEO_LIMITS.minScene, VIDEO_LIMITS.maxScene);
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
