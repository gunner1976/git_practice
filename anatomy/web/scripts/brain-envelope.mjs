#!/usr/bin/env node
// Measure the outer envelope of the cerebral cortex (each hemisphere) and of the cerebellum, as seen from the
// centre of each: for every direction on a latitude/longitude grid, the distance to the farthest cortical vertex.
// pipeline/build_inhouse.py turns each envelope, drawn in by a few millimetres, into an in-house white-matter body:
// the third-party "White matter" model bundled with Z-Anatomy has no stated licence and is not shipped.
//
// The envelope is derived from the cortical meshes that ARE shipped (Brain for Blender by Anderson Winkler,
// CC BY-SA 3.0, via Z-Anatomy), so it carries their share-alike licence.
//
//   node scripts/brain-envelope.mjs      -> pipeline/brain_envelope.json
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, '..', 'public', 'assets');
const manifest = JSON.parse(readFileSync(path.join(assets, 'manifest.json'), 'utf8'));
const NU = 40, NV = 64;
const CORTEX = new Set(['Frontal lobe.g', 'Temporal lobe.g', 'Occipital lobe.g', 'Parietal lobe.g', 'Limbic lobe.g', 'Insula.g', 'Interlobar sulci.g']);

/** Which envelope an organ belongs to, or null. */
function groupOf(o) {
  if (o.system !== 'nervous' || (o.role ?? 'organ') !== 'organ' || o.inhouse) return null;
  if (o.parents.includes('Cerebellum.g')) return 'cerebellum';
  if (o.parents.includes('Telencephalon.g') && o.parents.some((p) => CORTEX.has(p)) && (o.side === 'l' || o.side === 'r')) return `telencephalon-${o.side}`;
  return null;
}

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(path.join(assets, 'nervous.opt.glb'));
const points = new Map();        // group -> flat [x, y, z, ...] in the manifest frame (x left, y back, z up)
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const zid = node.getExtras()?.zid ?? node.getParentNode()?.getExtras()?.zid;
  const organ = zid && manifest.organs[zid];
  const grp = organ && groupOf(organ);
  if (!grp) continue;
  let list = points.get(grp);
  if (!list) points.set(grp, list = []);
  const wm = node.getWorldMatrix(), p = [0, 0, 0];
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, p);
      const x = wm[0] * p[0] + wm[4] * p[1] + wm[8] * p[2] + wm[12], y = wm[1] * p[0] + wm[5] * p[1] + wm[9] * p[2] + wm[13], z = wm[2] * p[0] + wm[6] * p[1] + wm[10] * p[2] + wm[14];
      list.push(x, -z, y);                                   // glTF (Y up) -> manifest frame (Z up)
    }
  }
}

const groups = [];
for (const [id, list] of [...points.entries()].sort()) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < list.length; i++) { const a = i % 3; if (list[i] < lo[a]) lo[a] = list[i]; if (list[i] > hi[a]) hi[a] = list[i]; }
  const c = [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2);
  const r = new Float64Array(NU * NV).fill(0);
  for (let i = 0; i < list.length; i += 3) {
    const dx = list[i] - c[0], dy = list[i + 1] - c[1], dz = list[i + 2] - c[2], d = Math.hypot(dx, dy, dz);
    if (d < 1e-6) continue;
    const u = Math.min(NU - 1, Math.floor((Math.asin(dz / d) / Math.PI + 0.5) * NU));
    const v = Math.min(NV - 1, Math.floor(((Math.atan2(dy, dx) / (2 * Math.PI)) + 0.5) * NV));
    if (d > r[u * NV + v]) r[u * NV + v] = d;
  }
  // directions with no cortex behind them (the callosal and brainstem openings): fill from the neighbours
  const at = (u, v) => r[Math.max(0, Math.min(NU - 1, u)) * NV + ((v % NV) + NV) % NV];
  for (let pass = 0; pass < NU; pass++) {
    let holes = 0; const next = r.slice();
    for (let u = 0; u < NU; u++) for (let v = 0; v < NV; v++) {
      if (r[u * NV + v] > 0) continue;
      let s = 0, n = 0;
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(u + du, v + dv); if (q > 0) { s += q; n++; } }
      if (n) next[u * NV + v] = s / n; else holes++;
    }
    r.set(next);
    if (!holes) break;
  }
  // a light smoothing: single cells that stand out would make spikes
  for (let pass = 0; pass < 2; pass++) {
    const next = r.slice();
    for (let u = 0; u < NU; u++) for (let v = 0; v < NV; v++) next[u * NV + v] = (2 * at(u, v) + at(u + 1, v) + at(u - 1, v) + at(u, v + 1) + at(u, v - 1)) / 6;
    r.set(next);
  }
  groups.push({ id, centre: c.map((x) => +x.toFixed(5)), nu: NU, nv: NV, vertices: list.length / 3, radius: Array.from(r, (x) => +x.toFixed(5)) });
  console.log(`${id}: ${list.length / 3} cortical vertices, centre ${c.map((x) => x.toFixed(3))}, radius ${Math.min(...r).toFixed(3)}..${Math.max(...r).toFixed(3)} m`);
}
writeFileSync(path.resolve(here, '..', '..', 'pipeline', 'brain_envelope.json'), JSON.stringify({ about: 'outer envelope of the cortex per hemisphere and of the cerebellum, radial distance per latitude/longitude cell (web/scripts/brain-envelope.mjs)', groups }) + '\n');
