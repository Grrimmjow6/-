// Shared scene helpers.
import React from "react";
import { AbsoluteFill, Img, interpolate, Loop, OffthreadVideo, Sequence, staticFile, useVideoConfig } from "remotion";
import { C, F, Beat, Card, Center, Line, Mark, Photo, Stamp, Chip, Count, useIn, useT, ramp, Reply } from "./kit";

export type Sfx = [number, "whoosh" | "pop" | "marker" | "stamp" | "boom" | "counter" | "slide" | "page" | "riser" | "slice" | "tok" | "sting" | "tok", number?];

export const G = { has: "#3C8D2F", qat: "#1F5FA8", lime: "#8DC63F" };

export const H: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties }> = ({ children, size = 96, color = C.ink, style }) => (
  <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: size, color, lineHeight: 1.3, direction: "rtl", ...style }}>{children}</div>
);

export const Pop: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties; from?: number }> = ({ at, children, style, from = 0.6 }) => {
  const p = useIn(at, 12, 180);
  const t = useT();
  if (t < at - 0.05) return null;
  return <div style={{ opacity: Math.min(1, p * 1.5), transform: `scale(${from + (1 - from) * p})`, ...style }}>{children}</div>;
};

/** Seal used through the episode: ok = documented, claim = no source, open = unsettled. */
export type SealKind = "ok" | "claim" | "open";
export const SEAL: Record<SealKind, [string, string]> = { ok: ["✓ موثّق", C.teal], claim: ["⚠ ادعاء بلا مصدر", C.red], open: ["؟ ما حسمته المصادر", C.gold] };
export const Seal: React.FC<{ at: number; k: SealKind; x: number; y: number; size?: number; rot?: number }> = ({ at, k, x, y, size = 64, rot = -7 }) => (
  <Stamp at={at} text={SEAL[k][0]} x={x} y={y} size={size} color={SEAL[k][1]} rot={rot} />
);

/** Source caption under a document. */
export const Src: React.FC<{ children: React.ReactNode; dir?: "rtl" | "ltr" }> = ({ children, dir = "rtl" }) => (
  <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 26, color: C.mute, marginTop: 10, direction: dir, textAlign: "center" }}>{children}</div>
);

/** A document image with highlighter boxes (percent of the image) that sweep in at given times. */
export const Doc: React.FC<{ src: string; boxes?: [number, number, number, number, number, string?][] }> = ({ src, boxes = [] }) => {
  const t = useT();
  return (
    <div style={{ position: "relative", width: "100%", lineHeight: 0 }}>
      <Img src={staticFile(src)} style={{ width: "100%", display: "block", borderRadius: 10 }} />
      {boxes.map(([x, y, w, h, at, col], i) => {
        const p = ramp(t, at, at + 0.4);
        return <div key={i} style={{ position: "absolute", left: `${x}%`, top: `${y}%`, width: `${w * p}%`, height: `${h}%`, background: col ?? "rgba(255,214,0,.45)", mixBlendMode: "multiply", borderRadius: 4 }} />;
      })}
    </div>
  );
};

/** Team banner across the top. */
export const Team: React.FC<{ at: number; name: string; color: string; emoji: string }> = ({ at, name, color, emoji }) => {
  const p = useIn(at, 14, 150);
  return (
    <div style={{ position: "absolute", top: 40, left: "50%", transform: `translate(-50%, ${(1 - p) * -160}px)`, background: color, color: C.white, fontFamily: F.kufi, fontWeight: 700, fontSize: 52, padding: "10px 46px", borderRadius: 18, direction: "rtl", boxShadow: "0 18px 40px rgba(0,0,0,.2)", whiteSpace: "nowrap" }}>
      {name} {emoji}
    </div>
  );
};

/** Parchment card for classical Arabic quotes. */
export const Parchment: React.FC<{ at: number; title: string; sub: string; children: React.ReactNode; w?: number; x?: number; y?: number }> = ({ at, title, sub, children, w = 1300, x = 310, y = 190 }) => (
  <Card at={at} x={x} y={y} w={w} rot={-0.8} pad={60} bg="#F7EEDB" style={{ border: `3px solid ${C.gold}` }}>
    <div style={{ direction: "rtl", textAlign: "center" }}>
      <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 46, color: C.ink }}>{title}</div>
      <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 26, color: C.gold, marginBottom: 26 }}>{sub}</div>
      <div style={{ fontFamily: F.quran, fontSize: 64, color: C.ink, lineHeight: 1.75 }}>{children}</div>
    </div>
  </Card>
);

/** Photo sticker that drops in. */
export const PhotoCard: React.FC<{ at: number; src: string; x: number; y: number; w: number; h: number; rot?: number; from?: "up" | "down" | "left" | "right" | "pop" }> = ({ at, src, x, y, w, h, rot = 2, from = "up" }) => (
  <Card at={at} x={x} y={y} w={w} h={h} rot={rot} pad={12} from={from}><Photo src={src} at={at} /></Card>
);

/** Phone-shaped post card (illustrative, blurred). */
export const Post: React.FC<{ at: number; x: number; rot: number; src: string; text: string }> = ({ at, x, rot, src, text }) => (
  <Card at={at} x={x} y={250} w={380} h={640} rot={rot} pad={10} bg={C.ink} from="up">
    <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 20, overflow: "hidden" }}>
      <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover", filter: "blur(3px) brightness(.75)" }} />
      <div style={{ position: "absolute", top: 120, left: 16, right: 16, fontFamily: F.ui, fontWeight: 800, fontSize: 36, color: C.white, direction: "rtl", textAlign: "center", textShadow: "0 2px 8px rgba(0,0,0,.7)" }}>{text}</div>
      <div style={{ position: "absolute", bottom: 24, right: 20, width: 140, height: 22, borderRadius: 11, background: "rgba(255,255,255,.7)", filter: "blur(5px)" }} />
      <div style={{ position: "absolute", right: 14, bottom: 120, display: "flex", flexDirection: "column", gap: 22, fontSize: 40 }}><span>♥</span><span>💬</span><span>↗</span></div>
    </div>
  </Card>
);

export const Tag: React.FC<{ at: number; text: string; x: number; y: number; bg?: string; size?: number; rot?: number }> = ({ at, text, x, y, bg = C.ink, size = 44, rot = -3 }) => {
  const p = useIn(at, 11, 200);
  const t = useT();
  if (t < at - 0.05) return null;
  return <div style={{ position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) rotate(${rot}deg) scale(${0.5 + 0.5 * p})`, opacity: Math.min(1, p * 1.6), background: bg, color: C.white, fontFamily: F.ui, fontWeight: 800, fontSize: size, padding: "8px 26px", borderRadius: 14, whiteSpace: "nowrap", direction: "rtl", boxShadow: "0 12px 26px rgba(0,0,0,.2)" }}>{text}</div>;
};

/** Source credit for real footage. */
export const Credit: React.FC<{ children: React.ReactNode; light?: boolean }> = ({ children, light }) => (
  <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 22, color: light ? "rgba(255,255,255,.85)" : C.mute, marginTop: 8, direction: "rtl", textAlign: "center", whiteSpace: "nowrap" }}>{children}</div>
);

/** Real clip in a card; starts playing at `at`, loops if the beat is longer than the clip. */
export const Vid: React.FC<{ at: number; src: string; len: number; x: number; y: number; w: number; ih: number; rot?: number; credit: string; from?: "up" | "down" | "left" | "right" | "pop" }> = ({ at, src, len, x, y, w, ih, rot = 0, credit, from = "up" }) => {
  const { fps } = useVideoConfig();
  return (
    <Card at={at} x={x} y={y} w={w} rot={rot} pad={10} from={from}>
      <div style={{ width: "100%", height: ih, borderRadius: 12, overflow: "hidden", background: "#000" }}>
        <Sequence from={Math.round(at * fps)} layout="none"><Loop durationInFrames={Math.floor(len * fps)} layout="none">
          <OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </Loop></Sequence>
      </div>
      <Credit>{credit}</Credit>
    </Card>
  );
};

/** Vertical clip full-frame: blurred copy behind, sharp copy centred. */
export const VFull: React.FC<{ at: number; src: string; len: number; credit: string }> = ({ at, src, len, credit }) => {
  const { fps } = useVideoConfig();
  const t = useT();
  const z = 1 + (t - at) * 0.012;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Sequence from={Math.round(at * fps)} layout="none"><Loop durationInFrames={Math.floor(len * fps)} layout="none">
        <AbsoluteFill style={{ transform: "scale(1.25)", filter: "blur(38px) brightness(.5) saturate(1.2)" }}><OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} /></AbsoluteFill>
        <div style={{ position: "absolute", left: "50%", top: 0, width: 608, height: 1080, transform: `translateX(-50%) scale(${z})`, boxShadow: "0 0 80px rgba(0,0,0,.6)" }}>
          <OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      </Loop></Sequence>
      <div style={{ position: "absolute", left: 40, top: 36 }}><Credit light>{credit}</Credit></div>
    </AbsoluteFill>
  );
};

