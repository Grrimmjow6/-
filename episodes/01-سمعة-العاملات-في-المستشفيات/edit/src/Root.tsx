import React, { useEffect, useState } from "react";
import { AbsoluteFill, Audio, Composition, continueRender, delayRender, Sequence, staticFile, useVideoConfig, interpolate } from "remotion";
import { Paper } from "./kit";
import * as S from "./scenes";
import * as K from "./cutouts";

const FPS = 30;

// [id, voice seconds, gap after, scene, sfx]
const SECTIONS: [string, number, number, React.FC, S.Sfx[]][] = [
  ["00", 17.24, 0.2, S.S00, S.S00sfx],
  ["01", 14.29, 0.5, S.S01, S.S01sfx],
  ["02", 20.04, 0.5, S.S02, S.S02sfx],
  ["03", 18.83, 0.5, S.S03, S.S03sfx],
  ["03b", 22.52, 0.5, S.S03b, S.S03bsfx],
  ["04", 20.69, 0.5, S.S04, S.S04sfx],
  ["05", 19.96, 0.5, S.S05, S.S05sfx],
  ["06a", 7.24, 0.3, S.S06a, S.S06asfx],
  ["06k", 26.83, 0.5, K.S06k, K.S06ksfx],
  ["06c", 22.91, 0.5, S.S06c, S.S06csfx],
  ["07", 14.11, 0.8, S.S07, S.S07sfx],
  ["07b", 36.36, 1.4, K.S07b, K.S07bsfx],
  ["08", 19.57, 0, S.S08, S.S08sfx],
];
const HEAD = 0.3, TITLE = 2.6, TAIL = 4.0;

type Placed = { id: string; start: number; voice: number; len: number; Scene: React.FC; sfx: S.Sfx[] };
const placed: Placed[] = [];
let cur = HEAD;
let titleAt = 0;
SECTIONS.forEach(([id, voice, gap, Scene, sfx], i) => {
  const len = voice + gap + (i === SECTIONS.length - 1 ? TAIL : 0);
  placed.push({ id, start: cur, voice, len, Scene, sfx });
  cur += voice + gap;
  if (id === "00") { titleAt = cur; cur += TITLE; }
});
const TOTAL = cur + TAIL;

// quieter music under the verses and the ending
const QUIET: [number, number][] = [];
const at = (id: string) => placed.find((p) => p.id === id)!.start;
QUIET.push([at("05") + 15.8, at("05") + 19.96], [at("06c") + 18.7, at("06c") + 22.91]);

const musicVolume = (f: number) => {
  const t = f / FPS;
  let duck = 0;
  for (const p of placed) duck = Math.max(duck, interpolate(t, [p.start - 0.25, p.start, p.start + p.voice, p.start + p.voice + 0.35], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  let v = 0.26 - duck * 0.17; // 0.26 open, 0.09 under voice
  for (const [a, b] of QUIET) if (t > a - 0.3 && t < b + 0.3) v = Math.min(v, 0.04);
  if (t >= at("08")) v = Math.min(v, 0.07) + (t > at("08") + 19.6 ? 0.15 * Math.min(1, (t - at("08") - 19.6) / 1.5) : 0);
  const fadeIn = Math.min(1, t / 0.8), fadeOut = Math.min(1, (TOTAL - t) / 2.5);
  return Math.max(0, v * fadeIn * fadeOut);
};

const FONTS: [string, string, string][] = [
  ["Tajawal", "fonts/Tajawal-Medium.ttf", "500"], ["Tajawal", "fonts/Tajawal-Bold.ttf", "700"], ["Tajawal", "fonts/Tajawal-ExtraBold.ttf", "800"],
  ["Amiri", "fonts/Amiri-Regular.ttf", "400"], ["ReemKufi", "fonts/ReemKufi-VF.ttf", "400 700"], ["ArefRuqaa", "fonts/ArefRuqaa-Bold.ttf", "700"],
];

const useFonts = () => {
  const [h] = useState(() => delayRender("fonts"));
  useEffect(() => {
    Promise.all(FONTS.map(([fam, src, w]) => new FontFace(fam, `url(${staticFile(src)})`, { weight: w }).load().then((f) => document.fonts.add(f))))
      .then(() => continueRender(h)).catch((e) => { console.error(e); continueRender(h); });
  }, [h]);
};

const Episode: React.FC = () => {
  useFonts();
  const { fps } = useVideoConfig();
  const fr = (s: number) => Math.round(s * fps);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Paper />
      {placed.map((p) => (
        <Sequence key={p.id} from={fr(p.start)} durationInFrames={fr(p.len)} name={`sec ${p.id}`}>
          <p.Scene />
          <Audio src={staticFile(`voice/${p.id}.mp3`)} />
          {p.sfx.map(([t, n, v], i) => (
            <Sequence key={i} from={fr(t)} durationInFrames={fr(2)} layout="none"><Audio src={staticFile(`sfx/${n}.mp3`)} volume={(v ?? 0.45) * 0.8} /></Sequence>
          ))}
        </Sequence>
      ))}
      <Sequence from={fr(titleAt)} durationInFrames={fr(TITLE)} name="title">
        <S.Title />
        {S.TitleSfx.map(([t, n, v], i) => (
          <Sequence key={i} from={fr(t)} durationInFrames={fr(2)} layout="none"><Audio src={staticFile(`sfx/${n}.mp3`)} volume={(v ?? 0.45) * 0.8} /></Sequence>
        ))}
      </Sequence>
      <Audio src={staticFile("music/bed-long.mp3")} volume={musicVolume} />
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <Composition id="Episode" component={Episode} durationInFrames={Math.round(TOTAL * FPS)} fps={FPS} width={1920} height={1080} />
);
