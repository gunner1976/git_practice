/**
 * Walking, on the whole body, in three dimensions: the scanned skeleton turned by recorded joint angles at the pelvis
 * (rotation, drop and tilt of the whole body about the hips), the hips (flexion, adduction, rotation), knees, ankles
 * and toes, the trunk counter-rotating above the waist, the head held nearly still, the arms swinging from the shoulder
 * with the forearm at mid-position and the fingers relaxed; the muscles, skin and everything soft following; the
 * muscles whose activity was recorded lit by their EMG; the ground reaction force under each foot drawn as an arrow
 * from where the foot meets the floor, and the centre of mass as a dot; with the joint angles, the forces, the muscle
 * activity and the turning of pelvis and trunk as graphs, the gait phases as captions, and live numbers. Three states:
 * a stride at comfortable speed, a stride at fast speed, and one stride phase by phase.
 *
 * What it is. The shapes are the atlas's (and the female body's, carried from it). What moves them is recorded data, the
 * mean of young adults walking overground (./gaitdata.ts, averaged by pipeline/gait/build.py), men and women apart:
 *   FUKUCHI        the pelvis and hip in all three planes, the knee, ankle and foot angles, the ground reaction force
 *                  under each foot, and the gait events: Fukuchi, Fukuchi and Duarte 2018, PeerJ 6:e4640 (CC BY 4.0;
 *                  https://doi.org/10.7717/peerj.4640), 14 young men and 10 young women at comfortable and fast speed;
 *   VAN_CRIEKINGE  the thorax and head in the room, the shoulder (flexion, abduction) and elbow, the centre of mass's
 *                  place, and the EMG envelopes of seven muscles: Van Criekinge et al. 2023, Sci Data 10:852 (CC BY 4.0;
 *                  https://doi.org/10.1038/s41597-023-02767-y; data CC0), young adults at their preferred speed.
 * The names and the order of the phases are textbook gait analysis as summarised in
 * Pirker and Katzenschlager 2017, Wien Klin Wochenschr 129:81 (CC BY 4.0; https://doi.org/10.1007/s00508-016-1096-4).
 * Each moment that divides the phases is found in the recorded curves by a rule written below; a rule's threshold that
 * is a choice ends in _DRAWN. What is worked out here (computed) is said where it is done: the toes' bend, the lift and
 * sway of the body, the centre of mass from the force, where the force acts.
 *
 * How the picture is made (see ../player.ts, the `limbs` track):
 *   the body        turned as a whole with the pelvis (its recorded rotation, obliquity and the change of its tilt) about
 *                   the middle of the hip centres, then raised or lowered so that the lower foot stays on the floor and
 *                   moved sideways so that the foot that carries the weight does not slide sideways (both worked out
 *                   here from the angles and this body's own bones); it does not travel forwards, as on a treadmill;
 *   joint centres   measured on this body's bones: the hip at the centre of a sphere fitted to the femoral head, the knee
 *                   midway between the femoral epicondyles, the ankle midway between the tips of the malleoli, the toes'
 *                   hinge through the heads of the first and fifth metatarsals, the shoulder at the centre of a sphere
 *                   fitted to the humeral head, the elbow midway between the humeral epicondyles, the forearm's twist
 *                   about the line from the head of the radius to the head of the ulna, the fingers' hinges through the
 *                   heads of the second and fifth metacarpals and of their proximal phalanges; the trunk at two levels
 *                   of the spine (between L2 and L3, and between T10 and T11) and the head at the atlas;
 *   bones           whole, by their meshes' own places, each carried by every hinge above it;
 *   soft tissue     in the vertex shader, by the movement rig's weights (../motion.ts): what belongs to a leg (below the
 *                   line of the groin, on its own side) or an arm (near the line of its bones), what lies above the
 *                   waist (the trunk), and how far past each joint it lies, eased over a few centimetres either side.
 */
import { sample, type Curve, type DeformTrack, type Limb, type LimbsTrack, type Motion, type MotionPhase, type Readout, type Track, type TraceTrack, type Vec3, type VectorTrack } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { FUKUCHI, VAN_CRIEKINGE } from './gaitdata.ts';
import { measureElbowAxis, measurePatella, patellaCurves, tibialRotation, type PatellaPath } from './patella.ts';

// ---------------------------------------------------------------- the phases and how they are found
/** The gait cycle. measured: "The stance phase constitutes approximately 60 % of the gait cycle and is subdivided into initial contact (heel strike), loading response, mid-stance, terminal stance and pre-swing. Both feet are on the ground at the beginning and end of the stance phase. Each of these two double support periods lasts for approximately 10–12 % of the gait cycle. The swing phase takes up about 40 % of the gait cycle and is subdivided into initial swing (toe-off), mid-swing (tibia vertical) and terminal swing"; "each arm swings in the direction opposite to that of its ipsilateral leg" (Pirker and Katzenschlager 2017, Wien Klin Wochenschr 129:81; https://pmc.ncbi.nlm.nih.gov/articles/PMC5318488/). The recorded events below (FUKUCHI) give 61–62 % and 11–12 % at comfortable speed, inside or near those */
const TEXTBOOK = { stance: 60, doubleEach: [10, 12], swing: 40 };
/** Initial contact is a moment; it is shown as the first 2 % of the cycle. Drawn */
const CONTACT_DRAWN = 0.02;
/** Foot flat: the first moment after heel strike that the foot is within this many degrees of level; heel off: the first moment after that it is this many degrees below level (toes down, heel up). The foot's angle to the floor is recorded (FUKUCHI); the threshold is drawn */
const FOOT_LEVEL_DRAWN = 2;
/** A recorded muscle is named as active in a phase if its mean envelope over the phase is above this share of the way from its lowest to its highest (each muscle on its own scale). Drawn */
const ACTIVE_DRAWN = 0.5;
/** Standard gravity, m/s² (CGPM 1901, the conventional value) */
const G = 9.80665;

// ---------------------------------------------------------------- how the body is moved (the movement rig's numbers, ../motion.ts)
/** The leg begins below an oblique plane through the hip joint (the line of the groin), tilted 0.45 outwards per unit down, and is eased in from 35 mm above it to 45 mm below; the knee carries what lies from 45 mm above its centre (eased) to 45 mm below; the ankle from 20 mm above to 20 mm below; the elbow from 35 mm before to 35 mm past its centre, along the forearm. Drawn, as in the movement rig */
export const GROIN_DRAWN = { out: 0.45, from: -0.035, to: 0.045 }, KNEE_EASE_DRAWN = 0.045, ANKLE_EASE_DRAWN = 0.02, ELBOW_EASE_DRAWN = 0.035;
/** How the structures round the armpit follow the arm (Limb.folds, ../motionspec.ts), as the movement rig treats them (../motion.ts): the muscles that insert on the upper humerus drawn after it near their insertion (teres major also turned with the shoulder blade); the serratus on the ribs; what lies on the blade and runs into the arm (the cuff, the deltoid, coracobrachialis, the heads of biceps and triceps that arise from the blade) with the blade whole, and with the arm by where it lies; pectoralis minor with the blade alone; the vessels and the nerves of the armpit with the arm by how far down the humerus they lie; the muscles that tie the blade to the trunk, and the vessels and nerve over it, with the blade's region and never the arm; the transverse scapular ligaments with the blade. Nothing else on the trunk follows the arm (the thorax and what it holds). Drawn */
export const ARMPIT = (sd: 'l' | 'r') => {
  const r = (names: string[]) => names.map((n) => `${n}@${sd}`);
  return [
    { parts: r(['Clavicular head of pectoralis major muscle', 'Sternocostal head of pectoralis major muscle', 'Abdominal part of pectoralis major muscle', 'Latissimus dorsi muscle']), mode: 'insertion' as const },
    { parts: r(['Teres major muscle']), mode: 'insertion' as const, blade: true },
    { parts: r(['Serratus anterior muscle']), mode: 'ribs' as const },
    { parts: r(['Subscapularis muscle', 'Coracobrachialis muscle', 'Short head of biceps brachii', 'Clavicular part of deltoid muscle', 'Acromial part of deltoid muscle', 'Scapular spinal part of deltoid muscle', 'Supraspinatus muscle', 'Infraspinatus muscle', 'Teres minor muscle', 'Long head of triceps brachii', 'Long head of biceps brachii']), mode: 'blade+arm' as const },
    { parts: r(['Pectoralis minor muscle', 'Superior transverse scapular ligament', 'Inferior transverse scapular ligament']), mode: 'blade' as const },
    { parts: r(['Descending part of trapezius muscle', 'Transverse part of trapezius muscle', 'Ascending part of trapezius muscle', 'Rhomboid major muscle', 'Rhomboid minor muscle', 'Levator scapulae', 'Omohyoid muscle', 'Suprascapular artery', 'Suprascapular vein', 'Suprascapular nerve', 'Circumflex scapular artery', 'Circumflex scapular vein', 'Dorsal scapular nerve']), mode: 'girdle' as const },
    { parts: r(['Axillary artery', 'Axillary vein', 'Posterior cord of brachial plexus', 'Axillary nerve']), mode: 'cord' as const },
  ];
};
/** A leg's own skin, by its regions (Limb.skin): the thigh's, the knee's, the leg's, the ankle's and the foot's, as the movement rig names them (../motion.ts, LEG_SKIN; not the hip or the buttock) */
export const LEG_SKIN = (sd: 'l' | 'r') => ['Femoral region.g', 'Knee region.g', 'Leg region.g', 'Talocrural region.g', 'Regions of foot.g'].map((n) => `${n}@${sd}`);
/** What belongs to an arm: within 62, 51 and 62 mm inwards of the line of its bones at the upper arm, forearm and hand, 100 mm outwards and 75 mm forwards or backwards. Measured on the male atlas's skin for the movement rig ("the arm's inner surface lies within 45 mm of the axis all the way down, the chest wall and the hip no closer than 65 mm; the hand's inner edge reaches 60 mm, the thigh beside it is 90 mm away": ../motion.ts); used here for both bodies */
export const ARM_REACH = { inner: [0.062, 0.051, 0.062] as [number, number, number], outer: 0.10, depth: 0.075 };
/** A hinge that carries all of its limb that the hinges before it carry: the plane it would ease across lies a metre behind its centre. (As in ./muscleaction.ts) */
const WHOLE = { from: -1, to: -0.99 };
/** The toes' hinge carries what lies from 4 mm behind the line of the metatarsal heads to 12 mm in front of it (eased), along the foot. Drawn */
const TOE_EASE_DRAWN = { from: -0.004, to: 0.012 };
/** ...and nothing more than 20 mm above the ankle's centre: the plane at the metatarsal heads runs up the whole leg, and the
 *  front of the thigh, the groin and the genitals lie in front of it too (turned with the toes they swept up behind the
 *  body in the push-up and the plank). The movement rig's cap, the same number (../motion.ts, toesW). Drawn */
export const TOE_CAP_DRAWN = 0.02;
/** The fingers' hinges: what lies from 8 mm before to 8 mm past the line of the heads, along the hand. Drawn */
const FINGER_EASE_DRAWN = 0.008;
/** The trunk turns at two levels of the spine; what lies within 50 mm either side of each level is eased across it. Drawn */
const TRUNK_EASE_DRAWN = 0.05;
/** Share of the trunk's turn against the pelvis made at the lower level (between L2 and L3; the rest between T10 and T11). Drawn: the lumbar spine turns less than the lower thoracic spine, but the split in walking was not measured here */
const LUMBAR_SHARE_DRAWN = 0.35;
/** The head turns at the atlas: what lies from 10 mm below to 15 mm above it is eased (as the neck's upper level in ./muscleaction.ts). Drawn */
const HEAD_EASE_DRAWN = { from: -0.01, to: 0.015 };
/** The trunk part reaches this far above its lower level, metres: the top of the head */
const TRUNK_REACH = 1.0;
/** The forearm held at this much pronation from the rest pose (full supination, palm forwards), degrees: the mid-position, thumb forwards, at which the hands hang beside the thighs in walking. Drawn: the normal range is about 80° each way from the mid-position (./muscledata.ts 'fa.pro', AAOS), so the mid-position is taken as 80° from full supination; Plug-in Gait does not measure forearm rotation, so no recorded value is used */
const PRONATION_DRAWN = 80;
/** Pronation twists the forearm: none at the head of the radius, all of it this share of the way down to the wrist and below. Drawn (as in ./muscleaction.ts) */
const PRO_TWIST_DRAWN = 0.8;
/** Relaxed fingers: flexion at the knuckles (metacarpophalangeal joints) and at the middle joints (proximal interphalangeal), degrees, the same for the four fingers; the thumb is left as it is. Drawn: a resting hand's gentle curl; not measured in either dataset */
const MCP_DRAWN = 20, PIP_DRAWN = 30;
/** After toe off the toes' bend eases back to straight over this share of the stride. Drawn */
const TOE_BACK_DRAWN = 0.08;
/** A point of the foot is touching the floor if it lies within this of it, metres: where the force acts is the middle of those points. Drawn */
const CONTACT_M_DRAWN = 0.006;
/** The arrows of the ground reaction force: metres of arrow for a force equal to the body's weight; one is not drawn below this share of the weight. Drawn */
const GRF_M_PER_BW_DRAWN = 0.42, GRF_LEAST_DRAWN = 0.03;
/** How much slower than life the two strides are played. Drawn */
const SLOW_DRAWN = 4;
/** How long each phase is shown in the phase-by-phase state, seconds. Drawn */
const PHASE_SHOWN_DRAWN = 2.5;

// ---------------------------------------------------------------- small helpers
const DEG = Math.PI / 180;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const smooth = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
const wrap = (u: number) => u - Math.floor(u);
/** a curve of 101 points over the stride, read at a fraction of it (wrapping round) */
export function at101(c: number[], u: number) { u -= Math.floor(u); const f = u * (c.length - 1), i = Math.min(c.length - 2, Math.floor(f)); return c[i] + (c[i + 1] - c[i]) * (f - i); }
const mean101 = (c: number[]) => c.slice(0, -1).reduce((a, b) => a + b, 0) / (c.length - 1);
/** the point of P for which `score` is least */
export function least(P: Float32Array, score: (x: number, y: number, z: number) => number): Vec3 { let best = Infinity, k = 0; for (let i = 0; i < P.length; i += 3) { const s = score(P[i], P[i + 1], P[i + 2]); if (s < best) { best = s; k = i; } } return [P[k], P[k + 1], P[k + 2]]; }
export function bounds(P: Float32Array) { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], P[i + a]); hi[a] = Math.max(hi[a], P[i + a]); } return { lo, hi }; }
const centroid = (P: Float32Array): Vec3 => { const c: Vec3 = [0, 0, 0], n = P.length / 3 || 1; for (let i = 0; i < P.length; i += 3) { c[0] += P[i]; c[1] += P[i + 1]; c[2] += P[i + 2]; } return [c[0] / n, c[1] / n, c[2] / n]; };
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
const FINGERS = ['second', 'third', 'fourth', 'fifth'];
/** the hand's bones by the hinge that carries them last: the wrist and thumb (with the forearm's twist), the fingers' proximal phalanges, their middle and distal phalanges */
const HAND_PALM = HAND_BONES.filter((b) => !FINGERS.some((f) => b.endsWith(`${f} finger of hand`)));
const HAND_PROXIMAL = FINGERS.map((f) => `Proximal phalanx of ${f} finger of hand`);
const HAND_DISTAL = FINGERS.flatMap((f) => [`Middle phalanx of ${f} finger of hand`, `Distal phalanx of ${f} finger of hand`]);
/** the foot's bones: behind the toes' hinge, and the toes */
const FOOT_REAR = ['Tarsal bones.g', ...['First', 'Second', 'Third', 'Fourth', 'Fifth'].map((n) => `${n} metatarsal bone`), 'Sesamoid bones of foot'];
export const TOES = ['first', 'second', 'third', 'fourth', 'fifth'].flatMap((n) => [`Proximal phalanx of ${n} finger of foot`, ...(n === 'first' ? [] : [`Middle phalanx of ${n} finger of foot`]), `Distal phalanx of ${n} finger of foot`]);
/** the trunk's bones: those carried by the lower level only (below T11 and the floating ribs), by both, and the head */
const TRUNK_LOW = ['Vertebra L2', 'Vertebra L1', 'Vertebra T12', 'Vertebra T11', 'Eleventh rib', 'Twelfth rib'];
const TRUNK_UP = [...Array.from({ length: 10 }, (_, i) => `Vertebra T${i + 1}`), 'Vertebra C7', 'Vertebra C6', 'Vertebra C5', 'Vertebra C4', 'Vertebra C3', 'Axis (C2)',
  ...['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'].map((n) => `${n} rib`), 'Sternum.g', 'Clavicle', 'Scapula', 'Hyoid bone'];
const HEAD_BONES = ['Atlas (C1)', 'Cranium.g', 'Auditory ossicles.g', 'Mandible', 'Teeth.g'];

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

/** A hinge line through two bones' ends: its middle, and the unit line from the first to the second (or a fallback). */
interface Line { c: Vec3; axis: Vec3 }
/** What walking needs of a side beyond its joint centres: the toes' and fingers' hinges, the forearm's twist, the arm's rest angles, and the foot as points (behind the toes, and the toes). */
export interface LimbGeo {
  S: Side; sd: 'l' | 'r';
  mtp: Line; fwd: Vec3; rear: Float32Array; toes: Float32Array;
  radialHead: Vec3; ulnarHead: Vec3; mcp: Line; pip: Line;
  /** the arm at rest (this atlas's pose), degrees: shoulder flexion and abduction, elbow flexion, as Plug-in Gait would measure them */
  rest: { flex: number; abd: number; elbow: number };
  /** the knee and the elbow as they really move (./patella.ts, measured on this body): the kneecap's path in the femoral groove, the elbow's oblique axis through the trochlea and the capitulum; and whose mean tibial rotation to use */
  patella: PatellaPath | null; elbowAxis: { centre: Vec3; axis: Vec3 }; sex: 'm' | 'f';
}
/** the tibia turns about a vertical line through its medial condyle (the medial pivot): this far medial of the knee's centre, metres. Drawn (as in the muscle-action motion) */
const MEDIAL_PIVOT_DRAWN = 0.019;
export function limbGeo(ctx: BodyCtx, S: Side): LimbGeo {
  const sd = S.s > 0 ? 'l' : 'r', s = S.s, P = (ref: string) => ctx.points(`${ref}@${sd}`);
  const cat = (refs: string[], max?: number) => { const parts = refs.map((r) => ctx.points(`${r}@${sd}`)); const n = parts.reduce((a, p) => a + p.length, 0), out = new Float32Array(n); let k = 0; for (const p of parts) { out.set(p, k); k += p.length; } if (!max || out.length / 3 <= max) return out; const step = Math.ceil(out.length / 3 / max); return only(out, (() => { let i = 0; return () => i++ % step === 0; })()); };
  // the head of a long bone at the end that `score` finds least: the middle of what lies within `cap` metres of that end
  const end = (B: Float32Array, dir: Vec3, cap: number): Vec3 | null => { if (B.length < 9) return null; const e = least(B, (x, y, z) => -(x * dir[0] + y * dir[1] + z * dir[2])), k = e[0] * dir[0] + e[1] * dir[1] + e[2] * dir[2]; return centroid(only(B, (x, y, z) => x * dir[0] + y * dir[1] + z * dir[2] > k - cap)); };
  const FWD: Vec3 = [0, 0, 1], DN: Vec3 = [0, -1, 0];
  const m1 = end(P('First metatarsal bone'), FWD, 0.015), m5 = end(P('Fifth metatarsal bone'), FWD, 0.015);
  const heel = S.foot.length >= 9 ? least(S.foot, (_x, _y, z) => z) : S.ankle, toe = S.foot.length >= 9 ? least(S.foot, (_x, _y, z) => -z) : add(S.ankle, [0, -0.05, 0.15]);
  const fwd = unit([toe[0] - heel[0], 0, toe[2] - heel[2]]);
  const mtp: Line = m1 && m5 ? { c: mid(m1, m5), axis: unit(mul(sub(m5, m1), -s)) } : { c: add(S.ankle, mul(fwd, 0.13)), axis: [-1, 0, 0] };
  const h2 = end(P('Second metacarpal bone'), DN, 0.012), h5 = end(P('Fifth metacarpal bone'), DN, 0.012);
  const p2 = end(P('Proximal phalanx of second finger of hand'), DN, 0.008), p5 = end(P('Proximal phalanx of fifth finger of hand'), DN, 0.008);
  const hand = unit(sub(S.tip, S.wrist));
  const mcp: Line = h2 && h5 ? { c: mid(h2, h5), axis: unit(mul(sub(h5, h2), s)) } : { c: add(S.wrist, mul(hand, 0.08)), axis: [-1, 0, 0] };
  const pip: Line = p2 && p5 ? { c: mid(p2, p5), axis: unit(mul(sub(p5, p2), s)) } : { c: add(S.wrist, mul(hand, 0.12)), axis: [-1, 0, 0] };
  const radius = P('Radius'), ulna = P('Ulna');
  const v = sub(S.elbow, S.shoulder), w = sub(S.wrist, S.elbow);
  const sag = (a: Vec3) => Math.atan2(a[2], -a[1]) / DEG;
  // the kneecap's path (on the patellar ligament's recorded footprints where they are loaded) and the elbow's axis
  const fo = P('Patellar ligament origin'), fi = P('Patellar ligament insertion'), femur = P('Femur'), tibia = P('Tibia'), pat = P('Patella');
  const patella = femur.length >= 9 && tibia.length >= 9 && pat.length >= 9 ? measurePatella(femur, tibia, pat, S.knee, fo.length >= 3 && fi.length >= 3 ? { origin: centroid(fo), insertion: centroid(fi) } : null) : null;
  const ea = measureElbowAxis(P('Humerus'), s, S.elbow, S.shoulder, S.wrist);
  return {
    S, sd, mtp, fwd, rear: cat(FOOT_REAR, 700), toes: cat(TOES, 300),
    radialHead: least(radius, (_x, y) => -y), ulnarHead: least(ulna, (_x, y) => y), mcp, pip,
    rest: { flex: sag(v), abd: Math.atan2(s * v[0], -v[1]) / DEG, elbow: sag(w) - sag(v) },
    patella, elbowAxis: { centre: ea.measured ? ea.centre : S.elbow, axis: ea.axis }, sex: ctx.sex,
  };
}

/** The trunk's two levels of the spine and the atlas, measured on this body: the middles of the vertebral bodies (the front part of each vertebra) either side of each level. Null if the spine is not loaded */
export interface TrunkGeo { low: Vec3; up: Vec3; atlas: Vec3 }
export function trunkGeo(ctx: BodyCtx): TrunkGeo | null {
  const body = (ref: string): Vec3 | null => { const V = ctx.points(ref); if (V.length < 9) return null; const b = bounds(V), cut = b.lo[2] + 0.65 * (b.hi[2] - b.lo[2]); return centroid(only(V, (_x, _y, z) => z >= cut)); };
  const l2 = body('Vertebra L2'), l3 = body('Vertebra L3'), t10 = body('Vertebra T10'), t11 = body('Vertebra T11'), atlas = ctx.points('Atlas (C1)');
  if (!l2 || !l3 || !t10 || !t11 || atlas.length < 9) return null;
  return { low: mid(l2, l3), up: mid(t10, t11), atlas: centroid(atlas) };
}

// ---------------------------------------------------------------- one stride as functions of the fraction of it
type Sex = keyof typeof FUKUCHI;
export type Speed = (typeof FUKUCHI)[Sex]['comfortable'];
const V = VAN_CRIEKINGE;
/** Each curve of the whole body (pelvis, thorax, head) is recorded for each side from its own heel strike, as "this side up" or "this side forwards". A rigid pelvis has its left side up when its right is down, so the curve of the right side over the right's stride is the mean of the right's and of the left's half a stride later, the left's with its sign turned (`odd`); a tilt, the same for both sides, is their plain mean. Done here so that a fixed difference between the sides (a marker placed a little off) cancels */
const sym = (c: number[], half: number, odd: boolean) => (u: number) => (at101(c, u) + (odd ? -1 : 1) * at101(c, u - half)) / 2;
/** the stride's angles (degrees) as functions of the fraction u of the stride from the right heel strike, and its events */
export interface Stride {
  /** hip as published (thigh against pelvis), the hip's flexion hinge (hip less the pelvis's mean tilt, the pelvis at rest being taken to stand at that mean), adduction, rotation (less its mean over the stride), knee, ankle, foot (recorded, against the floor) */
  hip(u: number): number; hipFlex(u: number): number; hipAdd(u: number): number; hipRot(u: number): number; knee(u: number): number; ankle(u: number): number; foot(u: number): number;
  /** the pelvis in the room, the right side's view: rotation (right side forwards +), obliquity (right side up +), tilt (anterior +, less its mean) */
  pelvisRot(u: number): number; pelvisObl(u: number): number; pelvisTilt(u: number): number;
  /** the trunk against the pelvis (thorax less pelvis, both recorded in the room in one group): rotation (right side forwards +), obliquity (right side up +); the head against the thorax: rotation, obliquity, tilt (forwards +, less its mean); the thorax in the room */
  trunkRot(u: number): number; trunkObl(u: number): number; headRot(u: number): number; headObl(u: number): number; headTilt(u: number): number; thoraxRot(u: number): number;
  /** the arm, recorded against the thorax: shoulder flexion and abduction, elbow flexion */
  shoulder(u: number): number; shoulderAbd(u: number): number; elbow(u: number): number;
  /** the ground reaction force under the right foot, in body weights: fore-aft (forwards +), vertical, side to side (towards the midline +) */
  grfAP(u: number): number; grfV(u: number): number; grfML(u: number): number;
  /** the events, fractions of the stride: toe off of this foot, toe off and heel strike of the other; foot flat and heel off; feet side by side; tibia vertical */
  toeOff: number; oppToeOff: number; oppHeelStrike: number; footFlat: number; heelOff: number; adjacent: number; tibiaVertical: number;
}
export function stride(d: Speed, L: Side): Stride {
  const c = (k: keyof Speed) => (u: number) => at101(d[k] as number[], u);
  const opp = d.oppHeelStrike[0], tiltMean = mean101(d.pelvis), rotMean = mean101(d.hipRot);
  const hip = c('hip'), knee = c('knee'), ankle = c('ankle'), foot = c('foot');
  const pelvisRot = sym(d.pelvisRot, opp, true), pelvisObl = sym(d.pelvisObl, opp, true), tilt = sym(d.pelvis, opp, false);
  // the upper body, recorded in the other group (from its own foot strike, which it keeps; its toe off is near this group's)
  const half = 0.5, vr = (k: keyof typeof V, odd: boolean) => sym(V[k] as number[], half, odd);
  const thRot = vr('thoraxRot', true), thObl = vr('thoraxObl', true), pvRot = vr('pelvisRot', true), pvObl = vr('pelvisObl', true);
  const hdRot = vr('headRot', true), hdObl = vr('headObl', true), hdTilt = vr('headTilt', false), thTilt = vr('thoraxTilt', false);
  const headTiltMean = (() => { let s = 0; for (let k = 0; k < 100; k++) s += hdTilt(k / 100) - thTilt(k / 100); return s / 100; })();
  const toeOff = d.toeOff[0], oppToeOff = d.oppToeOff[0], oppHeelStrike = opp;
  const first = (from: number, to: number, test: (u: number) => boolean) => { for (let k = 0; k <= 1000; k++) { const u = from + ((to - from) * k) / 1000; if (test(u)) return u; } return to; };
  const footFlat = first(0, oppHeelStrike, (u) => foot(u) < FOOT_LEVEL_DRAWN);
  const heelOff = first(footFlat, toeOff, (u) => foot(u) < -FOOT_LEVEL_DRAWN);
  // where each ankle is, front to back, for the pelvis held still: this body's thigh and shank, turned by the recorded angles
  const thigh = (u: number) => hip(u) - tilt(u);
  const thighLen = len(sub(L.knee, L.hip)), shankLen = len(sub(L.ankle, L.knee));
  const ahead = (u: number) => thighLen * Math.sin(thigh(u) * DEG) + shankLen * Math.sin((thigh(u) - knee(u)) * DEG);
  const adjacent = first(toeOff, 1, (u) => ahead(u) > ahead(u - oppHeelStrike));      // the swinging foot passes the standing one
  const tibiaVertical = first(adjacent, 1, (u) => thigh(u) - knee(u) > 0);             // the shank, leaning back through the swing, comes upright
  const bw = (k: keyof Speed) => (u: number) => at101(d[k] as number[], u) / G;
  return {
    hip, hipFlex: (u) => hip(u) - tiltMean, hipAdd: c('hipAdd'), hipRot: (u) => at101(d.hipRot, u) - rotMean, knee, ankle, foot,
    pelvisRot, pelvisObl, pelvisTilt: (u) => tilt(u) - tiltMean,
    trunkRot: (u) => thRot(u) - pvRot(u), trunkObl: (u) => thObl(u) - pvObl(u), thoraxRot: (u) => pelvisRot(u) + thRot(u) - pvRot(u),
    headRot: (u) => hdRot(u) - thRot(u), headObl: (u) => hdObl(u) - thObl(u), headTilt: (u) => hdTilt(u) - thTilt(u) - headTiltMean,
    shoulder: (u) => at101(V.shoulder, u), shoulderAbd: (u) => at101(V.shoulderAbd, u), elbow: (u) => at101(V.elbow, u),
    grfAP: bw('grfAP'), grfV: bw('grfV'), grfML: bw('grfML'),
    toeOff, oppToeOff, oppHeelStrike, footFlat, heelOff, adjacent, tibiaVertical,
  };
}

// ---------------------------------------------------------------- the chains of hinges
const X: Vec3 = [1, 0, 0], NX: Vec3 = [-1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], DOWN: Vec3 = [0, -1, 0];
/** a function of the fraction of the stride, as a curve over t (the caller's sampling: warp, shift, strides) */
export type Sampler = (f: (u: number) => number, shift?: number, n?: number) => Curve;
/** The whole body's turn with the pelvis, about the middle of the hip centres: tilt, then obliquity, then rotation (the recorded order of the angles), each in radians over t */
function rootAxes(g: Stride, at: Sampler) {
  return [
    { axis: X, curve: at((u) => g.pelvisTilt(u) * DEG) },            // anterior tilt: the top of the pelvis forwards
    { axis: Z, curve: at((u) => -g.pelvisObl(u) * DEG) },            // the right side up: a turn about the forward axis
    { axis: Y, curve: at((u) => g.pelvisRot(u) * DEG) },             // the right side forwards: a turn about the vertical
  ];
}
/** the trunk's four hinges (the lower level's rotation and obliquity, then the upper's): what the trunk part and both arms begin with */
function trunkHinges(T: TrunkGeo, g: Stride, at: Sampler) {
  const share = [LUMBAR_SHARE_DRAWN, 1 - LUMBAR_SHARE_DRAWN];
  return [T.low, T.up].flatMap((c, i) => [
    { name: i ? 'trunk turn, T10–T11' : 'trunk turn, L2–L3', centre: c, axis: Y, curve: at((u) => share[i] * g.trunkRot(u) * DEG) },
    { name: i ? 'trunk side bend, T10–T11' : 'trunk side bend, L2–L3', centre: c, axis: Z, curve: at((u) => -share[i] * g.trunkObl(u) * DEG) },
  ]);
}
/** The trunk above the waist, counter-rotating against the pelvis at two levels, and the head turning against it at the atlas so as to stay nearly still in the room. Listed after the arms (they carry what is theirs) */
export function trunkPart(T: TrunkGeo, g: Stride, at: Sampler): Limb {
  const h = trunkHinges(T, g, at);
  return {
    kind: 'part', side: 'r', reach: TRUNK_REACH,
    region: { at: T.low, dir: Y, from: -TRUNK_EASE_DRAWN, to: TRUNK_EASE_DRAWN, half: 0.5, band: 0.05 },
    hinges: [
      h[0], { ...h[1], along: Y, ...WHOLE },
      { ...h[2], along: Y, from: -TRUNK_EASE_DRAWN, to: TRUNK_EASE_DRAWN }, { ...h[3], along: Y, from: -TRUNK_EASE_DRAWN, to: TRUNK_EASE_DRAWN },
      { name: 'head turn', centre: T.atlas, axis: Y, curve: at((u) => g.headRot(u) * DEG), along: Y, ...HEAD_EASE_DRAWN },
      { name: 'head side tilt', centre: T.atlas, axis: Z, curve: at((u) => -g.headObl(u) * DEG), along: Y, ...HEAD_EASE_DRAWN },
      { name: 'head nod', centre: T.atlas, axis: X, curve: at((u) => g.headTilt(u) * DEG), along: Y, ...HEAD_EASE_DRAWN },
    ],
    bones: [{ parts: TRUNK_LOW, depth: 2 }, { parts: TRUNK_UP, depth: 4 }, { parts: HEAD_BONES, depth: 7 }],
  };
}
/** The angle of the toes' joints (metatarsophalangeal) over the stride, degrees, worked out so that the toes stay flat on the floor from heel off to toe off while the rest of the foot pitches up behind them, and ease back in early swing. `pitch` is the foot's pitch in the room (toes up +) from the chain */
function toeCurve(g: Stride, pitch: (u: number) => number) {
  const atOff = Math.max(0, -pitch(g.toeOff));
  return (u: number) => { u = wrap(u); if (u >= g.heelOff && u <= g.toeOff) return Math.max(0, -pitch(u)); if (u > g.toeOff) return atOff * (1 - smooth((u - g.toeOff) / TOE_BACK_DRAWN)); return 0; };
}
/** The leg's hinges at the fraction u (degrees), outermost first: hip flexion, adduction, rotation, knee, the tibia's turn that goes with the knee's flexion (screw-home, ./patella.ts), ankle, toes */
export function legHinges(G0: LimbGeo) {
  const S = G0.S, s = S.s, thigh = unit(sub(S.knee, S.hip));
  return [
    { name: 'hip flexion', centre: S.hip, axis: NX },
    { name: 'hip adduction', centre: S.hip, axis: [0, 0, -s] as Vec3, along: thigh, ...WHOLE },
    { name: 'hip rotation', centre: S.hip, axis: mul(thigh, s), along: thigh, ...WHOLE },
    { name: 'knee', centre: S.knee, axis: X, along: DOWN, from: -KNEE_EASE_DRAWN, to: KNEE_EASE_DRAWN },
    { name: 'tibial rotation', centre: [S.knee[0] - s * MEDIAL_PIVOT_DRAWN, S.knee[1], S.knee[2]] as Vec3, axis: [0, -s, 0] as Vec3, along: DOWN, from: -KNEE_EASE_DRAWN, to: KNEE_EASE_DRAWN },
    { name: 'ankle', centre: S.ankle, axis: NX, along: DOWN, from: -ANKLE_EASE_DRAWN, to: ANKLE_EASE_DRAWN },
    { name: 'toes', centre: G0.mtp.c, axis: G0.mtp.axis, along: G0.fwd, ...TOE_EASE_DRAWN, below: S.ankle[1] + TOE_CAP_DRAWN },
  ];
}
/** the leg's angles (degrees) over the stride: the recorded ones, and the tibia's rotation worked out from the recorded knee flexion (LESZKO, ./patella.ts) */
const legAngles = (g: Stride, toe: (u: number) => number, sex: 'm' | 'f') => [g.hipFlex, g.hipAdd, g.hipRot, g.knee, (u: number) => tibialRotation(g.knee(u), sex), g.ankle, toe];
/** A leg: its six hinges with their curves (the left leg half a stride later: `shift`) */
export function leg(G0: LimbGeo, g: Stride, toe: (u: number) => number, at: Sampler, shift: number): Limb {
  const sd = G0.sd, f = legAngles(g, toe, G0.sex), hinges = legHinges(G0).map((h, k) => ({ ...h, curve: at((u) => f[k](u) * DEG, shift) }));
  // the kneecap: carried by the thigh, tilting two thirds as far as the knee bends and gliding on the femur (./patella.ts), not welded to the tibia
  const pc = G0.patella ? patellaCurves(G0.patella, hinges[3].curve.map((v) => Math.max(0, v))) : null;
  const kneecap = G0.patella && pc ? { parts: [`Patella@${sd}`], depth: 3, turn: { centre: G0.patella.middle, axis: X, curve: pc.turn, shift: pc.shift } } : { parts: [`Patella@${sd}`], depth: 5 };
  return {
    kind: 'leg', side: sd, skin: LEG_SKIN(sd),
    groin: { at: G0.S.hip, dir: unit([G0.S.s * GROIN_DRAWN.out, -1, 0]), from: GROIN_DRAWN.from, to: GROIN_DRAWN.to },
    hinges,
    bones: [{ parts: [`Femur@${sd}`], depth: 3 }, { parts: ['Tibia', 'Fibula'].map((b) => `${b}@${sd}`), depth: 5 }, kneecap, { parts: TOES.map((b) => `${b}@${sd}`), depth: 7 }, { parts: [`Bones of foot.g@${sd}`], depth: 6 }],
  };
}
/** An arm: the trunk's four hinges (if the trunk turns), then shoulder flexion and abduction (recorded, less this atlas's rest pose), elbow, the forearm held at mid-position, and the relaxed fingers */
export function arm(G0: LimbGeo, g: Stride, at: Sampler, shift: number, T: TrunkGeo | null): Limb {
  const S = G0.S, s = S.s, sd = G0.sd, upper = unit(sub(S.elbow, S.shoulder)), fore = unit(sub(S.wrist, S.elbow)), hand = unit(sub(S.tip, S.wrist)), r = G0.rest;
  // the trunk's turn, as the right side sees it: the left arm reads the same trunk at the same moment (it is one trunk), so it is sampled without the shift
  const inh = T ? trunkHinges(T, g, at).map((h, k) => (k ? { ...h, along: Y, ...WHOLE } : h)) : [];
  const own = [
    { name: 'shoulder flexion', centre: S.shoulder, axis: NX, curve: at((u) => (g.shoulder(u) - r.flex) * DEG, shift) },
    { name: 'shoulder abduction', centre: S.shoulder, axis: [0, 0, s] as Vec3, curve: at((u) => (g.shoulderAbd(u) - r.abd) * DEG, shift), along: upper, ...WHOLE },
    { name: 'elbow', centre: G0.elbowAxis.centre, axis: G0.elbowAxis.axis, curve: at((u) => (g.elbow(u) - r.elbow) * DEG, shift), along: fore, from: -ELBOW_EASE_DRAWN, to: ELBOW_EASE_DRAWN },   // (the oblique axis through the trochlea and the capitulum: ./patella.ts)
    { name: 'forearm pronation', centre: G0.radialHead, axis: mul(unit(sub(G0.ulnarHead, G0.radialHead)), s), curve: [PRONATION_DRAWN * DEG, PRONATION_DRAWN * DEG], along: fore, from: 0.01, to: PRO_TWIST_DRAWN * len(sub(S.wrist, G0.radialHead)) },
    { name: 'knuckles', centre: G0.mcp.c, axis: G0.mcp.axis, curve: [MCP_DRAWN * DEG, MCP_DRAWN * DEG], along: hand, from: -FINGER_EASE_DRAWN, to: FINGER_EASE_DRAWN },
    { name: 'finger joints', centre: G0.pip.c, axis: G0.pip.axis, curve: [PIP_DRAWN * DEG, PIP_DRAWN * DEG], along: hand, from: -FINGER_EASE_DRAWN, to: FINGER_EASE_DRAWN },
  ];
  if (inh.length) own[0] = { ...own[0], along: upper, ...WHOLE } as typeof own[0];   // (after the trunk's hinges the shoulder carries the whole arm too)
  const n = inh.length;
  return {
    kind: 'arm', side: sd, line: [S.shoulder, S.elbow, S.wrist, S.tip], inner: ARM_REACH.inner, outer: ARM_REACH.outer, depth: ARM_REACH.depth, skin: [`Regions of upper limb.g@${sd}`], inherit: n, folds: ARMPIT(sd),
    hinges: [...inh, ...own],
    bones: [{ parts: [`Humerus@${sd}`], depth: n + 2 }, { parts: [`Ulna@${sd}`], depth: n + 3 }, { parts: HAND_DISTAL.map((b) => `${b}@${sd}`), depth: n + 6 }, { parts: HAND_PROXIMAL.map((b) => `${b}@${sd}`), depth: n + 5 }, { parts: [`Radius@${sd}`, ...HAND_PALM.map((b) => `${b}@${sd}`)], depth: n + 4 }],
  };
}

// ---------------------------------------------------------------- the whole body over the stride: where the feet are, the lift, the sway, the force
/** The body as walking moves it, worked out for this body at the fraction u of the stride: the pelvis's turn, the legs' chains, the lift and sway, where each foot meets the floor */
export interface Walker {
  g: Stride; d: Speed;
  geo: { l: LimbGeo; r: LimbGeo; trunk: TrunkGeo | null; hips: Vec3; floor: number };
  toe: (u: number) => number;
  /** the body raised (+) and moved to its left (+), metres */
  lift(u: number): number; sway(u: number): number;
  /** a point of the body as it stands, where the pelvis's turn and the lift and sway put it in the room (not the legs' hinges) */
  root(p: Vec3, u: number): Vec3;
  /** and back: a point of the room into the body as it stands */
  unroot(p: Vec3, u: number): Vec3;
  /** where a foot bears on the floor: the middle of its points within CONTACT_M_DRAWN of its own lowest point, in the body as it stands (a foot that carries weight is taken to touch where it is lowest, though the mean angles may hold it a few millimetres above the floor) */
  contact(sd: 'l' | 'r', u: number): Vec3 | null;
  /** the most that the higher of two weight-bearing feet stands above the floor in double support, metres */
  hover(): number;
  /** the foot's points, in the room */
  footAt(sd: 'l' | 'r', u: number): { rear: Vec3[]; toes: Vec3[] };
}
export function walker(ctx: BodyCtx, speed: 'comfortable' | 'fast'): Walker | null {
  const L = side(ctx, 'l'), R = side(ctx, 'r');
  if (!L || !R) return null;
  const d = FUKUCHI[ctx.sex === 'f' ? 'f' : 'm'][speed], g = stride(d, L), opp = g.oppHeelStrike;
  const gl = limbGeo(ctx, L), gr = limbGeo(ctx, R), trunk = trunkGeo(ctx), hips = mid(L.hip, R.hip);
  const floor = Math.min(bounds(L.foot).lo[1], bounds(R.foot).lo[1]);
  const hinges = { l: legHinges(gl), r: legHinges(gr) };
  // the root's turn without lift and sway
  const turnRoot = (p: Vec3, u: number) => { p = turn(p, hips, Y, g.pelvisRot(u) * DEG); p = turn(p, hips, Z, -g.pelvisObl(u) * DEG); return turn(p, hips, X, g.pelvisTilt(u) * DEG); };
  const unturnRoot = (p: Vec3, u: number) => { p = turn(p, hips, X, -g.pelvisTilt(u) * DEG); p = turn(p, hips, Z, g.pelvisObl(u) * DEG); return turn(p, hips, Y, -g.pelvisRot(u) * DEG); };
  // a foot's points through its leg's chain (at the leg's own fraction of the stride) and the root's turn
  const chain = (sd: 'l' | 'r', P: Float32Array, u: number, toe: number | null) => {
  const v = sd === 'r' ? u : u - opp, H = hinges[sd], a = [g.hipFlex(v), g.hipAdd(v), g.hipRot(v), g.knee(v), tibialRotation(g.knee(v), ctx.sex), g.ankle(v), toe ?? 0].map((x) => x * DEG), out: Vec3[] = [];
    for (let i = 0; i < P.length; i += 3) {
      let p: Vec3 = [P[i], P[i + 1], P[i + 2]];
      for (let k = toe === null ? 5 : 6; k >= 0; k--) p = turn(p, H[k].centre, H[k].axis as Vec3, a[k]);
      out.push(turnRoot(p, u));
    }
    return out;
  };
  // the foot's pitch in the room, from the chain (toes up +): the line from the heel to the toes' hinge, turned
  const pitchOf = (sd: 'l' | 'r', u: number) => { const G0 = sd === 'l' ? gl : gr, heel = least(G0.rear, (_x, _y, z) => z), P = chain(sd, Float32Array.from([...heel, ...G0.mtp.c]), u, null), v0 = sub(G0.mtp.c, heel), v1 = sub(P[1], P[0]); return (Math.atan2(v1[1], Math.hypot(v1[0], v1[2])) - Math.atan2(v0[1], Math.hypot(v0[0], v0[2]))) / DEG; };
  const toe = toeCurve(g, (u) => pitchOf('r', u));
  const feet = (sd: 'l' | 'r', u: number) => { const G0 = sd === 'l' ? gl : gr, v = sd === 'r' ? u : u - opp; return { rear: chain(sd, G0.rear, u, null), toes: chain(sd, G0.toes, u, toe(v)) }; };
  // sampled once over the stride: the lowest point of each foot (the lift) and where the weight-bearing foot touches (the sway)
  const NS = 200, lowS = new Float64Array(NS), swayS = new Float64Array(NS), feetS: { l: { rear: Vec3[]; toes: Vec3[] }; r: { rear: Vec3[]; toes: Vec3[] } }[] = [];
  for (let k = 0; k < NS; k++) {
    const u = k / NS, f = { l: feet('l', u), r: feet('r', u) }; feetS.push(f);
    let low = Infinity; for (const sd of ['l', 'r'] as const) for (const p of [...f[sd].rear, ...f[sd].toes]) low = Math.min(low, p[1]);
    lowS[k] = floor - low;
  }
  const lerp = (A: Float64Array, u: number) => { const x = wrap(u) * NS, i = Math.floor(x) % NS, j = (i + 1) % NS, e = x - Math.floor(x); return A[i] + (A[j] - A[i]) * e; };
  const touching = (pts: Vec3[], lift: number) => { const q = pts.filter((p) => p[1] + lift < floor + CONTACT_M_DRAWN); return q.length ? q.reduce((a, p) => add(a, mul(p, 1 / q.length)), [0, 0, 0] as Vec3) : null; };
  // the sway: the body moved sideways so that the feet that carry the weight (each by its share of the vertical force) keep their side-to-side place (the middle of the foot behind the toes)
  const midX = (pts: Vec3[]) => pts.reduce((a, p) => a + p[0], 0) / (pts.length || 1);
  const rest = { l: centroid(gl.rear)[0], r: centroid(gr.rear)[0] };
  for (let k = 0; k < NS; k++) {
    const u = k / NS, f = feetS[k], wR = Math.max(0, g.grfV(u)), wL = Math.max(0, g.grfV(u - opp));
    swayS[k] = wR + wL > 0 ? (wR * (rest.r - midX(f.r.rear)) + wL * (rest.l - midX(f.l.rear))) / (wR + wL) : 0;
  }
  const lift = (u: number) => lerp(lowS, u), sway = (u: number) => lerp(swayS, u);
  const shiftOf = (u: number): Vec3 => [sway(u), lift(u), 0];
  return {
    g, d, toe, lift, sway,
    geo: { l: gl, r: gr, trunk, hips, floor },
    root: (p, u) => add(turnRoot(p, u), shiftOf(u)),
    unroot: (p, u) => unturnRoot(sub(p, shiftOf(u)), u),
    contact: (sd, u) => { const f = feet(sd, u), all = [...f.rear, ...f.toes], low = Math.min(...all.map((p) => p[1])); return unturnRoot(touching(all, floor - low) ?? all[0], u); },
    hover: () => { let worst = 0; for (let k = 0; k < NS; k++) { const u = k / NS, f = feetS[k]; if (g.grfV(u) > 0.05 && g.grfV(u - opp) > 0.05) { const lo = (q: { rear: Vec3[]; toes: Vec3[] }) => Math.min(...[...q.rear, ...q.toes].map((p) => p[1])); worst = Math.max(worst, Math.abs(lo(f.l) - lo(f.r))); } } return worst; },
    footAt: (sd, u) => { const f = feet(sd, u), s = shiftOf(u); return { rear: f.rear.map((p) => add(p, s)), toes: f.toes.map((p) => add(p, s)) }; },
  };
}

/** The limbs track of walking for any motion: legs, arms (if their bones are loaded) and the trunk (if the spine is), with the pelvis's turn, the lift and the sway. `at` samples a function of the stride over the motion's t */
export function strideTracks(W: Walker, at: Sampler): LimbsTrack {
  const { g, geo } = W, opp = g.oppHeelStrike, T = geo.trunk;
  const limbs: Limb[] = [leg(geo.r, g, W.toe, at, 0), leg(geo.l, g, W.toe, at, opp), arm(geo.r, g, at, 0, T), arm(geo.l, g, at, opp, T)];
  // (the left arm's own hinges are half a stride later; the trunk's it begins with are the trunk's now: arm() does not shift them)
  if (T) limbs.push(trunkPart(T, g, at));
  return { kind: 'limbs', limbs, lift: at(W.lift, 0, 96), sway: at(W.sway, 0, 96), turn: { centre: geo.hips, axes: rootAxes(g, at) } };
}

/** The centre of mass over the stride, worked out from the recorded ground reaction force: the sum of both feet's force less the weight is the mass times the acceleration of the centre of mass; integrated twice over the stride (a cycle, so the mean of each integral is taken as zero) it gives the centre's excursion, metres: side to side (towards the body's left +), up, forwards (against a steady walk) */
export function comFromGrf(g: Stride, T: number) {
  const N = 400, opp = g.oppHeelStrike, dt = T / N;
  const integrate = (acc: (u: number) => number) => {
    const a = Array.from({ length: N }, (_, k) => acc(k / N)), am = a.reduce((x, y) => x + y, 0) / N;
    const v: number[] = [0]; for (let k = 1; k < N; k++) v.push(v[k - 1] + (a[k - 1] - am) * dt);
    const vm = v.reduce((x, y) => x + y, 0) / N, p: number[] = [0]; for (let k = 1; k < N; k++) p.push(p[k - 1] + (v[k - 1] - vm) * dt);
    const pm = p.reduce((x, y) => x + y, 0) / N; return { p: p.map((x) => x - pm), residual: am };
  };
  // (towards the midline: under the right foot towards the left, +x; under the left foot towards the right)
  const lat = integrate((u) => (g.grfML(u) - g.grfML(u - opp)) * G), up = integrate((u) => (g.grfV(u) + g.grfV(u - opp) - 1) * G), fwd = integrate((u) => (g.grfAP(u) + g.grfAP(u - opp)) * G);
  const read = (p: number[]) => (u: number) => { const x = wrap(u) * N, i = Math.floor(x) % N, j = (i + 1) % N; return p[i] + (p[j] - p[i]) * (x - Math.floor(x)); };
  return { lat: read(lat.p), up: read(up.p), fwd: read(fwd.p), residual: up.residual / G };
}

// ---------------------------------------------------------------- muscles
/** the seven muscles whose EMG was recorded, the meshes lit by each, and how each is named in the captions */
const MUSCLES: { key: 'TA' | 'GAS' | 'VL' | 'RF' | 'BF' | 'ST' | 'ERS'; parts: string[]; name: string }[] = [
  { key: 'TA', parts: ['Tibialis anterior muscle'], name: 'tibialis anterior' },
  { key: 'GAS', parts: ['Medial head of gastrocnemius', 'Lateral head of gastrocnemius'], name: 'gastrocnemius' },
  { key: 'VL', parts: ['Vastus lateralis muscle'], name: 'vastus lateralis (quadriceps)' },
  { key: 'RF', parts: ['Rectus femoris muscle'], name: 'rectus femoris' },
  { key: 'BF', parts: ['Long head of biceps femoris'], name: 'biceps femoris (hamstrings)' },
  { key: 'ST', parts: ['Semitendinosus muscle'], name: 'semitendinosus (hamstrings)' },
  // (the recording is of the erector spinae over the lumbar spine; the atlas's longissimus thoracis is the largest of its columns there, and the one lit: the shader has no slot left for the others)
  { key: 'ERS', parts: ['Longissimus thoracis muscle'], name: 'erector spinae' },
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
/** The calf's (gastrocnemius) recorded EMG over the stride, from its lowest (0) to its highest (1): for other motions (the lymph's muscle pump) */
export const calfLevel = (u: number) => level('GAS')(u);
/** The calf, lit by its recorded EMG, both sides (the left half a stride later): for other motions (the lymph's muscle pump) */
export function calfTracks(at: (f: (u: number) => number, shift?: number) => number[], opp: number): DeformTrack[] {
  const f = level('GAS'), out: DeformTrack[] = [];
  for (const [sd, shift] of [['r', 0], ['l', opp]] as const) {
    const colors = at((u) => LIT_MAX_DRAWN * Math.max(0, Math.min(1, f(u))), shift).map((a) => [...LIT_DRAWN, a] as [number, number, number, number]);
    for (const p of MUSCLES[1].parts) out.push({ kind: 'deform', part: `${p}@${sd}`, mode: 'colour', origin: [0, 0, 0], colors, glow: 0.3 });
  }
  return out;
}

// ---------------------------------------------------------------- building the states
const N = 128;
const fmt = (v: number, d = 0) => v.toFixed(d);
const pct = (u: number) => Math.round(u * 100);
const HIPCOL = '#e0a458', KNEECOL = '#7fc4ff', ANKLECOL = '#9ad17f', ADDCOL = '#d9c36a', SHCOL = '#e58ca0';
const EMGCOL: Record<string, string> = { TA: '#9ad17f', GAS: '#e0626b', VL: '#7fc4ff', HAM: '#e0a458', ERS: '#c9a3ff' };
const GRFCOL = { r: '#ffb15c', l: '#6fb6ff', ap: '#e8e8e8' };
/** the arrows (the force under each foot) and the dot (the centre of mass): colours. Drawn */
const ARROW_RGB: Vec3 = [1, 0.69, 0.26], COM_RGB: Vec3 = [0.35, 1, 0.75];

function build(ctx: BodyCtx): BodyState[] | null {
  const Wc = walker(ctx, 'comfortable'), Wf = walker(ctx, 'fast');
  if (!Wc || !Wf) return null;
  const { l: GL, r: GR, trunk } = Wc.geo, L = GL.S, R = GR.S;
  const female = ctx.sex === 'f', who = female ? 'women' : 'men', D = FUKUCHI[female ? 'f' : 'm'];
  const thighLen = (len(sub(L.knee, L.hip)) + len(sub(R.knee, R.hip))) / 2, shankLen = (len(sub(L.ankle, L.knee)) + len(sub(R.ankle, R.knee))) / 2;
  const measured = `Measured on this body: hip centres ${Math.round(len(sub(L.hip, R.hip)) * 1000)} mm apart, thigh (hip to knee centre) ${Math.round(thighLen * 1000)} mm, shank (knee to ankle) ${Math.round(shankLen * 1000)} mm${L.head.femur ? `, femoral heads ${Math.round(L.head.femur * 2000)} mm across` : ''}; the arm at rest ${fmt(GR.rest.flex)}° forwards, ${fmt(GR.rest.abd)}° out from the trunk, the elbow bent ${fmt(GR.rest.elbow)}° (taken off the recorded angles). The mean angles do not fit this body's legs exactly: in double support the higher of the two feet stands up to ${fmt(Wc.hover() * 1000)} mm above the floor.`;

  /**
   * One state: the walker `W`, with `warp` giving the fraction of the stride at each t (the identity for a real stride).
   * Everything is sampled over t.
   */
  const state = (key: string, name: string, W: Walker, o: { kind: Motion['kind']; span: string; scale: string; note: string; phases: (g: Stride, W: Walker) => MotionPhase[]; warp?: (g: Stride) => (t: number) => number; shown?: number; uneven?: boolean; xPhase?: number }): BodyState => {
    const g = W.g, d = W.d, warp = o.warp ? o.warp(g) : (t: number) => t, T = d.stride[0], opp = g.oppHeelStrike;
    const at: Sampler = (f, shift = 0, n = N) => sample((t) => f(warp(t) - shift), n);
    const tracks: Track[] = [strideTracks(W, at)];
    // ---- the recorded muscles, lit by their EMG (the left side's half a stride later: the two sides are taken to be alike)
    for (const m of MUSCLES) for (const [sd, shift] of [['r', 0], ['l', opp]] as const) {
      const f = level(m.key), colors = Array.from({ length: N }, (_, k) => [...LIT_DRAWN, LIT_MAX_DRAWN * Math.max(0, Math.min(1, f(warp(k / (N - 1)) - shift)))] as [number, number, number, number]);
      for (const part of m.parts) tracks.push({ kind: 'deform', part: `${part}@${sd}`, mode: 'colour', origin: [0, 0, 0], colors, glow: 0.3 } as DeformTrack);
    }
    // ---- the force under each foot, from where it touches, and the centre of mass worked out from the force (in the body as it stands: they ride with it)
    const NV = 160, com = comFromGrf(g, T), hipH = W.geo.hips[1] - W.geo.floor;
    let liftMean = 0, swayMean = 0; for (let k = 0; k < 100; k++) { liftMean += W.lift(k / 100) / 100; swayMean += W.sway(k / 100) / 100; }
    const comRest: Vec3 = [W.geo.hips[0] + swayMean, W.geo.hips[1] + V.comAbovePelvis * hipH + liftMean, W.geo.hips[2] + V.comAheadOfPelvis * hipH];
    const three = (f: (u: number) => Vec3): [Curve, Curve, Curve] => { const pts = Array.from({ length: NV }, (_, k) => f(warp(k / (NV - 1)))); return [0, 1, 2].map((a) => pts.map((p) => p[a])) as [Curve, Curve, Curve]; };
    const arrowOf = (sd: 'l' | 'r') => {
      const shift = sd === 'r' ? 0 : opp, s = sd === 'r' ? 1 : -1;               // (the force towards the midline: for the right foot, towards the body's left)
      let lastC: Vec3 = sd === 'r' ? GR.mtp.c : GL.mtp.c;
      const place = (u: number): Vec3 => { const c = W.contact(sd, u); if (c) lastC = c; return lastC; };
      const vec = (u: number): Vec3 => { const v = u - shift, k = GRF_M_PER_BW_DRAWN, F: Vec3 = [s * g.grfML(v) * k, g.grfV(v) * k, g.grfAP(v) * k]; return sub(W.unroot(add(F, W.root([0, 0, 0], u)), u), W.unroot(W.root([0, 0, 0], u), u)); };
      // (where it acts: from the first moment the foot carries weight, so that the place does not jump in from nowhere)
      return { at: three(place), vec: three(vec) };
    };
    tracks.push({ kind: 'vector', name: 'Ground reaction force (each foot)', color: ARROW_RGB, radius: 0.0045, least: GRF_LEAST_DRAWN * GRF_M_PER_BW_DRAWN, items: [arrowOf('r'), arrowOf('l')] } as VectorTrack);
    tracks.push({ kind: 'vector', name: 'Centre of mass (from the force)', color: COM_RGB, radius: 0.02, items: [{ at: three((u) => W.unroot(add(comRest, [com.lat(u), com.up(u), com.fwd(u)]), u)) }] } as VectorTrack);
    // ---- graphs
    const events = [{ x: g.oppToeOff, label: 'L off' }, { x: opp, label: 'L on' }, { x: g.toeOff, label: 'R off' }];
    const tOf = (u: number) => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (warp(m) < u) lo = m; else hi = m; } return (lo + hi) / 2; };
    const x = o.xPhase ? { label: 'Phase, each stretched alike', unit: '', min: 0, max: o.xPhase } : { label: 'Gait cycle', unit: '%', min: 0, max: 100 };
    const xs = (u: number) => +(o.xPhase ? tOf(u) * o.xPhase : u * 100).toFixed(2);
    const times = events.map((e) => ({ x: xs(e.x), label: e.label }));
    const NG = 240;
    const ham = (u: number) => (at101(envelope('BF'), u) + at101(envelope('ST'), u)) / 2;
    const grfMax = Math.max(1.3, ...Array.from({ length: 101 }, (_, k) => g.grfV(k / 100)));
    const traces: TraceTrack[] = [
      { kind: 'trace', title: 'Right leg', x, y: { label: 'angle', unit: '°', min: -20, max: 70 }, height: 116, times, marks: [{ y: 0, label: '' }],
        series: [{ name: 'Hip (flexion +)', color: HIPCOL, values: at(g.hip, 0, NG) }, { name: 'Knee (flexion +)', color: KNEECOL, values: at(g.knee, 0, NG) }, { name: 'Ankle (dorsiflexion +)', color: ANKLECOL, values: at(g.ankle, 0, NG) }, { name: 'Hip (adduction +)', color: ADDCOL, values: at(g.hipAdd, 0, NG) }] },
      { kind: 'trace', title: 'Ground reaction force', x, y: { label: 'body weights', unit: '', min: -0.3, max: +(Math.ceil(grfMax * 10) / 10).toFixed(1) }, height: 104, times, marks: [{ y: 1, label: 'body weight' }, { y: 0, label: '' }],
        series: [{ name: 'Right foot, vertical', color: GRFCOL.r, values: at(g.grfV, 0, NG) }, { name: 'Left foot, vertical', color: GRFCOL.l, values: at(g.grfV, opp, NG) }, { name: 'Right foot, fore-aft (forwards +)', color: GRFCOL.ap, values: at(g.grfAP, 0, NG) }] },
      { kind: 'trace', title: 'Recorded EMG (right side)', x, y: { label: 'share of each muscle\'s maximum', unit: '', min: 0, max: 0.7 }, height: 96, times,
        series: [{ name: 'Tibialis anterior', color: EMGCOL.TA, values: at((u) => at101(envelope('TA'), u), 0, NG) }, { name: 'Gastrocnemius', color: EMGCOL.GAS, values: at((u) => at101(envelope('GAS'), u), 0, NG) }, { name: 'Vastus lateralis', color: EMGCOL.VL, values: at((u) => at101(envelope('VL'), u), 0, NG) }, { name: 'Hamstrings (BF, ST)', color: EMGCOL.HAM, values: at(ham, 0, NG) }, { name: 'Erector spinae', color: EMGCOL.ERS, values: at((u) => at101(envelope('ERS'), u), 0, NG) }] },
      { kind: 'trace', title: 'Pelvis, trunk and arm, turning', x, y: { label: 'angle', unit: '°', min: -20, max: 12 }, height: 96, times, marks: [{ y: 0, label: '' }],
        series: [{ name: 'Pelvis rotation (right forwards +)', color: HIPCOL, values: at(g.pelvisRot, 0, NG) }, { name: 'Pelvis obliquity (right up +)', color: ADDCOL, values: at(g.pelvisObl, 0, NG) }, { name: 'Thorax rotation (right forwards +)', color: KNEECOL, values: at(g.thoraxRot, 0, NG) }, { name: 'Right shoulder (forwards +)', color: SHCOL, values: at(g.shoulder, 0, NG) }] },
    ];
    // (feet on the floor: counted a moment after each instant, finely sampled, so that a phase that begins at a toe off or a heel strike shows its own count)
    const onFloor = (u: number) => { u += 0.002; const r = wrap(u), l = wrap(u - opp); return (r < g.toeOff ? 1 : 0) + (l < g.toeOff ? 1 : 0); };
    const total = (u: number) => g.grfV(u) + g.grfV(u - opp);
    const peaks = grfPeaks(g);
    const range = (f: (u: number) => number) => { let lo = Infinity, hi = -Infinity; for (let k = 0; k < 200; k++) { const v = f(k / 200); lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
    const items: Readout[] = [
      { label: 'Cycle (right)', unit: '%', values: at((u) => wrap(u) * 100), digits: 0 },
      { label: 'Feet on floor', unit: '', values: at(onFloor, 0, 1024) },
      { label: 'Force on the floor', unit: '× weight', values: at(total, 0, 256), digits: 2 },
      { label: 'Hip', unit: '°', values: at(g.hip), sign: true }, { label: 'Knee', unit: '°', values: at(g.knee) }, { label: 'Ankle', unit: '°', values: at(g.ankle), sign: true },
      { label: 'Toes bent up', unit: '°', values: at(W.toe) },
      { label: 'Pelvis turned', unit: '°', values: at(g.pelvisRot), sign: true }, { label: 'Thorax turned', unit: '°', values: at(g.thoraxRot), sign: true },
      { label: 'COM height', unit: 'mm', values: at((u) => com.up(u) * 1000), sign: true },
      { label: 'Body raised', unit: 'mm', values: at((u) => (W.lift(u) - liftMean) * 1000), sign: true },
      { label: 'First peak', unit: '× weight', text: fmt(peaks.first, 2) }, { label: 'Mid-stance dip', unit: '× weight', text: fmt(peaks.dip, 2) }, { label: 'Second peak', unit: '× weight', text: fmt(peaks.second, 2) },
      { label: 'Stride', unit: 's', text: fmt(T, 2) }, { label: 'Cadence', unit: 'steps/min', text: fmt(120 / T) }, { label: 'Speed', unit: 'm/s', text: fmt(d.speed[0], 2) },
      { label: 'Stance', unit: '%', text: fmt(d.toeOff[0] * 100) }, { label: 'Double support', unit: '%', text: `${fmt(d.oppToeOff[0] * 100)} + ${fmt((d.toeOff[0] - d.oppHeelStrike[0]) * 100)}` },
      { label: 'COM rises', unit: 'mm', text: fmt(range(com.up) * 1000) }, { label: 'and sways', unit: 'mm', text: fmt(range(com.lat) * 1000) },
    ];
    tracks.push(...traces, { kind: 'readout', items, note: `Angles, forces, feet on the floor, stride, cadence, speed and the phases are the means of ${d.n} young ${who} (events: ${d.nEvents}, ${d.strides} strides; Fukuchi 2018). The trunk, head and arm (${V.nUpper} young adults, ${V.women} women and ${V.men} men) and the EMG (${V.nEmg.TA}) are another group's, at their preferred speed (Van Criekinge 2023). Worked out here: the centre of mass from the force (integrated twice: the mass times its acceleration is the force less the weight), the bend of the toes, and how far this body must come down and move sideways for its feet to stay on the floor ("Body raised", from its mean).` });
    const motion: Motion = { kind: o.kind, seconds: T, shown: o.shown ?? +(T * SLOW_DRAWN).toFixed(2), loop: true, span: o.span, note: o.note, scale: o.scale, uneven: o.uneven, phases: o.phases(g, W), tracks };
    return { key, name, motion };
  };

  // the eight phases of a stride, where each begins (as fractions of the stride)
  const cuts = (g: Stride) => [0, CONTACT_DRAWN, g.oppToeOff, g.heelOff, g.oppHeelStrike, g.toeOff, g.adjacent, g.tibiaVertical, 1];
  const SIDE_VIEW: Vec3 = [1, 0.12, 0.3];
  const phaseList = (g: Stride, W: Walker, extra: Partial<Record<number, string>> = {}): MotionPhase[] => {
    const d = W.d, c = cuts(g), u = (i: number) => c[i], more = (i: number) => (extra[i] ? ` ${extra[i]}` : '');
    const peak = (f: (u: number) => number, a: number, b: number, sign = 1) => { let best = -Infinity, at = a; for (let k = 0; k <= 200; k++) { const x = a + ((b - a) * k) / 200, v = sign * f(x); if (v > best) { best = v; at = x; } } return { v: sign * best, at }; };
    const kneeLoad = peak(g.knee, 0, g.oppHeelStrike), kneeSwing = peak(g.knee, g.toeOff, 1), hipExt = peak(g.hip, 0, 1, -1), hipFlex = peak(g.hip, g.toeOff, 1), ankleDorsi = peak(g.ankle, g.oppToeOff, g.toeOff), anklePlantar = peak(g.ankle, g.oppHeelStrike, 1, -1);
    const drop = peak(g.pelvisObl, g.oppToeOff, g.oppHeelStrike), add_ = peak(g.hipAdd, 0, g.oppHeelStrike), rotF = peak(g.pelvisRot, -0.1, 0.1), thx = peak((x) => -g.thoraxRot(x), -0.1, 0.25), toes = peak(W.toe, g.heelOff, g.toeOff);
    const pk = grfPeaks(g), com = comFromGrf(g, d.stride[0]), comTop = peak(com.up, g.oppToeOff, g.oppHeelStrike), comLow = peak(com.up, -0.08, 0.08, -1);
    const emg = (i: number) => { const l = active(c[i], c[i + 1]); return l.length ? ` Recorded EMG, most active now: ${l.join(', ')}.` : ' None of the seven recorded muscles is near its peak now.'; };
    const thighUp = peak((x) => -Math.abs(g.hip(x) - (g.pelvisTilt(x) + mean101(d.pelvis))), g.oppToeOff, g.oppHeelStrike).at;
    return [
      { at: 0, name: 'Initial contact (heel strike)', text: `The heel meets the floor: the stride of this (right) leg begins, and so does the first double support, both feet on the floor (${pct(d.oppToeOff[0])} % of the stride). The hip is flexed ${fmt(g.hip(0))}°, the knee nearly straight, the ankle near neutral. The dorsiflexors hold the foot up so that it lands heel first. The pelvis is turned ${fmt(rotF.v, 1)}° with this side forwards, the thorax the other way (${fmt(thx.v, 1)}°), and the centre of mass is at its lowest.${emg(0)}${more(0)}`, look: ['sys:skeletal'], from: SIDE_VIEW },
      { at: u(1), name: 'Loading response (to the other toe off)', text: `Body weight is taken onto this leg: the force under the foot rises to its first peak, ${fmt(pk.first, 2)} times body weight (the arrow), as the body's fall is stopped. The knee bends to ${fmt(kneeLoad.v)}° (at ${pct(kneeLoad.at)} %) as a shock absorber, held by the quadriceps contracting while they lengthen (eccentric). The foot is lowered to the floor, flat by ${pct(g.footFlat)} %, under the control of tibialis anterior, also eccentric: if it is weak the foot slaps down. Gluteus maximus steadies the hip. The other foot leaves the floor at ${pct(g.oppToeOff)} %: the end of double support.${emg(1)}${more(1)}` },
      { at: u(2), name: 'Mid-stance', text: `Single support: this leg alone carries the body, which vaults over the foot like an inverted pendulum (the thigh is upright at ${pct(thighUp)} %); the centre of mass is at its highest (${fmt((comTop.v - comLow.v) * 1000)} mm above its lowest, worked out from the force) and the force dips to ${fmt(pk.dip, 2)} times body weight. Gluteus medius on this side holds the pelvis: the swinging side drops only ${fmt(drop.v, 1)}° and the hip adducts ${fmt(add_.v, 1)}° (recorded); if it is weak the pelvis drops further on the swinging side (Trendelenburg sign), and when both sides are weak the gait waddles. The tibia rolls forward over the planted foot and the ankle dorsiflexes (reaching its most, ${fmt(ankleDorsi.v)}°, at ${pct(ankleDorsi.at)} %, in terminal stance), the roll braked by soleus and gastrocnemius lengthening under load.${emg(2)}${more(2)}` },
      { at: u(3), name: 'Terminal stance (heel off)', text: `The heel rises (from ${pct(g.heelOff)} %) and the body rolls over the forefoot: the toes stay on the floor and bend up at their joints with the metatarsals (to ${fmt(toes.v)}° here, worked out so that they stay flat), which winds the plantar fascia round the metatarsal heads and stiffens the arch (the windlass mechanism). The calf muscles, gastrocnemius and soleus, pulling on the calcaneal (Achilles) tendon, are at their most active: push-off, the force's second peak, ${fmt(pk.second, 2)} times body weight, now pushing forwards as well. The hip extends, reaching its most, ${fmt(-hipExt.v)}° of extension (thigh against pelvis), at ${pct(hipExt.at)} %, early in pre-swing. Ends when the other heel strikes, at ${pct(g.oppHeelStrike)} %.${emg(3)}${more(3)}` },
      { at: u(4), name: 'Pre-swing (toe off)', text: `The second double support: weight passes to the other leg, and the force under this foot falls away. The knee bends quickly and the ankle plantarflexes (most, ${fmt(-anklePlantar.v)}°, at ${pct(anklePlantar.at)} %) as the toes leave the floor at ${pct(g.toeOff)} %: stance is ${pct(d.toeOff[0])} % of the stride and swing ${100 - pct(d.toeOff[0])} % (textbooks: about ${TEXTBOOK.stance} and ${TEXTBOOK.swing} %, each double support ${TEXTBOOK.doubleEach[0]} to ${TEXTBOOK.doubleEach[1]} %). The hip flexors begin to swing the thigh forwards.${emg(4)}${more(4)}` },
      { at: u(5), name: 'Initial swing', text: `The foot is off the floor. The hip flexors (iliopsoas, helped by rectus femoris) swing the thigh forwards, and the knee bends to its most, ${fmt(kneeSwing.v)}° at ${pct(kneeSwing.at)} %, so that the toes clear the floor; tibialis anterior lifts the foot. Ends when this ankle passes the standing one (${pct(g.adjacent)} %, worked out from this body's thigh and shank: the toes pass sooner; textbooks put the feet side by side at about 73 %).${emg(5)}${more(5)}` },
      { at: u(6), name: 'Mid-swing', text: `The thigh keeps flexing (to ${fmt(hipFlex.v)}°) and the knee straightens, mostly by the leg's own momentum, like a pendulum. Tibialis anterior keeps the ankle at about neutral: if it is paralysed (a common fibular nerve injury) the foot drops, and the hip and knee are lifted higher to clear it, the steppage gait. Ends when the tibia is vertical (${pct(g.tibiaVertical)} %).${emg(6)}${more(6)}` },
      { at: u(7), name: 'Terminal swing', text: `The hamstrings contract while they lengthen, braking the swinging leg before the heel lands; the quadriceps straighten the knee and tibialis anterior sets the foot for heel strike. The arms swing opposite the legs throughout, the hands hanging with the palms towards the thighs: this arm is furthest forward as this leg is furthest back. The trunk turns against the pelvis, so that the shoulders turn the other way from the hips, and the head stays nearly still. The erector spinae fire around each heel strike, holding the trunk upright as it is jolted.${emg(7)}${more(7)}` },
    ];
  };
  const simplified = `Simplified: the knee is a fixed hinge with no femoral rollback and no sideways tilt; the tibia's internal rotation with flexion (the screw-home mechanism, read backwards) is worked out from the recorded knee angle (Leszko 2011 means), not recorded; the kneecap tilts two thirds as far as the knee bends (Hamai 2013) and glides on this femur's surface; the elbow bends about its oblique axis measured on this body; and the foot turns only at the ankle and the toes (no inversion or eversion); the trunk turns at two levels of the spine, the head at the atlas; the shoulder blade moves with the thorax; the left side copies the right half a stride later; the trunk, head, arms and EMG are another group's (mostly women), at its own speed, fitted to the stride by its fraction; the forearm's mid-position and the fingers' curl are drawn, not recorded; the body does not travel forwards (as on a treadmill). Bones turn whole; muscle, skin and everything soft follow by weights eased across each joint, so they stretch at the groin and fold behind the knee, may pass a little into one another there, and are not thickened as a muscle shortens; seven recorded muscles are lit (gluteus medius and maximus, iliopsoas and soleus were not recorded in these sets and stay unlit).`;
  const note = (lead: string, W: Walker) => `${lead} The shapes are the atlas's; the joint angles are the means of young adults walking (pelvis, hip, knee, ankle: ${W.d.n} young ${who}, Fukuchi 2018; trunk, head, shoulder and elbow: ${V.nUpper} young adults, Van Criekinge 2023), applied at joint centres measured on this body's bones. The arrows are the recorded ground reaction force under each foot (${fmt(GRF_M_PER_BW_DRAWN * 100)} cm for the body's weight), drawn from where this body's foot touches the floor; the green dot is the centre of mass, its rise, sway and surge worked out from that force, placed at the recorded mean height above the hips (Van Criekinge). The lit muscles show their recorded EMG (${V.nEmg.TA} people, Van Criekinge 2023), each on its own scale, brighter for more. ${measured} ${simplified}`;
  const scaleText = (d: Speed) => `The stride time is the participants' mean (${fmt(d.stride[0], 2)} ± ${fmt(d.stride[1], 2)} s). The trunk, head and arm angles and the EMG were recorded in another group at its preferred speed (toe off at about 60 %) and are fitted to this stride by its fraction, not its seconds.`;

  const pc = D.comfortable, pf = D.fast;
  // ---- 01 comfortable speed
  const walk = state('walk', 'Normal walking', Wc, { kind: 'computed', span: `One stride at comfortable speed (${fmt(pc.speed[0], 2)} m/s)`,
    scale: scaleText(pc), note: note('Computed from recorded data, not recorded on this body.', Wc), phases: (g, W) => phaseList(g, W) });
  // ---- 02 fast
  const fast = state('fast', 'Fast walking', Wf, { kind: 'computed', span: `One stride at fast speed (${fmt(pf.speed[0], 2)} m/s)`,
    scale: scaleText(pf), note: note('Computed from recorded data, not recorded on this body.', Wf),
    phases: (g, W) => phaseList(g, W, {
      0: `Faster walking takes longer and quicker steps: ${fmt(120 / pf.stride[0])} steps a minute here against ${fmt(120 / pc.stride[0])} at comfortable speed, at ${fmt(pf.speed[0], 2)} m/s against ${fmt(pc.speed[0], 2)}; the pelvis turns and drops more, and the force peaks higher (${fmt(grfPeaks(Wf.g).first, 2)} against ${fmt(grfPeaks(Wc.g).first, 2)} times body weight).`,
      4: `Each double support is shorter than at comfortable speed (${pct(pf.oppToeOff[0])} % and ${pct(pf.toeOff[0] - pf.oppHeelStrike[0])} % of the stride, against ${pct(pc.oppToeOff[0])} % and ${pct(pc.toeOff[0] - pc.oppHeelStrike[0])} %); in running it disappears, and both feet are off the ground at once.`,
    }) });
  // ---- 03 phase by phase: the comfortable stride with each of the eight phases stretched to the same time
  const c0 = cuts(Wc.g), np = c0.length - 1, dur = (i: number) => Math.round((c0[i + 1] - c0[i]) * pc.stride[0] * 1000);
  const phases = state('phases', 'Phase by phase', Wc, { kind: 'computed', span: 'One stride at comfortable speed, phase by phase', uneven: true, shown: PHASE_SHOWN_DRAWN * np, xPhase: np,
    warp: (g) => { const c = cuts(g); return (t: number) => { const i = Math.min(np - 1, Math.floor(t * np)), f = t * np - i; return c[i] + (c[i + 1] - c[i]) * f; }; },
    scale: `Each phase is shown for ${PHASE_SHOWN_DRAWN} s whatever its length in life: ${['initial contact', 'loading response', 'mid-stance', 'terminal stance', 'pre-swing', 'initial swing', 'mid-swing', 'terminal swing'].map((n, i) => `${n} ${dur(i)} ms`).join(', ')}. ${scaleText(pc)}`,
    note: note('Computed from recorded data, not recorded on this body.', Wc), phases: (g, W) => phaseList(g, W).map((p, i) => ({ ...p, at: i / np })) });

  return [walk, fast, phases];
}

/** The vertical force under one foot: its first peak (loading response), the dip (mid-stance) and the second peak (push-off), in body weights */
export function grfPeaks(g: Stride) {
  let first = 0, second = 0, dip = Infinity; const half = g.oppHeelStrike / 2;
  for (let k = 0; k <= 400; k++) { const u = (k / 400) * g.toeOff, v = g.grfV(u); if (u < half) first = Math.max(first, v); else second = Math.max(second, v); }
  const a = half * 0.5, b = half * 1.5;
  for (let k = 0; k <= 200; k++) dip = Math.min(dip, g.grfV(a + ((b - a) * k) / 200));
  return { first, second, dip };
}

export const gait: BodyMotion = {
  key: 'gait', title: 'Walking',
  study: ['muscular', 'skeletal'], organs: ['Knee joint'],   // (the Skin view carries temperature regulation: thermo.ts)
  needs: ['Bones of free part of lower limb.g', 'Bones of free part of upper limb.g'],
  build,
};
