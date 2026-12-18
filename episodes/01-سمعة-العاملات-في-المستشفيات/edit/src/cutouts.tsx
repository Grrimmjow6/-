// Sticker-style cutouts (white outline + shadow) that pop in on the spoken word,
// used by the "baggy scrub" objection (06k) and the tribute (07b).
import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { Beat, C, Card, Center, Chip, Clip, F, Mark, ramp, Stamp, useIn, useT } from "./kit";
import type { Sfx } from "./scenes";

const STICKER = "drop-shadow(5px 0 0 #fff) drop-shadow(-5px 0 0 #fff) drop-shadow(0 5px 0 #fff) drop-shadow(0 -5px 0 #fff) drop-shadow(0 16px 18px rgba(40,30,20,.3))";

const H: React.FC<{ children: React.ReactNode; size?: number; style?: React.CSSProperties }> = ({ children, size = 96, style }) => (
  <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: size, color: C.ink, lineHeight: 1.35, direction: "rtl", ...style }}>{children}</div>
);

/** A cutout that pops in with overshoot, wobbles gently, and can be crossed out. */
export const Sticker: React.FC<{ at: number; x: number; y: number; size?: number; rot?: number; cross?: number; out?: number; children: React.ReactNode; label?: string }> = ({ at, x, y, size = 200, rot = 0, cross, out, children, label }) => {
  const t = useT();
  const p = useIn(at, 9, 200);
  const o = out ? ramp(t, out, out + 0.3) : 0;
  if (t < at) return null;
  const wob = Math.sin((t - at) * 2.2 + x) * 2.5;
  const c = cross ? ramp(t, cross, cross + 0.25) : 0;
  return (
    <div style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, transform: `scale(${p * (1 - o)}) rotate(${rot + wob}deg)`, opacity: 1 - o }}>
      <div style={{ width: "100%", height: "100%", filter: STICKER, display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.78, lineHeight: 1 }}>{children}</div>
      {label ? <div style={{ position: "absolute", left: "50%", top: "96%", transform: "translateX(-50%) rotate(-3deg)", background: C.ink, color: C.white, fontFamily: F.ui, fontWeight: 800, fontSize: Math.max(28, size * 0.16), padding: "2px 18px", borderRadius: 10, whiteSpace: "nowrap", direction: "rtl" }}>{label}</div> : null}
      {c > 0 ? (
        <svg viewBox="0 0 100 100" style={{ position: "absolute", inset: -size * 0.08, width: size * 1.16, height: size * 1.16 }}>
          <line x1="10" y1="10" x2={10 + 80 * Math.min(1, c * 2)} y2={10 + 80 * Math.min(1, c * 2)} stroke={C.red} strokeWidth="9" strokeLinecap="round" />
          {c > 0.5 ? <line x1="90" y1="10" x2={90 - 80 * (c - 0.5) * 2} y2={10 + 80 * (c - 0.5) * 2} stroke={C.red} strokeWidth="9" strokeLinecap="round" /> : null}
        </svg>
      ) : null}
    </div>
  );
};

/* ── scrub silhouette that morphs from fitted to loose ── */
const FIT = [[175, 40], [225, 62], [255, 150], [226, 162], [204, 262], [226, 322], [206, 452], [190, 560], [192, 588], [160, 588], [165, 452], [150, 342]];
const LOOSE = [[175, 40], [236, 62], [272, 156], [238, 168], [242, 272], [248, 332], [248, 452], [248, 570], [248, 588], [166, 588], [162, 452], [150, 352]];
const shape = (k: number) => {
  const half = FIT.map(([x, y], i) => [x + (LOOSE[i][0] - x) * k, y + (LOOSE[i][1] - y) * k]);
  const pts = [...half, ...half.slice().reverse().map(([x, y]) => [300 - x, y])];
  return "M" + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" L") + " Z";
};
export const Scrub: React.FC<{ at: number; looseAt: number; x: number; y: number; h?: number; color?: string }> = ({ at, looseAt, x, y, h = 640, color = C.teal }) => {
  const t = useT();
  const p = useIn(at, 10, 180);
  const k = ramp(t, looseAt, looseAt + 0.6);
  if (t < at) return null;
  const hem = 270 + 10 * k;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: h * 0.5, height: h, transform: `scale(${p})`, filter: STICKER }}>
      <svg viewBox="0 0 300 600" width="100%" height="100%">
        <path d={shape(k)} fill={color} />
        <path d="M128,42 L150,95 L172,42" fill="none" stroke="#0a5655" strokeWidth="8" strokeLinejoin="round" />
        <line x1={300 - (204 + 38 * k)} y1={hem} x2={204 + 38 * k} y2={hem} stroke="#0a5655" strokeWidth="6" />
        <rect x="175" y="120" width="34" height="40" rx="4" fill="none" stroke="#0a5655" strokeWidth="5" />
      </svg>
    </div>
  );
};

const Bed: React.FC<{ face: string }> = ({ face }) => (
  <svg viewBox="0 0 200 140" width="100%" height="100%">
    <rect x="10" y="30" width="14" height="100" rx="5" fill="#8a96a3" />
    <rect x="176" y="60" width="14" height="70" rx="5" fill="#8a96a3" />
    <rect x="18" y="78" width="170" height="26" rx="8" fill="#dfe7ee" />
    <rect x="70" y="62" width="118" height="30" rx="12" fill="#7fb6d8" />
    <rect x="28" y="60" width="46" height="24" rx="10" fill="#fff" />
    <text x="51" y="66" fontSize="48" textAnchor="middle">{face}</text>
  </svg>
);

export const Patients: React.FC<{ at: number; x: number; y: number; size?: number }> = ({ at, x, y, size = 230 }) => (
  <>
    <Sticker at={at} x={x} y={y} size={size} rot={-4}><Bed face="🤒" /></Sticker>
    <Sticker at={at + 0.15} x={x + size * 0.95} y={y + 30} size={size} rot={3}><Bed face="🤕" /></Sticker>
    <Sticker at={at + 0.3} x={x + size * 1.9} y={y - 10} size={size} rot={-2}><Bed face="👵" /></Sticker>
  </>
);

/** Magnifier that sweeps across the patients. */
export const Lens: React.FC<{ at: number; x0: number; x1: number; y: number }> = ({ at, x0, x1, y }) => {
  const t = useT();
  const p = useIn(at, 12, 160);
  if (t < at) return null;
  const k = ramp(t, at + 0.2, at + 2.2);
  const x = x0 + (x1 - x0) * k;
  return (
    <div style={{ position: "absolute", left: x - 110, top: y - 110 + Math.sin(k * 9) * 18, width: 220, height: 220, transform: `scale(${p}) rotate(-20deg)`, filter: STICKER }}>
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <circle cx="42" cy="42" r="28" fill="rgba(200,230,255,.45)" stroke={C.ink} strokeWidth="8" />
        <line x1="63" y1="63" x2="90" y2="90" stroke={C.ink} strokeWidth="12" strokeLinecap="round" />
      </svg>
    </div>
  );
};

/** Balance: modesty (heavy) vs "looking sharp" (light). */
export const Balance: React.FC<{ at: number; lightAt: number; x?: number; y?: number }> = ({ at, lightAt, x = 160, y = 300 }) => {
  const t = useT();
  const p = useIn(at, 12, 140);
  const tilt = 14 * ramp(t, lightAt, lightAt + 0.8);
  if (t < at) return null;
  const pan = (side: 1 | -1, label: string, color: string, w: string) => (
    <g transform={`translate(${300 + side * 220}, ${150 + side * tilt * 3.2})`}>
      <line x1="0" y1="-30" x2="-60" y2="40" stroke={C.ink} strokeWidth="4" />
      <line x1="0" y1="-30" x2="60" y2="40" stroke={C.ink} strokeWidth="4" />
      <path d="M-90,40 Q0,110 90,40 Z" fill={C.paper2} stroke={C.ink} strokeWidth="5" />
      <rect x="-80" y="-14" width="160" height="56" rx="12" fill={color} transform="translate(0,-22)" />
      <text x="0" y="16" fontFamily="Tajawal" fontWeight="800" fontSize={w} fill="#fff" textAnchor="middle">{label}</text>
    </g>
  );
  return (
    <div style={{ position: "absolute", left: x, top: y, width: 600, height: 520, transform: `scale(${p})`, transformOrigin: "50% 100%", filter: STICKER }}>
      <svg viewBox="0 0 600 520" width="100%" height="100%">
        <rect x="285" y="120" width="30" height="340" fill={C.ink} />
        <rect x="200" y="450" width="200" height="30" rx="10" fill={C.ink} />
        <g transform={`rotate(${tilt} 300 120)`}><rect x="70" y="110" width="460" height="18" rx="9" fill={C.gold} /></g>
        {pan(-1, t >= lightAt ? "كشخة" : "", C.red, "34")}
        {pan(1, "سترها", C.teal, "36")}
      </svg>
    </div>
  );
};

/** Priority list where "الكشخة" sinks to the bottom. */
export const Priorities: React.FC<{ at: number; sinkAt: number; x?: number; y?: number; w?: number }> = ({ at, sinkAt, x = 200, y = 250, w = 640 }) => {
  const t = useT();
  const s = ramp(t, sinkAt, sinkAt + 0.7);
  const rows = ["المريض", "الأمانة", "الشغل"];
  return (
    <Card at={at} x={x} y={y} w={w} rot={-2} pad={34} tape>
      <div style={{ direction: "rtl", position: "relative", height: 4 * 96 + 70 }}>
        <H size={40} style={{ color: C.mute, marginBottom: 14 }}>أولوياتك في الدوام:</H>
        {rows.map((r, i) => (
          <div key={r} style={{ position: "absolute", top: 70 + (i + 1 - s) * 96, right: 0, left: 0, display: "flex", gap: 18, alignItems: "center", opacity: ramp(t, at + 0.2 + i * 0.15, at + 0.4 + i * 0.15) }}>
            <div style={{ width: 60, height: 60, borderRadius: 14, background: C.teal, color: C.white, fontFamily: F.kufi, fontSize: 34, display: "flex", alignItems: "center", justifyContent: "center" }}>{s > 0.5 ? ["١", "٢", "٣"][i] : ["٢", "٣", "٤"][i]}</div>
            <H size={52}>{r}</H>
          </div>
        ))}
        <div style={{ position: "absolute", top: 70 + interpolate(s, [0, 1], [0, 3]) * 96, right: 0, left: 0, display: "flex", gap: 18, alignItems: "center", opacity: ramp(t, at + 0.2, at + 0.4) }}>
          <div style={{ width: 60, height: 60, borderRadius: 14, background: s > 0.5 ? C.mute : C.red, color: C.white, fontFamily: F.kufi, fontSize: 34, display: "flex", alignItems: "center", justifyContent: "center" }}>{s > 0.5 ? "٤" : "١"}</div>
          <H size={52} style={{ color: s > 0.5 ? C.mute : C.red }}>الكشخة ✨</H>
        </div>
      </div>
    </Card>
  );
};

const QHead: React.FC<{ at: number; n: string; q: string }> = ({ at, n, q }) => (
  <Card at={at} x={160} y={130} w={1440} rot={-1} pad={28} bg={C.ink}>
    <div style={{ direction: "rtl", display: "flex", alignItems: "center", gap: 28 }}>
      <div style={{ fontFamily: F.kufi, fontSize: 40, color: C.gold, whiteSpace: "nowrap" }}>اعتراض {n}/٥</div>
      <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 64, color: C.white }}>«{q}»</div>
    </div>
  </Card>
);

const Fade: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => {
  const p = useIn(at, 16, 150);
  const t = useT();
  if (t < at - 0.05) return null;
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * 30}px)`, ...style }}>{children}</div>;
};

/* ───────────── 06k: "baggy scrubs look sloppy and not sharp?" ───────────── */
export const S06k: React.FC = () => (
  <>
    <Chip n="٧" label="الاعتراضات" still />
    <Beat from={0} to={2.85}>
      <QHead at={0.05} n="٢" q="السكراب الواسع هيلق… ومو كشخة؟" />
      <Scrub at={0.3} looseAt={0.6} x={810} y={370} h={620} />
      <Sticker at={1.0} x={1350} y={520} size={170} rot={12} label="هيلق؟">🤨</Sticker>
      <Sticker at={2.0} x={560} y={560} size={170} rot={-10} label="كشخة؟">✨</Sticker>
    </Beat>
    <Beat from={2.95} to={8.0}>
      <Sticker at={3.1} x={1420} y={470} size={300} rot={-4} label="ممرضة">🧑‍⚕️</Sticker>
      <Priorities at={3.6} sinkAt={6.5} />
      <Stamp at={7.0} text="آخر شي!" x={1000} y={760} size={90} rot={-10} />
    </Beat>
    <Beat from={8.05} to={14.4}>
      <Fade at={8.1} style={{ position: "absolute", top: 120, left: 0, right: 0, textAlign: "center" }}><H size={76}>تشتغلين <Mark at={9.0} color={C.gold}>لوجه الله</Mark>، ثم للمرضى…</H></Fade>
      <Sticker at={8.96} x={1560} y={460} size={230} rot={-6} label="لوجه الله">🤲</Sticker>
      <Patients at={10.24} x={820} y={640} size={250} />
      <Sticker at={12.08} x={520} y={500} size={190} rot={8} cross={12.5} label="تبهرين أحد">🤩</Sticker>
      <Sticker at={13.52} x={300} y={780} size={190} rot={-8} cross={13.9} label="تستعرضين">💃</Sticker>
    </Beat>
    <Beat from={14.5} to={21.95}>
      <AbsoluteFill style={{ width: "auto", height: "auto", left: 900, right: 110, top: 220, direction: "rtl" }}>
        <Fade at={14.7}><H size={70}>ما أتوقع وحدة <Mark at={15.8} color={C.teal}>شريفة</Mark></H></Fade>
        <Fade at={16.5}><H size={60}>تضحي بانكشاف ولو</H></Fade>
        <Fade at={17.9}><div style={{ fontFamily: F.kufi, fontSize: 200, color: C.red, lineHeight: 1.1 }}>١٪</div></Fade>
        <Fade at={19.8}><H size={52} style={{ color: C.mute }}>بس عشان تطلع «كشخة» و«أنيقة»</H></Fade>
      </AbsoluteFill>
      <Balance at={16.4} lightAt={20.5} />
    </Beat>
    <Beat from={22.05} to={27.0}>
      <Patients at={22.2} x={1000} y={330} size={260} />
      <Lens at={22.96} x0={1700} x1={1050} y={330} />
      <Sticker at={23.88} x={760} y={650} size={210} rot={-5} label="يثقون فيه">🤝</Sticker>
      <Sticker at={24.64} x={1240} y={720} size={210} rot={5} label="وفي شغله">🩺</Sticker>
      <Sticker at={26.12} x={330} y={640} size={190} rot={-8} cross={26.4} label="لبسه أحلى">👗</Sticker>
    </Beat>
  </>
);
export const S06ksfx: Sfx[] = [[0.05, "whoosh"], [0.3, "pop"], [0.6, "whoosh", 0.35], [1.0, "pop"], [2.0, "pop"], [3.1, "pop"], [3.6, "whoosh"], [6.5, "whoosh", 0.35], [7.0, "stamp", 0.8], [8.96, "pop"], [9.0, "marker"], [10.24, "pop"], [10.4, "pop", 0.3], [10.55, "pop", 0.3], [12.08, "pop"], [12.5, "marker"], [13.52, "pop"], [13.9, "marker"], [15.8, "marker"], [16.4, "whoosh"], [17.9, "boom", 0.5], [20.5, "counter", 0.35], [22.2, "pop"], [22.96, "whoosh"], [23.88, "pop"], [24.64, "pop"], [26.12, "pop"], [26.4, "marker"]];

/* ───────────── 07b: a tribute ───────────── */
export const Layer: React.FC<{ at: number; i: number }> = ({ at, i }) => {
  const p = useIn(at, 12, 170);
  const t = useT();
  if (t < at) return null;
  const cols = ["#d9e7e6", "#9ccac8", C.teal];
  return (
    <div style={{ position: "absolute", left: 230 + i * 26, top: 640 - i * 160 - (1 - p) * 200, width: 520, height: 130, borderRadius: 22, background: cols[i], opacity: p, boxShadow: "0 18px 30px rgba(0,0,0,.18)", display: "flex", alignItems: "center", justifyContent: "center", transform: `rotate(${(i - 1) * 2}deg)` }}>
      <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 50, color: i === 2 ? C.white : C.ink }}>{["طبقة", "وطبقتين", "وثلاث"][i]}</div>
    </div>
  );
};

export const Strike: React.FC<{ at: number; crossAt: number; text: string; x: number; y: number; rot?: number }> = ({ at, crossAt, text, x, y, rot = -3 }) => {
  const p = useIn(at, 12, 170);
  const t = useT();
  if (t < at) return null;
  const c = ramp(t, crossAt, crossAt + 0.35);
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `rotate(${rot}deg) scale(${p})`, background: C.white, borderRadius: 18, padding: "14px 40px", boxShadow: "0 20px 40px rgba(0,0,0,.18)", fontFamily: F.ui, fontWeight: 800, fontSize: 76, color: C.mute, direction: "rtl" }}>
      «{text}»
      <div style={{ position: "absolute", top: "52%", right: 24, height: 10, width: `calc(${c * 100}% - 48px)`, background: C.red, borderRadius: 5, transform: "rotate(-4deg)" }} />
    </div>
  );
};

export const S07b: React.FC = () => {
  const t = useT();
  const warm = ramp(t, 0, 1.2) * (1 - ramp(t, 36.4, 37.5));
  return (
    <>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 40%, rgba(255,214,140,.35), rgba(184,137,43,.18))", opacity: warm }} />
      <Beat from={0} to={2.7}>
        <Center>
          <Fade at={0.2}><H size={56} style={{ color: C.mute }}>وقبل ما نختم…</H></Fade>
          <Fade at={1.4}><div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 170, color: C.gold }}>وقفة إنصاف</div></Fade>
          <div style={{ height: 8, width: 620 * ramp(t, 1.8, 2.4), background: C.gold, borderRadius: 4 }} />
        </Center>
      </Beat>
      <Beat from={2.8} to={7.4}>
        <Card at={2.85} x={140} y={180} w={860} h={520} rot={-1.5} pad={12} tape><Clip src="clips/honored.mp4" at={2.85} len={12} /></Card>
        <AbsoluteFill style={{ width: "auto", height: "auto", left: 1080, right: 110, top: 240, direction: "rtl" }}>
          <Fade at={3.1}><H size={96}>لكل ممرضة،</H></Fade>
          <Fade at={4.0}><H size={96}>ودكتورة،</H></Fade>
          <Fade at={5.4}><H size={56} style={{ color: C.teal }}>وكل وحدة تشتغل في القطاع الصحي…</H></Fade>
        </AbsoluteFill>
      </Beat>
      <Beat from={7.45} to={11.4}>
        <Layer at={7.9} i={0} /><Layer at={8.5} i={1} /><Layer at={9.3} i={2} />
        <AbsoluteFill style={{ width: "auto", height: "auto", left: 1000, right: 120, top: 380, direction: "rtl" }}>
          <Fade at={7.6}><H size={70}>تلبس طبقة فوق طبقة</H></Fade>
          <Fade at={10.2}><H size={96}>عشان <Mark at={10.6} color={C.teal}>تستر نفسها</Mark></H></Fade>
        </AbsoluteFill>
      </Beat>
      <Beat from={11.45} to={17.0}>
        <Fade at={11.5} style={{ position: "absolute", top: 140, left: 0, right: 0, textAlign: "center" }}><H size={64} style={{ color: C.mute }}>وما همها…</H></Fade>
        <Strike at={12.0} crossAt={12.6} text="كشخة" x={1100} y={330} rot={-3} />
        <Strike at={14.2} crossAt={14.9} text="نفسية" x={420} y={470} rot={3} />
        <Fade at={15.0} style={{ position: "absolute", top: 760, left: 0, right: 0, textAlign: "center" }}><H size={56}>لأنها ما تمزح مع الرجال</H></Fade>
      </Beat>
      <Beat from={17.05} to={24.7}>
        <Fade at={17.1} style={{ position: "absolute", top: 230, left: 0, right: 0, textAlign: "center" }}><H size={60} style={{ color: C.mute }}>كل وحدة منكم</H></Fade>
        <Stamp at={18.0} text="محاربة" x={960} y={500} size={190} color={C.gold} rot={-4} />
        <Fade at={19.1} style={{ position: "absolute", top: 700, left: 0, right: 0, textAlign: "center" }}><H size={46} style={{ color: C.mute }}>في زمن الكل اتحد فيه عشان يختزل المرأة في جسد</H></Fade>
        <Fade at={22.8} style={{ position: "absolute", top: 800, left: 0, right: 0, textAlign: "center" }}><H size={80}>وأنتم <Mark at={23.5} color={C.gold}>أعظم من كذا</Mark></H></Fade>
      </Beat>
      <Beat from={24.75} to={27.95}>
        <Sticker at={24.8} x={600} y={520} size={320} rot={-4}>🏥</Sticker>
        <AbsoluteFill style={{ width: "auto", height: "auto", left: 900, right: 120, top: 360, direction: "rtl" }}>
          <Fade at={24.8}><H size={84}>بدونكم المستشفيات</H></Fade>
          <Fade at={26.3}><H size={96} style={{ color: C.red }}>ما تمشي… ولا تقوم</H></Fade>
        </AbsoluteFill>
      </Beat>
      <Beat from={28.0} to={33.4}>
        <Center>
          <Fade at={28.0}><H size={64}>وبحفظكم لستركم… تحفظون ستر</H></Fade>
          <div style={{ display: "flex", gap: 40, direction: "rtl", marginTop: 40 }}>
            {[["أهلنا", 30.72], ["وزوجاتنا", 31.36], ["وأمهاتنا", 32.32]].map(([w, a]) => (
              <Fade key={w as string} at={a as number}><div style={{ background: C.teal, color: C.white, fontFamily: F.ui, fontWeight: 800, fontSize: 76, padding: "14px 46px", borderRadius: 60 }}>{w}</div></Fade>
            ))}
          </div>
        </Center>
      </Beat>
      <Beat from={33.45} to={37.3} exit={0.5}>
        <Center>
          <Fade at={33.5}><div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 110, color: C.gold, lineHeight: 1.4 }}>الله يحفظكم</div></Fade>
          <Fade at={34.5}><H size={64}>ويبارك في شغلكم ورزقكم</H></Fade>
        </Center>
      </Beat>
    </>
  );
};
export const S07bsfx: Sfx[] = [[1.4, "boom", 0.5], [1.8, "marker"], [2.85, "whoosh"], [3.1, "pop", 0.3], [4.0, "pop", 0.3], [7.9, "whoosh", 0.4], [8.5, "whoosh", 0.4], [9.3, "whoosh", 0.4], [10.6, "marker"], [12.0, "pop"], [12.6, "marker"], [14.2, "pop"], [14.9, "marker"], [18.0, "stamp", 1], [18.0, "boom", 0.6], [23.5, "marker"], [24.8, "pop"], [30.72, "pop"], [31.36, "pop"], [32.32, "pop"], [33.5, "whoosh", 0.4]];
