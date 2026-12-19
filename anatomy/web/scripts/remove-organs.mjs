#!/usr/bin/env node
// Remove organs from an already-built system file without re-running the Blender pipeline.
// Used when a licence review finds a mesh that must not ship.
//
//   node scripts/remove-organs.mjs <system> <organ id> [<organ id> ...]
//
// Rewrites web/public/assets/<system>.opt.glb in place and prints the counts the manifest needs. The manifest is
// not touched here: delete the organ entries, subtract the meshes and triangles from the system and list the
// objects under its `excluded` (with Python's json, so the file keeps the pipeline's formatting).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const [system, ...ids] = process.argv.slice(2);
if (!system || !ids.length) { console.error('usage: remove-organs.mjs <system> <organ id>...'); process.exit(1); }
const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', `${system}.opt.glb`);
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(file);
const want = new Set(ids);
let removed = 0, tris = 0;
for (const node of doc.getRoot().listNodes()) {
  const zid = node.getExtras()?.zid ?? node.getParentNode()?.getExtras()?.zid;
  if (!want.has(zid) || !node.getMesh()) continue;
  for (const p of node.getMesh().listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  node.dispose(); removed++;
}
await doc.transform(prune());
// keep the compression optimize.mjs gave the file (filtered), which the default would not
for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === 'EXT_meshopt_compression') (ext).setEncoderOptions?.({ method: 'filter' });
await io.write(file, doc);
console.log(JSON.stringify({ system, removed, tris, bytes: statSync(file).size }));
