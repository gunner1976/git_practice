import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene, sample, type Motion, type Track, type Vec3 } from './kit.ts';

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
  /** pulmonary neuroendocrine cells. measured: "0.41% of all epithelial cells in the conducting airway, but are absent from the alveoli" (Boers et al. 1996, as reviewed by Noguchi, Furukawa and Morimoto 2020, Dis Model Mech 13:dmm046920; https://pmc.ncbi.nlm.nih.gov/articles/PMC7774893/); solitary, or clustered as neuroepithelial bodies (NEBs) near branch points, with dense-core vesicles of serotonin, CGRP and other peptides, innervated by vagal afferent fibres that lose their myelin and enter the cluster; they sense O2, CO2 and stretch; aberrant clusters in small-cell lung cancer (same review). Drawn: one neuroepithelial body of NEB_CELLS_DRAWN cells and one solitary cell, where a patch this size would hold one or two solitary cells; each drawn as a flask on the basement membrane with a thin neck to the surface */
  PNEC_PCT: 0.41, NEB_CELLS_DRAWN: 5,
};

function airway() {
  const { U } = W, rand = rng(37), X = 150, Z = 50, yb = -W.EPI, ym = yb - (W.TO_CART - W.EPI - W.MUSCLE - W.GLANDS_DRAWN), yg = ym - W.MUSCLE, yc = yg - W.GLANDS_DRAWN;
  const cil: THREE.BufferGeometry[] = [], cells: THREE.BufferGeometry[] = [], gob: THREE.BufferGeometry[] = [], basal: THREE.BufferGeometry[] = [];
  let gAt = V(0, 0, -99), bAt = V(0, 0, -99);
  const duct = V(96, 0, 12), neb = V(-34, 0, 43), lone = V(52, 0, 45);
  // the neuroendocrine cells: a cluster (a neuroepithelial body) and one alone, each a flask on the basement membrane with
  // a thin neck to the surface and its dense-core vesicles gathered at the base; a sensory nerve fibre climbing into the cluster
  const pnec: THREE.BufferGeometry[] = [], dcv: THREE.BufferGeometry[] = [];
  const flask = (c: THREE.Vector3) => { pnec.push(blob(3.4, 7, 3.4, c.x, yb + 7.5, c.z, 8), stick(V(c.x, yb + 12, c.z), V(c.x, 0, c.z), 0.9, 5)); for (let k = 0; k < 6; k++) dcv.push(blob(0.7, 0.7, 0.7, c.x + (rand() - 0.5) * 4, yb + 2.5 + rand() * 3, c.z + (rand() - 0.5) * 4, 5)); };
  for (let k = 0; k < W.NEB_CELLS_DRAWN; k++) { const a = (k / W.NEB_CELLS_DRAWN) * 2 * Math.PI; flask(V(neb.x + (k ? 5.5 * Math.cos(a) : 0), 0, neb.z + (k ? 5.5 * Math.sin(a) : 0))); }
  flask(lone);
  const nerve = tube([V(neb.x - 30, yb - 46, neb.z + 6), V(neb.x - 14, yb - 26, neb.z + 2), V(neb.x - 3, yb - 6, neb.z), V(neb.x, yb + 4, neb.z)], 0.9, 6, 4);
  for (let i = 0, x = -X + 4.2; x < X; x += W.CELL, i++) for (let j = 0, z = -Z + 4.2; z < Z; z += W.CELL, j++) {
    if (Math.hypot(x - duct.x, z - duct.z) < 9 || Math.hypot(x - neb.x, z - neb.z) < 10 || Math.hypot(x - lone.x, z - lone.z) < 4.5) continue;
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
      description: 'Each ciliated cell carries 200 to 300 cilia, which beat 10 to 20 times a second in coordinated waves towards the throat: the mucociliary escalator. The mucus, with the dust and microbes caught in it, is carried up to be swallowed or coughed out. Each cilium has the "9 + 2" core of microtubules, bent by dynein; smoking paralyses and then destroys them. Nine are drawn on each cell, twice as thick as life.' },
    { id: 'micro-aw-cell', name: 'Ciliated cells', kind: `lining ${um(W.EPI)} tall`, cls: 'organ', color: [0.72, 0.45, 0.42], geometry: fin(merge(cells)), label: at(-110, -22, Z - 2),
      clue: 'The tall cells that make up most of the lining of the airway from the nose down to the small bronchioles. Every one reaches the basement membrane, though they look layered.',
      description: 'The lining of the airways from the nose to the bronchioles: respiratory epithelium, called pseudostratified ciliated columnar. The nuclei lie at several heights, so it looks layered, but every cell rests on the basement membrane. Further down it thins: cuboidal in the bronchioles, and flat (simple squamous, for diffusion) in the alveoli.' },
    { id: 'micro-aw-goblet', name: 'Goblet cells', kind: `one cell in ${W.GOBLET_IN}`, cls: 'organ', color: [0.3, 0.55, 0.65], geometry: fin(merge(gob)), label: at(gAt.x, gAt.y, gAt.z),
      clue: 'Cup-shaped cells scattered among the tall ones, swollen at the top with the mucus they release onto the surface.',
      description: 'Single-celled glands among the ciliated cells, shaped like a wine glass: a narrow base and a top swollen with mucin granules. With the glands below they make the mucus. Irritation (smoke, asthma, chronic bronchitis) increases their number.' },
    { id: 'micro-aw-basal', name: 'Basal cells', kind: 'stem cells', cls: 'organ', color: [0.5, 0.35, 0.65], geometry: fin(merge(basal)), label: at(bAt.x, bAt.y, bAt.z),
      clue: 'Small cells sitting on the basement membrane that do not reach the surface: the stem cells that replace the others.',
      description: 'Small cells on the basement membrane that do not reach the surface. They are the stem cells of the lining and replace the ciliated and goblet cells.' },
    { id: 'micro-aw-pnec', name: 'Pulmonary neuroendocrine cells', kind: `${W.PNEC_PCT} % of the lining's cells`, cls: 'nerve', color: [0.95, 0.8, 0.25], geometry: fin(merge(pnec)), label: at(neb.x, yb + 10, neb.z + 6),
      clue: 'Rare flask-shaped cells on the basement membrane, alone or in small clusters near where airways branch, full of granules of serotonin and peptides at their base and touched by sensory nerves. They sense oxygen in the air.',
      description: `Pulmonary neuroendocrine cells (PNECs): about ${W.PNEC_PCT} % of the cells lining the conducting airways, absent from the alveoli. They lie on the basement membrane, alone or clustered as neuroepithelial bodies (NEBs), often near branch points, with a thin neck reaching the air. Their dense-core vesicles hold serotonin, calcitonin gene-related peptide (CGRP) and other peptides, released from the base. They sense the air: low oxygen, carbon dioxide and acid, stretch, nicotine; and they signal to nerves, to the immune cells of the airway and to nearby smooth muscle and vessels. Vagal sensory fibres lose their myelin and branch into the bodies. They are the cell type of origin proposed for small-cell lung cancer and carcinoid tumours, and large clusters are seen in those tumours (Noguchi et al. 2020, Dis Model Mech). Drawn: one body of ${W.NEB_CELLS_DRAWN} cells and one solitary cell, more than a patch this size would usually hold.` },
    { id: 'micro-aw-dcv', name: 'Dense-core vesicles (serotonin, CGRP)', kind: 'at the base of the neuroendocrine cells', cls: 'endocrine', color: [0.9, 0.45, 0.2], geometry: fin(merge(dcv)), label: at(lone.x + 3, yb + 4, lone.z + 3),
      clue: 'Granules gathered at the base of the oxygen-sensing cells, released towards the nerves and vessels beneath, not into the air.',
      description: 'Dense-core vesicles: the secretory granules of neuroendocrine cells, marked by chromogranin A, a granule protein shown by immunostaining. In PNECs they hold serotonin (5-HT), CGRP and other peptides and are released from the base of the cell, towards the sensory nerves, the vessels and the immune cells beneath, when the cell senses hypoxia or a chemical. Drawn hugely too large: they are a fraction of a micrometre.' },
    { id: 'micro-aw-nebnerve', name: 'Sensory nerve fibre (vagal)', kind: 'into the neuroepithelial body', cls: 'nerve', color: [0.95, 0.9, 0.55], geometry: fin(nerve), label: at(neb.x - 14, yb - 26, neb.z + 3),
      clue: 'An axon of the vagus, carrying signals towards the brainstem, that climbs through the loose tissue and branches into the cluster of neuroendocrine cells.',
      description: 'A vagal afferent fibre (its cell body in the nodose ganglion). Near the neuroepithelial body it loses its myelin sheath and branches into the epithelium, so that what the cells sense reaches the brainstem. Spinal sensory fibres containing CGRP touch the base of the same bodies (Noguchi et al. 2020). Drawn as one plain tube.' },
    { id: 'micro-aw-mucus', name: 'Mucus', kind: 'rafts on the tips of the cilia', cls: 'organ', color: [0.45, 0.6, 0.4], geometry: fin(merge(mucus)), label: at(20, W.CILIA[0] + 4.6, -18 + 20),
      clue: 'A sticky layer riding on the tips of the cilia, over a thin watery layer in which they beat. It traps dust and microbes, and holds antibodies and enzymes that attack them.',
      description: 'A sticky gel of mucins and water floating on a thin watery layer in which the cilia beat. It traps particles and holds lysozyme and IgA. If the watery layer is lost, as in cystic fibrosis (a faulty chloride channel, CFTR), the mucus is too thick to move and infections follow. In life it is a nearly continuous sheet; patches are drawn so that the cilia can be seen.' },
    { id: 'micro-aw-cap', name: 'Capillaries', kind: `${um(W.CAP)} across`, cls: 'artery', color: [0.7, 0.14, 0.12], geometry: fin(merge(caps)), label: at(60, yb - 18, 30 + W.CAP / 2),
      clue: 'A rich bed just under the lining, which warms the air on its way in. These belong to the body\'s own circulation, not to the one that picks up oxygen.',
      description: 'A rich capillary bed in the loose tissue under the lining (the lamina propria). It warms and moistens the incoming air. It belongs to the bronchial circulation, from the aorta: the airways are not fed by the pulmonary arteries.' },
    { id: 'micro-aw-muscle', name: 'Smooth muscle', kind: `band ${um(W.MUSCLE)} thick`, cls: 'muscle', color: [0.62, 0.22, 0.2], geometry: fin(merge(muscle)), label: at(-100, ym - 18, 40 + 10),
      clue: 'Bands wound round the airway. Tightening them narrows it: parasympathetic nerves and histamine do that, and epinephrine relaxes them.',
      description: 'Bands of smooth muscle wound round the airway. In the trachea it is the trachealis: a sheet across the open back of the C-shaped rings, the only smooth muscle in the trachea, lying against the oesophagus; it narrows the trachea in a cough so that air leaves faster (OpenStax 22.1; Wikipedia, Trachealis muscle, last resort). Contraction narrows it and raises the resistance to air flow. Parasympathetic fibres (acetylcholine) and histamine constrict; circulating epinephrine (beta-2 receptors) relaxes it (few sympathetic nerve fibres reach the airway muscle itself). In asthma it contracts too readily: the reliever inhalers are beta-2 agonists. Most of the resistance to airflow lies in the medium-sized bronchi (around the fourth generation of branching), not in the bronchioles: these are narrow one by one, but so many lie side by side that together they offer little. In asthma and COPD the small airways narrow too, and then they count.' },
    { id: 'micro-aw-gland', name: 'Mucous gland', kind: `acini ${um(W.ACINUS)}`, cls: 'organ', color: [0.4, 0.5, 0.75], geometry: fin(merge(gland)), label: at(96, yg - 52 + 10, 34 + W.ACINUS / 2),
      clue: 'A cluster of secreting sacs under the muscle, with a duct that opens on the surface: the main source of the airway\'s mucus and watery fluid.',
      description: 'Glands in the submucosa, each with a duct to the surface. They make most of the mucus and the watery fluid under it, and are driven by parasympathetic nerves. They are found where there is cartilage, and not in the bronchioles.' },
    { id: 'micro-aw-cart', name: 'Cartilage', kind: 'only the top of a plate about 1 mm thick', cls: 'organ', color: [0.4, 0.5, 0.6], geometry: fin(cart), label: at(-110, yc - 150, Z),
      clue: 'Plates of firm, glassy tissue with no blood vessels of its own, which hold the larger airways open when the pressure outside them rises.',
      description: 'Hyaline cartilage: C-shaped rings in the trachea (16 to 20 of them, joined by dense connective tissue, open at the back where the trachealis and elastic tissue close them and the oesophagus lies; OpenStax 22.1), irregular plates in the bronchi, none in the bronchioles. It keeps the airway from collapsing when the pressure around it rises (as in breathing out hard). Its matrix is type II collagen and proteoglycans holding water; it has no blood vessels and is fed by diffusion, so it heals poorly.' },
    { id: 'micro-aw-chon', name: 'Chondrocytes', kind: 'cells of cartilage, in lacunae', cls: 'organ', color: [0.75, 0.55, 0.3], geometry: fin(merge(chon)), label: at(-130 + 37, yc - 60, Z + 3),
      clue: 'The only cells in cartilage: each sits in a small cavity in the matrix it has made, often in pairs from the last division.',
      description: 'The cells of cartilage. Each lies in a small space (a lacuna) in the matrix it secreted, often in pairs or fours from its last divisions. Shown where the plate is cut.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the width of the cilia. The lining is ${W.EPI} µm tall; a cilium is ${W.CILIA[0]} µm long.`,
    `Not to scale: the cilia are drawn ${W.CILIA_DRAWN} times too thick (they are ${W.CILIA[1]} µm), and nine on each cell where there are 200 to 300. Only the top of the cartilage plate is drawn: in a main bronchus a plate is about 1 mm thick.`,
    'Drawn as a bronchus. The trachea has the same lining, glands and cartilage, but its cartilage is 16 to 20 C-shaped hyaline rings, open at the back, where a sheet of smooth muscle, the trachealis, bridges their ends next to the oesophagus (OpenStax 22.1).',
    'From the air inwards: mucus, cilia, the lining, loose tissue with capillaries, smooth muscle, glands, cartilage. Simplified: the cells are plain columns, and the loose tissue between the layers is not drawn.',
    `Not in proportion: neuroendocrine cells are about ${W.PNEC_PCT} % of the lining's cells, so a patch this size would usually hold one or two alone; a cluster (a neuroepithelial body) of ${W.NEB_CELLS_DRAWN} is drawn as well, and their granules hugely too large.`,
  ];
  return { parts, facts };
}

/**
 * The beat of the cilia and the travel of the mucus, as motion. From a source: how often a cilium beats and how fast
 * the mucus travels. Drawn: the shape of the stroke (the cilia are tilted as straight rods), its swing, how the beat is
 * divided between its two strokes, and the wave from patch to patch.
 */
const BEAT = {
  /** beats a second. measured: "Human airway cilia are approximately 7 um long and beat ... at lower frequencies (10-20 Hz)"; "The basal CBF ranges between 10 and 20 Hz" (Bustamante-Marin and Ostrowski 2017, Cold Spring Harb Perspect Biol 9:a028241; https://pmc.ncbi.nlm.nih.gov/articles/PMC5378048/) */
  HZ: 15, HZ_RANGE: [10, 20] as [number, number],
  /** speed of the mucus, mm a minute. measured: "a mucociliary clearance velocity of ~5.5 mm/min" (same review) */
  MUCUS: 5.5,
  /** the share of one beat taken by the effective stroke, and how far the tip of a cilium is drawn swinging to either side, um. Drawn, not measured: the source says only that the beat has "an effective stroke and a recovery stroke within the same plane" */
  EFFECTIVE_DRAWN: 0.25, SWING_DRAWN: 2.6,
  /** the patches that are drawn beating in step with themselves and a little after their neighbour: cells to a patch, and the share of a beat by which each patch follows the one before. Drawn: the source says that the cilia "beat in a coordinated fashion that results in metachronal waves" and gives no wavelength */
  PATCH_DRAWN: 3, LAG_DRAWN: 1 / 6,
  /** the beats shown after the first, and the seconds it all plays in */
  MORE: 6, SHOWN: 24,
};
function clearance(): Motion {
  const yc = -W.TO_CART, mid = (yc - W.CART_DRAWN) / 2, period = 1 / BEAT.HZ, um = (BEAT.MUCUS * 1000) / 60;      // micrometres a second
  // one beat shown slowly (its two strokes), then several at a steadier pace. `beats(t)`: how many beats have gone by
  const T = [0.1, 0.3, 0.55], beats = (t: number) => (t < T[0] ? 0 : t < T[1] ? ((t - T[0]) / (T[1] - T[0])) * BEAT.EFFECTIVE_DRAWN : t < T[2] ? BEAT.EFFECTIVE_DRAWN + ((t - T[1]) / (T[2] - T[1])) * (1 - BEAT.EFFECTIVE_DRAWN) : 1 + ((t - T[2]) / (1 - T[2])) * BEAT.MORE);
  const sm = (u: number) => u * u * (3 - 2 * u), e = BEAT.EFFECTIVE_DRAWN;
  /** where the tip is in its swing, -1 (back) to 1 (forward), at a moment of one beat */
  const stroke = (p: number) => { const f = p - Math.floor(p); return f < e ? -1 + 2 * sm(f / e) : 1 - 2 * sm((f - e) / (1 - e)); };
  const wide = BEAT.PATCH_DRAWN * W.CELL, x0 = -150 + 0.7, patches: Track[] = Array.from({ length: 12 }, (_, k): Track => ({
    kind: 'deform', part: 'Cilia', mode: 'shift', within: [[x0 + k * wide, -1, -60], [x0 + (k + 1) * wide, W.CILIA[0] + 2, 60]], origin: [0, 0, 0], axis: [0, 1, 0], length: W.CILIA[0], grow: true, dir: [1, 0, 0],
    curve: sample((t) => stroke(beats(t) - k * BEAT.LAG_DRAWN) - stroke(-k * BEAT.LAG_DRAWN), 256), amount: BEAT.SWING_DRAWN }));
  const total = (1 + BEAT.MORE) * period, travel = um * total;
  const close: [Vec3, Vec3] = [[-16, -10, 34], [24, 12, 50]], side: Vec3 = [0.12, 0.1, 1], wider: [Vec3, Vec3] = [[-70, -30, -50], [70, 30, 52]];
  return {
    kind: 'schematic', seconds: total, shown: BEAT.SHOWN, loop: false, uneven: true, span: `${1 + BEAT.MORE} beats of the cilia`,
    units: { per: W.U, origin: [0, 1.2 - mid * W.U, 0] },
    note: `The rate of beating (${BEAT.HZ_RANGE[0]} to ${BEAT.HZ_RANGE[1]} times a second; ${BEAT.HZ} is drawn) and the speed of the mucus (about ${BEAT.MUCUS} mm a minute) are from a published review. How the cilia are shown moving is drawn: each is tilted to and fro as a straight rod, its tip swinging through about ${2 * BEAT.SWING_DRAWN} µm, a quarter of the beat going forward and three quarters coming back, whereas a real cilium stands straight for the effective stroke and bends over close to the surface to swing back. The wave is drawn by letting patches of ${BEAT.PATCH_DRAWN} cells each follow the patch before by a sixth of a beat; its real wavelength was not found. The mucus is moved at its measured speed.`,
    scale: `The first beat is slowed more than the rest, so that its two strokes can be told apart: one beat lasts about ${Math.round(period * 1000)} ms in life and is shown in ${Math.round((T[2] - T[0]) * BEAT.SHOWN)} s (slowed about ${Math.round(((T[2] - T[0]) * BEAT.SHOWN) / period / 10) * 10} times); the ${BEAT.MORE} beats after it are shown in ${Math.round((1 - T[2]) * BEAT.SHOWN)} s (slowed about ${Math.round(((1 - T[2]) * BEAT.SHOWN) / (BEAT.MORE * period))} times). In these ${1 + BEAT.MORE} beats the mucus travels about ${Math.round(travel)} µm.`,
    phases: [
      { at: 0, name: 'Mucus traps what is breathed in', frame: wider,
        text: 'Goblet cells and the glands under the lining secrete mucus, a sticky gel that floats on the tips of the cilia over a thin watery layer. Dust, pollen and microbes that land on it stick. Each ciliated cell carries a few hundred cilia, each built on the 9 + 2 arrangement of microtubules and bent by dynein arms using ATP.' },
      { at: T[0], name: 'Effective stroke', frame: close, from: side,
        text: 'The cilium swings forward stiff and upright, fast, so that its tip reaches up into the mucus and pushes it along. All the cilia of the airway strike the same way: towards the throat.' },
      { at: T[1], name: 'Recovery stroke', frame: close, from: side,
        text: 'It comes back more slowly, and in life bent over, low in the watery layer beneath the mucus, so that it does not drag the mucus back with it. (Here it is drawn tilting back as a straight rod.) The watery layer must be deep enough for this: in cystic fibrosis it is lost, the mucus sits on the cilia and they cannot clear it.' },
      { at: T[2], name: 'Metachronal wave', frame: wider,
        text: `The cilia beat ${BEAT.HZ_RANGE[0]} to ${BEAT.HZ_RANGE[1]} times a second, and not all at once: each row strikes a little after the row before it, so waves run over the surface like wind over a field of grain. Some cilia are always in their effective stroke, and the mucus is carried smoothly.` },
      { at: 0.7, name: 'The mucociliary escalator',
        text: `The sheet of mucus travels at about ${BEAT.MUCUS} mm a minute up the bronchi and the trachea to the pharynx, where it is swallowed, and the acid of the stomach kills what it carries. Tobacco smoke slows and destroys the cilia: the mucus then has to be coughed up.` },
      { at: 0.86, name: 'In the trachea: C rings and the trachealis', look: ['Cartilage', 'Smooth muscle'],
        text: 'The trachea is held open by 16 to 20 C-shaped rings of hyaline cartilage (drawn here as a bronchus\'s plate), joined by dense connective tissue. Their open ends face backwards, against the oesophagus, and are bridged by the trachealis, its only smooth muscle, with elastic tissue (the fibroelastic membrane). In a cough the trachealis contracts, narrowing the trachea so that the air leaves faster and clears the mucus the cilia have brought up (OpenStax 22.1).' },
    ],
    tracks: [...patches,
      { kind: 'keys', part: 'Mucus', keys: Array.from({ length: 33 }, (_, k) => ({ at: k / 32, pos: [um * beats(k / 32) * period, 0, 0] as Vec3, ease: 'linear' as const })) },
    ],
  };
}

export const scene: MicroScene = {
  key: 'airway', title: 'Airway wall: cilia and mucus', view: [0.3, 0.3, 1], study: ['respiratory'], organ: ['Lungs and airway'], build: airway, motion: clearance(),
  names: ["Cilia", "Ciliated cells", "Goblet cells", "Basal cells", "Pulmonary neuroendocrine cells", "Dense-core vesicles (serotonin, CGRP)", "Sensory nerve fibre (vagal)", "Mucus", "Capillaries", "Smooth muscle", "Mucous gland", "Cartilage", "Chondrocytes"],
  of: (o) => o.system === 'respiratory' && /^trachea|bronch|^mucosa of nasal cavity$/i.test(o.name),
  blurb: 'A block of the wall of a bronchus: the ciliated lining with its goblet cells and mucus, its rare oxygen-sensing neuroendocrine cells, and the muscle, gland and cartilage beneath.',
};
