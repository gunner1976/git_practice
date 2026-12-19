import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene, type Motion, type Vec3, type Track } from './kit.ts';
import { MICROVILLUS_UM } from './enterocyte.ts';

/**
 * The lining of the small intestine: villi and the crypts between them. In micrometres, then enlarged by one factor.
 * "reference": the usual value of histology texts (see the README for which were checked against a source).
 */
const I = {
  /** metres of the scene per micrometre: 250 times life size */
  U: 2.5e-4,
  /** villus: height and width. measured: villi 0.5-1 mm long; duodenal controls villus height 900 um (IQR 667-1112); jejunal villus 350-600 um high, 110-135 um in diameter (OpenStax Anatomy and Physiology 2e, section 23.5; Rostami et al. 2022, Nutrients (PMC9230100); Encyclopaedia Britannica: Absorption (snippet only); https://openstax.org/books/anatomy-and-physiology-2e/pages/23-5-the-small-and-large-intestines). Width 120 rests on a Britannica search snippet (110-135 um, page returned 403 when opened) */
  VILLUS: [800, 120] as [number, number],
  /** crypt: depth and width. measured: duodenal controls: crypt depth 222 um (IQR 158-294); another series 255 +/- 124 um (range 108-865) (Rostami et al. 2022, Nutrients (PMC9230100); Das et al. 2019, Intest Res (PMC6667359); https://pmc.ncbi.nlm.nih.gov/articles/PMC9230100/). The median, 222, is drawn: with the villus height above it the villus-to-crypt ratio is about 3.6 to 1 (the same source's controls, 900 and 222 um, give about 4 to 1; a shallow crypt under a tall villus is the normal mucosa, and the ratio falls as the villi blunt and the crypts deepen in coeliac disease). The width, 50, is drawn */
  CRYPT: [222, 50] as [number, number],
  /** the cells of the lining: tall columnar cells, and goblet cells across. measured: surface epithelium 35 +/- 1.9 um high in normal duodenal biopsies (Das et al. 2019, Intest Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC6667359/). The goblet cell, about 10 um, was not found in a source */
  ENTEROCYTE: 33, GOBLET: 10,
  /** an enteroendocrine cell drawn, across. A drawing choice, from no source: drawn smaller than a goblet cell so that the few of them show apart */
  ENDOCRINE_DRAWN: 7,
  /** lacteal, capillaries. measured: lacteals: lymphatic capillaries may reach 100 um in diameter; blood capillary lumen 5-10 um (Histology Guide (Sorenson and Brelje), EM 357 Lacteals; OpenStax A&P 2e section 20.1; https://histologyguide.com/EM-view/EM-357-lacteals/14-photo-1.html) */
  LACTEAL: 30, CAP: 8,
  /** microvilli (not drawn: a hundredth of the width of a line at this scale). measured: microvilli are much smaller (1 um) than villi; ~100 nm diameter by ~1-3 um length depending on region; up to 3000 per cell (OpenStax Anatomy and Physiology 2e, section 23.5; BioNumbers BNID 111734 citing Wheater's Functional Histology (snippet only); https://openstax.org/books/anatomy-and-physiology-2e/pages/23-5-the-small-and-large-intestines). The 0.1 um width and 3000-per-cell figures were seen only in search snippets (BioNumbers page timed out). OpenStax's 1 um, taken from the enterocyte scene so that the two agree */
  MICROVILLUS: MICROVILLUS_UM,
};

function villus() {
  const { U } = I, rand = rng(19), H = I.VILLUS[0], W = I.VILLUS[1] / 2, pitch = 260;
  const profile = (r: number, h: number, shell: number) => { const pts: THREE.Vector2[] = []; for (let k = 0; k <= 16; k++) { const t = k / 16, y = t * h, round = y > h - r ? Math.sqrt(Math.max(0, 1 - ((y - (h - r)) / r) ** 2)) : 1; pts.push(new THREE.Vector2(Math.max(1e-3, (r - shell) * round * (1 + 0.12 * (1 - t))), y - (round < 1 ? shell * (1 - round) : 0))); } return pts; };
  const spots: [number, number][] = [[-pitch / 2, -pitch / 2], [pitch / 2, -pitch / 2], [-pitch / 2, pitch / 2], [pitch / 2, pitch / 2]];
  const epi: THREE.BufferGeometry[] = [], goblet: THREE.BufferGeometry[] = [], endo: THREE.BufferGeometry[] = [], lact: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], musc: THREE.BufferGeometry[] = [];
  let gobAt = V(0, 0, 0), endoAt = V(0, 0, 0), endoFace = -2;
  spots.forEach(([x, z], i) => {
    const open = i === 3;                                               // the near right villus is cut open down its length
    epi.push(new THREE.LatheGeometry(profile(W, H, 0), 26, open ? Math.PI * 0.5 : 0, open ? Math.PI * 1.25 : Math.PI * 2).translate(x, 0, z));
    for (let k = 0; k < 16; k++) { const y = 60 + rand() * (H - 140), a = rand() * Math.PI * 2; if (open && Math.cos(a) > -0.1 && Math.sin(a) > -0.75) continue; const r = W * (1 + 0.12 * (1 - y / H)); goblet.push(blob(I.GOBLET / 2, I.GOBLET * 0.7, I.GOBLET / 2, x + Math.sin(a) * r, y, z + Math.cos(a) * r, 8)); if (i === 2 && Math.cos(a) > 0.8) gobAt = V(x + Math.sin(a) * r, y, z + Math.cos(a) * r + 5); }
    // a few hormone cells among the absorptive and goblet cells (their number is drawn)
    for (let k = 0; k < 5; k++) { const y = 40 + rand() * (H - 200), a = rand() * Math.PI * 2; if (open && Math.cos(a) > -0.1 && Math.sin(a) > -0.75) continue; const r = W * (1 + 0.12 * (1 - y / H)); endo.push(blob(I.ENDOCRINE_DRAWN / 2, I.ENDOCRINE_DRAWN * 0.65, I.ENDOCRINE_DRAWN / 2, x + Math.sin(a) * r, y, z + Math.cos(a) * r, 8)); if (i === 2 && Math.cos(a) > endoFace) { endoFace = Math.cos(a); endoAt = V(x + Math.sin(a) * r, y, z + Math.cos(a) * r + 4); } }
    // the core: a blind-ended lacteal up the middle, an arteriole up one side breaking into a net of capillaries under the lining, a venule down
    lact.push(new THREE.LatheGeometry(profile(I.LACTEAL / 2, H - 70, 0), 12).translate(x, -40, z));
    const net: THREE.Vector3[][] = [];
    for (let k = 0; k < 7; k++) { const a0 = (k / 7) * Math.PI * 2, pts: THREE.Vector3[] = []; for (let j = 0; j <= 12; j++) { const y = 20 + (j / 12) * (H - 60), a = a0 + Math.sin(j * 0.9 + k) * 0.35, r = (W - I.ENTEROCYTE - 6) * (y > H - W ? Math.sqrt(Math.max(0.05, 1 - ((y - (H - W)) / W) ** 2)) : 1); pts.push(V(x + Math.sin(a) * r, y, z + Math.cos(a) * r)); } net.push(pts); caps.push(tube(pts, I.CAP / 2, 5, 2)); }
    for (let j = 1; j < 12; j += 2) for (let k = 0; k < 7; k++) caps.push(stick(net[k][j], net[(k + 1) % 7][j + (k % 2)], I.CAP / 2, 5));
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.5; musc.push(stick(V(x + Math.sin(a) * 26, -30, z + Math.cos(a) * 26), V(x + Math.sin(a) * 22, H - 110, z + Math.cos(a) * 22), 3, 5)); }
  });
  // the floor between the villi, and the crypts opening through it
  const floor = new THREE.BoxGeometry(pitch * 2.3, 6, pitch * 2.3).translate(0, -3, 0);
  const crypts: THREE.BufferGeometry[] = [], stem: THREE.BufferGeometry[] = [], paneth: THREE.BufferGeometry[] = [], D = I.CRYPT[0], CW = I.CRYPT[1] / 2;
  const pits: [number, number][] = [[0, 0], [-pitch, 0], [pitch, 0], [0, -pitch], [0, pitch], [-pitch, -pitch], [pitch, pitch], [-pitch, pitch], [pitch, -pitch]];
  let stemAt = V(0, 0, 0), panAt = V(0, 0, 0);
  pits.forEach(([x, z], i) => {
    const front = i === 4;
    crypts.push(new THREE.LatheGeometry([new THREE.Vector2(CW * 1.2, 0), new THREE.Vector2(CW, -30), new THREE.Vector2(CW, -D + CW), new THREE.Vector2(CW * 0.7, -D + CW * 0.3), new THREE.Vector2(1e-3, -D)], 16, front ? Math.PI * 0.5 : 0, front ? Math.PI : Math.PI * 2).translate(x * 0.52, -6, z * 0.52));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; if (front && Math.cos(a) > 0.15) continue; const p = V(x * 0.52 + Math.sin(a) * CW * 0.72, -6 - D + CW * 0.45, z * 0.52 + Math.cos(a) * CW * 0.72); (k % 2 ? stem : paneth).push(blob(5.5, 7, 5.5, p.x, p.y + (k % 2 ? 22 : 0), p.z, 8)); if (front && k === 5) stemAt = V(p.x, p.y + 22, p.z); if (front && k === 4) panAt = p; }
  });
  // under the crypts: a thin sheet of muscle, and below it the vessels of the submucosa
  const sheet = new THREE.BoxGeometry(pitch * 2.3, 28, pitch * 2.3).translate(0, -6 - D - 34, 0);
  const sy = -6 - D - 120;
  const artery = tube([V(-pitch * 1.15, sy, 60), V(-100, sy + 10, 90), V(120, sy - 8, 70), V(pitch * 1.15, sy, 100)], 22, 10, 5);
  const vein = tube([V(-pitch * 1.15, sy - 10, -70), V(-60, sy - 4, -100), V(140, sy + 6, -80), V(pitch * 1.15, sy - 6, -60)], 28, 10, 5);
  const lymph = tube([V(-pitch * 1.15, sy - 20, -200), V(0, sy - 30, -190), V(pitch * 1.15, sy - 20, -210)], 24, 10, 5);
  const feeders: THREE.BufferGeometry[] = [];
  for (const [x, z] of spots) { feeders.push(stick(V(x + 20, sy, 80), V(x + 20, 20, z + 20), 6, 6), stick(V(x - 20, 20, z - 20), V(x - 20, sy, -80), 7, 6)); lact.push(stick(V(x, -40, z), V(x, sy - 20, -200), 9, 6)); }

  const lift = 1.25, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, O = spots[3];
  const parts: MicroPart[] = [
    { id: 'micro-vi-epithelium', name: 'Villus (absorptive epithelium)', kind: `${H / 1000} mm tall; cells ${um(I.ENTEROCYTE)} high`, cls: 'mucosa', color: [0.72, 0.42, 0.38], geometry: fin(merge([...epi, floor])), open: true, label: at(V(spots[2][0] - W * 0.2, H * 0.72, spots[2][1] + W)),
      clue: 'A finger of the lining covered by one layer of tall absorptive cells. Folds, these fingers and the cells\' own brush border together multiply the surface about a hundred times.',
      description: `A finger of the mucosa, covered by a single layer of tall columnar cells (enterocytes) joined by tight junctions. Each cell carries about 3000 microvilli, the brush border, where the last digestive enzymes sit (disaccharidases such as lactase, peptidases) and where absorption happens. Glucose and amino acids enter with sodium (secondary active transport) and go on to the capillaries; fats are rebuilt into triglycerides, packed as chylomicrons and go to the lacteal. Circular folds, villi and microvilli together give the small intestine about 30 square metres (measured: Helander and Fändriks 2014; the old textbook figure of about 200 was an overestimate). (A microvillus is ${I.MICROVILLUS} µm tall: far too fine to draw at this scale.) One villus is drawn cut open.` },
    { id: 'micro-vi-goblet', name: 'Goblet cells', kind: `${um(I.GOBLET)} across`, cls: 'gland', color: [0.5, 0.7, 0.85], geometry: fin(merge(goblet)), label: at(gobAt),
      clue: 'Scattered among the absorptive cells; each is a single-celled gland that secretes mucus to protect and lubricate the lining.',
      description: 'Single-celled glands scattered among the enterocytes. They secrete mucus, which lubricates the contents and protects the lining. They become more numerous towards the colon.' },
    { id: 'micro-vi-endocrine', name: 'Enteroendocrine cells', kind: `hormone cells · drawn ${um(I.ENDOCRINE_DRAWN)}`, cls: 'gland', color: [0.95, 0.75, 0.15], geometry: fin(merge(endo)), label: at(endoAt),
      clue: 'Scattered cells of the lining that taste what passes and answer by releasing hormones into the blood, not the lumen: one family of them tells the pancreas to release insulin before blood sugar has risen far.',
      description: `Scattered hormone-releasing cells of the lining, each kind named by a letter (OpenStax A&P 23.5, table 23.7): S cells release secretin (bicarbonate from the pancreas); I cells, CCK (bile and pancreatic enzymes); K cells, of the duodenum and jejunum, GIP (glucose-dependent insulinotropic peptide); Mo cells (motilin cells; not the microfold M cells that carry antigen across the lining over lymphoid tissue, as in the tonsil scene) of the duodenum and jejunum, motilin, which starts the migrating motility complex between meals; G cells, intestinal gastrin. L cells, most of them further down the small intestine and in the colon, release GLP-1 (glucagon-like peptide 1, ${INC.GLP1_AA} amino acids, cut from proglucagon: Holst 2007). GIP and GLP-1 are the incretins: they make the beta cells release more insulin, but only while glucose is up, so glucose by mouth gives ${INC.ORAL_FOLD} times the insulin of the same glucose into a vein (the incretin effect: Nauck and Meier 2018). GLP-1 also holds back glucagon, slows the stomach and curbs appetite; the enzyme DPP-4 inactivates it extremely rapidly, much of it before it has even left the gut (Holst 2007). The drugs copy it: GLP-1 receptor agonists that DPP-4 cannot cut (liraglutide, semaglutide) and DPP-4 inhibitors (sitagliptin). Ghrelin, the hunger hormone, comes from the stomach, not from here.` },
    { id: 'micro-vi-lacteal', name: 'Lacteal', kind: `lymph capillary · ${um(I.LACTEAL)} across`, cls: 'nerve', color: [0.85, 0.85, 0.45], geometry: fin(merge(lact)), label: at(V(O[0], H * 0.55, O[1] + I.LACTEAL / 2)),
      clue: 'A blind-ended lymph vessel up the middle of the finger. Absorbed fat goes into this, not into the blood, and so reaches the bloodstream without first passing through the liver.',
      description: 'A blind-ended lymph capillary in the core of each villus. Chylomicrons are too large to enter blood capillaries; they enter the lacteal, travel in the lymph (milky after a fatty meal: chyle) up the thoracic duct and join the blood at the left venous angle, where the left subclavian and internal jugular veins meet, bypassing the liver. Fat-soluble vitamins (A, D, E, K) go the same way.' },
    { id: 'micro-vi-capillary', name: 'Capillaries', kind: `${um(I.CAP)} across`, cls: 'artery', color: [0.75, 0.12, 0.1], geometry: fin(merge([...caps, ...feeders])), label: at(V(O[0] - (W - 31) * 0.7, H * 0.35, O[1] - (W - 31) * 0.7)),
      clue: 'A net of the smallest blood vessels just under the absorptive cells. Sugars and amino acids go into these and are carried straight to the liver.',
      description: 'A net of capillaries just under the epithelium. Absorbed monosaccharides, amino acids, water-soluble vitamins, salts and water enter them, and all of this blood drains into the hepatic portal vein: the liver sees what was absorbed before the rest of the body does (first-pass metabolism).' },
    { id: 'micro-vi-muscle', name: 'Smooth muscle of the villus', kind: 'strands', cls: 'muscle', color: [0.55, 0.2, 0.2], geometry: fin(merge(musc)), label: at(V(O[0] + Math.sin(0.5) * 24, H * 0.2, O[1] + Math.cos(0.5) * 24)),
      clue: 'Strands that run up the core and shorten the finger now and then, pumping the lymph out of it.',
      description: 'Strands of smooth muscle from the muscularis mucosae run up the core of the villus. Their contractions shorten it rhythmically, milking lymph out of the lacteal and stirring the fluid at the surface.' },
    { id: 'micro-vi-crypt', name: 'Crypts (intestinal glands)', kind: `${D / 1000} mm deep`, cls: 'mucosa', color: [0.62, 0.36, 0.42], geometry: fin(merge(crypts)), open: true, label: at(V(0, -6 - D * 0.45, pitch * 0.52 - CW)),
      clue: 'Pits between the fingers. New cells are born at the bottom and move up; the whole lining is replaced every few days.',
      description: 'Tubular pits between the villi (crypts of Lieberkühn). Cells are born at the bottom, move up onto the villus, and are shed from its tip after about four to five days: the fastest turnover of any tissue, which is why the gut suffers in chemotherapy and radiation. The crypt cells also secrete water and salts.' },
    { id: 'micro-vi-stem', name: 'Stem cells', kind: 'at the base of the crypt', cls: 'gland', color: [0.3, 0.75, 0.4], geometry: fin(merge(stem)), label: at(stemAt),
      clue: 'They divide throughout life and their offspring become every kind of cell in the lining.',
      description: 'Dividing cells near the bottom of each crypt. Their daughters differentiate into enterocytes, goblet cells, hormone-secreting enteroendocrine cells (which release secretin and CCK) and Paneth cells.' },
    { id: 'micro-vi-paneth', name: 'Paneth cells', kind: 'at the base of the crypt', cls: 'gland', color: [0.85, 0.45, 0.2], geometry: fin(merge(paneth)), label: at(panAt),
      clue: 'At the very bottom of the pits; they secrete lysozyme and other antimicrobial proteins that defend the stem cells beside them.',
      description: 'Cells at the very base of the crypt that secrete lysozyme and defensins: part of the innate defence of the gut.' },
    { id: 'micro-vi-mm', name: 'Muscularis mucosae', kind: 'a thin sheet of smooth muscle', cls: 'muscle', color: [0.5, 0.18, 0.18], geometry: fin(sheet), label: at(V(-pitch * 0.9, -6 - D - 20, pitch * 1.15)),
      clue: 'A thin sheet of muscle marking the bottom of the lining. It moves the lining itself; the thick coats that propel the contents lie further out.',
      description: 'The thin layer of smooth muscle that marks the outer edge of the mucosa. Below it lie the submucosa, with the larger vessels and a nerve plexus, then the two thick muscle coats (circular and longitudinal) whose waves, peristalsis and segmentation, move and mix the contents, with the myenteric plexus between them.' },
    { id: 'micro-vi-vessels', name: 'Vessels of the submucosa', kind: 'arteriole, venule, lymph vessel', cls: 'vein', color: [0.4, 0.3, 0.65], geometry: fin(merge([artery, vein, lymph])), label: at(V(120, sy - 8, 70 + 22)),
      clue: 'The larger vessels below the lining that feed the nets in the fingers and collect from them: blood to the portal vein, lymph to the thoracic duct.',
      description: 'The arteriole, venule and lymph vessel that supply and drain the villi. The venous blood goes to the hepatic portal vein; the lymph to the thoracic duct.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. A villus is ${H / 1000} mm tall and ${I.VILLUS[1] / 1000} mm wide; a crypt is ${D / 1000} mm deep (the measured median), so villus to crypt is about ${(H / D).toFixed(1)} to 1, as in a normal small intestine.`,
    `Not drawn because they are too fine at this scale: the microvilli of the brush border, ${I.MICROVILLUS} µm tall (a quarter of a millimetre here) and a tenth of that across.`,
    'Simplified: the epithelium is one surface, its cells not drawn one by one; the villi are regular fingers (real ones are leaf-shaped in the duodenum); nerves and immune cells are left out.',
  ];
  return { parts, facts };
}

/** The incretins, said in the text. measured: GLP-1 "is a 30-amino acid peptide hormone produced in the intestinal epithelial endocrine L-cells by differential processing of proglucagon"; it "is extremely rapidly metabolized and inactivated by the enzyme dipeptidyl peptidase IV even before the hormone has left the gut" (Holst 2007, Physiol Rev 87:1409, abstract opened; PMID 17928588). GIP from K cells of the upper gut and GLP-1 from L cells of the lower gut "are responsible for the incretin effect: a two- to three-fold higher insulin secretory response to oral as compared to intravenous glucose administration" (Nauck and Meier 2018, Diabetes Obes Metab 20 Suppl 1:5, abstract opened; PMID 29364588) */
const INC = { GLP1_AA: 30, ORAL_FOLD: 'two to three' };

/**
 * Absorption, as motion: a diagram of the two ways out of a villus. Sugars and amino acids go to the blood, fats to the
 * lymph. Nothing is timed: no rate of absorption for one villus was found.
 */
const ABS = {
  /** the absorbing surface of the small intestine, square metres, and how many times the villi and microvilli together multiply it. measured: "The mean total mucosal surface of the digestive tract interior averages ~32 m2, of which about 2 m2 refers to the large intestine"; "villi and microvilli together amplify the small intestinal surface area by 60-120 times"; the plicae circulares a further ~1.6 times (Helander and Fändriks 2014, Scand J Gastroenterol 49:681, abstract opened; PMID 24694282). 30 m2 is the small intestine's share of the 32; 85 lies inside 60-120. OpenStax 23.5 still says the three together increase the surface "more than 600-fold", the old textbook figure that gave about 200 m2 */
  SURFACE: 30, FOLD: 85,
  /** how long the loop is said to stand for: a drawing choice (a steady flow has no beginning or end) */
  LOOP_S_DRAWN: 60,
};
function absorption(): Motion {
  const H = I.VILLUS[0], W = I.VILLUS[1] / 2, x = 130, z = 130, sy = -6 - I.CRYPT[0] - 120;
  // the capillaries of the opened villus, as they are built (seven strands under the lining)
  const net: Vec3[][] = [];
  for (let k = 0; k < 7; k++) { const a0 = (k / 7) * Math.PI * 2, pts: Vec3[] = []; for (let j = 0; j <= 12; j++) { const y = 20 + (j / 12) * (H - 60), a = a0 + Math.sin(j * 0.9 + k) * 0.35, r = (W - I.ENTEROCYTE - 6) * (y > H - W ? Math.sqrt(Math.max(0.05, 1 - ((y - (H - W)) / W) ** 2)) : 1); pts.push([x + Math.sin(a) * r, y, z + Math.cos(a) * r]); } net.push(pts); }
  // blood: up the arteriole, up one strand and down the next, down the venule
  const blood: Vec3[][] = [0, 2, 4].map((k) => [[x + 20, sy, 80], [x + 20, 20, z + 20], ...net[k], ...[...net[k + 1]].reverse(), [x - 20, 20, z - 20], [x - 20, sy, -80]] as Vec3[]);
  // from the lumen through the lining: the side of the villus that is left standing (the near side is cut away), at several heights
  const cross = (inner: (y: number, a: number) => Vec3, n: number, shift: number): Vec3[][] => Array.from({ length: n }, (_, k) => { const y = 90 + ((k * 0.618 + shift) % 1) * (H - 240), a = Math.PI * (0.55 + 1.15 * ((k * 0.382 + shift) % 1)), wide = W * (1 + 0.12 * (1 - y / H));
    return [[x + Math.sin(a) * (wide + 38), y, z + Math.cos(a) * (wide + 38)], [x + Math.sin(a) * (wide - 4), y, z + Math.cos(a) * (wide - 4)], [x + Math.sin(a) * (wide - I.ENTEROCYTE), y, z + Math.cos(a) * (wide - I.ENTEROCYTE)], inner(y, a)] as Vec3[]; });
  const toBlood = cross((y, a) => [x + Math.sin(a) * 23, y + 12, z + Math.cos(a) * 23], 26, 0.1), toLymph = cross((y) => [x, Math.min(y + 10, H - 130), z], 18, 0.55);
  const middle: [Vec3, Vec3] = [[30, 240, 30], [240, 580, 240]], base: [Vec3, Vec3] = [[30, -480, -210], [230, 120, 230]];
  const SUGAR = 'Sugars and amino acids', FAT = 'Fat (fatty acids in, chylomicrons out to the lacteal)';
  const tracks: Track[] = [
    { kind: 'flow', name: 'Blood', paths: blood, count: 150, radius: 6.5, colors: [[1, 0.12, 0.08], [1, 0.12, 0.08], [0.6, 0.2, 0.6], [0.35, 0.3, 0.95], [0.35, 0.3, 0.95]], laps: 2 },
    { kind: 'flow', name: SUGAR, paths: toBlood, count: 150, radius: 4, spread: 5, colors: [[1, 0.85, 0.2]], laps: 4 },
    { kind: 'flow', name: FAT, paths: toLymph, count: 100, radius: 5, spread: 5, colors: [[1, 1, 0.92]], laps: 4 },
    // the lacteal: up to the dots that enter it there is nothing to see inside a closed tube, so they ride on its wall, and run down to the lymph vessel
    { kind: 'flow', name: FAT, paths: [[[x, H - 130, z], [x, -40, z]]], count: 70, radius: 5, spread: I.LACTEAL / 2 + 3, colors: [[1, 1, 0.92]], laps: 2 },
    { kind: 'flow', name: FAT, paths: [[[x, -40, z], [x, sy - 20, -200]]], count: 26, radius: 10, colors: [[1, 1, 0.92]], laps: 3 },
    { kind: 'keys', part: 'Enteroendocrine cells', glow: 0.6, keys: [{ at: 0.18, color: [1, 0.85, 0.2], tint: 0 }, { at: 0.24, color: [1, 0.85, 0.2], tint: 0.85 }, { at: 0.38, color: [1, 0.85, 0.2], tint: 0.85 }, { at: 0.44, color: [1, 0.85, 0.2], tint: 0 }] },
    { kind: 'keys', part: 'Lacteal', keys: [{ at: 0.56, color: [1, 1, 0.8], tint: 0 }, { at: 0.62, color: [1, 1, 0.8], tint: 0.6 }, { at: 0.96, color: [1, 1, 0.8], tint: 0.6 }, { at: 1, color: [1, 1, 0.8], tint: 0 }] },
  ];
  return {
    kind: 'schematic', seconds: ABS.LOOP_S_DRAWN, shown: 30, loop: true, span: 'A minute of steady absorption', uneven: true,
    units: { per: I.U, origin: [0, 1.25, 0] },
    note: 'A diagram of the two routes of absorption, drawn on the opened villus of this scene: what crosses the lining and where it goes are the textbook account (OpenStax Anatomy and Physiology, sections 23.5 and 23.7). Nothing is measured or timed. The dots stand for molecules and for droplets of fat and are drawn enormously too large; their paths are drawn; the dots in the lacteal ride on its wall so that they can be seen.',
    scale: 'The dots show the routes, not the speed: no rate for a single villus was found, so nothing here is timed, and the two routes run at once though the captions take them in turn.',
    phases: [
      { at: 0, name: 'Digested food reaches the lining', look: ['Villus (absorptive epithelium)'],
        text: `By the time food reaches the villi it has been cut down by pancreatic enzymes; enzymes fixed in the brush border finish the job, giving single sugars and amino acids. The villi and the microvilli multiply the surface about ${ABS.FOLD} times (the circular folds add a little more), to about ${ABS.SURFACE} m² (measured; the textbook 200 m² is an old overestimate), and most absorption happens in the duodenum and jejunum.` },
      { at: 0.2, name: 'Sugars and amino acids: in with sodium', frame: middle, deeper: 'µ:enterocyte',
        text: 'Glucose, galactose and most amino acids enter the absorptive cell by cotransport with sodium: the sodium-potassium pump on the other side of the cell keeps sodium low inside, and that gradient drags them in against their own (secondary active transport). Fructose enters by facilitated diffusion (on GLUT5). They leave the far side of the cell by carriers and diffuse into the capillaries. Glucose and fat at the lining also make the scattered K and L cells (lit) release GIP and GLP-1 into the same capillaries: these incretins tell the beta cells of the pancreas to release more insulin, so the insulin is already rising as the glucose arrives.' },
      { at: 0.4, name: 'By the blood to the liver', frame: base,
        text: 'The capillaries of the villus drain to venules, the venules to the hepatic portal vein, and the portal vein runs to the liver. So everything water-soluble that is absorbed passes the liver before it reaches the rest of the body: the liver stores glucose as glycogen and deals with amino acids and drugs (first-pass metabolism).' },
      { at: 0.6, name: 'Fats: rebuilt, and packed as chylomicrons', frame: middle,
        text: 'Fats take another route. Bile salts hold fatty acids and monoglycerides in micelles, from which they diffuse straight through the cell membrane. Inside the cell they are rebuilt into triglycerides, coated with protein and released as chylomicrons. These are too big to enter a blood capillary, so they go into the lacteal, the lymph capillary in the middle of the villus.' },
      { at: 0.8, name: 'By the lymph, past the liver', frame: base,
        text: 'The lacteal drains to the lymph vessels of the gut, and these to the thoracic duct, which empties into the veins at the root of the neck (the left venous angle, where the left subclavian and internal jugular veins meet). So absorbed fat reaches the blood without passing the liver first. Short- and medium-chain fatty acids are the exception: they are not packed into chylomicrons and go straight into the portal blood.' },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'villus', title: 'Intestinal villi', view: [0.35, 0.3, 1], organ: ['Digestive canal'], study: ['digestive'], build: villus, motion: absorption(),
  names: ["Villus (absorptive epithelium)", "Goblet cells", "Enteroendocrine cells", "Lacteal", "Capillaries", "Smooth muscle of the villus", "Crypts (intestinal glands)", "Stem cells", "Paneth cells", "Muscularis mucosae", "Vessels of the submucosa"],
  of: (o) => o.system === 'digestive' && /intestine|duodenum|jejunum|ileum/i.test(o.name),
  blurb: 'The lining of the small intestine: four villi, one cut open to show its lacteal and capillaries, and the crypts between them.',
};
