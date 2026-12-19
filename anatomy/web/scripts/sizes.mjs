// Writes ../MEASUREMENTS.md: every named size of every microscopic scene, from the comments on the constants at the
// top of src/micro/<scene>.ts. "measured: ..." in a comment was checked against the source it names; "reference: ..."
// is a textbook value that was not; a comment with neither is a choice made for the drawing.
//   node scripts/sizes.mjs            write the file
//   node scripts/sizes.mjs --claims   list the unchecked sizes, for checking
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const dir = new URL('../src/micro/', import.meta.url), order = readFileSync(new URL('../src/micro.ts', import.meta.url), 'utf8').match(/MICRO: MicroScene\[\] = \[(.*?)\]/)[1].split(',').map((s) => s.trim());
const scenes = [];
for (const f of readdirSync(dir)) {
  if (f === 'kit.ts') continue;
  const src = readFileSync(new URL(f, dir), 'utf8');
  if (!/export const scene/.test(src)) continue;                      // (a helper of the scenes: a model, not a scene)
  const key = src.match(/export const scene[\s\S]*?key: '([^']+)'/)[1], title = src.match(/title: '((?:[^'\\]|\\.)+)'/)[1].replace(/\\'/g, "'");
  if (!order.includes(key)) continue;                                // (a scene file that is not in the list of scenes yet)
  const block = src.match(/\nconst \w+ = \{\n([\s\S]*?)\n\};/)[1], rows = [];
  const re = /\/\*\*([\s\S]*?)\*\/\n((?:\s+[A-Z_0-9]+: [^\n]+\n?)+)/g; let m;
  while ((m = re.exec(block + '\n'))) {
    const note = m[1].replace(/\n\s*\*\s?/g, ' ').trim(), vals = m[2].trim().replace(/ as \[[^\]]*\]/g, '').replace(/,\s*$/, '').replace(/\s+/g, ' ');
    const s = note.match(/^(.*?)[.;]?\s*\b(measured|reference)\b:?\s*(.*)$/);
    rows.push(s ? { what: s[1], status: s[2], pub: s[3], vals } : { what: note, status: 'choice', pub: '', vals });
  }
  scenes.push({ key, title, rows, i: order.indexOf(key) });
}
scenes.sort((a, b) => a.i - b.i);
if (process.argv.includes('--claims')) { for (const s of scenes) for (const r of s.rows) if (r.status === 'reference') console.log(`${s.key} | ${r.vals} | ${r.what} | usual value given: ${r.pub}`); process.exit(0); }
const n = (st) => scenes.reduce((a, s) => a + s.rows.filter((r) => r.status === st).length, 0);
let out = `# Measurements under the microscope\n\nWritten by \`web/scripts/sizes.mjs\` from the comments on the constants at the top of each scene in \`web/src/micro/\`. Do not edit by hand.\n\n` +
  `The scenes are built from published numbers, not from models or images. Every size is a named constant. Its status is one of:\n\n` +
  `- **measured**: a source was found that gives this value, or a range it lies in; the row names it (${n('measured')} sizes). Where the source is an animal, was seen only in a search-result snippet, or covers only some of the numbers on the row, the row says so. The look-ups were done by automated searches, each size once and those hard to find up to three times; two of them (the retinal layers and the spinal roots) were re-read independently. They have not been reviewed by an anatomist\n- **reference**: the usual value of textbooks; no source was found for it in up to three searches (${n('reference')} sizes)\n- **choice**: not a fact about the body: the scale, how much is drawn, or by how much a part is drawn too large, which the app also says (${n('choice')})\n\n` +
  `Units are micrometres unless the scene says otherwise (the synapse, sarcomere, cell membrane, DNA, protein, electron transport chain and chemistry scenes are in nanometres; the lymph node, spinal cord, uterus lining, the embryo at four to eight weeks and the fetus in millimetres).\n`;
const esc = (t) => t.replace(/\|/g, '\\|');
for (const s of scenes) { out += `\n## ${s.title}\n\n| Size | In the model | Published | Status |\n|---|---|---|---|\n`; for (const r of s.rows) out += `| ${esc(r.what)} | \`${esc(r.vals)}\` | ${esc(r.pub)} | ${r.status} |\n`; }
writeFileSync(new URL('../../MEASUREMENTS.md', import.meta.url), out);
console.log(`${scenes.length} scenes: ${n('measured')} measured, ${n('reference')} reference, ${n('choice')} choices`);
