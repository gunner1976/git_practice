/**
 * The `stream` track at play (motionspec.ts says what it is): dots along lines through the body, all of one track in
 * one draw call (THREE.Points with a small shader of its own), drawn through the tissue in front so that blood inside
 * an artery or air inside a lung is seen from outside. Every place is a function of t alone, as the engine requires:
 *  - a stream lane: dot i of n sits at the share (i / n + (k / n) × G(t)) of the lane's time, where G is the speed
 *    curve added up (0 at t = 0, 1 at t = 1); after a cycle every dot stands where its k-th neighbour stood, so the
 *    picture repeats without a jump (n and k from paths.ts `loopCount`).
 *  - a tide lane: dot i sits at its share of the lane at t = 0 plus shift(t), and is not drawn off either end.
 *  - a pulse lane: dot j of a pulse's train sits at the share (t − j × trail − t0) / (t1 − t0) of the lane's times, and
 *    is drawn only between 0 and 1 (a nerve signal: it leaves, runs once and has arrived).
 * The dots are put in an order such that any first part of them is spread evenly along every lane: when the frame
 * rate governor steps down (lite) only that first part is drawn.
 */
import * as THREE from 'three';
import { at as read, type StreamTrack, type Vec3 } from './motionspec';
import { loopCount } from './bodymotion/paths';

/** how much of the dots is drawn at each step of the governor (0: all) */
const LITE_SHARE = [1, 1, 0.7, 0.5, 0.35];
const G = 512;

interface Lane {
  p: Float32Array; key: Float32Array; total: number;
  /** a stream: the speed added up over t (G samples, 0 to 1); how far the dots move on in a cycle, in shares of the lane */
  travel: Float32Array | null; step: number;
  /** a tide: the shift over t, and the furthest it has reached since the cycle began */
  shift: Float32Array | null; reach: Float32Array | null; turn: number; inside: number; wrap: boolean;
  colors: Float32Array; spread: number;
}

const VERT = /* glsl */ `
attribute vec3 tint; attribute float size;
uniform float uScale, uMin;
varying vec3 vTint; varying float vPx;
void main() {
  vTint = tint;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float px = size * uScale / max(1e-4, -mv.z);
  gl_PointSize = size > 0.0 ? max(px, uMin) : 0.0;
  vPx = gl_PointSize;
}`;
const FRAG = /* glsl */ `
varying vec3 vTint; varying float vPx;
uniform float uCells;
void main() {
  vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0;
  if (r > 1.0) discard;
  if (uCells > 0.5) {
    // a red cell seen face on: a disc thicker at its rim than at its middle, so darker round the edge and paler in the
    // middle (the central pallor), lit a little from above; the rim fades to nothing over about a pixel
    float rr = sqrt(r), thick = 0.55 + 0.45 * smoothstep(0.15, 0.75, rr) - 0.25 * smoothstep(0.82, 1.0, rr);
    vec3 c = vTint * (0.55 + 0.75 * thick) + vec3(0.10, 0.03, 0.03) * (1.0 - smoothstep(0.0, 0.5, length(d - vec2(-0.12, -0.14))));
    float edge = 1.0 - smoothstep(1.0 - 2.0 / max(vPx, 2.0), 1.0, rr);
    gl_FragColor = vec4(c, edge);
    return;
  }
  // a bright core and a dark rim, so that a red dot still shows against a red artery
  vec3 c = mix(vTint, vec3(1.0), 0.25 * (1.0 - r)) * (1.0 - 0.7 * smoothstep(0.55, 0.8, r));
  gl_FragColor = vec4(c, 1.0 - smoothstep(0.85, 1.0, r));
}`;

/** the radical inverse in base 2: an order in which any first part is spread evenly */
const _c = new THREE.Vector3();
const vdc = (i: number) => { let v = 0, f = 0.5; while (i) { if (i & 1) v += f; i >>= 1; f /= 2; } return v; };

export class StreamRun {
  readonly obj: THREE.Points;
  readonly name: string;
  readonly colors: Float32Array;
  /** the largest change made to a lane's time so that the cycle repeats, as a share */
  readonly fitted: number = 0;
  private lanes: Lane[] = [];
  /** for each dot, in drawing order: its lane, its place in the lane (0 to 1) at t = 0, its scatter */
  private lane: Uint16Array; private base: Float32Array; private off: Float32Array;
  /** for a dot of a pulse: when it leaves (with its lag in the train) and arrives, and its size; NaN for any other dot */
  private p0: Float32Array; private p1: Float32Array; private pk: Float32Array;
  private pos: THREE.BufferAttribute; private tint: THREE.BufferAttribute; private size: THREE.BufferAttribute;
  private radius: number; private bright: number;
  /** blood cells: each dot's own size and shade (a fixed scatter), or null */
  private jit: Float32Array | null = null;

  constructor(tr: StreamTrack, P: (p: Vec3, out?: THREE.Vector3) => THREE.Vector3, per: number, cycle: number) {
    this.name = tr.name; this.colors = Float32Array.from(tr.colors.flat()); this.radius = tr.radius * per; this.bright = tr.brightness ?? 1.25;
    const dots: { lane: number; base: number; key: number; p0?: number; p1?: number; pk?: number }[] = [];
    let worst = 0;
    tr.lanes.forEach((l, li) => {
      const pts = l.points.map((q) => P(q)), n = pts.length, p = new Float32Array(n * 3), key = new Float32Array(n);
      pts.forEach((q, i) => q.toArray(p, i * 3));
      if (l.times) for (let i = 0; i < n; i++) key[i] = l.times[i];
      else if (l.marks) for (let i = 0; i < n; i++) key[i] = l.marks[i];
      else for (let i = 1; i < n; i++) key[i] = key[i - 1] + pts[i].distanceTo(pts[i - 1]);
      const total = key[n - 1] || 1, cols = Float32Array.from((l.colors ?? tr.colors).flat());
      const lane: Lane = { p, key, total, travel: null, step: 0, shift: null, reach: null, turn: l.turn ?? Infinity, inside: l.inside ?? 0, wrap: !!l.wrap, colors: cols, spread: (l.spread ?? 0) * per };
      if (l.times && l.pulses) {
        // a pulse: always drawn first (key below 0), the head largest
        const train = l.train ?? 1, trail = l.trail ?? 0;
        for (const [a, b] of l.pulses) for (let j = 0; j < train; j++) dots.push({ lane: li, base: 0, key: -1 + j * 1e-3, p0: a + j * trail, p1: b + j * trail, pk: 1 - (0.65 * j) / Math.max(1, train) });
      } else if (l.times) {
        const fit = loopCount(total, cycle, l.rate ?? 4); worst = Math.max(worst, fit.error);
        lane.step = fit.k / fit.n;
        const tv = new Float32Array(G); let sum = 0;
        for (let k = 1; k < G; k++) { sum += (Math.max(0, read(l.speed ?? [1, 1], (k - 1) / (G - 1))) + Math.max(0, read(l.speed ?? [1, 1], k / (G - 1)))) / 2; tv[k] = sum; }
        for (let k = 1; k < G; k++) tv[k] /= sum || 1;
        lane.travel = tv;
        for (let i = 0; i < fit.n; i++) dots.push({ lane: li, base: i / fit.n, key: vdc(i) });
      } else if (l.shift) {
        const sh = new Float32Array(G), reach = new Float32Array(G);
        for (let k = 0; k < G; k++) { sh[k] = read(l.shift, k / (G - 1)); reach[k] = k ? Math.max(reach[k - 1], sh[k]) : sh[k]; }
        lane.shift = sh; lane.reach = reach;
        const [a, b] = l.span ?? [0, 1], c = l.count ?? 1;
        for (let i = 0; i < c; i++) dots.push({ lane: li, base: a + ((b - a) * (i + 0.5)) / c, key: vdc(i) });
      }
      this.lanes.push(lane);
    });
    (this as { fitted: number }).fitted = worst;
    // the drawing order: by the radical inverse of each dot's place in its lane (ties: lane by lane)
    dots.sort((x, y) => x.key - y.key || x.lane - y.lane);
    const N = dots.length;
    this.lane = Uint16Array.from(dots.map((d) => d.lane)); this.base = Float32Array.from(dots.map((d) => d.base));
    this.p0 = Float32Array.from(dots.map((d) => d.p0 ?? NaN)); this.p1 = Float32Array.from(dots.map((d) => d.p1 ?? NaN)); this.pk = Float32Array.from(dots.map((d) => d.pk ?? 1));
    this.off = new Float32Array(N * 3);
    let seed = 11 + N; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < N; i++) { const s = this.lanes[this.lane[i]].spread, a = rand() * Math.PI * 2, z = rand() * 2 - 1, r = Math.sqrt(1 - z * z) * Math.cbrt(rand()) * s; this.off.set([Math.cos(a) * r, Math.sin(a) * r, z * Math.cbrt(rand()) * s], i * 3); }
    if (tr.cells) { this.jit = new Float32Array(N * 2); for (let i = 0; i < N; i++) { this.jit[i * 2] = 0.72 + 0.56 * rand(); this.jit[i * 2 + 1] = 0.8 + 0.4 * rand(); } }
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.tint = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.size = new THREE.BufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('tint', this.tint); g.setAttribute('size', this.size);
    const xray = tr.xray ?? true;
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: !xray, uniforms: { uScale: { value: 400 }, uMin: { value: (tr.minPx ?? 3) }, uCells: { value: tr.cells ? 1 : 0 } } });
    this.obj = new THREE.Points(g, mat);
    this.obj.name = `stream: ${tr.name}`; this.obj.frustumCulled = false; this.obj.renderOrder = 20;
    this.obj.raycast = () => {};                                       // never tapped, never in the way of a label's line of sight
    // the size on screen: the dot's diameter at a distance of 1, in drawing-buffer pixels, and the least size
    const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, minPx = tr.minPx ?? 3;
    this.obj.onBeforeRender = (renderer, _s, camera) => {
      const h = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
      (mat.uniforms.uScale.value as number) = (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5] * h * 0.5;
      mat.uniforms.uMin.value = minPx * Math.min(dpr, renderer.getPixelRatio() || 1);
    };
  }

  /** where every dot is at t; `lite` the governor's step; `carry` moves a place of the body as it stands to where the limbs have taken it (a lane in a walking leg) */
  update(t: number, lite: number, carry?: (p: THREE.Vector3) => void) {
    const N = this.base.length, pulses = this.p0.reduce((a, v) => a + (Number.isNaN(v) ? 0 : 1), 0);
    const show = pulses + Math.ceil((N - pulses) * (LITE_SHARE[Math.min(LITE_SHARE.length - 1, Math.max(0, lite))] ?? 1));
    const P = this.pos.array as Float32Array, C = this.tint.array as Float32Array, S = this.size.array as Float32Array;
    const gi = Math.min(G - 2, Math.floor(t * (G - 1))), ge = t * (G - 1) - gi;
    const curveAt = (c: Float32Array) => c[gi] + (c[gi + 1] - c[gi]) * ge;
    for (let i = 0; i < N; i++) {
      const L = this.lanes[this.lane[i]], key = L.key, n = key.length;
      let f: number, used = 0;
      const pulse = !Number.isNaN(this.p0[i]);
      if (pulse) f = (t - this.p0[i]) / (this.p1[i] - this.p0[i]);
      else if (L.travel) { f = this.base[i] + L.step * curveAt(L.travel); f -= Math.floor(f); }
      else {
        // the parcel here at t began at f − shift; with `wrap` the dot stands for every parcel a lane's length apart, and shows the one inside the lane
        f = this.base[i] + curveAt(L.shift!); let b0 = this.base[i];
        if (L.wrap) { const m = Math.floor(f); f -= m; b0 -= m; }
        used = b0 > L.inside || b0 + curveAt(L.reach!) > L.turn ? 1 : 0;
      }
      if (i >= show || f < 0 || f > 1) { S[i] = 0; continue; }
      // along the lane: by its times (a stream) or its length (a tide)
      const want = f * L.total; let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (key[m] <= want) lo = m; else hi = m; }
      const span = key[hi] - key[lo], e = span > 0 ? (want - key[lo]) / span : 0, a = lo * 3, b = hi * 3;
      P[i * 3] = L.p[a] + (L.p[b] - L.p[a]) * e + this.off[i * 3]; P[i * 3 + 1] = L.p[a + 1] + (L.p[b + 1] - L.p[a + 1]) * e + this.off[i * 3 + 1]; P[i * 3 + 2] = L.p[a + 2] + (L.p[b + 2] - L.p[a + 2]) * e + this.off[i * 3 + 2];
      if (carry) { _c.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); carry(_c); P[i * 3] = _c.x; P[i * 3 + 1] = _c.y; P[i * 3 + 2] = _c.z; }
      // colour: along the lane (a stream), or before and after the turn (a tide)
      const nc = L.colors.length / 3;
      let c0 = 0, c1 = 0, ce = 0;
      if (L.travel || pulse) { const cf = f * (nc - 1); c0 = Math.min(nc - 1, Math.floor(cf)); c1 = Math.min(nc - 1, c0 + 1); ce = cf - c0; }
      else { c0 = c1 = used ? nc - 1 : 0; }
      const dim = (pulse ? 0.45 + 0.55 * this.pk[i] : 1) * (this.jit ? this.jit[i * 2 + 1] : 1);
      for (let q = 0; q < 3; q++) C[i * 3 + q] = (L.colors[c0 * 3 + q] + (L.colors[c1 * 3 + q] - L.colors[c0 * 3 + q]) * ce) * this.bright * dim;
      S[i] = this.radius * 2 * (this.jit ? this.jit[i * 2] : 1) * (pulse ? this.pk[i] : L.travel ? 1 : Math.min(1, f * 25, (1 - f) * 25));
    }
    this.pos.needsUpdate = true; this.tint.needsUpdate = true; this.size.needsUpdate = true;
  }
  dispose() { this.obj.removeFromParent(); this.obj.geometry.dispose(); (this.obj.material as THREE.Material).dispose(); }
}
