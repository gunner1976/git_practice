import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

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
      description: 'The muscle coat: bundles of smooth muscle running in several directions. Stretch receptors signal fullness (a first urge at about 150 mL, pressing by 300 to 400 mL); the micturition reflex, relayed through the pontine micturition centre and out by the sacral cord (S2–S4), makes the detrusor contract (parasympathetic, acetylcholine) and the internal sphincter of smooth muscle relax. The external sphincter is skeletal muscle and voluntary (pudendal nerve): control is learned. While filling, sympathetic fibres relax the detrusor and tighten the internal sphincter.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. Left, the wall of an empty bladder: lining ${B.LINING_EMPTY} µm thick. Right, the same piece when the bladder is full: stretched ${(420 / 160).toFixed(1)} times as wide, lining ${B.LINING_FULL} µm.`,
    'The same cells are drawn in both: on the right the middle layers have slid into fewer layers and every cell is flattened. The bladder holds 400 to 600 mL. The thinning of the lining is the textbook account; the one measurement found in living people, with the bladder filled for an examination, did not show it.',
    // stress incontinence. measured (as statements): Merck Manual Professional, Urinary Incontinence in Adults (opened;
    // https://www.merckmanuals.com/professional/genitourinary-disorders/voiding-disorders/urinary-incontinence-in-adults);
    // Wikipedia, Pudendal nerve (https://en.wikipedia.org/wiki/Pudendal_nerve)
    'Stress urinary incontinence is a failure of the outlet, not of this wall: urine leaks when abdominal pressure rises suddenly (a cough, sneeze, laugh, bend or lift). In women it usually comes from weakness of the pelvic floor (the levator ani) or of the fascia under the urethra, after vaginal deliveries, pelvic surgery or with age: the junction of bladder and urethra descends, the bladder neck and urethra become hypermobile, and the pressure in the urethra falls below the bladder\'s (Merck). A long or difficult birth can also stretch and injure the pudendal nerve, which supplies the external urethral sphincter and the pelvic floor. In men it follows prostate surgery. Kegel exercises (the pelvic muscles squeezed for 10 s and relaxed for 10 s, 10 to 15 times, three times a day) are often effective (Merck). Urge incontinence, by contrast, is the detrusor contracting unbidden.',
    'Simplified: cells are rounded blobs; the muscle coat is drawn as two layers of bundles and is in life several millimetres thick. Not to scale: its bundles are drawn far too thin (real ones are 0.3 mm across and more).',
  ];
  return { parts, facts };
}

/**
 * Filling and emptying, as motion. The scene is built as two still blocks; here the left one (empty) is stretched to
 * the size of the right one (full) and let go again. A diagram: the two end states are the scene's own, built to the
 * sizes cited above; everything between them is drawn. The volumes in the text are from a source.
 */
const FILL = {
  /** what the bladder holds, mL. measured: "Volumes in adults can range from nearly zero to 500-600 mL" (OpenStax Anatomy and Physiology 2e, 25.2 Gross Anatomy of Urine Transport; https://openstax.org/books/anatomy-and-physiology-2e/pages/25-2-gross-anatomy-of-urine-transport) */
  CAPACITY: [500, 600] as [number, number],
  /** the volume at which the urge is first felt, and at which it can no longer be held, mL. measured: "When bladder volume reaches about 150 mL, an urge to void is sensed but is easily overridden"; incontinence as "bladder volume approaches 300 to 400 mL" (same section) */
  URGE: 150, LIMIT: [300, 400] as [number, number],
  /** urine made in a day, litres. measured: "The normal range is one to two liters per day" (OpenStax Anatomy and Physiology 2e, 25.1 Physical Characteristics of Urine; https://openstax.org/books/anatomy-and-physiology-2e/pages/25-1-physical-characteristics-of-urine). So 350 mL gathers in about 4 to 8 hours */
  DAILY: [1, 2] as [number, number],
  /** how long emptying takes, s. measured: "all mammals above 3 kg in weight empty their bladders over nearly constant duration of 21 ± 13 s", measured in animals (Zoo Atlanta and others), not in people (Yang, Pham, Choo and Hu 2014, PNAS 111:11932; https://doi.org/10.1073/pnas.1402289111; abstract read via Europe PMC and full text at https://pmc.ncbi.nlm.nih.gov/articles/PMC4143032/) */
  VOIDING: 21,
  /** the seconds it plays in */
  SHOWN: 20,
};
function filling(): Motion {
  const D = 50, x0 = -330, wide = 420 / 160, lam = B.LAMINA;
  const left: [Vec3, Vec3] = [[x0 - 8, -700, -D - 12], [x0 + 168, 200, D + 12]], right: [Vec3, Vec3] = [[-98, -700, -D - 12], [340, 200, D + 12]];
  // when it is empty, begins to fill, is full, begins to empty, is empty again
  const T = [0.08, 0.14, 0.62, 0.72, 0.9];
  /** the left block stretched: `sy` its thickness when full against empty, `rise` how far it is carried up by the thinning of what lies under it, `pivot` the level that stays */
  const stretch = (part: string, pivotY: number, sy: number, rise = 0): Track => ({ kind: 'keys', part, within: left, pivot: [x0, pivotY, 0], keys: [
    { at: 0, scale: 1, pos: [0, 0, 0] }, { at: T[1], scale: 1, pos: [0, 0, 0] }, { at: T[2], scale: [wide, sy, 1], pos: [240, rise, 0], ease: 'smooth' }, { at: T[3], scale: [wide, sy, 1], pos: [240, rise, 0] }, { at: T[4], scale: 1, pos: [0, 0, 0], ease: 'smooth' }] });
  const hide = (part: string): Track => ({ kind: 'keys', part, within: right, keys: [{ at: 0, show: true }, { at: T[0], show: false }, { at: 0.96, show: true }] });
  const lining = B.LINING_FULL / B.LINING_EMPTY, parts: [string, number, number, number][] = [
    ['Umbrella cells', 0, lining, 0], ['Intermediate cells', 0, lining, 0], ['Basal cells', 0, lining, 0],
    ['Lamina propria', 0, 0.55, 0], ['Capillaries', 0, 0.55, 0], ['Detrusor muscle', -lam, 0.6, lam * 0.45]];
  return {
    kind: 'schematic', seconds: 6 * 3600, shown: FILL.SHOWN, loop: true, uneven: true, span: 'One filling and emptying',
    units: { per: B.U, origin: [0, 1.2 + 30 * B.U, 0] },
    note: `The two blocks of this scene are still pictures of one piece of wall, empty and full, built to the measured thicknesses given with the scene. For the motion the right-hand block is put away and the left-hand one is stretched until it is the right-hand one's size (${wide.toFixed(1)} times as wide, the lining ${B.LINING_EMPTY} to ${B.LINING_FULL} µm thick) and then let go. Only those two end states come from sources: the stretching between them is drawn, each cell simply flattened where it stands, whereas in life the cells of the middle layers also slide past one another into fewer layers and the umbrella cells unfold stored membrane.`,
    scale: `Filling and emptying are not shown to one scale. At ${FILL.DAILY[0]} to ${FILL.DAILY[1]} litres of urine a day, the ${FILL.LIMIT[0]} to ${FILL.LIMIT[1]} mL of a full bladder take about 4 to 8 hours to gather; emptying takes well under a minute (about ${FILL.VOIDING} ± 13 s across mammals above 3 kg, measured in animals). Here filling is shown in about ${Math.round((T[2] - T[1]) * FILL.SHOWN)} seconds and emptying in about ${Math.round((T[4] - T[3]) * FILL.SHOWN)}.`,
    phases: [
      { at: 0, name: 'Empty: a thick, folded wall',
        text: `With the bladder empty the lining (transitional epithelium, or urothelium) is five or six cells deep and its top cells, the umbrella cells, are tall and domed. The detrusor muscle under it is relaxed. (The scene shows this state on the left and the full state on the right; from here on the left block alone is shown, stretching.)` },
      { at: T[1], name: 'Filling: the wall stretches and thins',
        text: `Urine arrives from the ureters in spurts. The wall gives way: the cells of the lining flatten and slide over one another until it is two or three cells deep, and the umbrella cells spread, adding membrane from stored vesicles, so the barrier to urine stays tight. Sympathetic nerves keep the detrusor relaxed and the internal sphincter shut, so pressure hardly rises as volume does.` },
      { at: 0.4, name: 'Stretch receptors signal',
        text: `At about ${FILL.URGE} mL stretch receptors in the wall begin to signal the sacral cord, and the urge is felt but is easily overridden. The cortex holds the reflex back and keeps the external sphincter (skeletal muscle, pudendal nerve) closed. As the volume nears ${FILL.LIMIT[0]} to ${FILL.LIMIT[1]} mL the urge becomes hard to resist; the bladder can hold ${FILL.CAPACITY[0]} to ${FILL.CAPACITY[1]} mL.` },
      { at: T[2], name: 'Full: the micturition reflex is let go',
        text: 'When voiding is allowed, parasympathetic fibres from the sacral cord make the detrusor contract and the internal sphincter relax, and the external sphincter is relaxed voluntarily. In an infant, or after the cord is cut off from the brain, the reflex runs by itself as soon as the bladder is stretched.' },
      { at: T[3], name: 'Emptying: the detrusor contracts',
        text: `The detrusor squeezes from all sides and the urine leaves through the urethra in well under a minute (mammals heavier than about 3 kg, measured in animals, take about ${FILL.VOIDING} ± 13 seconds). The wall shortens and thickens, and the lining is heaped up again into many layers of tall cells, taking its spare membrane back inside.` },
    ],
    tracks: [...parts.map(([part, pivotY, sy, rise]) => stretch(part, pivotY, sy, rise)), ...parts.map(([part]) => hide(part)),
      { kind: 'keys', part: 'Detrusor muscle', keys: [{ at: 0, color: [1, 0.45, 0.2], tint: 0 }, { at: T[2], color: [1, 0.45, 0.2], tint: 0 }, { at: T[3], color: [1, 0.45, 0.2], tint: 0.7 }, { at: T[4], color: [1, 0.45, 0.2], tint: 0.5 }, { at: 0.97, color: [1, 0.45, 0.2], tint: 0 }] }],
  };
}

export const scene: MicroScene = {
  key: 'bladder', title: 'Bladder wall, empty and full', view: [0.2, 0.25, 1], study: ['excretory'], organ: ['Kidneys and bladder'], build: bladder, motion: filling(),
  names: ["Umbrella cells", "Intermediate cells", "Basal cells", "Lamina propria", "Capillaries", "Detrusor muscle"],
  of: (o) => /bladder|^ureter|(?<!bulbo)urethra|^(major|minor) calyces$|^renal pelvis$/i.test(o.name),
  blurb: 'The lining of the bladder twice over: relaxed and many-layered when empty, and the same cells stretched thin when full, over the detrusor muscle.',
};
