import { seamTest } from './seams';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { SSSPass } from './sss';
import { ATLAS_WINDOWS, customMesh, loadBytes, loadManifest, loadScan, loadSystem, type LoadedSystem, type OrganMesh } from './loader';
import { MICRO, type MicroScene } from './micro';
import { loadWarp, otherSex, shape, type Sex, type Warp } from './sex';
import { allTissueMaterials, poseUniforms, setClipPlane, setWholeClasses, sectionRemoves, patchSectionClip, sssUniforms, section, skinUniforms, setOnSkinDetail } from './materials';
import { SectionCapPass } from './section';
import type { Manifest } from './types';
import { Rig, JOINTS } from './motion';
import { DragPose } from './dragpose';
import { ALIASES, FRONT, GHOST, LAYERS, ORGANS, STUDY, TOPICS, layerLabel, type QuizTopic, type StudySystem, type View } from './study';
import { Quiz } from './quiz';
import { MotionEngine, PlayerUi } from './player';
import { BODY_MOTIONS, type BodyCtx, type BodyMotion, type BodyState } from './bodymotion';
import { muscleAction, setActionTarget, actionTarget, actionFacts, type ActionTarget } from './bodymotion/muscleaction';
import { MUSCLES as MUSCLE_ACTIONS, JOINT_ROM, muscleFor, movesOf } from './bodymotion/muscledata';
import { EXERCISES, exercisesOf, GLOW_MEANS } from './bodymotion/exercise';
import { exercisesFor, MOVEKIT_CREDIT } from './bodymotion/movekit';
import { SYS_ICONS } from './sysicons';
import { deeperFrom, entryFor, scaleBar, sceneScale, type Step } from './zoom';
import type { OrganEntry } from './types';

const ASSETS = './assets/';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------------------------------------------------------- renderer
const canvas = $<HTMLCanvasElement>('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;          // OutputPass applies ACES at the end of the chain
const scene = new THREE.Scene();
const BG = new THREE.Color(0x07080a);                 // dark studio (a vignette is laid over it in the page)
scene.background = BG;
renderer.localClippingEnabled = true;
const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 20);
camera.position.set(0.0, 1.05, 2.6);
// Render on demand. The picture only changes when the camera moves, a control is used or something finishes
// loading, so frames are drawn while such a change is in flight (plus a slow heartbeat as a safety net) instead
// of sixty times a second for a still image. `view.always` restores continuous rendering (tests, debugging).
const view = { always: false, owed: 12, /** pictures drawn so far: for measuring */ drawn: 0 };
function invalidate(frames = 4) { view.owed = Math.max(view.owed, frames); }
const controls = new OrbitControls(camera, canvas);
/** pose by dragging (dragpose.ts): made once the movement rig is built; while it is on, no motion of the body is taken up */
let dragPose: DragPose | null = null;
controls.target.set(0, 0.95, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.035;                          // close enough for the bones of the middle ear
controls.maxDistance = 6;

// image-based lighting plus one key light for shadows
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;   // until the HDRI arrives
scene.environmentIntensity = 0.75;
const key = new THREE.DirectionalLight(0xfff2e6, 1.25);
key.position.set(1.6, 2.8, 2.2);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.00015;
key.shadow.normalBias = 0.004;
key.shadow.radius = 4;
const cam = key.shadow.camera as THREE.OrthographicCamera;
cam.left = -1.3; cam.right = 1.3; cam.top = 1.3; cam.bottom = -1.3; cam.near = 0.5; cam.far = 8;
scene.add(key, key.target);
key.target.position.set(0, 0.9, 0);
const rim = new THREE.DirectionalLight(0xbcd4ff, 0.35);
rim.position.set(-2.2, 1.8, -2.0);
scene.add(rim);

// studio floor: catches the key light's shadow and fades into the backdrop
const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 64), new THREE.MeshLambertMaterial({ color: 0x16171c })   /* matte: a glossy floor glares at grazing angles */);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.003;
floor.receiveShadow = true;
(floor.material as THREE.MeshLambertMaterial).onBeforeCompile = (shader) => {
  shader.uniforms.uBg = { value: BG };
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFloorPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloorPos = (modelMatrix * vec4(position, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFloorPos; uniform vec3 uBg;')
    .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, smoothstep(0.25, 1.6, length(vFloorPos.xz)));');
};
scene.add(floor);

// HDRIs: CC0 Poly Haven sets repackaged by @pmndrs/assets (see LICENSES.md)
const HDRIS: Record<string, () => Promise<{ default: string }>> = {
  studio: () => import('@pmndrs/assets/hdri/studio.exr'),
  lab: () => import('@pmndrs/assets/hdri/lab.exr'),
  warehouse: () => import('@pmndrs/assets/hdri/warehouse.exr'),
  hall: () => import('@pmndrs/assets/hdri/hall.exr'),
  sky: () => import('@pmndrs/assets/hdri/sky.exr'),
};
async function useHdri(name: string) {
  const mod = await HDRIS[name]();
  const tex = await new EXRLoader().loadAsync(mod.default);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const env = pmrem.fromEquirectangular(tex).texture;
  scene.environment = env;
  invalidate(8);
  tex.dispose();
}
const hdriSel = $<HTMLSelectElement>('hdri');
for (const k of Object.keys(HDRIS)) hdriSel.add(new Option(k, k));
hdriSel.value = 'studio';
hdriSel.onchange = () => useHdri(hdriSel.value).catch(console.error);
useHdri('studio').catch(console.error);

// ---------------------------------------------------------------- post chain
const size = new THREE.Vector2();
renderer.getSize(size);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType }));
const sssPass = new SSSPass(scene, camera, size.x, size.y);
const gtao = new GTAOPass(scene, camera, size.x, size.y);
gtao.output = GTAOPass.OUTPUT.Default;
gtao.updateGtaoMaterial({ radius: 0.05, distanceExponent: 1, thickness: 0.6, scale: 1.2, samples: 12, distanceFallOff: 1 });
gtao.blendIntensity = 0.85;
// solid cut surfaces, drawn after ambient occlusion (which cannot see them)
const capPass = new SectionCapPass(scene, camera, size.x, size.y);
capPass.enabled = false;
capPass.lightDir.copy(key.position).sub(key.target.position).normalize();
capPass.lightColor.copy(key.color);
capPass.lightIntensity = 0.75;
capPass.ambient = 0.34;
capPass.focus = controls.target;
patchSectionClip((gtao as any).normalMaterial);
capPass.sceneDepth = sssPass.depthTexture;
const outline = new OutlinePass(size, scene, camera);
outline.edgeStrength = 4; outline.edgeGlow = 0.25; outline.edgeThickness = 1.5; outline.pulsePeriod = 0;
outline.visibleEdgeColor.set(0x7fc4ff); outline.hiddenEdgeColor.set(0x1e4a6f);
// The selected structure is also washed with the selection colour (half as strong where something stands in front
// of it): an outline alone is hard to see on a phone, and says nothing about a region inside a surface. The pass's
// own overlay only adds light, which does not show on pale tissue, so its last line is replaced by one that lays
// the colour over the picture.
outline.edgeStrength = 5; outline.edgeThickness = 2;
{
  const fill = 'finalColor += + visibilityFactor * (1.0 - maskColor.r) * (1.0 - patternColor.r);', last = 'gl_FragColor = finalColor;';
  const overlay = (outline as any).overlayMaterial as THREE.ShaderMaterial;
  if (overlay.fragmentShader.includes(fill) && overlay.fragmentShader.includes(last)) {
    overlay.fragmentShader = overlay.fragmentShader.replace(fill, 'finalColor += vec4(0.0);')
      .replace(last, 'float wash = visibilityFactor * (1.0 - maskColor.r) * 0.3; gl_FragColor = vec4(finalColor.rgb + vec3(0.22, 0.58, 1.0) * wash, wash);');
    overlay.blending = THREE.NormalBlending; overlay.premultipliedAlpha = true;   // colour + picture × (1 − wash)
  }                                                                               // (another three.js with another overlay shader: the outline alone)
}
const bloom = new UnrealBloomPass(size, 0.07, 0.4, 1.3);   // only true highlights bloom: threshold above white
const output = new OutputPass();
renderer.toneMapping = THREE.ACESFilmicToneMapping;   // OutputPass reads the renderer's tone mapping
renderer.toneMappingExposure = 0.72;
const smaa = new SMAAPass();
// Systems drawn see-through (for bearings behind the organs being studied) are left out of the passes that read
// solid surfaces: ambient occlusion, the subsurface mask and the section caps would otherwise treat them as walls.
// So is hair drawn on cards: those passes would see each card as a solid rectangle.
const ghosts: THREE.Object3D[] = [], cards: THREE.Object3D[] = [];
let shownCards: THREE.Object3D[] = [];
const hideGhosts = {
  begin() { for (const g of ghosts) g.visible = false; shownCards = cards.filter((c) => c.visible); for (const c of shownCards) c.visible = false; for (const b of motion.flows) b.visible = false; },
  end() { for (const g of ghosts) g.visible = true; for (const c of shownCards) c.visible = true; for (const b of motion.flows) b.visible = true; },
};
function solidOnly(pass: { render: (...a: any[]) => void }) { const render = pass.render.bind(pass); pass.render = (...a: any[]) => { hideGhosts.begin(); try { render(...a); } finally { hideGhosts.end(); } }; }
solidOnly(gtao); solidOnly(capPass); solidOnly(outline);   // (the outline: a see-through layer does not make what is inside it "hidden")
// Hair on cards must still stop the skin behind it from glowing through: after the subsurface mask is drawn without
// the cards, the cards alone are drawn into it in black, cut out by their own textures.
const cardMask = new Map<THREE.Texture | null, THREE.MeshBasicMaterial>();
sssPass.aux = {
  begin: hideGhosts.begin,
  end() {
    hideGhosts.end();
    if (!shownCards.length) return;
    const over = scene.overrideMaterial, auto = renderer.autoClear, mask = camera.layers.mask, kept: THREE.Material[] = [];
    for (const c of shownCards as THREE.Mesh[]) {
      const src = c.material as THREE.MeshPhysicalMaterial;
      let m = cardMask.get(src.map);
      if (!m) cardMask.set(src.map, m = new THREE.MeshBasicMaterial({ color: 0x000000, map: src.map, alphaTest: src.alphaTest, side: THREE.DoubleSide }));
      kept.push(c.material as THREE.Material); c.material = m; c.layers.enable(1);
    }
    scene.overrideMaterial = null; renderer.autoClear = false; camera.layers.set(1);
    renderer.render(scene, camera);
    camera.layers.mask = mask; renderer.autoClear = auto; scene.overrideMaterial = over;
    (shownCards as THREE.Mesh[]).forEach((c, i) => { c.material = kept[i]; });
  },
};
composer.addPass(sssPass);
composer.addPass(gtao);
composer.addPass(capPass);
composer.addPass(outline);
composer.addPass(bloom);
composer.addPass(output);
composer.addPass(smaa);

// ---------------------------------------------------------------- motion: what moves in a microscopic scene, or on the body (player.ts, bodymotion/)
/** set when something has been moved by the motion: the labels are brought after it on the next frame */
let motionMoved = false;
const motion: MotionEngine = new MotionEngine({
  root: () => (bodyNow ? body : systems.get('micro')!.group),
  show: (m, on) => { m.userData.away = !on; m.visible = on && (m.userData.vis0 ?? true); },
  changed: () => { motionMoved = true; invalidate(2); },
  look: (meshes, box, from) => { const v = (from ?? motion.scene?.view) as View | undefined; if (box) frame(box.applyMatrix4((bodyNow ? body : systems.get('micro')!.group).matrixWorld), v, 1.15); else if (meshes.length) frameMeshes(meshes, v, 1.25); },
  // (a walking body is raised and lowered so that a foot stays on the floor; 0 puts it back where the movement rig has it)
  lift: (y) => { body.position.set(rig?.rootOffset.x ?? 0, (rig?.rootOffset.y ?? 0) + y, rig?.rootOffset.z ?? 0); },
  // (and turned and swayed with the pelvis: walking in three dimensions; the identity puts it back)
  turn: (q, v) => { body.quaternion.copy(q); body.position.set((rig?.rootOffset.x ?? 0) + v.x, (rig?.rootOffset.y ?? 0) + v.y, (rig?.rootOffset.z ?? 0) + v.z); body.updateWorldMatrix(true, false); },   // (its own matrix now, so that a phase's frame, placed in the body, lands where the body is: a push-up lies down)
}, [{ material: (gtao as any).normalMaterial, normals: true }, { material: outline.depthMaterial, normals: false }, { material: outline.prepareMaskMaterial, normals: false }]);
const playerUi = new PlayerUi($('player'));
motion.bind(playerUi);
// a phase of a motion of the body may offer the way down the zoom ladder from a structure it is about (the ovary to its follicle)
playerUi.deeper = (ref) => {
  let step: Step | undefined;
  if (ref.startsWith('µ:')) step = { to: ref.slice(2), why: '' };
  else { const m = meshesOf(entries(ref)).find((x) => !otherSex(x.userData.organ, sex)); step = m ? entryFor(m.userData.organ).to[0] : undefined; }
  const s = step && MICRO.find((x) => x.key === step!.to);
  return s && step ? { label: `Under the microscope: ${s.title.replace(': ', ' – ')}`, go: () => { motion.pause(); goDeeper(step!); } } : null;
};
/** a moving scene stopped at one moment for a quiz question about its phases */
let quizPose: { key: string; t: number } | null = null;
/** The motion on screen is that of the scene on screen: taken up when a scene that moves is opened, let go when it is left. */
function syncMotion() {
  if (syncBodyMotion()) return;
  const s = quizPose ? MICRO.find((x) => x.key === quizPose!.key) : microNow(), want = s?.motion ? s : null;
  if (want !== motion.scene) { if (want) motion.attach(want, meshesOf(byParent.get(microRef(want)) ?? []), !quizPose); else motion.detach(); }
  if (want && quizPose && want === motion.scene) { motion.pause(); motion.follow = true; motion.phase = -1; motion.set(quizPose.t); }   // (and the view goes where that phase looks)
}

// ---- motions of the body (bodymotion/): carried by a study view or an opened organ, built from the body as it is loaded
/** the motion of the body that is on screen: which, its states as built, and what it was taken up with (so that it is taken up again when that changes) */
let bodyNow: { bm: BodyMotion; states: BodyState[]; state: number; sig: string } | null = null;
/** the state each motion was last left in, and its states as last built (for one body, from one set of structures) */
const bodyState = new Map<string, number>(), bodyBuilt = new Map<string, { sig: string; states: BodyState[] | null }>(), bodyAsked = new Set<string>();
/** The body as a motion is built from it: every structure where it stands at rest, in the body's frame. */
const bodyCtx = (): BodyCtx => {
  const v = new THREE.Vector3(), rest = (m: OrganMesh) => { m.updateMatrix(); return m.matrix; };
  const of = (ref: string) => meshesOf(entries(ref)).filter((m) => !otherSex(m.userData.organ, sex));
  return {
    sex,
    points(ref, max) {
      const l = of(ref), total = l.reduce((a, m) => a + m.geometry.attributes.position.count, 0), step = max ? Math.max(1, Math.floor(total / max)) : 1, out: number[] = [];
      let k = 0;
      for (const m of l) { const p = m.geometry.attributes.position, mat = rest(m); for (let i = 0; i < p.count; i++, k++) if (k % step === 0) { v.fromBufferAttribute(p, i).applyMatrix4(mat); out.push(v.x, v.y, v.z); } }
      return Float32Array.from(out);
    },
    surfaces(ref) {
      return of(ref).map((m) => {
        const p = m.geometry.attributes.position, mat = rest(m), positions = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mat); positions[i * 3] = v.x; positions[i * 3 + 1] = v.y; positions[i * 3 + 2] = v.z; }
        return { positions, index: m.geometry.index ? (m.geometry.index.array as ArrayLike<number>) : Array.from({ length: p.count }, (_, i) => i) };
      });
    },
  };
};
/** the states of a motion of the body, built once for the body and the structures that are loaded; null while it cannot be built */
function bodyStates(bm: BodyMotion): BodyState[] | null {
  const sig = `${sex}|${bm.needs.map((r) => meshesOf(entries(r)).length).join(',')}|${bm.sig?.() ?? ''}`, hit = bodyBuilt.get(bm.key);
  if (hit && hit.sig === sig) return hit.states;
  if (motion.scene && bodyNow) { motion.detach(); bodyNow = null; }  // (it is built from the body at rest)
  let states: BodyState[] | null = null;
  if (bm.needs.every((r) => meshesOf(entries(r)).length)) { const t0 = performance.now(); try { states = bm.build(bodyCtx()); } catch (e) { console.warn(`motion of the body, ${bm.key}:`, e); } console.info(`${bm.key}: built in ${Math.round(performance.now() - t0)} ms`); }
  bodyBuilt.set(bm.key, { sig, states });
  return states;
}
/** which motion of the body belongs on screen now, if any: that of a quiz question, of the opened organ, or of the study view */
function bodyWanted(): { bm: BodyMotion; state?: string } | null {
  if (quizPose) { const [kind, key, state] = quizPose.key.split(':'), bm = kind === 'body' ? BODY_MOTIONS.find((b) => b.key === key) : undefined; return bm ? { bm, state } : null; }
  if (dragPose?.on) return null;                                       // (posing by dragging: the pose stays while views are browsed)
  if (tab !== 'explore') return null;                                  // (the other pages cut, pose and take apart the body as built)
  if (actionTarget() && !microNow()) return { bm: muscleAction };      // a muscle's action, or a joint's range, chosen on its card
  if (focus) { const bm = focus.quiz || microNow() ? undefined : BODY_MOTIONS.find((b) => b.organs.includes(focus!.title)); return bm ? { bm } : null; }
  const bm = study ? BODY_MOTIONS.find((b) => b.study.includes(study!.key)) : undefined;
  return bm ? { bm } : null;
}
/** The player sits at the top of the Explore page; for a quiz question about a motion of the body its graphs go to the quiz page. */
function placePlayer(inQuiz: boolean) { const el = $('player'), to = inQuiz ? $('quiz') : $('selection'); if (el.nextElementSibling !== to) to.before(el); if (actCard.nextElementSibling !== el) el.before(actCard); }
/** Take up, keep or let go the motion of the body. True if one is (or is about to be) on screen, so that no scene's motion is looked for. */
function syncBodyMotion(): boolean {
  const want = bodyWanted();
  if (!want) { if (bodyNow) { motion.detach(); bodyNow = null; placePlayer(false); } return false; }
  const { bm } = want;
  if (!bm.needs.every((r) => meshesOf(entries(r)).length)) {         // what it is built from has not all arrived: fetch it, and come back
    if (!bodyAsked.has(bm.key)) { bodyAsked.add(bm.key); need(bm.needs).then(() => { bodyAsked.delete(bm.key); syncMotion(); }, () => { bodyAsked.delete(bm.key); }); }
    if (bodyNow) { motion.detach(); bodyNow = null; }
    return true;
  }
  if (rig?.posed) { rig.reset(); $<HTMLInputElement>('heel').value = '0'; poseChanged(); }   // (a motion of the body starts from the body at rest)
  const states = bodyStates(bm);
  if (!states) { if (bodyNow) { motion.detach(); bodyNow = null; } return true; }
  const shown = states.filter((x) => !x.hidden);
  const state = want.state ? states.findIndex((x) => x.key === want.state) : states.indexOf(shown[Math.min(shown.length - 1, bodyState.get(bm.key) ?? 0)]);
  if (state < 0) return true;
  const all = allMeshes(), sig = `${bm.key}|${states[state].key}|${sex}|${all.length}|${quizPose ? 'quiz' : ''}`;
  if (!bodyNow || bodyNow.sig !== sig || bodyNow.states !== states) {
    const again = bodyNow && bodyNow.bm === bm && bodyNow.state === state && !quizPose ? { t: motion.t, playing: motion.playing } : bodyNow && !quizPose ? { t: 0, playing: motion.playing } : {};
    motion.detach();
    bodyNow = { bm, states, state, sig };
    placePlayer(!!quizPose);
    motion.attach({ key: `body:${bm.key}:${states[state].key}`, motion: states[state].motion, view: FRONT }, all, true, {
      find: (ref) => meshesOf(entries(ref)), world: true, bare: !!quizPose, ...again,
      states: quizPose ? undefined : { names: shown.map((x) => x.name), now: shown.indexOf(states[state]), pick: (i) => setBodyState(i) },
    });
  }
  if (quizPose) { motion.pause(); motion.set(quizPose.t); }
  return true;
}
// ---- a muscle's action, or a joint's range of motion (bodymotion/muscleaction.ts): chosen on a muscle's card or a system's
/** what the action shows, in words, above the player */
const actCard = document.createElement('section');
actCard.id = 'action'; actCard.className = 'action-card'; actCard.hidden = true;
$('player').before(actCard);
/** Show a muscle's action (on its side), or a joint's range of motion; null to stop. */
function startAction(t: ActionTarget | null) {
  if (t) dragPose?.setOn(false);                          // (a muscle's action moves the body itself, from rest)
  setActionTarget(t);
  if (t) { bodyState.set('muscleaction', 0); if (tab !== 'explore') setTab('explore'); }
  renderAction();
  syncMotion();
  if (t && bodyNow?.bm === muscleAction) { motion.step(0); motion.play(); if (sheetState === 'shut') setSheet('peek'); }   // (from its first step, whose view turns to the joint)
  else if (t?.muscle && !movesOf(MUSCLE_ACTIONS.find((m) => m.key === t.muscle)!).length) setSheet('open');   // (a muscle this model cannot move yet: what it does is in words, on the opened card)
  if (!t && cardEmpty()) setSheet('shut');
}
function renderAction() {
  const t = actionTarget();
  // nothing chosen yet, but a muscle is tapped while another motion's player stands above its card (walking, in the muscular view): offer its action here, where it is seen
  const offer = !t && selected && tab === 'explore' && !$('player').hidden ? actionOf(selected.userData.organ) : null;
  actCard.hidden = !t && !offer;
  if (offer) {
    actCard.innerHTML = `<div class="act-head"><b>${esc(offer.e.name)}</b> <small class="muted">(${offer.side === 'l' ? 'left' : 'right'})</small><button class="act-go pri">${movesOf(offer.e).length ? 'Show action' : 'What it does'}</button></div>`;
    actCard.querySelector<HTMLButtonElement>('.act-go')!.onclick = () => startAction({ muscle: offer.e.key, side: offer.side });
    return;
  }
  if (!t) { actCard.innerHTML = ''; return; }
  if (t.exercise) {
    const ex = EXERCISES.find((e) => e.key === t.exercise);
    actCard.innerHTML = `<div class="act-head"><b>${esc(ex?.name ?? 'Exercise')}</b><button class="act-stop" aria-label="Stop the exercise">Stop</button></div>
      <div class="chips-wrap act-ex">${EXERCISES.map((e) => `<button data-ex="${e.key}" class="${e.key === t.exercise ? 'on' : ''}">${esc(e.name.replace(/ \(.*\)$/, ''))}</button>`).join('')}</div>
      <p class="muted act-src"><span class="act-key"><i style="background:#ffcc1f"></i>prime mover <i style="background:#73f266"></i>synergist <i style="background:#b880ff"></i>stabiliser <i style="background:#3380ff"></i>antagonist (stretched)</span> ${esc(GLOW_MEANS)} Its peak is measured where a study gave it, else derived from the muscle's role (the player's note says which); its time course is drawn. ${esc(ex?.chainWhy ?? '')}</p>`;
    for (const b of actCard.querySelectorAll<HTMLButtonElement>('[data-ex]')) b.onclick = () => startAction({ exercise: b.dataset.ex!, side: 'r' });
    actCard.querySelector<HTMLButtonElement>('.act-stop')!.onclick = () => startAction(null);
    return;
  }
  const sideName = t.side === 'l' ? 'left' : 'right';
  const entry = t.muscle ? MUSCLE_ACTIONS.find((m) => m.key === t.muscle) : undefined;
  if (entry) {
    const f = actionFacts(entry), mv = f.moves[0];
    const syn = mv ? f.synergists(mv.key, t.side) : [], ant = mv ? f.antagonists(mv.key, t.side) : [];
    actCard.innerHTML = `<div class="act-head"><b>${esc(entry.name)}</b> <small class="muted">(${sideName})</small><button class="act-stop" aria-label="Stop showing the action">Stop</button></div>
      <dl class="act-facts">
        <dt>Moves</dt><dd>${f.moves.map((m) => `${esc(m.name)}${m.prime ? '' : ' (helps)'} <span class="muted">· normal ${esc(m.range)}</span>`).join('<br>') || 'nothing that can be shown here'}</dd>
        ${f.other ? `<dt>Also</dt><dd>${esc(f.other)}</dd>` : ''}
        ${syn.length ? `<dt>With it</dt><dd>${esc(syn.join(', '))}</dd>` : ''}
        ${ant.length ? `<dt>Against it</dt><dd>${esc(ant.join(', '))}</dd>` : ''}
        <dt>Nerve</dt><dd>${esc(f.nerve)} <span class="muted">· ${esc(f.roots)}</span></dd>
        <dt>Origin</dt><dd>${esc(f.origin)}</dd><dt>Insertion</dt><dd>${esc(f.insertion)}</dd>
        ${exercisesOf(entry.key).length ? `<dt>Exercises</dt><dd class="chips-wrap act-ex">${exercisesOf(entry.key).map((x) => `<button data-ex="${x.key}">${esc(x.name.replace(/ \(.*\)$/, ''))} <small class="muted">${ROLE_WORD[x.role]}</small></button>`).join('')}</dd>` : ''}
      </dl>
      <p class="muted act-src">${f.moves.length ? '<span class="act-key"><i style="background:#ffcc1f"></i>this muscle <i style="background:#73f266"></i>helping <i style="background:#3380ff"></i>against it (stretched)</span> The chips below: each movement it makes, then the whole range of its joint. ' : 'Not shown moving: the fingers, the toes, the shoulder blade, the trunk and the jaw cannot be moved here yet. '}Ranges: AAOS normal values. Nerves and roots: standard textbook values (roots differ by a level between books).</p>`;
  } else {
    const j = JOINT_ROM.find((x) => x.joint === t.joint);
    actCard.innerHTML = `<div class="act-head"><b>Range of motion: ${esc(j?.label.toLowerCase() ?? '')}</b> <small class="muted">(${sideName})</small><button class="act-stop" aria-label="Stop">Stop</button></div>
      <p class="muted act-src">Each movement from the neutral position to the end of its normal range (AAOS) and back. Tap a muscle on the body to see what moves it.</p>`;
  }
  actCard.querySelector<HTMLButtonElement>('.act-stop')!.onclick = () => startAction(null);
  for (const b of actCard.querySelectorAll<HTMLButtonElement>('[data-ex]')) b.onclick = () => startAction({ exercise: b.dataset.ex!, side: 'r' });
}
const ROLE_WORD = { prime: 'prime mover', syn: 'synergist', stab: 'stabiliser', ant: 'antagonist' } as const;
/** "Exercises that work it" on a muscle's card: the curated ones shown on the body, and MoveKit's list (loaded when asked) */
function fillExercises(el: HTMLElement, key: string) {
  const mine = exercisesOf(key);
  el.innerHTML = mine.length ? `<label>Shown on the body</label><div class="chips-wrap">${mine.map((x) => `<button data-ex="${x.key}">${esc(x.name.replace(/ \(.*\)$/, ''))} <small class="muted">${ROLE_WORD[x.role]}</small></button>`).join('')}</div>` : '';
  for (const b of el.querySelectorAll<HTMLButtonElement>('[data-ex]')) b.onclick = () => startAction({ exercise: b.dataset.ex!, side: 'r' });
  exercisesFor(key).then((r) => {
    if (!r || !el.isConnected) return;
    const row = (x: { name: string; equipment: string }) => `<li>${esc(x.name)} <small class="muted">· ${esc(x.equipment)}</small></li>`;
    el.insertAdjacentHTML('beforeend', `<label>Exercises that work it</label>
      <p class="hint">Tagged with ${esc(r.groups.join(', '))}${r.broad ? ' (a group of many muscles: the list is for the group, not this muscle alone)' : ''}. Groups are coarse, and the tags are MoveKit's, not EMG.</p>
      <ul class="ex-list">${r.main.map(row).join('')}</ul>${r.mainCount > r.main.length ? `<p class="hint">and ${r.mainCount - r.main.length} more as the main group</p>` : ''}
      ${r.help.length ? `<label>Where it helps</label><ul class="ex-list">${r.help.map(row).join('')}</ul>${r.helpCount > r.help.length ? `<p class="hint">and ${r.helpCount - r.help.length} more</p>` : ''}` : ''}
      ${r.leftOut ? `<p class="hint">Left out: ${r.leftOut} stretches, mobility drills, cardio, tests or mis-tagged rows MoveKit tags with the same group${r.groups.length > 1 ? 's' : ''} (not strengthening exercises).</p>` : ''}
      <p class="hint">${esc(MOVEKIT_CREDIT)}.</p>`);
  }, () => {});
}
/** the action of a structure, if it is a muscle in the table: its entry and side */
function actionOf(o: OrganMesh['userData']['organ']) { const e = o.system === 'muscular' ? muscleFor(o.name, o.parents) : undefined; return e ? { e, side: (o.side ?? 'r') as 'l' | 'r' } : null; }
/** choose one of the states of the motion of the body that is on screen */
function setBodyState(i: number) { if (!bodyNow) return; bodyState.set(bodyNow.bm.key, i); syncMotion(); if (labelsOn) labelsDirty = true; }


/** How much of the picture the controls cover on each side, in CSS pixels: the body is centred in what is left. */
const inset = { top: 0, right: 0, bottom: 0, left: 0 };
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const dx = (inset.left - inset.right) / 2, dy = (inset.top - inset.bottom) / 2;
  if (dx || dy) camera.setViewOffset(w, h, -dx, -dy, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  composer.setSize(w, h);
  sssPass.setSize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
  capPass.setSize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
}
addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- state
let manifest: Manifest;
const systems = new Map<string, LoadedSystem>();
/** every system hangs under this group: the movement rig lifts the whole body through it (heel raise) */
const body = new THREE.Group();
scene.add(body);
skinUniforms.uRestOrigin.value = body.position;          // the skin's fine relief is laid in the body's own frame (materials.ts)
skinUniforms.uRestQ.value = body.quaternion as unknown as THREE.Vector4;   // (and turned with it: walking turns the whole body)
setOnSkinDetail(() => invalidate(4));
let rig: Rig | null = null;
/** every mesh of the body (the microscopic scenes are not part of it: the movement rig must not carry them) */
const allMeshes = () => { const out: OrganMesh[] = []; for (const s of systems.values()) if (s.name !== 'micro') out.push(...s.meshes); return out; };
const sysOpacity = new Map<string, number>();
const sysVisible = new Map<string, boolean>();
/** systems of which only some structures are drawn (a study view shows the pancreas without the rest of the gut) */
const sysOnly = new Map<string, Set<string>>();
/** an organ opened on its own, or a quiz scene: only these meshes are drawn, with `ghost` systems see-through behind */
let focus: { meshes: Set<OrganMesh>; ghost: Map<string, number>; title: string; quiz: boolean } | null = null;
/** structures taken away one at a time, most recent last */
const removed: { name: string; meshes: OrganMesh[] }[] = [];
let study: StudySystem | null = null;
/** The opening view, and Whole body: the body in a glass skin with its organs, vessels and nerves inside. */
const OVERVIEW = {
  /** loaded in this order: the outline first, then what is inside it, the largest last */
  layers: { integumentary: 0.2, respiratory: 1, digestive: 1, urinary: 1, cardiovascular: 1, nervous: 1 } as Record<string, number>,
  // (the lungs without the pleura that wraps them in white, the gut without the peritoneal sheets that hang in front of it)
  only: { respiratory: ['Respiratory system.g'], digestive: ['Digestive canal.g', 'Liver+', 'Gallbladder', 'Pancreas+'] } as Record<string, string[]>,
  /** named by Labels on the whole body: the large organs */
  labels: [['Brain', 'Brain.g'], ['Heart', 'Heart.g'], ['Right lung', 'Right lung.g'], ['Left lung', 'Left lung.g'], ['Liver', 'Liver+'], ['Stomach', 'Stomach'], ['Small intestine', 'Small intestine.g'], ['Large intestine', 'Large intestine.g'], ['Kidneys', 'Kidney'], ['Urinary bladder', 'Urinary bladder']] as [string, string][],
  pad: 1.04,
};
/** the overview is on screen (no system chosen since, no layer turned on or off by hand) */
let overview = false;
/** set while the card lists the organs and scenes to open (Tools, Browse) */
let browsing = false;
let sex: Sex = 'm';
let warp: Warp | null = null;
/** the skin of the sex that is not shown, once it has been loaded */
const otherSkin = new Map<Sex, LoadedSystem>();
let peel = 0;
let glassOn = true;            // a see-through skin drawn as cool glass, bright at its outline (off: plain see-through skin)
let showAttachments = false;   // muscle origin/insertion footprints (Z-Anatomy .ol/.or/.el/.er) are hidden until asked for
let selected: OrganMesh | null = null;
type Tab = 'explore' | 'dissect' | 'cut' | 'move' | 'quiz';
let tab: Tab = 'explore';
const phone = matchMedia('(max-width: 720px)');
const status = $('status');
let statusTimer = 0;
function say(text: string) { status.textContent = text; status.classList.remove('idle'); clearTimeout(statusTimer); statusTimer = window.setTimeout(() => status.classList.add('idle'), 2600); }
const toast = $('toast');
let toastTimer = 0;
function tell(text: string) { toast.textContent = text; toast.hidden = false; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { toast.hidden = true; }, 1900); }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

function applyVisibility() {
  invalidate();
  labelsDirty = true;
  ghosts.length = 0;
  const order = manifest.peel_order;
  const eyeballsShown = !focus && (sysVisible.get('nervous') ?? false) && systems.has('nervous') && !sysOnly.has('nervous');
  for (const [name, sys] of systems) {
    const ghost = focus?.ghost.get(name);
    let op: number, vis: boolean;
    if (focus) { op = ghost ?? 1; vis = ghost !== undefined || sys.meshes.some((m) => focus!.meshes.has(m)); }
    else {
      const i = order.indexOf(name);
      const peelFade = i < 0 ? 1 : THREE.MathUtils.clamp(1 - (peel * order.length - i), 0, 1);
      op = (sysOpacity.get(name) ?? 1) * peelFade;
      vis = (sysVisible.get(name) ?? false) && op > 0.002;
    }
    sys.group.visible = vis;
    if (vis && op < 0.5) ghosts.push(sys.group);
    const only = focus ? undefined : sysOnly.get(name);
    for (const m of sys.meshes) {
      const organ = (m.userData.organ.role ?? 'organ') === 'organ';
      const wanted = focus ? organ && (ghost !== undefined || focus.meshes.has(m)) : only ? only.has(m.userData.zid) : showAttachments || organ;
      m.visible = vis && !m.userData.hidden && wanted && !otherSex(m.userData.organ, sex);
      // a see-through skin is its outer wall alone: with the inner one too, each patch would be blended twice, and unevenly
      if (op < 0.5 && m.material.userData.tissue === 'skin_in') m.visible = false;
      const mat = m.material;
      const clear = mat.userData.clear ?? 1;                   // the cornea and lens stay see-through
      mat.transparent = op * clear < 0.999;
      mat.opacity = op * clear;
      mat.depthWrite = op * clear > 0.5;
      if (mat.userData.soft) { mat.transparent = true; mat.depthWrite = false; }
      const glass = mat.userData.uniforms?.uGlass;             // a see-through skin is drawn as glass (Help: glass skin)
      if (glass) glass.value = glassOn && name === 'integumentary' && op < 0.5 ? 1 : 0;
      m.castShadow = op * clear > 0.5 && !m.userData.cards;   // a see-through layer (or a clear part: cornea, pericardium) casts no shadow on what it surrounds
      // the eyes that come with the skin give way to the anatomical eyeballs when the nerves are shown
      if (m.userData.zid.startsWith('eye-surface') && eyeballsShown) m.visible = false;
      m.userData.vis0 = m.visible;
      if (m.userData.away) m.visible = false;                 // (a moment of a motion in which this part is not there)
    }
  }
  floor.visible = !(focus && microOf(focus.meshes.values().next().value));                           // cells are not standing on anything
  syncLayers();
  syncMotion();
}
/** what a tap can land on: what is drawn solid (a see-through system is there for bearings, not for picking) */
function tappable() {
  const out: OrganMesh[] = [];
  for (const [name, s] of systems) {
    if (!s.group.visible) continue;
    if (focus ? focus.ghost.has(name) && !s.meshes.some((m) => focus!.meshes.has(m)) : (sysOpacity.get(name) ?? 1) < 0.5) continue;
    for (const m of s.meshes) if (m.visible && (!focus || focus.meshes.has(m))) out.push(m);
  }
  return out;
}

// ---------------------------------------------------------------- structures by name
let organs: OrganEntry[] = [];
const byName = new Map<string, OrganEntry[]>(), byParent = new Map<string, OrganEntry[]>(), bySystem = new Map<string, OrganEntry[]>();
const byId = new Map<string, OrganMesh[]>();
function indexManifest() {
  organs = Object.values(manifest.organs).filter((o) => (o.role ?? 'organ') === 'organ');
  const push = (map: Map<string, OrganEntry[]>, k: string, o: OrganEntry) => { const l = map.get(k); if (l) l.push(o); else map.set(k, [o]); };
  for (const o of organs) { push(byName, o.name, o); push(bySystem, o.system, o); for (const p of o.parents) push(byParent, p, o); }
}
/** The structures a reference names: see study.ts for the forms a reference takes. */
function entries(ref: string): OrganEntry[] {
  let r = ref, side: string | null = null;
  const m = /@([lrm])$/.exec(r);
  if (m) { side = m[1]; r = r.slice(0, -2); }
  let hit: OrganEntry[];
  if (r.startsWith('sys:')) hit = bySystem.get(r.slice(4)) ?? [];
  else if (r.endsWith('.g')) hit = byParent.get(r) ?? [];
  else if (r.endsWith('+')) hit = [...(byName.get(r.slice(0, -1)) ?? []), ...(byParent.get(r.slice(0, -1)) ?? [])];
  else hit = byName.get(r) ?? [];
  return side ? hit.filter((o) => (side === 'm' ? o.side === null : o.side === side)) : hit;
}
const meshesOf = (list: OrganEntry[]) => { const out: OrganMesh[] = []; for (const o of list) { const l = byId.get(o.id); if (l) out.push(...l); } return out; };
/** The meshes of these references, loading the systems they are in. */
async function need(refs: string[]): Promise<OrganMesh[]> {
  const cells: OrganMesh[] = [];                                    // `µ:scene` or `µ:scene:part`: of a microscopic scene, made on the spot
  for (const r of refs) {
    if (!r.startsWith('µ:')) continue;
    const at = r.indexOf(':', 2), s = MICRO.find((x) => x.key === (at < 0 ? r.slice(2) : r.slice(2, at)));
    if (s) { await readyMicro(s); const all = buildMicro(s); cells.push(...(at < 0 ? all : all.filter((m) => m.userData.organ.name === r.slice(at + 1)))); }
  }
  if (cells.length) applyVisibility();
  const list = [...new Set(refs.filter((r) => !r.startsWith('µ:')).flatMap(entries))];
  await Promise.all([...new Set(list.map((o) => o.system))].map((s) => ensureLoaded(s)));
  return [...cells, ...meshesOf(list)];
}
function boxOf(meshes: Iterable<OrganMesh>) {
  const box = new THREE.Box3(), one = new THREE.Box3();
  for (const m of meshes) { if (m.userData.hidden) continue; one.setFromObject(m); box.union(one); }
  return box;
}

// ---------------------------------------------------------------- camera: framing and flight
let flight: { from: THREE.Vector3; to: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; d0: number; d1: number; start: number; ms: number } | null = null;
/** the last view the app chose, kept until she moves the camera herself: it is fitted again when the sheet opens or closes */
let auto: { box: THREE.Box3; view: View; pad: number } | null = null;
controls.addEventListener('start', () => { flight = null; auto = null; motion.follow = false; });
function flyTo(position: THREE.Vector3, target: THREE.Vector3, ms = 520) {
  const o0 = camera.position.clone().sub(controls.target), o1 = position.clone().sub(target);
  flight = { from: o0.clone().normalize(), to: o1.clone().normalize(), t0: controls.target.clone(), t1: target.clone(), d0: o0.length(), d1: o1.length(), start: performance.now(), ms };
  if (ms <= 0) stepFlight(performance.now() + 1);
  invalidate(8);
}
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();
function stepFlight(now: number) {
  if (!flight) return;
  const k = flight.ms <= 0 ? 1 : Math.min(1, (now - flight.start) / flight.ms), e = k * k * (3 - 2 * k);
  _q.setFromUnitVectors(flight.from, flight.to);
  const dir = flight.from.clone().applyQuaternion(_qi.identity().slerp(_q, e));
  controls.target.lerpVectors(flight.t0, flight.t1, e);
  camera.position.copy(controls.target).addScaledVector(dir, THREE.MathUtils.lerp(flight.d0, flight.d1, e));
  if (k >= 1) flight = null;
  invalidate(3);
}
/** Put a box in the middle of the part of the screen the controls leave free, seen from `view`. */
function frame(box: THREE.Box3, view: View = FRONT, pad = 1.15, ms = 520) {
  if (box.isEmpty()) return;
  auto = { box: box.clone(), view, pad };
  const c = box.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(...view).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(dir);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = dir.clone().cross(right);
  let ex = 0, ey = 0, ez = 0;
  const d = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    d.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c);
    ex = Math.max(ex, Math.abs(d.dot(right))); ey = Math.max(ey, Math.abs(d.dot(up))); ez = Math.max(ez, Math.abs(d.dot(dir)));
  }
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const fw = Math.max(120, w - inset.left - inset.right), fh = Math.max(120, h - inset.top - inset.bottom);
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const dist = Math.max(ey / t * (h / fh), ex / (t * camera.aspect) * (w / fw)) * pad + ez;
  flyTo(c.clone().addScaledVector(dir, THREE.MathUtils.clamp(dist, controls.minDistance * 1.2, controls.maxDistance)), c, ms);
}
/** Frame some meshes. `pad` below zero means "these are the subject": move in on them, but not so far that what
 *  surrounds them is lost. */
function frameMeshes(meshes: OrganMesh[], view: View = FRONT, pad = 1.15, ms = 520) {
  const box = boxOf(meshes);
  if (box.isEmpty()) return;
  if (pad < 0) {
    const around = focus ? boxOf(focus.meshes) : shownBox();
    const size = box.getSize(new THREE.Vector3()).length(), all = around.isEmpty() ? size : around.getSize(new THREE.Vector3()).length();
    box.expandByScalar(focus && microOf(focus.meshes.values().next().value) ? size * 0.7 : Math.max(size * 0.35, all * 0.1));   // (a microscopic scene spans a thousandfold in size: there, move right in)
    if (!around.isEmpty()) box.intersect(around.clone().expandByScalar(size * 0.05)).union(boxOf(meshes));   // never wider than the scene itself
    return frame(box, view, 1.05, ms);
  }
  frame(box, view, pad, ms);
}
function shownBox() { const list: OrganMesh[] = []; for (const [name, s] of systems) if (s.group.visible && (sysOpacity.get(name) ?? 1) >= 0.5) for (const m of s.meshes) if (m.visible) list.push(m); return boxOf(list); }
function frameAll(view: View = FRONT, ms = 0) {
  const box = shownBox();
  frame(box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.3), new THREE.Vector3(0.5, 1.8, 0.3)) : box, view, 1.08, ms);
}

// ---------------------------------------------------------------- UI: layout, the card and its modes
// The body owns the screen. Over it: a bar (name, body, search, help), a row of pills (systems, tools, labels), and at
// the bottom a hint and the view controls. What there is to read is on one card, only when asked: compact ("peek")
// when a part is tapped or a system chosen, expanded by More ("open") into the full page with its modes, or gone ("shut").
const panel = $('panel'), sheet = $('sheet'), chips = $('chips'), pills = $('pills'), viewctl = $('viewctl');
/** the rungs of the zoom ladder at the top, and the veil drawn while the view goes from one scale to another */
const ladderEl = $('ladder'), fadeEl = $('zoomfade');
type SheetState = 'open' | 'peek' | 'shut';
let sheetState: SheetState = 'shut';
function layout() {
  const w = innerWidth, h = innerHeight, root = document.documentElement.style;
  const shown = sheetState !== 'shut', p = panel.getBoundingClientRect();
  const cardB = shown && phone.matches ? Math.max(0, h - p.top) : 0, cardR = shown && !phone.matches ? Math.max(0, w - p.left) : 0;
  root.setProperty('--card-b', `${cardB}px`); root.setProperty('--card-r', `${cardR}px`);
  const c = viewctl.getBoundingClientRect();                         // (placed by --card-b, just set)
  inset.top = (ladderEl.hidden ? pills : ladderEl).getBoundingClientRect().bottom + 6;
  inset.right = cardR ? cardR + 8 : 0;
  inset.bottom = c.height ? Math.max(0, h - c.top + 6) : cardB + 6;   // (above the view controls, which stand above the card)
  inset.left = 0;
  root.setProperty('--toast-b', `${c.height ? Math.max(0, h - c.top) : cardB}px`);
  resize();
  const key = `${inset.top}|${inset.right}|${inset.bottom}|${w}|${h}`;
  if (key !== insetKey) { insetKey = key; if (auto) frame(auto.box, auto.view, auto.pad, 0); }
  invalidate();
}
let insetKey = '';
/** Nothing to show on the card: on the Explore page with nothing tapped, opened or chosen, and no motion playing. */
const cardEmpty = () => tab === 'explore' && !selected && !focus && !study && $('player').hidden && !browsing && !actionTarget();
function setSheet(state: SheetState) {
  if (state === 'peek' && cardEmpty()) state = 'shut';
  sheetState = state;
  panel.classList.toggle('peek', state === 'peek'); panel.classList.toggle('shut', state === 'shut'); panel.classList.toggle('open', state === 'open');
  document.body.dataset.card = state;
  if (state !== 'open') sheet.scrollTop = 0;
  layout();
}
new ResizeObserver(() => layout()).observe(panel);
phone.addEventListener('change', () => layout());
{
  const grab = $('grab');
  let y0 = 0, moved = false;
  grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; moved = false; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointermove', (e) => { if (!e.buttons || moved) return; const dy = e.clientY - y0; if (Math.abs(dy) > 28) { moved = true; setSheet(dy < 0 ? 'open' : sheetState === 'open' ? 'peek' : 'shut'); } });
  grab.addEventListener('pointerup', () => { if (!moved) setSheet(sheetState === 'open' ? 'peek' : 'open'); });
}
$('more-btn').onclick = () => setSheet('open');
// a tap on the compact card (not on one of its controls) opens it
sheet.addEventListener('click', (e) => { if (sheetState === 'peek' && !(e.target as Element).closest('button, input, select, a, label, summary')) setSheet('open'); });
/** The card's ×: let go of what it shows, one step at a time (the selection; then the organ or scene; then the system). */
function closeCard() {
  if (tab !== 'explore') { setTab('explore'); if (sheetState !== 'shut' && !selected && !focus && !study) setSheet('shut'); return; }
  if (browsing) { browsing = false; renderSelection(); }
  if (actionTarget() && !selected) { startAction(null); return; }
  if (selected) { select(null); if (!focus && !study && $('player').hidden) setSheet('shut'); else setSheet('peek'); return; }
  if (focus && !focus.quiz) { $('back').click(); return; }
  if (study) { wholeBody(); return; }
  setSheet('shut');
}
$('panel-close').onclick = closeCard;
const quiz = new Quiz($('quiz'), {
  need,
  show: (meshes, ghost) => { enterFocus(meshes, 'Quiz', ghost, true); },
  outline: (meshes) => { outline.selectedObjects = meshes; invalidate(); },
  frame: (meshes, view, pad) => frameMeshes(meshes, view, pad),
  leave: () => leaveFocus(),
  onTap: (fn) => { tapAnswer = fn; },
  sex: () => sex,
  extra: () => microTopics,
  pose: (key, t = 0) => { quizPose = key ? { key, t } : null; syncMotion(); },
  // (a microscopic scene's motion has its phases in the scene itself: a topic names the scene's key)
  motion: (key) => { const [kind, k, st] = key.split(':'), bm = kind === 'body' ? BODY_MOTIONS.find((b) => b.key === k) : undefined, m = bm ? bodyStates(bm)?.find((x) => x.key === st)?.motion : kind === 'body' ? undefined : MICRO.find((x) => x.key === key)?.motion; return m ? { loop: m.loop, phases: m.phases } : null; },
  open: () => { if (tab === 'quiz') setSheet('open'); },
});
let tapAnswer: ((m: OrganMesh | null) => void) | null = null;
const TAB_NAME: Record<Tab, string> = { explore: 'Explore', dissect: 'Dissect', cut: 'Cut', move: 'Move', quiz: 'Quiz' };
function setTab(next: Tab, state?: SheetState) {
  if (tab === 'quiz' && next !== 'quiz') quiz.stop();
  if (next === 'quiz') dragPose?.setOn(false);
  if (next !== 'explore') motion.pause();                 // (its player is on the Explore page)
  if (next !== tab && next === 'quiz') { select(null); if (focus) leaveFocus(); quiz.home(study ? topicsOf(study) : null); }
  if (next === 'dissect' || next === 'cut' || next === 'move') select(null);
  if (next !== 'explore') browsing = false;
  tab = next;
  for (const b of document.querySelectorAll<HTMLButtonElement>('#tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
  for (const p of document.querySelectorAll<HTMLElement>('.pane')) p.hidden = p.dataset.tab !== tab;
  // the Tools pill says which mode a tap on the body is in, when it is not the plain one
  $('mode-label').textContent = tab === 'explore' ? 'Tools' : TAB_NAME[tab];
  $('modes-btn').classList.toggle('set', tab !== 'explore');
  syncMotion();                                           // (a motion of the body is let go on the pages that cut, pose and take apart, and taken up again on this one)
  setSheet(state ?? (tab === 'explore' ? 'peek' : 'open'));
}
for (const b of document.querySelectorAll<HTMLButtonElement>('#tabs button')) b.onclick = () => { const t = b.dataset.tab as Tab; if (t === tab) setSheet(sheetState === 'open' ? 'peek' : 'open'); else setTab(t); };

// ---- the floating cards: systems, tools, help (one at a time; a tap on the body closes them)
const FLOATS: [string, string][] = [['syscard', 'systems-btn'], ['modecard', 'modes-btn'], ['help', 'help-btn']];
function closeFloats() { for (const [card, btn] of FLOATS) { $(card).hidden = true; $(btn).setAttribute('aria-expanded', 'false'); } }
function toggleFloat(id: string) {
  const el = $(id), opening = el.hidden;
  closeFloats(); closeSearch();
  if (!opening) return;
  if (id === 'modecard') buildModes();
  el.hidden = false; el.scrollTop = 0;
  $(FLOATS.find((f) => f[0] === id)![1]).setAttribute('aria-expanded', 'true');
}
for (const [card, btn] of FLOATS) { $(btn).onclick = () => toggleFloat(card); $(card).querySelector<HTMLButtonElement>('[data-close]')!.onclick = closeFloats; }
/** The systems card: the whole body, then one row per MCAT system, each with its picture. */
function buildSystems() {
  const row = (key: string, label: string) => `<button data-sys="${key}"><span class="ico">${SYS_ICONS[key] ? `<img src="${SYS_ICONS[key]}" alt="" width="36" height="36" />` : '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /></svg>'}</span><span>${esc(label)}</span></button>`;
  $('syslist').innerHTML = row('body', 'Whole body') + STUDY.map((s) => row(s.key, s.label.replace(/ system$/, ''))).join('');
  for (const b of $('syslist').querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => {
    closeFloats();
    const s = STUDY.find((x) => x.key === b.dataset.sys);
    if (s) applyStudy(s); else wholeBody();
  };
}
/** The systems pill and card say which system is on screen. */
function syncSystems() {
  for (const b of $('syslist').querySelectorAll<HTMLButtonElement>('button')) b.classList.toggle('on', study ? b.dataset.sys === study.key : overview && !focus && b.dataset.sys === 'body');
  $('systems-label').textContent = study ? study.label.replace(/ system$/, '') : 'Systems';
  $('systems-btn').classList.toggle('set', !!study);
}
/** The tools card: browse the organs and scenes, or one of the modes of the card. */
const MODES: { key: Tab | 'browse'; label: string; sub: string }[] = [
  { key: 'browse', label: 'Browse', sub: 'organs, scenes under the microscope' },
  { key: 'dissect', label: 'Dissect', sub: 'take parts away, peel by layer' },
  { key: 'cut', label: 'Cut', sub: 'a section along a plane' },
  { key: 'move', label: 'Move', sub: 'bend a joint, raise the heels' },
  { key: 'quiz', label: 'Quiz', sub: 'ten questions on the model' },
];
const BROWSE_ICON = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><circle cx="16.75" cy="16.75" r="3.4" /></svg>';
function buildModes() {
  const tabBtn = (k: string) => document.querySelector<HTMLButtonElement>(`#tabs [data-tab=${k}]`);
  const list = MODES.filter((m) => m.key === 'browse' || !tabBtn(m.key)!.hidden);
  $('modelist').innerHTML = list.map((m) => `<button data-mode="${m.key}" class="${m.key === tab || (m.key === 'browse' && tab === 'explore' && browsing) ? 'on' : ''}"><span class="ico">${m.key === 'browse' ? BROWSE_ICON : tabBtn(m.key)!.querySelector('svg')!.outerHTML}</span><span>${m.label}<small>${m.sub}</small></span></button>`).join('');
  for (const b of $('modelist').querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => {
    closeFloats();
    const k = b.dataset.mode as Tab | 'browse';
    if (k === 'browse') browse(); else if (k === tab) setSheet('open'); else setTab(k);
  };
}
function browse() {
  if (tab !== 'explore') setTab('explore');
  if (focus && !focus.quiz) { microFrom = null; leaveFocus(); }
  select(null);
  browsing = true;
  renderSelection(); setSheet('open');
}

// ---- search: a field across the top, only while it is asked for
function openSearch() { closeFloats(); $('searchpane').hidden = false; $('search-btn').setAttribute('aria-expanded', 'true'); searchInput.focus(); searchInput.select(); runSearch(); }
function closeSearch() { $('searchpane').hidden = true; $('search-btn').setAttribute('aria-expanded', 'false'); closeResults(); if (document.activeElement === searchInput) searchInput.blur(); }
$('search-btn').onclick = () => ($('searchpane').hidden ? openSearch() : closeSearch());
$('search-close').onclick = closeSearch;

// ---- the view: zoom in and out, and back to where the app put it
function zoomBy(f: number) {
  const off = camera.position.clone().sub(controls.target), d = THREE.MathUtils.clamp(off.length() * f, controls.minDistance, controls.maxDistance);
  auto = null; motion.follow = false;
  flyTo(controls.target.clone().addScaledVector(off.normalize(), d), controls.target.clone(), 280);
}
function resetView() {
  if (focus) { frameMeshes([...focus.meshes], microNow()?.view as View | undefined ?? FRONT, 1.12); return; }
  if (overview && !study) { frame(overviewBox(), FRONT, OVERVIEW.pad, 520); return; }
  frameAll(FRONT, 520);
}
$('zoom-in').onclick = () => zoomBy(0.72);
$('zoom-out').onclick = () => zoomBy(1 / 0.72);
$('reset-view').onclick = resetView;

// ---------------------------------------------------------------- UI: layers
function layerState(name: string): 'on' | 'part' | 'off' {
  if (!(sysVisible.get(name) ?? false)) return 'off';
  return sysOnly.has(name) || (sysOpacity.get(name) ?? 1) < 0.5 ? 'part' : 'on';
}
/** A tap on a layer: off → on; shown in part or see-through → on in full; on → off. */
function toggleLayer(name: string) {
  const state = layerState(name);
  study = null; overview = false;
  sysOnly.delete(name);
  if (state === 'on') sysVisible.set(name, false);
  else { sysVisible.set(name, true); sysOpacity.set(name, 1); ensureLoaded(name); }
  applyVisibility(); renderSelection();
}
function syncLayers() {
  for (const c of chips.querySelectorAll<HTMLButtonElement>('.chip')) {
    const name = c.dataset.name!, state = layerState(name);
    c.classList.toggle('on', state === 'on'); c.classList.toggle('part', state === 'part');
    c.classList.toggle('loading', loading.has(name) && state !== 'off');
    c.setAttribute('aria-pressed', String(state !== 'off'));
  }
  for (const r of document.querySelectorAll<HTMLDivElement>('.sys')) {
    const name = r.dataset.name!;
    (r.querySelector('input[type=checkbox]') as HTMLInputElement).checked = sysVisible.get(name) ?? false;
    (r.querySelector('input[type=range]') as HTMLInputElement).value = String(sysOpacity.get(name) ?? 1);
    r.classList.toggle('loading', !systems.has(name));
  }
  chips.hidden = !!focus;
}
function buildLayers(names: string[]) {
  if (manifest.female) {                                  // Male | Female, in the bar
    $('sex').hidden = false;
    for (const b of $('sex').querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => setSex(b.dataset.sex as Sex);
  }
  for (const l of LAYERS) {
    if (!names.includes(l.system)) continue;
    const c = document.createElement('button');
    c.className = 'chip'; c.dataset.name = l.system; c.textContent = l.label;
    c.onclick = () => toggleLayer(l.system);
    chips.appendChild(c);
  }
  const list = $('systems');
  for (const name of names) {
    const sys = manifest.systems[name];
    const row = document.createElement('div');
    row.className = 'sys loading';
    row.dataset.name = name;
    row.innerHTML = `<input type="checkbox" title="visible" aria-label="${layerLabel(name)} visible" /><div class="name">${layerLabel(name)}<small>${sys.meshes} parts · ${(sys.tris / 1000).toFixed(0)}k triangles</small></div><input type="range" min="0.05" max="1" step="0.01" value="1" title="opacity" aria-label="${layerLabel(name)} opacity" /><button class="solo" title="show only this layer">only</button>`;
    const [chk, rng] = [...row.querySelectorAll('input')] as HTMLInputElement[];
    chk.onchange = () => { study = null; overview = false; sysOnly.delete(name); sysVisible.set(name, chk.checked); if (chk.checked) ensureLoaded(name); applyVisibility(); };
    rng.oninput = () => { sysOpacity.set(name, +rng.value); applyVisibility(); };
    (row.querySelector('.solo') as HTMLButtonElement).onclick = () => {
      study = null; overview = false; sysOnly.clear();
      for (const n of names) sysVisible.set(n, n === name);
      sysOpacity.set(name, 1); ensureLoaded(name); applyVisibility();
    };
    list.appendChild(row);
  }
}

// ---------------------------------------------------------------- under the microscope
const microRef = (s: MicroScene) => `${s.title}.g`;
const microFacts = new Map<string, string[]>(), microMade = new Set<string>();
/** A scene's quiz: its parts by name, asked by pointing; by what they do as well, where a part says that without naming itself (filled in when the scene is built). */
const microTopics: QuizTopic[] = MICRO.map((s) => ({ key: `micro-${s.key}`, label: s.title, group: 'Under the microscope', scene: [`µ:${s.key}`], view: s.view as View,
  items: s.names.map((name) => ({ label: name, refs: [`µ:${s.key}:${name}`], fact: '', noClue: true })),
  motion: s.motion ? { key: s.key, loop: s.motion.loop, phases: s.motion.phases } : undefined }));
/** the quiz topics of a study view: its own, and those of the microscopic scenes that belong to it */
const topicsOf = (st: StudySystem) => [...st.topics, ...MICRO.filter((m) => m.study?.includes(st.key)).map((m) => `micro-${m.key}`)];
/** Make a scene (once): its parts join the index of structures, so they are named, listed, labelled and found like any
 *  other, and its meshes join the 'micro' system. Returns its meshes. */
/** the files of real data that scenes are built from, once loaded */
const scans = new Map<string, Map<string, THREE.BufferGeometry>>();
/** Fetch the real data a scene is built from, if it has any: before it is built. */
async function readyMicro(s: MicroScene) {
  const file = manifest.scans?.[s.key];
  if (file && !scans.has(s.key) && !microMade.has(s.key)) scans.set(s.key, await loadScan(ASSETS, file, manifest));
}
/** The scenes that are built, least recently used first. Only a few are kept: each holds its meshes in memory, and a
 *  phone has little to spare. One that is dropped is built again when it is next opened. */
const microKept: string[] = [], MICRO_KEEP = 4;
/** in use: on screen, the place Back returns to, or holding the selection */
function microBusy(s: MicroScene) {
  const mine = new Set(meshesOf(byParent.get(microRef(s)) ?? []));
  if (selected && mine.has(selected)) return true;
  if (focus) for (const m of focus.meshes) if (mine.has(m)) return true;
  return !!microFrom?.meshes.some((m) => mine.has(m));
}
/** Forget a built scene: its meshes leave the model and every index, and their memory is freed. */
function dropMicro(s: MicroScene) {
  const sys = systems.get('micro'), entries = byParent.get(microRef(s)) ?? [];
  if (!sys) return;
  if (motion.scene === s) motion.detach();
  const gone = new Set(meshesOf(entries)), ids = new Set(entries.map((o) => o.id)), mine = new Set(entries);
  for (const m of gone) { sys.group.remove(m); (m.geometry as any).disposeBoundsTree?.(); m.geometry.dispose(); }
  sys.meshes = sys.meshes.filter((m) => !gone.has(m)); sys.tris -= entries.reduce((a, o) => a + o.tris, 0);
  for (const id of ids) byId.delete(id);
  organs = organs.filter((o) => !mine.has(o));
  for (const o of entries) { const l = (byName.get(o.name) ?? []).filter((x) => x !== o); if (l.length) byName.set(o.name, l); else byName.delete(o.name); }
  bySystem.set('micro', (bySystem.get('micro') ?? []).filter((o) => !mine.has(o))); byParent.delete(microRef(s));
  for (let i = removed.length - 1; i >= 0; i--) if (removed[i].meshes.some((m) => gone.has(m))) removed.splice(i, 1);
  microMade.delete(s.key);
}
function buildMicro(s: MicroScene): OrganMesh[] {
  const at = microKept.indexOf(s.key);
  if (at >= 0) microKept.splice(at, 1);
  microKept.push(s.key);
  if (!microMade.has(s.key)) {
    for (const k of [...microKept]) {                                 // make room first: the oldest that is not in use goes
      if (microKept.length <= MICRO_KEEP) break;
      const old = MICRO.find((x) => x.key === k)!;
      if (k !== s.key && !microBusy(old)) { dropMicro(old); microKept.splice(microKept.indexOf(k), 1); }
    }
    microMade.add(s.key);
    const push = (map: Map<string, OrganEntry[]>, k: string, o: OrganEntry) => { const l = map.get(k); if (l) l.push(o); else map.set(k, [o]); };
    let sys = systems.get('micro');
    if (!sys) { sys = { name: 'micro', group: new THREE.Group(), meshes: [], tris: 0 }; sys.group.name = 'micro'; install(sys); }
    const built = s.build(scans.get(s.key)), topic = microTopics.find((t) => t.key === `micro-${s.key}`)!;
    scans.delete(s.key);                                             // (built from: its geometry now belongs to the parts, or was copied)
    microFacts.set(s.key, built.facts);
    for (const p of built.parts) {
      p.geometry.computeBoundingBox();
      const b = p.geometry.boundingBox!, g = p.geometry;
      const o: OrganEntry = { id: p.id, name: p.name, source_name: p.name, side: null, role: 'organ', system: 'micro', parents: [microRef(s)], tissue: p.cls, kind: p.kind,
        source_material: 'in-house', optional: false, tris_source: 0, tris: (g.index ? g.index.count : g.attributes.position.count) / 3, description: p.description,
        bbox: { min: [b.min.x, -b.max.z, b.min.y], max: [b.max.x, -b.min.z, b.max.y] }, frame: 'f' };   // (the manifest's frame has z up); 'f': never carried by the female warp
      organs.push(o); push(byName, o.name, o); push(bySystem, 'micro', o); push(byParent, microRef(s), o);
      const m = customMesh(manifest, 'micro', o, p.geometry, p.color, p.id, p.open);
      if (p.open) { m.material.side = THREE.DoubleSide; m.material.needsUpdate = true; }
      m.userData.label = p.label;
      sys.group.add(m); sys.meshes.push(m); sys.tris += o.tris; byId.set(o.id, [m]);
      const item = topic.items.find((i) => i.label === p.name);
      if (item) { item.fact = p.clue ?? p.description; item.noClue = !p.clue; }
    }
    const made = built.parts.map((p) => p.name);
    if (made.join('|') !== s.names.join('|')) console.warn(`micro scene ${s.key}: names out of date`, made);
  }
  return meshesOf(byParent.get(microRef(s)) ?? []);
}
const microOf = (m: OrganMesh | undefined) => (m?.userData.system === 'micro' ? MICRO.find((s) => m.userData.organ.parents.includes(microRef(s))) : undefined);
/** the scene on screen, if one is */
const microNow = () => (focus && !focus.quiz ? microOf(focus.meshes.values().next().value) : undefined);
const organsOf = (s: MicroScene) => (s.organ === undefined ? [] : typeof s.organ === 'string' ? [s.organ] : s.organ);
/** where she was when she went down to the cells: Back returns there */
let microFrom: { meshes: OrganMesh[]; title: string } | null = null;
/** Go down to the scale of cells. `part`: a part of the scene to pick out. */
async function openMicro(key: string, part?: string) {
  const s = MICRO.find((x) => x.key === key);
  if (!s) return;
  try { await readyMicro(s); } catch { tell('That scene could not be loaded. Check the connection and try again.'); return; }
  const meshes = buildMicro(s);
  quizPose = null;
  if (tab !== 'explore') setTab('explore');
  if (!microNow()) microFrom = focus && !focus.quiz ? { meshes: [...focus.meshes], title: focus.title } : null;
  select(null);
  enterFocus(meshes, s.title);
  const l = part ? meshes.filter((m) => m.userData.organ.name === part) : [];
  setSheet(l.length || labelsOn ? 'peek' : 'open');
  const opening = s.first ? meshes.filter((m) => m.userData.organ.name === s.first) : [];
  frameMeshes(opening.length ? opening : meshes, s.view, opening.length ? 0.9 * (s.wide ?? 1) : 1.02);
  if (l.length) { select(l[0], l[0].userData.label, l); frameMeshes(l, s.view, -1); }
}

const loading = new Map<string, Promise<void>>();
function install(sys: LoadedSystem) {
  systems.set(sys.name, sys);
  for (const m of sys.meshes) { const l = byId.get(m.userData.zid); if (l) l.push(m); else byId.set(m.userData.zid, [m]); }
  for (const m of sys.meshes) if (m.userData.cards) cards.push(m);
  body.add(sys.group);
}
function uninstall(sys: LoadedSystem) {
  systems.delete(sys.name); body.remove(sys.group);
  const mine = new Set(sys.meshes);
  for (const m of sys.meshes) { const l = byId.get(m.userData.zid); if (l) byId.set(m.userData.zid, l.filter((x) => !mine.has(x))); }
  for (let i = cards.length - 1; i >= 0; i--) if (mine.has(cards[i] as OrganMesh)) cards.splice(i, 1);
  for (let i = removed.length - 1; i >= 0; i--) if (removed[i].meshes.some((m) => mine.has(m))) removed.splice(i, 1);
}
/** The female body's own structures of a system (the scanned pelvis, organs, vessels; the modelled nerves): added
 *  to the system the first time it is shown on the female body. */
const femaleParts = new Map<string, Promise<void>>();
function addFemaleParts(name: string): Promise<void> {
  const file = manifest.female?.parts, sys = systems.get(name);
  if (!file || !sys || name === 'integumentary' || !(bySystem.get(name) ?? []).some((o) => o.sex === 'f')) return Promise.resolve();
  let p = femaleParts.get(name);
  if (!p) femaleParts.set(name, p = loadSystem(ASSETS, manifest, name, undefined, file, true).then((extra) => {
    for (const m of extra.meshes) { sys.group.add(m); sys.meshes.push(m); const l = byId.get(m.userData.zid); if (l) l.push(m); else byId.set(m.userData.zid, [m]); }
    sys.tris += extra.tris;
  }).catch((e) => { console.error(e); femaleParts.delete(name); say(`failed to load the female ${layerLabel(name).toLowerCase()}: ${e.message ?? e}`); }));
  return p;
}
/** Male or female: another skin, and everything under it carried to the other frame (see sex.ts). */
let sexBusy = false;
async function setSex(next: Sex) {
  if (next === sex || sexBusy || !manifest.female) return;
  sexBusy = true;
  try {
    if (next === 'f' && !warp) { say('loading the female body…'); warp = await loadWarp(manifest, (file) => loadBytes(ASSETS, file, manifest)); }
    await Promise.all([...loading.values()].map((p) => p.catch(() => {})));
    dragPose?.setOn(false);
    if (rig?.posed) { rig.reset(); $<HTMLInputElement>('heel').value = '0'; poseChanged(); }
    if (tab === 'move' || tab === 'quiz') setTab('explore');
    if (focus) { focus = null; }
    select(null);
    if (bodyNow) { motion.detach(); bodyNow = null; }       // (a motion of the body moves bones by their own places: put back before the body is reshaped)
    const old = systems.get('integumentary');
    if (old) { uninstall(old); otherSkin.set(sex, old); }
    sex = next;
    for (const [name, sys] of systems) if (name !== 'integumentary') for (const m of sys.meshes) shape(m, sex === 'f' ? warp : null);
    if (sex === 'f') await Promise.all([...systems.keys()].map((n) => addFemaleParts(n)));
    const skin = otherSkin.get(sex);
    if (skin) { otherSkin.delete(sex); install(skin); }
    else if (old || (sysVisible.get('integumentary') ?? false)) await ensureLoaded('integumentary').catch(() => {});
    document.querySelector<HTMLElement>('#tabs [data-tab=move]')!.hidden = sex === 'f' || !rig;
    for (const b of document.querySelectorAll<HTMLButtonElement>('#sex button')) { b.classList.toggle('on', b.dataset.sex === sex); b.setAttribute('aria-pressed', String(b.dataset.sex === sex)); }
    renderRemoved(); renderOrgans(); applyVisibility(); renderSelection();
    if (study) applyStudy(study, 400); else if (overview) frame(overviewBox(), FRONT, OVERVIEW.pad, 400); else frameAll(FRONT, 400);
    say(sex === 'f' ? 'female' : 'male');
  } finally { sexBusy = false; }
}
function ensureLoaded(name: string): Promise<void> {
  if (name === 'micro') return Promise.resolve();                 // (its scenes are made when they are opened)
  if (systems.has(name) || loading.has(name)) return loading.get(name) ?? Promise.resolve();
  const asked = sex, femaleSkin = name === 'integumentary' && sex === 'f' && manifest.female;
  const p: Promise<void> = loadSystem(ASSETS, manifest, name, (f) => { say(`loading ${layerLabel(name).toLowerCase()} ${(f * 100).toFixed(0)}%`); }, femaleSkin ? manifest.female!.skin : undefined)
    .then((sys): Promise<void> | void => {
      if (name === 'integumentary' && asked !== sex) { otherSkin.set(asked, sys); loading.delete(name); return ensureLoaded(name); }   // the other sex was chosen meanwhile
      install(sys);
      if (sex === 'f' && warp && name !== 'integumentary') for (const m of sys.meshes) shape(m, warp);
      if (sex === 'f') addFemaleParts(name).then(() => applyVisibility());
      rig?.apply(allMeshes());                           // a system that arrives later joins the current pose (the rig looks at all of them together)
      loading.delete(name);
      applyVisibility();
      invalidate(30);                                    // new geometry, new shaders: give them a few frames
      say(`${[...systems.values()].reduce((a, s) => a + s.tris, 0).toLocaleString()} triangles in ${systems.size} layers`);
    })
    .catch((e) => { console.error(e); loading.delete(name); say(`failed to load ${layerLabel(name).toLowerCase()}: ${e.message ?? e}`); syncLayers(); throw e; });
  loading.set(name, p);
  syncLayers();
  return p;
}

// ---------------------------------------------------------------- UI: peel, section, look
const peelInput = $<HTMLInputElement>('peel');
peelInput.oninput = () => { peel = +peelInput.value; $('peel-label').textContent = peel > 0 ? `${(peel * 100).toFixed(0)}%` : ''; applyVisibility(); };
const clipAxis = $<HTMLSelectElement>('clip-axis');
const clipPos = $<HTMLInputElement>('clip-pos');
let clipFlip = 1;
$('clip-flip').onclick = () => { clipFlip *= -1; updateClip(); };
/** Cut the body: everything with dot(p, normal) > distance is removed and the cut is capped. null clears it. */
function setSection(normal: THREE.Vector3 | null, distance = 0) {
  invalidate();
  setClipPlane(normal, distance);
  capPass.enabled = section.on;
}
/** What the plane cuts. 'slice' cuts everything; 'dissect' cuts skin, fat, fascia and bone and leaves the rest whole. */
const WHOLE_IN_DISSECTION = ['muscle', 'tendon', 'ligament', 'artery', 'vein', 'nerve', 'heart'];
function setSectionMode(mode: 'slice' | 'dissect') { setWholeClasses(mode === 'dissect' ? WHOLE_IN_DISSECTION : null); invalidate(); }
$<HTMLSelectElement>('clip-mode').onchange = (e) => setSectionMode((e.target as HTMLSelectElement).value as 'slice' | 'dissect');
function updateClip() {
  const n = { sagittal: new THREE.Vector3(1, 0, 0), coronal: new THREE.Vector3(0, 0, 1), transverse: new THREE.Vector3(0, 1, 0) }[clipAxis.value];
  if (!n) { setSection(null); return; }
  const box = sceneBounds();
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const half = Math.max(s.x, s.y, s.z) * 0.5;
  const d = c.dot(n) + (+clipPos.value) * half;
  const nn = n.clone().multiplyScalar(clipFlip);
  setSection(nn, nn.dot(n) > 0 ? d : -d);
}
clipAxis.onchange = updateClip;
clipPos.oninput = updateClip;
$<HTMLInputElement>('opt-sss').onchange = (e) => { const on = (e.target as HTMLInputElement).checked; sssPass.enabledSSS = on; sssUniforms.uSSS.value = on ? 1 : 0; skinUniforms.uSkinSoft.value = on ? 1 : 0; };
$<HTMLInputElement>('opt-ao').onchange = (e) => { gtao.enabled = (e.target as HTMLInputElement).checked; };
$<HTMLInputElement>('opt-bloom').onchange = (e) => { bloom.enabled = (e.target as HTMLInputElement).checked; };
$<HTMLInputElement>('opt-attach').onchange = (e) => { showAttachments = (e.target as HTMLInputElement).checked; applyVisibility(); };
$<HTMLInputElement>('opt-glass').onchange = (e) => { glassOn = (e.target as HTMLInputElement).checked; applyVisibility(); };

function sceneBounds() {
  const box = new THREE.Box3();
  for (const sys of systems.values()) if (sys.group.visible) box.expandByObject(sys.group);
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.8, 0.5));
  return box;
}

// ---------------------------------------------------------------- taps: name, take away, or answer
/** a membrane drawn see-through round its organ (manifest `opacity`: the pericardium) */
const veiled = (m: OrganMesh) => (m.userData.organ.opacity ?? 1) < 1;
const raycaster = new THREE.Raycaster();
(raycaster as any).firstHitOnly = true;
const pointer = new THREE.Vector2();
let downAt = 0, downPos = [0, 0];
/** A double tap: two taps within DOUBLE_TAP_MS and DOUBLE_TAP_PX of each other (chosen: about what phones use). A gesture
 *  with two fingers (a pinch) is never a tap. */
const DOUBLE_TAP_MS = 330, DOUBLE_TAP_PX = 28;
let lastTap: { t: number; x: number; y: number; hit?: OrganMesh | null } = { t: 0, x: 0, y: 0 }, fingers = 0, pinched = false;
canvas.addEventListener('pointerdown', (e) => { fingers++; if (fingers > 1) pinched = true; downAt = e.timeStamp;   // (the time the finger came down, not the time this ran: a busy page answers late)
  downPos = [e.clientX, e.clientY]; if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur(); closeSearch(); closeFloats(); closeDeeper(); });
canvas.addEventListener('pointercancel', () => { fingers = Math.max(0, fingers - 1); if (!fingers) pinched = false; });
canvas.addEventListener('pointerup', (e) => {
  fingers = Math.max(0, fingers - 1);
  const wasPinch = pinched; if (!fingers) pinched = false;
  if (wasPinch) { lastTap.t = 0; return; }
  if (e.timeStamp - downAt > 350 || Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 6) return;
  const now = e.timeStamp, twice = now - lastTap.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < DOUBLE_TAP_PX;
  const first = lastTap.hit;
  lastTap = twice ? { t: 0, x: 0, y: 0 } : { t: now, x: e.clientX, y: e.clientY };
  pointer.set((e.clientX / canvas.clientWidth) * 2 - 1, -(e.clientY / canvas.clientHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const meshes = tappable();
  Rig.refit(meshes);                                     // moved meshes: bring their picking structure up to date
  (raycaster as any).firstHitOnly = !section.on;           // with a section, the first hit may be in the removed half
  const all = raycaster.intersectObjects(meshes, false);
  const hits = section.on ? all.filter((h) => !sectionRemoves((h.object as OrganMesh).material.userData.tissue, h.point, (h.object as OrganMesh).userData.centre, (h.object as OrganMesh).userData.half)) : all;
  let hit = hits[0]?.object as OrganMesh | undefined;
  // a see-through membrane (the pericardium) is tapped through to what lies behind it, except in Dissect, where it is
  // what comes away first; tapped where nothing is behind it, it is named itself
  if (hit && veiled(hit) && !(e.shiftKey || tab === 'dissect')) {
    const behind = raycaster.intersectObjects(meshes.filter((m) => !veiled(m)), false).filter((h) => !section.on || !sectionRemoves((h.object as OrganMesh).material.userData.tissue, h.point, (h.object as OrganMesh).userData.centre, (h.object as OrganMesh).userData.half));
    if (behind[0]) { hit = behind[0].object as OrganMesh; hits.unshift(behind[0]); }
  }
  if (tapAnswer) { tapAnswer(hit ?? null); return; }
  if (focus?.quiz) return;                                // a quiz question that is not answered by a tap: a tap must not name the structure
  if (hit && (e.shiftKey || tab === 'dissect')) { takeAway(hit); return; }
  if (tab !== 'explore' && hit) setTab('explore');
  // the zoom ladder: one rung down, or up from empty space. What the first tap found is what is meant: the first tap may
  // have brought the card, and the view moved up out of its way
  if (twice && tab === 'explore') { const m = first === undefined ? hit : first; if (m) zoomInto(m); else if (ladder.length > 1) goRung(ladder.length - 2); return; }
  if (!twice) lastTap.hit = hit ?? null;
  select(hit ?? null, hits[0]?.point);
});
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.key === 'Escape') { if (FLOATS.some(([c]) => !$(c).hidden)) closeFloats(); else if (sheetState === 'open') setSheet('peek'); else select(null); }
  if (e.key === 'u') putAllBack();
  if (e.key === '/') { e.preventDefault(); openSearch(); }
});

// ---------------------------------------------------------------- dissection: take structures away one at a time
function takeAway(m: OrganMesh) {
  const meshes = byId.get(m.userData.zid) ?? [m];
  for (const x of meshes) x.userData.hidden = true;
  const o = m.userData.organ;
  removed.push({ name: o.name + (o.side === 'l' ? ' (left)' : o.side === 'r' ? ' (right)' : ''), meshes });
  if (selected && meshes.includes(selected)) select(null);
  applyVisibility(); renderRemoved();
  tell(`Removed: ${removed[removed.length - 1].name}`);
}
function putBack(i: number) { const r = removed.splice(i, 1)[0]; if (!r) return; for (const m of r.meshes) m.userData.hidden = false; applyVisibility(); renderRemoved(); }
function putAllBack() { for (const r of removed) for (const m of r.meshes) m.userData.hidden = false; removed.length = 0; applyVisibility(); renderRemoved(); }
function renderRemoved() {
  const el = $('removed');
  el.innerHTML = removed.map((r, i) => `<button data-i="${i}" title="put back">${esc(r.name)}<i>×</i></button>`).join('');
  for (const b of el.querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => putBack(+b.dataset.i!);
  $<HTMLButtonElement>('undo').disabled = $<HTMLButtonElement>('restore').disabled = !removed.length;
}
$('undo').onclick = () => putBack(removed.length - 1);
$('restore').onclick = putAllBack;

// ---------------------------------------------------------------- an organ on its own
function enterFocus(meshes: OrganMesh[], title: string, ghost: string[] = [], isQuiz = false) {
  focus = { meshes: new Set(meshes), ghost: new Map(ghost.map((g) => [g, GHOST] as [string, number])), title, quiz: isQuiz };
  if (selected && !focus.meshes.has(selected)) select(null);
  applyVisibility();
  if (!isQuiz) renderSelection();
}
function leaveFocus() {
  if (!focus) return;
  focus = null; outline.selectedObjects = selected ? [selected] : [];
  applyVisibility(); renderSelection();
  if (overview && !study) frame(overviewBox(), FRONT, OVERVIEW.pad, 520); else frameAll(FRONT, 520);
}
/** Show the structures of these references alone, listed by name. */
async function openGroup(title: string, refs: string[], view?: View) {
  say(`opening ${title.toLowerCase()}…`);
  let meshes: OrganMesh[];
  try { meshes = await need(refs); } catch { return; }
  if (!meshes.length) return;
  if (tab !== 'explore') setTab('explore');
  select(null);
  enterFocus(meshes, title);
  setSheet('open');
  frameMeshes(meshes, view ?? FRONT, 1.12);
}
$('back').onclick = () => {
  if (ladder.length > 1) { goRung(ladder.length - 2); return; }   // (on the zoom ladder: one rung up)
  searchInput.value = ''; searchClear.hidden = true;
  const from = microNow() ? microFrom : null;
  microFrom = null;
  select(null);
  if (from) { enterFocus(from.meshes, from.title); setSheet('open'); frameMeshes(from.meshes, FRONT, 1.12); return; }   // up from the cells, back to the organ
  leaveFocus(); setSheet('peek');
};


// ---------------------------------------------------------------- the zoom ladder: body → organ → part → tissue → cell → molecule
// A double tap (or "Go deeper") moves one rung down: on the body, to the organ the part belongs to, shown alone, framed
// and labelled; on an organ, to the part alone; from a part, to the scene under the microscope of the tissue it is made of
// (zoom.ts: ENTRY); in a scene, to the finer scene of the part tapped (zoom.ts: DEEPER). The rungs are listed at the top,
// each a step back; every rung shows a true scale bar. Back, × and a double tap on empty space go up one rung.
interface Rung { kind: 'body' | 'organ' | 'part' | 'scene'; title: string; meshes?: OrganMesh[]; scene?: string; part?: OrganEntry; view?: View }
let ladder: Rung[] = [];
/** set while the ladder itself is changing the view: what it does then is not taken as leaving the ladder */
let ladderBusy = false;
/** labels turned on by the ladder (not by her): turned off again when the ladder is left */
let labelsAuto = false;
/** How long the view takes to leave one scale and arrive at the next (chosen, for the look of it). */
const ZOOM_LEAVE_MS = 230, ZOOM_ARRIVE_MS = 650, ZOOM_ISOLATE_MS = 320;
/** An organ of the Browse list is the first rung if its parts span less than this (metres, the diagonal of their box:
 *  chosen so that the heart 0.24, a kidney 0.32, the lungs 0.54 and the brain 0.60 are, and the whole gut 0.76, the spine
 *  0.78 and the knee 0.84 are not); a group of the atlas, if it spans less than GROUP_SPAN_MAX (chosen: a muscle with
 *  its heads, a lobe of a lung, a lobe of the brain). */
const ORGAN_SPAN_MAX = 0.65, GROUP_SPAN_MAX = 0.45;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const shortTitle = (t: string) => t.split(/[:(]/)[0].trim();
/** the diagonal of the box of some structures of the atlas, from the manifest (nothing needs to be loaded) */
function spanOf(list: OrganEntry[]) {
  const b = new THREE.Box3();
  for (const o of list) b.union(new THREE.Box3(new THREE.Vector3(...o.bbox.min), new THREE.Vector3(...o.bbox.max)));
  return b.isEmpty() ? Infinity : b.getSize(new THREE.Vector3()).length();
}
/** The organ a structure belongs to, as the first rung: the smallest organ of the Browse list that holds it, else the
 *  nearest group of the atlas that is organ-sized, else none (the structure is shown alone). */
function organOf(o: OrganEntry): { title: string; refs: string[]; view?: View } | null {
  let best: { title: string; refs: string[]; view?: View; n: number } | null = null;
  for (const g of ORGANS) {
    if ((g.sex && g.sex !== sex) || g.noLadder) continue;
    const list = g.refs.flatMap(entries);
    if (list.length < 2 || !list.includes(o) || (best && list.length >= best.n) || spanOf(list) > ORGAN_SPAN_MAX) continue;
    best = { title: g.label, refs: g.refs, view: g.view, n: list.length };
  }
  if (best) return best;
  for (const p of o.parents) {                                     // (of its own side: the left biceps, not both)
    const at = o.side ? `@${o.side}` : '', ref = (p.endsWith('.g') ? p : `${p}+`) + at, list = entries(ref);
    if (list.length >= 2 && list.length <= 80 && spanOf(list) <= GROUP_SPAN_MAX) return { title: p.replace(/\.g$/, '') + (o.side === 'l' ? ' (left)' : o.side === 'r' ? ' (right)' : ''), refs: [ref] };
  }
  return null;
}
/** What is on screen, as rungs: used when the ladder is entered from a view opened some other way. */
function screenRungs(): Rung[] {
  const base: Rung = { kind: 'body', title: study ? study.label.replace(/ system$/, '') : 'Body' };
  const s = microNow();
  if (s) return [base, { kind: 'scene', title: s.title, scene: s.key, view: s.view as View }];
  if (focus && !focus.quiz) return [base, { kind: 'organ', title: focus.title, meshes: [...focus.meshes] }];
  return [base];
}
/** The ladder still describes what is on screen; if not (something else was opened), it is taken from the screen again. */
function syncLadder() {
  if (ladderBusy) return;
  const top = ladder[ladder.length - 1], s = microNow();
  const same = !!top && (top.kind === 'scene' ? s?.key === top.scene : top.kind === 'body' ? !focus : !!focus && !focus.quiz && !s && focus.title === top.title);
  if (same) return;
  // something was opened another way (Browse, search, a button on the card): it joins the ladder where it fits. A scene, or
  // a part of the organ on screen, goes below what is there (so Back returns to it, as before); a rung already on the list
  // is gone back to; anything else starts from the body.
  const now = focus && !focus.quiz ? screenRungs()[1] : undefined;
  const at = now ? ladder.findIndex((r) => (now.kind === 'scene' ? r.scene === now.scene : r.kind !== 'scene' && r.kind !== 'body' && r.title === now.title)) : -1;
  if (!now) ladder = [];
  else if (at >= 0) ladder = ladder.slice(0, at + 1);
  else if (top && top.kind !== 'body' && (now.kind === 'scene' || (top.meshes && now.meshes!.every((m) => top.meshes!.includes(m))))) ladder.push(now.kind === 'scene' ? now : { ...now, kind: 'part' });
  else ladder = screenRungs();
  if (ladder.length < 2) endLadderLabels();
  renderLadder();
}
function autoLabels() { if (!labelsOn) { labelsOn = true; labelsAuto = true; labelsDirty = true; labelsBtn.setAttribute('aria-pressed', 'true'); } }
function endLadderLabels() { if (labelsAuto) { labelsAuto = false; labelsOn = false; labelsDirty = true; labelsBtn.setAttribute('aria-pressed', 'false'); } }
/** Leave one scale for another that is not in the same space (the body and a scene, or two scenes): the view moves on
 *  in (or back out) as it darkens, the change is made, and it arrives moving the same way as it clears. */
async function travel(dir: 'in' | 'out', change: () => Promise<void> | void) {
  const t0 = controls.target.clone(), o0 = camera.position.clone().sub(t0);
  flyTo(t0.clone().addScaledVector(o0, dir === 'in' ? 0.45 : 1.9), t0, ZOOM_LEAVE_MS);
  fadeEl.classList.add('on');
  await wait(ZOOM_LEAVE_MS);
  try { await change(); } finally {
    if (flight) { flight.ms = 0; stepFlight(performance.now()); }              // the view the change chose, at once
    const t = controls.target.clone(), o = camera.position.clone().sub(t);
    camera.position.copy(t).addScaledVector(o, dir === 'in' ? 2.2 : 0.5);
    flyTo(t.clone().addScaledVector(o, 1), t, ZOOM_ARRIVE_MS);
    fadeEl.classList.remove('on');
  }
}
/** Show some structures alone, framing them first: the rest goes as the view arrives. */
async function isolate(meshes: OrganMesh[], title: string, view?: View, keep?: OrganMesh | null) {
  frameMeshes(meshes, view ?? FRONT, 1.12, ZOOM_ISOLATE_MS + 300);
  await wait(ZOOM_ISOLATE_MS);
  if (tab !== 'explore') setTab('explore');
  enterFocus(meshes, title);
  if (keep && meshes.includes(keep)) select(keep, undefined, byId.get(keep.userData.zid) ?? [keep]);
  setSheet('peek');
}
/** Put a rung on screen and make it the last. */
async function goRung(i: number) {
  const from = ladder[ladder.length - 1], r = ladder[i];
  if (!r) return;
  ladderBusy = true; closeDeeper();
  try {
    ladder = ladder.slice(0, i + 1);
    const leaveScene = from?.kind === 'scene' && r.kind !== 'scene';
    if (r.kind === 'body') {
      const go = () => { microFrom = null; select(null); leaveFocus(); setSheet('peek'); };
      if (leaveScene) await travel('out', go); else go();
      ladder = []; endLadderLabels();
    } else if (r.kind === 'scene') {
      await travel('out', () => openMicro(r.scene!));
    } else {
      const go = () => { select(null); enterFocus(r.meshes!, r.title); setSheet('peek'); frameMeshes(r.meshes!, r.view ?? FRONT, 1.12, leaveScene ? 0 : 520); };
      if (leaveScene) await travel('out', go); else go();
    }
  } finally { ladderBusy = false; renderLadder(); }
}
/** One rung down, from a structure tapped twice (or the one selected, for "Go deeper"). */
async function zoomInto(hit: OrganMesh | null) {
  if (tab !== 'explore' || focus?.quiz) return;
  if (!ladder.length) ladder = screenRungs();
  const top = ladder[ladder.length - 1];
  const scene = microNow();
  if (scene) {                                                       // in a scene: the finer scene of the part tapped
    const d = deeperFrom(scene.key, hit?.userData.organ.name);
    if (d.forPart) return goDeeper(d.forPart);
    if (hit) select(hit, undefined, byId.get(hit.userData.zid) ?? [hit]);
    if (d.to.length || d.beside.length) openDeeper(); else tell('Nothing finer is modelled here');
    return;
  }
  if (!hit) return;
  const o = hit.userData.organ;
  ladderBusy = true; closeDeeper();
  try {
    if (top.kind === 'body') {                                       // on the body: the organ it belongs to
      const g = organOf(o);
      if (g) {
        say(`opening ${g.title.toLowerCase()}…`);
        const meshes = (await need(g.refs)).filter((m) => !otherSex(m.userData.organ, sex));
        if (meshes.length > 1) { autoLabels(); await isolate(meshes, g.title, g.view, hit); ladder.push({ kind: 'organ', title: g.title, meshes, view: g.view }); return; }
      }
    }
    const own = byId.get(hit.userData.zid) ?? [hit];
    const many = !!focus && new Set([...focus.meshes].map((m) => m.userData.organ.name)).size > 1;
    if (top.kind === 'body' || (top.kind === 'organ' && many)) {     // the part alone
      const title = o.name + (o.side === 'l' ? ' (left)' : o.side === 'r' ? ' (right)' : '');
      autoLabels(); await isolate(own, title, top.view, hit);
      ladder.push({ kind: 'part', title, meshes: own, part: o, view: top.view });
      return;
    }
  } finally { ladderBusy = false; renderLadder(); }
  const steps = deeperSteps();                                      // a part already alone: down to its tissue
  if (steps.to[0]) return goDeeper(steps.to[0]);
}
/** The ways down from the last rung: for a scene, by the part selected in it; for an organ or a part, by what it is made of. */
function deeperSteps(): { to: Step[]; beside: Step[] } {
  const top = ladder[ladder.length - 1];
  if (!top || top.kind === 'body') return { to: [], beside: [] };
  if (top.kind === 'scene') return deeperFrom(top.scene!, selected && microOf(selected)?.key === top.scene ? selected.userData.organ.name : undefined);
  const part = selected && focus?.meshes.has(selected) ? selected.userData.organ : top.part;
  const row = part ? entryFor(part) : entryFor(top.meshes?.[0]?.userData.organ ?? null, top.title);
  return { to: row.to, beside: row.beside ?? [] };
}
async function goDeeper(step: Step) {
  closeDeeper();
  const s = MICRO.find((x) => x.key === step.to);
  if (!s) return;
  if (!ladder.length) ladder = screenRungs();
  ladderBusy = true;
  try {
    autoLabels();
    await travel('in', () => openMicro(s.key));
    if (microNow() === s) ladder.push({ kind: 'scene', title: s.title, scene: s.key, view: s.view as View });
  } finally { ladderBusy = false; renderLadder(); }
}
function closeDeeper() { $('deeper-list').hidden = true; $('deeper').setAttribute('aria-expanded', 'false'); }
function openDeeper() {
  const { to, beside } = deeperSteps(), list = $('deeper-list');
  if (!to.length && !beside.length) return;
  const row = (st: Step, i: number, kind: string) => { const s = MICRO.find((x) => x.key === st.to)!, sc = sceneScale(s.key); return `<button data-i="${i}" data-kind="${kind}"><b>${esc(shortTitle(s.title))}</b><small>${esc(st.why)}${sc ? ` · ${esc(sc.says)}` : ''}</small></button>`; };
  list.innerHTML = (to.length ? `<span class="eyebrow">Closer</span>${to.map((st, i) => row(st, i, 'to')).join('')}` : '') + (beside.length ? `<span class="eyebrow">At about this scale</span>${beside.map((st, i) => row(st, i, 'beside')).join('')}` : '');
  for (const b of list.querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => goDeeper((b.dataset.kind === 'to' ? to : beside)[+b.dataset.i!]);
  if (phone.matches && sheetState === 'open') setSheet('peek');   // (on a phone the expanded card would cover the list)
  list.hidden = false; $('deeper').setAttribute('aria-expanded', 'true');
}
$('deeper').onclick = () => {
  if (!$('deeper-list').hidden) { closeDeeper(); return; }
  const { to, beside } = deeperSteps();
  if (to.length === 1 && !beside.length) goDeeper(to[0]); else openDeeper();
};
/** The rungs at the top, each a step back, and under them the scale and the way down. */
function renderLadder() {
  const show = ladder.length > 1;
  ladderEl.hidden = !show; document.body.classList.toggle('laddered', show);
  if (!show) { closeDeeper(); layout(); return; }
  const crumbs = $('ladder-crumbs');
  crumbs.innerHTML = ladder.map((r, i) => `${i ? '<i>›</i>' : ''}<button data-i="${i}" title="${esc(r.title)}" ${i === ladder.length - 1 ? 'aria-current="page"' : ''}>${esc(r.kind === 'scene' ? shortTitle(r.title) : r.title)}</button>`).join('');
  for (const b of crumbs.querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => { if (+b.dataset.i! < ladder.length - 1) goRung(+b.dataset.i!); };
  crumbs.scrollLeft = crumbs.scrollWidth;
  const { to, beside } = deeperSteps();
  const btn = $<HTMLButtonElement>('deeper');
  btn.hidden = !to.length && !beside.length;
  btn.textContent = to.length ? 'Go deeper ›' : 'Related ›';
  scaleKey = ''; updateScale(); layout();
}
let scaleKey = '';
/** The scale bar: the real length that a stretch of the screen spans at the point the view turns about. */
function updateScale() {
  if (ladderEl.hidden) return;
  const top = ladder[ladder.length - 1], sc = top?.kind === 'scene' ? sceneScale(top.scene!) : null;
  const perPx = 2 * camera.position.distanceTo(controls.target) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / Math.max(1, canvas.clientHeight);
  const bar = scaleBar(sc ? perPx / sc.perMetre : perPx, phone.matches ? 72 : 96);
  const says = (sc ? `drawn ${sc.says}` : 'the atlas, life size') + (top?.kind === 'scene' && !deeperFrom(top.scene!).to.length ? ' · finest level' : '');
  const key = `${bar.label}|${bar.px.toFixed(0)}|${says}`;
  if (key === scaleKey) return;
  scaleKey = key;
  $('scalebar').style.setProperty('--bar', `${bar.px.toFixed(1)}px`);
  $('scale-len').textContent = bar.label; $('scale-says').textContent = says;
}

// ---------------------------------------------------------------- selection
/** For a muscle with known attachments: how far apart its origin and insertion are, at rest and in the current pose. */
function muscleLine(o: OrganMesh['userData']['organ']) {
  const len = rig?.muscleLength(o);
  if (!len) return '';
  const d = len.now - len.rest, pct = d / len.rest * 100;
  const now = Math.abs(d) < 0.0005 ? '' : `, now <b>${(len.now * 1000).toFixed(0)} mm</b> (${d > 0 ? 'stretched' : 'shortened'} ${Math.abs(d * 1000).toFixed(0)} mm, ${Math.abs(pct).toFixed(1)} %)`;
  return `<div class="meta">origin to insertion: ${(len.rest * 1000).toFixed(0)} mm at rest${now}</div>`;
}
const callout = $('callout');
let calloutAnchor: THREE.Vector3 | null = null;
function select(m: OrganMesh | null, point?: THREE.Vector3, also: OrganMesh[] = []) {
  invalidate();
  selected = m;
  outline.selectedObjects = m ? [...(byId.get(m.userData.zid) ?? [m]), ...also] : [];   // every part of the organ
  if (!m) { callout.hidden = true; calloutAnchor = null; renderSelection(); return; }
  const o = m.userData.organ;
  const side = o.side === 'l' ? 'left' : o.side === 'r' ? 'right' : '';
  $('callout-name').textContent = o.name + (side ? ` (${side})` : '');
  $('callout-meta').textContent = `${layerLabel(o.system)} · ${o.kind ?? o.tissue}`;
  calloutAnchor = point ? point.clone() : new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
  callout.hidden = false;
  renderSelection();
}
/** The atlas's descriptions are encyclopedia text with `== Section ==` marks: the marks become headings. */
const prose = (text: string) => text.replace(/\s*={2,}\s*([^=]+?)\s*={2,}\s*/g, '<br><br><b>$1</b><br>');
/** The Explore page: what is selected, or the system being studied, or where to start. */
function renderSelection() {
  const sel = $('selection'), parts = $('parts'), crumb = $('crumb'), home = $('home');
  const inOrgan = !!focus && !focus.quiz;
  crumb.hidden = !inOrgan;
  if (inOrgan) {
    const names = new Map<string, OrganMesh[]>();
    for (const m of focus!.meshes) { const l = names.get(m.userData.organ.name); if (l) l.push(m); else names.set(m.userData.organ.name, [m]); }
    $('crumb-title').textContent = focus!.title;
    $('crumb-count').textContent = names.size > 1 ? `${names.size} parts` : '';
    parts.hidden = names.size < 2;
    parts.innerHTML = [...names.keys()].sort((a, b) => a.localeCompare(b)).map((n) => `<button data-name="${esc(n)}" class="${selected?.userData.organ.name === n ? 'on' : ''}">${esc(n)}<small>${esc(names.get(n)![0].userData.organ.kind ?? names.get(n)![0].userData.organ.tissue)}</small></button>`).join('');
    for (const b of parts.querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => { const l = names.get(b.dataset.name!)!; select(l[0], undefined, l); frameMeshes(l, undefined, -1); sheet.scrollTop = 0; };
  } else parts.hidden = true;
  if (selected || inOrgan) browsing = false;
  home.hidden = !browsing && (!!selected || inOrgan || !!study);
  if (selected) {
    const o = selected.userData.organ;
    const side = o.side === 'l' ? 'left' : o.side === 'r' ? 'right' : '';
    const groups = o.parents.slice(0, 3).map((p) => ({ label: p.replace(/\.g$/, '').replace(/\.$/, ''), ref: p.endsWith('.g') ? p : `${p}+` })).filter((g) => entries(g.ref).length > 1 && g.label !== focus?.title);
    const own = byParent.get(o.name)?.length ? [{ label: o.name, ref: `${o.name}+` }] : [];
    const scope = o.system === 'micro' ? undefined : MICRO.find((x) => x.of(o));          // what it is made of, at the scale of cells
    const mact = actionOf(o);
    sel.innerHTML = `<h2>${esc(o.name)}${side ? ` <small class="muted">(${side})</small>` : ''}</h2>
      <div class="meta">${layerLabel(o.system)} · ${o.kind ?? o.tissue}${o.optional ? ' · variant structure' : ''}</div>
      ${sex === 'm' ? muscleLine(o) : ''}${ATLAS_WINDOWS[o.id] ? `<div class="gap">${esc(ATLAS_WINDOWS[o.id])}</div>` : ''}${o.description ? `<div class="desc">${prose(o.description)}</div>` : ''}
      ${mact ? '<div class="exs" id="exlist"></div>' : ''}
      ${mact ? `<div class="acts"><button class="pri" data-act="action">${movesOf(mact.e).length ? 'Show action' : 'What it does'}</button>${actionTarget()?.muscle === mact.e.key ? '<button data-act="action-stop">Stop action</button>' : ''}</div>` : ''}
      <div class="acts"><button data-act="isolate">Show alone</button><button data-act="hide">Take away</button><button data-act="zoom">Zoom to</button></div>
      ${scope ? `<div class="acts"><button data-act="micro">Under the microscope: ${esc(scope.title.toLowerCase())}</button></div>` : ''}
      ${[...own, ...groups].length ? `<label>Part of</label><div class="chips-wrap">${[...own, ...groups].map((g) => `<button data-ref="${esc(g.ref)}" data-label="${esc(g.label)}">${esc(g.label)} <i>${entries(g.ref).length}</i></button>`).join('')}</div>` : ''}`;
    const m = selected;
    const act = (name: string) => sel.querySelector<HTMLButtonElement>(`[data-act=${name}]`)!;
    act('isolate').onclick = () => { const l = o.system === 'micro' ? byId.get(o.id) ?? [] : meshesOf(byName.get(o.name) ?? []); enterFocus(l.length ? l : [m], o.name); frameMeshes(l.length ? l : [m], undefined, 1.3); };
    act('hide').onclick = () => takeAway(m);
    act('zoom').onclick = () => frameMeshes(byId.get(m.userData.zid) ?? [m], undefined, -1);
    if (scope) act('micro').onclick = () => openMicro(scope.key);
    if (mact) fillExercises(sel.querySelector<HTMLElement>('#exlist')!, mact.e.key);
    if (mact) { sel.querySelector<HTMLButtonElement>('[data-act=action]')!.onclick = () => startAction({ muscle: mact.e.key, side: mact.side }); const stop = sel.querySelector<HTMLButtonElement>('[data-act=action-stop]'); if (stop) stop.onclick = () => { startAction(null); renderSelection(); }; }
    for (const b of sel.querySelectorAll<HTMLButtonElement>('[data-ref]')) b.onclick = () => openGroup(b.dataset.label!, [b.dataset.ref!]);
  } else if (inOrgan) {
    const here = microNow(), down = here ? undefined : MICRO.find((x) => organsOf(x).includes(focus!.title));
    sel.innerHTML = `${here ? `<div class="desc">${esc(here.blurb)}</div>${(microFacts.get(here.key) ?? []).map((f) => `<div class="gap">${esc(f)}</div>`).join('')}` : ''}<p class="hint">Tap a part on the model or in the list${labelsOn ? '' : ', or turn on Labels to see them all named'}.</p>
      ${down ? `<div class="acts"><button data-act="micro">Under the microscope: ${esc(down.title.toLowerCase())}</button></div>` : ''}`;
    if (down) sel.querySelector<HTMLButtonElement>('[data-act=micro]')!.onclick = () => openMicro(down.key);
  }
  else if (study) {
    const s = study;
    const topics = TOPICS.filter((t) => s.topics.includes(t.key) && (!t.sex || t.sex === sex)), scenes = MICRO.filter((m) => m.study?.includes(s.key));
    const gap = sex === 'f' ? s.gapFemale ?? s.gap : s.gap;
    sel.innerHTML = `<div class="study"><h2>${esc(s.label)}<small>MCAT ${s.aamc}</small></h2><div class="desc">${esc(s.blurb)}</div>${gap ? `<div class="gap">${esc(gap)}</div>` : ''}
      <div class="acts">${topics.length ? '<button class="pri" data-act="quiz">Quiz me</button>' : ''}<button data-act="all">Whole body</button></div>
      ${scenes.length ? `<label>Under the microscope</label><div class="chips-wrap">${scenes.map((m) => `<button data-micro="${m.key}">${esc(m.title)}</button>`).join('')}</div>` : ''}
      ${s.key === 'muscular' || s.key === 'skeletal' ? `<label>Range of motion</label><div class="chips-wrap">${JOINT_ROM.map((j) => `<button data-rom="${j.joint}">${esc(j.label)}</button>`).join('')}</div><p class="hint">Or tap a muscle, then Show action.</p>` : ''}
      ${s.key === 'muscular' ? `<label>Exercises: muscles working together</label><div class="chips-wrap">${EXERCISES.map((e) => `<button data-ex="${e.key}">${esc(e.name.replace(/ \(.*\)$/, ''))}</button>`).join('')}</div>` : ''}
      ${topics.map((t) => `<label>${esc(t.label)}</label><div class="list">${t.items.map((it, i) => (!it.sex || it.sex === sex ? `<button data-topic="${t.key}" data-i="${i}">${esc(it.label)}</button>` : '')).join('')}</div>`).join('')}</div>`;
    const quizBtn = sel.querySelector<HTMLButtonElement>('[data-act=quiz]'); if (quizBtn) quizBtn.onclick = () => setTab('quiz');
    sel.querySelector<HTMLButtonElement>('[data-act=all]')!.onclick = () => { wholeBody(); };
    for (const b of sel.querySelectorAll<HTMLButtonElement>('[data-micro]')) b.onclick = () => openMicro(b.dataset.micro!);
    for (const b of sel.querySelectorAll<HTMLButtonElement>('[data-ex]')) b.onclick = () => startAction({ exercise: b.dataset.ex!, side: 'r' });
    for (const b of sel.querySelectorAll<HTMLButtonElement>('[data-rom]')) b.onclick = () => startAction({ joint: b.dataset.rom as ActionTarget['joint'], side: 'r' });
    for (const b of sel.querySelectorAll<HTMLButtonElement>('[data-topic]')) b.onclick = () => { const it = TOPICS.find((t) => t.key === b.dataset.topic)!.items[+b.dataset.i!]; goTo(it.refs, it.view); };
  } else sel.innerHTML = browsing ? '' : '<p class="hint">Tap a structure on the model to name it, or search for one.</p>';
  syncSystems();
  renderAction();
  syncLadder();
  // the card comes when there is something on it, and goes when there is not
  if (tab === 'explore' && sheetState === 'shut' && selected) setSheet('peek');
  else if (sheetState === 'peek' && cardEmpty()) setSheet('shut');
}
function updateCallout() {
  if (!calloutAnchor || callout.hidden) return;
  const p = calloutAnchor.clone().project(camera);
  const x = (p.x + 1) / 2 * canvas.clientWidth, y = (1 - p.y) / 2 * canvas.clientHeight;
  callout.style.left = `${x}px`; callout.style.top = `${y}px`;
  callout.style.opacity = p.z < 1 ? '1' : '0';
}
// ---------------------------------------------------------------- labels: a targeted set, pinned to the model
interface Lab { name: string; meshes: OrganMesh[]; own: Set<THREE.Object3D>; /** points on it, the best first */ cands: THREE.Vector3[]; anchor: THREE.Vector3; /** the same points, and the anchor, as the first mesh carries them: so that a label follows a part that moves */ local: THREE.Vector3[]; al: THREE.Vector3; aw: THREE.Vector3; /** what it names is not there at this moment of a motion */ gone: boolean; /** nothing of it is in sight: it lies behind what is drawn */ hid: boolean; el: HTMLButtonElement; line: SVGPathElement; dot: SVGCircleElement; w: number; h: number; /** where it was put last (kept if it still fits) */ slot?: string }
const labelLayer = $('labels'), labelLines = document.getElementById('label-lines')!, labelsBtn = $<HTMLButtonElement>('labels-btn');
let labelsOn = false, labelsDirty = true, labs: Lab[] = [];
try { labelsOn = localStorage.getItem('anatomy.labels') === '1'; } catch { /* a sandboxed frame may refuse storage: the switch still works */ }
labelsBtn.setAttribute('aria-pressed', String(labelsOn));
/** What is labelled: in a study view, the structures that system's quiz asks for, by the names the MCAT uses; with an
 *  organ or a microscopic scene opened, its parts; on the whole body as it opens, its large organs. Otherwise nothing:
 *  there would be thousands. */
function labelTargets(): { name: string; meshes: OrganMesh[] }[] {
  if (tab === 'quiz' || focus?.quiz) return [];
  const shown = (m: OrganMesh) => (m.userData.away ? !!m.userData.vis0 : m.visible) && (systems.get(m.userData.system)?.group.visible ?? false);   // (a part a motion has hidden for the moment keeps its label for when it is back)
  const out = new Map<string, OrganMesh[]>();
  if (focus) {
    // first what the quizzes ask for, by the names they use (a valve, not its three leaflets); then the other parts, the large ones first
    const used = new Set<OrganMesh>(), first: { name: string; meshes: OrganMesh[] }[] = [];
    if (!microNow()) for (const t of TOPICS) {
      if (t.sex && t.sex !== sex) continue;
      for (const it of t.items) {
        if (it.sex && it.sex !== sex) continue;
        const l = meshesOf(it.refs.flatMap(entries));
        if (!l.length || l.length === focus.meshes.size || !l.every((m) => focus!.meshes.has(m) && shown(m)) || l.every((m) => used.has(m))) continue;
        for (const m of l) used.add(m);
        first.push({ name: it.label, meshes: l });
      }
    }
    for (const m of focus.meshes) {
      if (!shown(m) || used.has(m)) continue;
      const o = m.userData.organ, name = o.name + (o.side === 'l' ? ' (left)' : o.side === 'r' ? ' (right)' : '');
      const l = out.get(name); if (l) l.push(m); else out.set(name, [m]);
    }
    const size = new Map([...out].map(([name, l]) => [name, boxOf(l).getSize(new THREE.Vector3()).length()] as [string, number]));
    return [...first, ...[...out].sort((a, b) => size.get(b[0])! - size.get(a[0])!).map(([name, meshes]) => ({ name, meshes }))];   // (the small ones are named as she moves in)
  }
  if (study) {
    for (const t of TOPICS) {
      if (!study.topics.includes(t.key) || (t.sex && t.sex !== sex)) continue;
      for (const it of t.items) {
        if ((it.sex && it.sex !== sex) || out.has(it.label)) continue;
        const l = meshesOf(it.refs.flatMap(entries)).filter((m) => shown(m) && (sysOpacity.get(m.userData.system) ?? 1) >= 0.5);
        if (l.length) out.set(it.label, l);
      }
    }
  }
  else if (overview) {                                   // the whole body: its large organs
    for (const [name, ref] of OVERVIEW.labels) {
      const l = meshesOf(entries(ref)).filter((m) => shown(m) && !otherSex(m.userData.organ, sex) && (sysOpacity.get(m.userData.system) ?? 1) >= 0.5);
      if (l.length) out.set(name, l);
    }
  }
  return [...out].map(([name, meshes]) => ({ name, meshes }));
}
/** Where a label points: on the largest piece, the point of its surface nearest the middle of its box (the middle
 *  itself may be in mid-air, as in a rib or a loop of bowel). */
function anchorOf(meshes: OrganMesh[]) {
  const one = new THREE.Box3(), v = new THREE.Vector3();
  let best = meshes[0], size = -1;
  for (const m of meshes) { one.setFromObject(m); const s = one.getSize(v).lengthSq(); if (s > size) { size = s; best = m; } }
  if (best.userData.label) return best.localToWorld(best.userData.label.clone());
  const c = one.setFromObject(best).getCenter(new THREE.Vector3()), out = c.clone();
  const pos = best.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 3000));
  let d = Infinity;
  for (let i = 0; i < pos.count; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(best.matrixWorld); const q = v.distanceToSquared(c); if (q < d) { d = q; out.copy(v); } }
  return out;
}
/** More points on the same structure, for when the first is out of sight: spread over its largest pieces. */
function anchorsOf(meshes: OrganMesh[]) {
  const out = [anchorOf(meshes)], one = new THREE.Box3(), v = new THREE.Vector3();
  const size = new Map(meshes.map((m) => [m, one.setFromObject(m).getSize(v).lengthSq()] as [OrganMesh, number]));
  [...meshes].sort((a, b) => size.get(b)! - size.get(a)!).slice(0, 3).forEach((m, k) => {
    const pos = m.geometry.attributes.position, n = k ? 3 : 9;
    for (let j = 0; j < n; j++) out.push(new THREE.Vector3().fromBufferAttribute(pos, Math.floor(((j + 0.5) / n) * pos.count)).applyMatrix4(m.matrixWorld));
  });
  return out;
}
const labelRay = new THREE.Raycaster();
(labelRay as any).firstHitOnly = true;
/** A label must point at what it names, not at whatever lies in front of it, and at a part of it that is on screen.
 *  For each label: the first of its points that is in the picture and that the eye can see becomes its anchor (the one
 *  it has is asked first, so a label stays put while it can). Failing that, a point of the structure found by looking
 *  through the screen itself, on a grid: moved in close, the piece of it in view is the one named. If nothing of it
 *  can be seen but a point of it is in the picture, it lies behind what is drawn, and is not named until it comes into sight. */
function sightLabels(inView: (p: THREE.Vector3) => boolean, x0: number, x1: number, y0: number, y1: number, w: number, h: number) {
  if (section.on) { for (const lab of labs) { lab.hid = false; lab.anchor = lab.cands[0]; } return; }   // with the body cut open, what is in sight is not asked
  const solid = tappable(), eye = camera.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3();
  Rig.refit(solid);                                    // moved meshes: bring their picking structure up to date
  const owner = new Map<THREE.Object3D, Lab>();
  for (const lab of labs) for (const m of lab.meshes) if (!owner.has(m)) owner.set(m, lab);
  const seen = new Map<Lab, THREE.Vector3>(), ndc = new THREE.Vector2();
  for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) {
    ndc.set(((x0 + (gx + 0.5) / 5 * (x1 - x0)) / w) * 2 - 1, -((y0 + (gy + 0.5) / 7 * (y1 - y0)) / h) * 2 + 1);
    labelRay.setFromCamera(ndc, camera);
    const hit = labelRay.intersectObjects(solid, false)[0], lab = hit && owner.get(hit.object);
    if (lab && !seen.has(lab)) seen.set(lab, hit.point.clone());
  }
  for (const lab of labs) {
    let found = false, tries = 0, behind = false;
    for (const c of [lab.anchor, ...lab.cands]) {
      if (!inView(c)) continue;
      if (++tries > 5) break;
      labelRay.set(eye, dir.subVectors(c, eye).normalize());
      const hit = labelRay.intersectObjects(solid, false)[0];
      if (!hit) { lab.anchor = c; found = true; break; }
      if (lab.own.has(hit.object)) { lab.anchor = hit.point.clone(); found = true; break; }
      behind = true;
    }
    if (!found) { const p = seen.get(lab); if (p) { lab.anchor = p; found = true; } }
    if (!found && !behind) lab.anchor = lab.cands[0];
    lab.hid = !found;
  }
}
const SVG = 'http://www.w3.org/2000/svg';
function rebuildLabels() {
  labelsDirty = false;
  for (const l of labs) { l.el.remove(); l.line.remove(); l.dot.remove(); }
  labs = labelTargets().slice(0, 80).map((t) => {
    const el = document.createElement('button');
    el.textContent = t.name;
    el.onclick = () => { select(t.meshes[0], undefined, t.meshes); sheet.scrollTop = 0; };
    labelLayer.appendChild(el);
    const line = document.createElementNS(SVG, 'path'), dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('r', '2.5');
    labelLines.append(line, dot);
    const cands = anchorsOf(t.meshes), local = cands.map((c) => t.meshes[0].worldToLocal(c.clone()));
    return { name: t.name, meshes: t.meshes, own: new Set<THREE.Object3D>(t.meshes), cands, anchor: cands[0], local, al: local[0].clone(), aw: new THREE.Vector3(), gone: false, hid: false, el, line, dot, w: 0, h: 0 };
  });
  sighted = 0;
  for (const l of labs) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
}
/** Parts have moved: their labels' points go with them, whether the mesh itself was moved or a piece of it in the shader. */
function followLabels() {
  for (const lab of labs) {
    const m0 = lab.meshes[0], mw = m0.matrixWorld;
    for (let k = 0; k < lab.cands.length; k++) { motion.carry(m0, lab.cands[k].copy(lab.local[k])); lab.cands[k].applyMatrix4(mw); }
    lab.gone = !motion.carry(m0, lab.aw.copy(lab.al));
    lab.anchor = lab.aw.applyMatrix4(mw);
  }
}
const _lp = new THREE.Vector3(), _seenP = new THREE.Vector3(), _seenQ = new THREE.Quaternion();
let sighted = 0, sightDue = 0;
/** Each frame: the labels of what is in view and in sight are set beside their structures, none covering another, each
 *  with a line to its structure (see the placement below). */
function updateLabels() {
  const want = labelsOn && tab !== 'quiz' && !focus?.quiz;
  if (labelLayer.hidden === want) labelLayer.hidden = !want;
  if (!want) return;
  if (labelsDirty) rebuildLabels();
  if (motionMoved) { motionMoved = false; followLabels(); }
  const w = canvas.clientWidth, h = canvas.clientHeight, gap = 4;
  const x0 = inset.left + 6, x1 = w - inset.right - 6, y0 = inset.top + 4, y1 = h - inset.bottom - 6;
  const max = Math.max(4, Math.min(phone.matches ? 12 : 20, 2 * Math.floor((y1 - y0) / 42)));
  // what is in sight changes with the view: asked again when the camera has moved, a few times a second at most
  const now = performance.now(), moved = !sighted || !_seenP.equals(camera.position) || !_seenQ.equals(camera.quaternion);
  const place = (p: THREE.Vector3) => { _lp.copy(p).project(camera); return { x: (_lp.x + 1) / 2 * w, y: (1 - _lp.y) / 2 * h, ok: _lp.z < 1 }; };
  const inView = (p: THREE.Vector3) => { const q = place(p); return q.ok && q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1; };
  if (moved && now - sighted > 140) {
    sighted = now; _seenP.copy(camera.position); _seenQ.copy(camera.quaternion);
    sightLabels(inView, x0, x1, y0, y1, w, h);
    // (the anchor it chose is kept as the first mesh carries it, as built: one of its own points, or a point where the line of sight met it)
    for (const lab of labs) { const k = lab.cands.indexOf(lab.anchor); if (k >= 0) lab.al.copy(lab.local[k]); else lab.meshes[0].worldToLocal(lab.al.copy(lab.anchor)); }
    if (motion.scene) followLabels();
    for (const lab of labs) { lab.el.classList.toggle('hid', lab.hid); lab.line.classList.toggle('hid', lab.hid); lab.dot.classList.toggle('hid', lab.hid); }
  } else if (moved && !sightDue) sightDue = window.setTimeout(() => { sightDue = 0; invalidate(); }, 160);
  // Which labels are shown: those whose structure is in the free part of the picture and in sight (one that lies behind
  // what is drawn is left out: its label would seem to name the thing in front; with the body cut open all are in
  // sight), the selected one first, then in the order of labelTargets (what the exam asks for, then the larger parts).
  const on: { lab: Lab; x: number; y: number }[] = [];
  const order = selected ? [...labs.filter((l) => l.meshes.includes(selected!)), ...labs.filter((l) => !l.meshes.includes(selected!))] : labs;
  const named = !phone.matches && !callout.hidden ? selected : null;   // (on a wide screen the selected part already has its callout)
  for (const lab of order) {
    const q = place(lab.anchor);
    if (on.length < max && q.ok && q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1 && !lab.meshes[0].userData.away && !lab.gone && !lab.hid && !(named && lab.meshes.includes(named))) on.push({ lab, x: q.x, y: q.y });
  }
  // Each is set beside its own point, on the side away from the middle of the picture (so that the lines run outwards and
  // seldom cross), as close as it can be without covering a label already placed, another label's point, or the edge of
  // the free area; failing that at the edge of the picture; failing that it is left out (a lower one gives way to a higher
  // one). The place it had last time is preferred, so that labels do not jump about as the view turns.
  const placed: { l: number; t: number; r: number; b: number }[] = [], lines: [number, number, number, number][] = [];
  const cx = (x0 + x1) / 2, DY = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5], GX = [14, 40, 76];
  const hits = (a: { l: number; t: number; r: number; b: number }) => placed.some((b) => a.l < b.r + 3 && a.r > b.l - 3 && a.t < b.b + 2 && a.b > b.t - 2);
  const cross = (ax: number, ay: number, bx: number, by: number) => lines.reduce((n, [cx1, cy1, dx, dy]) => {
    const d = (bx - ax) * (dy - cy1) - (by - ay) * (dx - cx1); if (Math.abs(d) < 1e-6) return n;
    const u = ((cx1 - ax) * (dy - cy1) - (cy1 - ay) * (dx - cx1)) / d, v = ((cx1 - ax) * (by - ay) - (cy1 - ay) * (bx - ax)) / d;
    return n + (u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98 ? 1 : 0);
  }, 0);
  const shown = new Set<Lab>();
  for (const o of on) {
    const { w: lw, h: lh } = o.lab, out = o.x < cx ? -1 : 1;
    let best: { l: number; t: number; key: string; ex: number; ey: number } | null = null, bestScore = Infinity;
    const tryAt = (l: number, t: number, key: string, cost: number) => {
      if (l < x0 || l + lw > x1 || t < y0 || t + lh > y1) return;
      const rect = { l, t, r: l + lw, b: t + lh };
      if (hits(rect)) return;
      const ex = o.x < l ? l : o.x > l + lw ? l + lw : o.x, ey = t + lh / 2;
      let score = cost + 30 * cross(o.x, o.y, ex, ey);
      for (const p of on) if (p !== o && p.x > l - 4 && p.x < l + lw + 4 && p.y > t - 4 && p.y < t + lh + 4) score += 45;   // (it would cover the point another names)
      if (o.lab.slot === key) score -= 24;
      if (score < bestScore) { bestScore = score; best = { l, t, key, ex, ey }; }
    };
    for (const side of [out, -out]) for (const k of DY) {
      const t = o.y + k * (lh + 4) - lh / 2, away = Math.abs(k) * 9 + (side === out ? 0 : 55);
      GX.forEach((g, gi) => tryAt(side > 0 ? o.x + g : o.x - g - lw, t, `${side}:${k}:${gi}`, away + g * 0.5));
      tryAt(side > 0 ? x1 - lw : x0, t, `${side}:${k}:e`, away + 60 + Math.abs((side > 0 ? x1 - lw : x0 + lw) - o.x) * 0.12);   // (at the edge of the picture)
    }
    if (!best) continue;
    const b = best as { l: number; t: number; key: string; ex: number; ey: number };
    o.lab.slot = b.key;
    placed.push({ l: b.l, t: b.t, r: b.l + lw, b: b.t + lh }); lines.push([o.x, o.y, b.ex, b.ey]); shown.add(o.lab);
    o.lab.el.style.transform = `translate(${b.l.toFixed(1)}px,${b.t.toFixed(1)}px)`;
    o.lab.el.classList.toggle('on', !!selected && o.lab.meshes.includes(selected));
    o.lab.line.setAttribute('d', `M${b.ex.toFixed(1)} ${b.ey.toFixed(1)}L${o.x.toFixed(1)} ${o.y.toFixed(1)}`);
    o.lab.dot.setAttribute('cx', o.x.toFixed(1)); o.lab.dot.setAttribute('cy', o.y.toFixed(1));
  }
  for (const lab of labs) {
    const show = shown.has(lab) ? '' : 'none';
    if (lab.el.style.display !== show) { lab.el.style.display = show; lab.line.style.display = show; lab.dot.style.display = show; }
  }
}
function setLabels(on: boolean) {
  labelsOn = on; labelsDirty = true; labelsAuto = false;
  labelsBtn.setAttribute('aria-pressed', String(on)); $<HTMLInputElement>('labels-chk').checked = on;
  try { localStorage.setItem('anatomy.labels', on ? '1' : '0'); } catch { /* as above */ }
  if (on) tell(labelTargets().length ? 'Labels on. A part hidden behind others is not named until it comes into sight' : 'Labels name the parts of a system, an organ or a microscope scene: open one');
  renderSelection(); invalidate();
}
labelsBtn.onclick = () => setLabels(!labelsOn);
$<HTMLInputElement>('labels-chk').checked = labelsOn;
$<HTMLInputElement>('labels-chk').onchange = (e) => setLabels((e.target as HTMLInputElement).checked);

/** Find structures by reference on the whole body: turn their layers on, outline them and fly to them. */
async function goTo(refs: string[], view?: View) {
  let meshes: OrganMesh[];
  try { meshes = await need(refs); } catch { return; }
  if (!meshes.length) return;
  const cells = microOf(meshes[0]);
  if (cells) { openMicro(cells.key, meshes[0].userData.organ.name); return; }
  if (meshes.every((m) => otherSex(m.userData.organ, sex))) { tell(`That is on the ${sex === 'f' ? 'male' : 'female'} body: switch to ${sex === 'f' ? 'Male' : 'Female'} to see it`); return; }
  if (focus && !meshes.every((m) => focus!.meshes.has(m))) { focus = null; }
  if (tab !== 'explore') setTab('explore');
  for (const m of meshes) {
    const name = m.userData.system;
    if (!focus) { sysVisible.set(name, true); if ((sysOpacity.get(name) ?? 1) < 0.5) sysOpacity.set(name, 1); const only = sysOnly.get(name); if (only && !only.has(m.userData.zid)) only.add(m.userData.zid); }
    m.userData.hidden = false;
  }
  for (let i = removed.length - 1; i >= 0; i--) if (removed[i].meshes.some((m) => meshes.includes(m))) removed.splice(i, 1);
  renderRemoved(); applyVisibility();
  select(meshes[0], undefined, meshes);
  setSheet('peek');
  frameMeshes(meshes, view, -1);
}
function renderOrgans() {
  $('organs').innerHTML = ORGANS.map((o, i) => (!o.sex || o.sex === sex ? `<button data-i="${i}">${esc(o.label)}</button>` : '')).join('');
  for (const b of $('organs').querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => { const o = ORGANS[+b.dataset.i!]; openGroup(o.label, o.refs, o.view); };
}
/** The box of the whole body: its skin, see-through or not, once it has arrived. */
function overviewBox() {
  const skin = systems.get('integumentary'), l = skin ? skin.meshes.filter((m) => m.visible || m.userData.vis0) : [];
  const box = l.length ? boxOf(l) : new THREE.Box3();
  return box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-0.45, 0, -0.2), new THREE.Vector3(0.45, 1.78, 0.2)) : box;
}
/** The whole body as it opens: a glass skin with the organs, vessels and nerves inside (OVERVIEW). */
async function wholeBody(ms = 520) {
  if (tab !== 'explore') setTab('explore');
  study = null; overview = true; browsing = false; sysOnly.clear(); if (focus) { focus = null; microFrom = null; }
  if (actionTarget()) { setActionTarget(null); renderAction(); }
  select(null);
  for (const n of Object.keys(manifest.systems)) { sysVisible.set(n, n in OVERVIEW.layers); sysOpacity.set(n, OVERVIEW.layers[n] ?? 1); }
  for (const [sys, refs] of Object.entries(OVERVIEW.only)) sysOnly.set(sys, new Set(refs.flatMap(entries).map((o) => o.id)));
  applyVisibility(); renderSelection(); setHash('');
  if (tab === 'explore') setSheet('peek');
  frame(overviewBox(), FRONT, OVERVIEW.pad, ms);
  const [first, ...rest] = Object.keys(OVERVIEW.layers).filter((x) => x in manifest.systems);
  try { await ensureLoaded(first); } catch { /* said in the status line */ }
  if (!overview || study) return;
  if (auto) frame(overviewBox(), FRONT, OVERVIEW.pad, ms);   // (fitted to the skin once it is there, unless she has moved the view)
  await Promise.all(rest.map((n) => ensureLoaded(n).catch(() => {})));
}

// ---------------------------------------------------------------- study views: one MCAT system, opened by #name
/** The address follows the view, so a copied link opens the same system. (On claude.ai only a plain `#name` is carried between the page and its link.) */
function setHash(key: string) { try { if (decodeURIComponent(location.hash.slice(1)) !== key) location.hash = key; } catch { /* a sandboxed frame may refuse: the view still changes */ } }
async function applyStudy(s: StudySystem, ms = 520) {
  if (tab !== 'explore') setTab('explore');
  if (focus) focus = null;
  select(null);
  if (actionTarget()) { setActionTarget(null); renderAction(); }
  study = s; overview = false; browsing = false;
  sysOnly.clear();
  const shown = new Set([...Object.keys(s.layers), ...Object.keys(s.only ?? {})]);
  for (const n of Object.keys(manifest.systems)) { sysVisible.set(n, shown.has(n)); sysOpacity.set(n, s.layers[n] ?? 1); }
  for (const [sys, refs] of Object.entries(s.only ?? {})) sysOnly.set(sys, new Set(refs.flatMap(entries).map((o) => o.id)));
  peel = 0; peelInput.value = '0'; $('peel-label').textContent = '';
  applyVisibility(); renderSelection(); setSheet('peek'); setHash(s.key);
  // the subject first, the see-through skeleton after it
  const order = [...shown].sort((a, b) => (s.layers[b] ?? 1) - (s.layers[a] ?? 1));
  for (const n of order) { try { await ensureLoaded(n); } catch { /* said in the status line */ } if (study !== s) return; if ((s.layers[n] ?? 1) >= 0.5) frameAll(FRONT, ms); }
  frameAll(FRONT, ms);
}
function studyFromHash() { const key = decodeURIComponent(location.hash.slice(1)).toLowerCase().replace(/[^a-z]/g, ''); return STUDY.find((s) => s.key === key) ?? null; }
addEventListener('hashchange', () => { const s = studyFromHash(); if (s && s !== study) applyStudy(s); });

// ---------------------------------------------------------------- search
interface Found { label: string; sub: string; key: string; go: () => void; rank: number }
const searchIndex: Found[] = [];
function buildSearch() {
  for (const s of STUDY) searchIndex.push({ label: s.label, sub: 'MCAT system', key: s.label.toLowerCase(), rank: 0, go: () => applyStudy(s) });
  for (const o of ORGANS) searchIndex.push({ label: o.label, sub: 'organ', key: o.label.toLowerCase(), rank: 0, go: () => (o.sex && o.sex !== sex ? setSex(o.sex).then(() => openGroup(o.label, o.refs, o.view)) : openGroup(o.label, o.refs, o.view)) });
  for (const [alias, names] of Object.entries(ALIASES)) searchIndex.push({ label: alias, sub: names.length === 1 ? names[0] : `${names.length} structures`, key: alias.toLowerCase(), rank: 1, go: () => goTo(names) });
  for (const s of MICRO) {
    searchIndex.push({ label: s.title, sub: 'under the microscope', key: s.title.toLowerCase(), rank: 0, go: () => openMicro(s.key) });
    for (const name of s.names) searchIndex.push({ label: name, sub: `${s.title.toLowerCase()} · under the microscope`, key: name.toLowerCase(), rank: 2, go: () => openMicro(s.key, name) });
  }
  for (const [name, list] of byName) if (list[0].system !== 'micro') searchIndex.push({ label: name, sub: layerLabel(list[0].system), key: name.toLowerCase(), rank: 2, go: () => goTo([name]) });
  for (const [parent, list] of byParent) {
    if (!parent.endsWith('.g') || list.length < 2 || list[0].system === 'micro') continue;
    const label = parent.replace(/\.g$/, '');
    searchIndex.push({ label, sub: `group · ${new Set(list.map((o) => o.name)).size} parts`, key: label.toLowerCase(), rank: 3, go: () => openGroup(label, [parent]) });
  }
  $<HTMLInputElement>('search').placeholder = `Search ${byName.size.toLocaleString()} structures`;
}
const searchInput = $<HTMLInputElement>('search'), results = $('results'), searchClear = $('search-clear');
let found: Found[] = [];
function closeResults() { results.hidden = true; }
function runSearch() {
  const q = searchInput.value.trim().toLowerCase();
  searchClear.hidden = !searchInput.value;
  if (q.length < 2) { closeResults(); return; }
  const words = q.split(/\s+/);
  const scored: [number, Found][] = [];
  for (const f of searchIndex) {
    if (!words.every((w) => f.key.includes(w))) continue;
    const at = f.key.indexOf(words[0]);
    const place = f.key === q ? 0 : at === 0 ? 1 : /[\s(-]/.test(f.key[at - 1] ?? ' ') ? 2 : 3;
    scored.push([place * 10 + f.rank + f.key.length / 1000, f]);
  }
  scored.sort((a, b) => a[0] - b[0]);
  found = scored.slice(0, 40).map((s) => s[1]);
  results.innerHTML = found.length ? found.map((f, i) => `<button data-i="${i}">${esc(f.label)}<small>${esc(f.sub)}</small></button>`).join('') : '<div class="none">Nothing by that name. Try another spelling or a shorter word.</div>';
  results.hidden = false; results.scrollTop = 0;
  for (const b of results.querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => pick(found[+b.dataset.i!]);
}
function pick(f: Found | undefined) { if (!f) return; closeSearch(); searchInput.value = f.label; searchClear.hidden = false; f.go(); }
searchInput.addEventListener('input', runSearch);
searchInput.addEventListener('focus', runSearch);
searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(found[0]); if (e.key === 'Escape') closeSearch(); });
searchClear.onclick = () => { searchInput.value = ''; searchClear.hidden = true; closeResults(); searchInput.focus(); };

// ---------------------------------------------------------------- UI: movement
function poseChanged() {
  if (!rig) return;
  rig.apply(allMeshes());
  body.position.copy(rig.rootOffset);
  labelsDirty = true;
  // creased skin can fold over itself: while posed it is drawn from both sides
  const posed = rig.posed;
  poseUniforms.uPosed.value = posed ? 1 : 0;
  if (selected) select(selected, calloutAnchor ?? undefined);          // refresh the selected muscle's length
  for (const m of allTissueMaterials()) if (m.userData.tissue === 'skin' || m.userData.tissue === 'skin_in') { const side = posed ? THREE.DoubleSide : THREE.FrontSide; if (m.side !== side) { m.side = side; m.needsUpdate = true; } }
  invalidate(6);
}
function initMovementUi() {
  const r = rig!;
  const jointSel = $<HTMLSelectElement>('joint'), sideSel = $<HTMLSelectElement>('joint-side'), dofs = $('dofs'), note = $('joint-note');
  for (const j of JOINTS) jointSel.add(new Option(j.label, j.key));
  jointSel.value = 'knee';
  const ids = () => { const def = JOINTS.find((j) => j.key === jointSel.value)!; return !def.sided ? [def.key] : sideSel.value === 'both' ? [`${def.key}-r`, `${def.key}-l`] : [`${def.key}-${sideSel.value}`]; };
  function build() {
    const def = JOINTS.find((j) => j.key === jointSel.value)!;
    sideSel.disabled = !def.sided;
    note.textContent = def.note ?? '';
    dofs.innerHTML = '';
    for (const d of def.dofs) {
      const row = document.createElement('div');
      row.className = 'dof';
      row.innerHTML = `<span>${d.label}</span><span class="val"></span><input type="range" min="${d.min}" max="${d.max}" step="1" /><div class="ends"><span>${d.neg} ${Math.abs(d.min)}°</span><span>${d.pos} ${Math.abs(d.max)}°</span></div>`;
      const input = row.querySelector('input')!, val = row.querySelector('.val')!;
      const show = (v: number) => { val.textContent = `${Math.abs(Math.round(v))}° ${Math.round(v) === 0 ? '' : v < 0 ? d.neg : d.pos}`; };
      input.value = String(r.get(ids()[0], d.key)); show(+input.value);
      input.oninput = () => {
        let v = +input.value, why = '';
        for (const id of ids()) { v = r.set(id, d.key, +input.value); if (r.lastLimit) why = r.lastLimit; }
        show(v);
        if (why) { input.value = String(v); val.textContent += ` · held by the ${why}`; }
        heel.value = '0'; heelShow(null); dragPose?.hide(); poseChanged();
      };
      dofs.appendChild(row);
    }
  }
  jointSel.onchange = build; sideSel.onchange = build;
  const heel = $<HTMLInputElement>('heel'), heelLabel = $('heel-label'), readout = $('heel-readout');
  const heelShow = (h: ReturnType<Rig['setHeelRaise']> | null) => {
    if (!h || h.angle < 0.05) { readout.hidden = true; heelLabel.textContent = ''; return; }
    heelLabel.textContent = `${h.angle.toFixed(0)}°`;
    readout.hidden = false;
    const calf = ['Soleus muscle', 'Medial head of gastrocnemius'].map((name) => { const l = r.muscleLength({ name, side: 'r' }); return l ? `<tr><td>${name.replace(' muscle', '').toLowerCase()}, origin to insertion</td><td>${(l.rest * 1000).toFixed(0)} → ${(l.now * 1000).toFixed(0)} mm</td></tr>` : ''; }).join('');
    const mm = (x: number) => `${(x * 1000).toFixed(0)} mm`, bw = (f: number) => `${f.toFixed(0)} N · ${(f / (2 * h.weightPerLeg)).toFixed(2)} × body weight`;
    readout.innerHTML = `<table>
      <tr><td>ankle plantarflexion, toe extension</td><td><b>${h.angle.toFixed(0)}°</b></td></tr>
      <tr><td>heel rises / body rises</td><td>${mm(h.heelRise)} / ${mm(h.bodyRise)}</td></tr>
      <tr><td>ground force on the ball of each foot</td><td>${h.weightPerLeg.toFixed(0)} N</td></tr>
      <tr><td>its lever arm about the ankle</td><td>${mm(h.loadArm)}</td></tr>
      <tr><td>calcaneal tendon's lever arm</td><td>${mm(h.tendonArm)}</td></tr>
      <tr><td>tension in each calcaneal tendon</td><td><b>${bw(h.tendonForce)}</b></td></tr>
      <tr><td>compression at each ankle</td><td>${bw(h.jointForce)}</td></tr>${calf}
    </table><span class="muted">70 kg standing on both feet, held still. The tendon must balance the ground force about the ankle: tension = ground force × its arm ÷ the tendon's arm.</span>`;
  };
  heel.oninput = () => { heelShow(r.setHeelRaise(+heel.value)); build(); dragPose?.hide(); poseChanged(); };
  $('pose-reset').onclick = () => { r.reset(); heel.value = '0'; heelShow(null); build(); dragPose?.hide(); poseChanged(); };
  build();
  initDragPose(() => { heel.value = '0'; heelShow(null); build(); });
}
/** Pose by dragging: the switch on the Move page, the chip while it is on, the readout. */
function initDragPose(refresh: () => void) {
  const chk = $<HTMLInputElement>('pose-drag'), chip = $('posechip'), chipMode = $('posechip-mode');
  const showMode = () => {
    for (const b of document.querySelectorAll<HTMLButtonElement>('#pose-mode button')) { const on = b.dataset.mode === dp.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    chipMode.textContent = dp.mode === 'limb' ? 'whole limb' : 'one joint';
  };
  const dp = dragPose = new DragPose({
    canvas, camera, controls, body,
    rig: () => rig,
    // (everything of the body that is drawn, the see-through skin included: in the opening view the limbs are glass)
    pickable: () => { const out: OrganMesh[] = []; for (const [name, sys] of systems) if (name !== 'micro' && sys.group.visible) for (const m of sys.meshes) if (m.visible && (!focus || focus.meshes.has(m))) out.push(m); return out; },
    changed: () => poseChanged(),
    blocked: () => (!rig || sex !== 'm' ? 'the movement rig is on the male body only' : focus?.quiz || tab === 'quiz' ? 'a quiz is on' : microNow() ? 'a microscope scene is open' : null),
    onMode: (on) => {
      chk.checked = on; chip.hidden = !on;
      syncMotion();                                       // (a motion of the body is let go while posing, taken up again after)
      if (on) { closeFloats(); if (phone.matches) setSheet('shut'); tell('Drag a hand, foot, limb, finger or the head'); }
      invalidate();
    },
    onEnd: () => { refresh(); invalidate(); },
  });
  chk.onchange = () => dp.setOn(chk.checked);
  for (const b of document.querySelectorAll<HTMLButtonElement>('#pose-mode button')) b.onclick = () => { dp.mode = b.dataset.mode as 'limb' | 'joint'; showMode(); };
  chipMode.onclick = () => { dp.mode = dp.mode === 'limb' ? 'joint' : 'limb'; showMode(); tell(dp.mode === 'limb' ? 'A hand or foot moves the whole limb' : 'Only the joint above the part you hold'); };
  $('posechip-reset').onclick = () => dp.reset();
  $('posechip-done').onclick = () => dp.setOn(false);
  $('posechip-label').onclick = () => setTab('move', 'open');
  showMode();
}

// ---------------------------------------------------------------- boot
async function boot() {
  manifest = await loadManifest(ASSETS);
  indexManifest();
  try { rig = new Rig(manifest); initMovementUi(); } catch (e) { console.warn(e); document.querySelector<HTMLElement>('#tabs [data-tab=move]')!.hidden = true; }
  const names = Object.keys(manifest.systems).sort((a, b) => manifest.systems[a].order - manifest.systems[b].order);
  for (const n of names) { sysVisible.set(n, false); sysOpacity.set(n, 1); }
  buildLayers(names);
  buildSearch();
  $('study').innerHTML = STUDY.map((s) => `<button data-key="${s.key}">${esc(s.label)}<small>MCAT ${s.aamc}</small></button>`).join('');
  for (const b of $('study').querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => applyStudy(STUDY.find((s) => s.key === b.dataset.key)!);
  buildSystems();
  renderOrgans();
  $('micro').innerHTML = MICRO.map((m) => `<button data-key="${m.key}">${esc(m.title)}<small>${esc(STUDY.find((st) => st.key === m.study?.[0])?.label.replace(/ system$/, '').toLowerCase() ?? 'every cell')}</small></button>`).join('');
  for (const b of $('micro').querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => openMicro(b.dataset.key!);
  $('about').innerHTML = `Models: ${manifest.attribution.map((a) => a.replace(/ - /g, ' · ')).join('<br>')}${manifest.inhouse ? '<br>Inner ear · adapted from Wimmer et al. 2019, Human Bony Labyrinth (Zenodo, doi:10.5281/zenodo.3355272) · CC-BY 4.0<br>White matter · in-house model' : ''}${manifest.female?.parts ? '<br>Female pelvis, pelvic organs and breast · Visible Human Female, HuBMAP Human Reference Atlas 3D Reference Object Library · CC-BY 4.0 · fitted to this body<br>Skin · MakeHuman · CC0' : ''}${manifest.files?.some((f) => f.startsWith('heart')) ? '<br>Heart (chambers, septum, valves, papillary muscles) · Visible Human Male, HuBMAP Human Reference Atlas 3D Reference Object Library · CC-BY 4.0 · fitted to this body. Its chordae tendineae and conducting system are modelled on it to published sizes' : ''}${manifest.files?.some((f) => f.startsWith('kidney')) ? '<br>Kidneys (capsule, cortex, columns, pyramids, papillae, calyces, renal pelvis) · Visible Human Male, HuBMAP Human Reference Atlas 3D Reference Object Library · CC-BY 4.0 · placed in this body at nine tenths of their scanned size' : ''}${manifest.files?.some((f) => f.startsWith('eye')) ? '<br>Eyes (sclera, cornea, choroid, retina, macula, fovea, optic disc, lens, iris, ciliary body, muscle and processes, zonular fibres, aqueous and vitreous) · Visible Human Male, HuBMAP Human Reference Atlas 3D Reference Object Library · CC-BY 4.0 · the left eye, mirrored for the right, placed in this body at its scanned size' : ''}<br>Under the microscope · most scenes are in-house models built to published sizes, not taken from a scan (every size and its status in MEASUREMENTS.md). Those on real data say so in their notes:${Object.keys(manifest.scans ?? {}).length ? '<br>Molecules, filaments and pathway scenes · Protein Data Bank and its Chemical Component Dictionary (wwPDB) · CC0<br>A real cell · OpenOrganelle jrc_hela-2, HHMI Janelia COSEM/CellMap (Xu et al. 2021; Heinrich et al. 2021) · CC-BY 4.0 · surfaces made from its label volumes, thinned<br>Cerebral cortex · H01 human cortex data set, Shapson-Coe et al. 2024, Science (Lichtman lab, Harvard; Connectomics at Google) · CC-BY 4.0 · meshes derived and thinned, neurons drawn thicker<br>Placental villi · BioImage Archive S-BIAD4303 (Darrow, Kersley, Pennington and Adebo, Rosalind Franklin Institute) · CC0<br>Fetus, trunk organs, brain and head · KCL normal fetal development models for low field MRI (Uus et al., ISMRM 2024) and KCL craniofacial fetal MRI atlas (Matthew et al. 2024, BMC Med Imaging 24:52), gin.g-node.org/kcl_cdb · CC0 · surfaces made from the atlases, trunk outline ours<br>Fetal heart · KCL fetal heart MRI atlas (Uus et al. 2022; gin.g-node.org/kcl_cdb/fetal_heart_mri_atlases) · CC0<br>Lung block · Human Organ Atlas, Tafforeau et al. 2021, doi:10.15151/ESRF-DC-572194514 (ESRF; Walsh et al. 2021, Nature Methods) · CC-BY 4.0 · surfaces made from the scan, thinned<br>Osteocyte network · Kollmannsberger et al. 2017, New J Phys, data doi:10.5281/zenodo.291852 · CC-BY 4.0 · meshes made from one confocal stack (sheep)<br>Spleen vessels · Steiniger, Pfeffer, Gaffling and Lobachev 2022, Sci Rep 12:16487 (data doi:10.5281/zenodo.6599487) and Steiniger, Pfeffer, Guthe and Lobachev 2021, Histochem Cell Biol 155:341 (data doi:10.5281/zenodo.4059595) · CC-BY 4.0 · split by colour, cropped, cut and thinned<br>A real cell dividing · Walther et al. 2018, J Cell Biol 217:2309 (Image Data Resource idr0052, doi:10.17867/10000123) · CC-BY 4.0 · surfaces made from the study\'s masks of one cell, smoothed, cut open, thinned<br>Touch receptors · Handler et al. 2023, Neuron 111:3211 (OpenOrganelle jrc_mus-meissner-corpuscle-2, jrc_mus-guard-hair-follicle, jrc_mus-pacinian-corpuscle; HHMI Janelia and Harvard) · CC-BY 4.0 · the authors\' meshes of mouse nerve endings, thinned, one cut open<br>Whole cochlea · CochleaNet, Roos et al. 2025 (BioImage Archive S-BIAD4285, doi:10.6019/S-BIAD4285; Pape and Moser labs, Göttingen) · CC-BY 4.0 · surfaces and markers made from its automatic labels of one mouse cochlea<br>Liver cells · OpenOrganelle jrc_mus-liver, HHMI Janelia FIB-SEM Technology and CellMap (Bennett, Li, Pang and Xu 2021, doi:10.25378/janelia.16913047) · CC-BY 4.0 · surfaces made from its label volumes of mouse liver, cells divided by our own rule, cut open, thinned<br>Glomerulus · OpenOrganelle jrc_mus-kidney-glomerulus-2, HHMI Janelia CellMap (2024, doi:10.25378/janelia.24164004) · CC-BY 4.0 · surfaces made by one threshold of the electron-microscope volume of a mouse glomerulus, cut and thinned<br>White cells · OpenOrganelle jrc_jurkat-1, jrc_macrophage-2 and jrc_ctl-id8-2, HHMI Janelia COSEM/CellMap (Xu et al. 2021; Heinrich et al. 2021; Ritter et al. 2022) · CC-BY 4.0 · surfaces made from the label volumes of three cultured cells, cut open, thinned<br>Bone marrow vessels · Steiniger, Stachniss, Wilhelmi, Seiler, Lampp, Neff, Guthe and Lobachev 2016, PLoS ONE 11:e0168173 (data doi:10.5281/zenodo.129037 and 10.5281/zenodo.128996) · CC-BY 4.0 · the authors\' vessel model cropped, split by width and thinned; fat cells and bone outlined by program from their sections<br>Seminiferous tubules · Human Organ Atlas, testis of donor LADAF-2021-17, doi:10.15151/ESRF-DC-2222688418 (ESRF beamline BM18; Walsh et al. 2021, Nature Methods) · CC-BY 4.0 · surfaces made from the scan by its fine grain, tubules followed by program, thinned<br>Human kinome · PREDICTED structures, not measured: AlphaFold Protein Structure Database, model version 6 (Jumper et al. 2021, Nature 596:583; Bertoni et al. 2025, Nucleic Acids Res 54:D358), kinase list and domains from UniProt (pkinfam) · CC-BY 4.0 · kinase domains cut out, turned to one view, coarse surfaces; measured protein kinase A from PDB 1ATP (CC0)<br>Colon wall · Human Organ Atlas, colon of donor LADAF-2021-17, doi:10.15151/ESRF-DC-2222689464 (ESRF beamline BM05; Walsh et al. 2021, Nature Methods) · CC-BY 4.0 · surfaces made from the scan by grey level and texture, thinned<br>Heart muscle cells · Greiner, Frangiamore, Sonak, Madl, Seidel, Kohl and Rog-Zielinska 2026, J Physiol 604:5561 (data doi:10.5281/zenodo.16362349) · CC-BY-SA 4.0 · surfaces made from the authors\' proofread labels of human ventricular muscle, thinned<br>Pancreas with islets · Hessel et al. 2026, Scientific Data, doi:10.1038/s41597-026-08613-1 (BioImage Archive S-BIAD2917) · CC-BY 4.0 · surfaces made from the scan by our own grey-level rules, checked against the authors\' outlines, thinned<br>Kidney cortex · Human Organ Atlas, left kidney of donor LADAF-2020-27, doi:10.15151/ESRF-DC-572174012 (ESRF beamline BM05; Walsh et al. 2021, Nature Methods) · CC-BY 4.0 · surfaces made from the scan by grey level and shape, thinned<br>Real neurons · NeuroMorpho.Org (RRID:SCR_002145; Tecuatl, Ljungquist and Ascoli 2024), cells of Molnár et al. 2016, Masoli et al. 2024, Rotterman et al. 2014, Kántor et al. 2018, Fukunaga et al. 2012; retinal cells of Patterson et al. 2019, Kántor et al. 2016 and 2018 · CC-BY 4.0 · branches drawn thicker<br>Embryos of weeks 4 to 8 · Carnegie Collection of Embryology, Archives of the Human Developmental Anatomy Center, National Museum of Health and Medicine, Silver Spring, MD; models by K. Browne on NIH 3D (3DPX-016950 to 016955) · CC-BY 4.0 · thinned, set to recorded size<br>Mouse embryos · eMouseAtlas (EMA10, EMA24, EMA27; Graham et al. 2017, University of Edinburgh) · CC-BY 4.0 · surfaces made from its painted volumes<br>Lymph node · HuBMAP Human Reference Atlas 3D Reference Object Library (Yao, Browne and Schlehlein 2024) · CC-BY 4.0 · thinned' : ''}<br>Exercises · muscles' roles, derived levels and the %MVIC it compiles (sources P1–P32) adapted from human-muscle-rig © 2026 Robin Neubauer, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Adapted from BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (https://dbarchive.biosciencedbc.jp/en/bodyparts3d/) · exercise lists on muscle cards: Exercise data by MoveKit, CC BY 4.0 (names, groups and equipment only)<br>Derived assets ${manifest.license}. Code MIT.`;
  renderRemoved(); renderSelection(); layout();
  const s = studyFromHash();
  if (s) await applyStudy(s, 0);
  else wholeBody(0).catch(() => {});                      // the skin first (the quickest to arrive), then what is inside it
  // On a desk, fetch the rest while idle so that a layer appears the moment it is asked for. A phone has neither
  // the memory nor, often, the connection for all of it: there a layer is fetched when it is first shown.
  if (!phone.matches && !matchMedia('(pointer: coarse)').matches) {
    const rest = manifest.peel_order.filter((n) => names.includes(n));
    const next = () => { const n = rest.shift(); if (n) ensureLoaded(n).catch(() => {}).then(() => setTimeout(next, 50)); };
    setTimeout(next, 1500);
  }
}
boot().catch((e) => { console.error(e); say(`error: ${e.message ?? e}`); });

// The key light rides with the viewer (upper left, on the camera's side), so whatever faces the camera,
// including a cut surface, is lit; the shadow falls away from the viewer.
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3();
function placeKeyLight() {
  camera.matrixWorld.extractBasis(_r, _u, _f);                       // right, up, towards the viewer
  const dir = _f.clone().multiplyScalar(0.8).addScaledVector(_r, -0.5).addScaledVector(_u, 0.25).add(new THREE.Vector3(0, 0.55, 0)).normalize();
  key.target.position.copy(controls.target);
  key.position.copy(controls.target).addScaledVector(dir, 3.2);
  capPass.lightDir.copy(dir);
  rim.position.copy(controls.target).addScaledVector(_f, -2.4).addScaledVector(_r, 1.6).add(new THREE.Vector3(0, 1.2, 0));
}

controls.addEventListener('change', () => invalidate());
for (const ev of ['pointerdown', 'pointerup', 'wheel', 'keydown', 'input', 'change', 'click', 'touchstart', 'touchmove', 'touchend'])
  addEventListener(ev, () => invalidate(), { passive: true, capture: true });
addEventListener('pointermove', (e) => { if (e.buttons) invalidate(); }, { passive: true, capture: true });
addEventListener('resize', () => invalidate());
document.addEventListener('visibilitychange', () => invalidate(8));

// Resolution governor for high-density screens (phones, retina laptops): if frames take too long while the view
// is moving, step the pixel ratio down towards 1; step it back up if there is clear headroom.
// While a motion plays, a steady picture matters more than its finish. If frames come slower than about 22 a second,
// the costliest finishing passes are left off one step at a time (ambient occlusion; then anti-aliasing and bloom; then
// the subsurface pass; then the shadows are no longer redrawn; all at once if frames take longer than a ninth of a second), and are all back for the still picture the moment it is paused or left.
const lite = { level: 0, ms: 20, n: 0, last: 0 };
function setLite(level: number) {
  if (level === lite.level) return;
  lite.level = level; lite.n = 0; lite.ms = 20;
  motion.lite = level;                                 // (fewer of the dots of a stream are drawn)
  const on = (id: string) => $<HTMLInputElement>(id).checked;
  gtao.enabled = on('opt-ao') && level < 1;
  smaa.enabled = level < 2; bloom.enabled = on('opt-bloom') && level < 2;
  const sss = on('opt-sss') && level < 3; sssPass.enabledSSS = sss; sssUniforms.uSSS.value = sss ? 1 : 0;
  skinUniforms.uSkinDetail.value = level < 2 ? 1 : 0;   // (the skin's fine relief goes with anti-aliasing and bloom; its soft light stays)
  renderer.shadowMap.autoUpdate = level < 4; if (level < 4) renderer.shadowMap.needsUpdate = true;   // (the last step: shadows stay as they fell)
  invalidate(3);
}
const prMax = renderer.getPixelRatio();
let pr = prMax, frameMs = 25, samples = 0, lastChange = 0, lastFrame = 0, lastBeat = 0, lastActive = false;
function setPixelRatio(next: number, now: number) {
  pr = next; renderer.setPixelRatio(pr); resize();
  frameMs = 25; samples = 0; lastChange = now; invalidate(6);
}
renderer.setAnimationLoop((t: number) => {
  stepFlight(performance.now());
  if (motion.tick(t)) {                                // a motion that is playing asks for the next frame; paused or left, it asks for none
    invalidate(2);
    if (lite.last) { lite.ms += (Math.min(t - lite.last, 500) - lite.ms) * 0.2; if (++lite.n > 4 && lite.ms > 45 && lite.level < 4) setLite(lite.ms > 110 ? 4 : lite.level + 1); }
    lite.last = t;
  } else if (lite.level || lite.last) { lite.last = 0; setLite(0); }
  controls.update();                                   // damping keeps firing 'change' while the camera coasts
  const active = view.always || view.owed > 0;         // drawn because something is changing, not as a heartbeat
  if (!active && t - lastBeat < 500) return;
  if (view.owed > 0) view.owed--;
  lastBeat = t;
  placeKeyLight();
  const skin = systems.get('integumentary');
  capPass.bodyGate = !!skin && skin.group.visible && (sysOpacity.get('integumentary') ?? 1) > 0.5;
  // (further back the higher an arm is raised: the armpit is where the warp is hardest on the skin)
  // At rest too, a little: the skin is a fitted surface, and a tooth or the tip of a cartilage may stand a few millimetres proud of it.
  poseUniforms.uSink.value = !capPass.bodyGate || section.on ? 0 : poseUniforms.uPosed.value > 0.5 ? 0.012 + 0.033 * (rig?.armsRaised ?? 0) : 0.012;
  composer.render(); view.drawn++;
  updateCallout();
  updateLabels();
  updateScale();
  // Two frames in a row drawn for a change give a real frame time, however long it is (a slow device may need
  // a second per frame: that is the case this exists for). A heartbeat frame says nothing about speed.
  if (active && lastActive && prMax > 1) {
    frameMs += (Math.min(t - lastFrame, 1000) - frameMs) * 0.25;
    samples++;
    if (samples >= 5 && t - lastChange > 1200) {
      if (frameMs > 40 && pr > 1) setPixelRatio(Math.max(1, pr - 0.5), t);
      else if (frameMs < 13 && pr < prMax) setPixelRatio(Math.min(prMax, pr + 0.25), t);
    }
  }
  lastActive = active; lastFrame = t;
});

// debugging hooks
(window as any).anatomy = { THREE, scene, camera, controls, renderer, composer, outline, smaa, systems, materials: allTissueMaterials, sssPass, gtao, bloom, capPass, key, floor, frameAll, select, ensureLoaded, applyVisibility, setSection, setSectionMode, view, invalidate, body, get rig() { return rig; }, get dragPose() { return dragPose; }, poseChanged, seamTest: (limit?: number) => (rig && systems.get('integumentary') ? seamTest(rig, systems.get('integumentary')!.meshes, limit) : null),
  // the study tool
  setSex, get sex() { return sex; }, need, goTo, openGroup, applyStudy, wholeBody, setTab, setSheet, toggleLayer, takeAway, putAllBack, quiz, frame, frameMeshes, inset, STUDY, TOPICS, get focus() { return focus; }, get study() { return study; }, get tab() { return tab; }, openMicro, setLabels, get labels() { return labs; }, ui: { openSearch, closeSearch, browse, closeCard, toggleFloat, closeFloats, zoomBy, resetView, get card() { return sheetState; } }, get idle() { return !loading.size && !flight; },
  // motion: drive the player from a test or the console
  // the zoom ladder
  zoom: { into: (m: OrganMesh | null) => zoomInto(m), deeper: (i = 0) => { const st = deeperSteps(); const step = st.to[i] ?? st.beside[i - st.to.length]; return step ? goDeeper(step) : Promise.resolve(); }, steps: () => deeperSteps(), rung: (i: number) => goRung(i), open: openDeeper, get ladder() { return ladder.map((r) => ({ kind: r.kind, title: r.title, scene: r.scene })); }, byName: (n: string) => meshesOf(byName.get(n) ?? []) },
  motion: { set: (t: number) => motion.set(t), play: () => motion.play(), pause: () => motion.pause(), step: (i: number) => motion.step(i), state: () => motion.state(), engine: motion,
    // a motion of the body: its states by name, and choosing one
    states: () => (bodyNow ? bodyNow.states.filter((x) => !x.hidden).map((x) => x.name) : []), setState: (i: number) => setBodyState(i), body: () => bodyNow,
    // a muscle's action or a joint's range of motion: anatomy.motion.action({ muscle: 'biceps', side: 'r' }), ({ joint: 'hip', side: 'r' }), or null to stop
    action: (t: ActionTarget | null) => startAction(t) } };
