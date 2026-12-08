import * as THREE from 'three';
import { blob, rng, merge, V, tube, type MicroPart, type MicroScene } from './kit.ts';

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
};

function gastric() {
  const { U } = Q, rand = rng(53);
  const surf: THREE.BufferGeometry[] = [], neck: THREE.BufferGeometry[] = [], par: THREE.BufferGeometry[] = [], chief: THREE.BufferGeometry[] = [], endo: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [];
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
      description: 'A single layer of tall cells covering the surface and lining the pits. They secrete thick mucus and bicarbonate, which hold a neutral layer against the wall while the lumen is at pH 1 to 2. They are replaced every few days. When this defence fails (often with the bacterium H. pylori, or NSAIDs) the result is an ulcer.' },
    { id: 'micro-ga-neck', name: 'Mucous neck cells', kind: 'with the stem cells', cls: 'organ', color: [0.6, 0.55, 0.3], geometry: fin(merge(neck)), label: at(best.neck, Q.MUCOUS / 2),
      clue: 'In the narrow part of the gland just below the pit, among the stem cells that renew the whole lining, upward and downward.',
      description: 'Cells in the neck of the gland that secrete a thinner mucus. Among them are the stem cells: their daughters move up to renew the surface cells and down to renew the gland.' },
    { id: 'micro-ga-parietal', name: 'Parietal cells', kind: `${um(Q.PARIETAL)} · acid`, cls: 'organ', color: [0.8, 0.3, 0.3], geometry: fin(merge(par)), label: at(best.par, Q.PARIETAL / 2),
      clue: 'Large cells bulging from the upper part of the gland. They pump out hydrochloric acid, and make the factor needed to absorb vitamin B12.',
      description: 'Large cells packed with mitochondria. They secrete hydrochloric acid: a proton pump (H+/K+ ATPase) drives H+ into the lumen, and chloride follows; the bicarbonate left over goes into the blood. The acid kills microbes, unfolds proteins and turns pepsinogen into pepsin. They also secrete intrinsic factor, needed to absorb vitamin B12 in the ileum. Switched on by gastrin, histamine and acetylcholine (the vagus).' },
    { id: 'micro-ga-chief', name: 'Chief cells', kind: `${um(Q.CHIEF)} · pepsinogen`, cls: 'organ', color: [0.35, 0.4, 0.7], geometry: fin(merge(chief)), label: at(best.chief, Q.CHIEF / 2),
      clue: 'The commonest cells of the deep part of the gland. They release an inactive enzyme that the acid switches on to start digesting protein.',
      description: 'Cells of the base of the gland, full of rough ER and secretory granules. They release pepsinogen, an inactive precursor (a zymogen); acid cuts it to pepsin, which begins the digestion of protein and works best at pH 2. Making the enzyme inactive protects the cell that makes it.' },
    { id: 'micro-ga-endo', name: 'Enteroendocrine cells', kind: `${um(Q.ENDO)} · hormones`, cls: 'organ', color: [0.8, 0.65, 0.2], geometry: fin(merge(endo)), label: at(best.endo, Q.ENDO / 2),
      clue: 'Scattered small cells that secrete not into the stomach but into the blood and the tissue around them: gastrin, histamine, somatostatin.',
      description: 'Scattered small cells that release signals into the blood and the nearby tissue, not into the lumen. G cells (mostly in the antrum, near the outlet) release gastrin, which stimulates acid; ECL cells release histamine, which acts on the parietal cells next to them; D cells release somatostatin, which turns acid secretion down.' },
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
    'Simplified: the cells are balls; each pit in life receives several glands, and the glands branch; the mucus itself is not drawn.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'gastric', title: 'Stomach lining: pits and glands', view: [0.25, 0.15, 1], study: ['digestive'], organ: ['Digestive canal'], build: gastric,
  names: ["Surface mucous cells", "Mucous neck cells", "Parietal cells", "Chief cells", "Enteroendocrine cells", "Capillaries", "Muscularis mucosae"],
  of: (o) => /^stomach/i.test(o.name),
  blurb: 'Three gastric glands: mucous cells at the top, acid-making parietal cells, enzyme-making chief cells at the bottom.',
};
