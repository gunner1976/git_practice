/**
 * Walking, on the whole body: the scanned skeleton turned at the hips, knees, ankles, shoulders and elbows by recorded
 * joint angles, the muscles, skin and everything soft following, the muscles whose activity was recorded lit by their
 * EMG; with the joint angles, the muscle activity and the arm swing as graphs, the gait phases as captions, and live
 * numbers. Three states: a stride at comfortable speed, a stride at fast speed, and one stride phase by phase.
 *
 * What it is. The shapes are the atlas's (and the female body's, carried from it). What moves them is recorded data, the
 * mean of young adults walking overground (./gaitdata.ts, averaged by pipeline/gait/build.py):
 *   FUKUCHI        the sagittal pelvis, hip, knee, ankle and foot angles over the stride, and the gait events (heel strike,
 *                  toe off, of each foot): Fukuchi, Fukuchi and Duarte 2018, PeerJ 6:e4640 (CC BY 4.0;
 *                  https://doi.org/10.7717/peerj.4640), 24 young adults at comfortable and at fast speed;
 *   VAN_CRIEKINGE  the shoulder and elbow angles, and the EMG envelopes of six leg muscles: Van Criekinge et al. 2023,
 *                  Sci Data 10:852 (CC BY 4.0; https://doi.org/10.1038/s41597-023-02767-y; data CC0), young adults at
 *                  their preferred speed.
 * The names and the order of the phases are textbook gait analysis as summarised in
 * Pirker and Katzenschlager 2017, Wien Klin Wochenschr 129:81 (CC BY 4.0; https://doi.org/10.1007/s00508-016-1096-4).
 * Each moment that divides the phases is found in the recorded curves by a rule written below; a rule's threshold that
 * is a choice ends in _DRAWN.
 *
 * How the picture is made (see ../player.ts, the `limbs` track):
 *   joint centres   measured on this body's bones: the hip at the centre of a sphere fitted to the femoral head, the knee
 *                   midway between the femoral epicondyles, the ankle midway between the tips of the malleoli, the
 *                   shoulder at the centre of a sphere fitted to the humeral head, the elbow midway between the humeral
 *                   epicondyles, the wrist midway between the styloid processes;
 *   bones           whole, by their meshes' own places: the femur turned at the hip; tibia, fibula and kneecap at the hip
 *                   and the knee; the foot at all three; the humerus at the shoulder; forearm and hand at the shoulder
 *                   and the elbow;
 *   soft tissue     in the vertex shader, by the movement rig's weights (../motion.ts): what belongs to a leg (below the
 *                   line of the groin, on its own side) or an arm (near the line of its bones), and how far past each
 *                   joint it lies, eased over a few centimetres either side of it;
 *   the body        raised and lowered as a whole so that the lower foot stays on the floor (worked out here from the
 *                   angles and this body's own bones); it does not travel forwards, as on a treadmill.
 */
import { sample, type Curve, type DeformTrack, type Limb, type LimbsTrack, type Motion, type MotionPhase, type Readout, type Track, type TraceTrack, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { FUKUCHI, VAN_CRIEKINGE } from './gaitdata.ts';

// ---------------------------------------------------------------- the phases and how they are found
/** The gait cycle. measured: "The stance phase constitutes approximately 60 % of the gait cycle and is subdivided into initial contact (heel strike), loading response, mid-stance, terminal stance and pre-swing. Both feet are on the ground at the beginning and end of the stance phase. Each of these two double support periods lasts for approximately 10–12 % of the gait cycle. The swing phase takes up about 40 % of the gait cycle and is subdivided into initial swing (toe-off), mid-swing (tibia vertical) and terminal swing"; "each arm swings in the direction opposite to that of its ipsilateral leg" (Pirker and Katzenschlager 2017, Wien Klin Wochenschr 129:81; https://pmc.ncbi.nlm.nih.gov/articles/PMC5318488/). The recorded events below (FUKUCHI) give 62 % and 12 % at comfortable speed, inside or near those */
const TEXTBOOK = { stance: 60, doubleEach: [10, 12], swing: 40 };
/** Initial contact is a moment; it is shown as the first 2 % of the cycle. Drawn */
const CONTACT_DRAWN = 0.02;
/** Foot flat: the first moment after heel strike that the foot is within this many degrees of level; heel off: the first moment after that it is this many degrees below level (toes down, heel up). The foot's angle to the floor is recorded (FUKUCHI); the threshold is drawn */
const FOOT_LEVEL_DRAWN = 2;
/** A recorded muscle is named as active in a phase if its mean envelope over the phase is above this share of the way from its lowest to its highest (each muscle on its own scale). Drawn */
const ACTIVE_DRAWN = 0.5;

// ---------------------------------------------------------------- how the body is moved (the movement rig's numbers, ../motion.ts)
/** The leg begins below an oblique plane through the hip joint (the line of the groin), tilted 0.45 outwards per unit down, and is eased in from 35 mm above it to 45 mm below; the knee carries what lies from 45 mm above its centre (eased) to 45 mm below; the ankle from 20 mm above to 20 mm below; the elbow from 35 mm before to 35 mm past its centre, along the forearm. Drawn, as in the movement rig */
export const GROIN_DRAWN = { out: 0.45, from: -0.035, to: 0.045 }, KNEE_EASE_DRAWN = 0.045, ANKLE_EASE_DRAWN = 0.02, ELBOW_EASE_DRAWN = 0.035;
/** What belongs to an arm: within 62, 51 and 62 mm inwards of the line of its bones at the upper arm, forearm and hand, 100 mm outwards and 75 mm forwards or backwards. Measured on the male atlas's skin for the movement rig ("the arm's inner surface lies within 45 mm of the axis all the way down, the chest wall and the hip no closer than 65 mm; the hand's inner edge reaches 60 mm, the thigh beside it is 90 mm away": ../motion.ts); used here for both bodies */
export const ARM_REACH = { inner: [0.062, 0.051, 0.062] as [number, number, number], outer: 0.10, depth: 0.075 };
/** How much slower than life the two strides are played. Drawn */
const SLOW_DRAWN = 4;
/** How long each phase is shown in the phase-by-phase state, seconds. Drawn */
const PHASE_SHOWN_DRAWN = 2.5;

// ---------------------------------------------------------------- small helpers
const DEG = Math.PI / 180;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
/** a curve of 101 points over the stride, read at a fraction of it (wrapping round) */
function at101(c: number[], u: number) { u -= Math.floor(u); const f = u * (c.length - 1), i = Math.min(c.length - 2, Math.floor(f)); return c[i] + (c[i + 1] - c[i]) * (f - i); }
/** the point of P for which `score` is least */
export function least(P: Float32Array, score: (x: number, y: number, z: number) => number): Vec3 { let best = Infinity, k = 0; for (let i = 0; i < P.length; i += 3) { const s = score(P[i], P[i + 1], P[i + 2]); if (s < best) { best = s; k = i; } } return [P[k], P[k + 1], P[k + 2]]; }
export function bounds(P: Float32Array) { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], P[i + a]); hi[a] = Math.max(hi[a], P[i + a]); } return { lo, hi }; }
/** a sphere fitted to points by least squares (x² + y² + z² = 2ax + 2by + 2cz + d), or null where they do not hold one */
export function sphere(P: Float32Array): { c: Vec3; r: number } | null {
  const n = P.length / 3;
  if (n < 30) return null;
  const A = Array.from({ length: 4 }, () => new Float64Array(5));
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], row = [2 * x, 2 * y, 2 * z, 1], rhs = x * x + y * y + z * z;
    for (let a = 0; a < 4; a++) { for (let b = 0; b < 4; b++) A[a][b] += row[a] * row[b]; A[a][4] += row[a] * rhs; }
  }
  for (let c = 0; c < 4; c++) {                                          // Gauss-Jordan with partial pivoting
    let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-14) return null;
    for (let r = 0; r < 4; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 5; k++) A[r][k] -= f * A[c][k]; }
  }
  const c: Vec3 = [A[0][4] / A[0][0], A[1][4] / A[1][1], A[2][4] / A[2][2]], d = A[3][4] / A[3][3], r2 = d + c[0] ** 2 + c[1] ** 2 + c[2] ** 2;
  return r2 > 0 ? { c, r: Math.sqrt(r2) } : null;
}
/** the points of P that pass a test */
export function only(P: Float32Array, keep: (x: number, y: number, z: number) => boolean) { const out: number[] = []; for (let i = 0; i < P.length; i += 3) if (keep(P[i], P[i + 1], P[i + 2])) out.push(P[i], P[i + 1], P[i + 2]); return Float32Array.from(out); }
/** turn p about the line through c along the unit axis a by the angle (radians) */
function turn(p: Vec3, c: Vec3, a: Vec3, angle: number): Vec3 {
  const v = sub(p, c), co = Math.cos(angle), si = Math.sin(angle), d = a[0] * v[0] + a[1] * v[1] + a[2] * v[2];
  const x: Vec3 = [a[1] * v[2] - a[2] * v[1], a[2] * v[0] - a[0] * v[2], a[0] * v[1] - a[1] * v[0]];
  return [c[0] + v[0] * co + x[0] * si + a[0] * d * (1 - co), c[1] + v[1] * co + x[1] * si + a[1] * d * (1 - co), c[2] + v[2] * co + x[2] * si + a[2] * d * (1 - co)];
}
export const HAND_BONES = ['Scaphoid bone', 'Lunate bone', 'Triquetrum bone', 'Pisiform bone', 'Trapezium bone', 'Trapezoid bone', 'Capitate bone', 'Hamate bone',
  ...['First', 'Second', 'Third', 'Fourth', 'Fifth'].map((n) => `${n} metacarpal bone`),
  ...['first', 'second', 'third', 'fourth', 'fifth'].flatMap((n) => [`Proximal phalanx of ${n} finger of hand`, ...(n === 'first' ? [] : [`Middle phalanx of ${n} finger of hand`]), `Distal phalanx of ${n} finger of hand`])];

// ---------------------------------------------------------------- the body's own joint centres
export interface Side { s: number; hip: Vec3; knee: Vec3; ankle: Vec3; shoulder: Vec3; elbow: Vec3; wrist: Vec3; tip: Vec3; foot: Float32Array; head: { femur: number; humerus: number } }
/**
 * The joint centres of one side, measured on its bones as loaded. Where a sphere cannot be fitted (the check script
 * gives only the corners of each bone's box), the centre of the head is put 24 mm in from the top and the inner side of
 * the bone's box, a drawn stand-in.
 */
export function side(ctx: BodyCtx, sd: 'l' | 'r'): Side | null {
  const s = sd === 'l' ? 1 : -1, P = (ref: string) => ctx.points(`${ref}@${sd}`);
  const femur = P('Femur'), tibia = P('Tibia'), fibula = P('Fibula'), humerus = P('Humerus'), radius = P('Radius'), ulna = P('Ulna'), tipBone = P('Distal phalanx of third finger of hand');
  if ([femur, tibia, fibula, humerus, radius, ulna].some((x) => x.length < 9)) return null;
  /** the head at the upper end of a long bone: a sphere fitted to the points within 45 mm of its top and of its inner side */
  const head = (B: Float32Array) => {
    const b = bounds(B), top = b.hi[1], inner = s > 0 ? b.lo[0] : -b.hi[0];
    const fit = sphere(only(B, (x, y) => y > top - 0.045 && x * s < inner + 0.045));
    if (fit && fit.r > 0.012 && fit.r < 0.04) return fit;
    return { c: [s * (inner + 0.024), top - 0.024, (b.lo[2] + b.hi[2]) / 2] as Vec3, r: 0 };
  };
  /** midway between the outermost and innermost points of a bone's lower 50 mm: the epicondyles */
  const epicondyles = (B: Float32Array) => { const bot = bounds(B).lo[1], low = only(B, (_x, y) => y < bot + 0.05); return mid(least(low, (x) => x), least(low, (x) => -x)); };
  const hipFit = head(femur), shoulderFit = head(humerus);
  return {
    s, hip: hipFit.c, shoulder: shoulderFit.c, head: { femur: hipFit.r, humerus: shoulderFit.r },
    knee: epicondyles(femur), elbow: epicondyles(humerus),
    ankle: mid(least(tibia, (_x, y) => y), least(fibula, (_x, y) => y)),                  // the tips of the medial and lateral malleoli
    wrist: mid(least(radius, (_x, y) => y), least(ulna, (_x, y) => y)),                   // the tips of the radial and ulnar styloid processes
    tip: tipBone.length >= 9 ? least(tipBone, (_x, y) => y) : [0, 0, 0],
    foot: ctx.points(`Bones of foot.g@${sd}`, 800),
  };
}

// ---------------------------------------------------------------- one stride as functions of the fraction of it
type Speed = typeof FUKUCHI.comfortable;
interface Stride {
  /** angles at a fraction u of the stride from this foot's heel strike, degrees: hip as published (thigh against pelvis), thigh against the vertical (hip less the pelvis's forward tilt), knee, ankle, foot, shoulder, elbow */
  hip(u: number): number; thigh(u: number): number; knee(u: number): number; ankle(u: number): number; foot(u: number): number; shoulder(u: number): number; elbow(u: number): number;
  /** the events, fractions of the stride: toe off of this foot, toe off and heel strike of the other; foot flat and heel off; feet side by side; tibia vertical */
  toeOff: number; oppToeOff: number; oppHeelStrike: number; footFlat: number; heelOff: number; adjacent: number; tibiaVertical: number;
}
const toRad = (f: (u: number) => number) => (u: number) => f(u) * DEG;
function stride(d: Speed, L: Side): Stride {
  const hip = (u: number) => at101(d.hip, u), pelvis = (u: number) => at101(d.pelvis, u), knee = (u: number) => at101(d.knee, u), ankle = (u: number) => at101(d.ankle, u), foot = (u: number) => at101(d.foot, u);
  const thigh = (u: number) => hip(u) - pelvis(u);
  // (the arm angles were recorded at preferred speed, from the foot strike of the same side, which they keep)
  const shoulder = (u: number) => at101(VAN_CRIEKINGE.shoulder, u), elbow = (u: number) => at101(VAN_CRIEKINGE.elbow, u);
  const toeOff = d.toeOff[0], oppToeOff = d.oppToeOff[0], oppHeelStrike = d.oppHeelStrike[0];
  const first = (from: number, to: number, test: (u: number) => boolean) => { for (let k = 0; k <= 1000; k++) { const u = from + ((to - from) * k) / 1000; if (test(u)) return u; } return to; };
  const footFlat = first(0, oppHeelStrike, (u) => foot(u) < FOOT_LEVEL_DRAWN);
  const heelOff = first(footFlat, toeOff, (u) => foot(u) < -FOOT_LEVEL_DRAWN);
  // where each ankle is, front to back, for the pelvis held still: this body's thigh and shank, turned by the recorded angles
  const thighLen = len(sub(L.knee, L.hip)), shankLen = len(sub(L.ankle, L.knee));
  const ahead = (u: number) => thighLen * Math.sin(thigh(u) * DEG) + shankLen * Math.sin((thigh(u) - knee(u)) * DEG);
  const adjacent = first(toeOff, 1, (u) => ahead(u) > ahead(u - oppHeelStrike));      // the swinging foot passes the standing one
  const tibiaVertical = first(adjacent, 1, (u) => thigh(u) - knee(u) > 0);             // the shank, leaning back through the swing, comes upright
  return { hip, thigh, knee, ankle, foot, shoulder, elbow, toeOff, oppToeOff, oppHeelStrike, footFlat, heelOff, adjacent, tibiaVertical };
}

// ---------------------------------------------------------------- muscles
/** the six muscles whose EMG was recorded, the meshes lit by each, and how each is named in the captions */
const MUSCLES: { key: 'TA' | 'GAS' | 'VL' | 'RF' | 'BF' | 'ST'; parts: string[]; name: string }[] = [
  { key: 'TA', parts: ['Tibialis anterior muscle'], name: 'tibialis anterior' },
  { key: 'GAS', parts: ['Medial head of gastrocnemius', 'Lateral head of gastrocnemius'], name: 'gastrocnemius' },
  { key: 'VL', parts: ['Vastus lateralis muscle'], name: 'vastus lateralis (quadriceps)' },
  { key: 'RF', parts: ['Rectus femoris muscle'], name: 'rectus femoris' },
  { key: 'BF', parts: ['Long head of biceps femoris'], name: 'biceps femoris (hamstrings)' },
  { key: 'ST', parts: ['Semitendinosus muscle'], name: 'semitendinosus (hamstrings)' },
];
const envelope = (k: (typeof MUSCLES)[number]['key']) => VAN_CRIEKINGE[k] as number[];
/** a muscle's envelope from its lowest (0) to its highest (1) */
const level = (k: (typeof MUSCLES)[number]['key']) => { const e = envelope(k), lo = Math.min(...e), hi = Math.max(...e); return (u: number) => (at101(e, u) - lo) / (hi - lo); };
/** the recorded muscles active over a stretch of the stride (by ACTIVE_DRAWN) */
function active(a: number, b: number) {
  return MUSCLES.filter((m) => { const f = level(m.key); let sum = 0; const n = 40; for (let i = 0; i < n; i++) sum += f(a + ((b - a) * (i + 0.5)) / n); return sum / n > ACTIVE_DRAWN; }).map((m) => m.name);
}
/** the colour laid over a recorded muscle: warm, as strong as its envelope (on its own scale). Drawn */
const LIT_DRAWN: [number, number, number] = [1, 0.4, 0.08], LIT_MAX_DRAWN = 0.8;

// ---------------------------------------------------------------- building the states
const N = 128;
const fmt = (v: number, d = 0) => v.toFixed(d);
const pct = (u: number) => Math.round(u * 100);
const HIPCOL = '#e0a458', KNEECOL = '#7fc4ff', ANKLECOL = '#9ad17f', SHCOL = '#e58ca0', ELCOL = '#c9a3ff';
const EMGCOL: Record<string, string> = { TA: '#9ad17f', GAS: '#e0626b', VL: '#7fc4ff', HAM: '#e0a458' };

function build(ctx: BodyCtx): BodyState[] | null {
  const L = side(ctx, 'l'), R = side(ctx, 'r');
  if (!L || !R) return null;
  const female = ctx.sex === 'f';
  const X: Vec3 = [1, 0, 0], NX: Vec3 = [-1, 0, 0], DOWN: Vec3 = [0, -1, 0];
  const thighLen = (len(sub(L.knee, L.hip)) + len(sub(R.knee, R.hip))) / 2, shankLen = (len(sub(L.ankle, L.knee)) + len(sub(R.ankle, R.knee))) / 2;
  const measured = `Measured on this body: hip centres ${Math.round(len(sub(L.hip, R.hip)) * 1000)} mm apart, thigh (hip to knee centre) ${Math.round(thighLen * 1000)} mm, shank (knee to ankle) ${Math.round(shankLen * 1000)} mm${L.head.femur ? `, femoral heads ${Math.round(L.head.femur * 2000)} mm across` : ''}.`;

  /**
   * One state: the stride `d`, with `warp` giving the fraction of the stride at each t (the identity for a real stride).
   * Everything is sampled over t.
   */
  const state = (key: string, name: string, d: Speed, o: { kind: Motion['kind']; span: string; scale: string; note: string; phases: (g: Stride) => MotionPhase[]; warp?: (g: Stride) => (t: number) => number; shown?: number; uneven?: boolean; xPhase?: number }): BodyState => {
    const g = stride(d, L), warp = o.warp ? o.warp(g) : (t: number) => t, T = d.stride[0], opp = g.oppHeelStrike;
    const at = (f: (u: number) => number, shift = 0, n = N): Curve => sample((t) => f(warp(t) - shift), n);
    // ---- the limbs: right side from its own heel strike, the left half a stride later (at the other foot's heel strike)
    const leg = (S: Side, shift: number): Limb => ({
      kind: 'leg', side: S.s > 0 ? 'l' : 'r',
      groin: { at: S.hip, dir: unit([S.s * GROIN_DRAWN.out, -1, 0]), from: GROIN_DRAWN.from, to: GROIN_DRAWN.to },
      hinges: [
        { name: 'hip', centre: S.hip, axis: NX, curve: at(toRad(g.thigh), shift) },
        { name: 'knee', centre: S.knee, axis: X, curve: at(toRad(g.knee), shift), along: DOWN, from: -KNEE_EASE_DRAWN, to: KNEE_EASE_DRAWN },
        { name: 'ankle', centre: S.ankle, axis: NX, curve: at(toRad(g.ankle), shift), along: DOWN, from: -ANKLE_EASE_DRAWN, to: ANKLE_EASE_DRAWN },
      ],
      bones: [{ parts: [`Femur@${S.s > 0 ? 'l' : 'r'}`], depth: 1 }, { parts: ['Tibia', 'Fibula', 'Patella'].map((b) => `${b}@${S.s > 0 ? 'l' : 'r'}`), depth: 2 }, { parts: [`Bones of foot.g@${S.s > 0 ? 'l' : 'r'}`], depth: 3 }],
    });
    const arm = (S: Side, shift: number): Limb => ({
      kind: 'arm', side: S.s > 0 ? 'l' : 'r', line: [S.shoulder, S.elbow, S.wrist, S.tip], inner: ARM_REACH.inner, outer: ARM_REACH.outer, depth: ARM_REACH.depth, skin: [`Regions of upper limb.g@${S.s > 0 ? 'l' : 'r'}`],
      hinges: [
        { name: 'shoulder', centre: S.shoulder, axis: NX, curve: at(toRad(g.shoulder), shift) },
        { name: 'elbow', centre: S.elbow, axis: NX, curve: at(toRad(g.elbow), shift), along: unit(sub(S.wrist, S.elbow)), from: -ELBOW_EASE_DRAWN, to: ELBOW_EASE_DRAWN },
      ],
      bones: [{ parts: [`Humerus@${S.s > 0 ? 'l' : 'r'}`], depth: 1 }, { parts: ['Radius', 'Ulna', ...HAND_BONES].map((b) => `${b}@${S.s > 0 ? 'l' : 'r'}`), depth: 2 }],
    });
    // ---- the lift: the whole body lowered (or raised) so that the lowest point of either foot's bones is where it is at rest
    const footAt = (S: Side, u: number) => {
      let low = Infinity; const th = g.thigh(u) * DEG, kn = g.knee(u) * DEG, an = g.ankle(u) * DEG, F = S.foot;
      for (let i = 0; i < F.length; i += 3) { let p: Vec3 = [F[i], F[i + 1], F[i + 2]]; p = turn(p, S.ankle, NX, an); p = turn(p, S.knee, X, kn); p = turn(p, S.hip, NX, th); low = Math.min(low, p[1]); }
      return low;
    };
    const rest = Math.min(bounds(L.foot).lo[1], bounds(R.foot).lo[1]);
    const lift = at((u) => rest - Math.min(footAt(R, u), footAt(L, u - opp)), 0, 64);
    const tracks: Track[] = [{ kind: 'limbs', limbs: [leg(R, 0), leg(L, opp), arm(R, 0), arm(L, opp)], lift } as LimbsTrack];
    // ---- the recorded muscles, lit by their EMG (the left leg's half a stride later: the two sides are taken to be alike)
    for (const m of MUSCLES) for (const [S, shift] of [[R, 0], [L, opp]] as [Side, number][]) {
      const f = level(m.key), colors = Array.from({ length: N }, (_, k) => [...LIT_DRAWN, LIT_MAX_DRAWN * Math.max(0, Math.min(1, f(warp(k / (N - 1)) - shift)))] as [number, number, number, number]);
      for (const part of m.parts) tracks.push({ kind: 'deform', part: `${part}@${S.s > 0 ? 'l' : 'r'}`, mode: 'colour', origin: [0, 0, 0], colors, glow: 0.3 } as DeformTrack);
    }
    // ---- graphs
    const events = [{ x: g.oppToeOff, label: 'L off' }, { x: opp, label: 'L on' }, { x: g.toeOff, label: 'R off' }];
    const tOf = (u: number) => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (warp(m) < u) lo = m; else hi = m; } return (lo + hi) / 2; };
    const x = o.xPhase ? { label: 'Phase, each stretched alike', unit: '', min: 0, max: o.xPhase } : { label: 'Gait cycle', unit: '%', min: 0, max: 100 };
    const xs = (u: number) => +(o.xPhase ? tOf(u) * o.xPhase : u * 100).toFixed(2);
    const times = events.map((e) => ({ x: xs(e.x), label: e.label }));
    const NG = 240;
    const ham = (u: number) => (at101(envelope('BF'), u) + at101(envelope('ST'), u)) / 2;
    const traces: TraceTrack[] = [
      { kind: 'trace', title: 'Right leg', x, y: { label: 'angle', unit: '°', min: -20, max: 70 }, height: 120, times, marks: [{ y: 0, label: '' }],
        series: [{ name: 'Hip (flexion +)', color: HIPCOL, values: at(g.hip, 0, NG) }, { name: 'Knee (flexion +)', color: KNEECOL, values: at(g.knee, 0, NG) }, { name: 'Ankle (dorsiflexion +)', color: ANKLECOL, values: at(g.ankle, 0, NG) }] },
      { kind: 'trace', title: 'Right leg, recorded EMG', x, y: { label: 'share of each muscle\'s maximum', unit: '', min: 0, max: 0.7 }, height: 104, times,
        series: [{ name: 'Tibialis anterior', color: EMGCOL.TA, values: at((u) => at101(envelope('TA'), u), 0, NG) }, { name: 'Gastrocnemius', color: EMGCOL.GAS, values: at((u) => at101(envelope('GAS'), u), 0, NG) }, { name: 'Vastus lateralis', color: EMGCOL.VL, values: at((u) => at101(envelope('VL'), u), 0, NG) }, { name: 'Hamstrings (BF, ST)', color: EMGCOL.HAM, values: at(ham, 0, NG) }] },
      { kind: 'trace', title: 'Right arm', x, y: { label: 'angle', unit: '°', min: -30, max: 60 }, height: 84, times, marks: [{ y: 0, label: '' }],
        series: [{ name: 'Shoulder (forwards +)', color: SHCOL, values: at(g.shoulder, 0, NG) }, { name: 'Elbow (flexion +)', color: ELCOL, values: at(g.elbow, 0, NG) }] },
    ];
    // (feet on the floor: counted a moment after each instant, finely sampled, so that a phase that begins at a toe off or a heel strike shows its own count)
    const onFloor = (u: number) => { u += 0.002; const r = ((u % 1) + 1) % 1, l = (((u - opp) % 1) + 1) % 1; return (r < g.toeOff ? 1 : 0) + (l < g.toeOff ? 1 : 0); };
    const items: Readout[] = [
      { label: 'Cycle (right)', unit: '%', values: at((u) => (((u % 1) + 1) % 1) * 100), digits: 0 },
      { label: 'Feet on floor', unit: '', values: at(onFloor, 0, 1024) },
      { label: 'Hip', unit: '°', values: at(g.hip), sign: true }, { label: 'Knee', unit: '°', values: at(g.knee) }, { label: 'Ankle', unit: '°', values: at(g.ankle), sign: true },
      { label: 'Body raised', unit: 'mm', values: lift.map((v) => v * 1000), sign: true },
      { label: 'Stride', unit: 's', text: fmt(T, 2) }, { label: 'Cadence', unit: 'steps/min', text: fmt(120 / T) }, { label: 'Speed', unit: 'm/s', text: fmt(d.speed[0], 2) },
      { label: 'Stance', unit: '%', text: fmt(d.toeOff[0] * 100) }, { label: 'Swing', unit: '%', text: fmt(100 - d.toeOff[0] * 100) },
      { label: 'Double support', unit: '%', text: `${fmt(d.oppToeOff[0] * 100)} + ${fmt((d.toeOff[0] - d.oppHeelStrike[0]) * 100)}` },
    ];
    tracks.push(...traces, { kind: 'readout', items, note: `Angles, feet on the floor, stride, cadence, speed and the phases are the means of ${d.n} young adults (events: ${d.nEvents}, ${d.strides} strides; Fukuchi 2018). The arm (${VAN_CRIEKINGE.nArms} young adults) and the EMG (${VAN_CRIEKINGE.nEmg.TA}) are another group's, at their preferred speed (Van Criekinge 2023). "Body raised" is worked out for this body: how far it must come down for the lower foot to touch the floor. Hip is the thigh against the pelvis, as published; the model turns the thigh by the hip angle less the pelvis's forward tilt (about 10°), the pelvis itself being held still.` });
    const motion: Motion = { kind: o.kind, seconds: T, shown: o.shown ?? +(T * SLOW_DRAWN).toFixed(2), loop: true, span: o.span, note: o.note, scale: o.scale, uneven: o.uneven, phases: o.phases(g), tracks };
    return { key, name, motion };
  };

  // the eight phases of a stride, where each begins (as fractions of the stride)
  const cuts = (g: Stride) => [0, CONTACT_DRAWN, g.oppToeOff, g.heelOff, g.oppHeelStrike, g.toeOff, g.adjacent, g.tibiaVertical, 1];
  const SIDE_VIEW: Vec3 = [1, 0.12, 0.3];
  const phaseList = (g: Stride, d: Speed, extra: Partial<Record<number, string>> = {}): MotionPhase[] => {
    const c = cuts(g), u = (i: number) => c[i], add = (i: number) => (extra[i] ? ` ${extra[i]}` : '');
    const peak = (f: (u: number) => number, a: number, b: number, sign = 1) => { let best = -Infinity, at = a; for (let k = 0; k <= 200; k++) { const x = a + ((b - a) * k) / 200, v = sign * f(x); if (v > best) { best = v; at = x; } } return { v: sign * best, at }; };
    const kneeLoad = peak(g.knee, 0, g.oppHeelStrike), kneeSwing = peak(g.knee, g.toeOff, 1), hipExt = peak(g.hip, 0, 1, -1), hipFlex = peak(g.hip, g.toeOff, 1), ankleDorsi = peak(g.ankle, g.oppToeOff, g.toeOff), anklePlantar = peak(g.ankle, g.oppHeelStrike, 1, -1);
    const emg = (i: number) => { const l = active(c[i], c[i + 1]); return l.length ? ` Recorded EMG, most active now: ${l.join(', ')}.` : ' None of the six recorded leg muscles is near its peak now.'; };
    const thighUp = peak((x) => -Math.abs(g.thigh(x)), g.oppToeOff, g.oppHeelStrike).at;
    return [
      { at: 0, name: 'Initial contact (heel strike)', text: `The heel meets the floor: the stride of this (right) leg begins, and so does the first double support, both feet on the floor (${pct(d.oppToeOff[0])} % of the stride). The hip is flexed ${fmt(g.hip(0))}°, the knee nearly straight, the ankle near neutral. The dorsiflexors hold the foot up so that it lands heel first.${emg(0)}${add(0)}`, look: ['sys:skeletal'], from: SIDE_VIEW },
      { at: u(1), name: 'Loading response (to the other toe off)', text: `Body weight is taken onto this leg. The knee bends to ${fmt(kneeLoad.v)}° (at ${pct(kneeLoad.at)} %) as a shock absorber, held by the quadriceps contracting while they lengthen (eccentric). The foot is lowered to the floor, flat by ${pct(g.footFlat)} %, under the control of tibialis anterior, also eccentric: if it is weak the foot slaps down. Gluteus maximus steadies the hip. The other foot leaves the floor at ${pct(g.oppToeOff)} %: the end of double support.${emg(1)}${add(1)}` },
      { at: u(2), name: 'Mid-stance', text: `Single support: this leg alone carries the body, which passes over the foot like an inverted pendulum (the thigh is upright at ${pct(thighUp)} %). Gluteus medius on this side holds the pelvis level while the other leg swings; if it is weak the pelvis drops on the swinging side (Trendelenburg sign); when both sides are weak the gait waddles. The tibia rolls forward over the planted foot and the ankle dorsiflexes (most, ${fmt(ankleDorsi.v)}°, at ${pct(ankleDorsi.at)} %), the roll braked by soleus and gastrocnemius lengthening under load.${emg(2)}${add(2)}` },
      { at: u(3), name: 'Terminal stance (heel off)', text: `The heel rises (from ${pct(g.heelOff)} %) and the body rolls over the forefoot. The calf muscles, gastrocnemius and soleus, pulling on the calcaneal (Achilles) tendon, are at their most active: push-off. The hip extends, reaching its most, ${fmt(-hipExt.v)}° of extension (thigh against pelvis), at ${pct(hipExt.at)} %, early in pre-swing. Ends when the other heel strikes, at ${pct(g.oppHeelStrike)} %.${emg(3)}${add(3)}` },
      { at: u(4), name: 'Pre-swing (toe off)', text: `The second double support: weight passes to the other leg. The knee bends quickly and the ankle plantarflexes (most, ${fmt(-anklePlantar.v)}°, at ${pct(anklePlantar.at)} %) as the toes leave the floor at ${pct(g.toeOff)} %: stance is ${pct(d.toeOff[0])} % of the stride and swing ${100 - pct(d.toeOff[0])} % (textbooks: about ${TEXTBOOK.stance} and ${TEXTBOOK.swing} %, each double support ${TEXTBOOK.doubleEach[0]} to ${TEXTBOOK.doubleEach[1]} %). The hip flexors begin to swing the thigh forwards.${emg(4)}${add(4)}` },
      { at: u(5), name: 'Initial swing', text: `The foot is off the floor. The hip flexors (iliopsoas, helped by rectus femoris) swing the thigh forwards, and the knee bends to its most, ${fmt(kneeSwing.v)}° at ${pct(kneeSwing.at)} %, so that the toes clear the floor; tibialis anterior lifts the foot. Ends when this ankle passes the standing one (${pct(g.adjacent)} %, worked out from this body's thigh and shank: the toes pass sooner; textbooks put the feet side by side at about 73 %).${emg(5)}${add(5)}` },
      { at: u(6), name: 'Mid-swing', text: `The thigh keeps flexing (to ${fmt(hipFlex.v)}°) and the knee straightens, mostly by the leg's own momentum, like a pendulum. Tibialis anterior keeps the ankle at about neutral: if it is paralysed (a common fibular nerve injury) the foot drops, and the hip and knee are lifted higher to clear it, the steppage gait. Ends when the tibia is vertical (${pct(g.tibiaVertical)} %).${emg(6)}${add(6)}` },
      { at: u(7), name: 'Terminal swing', text: `The hamstrings contract while they lengthen, braking the swinging leg before the heel lands; the quadriceps straighten the knee and tibialis anterior sets the foot for heel strike. The arms swing opposite the legs throughout: this arm is furthest forward as this leg is furthest back.${emg(7)}${add(7)}` },
    ];
  };
  const simplified = `Simplified: the sagittal plane only, the angles being turned about the body's side-to-side line (no pelvic rotation, tilt or drop, no turning of hip, knee or foot, no abduction); the pelvis and trunk are held still, the body does not travel forwards, and it is only raised and lowered as a whole so that the lower foot touches the floor; the foot is rigid and the toes do not bend; the forearm keeps the rest pose's palm-forward turn; the left side copies the right half a stride later. Bones turn whole; muscle, skin and everything soft follow by weights eased across each joint, so they stretch at the groin and fold behind the knee, may pass a little into one another there, and are not thickened as a muscle shortens. The female body has the male's joint angles${female ? '' : ' (this is the male)'}.`;
  const note = (lead: string, d: Speed) => `${lead} The shapes are the atlas's; the joint angles are the means of young adults walking (hip, knee and ankle: ${d.n} people, Fukuchi 2018; shoulder and elbow: ${VAN_CRIEKINGE.nArms} people, Van Criekinge 2023), applied at joint centres measured on this body's bones (femoral and humeral heads by sphere fit, epicondyles, malleoli). The six lit muscles show their recorded EMG (${VAN_CRIEKINGE.nEmg.TA} people, Van Criekinge 2023), each on its own scale, brighter for more. ${measured} ${simplified}`;
  const scaleText = (d: Speed) => `The stride time is the participants' mean (${fmt(d.stride[0], 2)} ± ${fmt(d.stride[1], 2)} s). The arm angles and the EMG were recorded in another group at its preferred speed (toe off at about 60 %) and are fitted to this stride by its fraction, not its seconds.`;

  const pc = FUKUCHI.comfortable, pf = FUKUCHI.fast;
  // ---- 01 comfortable speed
  const walk = state('walk', 'Normal walking', pc, { kind: 'computed', span: `One stride at comfortable speed (${fmt(pc.speed[0], 2)} m/s)`,
    scale: scaleText(pc), note: note('Computed from recorded data, not recorded on this body.', pc), phases: (g) => phaseList(g, pc) });
  // ---- 02 fast
  const fast = state('fast', 'Fast walking', pf, { kind: 'computed', span: `One stride at fast speed (${fmt(pf.speed[0], 2)} m/s)`,
    scale: scaleText(pf), note: note('Computed from recorded data, not recorded on this body.', pf),
    phases: (g) => phaseList(g, pf, {
      0: `Faster walking takes longer and quicker steps: ${fmt(120 / pf.stride[0])} steps a minute here against ${fmt(120 / pc.stride[0])} at comfortable speed, at ${fmt(pf.speed[0], 2)} m/s against ${fmt(pc.speed[0], 2)}.`,
      4: `Each double support is shorter than at comfortable speed (${pct(pf.oppToeOff[0])} % and ${pct(pf.toeOff[0] - pf.oppHeelStrike[0])} % of the stride, against ${pct(pc.oppToeOff[0])} % and ${pct(pc.toeOff[0] - pc.oppHeelStrike[0])} %); in running it disappears, and both feet are off the ground at once.`,
    }) });
  // ---- 03 phase by phase: the comfortable stride with each of the eight phases stretched to the same time
  const g0 = stride(pc, L), c0 = cuts(g0), np = c0.length - 1, dur = (i: number) => Math.round((c0[i + 1] - c0[i]) * pc.stride[0] * 1000);
  const phases = state('phases', 'Phase by phase', pc, { kind: 'computed', span: 'One stride at comfortable speed, phase by phase', uneven: true, shown: PHASE_SHOWN_DRAWN * np, xPhase: np,
    warp: (g) => { const c = cuts(g); return (t: number) => { const i = Math.min(np - 1, Math.floor(t * np)), f = t * np - i; return c[i] + (c[i + 1] - c[i]) * f; }; },
    scale: `Each phase is shown for ${PHASE_SHOWN_DRAWN} s whatever its length in life: ${['initial contact', 'loading response', 'mid-stance', 'terminal stance', 'pre-swing', 'initial swing', 'mid-swing', 'terminal swing'].map((n, i) => `${n} ${dur(i)} ms`).join(', ')}. ${scaleText(pc)}`,
    note: note('Computed from recorded data, not recorded on this body.', pc), phases: (g) => phaseList(g, pc).map((p, i) => ({ ...p, at: i / np })) });

  return [walk, fast, phases];
}

export const gait: BodyMotion = {
  key: 'gait', title: 'Walking',
  study: ['muscular', 'skeletal'], organs: ['Knee joint'],   // (the Skin view carries temperature regulation: thermo.ts)
  needs: ['Bones of free part of lower limb.g', 'Bones of free part of upper limb.g'],
  build,
};
