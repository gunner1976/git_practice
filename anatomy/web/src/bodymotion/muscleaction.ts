/**
 * A muscle's action, and a joint's range of motion, on the whole body. Choose a muscle (its card: "Show action"): it
 * glows gold and thickens as it shortens and moves its joint through the normal range, holds, and the joint comes back
 * (lowered by the same muscle lengthening, an eccentric contraction, where gravity opposed the lift; else by its antagonists);
 * the muscles that make the same movement glow green, those that make the opposite one (the antagonists) are
 * drawn blue as they are stretched. Or choose a joint: it is moved through each of its movements in turn, with the angle.
 *
 * What it is. The shapes are the atlas's. The end angles of each movement are the normal ranges of motion in
 * ./muscledata.ts (AAOS; cited there), applied at joint centres measured on this body's bones as walking measures them
 * (./gait.ts: the femoral and humeral heads by sphere fit, the epicondyles, the malleoli, the styloid processes), and at
 * the neck at the middle of the vertebral bodies. The way between the end angles, and the tempo, are drawn. What a
 * muscle does, its nerve, roots, origin and insertion are from the table in ./muscledata.ts.
 *
 * How it is moved: the `limbs` track (../player.ts). Each movement is one hinge with its own axis through the joint
 * centre: flexion about the body's side-to-side line, abduction about its front-to-back line, rotation about the line of
 * the bone; several hinges may share one centre (a ball joint). Bones are moved whole; everything soft follows by the
 * movement rig's weights. The neck is a `part`: what lies above the sixth cervical vertebra, within the neck's width,
 * and all of the head; its movement is shared out equally between two levels (the lower neck, C6 to C7, and the top,
 * at the atlas), a drawn split.
 *
 * How the muscle thickens: computed, roughly (`thicken`). Its two ends are taken as the ends of its mesh along its long
 * axis; the distance between them is followed as the joint turns (the end beyond the joint is turned with it). Its fleshy
 * belly is where the mesh is thick along that axis (the tendon, thin, is left out). The belly shortens by all of that change
 * (the tendon taken as not stretching) and, as the muscle works, by its fibres shortening against the tendon they stretch,
 * as ultrasound measures at a fixed joint angle (Kelp 2024), times the cosine of their pennation and how much of the belly
 * one fibre spans (Ward 2009, ./architecture.ts). Its volume kept, its cross-section grows as the belly shortens, the girth
 * kept between 0.88 and 1.3; a pennate muscle puts nearly all of that into its thickness, a fusiform one half. That is drawn
 * as a smooth swelling of each slice of the belly by its own girth (a `field`, which carries the skin over it out with it).
 */
import { sample, type Curve, type DeformTrack, type FieldTrack, type Hinge, type Limb, type LimbsTrack, type Motion, type MotionPhase, type Readout, type Track, type TraceTrack, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { ARMPIT, ARM_REACH, GROIN_DRAWN, LEG_SKIN, HAND_BONES, TOE_CAP_DRAWN, bounds, least, only, side as measureSide, type Side } from './gait.ts';
import { GLENOHUMERAL_SHARE, JOINT_ROM, MOVES, MUSCLES, moveOf, movesOf, type DofKey, type JointKey, type Move, type MuscleEntry } from './muscledata.ts';
import { exerciseStates, EXERCISES } from './exercise.ts';
import { carryingAngle, measureElbowAxis, measurePatella, patellaCurves, patellaTravel, tibialRotation, type PatellaPath } from './patella.ts';
import { archOf, type Build } from './architecture.ts';

// ---------------------------------------------------------------- drawing choices
/** where the joint eases from the part before it to the part after, metres either side of its centre (as walking: ./gait.ts) */
const KNEE_EASE_DRAWN = 0.045, ANKLE_EASE_DRAWN = 0.02, ELBOW_EASE_DRAWN = 0.035, WRIST_EASE_DRAWN = 0.015;
/** pronation twists the forearm: none at the head of the radius, all of it this share of the way down to the wrist and below. Drawn */
const TWIST_DRAWN = 0.8;
/** the neck: what belongs to it lies above the plane through the lower centre (eased from 10 mm below to 15 mm above), within 60 mm of the midline (eased over 20 mm) below the atlas, and all of the head above. Drawn */
const NECK_DRAWN = { from: -0.01, to: 0.015, half: 0.06, band: 0.02 };
/** the top level (at the atlas) eases its turn in from this far below its centre to as far above, metres, along the neck. Drawn: the
 *  mouth lies at the atlas's height, and an ease of 8 mm either side sheared the lips more than four times their length in a
 *  turn of the head (40 degrees at this level) */
const NECK_UP_EASE_DRAWN = 0.02;
/** share of each neck movement made at the lower level (the rest at the top). Drawn */
const NECK_LOW_SHARE_DRAWN = 0.5;
/** one repetition: getting ready, the contraction, the hold at the end of the range, the relaxation, back to rest; as fractions of the cycle. Drawn */
const KEYS_DRAWN = [0.14, 0.5, 0.6, 0.9];
/** how long one repetition takes in life (a slow, controlled movement), and how long it is shown. Drawn */
const REP_SECONDS_DRAWN = 3, REP_SHOWN_DRAWN = 8;
/** each movement of a range-of-motion state, in life and as shown. Drawn */
const ROM_SECONDS_DRAWN = 2, ROM_SHOWN_DRAWN = 4.5;
/** the colours laid over the muscles (all of them red): the one chosen gold (a little lit before it contracts, so that it can be found), the others that make the movement green, the antagonists blue. Drawn */
const PRIME_DRAWN: [number, number, number] = [1, 0.8, 0.12], SYN_DRAWN: [number, number, number] = [0.45, 0.95, 0.4], ANT_DRAWN: [number, number, number] = [0.2, 0.5, 1];
const PRIME_REST_DRAWN = 0.3, PRIME_MAX_DRAWN = 0.85, SYN_MAX_DRAWN = 0.55, ANT_MAX_DRAWN = 0.6, GLOW_DRAWN = 0.35;
/**
 * Lowering a limb against gravity is the same muscle working while it lengthens (eccentric). It is drawn at this share of
 * its brightness while lifting: for the same load a lengthening contraction needs less activation, "discharge rate is
 * systematically lower during lengthening actions" and spinal and corticospinal excitability are reduced (Duchateau and
 * Enoka 2016, J Exp Biol 219:197, abstract opened; https://doi.org/10.1242/jeb.123158). The share itself is drawn
 */
const ECCENTRIC_SHARE_DRAWN = 0.6;
/** after the limb is back, the eccentric glow fades to rest over this share of the cycle. Drawn */
const ECC_FADE_DRAWN = 0.05;
/**
 * The heel raise (plantarflexion standing on both feet): the toes' hinge, through the metatarsal heads, carries what lies
 * from 4 mm behind to 12 mm in front of it (as walking: ./gait.ts, TOE_EASE_DRAWN). The statics are the movement rig's
 * (../motion.ts, setHeelRaise): 70 kg on both feet, held still; the calcaneal tendon's insertion 30 mm above the lowest point
 * of the calcaneus at its back, and its line to a point 220 mm up the tibia and 20 mm behind it (where it leaves the calf
 * muscles). Those places are drawn there, the forces computed: tension = ground force x its lever arm / the tendon's lever arm.
 */
const HEEL_RIG_DRAWN = { talus: 0.6, ballY: 0.02, ballBack: 0.008 };
const HEEL_TOE_EASE_DRAWN = { from: -0.004, to: 0.012 }, HEEL_BODY_KG = 70, HEEL_TENDON_DRAWN = { up: 0.03, back: 0.003, calfUp: 0.22, calfBack: 0.02 };
const TOE_BONES = ['first', 'second', 'third', 'fourth', 'fifth'].flatMap((n) => [`Proximal phalanx of ${n} finger of foot`, ...(n === 'first' ? [] : [`Middle phalanx of ${n} finger of foot`]), `Distal phalanx of ${n} finger of foot`]);
/** the quadriceps, which pull on the kneecap */
const QUADRICEPS = /^(Rectus femoris|Vastus (lateralis|medialis|intermedius)) muscle$/;
/** the muscles that turn the shoulder blade upwards (lit with its turn when the arm is raised overhead) */
const BLADE_ROTATORS = ['serratus-anterior', 'trapezius'];
/** girth: kept between these (as the movement rig keeps it) */
const GIRTH_MIN = 0.88, GIRTH_MAX = 1.3;
/**
 * The bulge is not the same all round: the muscle's deep side lies on the bone and stays there, and the change in its
 * cross-section (its volume kept) is split between its thickness away from the bone and its width, by how it is built
 * (./architecture.ts). A fusiform muscle (long fibres, a round belly) swells evenly round its axis: half of the change (on a
 * log scale) each way, computed. A pennate muscle's fibres run between two aponeuroses, sheets of tendon that are stiff
 * along and across (so the belly hardly widens): nearly all of it goes into the distance between them, its thickness.
 * "Nearly all" is this share, drawn
 */
const FUSIFORM_THICK_SHARE = 0.5, PENNATE_THICK_SHARE_DRAWN = 0.9;
const THICK_SHARE: Record<Build, number> = { fusiform: FUSIFORM_THICK_SHARE, pennate: PENNATE_THICK_SHARE_DRAWN };
/**
 * Held at a fixed joint angle (isometric), the belly still shortens and thickens: its fibres shorten as they stretch the
 * tendon and the aponeuroses in series with them. Fascicle shortening measured by ultrasound in the triceps surae, ankle
 * fixed, knee extended, normalised to the resting fascicle length: −20.1 % at 30 % and −28.1 % at 60 % of the soleus's
 * maximum EMG (Kelp, Tucker, Hug and Dick 2024, J Exp Biol 227:jeb248118, PMC11658685, full text opened; the mean of the
 * three muscles). Activation is taken as that share of a maximal contraction (the app's glow is % MVIC)
 */
const ISO_SHORT_KELP = { at: [0.3, 0.6], short: [0.201, 0.281] };
/**
 * The way between: shortening that grows quickly at low activation and little more at high, as ultrasound measures of
 * contraction "changed markedly with contractions up to 30% MVC but changed little at higher levels" (Hodges, Pengel,
 * Herbert and Gandevia 2003, Muscle Nerve 27:682, https://doi.org/10.1002/mus.10375, abstract opened): s(a) = S·(1 − e^(−a/a0)),
 * S and a0 fitted here through Kelp's two points (S 0.33, a0 0.33; at full activation 0.32). The form is drawn, its constants computed
 */
const ISO_FIT = (() => { const [a1, a2] = ISO_SHORT_KELP.at, [s1, s2] = ISO_SHORT_KELP.short, x = s2 / s1 - 1; if (a2 !== 2 * a1) throw new Error('fit needs a2 = 2 a1'); const a0 = -a1 / Math.log(x); return { S: s1 / (1 - x), a0 }; })();
export const isoFibreShort = (a: number) => ISO_FIT.S * (1 - Math.exp(-Math.max(0, a) / ISO_FIT.a0));
/*
 * What that gives, checked against thickness measured at a fixed joint angle (not used in the sums): Ward's medial
 * gastrocnemius (./architecture.ts) thickens by about 1.5 % at 10 % activation and 5–6 % at full activation. Measured: under 2 % change in its
 * depth at 10 % activation (MRI; Wakeling et al. 2020, Front Physiol 11:813, PMC7487973, full text opened); 1.8 mm on 18.9 mm
 * (9.5 %) in a maximal double twitch, knee and ankle at 90° (Ryan, Stutzig, Helmer, Siebert and Wakeling 2021, Front Physiol
 * 11:601799, full text opened); no change in its thickness at maximal voluntary contraction, while the lateral gastrocnemius
 * and the soleus thickened by 36–47 % (Maganaris, Baltzopoulos and Sargeant 1998, J Physiol 512:603, abstract opened). So the
 * size is within what is measured, at its small end, and muscles differ more than this model does.
 */
/** a free limb moved at an even pace against its own weight: taken as this share of a maximal contraction for the muscle chosen (the glow's top). Drawn */
const ACTION_MVC_DRAWN = 0.3;
/** the heel raise lifts the body: the calf at this share of its maximum. Drawn (the exercise's heel raise has its own levels, drawn from the role: exercisedata.ts) */
const HEEL_MVC_DRAWN = 0.6;
/** where the belly is fleshy along its axis: where the mesh's girth (the 90th centile of its distance from the axis, in this many slices) is above this share of its largest; beyond that the tendon, which does not bulge. Computed on the mesh, the share drawn */
const SLICES_DRAWN = 20, FLESHY_DRAWN = 0.45;
/** the bulge fades to nothing over this share of the axis either side of each end of the fleshy belly. Drawn */
const FLESHY_EASE_DRAWN = 0.06;
/** a muscle more than this far from every bone line of the limbs (the trunk's) swells evenly round its axis, with no deep side kept on a bone. Drawn */
const OUT_REACH_DRAWN = 0.15;
/** the lattice of the thickening field: about this spacing, metres, and at most this many points a side. Drawn */
const FIELD_STEP_DRAWN = 0.012, FIELD_MAX_DIM = 36;
/** at most this many helpers (besides the other prime movers) and antagonists named and coloured (shader slots: 16 in all,
 *  two for the fields; the helpers are lit last, as the slots allow). Six: the heel raise has six helpers */
const MAX_SYN = 6, MAX_ANT = 5;

// ---------------------------------------------------------------- what is shown
export interface ActionTarget { muscle?: string; move?: string; joint?: JointKey; /** a whole-body exercise (./exercise.ts) */ exercise?: string; side: 'l' | 'r' }
let target: ActionTarget | null = null;
/** choose what the motion shows: a muscle (and which of its movements), or a joint's range of motion; null for nothing */
export function setActionTarget(t: ActionTarget | null) { target = t; }
export const actionTarget = () => target;

// ---------------------------------------------------------------- small helpers
const DEG = Math.PI / 180;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const smooth = (u: number) => { const x = Math.min(1, Math.max(0, u)); return x * x * (3 - 2 * x); };
/**
 * The way a joint goes from one angle to the next: the minimum-jerk profile, 10u^3 - 15u^4 + 6u^5. Flash and Hogan (1985,
 * J Neurosci 5:1688, PMC6565116; abstract opened) showed that voluntary point-to-point arm movements are those that make
 * the integrated squared jerk least, "unconstrained point-to-point motions are approximately straight with bell-shaped
 * tangential velocity profiles"; this quintic is that least for a movement that starts and ends at rest (worked out here,
 * for one joint's angle; their model is written for the hand in space). Computed
 */
export const mj = (u: number) => { const x = Math.min(1, Math.max(0, u)); return x * x * x * (10 - 15 * x + 6 * x * x); };
function turn(p: Vec3, c: Vec3, a: Vec3, angle: number): Vec3 {
  const v = sub(p, c), co = Math.cos(angle), si = Math.sin(angle), d = dot(a, v);
  const x: Vec3 = [a[1] * v[2] - a[2] * v[1], a[2] * v[0] - a[0] * v[2], a[0] * v[1] - a[1] * v[0]];
  return [c[0] + v[0] * co + x[0] * si + a[0] * d * (1 - co), c[1] + v[1] * co + x[1] * si + a[1] * d * (1 - co), c[2] + v[2] * co + x[2] * si + a[2] * d * (1 - co)];
}
function centroid(P: Float32Array): Vec3 { const c: Vec3 = [0, 0, 0], n = P.length / 3 || 1; for (let i = 0; i < P.length; i += 3) { c[0] += P[i]; c[1] += P[i + 1]; c[2] += P[i + 2]; } return [c[0] / n, c[1] / n, c[2] / n]; }
const other = (s: 'l' | 'r') => (s === 'l' ? 'r' : 'l');
const sideWord = (s: 'l' | 'r') => (s === 'l' ? 'left' : 'right');
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** a muscle's long axis: the ends of its points along their main direction (the mean of the last 3 % at each end), and its girth (the 90th centile of the distance from the axis) */
export function axisOf(P: Float32Array): { a: Vec3; b: Vec3; r: number } | null {
  const n = P.length / 3;
  if (n < 2) return null;
  const c = centroid(P), C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < P.length; i += 3) { const d = [P[i] - c[0], P[i + 1] - c[1], P[i + 2] - c[2]]; for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) C[x * 3 + y] += d[x] * d[y]; }
  let v: Vec3 = [0.3, 1, 0.2];
  for (let k = 0; k < 40; k++) v = unit([C[0] * v[0] + C[1] * v[1] + C[2] * v[2], C[3] * v[0] + C[4] * v[1] + C[5] * v[2], C[6] * v[0] + C[7] * v[1] + C[8] * v[2]]);
  const proj = new Float32Array(n);
  for (let i = 0; i < n; i++) proj[i] = (P[i * 3] - c[0]) * v[0] + (P[i * 3 + 1] - c[1]) * v[1] + (P[i * 3 + 2] - c[2]) * v[2];
  const sorted = Float32Array.from(proj).sort(), lo = sorted[Math.floor(n * 0.03)], hi = sorted[Math.min(n - 1, Math.ceil(n * 0.97) - 1)];
  const ea: Vec3 = [0, 0, 0], eb: Vec3 = [0, 0, 0]; let na = 0, nb = 0;
  for (let i = 0; i < n; i++) { const p: Vec3 = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; if (proj[i] <= lo) { ea[0] += p[0]; ea[1] += p[1]; ea[2] += p[2]; na++; } if (proj[i] >= hi) { eb[0] += p[0]; eb[1] += p[1]; eb[2] += p[2]; nb++; } }
  const a = mul(ea, 1 / (na || 1)), b = mul(eb, 1 / (nb || 1)), ax = unit(sub(b, a)), L = len(sub(b, a));
  if (L < 0.02) return null;
  const rs: number[] = [];
  for (let i = 0; i < n; i++) { const d = sub([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], a), t = dot(d, ax); if (t > 0 && t < L) rs.push(len(sub(d, mul(ax, t)))); }
  rs.sort((x, y) => x - y);
  return { a, b, r: Math.min(0.3 * L, rs.length ? rs[Math.floor(rs.length * 0.9)] : 0.02) };
}

// ---------------------------------------------------------------- the joints, measured on this body
export interface Geo {
  S: Side; sd: 'l' | 'r'; s: number; sex: 'm' | 'f';
  radialHead: Vec3; ulnarHead: Vec3; heel: Vec3; toe: Vec3;
  neck: { low: Vec3; up: Vec3 } | null;
  /** the elbow's oblique flexion axis through the trochlea and the capitulum (./patella.ts), and the carrying angle at rest, degrees */
  elbow: { centre: Vec3; axis: Vec3; measured: boolean; carrying: number };
  /** the kneecap's path in the femoral groove (./patella.ts), or null where the bones are not loaded */
  patella: PatellaPath | null;
  /** the shoulder girdle, measured on the clavicle and the scapula (as the movement rig sets it up: ../motion.ts) */
  girdle: { sc: Vec3; ac: Vec3; blade: Vec3; axis: Vec3; plane: { at: Vec3; dir: Vec3; d0: number }; low: number; top: number } | null;
  /** where the subtalar axis passes (through the sinus tarsi, below the middle of the talus) */
  subtalar: Vec3;
}
/** The ankle's two axes (van den Bogert, Smith and Nigg 1994, J Biomech 27:1477, abstract opened; as the movement rig, ../motion.ts): the talocrural axis, its lateral end 6.8 degrees back and 7.0 down; the subtalar axis rising 37.4 degrees and running 18.0 degrees medial of the foot's long axis */
const ANKLE_AXES_VDB = { talocruralBack: 6.8, talocruralDown: 7.0, subtalarRise: 37.4, subtalarMedial: 18.0 };
/** the subtalar axis passes this share of the talus's height up from its lowest point. Drawn (as the movement rig) */
const SUBTALAR_HEIGHT_DRAWN = 0.25;
/** The shoulder blade's upward turn: about a fixed axis set this many degrees forward of the front-to-back line (the chord of its curved path round the ribs), as the movement rig has it (../motion.ts). Drawn there */
const BLADE_AXIS_DRAWN = 50;
/** The blade lies on the back of the ribs in a plane about this many degrees forward of the frontal plane; what lies behind a plane so turned, just in front of the blade (by `margin`, to take the subscapularis), rides with it. Drawn.
 *  Its edges are eased outwards of the region that rides whole: over 100 mm in front of the plane, and over 160 mm below and
 *  above it and towards the midline (from 100 mm out to 60 mm past it). Over 15 to 50 mm, as before, the skin of the side of
 *  the chest and of the back below the blade, and the muscles that cross the plane (latissimus, pectoralis major), were
 *  sheared up to 14 times their length by the blade's 60 degrees. The thorax and what it holds no longer ride with the
 *  region at all (../player.ts: only what Limb.folds lists does) */
const BLADE_PLANE_DRAWN = { deg: 35, margin: 0.022, ease: 0.10, inner: -0.06, band: 0.16, below: 0.06, above: 0.07 };
/** Share of raising the arm that the shoulder blade makes: none over the first 30 degrees, then two fifths of the rest (2 of blade to every 3 at the shoulder joint), to 60 of 180 degrees: 2:1 of joint to blade over the whole movement, the classic rhythm (Inman 1944), as the movement rig has it (../motion.ts `girdleShare`) */
export const bladeShare = (raised: number) => Math.min(60, Math.max(0, (raised - 30) * 0.4));
export function geometry(ctx: BodyCtx, sd: 'l' | 'r'): Geo | null {
  const S = measureSide(ctx, sd);
  if (!S) return null;
  const P = (ref: string) => ctx.points(`${ref}@${sd}`);
  const radius = P('Radius'), ulna = P('Ulna'), foot = S.foot;
  if (radius.length < 9 || ulna.length < 9) return null;
  const radialHead = least(radius, (_x, y) => -y);
  const ulnarHead = least(ulna, (_x, y) => y);
  const heel = foot.length >= 9 ? least(foot, (_x, _y, z) => z) : S.ankle, toe = foot.length >= 9 ? least(foot, (_x, _y, z) => -z) : add(S.ankle, [0, -0.05, 0.15]);
  // the neck: the middle of the bodies of C6 and C7 (the front part of each vertebra), and the middle of the atlas
  const body = (ref: string) => { const V = ctx.points(ref); if (V.length < 9) return null; const b = bounds(V), cut = b.lo[2] + 0.65 * (b.hi[2] - b.lo[2]); const F: number[] = []; for (let i = 0; i < V.length; i += 3) if (V[i + 2] >= cut) F.push(V[i], V[i + 1], V[i + 2]); return centroid(Float32Array.from(F)); };
  const c6 = body('Vertebra C6'), c7 = body('Vertebra C7'), atlas = ctx.points('Atlas (C1)');
  const neck = c6 && c7 && atlas.length >= 9 ? { low: mid(c6, c7), up: centroid(atlas) } : null;
  const s = S.s;
  const ea = measureElbowAxis(P('Humerus'), s, S.elbow, S.shoulder, S.wrist);
  const elbow = { centre: ea.measured ? ea.centre : S.elbow, axis: ea.axis, measured: ea.measured, carrying: carryingAngle(S.shoulder, S.elbow, S.wrist) };
  const femur = P('Femur'), tibia = P('Tibia'), pat = P('Patella');
  // the patellar ligament's recorded footprints (on the kneecap, on the tibial tuberosity), where they are loaded
  const fo = P('Patellar ligament origin'), fi = P('Patellar ligament insertion');
  const patella = femur.length >= 9 && tibia.length >= 9 && pat.length >= 9 ? measurePatella(femur, tibia, pat, S.knee, fo.length >= 3 && fi.length >= 3 ? { origin: centroid(fo), insertion: centroid(fi) } : null) : null;
  // the girdle: the ends of the collar bone; the blade's centre midway between the acromioclavicular joint and the root of its spine
  let girdle: Geo['girdle'] = null;
  const clav = P('Clavicle'), scap = P('Scapula');
  if (clav.length >= 9 && scap.length >= 9) {
    const ac = least(clav, (x) => -x * s), sc = least(clav, (x) => x * s), sb = bounds(scap);
    const upper = only(scap, (_x, y) => y > sb.lo[1] + 0.7 * (sb.hi[1] - sb.lo[1]) && y < sb.lo[1] + 0.85 * (sb.hi[1] - sb.lo[1]));
    const root = upper.length >= 3 ? least(upper, (x) => x * s) : mid(ac, [s * 0.06, ac[1] - 0.05, ac[2]]);
    const blade = mid(ac, root), r = (side: 'l' | 'r') => (side === 'r' ? 1 : -1) * BLADE_AXIS_DRAWN * DEG;
    const a0: Vec3 = [0, 0, s], ang = r(sd), axis: Vec3 = [a0[0] * Math.cos(ang) + a0[2] * Math.sin(ang), 0, -a0[0] * Math.sin(ang) + a0[2] * Math.cos(ang)];
    const pa = BLADE_PLANE_DRAWN.deg * DEG, dir: Vec3 = [s * Math.sin(pa), 0, -Math.cos(pa)];
    // how far the blade's body (below its spine and the coracoid) reaches forwards along that plane's normal
    let d0 = Infinity; for (let i = 0; i < scap.length; i += 3) if (scap[i + 1] < ac[1] - 0.04) d0 = Math.min(d0, scap[i] * dir[0] + scap[i + 2] * dir[2]);
    girdle = { sc, ac, blade, axis, plane: { at: [0, 0, 0], dir, d0 }, low: sb.lo[1], top: ac[1] };
  }
  const talus = P('Talus'), tb = talus.length >= 9 ? bounds(talus) : null;
  const subtalar: Vec3 = tb ? [(tb.lo[0] + tb.hi[0]) / 2, tb.lo[1] + SUBTALAR_HEIGHT_DRAWN * (tb.hi[1] - tb.lo[1]), (tb.lo[2] + tb.hi[2]) / 2] : S.ankle;
  return { S, sd, s, sex: ctx.sex, radialHead, ulnarHead, heel, toe, neck, elbow, patella, girdle, subtalar };
}

/** which limb a degree of freedom belongs to, and its hinge (centre, axis, what it carries) on this body. `ref` is the side whose direction a neck movement counts as positive */
export type LimbKind = 'arm' | 'leg' | 'neck';
const LIMB_OF: Record<DofKey, LimbKind> = { 'sh.flex': 'arm', 'sh.abd': 'arm', 'sh.rot': 'arm', 'el.flex': 'arm', 'fa.pro': 'arm', 'wr.flex': 'arm', 'wr.dev': 'arm', 'hip.flex': 'leg', 'hip.abd': 'leg', 'hip.rot': 'leg', 'kn.flex': 'leg', 'an.df': 'leg', 'an.inv': 'leg', 'nk.flex': 'neck', 'nk.lat': 'neck', 'nk.rot': 'neck' };
const ARM_ORDER: DofKey[] = ['sh.flex', 'sh.abd', 'sh.rot', 'el.flex', 'fa.pro', 'wr.flex', 'wr.dev'];
const LEG_ORDER: DofKey[] = ['hip.flex', 'hip.abd', 'hip.rot', 'kn.flex', 'an.df', 'an.inv'];
const NECK_ORDER: DofKey[] = ['nk.flex', 'nk.lat', 'nk.rot'];
const X: Vec3 = [1, 0, 0], NX: Vec3 = [-1, 0, 0], DOWN: Vec3 = [0, -1, 0];
const WHOLE = { from: -1, to: -0.99 };
/** the tibia turns about a vertical line through its medial condyle (the medial pivot): this far medial of the knee's centre, metres. Drawn (the movement rig puts it a quarter of the tibia's width in) */
const MEDIAL_PIVOT_DRAWN = 0.019;
function hingeFor(dof: DofKey, g: Geo, curve: Curve, neckRef: number, level?: 'low' | 'up'): Hinge {
  const S = g.S, s = g.s, arm = unit(sub(S.elbow, S.shoulder)), fore = unit(sub(S.wrist, S.elbow)), hand = unit(sub(S.tip, S.wrist)), thigh = unit(sub(S.knee, S.hip));
  const h = (centre: Vec3, axis: Vec3, along?: Vec3, from?: number, to?: number): Hinge => ({ name: dof, centre, axis: unit(axis), curve, ...(along ? { along, from, to } : {}) });
  switch (dof) {
    case 'sh.flex': return h(S.shoulder, NX);
    case 'sh.abd': return h(S.shoulder, [0, 0, s], arm, WHOLE.from, WHOLE.to);
    case 'sh.rot': return h(S.shoulder, mul(arm, s), arm, WHOLE.from, WHOLE.to);
    case 'el.flex': return h(g.elbow.centre, g.elbow.axis, fore, -ELBOW_EASE_DRAWN, ELBOW_EASE_DRAWN);   // (oblique: the carrying angle)
    case 'fa.pro': return h(g.radialHead, mul(unit(sub(g.ulnarHead, g.radialHead)), s), fore, 0.01, TWIST_DRAWN * len(sub(S.wrist, g.radialHead)));
    case 'wr.flex': return h(S.wrist, NX, hand, -WRIST_EASE_DRAWN, WRIST_EASE_DRAWN);
    case 'wr.dev': return h(S.wrist, [0, 0, s], hand, -WRIST_EASE_DRAWN, WRIST_EASE_DRAWN);
    case 'hip.flex': return h(S.hip, NX);
    case 'hip.abd': return h(S.hip, [0, 0, s], thigh, WHOLE.from, WHOLE.to);
    case 'hip.rot': return h(S.hip, mul(thigh, s), thigh, WHOLE.from, WHOLE.to);
    case 'kn.flex': return h(S.knee, X, DOWN, -KNEE_EASE_DRAWN, KNEE_EASE_DRAWN);
    case 'an.df': { const r = (d: number) => Math.tan(d * DEG); return h(S.ankle, [-1, s * r(ANKLE_AXES_VDB.talocruralDown), s * r(ANKLE_AXES_VDB.talocruralBack)], DOWN, -ANKLE_EASE_DRAWN, ANKLE_EASE_DRAWN); }   // (the talocrural axis, oblique)
    case 'an.inv': {
      // the subtalar axis: forwards, medially and up; inversion is a positive turn for the right foot (mirrored for the left)
      const rise = ANKLE_AXES_VDB.subtalarRise * DEG, med = ANKLE_AXES_VDB.subtalarMedial * DEG, a: Vec3 = [-s * Math.sin(med) * Math.cos(rise), Math.sin(rise), Math.cos(med) * Math.cos(rise)];
      return h(g.subtalar, s < 0 ? a : mul(a, -1), DOWN, -0.012, 0.012);
    }
    default: {
      const n = g.neck!, axisUp = unit(sub(n.up, n.low)), c = level === 'up' ? n.up : n.low;
      const axis: Vec3 = dof === 'nk.flex' ? X : dof === 'nk.lat' ? [0, 0, -neckRef] : mul(axisUp, neckRef);
      return level === 'up' ? h(c, axis, axisUp, -NECK_UP_EASE_DRAWN, NECK_UP_EASE_DRAWN) : h(c, axis, axisUp, WHOLE.from, WHOLE.to);
    }
  }
}

/** the bones of each part of a limb, by side */
const ARM_BONES = (sd: string) => ({ humerus: [`Humerus@${sd}`], ulna: [`Ulna@${sd}`], radius: [`Radius@${sd}`], hand: HAND_BONES.map((b) => `${b}@${sd}`) });
const LEG_BONES = (sd: string) => ({ femur: [`Femur@${sd}`], shank: ['Tibia', 'Fibula'].map((b) => `${b}@${sd}`), patella: [`Patella@${sd}`], talus: [`Talus@${sd}`], foot: [`Bones of foot.g@${sd}`] });
const NECK_LOW_BONES = ['Axis (C2)', 'Vertebra C3', 'Vertebra C4', 'Vertebra C5', 'Vertebra C6', 'Hyoid bone'];
const NECK_UP_BONES = ['Atlas (C1)', 'Cranium.g', 'Auditory ossicles.g', 'Mandible', 'Teeth.g'];

/** what a limb needs besides its own hinges: the shoulder blade's upward turn over the cycle (radians), when the arm is raised; and the clavicle's track to go with it */
interface Extra { blade?: Curve }
/**
 * A chain of hinges for one limb, from the trunk outwards, with the curve of each degree of freedom it needs (radians over
 * the cycle). The knee carries the tibia's turn about its own axis that goes with flexion (./patella.ts, the screw-home
 * mechanism) and the kneecap glides round the femoral groove on its ligament; the elbow bends about its oblique axis; an
 * arm that is raised turns the shoulder blade first (and the shoulder joint then supplies only the rest of the angle).
 */
export function limbFor(kind: LimbKind, g: Geo, curves: Partial<Record<DofKey, Curve>>, neckRef: number, extra: Extra = {}): Limb {
  const zero = [0, 0];
  if (kind === 'neck') {
    const n = g.neck!, need = NECK_ORDER.filter((d) => curves[d]);
    const low = need.map((d) => hingeFor(d, g, curves[d]!.map((v) => v * NECK_LOW_SHARE_DRAWN), neckRef, 'low'));
    const up = need.map((d) => hingeFor(d, g, curves[d]!.map((v) => v * (1 - NECK_LOW_SHARE_DRAWN)), neckRef, 'up'));
    delete low[0].along; delete low[0].from; delete low[0].to;
    return { kind: 'part', side: g.sd, hinges: [...low, ...up],
      region: { at: n.low, dir: [0, 1, 0], from: NECK_DRAWN.from, to: NECK_DRAWN.to, half: NECK_DRAWN.half, band: NECK_DRAWN.band, above: n.up[1] - 0.005 },
      bones: [{ parts: NECK_LOW_BONES, depth: low.length }, { parts: NECK_UP_BONES, depth: low.length + up.length }] };
  }
  const order = kind === 'arm' ? ARM_ORDER : LEG_ORDER, need = order.filter((d, i) => i === 0 || curves[d]);
  const chain: { key: string; h: Hinge }[] = [];
  const S = g.S, sd = g.sd;
  const blade = kind === 'arm' && extra.blade && g.girdle ? extra.blade : null;
  if (blade && g.girdle) {
    // the blade turns upwards about its own axis, carrying the arm; the shoulder joint turns back by as much about the same
    // direction, so that the arm's angle against the trunk is the one asked for (the joint gives only the rest of it)
    chain.push({ key: 'blade', h: { name: 'blade', centre: g.girdle.blade, axis: g.girdle.axis, curve: blade } });
    chain.push({ key: 'unblade', h: { name: 'unblade', centre: S.shoulder, axis: g.girdle.axis, curve: blade.map((v) => -v), along: unit(sub(S.elbow, S.shoulder)), from: WHOLE.from, to: WHOLE.to } });
  }
  for (const d of need) {
    const hg = hingeFor(d, g, curves[d] ?? zero, neckRef);
    if (chain.length && !hg.along) { hg.along = unit(sub(S.elbow, S.shoulder)); hg.from = WHOLE.from; hg.to = WHOLE.to; }   // (after the blade's turn the shoulder joint carries the whole arm)
    chain.push({ key: d, h: hg });
    if (d === 'kn.flex') {
      // the tibia's internal rotation with flexion (LESZKO, ./patella.ts), turned in the tibia's own frame before the knee bends it
      const kc = curves['kn.flex']!, s = g.s;
      chain.push({ key: 'kn.rot', h: { name: 'kn.rot', centre: [S.knee[0] - s * MEDIAL_PIVOT_DRAWN, S.knee[1], S.knee[2]], axis: [0, -s, 0], curve: kc.map((v) => tibialRotation(v / DEG, g.sex) * DEG), along: DOWN, from: -KNEE_EASE_DRAWN, to: KNEE_EASE_DRAWN } });
    }
  }
  const hinges = chain.map((c) => c.h);
  const depth = (ks: string[], before: number) => { let k = before; chain.forEach((c, i) => { if (ks.includes(c.key)) k = Math.max(k, i + 1); }); return k; };
  if (kind === 'arm') {
    const B = ARM_BONES(sd), dh = depth(['sh.flex', 'sh.abd', 'sh.rot'], 1), du = depth(['el.flex'], dh), dr = depth(['fa.pro'], du), dw = depth(['wr.flex', 'wr.dev'], dr);
    const limb: Limb = { kind: 'arm', side: sd, line: [S.shoulder, S.elbow, S.wrist, S.tip], inner: ARM_REACH.inner, outer: ARM_REACH.outer, depth: ARM_REACH.depth, skin: [`Regions of upper limb.g@${sd}`], folds: ARMPIT(sd), hinges,
      bones: [{ parts: B.humerus, depth: dh }, { parts: B.ulna, depth: du }, { parts: B.radius, depth: dr }, { parts: B.hand, depth: dw }] };
    if (blade && g.girdle) {
      const G = g.girdle, P0 = BLADE_PLANE_DRAWN;
      limb.bones.unshift({ parts: [`Scapula@${sd}`], depth: 1 });
      limb.girdle = { at: [0, 0, 0], dir: G.plane.dir, from: G.plane.d0 - P0.margin - P0.ease, to: G.plane.d0 - P0.margin, inner: P0.inner, band: P0.band, below: G.low - P0.below, above: G.top + P0.above };
    }
    return limb;
  }
  const B = LEG_BONES(sd), df = depth(['hip.flex', 'hip.abd', 'hip.rot'], 1), dk = depth(['kn.flex', 'kn.rot'], df), dt = depth(['an.df'], dk), da = depth(['an.df', 'an.inv'], dk);
  // the kneecap: carried by the thigh, and turned round the femoral groove by the angle that keeps its ligament's length
  const pc = g.patella && curves['kn.flex'] ? patellaCurves(g.patella, curves['kn.flex']) : null;
  const pat = g.patella && pc ? { parts: B.patella, depth: df, turn: { centre: g.patella.middle, axis: X, curve: pc.turn, shift: pc.shift } } : { parts: B.patella, depth: dk };
  return { kind: 'leg', side: sd, skin: LEG_SKIN(sd), groin: { at: S.hip, dir: unit([g.s * GROIN_DRAWN.out, -1, 0]), from: GROIN_DRAWN.from, to: GROIN_DRAWN.to }, hinges,
    bones: [{ parts: B.femur, depth: df }, { parts: B.shank, depth: dk }, pat, { parts: B.talus, depth: dt }, { parts: B.foot, depth: da }] };   // (the talus stays above the subtalar joint: listed before the rest of the foot, it keeps its own depth)
}
/** The clavicle turning at the sternoclavicular joint so that its outer end stays on the acromion as the blade turns (as the movement rig's `followAngle`): a rigid track. */
export function clavicleTrack(g: Geo, blade: Curve): Track | null {
  const G = g.girdle; if (!G) return null;
  const a0: Vec3 = [0, 0, g.s], u = sub(G.ac, G.sc), flat = (v: Vec3) => sub(v, mul(a0, dot(v, a0)));
  const follow = (b: number) => { const v = sub(turn(G.ac, G.blade, G.axis, b), G.sc), A = flat(u), Bv = flat(v); const c: Vec3 = [A[1] * Bv[2] - A[2] * Bv[1], A[2] * Bv[0] - A[0] * Bv[2], A[0] * Bv[1] - A[1] * Bv[0]]; return Math.atan2(dot(a0, c), dot(A, Bv)); };
  const ang = blade.map(follow), peak = ang.reduce((p, x) => (Math.abs(x) > Math.abs(p) ? x : p), 0) || 1;
  return { kind: 'rigid', parts: [`Clavicle@${g.sd}`], pivot: G.sc, turn: mul(a0, peak), curve: ang.map((x) => x / peak) };
}

// ---------------------------------------------------------------- one repetition, and one movement of a range of motion
const N = 128;
/** the angle (degrees) over one repetition: to the start, through the range, held, back, to rest */
function rep(u: number, from: number, to: number) {
  const [a, b, c, d] = KEYS_DRAWN;
  if (u < a) return from * mj(u / a);
  if (u < b) return from + (to - from) * mj((u - a) / (b - a));
  if (u < c) return to;
  if (u < d) return to + (from - to) * mj((u - c) / (d - c));
  return from * (1 - mj((u - d) / (1 - d)));
}
/** how far through the movement: 0 at its start, 1 at its end */
function progress(u: number) { const [a, b, c, d] = KEYS_DRAWN; return u < a ? 0 : u < b ? mj((u - a) / (b - a)) : u < c ? 1 : u < d ? 1 - mj((u - c) / (d - c)) : 0; }
/** a helper set first and taken away last */
function helperOn(u: number) { const [a, , , d] = KEYS_DRAWN; return u < a ? mj(u / a) : u < d ? 1 : 1 - mj((u - d) / (1 - d)); }
const endsOf = (m: Move) => ({ from: m.from ?? 0, to: m.to ?? m.sign * m.range });

/** where a movement is seen best from: the side for flexion and extension, the front for the rest */
function viewOf(m: Move, s: number, back = false): Vec3 {
  if (['sh.flex', 'el.flex', 'wr.flex', 'hip.flex', 'kn.flex', 'an.df', 'nk.flex'].includes(m.dof)) return [s, 0.12, back ? -0.3 : 0.3];
  const z = back ? -1 : 1;                                             // (a muscle at the back of the joint is seen from behind)
  if (m.dof === 'sh.rot') return [s * 0.35, 0.55, z];
  if (m.dof === 'fa.pro') return [s * 0.5, 0.1, z];
  if (m.dof === 'nk.rot') return [0, 0.45, z];
  return [0, 0.08, z];
}
const LOOK: Record<JointKey, (sd: string) => string[]> = {
  shoulder: (sd) => [`Bones of free part of upper limb.g@${sd}`, `Scapula@${sd}`, `Clavicle@${sd}`],
  elbow: (sd) => [`Humerus@${sd}`, `Radius@${sd}`, `Ulna@${sd}`],
  forearm: (sd) => [`Radius@${sd}`, `Ulna@${sd}`, `Distal phalanx of third finger of hand@${sd}`],
  wrist: (sd) => [`Radius@${sd}`, `Ulna@${sd}`, `Distal phalanx of third finger of hand@${sd}`],
  hip: (sd) => [`Bones of free part of lower limb.g@${sd}`, `Hip bone@${sd}`],
  knee: (sd) => [`Femur@${sd}`, `Tibia@${sd}`, `Fibula@${sd}`, `Bones of foot.g@${sd}`],
  ankle: (sd) => [`Tibia@${sd}`, `Fibula@${sd}`, `Bones of foot.g@${sd}`],
  neck: () => ['Cervical vertebrae.g', 'Cranium.g', 'Mandible'],
};
const JOINT_LABEL: Record<JointKey, string> = { shoulder: 'Shoulder', elbow: 'Elbow', forearm: 'Forearm', wrist: 'Wrist', hip: 'Hip', knee: 'Knee', ankle: 'Ankle and foot', neck: 'Neck' };
const DOF_LABEL = (d: DofKey, sideName: string): string => ({ 'sh.flex': 'Shoulder (flexion +)', 'sh.abd': 'Shoulder (abduction +)', 'sh.rot': 'Shoulder (internal rotation +)', 'el.flex': 'Elbow (flexion +)', 'fa.pro': 'Forearm (pronation +, from the rest pose)', 'wr.flex': 'Wrist (flexion +)', 'wr.dev': 'Wrist (radial deviation +)', 'hip.flex': 'Hip (flexion +)', 'hip.abd': 'Hip (abduction +)', 'hip.rot': 'Hip (internal rotation +)', 'kn.flex': 'Knee (flexion +)', 'an.df': 'Ankle (dorsiflexion +)', 'an.inv': 'Foot (inversion +)', 'nk.flex': 'Neck (flexion +)', 'nk.lat': `Neck (side bend to the ${sideName} +)`, 'nk.rot': `Neck (turn to the ${sideName} +)` }[d]);
const COLS = ['#e0a458', '#7fc4ff', '#9ad17f', '#e58ca0'];

// ---------------------------------------------------------------- who moves what
export interface Who { m: MuscleEntry; sd: 'l' | 'r' }
/** the muscles that make a movement (towards which side, for the neck), prime movers first */
function movers(mv: Move, sd: 'l' | 'r', prime: boolean): Who[] {
  const has = (m: MuscleEntry, k: string) => (prime ? m.prime : m.assist ?? []).includes(k);
  if (mv.joint !== 'neck' || !mv.toward) {
    const out: Who[] = [];
    for (const m of MUSCLES) if (has(m, mv.key)) { out.push({ m, sd }); if (m.both?.includes(mv.key)) out.push({ m, sd: other(sd) }); }
    return out;
  }
  // a neck movement towards side X: lateral flexors of X; rotators to X are those of X that turn to their own side and those of the other side that turn to the opposite
  const X = mv.toward === 'same' ? sd : other(sd), out: Who[] = [];
  for (const m of MUSCLES) {
    if (mv.dof === 'nk.lat' && has(m, 'nk.lat')) out.push({ m, sd: X });
    if (mv.dof === 'nk.rot') { if (has(m, 'nk.rotSame')) out.push({ m, sd: X }); if (has(m, 'nk.rotOpp')) out.push({ m, sd: other(X) }); }
  }
  return out;
}
/** the same movement the other way: its antagonists' movement */
function opposite(mv: Move, sd: 'l' | 'r'): { mv: Move; sd: 'l' | 'r' } {
  if (mv.joint === 'neck' && mv.toward) return { mv, sd: other(sd) };
  return { mv: moveOf(mv.opp)!, sd };
}
const named = (w: Who[]) => [...new Set(w.map((x) => x.m.name.replace(/ \(.*\)$/, '')))];

// ---------------------------------------------------------------- the thickening of the muscles that change length, and of those that work
interface Belly { a: Vec3; ax: Vec3; L: number; r: number; /** girth in each slice along the axis, and half its thickness away from the bone, metres */ rs: number[]; faces: Faces | null; /** the fleshy belly, as shares of the axis */ t0: number; t1: number; share: number }
/** the girth of a muscle's mesh in slices along its axis (the 90th centile of the distance from the axis in each), lightly smoothed; and the fleshy span, where it is above FLESHY_DRAWN of its largest */
export function slicesOf(P: Float32Array, a: Vec3, ax: Vec3, L: number, out: Vec3 | null = null) {
  const bins: number[][] = Array.from({ length: SLICES_DRAWN }, () => []);
  for (let i = 0; i < P.length; i += 3) {
    const d = sub([P[i], P[i + 1], P[i + 2]], a), t = dot(d, ax) / L; if (t <= 0 || t >= 1) continue;
    bins[Math.min(SLICES_DRAWN - 1, Math.floor(t * SLICES_DRAWN))].push(len(sub(d, mul(ax, t * L))));
  }
  const c90 = (b: number[]) => { if (b.length < 3) return 0; b.sort((x, y) => x - y); return b[Math.floor(b.length * 0.9)]; };
  const ease = (raw: number[]) => raw.map((_, i) => (raw[Math.max(0, i - 1)] + 2 * raw[i] + raw[Math.min(SLICES_DRAWN - 1, i + 1)]) / 4);
  const rs = ease(bins.map(c90));
  const faces = out ? facesOf(P, a, ax, L, out, Math.max(...rs, 0.01)) : ringOf(P, a, ax, L);
  const top = Math.max(...rs, 1e-6);
  let i0 = rs.findIndex((r) => r >= FLESHY_DRAWN * top), i1 = SLICES_DRAWN - 1 - [...rs].reverse().findIndex((r) => r >= FLESHY_DRAWN * top);
  if (i0 < 0) { i0 = 0; i1 = SLICES_DRAWN - 1; }
  return { rs, faces, t0: i0 / SLICES_DRAWN, t1: (i1 + 1) / SLICES_DRAWN };
}
/** columns across the muscle (this many, over twice its largest girth). Drawn */
const COLUMNS_DRAWN = 12;
interface Faces { lo: Float32Array; hi: Float32Array; side: Vec3; half: number; up?: Vec3 }
/**
 * Where the muscle's deep and superficial faces lie, measured on its mesh: in each slice along its axis and each column
 * across it (square to the axis and to `out`), the lowest and highest of its points along `out`. A muscle that curves round
 * its neighbour (the gastrocnemius round the soleus) then has the thickness of its own sheet, not of the curve. Empty cells
 * take their neighbours' values; lightly smoothed
 */
function facesOf(P: Float32Array, a: Vec3, ax: Vec3, L: number, out: Vec3, half: number): Faces {
  const side = unit([ax[1] * out[2] - ax[2] * out[1], ax[2] * out[0] - ax[0] * out[2], ax[0] * out[1] - ax[1] * out[0]]), S = SLICES_DRAWN, C = COLUMNS_DRAWN;
  const lo = new Float32Array(S * C).fill(Infinity), hi = new Float32Array(S * C).fill(-Infinity);
  for (let i = 0; i < P.length; i += 3) {
    const d = sub([P[i], P[i + 1], P[i + 2]], a), t = dot(d, ax) / L; if (t <= 0 || t >= 1) continue;
    const w = dot(d, side), c = Math.floor(((w / half + 1) / 2) * C); if (c < 0 || c >= C) continue;
    const j = Math.min(S - 1, Math.floor(t * S)) * C + c, u = dot(d, out);
    lo[j] = Math.min(lo[j], u); hi[j] = Math.max(hi[j], u);
  }
  // (empty cells: the nearest filled cell of the same slice, else of the slice before)
  for (let j = 0; j < S; j++) for (let c = 0; c < C; c++) {
    const k = j * C + c; if (Number.isFinite(lo[k])) continue;
    let best = -1; for (let e = 1; e < C && best < 0; e++) for (const cc of [c - e, c + e]) if (cc >= 0 && cc < C && Number.isFinite(lo[j * C + cc])) { best = j * C + cc; break; }
    if (best < 0 && j > 0) best = k - C;
    if (best >= 0) { lo[k] = lo[best]; hi[k] = hi[best]; } else { lo[k] = 0; hi[k] = 0; }
  }
  const blur = (A: Float32Array) => { const B = new Float32Array(A.length); for (let j = 0; j < S; j++) for (let c = 0; c < C; c++) { let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let dc = -1; dc <= 1; dc++) { const jj = j + dj, cc = c + dc; if (jj < 0 || jj >= S || cc < 0 || cc >= C) continue; const wgt = dj === 0 && dc === 0 ? 2 : 1; s += A[jj * C + cc] * wgt; n += wgt; } B[j * C + c] = s / n; } return B; };
  return { lo: blur(lo), hi: blur(hi), side, half };
}
/** sectors round the axis, for a muscle with no bone beside it. Drawn */
const SECTORS_DRAWN = 16;
/**
 * The same for a muscle with no bone beside it (the trunk's), round its axis: in each slice and each sector of angle, the
 * nearest and farthest of its points from the axis. A round belly then swells from its axis; a sheet (an oblique, wrapped
 * round the trunk) by its own thickness, not by its distance from the axis. `side` is the sector's zero direction; `half` < 0 marks it
 */
function ringOf(P: Float32Array, a: Vec3, ax: Vec3, L: number): Faces {
  const e1 = unit(Math.abs(ax[0]) < 0.9 ? sub([1, 0, 0], mul(ax, ax[0])) : sub([0, 1, 0], mul(ax, ax[1]))), e2: Vec3 = [ax[1] * e1[2] - ax[2] * e1[1], ax[2] * e1[0] - ax[0] * e1[2], ax[0] * e1[1] - ax[1] * e1[0]], S = SLICES_DRAWN, C = SECTORS_DRAWN;
  const lo = new Float32Array(S * C).fill(Infinity), hi = new Float32Array(S * C).fill(-Infinity);
  for (let i = 0; i < P.length; i += 3) {
    const d = sub([P[i], P[i + 1], P[i + 2]], a), t = dot(d, ax) / L; if (t <= 0 || t >= 1) continue;
    const rv = sub(d, mul(ax, t * L)), r = len(rv), c = Math.min(C - 1, Math.floor(((Math.atan2(dot(rv, e2), dot(rv, e1)) / Math.PI + 1) / 2) * C)), j = Math.min(S - 1, Math.floor(t * S)) * C + c;
    lo[j] = Math.min(lo[j], r); hi[j] = Math.max(hi[j], r);
  }
  // (an empty sector: none of the muscle there; it swells nothing: both faces at the nearest filled sector's inner face)
  for (let j = 0; j < S; j++) for (let c = 0; c < C; c++) {
    const k = j * C + c; if (Number.isFinite(lo[k])) continue;
    let best = -1; for (let e = 1; e <= C / 2 && best < 0; e++) for (const cc of [(c - e + C) % C, (c + e) % C]) if (Number.isFinite(lo[j * C + cc])) { best = j * C + cc; break; }
    lo[k] = best >= 0 ? lo[best] : 0; hi[k] = lo[k];
  }
  const blur = (A: Float32Array) => { const B = new Float32Array(A.length); for (let j = 0; j < S; j++) for (let c = 0; c < C; c++) { let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let dc = -1; dc <= 1; dc++) { const jj = j + dj; if (jj < 0 || jj >= S) continue; const wgt = dj === 0 && dc === 0 ? 2 : 1; s += A[jj * C + (c + dc + C) % C] * wgt; n += wgt; } B[j * C + c] = s / n; } return B; };
  return { lo: blur(lo), hi: blur(hi), side: e1, half: -1, up: e2 } as Faces;
}
/** the nearest and farthest faces from the axis at a share t of the axis, in the direction rv from it (a ring: `ringOf`) */
function ringAt(F: Faces, t: number, rv: Vec3): [number, number] {
  const S = SLICES_DRAWN, C = SECTORS_DRAWN, x = Math.min(S - 1, Math.max(0, t * S - 0.5)), ang = Math.atan2(dot(rv, F.up!), dot(rv, F.side));
  const y = ((ang / Math.PI + 1) / 2) * C - 0.5, i = Math.floor(x), fx = x - i, i1 = Math.min(S - 1, i + 1), j = Math.floor(y), fy = y - j, j0 = (j + C) % C, j1 = (j + 1 + C) % C;
  const g = (A: Float32Array) => (A[i * C + j0] * (1 - fx) + A[i1 * C + j0] * fx) * (1 - fy) + (A[i * C + j1] * (1 - fx) + A[i1 * C + j1] * fx) * fy;
  return [g(F.lo), g(F.hi)];
}
/** the deep and superficial faces (along `out`, from the axis) at a share t of the axis and a distance w across it */
function faceAt(F: Faces, t: number, w: number): [number, number] {
  const S = SLICES_DRAWN, C = COLUMNS_DRAWN, x = Math.min(S - 1, Math.max(0, t * S - 0.5)), y = Math.min(C - 1, Math.max(0, ((w / F.half + 1) / 2) * C - 0.5));
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, i1 = Math.min(S - 1, i + 1), j1 = Math.min(C - 1, j + 1);
  const g = (A: Float32Array) => (A[i * C + j] * (1 - fx) + A[i1 * C + j] * fx) * (1 - fy) + (A[i * C + j1] * (1 - fx) + A[i1 * C + j1] * fx) * fy;
  return [g(F.lo), g(F.hi)];
}
/** the girth at a share t of the axis (between the slices' middles) */
function girthAt(rs: number[], t: number) { const x = Math.min(SLICES_DRAWN - 1, Math.max(0, t * SLICES_DRAWN - 0.5)), i = Math.floor(x), f = x - i; return rs[i] * (1 - f) + rs[Math.min(SLICES_DRAWN - 1, i + 1)] * f; }
/**
 * A field that swells (or thins) each muscle's belly at each moment; one curve, that of the muscle that changes most (the
 * others scaled to it). Its belly shortens for two reasons, added: the muscle-tendon unit shortens as the joint turns (its
 * tendon taken as not stretching: all of that change is the belly's), and, working, its fibres shorten against the tendon
 * that they stretch (`isoFibreShort` of its activation, `act`, a share of a maximal contraction): the belly then shortens
 * by the fibres' shortening × cos(pennation), as a share of the fibre's length, times how much of the belly one fibre spans
 * (./architecture.ts). Its volume kept, the cross-section of the fleshy belly grows by the inverse of its length; how that
 * is split between thickness and width goes with its build (THICK_SHARE). Each slice grows in proportion to its own girth,
 * so the bulge follows the belly's shape and is nothing on the tendon.
 */
export function thicken(ctx: BodyCtx, who: Who[], lengthAt: (a: Vec3, b: Vec3, u: number, w?: Who) => [Vec3, Vec3], ts: number[], bones: [Vec3, Vec3][] = [], act?: (w: Who) => number[] | null): { field: FieldTrack | null; lens: number[][] } {
  const bellies: { b: Belly; k: number[]; out: Vec3 | null }[] = [], lens: number[][] = [];
  /** which way is away from the bone, square to the muscle's axis, at its middle: from the nearest of the limb's bone lines (none nearer than OUT_REACH: the trunk's muscles swell evenly) */
  const outward = (m: Vec3, ax: Vec3): Vec3 | null => {
    let best: Vec3 | null = null, bd = Infinity;
    for (const [a, b] of bones) { const ab = sub(b, a), t = Math.min(1, Math.max(0, dot(sub(m, a), ab) / dot(ab, ab))), q = add(a, mul(ab, t)), d = len(sub(m, q)); if (d < bd) { bd = d; best = sub(m, q); } }
    if (!best || bd > OUT_REACH_DRAWN) return null;
    const o = sub(best, mul(ax, dot(best, ax)));
    return len(o) > 0.004 ? unit(o) : null;
  };
  const aMin = GIRTH_MIN ** 2, aMax = GIRTH_MAX ** 2;
  for (const w of who) {
    const P = new Float32Array(w.m.parts.flatMap((p) => Array.from(ctx.points(`${p}@${w.sd}`, 2500))));
    const A = axisOf(P);
    if (!A) { lens.push([]); continue; }
    const L0 = len(sub(A.b, A.a)), ax = unit(sub(A.b, A.a)), ls = ts.map((u) => { const [p, q] = lengthAt(A.a, A.b, u, w); return len(sub(q, p)); });
    lens.push(ls.map((l) => l - L0));
    const out = outward(add(A.a, mul(ax, L0 / 2)), ax), sl = slicesOf(P, A.a, ax, L0, out), Lb = Math.max(0.3 * L0, (sl.t1 - sl.t0) * L0), arch = archOf(w.m.key), a = act?.(w) ?? null;
    // the belly's length now over its length at rest: shortened by the unit's change (all of it the belly's), and by its fibres working against the tendon
    const k = ls.map((l, i) => {
      const lam = 1 + (l - L0) / Lb - (a ? isoFibreShort(a[i]) * arch.span : 0);
      return Math.sqrt(Math.min(aMax, Math.max(aMin, 1 / Math.max(0.2, lam)))) - 1;   // (as a girth: the square root of the cross-section's change)
    });
    if (k.every((x) => Math.abs(x) < 0.005)) continue;
    bellies.push({ b: { a: A.a, ax, L: L0, r: A.r, rs: sl.rs, faces: sl.faces, t0: sl.t0, t1: sl.t1, share: THICK_SHARE[arch.build] }, k, out });
  }
  if (!bellies.length) return { field: null, lens };
  // one curve for the whole field: the largest change; each muscle's own size goes into the lattice at that muscle's share of it
  const lead = bellies.reduce((best, x) => (Math.max(...x.k.map(Math.abs)) > Math.max(...best.k.map(Math.abs)) ? x : best));
  const peak = lead.k.reduce((p, x) => (Math.abs(x) > Math.abs(p) ? x : p), 0) || 1;
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const { b } of bellies) for (const p of [add(b.a, mul(b.ax, b.L * b.t0)), add(b.a, mul(b.ax, b.L * b.t1))]) { const r = Math.max(b.r, ...b.rs); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - r - 0.035); hi[i] = Math.max(hi[i], p[i] + r + 0.035); } }
  const dims = [0, 1, 2].map((i) => Math.max(4, Math.min(FIELD_MAX_DIM, Math.ceil((hi[i] - lo[i]) / FIELD_STEP_DRAWN) + 1))) as [number, number, number];
  const values = new Float32Array(dims[0] * dims[1] * dims[2] * 3);
  const sm = (a: number, b: number, x: number) => smooth((x - a) / (b - a));
  for (let z = 0, i = 0; z < dims[2]; z++) for (let y = 0; y < dims[1]; y++) for (let x = 0; x < dims[0]; x++, i++) {
    const p: Vec3 = [lo[0] + ((hi[0] - lo[0]) * x) / (dims[0] - 1), lo[1] + ((hi[1] - lo[1]) * y) / (dims[1] - 1), lo[2] + ((hi[2] - lo[2]) * z) / (dims[2] - 1)];
    const d: Vec3 = [0, 0, 0];
    for (const { b, k, out } of bellies) {
      const share = k.reduce((p2, x2) => (Math.abs(x2) > Math.abs(p2) ? x2 : p2), 0) / peak;   // this muscle's largest change, against the lead's
      const v = sub(p, b.a), t = dot(v, b.ax) / b.L, e = FLESHY_EASE_DRAWN;
      if (t <= b.t0 - e || t >= b.t1 + e) continue;
      // the fleshy belly only: eased in and out at its ends
      const gate = sm(b.t0 - e, b.t0 + e, t) * (1 - sm(b.t1 - e, b.t1 + e, t));
      const rv = sub(v, mul(b.ax, t * b.L)), dist = len(rv), rl = Math.max(0.004, girthAt(b.rs, t));
      if (gate <= 0 || dist < 1e-5 || dist >= rl + 0.03) continue;
      // each slice by its own girth, carried out to the surface, fading just beyond it
      const along = gate * (1 - sm(rl + 0.012, rl + 0.03, dist)), rc = mul(rv, Math.min(dist, rl) / dist);
      // no bone beside it: out from its axis, by the thickness of what lies between its inner and outer faces there
      if (!out) { const [r0, r1] = b.faces ? ringAt(b.faces, t, rv) : [0, rl], gain = (peak * share * along * (Math.min(r1, Math.max(r0, dist)) - r0)) / dist; d[0] += rv[0] * gain; d[1] += rv[1] * gain; d[2] += rv[2] * gain; continue; }
      // away from the bone: the cross-section's area changes by (1 + k)^2, its thickness by that to the build's share, its width by the rest; the deep side stays on the bone
      const area = (1 + peak * share) ** 2, ft = area ** b.share - 1, fw = area ** (1 - b.share) - 1;
      // (its own thickness: a point at its deep face stays, one at its surface or beyond moves out by the thickness's growth; across, by the width's)
      const u = dot(rv, out), wv = sub(rc, mul(out, dot(rc, out))), [u0, u1] = b.faces ? faceAt(b.faces, t, dot(rv, b.faces.side)) : [-rl, rl];
      const mv = add(mul(out, (Math.min(u1, Math.max(u0, u)) - u0) * ft), mul(wv, fw));
      d[0] += mv[0] * along; d[1] += mv[1] * along; d[2] += mv[2] * along;
    }
    values.set(d, i * 3);
  }
  const curve = lead.k.map((x) => x / peak);
  return { field: { kind: 'field', box: [lo, hi], dims, values, curve, except: ['bone', 'cartilage', 'tooth', 'hair'] }, lens };
}

// ---------------------------------------------------------------- the states
function colourTrack(ref: string, colour: [number, number, number], amount: number[]): DeformTrack {
  return { kind: 'deform', part: ref, mode: 'colour', origin: [0, 0, 0], colors: amount.map((a) => [...colour, Math.max(0, Math.min(1, a))] as [number, number, number, number]), glow: GLOW_DRAWN };
}
const rangeText = (m: Move) => (m.range ? `0–${m.range}°` : 'back to 0°');

/**
 * A heel raise on both feet: each leg's ankle turned by `ankle` (radians over the cycle, plantarflexion negative) about its
 * talocrural axis, the toes turned back as much about the line of the metatarsal heads (so they stay flat), and the lift
 * of the whole body that keeps the balls of the feet on the floor; with the movement rig's statics at each moment.
 */
export function heelRaiseOf(ctx: BodyCtx, geo: Record<'l' | 'r', Geo>, ankle: Curve, sd: 'l' | 'r') {
  const limbs: Limb[] = [], lifts: number[][] = [];
  let tendon: number[] = [], arm0 = 0;
  for (const side of [sd, other(sd)] as ('l' | 'r')[]) {
    const g = geo[side], s = g.s, P = (ref: string) => ctx.points(`${ref}@${side}`);
    const end = (B: Float32Array): Vec3 | null => { if (B.length < 9) return null; const e = least(B, (_x, _y, z) => -z); return centroid(only(B, (_x, _y, z) => z > e[2] - 0.015)); };
    const m1 = end(P('First metatarsal bone')), m5 = end(P('Fifth metatarsal bone'));
    const fwd = unit([g.toe[0] - g.heel[0], 0, g.toe[2] - g.heel[2]]);
    const mtp = m1 && m5 ? { c: mid(m1, m5), axis: unit(mul(sub(m5, m1), -s)) } : { c: add(g.S.ankle, mul(fwd, 0.13)), axis: [-1, 0, 0] as Vec3 };
    const leg = limbFor('leg', g, { 'an.df': ankle }, s);
    const ah = leg.hinges.find((h) => h.name === 'an.df')!;
    leg.hinges.push({ name: 'toes', centre: mtp.c, axis: mtp.axis, curve: ankle.map((a) => -a), along: fwd, ...HEEL_TOE_EASE_DRAWN, below: g.S.ankle[1] + TOE_CAP_DRAWN });   // (capped as walking's: ./gait.ts)
    const foot = leg.bones.findIndex((b) => b.parts.some((p) => p.startsWith('Bones of foot.g')));
    leg.bones.splice(foot, 0, { parts: TOE_BONES.map((b) => `${b}@${side}`), depth: leg.hinges.length });
    limbs.push(leg);
    // the ball of the foot as the ankle carries it: the body is raised by as much as it would sink
    const ball = mtp.c;
    lifts.push(ankle.map((a) => ball[1] - turn(ball, ah.centre, ah.axis, a)[1]));
    if (side === sd) {
      const calc = P('Calcaneus'), tib = P('Tibia'), tal = P('Talus'), mt1 = P('First metatarsal bone'), mt5 = P('Fifth metatarsal bone');
      if (calc.length >= 9 && tib.length >= 9 && tal.length >= 9 && mt1.length >= 9 && mt5.length >= 9) {
        // the movement rig's own points (../motion.ts), so that the numbers are the Move tab's: the ankle 0.6 of the way up
        // the talus, the ball of the foot at the metatarsal heads
        const cb = bounds(calc), tb = bounds(tib), ab = bounds(tal), b1 = bounds(mt1), b5 = bounds(mt5), T = HEEL_TENDON_DRAWN;
        const A: Vec3 = [(ab.lo[0] + ab.hi[0]) / 2, ab.lo[1] + HEEL_RIG_DRAWN.talus * (ab.hi[1] - ab.lo[1]), (ab.lo[2] + ab.hi[2]) / 2];
        const ballR: Vec3 = [((b1.lo[0] + b1.hi[0]) / 2 + (b5.lo[0] + b5.hi[0]) / 2) / 2, HEEL_RIG_DRAWN.ballY, (b1.hi[2] + b5.hi[2]) / 2 - HEEL_RIG_DRAWN.ballBack];
        const I0: Vec3 = [(cb.lo[0] + cb.hi[0]) / 2, cb.lo[1] + T.up, cb.lo[2] + T.back], C: Vec3 = [(tb.lo[0] + tb.hi[0]) / 2, tb.lo[1] + T.calfUp, tb.lo[2] - T.calfBack];
        const W = HEEL_BODY_KG * 9.81 / 2;
        { const d = unit(sub(C, I0)), r = sub(A, I0); arm0 = len([r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]]); }
        tendon = ankle.map((a) => {
          if (Math.abs(a) < 1 * DEG) return 0;                                   // flat-footed, the heel carries the weight
          const I = turn(I0, A, X, -a), M = turn(ballR, A, X, -a), d = unit(sub(C, I));   // (about the side-to-side line, as the rig turns it)
          const r = sub(A, I), arm = len([r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]]);
          return (W * Math.abs(M[2] - A[2]) / Math.max(arm, 1e-4)) / (2 * W);   // in body weights
        });
      }
    }
  }
  const lift = lifts[0].map((v, i) => (v + lifts[1][i]) / 2);
  return { limbs, lift, tendon: tendon.length ? tendon : lift.map(() => 0), arm: arm0 };
}

/** the action of one muscle in one of its movements */
function actionState(ctx: BodyCtx, entry: MuscleEntry, mv: Move, sd: 'l' | 'r', geo: Record<'l' | 'r', Geo>): BodyState | null {
  const g = geo[sd], s = g.s, ts = Array.from({ length: N }, (_, i) => i / (N - 1));
  if (LIMB_OF[mv.dof] === 'neck' && !g.neck) return null;
  const heelRaise = mv.stance?.kind === 'heel-raise';
  const { from, to } = heelRaise ? { from: 0, to: mv.stance!.to } : endsOf(mv), sgn = mv.joint === 'neck' && mv.toward === 'other' ? -1 : 1;
  const angle = (u: number) => rep(u, from, to) * sgn;                            // degrees of the dof, positive towards `sd` for the neck
  const curves: Partial<Record<DofKey, Curve>> = { [mv.dof]: ts.map((u) => angle(u) * DEG) };
  const limbs: Limb[] = [];
  let helperText = '';
  if (mv.helper && !mv.helper.other) {
    const hp = mv.helper;
    curves[hp.dof] = ts.map((u) => (hp.follow ? Math.abs(angle(u)) * hp.deg : helperOn(u) * hp.deg) * DEG);
    helperText = ` ${hp.why.charAt(0).toUpperCase()}${hp.why.slice(1)}.`;
  }
  const kind = LIMB_OF[mv.dof];
  // raising the arm: the shoulder blade turns upwards for its share (the 2:1 rhythm), the shoulder joint for the rest
  const raise = (mv.dof === 'sh.flex' || mv.dof === 'sh.abd') && Math.max(from, to) > 30 && !!g.girdle;
  const bladeDeg = (u: number) => (raise ? bladeShare(Math.max(0, angle(u))) : 0);
  const blade = raise ? ts.map((u) => bladeDeg(u) * DEG) : undefined;
  limbs.push(limbFor(kind, g, curves, s, { blade }));
  // a heel raise: both feet, the toes kept flat, the body lifted so that the balls of the feet stay on the floor
  const heel = heelRaise ? heelRaiseOf(ctx, geo, ts.map((u) => angle(u) * DEG), sd) : null;
  if (heel) { limbs.length = 0; limbs.push(...heel.limbs); }
  if (mv.helper?.other) {
    const hp = mv.helper, og = geo[other(sd)];
    limbs.push(limbFor(LIMB_OF[hp.dof], og, { [hp.dof]: ts.map((u) => helperOn(u) * hp.deg * DEG) }, og.s));
    helperText = ` ${hp.why.charAt(0).toUpperCase()}${hp.why.slice(1)}.`;
  }
  // the length of a muscle at each moment: the end past the joint turned with it (the joint's own hinge only)
  const hinge = limbs[0].hinges.find((h) => h.name === mv.dof)!;
  const distalDir: Vec3 = hinge.along ?? (kind === 'arm' ? unit(sub(g.S.elbow, g.S.shoulder)) : kind === 'leg' ? unit(sub(g.S.knee, g.S.hip)) : [0, 1, 0]);
  const lengthAt = (a: Vec3, b: Vec3, u: number, w?: Who): [Vec3, Vec3] => {
    // (a heel raise: the calf's muscle bellies end above the ankle, on the calcaneal tendon; the muscle-tendon unit
    //  shortens by the tendon's lever arm times the angle, given here to the lower end of the belly)
    if (heel && heel.arm > 0 && w && (w.m.prime.includes(mv.key) || (w.m.assist ?? []).includes(mv.key))) { const lowA = a[1] < b[1], d = unit(lowA ? sub(b, a) : sub(a, b)), t = heel.arm * Math.abs(angle(u)) * DEG; return lowA ? [add(a, mul(d, t)), b] : [a, add(b, mul(d, t))]; }
    const th = (angle(u) - bladeDeg(u)) * DEG, c = hinge.centre, ax = unit(hinge.axis);   // (raising the arm: the muscles on the blade shorten by the shoulder joint's share only)
    // (the quadriceps pull on the kneecap: as the knee bends they lengthen by the way the kneecap glides down the femur, not by the turn of the shank)
    if (hinge.name === 'kn.flex' && g.patella && w && w.m.parts.some((p) => QUADRICEPS.test(p))) {
      const lower = a[1] < b[1], d = unit(lower ? sub(a, b) : sub(b, a)), t = patellaTravel(g.patella, Math.max(0, th));
      return lower ? [add(a, mul(d, t)), b] : [a, add(b, mul(d, t))];
    }
    const pa = dot(sub(a, c), distalDir), pb = dot(sub(b, c), distalDir), off = (hinge.from ?? 0) < -0.5 ? 0 : hinge.from ?? 0;   // (a hinge that carries the whole limb: what lies past its centre)
    const ta = pa > off + 0.005 ? turn(a, c, ax, th) : a, tb = pb > off + 0.005 ? turn(b, c, ax, th) : b;
    return [ta, tb];
  };
  // who is lit: the muscle chosen, the others that make the movement, the antagonists
  const self: Who = { m: entry, sd }, both: Who[] = entry.both?.includes(mv.key) || heelRaise ? [{ m: entry, sd: other(sd) }] : [];
  const same = [...movers(mv, sd, true), ...movers(mv, sd, false)].filter((w) => !(w.m === entry && (w.sd === sd || both.length)));
  const opp = opposite(mv, sd), ant = movers(opp.mv, opp.sd, true);
  const antagonists = (ant.length ? ant : movers(opp.mv, opp.sd, false)).filter((w) => w.m !== entry || w.sd !== sd);
  const rotators = raise ? BLADE_ROTATORS.map((k) => MUSCLES.find((m) => m.key === k)!).filter((m) => m && m !== entry).map((m) => ({ m, sd })) : [];
  // the other prime movers first (lit, not listed as helpers), then up to MAX_SYN helpers: the prime movers are taken out
  // before the helpers are cut short, so that a helper is not lost to a prime mover's place (the heel raise's six)
  const pool = dedupe(same).filter((w) => !rotators.some((r) => r.m === w.m)), primeOf = (w: Who) => w.m.prime.includes(mv.key);
  const syn = [...pool.filter(primeOf), ...pool.filter((w) => !primeOf(w)).slice(0, MAX_SYN)], antL = dedupe(antagonists).slice(0, MAX_ANT);
  const lvl = ts.map(progress);
  // the muscle chosen: concentric while it lifts, held, then (against gravity) still working as it lengthens to lower the limb
  const ecc = mv.gravity === 'against', [, , kc, kd] = KEYS_DRAWN;
  const act = (u: number) => (!ecc || u < kc ? progress(u) : u < kd ? ECCENTRIC_SHARE_DRAWN + (1 - ECCENTRIC_SHARE_DRAWN) * (1 - mj((u - kc) / (ECC_FADE_DRAWN))) : ECCENTRIC_SHARE_DRAWN * (1 - mj((u - kd) / ECC_FADE_DRAWN)));
  const tracks: Track[] = [{ kind: 'limbs', limbs, ...(heel ? { lift: heel.lift } : {}) } as LimbsTrack];
  if (blade) { const c = clavicleTrack(g, blade); if (c) tracks.push(c); }
  const boneLines: [Vec3, Vec3][] = kind === 'arm' ? [[g.S.shoulder, g.S.elbow], [g.S.elbow, g.S.wrist]] : kind === 'leg' ? [[g.S.hip, g.S.knee], [g.S.knee, g.S.ankle]] : [];
  // (a muscle that turns the blade does not cross the shoulder joint: its change of length is not the joint's, and is not drawn)
  const onBlade = BLADE_ROTATORS.includes(entry.key);
  const thickPrime = onBlade ? { field: null, lens: [] as number[][] } : thicken(ctx, [self, ...both], lengthAt, ts, boneLines, () => ts.map((u) => act(u) * (heel ? HEEL_MVC_DRAWN : ACTION_MVC_DRAWN))), thickAnt = thicken(ctx, antL.slice(0, 2), lengthAt, ts, boneLines);
  if (thickPrime.field) tracks.push(thickPrime.field);
  if (thickAnt.field) tracks.push(thickAnt.field);
  for (const w of [self, ...both]) for (const p of w.m.parts) tracks.push(colourTrack(`${p}@${w.sd}`, PRIME_DRAWN, ts.map((u) => PRIME_REST_DRAWN + (PRIME_MAX_DRAWN - PRIME_REST_DRAWN) * act(u))));
  // the blade's rotators glow with its turn (and, lowering, at the eccentric share)
  for (const w of rotators) for (const p of w.m.parts.slice(0, 1)) tracks.push(colourTrack(`${p}@${w.sd}`, SYN_DRAWN, ts.map((u) => SYN_MAX_DRAWN * (bladeDeg(u) / 60) * (u > kc ? ECCENTRIC_SHARE_DRAWN : 1))));
  for (const w of antL) for (const p of w.m.parts.slice(0, 2)) tracks.push(colourTrack(`${p}@${w.sd}`, ANT_DRAWN, lvl.map((l) => ANT_MAX_DRAWN * l)));
  for (const w of syn) for (const p of w.m.parts.slice(0, 2)) tracks.push(colourTrack(`${p}@${w.sd}`, SYN_DRAWN, ts.map((u) => SYN_MAX_DRAWN * (ecc ? act(u) : progress(u)))));
  // keep within the shader's slots: the fields first, then the muscle chosen, the blade's rotators, the antagonists, the synergists
  let slots = 0; const kept = tracks.filter((t) => (t.kind === 'deform' || t.kind === 'field' ? ++slots <= 16 : true));
  const dL = thickPrime.lens[0] ?? [];
  const sideName = sideWord(mv.joint === 'neck' && mv.toward ? (mv.toward === 'same' ? sd : other(sd)) : sd);
  const knee = kind === 'leg' && curves['kn.flex'] ? curves['kn.flex'] : null;
  const items: Readout[] = [
    { label: DOF_LABEL(mv.dof, sideWord(sd)), unit: '°', values: ts.map(angle), sign: true },
    ...(raise ? [{ label: 'of it, shoulder blade (upward turn)', unit: '°', values: ts.map(bladeDeg) }, { label: 'of it, shoulder joint', unit: '°', values: ts.map((u) => angle(u) - bladeDeg(u)) }] as Readout[] : []),
    ...(knee && g.patella ? [{ label: 'Kneecap, glide down the femur', unit: 'mm', values: knee.map((v) => patellaTravel(g.patella!, v) * 1000) }] as Readout[] : []),
    ...(knee ? [{ label: 'Tibia, internal rotation', unit: '°', values: knee.map((v) => tibialRotation(v / DEG, g.sex)), digits: 1 }] as Readout[] : []),
    ...(mv.joint === 'elbow' ? [{ label: 'Carrying angle at rest (this body)', unit: '°', text: g.elbow.carrying.toFixed(0) }] as Readout[] : []),
    ...(heel ? [{ label: 'Body raised', unit: 'mm', values: heel.lift.map((v) => v * 1000) }, { label: 'Calcaneal tendon, each (70 kg, held still)', unit: '× body weight', values: heel.tendon, digits: 1 }] as Readout[] : []),
    ...(dL.length ? [{ label: `${entry.name.replace(/ \(.*\)$/, '').replace(/,.*$/, '')}, end to end`, unit: 'mm', values: dL.map((v) => v * 1000), sign: true } as Readout] : []),
    { label: `Normal range (${lower(mv.name.replace(/^(Shoulder|Elbow|Forearm|Wrist|Hip|Knee|Ankle|Foot|Neck) /, ''))})`, unit: '', text: rangeText(mv) },
    { label: 'Shown', unit: '°', text: `${Math.abs(from)} → ${Math.abs(to)}` },
  ];
  tracks.length = 0; tracks.push(...kept);
  tracks.push({ kind: 'readout', items, note: `The angle is the joint's, as shown (${Math.abs(from)}° to ${Math.abs(to)}°); the normal range is the AAOS value.${raise ? ' The shoulder blade\'s share follows the 2:1 rhythm.' : ''}${knee ? ' The kneecap\'s glide is computed on this body (its tilt from Hamai 2013; it stays on this femur\'s surface); the tibia\'s rotation is from in-vivo measurements (Leszko 2011).' : ''} The change in length is computed on this body between the two ends of the muscle's mesh as the joint turns (a straight line, not the path round the bone): with the muscle's work, it drives how much the muscle thickens.${heel ? ' The body\'s rise is computed on this body (the balls of the feet kept on the floor as the ankles turn); the tendon\'s tension is the movement rig\'s statics for 70 kg on both feet, held still at each angle (moving adds a little, not drawn).' : ''}` } as Track);
  tracks.push({ kind: 'trace', title: JOINT_LABEL[mv.joint], x: { label: 'Repetition', unit: '%', min: 0, max: 100 }, y: { label: 'angle', unit: '°', min: Math.min(0, from * sgn, to * sgn) - 10, max: Math.max(0, from * sgn, to * sgn) + 10 }, height: 84,
    marks: [{ y: 0, label: '' }, ...(mv.range ? [{ y: mv.sign * mv.range * sgn, label: `normal ${mv.sign * mv.range > 0 ? '' : '−'}${mv.range}°` }] : [])],
    series: [{ name: mv.name, color: COLS[0], values: ts.map(angle) }, ...(raise ? [{ name: 'shoulder blade', color: COLS[1], values: ts.map(bladeDeg) }] : [])] } as TraceTrack);
  const primeN = named(movers(mv, sd, true)), synN = named([...syn, ...rotators]).filter((n) => n !== entry.name.replace(/ \(.*\)$/, '') && !primeN.includes(n)), antN = named(antL);
  const isPrime = entry.prime.includes(mv.key);
  const toWord = mv.joint === 'neck' && mv.toward ? ` to the ${sideName}` : '';
  const shown = heel ? '' : mv.why ? ` (${mv.why})` : '';
  // seen from behind if the muscle lies behind the joint's centre (the glutei, the hamstrings, the rotator cuff at the back)
  const own = centroid(new Float32Array(entry.parts.flatMap((p) => Array.from(ctx.points(`${p}@${sd}`, 400)))));
  const jc = kind === 'neck' ? g.neck!.low : { shoulder: g.S.shoulder, elbow: g.S.elbow, forearm: g.S.elbow, wrist: g.S.wrist, hip: g.S.hip, knee: g.S.knee, ankle: g.S.ankle, neck: g.S.shoulder }[mv.joint];
  const view = viewOf(mv, s, own[2] < jc[2] - 0.005);
  const short = entry.name.replace(/ \(.*\)$/, '');
  const antWords = antN.length ? `the antagonist${antN.length > 1 ? 's' : ''} (${list(antN)})` : 'the opposing muscles';
  const gravityNote = mv.gravity === 'with' ? ` As shown, standing, gravity makes this movement: ${antWords} lengthen${antN.length > 1 ? '' : 's'} under control (eccentric) and ${short} is quiet. ${short} makes it concentrically, as lit here, only against a load${mv.resist ? `: ${mv.resist}` : ''}.` : mv.gravityWhy ? ` ${mv.gravityWhy}.` : '';
  const heelNote = heel ? ` Standing, this lifts the whole body: both calves (gastrocnemius and soleus, the triceps surae) work, the heels rise and the body goes up onto the balls of the feet, ${(Math.max(...heel.lift) * 1000).toFixed(0)} mm by ${Math.abs(to)}° on this body, each calcaneal tendon pulling with up to ${Math.max(...heel.tendon).toFixed(1)} times body weight as the heel leaves the floor (its lever arm about the ankle is shorter than the ground's on the ball of the foot; higher up, the ball comes back under the ankle and the pull falls, to ${heel.tendon[Math.round((N - 1) * KEYS_DRAWN[1])].toFixed(1)} at ${Math.abs(to)}°: the Move tab's heel raise gives the same). The toes bend back at their bases and stay on the floor. As walking's push-off, and the reason the calf is so strong.` : '';
  const kneeNote = knee ? ` The tibia also turns inwards on the femur as the knee bends (most in the first 30°; ${tibialRotation(Math.abs(to), g.sex).toFixed(0)}° by ${Math.abs(to)}°): read the other way, as the knee straightens, it turns outwards and locks (the screw-home mechanism; popliteus unlocks it). The kneecap glides down the femoral groove on its ligament${g.patella ? ` (${(patellaTravel(g.patella, Math.abs(to) * DEG) * 1000).toFixed(0)} mm by ${Math.abs(to)}°)` : ''}, tilting two thirds as far as the knee bends (Hamai 2013).` : '';
  const elbowNote = mv.joint === 'elbow' && g.elbow.measured ? ` The elbow bends about the line through the trochlea and the capitulum, which is not square to the humerus: straight, the forearm angles out (${g.elbow.carrying.toFixed(0)}° on this body, the carrying angle); bent, it comes up onto the arm.` : '';
  const bladeNote = raise ? ` Past 30°, the shoulder blade turns upwards on the chest (serratus anterior and trapezius), 2° for every 3° at the shoulder joint (a simplification of Inman's variable setting phase, then roughly 2:1 of joint to blade): ${bladeShare(Math.abs(to)).toFixed(0)}° of the ${Math.abs(to)}°.` : '';
  const phases: MotionPhase[] = [
    { at: 0, name: from || mv.helper ? 'Getting into position' : 'Ready', look: [...LOOK[mv.joint](sd), ...entry.parts.map((p) => `${p}@${sd}`)], from: view,
      text: `${entry.name} (${sideWord(sd)}), ${isPrime ? 'a prime mover' : 'a helper (synergist)'} of ${lower(mv.name)}${toWord}. ${from ? `The joint is first placed at ${Math.abs(from)}°, passively, so that the movement has room.` : 'The joint starts at rest, in the anatomical position.'}${heel ? ` It is ${mv.stance!.why}.` : ''}${helperText} Gold: this muscle; green: the others that make the same movement; blue: the antagonists.` },
    { at: KEYS_DRAWN[0], name: mv.gravity === 'with' ? 'Contraction against resistance (concentric)' : 'Contraction (concentric)',
      text: `${short} contracts and shortens, pulling its insertion (${lower(entry.insertion)}) towards its origin (${lower(entry.origin)}): ${lower(mv.name)}${toWord} from ${Math.abs(from)}° to ${Math.abs(to)}°${shown}. ${primeN.length ? `Prime mover${primeN.length > 1 ? 's' : ''}: ${list(primeN)}.` : ''}${synN.length ? ` Helping: ${list(synN)}.` : ''} ${antN.length ? `The antagonist${antN.length > 1 ? 's' : ''}, ${list(antN)}, relax${antN.length > 1 ? '' : 'es'} and ${antN.length > 1 ? 'are' : 'is'} stretched (reciprocal inhibition: the spinal cord damps them as the prime mover fires).` : ''}${bladeNote}${kneeNote}${elbowNote}${heelNote}${gravityNote}` },
    { at: KEYS_DRAWN[1], name: ecc ? 'Holding (isometric)' : 'End of the range',
      text: `The joint is at ${Math.abs(to)}°. The normal range of ${lower(mv.name)} is ${rangeText(mv)} (AAOS); a real person's varies with age, sex and training. ${onBlade ? '' : 'The muscle is at its shortest and thickest: its volume is kept, so its girth grows as it shortens.'}${ecc ? ` Holding the ${heel ? 'body' : 'limb'} up against gravity, it still works, without changing length (isometric).` : ''}` },
    ecc ? { at: KEYS_DRAWN[2], name: 'Lowering (eccentric)',
      text: `Gravity now brings the ${heel ? 'body down (the heels are lowered)' : 'limb back'}, and ${short} keeps working while it lengthens, so that the joint returns slowly: an eccentric contraction (gold, dimmer, and thinning as it lengthens). For the same load a lengthening muscle needs less activation, with lower firing rates (Duchateau and Enoka 2016); how much dimmer is drawn. ${antN.length ? `${list(antN)} stay${antN.length > 1 ? '' : 's'} quiet.` : ''} Only when the ${heel ? 'heels are down' : 'limb is back at rest'} does it relax.` }
      : { at: KEYS_DRAWN[2], name: 'Relaxation',
      text: mv.gravity === 'with' ? `${short} relaxes. Standing, the way back is against gravity, so ${antWords} shorten${antN.length > 1 ? '' : 's'} to bring the joint back (concentric).` : `${short} relaxes, and ${antWords} bring${antN.length > 1 ? '' : 's'} the joint back${mv.gravityWhy ? '' : '; in the standing position gravity neither makes nor resists this movement much'}.` },
  ];
  const note = `Schematic: the joint's end angles are the normal ranges of motion (AAOS), applied at joint centres measured on this body; the way between them follows the minimum-jerk profile of voluntary movement (Flash and Hogan 1985); the tempo and the glow are drawn; the bulge is computed from the change in the muscle's length and, while it works, its fibres shortening against its tendon (Kelp 2024 at a fixed joint angle; pennation from Ward 2009), on its fleshy belly, thicker than wider by its build; its level of work is drawn (${heel ? `${HEEL_MVC_DRAWN * 100} % of a maximal contraction lifting the body` : `${ACTION_MVC_DRAWN * 100} % of a maximal contraction lifting the limb`}). Simplified: one joint at a time${mv.helper ? ' (with the helper position named in the first step)' : ''}; bones turn whole about fixed centres${raise ? '; the shoulder blade turns about one fixed axis, not along the curve of the ribs, and the collar bone follows it' : ''}${knee ? '; the knee bends about one fixed axis, with the tibia\'s turn and the kneecap\'s glide added, not the condyles\' rolling and sliding' : ''}${mv.joint === 'ankle' && mv.dof === 'an.inv' ? '; inversion and eversion are one turn about the subtalar axis (van den Bogert 1994), the talus staying in the ankle; the midfoot joints\' share is not separated' : ''}${mv.joint === 'neck' ? '; the neck turns at two levels, each by half' : ''}; tendons do not slide and muscles do not slide over one another, so near the end of a range soft tissue may pass into its neighbour; the muscle's change of length is a straight line between its ends. ${ctx.sex === 'f' ? 'The female body is given the same angles (the tibia\'s rotation is the women\'s mean).' : ''}`;
  const motion: Motion = { kind: 'schematic', seconds: REP_SECONDS_DRAWN, shown: REP_SHOWN_DRAWN, loop: true, span: `One slow repetition of ${lower(mv.name)}`, scale: 'The tempo is drawn: a muscle can move the joint much faster (a throw) or more slowly.', note, phases, tracks };
  return { key: `act-${mv.key}`, name: mv.joint === 'neck' && mv.toward ? `${mv.name.replace(/ to the (same|opposite) side$/, '')}${toWord}` : mv.name, motion };
}
function dedupe(w: Who[]) { const seen = new Set<string>(); return w.filter((x) => { const k = `${x.m.key}@${x.sd}`; if (seen.has(k)) return false; seen.add(k); return true; }); }

/** a joint moved through each of its movements in turn */
function romState(joint: JointKey, sd: 'l' | 'r', geo: Record<'l' | 'r', Geo>, sex: 'm' | 'f'): BodyState | null {
  const g = geo[sd], s = g.s, rom = JOINT_ROM.find((j) => j.joint === joint)!;
  if (joint === 'neck' && !g.neck) return null;
  // the neck: both ways for the side bend and the turn
  const steps: { mv: Move; sgn: number; label: string }[] = [];
  for (const k of rom.moves) {
    const mv = moveOf(k)!;
    if (mv.joint === 'neck' && mv.toward) { steps.push({ mv, sgn: 1, label: `${mv.name.replace(/ to the same side$/, '')} to the ${sideWord(sd)}` }, { mv, sgn: -1, label: `${mv.name.replace(/ to the same side$/, '')} to the ${sideWord(other(sd))}` }); }
    else steps.push({ mv, sgn: 1, label: mv.name });
  }
  const n = steps.length, ts = Array.from({ length: N * 2 }, (_, i) => i / (N * 2 - 1));
  const seg = (t: number) => { const i = Math.min(n - 1, Math.floor(t * n)); return { i, u: t * n - i }; };
  const dofs = [...new Set(steps.map((x) => x.mv.dof))];
  const angleOf = (d: DofKey) => (t: number) => { const { i, u } = seg(t), st = steps[i]; return st.mv.dof !== d ? 0 : rep(u, 0, endsOf(st.mv).to) * st.sgn; };
  const curves: Partial<Record<DofKey, Curve>> = {};
  for (const d of dofs) curves[d] = ts.map((t) => angleOf(d)(t) * DEG);
  const limbs: Limb[] = [];
  // helpers inside each movement's own step
  for (const [i, st] of steps.entries()) {
    const hp = st.mv.helper; if (!hp) continue;
    const on = (t: number) => { const q = seg(t); return q.i === i ? (hp.follow ? Math.abs(angleOf(st.mv.dof)(t)) * hp.deg : helperOn(q.u) * hp.deg) : 0; };
    if (hp.other) { const og = geo[other(sd)], prev = limbs.find((l) => l.side === og.sd); if (!prev) limbs.push(limbFor(LIMB_OF[hp.dof], og, { [hp.dof]: ts.map((t) => on(t) * DEG) }, og.s)); }
    else { const c = curves[hp.dof]; curves[hp.dof] = ts.map((t, k) => (c ? c[k] : 0) + on(t) * DEG); }
  }
  // raising the arm overhead: the shoulder blade's share (2:1 rhythm), turned first
  const raiseDeg = (t: number) => Math.max(0, angleOf('sh.flex')(t)) + Math.max(0, angleOf('sh.abd')(t));
  const blade = joint === 'shoulder' && g.girdle ? ts.map((t) => bladeShare(raiseDeg(t)) * DEG) : undefined;
  limbs.unshift(limbFor(LIMB_OF[steps[0].mv.dof], g, curves, s, { blade }));
  const phases: MotionPhase[] = steps.map((st, i) => {
    const e = endsOf(st.mv), pr = named(movers(st.sgn < 0 ? { ...st.mv, toward: 'other' } : st.mv, sd, true));
    const shownTo = st.mv.why ?? `shown to its end, ${st.mv.range}°`;
    return { at: i / n, name: st.label, look: LOOK[joint](sd), from: viewOf(st.mv, s),
      text: `${st.label}: normal range ${rangeText(st.mv)} (AAOS); ${shownTo}.${st.mv.helper ? ` ${st.mv.helper.why.charAt(0).toUpperCase()}${st.mv.helper.why.slice(1)}.` : ''} ${pr.length ? `Prime mover${pr.length > 1 ? 's' : ''}: ${list(pr)}.` : ''}` };
  });
  // a joint of one movement (the elbow, the knee): the way back is a phase of its own, the opposite movement
  if (n === 1) {
    const back = moveOf(steps[0].mv.opp)!, pr = named(movers(back, sd, true));
    phases.push({ at: KEYS_DRAWN[2], name: back.name, text: `${back.name}: back to ${back.from !== undefined ? endsOf(back).to : 0}°, the rest position.${pr.length ? ` Prime mover${pr.length > 1 ? 's' : ''}: ${list(pr)}.` : ''}` });
  }
  const items: Readout[] = dofs.map((d) => ({ label: DOF_LABEL(d, sideWord(sd)), unit: '°', values: ts.map(angleOf(d)), sign: true }));
  if (blade) items.push({ label: 'Shoulder blade (upward turn, of the above)', unit: '°', values: blade.map((v) => v / DEG) });
  if (curves['kn.flex']) { const k = curves['kn.flex']; items.push({ label: 'Tibia, internal rotation', unit: '°', values: k.map((v) => tibialRotation(v / DEG, sex)), digits: 1 }); if (g.patella) items.push({ label: 'Kneecap, glide down the femur', unit: 'mm', values: k.map((v) => patellaTravel(g.patella!, v) * 1000) }); }
  for (const st of steps) items.push({ label: st.label.replace(/^(Shoulder|Elbow|Forearm|Wrist|Hip|Knee|Ankle|Foot|Neck) /, ''), unit: '°', text: rangeText(st.mv).replace('°', '') });
  const clav = blade ? clavicleTrack(g, blade) : null;
  const tracks: Track[] = [{ kind: 'limbs', limbs } as LimbsTrack, ...(clav ? [clav] : []),
    { kind: 'readout', items, note: 'Live: the joint\'s angle as shown. Steady: the normal range of each movement (AAOS, from neutral).' },
    { kind: 'trace', title: rom.label, x: { label: 'Cycle', unit: '%', min: 0, max: 100 }, y: { label: 'angle', unit: '°', min: -100, max: 170 }, height: 96, marks: [{ y: 0, label: '' }],
      times: steps.map((_, i) => ({ x: Math.round((i / n) * 1000) / 10, label: String(i + 1) })),
      series: dofs.map((d, k) => ({ name: DOF_LABEL(d, sideWord(sd)), color: COLS[k % COLS.length], values: ts.map(angleOf(d)) })) }];
  const motion: Motion = { kind: 'computed', seconds: ROM_SECONDS_DRAWN * n, shown: ROM_SHOWN_DRAWN * n, loop: true, span: `The ${lower(rom.label)}, each movement in turn`,
    scale: 'The tempo is drawn: each movement out and back in about two seconds of life, each way along the minimum-jerk profile of voluntary movement (Flash and Hogan 1985).', phases, tracks,
    note: `Computed from published ranges: each movement goes from the neutral position to the end of its normal range (AAOS) and back, at joint centres measured on this body; the way there and the tempo are drawn. Simplified: each movement is a turn about one fixed axis through the joint's centre; bones turn whole, soft tissue follows by weights, so it may stretch or pass into its neighbour at the ends of a range${joint === 'shoulder' ? '; raising the arm to 180° includes the shoulder blade\'s turn (none over the first 30°, then 2° to every 3° at the shoulder joint, 2:1 overall), about one fixed axis' : ''}${joint === 'knee' ? '; the tibia turns inwards as the knee bends (Leszko 2011, women\'s or men\'s mean) and the kneecap glides in the femoral groove on a ligament of fixed length (computed on this body)' : ''}${joint === 'elbow' ? '; the elbow bends about the oblique line through the trochlea and the capitulum, measured on this body (the carrying angle)' : ''}${joint === 'neck' ? '; the neck turns at two levels, each by half' : ''}. ${sex === 'f' ? 'The female body is given the same angles.' : ''}` };
  return { key: `rom-${joint}`, name: `Range of motion: ${lower(rom.label)}`, motion };
}

// ---------------------------------------------------------------- the motion
function build(ctx: BodyCtx): BodyState[] | null {
  const t = target ?? { muscle: 'biceps', side: 'r' as const };
  if (t.exercise) return exerciseStates(ctx, t.exercise);
  const L = geometry(ctx, 'l'), R = geometry(ctx, 'r');
  if (!L || !R) return null;
  const geo = { l: L, r: R };
  const out: BodyState[] = [];
  const joints = new Set<JointKey>();
  if (t.muscle) {
    const entry = MUSCLES.find((m) => m.key === t.muscle);
    if (!entry) return null;
    const moves = movesOf(entry);
    const first = t.move && moves.includes(t.move) ? [t.move, ...moves.filter((k) => k !== t.move)] : moves;
    for (const k of first) { const mv = moveOf(k)!, st = actionState(ctx, entry, mv, t.side, geo); if (st) { out.push(st); joints.add(mv.joint); } }
  }
  if (t.joint) joints.add(t.joint);
  for (const j of joints) { const st = romState(j, t.side, geo, ctx.sex); if (st) out.push(st); }
  return out.length ? out : null;
}

export const muscleAction: BodyMotion = {
  key: 'muscleaction', title: 'Muscle action',
  study: [], organs: [],
  needs: ['Bones of free part of lower limb.g', 'Bones of free part of upper limb.g', 'Cervical vertebrae.g'],
  build,
  sig: () => (target ? `${target.muscle ?? ''}|${target.move ?? ''}|${target.joint ?? ''}|${target.exercise ?? ''}|${target.side}` : ''),
  variants: () => [...MUSCLES.filter((m) => movesOf(m).length).map((m) => `m:${m.key}`), ...JOINT_ROM.map((j) => `j:${j.joint}`), ...EXERCISES.map((e) => `x:${e.key}`)],
  choose: (v) => { if (!v) { target = null; return; } const [k, x] = v.split(':'); target = k === 'm' ? { muscle: x, side: 'r' } : k === 'x' ? { exercise: x, side: 'r' } : { joint: x as JointKey, side: 'r' }; },
};

/** For the card: what the muscle does, in rows of text, and whether any of it can be shown on the body. */
export function actionFacts(entry: MuscleEntry) {
  const mv = movesOf(entry).map((k) => moveOf(k)!);
  return {
    moves: mv.map((m) => ({ key: m.key, name: m.name + (m.joint === 'neck' && m.toward ? (m.toward === 'same' ? ' (to its own side)' : ' (to the other side)') : ''), prime: entry.prime.includes(m.key), range: rangeText(m) })),
    other: entry.other ?? '', nerve: entry.nerve, roots: entry.roots, origin: entry.origin, insertion: entry.insertion,
    synergists: (k: string, sd: 'l' | 'r') => { const m = moveOf(k)!; return named(dedupe([...movers(m, sd, true), ...movers(m, sd, false)]).filter((w) => w.m !== entry)); },
    antagonists: (k: string, sd: 'l' | 'r') => { const m = moveOf(k)!, o = opposite(m, sd); return named(movers(o.mv, o.sd, true)); },
  };
}
export { MUSCLES, JOINT_ROM, GLENOHUMERAL_SHARE, MOVES };
