import * as THREE from 'three';
import { blob, rng, merge, V, tube, type MicroPart, type MicroScene, type Key, type Motion, type Vec3 } from './kit.ts';

/**
 * The lining of the body of the stomach: pits and glands. In micrometres, then enlarged by one factor. "reference":
 * the usual value of histology texts (see the README for which were checked against a source).
 */
const Q = {
  /** metres of the scene per micrometre: 500 times life size */
  U: 5e-4,
  /** thickness of the mucosa, and the depth of a pit. measured: corpus (non-atrophic): total mucosal thickness 0.95 mm (IQR 0.80-1.12), foveolar length 0.29 mm (0.21-0.39); gastric pits extend about 0.2 mm into the mucosa (Lin et al. 2022, Medicine (Baltimore) (PMC10082242), Table 1; BioNumbers BNID 111122 (Helander and Fandriks 2014, Scand J Gastroenterol); https://pmc.ncbi.nlm.nih.gov/articles/PMC10082242/) */
  MUCOSA: 950, PIT: 200,
  /** one gland every. measured: approximately 90 to 100 gastric pits per mm2 with 3-7 glands opening into each; alternatively ~60 pits per mm2, each ~70 um wide (Encyclopaedia Britannica: Gastric mucosa (search snippet only, page returned 403); BioNumbers BNID 111122 (Helander and Fandriks 2014); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=111122) */
  EVERY: 90,
  /** cells, across: parietal, chief, mucous, enteroendocrine. measured: mammalian parietal cells: large oval or pyramidal cells measuring up to 25 um in diameter (Ogata 1997, Histol Histopathol 12:739-754 (invited review, citing Ito 1987); https://www.um.es/hh/pdf/Vol_12/12_3/Gastric%20oxyntic%20cell%20structure%20as%20related%20to%20secretory%20activity.pdf) */
  PARIETAL: 22, CHIEF: 13, MUCOUS: 12, ENDO: 9,
  /** capillary; muscle layer under the glands (muscularis mucosae). measured: muscularis mucosae 0.08 mm (0.05-0.12) in the body of the stomach (Lin et al. 2022, Medicine; https://pmc.ncbi.nlm.nih.gov/articles/PMC10082242/); capillary lumen 5-10 um (OpenStax Anatomy and Physiology 2e, 20.1) */
  CAP: 8, MUSCLE: 80,
  /** the isthmus: the narrow stretch between the bottom of the pit and the neck, where the stem cells of the corpus gland sit. reference: a gastric unit "consists of a pit, isthmus, neck and the base"; in the corpus, stem cells in the isthmus give rise to surface mucous cells, mucous neck cells, parietal cells, tuft cells and ECL cells, their clones spreading both up and down (Xiao and Zhou 2020, Front Cell Dev Biol 8:571536, review, mostly of lineage tracing in mice; https://pmc.ncbi.nlm.nih.gov/articles/PMC7527738/). Its length here, 40 um, is drawn (no measurement in man was found); the neck below it keeps the rest of the 90 um drawn before; the stem cells, about 8 um, are drawn */
  ISTHMUS_DRAWN: 40, STEM_DRAWN: 8,
};

function gastric() {
  const { U } = Q, rand = rng(53);
  const surf: THREE.BufferGeometry[] = [], isth: THREE.BufferGeometry[] = [], neck: THREE.BufferGeometry[] = [], par: THREE.BufferGeometry[] = [], chief: THREE.BufferGeometry[] = [], endo: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [];
  const best: Record<string, THREE.Vector3> = {}, note = (k: string, p: THREE.Vector3, gi: number) => { const s = p.z + (gi === 1 ? 40 - Math.abs(p.z) * 3 : 0); if (!best[k] || s > (best[k] as THREE.Vector3 & { s?: number }).s!) { best[k] = Object.assign(p.clone(), { s }); } };
  const xs = [-Q.EVERY, 0, Q.EVERY];
  xs.forEach((gx, gi) => {
    let row = 0;
    for (let y = -8; y > -Q.MUCOSA + 16; y -= 12.5, row++) {
      const rc = 16 + 16 * Math.max(0, 1 + y / Q.PIT), n = Math.round((2 * Math.PI * rc) / 12.5);
      for (let k = 0; k < n; k++) {
        const a = ((k + (row % 2) / 2) / n) * 2 * Math.PI;
        if (gi === 1 && Math.sin(a) > 0.25) continue;
        const at = (r: number) => V(gx + r * Math.cos(a), y, r * Math.sin(a)), h = rand();
        if (y > -Q.PIT) { const p = at(rc); surf.push(blob(Q.MUCOUS / 2, Q.MUCOUS / 2, Q.MUCOUS / 2, p.x, p.y, p.z, 6)); }
        else if (y > -Q.PIT - Q.ISTHMUS_DRAWN) { const p = at(rc - 1); isth.push(blob(Q.STEM_DRAWN / 2, Q.STEM_DRAWN / 2, Q.STEM_DRAWN / 2, p.x, p.y, p.z, 6)); note('isth', p, gi); }
        else if (y > -Q.PIT - 90) { const p = at(rc); neck.push(blob(Q.MUCOUS / 2, Q.MUCOUS / 2, Q.MUCOUS / 2, p.x, p.y, p.z, 6)); note('neck', p, gi); }
        else {
          const t = (-y - Q.PIT - 90) / (Q.MUCOSA - Q.PIT - 90);
          if (h < 0.5 - 0.42 * t) { const p = at(rc + 6); par.push(blob(Q.PARIETAL / 2, Q.PARIETAL / 2, Q.PARIETAL / 2, p.x, p.y, p.z, 8)); if (t < 0.5) note('par', p, gi); }
          else if (t > 0.45 && h > 0.955) { const p = at(rc + 5); endo.push(blob(Q.ENDO / 2, Q.ENDO / 2, Q.ENDO / 2, p.x, p.y, p.z, 8)); note('endo', p, gi); }
          else { const p = at(rc); chief.push(blob(Q.CHIEF / 2, Q.CHIEF / 2, Q.CHIEF / 2, p.x, p.y, p.z, 6)); if (t > 0.6) note('chief', p, gi); }
        }
      }
    }
  });
  for (let x = -132; x <= 132; x += 12) for (let z = -42; z <= 42; z += 12) { if (xs.some((gx) => Math.hypot(x - gx, z) < 35)) continue; surf.push(blob(5.6, 10, 5.6, x, 2, z, 6)); }
  for (const x of [-135, -45, 45, 135]) for (const z of [24, -24]) caps.push(tube([V(x, -Q.MUCOSA + 10, z), V(x + 4, -700, z - 3), V(x - 4, -400, z + 3), V(x + 3, -150, z), V(x, -22, z)], Q.CAP / 2, 6, 5));
  for (const y of [-300, -620]) caps.push(tube([V(-135, y, 24), V(-45, y + 12, 26), V(45, y - 10, 24), V(135, y, 24)], Q.CAP / 2, 6, 4));
  const muscle: THREE.BufferGeometry[] = [];
  for (let row = 0; row < Math.round(Q.MUSCLE / 11); row++) for (let z = -44 + (row % 2) * 5.5; z <= 44; z += 11) muscle.push(new THREE.CylinderGeometry(5.2, 5.2, 290, 6).rotateZ(Math.PI / 2).translate(0, -Q.MUCOSA - 12 - row * 11, z));

  const mid = -Q.MUCOSA / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, d = 0) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, (v.z + d) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-ga-surface', name: 'Surface mucous cells', kind: `line the surface and the pits · ${um(Q.MUCOUS)}`, cls: 'organ', color: [0.75, 0.5, 0.45], geometry: fin(merge(surf)), label: at(V(-Q.EVERY - 30, -60, 12), 6),
      clue: 'They cover the whole inner face of the stomach and line its pits, and secrete the alkaline mucus that keeps the acid from digesting the stomach itself.',
      description: 'A single layer of tall cells covering the surface and lining the pits. They secrete thick mucus and bicarbonate, which hold a neutral layer against the wall while the lumen is at pH 1.5 to 3.5. They are replaced every few days. When this defence fails (often with the bacterium H. pylori, or NSAIDs) the result is an ulcer.' },
    { id: 'micro-ga-isthmus', name: 'Isthmus: the stem cells', kind: `between pit and neck · ${um(Q.ISTHMUS_DRAWN)} drawn`, cls: 'gland', color: [0.3, 0.75, 0.4], geometry: fin(merge(isth)), label: at(best.isth, Q.STEM_DRAWN / 2),
      clue: 'The narrow stretch where the pit meets the gland: home of the small, unspecialised cells that divide and renew the lining in both directions.',
      description: 'The isthmus, where the bottom of the pit opens into the gland. Here sit the stem cells of the corpus gland: small, unspecialised, dividing cells whose daughters move up to become surface mucous cells (replaced every few days) and down to become mucous neck cells, parietal cells and enteroendocrine cells (replaced far more slowly). Chief cells come from the neck cells as they move down, and a few chief cells at the base can act as a reserve of stem cells after injury. Most of this was worked out by lineage tracing in mice; the human gland has the same zones. Its length here is drawn.' },
    { id: 'micro-ga-neck', name: 'Mucous neck cells', kind: 'below the isthmus', cls: 'organ', color: [0.6, 0.55, 0.3], geometry: fin(merge(neck)), label: at(best.neck, Q.MUCOUS / 2),
      clue: 'In the narrow part of the gland just below the isthmus; as they move down the gland they turn into the enzyme-making cells of its base.',
      description: 'Cells in the neck of the gland, below the isthmus, that secrete a thinner, acidic mucus. They come from the stem cells of the isthmus, and as they move down the gland they become chief cells.' },
    { id: 'micro-ga-parietal', name: 'Parietal cells', kind: `${um(Q.PARIETAL)} · acid`, cls: 'organ', color: [0.8, 0.3, 0.3], geometry: fin(merge(par)), label: at(best.par, Q.PARIETAL / 2),
      clue: 'Large cells bulging from the upper part of the gland. They pump out hydrochloric acid, and make the factor needed to absorb vitamin B12.',
      description: 'Large cells packed with mitochondria. They secrete hydrochloric acid: a proton pump (H+/K+ ATPase) drives H+ into the lumen, and chloride follows; the bicarbonate left over goes into the blood. The acid kills microbes, unfolds proteins and turns pepsinogen into pepsin. They also secrete intrinsic factor, needed to absorb vitamin B12 in the ileum. Switched on by gastrin, histamine and acetylcholine (the vagus).' },
    { id: 'micro-ga-chief', name: 'Chief cells', kind: `${um(Q.CHIEF)} · pepsinogen`, cls: 'organ', color: [0.35, 0.4, 0.7], geometry: fin(merge(chief)), label: at(best.chief, Q.CHIEF / 2),
      clue: 'The commonest cells of the deep part of the gland. They release an inactive enzyme that the acid switches on to start digesting protein.',
      description: 'Cells of the base of the gland, full of rough ER and secretory granules. They release pepsinogen, an inactive precursor (a zymogen); acid cuts it to pepsin, which begins the digestion of protein and works best at pH 2. Making the enzyme inactive protects the cell that makes it.' },
    { id: 'micro-ga-endo', name: 'Enteroendocrine cells', kind: `${um(Q.ENDO)} · hormones`, cls: 'organ', color: [0.8, 0.65, 0.2], geometry: fin(merge(endo)), label: at(best.endo, Q.ENDO / 2),
      clue: 'Scattered small cells that secrete not into the stomach but into the blood and the tissue around them: gastrin, histamine, somatostatin.',
      description: 'Scattered small cells that release signals into the blood and the nearby tissue, not into the lumen. G cells (mostly in the antrum, near the outlet) release gastrin, which stimulates acid; ECL cells release histamine, which acts on the parietal cells next to them; D cells release somatostatin, which turns acid secretion down. Cells mainly of the fundus release ghrelin, the hunger hormone: its level rises in the fasting state, just before meals, and it acts on the hypothalamus (OpenStax A&P 23.4, table of hormones); it is also the natural ligand of the growth hormone secretagogue receptor (Müller et al. 2015).' },
    { id: 'micro-ga-cap', name: 'Capillaries', kind: `${um(Q.CAP)} across`, cls: 'artery', color: [0.7, 0.14, 0.12], geometry: fin(merge(caps)), label: at(V(45, -420, 26), Q.CAP / 2),
      clue: 'They run up between the glands. Blood leaving here after a meal is slightly alkaline, because of the bicarbonate left behind when acid is made.',
      description: 'Capillaries of the connective tissue between the glands (the lamina propria). They carry away the bicarbonate that the parietal cells release as they make acid (the "alkaline tide"), and the hormones of the enteroendocrine cells.' },
    { id: 'micro-ga-muscle', name: 'Muscularis mucosae', kind: `${um(Q.MUSCLE)} thick`, cls: 'muscle', color: [0.6, 0.22, 0.2], geometry: fin(merge(muscle)), label: at(V(-100, -Q.MUCOSA - 12, 44), 5),
      clue: 'A thin sheet of smooth muscle at the base of the glands: the lowest layer of the lining, not the thick muscle that churns the food.',
      description: 'A thin layer of smooth muscle marking the bottom of the mucosa. Below it come the submucosa, then the thick muscle coat that churns the food (three layers in the stomach), then the serosa: the four layers of the gut wall.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The lining is ${Q.MUCOSA} µm thick; the pit is the top ${Q.PIT} µm; a parietal cell is ${Q.PARIETAL} µm.`,
    'Three glands, each opening into the bottom of a pit; the middle one is cut in half to show its narrow lumen. The stomach has millions.',
    'From the top down each gland is pit, isthmus (the stem cells), neck and base; the isthmus is drawn green and smaller-celled, at a drawn length.',
    'Simplified: the cells are balls; each pit in life receives several glands, and the glands branch; the mucus itself is not drawn.',
  ];
  return { parts, facts };
}

/**
 * Acid secretion, as motion. A diagram of the chain of cause in one gland: the order is the textbook one; the dots, their
 * paths and all the timing are drawn. The numbers in the text are from a source.
 */
const ACID = {
  /** acidity of the stomach contents. measured: "HCl is responsible for the high acidity (pH 1.5 to 3.5) of the stomach contents" (OpenStax Anatomy and Physiology 2e, 23.4 The Stomach; https://openstax.org/books/anatomy-and-physiology-2e/pages/23-4-the-stomach) */
  PH: [1.5, 3.5] as [number, number],
  /** how long the gastric phase of secretion lasts, hours. measured: "The gastric phase of secretion lasts 3 to 4 hours" (same section) */
  GASTRIC_PHASE: [3, 4] as [number, number],
  /** how often the surface lining is replaced, days. measured: "the surface epithelium of the stomach is completely replaced every 3 to 6 days" (same section) */
  REPLACED: [3, 6] as [number, number],
  /** the seconds one round of the diagram plays in */
  SHOWN: 24,
};
function secretion(): Motion {
  const mid = -Q.MUCOSA / 2, hours = (ACID.GASTRIC_PHASE[0] + ACID.GASTRIC_PHASE[1]) / 2;
  // the middle gland is cut open towards the viewer: its cells stand on the far wall, its lumen runs up the middle
  const from = [-330, -400, -480, -560, -660, -760], wall = (y: number, k: number): Vec3 => [(k % 2 ? 1 : -1) * 19, y, -6];
  const acid: Vec3[][] = from.map((y, k) => [wall(y, k), [(k % 2 ? 3 : -3), y + 14, -2], [0, -230, 0], [(k % 2 ? 8 : -8), -80, 4], [(k % 2 ? 22 : -22), 34, 8]]);
  const tide: Vec3[][] = from.slice(0, 4).map((y, k) => { const sx = k % 2 ? 1 : -1; return [[sx * 22, y, -14], [sx * 36, y + 20, 8], [sx * 45, y + 60, 24], [sx * 45, y + 190, 24]] as Vec3[]; });
  const enzyme: Vec3[][] = [-900, -860, -810].map((y, k) => [[(k % 2 ? 14 : -14), y, -10], [0, y + 30, 0], [0, -500, 0], [0, -230, 0], [(k % 2 ? 6 : -6), -60, 4], [(k % 2 ? 18 : -18), 34, 8]] as Vec3[]);
  const on = (from0: number, to: number, c: Vec3, most = 0.8): Key[] => [{ at: 0, color: c, tint: 0 }, { at: from0, color: c, tint: 0 }, { at: from0 + 0.05, color: c, tint: most }, { at: to, color: c, tint: most }, { at: Math.min(1, to + 0.06), color: c, tint: 0 }];
  const gland: [Vec3, Vec3] = [[-60, -720, -30], [60, -250, 40]], pit: [Vec3, Vec3] = [[-70, -300, -40], [70, 60, 40]];
  return {
    kind: 'schematic', seconds: hours * 3600, shown: ACID.SHOWN, loop: true, uneven: true, span: 'The gastric phase of secretion after a meal',
    units: { per: Q.U, origin: [0, 1.2 - mid * Q.U, 0] },
    note: `A diagram of how one gland makes acid: the order of the steps is the textbook chain of cause. The dots stand for ions and enzyme molecules, drawn many thousands of times too large, on paths that are drawn; the glow on a kind of cell marks it as active. The numbers in the text (pH ${ACID.PH[0]} to ${ACID.PH[1]}, a gastric phase of ${ACID.GASTRIC_PHASE[0]} to ${ACID.GASTRIC_PHASE[1]} hours, a surface replaced every ${ACID.REPLACED[0]} to ${ACID.REPLACED[1]} days) are from OpenStax Anatomy and Physiology.`,
    scale: `No step here is timed. In life the steps shown one after another all go on together, without pause, for the ${ACID.GASTRIC_PHASE[0]} to ${ACID.GASTRIC_PHASE[1]} hours that food is in the stomach; the order shown is the order of cause, not a timetable.`,
    phases: [
      { at: 0, name: 'The signals: acetylcholine, gastrin, histamine', look: ['Enteroendocrine cells', 'Parietal cells'],
        text: 'Food stretches the stomach and raises its pH. The vagus nerve releases acetylcholine, G cells of the antrum release gastrin into the blood, and both make the enteroendocrine (ECL) cells beside the glands release histamine. All three act on the parietal cells, and together they do far more than any one alone.' },
      { at: 0.14, name: 'The proton pump', frame: gland,
        text: `Inside the parietal cell carbonic anhydrase makes carbonic acid from CO₂ and water; it splits into H⁺ and HCO₃⁻. The H⁺/K⁺ ATPase (the proton pump) drives H⁺ into the lumen of the gland in exchange for K⁺, against an enormous gradient, which is why these cells are packed with mitochondria. Cl⁻ follows through its own channel: HCl, and a pH of ${ACID.PH[0]} to ${ACID.PH[1]} in the stomach.` },
      { at: 0.32, name: 'Bicarbonate to the blood: the alkaline tide', frame: gland,
        text: 'The HCO₃⁻ left behind leaves the other side of the cell in exchange for the Cl⁻ it needs, and is carried off by the capillaries. Blood leaving a secreting stomach is therefore more alkaline than the blood that reached it: the alkaline tide.' },
      { at: 0.48, name: 'Pepsinogen becomes pepsin',
        text: 'Chief cells at the bottom of the gland release pepsinogen, an inactive enzyme (a zymogen), so that it does not digest the cell that makes it. Acid in the lumen cuts it to pepsin, which then activates more pepsinogen and begins the digestion of protein. Pepsin works best at low pH and stops working in the duodenum.' },
      { at: 0.68, name: 'The lining protects itself', frame: pit,
        text: `The surface mucous cells cover the lining with mucus rich in bicarbonate, so the pH at the cells stays near neutral while the lumen is strongly acid; tight junctions seal the cells together, and the whole surface is replaced every ${ACID.REPLACED[0]} to ${ACID.REPLACED[1]} days. Where this barrier fails (Helicobacter pylori, NSAIDs), an ulcer forms.` },
      { at: 0.86, name: 'Shut-off',
        text: 'As the stomach empties and its pH falls, D cells release somatostatin, which holds back the G cells, the ECL cells and the parietal cells themselves: negative feedback. Acid reaching the duodenum adds secretin and nervous reflexes that slow the stomach further. Drugs do the same at two points: H₂ blockers at the histamine receptor, proton-pump inhibitors at the pump.' },
    ],
    tracks: [
      { kind: 'keys', part: 'Enteroendocrine cells', glow: 0.6, keys: on(0.02, 0.8, [1, 0.9, 0.4], 0.8) },
      { kind: 'keys', part: 'Parietal cells', glow: 0.15, keys: on(0.1, 0.84, [1, 0.5, 0.3], 0.4) },
      { kind: 'keys', part: 'Chief cells', glow: 0.15, keys: on(0.46, 0.84, [0.5, 0.6, 1], 0.4) },
      { kind: 'keys', part: 'Surface mucous cells', glow: 0.15, keys: on(0.66, 0.9, [0.6, 0.9, 1], 0.45) },
      { kind: 'flow', name: 'Hydrogen ions (H⁺)', paths: acid, count: 170, radius: 5.5, colors: [[1, 0.85, 0.2]], spread: 7, brightness: 1.8, emit: [0.14, 0.82], life: 0.14 },
      { kind: 'flow', name: 'Chloride ions (Cl⁻)', paths: acid, count: 120, radius: 5.5, colors: [[0.45, 0.95, 0.45]], spread: 8, brightness: 1.8, emit: [0.17, 0.83], life: 0.14 },
      { kind: 'flow', name: 'Bicarbonate (HCO₃⁻) to the blood', paths: tide, count: 100, radius: 5.5, colors: [[0.4, 0.65, 1]], spread: 5, brightness: 1.8, emit: [0.32, 0.84], life: 0.12 },
      { kind: 'flow', name: 'Pepsinogen (blue) becoming pepsin (red)', paths: enzyme, count: 80, radius: 6.5, brightness: 1.8, colors: [[0.4, 0.5, 1], [0.4, 0.5, 1], [0.7, 0.4, 0.8], [1, 0.3, 0.25], [1, 0.3, 0.25]], spread: 5, emit: [0.48, 0.82], life: 0.16 },
    ],
  };
}

export const scene: MicroScene = {
  key: 'gastric', title: 'Stomach lining: pits and glands', view: [0.25, 0.15, 1], study: ['digestive'], organ: ['Digestive canal'], build: gastric, motion: secretion(),
  names: ["Surface mucous cells", "Isthmus: the stem cells", "Mucous neck cells", "Parietal cells", "Chief cells", "Enteroendocrine cells", "Capillaries", "Muscularis mucosae"],
  of: (o) => /^stomach/i.test(o.name),
  blurb: 'Three gastric glands: mucous cells at the top, acid-making parietal cells, enzyme-making chief cells at the bottom.',
};
