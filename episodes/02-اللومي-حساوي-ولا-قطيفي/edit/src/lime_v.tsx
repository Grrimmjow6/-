// Native 9:16 scenes for the two Shorts. Beat times match the 16:9 scenes so the same sound cues line up.
import React from "react";
import { AbsoluteFill, Img, interpolate, Loop, OffthreadVideo, Sequence, staticFile, useVideoConfig } from "remotion";
import { C, F, Beat, Card, Center, Line, Mark, Photo, Count, useIn, useT, ramp } from "./kit";
import { G, H, Pop, Seal, SEAL, SealKind, Src, Doc, Parchment, Tag, Vid, Credit, Place } from "./lime";

const Col: React.FC<{ top: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ top, children, style }) => (
  <div style={{ position: "absolute", top, left: 60, right: 60, direction: "rtl", textAlign: "center", ...style }}>{children}</div>
);

const VTeam: React.FC<{ at: number; name: string; color: string; emoji: string }> = ({ at, name, color, emoji }) => {
  const p = useIn(at, 14, 150);
  return (
    <div style={{ position: "absolute", top: 150, left: "50%", transform: `translate(-50%, ${(1 - p) * -200}px)`, background: color, color: C.white, fontFamily: F.kufi, fontWeight: 700, fontSize: 54, padding: "8px 46px", borderRadius: 18, direction: "rtl", boxShadow: "0 18px 40px rgba(0,0,0,.2)", whiteSpace: "nowrap", zIndex: 5 }}>
      {name} {emoji}
    </div>
  );
};

/** Vertical clip filling the whole phone screen. */
const VClipFull: React.FC<{ at: number; src: string; len: number; credit: string }> = ({ at, src, len, credit }) => {
  const { fps } = useVideoConfig();
  const t = useT();
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Sequence from={Math.round(at * fps)} layout="none"><Loop durationInFrames={Math.floor(len * fps)} layout="none">
        <AbsoluteFill style={{ transform: `scale(${1.02 + (t - at) * 0.01})` }}><OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} /></AbsoluteFill>
      </Loop></Sequence>
      <div style={{ position: "absolute", left: 50, top: 150 }}><Credit light>{credit}</Credit></div>
    </AbsoluteFill>
  );
};

/* ───────── 00 ───────── */
export const V00: React.FC = () => {
  const t = useT();
  const shake = t > 3.6 && t < 4.3 ? Math.sin(t * 90) * 10 * (4.3 - t) : 0;
  return (
    <>
      <Beat from={0} to={5.1}>
        <VClipFull at={0} src="tt/c_qatfarm.mp4" len={12} credit={"تيك توك · \u2066@dr.sheef\u2069"} />
        <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,.7) 75%)" }} />
        <Col top={980}>
          <Line text="هاللومية الصغيرة…" at={0.1} size={100} color={C.white} />
          <Line text="اسألها من وين أنتِ؟" at={1.9} size={80} color={C.white} weight={700} />
        </Col>
        {t > 3.55 ? <Center style={{ transform: `translateX(${shake}px)` }}><Pop at={3.6}><div style={{ background: C.red, color: C.white, fontFamily: F.kufi, fontWeight: 700, fontSize: 150, padding: "0 50px", borderRadius: 24, transform: "rotate(-4deg)", marginTop: -300 }}>وبتشب حرب!</div></Pop></Center> : null}
      </Beat>
      <Beat from={5.1} to={9.8}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 960, background: G.has }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 960, height: 960, background: G.qat }} />
        <div style={{ position: "absolute", right: 50, width: 560, top: 330, textAlign: "center" }}><Pop at={5.3}><H size={60} color={C.white}>الحساوية يقولون:</H><H size={130} color={C.white}>حساوي 💚</H></Pop></div>
        <Vid at={6.0} src="tt/c_hasfest.mp4" len={7} x={70} y={230} w={360} ih={600} rot={-3} credit={"\u2066@thebanker.reviews\u2069"} />
        <div style={{ position: "absolute", left: 50, width: 560, top: 1210, textAlign: "center" }}><Pop at={7.4}><H size={60} color={C.white}>القطافة يقولون:</H><H size={130} color={C.white}>قطيفي 💙</H></Pop></div>
        <Vid at={8.0} src="tt/c_qatawjan.mp4" len={7} x={650} y={1040} w={360} ih={600} rot={3} credit={"\u2066@h7awj\u2069"} />
      </Beat>
      <Beat from={9.8} to={13.4}>
        <AbsoluteFill><Photo src="img/library.jpg" at={9.8} zoom={0.1} /></AbsoluteFill>
        <AbsoluteFill style={{ background: "rgba(16,20,24,.6)" }} />
        <Center>
          <Line text="ما راح نحكم بالعاطفة…" at={10.0} size={90} color={C.paper} style={{ maxWidth: 900 }} />
          <Pop at={12.4}><div style={{ marginTop: 40, background: C.gold, color: C.ink, fontFamily: F.kufi, fontWeight: 700, fontSize: 110, padding: "6px 50px", borderRadius: 22 }}>بنفتح الكتب 📚</div></Pop>
        </Center>
      </Beat>
      <Beat from={13.4} to={20.4}>
        <Col top={330}><H size={76}>كل معلومة…</H><H size={90}><Mark at={15.2} color={C.teal}>بمصدرها</Mark></H></Col>
        <Seal at={15.5} k="ok" x={540} y={760} size={66} rot={-6} />
        <Seal at={17.3} k="claim" x={540} y={960} size={66} rot={4} />
        <Seal at={19.2} k="open" x={540} y={1160} size={66} rot={-3} />
      </Beat>
    </>
  );
};

/* ───────── 01 · Team Hasawi ───────── */
export const V01: React.FC = () => {
  const t = useT();
  return (
    <>
      <VTeam at={0.05} name="فريق الحساوي" color={G.has} emoji="💚" />
      <Beat from={1.7} to={13.1}>
        <Vid at={1.9} src="tt/c_ahsafarm.mp4" len={14} x={60} y={280} w={960} ih={534} rot={2} credit={"مزرعة لومي في الأحساء · تيك توك \u2066@saudi_farms\u2069"} />
        <Col top={950}>
          <Pop at={3.8}><H size={52} color={C.mute}>وهذي ما فيها نقاش:</H></Pop>
          <Line text="الأحساء اليوم" at={5.4} size={92} />
          <H size={92}><Mark at={6.5} color={G.has}>أكبر مصدر للومي</Mark></H>
          <Line text="في المملكة 🇸🇦" at={8.8} size={80} />
        </Col>
        <Tag at={11.9} text="«لومي حساوي» 💚" x={700} y={860} bg={G.has} size={60} rot={-4} />
      </Beat>
      <Beat from={13.1} to={30.2}>
        <Card at={13.2} x={50} y={270} w={520} rot={-2} pad={10}><Doc src="img/saudipedia.jpg" boxes={[[0, 85, 100, 15, 15.2, "rgba(141,198,63,.35)"]]} /><Src>سعوديبيديا</Src></Card>
        <Vid at={21.9} src="tt/c_fest1.mp4" len={10} x={600} y={300} w={410} ih={680} rot={4} from="right" credit={"المهرجان · \u2066@thebanker.reviews\u2069"} />
        <Col top={1000} style={{ textAlign: "right" }}>
          <Pop at={15.3}><H size={50}>🌴 ثاني منتج زراعي في الأحساء <span style={{ color: G.has }}>بعد التمر</span></H></Pop>
          <Pop at={19.1}><H size={50} style={{ marginTop: 10 }}>🌳 أكثر من <span style={{ color: G.has }}><Count at={19.3} to={100000} dur={1.2} /></span> شجرة مثمرة</H></Pop>
          <Pop at={21.9}><H size={50} style={{ marginTop: 10 }}>🎪 مهرجان <Mark at={23.3} color={C.gold}>سنوي</Mark> «مهرجان الليمون الحساوي»</H></Pop>
        </Col>
        <Tag at={27.3} text="أول نسخة: ٢٠٢٤" x={300} y={960} bg={C.ink} size={46} rot={-3} />
        <Seal at={28.9} k="ok" x={330} y={620} size={64} />
      </Beat>
      <Beat from={30.2} to={41.5}>
        <Col top={280}>
          <Pop at={30.3}><H size={44} color={C.mute}>من الكتب القديمة 📚</H></Pop>
          <Pop at={32.8}><H size={70}>F. S. Vidal · <span style={{ color: C.mute }}>واحة الأحساء</span></H></Pop>
          <Pop at={35.5}><H size={50} color={C.mute}>دراسة أرامكو · سنة ١٩٥٥ · ص١٥٦</H></Pop>
        </Col>
        <Card at={37.3} x={60} y={600} w={960} rot={-1} pad={14}><Doc src="img/vidal_crop.jpg" boxes={[[36, 37, 64, 11, 39.3], [0, 47, 30, 11, 40.2]]} /></Card>
        <Col top={1150}><Line text="«الليمون الحلو… والليمون الحامض»" at={39.4} size={62} color={G.has} /></Col>
        <Seal at={40.9} k="ok" x={820} y={590} size={60} />
      </Beat>
      <Beat from={41.5} to={51.2}>
        <Col top={260}>
          <Pop at={41.7}><H size={56}>محمد بن عبدالله آل عبدالقادر</H></Pop>
          <Pop at={42.4}><H size={44} color={C.mute}>المؤرخ الحساوي</H></Pop>
          <Pop at={45.5}><H size={58} style={{ marginTop: 16 }}>📖 «تحفة المستفيد بتاريخ الأحساء»</H></Pop>
          <Pop at={47.8}><H size={44} color={C.mute}>باب: الفواكه</H></Pop>
        </Col>
        <Card at={42.8} x={60} y={760} w={960} rot={-1.5} pad={14}><Doc src="img/tuhfa_crop.jpg" boxes={[[7, 24, 13, 10, 49.6], [79.5, 34.5, 8.5, 10, 50.2]]} /></Card>
        <Col top={1260}><Pop at={49.6}><H size={90} color={G.has}>«والليمون بكثرة»</H></Pop></Col>
        <Seal at={50.6} k="ok" x={820} y={760} size={62} />
      </Beat>
      <Beat from={51.2} to={71.4}>
        <Card at={51.6} x={60} y={270} w={960} rot={-1.5} pad={10}><Doc src="img/slowfood.jpg" /><Src dir="ltr">Slow Food Foundation · Ark of Taste · 2024</Src></Card>
        <Col top={820}>
          {t < 64.7 ? <>
            <Pop at={53.1}><H size={60}>🇮🇹 مؤسسة إيطالية عالمية</H></Pop>
            <Pop at={55.1}><H size={46} color={C.mute} style={{ marginTop: 10 }}>سجّلته في قائمة الأطعمة المهددة بالاندثار</H></Pop>
          </> : <>
            <Pop at={64.8}><H size={66} color={C.red}>بس انتبهوا 👀</H></Pop>
            <Pop at={65.9}><H size={54} style={{ marginTop: 6 }}>🔍 المصدر التاريخي؟ <span style={{ color: C.red }}>ولا مرجع</span></H></Pop>
          </>}
        </Col>
        <Card at={60.5} x={60} y={1050} w={960} rot={0.6} pad={26}>
          <div style={{ fontFamily: "Georgia, serif", fontSize: 38, color: C.ink, direction: "ltr", lineHeight: 1.45 }}>
            “…the cultivation of Hassawi lemons has <Mark at={61.6} color="rgba(255,214,0,.7)" textColor={C.ink}>spread to nearby regions</Mark> … like <Mark at={62.6} color="rgba(255,214,0,.7)" textColor={C.ink}>Qatif</Mark>…”
          </div>
          <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 40, color: G.has, direction: "rtl", marginTop: 8 }}>«انتشر من الأحساء… للقطيف»</div>
        </Card>
        <Seal at={69.4} k="claim" x={540} y={620} size={62} rot={5} />
      </Beat>
    </>
  );
};

/* ───────── 02 · Team Qatifi ───────── */
export const V02: React.FC = () => (
  <>
    <VTeam at={0.1} name="فريق القطيفي" color={G.qat} emoji="💙" />
    <Beat from={2.2} to={12.0}>
      <Col top={300}><Pop at={2.3}><H size={50} color={C.mute}>أولًا، الاسم</H></Pop></Col>
      <Card at={2.4} x={40} y={420} w={1000} rot={-0.8} pad={12}><Doc src="img/saudipedia_intro.jpg" boxes={[[62, 14, 16.5, 24, 7.5, "rgba(31,95,168,.35)"]]} /><Src>سعوديبيديا</Src></Card>
      <Col top={720}><Pop at={7.5}><H size={104} color={G.qat}>«الليمون القطيفي»</H></Pop></Col>
      <Seal at={8.2} k="ok" x={800} y={400} size={58} />
      <Tag at={9.2} text="بس الاسم ≠ الأصل" x={540} y={1000} bg={C.ink} size={62} rot={-2} />
    </Beat>
    <Beat from={12.0} to={22.0}>
      <Card at={14.2} x={300} y={260} w={420} rot={3} pad={10}><Doc src="img/lorimer_697.jpg" /></Card>
      <Col top={940}>
        <Pop at={14.2}><H size={50} color={C.mute}>أقدم وثيقة لقيناها تذكره في الواحتين:</H></Pop>
        <Pop at={17.9}><H size={84} style={{ marginTop: 10 }}>📘 «دليل الخليج»</H></Pop>
        <Pop at={18.8}><H size={50} color={C.mute}>J. G. Lorimer · بريطاني</H></Pop>
        <Pop at={20.2}><div style={{ display: "inline-block", marginTop: 16, background: C.ink, color: C.paper, fontFamily: F.kufi, fontWeight: 700, fontSize: 100, padding: "0 40px", borderRadius: 18 }}>١٩٠٨</div></Pop>
      </Col>
    </Beat>
    <Beat from={22.0} to={34.1}>
      <Col top={270}><Pop at={22.1}><H size={62} color={G.has}>عن الأحساء 💚 <span style={{ fontSize: 34, color: C.mute }}>ص٦٥٦</span></H></Pop></Col>
      <Card at={22.3} x={30} y={370} w={1020} rot={-0.5} pad={10}><Doc src="img/lorimer_697_crop.jpg" boxes={[[41.3, 30, 41.3, 23.1, 23.6], [43.2, 76.9, 18.1, 20.8, 26.2, "rgba(215,38,61,.35)"]]} /></Card>
      <Col top={590}><Pop at={24.0}><H size={54}>«ليمون حلو وليمون حامض»</H></Pop><Pop at={26.2}><H size={54} color={C.red}>بس «الفواكه رديئة» 👎</H></Pop></Col>
      <Col top={830}><Pop at={27.7}><H size={62} color={G.qat}>عن القطيف 💙 <span style={{ fontSize: 34, color: C.mute }}>ص١٥٤٣</span></H></Pop></Col>
      <Card at={27.9} x={30} y={930} w={1020} rot={0.4} pad={10}><Doc src="img/lorimer_1622_crop.jpg" boxes={[[50.1, 9.1, 45.4, 29.5, 29.2, "rgba(31,95,168,.3)"], [79.7, 39.8, 14.5, 30.7, 32.0]]} /></Card>
      <Col top={1110}><Pop at={30.4}><H size={56} color={G.qat}>«وفيرة وجودتها مقبولة» 👍</H></Pop></Col>
    </Beat>
    <Beat from={34.1} to={39.8}>
      <Col top={270}><Pop at={34.2}><H size={70}>في ١٩٠٨…</H></Pop></Col>
      {([["الأحساء 💚", G.has, 380, "رديئة"], ["القطيف 💙", G.qat, 760, "مقبولة"]] as const).map(([n, col, y, q], i) => (
        <Card key={i} at={34.6 + i * 0.25} x={110} y={y} w={860} rot={i ? 1.5 : -1.5} pad={30} style={{ borderTop: `16px solid ${col}` }}>
          <div style={{ direction: "rtl", textAlign: "center" }}>
            <H size={66} color={col}>{n}</H>
            <Pop at={36.2}><H size={50}>الليمون: موجود ✓</H></Pop>
            <Pop at={37.9}><H size={50} color={i ? G.qat : C.red}>الجودة: {q}</H></Pop>
          </div>
        </Card>
      ))}
      <Tag at={38.4} text="القطيف أحسن تقييم 💙" x={540} y={1210} bg={G.qat} size={60} />
    </Beat>
    <Beat from={39.8} to={51.7}>
      <Col top={270}>
        <Pop at={41.9}><H size={48} color={C.mute}>قصة الشتلات · المتداول:</H></Pop>
        <Pop at={42.8}><H size={58}>مزارعين الأحساء جابوا الشتلات من القطيف</H></Pop>
      </Col>
      <Vid at={40.2} src="tt/c_seed.mp4" len={12} x={560} y={500} w={440} ih={680} rot={3} credit={"مشتل في الأحساء · \u2066@saudi_farms\u2069"} />
      <Vid at={40.6} src="tt/c_pile.mp4" len={9} x={80} y={530} w={440} ih={680} rot={-3} credit={"مزرعة في القطيف · \u2066@dr.sheef\u2069"} />
      <Col top={1330}><Pop at={46.4}><H size={56}>🔍 دوّرنا في الكتب… <span style={{ color: C.red }}>ولا مصدر</span></H></Pop></Col>
      <Seal at={48.4} k="claim" x={540} y={880} size={74} rot={-8} />
    </Beat>
  </>
);

/* ───────── 03 · Surprise ───────── */
const ROUTE: [string, number][] = [["الهند", 29.3], ["عُمان", 32.2], ["البصرة", 34.3], ["العراق", 35.0], ["الشام", 35.6]];
export const V03: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={3.0}>
        <Center><Pop at={0.1}><H size={90} color={C.mute}>بس المفاجأة…</H></Pop><Pop at={1.5}><div style={{ background: C.red, color: C.white, fontFamily: F.kufi, fontWeight: 700, fontSize: 120, padding: "0 46px", borderRadius: 24, transform: "rotate(-3deg)", marginTop: 20 }}>ولا واحد فيهم!</div></Pop></Center>
      </Beat>
      <Beat from={3.0} to={12.9}>
        <Card at={3.1} x={140} y={240} w={800} h={560} rot={-3} pad={12}><Photo src="img/tree3.jpg" at={3.1} /></Card>
        <Col top={830}><Pop at={5.0}><div style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: 56, color: C.ink }}>Citrus aurantiifolia</div></Pop></Col>
        <Card at={6.8} x={80} y={940} w={920} rot={2} pad={0} bg="#123E2C" style={{ overflow: "hidden" }}>
          <div style={{ direction: "rtl", padding: 36, color: "#F3E6B8", fontFamily: F.ui }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: F.kufi, fontWeight: 700, fontSize: 46 }}><span>جواز سفر</span><span>🛂</span></div>
            <div style={{ display: "flex", gap: 30, marginTop: 24 }}>
              <div style={{ width: 190, height: 220, borderRadius: 16, overflow: "hidden", background: "#fff" }}><Img src={staticFile("img/half.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "75% 50%" }} /></div>
              <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.6 }}>
                <div>الاسم: <b>اللومي</b></div>
                <div>بلد المنشأ: <b>جنوب شرق آسيا</b></div>
                <div>الجنسية: <b style={{ color: "#FFD45E" }}>آسيوي 😂</b></div>
              </div>
            </div>
          </div>
        </Card>
        <Col top={890}><Pop at={10.3}><H size={28} color={C.mute}>المصدر: University of Arizona Campus Arboretum</H></Pop></Col>
        <Seal at={11.8} k="ok" x={820} y={300} size={62} />
      </Beat>
      <Beat from={12.9} to={21.7}>
        <Col top={420}>
          <Pop at={13.0}><H size={92}>ومتى وصل الخليج؟ 🚢</H></Pop>
          <Pop at={16.3}><H size={66} color={C.mute} style={{ marginTop: 50 }}>المراجع تقول: <Mark at={17.3} color={C.gold} textColor={C.ink}>«يُعتقد»</Mark></H></Pop>
          <Pop at={18.0}><H size={66} style={{ marginTop: 20 }}>التجار العرب… في حدود <span style={{ color: C.gold }}>القرن العاشر الميلادي</span></H></Pop>
        </Col>
        <Seal at={14.5} k="open" x={540} y={1180} size={70} rot={6} />
      </Beat>
      <Beat from={21.7} to={36.4}>
        <Parchment at={21.8} title="مروج الذهب — المسعودي" sub="عاش في القرن العاشر · توفي سنة ٣٤٦هـ" x={40} y={260} w={1000}>
          «شجر <Mark at={26.8} color="rgba(184,137,43,.45)" textColor={C.ink}>النارنج والأترج المدوّر</Mark> حُمل من <Mark at={29.2} color="rgba(184,137,43,.45)" textColor={C.ink}>أرض الهند</Mark> بعد الثلثمائة، فزُرع <Mark at={32.1} color="rgba(184,137,43,.45)" textColor={C.ink}>بعُمان</Mark>، ثم نُقل إلى البصرة والعراق والشام»
        </Parchment>
        <div style={{ position: "absolute", top: 1100, left: 70, right: 70, height: 140 }}>
          <div style={{ position: "absolute", top: 58, right: 50, height: 8, background: C.gold, width: `${ramp(t, 29.3, 35.7) * 88}%`, borderRadius: 4 }} />
          {ROUTE.map(([n, at], i) => (
            <div key={n} style={{ position: "absolute", right: `${i * 20}%`, top: 0, textAlign: "center", width: 160, marginRight: -20 }}>
              <Pop at={at}><div style={{ margin: "40px auto 0", width: 44, height: 44, borderRadius: 22, background: C.red, border: "6px solid #fff", boxShadow: "0 4px 10px rgba(0,0,0,.25)" }} /><H size={40}>{n}</H></Pop>
            </div>
          ))}
        </div>
        <Seal at={36.0} k="ok" x={830} y={280} size={54} />
      </Beat>
      <Beat from={36.4} to={44.8}>
        <Col top={420}>
          <Pop at={36.5}><H size={74}>يعني الحمضيات جات من الهند… عن طريق البحر 🌊</H></Pop>
          <Pop at={39.8}><div style={{ marginTop: 60, display: "inline-block", border: `5px dashed ${C.red}`, borderRadius: 20, padding: "16px 34px" }}><H size={60} color={C.red}>⚠ بس ما ذكر «اللومي» بالاسم</H></div></Pop>
          <Pop at={42.3}><H size={54} color={C.mute} style={{ marginTop: 50 }}>وما نقوّله أكثر من اللي قاله</H></Pop>
        </Col>
      </Beat>
    </>
  );
};

/* ───────── 04 · Hajar ───────── */
export const V04: React.FC = () => {
  const t = useT();
  const ring = useIn(23.2, 14, 90);
  return (
    <>
      <Beat from={0} to={3.0}>
        <Center><Line text="وقبل لا نحكم…" at={0.2} size={110} /><Pop at={1.5}><H size={70} color={C.mute}>لازم تعرفون شي</H></Pop></Center>
      </Beat>
      <Beat from={3.0} to={12.4}>
        <Parchment at={3.1} title="معجم البلدان — ياقوت الحموي" sub="مادة «البحرين» · ج١" x={40} y={330} w={1000}>
          «البحرين: <Mark at={7.8} color="rgba(184,137,43,.45)" textColor={C.ink}>اسم جامع لبلاد</Mark> على ساحل بحر الهند <Mark at={10.8} color="rgba(184,137,43,.45)" textColor={C.ink}>بين البصرة وعمان</Mark>»
        </Parchment>
        <div style={{ position: "absolute", top: 1200, left: 200, right: 200, height: 10 }}>
          <div style={{ position: "absolute", right: 0, height: 10, width: `${ramp(t, 10.8, 11.6) * 100}%`, background: C.gold, borderRadius: 5 }} />
          <div style={{ position: "absolute", right: -60, top: -80 }}><Pop at={10.8}><H size={48}>البصرة</H></Pop></div>
          <div style={{ position: "absolute", left: -60, top: -80 }}><Pop at={11.5}><H size={48}>عُمان</H></Pop></div>
        </div>
      </Beat>
      <Beat from={12.4} to={23.0}>
        <Col top={280}>
          <Pop at={12.5}><H size={54} color={C.mute}>وينقل عن أبي عبيدة:</H></Pop>
          <Pop at={14.3}><H size={80}>«والبحرين هي…»</H></Pop>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "26px 0", marginTop: 30, direction: "rtl" }}>
            <Place at={15.2} name="الخط" />
            <Place at={16.0} name="القطيف 💙" col={G.qat} />
            <Place at={16.8} name="الآرة" />
            <Place at={17.6} name="هجر 💚" col={G.has} />
          </div>
          <Pop at={18.5}><div style={{ marginTop: 60, background: "#F7EEDB", border: `3px solid ${C.gold}`, borderRadius: 24, padding: "24px 30px" }}>
            <div style={{ fontFamily: F.quran, fontSize: 60, color: C.ink }}>«<Mark at={19.8} color="rgba(184,137,43,.45)" textColor={C.ink}>ناحية البحرين كلها هجر</Mark>… <Mark at={22.0} color={G.has}>وهو الصواب</Mark>»</div>
            <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 26, color: C.gold }}>ياقوت الحموي · مادة «هَجَر» · ج٥</div>
          </div></Pop>
        </Col>
        <Seal at={22.4} k="ok" x={780} y={1260} size={56} />
      </Beat>
      <Beat from={23.0} to={29.7}>
        <Col top={330}>
          <div style={{ position: "relative", margin: "0 auto", width: 920, height: 620, borderRadius: 310, border: `10px solid ${C.gold}`, background: "rgba(184,137,43,.08)", transform: `scale(${0.7 + 0.3 * ring})`, opacity: ring, display: "flex", alignItems: "center", justifyContent: "center", gap: 40, direction: "rtl" }}>
            <div style={{ position: "absolute", top: -60, background: C.gold, color: C.white, fontFamily: F.kufi, fontWeight: 700, fontSize: 60, padding: "4px 36px", borderRadius: 16 }}>هجر / البحرين</div>
            <Pop at={23.4}><div style={{ width: 300, height: 300, borderRadius: 150, background: G.has, color: C.white, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.kufi, fontWeight: 700, fontSize: 60 }}>الأحساء</div></Pop>
            <Pop at={24.1}><div style={{ width: 300, height: 300, borderRadius: 150, background: G.qat, color: C.white, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.kufi, fontWeight: 700, fontSize: 60 }}>القطيف</div></Pop>
          </div>
          <Pop at={25.0}><H size={64} style={{ marginTop: 40 }}>كانوا تحت <Mark at={25.5} color={C.gold}>اسم واحد</Mark></H></Pop>
        </Col>
        <Tag at={27.8} text="أخوين من نفس البيت 🏠🤝" x={540} y={1240} bg={C.ink} size={58} rot={-3} />
      </Beat>
    </>
  );
};

/* ───────── 05 · Verdict ───────── */
const VRow: React.FC<{ at: number; k: SealKind; text: string; sub?: string }> = ({ at, k, text, sub }) => {
  const p = useIn(at, 13, 170);
  const t = useT();
  if (t < at - 0.05) return null;
  const [lab, col] = SEAL[k];
  return (
    <div style={{ direction: "rtl", opacity: p, transform: `translateX(${(1 - p) * -80}px)`, margin: "0 0 30px", textAlign: "right" }}>
      <span style={{ display: "inline-block", border: `5px solid ${col}`, color: col, borderRadius: 14, fontFamily: F.kufi, fontWeight: 700, fontSize: 36, padding: "0 14px", transform: `rotate(-3deg) scale(${0.5 + 0.5 * p})` }}>{lab}</span>
      <div style={{ fontFamily: F.ui, fontWeight: 800, fontSize: 56, color: C.ink, lineHeight: 1.25 }}>{text}{sub ? <span style={{ color: C.mute, fontSize: 40 }}> {sub}</span> : null}</div>
    </div>
  );
};
export const V05: React.FC = () => {
  const t = useT();
  const drop = useIn(41.1, 10, 200);
  return (
    <>
      <Beat from={0} to={3.5}>
        <Center><Pop at={0.15}><div style={{ fontSize: 200 }}>⚖️</div></Pop><Line text="الحكم… بالمصادر، مو بالعاطفة" at={0.2} size={86} style={{ maxWidth: 940 }} /></Center>
      </Beat>
      <Beat from={3.5} to={26.3}>
        <div style={{ position: "absolute", right: 70, top: 260, left: 70 }}>
          <VRow at={3.6} k="ok" text="الأصل الأول: آسيوي" sub="— لا حساوي ولا قطيفي" />
          <VRow at={7.8} k="ok" text="في ١٩٠٨ موجود في الاثنين" sub="— لوريمر" />
          <VRow at={14.3} k="claim" text="«انتشر من الأحساء للقطيف»" />
          <VRow at={18.2} k="claim" text="«الشتلات جات من القطيف»" />
          <VRow at={21.7} k="open" text="مين زرعه أول؟" sub="— ما لقينا كتاب واحد يقول" />
        </div>
      </Beat>
      <Beat from={26.3} to={38.6}>
        <Col top={250}><Pop at={26.4}><H size={64}>النتيجة على جولتين</H></Pop></Col>
        <Card at={26.5} x={110} y={370} w={860} rot={-1.5} pad={30} style={{ borderTop: `16px solid ${G.has}` }}>
          <div style={{ direction: "rtl", textAlign: "center" }}>
            <H size={46} color={C.mute}>جولة «اليوم»</H>
            <Pop at={27.4}><H size={100} color={G.has}>الأحساء 👑</H></Pop>
            <Pop at={29.1}><H size={44}>أكبر مصدر للومي في المملكة</H></Pop>
            <Pop at={31.0}><H size={44} color={G.has}>وعشان كذا اسمه «حساوي»</H></Pop>
          </div>
        </Card>
        <Card at={32.9} x={110} y={830} w={860} rot={1.5} pad={30} style={{ borderTop: `16px solid ${C.gold}` }}>
          <div style={{ direction: "rtl", textAlign: "center" }}>
            <H size={46} color={C.mute}>جولة «الأصل الأول»</H>
            <Pop at={33.4}><H size={100}><span style={{ color: G.has }}>١</span> – <span style={{ color: G.qat }}>١</span></H></Pop>
            <Pop at={34.2}><H size={54} color={C.gold}>تعادل 🤝</H></Pop>
            <Pop at={35.8}><H size={40} color={C.mute}>الكتب ما قالتها… ولا راح نقولها عنها</H></Pop>
          </div>
        </Card>
      </Beat>
      <Beat from={38.6} to={43.3}>
        <AbsoluteFill><Photo src="img/kabsa_red.jpg" at={38.6} zoom={0.1} origin="40% 45%" /></AbsoluteFill>
        <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.6) 0%, rgba(0,0,0,0) 30%)" }} />
        <Col top={240}><Line text="والنتيجة الأكيدة الوحيدة؟" at={38.7} size={80} color={C.white} /></Col>
        {t > 41.05 ? <div style={{ position: "absolute", left: 420, top: interpolate(drop, [0, 1], [-300, 820]), width: 240, height: 240, borderRadius: 120, overflow: "hidden", transform: `rotate(${(1 - drop) * 90}deg)`, boxShadow: "0 20px 40px rgba(0,0,0,.4)" }}><Img src={staticFile("img/half.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "75% 50%" }} /></div> : null}
        <Col top={1220}><Pop at={41.2}><div style={{ display: "inline-block", background: C.white, borderRadius: 20, padding: "6px 34px" }}><H size={64}>الاثنين يحطونه على نفس الكبسة 😄</H></div></Pop></Col>
      </Beat>
      <Beat from={43.3} to={60}>
        <AbsoluteFill style={{ background: C.ink }} />
        <Col top={560}>
          <Pop at={43.4}><H size={100} color={C.paper}>عندك مصدر أقدم؟ 📜</H></Pop>
          <Pop at={44.7}><H size={60} color={C.gold} style={{ marginTop: 30 }}>حطه في التعليقات… وإذا ثبت، نسوي له حلقة</H></Pop>
          <Pop at={46.6}><Img src={staticFile("img/logo-paper.png")} style={{ height: 170, marginTop: 70 }} /></Pop>
        </Col>
      </Beat>
    </>
  );
};

/* ───────── captions ───────── */
type W = [string, number];
const chunks = (ws: W[], end: number) => {
  const out: { words: W[]; from: number; to: number }[] = [];
  let cur: W[] = [];
  ws.forEach((w, i) => {
    cur.push(w);
    const next = ws[i + 1];
    const brk = !next || cur.length >= 4 || /[.،؟!…:»]$/.test(w[0]) || next[1] - w[1] > 0.9;
    if (brk) { out.push({ words: cur, from: cur[0][1], to: next ? Math.min(next[1], cur[cur.length - 1][1] + 1.6) : Math.min(end, cur[cur.length - 1][1] + 1.6) }); cur = []; }
  });
  return out;
};
// moments where the big on-screen text already says the line
export const HIDE: Record<string, [number, number][]> = {
  "00": [[0, 5.1], [5.1, 9.8], [9.8, 13.4]], "02": [[46.3, 51.7]], "03": [[0, 3.0]], "04": [[0, 3.0]], "05": [[0, 3.5], [38.6, 99]],
};
export const Captions: React.FC<{ words: W[]; voice: number; hide: [number, number][] }> = ({ words, voice, hide }) => {
  const t = useT();
  const list = chunks(words, voice + 0.3);
  const c = list.find((k) => t >= k.from - 0.05 && t < k.to);
  if (!c || hide.some(([x, y]) => t >= x && t < y)) return null;
  const p = ramp(t, c.from - 0.05, c.from + 0.12);
  return (
    <div style={{ position: "absolute", top: 1430, left: 40, right: 40, display: "flex", justifyContent: "center" }}>
      <div style={{ direction: "rtl", fontFamily: F.ui, fontWeight: 800, fontSize: 66, lineHeight: 1.35, background: "rgba(23,23,26,.92)", borderRadius: 26, padding: "14px 32px", transform: `scale(${0.85 + 0.15 * p})`, opacity: p, boxShadow: "0 14px 30px rgba(0,0,0,.25)", textAlign: "center" }}>
        {c.words.map(([w, s], i) => {
          const on = t >= s - 0.03;
          const now = on && (i === c.words.length - 1 || t < c.words[i + 1][1]);
          return <React.Fragment key={i}>{i ? " " : null}<span style={{ color: now ? C.gold : on ? C.white : "rgba(255,255,255,.45)" }}>{w}</span></React.Fragment>;
        })}
      </div>
    </div>
  );
};
