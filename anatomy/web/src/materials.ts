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
  };
  m.userData.uniforms = uniforms;

  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 organ;\nvarying vec3 vWorldPos;\nvarying vec2 vOrgan;\nuniform float uSink;\n${SECTION_VS_PARS}`)
      // In a crease the pose folds tissue over itself and muscle would show through the skin. With the skin shown,
      // what lies under it is drawn a centimetre farther along the line of sight, so the skin stays on top.
      .replace('#include <project_vertex>', `#include <project_vertex>\nif (uSink > 0.0) gl_Position = projectionMatrix * vec4(mvPosition.xyz + normalize(mvPosition.xyz) * uSink, 1.0);`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvOrgan = organ;\n${SECTION_VS}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorldPos; varying vec2 vOrgan;
        uniform vec3 uSSSColor; uniform float uSSSAmount; uniform float uSSS; uniform float uFibrous; uniform float uTintAmt; uniform float uPosed; uniform float uSkin; uniform float uGlass;
        ${SECTION_FS_PARS}
        float gFibH = 0.5; float gFibAmp = 0.0; float gSkinOil = 0.5;
        ${NOISE3}`)
      // the colour attribute is not an albedo: apply the per-organ tint and the fibre structure instead
      .replace('#include <color_fragment>', `
        {
          float oh = vOrgan.y;
          float tv = 0.9 + 0.18 * oh, tw = (fract(oh * 7.31) - 0.5) * 0.08;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(tv * (1.0 + tw), tv, tv * (1.0 - tw)), uTintAmt);
          if (uSkin > 0.5) {
            /* Skin is not smooth: pores and fine lines a few tenths of a millimetre across, a coarser grain over them,
               and patches a centimetre or two wide that are oilier or drier, redder or paler. Each scale fades out
               as it falls below a pixel, so the surface does not shimmer from a distance. */
            float px = length(fwidth(vWorldPos));
            float pore = smoothstep(0.6, 2.2, 0.00042 / px), grain = smoothstep(0.6, 2.2, 0.0014 / px);
            float n1 = tNoise(vWorldPos * 2400.0), n2 = tNoise(vWorldPos * 720.0 + 7.3), n3 = tNoise(vWorldPos * 95.0 + 3.1), n4 = tNoise(vWorldPos * 34.0 + 11.7);
            float pit = 1.0 - smoothstep(0.0, 0.35, n1);                              /* pores are pits, not bumps */
            gFibH = mix(0.5, n2, grain) * 0.6 + mix(0.5, 1.0 - pit, pore) * 0.4;
            gFibAmp = 0.34 * max(pore * 0.7, grain);
            gSkinOil = n3;
            diffuseColor.rgb *= vec3(1.0 + 0.07 * (n4 - 0.5), 1.0 - 0.02 * (n4 - 0.5) - 0.035 * (n3 - 0.5), 1.0 - 0.06 * (n4 - 0.5) - 0.03 * (n3 - 0.5));
            diffuseColor.rgb *= 1.0 - 0.10 * pit * pore;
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
        if (uSkin > 0.5) roughnessFactor = clamp(roughnessFactor + (0.5 - gSkinOil) * 0.20 + (0.5 - gFibH) * 0.18, 0.32, 0.9);`)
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
        if (uPosed > 0.5 && uTintAmt == 0.0 && dot(normal, vViewPosition) < 0.0) normal = -normal;`)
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
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        {
          float wrap = 0.35 * uSSSAmount * uSSS;
          vec3 N = normalize(normal);
          #if NUM_DIR_LIGHTS > 0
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
  m.customProgramCacheKey = () => 'tissue-v25';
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
