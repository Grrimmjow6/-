// Episode 2: "اللومي… حساوي ولا قطيفي؟" — scenes timed to Sultan's voice (section-local seconds).
import React from "react";
import { AbsoluteFill, Img, interpolate, Loop, OffthreadVideo, Sequence, staticFile, useVideoConfig } from "remotion";
import { C, F, Beat, Card, Center, Line, Mark, Photo, Stamp, Chip, Count, useIn, useT, ramp, Reply } from "./kit";

export type Sfx = [number, "whoosh" | "pop" | "marker" | "stamp" | "boom" | "counter" | "slide" | "page" | "riser" | "slice" | "sting", number?];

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
const Team: React.FC<{ at: number; name: string; color: string; emoji: string }> = ({ at, name, color, emoji }) => {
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
const Post: React.FC<{ at: number; x: number; rot: number; src: string; text: string }> = ({ at, x, rot, src, text }) => (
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

/* ───────────────────────── 00 · Opening ───────────────────────── */
export const S00: React.FC = () => {
  const t = useT();
  const shake = t > 3.6 && t < 4.3 ? Math.sin(t * 90) * 10 * (4.3 - t) : 0;
  return (
    <>
      <Beat from={0} to={5.1}>
        <VFull at={0} src="tt/c_qatfarm.mp4" len={12} credit="تيك توك · ⁦@dr.sheef⁩" />
        <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.05) 30%, rgba(0,0,0,.65) 100%)" }} />
        <div style={{ position: "absolute", bottom: 120, width: "100%", textAlign: "center" }}>
          <Line text="هاللومية الصغيرة…" at={0.1} size={100} color={C.white} />
          <Line text="اسألها من وين أنتِ؟" at={1.9} size={80} color={C.white} weight={700} />
        </div>
        {t > 3.55 ? <Center style={{ transform: `translateX(${shake}px)` }}><Pop at={3.6}><div style={{ background: C.red, color: C.white, fontFamily: F.kufi, fontWeight: 700, fontSize: 170, padding: "0 60px", borderRadius: 24, transform: "rotate(-4deg)" }}>وبتشب حرب!</div></Pop></Center> : null}
      </Beat>
      <Beat from={5.1} to={9.8}>
        <div style={{ position: "absolute", right: 0, top: 0, width: "50%", height: "100%", background: G.has }} />
        <div style={{ position: "absolute", left: 0, top: 0, width: "50%", height: "100%", background: G.qat }} />
        <div style={{ position: "absolute", right: 0, width: "50%", top: 80, textAlign: "center" }}><Pop at={5.3}><H size={70} color={C.white}>الحساوية يقولون:</H><H size={150} color={C.white}>حساوي 💚</H></Pop></div>
        <div style={{ position: "absolute", left: 0, width: "50%", top: 80, textAlign: "center" }}><Pop at={7.4}><H size={70} color={C.white}>القطافة يقولون:</H><H size={150} color={C.white}>قطيفي 💙</H></Pop></div>
        <Vid at={6.0} src="tt/c_hasfest.mp4" len={7} x={1283} y={420} w={313} ih={520} rot={-2} credit="⁦@thebanker.reviews⁩" />
        <Vid at={8.0} src="tt/c_qatawjan.mp4" len={7} x={323} y={420} w={313} ih={520} rot={2} credit="⁦@h7awj⁩" />
      </Beat>
      <Beat from={9.8} to={13.4}>
        <AbsoluteFill><Photo src="img/library.jpg" at={9.8} zoom={0.1} /></AbsoluteFill>
        <AbsoluteFill style={{ background: "rgba(16,20,24,.6)" }} />
        <Center>
          <Line text="ما راح نحكم بالعاطفة…" at={10.0} size={96} color={C.paper} />
          <Pop at={12.4}><div style={{ marginTop: 30, background: C.gold, color: C.ink, fontFamily: F.kufi, fontWeight: 700, fontSize: 120, padding: "6px 60px", borderRadius: 22 }}>بنفتح الكتب 📚</div></Pop>
        </Center>
      </Beat>
      <Beat from={13.4} to={20.4}>
        <Center style={{ justifyContent: "flex-start", paddingTop: 150 }}>
          <H size={70}>كل معلومة… <Mark at={15.2} color={C.teal}>بمصدرها</Mark></H>
        </Center>
        <Seal at={15.5} k="ok" x={1590} y={600} size={60} rot={-6} />
        <Seal at={17.3} k="claim" x={980} y={700} size={60} rot={4} />
        <Seal at={19.2} k="open" x={360} y={600} size={60} rot={-3} />
      </Beat>
    </>
  );
};
export const S00sfx: Sfx[] = [[0.05, "whoosh"], [1.9, "pop", 0.3], [3.6, "boom", 0.9], [5.15, "whoosh"], [5.3, "pop"], [6.0, "slide", 0.6], [7.4, "pop"], [8.0, "slide", 0.6], [9.85, "whoosh"], [12.4, "boom", 0.6], [13.45, "whoosh", 0.4], [15.2, "marker"], [15.5, "stamp", 0.8], [17.3, "stamp", 0.8], [19.2, "stamp", 0.8], [19.0, "riser", 0.5]];

export const Title: React.FC = () => {
  const p = useIn(0.05, 12, 120);
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <AbsoluteFill style={{ opacity: 0.25 }}><Photo src="img/pile1.jpg" at={0} zoom={0.08} /></AbsoluteFill>
      <Center>
        <div style={{ transform: `scale(${0.85 + 0.15 * p})`, opacity: p }}>
          <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 230, color: G.lime, lineHeight: 1.1 }}>اللومي</div>
          <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 96, color: C.paper }}>
            <span style={{ color: "#7BD36A" }}>حساوي</span> ولا <span style={{ color: "#6FA8FF" }}>قطيفي</span>؟
          </div>
        </div>
      </Center>
    </AbsoluteFill>
  );
};
export const TitleSfx: Sfx[] = [[0.0, "sting", 1.1]];

/* ───────────────────────── 01 · Team Hasawi ───────────────────────── */
export const S01: React.FC = () => {
  const t = useT();
  return (
    <>
      <Team at={0.05} name="فريق الحساوي" color={G.has} emoji="💚" />
      <Beat from={1.7} to={13.1}>
        <Chip n="١" label="الواقع اليوم" />
        <Vid at={1.9} src="tt/c_ahsafarm.mp4" len={14} x={1080} y={200} w={740} ih={402} rot={3} credit="مزرعة لومي في الأحساء · تيك توك ⁦@saudi_farms⁩" />
        <div style={{ position: "absolute", right: 880, left: 90, top: 250 }}>
          <Pop at={3.8}><H size={52} color={C.mute}>وهذي ما فيها نقاش:</H></Pop>
          <Line text="الأحساء اليوم" at={5.4} size={92} />
          <H size={92}><Mark at={6.5} color={G.has}>أكبر مصدر للومي</Mark></H>
          <Line text="في المملكة 🇸🇦" at={8.8} size={80} />
        </div>
        <Tag at={11.9} text="«لومي حساوي» 💚" x={1440} y={830} bg={G.has} size={58} />
      </Beat>
      <Beat from={13.1} to={30.2}>
        <Card at={13.2} x={110} y={150} w={700} rot={-2} pad={12}><Doc src="img/saudipedia.jpg" boxes={[[0, 85, 100, 15, 15.2, "rgba(141,198,63,.35)"]]} /><Src>سعوديبيديا · Al-Hasawi Lime</Src></Card>
        <div style={{ position: "absolute", right: 110, width: 900, top: 200, direction: "rtl" }}>
          <Pop at={15.3}><H size={60}>🌴 ثاني منتج زراعي في الأحساء <span style={{ color: G.has }}>بعد التمر</span></H></Pop>
          <Pop at={19.1}><H size={60} style={{ marginTop: 34 }}>🌳 أكثر من <span style={{ color: G.has }}><Count at={19.3} to={100000} dur={1.2} /></span> شجرة مثمرة</H></Pop>
          <Pop at={21.9}><H size={60} style={{ marginTop: 34 }}>🎪 مهرجان <Mark at={23.3} color={C.gold}>سنوي</Mark> في الأحساء</H></Pop>
          <Pop at={25.4}><H size={46} color={C.mute} style={{ marginTop: 10 }}>«مهرجان الليمون الحساوي»</H></Pop>
          <div style={{ position: "relative", height: 90 }}><Tag at={27.3} text="أول نسخة: ٢٠٢٤" x={600} y={60} bg={C.ink} size={44} rot={2} /></div>
        </div>
        <Vid at={21.9} src="tt/c_fest1.mp4" len={10} x={430} y={100} w={330} ih={560} rot={-3} from="left" credit="المهرجان · ⁦@thebanker.reviews⁩" />
        <Seal at={28.9} k="ok" x={460} y={930} size={60} />
      </Beat>
      <Beat from={30.2} to={41.5}>
        <Chip n="٢" label="من الكتب القديمة" />
        <Card at={32.6} x={1180} y={130} w={560} rot={2.5} pad={10}><Doc src="img/vidal_156.jpg" /></Card>
        <div style={{ position: "absolute", left: 110, width: 960, top: 170 }}>
          <Pop at={32.8}><H size={62}>F. S. Vidal · <span style={{ color: C.mute }}>واحة الأحساء</span></H></Pop>
          <Pop at={35.5}><H size={52} color={C.mute}>دراسة أرامكو · سنة ١٩٥٥ · ص١٥٦</H></Pop>
          <Card at={37.3} x={0} y={240} w={960} rot={-1} pad={14}><Doc src="img/vidal_crop.jpg" boxes={[[36, 37, 64, 11, 39.3], [0, 47, 30, 11, 40.2]]} /></Card>
          <div style={{ position: "absolute", top: 760, width: 960, textAlign: "center" }}><Line text="«الليمون الحلو… والليمون الحامض»" at={39.4} size={60} color={G.has} /></div>
        </div>
        <Seal at={40.9} k="ok" x={1460} y={960} size={56} />
      </Beat>
      <Beat from={41.5} to={51.2}>
        <div style={{ position: "absolute", right: 110, width: 760, top: 170, direction: "rtl" }}>
          <Pop at={41.7}><H size={56}>محمد بن عبدالله آل عبدالقادر</H></Pop>
          <Pop at={42.4}><H size={44} color={C.mute}>المؤرخ الحساوي</H></Pop>
          <Pop at={45.5}><H size={60} style={{ marginTop: 26 }}>📖 «تحفة المستفيد بتاريخ الأحساء»</H></Pop>
          <Pop at={47.8}><H size={46} color={C.mute} style={{ marginTop: 12 }}>باب: الفواكه</H></Pop>
        </div>
        <Card at={42.8} x={110} y={170} w={900} rot={-1.5} pad={14}><Doc src="img/tuhfa_crop.jpg" boxes={[[7, 24, 13, 10, 49.6], [79.5, 34.5, 8.5, 10, 50.2]]} /><Src>تحفة المستفيد · باب «الفواكه»</Src></Card>
        <div style={{ position: "absolute", left: 110, width: 900, top: 760, textAlign: "center" }}><Pop at={49.6}><H size={96} color={G.has}>«والليمون بكثرة»</H></Pop></div>
        <Seal at={50.6} k="ok" x={1480} y={800} size={60} />
      </Beat>
      <Beat from={51.2} to={71.4}>
        <Chip n="٣" label="سلو فود" />
        <Card at={51.6} x={110} y={160} w={820} rot={-1.5} pad={10}><Doc src="img/slowfood.jpg" /><Src dir="ltr">Slow Food Foundation · Ark of Taste · 2024</Src></Card>
        <div style={{ position: "absolute", right: 110, width: 820, top: 190, direction: "rtl" }}>
          <Pop at={53.1}><H size={56}>🇮🇹 مؤسسة إيطالية عالمية</H></Pop>
          <Pop at={55.1}><H size={44} color={C.mute} style={{ marginTop: 14 }}>سجّلته في قائمة الأطعمة المهددة بالاندثار</H></Pop>
        </div>
        <Card at={60.5} x={110} y={640} w={1700} rot={0.6} pad={30}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 40, color: C.ink, direction: "ltr", lineHeight: 1.45 }}>
            “…the cultivation of Hassawi lemons has <Mark at={61.6} color="rgba(255,214,0,.7)" textColor={C.ink}>spread to nearby regions</Mark> … like <Mark at={62.6} color="rgba(255,214,0,.7)" textColor={C.ink}>Qatif</Mark>…”
          </div>
          <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 40, color: G.has, direction: "rtl", marginTop: 8 }}>«انتشر من الأحساء… للقطيف»</div>
        </Card>
        {t > 64.7 ? (
          <div style={{ position: "absolute", right: 110, width: 820, top: 440, direction: "rtl" }}>
            <Pop at={64.8}><H size={54} color={C.red}>بس انتبهوا 👀</H></Pop>
            <Pop at={65.9}><H size={50} style={{ marginTop: 10 }}>🔍 المصدر التاريخي؟ <span style={{ color: C.red }}>ولا مرجع</span></H></Pop>
          </div>
        ) : null}
        <Seal at={69.4} k="claim" x={560} y={600} size={58} rot={5} />
      </Beat>
    </>
  );
};
export const S01sfx: Sfx[] = [[0.05, "whoosh"], [1.9, "slide", 0.6], [3.8, "pop"], [6.5, "marker"], [11.9, "pop"], [13.2, "whoosh"], [15.2, "marker", 0.3], [15.3, "pop"], [19.1, "pop"], [19.3, "counter", 0.5], [21.9, "slide", 0.6], [23.3, "marker"], [27.3, "pop"], [28.9, "stamp", 0.8], [30.3, "whoosh"], [32.6, "page", 0.6], [37.3, "slide", 0.5], [39.3, "marker"], [40.9, "stamp", 0.7], [41.6, "whoosh"], [42.8, "page", 0.6], [49.6, "marker"], [50.6, "stamp", 0.8], [51.3, "whoosh"], [53.1, "pop"], [60.5, "pop"], [61.6, "marker"], [62.6, "marker"], [64.8, "pop"], [65.9, "pop"], [69.4, "stamp", 0.9]];

/* ───────────────────────── 02 · Team Qatifi ───────────────────────── */
export const S02: React.FC = () => (
  <>
    <Team at={0.1} name="فريق القطيفي" color={G.qat} emoji="💙" />
    <Beat from={2.2} to={12.0}>
      <Chip n="١" label="الاسم" />
      <Card at={2.4} x={160} y={250} w={1600} rot={-0.8} pad={14}><Doc src="img/saudipedia_intro.jpg" boxes={[[62, 14, 16.5, 24, 7.5, "rgba(31,95,168,.35)"]]} /><Src>سعوديبيديا · Al-Hasawi Lime</Src></Card>
      <Center style={{ top: 280 }}><Pop at={7.5}><H size={110} color={G.qat}>«الليمون القطيفي»</H></Pop></Center>
      <Seal at={8.2} k="ok" x={1600} y={830} size={56} />
      <Tag at={9.2} text="بس الاسم ≠ الأصل" x={620} y={900} bg={C.ink} size={54} rot={-2} />
    </Beat>
    <Beat from={12.0} to={22.0}>
      <Chip n="٢" label="الشاهد الأقدم" />
      <Card at={14.2} x={1220} y={130} w={500} rot={3} pad={10}><Doc src="img/lorimer_697.jpg" /></Card>
      <div style={{ position: "absolute", left: 110, width: 1040, top: 220, direction: "rtl" }}>
        <Pop at={14.2}><H size={58} color={C.mute}>أقدم وثيقة لقيناها تذكره في الواحتين:</H></Pop>
        <Pop at={17.9}><H size={88} style={{ marginTop: 20 }}>📘 «دليل الخليج»</H></Pop>
        <Pop at={18.8}><H size={56} color={C.mute}>J. G. Lorimer · بريطاني</H></Pop>
        <Pop at={20.2}><div style={{ display: "inline-block", marginTop: 30, background: C.ink, color: C.paper, fontFamily: F.kufi, fontWeight: 700, fontSize: 110, padding: "0 40px", borderRadius: 18 }}>١٩٠٨</div></Pop>
      </div>
    </Beat>
    <Beat from={22.0} to={34.1}>
      <div style={{ position: "absolute", right: 110, top: 150, direction: "rtl" }}><Pop at={22.1}><H size={60} color={G.has}>عن الأحساء 💚 <span style={{ fontSize: 34, color: C.mute }}>ص٦٥٦</span></H></Pop></div>
      <Card at={22.3} x={110} y={240} w={1700} rot={-0.5} pad={12}><Doc src="img/lorimer_697_crop.jpg" boxes={[[41.3, 30, 41.3, 23.1, 23.6], [43.2, 76.9, 18.1, 20.8, 26.2, "rgba(215,38,61,.35)"]]} /></Card>
      <div style={{ position: "absolute", top: 600, right: 120, direction: "rtl" }}><Pop at={24.0}><H size={56}>«ليمون حلو وليمون حامض»</H></Pop></div>
      <div style={{ position: "absolute", top: 600, left: 150 }}><Pop at={26.2}><H size={56} color={C.red}>«الفواكه رديئة» 👎</H></Pop></div>
      <div style={{ position: "absolute", right: 110, top: 720, direction: "rtl" }}><Pop at={27.7}><H size={60} color={G.qat}>عن القطيف 💙 <span style={{ fontSize: 34, color: C.mute }}>ص١٥٤٣</span></H></Pop></div>
      <Card at={27.9} x={110} y={810} w={1700} rot={0.4} pad={12}><Doc src="img/lorimer_1622_crop.jpg" boxes={[[50.1, 9.1, 45.4, 29.5, 29.2, "rgba(31,95,168,.3)"], [79.7, 39.8, 14.5, 30.7, 32.0]]} /></Card>
      <div style={{ position: "absolute", top: 720, left: 150 }}><Pop at={30.4}><H size={56} color={G.qat}>«وفيرة وجودتها مقبولة» 👍</H></Pop></div>
    </Beat>
    <Beat from={34.1} to={39.8}>
      <Center style={{ justifyContent: "flex-start", paddingTop: 165 }}><Pop at={34.2}><H size={64}>في ١٩٠٨…</H></Pop></Center>
      {([["الأحساء 💚", G.has, 1050, "رديئة"], ["القطيف 💙", G.qat, 250, "مقبولة"]] as const).map(([n, col, x, q], i) => (
        <Card key={i} at={34.6 + i * 0.25} x={x} y={300} w={620} rot={i ? 2 : -2} pad={40} style={{ borderTop: `16px solid ${col}` }}>
          <div style={{ direction: "rtl", textAlign: "center" }}>
            <H size={70} color={col}>{n}</H>
            <Pop at={36.2}><H size={54} style={{ marginTop: 20 }}>الليمون: موجود ✓</H></Pop>
            <Pop at={37.9}><H size={54} color={i ? G.qat : C.red} style={{ marginTop: 14 }}>الجودة: {q}</H></Pop>
          </div>
        </Card>
      ))}
      <Tag at={38.4} text="القطيف أحسن تقييم 💙" x={560} y={880} bg={G.qat} size={56} />
    </Beat>
    <Beat from={39.8} to={51.7}>
      <Chip n="٣" label="قصة الشتلات" />
      <Vid at={40.2} src="tt/c_seed.mp4" len={12} x={1390} y={200} w={360} ih={600} rot={4} credit="مشتل في الأحساء · ⁦@saudi_farms⁩" />
      <Vid at={40.6} src="tt/c_pile.mp4" len={9} x={980} y={230} w={360} ih={600} rot={-3} credit="مزرعة في القطيف · ⁦@dr.sheef⁩" />
      <div style={{ position: "absolute", left: 120, width: 760, top: 240, direction: "rtl" }}>
        <Pop at={41.9}><H size={54} color={C.mute}>المتداول:</H></Pop>
        <Pop at={42.8}><H size={60}>مزارعين الأحساء جابوا الشتلات من القطيف</H></Pop>
        <Pop at={46.4}><H size={56} style={{ marginTop: 40 }}>🔍 دوّرنا في الكتب…</H></Pop>
        <Pop at={48.0}><H size={64} color={C.red}>ولا مصدر</H></Pop>
        <Pop at={49.5}><H size={44} color={C.mute} style={{ marginTop: 20 }}>موجودة في تيك توك وإنستقرام بس</H></Pop>
      </div>
      <Seal at={48.4} k="claim" x={1350} y={560} size={70} rot={-8} />
    </Beat>
  </>
);
export const S02sfx: Sfx[] = [[0.1, "whoosh"], [2.3, "whoosh", 0.4], [7.5, "marker"], [7.6, "pop"], [8.2, "stamp", 0.7], [9.2, "pop"], [12.1, "whoosh"], [14.2, "page", 0.6], [17.9, "pop"], [20.2, "boom", 0.5], [22.1, "whoosh"], [23.6, "marker"], [26.2, "marker"], [27.8, "whoosh", 0.4], [29.2, "marker"], [32.0, "marker"], [34.2, "whoosh"], [36.2, "pop"], [37.9, "pop"], [38.4, "pop"], [39.9, "whoosh"], [40.2, "slide", 0.6], [40.6, "slide", 0.6], [46.4, "whoosh", 0.4], [48.4, "stamp", 0.9]];

/* ───────────────────────── 03 · The surprise ───────────────────────── */
const ROUTE: [string, number][] = [["الهند", 29.3], ["عُمان", 32.2], ["البصرة", 34.3], ["العراق", 35.0], ["الشام", 35.6]];
export const S03: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={3.0}>
        <Center><Pop at={0.1}><H size={90} color={C.mute}>بس المفاجأة…</H></Pop><Pop at={1.5}><div style={{ background: C.red, color: C.white, fontFamily: F.kufi, fontWeight: 700, fontSize: 150, padding: "0 60px", borderRadius: 24, transform: "rotate(-3deg)" }}>ولا واحد فيهم!</div></Pop></Center>
      </Beat>
      <Beat from={3.0} to={12.9}>
        <PhotoCard at={3.1} src="img/tree3.jpg" x={120} y={170} w={660} h={480} rot={-3} />
        <div style={{ position: "absolute", left: 140, top: 700, width: 640, textAlign: "center" }}><Pop at={5.0}><div style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: 54, color: C.ink }}>Citrus aurantiifolia</div></Pop></div>
        <Card at={6.8} x={900} y={170} w={860} rot={2} pad={0} bg="#123E2C" style={{ overflow: "hidden" }}>
          <div style={{ direction: "rtl", padding: 40, color: "#F3E6B8", fontFamily: F.ui }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: F.kufi, fontWeight: 700, fontSize: 48 }}><span>جواز سفر</span><span>🛂</span></div>
            <div style={{ display: "flex", gap: 36, marginTop: 30 }}>
              <div style={{ width: 210, height: 250, borderRadius: 16, overflow: "hidden", background: "#fff" }}><Img src={staticFile("img/half.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "75% 50%" }} /></div>
              <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.7 }}>
                <div>الاسم: <b>اللومي</b></div>
                <div>بلد المنشأ: <b>جنوب شرق آسيا</b></div>
                <div>الجنسية: <b style={{ color: "#FFD45E" }}>آسيوي 😂</b></div>
              </div>
            </div>
          </div>
        </Card>
        <div style={{ position: "absolute", right: 120, top: 760, width: 860, textAlign: "center" }}><Pop at={10.3}><H size={36} color={C.mute}>المصدر: University of Arizona Campus Arboretum</H></Pop></div>
        <Seal at={11.8} k="ok" x={1330} y={900} size={58} />
      </Beat>
      <Beat from={12.9} to={21.7}>
        <Center>
          <Pop at={13.0}><H size={100}>ومتى وصل الخليج؟ 🚢</H></Pop>
          <Pop at={16.3}><H size={70} color={C.mute} style={{ marginTop: 40 }}>المراجع تقول: <Mark at={17.3} color={C.gold} textColor={C.ink}>«يُعتقد»</Mark></H></Pop>
          <Pop at={18.0}><H size={70} style={{ marginTop: 10 }}>التجار العرب… في حدود <span style={{ color: C.gold }}>القرن العاشر الميلادي</span></H></Pop>
        </Center>
        <Seal at={14.5} k="open" x={1550} y={190} size={58} rot={6} />
      </Beat>
      <Beat from={21.7} to={36.4}>
        <Parchment at={21.8} title="مروج الذهب — المسعودي" sub="عاش في القرن العاشر · توفي سنة ٣٤٦هـ" y={110}>
          «شجر <Mark at={26.8} color="rgba(184,137,43,.45)" textColor={C.ink}>النارنج والأترج المدوّر</Mark> حُمل من <Mark at={29.2} color="rgba(184,137,43,.45)" textColor={C.ink}>أرض الهند</Mark> بعد الثلثمائة، فزُرع <Mark at={32.1} color="rgba(184,137,43,.45)" textColor={C.ink}>بعُمان</Mark>، ثم نُقل إلى البصرة والعراق والشام»
        </Parchment>
        <div style={{ position: "absolute", bottom: 70, left: 160, right: 160, height: 120 }}>
          <div style={{ position: "absolute", top: 58, right: 60, height: 8, background: C.gold, width: `${ramp(t, 29.3, 35.7) * 88}%`, borderRadius: 4 }} />
          {ROUTE.map(([n, at], i) => (
            <div key={n} style={{ position: "absolute", right: `${i * 22}%`, top: 0, textAlign: "center", width: 200, marginRight: -40 }}>
              <Pop at={at}><div style={{ margin: "40px auto 0", width: 44, height: 44, borderRadius: 22, background: C.red, border: "6px solid #fff", boxShadow: "0 4px 10px rgba(0,0,0,.25)" }} /><H size={40}>{n}</H></Pop>
            </div>
          ))}
        </div>
        <Seal at={36.0} k="ok" x={1640} y={230} size={52} />
      </Beat>
      <Beat from={36.4} to={44.8}>
        <Center>
          <Pop at={36.5}><H size={76}>يعني الحمضيات جات من الهند… عن طريق البحر 🌊</H></Pop>
          <Pop at={39.8}><div style={{ marginTop: 50, display: "inline-block", border: `5px dashed ${C.red}`, borderRadius: 20, padding: "16px 40px" }}><H size={64} color={C.red}>⚠ بس ما ذكر «اللومي» بالاسم</H></div></Pop>
          <Pop at={42.3}><H size={56} color={C.mute} style={{ marginTop: 40 }}>وما نقوّله أكثر من اللي قاله</H></Pop>
        </Center>
      </Beat>
    </>
  );
};
export const S03sfx: Sfx[] = [[0.1, "whoosh"], [1.5, "boom", 0.9], [3.05, "whoosh"], [5.0, "pop"], [6.8, "pop"], [10.3, "pop", 0.3], [11.8, "stamp", 0.8], [12.95, "whoosh"], [14.5, "stamp", 0.8], [17.3, "marker"], [21.8, "whoosh"], [26.8, "marker"], [29.2, "marker"], [29.3, "pop"], [32.1, "marker"], [32.2, "pop"], [34.3, "pop"], [35.0, "pop"], [35.6, "pop"], [36.0, "stamp", 0.7], [36.5, "whoosh"], [39.8, "pop"], [42.3, "pop", 0.3]];

/* ───────────────────────── 04 · Hajar, the big house ───────────────────────── */
export const Place: React.FC<{ at: number; name: string; col?: string }> = ({ at, name, col = C.ink }) => (
  <Pop at={at}><div style={{ background: col, color: C.white, fontFamily: F.kufi, fontWeight: 700, fontSize: 64, padding: "8px 40px", borderRadius: 18, margin: "0 16px", boxShadow: "0 12px 24px rgba(0,0,0,.18)" }}>{name}</div></Pop>
);
export const S04: React.FC = () => {
  const t = useT();
  const ring = useIn(23.2, 14, 90);
  return (
    <>
      <Beat from={0} to={3.0}>
        <Center><Line text="وقبل لا نحكم…" at={0.2} size={110} /><Pop at={1.5}><H size={70} color={C.mute}>لازم تعرفون شي</H></Pop></Center>
      </Beat>
      <Beat from={3.0} to={12.4}>
        <Parchment at={3.1} title="معجم البلدان — ياقوت الحموي" sub="مادة «البحرين» · ج١" y={150}>
          «البحرين: <Mark at={7.8} color="rgba(184,137,43,.45)" textColor={C.ink}>اسم جامع لبلاد</Mark> على ساحل بحر الهند <Mark at={10.8} color="rgba(184,137,43,.45)" textColor={C.ink}>بين البصرة وعمان</Mark>»
        </Parchment>
        <div style={{ position: "absolute", bottom: 120, left: 360, right: 360, height: 10 }}>
          <div style={{ position: "absolute", right: 0, height: 10, width: `${ramp(t, 10.8, 11.6) * 100}%`, background: C.gold, borderRadius: 5 }} />
          <div style={{ position: "absolute", right: -60, top: -80 }}><Pop at={10.8}><H size={48}>البصرة</H></Pop></div>
          <div style={{ position: "absolute", left: -60, top: -80 }}><Pop at={11.5}><H size={48}>عُمان</H></Pop></div>
        </div>
      </Beat>
      <Beat from={12.4} to={23.0}>
        <Center style={{ justifyContent: "flex-start", paddingTop: 140 }}>
          <Pop at={12.5}><H size={56} color={C.mute}>وينقل عن أبي عبيدة:</H></Pop>
          <Pop at={14.3}><H size={80} style={{ marginTop: 10 }}>«والبحرين هي…»</H></Pop>
          <div style={{ display: "flex", marginTop: 40, direction: "rtl" }}>
            <Place at={15.2} name="الخط" />
            <Place at={16.0} name="القطيف 💙" col={G.qat} />
            <Place at={16.8} name="الآرة" />
            <Place at={17.6} name="هجر 💚" col={G.has} />
          </div>
          <Pop at={18.5}><div style={{ marginTop: 70, background: "#F7EEDB", border: `3px solid ${C.gold}`, borderRadius: 24, padding: "24px 60px" }}>
            <div style={{ fontFamily: F.quran, fontSize: 66, color: C.ink }}>«<Mark at={19.8} color="rgba(184,137,43,.45)" textColor={C.ink}>ناحية البحرين كلها هجر</Mark>… <Mark at={22.0} color={G.has}>وهو الصواب</Mark>»</div>
            <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 26, color: C.gold }}>ياقوت الحموي · مادة «هَجَر» · ج٥</div>
          </div></Pop>
        </Center>
        <Seal at={22.4} k="ok" x={1650} y={940} size={52} />
      </Beat>
      <Beat from={23.0} to={29.7}>
        <Center>
          <div style={{ position: "relative", width: 1000, height: 640, borderRadius: 320, border: `10px solid ${C.gold}`, background: "rgba(184,137,43,.08)", transform: `scale(${0.7 + 0.3 * ring})`, opacity: ring, display: "flex", alignItems: "center", justifyContent: "center", gap: 80, direction: "rtl" }}>
            <div style={{ position: "absolute", top: -60, background: C.gold, color: C.white, fontFamily: F.kufi, fontWeight: 700, fontSize: 64, padding: "4px 40px", borderRadius: 16 }}>هجر / البحرين</div>
            <Pop at={23.4}><div style={{ width: 300, height: 300, borderRadius: 150, background: G.has, color: C.white, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.kufi, fontWeight: 700, fontSize: 64 }}>الأحساء</div></Pop>
            <Pop at={24.1}><div style={{ width: 300, height: 300, borderRadius: 150, background: G.qat, color: C.white, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.kufi, fontWeight: 700, fontSize: 64 }}>القطيف</div></Pop>
          </div>
          <Pop at={25.0}><H size={60} style={{ marginTop: 30 }}>كانوا تحت <Mark at={25.5} color={C.gold}>اسم واحد</Mark></H></Pop>
        </Center>
        <Tag at={27.8} text="أخوين من نفس البيت 🏠🤝" x={1640} y={560} bg={C.ink} size={50} rot={-6} />
      </Beat>
    </>
  );
};
export const S04sfx: Sfx[] = [[0.2, "whoosh"], [1.5, "pop", 0.3], [3.1, "whoosh"], [7.8, "marker"], [10.8, "marker"], [11.5, "pop"], [12.5, "whoosh"], [14.3, "pop"], [15.2, "pop"], [16.0, "pop"], [16.8, "pop"], [17.6, "pop"], [18.5, "whoosh", 0.4], [19.8, "marker"], [22.0, "marker"], [22.4, "stamp", 0.7], [23.1, "whoosh"], [23.4, "pop"], [24.1, "pop"], [25.5, "marker"], [27.8, "boom", 0.5]];

/* ───────────────────────── 05 · Verdict ───────────────────────── */
const Row: React.FC<{ at: number; k: SealKind; text: string; sub?: string }> = ({ at, k, text, sub }) => {
  const p = useIn(at, 13, 170);
  const t = useT();
  if (t < at - 0.05) return null;
  const [lab, col] = SEAL[k];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 28, direction: "rtl", opacity: p, transform: `translateX(${(1 - p) * -80}px)`, margin: "16px 0" }}>
      <div style={{ minWidth: 330, textAlign: "center", border: `5px solid ${col}`, color: col, borderRadius: 14, fontFamily: F.kufi, fontWeight: 700, fontSize: 38, padding: "2px 14px", transform: `rotate(-3deg) scale(${0.5 + 0.5 * p})` }}>{lab}</div>
      <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 54, color: C.ink }}>{text}{sub ? <span style={{ color: C.mute, fontSize: 40 }}> {sub}</span> : null}</div>
    </div>
  );
};
export const S05: React.FC = () => {
  const t = useT();
  const drop = useIn(41.1, 10, 200);
  return (
    <>
      <Beat from={0} to={3.5}>
        <Center><Pop at={0.15}><div style={{ fontSize: 200 }}>⚖️</div></Pop><Line text="الحكم… بالمصادر، مو بالعاطفة" at={0.2} size={96} /></Center>
      </Beat>
      <Beat from={3.5} to={26.3}>
        <div style={{ position: "absolute", right: 140, top: 150, left: 140 }}>
          <Row at={3.6} k="ok" text="الأصل الأول: آسيوي" sub="— لا حساوي ولا قطيفي" />
          <Row at={7.8} k="ok" text="في ١٩٠٨ موجود في الاثنين" sub="— لوريمر" />
          <Row at={14.3} k="claim" text="«انتشر من الأحساء للقطيف»" />
          <Row at={18.2} k="claim" text="«الشتلات جات من القطيف»" />
          <Row at={21.7} k="open" text="مين زرعه أول؟" sub="— ما لقينا كتاب واحد يقول" />
        </div>
      </Beat>
      <Beat from={26.3} to={38.6}>
        <div style={{ position: "absolute", top: 100, width: "100%", textAlign: "center" }}><Pop at={26.4}><H size={64}>النتيجة على جولتين</H></Pop></div>
        <Card at={26.5} x={1000} y={260} w={780} rot={-1.5} pad={40} style={{ borderTop: `16px solid ${G.has}` }}>
          <div style={{ direction: "rtl", textAlign: "center" }}>
            <H size={48} color={C.mute}>جولة «اليوم»</H>
            <Pop at={27.4}><H size={110} color={G.has}>الأحساء 👑</H></Pop>
            <Pop at={29.1}><H size={46}>أكبر مصدر للومي في المملكة</H></Pop>
            <Pop at={31.0}><H size={46} color={G.has} style={{ marginTop: 10 }}>وعشان كذا اسمه «حساوي»</H></Pop>
          </div>
        </Card>
        <Card at={32.9} x={140} y={260} w={780} rot={1.5} pad={40} style={{ borderTop: `16px solid ${C.gold}` }}>
          <div style={{ direction: "rtl", textAlign: "center" }}>
            <H size={48} color={C.mute}>جولة «الأصل الأول»</H>
            <Pop at={33.4}><H size={110}><span style={{ color: G.has }}>١</span> – <span style={{ color: G.qat }}>١</span></H></Pop>
            <Pop at={34.2}><H size={56} color={C.gold}>تعادل 🤝</H></Pop>
            <Pop at={35.8}><H size={44} color={C.mute} style={{ marginTop: 10 }}>الكتب ما قالتها… ولا راح نقولها عنها</H></Pop>
          </div>
        </Card>
      </Beat>
      <Beat from={38.6} to={43.3}>
        <AbsoluteFill><Photo src="img/kabsa_red.jpg" at={38.6} zoom={0.1} origin="45% 45%" /></AbsoluteFill>
        <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,0) 40%)" }} />
        <div style={{ position: "absolute", top: 60, width: "100%", textAlign: "center" }}>
          <Line text="والنتيجة الأكيدة الوحيدة؟" at={38.7} size={80} color={C.white} />
        </div>
        {t > 41.05 ? <div style={{ position: "absolute", left: "52%", top: interpolate(drop, [0, 1], [-300, 470]), width: 210, height: 210, borderRadius: 105, overflow: "hidden", transform: `rotate(${(1 - drop) * 90}deg)`, boxShadow: "0 20px 40px rgba(0,0,0,.4)" }}><Img src={staticFile("img/half.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "75% 50%" }} /></div> : null}
        <div style={{ position: "absolute", bottom: 60, width: "100%", textAlign: "center" }}><Pop at={41.2}><div style={{ display: "inline-block", background: C.white, borderRadius: 20, padding: "6px 40px" }}><H size={74}>الاثنين يحطونه على نفس الكبسة 😄</H></div></Pop></div>
      </Beat>
      <Beat from={43.3} to={60}>
        <AbsoluteFill style={{ background: C.ink }} />
        <Center>
          <Pop at={43.4}><H size={110} color={C.paper}>عندك مصدر أقدم؟ 📜</H></Pop>
          <Pop at={44.7}><H size={64} color={C.gold} style={{ marginTop: 20 }}>حطه في التعليقات… وإذا ثبت، نسوي له حلقة</H></Pop>
          <Pop at={46.6}><Img src={staticFile("img/logo-paper.png")} style={{ height: 170, marginTop: 60 }} /></Pop>
        </Center>
      </Beat>
    </>
  );
};
export const S05sfx: Sfx[] = [[0.15, "boom", 0.9], [3.6, "stamp", 0.7], [7.8, "stamp", 0.7], [14.3, "stamp", 0.8], [18.2, "stamp", 0.8], [21.7, "stamp", 0.8], [26.4, "whoosh"], [27.4, "pop"], [29.1, "pop"], [31.0, "marker"], [32.9, "whoosh"], [33.4, "pop"], [34.2, "pop"], [38.65, "whoosh"], [41.3, "slice", 0.8], [43.35, "whoosh"], [44.7, "pop"], [46.6, "boom", 0.6]];
