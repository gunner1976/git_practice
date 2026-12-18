/**
 * Paths through the whole body: the centre lines of the scanned tubes (vessels, airways; nerves and the gut to come),
 * chained in anatomical order, for things that flow along them (a `stream` track: blood, air, a nerve signal, food).
 * Nothing here is typed in for one body: every line is found in the meshes as they are loaded, so the same route fits
 * the male and the female body, and the check script (which has only the corners of each structure's box) gets a
 * rough but valid line.
 *
 * How a centre line is found (`tubeLine`): the tube's vertices are gathered into cubes and each cube's vertices
 * averaged; neighbouring cubes are joined; the shortest chain of cubes from the end nearest where the flow comes in to
 * the end nearest where it leaves is the rough line (Dijkstra), so a tube may curve and double back (the aortic arch);
 * then each point is moved to the middle of the slice of the tube across the line there, and the slice gives the
 * tube's radius. A tree of tubes in one mesh is followed along one branch: the one that reaches the exit asked for.
 *
 * How a route is chained (`route`): steps in order, each a tube (by reference), a structure's middle (a chamber of
 * the heart, a valve), or a point. Where two tubes meet, the junction is the middle of their closest pair of points,
 * so the line leaves the aorta exactly at the origin of the branch it follows. A tube entered from nowhere in
 * particular (after a `hop`, the drawn link across a capillary bed) is entered at its far end; a tube that leads into a
 * hop is left at its far end.
 *
 * The guide is in the README ("Motion of the body: things that flow along the body").
 */
import type { Vec3 } from '../motionspec.ts';
import type { BodyCtx } from './index.ts';

/** a line through the body: points (metres, the body's frame), the radius of the tube at each (metres; 0 where it is not a tube), and the step each point came from */
export interface Line { pts: Vec3[]; r: number[]; step: number[] }
/** one step of a route */
export type Step =
  | { tube: string; tag?: string }                    // a tube by reference: its centre line between where the route enters and leaves it
  | { middle: string; tag?: string; shift?: Vec3 }    // the middle of a structure (a chamber, a valve), moved by `shift` (metres)
  | { at: Vec3; tag?: string }                        // a point
  | { hop: true; tag?: string; bulge?: Vec3 };        // a drawn link to the next step (a capillary bed): its line is straight, bowed by `bulge` at its middle

/** cube size for the rough line, and how far a slice reaches across the line: metres. Drawn: finer than a large artery is wide, coarser than the spacing of a small vessel's rings */
const CELL_DRAWN = 0.005, SLICE_REACH_DRAWN = 0.03;
/** how far apart the points of a finished line are: metres. Drawn */
export const STEP_DRAWN = 0.004;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a: Vec3, b: Vec3, u: number): Vec3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
export function middle(P: Float32Array): Vec3 { const n = P.length / 3, c: Vec3 = [0, 0, 0]; for (let i = 0; i < n; i++) { c[0] += P[i * 3] / n; c[1] += P[i * 3 + 1] / n; c[2] += P[i * 3 + 2] / n; } return c; }
const pt = (P: Float32Array, i: number): Vec3 => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
/** the point of P nearest to q */
export function nearest(P: Float32Array, q: Vec3): Vec3 { let best = Infinity, k = 0; for (let i = 0; i < P.length / 3; i++) { const d = (P[i * 3] - q[0]) ** 2 + (P[i * 3 + 1] - q[1]) ** 2 + (P[i * 3 + 2] - q[2]) ** 2; if (d < best) { best = d; k = i; } } return pt(P, k); }
/** the point of P farthest from q */
export function farthest(P: Float32Array, q: Vec3): Vec3 { let best = -1, k = 0; for (let i = 0; i < P.length / 3; i++) { const d = (P[i * 3] - q[0]) ** 2 + (P[i * 3 + 1] - q[1]) ** 2 + (P[i * 3 + 2] - q[2]) ** 2; if (d > best) { best = d; k = i; } } return pt(P, k); }
/** at most about n of the points, evenly taken */
export function thin(P: Float32Array, n: number) { const c = P.length / 3; if (c <= n) return P; const step = c / n, out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = Math.floor(i * step) * 3; out[i * 3] = P[k]; out[i * 3 + 1] = P[k + 1]; out[i * 3 + 2] = P[k + 2]; } return out; }
/** where two structures meet: the middle of their closest pair of points */
export function junction(A: Float32Array, B: Float32Array): Vec3 {
  const a = thin(A, 700), b = thin(B, 700); let best = Infinity, ia = 0, ib = 0;
  for (let i = 0; i < a.length / 3; i++) for (let j = 0; j < b.length / 3; j++) { const d = (a[i * 3] - b[j * 3]) ** 2 + (a[i * 3 + 1] - b[j * 3 + 1]) ** 2 + (a[i * 3 + 2] - b[j * 3 + 2]) ** 2; if (d < best) { best = d; ia = i; ib = j; } }
  return lerp(pt(a, ia), pt(b, ib), 0.5);
}

/**
 * The centre line of a tube (its vertices P) from the end nearest `from` to the end nearest `to`; with no `to`, to the
 * point of the tube farthest along it from `from`. Its radius at each point. Null if P has too few points.
 */
export function tubeLine(Pin: Float32Array, from: Vec3, to?: Vec3): { pts: Vec3[]; r: number[] } | null {
  const P = thin(Pin, 3000), n = P.length / 3;
  if (n < 2) return null;
  // the cubes and the middle of each
  const key = (x: number, y: number, z: number) => `${Math.floor(x / CELL_DRAWN)},${Math.floor(y / CELL_DRAWN)},${Math.floor(z / CELL_DRAWN)}`;
  const cells = new Map<string, { s: Vec3; n: number; id: number; c: [number, number, number] }>();
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], k = key(x, y, z);
    let c = cells.get(k);
    if (!c) cells.set(k, c = { s: [0, 0, 0], n: 0, id: cells.size, c: [Math.floor(x / CELL_DRAWN), Math.floor(y / CELL_DRAWN), Math.floor(z / CELL_DRAWN)] });
    c.s[0] += x; c.s[1] += y; c.s[2] += z; c.n++;
  }
  const list = [...cells.values()], m = list.length, C: Vec3[] = list.map((c) => scale(c.s, 1 / c.n));
  // neighbours: the cubes that touch (26 around), and as well each cube's nearest few, so that a tube whose vertices lie
  // in rings far apart (a small vessel of few triangles) is still one chain
  const nb: number[][] = list.map(() => []);
  for (const c of list) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) {
    if (!a && !b && !d) continue;
    const o = cells.get(`${c.c[0] + a},${c.c[1] + b},${c.c[2] + d}`); if (o) nb[c.id].push(o.id);
  }
  if (m <= 3000) for (let i = 0; i < m; i++) {
    const order: [number, number][] = [];
    for (let j = 0; j < m; j++) if (j !== i) order.push([dist(C[i], C[j]), j]);
    order.sort((a, b) => a[0] - b[0]);
    for (let q = 0; q < Math.min(6, order.length); q++) { const j = order[q][1]; if (!nb[i].includes(j)) nb[i].push(j); if (!nb[j].includes(i)) nb[j].push(i); }
  }
  const near = (q: Vec3) => { let best = Infinity, k = 0; for (let i = 0; i < m; i++) { const d = dist(C[i], q); if (d < best) { best = d; k = i; } } return k; };
  const s = near(from);
  // Dijkstra from s (m is a few hundred cubes: a plain search for the least will do)
  const D = new Float64Array(m).fill(Infinity), prev = new Int32Array(m).fill(-1), done = new Uint8Array(m); D[s] = 0;
  for (let it = 0; it < m; it++) {
    let u = -1, best = Infinity; for (let i = 0; i < m; i++) if (!done[i] && D[i] < best) { best = D[i]; u = i; }
    if (u < 0) break; done[u] = 1;
    for (const v of nb[u]) { const w = D[u] + dist(C[u], C[v]); if (w < D[v]) { D[v] = w; prev[v] = u; } }
  }
  let e: number;
  if (to) e = near(to);
  else { e = s; for (let i = 0; i < m; i++) if (Number.isFinite(D[i]) && D[i] > D[e]) e = i; }
  let rough: Vec3[] = [];
  if (Number.isFinite(D[e]) && e !== s) { for (let v = e; v >= 0; v = prev[v]) rough.push(C[v]); rough.reverse(); }
  else rough = [C[s], to ? C[e] : farthest(P, from)];                       // (not joined: a straight line, as in the check script)
  if (rough.length < 2 || dist(rough[0], rough[rough.length - 1]) < 1e-4) rough = [C[s], to ?? farthest(P, from)];
  // even steps along it, then each point to the middle of the tube's slice there (twice), and the radius from that slice
  let line = resample(rough, STEP_DRAWN);
  const r = new Array(line.length).fill(0);
  for (let pass = 0; pass < 2; pass++) {
    const out: Vec3[] = [];
    for (let i = 0; i < line.length; i++) {
      const T = unit(sub(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)])), c = line[i];
      const reach = pass ? Math.max(0.006, Math.min(SLICE_REACH_DRAWN, (r[i] || 0.01) * 2.2)) : SLICE_REACH_DRAWN;
      // the slice: the vertices within a thin slab across the line, widened where the tube's rings lie far apart
      let sx = 0, sy = 0, sz = 0, k = 0, slab = CELL_DRAWN; const ds: number[] = [];
      for (let tries = 0; tries < 4 && k < 4; tries++, slab *= 2) {
        sx = sy = sz = k = 0;
        for (let j = 0; j < n; j++) {
          const d: Vec3 = [P[j * 3] - c[0], P[j * 3 + 1] - c[1], P[j * 3 + 2] - c[2]];
          if (Math.abs(dot(d, T)) > slab || d[0] * d[0] + d[1] * d[1] + d[2] * d[2] > reach * reach) continue;
          sx += P[j * 3]; sy += P[j * 3 + 1]; sz += P[j * 3 + 2]; k++;
        }
      }
      slab /= 2;
      if (k >= 4) {
        const mid: Vec3 = [sx / k, sy / k, sz / k], cm = add(mid, scale(T, -dot(sub(mid, c), T)));   // (moved across the line only)
        for (let j = 0; j < n; j++) { const q: Vec3 = [P[j * 3], P[j * 3 + 1], P[j * 3 + 2]], d = sub(q, c); if (Math.abs(dot(d, T)) > slab || Math.hypot(d[0], d[1], d[2]) > reach) continue; const a = sub(q, cm); ds.push(Math.hypot(...sub(a, scale(T, dot(a, T))))); }
        ds.sort((a, b) => a - b); r[i] = ds[Math.floor(ds.length / 2)]; out.push(cm);
      } else out.push(c);
    }
    line = out;
  }
  // a little smoothing (the ends stay), and the radius filled in where no slice gave one
  for (let pass = 0; pass < 2; pass++) line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : scale(add(add(line[i - 1], scale(p, 2)), line[i + 1]), 0.25)));
  const known = r.filter((x) => x > 0), med = known.length ? known.sort((a, b) => a - b)[Math.floor(known.length / 2)] : 0.004;
  return { pts: line, r: r.map((x) => (x > 0 ? Math.min(x, med * 2.5) : med)) };
}

/** points every `step` metres along a polyline (the ends kept) */
export function resample(pts: Vec3[], step: number): Vec3[] {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i], pts[i - 1]));
  const L = cum[cum.length - 1], n = Math.max(1, Math.round(L / step)), out: Vec3[] = [];
  let k = 0;
  for (let i = 0; i <= n; i++) { const d = (i / n) * L; while (k < pts.length - 2 && cum[k + 1] < d) k++; const span = cum[k + 1] - cum[k]; out.push(lerp(pts[k], pts[k + 1] ?? pts[k], span > 0 ? (d - cum[k]) / span : 0)); }
  return out;
}

/**
 * A route through the body: the steps in order, as one line. Tubes are followed along their centre lines; a middle or
 * a point is passed through; a hop is a drawn straight link. `points` is the body as loaded (cached per reference).
 */
export function route(points: (ref: string) => Float32Array, steps: Step[]): Line | null {
  const P = steps.map((s) => ('tube' in s ? points(s.tube) : 'middle' in s ? points(s.middle) : null));
  for (let i = 0; i < steps.length; i++) if (P[i] && P[i]!.length < 6) return null;              // (something it runs through is not loaded)
  const place = (i: number): Vec3 | null => { const s = steps[i]; return 'at' in s ? s.at : 'middle' in s ? add(middle(P[i]!), s.shift ?? [0, 0, 0]) : null; };
  // where each tube is entered and left
  const enter: (Vec3 | null)[] = steps.map(() => null), leave: (Vec3 | null)[] = steps.map(() => null);
  for (let i = 0; i < steps.length; i++) {
    if (!('tube' in steps[i])) continue;
    const before = i > 0 ? steps[i - 1] : null, after = i < steps.length - 1 ? steps[i + 1] : null;
    if (before && 'tube' in before) enter[i] = junction(P[i - 1]!, P[i]!);
    else if (before && !('hop' in before)) enter[i] = place(i - 1);
    if (after && 'tube' in after) leave[i] = junction(P[i]!, P[i + 1]!);
    else if (after && !('hop' in after)) leave[i] = place(i + 1);
  }
  const pts: Vec3[] = [], r: number[] = [], step: number[] = [];
  const push = (q: Vec3, rad: number, i: number) => { if (pts.length && dist(pts[pts.length - 1], q) < 1e-5) return; pts.push(q); r.push(rad); step.push(i); };
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if ('tube' in s) {
      // entered from a hop or from nothing: at its far end from where it is left (or from the end a straight line would leave by)
      const exit = leave[i], from = enter[i] ?? (exit ? farthest(P[i]!, exit) : pts.length ? nearest(P[i]!, pts[pts.length - 1]) : farthest(P[i]!, middle(P[i]!)));
      const tl = tubeLine(P[i]!, from, exit ?? undefined);
      if (!tl) return null;
      if (enter[i]) push(enter[i]!, tl.r[0], i);
      tl.pts.forEach((q, k) => push(q, tl.r[k], i));
      if (exit) push(exit, tl.r[tl.r.length - 1], i);
    } else if ('hop' in s) {
      const a = pts[pts.length - 1], next = i + 1 < steps.length ? steps[i + 1] : null;
      if (!a || !next) continue;
      // where the next step begins: a tube's far end from where it is left, or its point
      let b: Vec3;
      if ('tube' in next) { const exit = leave[i + 1]; b = exit ? farthest(P[i + 1]!, exit) : nearest(P[i + 1]!, a); enter[i + 1] = b; }
      else b = place(i + 1) ?? a;
      const bow = s.bulge ?? [0, 0, 0], n = Math.max(2, Math.ceil(dist(a, b) / STEP_DRAWN));
      for (let k = 1; k < n; k++) { const u = k / n; push(add(lerp(a, b, u), scale(bow, 4 * u * (1 - u))), 0, i); }
    } else push(place(i)!, 0, i);
  }
  return pts.length >= 2 ? { pts, r, step } : null;
}

/** a cache of the body's points by reference, for one build */
export function pointsOf(ctx: BodyCtx, max = 6000) { const seen = new Map<string, Float32Array>(); return (ref: string) => { let p = seen.get(ref); if (!p) seen.set(ref, p = ctx.points(ref, max)); return p; }; }

/** the length of a line, metres */
export function lengthOf(pts: Vec3[]) { let L = 0; for (let i = 1; i < pts.length; i++) L += dist(pts[i], pts[i - 1]); return L; }

/**
 * How many dots a stretch of stream needs so that the picture repeats seamlessly: n dots evenly spaced in time over a
 * stretch that takes `seconds` (at the mean speed), moving on by k spacings in each cycle of `cycle` seconds. The
 * stretch's time is changed as little as possible (it becomes cycle × n / k): the returned `error` is that change, as a
 * share. `rate`: about how many dots a second pass any point.
 */
export function loopCount(seconds: number, cycle: number, rate: number): { n: number; k: number; error: number } {
  // (dots from a third to three times as many as asked, more where few are asked: the closest fit wins, a little against straying far)
  const want = Math.max(1, rate * seconds), lo = Math.max(1, Math.floor(want / 3)), hi = Math.ceil(want * 3 + 12);
  let best = { n: lo, k: 1, error: Infinity }, cost = Infinity;
  for (let n = lo; n <= hi; n++) { const k = Math.max(1, Math.round((n * cycle) / seconds)), e = Math.abs((cycle * n) / k / seconds - 1), c = e + 0.004 * Math.abs(Math.log(n / want)); if (c < cost - 1e-12) { cost = c; best = { n, k, error: e }; } }
  return best;
}
