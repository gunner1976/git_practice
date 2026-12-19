/**
 * The `vector` track at play (motionspec.ts says what it is): arrows and dots that ride with the body, each a place and
 * (an arrow) a vector over the cycle, read at t; drawn through the tissue in front unless the track says otherwise. A
 * few meshes, moved by their own place, turn and scale: no shader slot, and nothing remembered between frames.
 */
import * as THREE from 'three';
import { at as read, type Curve, type Vec3, type VectorTrack } from './motionspec';

/** samples a curve is read at, between which it is interpolated */
const G = 256;
/** an arrow's head: its length and its radius, in shaft radii. Drawn */
const HEAD_LONG_DRAWN = 7, HEAD_WIDE_DRAWN = 2.6;

const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _p = new THREE.Vector3();
const shaftGeo = new THREE.CylinderGeometry(1, 1, 1, 14, 1).translate(0, 0.5, 0);
const headGeo = new THREE.ConeGeometry(1, 1, 18, 1).translate(0, 0.5, 0);
const dotGeo = new THREE.SphereGeometry(1, 20, 14);

interface Item { at: Float32Array; vec: Float32Array | null; shaft: THREE.Mesh | null; head: THREE.Mesh | null; dot: THREE.Mesh | null }

export class VectorRun {
  readonly obj = new THREE.Group();
  readonly name: string;
  readonly colors: Float32Array;
  private items: Item[] = [];
  private radius: number; private least: number;
  private mat: THREE.MeshBasicMaterial;

  constructor(tr: VectorTrack, P: (p: Vec3, out?: THREE.Vector3) => THREE.Vector3, per: number) {
    this.name = tr.name; this.colors = Float32Array.from(tr.color);
    this.radius = tr.radius * per; this.least = (tr.least ?? 0) * per;
    const xray = tr.xray ?? true;
    this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...tr.color), transparent: true, opacity: 0.95, depthTest: !xray, depthWrite: false });
    this.obj.name = `vector: ${tr.name}`; this.obj.renderOrder = 21;
    const curves = (c: [Curve, Curve, Curve], place: boolean) => {
      const out = new Float32Array(G * 3);
      for (let k = 0; k < G; k++) {
        const x = k / (G - 1), v: Vec3 = [read(c[0], x), read(c[1], x), read(c[2], x)];
        (place ? P(v, _p) : _p.set(v[0] * per, v[1] * per, v[2] * per)).toArray(out, k * 3);
      }
      return out;
    };
    for (const it of tr.items) {
      const mesh = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, this.mat); m.renderOrder = 21; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.raycast = () => {}; this.obj.add(m); return m; };
      const vec = it.vec ? curves(it.vec, false) : null;
      this.items.push({ at: curves(it.at, true), vec, shaft: vec ? mesh(shaftGeo) : null, head: vec ? mesh(headGeo) : null, dot: vec ? null : mesh(dotGeo) });
    }
  }

  /** where everything is at t */
  update(t: number, loop: boolean) {
    const x = (loop ? t - Math.floor(t) : Math.min(1, Math.max(0, t))) * (G - 1), i = Math.min(G - 2, Math.floor(x)), e = x - i;
    const get = (a: Float32Array, out: THREE.Vector3) => out.set(a[i * 3] + (a[i * 3 + 3] - a[i * 3]) * e, a[i * 3 + 1] + (a[i * 3 + 4] - a[i * 3 + 1]) * e, a[i * 3 + 2] + (a[i * 3 + 5] - a[i * 3 + 2]) * e);
    const r = this.radius;
    for (const it of this.items) {
      get(it.at, _p);
      if (it.dot) { it.dot.position.copy(_p); it.dot.scale.setScalar(r); continue; }
      get(it.vec!, _v);
      const L = _v.length(), on = L > Math.max(this.least, 1e-6);
      it.shaft!.visible = it.head!.visible = on;
      if (!on) continue;
      _v.divideScalar(L);
      const hl = Math.min(L * 0.5, HEAD_LONG_DRAWN * r), sl = L - hl;
      for (const m of [it.shaft!, it.head!]) m.quaternion.setFromUnitVectors(UP, _v);
      it.shaft!.position.copy(_p); it.shaft!.scale.set(r, sl, r);
      it.head!.position.copy(_p).addScaledVector(_v, sl); it.head!.scale.set(HEAD_WIDE_DRAWN * r, hl, HEAD_WIDE_DRAWN * r);
    }
  }

  dispose() { this.obj.removeFromParent(); this.mat.dispose(); }
}
