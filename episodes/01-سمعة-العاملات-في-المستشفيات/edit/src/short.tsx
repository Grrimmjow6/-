// Native 9:16 versions of sections 00, 03b and 06k for the Short, plus word-synced captions.
// Beat times match the 16:9 scenes so their sound effects line up unchanged.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Beat, C, Card, Clip, F, Item, Mark, Photo, Reply, Stamp, Tweet, ramp, useIn, useT } from "./kit";
import { Balance, Lens, Patients, Priorities, Scrub, Sticker } from "./cutouts";
import type { Sfx } from "./scenes";
import social from "../../assets/social.json";
import words from "../../voice/words.json";
import aligned from "../../assets/captions.json";

const tw = social.tweets;
const rp = social.replies;

const H: React.FC<{ children: React.ReactNode; size?: number; style?: React.CSSProperties }> = ({ children, size = 96, style }) => (
  <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: size, color: C.ink, lineHeight: 1.3, direction: "rtl", textAlign: "center", ...style }}>{children}</div>
);
const Fade: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => {
  const p = useIn(at, 16, 150);
  const t = useT();
  if (t < at - 0.05) return null;
  return <div style={{ opacity: p, transform: `translateY(${(1 - p) * 30}px)`, ...style }}>{children}</div>;
};
const Row: React.FC<{ top: number; children: React.ReactNode }> = ({ top, children }) => (
  <div style={{ position: "absolute", top, left: 50, right: 50 }}>{children}</div>
);

/* ───────────── 00 hook ───────────── */
const VHalf: React.FC<{ at: number; bg: string; label: string; text: string }> = ({ at, bg, label, text }) => {
  const p = useIn(at, 18, 120);
  const t = useT();
  return (
    <div style={{ flex: t >= at ? 1 : 0.0001, background: bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: `translateX(${(1 - p) * 1080}px)`, overflow: "hidden" }}>
      <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 52, color: "rgba(255,255,255,.7)" }}>{label}</div>
      <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 130, color: C.white, direction: "rtl" }}>{text}</div>
    </div>
  );
};

export const V00: React.FC = () => (
  <>
    <Beat from={0} to={3.35}>
      <Card at={0} x={200} y={200} w={680} h={900} rot={-2} pad={12} tape><Clip src="clips/noha.mp4" at={0} len={8} /></Card>
      <Sticker at={0.9} x={900} y={240} size={190} rot={10}>💍</Sticker>
      <Stamp at={2.5} text="ما تكون ممرضة!" x={540} y={1190} size={90} rot={-5} />
    </Beat>
    <Beat from={3.4} to={9.0}>
      <Tweet at={3.5} x={50} y={190} w={980} rot={-1.5} {...tw.q_marry} countAt={4.2} />
      <Reply at={5.6} x={420} y={700} name={rp.marry_no_doctor.name} text={rp.marry_no_doctor.text} w={600} rot={2} />
      <Reply at={6.3} x={90} y={850} name={rp.marry_NO.name} text={rp.marry_NO.text} w={320} rot={-3} accent={C.red} />
      <Reply at={7.0} x={360} y={1000} name={rp.marry_respect.name} text={rp.marry_respect.text} w={640} rot={1} />
    </Beat>
    <Beat from={9.1} to={14.1}>
      <AbsoluteFill style={{ flexDirection: "column" }}>
        <VHalf at={9.2} bg={C.teal} label="ناس تقول" text="ظلم وتعميم" />
        <VHalf at={11.6} bg={C.ink} label="وناس تقول" text="لا دخان بلا نار" />
      </AbsoluteFill>
      <Sticker at={9.8} x={880} y={760} size={180} rot={8}>⚖️</Sticker>
      <Sticker at={12.4} x={200} y={1280} size={180} rot={-8}>🔥</Sticker>
    </Beat>
    <Beat from={14.2} to={17.3} exit={0.2}>
      <Row top={420}>
        <Fade at={14.3}><H size={110}>طيب…<br />مين الصادق؟</H></Fade>
        <Fade at={16.0}><H size={140} style={{ color: C.red, marginTop: 30 }}>ومين<br />المسؤول؟</H></Fade>
      </Row>
      <Sticker at={14.4} x={190} y={300} size={200} rot={-8}>🤔</Sticker>
      <Sticker at={16.0} x={880} y={1140} size={180} rot={10}>👆</Sticker>
    </Beat>
  </>
);
export const V00sfx: Sfx[] = [[0.05, "whoosh"], [0.9, "pop", 0.3], [2.5, "stamp", 0.8], [3.5, "whoosh"], [4.2, "counter", 0.5], [5.6, "pop"], [6.3, "pop"], [7.0, "pop"], [9.2, "whoosh"], [9.8, "pop", 0.3], [11.6, "whoosh"], [12.4, "pop", 0.3], [14.3, "pop"], [16.0, "boom", 0.8]];

/* ───────────── 03b who designed the scrub ───────────── */
const Tag: React.FC<{ at: number; text: string; x: number; y: number; rot?: number }> = ({ at, text, x, y, rot = -4 }) => {
  const p = useIn(at, 10, 220);
  const t = useT();
  if (t < at) return null;
  return <div style={{ position: "absolute", left: x, top: y, transform: `rotate(${rot}deg) scale(${0.3 + 0.7 * p})`, background: C.red, color: C.white, fontFamily: F.ui, fontWeight: 800, fontSize: 76, padding: "6px 34px", borderRadius: 16, boxShadow: "0 12px 30px rgba(0,0,0,.25)", direction: "ltr" }}>{text}</div>;
};

const VShop: React.FC<{ at: number }> = ({ at }) => {
  const imgs = ["img/whitecross-tailored.jpg", "img/scrubjoy-fitted.jpg", "img/amazon-slimfit.jpg", "img/dolan-highwaist.jpg"];
  return (
    <Card at={at} x={50} y={170} w={980} h={1080} pad={0} style={{ overflow: "hidden" }}>
      <div style={{ height: 76, background: "#ECE8E2", display: "flex", alignItems: "center", gap: 12, padding: "0 24px", direction: "ltr" }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => <div key={c} style={{ width: 20, height: 20, borderRadius: 10, background: c }} />)}
        <div style={{ marginLeft: 16, flex: 1, height: 44, borderRadius: 22, background: C.white, fontFamily: F.ui, fontSize: 26, color: C.mute, display: "flex", alignItems: "center", padding: "0 20px" }}>
          <span style={{ filter: "blur(8px)" }}>scrubs-brand.com</span>/women
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, padding: 22, direction: "ltr" }}>
        {imgs.map((s, i) => (
          <Fade key={s} at={at + 0.25 + i * 0.25}>
            <div style={{ height: 410, borderRadius: 14, overflow: "hidden", background: "#fff" }}><Photo src={s} at={at} fit="contain" zoom={0.05} /></div>
            <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 26, marginTop: 8, filter: "blur(7px)" }}>BRAND NAME</div>
            <div style={{ fontFamily: F.ui, fontWeight: 500, fontSize: 22, color: C.mute }}>Women’s Jogger Pant</div>
          </Fade>
        ))}
      </div>
    </Card>
  );
};

export const V03b: React.FC = () => (
  <>
    <Beat from={0} to={4.6}>
      <Card at={0.1} x={220} y={190} w={640} h={960} rot={2} pad={12} tape><Clip src="clips/scrubtrend.mp4" at={0.1} len={8.2} /></Card>
      <Sticker at={3.9} x={830} y={1080} size={200} rot={-18} label="مين صممه؟">✂️</Sticker>
    </Beat>
    <Beat from={4.7} to={12.5}>
      <VShop at={4.8} />
      <Tag at={8.2} text="Slim Fit" x={90} y={440} rot={-6} />
      <Tag at={9.0} text="Tailored" x={560} y={640} rot={4} />
      <Tag at={9.6} text="Fitted" x={180} y={960} rot={-3} />
    </Beat>
    <Beat from={12.6} to={18.1}>
      <Fade at={12.7} style={{ position: "absolute", top: 180, left: 40, right: 40 }}><H size={70}>نفس الشركة، ونفس الشغل…</H></Fade>
      <Card at={13.8} x={555} y={330} w={470} h={820} rot={1.5} pad={14}>
        <div style={{ height: 680, borderRadius: 14, overflow: "hidden" }}><Photo src="img/men-allheart-unisex.jpg" at={13.8} fit="contain" /></div>
        <H size={52} style={{ marginTop: 10 }}>الرجالي: <span style={{ color: C.teal }}>واسع</span></H>
      </Card>
      <Card at={16.1} x={55} y={330} w={470} h={820} rot={-1.5} pad={14}>
        <div style={{ height: 680, borderRadius: 14, overflow: "hidden" }}><Photo src="img/figs-zamora-slim.jpg" at={16.1} fit="cover" zoom={0.25} origin="50% 30%" /></div>
        <H size={52} style={{ marginTop: 10 }}>النسائي: <Mark at={16.7}>مفصّل</Mark></H>
      </Card>
    </Beat>
    <Beat from={18.2} to={22.6}>
      <Row top={260}>
        <Fade at={18.3}><H size={120} style={{ color: C.teal }}>والحل بسيط</H></Fade>
      </Row>
      <div style={{ position: "absolute", top: 520, left: 300, right: 90 }}>
        <Item at={19.3} text="قصّة واسعة" icon="✓" color={C.teal} size={72} />
        <Item at={20.2} text="أو مقاس أكبر" icon="✓" color={C.teal} size={72} />
        <Item at={21.4} text="وقماش ما يلصق" icon="✓" color={C.teal} size={72} />
      </div>
      <Sticker at={19.3} x={190} y={570} size={150}>👚</Sticker>
      <Sticker at={20.2} x={190} y={730} size={150} rot={20}>📏</Sticker>
      <Sticker at={21.4} x={190} y={890} size={150}>🧵</Sticker>
    </Beat>
  </>
);
export const V03bsfx: Sfx[] = [[0.1, "whoosh"], [3.9, "pop"], [4.8, "whoosh"], [8.2, "stamp", 0.7], [9.0, "stamp", 0.7], [9.6, "stamp", 0.7], [12.7, "whoosh"], [13.8, "pop"], [16.1, "boom", 0.6], [16.7, "marker"], [18.3, "pop"], [19.3, "pop"], [20.2, "pop"], [21.4, "pop"]];

/* ───────────── 06k "baggy and not sharp?" ───────────── */
export const V06k: React.FC = () => (
  <>
    <Beat from={0} to={2.85}>
      <Card at={0.05} x={50} y={170} w={980} rot={-1} pad={30} bg={C.ink}>
        <div style={{ direction: "rtl", textAlign: "center" }}>
          <div style={{ fontFamily: F.kufi, fontSize: 40, color: C.gold }}>اعتراض</div>
          <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 70, color: C.white, lineHeight: 1.3 }}>«السكراب الواسع هيلق…<br />ومو كشخة؟»</div>
        </div>
      </Card>
      <Scrub at={0.3} looseAt={0.6} x={390} y={520} h={620} />
      <Sticker at={1.0} x={860} y={720} size={190} rot={12} label="هيلق؟">🤨</Sticker>
      <Sticker at={2.0} x={210} y={800} size={190} rot={-10} label="كشخة؟">✨</Sticker>
    </Beat>
    <Beat from={2.95} to={8.0}>
      <Sticker at={3.1} x={540} y={340} size={280} rot={-4} label="ممرضة">🧑‍⚕️</Sticker>
      <Priorities at={3.6} sinkAt={6.5} x={170} y={600} w={740} />
      <Stamp at={7.0} text="آخر شي!" x={760} y={1150} size={90} rot={-10} />
    </Beat>
    <Beat from={8.05} to={14.4}>
      <Row top={190}><Fade at={8.1}><H size={90}>تشتغلين<br /><Mark at={9.0} color={C.gold}>لوجه الله</Mark></H></Fade></Row>
      <Sticker at={8.96} x={540} y={600} size={280} rot={-6}>🤲</Sticker>
      <Patients at={10.24} x={230} y={850} size={220} />
      <Sticker at={12.08} x={240} y={1110} size={170} rot={8} cross={12.5} label="تبهرين أحد">🤩</Sticker>
      <Sticker at={13.52} x={840} y={1110} size={170} rot={-8} cross={13.9} label="تستعرضين">💃</Sticker>
    </Beat>
    <Beat from={14.5} to={21.95}>
      <Row top={170}>
        <Fade at={14.7}><H size={74}>ما أتوقع وحدة <Mark at={15.76} color={C.teal}>شريفة</Mark></H></Fade>
        <Fade at={16.44}><H size={60}>تضحي بانكشاف ولو</H></Fade>
        <Fade at={17.7}><div style={{ fontFamily: F.kufi, fontSize: 230, color: C.red, lineHeight: 1.05, textAlign: "center" }}>١٪</div></Fade>
      </Row>
      <Balance at={16.4} lightAt={20.5} x={240} y={700} />
    </Beat>
    <Beat from={22.05} to={27.0}>
      <Row top={190}><Fade at={22.1}><H size={84}>والمرضى <Mark at={22.94} color={C.teal}>يدورون</Mark>…</H></Fade></Row>
      <Patients at={22.2} x={230} y={480} size={220} />
      <Lens at={22.96} x0={860} x1={220} y={480} />
      <Sticker at={23.74} x={300} y={820} size={210} rot={-5} label="يثقون فيه">🤝</Sticker>
      <Sticker at={24.6} x={780} y={850} size={210} rot={5} label="وفي شغله">🩺</Sticker>
      <Sticker at={26.02} x={540} y={1110} size={180} rot={-8} cross={26.4} label="لبسه أحلى">👗</Sticker>
    </Beat>
  </>
);
export const V06ksfx: Sfx[] = [[0.05, "whoosh"], [0.3, "pop"], [0.6, "whoosh", 0.35], [1.0, "pop"], [2.0, "pop"], [3.1, "pop"], [3.6, "whoosh"], [6.5, "whoosh", 0.35], [7.0, "stamp", 0.8], [8.96, "pop"], [9.0, "marker"], [10.24, "pop"], [10.4, "pop", 0.3], [10.55, "pop", 0.3], [12.08, "pop"], [12.5, "marker"], [13.52, "pop"], [13.9, "marker"], [15.76, "marker"], [16.4, "whoosh"], [17.7, "boom", 0.5], [20.5, "counter", 0.35], [22.2, "pop"], [22.94, "marker"], [22.96, "whoosh"], [23.74, "pop"], [24.6, "pop"], [26.02, "pop"], [26.4, "marker"]];

/* ───────────── captions ───────────── */
type W = [string, number];
// 00 and 06k: timings from a local transcription, words as written in the script.
const W00: W[] = [["«أبي", 0], ["أتزوج…", 0.26], ["بس", 0.94], ["بشرط:", 1.36], ["ما", 2.04], ["تكون", 2.32], ["ممرضة!»", 2.62], ["هالجملة", 3.52], ["مو", 4.08], ["نكتة!", 4.28], ["تنقال", 4.84], ["في", 5.28], ["مجالس،", 5.42], ["وتنكتب", 6.06], ["في", 6.5], ["تويتر،", 6.66], ["وتوصل", 7.32], ["لبيوت", 7.8], ["الخطّابات!", 8.16], ["ناس", 9.18], ["تقول:", 9.6], ["ظلم", 10.12], ["وتعميم.", 10.82], ["وناس", 11.56], ["تقول:", 12.0], ["لا", 12.58], ["دخان", 12.96], ["بلا", 13.44], ["نار!", 13.66], ["طيب…", 14.22], ["مين", 15.1], ["الصادق؟", 15.34], ["ومين", 16.0], ["المسؤول؟", 16.52]];
const W06k: W[] = [["«السكراب", 0], ["الواسع", 0.56], ["هيلق…", 1.02], ["ومو", 1.56], ["كشخة؟»", 2.04], ["كممرضة،", 2.94], ["وكعاملة", 4.02], ["في", 4.6], ["القطاع", 4.72], ["الصحي،", 5.06], ["هذا", 5.8], ["آخر", 6.26], ["شي", 6.74], ["تفكرين", 6.9], ["فيه!", 7.44], ["لأنك", 8.02], ["تشتغلين", 8.4], ["لوجه", 8.96], ["الله،", 9.34], ["ثم", 9.82], ["لمساعدة", 10.2], ["المرضى…", 10.88], ["مو", 11.64], ["عشان", 11.82], ["تبهرين", 12.1], ["أحد،", 12.52], ["ولا", 12.94], ["عشان", 13.18], ["تستعرضين.", 13.5], ["وما", 14.38], ["أتوقع", 14.82], ["وحدة", 15.42], ["شريفة", 15.76], ["تضحي", 16.44], ["بانكشاف", 16.96], ["ولو", 17.48], ["١٪", 17.7], ["من", 18.68], ["مفاتنها…", 18.86], ["بس", 19.7], ["عشان", 19.98], ["تطلع", 20.2], ["كشخة", 20.58], ["وأنيقة.", 21.1], ["والمرضى", 21.76], ["يدورون", 22.94], ["على", 23.4], ["اللي", 23.56], ["يثقون", 23.74], ["فيه", 24.32], ["وفي", 24.6], ["شغله…", 24.84], ["مو", 25.34], ["على", 25.68], ["اللي", 25.86], ["لبسه", 26.02], ["أحلى.", 26.42]];
const fromJson = (id: string): W[] =>
  ((words as Record<string, { text: string; start: number }[]>)[id] ?? []).filter((w) => !w.text.startsWith("[")).map((w) => [w.text, w.start]);
const W06 = fromJson("06");
const WORDS: Record<string, W[]> = {
  "00": W00, "06k": W06k,
  "01": fromJson("01"), "02": fromJson("02"), "03": fromJson("03"), "03b": fromJson("03b"), "04": fromJson("04"), "05": fromJson("05"), "07": fromJson("07"),
  "06a": W06.filter(([, s]) => s < 7.2),
  "06c": W06.filter(([, s]) => s >= 7.2).map(([w, s]) => [w, Math.round((s - 7.2) * 100) / 100] as W),
  "07b": (aligned as unknown as Record<string, W[]>)["07b"], "08": (aligned as unknown as Record<string, W[]>)["08"],
};

/** Group words into short lines: at most 4 words, broken at punctuation or a pause. */
const chunks = (ws: W[], end: number) => {
  const out: { words: W[]; from: number; to: number }[] = [];
  let cur: W[] = [];
  ws.forEach((w, i) => {
    cur.push(w);
    const next = ws[i + 1];
    const brk = !next || cur.length >= 4 || /[.،؟!…:»]$/.test(w[0]) || next[1] - w[1] > 0.9;
    if (brk) { out.push({ words: cur, from: cur[0][1], to: next ? next[1] : end }); cur = []; }
  });
  return out;
};

// beats whose big on-screen text already says the line
const HIDE: Record<string, [number, number][]> = { "00": [[9.1, 14.1]], "05": [[15.8, 99]], "06c": [[18.7, 99]], "08": [[0, 99]] };

export const Captions: React.FC<{ id: string; voice: number }> = ({ id, voice }) => {
  const t = useT();
  const list = chunks(WORDS[id] ?? [], voice + 0.3);
  const c = list.find((k) => t >= k.from - 0.05 && t < k.to);
  if (!c || (HIDE[id] ?? []).some(([x, y]) => t >= x && t < y)) return null;
  const p = ramp(t, c.from - 0.05, c.from + 0.12);
  return (
    <div style={{ position: "absolute", top: 1300, left: 40, right: 40, display: "flex", justifyContent: "center" }}>
      <div style={{ direction: "rtl", fontFamily: F.ui, fontWeight: 800, fontSize: 70, lineHeight: 1.35, wordSpacing: 10, background: "rgba(23,23,26,.92)", borderRadius: 26, padding: "16px 34px", transform: `scale(${0.85 + 0.15 * p})`, opacity: p, boxShadow: "0 14px 30px rgba(0,0,0,.25)", textAlign: "center" }}>
        {c.words.map(([w, s], i) => {
          const on = t >= s - 0.03;
          const now = on && (i === c.words.length - 1 || t < c.words[i + 1][1]);
          // plain spaces between the words: a margin on each span breaks Arabic letter joining in Chrome
          return <React.Fragment key={i}>{i ? " " : null}<span style={{ color: now ? C.gold : on ? C.white : "rgba(255,255,255,.45)" }}>{w}</span></React.Fragment>;
        })}
      </div>
    </div>
  );
};
