#!/usr/bin/env node
// Give organs of an already-built model file new vertex positions (and normals), without re-running the pipeline that
// made it: the counterpart of export-meshes.mjs. The JSON holds, per organ id, world-space `v` (and optionally `n`) for
// every vertex in the order export-meshes.mjs wrote them (primitive by primitive). Triangles, texture coordinates and
// materials are kept.
//
//   node scripts/set-positions.mjs <file name without .opt.glb> <positions.json>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const [name, json] = process.argv.slice(2);
const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', `${name}.opt.glb`);
const want = JSON.parse(readFileSync(json, 'utf8'));
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(file);
const done = [];
for (const node of doc.getRoot().listNodes()) {
  const zid = node.getExtras()?.zid ?? node.getName();
  const w = want[zid];
  if (!w || !node.getMesh()) continue;
  const m = node.getWorldMatrix();
  // the inverse of a matrix that is a uniform scale and a translation (what optimize.mjs leaves on a node)
  const s = Math.hypot(m[0], m[1], m[2]), t = [m[12], m[13], m[14]];
  if (Math.abs(m[4]) + Math.abs(m[8]) + Math.abs(m[1]) + Math.abs(m[2]) > 1e-9 * s) throw new Error(`${zid}: its node is turned; not handled`);
  let at = 0;
  for (const prim of node.getMesh().listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), n = pos.getCount();
    const p = new Float32Array(n * 3), q = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      p[i * 3 + k] = (w.v[(at + i) * 3 + k] - t[k]) / s;
      if (w.n) q[i * 3 + k] = w.n[(at + i) * 3 + k];
    }
    // fresh accessors: a quantized one may be shared, and cannot hold what lies outside its old range
    prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(p).setBuffer(pos.getBuffer()));
    if (w.n && prim.getAttribute('NORMAL')) prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(q).setBuffer(pos.getBuffer()));
    at += n;
  }
  if (at * 3 !== w.v.length) throw new Error(`${zid}: ${w.v.length / 3} positions given for ${at} vertices`);
  done.push(zid);
}
await doc.transform(prune());
for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === 'EXT_meshopt_compression') ext.setEncoderOptions?.({ method: 'filter' });
await io.write(file, doc);
console.log(JSON.stringify({ file: `${name}.opt.glb`, changed: done, bytes: statSync(file).size }));
