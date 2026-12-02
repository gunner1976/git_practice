// Resolves every structure reference in src/study.ts against the manifest: a reference that names nothing is a
// quiz question about a structure the model does not have. Run with `npm run check:study`.
import { readFileSync } from 'node:fs';
const study = await import('../src/study.ts');           // Node strips the types (22.18 and later)
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const organs = Object.values(manifest.organs).filter((o) => o.role === 'organ');
export function resolve(ref) {
  let side = null, r = ref;
  const m = /@([lrm])$/.exec(r); if (m) { side = m[1]; r = r.slice(0, -2); }
  let hit;
  if (r.startsWith('sys:')) hit = organs.filter((o) => o.system === r.slice(4));
  else if (r.endsWith('.g')) hit = organs.filter((o) => o.parents.includes(r));
  else if (r.endsWith('+')) hit = organs.filter((o) => o.name === r.slice(0, -1) || o.parents.includes(r.slice(0, -1)));
  else hit = organs.filter((o) => o.name === r);
  return side ? hit.filter((o) => (side === 'm' ? o.side === null : o.side === side)) : hit;
}
let bad = 0, refs = 0;
const check = (where, list) => { for (const ref of list ?? []) { refs++; if (!resolve(ref).length) { bad++; console.log(`  nothing named ${JSON.stringify(ref)} (${where})`); } } };
for (const s of study.STUDY) {
  for (const [sys, list] of Object.entries(s.only ?? {})) { check(`#${s.key}`, list); for (const ref of list) for (const o of resolve(ref)) if (o.system !== sys) { bad++; console.log(`  ${ref} is in ${o.system}, not ${sys} (#${s.key})`); } }
  for (const sys of [...Object.keys(s.layers), ...Object.keys(s.only ?? {})]) if (!manifest.systems[sys]) { bad++; console.log(`  no system ${sys} (#${s.key})`); }
  for (const t of s.topics) if (!study.TOPICS.some((x) => x.key === t)) { bad++; console.log(`  no topic ${t} (#${s.key})`); }
  if (!/^[a-z]+$/.test(s.key)) { bad++; console.log(`  #${s.key}: letters only`); }
}
for (const o of study.ORGANS) check(`organ ${o.label}`, o.refs);
for (const [alias, names] of Object.entries(study.ALIASES)) check(`alias ${alias}`, names);
let items = 0;
for (const t of study.TOPICS) {
  check(`topic ${t.key}`, t.scene);
  const labels = new Set();
  for (const it of t.items) {
    items++;
    check(`${t.key} / ${it.label}`, it.refs); check(`${t.key} / ${it.label} hide`, it.hide);
    if (labels.has(it.label)) { bad++; console.log(`  ${t.key}: ${it.label} twice`); }
    labels.add(it.label);
    // the fact is shown as the clue, so it must not give the answer away
    const words = it.label.toLowerCase().replace(/\(.*?\)/g, '').split(/[^a-z]+/).filter((w) => w.length > 4 && !['right', 'left', 'gland', 'glands', 'nerve', 'valve', 'artery', 'arteries', 'veins', 'lymph', 'nodes', 'superior', 'inferior', 'middle', 'muscle', 'muscles', 'tendon', 'system', 'vertebrae', 'nucleus', 'gyrus', 'cortex', 'primary', 'colliculus', 'membrane', 'canals', 'geniculate', 'lateral', 'medial', 'anterior', 'posterior', 'ganglia', 'basal', 'common', 'internal', 'renal', 'pulmonary', 'tract', 'tissue', 'organs', 'major', 'salivary', 'intestine', 'large', 'trunk', 'bronchus', 'bronchi', 'ventricle', 'atrium', 'vesicle'].includes(w));
    for (const w of words) if (new RegExp(`\\b${w}`, 'i').test(it.fact)) console.log(`  note: the fact for ${it.label} (${t.key}) contains "${w}"`);
  }
  if (t.items.length < 4) { bad++; console.log(`  ${t.key}: fewer than four items, no multiple choice`); }
}
console.log(`${study.STUDY.length} systems, ${study.TOPICS.length} topics, ${items} quiz items, ${refs} references, ${bad} problems`);
process.exit(bad ? 1 : 0);
