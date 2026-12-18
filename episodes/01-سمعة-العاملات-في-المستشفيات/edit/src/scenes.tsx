// One component per narration section. Times are seconds inside the section,
// taken from the word timings in voice/words.json (00 and 08 from silence detection).
import React from "react";
import { AbsoluteFill } from "remotion";
import {
  Beat, C, Card, Center, Chip, Clip, Count, F, Item, Line, Mark, Photo, Reply, Stamp, Tweet, Verse, ramp, useIn, useT,
} from "./kit";
import social from "../../assets/social.json";

const tw = social.tweets;
const rp = social.replies;
export type Sfx = [number, "whoosh" | "pop" | "marker" | "stamp" | "boom" | "counter", number?];

const H: React.FC<{ children: React.ReactNode; size?: number; style?: React.CSSProperties }> = ({ children, size = 96, style }) => (
  <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: size, color: C.ink, lineHeight: 1.35, direction: "rtl", ...style }}>{children}</div>
);

const Fade: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => {
  const p = useIn(at, 16, 150);
  const t = useT();
  if (t < at - 0.05) return null;
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * 30}px)`, ...style }}>{children}</div>;
};

/* ───────────── 00 opening ───────────── */
export const S00: React.FC = () => (
  <>
    <Beat from={0} to={3.35}>
      <Card at={0.0} x={150} y={110} w={470} h={840} rot={-3} pad={12} tape><Clip src="clips/noha.mp4" at={0} len={8} /></Card>
      <AbsoluteFill style={{ width: "auto", height: "auto", left: 700, right: 100, top: 300, direction: "rtl" }}>
        <Fade at={0.9}><H size={70} style={{ color: C.mute }}>«أبي أتزوج…</H></Fade>
        <Fade at={1.7}><H size={110}>بس بشرط: ما تكون <Mark at={2.5}>ممرضة!</Mark>»</H></Fade>
      </AbsoluteFill>
    </Beat>
    <Beat from={3.4} to={9.0}>
      <Tweet at={3.5} x={960} y={150} w={850} rot={-1.5} {...tw.q_marry} countAt={4.2} />
      <Reply at={5.6} x={160} y={200} name={rp.marry_no_doctor.name} text={rp.marry_no_doctor.text} rot={2} />
      <Reply at={6.3} x={250} y={420} name={rp.marry_NO.name} text={rp.marry_NO.text} w={300} rot={-3} accent={C.red} />
      <Reply at={7.0} x={130} y={620} name={rp.marry_respect.name} text={rp.marry_respect.text} rot={1} />
      <Fade at={7.6} style={{ position: "absolute", left: 960, right: 110, top: 860 }}><H size={54} style={{ color: C.mute }}>…وتوصل لبيوت <Mark at={8.0} color={C.ink}>الخطّابات</Mark></H></Fade>
    </Beat>
    <Beat from={9.1} to={14.1}>
      <AbsoluteFill style={{ flexDirection: "row-reverse" }}>
        <Half at={9.2} bg={C.teal} label="ناس تقول" text="ظلم وتعميم" />
        <Half at={11.6} bg={C.ink} label="وناس تقول" text="لا دخان بلا نار" />
      </AbsoluteFill>
    </Beat>
    <Beat from={14.2} to={17.3} exit={0.2}>
      <Center>
        <Fade at={14.3}><H size={120}>طيب… مين الصادق؟</H></Fade>
        <Fade at={16.0}><H size={150} style={{ color: C.red }}>ومين المسؤول؟</H></Fade>
      </Center>
    </Beat>
  </>
);
export const S00sfx: Sfx[] = [[0.05, "whoosh"], [2.5, "marker"], [3.5, "whoosh"], [4.2, "counter", 0.5], [5.6, "pop"], [6.3, "pop"], [7.0, "pop"], [8.0, "marker"], [9.2, "whoosh"], [11.6, "whoosh"], [14.3, "pop"], [16.0, "boom", 0.8]];

const Half: React.FC<{ at: number; bg: string; label: string; text: string }> = ({ at, bg, label, text }) => {
  const p = useIn(at, 18, 120);
  const t = useT();
  return (
    <div style={{ flex: t >= at ? 1 : 0.0001, background: bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: `translateY(${(1 - p) * 1080}px)`, overflow: "hidden" }}>
      <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 48, color: "rgba(255,255,255,.7)" }}>{label}</div>
      <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 120, color: C.white, direction: "rtl" }}>{text}</div>
    </div>
  );
};

/* ───────────── title bumper between 00 and 01 ───────────── */
export const Title: React.FC = () => {
  const t = useT();
  const p = useIn(0.1, 18, 120);
  return (
    <AbsoluteFill style={{ background: C.ink, alignItems: "center", justifyContent: "center", direction: "rtl", opacity: 1 - ramp(t, 2.3, 2.6) }}>
      <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 40, color: C.gold, opacity: p, letterSpacing: 2 }}>الحلقة ١</div>
      <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 140, color: C.paper, transform: `scale(${0.9 + 0.1 * p})`, opacity: p }}>سمعة الممرضات</div>
      <div style={{ height: 8, width: 700 * ramp(t, 0.5, 1.1), background: C.red, borderRadius: 4, marginTop: 10 }} />
    </AbsoluteFill>
  );
};
export const TitleSfx: Sfx[] = [[0.1, "boom", 0.9], [0.5, "marker"]];

/* ───────────── 01 profession ───────────── */
export const S01: React.FC = () => (
  <>
    <Chip n="١" label="المهنة" />
    <Beat from={0} to={9.4}>
      <Center style={{ top: -60 }}>
        <Fade at={0.1}><div style={{ fontFamily: F.kufi, fontSize: 260, fontWeight: 700, color: C.ink, lineHeight: 1 }}><Count at={0.1} to={1400} dur={1.5} /></div></Fade>
        <Fade at={1.2}><H size={60} style={{ color: C.mute }}>سنة</H></Fade>
        <Fade at={2.2}><H size={96}>رُفيدة الأسلمية</H></Fade>
        <Fade at={3.8}><H size={50} style={{ color: C.mute }}>تداوي الجرحى في خيمة جنب المسجد النبوي</H></Fade>
        <Fade at={7.4}><H size={72}><Mark at={7.8} color={C.teal}>أول ممرضة في الإسلام</Mark></H></Fade>
      </Center>
    </Beat>
    <Beat from={9.6} to={14.3}>
      <Card at={9.6} x={180} y={150} w={760} h={460} rot={2} pad={12} tape><Clip src="clips/honored.mp4" at={9.6} len={12} /></Card>
      <AbsoluteFill style={{ width: "auto", height: "auto", left: 1010, right: 110, top: 220, direction: "rtl" }}>
        <Fade at={9.8}><H size={110}>المهنة <Mark at={10.3} color={C.teal}>شريفة</Mark></H></Fade>
        <Fade at={11.1}><H size={80} style={{ color: C.teal }}>وفيها أجر</H></Fade>
      </AbsoluteFill>
      <Fade at={12.2} style={{ position: "absolute", left: 180, right: 110, top: 760, textAlign: "center" }}><H size={84}>طيب… من وين جات <Mark at={13.5}>السمعة؟</Mark></H></Fade>
    </Beat>
  </>
);
export const S01sfx: Sfx[] = [[0.1, "counter", 0.6], [2.2, "pop"], [7.8, "marker"], [9.6, "whoosh"], [10.3, "marker"], [12.2, "pop"], [13.5, "marker"]];

/* ───────────── 02 where the reputation comes from ───────────── */
const Slot: React.FC<{ n: string; at: number; text: string; x: number; on: boolean }> = ({ n, at, text, x, on }) => {
  const p = useIn(at, 14, 160);
  const t = useT();
  const lit = t >= at;
  return (
    <div style={{ position: "absolute", top: 150, left: x, width: 520, display: "flex", alignItems: "center", gap: 16, direction: "rtl", opacity: lit ? 1 : 0.35, transform: `scale(${lit ? 0.9 + 0.1 * p : 0.9})` }}>
      <div style={{ width: 64, height: 64, borderRadius: 32, background: lit && on ? C.red : C.ink, color: C.white, fontFamily: F.kufi, fontSize: 38, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</div>
      <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 40, color: C.ink }}>{lit ? text : "…"}</div>
    </div>
  );
};

export const S02: React.FC = () => {
  const t = useT();
  return (
    <>
      <Chip n="٢" label="السمعة" />
      <Beat from={0} to={12.9}>
        <Slot n="١" at={1.3} text="اختلاط ودوام ليلي" x={1300} on={t < 3.8} />
        <Slot n="٢" at={3.8} text="المسلسلات" x={760} on={t < 7.1} />
        <Slot n="٣" at={7.1} text="السوشيال ميديا" x={200} on />
        <Beat from={0.1} to={3.7}>
          <Center style={{ top: 60 }}>
            <Fade at={0.1}><H size={110}>ثلاث أشياء</H></Fade>
            <Fade at={1.4}><H size={70} style={{ color: C.mute }}>اختلاط… ودوامات طويلة بالليل 🌙</H></Fade>
          </Center>
        </Beat>
        <Beat from={3.8} to={7.0}>
          <Card at={3.8} x={1060} y={260} w={410} h={730} rot={-2} pad={10} tape><Clip src="clips/drama.mp4" at={3.8} len={10} /></Card>
          <AbsoluteFill style={{ width: "auto", height: "auto", left: 120, right: 920, top: 420, direction: "rtl" }}>
            <Fade at={4.4}><H size={64} style={{ color: C.mute }}>الممرضة في المسلسل:</H></Fade>
            <Fade at={5.6}><H size={86}><Mark at={5.9}>قصة حب</Mark> مع الدكتور</H></Fade>
          </AbsoluteFill>
        </Beat>
        <Beat from={7.1} to={12.9}>
          <Card at={7.2} x={1090} y={260} w={410} h={730} rot={2.5} pad={10} tape><Clip src="clips/dance.mp4" at={7.2} len={9.2} /></Card>
          <AbsoluteFill style={{ width: "auto", height: "auto", left: 200, right: 940, top: 330, direction: "rtl" }}>
            <Fade at={7.2}><H size={110} style={{ color: C.red }}>والأقوى!</H></Fade>
            <Fade at={9.6}><H size={64}>مقطع رقص بالسكراب…</H></Fade>
            <Fade at={11.4}><H size={64}>ينتشر بـ<span style={{ color: C.red }}><Count at={11.4} to={2211960} dur={1.2} /></span> مشاهدة</H></Fade>
          </AbsoluteFill>
        </Beat>
      </Beat>
      <Beat from={13.0} to={16.7}>
        <Card at={13.0} x={200} y={200} w={840} h={500} rot={-1.5} pad={12}><Clip src="clips/honored.mp4" at={13.0} len={12} filter="grayscale(.85) contrast(1.05)" /></Card>
        <AbsoluteFill style={{ width: "auto", height: "auto", left: 1110, right: 110, top: 300, direction: "rtl" }}>
          <Fade at={13.0}><H size={100}>وآلاف…</H></Fade>
          <Fade at={13.8}><H size={76}>يشتغلون بصمت</H></Fade>
          <Fade at={15.4}><H size={56} style={{ color: C.mute }}>ما أحد يصورهم</H></Fade>
        </AbsoluteFill>
      </Beat>
      <Beat from={16.8} to={20.0}>
        <Center>
          <Fade at={16.9}><H size={60} style={{ color: C.mute }}>السؤال الصريح:</H></Fade>
          <Fade at={18.2}><H size={130}>هل فيه <Mark at={18.9}>تجاوزات</Mark> فعلاً؟</H></Fade>
        </Center>
      </Beat>
    </>
  );
};
export const S02sfx: Sfx[] = [[0.1, "pop"], [1.3, "pop"], [3.8, "whoosh"], [5.9, "marker"], [7.1, "boom", 0.6], [7.2, "whoosh"], [11.4, "counter", 0.5], [13.0, "whoosh"], [16.9, "pop"], [18.9, "marker"]];

/* ───────────── 03 violations ───────────── */
export const S03: React.FC = () => (
  <>
    <Chip n="٣" label="التجاوزات" />
    <Beat from={0} to={1.8}><Stamp at={0.2} text="نعم، فيه." x={960} y={540} size={170} rot={-6} /></Beat>
    <Beat from={1.9} to={9.9}>
      <Card at={1.9} x={170} y={150} w={430} h={770} rot={-2} pad={10} tape><Clip src="clips/scrubad.mp4" at={1.9} len={9.6} /></Card>
      <AbsoluteFill style={{ width: "auto", height: "auto", left: 700, right: 120, top: 180 }}>
        <H size={58} style={{ color: C.mute, marginBottom: 10 }}>في اللبس:</H>
        <Item at={2.0} text="سكراب ضيق يحدد الجسم" />
        <Item at={4.0} text="طرحة شفافة… أو طايحة" />
        <Item at={5.9} text="مكياج وعطور" />
        <Item at={7.2} text="معطف مفتوح… أو ما ينلبس" />
      </AbsoluteFill>
    </Beat>
    <Beat from={10.0} to={15.4}>
      <Tweet at={10.0} x={980} y={170} w={830} rot={1.5} {...tw.q_wife} countAt={10.6} />
      <AbsoluteFill style={{ width: "auto", height: "auto", left: 150, right: 1000, top: 200 }}>
        <H size={58} style={{ color: C.mute, marginBottom: 10 }}>وفي التعامل:</H>
        <Item at={11.2} text="مزح زايد" />
        <Item at={12.1} text="خصوصية" />
        <Item at={13.1} text="كلام لين ما له علاقة بالشغل" size={46} />
      </AbsoluteFill>
    </Beat>
    <Beat from={15.5} to={18.9}>
      <Dots at={15.5} redAt={16.9} />
      <AbsoluteFill style={{ width: "auto", height: "auto", left: 1000, right: 120, top: 360, direction: "rtl" }}>
        <Fade at={15.6}><H size={92}>مو الأغلبية…</H></Fade>
        <Fade at={16.9}><H size={64} style={{ color: C.red }}>بس كافي يخرب سمعة الباقيات</H></Fade>
      </AbsoluteFill>
    </Beat>
  </>
);
export const S03sfx: Sfx[] = [[0.2, "stamp", 1], [1.9, "whoosh"], [2.0, "pop"], [4.0, "pop"], [5.9, "pop"], [7.2, "pop"], [10.0, "whoosh"], [10.6, "counter", 0.4], [11.2, "pop"], [12.1, "pop"], [13.1, "pop"], [15.6, "pop"], [16.9, "boom", 0.5]];

/** 100 people as dots: a few red ones, and then the red spreads to everyone's reputation. */
export const Dots: React.FC<{ at: number; redAt: number }> = ({ at, redAt }) => {
  const t = useT();
  const reds = new Set([7, 23, 48, 61, 86]);
  return (
    <div style={{ position: "absolute", left: 160, top: 250, width: 700, display: "flex", flexWrap: "wrap", gap: 18 }}>
      {Array.from({ length: 100 }).map((_, i) => {
        const shown = ramp(t, at + i * 0.008, at + i * 0.008 + 0.2);
        const spread = ramp(t, redAt + (i % 10) * 0.05, redAt + (i % 10) * 0.05 + 0.5);
        const bad = reds.has(i);
        const color = bad ? C.red : `rgb(${14 + 180 * spread * 0.6},${124 - 60 * spread},${123 - 60 * spread})`;
        return <div key={i} style={{ width: 52, height: 52, borderRadius: 26, background: color, opacity: shown * (bad ? 1 : 1 - spread * 0.45), transform: `scale(${shown})` }} />;
      })}
    </div>
  );
};

/* ───────────── 03b who designed the scrub ───────────── */
const Tag: React.FC<{ at: number; text: string; x: number; y: number; rot?: number }> = ({ at, text, x, y, rot = -4 }) => {
  const p = useIn(at, 10, 220);
  const t = useT();
  if (t < at) return null;
  return <div style={{ position: "absolute", left: x, top: y, transform: `rotate(${rot}deg) scale(${0.3 + 0.7 * p})`, background: C.red, color: C.white, fontFamily: "Tajawal", fontWeight: 800, fontSize: 64, padding: "6px 30px", borderRadius: 14, boxShadow: "0 12px 30px rgba(0,0,0,.25)", direction: "ltr" }}>{text}</div>;
};

const Shop: React.FC<{ at: number }> = ({ at }) => {
  const imgs = ["img/whitecross-tailored.jpg", "img/scrubjoy-fitted.jpg", "img/amazon-slimfit.jpg", "img/dolan-highwaist.jpg"];
  return (
    <Card at={at} x={110} y={120} w={1250} h={860} rot={0} pad={0} style={{ overflow: "hidden" }}>
      <div style={{ height: 70, background: "#ECE8E2", display: "flex", alignItems: "center", gap: 12, padding: "0 24px", direction: "ltr" }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => <div key={c} style={{ width: 18, height: 18, borderRadius: 9, background: c }} />)}
        <div style={{ marginLeft: 20, flex: 1, height: 40, borderRadius: 20, background: C.white, fontFamily: "Tajawal", fontSize: 24, color: C.mute, display: "flex", alignItems: "center", padding: "0 20px" }}>
          <span style={{ filter: "blur(8px)" }}>www.scrubs-brand.com</span>/women/scrubs
        </div>
      </div>
      <div style={{ display: "flex", gap: 20, padding: 24, direction: "ltr" }}>
        {imgs.map((s, i) => (
          <Fade key={s} at={at + 0.25 + i * 0.25} style={{ flex: 1 }}>
            <div style={{ height: 600, borderRadius: 14, overflow: "hidden", background: "#fff" }}><Photo src={s} at={at} fit="contain" zoom={0.05} /></div>
            <div style={{ fontFamily: "Tajawal", fontWeight: 800, fontSize: 26, marginTop: 12, filter: "blur(7px)" }}>BRAND NAME</div>
            <div style={{ fontFamily: "Tajawal", fontWeight: 500, fontSize: 22, color: C.mute }}>Women’s Jogger Pant</div>
          </Fade>
        ))}
      </div>
    </Card>
  );
};

export const S03b: React.FC = () => (
  <>
    <Chip n="٤" label="السكراب" />
    <Beat from={0} to={4.6}>
      <Card at={0.1} x={1240} y={140} w={430} h={770} rot={2} pad={10} tape><Clip src="clips/scrubtrend.mp4" at={0.1} len={8.2} /></Card>
      <AbsoluteFill style={{ width: "auto", height: "auto", left: 160, right: 760, top: 330, direction: "rtl" }}>
        <Fade at={0.3}><H size={64} style={{ color: C.mute }}>سؤال ما أحد ينتبه له:</H></Fade>
        <Fade at={2.4}><H size={110}>السكراب هذا…</H></Fade>
        <Fade at={3.6}><H size={130}><Mark at={3.9}>مين صممه؟</Mark></H></Fade>
      </AbsoluteFill>
    </Beat>
    <Beat from={4.7} to={12.5}>
      <Shop at={4.8} />
      <Tag at={8.2} text="Slim Fit" x={1430} y={260} rot={-5} />
      <Tag at={9.0} text="Tailored" x={1470} y={440} rot={3} />
      <Tag at={9.6} text="Fitted" x={1440} y={620} rot={-3} />
      <Fade at={10.5} style={{ position: "absolute", left: 1400, right: 60, top: 800, direction: "rtl" }}><H size={50}>قصّة مخصّرة<br />وقماش يلصق</H></Fade>
    </Beat>
    <Beat from={12.6} to={18.1}>
      <Compare at={12.7} />
    </Beat>
    <Beat from={18.2} to={22.6}>
      <AbsoluteFill style={{ width: "auto", height: "auto", left: 300, right: 300, top: 250, direction: "rtl" }}>
        <Fade at={18.3}><H size={96} style={{ color: C.teal }}>والحل بسيط:</H></Fade>
        <Item at={19.3} text="قصّة واسعة" icon="✓" color={C.teal} size={64} />
        <Item at={20.2} text="أو مقاس أكبر" icon="✓" color={C.teal} size={64} />
        <Item at={21.4} text="وقماش ما يلصق" icon="✓" color={C.teal} size={64} />
      </AbsoluteFill>
    </Beat>
  </>
);
export const S03bsfx: Sfx[] = [[0.1, "whoosh"], [2.4, "pop"], [3.9, "marker"], [4.8, "whoosh"], [8.2, "stamp", 0.7], [9.0, "stamp", 0.7], [9.6, "stamp", 0.7], [10.5, "pop"], [12.7, "whoosh"], [14.9, "pop"], [16.1, "boom", 0.6], [18.3, "pop"], [19.3, "pop"], [20.2, "pop"], [21.4, "pop"]];

const Compare: React.FC<{ at: number }> = ({ at }) => (
  <>
    <Fade at={at} style={{ position: "absolute", top: 60, left: 0, right: 0, textAlign: "center" }}><H size={64}>نفس الشركة، ونفس الشغل…</H></Fade>
    <Card at={at + 2.2} x={1010} y={190} w={640} h={760} rot={1.5} pad={14}>
      <div style={{ height: 620, borderRadius: 14, overflow: "hidden" }}><Photo src="img/men-allheart-unisex.jpg" at={at} fit="contain" /></div>
      <H size={56} style={{ textAlign: "center", marginTop: 8 }}>الرجالي: <span style={{ color: C.teal }}>واسع</span></H>
    </Card>
    <Card at={at + 3.4} x={270} y={190} w={640} h={760} rot={-1.5} pad={14}>
      <div style={{ height: 620, borderRadius: 14, overflow: "hidden" }}><Photo src="img/figs-zamora-slim.jpg" at={at + 3.4} fit="cover" zoom={0.25} origin="50% 30%" /></div>
      <H size={56} style={{ textAlign: "center", marginTop: 8 }}>النسائي: <Mark at={at + 4.0}>مفصّل</Mark></H>
    </Card>
  </>
);

/* ───────────── 04 the MOH rules ───────────── */
export const S04: React.FC = () => (
  <>
    <Chip n="٥" label="النظام" />
    <Beat from={0} to={4.5}>
      <Tweet at={0.1} x={540} y={200} w={840} rot={-1} {...tw.moh_rules} countAt={0.7} />
      <Fade at={1.8} style={{ position: "absolute", left: 0, right: 0, top: 820, textAlign: "center" }}><H size={60}>أكثر من <span style={{ color: C.red }}>١٠ ملايين</span> مشاهدة</H></Fade>
    </Beat>
    <Beat from={4.6} to={14.7}>
      <Card at={4.6} x={300} y={170} w={1320} h={640} rot={-0.6} pad={60} tape>
        <div style={{ direction: "rtl" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: `3px solid ${C.ink}`, paddingBottom: 18, marginBottom: 20 }}>
            <H size={60}>ضوابط الزي في القطاع الصحي</H>
            <H size={34} style={{ color: C.mute }}>وزارة الصحة · ٢٠٢٤</H>
          </div>
          <Item at={4.7} text="غطاء رأس غير شفاف طول الدوام" icon="١" color={C.ink} size={52} />
          <Item at={7.5} text="لبس واسع وغير شفاف لين الكعب" icon="٢" color={C.ink} size={52} />
          <Item at={10.2} text="بلا مبالغة في المكياج والعطور" icon="٣" color={C.ink} size={52} />
          <Item at={12.6} text="معطف طبي لين الركبة" icon="٤" color={C.ink} size={52} />
        </div>
      </Card>
      <Stamp at={13.9} text="مُعتمد" x={1480} y={760} size={90} rot={-12} />
    </Beat>
    <Beat from={14.8} to={17.7}>
      <Center style={{ top: -220 }}>
        <Fade at={14.9}><H size={80} style={{ color: C.mute }}>مو رأي ديني بس…</H></Fade>
      </Center>
      <Center>
        <Stamp at={16.9} text="هذا نظام!" x={960} y={620} size={150} rot={-4} />
      </Center>
    </Beat>
    <Beat from={17.8} to={20.7}>
      <AbsoluteFill style={{ width: "auto", height: "auto", left: 980, right: 110, top: 320, direction: "rtl" }}>
        <Fade at={18.5}><H size={110}>مين يطبقه؟</H></Fade>
        <Fade at={19.6}><H size={110} style={{ color: C.red }}>ومين يراقب؟</H></Fade>
      </AbsoluteFill>
      <Reply at={18.0} x={150} y={300} name={rp.apply_firmly.name} text={rp.apply_firmly.text} rot={-2} />
      <Reply at={18.7} x={190} y={520} name={rp.should_be_auto.name} text={rp.should_be_auto.text} w={640} rot={1.5} />
    </Beat>
  </>
);
export const S04sfx: Sfx[] = [[0.1, "whoosh"], [0.7, "counter", 0.6], [4.6, "whoosh"], [4.7, "stamp", 0.5], [7.5, "stamp", 0.5], [10.2, "stamp", 0.5], [12.6, "stamp", 0.5], [13.9, "stamp", 0.9], [14.9, "pop"], [16.9, "boom", 0.8], [16.9, "stamp", 0.9], [18.0, "pop"], [18.7, "pop"]];

/* ───────────── 05 the shariah ───────────── */
export const S05: React.FC = () => (
  <>
    <Chip n="٦" label="الشرع" />
    <Beat from={0} to={2.2}><Center><Line at={0.1} text="والشرع قبل النظام." size={120} /></Center></Beat>
    <Beat from={2.3} to={9.6}>
      <Center>
        <Fade at={2.4}><H size={60} style={{ color: C.mute }}>الفقهاء متفقين:</H></Fade>
        <Fade at={3.9}><H size={104}>المرأة <Mark at={4.7} color={C.teal}>تستر بدنها</Mark></H></Fade>
        <Fade at={5.8}><H size={60}>عن غير المحارم</H></Fade>
        <Fade at={7.3}><H size={44} style={{ color: C.mute, marginTop: 30 }}>(والخلاف بس في الوجه والكفين)</H></Fade>
      </Center>
    </Beat>
    <Beat from={9.7} to={15.6}>
      <Center>
        <Fade at={9.9}><H size={60} style={{ color: C.mute }}>والستر إن اللبس:</H></Fade>
        <div style={{ display: "flex", gap: 60, direction: "rtl", marginTop: 30 }}>
          <Fade at={11.2}><Pill>ما يصف</Pill></Fade>
          <Fade at={11.9}><Pill>ولا يشف</Pill></Fade>
          <Fade at={13.0}><Pill red>حتى وقت الحركة</Pill></Fade>
        </div>
        <Fade at={14.2}><H size={50} style={{ color: C.mute, marginTop: 40 }}>لما تنحني… أو تركض</H></Fade>
      </Center>
    </Beat>
    <Beat from={15.8} to={20.0}><Verse at={15.8} text="﴿وَلَا يُبْدِينَ زِينَتَهُنَّ إِلَّا مَا ظَهَرَ مِنْهَا﴾" ref_="سورة النور · ٣١" /></Beat>
  </>
);
export const S05sfx: Sfx[] = [[0.1, "pop"], [2.4, "pop"], [4.7, "marker"], [11.2, "pop"], [11.9, "pop"], [13.0, "stamp", 0.6], [15.8, "whoosh", 0.5]];

const Pill: React.FC<{ children: React.ReactNode; red?: boolean }> = ({ children, red }) => (
  <div style={{ background: red ? C.red : C.ink, color: C.white, fontFamily: F.ui, fontWeight: 800, fontSize: 70, padding: "16px 44px", borderRadius: 60 }}>{children}</div>
);

/* ───────────── 06 objections ───────────── */
const QA: React.FC<{ n: string; q: string; qAt: number; children: React.ReactNode }> = ({ n, q, qAt, children }) => (
  <>
    <Card at={qAt} x={210} y={150} w={1500} rot={-1} pad={36} bg={C.ink}>
      <div style={{ direction: "rtl", display: "flex", alignItems: "center", gap: 28 }}>
        <div style={{ fontFamily: F.kufi, fontSize: 40, color: C.gold, whiteSpace: "nowrap" }}>اعتراض {n}/٥</div>
        <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 76, color: C.white }}>«{q}»</div>
      </div>
    </Card>
    <AbsoluteFill style={{ width: "auto", height: "auto", top: 470, left: 200, right: 200, direction: "rtl", textAlign: "center" }}>{children}</AbsoluteFill>
  </>
);

export const S06a: React.FC = () => (
  <>
    <Chip n="٧" label="الاعتراضات" />
    <Beat from={0} to={7.0}>
      <QA n="١" q="اللبس الواسع يعيق الشغل؟" qAt={0.1}>
        <Fade at={2.2}><H size={76}>آلاف الطبيبات يشتغلون بلبس محتشم</H></Fade>
        <Fade at={4.6}><H size={60} style={{ color: C.mute }}>في الطوارئ والعمليات…</H></Fade>
        <Fade at={6.2}><H size={84} style={{ color: C.teal }}>وما تعطل شي.</H></Fade>
      </QA>
    </Beat>
  </>
);
export const S06asfx: Sfx[] = [[0.1, "whoosh"], [2.2, "pop"], [6.2, "pop"]];

export const S06c: React.FC = () => (
  <>
    <Chip n="٧" label="الاعتراضات" still />
    <Beat from={0.1} to={5.8}>
      <QA n="٣" q="حرية شخصية؟" qAt={0.3}>
        <Fade at={1.3}><H size={72}>في مكان العمل فيه <Mark at={2.4} color={C.teal}>نظام وقعتي عليه</Mark></H></Fade>
        <Fade at={3.7}><H size={72}>وفوقه <Mark at={4.5}>حكم شرعي</Mark> مو اختياري</H></Fade>
      </QA>
    </Beat>
    <Beat from={5.9} to={12.7}>
      <QA n="٤" q="المشكلة في عين الرجال؟" qAt={6.0}>
        <Fade at={8.1}><H size={72}>صح… والرجل مأمور <Mark at={9.1} color={C.teal}>يغض بصره</Mark></H></Fade>
        <Fade at={10.1}><H size={84}>بس مسؤوليته… <Mark at={11.5}>ما تلغي مسؤوليتك</Mark></H></Fade>
      </QA>
    </Beat>
    <Beat from={12.8} to={18.6}>
      <QA n="٥" q="الزمالة تحتاج تواصل؟" qAt={12.9}>
        <Fade at={14.6}><H size={80}>أكيد، بس فيه فرق…</H></Fade>
        <div style={{ display: "flex", justifyContent: "center", gap: 50, marginTop: 30 }}>
          <Fade at={16.0}><Pill>كلام الشغل</Pill></Fade>
          <Fade at={17.0}><Pill red>كلام يفتح أبواب</Pill></Fade>
        </div>
      </QA>
    </Beat>
    <Beat from={18.7} to={23.0}><Verse at={18.7} text="﴿فَلَا تَخْضَعْنَ بِالْقَوْلِ فَيَطْمَعَ الَّذِي فِي قَلْبِهِ مَرَضٌ﴾" ref_="سورة الأحزاب · ٣٢" /></Beat>
  </>
);
export const S06csfx: Sfx[] = [[0.3, "whoosh"], [2.4, "marker"], [4.5, "marker"], [6.0, "whoosh"], [9.1, "marker"], [11.5, "marker"], [12.9, "whoosh"], [16.0, "pop"], [17.0, "pop"], [18.7, "whoosh", 0.5]];

/* ───────────── 07 who is responsible ───────────── */
const Who: React.FC<{ at: number; x: number; title: string; sub: string; dimAt: number }> = ({ at, x, title, sub, dimAt }) => {
  const t = useT();
  const d = ramp(t, dimAt, dimAt + 0.5);
  return (
    <Card at={at} x={x} y={300 + d * 420} w={460} rot={(x % 3) - 1} pad={36} style={{ opacity: 1 - d * 0.6 }}>
      <div style={{ direction: "rtl", textAlign: "center" }}>
        <H size={64}>{title}</H>
        <H size={40} style={{ color: C.mute }}>{sub}</H>
      </div>
    </Card>
  );
};

export const S07: React.FC = () => (
  <>
    <Chip n="٨" label="المسؤول" />
    <Beat from={0} to={10.1}>
      <Fade at={0.4} style={{ position: "absolute", top: 120, left: 0, right: 0, textAlign: "center" }}><H size={100}>مين المسؤول؟</H></Fade>
      <Who at={2.1} x={1300} title="الإدارة" sub="اللي ما تطبق" dimAt={7.4} />
      <Who at={3.6} x={730} title="المجتمع" sub="اللي يعمم" dimAt={7.4} />
      <Who at={5.3} x={160} title="الرجل" sub="اللي ما يغض بصره" dimAt={7.4} />
      <Fade at={7.4} style={{ position: "absolute", top: 330, left: 0, right: 0, textAlign: "center" }}><H size={70} style={{ color: C.mute }}>بس أولهم…</H></Fade>
      <Stamp at={8.8} text="المرأة نفسها" x={960} y={560} size={150} rot={-3} />
    </Beat>
    <Beat from={10.2} to={14.2}>
      <Center>
        <Fade at={10.3}><H size={90}>هي اللي تختار <Mark at={11.0} color={C.teal}>وش تلبس</Mark></H></Fade>
        <Fade at={11.8}><H size={90}>وهي اللي ترسم <Mark at={12.6} color={C.teal}>الحدود</Mark></H></Fade>
        <Fade at={13.2}><H size={60} style={{ color: C.mute }}>من أول يوم.</H></Fade>
      </Center>
    </Beat>
  </>
);
export const S07sfx: Sfx[] = [[0.4, "pop"], [2.1, "pop"], [3.6, "pop"], [5.3, "pop"], [7.4, "whoosh", 0.5], [8.8, "boom", 0.9], [8.8, "stamp", 1], [11.0, "marker"], [12.6, "marker"]];

/* ───────────── 08 the mirror ───────────── */
const MirrorQ: React.FC<{ from: number; to: number; children: React.ReactNode; size?: number }> = ({ from, to, children, size = 64 }) => (
  <Beat from={from} to={to} exit={0.4}>
    <Center><Fade at={from}><div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: size, color: C.paper, maxWidth: 640, lineHeight: 1.45, textShadow: "0 4px 20px rgba(0,0,0,.5)" }}>{children}</div></Fade></Center>
  </Beat>
);

export const S08: React.FC = () => {
  const t = useT();
  const glow = 0.5 + 0.5 * Math.sin(t * 1.3);
  const open = ramp(t, 0.2, 2.2);
  return (
    <AbsoluteFill style={{ background: C.night }}>
      <Center>
        <div style={{ width: 720, height: 960, borderRadius: "50% / 42%", border: `16px solid ${C.gold}`, boxShadow: `0 0 ${60 + 40 * glow}px rgba(184,137,43,.35), inset 0 0 120px rgba(255,255,255,${0.06 + 0.05 * glow})`, background: "radial-gradient(ellipse at 40% 30%, #3a4752 0%, #1b232a 60%, #121619 100%)", opacity: open, transform: `scale(${0.9 + 0.1 * open})` }} />
      </Center>
      <MirrorQ from={0.15} to={5.9} size={56}>فيا بنت… قبل لا تطلعين للدوام<br />وقفي قدام المراية… دقيقة.</MirrorQ>
      <MirrorQ from={6.2} to={8.3}>لبسك هذا…<br />يرضي ربك؟</MirrorQ>
      <MirrorQ from={8.4} to={10.5}>يوافق النظام<br />اللي وقعتي عليه؟</MirrorQ>
      <MirrorQ from={10.56} to={13.8}>لو انحنيتي، أو ركضتي في الطوارئ…<br />يستر؟</MirrorQ>
      <MirrorQ from={13.84} to={16.7}>وطريقتك مع زملائك…<br />فيها حدود واضحة؟</MirrorQ>
      <Beat from={16.79} to={23.5} exit={0.8}>
        <Center><Fade at={16.79}><div style={{ fontFamily: F.kufi, fontSize: 70, color: C.paper, lineHeight: 1.5 }}>لأن سمعتك…</div></Fade>
          <Fade at={18.0}><div style={{ fontFamily: F.kufi, fontSize: 64, color: C.gold, lineHeight: 1.5, maxWidth: 600 }}>ما يحميها<br />أحد غيرك</div></Fade></Center>
      </Beat>
    </AbsoluteFill>
  );
};
export const S08sfx: Sfx[] = [[0.15, "whoosh", 0.4], [18.0, "boom", 0.6]];
