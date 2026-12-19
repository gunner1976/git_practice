import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';
import type { Manifest, OrganEntry, TissueParams } from './types';
import { skinFolds } from './skinfolds';
import { tissueMaterial, classId, organHash, initClassTables, FIBROUS, CENTRE_LO, CENTRE_SPAN, EXTENT_SPAN, sectionDepthMaterial, type TissueMaterial } from './materials';

// three-mesh-bvh: fast raycasts over thousands of organ meshes
(THREE.BufferGeometry.prototype as any).computeBoundsTree = computeBoundsTree;
(THREE.BufferGeometry.prototype as any).disposeBoundsTree = disposeBoundsTree;
(THREE.Mesh.prototype as any).raycast = acceleratedRaycast;

export interface OrganMesh extends THREE.Mesh {
  material: TissueMaterial;
  userData: { zid: string; organ: OrganEntry; system: string; centre: THREE.Vector3; half: THREE.Vector3; hidden?: boolean; /** hair drawn on cards: see-through where its texture is */ cards?: boolean; /** where its label points, if not at its middle */ label?: THREE.Vector3; /** not drawn at this moment of a motion (see player.ts), and whether it would be drawn otherwise */ away?: boolean; vis0?: boolean };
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

/** Origin and insertion footprints of a muscle (centre and radius each), if the manifest has both. */
export function attachmentsOf(organ: OrganEntry) { return fibreModels?.get(`${organ.name}|${organ.side ?? ''}`); }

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
/**
 * The skin comes as coarse patches (edges of several centimetres on the trunk and the limbs), which is enough for a
 * body at rest but makes every crease of a pose a few flat facets. Each triangle is split in four, up to twice, until
 * the edges are under two centimetres. The new vertices on the rim of a patch are recorded (`userData.hang`: vertex,
 * end, end): in a pose they are kept on the straight line between the ends of their edge, so that a patch and its
 * neighbour, refined or not, still meet without a gap.
 */
/** Organs that the atlas itself shows with a window cut in the wall, to look inside. Checked in the source
 *  (Z-Anatomy VisceralSystem100.fbx, object "Stomach"): a flat, round opening in the front wall of the body of the
 *  stomach, 49 mm across (radius 24.0 to 25.1 mm about its centre, 1.3 mm out of its plane), which the decimation keeps
 *  (72 boundary vertices). It is presumably there to show the lining: the stomach's child object "Mucosa of stomach"
 *  has no geometry in the exported file, so nothing is behind the window but the stomach's own far wall.
 *  Such an organ is drawn from both sides, so that the window shows the inside of the wall instead of a see-through
 *  hole (every other organ is drawn from the front only), with its inside lifted a little (materials.ts,
 *  INSIDE_LIGHT_DRAWN), and its card says what the window is (main.ts). The scanned shape is not changed. A search of
 *  every model file for open boundaries found no other window in an organ (the rest are the cut ends of vessels and
 *  tubes, the skin's patches, sheets, and seams between parts; see README, Phase 2). */
export const ATLAS_WINDOWS: Record<string, string> = {
  stomach: 'The round opening in the front wall is a window cut by the atlas (Z-Anatomy) to look inside the stomach, not a hole in a real stomach. The atlas names a lining behind it (the mucosa, with its folds), but its files hold no shape for it, so the window shows the inside of the stomach\'s own wall.',
};
/** skin that is finely modelled already */
const FINE_SKIN = /nail|perionyx|auricle|helix|concha|tragus|scapha|lobule|fossa antihelica|antihelix|eyelid|lip|nostril|umbilicus/i;
/** Load one model file: in one piece, or, where the manifest says it is stored in pieces, piece by piece. */
/** The bytes of one asset file: in one piece, or, where the manifest says it is stored in pieces, piece by piece. */
export async function loadBytes(base: string, file: string, manifest: Manifest, onProgress?: (f: number) => void): Promise<ArrayBuffer> {
  const pieces = manifest.split?.[file];
  if (!pieces) { const r = await fetch(`${base}${file}`); if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.arrayBuffer(); }
  const parts: Uint8Array[] = [];
  for (let i = 0; i < pieces; i++) {
    const text = manifest.split_encoding === 'base64';
    const r = await fetch(`${base}${file}.${i}.${text ? 'txt' : 'bin'}`);
    if (!r.ok) throw new Error(`${file}, piece ${i + 1} of ${pieces}: ${r.status}`);
    if (text) {
      const raw = atob((await r.text()).trim()), bytes = new Uint8Array(raw.length);
      for (let k = 0; k < raw.length; k++) bytes[k] = raw.charCodeAt(k);
      parts.push(bytes);
    } else parts.push(new Uint8Array(await r.arrayBuffer()));
    onProgress?.((i + 1) / pieces);
  }
  const whole = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { whole.set(p, at); at += p.length; }
  return whole.buffer;
}
/** Load one model file. */
async function loadGlb(base: string, file: string, manifest: Manifest, onProgress?: (f: number) => void) {
  if (!manifest.split?.[file]) return loader.loadAsync(`${base}${file}`, (e) => { if (onProgress && e.total) onProgress(e.loaded / e.total); });
  return loader.parseAsync(await loadBytes(base, file, manifest, onProgress), base);
}

/** The meshes of a file of real data for a microscopic scene, by name: plain geometry in the file's own units. */
export async function loadScan(base: string, file: string, manifest: Manifest): Promise<Map<string, THREE.BufferGeometry>> {
  const gltf = manifest.split?.[file] ? await loadGlb(base, file, manifest) : await loader.loadAsync(await pickUrl(base, file));
  const out = new Map<string, THREE.BufferGeometry>(), v = new THREE.Vector3();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const src = m.geometry.attributes.position, pos = new Float32Array(src.count * 3);
    for (let i = 0; i < src.count; i++) { v.fromBufferAttribute(src, i).applyMatrix4(m.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (m.geometry.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(m.geometry.index.array as ArrayLike<number>), 1));
    g.computeVertexNormals();
    out.set(m.name, g);
  });
  return out;
}

function refineSkin(geom: THREE.BufferGeometry, world: THREE.Matrix4): THREE.BufferGeometry {
  if (!geom.index) return geom;
  const names = Object.keys(geom.attributes), src = names.map((k) => geom.attributes[k] as THREE.BufferAttribute);
  const size = src.map((a) => a.itemSize), data: number[][] = src.map((a) => { const out: number[] = []; for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out.push(a.getComponent(i, c)); return out; });
  let index = Array.from(geom.index.array as ArrayLike<number>);
  const pi = names.indexOf('position'), ni = names.indexOf('normal'), P = data[pi], hang: number[] = [];
  const scale = new THREE.Vector3().setFromMatrixScale(world);
  const edge = (a: number, b: number) => Math.hypot((P[a * 3] - P[b * 3]) * scale.x, (P[a * 3 + 1] - P[b * 3 + 1]) * scale.y, (P[a * 3 + 2] - P[b * 3 + 2]) * scale.z);
  let levels = 0;
  for (; levels < 2; levels++) {
    let sum = 0;
    for (let t = 0; t < index.length; t += 3) sum += edge(index[t], index[t + 1]) + edge(index[t + 1], index[t + 2]) + edge(index[t + 2], index[t]);
    if (sum / index.length < 0.02) break;
    const mid = new Map<number, { v: number; uses: number; a: number; b: number }>(), next: number[] = [];
    const m = (a: number, b: number) => {
      const key = a < b ? a * 1048576 + b : b * 1048576 + a;
      let e = mid.get(key);
      if (!e) {
        const v = P.length / 3;
        for (let k = 0; k < data.length; k++) for (let c = 0; c < size[k]; c++) data[k].push((data[k][a * size[k] + c] + data[k][b * size[k] + c]) / 2);
        mid.set(key, e = { v, uses: 0, a, b });
      }
      e.uses++;
      return e.v;
    };
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t], b = index[t + 1], c = index[t + 2], ab = m(a, b), bc = m(b, c), ca = m(c, a);
      next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    for (const e of mid.values()) if (e.uses === 1) hang.push(e.v, e.a, e.b);     // on the rim of the patch
    index = next;
  }
  if (!levels) return geom;
  const out = new THREE.BufferGeometry();
  names.forEach((k, i) => {
    if (i === ni) { const N = data[i]; for (let v = 0; v < N.length; v += 3) { const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1; N[v] /= l; N[v + 1] /= l; N[v + 2] /= l; } }
    out.setAttribute(k, new THREE.BufferAttribute(Float32Array.from(data[i]), size[i]));
  });
  out.setIndex(new THREE.BufferAttribute(P.length / 3 > 65535 ? Uint32Array.from(index) : Uint16Array.from(index), 1));
  out.userData.hang = Uint32Array.from(hang);
  return out;
}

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
  const flatAO = cls === 'skin' || cls === 'skin_in' || cls === 'hair';     // skin patches were baked one by one: their rims would show as dark seams
  const model = fib ? fibreModels?.get(`${organ.name}|${organ.side ?? ''}`) : undefined;
  let axis = new THREE.Vector3(0, 1, 0);
  if (fib && !model) axis = organ.axis ? new THREE.Vector3(...organ.axis).normalize() : principalAxis(pos, world);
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
 * The skin is modelled as regional patches, each a thin closed shell: an outer wall, an inner wall a few
 * millimetres below it, and a rim joining the two along the patch border. "Inside the skin mesh" is therefore
 * only the skin itself; to fill the whole body interior when it is cut, the section needs the OUTER wall alone.
 *
 * Sorting it out, robustly:
 *  1. Each patch is split into smooth sheets: triangles joined across an edge belong together unless the edge
 *     is a crease. The walls meet the rim at right angles, so outer wall, rim and inner wall come apart.
 *  2. Each sheet votes as a whole. From a sample of its triangles a ray is sent off along the normal: open air
 *     is a multiple of four wall crossings away (outer, inner, inner, outer for every body part in the way), the
 *     body cavity two more. The same question is asked from the triangle's other face (three or one, mod 4).
 *     The source's own marking of the inner wall (a "Skin-in" material, carried through as class skin_in) counts
 *     as one more, weak, vote: it is right for most faces but wrong for whole chunks of some patches.
 *  3. Vertices of outer sheets get the class skin, all others skin_in; a triangle spanning both (the rim) belongs
 *     to neither surface.
 *  4. Outer normals are rebuilt from outer triangles only and shared across patches, so patch borders (where the
 *     stored normal leans into the rim) do not show as seams.
 */
function classifySkinWalls(meshes: OrganMesh[]) {
  const t0 = performance.now();
  const skinId = classId('skin'), innerId = classId('skin_in');
  const classOf = (m: OrganMesh) => Math.round((m.geometry.attributes.organ as THREE.BufferAttribute).getX(0) * 255);
  const skins = meshes.filter((m) => { const c = classOf(m); return c === skinId || c === innerId; });
  if (!skins.length) return;
  const v = new THREE.Vector3(), nrm = new THREE.Vector3(), d = new THREE.Vector3(), cen = new THREE.Vector3();
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3();

  // one world-space soup of all skin triangles, for the crossing counts
  let nTri = 0;
  for (const m of skins) { m.updateMatrixWorld(true); nTri += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }
  const soup = new Float32Array(nTri * 9);
  let o = 0;
  for (const m of skins) {
    const pos = m.geometry.attributes.position, idx = m.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld); soup[o++] = v.x; soup[o++] = v.y; soup[o++] = v.z; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(soup, 3));
  const bvh = new MeshBVH(g);
  const ray = new THREE.Ray();
  const tilt = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 1).normalize(), new THREE.Vector3(-1, 1, -1).normalize()];

  // patches: every mesh of one organ (the outer and inner primitives of current assets, or the single one of older ones)
  const patches = new Map<string, OrganMesh[]>();
  for (const m of skins) { const l = patches.get(m.userData.zid); if (l) l.push(m); else patches.set(m.userData.zid, [m]); }
  const outerOf = new Map<OrganMesh, Uint8Array>();
  let sheets = 0, flipped = 0;
  for (const parts of patches.values()) {
    // triangles of the patch, welded by position
    const weld = new Map<string, number>();
    const tri: { m: OrganMesh; t: number; a: number; b: number; c: number; n: THREE.Vector3; area: number; cen: THREE.Vector3; file: number }[] = [];
    for (const m of parts) {
      const pos = m.geometry.attributes.position, idx = m.geometry.index, n = idx ? idx.count : pos.count;
      const flip = m.matrixWorld.determinant() < 0 ? -1 : 1, file = classOf(m) === skinId ? 1 : -1;
      const id = (i: number) => { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); const k = `${Math.round(v.x * 1e5)},${Math.round(v.y * 1e5)},${Math.round(v.z * 1e5)}`; let w = weld.get(k); if (w === undefined) weld.set(k, w = weld.size); return w; };
      for (let t = 0; t < n; t += 3) {
        const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
        pa.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld); pb.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld); pc.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
        const fn = new THREE.Vector3().subVectors(pb, pa).cross(v.subVectors(pc, pa)).multiplyScalar(flip);
        const area = fn.length() * 0.5;
        if (area < 1e-12) continue;
        tri.push({ m, t, a: id(i0), b: id(i1), c: id(i2), n: fn.normalize(), area, cen: new THREE.Vector3().copy(pa).add(pb).add(pc).multiplyScalar(1 / 3), file });
      }
    }
    // smooth sheets: union triangles across every edge that is not a crease
    const parent = new Int32Array(tri.length).map((_, i) => i);
    const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const edges = new Map<number, number[]>(), W = weld.size + 1;
    tri.forEach((q, i) => { for (const [x, y] of [[q.a, q.b], [q.b, q.c], [q.c, q.a]]) { const e = x < y ? x * W + y : y * W + x; const l = edges.get(e); if (l) l.push(i); else edges.set(e, [i]); } });
    for (const l of edges.values()) if (l.length === 2 && tri[l[0]].n.dot(tri[l[1]].n) > 0.5) parent[find(l[0])] = find(l[1]);
    const members = new Map<number, number[]>();
    tri.forEach((_, i) => { const r = find(i); const l = members.get(r); if (l) l.push(i); else members.set(r, [i]); });
    // each sheet votes
    const outerTri = new Uint8Array(tri.length);
    for (const list of members.values()) {
      sheets++;
      let score = 0, areaAll = 0, areaFile = 0;
      for (const i of list) { areaAll += tri[i].area; areaFile += tri[i].area * tri[i].file; }
      const step = Math.max(1, Math.floor(list.length / 16));
      let asked = 0;
      for (let k = 0; k < list.length; k += step) {
        const q = tri[list[k]];
        for (const tl of tilt) {
          d.copy(q.n).addScaledVector(tl, 0.6);
          if (d.dot(q.n) <= 0.3) continue;
          d.normalize();
          ray.origin.copy(q.cen).addScaledVector(q.n, 0.0005); ray.direction.copy(d);
          const c1 = bvh.raycast(ray, THREE.DoubleSide).length & 3;
          if (c1 === 0) score++; else if (c1 === 2) score--;
          ray.origin.copy(q.cen).addScaledVector(q.n, -0.0005); ray.direction.copy(d).negate();
          const c2 = bvh.raycast(ray, THREE.DoubleSide).length & 3;
          if (c2 === 3) score++; else if (c2 === 1) score--;
          asked += 2;
        }
      }
      score += 0.2 * asked * (areaFile / areaAll);              // the source's marking: a fifth of the say
      if (score > 0) for (const i of list) outerTri[i] = 1;
    }
    // vertices of outer sheets, by welded position (so a split-off vertex joins the wall it lies in)
    const outerAt = new Uint8Array(weld.size);
    tri.forEach((q, i) => { if (outerTri[i]) { outerAt[q.a] = 1; outerAt[q.b] = 1; outerAt[q.c] = 1; } });
    for (const m of parts) outerOf.set(m, new Uint8Array(m.geometry.attributes.position.count));
    tri.forEach((q) => {
      const idx = q.m.geometry.index, out = outerOf.get(q.m)!;
      const i0 = idx ? idx.getX(q.t) : q.t, i1 = idx ? idx.getX(q.t + 1) : q.t + 1, i2 = idx ? idx.getX(q.t + 2) : q.t + 2;
      out[i0] = outerAt[q.a]; out[i1] = outerAt[q.b]; out[i2] = outerAt[q.c];
    });
    // a triangle that lies in the outer wall but is wound the wrong way round would count as an entry instead of
    // an exit: turn it round when it opposes its outer neighbours
    tri.forEach((q, i) => {
      const idx = q.m.geometry.index;
      if (!idx || outerTri[i] || !outerAt[q.a] || !outerAt[q.b] || !outerAt[q.c]) return;
      cen.set(0, 0, 0);
      for (const [x, y] of [[q.a, q.b], [q.b, q.c], [q.c, q.a]]) for (const j of edges.get(x < y ? x * W + y : y * W + x)!) if (j !== i && outerTri[j]) cen.add(tri[j].n);
      if (cen.lengthSq() > 0 && q.n.dot(cen) < 0) { const i1 = idx.getX(q.t + 1); idx.setX(q.t + 1, idx.getX(q.t + 2)); idx.setX(q.t + 2, i1); idx.needsUpdate = true; flipped++; }
    });
  }
  g.dispose();
  let inner = 0, total = 0;
  for (const m of skins) {
    const org = m.geometry.attributes.organ as THREE.BufferAttribute, out = outerOf.get(m)!;
    for (let i = 0; i < org.count; i++) { total++; if (out[i]) org.setX(i, skinId / 255); else { org.setX(i, innerId / 255); inner++; } }
    org.needsUpdate = true;
  }
  console.info(`skin walls: ${inner} of ${total} vertices on the inner wall, ${sheets} sheets in ${patches.size} patches, ${flipped} triangles turned round, ${Math.round(performance.now() - t0)} ms`);

  // Outer normals: at a patch border the stored normal leans towards the rim, which shows as a seam. Rebuild them
  // from outer-wall triangles only, shared between patches wherever their border vertices coincide.
  const acc = new Map<string, THREE.Vector3>();
  const keyOf = (p: THREE.Vector3) => `${Math.round(p.x / 0.0003)},${Math.round(p.y / 0.0003)},${Math.round(p.z / 0.0003)}`;
  const fn = new THREE.Vector3();
  for (const m of skins) {
    const pos = m.geometry.attributes.position, idx = m.geometry.index, out = outerOf.get(m)!;
    const n = idx ? idx.count : pos.count;
    const flip = m.matrixWorld.determinant() < 0 ? -1 : 1;
    for (let t = 0; t < n; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      if (!out[i0] || !out[i1] || !out[i2]) continue;
      pa.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld); pb.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld); pc.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
      fn.subVectors(pb, pa).cross(v.subVectors(pc, pa)).multiplyScalar(flip);          // area-weighted face normal
      for (const p of [pa, pb, pc]) { const k = keyOf(p); const s = acc.get(k); if (s) s.add(fn); else acc.set(k, fn.clone()); }
    }
  }
  const m3 = new THREE.Matrix3();
  for (const m of skins) {
    const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal as THREE.BufferAttribute | undefined, out = outerOf.get(m)!;
    if (!nor) continue;
    m3.setFromMatrix4(m.matrixWorld).transpose();                                   // world normal -> local
    for (let i = 0; i < pos.count; i++) {
      if (!out[i]) continue;
      const s = acc.get(keyOf(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)));
      if (!s || s.lengthSq() < 1e-20) continue;
      nrm.copy(s).applyMatrix3(m3).normalize();
      nor.setXYZ(i, nrm.x, nrm.y, nrm.z);
    }
    nor.needsUpdate = true;
  }
}

/**
 * The source files carry each patch of skin as two primitives: its outer face (the skin material, with the body's
 * photograph) and its inner wall (the "Skin-in" material, pale, untextured). That marking is wrong for whole chunks of
 * some patches (classifySkinWalls, step 2), and there a stretch of the outer face was drawn in the inner wall's pale
 * colour: the two pale blades in the cleft behind the scrotum seen from below (specialist panels rounds 3 and 4, M3-C and
 * M4-B; found by casting rays through those pixels: the first surface hit was the urogenital region's "Skin-in"
 * primitive, its points classed as outer and facing the camera). Here, once, after the walls are classed: the triangles of
 * an inner-wall primitive with at least INNER_TO_OUTER_MIN of their points on the outer face are moved into a mesh of their own, drawn with
 * the same patch's skin material, each point taking the photograph's coordinate (uv) of the nearest point of that
 * patch's outer face.
 */
/** a triangle of the inner-wall primitive with at least this many of its points on the outer face is drawn as outer skin (1: the rim triangles too, which in the cleft stood in front of the outer face, as the ray test above found; with 3, only the long blades went, with 2 short stubs stayed) */
const INNER_TO_OUTER_MIN = 1;
function outerOnInnerWall(meshes: OrganMesh[], group: THREE.Group) {
  const skinId = classId('skin');
  const added: OrganMesh[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const m of meshes) {
    if ((m.material as THREE.Material).userData?.tissue !== 'skin_in' || !m.geometry.index) continue;
    const twin = meshes.find((x) => x !== m && x.userData.zid === m.userData.zid && (x.material as THREE.Material).userData?.tissue === 'skin' && x.geometry.attributes.uv);
    if (!twin) continue;
    const g = m.geometry, idx = g.index!, org = g.attributes.organ as THREE.BufferAttribute;
    const outer = (i: number) => Math.round(org.getX(i) * 255) === skinId;
    const keep: number[] = [], move: number[] = [];
    for (let t = 0; t < idx.count; t += 3) { const i0 = idx.getX(t), i1 = idx.getX(t + 1), i2 = idx.getX(t + 2); (+outer(i0) + +outer(i1) + +outer(i2) >= INNER_TO_OUTER_MIN ? move : keep).push(i0, i1, i2); }
    if (!move.length) continue;
    // the photograph's coordinates: from the nearest point of the patch's own outer face
    const tp = twin.geometry.attributes.position, tuv = twin.geometry.attributes.uv, pos = g.attributes.position;
    const tw: THREE.Vector3[] = []; for (let j = 0; j < tp.count; j++) tw.push(new THREE.Vector3().fromBufferAttribute(tp, j).applyMatrix4(twin.matrixWorld));
    const uv = new Float32Array(pos.count * 2), used = new Set(move);
    for (const i of used) {
      a.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      let best = Infinity, k = 0; for (let j = 0; j < tw.length; j++) { const d = b.copy(tw[j]).sub(a).lengthSq(); if (d < best) { best = d; k = j; } }
      uv[i * 2] = tuv.getX(k); uv[i * 2 + 1] = tuv.getY(k);
    }
    // its own, compact copy of the points it uses (so the passes after this one do not walk the whole inner wall again)
    const list = [...used], remap = new Map(list.map((i, k) => [i, k]));
    const ng = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes) as [string, THREE.BufferAttribute | THREE.InterleavedBufferAttribute][]) {
      // (read through the attribute, not its array: a decoded attribute may be interleaved, and a normalised one is copied as stored)
      const Arr = attr.array.constructor as any, w = attr.itemSize, get = [attr.getX, attr.getY, attr.getZ, attr.getW];
      const na = new THREE.BufferAttribute(new Arr(list.length * w), w, attr.normalized);
      list.forEach((i, k) => { for (let c = 0; c < w; c++) na.setComponent(k, c, get[c].call(attr, i)); });   // (values as read, stored again as the attribute stores them)
      ng.setAttribute(name, na);
    }
    const uvc = new Float32Array(list.length * 2); list.forEach((i, k) => { uvc[k * 2] = uv[i * 2]; uvc[k * 2 + 1] = uv[i * 2 + 1]; });
    ng.setAttribute('uv', new THREE.BufferAttribute(uvc, 2));
    ng.setIndex(move.map((i) => remap.get(i)!));
    const hang = g.userData.hang as Uint32Array | undefined;              // (the refined rim's hanging points, renumbered: only those it keeps)
    if (hang) { const h: number[] = []; for (let k = 0; k < hang.length; k += 3) if (remap.has(hang[k]) && remap.has(hang[k + 1]) && remap.has(hang[k + 2])) h.push(remap.get(hang[k])!, remap.get(hang[k + 1])!, remap.get(hang[k + 2])!); ng.userData.hang = Uint32Array.from(h); }
    g.setIndex(keep);
    (g as any).computeBoundsTree?.({ targetLeafSize: 8 });
    const nm = new THREE.Mesh(ng, twin.material) as unknown as OrganMesh;
    nm.position.copy(m.position); nm.quaternion.copy(m.quaternion); nm.scale.copy(m.scale);
    nm.name = m.name; nm.userData = { ...m.userData };
    nm.customDepthMaterial = m.customDepthMaterial; nm.castShadow = m.castShadow; nm.receiveShadow = m.receiveShadow; nm.frustumCulled = m.frustumCulled;
    (ng as any).computeBoundsTree({ targetLeafSize: 8 });
    (m.parent ?? group).add(nm); nm.updateMatrixWorld(true);
    added.push(nm);
  }
  meshes.push(...added);
  if (added.length) console.info(`skin: outer face drawn from the inner-wall primitive of ${added.length} patches (${added.map((x) => x.userData.zid).join(', ')})`);
}

/**
 * What differs from one region of the skin to the next, for its shader (materials.ts): how oily it is (the T-zone of
 * the face, the middle of the chest and back are rich in sebaceous glands; the limbs are drier), how thin (the ears,
 * fingers and the wings of the nose let light through), and how deep its fine relief is (deeper creases over the
 * knuckles, knees and elbows; finer on the face and lips). The values are chosen (drawn), on that order of things; they
 * are written per vertex into the colour attribute's rgb (unused on skin: it carries fibre directions elsewhere) and
 * blurred over about 3 cm, so that no border between regions shows.
 */
const SKIN_TRAITS_DRAWN: [RegExp, number, number, number][] = [   // [region, oil 0..1, thin 0..1, relief 0..2]
  [/helix|antihelix|lobule-of-auricle|tragus|antitragus|concha|scapha|fossa-antihelica|triangular-fossa|crura-of-antihelix|eminentia|intertragic|notch-of-auricle|auricular-tubercle|apex-of-auricle/, 0.35, 1.0, 0.7],
  [/^nasal-region/, 1.0, 0.35, 0.8],
  [/^frontal-region|philtrum|nasolabial|mental-region|mentolabial/, 0.85, 0.0, 0.8],
  [/oral-region|upper-lip|labial-commissure|angle-of-mouth/, 0.75, 0.15, 0.35],
  [/^orbital-region/, 0.35, 0.25, 0.6],
  [/infra-orbital|zygomatic|buccal|parotideomasseteric|temporal-region|auricular-region|mastoid/, 0.5, 0.0, 0.75],
  [/parietal|occipital/, 0.45, 0.0, 0.8],
  [/presternal|interscapular|vertebral-region|scapular-region|pectoral|mammary|deltopectoral|infraclavicular/, 0.42, 0.0, 1.0],
  [/palmar-surfaces-of-digits-of-hand|dorsal-surfaces-of-digits-of-hand/, 0.15, 0.65, 1.3],
  [/dorsum-of-hand/, 0.12, 0.0, 1.4],
  [/^palm|^sole|plantar|heel|arch-of-foot|hallucial/, 0.2, 0.0, 1.2],
  [/digits-of-foot/, 0.12, 0.35, 1.1],
  [/nail-plate/, 0.6, 0.2, 0.2],
  // the skin of the vulva and round the anus: smooth and fine-grained (the inner face of the labia majora is hairless),
  // and seen at grazing angles between the thighs, where full relief and oil read as white streaks (drawn)
  [/labium-majus|mons-pubis|anus|anal-region|urogenital-region/, 0.1, 0.0, 0.35],
  [/posterior-region-of-elbow|anterior-region-of-knee/, 0.05, 0.0, 1.8],
  [/arm|forearm|elbow|wrist|thigh|leg|knee|ankle|malleol|foot|cubital|bicipital|popliteal|radial-foveola/, 0.12, 0.0, 1.0],
];
const SKIN_TRAIT_DEFAULT_DRAWN: [number, number, number] = [0.3, 0.0, 1.0];   // the rest of the trunk and the neck
const SKIN_TRAIT_BLUR_M_DRAWN = 0.015;                                       // grid cell; the blur reaches about two cells
function skinTraits(meshes: OrganMesh[]) {
  const skins = meshes.filter((m) => (m.material as THREE.Material).userData?.tissue === 'skin');   // (not hair, eyes or the inner wall)
  if (!skins.length) return;
  const C = SKIN_TRAIT_BLUR_M_DRAWN, v = new THREE.Vector3();
  const cells = new Map<string, number[]>();             // cell -> [oil, thin, relief, count]
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const traitOf = (id: string) => { const base = id.replace(/-[lr]$/, ''); for (const [re, o, t, r] of SKIN_TRAITS_DRAWN) if (re.test(base)) return [o, t, r]; return SKIN_TRAIT_DEFAULT_DRAWN; };
  const each = (fn: (m: OrganMesh, i: number, x: number, y: number, z: number) => void) => {
    for (const m of skins) { const pos = m.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); fn(m, i, v.x / C, v.y / C, v.z / C); } }
  };
  const own = new Map<OrganMesh, number[]>();
  for (const m of skins) own.set(m, traitOf(m.userData.zid));
  each((m, _i, x, y, z) => {
    const k = key(Math.floor(x), Math.floor(y), Math.floor(z)), t = own.get(m)!;
    const c = cells.get(k); if (c) { c[0] += t[0]; c[1] += t[1]; c[2] += t[2]; c[3]++; } else cells.set(k, [t[0], t[1], t[2], 1]);
  });
  // blur: each cell's value is the mean over its 3x3x3 neighbourhood; each vertex reads the eight nearest cell centres
  const blurred = new Map<string, number[]>();
  const blurAt = (cx: number, cy: number, cz: number) => {
    const k = key(cx, cy, cz); let b = blurred.get(k);
    if (b) return b;
    b = [0, 0, 0, 0];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const c = cells.get(key(cx + dx, cy + dy, cz + dz)); if (c) { b[0] += c[0]; b[1] += c[1]; b[2] += c[2]; b[3] += c[3]; } }
    blurred.set(k, b);
    return b;
  };
  for (const m of skins) {
    const col = m.geometry.attributes.color as THREE.BufferAttribute;
    if (!col) continue;
    const arr = col.array as Uint8Array;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      const x = v.x / C - 0.5, y = v.y / C - 0.5, z = v.z / C - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
      let o = 0, t = 0, r = 0, w = 0;
      for (let c = 0; c < 8; c++) {
        const cx = x0 + (c & 1), cy = y0 + ((c >> 1) & 1), cz = z0 + ((c >> 2) & 1);
        const b = blurAt(cx, cy, cz); if (!b[3]) continue;
        const wt = (c & 1 ? x - x0 : 1 - (x - x0)) * ((c >> 1) & 1 ? y - y0 : 1 - (y - y0)) * ((c >> 2) & 1 ? z - z0 : 1 - (z - z0));
        o += wt * b[0] / b[3]; t += wt * b[1] / b[3]; r += wt * b[2] / b[3]; w += wt;
      }
      const own0 = own.get(m)!;
      if (w > 1e-6) { o /= w; t /= w; r /= w; } else { o = own0[0]; t = own0[1]; r = own0[2]; }
      arr[i * 4] = Math.round(o * 255); arr[i * 4 + 1] = Math.round(t * 255); arr[i * 4 + 2] = Math.round(Math.min(1, r / 2) * 255);
    }
    col.needsUpdate = true;
  }
}

/**
 * The skin of the external genitalia is darker than the thigh's, and the scrotum's is wrinkled (rugae, from the dartos
 * under it) with a median raphe down its middle that runs on under the penis and back over the perineum (Gray's; Moore).
 * The atlas's skin there takes one tone of the body's photograph, so the shader is told, per vertex (attribute
 * `skinPig`: pigment, rugae, raphe, and the genital and anal region; materials.ts, SKIN_GENITAL_DRAWN), where: within the
 * boxes of the scrotum and of the glans and corpus spongiosum (manifest), fading out over SKIN_GENITAL_FADE_DRAWN, on the
 * male body; and, more faintly, over the labia majora on the female (also pigmented after puberty): there by an
 * ellipsoid round the two labia majora, fading out smoothly across whatever patch of skin it falls on. (It was the
 * labium majus patch itself, at one level: the edge of that patch, cut from the skin's grid, showed as a dark sawtooth
 * along the side of each labium and over the mons; specialist panel round 4, M4-A.) The fourth channel is (one less) the region of
 * the external genitalia, the perineum and the anus of either body, fading out over SKIN_REGION_FADE_DRAWN, where the skin
 * is drawn matt (materials.ts: less sheen, clearcoat and grazing reflection): the pale strips of the cleft behind the
 * scrotum and from the fourchette back to the anus were the environment's reflection at grazing angles on the cleft's
 * walls (an id-free test: they went when the skin's specular reflection was turned off, and stayed without the key or
 * rim light, shadows, clearcoat, sheen or the screen-space occlusion; panel M4-A, M4-B). Amounts and fades are drawn.
 */
const SKIN_GENITAL_FADE_DRAWN = { pigment: 0.014, rugae: 0.006, labia: 0.45 };
/** the labia's pigment: full inside this share of the ellipsoid round the labia majora, none beyond the second (drawn) */
const LABIA_PIG_EDGE_DRAWN: [number, number] = [0.7, 1.15];
/** the matt region: the boxes of these patches of skin, fading out over this distance (metres) outside them (drawn) */
const SKIN_REGION = /^(urogenital-region|anal-region|labium-majus|mons-pubis|prepuce-of-clitoris|scrotum)/;
const SKIN_REGION_FADE_DRAWN = 0.025;
/** Also matt: the inner faces of the thighs below that region, which face each other across the gap between the legs.
 *  Seen from below or in front at a grazing angle they reflected the environment as pale streaks along the folds of the
 *  groin (round 9: they stayed after the perineal skin was rebuilt smooth; occlusion against the other thigh, tried in
 *  skinfolds.ts, cut them by a third at most, since most directions over the hemisphere stay open). Points within
 *  SKIN_THIGH_GAP_DRAWN.side of the midline and down to .depth below the region's lowest point, by how far their normal
 *  faces the midline (from .facing[0], none, to [1], full), fading out over SKIN_REGION_FADE_DRAWN at the zone's edges.
 *  The rest of the thigh keeps its sheen. Drawn. */
const SKIN_THIGH_GAP_DRAWN = { side: 0.07, depth: 0.12, facing: [0.3, 0.6] as [number, number] };
function skinPigment(meshes: OrganMesh[], manifest: Manifest) {
  const skins = meshes.filter((m) => (m.material as THREE.Material).userData?.tissue === 'skin');
  if (!skins.length) return;
  const female = meshes.some((m) => /^labium-majus/.test(m.userData.zid));
  const box = (ids: string[]) => { const b = new THREE.Box3(); for (const id of ids) { const o = manifest.organs[id]; if (o) { const c = organCentre(o), h = organHalf(o); b.expandByPoint(c.clone().sub(h)); b.expandByPoint(c.clone().add(h)); } } return b.isEmpty() ? null : b; };
  const scrotum = female ? null : box(['scrotum']), penis = female ? null : box(['glans-penis', 'corpus-spongiosum-of-penis', 'scrotum']);
  const meshBox = (re: RegExp) => { const b = new THREE.Box3(); for (const m of skins) if (re.test(m.userData.zid)) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld)); } return b.isEmpty() ? null : b; };
  const labiaBox = female ? meshBox(/^labium-majus/) : null, region = meshBox(SKIN_REGION);
  const lc = labiaBox?.getCenter(new THREE.Vector3()), lh = labiaBox?.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const near = region?.clone().expandByScalar(SKIN_REGION_FADE_DRAWN);
  // the gap between the thighs below the region (the body's midline is x = 0)
  const gap = region ? new THREE.Box3(new THREE.Vector3(-SKIN_THIGH_GAP_DRAWN.side, region.min.y - SKIN_THIGH_GAP_DRAWN.depth, region.min.z), new THREE.Vector3(SKIN_THIGH_GAP_DRAWN.side, region.min.y + SKIN_REGION_FADE_DRAWN, region.max.z)) : null;
  const { smoothstep } = THREE.MathUtils;
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), e = new THREE.Vector3();
  for (const m of skins) {
    const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal, out = new Uint8Array(pos.count * 4);
    for (let i = 3; i < out.length; i += 4) out[i] = 255;
    const genital = /^urogenital-region/.test(m.userData.zid);
    m.geometry.computeBoundingBox();
    const wb = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld);
    nm.getNormalMatrix(m.matrixWorld);
    if (near && (wb.intersectsBox(near) || wb.intersectsBox(gap!))) for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      let pig = 0, rug = 0, raphe = 0;
      if (lc && lh) { e.copy(v).sub(lc).divide(lh); pig = SKIN_GENITAL_FADE_DRAWN.labia * (1 - THREE.MathUtils.smoothstep(e.length(), LABIA_PIG_EDGE_DRAWN[0], LABIA_PIG_EDGE_DRAWN[1])); }
      else if (scrotum && penis) {
        const dS = scrotum.distanceToPoint(v), dP = penis.distanceToPoint(v);
        pig = 1 - THREE.MathUtils.smoothstep(dP, 0, SKIN_GENITAL_FADE_DRAWN.pigment);
        rug = 1 - THREE.MathUtils.smoothstep(dS, 0, SKIN_GENITAL_FADE_DRAWN.rugae);
        if (genital && nor) { n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); raphe = Math.max(rug, 1 - THREE.MathUtils.smoothstep(n.z, -0.1, 0.35)) * pig; }   // (the scrotum, and the underside of the penis and the perineum, which face back or down; not the top of the penis)
      }
      let w = 1 - THREE.MathUtils.smoothstep(region!.distanceToPoint(v), 0, SKIN_REGION_FADE_DRAWN);
      if (nor && gap!.containsPoint(v)) {
        n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
        const f = SKIN_REGION_FADE_DRAWN, facing = -n.x * Math.sign(v.x || 1);
        w = Math.max(w, smoothstep(facing, SKIN_THIGH_GAP_DRAWN.facing[0], SKIN_THIGH_GAP_DRAWN.facing[1]) * smoothstep(v.y - gap!.min.y, 0, f)
          * (1 - smoothstep(Math.abs(v.x), SKIN_THIGH_GAP_DRAWN.side - f, SKIN_THIGH_GAP_DRAWN.side)) * smoothstep(v.z - gap!.min.z, 0, f) * smoothstep(gap!.max.z - v.z, 0, f));
      }
      out[i * 4] = Math.round(pig * 255); out[i * 4 + 1] = Math.round(rug * 255); out[i * 4 + 2] = Math.round(raphe * 255); out[i * 4 + 3] = Math.round((1 - w) * 255);   // (stored as 1 - weight: a mesh without the attribute reads 1 there, outside the region)
    }
    m.geometry.setAttribute('skinPig', new THREE.BufferAttribute(out, 4, true));
  }
}

/** A mesh made in the app itself (a part of a microscopic scene), set up like one read from a model file. */
export function customMesh(manifest: Manifest, system: string, organ: OrganEntry, geom: THREE.BufferGeometry, color: [number, number, number], variant: string, open = false): OrganMesh {
  if (!fibreModels) { fibreModels = buildFibreModels(manifest); initClassTables(manifest.tissue_classes); }
  const cls = organ.tissue, params = { ...(manifest.tissue_classes[cls] ?? manifest.tissue_classes['organ']), color };
  if (open) openSheets.add(organ.id);                      // a shell with an open side: cut, never capped
  prepareGeometry(geom, new THREE.Matrix4(), cls, organ);
  const mesh = new THREE.Mesh(geom, tissueMaterial(`${system}.${variant}`, cls, params)) as unknown as OrganMesh;
  mesh.name = organ.id;
  mesh.userData = { zid: organ.id, organ, system, centre: organCentre(organ), half: organHalf(organ) };
  mesh.customDepthMaterial = sectionDepthMaterial;
  mesh.castShadow = true; mesh.receiveShadow = true;
  (geom as any).computeBoundsTree({ targetLeafSize: 8 });
  return mesh;
}

/** `file`: another model file for the same system (the female skin). `partsOnly`: a file shared by all systems (the
 *  female body's own structures): what it holds of this system, and nothing else. */
const shared = new Map<string, Promise<Awaited<ReturnType<typeof loadGlb>>>>();
export async function loadSystem(base: string, manifest: Manifest, name: string, onProgress?: (f: number) => void, file?: string, partsOnly = false): Promise<LoadedSystem> {
  const sys = manifest.systems[name];
  if (!fibreModels) { fibreModels = buildFibreModels(manifest); initClassTables(manifest.tissue_classes); }
  const url = await pickUrl(base, file ?? sys.file);
  await loadSheets(base);
  let pending = partsOnly ? shared.get(url) : undefined;
  if (!pending) { pending = loadGlb(base, url.slice(base.length), manifest, onProgress); if (partsOnly) shared.set(url, pending); }
  const gltf = await pending;
  const group = new THREE.Group();
  group.name = name;
  const meshes: OrganMesh[] = [];
  let tris = 0;
  gltf.scene.updateMatrixWorld(true);
  // the file's own material for each tissue class (its baked texture), for a slot whose class was corrected after the bake
  const classMat = new Map<string, THREE.MeshStandardMaterial>();
  gltf.scene.traverse((o) => { const mt = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if ((o as THREE.Mesh).isMesh && mt?.name) { const c = mt.name.replace(/^tissue_/, '').replace(/\.\d+$/, ''); if (!classMat.has(c)) classMat.set(c, mt); } });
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
    // A slot class the manifest no longer lists for this organ was baked into the model before the class was corrected
    // (pipeline/config.json tissue_overrides: the hypoglossal nerve's bone slot, eight muscles' "organ" slot, the tarsal
    // plates' cartilage). The manifest is the record: the slot takes the organ's class and that class's own texture.
    const stale = !!organ.tissues && matCls in manifest.tissue_classes && !organ.tissues.includes(matCls);
    if (stale) cls = organ.tissue;
    const eyePart = organ.tissue === 'iris' || organ.tissue === 'cornea' || organ.tissue === 'retina';   // set apart from the eye's one source material by the pipeline
    if (eyePart) cls = organ.tissue;
    if (MEMBRANE.test(organ.name)) cls = 'fascia';
    const hair = HAIR.test(organ.name);
    if (hair) cls = 'hair';
    const params = hair ? HAIR_PARAMS : (manifest.tissue_classes[cls] ?? manifest.tissue_classes['organ']);
    if ((cls === 'skin' || cls === 'skin_in') && !FINE_SKIN.test(organ.name)) geom = refineSkin(geom, src.matrixWorld);
    prepareGeometry(geom, src.matrixWorld, cls, organ);
    // no texture tiles for in-house models, nor for hair, unless it is hair drawn on cards (a texture with see-through gaps)
    const cards = !!srcMat?.map && srcMat.alphaTest > 0;
    // (a scanned bone comes without the atlas's bone texture: it is given the same ivory)
    const plain = organ.frame === 'f' && cls === 'bone' ? { ...params, color: [0.40, 0.34, 0.25] as [number, number, number], roughness: 0.66, sss: 0.15 } : params;
    // the eyes that come with the skin: moist, but not the mirror that the eye class (made for the cornea) is
    const eyeShell = zid!.startsWith('eye-surface') ? { ...params, roughness: 0.3, clearcoat: 0.35, coat_rough: 0.15, specular: 0.5 } : null;
    const windowed = zid! in ATLAS_WINDOWS;
    const veil = organ.opacity !== undefined && organ.opacity < 1;   // a membrane drawn see-through round its organ (the pericardium)
    const mat = tissueMaterial(organ.color || windowed || veil ? `${name}.${zid}` : name, cls, veil ? { ...params, ...(organ.color ? { color: organ.color } : {}), opacity: organ.opacity } : organ.color ? { ...params, color: organ.color } : eyeShell ? eyeShell : hair && cards ? { ...params, color: [1, 1, 1] as [number, number, number], sheen: 0.08, specular: 0.12, roughness: 0.8 } : plain, (hair && !cards) || organ.inhouse || eyePart ? undefined : stale ? classMat.get(cls) : srcMat);
    if (windowed) { mat.side = THREE.DoubleSide; mat.defines = { ...mat.defines, ATLAS_WINDOW: '' }; }   // (its own material: see ATLAS_WINDOWS)
    const mesh = new THREE.Mesh(geom, mat) as unknown as OrganMesh;
    // keep the node transform on the object: quantized (normalized int16) positions cannot hold metres if baked into the attribute
    mesh.applyMatrix4(src.matrixWorld);
    mesh.name = zid!;
    mesh.userData = { zid: zid!, organ, system: name, centre: organCentre(organ), half: organHalf(organ), cards };
    mesh.customDepthMaterial = sectionDepthMaterial;
    // eyebrows and eyelashes are fine hairs painted with soft edges: blended, not cut out (a cut-out edge reads as ink)
    if (cards && /eyebrow|eyelash/i.test(organ.name)) { mat.userData.soft = true; mat.alphaTest = 0.03; }
    mesh.castShadow = !cards;                                  // a card would cast the shadow of its whole rectangle
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    (geom as any).computeBoundsTree({ targetLeafSize: 8 });
    tris += (geom.index ? geom.index.count : geom.attributes.position.count) / 3;
    meshes.push(mesh);
    group.add(mesh);
  };
  gltf.scene.traverse(addNode);
  // in-house organs (procedural replacements for meshes excluded for licence reasons) live in one small shared file
  if (!partsOnly && manifest.inhouse && Object.values(manifest.organs).some((o) => o.inhouse && o.system === name)) {
    const extra = await (inhouse ??= loadGlb(base, manifest.inhouse.file, manifest));
    extra.scene.updateMatrixWorld(true);
    extra.scene.traverse(addNode);
  }
  // structures of this system kept in a file of their own (the scanned heart, with the vessels laid on it)
  if (!partsOnly) for (const f of new Set(Object.values(manifest.organs).filter((o) => o.system === name && o.file).map((o) => o.file!))) {
    const at = await pickUrl(base, f);
    let more = shared.get(at);
    if (!more) shared.set(at, more = loadGlb(base, at.slice(base.length), manifest));
    const extra = await more;
    extra.scene.updateMatrixWorld(true);
    extra.scene.traverse(addNode);
  }
  group.updateMatrixWorld(true);
  classifySkinWalls(meshes);
  outerOnInnerWall(meshes, group);
  skinTraits(meshes);
  skinPigment(meshes, manifest);
  skinFolds(meshes);
  return { name, group, meshes, tris: Math.round(tris) };
}
