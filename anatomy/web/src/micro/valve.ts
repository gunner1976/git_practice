import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, through, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * A heart valve cusp, as a block cut from the base of an aortic cusp towards its free edge: endothelium on both faces, and
 * between them the three layers, from the aortic face down: the collagen fibrosa, the spongy spongiosa and the elastic
 * ventricularis, with valvular interstitial cells and no blood vessels. In micrometres, then enlarged by one factor.
 * Sources opened:
 *   Waqanivavalagi 2026, The Aortic Valve: Integrated Gross, Microstructural, and Cellular Anatomy, Interdiscip Cardiovasc
 *   Thorac Surg 41:ivag228 (PMC13730599): "From the aortic to the ventricular surface, these layers are termed the fibrosa,
 *   spongiosa, and ventricularis"; "The fibrosa, located on the aortic aspect of the leaflet, is densely packed with type I and
 *   type III fibrillar collagen arranged predominantly circumferentially"; the spongiosa "a proteoglycan- and glycosaminoglycan-
 *   rich layer that functions as a lubricating and shock-absorbing interface"; "The ventricularis, which faces the left
 *   ventricular outflow tract, is enriched in elastin fibres aligned radially"; "The collagen-rich fibrosa provides tensile
 *   stress, the elastin-rich ventricularis enables rapid recoil"; endothelial cells cover "both the aortic and ventricular
 *   surfaces"; interstitial cells "the predominant cellular component", quiescent, activated (myofibroblast-like, alpha-smooth
 *   muscle actin) and osteoblastic ("strongly implicated in the pathogenesis of calcific aortic valve disease"); "approximately
 *   3 billion cardiac cycles".
 *   Opris et al. 2024, An Update on Mitral Valve Aging, Life 14:950 (PMC11355775): the mitral leaflet "is generally avascular,
 *   and its nutrition is achieved by diffusion"; "From the atrial to the ventricular surface of the valve, it is composed of the
 *   atrialis/auricularis, spongiosa, fibrosa, and ultimately, the ventricularis"; "The atrialis is composed predominantly of
 *   elastic fibers".
 *   Shar et al. 2025, Front Cardiovasc Med (PMC12660303), the regional thickness of a native human aortic leaflet in its Table 1: belly "0.18–0.58",
 *   coaptation zone "0.68–1.29", nodulus "2.06" mm.
 *   OpenStax A&P 2e 19.1 (https://openstax.org/books/anatomy-and-physiology-2e/pages/19-1-heart-anatomy): the endocardium
 *   "covers the heart valves"; the semilunar cusps are "pocket-like folds of endocardium reinforced with additional connective
 *   tissue"; "the blood presses against these cusps and seals the openings". 19.3 (pages/19-3-cardiac-cycle): ventricular
 *   systole "lasting a total of 270 ms", diastole "approximately 430 ms".
 *   Merck Manual Professional, Aortic Stenosis and Mitral Valve Prolapse (https://www.merckmanuals.com/professional/
 *   cardiovascular-disorders/valvular-disorders/...): aortic sclerosis "seen in 25 to 45% of adults over age 65"; bicuspid
 *   valve "0.5 to 2% of people"; the commonest cause a bicuspid valve under 70 and aortic sclerosis in older patients, rheumatic
 *   fever in "medically underserved countries"; the triad "syncope, angina, and exertional dyspnea"; severe AS "valve area
 *   < 1.0 cm2"; in myxomatous degeneration "the fibrous collagen layer of the valve thins and mucoid (myxomatous) material
 *   accumulates"; MVP "prevalence is 2.4%"; "a crisp mid-systolic click". Abd Rani et al. 2026, J Clin Med (PMC13513480): rheumatic injury
 *   "produces leaflet thickening, commissural fusion, chordal shortening, fibrosis, and varying degrees of calcification".
 *   Merck, Rheumatic Fever (.../pediatrics/miscellaneous-bacterial-infections-in-infants-and-children/rheumatic-fever): "a
 *   nonsuppurative, acute inflammatory complication of group A streptococcal pharyngeal infection"; "mimicry by GAS antigens";
 *   chronic rheumatic heart disease most often mitral stenosis and aortic regurgitation; penicillin to eradicate and prevent.
 *   Merck, Mitral Stenosis: "signs include an opening snap and a diastolic murmur".
 */
const C = {
  /** metres of the scene per micrometre: 500 times life size */
  U: 5e-4,
  /** the cusp's thickness here, µm. measured: a native human aortic leaflet is 0.18 to 0.58 mm thick in its belly (the thickness table used by PMC12660303); 400 µm is drawn, inside the range */
  THICK: 400, BELLY_MM: [0.18, 0.58] as [number, number],
  /** the share of the thickness each layer takes, fibrosa, spongiosa, ventricularis. Drawn: the sources opened name the layers but give no shares */
  SHARES_DRAWN: [0.45, 0.3, 0.25] as [number, number, number],
  /** an endothelial cell's thickness, µm. Drawn 3 µm (in life about 1 µm or less over most of the cell, more at its nucleus) so that it shows */
  ENDO_DRAWN: 3,
  /** a collagen bundle of the fibrosa, and an elastic fibre of the ventricularis, across (µm). Drawn */
  BUNDLE_DRAWN: 20, ELASTIN_DRAWN: 2.4,
  /** a valvular interstitial cell, long and thin, µm. Drawn: fibroblast-like, no size was taken from a source */
  VIC_DRAWN: [26, 3.5, 6] as [number, number, number],
  /** the block: from the base towards the free edge (radial), and the depth of the slice (circumferential), µm. Drawn */
  BLOCK_DRAWN: [700, 220] as [number, number],
  /** a beat, its ventricular systole, its diastole (ms). systole from S1 to S2 as in the body's heartbeat (heartbeat.ts V_SYSTOLE): measured 315 ± 45 ms at 71 a minute by phonocardiography (Bombardini et al. 2008, Cardiovasc Ultrasound 6:15, table 3; https://pmc.ncbi.nlm.nih.gov/articles/PMC2365937/); diastole, S2 to the next S1, the rest of the 800 ms beat of 75 a minute. OpenStax 19.3's 270 ms is not used, as in the heartbeat, because it would put S2 before the T wave's peak */
  BEAT_MS: 800, SYSTOLE_MS: 315, DIASTOLE_MS: 485,
  /** prevalences. measured: aortic sclerosis "25 to 45% of adults over age 65"; bicuspid aortic valve "0.5 to 2% of people"; MVP "2.4%" (Merck, Aortic Stenosis; Mitral Valve Prolapse) */
  SCLEROSIS_PCT: [25, 45] as [number, number], BICUSPID_PCT: [0.5, 2] as [number, number], MVP_PCT: 2.4,
  /** severe aortic stenosis: valve area below 1.0 cm², peak jet above 4 m/s, mean gradient above 40 mm Hg. measured: Merck, Aortic Stenosis */
  SEVERE_AREA: 1.0, SEVERE_JET: 4, SEVERE_GRADIENT: 40,
  /** how many cycles a valve makes in a life. measured: "approximately 3 billion cardiac cycles" (PMC13730599) */
  CYCLES: 3e9,
};

const T = C.THICK, [FS, SS] = C.SHARES_DRAWN, Y_TOP = T / 2, Y_F = T / 2 - FS * T, Y_S = Y_F - SS * T, Y_BOT = -T / 2;

function valve() {
  const { U } = C, rand = rng(5501), [W, D2] = C.BLOCK_DRAWN, D = D2 / 2, x0 = -W / 2, e = C.ENDO_DRAWN;
  // the layers as slabs; the aortic endothelium is cut back to the half of the slice behind, so the fibrosa shows from above
  const fibrosa = box(x0, Y_F, -D, x0 + W, Y_TOP, D - 12), spongiosa = box(x0, Y_S, -D, x0 + W, Y_F, D - 12), ventric = box(x0, Y_BOT, -D, x0 + W, Y_S, D - 12);   // cut back from the front face, so the fibres and cells show
  const cobble = (y: number, z0: number, z1: number) => {
    const out: THREE.BufferGeometry[] = [];
    for (let x = x0 + 12; x < x0 + W; x += 24) for (let z = z0 + 10; z < z1; z += 20) out.push(blob(11.5, e / 2, 9.5, x + (rand() - 0.5) * 4, y, z + (rand() - 0.5) * 3, 8));
    return merge(out);
  };
  const endoA = cobble(Y_TOP + e / 2, -D, 0), endoV = cobble(Y_BOT - e / 2, -D, D);
  // the fibrosa: thick collagen bundles running circumferentially (along the slice, in z), gently crimped
  const coll: THREE.BufferGeometry[] = [];
  for (let y = Y_F + C.BUNDLE_DRAWN; y < Y_TOP - C.BUNDLE_DRAWN / 2; y += C.BUNDLE_DRAWN * 1.15) for (let x = x0 + 10; x < x0 + W - 6; x += C.BUNDLE_DRAWN * 1.2) {
    const pts: THREE.Vector3[] = [], ph = rand() * 6;
    for (let z = -D; z <= D + 0.1; z += D2 / 4) pts.push(V(x + Math.sin(z * 0.06 + ph) * 3, y + (rand() - 0.5) * 2, z));
    coll.push(tube(pts, C.BUNDLE_DRAWN / 2 * (0.8 + 0.25 * rand()), 5, 2));
  }
  // the ventricularis: elastic fibres running radially (along x), wavy
  const el: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) for (let j = 0; j < 4; j++) {
    const y = Y_BOT + 8 + k * ((Y_S - Y_BOT - 16) / 8), z = D - 2 - j * 3.2 - rand() * 1.5, ph = rand() * 6, pts: THREE.Vector3[] = [];
    for (let x = x0; x <= x0 + W + 0.1; x += 35) pts.push(V(x, y + Math.sin(x * 0.05 + ph) * 3, z));
    el.push(tube(pts, C.ELASTIN_DRAWN / 2, 4, 2));
  }
  // the spongiosa: a loose, pale proteoglycan gel, with a few fine fibres
  const fine: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 24; i++) { const a = V(x0 + rand() * W, Y_S + 8 + rand() * (Y_F - Y_S - 16), D - 2 - rand() * 9), d = V(rand() - 0.5, (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.3).normalize(); fine.push(tube([a, a.clone().addScaledVector(d, 40).add(V(0, 6, 0)), a.clone().addScaledVector(d, 80)], 0.8, 4, 3)); }
  // interstitial cells in all three layers, lying along the fibres; none crosses into the endothelium, and no vessel enters
  const vics: THREE.BufferGeometry[] = [], [vl, vh, vw] = C.VIC_DRAWN;
  for (let i = 0; i < 46; i++) {
    const y = Y_BOT + 12 + rand() * (T - 24), x = x0 + 20 + rand() * (W - 40), z = D - 3 - rand() * 8;
    const g = blob(vl / 2, vh / 2, vw / 2, 0, 0, 0, 10);
    if (y > Y_F) g.rotateY(Math.PI / 2);                               // in the fibrosa they lie along the circumferential bundles
    vics.push(g.translate(x, y, z));
  }
  // ---- disease, built in place and shown by the motion (hidden at rest)
  const calc: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 18; i++) { const r = 14 + rand() * 26; calc.push(blob(r * (1 + rand() * 0.6), r * 0.8, r, x0 + 120 + rand() * (W - 220), Y_TOP - 30 - rand() * (FS * T * 0.55), D - r * 0.7 - rand() * 30, 12)); }
  const osteo: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) osteo.push(blob(8, 6, 7, x0 + 110 + rand() * (W - 200), Y_TOP - 20 - rand() * (FS * T * 0.6), D - 1, 10));
  const scarT = 110, scar = merge([box(x0, Y_TOP, -D, x0 + W, Y_TOP + scarT, D), box(x0, Y_BOT - scarT, -D, x0 + W, Y_BOT, D)]);
  const scarFib: THREE.BufferGeometry[] = [];
  for (const [ya, yb] of [[Y_TOP + 6, Y_TOP + scarT - 6], [Y_BOT - scarT + 6, Y_BOT - 6]]) for (let i = 0; i < 18; i++) { const y = ya + rand() * (yb - ya), pts: THREE.Vector3[] = []; for (let x = x0; x <= x0 + W + 0.1; x += 35) pts.push(V(x, y + (rand() - 0.5) * 10, D + 0.5)); scarFib.push(tube(pts, 3 + rand() * 2, 5, 2)); }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = D) => new THREE.Vector3(x * U, y * U + lift, z * U);
  const um = (v: number) => `${Math.round(v)} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-va-endoa', name: 'Endothelium (aortic face)', kind: `one layer of flat cells · drawn ${e} µm`, cls: 'organ', color: [0.62, 0.5, 0.52], geometry: fin(endoA), label: at(-180, Y_TOP + e, -D / 2),
      clue: 'The single layer of flat cells covering the face of the cusp that the back-pressure of the great artery presses on when the valve shuts.',
      description: 'Valvular endothelial cells: one layer of flat cells covering the whole cusp, continuous with the endocardium and the lining of the aorta. They keep the surface from clotting and signal to the interstitial cells beneath, sensing the flow. The flow on the aortic face, in the sinus behind the cusp, is slow and swirling: calcification begins on this side. Where the endothelium is damaged, platelets and fibrin stick, and bacteria in the blood can settle: infective endocarditis. Drawn on the back half of the slice only, so that the fibrosa beneath shows.' },
    { id: 'micro-va-fib', name: 'Fibrosa', kind: `collagen, toward the aorta · ${um(FS * T)} here`, cls: 'organ', color: [0.55, 0.45, 0.32], geometry: fin(merge([fibrosa, ...coll])), label: at(150, Y_TOP - FS * T * 0.3, D / 2),
      clue: 'The strong layer of the cusp, packed with collagen bundles running round the valve; it takes the load when the valve is shut against the back-pressure.',
      description: `The thickest, strongest layer: dense bundles of type I and III collagen running circumferentially (round the valve, from one commissure to the other), crimped when the valve is open and straightened under load. In a semilunar valve it lies on the arterial side (the aortic face here); in the mitral and tricuspid it lies toward the ventricle. Either way it is on the side that bears the pressure when the valve is shut, and it carries that load to the annulus of the fibrous skeleton of the heart. Calcific nodules of aortic stenosis form in it.` },
    { id: 'micro-va-spo', name: 'Spongiosa', kind: `proteoglycans · ${um(SS * T)} here`, cls: 'organ', color: [0.5, 0.6, 0.66], geometry: fin(merge([spongiosa, ...fine])), label: at(-120, (Y_F + Y_S) / 2),
      clue: 'The soft middle layer of the cusp, a water-holding gel of proteoglycans that cushions it and lets the outer layers slide on each other as it bends.',
      description: 'A loose middle layer rich in proteoglycans and glycosaminoglycans (hyaluronan, chondroitin sulphate), which hold water. It cushions the cusp and lets the fibrosa and the ventricularis shear past each other as it bends and flexes, absorbing shock. In myxomatous degeneration it swells with this mucoid material and the fibrosa thins: the leaflet becomes thick, floppy and stretchy.' },
    { id: 'micro-va-ven', name: 'Ventricularis', kind: `elastic fibres, toward the ventricle · ${um((1 - FS - SS) * T)} here`, cls: 'organ', color: [0.46, 0.32, 0.44], geometry: fin(ventric), label: at(-250, (Y_S + Y_BOT) / 2),
      clue: 'The layer of the cusp facing the blood that flows through, rich in a rubbery protein whose fibres run from base to free edge: it stretches when the valve is shut and recoils when it opens.',
      description: 'The layer facing the inflow, the left ventricular outflow tract in the aortic valve: collagen with many elastic fibres running radially (from the base of the cusp toward its free edge). It stretches when the closed cusp is loaded and recoils when the valve opens, shrinking the cusp so that it folds out of the way. In the mitral and tricuspid valves the elastic layer on the inflow side is the atrialis, on the atrial face; their fibrosa lies toward the ventricle. The rule: elastic layer on the inflow side, fibrosa on the outflow side.' },
    { id: 'micro-va-el', name: 'Elastic fibres', kind: `elastin, radial · drawn ${C.ELASTIN_DRAWN} µm`, cls: 'organ', color: [0.2, 0.06, 0.2], geometry: fin(merge(el)), label: at(250, Y_BOT + 30),
      description: 'Fibres of elastin on a scaffold of fibrillin microfibrils, running radially in the ventricularis. They let the cusp stretch under load and spring back. Drawn dark, as an elastin stain shows them; their number and thickness are drawn.' },
    { id: 'micro-va-vic', name: 'Valvular interstitial cells', kind: 'fibroblast-like · drawn', cls: 'organ', color: [0.62, 0.3, 0.2], geometry: fin(merge(vics)), label: at(-40, Y_S + 30),
      clue: 'The resident cells of the cusp, between its fibres; they keep up the matrix over billions of beats, and turned bone-like they lay down the calcium of a narrowed valve.',
      description: `The commonest cells of the valve, fibroblast-like, spread through all three layers. Quiescent, they slowly renew the matrix over about ${C.CYCLES / 1e9} billion heartbeats in a life. Under stress or injury they become activated (myofibroblast-like, with alpha-smooth muscle actin) and remodel it; under some stimuli they turn osteoblast-like and lay down bone matrix: the calcific nodules of aortic stenosis. Most come from endocardial cells that moved into the endocardial cushions in the embryo (some from the neural crest and the epicardium).` },
    { id: 'micro-va-endov', name: 'Endothelium (ventricular face)', kind: `the same flat cells · drawn ${e} µm`, cls: 'organ', color: [0.6, 0.48, 0.5], geometry: fin(endoV), label: at(100, Y_BOT - e),
      clue: 'The single layer of flat cells on the face of the cusp along which the blood rushes out of the ventricle when the valve opens.',
      description: 'The endothelium of the ventricular (inflow) face, along which blood rushes at high speed when the valve is open. There are no blood vessels in a normal cusp: it is thin enough to be fed by diffusion from the blood on both faces. Vessels grow into it only when it is diseased, thickened and inflamed (in rheumatic valves).' },
    // disease
    { id: 'micro-va-calc', name: 'Calcific nodules (aortic stenosis)', kind: 'calcium in the fibrosa · drawn', cls: 'bone', color: [0.66, 0.66, 0.62], geometry: fin(merge(calc)), label: at(0, Y_TOP - 40),
      clue: 'Hard lumps of mineral that build up on the aortic side of the cusps with age, stiffening them so the valve no longer opens fully.',
      description: `Aortic sclerosis, calcium on the cusps, is found in ${C.SCLEROSIS_PCT[0]} to ${C.SCLEROSIS_PCT[1]} % of adults over 65; it begins with lipid and inflammation, like atherosclerosis but not the same, and interstitial cells turned osteoblast-like lay down calcium nodules in the fibrosa, from the aortic side. Risk factors: age, hypertension, smoking, high cholesterol, lipoprotein(a), a bicuspid valve (${C.BICUSPID_PCT[0]} to ${C.BICUSPID_PCT[1]} % of people, the commonest cause under 70). The stiff cusps open less: aortic stenosis, severe when the valve area is below ${C.SEVERE_AREA} cm² (jet above ${C.SEVERE_JET} m/s, mean gradient above ${C.SEVERE_GRADIENT} mm Hg). Sizes and places drawn.` },
    { id: 'micro-va-ost', name: 'Bone-forming interstitial cells', kind: 'osteoblast-like · drawn', cls: 'organ', color: [0.6, 0.5, 0.25], geometry: fin(merge(osteo)), label: at(150, Y_TOP - 20),
      description: 'Interstitial cells that have taken on the character of osteoblasts (they no longer make alpha-smooth muscle actin) and lay down bone matrix in the cusp; mature lamellar bone can form. A regulated process, unlike the passive calcification of dead tissue.' },
    { id: 'micro-va-rheu', name: 'Rheumatic thickening', kind: 'dense scar over both faces · drawn', cls: 'fascia', color: [0.5, 0.38, 0.36], geometry: fin(merge([scar, ...scarFib])), label: at(-200, Y_TOP + 60),
      clue: 'Years after a throat infection, an immune attack on the heart leaves its valves thickened and scarred, the cusps fused at their edges: mostly the mitral.',
      description: 'Rheumatic heart disease follows rheumatic fever, an inflammatory complication of group A streptococcal pharyngitis in which the immune response to the bacterium also attacks the heart (molecular mimicry). Over years the cusps thicken and scar (fibrosis), their edges fuse at the commissures, the chordae shorten and thicken, and calcium may follow: mitral stenosis, often with regurgitation; the aortic valve next. It is still the commonest cause of valve disease in medically underserved countries. How thick it is drawn, and its even spread, are drawn.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the endothelium (drawn three times thicker) and the fibres (drawn). A block ${W} µm from the base of an aortic cusp toward its free edge, ${D2} µm deep around the valve, and ${T} µm thick (a native aortic leaflet is ${C.BELLY_MM[0]} to ${C.BELLY_MM[1]} mm thick in its belly, thicker at its line of closure and at the nodule in the middle of its free edge).`,
    'The shares of the three layers are drawn; the sources name the layers and their fibres but give no shares. In the mitral and tricuspid valves the order seen from the atrium and ventricle is the other way round, but from the flow\'s point of view it is the same: an elastic atrialis on the atrial (inflow) face, then spongiosa, then fibrosa toward the ventricle, with a thin ventricularis.',
    'Simplified: the cusp is drawn flat, not curved; the endothelial cells are drawn as an even pavement; the motion stretches the whole block, not each fibre. The three diseases are built in place and shown by the motion in turn: their shapes and extent are drawn.',
  ];
  return { parts, facts };
}

/**
 * One beat, then three diseases. A diagram: the order is right; how far the cusp is drawn stretching is chosen, and the
 * diseases are still pictures, not their course.
 */
const BEAT = {
  /** how much the cusp is drawn stretching radially, and thinning, when the closed valve is loaded. Drawn */
  STRETCH_DRAWN: 0.14, THIN_DRAWN: 0.12,
  /** the seconds the sequence plays in, and the share of it the beat takes. Chosen */
  SHOWN: 36, BEAT_SHARE: 0.3,
  /** where each disease is shown from (share of the sequence). Chosen */
  CALC_AT: 0.34, RHEU_AT: 0.58, MYXO_AT: 0.78,
  /** how much the spongiosa is drawn swelling in myxomatous degeneration. Drawn */
  MYXO_SWELL_DRAWN: 2.4,
};
function beating(): Motion {
  const B = BEAT, b = B.BEAT_SHARE, [W, D2] = C.BLOCK_DRAWN, x0 = -W / 2, D = D2 / 2;
  // the beat, squeezed into its share: shut at first (isovolumic contraction), open through ejection, shut (S2) for diastole
  const f = (ms: number) => (ms / C.BEAT_MS) * b, opens = f(50), shuts = f(C.SYSTOLE_MS);
  const st = B.STRETCH_DRAWN, th = B.THIN_DRAWN, loaded: Vec3 = [1 + st, 1 - th, 1], open: Vec3 = [1, 1, 1];
  // one keys track for each layer (a part takes one): shut and loaded, open and recoiled, shut and loaded again; then at rest
  // for the diseases; in myxomatous degeneration the spongiosa swells and the layers on either side are pushed apart. All
  // scaled about one point, so the layers stay stacked
  const m = B.MYXO_AT, sw = (B.MYXO_SWELL_DRAWN - 1) * SS * T, mid = (Y_F + Y_S) / 2, pink: Vec3 = [0.4, 0.55, 0.85];
  const layer = (part: string, dy: number, swell = false): Track => {
    const X: Vec3 = swell ? [1, B.MYXO_SWELL_DRAWN, 1] : open, P: Vec3 = [0, dy, 0], Z: Vec3 = [0, 0, 0], c = swell ? { color: pink } : {};
    return { kind: 'keys', part, pivot: [x0, mid, 0], keys: [
      { at: 0, scale: loaded, pos: Z, ...c, ...(swell ? { tint: 0 } : {}) }, { at: opens, scale: loaded }, { at: opens + f(40), scale: open }, { at: shuts - f(30), scale: open }, { at: shuts + f(20), scale: loaded },
      { at: b, scale: loaded }, { at: b + 0.02, scale: open }, { at: m, scale: open, pos: Z, ...(swell ? { tint: 0 } : {}) },
      { at: m + 0.04, scale: X, pos: P, ...(swell ? { tint: 0.55 } : {}) }, { at: 0.985, scale: X, pos: P, ...(swell ? { tint: 0.55 } : {}) }, { at: 1, scale: loaded, pos: Z, ...(swell ? { tint: 0 } : {}) }] };
  };
  const on = (part: string, from: number, to: number): Track => ({ kind: 'keys', part, keys: [{ at: 0, show: false, ease: 'step' }, { at: from, show: true, ease: 'step' }, ...(to < 1 ? [{ at: to, show: false, ease: 'step' as const }] : [])] });
  const jet: Vec3[][] = [0, 1, 2, 3].map((k) => [[x0 - 40, Y_BOT - 14 - k * 12, D - 20 - k * 40], [x0 + W + 40, Y_BOT - 14 - k * 12, D - 20 - k * 40]]);
  return {
    kind: 'schematic', seconds: 60 * 365.25 * 86400, shown: B.SHOWN, loop: true, uneven: true, span: 'One heartbeat, then three diseases of the valve',
    scale: `Not to one time scale: the beat (${C.BEAT_MS} ms in life, at 75 a minute) plays over about ${Math.round(b * B.SHOWN)} s, about ${Math.round((b * B.SHOWN * 1000) / C.BEAT_MS)} times slower than life; each disease develops over years to decades and is shown as a still state.`,
    units: { per: C.U, origin: [0, 1.2, 0] },
    note: `A diagram of an aortic cusp through one beat: shut and loaded by the pressure in the aorta, its ventricularis stretched; open during ejection, its elastic fibres recoiling, with blood rushing past its ventricular face; shut again at the second heart sound. The block is drawn stretching ${Math.round(st * 100)} % from base to edge and thinning ${Math.round(th * 100)} % when loaded: chosen, not measured. Then the same cusp with calcific aortic stenosis, rheumatic scarring and myxomatous degeneration (from Merck, Waqanivavalagi 2026 and Abd Rani et al. 2026); their shapes are drawn.`,
    phases: [
      { at: 0, name: 'Shut and loaded (isovolumic contraction)', look: ['Fibrosa'],
        text: 'Before the ventricle has overtaken the pressure in the aorta, the valve is still shut. Through diastole the aortic pressure has pressed on the arterial face, the fibrosa\'s collagen bundles drawn taut, carrying the load to the annulus, and the radial elastic fibres of the ventricularis stretched: the cusp at its largest and thinnest. Now the ventricle contracts and its rising pressure begins to take that load off.' },
      { at: opens, name: 'Open: ejection', look: ['Ventricularis', 'Elastic fibres'],
        text: `Once the ventricular pressure exceeds the aortic, the cusps are pushed open, and blood rushes out past the ventricular face (systole lasts about ${C.SYSTOLE_MS} ms of the ${C.BEAT_MS} ms beat). Freed of load, the elastic fibres of the ventricularis recoil: the cusp shrinks from base to edge and its collagen crimps, so it folds back toward the wall of the sinus, out of the stream. The spongiosa lets the two outer layers slide as it bends.` },
      { at: shuts, name: 'Shut again: the second heart sound', look: ['Endothelium (aortic face)'],
        text: `As the ventricle relaxes and its pressure falls below the aortic, blood swirling back into the sinuses behind the cusps fills them like pockets and slaps them shut: S2. The three cusps meet along their thickened lines of closure, and through the ${C.DIASTOLE_MS} ms of diastole the fibrosa holds the aortic pressure and the ventricularis is stretched again. No vessels: the cusp is fed by diffusion from the blood on both faces.` },
      { at: B.CALC_AT, name: 'Calcific aortic stenosis', look: ['Calcific nodules (aortic stenosis)', 'Bone-forming interstitial cells'],
        text: `With age (calcium on the cusps in ${C.SCLEROSIS_PCT[0]} to ${C.SCLEROSIS_PCT[1]} % of adults over 65) or on a bicuspid valve (the commonest cause under 70), lipid and inflammation begin it, and interstitial cells turned osteoblast-like lay down nodules of calcium in the fibrosa, from the aortic side. The cusps stiffen and open less: aortic stenosis, severe below ${C.SEVERE_AREA} cm². Signs: a crescendo-decrescendo ejection murmur, a slow-rising pulse (parvus et tardus); symptoms: angina, syncope, breathlessness on exertion. Treated by replacing the valve.` },
      { at: B.RHEU_AT, name: 'Rheumatic heart disease', look: ['Rheumatic thickening'],
        text: 'After untreated group A streptococcal pharyngitis, rheumatic fever: the immune response to the bacterium also attacks the heart (molecular mimicry). Repeated attacks leave the cusps thickened and scarred, their edges fused at the commissures and the chordae short and thick: above all the mitral valve, giving mitral stenosis (an opening snap and a diastolic murmur), and the aortic. Still the commonest cause of aortic stenosis in medically underserved countries; penicillin clears the throat infection and, given long-term, prevents further attacks.' },
      { at: B.MYXO_AT, name: 'Myxomatous degeneration: prolapse', look: ['Spongiosa'],
        text: `Mucoid (myxomatous) material floods the spongiosa and the fibrosa thins and fragments, so the leaflet becomes thick, rubbery and too stretchy, and its chordae long and thin: in the mitral valve it balloons back into the atrium in systole, mitral valve prolapse (about ${C.MVP_PCT} % of people; also with Marfan and Ehlers-Danlos syndromes). A mid-systolic click, then a late systolic murmur if it leaks; a chorda may rupture and the leaflet flail.` },
    ],
    tracks: [
      layer('Fibrosa', sw / 2), layer('Endothelium (aortic face)', sw / 2), layer('Spongiosa', 0, true), layer('Valvular interstitial cells', 0),
      layer('Ventricularis', -sw / 2), layer('Elastic fibres', -sw / 2), layer('Endothelium (ventricular face)', -sw / 2),
      { kind: 'flow', name: 'Blood leaving the ventricle (drawn)', paths: jet, count: 60, radius: 5, colors: [[0.7, 0.1, 0.1]], spread: 8, emit: [opens + f(10), shuts - f(40)], life: f(60) },
      on('Calcific nodules (aortic stenosis)', B.CALC_AT, B.RHEU_AT), on('Bone-forming interstitial cells', B.CALC_AT + 0.04, B.RHEU_AT),
      on('Rheumatic thickening', B.RHEU_AT, B.MYXO_AT),
    ],
  };
}

export const scene: MicroScene = {
  key: 'valve', title: 'Heart valve cusp', view: [0.3, 0.25, 1], study: ['circulatory'], organ: ['Heart'], build: valve, motion: beating(),
  names: ["Endothelium (aortic face)", "Fibrosa", "Spongiosa", "Ventricularis", "Elastic fibres", "Valvular interstitial cells", "Endothelium (ventricular face)", "Calcific nodules (aortic stenosis)", "Bone-forming interstitial cells", "Rheumatic thickening"],
  of: (o) => /^(aortic|mitral|pulmonary|tricuspid) valve$/i.test(o.name),
  blurb: 'A block cut through an aortic valve cusp: endothelium on both faces, the collagen fibrosa toward the aorta, the proteoglycan spongiosa, the elastic ventricularis toward the ventricle, interstitial cells, and no vessels. Its motion shuts, opens and shuts it in one beat (the elastic layer stretching and recoiling), then shows calcific aortic stenosis, rheumatic scarring and myxomatous degeneration.',
};
