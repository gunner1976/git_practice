import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The wall of a bronchus. In micrometres, then enlarged by one factor. "reference": the usual value of histology
 * texts (see the README for which were checked against a source).
 */
const W = {
  /** metres of the scene per micrometre: 900 times life size */
  U: 9e-4,
  /** height of the lining, and width of one of its cells. measured: human trachea surface epithelium height 50-100 um (human distal airways 15 um) (Meyerholz and Reznikov 2022, Vet Pathol (PMC11441722), Table 1; https://pmc.ncbi.nlm.nih.gov/articles/PMC11441722/). CELL 8.4 (cell width) not covered by any source found: unchecked */
  EPI: 50, CELL: 8.4,
  /** cilia: length and width. measured: ~200 to 300 cilia per cell, each 0.2 to 0.3 um in diameter, 6 to 7 um long in the upper airways (about 4 um in smaller airways) (Tilley et al. 2015, Annu Rev Physiol (PMC4465242); https://pmc.ncbi.nlm.nih.gov/articles/PMC4465242) */
  CILIA: [6, 0.25] as [number, number],
  /** how many times too thick the cilia are drawn */
  CILIA_DRAWN: 2,
  /** one goblet cell among this many cells. measured: goblet cells 9% of surface epithelium in human trachea (0-2% in distal airways); adult airways up to 25% goblet cells, 50-70% ciliated (Meyerholz and Reznikov 2022, Vet Pathol (PMC11441722), Table 1; Schamberger et al. 2015, Sci Rep (PMC4313097); https://pmc.ncbi.nlm.nih.gov/articles/PMC11441722/) */
  GOBLET_IN: 6,
  /** from the surface of the lining down to the cartilage. measured: 364-454 um in the main bronchi of living people, by optical coherence tomography (Front Cell Infect Microbiol 2023, Table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC10720589/) */
  TO_CART: 400,
  /** how much of that depth the glands are given in the drawing; the loose tissue takes what the lining, muscle and glands leave */
  GLANDS_DRAWN: 110,
  /** how much of the cartilage plate is drawn: only its top. In the main bronchi of living people a plate is 0.9-1.25 mm thick by optical coherence tomography (Front Cell Infect Microbiol 2023, PMC10720589, Table 2) */
  CART_DRAWN: 260,
  /** the smooth muscle layer. measured: median 36 um (24-42) in 69 people without asthma, airways of all sizes together (James et al. 2009, Eur Respir J; https://pubmed.ncbi.nlm.nih.gov/19282340/) */
  MUSCLE: 40,
  /** capillary, and an acinus of the gland. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8, ACINUS: 40,
};

function airway() {
  const { U } = W, rand = rng(37), X = 150, Z = 50, yb = -W.EPI, ym = yb - (W.TO_CART - W.EPI - W.MUSCLE - W.GLANDS_DRAWN), yg = ym - W.MUSCLE, yc = yg - W.GLANDS_DRAWN;
  const cil: THREE.BufferGeometry[] = [], cells: THREE.BufferGeometry[] = [], gob: THREE.BufferGeometry[] = [], basal: THREE.BufferGeometry[] = [];
  let gAt = V(0, 0, -99), bAt = V(0, 0, -99);
  const duct = V(96, 0, 12);
  for (let i = 0, x = -X + 4.2; x < X; x += W.CELL, i++) for (let j = 0, z = -Z + 4.2; z < Z; z += W.CELL, j++) {
    if (Math.hypot(x - duct.x, z - duct.z) < 9) continue;
    if (rand() < 1 / W.GOBLET_IN) { gob.push(stick(V(x, yb, z), V(x, -20, z), 1.8, 6, true, 4), blob(4.1, 10, 4.1, x, -10, z, 8)); if (z > gAt.z) gAt = V(x, -12, z + 4.1); }
    else {
      cells.push(stick(V(x, yb, z), V(x, 0, z), 2.4, 6, true, 4));
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) cil.push(stick(V(x + a * 2.5, 0, z + b * 2.5), V(x + a * 2.5 + 1.4, W.CILIA[0], z + b * 2.5), (W.CILIA[1] * W.CILIA_DRAWN) / 2, 3));
    }
    if ((i + j) % 2 === 0) { basal.push(blob(3.6, 3.2, 3.6, x + 4.2, yb + 3.6, z + 4.2, 6)); if (z + 4.2 > bAt.z && z + 4.2 < Z + 1) bAt = V(x + 4.2, yb + 3.6, z + 7.8); }
  }
  const mucus = [[-90, 22, 44, 30], [20, -18, 52, 24], [105, 26, 30, 20], [-40, -30, 30, 16]].map(([x, z, rx, rz]) => blob(rx, 2.2, rz, x, W.CILIA[0] + 2.4, z, 16));
  const caps = [tube([V(-X, yb - 22, 30), V(-50, yb - 30, 34), V(60, yb - 18, 30), V(X, yb - 26, 32)], W.CAP / 2, 6, 4), tube([V(-X, yb - 34, -20), V(-30, yb - 24, -24), V(70, yb - 36, -18), V(X, yb - 28, -22)], W.CAP / 2, 6, 4), tube([V(-60, yb - 28, -Z), V(-56, yb - 20, 0), V(-62, yb - 30, Z)], W.CAP / 2, 6, 4)];
  const muscle: THREE.BufferGeometry[] = [];
  for (let z = -40; z <= 40; z += 20) muscle.push(new THREE.CylinderGeometry(10, 10, 2 * X, 8).rotateZ(Math.PI / 2).translate(0, ym - 18, z), new THREE.CylinderGeometry(10, 10, 2 * X, 8).rotateZ(Math.PI / 2).translate(0, ym - 40, z + 10 > Z - 10 ? z - 10 : z + 10));
  const gland: THREE.BufferGeometry[] = [tube([V(86, yg - 40, 20), V(92, ym - 30, 14), V(96, yb - 10, 12), V(duct.x, 0, duct.z)], 6, 8, 5)];
  for (const [x, y, z] of [[60, -55, 28], [96, -62, 34], [130, -50, 26], [76, -90, 30], [114, -92, 32], [50, -24, 18], [128, -18, 16], [92, -28, 30]]) gland.push(blob(W.ACINUS / 2, W.ACINUS / 2, W.ACINUS / 2, x, yg + y + 10, z, 10));
  const cart = new THREE.BoxGeometry(2 * X, W.CART_DRAWN, 2 * Z).translate(0, yc - W.CART_DRAWN / 2, 0), chon: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 16; k++) { const x = -130 + (k % 8) * 37 + rand() * 12, y = yc - 40 - Math.floor(k / 8) * 110 - rand() * 60; chon.push(blob(9, 7, 3, x, y, Z, 10), blob(8, 7, 3, x + 15, y + 5, Z, 10)); }

  const mid = (yc - W.CART_DRAWN) / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, (y - mid) * U + lift, z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-aw-cilia', name: 'Cilia', kind: `${um(W.CILIA[0])} long · drawn ${W.CILIA_DRAWN}× too thick`, cls: 'organ', color: [0.8, 0.7, 0.3], geometry: fin(merge(cil)), label: at(-70, W.CILIA[0], Z - 4),
      clue: 'Hair-like projections that beat in waves, always towards the throat, carrying the layer of mucus and whatever is stuck in it up and out of the lungs.',
      description: 'Each ciliated cell carries 200 to 300 cilia, which beat about ten times a second in coordinated waves towards the throat: the mucociliary escalator. The mucus, with the dust and microbes caught in it, is carried up to be swallowed or coughed out. Each cilium has the "9 + 2" core of microtubules, bent by dynein; smoking paralyses and then destroys them. Nine are drawn on each cell, twice as thick as life.' },
    { id: 'micro-aw-cell', name: 'Ciliated cells', kind: `lining ${um(W.EPI)} tall`, cls: 'organ', color: [0.72, 0.45, 0.42], geometry: fin(merge(cells)), label: at(-110, -22, Z - 2),
      clue: 'The tall cells that make up most of the lining of the airway from the nose down to the small bronchioles. Every one reaches the basement membrane, though they look layered.',
      description: 'The lining of the airways from the nose to the bronchioles: respiratory epithelium, called pseudostratified ciliated columnar. The nuclei lie at several heights, so it looks layered, but every cell rests on the basement membrane. Further down it thins: cuboidal in the bronchioles, and flat (simple squamous, for diffusion) in the alveoli.' },
    { id: 'micro-aw-goblet', name: 'Goblet cells', kind: `one cell in ${W.GOBLET_IN}`, cls: 'organ', color: [0.3, 0.55, 0.65], geometry: fin(merge(gob)), label: at(gAt.x, gAt.y, gAt.z),
      clue: 'Cup-shaped cells scattered among the tall ones, swollen at the top with the mucus they release onto the surface.',
      description: 'Single-celled glands among the ciliated cells, shaped like a wine glass: a narrow base and a top swollen with mucin granules. With the glands below they make the mucus. Irritation (smoke, asthma, chronic bronchitis) increases their number.' },
    { id: 'micro-aw-basal', name: 'Basal cells', kind: 'stem cells', cls: 'organ', color: [0.5, 0.35, 0.65], geometry: fin(merge(basal)), label: at(bAt.x, bAt.y, bAt.z),
      clue: 'Small cells sitting on the basement membrane that do not reach the surface: the stem cells that replace the others.',
      description: 'Small cells on the basement membrane that do not reach the surface. They are the stem cells of the lining and replace the ciliated and goblet cells.' },
    { id: 'micro-aw-mucus', name: 'Mucus', kind: 'rafts on the tips of the cilia', cls: 'organ', color: [0.45, 0.6, 0.4], geometry: fin(merge(mucus)), label: at(20, W.CILIA[0] + 4.6, -18 + 20),
      clue: 'A sticky layer riding on the tips of the cilia, over a thin watery layer in which they beat. It traps dust and microbes, and holds antibodies and enzymes that attack them.',
      description: 'A sticky gel of mucins and water floating on a thin watery layer in which the cilia beat. It traps particles and holds lysozyme and IgA. If the watery layer is lost, as in cystic fibrosis (a faulty chloride channel, CFTR), the mucus is too thick to move and infections follow. In life it is a nearly continuous sheet; patches are drawn so that the cilia can be seen.' },
    { id: 'micro-aw-cap', name: 'Capillaries', kind: `${um(W.CAP)} across`, cls: 'artery', color: [0.7, 0.14, 0.12], geometry: fin(merge(caps)), label: at(60, yb - 18, 30 + W.CAP / 2),
      clue: 'A rich bed just under the lining, which warms the air on its way in. These belong to the body\'s own circulation, not to the one that picks up oxygen.',
      description: 'A rich capillary bed in the loose tissue under the lining (the lamina propria). It warms and moistens the incoming air. It belongs to the bronchial circulation, from the aorta: the airways are not fed by the pulmonary arteries.' },
    { id: 'micro-aw-muscle', name: 'Smooth muscle', kind: `band ${um(W.MUSCLE)} thick`, cls: 'muscle', color: [0.62, 0.22, 0.2], geometry: fin(merge(muscle)), label: at(-100, ym - 18, 40 + 10),
      clue: 'Bands wound round the airway. Tightening them narrows it: parasympathetic nerves and histamine do that, and epinephrine relaxes them.',
      description: 'Bands of smooth muscle wound round the airway. Contraction narrows it and raises the resistance to air flow. Parasympathetic fibres (acetylcholine) and histamine constrict; sympathetic stimulation and epinephrine (beta-2 receptors) relax it. In asthma it contracts too readily: the reliever inhalers are beta-2 agonists. The bronchioles, which have no cartilage, are where the resistance is controlled.' },
    { id: 'micro-aw-gland', name: 'Mucous gland', kind: `acini ${um(W.ACINUS)}`, cls: 'organ', color: [0.4, 0.5, 0.75], geometry: fin(merge(gland)), label: at(96, yg - 52 + 10, 34 + W.ACINUS / 2),
      clue: 'A cluster of secreting sacs under the muscle, with a duct that opens on the surface: the main source of the airway\'s mucus and watery fluid.',
      description: 'Glands in the submucosa, each with a duct to the surface. They make most of the mucus and the watery fluid under it, and are driven by parasympathetic nerves. They are found where there is cartilage, and not in the bronchioles.' },
    { id: 'micro-aw-cart', name: 'Cartilage', kind: 'only the top of a plate about 1 mm thick', cls: 'organ', color: [0.4, 0.5, 0.6], geometry: fin(cart), label: at(-110, yc - 150, Z),
      clue: 'Plates of firm, glassy tissue with no blood vessels of its own, which hold the larger airways open when the pressure outside them rises.',
      description: 'Hyaline cartilage: C-shaped rings in the trachea, irregular plates in the bronchi, none in the bronchioles. It keeps the airway from collapsing when the pressure around it rises (as in breathing out hard). Its matrix is type II collagen and proteoglycans holding water; it has no blood vessels and is fed by diffusion, so it heals poorly.' },
    { id: 'micro-aw-chon', name: 'Chondrocytes', kind: 'cells of cartilage, in lacunae', cls: 'organ', color: [0.75, 0.55, 0.3], geometry: fin(merge(chon)), label: at(-130 + 37, yc - 60, Z + 3),
      clue: 'The only cells in cartilage: each sits in a small cavity in the matrix it has made, often in pairs from the last division.',
      description: 'The cells of cartilage. Each lies in a small space (a lacuna) in the matrix it secreted, often in pairs or fours from its last divisions. Shown where the plate is cut.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the width of the cilia. The lining is ${W.EPI} µm tall; a cilium is ${W.CILIA[0]} µm long.`,
    `Not to scale: the cilia are drawn ${W.CILIA_DRAWN} times too thick (they are ${W.CILIA[1]} µm), and nine on each cell where there are 200 to 300. Only the top of the cartilage plate is drawn: in a main bronchus a plate is about 1 mm thick.`,
    'From the air inwards: mucus, cilia, the lining, loose tissue with capillaries, smooth muscle, glands, cartilage. Simplified: the cells are plain columns, and the loose tissue between the layers is not drawn.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'airway', title: 'Airway wall: cilia and mucus', view: [0.3, 0.3, 1], study: ['respiratory'], organ: ['Lungs and airway'], build: airway,
  names: ["Cilia", "Ciliated cells", "Goblet cells", "Basal cells", "Mucus", "Capillaries", "Smooth muscle", "Mucous gland", "Cartilage", "Chondrocytes"],
  of: (o) => /^trachea|bronch/i.test(o.name),
  blurb: 'A block of the wall of a bronchus: the ciliated lining with its goblet cells and mucus, and the muscle, gland and cartilage beneath.',
};
