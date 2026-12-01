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
import { loadManifest, loadSystem, type LoadedSystem, type OrganMesh } from './loader';
import { allTissueMaterials, poseUniforms, setClipPlane, setWholeClasses, sectionRemoves, patchSectionClip, sssUniforms, section } from './materials';
import { SectionCapPass } from './section';
import type { Manifest } from './types';
import { Rig, JOINTS } from './motion';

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
const BG = new THREE.Color(0x050506);                 // dark studio
scene.background = BG;
renderer.localClippingEnabled = true;
const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 20);
camera.position.set(0.0, 1.05, 2.6);
// Render on demand. The picture only changes when the camera moves, a control is used or something finishes
// loading, so frames are drawn while such a change is in flight (plus a slow heartbeat as a safety net) instead
// of sixty times a second for a still image. `view.always` restores continuous rendering (tests, debugging).
const view = { always: false, owed: 12 };
function invalidate(frames = 4) { view.owed = Math.max(view.owed, frames); }
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.95, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.08;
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
const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 64), new THREE.MeshLambertMaterial({ color: 0x30323a })   /* matte: a glossy floor glares at grazing angles */);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.003;
floor.receiveShadow = true;
(floor.material as THREE.MeshLambertMaterial).onBeforeCompile = (shader) => {
  shader.uniforms.uBg = { value: BG };
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFloorPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloorPos = (modelMatrix * vec4(position, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFloorPos; uniform vec3 uBg;')
    .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, smoothstep(0.5, 2.6, length(vFloorPos.xz)));');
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
const bloom = new UnrealBloomPass(size, 0.07, 0.4, 1.3);   // only true highlights bloom: threshold above white
const output = new OutputPass();
renderer.toneMapping = THREE.ACESFilmicToneMapping;   // OutputPass reads the renderer's tone mapping
renderer.toneMappingExposure = 0.72;
const smaa = new SMAAPass();
composer.addPass(sssPass);
composer.addPass(gtao);
composer.addPass(capPass);
composer.addPass(outline);
composer.addPass(bloom);
composer.addPass(output);
composer.addPass(smaa);

function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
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
let rig: Rig | null = null;
const allMeshes = () => { const out: OrganMesh[] = []; for (const s of systems.values()) out.push(...s.meshes); return out; };
const sysOpacity = new Map<string, number>();
const sysVisible = new Map<string, boolean>();
let peel = 0;
let showAttachments = false;   // muscle origin/insertion footprints (Z-Anatomy .ol/.or/.el/.er) are hidden until asked for
let selected: OrganMesh | null = null;
const status = $('status');

function applyVisibility() {
  invalidate();
  const order = manifest.peel_order;
  for (const [name, sys] of systems) {
    const i = order.indexOf(name);
    const peelFade = i < 0 ? 1 : THREE.MathUtils.clamp(1 - (peel * order.length - i), 0, 1);
    const op = (sysOpacity.get(name) ?? 1) * peelFade;
    const vis = (sysVisible.get(name) ?? true) && op > 0.002;
    sys.group.visible = vis;
    for (const m of sys.meshes) {
      m.visible = vis && !m.userData.hidden && (showAttachments || (m.userData.organ.role ?? 'organ') === 'organ');
      const mat = m.material;
      const clear = mat.userData.clear ?? 1;                   // the cornea and lens stay see-through
      mat.transparent = op * clear < 0.999;
      mat.opacity = op * clear;
      mat.depthWrite = op * clear > 0.5;
    }
  }
}

// ---------------------------------------------------------------- UI: systems
function systemRow(name: string) {
  const sys = manifest.systems[name];
  const row = document.createElement('div');
  row.className = 'sys loading';
  row.dataset.name = name;
  row.innerHTML = `<input type="checkbox" checked title="visible" /><div class="name">${name}<small>${sys.meshes} parts · ${(sys.tris / 1000).toFixed(0)}k tris</small></div><input type="range" min="0" max="1" step="0.01" value="1" title="opacity" /><button class="solo" title="show only this system">solo</button>`;
  const [chk, rng] = [...row.querySelectorAll('input')] as HTMLInputElement[];
  chk.onchange = () => { sysVisible.set(name, chk.checked); ensureLoaded(name); applyVisibility(); };
  rng.oninput = () => { sysOpacity.set(name, +rng.value); ensureLoaded(name); applyVisibility(); };
  (row.querySelector('.solo') as HTMLButtonElement).onclick = () => {
    for (const r of document.querySelectorAll<HTMLDivElement>('.sys')) {
      const on = r.dataset.name === name;
      (r.querySelector('input[type=checkbox]') as HTMLInputElement).checked = on;
      sysVisible.set(r.dataset.name!, on);
    }
    ensureLoaded(name); applyVisibility();
  };
  return row;
}

const loading = new Map<string, Promise<void>>();
function ensureLoaded(name: string) {
  if (systems.has(name) || loading.has(name)) return loading.get(name) ?? Promise.resolve();
  const row = document.querySelector<HTMLDivElement>(`.sys[data-name="${name}"]`);
  const p = loadSystem(ASSETS, manifest, name, (f) => { status.textContent = `loading ${name} ${(f * 100).toFixed(0)}%`; })
    .then((sys) => {
      systems.set(name, sys);
      body.add(sys.group);
      rig?.apply(allMeshes());                           // a system that arrives later joins the current pose (the rig looks at all of them together)
      row?.classList.remove('loading');
      applyVisibility();
      invalidate(30);                                    // new geometry, new shaders: give them a few frames
      status.textContent = `${[...systems.values()].reduce((a, s) => a + s.tris, 0).toLocaleString()} triangles in ${systems.size} systems`;
    })
    .catch((e) => { console.error(e); status.textContent = `failed to load ${name}: ${e.message ?? e}`; row?.classList.add('failed'); })
    .finally(() => loading.delete(name));
  loading.set(name, p);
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
$<HTMLInputElement>('opt-sss').onchange = (e) => { const on = (e.target as HTMLInputElement).checked; sssPass.enabledSSS = on; sssUniforms.uSSS.value = on ? 1 : 0; };
$<HTMLInputElement>('opt-ao').onchange = (e) => { gtao.enabled = (e.target as HTMLInputElement).checked; };
$<HTMLInputElement>('opt-bloom').onchange = (e) => { bloom.enabled = (e.target as HTMLInputElement).checked; };
$<HTMLInputElement>('opt-attach').onchange = (e) => { showAttachments = (e.target as HTMLInputElement).checked; applyVisibility(); };

function sceneBounds() {
  const box = new THREE.Box3();
  for (const sys of systems.values()) if (sys.group.visible) box.expandByObject(sys.group);
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.8, 0.5));
  return box;
}

// ---------------------------------------------------------------- selection
const raycaster = new THREE.Raycaster();
(raycaster as any).firstHitOnly = true;
const pointer = new THREE.Vector2();
let downAt = 0, downPos = [0, 0];
canvas.addEventListener('pointerdown', (e) => { downAt = performance.now(); downPos = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (performance.now() - downAt > 350 || Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) > 6) return;
  pointer.set((e.clientX / canvas.clientWidth) * 2 - 1, -(e.clientY / canvas.clientHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const meshes: OrganMesh[] = [];
  for (const s of systems.values()) if (s.group.visible) for (const m of s.meshes) if (m.visible) meshes.push(m);
  Rig.refit(meshes);                                     // moved meshes: bring their picking structure up to date
  (raycaster as any).firstHitOnly = !section.on;           // with a section, the first hit may be in the removed half
  const all = raycaster.intersectObjects(meshes, false);
  const hits = section.on ? all.filter((h) => !sectionRemoves((h.object as OrganMesh).material.userData.tissue, h.point, (h.object as OrganMesh).userData.centre, (h.object as OrganMesh).userData.half)) : all;
  const hit = hits[0]?.object as OrganMesh | undefined;
  if (hit && e.shiftKey) { for (const x of systems.get(hit.userData.system)!.meshes) if (x.userData.zid === hit.userData.zid) { x.userData.hidden = true; x.visible = false; } if (selected === hit) select(null); return; }
  select(hit ?? null, hits[0]?.point);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') select(null); if (e.key === 'u') { for (const s of systems.values()) for (const m of s.meshes) m.userData.hidden = false; applyVisibility(); } });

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
function select(m: OrganMesh | null, point?: THREE.Vector3) {
  invalidate();
  selected = m;
  outline.selectedObjects = m ? (systems.get(m.userData.system)?.meshes.filter((x) => x.userData.zid === m.userData.zid) ?? [m]) : [];   // every part of the organ
  const sel = $('selection');
  if (!m) { sel.innerHTML = '<p class="muted">Click an organ to identify it. Shift-click hides it, U unhides all.</p>'; callout.hidden = true; calloutAnchor = null; return; }
  const o = m.userData.organ;
  const side = o.side === 'l' ? 'left' : o.side === 'r' ? 'right' : '';
  sel.innerHTML = `<h2>${o.name}${side ? ` <small class="muted">(${side})</small>` : ''}</h2>
    <div class="meta">${o.system} · ${o.tissue}${o.role !== 'organ' ? ` · muscle ${o.role}` : ''}${o.optional ? ' · variant structure' : ''} · ${o.tris.toLocaleString()} tris</div>
    <div class="path">${[...o.parents].reverse().join(' › ')}</div>
    ${muscleLine(o)}${o.description ? `<div class="desc">${o.description}</div>` : ''}`;
  $('callout-name').textContent = o.name + (side ? ` (${side})` : '');
  $('callout-meta').textContent = `${o.system} · ${o.tissue}`;
  calloutAnchor = point ? point.clone() : new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
  callout.hidden = false;
}
function updateCallout() {
  if (!calloutAnchor || callout.hidden) return;
  const p = calloutAnchor.clone().project(camera);
  const x = (p.x + 1) / 2 * canvas.clientWidth, y = (1 - p.y) / 2 * canvas.clientHeight;
  callout.style.left = `${x}px`; callout.style.top = `${y}px`;
  callout.style.opacity = p.z < 1 ? '1' : '0';
}

// ---------------------------------------------------------------- UI: movement
function poseChanged() {
  if (!rig) return;
  rig.apply(allMeshes());
  body.position.copy(rig.rootOffset);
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
        heel.value = '0'; heelShow(null); poseChanged();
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
  heel.oninput = () => { heelShow(r.setHeelRaise(+heel.value)); build(); poseChanged(); };
  $('pose-reset').onclick = () => { r.reset(); heel.value = '0'; heelShow(null); build(); poseChanged(); };
  build();
}

// ---------------------------------------------------------------- boot
async function boot() {
  manifest = await loadManifest(ASSETS);
  try { rig = new Rig(manifest); initMovementUi(); } catch (e) { console.warn(e); $('move-section').hidden = true; }
  const names = Object.keys(manifest.systems).sort((a, b) => manifest.systems[a].order - manifest.systems[b].order);
  const list = $('systems');
  for (const n of names) list.appendChild(systemRow(n));
  $('about').innerHTML = `Models: ${manifest.attribution.map((a) => a.replace(/ - /g, ' · ')).join('<br>')}${manifest.inhouse ? '<br>Inner ear · adapted from Wimmer et al. 2019, Human Bony Labyrinth (Zenodo, doi:10.5281/zenodo.3355272) · CC-BY 4.0<br>Kidneys and white matter · in-house models' : ''}<br>Derived assets ${manifest.license}. Code MIT.`;
  // skeleton first, the others on demand or when the peel/visibility asks for them
  const first = names.includes('skeletal') ? 'skeletal' : names[0];
  for (const n of names) if (n !== first) sysVisible.set(n, false);
  for (const r of document.querySelectorAll<HTMLDivElement>('.sys')) (r.querySelector('input[type=checkbox]') as HTMLInputElement).checked = r.dataset.name === first;
  await ensureLoaded(first);
  frameAll();
  // prefetch the rest in anatomical order, idle
  const rest = manifest.peel_order.filter((n) => n !== first && names.includes(n));
  const next = () => { const n = rest.shift(); if (n) ensureLoaded(n).then(() => setTimeout(next, 50)); };
  setTimeout(next, 800);
}
function frameAll() {
  const box = sceneBounds();
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  controls.target.copy(c);
  const dist = Math.max(s.y, s.x) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * 1.15;
  camera.position.set(c.x, c.y, c.z + dist);
  controls.update();
}
boot().catch((e) => { console.error(e); status.textContent = `error: ${e.message ?? e}`; });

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
const prMax = renderer.getPixelRatio();
let pr = prMax, frameMs = 25, samples = 0, lastChange = 0, lastFrame = 0, lastBeat = 0, lastActive = false;
function setPixelRatio(next: number, now: number) {
  pr = next; renderer.setPixelRatio(pr); resize();
  frameMs = 25; samples = 0; lastChange = now; invalidate(6);
}
renderer.setAnimationLoop((t: number) => {
  controls.update();                                   // damping keeps firing 'change' while the camera coasts
  const active = view.always || view.owed > 0;         // drawn because something is changing, not as a heartbeat
  if (!active && t - lastBeat < 500) return;
  if (view.owed > 0) view.owed--;
  lastBeat = t;
  placeKeyLight();
  const skin = systems.get('integumentary');
  capPass.bodyGate = !!skin && skin.group.visible && (sysOpacity.get('integumentary') ?? 1) > 0.5;
  // (further back the higher an arm is raised: the armpit is where the warp is hardest on the skin)
  poseUniforms.uSink.value = poseUniforms.uPosed.value > 0.5 && capPass.bodyGate && !section.on ? 0.012 + 0.033 * (rig?.armsRaised ?? 0) : 0;
  composer.render();
  updateCallout();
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
(window as any).anatomy = { THREE, scene, camera, controls, renderer, systems, materials: allTissueMaterials, sssPass, gtao, bloom, capPass, key, floor, frameAll, select, ensureLoaded, applyVisibility, setSection, setSectionMode, view, invalidate, body, get rig() { return rig; }, poseChanged, seamTest: (limit?: number) => (rig && systems.get('integumentary') ? seamTest(rig, systems.get('integumentary')!.meshes, limit) : null) };
