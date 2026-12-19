/**
 * The knee and the elbow as they really move, measured on this body's bones: the kneecap gliding in the femoral groove
 * on a patellar ligament of fixed length, the tibia's turn about its own axis that goes with flexion (the screw-home
 * mechanism and its reverse), and the elbow's oblique flexion axis that gives the carrying angle. Plain numbers and
 * arrays (no three.js), so that the movement rig (../motion.ts), a muscle's action (./muscleaction.ts) and walking
 * (./gait.ts) can all use the same rules.
 *
 * Frame: the body's (x to the body's left, y up, z forwards), metres. Knee flexion is a positive turn about +x
 * (the shank swings backwards), as everywhere in the app.
 *
 * Sources.
 *   HAMAI      Hamai S, Dunbar NJ, Moro-oka T, Miura H, Iwamoto Y, Banks SA. Physiological sagittal plane patellar kinematics
 *              during dynamic deep knee flexion. Int Orthop 2013;37:1477-82 (PMC3728417; abstract opened through PubMed:
 *              "The patella flexed relative to the femur and tibia by two thirds times and one third times the knee flexion
 *              angle, respectively"; nine healthy knees, 0-165 degrees, weight-bearing, dynamic radiographs).
 *              The kneecap's turn against the femur is taken from it; where it is, is computed here.
 *   LESZKO     Leszko F, Hovinga KR, Lerner AL, Komistek RD, Mahfouz MR. In vivo normal knee kinematics: is ethnicity or
 *              gender an influencing factor? Clin Orthop Relat Res 2011;469:95-106 (PMC3008894; full text opened): 72
 *              healthy knees, weight-bearing deep knee bend, fluoroscopy. "the tibia internally rotated with increasing
 *              flexion"; "The largest amounts of external rotation [of the femur on the tibia] were observed between full
 *              extension and 30 degrees of flexion"; femoral rotation on the tibia (their Table 3) +0.7 degrees (Caucasian men) and
 *              +0.2 (Caucasian women) at full extension, -23.0 and -29.2 at maximum flexion (146.1 and 151.6 degrees): a net
 *              tibial internal rotation of 23.7 (men) and 29.4 (women) (their 26.5 and 33.6 are the absolute range over the bend); "the knee continues to rotate an additional 10 degrees externally when flexed
 *              above 120 degrees". Per-angle values are only in a figure, not read.
 *   CARRYING   Shrestha SK et al. Comparison of carrying angle of elbow between patients with and without lateral
 *              epicondylitis. JNMA J Nepal Med Assoc 2025;63:52-56 (PMC11930043; abstract opened): normal group (radiographs,
 *              41 people) 12.40 +/- 1.26 degrees. Used only to compare with the angle measured on this body.
 */
export type V3 = [number, number, number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** p turned about the line through c along unit a by `angle` radians (right-hand rule) */
export function turnAbout(p: V3, c: V3, a: V3, angle: number): V3 {
  const v = sub(p, c), co = Math.cos(angle), si = Math.sin(angle), d = dot(a, v), x = cross(a, v);
  return [c[0] + v[0] * co + x[0] * si + a[0] * d * (1 - co), c[1] + v[1] * co + x[1] * si + a[1] * d * (1 - co), c[2] + v[2] * co + x[2] * si + a[2] * d * (1 - co)];
}
function each(P: ArrayLike<number>, f: (x: number, y: number, z: number) => void) { for (let i = 0; i + 2 < P.length; i += 3) f(P[i], P[i + 1], P[i + 2]); }

// ---------------------------------------------------------------- the kneecap
/** The kneecap's turn against the femur, as a share of the knee's flexion (HAMAI: two thirds) */
export const PATELLA_FEMUR_SHARE_HAMAI = 2 / 3;
/** The groove is read from the femur's points within this many metres either side of the knee centre, side to side, and from 20 degrees above the front of the knee centre to this far round below it. Drawn */
const GROOVE_HALF_DRAWN = 0.018, GROOVE_FROM_DRAWN = -35, GROOVE_TO_DRAWN = 100, GROOVE_BIN_DRAWN = 5;
/** The tibial tuberosity: the most forward point of the tibia between these depths below its top, metres. Drawn */
const TUBEROSITY_DRAWN = { from: 0.025, to: 0.075 };

export interface PatellaPath {
  /** centre of the circle fitted to the femur's groove and the front of its condyles (sagittal), and its radius; the kneecap's middle stays at its rest distance from it */
  centre: V3; grooveRadius: number;
  /** the knee's flexion centre, about +x */
  knee: V3;
  /** the kneecap's middle at rest */
  middle: V3;
  /** the ends of the patellar ligament at rest (on the kneecap, on the tibial tuberosity), and its length, metres */
  apex: V3; tuberosity: V3; ligament: number;
  /** the femur's surface the kneecap rides on, seen from the side: its distance from `centre` (metres) in each direction, every PROFILE_STEP_DRAWN degrees from PROFILE_FROM_DRAWN (0 forwards, positive downwards) */
  profile: number[];
  /** measured on the bones (true), or the fallback: the kneecap turned about the knee centre by HAMAI's share (false) */
  measured: boolean;
}
/** The femur's surface is read round `centre` every this many degrees, from this angle to that one (0 forwards, positive downwards: round the front, under the end and up the back of the condyles). Drawn */
const PROFILE_STEP_DRAWN = 2.5, PROFILE_FROM_DRAWN = -60, PROFILE_TO_DRAWN = 160;

/** a circle through 2-D points by least squares (x^2 + y^2 = 2ax + 2by + c) */
function circle2(pts: [number, number][]): { a: number; b: number; r: number } | null {
  if (pts.length < 5) return null;
  const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  for (const [x, y] of pts) { const row = [2 * x, 2 * y, 1], rhs = x * x + y * y; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += row[i] * row[j]; A[i][3] += row[i] * rhs; } }
  for (let c = 0; c < 3; c++) {
    let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-14) return null;
    for (let r = 0; r < 3; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 4; k++) A[r][k] -= f * A[c][k]; }
  }
  const a = A[0][3] / A[0][0], b = A[1][3] / A[1][1], cc = A[2][3] / A[2][2], r2 = cc + a * a + b * b;
  return r2 > 0 ? { a, b, r: Math.sqrt(r2) } : null;
}

/**
 * Measure the kneecap's path on this body. Seen from the side, the femur's groove and the front of its condyles are
 * close to a circle; the kneecap's back rests on it and glides round it (its middle kept at its rest distance from the
 * circle's centre). Its lower pole is tied to the tibial tuberosity by the patellar ligament, which hardly stretches.
 * `ligament`: the ligament's recorded footprints on the kneecap and the tibia (the atlas's), where known; otherwise the
 * kneecap's lowest point and the tibia's most forward point a little below its top.
 */
export function measurePatella(femur: ArrayLike<number>, tibia: ArrayLike<number>, patella: ArrayLike<number>, knee: V3, ligament?: { origin: V3; insertion: V3 } | null): PatellaPath {
  let pc: V3 = [0, 0, 0], n = 0, apex: V3 = [0, Infinity, 0];
  each(patella, (x, y, z) => { pc = [pc[0] + x, pc[1] + y, pc[2] + z]; n++; if (y < apex[1]) apex = [x, y, z]; });
  pc = [pc[0] / (n || 1), pc[1] / (n || 1), pc[2] / (n || 1)];
  let top = -Infinity; each(tibia, (_x, y) => { top = Math.max(top, y); });
  let tub: V3 = [0, 0, -Infinity];
  each(tibia, (x, y, z) => { if (y < top - TUBEROSITY_DRAWN.from && y > top - TUBEROSITY_DRAWN.to && z > tub[2]) tub = [x, y, z]; });
  if (ligament) { apex = ligament.origin; tub = ligament.insertion; }
  const fallback = (): PatellaPath => ({ centre: knee, grooveRadius: 0, knee, middle: pc, apex, tuberosity: tub, ligament: len(sub(apex, tub)), profile: [], measured: false });
  if (n < 9 || !isFinite(tub[2])) return fallback();
  // the groove's profile: in bins of angle round the knee centre (0 forwards, positive downwards), the farthest femur point within the strip
  const bins = new Map<number, [number, number, number]>();
  each(femur, (x, y, z) => {
    if (Math.abs(x - pc[0]) > GROOVE_HALF_DRAWN) return;
    const dy = y - knee[1], dz = z - knee[2], ang = Math.atan2(-dy, dz) * 180 / Math.PI;
    if (ang < GROOVE_FROM_DRAWN || ang > GROOVE_TO_DRAWN || dz < -0.01) return;
    const k = Math.floor(ang / GROOVE_BIN_DRAWN), r = Math.hypot(dy, dz), b = bins.get(k);
    if (!b || r > b[0]) bins.set(k, [r, y, z]);
  });
  const fit = circle2([...bins.values()].map((b) => [b[2], b[1]]));
  if (!fit || fit.r < 0.01 || fit.r > 0.08) return fallback();
  // the surface round that centre, in the kneecap's strip: the farthest femur point in each direction (gaps filled, then smoothed)
  const centre: V3 = [pc[0], fit.b, fit.a], nb = Math.round((PROFILE_TO_DRAWN - PROFILE_FROM_DRAWN) / PROFILE_STEP_DRAWN) + 1, raw: number[] = new Array(nb).fill(NaN);
  each(femur, (x, y, z) => {
    if (Math.abs(x - pc[0]) > GROOVE_HALF_DRAWN) return;
    const dy = y - centre[1], dz = z - centre[2], k = Math.round((Math.atan2(-dy, dz) * 180 / Math.PI - PROFILE_FROM_DRAWN) / PROFILE_STEP_DRAWN), r = Math.hypot(dy, dz);
    if (k >= 0 && k < nb && r < 0.08 && !(r <= raw[k])) raw[k] = r;
  });
  const known = raw.map((r, i) => [i, r]).filter(([, r]) => !isNaN(r));
  if (known.length < nb / 3) return fallback();
  const filled = raw.map((r, i) => { if (!isNaN(r)) return r; const a = [...known].reverse().find(([j]) => j < i), b = known.find(([j]) => j > i); return a && b ? a[1] + (b[1] - a[1]) * (i - a[0]) / (b[0] - a[0]) : (a ?? b)![1]; });
  const profile = filled.map((_, i) => { let sm = 0, n2 = 0; for (let j = i - 2; j <= i + 2; j++) if (j >= 0 && j < nb) { sm += filled[j]; n2++; } return sm / n2; });
  return { centre, grooveRadius: fit.r, knee, middle: pc, apex, tuberosity: tub, ligament: len(sub(apex, tub)), profile, measured: true };
}

const XA: V3 = [1, 0, 0];
/** the femur's surface distance from the profile's centre in the direction `deg` (0 forwards, positive downwards) */
function surface(path: PatellaPath, deg: number) {
  const f = Math.min(path.profile.length - 1, Math.max(0, (deg - PROFILE_FROM_DRAWN) / PROFILE_STEP_DRAWN)), i = Math.min(path.profile.length - 2, Math.floor(f));
  return path.profile[i] + (path.profile[i + 1] - path.profile[i]) * (f - i);
}
/**
 * Where the kneecap is when the knee is flexed by `flex` radians, against the femur. It tilts by HAMAI's two thirds of the
 * flexion (`turn`, radians about +x through its middle), and it stays on the femur: its back faces the femur's surface
 * squarely, so its middle lies in the direction it now faces from the profile's centre, as far beyond the surface there
 * as it lies at rest (`shift`: how far its middle moves; `glide`: the angle round the centre). The patellar ligament
 * is then not exactly at its rest length (`stretch`, metres): a fixed hinge has no femoral rollback, which in life lets
 * the tibia follow.
 */
export function patellaPose(path: PatellaPath, flex: number): { turn: number; glide: number; shift: V3; stretch: number } {
  const turn = flex * PATELLA_FEMUR_SHARE_HAMAI, tub = turnAbout(path.tuberosity, path.knee, XA, flex), m = path.middle;
  if (!path.measured) {
    const c = turnAbout(m, path.knee, XA, turn);
    return { turn, glide: turn, shift: sub(c, m), stretch: len(sub(turnAbout(path.apex, path.knee, XA, turn), tub)) - path.ligament };
  }
  const dy = m[1] - path.centre[1], dz = m[2] - path.centre[2], a0 = Math.atan2(-dy, dz) * 180 / Math.PI, a = a0 + turn * 180 / Math.PI;
  const lift = Math.hypot(dy, dz) - surface(path, a0), r = surface(path, a) + lift, rad = a * Math.PI / 180;
  const to: V3 = [m[0], path.centre[1] - r * Math.sin(rad), path.centre[2] + r * Math.cos(rad)], shift = sub(to, m);
  const pole = turnAbout(path.apex, m, XA, turn);
  return { turn, glide: turn, shift, stretch: len(sub([pole[0] + shift[0], pole[1] + shift[1], pole[2] + shift[2]], tub)) - path.ligament };
}
/** The kneecap's pose over a curve of knee flexion (radians): its turn (radians) and the move of its middle, for a `limbs` track's bone (Limb.bones' `turn`, ../motionspec.ts). */
export function patellaCurves(path: PatellaPath, knee: ArrayLike<number>): { turn: number[]; shift: [number[], number[], number[]] } {
  const poses = Array.from(knee, (k) => patellaPose(path, k));
  return { turn: poses.map((p) => p.turn), shift: [poses.map((p) => p.shift[0]), poses.map((p) => p.shift[1]), poses.map((p) => p.shift[2])] };
}
/** How far the kneecap's middle travels along the femur (metres) at a knee flexion (radians): the quadriceps' excursion. */
export function patellaTravel(path: PatellaPath, flex: number): number {
  // along its path: the sum of short steps
  let d = 0, prev = patellaPose(path, 0).shift; const n = 24;
  for (let i = 1; i <= n; i++) { const s2 = patellaPose(path, (flex * i) / n).shift; d += len(sub(s2, prev)); prev = s2; }
  return d;
}

// ---------------------------------------------------------------- the tibia's turn with flexion (screw-home)
/**
 * The tibia's internal rotation against the femur (degrees, from full extension) at a knee flexion (degrees). Anchors:
 * LESZKO's net rotation from full extension to maximum flexion, 23.7 degrees at 146.1 (men) or 29.4 at 151.6 (women), 10
 * degrees of it above 120 degrees (their general statement, used for both); most of the rest between 0 and 30 degrees: 10 degrees at 30 is drawn (LESZKO gives no number
 * there). Read the other way, from flexion to full extension, it is the screw-home mechanism: the tibia turns outwards
 * in the last 30 degrees of extension and the knee locks; popliteus unlocks it.
 */
export const SCREW_HOME_DRAWN = { at30: 10 };
export const TIBIAL_ROTATION_LESZKO = { m: { total: 0.7 + 23.0, above120: 10, max: 146.1 }, f: { total: 0.2 + 29.2, above120: 10, max: 151.6 } };
export function tibialRotation(flexDeg: number, sex: 'm' | 'f' = 'm'): number {
  const L = TIBIAL_ROTATION_LESZKO[sex], at120 = L.total - L.above120, a30 = SCREW_HOME_DRAWN.at30, x = Math.max(0, flexDeg);
  if (x <= 30) { const u = x / 30; return a30 * (2 * u - u * u); }   // steep at first, levelling at 30 (its slope there meets the next stretch's): drawn shape
  if (x <= 120) return a30 + (at120 - a30) * (x - 30) / 90;
  return at120 + L.above120 * Math.min(1, (x - 120) / (L.max - 120));
}

// ---------------------------------------------------------------- the elbow's flexion axis
/** The distal humerus: the trochlea and the capitulum are read from its lowest this many metres, beside the middle by these offsets (inner, outer). Drawn */
const ELBOW_DRAWN = { depth: 0.03, trochlea: [0.002, 0.022], capitulum: [0.002, 0.022], frontOf: -0.004 };
export interface ElbowAxis { centre: V3; axis: V3; trochlea: V3 | null; capitulum: V3 | null; measured: boolean }

/** a sphere's centre fitted to points (x^2+y^2+z^2 = 2ax+2by+2cz+d), or null */
function sphereC(P: number[]): V3 | null {
  const n = P.length / 3;
  if (n < 20) return null;
  const A = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]);
  for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], row = [2 * x, 2 * y, 2 * z, 1], rhs = x * x + y * y + z * z; for (let a = 0; a < 4; a++) { for (let b = 0; b < 4; b++) A[a][b] += row[a] * row[b]; A[a][4] += row[a] * rhs; } }
  for (let c = 0; c < 4; c++) {
    let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-14) return null;
    for (let r = 0; r < 4; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 5; k++) A[r][k] -= f * A[c][k]; }
  }
  return [A[0][4] / A[0][0], A[1][4] / A[1][1], A[2][4] / A[2][2]];
}

/**
 * The elbow's flexion axis on this body: the line through the centres of the trochlea and the capitulum (spheres
 * fitted to the lowest part of the humerus, inside and outside its middle). Because that line is not square to the
 * humerus, the forearm hangs out at the carrying angle when straight and comes up onto the arm when bent. Oriented so
 * that a positive turn is flexion (x part negative, as the app's flexion axis [-1, 0, 0]). Where the fits fail, the
 * axis that folds this forearm onto this arm at full flexion (along forearm minus arm direction) is used instead.
 * `s` is the side's sign of x (+1 left).
 */
export function measureElbowAxis(humerus: ArrayLike<number>, s: number, elbow: V3, shoulder: V3, wrist: V3): ElbowAxis {
  let bottom = Infinity; each(humerus, (_x, y) => { bottom = Math.min(bottom, y); });
  let zc = 0, m = 0; each(humerus, (_x, y, z) => { if (y < bottom + ELBOW_DRAWN.depth) { zc += z; m++; } });
  zc /= m || 1;
  const T: number[] = [], C: number[] = [];
  each(humerus, (x, y, z) => {
    if (y > bottom + ELBOW_DRAWN.depth || z < zc + ELBOW_DRAWN.frontOf) return;
    const out = (x - elbow[0]) * s;                                   // outwards from the middle (towards the capitulum)
    if (-out > ELBOW_DRAWN.trochlea[0] && -out < ELBOW_DRAWN.trochlea[1]) T.push(x, y, z);
    if (out > ELBOW_DRAWN.capitulum[0] && out < ELBOW_DRAWN.capitulum[1]) C.push(x, y, z);
  });
  const t = sphereC(T), c = sphereC(C);
  const orient = (a: V3): V3 => (a[0] > 0 ? [-a[0], -a[1], -a[2]] : a);
  const arm = unit(sub(elbow, shoulder)), fore = unit(sub(wrist, elbow));
  const fold = orient(unit(sub(fore, arm)));
  if (t && c && len(sub(t, c)) > 0.012 && len(sub(t, c)) < 0.06 && Math.abs(unit(sub(c, t))[0]) > 0.8) {
    const axis = orient(unit(sub(c, t)));
    return { centre: [(t[0] + c[0]) / 2, (t[1] + c[1]) / 2, (t[2] + c[2]) / 2], axis, trochlea: t, capitulum: c, measured: true };
  }
  return { centre: elbow, axis: Math.abs(fold[0]) > 0.7 ? fold : [-1, 0, 0], trochlea: t, capitulum: c, measured: false };
}
/** The carrying angle at rest, degrees: between the arm's line and the forearm's, seen from the front (frontal plane). */
export function carryingAngle(shoulder: V3, elbow: V3, wrist: V3): number {
  const a = sub(elbow, shoulder), b = sub(wrist, elbow);
  return Math.abs(Math.atan2(a[0], -a[1]) - Math.atan2(b[0], -b[1])) * 180 / Math.PI;
}
