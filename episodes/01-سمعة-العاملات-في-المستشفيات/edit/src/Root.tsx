import React, { useEffect, useState } from "react";
import { AbsoluteFill, Audio, Composition, continueRender, delayRender, Sequence, staticFile, useCurrentFrame, useVideoConfig, interpolate } from "remotion";
import { C, F, Paper } from "./kit";
import * as X from "./extras";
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
type Plan = { placed: Placed[]; titleAt: number; total: number; music: (f: number) => number };

const plan = (ids: string[], withTitle: boolean, tail: number): Plan => {
  const secs = SECTIONS.filter(([id]) => ids.includes(id));
  const placed: Placed[] = [];
  let cur = HEAD;
  let titleAt = -1;
  secs.forEach(([id, voice, gap, Scene, sfx], i) => {
    const last = i === secs.length - 1;
    const len = voice + (last ? tail : gap);
    placed.push({ id, start: cur, voice, len, Scene, sfx: [...sfx, ...(X.ExtraSfx[id] ?? [])] });
    cur += voice + (last ? 0 : gap);
    if (id === "00" && withTitle) { titleAt = cur; cur += TITLE; }
  });
  const total = cur + tail;
  const at = (id: string) => placed.find((p) => p.id === id)?.start;
  // quieter music under the verses and the ending
  const QUIET: [number, number][] = [];
  if (at("05") !== undefined) QUIET.push([at("05")! + 15.8, at("05")! + 19.96]);
  if (at("06c") !== undefined) QUIET.push([at("06c")! + 18.7, at("06c")! + 22.91]);
  const end = at("08");
  const music = (f: number) => {
    const t = f / FPS;
    let duck = 0;
    for (const p of placed) duck = Math.max(duck, interpolate(t, [p.start - 0.25, p.start, p.start + p.voice, p.start + p.voice + 0.35], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
    let v = 0.26 - duck * 0.17; // 0.26 open, 0.09 under voice
    for (const [a, b] of QUIET) if (t > a - 0.3 && t < b + 0.3) v = Math.min(v, 0.04);
    if (end !== undefined && t >= end) v = Math.min(v, 0.07) + (t > end + 19.6 ? 0.15 * Math.min(1, (t - end - 19.6) / 1.5) : 0);
    const fadeIn = Math.min(1, t / 0.8), fadeOut = Math.min(1, (total - t) / 2.5);
    return Math.max(0, v * fadeIn * fadeOut);
  };
  return { placed, titleAt, total, music };
};

const FULL = plan(SECTIONS.map(([id]) => id), true, TAIL);
const SHORT_IDS = ["00", "03b", "06k"];
const SHORT = plan(SHORT_IDS, false, 3.2);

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
    <Sequence key={i} from={Math.round(t * fps)} durationInFrames={Math.round(2 * fps)} layout="none"><Audio src={staticFile(`sfx/${n}.mp3`)} volume={(v ?? 0.45) * 0.8} /></Sequence>
  ))}</>;
};

const Timeline: React.FC<{ p: Plan; audio?: boolean }> = ({ p, audio = true }) => {
  const { fps } = useVideoConfig();
  const fr = (s: number) => Math.round(s * fps);
  return (
    <>
      <Paper />
      {p.placed.map((s) => {
        const Ex = X.Extra[s.id];
        return (
          <Sequence key={s.id} from={fr(s.start)} durationInFrames={fr(s.len)} name={`sec ${s.id}`}>
            <s.Scene />
            {Ex ? <Ex /> : null}
            {audio ? <><Audio src={staticFile(`voice/${s.id}.mp3`)} /><Sfxs list={s.sfx} /></> : null}
          </Sequence>
        );
      })}
      {p.titleAt >= 0 ? (
        <Sequence from={fr(p.titleAt)} durationInFrames={fr(TITLE)} name="title">
          <S.Title />
          {audio ? <Sfxs list={S.TitleSfx} /> : null}
        </Sequence>
      ) : null}
      {audio ? <Audio src={staticFile("music/bed-long.mp3")} volume={p.music} /> : null}
    </>
  );
};

const Episode: React.FC = () => {
  useFonts();
  return <AbsoluteFill style={{ background: "#000" }}><Timeline p={FULL} /></AbsoluteFill>;
};

/** Vertical cut for Shorts: the 16:9 frame sits in the middle of a 9:16 page with a hook on top. */
const Short: React.FC = () => {
  useFonts();
  const { fps } = useVideoConfig();
  const f = useCurrentFrame();
  const t = f / fps;
  const k = 1080 / 1920; // the whole 16:9 frame, nothing cropped
  const W = 1920 * k, Hh = 1080 * k;
  const pin = interpolate(t, [0.1, 0.6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const endAt = SHORT.total - 3.0;
  const endP = interpolate(t, [endAt, endAt + 0.5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const prog = Math.min(1, t / SHORT.total);
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <Paper />
      <div style={{ position: "absolute", top: 230, left: 60, right: 60, textAlign: "center", direction: "rtl", opacity: pin, transform: `translateY(${(1 - pin) * -40}px)` }}>
        <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 44, color: C.mute }}>سمعة الممرضات</div>
        <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 92, color: C.ink, lineHeight: 1.3 }}>سكراب شغل…<br /><span style={{ color: C.red }}>ولا موضة؟</span></div>
      </div>
      <div style={{ position: "absolute", top: 660, left: 0, width: 1080, height: Hh, overflow: "hidden", borderTop: `6px solid ${C.ink}`, borderBottom: `6px solid ${C.ink}` }}>
        <div style={{ width: 1920, height: 1080, transform: `translateX(${(1080 - W) / 2}px) scale(${k})`, transformOrigin: "0 0", position: "relative" }}>
          <Timeline p={SHORT} />
        </div>
      </div>
      <div style={{ position: "absolute", top: 1340, left: 90, right: 90, height: 12, borderRadius: 6, background: "rgba(23,23,26,.12)" }}>
        <div style={{ width: `${prog * 100}%`, height: "100%", borderRadius: 6, background: C.red, marginLeft: "auto" }} />
      </div>
      <div style={{ position: "absolute", top: 1410, left: 60, right: 60, textAlign: "center", direction: "rtl", fontFamily: F.ui, fontWeight: 800, fontSize: 54, color: C.ink, opacity: 1 - endP }}>
        الحلقة كاملة على القناة 👆
      </div>
      {endP > 0 ? (
        <AbsoluteFill style={{ background: C.ink, opacity: endP, alignItems: "center", justifyContent: "center", direction: "rtl", textAlign: "center" }}>
          <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 52, color: C.gold }}>الحلقة كاملة</div>
          <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 120, color: C.paper, lineHeight: 1.3 }}>سمعة الممرضات</div>
          <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 56, color: C.paper, marginTop: 30 }}>على القناة 👆</div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Episode" component={Episode} durationInFrames={Math.round(FULL.total * FPS)} fps={FPS} width={1920} height={1080} />
    <Composition id="Short" component={Short} durationInFrames={Math.round(SHORT.total * FPS)} fps={FPS} width={1080} height={1920} />
  </>
);
