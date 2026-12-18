// Render every brand asset in assets.html to ../<name>.png
const { chromium } = require("playwright");
const path = require("node:path");
(async () => {
const dir = path.resolve(".");
const b = await chromium.launch();
const p = await b.newPage();
await p.goto("file://" + dir + "/assets.html");
const names = await p.evaluate(() => Object.keys(window.ASSETS));
for (const n of names) {
  const [w, h, html, transparent] = await p.evaluate((n) => window.ASSETS[n], n);
  await p.setViewportSize({ width: w, height: h });
  await p.evaluate(([html, w, h]) => { const s = document.getElementById("stage"); s.innerHTML = `<div style="width:${w}px;height:${h}px;position:relative">${html}</div>`; }, [html, w, h]);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(dir, "..", n + ".png"), omitBackground: !!transparent, clip: { x: 0, y: 0, width: w, height: h } });
  console.log(n);
}
await b.close();
})();
