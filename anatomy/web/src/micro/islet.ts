import * as THREE from 'three';
import { blob, rng, merge, V, tube, coil as coilIn, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The pancreas: an islet of Langerhans among the acini. In micrometres, then enlarged by one factor. "reference":
 * the usual value of histology texts (see the README for which were checked against a source).
 */
const P = {
  /** metres of the scene per micrometre: 800 times life size */
  U: 8e-4,
  /** islet, across. measured: mean islet diameter 113.83 +/- 7.05 um (perimeter method) or 104.02 +/- 5.67 um (area method), whole healthy human pancreas; islets binned 50-300 um (Ionescu-Tirgoviste et al. 2015, Sci Rep (PMC4586491); Bosco et al. 2010, Diabetes (PMC2857900); https://pmc.ncbi.nlm.nih.gov/articles/PMC4586491/) */
  ISLET: 120,
  /** an islet cell. measured: average islet cell volume 805 +/- 9 um3 (range 632-895); beta cell in native pancreas about 1000 um3 (Pisania et al. 2010, Lab Invest (PMC2966538); https://pmc.ncbi.nlm.nih.gov/articles/PMC2966538/) */
  CELL: 10,
  /** shares of the islet's cells. measured: human islets: ~60% beta cells, ~30% alpha cells, remainder delta cells (<10%), PP cells (<5%) and epsilon cells (Ionescu-Tirgoviste et al. 2015, Sci Rep (PMC4586491), summarising detailed human studies; https://pmc.ncbi.nlm.nih.gov/articles/PMC4586491/) */
  SHARE: [0.6, 0.3, 0.1] as [number, number, number],
  /** acinus, across, and its cells. measured: acinus 33.5-41.2 um across, acinar cell height 13.4-15.7 um (buffalo fetus); mouse acinar unit 1194 um2 (about 39 um across), acinar cell 208 um2 (about 16 um) (Gupta, Uppal et al. 2016, Vet Med Int (buffalo fetal pancreas); J Cachexia Sarcopenia Muscle, PMC12512902 (mouse controls); https://pmc.ncbi.nlm.nih.gov/articles/PMC4770157/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC12512902/). Animal data only (no normal human morphometry found) */
  ACINUS: 40,
  /** capillary. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
};

function islet() {
  const { U } = P, rand = rng(61), R = P.ISLET / 2, r = P.CELL / 2;
  const coil = (start: THREE.Vector3, dir: THREE.Vector3, centre: THREE.Vector3, radius: number, length: number, exit: THREE.Vector3, sep: number) => coilIn(rand, start, dir, centre, radius, length, exit, sep, [], 6);
  // capillaries winding through the islet
  const capPaths: THREE.Vector3[][] = [];
  for (let k = 0; k < 4; k++) { const a = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(R + 14), b = a.clone().negate().add(V(rand() * 30 - 15, rand() * 30 - 15, rand() * 30 - 15)); capPaths.push(coil(a, a.clone().negate(), V(0, 0, 0), R * 0.9, 260, b, 22)); }
  const nearCap = (p: THREE.Vector3) => capPaths.some((path) => path.some((q) => q.distanceTo(p) < r + P.CAP / 2 + 0.5));
  // the cells: packed at random, a quarter of the ball left out towards the viewer
  const cellsAt: THREE.Vector3[] = [], grid = new Map<string, THREE.Vector3[]>(), key = (p: THREE.Vector3) => `${Math.floor(p.x / 10)}|${Math.floor(p.y / 10)}|${Math.floor(p.z / 10)}`;
  for (let k = 0; k < 60000 && cellsAt.length < 1400; k++) {
    const p = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(2 * R);
    if (p.length() > R - r * 0.6 || (p.x > 0 && p.z > 0 && p.y > -R * 0.2) || nearCap(p)) continue;
    let ok = true;
    for (let dx = -1; dx <= 1 && ok; dx++) for (let dy = -1; dy <= 1 && ok; dy++) for (let dz = -1; dz <= 1 && ok; dz++) for (const q of grid.get(`${Math.floor(p.x / 10) + dx}|${Math.floor(p.y / 10) + dy}|${Math.floor(p.z / 10) + dz}`) ?? []) if (q.distanceTo(p) < P.CELL * 0.93) { ok = false; break; }
    if (!ok) continue;
    cellsAt.push(p); const l = grid.get(key(p)); if (l) l.push(p); else grid.set(key(p), [p]);
  }
  const kinds: THREE.BufferGeometry[][] = [[], [], []], seen: THREE.Vector3[] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  const ball = blob(r, r, r, 0, 0, 0, 7);
  for (const p of cellsAt) { const t = rand(), k = t < P.SHARE[0] ? 0 : t < P.SHARE[0] + P.SHARE[1] ? 1 : 2; kinds[k].push(ball.clone().translate(p.x, p.y, p.z)); if (p.z + p.x * 0.3 > seen[k].z + seen[k].x * 0.3 && p.x < 0) seen[k] = p; }
  // the acini round about: each a cluster of wedge-shaped cells round a small lumen, with a ductule leaving it
  const acini: THREE.BufferGeometry[] = [], ducts: THREE.BufferGeometry[] = [], AR = P.ACINUS / 2, main = [V(-R - 95, -R - 60, -40), V(-20, -R - 78, -20), V(R + 80, -R - 55, 10)];
  let acAt = V(0, 0, 0), duAt = V(0, 0, 0);
  for (let k = 0; k < 14; k++) {
    const d = V(rand() - 0.5, rand() * 0.9 - 0.75, rand() - 0.6).normalize(), c = d.clone().multiplyScalar(R + AR + 10 + rand() * 22);
    for (let j = 0; j < 9; j++) { const e = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(); acini.push(blob(7.5, 7.5, 7.5, c.x + e.x * (AR - 8), c.y + e.y * (AR - 8), c.z + e.z * (AR - 8), 7)); }
    const t = Math.min(1, Math.max(0, (c.x + R + 95) / (2 * R + 175))), on = main[0].clone().lerp(main[1], Math.min(1, t * 2)).lerp(main[2], Math.max(0, t * 2 - 1));
    ducts.push(tube([c, c.clone().lerp(on, 0.5).add(V(0, -6, 0)), on], 2.2, 5, 4));
    if (c.z > acAt.z) { acAt = c.clone().add(V(0, 0, AR)); duAt = c.clone().lerp(on, 0.5).add(V(0, -6, 2.5)); }
  }
  ducts.push(tube(main, 6, 8, 6));
  const caps = capPaths.map((p) => tube(p, P.CAP / 2, 6, 2));
  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, pct = (k: number) => Math.round((kinds[k].length / cellsAt.length) * 100);
  const parts: MicroPart[] = [
    { id: 'micro-is-beta', name: 'Beta cells', kind: `${um(P.CELL)} · ${pct(0)}% of the islet here`, cls: 'gland', color: [0.75, 0.55, 0.15], geometry: fin(merge(kinds[0])), label: at(seen[0].clone().add(V(0, 0, r))),
      clue: 'The most numerous cells of the islet. They release their hormone when blood glucose rises, and it makes muscle, fat and liver take glucose up and store it.',
      description: 'The majority of the islet. They secrete insulin when blood glucose rises: glucose enters, ATP rises, potassium channels close, the cell depolarizes, calcium enters and insulin is released. Insulin makes muscle and fat take up glucose (by putting GLUT4 carriers in their membranes) and makes the liver store it as glycogen; it promotes the building of fat and protein. Type 1 diabetes is the autoimmune destruction of these cells; in type 2 the tissues respond poorly to insulin.' },
    { id: 'micro-is-alpha', name: 'Alpha cells', kind: `${um(P.CELL)} · ${pct(1)}%`, cls: 'gland', color: [0.75, 0.25, 0.3], geometry: fin(merge(kinds[1])), label: at(seen[1].clone().add(V(0, 0, r))),
      clue: 'They release their hormone when blood glucose falls, and it makes the liver break down glycogen and make new glucose.',
      description: 'They secrete glucagon when blood glucose falls. Glucagon acts on the liver: glycogen is broken down and new glucose is made (gluconeogenesis), and blood glucose rises. Insulin and glucagon are antagonists; each is controlled by negative feedback through the glucose level itself.' },
    { id: 'micro-is-delta', name: 'Delta cells', kind: `${um(P.CELL)} · ${pct(2)}%`, cls: 'gland', color: [0.3, 0.55, 0.75], geometry: fin(merge(kinds[2])), label: at(seen[2].clone().add(V(0, 0, r))),
      clue: 'The fewest. Their hormone is a brake: it holds back the release of both of the other two, and slows the gut.',
      description: 'They secrete somatostatin, which inhibits the release of both insulin and glucagon and slows digestion and absorption.' },
    { id: 'micro-is-capillary', name: 'Capillaries', kind: `${um(P.CAP)} across`, cls: 'artery', color: [0.75, 0.12, 0.1], geometry: fin(merge(caps)), label: at(capPaths[0][0]),
      clue: 'The hormones are released straight into these: an endocrine gland has no duct. Their walls are full of pores to let the hormones through.',
      description: 'An islet is richly supplied with capillaries whose walls are full of pores (fenestrated). Its cells release their hormones into the blood, not into a duct: that is what endocrine means. The blood leaves by the portal vein, so the liver receives the hormones first and at the highest concentration.' },
    { id: 'micro-is-acinus', name: 'Acinar cells', kind: `acinus ${um(P.ACINUS)} across`, cls: 'organ', color: [0.6, 0.3, 0.4], geometry: fin(merge(acini)), label: at(acAt),
      clue: 'The other, far larger part of the organ: clusters of cells that make digestive enzymes and release them into ducts, most of them as inactive precursors.',
      description: 'The exocrine pancreas, about 98 per cent of the organ: clusters (acini) of cells that make digestive enzymes and release them into ducts. Amylase and lipase are made active; the proteases are made as inactive zymogens (trypsinogen, chymotrypsinogen), so they do not digest the pancreas itself. Enteropeptidase in the duodenum turns trypsinogen into trypsin, which activates the rest. CCK from the duodenum triggers the release.' },
    { id: 'micro-is-duct', name: 'Pancreatic ducts', kind: 'ductules and a duct', cls: 'gland', color: [0.4, 0.62, 0.3], geometry: fin(merge(ducts)), label: at(duAt),
      clue: 'They carry the enzymes to the duodenum, and their own cells add bicarbonate to neutralize the acid arriving from the stomach.',
      description: 'The ductules that drain the acini, joining into ducts that lead to the main pancreatic duct and the duodenum. The duct cells add a bicarbonate-rich fluid, when secretin signals that acid has arrived, which neutralizes the stomach\'s acid so the enzymes can work.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The islet is ${P.ISLET} µm across with ${cellsAt.length} cells of ${P.CELL} µm drawn (a quarter is cut away); textbooks give the pancreas about a million islets (measured estimates run from about 3 to 15 million).`,
    'Simplified: the cells are balls; which cell is of which kind is assigned at random in the stated proportions (in man the kinds are intermingled; in rodents the beta cells form the core).',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'islet', title: 'Pancreatic islet', view: [0.3, 0.2, 1], organ: ['Digestive canal'], study: ['endocrine', 'digestive'], build: islet,
  names: ["Beta cells", "Alpha cells", "Delta cells", "Capillaries", "Acinar cells", "Pancreatic ducts"],
  of: (o) => /pancreas/i.test(o.name),
  blurb: 'An islet of Langerhans, cut open, among the enzyme-making acini of the pancreas.',
};
