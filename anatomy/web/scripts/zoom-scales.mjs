// Writes src/zoomscales.ts: the enlargement of every microscopic scene, read from the constant `U` at the top of its
// file in src/micro/ ("metres of the scene per micrometre: 4000 times life size"). The zoom ladder uses it to draw a
// true scale bar and to say how much a scene is enlarged. Run after a scene's scale changes:
//   node scripts/zoom-scales.mjs           write the file
//   node scripts/zoom-scales.mjs --check   exit 1 if the file is out of date
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const dir = new URL('../src/micro/', import.meta.url), out = new URL('../src/zoomscales.ts', import.meta.url);
const UNIT = { nanometre: 1e-9, micrometre: 1e-6, millimetre: 1e-3 };
const rows = [];
for (const f of readdirSync(dir).sort()) {
  if (f === 'kit.ts') continue;
  const src = readFileSync(new URL(f, dir), 'utf8');
  const key = src.match(/export const scene[\s\S]*?key: '([^']+)'/)?.[1];
  const m = src.match(/\/\*\*\s*metres of the scene per (nanometre|micrometre|millimetre):\s*([^*]+?)\s*\*\/\s*\n\s*U:\s*([0-9.e+-]+)/);
  if (!key || !m) { console.error(`no scale found in ${f}`); process.exitCode = 1; continue; }
  rows.push(`  ${key}: { u: ${m[3]}, unit: ${UNIT[m[1]]}, says: ${JSON.stringify(m[2])} },`);
}
const text = `// Written by scripts/zoom-scales.mjs from the constant U at the top of each scene in micro/. Do not edit by hand.
/** For each microscopic scene: \`u\`, metres of the scene per \`unit\` (in metres) of the real thing; \`says\`, the scene's own
 *  words for its enlargement. Real length = scene length × unit ÷ u. */
export const SCENE_SCALE: Record<string, { u: number; unit: number; says: string }> = {
${rows.join('\n')}
};
`;
if (process.argv.includes('--check')) { const now = readFileSync(out, 'utf8'); if (now !== text) { console.log('src/zoomscales.ts is out of date: run node scripts/zoom-scales.mjs'); process.exit(1); } console.log(`zoom scales up to date (${rows.length} scenes)`); }
else { writeFileSync(out, text); console.log(`wrote src/zoomscales.ts (${rows.length} scenes)`); }
