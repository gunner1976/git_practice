import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The adrenal gland, from its capsule to its core. In micrometres, then enlarged by one factor. "reference": the
 * usual value of histology texts (see the README for which were checked against a source).
 */
const D = {
  /** metres of the scene per micrometre: 260 times life size */
  U: 2.6e-4,
  /** thickness of each layer. measured: cortex 1 mm (0.7-1.3 mm); zones about 15% glomerulosa, 75% fasciculata, 10% reticularis (monkey) (WebPathology adrenal histology (cortex, human, search snippet); UNSW Embryology: Adrenal histology 002 (zones, monkey); https://embryology.med.unsw.edu.au/embryology/index.php/File:Adrenal_histology_002.jpg). Cortex thickness figure is human but seen only in a search snippet of https://webpathology.com/images/endocrine/adrenal/adrenal-histology/41608 (page returned 403); another snippet (Springer atlas) gave about 2 mm. Zone percentages on the page I opened are for monkey; a human autopsy study (Bangladesh, IMSEAR, snippet only, host unreachable) gave 14% / 78% / 7.5%, while another snippet put the reticularis at 27-37% of cortical width in men. CAPSULE 100 and MEDULLA 600 were not covered by any source */
  CAPSULE: 100, GLOM: 150, FASC: 800, RETIC: 200, MEDULLA: 600,
  /** a cell of the fasciculata; a cord is drawn two cells wide. measured: 18 um across in the rat (isolated cells) and 17 um in the dolphin; no human figure found (Roskelley and Auersperg 1990, In Vitro Cell Dev Biol 26:493; https://pubmed.ncbi.nlm.nih.gov/2161828/) */
  FASC_CELL: 18,
  /** a sinusoid between cords. measured: 5.5 um (sd 1.8) in the fasciculata of the rat, from casts of the vessels; no human figure found (Nakamura and Masuda 1981, Tohoku J Exp Med 134:203; https://www.jstage.jst.go.jp/article/tjem1920/134/2/134_2_203/_pdf) */
  SINUS: 6,
  /** a vein of the medulla, on its way to the central vein. reference: no measurement found; the central vein itself is 1.7 mm across where it leaves the gland (Matsuura et al., CT; https://www.ctisus.com/learning/journalclub/233137), too wide for this view */
  VEIN: 90,
};

function adrenal() {
  const rand = rng(71), { U } = D, X = 380, zb = -180;
  const y1 = -D.CAPSULE, y2 = y1 - D.GLOM, y3 = y2 - D.FASC, y4 = y3 - D.RETIC, y5 = y4 - D.MEDULLA;
  const zf = [-80, -20, 60, 120, 180];                                    // each layer is cut back further than the one below
  const capsule = new THREE.BoxGeometry(2 * X, D.CAPSULE, zf[0] - zb).translate(0, y1 / 2, (zf[0] + zb) / 2);
  const glom: THREE.BufferGeometry[] = [], fasc: THREE.BufferGeometry[] = [], sinus: THREE.BufferGeometry[] = [], retic: THREE.BufferGeometry[] = [], med: THREE.BufferGeometry[] = [], nerve: THREE.BufferGeometry[] = [];
  for (let x = -X + 30; x < X; x += 60) for (let z = zb + 30; z < zf[1]; z += 58) glom.push(blob(27, D.GLOM / 2 - 4, 27, x + (rand() - 0.5) * 8, (y1 + y2) / 2, z, 10));
  for (let x = -X + 22; x < X; x += 44) for (let z = zb + 20; z < zf[2]; z += 44) {
    fasc.push(new THREE.CylinderGeometry((2 * D.FASC_CELL) / 2, (2 * D.FASC_CELL) / 2, D.FASC, 8).translate(x, (y2 + y3) / 2, z));
    if (x + 22 < X) sinus.push(new THREE.CylinderGeometry(D.SINUS / 2, D.SINUS / 2, y1 - y4, 5, 1, true).translate(x + 22, (y1 + y4) / 2, z + 22));
  }
  const nodes: THREE.Vector3[][][] = [];
  for (let i = 0; i < 16; i++) { nodes.push([]); for (let j = 0; j < 6; j++) { nodes[i].push([]); for (let k = 0; k < 4; k++) nodes[i][j].push(V(-X + 24 + i * 49 + (rand() - 0.5) * 22, y3 - 8 - k * 61 + (rand() - 0.5) * 16, zb + 24 + j * 54 + (rand() - 0.5) * 20)); } }
  for (let i = 0; i < 16; i++) for (let j = 0; j < 6; j++) for (let k = 0; k < 4; k++) { const p = nodes[i][j][k]; if (k < 3) retic.push(stick(p, nodes[i][j][k + 1], 13, 6, true)); if (i < 15 && (i + j + k) % 2) retic.push(stick(p, nodes[i + 1][j][Math.min(3, k + (k % 2))], 12, 6, true)); if (j < 5 && (i + k) % 3 === 0) retic.push(stick(p, nodes[i][j + 1][k], 12, 6, true)); }
  for (let x = -X + 55; x < X; x += 108) for (let z = zb + 50; z < zf[4]; z += 104) for (const y of [y4 - 70, y4 - 200, y4 - 440, y4 - 545]) med.push(blob(48 + rand() * 12, 50 + rand() * 10, 48 + rand() * 12, x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 20, z + (rand() - 0.5) * 30, 10));
  const vy = y4 - 320, vein = [tube([V(-X - 20, vy, 60), V(-150, vy + 15, 80), V(100, vy - 10, 70), V(X + 60, vy, 90)], D.VEIN / 2, 12, 5), tube([V(-200, vy + 150, -40), V(-170, vy + 60, 30), V(-150, vy + 15, 80)], 24, 8, 4), tube([V(180, vy - 170, -30), V(150, vy - 80, 30), V(100, vy - 10, 70)], 24, 8, 4)];
  for (const x of [-242, -66, 110, 286]) nerve.push(tube([V(x - 30, 90, zf[0] + 6), V(x, 20, zf[0] + 5), V(x, y1 + 5, zf[0] + 5), V(x, y1 - 10, zf[1] + 12), V(x, y2 + 5, zf[1] + 12), V(x, y2 - 12, zf[2] + 2), V(x, y3 + 5, zf[2] + 2), V(x, y3 - 14, zf[3]), V(x, y4 + 5, zf[3]), V(x + 10, y4 - 30, zf[4] - 14), V(x + 20, y4 - 70, zf[4] - 6)], 4.5, 6, 4));

  const mid = y5 / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, (y - mid) * U + lift, z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-ad-capsule', name: 'Capsule', kind: `${um(D.CAPSULE)} thick`, cls: 'organ', color: [0.5, 0.42, 0.4], geometry: fin(capsule), label: at(-250, y1 / 2, zf[0]),
      clue: 'The coat of connective tissue round the gland. Its arteries break up into the capillaries that run inward through all the layers.',
      description: 'A coat of connective tissue. Arteries enter through it all round the gland and feed sinusoids that run inward, through the cortex to the medulla.' },
    { id: 'micro-ad-glom', name: 'Zona glomerulosa', kind: `${um(D.GLOM)} · aldosterone`, cls: 'organ', color: [0.75, 0.5, 0.2], geometry: fin(merge(glom)), label: at(-210, (y1 + y2) / 2, zf[1] + 6),
      clue: 'The thin outermost layer of the cortex, its cells in rounded clusters. It makes the hormone that makes the kidney keep sodium, and it answers to angiotensin II and to potassium.',
      description: 'The outer zone of the cortex: cells in rounded clusters. It makes aldosterone, the main mineralocorticoid, which acts on the distal tubule and collecting duct to reabsorb sodium (and water with it) and secrete potassium and H+: it raises blood volume and pressure. It is driven by angiotensin II (the renin–angiotensin system) and by high plasma potassium, and little by ACTH. "Salt."' },
    { id: 'micro-ad-fasc', name: 'Zona fasciculata', kind: `${um(D.FASC)} · cortisol`, cls: 'organ', color: [0.8, 0.68, 0.25], geometry: fin(merge(fasc)), label: at(-200, (y2 + y3) / 2, zf[2] + (2 * D.FASC_CELL) / 2),
      clue: 'The thick middle layer of the cortex: long straight cords of pale, fat-filled cells. It makes the stress hormone that raises blood glucose and damps the immune system, under ACTH.',
      description: 'The wide middle zone: straight cords of cells, pale with droplets of cholesterol. It makes cortisol, the main glucocorticoid: it raises blood glucose (gluconeogenesis, protein breakdown), and suppresses inflammation and immunity. Driven by ACTH from the anterior pituitary (which is driven by CRH from the hypothalamus); cortisol feeds back on both. "Sugar."' },
    { id: 'micro-ad-retic', name: 'Zona reticularis', kind: `${um(D.RETIC)} · androgens`, cls: 'organ', color: [0.6, 0.3, 0.25], geometry: fin(merge(retic)), label: at(-190, (y3 + y4) / 2, zf[3] + 6),
      clue: 'The innermost layer of the cortex, a network of branching cords. It makes weak male sex hormones, in both sexes.',
      description: 'The inner zone: a network of branching cords. It makes androgens (DHEA and androstenedione), weak ones that are converted elsewhere to testosterone and estrogens; in women they are the main source of androgen. "Sex." All the hormones of the cortex are steroids, made from cholesterol: they cross the cell membrane and act on receptors inside the cell that change gene transcription.' },
    { id: 'micro-ad-medulla', name: 'Medulla (chromaffin cells)', kind: `${um(D.MEDULLA)} · epinephrine`, cls: 'organ', color: [0.5, 0.3, 0.55], geometry: fin(merge(med)), label: at(-180, y4 - 200, zf[4] - 4),
      clue: 'The core of the gland: in effect a sympathetic ganglion whose cells have no axons, and release their transmitter into the blood as a hormone.',
      description: 'The core: clusters of chromaffin cells. They are modified postganglionic sympathetic neurons (from the neural crest) without axons: when the preganglionic fibres fire, they release epinephrine (about 80%) and norepinephrine into the blood. These are catecholamines, made from tyrosine; they act on receptors at the cell surface, fast and briefly: fight or flight.' },
    { id: 'micro-ad-sinus', name: 'Sinusoids', kind: 'capillaries, cortex to medulla', cls: 'artery', color: [0.7, 0.14, 0.12], geometry: fin(merge(sinus)), label: at(-X + 44, y2 - 250, zf[2] + 6),
      clue: 'They run straight inward between the cords, so the blood that reaches the core has already passed all the outer layers and is rich in cortisol.',
      description: 'Wide capillaries that run inward between the cords. The blood reaching the medulla has passed through the cortex and is rich in cortisol, which the chromaffin cells need to turn norepinephrine into epinephrine (it induces the enzyme, PNMT).' },
    { id: 'micro-ad-vein', name: 'Medullary veins', kind: `${um(D.VEIN)} across · to the central vein`, cls: 'vein', color: [0.28, 0.32, 0.65], geometry: fin(merge(vein)), label: at(X + 40, vy, 90 + D.VEIN / 2),
      clue: 'They gather the blood that has run inward through every layer and join into the single vein by which the gland drains: all its hormones leave this way.',
      description: 'The sinusoids empty into veins in the medulla, which join into one central vein, about 1.7 mm across where it leaves the gland and too large to draw at this scale. It carries the hormones of both cortex and medulla. The right adrenal vein enters the inferior vena cava, the left the renal vein.' },
    { id: 'micro-ad-nerve', name: 'Sympathetic nerve fibres', kind: 'preganglionic, to the medulla', cls: 'organ', color: [0.75, 0.65, 0.1], geometry: fin(merge(nerve)), label: at(-242, y2 - 300, zf[2] + 8),
      clue: 'They pass straight through the outer layers without stopping and end on the cells of the core, releasing acetylcholine.',
      description: 'Preganglionic sympathetic fibres from the spinal cord (by the splanchnic nerves). They pass through the cortex without synapsing and end directly on the chromaffin cells, releasing acetylcholine (nicotinic receptors): the only organ supplied by preganglionic fibres directly.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. From the capsule to the middle of the medulla: ${-y5} µm, of which the cortex is ${D.GLOM + D.FASC + D.RETIC} µm.`,
    'The layers are cut back like steps so that the top of each can be seen. From outside in, the cortex makes "salt, sugar, sex" (aldosterone, cortisol, androgens): the deeper, the sweeter. The medulla makes epinephrine.',
    'Simplified: the cords and clusters are drawn as solid shapes, not cell by cell; the nerve fibres are drawn on the cut face.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'adrenal', title: 'Adrenal gland: cortex and medulla', view: [0.3, 0.25, 1], study: ['endocrine'], build: adrenal,
  names: ["Capsule", "Zona glomerulosa", "Zona fasciculata", "Zona reticularis", "Medulla (chromaffin cells)", "Sinusoids", "Medullary veins", "Sympathetic nerve fibres"],
  of: (o) => /suprarenal|adrenal/i.test(o.name),
  blurb: 'A block of adrenal gland from capsule to core: the three zones of the cortex, the medulla, and the blood that flows from one to the other.',
};
