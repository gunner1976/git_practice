import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';
import type { Manifest, OrganEntry } from './types';
import { tissueMaterial, classId, organHash, initClassTables, FIBROUS, CENTRE_LO, CENTRE_SPAN, sectionDepthMaterial, type TissueMaterial } from './materials';

// three-mesh-bvh: fast raycasts over thousands of organ meshes
(THREE.BufferGeometry.prototype as any).computeBoundsTree = computeBoundsTree;
(THREE.BufferGeometry.prototype as any).disposeBoundsTree = disposeBoundsTree;
(THREE.Mesh.prototype as any).raycast = acceleratedRaycast;

export interface OrganMesh extends THREE.Mesh {
  material: TissueMaterial;
  userData: { zid: string; organ: OrganEntry; system: string; centre: THREE.Vector3; hidden?: boolean };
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

/** Write the per-vertex data every shader relies on (see materials.ts): fibre direction + AO, class id + organ hash. */
function prepareGeometry(geom: THREE.BufferGeometry, world: THREE.Matrix4, cls: string, organ: OrganEntry) {
  const pos = geom.attributes.position, n = pos.count;
  const old = geom.attributes.color as THREE.BufferAttribute | undefined;
  const col = new Uint8Array(n * 4), org = new Uint8Array(n * 2), cen = new Uint16Array(n * 3);
  const c = organCentre(organ);
  const cq = [0, 1, 2].map((a) => Math.round(THREE.MathUtils.clamp((c.getComponent(a) - CENTRE_LO.getComponent(a)) / CENTRE_SPAN, 0, 1) * 65535));
  const id = classId(cls), hash = organHash(organ.id);
  const fib = (FIBROUS[cls] ?? 0) > 0;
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
    col[i * 4 + 3] = old ? Math.round(Math.min(1, Math.max(0, old.getX(i))) * 255) : 255;
    org[i * 2] = id; org[i * 2 + 1] = hash;
    cen[i * 3] = cq[0]; cen[i * 3 + 1] = cq[1]; cen[i * 3 + 2] = cq[2];
  }
  geom.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  geom.setAttribute('organ', new THREE.BufferAttribute(org, 2, true));
  geom.setAttribute('ocentre', new THREE.BufferAttribute(cen, 3, true));
  geom.userData.prepared = true;
}

/**
 * The skin is modelled as a thin closed shell (an outer and an inner wall a few millimetres apart), so "inside
 * the skin mesh" is only the skin itself. To fill the body interior when it is cut, the count pass needs the
 * OUTER wall alone. A vertex is on the outer wall if a ray leaving it along its normal side can reach open
 * air; inner-wall vertices face the enclosed body cavity and every ray from them hits skin again.
 * Inner-wall vertices get the class `skin_in`.
 */
function classifySkinWalls(meshes: OrganMesh[]) {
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
  const dirs: THREE.Vector3[] = [];
  for (const a of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1], [1, 1, -1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]]) dirs.push(new THREE.Vector3(a[0], a[1], a[2]).normalize());
  const ray = new THREE.Ray(), nrm = new THREE.Vector3(), d = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  let inner = 0, total = 0;
  for (const m of skins) {
    const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal, org = m.geometry.attributes.organ as THREE.BufferAttribute;
    if (!nor) continue;
    nm.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      nrm.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      ray.origin.copy(v).addScaledVector(nrm, 0.0007);
      let free = false;
      ray.direction.copy(nrm);
      if (!bvh.raycastFirst(ray, THREE.DoubleSide)) free = true;
      for (let k = 0; k < dirs.length && !free; k++) {
        d.copy(nrm).addScaledVector(dirs[k], 0.9);
        if (d.dot(nrm) <= 0.05) continue;                  // stay on the vertex's own side
        ray.direction.copy(d.normalize());
        if (!bvh.raycastFirst(ray, THREE.DoubleSide)) free = true;
      }
      total++;
      if (!free) { org.setX(i, innerId / 255); inner++; }
    }
    org.needsUpdate = true;
  }
  g.dispose();
  console.info(`skin walls: ${inner} of ${total} vertices on the inner wall`);
}

export async function loadSystem(base: string, manifest: Manifest, name: string, onProgress?: (f: number) => void): Promise<LoadedSystem> {
  const sys = manifest.systems[name];
  if (!fibreModels) { fibreModels = buildFibreModels(manifest); initClassTables(manifest.tissue_classes); }
  const url = await pickUrl(base, sys.file);
  const gltf = await loader.loadAsync(url, (e) => { if (onProgress && e.total) onProgress(e.loaded / e.total); });
  const group = new THREE.Group();
  group.name = name;
  const meshes: OrganMesh[] = [];
  let tris = 0;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const src = o as THREE.Mesh;
    const zid: string | undefined = src.userData?.zid ?? src.parent?.userData?.zid;
    const organ = zid ? manifest.organs[zid] : undefined;
    if (!organ) return;
    let geom = src.geometry;
    if (geom.userData.prepared) geom = geom.clone();          // a primitive shared by two nodes: each needs its own per-organ data
    // multi-material organs arrive as one primitive per material; the material name carries the tissue class
    const srcMat = src.material as THREE.MeshStandardMaterial;
    const matCls = (srcMat?.name || '').replace(/^tissue_/, '').replace(/\.\d+$/, '');
    let cls = matCls in manifest.tissue_classes ? matCls : organ.tissue;
    if (MEMBRANE.test(organ.name)) cls = 'fascia';
    const params = manifest.tissue_classes[cls] ?? manifest.tissue_classes['organ'];
    prepareGeometry(geom, src.matrixWorld, cls, organ);
    const mat = tissueMaterial(name, cls, params, srcMat);
    const mesh = new THREE.Mesh(geom, mat) as unknown as OrganMesh;
    // keep the node transform on the object: quantized (normalized int16) positions cannot hold metres if baked into the attribute
    mesh.applyMatrix4(src.matrixWorld);
    mesh.name = zid!;
    mesh.userData = { zid: zid!, organ, system: name, centre: organCentre(organ) };
    mesh.customDepthMaterial = sectionDepthMaterial;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    (geom as any).computeBoundsTree({ targetLeafSize: 8 });
    tris += (geom.index ? geom.index.count : geom.attributes.position.count) / 3;
    meshes.push(mesh);
    group.add(mesh);
  });
  group.updateMatrixWorld(true);
  classifySkinWalls(meshes);
  return { name, group, meshes, tris: Math.round(tris) };
}
