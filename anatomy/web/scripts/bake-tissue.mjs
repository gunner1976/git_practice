#!/usr/bin/env node
// Bake the manifest's corrected tissue classes into the shipped .glb files, without Blender.
//
// Rounds 7-9 reclassified the tissue of some meshes (pipeline/config.json `tissue_rules` / `tissue_overrides`,
// classify() in pipeline/build_assets.py) after the .glb files were exported. Each material slot of a model carries
// a material named `tissue_<class>`; a slot whose class is no longer in its organ's manifest `tissues` list is
// "stale". This script points every stale primitive at the right `tissue_<class>` material, deciding the class the
// way the loader's old run-time override did (web/src/loader.ts before round 13):
//   - the slot's class is its material name without `tissue_` and a Blender `.001` suffix;
//   - it is stale when the organ has a `tissues` list, the class is a manifest tissue class, and the list lacks it;
//   - a stale slot takes the organ's own class (`tissue`) and the file's first material of that class, in the
//     order three.js meets them walking the scene (so it gets the very same texture the override gave it).
// If a file has no material of that class, a copy of the class's material is taken from another shipped file
// (the same pipeline template: make_export_material(), its three baked tiles), appending its images to the binary
// chunk. Only the JSON chunk changes otherwise: geometry, Meshopt streams, node names and extras stay byte-for-byte.
//
//   node scripts/bake-tissue.mjs            report the stale slots per file (exit 1 if any)
//   node scripts/bake-tissue.mjs --list     ... and each stale slot
//   node scripts/bake-tissue.mjs --write    fix them in web/public/assets in place
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, '..', 'public', 'assets');
const manifest = JSON.parse(readFileSync(path.join(assets, 'manifest.json'), 'utf8'));
const write = process.argv.includes('--write');
const classes = manifest.tissue_classes;

const GLB_MAGIC = 0x46546c67, JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;
export function readGlb(buf) {
  if (buf.readUInt32LE(0) !== GLB_MAGIC) throw new Error('not a glb');
  const jl = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== JSON_CHUNK) throw new Error('first chunk is not JSON');
  const json = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
  let bin = null;
  if (20 + jl < buf.length) {
    const bl = buf.readUInt32LE(20 + jl);
    if (buf.readUInt32LE(24 + jl) !== BIN_CHUNK) throw new Error('second chunk is not BIN');
    bin = buf.subarray(28 + jl, 28 + jl + bl);
  }
  return { json, bin };
}
function pad4(b, fill) { const r = (4 - (b.length % 4)) % 4; return r ? Buffer.concat([b, Buffer.alloc(r, fill)]) : b; }
export function writeGlb(json, bin) {
  const j = pad4(Buffer.from(JSON.stringify(json), 'utf8'), 0x20);
  const parts = [Buffer.alloc(12), Buffer.alloc(8), j];
  if (bin) { const b = pad4(bin, 0); const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(BIN_CHUNK, 4); parts.push(h, b); }
  parts[1].writeUInt32LE(j.length, 0); parts[1].writeUInt32LE(JSON_CHUNK, 4);
  const total = parts.reduce((s, p) => s + p.length, 0);
  parts[0].writeUInt32LE(GLB_MAGIC, 0); parts[0].writeUInt32LE(2, 4); parts[0].writeUInt32LE(total, 8);
  return Buffer.concat(parts);
}

const classOf = (mat) => (mat?.name || '').replace(/^tissue_/, '').replace(/\.\d+$/, '');

/** Every mesh primitive as three.js's GLTFLoader builds and traverses it: scene order, depth first, a node's
 *  primitives before its child nodes; the organ id from the primitive's own object, else its parent's. */
export function walk(json) {
  const out = [];
  const visit = (ni, parentUD) => {
    const nd = json.nodes[ni];
    const ndUD = { ...(nd.extras ?? {}) };
    let nodeUD = ndUD;
    if (nd.mesh !== undefined) {
      const md = json.meshes[nd.mesh];
      if (md.primitives.length === 1) {
        nodeUD = { ...(md.extras ?? {}), ...ndUD };                    // the node is the mesh: mesh extras, then node extras
        out.push({ node: ni, mesh: nd.mesh, prim: 0, zid: nodeUD.zid ?? parentUD?.zid });
      } else {
        md.primitives.forEach((_, k) => out.push({ node: ni, mesh: nd.mesh, prim: k, zid: md.extras?.zid ?? ndUD.zid }));
      }
    }
    for (const c of nd.children ?? []) visit(c, nodeUD);
  };
  const sc = json.scenes[json.scene ?? 0];
  for (const n of sc.nodes) visit(n, null);
  return out;
}

/** The stale primitives of a file and the material index each should take (or the class it needs and lacks). */
export function staleSlots(json) {
  const prims = walk(json);
  const first = new Map();                                        // class -> first material index met (the loader's classMat)
  for (const p of prims) {
    const mi = json.meshes[p.mesh].primitives[p.prim].material;
    if (mi === undefined) continue;
    const m = json.materials[mi];
    if (m?.name) { const c = classOf(m); if (!first.has(c)) first.set(c, mi); }
  }
  const stale = [];
  for (const p of prims) {
    const organ = p.zid ? manifest.organs[p.zid] : undefined;
    if (!organ) continue;
    const mi = json.meshes[p.mesh].primitives[p.prim].material;
    const was = classOf(mi === undefined ? undefined : json.materials[mi]);
    if (!organ.tissues || !(was in classes) || organ.tissues.includes(was)) continue;
    stale.push({ ...p, was, cls: organ.tissue, to: first.get(organ.tissue) });
  }
  return stale;
}

/** A copy of class `cls`'s material from another shipped file, with its textures, samplers and images appended. */
function borrowMaterial(json, bin, cls, files) {
  for (const f of files) {
    const other = readGlb(readFileSync(path.join(assets, f)));
    const mi = other.json.materials?.findIndex((m) => m.name === 'tissue_' + cls);
    if (mi === undefined || mi < 0) continue;
    const mat = structuredClone(other.json.materials[mi]);
    const texMap = new Map(), imgMap = new Map(), smpMap = new Map();
    let chunks = [bin ?? Buffer.alloc(0)], len = chunks[0].length;
    json.textures ??= []; json.images ??= []; json.samplers ??= []; json.bufferViews ??= [];
    const image = (ii) => {
      if (imgMap.has(ii)) return imgMap.get(ii);
      const im = structuredClone(other.json.images[ii]);
      const bv = other.json.bufferViews[im.bufferView];
      const bytes = other.bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
      const pad = (4 - (len % 4)) % 4;
      if (pad) { chunks.push(Buffer.alloc(pad)); len += pad; }
      json.bufferViews.push({ buffer: 0, byteOffset: len, byteLength: bytes.length });
      chunks.push(Buffer.from(bytes)); len += bytes.length;
      im.bufferView = json.bufferViews.length - 1;
      json.images.push(im);
      imgMap.set(ii, json.images.length - 1);
      return json.images.length - 1;
    };
    const texture = (ti) => {
      if (texMap.has(ti)) return texMap.get(ti);
      const t = structuredClone(other.json.textures[ti]);
      if (t.source !== undefined) t.source = image(t.source);
      for (const e of Object.values(t.extensions ?? {})) if (e.source !== undefined) e.source = image(e.source);
      if (t.sampler !== undefined) {
        if (!smpMap.has(t.sampler)) { json.samplers.push(structuredClone(other.json.samplers[t.sampler])); smpMap.set(t.sampler, json.samplers.length - 1); }
        t.sampler = smpMap.get(t.sampler);
      }
      json.textures.push(t);
      texMap.set(ti, json.textures.length - 1);
      return json.textures.length - 1;
    };
    const fix = (o) => { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) { if (k.endsWith('Texture') && v && typeof v.index === 'number') v.index = texture(v.index); else fix(v); } };
    fix(mat);
    for (const e of [...(other.json.extensionsUsed ?? [])]) if (JSON.stringify(mat).includes(e) || (e === 'EXT_texture_webp' && texMap.size)) { json.extensionsUsed ??= []; if (!json.extensionsUsed.includes(e)) json.extensionsUsed.push(e); }
    json.materials.push(mat);
    const newBin = Buffer.concat(chunks);
    if (json.buffers?.length) json.buffers[0].byteLength = newBin.length; else json.buffers = [{ byteLength: newBin.length }];
    return { index: json.materials.length - 1, bin: newBin, from: f };
  }
  throw new Error(`no shipped file has a tissue_${cls} material to copy`);
}

// the files whose organs the loader's loadSystem() reads (micro-scene files are read as plain geometry by loadScan())
const opt = (f) => (existsSync(path.join(assets, f.replace(/\.glb$/, '.opt.glb'))) ? f.replace(/\.glb$/, '.opt.glb') : f);
const files = [...new Set([...Object.values(manifest.systems).map((s) => s.file), ...(manifest.files ?? []),
  ...(manifest.female ? [manifest.female.skin, manifest.female.parts] : [])].map(opt).concat(manifest.inhouse ? [manifest.inhouse.file] : []))].sort();
let total = 0;
const rows = [];
for (const f of files) {
  const file = path.join(assets, f);
  const before = readFileSync(file);
  let { json, bin } = readGlb(before);
  if (!json.meshes || !json.materials) continue;
  const stale = staleSlots(json);
  if (!stale.length) continue;
  total += stale.length;
  const byChange = {};
  for (const s of stale) { const k = `${s.was} -> ${s.cls}${s.to === undefined ? ' (class material missing)' : ''}`; byChange[k] = (byChange[k] ?? 0) + 1; }
  const row = { file: f, stale: stale.length, organs: new Set(stale.map((s) => s.zid)).size, changes: byChange };
  if (process.argv.includes('--list')) for (const s of stale) console.log(`  ${f}  ${s.zid}  (${manifest.organs[s.zid].name})  ${s.was} -> ${s.cls}  material ${s.to ?? 'new'}`);
  if (write) {
    const added = new Map();
    // a mesh used by several nodes is split only if its users disagree (each keeps the same accessors: no geometry is copied)
    const users = new Map();
    for (const p of walk(json)) { const k = `${p.mesh}`; if (!users.has(k)) users.set(k, new Set()); users.get(k).add(p.node); }
    const meshFor = new Map();
    for (const s of stale) {
      let to = s.to;
      if (to === undefined) {
        if (!added.has(s.cls)) {
          if (!json.textures?.length) {
            // a file without texture tiles (inhouse.glb, pipeline/build_inhouse.py): its own plain template, no tiles
            // (the loader draws in-house organs from the class parameters alone)
            json.materials.push({ name: 'tissue_' + s.cls, pbrMetallicRoughness: { metallicFactor: 0.0 } });
            added.set(s.cls, json.materials.length - 1);
            row.created = [...(row.created ?? []), 'tissue_' + s.cls + ' (plain, as build_inhouse.py writes it)'];
          } else {
            const r = borrowMaterial(json, bin, s.cls, files.filter((x) => x !== f));
            bin = r.bin; added.set(s.cls, r.index);
            row.created = [...(row.created ?? []), 'tissue_' + s.cls + ' (copied with its tiles from ' + r.from + ')'];
          }
        }
        to = added.get(s.cls);
      }
      let mesh = s.mesh;
      const others = [...users.get(`${s.mesh}`)].filter((n) => n !== s.node && !stale.some((t) => t.node === n && t.prim === s.prim && t.cls === s.cls));
      if (others.length) {
        const key = `${s.mesh}:${s.node}`;
        if (!meshFor.has(key)) { json.meshes.push(structuredClone(json.meshes[s.mesh])); meshFor.set(key, json.meshes.length - 1); json.nodes[s.node].mesh = json.meshes.length - 1; row.splitMeshes = (row.splitMeshes ?? 0) + 1; }
        mesh = meshFor.get(key);
      }
      json.meshes[mesh].primitives[s.prim].material = to;
    }
    const after = writeGlb(json, bin);
    writeFileSync(file, after);
    row.bytes = `${before.length} -> ${after.length}`;
    const left = staleSlots(readGlb(after).json).length;
    if (left) throw new Error(`${f}: ${left} stale slots left after the fix`);
  }
  rows.push(row);
}
for (const r of rows) console.log(JSON.stringify(r));
console.log(`${total} stale slot${total === 1 ? '' : 's'} in ${rows.length} file${rows.length === 1 ? '' : 's'}${write ? ' (fixed)' : ''}`);
if (!write && total) process.exit(1);
