import React, { useEffect, useState } from "react";
import { AbsoluteFill, Audio, Composition, Freeze, Img, continueRender, delayRender, Sequence, staticFile, useVideoConfig, useCurrentFrame, interpolate } from "remotion";
import { C, F, Paper } from "./kit";
import * as V from "./men_v";
import WORDS from "./words.json";
import * as S from "./men";
import { Sfx } from "./ui";

const FPS = 30;

// [id, voice seconds, gap after, scene, sfx]
const SECTIONS: [string, number, number, React.FC, Sfx[]][] = [
  ["00", 9.76, 0.35, S.S00, S.S00sfx],
  ["01", 22.96, 0.5, S.S01, S.S01sfx],
  ["02", 44.56, 0.6, S.S02, S.S02sfx],
  ["03", 28, 0.6, S.S03, S.S03sfx],
  ["04", 45.76, 0.6, S.S04, S.S04sfx],
  ["05", 20.72, 0.8, S.S05, S.S05sfx],
  ["06", 18.72, 0.6, S.S06, S.S06sfx],
  ["07", 15.68, 0, S.S07, S.S07sfx],
];
const HEAD = 0.3, TITLE = 2.6, TAIL = 5.0;

type Placed = { id: string; start: number; voice: number; len: number; Scene: React.FC; sfx: Sfx[] };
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
  const end = placed[placed.length - 1].start + 15.8;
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

const Sfxs: React.FC<{ list: Sfx[] }> = ({ list }) => {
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
      {/* pickup line: starts just before section 04 so it fits ahead of the next sentence */}
      <Sequence from={fr(SECTION_STARTS["04"] - 0.3)}><Audio src={staticFile("voice/04q.mp3")} /></Sequence>
      <Audio src={staticFile("music2/bed.mp3")} volume={FULL.music} />
    </AbsoluteFill>
  );
};

export const SECTION_STARTS = Object.fromEntries(FULL.placed.map((p) => [p.id, p.start]));
/* ───────── vertical parts (YouTube Shorts) ───────── */
const VSCENES: Record<string, React.FC> = { "00": V.V00, "01": V.V01, "02": V.V02, "03": V.V03, "04": V.V04, "05": V.V05, "06": V.V06, "07": V.V07 };
const SEC = Object.fromEntries(SECTIONS.map(([id, voice, gap, , sfx]) => [id, { voice, gap, sfx }]));
const AR = ["١", "٢", "٣", "٤", "٥"];
const PARTS: [string[], string, string][] = [
  [["00", "01"], "يتبع… الجزء ٢", "«بس لبسها…»"],
  [["02"], "يتبع… الجزء ٣", "وش يقول النظام؟"],
  [["03"], "يتبع… الجزء ٤", "ليش واقفين يتفرجون؟"],
  [["04"], "يتبع… الجزء ٥", "وش تسوي لو كنت هناك؟"],
  [["05", "06", "07"], "جَدَل", "نطرح القضية… ونزنها"],
];
const VEND = 2.4, VCOVER = 1.0;
const vplans = PARTS.map(([ids]) => {
  let cur = ids[0] === "04" ? 0.3 : 0;
  const placed = ids.map((id) => { const { voice, gap, sfx } = SEC[id]; const len = voice + Math.max(gap, 0.4); const o = { id, start: cur, voice, len, sfx }; cur += len; return o; });
  const endAt = cur;
  const music = (f: number) => {
    const t = f / FPS;
    let duck = 0;
    for (const p of placed) duck = Math.max(duck, interpolate(t, [p.start - 0.25, p.start, p.start + p.voice, p.start + p.voice + 0.35], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
    return Math.max(0, (0.26 - duck * 0.17) * Math.min(1, t / 0.5) * Math.min(1, Math.max(0, (endAt + VEND - t) / 1.2)));
  };
  return { placed, endAt, total: endAt + VEND + VCOVER, music };
});
const PartV: React.FC<{ n: number }> = ({ n }) => {
  useFonts();
  const { fps } = useVideoConfig();
  const fr = (s: number) => Math.round(s * fps);
  const t = useCurrentFrame() / fps;
  const { placed, endAt, music } = vplans[n];
  const [, e1, e2] = PARTS[n];
  const First = VSCENES[placed[0].id];
  const endP = interpolate(t, [endAt, endAt + 0.25], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Paper />
      {placed[0].start ? <Sequence durationInFrames={fr(placed[0].start)}><Freeze frame={0}><First /></Freeze></Sequence> : null}
      {placed.map((s) => {
        const Scene = VSCENES[s.id];
        return (
          <Sequence key={s.id} from={fr(s.start)} durationInFrames={fr(s.len)} name={`sec ${s.id}`}>
            <Handheld><Scene /></Handheld>
            <V.Captions words={(WORDS as unknown as Record<string, [string, number][]>)[s.id]} voice={s.voice} hide={V.HIDE[s.id] ?? []} />
            <Audio src={staticFile(`voice/${s.id}.mp3`)} />
            <Sfxs list={s.sfx.filter(([at]) => at < s.len)} />
          </Sequence>
        );
      })}
      {placed[0].id === "04" ? <Audio src={staticFile("voice/04q.mp3")} /> : null}
      {t < endAt ? (
        <div style={{ position: "absolute", top: 60, left: 60, right: 60, display: "flex", alignItems: "center", gap: 20, direction: "rtl" }}>
          <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 34, color: C.ink, background: "rgba(255,253,248,.92)", padding: "4px 18px", borderRadius: 12, whiteSpace: "nowrap" }}>جَدَل · وين الرجال؟ · {AR[n]} من ٥</div>
          <div style={{ flex: 1, height: 10, borderRadius: 5, background: "rgba(140,140,145,.4)" }}><div style={{ width: `${Math.min(1, t / endAt) * 100}%`, height: "100%", borderRadius: 5, background: C.red }} /></div>
        </div>
      ) : null}
      {endP > 0 ? (
        <AbsoluteFill style={{ background: C.ink, opacity: endP, alignItems: "center", justifyContent: "center", direction: "rtl", textAlign: "center", padding: 60 }}>
          <div style={{ fontFamily: n === 4 ? F.kufi : F.ui, fontWeight: 700, fontSize: n === 4 ? 220 : 76, color: C.gold }}>{e1}</div>
          <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: n === 4 ? 80 : 130, color: C.paper, lineHeight: 1.3, marginTop: 20 }}>{e2}</div>
        </AbsoluteFill>
      ) : null}
      <Sequence from={fr(endAt)} durationInFrames={fr(2)} layout="none"><Sfxs list={[[0.05, "whoosh", 0.5]]} /></Sequence>
      <Sequence from={fr(endAt + VEND)} name="cover"><Img src={staticFile(`img/vcover${n + 1}.png`)} style={{ width: "100%", height: "100%" }} /></Sequence>
      <Audio src={staticFile("music2/bed.mp3")} volume={music} />
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Episode" component={Episode} durationInFrames={Math.round(FULL.total * FPS)} fps={FPS} width={1920} height={1080} />
    {vplans.map((p, i) => <Composition key={i} id={`V${i + 1}`} component={PartV} defaultProps={{ n: i }} durationInFrames={Math.round(p.total * FPS)} fps={FPS} width={1080} height={1920} />)}
  </>
);
