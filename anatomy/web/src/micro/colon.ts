import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, ico, weld, type MicroPart, type MicroScene, type Motion, type Vec3 } from './kit.ts';

/**
 * The lining of the large intestine. In micrometres, then enlarged by one factor. "reference": the usual value of
 * histology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const K = {
  /** metres of the scene per micrometre: 800 times life size */
  U: 8e-4,
  /** a crypt: depth, how far apart they stand, and width. measured: colon: crypt depth 433 um, crypt diameter 74 um (Dutton et al. 2018, Trends Biotechnol, Table 1 Characteristics of the normal human intestinal epithelium (PMC6571163); https://pmc.ncbi.nlm.nih.gov/articles/PMC6571163/) */
  CRYPT: [460, 95, 74] as [number, number, number],
  /** cells of a crypt: in a column from mouth to base, and round its circumference; the width of a cell follows from these. measured: 82 cells in height and 41 in circumference, about 2000 cells in all (Potten et al. 1992, Gut 33:71, abstract; https://pubmed.ncbi.nlm.nih.gov/1740282/) */
  COUNT: [82, 41] as [number, number],
  /** how far a cell reaches from the outside of the crypt towards its lumen. measured: 15.1 um (arXiv 1405.1386, quoting Halm and Halm) */
  TALL: 15,
  /** goblet cell, across. measured: 13 um wide (and 25 long), in cells grown from human colon stem cells (Villegas-Novoa et al. 2026, ACS Biomater Sci Eng; https://pmc.ncbi.nlm.nih.gov/articles/PMC13169368/) */
  GOBLET: 13,
  /** capillary; muscle layer under the crypts. measured: mean vessel diameter in normal colorectal mucosa 8.5 +/- 0.9 um (confocal endomicroscopy); 7.6 +/- 1.5 um by CD34 immunohistochemistry (cited) (Cartana et al. 2012, PLoS One (PMC3532115); https://pmc.ncbi.nlm.nih.gov/articles/PMC3532115/). MUSCLE (40): no human muscularis mucosae thickness found; a search snippet gave rabbit values only (about 7.5 um in caecum to 115 um in rectum, PMC6656812) */
  CAP: 8, MUSCLE: 40,
  /** the inner layer of mucus, which bacteria do not enter. measured: 200-300 um thick in the human colon; about 50 um in the mouse (Pelaseyed et al. 2014, Immunol Rev; https://pmc.ncbi.nlm.nih.gov/articles/PMC4281373/) */
  MUCUS: 200,
  /** a bacterium: length. measured: E. coli: diameter of about 1 um, length of about 2 um (Milo & Phillips, Cell Biology by the Numbers: How big is an E. coli cell; https://book.bionumbers.org/how-big-is-an-e-coli-cell-and-what-is-its-mass/). BioNumbers database itself was unreachable; search snippets from it gave 1.78 +/- 0.54 um (SEM) and 2.85 +/- 0.66 um (phase contrast) for length */
  BACTERIUM: 2,
  /** how many times too large the bacteria are drawn */
  BACTERIA_DRAWN: 2,
  /** the lymphoid nodule as drawn: far too small. Real ones in the human colon average 0.7-0.8 mm across, range 0.5-2 mm (Nascimbeni et al. 2005, Mod Pathol 18:681), wider than this whole block */
  NODULE_DRAWN: 150,
};

function colon() {
  const { U } = K, rand = rng(43), depth = K.CRYPT[0], xs = [-K.CRYPT[1], 0, K.CRYPT[1]];
  const abs: THREE.BufferGeometry[] = [], gob: THREE.BufferGeometry[] = [], stem: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], muscle: THREE.BufferGeometry[] = [], bact: THREE.BufferGeometry[] = [];
  const best: Record<string, THREE.Vector3 & { s?: number }> = {}, note = (k: string, p: THREE.Vector3, gi: number) => { const s = p.z + (gi === 1 ? 30 - Math.abs(p.z) * 3 : 0); if (!best[k] || s > best[k].s!) best[k] = Object.assign(p.clone(), { s }); };
  const pitch = depth / K.COUNT[0], out = K.CRYPT[2] / 2, rIn = out - K.TALL / 2, wide = (2 * Math.PI * rIn) / K.COUNT[1];
  const one = (a: number, rc: number, w: number) => ico(1).scale(K.TALL / 2, pitch / 2 + 0.3, w / 2 + 0.3).rotateY(-a);
  xs.forEach((gx, gi) => {
    for (let row = 0; row < K.COUNT[0]; row++) {
      const y = -(row + 0.5) * pitch, up = y + depth, close = up < 30 ? Math.sqrt(1 - Math.pow((30 - up) / 30, 2)) : 1, rc = (rIn + 5 * Math.max(0, 1 + y / 50)) * Math.max(0.35, close), n = Math.max(8, Math.round(K.COUNT[1] * Math.max(0.35, close)));
      for (let k = 0; k < n; k++) {
        const a = ((k + (row % 2) / 2) / n) * 2 * Math.PI; if (gi === 1 && Math.sin(a) > 0.25) continue;
        const p = V(gx + rc * Math.cos(a), y, rc * Math.sin(a)), t = -y / depth, h = rand(), w = (2 * Math.PI * rc) / n;
        if (t > 0.94) { stem.push(one(a, rc, w).translate(p.x, p.y, p.z)); note('stem', p.clone().add(V(0, 0, K.TALL / 2)), gi); }
        else if (h < 0.035 + 0.06 * t) { gob.push(blob(K.GOBLET / 2, K.GOBLET / 2, K.GOBLET / 2, p.x, p.y, p.z, 8)); if (t > 0.3 && t < 0.7) note('gob', p, gi); }
        else { abs.push(one(a, rc, w).translate(p.x, p.y, p.z)); if (t < 0.4 && t > 0.15) note('abs', p.clone().add(V(0, 0, K.TALL / 2)), gi); }
      }
    }
  });
  for (let x = -138; x <= 138; x += wide + 1) for (let z = -42; z <= 42; z += wide + 1) { if (xs.some((gx) => Math.hypot(x - gx, z) < out + 5)) continue; abs.push(ico(1).scale(wide / 2 + 0.5, K.TALL / 2, wide / 2 + 0.5).translate(x, 2, z)); }
  for (const x of [-142, -47, 47, 142]) for (const z of [26, -26]) caps.push(tube([V(x, -depth - 4, z), V(x + 4, -330, z - 3), V(x - 4, -180, z + 3), V(x, -20, z)], K.CAP / 2, 6, 5));
  for (const y of [-150, -340]) caps.push(tube([V(-142, y, 26), V(-47, y + 10, 28), V(47, y - 8, 26), V(142, y, 26)], K.CAP / 2, 6, 4));
  for (let r = 0; r < Math.round(K.MUSCLE / 11); r++) for (let z = -44 + (r % 2) * 5.5; z <= 44; z += 11) muscle.push(new THREE.CylinderGeometry(5.2, 5.2, 300, 6).rotateZ(Math.PI / 2).translate(0, -depth - 14 - r * 11, z));
  const bl = K.BACTERIUM * K.BACTERIA_DRAWN; let bAt = V(0, 0, -99);
  for (let k = 0; k < 420; k++) { const p = V(-140 + rand() * 280, 14 + K.MUCUS + rand() * 70, -42 + rand() * 84), d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(bl / 2); bact.push(stick(p.clone().sub(d), p.clone().add(d), bl * 0.22, 4, true)); if (p.z > bAt.z && p.y < 14 + K.MUCUS + 20) bAt = p; }
  const nc = V(-47, -depth - 36, 0), nodule = blob(K.NODULE_DRAWN / 2, K.NODULE_DRAWN / 2 * 0.4, K.NODULE_DRAWN / 2 * 0.5, nc.x, nc.y, nc.z, 14);

  const mid = (-depth - K.MUSCLE + 14 + K.MUCUS + 70) / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-cn-abs', name: 'Absorptive cells (colonocytes)', kind: `about ${Math.round(wide)} µm wide · crypts ${um(depth)} deep`, cls: 'organ', color: [0.72, 0.45, 0.42], geometry: fin(weld(abs)), label: at(best.abs, 0.5),
      clue: 'The cells covering the flat surface and the upper walls of the crypts. They take back salt, and water follows: by the end of this organ the liquid contents have become solid.',
      description: 'Columnar cells of the surface and crypts. They absorb sodium and chloride, and water follows by osmosis: of about nine litres of fluid that enter the gut each day, the small intestine takes back most and the colon most of the rest, leaving about a tenth of a litre in the stool. They also absorb the short-chain fatty acids and vitamin K that the bacteria make. There are no villi here and no digestive enzymes are secreted.' },
    { id: 'micro-cn-goblet', name: 'Goblet cells', kind: `${um(K.GOBLET)} · mucus`, cls: 'organ', color: [0.35, 0.55, 0.7], geometry: fin(merge(gob)), label: at(best.gob, K.GOBLET / 2),
      clue: 'Far more numerous here than in the small intestine. Their mucus eases the passage of the hardening contents and keeps the bacteria off the wall.',
      description: 'Mucus-secreting cells, much more numerous than in the small intestine and more so towards the rectum. The mucus lubricates the drying stool and forms the layer that keeps bacteria away from the lining.' },
    { id: 'micro-cn-stem', name: 'Stem cells', kind: 'at the base of each crypt', cls: 'organ', color: [0.8, 0.65, 0.2], geometry: fin(weld(stem)), label: at(best.stem, 0.5),
      clue: 'Dividing cells at the bottom of each crypt. Their daughters ride up the wall and are shed at the top within a week: one of the fastest turnovers in the body.',
      description: 'The stem cells at the base of each crypt renew the whole lining about every five days: cells move up the wall and are shed at the surface. Rapid division makes this lining a common site of cancer, and makes it sensitive to radiation and chemotherapy.' },
    { id: 'micro-cn-bact', name: 'Gut bacteria', kind: `${um(K.BACTERIUM)} long · drawn ${K.BACTERIA_DRAWN}× too large`, cls: 'organ', color: [0.4, 0.6, 0.3], geometry: fin(merge(bact)), label: at(bAt, 2),
      clue: 'Trillions of them live here, held away from the wall by mucus. They ferment what could not be digested, and make vitamin K and some B vitamins.',
      description: 'The gut flora: on the order of ten trillion bacteria, most of them in the colon and most unable to live in oxygen. They ferment fibre to short-chain fatty acids (which feed the colonocytes) and gas, make vitamin K and biotin, and crowd out harmful species. They live in the outer mucus; the inner layer, against the cells, is normally free of them. A symbiosis: mutualism.' },
    { id: 'micro-cn-cap', name: 'Capillaries', kind: `${um(K.CAP)} across`, cls: 'artery', color: [0.75, 0.14, 0.12], geometry: fin(merge(caps)), label: at(V(47, -190, 28), K.CAP / 2),
      clue: 'They carry off the water and salts that the lining takes back, to the portal vein and the liver.',
      description: 'The capillaries of the lamina propria, between the crypts. Blood from the colon drains, like the rest of the gut, to the portal vein and so first to the liver.' },
    { id: 'micro-cn-nodule', name: 'Lymphoid nodule', kind: 'drawn far too small: really 0.5–2 mm', cls: 'organ', color: [0.4, 0.4, 0.7], geometry: fin(nodule), label: at(nc.clone().add(V(0, 0, K.NODULE_DRAWN * 0.25))),
      clue: 'A cluster of lymphocytes in the wall, keeping watch on what lives in the gut. The appendix is packed with them.',
      description: 'Gut-associated lymphoid tissue: clusters of B and T cells in the lining that sample the gut contents and make IgA, the antibody secreted onto mucous surfaces. They are numerous in the colon and fill the wall of the appendix.' },
    { id: 'micro-cn-muscle', name: 'Muscularis mucosae', kind: `${um(K.MUSCLE)} thick`, cls: 'muscle', color: [0.6, 0.22, 0.2], geometry: fin(merge(muscle)), label: at(V(-100, -depth - 14, 44), 5),
      clue: 'The thin sheet of smooth muscle at the base of the crypts: the bottom of the lining.',
      description: 'The thin muscle layer at the base of the mucosa. Outside it are the submucosa and the main muscle coat, whose outer layer in the colon is gathered into three bands (the taeniae coli) that pucker the wall into pouches (haustra).' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the bacteria. Three crypts ${depth} µm deep, ${K.CRYPT[2]} µm wide and ${K.CRYPT[1]} µm apart, each ${K.COUNT[0]} cells from mouth to base and ${K.COUNT[1]} cells round, as counted in human crypts; the middle one is cut in half.`,
    `Not to scale: the bacteria are drawn ${K.BACTERIA_DRAWN} times too large, and far fewer than there are. The gap between them and the cells is the inner layer of mucus (about ${K.MUCUS} µm), which is not drawn. The lymphoid nodule is drawn far too small: real ones are 0.5 to 2 mm across, wider than this whole block.`,
    'Compare the small intestine: there, villi and digestion; here, a flat surface with deep crypts, many goblet cells, and absorption of water.',
  ];
  return { parts, facts };
}

/**
 * Renewal of the lining, as motion: one batch of cells followed from the base of a crypt to the surface, as if it had
 * been labelled at birth. From a source: how often the lining is replaced. Drawn: the band of colour that stands for the
 * batch, its even speed up the crypt, and where along the way each step is put.
 */
const RENEW = {
  /** how often the lining of the colon is replaced, days. measured: "epithelial turnover occurs every 5-7 d in the colon and every 3-5 d in the small intestine" (De Francesco et al. 2016, Cancer Biol Ther 17:889, legend of Figure 2 (a review); https://pmc.ncbi.nlm.nih.gov/articles/PMC5036414/) */
  DAYS: [5, 7] as [number, number],
  /** the seconds it plays in */
  SHOWN: 20,
  /** when the batch is drawn reaching the mouth of the crypt, as a share of the cycle. Drawn */
  CLIMB_DRAWN: 0.74,
};
function renewal(): Motion {
  const depth = K.CRYPT[0], mid = (-depth - K.MUSCLE + 14 + K.MUCUS + 70) / 2, days = (RENEW.DAYS[0] + RENEW.DAYS[1]) / 2, w = 0.09;
  // a band of colour that leaves the base at 0.06 and is `w` of the cycle long; each height sees it later
  const band = (c: [number, number, number], a: number) => Array.from({ length: 256 }, (_, k) => { const t = k / 255, u = t < 0.05 ? 0 : t < 0.07 ? (t - 0.05) / 0.02 : t < 0.07 + w ? 1 : t < 0.09 + w ? 1 - (t - 0.07 - w) / 0.02 : 0; return [c[0], c[1], c[2], a * u] as [number, number, number, number]; });
  const up = { origin: [0, -depth, 0] as Vec3, axis: [0, 1, 0] as Vec3, length: depth + 12, delay: RENEW.CLIMB_DRAWN };
  const shed: Vec3[][] = []; for (const gx of [-K.CRYPT[1], 0, K.CRYPT[1]]) for (const [dx, dz] of [[-46, 10], [46, -8], [-44, -24], [44, 26], [0, -44]]) shed.push([[gx + dx, 9, dz], [gx + dx * 1.05, 40, dz + 4], [gx + dx * 0.9 + 6, 95, dz + 10]]);
  const c: Vec3 = [1, 0.9, 0.3], top = 0.05 + RENEW.CLIMB_DRAWN;
  return {
    kind: 'schematic', seconds: days * 86400, shown: RENEW.SHOWN, loop: true, span: 'One renewal of the lining',
    units: { per: K.U, origin: [0, 1.2 - mid * K.U, 0] },
    note: `The bright band is one batch of cells, followed as if it had been labelled when it was born: a way of showing that the cells of a crypt are all on their way up. The lining of the colon being replaced every ${RENEW.DAYS[0]} to ${RENEW.DAYS[1]} days is from a published review; the band, its even speed and where each step falls along the crypt are drawn. The cells themselves are not redrawn moving: the colour passes over them. Shed cells are shown as dots of about a cell's size.`,
    phases: [
      { at: 0, name: 'Stem cells divide at the base', look: ['Stem cells'],
        text: 'At the bottom of every crypt sit a few stem cells. Each division keeps one daughter as a stem cell and sends the other upward, so the crypt is renewed for life from its base. (In the small intestine Paneth cells sit beside them; the colon has a few only in its first part, the caecum and ascending colon, and none beyond.)' },
      { at: 0.14, name: 'Transit-amplifying cells multiply', frame: [[-140, -470, -45], [140, -200, 45]],
        text: 'In the lower part of the crypt the daughters divide several times more as they are pushed upward by the cells born beneath them. This zone of rapid division is why the gut lining is hit hard by radiation and by drugs that kill dividing cells.' },
      { at: 0.38, name: 'Differentiation on the way up', frame: [[-140, -370, -45], [140, -70, 45]],
        text: 'Higher up the cells stop dividing and specialise: most become absorptive cells (colonocytes), which take up water and salts, and many become goblet cells, which secrete the mucus that lubricates the stool and keeps bacteria off the surface.' },
      { at: 0.7, name: 'At the surface: absorbing water', frame: [[-140, -210, -45], [140, 70, 45]],
        text: 'The cells reach the mouth of the crypt and spread over the flat surface between crypts, where they do most of their work. The colon has no villi: its job is to recover water and electrolytes, not to digest.' },
      { at: top + 0.06, name: 'Shed into the lumen', frame: [[-140, -130, -45], [140, 120, 45]],
        text: `After ${RENEW.DAYS[0]} to ${RENEW.DAYS[1]} days in all the oldest cells let go of their neighbours, die and are shed into the lumen, and are lost in the stool. Birth at the base and loss at the surface are balanced; when division outruns loss, a polyp grows.` },
    ],
    tracks: [
      { kind: 'deform', part: 'Absorptive cells (colonocytes)', mode: 'colour', ...up, colors: band([1, 0.9, 0.3], 0.9), glow: 0.5 },
      { kind: 'deform', part: 'Goblet cells', mode: 'colour', ...up, colors: band([1, 0.9, 0.3], 0.9), glow: 0.5 },
      { kind: 'keys', part: 'Stem cells', glow: 1, keys: [{ at: 0, color: c, tint: 0.2 }, { at: 0.04, color: c, tint: 1 }, { at: 0.1, color: c, tint: 1 }, { at: 0.18, color: c, tint: 0 }, { at: 0.95, color: c, tint: 0 }, { at: 1, color: c, tint: 0.2 }] },
      { kind: 'flow', name: 'Old cells shed from the surface', paths: shed, count: 45, radius: 6, colors: [[1, 0.9, 0.3], [0.6, 0.5, 0.3]], spread: 6, emit: [top + 0.06, top + 0.12], life: 0.08 },
    ],
  };
}

export const scene: MicroScene = {
  key: 'colon', title: 'Large intestine lining', view: [0.25, 0.15, 1], study: ['digestive'], organ: ['Digestive canal'], build: colon, motion: renewal(),
  names: ["Absorptive cells (colonocytes)", "Goblet cells", "Stem cells", "Gut bacteria", "Capillaries", "Lymphoid nodule", "Muscularis mucosae"],
  of: (o) => /colon|caecum|rectum/i.test(o.name) && !/^meso/i.test(o.name),
  blurb: 'The lining of the colon: straight crypts with no villi, absorptive and goblet cells, stem cells at the base, and the bacteria held off by mucus.',
};
