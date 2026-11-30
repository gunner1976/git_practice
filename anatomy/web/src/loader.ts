import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';
import type { Manifest, OrganEntry, TissueParams } from './types';
import { tissueMaterial, classId, organHash, initClassTables, FIBROUS, CENTRE_LO, CENTRE_SPAN, EXTENT_SPAN, sectionDepthMaterial, type TissueMaterial } from './materials';

// three-mesh-bvh: fast raycasts over thousands of organ meshes
(THREE.BufferGeometry.prototype as any).computeBoundsTree = computeBoundsTree;
(THREE.BufferGeometry.prototype as any).disposeBoundsTree = disposeBoundsTree;
(THREE.Mesh.prototype as any).raycast = acceleratedRaycast;

export interface OrganMesh extends THREE.Mesh {
  material: TissueMaterial;
  userData: { zid: string; organ: OrganEntry; system: string; centre: THREE.Vector3; half: THREE.Vector3; hidden?: boolean };
}

export interface LoadedSystem {
  name: string;
  group: THREE.Group;
  meshes: OrganMesh[];
  tris: number;
}

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

export async function loadManifest(base: string): Promise<Manifest> {
  const r = await fetch(`${base}manifest.json`);
  if (!r.ok) throw new Error(`manifest: ${r.status}`);
  return r.json();
}

/** Prefer the Meshopt-compressed build if the pipeline produced one. */
async function pickUrl(base: string, file: string): Promise<string> {
  const opt = `${base}${file.replace(/\.glb$/, '.opt.glb')}`;
  try {
    const h = await fetch(opt, { method: 'HEAD' });
    if (h.ok) return opt;
  } catch { /* fall through */ }
  return `${base}${file}`;
}

// ------------------------------------------------------------------ fibre fields
// A muscle's fibres run from its origin footprint to its insertion footprint (Z-Anatomy ships both as
// small meshes on the bones; the manifest records them with role origin / insertion). Where one end is
// much narrower than the other the fibres converge on it (pectoralis, deltoid, latissimus). Organs without
// footprints fall back to their principal axis.
interface Footprint { c: THREE.Vector3; r: number; n: number }
interface FibreModel { o: Footprint; i: Footprint }
let fibreModels: Map<string, FibreModel> | null = null;

/** Manifest bounding boxes are in the source frame (Z up); the glTF is Y up. */
function toGl(v: [number, number, number]) { return new THREE.Vector3(v[0], v[2], -v[1]); }

function buildFibreModels(manifest: Manifest) {
  const ends = new Map<string, { origin?: Footprint; insertion?: Footprint }>();
  for (const o of Object.values(manifest.organs)) {
    if (o.role !== 'origin' && o.role !== 'insertion') continue;
    const base = o.name.replace(/ \((origin|insertion) \d+\)$/, '');
    const key = `${base}|${o.side ?? ''}`;
    const lo = toGl(o.bbox.min), hi = toGl(o.bbox.max);
    const c = lo.clone().add(hi).multiplyScalar(0.5), r = lo.distanceTo(hi) * 0.5;
    const e = ends.get(key) ?? {};
    const f = e[o.role];
    if (f) { f.c.multiplyScalar(f.n).add(c).multiplyScalar(1 / (f.n + 1)); f.r = Math.max(f.r, r, f.c.distanceTo(c)); f.n++; }   // several footprints: centroid and spread
    else e[o.role] = { c, r, n: 1 };
    ends.set(key, e);
  }
  const out = new Map<string, FibreModel>();
  for (const [k, e] of ends) if (e.origin && e.insertion && e.origin.c.distanceTo(e.insertion.c) > 0.004) out.set(k, { o: e.origin, i: e.insertion });
  return out;
}

/** Principal axis of a point set (power iteration on the covariance), in the space of the given matrix. */
function principalAxis(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, m: THREE.Matrix4): THREE.Vector3 {
  const n = pos.count, step = Math.max(1, Math.floor(n / 600));
  const v = new THREE.Vector3(), mean = new THREE.Vector3();
  const pts: number[] = [];
  for (let i = 0; i < n; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(m); pts.push(v.x, v.y, v.z); mean.add(v); }
  const k = pts.length / 3; mean.multiplyScalar(1 / k);
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (let i = 0; i < pts.length; i += 3) { const x = pts[i] - mean.x, y = pts[i + 1] - mean.y, z = pts[i + 2] - mean.z; xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z; }
  let a = new THREE.Vector3(0.3, 1, 0.2);
  for (let it = 0; it < 24; it++) a = new THREE.Vector3(xx * a.x + xy * a.y + xz * a.z, xy * a.x + yy * a.y + yz * a.z, xz * a.x + yz * a.y + zz * a.z).normalize();
  if (a.y < 0) a.negate();
  return a.lengthSq() > 0.5 ? a : new THREE.Vector3(0, 1, 0);
}

/** Viewer-side class corrections: enclosing membranes must not be treated as solid organs when cut. */
const MEMBRANE = /^(Pleura|Peritoneum|Pericardium|Greater omentum|Lesser omentum|Mesocolon|Mesentery|Spinal dura|Dura mater|Arachnoid)|capsule|bursa|synovial|tendon sheath|retinaculum/i;

/** Centre of an organ's bounding box, in the viewer's frame. */
export function organCentre(o: OrganEntry) { return toGl(o.bbox.min).add(toGl(o.bbox.max)).multiplyScalar(0.5); }
/** Half-size of an organ's bounding box, in the viewer's frame. */
export function organHalf(o: OrganEntry) { const d = toGl(o.bbox.max).sub(toGl(o.bbox.min)); return new THREE.Vector3(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)).multiplyScalar(0.5); }

let inhouse: Promise<{ scene: THREE.Group }> | null = null;

/** Organs modelled as open sheets (assets/sheets.json, written by scripts/annotate-open.mjs): clipped, never capped. */
let openSheets = new Set<string>();
let sheetsLoaded: Promise<void> | null = null;
function loadSheets(base: string) {
  return (sheetsLoaded ??= fetch(`${base}sheets.json`).then((r) => (r.ok ? r.json() : { open: [] })).then((j) => { openSheets = new Set(j.open ?? []); }).catch(() => {}));
}

/** Hair is not tissue the section should cap, and is dark, not skin-coloured. */
const HAIR = /^(Hairs? of|Pubic hairs|Eyelashes)/i;
const HAIR_PARAMS = { color: [0.035, 0.024, 0.018], roughness: 0.55, sss: 0.0, sss_color: [0.2, 0.12, 0.08], specular: 0.5, sheen: 0.6, clearcoat: 0.0, coat_rough: 0.5, bump: 0.2, cavity: 0.2 } as unknown as TissueParams;

/** Write the per-vertex data every shader relies on (see materials.ts): fibre direction + AO, class id + organ hash. */
function prepareGeometry(geom: THREE.BufferGeometry, world: THREE.Matrix4, cls: string, organ: OrganEntry) {
  const pos = geom.attributes.position, n = pos.count;
  const old = geom.attributes.color as THREE.BufferAttribute | undefined;
  const col = new Uint8Array(n * 4), org = new Uint8Array(n * 2), cen = new Uint16Array(n * 3), ext = new Uint8Array(n * 4);
  const openFlag = openSheets.has(organ.id) ? 255 : 0;
  const c = organCentre(organ), hx = organHalf(organ);
  const eq = [0, 1, 2].map((a) => Math.min(255, Math.ceil(hx.getComponent(a) / EXTENT_SPAN * 255)));
  const cq = [0, 1, 2].map((a) => Math.round(THREE.MathUtils.clamp((c.getComponent(a) - CENTRE_LO.getComponent(a)) / CENTRE_SPAN, 0, 1) * 65535));
  const id = classId(cls), hash = organHash(organ.id);
  const fib = (FIBROUS[cls] ?? 0) > 0;
  const flatAO = cls === 'skin' || cls === 'hair';     // skin patches were baked one by one: their rims would show as dark seams
  const model = fib ? fibreModels?.get(`${organ.name}|${organ.side ?? ''}`) : undefined;
  let axis = new THREE.Vector3(0, 1, 0);
  if (fib && !model) axis = principalAxis(pos, world);
  const p = new THREE.Vector3(), f = new THREE.Vector3(), line = new THREE.Vector3();
  let conv: THREE.Vector3 | null = null, k = 0, sign = 1;
  if (model) {
    line.copy(model.i.c).sub(model.o.c).normalize();
    const ro = Math.max(model.o.r, 0.002), ri = Math.max(model.i.r, 0.002);
    if (ri < 0.6 * ro) { conv = model.i.c; k = Math.min(0.85, 1 - ri / ro); sign = 1; }           // fan converging on the insertion
    else if (ro < 0.6 * ri) { conv = model.o.c; k = Math.min(0.85, 1 - ro / ri); sign = -1; }      // fan spreading from the origin
  }
  for (let i = 0; i < n; i++) {
    if (model) {
      f.copy(line);
      if (conv) { p.fromBufferAttribute(pos, i).applyMatrix4(world); p.subVectors(conv, p).multiplyScalar(sign); if (p.lengthSq() > 1e-8) f.lerp(p.normalize(), k).normalize(); }
    } else f.copy(axis);
    col[i * 4] = Math.round((f.x * 0.5 + 0.5) * 255); col[i * 4 + 1] = Math.round((f.y * 0.5 + 0.5) * 255); col[i * 4 + 2] = Math.round((f.z * 0.5 + 0.5) * 255);
    col[i * 4 + 3] = old && !flatAO ? Math.round(Math.min(1, Math.max(0, old.getX(i))) * 255) : 255;
    org[i * 2] = id; org[i * 2 + 1] = hash;
    cen[i * 3] = cq[0]; cen[i * 3 + 1] = cq[1]; cen[i * 3 + 2] = cq[2];
    ext[i * 4] = eq[0]; ext[i * 4 + 1] = eq[1]; ext[i * 4 + 2] = eq[2]; ext[i * 4 + 3] = openFlag;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  geom.setAttribute('organ', new THREE.BufferAttribute(org, 2, true));
  geom.setAttribute('ocentre', new THREE.BufferAttribute(cen, 3, true));
  geom.setAttribute('oextent', new THREE.BufferAttribute(ext, 4, true));
  geom.userData.prepared = true;
}

/**
 * The skin is modelled as a thin closed shell (an outer and an inner wall a few millimetres apart), so "inside
 * the skin mesh" is only the skin itself. To fill the body interior when it is cut, the count pass needs the
 * OUTER wall alone. Outer-wall vertices face open air, inner-wall vertices face the enclosed body cavity; the
 * two are told apart by how many walls a ray leaving the vertex crosses (see below).
 * Inner-wall vertices get the class `skin_in`.
 */
function classifySkinWalls(meshes: OrganMesh[]) {
  const t0 = performance.now();
  const skinId = classId('skin'), innerId = classId('skin_in');
  const skins = meshes.filter((m) => Math.round((m.geometry.attributes.organ as THREE.BufferAttribute).getX(0) * 255) === skinId);
  if (!skins.length) return;
  // one world-space soup of all skin triangles
  let nTri = 0;
  for (const m of skins) nTri += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  const soup = new Float32Array(nTri * 9);
  const v = new THREE.Vector3();
  let o = 0;
  for (const m of skins) {
    m.updateMatrixWorld(true);
    const pos = m.geometry.attributes.position, idx = m.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld); soup[o++] = v.x; soup[o++] = v.y; soup[o++] = v.z; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(soup, 3));
  const bvh = new MeshBVH(g);
  // Walls are told apart by counting: the skin layer is a closed thin solid, so a ray leaving a point in open
  // air crosses its walls a multiple of four times (outer, inner, inner, outer for each body part it traverses),
  // while a ray leaving a point in the body cavity crosses two more (inner, outer) on its way out. Several rays
  // vote, because a ray that runs through the seam between two patches picks up two extra crossings.
  const dirs: THREE.Vector3[] = [new THREE.Vector3(0, 0, 0)];
  for (const a of [[1, 1, 1], [-1, -1, 1], [1, -1, -1], [-1, 1, -1], [1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]]) dirs.push(new THREE.Vector3(a[0], a[1], a[2]).normalize());
  const ray = new THREE.Ray(), nrm = new THREE.Vector3(), d = new THREE.Vector3();
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), cen = new THREE.Vector3();
  let inner = 0, total = 0, flipped = 0;
  // Triangles vote, not vertices: a vertex on a patch border belongs to the outer wall and to the rim at once,
  // and its averaged normal points nowhere useful. A vertex is on the outer wall if any outer triangle uses it.
  for (const m of skins) {
    const pos = m.geometry.attributes.position, idx = m.geometry.index, org = m.geometry.attributes.organ as THREE.BufferAttribute;
    const n = idx ? idx.count : pos.count;
    const flip = m.matrixWorld.determinant() < 0 ? -1 : 1;
    const outer = new Uint8Array(pos.count), lab = new Uint8Array(n / 3);
    for (let t = 0; t < n; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      pa.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld); pb.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld); pc.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
      nrm.subVectors(pb, pa).cross(v.subVectors(pc, pa)).multiplyScalar(flip);
      if (nrm.lengthSq() < 1e-18) continue;
      nrm.normalize();
      cen.copy(pa).add(pb).add(pc).multiplyScalar(1 / 3);
      let air = 0, cavity = 0;
      for (let k = 0; k < dirs.length; k++) {
        d.copy(nrm).addScaledVector(dirs[k], 0.6);
        if (d.dot(nrm) <= 0.3) continue;                   // stay on the triangle's own side
        d.normalize();
        ray.origin.copy(cen).addScaledVector(nrm, 0.0005); ray.direction.copy(d);
        const c = bvh.raycast(ray, THREE.DoubleSide).length & 3;
        if (c === 0) air++; else if (c === 2) cavity++;
        // the same question asked from the other face: starting inside the skin layer and going back through it,
        // an outer triangle sees three more walls (mod 4), an inner triangle one. This probe does not care if a
        // neighbouring patch overlaps the triangle on its outer side.
        ray.origin.copy(cen).addScaledVector(nrm, -0.0005); ray.direction.copy(d).negate();
        const c2 = bvh.raycast(ray, THREE.DoubleSide).length & 3;
        if (c2 === 3) air++; else if (c2 === 1) cavity++;
        if (Math.abs(air - cavity) >= 2) break;            // both probes agree: decided (the cut tolerates the odd mistake)
      }
      // a false "outer" punches a hole in the cut, a false "inner" is healed by its neighbours: ask for a clear majority
      if (air - cavity >= 2) lab[t / 3] = 1;
    }
    // triangle adjacency, by welded position
    const weld = new Map<string, number>(), vid = new Int32Array(pos.count);
    // quantized positions (integers, normalized or not) weld exactly; float positions at 0.05 mm
    const qs = (pos as THREE.BufferAttribute).array instanceof Float32Array ? 2e4 : (pos as THREE.BufferAttribute).normalized ? 32767 : 1;
    for (let i = 0; i < pos.count; i++) {
      const k = `${Math.round(pos.getX(i) * qs)},${Math.round(pos.getY(i) * qs)},${Math.round(pos.getZ(i) * qs)}`;
      let id = weld.get(k); if (id === undefined) weld.set(k, id = weld.size); vid[i] = id;
    }
    const edges = new Map<number, number[]>();
    const corner = (t: number, j: number) => vid[idx ? idx.getX(t + j) : t + j];
    for (let t = 0; t < n; t += 3) for (let j = 0; j < 3; j++) {
      const a = corner(t, j), b = corner(t, (j + 1) % 3), e = a < b ? a * 4194304 + b : b * 4194304 + a;
      const l = edges.get(e); if (l) l.push(t / 3); else edges.set(e, [t / 3]);
    }
    // Mark by welded position, so a triangle that was split off from its neighbours (its own vertices, typically
    // because it is wound the wrong way round and so has a different normal) joins the wall it lies in.
    const outerAt = new Uint8Array(weld.size);
    for (let t = 0; t < n; t += 3) if (lab[t / 3]) for (let j = 0; j < 3; j++) outerAt[corner(t, j)] = 1;
    for (let i = 0; i < pos.count; i++) outer[i] = outerAt[vid[i]];
    // Such a triangle lies in the outer wall but faces the wrong way: it would be counted as an entry instead of an
    // exit and leave a triangular hole in the cut. Turn it round when it opposes its outer neighbours.
    if (idx) {
      const faceN = (t: number, out: THREE.Vector3) => {
        pa.fromBufferAttribute(pos, idx.getX(t)); pb.fromBufferAttribute(pos, idx.getX(t + 1)); pc.fromBufferAttribute(pos, idx.getX(t + 2));
        return out.subVectors(pb, pa).cross(v.subVectors(pc, pa));
      };
      const mine = new THREE.Vector3(), theirs = new THREE.Vector3(), sum = new THREE.Vector3();
      let turned = 0;
      for (let t = 0; t < n; t += 3) {
        if (lab[t / 3] || !outerAt[corner(t, 0)] || !outerAt[corner(t, 1)] || !outerAt[corner(t, 2)]) continue;
        sum.set(0, 0, 0);
        for (let j = 0; j < 3; j++) { const a = corner(t, j), b = corner(t, (j + 1) % 3); for (const o of edges.get(a < b ? a * 4194304 + b : b * 4194304 + a)!) if (o !== t / 3 && lab[o]) sum.add(faceN(o * 3, theirs).normalize()); }
        if (sum.lengthSq() > 0 && faceN(t, mine).dot(sum) < 0) { const i1 = idx.getX(t + 1); idx.setX(t + 1, idx.getX(t + 2)); idx.setX(t + 2, i1); turned++; }
      }
      if (turned) { idx.needsUpdate = true; flipped += turned; }
    }
    for (let i = 0; i < pos.count; i++) { total++; if (!outer[i]) { org.setX(i, innerId / 255); inner++; } }
    org.needsUpdate = true;
  }
  g.dispose();
  console.info(`skin walls: ${inner} of ${total} vertices on the inner wall, ${flipped} triangles turned round, ${Math.round(performance.now() - t0)} ms`);

  // The skin arrives as regional patches, each a closed shell: at a patch border the stored normal leans towards
  // the rim that joins the two walls, which shows as a seam. Rebuild the outer wall's normals from outer-wall
  // triangles only, shared between patches wherever their border vertices coincide.
  const acc = new Map<string, THREE.Vector3>();
  const keyOf = (p: THREE.Vector3) => `${Math.round(p.x / 0.0003)},${Math.round(p.y / 0.0003)},${Math.round(p.z / 0.0003)}`;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3();
  const isOuter = (org: THREE.BufferAttribute, i: number) => Math.round(org.getX(i) * 255) === skinId;
  for (const m of skins) {
    const pos = m.geometry.attributes.position, idx = m.geometry.index, org = m.geometry.attributes.organ as THREE.BufferAttribute;
    const n = idx ? idx.count : pos.count;
    const flip = m.matrixWorld.determinant() < 0 ? -1 : 1;
    for (let t = 0; t < n; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      if (!isOuter(org, i0) || !isOuter(org, i1) || !isOuter(org, i2)) continue;
      a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
      fn.subVectors(b, a).cross(v.subVectors(c, a)).multiplyScalar(flip);          // area-weighted face normal
      for (const p of [a, b, c]) { const k = keyOf(p); const s = acc.get(k); if (s) s.add(fn); else acc.set(k, fn.clone()); }
    }
  }
  const m3 = new THREE.Matrix3();
  for (const m of skins) {
    const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal as THREE.BufferAttribute | undefined, org = m.geometry.attributes.organ as THREE.BufferAttribute;
    if (!nor) continue;
    m3.setFromMatrix4(m.matrixWorld).transpose();                                   // world normal -> local
    for (let i = 0; i < pos.count; i++) {
      if (!isOuter(org, i)) continue;
      const s = acc.get(keyOf(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)));
      if (!s || s.lengthSq() < 1e-20) continue;
      nrm.copy(s).applyMatrix3(m3).normalize();
      nor.setXYZ(i, nrm.x, nrm.y, nrm.z);
    }
    nor.needsUpdate = true;
  }
}

export async function loadSystem(base: string, manifest: Manifest, name: string, onProgress?: (f: number) => void): Promise<LoadedSystem> {
  const sys = manifest.systems[name];
  if (!fibreModels) { fibreModels = buildFibreModels(manifest); initClassTables(manifest.tissue_classes); }
  const url = await pickUrl(base, sys.file);
  await loadSheets(base);
  const gltf = await loader.loadAsync(url, (e) => { if (onProgress && e.total) onProgress(e.loaded / e.total); });
  const group = new THREE.Group();
  group.name = name;
  const meshes: OrganMesh[] = [];
  let tris = 0;
  gltf.scene.updateMatrixWorld(true);
  const addNode = (o: THREE.Object3D) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const src = o as THREE.Mesh;
    const zid: string | undefined = src.userData?.zid ?? src.parent?.userData?.zid;
    const organ = zid ? manifest.organs[zid] : undefined;
    if (!organ || organ.system !== name) return;
    let geom = src.geometry;
    if (geom.userData.prepared) geom = geom.clone();          // a primitive shared by two nodes: each needs its own per-organ data
    // multi-material organs arrive as one primitive per material; the material name carries the tissue class
    const srcMat = src.material as THREE.MeshStandardMaterial;
    const matCls = (srcMat?.name || '').replace(/^tissue_/, '').replace(/\.\d+$/, '');
    let cls = matCls in manifest.tissue_classes ? matCls : organ.tissue;
    if (MEMBRANE.test(organ.name)) cls = 'fascia';
    const hair = HAIR.test(organ.name);
    if (hair) cls = 'hair';
    const params = hair ? HAIR_PARAMS : (manifest.tissue_classes[cls] ?? manifest.tissue_classes['organ']);
    prepareGeometry(geom, src.matrixWorld, cls, organ);
    const mat = tissueMaterial(name, cls, params, hair || organ.inhouse ? undefined : srcMat);   // no texture tiles for hair and in-house models
    const mesh = new THREE.Mesh(geom, mat) as unknown as OrganMesh;
    // keep the node transform on the object: quantized (normalized int16) positions cannot hold metres if baked into the attribute
    mesh.applyMatrix4(src.matrixWorld);
    mesh.name = zid!;
    mesh.userData = { zid: zid!, organ, system: name, centre: organCentre(organ), half: organHalf(organ) };
    mesh.customDepthMaterial = sectionDepthMaterial;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    (geom as any).computeBoundsTree({ targetLeafSize: 8 });
    tris += (geom.index ? geom.index.count : geom.attributes.position.count) / 3;
    meshes.push(mesh);
    group.add(mesh);
  };
  gltf.scene.traverse(addNode);
  // in-house organs (procedural replacements for meshes excluded for licence reasons) live in one small shared file
  if (manifest.inhouse && Object.values(manifest.organs).some((o) => o.inhouse && o.system === name)) {
    const extra = await (inhouse ??= loader.loadAsync(`${base}${manifest.inhouse.file}`));
    extra.scene.updateMatrixWorld(true);
    extra.scene.traverse(addNode);
  }
  group.updateMatrixWorld(true);
  classifySkinWalls(meshes);
  return { name, group, meshes, tris: Math.round(tris) };
}
