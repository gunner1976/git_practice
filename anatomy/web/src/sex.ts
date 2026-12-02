/**
 * Male and female. The atlas is one male body. For the female, the skin is another file (the same regions on a
 * female form) and everything under it is carried by a smooth map of space, built with the skin
 * (pipeline/skin/female.py): a grid of displacements, read here and applied to each mesh's vertices.
 */
import * as THREE from 'three';
import type { OrganMesh } from './loader';
import type { Manifest } from './types';

export type Sex = 'm' | 'f';
/** structures of the male body that the female does not have: not drawn when female is chosen */
/** Is this structure on the body that is not shown? The atlas's own reproductive organs are male; the in-house
 *  female ones say so themselves. */
export function otherSex(o: { name: string; system: string; sex?: 'f' | 'm' }, sex: Sex) {
  if (o.sex) return o.sex !== sex;
  return sex === 'f' && (o.system === 'reproductive' || MALE_ONLY.test(o.name));
}
export const MALE_ONLY = /penis|testi|scrot|sperm|cremaster|prostat|seminal|deferens|epididym|ejaculat|bulbospongios|ischiocavernos|^Urethra$/i;

export class Warp {
  private nx: number; private ny: number; private nz: number;
  constructor(private meta: NonNullable<Manifest['female']>, private data: Int16Array) { [this.nx, this.ny, this.nz] = meta.dims; }

  /** move the point (x, y, z) in place in `out` at offset o */
  move(out: Float32Array, o: number, x: number, y: number, z: number) {
    const { origin, step, unit } = this.meta, d = this.data, nx = this.nx, ny = this.ny, nz = this.nz;
    let gx = (x - origin[0]) / step, gy = (y - origin[1]) / step, gz = (z - origin[2]) / step;
    gx = gx < 0 ? 0 : gx > nx - 1.001 ? nx - 1.001 : gx; gy = gy < 0 ? 0 : gy > ny - 1.001 ? ny - 1.001 : gy; gz = gz < 0 ? 0 : gz > nz - 1.001 ? nz - 1.001 : gz;
    const ix = gx | 0, iy = gy | 0, iz = gz | 0, fx = gx - ix, fy = gy - iy, fz = gz - iz;
    let dx = 0, dy = 0, dz = 0;
    for (let c = 0; c < 8; c++) {
      const ax = c & 1, ay = (c >> 1) & 1, az = c >> 2;
      const w = (ax ? fx : 1 - fx) * (ay ? fy : 1 - fy) * (az ? fz : 1 - fz);
      const k = (((iz + az) * ny + iy + ay) * nx + ix + ax) * 3;
      dx += w * d[k]; dy += w * d[k + 1]; dz += w * d[k + 2];
    }
    out[o] = x + dx * unit; out[o + 1] = y + dy * unit; out[o + 2] = z + dz * unit;
  }
}

/** each mesh's vertices as the atlas has them (male, at rest, in the body frame) */
const male = new WeakMap<OrganMesh, { pos: Float32Array; nor: Float32Array | null }>();

/** Give a mesh the form of one sex. Call only while the body is in its rest pose. */
export function shape(mesh: OrganMesh, warp: Warp | null) {
  if (mesh.userData.organ.frame === 'f') return;           // modelled on the female body: it is where it belongs
  const g = mesh.geometry;
  let rest = male.get(mesh);
  if (!rest) {
    if (!warp) return;                                    // never reshaped: it is as the atlas has it
    mesh.updateMatrix();
    const pos = g.attributes.position, nor = g.attributes.normal as THREE.BufferAttribute | undefined, n = pos.count;
    const p = new Float32Array(n * 3), q = nor ? new Float32Array(n * 3) : null;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrix);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z;
      if (nor && q) { v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); q[i * 3] = v.x; q[i * 3 + 1] = v.y; q[i * 3 + 2] = v.z; }
    }
    male.set(mesh, rest = { pos: p, nor: q });
    // from here on the mesh holds plain positions in the body frame (as the movement rig also leaves them)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    if (q) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(q), 3));
    mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.scale.set(1, 1, 1); mesh.updateMatrix(); mesh.updateMatrixWorld(true);
    g.userData.bvhRebuilt = false;
  }
  const attr = g.attributes.position as THREE.BufferAttribute, out = attr.array as Float32Array, src = rest.pos;
  if (warp) for (let i = 0; i < src.length; i += 3) warp.move(out, i, src[i], src[i + 1], src[i + 2]);
  else out.set(src);
  attr.needsUpdate = true;
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.bvhStale = true;
}

export async function loadWarp(manifest: Manifest, bytes: (file: string) => Promise<ArrayBuffer>): Promise<Warp> {
  const meta = manifest.female!;
  return new Warp(meta, new Int16Array(await bytes(meta.warp)));
}
