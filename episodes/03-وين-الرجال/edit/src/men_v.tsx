// Native 9:16 scenes for episode 3. Beat times match the 16:9 scenes so the same sound cues line up.
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, F, Beat, Card, Center, Line, Mark, Stamp, Count, useIn, useT, ramp, Reply } from "./kit";
import { H, Pop, Seal, Src, Parchment, Tag, Vid } from "./ui";
import { Dark, Strike, Typed, Row, Scale, LAW, Man } from "./men";

const Col: React.FC<{ top: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ top, children, style }) => (
  <div style={{ position: "absolute", top, left: 60, right: 60, direction: "rtl", textAlign: "center", ...style }}>{children}</div>
);
const VVerse: React.FC<{ at: number; text: string; ref_: string }> = ({ at, text, ref_ }) => {
  const p = useIn(at, 20, 90);
  return (
    <Center style={{ paddingBottom: 160 }}>
      <div style={{ opacity: p, transform: `scale(${0.94 + 0.06 * p})`, background: "rgba(255,253,248,.93)", border: `3px solid ${C.gold}`, outline: `1px solid ${C.gold}`, outlineOffset: 10, borderRadius: 30, padding: "70px 60px", width: 920 }}>
        <div style={{ fontFamily: F.quran, fontSize: 104, color: C.ink, lineHeight: 1.8, direction: "rtl" }}>{text}</div>
        <div style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 40, color: C.gold, marginTop: 20 }}>{ref_}</div>
      </div>
    </Center>
  );
};
const Zoomed: React.FC<{ k: number; w: number; h: number; children: React.ReactNode }> = ({ k, w, h, children }) => (
  <div style={{ width: w * k, height: h * k, margin: "0 auto", position: "relative" }}><div style={{ position: "absolute", left: 0, top: 0, width: w, transform: `scale(${k})`, transformOrigin: "0 0", direction: "ltr" }}>{children}</div></div>
);

export const V00: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={3.25} exit={0.15}>
        <Dark src="img/night1.jpg" at={0} k={0.25} origin="50% 60%" />
        <Row night n={6} h={560} gap={-150} phone={(i) => ramp(t, 1.7 + i * 0.1, 2.1 + i * 0.1)} />
        <Col top={330}><Line text="بنت تستنجد…" at={-0.4} size={150} color={C.white} /><Line text="وحولها رجال." at={1.8} size={110} color="#FFD9DE" /></Col>
      </Beat>
      <Beat from={3.3} to={6.95} exit={0.1}>
        <AbsoluteFill style={{ background: C.night }} />
        <Center style={{ paddingBottom: 200 }}>
          <Pop at={3.4}><H size={68} color="#A9B0BA">وأول سؤال سأله<br />بعض الناس:</H></Pop>
          <Pop at={5.2}><div style={{ marginTop: 60, background: C.white, borderRadius: 40, padding: "30px 40px", width: 940 }}><H size={128}><Strike at={6.75}><Typed text="وش كانت لابسة؟" at={5.6} dur={0.9} /></Strike></H></div></Pop>
        </Center>
      </Beat>
      <Beat from={7.0} to={10.4}>
        <AbsoluteFill style={{ background: C.red }} />
        <Center style={{ paddingBottom: 160 }}>
          <Pop at={7.05}><H size={72} color="#FFD9DE">وأنا عندي سؤال ثاني…</H></Pop>
          <Pop at={8.6} from={1.9}><div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 300, color: C.white, lineHeight: 1.15 }}>وين<br />الرجال؟</div></Pop>
        </Center>
      </Beat>
    </>
  );
};

export const V01: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={5.1}>
        <Dark src="img/phones2.jpg" at={0} k={0.45} />
        <Col top={480}>
          <Line text="مقطع انتشر الكلام عنه…" at={0.3} size={84} color={C.white} />
          <Pop at={2.2}><div style={{ marginTop: 40, fontFamily: F.ui, fontWeight: 800, fontSize: 160, color: "#FFB3BD" }}><Count at={2.3} to={1520000} dur={1.8} /></div></Pop>
          <Pop at={2.8}><H size={46} color="#C9CFD8">👁 مشاهدات تعليق واحد عن الواقعة<br />تيك توك، ٢٧ ديسمبر</H></Pop>
        </Col>
      </Beat>
      <Beat from={5.15} to={11.45}>
        <Col top={250}><Pop at={5.2}><H size={100}>وللأمانة:</H></Pop><Pop at={6.3}><H size={84} style={{ marginTop: 20 }}>🔍 البيان الرسمي؟<br /><span style={{ color: C.red }}>ما لقيناه</span></H></Pop></Col>
        <Seal at={7.9} k="open" x={540} y={760} size={80} rot={-6} />
        <Card at={8.9} x={110} y={890} w={860} rot={-1.5} from="pop" pad={34}><H size={80} style={{ textAlign: "center" }}>🎥 <Strike at={9.6}>نعرض المقطع</Strike></H></Card>
        <Card at={10.3} x={110} y={1120} w={860} rot={1.5} from="pop" pad={34}><H size={80} style={{ textAlign: "center" }}>👉 <Strike at={10.9}>نتهم أحد</Strike></H></Card>
      </Beat>
      <Beat from={11.55} to={21.3}>
        <Col top={210}><H size={92}>اللي يهمنا… <Mark at={13.0}>التعليقات</Mark></H></Col>
        <Reply at={13.5} x={90} y={500} w={900} rot={1.2} name="مستخدم" text="الي يقهر في ناس تقول البنت هي الغلطانه" likes="4,213" />
        <Reply at={15.4} x={90} y={820} w={900} rot={-1.6} name="مستخدم" text="المشكله لو ١٠٠ رجال كيف ولا احد دافع" likes="773" accent={C.teal} />
        <Reply at={19.6} x={200} y={1100} w={680} rot={1.6} name="مستخدم" text="الغلط من الكل" accent={C.red} />
        <Col top={1320}><Src>تعليقات حقيقية من تيك توك · الأسماء مخفية</Src></Col>
      </Beat>
      <Beat from={21.4} to={23.6}><Col top={430}><Pop at={21.45}><Scale tilt={Math.sin(t * 4) * 7} left="" right="" w={940} /></Pop><Pop at={21.9}><H size={110} style={{ marginTop: 10 }}>نحطها في الميزان</H></Pop></Col></Beat>
    </>
  );
};

export const V02: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={6.55}>
        <Card at={-0.8} x={110} y={250} w={860} rot={-2.5} pad={12} tape><Img src={staticFile("img/ep1.png")} style={{ width: "100%", display: "block", borderRadius: 14 }} /><Src>الحلقة الأولى</Src></Card>
        <Col top={880}><Line text="الستر واجب" at={3.0} size={150} /><Line text="على المرأة" at={4.2} size={104} color={C.mute} /><Pop at={5.2}><H size={72} style={{ marginTop: 16 }}><Mark at={5.6} color={C.teal}>وما تراجعنا عنها ✓</Mark></H></Pop></Col>
      </Beat>
      <Beat from={6.65} to={12.75}>
        <Col top={360}><Pop at={6.75}><H size={80} color={C.mute}>بس انتبه للفرق 👇</H></Pop><Line text="تقصيرها… إن حصل" at={8.2} size={104} style={{ marginTop: 40 }} /><Pop at={10.5}><div style={{ marginTop: 50, background: C.teal, borderRadius: 26, padding: "14px 20px" }}><H size={132} color={C.white}>حسابه عند الله</H></div></Pop></Col>
        <Stamp at={11.8} text="مو عندك أنت!" x={540} y={1200} size={130} />
      </Beat>
      <Beat from={12.85} to={17.15}>
        <Card at={12.9} x={90} y={330} w={900} rot={-2} from="right" pad={50}><H size={76} color={C.mute}>ذنبها</H><H size={110}>ما يعطيك <Mark at={14.2}>رخصة</Mark></H></Card>
        <Card at={14.9} x={90} y={850} w={900} rot={2} from="left" pad={50}><H size={76} color={C.mute}>غلطها</H><H size={110}>ما يمسح <Mark at={16.3}>غلطك</Mark></H></Card>
      </Beat>
      <Beat from={17.25} to={22.05}>
        <Dark src="img/quran1.jpg" at={17.3} k={0.62} />
        <Col top={330}>
          <Line text="سورة النور" at={17.4} size={150} color={C.white} />
          <div style={{ height: 270, marginTop: 50 }}>{t > 21.0 ? <Pop at={21.0}><div style={{ background: C.gold, borderRadius: 26, padding: "20px 56px" }}><H size={56} color={C.ink}>الآية ٣٠ · أولًا</H><H size={110} color={C.ink}>الرجال</H></div></Pop> : null}</div>
          <Pop at={19.6}><div style={{ background: "rgba(255,253,248,.16)", borderRadius: 26, padding: "20px 56px", marginTop: 40 }}><H size={56} color="#D9DCE2">الآية ٣١ · بعدها</H><H size={110} color={C.white}>المؤمنات</H></div></Pop>
        </Col>
      </Beat>
      <Beat from={22.1} to={25.1}><Dark src="img/quran1.jpg" at={17.3} k={0.62} /><VVerse at={22.15} text="﴿ قُل لِّلْمُؤْمِنِينَ يَغُضُّوا مِنْ أَبْصَارِهِمْ ﴾" ref_="النور · ٣٠" /></Beat>
      <Beat from={25.15} to={30.15}><Col top={440}><H size={130}>غضّوا</H><H size={110}><Strike at={27.5}>إذا كانت محتشمة</Strike></H><Pop at={27.85}><H size={90} color={C.mute} style={{ marginTop: 60 }}>الأمر لك أنت</H></Pop><Pop at={29.1} from={1.6}><H size={150} style={{ marginTop: 20 }}><Mark at={29.15} color={C.teal}>في كل حال</Mark></H></Pop></Col></Beat>
      <Beat from={30.2} to={39.2}>
        <Dark src="img/kaaba.jpg" at={30.2} k={0.5} />
        <Col top={380}><Pop at={30.4}><div style={{ background: C.gold, borderRadius: 20, padding: "8px 40px" }}><H size={66} color={C.ink}>📖 صحيح البخاري · ٦٢٢٨</H></div></Pop><Line text="الفضل بن العباس رديف النبي ﷺ في الحج" at={31.8} size={96} color={C.white} style={{ marginTop: 60 }} /><Pop at={36.1}><H size={90} color="#FFE3A8" style={{ marginTop: 50 }}>وجعل ينظر لامرأة<br />أعجبه حسنها</H></Pop></Col>
      </Beat>
      <Beat from={39.25} to={45.2}>
        <Col top={230}><Pop at={39.4}><H size={96}>وش سوى النبي ﷺ؟</H></Pop></Col>
        <Parchment at={41.7} title="صحيح البخاري" sub="حديث ٦٢٢٨" w={940} x={70} y={450}>«فأخذ بذقن الفضل <Mark at={43.2} color="rgba(255,214,0,.7)" textColor={C.ink}>فعدل وجهه</Mark> عن النظر إليها»</Parchment>
        <Col top={1130}><Pop at={43.5}><H size={140}>لفّ وجهه <Mark at={44.15}>هو</Mark></H></Pop></Col>
        <Seal at={44.5} k="ok" x={830} y={960} size={76} />
      </Beat>
    </>
  );
};

const VBig: React.FC<{ at: number; n: number; unit: string; bg: string }> = ({ at, n, unit, bg }) => (
  <Pop at={at}><div style={{ background: bg, borderRadius: 34, padding: "26px 40px", width: 800, margin: "0 auto 40px" }}><H size={190} color={C.white} style={{ lineHeight: 1.1 }}><Count at={at + 0.1} to={n} dur={n > 10 ? 0.9 : 0.3} /></H><H size={70} color={C.white}>{unit}</H></div></Pop>
);
export const V03: React.FC = () => {
  const t = useT();
  const scan = ramp(t, 17.4, 21.0);
  return (
    <>
      <Beat from={0} to={13.2}>
        <Dark src="img/gavel.jpg" at={-2} k={0.35} />
        <Col top={210}><Pop at={-0.6}><H size={96} color={C.white}>نظام مكافحة التحرش</H></Pop><Pop at={2.6}><H size={50} color="#D9C39A">{t < 7.85 ? "المادة السادسة · الحد الأعلى" : "الحالات المشددة · مثل تكرار الجريمة"}</H></Pop></Col>
        <Beat from={3.0} to={7.75} exit={0.15}><Col top={520}><Pop at={3.4}><div style={{ background: C.red, borderRadius: 34, padding: "26px 40px", width: 800, margin: "0 auto 40px" }}><H size={190} color={C.white} style={{ lineHeight: 1.1 }}>سنتين</H><H size={70} color={C.white}>سجن</H></div></Pop><VBig at={5.4} n={100000} unit="ريال غرامة" bg={C.ink} /><Pop at={6.6}><H size={60} color={C.white}>أو وحدة منهم</H></Pop></Col></Beat>
        <Beat from={7.9} to={13.2}><Col top={520}><VBig at={10.9} n={5} unit="سنوات سجن" bg={C.red} /><VBig at={11.8} n={300000} unit="ريال غرامة" bg={C.ink} /></Col></Beat>
      </Beat>
      <Beat from={13.25} to={17.1}><Col top={440}><Pop at={13.3}><H size={110} color={C.mute}>واللي <span style={{ color: C.ink }}>يحرّض</span><br />أو <span style={{ color: C.ink }}>يساعد</span>؟</H></Pop><Pop at={13.9}><H size={52} color={C.gold} style={{ marginTop: 10 }}>المادة السابعة</H></Pop></Col><Stamp at={15.4} text="نفس العقوبة" x={540} y={1080} size={150} /></Beat>
      <Beat from={17.15} to={22.75}>
        <Card at={17.2} x={60} y={190} w={960} rot={0.6} pad={40}>
          {LAW.map((l, i) => <div key={i} style={{ fontFamily: i ? F.quran : F.kufi, fontWeight: i ? 400 : 700, fontSize: i ? 36 : 48, lineHeight: 1.5, direction: "rtl", textAlign: i ? "right" : "center", color: C.ink, marginBottom: 8 }}>{l}</div>)}
          <Src>نص النظام · مختصر من المواد ١ و٣ و٦ و٧</Src>
        </Card>
        {t < 21.5 ? <div style={{ position: "absolute", left: 540 + Math.sin(t * 2.6) * 300, top: 260 + scan * 380, fontSize: 190, transform: "translate(-50%,-20%)" }}>🔍</div> : null}
        <Col top={960}><Pop at={19.0}><div style={{ background: C.white, border: `5px solid ${C.ink}`, borderRadius: 22, padding: "10px 20px" }}><H size={68}>«إلا إذا كان لبسها كذا»</H></div></Pop>
          {t > 21.5 ? <Pop at={21.55} from={1.8}><div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 40, marginTop: 20 }}><H size={220} color={C.red} style={{ lineHeight: 1 }}>0</H><H size={90} color={C.red}>ما هي موجودة</H></div></Pop> : null}</Col>
      </Beat>
      <Beat from={22.8} to={28.6}>
        <Col top={250}><Pop at={22.9}><H size={84}>وللإنصاف: <span style={{ color: C.red }}>البلاغ الكيدي</span><br />عليه عقوبة بعد</H></Pop></Col>
        <Col top={600}><Pop at={24.0}><Zoomed k={0.86} w={1100} h={620}><Scale tilt={14 * (1 - ramp(t, 26.3, 27.4))} left="المتحرش" right="المدّعي كيدًا" w={1100} /></Zoomed></Pop></Col>
        <Tag at={27.0} text="العدل للطرفين" x={540} y={1270} bg={C.teal} size={84} rot={0} />
      </Beat>
    </>
  );
};

export const V04: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={-1} to={2.55}><Dark src="img/phones1.jpg" at={0} k={0.4} /><Col top={520}><Line text="ليش واقفين يتفرجون…" at={-0.3} size={170} color={C.white} /><Pop at={1.2}><H size={130} color="#FFB3BD" style={{ marginTop: 40 }}>ومحّد سوّى شي؟</H></Pop></Col></Beat>
      <Beat from={2.6} to={6.7}><Col top={520}><Pop at={2.7}><H size={76} color={C.mute}>🧠 علم النفس<br />عنده اسم لهالشي</H></Pop><Pop at={5.05} from={1.5}><H size={160} style={{ marginTop: 30 }}><Mark at={5.1} color={C.teal}>تأثير المتفرج</Mark></H></Pop><Pop at={5.7}><div style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: 64, color: C.mute, marginTop: 30 }}>The Bystander Effect</div></Pop></Col></Beat>
      <Beat from={6.75} to={12.2}>
        <Row bare n={5} h={420} gap={-110} bottom={560} phone={() => 0} op={(i) => 1 - 0.85 * ramp(t, 10.0 + ((i * 2) % 5) * 0.2, 10.5 + ((i * 2) % 5) * 0.2)} />
        {[0, 1, 2, 3].map((i) => t < 9.95 ? <Tag key={i} at={8.3 + i * 0.35} text="أكيد غيري بيتصرف 💭" x={i % 2 ? 700 : 380} y={300 + i * 130} bg={C.ink} size={52} rot={i % 2 ? 3 : -3} /> : null)}
        {t > 9.9 ? <Col top={330}><Pop at={9.95}><H size={84} color={C.mute}>والنتيجة؟</H></Pop><Pop at={10.95}><H size={150} color={C.red}>ما أحد يتصرف</H></Pop></Col> : null}
      </Beat>
      <Beat from={12.25} to={14.45}><AbsoluteFill style={{ background: C.red }} /><Center style={{ paddingBottom: 200 }}><Pop at={12.35}><H size={100} color="#FFD9DE">بس مهلًا ✋</H></Pop><Pop at={13.15} from={1.5}><H size={210} color={C.white} style={{ lineHeight: 1.2 }}>لا تاخذها<br />عذر!</H></Pop></Center></Beat>
      <Beat from={14.5} to={21.95}>
        <Dark src="img/cctv1.jpg" at={14.5} k={0.1} />
        <Card at={14.7} x={90} y={560} w={900} rot={-1.2} pad={44}>
          <H size={60} color={C.mute}>دراسة ٢٠١٩</H><H size={200} color={C.red} style={{ lineHeight: 1.1 }}><Count at={16.8} to={219} dur={1.0} /></H><H size={80}>نزاع في الشارع 🎥</H>
          {t > 20.6 ? <Pop at={20.7}><H size={100} style={{ marginTop: 14 }}>🇬🇧 🇳🇱 🇿🇦</H></Pop> : <div style={{ height: 150 }} />}
          <div style={{ fontFamily: "Georgia, serif", fontSize: 28, color: C.mute, direction: "ltr", marginTop: 12 }}>Philpot et al., “Would I Be Helped?”, American Psychologist</div>
        </Card>
      </Beat>
      <Beat from={22.0} to={25.95}>
        <Col top={270}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", rowGap: 30 }}>{Array.from({ length: 10 }, (_, i) => { const on = i < 9 && t > 22.2 + i * 0.13; return <div key={i} style={{ width: 180, opacity: on ? 1 : 0.28, transform: `translateY(${on ? -14 : 0}px)` }}><Man h={240} bare cloth={on ? C.teal : "#9A9488"} /></div>; })}</div>
          <Pop at={23.1}><H size={104} style={{ marginTop: 40 }}><span style={{ color: C.teal }}>٩</span> من كل ١٠ نزاعات</H></Pop><Pop at={23.9}><H size={76}>تدخّل شخص واحد على الأقل</H></Pop>
        </Col>
        <Seal at={25.2} k="ok" x={540} y={1310} size={70} />
      </Beat>
      <Beat from={26.0} to={30.45}>
        <Vid at={26.05} src="tt/c_sayl.mp4" len={7.9} x={200} y={200} w={680} ih={700} rot={2} credit={"شاب ينقذ عائلة من السيل · تيك توك \u2066@akhbaar24\u2069"} />
        <Col top={1000}><H size={100}>الفزعة <span style={{ color: C.teal }}>هي الطبيعي</span></H>{t > 27.95 ? <><Pop at={28.0}><H size={84} color={C.mute} style={{ marginTop: 14 }}>والوقوف بالجوال 📱</H></Pop><Pop at={29.4}><H size={110}><Mark at={29.5}>هو الغريب</Mark></H></Pop></> : null}</Col>
      </Beat>
      <Beat from={30.5} to={40.8}>
        <Col top={210}><Pop at={30.6}><H size={92}>وليش بعضنا يلوم <Mark at={31.4}>الضحية</Mark>؟</H></Pop></Col>
        <Card at={32.3} x={110} y={500} w={860} rot={-2} pad={40} bg="#F7EEDB"><div style={{ direction: "ltr", fontFamily: "Georgia, serif", color: C.ink }}><div style={{ fontSize: 50, lineHeight: 1.25 }}>Observer’s reaction to the “innocent victim”: Compassion or rejection?</div><div style={{ fontSize: 32, color: C.mute, marginTop: 20 }}>Lerner &amp; Simmons, 1966 · J. Personality and Social Psychology</div></div></Card>
        <Col top={930} style={{ textAlign: "right" }}><Pop at={36.3}><H size={78}>😣 يشوفون <span style={{ color: C.teal }}>بريء يتعذب</span></H></Pop><Pop at={37.5}><H size={78} style={{ marginTop: 26 }}>🚫 ما يقدرون يساعدونه</H></Pop><Pop at={39.0}><H size={78} style={{ marginTop: 26 }}>👇 <span style={{ color: C.red }}>يقللون من قدره</span></H></Pop></Col>
      </Beat>
      <Beat from={40.85} to={47}>
        <Dark src="img/street1.jpg" at={40.9} k={0.66} />
        <Col top={420}><Pop at={40.95}><H size={90} color="#C9CFD8">ليش؟</H></Pop><Line text="عشان يصدقون إن الدنيا عادلة" at={41.6} size={124} color={C.white} /><Pop at={43.8}><H size={104} color="#FFE3A8" style={{ marginTop: 60 }}>واللي صار لها…<br /><span style={{ color: "#FF8D9B" }}>ما يصير لنا</span></H></Pop></Col>
      </Beat>
    </>
  );
};

const Desert: React.FC<{ k?: number }> = ({ k = 0.35 }) => <Dark src="img/desert3.jpg" at={0} k={k} origin="30% 50%" />;
export const V05: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={7.7}>
        <Desert k={0.25} />
        <Vid at={0.1} src="tt/c_madyan.mp4" len={10.8} x={130} y={200} w={820} ih={560} rot={-1.5} credit={"آثار مدين · البدع، تبوك · تيك توك \u2066@mm19666\u2069"} />
        <Col top={870}>
          <Pop at={1.5}><H size={120} color={C.white}>ماء مدين</H></Pop><Pop at={3.2}><H size={72} color="#FFE3A8">زحمة رجال يسقون…</H></Pop>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center", marginTop: 16 }}>{Array.from({ length: 30 }, (_, i) => <Pop key={i} at={3.4 + i * 0.04}><div style={{ width: 34, height: 34, borderRadius: 17, background: "rgba(255,253,248,.75)" }} /></Pop>)}</div>
          <Pop at={5.2}><H size={72} color={C.white} style={{ marginTop: 26 }}>وعلى جنب… امرأتين</H></Pop>
          <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 8 }}><Pop at={6.0}><div style={{ width: 46, height: 46, borderRadius: 23, background: C.gold }} /></Pop><Pop at={6.2}><div style={{ width: 46, height: 46, borderRadius: 23, background: C.gold }} /></Pop></div>
        </Col>
      </Beat>
      <Beat from={7.75} to={10.65}><Desert /><Col top={560}><Line text="الكل شافهم…" at={7.8} size={120} color="#D9DCE2" /><Pop at={9.1}><H size={170} color={C.white} style={{ lineHeight: 1.25 }}>وواحد بس<br /><span style={{ color: "#FFD27A" }}>سألهم</span></H></Pop></Col></Beat>
      <Beat from={10.7} to={12.1} exit={0.15}><Desert /><VVerse at={10.7} text="﴿ مَا خَطْبُكُمَا ﴾" ref_="القصص · ٢٣" /></Beat>
      <Beat from={12.3} to={16.35}><Desert /><VVerse at={12.9} text="﴿ فَسَقَىٰ لَهُمَا ثُمَّ تَوَلَّىٰ إِلَى الظِّلِّ ﴾" ref_="القصص · ٢٤" /></Beat>
      <Beat from={16.4} to={21.7}>
        <Desert />
        {t < 19.55 ? <Col top={330}>{([["سأل", 16.4], ["ساعد", 16.6], ["ومشى", 17.45]] as [string, number][]).map(([w, a]) => <Pop key={w} at={a}><div style={{ background: "rgba(255,253,248,.95)", borderRadius: 30, padding: "10px 0", width: 620, margin: "0 auto 30px" }}><H size={150}>{w}</H></div></Pop>)}<Pop at={18.3}><H size={96} color="#FFE3A8" style={{ marginTop: 20 }}>ما انتظر منهم شي</H></Pop></Col>
          : <Center style={{ paddingBottom: 200 }}><Pop at={19.6} from={1.4}><div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 290, color: "#FFD27A", lineHeight: 1.2, textShadow: "0 10px 50px rgba(0,0,0,.6)" }}>هذي<br />النخوة</div></Pop></Center>}
      </Beat>
    </>
  );
};

const Step: React.FC<{ at: number; to: number; n: string; icon: string; title: string; children?: React.ReactNode }> = ({ at, to, n, icon, title, children }) => (
  <Beat from={at} to={to}>
    <div style={{ position: "absolute", right: 70, top: 190, fontFamily: F.kufi, fontWeight: 700, fontSize: 560, color: "rgba(23,23,26,.08)", lineHeight: 1 }}>{n}</div>
    <Col top={230}><Pop at={at + 0.05}><div style={{ fontSize: 320, lineHeight: 1.15 }}>{icon}</div></Pop><Pop at={at + 0.75}><H size={150}>{title}</H></Pop>{children}</Col>
  </Beat>
);
export const V06: React.FC = () => (
  <>
    <Beat from={0} to={1.75} exit={0.15}><Col top={620}><Line text="وش تسوي لو كنت هناك؟" at={0.1} size={150} /></Col></Beat>
    <Step at={1.9} to={6.9} n="١" icon="📵" title="لا تصوّرها"><Pop at={3.85}><H size={80} color={C.mute} style={{ marginTop: 40 }}>مقطعك ممكن <span style={{ color: C.red }}>يفضحها</span><br />أكثر مما ينصفها</H></Pop></Step>
    <Step at={7.0} to={13.25} n="٢" icon="🛡️" title="اسألها هي"><Pop at={8.9}><H size={92} color={C.teal} style={{ marginTop: 20 }}>«تحتاجين مساعدة؟»</H></Pop><Pop at={10.3}><H size={72} style={{ marginTop: 40 }}>خلك بينها وبين الأذى…<br /><Mark at={12.1}>بدون مضاربة</Mark></H></Pop></Step>
    <Step at={13.35} to={19.4} n="٣" icon="📞" title="بلّغ">
      <Pop at={15.0}><H size={52}>حق لكل من اطّلع على الحالة <span style={{ color: C.gold }}>· المادة ٣</span></H></Pop>
      <Pop at={16.2}><div style={{ marginTop: 40, display: "flex", gap: 26, alignItems: "center", justifyContent: "center" }}><div style={{ background: C.red, borderRadius: 20, padding: "0 34px" }}><H size={110} color={C.white}>911</H></div><H size={44} style={{ textAlign: "right" }}>مكة · المدينة<br />الرياض · الشرقية</H></div></Pop>
      <Pop at={16.9}><div style={{ marginTop: 24, display: "flex", gap: 26, alignItems: "center", justifyContent: "center" }}><div style={{ background: C.ink, borderRadius: 20, padding: "0 34px" }}><H size={110} color={C.white}>999</H></div><H size={44}>باقي المناطق</H></div></Pop>
    </Step>
  </>
);

export const V07: React.FC = () => {
  const t = useT();
  return (
    <>
      <Beat from={0} to={9.05}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 960, background: C.gold }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 960, bottom: 0, background: C.teal, opacity: ramp(t, 4.4, 4.7) }} />
        <Col top={270}><Pop at={0.1}><H size={76}>للبنت</H></Pop><Pop at={1.4}><H size={150} style={{ lineHeight: 1.2 }}>استري نفسك لله</H></Pop><Pop at={3.0}><H size={72} style={{ marginTop: 20 }}>مو خوفًا من أحد</H></Pop></Col>
        <Col top={1060}><Pop at={4.55}><H size={76} color={C.white}>للرجل</H></Pop><Pop at={5.9}><H size={150} color={C.white} style={{ lineHeight: 1.2 }}>غض بصرك لله</H></Pop><Pop at={7.4}><H size={72} color={C.white} style={{ marginTop: 20 }}>حتى لو ما أحد يشوفك</H></Pop></Col>
      </Beat>
      <Beat from={9.1} to={17}>
        <Dark src="img/night1.jpg" at={9.1} k={0.35} origin="50% 60%" />
        <Row night n={6} h={540} gap={-140} phone={(i) => 1 - ramp(t, 11.0 + i * 0.15, 11.5 + i * 0.15)} />
        <Col top={290}>{t < 12.85 ? <><Line text="لما وحدة تستنجد…" at={9.2} size={130} color={C.white} /><Pop at={11.5}><H size={104} color="#D9DCE2" style={{ marginTop: 40 }}><Strike at={12.2}>«وش كانت لابسة؟»</Strike></H></Pop></>
          : <><Pop at={12.95}><H size={86} color="#FFE3A8">السؤال الصح…</H></Pop><Pop at={14.1} from={1.7}><div style={{ fontFamily: F.kufi, fontWeight: 700, fontSize: 250, color: C.white, lineHeight: 1.25 }}>وش سويت<br /><Mark at={15.05}>أنت؟</Mark></div></Pop></>}</Col>
      </Beat>
    </>
  );
};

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
/** Times when big on-screen text already says the line. */
export const HIDE: Record<string, [number, number][]> = {
  "00": [[0, 99]], "02": [[21.9, 25.15]], "04": [[-1, 2.6], [12.2, 14.5], [40.8, 99]], "05": [[10.6, 16.4], [19.5, 99]], "06": [[0, 1.85]], "07": [[0, 99]],
};
