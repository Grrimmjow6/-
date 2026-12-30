// node tools/vstills.mjs <outdir> V1:0.5,2,3 V2:...
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition, openBrowser } from "@remotion/renderer";
import path from "node:path";
const [out, ...rest] = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const jobs = [];
for (const r of rest) { const [id, l] = r.split(":"); const composition = await selectComposition({ serveUrl, id }); for (const s of l.split(",")) jobs.push([composition, id, +s]); }
const work = async () => { const puppeteerInstance = await openBrowser("chrome"); let j; while ((j = jobs.shift())) await renderStill({ serveUrl, composition: j[0], frame: Math.round(j[2] * 30), output: `${out}/${j[1]}_${j[2].toFixed(1).padStart(5, "0")}.jpg`, imageFormat: "jpeg", scale: 0.3, puppeteerInstance }); await puppeteerInstance.close({ silent: true }); };
await Promise.all([work(), work(), work(), work()]);
