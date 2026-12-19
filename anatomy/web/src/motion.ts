import * as THREE from 'three';
import type { Manifest, OrganEntry } from './types';
import type { OrganMesh } from './loader';
import { TISSUE_CLASSES } from './materials';
import { measureElbowAxis, measurePatella, patellaPose, patellaTravel, tibialRotation, carryingAngle, type PatellaPath, type ElbowAxis, type V3 } from './bodymotion/patella';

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
  { muscle: 'Rectus femoris muscle', label: 'rectus femoris', at: [['hip', 'flex', 0], ['knee', 'flex', 135]] },             // full knee flexion at a neutral hip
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
  /** a set of joints moved together (all four fingers, all five toes): its angles are those of its members */
  group?: string[];
}

const FINGER_DOFS: Dof[] = [
  { key: 'mcp', label: 'knuckle (metacarpophalangeal)', min: -20, max: 90, rest: 0, neg: 'extension', pos: 'flexion' },
  { key: 'pip', label: 'middle joint (proximal interphalangeal)', min: 0, max: 110, rest: 0, neg: 'extension', pos: 'flexion' },
  { key: 'dip', label: 'end joint (distal interphalangeal)', min: 0, max: 80, rest: 0, neg: 'extension', pos: 'flexion' } ];
const TOE_DOFS: Dof[] = [{ key: 'flex', label: 'extension / flexion (metatarsophalangeal joint)', min: -40, max: 70, rest: 0, neg: 'flexion', pos: 'extension' }];
const TOES: [string, string, string][] = [['toe1', 'Great toe', 'First'], ['toe2', 'Second toe', 'Second'], ['toe3', 'Third toe', 'Third'], ['toe4', 'Fourth toe', 'Fourth'], ['toe5', 'Little toe', 'Fifth']];

/** Ranges of motion: the AAOS normal values, the same as the muscle-action table (./bodymotion/muscledata.ts), in degrees; the trunk, the girdle, the fingers' and toes' joints after Kapandji. `rest` is the anatomical angle of the rest pose. */
export const JOINTS: JointDef[] = [
  { key: 'neck', label: 'Neck', sided: false, dofs: [
    { key: 'flex', label: 'flexion / extension', min: -45, max: 45, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'side', label: 'lateral flexion', min: -45, max: 45, rest: 0, neg: 'left', pos: 'right' },
    { key: 'rot', label: 'rotation', min: -60, max: 60, rest: 0, neg: 'right', pos: 'left' } ] },
  { key: 'trunk', label: 'Trunk (thoracolumbar spine)', sided: false, note: 'spread over the lumbar and lower thoracic vertebrae', dofs: [
    { key: 'flex', label: 'flexion / extension', min: -30, max: 80, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'side', label: 'lateral flexion', min: -35, max: 35, rest: 0, neg: 'left', pos: 'right' },
    { key: 'rot', label: 'rotation', min: -45, max: 45, rest: 0, neg: 'right', pos: 'left' } ] },
  { key: 'shoulder', label: 'Shoulder', sided: true, note: 'the angle of the arm against the trunk. Beyond the first 30 degrees of raising the arm, the shoulder blade and the collar bone supply two fifths of each further degree (up to 60 of the full 180 degrees, a third overall) and the shoulder joint itself the rest', dofs: [
    { key: 'flex', label: 'flexion / extension', min: -60, max: 180, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'abd', label: 'abduction / adduction', min: 0, max: 180, rest: 11, neg: 'adduction', pos: 'abduction' },
    { key: 'rot', label: 'rotation', min: -90, max: 70, rest: 0, neg: 'external', pos: 'internal' } ] },
  { key: 'girdle', label: 'Shoulder girdle', sided: true, note: 'the collar bone turning at the breastbone, carrying the shoulder blade and the arm (a shrug)', dofs: [
    { key: 'elev', label: 'elevation / depression', min: -5, max: 30, rest: 0, neg: 'depression', pos: 'elevation' } ] },
  { key: 'elbow', label: 'Elbow', sided: true, dofs: [
    { key: 'flex', label: 'flexion', min: 0, max: 150, rest: 0, neg: 'extension', pos: 'flexion' } ] },
  { key: 'forearm', label: 'Forearm', sided: true, note: 'the rest pose is the anatomical position: fully supinated', dofs: [
    { key: 'pron', label: 'pronation / supination', min: -80, max: 80, rest: -80, neg: 'supination', pos: 'pronation' } ] },
  { key: 'wrist', label: 'Wrist', sided: true, dofs: [
    { key: 'flex', label: 'flexion / extension', min: -70, max: 80, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'dev', label: 'radial / ulnar deviation', min: -30, max: 20, rest: 0, neg: 'ulnar', pos: 'radial' } ] },
  { key: 'fingers', label: 'Fingers (all four together)', sided: true, group: ['index', 'middle', 'ring', 'little'], dofs: FINGER_DOFS },
  { key: 'index', label: 'Index finger', sided: true, dofs: FINGER_DOFS },
  { key: 'middle', label: 'Middle finger', sided: true, dofs: FINGER_DOFS },
  { key: 'ring', label: 'Ring finger', sided: true, dofs: FINGER_DOFS },
  { key: 'little', label: 'Little finger', sided: true, dofs: FINGER_DOFS },
  { key: 'thumb', label: 'Thumb', sided: true, dofs: [
    { key: 'cmc', label: 'base (carpometacarpal): palmar abduction', min: 0, max: 60, rest: 0, neg: 'adduction', pos: 'abduction' },
    { key: 'opp', label: 'base: opposition (turning the pad towards the fingers)', min: 0, max: 45, rest: 0, neg: 'reposition', pos: 'opposition' },
    { key: 'mcp', label: 'knuckle (metacarpophalangeal)', min: 0, max: 50, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'ip', label: 'end joint (interphalangeal)', min: 0, max: 80, rest: 0, neg: 'extension', pos: 'flexion' } ] },
  { key: 'hip', label: 'Hip', sided: true, dofs: [
    { key: 'flex', label: 'flexion / extension', min: -30, max: 120, rest: 0, neg: 'extension', pos: 'flexion' },
    { key: 'abd', label: 'abduction / adduction', min: -30, max: 45, rest: 0, neg: 'adduction', pos: 'abduction' },
    { key: 'rot', label: 'rotation', min: -45, max: 45, rest: 0, neg: 'external', pos: 'internal' } ] },
  { key: 'knee', label: 'Knee', sided: true, dofs: [
    { key: 'flex', label: 'flexion', min: -5, max: 135, rest: 0, neg: 'hyperextension', pos: 'flexion' } ] },
  { key: 'ankle', label: 'Ankle', sided: true, dofs: [
    { key: 'flex', label: 'plantarflexion / dorsiflexion', min: -20, max: 50, rest: 0, neg: 'dorsiflexion', pos: 'plantarflexion' },
    { key: 'inv', label: 'inversion / eversion (foot, turned about the subtalar axis)', min: -15, max: 35, rest: 0, neg: 'eversion', pos: 'inversion' } ] },
  { key: 'toes', label: 'Toes (all five together)', sided: true, group: TOES.map((t) => t[0]), dofs: TOE_DOFS },
  ...TOES.map(([key, label]) => ({ key, label, sided: true, dofs: TOE_DOFS })),
];

/** A joint instance: its centre, its axes (unit vectors, rest pose) and how strongly a rest-pose point follows it. */
interface Joint {
  id: string;                       // 'knee-r'
  /** whose angles drive it: its own id, or the group it belongs to ('fingers-r' drives twelve finger joints) */
  owner: string;
  key: string;
  side: Side | null;
  centre: THREE.Vector3;
  axes: Record<string, THREE.Vector3>;
  /** order in which the degrees of freedom combine: the first is the outermost rotation */
  order: string[];
  weight: (p: THREE.Vector3) => number;
  /** shoulder joint only: how the tissue of the armpit follows the arm (see Rig.weights) */
  fold?: { dir: THREE.Vector3; reach: number; along: (p: THREE.Vector3) => number; down: (p: THREE.Vector3) => number; depth: (p: THREE.Vector3) => number; dist: (p: THREE.Vector3) => number };
  /**
   * shoulder girdle only, which of its movements this is: 'scapula' the shoulder blade turning upwards on the chest
   * wall with the raised arm; 'follow' the collar bone following the blade's acromion; 'clavicle' the collar bone
   * rising at the breastbone in a shrug, carrying everything; 'level' the blade keeping upright as it is lifted
   */
  girdle?: 'clavicle' | 'scapula' | 'follow' | 'level';
  /** knee only: the tibia's turn about its own long axis that goes with flexion (screw-home), driven by the knee's flexion */
  screw?: boolean;
  /** 'follow' only: the collar bone's angle (radians) for a given upward rotation of the shoulder blade (radians) */
  followAngle?: (blade: number) => number;
  /** can any point of this box follow the joint? (conservative: saves weighing meshes far from it) */
  reach: (b: THREE.Box3) => boolean;
  q: THREE.Quaternion;              // current rotation
  active: boolean;
}

/** Muscles that lie on the shoulder blade or run from it down the arm: they travel with it as one piece. */
const ON_SCAPULA = /supraspinatus|infraspinatus|teres (major|minor)|subscapularis|deltoid|coracobrachialis|biceps brachii|triceps brachii|subacromial|subdeltoid/i;
const SCAPULAR_LIGAMENTS = /acromi|scapular ligament|glenohumeral|glenoid|coracohumeral|transverse humeral|trapezoid ligament|conoid/i, NOTHING = /^$/;
/** The regions of the skin that belong to the arm (the nails are told from those of the foot by where they are). */
const ARM_SKIN = /region of arm|bicipital groove|deltoid region|cubital fossa|region of elbow|forearm|region of wrist|radial foveola|^palm$|dorsum of hand|digits of hand/i, NAIL = /nail|perionyx|eponychium|hyponychium|lunule/i;
const LEG_SKIN = /thigh|femoral triangle|popliteal|region of knee|region of leg|ankle|malleol|foot|heel region|^sole$|metatarsal|hallucial/i;
/** Muscles that run from the trunk (or the shoulder blade) to the upper end of the humerus and form the folds of the armpit. */
const TO_HUMERUS = /pectoralis major|latissimus dorsi|teres major/i;
/** Muscles that tie the shoulder girdle to the trunk: they stretch between the two. */
const TO_GIRDLE = /trapezius|pectoralis|latissimus|rhomboid|levator scapulae|subclavius|omohyoid/i;
/** Share of raising the arm that comes from the shoulder girdle: nothing over the first 30 degrees, then 2 in 5, up to 60 degrees. */
const girdleShare = (raised: number) => Math.min(60, Math.max(0, (raised - 30) * 0.4));

/** The tibia turns about a vertical line through its medial condyle (the medial condyle hardly moves, the lateral rolls back): set this share of the tibia's width medial of the knee's centre. Drawn */
const MEDIAL_PIVOT_DRAWN = 0.25;
/**
 * The ankle's two axes, measured in 14 people (van den Bogert, Smith and Nigg 1994, J Biomech 27:1477, abstract opened;
 * https://doi.org/10.1016/0021-9290(94)90197-x): the talocrural axis, its lateral end 6.8 degrees back and 7.0 degrees
 * down; the subtalar axis, rising 37.4 degrees from the horizontal and running 18.0 degrees medial of the foot's long
 * axis as it goes forwards. Inversion and eversion are turned about the subtalar axis, the talus staying in the ankle.
 */
const ANKLE_AXES_VDB = { talocruralBack: 6.8, talocruralDown: 7.0, subtalarRise: 37.4, subtalarMedial: 18.0 };
/** The subtalar axis passes this share of the talus's height up from its lowest point (through the sinus tarsi). Drawn */
const SUBTALAR_HEIGHT_DRAWN = 0.25;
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

/** How a vertex of the armpit follows the shoulder joint: `t` of the way with its anchor on the humerus (`at` metres down it), `depth` in front of (+) or behind the arm. */
interface Fold { t: Float32Array; at: Float32Array; depth: Float32Array }
interface Prepared { /** a spindle-shaped muscle: its axis from origin to insertion at rest (null: not one) */ belly?: { from: THREE.Vector3; axis: THREE.Vector3; len: number; radius: number } | null; seam?: Float32Array; legSeam?: Float32Array; rest: Float32Array; restN: Float32Array | null; box: THREE.Box3; w: (Float32Array | number | null)[]; fold: (Fold | undefined)[]; deformed: boolean; sig: string }

export class Rig {
  readonly joints: Joint[] = [];
  private byId = new Map<string, Joint>();
  private armW: Record<Side, (p: THREE.Vector3) => number> = { l: () => 0, r: () => 0 };
  /** while the skin is being weighed: the sideways (x) part of the outward normal of the vertex in hand; otherwise null */
  private facing: number | null = null;
  /** every mesh the rig was last asked to pose, and where the skin of the arm has vertices (to find the seam it shares with the trunk) */
  private all: OrganMesh[] = [];
  private armSkin: Map<number, number[]> | null = null;
  private legSkin: Map<number, number[]> | null = null;
  /** while skin is being weighed for a joint of the leg: how far the vertex in hand belongs to the leg whatever its distance from the midline (1 for the leg's own skin, 0..1 on its seam with the trunk's); otherwise null */
  private legShare: number | null = null;
  private static ofLegSkin(mesh: OrganMesh) { const o: OrganEntry = mesh.userData.organ; return o.system === 'integumentary' && LEG_SKIN.test(o.name); }
  private static cell(x: number, y: number, z: number) { return (Math.floor(x * 100) + 500) * 1048576 + (Math.floor(y * 100) + 500) * 1024 + Math.floor(z * 100) + 500; }
  private static ofArmSkin(mesh: OrganMesh) { const o: OrganEntry = mesh.userData.organ; return o.system === 'integumentary' && (ARM_SKIN.test(o.name) || (NAIL.test(o.name) && mesh.userData.centre.y > 0.4)); }
  /**
   * For a region of trunk skin: how close each vertex lies to the skin of the arm, 1 on the seam between the two
   * (round the armpit and over the shoulder), 0 from 8 mm away. Seam vertices must move as the arm's do, or the
   * seam opens; the regions are separate meshes whose edges meet but do not share exact positions.
   */
  private seamOf(mesh: OrganMesh, d: Prepared, leg = false) {
    if (leg ? d.legSeam : d.seam) return (leg ? d.legSeam : d.seam)!;
    const of = leg ? Rig.ofLegSkin : Rig.ofArmSkin;
    if (leg && !this.legSkin) {
      const g = (this.legSkin = new Map<number, number[]>());
      for (const m of this.all) {
        if (!of(m)) continue;
        const r = this.prepare(m).rest;
        for (let i = 0; i < r.length; i += 3) { const k = Rig.cell(r[i], r[i + 1], r[i + 2]), l = g.get(k); if (l) l.push(r[i], r[i + 1], r[i + 2]); else g.set(k, [r[i], r[i + 1], r[i + 2]]); }
      }
    }
    if (!leg && !this.armSkin) {
      this.armSkin = new Map();
      for (const m of this.all) {
        if (!Rig.ofArmSkin(m)) continue;
        const r = this.prepare(m).rest;
        for (let i = 0; i < r.length; i += 3) { const k = Rig.cell(r[i], r[i + 1], r[i + 2]), l = this.armSkin.get(k); if (l) l.push(r[i], r[i + 1], r[i + 2]); else this.armSkin.set(k, [r[i], r[i + 1], r[i + 2]]); }
      }
    }
    const n = d.rest.length / 3, seam = new Float32Array(n), grid = (leg ? this.legSkin : this.armSkin)!;
    for (let i = 0; i < n; i++) {
      const x = d.rest[i * 3], y = d.rest[i * 3 + 1], z = d.rest[i * 3 + 2];
      let best = Infinity;
      for (let dx = -0.01; dx <= 0.011; dx += 0.01) for (let dy = -0.01; dy <= 0.011; dy += 0.01) for (let dz = -0.01; dz <= 0.011; dz += 0.01) {
        const l = grid.get(Rig.cell(x + dx, y + dy, z + dz));
        if (l) for (let k = 0; k < l.length; k += 3) { const q = (l[k] - x) ** 2 + (l[k + 1] - y) ** 2 + (l[k + 2] - z) ** 2; if (q < best) best = q; }
      }
      seam[i] = 1 - smooth(0.002, 0.008, Math.sqrt(best));
    }
    return leg ? (d.legSeam = seam) : (d.seam = seam);
  }
  /** while something that is no part of the arm is being weighed for a joint of the leg or the spine: the arm that hangs beside it is ignored */
  private armless = false;
  private foldSkin: Record<Side, (p: THREE.Vector3) => number> = { l: () => 0, r: () => 0 };
  private girdleRegion: Record<Side, (p: THREE.Vector3) => number> = { l: () => 0, r: () => 0 };
  private owned = new Map<string, Joint[]>();
  /** anatomical angles, degrees, keyed 'knee-r.flex' */
  private angles = new Map<string, number>();
  private prepared = new WeakMap<OrganMesh, Prepared>();
  /** translation of the whole body (the heel raise lifts it); apply to the group that holds every system */
  readonly rootOffset = new THREE.Vector3();
  private heel = 0;
  private P: Record<string, THREE.Vector3> = {};
  /** attachment footprints per muscle ('name|side'): where they are, and the centre of the bone each sits on */
  private attach = new Map<string, { origin: { p: THREE.Vector3; bone: THREE.Vector3; name: string; side: Side | null }[]; insertion: { p: THREE.Vector3; bone: THREE.Vector3; name: string; side: Side | null }[] }>();
  private kneecap: Partial<Record<Side, { p: THREE.Vector3; thigh: THREE.Vector3; radius: number }>> = {};
  /** measured on the bones' meshes the first time the body is posed (./bodymotion/patella.ts): the kneecap's path and the elbow's flexion axis, per side */
  private patella: Partial<Record<Side, PatellaPath>> = {};
  private patellaQ: Record<Side, { q: THREE.Quaternion; centre: THREE.Vector3; turn: number }> = { l: { q: new THREE.Quaternion(), centre: new THREE.Vector3(), turn: 0 }, r: { q: new THREE.Quaternion(), centre: new THREE.Vector3(), turn: 0 } };
  /** what was measured, for the panel and the checks */
  readonly measured: { patella: Partial<Record<Side, PatellaPath>>; elbow: Partial<Record<Side, ElbowAxis & { carrying: number }>> } = { patella: {}, elbow: {} };
  private measuredOnce = false;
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
    const fingerJoints: Joint[] = [];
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
      P[`hand-${side}`] = tip;                                                     // tip of the middle finger (for picking and dragging the hand)
      armBox[side].setFromPoints([shoulder, elbow, wrist, tip]).expandByScalar(0.11);

      // Membership of the arm, measured from its axis (shoulder, elbow, wrist, fingertip) at the point's height:
      // generous on the outer side, where nothing else is (the deltoid and the bulk of the forearm lie well
      // outside the joint centres), tight on the inner side, where the chest wall, the hip and the thigh are close.
      const armTop = shoulder.y + 0.09, armBottom = tip.y - 0.05;
      const shoulderW = (p: THREE.Vector3) => {
        if (this.armless || p.x * s < 0.06 || p.y > armTop || p.y < armBottom) return 0;
        let a: THREE.Vector3, b: THREE.Vector3;
        if (p.y > elbow.y) { a = shoulder; b = elbow; } else if (p.y > wrist.y) { a = elbow; b = wrist; } else { a = wrist; b = tip; }
        const t = Math.min(1.2, Math.max(-0.4, (a.y - p.y) / (a.y - b.y)));
        const dx = (p.x - (a.x + (b.x - a.x) * t)) * s, dz = p.z - (a.z + (b.z - a.z) * t);     // outwards, forwards
        // How far inwards the arm reaches. Measured on the skin of this model: the arm's inner surface lies within
        // 45 mm of the axis all the way down, the chest wall and the hip no closer than 65 mm; the hand's inner edge
        // reaches 60 mm, the thigh beside it is 90 mm away. The boundary runs through that gap.
        // (near the armpit the arm's own folds reach 60 mm and the chest wall is not yet beside it)
        const inner = p.y > elbow.y + 0.05 ? 0.062 : p.y > wrist.y ? 0.051 : 0.062;
        let within: number;
        if (dx >= 0) within = 1 - smooth(0.10, 0.125, dx);
        else {
          within = 1 - smooth(inner, inner + (p.y > elbow.y + 0.05 ? 0.012 : p.y > wrist.y ? 0.009 : 0.018), -dx);
          // Skin. Where the arm hangs closest, the chest wall and the hip reach into the edge of this limit, and a
          // vertex of theirs that is given a share of the arm is dragged out into a web when the arm is raised.
          // Which way the skin faces tells the two apart: the trunk faces the arm, the arm's inner side the trunk.
          if (this.facing !== null && within < 1) within *= 1 - smooth(0.1, 0.5, this.facing * s) * smooth(0, 0.03, 1 - within);
        }
        const g = within * (1 - smooth(0.075, 0.095, Math.abs(dz)));
        return g > 0 ? g * along(p, shoulder, hDir, -0.04, 0.075) : 0;
      };
      armW[side] = shoulderW;
      // the leg begins below an oblique plane through the hip joint (the line of the groin), on its own side of the midline
      const groin = new THREE.Vector3(s * 0.45, -1, 0).normalize(), down = new THREE.Vector3(0, -1, 0);
      const hipW = (p: THREE.Vector3) => {
        // The skin of the thigh belongs to the leg right up to the midline, where the two thighs meet; everything
        // else there (the perineum, and all that lies under the skin) is shared out across the midline.
        const own = this.legShare ?? 0;
        if (p.x * s < (own > 0 ? -0.03 : -0.005) || p.y > hip.y + 0.12) return 0;
        const w = along(p, hip, groin, -0.035, 0.045) * Math.max(own, smooth(-0.005, 0.025, p.x * s));
        return w > 0 ? w * (1 - shoulderW(p)) : 0;
      };
      const kneeW = (p: THREE.Vector3) => { if (p.y > knee.y + 0.05) return 0; const h = hipW(p); return h > 0 ? h * along(p, knee, down, -0.045, 0.045) : 0; };
      const ankleW = (p: THREE.Vector3) => { if (p.y > ankle.y + 0.025) return 0; const h = hipW(p); return h > 0 ? h * along(p, ankle, down, -0.02, 0.02) : 0; };
      const toesW = (p: THREE.Vector3) => { if (p.y > ankle.y + 0.02 || p.z < ball.z - 0.013) return 0; const h = hipW(p); return h > 0 ? h * along(p, ball, Z, -0.012, 0.012) : 0; };
      // the borders between the toes: lines halfway between neighbouring toes, from their first to their last
      // phalanx (the toes do not run straight on from their metatarsals); the great toe is nearest the midline
      const toeLine = TOES.map(([, , n]) => { const a = box(`Proximal phalanx of ${n.toLowerCase()} finger of foot`, side).c, b = box(`Distal phalanx of ${n.toLowerCase()} finger of foot`, side).c; return { ax: a.x * s, az: a.z, bx: b.x * s, bz: b.z }; });
      const toeEdges = toeLine.slice(0, -1).map((t, k) => { const u = toeLine[k + 1]; return { ax: (t.ax + u.ax) / 2, az: (t.az + u.az) / 2, bx: (t.bx + u.bx) / 2, bz: (t.bz + u.bz) / 2 }; });
      const toeEdge = (k: number, z: number) => { const e = toeEdges[k]; return e.ax + (e.bx - e.ax) * (z - e.az) / (e.bz - e.az); };
      const legReach = (top: number) => (b: THREE.Box3) => b.min.y < top && (s > 0 ? b.max.x > -0.005 : b.min.x < 0.005);
      const armReach = (from: THREE.Vector3, pad: number) => { const r = new THREE.Box3().setFromPoints([from, wrist, tip]).expandByScalar(pad); return (b: THREE.Box3) => b.intersectsBox(r); };

      // hinge axes run across the limb in the frontal plane (through the epicondyles; through the styloid processes)
      const elbowAxis = new THREE.Vector3(hDir.y, -hDir.x, 0).normalize();
      const wristAxis = new THREE.Vector3(fDir.y, -fDir.x, 0).normalize();
      const J = (key: string, centre: THREE.Vector3, axes: Record<string, THREE.Vector3>, order: string[], weight: (p: THREE.Vector3) => number, reach: (b: THREE.Box3) => boolean): Joint =>
        ({ id: `${key}-${side}`, owner: `${key}-${side}`, key, side, centre, axes, order, weight, reach, q: new THREE.Quaternion(), active: false });
      // fingers and thumb: joint centres between consecutive bones, in proportion to their lengths; each finger is a
      // sleeve around its own line of bones, and each joint bends what lies beyond it towards the palm
      const segDist = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => {
        const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
        const t = Math.min(1, Math.max(0, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / (abx * abx + aby * aby + abz * abz)));
        return Math.hypot(p.x - a.x - abx * t, p.y - a.y - aby * t, p.z - a.z - abz * t);
      };
      const lineDist = (p: THREE.Vector3, l: THREE.Vector3[]) => { let d = Infinity; for (let i = 0; i < l.length - 1; i++) d = Math.min(d, segDist(p, l[i], l[i + 1])); return d; };
      const lines: THREE.Vector3[][] = [];
      const between = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) => { const la = a.hi.distanceTo(a.lo), lb = b.hi.distanceTo(b.lo); return a.c.clone().lerp(b.c, la / (la + lb)); };
      const digit = (bones: string[], owner: string, kind: string, dofs: string[], radius: number, spread: number, towards: (d: THREE.Vector3) => THREE.Vector3[]) => {
        const bx = bones.map((n) => box(n, side));
        const pts = bx.slice(0, -1).map((b, i) => between(b, bx[i + 1]));
        const last = bx[bx.length - 1], lastDir = last.c.clone().sub(pts[pts.length - 1]).normalize();
        pts.push(last.c.clone().addScaledVector(lastDir, last.hi.distanceTo(last.lo) * 0.5 + 0.004));       // the fingertip
        const region = new THREE.Box3().setFromPoints(pts).expandByScalar(radius * Math.max(1.5, spread) + 0.006);
        const mine = lines.length; lines.push(pts);
        P[`tip-${owner}`] = pts[pts.length - 1];
        // a point belongs to the digit whose bones it is nearest to: neighbouring fingers share only the web between them
        // (the base joint of the thumb carries the ball of the thumb with it, fading out widely into the palm: a narrow
        // edge there would fold the skin over itself)
        const member = (p: THREE.Vector3, base: boolean) => {
          const d = lineDist(p, pts), inside = 1 - smooth(radius, radius * (base ? spread : 1.45), d);
          if (inside <= 0) return 0;
          let other = Infinity;
          for (let k = 0; k < lines.length; k++) if (k !== mine) other = Math.min(other, lineDist(p, lines[k]));
          return inside * smooth(-0.002, 0.002, other - d);
        };
        const out: Joint[] = [];
        for (let i = pts.length - 2; i >= 0; i--) {                              // the end joint first
          const dir = pts[i + 1].clone().sub(pts[i]).normalize(), centre = pts[i], key = dofs[i];
          out.push({ id: `${owner}-${i}-${bones[1]}`, owner, key: kind, side, centre, axes: { [key]: towards(dir)[i] }, order: [key],
            weight: (p) => { if (!region.containsPoint(p)) return 0; const m = member(p, i === 0); return m > 0 ? m * along(p, centre, dir, i ? -0.005 : -0.009, i ? 0.006 : 0.011) : 0; },
            reach: (b) => b.intersectsBox(region), q: new THREE.Quaternion(), active: false });
        }
        if (kind === 'thumb') {
          // opposition: the whole thumb turns about the line of its metacarpal, at the saddle joint at its base
          const dir = pts[1].clone().sub(pts[0]).normalize(), centre = pts[0];
          out.push({ id: `${owner}-opp`, owner, key: kind, side, centre, axes: { opp: dir.clone().multiplyScalar(-flip) }, order: ['opp'],
            weight: (p) => { if (!region.containsPoint(p)) return 0; const m = member(p, true); return m > 0 ? m * along(p, centre, dir, -0.009, 0.011) : 0; },
            reach: (b) => b.intersectsBox(region), q: new THREE.Quaternion(), active: false });
        }
        return out;
      };
      const palm = (d: THREE.Vector3) => d.clone().cross(Z).normalize();                                     // bends d forwards, towards the palm side
      const across = (d: THREE.Vector3) => d.clone().cross(new THREE.Vector3(-s, 0, 0)).normalize();         // bends d towards the midline, across the palm
      const digits: Joint[] = [];
      for (const [n, name] of [['second', 'index'], ['third', 'middle'], ['fourth', 'ring'], ['fifth', 'little']]) {
        const N = n[0].toUpperCase() + n.slice(1);
        digits.push(...digit([`${N} metacarpal bone`, `Proximal phalanx of ${n} finger of hand`, `Middle phalanx of ${n} finger of hand`, `Distal phalanx of ${n} finger of hand`],
          `${name}-${side}`, 'fingers', ['mcp', 'pip', 'dip'], 0.011, 1.45, (d) => [palm(d), palm(d), palm(d)]));
      }
      digits.push(...digit(['Trapezium bone', 'First metacarpal bone', 'Proximal phalanx of first finger of hand', 'Distal phalanx of first finger of hand'],
        `thumb-${side}`, 'thumb', ['cmc', 'mcp', 'ip'], 0.014, 2.6, (d) => [palm(d), across(d), across(d)]));
      fingerJoints.push(...digits);
      // Shoulder girdle. The collar bone turns at the breastbone and carries the shoulder blade, which turns on the
      // end of the collar bone; the arm hangs from the shoulder blade. Both turn about a front-to-back axis.
      const lm = (name: string, fallback: THREE.Vector3) => { const l = manifest.systems.skeletal?.landmarks.find((x) => x.name === name && Math.sign(x.position[0]) === s); return l ? toGl(l.position) : fallback; };
      const clav = box('Clavicle', side), scap = box('Scapula', side);
      const sternoclavicular = new THREE.Vector3(medial(clav) + s * 0.009, clav.c.y, clav.hi.z - 0.012);
      const acromioclavicular = lm('Acromial facet', new THREE.Vector3(lateral(clav), clav.hi.y - 0.008, clav.lo.z + 0.015));
      const girdleTop = lm('Acromion', acromioclavicular).y, girdleBottom = scap.lo.y;
      const girdleBox = new THREE.Box3(new THREE.Vector3(Math.min(0, s * 0.26), girdleBottom - 0.09, -0.2), new THREE.Vector3(Math.max(0, s * 0.26), girdleTop + 0.1, 0.2)).union(armBox[side]);
      // What goes with the girdle: the arm, and the region of the shoulder blade and collar bone, fading out towards
      // the midline, down the back below the shoulder blade, down the chest below the armpit, and up the neck.
      const girdleRegion = (p: THREE.Vector3) => {
        if (p.x * s <= 0 || p.y > girdleTop + 0.09) return 0;
        // Down the back and round the side as far as the shoulder blade swings (the skin over it has to go with it
        // whole, or the blade and its muscles come through: this is the flare under a raised arm); on the front of
        // the chest only down to the armpit.
        const low = girdleBottom - 0.13 + 0.11 * smooth(0.03, 0.10, p.z);
        const neck = 0.09 * smooth(girdleTop - 0.03, girdleTop + 0.05, p.y);       // above the collar bone the neck is left out
        return smooth(neck, neck + 0.065, p.x * s) * smooth(low, low + 0.10, p.y) * (1 - smooth(girdleTop + 0.03, girdleTop + 0.09, p.y));
      };
      // The folds of the armpit. The chest and back muscles that insert on the upper end of the humerus, and the skin
      // over them, do not turn with the arm: they are drawn after their insertion, the more the nearer they lie to it.
      const insA = shoulder.clone().addScaledVector(hDir, 0.03), insB = shoulder.clone().addScaledVector(hDir, 0.10);
      const foldDist = (p: THREE.Vector3) => segDist(p, insA, insB);
      const foldDepth = (p: THREE.Vector3) => p.z - (shoulder.z + (elbow.z - shoulder.z) * Math.min(1.2, Math.max(-0.4, (shoulder.y - p.y) / (shoulder.y - elbow.y))));
      const foldAlong = (p: THREE.Vector3) => Math.min(0.10, Math.max(0, (p.x - shoulder.x) * hDir.x + (p.y - shoulder.y) * hDir.y + (p.z - shoulder.z) * hDir.z));
      // the skin follows by the same rule as the muscles beneath it, so that neither comes through the other
      // (reaching a little further, so that it stays outside them)
      // (and only from the level of the joint downwards: the top of the shoulder and the neck are no part of the armpit)
      const foldSkin = (p: THREE.Vector3) => { const d = foldDist(p); return d < 0.21 && p.x * s > 0.02 ? (1 - smooth(0.03, 0.21, d)) * along(p, shoulder, hDir, -0.03, 0.02) : 0; };
      this.foldSkin[side] = foldSkin;
      const girdleW = (p: THREE.Vector3) => { const a = shoulderW(p); return a >= 1 ? 1 : Math.max(a, girdleRegion(p)); };
      this.girdleRegion[side] = girdleRegion;
      const abdAxis = mirror(new THREE.Vector3(0, 0, -1));
      // The shoulder blade lies on the back of the rib cage in a plane some 35 degrees forward of the frontal plane
      // and turns upwards along the curve of the ribs, its lower angle travelling outwards and forwards to the side
      // of the chest. One fixed axis has to stand for that curved path: it is set 50 degrees forward, the chord of
      // the path, through a point on the spine of the blade between its root and the acromion.
      const scapAxis = abdAxis.clone().applyAxisAngle(Y, THREE.MathUtils.degToRad(50) * (side === 'r' ? 1 : -1)).normalize();
      const bladeCentre = acromioclavicular.clone().lerp(lm('Spine of scapula', acromioclavicular), 0.5);
      const girdle = (part: NonNullable<Joint['girdle']>, centre: THREE.Vector3, axis: THREE.Vector3): Joint =>
        ({ id: `${part}-${side}`, owner: `shoulder-${side}`, key: 'shoulder', side, centre, axes: { abd: axis }, order: ['abd'], weight: girdleW, girdle: part,
          reach: (b) => b.intersectsBox(girdleBox), q: new THREE.Quaternion(), active: false });
      const follow = girdle('follow', sternoclavicular, abdAxis);
      {
        // the collar bone keeps its outer end on the acromion: it turns at the breastbone by the angle that end is carried through
        const u = acromioclavicular.clone().sub(sternoclavicular), flat = (v: THREE.Vector3) => v.clone().addScaledVector(abdAxis, -v.dot(abdAxis));
        follow.followAngle = (blade) => {
          const v = acromioclavicular.clone().sub(bladeCentre).applyAxisAngle(scapAxis, blade).add(bladeCentre).sub(sternoclavicular), a = flat(u), b = flat(v);
          return Math.atan2(abdAxis.dot(a.clone().cross(b)), a.dot(b));
        };
      }
      this.armW[side] = shoulderW;
      sideJoints[side] = {
        scapula: girdle('scapula', bladeCentre, scapAxis), follow, level: girdle('level', acromioclavicular, abdAxis), clavicle: girdle('clavicle', sternoclavicular, abdAxis),
        ...Object.fromEntries(TOES.map(([key], k) => {
          // Each toe owns the strip of the forefoot in front of its own metatarsal; the strips share out the whole
          // forefoot, so all five toes moved together move it exactly as one.
          const j = J(key, ball, { flex: new THREE.Vector3(-1, 0, 0) }, ['flex'], (p) => {
            const w = toesW(p);
            if (w <= 0) return 0;
            const x = p.x * s, lo = k ? toeEdge(k - 1, p.z) : -10, hi = k < 4 ? toeEdge(k, p.z) : 10;
            return w * smooth(lo - 0.002, lo + 0.002, x) * (1 - smooth(hi - 0.002, hi + 0.002, x));
          }, legReach(ankle.y + 0.02));
          j.key = 'toes';
          return [key, j];
        })),
        ankle: J('ankle', ankle, { flex: new THREE.Vector3(1, -s * Math.tan(THREE.MathUtils.degToRad(ANKLE_AXES_VDB.talocruralDown)), -s * Math.tan(THREE.MathUtils.degToRad(ANKLE_AXES_VDB.talocruralBack))).normalize() }, ['flex'], ankleW, legReach(ankle.y + 0.025)),
        // inversion and eversion: the foot below the talus turns about the subtalar axis
        subtalar: (() => {
          const r = THREE.MathUtils.degToRad, rise = r(ANKLE_AXES_VDB.subtalarRise), med = r(ANKLE_AXES_VDB.subtalarMedial);
          const c = new THREE.Vector3(talus.c.x, talus.lo.y + SUBTALAR_HEIGHT_DRAWN * (talus.hi.y - talus.lo.y), talus.c.z);
          const axis = mirror(new THREE.Vector3(Math.sin(med) * Math.cos(rise), Math.sin(rise), Math.cos(med) * Math.cos(rise)));
          const w = (p: THREE.Vector3) => { if (p.y > c.y + 0.02) return 0; const h = hipW(p); return h > 0 ? h * along(p, c, down, -0.012, 0.012) : 0; };
          return { ...J('ankle', c, { inv: axis }, ['inv'], w, legReach(ankle.y + 0.025)), id: `subtalar-${side}` };
        })(),
        knee: J('knee', knee, { flex: new THREE.Vector3(1, 0, 0) }, ['flex'], kneeW, legReach(knee.y + 0.05)),
        // the tibia's turn about its long axis with flexion, about a vertical line through the medial condyle (the medial pivot)
        tibrot: { ...J('knee', new THREE.Vector3(knee.x - s * MEDIAL_PIVOT_DRAWN * (tibia.hi.x - tibia.lo.x), knee.y, knee.z), { rot: mirror(new THREE.Vector3(0, 1, 0)) }, ['rot'], kneeW, legReach(knee.y + 0.05)), id: `tibrot-${side}`, owner: `knee-${side}`, screw: true },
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
      sideJoints[side].shoulder.fold = { dir: hDir, reach: 0.19, along: foldAlong, depth: foldDepth, dist: foldDist,
        down: (p) => (p.x - shoulder.x) * hDir.x + (p.y - shoulder.y) * hDir.y + (p.z - shoulder.z) * hDir.z };
    }
    const trunkLo = l5.c.y - 0.01, trunkHi = t10.c.y;
    const trunkW = (p: THREE.Vector3) => { const h = smooth(trunkLo, trunkHi, p.y); return h >= 1 ? 1 : Math.max(h, armW.l(p), armW.r(p)); };
    const neck: Joint = { id: 'neck', owner: 'neck', key: 'neck', side: null, centre: neckC, axes: midAxes, order: ['rot', 'side', 'flex'], weight: neckW, reach: (b) => b.max.y > neckLo, q: new THREE.Quaternion(), active: false };
    const trunk: Joint = { id: 'trunk', owner: 'trunk', key: 'trunk', side: null, centre: trunkC, axes: midAxes, order: ['rot', 'side', 'flex'], weight: trunkW,
      reach: (b) => b.max.y > trunkLo || b.intersectsBox(armBox.l) || b.intersectsBox(armBox.r), q: new THREE.Quaternion(), active: false };
    // periphery first, then inwards
    for (const k of [...TOES.map((t) => t[0]), 'subtalar', 'ankle', 'tibrot', 'knee', 'hip']) for (const side of ['r', 'l'] as Side[]) this.joints.push(sideJoints[side][k]);
    this.joints.push(...fingerJoints);
    for (const k of ['wrist', 'forearm', 'elbow', 'shoulder', 'scapula', 'follow', 'level', 'clavicle']) for (const side of ['r', 'l'] as Side[]) this.joints.push(sideJoints[side][k]);
    this.joints.push(neck, trunk);
    for (const j of this.joints) { this.byId.set(j.id, j); const l = this.owned.get(j.owner); if (l) l.push(j); else this.owned.set(j.owner, [j]); }
    for (const side of ['l', 'r'] as Side[]) this.owned.set(`girdle-${side}`, [sideJoints[side].clavicle, sideJoints[side].level]);
    for (const def of JOINTS) for (const id of def.sided ? [`${def.key}-l`, `${def.key}-r`] : [def.key]) for (const d of def.dofs) this.angles.set(`${id}.${d.key}`, d.rest);
    // how long each limiting muscle is in its reference posture (measured on the right side; the model is symmetric)
    for (const l of STRETCH_LIMITS) {
      for (const [j, d, v] of l.at) this.setRaw(`${j}-r`, d, v);
      const len = this.muscleLength({ name: l.muscle, side: 'r' });
      if (len) this.limits.push({ muscle: l.muscle, label: l.label, max: len.now });
      this.reset();
    }
  }

  /** How far the higher arm is raised beyond what the armpit takes cleanly: 0 up to 95 degrees, 1 from 150 (a shrug counts double). */
  get armsRaised() { return smooth(95, 150, Math.max(this.raised('l'), this.raised('r'))); }
  /** degrees one arm is raised (forwards plus sideways, a shrug counting double) */
  private raised(side: Side) {
    const def = JOINTS.find((d) => d.key === 'shoulder')!, rest = (k: string) => def.dofs.find((d) => d.key === k)!.rest;
    return Math.max(0, this.get(`shoulder-${side}`, 'flex') - rest('flex')) + Math.max(0, this.get(`shoulder-${side}`, 'abd') - rest('abd')) + 2 * Math.abs(this.get(`girdle-${side}`, 'elev'));
  }

  /** A mesh's vertices in the rest pose, in the body frame (for checks such as the seam test). */
  restOf(mesh: OrganMesh): Float32Array { return this.prepare(mesh).rest; }
  /** Does the mesh hold posed positions in the body frame (true once any pose has touched it)? */
  isPosed(mesh: OrganMesh) { return !!this.prepared.get(mesh)?.deformed; }

  /** Is any joint away from its rest angle? */
  get posed() { return this.joints.some((j) => j.active); }

  /** Anatomical angle of one degree of freedom, degrees. */
  get(id: string, dof: string): number {
    const group = JOINTS.find((d) => d.key === id.replace(/-[lr]$/, ''))?.group;
    return group ? this.get(id.replace(/^[a-z0-9]+/, group[0]), dof) : this.angles.get(`${id}.${dof}`) ?? 0;
  }

  /** Set an anatomical angle; it is clamped to the joint's range of motion. Returns the value that was applied. */
  set(id: string, dof: string, degrees: number): number {
    const group = JOINTS.find((d) => d.key === id.replace(/-[lr]$/, ''))?.group;
    if (group) { let v = 0; for (const member of group) v = this.set(id.replace(/^[a-z0-9]+/, member), dof, degrees); return v; }
    const def = JOINTS.find((d) => d.key === id.replace(/-[lr]$/, ''))?.dofs.find((d) => d.key === dof);
    if (!def || !this.owned.has(id)) return 0;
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
    for (const j of this.owned.get(id)!) this.updateJoint(j);
  }

  /** How far the shoulder blade turns upwards with the arm (degrees), and the shrug on top. */
  private girdleAngles(side: Side | null) {
    const def = JOINTS.find((d) => d.key === 'shoulder')!, at = (k: string) => this.get(`shoulder-${side}`, k) - def.dofs.find((d) => d.key === k)!.rest;
    return { rhythm: girdleShare(Math.max(0, at('flex')) + Math.max(0, at('abd'))), shrug: this.get(`girdle-${side}`, 'elev') };
  }

  private updateJoint(j: Joint) {
    const def = JOINTS.find((d) => d.key === j.owner.replace(/-[lr]$/, ''))!;
    j.q.identity();
    const q = new THREE.Quaternion();
    let any = false;
    if (j.girdle) {
      // (in a shrug the collar bone rises and the shoulder blade, hanging from its end, keeps upright: it turns back
      // on the collar bone by as much as that rose, so the blade and the arm are lifted, not tipped outwards)
      const g = this.girdleAngles(j.side), rad = THREE.MathUtils.degToRad;
      const angle = j.girdle === 'scapula' ? g.rhythm : j.girdle === 'follow' ? THREE.MathUtils.radToDeg(j.followAngle!(rad(g.rhythm))) : j.girdle === 'clavicle' ? g.shrug : -g.shrug;
      j.q.setFromAxisAngle(j.axes.abd, rad(angle));
      j.active = Math.abs(angle) > 1e-4;
      return;
    }
    if (j.screw) {
      // internal rotation of the tibia that goes with flexion (none in hyperextension); measured: ./bodymotion/patella.ts (LESZKO)
      const flex = this.angles.get(`${j.owner}.flex`) ?? 0, angle = tibialRotation(flex);
      j.q.setFromAxisAngle(j.axes.rot, THREE.MathUtils.degToRad(angle));
      j.active = Math.abs(angle) > 1e-4;
      // the kneecap: turned round its path in the femoral groove by the angle that keeps the patellar ligament's length
      const path = this.patella[j.side!], pq = this.patellaQ[j.side!];
      // (its tilt about its middle and the glide of its middle, as one turn about the point that does both)
      const rad = THREE.MathUtils.degToRad(flex);
      if (path) {
        const pose = patellaPose(path, rad), [, my, mz] = path.middle, c = Math.cos(pose.turn), sn = Math.sin(pose.turn);
        // (I - R) c' = (I - R) m + shift, in the plane square to x
        const a = 1 - c, b = sn, det = a * a + b * b, ry = a * my + b * mz + pose.shift[1], rz = -b * my + a * mz + pose.shift[2];
        if (det > 1e-10) pq.centre.set(path.middle[0], (a * ry - b * rz) / det, (b * ry + a * rz) / det); else pq.centre.set(...path.middle);
        pq.turn = pose.turn;
      } else { pq.centre.copy(this.P[`knee-${j.side}`]); pq.turn = rad * 2 / 3; }
      pq.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), pq.turn);
      return;
    }
    for (const key of j.order) {
      const d = def.dofs.find((x) => x.key === key)!;
      const delta = (this.angles.get(`${j.owner}.${key}`) ?? d.rest) - d.rest;
      if (Math.abs(delta) > 1e-4) any = true;
      j.q.multiply(q.setFromAxisAngle(j.axes[key], THREE.MathUtils.degToRad(delta)));
    }
    // the angles of the shoulder are those of the arm against the trunk: the joint itself supplies what the girdle does not
    if (j.key === 'shoulder' && any) {
      j.q.premultiply(q.setFromAxisAngle(this.byId.get(`scapula-${j.side}`)!.axes.abd, -THREE.MathUtils.degToRad(this.girdleAngles(j.side).rhythm)));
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
    d = { rest, restN, box: bb, w: this.joints.map(() => undefined as unknown as null), fold: [], deformed: false, sig: '' };
    this.prepared.set(mesh, d);
    return d;
  }

  /** How strongly a bone (as one rigid piece) follows a joint. */
  private boneWeight(j: Joint, name: string, side: Side | null, centre: THREE.Vector3) {
    if (j.girdle === 'follow') return name === 'Clavicle' && j.side === side ? 1 : 0;         // only the collar bone itself
    if (j.key === 'shoulder' && j.side === side && (name === 'Scapula' || name === 'Clavicle')) return j.girdle === 'clavicle' || (j.girdle && name === 'Scapula') ? 1 : 0;
    if (j.girdle) return this.armW[j.side!](centre) > 0.5 ? 1 : 0;                  // of the other bones only those of the arm follow the girdle
    if (j.id === `subtalar-${j.side}`) return side !== j.side || name === 'Talus' ? 0 : this.byId.get(`ankle-${j.side}`)!.weight(centre) > 0.5 ? 1 : 0;
    let w = j.weight(centre);
    if (name === 'Patella' && j.key === 'knee' && j.side === side) w = j.screw ? 0 : 1;   // (the kneecap's own path replaces the knee's turn: see patellaOf)
    // pronation: the radius turns about the ulna, which stays with the humerus
    if (j.key === 'forearm' && j.side === side) { if (name === 'Ulna') w = 0; else if (name === 'Radius') w = 1; }
    if (j.key !== 'neck' && j.key !== 'trunk') w = w > 0.5 ? 1 : 0;              // limb bones belong to one segment
    return w;
  }

  /** The knee's turn as it applies to a bone: for its own kneecap, the kneecap's turn round its path in the femoral groove instead. */
  private patellaOf(j: Joint, name: string, side: Side | null): { q: THREE.Quaternion; centre: THREE.Vector3 } {
    return name === 'Patella' && j.key === 'knee' && !j.screw && j.side === side && side ? this.patellaQ[side] : j;
  }

  /**
   * Measure, once, on the bones' own meshes (rest pose): the path of each kneecap in its femoral groove and the elbow's
   * oblique flexion axis (./bodymotion/patella.ts). Until then the kneecap turns by two thirds of the knee's flexion about
   * the knee's centre and the elbow about the line square to the humerus.
   */
  private measure(meshes: OrganMesh[]) {
    if (this.measuredOnce) return;
    const bone = (name: string, side: Side) => meshes.filter((m) => { const o: OrganEntry = m.userData.organ; return o.system === 'skeletal' && o.name === name && o.side === side && (o.role ?? 'organ') === 'organ'; });
    const pts = (name: string, side: Side) => { const l = bone(name, side); if (!l.length) return null; const out: number[] = []; for (const m of l) out.push(...this.prepare(m).rest); return out; };
    const v = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];
    let any = false;
    for (const side of ['l', 'r'] as Side[]) {
      const femur = pts('Femur', side), tibia = pts('Tibia', side), pat = pts('Patella', side), hum = pts('Humerus', side);
      // the patellar ligament's recorded footprints on the kneecap and on the tibial tuberosity
      const foot = (k: 'origin' | 'insertion') => { for (const [key, e] of this.attach) if (key.startsWith('Patellar ligament') && key.endsWith(`|${side}`) && e[k].length) return v(e[k].reduce((a, f) => a.add(f.p), new THREE.Vector3()).multiplyScalar(1 / e[k].length)); return null; };
      const o = foot('origin'), ins = foot('insertion');
      if (femur && tibia && pat) { this.patella[side] = this.measured.patella[side] = measurePatella(femur, tibia, pat, v(this.P[`knee-${side}`]), o && ins ? { origin: o, insertion: ins } : null); any = true; }
      if (hum) {
        const e = measureElbowAxis(hum, side === 'l' ? 1 : -1, v(this.P[`elbow-${side}`]), v(this.P[`shoulder-${side}`]), v(this.P[`wrist-${side}`]));
        this.measured.elbow[side] = { ...e, carrying: carryingAngle(v(this.P[`shoulder-${side}`]), v(this.P[`elbow-${side}`]), v(this.P[`wrist-${side}`])) };
        const j = this.byId.get(`elbow-${side}`)!;
        j.axes.flex = new THREE.Vector3(...e.axis); if (e.measured) j.centre = new THREE.Vector3(...e.centre);
        any = true;
      }
    }
    if (!any) return;
    this.measuredOnce = true;
    // the rectus femoris' stretch limit depends on the kneecap's path: measured again, at the reference posture
    const keep = new Map(this.angles), heel = this.heel, root = this.rootOffset.clone();
    this.limits = [];
    for (const l of STRETCH_LIMITS) {
      for (const [j, d, val] of l.at) this.setRaw(`${j}-r`, d, val);
      const len = this.muscleLength({ name: l.muscle, side: 'r' });
      if (len) this.limits.push({ muscle: l.muscle, label: l.label, max: len.now });
      this.reset();
    }
    for (const [k, val] of keep) this.angles.set(k, val);
    for (const j of this.joints) this.updateJoint(j);
    this.heel = heel; this.rootOffset.copy(root);
  }

  /** Where a point fixed to a bone is in the current pose (body frame, without the root offset). */
  private carried(p: THREE.Vector3, name: string, side: Side | null, boneCentre: THREE.Vector3) {
    const out = p.clone(), q = new THREE.Quaternion(), ident = new THREE.Quaternion();
    for (const j of this.joints) {
      if (!j.active) continue;
      const w = this.boneWeight(j, name, side, boneCentre);
      if (w <= 1e-4) continue;
      const k = this.patellaOf(j, name, side);
      if (w >= 0.9999) q.copy(k.q); else q.copy(ident).slerp(k.q, w);
      out.sub(k.centre).applyQuaternion(q).add(k.centre);
    }
    return out;
  }

  /** Distance from a muscle's origin to its insertion (centroids of its footprints), at rest and in the current pose, metres. */
  muscleLength(organ: Pick<OrganEntry, 'name' | 'side'> & { parents?: string[] }): { rest: number; now: number; from: THREE.Vector3; to: THREE.Vector3 } | null {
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
      // (the quadriceps' excursion is the kneecap's travel along its path: its turn round the groove times its distance from the groove's centre)
      const path = this.patella[side as Side];
      wrap = path ? patellaTravel(path, Math.max(0, THREE.MathUtils.degToRad(this.get(`knee-${side}`, 'flex'))))
        : knee.radius * THREE.MathUtils.degToRad(Math.max(0, this.get(`knee-${side}`, 'flex')));
    }
    if (!origin.length || !insertion.length) return null;
    const mean = (l: typeof origin, posed: boolean) => { const c = new THREE.Vector3(); for (const f of l) c.add(posed ? this.carried(f.p, f.name, f.side, f.bone) : f.p); return c.multiplyScalar(1 / l.length); };
    const from = mean(origin, false), to = mean(insertion, false), rest = from.distanceTo(to);
    if (rest < 0.004) return null;
    return { rest, now: mean(origin, true).distanceTo(mean(insertion, true)) + wrap, from, to };
  }

  /** A joint's weights for a mesh: null if it does not touch it, one number for a rigid organ, else one per vertex. */
  private weights(mesh: OrganMesh, d: Prepared, ji: number) {
    if (d.w[ji] !== undefined) return d.w[ji];
    const j = this.joints[ji], organ: OrganEntry = mesh.userData.organ, p = new THREE.Vector3();
    if (!j.reach(d.box)) return (d.w[ji] = null);
    const rigid = organ.system === 'skeletal' && (organ.role ?? 'organ') === 'organ';
    if (rigid) {
      const w = this.boneWeight(j, organ.name, organ.side, mesh.userData.centre);   // a bone moves as one piece
      return (d.w[ji] = w > 1e-4 ? w : null);
    }
    if (j.girdle === 'follow') return (d.w[ji] = null);
    // Organs other than the skin and the fascial sheets belong to a region of their own (by where their centre
    // lies): a thigh muscle does not follow the hand that hangs next to it, a trunk organ follows no joint beyond
    // the shoulder. The skin is one continuous surface and is weighed by position alone, so it cannot tear.
    const continuous = organ.system === 'integumentary' || organ.system === 'fascia';
    const armJoint = j.key === 'shoulder' || j.key === 'elbow' || j.key === 'forearm' || j.key === 'wrist' || j.key === 'fingers' || j.key === 'thumb';
    const legJoint = j.key === 'hip' || j.key === 'knee' || j.key === 'ankle' || j.key === 'toes';
    const toHumerus = organ.system === 'muscular' && TO_HUMERUS.test(organ.name) && organ.side === j.side;
    let trunkMuscle = false;
    // Is it part of the arm? The skin comes in named regions; everything else is judged by where its centre lies.
    const ofArm = organ.system === 'integumentary' ? Rig.ofArmSkin(mesh) : this.zoneOf(mesh) === 'arm';
    // trunk skin that shares a seam with the skin of the arm (round the armpit and over the shoulder)
    const seam = organ.system === 'integumentary' && !ofArm && j.key === 'shoulder' && j.reach(d.box) ? this.seamOf(mesh, d) : null;
    if (continuous && !ofArm && armJoint && j.key !== 'shoulder') return (d.w[ji] = null);       // the skin of the hip is not the hand's
    if (!continuous) {
      const zone = this.zoneOf(mesh);
      if (armJoint && (zone === 'leg' || (zone === 'trunk' && j.key !== 'shoulder'))) return (d.w[ji] = null);
      if (legJoint && zone === 'arm') return (d.w[ji] = null);
      // A muscle of the trunk follows the shoulder only if it is attached to the humerus or the shoulder blade
      // (the serratus under the armpit stays on the ribs, however close the arm hangs).
      trunkMuscle = zone === 'trunk' && organ.system === 'muscular' && !toHumerus && !ON_SCAPULA.test(organ.name);
      // (the serratus, between the blade and the ribs, is lifted with the girdle in a shrug but is not swung out with the blade)
      const tied = TO_GIRDLE.test(organ.name) || (/serratus anterior/i.test(organ.name) && (j.girdle === 'clavicle' || j.girdle === 'level'));
      if (trunkMuscle && j.key === 'shoulder' && (!j.girdle || !tied || organ.side !== j.side)) return (d.w[ji] = null);
    }
    // The shoulder girdle slides over the chest wall: the skin and the muscles that tie it to the trunk go with it
    // by position, the muscles on the shoulder blade go with it whole, and what lies beneath (ribs, intercostal
    // muscles, lungs) stays, apart from what runs on into the arm.
    let weigh: (p: THREE.Vector3, i?: number) => number = j.weight;
    const n = d.rest.length / 3;
    // for the skin: which way each vertex faces (the inner wall of the skin shell faces inwards: turned round here)
    let facing: ((i: number) => number) | null = null;
    if (organ.system === 'integumentary' && d.restN) {
      const cls = mesh.geometry.getAttribute('organ'), inner = TISSUE_CLASSES.indexOf('skin_in') + 1, N = d.restN;
      facing = (i) => (cls && Math.round(cls.getX(i) * 255) === inner ? -N[i * 3] : N[i * 3]);
    }
    if (j.fold) {
      // The shoulder joint. A vertex goes `t` of the way with its anchor on the humerus and turns about that anchor
      // by its ordinary weight: for the arm itself (both 1) that is the plain rotation, for the folds of the armpit
      // (weight 0, t between) a pull towards the raised arm.
      const f = j.fold, t = new Float32Array(n), at = new Float32Array(n), depth = new Float32Array(n), w = new Float32Array(n);
      let any = false;
      if (toHumerus) {
        // by distance from the insertion; the far end of the muscle (its origin) stays where it is
        let far = 0;
        for (let i = 0; i < n; i++) { p.set(d.rest[i * 3], d.rest[i * 3 + 1], d.rest[i * 3 + 2]); t[i] = f.dist(p); if (t[i] > far) far = t[i]; }
        far = Math.min(f.reach, Math.max(0.06, far));
        for (let i = 0; i < n; i++) {
          p.set(d.rest[i * 3], d.rest[i * 3 + 1], d.rest[i * 3 + 2]);
          t[i] = 1 - smooth(0.03, far, t[i]); at[i] = f.along(p); depth[i] = f.depth(p);       // drawn after the insertion, never turned: exactly as the skin over them
          if (t[i] > 1e-4) any = true;
        }
      } else {
        const skin = continuous ? this.foldSkin[j.side!] : null;
        for (let i = 0; i < n; i++) {
          p.set(d.rest[i * 3], d.rest[i * 3 + 1], d.rest[i * 3 + 2]);
          this.facing = facing ? facing(i) : null;
          // what is no part of the arm turns with it only round the top of the armpit, where the two meet
          // (the skin of the trunk does not turn with the arm at all, except along the seam it shares with the arm's)
          let x = j.weight(p);
          if (x > 0 && !ofArm) x *= seam ? seam[i] : 1 - smooth(0.08, 0.13, f.down(p));
          const y = skin ? Math.max(x, skin(p)) : x;
          if (y > 1e-4) { w[i] = x; t[i] = y; at[i] = f.along(p); depth[i] = f.depth(p); any = true; }
        }
      }
      this.facing = null;
      d.fold[ji] = any ? { t, at, depth } : undefined;
      return (d.w[ji] = any ? w : null);
    }
    // The girdle turns what lies on it; the folds of the armpit are drawn after the humerus as at the shoulder joint
    // (see apply), so their own share of the turning is only that of the region they lie in.
    let folds = false;
    if (j.girdle) {
      const gh = this.joints.indexOf(this.byId.get(`shoulder-${j.side}`)!);
      this.weights(mesh, d, gh);
      folds = !!d.fold[gh];
      const arm0 = this.armW[j.side!], region = this.girdleRegion[j.side!], down = this.joints[gh].fold!.down;
      const arm = ofArm ? arm0 : (q: THREE.Vector3) => { const a = arm0(q); return a > 0 ? a * (1 - smooth(0.08, 0.13, down(q))) : 0; };
      if (seam) weigh = (q, i) => { const a = seam[i!] > 0 ? arm0(q) * seam[i!] : 0; return a >= 1 ? 1 : Math.max(a, region(q)); };
      else if (continuous) weigh = (q) => { const a = arm(q); return a >= 1 ? 1 : Math.max(a, region(q)); };
      else if (toHumerus && !ON_SCAPULA.test(organ.name)) weigh = region;
    }
    if (j.girdle && !continuous && !(toHumerus && !ON_SCAPULA.test(organ.name))) {
      if (((organ.system === 'muscular' ? ON_SCAPULA : organ.system === 'joints' ? SCAPULAR_LIGAMENTS : NOTHING).test(organ.name) || toHumerus) && organ.side === j.side) return (d.w[ji] = 1);
      const arm = this.armW[j.side!], region = this.girdleRegion[j.side!];
      weigh = trunkMuscle ? region : organ.system === 'muscular' && TO_GIRDLE.test(organ.name) ? (q) => Math.max(arm(q), region(q)) : arm;
    }
    // Everything soft is weighed by position alone, with the same function: the pose is then one continuous warp
    // of space, and no tissue is pushed through its neighbour.
    const w = new Float32Array(n);
    let any = false;
    this.armless = !ofArm && (legJoint || j.key === 'trunk' || j.key === 'neck');
    // what belongs to a leg (its skin, by region; anything else, by where its centre lies) goes with it right up to the midline
    const skinOfLeg = !legJoint ? null : organ.system === 'integumentary' ? (Rig.ofLegSkin(mesh) ? (organ.side === j.side ? 1 : 0) : this.seamOf(mesh, d, true))
      : organ.side === j.side && this.zoneOf(mesh) === 'leg' ? 1 : null;
    for (let i = 0; i < n; i++) {
      p.set(d.rest[i * 3], d.rest[i * 3 + 1], d.rest[i * 3 + 2]);
      this.facing = facing ? facing(i) : null;
      // (trunk skin on the seam with a thigh's goes with that thigh: the one on its own side of the midline)
      this.legShare = skinOfLeg === null ? null : typeof skinOfLeg === 'number' ? skinOfLeg : skinOfLeg[i] * smooth(-0.004, 0.004, p.x * (j.side === 'l' ? 1 : -1));
      const x = weigh(p, i);
      if (x > 1e-4) { w[i] = x; any = true; }
    }
    this.facing = null; this.armless = false; this.legShare = null;
    return (d.w[ji] = any || folds ? w : null);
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
    if (meshes.length !== this.all.length) { this.all = meshes; this.armSkin = null; this.legSkin = null; }
    this.measure(meshes);
    const active = this.joints.map((j, i) => (j.active ? i : -1)).filter((i) => i >= 0);
    const p = new THREE.Vector3(), nv = new THREE.Vector3(), q = new THREE.Quaternion(), ident = new THREE.Quaternion();
    const anchor = [new THREE.Vector3(), new THREE.Vector3()], anchored = [false, false], nv2 = new THREE.Vector3();
    // the spindle-shaped muscles whose girth has changed in this pose (see below)
    const swells: { from: THREE.Vector3; axis: THREE.Vector3; len: number; radius: number; k: number; box: THREE.Box3 }[] = [];
    if (active.length) for (const m of this.all) {
      const o: OrganEntry = m.userData.organ;
      if (o.system !== 'muscular' || (o.role ?? 'organ') !== 'organ' || !o.side) continue;
      const md = this.prepare(m), b = this.bellyOf(m, md), k = b ? this.swellOf(m) : 0;
      // (the box bounds everything the muscle can move: every patch of skin that holds such a point then takes it into
      // account, and two patches never disagree about a point they share)
      if (b && k) swells.push({ ...b, k, box: new THREE.Box3().setFromPoints([b.from, b.from.clone().addScaledVector(b.axis, b.len)]).expandByScalar(b.radius + 0.03) });
    }
    for (const mesh of meshes) {
      let d = this.prepared.get(mesh);
      if (!d && !active.length) continue;
      d = this.prepare(mesh);
      const used: { j: Joint; w: Float32Array | number; fold?: Fold; pull: THREE.Vector3 }[] = [];
      for (const ji of active) {
        const w = this.weights(mesh, d, ji);
        if (w === null) continue;
        const j = this.joints[ji], gh = j.fold ? j : j.girdle ? this.byId.get(`shoulder-${j.side}`)! : null;
        const fold = gh ? d.fold[this.joints.indexOf(gh)] : undefined;
        // how far a point one metre down the humerus is carried by the shoulder joint
        const org: OrganEntry = mesh.userData.organ, pj = org.system === 'skeletal' ? this.patellaOf(j, org.name, org.side) : j;
        used.push({ j: pj === j ? j : { ...j, centre: pj.centre, q: pj.q }, w, fold, pull: fold && j.fold ? j.fold.dir.clone().applyQuaternion(j.q).sub(j.fold.dir) : new THREE.Vector3() });
      }
      // A muscle that is shorter than at rest is thicker: its volume stays the same, so its girth grows with the
      // square root of the shortening (and shrinks when it is stretched), most at the middle of the belly.
      let swell = 0;
      const belly = active.length ? this.bellyOf(mesh, d) : null;
      if (belly) swell = this.swellOf(mesh);
      // the skin over such a muscle is carried out (or let in) with its surface: every patch of skin near it, moved
      // by a joint or not, or neighbouring patches would part along their border
      const over = mesh.userData.organ.system === 'integumentary' ? swells.filter((w) => w.box.intersectsBox(d!.box)) : [];
      if (!used.length && !over.length && !swell && !d.deformed) continue;
      const sig = used.map((u) => `${u.j.id}:${u.j.q.x.toFixed(5)},${u.j.q.y.toFixed(5)},${u.j.q.z.toFixed(5)},${u.j.q.w.toFixed(5)}`).join('|') + (swell ? `|swell${swell.toFixed(3)}` : '') + over.map((w) => `|over${w.k.toFixed(3)}@${w.from.x.toFixed(3)},${w.from.y.toFixed(3)}`).join('');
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
        for (const w of over) {
          const t = ((p.x - w.from.x) * w.axis.x + (p.y - w.from.y) * w.axis.y + (p.z - w.from.z) * w.axis.z) / w.len;
          if (t <= 0 || t >= 1) continue;
          const rx = p.x - w.from.x - w.axis.x * t * w.len, ry = p.y - w.from.y - w.axis.y * t * w.len, rz = p.z - w.from.z - w.axis.z * t * w.len, dist = Math.hypot(rx, ry, rz);
          if (dist >= w.radius + 0.03 || dist < 1e-5) continue;
          const gain = w.k * 4 * t * (1 - t) * Math.min(dist, w.radius) * (1 - smooth(w.radius + 0.012, w.radius + 0.03, dist)) / dist;
          p.x += rx * gain; p.y += ry * gain; p.z += rz * gain;
        }
        if (swell && belly) {
          const t = Math.min(1, Math.max(0, ((p.x - belly.from.x) * belly.axis.x + (p.y - belly.from.y) * belly.axis.y + (p.z - belly.from.z) * belly.axis.z) / belly.len));
          const k = swell * 4 * t * (1 - t), ax = belly.from.x + belly.axis.x * t * belly.len, ay = belly.from.y + belly.axis.y * t * belly.len, az = belly.from.z + belly.axis.z * t * belly.len;
          p.x += (p.x - ax) * k; p.y += (p.y - ay) * k; p.z += (p.z - az) * k;
        }
        if (nor && d.restN) nv.set(d.restN[i * 3], d.restN[i * 3 + 1], d.restN[i * 3 + 2]);
        anchored[0] = anchored[1] = false;
        for (const u of used) {
          const w = typeof u.w === 'number' ? u.w : u.w[i];
          if (u.fold && u.j.girdle) {
            // The girdle: turn by the ordinary weight, and draw the folds of the armpit the rest of the way after
            // their anchor on the humerus, which the girdle carries along.
            const t = u.fold.t[i], k = u.j.side === 'l' ? 0 : 1, an = anchor[k], c = u.j.centre;
            if (t > 1e-4) {
              if (!anchored[k]) { const gh = this.byId.get(`shoulder-${u.j.side}`)!, at = u.fold.at[i]; an.copy(gh.centre).addScaledVector(gh.fold!.dir, at); anchored[k] = true; }
              nv2.copy(an).sub(c).applyQuaternion(u.j.q).add(c).sub(an);          // how far the anchor is carried
              an.add(nv2);
            }
            if (w > 1e-4) {
              if (w >= 0.9999) q.copy(u.j.q); else q.copy(ident).slerp(u.j.q, w);
              p.sub(c).applyQuaternion(q).add(c);
              if (nor) nv.applyQuaternion(q);
            }
            if (t > w) p.addScaledVector(nv2, t - w);
            continue;
          }
          if (u.fold) {
            const t = u.fold.t[i];
            if (t <= 1e-4) continue;
            const at = u.fold.at[i], dir = u.j.fold!.dir, c = u.j.centre, ax = c.x + dir.x * at, ay = c.y + dir.y * at, az = c.z + dir.z * at;
            if (w >= 0.9999) q.copy(u.j.q); else q.copy(ident).slerp(u.j.q, w);
            p.x -= ax; p.y -= ay; p.z -= az;
            if (w > 1e-4) { p.applyQuaternion(q); if (nor) nv.applyQuaternion(q); }
            // the pull is not allowed to press the folds into the chest: of the part that is not rotation, the
            // component towards the body's inside is dropped (in front of the arm that is backwards, behind it forwards)
            const dep = u.fold.depth[i], pz = u.pull.z * at, extra = Math.max(0, t - w);
            const keep = pz * dep < 0 ? 1 - smooth(0.01, 0.03, Math.abs(dep)) : 1;
            p.x += ax + u.pull.x * at * t; p.y += ay + u.pull.y * at * t; p.z += az + pz * (w + extra * keep);
            { const k = u.j.side === 'l' ? 0 : 1; anchor[k].set(ax + u.pull.x * at, ay + u.pull.y * at, az + pz); anchored[k] = true; }
            continue;
          }
          if (w <= 1e-4) continue;
          if (w >= 0.9999) q.copy(u.j.q); else q.copy(ident).slerp(u.j.q, w);
          p.sub(u.j.centre).applyQuaternion(q).add(u.j.centre);
          if (nor) nv.applyQuaternion(q);
        }
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        if (nor) { nor[i * 3] = nv.x; nor[i * 3 + 1] = nv.y; nor[i * 3 + 2] = nv.z; }
      }
      // refined skin: a vertex added on the rim of a patch stays on the line between the ends of its edge (see the loader)
      const hang = g.userData.hang as Uint32Array | undefined;
      if (hang) for (let k = 0; k < hang.length; k += 3) { const v = hang[k] * 3, a = hang[k + 1] * 3, b = hang[k + 2] * 3; pos[v] = (pos[a] + pos[b]) / 2; pos[v + 1] = (pos[a + 1] + pos[b + 1]) / 2; pos[v + 2] = (pos[a + 2] + pos[b + 2]) / 2; }
      g.attributes.position.needsUpdate = true;
      if (nor) g.attributes.normal.needsUpdate = true;
      g.userData.bvhStale = true;
    }
    this.onChange();
  }

  /** How much thicker (+) or thinner (-) a muscle is than at rest, as a fraction of its girth: volume is kept, so girth goes with the square root of the shortening. */
  private swellOf(mesh: OrganMesh) {
    const l = this.muscleLength(mesh.userData.organ);
    if (!l) return 0;
    const k = Math.min(1.3, Math.max(0.88, Math.sqrt(l.rest / l.now))) - 1;
    return Math.abs(k) < 0.01 ? 0 : k;
  }

  /** The long axis of a spindle-shaped muscle (flat sheets and fans, which do not thicken evenly round one axis, are left out). */
  private bellyOf(mesh: OrganMesh, d: Prepared) {
    if (d.belly !== undefined) return d.belly;
    const o: OrganEntry = mesh.userData.organ;
    d.belly = null;
    if (o.system !== 'muscular' || (o.role ?? 'organ') !== 'organ' || !o.side) return null;
    const l = this.muscleLength(o);
    if (!l || l.rest < 0.05) return null;
    const axis = l.to.clone().sub(l.from).normalize();
    let widest = 0, inside = 0;
    const n = d.rest.length / 3;
    for (let i = 0; i < n; i++) {
      const x = d.rest[i * 3] - l.from.x, y = d.rest[i * 3 + 1] - l.from.y, z = d.rest[i * 3 + 2] - l.from.z, t = x * axis.x + y * axis.y + z * axis.z;
      widest = Math.max(widest, Math.hypot(x - axis.x * t, y - axis.y * t, z - axis.z * t));
      if (t > -0.15 * l.rest && t < 1.15 * l.rest) inside++;
    }
    if (widest > 0.3 * l.rest || inside < 0.9 * n) return null;
    return (d.belly = { from: l.from, axis, len: l.rest, radius: widest });
  }

  static refit(meshes: OrganMesh[]) {
    for (const m of meshes) {
      const g = m.geometry as THREE.BufferGeometry & { boundsTree?: { refit: () => void }; computeBoundsTree?: (o?: object) => void };
      if (!g.userData.bvhStale) continue;
      if (g.userData.bvhRebuilt && g.boundsTree) g.boundsTree.refit();
      else { g.computeBoundsTree?.({ targetLeafSize: 8 }); g.userData.bvhRebuilt = true; }   // the first time the vertex data changed type
      g.userData.bvhStale = false;
    }
  }

  /**
   * Where a rest-pose point goes in the current pose, carried rigidly as part of the limb segment that `ref` (a rest-pose
   * point) lies in: each joint whose weight at `ref` is over one half turns it (body frame, without the root offset).
   * The joints' own clamps apply; this only reads the pose. Used to drag the body into a pose (dragpose.ts).
   */
  carryWith(p: THREE.Vector3, ref: THREE.Vector3) { return this.carried(p, '', null, ref); }

  /** The kneecap's pose at a knee flexion (degrees), as measured on this body: for the checks and the console. */
  kneecapAt(side: Side, flexDeg: number) { const p = this.patella[side]; if (!p) return null; const q = patellaPose(p, THREE.MathUtils.degToRad(flexDeg)); return { tilt: THREE.MathUtils.radToDeg(q.turn), shift: q.shift, travel: patellaTravel(p, THREE.MathUtils.degToRad(flexDeg)), stretch: q.stretch }; }

  /** Joint centres and reference points, for drawing or measuring. */
  point(name: string) { return this.P[name]; }
}
