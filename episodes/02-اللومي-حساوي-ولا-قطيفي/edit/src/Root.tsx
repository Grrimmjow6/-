import React, { useEffect, useState } from "react";
import { AbsoluteFill, Audio, Img, Composition, continueRender, delayRender, Sequence, staticFile, useVideoConfig, useCurrentFrame, interpolate } from "remotion";
import { Paper } from "./kit";
import * as S from "./lime";
import * as V from "./lime_v";
import { StyleTest, STYLE_LEN } from "./styletest";
import WORDS from "./words.json";
import { C, F } from "./kit";

const FPS = 30;

// [id, voice seconds, gap after, scene, sfx]
const SECTIONS: [string, number, number, React.FC, S.Sfx[]][] = [
  ["00", 20.19, 0.3, S.S00, S.S00sfx],
  ["01", 71.31, 0.6, S.S01, S.S01sfx],
  ["02", 51.64, 0.6, S.S02, S.S02sfx],
  ["03", 44.67, 0.6, S.S03, S.S03sfx],
  ["04", 29.57, 0.6, S.S04, S.S04sfx],
  ["05", 47.65, 0, S.S05, S.S05sfx],
];
const HEAD = 0.3, TITLE = 2.6, TAIL = 4.0;

type Placed = { id: string; start: number; voice: number; len: number; Scene: React.FC; sfx: S.Sfx[] };
type Plan = { placed: Placed[]; titleAt: number; total: number; music: (f: number) => number };

const plan = (): Plan => {
  const placed: Placed[] = [];
  let cur = HEAD, titleAt = -1;
  SECTIONS.forEach(([id, voice, gap, Scene, sfx], i) => {
    const last = i === SECTIONS.length - 1;
    placed.push({ id, start: cur, voice, len: voice + (last ? TAIL : gap), Scene, sfx });
    cur += voice + (last ? 0 : gap);
    if (id === "00") { titleAt = cur; cur += TITLE; }
  });
  const total = cur + TAIL;
  const end = placed[placed.length - 1].start + 43.3;
  const music = (f: number) => {
    const t = f / FPS;
    let duck = 0;
    for (const p of placed) duck = Math.max(duck, interpolate(t, [p.start - 0.25, p.start, p.start + p.voice, p.start + p.voice + 0.35], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
    let v = 0.26 - duck * 0.17;
    if (t > end) v = Math.max(v, 0.16);
    const fadeIn = Math.min(1, t / 0.8), fadeOut = Math.min(1, (total - t) / 2.5);
    return Math.max(0, v * fadeIn * fadeOut);
  };
  return { placed, titleAt, total, music };
};
const FULL = plan();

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

const Sfxs: React.FC<{ list: S.Sfx[] }> = ({ list }) => {
  const { fps } = useVideoConfig();
  return <>{list.map(([t, n, v], i) => (
    <Sequence key={i} from={Math.round(t * fps)} durationInFrames={Math.round(2 * fps)} layout="none"><Audio src={staticFile(`sfx2/${n}.mp3`)} volume={(v ?? 0.45) * 0.8 * (0.9 + 0.2 * ((i * 7919) % 13) / 13)} /></Sequence>
  ))}</>;
};

/** Slow, slightly irregular drift so the frame never feels locked-off. */
const Handheld: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const t = f / FPS;
  const x = Math.sin(t * 0.37) * 4 + Math.sin(t * 0.91 + 1.3) * 2;
  const y = Math.cos(t * 0.29) * 3 + Math.sin(t * 0.77 + 0.4) * 1.5;
  const r = Math.sin(t * 0.21) * 0.12;
  return <AbsoluteFill style={{ transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(1.012)` }}>{children}</AbsoluteFill>;
};

const Episode: React.FC = () => {
  useFonts();
  const { fps } = useVideoConfig();
  const fr = (s: number) => Math.round(s * fps);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Paper />
      {FULL.placed.map((s) => (
        <Sequence key={s.id} from={fr(s.start)} durationInFrames={fr(s.len)} name={`sec ${s.id}`}>
          <Handheld><s.Scene /></Handheld>
          <Audio src={staticFile(`voice/${s.id}.mp3`)} />
          <Sfxs list={s.sfx} />
        </Sequence>
      ))}
      <Sequence from={fr(FULL.titleAt)} durationInFrames={fr(TITLE)} name="title"><S.Title /><Sfxs list={S.TitleSfx} /></Sequence>
      <Audio src={staticFile("music2/bed.mp3")} volume={FULL.music} />
    </AbsoluteFill>
  );
};

/* ───────── vertical parts ───────── */
const VSCENES: Record<string, React.FC> = { "00": V.V00, "01": V.V01, "02": V.V02, "03": V.V03, "04": V.V04, "05": V.V05 };
const VOICE = Object.fromEntries(SECTIONS.map(([id, v, , , sfx]) => [id, { v, sfx }]));
const END = 3.0, COVER = 1.2;
const PARTS: Record<string, { ids: string[]; intro: number; label: string; end: [string, string, string]; cover: string }> = {
  Part1: { ids: ["00", "01", "02"], intro: 0, label: "الجزء ١", end: ["يتبع…", "الجزء الثاني", "تابع جَدَل عشان ما يفوتك"], cover: "img/cover1.png" },
  Part2: { ids: ["03", "04", "05"], intro: 2.4, label: "الجزء ٢", end: ["الحلقة كاملة", "على القناة", "جَدَل · نطرح القضية… ونزنها"], cover: "img/cover2.png" },
};
const vplan = (id: string) => {
  const P = PARTS[id];
  let cur = 0.2 + P.intro;
  const placed = P.ids.map((k, i) => {
    const { v, sfx } = VOICE[k];
    const len = k === "05" ? 47.65 + 0.3 : v + 0.5;
    const o = { id: k, start: cur, voice: v, len, sfx };
    cur += len;
    return o;
  });
  const endAt = cur;
  const total = endAt + END + COVER;
  const music = (f: number) => {
    const t = f / FPS;
    let duck = 0;
    for (const p of placed) duck = Math.max(duck, interpolate(t, [p.start - 0.25, p.start, p.start + p.voice, p.start + p.voice + 0.35], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
    let v = 0.26 - duck * 0.17;
    const fadeIn = Math.min(1, t / 0.6), fadeOut = Math.min(1, Math.max(0, (endAt + END - t) / 1.5));
    return Math.max(0, v * fadeIn * fadeOut);
  };
  return { P, placed, endAt, total, music };
};
const VPLANS = Object.fromEntries(Object.keys(PARTS).map((k) => [k, vplan(k)]));

const PartV: React.FC<{ pid: string }> = ({ pid }) => {
  useFonts();
  const { fps } = useVideoConfig();
  const fr = (s: number) => Math.round(s * fps);
  const t = useCurrentFrame() / fps;
  const { P, placed, endAt, music } = VPLANS[pid];
  const endP = interpolate(t, [endAt, endAt + 0.4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const prog = Math.min(1, t / endAt);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Paper />
      {P.intro ? (
        <Sequence durationInFrames={fr(P.intro + 0.2)} name="intro">
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", direction: "rtl", textAlign: "center" }}>
            <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 64, color: C.mute }}>اللومي… حساوي ولا قطيفي؟</div>
            <div style={{ marginTop: 30, background: C.ink, color: C.paper, fontFamily: F.kufi, fontWeight: 700, fontSize: 140, padding: "0 60px", borderRadius: 26 }}>{P.label}</div>
          </AbsoluteFill>
          <Sfxs list={[[0.1, "sting", 1.0]]} />
        </Sequence>
      ) : null}
      {placed.map((s) => {
        const Scene = VSCENES[s.id];
        return (
          <Sequence key={s.id} from={fr(s.start)} durationInFrames={fr(s.len)} name={`sec ${s.id}`}>
            <Handheld><Scene /></Handheld>
            <V.Captions words={(WORDS as unknown as Record<string, [string, number][]>)[s.id]} voice={s.voice} hide={V.HIDE[s.id] ?? []} />
            <Audio src={staticFile(`voice/${s.id}.mp3`)} />
            <Sfxs list={s.sfx} />
          </Sequence>
        );
      })}
      {t < endAt ? (
        <div style={{ position: "absolute", top: 60, left: 60, right: 60, display: "flex", alignItems: "center", gap: 20, direction: "rtl" }}>
          <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 32, color: C.ink, background: "rgba(255,253,248,.88)", padding: "4px 18px", borderRadius: 12, whiteSpace: "nowrap" }}>جَدَل · اللومي · {P.label}</div>
          <div style={{ flex: 1, height: 10, borderRadius: 5, background: "rgba(23,23,26,.14)" }}>
            <div style={{ width: `${prog * 100}%`, height: "100%", borderRadius: 5, background: S.G.has, marginLeft: "auto" }} />
          </div>
        </div>
      ) : null}
      {endP > 0 ? (
        <AbsoluteFill style={{ background: C.ink, opacity: endP, alignItems: "center", justifyContent: "center", direction: "rtl", textAlign: "center" }}>
          <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 60, color: C.gold }}>{P.end[0]}</div>
          <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 130, color: C.paper, lineHeight: 1.3 }}>{P.end[1]}</div>
          <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 52, color: C.paper, marginTop: 40 }}>{P.end[2]}</div>
        </AbsoluteFill>
      ) : null}
      <Sequence from={fr(endAt + END)} name="cover"><Img src={staticFile(P.cover)} style={{ width: "100%", height: "100%" }} /></Sequence>
      <Sequence from={fr(endAt)} durationInFrames={fr(1.5)} layout="none"><Sfxs list={[[0.05, "whoosh", 0.5]]} /></Sequence>
      <Audio src={staticFile("music2/bed.mp3")} volume={music} />
    </AbsoluteFill>
  );
};
const StyleTestC: React.FC = () => { useFonts(); return <StyleTest />; };
const Part1: React.FC = () => <PartV pid="Part1" />;
const Part2: React.FC = () => <PartV pid="Part2" />;

export const SECTION_STARTS = Object.fromEntries(FULL.placed.map((p) => [p.id, p.start]));
export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Episode" component={Episode} durationInFrames={Math.round(FULL.total * FPS)} fps={FPS} width={1920} height={1080} />
    <Composition id="StyleTest" component={StyleTestC} durationInFrames={Math.round(STYLE_LEN * FPS)} fps={FPS} width={1080} height={1920} />
    <Composition id="Part1" component={Part1} durationInFrames={Math.round(VPLANS.Part1.total * FPS)} fps={FPS} width={1080} height={1920} />
    <Composition id="Part2" component={Part2} durationInFrames={Math.round(VPLANS.Part2.total * FPS)} fps={FPS} width={1080} height={1920} />
  </>
);
