/**
 * Under the microscope: tissue at the scale of cells, built from simple shapes to published measurements.
 * A scene is a file here: its sizes are named constants at the top, each with where it comes from (the tables are
 * repeated in the README); `facts` says what the scene's proportions come out as and what is simplified. No model,
 * image or micrograph is read. Each scene is a list of named parts; main.ts turns them into meshes like any other
 * structure, so they can be tapped, labelled, taken away, listed and asked in the quiz. A scene is built when it is
 * first opened; `names` lets its parts be found before that (scripts/check-study.mjs checks it against what is built).
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Motion } from '../motionspec.ts';
export * from '../motionspec.ts';

export interface MicroPart {
  id: string; name: string;
  /** what it is and how large, for the line under its name */
  kind: string;
  /** the tissue class it is drawn with, and its colour */
  cls: string; color: [number, number, number];
  geometry: THREE.BufferGeometry;
  description: string;
  /** for the quiz: what it does, said without naming it. Without one it is asked by pointing only */
  clue?: string;
  /** where its label points */
  label: THREE.Vector3;
  /** an opened shell: seen from inside too */
  open?: boolean;
}
export interface MicroScene {
  key: string; title: string; blurb: string; view: [number, number, number];
  /** the names of its parts, as `build` makes them */
  names: string[];
  /** the structures of the body that are made of this: the scene is offered from them */
  of(o: { name: string; system: string; tissue: string; parents: string[] }): boolean;
  /** the part the view opens on (the whole scene is around it) */
  first?: string;
  /** how many times wider than that part the opening view is (default: just the part) */
  wide?: number;
  /** the opened organs (their labels in study.ts) it is offered from */
  organ?: string | string[];
  /** the study views (their keys in study.ts) it belongs to: offered there, and its quiz listed with theirs */
  study?: string[];
  /** what moves in it, if anything does: played by the player in the sheet (see ../motionspec.ts, and "Motion" in the README) */
  motion?: Motion;
  /** `scan`: the meshes of the scene's file of real data (the manifest's `scans`), by name, in the file's own units */
  build(scan?: Map<string, THREE.BufferGeometry>): { parts: MicroPart[]; /** its scale and proportions, and what is simplified: shown with the scene */ facts: string[] };
}

/** a shape made along y, laid along x */
export const along = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.rotateZ(-Math.PI / 2).translate(x, y, z);
export const rod = (r: number, len: number, x: number, y: number, z: number, seg = 8, open = false) => along(new THREE.CylinderGeometry(r, r, len, seg, 1, open), x, y, z);
export const blob = (rx: number, ry: number, rz: number, x: number, y: number, z: number, seg = 16): THREE.BufferGeometry => new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.62))).scale(rx, ry, rz).translate(x, y, z);
export function rng(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
export const merge = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map((g) => g.deleteAttribute('uv')))!;
export const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
/** a tube through points */
export const tube = (pts: THREE.Vector3[], r: number, radial = 8, per = 3): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.max(4, pts.length * per), r, radial, false);
/** the length of a path */
export const run = (pts: THREE.Vector3[]) => pts.reduce((a, q, k) => (k ? a + q.distanceTo(pts[k - 1]) : 0), 0);
/** a straight tube from a to b (open-ended unless `caps`) */
export function stick(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 8, caps = false, r2 = r): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r2, r, a.distanceTo(b), seg, 1, !caps);
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
/** A convoluted stretch: a path of a given length wandering inside a ball, keeping `sep` clear of itself and out of the
 *  balls it is told to avoid, and leaving at `exit`. */
export function coil(rand: () => number, start: THREE.Vector3, dir: THREE.Vector3, centre: THREE.Vector3, radius: number, length: number, exit: THREE.Vector3, sep: number, avoid: [THREE.Vector3, number][] = [], step = 60) {
  const pts = [start.clone()], n = Math.round(length / step), f = V(0, 0, 0), v = V(0, 0, 0);
  let p = start.clone(), d = dir.clone().normalize();
  for (let k = 0; k < n; k++) {
    const t = k / n;
    f.copy(d).add(v.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.85));
    v.copy(p).sub(centre); const over = v.length() / radius;
    if (over > 0.8) f.addScaledVector(v.normalize(), -(over - 0.8) * 5);
    for (const [c, r] of avoid) { v.copy(p).sub(c); const q = v.length(); if (q < r) f.addScaledVector(v.normalize(), ((r - q) / r) * 4); }
    for (let j = 0; j < pts.length - 5; j += 2) { v.copy(p).sub(pts[j]); const q = v.length(); if (q < sep && q > 1e-3) f.addScaledVector(v.normalize(), ((sep - q) / sep) * 1.6); }
    if (t > 0.85) f.addScaledVector(v.copy(exit).sub(p).normalize(), ((t - 0.85) / 0.15) * 4);
    d = f.clone().normalize(); p = p.clone().addScaledVector(d, step); pts.push(p);
  }
  while (p.distanceTo(exit) > step * 1.5) { p = p.clone().addScaledVector(v.copy(exit).sub(p).normalize(), step); pts.push(p); }
  pts.push(exit.clone());
  return pts;
}
/** a closed smooth outline through points, as `n` points */
export const loop = (pts: [number, number][], n = 64) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal').getPoints(n).slice(0, n).map((p) => new THREE.Vector2(p.x, p.y));
/** a flat shape (in x and y) given thickness from z0 to z1 */
export function plate(pts: THREE.Vector2[], z0: number, z1: number, holes: THREE.Vector2[][] = []): THREE.BufferGeometry {
  const s = new THREE.Shape(pts); for (const h of holes) s.holes.push(new THREE.Path(h));
  return mergeVertices(new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0));
}
/** a cell drawn as a small faceted ball (twenty faces): for scenes with thousands of cells. Join them with `weld` */
export const ico = (r: number): THREE.BufferGeometry => { const g = new THREE.IcosahedronGeometry(r, 0); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; };
export const weld = (l: THREE.BufferGeometry[]): THREE.BufferGeometry => { const g = mergeVertices(mergeGeometries(l)!); g.computeVertexNormals(); return g; };
/** the k-th of n directions spread evenly over a ball */
export const fib = (n: number, k: number) => { const y = 1 - (2 * (k + 0.5)) / n, r = Math.sqrt(1 - y * y), a = k * 2.399963; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };
/** a box from corner to corner */
export const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): THREE.BufferGeometry => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
/**
 * A molecule's skeleton: a zigzag chain of atoms, one letter each ('C' carbon, 'N' nitrogen, 'O' oxygen), with single
 * atoms branching off it (index on the chain, element, direction). (x, y) is the middle of the chain, or its first atom
 * with `start`; `rot` turns it about that point. Returns the balls by element, the bonds, and where the atoms are.
 */
export function skeleton(seq: string, x: number, y: number, o: { bond: number; angle: number; r: number; rot?: number; start?: boolean; branch?: [number, string, number, number][] }) {
  const half = (o.angle / 2) * Math.PI / 180, dx = o.bond * Math.sin(half), dy = o.bond * Math.cos(half), n = seq.length, x0 = o.start ? 0 : -((n - 1) * dx) / 2, c = Math.cos(o.rot ?? 0), s = Math.sin(o.rot ?? 0);
  const place = (px: number, py: number) => new THREE.Vector3(x + px * c - py * s, y + px * s + py * c, 0);
  const at: THREE.Vector3[] = [], ends: THREE.Vector3[] = [], by: Record<string, THREE.BufferGeometry[]> = { C: [], N: [], O: [] }, bonds: THREE.BufferGeometry[] = [];
  const ball = (p: THREE.Vector3, e: string) => { const r = o.r * (e === 'C' ? 1 : 1.15); by[e].push(blob(r, r, r, p.x, p.y, p.z, 10)); };
  for (let k = 0; k < n; k++) { const p = place(x0 + k * dx, k % 2 ? dy / 2 : -dy / 2); at.push(p); ball(p, seq[k]); if (k) bonds.push(stick(at[k - 1], p, 0.02, 6)); }
  for (const [i, e, ux, uy] of o.branch ?? []) { const l = Math.hypot(ux, uy), q = place(x0 + i * dx + (ux / l) * o.bond, (i % 2 ? dy / 2 : -dy / 2) + (uy / l) * o.bond); bonds.push(stick(at[i], q, 0.02, 6)); ball(q, e); ends.push(q); }
  return { at, ends, C: by.C, N: by.N, O: by.O, bonds };
}
/** an arrow along a path */
export const arrow = (pts: THREE.Vector3[], r = 0.016, head = 0.14): THREE.BufferGeometry => { const a = pts[pts.length - 2], b = pts[pts.length - 1], d = b.clone().sub(a).normalize(); return mergeGeometries([tube(pts, r, 6, 6), stick(b, b.clone().add(d.multiplyScalar(head)), r * 3.2, 8, true, 0.001)].map((g) => g.deleteAttribute('uv')))!; };

// ---------------------------------------------------------------- pathways of small molecules, from real coordinates
/** A molecule of a pathway scene: its mesh key in the scene's file (made by pipeline/molecules/small.py), where it is set, and its text. */
export interface PathMol {
  key: string; name: string; kind: string; color: [number, number, number];
  /** where it stands: x, y in nanometres, and a turn in the plane (radians); further copies of it in `also` */
  at: [number, number, number?]; also?: [number, number, number?][];
  clue?: string; description: string;
}
/** A process drawn as arrows between the molecules: each arrow a path of points (nanometres). */
export interface PathTrack { id: string; name: string; kind: string; color: [number, number, number]; arrows: [number, number][][]; clue?: string; description: string }
export interface PathSpec {
  /** metres of the scene per nanometre */
  U: number;
  /** prefix of the parts' ids, e.g. 'micro-gn' */
  prefix: string;
  mols: PathMol[]; tracks: PathTrack[];
  /** the atoms that are not carbon, gathered from every molecule into one part for each element */
  elements: Partial<Record<'O' | 'N' | 'P' | 'S' | 'X', { name: string; kind: string; color: [number, number, number]; clue?: string; description: string }>>;
}
/**
 * The parts of a pathway scene. Each molecule's part is its carbon atoms with all its bonds; the atoms of every other
 * element are gathered across the molecules into one part each (so that, say, the nitrogens can be followed). The
 * molecules keep their real size and shape; where they stand, and the arrows, are a diagram.
 */
export function pathway(scan: Map<string, THREE.BufferGeometry>, spec: PathSpec): MicroPart[] {
  const { U } = spec, lift = 1.2, all = spec.mols.flatMap((m) => [m.at, ...(m.also ?? [])]);
  const cx = (Math.min(...all.map((a) => a[0])) + Math.max(...all.map((a) => a[0]))) / 2, cy = (Math.min(...all.map((a) => a[1])) + Math.max(...all.map((a) => a[1]))) / 2;
  const fin = (g: THREE.BufferGeometry) => g.translate(-cx, -cy, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3((x - cx) * U, (y - cy) * U + lift, z * U);
  const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let b = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i; return at(p.getX(b), p.getY(b), p.getZ(b)); };
  const plain = (g: THREE.BufferGeometry) => { const o = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(o.attributes)) if (k !== 'position') o.deleteAttribute(k); return o; };
  const join = (l: THREE.BufferGeometry[]) => { const g = mergeVertices(mergeGeometries(l.map(plain))!); g.computeVertexNormals(); return g; };
  const el: Record<string, THREE.BufferGeometry[]> = {}, parts: MicroPart[] = [];
  for (const m of spec.mols) {
    const carbon: THREE.BufferGeometry[] = [];
    for (const [x, y, rot = 0] of [m.at, ...(m.also ?? [])]) for (const e of ['C', 'O', 'N', 'P', 'S', 'X']) {
      const src = scan.get(`${m.key}__${e}`);
      if (!src) continue;
      const g = src.clone().rotateZ(rot).translate(x, y, 0);
      if (e === 'C') carbon.push(g); else (el[e] ??= []).push(g);
    }
    if (!carbon.length) throw new Error(`no mesh for the molecule ${m.key}`);
    const g = join(carbon), label = front(g);
    parts.push({ id: `${spec.prefix}-${m.key}`, name: m.name, kind: m.kind, cls: 'organ', color: m.color, geometry: fin(g), label, clue: m.clue, description: m.description });
  }
  for (const [e, t] of Object.entries(spec.elements)) {
    if (!el[e]) continue;
    const g = join(el[e]), label = front(g);
    parts.push({ id: `${spec.prefix}-el-${e.toLowerCase()}`, name: t.name, kind: t.kind, cls: 'organ', color: t.color, geometry: fin(g), label, clue: t.clue, description: t.description });
  }
  for (const t of spec.tracks) {
    const g = join(t.arrows.map((a) => arrow(a.map(([x, y]) => new THREE.Vector3(x, y, 0)), 0.014, 0.12))), first = t.arrows[0], mid = first[Math.floor((first.length - 1) / 2)], next = first[Math.min(first.length - 1, Math.floor((first.length - 1) / 2) + 1)];
    parts.push({ id: `${spec.prefix}-${t.id}`, name: t.name, kind: t.kind, cls: 'organ', color: t.color, geometry: fin(g), label: at((mid[0] + next[0]) / 2, (mid[1] + next[1]) / 2, 0.014), clue: t.clue, description: t.description });
  }
  return parts;
}
