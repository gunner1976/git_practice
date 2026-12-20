// Checks the zoom ladder's tables (src/zoom.ts) against the scenes and the atlas: every scene it names exists, every part
// pattern names a part of its scene, every scene has a scale and can be reached from the body, and every structure of the
// atlas has a way down; that a table of tricky names goes first where it should; and that every structure's "made of" scene is
// on its way down. Run with `node scripts/check-zoom.mjs`; exits 1 on a problem.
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
const usedAny = new Set();                          // the footprints (origins and insertions) count for a row being used
for (const o of Object.values(manifest.organs)) { const r = zoom.entryFor(o); usedAny.add(r); if ((o.role ?? 'organ') === 'organ') used.set(r, used.get(r) + 1); }
const fallback = zoom.ENTRY[zoom.ENTRY.length - 1];
// (the last row, the generic cell, is the catch-all: it may match nothing once every structure has a scene of its own)
for (const [r] of used) if (!usedAny.has(r) && !r.organ && r !== zoom.ENTRY[zoom.ENTRY.length - 1]) say(`an ENTRY row matches no structure: ${r.to.map((s) => s.to).join(', ')}`);
const total = [...used.values()].reduce((a, b) => a + b, 0);

// Where a structure goes first, for names that a loose pattern, a parent group or a tissue class once sent astray (a vulval
// vestibule to the cochlea, the trachea to alveoli, a muscle with a long tendon to the tendon scene). `beside`: a view that must be
// offered beside; `not`: a scene that must not be offered at all. Every entry of the atlas with that name must agree.
const EXPECT = [
  // ear and the vulval vestibule (M7-1)
  ['Vestibule of vagina', 'vagina', { not: 'cochlea' }], ['Labium minus', 'skin'], ['Bulb of vestibule', 'cavernosum'], ['Greater vestibular gland', 'salivary', { not: 'cochlea' }],
  ['Vestibule', 'vestibular'], ['Anterior semicircular canal', 'vestibular'], ['Cochlea', 'cochlea'],
  ['Malleus', 'bone', { not: 'growthplate' }], ['Incus', 'bone'], ['Stapes', 'bone'], ['Auditory tube', 'elastic', { beside: 'airway' }],
  ['Tympanic membrane', 'skin'], ['Anterior cochlear nucleus', 'neurons', { not: 'corti' }], ['Vestibular nuclei', 'neurons'],
  ['Vestibulocochlear nerve (VIII)', 'neuron'], ['Helix', 'elastic'],
  // brain (M7-2)
  ['Hippocampus', 'neurons', { beside: 'cortex' }], ['Pons', 'neurons'], ['Medulla oblongata', 'neurons'], ['Midbrain', 'neurons'],
  ['Thalamus', 'neurons'], ['Putamen', 'neurons'], ['Caudate nucleus', 'neurons'], ['Hypothalamus', 'pituitary'],
  ['Corpus callosum', 'neuron'], ['Pyramid of medulla oblongata', 'neuron'], ['Precentral gyrus', 'cortex'], ['Culmen', 'cerebellum'],
  ['Lateral ventricle', 'ependyma', { beside: 'bbb' }], ['Choroid plexus', 'ependyma', { beside: 'bbb' }], ['Tentorium cerebelli', 'cartilage', { not: 'cerebellum' }],
  ['Falx cerebri', 'cartilage'], ['Posterior horn of spinal cord', 'cord'], ['Anterior spinocerebellar tract', 'cord'],
  ['Cauda equina', 'neuron'], ['Hypoglossal nerve (XII)', 'neuron'], ['Optic nerve (II)', 'neuron', { beside: 'retina' }],
  ['Olfactory nerve (I)', 'olfactory'],
  // eye and tongue (M7-3)
  ['Retina', 'retina'], ['Choroid', 'vessels'], ['Iris', 'smooth'], ['Sclera', 'cartilage'], ['Optic chiasm', 'neuron'], ['Flexor retinaculum of wrist', 'cartilage', { not: 'retina' }],
  ['Lacrimal gland', 'salivary', { not: 'retina' }], ['Nasolacrimal duct', 'airway'], ['Lacrimal sac', 'airway'], ['Ciliary muscle', 'smooth'],
  ['Genioglossus muscle', 'fascicle', { not: 'tastebud' }], ['Hyoglossus muscle', 'fascicle', { not: 'tastebud' }], ['Tongue', 'tastebud'],
  // airway, heart and pleura (cardiopulm M7-1, M7-3, M7-4)
  ['Trachea', 'airway', { beside: 'smooth' }], ['Right main bronchus', 'airway'], ['Left main bronchus', 'airway'], ['Superior lobe of left lung', 'lungblock'],
  ['Epiglottis', 'elastic'], ['Corniculate cartilage', 'elastic'], ['Thyroid cartilage', 'cartilage', { beside: 'airway' }],
  ['Cricoid cartilage', 'cartilage'], ['Arytenoid cartilage', 'cartilage'],
  ['Pleura', 'serosa', { not: 'spindle', beside: 'alveolus' }], ['Pericardium', 'serosa', { not: 'spindle' }], ['Mitral valve', 'valve', { not: 'spindle', beside: 'vessels' }],
  ['Aortic valve', 'valve', { beside: 'vessels' }], ['Tricuspid valve', 'valve', { beside: 'vessels' }], ['Pulmonary valve', 'valve', { beside: 'vessels' }], ['Chordae tendineae of mitral valve', 'cartilage', { not: 'spindle' }],
  ['Sinoatrial (SA) node', 'sanode'], ['Sinoatrial nodal artery', 'vessels'], ['Left ventricle', 'myocytes'],
  // pelvis, urinary, skin
  ['External urethral sphincter', 'fascicle', { beside: 'bladder' }], ['Urinary bladder', 'bladder'], ['Corpus cavernosum of penis', 'cavernosum'],
  ['Glans of clitoris', 'cavernosum'], ['Scrotum', 'smooth'], ['Internal anal sphincter', 'smooth', { beside: 'analcanal' }], ['Perineal body', 'cartilage', { not: 'spindle' }],
  ['Round ligament of uterus', 'smooth', { not: 'follicle' }], ['Ovary', 'follicle'], ['Palm', 'thickskin'], ['Sole', 'thickskin'],
  ['Distal transverse arch of foot', 'thickskin'], ['Free taenia', 'smooth'], ['Greater omentum', 'serosa', { beside: 'vessels' }], ['Stomach', 'gastric'],
  // joints, muscle, bone (MX7-A to F)
  ['Medial meniscus', 'fibrocartilage'], ['Pubic symphysis', 'fibrocartilage'], ['Intervertebral disc L4-L5', 'fibrocartilage'],
  ['Semitendinosus muscle', 'fascicle', { not: 'cartilage' }], ['Tibialis posterior muscle', 'fascicle'], ['Flexor digitorum profundus', 'fascicle'],
  ['Palmaris longus muscle', 'fascicle'], ['Calcaneal tendon', 'cartilage'], ['Iliotibial tract', 'cartilage'],
  ['Subacromial bursa', 'joint'], ['Tendon sheath of flexor carpi radialis', 'joint'], ['Temporalis muscle (origin 2)', 'cartilage', { beside: 'fascicle' }],
  ['Scaphoid bone', 'bone', { not: 'growthplate' }], ['Coccyx', 'bone', { not: 'growthplate' }], ['Xiphoid process', 'bone', { not: 'fracture' }],
  ['Seventh rib', 'bone', { not: 'fracture' }], ['Hip bone', 'bone', { not: 'fracture' }], ['Femur', 'bone', { beside: 'fracture' }],
  ['Parietal bone', 'bone', { beside: 'intramembranous' }], ['Triradiate cartilage', 'cartilage', { beside: 'growthplate' }],
  // round 9: the anal canal and its pectinate line, the knee's fat pad, the digastric's tendon, the palate, the eyelid's plate
  ['Anal canal', 'analcanal', { beside: 'vagina' }],
  ['Infrapatellar fat pad', 'fat', { beside: 'joint', not: 'cartilage' }], ['Intermediate tendon of digastric muscle', 'cartilage', { beside: 'spindle' }],
  // round 10: the anus and the puborectalis beside the anal canal; the Purkinje fibres to the cardiac scene (its Purkinje cell); the liver, gallbladder and renal pelvis routes of round 8 pinned
  ['Anus', 'skin', { beside: 'analcanal' }], ['Pubo-analis muscle', 'fascicle', { beside: 'analcanal' }],
  ['Purkinje fibres', 'cardiac'], ['Liver', 'liver'], ['Gallbladder', 'bilirubin', { beside: 'liver' }], ['Renal pelvis', 'bladder', { beside: 'nephron' }],
  ['Soft palate', 'fascicle', { beside: 'vagina' }], ['Uvula of palate', 'fascicle', { beside: 'airway' }], ['Superior tarsus', 'cartilage', { beside: 'skin' }],
  // round 12: the serous membranes, the valve cusp, the salivary glands and the ependyma have scenes of their own; the gingiva goes to the tooth
  ['Lesser omentum', 'serosa'], ['Mesocolon', 'serosa', { not: 'cell' }], ['Meso-appendix', 'serosa'], ['Broad ligament of uterus', 'serosa', { beside: 'follicle' }], ['Mesovarium', 'serosa'],
  ['Suspensory ligament of ovary', 'vessels', { beside: 'serosa' }], ['Tunica vaginalis', 'serosa', { beside: 'testis', not: 'cartilage' }], ['Oblique pericardial sinus', 'serosa'], ['Transverse pericardial sinus', 'serosa'],
  ['Parotid gland', 'salivary', { not: 'cell' }], ['Accessory parotid gland', 'salivary'], ['Submandibular gland', 'salivary'], ['Sublingual gland', 'salivary'], ['Parotid duct', 'salivary'], ['Submandibular duct', 'salivary'],
  // round 13: the chambers' inner landmarks (pipeline/heart/landmarks.py)
  ['Fossa ovalis', 'fetal', { beside: 'fetalheart' }], ['Limbus of fossa ovalis', 'fetal'], ['Interatrial septum', 'myocytes', { beside: 'fetal' }], ['Crista terminalis', 'myocytes'], ['Pectinate muscles of right atrium', 'myocytes'],
  ['Septomarginal trabecula (moderator band)', 'myocytes', { beside: 'cardiac' }], ['Crista supraventricularis', 'myocytes'], ['Trabeculae carneae of left ventricle', 'myocytes'],
  ['Valve of inferior vena cava (Eustachian valve)', 'valve', { beside: 'fetal', not: 'spindle' }], ['Valve of coronary sinus (Thebesian valve)', 'valve'], ['Membranous part of interventricular septum', 'cartilage', { not: 'spindle' }], ['Opening of coronary sinus', 'vessels'],
  ['Bulbourethral gland', 'salivary', { beside: 'bladder' }], ['Third ventricle', 'ependyma'], ['Fourth ventricle', 'ependyma'], ['Aqueduct of midbrain', 'ependyma'], ['Gingiva', 'tooth', { not: 'cell' }],
];
const byName = new Map();
for (const o of Object.values(manifest.organs)) { const l = byName.get(o.name); if (l) l.push(o); else byName.set(o.name, [o]); }
const said = (r) => `${r.to.map((s) => s.to).join(', ')}${r.beside?.length ? ` | beside ${r.beside.map((s) => s.to).join(', ')}` : ''}`;
for (const [n, first, opt = {}] of EXPECT) {
  const all = byName.get(n), own = all?.filter((o) => (o.role ?? 'organ') === 'organ'), os = own?.length ? own : all;   // not its footprints
  if (!os) { say(`expected route: no structure named "${n}" in the atlas`); continue; }
  for (const r of new Set(os.map((o) => zoom.entryFor(o)))) {
    const all = steps(r).map((s) => s.to);
    if (r.to[0].to !== first) say(`expected route: ${n} goes first to ${r.to[0].to}, not ${first} (${said(r)})`);
    if (opt.beside && !all.includes(opt.beside)) say(`expected route: ${n} does not offer ${opt.beside} (${said(r)})`);
    if (opt.not && all.includes(opt.not)) say(`expected route: ${n} offers ${opt.not}, which it must not (${said(r)})`);
  }
}
// an opened organ goes by its own row, whatever its first part
for (const [organ, first, part] of [['Ear', 'cochlea', 'Auditory tube'], ['Brain', 'cortex', 'Pons'], ['Heart', 'myocytes', 'Sinoatrial (SA) node'], ['Eye', 'retina', 'Lacrimal gland']]) {
  const r = zoom.entryFor(byName.get(part)?.[0] ?? null, organ);
  if (r.to[0].to !== first) say(`expected route: the opened ${organ} goes first to ${r.to[0].to}, not ${first}`);
}
// "made of" (a scene's \`of\`, the first in MICRO order, as main.ts shows it) and the route down must agree: the scene a structure
// is made of is one of the scenes its row goes down to
const { MICRO } = await import('../src/micro.ts');
const disagree = new Map();
let madeOf = 0;
for (const o of Object.values(manifest.organs)) {
  if (o.system === 'micro') continue;
  const s = MICRO.find((x) => x.of(o));
  if (!s) continue;
  madeOf++;
  const r = zoom.entryFor(o);
  if (!r.to.some((t) => t.to === s.key)) { const k = `${o.name} (${o.system}, ${o.tissue}): made of ${s.key}, but goes down to ${said(r)}`; disagree.set(k, (disagree.get(k) ?? 0) + 1); }
}
for (const [k, n] of disagree) say(`made of vs route: ${k}${n > 1 ? ` (×${n})` : ''}`);
console.log(`expected routes: ${EXPECT.length} names checked; made of vs route: ${madeOf} structures with a "made of" scene, ${[...disagree.values()].reduce((a, b) => a + b, 0)} disagree`);
console.log(`zoom ladder: ${keys.length} scenes, all with a scale; ${seen.size} reachable from the body; ${zoom.ENTRY.length} entry rows; ${total - used.get(fallback)} of ${total} structures of the atlas go to a scene of their own tissue, ${used.get(fallback)} to the generic cell`);
if (process.argv.includes('--list')) for (const [r, n] of used) console.log(`  ${String(n).padStart(4)}  → ${r.to.map((s) => s.to).join(', ')}`);
console.log(bad ? `${bad} problem(s)` : '0 problems');
process.exit(bad ? 1 : 0);
