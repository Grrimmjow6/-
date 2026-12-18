// Native 9:16 layouts for the rest of the episode (01–08), used by Shorts 2–5.
// Beat and sticker times match the 16:9 scenes, so their sound effects are reused.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Beat, C, Card, Center, Clip, Count, F, Item, Line, Mark, Reply, Stamp, Tweet, ramp, useIn, useT } from "./kit";
import { Layer, Sticker, Strike } from "./cutouts";
import { Dots } from "./scenes";
import social from "../../assets/social.json";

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
const Row: React.FC<{ top: number; children: React.ReactNode; side?: number }> = ({ top, children, side = 50 }) => (
  <div style={{ position: "absolute", top, left: side, right: side }}>{children}</div>
);
const St: React.FC<{ at: number; x: number; y: number; e: string; size?: number; rot?: number; label?: string; cross?: number }> = ({ at, x, y, e, size = 170, rot = 0, label, cross }) => (
  <Sticker at={at} x={x} y={y} size={size} rot={rot} label={label} cross={cross}>{e}</Sticker>
);
const Pill: React.FC<{ children: React.ReactNode; red?: boolean; bg?: string }> = ({ children, red, bg }) => (
  <div style={{ display: "inline-block", background: bg ?? (red ? C.red : C.ink), color: C.white, fontFamily: F.ui, fontWeight: 800, fontSize: 74, padding: "14px 50px", borderRadius: 60, margin: "14px 0" }}>{children}</div>
);
const VVerse: React.FC<{ at: number; text: string; ref_: string }> = ({ at, text, ref_ }) => {
  const p = useIn(at, 20, 90);
  return (
    <Center>
      <div style={{ opacity: p, transform: `scale(${0.94 + 0.06 * p})`, background: "rgba(255,253,248,.94)", border: `3px solid ${C.gold}`, outline: `1px solid ${C.gold}`, outlineOffset: 10, borderRadius: 30, padding: "60px 50px", margin: "0 50px", boxShadow: "0 30px 80px rgba(0,0,0,.18)" }}>
        <div style={{ fontFamily: F.quran, fontSize: 84, color: C.ink, lineHeight: 1.8, direction: "rtl" }}>{text}</div>
        <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 36, color: C.gold, marginTop: 20 }}>{ref_}</div>
      </div>
    </Center>
  );
};
/** Dark objection header card. */
const QCard: React.FC<{ at: number; n: string; q: string }> = ({ at, n, q }) => (
  <Card at={at} x={50} y={170} w={980} rot={-1} pad={30} bg={C.ink}>
    <div style={{ direction: "rtl", textAlign: "center" }}>
      <div style={{ fontFamily: F.kufi, fontSize: 40, color: C.gold }}>اعتراض {n}/٥</div>
      <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 76, color: C.white, lineHeight: 1.3 }}>«{q}»</div>
    </div>
  </Card>
);

/* ───────────── 01 profession ───────────── */
export const V01: React.FC = () => (
  <>
    <Beat from={0} to={9.4}>
      <Row top={200}>
        <Fade at={0.1}><div style={{ fontFamily: F.kufi, fontSize: 250, fontWeight: 700, color: C.ink, lineHeight: 1, textAlign: "center" }}><Count at={0.1} to={1400} dur={1.5} /></div></Fade>
        <Fade at={1.2}><H size={64} style={{ color: C.mute }}>سنة</H></Fade>
        <Fade at={2.2}><H size={100} style={{ marginTop: 10 }}>رُفيدة الأسلمية</H></Fade>
        <Fade at={3.8}><H size={50} style={{ color: C.mute }}>تداوي الجرحى في خيمة<br />جنب المسجد النبوي</H></Fade>
        <Fade at={7.4} style={{ marginTop: 20 }}><H size={74}><Mark at={7.8} color={C.teal}>أول ممرضة في الإسلام</Mark></H></Fade>
      </Row>
      <St at={3.7} x={950} y={560} e="🩹" size={140} rot={10} />
      <St at={4.9} x={230} y={1130} e="⛺" size={200} label="خيمة" />
      <St at={5.8} x={850} y={1130} e="🕌" size={200} rot={4} />
    </Beat>
    <Beat from={9.6} to={14.3}>
      <Card at={9.6} x={60} y={190} w={960} h={560} rot={2} pad={12} tape><Clip src="clips/honored.mp4" at={9.6} len={12} /></Card>
      <Row top={810}>
        <Fade at={9.8}><H size={110}>المهنة <Mark at={10.3} color={C.teal}>شريفة</Mark></H></Fade>
        <Fade at={11.1}><H size={80} style={{ color: C.teal }}>وفيها أجر</H></Fade>
      </Row>
      <St at={10.3} x={150} y={1010} e="🏅" size={150} rot={-8} />
      <St at={11.6} x={930} y={1000} e="🤲" size={150} rot={6} />
    </Beat>
  </>
);

/* ───────────── 02 where the reputation comes from ───────────── */
const VSlot: React.FC<{ n: string; at: number; text: string; x: number; on: boolean }> = ({ n, at, text, x, on }) => {
  const p = useIn(at, 14, 160);
  const t = useT();
  const lit = t >= at;
  return (
    <div style={{ position: "absolute", top: 150, left: x, width: 330, display: "flex", alignItems: "center", gap: 10, direction: "rtl", opacity: lit ? 1 : 0.35, transform: `scale(${lit ? 0.9 + 0.1 * p : 0.9})` }}>
      <div style={{ width: 52, height: 52, flex: "none", borderRadius: 26, background: lit && on ? C.red : C.ink, color: C.white, fontFamily: F.kufi, fontSize: 30, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</div>
      <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 32, color: C.ink, whiteSpace: "nowrap" }}>{lit ? text : "…"}</div>
    </div>
  );
};

export const V02: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={12.9}>
        <VSlot n="١" at={1.3} text="الاختلاط" x={720} on={t < 3.8} />
        <VSlot n="٢" at={3.8} text="المسلسلات" x={410} on={t < 7.1} />
        <VSlot n="٣" at={7.1} text="السوشيال" x={60} on />
        <Beat from={0.1} to={3.7}>
          <Row top={420}><Fade at={0.1}><H size={130}>ثلاث أشياء</H></Fade></Row>
          <St at={1.3} x={300} y={850} e="👥" size={200} label="اختلاط" />
          <St at={2.0} x={780} y={850} e="🌙" size={200} label="دوام ليلي" />
        </Beat>
        <Beat from={3.8} to={7.0}>
          <Card at={3.8} x={180} y={280} w={540} h={930} rot={-2} pad={10} tape><Clip src="clips/drama.mp4" at={3.8} len={10} /></Card>
          <St at={4.0} x={890} y={400} e="🎬" rot={8} />
          <St at={5.9} x={890} y={820} e="💘" rot={-6} label="قصة حب" />
        </Beat>
        <Beat from={7.1} to={12.9}>
          <Row top={250}><Fade at={7.2}><H size={100} style={{ color: C.red }}>والأقوى!</H></Fade></Row>
          <Card at={7.2} x={200} y={400} w={500} h={820} rot={2.5} pad={10} tape><Clip src="clips/dance.mp4" at={7.2} len={9.2} /></Card>
          <St at={8.2} x={890} y={520} e="📱" rot={-8} />
          <St at={11.9} x={890} y={900} e="📈" label="بالملايين" />
        </Beat>
      </Beat>
      <Beat from={13.0} to={16.7}>
        <Card at={13.0} x={60} y={220} w={960} h={560} rot={-1.5} pad={12}><Clip src="clips/honored.mp4" at={13.0} len={12} filter="grayscale(.85) contrast(1.05)" /></Card>
        <Row top={840}>
          <Fade at={13.0}><H size={100}>وآلاف…</H></Fade>
          <Fade at={13.8}><H size={80}>يشتغلون بصمت</H></Fade>
        </Row>
        <St at={14.3} x={150} y={1150} e="🤫" size={150} />
        <St at={15.6} x={930} y={1150} e="📷" size={150} cross={15.9} />
      </Beat>
      <Beat from={16.8} to={20.0}>
        <Row top={430}>
          <Fade at={16.9}><H size={64} style={{ color: C.mute }}>السؤال الصريح:</H></Fade>
          <Fade at={18.2}><H size={130}>هل فيه<br /><Mark at={18.9}>تجاوزات</Mark><br />فعلاً؟</H></Fade>
        </Row>
        <St at={18.2} x={190} y={330} e="🧐" size={180} rot={-6} />
        <St at={18.9} x={890} y={1150} e="🚨" rot={6} />
      </Beat>
    </>
  );
};

/* ───────────── 03 violations ───────────── */
export const V03: React.FC = () => (
  <>
    <Beat from={0} to={1.8}><Stamp at={0.2} text="نعم، فيه." x={540} y={700} size={160} rot={-6} /></Beat>
    <Beat from={1.9} to={9.9}>
      <Card at={1.9} x={290} y={170} w={500} h={640} rot={-2} pad={10} tape><Clip src="clips/scrubad.mp4" at={1.9} len={9.6} /></Card>
      <St at={4.0} x={150} y={330} e="🧕" size={140} />
      <St at={5.9} x={935} y={450} e="💄" size={140} rot={-10} />
      <St at={7.2} x={150} y={660} e="🥼" size={140} rot={8} />
      <Row top={850} side={90}>
        <H size={56} style={{ color: C.mute, textAlign: "right" }}>في اللبس:</H>
        <Item at={2.0} text="سكراب ضيق يحدد الجسم" size={50} />
        <Item at={4.0} text="طرحة شفافة… أو طايحة" size={50} />
        <Item at={5.9} text="مكياج وعطور" size={50} />
        <Item at={7.2} text="معطف مفتوح… أو ما ينلبس" size={50} />
      </Row>
    </Beat>
    <Beat from={10.0} to={15.4}>
      <Tweet at={10.0} x={50} y={170} w={980} rot={1.5} {...tw.q_wife} countAt={10.6} />
      <Row top={760} side={120}>
        <H size={56} style={{ color: C.mute, textAlign: "right" }}>وفي التعامل:</H>
        <Item at={11.2} text="مزح زايد" size={52} />
        <Item at={12.1} text="خصوصية" size={52} />
        <Item at={13.1} text="كلام لين ما له علاقة بالشغل" size={46} />
      </Row>
      <St at={11.2} x={160} y={850} e="😂" size={130} />
      <St at={12.1} x={140} y={1010} e="🤫" size={110} />
      <St at={13.1} x={920} y={1180} e="💬" size={120} rot={6} />
    </Beat>
    <Beat from={15.5} to={18.9}>
      <div style={{ position: "absolute", left: 30, top: -20, transform: "scale(1.05)" }}><Dots at={15.5} redAt={16.9} /></div>
      <Row top={1000}>
        <Fade at={15.6}><H size={90}>مو الأغلبية…</H></Fade>
        <Fade at={16.9}><H size={58} style={{ color: C.red }}>بس كافي يخرب سمعة الباقيات</H></Fade>
      </Row>
    </Beat>
  </>
);

/* ───────────── 04 the MOH rules ───────────── */
export const V04: React.FC = () => (
  <>
    <Beat from={0} to={4.5}>
      <Tweet at={0.1} x={50} y={200} w={980} rot={-1} {...tw.moh_rules} countAt={0.7} />
      <Row top={930}><Fade at={1.8}><H size={66}>أكثر من <span style={{ color: C.red }}>١٠ ملايين</span> مشاهدة</H></Fade></Row>
      <St at={1.8} x={890} y={1140} e="📢" rot={-10} />
    </Beat>
    <Beat from={4.6} to={14.7}>
      <Card at={4.6} x={50} y={180} w={980} rot={-0.6} pad={50} tape>
        <div style={{ direction: "rtl" }}>
          <div style={{ borderBottom: `3px solid ${C.ink}`, paddingBottom: 16, marginBottom: 16, textAlign: "center" }}>
            <H size={60}>ضوابط الزي في القطاع الصحي</H>
            <H size={36} style={{ color: C.mute }}>وزارة الصحة · ٢٠٢٤</H>
          </div>
          <Item at={4.7} text="غطاء رأس غير شفاف طول الدوام" icon="١" color={C.ink} size={46} />
          <Item at={7.5} text="لبس واسع وغير شفاف لين الكعب" icon="٢" color={C.ink} size={46} />
          <Item at={10.2} text="بلا مبالغة في المكياج والعطور" icon="٣" color={C.ink} size={46} />
          <Item at={12.6} text="معطف طبي لين الركبة" icon="٤" color={C.ink} size={46} />
        </div>
      </Card>
      <St at={4.7} x={180} y={1060} e="🧕" size={140} />
      <St at={7.5} x={400} y={1100} e="👗" size={140} rot={6} />
      <St at={10.2} x={620} y={1060} e="💄" size={140} cross={10.6} />
      <St at={12.6} x={860} y={1100} e="🥼" size={140} rot={-6} />
      <Stamp at={13.9} text="مُعتمد" x={540} y={1190} size={90} rot={-12} />
    </Beat>
    <Beat from={14.8} to={17.7}>
      <Row top={430}><Fade at={14.9}><H size={84} style={{ color: C.mute }}>مو رأي ديني بس…</H></Fade></Row>
      <Stamp at={16.9} text="هذا نظام!" x={540} y={780} size={150} rot={-4} />
    </Beat>
    <Beat from={17.8} to={20.7}>
      <Reply at={18.0} x={60} y={190} name={rp.apply_firmly.name} text={rp.apply_firmly.text} w={900} rot={-2} />
      <Reply at={18.7} x={120} y={420} name={rp.should_be_auto.name} text={rp.should_be_auto.text} w={900} rot={1.5} />
      <Row top={720}>
        <Fade at={18.5}><H size={110}>مين يطبقه؟</H></Fade>
        <Fade at={19.6}><H size={110} style={{ color: C.red }}>ومين يراقب؟</H></Fade>
      </Row>
      <St at={19.7} x={900} y={1160} e="👀" />
    </Beat>
  </>
);

/* ───────────── 05 the shariah ───────────── */
export const V05: React.FC = () => (
  <>
    <Beat from={0} to={2.2}><Row top={560}><Line at={0.1} text="والشرع قبل النظام." size={120} style={{ textAlign: "center" }} /></Row></Beat>
    <Beat from={2.3} to={9.6}>
      <Row top={330}>
        <Fade at={2.4}><H size={64} style={{ color: C.mute }}>الفقهاء متفقين:</H></Fade>
        <Fade at={3.9}><H size={110}>المرأة<br /><Mark at={4.7} color={C.teal}>تستر بدنها</Mark></H></Fade>
        <Fade at={5.8}><H size={64}>عن غير المحارم</H></Fade>
        <Fade at={7.3}><H size={46} style={{ color: C.mute, marginTop: 30 }}>(والخلاف بس في الوجه والكفين)</H></Fade>
      </Row>
      <St at={2.4} x={540} y={1130} e="📖" rot={-6} />
    </Beat>
    <Beat from={9.7} to={15.6}>
      <Row top={280}>
        <Fade at={9.9}><H size={66} style={{ color: C.mute }}>والستر إن اللبس:</H></Fade>
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <Fade at={11.2}><Pill>ما يصف</Pill></Fade>
          <Fade at={11.9}><Pill>ولا يشف</Pill></Fade>
          <Fade at={13.0}><Pill red>حتى وقت الحركة</Pill></Fade>
        </div>
        <Fade at={14.2}><H size={56} style={{ color: C.mute, marginTop: 30 }}>لما تنحني… أو تركض</H></Fade>
      </Row>
      <St at={15.0} x={880} y={1150} e="🏃‍♀️" size={160} />
    </Beat>
    <Beat from={15.8} to={20.0}><VVerse at={15.8} text="﴿وَلَا يُبْدِينَ زِينَتَهُنَّ إِلَّا مَا ظَهَرَ مِنْهَا﴾" ref_="سورة النور · ٣١" /></Beat>
  </>
);

/* ───────────── 06a, 06c objections ───────────── */
export const V06a: React.FC = () => (
  <Beat from={0} to={7.0}>
    <QCard at={0.1} n="١" q="اللبس الواسع يعيق الشغل؟" />
    <Row top={620}>
      <Fade at={2.2}><H size={80}>آلاف الطبيبات يشتغلون<br />بلبس محتشم</H></Fade>
      <Fade at={4.6}><H size={62} style={{ color: C.mute, marginTop: 10 }}>في الطوارئ والعمليات…</H></Fade>
      <Fade at={6.2}><H size={96} style={{ color: C.teal, marginTop: 10 }}>وما تعطل شي.</H></Fade>
    </Row>
    <St at={4.8} x={190} y={1170} e="🚑" />
    <St at={6.2} x={890} y={1170} e="💪" rot={8} />
  </Beat>
);

export const V06c: React.FC = () => (
  <>
    <Beat from={0.1} to={5.8}>
      <QCard at={0.3} n="٣" q="حرية شخصية؟" />
      <Row top={600}>
        <Fade at={1.3}><H size={76}>في مكان العمل فيه<br /><Mark at={2.4} color={C.teal}>نظام وقعتي عليه</Mark></H></Fade>
        <Fade at={3.7}><H size={76} style={{ marginTop: 30 }}>وفوقه <Mark at={4.5}>حكم شرعي</Mark><br />مو اختياري</H></Fade>
      </Row>
      <St at={2.4} x={170} y={1170} e="📝" size={150} rot={-6} />
      <St at={4.5} x={910} y={1170} e="📖" size={150} rot={6} />
    </Beat>
    <Beat from={5.9} to={12.7}>
      <QCard at={6.0} n="٤" q="المشكلة في عين الرجال؟" />
      <Row top={620}>
        <Fade at={8.1}><H size={76}>صح… والرجل مأمور<br /><Mark at={9.1} color={C.teal}>يغض بصره</Mark></H></Fade>
        <Fade at={10.1}><H size={80} style={{ marginTop: 30 }}>بس مسؤوليته…<br /><Mark at={11.5}>ما تلغي مسؤوليتك</Mark></H></Fade>
      </Row>
      <St at={6.4} x={910} y={1170} e="👀" size={150} />
      <St at={9.1} x={170} y={1170} e="🙈" size={150} rot={-6} />
    </Beat>
    <Beat from={12.8} to={18.6}>
      <QCard at={12.9} n="٥" q="الزمالة تحتاج تواصل؟" />
      <Row top={590}>
        <Fade at={14.6}><H size={84}>أكيد، بس فيه فرق…</H></Fade>
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <Fade at={16.0}><Pill>كلام الشغل</Pill></Fade>
          <Fade at={17.0}><Pill red>كلام يفتح أبواب</Pill></Fade>
        </div>
      </Row>
      <St at={14.6} x={910} y={1170} e="🤝" size={150} />
      <St at={17.0} x={170} y={1170} e="🚪" size={150} rot={-6} />
    </Beat>
    <Beat from={18.7} to={23.0}><VVerse at={18.7} text="﴿فَلَا تَخْضَعْنَ بِالْقَوْلِ فَيَطْمَعَ الَّذِي فِي قَلْبِهِ مَرَضٌ﴾" ref_="سورة الأحزاب · ٣٢" /></Beat>
  </>
);

/* ───────────── 07 who is responsible ───────────── */
const VWho: React.FC<{ at: number; y: number; title: string; sub: string; dimAt: number; e: string }> = ({ at, y, title, sub, dimAt, e }) => {
  const t = useT();
  const d = ramp(t, dimAt, dimAt + 0.5);
  return (
    <>
      <Card at={at} x={150} y={y + d * 900} w={780} rot={(y % 3) - 1} pad={26} style={{ opacity: 1 - d }}>
        <div style={{ direction: "rtl", display: "flex", alignItems: "baseline", justifyContent: "center", gap: 22 }}>
          <H size={70}>{title}</H>
          <H size={42} style={{ color: C.mute }}>{sub}</H>
        </div>
      </Card>
      {d < 1 ? <div style={{ opacity: 1 - d }}><St at={at + 0.2} x={930} y={y + 20} e={e} size={130} rot={8} /></div> : null}
    </>
  );
};

export const V07: React.FC = () => (
  <>
    <Beat from={0} to={10.1}>
      <Row top={190}><Fade at={0.4}><H size={110}>مين المسؤول؟</H></Fade></Row>
      <VWho at={2.1} y={430} title="الإدارة" sub="اللي ما تطبق" dimAt={7.4} e="🏢" />
      <VWho at={3.6} y={640} title="المجتمع" sub="اللي يعمم" dimAt={7.4} e="👥" />
      <VWho at={5.3} y={850} title="الرجل" sub="اللي ما يغض بصره" dimAt={7.4} e="👨" />
      <Row top={520}><Fade at={7.4}><H size={80} style={{ color: C.mute }}>بس أولهم…</H></Fade></Row>
      <Stamp at={8.8} text="المرأة نفسها" x={540} y={800} size={130} rot={-3} />
    </Beat>
    <Beat from={10.2} to={14.2}>
      <Row top={380}>
        <Fade at={10.3}><H size={92}>هي اللي تختار<br /><Mark at={11.0} color={C.teal}>وش تلبس</Mark></H></Fade>
        <Fade at={11.8}><H size={92} style={{ marginTop: 30 }}>وهي اللي ترسم<br /><Mark at={12.6} color={C.teal}>الحدود</Mark></H></Fade>
        <Fade at={13.2}><H size={64} style={{ color: C.mute, marginTop: 20 }}>من أول يوم.</H></Fade>
      </Row>
      <St at={11.0} x={170} y={1170} e="👗" rot={-8} />
      <St at={12.6} x={910} y={1170} e="🚧" rot={6} />
    </Beat>
  </>
);

/* ───────────── 07b tribute ───────────── */
export const V07b: React.FC = () => {
  const t = useT();
  const warm = ramp(t, 0, 1.2) * (1 - ramp(t, 36.4, 37.5));
  return (
    <>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 40%, rgba(255,214,140,.35), rgba(184,137,43,.18))", opacity: warm }} />
      <Beat from={0} to={2.7}>
        <Row top={600}>
          <Fade at={0.2}><H size={60} style={{ color: C.mute }}>وقبل ما نختم…</H></Fade>
          <Fade at={1.4}><div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 160, color: C.gold, textAlign: "center" }}>وقفة إنصاف</div></Fade>
          <div style={{ height: 8, width: 600 * ramp(t, 1.8, 2.4), background: C.gold, borderRadius: 4, margin: "0 auto" }} />
        </Row>
      </Beat>
      <Beat from={2.8} to={7.4}>
        <Card at={2.85} x={60} y={190} w={960} h={560} rot={-1.5} pad={12} tape><Clip src="clips/honored.mp4" at={2.85} len={12} /></Card>
        <Row top={820}>
          <Fade at={3.1}><H size={96}>لكل ممرضة،</H></Fade>
          <Fade at={4.0}><H size={96}>ودكتورة،</H></Fade>
        </Row>
      </Beat>
      <Beat from={7.45} to={11.4}>
        <Row top={200}><Fade at={7.6}><H size={76}>تلبس طبقة فوق طبقة</H></Fade></Row>
        <div style={{ position: "absolute", left: 50, top: 0 }}><Layer at={7.9} i={0} /><Layer at={8.5} i={1} /><Layer at={9.3} i={2} /></div>
        <Row top={900}><Fade at={10.2}><H size={100}>عشان <Mark at={10.6} color={C.teal}>تستر نفسها</Mark></H></Fade></Row>
      </Beat>
      <Beat from={11.45} to={17.0}>
        <Row top={200}><Fade at={11.5}><H size={70} style={{ color: C.mute }}>وما همها…</H></Fade></Row>
        <Strike at={12.0} crossAt={12.6} text="كشخة" x={380} y={380} rot={-3} />
        <Strike at={14.2} crossAt={14.9} text="نفسية" x={300} y={600} rot={3} />
        <Row top={880}><Fade at={15.0}><H size={64}>لأنها ما تمزح مع الرجال</H></Fade></Row>
      </Beat>
      <Beat from={17.05} to={24.7}>
        <Row top={300}><Fade at={17.1}><H size={66} style={{ color: C.mute }}>كل وحدة منكم</H></Fade></Row>
        <Stamp at={18.0} text="محاربة" x={540} y={560} size={180} color={C.gold} rot={-4} />
        <Row top={780}><Fade at={19.1}><H size={50} style={{ color: C.mute }}>في زمن الكل اتحد فيه<br />عشان يختزل المرأة في جسد</H></Fade></Row>
        <Row top={980}><Fade at={22.8}><H size={84}>وأنتم <Mark at={23.5} color={C.gold}>أعظم من كذا</Mark></H></Fade></Row>
      </Beat>
      <Beat from={24.75} to={27.95}>
        <Sticker at={24.8} x={540} y={470} size={340} rot={-4}>🏥</Sticker>
        <Row top={760}>
          <Fade at={24.8}><H size={86}>بدونكم المستشفيات</H></Fade>
          <Fade at={26.3}><H size={100} style={{ color: C.red }}>ما تمشي… ولا تقوم</H></Fade>
        </Row>
      </Beat>
      <Beat from={28.0} to={33.4}>
        <Row top={330}>
          <Fade at={28.0}><H size={68}>وبحفظكم لستركم…<br />تحفظون ستر</H></Fade>
          <div style={{ textAlign: "center", marginTop: 30 }}>
            {([["أهلنا", 30.72], ["وزوجاتنا", 31.36], ["وأمهاتنا", 32.32]] as [string, number][]).map(([w, a]) => (
              <Fade key={w} at={a}><Pill bg={C.teal}>{w}</Pill></Fade>
            ))}
          </div>
        </Row>
      </Beat>
      <Beat from={33.45} to={37.3} exit={0.5}>
        <Row top={560}>
          <Fade at={33.5}><div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 130, color: C.gold, lineHeight: 1.4, textAlign: "center" }}>الله يحفظكم</div></Fade>
          <Fade at={34.5}><H size={70}>ويبارك في شغلكم ورزقكم</H></Fade>
        </Row>
      </Beat>
    </>
  );
};
