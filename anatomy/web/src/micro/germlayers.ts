import * as THREE from 'three';
import { blob, rng, merge, V, loop, plate, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The three germ layers and the neural tube: the embryo cut across at three ages. In micrometres, then enlarged by
 * one factor. "reference": the usual value of embryology texts (see MEASUREMENTS.md for which were checked).
 */
const G = {
  /** metres of the scene per micrometre: 500 times life size */
  U: 5e-4,
  /** width of the embryonic disc drawn. measured: Carnegie stage 8 (week 3, days 17-19) embryonic discs: 0.58 x 0.78 mm, 1.13 x 0.77 mm, 0.98 x 0.7 mm, 0.67 x 0.5 mm, 1.25 x 0.68 mm; widths about 0.4-1.4 mm (UNSW Embryology, Carnegie stage 8 (specimen list after O'Rahilly & Muller 1987); https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_stage_8) */
  WIDTH: 760,
  /** the neural tube, across. measured: mouse: about 100 um dorsoventrally at E8.5, 250-350 um at E9.5 (Cohen et al. 2015, Nat Commun 6:6709; PLoS Comput Biol, PMC11501038; Development, PMC7929933; https://pmc.ncbi.nlm.nih.gov/articles/PMC4396374/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC11501038/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC7929933/) */
  TUBE: 130,
  /** the notochord. measured: 40-60 um wide (mouse embryo) (Koyama et al. 2022, Front Cell Dev Biol 10:864135; https://pmc.ncbi.nlm.nih.gov/articles/PMC9001851/) */
  NOTOCHORD: 46,
  /** a somite. measured: 80 um long on average when the first somites form (O'Rahilly and Muller 1987, Developmental Stages in Human Embryos, stage 10; https://embryology.med.unsw.edu.au/embryology/index.php/1987_Developmental_Stages_In_Human_Embryos_-_Stage_10) */
  SOMITE: 80,
  /** thickness of each layer of cells as drawn. measured: 16-30 um (epiblast / embryonic ectoderm, 1-2 cells thick; cattle) (van Leeuwen et al. 2015, PLoS One (cattle embryos, hatched blastocyst to early gastrulation); https://pmc.ncbi.nlm.nih.gov/articles/PMC4468082/) */
  LAYER: 26,
  /** thickness of each slice drawn */
  SLICE: 70,
};

function germlayers() {
  const { U } = G, rand = rng(127), h = G.SLICE / 2, a = G.WIDTH / 2, t = G.LAYER;
  type P = [number, number];
  const band = (top: P[], th: number, y0: number) => plate([...top.map(([x, y]) => new THREE.Vector2(x, y + y0)), ...top.slice().reverse().map(([x, y]) => new THREE.Vector2(x, y + y0 - th))], -h, h);
  const disc = (x: number, y: number, r: number) => plate(loop(Array.from({ length: 12 }, (_, k) => [x + Math.cos((k / 12) * 2 * Math.PI) * r, y + Math.sin((k / 12) * 2 * Math.PI) * r] as P), 32), -h, h);
  const ring = (x: number, y: number, ro: number, ri: number) => { const c = (r: number) => Array.from({ length: 32 }, (_, k) => new THREE.Vector2(x + Math.cos((k / 32) * 2 * Math.PI) * r, y + Math.sin((k / 32) * 2 * Math.PI) * r * 1.15)); return plate(c(ro), -h, h, [c(ri).reverse()]); };
  const blk = (x0: number, y0: number, x1: number, y1: number, r = 12) => plate(loop([[x0 + r, y0], [x1 - r, y0], [x1, y0 + r], [x1, y1 - r], [x1 - r, y1], [x0 + r, y1], [x0, y1 - r], [x0, y0 + r]], 32), -h, h);
  const ecto: THREE.BufferGeometry[] = [], neural: THREE.BufferGeometry[] = [], crest: THREE.BufferGeometry[] = [], meso: THREE.BufferGeometry[] = [], noto: THREE.BufferGeometry[] = [], endo: THREE.BufferGeometry[] = [], streak: THREE.BufferGeometry[] = [];
  const Y = [330, 0, -360];
  // 1: gastrulation. Cells of the top layer dive through the streak and spread between the two layers
  ecto.push(band([[-a, 0], [-40, 0], [-14, -16], [0, -24], [14, -16], [40, 0], [a, 0]], t, Y[0] + 40));
  for (const s of [-1, 1]) meso.push(band(s > 0 ? [[26, 0], [a - 30, 6]] : [[-a + 30, 6], [-26, 0]], t * 0.9, Y[0] + 4));
  endo.push(band([[-a, 0], [a, 0]], t * 0.7, Y[0] - 28));
  for (let k = 0; k < 16; k++) { const s = k % 2 ? 1 : -1, u = rand(); streak.push(blob(7, 9, 7, s * (4 + u * 26), Y[0] + 8 - u * 22 + (rand() - 0.5) * 6, (rand() - 0.5) * h * 1.4, 8)); }
  // 2: the neural plate folds. The notochord under it gives the signal
  for (const s of [-1, 1]) ecto.push(band(s > 0 ? [[96, 44], [150, 16], [a, 8]] : [[-a, 8], [-150, 16], [-96, 44]], t * 0.8, Y[1] + 30));
  neural.push(band([[-104, 46], [-78, 22], [-42, -22], [0, -38], [42, -22], [78, 22], [104, 46]], t * 1.5, Y[1] + 34));
  noto.push(disc(0, Y[1] - 52, G.NOTOCHORD / 2));
  for (const s of [-1, 1]) meso.push(blk(s > 0 ? 44 : -170, Y[1] - 74, s > 0 ? 170 : -44, Y[1] - 14, 16), band(s > 0 ? [[170, -6], [a - 20, 0]] : [[-a + 20, 0], [-170, -6]], t * 0.9, Y[1] - 26));
  endo.push(band([[-a, 0], [a, 0]], t * 0.7, Y[1] - 88));
  // 3: the tube has closed and sunk; crest cells leave its top; the mesoderm has divided
  ecto.push(band([[-a, -4], [-200, 30], [0, 44], [200, 30], [a, -4]], t * 0.7, Y[2] + 70));
  neural.push(ring(0, Y[2] + 2, G.TUBE / 2, G.TUBE / 2 - 34));
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { const u = k / 8; crest.push(blob(8, 8, 8, s * (30 + u * 82 + (rand() - 0.5) * 8), Y[2] + 70 - u * 62 + (rand() - 0.5) * 10, (rand() - 0.5) * h * 1.2, 8)); }
  noto.push(disc(0, Y[2] - 104, G.NOTOCHORD / 2));
  for (const s of [-1, 1]) {
    const q0 = 84 + G.SOMITE + 12, x = (v: number) => s * v, lo = (p: number, q: number) => Math.min(x(p), x(q)), hi = (p: number, q: number) => Math.max(x(p), x(q));
    meso.push(blk(lo(84, 84 + G.SOMITE), Y[2] - 96, hi(84, 84 + G.SOMITE), Y[2] + 30, 30), blk(lo(q0, q0 + 42), Y[2] - 70, hi(q0, q0 + 42), Y[2] - 22, 14));
    meso.push(band(s > 0 ? [[q0 + 52, -22], [a, 10]] : [[-a, 10], [-q0 - 52, -22]], t * 0.8, Y[2] - 6), band(s > 0 ? [[q0 + 52, -40], [a, -74]] : [[-a, -74], [-q0 - 52, -40]], t * 0.8, Y[2] - 6));
  }
  endo.push(band([[-a, -70], [-180, -34], [0, -18], [180, -34], [a, -70]], t * 0.7, Y[2] - 118));

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = h) => new THREE.Vector3(x * U, y * U + lift, z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-gl-ecto', name: 'Ectoderm', kind: 'outer layer', cls: 'organ', color: [0.3, 0.5, 0.75], geometry: fin(merge(ecto)), label: at(-a + 60, Y[2] + 62),
      clue: 'The outer of the three layers. From it come the skin\'s outer layer with its hair and nails, the lens of the eye, the lining of the mouth, and, by folding in, the whole nervous system.',
      description: 'The outer germ layer. It gives the epidermis with its hair, nails and glands, the lens and cornea, the enamel of the teeth, the linings of the mouth and anus, and, through the neural plate, the nervous system. ("Ecto": the outside, and what makes us attractive and aware.)' },
    { id: 'micro-gl-neural', name: 'Neural plate, then neural tube', kind: `tube ${um(G.TUBE)}`, cls: 'organ', color: [0.2, 0.65, 0.65], geometry: fin(merge(neural)), label: at(G.TUBE / 2, Y[2] + 2),
      clue: 'A thickened strip of the outer layer that folds into a groove and closes into a hollow tube: the beginning of the brain and spinal cord.',
      description: 'Neurulation. Signals from the notochord thicken the ectoderm above it into the neural plate (middle); its edges rise as folds, meet and fuse into the neural tube (bottom), which sinks under the surface. The tube becomes the brain and spinal cord (the central nervous system); its hollow becomes the ventricles and the central canal. If it fails to close: spina bifida below, anencephaly above. Folic acid before and early in pregnancy lowers the risk.' },
    { id: 'micro-gl-crest', name: 'Neural crest cells', kind: 'migrating', cls: 'organ', color: [0.85, 0.75, 0.2], geometry: fin(merge(crest)), label: at(84, Y[2] + 30),
      clue: 'Cells that break away from the lips of the closing tube and wander through the embryo. They become the peripheral nervous system, the pigment cells, the adrenal medulla and more.',
      description: 'Cells from the crests of the neural folds that leave as the tube closes and migrate widely. They form the peripheral nervous system (sensory and autonomic ganglia, Schwann cells), the adrenal medulla, the pigment cells of the skin (melanocytes), and much of the bone and cartilage of the face.' },
    { id: 'micro-gl-meso', name: 'Mesoderm', kind: `middle layer · somite ${um(G.SOMITE)}`, cls: 'organ', color: [0.75, 0.3, 0.3], geometry: fin(merge(meso)), label: at(-84 - G.SOMITE * 0.5, Y[2] - 30),
      clue: 'The middle layer, formed by cells that dived in between the other two. From it come muscle, bone, blood and the heart, the kidneys and the gonads.',
      description: 'The middle germ layer. Beside the tube it forms blocks, the somites (vertebrae, ribs, skeletal muscle, dermis); next to them the intermediate mesoderm (kidneys and gonads); at the sides the lateral plate, which splits into two leaves with the body cavity between them (heart, blood vessels and blood, the walls of the gut, the limbs\' bones). ("Meso": the means of getting around.)' },
    { id: 'micro-gl-noto', name: 'Notochord', kind: `${um(G.NOTOCHORD)}`, cls: 'organ', color: [0.55, 0.35, 0.7], geometry: fin(merge(noto)), label: at(G.NOTOCHORD / 2, Y[2] - 104),
      clue: 'A rod of mesoderm in the midline, under the future nervous system. It tells the layer above it to become the neural plate; in the adult it survives only as the soft core of the spinal discs.',
      description: 'A rod of mesoderm along the midline: the mark of a chordate. It induces the ectoderm above it to form the neural plate (induction: one tissue directing the fate of its neighbour). In the adult it remains only as the nucleus pulposus of the intervertebral discs.' },
    { id: 'micro-gl-endo', name: 'Endoderm', kind: 'inner layer', cls: 'organ', color: [0.8, 0.6, 0.25], geometry: fin(merge(endo)), label: at(-a + 60, Y[2] - 180),
      clue: 'The inner layer. From it come the linings of the gut and the airways, and the organs that bud from the gut: liver, pancreas, thyroid, bladder.',
      description: 'The inner germ layer. It gives the epithelial lining of the digestive tract and of the airways and lungs, and the organs that bud from the gut tube: liver, pancreas, thyroid, parathyroids, thymus, and the bladder\'s lining. ("Endo": the endernal organs.)' },
    { id: 'micro-gl-streak', name: 'Cells entering at the primitive streak', kind: 'gastrulation', cls: 'organ', color: [0.8, 0.45, 0.4], geometry: fin(merge(streak)), label: at(22, Y[0] - 4),
      clue: 'Cells of the top layer converging on a groove in the midline, diving through it and spreading out beneath: the movement that turns a two-layered disc into three layers.',
      description: 'Gastrulation, in the third week. Cells of the top layer (the epiblast) move to a groove in the midline, the primitive streak, and pass down through it. The first to go replace the lower layer and become endoderm; the next spread between the two and become mesoderm; those that stay on top are ectoderm. All three layers thus come from the epiblast, which came from the inner cell mass.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. Three slices across the embryo, each ${G.SLICE} µm thick and ${G.WIDTH} µm wide; the back of the embryo is up. Top: gastrulation (about day 16). Middle: the neural plate folding (about day 19). Bottom: the neural tube closed (about day 22).`,
    'After these three: organs form (organogenesis), mostly in weeks 3 to 8, when the embryo is most easily harmed; from week 9 it is a fetus.',
    'Simplified: each layer is a plain band, not drawn cell by cell; the amnion above and the yolk sac below are left out.',
    'In real embryos: the same layers, streak, neural tube, notochord and somites can be seen in three real mouse embryos in the scene "Germ layers in real embryos (mouse)"; this drawing shows the flat human arrangement.',
  ];
  return { parts, facts };
}

/**
 * Gastrulation and neurulation, as motion: a diagram of the order of events on the three slices of the scene. The
 * weeks are from a source; the paths of the cells and the timing of the steps are drawn. Labelled 'schematic'.
 */
const LAYERS = {
  /** when the layers form and when the neural folds rise. quoted: "As the third week of development begins, the two-layered disc of cells becomes a three-layered disc through the process of gastrulation"; "During the fourth week, tissues on either side of the plate fold upward into a neural fold" and "The two folds converge to form the neural tube" (OpenStax Anatomy and Physiology 2e, section 28.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/28-2-embryonic-development) */
  GASTRULATION_WEEK: 3, NEURULATION_WEEK: 4,
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 24,
};
function gastrulation(): Motion {
  const h = G.SLICE / 2, a = G.WIDTH / 2, Y = [330, 0, -360], z = h + 7;
  // the ways cells are drawn taking in the first slice, on its cut face: along the top layer to the midline, down through the streak, and out sideways
  const dive = (s: number, y: number, far: number): Vec3[] => [[s * 250, Y[0] + 27, z], [s * 70, Y[0] + 27, z], [s * 16, Y[0] + 14, z], [s * 7, Y[0] - 8, z], [s * 30, y, z], [s * far, y + (y > Y[0] - 20 ? 3 : 0), z]];
  const crest: Vec3[][] = [-1, 1].flatMap((s) => [[[s * 22, Y[2] + 66, z], [s * 70, Y[2] + 42, z], [s * 118, Y[2] + 6, z], [s * 150, Y[2] - 60, z]], [[s * 18, Y[2] + 70, z], [s * 60, Y[2] + 52, z], [s * 108, Y[2] + 14, z]]] as Vec3[][]);
  const lit = (part: string, c: Vec3, a0: number, b: number, c2: number, d: number, amount = 0.7, glow = 0.5): Track => ({ kind: 'keys', part, glow, keys: [{ at: a0, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const slice = (k: number, lo: number, hi: number): [Vec3, Vec3] => [[-a, Y[k] + lo, -h], [a, Y[k] + hi, h]];
  const first = slice(0, -60, 60), second = slice(1, -110, 100), third = slice(2, -210, 100);
  const cellR = 7;
  return {
    kind: 'schematic', seconds: 14 * 86400, shown: LAYERS.SHOWN_DRAWN, loop: false, span: 'The third and fourth weeks', uneven: true,
    units: { per: G.U, origin: [0, 1.2, 0] },
    note: 'A diagram of how the three germ layers and the neural tube form, drawn on the three slices of this scene. The slices show the layers already in place; the dots retrace how the cells got there. The dots are cells, drawn at about the size of the cells of the scene; their paths are drawn on the cut face, not tracked. The weeks are textbook ones (OpenStax).',
    scale: `Gastrulation takes place in week ${LAYERS.GASTRULATION_WEEK} and the neural folds rise and meet in week ${LAYERS.NEURULATION_WEEK}. The steps are shown at equal length, which they are not.`,
    phases: [
      { at: 0, name: 'A disc of two layers', frame: first,
        text: `At the start of week ${LAYERS.GASTRULATION_WEEK} the embryo is a flat disc of two layers: the epiblast above and the hypoblast below. Every tissue of the body will come from the epiblast. The top slice here shows the disc once gastrulation is under way.` },
      { at: 0.12, name: 'The primitive streak: cells dive in', frame: first,
        text: 'A groove, the primitive streak, forms along the midline of the epiblast and marks head from tail and left from right. Epiblast cells move toward it, let go of their neighbours and dive through it. This movement of cells, not cell division, is gastrulation.' },
      { at: 0.26, name: 'First wave: endoderm', frame: first,
        text: 'The first cells through push the hypoblast aside and form the endoderm, the inner layer: the lining of the gut and of what buds from it, so also the lining of the lungs, the liver and the pancreas.' },
      { at: 0.42, name: 'Second wave: mesoderm', frame: first,
        text: 'Later cells spread out between the other two layers as the mesoderm: muscle, bone and connective tissue, the heart, blood and vessels, the kidneys and gonads. The notochord also comes from it.' },
      { at: 0.58, name: 'What stays on top: ectoderm', frame: first,
        text: 'The epiblast cells that never dive in are the ectoderm, the outer layer: the epidermis of the skin and the whole nervous system. One sheet has become three, and each cell\'s fate now depends on its layer.' },
      { at: 0.7, name: 'Neurulation: the notochord signals', frame: second,
        text: `The notochord, a rod of mesoderm under the midline, signals to the ectoderm above it, which thickens into the neural plate: one tissue telling another what to become is induction. In week ${LAYERS.NEURULATION_WEEK} the edges of the plate rise as the neural folds.` },
      { at: 0.86, name: 'The tube closes; the crest migrates', frame: third,
        text: 'The folds meet and fuse into the neural tube, which sinks below the surface and becomes the brain and spinal cord; if it fails to close, the result is spina bifida or anencephaly. Cells at the crests of the folds break away as the neural crest and migrate: they form the sensory and autonomic neurons, Schwann cells, pigment cells and the adrenal medulla. Beside the tube the mesoderm has split into somites.' },
    ],
    tracks: [
      lit('Cells entering at the primitive streak', [1, 0.85, 0.3], 0.1, 0.16, 0.56, 0.64, 0.8, 0.6),
      { kind: 'flow', name: 'Cells that become endoderm (drawn)', paths: [dive(-1, Y[0] - 37, 210), dive(1, Y[0] - 37, 210)], count: 26, radius: cellR, colors: [[1, 0.85, 0.3], [1, 0.85, 0.3], [0.95, 0.75, 0.2]], spread: 5, emit: [0.13, 0.36], life: 0.16, hold: 0.62 },
      lit('Endoderm', [0.95, 0.75, 0.2], 0.3, 0.38, 0.44, 0.52, 0.5, 0.35),
      { kind: 'flow', name: 'Cells that become mesoderm (drawn)', paths: [dive(-1, Y[0] - 8, 260), dive(1, Y[0] - 8, 260)], count: 30, radius: cellR, colors: [[1, 0.85, 0.3], [1, 0.85, 0.3], [0.95, 0.4, 0.35]], spread: 5, emit: [0.34, 0.54], life: 0.16, hold: 0.66 },
      lit('Mesoderm', [0.95, 0.4, 0.35], 0.46, 0.54, 0.6, 0.68, 0.5, 0.35),
      lit('Ectoderm', [0.4, 0.65, 1], 0.58, 0.62, 0.7, 0.76, 0.5, 0.35),
      lit('Notochord', [1, 0.9, 0.4], 0.68, 0.72, 0.86, 0.92, 0.9, 0.9),
      lit('Neural plate, then neural tube', [0.45, 0.7, 1], 0.74, 0.8, 0.96, 1, 0.55, 0.4),
      { kind: 'flow', name: 'Neural crest cells (drawn)', paths: crest, count: 20, radius: cellR, colors: [[0.6, 1, 0.75]], spread: 4, emit: [0.87, 0.95], life: 0.08, hold: 1.1 },
    ],
  };
}

export const scene: MicroScene = {
  key: 'germlayers', title: 'Germ layers and the neural tube', view: [0.15, 0.15, 1], study: ['reproductive', 'nervous'], build: germlayers, motion: gastrulation(),
  names: ["Ectoderm", "Neural plate, then neural tube", "Neural crest cells", "Mesoderm", "Notochord", "Endoderm", "Cells entering at the primitive streak"],
  of: () => false,
  blurb: 'The embryo cut across at three ages: cells diving in to make three layers, the neural plate folding, and the closed neural tube with crest cells, notochord and somites.',
};
