/**
 * Muscles working together in whole-body exercises: a squat, a hip hinge, a heel raise, a push-up, a plank, a chin-up,
 * a biceps curl, an overhead triceps extension and an overhead press, on this body. Chosen under the muscle-action
 * player ("Exercises"); console: `anatomy.motion.action({ exercise: 'squat', side: 'r' })`.
 *
 * What it is, plainly.
 *  - Kinematics: the end angles are published where a study gave them (the squat, the push-up's elbow, the chin-up's
 *    elbow; ./exercisedata.ts), drawn otherwise, and the way between follows the minimum-jerk profile (Flash and Hogan
 *    1985). What must stay on the floor or the bar is solved for on this body's joint centres: the squat's and the
 *    hinge's trunk lean (feet flat) and the lift and forward move of the whole body (feet where they stand); the
 *    push-up's and plank's body angle about the toes and the shoulder angle (hands or elbows on the floor below the
 *    shoulders); the chin-up's shoulder angle and the body's rise (hands on the bar). Bones are moved whole by the
 *    `limbs` track, soft tissue by the movement rig's weights.
 *  - Activation: each muscle's brightness is its level (% MVIC) from EMG where a study measured it, else from its
 *    role (./exercisedata.ts says which, muscle by muscle), times a share for what it is doing at that moment:
 *    shortening (concentric) 1, lengthening while working (eccentric) ECC_SHARE_DRAWN, holding a share that follows the
 *    external moment the load makes about the joints it crosses at that moment (`demandOf`: standard statics, Winter,
 *    Biomechanics and Motor Control of Human Movement, ch. 5; not opened), so a press held locked out overhead is light
 *    and a curl held at 90° heavy; stabilisers steady; antagonists dark and blue as they are stretched. The time
 *    course is drawn from the phase, not recorded. The glow itself is schematic.
 *  - Contraction type is computed: from each muscle's length change, worked out from the joint angles through its
 *    moment arms (./exercisedata.ts), and whether it is working; for the stabilisers too.
 *  - Muscle physics: a Hill-type model (./hill.ts): the featured muscle's normalised fibre length and speed give its
 *    operating point on the force–length and force–velocity curves; its bulge is computed at constant volume from its
 *    change in length and its activation (./muscleaction.ts `thicken`): the belly also shortens, and thickens, as its
 *    working fibres stretch the tendon, so a muscle held at one length (the plank) firms a little too.
 *  - Joint moments (the squat, the hinge): quasi-static, from body-segment proportions (Winter, after Dempster).
 */
import type { Curve, FieldTrack, Hinge, Limb, LimbsTrack, Motion, MotionPhase, Readout, Track, TraceTrack, Vec3, VectorTrack } from '../motionspec.ts';
import type { BodyCtx, BodyState } from './index.ts';
import { bounds, least, LEG_SKIN, legHinges, limbGeo, side, TOES, type LimbGeo } from './gait.ts';
import { axisOf, bladeShare, clavicleTrack, geometry, heelRaiseOf, limbFor, mj, thicken, type Geo, type Who } from './muscleaction.ts';
import { MUSCLES, type MuscleEntry } from './muscledata.ts';
import { patellaCurves, patellaTravel, tibialRotation } from './patella.ts';
import { EXERCISES, ROLE_LEVEL, type ExMuscle, type ExSpec, type J } from './exercisedata.ts';
import { MAX_SLOTS } from '../motionspec.ts';
import { curvePoints, fL, fP, fV, VMAX_DRAWN } from './hill.ts';

// ---------------------------------------------------------------- choices
/** samples over one repetition */
const N = 128;
/** a lengthening (eccentric) contraction is drawn at this share of the concentric brightness, as in a muscle's action (Duchateau and Enoka 2016: lower activation for the same load). The share is drawn */
const ECC_SHARE_DRAWN = 0.6;
/** a muscle holding its length where the load makes no moment about its joints (standing tall, arms locked out) glows at this share of its level, and at the full level where that moment is largest over the repetition. Drawn */
const ISO_REST_DRAWN = 0.2;
/** shown this many times slower than life. Drawn */
const SLOW_DRAWN = 4;
/** a muscle's length changing slower than this (metres a second, in life) is taken as holding its length. Drawn */
const ISO_SPEED_DRAWN = 0.004;
/** a muscle that keeps its length is swollen by its work (./muscleaction.ts `thicken`) where its activation reaches this share of MVIC at some moment. Drawn */
const WORKS_DRAWN = 0.1;
/** colours: prime movers gold, synergists green, stabilisers violet, antagonists blue (stretched, quiet). Drawn */
const COL: Record<ExMuscle['role'], [number, number, number]> = { prime: [1, 0.8, 0.12], syn: [0.45, 0.95, 0.4], stab: [0.72, 0.5, 1], ant: [0.2, 0.5, 1] };
/** within this much of the optimal length a fibre is said to be on the plateau of its force–length curve. Drawn */
const FL_PLATEAU_DRAWN = 0.03;
const GLOW_DRAWN = 0.35, GLOW_MIN_DRAWN = 0.12, GLOW_SPAN_DRAWN = 0.8, ANT_MAX_DRAWN = 0.55;
/** the wrist's centre lies this far above the floor with the palm flat; the elbow's centre with the forearm on the floor. Drawn */
const WRIST_UP_DRAWN = 0.035, ELBOW_UP_DRAWN = 0.035;
/** the bar: this many dots (a vector track holds at most 8), from a fifth of the grip beyond one hand to as far beyond the other. Drawn */
const BAR_DOTS_DRAWN = 8;
/** the view takes in the hands raised overhead: this far above the shoulder joint. Drawn */
const OVERHEAD_DRAWN = 0.72;
/** a body of 70 kg for the statics (as the heel raise). Drawn */
const BODY_KG = 70, G = 9.81;
/** Body-segment proportions (Winter, Biomechanics and Motor Control of Human Movement, table 4.1, from Dempster 1955; not opened for this build): head, arms and trunk 0.678 of the mass, its centre 0.626 of the way from the hip to the shoulder; each thigh 0.100, its centre 0.433 of the way from the hip to the knee */
const HAT_MASS = 0.678, HAT_COM = 0.626, THIGH_MASS = 0.100, THIGH_COM = 0.433;
/** each leg (shank) 0.0465 of the mass, its centre 0.433 of the way from the knee to the ankle (the same table; not opened): only for the ankle's share of the load, which is not shown as a number */
const SHANK_MASS = 0.0465, SHANK_COM = 0.433;
const COLS = ['#e0a458', '#7fc4ff', '#9ad17f', '#e58ca0'];

// ---------------------------------------------------------------- small helpers
const DEG = Math.PI / 180, X: Vec3 = [1, 0, 0];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, mul(sub(b, a), t));
function turnP(p: Vec3, c: Vec3, a: Vec3, angle: number): Vec3 {
  const v = sub(p, c), co = Math.cos(angle), si = Math.sin(angle), d = dot(a, v);
  const x: Vec3 = [a[1] * v[2] - a[2] * v[1], a[2] * v[0] - a[0] * v[2], a[0] * v[1] - a[1] * v[0]];
  return [c[0] + v[0] * co + x[0] * si + a[0] * d * (1 - co), c[1] + v[1] * co + x[1] * si + a[1] * d * (1 - co), c[2] + v[2] * co + x[2] * si + a[2] * d * (1 - co)];
}
const short = (m: MuscleEntry) => m.name.replace(/ \(.*\)$/, '');
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** one root of f on [lo, hi] near a guess: Newton from the guess, falling back to bisection */
function solve1(f: (x: number) => number, guess: number, lo: number, hi: number): number {
  let x = guess;
  for (let i = 0; i < 30; i++) { const y = f(x); if (Math.abs(y) < 1e-6) return x; const d = (f(x + 0.01) - y) / 0.01; if (!Number.isFinite(d) || Math.abs(d) < 1e-9) break; const nx = x - y / d; if (nx < lo || nx > hi || !Number.isFinite(nx)) break; x = nx; }
  if (Math.abs(f(x)) < 1e-4) return x;
  let a = lo, b = hi, fa = f(a);
  if (fa * f(b) > 0) return guess;
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2, fm = f(m); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } }
  return (a + b) / 2;
}
/** two unknowns: Newton with a numerical Jacobian, damped */
function solve2(F: (x: number, y: number) => [number, number], x0: number, y0: number): [number, number] {
  let x = x0, y = y0;
  for (let i = 0; i < 40; i++) {
    const [f1, f2] = F(x, y); if (Math.hypot(f1, f2) < 1e-6) break;
    const h = 0.01, [a1, a2] = F(x + h, y), [b1, b2] = F(x, y + h);
    const j11 = (a1 - f1) / h, j21 = (a2 - f2) / h, j12 = (b1 - f1) / h, j22 = (b2 - f2) / h, det = j11 * j22 - j12 * j21;
    if (Math.abs(det) < 1e-12) break;
    let dx = (j22 * f1 - j12 * f2) / det, dy = (-j21 * f1 + j11 * f2) / det;
    const m = Math.max(Math.abs(dx), Math.abs(dy)); if (m > 15) { dx *= 15 / m; dy *= 15 / m; }
    x -= dx; y -= dy;
  }
  return [x, y];
}

// ---------------------------------------------------------------- the rig: this body's chains
interface ArmRig { g: Geo; tpl: Limb; blade: boolean }
interface LegRig { G0: LimbGeo; hinges: ReturnType<typeof legHinges> }
interface Rig { ctx: BodyCtx; arm: Record<'l' | 'r', ArmRig>; leg: Record<'l' | 'r', LegRig>; geo: Record<'l' | 'r', Geo>; floor: number; hips: Vec3 }
interface ArmA { f: number; e: number; w: number }
interface LegA { hip: number; knee: number; ankle: number; toes: number }
function armAngle(h: Hinge, a: ArmA) {
  switch (h.name) {
    case 'blade': return bladeShare(Math.max(0, a.f)) * DEG;
    case 'unblade': return -bladeShare(Math.max(0, a.f)) * DEG;
    case 'sh.flex': return a.f * DEG;
    case 'el.flex': return a.e * DEG;
    case 'wr.flex': return a.w * DEG;
    default: return 0;
  }
}
function legAngle(i: number, a: LegA, sex: 'm' | 'f') { return [a.hip, 0, 0, a.knee, tibialRotation(Math.max(0, a.knee), sex), a.ankle, a.toes][i] * DEG; }
/** a point carried by an arm's hinges at these angles (in the body as it stands) */
function armFk(R: ArmRig, a: ArmA, p: Vec3): Vec3 { const H = R.tpl.hinges; for (let i = H.length - 1; i >= 0; i--) p = turnP(p, H[i].centre, unit(H[i].axis), armAngle(H[i], a)); return p; }
function legFk(R: LegRig, a: LegA, p: Vec3, sex: 'm' | 'f', upto = 7): Vec3 { const H = R.hinges; for (let i = Math.min(upto, H.length) - 1; i >= 0; i--) p = turnP(p, H[i].centre, unit(H[i].axis as Vec3), legAngle(i, a, sex)); return p; }
/** the whole body's pitch about `c` (radians; + the top forwards) and its move */
const rootP = (p: Vec3, c: Vec3, pitch: number, shift: Vec3 = [0, 0, 0]) => add(turnP(p, c, X, pitch), shift);

function rigOf(ctx: BodyCtx, blade: boolean): Rig | null {
  const L = side(ctx, 'l'), R = side(ctx, 'r'), gl = geometry(ctx, 'l'), gr = geometry(ctx, 'r');
  if (!L || !R || !gl || !gr) return null;
  const Gl = limbGeo(ctx, L), Gr = limbGeo(ctx, R);
  const z = [0, 0];
  const arm = (g: Geo): ArmRig => { const b = blade && !!g.girdle; return { g, blade: b, tpl: limbFor('arm', g, { 'sh.flex': z, 'el.flex': z, 'wr.flex': z }, g.s, { blade: b ? [0, 1] : undefined }) }; };
  return { ctx, arm: { l: arm(gl), r: arm(gr) }, leg: { l: { G0: Gl, hinges: legHinges(Gl) }, r: { G0: Gr, hinges: legHinges(Gr) } }, geo: { l: gl, r: gr },
    floor: Math.min(bounds(L.foot).lo[1], bounds(R.foot).lo[1]), hips: mid(L.hip, R.hip) };
}
/** the final limbs from the solved angles (degrees, per sample) */
function armLimb(R: ArmRig, A: ArmA[]): Limb {
  const c = (k: keyof ArmA) => A.map((a) => a[k] * DEG);
  return limbFor('arm', R.g, { 'sh.flex': c('f'), 'el.flex': c('e'), 'wr.flex': c('w') }, R.g.s, { blade: R.blade ? A.map((a) => bladeShare(Math.max(0, a.f)) * DEG) : undefined });
}
function legLimb(R: LegRig, A: LegA[], sex: 'm' | 'f'): Limb {
  const G0 = R.G0, sd = G0.sd;
  const hinges = R.hinges.map((h, i) => ({ ...h, curve: A.map((a) => legAngle(i, a, sex)) }));
  const pc = G0.patella ? patellaCurves(G0.patella, hinges[3].curve.map((v) => Math.max(0, v))) : null;
  const kneecap = G0.patella && pc ? { parts: [`Patella@${sd}`], depth: 3, turn: { centre: G0.patella.middle, axis: X, curve: pc.turn, shift: pc.shift } } : { parts: [`Patella@${sd}`], depth: 5 };
  return { kind: 'leg', side: sd, skin: LEG_SKIN(sd), groin: { at: G0.S.hip, dir: unit([G0.S.s * 0.45, -1, 0]), from: -0.035, to: 0.045 }, hinges,
    bones: [{ parts: [`Femur@${sd}`], depth: 3 }, { parts: ['Tibia', 'Fibula'].map((b) => `${b}@${sd}`), depth: 5 }, kneecap, { parts: TOES.map((b) => `${b}@${sd}`), depth: 7 }, { parts: [`Bones of foot.g@${sd}`], depth: 6 }] };
}

// ---------------------------------------------------------------- one repetition: its timing
interface Rep { T: number; keys: [number, number, number, number]; p: number[]; dir: number[] }
function repOf(sp: ExSpec): Rep {
  const t = sp.tempo, T = t.holdStart + t.a + t.holdEnd + t.b;
  const k0 = t.holdStart / T, k1 = (t.holdStart + t.a) / T, k2 = (t.holdStart + t.a + t.holdEnd) / T, k3 = 1;
  const ts = Array.from({ length: N }, (_, i) => i / (N - 1));
  const still = sp.kind === 'plank';
  const p = ts.map((u) => (still ? 0 : u < k0 ? 0 : u < k1 ? mj((u - k0) / (k1 - k0)) : u < k2 ? 1 : 1 - mj((u - k2) / (k3 - k2))));
  // which movement: +1 the first (towards the end pose), −1 the second, 0 a hold
  const dir = ts.map((u) => (still ? 0 : u > k0 && u < k1 ? 1 : u > k2 && u < k3 ? -1 : 0));
  return { T, keys: [k0, k1, k2, k3], p, dir };
}

// ---------------------------------------------------------------- the poses, solved on this body
interface Pose {
  arm: ArmA[]; leg: LegA[];
  /** the whole body's pitch (degrees), about `centre`, and its move (metres) */
  pitch: number[]; centre: Vec3; lift: number[]; surge: number[];
  /** the joint angles the model uses (degrees), for the readouts and the muscles' lengths */
  J: Record<J, number[]>;
  /** a bar between the hands (in the body as it stands: it rides with the body, so a bar fixed in the room is taken back by the body's move) */
  bar?: { at: Vec3[]; vec: Vec3[] };
  /** a heel raise: the movement rig's limbs and lift, and the calcaneal tendon's tension */
  heel?: ReturnType<typeof heelRaiseOf>;
  arms: boolean; legs: boolean;
}
function poseOf(sp: ExSpec, R: Rig, rep: Rep): Pose | null {
  const sex = R.ctx.sex, ra = R.arm.r, rl = R.leg.r, S = rl.G0.S, SA = ra.g.S;
  const zeroA: ArmA = { f: 0, e: 0, w: 0 }, zeroL: LegA = { hip: 0, knee: 0, ankle: 0, toes: 0 };
  const arm: ArmA[] = [], leg: LegA[] = [], pitch: number[] = [], lift: number[] = [], surge: number[] = [];
  let centre = R.hips, arms = false, legs = false, bar: Pose['bar'];
  const wristW = (a: ArmA, c: Vec3, th: number) => rootP(armFk(ra, a, SA.wrist), c, th * DEG);
  const shW = (a: ArmA, c: Vec3, th: number) => rootP(armFk(ra, a, SA.shoulder), c, th * DEG);
  const to = sp.to, from = sp.from ?? {};
  const ang = (k: J, p: number) => (from[k] ?? 0) + ((to[k] ?? from[k] ?? 0) - (from[k] ?? 0)) * p;
  if (sp.kind === 'squat' || sp.kind === 'hinge') {
    legs = true; arms = true;
    let f = 90;
    for (const p of rep.p) {
      const h = ang('hip', p), k = ang('knee', p), d = ang('ankle', p), lean = h - k + d;   // (the feet flat: the trunk's pitch is what the hip, knee and ankle leave over)
      const la: LegA = { hip: h, knee: k, ankle: d, toes: 0 };
      // the arms: held level in front (the squat), or hanging straight down holding the bar (the hinge)
      f = solve1((x) => { const a = { f: x, e: 0, w: 0 }, w = wristW(a, centre, lean), s = shW(a, centre, lean); return sp.kind === 'squat' ? w[1] - s[1] : w[2] - s[2]; }, sp.kind === 'squat' ? f : Math.max(0, lean), -40, 200);
      const ank = rootP(legFk(rl, la, S.ankle, sex), centre, lean * DEG);
      arm.push({ f, e: 0, w: 0 }); leg.push(la); pitch.push(lean); lift.push(S.ankle[1] - ank[1]); surge.push(S.ankle[2] - ank[2]);
    }
  } else if (sp.kind === 'pushup' || sp.kind === 'plank') {
    legs = true; arms = true;
    centre = mid(R.leg.l.G0.mtp.c, rl.G0.mtp.c);
    const tip = least(rl.G0.toes, (_x, _y, z) => -z), handTip = SA.tip;
    const toesFlat = (th: number) => solve1((t) => { const a = { ...zeroL, toes: t }, q = rootP(legFk(rl, a, tip, sex), centre, th * DEG), m = rootP(rl.G0.mtp.c, centre, th * DEG); return q[1] - m[1]; }, th, -10, 120);
    if (sp.kind === 'plank') {
      // elbows under the shoulders on the floor, then the forearm laid flat
      const [th, f] = solve2((th, f) => { const a = { f, e: 0, w: 0 }, el = rootP(armFk(ra, a, SA.elbow), centre, th * DEG), s = shW(a, centre, th); return [el[1] - (R.floor + ELBOW_UP_DRAWN), el[2] - s[2]]; }, 80, 80);
      const e = solve1((e) => { const a = { f, e, w: 0 }, w = wristW(a, centre, th), el = rootP(armFk(ra, a, SA.elbow), centre, th * DEG); return w[1] - el[1]; }, 90, 20, 160);
      const t = toesFlat(th);
      for (let i = 0; i < N; i++) { arm.push({ f, e, w: 0 }); leg.push({ ...zeroL, toes: t }); pitch.push(th); lift.push(0); surge.push(0); }
    } else {
      // the top: arms straight down from the shoulders, the hands flat on the floor; then the hands stay there
      const [th0, f0] = solve2((th, f) => { const a = { f, e: 0, w: 0 }, w = wristW(a, centre, th), s = shW(a, centre, th); return [w[1] - (R.floor + WRIST_UP_DRAWN), w[2] - s[2]]; }, 75, 75);
      const W = wristW({ f: f0, e: 0, w: 0 }, centre, th0);
      let th = th0, f = f0, w = -80;
      for (const p of rep.p) {
        const e = ang('el', p);
        [th, f] = solve2((t, ff) => { const q = wristW({ f: ff, e, w: 0 }, centre, t); return [q[1] - W[1], q[2] - W[2]]; }, th, f);
        w = solve1((x) => { const a = { f, e, w: x }; return rootP(armFk(ra, a, handTip), centre, th * DEG)[1] - wristW(a, centre, th)[1]; }, w, -120, 40);
        arm.push({ f, e, w }); leg.push({ ...zeroL, toes: toesFlat(th) }); pitch.push(th); lift.push(0); surge.push(0);
      }
    }
  } else if (sp.kind === 'chinup') {
    arms = true;
    const f0 = from.sh ?? 175, e0 = from.el ?? 5, Wr = armFk(ra, { f: f0, e: e0, w: 0 }, SA.wrist), Wl = armFk(R.arm.l, { f: f0, e: e0, w: 0 }, R.arm.l.g.S.wrist);
    let f = f0;
    const at: Vec3[] = [], vec: Vec3[] = [];
    for (const p of rep.p) {
      const e = ang('el', p);
      f = solve1((x) => armFk(ra, { f: x, e, w: 0 }, SA.wrist)[2] - Wr[2], f, -40, 200);
      const y = Wr[1] - armFk(ra, { f, e, w: 0 }, SA.wrist)[1];
      arm.push({ f, e, w: 0 }); leg.push(zeroL); pitch.push(0); lift.push(y); surge.push(0);
      at.push(sub(Wr, [0, y, 0])); vec.push(sub(Wl, Wr));
    }
    bar = { at, vec };
  } else if (sp.kind === 'heel') {
    legs = true; arms = true;
    for (const p of rep.p) { arm.push(zeroA); leg.push({ ...zeroL, ankle: ang('ankle', p) }); pitch.push(0); lift.push(0); surge.push(0); }
  } else {
    arms = true;
    for (const p of rep.p) arm.push({ f: ang('sh', p), e: ang('el', p), w: 0 }), leg.push(zeroL), pitch.push(0), lift.push(0), surge.push(0);
    if (sp.kind === 'press') bar = { at: arm.map((a) => armFk(ra, a, SA.wrist)), vec: arm.map((a) => sub(armFk(R.arm.l, a, R.arm.l.g.S.wrist), armFk(ra, a, SA.wrist))) };
  }
  if ([...arm.flatMap((a) => [a.f, a.e, a.w]), ...pitch, ...lift, ...surge].some((x) => !Number.isFinite(x))) return null;
  const heel = sp.kind === 'heel' ? heelRaiseOf(R.ctx, R.geo, leg.map((l) => l.ankle * DEG), 'r') : undefined;
  const J: Record<J, number[]> = { hip: leg.map((l) => l.hip), knee: leg.map((l) => l.knee), ankle: leg.map((l) => l.ankle), sh: arm.map((a) => a.f), el: arm.map((a) => a.e), blade: arm.map((a) => (ra.blade ? bladeShare(Math.max(0, a.f)) : 0)) };
  return { arm, leg, pitch, centre, lift: heel ? heel.lift : lift, surge, J, bar, heel, arms, legs };
}

// ---------------------------------------------------------------- the muscles: length, contraction, activation
/** `role`: its role at each moment (a held pose of usage.yaml can change it for that hold); `top`: its highest role over the repetition, which orders the lighting */
interface Lit { x: ExMuscle; m: MuscleEntry; dL: number[]; act: number[]; how: number[]; L0: number; opt: number; role: ExMuscle['role'][]; top: ExMuscle['role'] }
/** the order of the roles, the first highest */
const ROLES = ['prime', 'syn', 'stab', 'ant'] as const;
/** what the glow means, one line for the card and the note */
export const GLOW_MEANS = 'The glow is the surface EMG amplitude as a share of a maximal voluntary isometric contraction (% MVIC): how strongly the nerve drives the muscle, not how much force it makes.';
/** the words for what a muscle is doing, by index */
const HOW = ['quiet', 'concentric (shortening)', 'eccentric (lengthening)', 'isometric (holding its length)', 'stretched, quiet'];
function musclesOf(sp: ExSpec, R: Rig, P: Pose, rep: Rep, D: Partial<Record<J, number[]>>): Lit[] {
  const pat = R.leg.r.G0.patella, calfArm = P.heel?.arm ?? heelRaiseOf(R.ctx, R.geo, [0, 0], 'r').arm, dt = rep.T / (N - 1);
  const out: Lit[] = [];
  for (const x of sp.muscles) {
    const m = MUSCLES.find((e) => e.key === x.key); if (!m) continue;
    const pts = new Float32Array(m.parts.flatMap((p) => Array.from(R.ctx.points(`${p}@r`, 1200))));
    const ax = axisOf(pts), L0 = ax ? len(sub(ax.b, ax.a)) : 0.2;
    // its change in length from the start pose, with the joints at these angles
    const change = (at: (j: J) => number) => {
      let d = 0;
      for (const [j, r] of Object.entries(x.arms ?? {}) as [J, number][]) d -= r * (at(j) - P.J[j][0]) * DEG;
      if (x.quad && pat) d += patellaTravel(pat, Math.max(0, at('knee')) * DEG) - patellaTravel(pat, Math.max(0, P.J.knee[0]) * DEG);
      if (x.calf) d += calfArm * (at('ankle') - P.J.ankle[0]) * DEG;
      return d;
    };
    const dL = Array.from({ length: N }, (_, k) => change((j) => P.J[j][k]));
    // where its fibres are optimal: at the angles a study gives, else at the start pose (drawn)
    const opt = x.optAt ? change((j) => x.optAt![j] ?? P.J[j][0]) : 0;
    // how hard holding is at each moment: the load's moment about the joints it crosses (the largest of them), over its largest in the repetition
    const joints = [...Object.keys(x.arms ?? {}), ...(x.quad ? ['knee'] : []), ...(x.calf ? ['ankle'] : [])].filter((j) => D[j as J]) as J[];
    const curves = joints.length ? joints.map((j) => D[j]!) : (Object.values(D) as number[][]);
    const demand = (k: number) => (curves.length ? Math.max(...curves.map((c) => c[k])) : 1);
    const speed = dL.map((_, k) => (dL[Math.min(N - 1, k + 1)] - dL[Math.max(0, k - 1)]) / ((Math.min(N - 1, k + 1) - Math.max(0, k - 1)) * dt));
    const maxStretch = Math.max(1e-6, ...dL);
    const act: number[] = [], how: number[] = [], roleAt: ExMuscle['role'][] = [];
    // a held pose of usage.yaml for the hold at the start or at the end: its listed muscles take its role and that role's level for that hold (the exercise's own level where the role is the same: the demand scaling's proxy, the moment about the elbow or the shoulder, misses the grip carrying the whole body in a hang); the others, and every muscle of a held pose that lists no change (the squat's bottom), keep the demand scaling below
    const [k0, k1, k2] = rep.keys;
    const heldBy = (k: number) => { const u = k / (N - 1), h = sp.holds; return h?.start && u < k0 ? h.start : h?.end && u > k1 && u < k2 ? h.end : undefined; };
    for (let k = 0; k < N; k++) {
      const v = speed[k];
      const sr = heldBy(k)?.roles[x.key];
      roleAt.push(sr ?? x.role);
      if (sr && x.role !== 'ant') { how.push(3); act.push(sr === x.role ? x.level : ROLE_LEVEL[sr]); continue; }
      if (x.role === 'ant') { act.push(0); how.push(dL[k] > 0.002 ? 4 : 0); continue; }
      // (contraction type from the length change for everyone; a stabiliser's activation is kept steady)
      const h = sp.kind === 'plank' ? 3 : v < -ISO_SPEED_DRAWN ? 1 : v > ISO_SPEED_DRAWN ? 2 : 3;
      how.push(h);
      if (x.role === 'stab' || sp.kind === 'plank') { act.push(x.level); continue; }
      act.push(h === 1 ? x.level : h === 2 ? x.level * ECC_SHARE_DRAWN : x.level * (ISO_REST_DRAWN + (1 - ISO_REST_DRAWN) * demand(k)));
    }
    // smoothed a little over time, so that the glow does not jump at the turns
    const sm = act.map((_, k) => { let s = 0, n = 0; for (let j = -3; j <= 3; j++) { const i = Math.min(N - 1, Math.max(0, k + j)); s += act[i]; n++; } return s / n; });
    if (x.role === 'ant') for (let k = 0; k < N; k++) sm[k] = Math.max(0, dL[k]) / maxStretch;   // (an antagonist: how far it is stretched, drawn blue, not its activity)
    // (a measured level sets the peak: the smoothing must not shave it)
    else if (x.measured) { const top = Math.max(...sm); if (top > 1e-6) for (let k = 0; k < N; k++) sm[k] = Math.min(1, (sm[k] * x.level) / top); }
    const top = ROLES.find((r) => roleAt.includes(r)) ?? x.role;
    out.push({ x, m, dL, act: sm, how, L0, opt, role: roleAt, top });
  }
  return out;
}

// ---------------------------------------------------------------- the load: joint moments
/** statics, the squat and the hinge: the extensor moments at each knee and hip (and the ankle's, for the holding share only), quasi-static, 70 kg */
function momentsOf(sp: ExSpec, R: Rig, P: Pose): { knee: number[]; hip: number[]; ankle: number[] } | null {
  if (sp.kind !== 'squat' && sp.kind !== 'hinge') return null;
  const sex = R.ctx.sex, Sr = R.leg.r.G0.S, W = BODY_KG * G, shMid = mid(R.arm.r.g.S.shoulder, R.arm.l.g.S.shoulder);
  const mo = { knee: [] as number[], hip: [] as number[], ankle: [] as number[] };
  for (let k = 0; k < N; k++) {
    const c = P.centre, th = P.pitch[k] * DEG, sh: Vec3 = [0, P.lift[k], P.surge[k]];
    const hat = rootP(lerp(R.hips, shMid, HAT_COM), c, th, sh), hip = rootP(Sr.hip, c, th, sh);
    const kneeW = rootP(legFk(R.leg.r, P.leg[k], Sr.knee, sex, 3), c, th, sh), thigh = rootP(legFk(R.leg.r, P.leg[k], lerp(Sr.hip, Sr.knee, THIGH_COM), sex, 3), c, th, sh);   // (carried by the hip's hinges only)
    const shank = rootP(legFk(R.leg.r, P.leg[k], lerp(Sr.knee, Sr.ankle, SHANK_COM), sex, 5), c, th, sh), ank = rootP(legFk(R.leg.r, P.leg[k], Sr.ankle, sex), c, th, sh);
    const above = (HAT_MASS * hat[2] + 2 * THIGH_MASS * thigh[2]) / (HAT_MASS + 2 * THIGH_MASS);
    const aboveAnk = (HAT_MASS * hat[2] + 2 * THIGH_MASS * thigh[2] + 2 * SHANK_MASS * shank[2]) / (HAT_MASS + 2 * THIGH_MASS + 2 * SHANK_MASS);
    mo.knee.push(((HAT_MASS + 2 * THIGH_MASS) * W / 2) * (kneeW[2] - above));
    mo.hip.push((HAT_MASS * W / 2) * (hat[2] - hip[2]));
    mo.ankle.push(((HAT_MASS + 2 * THIGH_MASS + 2 * SHANK_MASS) * W / 2) * (ank[2] - aboveAnk));
  }
  return mo;
}
/** how hard each joint is loaded at each moment (0 to 1): the moment the load makes about it. The squat and hinge: the
 *  body's weight above it (momentsOf), over its largest in the repetition. The heel raise: the calcaneal tendon's tension,
 *  over its largest. A load
 *  in the hands (the curl, the triceps extension, the press) or the body hanging from them (the chin-up) or resting on them
 *  (the push-up): a vertical force through the wrist, so the moment about the elbow and the shoulder goes with the wrist's
 *  horizontal distance from each, over the largest it could be (the arm, or the forearm, horizontal); the arm's own weight
 *  left out. In the push-up and the chin-up the elbow's share stands for the shoulder's too (below). */
function demandOf(sp: ExSpec, R: Rig, P: Pose, mo: ReturnType<typeof momentsOf>): Partial<Record<J, number[]>> {
  const norm = (v: number[]) => { const m = Math.max(1e-9, ...v.map(Math.abs)); return v.map((x) => Math.abs(x) / m); };
  if (sp.kind === 'plank') return {};
  if (mo) return { knee: norm(mo.knee), hip: norm(mo.hip), ankle: norm(mo.ankle) };
  if (P.heel) return { ankle: norm(P.heel.tendon) };
  const ra = R.arm.r, SA = ra.g.S;
  const at = (a: ArmA, p: Vec3, k: number) => (sp.kind === 'pushup' ? rootP(armFk(ra, a, p), P.centre, P.pitch[k] * DEG) : armFk(ra, a, p));
  // (each joint's centre carried only by the hinges above it: the shoulder and the elbow by the blade's and the shoulder's, not the elbow's or the wrist's)
  const sh = P.arm.map((a, k) => at(a, SA.wrist, k)[2] - at({ f: a.f, e: 0, w: 0 }, SA.shoulder, k)[2]), el = P.arm.map((a, k) => at(a, SA.wrist, k)[2] - at({ f: a.f, e: 0, w: 0 }, SA.elbow, k)[2]);
  // (over the largest moment the load could make there: with the arm, or the forearm, horizontal; so this is |sin| of its angle from the vertical)
  const reach = len(sub(SA.wrist, SA.shoulder)), fore = len(sub(SA.wrist, SA.elbow)), share = (v: number[], L: number) => v.map((x) => Math.min(1, Math.abs(x) / L));
  const E = share(el, fore);
  // (the push-up and the chin-up: the whole body's weight passes through the hands, and the shoulder's moment in life turns on the body's lean and the arm's plane, which this sagittal model has not got (it would put the shoulder almost over the hands and call the hold light); so there the shoulder's muscles are given the elbow's share. A choice, drawn)
  if (sp.kind === 'pushup' || sp.kind === 'chinup') return { sh: E, blade: E, el: E };
  return { sh: share(sh, reach), blade: share(sh, reach), el: E };
}

// ---------------------------------------------------------------- the state
/** a muscle's glow: its role's colour at each moment, and how bright */
function colourTrack(ref: string, roles: ExMuscle['role'][], amount: number[]): Track {
  return { kind: 'deform', part: ref, mode: 'colour', origin: [0, 0, 0], colors: amount.map((a, k) => [...COL[roles[k]], Math.max(0, Math.min(1, a))] as [number, number, number, number]), glow: GLOW_DRAWN };
}
function exerciseState(ctx: BodyCtx, sp: ExSpec): BodyState | null {
  const blade = ['pushup', 'plank', 'chinup', 'triext', 'press', 'squat'].includes(sp.kind);
  const R = rigOf(ctx, blade); if (!R) return null;
  const rep = repOf(sp), P = poseOf(sp, R, rep); if (!P) return null;
  const ts = Array.from({ length: N }, (_, i) => i / (N - 1)), sex = ctx.sex;
  const moments = momentsOf(sp, R, P), lits = musclesOf(sp, R, P, rep, demandOf(sp, R, P, moments));
  // the limbs
  const limbs: Limb[] = [];
  const tracks: Track[] = [];
  if (P.heel) limbs.push(...P.heel.limbs);
  else if (P.legs) for (const sd of ['r', 'l'] as const) limbs.push(legLimb(R.leg[sd], P.leg, sex));
  // (the arms are limbs even when they stay still, so that the hands hanging beside the thighs are not taken for the legs')
  if (P.arms) for (const sd of ['r', 'l'] as const) { limbs.push(armLimb(R.arm[sd], P.arm)); if (R.arm[sd].blade) { const c = clavicleTrack(R.arm[sd].g, P.J.blade.map((v) => v * DEG)); if (c) tracks.push(c); } }
  const moved = P.pitch.some((v) => Math.abs(v) > 1e-3);
  tracks.unshift({ kind: 'limbs', limbs, ...(P.lift.some((v) => Math.abs(v) > 1e-5) ? { lift: P.lift } : {}), ...(P.surge.some((v) => Math.abs(v) > 1e-5) ? { surge: P.surge } : {}),
    ...(moved ? { turn: { centre: P.centre, axes: [{ axis: X, curve: P.pitch.map((v) => v * DEG) }] } } : {}) } as LimbsTrack);
  // the bulge of the muscles that change length or work, at constant volume (two fields: the prime movers, then the rest):
  // ./muscleaction.ts `thicken`, from each one's change in length and its activation (its glow's level, a share of MVIC)
  const Sr = R.leg.r.G0.S, Sl = R.leg.l.G0.S, Ar = R.arm.r.g.S, Al = R.arm.l.g.S;
  const boneLines: [Vec3, Vec3][] = [[Sr.hip, Sr.knee], [Sr.knee, Sr.ankle], [Sl.hip, Sl.knee], [Sl.knee, Sl.ankle], [Ar.shoulder, Ar.elbow], [Ar.elbow, Ar.wrist], [Al.shoulder, Al.elbow], [Al.elbow, Al.wrist]];
  const changes = (l: Lit) => Math.max(...l.dL.map(Math.abs)) > 0.004, works = (l: Lit) => l.x.role !== 'ant' && Math.max(...l.act) > WORKS_DRAWN;
  const swelling = [...lits.filter(changes), ...lits.filter((l) => !changes(l) && works(l))];
  const byKey = new Map(lits.map((l) => [l.m.key, l]));
  const lengthAt = (a: Vec3, b: Vec3, u: number, w?: Who): [Vec3, Vec3] => { const l = w && byKey.get(w.m.key); if (!l) return [a, b]; const k = Math.round(u * (N - 1)), d = unit(sub(b, a)); return [a, add(b, mul(d, l.dL[k]))]; };
  // (an antagonist's glow is how far it is stretched, not its activity: it is given none)
  const actOf = (w: Who) => { const l = byKey.get(w.m.key); return l && l.x.role !== 'ant' ? l.act : null; };
  const both = (ls: Lit[]): Who[] => ls.flatMap((l) => [{ m: l.m, sd: 'r' as const }, { m: l.m, sd: 'l' as const }]);
  const f1 = thicken(ctx, both(swelling.filter((l) => l.x.role === 'prime').slice(0, 4)), lengthAt, ts, boneLines, actOf).field;
  const f2 = thicken(ctx, both(swelling.filter((l) => l.x.role !== 'prime').slice(0, 3)), lengthAt, ts, boneLines, actOf).field;
  const fields = [f1, f2].filter((f): f is FieldTrack => !!f);
  tracks.push(...fields);
  // the glow: as many structures as the shader's slots allow, by the highest role a muscle takes in the repetition (prime movers first), and within a role the measured ones first
  let slots = fields.length; const unlit: string[] = [];
  for (const r of ROLES) for (const l of [...lits.filter((x) => x.top === r && x.x.measured), ...lits.filter((x) => x.top === r && !x.x.measured)]) {
    const refs = l.x.lightParts ?? l.m.parts, ant = l.x.role === 'ant';
    if (slots + refs.length > MAX_SLOTS) { unlit.push(short(l.m)); continue; }
    for (const ref of refs) tracks.push(colourTrack(ref, l.role, l.act.map((a) => (ant ? ANT_MAX_DRAWN * a : a > 0.01 ? GLOW_MIN_DRAWN + GLOW_SPAN_DRAWN * a : 0))));
    slots += refs.length;
  }
  // a bar between the hands
  // (a row of dots from hand to hand and a little beyond, drawn through the tissue: the bar's place, not its look)
  if (P.bar) tracks.push({ kind: 'vector', name: 'bar (drawn)', color: [0.8, 0.8, 0.85], radius: 0.014,
    items: Array.from({ length: BAR_DOTS_DRAWN }, (_, i) => { const f = -0.2 + (1.4 * i) / (BAR_DOTS_DRAWN - 1), at = P.bar!.at.map((a, k) => add(a, mul(P.bar!.vec[k], f))); return { at: [at.map((v) => v[0]), at.map((v) => v[1]), at.map((v) => v[2])] as [Curve, Curve, Curve] }; }) } as VectorTrack);
  // the featured muscle on its Hill curves
  const fe = lits.find((l) => l.m.key === sp.featured) ?? lits[0];
  const lt = fe.dL.map((d) => 1 + (d - fe.opt) / fe.L0), dtL = rep.T / (N - 1);
  const vt = lt.map((_, k) => -((lt[Math.min(N - 1, k + 1)] - lt[Math.max(0, k - 1)]) / ((Math.min(N - 1, k + 1) - Math.max(0, k - 1)) * dtL)) / VMAX_DRAWN);
  const feName = short(fe.m);
  // statics: the knee and hip extensor moments (the squat and the hinge)
  const items: Readout[] = [];
  const angleItem = (label: string, v: number[]) => items.push({ label, unit: '°', values: v, sign: true });
  if (P.legs && !P.heel && sp.kind !== 'pushup' && sp.kind !== 'plank') { angleItem('Hip (flexion +)', P.J.hip); angleItem('Knee (flexion +)', P.J.knee); angleItem('Ankle (dorsiflexion +)', P.J.ankle); items.push({ label: 'Trunk, lean forwards (computed: feet flat)', unit: '°', values: P.pitch }); }
  if (P.heel) { angleItem('Ankle (dorsiflexion +)', P.J.ankle); items.push({ label: 'Body raised', unit: 'mm', values: P.heel.lift.map((v) => v * 1000) }, { label: 'Calcaneal tendon, each (70 kg, held still)', unit: '× body weight', values: P.heel.tendon, digits: 1 }); }
  if (P.arms && sp.kind !== 'squat' && sp.kind !== 'hinge') { angleItem('Shoulder (flexion +, from the rest pose)', P.J.sh); angleItem('Elbow (flexion +)', P.J.el); }
  if (sp.kind === 'pushup' || sp.kind === 'plank') items.push({ label: 'Body, angle from the floor (computed)', unit: '°', values: P.pitch.map((v) => 90 - v) });
  if (sp.kind === 'chinup') items.push({ label: 'Body raised (computed: hands on the bar)', unit: 'mm', values: P.lift.map((v) => v * 1000) });
  if (moments) {
    items.push({ label: 'Knee extensor moment, each knee (70 kg, held still)', unit: 'N·m', values: moments.knee }, { label: 'Hip extensor moment, each hip', unit: 'N·m', values: moments.hip });
  }
  items.push(
    { label: `${feName}: change in length`, unit: 'mm', values: fe.dL.map((d) => d * 1000), sign: true },
    { label: `${feName}: fibre length ÷ optimal`, unit: '', values: lt, digits: 2 },
    { label: `${feName}: shortening speed ÷ maximum`, unit: '', values: vt, digits: 3, sign: true },
    { label: `${feName}: force–length × force–velocity`, unit: '× F₀', values: lt.map((l, k) => fL(l) * fV(vt[k]) + fP(l)), digits: 2 },
    { label: `${feName}: doing`, unit: '', values: fe.how, words: HOW, wide: true },
  );
  tracks.push({ kind: 'readout', items, note: `Angles: ${sp.kinSrc.split(';')[0]}. Lengths: from the joint angles through each muscle's moment arm (typical sizes, drawn; the kneecap's glide and the calcaneal tendon's lever computed on this body). Hill curves: generic shapes (./hill.ts), the fibres taken as long as the belly; ${fe.x.optSrc ? `${feName} ${fe.x.optSrc}` : `${feName} taken as optimal at the start pose (drawn)`}.${moments ? ' Moments: quasi-static, from Winter\'s segment proportions on this body\'s joint centres; the arms\' own weight not moved forwards.' : ''}` });
  // the graphs
  const angSeries = (sp.kind === 'squat' || sp.kind === 'hinge') ? [['hip', P.J.hip], ['knee', P.J.knee], ['ankle', P.J.ankle], ['trunk lean', P.pitch]] as const
    : sp.kind === 'heel' ? [['ankle', P.J.ankle]] as const : [['shoulder', P.J.sh], ['elbow', P.J.el]] as const;
  const all = angSeries.flatMap(([, v]) => v);
  tracks.push({ kind: 'trace', title: 'Joint angles', x: { label: 'Repetition', unit: '%', min: 0, max: 100 }, y: { label: 'angle', unit: '°', min: Math.floor(Math.min(0, ...all) / 10) * 10 - 5, max: Math.ceil(Math.max(...all) / 10) * 10 + 5 }, height: 84, marks: [{ y: 0, label: '' }],
    series: angSeries.map(([n, v], i) => ({ name: n, color: COLS[i], values: [...v] })) } as TraceTrack);
  const shownL = [fe, ...lits.filter((l) => l !== fe && l.x.role !== 'ant')].slice(0, 4);
  tracks.push({ kind: 'trace', title: 'Activation (drawn time course; level from EMG or role)', x: { label: 'Repetition', unit: '%', min: 0, max: 100 }, y: { label: 'level', unit: '% MVIC', min: 0, max: 100 }, height: 84,
    series: shownL.map((l, i) => ({ name: `${short(l.m)}${l.x.basis === 'measured' ? ' (EMG)' : l.x.basis === 'derived' ? ' (derived)' : ' (drawn)'}`, color: COLS[i], values: l.act.map((a) => a * 100) })) } as TraceTrack);
  const FLc = curvePoints(fL, 0.4, 1.6), FPc = curvePoints(fP, 1, 1.6);
  tracks.push({ kind: 'trace', title: `Force–length: ${feName}`, x: { label: 'fibre length ÷ optimal', unit: '', min: 0.4, max: 1.6 }, y: { label: 'force', unit: '× F₀', min: 0, max: 1.3 }, height: 84,
    series: [{ name: 'now (active + passive)', color: COLS[0], values: lt.map((l) => Math.min(1.3, fL(l) + fP(l))), xs: lt },
      { name: 'active', color: COLS[1], values: FLc.ys, xs: FLc.xs, still: true }, { name: 'passive', color: COLS[2], values: FPc.ys.map((v) => Math.min(1.3, v)), xs: FPc.xs, still: true }] } as TraceTrack);
  const vr = Math.max(0.02, Math.ceil(Math.max(...vt.map(Math.abs)) * 130) / 100), FVc = curvePoints(fV, -vr, vr);
  tracks.push({ kind: 'trace', title: `Force–velocity: ${feName}`, x: { label: '← lengthening · shortening →', unit: '× v max', min: -vr, max: vr }, y: { label: 'force', unit: '× F₀', min: 0, max: 1.6 }, height: 84,
    series: [{ name: 'now', color: COLS[0], values: vt.map(fV), xs: vt }, { name: 'Hill curve', color: COLS[1], values: FVc.ys, xs: FVc.xs, still: true }] } as TraceTrack);
  // the phases: who does what, computed from the lengths
  const [k0, k1, k2, k3] = rep.keys;
  const at = (u: number) => Math.min(N - 1, Math.max(0, Math.round(u * (N - 1))));
  const doing = (u: number) => {
    const k = at(u), g: Record<number, string[]> = {};
    for (const l of lits) { const h = l.how[k]; (g[h] ??= []).push(h === 4 ? `${short(l.m)} (${(l.dL[k] * 1000).toFixed(0)} mm longer than at the start)` : short(l.m)); }
    const part = (h: number, w: string) => (g[h]?.length ? `${w}: ${list([...new Set(g[h])])}.` : '');
    return [part(1, 'Shortening while working (concentric)'), part(2, 'Lengthening while working (eccentric)'), part(3, 'Holding their length (isometric)'), part(4, 'Stretched and quiet (antagonists)')].filter(Boolean).join(' ');
  };
  const primes = list(lits.filter((l) => l.x.role === 'prime').map((l) => short(l.m))), syns = list(lits.filter((l) => l.x.role === 'syn').map((l) => short(l.m))), stabs = list(lits.filter((l) => l.x.role === 'stab').map((l) => short(l.m))), ants = list(lits.filter((l) => l.x.role === 'ant').map((l) => short(l.m)));
  const lit = `Gold: prime movers (${primes}). ${syns ? `Green: synergists (${syns}). ` : ''}${stabs ? `Violet: stabilisers (${stabs}). ` : ''}${ants ? `Blue: antagonists, drawn as they are stretched (${ants}). ` : ''}${unlit.length ? `Not lit (the shader's slots are full): ${list(unlit)}. ` : ''}`;
  const view: Vec3 = sp.kind === 'pushup' || sp.kind === 'plank' ? [-1, 0.35, 0.25] : sp.kind === 'chinup' || sp.kind === 'press' || sp.kind === 'triext' ? [-0.9, 0.15, 0.6] : [-1, 0.12, 0.3];
  const head = R.ctx.points('Cranium.g'), top = head.length >= 9 ? bounds(head).hi[1] + 0.02 : Sr.hip[1] + 0.9;
  // (in the body as it stands: the engine carries it with the body's turn, so a push-up's frame lies down with it; the arms reach forwards in the push-up and plank)
  const frame: [Vec3, Vec3] = [[-0.4, R.floor - 0.02, -0.3], [0.4, Math.max(top, P.bar ? P.bar.at[0][1] + 0.08 : top, ['press', 'triext', 'chinup'].includes(sp.kind) ? Ar.shoulder[1] + OVERHEAD_DRAWN : top), sp.kind === 'pushup' || sp.kind === 'plank' ? 0.75 : 0.35]];
  const lAt = (u: number) => lt[at(u)];
  // (the words from the curves themselves: how much active force is left there, and how much passive tension)
  const flWord = (l: number) => {
    const a = fL(l).toFixed(2), p = fP(l);
    if (Math.abs(l - 1) <= FL_PLATEAU_DRAWN) return 'on the plateau, where actin and myosin overlap best';
    if (l > 1) return fL(l) < 0.9 ? `on the long side of the curve, past the plateau: active force falls (to ${a} of its maximum) and passive tension takes load (${p.toFixed(2)} F₀)` : `just past the top of the plateau: active force hardly lower (${a} of its maximum), passive tension ${p < 0.05 ? 'barely begun' : `${p.toFixed(2)} F₀`}`;
    return fL(l) < 0.9 ? `on the short side: filaments overlap too much and active force falls (to ${a} of its maximum)` : `just short of the plateau (active force ${a} of its maximum)`;
  };
  const phases: MotionPhase[] = sp.kind === 'plank'
    ? sp.teach.slice(0, 4).map((t, i) => ({ at: i / 4, name: ['Holding (isometric)', 'Why it still firms', 'Held long: recruitment', 'How hard: below 45 % MVIC'][i], text: `${i === 0 ? `${sp.chainWhy} ${lit}` : ''}${t}${i === 0 ? ` ${doing(0.1)} ${GLOW_MEANS}` : ''}`, ...(i === 0 ? { frame, from: view } : {}), ...(i === 2 ? { deeper: 'µ:fascicle' } : {}) }))
    : [
      { at: 0, name: sp.holds?.start ? 'Ready: the dead hang' : 'Ready', text: `${sp.chainWhy} ${lit}${sp.teach[0]}${sp.holds?.start ? ` ${sp.holds.start.text}` : ''} ${GLOW_MEANS}`, frame, from: view },
      { at: k0, name: sp.aName, text: `${doing((k0 + k1) / 2)} ${sp.teach[1]}`, ...(sp.kind === 'curl' || sp.kind === 'heel' ? { deeper: 'µ:cord' } : {}) },
      { at: k1, name: sp.endName, text: `${sp.holds?.end ? `${sp.holds.end.text} ` : ''}${sp.teach[2]} ${feName} is at ${lAt((k1 + k2) / 2).toFixed(2)} of its optimal length here (${fe.x.optSrc ?? 'its length at the start taken as optimal, drawn'}), ${flWord(lAt((k1 + k2) / 2))}.${moments ? ` ${Math.max(...moments.knee) > 1 ? `Each knee needs ${Math.max(...moments.knee).toFixed(0)} N·m of extensor moment at most` : 'The knees need no extensor moment here (the weight above them acts in front of them)'}, each hip ${Math.max(...moments.hip).toFixed(0)} N·m (70 kg, held still).` : ''}`, deeper: 'µ:sarcomere' },
      { at: k2, name: sp.bName, text: `${doing((k2 + k3) / 2)} ${sp.teach[3]}`, deeper: 'µ:fascicle' },
      ...(sp.teach[4] ? [{ at: Math.min(0.97, k2 + 0.75 * (k3 - k2)), name: 'Finishing the repetition', text: sp.teach[4] }] : []),
    ];
  const measured = lits.filter((l) => l.x.measured).map((l) => `${short(l.m)} ${l.x.src.replace(/^measured: /, '')}`);
  const nDer = lits.filter((l) => l.x.basis === 'derived').length, nDrawn = lits.filter((l) => l.x.basis === 'drawn' && l.x.role !== 'ant').length;
  const held = [sp.holds?.start, sp.holds?.end].filter((h) => !!h).map((h) => h!.src);
  const note = `${sp.kinSrc} ${sp.tempoSrc} ${GLOW_MEANS} Activation: ${measured.length ? `measured surface EMG, the peak of the glow, for ${list(measured)}; ` : 'no measured level used; '}${nDer ? `${nDer} derived from their role in human-muscle-rig's table (usage.yaml, CC BY 4.0: drives 0.8, assists 0.5, holds 0.3, the middle of the EMG literature's bands; not measured)` : ''}${nDer && nDrawn ? '; ' : ''}${nDrawn ? `${nDrawn} drawn from this app's own reading of their role, at the same bands (no entry for this exercise in that table)` : ''}.${held.length ? ` The ${sp.holds?.start ? 'hold at the start' : 'hold at the end'} takes the roles of a held pose: ${list(held)}.` : ''} The time course of the glow is drawn from the phase (eccentric at ${ECC_SHARE_DRAWN} of the concentric level; a hold from ${ISO_REST_DRAWN} of it up to all of it as the load's moment about its joints grows), the glow itself schematic. Contraction types are computed from each muscle's length change (moment arms of typical size, drawn). The bulge is computed at constant volume from that change and from each muscle's activation (its fibres shortening against the tendon, from ultrasound at a fixed joint angle, Kelp 2024; their pennation and span of the belly from Ward 2009 where measured), on the fleshy belly only, split between thickness and width by its build (pennate or fusiform); the activation is the glow's, so it is as schematic as the glow. Simplified: the spine is held rigid; bones turn whole about fixed centres; soft tissue follows by weights, so where limbs fold far (the armpit overhead, behind the bent knee) it may pass into its neighbour; tendons do not stretch; one tempo; both sides alike.${ctx.sex === 'f' ? ' The female body is given the same angles (the studies measured mostly men).' : ''}`;
  const motion: Motion = { kind: ['squat', 'pushup', 'chinup'].includes(sp.kind) ? 'computed' : 'schematic', seconds: rep.T, shown: sp.kind === 'plank' ? rep.T : rep.T * SLOW_DRAWN, loop: true,
    span: sp.kind === 'plank' ? 'Eight seconds of a hold' : 'One repetition', scale: sp.kind === 'plank' ? 'Shown in real time.' : `Shown ${SLOW_DRAWN} times slower than life.`, note, phases, tracks };
  return { key: `ex-${sp.key}`, name: sp.name, motion };
}

/** the exercise chosen, as one state of the muscle-action motion (./muscleaction.ts) */
export function exerciseStates(ctx: BodyCtx, key: string): BodyState[] | null {
  const sp = EXERCISES.find((e) => e.key === key); if (!sp) return null;
  const st = exerciseState(ctx, sp);
  return st ? [st] : null;
}
/** which curated exercises a muscle works in, and how */
export function exercisesOf(muscleKey: string) {
  return EXERCISES.flatMap((e) => { const x = e.muscles.find((m) => m.key === muscleKey); return x ? [{ key: e.key, name: e.name, role: x.role }] : []; });
}
export { EXERCISES };
