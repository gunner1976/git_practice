// Checks the zoom ladder's tables (src/zoom.ts) against the scenes and the atlas: every scene it names exists, every part
// pattern names a part of its scene, every scene has a scale and can be reached from the body, and every structure of the
// atlas has a way down. Run with `node scripts/check-zoom.mjs`; exits 1 on a problem.
import { readFileSync } from 'node:fs';
const zoom = await import('../src/zoom.ts');
const { SCENE_SCALE } = await import('../src/zoomscales.ts');
const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const keys = src('../src/micro.ts').match(/MICRO: MicroScene\[\] = \[(.*?)\]/)[1].split(',').map((s) => s.trim());
const names = new Map();
for (const k of keys) {
  const file = src(`../src/micro.ts`).match(new RegExp(`import \\{ scene as ${k} \\} from './micro/([a-z0-9]+)\\.ts'`))[1];
  const m = src(`../src/micro/${file}.ts`).match(/names: (\[[^\]]*\])/);
  names.set(file === k ? k : k, m ? JSON.parse(m[1]) : null);
}
const manifest = JSON.parse(src('../public/assets/manifest.json'));
let bad = 0; const say = (t) => { bad++; console.log('  ' + t); };
const steps = (row) => [...row.to, ...(row.beside ?? [])];
for (const r of zoom.ENTRY) for (const s of steps(r)) if (!keys.includes(s.to)) say(`ENTRY names no scene ${s.to}`);
for (const k of keys) {
  if (!zoom.DEEPER[k]) say(`DEEPER has no row for ${k} (an empty one if nothing is finer)`);
  if (!SCENE_SCALE[k]) say(`no scale for ${k}`);
}
for (const [k, d] of Object.entries(zoom.DEEPER)) {
  if (!keys.includes(k)) say(`DEEPER row for a scene that does not exist: ${k}`);
  for (const s of steps(d)) {
    if (!keys.includes(s.to)) say(`${k} → ${s.to}: no such scene`);
    if (s.to === k) say(`${k} → itself`);
    const n = names.get(k);
    if (s.part && n && !n.some((x) => s.part.test(x))) say(`${k} → ${s.to}: the pattern ${s.part} names no part of ${k}`);
  }
}
// every scene can be reached from the body
const seen = new Set(), todo = zoom.ENTRY.flatMap((r) => steps(r).map((s) => s.to));
while (todo.length) { const k = todo.pop(); if (seen.has(k)) continue; seen.add(k); for (const s of steps(zoom.DEEPER[k] ?? { to: [] })) todo.push(s.to); }
for (const k of keys) if (!seen.has(k)) say(`${k} cannot be reached from the body`);
// every structure of the atlas has a way down, and every row is used
const used = new Map(zoom.ENTRY.map((r) => [r, 0]));
for (const o of Object.values(manifest.organs)) if ((o.role ?? 'organ') === 'organ') { const r = zoom.entryFor(o); used.set(r, used.get(r) + 1); }
const fallback = zoom.ENTRY[zoom.ENTRY.length - 1];
for (const [r, n] of used) if (!n && !r.organ) say(`an ENTRY row matches no structure: ${r.to.map((s) => s.to).join(', ')}`);
const total = [...used.values()].reduce((a, b) => a + b, 0);
console.log(`zoom ladder: ${keys.length} scenes, all with a scale; ${seen.size} reachable from the body; ${zoom.ENTRY.length} entry rows; ${total - used.get(fallback)} of ${total} structures of the atlas go to a scene of their own tissue, ${used.get(fallback)} to the generic cell`);
if (process.argv.includes('--list')) for (const [r, n] of used) console.log(`  ${String(n).padStart(4)}  → ${r.to.map((s) => s.to).join(', ')}`);
console.log(bad ? `${bad} problem(s)` : '0 problems');
process.exit(bad ? 1 : 0);
