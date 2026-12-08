import * as THREE from 'three';
import { along, rod, blob, rng, merge, V, tube, run, coil as coilIn, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The nephron. In micrometres, then enlarged by one factor. "measured": checked against the source named;
 * "reference": the usual value of histology and physiology texts (for the tubules the sources found disagree, and
 * give lumen or outer diameters without saying which: these are outer diameters).
 */
const N = {
  /** metres of the scene per micrometre: 80 times life size */
  U: 8e-5,
  /** renal corpuscle, across. measured: average diameter of 200 um; glomeruli 110-276 um, mean 201 +/- 28 um (Histology Guide, slide MH-141b kidney; President et al. 2026, Phys Med Biol (PMC13794312) citing Samuel et al. 2007; https://www.histologyguide.com/slideview/MH-141b-kidney/16-slide-1.html?page=4). 2021, snippet) reported a lower mean of about 131 um in sections */
  CORPUSCLE: 200,
  /** arterioles. measured: afferent 21.5 um, efferent 15.9 um in human kidney (PMC6293306) */
  AFFERENT: 22, EFFERENT: 16,
  /** glomerular and peritubular capillaries. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels). No measurement specific to human glomerular or peritubular capillaries was found; a human glomerulus study (PMC6293306, snippet) gives first-order efferent vessels of 9.9 +/- 0.4 um */
  CAPILLARY: 8,
  /** proximal tubule: length of its convoluted part, and diameter. measured: approximately 14 mm in length and 60 um in diameter (Elsevier Complete Anatomy: Proximal Convoluted Tubule (citing Martini, Nath and Bartholomew 2017); https://www.elsevier.com/resources/anatomy/kidney-lobe/nephron/proximal-convoluted-tubule/15329) */
  PCT: [14000, 55] as [number, number],
  /** thin limbs of the loop, and the thick ascending limb. measured: thin limb approximately 15 um in diameter; thick ascending limb approximately 30 um (Elsevier Complete Anatomy: Ascending Limb of Nephron Loop (citing Kerr 2007, Atlas of Functional Histology); https://www.elsevier.com/resources/anatomy/kidney-lobe/nephron/ascending-limb-of-nephron-loop/15817) */
  THIN: 15, THICK: 30,
  /** distal convoluted tubule: length and diameter. measured: diameter approximately 30-50 um; length approximately 5 mm (Elsevier Complete Anatomy: Distal Convoluted Tubule (citing Kerr 2007) for diameter; SAJAA refresher course article for length (search snippet); https://www.elsevier.com/resources/anatomy/kidney-lobe/nephron/distal-convoluted-tubule/15791). Length (The DCT is approximately 5 mm long) was seen only in a search snippet of https://www.sajaa.co.za/index.php/sajaa/article/view/2559/2856 ; the page itself did not open to the article */
  DCT: [5000, 40] as [number, number],
  /** collecting duct: where it starts in the cortex, and at the papilla. measured: ducts in the papillary collecting system vary from 40 to 200 um in diameter (Histology lecture slides hosted on Scribd (K2 HISTO), search snippet only: weak source; https://www.scribd.com/presentation/376556616/K2-HISTO). Weak, last-resort source: lecture slides, seen only in a search snippet, not opened */
  DUCT: [40, 200] as [number, number],
  /** from this corpuscle (of a nephron beside the medulla) down to the medulla, and the depth of the medulla to the papilla. measured: the pyramids of the scanned kidneys in this model (Visible Human Male) are 13-36 mm along their axes, median 23 mm; an ultrasound review gives a parenchyma of 15-20 mm with a cortex of 7-10 mm, which would leave 8-10 mm (Hansen et al. 2015; https://pmc.ncbi.nlm.nih.gov/articles/PMC4808817). The two do not agree; 16 mm lies between */
  TO_MEDULLA: 1000, MEDULLA: 16000,
};

function nephron() {
  const { U } = N, rand = rng(23);
  const coil = (start: THREE.Vector3, dir: THREE.Vector3, centre: THREE.Vector3, radius: number, length: number, exit: THREE.Vector3, sep: number, avoid: [THREE.Vector3, number][] = [], step = 60) => coilIn(rand, start, dir, centre, radius, length, exit, sep, avoid, step);
  const R = N.CORPUSCLE / 2, vp = V(-0.45, 0.85, 0.1).normalize(), pole = vp.clone().multiplyScalar(R * 0.95), urinary = vp.clone().multiplyScalar(-R);
  const across = V(0.88, 0.47, 0).normalize();                              // across the vascular pole: afferent on one side, efferent on the other
  // the corpuscle: the capsule opened towards the viewer, the tuft of capillaries inside it
  const bowman = new THREE.SphereGeometry(R, 36, 24, Math.PI * 0.75, Math.PI * 1.5);
  const tuft: THREE.BufferGeometry[] = [];
  const inA = pole.clone().addScaledVector(across, -14), outE = pole.clone().addScaledVector(across, 14);
  for (let l = 0; l < 6; l++) tuft.push(tube(coil(inA, vp.clone().negate().add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5)), V(0, 0, 0), R * 0.74, 420 + rand() * 160, outE, 16, [], 14), N.CAPILLARY / 2, 6, 2));
  const affPath = [V(-980, 640, -120), V(-700, 520, -60), V(-380, 330, 0), V(-170, 215, 12), inA.clone().addScaledVector(vp, 22), inA];
  const effPath = [outE, outE.clone().addScaledVector(vp, 30), V(60, 260, 60), V(210, 330, 110), V(330, 250, 120)];
  // the proximal tubule: from the urinary pole, convoluted beside the corpuscle, then straight down into the medulla
  const pctC = V(540, -160, 0), E1 = V(380, -900, 0);
  const pct = coil(urinary, vp.clone().negate(), pctC, 520, N.PCT[0], E1, 95, [[V(0, 0, 0), R + 90]]);
  const straight = [E1, V(380, -1500, 0), V(380, -2200, 0), V(380, -2800, 0)];
  // the loop of Henle: thin limb down to near the papilla, a hairpin, thin limb up, then the thick ascending limb
  const bottom = -(N.TO_MEDULLA + N.MEDULLA) + 500;
  const down = [V(380, -2800, 0), V(380, -6000, 0), V(380, -10000, 0), V(380, bottom + 80, 0), V(350, bottom + 10, 0), V(315, bottom - 12, 0)];
  const upThin = [V(315, bottom - 12, 0), V(280, bottom + 10, 0), V(250, bottom + 80, 0), V(250, -12500, 0), V(250, -9000, 0)];
  const macula = vp.clone().multiplyScalar(R + 20);
  const upThick = [V(250, -9000, 0), V(250, -5000, 0), V(250, -1500, 0), V(232, -600, -110), V(140, -90, -185), V(10, 105, -150), V(-40, 135, -60), macula];
  // the distal convoluted tubule: from the macula densa to the collecting duct
  const DX = -1100, DZ = -100, E2 = V(DX + 70, 140, DZ);
  const dct = coil(macula, V(-0.7, 0.5, -0.3), V(-560, 330, -160), 330, N.DCT[0], E2, 75, [[V(0, 0, 0), R + 80]]);
  const join = [E2, V(DX + 20, 110, DZ), V(DX, 40, DZ)];
  // the collecting duct: down through cortex and medulla to the papilla, widening; other nephrons join it in the cortex
  const duct: THREE.BufferGeometry[] = [], ends = [1500, -1000, -6000, -11000, -15000, -(N.TO_MEDULLA + N.MEDULLA) - 300];
  ends.slice(1).forEach((y, k) => { const r = (N.DUCT[0] + ((N.DUCT[1] - N.DUCT[0]) * (k + (k === 0 ? 0 : 0.5))) / 4.5) / 2; duct.push(tube([V(DX, ends[k], DZ), V(DX, (ends[k] + y) / 2, DZ), V(DX, y, DZ)], r, 10)); });
  for (const [y, sx] of [[900, -1], [600, 1], [1250, 1]] as [number, number][]) duct.push(tube([V(DX + sx * 330, y + 190, DZ - 60), V(DX + sx * 170, y + 90, DZ - 20), V(DX, y, DZ)], N.DCT[1] / 2, 8));
  // the juxtaglomerular apparatus: the macula densa (a plate of the tubule's wall) against the arterioles, and the granular cells in the wall of the afferent arteriole
  const jga = [new THREE.SphereGeometry(1, 14, 10).scale(30, 9, 22).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), vp)).translate(macula.x - vp.x * 14, macula.y - vp.y * 14, macula.z - vp.z * 14),
    tube([affPath[3].clone().lerp(affPath[4], 0.55), affPath[4], affPath[4].clone().lerp(inA, 0.7)], N.AFFERENT / 2 + 6, 10)];
  // the blood: efferent arteriole into the capillaries round the tubules, and the vasa recta down beside the loop and back
  const caps: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) {
    const c = k % 3 === 2 ? V(-560, 330, -160) : pctC, rr = k % 3 === 2 ? 360 : 560;
    const a = c.clone().add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(rr * 1.2)), b = c.clone().add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(rr * 1.4));
    caps.push(tube(coil(k < 3 ? effPath[4] : a, V(rand() - 0.5, rand() - 0.5, rand() - 0.5), c, rr, 900 + rand() * 700, b, 30, [[V(0, 0, 0), R + 30]], 45), N.CAPILLARY / 2, 5, 2));
  }
  const vb = bottom + 500;
  const vasaD = [effPath[4], V(420, 0, 110), V(470, -700, 90), V(480, -1500, 80), V(480, -8000, 80), V(480, vb + 70, 80), V(500, vb + 5, 80), V(525, vb - 10, 80)];
  const vasaU = [V(525, vb - 10, 80), V(550, vb + 5, 80), V(570, vb + 70, 80), V(570, -8000, 80), V(570, -1400, 80), V(640, -500, 60), V(820, 300, 20), V(1000, 520, -40)];
  const links: THREE.BufferGeometry[] = [];
  for (let y = -2500; y > vb + 500; y -= 1800) links.push(tube([V(480, y, 80), V(525, y - 40, 96), V(570, y - 80, 80)], N.CAPILLARY / 2, 5));
  // where the cortex ends and the medulla begins
  const by = -N.TO_MEDULLA, rail = (a: THREE.Vector3, b: THREE.Vector3) => tube([a, a.clone().lerp(b, 0.5), b], 5, 5, 1);
  const border = [rail(V(-1550, by, -380), V(1050, by, -380)), rail(V(1050, by, -380), V(1050, by, 380)), rail(V(1050, by, 380), V(-1550, by, 380)), rail(V(-1550, by, 380), V(-1550, by, -380))];

  const fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, 1.65, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + 1.65, v.z * U);
  const mm = (v: number) => (v / 1000).toFixed(v < 9500 ? 1 : 0), um = (v: number) => `${v} µm`;
  const loopLen = run(straight) + run(down) + run(upThin) + run(upThick), total = run(pct) + loopLen + run(dct) + run(join);
  const parts: MicroPart[] = [
    { id: 'micro-bowman', name: "Bowman's capsule", kind: `renal corpuscle · ${um(N.CORPUSCLE)} across`, cls: 'kidney', color: [0.74, 0.5, 0.4], geometry: fin(bowman), open: true, label: at(V(-R * 0.72, -R * 0.55, R * 0.42)),
      description: 'The cup at the blind end of the nephron that holds the glomerulus; cup and glomerulus together are the renal corpuscle. Plasma is pushed out of the capillaries into the space of the capsule: about 125 mL a minute from all the nephrons together (the glomerular filtration rate), 180 L a day. The filtrate has everything plasma has except cells and proteins. Filtration is driven by blood pressure in the capillaries (about 55 mm Hg), opposed by the pressure in the capsule and by the osmotic pull of the plasma proteins. It is drawn opened; its inner layer, the podocytes that wrap each capillary, is too fine to draw at this scale.' },
    { id: 'micro-glomerulus', name: 'Glomerulus', kind: `capillaries · each ${um(N.CAPILLARY)} across`, cls: 'artery', color: [0.78, 0.1, 0.08], geometry: fin(merge(tuft)), label: at(V(18, -12, R * 0.6)),
      description: 'A tuft of capillaries between two arterioles, the only capillary bed in the body that is. Their wall is the filter: an endothelium full of pores, a basement membrane, and the slits between the foot processes of the podocytes. Size and negative charge keep proteins in. Because an arteriole, not a vein, drains it, the pressure in these capillaries stays high along their whole length.' },
    { id: 'micro-afferent', name: 'Afferent arteriole', kind: `vessel · ${um(N.AFFERENT)} across`, cls: 'artery', color: [0.8, 0.14, 0.1], geometry: fin(tube(affPath, N.AFFERENT / 2, 10)), label: at(affPath[2]),
      description: 'Brings blood to the glomerulus. Narrowing it lowers the pressure in the glomerulus and the filtration rate; widening it raises them. It does this by itself when blood pressure changes (the myogenic response), which keeps filtration steady. The granular cells in its wall release renin.' },
    { id: 'micro-efferent', name: 'Efferent arteriole', kind: `vessel · ${um(N.EFFERENT)} across`, cls: 'artery', color: [0.66, 0.12, 0.2], geometry: fin(tube(effPath, N.EFFERENT / 2, 10)), label: at(effPath[3]),
      description: 'Carries blood away from the glomerulus, on to a second set of capillaries around the tubules. It is narrower than the afferent arteriole, which keeps the pressure up in the glomerulus. Narrowing it further (angiotensin II does) raises that pressure and holds up the filtration rate when blood pressure is low.' },
    { id: 'micro-jga', name: 'Juxtaglomerular apparatus', kind: 'sensor', cls: 'nerve', color: [0.9, 0.7, 0.1], geometry: fin(merge(jga)), label: at(macula.clone().addScaledVector(vp, -14)),
      description: 'Where the tubule, having been down to the medulla and back, touches the arterioles of its own glomerulus. The macula densa, a plate of cells in the wall of the tubule, senses how much sodium chloride is going past; the granular (juxtaglomerular) cells in the wall of the afferent arteriole release renin when that falls, when blood pressure in the arteriole falls, or when sympathetic nerves fire. Renin starts the renin-angiotensin-aldosterone system: angiotensin II constricts arterioles and releases aldosterone, and blood pressure rises.' },
    { id: 'micro-pct', name: 'Proximal convoluted tubule', kind: `tubule · ${mm(run(pct))} mm long, ${um(N.PCT[1])} across`, cls: 'kidney', color: [0.8, 0.52, 0.3], geometry: fin(merge([tube(pct, N.PCT[1] / 2, 9, 2), tube(straight, N.PCT[1] / 2, 9)])), label: at(pct[Math.round(pct.length * 0.45)]),
      description: 'The widest part of the tubule and the one that does most of the work (and, in the common short-looped nephrons, the longest; here the loop is longer). It takes back about two thirds of the filtered sodium and water, and all of the glucose and amino acids (by cotransport with sodium, until the carriers are saturated: glucose appears in the urine in diabetes when the filtered load exceeds that). It takes back most of the bicarbonate and secretes hydrogen ions, organic acids, bases and many drugs. Its cells have a brush border and many mitochondria. The fluid stays isotonic with plasma. Its last, straight part runs down into the medulla.' },
    { id: 'micro-loop-down', name: 'Loop of Henle: descending limb', kind: `tubule · ${um(N.THIN)} across`, cls: 'kidney', color: [0.88, 0.72, 0.45], geometry: fin(tube(down, N.THIN / 2, 8, 6)), label: at(V(380, -5200, 0)),
      description: 'Thin, and permeable to water but not to salt. As it goes down through the ever saltier medulla, water leaves it by osmosis and the fluid inside becomes concentrated: up to about 1200 mOsm/L at the bottom of a long loop.' },
    { id: 'micro-loop-up', name: 'Loop of Henle: ascending limb', kind: `tubule · thin ${um(N.THIN)}, thick ${um(N.THICK)}`, cls: 'kidney', color: [0.72, 0.4, 0.3], geometry: fin(merge([tube(upThin, N.THIN / 2, 8, 6), tube(upThick, N.THICK / 2, 8, 5)])), label: at(V(250, -4200, 0)),
      description: 'Impermeable to water. Its thick part pumps sodium, potassium and chloride out (the Na-K-2Cl carrier that loop diuretics block). Salt leaves and water cannot follow, so the fluid arrives at the top dilute (about 100 mOsm/L) and the medulla around it is left salty. The two limbs side by side, flowing in opposite directions, multiply that effect along their length: the countercurrent multiplier. It is what makes concentrated urine possible.' },
    { id: 'micro-dct', name: 'Distal convoluted tubule', kind: `tubule · ${mm(run(dct))} mm long, ${um(N.DCT[1])} across`, cls: 'kidney', color: [0.6, 0.42, 0.55], geometry: fin(merge([tube(dct, N.DCT[1] / 2, 8, 2), tube(join, N.DCT[1] / 2, 8)])), label: at(dct[Math.round(dct.length * 0.5)]),
      description: 'Shorter and narrower than the proximal tubule, with no brush border. It takes back more sodium and chloride (the carrier that thiazide diuretics block) and, under parathyroid hormone, calcium. Its last part and the collecting duct are where aldosterone acts.' },
    { id: 'micro-duct', name: 'Collecting duct', kind: `duct · ${um(N.DUCT[0])} widening to ${um(N.DUCT[1])}`, cls: 'kidney', color: [0.86, 0.8, 0.5], geometry: fin(merge(duct)), label: at(V(DX, -3600, DZ)),
      description: 'Takes the fluid of many nephrons down through the medulla to the papilla, and decides how concentrated the urine will be. With ADH (vasopressin), water channels (aquaporins) are put into its wall and water leaves into the salty medulla: little, concentrated urine. Without ADH it stays watertight: much, dilute urine. Aldosterone makes its principal cells take back sodium and secrete potassium; its intercalated cells secrete acid or bicarbonate. It also lets urea out into the deep medulla, which adds to the gradient.' },
    { id: 'micro-peritubular', name: 'Peritubular capillaries', kind: `capillaries · ${um(N.CAPILLARY)} across`, cls: 'vein', color: [0.5, 0.2, 0.5], geometry: fin(merge(caps)), label: at(pctC.clone().add(V(260, 330, 120))),
      description: 'The second capillary bed, fed by the efferent arteriole, wound around the convoluted tubules. Its blood has passed the resistance of the efferent arteriole, so its pressure is low, and it has lost fluid in the glomerulus, so its proteins are concentrated: it readily takes up what the tubules reabsorb, and gives up what they secrete.' },
    { id: 'micro-vasa-recta', name: 'Vasa recta', kind: 'vessels', cls: 'vein', color: [0.42, 0.2, 0.62], geometry: fin(merge([tube(vasaD, 8, 7, 5), tube(vasaU, 10, 7, 5), ...links])), label: at(V(570, -6800, 80)),
      description: 'Straight vessels that go down into the medulla beside the loops of Henle and come back up. Going down, the blood gains salt and loses water; coming up, it does the reverse: a countercurrent exchanger. So the medulla is supplied with blood without its salt gradient being washed away.' },
    { id: 'micro-border', name: 'Border of cortex and medulla', kind: 'boundary', cls: 'tendon', color: [0.55, 0.55, 0.6], geometry: fin(merge(border)), label: at(V(1050, by, 380)),
      description: `Above this line is cortex: every renal corpuscle and convoluted tubule is there. Below it is medulla: only the straight parts, the loops of Henle, collecting ducts and vasa recta. This nephron is one of those beside the medulla (juxtamedullary, about one in seven), whose loop goes nearly to the papilla, ${mm(N.MEDULLA)} mm down. The others have short loops that turn back in the outer medulla.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size, the same for every part and in every direction. That is why the loop is so long and so thin: this tubule is about ${mm(total)} mm long and nowhere more than ${N.PCT[1]} µm (0.06 mm) thick. Move out to see all of it, and in to see the corpuscle.`,
    `Lengths as built: proximal convoluted tubule ${mm(run(pct))} mm, loop of Henle ${mm(loopLen)} mm, distal convoluted tubule ${mm(run(dct))} mm. A kidney has about a million nephrons.`,
    'Simplified: the convolutions are generated, not traced from a real tubule; the wall cells, the podocytes and the filtration slits are too small for this scale; one nephron and one set of vessels stand for the dense packing of the real tissue. Sizes and sources are in the README.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'nephron', title: 'Nephron', view: [0.25, 0.15, 1], organ: ['Kidney', 'Kidneys and bladder'], study: ['excretory'], first: "Bowman's capsule", wide: 14, build: nephron,
  names: ["Bowman's capsule", "Glomerulus", "Afferent arteriole", "Efferent arteriole", "Juxtaglomerular apparatus", "Proximal convoluted tubule", "Loop of Henle: descending limb", "Loop of Henle: ascending limb", "Distal convoluted tubule", "Collecting duct", "Peritubular capillaries", "Vasa recta", "Border of cortex and medulla"],
  of: (o) => o.system === 'urinary' && (o.tissue === 'kidney' || o.tissue === 'medulla'),
  blurb: 'One nephron of the kidney with its blood vessels, from the corpuscle in the cortex down to the papilla and back, at its true proportions.',
};
