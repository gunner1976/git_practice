/**
 * The way through the gut, measured on the body as loaded, for the digestion motion (digestion.ts): the lines a bolus
 * and then chyme follow from the lips to the end of the large intestine, the hinge of the jaw, and the pieces the
 * contraction waves run along. Built on paths.ts, like the lines of blood and air; nothing here is typed in for one body.
 *
 * What is a centre line of a scanned tube and what is drawn:
 *  - duodenum, the four parts of the colon, the rectum (both bodies; the male\'s is the atlas mesh it called the sigmoid colon), the bile duct and
 *    the pancreatic duct: centre lines of this body's meshes (paths.ts `tubeLine`); the cystic duct and the common hepatic
 *    duct (modelled by pipeline/gut to published sizes) likewise, so that bile from the gallbladder runs down the cystic
 *    duct to its junction with the common hepatic duct, then down the bile duct to the hepatopancreatic ampulla;
 *  - the oesophagus: the middles of its slices across, every 5 mm from its top to the cardia (it runs down without
 *    doubling back, and `tubeLine` strayed where the mesh has gaps between its rings);
 *  - the stomach: a sac, not a tube, so its line is drawn from the cardia (where the oesophagus meets it) through the middle
 *    of its body, the middle of the bottom of its greater curvature and the middle of its antrum to the pylorus (where the
 *    duodenum leaves it), all measured on its mesh, and smoothed;
 *  - the mouth and pharynx: drawn through landmarks of this body (between the molars over the tongue, the back of the
 *    tongue, the middle of the oropharynx and laryngopharynx, the top of the oesophagus), as the air's line is;
 *  - the jejunum and ileum: the atlas's coils are packed too tightly for a centre line to be found along them, so a
 *    serpentine line is DRAWN inside the two together instead: rows across them from the duodenojejunal flexure (upper
 *    left) down to the ileocaecal junction (lower right), each row at the middle depth of the mass. Its length is
 *    reported; it is far shorter than the 3 m of a living small intestine;
 *  - the colon line starts at the bottom of the caecum (pipeline/gut cuts it from the atlas's ascending colon; without
 *    it, the bottom of the ascending colon).
 */
import type { Vec3 } from '../motionspec.ts';
import type { BodyCtx } from './index.ts';
import { dist, farthest, junction, lengthOf, middle, nearest, pointsOf, resample, route, STEP_DRAWN, thin, tubeLine } from './paths.ts';

/** How far apart the rows of the drawn small intestine are, and how far they keep from the edge of the mass: metres. Drawn: about the width of a loop of small intestine (2.5 cm across) */
const ROW_DRAWN = 0.018, EDGE_DRAWN = 0.012;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** the middle of the share of points for which `score` is least */
function extreme(P: Float32Array, score: (p: Vec3) => number, share = 0.1): Vec3 {
  const n = P.length / 3; if (!n) return [0, 0, 0];
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => score([P[a * 3], P[a * 3 + 1], P[a * 3 + 2]]) - score([P[b * 3], P[b * 3 + 1], P[b * 3 + 2]])).slice(0, Math.max(1, Math.floor(n * share)));
  const c: Vec3 = [0, 0, 0]; for (const i of idx) { c[0] += P[i * 3] / idx.length; c[1] += P[i * 3 + 1] / idx.length; c[2] += P[i * 3 + 2] / idx.length; } return c;
}
function boxOf(P: Float32Array | Vec3[]): [Vec3, Vec3] {
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  const each = (x: number, y: number, z: number) => { lo[0] = Math.min(lo[0], x); lo[1] = Math.min(lo[1], y); lo[2] = Math.min(lo[2], z); hi[0] = Math.max(hi[0], x); hi[1] = Math.max(hi[1], y); hi[2] = Math.max(hi[2], z); };
  if (P instanceof Float32Array) for (let i = 0; i < P.length; i += 3) each(P[i], P[i + 1], P[i + 2]); else for (const p of P) each(p[0], p[1], p[2]);
  return [lo, hi];
}
/** a line's own straight pieces: the chord of each of `n` equal stretches, and a box that holds that stretch of the part
 *  and no other: the part is cut across `split` (0: x, 1: y) where one stretch meets the next, so that no point of the
 *  part is narrowed by two pieces (outside its own stretch a piece would act as at its end) */
export interface Piece { origin: Vec3; axis: Vec3; length: number; box: [Vec3, Vec3]; from: number; to: number }
function pieces(pts: Vec3[], n: number, split: 0 | 1): Piece[] {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i], pts[i - 1]));
  const L = cum[cum.length - 1] || 1, idx: number[] = [];
  for (let k = 0; k <= n; k++) { const i = cum.findIndex((c) => c >= (L * k) / n - 1e-9); idx.push(i < 0 ? pts.length - 1 : i); }
  idx[n] = pts.length - 1;
  const dir = Math.sign(pts[idx[n]][split] - pts[0][split]) || 1, FAR = 1;
  return Array.from({ length: n }, (_, k) => {
    const a = pts[idx[k]], b = pts[idx[k + 1]], ax = sub(b, a);
    // along the split axis: from this stretch's start to its end (the first and last pieces reach on beyond the ends)
    const s0 = k === 0 ? a[split] - dir * FAR : a[split], s1 = k === n - 1 ? b[split] + dir * FAR : b[split];
    const lo: Vec3 = [-5, -5, -5], hi: Vec3 = [5, 5, 5];
    lo[split] = Math.min(s0, s1); hi[split] = Math.max(s0, s1);
    return { origin: a, axis: unit(ax), length: Math.max(0.005, Math.hypot(...ax)), box: [lo, hi] as [Vec3, Vec3], from: k / n, to: (k + 1) / n };
  });
}

export interface Jaw {
  /** the two condyles (left, right), the hinge's middle, its axis (to the body's left), the tip of the chin, the incisal point */
  condyles: [Vec3, Vec3]; pivot: Vec3; axis: Vec3; chin: Vec3; incisal: Vec3;
  /** the distance from the hinge to the chin (metres), and the occlusal plane (a point, its normal upwards) */
  reach: number; angle: number; occlusal: { at: Vec3; up: Vec3 };
  /** the turn of the jaw for the gape asked (radians), and a lattice of the move of the soft tissue that goes with the jaw at that turn, its box and size */
  box: [Vec3, Vec3]; dims: [number, number, number]; weight: Float32Array;
}
export interface GutLine {
  name: string; pts: Vec3[];
  /** length along the line, metres */
  length: number;
  /** a centre line of a scanned mesh, or drawn */
  drawn: boolean;
}
export interface Gut {
  jaw: Jaw | null;
  /** lips to the top of the oesophagus (drawn through landmarks) */
  mouth: GutLine;
  oesophagus: GutLine; stomach: GutLine; duodenum: GutLine; small: GutLine; colon: GutLine;
  /** where the colon's parts begin along its line (shares), by name */
  colonParts: { name: string; at: number }[];
  /** bile from the gallbladder: down the cystic duct, then the bile duct to the ampulla; and from the liver: down the common hepatic duct to the same junction and on */
  bile: GutLine | null; hepatic: GutLine | null; pancreatic: GutLine | null;
  /** straight pieces of the oesophagus (three) and of the stomach (two: body and antrum), for the contraction waves */
  oesoPieces: Piece[]; stomachPieces: Piece[];
  /** the epiglottis's base and the front of the soft palate (where each turns), and the hyoid's middle */
  epiglottis: Vec3 | null; palate: Vec3 | null; hyoid: Vec3 | null;
  /** the measured length of the drawn line through the small intestine and the oesophagus, for the note */
  hasRectum: boolean;
}

/** the jaw: its hinge at the condyles, measured on the mandible, and how far each point of the face's soft tissue goes with it */
function measureJaw(pts: (r: string) => Float32Array, gape: number): Jaw | null {
  const M = pts('Mandible');
  if (M.length < 24) return null;
  const [lo, hi] = boxOf(M), zMid = (lo[2] + hi[2]) / 2, xMid = (lo[0] + hi[0]) / 2;
  // each condyle: the highest points of the back half of the mandible on its side
  const side = (s: number) => { const out: number[] = []; for (let i = 0; i < M.length; i += 3) if ((M[i] - xMid) * s > 0.01 && M[i + 2] < zMid) out.push(M[i], M[i + 1], M[i + 2]); return Float32Array.from(out); };
  const L = side(1), R = side(-1);
  if (L.length < 9 || R.length < 9) return null;
  const cl = extreme(L, (p) => -p[1], 0.03), cr = extreme(R, (p) => -p[1], 0.03);
  const pivot = mul(add(cl, cr), 0.5), axis = unit(sub(cl, cr));
  // the chin: the lowest, most forward points; the incisal point: the top of the lower incisors (or the mandible's front top)
  const chin = extreme(M, (p) => p[1] - p[2], 0.02);
  const LI = pts('Lower medial incisor'), UI = pts('Upper medial incisor');
  const incisal = LI.length >= 9 ? extreme(LI, (p) => -p[1], 0.1) : extreme(M, (p) => -p[2] - p[1], 0.02);
  const upperTip = UI.length >= 9 ? extreme(UI, (p) => p[1], 0.1) : incisal;
  const contact = mul(add(incisal, upperTip), 0.5);
  // the occlusal plane: through the incisors' contact and the molars' (where they are loaded), level across
  const LM = pts('Lower first molar tooth'), UM = pts('Upper first molar tooth');
  const molar = LM.length >= 9 && UM.length >= 9 ? mul(add(extreme(LM, (p) => -p[1], 0.2), extreme(UM, (p) => p[1], 0.2)), 0.5) : add(contact, [0, 0.004, -0.03]);
  const fwd = unit(sub([0, contact[1], contact[2]], [0, molar[1], molar[2]])), up = unit([0, fwd[2], -fwd[1]]);
  const upward: Vec3 = up[1] < 0 ? mul(up, -1) : up;
  const reach = dist(pivot, chin);
  // the turn that lowers the chin by `gape`: a turn θ about the hinge moves the chin down by θ times its distance in front of the hinge
  const angle = gape / Math.max(0.03, chin[2] - pivot[2]);
  // the lattice: what lies below the occlusal plane, in front of the back of the ramus and above the neck, goes with the jaw
  const pad = 0.025, box: [Vec3, Vec3] = [[lo[0] - pad, lo[1] - pad, lo[2] - 0.01], [hi[0] + pad, hi[1] + 0.005, hi[2] + pad]];
  const dims: [number, number, number] = [18, 20, 20], n = dims[0] * dims[1] * dims[2], weight = new Float32Array(n * 3);
  const ss = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let k = 0; k < dims[2]; k++) for (let j = 0; j < dims[1]; j++) for (let i = 0; i < dims[0]; i++) {
    const p: Vec3 = [box[0][0] + ((box[1][0] - box[0][0]) * i) / (dims[0] - 1), box[0][1] + ((box[1][1] - box[0][1]) * j) / (dims[1] - 1), box[0][2] + ((box[1][2] - box[0][2]) * k) / (dims[2] - 1)];
    const below = -((p[0] - contact[0]) * upward[0] + (p[1] - contact[1]) * upward[1] + (p[2] - contact[2]) * upward[2]);
    // below the occlusal plane (easing over 7 mm), in front of the back of the ramus, not far below the mandible's lower border
    let w = ss(-0.003, 0.004, below) * ss(pivot[2] + 0.004, pivot[2] + 0.02, p[2]) * ss(lo[1] - 0.022, lo[1] - 0.004, p[1]);
    // nothing at the faces of the box
    const edge = Math.min(i, j, k, dims[0] - 1 - i, dims[1] - 1 - j, dims[2] - 1 - k); if (edge === 0) w = 0; else if (edge === 1) w *= 0.5;
    // the move of this point if it were turned with the jaw (about the hinge, by `angle`, about the body's left axis)
    const d = sub(p, pivot), y = d[1] * c - d[2] * s, z = d[1] * s + d[2] * c;
    const o = (i + dims[0] * (j + dims[1] * k)) * 3;
    weight[o] = 0; weight[o + 1] = (y - d[1]) * w; weight[o + 2] = (z - d[2]) * w;
  }
  return { condyles: [cl, cr], pivot, axis, chin, incisal: contact, reach, angle, occlusal: { at: contact, up: upward }, box, dims, weight };
}

/** a serpentine line drawn inside a solid mass (the atlas's jejunum and ileum), from `start` to `end`, in rows across it */
function serpentine(P: Float32Array, start: Vec3, end: Vec3): Vec3[] {
  const [lo, hi] = boxOf(P);
  const rows = Math.max(2, Math.floor((hi[1] - lo[1] - 2 * EDGE_DRAWN) / ROW_DRAWN) + 1);
  // the mass at each height: its extent across (x) and its middle depth (z), from the points in a band about that height
  const band = (y: number) => {
    const xs: number[] = [], zs: number[] = [];
    for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - y) < ROW_DRAWN * 0.6) { xs.push(P[i]); zs.push(P[i + 2]); }
    if (xs.length < 4) return { x0: lo[0] + EDGE_DRAWN, x1: hi[0] - EDGE_DRAWN, z: (lo[2] + hi[2]) / 2 };
    xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
    const x0 = xs[Math.floor(xs.length * 0.03)] + EDGE_DRAWN, x1 = xs[Math.floor(xs.length * 0.97)] - EDGE_DRAWN;
    return x1 > x0 ? { x0, x1, z: (zs[0] + zs[zs.length - 1]) / 2 } : { x0: (x0 + x1) / 2 - 0.005, x1: (x0 + x1) / 2 + 0.005, z: (zs[0] + zs[zs.length - 1]) / 2 };
  };
  // rows from the top down; the first begins on the side of `start`, and the count is made so that the last ends on the side of `end`
  const startLeft = start[0] > (lo[0] + hi[0]) / 2, endLeft = end[0] > (lo[0] + hi[0]) / 2;
  let n = rows; if ((n % 2 === 1) === (startLeft === endLeft)) n = n > 2 ? n - 1 : n + 1;
  const out: Vec3[] = [start];
  for (let r = 0; r < n; r++) {
    const y = hi[1] - EDGE_DRAWN - ((hi[1] - lo[1] - 2 * EDGE_DRAWN) * r) / Math.max(1, n - 1), b = band(y);
    const leftFirst = (r % 2 === 0) === startLeft;
    const a: Vec3 = [leftFirst ? b.x1 : b.x0, y, b.z], z: Vec3 = [leftFirst ? b.x0 : b.x1, y, b.z];
    out.push(a, z);
  }
  out.push(end);
  // round the corners a little, then even steps
  let line = resample(out, STEP_DRAWN);
  for (let pass = 0; pass < 3; pass++) line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : mul(add(add(line[i - 1], mul(p, 2)), line[i + 1]), 0.25)));
  return line;
}

/** the middle of each slice across a mass that runs downwards, from height `top` to height `bottom`, every 5 mm */
function slices(P: Float32Array, top: number, bottom: number): Vec3[] {
  const out: Vec3[] = [], step = 0.005;
  for (let y = top; y > bottom; y -= step) {
    let sx = 0, sz = 0, k = 0;
    for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - y) < step * 0.6) { sx += P[i]; sz += P[i + 2]; k++; }
    if (k >= 3) out.push([sx / k, y, sz / k]);
  }
  return out;
}

const lineOf = (name: string, pts: Vec3[], drawn: boolean): GutLine => ({ name, pts, length: lengthOf(pts), drawn });

/** Everything the digestion motion follows, measured on the body as loaded. Null if the gut is not there. `gape`: how far the chin goes down when the jaw opens (metres), which the turn and the lattice are worked out for */
export function measureGut(ctx: BodyCtx, gape: number): Gut | null {
  const pts = pointsOf(ctx, 3000), has = (r: string) => pts(r).length >= 9;
  if (!has('Oesophagus') || !has('Stomach') || !has('Duodenum')) return null;
  const O = pts('Oesophagus'), S = pts('Stomach'), D = pts('Duodenum');
  // ---- oesophagus: from its top to where it meets the stomach (the cardia)
  const oTop = extreme(O, (p) => -p[1], 0.03), cardia = junction(O, S);
  // (it runs down without doubling back: the middle of each slice across it, top to bottom, is its centre line)
  const oeso = [oTop, ...slices(O, oTop[1] - 0.004, cardia[1] + 0.006), cardia];
  // ---- the stomach, cardia to pylorus, and the duodenum, pylorus to its far end (the duodenojejunal flexure)
  const pylorus = junction(S, D);
  // (a sac, not a tube: the line is drawn through the middles of its parts: the body, the bottom of the greater curvature, the antrum)
  const [slo, shi] = boxOf(S), sx = (slo[0] + shi[0]) / 2;
  const bodyPts: number[] = [], antrumPts: number[] = [];
  for (let i = 0; i < S.length; i += 3) { if (S[i] > sx && S[i + 1] < cardia[1]) bodyPts.push(S[i], S[i + 1], S[i + 2]); if (dist([S[i], S[i + 1], S[i + 2]], pylorus) < 0.035) antrumPts.push(S[i], S[i + 1], S[i + 2]); }
  const body = bodyPts.length >= 9 ? middle(Float32Array.from(bodyPts)) : middle(S), antrum = antrumPts.length >= 9 ? middle(Float32Array.from(antrumPts)) : mul(add(body, pylorus), 0.5);
  const bottom = mul(add(extreme(S, (p) => p[1], 0.15), body), 0.5);
  let stomach = resample([cardia, body, bottom, antrum, pylorus], STEP_DRAWN);
  for (let pass = 0; pass < 14; pass++) stomach = stomach.map((p, i) => (i === 0 || i === stomach.length - 1 ? p : mul(add(add(stomach[i - 1], mul(p, 2)), stomach[i + 1]), 0.25)));
  const J = pts('Jejunum');
  const flexure = J.length >= 9 ? junction(D, J) : farthest(D, pylorus);
  const dl = tubeLine(D, pylorus, flexure);
  const duod = [pylorus, ...(dl ? dl.pts : []), flexure];
  // ---- the colon: ascending (from its bottom), transverse, descending, sigmoid, and the rectum where there is one
  const colonSteps = ['Caecum', 'Ascending colon', 'Transverse colon', 'Descending colon', 'Sigmoid colon'].filter(has);
  const hasRectum = has('Rectum'); if (hasRectum) colonSteps.push('Rectum');
  const A = has('Caecum') ? pts('Caecum') : has('Ascending colon') ? pts('Ascending colon') : J;
  const ileocaecal = extreme(A.length >= 9 ? A : D, (p) => p[1], 0.06);            // the bottom of the caecum (or of the ascending colon)
  let colon: Vec3[] = [ileocaecal], parts: { name: string; at: number }[] = [];
  if (colonSteps.length) {
    const few = pointsOf(ctx, 1200), r = route(few, [{ at: ileocaecal }, ...colonSteps.map((tube) => ({ tube }))]);         // (fewer points: the colon is wide, and its line is found in cubes)
    if (r) {
      colon = r.pts;
      const cum = [0]; for (let i = 1; i < colon.length; i++) cum.push(cum[i - 1] + dist(colon[i], colon[i - 1]));
      const L = cum[cum.length - 1] || 1;
      parts = colonSteps.map((name, k) => ({ name, at: cum[Math.max(0, r.step.findIndex((s) => s === k + 1))] / L }));
    }
  }
  if (colon.length < 2) colon = [ileocaecal, add(ileocaecal, [0, 0.1, 0])];
  else for (let pass = 0; pass < 6; pass++) colon = colon.map((p, i) => (i === 0 || i === colon.length - 1 ? p : mul(add(add(colon[i - 1], mul(p, 2)), colon[i + 1]), 0.25)));
  // ---- the small intestine: a drawn serpentine inside the atlas's mass, from the flexure to the ileocaecal junction
  const JI = has('Ileum') ? Float32Array.from([...J, ...pts('Ileum')]) : J;        // (the atlas's one mesh, parted into jejunum and ileum by pipeline/gut)
  const small = JI.length >= 30 ? serpentine(thin(JI, 6000), flexure, ileocaecal) : resample([flexure, ileocaecal], STEP_DRAWN);
  // ---- the mouth and pharynx, drawn through landmarks: between the molars over the tongue, the back of the tongue, the pharynx, the top of the oesophagus
  const T = pts('Tongue');
  const tongueTop = T.length >= 9 ? extreme(T, (p) => -p[1], 0.06) : add(oTop, [0, 0.06, 0.05]);
  const tongueFront = T.length >= 9 ? extreme(T, (p) => -p[2], 0.05) : add(tongueTop, [0, 0, 0.03]);
  const tongueBack = T.length >= 9 ? extreme(T, (p) => p[2] - 0.5 * p[1], 0.05) : add(tongueTop, [0, -0.02, -0.03]);
  const oral: Vec3 = [0, tongueTop[1] + 0.004, (tongueTop[2] + tongueFront[2]) / 2];        // on the tongue, under the palate (drawn)
  const oroM = has('Oropharynx') ? middle(pts('Oropharynx')) : add(tongueBack, [0, 0, -0.012]);
  const laryM = has('Laryngopharynx') ? middle(pts('Laryngopharynx')) : mul(add(oroM, oTop), 0.5);
  const mouth = resample([oral, [0, tongueBack[1] + 0.006, tongueBack[2] - 0.004], [0, oroM[1], oroM[2] - 0.004], [0, laryM[1], laryM[2] - 0.004], oTop], STEP_DRAWN);
  // ---- the ducts: bile from the gallbladder down the bile duct to the duodenum, pancreatic juice along its duct from the tail
  let bile: GutLine | null = null, hepatic: GutLine | null = null, pancreatic: GutLine | null = null;
  if (has('Bile duct') && has('Gallbladder')) {
    const B = pts('Bile duct'), GB = pts('Gallbladder'), gb = middle(GB);
    /** a duct's centre line between two points, or the straight line if none is found */
    const duct = (P: Float32Array, a: Vec3, b: Vec3): Vec3[] => { const l = tubeLine(P, a, b); return l && l.pts.length >= 2 ? [a, ...l.pts, b] : [a, b]; };
    const amp = has('Hepatopancreatic ampulla (of Vater)') ? middle(pts('Hepatopancreatic ampulla (of Vater)')) : null;
    const bottom = amp ? nearest(B, amp) : extreme(B, (p) => p[1], 0.04);
    if (has('Cystic duct')) {
      const C = pts('Cystic duct'), top = junction(C, B), cysStart = nearest(C, gb);
      const cbd = duct(B, nearest(B, top), bottom);
      bile = lineOf('bile', resample([gb, ...duct(C, cysStart, top), ...cbd, ...(amp ? [amp] : [])], STEP_DRAWN / 4), false);
      if (has('Common hepatic duct')) { const H = pts('Common hepatic duct'), hTop = farthest(H, top); hepatic = lineOf('hepatic bile', resample([...duct(H, hTop, nearest(H, top)), ...cbd, ...(amp ? [amp] : [])], STEP_DRAWN / 4), false); }
    } else { const top = extreme(B, (p) => -p[1], 0.04), bl = tubeLine(B, top, bottom); if (bl) bile = lineOf('bile', [gb, ...bl.pts], false); }
  }
  if (has('Pancreatic duct')) { const P = pts('Pancreatic duct'), tail = extreme(P, (p) => -p[0], 0.05), end = nearest(P, junction(P, D)), pl = tubeLine(P, tail, end); if (pl) pancreatic = lineOf('pancreatic', pl.pts, false); }
  // ---- the pieces the waves run along
  const oesoPieces = pieces(resample(oeso, STEP_DRAWN), 3, 1);
  const stomachPieces = pieces(stomach, 2, 0);
  // ---- where the epiglottis and the soft palate turn, and the hyoid
  const epiglottis = has('Epiglottis') ? extreme(pts('Epiglottis'), (p) => p[1], 0.1) : null;
  const palate = has('Soft palate') ? extreme(pts('Soft palate'), (p) => -p[2], 0.1) : null;
  const hyoid = has('Hyoid bone') ? middle(pts('Hyoid bone')) : null;
  return {
    jaw: measureJaw(pts, gape),
    mouth: lineOf('mouth and pharynx', mouth, true),
    oesophagus: lineOf('oesophagus', resample(oeso, STEP_DRAWN), false), stomach: lineOf('stomach', resample(stomach, STEP_DRAWN), false), duodenum: lineOf('duodenum', resample(duod, STEP_DRAWN), false),
    small: lineOf('jejunum and ileum', small, true), colon: lineOf('large intestine', colon, false), colonParts: parts,
    bile, hepatic, pancreatic, oesoPieces, stomachPieces, epiglottis, palate, hyoid, hasRectum,
  };
}
