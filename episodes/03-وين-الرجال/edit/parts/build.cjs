const {chromium}=require('playwright');const A='٠١٢٣٤٥';
const P=[["وين الرجال؟","بنت تستنجد… وحولها رجال","night1.jpg"],["«بس لبسها…»","هل هذا عذر؟","quran1.jpg"],["وش يقول النظام؟","لين سنتين سجن و١٠٠ ألف غرامة","gavel.jpg"],["ليش واقفين يتفرجون؟","ومحّد سوّى شي!","phones1.jpg"],["وش تسوي لو كنت هناك؟","النخوة… خطوة بخطوة","desert3.jpg"]];
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});await p.goto('file://'+__dirname+'/cards.html');
const shot=async(h,sel,f)=>{await p.evaluate(h=>{document.body.innerHTML=h},h);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(350);await p.locator(sel).screenshot({path:f,omitBackground:true})};
for(let i=0;i<5;i++){const n=i+1;
 await shot(`<div class="badge" style="top:0;right:0">وين الرجال؟ <b>الجزء ${A[n]} من ٥</b></div>`,'.badge',`badge${n}.png`);
 if(n<5)await shot(`<div class="end"><div style="font-size:64px;color:#C39A3B">يتبع في الجزء ${A[n+1]}</div><div style="font-family:K;font-weight:700;font-size:170px;margin:26px 0 40px">${P[n][0]}</div><div style="font-size:52px;color:#C9C3B6">تلقاه في صفحة جَدَل 👇</div><img src="../public/img/logo-paper.png" style="height:110px;margin-top:70px"></div>`,'.end',`end${n}.png`);
 await shot(`<div class="th"><div class="bg" style="background-image:url(../public/img/${P[i][2]})"></div><div class="tx"><div style="font-family:K;font-weight:700;font-size:${P[i][0].length>19?112:P[i][0].length>14?132:176}px;line-height:1.25;text-shadow:0 8px 40px #000">${P[i][0]}</div><div style="font-size:66px;background:#D9263D;border-radius:18px;padding:6px 40px;margin-top:26px">${P[i][1]}</div></div><div class="n">الجزء ${A[n]}</div><img src="../public/img/logo-paper.png"></div>`,'.th',`../../غلاف-الجزء${n}.png`);
}await b.close()})()
