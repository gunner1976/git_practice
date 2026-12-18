// Render the pictures of the Systems card from the app's own models, and write them to src/sysicons.ts.
//
//   cd web && npm run build && NODE_PATH=$(npm root -g) node scripts/sysicons.mjs
//   (DIST=<folder> to use another build; PREVIEW=<folder> to also write each picture there as a PNG, enlarged)
//
// Serves web/dist, opens it in a headless Chromium (Playwright, not a dependency of the app: installed globally or
// found through NODE_PATH), shows each subject alone on the dark background, photographs the canvas, trims and
// shrinks each picture with sharp to 72 px square (two pixels to each of the card's) and keeps it as WebP inside
// the script module, so that the page needs no extra files. The card draws them with `mix-blend-mode: lighten`, so
// their black background lets the card through.
import { createServer } from 'node:http';
import { createReadStream, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const web = join(dirname(fileURLToPath(import.meta.url)), '..'), dist = process.env.DIST ?? join(web, 'dist');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

/** each picture: the structures shown (references as in study.ts), the side they are seen from, and the part of
 *  them framed (a box in metres, x left, y up, z forwards; by default all of them) */
const SUBJECTS = {
  body: { overview: true, box: [[-0.3, 0.95, -0.15], [0.3, 1.8, 0.2]] },
  nervous: { refs: ['Brain.g'], view: [1, 0.15, 0.25] },
  endocrine: { refs: ['Thyroid gland', 'Superior parathyroid gland', 'Inferior parathyroid gland'], view: [0, 0.1, 1] },
  respiratory: { refs: ['Lungs.g', 'Trachea'], view: [0, 0.08, 1] },
  circulatory: { refs: ['Heart.g', 'Arteries of heart.g', 'Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Superior vena cava'], view: [0, 0.08, 1] },
  lymphatic: { refs: ['Spleen'], view: [0.9, 0.1, 0.6] },
  immune: { refs: ['Thymus.g'], view: [0, 0.08, 1] },
  digestive: { refs: ['Stomach'], view: [-0.45, 0.25, 1] },
  excretory: { refs: ['Kidney+@l', 'Left renal artery', 'Left renal vein'], view: [0, 0.08, 1] },
  muscular: { refs: ['sys:muscular'], view: [0, 0.08, 1], box: [[-0.25, 1.1, -0.15], [0.25, 1.5, 0.15]] },
  skeletal: { refs: ['Cranium.g', 'Mandible'], view: [0.45, 0.1, 1] },
  skin: { refs: ['sys:integumentary'], view: [0.45, 0.05, 1], box: [[-0.11, 1.5, -0.12], [0.11, 1.78, 0.14]] },
  reproductive: { refs: ['Female internal genitalia.g'], view: [0, 0.15, 1], sex: 'f' },
};

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = createServer((req, res) => {
  let p = join(dist, decodeURIComponent(req.url.split('?')[0]));
  if (p.endsWith('/')) p += 'index.html';
  try { const st = statSync(p); res.writeHead(200, { 'Content-Type': types[extname(p)] ?? 'application/octet-stream', 'Content-Length': st.size }); createReadStream(p).pipe(res); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(0, r));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 360, height: 360 }, deviceScaleFactor: 1 });
await page.goto(`http://localhost:${srv.address().port}/`);
await page.waitForFunction(() => window.anatomy && /triangles/.test(document.getElementById('status').textContent), null, { timeout: 300000 });
await page.addStyleTag({ content: 'body > *:not(#view) { visibility:hidden !important; }' });
const idle = async (ms) => { await page.waitForFunction(() => anatomy.idle, null, { timeout: 300000 }); await page.waitForTimeout(ms); };
await idle(1000);

const out = {};
for (const [key, s] of Object.entries(SUBJECTS)) {
  await page.evaluate(async (s) => {
    const a = anatomy, T = a.THREE;
    await a.setSex(s.sex ?? 'm');
    // (a part of the female body is added to its system after the system has arrived: wait for it)
    for (let i = 0; i < 60 && !s.overview && !(await a.need(s.refs)).length; i++) await new Promise((r) => setTimeout(r, 500));
    if (s.overview) await a.wholeBody(0);
    else { await a.openGroup(s.key, s.refs, s.view); await a.openGroup(s.key, s.refs, s.view); }   // (twice: a female part arrives after its system)
    a.setSheet('shut'); a.setLabels(false);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));   // (the page lays itself out again once the card has gone)
    Object.assign(a.inset, { top: 0, right: 0, bottom: 0, left: 0 }); dispatchEvent(new Event('resize'));   // (the picture is the whole canvas)
    a.floor.visible = false;
    const view = s.view ?? [0, 0.08, 1];
    if (s.box) a.frame(new T.Box3(new T.Vector3(...s.box[0]), new T.Vector3(...s.box[1])), view, 1.0, 0);
    else a.frameMeshes(await a.need(s.refs), view, 1.02, 0);
    a.invalidate(12);
  }, { ...s, key });
  await idle(1500);
  await page.evaluate(() => { anatomy.floor.visible = false; anatomy.invalidate(8); });
  await page.waitForTimeout(800);
  const png = await page.screenshot({ timeout: 600000 });                      // (the page is the canvas: everything else is hidden)
  const trimmed = await sharp(png).trim({ background: '#000000', threshold: 18 }).toBuffer();
  const icon = await sharp(trimmed).resize(72, 72, { fit: 'contain', background: '#000000' }).flatten({ background: '#000000' }).webp({ quality: 82 }).toBuffer();
  out[key] = `data:image/webp;base64,${icon.toString('base64')}`;
  if (process.env.PREVIEW) writeFileSync(join(process.env.PREVIEW, `sysicon-${key}.png`), await sharp(icon).resize(144, 144).png().toBuffer());   // (to look at)
  console.log(key, icon.length, 'bytes');
}
await browser.close(); srv.close();

writeFileSync(join(web, 'src', 'sysicons.ts'), `/** Pictures of the body systems for the Systems card, rendered from this app's own models by scripts/sysicons.mjs
 *  (72 px WebP, black where nothing is drawn). Generated: do not edit by hand. */
export const SYS_ICONS: Record<string, string> = {
${Object.entries(out).map(([k, v]) => `  ${k}: '${v}',`).join('\n')}
};
`);
console.log('wrote src/sysicons.ts');
