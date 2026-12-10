/**
 * The motion engine and its player. A scene's `motion` (motionspec.ts) is a list of tracks, each a function of one
 * number t from 0 to 1; this file turns them into what is drawn at t, and puts the controls in the sheet.
 *
 * Nothing here keeps a state that depends on the frames before: `set(t)` alone decides the picture. Geometry is never
 * rewritten: a whole part is moved by its mesh's own position, turn and scale; a piece of a part, and every
 * deformation, is done in the vertex shader. The shader finds its vertices by the two attributes every mesh of the app
 * already carries (the organ's hash and the middle of its box), so the same few uniforms serve the lit material and
 * the passes that draw the scene with one material for everything (subsurface mask, ambient occlusion, outline,
 * shadows): what moves, moves in all of them. Balls that flow are one instanced mesh for each track.
 */
import * as THREE from 'three';
import type { OrganMesh } from './loader';
import { CENTRE_LO, CENTRE_SPAN, organHash, sectionDepthMaterial, sssMaskMaterial } from './materials';
import { KIND_LABEL, KIND_MEANS, MAX_SLOTS, at as read, centreLine, checkMotion, phaseAt, timeScale, tracksOf, type Curve, type DeformTrack, type Ease, type FlowTrack, type KeysTrack, type MicroScene, type Motion, type TraceTrack, type Vec3 } from './micro';

// ---------------------------------------------------------------- the shader side
/** samples in a row of the curve texture; each slot has two rows: its curve (or colours), and its delay along the axis */
const W = 128;
const curveData = new Float32Array(W * MAX_SLOTS * 2 * 4);
const curveTex = new THREE.DataTexture(curveData, W, MAX_SLOTS * 2, THREE.RGBAFormat, THREE.FloatType);
curveTex.minFilter = curveTex.magFilter = THREE.NearestFilter; curveTex.generateMipmaps = false;
const arr = () => new Float32Array(MAX_SLOTS * 4);
/** One set of uniforms for every material. A slot is one deform track or one keyed piece of a part:
 *  Id: the middle of the organ's box (as its `ocentre` attribute stores it) and its hash. Lo, Hi: the box it is limited to; Lo.w: what it does
 *  (0 keyed piece, 1 radial, 2 shift, 3 bend, 4 colour); Hi.w: 1 if its curve repeats. A: origin or pivot, amount. B: axis, 1 / length.
 *  C: a keyed piece's turn (quaternion), or dir and whether it grows along the axis. D: a keyed piece's move, or curve row, delay row, delay.
 *  E: a keyed piece's scale and glow, or whether a radial one is about a point. F: a keyed piece's colour and how much. */
const U = {
  uMoN: { value: 0 }, uMoT: { value: 0 }, uMoTex: { value: curveTex },
  uMoId: { value: arr() }, uMoLo: { value: arr() }, uMoHi: { value: arr() }, uMoA: { value: arr() }, uMoB: { value: arr() }, uMoC: { value: arr() }, uMoD: { value: arr() }, uMoE: { value: arr() }, uMoF: { value: arr() },
};
const GLSL_READ = /* glsl */`
  float moDelay(float row, float u) {
    if (row < 0.0) return 0.0;
    float f = clamp(u, 0.0, 1.0) * ${W - 1}.0; int i = int(floor(f)); if (i > ${W - 2}) i = ${W - 2};
    return mix(texelFetch(uMoTex, ivec2(i, int(row + 0.5)), 0).r, texelFetch(uMoTex, ivec2(i + 1, int(row + 0.5)), 0).r, f - float(i));
  }
  vec4 moCurve(float row, float x, float loop) {
    float f = (loop > 0.5 ? fract(x) : clamp(x, 0.0, 1.0)) * ${W - 1}.0; int i = int(floor(f)); if (i > ${W - 2}) i = ${W - 2};
    return mix(texelFetch(uMoTex, ivec2(i, int(row + 0.5)), 0), texelFetch(uMoTex, ivec2(i + 1, int(row + 0.5)), 0), f - float(i));
  }`;
const pars = (vs: string, colour: boolean) => /* glsl */`
  ${vs.includes('attribute vec2 organ') ? '' : 'attribute vec2 organ;'} ${vs.includes('attribute vec3 ocentre') ? '' : 'attribute vec3 ocentre;'}
  uniform int uMoN; uniform float uMoT; uniform highp sampler2D uMoTex;
  uniform vec4 uMoId[${MAX_SLOTS}]; uniform vec4 uMoLo[${MAX_SLOTS}]; uniform vec4 uMoHi[${MAX_SLOTS}]; uniform vec4 uMoA[${MAX_SLOTS}]; uniform vec4 uMoB[${MAX_SLOTS}];
  uniform vec4 uMoC[${MAX_SLOTS}]; uniform vec4 uMoD[${MAX_SLOTS}]; uniform vec4 uMoE[${MAX_SLOTS}]; uniform vec4 uMoF[${MAX_SLOTS}];
  ${colour ? 'flat varying vec4 vMoK; varying vec2 vMoU; varying vec4 vMoCol;' : ''}
  vec3 moRot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  ${GLSL_READ}
`;
const body = (normals: boolean, colour: boolean) => /* glsl */`
  vec3 moPos = position;
  ${normals ? 'vec3 moNrm = normal;' : ''}
  ${colour ? 'vMoK = vec4(-1.0, -1.0, 0.0, 0.0); vMoU = vec2(0.0); vMoCol = vec4(0.0);' : ''}
  if (uMoN > 0) {
    for (int i = 0; i < ${MAX_SLOTS}; i++) {
      if (i >= uMoN) break;
      vec4 id = uMoId[i];
      if (abs(organ.y - id.w) > 0.002 || any(greaterThan(abs(ocentre - id.xyz), vec3(0.000005)))) continue;
      if (any(lessThan(position, uMoLo[i].xyz)) || any(greaterThan(position, uMoHi[i].xyz))) continue;
      int kind = int(uMoLo[i].w + 0.5);
      vec3 o = uMoA[i].xyz;
      if (kind == 0) {
        moPos = o + moRot(uMoC[i], (moPos - o) * uMoE[i].xyz) + uMoD[i].xyz;
        ${normals ? 'moNrm = moRot(uMoC[i], moNrm);' : ''}
        ${colour ? 'vMoCol = uMoF[i]; vMoU.y = uMoE[i].w;' : ''}
      } else {
        float u = clamp(dot(position - o, uMoB[i].xyz) * uMoB[i].w, 0.0, 1.0);
        if (kind == 4) {
          ${colour ? 'vMoK = vec4(uMoD[i].xyz, uMoHi[i].w); vMoU = vec2(u, uMoA[i].w);' : ''}
        } else {
          float v = uMoA[i].w * moCurve(uMoD[i].x, uMoT - moDelay(uMoD[i].y, u) - uMoD[i].z * u, uMoHi[i].w).r;
          float g = uMoC[i].w > 0.5 ? u : 1.0;
          vec3 d = moPos - o;
          if (kind == 1) {
            if (uMoE[i].x > 0.5) moPos = o + d * (1.0 + v);
            else { vec3 al = uMoB[i].xyz * dot(d, uMoB[i].xyz); moPos = o + al + (d - al) * (1.0 + v); }
          } else if (kind == 2) moPos += uMoC[i].xyz * (v * g);
          else {
            float h = 0.5 * v * g; vec4 q = vec4(uMoC[i].xyz * sin(h), cos(h));
            moPos = o + moRot(q, d);
            ${normals ? 'moNrm = moRot(q, moNrm);' : ''}
          }
        }
      }
    }
  }
`;
function patchVertex(vs: string, normals: boolean, colour: boolean): string {
  const main = /void\s+main\s*\(\s*\)\s*\{/.exec(vs);
  if (!main) return vs;
  let out = vs.slice(0, main.index) + pars(vs, colour) + vs.slice(main.index);
  if (normals && out.includes('#include <beginnormal_vertex>')) {
    out = out.replace('#include <beginnormal_vertex>', `${body(true, colour)}\n#include <beginnormal_vertex>\nobjectNormal = moNrm;`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = moPos;');
  } else if (out.includes('#include <begin_vertex>')) out = out.replace('#include <begin_vertex>', `${body(false, colour)}\n#include <begin_vertex>\ntransformed = moPos;`);
  else if (out.includes('vec4 wp = modelMatrix * vec4(position, 1.0);')) out = out.replace('vec4 wp = modelMatrix * vec4(position, 1.0);', `${body(false, colour)}\nvec4 wp = modelMatrix * vec4(moPos, 1.0);`);
  else return vs;                                                       // (a shader this does not know: left as it was, and that pass shows the part unmoved)
  return out;
}
function patchFragment(fs: string): string {
  const main = /void\s+main\s*\(\s*\)\s*\{/.exec(fs);
  if (!main || !fs.includes('#include <roughnessmap_fragment>') || !fs.includes('#include <emissivemap_fragment>')) return fs;
  return (fs.slice(0, main.index) + `uniform float uMoT; uniform highp sampler2D uMoTex; flat varying vec4 vMoK; varying vec2 vMoU; varying vec4 vMoCol; vec3 moGlow = vec3(0.0);\n${GLSL_READ}\n` + fs.slice(main.index))
    .replace('#include <roughnessmap_fragment>', `
      if (vMoK.x > -0.5) { vec4 mc = moCurve(vMoK.x, uMoT - moDelay(vMoK.y, vMoU.x) - vMoK.z * vMoU.x, vMoK.w); diffuseColor.rgb = mix(diffuseColor.rgb, mc.rgb, mc.a); moGlow = mc.rgb * mc.a * vMoU.y; }
      else if (vMoCol.a > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, vMoCol.rgb, vMoCol.a); moGlow = vMoCol.rgb * vMoCol.a * vMoU.y; }
      #include <roughnessmap_fragment>`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += moGlow;');
}
/** Teach a material to move what the slots say. Done once for each material; with no slot in use it costs one comparison a vertex. */
function teach(m: THREE.Material, normals: boolean, colour: boolean) {
  if (m.userData.moves) return;
  m.userData.moves = true;
  const sm = m as THREE.ShaderMaterial;
  if (sm.isShaderMaterial) {
    Object.assign(sm.uniforms, U);
    sm.vertexShader = patchVertex(sm.vertexShader, normals, colour);
  } else {
    const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (shader, renderer) => {
      before.call(m, shader, renderer);
      Object.assign(shader.uniforms, U);
      shader.vertexShader = patchVertex(shader.vertexShader, normals, colour);
      if (colour) shader.fragmentShader = patchFragment(shader.fragmentShader);
    };
    m.customProgramCacheKey = () => `${key()}|moves${normals ? 'n' : ''}${colour ? 'c' : ''}`;
  }
  m.needsUpdate = true;
}

// ---------------------------------------------------------------- the engine
export interface PlayerHost {
  /** where the balls of a flow are put: the group the scene's meshes are in */
  root(): THREE.Object3D;
  /** draw a mesh or not (the app has its own reasons to hide meshes: this is one more) */
  show(mesh: OrganMesh, on: boolean): void;
  /** the picture has changed: draw it, and let the labels follow */
  changed(): void;
  /** move the view to these, or to this box */
  look(meshes: OrganMesh[], box: THREE.Box3 | null, from: Vec3 | null): void;
}
interface Chan<T> { at: number[]; v: T[]; ease: Ease[] }
interface KeyRun { mesh: OrganMesh; base: Kept; slot: number; /** a keyed piece: its box, and where it is now (turn, scale, move, drawn or not) */ lo: THREE.Vector3 | null; hi: THREE.Vector3 | null; nq: THREE.Quaternion; ns: THREE.Vector3; np: THREE.Vector3; pivot: THREE.Vector3; pos: Chan<THREE.Vector3> | null; rot: Chan<THREE.Quaternion> | null; scale: Chan<THREE.Vector3> | null; col: Chan<THREE.Vector3> | null; tint: Chan<number> | null; show: { at: number[]; v: boolean[] } | null; glow: number; shown: boolean }
interface FlowRun { mesh: THREE.InstancedMesh; n: number; paths: { p: Float32Array; cum: Float32Array }[]; order: Float32Array; off: Float32Array; travel: Float32Array | null; laps: number; emit: [number, number] | null; life: number; hold: number; radius: number; colors: Float32Array; bright: number; name: string }
interface SwapRun { meshes: OrganMesh[]; at: number[]; now: number }
interface Kept { mesh: OrganMesh; position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3; color: THREE.Color; emissive: THREE.Color; culled: boolean }

const ease = (e: Ease, u: number) => (e === 'linear' ? u : e === 'in' ? u * u : e === 'out' ? u * (2 - u) : e === 'step' ? 0 : u * u * (3 - 2 * u));
let _i = 0, _j = 0, _e = 0;
/** between which two keys of a channel t lies, and how far (eased) */
function seg(c: { at: number[]; ease?: Ease[] }, t: number) {
  const n = c.at.length;
  if (t <= c.at[0]) { _i = _j = 0; _e = 0; return; }
  if (t >= c.at[n - 1]) { _i = _j = n - 1; _e = 0; return; }
  let k = 0; while (t >= c.at[k + 1]) k++;
  _i = k; _j = k + 1; _e = ease(c.ease ? c.ease[k + 1] : 'smooth', (t - c.at[k]) / (c.at[k + 1] - c.at[k]));
}
const _v = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _c = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const ball = new THREE.IcosahedronGeometry(1, 1);

export class MotionEngine {
  scene: MicroScene | null = null;
  motion: Motion | null = null;
  t = 0; playing = false; speed = 1; phase = 0;
  /** frames this engine has asked for while playing: for measuring */
  frames = 0;
  /** the view follows the phases' `look` until she moves the camera herself */
  follow = false;
  /** the balls of the flows: drawn in the lit pass only (the host hides them from the passes that read solid surfaces) */
  readonly flows: THREE.Object3D[] = [];
  private meshes = new Map<string, OrganMesh>();
  private keys: KeyRun[] = []; private flowRuns: FlowRun[] = []; private swaps: SwapRun[] = []; private kept: Kept[] = [];
  private slots = 0; private last = 0;
  private ui: PlayerUi | null = null;
  trace: TraceTrack | null = null;

  constructor(private host: PlayerHost, passes: { material: THREE.Material; normals: boolean }[]) {
    // the passes that draw every mesh with one material: taught once, here
    teach(sssMaskMaterial, false, false); teach(sectionDepthMaterial, false, false);
    for (const p of passes) teach(p.material, p.normals, false);
  }
  bind(ui: PlayerUi) { this.ui = ui; ui.engine = this; }

  /** Take up a scene's motion: its meshes as the app built them. */
  attach(scene: MicroScene, meshes: OrganMesh[], withUi = true) {
    this.detach();
    const m = scene.motion;
    if (!m) return;
    for (const x of meshes) { this.meshes.set(x.userData.organ.name, x); this.meshes.set(x.userData.organ.id, x); }
    const wrong = checkMotion(m, meshes.map((x) => ({ id: x.userData.organ.id, name: x.userData.organ.name, geometry: x.geometry })));
    if (wrong.length) { console.warn(`motion of ${scene.key}:`, wrong.join('; ')); this.meshes.clear(); return; }
    this.scene = scene; this.motion = m;
    const per = m.units?.per ?? 1, org = m.units?.origin ?? [0, 0, 0];
    const P = (p: Vec3, out = new THREE.Vector3()) => out.set(p[0] * per + org[0], p[1] * per + org[1], p[2] * per + org[2]);
    const keep = (mesh: OrganMesh): Kept => { let k = this.kept.find((x) => x.mesh === mesh); if (!k) this.kept.push(k = { mesh, position: mesh.position.clone(), quaternion: mesh.quaternion.clone(), scale: mesh.scale.clone(), color: mesh.material.color.clone(), emissive: mesh.material.emissive.clone(), culled: mesh.frustumCulled }); return k; };
    /** a slot of the shader for a mesh, limited to a box */
    const slot = (mesh: OrganMesh, kind: number, within?: [Vec3, Vec3]) => {
      const s = this.slots++, c = mesh.userData.centre, k = s * 4;
      keep(mesh); mesh.frustumCulled = false;                         // (its vertices may leave the box it was built in)
      teach(mesh.material, true, true);
      for (let a = 0; a < 3; a++) U.uMoId.value[k + a] = Math.round(THREE.MathUtils.clamp((c.getComponent(a) - CENTRE_LO.getComponent(a)) / CENTRE_SPAN, 0, 1) * 65535) / 65535;
      U.uMoId.value[k + 3] = organHash(mesh.userData.organ.id) / 255;
      const lo = within ? P(within[0]) : _v.set(-1e9, -1e9, -1e9).clone(), hi = within ? P(within[1]) : _v.set(1e9, 1e9, 1e9).clone();
      U.uMoLo.value.set([Math.min(lo.x, hi.x), Math.min(lo.y, hi.y), Math.min(lo.z, hi.z), kind], k);
      U.uMoHi.value.set([Math.max(lo.x, hi.x), Math.max(lo.y, hi.y), Math.max(lo.z, hi.z), m.loop ? 1 : 0], k);
      for (const u of [U.uMoA, U.uMoB, U.uMoC, U.uMoD, U.uMoE, U.uMoF]) u.value.fill(0, k, k + 4);
      return s;
    };
    const row = (r: number, values: (k: number) => [number, number, number, number]) => { for (let k = 0; k < W; k++) curveData.set(values(k / (W - 1)), (r * W + k) * 4); };
    const mid = (mesh: OrganMesh, within?: [Vec3, Vec3]) => (within ? P(within[0]).add(P(within[1])).multiplyScalar(0.5) : (mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox!)).getCenter(new THREE.Vector3()));
    const unit = (v: Vec3 | undefined, fallback: Vec3) => new THREE.Vector3(...(v ?? fallback)).normalize();
    const tracks = tracksOf(m, (p) => this.meshes.get(p)?.geometry);
    for (const tr of tracks) {
      if (tr.kind === 'keys') this.keys.push(this.compileKeys(tr, P, per, keep, slot, mid));
      else if (tr.kind === 'deform') {
        const mesh = this.meshes.get(tr.part)!, kind = { radial: 1, shift: 2, bend: 3, colour: 4 }[tr.mode], s = slot(mesh, kind, tr.within), k = s * 4;
        const o = P(tr.origin), ax = unit(tr.axis, [0, 1, 0]), len = (tr.length ?? 0) * per, dir = unit(tr.dir, [0, 0, 1]);
        const amount = tr.mode === 'colour' ? tr.glow ?? 0 : (tr.amount ?? 1) * (tr.mode === 'shift' ? per : 1);
        U.uMoA.value.set([o.x, o.y, o.z, amount], k);
        U.uMoB.value.set([ax.x, ax.y, ax.z, len > 0 ? 1 / len : 0], k);
        U.uMoC.value.set([dir.x, dir.y, dir.z, tr.grow ? 1 : 0], k);
        U.uMoD.value.set([s * 2, Array.isArray(tr.delay) ? s * 2 + 1 : -1, typeof tr.delay === 'number' ? tr.delay : 0, 0], k);
        U.uMoE.value[k] = tr.about === 'point' ? 1 : 0;
        if (tr.mode === 'colour') { const c = tr.colors!, n = c.length; row(s * 2, (x) => { const f = x * (n - 1), i = Math.min(n - 2, Math.floor(f)), e = f - i; return [0, 1, 2, 3].map((a) => c[i][a] + (c[i + 1][a] - c[i][a]) * e) as [number, number, number, number]; }); }
        else row(s * 2, (x) => [read(tr.curve!, x), 0, 0, 0]);
        if (Array.isArray(tr.delay)) { const d = tr.delay as Curve; row(s * 2 + 1, (x) => [read(d, x), 0, 0, 0]); }
      } else if (tr.kind === 'flow') this.flowRuns.push(this.compileFlow(tr, P, per));
      else if (tr.kind === 'swap') { const n = tr.parts.length; this.swaps.push({ meshes: tr.parts.map((p) => this.meshes.get(p)!), at: tr.at ?? tr.parts.map((_, i) => i / n), now: -1 }); }
      else if (tr.kind === 'trace') this.trace = tr;
    }
    curveTex.needsUpdate = true;
    U.uMoN.value = this.slots;
    this.t = 0; this.phase = 0; this.playing = false; this.speed = 1; this.follow = false;
    if (withUi) this.ui?.open(m, this.trace, this.flowRuns.map((f) => ({ name: f.name, colors: f.colors })));
    this.apply();
  }

  private compileKeys(tr: KeysTrack, P: (p: Vec3, out?: THREE.Vector3) => THREE.Vector3, per: number, keep: (m: OrganMesh) => Kept, slot: (m: OrganMesh, kind: number, within?: [Vec3, Vec3]) => number, mid: (m: OrganMesh, within?: [Vec3, Vec3]) => THREE.Vector3): KeyRun {
    const mesh = this.meshes.get(tr.part)!, base = keep(mesh);
    const chan = <T>(pick: (k: KeysTrack['keys'][number]) => T | undefined): Chan<T> | null => {
      const c: Chan<T> = { at: [], v: [], ease: [] };
      for (const k of tr.keys) { const v = pick(k); if (v !== undefined) { c.at.push(k.at); c.v.push(v); c.ease.push(k.ease ?? 'smooth'); } }
      return c.at.length ? c : null;
    };
    const show = chan((k) => k.show), a = tr.within ? P(tr.within[0]) : null, b = tr.within ? P(tr.within[1]) : null;
    return {
      lo: a && b ? a.clone().min(b) : null, hi: a && b ? a.clone().max(b) : null, nq: new THREE.Quaternion(), ns: new THREE.Vector3(1, 1, 1), np: new THREE.Vector3(),
      mesh, base, slot: tr.within ? slot(mesh, 0, tr.within) : -1, pivot: tr.pivot ? P(tr.pivot) : mid(mesh, tr.within), glow: tr.glow ?? 0, shown: true,
      pos: chan((k) => (k.pos ? new THREE.Vector3(...k.pos).multiplyScalar(per) : undefined)),
      rot: chan((k) => (k.quat ? new THREE.Quaternion(...k.quat).normalize() : k.rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...k.rot)) : undefined)),
      scale: chan((k) => (k.scale === undefined ? undefined : typeof k.scale === 'number' ? new THREE.Vector3(k.scale, k.scale, k.scale) : new THREE.Vector3(...k.scale))),
      col: chan((k) => (k.color ? new THREE.Vector3(...k.color) : undefined)),
      tint: chan((k) => (k.color || k.tint !== undefined ? k.tint ?? 1 : undefined)),
      show: show ? { at: show.at, v: show.v } : null,
    };
  }

  private compileFlow(tr: FlowTrack, P: (p: Vec3, out?: THREE.Vector3) => THREE.Vector3, per: number): FlowRun {
    const paths = tr.paths.map((src) => {
      const pts = Array.isArray(src) ? src.map((p) => P(p)) : centreLine(this.meshes.get(src.part)!.geometry, src.axis, src.n).map((p) => new THREE.Vector3(...p));   // (a part's own line is already in metres)
      const p = new Float32Array(pts.length * 3), cum = new Float32Array(pts.length);
      pts.forEach((q, i) => { q.toArray(p, i * 3); cum[i] = i ? cum[i - 1] + q.distanceTo(pts[i - 1]) : 0; });
      return { p, cum };
    });
    const n = tr.count, mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(ball, mat, n);
    mesh.name = `flow: ${tr.name}`; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.raycast = () => {};                                          // never tapped, never in the way of a label's line of sight
    let seed = 7 + n * 31 + tr.name.length; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // when each ball leaves (or where in the stream it rides), in an order unrelated to which path it takes; and how far to the side of the path it keeps
    const order = new Float32Array(n), off = new Float32Array(n * 3), idx = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    for (let i = 0; i < n; i++) { order[idx[i]] = (i + 0.5) / n; const a = rand() * Math.PI * 2, z = rand() * 2 - 1, r = Math.sqrt(1 - z * z) * Math.cbrt(rand()) * (tr.spread ?? 0) * per; off[i * 3] = Math.cos(a) * r; off[i * 3 + 1] = Math.sin(a) * r; off[i * 3 + 2] = z * Math.cbrt(rand()) * (tr.spread ?? 0) * per; }
    let travel: Float32Array | null = null;
    if (tr.speed) {                                                   // the speed curve added up, so that the place of a ball is a function of t alone
      travel = new Float32Array(W); let sum = 0;
      for (let k = 1; k < W; k++) { sum += (Math.max(0, read(tr.speed, (k - 1) / (W - 1))) + Math.max(0, read(tr.speed, k / (W - 1)))) / 2; travel[k] = sum; }
      for (let k = 1; k < W; k++) travel[k] /= sum || 1;
    }
    this.host.root().add(mesh); this.flows.push(mesh);
    return { mesh, n, paths, order, off, travel, laps: tr.laps ?? 1, emit: tr.emit ?? null, life: tr.life ?? 0.2, hold: tr.hold ?? -1, radius: tr.radius * per, colors: Float32Array.from(tr.colors.flat()), bright: tr.brightness ?? 1.3, name: tr.name };
  }

  /** Let the scene go: everything is put back as it was built. */
  detach() {
    if (!this.scene && !this.kept.length && !this.flows.length) return;
    for (const k of this.kept) { k.mesh.position.copy(k.position); k.mesh.quaternion.copy(k.quaternion); k.mesh.scale.copy(k.scale); k.mesh.material.color.copy(k.color); k.mesh.material.emissive.copy(k.emissive); k.mesh.frustumCulled = k.culled; }
    for (const k of this.keys) if (!k.shown) this.host.show(k.mesh, true);
    for (const s of this.swaps) for (const m of s.meshes) this.host.show(m, true);
    for (const f of this.flowRuns) { f.mesh.removeFromParent(); (f.mesh.material as THREE.Material).dispose(); f.mesh.dispose(); }
    this.kept = []; this.keys = []; this.flowRuns = []; this.swaps = []; this.flows.length = 0; this.meshes.clear();
    this.slots = 0; U.uMoN.value = 0; U.uMoT.value = 0;
    this.scene = null; this.motion = null; this.trace = null; this.playing = false; this.t = 0; this.phase = 0;
    this.ui?.close();
    this.host.changed();
  }

  /** Where a point of a mesh (as built, in the mesh's own space) is now, if it lies in a keyed piece: for the labels,
   *  which must follow what the shader moves. False if that piece is not drawn at this moment. */
  carry(mesh: OrganMesh, p: THREE.Vector3): boolean {
    for (const k of this.keys) {
      if (k.slot < 0 || k.mesh !== mesh || p.x < k.lo!.x || p.y < k.lo!.y || p.z < k.lo!.z || p.x > k.hi!.x || p.y > k.hi!.y || p.z > k.hi!.z) continue;
      if (!k.shown) return false;
      p.sub(k.pivot).multiply(k.ns).applyQuaternion(k.nq).add(k.pivot).add(k.np);
      return true;
    }
    return true;
  }
  /** a point given in the motion's units, in metres */
  private place(p: Vec3) { const per = this.motion?.units?.per ?? 1, o = this.motion?.units?.origin ?? [0, 0, 0]; return new THREE.Vector3(p[0] * per + o[0], p[1] * per + o[1], p[2] * per + o[2]); }
  set(t: number) { if (!this.motion) return; this.t = Math.min(1, Math.max(0, t)); this.apply(); }
  play() {
    if (!this.motion || this.playing) return;
    if (this.t >= 1) this.t = 0;
    this.playing = true; this.follow = true; this.last = 0;
    this.ui?.playing(true); this.host.changed();
  }
  pause() { if (!this.playing) return; this.playing = false; this.ui?.playing(false); }
  /** to the start of a phase (and the view with it, where the phase says where to look) */
  step(i: number) {
    if (!this.motion) return;
    const n = this.motion.phases.length, k = Math.min(n - 1, Math.max(0, i));
    this.follow = true; this.phase = -1;
    this.set(Math.min(1, this.motion.phases[k].at + 1e-4));
  }
  state() { return { key: this.scene?.key ?? null, t: this.t, playing: this.playing, phase: this.motion ? this.motion.phases[this.phase]?.name ?? null : null, kind: this.motion?.kind ?? null, speed: this.speed, frames: this.frames }; }

  /** Called for every frame the app draws. While playing, moves t on by the time that has passed; says whether another frame is wanted. */
  tick(now: number): boolean {
    if (!this.playing || !this.motion) return false;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now; this.frames++;
    let t = this.t + (dt * this.speed) / this.motion.shown;
    if (t >= 1) { if (this.motion.loop) t -= Math.floor(t); else { t = 1; this.playing = false; this.ui?.playing(false); } }
    this.t = t; this.apply();
    return this.playing;
  }

  /** The picture at t. Nothing is made here: every vector and array it writes was set aside when the scene was taken up. */
  private apply() {
    const m = this.motion; if (!m) return;
    const t = this.t;
    U.uMoT.value = t;
    for (const k of this.keys) {
      let on = true;
      if (k.show) for (let i = 0; i < k.show.at.length; i++) if (t >= k.show.at[i]) on = k.show.v[i];
      if (k.pos) { seg(k.pos, t); _v.copy(k.pos.v[_i]).lerp(k.pos.v[_j], _e); } else _v.set(0, 0, 0);
      if (k.rot) { seg(k.rot, t); _q.copy(k.rot.v[_i]).slerp(k.rot.v[_j], _e); } else _q.identity();
      if (k.scale) { seg(k.scale, t); _s.copy(k.scale.v[_i]).lerp(k.scale.v[_j], _e); } else _s.copy(ONE);
      let tint = 0;
      if (k.col) { seg(k.col, t); _c.copy(k.col.v[_i]).lerp(k.col.v[_j], _e); seg(k.tint!, t); tint = k.tint!.v[_i] + (k.tint!.v[_j] - k.tint!.v[_i]) * _e; }
      if (k.slot < 0) {
        const o = k.mesh, kept = k.base;
        // turned and scaled about the pivot: p' = pivot + q·(s·(p − pivot)) + move
        o.quaternion.copy(_q); o.scale.copy(_s);
        o.position.copy(k.pivot).multiply(_s).applyQuaternion(_q).negate().add(k.pivot).add(_v);
        if (k.col) { const mat = o.material; mat.color.copy(kept.color); mat.color.r += (_c.x - mat.color.r) * tint; mat.color.g += (_c.y - mat.color.g) * tint; mat.color.b += (_c.z - mat.color.b) * tint; mat.emissive.setRGB(_c.x * tint * k.glow, _c.y * tint * k.glow, _c.z * tint * k.glow); }
        if (on !== k.shown) { k.shown = on; this.host.show(o, on); }
      } else {
        const i = k.slot * 4;
        if (!on) _s.set(0, 0, 0);                                     // a hidden piece: drawn into a single point
        k.nq.copy(_q); k.ns.copy(_s); k.np.copy(_v); k.shown = on;
        U.uMoA.value[i] = k.pivot.x; U.uMoA.value[i + 1] = k.pivot.y; U.uMoA.value[i + 2] = k.pivot.z;
        U.uMoC.value[i] = _q.x; U.uMoC.value[i + 1] = _q.y; U.uMoC.value[i + 2] = _q.z; U.uMoC.value[i + 3] = _q.w;
        U.uMoD.value[i] = _v.x; U.uMoD.value[i + 1] = _v.y; U.uMoD.value[i + 2] = _v.z;
        U.uMoE.value[i] = _s.x; U.uMoE.value[i + 1] = _s.y; U.uMoE.value[i + 2] = _s.z; U.uMoE.value[i + 3] = k.glow;
        U.uMoF.value[i] = _c.x; U.uMoF.value[i + 1] = _c.y; U.uMoF.value[i + 2] = _c.z; U.uMoF.value[i + 3] = k.col ? tint : 0;
      }
    }
    for (const s of this.swaps) {
      let now = 0; for (let i = 0; i < s.at.length; i++) if (t >= s.at[i]) now = i;
      if (now !== s.now) { s.now = now; for (let i = 0; i < s.meshes.length; i++) this.host.show(s.meshes[i], i === now); }
    }
    for (const f of this.flowRuns) this.flow(f, t);
    const ph = phaseAt(m, t);
    if (ph !== this.phase) {
      this.phase = ph;
      const p = m.phases[ph];
      if ((p.look || p.frame) && this.follow) this.host.look((p.look ?? []).map((x) => this.meshes.get(x)!).filter(Boolean), p.frame ? new THREE.Box3().setFromPoints([this.place(p.frame[0]), this.place(p.frame[1])]) : null, p.from ?? null);
    }
    this.ui?.show(t, ph);
    this.host.changed();
  }

  private flow(f: FlowRun, t: number) {
    const M = f.mesh.instanceMatrix.array as Float32Array, C = f.mesh.instanceColor!.array as Float32Array, nc = f.colors.length / 3;
    const adv = f.travel ? f.travel[Math.min(W - 1, Math.floor(t * (W - 1)))] + (f.travel[Math.min(W - 1, Math.floor(t * (W - 1)) + 1)] - f.travel[Math.min(W - 1, Math.floor(t * (W - 1)))]) * (t * (W - 1) - Math.floor(t * (W - 1))) : t;
    for (let i = 0; i < f.n; i++) {
      let s: number, size = f.radius, wide = 1;
      if (f.emit) {
        s = (t - (f.emit[0] + (f.emit[1] - f.emit[0]) * f.order[i])) / f.life;
        if (s < 0) size = 0;
        else if (s > 1) { if (f.hold >= 0 && t < f.hold) s = 1; else size = 0; }
        else size *= Math.min(1, s * 8, (1 - s) * 8 + (f.hold >= 0 ? 1 : 0));
        wide = Math.min(1, Math.max(0, s) * 3);
      } else { s = f.order[i] + f.laps * adv; s -= Math.floor(s); size *= Math.min(1, s * 12, (1 - s) * 12); }
      const path = f.paths[i % f.paths.length], cum = path.cum, last = cum.length - 1, d = Math.min(1, Math.max(0, s)) * cum[last];
      let k = 0; while (k < last - 1 && cum[k + 1] < d) k++;
      const e = cum[k + 1] > cum[k] ? (d - cum[k]) / (cum[k + 1] - cum[k]) : 0, p = path.p, a = k * 3, b = a + 3, o = i * 16;
      M[o] = size; M[o + 1] = 0; M[o + 2] = 0; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = size; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = 0; M[o + 9] = 0; M[o + 10] = size; M[o + 11] = 0;
      M[o + 12] = p[a] + (p[b] - p[a]) * e + f.off[i * 3] * wide; M[o + 13] = p[a + 1] + (p[b + 1] - p[a + 1]) * e + f.off[i * 3 + 1] * wide; M[o + 14] = p[a + 2] + (p[b + 2] - p[a + 2]) * e + f.off[i * 3 + 2] * wide; M[o + 15] = 1;
      const cf = Math.min(1, Math.max(0, s)) * (nc - 1), ci = Math.min(Math.max(0, nc - 2), Math.floor(cf)), ce = nc > 1 ? cf - ci : 0, c0 = ci * 3, c1 = Math.min(nc - 1, ci + 1) * 3;
      C[i * 3] = (f.colors[c0] + (f.colors[c1] - f.colors[c0]) * ce) * f.bright; C[i * 3 + 1] = (f.colors[c0 + 1] + (f.colors[c1 + 1] - f.colors[c0 + 1]) * ce) * f.bright; C[i * 3 + 2] = (f.colors[c0 + 2] + (f.colors[c1 + 2] - f.colors[c0 + 2]) * ce) * f.bright;
    }
    f.mesh.instanceMatrix.needsUpdate = true; f.mesh.instanceColor!.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the player in the sheet
const SPEEDS = [1, 0.5, 0.25];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const ICON = { play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>', pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/></svg>' };

export class PlayerUi {
  engine!: MotionEngine;
  private motion: Motion | null = null; private trace: TraceTrack | null = null;
  private play: HTMLButtonElement; private scrub: HTMLInputElement; private speed: HTMLButtonElement;
  private kind: HTMLElement; private name: HTMLElement; private count: HTMLElement; private text: HTMLElement; private scale: HTMLElement; private note: HTMLElement; private list: HTMLElement; private legend: HTMLElement;
  private graph: HTMLElement; private canvas: HTMLCanvasElement; private dots: HTMLElement[] = []; private cursor: HTMLElement; private title: HTMLElement;
  private shownPhase = -1; private shownScrub = -1; private box = { x: 0, y: 0, w: 1, h: 1 };

  constructor(private el: HTMLElement) {
    el.innerHTML = `<div class="pl-row"><button class="pl-play" aria-label="Play">${ICON.play}</button><button class="pl-step" data-step="-1" aria-label="Previous phase">‹</button><input class="pl-scrub" type="range" min="0" max="1000" step="1" value="0" aria-label="Moment in the sequence" /><button class="pl-step" data-step="1" aria-label="Next phase">›</button><button class="pl-speed" aria-label="Speed">1×</button></div>
      <div class="pl-phase"><span class="pl-kind"></span><b class="pl-name"></b><span class="pl-count"></span></div>
      <p class="pl-text"></p>
      <div class="pl-graph" hidden><div class="pl-title"></div><div class="pl-plot"><canvas></canvas><i class="pl-cursor"></i></div></div>
      <p class="pl-scale"></p>
      <div class="pl-legend"></div>
      <div class="pl-list"></div>
      <p class="pl-note"></p>`;
    const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
    this.play = q('.pl-play'); this.scrub = q('.pl-scrub'); this.speed = q('.pl-speed'); this.kind = q('.pl-kind'); this.name = q('.pl-name'); this.count = q('.pl-count'); this.text = q('.pl-text');
    this.scale = q('.pl-scale'); this.note = q('.pl-note'); this.list = q('.pl-list'); this.legend = q('.pl-legend'); this.graph = q('.pl-graph'); this.canvas = q('canvas'); this.cursor = q('.pl-cursor'); this.title = q('.pl-title');
    this.play.onclick = () => (this.engine.playing ? this.engine.pause() : this.engine.play());
    this.scrub.oninput = () => { this.engine.pause(); this.engine.follow = false; this.shownScrub = +this.scrub.value; this.engine.set(+this.scrub.value / 1000); };
    this.speed.onclick = () => { const s = SPEEDS[(SPEEDS.indexOf(this.engine.speed) + 1) % SPEEDS.length]; this.engine.speed = s; this.speed.textContent = `${s}×`; };
    for (const b of el.querySelectorAll<HTMLButtonElement>('.pl-step')) b.onclick = () => { this.engine.pause(); const at = this.motion!.phases[this.engine.phase].at; this.engine.step(+b.dataset.step! < 0 && this.engine.t - at > 0.02 ? this.engine.phase : this.engine.phase + +b.dataset.step!); };
    new ResizeObserver(() => { if (this.trace && !this.el.hidden) { this.draw(); this.show(this.engine.t, this.engine.phase, true); } }).observe(this.graph);
  }

  open(m: Motion, trace: TraceTrack | null, flows: { name: string; colors: Float32Array }[]) {
    this.motion = m; this.trace = trace; this.shownPhase = -1; this.shownScrub = -1;
    this.el.hidden = false;
    this.kind.textContent = KIND_LABEL[m.kind]; this.kind.title = KIND_MEANS[m.kind]; this.kind.dataset.kind = m.kind;
    this.scale.textContent = `${timeScale(m)} ${KIND_MEANS[m.kind]}`;
    this.note.textContent = m.note;
    this.speed.textContent = '1×';
    this.list.innerHTML = m.phases.map((p, i) => `<button data-i="${i}"><i>${i + 1}</i>${esc(p.name)}</button>`).join('');
    for (const b of this.list.querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => { this.engine.pause(); this.engine.step(+b.dataset.i!); };
    const css = (c: Float32Array, k: number) => `rgb(${[0, 1, 2].map((a) => Math.round(255 * Math.min(1, Math.max(0, c[k * 3 + a])) ** (1 / 2.2))).join(',')})`;
    const seen = new Set<string>();
    this.legend.innerHTML = [...flows.filter((f) => !seen.has(f.name) && seen.add(f.name)).map((f) => `<span><i style="background:linear-gradient(90deg, ${css(f.colors, 0)}, ${css(f.colors, f.colors.length / 3 - 1)})"></i>${esc(f.name)}</span>`),
      ...(trace && trace.series.length > 1 ? trace.series.map((s) => `<span><i class="line" style="background:${esc(s.color)}"></i>${esc(s.name)}</span>`) : [])].join('');
    this.legend.hidden = !this.legend.innerHTML;
    this.graph.hidden = !trace;
    for (const d of this.dots) d.remove();
    this.dots = [];
    if (trace) {
      this.title.textContent = `${trace.title} · ${trace.y.label}${trace.y.unit ? ` (${trace.y.unit})` : ''} against ${trace.x.label.toLowerCase()}${trace.x.unit ? ` (${trace.x.unit})` : ''}`;
      for (const s of trace.series) { const d = document.createElement('i'); d.className = 'pl-dot'; d.style.background = s.color; this.canvas.parentElement!.appendChild(d); this.dots.push(d); }
      this.cursor.hidden = trace.series.some((s) => s.xs);
      this.draw();
    }
    this.playing(false);
  }
  close() { this.motion = null; this.trace = null; this.el.hidden = true; }
  playing(on: boolean) { this.play.innerHTML = on ? ICON.pause : ICON.play; this.play.setAttribute('aria-label', on ? 'Pause' : 'Play'); this.play.classList.toggle('on', on); }

  /** the graph itself: drawn when the scene is opened and when the sheet changes width, not for every frame */
  private draw() {
    const tr = this.trace!, plot = this.canvas.parentElement!, w = plot.clientWidth, h = plot.clientHeight;
    if (w < 40 || h < 30) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), g = this.canvas.getContext('2d')!;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const b = this.box = { x: 34, y: 6, w: w - 34 - 8, h: h - 6 - 16 };
    const X = (v: number) => b.x + ((v - tr.x.min) / (tr.x.max - tr.x.min)) * b.w, Y = (v: number) => b.y + (1 - (v - tr.y.min) / (tr.y.max - tr.y.min)) * b.h;
    g.font = '10px system-ui, sans-serif'; g.lineWidth = 1;
    g.strokeStyle = '#3a4049'; g.strokeRect(b.x + 0.5, b.y + 0.5, b.w, b.h);
    g.fillStyle = '#9aa0a8'; g.textAlign = 'right'; g.textBaseline = 'middle';
    const clear = (v: number) => !(tr.marks ?? []).some((mk) => Math.abs(Y(mk.y) - Y(v)) < 13);      // (a level with a dashed line has its own number)
    if (clear(tr.y.max)) g.fillText(String(tr.y.max), b.x - 4, b.y + 4);
    if (clear(tr.y.min)) g.fillText(String(tr.y.min), b.x - 4, b.y + b.h - 4);
    g.textBaseline = 'top'; g.textAlign = 'left'; g.fillText(String(tr.x.min), b.x, b.y + b.h + 3);
    g.textAlign = 'right'; g.fillText(`${tr.x.max} ${tr.x.unit}`, b.x + b.w, b.y + b.h + 3);
    for (const mk of tr.marks ?? []) {
      const y = Math.round(Y(mk.y)) + 0.5;
      g.setLineDash([3, 3]); g.strokeStyle = '#4a505a'; g.beginPath(); g.moveTo(b.x, y); g.lineTo(b.x + b.w, y); g.stroke(); g.setLineDash([]);
      g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = '#9aa0a8'; g.fillText(String(mk.y), b.x - 4, y);
      g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText(mk.label, b.x + b.w - 3, y - 1);
    }
    for (const s of tr.series) {
      const n = s.values.length;
      g.strokeStyle = s.color; g.lineWidth = 1.6; g.lineJoin = 'round'; g.beginPath();
      for (let k = 0; k < n; k++) { const x = X(s.xs ? s.xs[k] : tr.x.min + (k / (n - 1)) * (tr.x.max - tr.x.min)), y = Y(s.values[k]); if (k) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
  }

  /** what follows t: the scrubber, the caption when the phase changes, the dot on the graph */
  show(t: number, phase: number, force = false) {
    const m = this.motion; if (!m) return;
    const v = Math.round(t * 1000);
    if (v !== this.shownScrub) { this.shownScrub = v; this.scrub.value = String(v); }
    if (phase !== this.shownPhase || force) {
      this.shownPhase = phase;
      const p = m.phases[phase];
      this.name.textContent = p.name; this.count.textContent = `${phase + 1} of ${m.phases.length}`; this.text.textContent = p.text;
      this.list.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === phase));
    }
    const tr = this.trace;
    if (tr) {
      const b = this.box;
      for (let i = 0; i < tr.series.length; i++) {
        const s = tr.series[i], xv = s.xs ? read(s.xs, t) : tr.x.min + t * (tr.x.max - tr.x.min), yv = read(s.values, t);
        const x = b.x + ((xv - tr.x.min) / (tr.x.max - tr.x.min)) * b.w, y = b.y + (1 - (yv - tr.y.min) / (tr.y.max - tr.y.min)) * b.h;
        this.dots[i].style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        if (!i && !s.xs) this.cursor.style.transform = `translateX(${x.toFixed(1)}px)`;
      }
    }
  }
}

/** the reading of a motion's trace at t, for tests and for the quiz */
export const traceAt = (tr: TraceTrack, t: number) => tr.series.map((s) => read(s.values, t));
export type { DeformTrack };
