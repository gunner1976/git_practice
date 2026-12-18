/**
 * A muscle's action, and a joint's range of motion, on the whole body. Choose a muscle (its card: "Show action"): it
 * glows gold and thickens as it shortens and moves its joint through the normal range, then relaxes and the joint comes back;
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
 * How the muscle thickens: computed, roughly. Its two ends are taken as the ends of its mesh along its long axis; the
 * distance between them is followed as the joint turns (the end beyond the joint is turned with it), and since a muscle
 * keeps its volume its girth is taken to go with the square root of its shortening (as the movement rig does, ../motion.ts):
 * √(length at rest ÷ length now), between 0.88 and 1.3. That girth is drawn as a smooth bulge of the middle of the belly
 * (a `field`, which carries the skin over it out with it): the shape of the bulge is drawn, its size computed.
 */
import { sample, type Curve, type DeformTrack, type FieldTrack, type Hinge, type Limb, type LimbsTrack, type Motion, type MotionPhase, type Readout, type Track, type TraceTrack, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { ARM_REACH, GROIN_DRAWN, HAND_BONES, bounds, least, side as measureSide, type Side } from './gait.ts';
import { GLENOHUMERAL_SHARE, JOINT_ROM, MOVES, MUSCLES, moveOf, movesOf, type DofKey, type JointKey, type Move, type MuscleEntry } from './muscledata.ts';

// ---------------------------------------------------------------- drawing choices
/** where the joint eases from the part before it to the part after, metres either side of its centre (as walking: ./gait.ts) */
const KNEE_EASE_DRAWN = 0.045, ANKLE_EASE_DRAWN = 0.02, ELBOW_EASE_DRAWN = 0.035, WRIST_EASE_DRAWN = 0.015;
/** pronation twists the forearm: none at the head of the radius, all of it this share of the way down to the wrist and below. Drawn */
const TWIST_DRAWN = 0.8;
/** the neck: what belongs to it lies above the plane through the lower centre (eased from 10 mm below to 15 mm above), within 60 mm of the midline (eased over 20 mm) below the atlas, and all of the head above. Drawn */
const NECK_DRAWN = { from: -0.01, to: 0.015, half: 0.06, band: 0.02 };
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
/** girth: kept between these (as the movement rig keeps it) */
const GIRTH_MIN = 0.88, GIRTH_MAX = 1.3;
/** the lattice of the thickening field: about this spacing, metres, and at most this many points a side. Drawn */
const FIELD_STEP_DRAWN = 0.012, FIELD_MAX_DIM = 36;
/** at most this many muscles coloured besides the one chosen, of each kind (shader slots: 16 in all, two for the fields) */
const MAX_SYN = 5, MAX_ANT = 5;

// ---------------------------------------------------------------- what is shown
export interface ActionTarget { muscle?: string; move?: string; joint?: JointKey; side: 'l' | 'r' }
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
function axisOf(P: Float32Array): { a: Vec3; b: Vec3; r: number } | null {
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
interface Geo {
  S: Side; sd: 'l' | 'r'; s: number;
  radialHead: Vec3; ulnarHead: Vec3; heel: Vec3; toe: Vec3;
  neck: { low: Vec3; up: Vec3 } | null;
}
function geometry(ctx: BodyCtx, sd: 'l' | 'r'): Geo | null {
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
  return { S, sd, s: S.s, radialHead, ulnarHead, heel, toe, neck };
}

/** which limb a degree of freedom belongs to, and its hinge (centre, axis, what it carries) on this body. `ref` is the side whose direction a neck movement counts as positive */
type LimbKind = 'arm' | 'leg' | 'neck';
const LIMB_OF: Record<DofKey, LimbKind> = { 'sh.flex': 'arm', 'sh.abd': 'arm', 'sh.rot': 'arm', 'el.flex': 'arm', 'fa.pro': 'arm', 'wr.flex': 'arm', 'wr.dev': 'arm', 'hip.flex': 'leg', 'hip.abd': 'leg', 'hip.rot': 'leg', 'kn.flex': 'leg', 'an.df': 'leg', 'an.inv': 'leg', 'nk.flex': 'neck', 'nk.lat': 'neck', 'nk.rot': 'neck' };
const ARM_ORDER: DofKey[] = ['sh.flex', 'sh.abd', 'sh.rot', 'el.flex', 'fa.pro', 'wr.flex', 'wr.dev'];
const LEG_ORDER: DofKey[] = ['hip.flex', 'hip.abd', 'hip.rot', 'kn.flex', 'an.df', 'an.inv'];
const NECK_ORDER: DofKey[] = ['nk.flex', 'nk.lat', 'nk.rot'];
const X: Vec3 = [1, 0, 0], NX: Vec3 = [-1, 0, 0], DOWN: Vec3 = [0, -1, 0];
const WHOLE = { from: -1, to: -0.99 };
function hingeFor(dof: DofKey, g: Geo, curve: Curve, neckRef: number, level?: 'low' | 'up'): Hinge {
  const S = g.S, s = g.s, arm = unit(sub(S.elbow, S.shoulder)), fore = unit(sub(S.wrist, S.elbow)), hand = unit(sub(S.tip, S.wrist)), thigh = unit(sub(S.knee, S.hip));
  const h = (centre: Vec3, axis: Vec3, along?: Vec3, from?: number, to?: number): Hinge => ({ name: dof, centre, axis: unit(axis), curve, ...(along ? { along, from, to } : {}) });
  switch (dof) {
    case 'sh.flex': return h(S.shoulder, NX);
    case 'sh.abd': return h(S.shoulder, [0, 0, s], arm, WHOLE.from, WHOLE.to);
    case 'sh.rot': return h(S.shoulder, mul(arm, s), arm, WHOLE.from, WHOLE.to);
    case 'el.flex': return h(S.elbow, NX, fore, -ELBOW_EASE_DRAWN, ELBOW_EASE_DRAWN);
    case 'fa.pro': return h(g.radialHead, mul(unit(sub(g.ulnarHead, g.radialHead)), s), fore, 0.01, TWIST_DRAWN * len(sub(S.wrist, g.radialHead)));
    case 'wr.flex': return h(S.wrist, NX, hand, -WRIST_EASE_DRAWN, WRIST_EASE_DRAWN);
    case 'wr.dev': return h(S.wrist, [0, 0, s], hand, -WRIST_EASE_DRAWN, WRIST_EASE_DRAWN);
    case 'hip.flex': return h(S.hip, NX);
    case 'hip.abd': return h(S.hip, [0, 0, s], thigh, WHOLE.from, WHOLE.to);
    case 'hip.rot': return h(S.hip, mul(thigh, s), thigh, WHOLE.from, WHOLE.to);
    case 'kn.flex': return h(S.knee, X, DOWN, -KNEE_EASE_DRAWN, KNEE_EASE_DRAWN);
    case 'an.df': return h(S.ankle, NX, DOWN, -ANKLE_EASE_DRAWN, ANKLE_EASE_DRAWN);
    case 'an.inv': return h(S.ankle, mul(unit(sub(g.toe, g.heel)), -s), DOWN, -ANKLE_EASE_DRAWN, ANKLE_EASE_DRAWN);
    default: {
      const n = g.neck!, axisUp = unit(sub(n.up, n.low)), c = level === 'up' ? n.up : n.low;
      const axis: Vec3 = dof === 'nk.flex' ? X : dof === 'nk.lat' ? [0, 0, -neckRef] : mul(axisUp, neckRef);
      return level === 'up' ? h(c, axis, axisUp, -0.008, 0.008) : h(c, axis, axisUp, WHOLE.from, WHOLE.to);
    }
  }
}

/** the bones of each part of a limb, by side */
const ARM_BONES = (sd: string) => ({ humerus: [`Humerus@${sd}`], ulna: [`Ulna@${sd}`], radius: [`Radius@${sd}`], hand: HAND_BONES.map((b) => `${b}@${sd}`) });
const LEG_BONES = (sd: string) => ({ femur: [`Femur@${sd}`], shank: ['Tibia', 'Fibula', 'Patella'].map((b) => `${b}@${sd}`), foot: [`Bones of foot.g@${sd}`] });
const NECK_LOW_BONES = ['Axis (C2)', 'Vertebra C3', 'Vertebra C4', 'Vertebra C5', 'Vertebra C6', 'Hyoid bone'];
const NECK_UP_BONES = ['Atlas (C1)', 'Cranium.g', 'Auditory ossicles.g', 'Mandible', 'Teeth.g'];

/** A chain of hinges for one limb, from the trunk outwards, with the curve of each degree of freedom it needs (radians over the cycle). */
function limbFor(kind: LimbKind, g: Geo, curves: Partial<Record<DofKey, Curve>>, neckRef: number): Limb {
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
  const hinges = need.map((d) => hingeFor(d, g, curves[d] ?? zero, neckRef));
  const depth = (ds: DofKey[], before: number) => { let k = before; need.forEach((d, i) => { if (ds.includes(d)) k = Math.max(k, i + 1); }); return k; };
  const sd = g.sd, S = g.S;
  if (kind === 'arm') {
    const B = ARM_BONES(sd), dh = depth(['sh.flex', 'sh.abd', 'sh.rot'], 1), du = depth(['el.flex'], dh), dr = depth(['fa.pro'], du), dw = depth(['wr.flex', 'wr.dev'], dr);
    return { kind: 'arm', side: sd, line: [S.shoulder, S.elbow, S.wrist, S.tip], inner: ARM_REACH.inner, outer: ARM_REACH.outer, depth: ARM_REACH.depth, skin: [`Regions of upper limb.g@${sd}`], hinges,
      bones: [{ parts: B.humerus, depth: dh }, { parts: B.ulna, depth: du }, { parts: B.radius, depth: dr }, { parts: B.hand, depth: dw }] };
  }
  const B = LEG_BONES(sd), df = depth(['hip.flex', 'hip.abd', 'hip.rot'], 1), dk = depth(['kn.flex'], df), da = depth(['an.df', 'an.inv'], dk);
  return { kind: 'leg', side: sd, groin: { at: S.hip, dir: unit([g.s * GROIN_DRAWN.out, -1, 0]), from: GROIN_DRAWN.from, to: GROIN_DRAWN.to }, hinges,
    bones: [{ parts: B.femur, depth: df }, { parts: B.shank, depth: dk }, { parts: B.foot, depth: da }] };
}

// ---------------------------------------------------------------- one repetition, and one movement of a range of motion
const N = 128;
/** the angle (degrees) over one repetition: to the start, through the range, held, back, to rest */
function rep(u: number, from: number, to: number) {
  const [a, b, c, d] = KEYS_DRAWN;
  if (u < a) return from * smooth(u / a);
  if (u < b) return from + (to - from) * smooth((u - a) / (b - a));
  if (u < c) return to;
  if (u < d) return to + (from - to) * smooth((u - c) / (d - c));
  return from * (1 - smooth((u - d) / (1 - d)));
}
/** how far through the movement: 0 at its start, 1 at its end */
function progress(u: number) { const [a, b, c, d] = KEYS_DRAWN; return u < a ? 0 : u < b ? smooth((u - a) / (b - a)) : u < c ? 1 : u < d ? 1 - smooth((u - c) / (d - c)) : 0; }
/** a helper set first and taken away last */
function helperOn(u: number) { const [a, , , d] = KEYS_DRAWN; return u < a ? smooth(u / a) : u < d ? 1 : 1 - smooth((u - d) / (1 - d)); }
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
interface Who { m: MuscleEntry; sd: 'l' | 'r' }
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

// ---------------------------------------------------------------- the thickening of the muscles that change length
interface Belly { a: Vec3; ax: Vec3; L: number; r: number }
/** a field that swells (or thins) each muscle by its girth at each moment; one curve, that of the first muscle (the others scaled to it) */
function thicken(ctx: BodyCtx, who: Who[], lengthAt: (a: Vec3, b: Vec3, u: number) => [Vec3, Vec3], ts: number[]): { field: FieldTrack | null; lens: number[][] } {
  const bellies: { b: Belly; k: number[] }[] = [], lens: number[][] = [];
  for (const w of who) {
    const P = new Float32Array(w.m.parts.flatMap((p) => Array.from(ctx.points(`${p}@${w.sd}`, 1500))));
    const A = axisOf(P);
    if (!A) { lens.push([]); continue; }
    const L0 = len(sub(A.b, A.a)), ls = ts.map((u) => { const [p, q] = lengthAt(A.a, A.b, u); return len(sub(q, p)); });
    lens.push(ls.map((l) => l - L0));
    const k = ls.map((l) => Math.min(GIRTH_MAX, Math.max(GIRTH_MIN, Math.sqrt(L0 / l))) - 1);
    if (k.every((x) => Math.abs(x) < 0.01)) continue;
    bellies.push({ b: { a: A.a, ax: unit(sub(A.b, A.a)), L: L0, r: A.r }, k });
  }
  if (!bellies.length) return { field: null, lens };
  // one curve for the whole field: the largest change; each muscle's own size goes into the lattice at that muscle's share of it
  const lead = bellies.reduce((best, x) => (Math.max(...x.k.map(Math.abs)) > Math.max(...best.k.map(Math.abs)) ? x : best));
  const peak = lead.k.reduce((p, x) => (Math.abs(x) > Math.abs(p) ? x : p), 0) || 1;
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const { b } of bellies) for (const p of [b.a, add(b.a, mul(b.ax, b.L))]) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - b.r - 0.035); hi[i] = Math.max(hi[i], p[i] + b.r + 0.035); }
  const dims = [0, 1, 2].map((i) => Math.max(4, Math.min(FIELD_MAX_DIM, Math.ceil((hi[i] - lo[i]) / FIELD_STEP_DRAWN) + 1))) as [number, number, number];
  const values = new Float32Array(dims[0] * dims[1] * dims[2] * 3);
  const sm = (a: number, b: number, x: number) => smooth((x - a) / (b - a));
  for (let z = 0, i = 0; z < dims[2]; z++) for (let y = 0; y < dims[1]; y++) for (let x = 0; x < dims[0]; x++, i++) {
    const p: Vec3 = [lo[0] + ((hi[0] - lo[0]) * x) / (dims[0] - 1), lo[1] + ((hi[1] - lo[1]) * y) / (dims[1] - 1), lo[2] + ((hi[2] - lo[2]) * z) / (dims[2] - 1)];
    const d: Vec3 = [0, 0, 0];
    for (const { b, k } of bellies) {
      const share = k.reduce((p2, x2) => (Math.abs(x2) > Math.abs(p2) ? x2 : p2), 0) / peak;   // this muscle's largest change, against the lead's
      const v = sub(p, b.a), t = dot(v, b.ax) / b.L;
      if (t <= 0 || t >= 1) continue;
      const rv = sub(v, mul(b.ax, t * b.L)), dist = len(rv);
      if (dist < 1e-5 || dist >= b.r + 0.03) continue;
      // as the movement rig swells a muscle: most at the middle of the belly, carried out to the surface, fading just beyond it
      const gain = peak * share * 4 * t * (1 - t) * Math.min(dist, b.r) * (1 - sm(b.r + 0.012, b.r + 0.03, dist)) / dist;
      d[0] += rv[0] * gain; d[1] += rv[1] * gain; d[2] += rv[2] * gain;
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

/** the action of one muscle in one of its movements */
function actionState(ctx: BodyCtx, entry: MuscleEntry, mv: Move, sd: 'l' | 'r', geo: Record<'l' | 'r', Geo>): BodyState | null {
  const g = geo[sd], s = g.s, ts = Array.from({ length: N }, (_, i) => i / (N - 1));
  if (LIMB_OF[mv.dof] === 'neck' && !g.neck) return null;
  const { from, to } = endsOf(mv), sgn = mv.joint === 'neck' && mv.toward === 'other' ? -1 : 1;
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
  limbs.push(limbFor(kind, g, curves, s));
  if (mv.helper?.other) {
    const hp = mv.helper, og = geo[other(sd)];
    limbs.push(limbFor(LIMB_OF[hp.dof], og, { [hp.dof]: ts.map((u) => helperOn(u) * hp.deg * DEG) }, og.s));
    helperText = ` ${hp.why.charAt(0).toUpperCase()}${hp.why.slice(1)}.`;
  }
  // the length of a muscle at each moment: the end past the joint turned with it (the joint's own hinge only)
  const hinge = limbs[0].hinges.find((h) => h.name === mv.dof)!;
  const distalDir: Vec3 = hinge.along ?? (kind === 'arm' ? unit(sub(g.S.elbow, g.S.shoulder)) : kind === 'leg' ? unit(sub(g.S.knee, g.S.hip)) : [0, 1, 0]);
  const lengthAt = (a: Vec3, b: Vec3, u: number): [Vec3, Vec3] => {
    const th = angle(u) * DEG, c = hinge.centre, ax = unit(hinge.axis);
    const pa = dot(sub(a, c), distalDir), pb = dot(sub(b, c), distalDir), off = (hinge.from ?? 0) < -0.5 ? 0 : hinge.from ?? 0;   // (a hinge that carries the whole limb: what lies past its centre)
    const ta = pa > off + 0.005 ? turn(a, c, ax, th) : a, tb = pb > off + 0.005 ? turn(b, c, ax, th) : b;
    return [ta, tb];
  };
  // who is lit: the muscle chosen, the others that make the movement, the antagonists
  const self: Who = { m: entry, sd }, both: Who[] = entry.both?.includes(mv.key) ? [{ m: entry, sd: other(sd) }] : [];
  const same = [...movers(mv, sd, true), ...movers(mv, sd, false)].filter((w) => !(w.m === entry && (w.sd === sd || both.length)));
  const opp = opposite(mv, sd), ant = movers(opp.mv, opp.sd, true);
  const antagonists = (ant.length ? ant : movers(opp.mv, opp.sd, false)).filter((w) => w.m !== entry || w.sd !== sd);
  const syn = dedupe(same).slice(0, MAX_SYN), antL = dedupe(antagonists).slice(0, MAX_ANT);
  const lvl = ts.map(progress);
  const tracks: Track[] = [{ kind: 'limbs', limbs } as LimbsTrack];
  const thickPrime = thicken(ctx, [self, ...both], lengthAt, ts), thickAnt = thicken(ctx, antL.slice(0, 2), lengthAt, ts);
  if (thickPrime.field) tracks.push(thickPrime.field);
  if (thickAnt.field) tracks.push(thickAnt.field);
  for (const w of [self, ...both]) for (const p of w.m.parts) tracks.push(colourTrack(`${p}@${w.sd}`, PRIME_DRAWN, lvl.map((l) => PRIME_REST_DRAWN + (PRIME_MAX_DRAWN - PRIME_REST_DRAWN) * l)));
  for (const w of antL) for (const p of w.m.parts.slice(0, 2)) tracks.push(colourTrack(`${p}@${w.sd}`, ANT_DRAWN, lvl.map((l) => ANT_MAX_DRAWN * l)));
  for (const w of syn) for (const p of w.m.parts.slice(0, 2)) tracks.push(colourTrack(`${p}@${w.sd}`, SYN_DRAWN, lvl.map((l) => SYN_MAX_DRAWN * l)));
  // keep within the shader's slots: the fields first, then the muscle chosen, the antagonists, the synergists
  let slots = 0; const kept = tracks.filter((t) => (t.kind === 'deform' || t.kind === 'field' ? ++slots <= 16 : true));
  const dL = thickPrime.lens[0] ?? [];
  const sideName = sideWord(mv.joint === 'neck' && mv.toward ? (mv.toward === 'same' ? sd : other(sd)) : sd);
  const items: Readout[] = [
    { label: DOF_LABEL(mv.dof, sideWord(sd)), unit: '°', values: ts.map(angle), sign: true },
    ...(dL.length ? [{ label: `${entry.name.replace(/ \(.*\)$/, '').replace(/,.*$/, '')}, end to end`, unit: 'mm', values: dL.map((v) => v * 1000), sign: true } as Readout] : []),
    { label: `Normal range (${lower(mv.name.replace(/^(Shoulder|Elbow|Forearm|Wrist|Hip|Knee|Ankle|Foot|Neck) /, ''))})`, unit: '', text: rangeText(mv) },
    { label: 'Shown', unit: '°', text: `${Math.abs(from)} → ${Math.abs(to)}` },
  ];
  tracks.length = 0; tracks.push(...kept);
  tracks.push({ kind: 'readout', items, note: `The angle is the joint's, as shown (${Math.abs(from)}° to ${Math.abs(to)}°); the normal range is the AAOS value. The change in length is computed on this body between the two ends of the muscle's mesh as the joint turns (a straight line, not the path round the bone): it drives how much the muscle thickens.` } as Track);
  tracks.push({ kind: 'trace', title: JOINT_LABEL[mv.joint], x: { label: 'Repetition', unit: '%', min: 0, max: 100 }, y: { label: 'angle', unit: '°', min: Math.min(0, from * sgn, to * sgn) - 10, max: Math.max(0, from * sgn, to * sgn) + 10 }, height: 84,
    marks: [{ y: 0, label: '' }, ...(mv.range ? [{ y: mv.sign * mv.range * sgn, label: `normal ${mv.sign * mv.range > 0 ? '' : '−'}${mv.range}°` }] : [])],
    series: [{ name: mv.name, color: COLS[0], values: ts.map(angle) }] } as TraceTrack);
  const primeN = named(movers(mv, sd, true)), synN = named(syn).filter((n) => n !== entry.name.replace(/ \(.*\)$/, '')), antN = named(antL);
  const isPrime = entry.prime.includes(mv.key);
  const toWord = mv.joint === 'neck' && mv.toward ? ` to the ${sideName}` : '';
  const shown = mv.why ? ` (${mv.why})` : '';
  // seen from behind if the muscle lies behind the joint's centre (the glutei, the hamstrings, the rotator cuff at the back)
  const own = centroid(new Float32Array(entry.parts.flatMap((p) => Array.from(ctx.points(`${p}@${sd}`, 400)))));
  const jc = kind === 'neck' ? g.neck!.low : { shoulder: g.S.shoulder, elbow: g.S.elbow, forearm: g.S.elbow, wrist: g.S.wrist, hip: g.S.hip, knee: g.S.knee, ankle: g.S.ankle, neck: g.S.shoulder }[mv.joint];
  const view = viewOf(mv, s, own[2] < jc[2] - 0.005);
  const phases: MotionPhase[] = [
    { at: 0, name: from || mv.helper ? 'Getting into position' : 'Ready', look: [...LOOK[mv.joint](sd), ...entry.parts.map((p) => `${p}@${sd}`)], from: view,
      text: `${entry.name} (${sideWord(sd)}), ${isPrime ? 'a prime mover' : 'a helper (synergist)'} of ${lower(mv.name)}${toWord}. ${from ? `The joint is first placed at ${Math.abs(from)}°, passively, so that the movement has room.` : 'The joint starts at rest, in the anatomical position.'}${helperText} Gold: this muscle; green: the others that make the same movement; blue: the antagonists.` },
    { at: KEYS_DRAWN[0], name: 'Contraction (concentric)',
      text: `${entry.name.replace(/ \(.*\)$/, '')} contracts and shortens, pulling its insertion (${lower(entry.insertion)}) towards its origin (${lower(entry.origin)}): ${lower(mv.name)}${toWord} from ${Math.abs(from)}° to ${Math.abs(to)}°${shown}. ${primeN.length ? `Prime mover${primeN.length > 1 ? 's' : ''}: ${list(primeN)}.` : ''}${synN.length ? ` Helping: ${list(synN)}.` : ''} ${antN.length ? `The antagonist${antN.length > 1 ? 's' : ''}, ${list(antN)}, relax${antN.length > 1 ? '' : 'es'} and ${antN.length > 1 ? 'are' : 'is'} stretched (reciprocal inhibition: the spinal cord damps them as the prime mover fires).` : ''}` },
    { at: KEYS_DRAWN[1], name: 'End of the range',
      text: `The joint is at ${Math.abs(to)}°. The normal range of ${lower(mv.name)} is ${rangeText(mv)} (AAOS); a real person's varies with age, sex and training. The muscle is at its shortest and thickest: its volume is kept, so its girth grows as it shortens.` },
    { at: KEYS_DRAWN[2], name: 'Relaxation',
      text: `The muscle relaxes and the joint comes back. In life a limb lowered against gravity is controlled by this same muscle lengthening while it still works (an eccentric contraction); here it is simply shown relaxing.` },
  ];
  const note = `Schematic: the joint's end angles are the normal ranges of motion (AAOS), applied at joint centres measured on this body; the tempo, the glow and the shape of the bulge are drawn, the size of the bulge computed from the change in the muscle's length. Simplified: one joint at a time${mv.helper ? ' (with the helper position named in the first step)' : ''}; bones turn whole about a fixed centre (no gliding of joint surfaces${mv.joint === 'shoulder' ? ', and the shoulder blade does not turn on the chest' : ''}${mv.joint === 'ankle' && mv.dof === 'an.inv' ? ', and inversion and eversion are turned about the ankle\'s centre with the whole foot, talus included, where in life the talus stays in the ankle and the foot turns under it' : ''}${mv.joint === 'neck' ? '; the neck turns at two levels, each by half' : ''}); tendons do not slide and muscles do not slide over one another, so near the end of a range soft tissue may pass into its neighbour; the muscle's change of length is a straight line between its ends. ${ctx.sex === 'f' ? 'The female body is given the same angles.' : ''}`;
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
  limbs.unshift(limbFor(LIMB_OF[steps[0].mv.dof], g, curves, s));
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
  for (const st of steps) items.push({ label: st.label.replace(/^(Shoulder|Elbow|Forearm|Wrist|Hip|Knee|Ankle|Foot|Neck) /, ''), unit: '°', text: rangeText(st.mv).replace('°', '') });
  const tracks: Track[] = [{ kind: 'limbs', limbs } as LimbsTrack,
    { kind: 'readout', items, note: 'Live: the joint\'s angle as shown. Steady: the normal range of each movement (AAOS, from neutral).' },
    { kind: 'trace', title: rom.label, x: { label: 'Cycle', unit: '%', min: 0, max: 100 }, y: { label: 'angle', unit: '°', min: -100, max: 170 }, height: 96, marks: [{ y: 0, label: '' }],
      times: steps.map((_, i) => ({ x: Math.round((i / n) * 1000) / 10, label: String(i + 1) })),
      series: dofs.map((d, k) => ({ name: DOF_LABEL(d, sideWord(sd)), color: COLS[k % COLS.length], values: ts.map(angleOf(d)) })) }];
  const motion: Motion = { kind: 'computed', seconds: ROM_SECONDS_DRAWN * n, shown: ROM_SHOWN_DRAWN * n, loop: true, span: `The ${lower(rom.label)}, each movement in turn`,
    scale: 'The tempo is drawn: each movement out and back in about two seconds of life.', phases, tracks,
    note: `Computed from published ranges: each movement goes from the neutral position to the end of its normal range (AAOS) and back, at joint centres measured on this body; the way there and the tempo are drawn. Simplified: each movement is a turn about one fixed axis through the joint's centre; bones turn whole, soft tissue follows by weights, so it may stretch or pass into its neighbour at the ends of a range${joint === 'shoulder' ? '; the shoulder blade does not move, so raising the arm is shown to 120°' : ''}${joint === 'neck' ? '; the neck turns at two levels, each by half' : ''}. ${sex === 'f' ? 'The female body is given the same angles.' : ''}` };
  return { key: `rom-${joint}`, name: `Range of motion: ${lower(rom.label)}`, motion };
}

// ---------------------------------------------------------------- the motion
function build(ctx: BodyCtx): BodyState[] | null {
  const t = target ?? { muscle: 'biceps', side: 'r' as const };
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
  sig: () => (target ? `${target.muscle ?? ''}|${target.move ?? ''}|${target.joint ?? ''}|${target.side}` : ''),
  variants: () => [...MUSCLES.filter((m) => movesOf(m).length).map((m) => `m:${m.key}`), ...JOINT_ROM.map((j) => `j:${j.joint}`)],
  choose: (v) => { if (!v) { target = null; return; } const [k, x] = v.split(':'); target = k === 'm' ? { muscle: x, side: 'r' } : { joint: x as JointKey, side: 'r' }; },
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
