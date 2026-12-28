// Building blocks for the "editorial collage" look: paper, cards, highlighter, stamps.
import React from "react";
import {
  AbsoluteFill, Easing, Img, interpolate, Loop, OffthreadVideo, spring, staticFile,
  useCurrentFrame, useVideoConfig,
} from "remotion";

export const C = {
  paper: "#F2ECE1", paper2: "#E8DFD0", ink: "#17171A", mute: "#6B655C",
  red: "#D7263D", teal: "#0E7C7B", gold: "#B8892B", white: "#FFFDF8", night: "#101418",
};
export const F = {
  ui: "Tajawal", kufi: "ReemKufi", quran: "Amiri", ruqaa: "ArefRuqaa",
};

/** Section-local time in seconds. */
export const useT = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
};

/** 0→1 spring starting at `at` seconds (section-local). */
export const useIn = (at: number, damping = 14, stiffness = 140) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - Math.round(at * fps), fps, config: { damping, stiffness, mass: 0.9 } });
};

/** 0→1 linear ramp between two times. */
export const ramp = (t: number, a: number, b: number) =>
  interpolate(t, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });

/** Shows children between from and to (section seconds), with a quick exit. */
export const Beat: React.FC<{ from: number; to: number; exit?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ from, to, exit = 0.35, children, style }) => {
  const t = useT();
  if (t < from || t > to + exit) return null;
  const out = ramp(t, to, to + exit);
  return (
    <AbsoluteFill style={{ opacity: 1 - out, transform: `scale(${1 - out * 0.04})`, ...style }}>
      {children}
    </AbsoluteFill>
  );
};

/** Card that drops onto the paper with a little rotation. */
export const Card: React.FC<{
  at: number; x: number; y: number; w: number; h?: number; rot?: number; from?: "up" | "down" | "left" | "right" | "pop";
  pad?: number; bg?: string; children: React.ReactNode; style?: React.CSSProperties; tape?: boolean;
}> = ({ at, x, y, w, h, rot = 0, from = "up", pad = 14, bg = C.white, children, style, tape }) => {
  const p = useIn(at);
  const t = useT();
  if (t < at - 0.05) return null;
  const d = 140 * (1 - p);
  const off = { up: [0, d], down: [0, -d], left: [-d * 2, 0], right: [d * 2, 0], pop: [0, 0] }[from];
  const sc = from === "pop" ? 0.6 + 0.4 * p : 0.92 + 0.08 * p;
  const drift = Math.sin((t - at) * 0.6) * 0.4; // tiny life after landing
  return (
    <div style={{
      position: "absolute", left: x, top: y, width: w, height: h, padding: pad, background: bg,
      borderRadius: 26, boxShadow: "0 30px 60px rgba(40,30,20,.22), 0 6px 14px rgba(40,30,20,.12)",
      transform: `translate(${off[0]}px,${off[1]}px) rotate(${rot * p + drift}deg) scale(${sc})`,
      opacity: Math.min(1, p * 1.6), boxSizing: "border-box", ...style,
    }}>
      {tape ? <div style={{ position: "absolute", top: -18, left: "50%", width: 130, height: 36, marginLeft: -65, background: "rgba(215,200,160,.75)", transform: "rotate(-3deg)", boxShadow: "0 2px 4px rgba(0,0,0,.08)" }} /> : null}
      {children}
    </div>
  );
};

/** Slow push-in on a still or a clip so nothing on screen is ever static. */
export const KenBurns: React.FC<{ at: number; dur?: number; zoom?: number; origin?: string; children: React.ReactNode }> = ({ at, dur = 8, zoom = 0.12, origin = "50% 50%", children }) => {
  const t = useT();
  const k = 1 + zoom * ramp(t, at, at + dur);
  return <div style={{ width: "100%", height: "100%", overflow: "hidden", borderRadius: 16 }}><div style={{ width: "100%", height: "100%", transform: `scale(${k})`, transformOrigin: origin }}>{children}</div></div>;
};

export const Photo: React.FC<{ src: string; at: number; fit?: "cover" | "contain"; origin?: string; zoom?: number; bg?: string }> = ({ src, at, fit = "cover", origin, zoom, bg = "#fff" }) => (
  <KenBurns at={at} origin={origin} zoom={zoom}>
    <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: fit, background: bg, display: "block" }} />
  </KenBurns>
);

/** A muted clip, looped if the beat outlasts it. `at` is when the clip starts playing. */
export const Clip: React.FC<{ src: string; at: number; len: number; zoom?: number; filter?: string }> = ({ src, at, len, zoom = 0.06, filter }) => {
  const { fps } = useVideoConfig();
  const t = useT();
  if (t < at) return null;
  const frames = Math.floor(len * fps);
  return (
    <KenBurns at={at} zoom={zoom} dur={10}>
      <AbsoluteFill style={{ filter }}>
        <Loop durationInFrames={frames} layout="none">
          <OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </Loop>
      </AbsoluteFill>
    </KenBurns>
  );
};

/** Words that rise in one after another. */
export const Line: React.FC<{ text: string; at: number; size?: number; color?: string; font?: string; weight?: number; gap?: number; style?: React.CSSProperties; stagger?: number }> = ({ text, at, size = 92, color = C.ink, font = F.ui, weight = 800, style, stagger = 0.07 }) => {
  const words = text.split(" ");
  return (
    <div style={{ fontFamily: font, fontWeight: weight, fontSize: size, color, lineHeight: 1.35, direction: "rtl", ...style }}>
      {words.map((w, i) => <Word key={i} at={at + i * stagger}>{w}</Word>)}
    </div>
  );
};

const Word: React.FC<{ at: number; children: React.ReactNode }> = ({ at, children }) => {
  const p = useIn(at, 16, 180);
  return <span style={{ display: "inline-block", opacity: p, transform: `translateY(${(1 - p) * 40}px)`, marginLeft: "0.25em", whiteSpace: "pre" }}>{children}</span>;
};

/** Highlighter stroke that sweeps right→left behind the text at `at`. */
export const Mark: React.FC<{ at: number; color?: string; textColor?: string; children: React.ReactNode; dur?: number }> = ({ at, color = C.red, textColor = C.white, children, dur = 0.35 }) => {
  const t = useT();
  const p = ramp(t, at, at + dur);
  return (
    <span style={{ position: "relative", display: "inline-block", padding: "0 .18em", color: p > 0.5 ? textColor : undefined, transition: "none" }}>
      <span style={{ position: "absolute", top: "8%", bottom: "4%", right: 0, width: `${p * 100}%`, background: color, borderRadius: 8, transform: "skewX(-6deg) rotate(-1deg)", zIndex: 0 }} />
      <span style={{ position: "relative", zIndex: 1 }}>{children}</span>
    </span>
  );
};

/** Rubber stamp that slams down. */
export const Stamp: React.FC<{ at: number; text: string; x: number; y: number; size?: number; color?: string; rot?: number }> = ({ at, text, x, y, size = 120, color = C.red, rot = -8 }) => {
  const t = useT();
  const p = useIn(at, 9, 260);
  if (t < at) return null;
  const sc = 2.2 - 1.2 * p;
  return (
    <div style={{
      position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) rotate(${rot}deg) scale(${sc})`, opacity: Math.min(1, p * 2),
      border: `${size / 14}px solid ${color}`, color, borderRadius: 18, padding: `${size * 0.05}px ${size * 0.3}px`,
      fontFamily: F.kufi, fontWeight: 700, fontSize: size, lineHeight: 1.2, whiteSpace: "nowrap", direction: "rtl",
      mixBlendMode: "multiply", textShadow: "0 0 1px rgba(0,0,0,.1)",
    }}>{text}</div>
  );
};

/** Section label in the corner. */
export const Chip: React.FC<{ n: string; label: string; still?: boolean }> = ({ n, label, still }) => {
  const sp = useIn(0.1);
  const p = still ? 1 : sp;
  return (
    <div style={{ position: "absolute", top: 54, right: 64, display: "flex", gap: 14, alignItems: "center", direction: "rtl", opacity: p, transform: `translateX(${(1 - p) * 40}px)` }}>
      <div style={{ background: C.ink, color: C.paper, fontFamily: F.kufi, fontSize: 30, fontWeight: 700, padding: "4px 16px", borderRadius: 10 }}>{n}</div>
      <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 30, color: C.ink, letterSpacing: 0 }}>{label}</div>
    </div>
  );
};

/** Counter that rolls up to `to`. */
export const Count: React.FC<{ at: number; to: number; dur?: number; style?: React.CSSProperties; suffix?: string }> = ({ at, to, dur = 1.1, style, suffix = "" }) => {
  const t = useT();
  const v = Math.round(to * ramp(t, at, at + dur));
  return <span style={{ fontVariantNumeric: "tabular-nums", ...style }}>{v.toLocaleString("en-US")}{suffix}</span>;
};

/** Paper background with moving grain and a soft vignette. */
export const Paper: React.FC<{ dark?: boolean }> = ({ dark }) => {
  const f = useCurrentFrame();
  const seed = Math.floor(f / 2) % 50;
  return (
    <AbsoluteFill style={{ background: dark ? C.night : `radial-gradient(ellipse at 50% 40%, ${C.paper} 0%, ${C.paper2} 100%)` }}>
      <svg width="100%" height="100%" style={{ position: "absolute", opacity: dark ? 0.16 : 0.22, mixBlendMode: dark ? "screen" : "multiply" }}>
        <filter id={`g${seed}`}><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} /><feColorMatrix type="saturate" values="0" /></filter>
        <rect width="100%" height="100%" filter={`url(#g${seed})`} />
      </svg>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,.22) 100%)" }} />
    </AbsoluteFill>
  );
};

export const Center: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center", direction: "rtl", ...style }}>{children}</AbsoluteFill>
);

/** A post card in the style of an X/Twitter post; handle and avatar blurred. */
export const Tweet: React.FC<{ at: number; x: number; y: number; w?: number; rot?: number; name: string; handle: string; date: string; text: string; likes: number; comments: number; views: number; countAt?: number; verified?: boolean }> = (p) => (
  <Card at={p.at} x={p.x} y={p.y} w={p.w ?? 820} rot={p.rot ?? -1.5} pad={34}>
    <div style={{ direction: "rtl", fontFamily: F.ui, color: C.ink }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <div style={{ width: 74, height: 74, borderRadius: 37, background: "linear-gradient(135deg,#8aa,#456)", filter: "blur(6px)" }} />
        <div>
          <div style={{ fontWeight: 800, fontSize: 32 }}>{p.name}</div>
          <div style={{ fontWeight: 500, fontSize: 26, color: C.mute, filter: "blur(7px)" }}>@{p.handle}</div>
        </div>
        <div style={{ marginRight: "auto", fontSize: 40, fontWeight: 800 }}>𝕏</div>
      </div>
      <div style={{ fontSize: 38, fontWeight: 700, lineHeight: 1.5, margin: "24px 0 18px", whiteSpace: "pre-wrap" }}>{p.text}</div>
      <div style={{ fontSize: 24, color: C.mute, marginBottom: 14 }}>{p.date}</div>
      <div style={{ display: "flex", gap: 44, fontSize: 28, fontWeight: 700, color: C.mute, borderTop: "2px solid #eee", paddingTop: 16, direction: "rtl" }}>
        <span>💬 <Count at={p.countAt ?? p.at + 0.3} to={p.comments} /></span>
        <span>♥ <Count at={p.countAt ?? p.at + 0.3} to={p.likes} /></span>
        <span style={{ color: C.red }}>👁 <Count at={p.countAt ?? p.at + 0.3} to={p.views} dur={1.4} /></span>
      </div>
    </div>
  </Card>
);

/** A reply bubble that pops in. */
export const Reply: React.FC<{ at: number; x: number; y: number; name: string; text: string; w?: number; rot?: number; accent?: string; likes?: string }> = ({ at, x, y, name, text, likes, w = 560, rot = 0, accent = C.ink }) => (
  <Card at={at} x={x} y={y} w={w} rot={rot} from="pop" pad={22} style={{ borderRadius: 22 }}>
    <div style={{ direction: "rtl", fontFamily: F.ui, display: "flex", gap: 14, alignItems: "flex-start" }}>
      <div style={{ width: 48, height: 48, borderRadius: 24, flex: "none", background: "linear-gradient(135deg,#bba,#776)", filter: "blur(4px)" }} />
      <div>
        <div style={{ fontWeight: 800, fontSize: 24, color: C.mute, filter: "blur(5px)" }}>{name}</div>
        <div style={{ fontWeight: 700, fontSize: 48, color: accent, lineHeight: 1.4 }}>{text}</div>
        {likes ? <div style={{ fontWeight: 700, fontSize: 32, color: C.mute }}>♥ {likes}</div> : null}
      </div>
    </div>
  </Card>
);

/** Quran verse card. */
export const Verse: React.FC<{ at: number; text: string; ref_: string }> = ({ at, text, ref_ }) => {
  const p = useIn(at, 20, 90);
  return (
    <Center>
      <div style={{ opacity: p, transform: `scale(${0.94 + 0.06 * p})`, background: "rgba(255,253,248,.92)", border: `3px solid ${C.gold}`, outline: `1px solid ${C.gold}`, outlineOffset: 10, borderRadius: 30, padding: "70px 110px", maxWidth: 1500, boxShadow: "0 30px 80px rgba(0,0,0,.18)" }}>
        <div style={{ fontFamily: F.quran, fontSize: 92, color: C.ink, lineHeight: 1.7, direction: "rtl" }}>{text}</div>
        <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 32, color: C.gold, marginTop: 20 }}>{ref_}</div>
      </div>
    </Center>
  );
};

/** Check/cross item for lists. */
export const Item: React.FC<{ at: number; text: string; icon?: string; color?: string; size?: number }> = ({ at, text, icon = "✕", color = C.red, size = 54 }) => {
  const p = useIn(at, 13, 170);
  const t = useT();
  if (t < at - 0.05) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 26, direction: "rtl", opacity: p, transform: `translateX(${(1 - p) * -80}px)`, margin: "18px 0" }}>
      <div style={{ width: size * 1.35, height: size * 1.35, borderRadius: 16, background: color, color: C.white, fontSize: size * 0.8, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flex: "none", transform: `scale(${0.4 + 0.6 * p}) rotate(${(1 - p) * -40}deg)` }}>{icon}</div>
      <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: size, color: C.ink }}>{text}</div>
    </div>
  );
};
