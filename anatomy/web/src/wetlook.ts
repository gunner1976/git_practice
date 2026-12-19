/**
 * A wet, living surface for the organs a motion of the body moves (Motion.wet): the heart beating, the lungs breathing.
 *
 * A living heart and lung are covered by a serous membrane (the visceral pericardium, or epicardium, and the visceral
 * pleura) wetted by a thin film of serous fluid (OpenStax Anatomy and Physiology 2e, 19.1 and 22.2: the pericardial
 * fluid and the pleural fluid lubricate the surfaces). A wet film over tissue reflects like a smooth dielectric: dim
 * head-on and bright at grazing angles (fresnel), with sharp highlights. Here that is the clear coat the tissue materials
 * already carry (MeshPhysicalMaterial), turned up and made smoother, with a little more light under the surface: only
 * numbers on materials that exist, so no shader is compiled again, and every number is put back when the motion is let
 * go. All of it is a drawing choice (`_DRAWN`): how wet tissue looks is not measured here.
 *
 * The skin's material is never touched (another part of the app owns its look), nor a material drawn as glass.
 */
import { allTissueMaterials, type TissueMaterial } from './materials';

/** For each tissue class: the clear coat (how much, how rough), the base roughness, and the subsurface strength while wet. Drawn */
const WET_DRAWN: Record<string, { coat: number; coatRough: number; rough: number; sss: number }> = {
  heart: { coat: 1.0, coatRough: 0.1, rough: 0.42, sss: 0.62 },
  lung: { coat: 0.85, coatRough: 0.14, rough: 0.5, sss: 0.68 },
};
const NEVER = new Set(['skin', 'skin_in', 'hair']);

interface Saved { m: TissueMaterial; coat: number; coatRough: number; rough: number; sss: number }
let saved: Saved[] = [];

/** Make these tissue classes wet (or, with null or [], put every material back as it was). */
export function setWet(classes: readonly string[] | null | undefined) {
  for (const s of saved) { s.m.clearcoat = s.coat; s.m.clearcoatRoughness = s.coatRough; s.m.roughness = s.rough; const u = s.m.userData.uniforms?.uSSSAmount; if (u) u.value = s.sss; }
  saved = [];
  if (!classes || !classes.length) return;
  for (const m of allTissueMaterials()) {
    const cls = m.userData.tissue, w = WET_DRAWN[cls];
    if (!w || NEVER.has(cls) || !classes.includes(cls) || !(m.clearcoat > 0)) continue;   // (a coat of 0 would need the shader compiled again)
    const u = m.userData.uniforms?.uSSSAmount;
    saved.push({ m, coat: m.clearcoat, coatRough: m.clearcoatRoughness, rough: m.roughness, sss: u ? (u.value as number) : 0 });
    m.clearcoat = w.coat; m.clearcoatRoughness = w.coatRough;
    if (!m.roughnessMap) m.roughness = w.rough;
    if (u) u.value = w.sss;
  }
}
/** what is wet now (for the restore check) */
export const wetNow = () => saved.map((s) => s.m.name);
