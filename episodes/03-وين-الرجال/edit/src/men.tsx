// Episode 3: "وين الرجال؟" — scenes timed to Sultan's voice (section-local seconds).
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, F, Beat, Card, Center, Line, Mark, Photo, Stamp, Chip, Count, useIn, useT, ramp, Reply, Verse } from "./kit";
import { H, Pop, Seal, Src, Parchment, Tag, Vid, Sfx } from "./ui";

export const Dark: React.FC<{ src: string; at: number; k?: number; origin?: string; filter?: string }> = ({ src, at, k = 0.55, origin, filter }) => (
  <>
    <AbsoluteFill style={{ filter }}><Photo src={src} at={at} zoom={0.12} origin={origin} /></AbsoluteFill>
    <AbsoluteFill style={{ background: `rgba(12,15,20,${k})` }} />
  </>
);

/** Word with a red line drawn through it at `at`. */
export const Strike: React.FC<{ at: number; children: React.ReactNode }> = ({ at, children }) => {
  const p = ramp(useT(), at, at + 0.35);
  return (
    <span style={{ position: "relative", display: "inline-block", opacity: 1 - p * 0.35 }}>
      {children}
      <span style={{ position: "absolute", right: "-3%", top: "52%", height: "0.11em", width: `${p * 106}%`, background: C.red, borderRadius: 9, transform: "rotate(-2deg)" }} />
    </span>
  );
};

/** Text typed one letter at a time (whole string stays one run so Arabic letters join). */
export const Typed: React.FC<{ text: string; at: number; dur: number }> = ({ text, at, dur }) => {
  const t = useT();
  const n = Math.round(text.length * Math.min(1, Math.max(0, (t - at) / dur)));
  return <span>{text.slice(0, n)}<span style={{ opacity: Math.sin(t * 9) > 0 ? 1 : 0 }}>|</span></span>;
};

/** Back view of a man in a white thobe, red shemagh and black igal. `phone` 1 = lit phone held up, 0 = arm down. */
export const Man: React.FC<{ h?: number; phone?: number; thobe?: string; cloth?: string; night?: boolean; bare?: boolean }> = ({ h = 420, phone = 1, thobe = "#F4F1EA", cloth = "#C8323F", night, bare }) => {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg width={h * 0.72} height={h} viewBox="0 0 144 200" style={{ overflow: "visible", filter: night ? "brightness(.42) saturate(.8)" : undefined }}>
      <defs><pattern id={id} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="#FBF6EE" /><path d="M0 2.2 H9 M2.2 0 V9" stroke={cloth} strokeWidth="3.4" /></pattern></defs>
      <path d="M10 200 C8 150 10 112 30 102 C44 96 100 96 114 102 C134 112 136 150 134 200 Z" fill={thobe} stroke="#8F887B" strokeWidth="2" />
      <path d="M34 118 C31 150 31 175 32 200 M110 118 C113 150 113 175 112 200 M72 128 V200" stroke="#B9B1A2" strokeWidth="2" fill="none" />
      <path d="M72 18 C52 18 46 34 46 50 C46 66 40 82 36 96 L72 134 L108 96 C104 82 98 66 98 50 C98 34 92 18 72 18 Z" fill={`url(#${id})`} stroke="#8E2A33" strokeWidth="1.5" />
      <path d="M46 40 C58 48 86 48 98 40" stroke="#15161A" strokeWidth="6" fill="none" /><path d="M46 48 C58 56 86 56 98 48" stroke="#15161A" strokeWidth="5" fill="none" />
      {bare ? null : (
        <g transform={`rotate(${(1 - phone) * 150} 122 116)`}>
          <path d="M110 122 L124 62 L138 66 L132 128 Z" fill={thobe} stroke="#8F887B" strokeWidth="2" />
          <circle cx="131" cy="62" r="8" fill="#B98560" />
          <rect x="120" y="20" width="24" height="42" rx="4" fill="#15161A" /><rect x="122.5" y="23" width="19" height="36" rx="2" fill="#D8EEFF" opacity={0.2 + phone * 0.8} />
        </g>
      )}
    </svg>
  );
};
export const Row: React.FC<{ n: number; h: number; phone: (i: number) => number; night?: boolean; bare?: boolean; op?: (i: number) => number; gap?: number; bottom?: number }> = ({ n, h, phone, night, bare, op = () => 1, gap = -30, bottom = -40 }) => (
  <div style={{ position: "absolute", bottom, left: 0, right: 0, display: "flex", justifyContent: "center", gap }}>
    {Array.from({ length: n }, (_, i) => <div key={i} style={{ opacity: op(i), transform: `translateY(${(i * 37) % 50}px)` }}><Man h={h + ((i * 53) % 60)} phone={phone(i)} night={night} bare={bare} /></div>)}
  </div>
);

/** Balance; tilt in degrees, positive = right pan down. */
export const Scale: React.FC<{ tilt: number; left: string; right: string; w?: number }> = ({ tilt, left, right, w = 900 }) => {
  const a = (tilt * Math.PI) / 180, r = w * 0.38, dy = Math.sin(a) * r, dx = Math.cos(a) * r;
  const pan = (sx: number, sy: number, label: string) => (
    <div style={{ position: "absolute", left: w / 2 + sx - 190, top: 70 + sy, width: 380, textAlign: "center" }}>
      <svg width="380" height="150" style={{ display: "block" }}><path d="M190 0 L60 140 M190 0 L320 140" stroke={C.ink} strokeWidth="5" /><path d="M40 138 H340 Q300 190 190 190 Q80 190 40 138" fill={C.gold} /></svg>
      <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 50, color: C.ink, marginTop: 44 }}>{label}</div>
    </div>
  );
  return (
    <div style={{ position: "relative", width: w, height: 620 }}>
      <div style={{ position: "absolute", left: w / 2 - 9, top: 50, width: 18, height: 520, background: C.ink, borderRadius: 9 }} />
      <div style={{ position: "absolute", left: w / 2 - 130, top: 560, width: 260, height: 24, background: C.ink, borderRadius: 12 }} />
      <div style={{ position: "absolute", left: w / 2 - r, top: 62, width: r * 2, height: 16, background: C.ink, borderRadius: 8, transform: `rotate(${tilt}deg)` }} />
      {pan(-dx, -dy, left)}{pan(dx, dy, right)}
    </div>
  );
};
const Side: React.FC<{ side: "right" | "left"; top: number; w: number; children: React.ReactNode }> = ({ side, top, w, children }) => (
  <div style={{ position: "absolute", [side]: 110, top, width: w, direction: "rtl" }}>{children}</div>
);

/* ───────── 00 · Opening ───────── */
export const S00: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={3.25} exit={0.15}>
        <Dark src="img/night1.jpg" at={0} k={0.25} origin="50% 60%" />
        <Row night n={9} h={430} gap={-90} phone={(i) => ramp(t, 1.7 + i * 0.09, 2.1 + i * 0.09)} />
        <Center style={{ justifyContent: "flex-start", paddingTop: 130 }}>
          <Line text="بنت تستنجد…" at={0.1} size={150} color={C.white} />
          <Line text="وحولها رجال." at={1.8} size={100} color="#FFD9DE" />
        </Center>
      </Beat>
      <Beat from={3.3} to={6.95} exit={0.1}>
        <AbsoluteFill style={{ background: C.night }} />
        <Center>
          <Pop at={3.4}><H size={62} color="#A9B0BA">وأول سؤال سأله بعض الناس:</H></Pop>
          <Pop at={5.2}><div style={{ marginTop: 50, background: C.white, borderRadius: 40, padding: "26px 70px", minWidth: 900 }}><H size={130}><Strike at={6.75}><Typed text="وش كانت لابسة؟" at={5.6} dur={0.9} /></Strike></H></div></Pop>
        </Center>
      </Beat>
      <Beat from={7.0} to={10.4}>
        <AbsoluteFill style={{ background: C.red }} />
        <Center>
          <Pop at={7.05}><H size={64} color="#FFD9DE">وأنا عندي سؤال ثاني…</H></Pop>
          <Pop at={8.6} from={1.9}><div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 290, color: C.white, lineHeight: 1.25 }}>وين الرجال؟</div></Pop>
        </Center>
      </Beat>
    </>
  );
};
export const S00sfx: Sfx[] = [[0.05, "boom", 0.8], [1.8, "whoosh"], [3.3, "slide"], [5.6, "counter", 0.5], [6.75, "marker"], [8.55, "boom", 1.0]];

export const Title: React.FC = () => {
  const p = useIn(0.05, 12, 120);
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <AbsoluteFill style={{ opacity: 0.3 }}><Photo src="img/phones3.jpg" at={0} zoom={0.08} /></AbsoluteFill>
      <Center><div style={{ transform: `scale(${0.85 + 0.15 * p})`, opacity: p }}>
        <Img src={staticFile("img/logo-paper.png")} style={{ height: 210 }} />
        <div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 170, color: C.paper, lineHeight: 1.3 }}>وين الرجال؟</div>
      </div></Center>
    </AbsoluteFill>
  );
};
export const TitleSfx: Sfx[] = [[0.0, "sting", 1.1]];

/* ───────── 01 · What happened ───────── */
export const S01: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={5.1}>
        <Dark src="img/phones2.jpg" at={0} k={0.45} />
        <Center>
          <Line text="مقطع انتشر الكلام عنه…" at={0.3} size={92} color={C.white} />
          <Pop at={2.2}><div style={{ marginTop: 40, fontFamily: F.ui, fontWeight: 800, fontSize: 150, color: "#FFB3BD" }}><Count at={2.3} to={1520000} dur={1.8} /> 👁</div></Pop>
          <Pop at={2.8}><H size={40} color="#C9CFD8">مشاهدات تعليق واحد عن الواقعة · تيك توك، ٢٧ ديسمبر</H></Pop>
        </Center>
      </Beat>
      <Beat from={5.15} to={11.45}>
        <Side side="right" top={150} w={1700}>
          <Pop at={5.2}><H size={84}>وللأمانة:</H></Pop>
          <Pop at={6.3}><H size={76} style={{ marginTop: 20 }}>🔍 البيان الرسمي؟ <span style={{ color: C.red }}>ما لقيناه</span></H></Pop>
        </Side>
        <Seal at={7.9} k="open" x={420} y={300} size={62} rot={-6} />
        <Card at={8.9} x={1010} y={560} w={760} rot={-1.5} from="pop" pad={40}><H size={70} style={{ textAlign: "center" }}>🎥 <Strike at={9.6}>نعرض المقطع</Strike></H></Card>
        <Card at={10.3} x={150} y={600} w={760} rot={1.5} from="pop" pad={40}><H size={70} style={{ textAlign: "center" }}>👉 <Strike at={10.9}>نتهم أحد</Strike></H></Card>
      </Beat>
      <Beat from={11.55} to={21.3}>
        <div style={{ position: "absolute", top: 90, width: "100%", textAlign: "center" }}><H size={86}>اللي يهمنا… <Mark at={13.0}>التعليقات</Mark></H></div>
        <Reply at={13.5} x={960} y={250} w={860} rot={1.2} name="مستخدم" text="الي يقهر في ناس تقول البنت هي الغلطانه" likes="4,213" />
        <Reply at={15.4} x={60} y={500} w={900} rot={-1.6} name="مستخدم" text="المشكله لو ١٠٠ رجال كيف ولا احد دافع" likes="773" accent={C.teal} />
        <Reply at={19.6} x={1000} y={680} w={680} rot={1.6} name="مستخدم" text="الغلط من الكل" accent={C.red} />
        <div style={{ position: "absolute", bottom: 60, width: "100%" }}><Src>تعليقات حقيقية من تيك توك · الأسماء مخفية</Src></div>
      </Beat>
      <Beat from={21.4} to={23.6}>
        <Center><Pop at={21.45}><Scale tilt={Math.sin(t * 4) * 7} left="" right="" /></Pop><Pop at={21.9}><H size={100} style={{ marginTop: -10 }}>نحطها في الميزان ⚖️</H></Pop></Center>
      </Beat>
    </>
  );
};
export const S01sfx: Sfx[] = [[0.1, "whoosh"], [2.3, "counter", 0.6], [5.2, "slide"], [7.9, "stamp", 0.8], [8.9, "pop"], [9.6, "marker"], [10.3, "pop"], [10.9, "marker"], [13.0, "marker"], [13.5, "pop"], [15.4, "pop"], [19.6, "pop"], [21.45, "tok", 0.7]];

/* ───────── 02 · "But her clothes" ───────── */
export const S02: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={6.55}>
        <Chip n="١" label="«بس لبسها…»" />
        <Card at={0.3} x={110} y={230} w={820} rot={-3} pad={12} tape><Img src={staticFile("img/ep1.png")} style={{ width: "100%", display: "block", borderRadius: 14 }} /><Src>الحلقة الأولى</Src></Card>
        <Side side="right" top={330} w={800}>
          <Line text="الستر واجب" at={3.0} size={130} />
          <Line text="على المرأة" at={4.2} size={100} color={C.mute} />
          <Pop at={5.2}><H size={64} style={{ marginTop: 30 }}><Mark at={5.6} color={C.teal}>وما تراجعنا عنها ✓</Mark></H></Pop>
        </Side>
      </Beat>
      <Beat from={6.65} to={12.75}>
        <Center>
          <Pop at={6.75}><H size={70} color={C.mute}>بس انتبه للفرق 👇</H></Pop>
          <Line text="تقصيرها… إن حصل" at={8.2} size={92} style={{ marginTop: 20 }} />
          <Pop at={10.5}><div style={{ marginTop: 34, background: C.teal, borderRadius: 26, padding: "8px 60px" }}><H size={120} color={C.white}>حسابه عند الله</H></div></Pop>
        </Center>
        <Stamp at={11.8} text="مو عندك أنت!" x={960} y={890} size={110} />
      </Beat>
      <Beat from={12.85} to={17.15}>
        <Card at={12.9} x={1000} y={300} w={800} rot={-2} from="right" pad={50}><H size={64} color={C.mute}>ذنبها</H><H size={86}>ما يعطيك <Mark at={14.2}>رخصة</Mark></H></Card>
        <Card at={14.9} x={130} y={520} w={800} rot={2} from="left" pad={50}><H size={64} color={C.mute}>غلطها</H><H size={86}>ما يمسح <Mark at={16.3}>غلطك</Mark></H></Card>
      </Beat>
      <Beat from={17.25} to={22.05}>
        <Dark src="img/quran1.jpg" at={17.3} k={0.62} />
        <Center>
          <Line text="سورة النور" at={17.4} size={120} color={C.white} />
          <div style={{ display: "flex", gap: 60, marginTop: 50, direction: "rtl" }}>
            {t > 21.0 ? <Pop at={21.0}><div style={{ background: C.gold, borderRadius: 26, padding: "20px 56px" }}><H size={50} color={C.ink}>الآية ٣٠ · أولًا</H><H size={90} color={C.ink}>الرجال</H></div></Pop> : null}
            <Pop at={19.6}><div style={{ background: "rgba(255,253,248,.16)", borderRadius: 26, padding: "20px 56px" }}><H size={50} color="#D9DCE2">الآية ٣١ · بعدها</H><H size={90} color={C.white}>المؤمنات</H></div></Pop>
          </div>
        </Center>
      </Beat>
      <Beat from={22.1} to={25.1}>
        <Dark src="img/quran1.jpg" at={17.3} k={0.62} />
        <Verse at={22.15} text="﴿ قُل لِّلْمُؤْمِنِينَ يَغُضُّوا مِنْ أَبْصَارِهِمْ ﴾" ref_="النور · ٣٠" />
      </Beat>
      <Beat from={25.15} to={30.15}>
        <Center>
          <H size={96}>غضّوا <Strike at={27.5}>إذا كانت محتشمة</Strike></H>
          <Pop at={27.85}><H size={80} color={C.mute} style={{ marginTop: 40 }}>الأمر لك أنت</H></Pop>
          <Pop at={29.1} from={1.6}><H size={170} style={{ marginTop: 10 }}><Mark at={29.15} color={C.teal}>في كل حال</Mark></H></Pop>
        </Center>
      </Beat>
      <Beat from={30.2} to={39.2}>
        <Dark src="img/kaaba.jpg" at={30.2} k={0.5} />
        <Center>
          <Pop at={30.4}><div style={{ background: C.gold, borderRadius: 20, padding: "4px 50px" }}><H size={64} color={C.ink}>📖 صحيح البخاري · ٦٢٢٨</H></div></Pop>
          <Line text="الفضل بن العباس رديف النبي ﷺ في الحج" at={31.8} size={74} color={C.white} style={{ marginTop: 46 }} />
          <Pop at={36.1}><H size={74} color="#FFE3A8" style={{ marginTop: 26 }}>وجعل ينظر لامرأة أعجبه حسنها</H></Pop>
        </Center>
      </Beat>
      <Beat from={39.25} to={45.2}>
        <Pop at={39.4} style={{ position: "absolute", top: 70, width: "100%", textAlign: "center" }}><H size={72}>وش سوى النبي ﷺ؟</H></Pop>
        <Parchment at={41.7} title="صحيح البخاري" sub="حديث ٦٢٢٨" y={210}>«فأخذ بذقن الفضل <Mark at={43.2} color="rgba(255,214,0,.7)" textColor={C.ink}>فعدل وجهه</Mark> عن النظر إليها»</Parchment>
        <Pop at={43.5} style={{ position: "absolute", top: 790, width: "100%", textAlign: "center" }}><H size={100}>لفّ وجهه <Mark at={44.15}>هو</Mark></H></Pop>
        <Seal at={44.5} k="ok" x={1600} y={700} size={60} />
      </Beat>
    </>
  );
};
export const S02sfx: Sfx[] = [[0.3, "slide"], [3.0, "pop"], [5.6, "marker"], [6.75, "whoosh"], [10.5, "pop"], [11.8, "stamp", 0.9], [12.9, "slide"], [14.2, "marker"], [14.9, "slide"], [16.3, "marker"], [17.3, "page"], [21.0, "pop", 0.35], [27.5, "marker"], [29.1, "boom", 0.6], [30.2, "page"], [39.3, "whoosh"], [41.7, "page"], [43.2, "marker"], [44.5, "stamp", 0.8]];

/* ───────── 03 · The law ───────── */
export const LAW = [
  "نظام مكافحة جريمة التحرش",
  "المادة الأولى: كل قول أو فعل أو إشارة ذات مدلول جنسي، تصدر من شخص تجاه أي شخص آخر…",
  "المادة الثالثة: لكل من اطلع على حالة تحرش إبلاغ الجهات المختصة…",
  "المادة السادسة: يعاقب بالسجن مدة لا تزيد على سنتين، وبغرامة مالية لا تزيد على مائة ألف ريال…",
  "المادة السابعة: يعاقب كل من حرض غيره، أو اتفق معه، أو ساعده بأي صورة كانت…",
];
const Big: React.FC<{ at: number; n: number; unit: string; bg: string }> = ({ at, n, unit, bg }) => (
  <Pop at={at}><div style={{ background: bg, borderRadius: 30, padding: "24px 50px", minWidth: 520, textAlign: "center" }}><H size={150} color={C.white} style={{ lineHeight: 1.1 }}><Count at={at + 0.1} to={n} dur={n > 10 ? 0.9 : 0.3} /></H><H size={54} color={C.white}>{unit}</H></div></Pop>
);
export const S03: React.FC = () => {
  const t = useT();
  const scan = ramp(t, 17.4, 21.0);
  return (
    <>
      <Beat from={0} to={13.2}>
        <Dark src="img/gavel.jpg" at={0} k={0.35} />
        <Center style={{ justifyContent: "flex-start", paddingTop: 90 }}><Pop at={0.1}><H size={80} color={C.white}>نظام مكافحة التحرش 🇸🇦</H></Pop><Pop at={2.6}><H size={44} color="#D9C39A">{t < 7.85 ? "المادة السادسة · الحد الأعلى" : "الحالات المشددة · مثل تكرار الجريمة"}</H></Pop></Center>
        <Beat from={3.0} to={7.75} exit={0.15}><Center style={{ paddingTop: 150 }}><div style={{ display: "flex", gap: 50, direction: "rtl" }}><Big at={3.4} n={2} unit="سنة سجن" bg={C.red} /><Big at={5.4} n={100000} unit="ريال غرامة" bg={C.ink} /></div><Pop at={6.6}><H size={46} color={C.white} style={{ marginTop: 34 }}>أو وحدة منهم</H></Pop></Center></Beat>
        <Beat from={7.9} to={13.2}><Center style={{ paddingTop: 150 }}><div style={{ display: "flex", gap: 50, direction: "rtl" }}><Big at={10.9} n={5} unit="سنوات سجن" bg={C.red} /><Big at={11.8} n={300000} unit="ريال غرامة" bg={C.ink} /></div></Center></Beat>
      </Beat>
      <Beat from={13.25} to={17.1}>
        <Center><Pop at={13.3}><H size={80} color={C.mute}>واللي <span style={{ color: C.ink }}>يحرّض</span> أو <span style={{ color: C.ink }}>يساعد</span>؟</H></Pop><Pop at={13.9}><H size={42} color={C.gold} style={{ marginTop: 10 }}>المادة السابعة</H></Pop></Center>
        <Stamp at={15.4} text="نفس العقوبة" x={960} y={800} size={150} />
      </Beat>
      <Beat from={17.15} to={22.75}>
        <Card at={17.2} x={760} y={90} w={1060} rot={0.6} pad={50}>
          {LAW.map((l, i) => <div key={i} style={{ fontFamily: i ? F.quran : F.kufi, fontWeight: i ? 400 : 700, fontSize: i ? 42 : 52, lineHeight: 1.6, direction: "rtl", textAlign: i ? "right" : "center", color: C.ink, marginBottom: 14 }}>{l}</div>)}
          <Src>نص النظام · مختصر من المواد ١ و٣ و٦ و٧</Src>
        </Card>
        <div style={{ position: "absolute", left: 1150 + Math.sin(t * 2.6) * 340, top: 130 + scan * 560, fontSize: 190, transform: "translate(-50%,-20%)" }}>🔍</div>
        <Side side="left" top={250} w={600}>
          <Pop at={19.0}><div style={{ background: C.white, border: `5px solid ${C.ink}`, borderRadius: 22, padding: "16px 28px" }}><H size={46}>«إلا إذا كان لبسها كذا»</H></div></Pop>
          {t > 21.5 ? <Pop at={21.55} from={1.8}><div style={{ textAlign: "center", marginTop: 40 }}><H size={230} color={C.red} style={{ lineHeight: 1 }}>0</H><H size={64} color={C.red}>ما هي موجودة</H></div></Pop> : null}
        </Side>
      </Beat>
      <Beat from={22.8} to={28.6}>
        <Side side="right" top={110} w={1700}><Pop at={22.9}><H size={70}>وللإنصاف: <span style={{ color: C.red }}>البلاغ الكيدي</span> عليه عقوبة بعد</H></Pop></Side>
        <Center style={{ paddingTop: 170 }}><Pop at={24.0}><Scale tilt={14 * (1 - ramp(t, 26.3, 27.4))} left="المتحرش" right="المدّعي كيدًا" w={1100} /></Pop></Center>
        <Tag at={27.0} text="العدل للطرفين" x={960} y={1000} bg={C.teal} size={60} rot={0} />
      </Beat>
    </>
  );
};
export const S03sfx: Sfx[] = [[0.1, "boom", 0.6], [3.4, "stamp", 0.7], [5.4, "counter", 0.6], [10.9, "stamp", 0.7], [11.8, "counter", 0.6], [13.3, "whoosh"], [15.4, "stamp", 1.0], [17.2, "page"], [19.0, "pop"], [21.55, "boom", 0.7], [22.9, "slide"], [24.0, "pop"], [27.0, "pop"]];

/* ───────── 04 · Bystanders ───────── */
export const S04: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={2.55}>
        <Dark src="img/phones1.jpg" at={0} k={0.4} />
        <Center><Line text="ليش واقفين يتفرجون…" at={0} size={150} color={C.white} /><Pop at={1.2}><H size={120} color="#FFB3BD" style={{ marginTop: 24 }}>ومحّد سوّى شي؟</H></Pop></Center>
      </Beat>
      <Beat from={2.6} to={6.7}>
        <Center><Pop at={2.7}><H size={64} color={C.mute}>🧠 علم النفس عنده اسم لهالشي</H></Pop><Pop at={5.05} from={1.5}><H size={180}><Mark at={5.1} color={C.teal}>تأثير المتفرج</Mark></H></Pop><Pop at={5.7}><div style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: 56, color: C.mute, marginTop: 20 }}>The Bystander Effect</div></Pop></Center>
      </Beat>
      <Beat from={6.75} to={12.2}>
        <Row bare n={8} h={400} gap={-50} phone={() => 0} op={(i) => 1 - 0.85 * ramp(t, 10.0 + ((i * 5) % 9) * 0.15, 10.6 + ((i * 5) % 9) * 0.15)} />
        {[0, 1, 2, 3].map((i) => t < 10.4 ? <Tag key={i} at={8.3 + i * 0.35} text="أكيد غيري بيتصرف 💭" x={330 + i * 420} y={520 - (i % 2) * 130} bg={C.ink} size={42} rot={i % 2 ? 3 : -3} /> : null)}
        {t > 9.9 ? <Center style={{ paddingBottom: 380 }}><Pop at={9.95}><H size={64} color={C.mute}>والنتيجة؟</H></Pop><Pop at={10.95}><H size={130} color={C.red}>ما أحد يتصرف</H></Pop></Center> : null}
      </Beat>
      <Beat from={12.25} to={14.45}><AbsoluteFill style={{ background: C.red }} /><Center><Pop at={12.35}><H size={80} color="#FFD9DE">بس مهلًا ✋</H></Pop><Pop at={13.15} from={1.5}><H size={170} color={C.white}>لا تاخذها عذر!</H></Pop></Center></Beat>
      <Beat from={14.5} to={21.95}>
        <Photo src="img/cctv1.jpg" at={14.5} zoom={0.12} />
        <Card at={14.7} x={110} y={420} w={900} rot={-1.2} pad={44}>
          <H size={50} color={C.mute}>دراسة ٢٠١٩</H>
          <H size={150} color={C.red} style={{ lineHeight: 1.15 }}><Count at={16.8} to={219} dur={1.0} /></H>
          <H size={60}>نزاع في الشارع 🎥</H>
          {t > 20.6 ? <Pop at={20.7}><H size={74} style={{ marginTop: 14 }}>🇬🇧 🇳🇱 🇿🇦</H></Pop> : <div style={{ height: 110 }} />}
          <div style={{ fontFamily: "Georgia, serif", fontSize: 26, color: C.mute, direction: "ltr", marginTop: 12 }}>Philpot et al., “Would I Be Helped?”, American Psychologist</div>
        </Card>
      </Beat>
      <Beat from={22.0} to={25.95}>
        <Center>
          <div style={{ display: "flex", gap: 6, direction: "rtl" }}>{Array.from({ length: 10 }, (_, i) => { const on = i < 9 && t > 22.2 + i * 0.13; return <div key={i} style={{ width: 150 }}><div style={{ opacity: on ? 1 : 0.28, transform: `translateY(${on ? -14 : 0}px)` }}><Man h={210} bare cloth={on ? C.teal : "#9A9488"} /></div></div>; })}</div>
          <Pop at={23.1}><H size={110} style={{ marginTop: 30 }}><span style={{ color: C.teal }}>٩</span> من كل ١٠ نزاعات</H></Pop>
          <Pop at={23.9}><H size={66}>تدخّل شخص واحد على الأقل</H></Pop>
        </Center>
        <Seal at={25.2} k="ok" x={1560} y={210} size={58} />
      </Beat>
      <Beat from={26.0} to={30.45}>
        <Vid at={26.05} src="tt/c_sayl.mp4" len={7.9} x={1130} y={100} w={620} ih={800} rot={2} credit={"شاب ينقذ عائلة من السيل · تيك توك \u2066@akhbaar24\u2069"} />
        <Side side="left" top={250} w={930}>
          <H size={104}>الفزعة <span style={{ color: C.teal }}>هي الطبيعي</span></H>
          {t > 27.95 ? <><Pop at={28.0}><H size={88} color={C.mute} style={{ marginTop: 90 }}>والوقوف بالجوال 📱</H></Pop><Pop at={29.4}><H size={110}><Mark at={29.5}>هو الغريب</Mark></H></Pop></> : null}
        </Side>
      </Beat>
      <Beat from={30.5} to={40.8}>
        <Chip n="؟" label="ليش نلوم الضحية" />
        <Pop at={30.6} style={{ position: "absolute", top: 120, right: 110 }}><H size={86}>وليش بعضنا يلوم <Mark at={31.4}>الضحية</Mark>؟</H></Pop>
        <Card at={32.3} x={110} y={330} w={760} rot={-2} pad={44} bg="#F7EEDB">
          <div style={{ direction: "ltr", fontFamily: "Georgia, serif", color: C.ink }}><div style={{ fontSize: 54, lineHeight: 1.25 }}>Observer’s reaction to the “innocent victim”: Compassion or rejection?</div><div style={{ fontSize: 34, color: C.mute, marginTop: 24 }}>Lerner &amp; Simmons, 1966<br />Journal of Personality and Social Psychology</div></div>
        </Card>
        <Side side="right" top={370} w={880}>
          <Pop at={36.3}><H size={68}>😣 يشوفون <span style={{ color: C.teal }}>بريء يتعذب</span></H></Pop>
          <Pop at={37.5}><H size={68} style={{ marginTop: 34 }}>🚫 ما يقدرون يساعدونه</H></Pop>
          <Pop at={39.0}><H size={68} style={{ marginTop: 34 }}>👇 <span style={{ color: C.red }}>يقللون من قدره</span></H></Pop>
        </Side>
      </Beat>
      <Beat from={40.85} to={46.3}>
        <Dark src="img/street1.jpg" at={40.9} k={0.66} />
        <Center>
          <Pop at={40.95}><H size={70} color="#C9CFD8">ليش؟</H></Pop>
          <Line text="عشان يصدقون إن الدنيا عادلة" at={41.6} size={92} color={C.white} />
          <Pop at={43.8}><H size={84} color="#FFE3A8" style={{ marginTop: 40 }}>واللي صار لها… <span style={{ color: "#FF8D9B" }}>ما يصير لنا</span></H></Pop>
        </Center>
      </Beat>
    </>
  );
};
export const S04sfx: Sfx[] = [[0.1, "whoosh"], [5.05, "boom", 0.6], [8.3, "pop"], [8.65, "pop"], [9.0, "pop"], [9.35, "pop"], [10.9, "boom", 0.6], [12.35, "slide"], [13.15, "boom", 0.9], [14.6, "whoosh"], [16.8, "counter", 0.6], [20.7, "pop"], [22.2, "counter", 0.6], [25.2, "stamp", 0.8], [26.05, "slide"], [28.0, "whoosh"], [29.5, "marker"], [31.4, "marker"], [32.3, "page"], [36.3, "pop"], [37.5, "pop"], [39.0, "pop"], [40.9, "whoosh"], [43.8, "pop"]];

/* ───────── 05 · Madyan (no figure is drawn or implied) ───────── */
export const S05: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={7.7}>
        <Dark src="img/desert3.jpg" at={0} k={0.25} />
        <Vid at={0.2} src="tt/c_madyan.mp4" len={10.8} x={110} y={150} w={760} ih={700} rot={-2} credit={"آثار مدين · البدع، تبوك · تيك توك \u2066@mm19666\u2069"} />
        <Side side="right" top={230} w={880}>
          <Pop at={1.5}><H size={120} color={C.white}>ماء مدين</H></Pop>
          <Pop at={3.2}><H size={70} color="#FFE3A8" style={{ marginTop: 30 }}>زحمة رجال يسقون…</H></Pop>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 24, width: 700 }}>{Array.from({ length: 26 }, (_, i) => <Pop key={i} at={3.4 + i * 0.04}><div style={{ width: 38, height: 38, borderRadius: 19, background: "rgba(255,253,248,.75)" }} /></Pop>)}</div>
          <Pop at={5.2}><H size={70} color={C.white} style={{ marginTop: 40 }}>وعلى جنب… امرأتين</H></Pop>
          <div style={{ display: "flex", gap: 14, marginTop: 20 }}><Pop at={6.0}><div style={{ width: 46, height: 46, borderRadius: 23, background: C.gold }} /></Pop><Pop at={6.2}><div style={{ width: 46, height: 46, borderRadius: 23, background: C.gold }} /></Pop></div>
        </Side>
      </Beat>
      <Beat from={7.75} to={10.65}><Dark src="img/desert3.jpg" at={0} k={0.35} /><Center><Line text="الكل شافهم…" at={7.8} size={110} color="#D9DCE2" /><Pop at={9.1}><H size={140} color={C.white}>وواحد بس <span style={{ color: "#FFD27A" }}>سألهم</span></H></Pop></Center></Beat>
      <Beat from={10.7} to={12.1} exit={0.15}><Dark src="img/desert3.jpg" at={0} k={0.35} /><Verse at={10.7} text="﴿ مَا خَطْبُكُمَا ﴾" ref_="القصص · ٢٣" /></Beat>
      <Beat from={12.3} to={16.35}><Dark src="img/desert3.jpg" at={0} k={0.35} /><Verse at={12.9} text="﴿ فَسَقَىٰ لَهُمَا ثُمَّ تَوَلَّىٰ إِلَى الظِّلِّ ﴾" ref_="القصص · ٢٤" /></Beat>
      <Beat from={16.4} to={21.3}>
        <Dark src="img/desert3.jpg" at={0} k={0.35} />
        {t < 19.55 ? <Center><div style={{ display: "flex", gap: 50, direction: "rtl" }}>{([["سأل", 16.4], ["ساعد", 16.6], ["ومشى", 17.45]] as [string, number][]).map(([w, a]) => <Pop key={w} at={a}><div style={{ background: "rgba(255,253,248,.95)", borderRadius: 30, padding: "20px 70px" }}><H size={120}>{w}</H></div></Pop>)}</div><Pop at={18.3}><H size={76} color="#FFE3A8" style={{ marginTop: 60 }}>ما انتظر منهم شي</H></Pop></Center>
          : <Center><Pop at={19.6} from={1.4}><div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 230, color: "#FFD27A", textShadow: "0 10px 50px rgba(0,0,0,.6)" }}>هذي النخوة</div></Pop></Center>}
      </Beat>
    </>
  );
};
export const S05sfx: Sfx[] = [[0.2, "slide", 0.35], [3.4, "pop", 0.3], [6.0, "pop", 0.3], [16.4, "pop", 0.35], [16.6, "pop", 0.35], [17.45, "pop", 0.35], [19.6, "boom", 0.6]];

/* ───────── 06 · What to do ───────── */
const Step: React.FC<{ at: number; to: number; n: string; icon: string; title: string; children?: React.ReactNode }> = ({ at, to, n, icon, title, children }) => (
  <Beat from={at} to={to}>
    <div style={{ position: "absolute", right: 90, top: 210, fontFamily: F.kufi, fontWeight: 700, fontSize: 620, color: "rgba(23,23,26,.08)", lineHeight: 1 }}>{n}</div>
    <Pop at={at + 0.05} style={{ position: "absolute", left: 170, top: 300, fontSize: 380, lineHeight: 1.1 }}>{icon}</Pop>
    <Side side="right" top={300} w={1050}><Pop at={at + 0.75}><H size={130}>{title}</H></Pop>{children}</Side>
  </Beat>
);
export const S06: React.FC = () => (
  <>
    <Beat from={0} to={1.75} exit={0.15}><Center><Line text="وش تسوي لو كنت هناك؟" at={0.1} size={130} /></Center></Beat>
    <Step at={1.9} to={6.9} n="١" icon="📵" title="لا تصوّرها"><Pop at={3.85}><H size={62} color={C.mute} style={{ marginTop: 30 }}>مقطعك ممكن <span style={{ color: C.red }}>يفضحها</span> أكثر مما ينصفها</H></Pop></Step>
    <Step at={7.0} to={13.25} n="٢" icon="🛡️" title="اسألها هي"><Pop at={8.9}><H size={70} color={C.teal} style={{ marginTop: 24 }}>«تحتاجين مساعدة؟»</H></Pop><Pop at={10.3}><H size={58} style={{ marginTop: 30 }}>خلك بينها وبين الأذى… <Mark at={12.1}>بدون مضاربة</Mark></H></Pop></Step>
    <Step at={13.35} to={19.4} n="٣" icon="📞" title="بلّغ">
      <Pop at={15.0}><H size={54} style={{ marginTop: 10 }}>حق لكل من اطّلع على الحالة <span style={{ color: C.gold }}>· المادة ٣</span></H></Pop>
      <Pop at={16.2}><div style={{ marginTop: 34, display: "flex", gap: 26, alignItems: "center" }}><div style={{ background: C.red, borderRadius: 20, padding: "0 34px" }}><H size={96} color={C.white}>911</H></div><H size={42}>مكة · المدينة · الرياض · الشرقية</H></div></Pop>
      <Pop at={16.9}><div style={{ marginTop: 20, display: "flex", gap: 26, alignItems: "center" }}><div style={{ background: C.ink, borderRadius: 20, padding: "0 34px" }}><H size={96} color={C.white}>999</H></div><H size={42}>باقي المناطق</H></div></Pop>
    </Step>
  </>
);
export const S06sfx: Sfx[] = [[0.1, "whoosh"], [1.95, "stamp", 0.7], [3.85, "pop"], [7.05, "stamp", 0.7], [8.9, "pop"], [12.1, "marker"], [13.4, "stamp", 0.7], [16.2, "pop"], [16.9, "pop"]];

/* ───────── 07 · Close ───────── */
export const S07: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={9.05}>
        <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: "50%", background: C.gold }} />
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "50%", background: C.teal, opacity: ramp(t, 4.4, 4.7) }} />
        <div style={{ position: "absolute", right: 0, width: "50%", top: 300, textAlign: "center" }}><Pop at={0.1}><H size={64}>للبنت</H></Pop><Pop at={1.4}><H size={120}>استري نفسك<br />لله</H></Pop><Pop at={3.0}><H size={54} style={{ marginTop: 26 }}>مو خوفًا من أحد</H></Pop></div>
        <div style={{ position: "absolute", left: 0, width: "50%", top: 300, textAlign: "center" }}><Pop at={4.55}><H size={64} color={C.white}>للرجل</H></Pop><Pop at={5.9}><H size={120} color={C.white}>غض بصرك<br />لله</H></Pop><Pop at={7.4}><H size={54} color={C.white} style={{ marginTop: 26 }}>حتى لو ما أحد يشوفك</H></Pop></div>
      </Beat>
      <Beat from={9.1} to={16.6}>
        <Dark src="img/night1.jpg" at={9.1} k={0.35} origin="50% 60%" />
        <Row night n={9} h={400} gap={-80} phone={(i) => 1 - ramp(t, 11.0 + i * 0.13, 11.5 + i * 0.13)} />
        <Center style={{ justifyContent: "flex-start", paddingTop: 110 }}>
          {t < 12.85 ? <><Line text="لما وحدة تستنجد…" at={9.2} size={110} color={C.white} /><Pop at={11.5}><H size={96} color="#D9DCE2" style={{ marginTop: 30 }}><Strike at={12.2}>«وش كانت لابسة؟»</Strike></H></Pop></>
            : <><Pop at={12.95}><H size={70} color="#FFE3A8">السؤال الصح…</H></Pop><Pop at={14.1} from={1.7}><div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 210, color: C.white, lineHeight: 1.3 }}>وش سويت <Mark at={15.05}>أنت؟</Mark></div></Pop></>}
        </Center>
      </Beat>
      <Beat from={16.7} to={30}>
        <AbsoluteFill style={{ background: C.ink }} />
        <Center><Pop at={16.8}><Img src={staticFile("img/logo-paper.png")} style={{ height: 300 }} /></Pop><Pop at={17.3}><H size={60} color={C.gold} style={{ marginTop: 40 }}>لو كنت هناك… وش بتسوي؟ اكتبها لنا 👇</H></Pop></Center>
      </Beat>
    </>
  );
};
export const S07sfx: Sfx[] = [[0.1, "slide"], [1.4, "pop"], [4.5, "slide"], [5.9, "pop"], [9.15, "whoosh"], [12.2, "marker"], [14.1, "boom", 1.0], [15.05, "marker"], [16.8, "sting", 0.9]];
