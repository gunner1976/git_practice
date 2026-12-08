import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The wall of the urinary bladder, empty and full. In micrometres, then enlarged by one factor. "reference": the
 * usual value of histology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const B = {
  /** metres of the scene per micrometre: 900 times life size */
  U: 9e-4,
  /** thickness of the lining when the bladder is empty. measured: 82 um (sd 10) by histology of human bladder (Wang, Xu and Boppart 2017, J Biomed Opt; https://pmc.ncbi.nlm.nih.gov/articles/PMC5741100/); 85 um on textbook pictures (PLoS One, PMC12180641) */
  LINING_EMPTY: 85,
  /** thickness of the lining when the bladder is full. reference: 2-3 layers of cells, about 30 um, the textbook account; pig and mouse linings of 31-43 um have been measured without the filling being stated, and the one measurement in living people (by optical coherence tomography, the bladder filled for cystoscopy) gave 89 um, no thinner than empty (Wang, Xu and Boppart 2017, J Biomed Opt, PMC5741100) */
  LINING_FULL: 32,
  /** an umbrella cell: across and tall, relaxed. measured: Umbrella cells between 25 and 250 um in diameter; up to about 150 um diameter in distended bladders (Khandelwal, Abraham & Apodaca 2009, Am J Physiol Renal 297:F1477 (PMC2801337); Dalghi et al. 2020, Physiol Rev (PMC7717127); https://pmc.ncbi.nlm.nih.gov/articles/PMC2801337/) */
  UMBRELLA: [42, 22] as [number, number],
  /** intermediate and basal cells. measured: Intermediate cells about 10-15 um diameter (Khandelwal) or about 20 um (Dalghi); basal cells about 10 um diameter; up to five intermediate strata in humans (Khandelwal, Abraham & Apodaca 2009, Am J Physiol Renal (PMC2801337); Dalghi et al. 2020, Physiol Rev (PMC7717127); https://pmc.ncbi.nlm.nih.gov/articles/PMC2801337/) */
  MIDDLE: 15, BASAL: 10,
  /** connective tissue under the lining. measured: typically about 400 um, with a lining of 50 um and a muscle coat of 1.6 mm (Lurie et al. 2014, J Biomed Opt, typical values; https://pmc.ncbi.nlm.nih.gov/articles/PMC3951584/) */
  LAMINA: 400,
  /** a bundle of the muscle coat as drawn: far too thin. Real fascicles of the human detrusor are about 300 um across, gathered into bundles up to a few millimetres (Miftahof and Cyron, The Brain-Bladder Axis in Tissue Growth and Remodelling, ch. 1; DeLancey and Gosling, ICS anatomy chapter), wider than this whole block */
  BUNDLE_DRAWN: 44,
  /** capillary. measured: The diameter of a capillary lumen ranges from 5-10 micrometers (OpenStax Anatomy & Physiology 2e sec 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
};

function bladder() {
  const { U } = B, rand = rng(107), D = 50;
  const umb: THREE.BufferGeometry[] = [], mid: THREE.BufferGeometry[] = [], bas: THREE.BufferGeometry[] = [], lam: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], mus: THREE.BufferGeometry[] = [];
  const pts: Record<string, THREE.Vector3> = {};
  // the same number of cells in each block: on the right they are stretched sideways and flattened
  const block = (x0: number, width: number, thick: number, tag: string) => {
    const s = width / 160, uw = B.UMBRELLA[0] * s, uh = Math.min(B.UMBRELLA[1], thick * 0.34), layers = thick > 60 ? 4 : 1;
    for (let i = 0; i < 4; i++) for (let j = -1; j <= 1; j += 2) { const p = V(x0 + (i + 0.5) * uw * 0.95, thick - uh * 0.5, j * D * 0.48); umb.push(blob(uw / 2, uh / 2 + 1, D * 0.5, p.x, p.y, p.z, 12)); if (j > 0 && i === 1) pts['umb' + tag] = p.clone().add(V(0, 0, D * 0.5)); }
    for (let l = 0; l < layers; l++) for (let i = 0; i < 10; i++) for (let k = 0; k < 4; k++) { const p = V(x0 + (i + 0.5 + (l % 2) * 0.4) * width / 10.5, B.BASAL + 6 + (l + 0.5) * ((thick - uh - B.BASAL - 4) / layers), -D + 12 + k * (2 * D - 24) / 3 + (rand() - 0.5) * 4); mid.push(blob((B.MIDDLE / 2) * s * (layers > 1 ? 1 : 1.25), layers > 1 ? B.MIDDLE / 2 + 1 : 4.5, B.MIDDLE / 2, p.x, p.y, p.z, 8)); if (k === 3 && i === 6 && l === 0) pts['mid' + tag] = p.clone().add(V(0, 0, B.MIDDLE / 2)); }
    for (let i = 0; i < 14; i++) for (let k = 0; k < 5; k++) { const p = V(x0 + (i + 0.5) * width / 14, B.BASAL * (layers > 1 ? 0.5 : 0.3) + 1, -D + 8 + k * (2 * D - 16) / 4); bas.push(blob((B.BASAL / 2) * s, layers > 1 ? B.BASAL / 2 : 3, B.BASAL / 2, p.x, p.y, p.z, 6)); if (k === 4 && i === 10) pts['bas' + tag] = p.clone().add(V(0, 0, B.BASAL / 2)); }
    const lt = layers > 1 ? B.LAMINA : B.LAMINA * 0.55, mt = layers > 1 ? B.BUNDLE_DRAWN : B.BUNDLE_DRAWN * 0.6;
    lam.push(box(x0, -lt, -D, x0 + width, -1, D));
    caps.push(tube([V(x0, -lt * 0.4, D + 1), V(x0 + width * 0.3, -lt * 0.55, D + 1), V(x0 + width * 0.7, -lt * 0.35, D + 1), V(x0 + width, -lt * 0.5, D + 1)], B.CAP / 2, 6, 4));
    for (let i = 0; i < 3; i++) mus.push(new THREE.CylinderGeometry(mt / 2, mt / 2, width, 12).rotateZ(Math.PI / 2).scale(1, 1, 1).translate(x0 + width / 2, -lt - mt * 0.55, -D + (i + 0.5) * (2 * D / 3)));
    for (let i = 0; i < Math.round(width / (mt * 1.1)); i++) mus.push(new THREE.CylinderGeometry(mt / 2, mt / 2, 2 * D, 12).rotateX(Math.PI / 2).translate(x0 + (i + 0.5) * mt * 1.1, -lt - mt * 1.65, 0));
    pts['lam' + tag] = V(x0 + width * 0.2, -lt * 0.5, D); pts['mus' + tag] = V(x0 + width * 0.5, -lt - mt * 0.55, D); pts['cap' + tag] = V(x0 + width * 0.7, -lt * 0.35, D + 1 + B.CAP / 2);
  };
  block(-330, 160, B.LINING_EMPTY, 'A'); block(-90, 420, B.LINING_FULL, 'B');

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, 30, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, (v.y + 30) * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-bl-umbrella', name: 'Umbrella cells', kind: `${um(B.UMBRELLA[0])} across when relaxed`, cls: 'organ', color: [0.4, 0.55, 0.7], geometry: fin(merge(umb)), label: at(pts.umbA),
      clue: 'Large dome-shaped cells forming the surface, each covering several of the cells beneath. Their thick, plated membrane and tight junctions keep urine from leaking back into the body.',
      description: 'The surface cells of the lining: large, often with two nuclei, each covering several cells below like an umbrella. Their outer membrane is armoured with plaques of protein (uroplakins) and they are joined by tight junctions: the most watertight barrier in the body. Urine can be far more concentrated than blood, and stays so. When the bladder fills they flatten and add stored membrane to their surface.' },
    { id: 'micro-bl-middle', name: 'Intermediate cells', kind: `${um(B.MIDDLE)}`, cls: 'organ', color: [0.7, 0.45, 0.45], geometry: fin(merge(mid)), label: at(pts.midA),
      clue: 'The pear-shaped cells of the middle layers. When the organ fills they slide over each other, so that five or six layers become two or three.',
      description: 'Pear-shaped cells in several layers. As the bladder fills they slide past each other and flatten, so the lining thins from five to seven layers to two or three without tearing: hence "transitional" epithelium (urothelium), found only in the urinary tract, from the renal pelvis to the urethra.' },
    { id: 'micro-bl-basal', name: 'Basal cells', kind: `${um(B.BASAL)} · stem cells`, cls: 'organ', color: [0.8, 0.62, 0.25], geometry: fin(merge(bas)), label: at(pts.basA),
      clue: 'Small cells in a single row on the basement membrane, which renew the layers above.',
      description: 'A row of small cells on the basement membrane: the stem cells of the lining. The lining turns over slowly (months), unlike the gut\'s.' },
    { id: 'micro-bl-lamina', name: 'Lamina propria', kind: 'connective tissue', cls: 'organ', color: [0.55, 0.42, 0.42], geometry: fin(merge(lam)), label: at(pts.lamA),
      description: 'Connective tissue under the lining, with blood vessels and nerve endings that sense stretch. In the empty bladder it is thrown into folds, which flatten as the bladder fills.' },
    { id: 'micro-bl-cap', name: 'Capillaries', kind: `${um(B.CAP)} across`, cls: 'artery', color: [0.75, 0.14, 0.12], geometry: fin(merge(caps)), label: at(pts.capB),
      description: 'The blood supply of the wall, in the connective tissue. The lining itself has none.' },
    { id: 'micro-bl-muscle', name: 'Detrusor muscle', kind: 'bundles drawn far too thin: really 0.3 mm and more', cls: 'muscle', color: [0.6, 0.22, 0.2], geometry: fin(merge(mus)), label: at(pts.musB),
      clue: 'The contractile coat of the wall, its bundles running in several directions. Parasympathetic nerves make it contract to empty the organ; it relaxes while the organ fills.',
      description: 'The muscle coat: bundles of smooth muscle running in several directions. Stretch receptors signal fullness (a first urge at about 150 mL, pressing by 300 to 400 mL); the micturition reflex, through the sacral cord, makes the detrusor contract (parasympathetic, acetylcholine) and the internal sphincter of smooth muscle relax. The external sphincter is skeletal muscle and voluntary (pudendal nerve): control is learned. While filling, sympathetic fibres relax the detrusor and tighten the internal sphincter.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. Left, the wall of an empty bladder: lining ${B.LINING_EMPTY} µm thick. Right, the same piece when the bladder is full: stretched ${(420 / 160).toFixed(1)} times as wide, lining ${B.LINING_FULL} µm.`,
    'The same cells are drawn in both: on the right the middle layers have slid into fewer layers and every cell is flattened. The bladder holds 400 to 600 mL. The thinning of the lining is the textbook account; the one measurement found in living people, with the bladder filled for an examination, did not show it.',
    'Simplified: cells are rounded blobs; the muscle coat is drawn as two layers of bundles and is in life several millimetres thick. Not to scale: its bundles are drawn far too thin (real ones are 0.3 mm across and more).',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'bladder', title: 'Bladder wall, empty and full', view: [0.2, 0.25, 1], study: ['excretory'], organ: ['Kidneys and bladder'], build: bladder,
  names: ["Umbrella cells", "Intermediate cells", "Basal cells", "Lamina propria", "Capillaries", "Detrusor muscle"],
  of: (o) => /bladder|^ureter|urethra/i.test(o.name),
  blurb: 'The lining of the bladder twice over: relaxed and many-layered when empty, and the same cells stretched thin when full, over the detrusor muscle.',
};
