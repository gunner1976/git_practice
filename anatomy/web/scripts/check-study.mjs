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
// a part of a microscopic scene (`µ:scene` or `µ:scene:part`): checked once the scenes are built, below
const microRefs = [];
const check = (where, list) => { for (const ref of list ?? []) { refs++; if (ref.startsWith('µ:')) { microRefs.push([where, ref]); continue; } if (!resolve(ref).length) { bad++; console.log(`  nothing named ${JSON.stringify(ref)} (${where})`); } } };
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
// the microscopic scenes: each is built here as the app builds it, so a scene that throws, or whose list of names has
// fallen behind what it builds, fails the check. `--fix` rewrites the lists.
const { MICRO, checkMotion } = await import('../src/micro.ts');
const fix = process.argv.includes('--fix');
// scenes made from real data: their meshes are read from the file the manifest names, as the app does
const scanFiles = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8')).scans ?? {};
async function readScan(file) {
  const { NodeIO } = await import('@gltf-transform/core'), THREE = await import('three');
  const doc = await new NodeIO().read(new URL(`../public/assets/${file}`, import.meta.url).pathname), out = new Map();
  for (const node of doc.getRoot().listNodes()) {
    const prim = node.getMesh()?.listPrimitives()[0];
    if (!prim) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(prim.getAttribute('POSITION').getArray()), 3));
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(prim.getIndices().getArray()), 1));
    g.computeVertexNormals();
    out.set(node.getName(), g);
  }
  return out;
}
// text shown on screen must not carry an unfilled template placeholder or a broken number (a `${...}` inside a plain quoted string, NaN, undefined)
const shown = (where, root) => {
  const seen = new Set();
  const walk = (v, path, depth) => {
    if (v == null || depth > 12) return;
    if (typeof v === 'string') { if (/\$\{|\bNaN\b|\bundefined\b/.test(v)) { bad++; console.log(`  ${where}${path}: shown text has ${v.match(/\$\{[^}]*\}?|\bNaN\b|\bundefined\b/)[0]}: ${JSON.stringify(v.slice(0, 90))}`); } return; }
    if (typeof v !== 'object' || seen.has(v) || ArrayBuffer.isView(v) || v.isObject3D || v.isBufferGeometry || v.isMaterial || v.isVector3 || v.isColor) return;
    seen.add(v);
    for (const [k, x] of Object.entries(v)) if (k !== 'geometry' && k !== 'mesh') walk(x, `.${k}`, depth + 1);
  };
  walk(root, '', 0);
};
let parts = 0, tris = 0, moving = 0;
for (const s of MICRO) {
  const scan = scanFiles[s.key] ? await readScan(scanFiles[s.key]) : undefined;
  const t0 = performance.now(), built = s.build(scan), ms = performance.now() - t0;
  const names = built.parts.map((p) => p.name);
  parts += names.length; tris += built.parts.reduce((a, p) => a + (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3, 0);
  if (names.join('|') !== s.names.join('|')) {
    if (fix) {
      const file = new URL(`../src/micro/${s.key}.ts`, import.meta.url), text = readFileSync(file, 'utf8');
      const next = text.replace(/  names: \[[^\n]*\],\n/, `  names: [${names.map((n) => JSON.stringify(n)).join(', ')}],\n`);
      if (next === text) { bad++; console.log(`  scene ${s.key}: no names line to rewrite`); } else { (await import('node:fs')).writeFileSync(file, next); console.log(`  scene ${s.key}: names rewritten`); }
    } else { bad++; console.log(`  scene ${s.key}: its names list is out of date (run with --fix)`); }
  }
  if (new Set(names).size !== names.length) { bad++; console.log(`  scene ${s.key}: a name twice`); }
  if (names.length < 4) { bad++; console.log(`  scene ${s.key}: fewer than four parts, no multiple choice`); }
  for (const p of built.parts) {
    const bb = p.geometry.boundingBox ?? (p.geometry.computeBoundingBox(), p.geometry.boundingBox);
    if (![bb.min.x, bb.max.y, p.label.x, p.label.y, p.label.z].every(Number.isFinite)) { bad++; console.log(`  scene ${s.key}: ${p.name} has a position that is not a number`); }
    if (p.clue) for (const w of p.name.toLowerCase().replace(/\(.*?\)/g, '').split(/[^a-z]+/).filter((w) => w.length > 4 && !['cells', 'vessels', 'fibres', 'filaments', 'system', 'tissue', 'layer', 'membrane'].includes(w))) if (new RegExp(`\\b${w}`, 'i').test(p.clue)) console.log(`  note: the clue for ${p.name} (${s.key}) contains "${w}"`);
  }
  for (const k of s.study ?? []) if (!study.STUDY.some((x) => x.key === k)) { bad++; console.log(`  scene ${s.key}: no study view ${k}`); }
  for (const o of [].concat(s.organ ?? [])) if (!study.ORGANS.some((x) => x.label === o)) { bad++; console.log(`  scene ${s.key}: no organ ${o}`); }
  // a scene that moves: its motion must name parts the scene has, carry its label (recorded, computed or schematic) and a
  // note, and have phases that cover 0 to 1 in order, each with its text (the rules are in src/motionspec.ts)
  if (s.motion) { moving++; for (const m of checkMotion(s.motion, built.parts)) { bad++; console.log(`  scene ${s.key}: motion: ${m}`); } }
  shown(`scene ${s.key}`, { ...s, build: undefined, parts: built.parts.map((p) => ({ name: p.name, description: p.description, clue: p.clue, facts: p.facts })), motion: s.motion });
  if (s.first && !names.includes(s.first)) { bad++; console.log(`  scene ${s.key}: opens on ${s.first}, which it does not have`); }
  if (ms > 400) console.log(`  note: scene ${s.key} takes ${ms.toFixed(0)} ms to build`);
}
for (const [where, ref] of microRefs) {
  const [scene, ...rest] = ref.slice(2).split(':'), part = rest.join(':'), sc = MICRO.find((m) => m.key === scene);
  if (!sc) { bad++; console.log(`  no microscopic scene ${scene} (${where})`); }
  else if (part && !sc.names.includes(part)) { bad++; console.log(`  scene ${scene} has no part ${JSON.stringify(part)} (${where})`); }
}
console.log(`${MICRO.length} microscopic scenes, ${parts} parts, ${Math.round(tris).toLocaleString()} triangles, ${moving} with motion`);
// the motions of the body (src/bodymotion/): each is built here from the manifest's boxes (the corners of a structure's
// box stand in for its vertices), and every state's motion is checked by the same rules as a scene's, its tracks
// resolved as references. The states that quiz topics ask about must exist.
const { BODY_MOTIONS } = await import('../src/bodymotion/index.ts');
let bodyStates = 0;
const builtStates = new Map();
for (const bm of BODY_MOTIONS) {
  for (const k of bm.study) if (!study.STUDY.some((x) => x.key === k)) { bad++; console.log(`  motion ${bm.key}: no study view ${k}`); }
  for (const o of bm.organs) if (!study.ORGANS.some((x) => x.label === o)) { bad++; console.log(`  motion ${bm.key}: no organ ${o}`); }
  check(`motion ${bm.key} needs`, bm.needs);
  const ctx = { sex: 'm', points(ref) { const out = []; for (const o of resolve(ref)) for (let c = 0; c < 8; c++) { const p = [c & 1 ? o.bbox.max[0] : o.bbox.min[0], c & 2 ? o.bbox.max[1] : o.bbox.min[1], c & 4 ? o.bbox.max[2] : o.bbox.min[2]]; out.push(p[0], p[2], -p[1]); } return Float32Array.from(out); } };   // (the manifest's frame has z up)
  let states = null;
  try { states = bm.build(ctx); } catch (e) { bad++; console.log(`  motion ${bm.key}: could not be built: ${e.message}`); }
  if (!states) { bad++; console.log(`  motion ${bm.key}: nothing built`); continue; }
  builtStates.set(bm.key, states);
  for (const st of states) shown(`motion ${bm.key}, state ${st.key}`, { name: st.name, motion: st.motion && { name: st.motion.name, note: st.motion.note, scale: st.motion.scale, phases: st.motion.phases, readouts: st.motion.readouts, legend: st.motion.legend } });
  if (new Set(states.map((x) => x.key)).size !== states.length) { bad++; console.log(`  motion ${bm.key}: two states with one key`); }
  for (const st of states) { bodyStates++; for (const m of checkMotion(st.motion, [], (ref) => resolve(ref).length > 0)) { bad++; console.log(`  motion ${bm.key}, state ${st.key}: ${m}`); } }
  // a motion whose states differ by body (reproduction): built for the female body too, and its own states checked
  if (bm.key === 'reproduction') {
    let fs = null;
    try { fs = bm.build({ ...ctx, sex: 'f' }); } catch (e) { bad++; console.log(`  motion ${bm.key} (female): could not be built: ${e.message}`); }
    if (!fs) { bad++; console.log(`  motion ${bm.key} (female): nothing built`); }
    else for (const st of fs) { if (states.some((x) => x.key === st.key)) { bad++; console.log(`  motion ${bm.key}: state ${st.key} on both bodies`); } bodyStates++; states.push(st); for (const m of checkMotion(st.motion, [], (ref) => resolve(ref).length > 0)) { bad++; console.log(`  motion ${bm.key} (female), state ${st.key}: ${m}`); } }
  }
  // a motion that shows what has been chosen (a muscle's action): built and checked for every choice
  if (bm.variants) {
    for (const v of bm.variants()) {
      bm.choose(v);
      let vs = null;
      try { vs = bm.build(ctx); } catch (e) { bad++; console.log(`  motion ${bm.key} (${v}): could not be built: ${e.message}`); }
      if (!vs) { bad++; console.log(`  motion ${bm.key} (${v}): nothing built`); continue; }
      for (const st of vs) { bodyStates++; for (const m of checkMotion(st.motion, [], (ref) => resolve(ref).length > 0)) { bad++; console.log(`  motion ${bm.key} (${v}), state ${st.key}: ${m}`); } }
    }
    bm.choose(null);
  }
}
for (const t of study.TOPICS) {
  if (t.motion && !t.motion.key.startsWith('body:')) {
    // a microscopic scene's motion: the scene must be one of the topic's own, and move with four phases or more
    const sc = MICRO.find((m) => m.key === t.motion.key);
    if (!sc?.motion) { bad++; console.log(`  topic ${t.key}: no microscopic scene with motion ${t.motion.key}`); }
    else if (!t.motion.phases.length && sc.motion.phases.length < 4) { bad++; console.log(`  topic ${t.key}: ${t.motion.key} has fewer than four phases, no multiple choice`); }
    if (sc && !t.scene.includes(`µ:${sc.key}`)) { bad++; console.log(`  topic ${t.key}: its motion's scene µ:${sc.key} is not in its scene`); }
  }
  const within = t.motion?.within ?? 0.5;
  if (!(within > 0 && within < 1)) { bad++; console.log(`  topic ${t.key}: within must lie between 0 and 1`); }
  if (!t.motion?.key.startsWith('body:')) continue;
  const [, k, st] = t.motion.key.split(':'), state = builtStates.get(k)?.find((x) => x.key === st);
  if (!state) { bad++; console.log(`  topic ${t.key}: no motion of the body ${t.motion.key}`); }
  else if (state.motion.phases.length < 4) { bad++; console.log(`  topic ${t.key}: ${t.motion.key} has fewer than four phases, no multiple choice`); }
}
shown('body motions', BODY_MOTIONS);
shown('study', { STUDY: study.STUDY, TOPICS: study.TOPICS, ORGANS: study.ORGANS });
console.log(`${BODY_MOTIONS.length} motions of the body, ${bodyStates} states`);
console.log(`${study.STUDY.length} systems, ${study.TOPICS.length} topics, ${items} quiz items, ${refs} references, ${bad} problems`);
process.exit(bad ? 1 : 0);
