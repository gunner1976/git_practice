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
 *
 * The same engine moves the body (bodymotion/): there a track names structures by reference, its numbers are in the
 * body's frame whatever frame each mesh keeps its vertices in, whole bones are turned by `rigid` tracks (no slot), and
 * soft tissue follows a `field`: a lattice of displacements over a box of space, one slot for everything in the box.
 */
import * as THREE from 'three';
import type { OrganMesh } from './loader';
import { CENTRE_LO, CENTRE_SPAN, N_CLASS, classId, organHash, sectionDepthMaterial, sssMaskMaterial } from './materials';
import { KIND_LABEL, KIND_MEANS, MAX_FIELDS, MAX_HINGES, MAX_LIMBS, MAX_SLOTS, at as read, centreLine, checkMotion, phaseAt, timeScale, tracksOf, type Curve, type DeformTrack, type Ease, type FieldTrack, type FlowTrack, type KeysTrack, type LimbsTrack, type Motion, type Moving, type Readout, type ReadoutTrack, type RigidTrack, type TraceTrack, type Vec3 } from './motionspec';
import { StreamRun } from './stream';
import { setWet } from './wetlook';
import { VectorRun } from './vector';

// ---------------------------------------------------------------- the shader side
/** samples in a row of the curve texture; each slot has two rows: its curve (or colours), and its delay along the axis
 *  (for a field: which tissue classes it moves, one sample a class) */
const W = 128;
/** two more rows after the slots': the organs a field leaves alone (those a rigid track moves whole), each by the middle of its box and its hash; and, by hash (two hashes to a sample), whether any such organ has it, so that most vertices need not read the list */
const SPARE_ROW = MAX_SLOTS * 2;
/** and the rows of a limbs track: one for each limb's numbers (see compileLimbs), then one for each hinge's angle over the cycle */
const LIMB_ROW = MAX_SLOTS * 2 + 2, HINGE_ROW = LIMB_ROW + MAX_LIMBS;
/** and a second row of the organs left alone (the first holds W of them): the bones of four limbs are some 120 organs */
const SPARE2_ROW = HINGE_ROW + MAX_LIMBS * MAX_HINGES;
/** and the skin that belongs to an arm (its named regions: where the hand lies against the hip, nothing else tells them apart), with its own row of hashes */
const ARMSKIN_ROW = SPARE2_ROW + 1;
/** and the structures round the armpit (Limb.folds): a row of organs, a row of their hashes, a row of how each follows the arm */
const FOLD_ROW = ARMSKIN_ROW + 2;
/** and the skin that belongs to a leg (its named regions: the thigh's goes with its leg right up to the midline, as the movement rig's `legShare`), with its own row of hashes */
const LEGSKIN_ROW = FOLD_ROW + 3;
/** and a second row of the structures round the armpit and of how each follows (the first holds W: with the attachment sites near the arms, two arms may list more); and a second row of the legs' skin (both legs' regions, outer and inner surfaces, are some 120) */
const FOLD2_ROW = LEGSKIN_ROW + 2, LEGSKIN2_ROW = FOLD2_ROW + 2, ROWS = LEGSKIN2_ROW + 1;
const FOLD_MODES = { insertion: 1, ribs: 2, 'blade+arm': 3, blade: 4, cord: 5, girdle: 6 } as const;
/** The skin of a thigh belongs to its leg right up to the midline and this far past it (metres), where the two thighs meet: the movement rig's number (motion.ts, hipW with legShare). Drawn */
const LEG_OWN_PAST_MIDLINE = 0.03;
/** the bones of the free arm, whose attachment sites follow the arm as what lies on them does */
const ARM_BONES_OF_SITES = /^(Humerus|Radius|Ulna|.*(carpal|phalanx|Scaphoid|Lunate|Triquetrum|Pisiform|Trapezium|Trapezoid|Capitate|Hamate).*)$/;
/** What lies between the thighs and belongs to neither (the perineum and its skin, the genitals, the anus) is shared out
 *  between the two legs across the midline, eased from this far on the other side to this far on the leg's own, metres. Drawn:
 *  wide enough that one hip flexed 100 degrees shears nothing more than four times its length (the movement rig eases over
 *  -5 to 25 mm, which the player used until now: the perineum stretched 10 to 16 times in the squat) */
const LEG_MIDLINE_DRAWN = { from: -0.06, to: 0.09 };
/** An organ is the arm's (by where its middle lies) only within this distance inwards of the line of the arm's bones, metres: the
 *  arm's inner surface, which "lies within 45 mm of the axis all the way down", the chest wall "no closer than 65 mm" (the
 *  movement rig's measurements, motion.ts). Further in, it is the trunk's, which does not follow the arm */
const ARM_CORE = 0.045;
/**
 * The smooth share of the shoulder's turn across the armpit: for what crosses the joint from the shoulder blade (the cuff,
 * teres minor, the deltoid: Limb.folds 'blade+arm') and for the skin of the trunk round it: all of it within `near` of the
 * humerus's line (from the joint to the elbow), eased to none at `far`, and from 40 mm above the joint, eased in to 75 mm
 * below it (as the arm's own skin); the skin is eased out again between `from` and `to` metres down the humerus (the side
 * of the chest stays where it is). Drawn: wide enough that the most a raised arm turns the shoulder (some 120 degrees past
 * the blade's share) stretches no edge of a mesh to more than four times its length at rest
 */
const AXILLA_DRAWN = { muscle: { near: 0.05, far: 0.15 }, skin: { near: 0.05, far: 0.22, from: 0.06, to: 0.26 } };
const curveData = new Float32Array(W * ROWS * 4);
const curveTex = new THREE.DataTexture(curveData, W, ROWS, THREE.RGBAFormat, THREE.FloatType);
curveTex.minFilter = curveTex.magFilter = THREE.NearestFilter; curveTex.generateMipmaps = false;
const arr = () => new Float32Array(MAX_SLOTS * 4);
/** a field's lattice is a small 3D texture of half floats (which every WebGL 2 device can read between the points of); with no field, one empty point */
function lattice(data: Uint16Array, nx: number, ny: number, nz: number) {
  const t = new THREE.Data3DTexture(data, nx, ny, nz);
  t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
const fieldNone = lattice(new Uint16Array(4), 1, 1, 1);
/** One set of uniforms for every material. A slot is one deform track or one keyed piece of a part:
 *  Id: the middle of the organ's box (as its `ocentre` attribute stores it) and its hash. Lo, Hi: the box it is limited to; Lo.w: what it does
 *  (0 keyed piece, 1 radial, 2 shift, 3 bend, 4 colour); Hi.w: 1 if its curve repeats, and 2 more if its numbers are in the body's frame.
 *  A: origin or pivot, amount. B: axis, 1 / length.
 *  C: a keyed piece's turn (quaternion), or dir and whether it grows along the axis. D: a keyed piece's move, or curve row, delay row, delay.
 *  E: a keyed piece's scale and glow, or whether a radial one is about a point. F: a keyed piece's colour and how much.
 *  A field (Id.w below zero: it belongs to no one organ): Lo, Hi its box; A: 1 / the box's size, amount; B, C: where in its texture a place
 *  in the box is read (scale, offset); D: curve row, class row, nothing, which of the field textures. Where it has a finer lattice in part
 *  of its box (packed in the same texture, after the other along x): E: that box's corner and where along x its block begins; F: 1 / its
 *  size and its points along x; B.w, C.w: its points along y and z (F.w 0: none). */
const U = {
  uMoN: { value: 0 }, uMoLimbs: { value: 0 }, uMoArmSkin: { value: 0 }, uMoLegSkin: { value: 0 }, uMoFold: { value: 0 }, uMoRootQ: { value: new THREE.Vector4(0, 0, 0, 1) }, uMoRootT: { value: new THREE.Vector3() }, uMoT: { value: 0 }, uMoTex: { value: curveTex }, uMoF0: { value: fieldNone }, uMoF1: { value: fieldNone }, uMoSpare: { value: 0 },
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
/** A limbs track: how much a place (in the body's frame) belongs to a leg or an arm, as the movement rig (motion.ts) weighs it.
 *  A leg: below the oblique plane of the groin, on its own side of the midline (shared across it). An arm: within reach of
 *  the line of its bones at that height (generous outwards, tight inwards, where the chest wall, the hip and the thigh are). */
const GLSL_LIMBS = /* glsl */`
  // is this vertex's organ one that a rigid or limbs track moves whole? (looked up only for the few whose hash is on the list)
  bool moSparedOrgan() {
    if (uMoSpare <= 0 || texelFetch(uMoTex, ivec2(int(organ.y * 255.0 + 0.5) / 2, ${SPARE_ROW + 1}), 0).r < 0.5) return false;
    for (int j = 0; j < ${2 * W}; j++) { if (j >= uMoSpare) break; vec4 sp = texelFetch(uMoTex, j < ${W} ? ivec2(j, ${SPARE_ROW}) : ivec2(j - ${W}, ${SPARE2_ROW}), 0); if (abs(organ.y - sp.w) < 0.002 && all(lessThan(abs(ocentre - sp.xyz), vec3(0.000005)))) return true; }
    return false;
  }
  bool moArmSkin() {
    if (uMoArmSkin <= 0 || texelFetch(uMoTex, ivec2(int(organ.y * 255.0 + 0.5) / 2, ${ARMSKIN_ROW + 1}), 0).r < 0.5) return false;
    for (int j = 0; j < ${W}; j++) { if (j >= uMoArmSkin) break; vec4 sp = texelFetch(uMoTex, ivec2(j, ${ARMSKIN_ROW}), 0); if (abs(organ.y - sp.w) < 0.002 && all(lessThan(abs(ocentre - sp.xyz), vec3(0.000005)))) return true; }
    return false;
  }
  bool moLegSkin() {
    if (uMoLegSkin <= 0 || texelFetch(uMoTex, ivec2(int(organ.y * 255.0 + 0.5) / 2, ${LEGSKIN_ROW + 1}), 0).r < 0.5) return false;
    for (int j = 0; j < ${2 * W}; j++) { if (j >= uMoLegSkin) break; vec4 sp = texelFetch(uMoTex, j < ${W} ? ivec2(j, ${LEGSKIN_ROW}) : ivec2(j - ${W}, ${LEGSKIN2_ROW}), 0); if (abs(organ.y - sp.w) < 0.002 && all(lessThan(abs(ocentre - sp.xyz), vec3(0.000005)))) return true; }
    return false;
  }
  // how this vertex's organ follows an arm at the armpit, if it is listed (Limb.folds): mode, side's sign, reach, on the blade
  vec4 moFold() {
    if (uMoFold <= 0 || texelFetch(uMoTex, ivec2(int(organ.y * 255.0 + 0.5) / 2, ${FOLD_ROW + 1}), 0).r < 0.5) return vec4(0.0);
    for (int j = 0; j < ${2 * W}; j++) { if (j >= uMoFold) break; ivec2 at = j < ${W} ? ivec2(j, ${FOLD_ROW}) : ivec2(j - ${W}, ${FOLD2_ROW}); vec4 sp = texelFetch(uMoTex, at, 0); if (abs(organ.y - sp.w) < 0.002 && all(lessThan(abs(ocentre - sp.xyz), vec3(0.000005)))) return texelFetch(uMoTex, at + ivec2(0, j < ${W} ? 2 : 1), 0); }
    return vec4(0.0);
  }
  vec4 moLm(int L, int i) { return texelFetch(uMoTex, ivec2(i, ${LIMB_ROW} + L), 0); }
  // how: 0, where an organ's middle lies (which part of the body it is in); 1, the leg's own (its skin, and the organs of the
  // leg on its side: right up to the midline, where the two thighs meet, and 30 mm past it); 2, anything else, shared out
  // between the legs across the midline (LEG_MIDLINE_DRAWN)
  float moLegW(int L, vec3 p, float s, int how) {
    vec4 a = moLm(L, 1), b = moLm(L, 2);
    float lo = how == 1 ? -${LEG_OWN_PAST_MIDLINE} : how == 2 ? ${LEG_MIDLINE_DRAWN.from} : -0.005;
    if (p.x * s < lo || p.y > a.y + 0.12) return 0.0;
    return smoothstep(a.w, b.w, dot(p - a.xyz, b.xyz)) * (how == 1 ? 1.0 : how == 2 ? smoothstep(${LEG_MIDLINE_DRAWN.from}, ${LEG_MIDLINE_DRAWN.to}, p.x * s) : smoothstep(-0.005, 0.025, p.x * s));
  }
  // own: the arm's own skin (all of it is the arm's, down its length); otherwise what lies within its reach, and below the
  // armpit only what is part of the arm (\`below\`: 0 lets whatever is in reach follow only near the shoulder)
  float moArmW(int L, vec3 p, float s, bool own, bool below, float core) {
    vec4 sh = moLm(L, 1), el = moLm(L, 2), wr = moLm(L, 3), tp = moLm(L, 4), e = moLm(L, 5);
    if (own) return p.x * s < 0.02 || p.y > sh.y + 0.09 ? 0.0 : smoothstep(-0.04, 0.075, dot(p - sh.xyz, normalize(el.xyz - sh.xyz)));
    if (p.x * s < 0.06 || p.y > sh.y + 0.09 || p.y < tp.y - 0.05 || (!below && sh.y - p.y > 0.16)) return 0.0;
    vec3 a = wr.xyz, b = tp.xyz; float inner = wr.w, band = 0.018;
    if (p.y > el.y) { a = sh.xyz; b = el.xyz; } else if (p.y > wr.y) { a = el.xyz; b = wr.xyz; }
    if (p.y > el.y + 0.05) { inner = sh.w; band = 0.012; } else if (p.y > wr.y) { inner = el.w; band = 0.009; }
    if (core > 0.0) inner = min(inner, core);
    float t = clamp((a.y - p.y) / (a.y - b.y), -0.4, 1.2);
    float dx = (p.x - mix(a.x, b.x, t)) * s, dz = p.z - mix(a.z, b.z, t);
    float within = dx >= 0.0 ? 1.0 - smoothstep(e.x, e.x + 0.025, dx) : 1.0 - smoothstep(inner, inner + band, -dx);
    return within * (1.0 - smoothstep(e.y, e.y + 0.02, abs(dz))) * smoothstep(-0.04, 0.075, dot(p - sh.xyz, normalize(el.xyz - sh.xyz))) * (below ? 1.0 : 1.0 - smoothstep(0.10, 0.16, sh.y - p.y));
  }
  // the share of the shoulder's turn across the armpit (AXILLA_DRAWN): by the distance from the arm's line (no cut at the midline: the skin of the back reaches it), and for the skin by how far down it
  float moAxW(int L, vec3 p, float s, float near, float far, bool skin) {
    vec3 sh = moLm(L, 1).xyz, el = moLm(L, 2).xyz, wr = moLm(L, 3).xyz, hd = normalize(el - sh), fd = normalize(wr - el);
    float u = dot(p - sh, hd), d = min(distance(p, sh + hd * clamp(u, 0.0, distance(el, sh))), distance(p, el + fd * clamp(dot(p - el, fd), 0.0, distance(wr, el))));
    float w = 1.0 - smoothstep(near, far, d);
    return w * smoothstep(-0.04, 0.075, u) * (skin ? 1.0 - smoothstep(${AXILLA_DRAWN.skin.from}, ${AXILLA_DRAWN.skin.to}, u) : 1.0);
  }
  // an arm's shoulder blade region (if it has one): behind its plane, outwards of the midline, between two heights
  float moGirdleW(int L, vec3 p, float s) {
    vec4 f = moLm(L, 43); if (f.x < 0.5) return 0.0;
    vec4 a = moLm(L, 40), b = moLm(L, 41), c = moLm(L, 42);
    return smoothstep(a.w, b.w, dot(p - a.xyz, b.xyz)) * smoothstep(c.x, c.x + c.y, p.x * s) * smoothstep(c.z - c.y, c.z, p.y) * (1.0 - smoothstep(c.w, c.w + c.y, p.y));
  }
  // a part (the head and neck, the lower jaw): past its plane, within a width of its point side to side below a height, between heights
  float moPartW(int L, vec3 p) {
    vec4 a = moLm(L, 1), b = moLm(L, 2), c = moLm(L, 3);
    float lat = max(1.0 - smoothstep(c.x, c.x + c.y, abs(p.x - a.x)), smoothstep(c.z - c.y, c.z, p.y));
    return smoothstep(a.w, b.w, dot(p - a.xyz, b.xyz)) * lat * smoothstep(c.w - c.y, c.w, p.y);
  }`;
const pars = (vs: string, colour: boolean) => /* glsl */`
  ${vs.includes('attribute vec2 organ') ? '' : 'attribute vec2 organ;'} ${vs.includes('attribute vec3 ocentre') ? '' : 'attribute vec3 ocentre;'}
  uniform int uMoN; uniform int uMoLimbs; uniform int uMoArmSkin; uniform int uMoLegSkin; uniform int uMoFold; uniform vec4 uMoRootQ; uniform vec3 uMoRootT; uniform int uMoSpare; uniform float uMoT; uniform highp sampler2D uMoTex; uniform highp sampler3D uMoF0; uniform highp sampler3D uMoF1;
  uniform vec4 uMoId[${MAX_SLOTS}]; uniform vec4 uMoLo[${MAX_SLOTS}]; uniform vec4 uMoHi[${MAX_SLOTS}]; uniform vec4 uMoA[${MAX_SLOTS}]; uniform vec4 uMoB[${MAX_SLOTS}];
  uniform vec4 uMoC[${MAX_SLOTS}]; uniform vec4 uMoD[${MAX_SLOTS}]; uniform vec4 uMoE[${MAX_SLOTS}]; uniform vec4 uMoF[${MAX_SLOTS}];
  ${colour ? 'flat varying vec4 vMoK; flat varying vec2 vMoFd; varying vec2 vMoU; varying vec4 vMoCol;' : ''}
  vec3 moRot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  vec4 moQmul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
  // a share t of a turn (the same axis, t times the angle)
  vec4 moQpow(vec4 q, float t) { if (q.w < 0.0) q = -q; float a = acos(clamp(q.w, -1.0, 1.0)), s = sin(a); return s < 1e-5 ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(q.xyz / s * sin(a * t), cos(a * t)); }
  ${GLSL_READ}
  ${GLSL_LIMBS}
`;
const body = (normals: boolean, colour: boolean) => /* glsl */`
  vec3 moPos = position, moField = vec3(0.0);
  float moSpared = -1.0;
  ${normals ? 'vec3 moNrm = normal;' : ''}
  ${colour ? 'vMoK = vec4(-1.0, -1.0, 0.0, 0.0); vMoFd = vec2(2.0, 3.0); vMoU = vec2(0.0); vMoCol = vec4(0.0);' : ''}
  if (uMoN > 0 || uMoLimbs > 0) {
    vec3 moW = (modelMatrix * vec4(position, 1.0)).xyz;                 // where the vertex was built, in the frame the meshes hang in
    moW = moRot(vec4(-uMoRootQ.xyz, uMoRootQ.w), moW - uMoRootT);       // (less the lift and turn of the whole body by a limbs track: its numbers are in the body as it stands)
    for (int i = 0; i < ${MAX_SLOTS}; i++) {
      if (i >= uMoN) break;
      vec4 id = uMoId[i];
      if (id.w < 0.0) {                                                 // a field: whatever lies in its box, of the classes it moves
        if (moSpared > 0.5) continue;
        vec3 ff = (moW - uMoLo[i].xyz) * uMoA[i].xyz;
        if (any(lessThan(ff, vec3(0.0))) || any(greaterThan(ff, vec3(1.0)))) continue;
        if (texelFetch(uMoTex, ivec2(int(organ.x * 255.0 + 0.5), int(uMoD[i].y + 0.5)), 0).r < 0.5) continue;
        if (moSpared < -0.5) {                                          // (a part that a rigid track moves whole is carried by that alone: asked once for a vertex)
          moSpared = moSparedOrgan() ? 1.0 : 0.0;
          if (moSpared > 0.5) continue;
        }
        vec3 fq = ff * uMoB[i].xyz + uMoC[i].xyz;
        if (uMoF[i].w > 0.5) {                                          // (inside its finer lattice's box: read from that block instead)
          vec3 f2 = (moW - uMoE[i].xyz) * uMoF[i].xyz;
          if (all(greaterThanEqual(f2, vec3(0.0))) && all(lessThanEqual(f2, vec3(1.0)))) fq = (vec3(uMoE[i].w + 0.5, 0.5, 0.5) + f2 * (vec3(uMoF[i].w, uMoB[i].w, uMoC[i].w) - 1.0)) / vec3(uMoD[i].w < 0.5 ? textureSize(uMoF0, 0) : textureSize(uMoF1, 0));
        }
        moField += (uMoD[i].w < 0.5 ? textureLod(uMoF0, fq, 0.0).xyz : textureLod(uMoF1, fq, 0.0).xyz) * (uMoA[i].w * moCurve(uMoD[i].x, uMoT, uMoHi[i].w).r);
        continue;
      }
      if (abs(organ.y - id.w) > 0.002 || any(greaterThan(abs(ocentre - id.xyz), vec3(0.000005)))) continue;
      bool ws = uMoHi[i].w > 1.5;                                       // its numbers are in the body's frame: worked there, and brought back
      float lp = ws ? uMoHi[i].w - 2.0 : uMoHi[i].w;
      vec3 p0 = ws ? moW : position;
      if (any(lessThan(p0, uMoLo[i].xyz)) || any(greaterThan(p0, uMoHi[i].xyz))) continue;
      if (ws) { moPos = (modelMatrix * vec4(moPos, 1.0)).xyz; ${normals ? 'moNrm = normalize(mat3(modelMatrix) * moNrm);' : ''} }
      int kind = int(uMoLo[i].w + 0.5);
      vec3 o = uMoA[i].xyz;
      if (kind == 0) {
        moPos = o + moRot(uMoC[i], (moPos - o) * uMoE[i].xyz) + uMoD[i].xyz;
        ${normals ? 'moNrm = moRot(uMoC[i], moNrm);' : ''}
        ${colour ? 'vMoCol = uMoF[i]; vMoU.y = uMoE[i].w;' : ''}
      } else {
        float u = clamp((kind == 4 && uMoE[i].x > 0.5 ? length(p0 - o) : dot(p0 - o, uMoB[i].xyz)) * uMoB[i].w, 0.0, 1.0);   // (a colour about a point: u is the distance from it)
        if (kind == 4) {
          ${colour ? 'vMoK = vec4(uMoD[i].xyz, lp); vMoU = vec2(u, uMoA[i].w); vMoFd = uMoE[i].z > uMoE[i].y ? uMoE[i].yz : vec2(2.0, 3.0);' : ''}
        } else {
          float v = uMoA[i].w * moCurve(uMoD[i].x, uMoT - moDelay(uMoD[i].y, u) - uMoD[i].z * u, lp).r;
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
      if (ws) { moPos = (inverse(modelMatrix) * vec4(moPos, 1.0)).xyz; ${normals ? 'moNrm = normalize(inverse(mat3(modelMatrix)) * moNrm);' : ''} }
    }
    if (moField != vec3(0.0)) moPos += inverse(mat3(modelMatrix)) * moRot(uMoRootQ, moField);   // (the fields' moves, in the frame the meshes hang in, brought into the mesh's own)
    if (uMoLimbs > 0) {                                                 // limbs: soft tissue turned at the joints (bones are moved whole, by their meshes' places)
      int cls = int(organ.x * 255.0 + 0.5);
      // (a bone is moved whole, by its mesh; so is the articular cartilage that is part of the same organ: looked up for cartilage only, the list being long)
      if (cls == ${classId('cartilage')} && moSpared < -0.5) moSpared = moSparedOrgan() ? 1.0 : 0.0;
      if (cls != ${classId('bone')} && moSpared < 0.5) {
        bool hair = cls == ${classId('hair')};                          // (hair hangs from the head, which only a part carries)
        // the skin is one continuous surface, weighed point by point; anything else belongs to the part of the body its
        // middle lies in (a muscle of the thigh does not follow the hand that hangs beside it; nor a sheet of fascia)
        bool cont = cls == ${classId('skin')} || cls == ${classId('skin_in')};
        vec3 oc = ocentre * ${CENTRE_SPAN.toFixed(1)} + vec3(${CENTRE_LO.x.toFixed(1)}, ${CENTRE_LO.y.toFixed(1)}, ${CENTRE_LO.z.toFixed(1)});
        // (the skin: an arm's own regions go with the arm and not the leg; the rest of the skin follows an arm only near the shoulder)
        bool own = cont && moArmSkin(), legOwn = cont && !own && moLegSkin();
        int zone = 0; float armHere = 0.0;
        for (int L = 0; L < ${MAX_LIMBS}; L++) {
          if (L >= uMoLimbs) break;
          vec4 h = moLm(L, 0);
          if (h.x < 0.5 || h.x > 1.5) continue;
          if (own) armHere = max(armHere, moArmW(L, moW, h.w, true, true, 0.0)); else if (!cont && moArmW(L, oc, h.w, false, true, ${ARM_CORE}) > 0.5) zone = 1;
        }
        if (!cont && zone == 0) for (int L = 0; L < ${MAX_LIMBS}; L++) { if (L >= uMoLimbs) break; vec4 h = moLm(L, 0); if (h.x < 0.5 && (moLegW(L, oc, h.w, 0) > 0.5 || moLegW(L, oc * vec3(-1.0, 1.0, 1.0), h.w, 0) > 0.5)) zone = 2; }   // (in either leg, the one that moves or its fellow: the body taken as symmetric)
        vec3 q = moW + moField;                                         // (a field's move, made at rest, is carried round with the limb)
        ${normals ? 'vec3 qn = normalize(moRot(vec4(-uMoRootQ.xyz, uMoRootQ.w), mat3(modelMatrix) * moNrm));' : ''}
        float armAcc = 0.0;                                             // (what an arm carries, a part of the same track leaves to it: the arm's chain begins with the part's hinges)
        vec4 fo = hair || cont ? vec4(0.0) : moFold();                  // (a structure of the armpit with a rule of its own: Limb.folds)
        for (int L = 0; L < ${MAX_LIMBS}; L++) {
          if (L >= uMoLimbs) break;
          vec4 h = moLm(L, 0);
          int n = int(h.y + 0.5);
          float m = 0.0, g = 0.0;
          // the structures round the armpit, each by its own rule (only for the arm on its own side)
          int fm = h.x > 0.5 && h.x < 1.5 && fo.x > 0.5 && abs(fo.y - h.w) < 0.5 ? int(fo.x + 0.5) : 0;
          if (h.x > 1.5) m = moPartW(L, moW) * (1.0 - armAcc);
          else if (hair) m = 0.0;
          // (an arm: the skin shares its turn smoothly across the armpit, and what crosses the joint (the folds) goes by its own rule; the rest of the
          // trunk, the thorax and what it holds, never follows the arm, only the shoulder blade's region if that turns: Limb.folds 'girdle')
          else if (h.x > 0.5) {
            if (cont && !own) m = moAxW(L, moW, h.w, ${AXILLA_DRAWN.skin.near}, ${AXILLA_DRAWN.skin.far}, true);
            else if (fm == 3) m = moAxW(L, moW, h.w, ${AXILLA_DRAWN.muscle.near}, ${AXILLA_DRAWN.muscle.far}, false);
            else if (cont || zone == 1) m = moArmW(L, moW, h.w, own, zone == 1, 0.0);
            else if (zone == 0 && fm != 0 && fm != 6) m = moArmW(L, moW, h.w, false, false, 0.0);
            if (cont || zone == 1 || fm != 0) g = moGirdleW(L, moW, h.w);
            if (fm == 2) m = 0.0;                                         // (what stays on the ribs leaves all of the trunk's turn to the trunk)
            armAcc = max(armAcc, m);
          }
          // (a leg: its own skin and organs go with it, never with the other leg; what is no one leg's is shared between them)
          else if (cont || zone != 1) { bool mine = legOwn || zone == 2; m = mine && oc.x * h.w <= 0.0 ? 0.0 : moLegW(L, moW, h.w, mine ? 1 : 2) * (1.0 - armHere); }
          float blade = moLm(L, 43).x;                                   // (1 if this arm turns its shoulder blade)
          if (fm == 2) continue;                                          // the serratus stays on the ribs
          if (fm == 4) { m = 0.0; g = blade; }                            // pectoralis minor: with the blade alone
          if (fm == 3) g = blade;                                         // on the blade, and the arm's by where it lies
          if (fm == 1) { m = 0.0; if (fo.w > 0.5) g = blade; }            // the insertions: drawn after the humerus below
          vec3 shc = moLm(L, 1).xyz, hd = normalize(moLm(L, 2).xyz - shc);
          if (fm == 5) m = smoothstep(-0.02, 0.06, dot(moW - shc, hd));   // the cords: the arm's by how far down the humerus
          // (an insertion's share: 1 at the humerus's line between 30 and 100 mm down it, easing to 0 at its reach)
          float fi = 0.0;
          if (fm == 1) { vec3 sa = shc + hd * 0.03, sb = shc + hd * 0.10; float u = clamp(dot(moW - sa, sb - sa) / dot(sb - sa, sb - sa), 0.0, 1.0); fi = 1.0 - smoothstep(0.03, fo.z, distance(moW, sa + (sb - sa) * u)); }
          if (m <= 0.0 && g <= 0.0 && fi <= 0.0) continue;
          // An arm's hinges at the shoulder joint (those centred on it, after any it inherits from the trunk) are taken
          // together, as the movement rig takes the shoulder (motion.ts, the folds of the armpit): what belongs to the arm
          // only in part turns by its share about its own anchor on the humerus (the point of the humerus's line at its
          // level, at most 100 mm down) and is carried by that anchor's move as far; what lies on the trunk (the pectoral
          // and back muscles round the armpit, off the shoulder blade) is not turned at all, only drawn after its anchor. Whole-arm tissue moves
          // exactly as before.
          bool armL = h.x > 0.5 && h.x < 1.5, trunkZ = fm == 1 || (fm == 0 && armL && !cont && zone == 0);
          int inh = armL ? int(moLm(L, 7).x + 0.5) : 0;
          vec4 Qs = vec4(0.0, 0.0, 0.0, 1.0); float ws = 0.0;
          for (int k = ${MAX_HINGES - 1}; k >= 0; k--) {                // the farthest joint first, each by its weight at rest: forward kinematics in the rest frame
            if (k >= n) continue;
            vec4 c = moLm(L, 8 + 3 * k), x = moLm(L, 9 + 3 * k);
            bool sk = armL && k >= inh && distance(c.xyz, shc) < 0.0005;
            if (trunkZ && !sk && k > inh) continue;                     // (trunk tissue follows the shoulder only, and only near it)
            vec4 al = moLm(L, 10 + 3 * k);
            float w = moW.y > al.w ? 0.0 : k > 0 ? m * smoothstep(c.w, x.w, dot(moW - c.xyz, al.xyz)) : max(m, g);   // (and nothing above the hinge's cap, if it has one: Hinge.below)
            if (sk) {
              float af = 0.5 * moCurve(float(${HINGE_ROW} + L * ${MAX_HINGES} + k), uMoT, h.z).r;
              Qs = moQmul(vec4(x.xyz * sin(af), cos(af)), Qs); ws = max(ws, w);
              if (k == 0 || k - 1 < inh || distance(moLm(L, 8 + 3 * (k - 1)).xyz, shc) >= 0.0005) {
                if (ws > 0.0 || fi > 0.0) {
                  vec3 A = shc + hd * clamp(dot(moW - shc, hd), 0.0, 0.10), A1 = shc + moRot(Qs, A - shc);
                  if (fm == 1) q += fi * (A1 - A);
                  else if (trunkZ && g < 0.5) q += ws * (1.0 - smoothstep(${FOLD_NEAR_DRAWN[0]}, ${FOLD_NEAR_DRAWN[1]}, distance(moW, A))) * (A1 - A);   // (only near the humerus, where pectoralis, latissimus and teres insert: the serratus on the ribs stays; on the shoulder blade, the cuff and teres turn with the arm as the arm's own tissue does)
                  else { vec4 Qp = moQpow(Qs, ws); q = A + ws * (A1 - A) + moRot(Qp, q - A); ${normals ? 'qn = moRot(Qp, qn);' : ''} }
                }
                Qs = vec4(0.0, 0.0, 0.0, 1.0); ws = 0.0;
              }
              continue;
            }
            if (w <= 0.0) continue;
            float an = 0.5 * w * moCurve(float(${HINGE_ROW} + L * ${MAX_HINGES} + k), uMoT, h.z).r;
            vec4 rq = vec4(x.xyz * sin(an), cos(an));
            q = c.xyz + moRot(rq, q - c.xyz);
            ${normals ? 'qn = moRot(rq, qn);' : ''}
          }
        }
        if (q != moW + moField) { moPos += inverse(mat3(modelMatrix)) * moRot(uMoRootQ, q - moW - moField); ${normals ? 'moNrm = normalize(inverse(mat3(modelMatrix)) * moRot(uMoRootQ, qn));' : ''} }
        // The occlusion baked into the vertex colours is that of the rest pose: tissue deep in the armpit or behind a knee is
        // dark there, and stays dark when a limb uncovers it (the dark-red shards under a raised arm). Where a limb has moved
        // the tissue, it is let go as the movement rig lets it go while posed (materials.ts, uPosed: 0.7 of the way to none).
        #ifdef USE_COLOR_ALPHA
        vColor.a = mix(vColor.a, 1.0, 0.7 * smoothstep(0.005, 0.03, length(q - moW - moField)));
        #endif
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
  return (fs.slice(0, main.index) + `uniform float uMoT; uniform highp sampler2D uMoTex; flat varying vec4 vMoK; flat varying vec2 vMoFd; varying vec2 vMoU; varying vec4 vMoCol; vec3 moGlow = vec3(0.0);\n${GLSL_READ}\n` + fs.slice(main.index))
    .replace('#include <roughnessmap_fragment>', `
      if (vMoK.x > -0.5) { vec4 mc = moCurve(vMoK.x, uMoT - moDelay(vMoK.y, vMoU.x) - vMoK.z * vMoU.x, vMoK.w); mc.a *= 1.0 - smoothstep(vMoFd.x, vMoFd.y, vMoU.x); diffuseColor.rgb = mix(diffuseColor.rgb, mc.rgb, mc.a); moGlow = mc.rgb * mc.a * vMoU.y; }
      else if (vMoCol.a > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, vMoCol.rgb, vMoCol.a); moGlow = vMoCol.rgb * vMoCol.a * vMoU.y; }
      #include <roughnessmap_fragment>`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += moGlow;')
    // a see-through skin drawn as glass keeps little of its own colour: a colour laid on it (the redness of an inflamed
    // patch, bodymotion/immune.ts) is laid over the glass instead, and makes it less see-through there
    .replace('#include <opaque_fragment>', fs.includes('uGlass > 0.5') ? `
      if (uGlass > 0.5 && moGlow != vec3(0.0)) { float ga = clamp(max(moGlow.r, max(moGlow.g, moGlow.b)), 0.0, 1.0); outgoingLight = mix(outgoingLight, moGlow / max(ga, 1e-3), 0.85 * ga); diffuseColor.a = max(diffuseColor.a, 0.75 * ga); }
      #include <opaque_fragment>` : '#include <opaque_fragment>');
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
  /** raise (+) or lower the whole body by this much, metres (a limbs track's `lift`; 0 puts it back) */
  lift?(y: number): void;
  /** the whole body turned by q and then moved by v, in the frame it hangs in (a limbs track's `turn`, `sway` and `lift`;
   *  the identity and nothing put it back). Used instead of `lift` where the host has it */
  turn?(q: THREE.Quaternion, v: THREE.Vector3): void;
}
/** How a motion is taken up, where it is not a microscopic scene's. */
export interface AttachOpts {
  /** on the body: the meshes a reference names (an organ may be several meshes, a reference several organs). A track
   *  that names nothing that is loaded is left out, not an error */
  find?: (ref: string) => OrganMesh[];
  /** the tracks' numbers are in the frame the meshes hang in (the body's, in metres), whatever frame each mesh keeps its own vertices in */
  world?: boolean;
  /** this motion is one of several states of the same thing: their names, which this is, and what choosing another does (a row of numbered chips) */
  states?: { names: string[]; now: number; pick: (i: number) => void };
  /** the moment to begin at, and whether to go on playing (a motion taken up again after what is loaded has changed) */
  t?: number; playing?: boolean;
  /** only its graphs and numbers are shown, not its controls or its captions (a quiz question about it) */
  bare?: boolean;
}
interface Chan<T> { at: number[]; v: T[]; ease: Ease[] }
interface KeyRun { mesh: OrganMesh; base: Kept; slot: number; /** a keyed piece: its box, and where it is now (turn, scale, move, drawn or not) */ lo: THREE.Vector3 | null; hi: THREE.Vector3 | null; nq: THREE.Quaternion; ns: THREE.Vector3; np: THREE.Vector3; pivot: THREE.Vector3; pos: Chan<THREE.Vector3> | null; rot: Chan<THREE.Quaternion> | null; scale: Chan<THREE.Vector3> | null; col: Chan<THREE.Vector3> | null; tint: Chan<number> | null; show: { at: number[]; v: boolean[] } | null; glow: number; shown: boolean }
interface FlowRun { mesh: THREE.InstancedMesh; n: number; paths: { p: Float32Array; cum: Float32Array }[]; order: Float32Array; off: Float32Array; travel: Float32Array | null; laps: number; emit: [number, number] | null; life: number; hold: number; radius: number; colors: Float32Array; bright: number; name: string }
interface SwapRun { meshes: OrganMesh[]; at: number[]; now: number }
interface RigidRun { base: Kept[]; pivot: THREE.Vector3; axis: THREE.Vector3; angle: number; shift: THREE.Vector3 | null; curve: Curve }
/** a limbs track as taken up: each limb's hinges (centre, axis, curve, and what each carries), its bones by depth, and how it tells what belongs to it */
interface LimbRun { kind: 'leg' | 'arm' | 'part'; s: number; inherit: number; hinges: { c: THREE.Vector3; axis: THREE.Vector3; curve: Curve; along: THREE.Vector3; from: number; to: number; below: number }[]; bones: { base: Kept; depth: number; turn?: { c: THREE.Vector3; axis: THREE.Vector3; curve: Curve; shift?: [Curve, Curve, Curve]; per: number } }[]; p: Float32Array; girdle: boolean }
interface FieldRun { lo: THREE.Vector3; size: THREE.Vector3; dims: [number, number, number]; values: Float32Array; curve: Curve; amount: number; mask: Uint8Array; tex: THREE.Data3DTexture; fine: { lo: THREE.Vector3; size: THREE.Vector3; dims: [number, number, number]; values: Float32Array } | null }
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
const _w = new THREE.Vector3(), _d = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _m3 = new THREE.Matrix3();
/** Trunk tissue at the armpit is drawn after the humerus only within this distance of its line (eased from the first to the second, metres): the tendons of pectoralis major, latissimus dorsi and teres major, not the serratus on the ribs. Drawn */
const FOLD_NEAR_DRAWN = [0.03, 0.10];
/** a hinge with no cap on the height of what it carries (Hinge.below): a height no body reaches, metres */
const NO_CAP = 1e4;
const _shc = new THREE.Vector3(), _hd = new THREE.Vector3(), _A = new THREE.Vector3(), _A1 = new THREE.Vector3(), _Qs = new THREE.Quaternion();
const _w2 = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _Q = new THREE.Quaternion(), _V = new THREE.Vector3(), _ax = new THREE.Vector3(), _mir = new THREE.Vector3();
const ball = new THREE.IcosahedronGeometry(1, 1);
/** a lattice of moves read at a place (in the lattice's own frame), between its points: added to `out` times k */
function readField(f: FieldRun | NonNullable<FieldRun['fine']>, p: THREE.Vector3, k: number, out: THREE.Vector3): void {
  if ('fine' in f && f.fine) { const g = f.fine; if (p.x >= g.lo.x && p.y >= g.lo.y && p.z >= g.lo.z && p.x <= g.lo.x + g.size.x && p.y <= g.lo.y + g.size.y && p.z <= g.lo.z + g.size.z) return readField(g, p, k, out); }
  const [nx, ny, nz] = f.dims, v = f.values;
  const gx = ((p.x - f.lo.x) / f.size.x) * (nx - 1), gy = ((p.y - f.lo.y) / f.size.y) * (ny - 1), gz = ((p.z - f.lo.z) / f.size.z) * (nz - 1);
  if (gx < 0 || gy < 0 || gz < 0 || gx > nx - 1 || gy > ny - 1 || gz > nz - 1) return;
  const ix = Math.min(nx - 2, Math.floor(gx)), iy = Math.min(ny - 2, Math.floor(gy)), iz = Math.min(nz - 2, Math.floor(gz)), fx = gx - ix, fy = gy - iy, fz = gz - iz;
  for (let c = 0; c < 8; c++) {
    const ax = c & 1, ay = (c >> 1) & 1, az = c >> 2, w = (ax ? fx : 1 - fx) * (ay ? fy : 1 - fy) * (az ? fz : 1 - fz) * k, o = (((iz + az) * ny + iy + ay) * nx + ix + ax) * 3;
    out.x += w * v[o]; out.y += w * v[o + 1]; out.z += w * v[o + 2];
  }
}

export class MotionEngine {
  scene: Moving | null = null;
  motion: Motion | null = null;
  t = 0; playing = false; speed = 1; phase = 0;
  /** frames this engine has asked for while playing: for measuring */
  frames = 0;
  /** the view follows the phases' `look` until she moves the camera herself */
  follow = false;
  /** the balls of the flows: drawn in the lit pass only (the host hides them from the passes that read solid surfaces) */
  readonly flows: THREE.Object3D[] = [];
  private meshes = new Map<string, OrganMesh>();
  private find: (ref: string) => OrganMesh[] = () => [];
  private world = false;
  private keys: KeyRun[] = []; private flowRuns: FlowRun[] = []; private swaps: SwapRun[] = []; private kept: Kept[] = []; private rigids: RigidRun[] = []; private fieldRuns: FieldRun[] = [];
  private limbRuns: LimbRun[] = []; private lift: Curve | null = null; private sway: Curve | null = null; private surge: Curve | null = null; private turnRun: { c: THREE.Vector3; axes: { axis: THREE.Vector3; curve: Curve }[] } | null = null;
  /** arrows and dots (`vector` tracks, vector.ts) */
  private vectors: VectorRun[] = []; private limbBones = new Set<string>(); private armSkin = new Map<string, OrganMesh>(); private legSkin = new Map<string, OrganMesh>(); private folds = new Map<OrganMesh, [number, number, number, number]>(); private foldOf = new Map<string, [number, number, number, number]>();
  private slots = 0; private last = 0; private spared = new Set<string>();
  /** dots along lines through the body (`stream` tracks, stream.ts) */
  private streams: StreamRun[] = [];
  /** the frame-rate governor's step (main.ts): fewer dots are drawn as it rises */
  lite = 0;
  private ui: PlayerUi | null = null;
  /** the graphs of the motion (`trace`: the first of them), and its live numbers */
  trace: TraceTrack | null = null; traces: TraceTrack[] = []; readout: ReadoutTrack | null = null;
  /** which of its states the motion is, where it is one of several */
  states: AttachOpts['states'] | null = null;

  constructor(private host: PlayerHost, passes: { material: THREE.Material; normals: boolean }[]) {
    // the passes that draw every mesh with one material: taught once, here
    teach(sssMaskMaterial, false, false); teach(sectionDepthMaterial, false, false);
    for (const p of passes) teach(p.material, p.normals, false);
  }
  bind(ui: PlayerUi) { this.ui = ui; ui.engine = this; }

  /** Take up a motion: a scene's, with its meshes as the app built them; or one of the body's (`opts`), with every mesh that is loaded. */
  attach(scene: Moving, meshes: OrganMesh[], withUi = true, opts: AttachOpts = {}) {
    this.detach();
    const m = scene.motion;
    if (!m) return;
    const body = !!opts.find;
    if (body) this.find = opts.find!;
    else {
      for (const x of meshes) { this.meshes.set(x.userData.organ.name, x); this.meshes.set(x.userData.organ.id, x); }
      this.find = (p) => { const x = this.meshes.get(p); return x ? [x] : []; };
    }
    const wrong = checkMotion(m, body ? [] : meshes.map((x) => ({ id: x.userData.organ.id, name: x.userData.organ.name, geometry: x.geometry })), body ? () => true : undefined);
    if (wrong.length) { console.warn(`motion of ${scene.key}:`, wrong.join('; ')); this.meshes.clear(); this.find = () => []; return; }
    this.scene = scene; this.motion = m; this.world = !!opts.world; this.states = opts.states ?? null;
    setWet(m.wet);
    const per = m.units?.per ?? 1, org = m.units?.origin ?? [0, 0, 0];
    const P = (p: Vec3, out = new THREE.Vector3()) => out.set(p[0] * per + org[0], p[1] * per + org[1], p[2] * per + org[2]);
    const keep = (mesh: OrganMesh): Kept => { let k = this.kept.find((x) => x.mesh === mesh); if (!k) this.kept.push(k = { mesh, position: mesh.position.clone(), quaternion: mesh.quaternion.clone(), scale: mesh.scale.clone(), color: mesh.material.color.clone(), emissive: mesh.material.emissive.clone(), culled: mesh.frustumCulled }); return k; };
    const flags = (m.loop ? 1 : 0) + (this.world ? 2 : 0);
    /** a slot of the shader for an organ (its mesh, and any more meshes it is made of), limited to a box */
    const slot = (mesh: OrganMesh, kind: number, within?: [Vec3, Vec3], also: OrganMesh[] = []) => {
      const s = this.slots++, c = mesh.userData.centre, k = s * 4;
      for (const x of [mesh, ...also]) { keep(x); x.frustumCulled = false; teach(x.material, true, true); }   // (its vertices may leave the box it was built in)
      for (let a = 0; a < 3; a++) U.uMoId.value[k + a] = Math.round(THREE.MathUtils.clamp((c.getComponent(a) - CENTRE_LO.getComponent(a)) / CENTRE_SPAN, 0, 1) * 65535) / 65535;
      U.uMoId.value[k + 3] = organHash(mesh.userData.organ.id) / 255;
      const lo = within ? P(within[0]) : _v.set(-1e9, -1e9, -1e9).clone(), hi = within ? P(within[1]) : _v.set(1e9, 1e9, 1e9).clone();
      U.uMoLo.value.set([Math.min(lo.x, hi.x), Math.min(lo.y, hi.y), Math.min(lo.z, hi.z), kind], k);
      U.uMoHi.value.set([Math.max(lo.x, hi.x), Math.max(lo.y, hi.y), Math.max(lo.z, hi.z), flags], k);
      for (const u of [U.uMoA, U.uMoB, U.uMoC, U.uMoD, U.uMoE, U.uMoF]) u.value.fill(0, k, k + 4);
      return s;
    };
    /** the meshes a track's part names, organ by organ (in a scene: the one mesh) */
    const organsOf = (part: string) => { const by = new Map<string, OrganMesh[]>(); for (const x of this.find(part)) { const l = by.get(x.userData.zid); if (l) l.push(x); else by.set(x.userData.zid, [x]); } return [...by.values()]; };
    const row = (r: number, values: (k: number) => [number, number, number, number]) => { for (let k = 0; k < W; k++) curveData.set(values(k / (W - 1)), (r * W + k) * 4); };
    const mid = (mesh: OrganMesh, within?: [Vec3, Vec3]) => (within ? P(within[0]).add(P(within[1])).multiplyScalar(0.5) : this.world ? mesh.userData.centre.clone() : (mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox!)).getCenter(new THREE.Vector3()));
    const unit = (v: Vec3 | undefined, fallback: Vec3) => new THREE.Vector3(...(v ?? fallback)).normalize();
    const tracks = tracksOf(m, (p) => this.find(p)[0]?.geometry);
    this.traces = [];
    for (const tr of tracks) {
      if (tr.kind === 'keys') {
        // a whole part: each of its meshes by its own place. A piece of one (within): in the shader, a slot for each organ
        if (tr.within) for (const l of organsOf(tr.part)) { if (this.slots < MAX_SLOTS) this.keys.push(this.compileKeys(tr, l[0], P, per, keep, slot, mid, l.slice(1))); }
        else for (const mesh of this.find(tr.part)) this.keys.push(this.compileKeys(tr, mesh, P, per, keep, slot, mid, []));
      } else if (tr.kind === 'deform') {
        for (const l of organsOf(tr.part)) {
          if (this.slots >= MAX_SLOTS) break;
          const mesh = l[0], kind = { radial: 1, shift: 2, bend: 3, colour: 4 }[tr.mode], s = slot(mesh, kind, tr.within, l.slice(1)), k = s * 4;
          const o = P(tr.origin), ax = unit(tr.axis, [0, 1, 0]), len = (tr.length ?? 0) * per, dir = unit(tr.dir, [0, 0, 1]);
          const amount = tr.mode === 'colour' ? tr.glow ?? 0 : (tr.amount ?? 1) * (tr.mode === 'shift' ? per : 1);
          U.uMoA.value.set([o.x, o.y, o.z, amount], k);
          U.uMoB.value.set([ax.x, ax.y, ax.z, len > 0 ? 1 / len : 0], k);
          U.uMoC.value.set([dir.x, dir.y, dir.z, tr.grow ? 1 : 0], k);
          U.uMoD.value.set([s * 2, Array.isArray(tr.delay) ? s * 2 + 1 : -1, typeof tr.delay === 'number' ? tr.delay : 0, 0], k);
          U.uMoE.value[k] = tr.about === 'point' ? 1 : 0;
          if (tr.mode === 'colour' && tr.fade && len > 0) { U.uMoE.value[k + 1] = (tr.fade[0] * per) / len; U.uMoE.value[k + 2] = (tr.fade[1] * per) / len; }   // (where it fades out, as shares of u)
          if (tr.mode === 'colour') { const c = tr.colors!, n = c.length; row(s * 2, (x) => { const f = x * (n - 1), i = Math.min(n - 2, Math.floor(f)), e = f - i; return [0, 1, 2, 3].map((a) => c[i][a] + (c[i + 1][a] - c[i][a]) * e) as [number, number, number, number]; }); }
          else row(s * 2, (x) => [read(tr.curve!, x), 0, 0, 0]);
          if (Array.isArray(tr.delay)) { const d = tr.delay as Curve; row(s * 2 + 1, (x) => [read(d, x), 0, 0, 0]); }
        }
      } else if (tr.kind === 'flow') this.flowRuns.push(this.compileFlow(tr, P, per));
      else if (tr.kind === 'swap') { const n = tr.parts.length; this.swaps.push({ meshes: tr.parts.map((p) => this.find(p)[0]).filter(Boolean), at: tr.at ?? tr.parts.map((_, i) => i / n), now: -1 }); }
      else if (tr.kind === 'trace') this.traces.push(tr);
      else if (tr.kind === 'readout') this.readout = tr;
      else if (tr.kind === 'rigid') this.compileRigid(tr, P, per, keep);
      else if (tr.kind === 'field') { if (this.slots < MAX_SLOTS && this.fieldRuns.length < MAX_FIELDS) this.compileField(tr, P, per, meshes, keep, row, flags & 1); }
      else if (tr.kind === 'limbs') this.compileLimbs(tr, P, per, meshes, keep, flags & 1);
      else if (tr.kind === 'stream') { const r = new StreamRun(tr, P, per, m.seconds); this.host.root().add(r.obj); this.flows.push(r.obj); this.streams.push(r); }
      else if (tr.kind === 'vector') { const r = new VectorRun(tr, P, per); this.host.root().add(r.obj); this.flows.push(r.obj); this.vectors.push(r); }
    }
    this.trace = this.traces[0] ?? null;
    // what a rigid track moves whole, a field leaves alone (a rib's own cartilage facets go with the rib, not with the field as well)
    const spared = new Map<string, OrganMesh>();
    if (this.fieldRuns.length) for (const r of this.rigids) for (const k of r.base) spared.set(k.mesh.userData.zid, k.mesh);
    for (const r of this.limbRuns) for (const b of r.bones) spared.set(b.base.mesh.userData.zid, b.base.mesh);
    let ns = 0;
    curveData.fill(0, (SPARE_ROW + 1) * W * 4, (SPARE_ROW + 2) * W * 4);
    for (const x of spared.values()) { curveData[((SPARE_ROW + 1) * W + (organHash(x.userData.organ.id) >> 1)) * 4] = 1; }
    for (const x of spared.values()) { if (ns >= 2 * W) { console.warn('motion: more organs moved whole than the shader can leave alone'); break; } const c = x.userData.centre, q = (a: number) => Math.round(THREE.MathUtils.clamp((c.getComponent(a) - CENTRE_LO.getComponent(a)) / CENTRE_SPAN, 0, 1) * 65535) / 65535; curveData.set([q(0), q(1), q(2), organHash(x.userData.organ.id) / 255], ((ns < W ? SPARE_ROW * W + ns : SPARE2_ROW * W + ns - W)) * 4); ns++; }
    U.uMoSpare.value = ns; this.spared = new Set(spared.keys());
    curveData.fill(0, ARMSKIN_ROW * W * 4, (ARMSKIN_ROW + 2) * W * 4);
    let na = 0;
    for (const x of this.armSkin.values()) {
      if (na >= W) break;
      const c = x.userData.centre, q = (a: number) => Math.round(THREE.MathUtils.clamp((c.getComponent(a) - CENTRE_LO.getComponent(a)) / CENTRE_SPAN, 0, 1) * 65535) / 65535;
      curveData.set([q(0), q(1), q(2), organHash(x.userData.organ.id) / 255], (ARMSKIN_ROW * W + na++) * 4);
      curveData[((ARMSKIN_ROW + 1) * W + (organHash(x.userData.organ.id) >> 1)) * 4] = 1;
    }
    U.uMoArmSkin.value = na;
    curveData.fill(0, LEGSKIN_ROW * W * 4, (LEGSKIN_ROW + 2) * W * 4); curveData.fill(0, LEGSKIN2_ROW * W * 4, (LEGSKIN2_ROW + 1) * W * 4);
    let nl = 0;
    for (const x of this.legSkin.values()) {
      if (nl >= 2 * W) { console.warn('motion: more regions of the legs\' skin than the list holds'); break; }
      const c = x.userData.centre, q = (a: number) => Math.round(THREE.MathUtils.clamp((c.getComponent(a) - CENTRE_LO.getComponent(a)) / CENTRE_SPAN, 0, 1) * 65535) / 65535;
      curveData.set([q(0), q(1), q(2), organHash(x.userData.organ.id) / 255], ((nl < W ? LEGSKIN_ROW * W + nl : LEGSKIN2_ROW * W + nl - W)) * 4); nl++;
      curveData[((LEGSKIN_ROW + 1) * W + (organHash(x.userData.organ.id) >> 1)) * 4] = 1;
    }
    U.uMoLegSkin.value = nl;
    curveData.fill(0, FOLD_ROW * W * 4, (FOLD_ROW + 3) * W * 4); curveData.fill(0, FOLD2_ROW * W * 4, (FOLD2_ROW + 2) * W * 4);
    let nf = 0;
    for (const [x, prm] of this.folds) {
      if (nf >= 2 * W) { console.warn('motion: more structures of the armpit than the list holds'); break; }
      const c = x.userData.centre, q = (a: number) => Math.round(THREE.MathUtils.clamp((c.getComponent(a) - CENTRE_LO.getComponent(a)) / CENTRE_SPAN, 0, 1) * 65535) / 65535;
      const at = nf < W ? FOLD_ROW * W + nf : FOLD2_ROW * W + nf - W;
      curveData.set([q(0), q(1), q(2), organHash(x.userData.organ.id) / 255], at * 4);
      curveData.set(prm, (at + (nf < W ? 2 : 1) * W) * 4);
      curveData[((FOLD_ROW + 1) * W + (organHash(x.userData.organ.id) >> 1)) * 4] = 1;
      nf++;
    }
    U.uMoFold.value = nf;
    curveTex.needsUpdate = true;
    U.uMoN.value = this.slots; U.uMoLimbs.value = this.limbRuns.length;
    this.t = Math.min(1, Math.max(0, opts.t ?? 0)); this.phase = -1; this.playing = false; this.speed = 1; this.follow = false;
    if (withUi) this.ui?.open(m, this.traces, [...this.flowRuns, ...this.streams, ...this.vectors].map((f) => ({ name: f.name, colors: f.colors })), this.readout, this.states, !!opts.bare);
    this.apply();
    if (opts.playing) this.play();
  }

  private compileKeys(tr: KeysTrack, mesh: OrganMesh, P: (p: Vec3, out?: THREE.Vector3) => THREE.Vector3, per: number, keep: (m: OrganMesh) => Kept, slot: (m: OrganMesh, kind: number, within?: [Vec3, Vec3], also?: OrganMesh[]) => number, mid: (m: OrganMesh, within?: [Vec3, Vec3]) => THREE.Vector3, also: OrganMesh[]): KeyRun {
    const base = keep(mesh);
    const chan = <T>(pick: (k: KeysTrack['keys'][number]) => T | undefined): Chan<T> | null => {
      const c: Chan<T> = { at: [], v: [], ease: [] };
      for (const k of tr.keys) { const v = pick(k); if (v !== undefined) { c.at.push(k.at); c.v.push(v); c.ease.push(k.ease ?? 'smooth'); } }
      return c.at.length ? c : null;
    };
    const show = chan((k) => k.show), a = tr.within ? P(tr.within[0]) : null, b = tr.within ? P(tr.within[1]) : null;
    return {
      lo: a && b ? a.clone().min(b) : null, hi: a && b ? a.clone().max(b) : null, nq: new THREE.Quaternion(), ns: new THREE.Vector3(1, 1, 1), np: new THREE.Vector3(),
      mesh, base, slot: tr.within ? slot(mesh, 0, tr.within, also) : -1, pivot: tr.pivot ? P(tr.pivot) : mid(mesh, tr.within), glow: tr.glow ?? 0, shown: true,
      pos: chan((k) => (k.pos ? new THREE.Vector3(...k.pos).multiplyScalar(per) : undefined)),
      rot: chan((k) => (k.quat ? new THREE.Quaternion(...k.quat).normalize() : k.rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...k.rot)) : undefined)),
      scale: chan((k) => (k.scale === undefined ? undefined : typeof k.scale === 'number' ? new THREE.Vector3(k.scale, k.scale, k.scale) : new THREE.Vector3(...k.scale))),
      col: chan((k) => (k.color ? new THREE.Vector3(...k.color) : undefined)),
      tint: chan((k) => (k.color || k.tint !== undefined ? k.tint ?? 1 : undefined)),
      show: show ? { at: show.at, v: show.v } : null,
    };
  }

  /** Whole parts turned and shifted together: their meshes' own places, as they were, are what the turn starts from. */
  private compileRigid(tr: RigidTrack, P: (p: Vec3, out?: THREE.Vector3) => THREE.Vector3, per: number, keep: (m: OrganMesh) => Kept) {
    const base: Kept[] = [];
    for (const p of tr.parts) for (const mesh of this.find(p)) { const k = keep(mesh); if (!base.includes(k)) base.push(k); }
    if (!base.length) return;
    const turn = new THREE.Vector3(...tr.turn), angle = turn.length() * (tr.amount ?? 1);
    this.rigids.push({ base, pivot: P(tr.pivot), axis: angle > 0 ? turn.normalize() : new THREE.Vector3(0, 1, 0), angle, shift: tr.shift ? new THREE.Vector3(...tr.shift).multiplyScalar(per * (tr.amount ?? 1)) : null, curve: tr.curve });
  }

  /** A field: its lattice into a texture, one slot for everything in its box, and every material that may be drawn there taught to move. */
  private compileField(tr: FieldTrack, P: (p: Vec3, out?: THREE.Vector3) => THREE.Vector3, per: number, meshes: OrganMesh[], keep: (m: OrganMesh) => Kept, row: (r: number, values: (k: number) => [number, number, number, number]) => void, loop: number) {
    const s = this.slots++, k = s * 4, a = P(tr.box[0]), b = P(tr.box[1]), lo = a.clone().min(b), size = a.clone().max(b).sub(lo), [nx, ny, nz] = tr.dims, n = nx * ny * nz, which = this.fieldRuns.length;
    // (a finer lattice over part of the box is packed into the same texture, after the other along x)
    const fd = tr.fine?.dims ?? [0, 0, 0], TW = nx + fd[0], TH = Math.max(ny, fd[1]), TD = Math.max(nz, fd[2]);
    const values = new Float32Array(n * 3), half = new Uint16Array(TW * TH * TD * 4);
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = (z * ny + y) * nx + x, t = (z * TH + y) * TW + x; for (let c = 0; c < 3; c++) { const v = tr.values[i * 3 + c] * per; values[i * 3 + c] = v; half[t * 4 + c] = THREE.DataUtils.toHalfFloat(v); } }
    let fine: FieldRun['fine'] = null;
    if (tr.fine) {
      const fa = P(tr.fine.box[0]), fb = P(tr.fine.box[1]), flo = fa.clone().min(fb), fsize = fa.clone().max(fb).sub(flo), fv = new Float32Array(fd[0] * fd[1] * fd[2] * 3);
      for (let z = 0; z < fd[2]; z++) for (let y = 0; y < fd[1]; y++) for (let x = 0; x < fd[0]; x++) { const i = (z * fd[1] + y) * fd[0] + x, t = (z * TH + y) * TW + nx + x; for (let c = 0; c < 3; c++) { const v = tr.fine.values[i * 3 + c] * per; fv[i * 3 + c] = v; half[t * 4 + c] = THREE.DataUtils.toHalfFloat(v); } }
      fine = { lo: flo, size: fsize, dims: tr.fine.dims, values: fv };
    }
    const tex = lattice(half, TW, TH, TD);
    (which ? U.uMoF1 : U.uMoF0).value = tex;
    const mask = new Uint8Array(N_CLASS).fill(tr.only ? 0 : 1);
    for (const c of tr.only ?? []) mask[classId(c)] = 1;
    for (const c of tr.except ?? []) mask[classId(c)] = 0;
    row(s * 2, (x) => [read(tr.curve, x), 0, 0, 0]);
    for (let c = 0; c < W; c++) curveData.set([c < N_CLASS ? mask[c] : 0, 0, 0, 0], ((s * 2 + 1) * W + c) * 4);
    U.uMoId.value.set([0, 0, 0, -1], k);
    U.uMoLo.value.set([lo.x, lo.y, lo.z, 5], k); U.uMoHi.value.set([lo.x + size.x, lo.y + size.y, lo.z + size.z, loop], k);
    U.uMoA.value.set([1 / size.x, 1 / size.y, 1 / size.z, tr.amount ?? 1], k);
    U.uMoB.value.set([(nx - 1) / TW, (ny - 1) / TH, (nz - 1) / TD, fine ? fd[1] : 0], k); U.uMoC.value.set([0.5 / TW, 0.5 / TH, 0.5 / TD, fine ? fd[2] : 0], k);
    U.uMoD.value.set([s * 2, s * 2 + 1, 0, which], k);
    for (const u of [U.uMoE, U.uMoF]) u.value.fill(0, k, k + 4);
    if (fine) { U.uMoE.value.set([fine.lo.x, fine.lo.y, fine.lo.z, nx], k); U.uMoF.value.set([1 / fine.size.x, 1 / fine.size.y, 1 / fine.size.z, fd[0]], k); }
    this.fieldRuns.push({ lo, size, dims: tr.dims, values, curve: tr.curve, amount: tr.amount ?? 1, mask, tex, fine });
    // what may be drawn in the box learns to move; what lies in it may leave the box it was built in
    const box = new THREE.Box3(lo, lo.clone().add(size)), one = new THREE.Box3();
    for (const x of meshes) {
      if (!mask[classId(x.material.userData.tissue)]) continue;
      teach(x.material, true, true);
      if (one.setFromCenterAndSize(x.userData.centre, _v.copy(x.userData.half).multiplyScalar(2)).intersectsBox(box)) { keep(x); x.frustumCulled = false; }
    }
  }

  /**
   * Limbs: each limb's numbers into a row of the curve texture (texel 0: leg 0 or arm 1, hinges, whether it loops, the
   * side's sign; a leg's texels 1, 2: a point of the groin's plane and where the leg begins, the way into it and where it
   * is whole; an arm's texels 1 to 4: shoulder, elbow, wrist and fingertip with the inward reach below each, texel 5: its
   * outward and forward reach; texels 8, 9, 10 and on, three to a hinge: centre and `from`, axis and `to`, `along`), each
   * hinge's angle into a row of its own; every material that may be drawn in a limb learns to move.
   */
  private compileLimbs(tr: LimbsTrack, P: (p: Vec3, out?: THREE.Vector3) => THREE.Vector3, per: number, meshes: OrganMesh[], keep: (m: OrganMesh) => Kept, loop: number) {
    const set = (r: number, i: number, v: [number, number, number, number]) => curveData.set(v, (r * W + i) * 4);
    const region = new THREE.Box3();
    tr.limbs.slice(0, MAX_LIMBS).forEach((l, L) => {
      const r = LIMB_ROW + L, s = l.side === 'l' ? 1 : -1, hinges = l.hinges.slice(0, MAX_HINGES);
      curveData.fill(0, r * W * 4, (r + 1) * W * 4);
      set(r, 0, [l.kind === 'arm' ? 1 : l.kind === 'part' ? 2 : 0, hinges.length, loop, s]);
      set(r, 7, [l.inherit ?? 0, 0, 0, 0]);
      const p = new Float32Array(28);
      if (l.kind === 'leg' && l.groin) {
        const a = P(l.groin.at), d = new THREE.Vector3(...l.groin.dir).normalize();
        set(r, 1, [a.x, a.y, a.z, l.groin.from * per]); set(r, 2, [d.x, d.y, d.z, l.groin.to * per]);
        p.set([a.x, a.y, a.z, l.groin.from * per, d.x, d.y, d.z, l.groin.to * per]);
        region.union(new THREE.Box3(new THREE.Vector3(s > 0 ? -0.03 : -1, -1, -1), new THREE.Vector3(s > 0 ? 1 : 0.03, a.y + 0.12, 1)));
      } else if (l.kind === 'part' && l.region) {
        const g = l.region, a = P(g.at), d = new THREE.Vector3(...g.dir).normalize(), above = g.above ?? 10, below = g.below ?? -10;
        set(r, 1, [a.x, a.y, a.z, g.from * per]); set(r, 2, [d.x, d.y, d.z, g.to * per]); set(r, 3, [g.half * per, g.band * per, above, below]);
        p.set([a.x, a.y, a.z, g.from * per, d.x, d.y, d.z, g.to * per, g.half * per, g.band * per, above, below]);
        const wide = Math.max(0.25, g.half + g.band);
        region.union(new THREE.Box3(new THREE.Vector3(a.x - wide, (g.below ?? a.y - 0.1) - 0.05, a.z - 0.25), new THREE.Vector3(a.x + wide, a.y + (l.reach ?? 0.45), a.z + 0.25)));   // (what lies near the plane and above it: the rest of the body keeps its culling)
      } else if (l.line && l.inner) {
        const pts = l.line.map((q) => P(q));
        pts.forEach((q, i) => { set(r, 1 + i, [q.x, q.y, q.z, i < 3 ? l.inner![i] * per : 0]); p.set([q.x, q.y, q.z, i < 3 ? l.inner![i] * per : 0], i * 4); });
        set(r, 5, [(l.outer ?? 0.1) * per, (l.depth ?? 0.075) * per, 0, 0]);
        region.union(new THREE.Box3().setFromPoints(pts).expandByScalar(0.16));
        if (l.girdle) {
          const g = l.girdle, a = P(g.at), d = new THREE.Vector3(...g.dir).normalize();
          set(r, 40, [a.x, a.y, a.z, g.from * per]); set(r, 41, [d.x, d.y, d.z, g.to * per]); set(r, 42, [g.inner * per, g.band * per, g.below, g.above]); set(r, 43, [1, 0, 0, 0]);   // (after the hinges' texels, 8 to 8 + 3 × MAX_HINGES; texel 7 holds the inherited hinge count)
          p.set([a.x, a.y, a.z, g.from * per, d.x, d.y, d.z, g.to * per, g.inner * per, g.band * per, g.below, g.above], 16);
          region.union(new THREE.Box3(new THREE.Vector3(s > 0 ? 0 : -0.3, g.below - g.band, -0.3), new THREE.Vector3(s > 0 ? 0.3 : 0, g.above + g.band, 0.3)));
        }
      }
      const run: LimbRun = { kind: l.kind, s, inherit: l.inherit ?? 0, hinges: [], bones: [], p, girdle: !!(l.girdle && l.kind === 'arm') };
      hinges.forEach((h, k) => {
        const c = P(h.centre), axis = new THREE.Vector3(...h.axis).normalize(), along = new THREE.Vector3(...(h.along ?? [0, -1, 0])).normalize(), below = h.below === undefined ? NO_CAP : P([h.centre[0], h.below, h.centre[2]]).y;
        set(r, 8 + 3 * k, [c.x, c.y, c.z, (h.from ?? 0) * per]); set(r, 9 + 3 * k, [axis.x, axis.y, axis.z, (h.to ?? 0) * per]); set(r, 10 + 3 * k, [along.x, along.y, along.z, below]);
        const hr = HINGE_ROW + L * MAX_HINGES + k;
        for (let i = 0; i < W; i++) curveData.set([read(h.curve, i / (W - 1)), 0, 0, 0], (hr * W + i) * 4);
        run.hinges.push({ c, axis, curve: h.curve, along, from: (h.from ?? 0) * per, to: (h.to ?? 0) * per, below });
      });
      // (a leg's skin is listed for both legs, so that the other's is never shared out as the perineum's is, when only one moves)
      for (const ref of l.kind === 'leg' ? (l.skin ?? []).flatMap((x) => [x, x.replace(/@([lr])$/, (_, d) => (d === 'l' ? '@r' : '@l'))]) : l.skin ?? []) for (const mesh of this.find(ref)) (l.kind === 'leg' ? this.legSkin : this.armSkin).set(mesh.userData.zid, mesh);
      if (l.kind === 'arm' && l.line) for (const f of l.folds ?? []) for (const ref of f.parts) for (const mesh of this.find(ref)) {
        // an insertion's reach: as far as the muscle's farthest point from the humerus's line near the shoulder, between 60 and 190 mm (as the movement rig's folds)
        let far = 0;
        if (f.mode === 'insertion') {
          const sh = P(l.line[0]), el = P(l.line[1]), hd = el.clone().sub(sh).normalize(), sa = sh.clone().addScaledVector(hd, 0.03), sb = sh.clone().addScaledVector(hd, 0.10), ab = sb.clone().sub(sa), pos = mesh.geometry.attributes.position;
          mesh.updateMatrix(); mesh.updateMatrixWorld(true);
          for (let i = 0; i < pos.count; i += 3) { _v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); const u = Math.min(1, Math.max(0, _w2.copy(_v).sub(sa).dot(ab) / ab.lengthSq())); far = Math.max(far, _v.distanceTo(_w2.copy(sa).addScaledVector(ab, u))); }
          far = Math.min(0.19, Math.max(0.06, far)) * per;
        }
        // (one reach for the whole muscle, its tendon's mesh with its belly's: a short mesh of its own would be drawn after the humerus over a few centimetres and torn)
        const was = this.foldOf.get(mesh.userData.zid), prm: [number, number, number, number] = [FOLD_MODES[f.mode], s, Math.max(far, was ? was[2] : 0), f.blade ? 1 : 0];
        if (was) was[2] = prm[2];
        this.folds.set(mesh, was ?? prm); this.foldOf.set(mesh.userData.zid, was ?? prm);
      }
      // The muscles' attachment sites go with their bone: those drawn on a shoulder blade that turns, with it (as 'blade' folds);
      // those on a bone of the trunk (the ribs, the clavicle, the hip and the femur by the hand) whose middles lie within the
      // arm's reach all the same (the female chest wall does) stay, as the serratus does (as 'ribs')
      if (l.kind === 'arm' && l.line) {
        const pts = l.line.map((q) => P(q)), seg = new THREE.Line3(), on = new THREE.Vector3();
        const inReach = (c: THREE.Vector3) => pts.slice(0, -1).some((a, i) => seg.set(a, pts[i + 1]).closestPointToPoint(c, true, on).distanceTo(c) < ARM_CORE + 0.025);
        for (const x of meshes) {
          const o = x.userData.organ;
          if ((o.role !== 'origin' && o.role !== 'insertion') || x.userData.centre.x * s <= 0 || ARM_BONES_OF_SITES.test(o.parents[0])) continue;   // (by where it lies: a few are named for the other side)
          const mode = o.parents[0] === 'Scapula' ? (l.girdle ? FOLD_MODES.blade : 0) : inReach(x.userData.centre) ? FOLD_MODES.ribs : 0;
          if (mode) { const prm: [number, number, number, number] = [mode, s, 0, 0]; this.folds.set(x, prm); this.foldOf.set(x.userData.zid, prm); }
        }
      }
      for (const b of l.bones) for (const ref of b.parts) for (const mesh of this.find(ref)) {
        if (run.bones.some((x) => x.base.mesh === mesh)) continue;
        run.bones.push({ base: keep(mesh), depth: Math.min(b.depth, hinges.length), turn: b.turn ? { c: P(b.turn.centre), axis: new THREE.Vector3(...b.turn.axis).normalize(), curve: b.turn.curve, shift: b.turn.shift, per } : undefined }); this.limbBones.add(mesh.userData.zid);
      }
      this.limbRuns.push(run);
    });
    this.lift = tr.lift ?? null; this.sway = tr.sway ?? null; this.surge = tr.surge ?? null;
    this.turnRun = tr.turn ? { c: P(tr.turn.centre), axes: tr.turn.axes.map((a) => ({ axis: new THREE.Vector3(...a.axis).normalize(), curve: a.curve })) } : null;
    // what may be drawn in a limb learns to move; what lies in one may leave the box it was built in
    const one = new THREE.Box3();
    for (const x of meshes) {
      if (!one.setFromCenterAndSize(x.userData.centre, _v.copy(x.userData.half).multiplyScalar(2)).intersectsBox(region)) continue;
      teach(x.material, true, true); keep(x); x.frustumCulled = false;
    }
  }
  /** Where a limbs track carries a point of the body (in the frame the meshes hang in), as the shader does it: `out` gets the move. */
  limbMove(p: THREE.Vector3, centre: THREE.Vector3, cls: number, t: number, out: THREE.Vector3, zid?: string) {
    out.set(0, 0, 0);
    const hair = cls === classId('hair');
    if (!this.limbRuns.length || cls === classId('bone') || (hair && !this.limbRuns.some((r) => r.kind === 'part'))) return out;
    const sm = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    const leg = (r: LimbRun, q: THREE.Vector3, how: 0 | 1 | 2) => {
      const a = r.p, x = q.x * r.s, M = LEG_MIDLINE_DRAWN;
      if (x < (how === 1 ? -LEG_OWN_PAST_MIDLINE : how === 2 ? M.from : -0.005) || q.y > a[1] + 0.12) return 0;
      return sm(a[3], a[7], (q.x - a[0]) * a[4] + (q.y - a[1]) * a[5] + (q.z - a[2]) * a[6]) * (how === 1 ? 1 : how === 2 ? sm(M.from, M.to, x) : sm(-0.005, 0.025, x));
    };
    const arm = (r: LimbRun, q: THREE.Vector3, own: boolean, below: boolean, core = 0) => {
      const a = r.p, sh = [a[0], a[1], a[2]], el = [a[4], a[5], a[6]], wr = [a[8], a[9], a[10]], tp = [a[12], a[13], a[14]], s = r.s;
      const hd = _d.set(el[0] - sh[0], el[1] - sh[1], el[2] - sh[2]).normalize(), down = sm(-0.04, 0.075, (q.x - sh[0]) * hd.x + (q.y - sh[1]) * hd.y + (q.z - sh[2]) * hd.z);
      if (own) return q.x * s < 0.02 || q.y > sh[1] + 0.09 ? 0 : down;
      if (q.x * s < 0.06 || q.y > sh[1] + 0.09 || q.y < tp[1] - 0.05 || (!below && sh[1] - q.y > 0.16)) return 0;
      let A = wr, B = tp, inner = a[11], band = 0.018;
      if (q.y > el[1]) { A = sh; B = el; } else if (q.y > wr[1]) { A = el; B = wr; }
      if (q.y > el[1] + 0.05) { inner = a[3]; band = 0.012; } else if (q.y > wr[1]) { inner = a[7]; band = 0.009; }
      if (core > 0) inner = Math.min(inner, core);
      const u = Math.min(1.2, Math.max(-0.4, (A[1] - q.y) / (A[1] - B[1]))), dx = (q.x - (A[0] + (B[0] - A[0]) * u)) * s, dz = q.z - (A[2] + (B[2] - A[2]) * u);
      const e = curveData.subarray(((LIMB_ROW + this.limbRuns.indexOf(r)) * W + 5) * 4), within = dx >= 0 ? 1 - sm(e[0], e[0] + 0.025, dx) : 1 - sm(inner, inner + band, -dx);
      return within * (1 - sm(e[1], e[1] + 0.02, Math.abs(dz))) * down * (below ? 1 : 1 - sm(0.10, 0.16, sh[1] - q.y));
    };
    const ax = (r: LimbRun, q: THREE.Vector3, near: number, far: number, skin: boolean) => {
      const a = r.p, seg = (o: number) => { const hd = _ax.set(a[o + 4] - a[o], a[o + 5] - a[o + 1], a[o + 6] - a[o + 2]), len = hd.length(); hd.divideScalar(len); const u = (q.x - a[o]) * hd.x + (q.y - a[o + 1]) * hd.y + (q.z - a[o + 2]) * hd.z, c = Math.min(len, Math.max(0, u)); return [u, Math.hypot(q.x - a[o] - hd.x * c, q.y - a[o + 1] - hd.y * c, q.z - a[o + 2] - hd.z * c)]; };
      const [u, d1] = seg(0), d2 = seg(4)[1], w = 1 - sm(near, far, Math.min(d1, d2));
      return w * sm(-0.04, 0.075, u) * (skin ? 1 - sm(AXILLA_DRAWN.skin.from, AXILLA_DRAWN.skin.to, u) : 1);
    };
    const part = (r: LimbRun, q: THREE.Vector3) => { const a = r.p, lat = Math.max(1 - sm(a[8], a[8] + a[9], Math.abs(q.x - a[0])), sm(a[10] - a[9], a[10], q.y)); return sm(a[3], a[7], (q.x - a[0]) * a[4] + (q.y - a[1]) * a[5] + (q.z - a[2]) * a[6]) * lat * sm(a[11] - a[9], a[11], q.y); };
    const girdle = (r: LimbRun, q: THREE.Vector3) => { if (!r.girdle) return 0; const a = r.p; return sm(a[19], a[23], (q.x - a[16]) * a[20] + (q.y - a[17]) * a[21] + (q.z - a[18]) * a[22]) * sm(a[24], a[24] + a[25], q.x * r.s) * sm(a[26] - a[25], a[26], q.y) * (1 - sm(a[27], a[27] + a[25], q.y)); };
    const cont = cls === classId('skin') || cls === classId('skin_in');
    let zone = 0, armHere = 0, armAcc = 0;
    const own = cont && !!zid && this.armSkin.has(zid), legOwn = cont && !own && !!zid && this.legSkin.has(zid);
    for (const r of this.limbRuns) if (r.kind === 'arm') { if (own) armHere = Math.max(armHere, arm(r, p, true, true)); else if (!cont && arm(r, centre, false, true, ARM_CORE) > 0.5) zone = 1; }
    if (!cont && !zone) for (const r of this.limbRuns) if (r.kind === 'leg' && (leg(r, centre, 0) > 0.5 || leg(r, _mir.set(-centre.x, centre.y, centre.z), 0) > 0.5)) zone = 2;
    const q = _w2.copy(p);
    for (const r of this.limbRuns) {
      let n = r.hinges.length, m = 0, g = 0;
      // (the structures round the armpit, each by its own rule: as the shader does)
      const shc = _shc.set(r.p[0], r.p[1], r.p[2]), hd = _hd.set(r.p[4], r.p[5], r.p[6]).sub(shc).normalize();
      const fo = !hair && !cont && zid ? this.foldOf.get(zid) : undefined, fm = r.kind === 'arm' && fo && Math.abs(fo[1] - r.s) < 0.5 ? fo[0] : 0, blade = r.girdle ? 1 : 0;
      if (r.kind === 'part') m = part(r, p) * (1 - armAcc);
      else if (hair) m = 0;
      else if (r.kind === 'arm') {
        if (cont && !own) m = ax(r, p, AXILLA_DRAWN.skin.near, AXILLA_DRAWN.skin.far, true);
        else if (fm === FOLD_MODES['blade+arm']) m = ax(r, p, AXILLA_DRAWN.muscle.near, AXILLA_DRAWN.muscle.far, false);
        else if (cont || zone === 1) m = arm(r, p, own, zone === 1);
        else if (!zone && fm && fm !== FOLD_MODES.girdle) m = arm(r, p, false, false);
        if (cont || zone === 1 || fm) g = girdle(r, p);
        if (fm === FOLD_MODES.ribs) m = 0;
        armAcc = Math.max(armAcc, m);
      }
      else if (cont || zone !== 1) { const mine = legOwn || zone === 2; m = mine && centre.x * r.s <= 0 ? 0 : leg(r, p, mine ? 1 : 2) * (1 - armHere); }
      if (fm === 2) continue;
      if (fm === 4) { m = 0; g = blade; }
      if (fm === 3) g = blade;
      if (fm === 1) { m = 0; if (fo![3] > 0.5) g = blade; }
      if (fm === 5) m = sm(-0.02, 0.06, _v.copy(p).sub(shc).dot(hd));
      let fi = 0;
      if (fm === 1) { const sa = _A.copy(shc).addScaledVector(hd, 0.03), ab = _A1.copy(hd).multiplyScalar(0.07), u = Math.min(1, Math.max(0, _v.copy(p).sub(sa).dot(ab) / ab.lengthSq())); fi = 1 - sm(0.03, fo![2], p.distanceTo(sa.addScaledVector(ab, u))); }
      if (m <= 0 && g <= 0 && fi <= 0) continue;
      const armL = r.kind === 'arm', trunkZ = fm === 1 || (!fm && armL && !cont && !zone), inh = armL ? r.inherit : 0;
      const isSh = (k: number) => armL && k >= inh && r.hinges[k].c.distanceTo(shc) < 0.0005;
      _Qs.identity(); let ws = 0;
      for (let k = n - 1; k >= 0; k--) {
        const h = r.hinges[k], sk = isSh(k);
        if (trunkZ && !sk && k > inh) continue;
        const w = p.y > h.below ? 0 : k ? m * sm(h.from, h.to, _v.copy(p).sub(h.c).dot(h.along)) : Math.max(m, g);
        if (sk) {
          _Qs.premultiply(_q2.setFromAxisAngle(h.axis, read(h.curve, t, this.motion?.loop))); ws = Math.max(ws, w);
          if (k === 0 || !isSh(k - 1)) {
            if (ws > 0 || fi > 0) {
              const A = _A.copy(hd).multiplyScalar(Math.min(0.1, Math.max(0, _v.copy(p).sub(shc).dot(hd)))).add(shc), A1 = _A1.copy(A).sub(shc).applyQuaternion(_Qs).add(shc);
              if (fm === 1) q.addScaledVector(A1.sub(A), fi);
              else if (trunkZ && g < 0.5) q.addScaledVector(A1.sub(A), ws * (1 - sm(FOLD_NEAR_DRAWN[0], FOLD_NEAR_DRAWN[1], _v.copy(p).distanceTo(A))));
              else { _q2.identity().slerp(_Qs, ws); q.sub(A).applyQuaternion(_q2).add(A).addScaledVector(A1.sub(A), ws); }
            }
            _Qs.identity(); ws = 0;
          }
          continue;
        }
        if (w <= 0) continue;
        _q2.setFromAxisAngle(h.axis, w * read(h.curve, t, this.motion?.loop));
        q.sub(h.c).applyQuaternion(_q2).add(h.c);
      }
    }
    return out.copy(q).sub(p);
  }
  /** a dot of a stream (in the body as it stands) carried where the limbs take what lies there, as a vessel would be */
  private carryDot = (p: THREE.Vector3) => { p.add(this.limbMove(p, _w.copy(p), classId('vein'), this.t, _d)); };
  /** how a limb's hinges above a bone place it at t: p' = Q p + V */
  private limbPose(r: LimbRun, depth: number, t: number, Q: THREE.Quaternion, V: THREE.Vector3) {
    Q.identity(); V.set(0, 0, 0);
    for (let k = depth - 1; k >= 0; k--) {
      const h = r.hinges[k];
      _q2.setFromAxisAngle(h.axis, read(h.curve, t, this.motion?.loop));
      Q.premultiply(_q2); V.sub(h.c).applyQuaternion(_q2).add(h.c);
    }
  }

  private compileFlow(tr: FlowTrack, P: (p: Vec3, out?: THREE.Vector3) => THREE.Vector3, per: number): FlowRun {
    const paths = tr.paths.map((src) => {
      const pts = Array.isArray(src) ? src.map((p) => P(p)) : centreLine(this.find(src.part)[0].geometry, src.axis, src.n).map((p) => new THREE.Vector3(...p));   // (a part's own line is already in metres)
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
    for (const f of this.fieldRuns) f.tex.dispose();
    for (const r of this.streams) r.dispose();
    this.streams = [];
    setWet(null);
    U.uMoF0.value = fieldNone; U.uMoF1.value = fieldNone;
    if (this.lift || this.turnRun || this.sway || this.surge) { if (this.host.turn) this.host.turn(_q.identity(), _v.set(0, 0, 0)); else this.host.lift?.(0); }
    U.uMoRootQ.value.set(0, 0, 0, 1); U.uMoRootT.value.set(0, 0, 0);
    for (const r of this.vectors) r.dispose();
    this.vectors = [];
    this.limbRuns = []; this.lift = null; this.sway = null; this.surge = null; this.turnRun = null; this.limbBones.clear(); this.armSkin.clear(); this.legSkin.clear(); this.folds.clear(); this.foldOf.clear(); U.uMoLimbs.value = 0; U.uMoArmSkin.value = 0; U.uMoLegSkin.value = 0; U.uMoFold.value = 0;
    this.kept = []; this.keys = []; this.flowRuns = []; this.swaps = []; this.rigids = []; this.fieldRuns = []; this.flows.length = 0; this.meshes.clear(); this.find = () => [];
    this.slots = 0; U.uMoN.value = 0; U.uMoT.value = 0; U.uMoSpare.value = 0; this.spared.clear();
    this.scene = null; this.motion = null; this.trace = null; this.traces = []; this.readout = null; this.states = null; this.world = false; this.playing = false; this.t = 0; this.phase = 0;
    this.ui?.close();
    this.host.changed();
  }

  /** Where a point of a mesh (as built, in the mesh's own space) is now, if the shader moves it (a keyed piece, a field): for the labels,
   *  which must follow what the shader moves. False if that piece is not drawn at this moment. (A mesh moved whole carries its points itself.) */
  carry(mesh: OrganMesh, p: THREE.Vector3): boolean {
    for (const k of this.keys) {
      if (k.slot < 0 || k.mesh !== mesh) continue;
      if (this.world) p.applyMatrix4(mesh.matrixWorld);
      const inside = !(p.x < k.lo!.x || p.y < k.lo!.y || p.z < k.lo!.z || p.x > k.hi!.x || p.y > k.hi!.y || p.z > k.hi!.z);
      if (inside && k.shown) p.sub(k.pivot).multiply(k.ns).applyQuaternion(k.nq).add(k.pivot).add(k.np);
      if (this.world) p.applyMatrix4(_m4.copy(mesh.matrixWorld).invert());
      if (inside) return k.shown;
    }
    if (this.fieldRuns.length && !this.spared.has(mesh.userData.zid)) {
      const cls = classId(mesh.material.userData.tissue);
      _w.copy(p).applyMatrix4(mesh.matrixWorld); _d.set(0, 0, 0);
      for (const f of this.fieldRuns) if (f.mask[cls]) readField(f, _w, f.amount * read(f.curve, this.t), _d);
      if (_d.lengthSq() > 0) p.add(_d.applyMatrix3(_m3.setFromMatrix4(mesh.matrixWorld).invert()));
    }
    if (this.limbRuns.length && !this.limbBones.has(mesh.userData.zid)) {
      _w.copy(p).applyMatrix4(mesh.matrixWorld).sub(U.uMoRootT.value).applyQuaternion(_q.set(-U.uMoRootQ.value.x, -U.uMoRootQ.value.y, -U.uMoRootQ.value.z, U.uMoRootQ.value.w));   // (the body's lift and turn taken off: the limbs' numbers are in the body as it stands)
      this.limbMove(_w, mesh.userData.centre, classId(mesh.material.userData.tissue), this.t, _d, mesh.userData.zid);
      if (_d.lengthSq() > 0) p.add(_d.applyQuaternion(_q.set(U.uMoRootQ.value.x, U.uMoRootQ.value.y, U.uMoRootQ.value.z, U.uMoRootQ.value.w)).applyMatrix3(_m3.setFromMatrix4(mesh.matrixWorld).invert()));
    }
    return true;
  }
  /** how far a point of the body (in the frame the meshes hang in) is moved by the fields at this moment: for measuring */
  fieldAt(p: THREE.Vector3, t = this.t, out = new THREE.Vector3()) { out.set(0, 0, 0); for (const f of this.fieldRuns) readField(f, p, f.amount * read(f.curve, t), out); return out; }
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
  state() { return { key: this.scene?.key ?? null, t: this.t, playing: this.playing, phase: this.motion ? this.motion.phases[this.phase]?.name ?? null : null, kind: this.motion?.kind ?? null, speed: this.speed, frames: this.frames, state: this.states ? this.states.names[this.states.now] : null, slots: this.slots, rigid: this.rigids.reduce((a, r) => a + r.base.length, 0), fields: this.fieldRuns.length, limbs: this.limbRuns.length, limbBones: this.limbRuns.reduce((a, r) => a + r.bones.length, 0), streams: this.streams.map((r) => ({ name: r.name, dots: r.obj.geometry.attributes.position.count, fitted: r.fitted })) }; }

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
        if (this.world) {
          // on the body a mesh has a place of its own already (its vertices are stored small): the turn is laid over it
          o.quaternion.copy(_q).multiply(kept.quaternion); o.scale.copy(kept.scale).multiply(_s);
          o.position.copy(kept.position).sub(k.pivot).multiply(_s).applyQuaternion(_q).add(k.pivot).add(_v);
        } else {
          // turned and scaled about the pivot: p' = pivot + q·(s·(p − pivot)) + move
          o.quaternion.copy(_q); o.scale.copy(_s);
          o.position.copy(k.pivot).multiply(_s).applyQuaternion(_q).negate().add(k.pivot).add(_v);
        }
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
    for (const r of this.rigids) {
      // p' = pivot + q·(p − pivot) + shift, laid over each mesh's own place
      const c = read(r.curve, t);
      _q.setFromAxisAngle(r.axis, r.angle * c);
      for (const k of r.base) {
        k.mesh.quaternion.copy(_q).multiply(k.quaternion);
        k.mesh.position.copy(k.position).sub(r.pivot).applyQuaternion(_q).add(r.pivot);
        if (r.shift) k.mesh.position.addScaledVector(r.shift, c);
      }
    }
    for (const r of this.limbRuns) for (const b of r.bones) {
      // every hinge above the bone, composed: p' = Q p + V, laid over the mesh's own place
      this.limbPose(r, b.depth, t, _Q, _V);
      if (b.turn) {
        // its own turn first (about a centre in the rest pose) and its own move, then the chain: p' = Q (R (p - c) + c + d) + V
        _q2.setFromAxisAngle(b.turn.axis, read(b.turn.curve, t, m.loop));
        _v.copy(b.turn.c).sub(_w2.copy(b.turn.c).applyQuaternion(_q2));
        if (b.turn.shift) _v.add(_w2.set(read(b.turn.shift[0], t, m.loop), read(b.turn.shift[1], t, m.loop), read(b.turn.shift[2], t, m.loop)).multiplyScalar(b.turn.per));
        _V.add(_v.applyQuaternion(_Q));
        _Q.multiply(_q2);
      }
      b.base.mesh.quaternion.copy(_Q).multiply(b.base.quaternion);
      b.base.mesh.position.copy(b.base.position).applyQuaternion(_Q).add(_V);
    }
    if (this.lift || this.turnRun || this.sway || this.surge) {
      // the whole body: turned about the centre, then swayed and lifted (p' = q (p − c) + c + shift)
      const y = this.lift ? read(this.lift, t, m.loop) : 0, x = this.sway ? read(this.sway, t, m.loop) : 0;
      _q.identity();
      if (this.turnRun) for (const a of this.turnRun.axes) _q.multiply(_q2.setFromAxisAngle(a.axis, read(a.curve, t, m.loop)));
      _v.copy(this.turnRun?.c ?? _c.set(0, 0, 0)); if (this.turnRun) _v.sub(_c.copy(this.turnRun.c).applyQuaternion(_q)); else _v.set(0, 0, 0);
      _v.x += x; _v.y += y; if (this.surge) _v.z += read(this.surge, t, m.loop);
      U.uMoRootQ.value.set(_q.x, _q.y, _q.z, _q.w); U.uMoRootT.value.copy(_v);
      if (this.host.turn) this.host.turn(_q, _v); else this.host.lift?.(y);
    }
    for (const r of this.vectors) r.update(t, m.loop);
    for (const s of this.swaps) {
      let now = 0; for (let i = 0; i < s.at.length; i++) if (t >= s.at[i]) now = i;
      if (now !== s.now) { s.now = now; for (let i = 0; i < s.meshes.length; i++) this.host.show(s.meshes[i], i === now); }
    }
    for (const f of this.flowRuns) this.flow(f, t);
    for (const r of this.streams) r.update(t, this.lite, this.limbRuns.length ? this.carryDot : undefined);
    const ph = phaseAt(m, t);
    if (ph !== this.phase) {
      this.phase = ph;
      const p = m.phases[ph];
      if ((p.look || p.frame) && this.follow) this.host.look((p.look ?? []).flatMap((x) => this.find(x)), p.frame ? new THREE.Box3().setFromPoints([this.place(p.frame[0]), this.place(p.frame[1])]) : null, p.from ?? null);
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
/** one graph of the player: its trace, its two layers (the second only where the line is drawn as t goes), its dots */
interface Graph { tr: TraceTrack; plot: HTMLElement; canvas: HTMLCanvasElement; over: HTMLCanvasElement | null; dots: HTMLElement[]; cursor: HTMLElement; box: { x: number; y: number; w: number; h: number }; w: number; t?: number; on?: string }
/** whether a line is drawn at t: always, unless it is shown only `during` a stretch of the cycle */
const shownAt = (s: TraceTrack['series'][number], t: number) => !s.during || (t >= s.during[0] && t < s.during[1]) || (s.during[1] >= 1 && t >= 1);
/** whether a time course has no value at t (inside one of its `gaps`) */
const gapAt = (s: TraceTrack['series'][number], t: number) => !!s.gaps && s.gaps.some((g) => t > g[0] && t < g[1]);
/** a number as it is printed: a true minus sign, a plus where asked for */
const figure = (v: number, r: Readout) => { if (r.words) return r.words[Math.max(0, Math.min(r.words.length - 1, Math.round(v)))]; const d = r.digits ?? 0, s = Math.abs(v).toFixed(d), zero = +s === 0; return `${zero ? '' : v < 0 ? '−' : r.sign ? '+' : ''}${s}`; };

export class PlayerUi {
  engine!: MotionEngine;
  private motion: Motion | null = null; private readout: ReadoutTrack | null = null;
  private play: HTMLButtonElement; private scrub: HTMLInputElement; private speed: HTMLButtonElement;
  private kind: HTMLElement; private name: HTMLElement; private count: HTMLElement; private text: HTMLElement; private scale: HTMLElement; private note: HTMLElement; private list: HTMLElement; private legend: HTMLElement;
  private graphs: HTMLElement; private states: HTMLElement; private read: HTMLElement; private steady: HTMLElement; private readNote: HTMLElement;
  private plots: Graph[] = []; private figures: { el: HTMLElement; r: Readout; shown: string }[] = [];
  private shownPhase = -1; private shownScrub = -1;
  private deeperBtn!: HTMLButtonElement;
  /** where a phase's way down the zoom ladder goes (set by the app): its words and the step, or null where there is none */
  deeper: ((ref: string) => { label: string; go: () => void } | null) | null = null;

  constructor(private el: HTMLElement) {
    el.innerHTML = `<div class="pl-states" hidden></div>
      <div class="pl-row"><button class="pl-play" aria-label="Play">${ICON.play}</button><button class="pl-step" data-step="-1" aria-label="Previous phase">‹</button><input class="pl-scrub" type="range" min="0" max="1000" step="1" value="0" aria-label="Moment in the sequence" /><button class="pl-step" data-step="1" aria-label="Next phase">›</button><button class="pl-speed" aria-label="Speed">1×</button></div>
      <div class="pl-read" hidden></div>
      <div class="pl-phase"><span class="pl-kind"></span><b class="pl-name"></b><span class="pl-count"></span></div>
      <p class="pl-text"></p>
      <button class="pl-deeper" hidden></button>
      <div class="pl-graphs"></div>
      <div class="pl-read pl-steady" hidden></div>
      <p class="pl-readnote" hidden></p>
      <p class="pl-scale"></p>
      <div class="pl-legend"></div>
      <div class="pl-list"></div>
      <p class="pl-note"></p>`;
    const q = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
    this.play = q('.pl-play'); this.scrub = q('.pl-scrub'); this.speed = q('.pl-speed'); this.kind = q('.pl-kind'); this.name = q('.pl-name'); this.count = q('.pl-count'); this.text = q('.pl-text');
    this.scale = q('.pl-scale'); this.note = q('.pl-note'); this.list = q('.pl-list'); this.legend = q('.pl-legend'); this.graphs = q('.pl-graphs'); this.states = q('.pl-states'); this.read = q('.pl-read'); this.steady = q('.pl-steady'); this.readNote = q('.pl-readnote');
    this.deeperBtn = q('.pl-deeper');
    this.play.onclick = () => (this.engine.playing ? this.engine.pause() : this.engine.play());
    this.scrub.oninput = () => { this.engine.pause(); this.engine.follow = false; this.shownScrub = +this.scrub.value; this.engine.set(+this.scrub.value / 1000); };
    this.speed.onclick = () => { const s = SPEEDS[(SPEEDS.indexOf(this.engine.speed) + 1) % SPEEDS.length]; this.engine.speed = s; this.speed.textContent = `${s}×`; };
    for (const b of el.querySelectorAll<HTMLButtonElement>('.pl-step')) b.onclick = () => { this.engine.pause(); const at = this.motion!.phases[this.engine.phase].at; this.engine.step(+b.dataset.step! < 0 && this.engine.t - at > 0.02 ? this.engine.phase : this.engine.phase + +b.dataset.step!); };
    new ResizeObserver(() => { if (this.plots.length && !this.el.hidden) { for (const g of this.plots) this.draw(g); this.show(this.engine.t, this.engine.phase, true); } }).observe(this.graphs);
  }

  open(m: Motion, traces: TraceTrack[], flows: { name: string; colors: Float32Array }[], readout: ReadoutTrack | null = null, states: AttachOpts['states'] | null = null, bare = false) {
    this.motion = m; this.readout = readout; this.shownPhase = -1; this.shownScrub = -1;
    this.el.hidden = false; this.el.classList.toggle('bare', bare); this.el.classList.toggle('of-states', !!states);
    this.kind.textContent = KIND_LABEL[m.kind]; this.kind.title = KIND_MEANS[m.kind]; this.kind.dataset.kind = m.kind;
    this.scale.textContent = `${timeScale(m)} ${KIND_MEANS[m.kind]}`;
    this.note.textContent = m.note;
    this.speed.textContent = '1×';
    // the states this motion is one of: a row of numbered chips
    this.states.hidden = !states;
    if (states) {
      this.states.innerHTML = states.names.map((n, i) => `<button data-s="${i}" class="${i === states.now ? 'on' : ''}" aria-pressed="${i === states.now}"><i>${String(i + 1).padStart(2, '0')}</i>${esc(n)}</button>`).join('');
      for (const b of this.states.querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => states.pick(+b.dataset.s!);
      this.states.querySelector<HTMLElement>('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    // the numbers: those that follow t under the controls, the steady ones after the graphs
    const live = readout?.items.filter((r) => r.values) ?? [], fixed = readout?.items.filter((r) => !r.values) ?? [];
    const cell = (r: Readout) => `<div${r.wide ? ' class="wide"' : ''}><small>${esc(r.label)}</small><b>${r.values ? '' : esc(r.text ?? '')}</b>${r.unit ? `<i>${esc(r.unit)}</i>` : ''}</div>`;
    this.read.hidden = !live.length; this.steady.hidden = !fixed.length; this.readNote.hidden = !readout?.note;
    this.read.innerHTML = live.map(cell).join(''); this.steady.innerHTML = fixed.map(cell).join('');
    this.figures = live.map((r, i) => ({ el: this.read.children[i].querySelector('b') as HTMLElement, r, shown: '' }));
    this.readNote.textContent = readout?.note ?? '';
    this.list.innerHTML = m.phases.map((p, i) => `<button data-i="${i}"><i>${i + 1}</i>${esc(p.name)}</button>`).join('');
    for (const b of this.list.querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => { this.engine.pause(); this.engine.step(+b.dataset.i!); };
    const css = (c: Float32Array, k: number) => `rgb(${[0, 1, 2].map((a) => Math.round(255 * Math.min(1, Math.max(0, c[k * 3 + a])) ** (1 / 2.2))).join(',')})`;
    const seen = new Set<string>(), lines = traces.flatMap((tr) => (tr.series.length > 1 ? tr.series : [])).filter((s) => !seen.has(`${s.name}|${s.color}`) && seen.add(`${s.name}|${s.color}`));
    this.legend.innerHTML = [...flows.filter((f) => !seen.has(f.name) && seen.add(f.name)).map((f) => `<span><i style="background:linear-gradient(90deg, ${css(f.colors, 0)}, ${css(f.colors, f.colors.length / 3 - 1)})"></i>${esc(f.name)}</span>`),
      ...lines.map((s) => `<span><i class="line" style="background:${esc(s.color)}"></i>${esc(s.name)}</span>`)].join('');
    this.legend.hidden = !this.legend.innerHTML;
    // the graphs: one small plot for each trace
    this.graphs.innerHTML = ''; this.plots = [];
    for (const tr of traces) {
      const g = document.createElement('div');
      g.className = 'pl-graph';
      g.innerHTML = `<div class="pl-title"></div><div class="pl-plot"${tr.height ? ` style="height:${Math.round(tr.height)}px"` : ''}><canvas></canvas>${tr.drawn ? '<canvas class="pl-over"></canvas>' : ''}<i class="pl-cursor"></i></div>`;
      (g.querySelector('.pl-title') as HTMLElement).textContent = `${tr.title} · ${tr.y.label}${tr.y.unit ? ` (${tr.y.unit})` : ''} against ${tr.x.label.toLowerCase()}${tr.x.unit ? ` (${tr.x.unit})` : ''}`;
      const plot = g.querySelector('.pl-plot') as HTMLElement, dots: HTMLElement[] = [];
      for (const s of tr.series) { const d = document.createElement('i'); d.className = 'pl-dot'; d.style.background = s.color; d.hidden = !!s.still; plot.appendChild(d); dots.push(d); }
      const cursor = g.querySelector('.pl-cursor') as HTMLElement;
      cursor.hidden = tr.series.some((s) => s.xs);
      this.graphs.appendChild(g);
      const graph: Graph = { tr, plot, canvas: g.querySelector('canvas') as HTMLCanvasElement, over: g.querySelector('.pl-over'), dots, cursor, box: { x: 0, y: 0, w: 1, h: 1 }, w: 0 };
      this.plots.push(graph); this.draw(graph);
    }
    this.playing(false);
  }
  close() { this.motion = null; this.readout = null; this.plots = []; this.figures = []; this.el.hidden = true; this.el.classList.remove('bare', 'of-states'); }
  playing(on: boolean) { this.play.innerHTML = on ? ICON.pause : ICON.play; this.play.setAttribute('aria-label', on ? 'Pause' : 'Play'); this.play.classList.toggle('on', on); }

  /** a graph itself: drawn when the scene is opened and when the sheet changes width, not for every frame */
  private draw(gr: Graph) {
    const tr = gr.tr, plot = gr.plot, w = plot.clientWidth, h = plot.clientHeight;
    if (w < 40 || h < 30) return;
    gr.w = w;
    const dpr = Math.min(devicePixelRatio || 1, 2), cols = (tr.spans ?? []).reduce((a, sp) => Math.max(a, (sp.col ?? 0) + 1), 0);
    const b = gr.box = { x: 34, y: 6, w: w - 34 - 8 - cols * 27, h: h - 6 - 16 };
    const X = (v: number) => b.x + ((v - tr.x.min) / (tr.x.max - tr.x.min)) * b.w, Y = (v: number) => b.y + (1 - (v - tr.y.min) / (tr.y.max - tr.y.min)) * b.h;
    const lines = (g: CanvasRenderingContext2D, alpha: number) => {
      for (const s of tr.series) {
        if (!shownAt(s, gr.t ?? 0)) continue;
        const n = s.values.length;
        g.globalAlpha = alpha; g.strokeStyle = s.color; g.lineWidth = s.still ? 1.2 : 1.6; g.lineJoin = 'round'; g.setLineDash(s.still ? [4, 3] : []); g.beginPath();
        // (a line whose x jumps back across more than half the plot starts again there: a time that wraps round to the start of the beat)
        // (a line with gaps lifts the pen inside them)
        let up = true;
        for (let k = 0; k < n; k++) { if (s.gaps && gapAt(s, k / (n - 1))) { up = true; continue; } const x = X(s.xs ? s.xs[k] : tr.x.min + (k / (n - 1)) * (tr.x.max - tr.x.min)), y = Y(s.values[k]); if (k && !up && !(s.xs && s.xs[k - 1] - s.xs[k] > (tr.x.max - tr.x.min) / 2)) g.lineTo(x, y); else g.moveTo(x, y); up = false; }
        g.stroke(); g.globalAlpha = 1; g.setLineDash([]);
      }
    };
    const g = gr.canvas.getContext('2d')!;
    gr.canvas.width = Math.round(w * dpr); gr.canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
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
    (tr.times ?? []).forEach((tm, k) => {
      const x = Math.round(X(tm.x)) + 0.5;
      g.setLineDash([3, 3]); g.strokeStyle = '#4a505a'; g.beginPath(); g.moveTo(x, b.y); g.lineTo(x, b.y + b.h); g.stroke(); g.setLineDash([]);
      g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = '#9aa0a8'; g.fillText(tm.label, x + 3, b.y + 2 + (k % 2) * 11);
    });
    // stretches of the y axis, as brackets to the right of the plot, each with its word
    for (const sp of tr.spans ?? []) {
      const x = b.x + b.w + 6.5 + (sp.col ?? 0) * 27, y0 = Math.round(Y(Math.max(sp.from, sp.to))) + 1.5, y1 = Math.round(Y(Math.min(sp.from, sp.to))) - 0.5;
      g.strokeStyle = '#7b828c'; g.beginPath(); g.moveTo(x - 2.5, y0); g.lineTo(x + 2.5, y0); g.moveTo(x, y0); g.lineTo(x, y1); g.moveTo(x - 2.5, y1); g.lineTo(x + 2.5, y1); g.stroke();
      g.fillStyle = '#c9ced6'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '9px system-ui, sans-serif'; g.fillText(sp.label, x + 4, (y0 + y1) / 2); g.font = '10px system-ui, sans-serif';
    }
    lines(g, gr.over ? 0.3 : 1);
    if (gr.over) {                                                      // the same lines at full strength, uncovered as far as t has gone
      const o = gr.over.getContext('2d')!;
      gr.over.width = gr.canvas.width; gr.over.height = gr.canvas.height;
      o.setTransform(dpr, 0, 0, dpr, 0, 0); o.clearRect(0, 0, w, h); lines(o, 1);
    }
  }

  /** what follows t: the scrubber, the caption when the phase changes, the numbers, the dots on the graphs */
  show(t: number, phase: number, force = false) {
    const m = this.motion; if (!m) return;
    const v = Math.round(t * 1000);
    if (v !== this.shownScrub) { this.shownScrub = v; this.scrub.value = String(v); }
    if (phase !== this.shownPhase || force) {
      this.shownPhase = phase;
      const p = m.phases[phase];
      this.name.textContent = p.name; this.count.textContent = `${phase + 1} of ${m.phases.length}`; this.text.textContent = p.text;
      this.list.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === phase));
      const way = p.deeper && this.deeper ? this.deeper(p.deeper) : null;
      this.deeperBtn.hidden = !way;
      if (way) { this.deeperBtn.textContent = `${way.label} ›`; this.deeperBtn.onclick = way.go; }
    }
    for (const f of this.figures) { const s = figure(read(f.r.values!, t), f.r); if (s !== f.shown) { f.shown = s; f.el.textContent = s; } }
    for (const gr of this.plots) {
      const tr = gr.tr, b = gr.box;
      // a plot with lines shown one after another: drawn again when the line that is playing changes
      if (tr.series.some((s) => s.during)) { const on = tr.series.map((s) => (shownAt(s, t) ? 1 : 0)).join(''); gr.t = t; if (on !== gr.on) { gr.on = on; this.draw(gr); tr.series.forEach((s, i) => { gr.dots[i].hidden = !!s.still || !shownAt(s, t); }); } }
      for (let i = 0; i < tr.series.length; i++) {
        const s = tr.series[i], xv = s.xs ? read(s.xs, t) : tr.x.min + t * (tr.x.max - tr.x.min), yv = read(s.values, t);
        const x = b.x + ((xv - tr.x.min) / (tr.x.max - tr.x.min)) * b.w, y = b.y + (1 - (yv - tr.y.min) / (tr.y.max - tr.y.min)) * b.h;
        gr.dots[i].style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        if (s.gaps && !s.still) { const off = gapAt(s, t) || !shownAt(s, t); if (gr.dots[i].hidden !== off) gr.dots[i].hidden = off; }
        if (!i && !s.xs) { gr.cursor.style.transform = `translateX(${x.toFixed(1)}px)`; if (gr.over) gr.over.style.clipPath = `inset(0 ${Math.max(0, gr.w - x).toFixed(1)}px 0 0)`; }
      }
    }
  }
}

/** the reading of a motion's trace at t, for tests and for the quiz */
export const traceAt = (tr: TraceTrack, t: number) => tr.series.map((s) => read(s.values, t));
export type { DeformTrack };
