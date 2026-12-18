import React, { useEffect, useState } from "react";
import { AbsoluteFill, Audio, Composition, continueRender, delayRender, Sequence, staticFile, useCurrentFrame, useVideoConfig, interpolate } from "remotion";
import { C, F, Paper } from "./kit";
import * as X from "./extras";
import * as V from "./short";
import * as V2 from "./short2";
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
const VSCENE: Record<string, [React.FC, S.Sfx[]]> = {
  "00": [V.V00, V.V00sfx], "03b": [V.V03b, V.V03bsfx], "06k": [V.V06k, V.V06ksfx],
  "01": [V2.V01, [...S.S01sfx, ...X.ExtraSfx["01"]]], "02": [V2.V02, [...S.S02sfx, ...X.ExtraSfx["02"]]], "03": [V2.V03, [...S.S03sfx, ...X.ExtraSfx["03"]]],
  "04": [V2.V04, [...S.S04sfx, ...X.ExtraSfx["04"]]], "05": [V2.V05, [...S.S05sfx, ...X.ExtraSfx["05"]]], "06a": [V2.V06a, [...S.S06asfx, ...X.ExtraSfx["06a"]]],
  "06c": [V2.V06c, [...S.S06csfx, ...X.ExtraSfx["06c"]]], "07": [V2.V07, [...S.S07sfx, ...X.ExtraSfx["07"]]], "07b": [V2.V07b, K.S07bsfx], "08": [S.S08, S.S08sfx],
};
const vplan = (ids: string[]): Plan => {
  const base = plan(ids, false, 3.2);
  return { ...base, placed: base.placed.map((p) => ({ ...p, Scene: VSCENE[p.id][0], sfx: VSCENE[p.id][1] })) };
};
// [composition id, sections]
// [composition id, sections, part label, end card]
const SHORTS: [string, string[], string, [string, string, string]][] = [
  ["Part1", ["00", "01", "02", "03", "03b", "04"], "الجزء ١", ["يتبع…", "الجزء الثاني", "على القناة 👆"]],
  ["Part2", ["05", "06a", "06k", "06c", "07", "07b", "08"], "الجزء ٢", ["الحلقة كاملة", "سمعة الممرضات", "على القناة 👆"]],
];
const SHORT_PLANS: Record<string, Plan> = Object.fromEntries(SHORTS.map(([id, ids]) => [id, vplan(ids)]));
const SHORT_META = Object.fromEntries(SHORTS.map(([id, , part, end]) => [id, { part, end }]));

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

const Timeline: React.FC<{ p: Plan; audio?: boolean; extras?: boolean; captions?: boolean }> = ({ p, audio = true, extras = true, captions = false }) => {
  const { fps } = useVideoConfig();
  const fr = (s: number) => Math.round(s * fps);
  return (
    <>
      <Paper />
      {p.placed.map((s) => {
        const Ex = extras ? X.Extra[s.id] : undefined;
        return (
          <Sequence key={s.id} from={fr(s.start)} durationInFrames={fr(s.len)} name={`sec ${s.id}`}>
            <s.Scene />
            {Ex ? <Ex /> : null}
            {captions ? <V.Captions id={s.id} voice={s.voice} /> : null}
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

/** Native 9:16 Short: the sections re-laid out for a phone screen, with captions. */
const Short: React.FC<{ sid: string }> = ({ sid }) => {
  useFonts();
  const SHORT = SHORT_PLANS[sid];
  const { part, end } = SHORT_META[sid];
  const { fps } = useVideoConfig();
  const t = useCurrentFrame() / fps;
  const endAt = SHORT.total - 3.0;
  const endP = interpolate(t, [endAt, endAt + 0.5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const prog = Math.min(1, t / endAt);
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <Timeline p={SHORT} extras={false} captions />
      <div style={{ position: "absolute", top: 70, left: 60, right: 60, display: "flex", alignItems: "center", gap: 20, direction: "rtl" }}>
        <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 34, color: C.ink, background: "rgba(255,253,248,.85)", padding: "4px 18px", borderRadius: 12, whiteSpace: "nowrap" }}>سمعة الممرضات · {part}</div>
        <div style={{ flex: 1, height: 10, borderRadius: 5, background: "rgba(23,23,26,.14)" }}>
          <div style={{ width: `${prog * 100}%`, height: "100%", borderRadius: 5, background: C.red, marginLeft: "auto" }} />
        </div>
      </div>
      {endP > 0 ? (
        <AbsoluteFill style={{ background: C.ink, opacity: endP, alignItems: "center", justifyContent: "center", direction: "rtl", textAlign: "center" }}>
          <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 60, color: C.gold }}>{end[0]}</div>
          <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 130, color: C.paper, lineHeight: 1.3, maxWidth: 800 }}>{end[1]}</div>
          <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 64, color: C.paper, marginTop: 40 }}>{end[2]}</div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Episode" component={Episode} durationInFrames={Math.round(FULL.total * FPS)} fps={FPS} width={1920} height={1080} />
    {SHORTS.map(([id]) => (
      <Composition key={id} id={id} component={Short} defaultProps={{ sid: id }} durationInFrames={Math.round(SHORT_PLANS[id].total * FPS)} fps={FPS} width={1080} height={1920} />
    ))}
  </>
);
