// Render check stills: node tools/stills.mjs <outdir> <sec> <sec> ...
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";
const [out, ...rest] = process.argv.slice(2);
const id = rest[0] && isNaN(Number(rest[0])) ? rest.shift() : "Episode";
const secs = rest;
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const comp = await selectComposition({ serveUrl, id });
for (const s of secs) {
  const frame = Math.round(Number(s) * 30);
  await renderStill({ serveUrl, composition: comp, frame, output: `${out}/t${String(s).padStart(6, "0")}.jpg`, imageFormat: "jpeg", scale: Number(process.env.SCALE ?? 0.5) });
  process.stdout.write(s + " ");
}
