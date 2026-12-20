#!/usr/bin/env node
// Write the world-space vertices and triangles of named organs of a compressed system file as JSON, for the Python
// side of the pipeline (which reads plain glTF only):  node export-meshes.mjs skeletal out.json hip-bone-l sacrum ...
// With --normals the vertex normals are written too (`n`, world space, in the same order), for a script that moves the
// vertices and turns the normals with them (set-positions.mjs takes both).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), normals = args.includes('--normals');
const [system, out, ...ids] = args.filter((a) => a !== '--normals');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(path.join(here, '..', 'public', 'assets', `${system}.opt.glb`));
const result = {};
for (const node of doc.getRoot().listNodes()) {
  const zid = node.getExtras().zid ?? node.getName();
  if (!ids.includes(zid) || !node.getMesh()) continue;
  const m = node.getWorldMatrix(), v = [], t = [], prims = [], nv = [];
  for (const prim of node.getMesh().listPrimitives()) {
    prims.push({ material: prim.getMaterial()?.getName() ?? null, first: t.length / 3, count: (prim.getIndices()?.getCount() ?? 0) / 3 });
    const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), base = v.length / 3, p = [0, 0, 0];
    for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, p); v.push(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]); }
    for (let i = 0; i < idx.getCount(); i++) t.push(base + idx.getScalar(i));
    const nrm = normals ? prim.getAttribute('NORMAL') : null;
    if (normals) for (let i = 0; i < pos.getCount(); i++) { if (nrm) nrm.getElement(i, p); else p.fill(0); const l = Math.hypot(p[0], p[1], p[2]) || 1; nv.push(+(p[0] / l).toFixed(5), +(p[1] / l).toFixed(5), +(p[2] / l).toFixed(5)); }   // (nodes are a uniform scale and a translation: the direction is kept)
  }
  result[zid] = { v: v.map((x) => +x.toFixed(5)), t, prims, ...(normals ? { n: nv } : {}) };   // prims: each primitive's material and its run of triangles
}
writeFileSync(out, JSON.stringify(result));
console.log(Object.entries(result).map(([k, r]) => `${k}: ${r.v.length / 3} vertices, ${r.t.length / 3} triangles`).join('\n'));
