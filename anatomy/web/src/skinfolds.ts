/**
 * Occlusion in the deep folds of the skin between the legs: the cleft of the perineum, under the scrotum, between the
 * labia. The skin's ambient occlusion is otherwise flat (its patches were baked one by one, and their rims showed as
 * seams: loader.ts, prepareGeometry), and the rim light casts no shadow, so the walls of a cleft a centimetre wide and a
 * few deep, seen from below at a grazing angle,, were lit as if open to the sky and read as white strips (specialist
 * panel round 3, M3-C).
 *
 * Here, once, at load: for each vertex of the outer skin within the genital and anal regions, rays over the hemisphere
 * about its normal against the outer skin around it; the share that escapes within FOLD_REACH_DRAWN is written into
 * the vertex colour's alpha, the channel the shader already reads as ambient occlusion (materials.ts), and the shader
 * also scales the lights that cast no shadow by it on skin. Computed against all the patches together, so two patches
 * that meet get the same value at their shared points (no seam). Elsewhere the skin keeps its value of 1.
 */
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { OrganMesh } from './loader';

/** how far a fold is looked for (metres) and how many directions are tried per point; drawn (the cleft between the
 *  thighs is 1.5 to 2 cm wide and a few deep: a wall within 4 cm hides that direction; twelve directions, fixed, so the
 *  result is the same on every load) */
const FOLD_REACH_DRAWN = 0.04, FOLD_RAYS_DRAWN = 12;
/** the computed occlusion fades out over this distance (metres) outside the regions, so no edge shows on the thigh */
const FOLD_FADE_DRAWN = 0.02;
/** the regions whose skin is checked, and how far round them (metres) the skin is taken as what can hide them */
const FOLD_REGIONS = /^(urogenital-region|anal-region|labium-majus|vestibule-of-vagina|prepuce-of-clitoris|mons-pubis)/;
const FOLD_PAD_DRAWN = 0.05;

export function skinFolds(meshes: OrganMesh[]) {
  const t0 = performance.now();
  const outer = meshes.filter((m) => (m.material as THREE.Material).userData?.tissue === 'skin');
  const region = new THREE.Box3();
  for (const m of outer) if (FOLD_REGIONS.test(m.userData.zid)) { m.geometry.computeBoundingBox(); region.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld)); }
  if (region.isEmpty()) return;
  const around = region.clone().expandByScalar(FOLD_PAD_DRAWN);
  // the outer skin round the region, as one soup
  const v = new THREE.Vector3(), soup: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tb = new THREE.Box3();
  for (const m of outer) {
    m.geometry.computeBoundingBox();
    if (!m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld).intersectsBox(around)) continue;
    const pos = m.geometry.attributes.position, idx = m.geometry.index, n = idx ? idx.count : pos.count;
    for (let t = 0; t < n; t += 3) {
      a.fromBufferAttribute(pos, idx ? idx.getX(t) : t).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(pos, idx ? idx.getX(t + 1) : t + 1).applyMatrix4(m.matrixWorld);
      c.fromBufferAttribute(pos, idx ? idx.getX(t + 2) : t + 2).applyMatrix4(m.matrixWorld);
      tb.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
      if (tb.intersectsBox(around)) soup.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  }
  if (!soup.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(soup), 3));
  const bvh = new MeshBVH(g);
  // directions: a fixed spiral over the hemisphere about +z, cosine-weighted (as diffuse light arrives)
  const dirs: THREE.Vector3[] = [];
  for (let k = 0; k < FOLD_RAYS_DRAWN; k++) { const u = (k + 0.5) / FOLD_RAYS_DRAWN, r = Math.sqrt(u), ph = k * 2.399963; dirs.push(new THREE.Vector3(r * Math.cos(ph), r * Math.sin(ph), Math.sqrt(1 - u))); }
  const ray = new THREE.Ray(), nrm = new THREE.Vector3(), q = new THREE.Quaternion(), d = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), nm = new THREE.Matrix3();
  const inRegion = region.clone().expandByScalar(FOLD_FADE_DRAWN);
  let done = 0;
  for (const m of outer) {
    const geo = m.geometry, pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color as THREE.BufferAttribute | undefined;
    if (!nor || !col || !(col.array instanceof Uint8Array)) continue;
    if (!geo.boundingBox!.clone().applyMatrix4(m.matrixWorld).intersectsBox(inRegion)) continue;
    nm.getNormalMatrix(m.matrixWorld);
    let changed = false;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      if (!inRegion.containsPoint(v)) continue;
      nrm.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      q.setFromUnitVectors(z, nrm);
      let open = 0;
      for (const dir of dirs) {
        d.copy(dir).applyQuaternion(q);
        ray.origin.copy(v).addScaledVector(nrm, 0.0004); ray.direction.copy(d);
        if (!bvh.raycastFirst(ray, THREE.DoubleSide, 0, FOLD_REACH_DRAWN)) open++;
      }
      const w = 1 - THREE.MathUtils.smoothstep(region.distanceToPoint(v), 0, FOLD_FADE_DRAWN);
      col.array[i * 4 + 3] = Math.round((1 - w + w * open / dirs.length) * 255);
      changed = true; done++;
    }
    if (changed) col.needsUpdate = true;
  }
  g.dispose();
  if (done) console.info(`skin folds: ${done} points in ${(performance.now() - t0).toFixed(0)} ms`);
}
