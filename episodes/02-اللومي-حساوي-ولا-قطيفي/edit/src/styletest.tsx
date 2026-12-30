// 20-second look test: full-bleed real footage cut on the words, with the evidence (paper, highlighter, stamp) as the interruption.
import React from "react";
import { AbsoluteFill, Audio, Freeze, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, F, Paper, Stamp, useIn, useT, ramp } from "./kit";
import WORDS from "./words.json";

const FPS = 30;
const fr = (s: number) => Math.round(s * FPS);
const GRADE = "saturate(.78) contrast(1.12) brightness(.94) sepia(.12)";

const Grain: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: 0.2, mixBlendMode: "overlay" }}>
      <svg width="100%" height="100%"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves={2} seed={Math.floor(f / 2) % 9} /><feColorMatrix type="saturate" values="0" /></filter><rect width="100%" height="100%" filter="url(#g)" /></svg>
    </AbsoluteFill>
  );
};
type ShotP = { src: string; from: number; z?: number; dz?: number; o?: string; filter?: string };
const Shot: React.FC<ShotP> = ({ src, from, z = 1.05, dz = 0.05, o = "50% 50%", filter = GRADE }) => {
  const t = useT();
  const punch = interpolate(t, [0, 0.14], [0.05, 0], { extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ transform: `scale(${z + t * dz + punch})`, transformOrigin: o, filter }}><OffthreadVideo src={staticFile(src)} startFrom={fr(from)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} /></AbsoluteFill>;
};
const Cut: React.FC<{ a: number; b: number; children: React.ReactNode }> = ({ a, b, children }) => <Sequence from={fr(a)} durationInFrames={fr(b) - fr(a)}>{children}</Sequence>;

/** Name strip: red marker tape, slightly crooked. */
const Tape: React.FC<{ at?: number; text: string; bg?: string; y?: number; size?: number; rot?: number }> = ({ at = 0, text, bg = C.red, y = 860, size = 150, rot = -3 }) => {
  const p = ramp(useT(), at, at + 0.16);
  return <div style={{ position: "absolute", top: y, left: 0, right: 0, display: "flex", justifyContent: "center" }}><div style={{ background: bg, color: C.white, fontFamily: F.kufi, fontWeight: 700, fontSize: size, lineHeight: 1.35, padding: "0 60px", transform: `rotate(${rot}deg)`, clipPath: `polygon(${100 - p * 100}% 4%, 100% 0, 99% 97%, ${100 - p * 100 + 1}% 100%)`, direction: "rtl", whiteSpace: "nowrap" }}>{text}</div></div>;
};
/** A photo print lying on our paper. */
const Print: React.FC<{ children: React.ReactNode; w: number; h: number; x: number; y: number; rot: number; from?: number }> = ({ children, w, h, x, y, rot, from = 0 }) => {
  const p = useIn(from, 16, 170);
  return <div style={{ position: "absolute", left: x, top: y, width: w, height: h, background: "#FFFDF8", padding: 18, transform: `rotate(${rot * p}deg) scale(${1.25 - 0.25 * p})`, boxShadow: "0 40px 90px rgba(0,0,0,.35)" }}><div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>{children}</div></div>;
};
const Page: React.FC<{ src: string; ar: number; rot: number; w?: number; hl: [number, number, number, number] }> = ({ src, ar, rot, w = 1700, hl }) => {
  const t = useT();
  const p = useIn(0, 18, 190);
  const s = ramp(t, 0.12, 0.42);
  const [r, top, hw, hh] = hl; // percent of the page: right, top, width, height
  const cx = w * (1 - (r + hw / 2) / 100), cy = w * ar * (top + hh / 2) / 100;
  const cxClamped = Math.min(Math.max(cx, 560), w - 560);
  return (
    <AbsoluteFill style={{ background: C.paper2, overflow: "hidden" }}><div style={{ position: "absolute", left: 540 - cxClamped, top: 820 - cy, width: w, height: w * ar, transformOrigin: `${cxClamped}px ${cy}px`, transform: `translateY(${(1 - p) * 320}px) rotate(${rot}deg) scale(${1 + t * 0.07})`, boxShadow: "0 40px 90px rgba(0,0,0,.35)" }}>
      <Img src={staticFile(src)} style={{ width: "100%", height: "100%", filter: "sepia(.35) contrast(1.05) brightness(.97)" }} />
      <div style={{ position: "absolute", right: `${r}%`, top: `${top}%`, width: `${hw * s}%`, height: `${hh}%`, background: "rgba(217,38,61,.4)", mixBlendMode: "multiply" }} />
    </div><AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(16,20,24,.8) 0%, rgba(16,20,24,0) 14%, rgba(16,20,24,0) 62%, rgba(16,20,24,.93) 75%)" }} /></AbsoluteFill>
  );
};

/** Small white subtitle, one short phrase at a time. */
const SUBS: [number, number, string][] = [
  [0, 1.7, "هاللومية الصغيرة…"], [1.7, 3.36, "اسألها من وين أنتِ؟"], [5.1, 6.5, "الحساوية يقولون"], [7.32, 8.9, "والقطافة يقولون"],
  [9.66, 10.55, "بس هالمرة…"], [10.58, 12.1, "ما راح نحكم بالعاطفة"], [13.38, 14.8, "كل معلومة بتسمعونها"], [14.86, 16, "بنقول لكم مصدرها"], [16.08, 17.2, "واللي ماله مصدر…"], [17.26, 18.9, "بنقولها بالفم المليان"],
];
const Subs: React.FC = () => {
  const t = useT();
  const s = SUBS.find(([a, b]) => t >= a && t < b);
  const dark = t >= 10.55 && t < 12.14;
  return s ? <div style={{ position: "absolute", top: 1440, left: 60, right: 60, textAlign: "center", direction: "rtl", fontFamily: F.ui, fontWeight: 700, fontSize: 64, color: dark ? C.ink : "#fff", textShadow: dark ? "none" : "0 2px 14px rgba(0,0,0,.85)" }}>{s[2]}</div> : null;
};

const SFX: [number, string, number][] = [[0.82, "tok", 0.3], [1.72, "slice", 0.6], [3.36, "boom", 0.75], [5.1, "whoosh", 0.35], [6.58, "marker", 0.6], [7.32, "whoosh", 0.35], [8.94, "marker", 0.6], [10.55, "slide", 0.7], [12.14, "page", 0.9], [12.72, "boom", 0.5], [13.38, "page", 0.7], [14.08, "page", 0.7], [14.86, "page", 0.7], [15.5, "stamp", 0.9], [18.94, "stamp", 1.0], [20.4, "sting", 0.9]];

const Bug: React.FC = () => {
  const t = useT();
  const dark = (t >= 10.55 && t < 12.14) || t >= 18.3;
  if (t >= 20.4 || (t >= 3.36 && t < 5.1)) return null;
  return <><Img src={staticFile(dark ? "img/logo-ink.png" : "img/logo-paper.png")} style={{ position: "absolute", top: 70, right: 60, height: 90, filter: dark ? "none" : "drop-shadow(0 2px 8px rgba(0,0,0,.6))" }} />
    <div style={{ position: "absolute", top: 88, left: 60, fontFamily: F.ui, fontWeight: 800, fontSize: 34, direction: "rtl", color: dark ? C.ink : "#fff", border: `3px solid ${dark ? C.ink : "rgba(255,255,255,.8)"}`, padding: "2px 18px" }}>ملف: اللومي</div></>;
};

export const STYLE_LEN = 22.2;
export const StyleTest: React.FC = () => {
  const t = useT();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Cut a={0} b={0.82}><Shot src="tt/c_qatfarm.mp4" from={2} z={1.5} o="50% 62%" /></Cut>
      <Cut a={0.82} b={1.72}><Shot src="tt/c_pile.mp4" from={6.5} z={1.7} o="55% 60%" /></Cut>
      <Cut a={1.72} b={2.58}><Shot src="tt/c_qattea.mp4" from={0.6} z={1.75} o="40% 48%" /></Cut>
      <Cut a={2.58} b={3.36}><Shot src="tt/c_seed.mp4" from={9.5} z={1.65} o="50% 12%" /></Cut>
      <Cut a={3.36} b={5.1}><AbsoluteFill style={{ background: C.red }} /><War /></Cut>
      <Cut a={5.1} b={5.9}><Shot src="tt/c_ahsafarm.mp4" from={8.2} dz={0.12} /></Cut>
      <Cut a={5.9} b={6.58}><Shot src="tt/c_fest1.mp4" from={0.3} z={1.2} /></Cut>
      <Cut a={6.58} b={7.32}><Shot src="tt/c_hasfest.mp4" from={3.6} z={1.35} o="50% 30%" /><Tape text="حساوي" bg={C.teal} /></Cut>
      <Cut a={7.32} b={8.2}><Shot src="tt/c_pile.mp4" from={0.6} z={1.15} o="50% 40%" /></Cut>
      <Cut a={8.2} b={8.94}><Shot src="tt/c_qatfarm.mp4" from={0.4} z={1.35} o="40% 60%" /></Cut>
      <Cut a={8.94} b={9.66}><Shot src="tt/c_qatawjan.mp4" from={4.2} z={1.55} o="55% 62%" /><Tape text="قطيفي" /></Cut>
      <Cut a={9.66} b={10.55}><Shot src="tt/c_qatfarm.mp4" from={8.2} z={1.3} o="50% 70%" /></Cut>
      <Cut a={10.55} b={12.14}><Paper />
        <Print w={640} h={820} x={60} y={330} rot={-7}><Freeze frame={0}><Shot src="tt/c_hasfest.mp4" from={3.6} z={1.35} o="50% 30%" filter="grayscale(1) contrast(1.15)" /></Freeze></Print>
        <Print w={640} h={820} x={390} y={560} rot={5} from={0.25}><Freeze frame={0}><Shot src="tt/c_qatawjan.mp4" from={4.2} z={1.55} o="55% 62%" filter="grayscale(1) contrast(1.15) brightness(1.3)" /></Freeze></Print>
        <Cross /></Cut>
      <Cut a={12.14} b={13.38}><AbsoluteFill style={{ filter: "brightness(.42) sepia(.3)" }}><Img src={staticFile("img/library.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1.05 + (t - 12.14) * 0.09})` }} /></AbsoluteFill><Tape text="بنفتح الكتب" size={160} rot={-4} /></Cut>
      <Cut a={13.38} b={14.08}><Page src="img/tuhfa_104.jpg" ar={1042 / 714} rot={-2.5} hl={[75, 14.4, 13, 3.2]} /></Cut>
      <Cut a={14.08} b={14.86}><Page src="img/vidal_156.jpg" ar={1580 / 844} rot={2} hl={[8, 22.1, 31, 2.5]} /></Cut>
      <Cut a={14.86} b={16.08}><Page src="img/lorimer_1622.jpg" ar={1740 / 1170} rot={-1.5} w={1900} hl={[10.8, 77.6, 13.5, 2.4]} /><Stamp at={0.64} text="✓ موثّق" x={540} y={1080} size={150} color={C.teal} /></Cut>
      <Cut a={16.08} b={17.26}><Shot src="tt/seedlings.mp4" from={20} z={1.65} o="50% 18%" filter="grayscale(1) contrast(1.15) brightness(.85)" /></Cut>
      <Cut a={17.26} b={18.3}><Shot src="tt/seedlings.mp4" from={46} z={1.65} o="50% 18%" filter="grayscale(1) contrast(1.15) brightness(.85)" /></Cut>
      <Cut a={18.3} b={20.4}><NoSource /></Cut>
      <Cut a={20.4} b={STYLE_LEN}><AbsoluteFill style={{ background: C.ink, alignItems: "center", justifyContent: "center" }}><Img src={staticFile("img/logo-paper.png")} style={{ width: 560 }} /><div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 54, color: C.gold, marginTop: 50, direction: "rtl" }}>نطرح القضية… ونزنها</div></AbsoluteFill></Cut>
      <Grain />
      <Subs /><Bug />
      <Audio src={staticFile("voice/00.mp3")} />
      <Audio src={staticFile("music2/bed.mp3")} volume={(f) => (f / FPS < 20.4 ? 0.11 : Math.max(0, 0.2 - (f / FPS - 20.4) * 0.1))} />
      {SFX.map(([at, n, v], i) => <Sequence key={i} from={fr(at)} durationInFrames={60} layout="none"><Audio src={staticFile(`sfx2/${n}.mp3`)} volume={v} /></Sequence>)}
    </AbsoluteFill>
  );
};
const War: React.FC = () => {
  const t = useT(); const p = useIn(0, 12, 220);
  const shake = Math.sin(t * 95) * 14 * Math.max(0, 0.6 - t);
  return <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translateX(${shake}px)` }}>
    <div style={{ width: 760, height: 620, padding: 16, background: "#FFFDF8", transform: `scale(${0.7 + 0.3 * p}) rotate(-3deg)`, boxShadow: "0 40px 80px rgba(0,0,0,.35)" }}><Img src={staticFile("img/half.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", filter: "grayscale(1) contrast(1.25)" }} /></div>
    <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 230, color: "#fff", direction: "rtl", textAlign: "center", lineHeight: 1.2, marginTop: 30, transform: `scale(${t > 1.0 ? 1.06 : 0.9 + 0.1 * p})` }}>وبتشب حرب!</div></AbsoluteFill>;
};
const Cross: React.FC = () => { const p = ramp(useT(), 0.75, 1.0); return <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}><path d="M120 1300 C 400 1080, 700 760, 980 420" stroke={C.red} strokeWidth={34} strokeLinecap="round" fill="none" strokeDasharray={1300} strokeDashoffset={1300 * (1 - p)} opacity={0.9} /></svg>; };
const NoSource: React.FC = () => <AbsoluteFill><Paper /><Print w={860} h={1000} x={110} y={330} rot={-3}><Freeze frame={0}><Shot src="tt/seedlings.mp4" from={46} z={1.65} o="50% 18%" filter="grayscale(1) contrast(1.15)" /></Freeze></Print><Sequence from={fr(0.64)}><Slam /></Sequence></AbsoluteFill>;
const Slam: React.FC = () => { const p = useIn(0, 10, 260); return <div style={{ position: "absolute", top: 780, left: 0, right: 0, display: "flex", justifyContent: "center" }}><div style={{ background: C.red, border: "10px solid #FFFDF8", outline: `6px solid ${C.red}`, color: "#fff", fontFamily: F.kufi, fontWeight: 700, fontSize: 190, lineHeight: 1.3, padding: "0 60px", direction: "rtl", whiteSpace: "nowrap", opacity: Math.min(1, p * 3), transform: `rotate(-8deg) scale(${1.9 - 0.9 * p})` }}>ماله مصدر</div></div>; };
void WORDS; void useVideoConfig;
