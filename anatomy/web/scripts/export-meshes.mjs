#!/usr/bin/env node
// Write the world-space vertices and triangles of named organs of a compressed system file as JSON, for the Python
// side of the pipeline (which reads plain glTF only):  node export-meshes.mjs skeletal out.json hip-bone-l sacrum ...
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const [system, out, ...ids] = process.argv.slice(2);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(path.join(here, '..', 'public', 'assets', `${system}.opt.glb`));
const result = {};
for (const node of doc.getRoot().listNodes()) {
  const zid = node.getExtras().zid ?? node.getName();
  if (!ids.includes(zid) || !node.getMesh()) continue;
  const m = node.getWorldMatrix(), v = [], t = [], prims = [];
  for (const prim of node.getMesh().listPrimitives()) {
    prims.push({ material: prim.getMaterial()?.getName() ?? null, first: t.length / 3, count: (prim.getIndices()?.getCount() ?? 0) / 3 });
    const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), base = v.length / 3, p = [0, 0, 0];
    for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, p); v.push(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]); }
    for (let i = 0; i < idx.getCount(); i++) t.push(base + idx.getScalar(i));
  }
  result[zid] = { v: v.map((x) => +x.toFixed(5)), t, prims };   // prims: each primitive's material and its run of triangles
}
writeFileSync(out, JSON.stringify(result));
console.log(Object.entries(result).map(([k, r]) => `${k}: ${r.v.length / 3} vertices, ${r.t.length / 3} triangles`).join('\n'));
