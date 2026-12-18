import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { JOINTS, Rig, type Side, type Dof } from './motion';
import type { OrganMesh } from './loader';
import { MUSCLES, moveOf } from './bodymotion/muscledata';

/**
 * Pose by dragging: grab a limb on the body and pull it into a pose.
 *
 * Nothing new is simulated here. The joints, their degrees of freedom and their ranges of motion are the movement
 * rig's (motion.ts, AAOS / Kapandji values), and every angle goes in through Rig.set, which clamps it to the range and
 * to the two-joint muscles' stretch limits. What this file adds is the inverse problem: which angles put the grabbed
 * point under the finger. It is solved by damped least squares over the chain's angles (a Jacobian measured by
 * nudging each angle one degree), a few iterations per frame, each step clamped by the rig. When an angle ends at its
 * limit while the solve still asks for more, the joint, the movement and the limit are named on screen.
 *
 * What is grabbed is told by the rig's own weights at the rest-pose position of the point that was hit (the same
 * weights that carry skin, muscle and vessels with the joint), so a tap on the skin of the forearm, the radius or the
 * brachioradialis all grab the forearm.
 */

type Rest = THREE.Vector3;
type RigJoint = Rig['joints'][number];
/** one angle of the chain being solved: a joint (by the rig's id, 'elbow-r') and one of its degrees of freedom */
interface Link { id: string; dof: string; /** how readily the solve uses it (a drawn preference: 1 normal) */ wt: number }
type SegKey = 'upperarm' | 'forearm' | 'hand' | 'finger' | 'thigh' | 'shank' | 'foot' | 'toes' | 'head';
interface Grab {
  seg: SegKey; side: Side | null; label: string;
  /** a rest-pose point inside the grabbed segment: what carries the handle */
  ref: Rest;
  /** the grabbed point, rest pose */
  p0: Rest;
  chain: Link[];
  /** the joint at the root of the chain (rest centre, a point of the segment above it that carries it) and how far the grabbed point can be from it */
  root?: { c: Rest; ref: Rest; reach: number; sphere: boolean };
  /** the hinge to draw an arc for, if the chain has one whose arc is exact (see drawArc) */
  hinge?: { id: string; dof: string; centre: Rest; axis: Rest; parentRef: Rest; child: Rest; childRef: Rest };
}

/** Solve: iterations per frame, damping, the largest step per iteration. Chosen (drawn) by trying: smooth on a phone. */
const ITERATIONS_DRAWN = 10;
/** damping of the least-squares step, metres per degree: keeps the step small near a straight elbow or knee */
const DAMPING_DRAWN = 0.004;
const MAX_STEP_DEG_DRAWN = 20;
/** the solve stops when the handle is this close to the finger's target, metres */
const CLOSE_ENOUGH_M = 0.002;
/** a target is brought within this share of the limb's full reach (chosen: a straight elbow or knee is the end of its range) */
const REACH_SHARE = 0.995;
/** a step that brings the handle nearer by less than this is not taken (metres; chosen: well under what a finger can aim) */
const MIN_GAIN_M = 0.0005;
/** how readily a foot or lower leg dragged moves the hip sideways rather than forwards (1 would be as readily; chosen: a
 *  foot lifted in front of the body otherwise swings across the other leg as much as it lifts) */
const LEG_SIDEWAYS_DRAWN = 0.4;
/** the share of the drag's length by which the target is moved towards the body's front, along the line of sight (chosen) */
const FORWARD_SHARE_DRAWN = 0.35;
/** how far (px) a finger or the mouse must travel before a press on a limb becomes a drag (below it, a tap) */
const DRAG_START_PX = 5;
/** an angle within this of its end of range counts as at the end (degrees) */
const AT_END_DEG = 0.6;

/** The muscles that make a movement, keyed by the rig's joint and degree of freedom: the MOVES of muscledata.ts for an increase and for a decrease of the angle. */
const MOVE_KEYS: Record<string, [string, string]> = {
  'shoulder.flex': ['sh.flex', 'sh.ext'], 'shoulder.abd': ['sh.abd', 'sh.add'], 'shoulder.rot': ['sh.ir', 'sh.er'],
  'elbow.flex': ['el.flex', 'el.ext'], 'forearm.pron': ['fa.pro', 'fa.sup'], 'wrist.flex': ['wr.flex', 'wr.ext'], 'wrist.dev': ['wr.rad', 'wr.uln'],
  'hip.flex': ['hip.flex', 'hip.ext'], 'hip.abd': ['hip.abd', 'hip.add'], 'hip.rot': ['hip.ir', 'hip.er'], 'knee.flex': ['kn.flex', 'kn.ext'],
  'ankle.flex': ['an.pf', 'an.df'], 'neck.flex': ['nk.flex', 'nk.ext'], 'neck.side': ['nk.lat', 'nk.lat'], 'neck.rot': ['nk.rotSame', 'nk.rotSame'],
};

const FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'];
const SIDE_WORD: Record<Side, string> = { l: 'Left', r: 'Right' };

export interface DragPoseDeps {
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  body: THREE.Object3D;
  rig: () => Rig | null;
  /** the body's meshes that can be grabbed now, in drawing order */
  pickable: () => OrganMesh[];
  /** after the pose changed: deform the body, redraw */
  changed: () => void;
  /** while true a drag does not start (a quiz is on, the body is not the one the rig moves, ...) */
  blocked: () => string | null;
  /** turned on or off (to show the chip, close the card, let go of a motion of the body) */
  onMode: (on: boolean) => void;
  /** a drag ended: the sliders of the Move page follow */
  onEnd: () => void;
}

export class DragPose {
  on = false;
  /** 'limb': a hand or a foot moves its whole limb (shoulder and elbow, hip and knee); 'joint': only the joint above the part grabbed */
  mode: 'limb' | 'joint' = 'limb';
  private grab: Grab | null = null;
  /** what the readout was about before this press (a tap that does not become a drag leaves it as it was) */
  private prev: Grab | null = null;
  private pointerId = -1;
  private downEvent: PointerEvent | null = null;
  private down = new THREE.Vector2();
  private dragging = false;
  /** the handle where the drag began (body frame), and where the pointer ray met the drag plane then */
  private start = { handle: new THREE.Vector3(), hit: new THREE.Vector3(), normal: new THREE.Vector3() };
  private target = new THREE.Vector3();
  private before = new Map<string, number>();
  private pending = 0;
  private ray = new THREE.Raycaster();
  /** what the last solve reports: each angle of the chain and whether it was stopped at an end */
  private report: { link: Link; value: number; start: number; end: '' | 'min' | 'max' | 'muscle'; muscle?: string }[] = [];
  private readonly box: HTMLElement;
  private readonly svg: SVGSVGElement;

  constructor(private deps: DragPoseDeps) {
    this.box = document.getElementById('posebox')!;
    this.svg = document.getElementById('posearc') as unknown as SVGSVGElement;
    (this.ray as unknown as { firstHitOnly: boolean }).firstHitOnly = true;
    // Capture phase on the window: runs before the canvas's own listeners (the orbit controls, the tap handler), so a
    // press on a limb can be kept from turning the view. Nothing is stopped: the tap handler still sees the press.
    addEventListener('pointerdown', (e) => this.onDown(e), { capture: true });
    addEventListener('pointermove', (e) => this.onMove(e), { capture: true });
    addEventListener('pointerup', (e) => this.onUp(e), { capture: true });
    addEventListener('pointercancel', (e) => this.onUp(e, true), { capture: true });
    deps.controls.addEventListener('change', () => { if (this.on && this.grab) this.drawArc(); });
  }

  setOn(on: boolean) {
    if (on === this.on) return;
    if (!on) this.cancel(false);
    this.on = on;
    document.body.classList.toggle('posing', on);
    if (!on) this.hide();
    this.deps.onMode(on);
  }

  /** back to the rest pose */
  reset() {
    const rig = this.deps.rig();
    this.cancel(false);
    if (rig) rig.reset();
    this.hide();
    this.deps.changed(); this.deps.onEnd();
  }

  hide() { this.box.hidden = true; this.svg.innerHTML = ''; this.report = []; this.grab = null; }

  // ------------------------------------------------------------ pointer
  private onDown(e: PointerEvent) {
    if (!this.on || e.target !== this.deps.canvas) return;
    if (this.pointerId >= 0) {
      // a second finger: this is a pinch or a two-finger turn, not a pose. Put the limb back where the drag found it and
      // hand both fingers to the orbit controls (the first one as if it had just come down).
      const first = this.downEvent;
      if (!this.dragging) this.grab = this.prev;          // (the readout stays on what it was about)
      this.cancel(true);
      this.deps.controls.enabled = true;
      if (first) (this.deps.controls as unknown as { _onPointerDown: (ev: PointerEvent) => void })._onPointerDown(first);
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.deps.blocked()) return;
    const g = this.pick(e.clientX, e.clientY);
    if (!g) return;                                       // the trunk or empty space: the view turns as usual
    this.deps.controls.enabled = false;                   // (read by the orbit controls when this same event reaches them)
    this.pointerId = e.pointerId; this.downEvent = e; this.down.set(e.clientX, e.clientY); this.dragging = false;
    this.prev = this.grab; this.grab = g;
    try { this.deps.canvas.setPointerCapture(e.pointerId); } catch { /* (a synthetic event) */ }
  }

  private onMove(e: PointerEvent) {
    if (e.pointerId !== this.pointerId || !this.grab) return;
    if (!this.dragging) {
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < DRAG_START_PX) return;
      this.begin();
    }
    const hit = this.planeHit(e.clientX, e.clientY);
    if (!hit) return;
    // The plane leaves the depth free: a limb lifted in a view from the front could go forwards or backwards. People
    // mostly move their limbs in front of them, so the target is set a little towards the body's front, by a share of
    // the drag that is largest when the view is from the front or the back and none from the side.
    const d = hit.sub(this.start.hit), facing = -this.start.normal.z;     // (the body faces +z; the normal points from the camera)
    this.target.copy(this.start.handle).add(d).addScaledVector(this.start.normal, -FORWARD_SHARE_DRAWN * d.length() * facing);
    if (!this.pending) this.pending = requestAnimationFrame(() => { this.pending = 0; this.solve(); });
  }

  private onUp(e: PointerEvent, cancelled = false) {
    if (e.pointerId !== this.pointerId) return;
    if (this.pending) { cancelAnimationFrame(this.pending); this.pending = 0; if (this.dragging && !cancelled) this.solve(); }
    const was = this.dragging;
    this.pointerId = -1; this.downEvent = null; this.dragging = false;
    this.deps.controls.enabled = true;
    if (was) { this.render(true); this.deps.onEnd(); }
    else this.grab = this.prev;
  }

  /** let go of a drag in progress; `restore` puts the angles back as they were when it began */
  private cancel(restore: boolean) {
    if (this.pending) { cancelAnimationFrame(this.pending); this.pending = 0; }
    const rig = this.deps.rig();
    if (restore && this.dragging && rig) { for (const [k, v] of this.before) { const [id, dof] = k.split('|'); rig.set(id, dof, v); } this.deps.changed(); this.hide(); }
    if (this.pointerId >= 0) this.deps.controls.enabled = true;
    this.pointerId = -1; this.downEvent = null; this.dragging = false;
  }

  private begin() {
    const rig = this.deps.rig()!, g = this.grab!;
    this.dragging = true;
    this.before.clear();
    for (const l of g.chain) this.before.set(`${l.id}|${l.dof}`, rig.get(l.id, l.dof));
    // the drag plane: through the grabbed point, facing the camera
    this.start.handle.copy(rig.carryWith(g.p0, g.ref));
    this.deps.camera.getWorldDirection(this.start.normal);
    const hit = this.planeHit(this.down.x, this.down.y);
    this.start.hit.copy(hit ?? this.start.handle);
    this.target.copy(this.start.handle);
    this.report = g.chain.map((link) => ({ link, value: rig.get(link.id, link.dof), start: rig.get(link.id, link.dof), end: '' as const }));
    this.render(false);
  }

  /** where the pointer's ray meets the drag plane, body frame */
  private planeHit(x: number, y: number) {
    const c = this.deps.canvas, ndc = new THREE.Vector2((x / c.clientWidth) * 2 - 1, -(y / c.clientHeight) * 2 + 1);
    this.ray.setFromCamera(ndc, this.deps.camera);
    const origin = this.ray.ray.origin.clone().sub(this.deps.body.position);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.start.normal, this.start.handle);
    return new THREE.Ray(origin, this.ray.ray.direction).intersectPlane(plane, new THREE.Vector3());
  }

  // ------------------------------------------------------------ what was grabbed
  /** The limb segment under a screen point, with the chain of angles a drag on it moves; null for the trunk or nothing. */
  pick(x: number, y: number): Grab | null {
    const rig = this.deps.rig();
    if (!rig) return null;
    const c = this.deps.canvas;
    this.ray.setFromCamera(new THREE.Vector2((x / c.clientWidth) * 2 - 1, -(y / c.clientHeight) * 2 + 1), this.deps.camera);
    const meshes = this.deps.pickable();
    Rig.refit(meshes);                                   // moved meshes: bring their picking structure up to date
    const hit = this.ray.intersectObjects(meshes, false)[0];
    if (!hit || !hit.face) return null;
    const mesh = hit.object as OrganMesh, organ = mesh.userData.organ;
    // the rest-pose position of the point hit: the rig keeps every mesh's rest vertices in the body frame
    const rest = rig.restOf(mesh), f = hit.face, b = (hit as unknown as { barycoord?: THREE.Vector3 }).barycoord;
    const v = (i: number) => new THREE.Vector3(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
    const p0 = b ? v(f.a).multiplyScalar(b.x).addScaledVector(v(f.b), b.y).addScaledVector(v(f.c), b.z) : v(f.a).add(v(f.b)).add(v(f.c)).multiplyScalar(1 / 3);
    // a bone goes with one segment, as the rig moves it: it is told by its centre
    const at = organ.system === 'skeletal' && (organ.role ?? 'organ') === 'organ' ? (mesh.userData.centre as THREE.Vector3) : p0;
    const g = this.segmentAt(at, p0);
    if (g) g.root = this.rootOf(g);
    return g;
  }

  /**
   * The ball joint (or hinge) at the root of the chain, and the farthest the grabbed point can be from it: the lengths
   * of the segments in between, straight. A target beyond that is brought back onto the sphere it can reach, so that the
   * solve does not twist the limb to win fractions of a millimetre towards a point it cannot reach.
   */
  private rootOf(g: Grab): Grab['root'] {
    const rig = this.deps.rig()!, P = (n: string) => rig.point(n), s = g.side, limb = this.mode === 'limb';
    const mid = (a: string, b: string) => P(a).clone().lerp(P(b), 0.5);
    const via = (root: string, ref: Rest, through: string[]) => {
      let reach = 0, at = P(root);
      for (const t of through) { reach += at.distanceTo(P(t)); at = P(t); }
      return { c: P(root), ref, reach: reach + at.distanceTo(g.p0), sphere: !through.length };
    };
    if (!s) { const c = rig.joints.find((j) => j.id === 'neck')!.centre; return g.seg === 'head' ? { c, ref: c, reach: c.distanceTo(g.p0), sphere: true } : undefined; }
    const arm = mid(`shoulder-${s}`, `elbow-${s}`), thigh = mid(`hip-${s}`, `knee-${s}`);
    switch (g.seg) {
      case 'upperarm': return via(`shoulder-${s}`, arm, []);
      case 'thigh': return via(`hip-${s}`, thigh, []);
      case 'hand': return limb ? via(`shoulder-${s}`, arm, [`elbow-${s}`]) : via(`wrist-${s}`, mid(`elbow-${s}`, `wrist-${s}`), []);
      case 'forearm': return limb ? via(`shoulder-${s}`, arm, [`elbow-${s}`]) : via(`elbow-${s}`, arm, []);
      case 'foot': return limb ? via(`hip-${s}`, thigh, [`knee-${s}`]) : via(`ankle-${s}`, mid(`knee-${s}`, `ankle-${s}`), []);
      case 'shank': return limb ? via(`hip-${s}`, thigh, [`knee-${s}`]) : via(`knee-${s}`, thigh, []);
      default: return undefined;
    }
  }

  private segmentAt(at: Rest, p0: Rest): Grab | null {
    const rig = this.deps.rig()!, J = (id: string) => rig.joints.find((j) => j.id === id);
    const w = (id: string) => J(id)?.weight(at) ?? 0, P = (n: string) => rig.point(n);
    const mid = (a: string, b: string, t = 0.5) => P(a).clone().lerp(P(b), t);
    const limb = this.mode === 'limb';
    for (const side of ['r', 'l'] as Side[]) {
      const S = SIDE_WORD[side];
      // fingers and thumb: the most distal of a digit's joints that carries the point says which phalanx it is
      for (const f of FINGERS) {
        const js = this.digit(rig, `${f}-${side}`);
        let k = -1;
        for (let i = 0; i < js.length; i++) if (js[i].weight(at) > 0.5) k = i;
        if (k < 0) continue;
        const dofs = JOINTS.find((d) => d.key === f)!.dofs.filter((d) => d.key !== 'opp').map((d) => d.key);
        const id = `${f}-${side}`, from = limb ? 0 : k;
        const chain = dofs.slice(from, k + 1).map((dof) => ({ id, dof, wt: 1 }));
        const tip = P(`tip-${id}`), next = js[k + 1]?.centre ?? tip;
        const hinge = { id, dof: dofs[k], centre: js[k].centre, axis: Object.values(js[k].axes)[0], parentRef: k ? js[k - 1].centre.clone().lerp(js[k].centre, 0.5) : mid(`wrist-${side}`, `hand-${side}`, 0.25), child: next, childRef: js[k].centre.clone().lerp(next, 0.5) };
        return { seg: 'finger', side, label: `${S} ${f === 'thumb' ? 'thumb' : `${f} finger`}`, ref: hinge.childRef, p0, chain, hinge };
      }
      const hand = mid(`wrist-${side}`, `hand-${side}`, 0.35), fore = mid(`elbow-${side}`, `wrist-${side}`), upper = mid(`shoulder-${side}`, `elbow-${side}`);
      const shin = mid(`knee-${side}`, `ankle-${side}`), thigh = mid(`hip-${side}`, `knee-${side}`), foot = mid(`ankle-${side}`, `ball-${side}`);
      const hingeOf = (id: string, parentRef: Rest, child: Rest, childRef: Rest) => { const j = J(id)!; return { id, dof: j.order[0], centre: j.centre, axis: j.axes[j.order[0]], parentRef, child, childRef }; };
      if (w(`wrist-${side}`) > 0.5) {
        return { seg: 'hand', side, label: `${S} hand`, ref: hand, p0,
          chain: limb ? [{ id: `shoulder-${side}`, dof: 'flex', wt: 1 }, { id: `shoulder-${side}`, dof: 'abd', wt: 1 }, { id: `shoulder-${side}`, dof: 'rot', wt: 0.35 }, { id: `elbow-${side}`, dof: 'flex', wt: 1 }]
            : [{ id: `wrist-${side}`, dof: 'flex', wt: 1 }, { id: `wrist-${side}`, dof: 'dev', wt: 1 }],
          hinge: limb ? hingeOf(`elbow-${side}`, upper, P(`wrist-${side}`), fore) : hingeOf(`wrist-${side}`, fore, P(`hand-${side}`), hand) };
      }
      if (w(`elbow-${side}`) > 0.5) {
        return { seg: 'forearm', side, label: `${S} forearm`, ref: fore, p0,
          chain: limb ? [{ id: `shoulder-${side}`, dof: 'flex', wt: 1 }, { id: `shoulder-${side}`, dof: 'abd', wt: 1 }, { id: `elbow-${side}`, dof: 'flex', wt: 1 }] : [{ id: `elbow-${side}`, dof: 'flex', wt: 1 }],
          hinge: hingeOf(`elbow-${side}`, upper, P(`wrist-${side}`), fore) };
      }
      if (w(`shoulder-${side}`) > 0.5) {
        return { seg: 'upperarm', side, label: `${S} upper arm`, ref: upper, p0, chain: [{ id: `shoulder-${side}`, dof: 'flex', wt: 1 }, { id: `shoulder-${side}`, dof: 'abd', wt: 1 }] };
      }
      if ([1, 2, 3, 4, 5].some((k) => w(`toe${k}-${side}`) > 0.5)) {
        const ball = P(`ball-${side}`), tip = ball.clone().add(new THREE.Vector3(0, 0, 0.04));
        return { seg: 'toes', side, label: `${S} toes`, ref: tip, p0, chain: [{ id: `toes-${side}`, dof: 'flex', wt: 1 }], hinge: { ...hingeOf(`toe1-${side}`, foot, tip, tip), id: `toes-${side}` } };
      }
      if (w(`ankle-${side}`) > 0.5) {
        return { seg: 'foot', side, label: `${S} foot`, ref: foot, p0,
          chain: limb ? [{ id: `hip-${side}`, dof: 'flex', wt: 1 }, { id: `hip-${side}`, dof: 'abd', wt: LEG_SIDEWAYS_DRAWN }, { id: `hip-${side}`, dof: 'rot', wt: 0.35 }, { id: `knee-${side}`, dof: 'flex', wt: 1 }] : [{ id: `ankle-${side}`, dof: 'flex', wt: 1 }],
          hinge: limb ? hingeOf(`knee-${side}`, thigh, P(`ankle-${side}`), shin) : hingeOf(`ankle-${side}`, shin, P(`ball-${side}`), foot) };
      }
      if (w(`knee-${side}`) > 0.5) {
        return { seg: 'shank', side, label: `${S} lower leg`, ref: shin, p0,
          chain: limb ? [{ id: `hip-${side}`, dof: 'flex', wt: 1 }, { id: `hip-${side}`, dof: 'abd', wt: LEG_SIDEWAYS_DRAWN }, { id: `knee-${side}`, dof: 'flex', wt: 1 }] : [{ id: `knee-${side}`, dof: 'flex', wt: 1 }],
          hinge: hingeOf(`knee-${side}`, thigh, P(`ankle-${side}`), shin) };
      }
      if (w(`hip-${side}`) > 0.5) {
        return { seg: 'thigh', side, label: `${S} thigh`, ref: thigh, p0, chain: [{ id: `hip-${side}`, dof: 'flex', wt: 1 }, { id: `hip-${side}`, dof: 'abd', wt: 1 }] };
      }
    }
    if (w('neck') > 0.5) {
      const c = J('neck')!.centre;
      return { seg: 'head', side: null, label: 'Head', ref: c.clone().add(new THREE.Vector3(0, 0.15, 0)), p0, chain: [{ id: 'neck', dof: 'flex', wt: 1 }, { id: 'neck', dof: 'side', wt: 1 }, { id: 'neck', dof: 'rot', wt: 0.5 }] };
    }
    return null;
  }

  /** a digit's flexion joints, from its base out (the thumb's opposition, a turn about its own line, is left to the sliders) */
  private digit(rig: Rig, owner: string): RigJoint[] {
    return rig.joints.filter((j) => j.owner === owner && /-\d+-/.test(j.id)).sort((a, b) => +a.id.split('-')[2] - +b.id.split('-')[2]);
  }

  // ------------------------------------------------------------ the solve
  private solve() {
    const rig = this.deps.rig(), g = this.grab;
    if (!rig || !g) return;
    const n = g.chain.length, defs = g.chain.map((l) => dofDef(l.id, l.dof)!);
    const ends: ('' | 'min' | 'max' | 'muscle')[] = g.chain.map(() => '');
    const muscle: string[] = g.chain.map(() => '');
    let err = Infinity;
    const target = this.target.clone();
    if (g.root) {
      const c = rig.carryWith(g.root.c, g.root.ref), off = target.clone().sub(c), far = g.root.reach * REACH_SHARE;
      // one joint alone reaches only the sphere round it; with an elbow or a knee between, anything within it
      const len = off.length(), want = g.root.sphere ? g.root.reach : Math.min(len, far);
      if (len > 1e-6) target.copy(c).addScaledVector(off, want / len);
    }
    for (let it = 0; it < ITERATIONS_DRAWN; it++) {
      const cur = rig.carryWith(g.p0, g.ref), e = target.clone().sub(cur);
      err = e.length();
      if (err < CLOSE_ENOUGH_M) break;
      // the Jacobian, one column per angle: how far the handle moves per degree (measured, the rig's clamps included)
      const cols: THREE.Vector3[] = [];
      for (let k = 0; k < n; k++) {
        const { id, dof } = g.chain[k], v = rig.get(id, dof), d = defs[k];
        const h = v + 1 <= d.max ? 1 : -1;
        rig.set(id, dof, v + h);
        const moved = rig.get(id, dof) - v;
        cols.push(Math.abs(moved) > 1e-6 ? rig.carryWith(g.p0, g.ref).sub(cur).multiplyScalar(1 / moved) : new THREE.Vector3());
        rig.set(id, dof, v);
      }
      // damped least squares, weighted: step = W Jᵀ (J W Jᵀ + λ² I)⁻¹ e
      const A = new THREE.Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0), el = A.elements;   // (a new Matrix3 is the identity; column-major; symmetric)
      for (let k = 0; k < n; k++) { const c = cols[k], wt = g.chain[k].wt; const a = [c.x, c.y, c.z]; for (let r = 0; r < 3; r++) for (let s = 0; s < 3; s++) el[s * 3 + r] += wt * a[r] * a[s]; }
      for (let r = 0; r < 3; r++) el[r * 3 + r] += DAMPING_DRAWN * DAMPING_DRAWN;
      const y = e.clone().applyMatrix3(A.invert());
      const step = cols.map((c, k) => g.chain[k].wt * c.dot(y));
      const big = Math.max(...step.map(Math.abs));
      if (big > MAX_STEP_DEG_DRAWN) for (let k = 0; k < n; k++) step[k] *= MAX_STEP_DEG_DRAWN / big;
      // Take the step (or a half, or a quarter of it) only if it brings the handle nearer by a real amount. Beyond the
      // limb's reach every angle could still win a fraction of a millimetre, and those fractions, frame after frame,
      // would twist the limb to the ends of all its ranges; instead the limb stops, stretched towards the finger.
      const from = g.chain.map((l) => rig.get(l.id, l.dof));
      let taken = false;
      for (const scale of [1, 0.5, 0.25]) {
        for (let k = 0; k < n; k++) {
          const { id, dof } = g.chain[k], d = defs[k], want = from[k] + step[k] * scale;
          const got = rig.set(id, dof, want);
          if (scale !== 1) continue;
          // (what the full step asked of each angle: an end of range is reported even when the step is not taken)
          const stopped = Math.abs(got - want) > 0.05;
          ends[k] = !stopped ? (Math.abs(step[k]) > 0.05 ? '' : ends[k]) : rig.lastLimit ? 'muscle' : want > d.max ? 'max' : want < d.min ? 'min' : ends[k];
          if (rig.lastLimit) muscle[k] = rig.lastLimit;
        }
        const now = target.distanceTo(rig.carryWith(g.p0, g.ref));
        if (err - now >= MIN_GAIN_M) { taken = true; err = now; break; }
      }
      if (!taken) { for (let k = 0; k < n; k++) rig.set(g.chain[k].id, g.chain[k].dof, from[k]); break; }
    }
    // an end of range is named only while the drag still pulls against it (the finger's own target, not the one brought within reach)
    const far = this.target.distanceTo(rig.carryWith(g.p0, g.ref)) > 0.01;
    this.report = g.chain.map((link, k) => {
      const value = rig.get(link.id, link.dof), d = defs[k];
      let end = far ? ends[k] : '';
      if (end === 'max' && value < d.max - AT_END_DEG) end = '';
      if (end === 'min' && value > d.min + AT_END_DEG) end = '';
      return { link, value, start: this.before.get(`${link.id}|${link.dof}`) ?? value, end, muscle: muscle[k] || undefined };
    });
    this.deps.changed();
    this.render(false);
  }

  // ------------------------------------------------------------ what is shown
  /** The readout: the part held, each angle against its normal range, the end of a range when it is reached, the muscles that make the movement. */
  private render(done: boolean) {
    const g = this.grab;
    if (!g || !this.report.length) { this.box.hidden = true; return; }
    const rows: string[] = [];
    let lastJoint = '';
    for (const r of this.report) {
      const def = JOINTS.find((d) => d.key === r.link.id.replace(/-[lr]$/, ''))!, d = def.dofs.find((x) => x.key === r.link.dof)!;
      const jointName = `${def.sided ? `${SIDE_WORD[r.link.id.slice(-1) as Side]} ` : ''}${def.label.replace(/ \(.*\)$/, '').replace(/^\w/, (c) => (def.sided ? c.toLowerCase() : c))}`;
      if (jointName !== lastJoint && jointName.toLowerCase() !== g.label.toLowerCase()) { rows.push(`<div class="pj">${esc(jointName)}</div>`); lastJoint = jointName; }
      const v = Math.round(r.value), word = v < 0 || (v === 0 && r.end === 'min') ? d.neg : v > 0 ? d.pos : '';
      const pct = (x: number) => ((x - d.min) / (d.max - d.min)) * 100;
      const end = r.end === 'muscle' ? `held by the ${r.muscle}` : r.end ? 'end of range' : '';
      const sign = (x: number) => `${x < 0 ? '−' : ''}${Math.abs(x)}°`;
      rows.push(`<div class="pr${end ? ' lim' : ''}" title="normal range: ${esc(d.neg)} ${Math.abs(d.min)}° to ${esc(d.pos)} ${Math.abs(d.max)}°"><div class="pl"><span class="pn">${esc(d.label.replace(/ \(.*\)$/, '').replace(/^(base|knuckle|middle joint|end joint)\b.*/, '$1'))}</span><b>${Math.abs(v)}°${word ? ` ${esc(word)}` : ''}</b></div>`
        + `<div class="pl"><span class="pmin">${sign(d.min)}</span><span class="pbar"><i style="left:${pct(Math.min(d.max, Math.max(d.min, d.rest))).toFixed(1)}%" class="rest"></i><i style="left:${pct(r.value).toFixed(1)}%" class="now"></i></span><span class="pmax">${sign(d.max)}</span></div>`
        + `${end ? `<div class="pend">${esc(end)}</div>` : ''}</div>`);
    }
    // the movement that changed most in this drag, and the muscles the table names as its prime movers
    let best = this.report[0], most = 0;
    for (const r of this.report) { const ch = Math.abs(r.value - r.start); if (ch > most) { most = ch; best = r; } }
    let movers = '';
    const keys = MOVE_KEYS[`${best.link.id.replace(/-[lr]$/, '')}.${best.link.dof}`];
    if (keys && most >= 2) {
      const mk = keys[best.value > best.start ? 0 : 1], mv = moveOf(mk), names = MUSCLES.filter((m) => m.prime.includes(mk)).map((m) => m.name.replace(/ \(.*\)$/, ''));
      if (mv && names.length) movers = `<p class="pm"><span class="muted">${esc(mv.name)} is made by</span> ${esc(names.join(', '))}</p>`;
    }
    const limit = this.report.find((r) => r.end);
    this.box.innerHTML = `<div class="ph"><span class="eyebrow">${esc(g.label)}</span></div>${rows.join('')}${movers}<p class="pf">Bars: the normal range · tick: at rest</p>`;
    this.box.classList.toggle('at-end', !!limit);
    this.box.hidden = false;
    this.drawArc();
  }

  /**
   * The arc of the range at the hinge being bent: from one end of the normal range to the other, about the joint's
   * axis as the pose has turned it, with the segment's line now and at rest. Exact for a joint's first (outermost)
   * degree of freedom, which is the only one drawn.
   */
  private drawArc() {
    const rig = this.deps.rig(), g = this.grab, h = g?.hinge;
    this.svg.innerHTML = '';
    if (!rig || !g || !h || this.box.hidden) return;
    const d = dofDef(h.id, h.dof);
    if (!d) return;
    const value = rig.get(h.id, h.dof);
    const C = rig.carryWith(h.centre, h.parentRef), A = rig.carryWith(h.centre.clone().add(h.axis), h.parentRef).sub(C).normalize();
    const D = rig.carryWith(h.child, h.childRef).sub(C);
    D.addScaledVector(A, -D.dot(A));
    const len = D.length();
    if (len < 1e-4) return;
    const radius = Math.min(0.16, len * 0.7);
    D.normalize();
    const at = (deg: number, r = radius) => this.screen(C.clone().addScaledVector(D.clone().applyAxisAngle(A, THREE.MathUtils.degToRad(deg - value)), r));
    const c = this.screen(C);
    if (!c) return;
    const pts: string[] = [];
    for (let i = 0; i <= 40; i++) { const p = at(d.min + ((d.max - d.min) * i) / 40); if (p) pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`); }
    const now = at(value, radius * 1.12), rest = at(d.rest, radius * 1.05), lo = at(d.min), hi = at(d.max);
    const end = this.report.find((r) => r.link.id === h.id && r.link.dof === h.dof)?.end;
    const line = (p: THREE.Vector2 | null, cls: string) => (p ? `<line x1="${c.x.toFixed(1)}" y1="${c.y.toFixed(1)}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" class="${cls}"/>` : '');
    this.svg.innerHTML = `<polyline points="${pts.join(' ')}" class="arc${end ? ' lim' : ''}"/>${line(lo, 'tick')}${line(hi, 'tick')}${line(rest, 'restl')}${line(now, end ? 'now lim' : 'now')}<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.5" class="hub"/>`;
  }

  /** a body-frame point on the screen (CSS pixels), or null behind the camera */
  private screen(p: THREE.Vector3) {
    const v = p.clone().add(this.deps.body.position).project(this.deps.camera);
    if (v.z > 1) return null;
    return new THREE.Vector2((v.x + 1) / 2 * this.deps.canvas.clientWidth, (1 - v.y) / 2 * this.deps.canvas.clientHeight);
  }

  /** for tests and the console: where a rig point ('hand-r', 'tip-index-r', 'ankle-l', ...), or the point `t` of the way from it to `to`, is on the screen now */
  screenOf(name: string, to = name, t = 0) {
    const rig = this.deps.rig();
    if (!rig?.point(name) || !rig.point(to)) return null;
    const p = rig.point(name).clone().lerp(rig.point(to), t);
    return this.screen(rig.carryWith(p, p));
  }
  get state() { return { on: this.on, mode: this.mode, grabbed: this.grab?.label ?? null, report: this.report.map((r) => ({ joint: r.link.id, dof: r.link.dof, value: r.value, end: r.end, muscle: r.muscle })) }; }
}

function dofDef(id: string, dof: string): Dof | undefined { return JOINTS.find((d) => d.key === id.replace(/-[lr]$/, ''))?.dofs.find((x) => x.key === dof); }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
