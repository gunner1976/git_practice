import * as THREE from 'three';
import type { Manifest, OrganEntry } from './types';
import type { OrganMesh } from './loader';

/**
 * Movement: a joint rig over the rest pose.
 *
 * Joint centres are measured from the skeleton in the manifest (bone bounding boxes and landmarks), not typed
 * in. Each joint has its anatomical degrees of freedom with their ranges of motion in degrees; a pose can only
 * hold values inside those ranges.
 *
 * A vertex follows a joint by a weight between 0 and 1 that depends only on where it lies in the rest pose
 * (which side of the joint, how far along the limb). The joint's rotation is applied scaled by that weight
 * (a partial rotation about the joint centre), so tissue that crosses a joint bends instead of tearing, and the
 * spine's rotation is spread over its vertebrae. Bones are rigid: every vertex of a bone takes the weight of
 * the bone's centre. Joints are applied from the periphery inwards (toes, ankle, knee, hip, ...), which is
 * forward kinematics written in rest-pose coordinates.
 *
 * Frame: the viewer's (x to the body's left, y up, z forwards), metres. The manifest's frame is x left, y back,
 * z up.
 */

export type Side = 'l' | 'r';

/**
 * Passive limits from muscles that cross two joints. Such a muscle cannot be stretched over both at once: with the
 * knee straight the hamstrings stop hip flexion well short of its range, with the hip extended the rectus femoris
 * stops knee flexion, with the knee straight the gastrocnemius stops dorsiflexion. Each limit is the length the
 * muscle reaches, in this model, in the reference posture given by clinical ranges; no pose may stretch it further.
 */
const STRETCH_LIMITS: { muscle: string; label: string; at: [string, string, number][] }[] = [
  { muscle: 'Semimembranosus muscle', label: 'hamstrings', at: [['hip', 'flex', 85], ['knee', 'flex', 0]] },                 // straight-leg raise
  { muscle: 'Rectus femoris muscle', label: 'rectus femoris', at: [['hip', 'flex', 0], ['knee', 'flex', 140]] },             // full knee flexion at a neutral hip
  { muscle: 'Medial head of gastrocnemius', label: 'gastrocnemius', at: [['knee', 'flex', 0], ['ankle', 'flex', -10]] },     // dorsiflexion with the knee straight
];

/** Muscles whose heads insert through a common tendon: the head, and the muscle that carries the insertion. */
const COMMON: [RegExp, string][] = [
  [/^(Soleus muscle|(Medial|Lateral) head of gastrocnemius|Gastrocnemius muscle)$/, 'Triceps surae muscle'],
  [/^(Rectus femoris muscle|Vastus (lateralis|medialis|intermedius) muscle)$/, 'Quadriceps femoris muscle'],
  [/^(Long|Short) head of biceps femoris$/, 'Biceps femoris muscle'],
  [/^(Long|Short) head of biceps brachii$/, 'Biceps brachii muscle'],
  [/^(Long|Lateral|Medial) head of triceps brachii$/, 'Triceps brachii muscle'],
  [/part of deltoid muscle$/, 'Deltoid muscle'],
];
export interface Dof { key: string; label: string; min: number; max: number; rest: number; neg: string; pos: string }
export interface JointDef {
  key: string;
  label: string;
  sided: boolean;
  dofs: Dof[];
  /** note shown with the sliders */
  note?: string;
}

/** Ranges of motion: typical healthy adult values (AAOS / Kapandji), in degrees. `rest` is the anatomical angle of the rest pose. */
export const JOINTS: JointDef[] = [
  { key: 'neck', label: 'Neck', sided: false, dofs: [
    { key: 'flex', label: 'flexion / extension', min: -60, max: 50, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'side', label: 'lateral flexion', min: -45, max: 45, rest: 0, neg: 'left', pos: 'right' },
    { key: 'rot', label: 'rotation', min: -80, max: 80, rest: 0, neg: 'right', pos: 'left' } ] },
  { key: 'trunk', label: 'Trunk (thoracolumbar spine)', sided: false, note: 'spread over the lumbar and lower thoracic vertebrae', dofs: [
    { key: 'flex', label: 'flexion / extension', min: -30, max: 80, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'side', label: 'lateral flexion', min: -35, max: 35, rest: 0, neg: 'left', pos: 'right' },
    { key: 'rot', label: 'rotation', min: -45, max: 45, rest: 0, neg: 'right', pos: 'left' } ] },
  { key: 'shoulder', label: 'Shoulder', sided: true, note: 'glenohumeral joint only: the shoulder blade stays on the chest wall', dofs: [
    { key: 'flex', label: 'flexion / extension', min: -60, max: 180, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'abd', label: 'abduction / adduction', min: 0, max: 180, rest: 11, neg: 'adduction', pos: 'abduction' },
    { key: 'rot', label: 'rotation', min: -90, max: 70, rest: 0, neg: 'external', pos: 'internal' } ] },
  { key: 'elbow', label: 'Elbow', sided: true, dofs: [
    { key: 'flex', label: 'flexion', min: 0, max: 150, rest: 0, neg: 'extension', pos: 'flexion' } ] },
  { key: 'forearm', label: 'Forearm', sided: true, note: 'the rest pose is the anatomical position: fully supinated', dofs: [
    { key: 'pron', label: 'pronation / supination', min: -80, max: 80, rest: -80, neg: 'supination', pos: 'pronation' } ] },
  { key: 'wrist', label: 'Wrist', sided: true, dofs: [
    { key: 'flex', label: 'flexion / extension', min: -70, max: 80, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'dev', label: 'radial / ulnar deviation', min: -30, max: 20, rest: 0, neg: 'ulnar', pos: 'radial' } ] },
  { key: 'hip', label: 'Hip', sided: true, dofs: [
    { key: 'flex', label: 'flexion / extension', min: -20, max: 120, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'abd', label: 'abduction / adduction', min: -30, max: 45, rest: 0, neg: 'adduction', pos: 'abduction' },
    { key: 'rot', label: 'rotation', min: -45, max: 40, rest: 0, neg: 'external', pos: 'internal' } ] },
  { key: 'knee', label: 'Knee', sided: true, dofs: [
    { key: 'flex', label: 'flexion', min: -5, max: 140, rest: 0, neg: 'hyperextension', pos: 'flexion' } ] },
  { key: 'ankle', label: 'Ankle', sided: true, dofs: [
    { key: 'flex', label: 'plantarflexion / dorsiflexion', min: -20, max: 50, rest: 0, neg: 'dorsiflexion', pos: 'plantarflexion' } ] },
  { key: 'toes', label: 'Toes (metatarsophalangeal joints)', sided: true, dofs: [
    { key: 'flex', label: 'extension / flexion', min: -40, max: 70, rest: 0, neg: 'flexion', pos: 'extension' } ] },
];

/** A joint instance: its centre, its axes (unit vectors, rest pose) and how strongly a rest-pose point follows it. */
interface Joint {
  id: string;                       // 'knee-r'
  key: string;
  side: Side | null;
  centre: THREE.Vector3;
  axes: Record<string, THREE.Vector3>;
  /** order in which the degrees of freedom combine: the first is the outermost rotation */
  order: string[];
  weight: (p: THREE.Vector3) => number;
  /** can any point of this box follow the joint? (conservative: saves weighing meshes far from it) */
  reach: (b: THREE.Box3) => boolean;
  q: THREE.Quaternion;              // current rotation
  active: boolean;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const toGl = (v: number[]) => new THREE.Vector3(v[0], v[2], -v[1]);

export interface HeelRaise {
  /** plantarflexion at the ankle and extension at the toes, degrees */
  angle: number;
  heelRise: number;        // metres
  bodyRise: number;        // metres
  tendonArm: number;       // moment arm of the calcaneal tendon about the ankle, metres
  loadArm: number;         // horizontal distance from the ankle to the ball of the foot, metres
  tendonForce: number;     // newtons, per leg
  jointForce: number;      // compression at the ankle, newtons, per leg
  weightPerLeg: number;    // newtons
}

export class Rig {
  readonly joints: Joint[] = [];
  private byId = new Map<string, Joint>();
  /** anatomical angles, degrees, keyed 'knee-r.flex' */
  private angles = new Map<string, number>();
  private prepared = new WeakMap<OrganMesh, { rest: Float32Array; restN: Float32Array | null; box: THREE.Box3; w: (Float32Array | number | null)[]; deformed: boolean; sig: string }>();
  /** translation of the whole body (the heel raise lifts it); apply to the group that holds every system */
  readonly rootOffset = new THREE.Vector3();
  private heel = 0;
  private P: Record<string, THREE.Vector3> = {};
  /** attachment footprints per muscle ('name|side'): where they are, and the centre of the bone each sits on */
  private attach = new Map<string, { origin: { p: THREE.Vector3; bone: THREE.Vector3; name: string; side: Side | null }[]; insertion: { p: THREE.Vector3; bone: THREE.Vector3; name: string; side: Side | null }[] }>();
  private kneecap: Partial<Record<Side, { p: THREE.Vector3; thigh: THREE.Vector3; radius: number }>> = {};
  private limits: { muscle: string; label: string; max: number }[] = [];
  /** why the last set() stopped short of what was asked, if a muscle did it */
  lastLimit = '';
  onChange: () => void = () => {};

  constructor(manifest: Manifest) {
    const organs = Object.values(manifest.organs);
    const box = (name: string, side: Side | null) => {
      const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
      let n = 0;
      for (const o of organs) {
        if (o.name !== name || (o.role ?? 'organ') !== 'organ' || o.system !== 'skeletal' || (side && o.side !== side)) continue;
        const a = toGl(o.bbox.min), b = toGl(o.bbox.max);
        lo.min(a).min(b); hi.max(a).max(b); n++;
      }
      if (!n) throw new Error(`movement rig: bone "${name}" (${side ?? 'midline'}) is not in the manifest`);
      return { lo, hi, c: lo.clone().add(hi).multiplyScalar(0.5) };
    };
    const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
    const P = this.P;
    // muscle attachments: each footprint is carried by the bone it sits on (its first parent in the hierarchy)
    for (const o of organs) {
      if (o.role !== 'origin' && o.role !== 'insertion') continue;
      const bone = organs.find((b) => b.name === o.parents[0] && b.system === 'skeletal' && (b.role ?? 'organ') === 'organ' && (b.side === o.side || b.side === null));
      if (!bone) continue;
      const key = `${o.name.replace(/ \((origin|insertion) \d+\)$/, '')}|${o.side ?? ''}`;
      let e = this.attach.get(key);
      if (!e) this.attach.set(key, e = { origin: [], insertion: [] });
      e[o.role].push({ p: toGl(o.bbox.min).add(toGl(o.bbox.max)).multiplyScalar(0.5), bone: toGl(bone.bbox.min).add(toGl(bone.bbox.max)).multiplyScalar(0.5), name: bone.name, side: bone.side });
    }

    // ---- midline: neck and trunk
    const c4 = box('Vertebra C4', null), c7 = box('Vertebra C7', null), occ = box('Occipital bone', null);
    const l3 = box('Vertebra L3', null), l5 = box('Vertebra L5', null), t10 = box('Vertebra T10', null);
    const neckC = new THREE.Vector3(0, c4.c.y, c4.hi.z - 0.012);            // through the vertebral bodies (anterior part)
    const trunkC = new THREE.Vector3(0, l3.c.y, l3.hi.z - 0.02);
    const neckLo = c7.c.y, neckHi = occ.lo.y + 0.012, jaw = occ.lo.y - 0.05;
    const neckW = (p: THREE.Vector3) => {
      const along = smooth(neckLo, neckHi, p.y);
      if (along <= 0) return 0;
      // below the jaw only what lies close to the cervical column is neck; the shoulders at the same height are not
      if (p.y > jaw) return along;
      const r = Math.hypot(p.x, p.z - neckC.z);
      return along * (1 - smooth(0.07, 0.10, r) * (1 - smooth(jaw - 0.04, jaw, p.y)));
    };
    const midAxes = { flex: X.clone(), side: Z.clone(), rot: Y.clone() };
    void Y;

    // ---- limbs, per side. The weight functions run once per vertex per joint: plain arithmetic, no allocation.
    const along = (p: THREE.Vector3, o: THREE.Vector3, d: THREE.Vector3, a: number, b: number) => smooth(a, b, (p.x - o.x) * d.x + (p.y - o.y) * d.y + (p.z - o.z) * d.z);
    const sideJoints: Record<Side, Record<string, Joint>> = { l: {}, r: {} };
    const armW: Record<Side, (p: THREE.Vector3) => number> = { l: () => 0, r: () => 0 };
    const armBox: Record<Side, THREE.Box3> = { l: new THREE.Box3(), r: new THREE.Box3() };
    for (const side of ['r', 'l'] as Side[]) {
      const s = side === 'l' ? 1 : -1;                                       // sign of x on this side
      const flip = side === 'r' ? 1 : -1;
      const mirror = (a: THREE.Vector3) => (side === 'r' ? a.clone() : new THREE.Vector3(a.x, -a.y, -a.z));   // axis of the mirrored rotation

      // leg
      const hipLm = manifest.systems.skeletal?.landmarks.find((l) => l.name === 'Acetabulum' && Math.sign(l.position[0]) === s);
      const femur = box('Femur', side), tibia = box('Tibia', side), talus = box('Talus', side);
      const mt1 = box('First metatarsal bone', side), mt5 = box('Fifth metatarsal bone', side), calc = box('Calcaneus', side);
      const hip = hipLm ? toGl(hipLm.position) : new THREE.Vector3(s * 0.085, femur.hi.y - 0.015, femur.c.z);
      const knee = new THREE.Vector3(tibia.c.x, tibia.hi.y + 0.022, tibia.c.z);                 // through the femoral condyles
      const ankle = new THREE.Vector3(talus.c.x, talus.lo.y + 0.6 * (talus.hi.y - talus.lo.y), talus.c.z);
      const ball = new THREE.Vector3((mt1.c.x + mt5.c.x) / 2, 0.02, (mt1.hi.z + mt5.hi.z) / 2 - 0.008);   // metatarsal heads
      { const pat = box('Patella', side); this.kneecap[side] = { p: pat.c, thigh: femur.c, radius: Math.hypot(pat.c.y - knee.y, pat.c.z - knee.z) }; }
      P[`hip-${side}`] = hip; P[`knee-${side}`] = knee; P[`ankle-${side}`] = ankle; P[`ball-${side}`] = ball;
      P[`heel-${side}`] = new THREE.Vector3(calc.c.x, calc.lo.y, calc.lo.z + 0.01);             // lowest point of the heel
      P[`tendon-${side}`] = new THREE.Vector3(calc.c.x, calc.lo.y + 0.03, calc.lo.z + 0.003);   // insertion of the calcaneal tendon
      P[`calf-${side}`] = new THREE.Vector3(tibia.c.x, tibia.lo.y + 0.22, tibia.lo.z - 0.02);    // where the tendon leaves the calf muscles

      // arm
      const hum = box('Humerus', side), rad = box('Radius', side), ulna = box('Ulna', side), mc3 = box('Third metacarpal bone', side);
      type B = { lo: THREE.Vector3; hi: THREE.Vector3 };
      const medial = (b: B) => (side === 'r' ? b.hi.x : b.lo.x), lateral = (b: B) => (side === 'r' ? b.lo.x : b.hi.x);
      const shoulder = new THREE.Vector3(medial(hum) + s * 0.024, hum.hi.y - 0.024, hum.c.z);    // centre of the humeral head
      const elbow = new THREE.Vector3(lateral(hum) - s * 0.027, hum.lo.y + 0.013, hum.c.z);
      const wrist = new THREE.Vector3((lateral(rad) + lateral(ulna)) / 2 - s * 0.010, Math.min(rad.lo.y, ulna.lo.y) - 0.006, mc3.c.z - 0.02);
      const tip = new THREE.Vector3(mc3.c.x + s * 0.012, mc3.lo.y - 0.11, mc3.hi.z + 0.01);
      // pronation turns the radius about the line from its head (at the elbow) to the head of the ulna (at the wrist)
      const radialHead = new THREE.Vector3(medial(rad) + s * 0.010, rad.hi.y - 0.012, elbow.z);
      const ulnarHead = new THREE.Vector3(lateral(ulna) - s * 0.008, ulna.lo.y + 0.012, wrist.z);
      const hDir = elbow.clone().sub(shoulder).normalize(), fDir = wrist.clone().sub(elbow).normalize(), handDir = tip.clone().sub(wrist).normalize();
      const fLen = wrist.distanceTo(elbow);
      P[`shoulder-${side}`] = shoulder; P[`elbow-${side}`] = elbow; P[`wrist-${side}`] = wrist;
      armBox[side].setFromPoints([shoulder, elbow, wrist, tip]).expandByScalar(0.11);

      // Membership of the arm, measured from its axis (shoulder, elbow, wrist, fingertip) at the point's height:
      // generous on the outer side, where nothing else is (the deltoid and the bulk of the forearm lie well
      // outside the joint centres), tight on the inner side, where the chest wall, the hip and the thigh are close.
      const armTop = shoulder.y + 0.09, armBottom = tip.y - 0.05;
      const shoulderW = (p: THREE.Vector3) => {
        if (p.x * s < 0.06 || p.y > armTop || p.y < armBottom) return 0;
        let a: THREE.Vector3, b: THREE.Vector3;
        if (p.y > elbow.y) { a = shoulder; b = elbow; } else if (p.y > wrist.y) { a = elbow; b = wrist; } else { a = wrist; b = tip; }
        const t = Math.min(1.2, Math.max(-0.4, (a.y - p.y) / (a.y - b.y)));
        const dx = (p.x - (a.x + (b.x - a.x) * t)) * s, dz = p.z - (a.z + (b.z - a.z) * t);     // outwards, forwards
        // How far inwards the arm reaches. Measured on the skin of this model: the arm's inner surface lies within
        // 45 mm of the axis all the way down, the chest wall and the hip no closer than 65 mm; the hand's inner edge
        // reaches 60 mm, the thigh beside it is 90 mm away. The boundary runs through that gap.
        // (near the armpit the arm's own folds reach 60 mm and the chest wall is not yet beside it)
        const inner = p.y > elbow.y + 0.05 ? 0.062 : p.y > wrist.y ? 0.051 : 0.062;
        const g = (dx >= 0 ? 1 - smooth(0.10, 0.125, dx) : 1 - smooth(inner, inner + (p.y > elbow.y + 0.05 ? 0.012 : p.y > wrist.y ? 0.009 : 0.018), -dx)) * (1 - smooth(0.075, 0.095, Math.abs(dz)));
        return g > 0 ? g * along(p, shoulder, hDir, -0.04, 0.075) : 0;
      };
      armW[side] = shoulderW;
      // the leg begins below an oblique plane through the hip joint (the line of the groin), on its own side of the midline
      const groin = new THREE.Vector3(s * 0.45, -1, 0).normalize(), down = new THREE.Vector3(0, -1, 0);
      const hipW = (p: THREE.Vector3) => {
        if (p.x * s < -0.005 || p.y > hip.y + 0.12) return 0;
        const w = along(p, hip, groin, -0.035, 0.045) * smooth(-0.005, 0.025, p.x * s);
        return w > 0 ? w * (1 - shoulderW(p)) : 0;
      };
      const kneeW = (p: THREE.Vector3) => { if (p.y > knee.y + 0.05) return 0; const h = hipW(p); return h > 0 ? h * along(p, knee, down, -0.045, 0.045) : 0; };
      const ankleW = (p: THREE.Vector3) => { if (p.y > ankle.y + 0.025) return 0; const h = hipW(p); return h > 0 ? h * along(p, ankle, down, -0.02, 0.02) : 0; };
      const toesW = (p: THREE.Vector3) => { if (p.y > ankle.y + 0.02 || p.z < ball.z - 0.013) return 0; const h = hipW(p); return h > 0 ? h * along(p, ball, Z, -0.012, 0.012) : 0; };
      const legReach = (top: number) => (b: THREE.Box3) => b.min.y < top && (s > 0 ? b.max.x > -0.005 : b.min.x < 0.005);
      const armReach = (from: THREE.Vector3, pad: number) => { const r = new THREE.Box3().setFromPoints([from, wrist, tip]).expandByScalar(pad); return (b: THREE.Box3) => b.intersectsBox(r); };

      // hinge axes run across the limb in the frontal plane (through the epicondyles; through the styloid processes)
      const elbowAxis = new THREE.Vector3(hDir.y, -hDir.x, 0).normalize();
      const wristAxis = new THREE.Vector3(fDir.y, -fDir.x, 0).normalize();
      const J = (key: string, centre: THREE.Vector3, axes: Record<string, THREE.Vector3>, order: string[], weight: (p: THREE.Vector3) => number, reach: (b: THREE.Box3) => boolean): Joint =>
        ({ id: `${key}-${side}`, key, side, centre, axes, order, weight, reach, q: new THREE.Quaternion(), active: false });
      sideJoints[side] = {
        toes: J('toes', ball, { flex: new THREE.Vector3(-1, 0, 0) }, ['flex'], toesW, legReach(ankle.y + 0.02)),
        ankle: J('ankle', ankle, { flex: new THREE.Vector3(1, 0, 0) }, ['flex'], ankleW, legReach(ankle.y + 0.025)),
        knee: J('knee', knee, { flex: new THREE.Vector3(1, 0, 0) }, ['flex'], kneeW, legReach(knee.y + 0.05)),
        hip: J('hip', hip, { flex: new THREE.Vector3(-1, 0, 0), abd: mirror(new THREE.Vector3(0, 0, -1)), rot: mirror(new THREE.Vector3(0, 1, 0)) }, ['abd', 'flex', 'rot'], hipW, legReach(hip.y + 0.12)),
        wrist: J('wrist', wrist, { flex: wristAxis, dev: mirror(new THREE.Vector3(0, 0, -1)) }, ['flex', 'dev'],
          (p) => { const a = shoulderW(p); return a > 0 ? a * along(p, wrist, handDir, -0.015, 0.02) : 0; }, armReach(wrist, 0.10)),
        forearm: J('forearm', radialHead, { pron: radialHead.clone().sub(ulnarHead).normalize().multiplyScalar(flip) }, ['pron'],
          (p) => { const a = shoulderW(p); return a > 0 ? a * along(p, elbow, fDir, 0.02, fLen - 0.01) : 0; }, armReach(elbow, 0.10)),
        elbow: J('elbow', elbow, { flex: elbowAxis }, ['flex'],
          (p) => { const a = shoulderW(p); return a > 0 ? a * along(p, elbow, fDir, -0.035, 0.035) : 0; }, armReach(elbow, 0.14)),
        shoulder: J('shoulder', shoulder, { flex: new THREE.Vector3(-1, 0, 0), abd: mirror(new THREE.Vector3(0, 0, -1)), rot: hDir.clone().negate().multiplyScalar(flip) }, ['abd', 'flex', 'rot'],
          shoulderW, (b) => b.intersectsBox(armBox[side])),
      };
    }
    const trunkLo = l5.c.y - 0.01, trunkHi = t10.c.y;
    const trunkW = (p: THREE.Vector3) => { const h = smooth(trunkLo, trunkHi, p.y); return h >= 1 ? 1 : Math.max(h, armW.l(p), armW.r(p)); };
    const neck: Joint = { id: 'neck', key: 'neck', side: null, centre: neckC, axes: midAxes, order: ['rot', 'side', 'flex'], weight: neckW, reach: (b) => b.max.y > neckLo, q: new THREE.Quaternion(), active: false };
    const trunk: Joint = { id: 'trunk', key: 'trunk', side: null, centre: trunkC, axes: midAxes, order: ['rot', 'side', 'flex'], weight: trunkW,
      reach: (b) => b.max.y > trunkLo || b.intersectsBox(armBox.l) || b.intersectsBox(armBox.r), q: new THREE.Quaternion(), active: false };
    // periphery first, then inwards
    for (const k of ['toes', 'ankle', 'knee', 'hip']) for (const side of ['r', 'l'] as Side[]) this.joints.push(sideJoints[side][k]);
    for (const k of ['wrist', 'forearm', 'elbow', 'shoulder']) for (const side of ['r', 'l'] as Side[]) this.joints.push(sideJoints[side][k]);
    this.joints.push(neck, trunk);
    for (const j of this.joints) this.byId.set(j.id, j);
    for (const def of JOINTS) for (const id of def.sided ? [`${def.key}-l`, `${def.key}-r`] : [def.key]) for (const d of def.dofs) this.angles.set(`${id}.${d.key}`, d.rest);
    // how long each limiting muscle is in its reference posture (measured on the right side; the model is symmetric)
    for (const l of STRETCH_LIMITS) {
      for (const [j, d, v] of l.at) this.setRaw(`${j}-r`, d, v);
      const len = this.muscleLength({ name: l.muscle, side: 'r' });
      if (len) this.limits.push({ muscle: l.muscle, label: l.label, max: len.now });
      this.reset();
    }
  }

  /** Is any joint away from its rest angle? */
  get posed() { return this.joints.some((j) => j.active); }

  /** Anatomical angle of one degree of freedom, degrees. */
  get(id: string, dof: string) { return this.angles.get(`${id}.${dof}`) ?? 0; }

  /** Set an anatomical angle; it is clamped to the joint's range of motion. Returns the value that was applied. */
  set(id: string, dof: string, degrees: number) {
    const def = JOINTS.find((d) => d.key === id.replace(/-[lr]$/, ''))?.dofs.find((d) => d.key === dof);
    if (!def || !this.byId.has(id)) return 0;
    const from = this.get(id, dof), want = Math.min(def.max, Math.max(def.min, degrees));
    this.lastLimit = '';
    this.setRaw(id, dof, want);
    // a muscle crossing two joints may stop the movement before the joint's own range does
    const side = /-l$/.test(id) ? 'l' : /-r$/.test(id) ? 'r' : null;
    const over = () => (side ? this.limits.find((l) => { const len = this.muscleLength({ name: l.muscle, side }); return !!len && len.now > l.max + 1e-5; }) : undefined);
    const stop = over();
    if (!stop) return want;
    this.setRaw(id, dof, from);
    if (over()) { this.setRaw(id, dof, want); return want; }       // already past it (set directly elsewhere): do not trap the joint
    let lo = from, hi = want;                                       // lo is allowed, hi is not
    for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; this.setRaw(id, dof, mid); if (over()) hi = mid; else lo = mid; }
    this.setRaw(id, dof, lo);
    this.lastLimit = stop.label;
    return lo;
  }
  private setRaw(id: string, dof: string, degrees: number) {
    this.angles.set(`${id}.${dof}`, degrees);
    this.updateJoint(this.byId.get(id)!);
  }

  private updateJoint(j: Joint) {
    const def = JOINTS.find((d) => d.key === j.key)!;
    j.q.identity();
    const q = new THREE.Quaternion();
    let any = false;
    for (const key of j.order) {
      const d = def.dofs.find((x) => x.key === key)!;
      const delta = (this.angles.get(`${j.id}.${key}`) ?? d.rest) - d.rest;
      if (Math.abs(delta) > 1e-4) any = true;
      j.q.multiply(q.setFromAxisAngle(j.axes[key], THREE.MathUtils.degToRad(delta)));
    }
    j.active = any;
  }

  reset() {
    for (const def of JOINTS) for (const id of def.sided ? [`${def.key}-l`, `${def.key}-r`] : [def.key]) for (const d of def.dofs) this.angles.set(`${id}.${d.key}`, d.rest);
    for (const j of this.joints) this.updateJoint(j);
    this.heel = 0; this.rootOffset.set(0, 0, 0);
  }

  /** Heel raise on both feet, 0..1 of the available plantarflexion: the forefoot stays on the ground and the body rises. */
  setHeelRaise(amount: number, bodyMassKg = 70, legs: 1 | 2 = 2): HeelRaise {
    this.heel = Math.min(1, Math.max(0, amount));
    const ankleDof = JOINTS.find((d) => d.key === 'ankle')!.dofs[0], toeDof = JOINTS.find((d) => d.key === 'toes')!.dofs[0];
    const angle = this.heel * Math.min(ankleDof.max, toeDof.max);
    for (const side of ['l', 'r'] as Side[]) { this.set(`ankle-${side}`, 'flex', angle); this.set(`toes-${side}`, 'flex', angle); }
    // The toes are rotated back by the same angle, so they keep their orientation and are only displaced; moving the
    // whole body by the opposite of that displacement plants them: the foot turns about the ball and the body rises.
    const A = this.P['ankle-r'], M = this.P['ball-r'];
    const R = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(angle));
    const Mrot = M.clone().sub(A).applyQuaternion(R).add(A);               // the ball of the foot as carried by the ankle
    this.rootOffset.copy(M).sub(Mrot);
    // statics of the foot, per leg, about the ankle: the ground pushes up on the ball, the tendon pulls up on the heel
    const I = this.P['tendon-r'].clone().sub(A).applyQuaternion(R).add(A), C = this.P['calf-r'];
    const dir = C.clone().sub(I).normalize();
    const tendonArm = A.clone().sub(I).cross(dir).length();                // distance from the ankle to the tendon's line
    const loadArm = Math.abs(Mrot.z - A.z);                                // horizontal distance from the ankle to the ball
    const W = bodyMassKg * 9.81 / legs;
    const F = W * loadArm / Math.max(tendonArm, 1e-4);
    const joint = new THREE.Vector3(0, W, 0).addScaledVector(dir, F).length();   // the tibia presses down with the sum of both
    const heel0 = this.P['heel-r'], heel1 = heel0.clone().sub(A).applyQuaternion(R).add(A).add(this.rootOffset);
    return { angle, heelRise: heel1.y - heel0.y, bodyRise: this.rootOffset.y, tendonArm, loadArm, tendonForce: F, jointForce: joint, weightPerLeg: W };
  }
  get heelRaise() { return this.heel; }

  /** Per-vertex data for a mesh: rest positions in the body frame and each joint's weights (computed on first use). */
  private prepare(mesh: OrganMesh) {
    let d = this.prepared.get(mesh);
    if (d) return d;
    mesh.updateMatrix();
    const g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal as THREE.BufferAttribute | undefined, n = pos.count;
    const rest = new Float32Array(n * 3), restN = nor ? new Float32Array(n * 3) : null;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrix), bb = new THREE.Box3();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix); rest[i * 3] = v.x; rest[i * 3 + 1] = v.y; rest[i * 3 + 2] = v.z; bb.expandByPoint(v);
      if (nor && restN) { v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); restN[i * 3] = v.x; restN[i * 3 + 1] = v.y; restN[i * 3 + 2] = v.z; }
    }
    d = { rest, restN, box: bb, w: this.joints.map(() => undefined as unknown as null), deformed: false, sig: '' };
    this.prepared.set(mesh, d);
    return d;
  }

  /** How strongly a bone (as one rigid piece) follows a joint. */
  private boneWeight(j: Joint, name: string, side: Side | null, centre: THREE.Vector3) {
    let w = j.weight(centre);
    if (name === 'Patella' && j.key === 'knee' && j.side === side) w = 1;       // the kneecap rides with the shank
    // pronation: the radius turns about the ulna, which stays with the humerus
    if (j.key === 'forearm' && j.side === side) { if (name === 'Ulna') w = 0; else if (name === 'Radius') w = 1; }
    if (j.key !== 'neck' && j.key !== 'trunk') w = w > 0.5 ? 1 : 0;              // limb bones belong to one segment
    return w;
  }

  /** Where a point fixed to a bone is in the current pose (body frame, without the root offset). */
  private carried(p: THREE.Vector3, name: string, side: Side | null, boneCentre: THREE.Vector3) {
    const out = p.clone(), q = new THREE.Quaternion(), ident = new THREE.Quaternion();
    for (const j of this.joints) {
      if (!j.active) continue;
      const w = this.boneWeight(j, name, side, boneCentre);
      if (w <= 1e-4) continue;
      if (w >= 0.9999) q.copy(j.q); else q.copy(ident).slerp(j.q, w);
      out.sub(j.centre).applyQuaternion(q).add(j.centre);
    }
    return out;
  }

  /** Distance from a muscle's origin to its insertion (centroids of its footprints), at rest and in the current pose, metres. */
  muscleLength(organ: Pick<OrganEntry, 'name' | 'side'> & { parents?: string[] }): { rest: number; now: number } | null {
    const side = organ.side ?? '';
    const own = this.attach.get(`${organ.name}|${side}`);
    // A head of a muscle has its own origin but shares the insertion (the calcaneal tendon, the quadriceps tendon, ...):
    // that end is recorded on the muscle the head belongs to.
    const shared = [COMMON.find(([re]) => re.test(organ.name))?.[1], ...(organ.parents ?? []).map((p) => p.replace(/\.g$/, ''))]
      .filter((n): n is string => !!n && n !== organ.name).map((n) => this.attach.get(`${n}|${side}`)).filter((x) => !!x);
    const end = (k: 'origin' | 'insertion') => (own && own[k].length ? own[k] : shared.find((x) => x![k].length)?.[k] ?? []);
    const origin = end('origin');
    let insertion = end('insertion'), wrap = 0;
    // The quadriceps pulls on the kneecap, which glides round the end of the femur. Measured to its tibial insertion
    // in a straight line the muscle would cut through the bent knee; instead it is measured to where the kneecap
    // sits on the thigh, plus the arc the tendon wraps round the femur as the knee bends.
    const knee = this.kneecap[side as Side];
    if (knee && (COMMON[1][0].test(organ.name) || organ.name === COMMON[1][1])) {
      insertion = [{ p: knee.p, bone: knee.thigh, name: 'Femur', side: side as Side }];
      wrap = knee.radius * THREE.MathUtils.degToRad(Math.max(0, this.get(`knee-${side}`, 'flex')));
    }
    if (!origin.length || !insertion.length) return null;
    const mean = (l: typeof origin, posed: boolean) => { const c = new THREE.Vector3(); for (const f of l) c.add(posed ? this.carried(f.p, f.name, f.side, f.bone) : f.p); return c.multiplyScalar(1 / l.length); };
    const rest = mean(origin, false).distanceTo(mean(insertion, false));
    if (rest < 0.004) return null;
    return { rest, now: mean(origin, true).distanceTo(mean(insertion, true)) + wrap };
  }

  /** A joint's weights for a mesh: null if it does not touch it, one number for a rigid organ, else one per vertex. */
  private weights(mesh: OrganMesh, d: { rest: Float32Array; box: THREE.Box3; w: (Float32Array | number | null)[] }, ji: number) {
    if (d.w[ji] !== undefined) return d.w[ji];
    const j = this.joints[ji], organ: OrganEntry = mesh.userData.organ, p = new THREE.Vector3();
    if (!j.reach(d.box)) return (d.w[ji] = null);
    const rigid = organ.system === 'skeletal' && (organ.role ?? 'organ') === 'organ';
    if (rigid) {
      const w = this.boneWeight(j, organ.name, organ.side, mesh.userData.centre);   // a bone moves as one piece
      return (d.w[ji] = w > 1e-4 ? w : null);
    }
    // Organs other than the skin and the fascial sheets belong to a region of their own (by where their centre
    // lies): a thigh muscle does not follow the hand that hangs next to it, a trunk organ follows no joint beyond
    // the shoulder. The skin is one continuous surface and is weighed by position alone, so it cannot tear.
    const continuous = organ.system === 'integumentary' || organ.system === 'fascia';
    const armJoint = j.key === 'shoulder' || j.key === 'elbow' || j.key === 'forearm' || j.key === 'wrist';
    const legJoint = j.key === 'hip' || j.key === 'knee' || j.key === 'ankle' || j.key === 'toes';
    if (!continuous) {
      const zone = this.zoneOf(mesh);
      if (armJoint && (zone === 'leg' || (zone === 'trunk' && j.key !== 'shoulder'))) return (d.w[ji] = null);
      if (legJoint && zone === 'arm') return (d.w[ji] = null);
    }
    // Everything soft is weighed by position alone, with the same function: the pose is then one continuous warp
    // of space, and no tissue is pushed through its neighbour.
    const n = d.rest.length / 3, w = new Float32Array(n);
    let any = false;
    for (let i = 0; i < n; i++) {
      p.set(d.rest[i * 3], d.rest[i * 3 + 1], d.rest[i * 3 + 2]);
      const x = j.weight(p);
      if (x > 1e-4) { w[i] = x; any = true; }
    }
    return (d.w[ji] = any ? w : null);
  }

  private zones = new WeakMap<OrganMesh, 'arm' | 'leg' | 'trunk'>();
  /** Which part of the body an organ belongs to, by where its centre lies in the rest pose. */
  private zoneOf(mesh: OrganMesh) {
    let z = this.zones.get(mesh);
    if (z) return z;
    const c = mesh.userData.centre, w = (id: string) => this.byId.get(id)!.weight(c);
    z = Math.max(w('shoulder-l'), w('shoulder-r')) > 0.5 ? 'arm' : Math.max(w('hip-l'), w('hip-r')) > 0.5 ? 'leg' : 'trunk';
    this.zones.set(mesh, z);
    return z;
  }

  /** Put meshes into the current pose. Meshes no joint touches are left alone (and cost one check). */
  apply(meshes: OrganMesh[]) {
    const active = this.joints.map((j, i) => (j.active ? i : -1)).filter((i) => i >= 0);
    const p = new THREE.Vector3(), nv = new THREE.Vector3(), q = new THREE.Quaternion(), ident = new THREE.Quaternion();
    for (const mesh of meshes) {
      let d = this.prepared.get(mesh);
      if (!d && !active.length) continue;
      d = this.prepare(mesh);
      const used: { j: Joint; w: Float32Array | number }[] = [];
      for (const ji of active) { const w = this.weights(mesh, d, ji); if (w !== null) used.push({ j: this.joints[ji], w }); }
      if (!used.length && !d.deformed) continue;
      const sig = used.map((u) => `${u.j.id}:${u.j.q.x.toFixed(5)},${u.j.q.y.toFixed(5)},${u.j.q.z.toFixed(5)},${u.j.q.w.toFixed(5)}`).join('|');
      if (d.deformed && sig === d.sig) continue;                               // nothing that moves this mesh has changed
      d.sig = sig;
      const g = mesh.geometry, n = d.rest.length / 3;
      if (!d.deformed) {
        // from here on the mesh holds plain positions in the body frame (the quantized ones cannot be moved freely)
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d.rest), 3));
        if (d.restN) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(d.restN), 3));
        mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.scale.set(1, 1, 1); mesh.updateMatrix(); mesh.updateMatrixWorld(true);
        mesh.frustumCulled = false;
        d.deformed = true;
      }
      const pos = g.attributes.position.array as Float32Array, nor = d.restN ? (g.attributes.normal.array as Float32Array) : null;
      for (let i = 0; i < n; i++) {
        p.set(d.rest[i * 3], d.rest[i * 3 + 1], d.rest[i * 3 + 2]);
        if (nor && d.restN) nv.set(d.restN[i * 3], d.restN[i * 3 + 1], d.restN[i * 3 + 2]);
        for (const u of used) {
          const w = typeof u.w === 'number' ? u.w : u.w[i];
          if (w <= 1e-4) continue;
          if (w >= 0.9999) q.copy(u.j.q); else q.copy(ident).slerp(u.j.q, w);
          p.sub(u.j.centre).applyQuaternion(q).add(u.j.centre);
          if (nor) nv.applyQuaternion(q);
        }
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        if (nor) { nor[i * 3] = nv.x; nor[i * 3 + 1] = nv.y; nor[i * 3 + 2] = nv.z; }
      }
      g.attributes.position.needsUpdate = true;
      if (nor) g.attributes.normal.needsUpdate = true;
      g.userData.bvhStale = true;
    }
    this.onChange();
  }

  /** Bring the picking structures of moved meshes up to date (call before a ray cast). */
  static refit(meshes: OrganMesh[]) {
    for (const m of meshes) {
      const g = m.geometry as THREE.BufferGeometry & { boundsTree?: { refit: () => void }; computeBoundsTree?: (o?: object) => void };
      if (!g.userData.bvhStale) continue;
      if (g.userData.bvhRebuilt && g.boundsTree) g.boundsTree.refit();
      else { g.computeBoundsTree?.({ targetLeafSize: 8 }); g.userData.bvhRebuilt = true; }   // the first time the vertex data changed type
      g.userData.bvhStale = false;
    }
  }

  /** Joint centres and reference points, for drawing or measuring. */
  point(name: string) { return this.P[name]; }
}
