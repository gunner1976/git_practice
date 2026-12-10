#!/usr/bin/env node
// Build one microscopic scene outside the app, from its file src/micro/<key>.ts, and report on it: for a scene that is
// not yet in the list of scenes (src/micro.ts) or the manifest. A scene made from real data reads its meshes from
// public/assets/micro-<key>.glb (or the file given).
//   node scripts/try-scene.mjs <key> [file.glb]
import { readFileSync, existsSync } from 'node:fs';
const key = process.argv[2], file = process.argv[3] ?? new URL(`../public/assets/micro-${key}.glb`, import.meta.url).pathname;
let scan;
if (existsSync(file)) {
  const { NodeIO } = await import('@gltf-transform/core'), THREE = await import('three');
  const doc = await new NodeIO().read(file); scan = new Map();
  for (const node of doc.getRoot().listNodes()) {
    const prim = node.getMesh()?.listPrimitives()[0];
    if (!prim) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(prim.getAttribute('POSITION').getArray()), 3));
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(prim.getIndices().getArray()), 1));
    g.computeVertexNormals(); scan.set(node.getName(), g);
  }
}
const { scene: s } = await import(`../src/micro/${key}.ts`);
const built = s.build(scan); let bad = 0, tris = 0;
const names = built.parts.map((p) => p.name);
if (new Set(names).size !== names.length) { bad++; console.log('a name twice'); }
if (new Set(built.parts.map((p) => p.id)).size !== names.length) { bad++; console.log('an id twice'); }
for (const p of built.parts) {
  p.geometry.computeBoundingBox(); const bb = p.geometry.boundingBox, n = (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3; tris += n;
  if (![bb.min.x, bb.max.y, p.label.x, p.label.y, p.label.z].every(Number.isFinite)) { bad++; console.log(`${p.name}: a position that is not a number`); }
  if (p.color.some((c) => c > 0.66)) console.log(`note: ${p.name} has a colour above 0.66 (it will wash out)`);
  if (p.clue) for (const w of p.name.toLowerCase().replace(/\(.*?\)/g, '').split(/[^a-z]+/).filter((w) => w.length > 4 && !['cells', 'vessels', 'fibres', 'filaments', 'system', 'tissue', 'layer', 'membrane'].includes(w))) if (new RegExp(`\\b${w}`, 'i').test(p.clue)) console.log(`note: the clue for ${p.name} contains "${w}"`);
  console.log(`  ${p.name.padEnd(44)} ${String(Math.round(n)).padStart(7)} triangles  ${p.clue ? '' : '(no clue)'}`);
}
const src = readFileSync(new URL(`../src/micro/${key}.ts`, import.meta.url), 'utf8');
if (!/  names: \[[^\n]*\],\n/.test(src)) { bad++; console.log('no `names: [...]` line'); }
console.log(`${key}: ${names.length} parts, ${Math.round(tris).toLocaleString()} triangles, ${built.facts.length} notes, ${bad} problems`);
console.log(`names: [${names.map((n) => JSON.stringify(n)).join(', ')}],`);
process.exit(bad ? 1 : 0);
