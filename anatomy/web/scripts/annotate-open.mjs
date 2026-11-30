#!/usr/bin/env node
// List the organs whose mesh is an open sheet (a membrane, a retinaculum, an aponeurosis modelled as a single
// surface) in web/public/assets/sheets.json. The section renderer decides "inside or outside" by counting the
// faces a ray crosses, which only works for closed meshes: an open sheet would paint a false cut surface behind
// itself, so the viewer clips sheets but never caps them.
//
// A tube with open ends (a vessel, the stomach, a heart chamber) is NOT a sheet: almost every line through it
// still crosses its wall an even number of times. So each organ with boundary edges is probed with random lines,
// and it is listed only if a large share of the lines that hit it cross it an odd number of times.
//
//   node scripts/annotate-open.mjs      (after scripts/optimize.mjs; reads web/public/assets/*.opt.glb)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const assets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets');
const manifestPath = path.join(assets, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
/** Probe an organ when more than this share of its edges belong to a single triangle... */
const BOUNDARY_SHARE = 0.004;
/** ...and call it a sheet when this share of the random lines that hit it cross it an odd number of times. */
const ODD_SHARE = 0.3, LINES = 96;
/** Only connective sheets qualify. A vessel segment, a bronchus or a heart chamber is open on its own but closed by
 *  its neighbours (the count is taken per tissue group), and the skin has its own outer-wall handling. */
const SHEET_TISSUES = new Set(['fascia', 'ligament', 'tendon']);

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

const byOrgan = new Map();   // zid -> { edges: Map<number, count>, verts: Map<string, id> }
for (const [name, sys] of Object.entries(manifest.systems)) {
  const doc = await io.read(path.join(assets, sys.file.endsWith('.opt.glb') ? sys.file : sys.file.replace(/\.glb$/, '.opt.glb')));
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const zid = node.getExtras()?.zid ?? node.getParentNode()?.getExtras()?.zid;
    if (!zid || !manifest.organs[zid]) continue;
    let o = byOrgan.get(zid);
    if (!o) byOrgan.set(zid, o = { edges: new Map(), verts: new Map(), tris: [] });
    const wm = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), idx = prim.getIndices();
      if (!pos) continue;
      const n = pos.getCount(), ids = new Int32Array(n), p = [0, 0, 0], wp = new Float64Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos.getElement(i, p);
        // world space, welded at 0.02 mm: primitives of one organ (belly, tendon) share their junction
        const x = wm[0] * p[0] + wm[4] * p[1] + wm[8] * p[2] + wm[12], y = wm[1] * p[0] + wm[5] * p[1] + wm[9] * p[2] + wm[13], z = wm[2] * p[0] + wm[6] * p[1] + wm[10] * p[2] + wm[14];
        wp[i * 3] = x; wp[i * 3 + 1] = y; wp[i * 3 + 2] = z;
        const k = `${Math.round(x * 5e4)},${Math.round(y * 5e4)},${Math.round(z * 5e4)}`;
        let id = o.verts.get(k);
        if (id === undefined) o.verts.set(k, id = o.verts.size);
        ids[i] = id;
      }
      const count = idx ? idx.getCount() : n;
      const vi = (i) => (idx ? idx.getScalar(i) : i), at = (i) => ids[vi(i)];
      for (let t = 0; t < count; t += 3) {
        const a = at(t), b = at(t + 1), c = at(t + 2);
        if (a === b || b === c || a === c) continue;
        for (let j = 0; j < 3; j++) { const q = vi(t + j) * 3; o.tris.push(wp[q], wp[q + 1], wp[q + 2]); }
        for (const [u, v] of [[a, b], [b, c], [c, a]]) { const e = u < v ? u * 4194304 + v : v * 4194304 + u; o.edges.set(e, (o.edges.get(e) ?? 0) + 1); }
      }
    }
  }
  console.log(`${name}: read`);
}

// deterministic random numbers, so the list is reproducible
let seed = 0x2545f491;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) / 4294967296); };
/** Number of times the infinite line through p with direction d crosses the triangle soup. */
function crossings(tr, p, d) {
  let n = 0;
  for (let i = 0; i < tr.length; i += 9) {
    const e1x = tr[i + 3] - tr[i], e1y = tr[i + 4] - tr[i + 1], e1z = tr[i + 5] - tr[i + 2];
    const e2x = tr[i + 6] - tr[i], e2y = tr[i + 7] - tr[i + 1], e2z = tr[i + 8] - tr[i + 2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-18) continue;
    const inv = 1 / det, tx = p[0] - tr[i], ty = p[1] - tr[i + 1], tz = p[2] - tr[i + 2];
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    n++;
  }
  return n;
}

const openIds = [];
const byTissue = {};
let probed = 0;
for (const [zid, organ] of Object.entries(manifest.organs)) {
  const o = byOrgan.get(zid);
  if (!o || !o.edges.size || !SHEET_TISSUES.has(organ.tissue)) continue;
  let boundary = 0;
  for (const c of o.edges.values()) if (c === 1) boundary++;
  if (boundary / o.edges.size <= BOUNDARY_SHARE) continue;
  probed++;
  const tr = o.tris;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tr.length; i++) { const a = i % 3; if (tr[i] < lo[a]) lo[a] = tr[i]; if (tr[i] > hi[a]) hi[a] = tr[i]; }
  let hit = 0, odd = 0;
  for (let l = 0; l < LINES * 4 && hit < LINES; l++) {
    // a line through a random surface point, in a random direction: every probe meets the organ
    const t = Math.floor(rnd() * (tr.length / 9)) * 9;
    let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const p = [0, 1, 2].map((k) => tr[t + k] + a * (tr[t + 3 + k] - tr[t + k]) + b * (tr[t + 6 + k] - tr[t + k]));
    const z = rnd() * 2 - 1, ph = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    const n = crossings(tr, p, [r * Math.cos(ph), r * Math.sin(ph), z]);
    if (n === 0) continue;                      // numerically missed its own triangle: skip
    hit++; if (n & 1) odd++;
  }
  if (hit >= 12 && odd / hit > ODD_SHARE) { openIds.push(zid); byTissue[organ.tissue] = (byTissue[organ.tissue] ?? 0) + 1; }
}
openIds.sort();
writeFileSync(path.join(assets, 'sheets.json'), JSON.stringify({ about: 'organs modelled as open sheets: clipped by a section, never capped (scripts/annotate-open.mjs)', open: openIds }) + '\n');
console.log(`${openIds.length} open sheets among ${probed} organs with boundary edges (${byOrgan.size} organs)`, byTissue);
