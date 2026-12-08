import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { section, N_CLASS, classId, TISSUE_CLASSES, SECTION_VS, SECTION_VS_PARS } from './materials';

/**
 * Solid cut surfaces for the section plane.
 *
 * The organ meshes are hollow shells. Along a view ray, a closed shell is cut by the plane exactly when the
 * ray leaves it more often than it enters it behind the plane, so:
 *
 *  1. Count pass: draw every organ face behind the plane with additive blending, +1 for back faces and -1 for
 *     front faces, into one channel per tissue group (soft tissue / bone, vessels and nerves). A positive count
 *     means the ray is inside that group at the plane. Structures that merely lie behind the cut cancel.
 *     Skin pass: the body interior is decided from the nearest outer-skin faces behind the plane instead (see
 *     the constructor), which is robust against the skin's many patches and the odd mis-sorted triangle.
 *  2. Cap pass: draw only back faces of groups the ray is inside, moved onto the plane (gl_FragDepth), writing
 *     the organ's tissue class, hash and in-plane fibre direction. Higher groups win, so the skin (which
 *     encloses everything) only shows where no organ claims the pixel: that remainder is the subcutaneous fat
 *     and loose connective tissue the source model does not have.
 *  3. Clean-up: small enclosed holes and hairlines in the cap ids are filled, then stray slivers are dropped.
 *  4. Distance passes: an exact two-pass Euclidean distance (within a window) from each cap pixel to the
 *     nearest pixel of a different organ, and to the nearest pixel outside the body.
 *  5. Composite: shade the plane procedurally per tissue from the plane coordinates and those distances
 *     (cortical shell / spongy bone / marrow, fascicles along or across the fibre, skin / fat lobules /
 *     connective tissue, vessel wall and lumen, grey and white matter, kidney cortex and pyramids, ...), lit by
 *     the scene's key light. Tissue left whole in a dissection hides the cap wherever it stands proud of it.
 *
 * Organs flagged as open sheets, fascia and hair are clipped by the plane but never counted or capped.
 *
 * It runs after ambient occlusion, which cannot see the caps.
 */

/** Tissue groups (0 = skin / body interior, 1 = white matter, 2 = soft tissue, 3 = bone, vessels, nerves); a higher group wins the pixel.
 *  Fascia (membranes, sacs, envelopes) is clipped but never counted or capped: its meshes are thin sheets or leaky
 *  sacs for which "inside" has no reliable meaning, and a cut membrane is a hairline anyway. */
const GROUP: Record<string, number> = {
  skin: 0, fascia: 1, white_matter: 1,           // the white-matter body fills a hemisphere wherever no brain structure claims the pixel
  muscle: 2, tendon: 2, ligament: 2, heart: 2, organ: 2, lung: 2, mucosa: 2, liver: 2, gland: 2, brain: 2, eye: 2, kidney: 2, iris: 2, retina: 2,
  bone: 3, cartilage: 3, tooth: 3, artery: 3, vein: 3, nerve: 3,
};
/** Classes whose adjacent pieces merge into one cut region (no boundary between two lobes of the same tissue). */
const MERGE = new Set(['skin', 'fascia', 'brain', 'lung', 'liver']);

const prioTable = new Float32Array(N_CLASS), mergeTable = new Float32Array(N_CLASS);
TISSUE_CLASSES.forEach((c, i) => { prioTable[i + 1] = c === 'skin_in' || c === 'hair' || c === 'fascia' || c === 'cornea' ? 9 : (GROUP[c] ?? 2); mergeTable[i + 1] = MERGE.has(c) ? 1 : 0; });   // 9 = never counted, never capped

/** "No face here" in the skin pass, and the thickness of the skin layer (outer to inner wall) it tolerates, in metres. */
const FAR = new THREE.Color(1000, 1000, 1000), SKIN_LAYER = '0.010';

const FSQ_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const TAPS = 24;
const id = (c: string) => classId(c).toFixed(1);

export class SectionCapPass extends Pass {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private countRT: THREE.WebGLRenderTarget;
  private countMaterial: THREE.ShaderMaterial;
  private skinRT: THREE.WebGLRenderTarget;
  private skinMaterial: THREE.ShaderMaterial;
  private capRT: THREE.WebGLRenderTarget;
  private capClosedRT: THREE.WebGLRenderTarget;
  private capCleanRT: THREE.WebGLRenderTarget;
  private closeMaterial: THREE.ShaderMaterial;
  private hRT: THREE.WebGLRenderTarget;
  private vRT: THREE.WebGLRenderTarget;
  private capMaterial: THREE.ShaderMaterial;
  private distMaterial: THREE.ShaderMaterial;
  private composite: THREE.ShaderMaterial;
  private quad: FullScreenQuad;
  /** key light, in the scene's units */
  lightDir = new THREE.Vector3(0.4, 0.7, 0.55).normalize();
  lightColor = new THREE.Color(1, 0.96, 0.9);
  lightIntensity = 0.5;
  ambient = 0.3;
  /** where the camera is looking, for the distance window */
  focus = new THREE.Vector3();
  /** true while the skin is shown: organ caps are then confined to the body's own cross-section */
  bodyGate = false;
  /** depth of the lit scene, so tissue left whole in front of the plane hides the cut behind it */
  sceneDepth: THREE.DepthTexture | null = null;
  /** 0 normal, 1 tissue class colours, 2 inside/outside counts (skin, soft, hard), 3 unlit, 4 distances, 5 fascia count */
  debug = 0;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, width: number, height: number) {
    super();
    this.scene = scene;
    this.camera = camera;
    const opts = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.UnsignedByteType };
    this.countRT = new THREE.WebGLRenderTarget(width, height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType, depthBuffer: false });
    this.capRT = new THREE.WebGLRenderTarget(width, height, { ...opts, depthBuffer: true });

    // +1 leaving a shell, -1 entering it, per tissue group; no depth test
    // The body interior (the skin group) is decided differently: by the NEAREST outer-skin faces behind the plane.
    // The pass keeps, per pixel, the distance to the nearest face seen from the front (r) and from behind (g),
    // with MIN blending. If the nearest face is seen from behind, the ray leaves the body there, so the plane
    // point is inside. A front face just before it (within the thickness of the skin layer) is ignored: that is
    // an inner-wall triangle mis-sorted as outer. Counting every skin face along the ray instead would let one
    // mis-sorted triangle in an arm punch a hole in the torso.
    this.skinRT = new THREE.WebGLRenderTarget(width, height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType, depthBuffer: false });
    this.skinMaterial = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.MinEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uPlane: section.uPlane, uCut: section.uCut, uClipPlane: section.uPlane, uClipOn: section.uOn },
      vertexShader: `attribute vec2 organ; varying vec3 vWorld; varying vec2 vOrgan; ${SECTION_VS_PARS}
        void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vOrgan = organ; ${SECTION_VS} gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec4 uPlane; varying vec3 vWorld; varying vec2 vOrgan; varying float vCut; varying float vOpen;
        void main(){
          float raw = vOrgan.x * 255.0;
          if (abs(raw - ${id('skin')}) > 0.02 || abs(vCut - 1.0) > 0.5 || vOpen > 0.5) discard;   // the outer wall of the skin only
          float behind = uPlane.w - dot(vWorld, uPlane.xyz);                 // metres behind the plane
          if (behind < 0.0) discard;
          gl_FragColor = gl_FrontFacing ? vec4(behind, 1000.0, 1000.0, 1000.0) : vec4(1000.0, behind, 1000.0, 1000.0);
        }`,
    });
    this.countMaterial = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uPlane: section.uPlane, uGroup: { value: prioTable }, uCut: section.uCut, uClipPlane: section.uPlane, uClipOn: section.uOn },
      vertexShader: `attribute vec2 organ; varying vec3 vWorld; varying vec2 vOrgan; ${SECTION_VS_PARS}
        void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vOrgan = organ; ${SECTION_VS} gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec4 uPlane; uniform float uGroup[${N_CLASS}]; varying vec3 vWorld; varying vec2 vOrgan; varying float vCut; varying float vOpen;
        void main(){
          float raw = vOrgan.x * 255.0, cls = floor(raw + 0.5);
          if (cls < 0.5 || abs(raw - cls) > 0.02) discard;                    // not tissue, or a rim triangle between two classes
          if (dot(vWorld, uPlane.xyz) - uPlane.w > 0.0) discard;
          if (abs(vCut - 1.0) > 0.5 || vOpen > 0.5) discard;                 // left whole, removed whole, or an open sheet: not part of the cut
          float g = 2.0;
          for (int i = 0; i < ${N_CLASS}; i++) if (float(i) == cls) g = uGroup[i];
          if (g > 3.5) discard;
          float s = gl_FrontFacing ? -1.0 : 1.0;
          if (g < 0.5) discard;                                              // the skin group has its own pass
          gl_FragColor = vec4(0.0, g == 1.0 ? s : 0.0, g == 2.0 ? s : 0.0, g == 3.0 ? s : 0.0);
        }`,
    });
    this.capClosedRT = new THREE.WebGLRenderTarget(width, height, { ...opts, depthBuffer: false });
    this.capCleanRT = new THREE.WebGLRenderTarget(width, height, { ...opts, depthBuffer: false });
    this.hRT = new THREE.WebGLRenderTarget(width, height, { ...opts, depthBuffer: false });
    // clean-up of the cap ids in two steps (uMode 0, then 1): small enclosed holes and hairlines are filled, then
    // stray slivers of body fill are dropped. One step would undo the other: a sliver test sees the unfilled holes.
    this.closeMaterial = new THREE.ShaderMaterial({
      uniforms: { tCap: { value: null }, uTexel: { value: new THREE.Vector2() }, uMode: { value: 0 } },
      vertexShader: FSQ_VS,
      fragmentShader: `uniform sampler2D tCap; uniform vec2 uTexel; uniform int uMode; varying vec2 vUv;
        vec2 axis(int a){ return a == 0 ? vec2(1.0, 0.0) : a == 1 ? vec2(0.0, 1.0) : a == 2 ? vec2(0.7071, 0.7071) : vec2(0.7071, -0.7071); }
        void main(){
          vec4 c0 = texture2D(tCap, vUv);
          if (c0.r > 0.0) {
            // body fill thinner than a few pixels is a stray sliver from a mis-sorted skin triangle: drop it
            if (uMode == 1 && abs(c0.r * 255.0 - ${id('skin')}) < 0.5) {
              for (int a = 0; a < 4; a++) {
                vec2 d = axis(a); bool p = false, n = false;
                for (int i = 1; i <= 4; i++) {
                  if (texture2D(tCap, vUv + d * uTexel * float(i)).r == 0.0) p = true;
                  if (texture2D(tCap, vUv - d * uTexel * float(i)).r == 0.0) n = true;
                }
                if (p && n) { gl_FragColor = vec4(0.0); return; }
              }
            }
            gl_FragColor = c0; return;
          }
          if (uMode == 1) { gl_FragColor = vec4(0.0); return; }
          // a hole enclosed by cut tissue on every side takes its neighbour's tissue (a gap between two limbs is
          // open along its length and stays open)
          vec4 fill = vec4(0.0); int enclosed = 0;
          for (int a = 0; a < 4; a++) {
            vec2 d = axis(a); vec4 p = vec4(0.0), n = vec4(0.0);
            for (int i = 1; i <= 10; i++) {
              vec4 cp = texture2D(tCap, vUv + d * uTexel * float(i)), cn = texture2D(tCap, vUv - d * uTexel * float(i));
              if (p.r == 0.0 && cp.r > 0.0) p = cp;
              if (n.r == 0.0 && cn.r > 0.0) n = cn;
            }
            if (p.r > 0.0 && n.r > 0.0) { enclosed++; fill = p; }
          }
          // ... and so does a hairline (the seam where the left and right skin patches meet on the midline)
          int tight = 0; vec4 tfill = vec4(0.0);
          for (int a = 0; a < 4; a++) {
            vec2 d = axis(a); vec4 p = vec4(0.0), n = vec4(0.0);
            for (int i = 1; i <= 2; i++) {
              vec4 cp = texture2D(tCap, vUv + d * uTexel * float(i)), cn = texture2D(tCap, vUv - d * uTexel * float(i));
              if (p.r == 0.0 && cp.r > 0.0) p = cp;
              if (n.r == 0.0 && cn.r > 0.0) n = cn;
            }
            if (p.r > 0.0 && n.r > 0.0) { tight++; tfill = p; }
          }
          gl_FragColor = enclosed == 4 ? fill : (tight >= 3 ? tfill : vec4(0.0));
        }`,
    });
    this.vRT = new THREE.WebGLRenderTarget(width, height, { ...opts, depthBuffer: false });

    this.capMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide, blending: THREE.NoBlending, vertexColors: true,
      uniforms: {
        uPlane: section.uPlane, uNear: { value: 0.02 }, uFar: { value: 20 },
        uB1: { value: new THREE.Vector3() }, uB2: { value: new THREE.Vector3() },
        uPrio: { value: prioTable }, uMerge: { value: mergeTable }, uCut: section.uCut, uClipPlane: section.uPlane, uClipOn: section.uOn,
        tCount: { value: null }, tSkin: { value: null }, uBodyGate: { value: 0 }, uRes: { value: new THREE.Vector2(width, height) },
      },
      vertexShader: `attribute vec2 organ; varying vec3 vWorld; varying vec3 vFiber; varying vec2 vOrgan; ${SECTION_VS_PARS}
        void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vOrgan = organ; ${SECTION_VS}
          #ifdef USE_COLOR_ALPHA
            vFiber = color.rgb * 2.0 - 1.0;
          #else
            vFiber = vec3(0.0, 1.0, 0.0);
          #endif
          gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec4 uPlane; uniform float uNear, uFar; uniform vec3 uB1, uB2; uniform float uPrio[${N_CLASS}], uMerge[${N_CLASS}]; uniform sampler2D tCount, tSkin; uniform float uBodyGate; varying float vCut; varying float vOpen; uniform vec2 uRes;
        varying vec3 vWorld; varying vec3 vFiber; varying vec2 vOrgan;
        void main(){
          float raw = vOrgan.x * 255.0, cls = floor(raw + 0.5);
          if (cls < 0.5 || abs(raw - cls) > 0.02) discard;                    // not tissue (floor, helpers), or a rim triangle
          if (dot(vWorld, uPlane.xyz) - uPlane.w > 0.0) discard;            // removed side
          float camSide = dot(cameraPosition, uPlane.xyz) - uPlane.w;
          if (camSide <= 0.0) discard;                                       // looking from behind the cut: no cap
          vec3 rd = normalize(vWorld - cameraPosition);
          float denom = dot(rd, uPlane.xyz);
          if (denom > -1e-5) discard;
          vec3 P = cameraPosition - rd * (camSide / denom);
          float eyeP = -(viewMatrix * vec4(P, 1.0)).z, eyeF = -(viewMatrix * vec4(vWorld, 1.0)).z;
          if (abs(vCut - 1.0) > 0.5 || vOpen > 0.5) discard;
          float prio = 2.0, merge = 0.0;
          for (int i = 0; i < ${N_CLASS}; i++) if (float(i) == cls) { prio = uPrio[i]; merge = uMerge[i]; }
          // only groups the ray is actually inside at the plane
          vec4 cnt = texture2D(tCount, gl_FragCoord.xy / uRes);
          vec2 sk = texture2D(tSkin, gl_FragCoord.xy / uRes).rg;             // nearest outer skin face: seen from the front, from behind
          float body = (sk.g < 500.0 && sk.g < sk.r + ${SKIN_LAYER}) ? 1.0 : 0.0;
          float inside = prio == 0.0 ? body : prio == 1.0 ? cnt.g : prio == 2.0 ? cnt.b : cnt.a;
          // no organ is cut outside the body: with the skin shown, a stray count behind the plane (an open-ended
          // vessel, a leaky mesh) cannot paint a cut surface onto the air in front of a limb
          if (uBodyGate > 0.5 && body < 0.5) inside = 0.0;
          if (prio > 3.5 || inside < 0.5) discard;
          // on the plane, ordered by group, then by which organ's far wall is nearer
          float soft = (cls == ${id('tendon')} || cls == ${id('ligament')}) ? 0.00004 : 0.0;          // where a tendon sheet lies on a belly, the belly wins
          float d = eyeP + (4.0 - prio) * 0.00035 + min(max(eyeF - eyeP, 0.0), 0.4) * 0.0005 + soft;
          gl_FragDepth = ((uFar + uNear) / (uFar - uNear) - 2.0 * uFar * uNear / ((uFar - uNear) * d)) * 0.5 + 0.5;
          vec3 f = normalize(vFiber);
          vec3 fp = f - uPlane.xyz * dot(f, uPlane.xyz);
          float mag = length(fp);
          float ang = mod(atan(dot(fp, uB2), dot(fp, uB1)), 3.14159265) / 3.14159265;
          gl_FragColor = vec4(cls / 255.0, merge > 0.5 ? 0.0 : vOrgan.y, ang, mag);
        }`,
    });

    // exact windowed distance transform in two passes: rows first (uPass 0), then columns combine (uPass 1)
    this.distMaterial = new THREE.ShaderMaterial({
      uniforms: { tCap: { value: null }, tH: { value: null }, uTexel: { value: new THREE.Vector2() }, uStep: { value: 1 }, uPass: { value: 0 } },
      vertexShader: FSQ_VS,
      fragmentShader: `uniform sampler2D tCap, tH; uniform vec2 uTexel; uniform float uStep; uniform int uPass; varying vec2 vUv;
        bool differs(vec4 a, vec4 b){ return abs(a.r - b.r) + abs(a.g - b.g) > 0.002; }
        void main(){
          vec4 c0 = texture2D(tCap, vUv);
          if (c0.r == 0.0) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
          float dAny = 1.0, dOut = 1.0;
          if (uPass == 0) {
            for (int i = 1; i <= ${TAPS}; i++) {
              float fi = float(i) / ${TAPS}.0;
              for (int s = -1; s <= 1; s += 2) {
                vec4 c = texture2D(tCap, vUv + vec2(float(i * s) * uStep * uTexel.x, 0.0));
                if (c.r == 0.0) { dOut = min(dOut, fi); dAny = min(dAny, fi); }
                else if (differs(c, c0)) dAny = min(dAny, fi);
              }
            }
          } else {
            for (int j = -${TAPS}; j <= ${TAPS}; j++) {
              float fj = abs(float(j)) / ${TAPS}.0;
              vec2 uv = vUv + vec2(0.0, float(j) * uStep * uTexel.y);
              vec4 c = texture2D(tCap, uv);
              if (c.r == 0.0) { dOut = min(dOut, fj); dAny = min(dAny, fj); }
              else {
                vec2 h = texture2D(tH, uv).rg;
                dOut = min(dOut, length(vec2(fj, h.g)));
                dAny = min(dAny, differs(c, c0) ? fj : length(vec2(fj, h.r)));
              }
            }
          }
          gl_FragColor = vec4(dAny, dOut, 0.0, 1.0);
        }`,
    });

    this.composite = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tCap: { value: null }, tDist: { value: null },
        uPlane: section.uPlane, uB1: this.capMaterial.uniforms.uB1, uB2: this.capMaterial.uniforms.uB2,
        uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() },
        uRpx: { value: 24 }, uFocalPx: { value: 1000 },
        uLightDir: { value: this.lightDir }, uLightCol: { value: new THREE.Vector3() }, uAmbient: { value: 0.3 },
        uDebug: { value: 0 }, tCount: { value: null }, tSkin: { value: null },
        tDepth: { value: null }, uNear: { value: 0.02 }, uFar: { value: 20 }, uDissect: section.uDissect,
      },
      vertexShader: FSQ_VS,
      fragmentShader: COMPOSITE_FS,
    });
    this.quad = new FullScreenQuad(this.distMaterial);
    this.needsSwap = true;
  }

  setSize(w: number, h: number) {
    this.countRT.setSize(w, h); this.skinRT.setSize(w, h); this.capRT.setSize(w, h); this.capClosedRT.setSize(w, h); this.capCleanRT.setSize(w, h); this.hRT.setSize(w, h); this.vRT.setSize(w, h);
    this.closeMaterial.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.capMaterial.uniforms.uRes.value.set(w, h);
    this.distMaterial.uniforms.uTexel.value.set(1 / w, 1 / h);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const cam = this.camera, n = new THREE.Vector3(section.plane.x, section.plane.y, section.plane.z);
    // plane basis, stable for the three anatomical planes
    const ref = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    const b1 = new THREE.Vector3().crossVectors(ref, n).normalize(), b2 = new THREE.Vector3().crossVectors(n, b1);
    const cu = this.capMaterial.uniforms;
    cu.uB1.value.copy(b1); cu.uB2.value.copy(b2); cu.uNear.value = cam.near; cu.uFar.value = cam.far;
    cu.uBodyGate.value = this.bodyGate ? 1 : 0;

    // 1. inside/outside counts, 2. cap ids
    const prevOverride = this.scene.overrideMaterial, prevBg = this.scene.background;
    const prevShadow = renderer.shadowMap.autoUpdate, prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    this.scene.background = null;
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x000000, 0);
    this.scene.overrideMaterial = this.skinMaterial;
    renderer.setRenderTarget(this.skinRT);
    renderer.setClearColor(FAR, 1);                    // "no face": farther than anything (render() clears with this)
    renderer.clear();
    renderer.render(this.scene, cam);
    renderer.setClearColor(0x000000, 0);
    cu.tSkin.value = this.skinRT.texture;
    this.scene.overrideMaterial = this.countMaterial;
    renderer.setRenderTarget(this.countRT);
    renderer.clear();
    renderer.render(this.scene, cam);
    cu.tCount.value = this.countRT.texture;
    this.scene.overrideMaterial = this.capMaterial;
    renderer.setRenderTarget(this.capRT);
    renderer.clear();
    renderer.render(this.scene, cam);
    renderer.shadowMap.autoUpdate = prevShadow;
    renderer.setClearColor(prevClear, prevAlpha);
    this.scene.overrideMaterial = prevOverride;
    this.scene.background = prevBg;

    // 3. distances within a window of ~11 mm at the focus distance
    const h = this.capRT.height;
    const focalPx = 0.5 * h / Math.tan(THREE.MathUtils.degToRad(cam.fov) * 0.5);
    const dist = Math.max(0.05, cam.position.distanceTo(this.focus));
    const rpx = THREE.MathUtils.clamp(0.011 * focalPx / dist, TAPS, 400);
    const du = this.distMaterial.uniforms;
    const cl = this.closeMaterial.uniforms;
    this.quad.material = this.closeMaterial;
    cl.tCap.value = this.capRT.texture; cl.uMode.value = 0;
    renderer.setRenderTarget(this.capClosedRT); this.quad.render(renderer);
    cl.tCap.value = this.capClosedRT.texture; cl.uMode.value = 1;
    renderer.setRenderTarget(this.capCleanRT); this.quad.render(renderer);
    du.tCap.value = this.capCleanRT.texture; du.uStep.value = rpx / TAPS;
    this.quad.material = this.distMaterial;
    du.uPass.value = 0; du.tH.value = null;               // never sample the target being written
    renderer.setRenderTarget(this.hRT); this.quad.render(renderer);
    du.uPass.value = 1; du.tH.value = this.hRT.texture; renderer.setRenderTarget(this.vRT); this.quad.render(renderer);

    // 4. composite
    const u = this.composite.uniforms;
    u.tColor.value = readBuffer.texture; u.tCap.value = this.capCleanRT.texture; u.tDist.value = this.vRT.texture;
    u.uInvProj.value.copy(cam.projectionMatrixInverse); u.uCamWorld.value.copy(cam.matrixWorld); u.uCamPos.value.setFromMatrixPosition(cam.matrixWorld);
    u.uRpx.value = rpx; u.uFocalPx.value = focalPx; u.uDebug.value = this.debug; u.tCount.value = this.countRT.texture; u.tSkin.value = this.skinRT.texture;
    u.uLightCol.value.set(this.lightColor.r, this.lightColor.g, this.lightColor.b).multiplyScalar(this.lightIntensity);
    u.uAmbient.value = this.ambient;
    u.tDepth.value = this.sceneDepth; u.uNear.value = cam.near; u.uFar.value = cam.far;
    this.quad.material = this.composite;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.countRT.dispose(); this.skinRT.dispose(); this.skinMaterial.dispose(); this.capRT.dispose(); this.capClosedRT.dispose(); this.capCleanRT.dispose(); this.closeMaterial.dispose(); this.hRT.dispose(); this.vRT.dispose();
    this.countMaterial.dispose(); this.capMaterial.dispose(); this.distMaterial.dispose(); this.composite.dispose(); this.quad.dispose();
  }
}

// ---------------------------------------------------------------------------------------------------------
// The cut surface. All lengths are metres; q is the position on the plane.
const COMPOSITE_FS = /* glsl */`
  uniform sampler2D tColor, tCap, tDist;
  uniform vec4 uPlane; uniform vec3 uB1, uB2; uniform mat4 uInvProj, uCamWorld; uniform vec3 uCamPos;
  uniform float uRpx, uFocalPx; uniform vec3 uLightDir, uLightCol; uniform float uAmbient; uniform int uDebug; uniform sampler2D tCount, tSkin;
  uniform sampler2D tDepth; uniform float uNear, uFar, uDissect;
  varying vec2 vUv;
  float gFat = 0.0;                                       // 1 inside the subcutaneous fat layer, 0 beyond it

  vec3 srgb(float r, float g, float b){ return pow(vec3(r, g, b), vec3(2.2)); }
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  // cellular noise: x = distance to the nearest cell centre, y = to the second, z = hash of the nearest cell
  vec3 worley(vec2 p){
    vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)); float hh = h21(i + g);
      vec2 o = vec2(hh, fract(hh * 37.7)) * 0.8 + 0.1;
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; id = hh; } else if (d < d2) d2 = d;
    }
    return vec3(d1, d2, id);
  }

  float gPw;                                              // metres per pixel on the plane
  float vis(float L){ return smoothstep(0.7, 2.5, L / gPw); }   // can a feature of size L be resolved?

  struct Surf { vec3 col; float h; float gloss; float shin; };

  Surf sBone(vec2 q, float dAny){
    Surf s; vec3 cort = srgb(0.94, 0.87, 0.74), marrowRed = srgb(0.80, 0.34, 0.30), salmon = srgb(0.93, 0.66, 0.58);
    float tc = 0.0022 + 0.0016 * vn(q * 70.0);                             // cortical shell thickness
    float inner = smoothstep(tc, tc + 0.0015, dAny);
    vec3 w = worley(q / 0.0013 + 3.0 * vn(q * 300.0));
    float blotch = fbm(q * 26.0);                                          // red marrow comes in soft patches
    float pore = smoothstep(0.05, 0.24, w.y - w.x) * vis(0.0013);
    vec3 trab = mix(cort * vec3(1.0, 0.92, 0.88), salmon, 0.35 + 0.5 * blotch);
    trab = mix(trab, marrowRed, mix(0.3 * blotch, pore * (0.25 + 0.75 * smoothstep(0.35, 0.75, blotch)), vis(0.0013)));
    trab *= 0.92 + 0.16 * fbm(q * 160.0);
    s.col = mix(cort * (0.94 + 0.1 * fbm(q * 220.0)), trab, inner);
    s.h = -0.00035 * pore * inner; s.gloss = mix(0.10, 0.22, inner); s.shin = 40.0;
    return s;
  }

  Surf sMuscle(vec2 q, float dAny, vec2 fd, float mag, vec3 base){
    Surf s;
    float a = dot(q, fd), c = dot(q, vec2(-fd.y, fd.x));
    // cut along the fibres: long fascicles; cut across them: polygonal bundles
    float s1 = vn(vec2(c / 0.0008, a / 0.028)), s2 = vn(vec2(c / 0.0030, a / 0.085));
    float streak = mix(0.5, s2, vis(0.003)) * 0.55 + mix(0.5, s1, vis(0.0008)) * 0.45;
    float septa = smoothstep(0.44, 0.5, abs(fract(c / 0.0052 + 1.6 * vn(vec2(c / 0.015, a / 0.11))) - 0.5)) * vis(0.0052);
    vec3 longCol = base * mix(0.70, 1.28, streak); float longH = -0.00016 * (1.0 - streak);
    vec3 w = worley(q / 0.0021);
    float edge = smoothstep(0.10, 0.02, w.y - w.x) * vis(0.0021);
    vec3 crossCol = base * mix(0.82, 1.16, w.z); float crossH = -0.00022 * edge;
    float k = smoothstep(0.30, 0.75, mag);
    s.col = mix(crossCol, longCol, k);
    float line = mix(edge, septa * 0.7, k);
    s.col = mix(s.col, srgb(0.86, 0.62, 0.52), line * 0.4);
    s.col = mix(srgb(0.90, 0.78, 0.68), s.col, smoothstep(0.0002, 0.0007, dAny) * 0.9 + 0.1);   // epimysium
    s.h = mix(crossH, longH, k); s.gloss = 0.30; s.shin = 55.0;
    return s;
  }

  Surf sTendon(vec2 q, vec2 fd, float mag){
    Surf s; float a = dot(q, fd), c = dot(q, vec2(-fd.y, fd.x));
    float st = mix(vn(q / 0.0006), vn(vec2(c / 0.0006, a / 0.05)), smoothstep(0.3, 0.75, mag));
    st = mix(0.5, st, vis(0.0006));
    s.col = srgb(0.93, 0.88, 0.76) * mix(0.84, 1.06, st) * (0.95 + 0.1 * fbm(q * 60.0));
    s.h = -0.00008 * (1.0 - st); s.gloss = 0.45; s.shin = 80.0;
    return s;
  }

  // skin class = everything inside the body that no organ claims: skin, subcutaneous fat, loose connective tissue
  Surf sFill(vec2 q, float dOut){
    Surf s;
    vec3 epi = srgb(0.78, 0.52, 0.43), derm = srgb(0.91, 0.70, 0.60), deep = srgb(0.93, 0.82, 0.67);
    float tf = 0.0040 + 0.0045 * vn(q * 38.0);                             // fat thickness, 4 to 8.5 mm
    vec3 w = worley(q / 0.0027);
    float lob = smoothstep(0.02, 0.30, w.y - w.x);
    vec3 fat = mix(srgb(0.97, 0.88, 0.60), srgb(0.96, 0.75, 0.25) * mix(0.86, 1.10, w.z), mix(0.75, lob, vis(0.0027)));
    vec3 conn = deep * (0.90 + 0.2 * fbm(q * 110.0));
    float inFat = smoothstep(0.0016, 0.0022, dOut) * (1.0 - smoothstep(tf, tf + 0.0015, dOut));
    gFat = 1.0 - smoothstep(tf + 0.0008, tf + 0.0016, dOut);
    s.col = mix(conn, fat, inFat);
    s.col = mix(derm, s.col, smoothstep(0.0013, 0.0020, dOut));
    s.col = mix(epi, s.col, smoothstep(0.00025, 0.0005, dOut));
    s.h = 0.0004 * lob * inFat * vis(0.0027); s.gloss = mix(0.18, 0.42, inFat); s.shin = 60.0;
    return s;
  }

  // kidney: the granular cortex (its corpuscles and convoluted tubules), a thin pale capsule at its edge
  Surf sKidney(vec2 q, float dAny){
    Surf s; vec3 cortex = srgb(0.74, 0.44, 0.31);
    float gran = mix(0.5, fbm(q * 420.0), vis(0.0012));
    vec3 w = worley(q / 0.0011);                                             // the corpuscles: dark dots a fifth of a millimetre across
    float dots = smoothstep(0.32, 0.12, w.x) * vis(0.0011) * step(0.62, w.z);
    s.col = mix(cortex * (0.86 + 0.3 * gran), srgb(0.5, 0.14, 0.12), 0.55 * dots);
    s.h = 0.0; s.gloss = 0.36; s.shin = 70.0;
    return s;
  }
  // the medulla of the kidney: darker, and striped along the pyramid by the loops of Henle and collecting ducts
  Surf sMedulla(vec2 q, vec2 fd, float mag){
    Surf s; float a = dot(q, fd), c = dot(q, vec2(-fd.y, fd.x));
    float along = smoothstep(0.25, 0.7, mag);
    float stri = mix(vn(q / 0.0005), vn(vec2(c / 0.00045, a / 0.02)) * 0.6 + vn(vec2(c / 0.0016, a / 0.05)) * 0.4, along);
    stri = mix(0.5, stri, vis(0.0005));
    s.col = mix(srgb(0.42, 0.10, 0.11), srgb(0.70, 0.30, 0.27), stri);
    s.h = -0.0001 * (1.0 - stri); s.gloss = 0.4; s.shin = 70.0;
    return s;
  }

  Surf sVessel(vec2 q, float dAny, vec3 wall, vec3 lumen, float tw){
    Surf s; float inside = smoothstep(tw, tw + 0.0003, dAny);
    s.col = mix(wall, lumen, inside); s.h = -0.0003 * inside; s.gloss = mix(0.3, 0.6, inside); s.shin = 90.0;
    return s;
  }

  Surf sPlain(vec2 q, vec3 base, float cell, float amt, float gloss){
    Surf s; vec3 w = worley(q / cell);
    float edge = smoothstep(0.10, 0.02, w.y - w.x) * vis(cell);
    s.col = base * mix(1.0 - 0.5 * amt, 1.0 + 0.3 * amt, w.z * vis(cell) + 0.5 * (1.0 - vis(cell))) * (0.92 + 0.16 * fbm(q * 90.0));
    s.col = mix(s.col, base * 1.25, edge * amt * 0.6);
    s.h = -0.0002 * edge * amt; s.gloss = gloss; s.shin = 60.0;
    return s;
  }

  void main(){
    vec4 scene = texture2D(tColor, vUv);
    vec4 cap = texture2D(tCap, vUv);
    if (uDebug == 6) { vec2 sk = texture2D(tSkin, vUv).rg; gl_FragColor = vec4(sk.r > 500.0 ? 0.0 : 0.2 + sk.r * 2.0, sk.g > 500.0 ? 0.0 : 0.2 + sk.g * 2.0, 0.0, 1.0); return; }
    if (uDebug == 5) { vec4 c = texture2D(tCount, vUv); gl_FragColor = vec4(max(c.g, 0.0) * 0.5, max(-c.g, 0.0) * 0.5, 0.0, 1.0); return; }
    if (uDebug == 2) { vec4 c = texture2D(tCount, vUv); vec2 sk = texture2D(tSkin, vUv).rg; gl_FragColor = vec4((sk.g < 500.0 && sk.g < sk.r + ${SKIN_LAYER}) ? 0.7 : 0.0, c.b * 0.5, c.a * 0.5, 1.0); return; }
    if (cap.r == 0.0) { gl_FragColor = scene; return; }
    float cls = floor(cap.r * 255.0 + 0.5);
    if (uDebug == 1) { gl_FragColor = vec4(0.5 + 0.5 * cos(cls * 1.7 + vec3(0.0, 2.1, 4.2)), 1.0); return; }
    vec3 n = uPlane.xyz;
    vec4 vp = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 rdV = normalize(vp.xyz / vp.w);
    vec3 rd = normalize((uCamWorld * vec4(rdV, 0.0)).xyz);
    float t = -(dot(uCamPos, n) - uPlane.w) / dot(rd, n);
    vec3 P = uCamPos + rd * t;
    float eye = t * (-rdV.z);
    gPw = eye / uFocalPx;
    // tissue left whole may stand proud of the plane: it hides the cut behind it
    float zs = texture2D(tDepth, vUv).r * 2.0 - 1.0;
    float sceneEye = 2.0 * uNear * uFar / (uFar + uNear - zs * (uFar - uNear));
    if (uDissect > 0.5 && sceneEye < eye - 0.0003) { gl_FragColor = scene; return; }
    vec2 q = vec2(dot(P, uB1), dot(P, uB2));
    vec2 dd = texture2D(tDist, vUv).rg;
    float m = uRpx * gPw;
    float dAny = dd.r >= 0.999 ? 1.0 : dd.r * m, dOut = dd.g >= 0.999 ? 1.0 : dd.g * m;
    float ang = cap.b * 3.14159265; vec2 fd = vec2(cos(ang), sin(ang)); float mag = cap.a;

    Surf s;
    if (cls == ${id('bone')}) s = sBone(q, dAny);
    else if (cls == ${id('cartilage')}) { s = sPlain(q, srgb(0.83, 0.88, 0.93), 0.0009, 0.12, 0.6); s.shin = 110.0; }
    else if (cls == ${id('tooth')}) { s = sPlain(q, mix(srgb(0.97, 0.96, 0.92), srgb(0.93, 0.85, 0.66), smoothstep(0.001, 0.0016, dAny)), 0.001, 0.05, 0.6); }
    else if (cls == ${id('muscle')}) s = sMuscle(q, dAny, fd, mag, srgb(0.66, 0.19, 0.16));
    else if (cls == ${id('heart')}) s = sMuscle(q, dAny, fd, mag * 0.5, srgb(0.50, 0.11, 0.10));
    else if (cls == ${id('tendon')} || cls == ${id('ligament')}) s = sTendon(q, fd, mag);
    else if (cls == ${id('skin')}) s = sFill(q, dOut);
    else if (cls == ${id('fascia')}) { s = sTendon(q, fd, 0.0); s.col *= vec3(0.98, 0.95, 0.93); s.gloss = 0.3; }
    else if (cls == ${id('artery')}) s = sVessel(q, dAny, srgb(0.88, 0.40, 0.33), srgb(0.36, 0.03, 0.03), 0.0008);
    else if (cls == ${id('vein')}) s = sVessel(q, dAny, srgb(0.52, 0.47, 0.74), srgb(0.20, 0.05, 0.14), 0.0005);
    else if (cls == ${id('nerve')}) s = sPlain(q, srgb(0.96, 0.87, 0.50), 0.0005, 0.35, 0.3);
    else if (cls == ${id('brain')}) s = sPlain(q, mix(srgb(0.74, 0.62, 0.60), srgb(0.94, 0.90, 0.84), smoothstep(0.0028, 0.0036, dAny)), 0.0012, 0.08, 0.45);
    else if (cls == ${id('lung')}) { s = sPlain(q, srgb(0.86, 0.54, 0.52), 0.0013, 0.55, 0.25); }
    else if (cls == ${id('liver')}) s = sPlain(q, srgb(0.47, 0.17, 0.12), 0.0016, 0.22, 0.5);
    else if (cls == ${id('mucosa')}) s = sVessel(q, dAny, srgb(0.86, 0.52, 0.47) * (0.9 + 0.2 * fbm(q * 150.0)), srgb(0.17, 0.05, 0.05), 0.0035);
    else if (cls == ${id('gland')}) s = sPlain(q, srgb(0.82, 0.58, 0.44), 0.002, 0.3, 0.35);
    else if (cls == ${id('kidney')}) s = sKidney(q, dAny);
    else if (cls == ${id('medulla')}) s = sMedulla(q, fd, mag);
    else if (cls == ${id('white_matter')}) { s = sPlain(q, srgb(0.95, 0.92, 0.85), 0.0011, 0.05, 0.4); s.col *= 0.96 + 0.08 * fbm(q * 40.0); }
    else if (cls == ${id('eye')}) s = sPlain(q, srgb(0.78, 0.83, 0.88), 0.002, 0.03, 0.8);
    else if (cls == ${id('cornea')}) s = sPlain(q, srgb(0.74, 0.82, 0.88), 0.0004, 0.02, 0.9);          // the clear media: cornea, lens, aqueous and vitreous
    else if (cls == ${id('retina')}) s = sPlain(q, srgb(0.40, 0.12, 0.10), 0.0005, 0.1, 0.4);           // retina and choroid
    else if (cls == ${id('iris')}) s = sPlain(q, srgb(0.46, 0.25, 0.19), 0.0006, 0.15, 0.4);            // iris and ciliary body
    else s = sPlain(q, srgb(0.76, 0.44, 0.41), 0.0018, 0.2, 0.4);

    if (uDebug == 3) { gl_FragColor = vec4(s.col, 1.0); return; }
    if (uDebug == 4) { gl_FragColor = vec4(dd.r, dd.g, mag, 1.0); return; }
    // a fine dark seam where two structures meet gives the cut its definition
    s.col *= mix(1.0, smoothstep(0.0, 0.00035, dAny) * 0.25 + 0.75, vis(0.0004));

    // relief from the height field (Mikkelsen), then the scene's key light on the plane
    vec3 dPx = dFdx(P), dPy = dFdy(P);
    float dhx = dFdx(s.h), dhy = dFdy(s.h);
    vec3 r1 = cross(dPy, n), r2 = cross(n, dPx); float det = dot(dPx, r1);
    vec3 Nb = abs(det) * n - sign(det) * (dhx * r1 + dhy * r2) * 1.6;
    vec3 N = dot(Nb, Nb) > 0.0 ? normalize(Nb) : n;
    vec3 L = normalize(uLightDir), V = -rd;
    float nl = dot(N, L), wrap = clamp((nl + 0.35) / 1.35, 0.0, 1.0);
    vec3 col = s.col * (vec3(uAmbient) + uLightCol * wrap);
    float sp = pow(max(dot(N, normalize(L + V)), 0.0), s.shin) * s.gloss;
    float rim = pow(1.0 - max(dot(N, V), 0.0), 4.0) * s.gloss;
    col += uLightCol * sp * 0.9 + vec3(uAmbient) * rim * 0.35;
    // a dissection shows skin, fat and the cut organs; beyond the fat the plane opens onto what lies behind
    float alpha = 1.0;
    if (uDissect > 0.5) {
      if (cls == ${id('skin')}) alpha = gFat;
      else if (cls == ${id('fascia')}) alpha = 1.0 - smoothstep(0.0006, 0.0011, dAny);
    }
    if (any(isnan(col)) || any(isinf(col))) col = s.col;
    gl_FragColor = vec4(mix(scene.rgb, col, alpha), scene.a);
  }`;
