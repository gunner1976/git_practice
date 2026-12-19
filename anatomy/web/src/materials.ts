import * as THREE from 'three';
import type { TissueParams } from './types';

/**
 * Tissue materials.
 *
 * Per-vertex data written by the loader (constant per organ part, so it survives shared and override materials):
 *   color (vec4, u8 norm):  rgb = fibre direction * 0.5 + 0.5 (world space), a = baked ambient occlusion
 *   organ (vec2, u8 norm):  x = tissue class id / 255, y = per-organ hash (never 0)
 *
 * One MeshPhysicalMaterial per (system, tissue class). Fibrous tissue (muscle, tendon, ligament, ...) is
 * shaded procedurally along the organ's fibre field instead of with a tiled texture, so striations run
 * from origin to insertion. Other tissue keeps the baked albedo / roughness / normal tiles.
 */

/** Tissue class ids, shared by every shader. id = index + 1; 0 = no tissue. */
export const TISSUE_CLASSES = ['bone', 'cartilage', 'tooth', 'ligament', 'tendon', 'fascia', 'muscle', 'artery', 'vein', 'heart', 'nerve', 'brain', 'eye', 'lung', 'mucosa', 'liver', 'gland', 'organ', 'skin', 'skin_in', 'hair', 'kidney', 'white_matter', 'iris', 'cornea', 'retina', 'medulla'] as const;   // skin_in: the inner wall of the skin shell (see loader); hair: clipped but never capped
export const N_CLASS = TISSUE_CLASSES.length + 1;
export function classId(cls: string): number {
  const i = (TISSUE_CLASSES as readonly string[]).indexOf(cls);
  return i < 0 ? classId('organ') : i + 1;
}
/** How strongly a class shows fibre structure on its surface (0 = none). */
export const FIBROUS: Record<string, number> = { muscle: 1.0, tendon: 0.7, ligament: 0.65, heart: 0.6, nerve: 0.5, fascia: 0.4, medulla: 0.55 };   // (medulla: the pyramids of the kidney, striped by their straight tubules)

export interface TissueMaterial extends THREE.MeshPhysicalMaterial {
  userData: { tissue: string; sss: number; sssColor: THREE.Color; /** opacity of a clear medium (1: opaque tissue) */ clear: number; /** blended at its texture's soft edges */ soft?: boolean; uniforms?: Record<string, THREE.IUniform> };
}

const cache = new Map<string, TissueMaterial>();

/** 1 while the body is in a pose other than the rest pose (see motion.ts). */
export const poseUniforms = {
  uPosed: { value: 0 },
  /** metres by which tissue under the skin is drawn farther from the viewer while posed with the skin shown (see tissueMaterial) */
  uSink: { value: 0 },
};
const noSink = { value: 0 };

export const sssUniforms = {
  uSSS: { value: 1.0 },                 // global subsurface strength (0 disables the wrap term)
};

/**
 * The outer skin (see README, "Skin, and male or female": what is photographed, what is drawn).
 * - Fine relief: one tileable map drawn by pipeline/skin/detail_map.py (furrows and pores), laid on the body at its
 *   real size by projecting it along the three axes of the body's rest frame (so it does not slide over the skin when
 *   a motion moves it), faded out where a pixel covers more than the relief can show.
 * - Soft light: light that enters skin leaves it again a few millimetres away, red farther than blue. Per pixel this
 *   is drawn as a lit side that wraps past the terminator (red the most), lit with the normal before the fine relief
 *   (red) or with it (blue), and a shadow edge that is warmer and softer than a grey one. Thin parts (the ears, the
 *   fingers, the wings of the nose) let some light through from behind.
 * - Per region (loader.ts, SKIN_TRAITS): oilier on the forehead, nose and chin, drier on the limbs, deeper creases on
 *   the backs of the hands, the knees and the elbows.
 */
export const skinUniforms = {
  /** 1: draw the fine relief (the `lite` governor leaves it off while a motion plays slowly) */
  uSkinDetail: { value: 1 },
  /** 1: the soft light of skin (follows the subsurface option, not the governor: it costs a few instructions) */
  uSkinSoft: { value: 1 },
  /** the body's own position in the world (main.ts points this at the body group's position): the relief is laid in the body's frame */
  uRestOrigin: { value: new THREE.Vector3() },
  /** and its turn (main.ts points this at the body group's quaternion: walking turns the whole body with the pelvis) */
  uRestQ: { value: new THREE.Quaternion() as unknown as THREE.Vector4 },
  tSkinDetail: { value: flatDetail() as THREE.Texture },
};
/** The skin of the external genitalia (loader.ts, skinPigment). All drawn, to what is described (Gray's; Moore): scrotal skin
 *  thin, darker and redder-brown than the thigh, rugose from the dartos under it, with a median raphe. `tint` multiplies the
 *  photograph's tone where the pigment is full; rugae of the order of `1000/rugaePerM` mm apart, running across the body, `rugaeDepthM`
 *  deep; the raphe a groove `rapheHalfM` wide either side of the midline and `rapheDepthM` deep; rougher by `matte` and with
 *  `sheenCut` less of the skin's sheen (its bright rim at grazing angles, which on this coarse, strongly curved surface read as a white edge),
 *  and `coatCut` less of its thin oily coat (the clearcoat's reflection at grazing angles gave the pale rim along the lower edge of the
 *  scrotum: matt skin, as `matte` already makes it, has no film to reflect). The tint was 0.74, 0.60, 0.56, which barely showed (panel round 3).
 *  Over the whole region of the external genitalia, the perineum and the anus of either body (the fourth channel of
 *  `skinPig`), the sheen and coat are cut as on the pigmented skin, and its grazing reflection (`grazeCut`, of the
 *  Fresnel term's F90) and its specular colour (`specCut`) too: matt, keratinised skin with no specular bands (Gray's), where
 *  the environment's reflection off the cleft walls at grazing angles read as white strips (panel round 4, M4-A, M4-B) */
export const SKIN_GENITAL_DRAWN = { tint: [0.6, 0.46, 0.42] as [number, number, number], coatCut: 0.85, rugaePerM: 380, rugaeAcross: 70, rugaeDepthM: 0.0005, rugaeDarken: 0.18, rapheHalfM: 0.0012, rapheDepthM: 0.0003, rapheDarken: 0.2, matte: 0.15, sheenCut: 0.75, grazeCut: 0.85, specCut: 0.5 };
/** the relief map's tile, metres a side, and the slope at the ends of its range (pipeline/skin/detail_map.py, TILE_MM, SLOPE_MAX) */
export const SKIN_DETAIL_TILE_M = 0.02, SKIN_DETAIL_SLOPE_MAX = 1.5;
/** the relief is at full strength while a pixel covers less than this much skin (m), and gone above the second: the
 *  furrows are 0.75 mm apart, so above about 0.6 mm a pixel they can no longer be drawn (drawn: chosen on screen) */
export const SKIN_DETAIL_FADE_M_DRAWN = [0.00015, 0.0006] as const;
/** The same map laid three times larger, faintly, for arm's length, where the true furrows are too fine for a pixel:
 *  it stands for the larger pores and fine wrinkles that a face or the back of a hand shows at that distance (drawn:
 *  not a measurement; its size is within the range of visible facial pores, 0.25 to 0.5 mm, Flament et al. 2015) */
export const SKIN_COARSE_DRAWN = { scale: 3, amount: 1.3, /** in from the first to the second (m a pixel), out from the third to the fourth */ fade: [0.00008, 0.00025, 0.0006, 0.0013] as const };
/** how far light is drawn to wrap past the terminator, red, green, blue (drawn: red scatters farthest in skin: its transport mean free path about twice blue's, and its diffusion distance about
 *  five times (skin1 of Jensen et al. 2001; d'Eon & Luebke 2007); the values themselves are chosen on screen) */
export const SKIN_WRAP_DRAWN = [0.5, 0.22, 0.13] as const;
/** how much of each colour is lit with the normal before the fine relief (red: almost all, blue: little), drawn */
export const SKIN_SMOOTH_NORMAL_DRAWN = [0.92, 0.6, 0.3] as const;
/** shadow edges on skin: each colour's shadow is raised to this power (below 1: warmer, softer penumbra), drawn */
export const SKIN_SHADOW_POWER_DRAWN = [0.5, 0.8, 0.95] as const;
/** light let through thin parts from behind, as a share of the light, and its colour (blood-red), drawn */
export const SKIN_TRANSLUCENCY_DRAWN = 0.45;
export const SKIN_TRANSMIT_COLOUR_DRAWN = [1.0, 0.32, 0.18] as const;
/** roughness of dry skin and of the oiliest (T-zone), drawn near the values fitted to faces
 *  (Weyrich et al. 2006 "Analysis of human faces": Beckmann m about 0.24 to 0.32 by face region, lowest on the nose; about 0.49 to 0.57 as three.js roughness, the square root of m) */
export const SKIN_ROUGHNESS_DRY_DRAWN = 0.62, SKIN_ROUGHNESS_OILY_DRAWN = 0.47;
/** how much darker the bottom of the deepest furrow or pore is (a share of its colour), drawn */
export const SKIN_CAVITY_DARKEN_DRAWN = 0.22;

function flatDetail() {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}
let detailLoading = false;
/** Fetch the relief map (its own small script, loaded with the skin only). */
function loadSkinDetail() {
  if (detailLoading) return;
  detailLoading = true;
  import('./skindetail').then(({ SKIN_DETAIL }) => new THREE.TextureLoader().loadAsync(SKIN_DETAIL.url)).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    skinUniforms.tSkinDetail.value = t;
    onSkinDetail?.();
  }).catch((e) => console.warn('skin relief not loaded', e));
}
/** called when the relief map arrives (the app redraws) */
export let onSkinDetail: (() => void) | null = null;
export function setOnSkinDetail(f: () => void) { onSkinDetail = f; }

const v3 = (a: readonly number[]) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`;
/** The soft light of skin, put into three's own lighting (RE_Direct_Physical and the directional shadows). */
const SKIN_LIGHT_FNS = /* glsl */`
  #ifdef SKIN
  /* shadow on skin: warmer and softer at its edge; and not the skin's own shadow where it turns from the light
     (the shading already darkens it there, and the light that wraps past the terminator is what shows) */
  vec3 skinShadow(float s, vec3 L) {
    if (uSkinSoft < 0.5) return vec3(s);
    float ns = dot(gSkinSmoothN, L);
    s = max(s, 1.0 - smoothstep(-0.1, 0.2, ns));
    return pow(vec3(s), ${v3(SKIN_SHADOW_POWER_DRAWN)});
  }
  vec3 skinDiffuse(vec3 lightColour, vec3 L, vec3 N, vec3 irradiance) {
    if (uSkinSoft < 0.5) return irradiance;
    float nd = dot(N, L), ns = dot(gSkinSmoothN, L);
    vec3 nl = mix(vec3(nd), vec3(ns), ${v3(SKIN_SMOOTH_NORMAL_DRAWN)});
    vec3 w = ${v3(SKIN_WRAP_DRAWN)};
    vec3 d = pow(clamp((nl + w) / (1.0 + w), 0.0, 1.0), 1.0 + w);       /* wrapped past the terminator; close to plain shading where lit */
    vec3 through = gSkinThin * ${SKIN_TRANSLUCENCY_DRAWN.toFixed(3)} * ${v3(SKIN_TRANSMIT_COLOUR_DRAWN)} * smoothstep(0.0, 0.6, -ns);
    return lightColour * (d + through);
  }
  #endif`;
const LIGHTS_SKIN = (() => {
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
  const line = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );';
  if (!chunk.includes(line)) return null;                         // (another three: the skin keeps three's own diffuse)
  return SKIN_LIGHT_FNS + '\n' + chunk.replace(line, `
    #ifdef SKIN
    reflectedLight.directDiffuse += skinDiffuse(directLight.color, directLight.direction, geometryNormal, irradiance) * BRDF_Lambert( material.diffuseContribution );
    #else
    ${line}
    #endif`);
})();
const SHADOWS_SKIN = (() => {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const re = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]*) : 1\.0;/;
  if (!re.test(chunk)) return null;
  const info = 'getDirectionalLightInfo( directionalLight, directLight );';
  if (!chunk.includes(info)) return null;
  return chunk.replace(re, `
    #ifdef SKIN
    directLight.color *= skinShadow(( directLight.visible && receiveShadow ) ? $1 : 1.0, directLight.direction);
    #else
    $&
    #endif`).replace(info, `${info}
    #if defined( SKIN ) && ( UNROLLED_LOOP_INDEX >= NUM_DIR_LIGHT_SHADOWS )
    directLight.color *= mix(vColor.a, 1.0, 0.7 * uPosed);   /* a light that casts no shadow (the rim light): kept out of the deep folds of the skin (skinfolds.ts) */
    #endif`);
})();

/** The section plane, shared by every shader: keep the half-space dot(p, n) - w <= 0. */
export const section = {
  on: false,
  plane: new THREE.Vector4(1, 0, 0, 0),          // xyz = n, w
  three: new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0),   // the same plane for three's own clipping (keeps its positive side)
  uPlane: { value: new THREE.Vector4(1, 0, 0, 0) },
  uOn: { value: 0 },
  /** per class id: 1 = the plane cuts this tissue, 0 = it is left whole (a dissection rather than a slice) */
  cut: new Float32Array(N_CLASS).fill(1),
  uCut: { value: null as unknown as Float32Array },
  /** 1 while some tissue is left whole: the cut then shows skin, fat and bone, and opens onto what lies behind */
  uDissect: { value: 0 },
};
section.uCut.value = section.cut;

/** Choose which tissue classes the section plane leaves whole (null or [] = cut everything). */
export function setWholeClasses(whole: readonly string[] | null) {
  section.cut.fill(1);
  for (const c of whole ?? []) section.cut[classId(c)] = 0;
  section.cut[classId('skin_in')] = section.cut[classId('skin')];
  section.uDissect.value = whole && whole.length ? 1 : 0;
}
/** In a dissection, a whole-kept organ is still cut when the plane passes this close to its middle
 *  (as a fraction of its half-extent across the plane): the diaphragm, the heart, the aorta at the midline. */
export const STRADDLE = 0.3;
/** What the section does to an organ: 0 = untouched, 1 = cut at the plane, 2 = removed as a whole. Mirrors SECTION_VS. */
export function sectionState(cls: string, centre: THREE.Vector3, half: THREE.Vector3): 0 | 1 | 2 {
  if (!section.on) return 0;
  if (section.cut[classId(cls)] > 0.5) return 1;
  const n = section.plane;
  const s = centre.x * n.x + centre.y * n.y + centre.z * n.z - n.w;
  const h = Math.abs(n.x) * half.x + Math.abs(n.y) * half.y + Math.abs(n.z) * half.z;
  return s > STRADDLE * h ? 2 : s < -STRADDLE * h ? 0 : 1;
}
/** Is this point of an organ removed by the section? */
export function sectionRemoves(cls: string, p: THREE.Vector3, centre: THREE.Vector3, half: THREE.Vector3): boolean {
  const st = sectionState(cls, centre, half);
  return st === 2 || (st === 1 && p.x * section.plane.x + p.y * section.plane.y + p.z * section.plane.z - section.plane.w > 0);
}

/** Organ boxes travel as normalized vertex attributes: `ocentre` (uint16 over this box) and `oextent` (uint8 half-size), in metres. */
export const CENTRE_LO = new THREE.Vector3(-1.2, -0.2, -1.2), CENTRE_SPAN = 2.4, EXTENT_SPAN = 1.0;

/** GLSL shared by every material that honours the section: the vertex stage looks the class up once. */
// vCut: 0 = untouched, 1 = cut at the plane, 2 = removed as a whole (a whole-kept organ lying mostly in the removed half)
// vOpen: 1 for an organ modelled as an open sheet (clipped, never counted or capped)
export const SECTION_VS_PARS = `attribute vec3 ocentre; attribute vec4 oextent; uniform float uCut[${N_CLASS}]; uniform vec4 uClipPlane; uniform float uClipOn; varying float vCut; varying float vOpen;`;
export const SECTION_VS = `{ int cid = int(floor(organ.x * 255.0 + 0.5)); vCut = 0.0; vOpen = oextent.w;
    if (cid > 0) {
      for (int i = 0; i < ${N_CLASS}; i++) if (i == cid) vCut = uCut[i];
      if (vCut < 0.5 && uClipOn > 0.5) {
        vec3 oc = ocentre * ${CENTRE_SPAN.toFixed(1)} + vec3(${CENTRE_LO.x.toFixed(1)}, ${CENTRE_LO.y.toFixed(1)}, ${CENTRE_LO.z.toFixed(1)});
        float sd = dot(oc, uClipPlane.xyz) - uClipPlane.w, hd = dot(abs(uClipPlane.xyz), oextent.xyz * ${EXTENT_SPAN.toFixed(1)}) * ${STRADDLE.toFixed(2)};
        vCut = sd > hd ? 2.0 : (sd < -hd ? 0.0 : 1.0);
      }
    } }`;
export const SECTION_FS_PARS = `uniform vec4 uClipPlane; uniform float uClipOn; varying float vCut;`;
export const sectionDiscard = (world: string) => `if (uClipOn > 0.5 && (vCut > 1.5 || (vCut > 0.5 && dot(${world}, uClipPlane.xyz) - uClipPlane.w > 0.0))) discard;`;

/** Make a stock three material (the ambient-occlusion normal pass) honour the section, per tissue class. */
export function patchSectionClip(m: THREE.Material) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uCut = section.uCut; shader.uniforms.uClipPlane = section.uPlane; shader.uniforms.uClipOn = section.uOn;
    shader.vertexShader = `attribute vec2 organ; varying vec3 vSecWorld; ${SECTION_VS_PARS}\n` + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>\nvSecWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; ${SECTION_VS}`);
    shader.fragmentShader = `varying vec3 vSecWorld; ${SECTION_FS_PARS}\n` + shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${sectionDiscard('vSecWorld')}`);
  };
  m.customProgramCacheKey = () => 'section-clip-3';
  m.needsUpdate = true;
}
/** Shadow-casting depth material that honours the section (the removed half must not shade the kept half). */
export const sectionDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
patchSectionClip(sectionDepthMaterial);

/** Per-class subsurface colour * strength, indexed by class id; filled from the manifest. */
const sssTable = Array.from({ length: N_CLASS }, () => new THREE.Vector3());
export function initClassTables(classes: Record<string, TissueParams>) {
  for (const [name, p] of Object.entries(classes)) {
    const id = classId(name);
    if ((TISSUE_CLASSES as readonly string[])[id - 1] !== name) continue;
    sssTable[id].set(p.sss_color[0] * p.sss, p.sss_color[1] * p.sss, p.sss_color[2] * p.sss);
  }
  sssTable[classId('skin_in')].copy(sssTable[classId('skin')]);
}

const NOISE3 = /* glsl */`
  float tHash(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float tNoise(vec3 p){
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(tHash(i), tHash(i + vec3(1,0,0)), f.x), mix(tHash(i + vec3(0,1,0)), tHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(tHash(i + vec3(0,0,1)), tHash(i + vec3(1,0,1)), f.x), mix(tHash(i + vec3(0,1,1)), tHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }`;

/** How much the inside of an organ seen through an atlas window is lifted, as a share of its own colour (drawn: enough for
 *  the lining to read as the inside of the wall on a phone, not so much that it looks lit from within) */
export const INSIDE_LIGHT_DRAWN = 0.3;

/** The white of the eye. Drawn: a uniform glossy white looks like porcelain; real sclera under its conjunctiva is a little blue-white, warmer
 *  in patches, with fine red vessels (EYE-4 of the motion audit; no measured texture is used). Vessels about a millimetre apart
 *  (`vesselsPerM` cycles a metre), their colour (linear) and how strongly they show; the overall tone and the warm patches' tint */
const SCLERA_DRAWN = { vesselsPerM: 700, vessel: [0.55, 0.1, 0.08], amount: 0.5, tone: [0.97, 0.985, 1.02], warm: [1.0, 0.96, 0.86] };
/** the parts of the eye (visible through the lids, so never drawn farther back in a pose) */
const EYE = new Set(['eye', 'iris', 'cornea', 'retina']);

export function tissueMaterial(system: string, cls: string, p: TissueParams, base?: THREE.MeshStandardMaterial): TissueMaterial {
  const key = system + ':' + cls + (base?.map ? ':' + base.map.uuid : '');   // (two kinds of hair in one system have a texture each)
  const hit = cache.get(key);
  if (hit) return hit;
  const fibrous = FIBROUS[cls] ?? 0;
  const procedural = fibrous >= 0.5;
  const m = new THREE.MeshPhysicalMaterial() as TissueMaterial;
  m.name = 'tissue_' + system + '_' + cls;
  if (base && !procedural && base.map) {
    m.map = base.map;
    m.roughnessMap = base.roughnessMap;
    m.normalMap = base.normalMap;
    m.normalScale.copy(base.normalScale);
    m.color.copy(base.color);
    if (cls === 'bone') m.color.multiply(new THREE.Color(0.86, 0.80, 0.70));   // dry ivory, not chalk
    // the skin's map is a photograph of skin: subsurface light is added on top of it, so it is taken down a little
    if (cls === 'skin') m.color.multiply(new THREE.Color(0.80, 0.76, 0.74));
    m.roughness = base.roughnessMap ? 1.0 : p.roughness;   // a roughness tile, where there is one, carries the actual value
  } else {
    m.color.setRGB(p.color[0], p.color[1], p.color[2]);  // manifest colours are linear
    m.roughness = p.roughness;
  }
  m.metalness = 0.0;
  m.specularIntensity = p.specular;
  m.sheen = p.sheen;
  m.sheenRoughness = 0.6;
  m.sheenColor = new THREE.Color(p.sss_color[0], p.sss_color[1], p.sss_color[2]).multiplyScalar(0.6);
  m.clearcoat = p.clearcoat;
  m.clearcoatRoughness = p.coat_rough;
  m.vertexColors = true;                                // see the header: fibre direction + AO, not a colour
  if (cls === 'skin' || cls === 'skin_in') m.ior = 1.4;   // skin reflects less than the default (glass-like) surface: about 2.8 % head-on
  m.side = THREE.FrontSide;
  if (base?.map && base.alphaTest > 0) { m.alphaTest = base.alphaTest; m.side = THREE.DoubleSide; }   // hair on cards
  m.userData = { tissue: cls, sss: p.sss, sssColor: new THREE.Color(...p.sss_color), clear: p.opacity ?? 1 };
  if ((p.opacity ?? 1) < 1) { m.transparent = true; m.opacity = p.opacity!; m.depthWrite = false; }   // the clear media of the eye

  const uniforms: Record<string, THREE.IUniform> = {
    uSSSColor: { value: m.userData.sssColor },
    uSSSAmount: { value: p.sss },
    uSSS: sssUniforms.uSSS,
    uClipPlane: section.uPlane,
    uClipOn: section.uOn,
    uCut: section.uCut,
    uPosed: poseUniforms.uPosed,
    uSink: cls === 'skin' || cls === 'skin_in' || cls === 'hair' || EYE.has(cls) ? noSink : poseUniforms.uSink,
    uFibrous: { value: fibrous },
    uSkin: { value: cls === 'skin' && base?.map ? 1 : 0 },      // the outer skin: fine relief and uneven oiliness, which its photograph is too coarse to carry
    uTintAmt: { value: cls === 'skin' || cls === 'skin_in' || cls === 'hair' ? 0 : 1 },   // skin is one surface made of many regional patches: no per-patch tone
    uGlass: { value: 0 },                                       // 1: drawn as cool glass, bright at its edges (a see-through skin over the organs; set by the app)
    ...skinUniforms,
  };
  const outerSkin = cls === 'skin' && !!base?.map;
  if (outerSkin) { m.defines = { ...m.defines, SKIN: '' }; loadSkinDetail(); }
  if (cls === 'eye') m.defines = { ...m.defines, SCLERA: '' };   // the white of the eye: fine conjunctival vessels and an uneven tone (see SCLERA_DRAWN)
  m.userData.uniforms = uniforms;

  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 organ;\nvarying vec3 vWorldPos;\nvarying vec2 vOrgan;\nuniform float uSink;\n${SECTION_VS_PARS}\n#ifdef SKIN\nuniform vec3 uRestOrigin; uniform vec4 uRestQ; varying vec3 vRest; varying vec3 vRestN; attribute vec4 skinPig; varying vec4 vPig;\n#endif\n#ifdef SCLERA\nvarying vec3 vScl;\n#endif`)
      // In a crease the pose folds tissue over itself and muscle would show through the skin. With the skin shown,
      // what lies under it is drawn a centimetre farther along the line of sight, so the skin stays on top.
      .replace('#include <project_vertex>', `#include <project_vertex>\nif (uSink > 0.0) gl_Position = projectionMatrix * vec4(mvPosition.xyz + normalize(mvPosition.xyz) * uSink, 1.0);`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvOrgan = organ;\n${SECTION_VS}
        #ifdef SKIN
        /* the rest position and normal, before any motion moves the vertex: the relief is laid on these, so it stays put on the skin */
        vec4 rq = vec4(-uRestQ.xyz, uRestQ.w); vec3 rv = (modelMatrix * vec4(position, 1.0)).xyz - uRestOrigin, rn = mat3(modelMatrix) * normal;
        vRest = rv + 2.0 * cross(rq.xyz, cross(rq.xyz, rv) + rq.w * rv); vRestN = normalize(rn + 2.0 * cross(rq.xyz, cross(rq.xyz, rn) + rq.w * rn)); vPig = skinPig;
        #endif
        #ifdef SCLERA
        vScl = (modelMatrix * vec4(position, 1.0)).xyz;   /* where it was built: the vessels stay on the eye as a motion turns it */
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorldPos; varying vec2 vOrgan;
        uniform vec3 uSSSColor; uniform float uSSSAmount; uniform float uSSS; uniform float uFibrous; uniform float uTintAmt; uniform float uPosed; uniform float uSkin; uniform float uGlass;
        ${SECTION_FS_PARS}
        float gFibH = 0.5; float gFibAmp = 0.0; float gSkinOil = 0.5;
        vec3 gSkinSmoothN = vec3(0.0, 0.0, 1.0); float gSkinThin = 0.0;
        #ifdef SKIN
        uniform float uSkinDetail; uniform float uSkinSoft; uniform sampler2D tSkinDetail; varying vec3 vRest; varying vec3 vRestN; varying vec4 vPig;
        vec3 gSkinGrad = vec3(0.0); float gSkinDet = 0.0; float gSkinCav = 0.0; vec3 gSkinTraits = vec3(0.0, 0.0, 0.5);
        /* one projection of the relief map: slope along the tile's two axes (rise over run) and height (-1..1) */
        vec3 skinTap(vec2 uv, vec2 gx, vec2 gy) { vec3 t = textureGrad(tSkinDetail, uv, gx, gy).rgb; return vec3((t.rg * 2.0 - 1.0) * ${SKIN_DETAIL_SLOPE_MAX.toFixed(2)}, t.b * 2.0 - 1.0); }
        /* the relief at k tiles a metre: its slope as a vector in the rest frame (xyz) and its height (w) */
        vec4 skinRelief(float k, vec3 tw, vec3 rdx, vec3 rdy) {
          vec3 ta = tw.x > 0.01 ? skinTap(vRest.zy * k, rdx.zy * k, rdy.zy * k) : vec3(0.0);
          vec3 tb = tw.y > 0.01 ? skinTap(vRest.xz * k, rdx.xz * k, rdy.xz * k) : vec3(0.0);
          vec3 tc = tw.z > 0.01 ? skinTap(vRest.xy * k, rdx.xy * k, rdy.xy * k) : vec3(0.0);
          return vec4(tw.x * vec3(0.0, ta.y, ta.x) + tw.y * vec3(tb.x, 0.0, tb.y) + tw.z * vec3(tc.x, tc.y, 0.0), tw.x * ta.z + tw.y * tb.z + tw.z * tc.z);
        }
        #endif
        ${NOISE3}
        #ifdef SKIN
        float rugaeH(vec3 p) {
          vec3 k = vec3(${SKIN_GENITAL_DRAWN.rugaeAcross.toFixed(1)}, ${SKIN_GENITAL_DRAWN.rugaePerM.toFixed(1)}, ${SKIN_GENITAL_DRAWN.rugaeAcross.toFixed(1)});
          float bend = tNoise(p * ${(SKIN_GENITAL_DRAWN.rugaePerM / 4).toFixed(1)} + 4.0) * 3.0;
          return 1.0 - abs(2.0 * tNoise(p * k + vec3(0.0, bend, 0.0)) - 1.0);
        }
        #endif
        #ifdef SCLERA
        varying vec3 vScl;
        #endif`)
      // the colour attribute is not an albedo: apply the per-organ tint and the fibre structure instead
      .replace('#include <color_fragment>', `
        {
          float oh = vOrgan.y;
          float tv = 0.9 + 0.18 * oh, tw = (fract(oh * 7.31) - 0.5) * 0.08;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(tv * (1.0 + tw), tv, tv * (1.0 - tw)), uTintAmt);
          #ifdef SCLERA
          {
            /* the white of the eye (SCLERA_DRAWN): a faint blue-white tone, warmer in patches, and fine conjunctival vessels: the thin valleys of two noises, in patches */
            vec3 q = vScl * ${SCLERA_DRAWN.vesselsPerM.toFixed(1)};
            float v1 = abs(tNoise(q) - 0.5), v2 = abs(tNoise(q * 2.6 + 7.0) - 0.5);
            float ves = (1.0 - smoothstep(0.0, 0.03, v1)) * 0.6 + (1.0 - smoothstep(0.0, 0.022, v2)) * 0.35;
            float patchy = smoothstep(0.3, 0.75, tNoise(vScl * ${(SCLERA_DRAWN.vesselsPerM / 5).toFixed(1)} + 2.0));
            diffuseColor.rgb *= vec3(${SCLERA_DRAWN.tone.map((v) => v.toFixed(3)).join(', ')});
            diffuseColor.rgb *= mix(vec3(1.0), vec3(${SCLERA_DRAWN.warm.map((v) => v.toFixed(3)).join(', ')}), smoothstep(0.45, 0.85, tNoise(vScl * 70.0 + 5.0)));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${SCLERA_DRAWN.vessel.map((v) => v.toFixed(3)).join(', ')}), clamp(ves * patchy * ${SCLERA_DRAWN.amount.toFixed(2)}, 0.0, 1.0));
          }
          #endif
          if (uSkin > 0.5) {
            /* Patches a centimetre or two wide that are oilier or drier, redder or paler (faded with distance by their size). */
            #ifdef SKIN
            vec3 sp = vRest;
            gSkinTraits = vColor.rgb;                                          /* oiliness, thinness, depth of the relief / 2 (loader.ts, SKIN_TRAITS) */
            gSkinThin = gSkinTraits.g;
            #else
            vec3 sp = vWorldPos;
            #endif
            float n3 = tNoise(sp * 95.0 + 3.1), n4 = tNoise(sp * 34.0 + 11.7);
            gSkinOil = n3;
            diffuseColor.rgb *= vec3(1.0 + 0.07 * (n4 - 0.5), 1.0 - 0.02 * (n4 - 0.5) - 0.035 * (n3 - 0.5), 1.0 - 0.06 * (n4 - 0.5) - 0.03 * (n3 - 0.5));
            #ifdef SKIN
            /* the fine relief: the map projected along the three axes of the body's rest frame, blended by the rest normal;
               at its own size close up, and three times larger at arm's length (see SKIN_COARSE_DRAWN) */
            vec3 rdx = dFdx(vRest), rdy = dFdy(vRest);
            float rpx = max(length(rdx), length(rdy));                        /* metres of skin a pixel */
            float on = uSkinDetail * (1.0 - uGlass);
            float wf = on * (1.0 - smoothstep(${SKIN_DETAIL_FADE_M_DRAWN[0]}, ${SKIN_DETAIL_FADE_M_DRAWN[1]}, rpx));
            float wc = on * ${SKIN_COARSE_DRAWN.amount.toFixed(2)} * smoothstep(${SKIN_COARSE_DRAWN.fade[0]}, ${SKIN_COARSE_DRAWN.fade[1]}, rpx) * (1.0 - smoothstep(${SKIN_COARSE_DRAWN.fade[2]}, ${SKIN_COARSE_DRAWN.fade[3]}, rpx));
            gSkinDet = max(wf, wc);
            if (gSkinDet > 0.001) {
              vec3 an = abs(normalize(vRestN)); vec3 tw = an * an; tw *= tw; tw /= dot(tw, vec3(1.0));
              vec4 rel = vec4(0.0);
              if (wf > 0.001) rel += wf * skinRelief(${(1 / SKIN_DETAIL_TILE_M).toFixed(1)}, tw, rdx, rdy);
              if (wc > 0.001) rel += wc * skinRelief(${(1 / (SKIN_DETAIL_TILE_M * SKIN_COARSE_DRAWN.scale)).toFixed(2)}, tw, rdx, rdy);
              gSkinGrad = rel.xyz * gSkinTraits.b * 2.0;
              gSkinCav = rel.w;
              diffuseColor.rgb *= 1.0 + ${SKIN_CAVITY_DARKEN_DRAWN.toFixed(2)} * min(gSkinCav, 0.0) * vec3(1.0, 1.08, 1.12);   /* the bottoms of furrows and pores see less light */
            }
            /* the skin of the external genitalia (loader.ts, skinPigment; SKIN_GENITAL_DRAWN): darker, the scrotum wrinkled across, and a median raphe */
            if (vPig.x > 0.004) {
              diffuseColor.rgb *= mix(vec3(1.0), vec3(${SKIN_GENITAL_DRAWN.tint.map((x) => x.toFixed(3)).join(', ')}), vPig.x);
              float rg = vPig.y * gSkinDet, rph = vPig.z;
              if (rg > 0.004) {
                /* rugae: ridges running across, wavering and branching (a ridged noise stretched along the body's long axis, its phase bent by a coarser one); their slope by differences */
                float e = 0.0003, h0 = rugaeH(vRest);
                vec3 gr = vec3(rugaeH(vRest + vec3(e, 0.0, 0.0)) - h0, rugaeH(vRest + vec3(0.0, e, 0.0)) - h0, rugaeH(vRest + vec3(0.0, 0.0, e)) - h0) / e;
                gSkinGrad += gr * ${SKIN_GENITAL_DRAWN.rugaeDepthM.toFixed(5)} * rg;
                diffuseColor.rgb *= 1.0 - ${SKIN_GENITAL_DRAWN.rugaeDarken.toFixed(2)} * rg * (1.0 - h0);
              }
              if (rph > 0.004) {
                /* the raphe: a shallow groove along the midline, a little darker */
                float w = ${SKIN_GENITAL_DRAWN.rapheHalfM.toFixed(5)}, x = vRest.x / w, g = exp(-x * x);
                gSkinGrad.x += ${SKIN_GENITAL_DRAWN.rapheDepthM.toFixed(5)} * 2.0 * x / w * g * rph * gSkinDet;
                diffuseColor.rgb *= 1.0 - ${SKIN_GENITAL_DRAWN.rapheDarken.toFixed(2)} * g * rph;
              }
            }
            #endif
          }
          if (uFibrous > 0.0) {
            vec3 f = normalize(vColor.rgb * 2.0 - 1.0);
            vec3 t1 = normalize(cross(f, abs(f.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), t2 = cross(f, t1);
            vec3 q = vec3(dot(vWorldPos, t1), dot(vWorldPos, t2), dot(vWorldPos, f));
            float px = length(fwidth(vWorldPos));                               // metres per pixel
            float fine = smoothstep(0.5, 2.0, 0.0007 / px), coarse = smoothstep(0.5, 2.0, 0.0026 / px);
            float h1 = tNoise(vec3(q.xy * 1400.0, q.z * 38.0)), h2 = tNoise(vec3(q.xy * 380.0, q.z * 11.0));
            float mott = tNoise(vWorldPos * 55.0);
            /* fascicles: bundles a few millimetres across with a groove between neighbours */
            float groove = 1.0 - smoothstep(0.0, 0.16, abs(h2 - 0.5));
            gFibH = mix(0.5, h2 * 0.55 + 0.45 * (1.0 - groove), coarse) * 0.62 + mix(0.5, h1, fine) * 0.38;
            gFibAmp = uFibrous * max(fine * 0.4, coarse * 0.6);
            diffuseColor.rgb *= mix(1.0 - 0.46 * uFibrous, 1.0 + 0.16 * uFibrous, gFibH) * (0.88 + 0.24 * mott);
            if (uFibrous > 0.95) {
              /* muscle only: pale connective tissue in the grooves and the odd tendinous streak */
              float apo = smoothstep(0.70, 0.92, tNoise(vec3(q.xy * 95.0, q.z * 3.5)));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.36, 0.30), max(groove * coarse * 0.18, apo * 0.22));
            }
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if (uFibrous > 0.0) roughnessFactor = clamp(roughnessFactor * mix(1.18, 0.86, gFibH), 0.05, 1.0);
        #ifdef SKIN
        /* oily (forehead, nose, chin) to dry (limbs), patchy, and rougher in the furrows */
        roughnessFactor = clamp(mix(${SKIN_ROUGHNESS_DRY_DRAWN.toFixed(2)}, ${SKIN_ROUGHNESS_OILY_DRAWN.toFixed(2)}, gSkinTraits.r) + (0.5 - gSkinOil) * 0.10 - 0.15 * min(gSkinCav, 0.0) + ${SKIN_GENITAL_DRAWN.matte.toFixed(2)} * max(vPig.x, 1.0 - vPig.w), 0.3, 0.9);
        #else
        if (uSkin > 0.5) roughnessFactor = clamp(roughnessFactor + (0.5 - gSkinOil) * 0.20 + (0.5 - gFibH) * 0.18, 0.32, 0.9);
        #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #if defined( SKIN ) && defined( USE_CLEARCOAT )
        material.clearcoat *= (0.2 + 1.0 * gSkinTraits.r) * (1.0 - ${SKIN_GENITAL_DRAWN.coatCut.toFixed(2)} * max(vPig.x, 1.0 - vPig.w));   /* the thin film of sebum: where the skin is oily; little on the matt genital and perineal skin */
        #endif
        #if defined( SKIN ) && defined( USE_SHEEN )
        material.sheenColor *= 1.0 - ${SKIN_GENITAL_DRAWN.sheenCut.toFixed(2)} * max(vPig.x, 1.0 - vPig.w);   /* the wrinkled genital skin is matt: little of the velvet rim at its edges */
        #endif
        #ifdef SKIN
        /* the matt skin of the genital, perineal and anal region (1 - vPig.w): less of the environment's reflection at grazing angles, which on the walls of its clefts read as white strips */
        material.specularF90 *= 1.0 - ${SKIN_GENITAL_DRAWN.grazeCut.toFixed(2)} * (1.0 - vPig.w);
        material.specularColor *= 1.0 - ${SKIN_GENITAL_DRAWN.specCut.toFixed(2)} * (1.0 - vPig.w);
        material.specularColorBlended *= 1.0 - ${SKIN_GENITAL_DRAWN.specCut.toFixed(2)} * (1.0 - vPig.w);
        #endif`)
      // fibres as relief: bump from the screen-space derivatives of the fibre height
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gFibAmp > 0.0) {
          vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
          float hs = 0.00050 * gFibAmp;
          float dhx = dFdx(gFibH) * hs, dhy = dFdy(gFibH) * hs;
          vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx); float det = dot(dpdx, r1);
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          vec3 nb = abs(det) * normal - grad;
          if (dot(nb, nb) > 0.0) normal = normalize(nb);                     /* det and grad both vanish on sub-pixel slivers */
        }
        /* Posed skin can be turned inside out where it is folded hard (a raised armpit): light it from the side it is seen from. */
        if (uPosed > 0.5 && uTintAmt == 0.0 && dot(normal, vViewPosition) < 0.0) normal = -normal;
        gSkinSmoothN = normal;
        #ifdef SKIN
        {
          /* the fine relief as a bump: its height changes across the pixel are known exactly (slope . step in the rest frame) */
          vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
          vec3 rx = dFdx(vRest), ry = dFdy(vRest);
          if (gSkinDet > 0.001) {
            float dhx = dot(gSkinGrad, rx), dhy = dot(gSkinGrad, ry);
            vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx); float det = dot(dpdx, r1);
            if (abs(det) > 1e-20) {
              vec3 off = sign(det) * (dhx * r1 + dhy * r2) / abs(det);
              off *= min(1.0, 0.8 / max(length(off), 1e-6));                 /* never tilted more than about 40 degrees (slivers, grazing views) */
              normal = normalize(normal - off);
            }
          }
        }
        #endif`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${sectionDiscard('vWorldPos')}`)
      // A mirror-sharp highlight on very smooth tissue can exceed what a half-float buffer holds; the blur passes
      // that follow would then smear an infinity (or a not-a-number) over the whole frame.
      .replace('#include <opaque_fragment>', `
        #ifdef ATLAS_WINDOW
        /* the inside of an organ, seen through a window the atlas cut in its wall (loader.ts, ATLAS_WINDOWS): the wall
           shades its own inside from every light, so the lining is lifted as if lit through the window */
        if (!gl_FrontFacing) outgoingLight += diffuseColor.rgb * ${INSIDE_LIGHT_DRAWN.toFixed(3)};
        #endif
        if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = vec3(0.0);
        outgoingLight = min(outgoingLight, vec3(32.0));
        /* Glass: a see-through skin reads as an outline of the body, faint where it faces the eye and brighter where it
           turns away (its silhouette), in one cool tone, so the organs inside keep their own colours. */
        if (uGlass > 0.5) {
          float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.7);
          outgoingLight = mix(outgoingLight * 0.18 + vec3(0.035, 0.05, 0.07), vec3(0.32, 0.45, 0.62), 0.25 + 0.55 * fr);
          diffuseColor.a = clamp(diffuseColor.a * (0.45 + 3.2 * fr), 0.0, 0.85);
        }
        #include <opaque_fragment>`)
      // baked AO (colour alpha) for indirect light and specular occlusion
      .replace('#include <aomap_fragment>', `
        /* the occlusion was baked for the rest pose: in a pose what was covered may lie open, so most of it is let go */
        float ambientOcclusion = mix(vColor.a, 1.0, 0.7 * uPosed);
        reflectedLight.indirectDiffuse *= ambientOcclusion;
        #if defined( USE_CLEARCOAT )
          clearcoatSpecularIndirect *= ambientOcclusion;
        #endif
        #if defined( USE_SHEEN )
          sheenSpecularIndirect *= ambientOcclusion;
        #endif
        float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
        reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );`)
      // wrapped + back-scattered diffuse so light bleeds through thin tissue; strength scaled by the class
      .replace('#include <lights_physical_pars_fragment>', LIGHTS_SKIN ?? '#include <lights_physical_pars_fragment>')
      .replace('#include <lights_fragment_begin>', `${SHADOWS_SKIN ?? '#include <lights_fragment_begin>'}
        {
          float wrap = 0.35 * uSSSAmount * uSSS;
          vec3 N = normalize(normal);
          #if NUM_DIR_LIGHTS > 0 && !defined( SKIN )
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            vec3 L = directionalLights[i].direction;
            float nl = dot(N, L);
            float w = saturate((nl + wrap) / (1.0 + wrap)) - saturate(nl);
            float back = pow(saturate(dot(geometryViewDir, -L + N * 0.3)), 6.0) * 0.12 * uSSSAmount * uSSS;
            reflectedLight.directDiffuse += directionalLights[i].color * diffuseColor.rgb * uSSSColor * (w * 0.8 + back);
          }
          #endif
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uSSSColor * 0.06 * uSSSAmount * uSSS * vColor.a;
        }`);
  };
  m.customProgramCacheKey = () => 'tissue-v26';
  cache.set(key, m);
  return m;
}

export function allTissueMaterials(): TissueMaterial[] {
  return [...cache.values()];
}

/** Set or clear the section plane for every shader. `normal` points to the removed side: dot(p, n) - distance <= 0 is kept. */
export function setClipPlane(normal: THREE.Vector3 | null, distance = 0) {
  section.on = !!normal;
  section.uOn.value = normal ? 1 : 0;
  if (normal) {
    const n = normal.clone().normalize();
    section.plane.set(n.x, n.y, n.z, distance);
    section.uPlane.value.copy(section.plane);
    section.three.normal.set(-n.x, -n.y, -n.z);
    section.three.constant = distance;
  }
}

/** Flat subsurface colour * strength per tissue class, rendered by the SSS pass with scene.overrideMaterial.
 *  The class comes from the `organ` vertex attribute, so one shared material serves every organ. */
export const sssMaskMaterial = new THREE.ShaderMaterial({
  uniforms: { uTable: { value: sssTable }, uSSS: sssUniforms.uSSS, uClipPlane: section.uPlane, uClipOn: section.uOn, uCut: section.uCut },
  vertexShader: `attribute vec2 organ; varying vec3 vWorldPos; varying vec2 vOrgan; ${SECTION_VS_PARS}
    void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; vOrgan = organ; ${SECTION_VS} gl_Position = projectionMatrix * viewMatrix * wp; }`,
  fragmentShader: `uniform vec3 uTable[${N_CLASS}]; uniform float uSSS; varying vec3 vWorldPos; varying vec2 vOrgan; ${SECTION_FS_PARS}
    void main(){
      ${sectionDiscard('vWorldPos')}
      int id = int(floor(vOrgan.x * 255.0 + 0.5));
      vec3 c = vec3(0.0);
      for (int i = 0; i < ${N_CLASS}; i++) if (i == id) c = uTable[i];
      gl_FragColor = vec4(c * uSSS, 1.0);
    }`,
});

/** Stable 8-bit hash of an organ id, 1..255. */
export function organHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 255) + 1;
}
