import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, box, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The cerebral cortex, pia to white matter, with its glia. In micrometres, then enlarged by one factor. "reference":
 * the usual value of neuroanatomy texts (see MEASUREMENTS.md for which were checked against a source).
 */
const X = {
  /** metres of the scene per micrometre: 200 times life size */
  U: 2e-4,
  /** thickness of the six layers, I to VI. measured: total cortical thickness 2.5 mm on the analysed human cortex block (Cassot et al. 2006, Microcirculation 13:1-18 (author PDF); http://www.zib.de/userpage/prohaska/2005/docs/Cassot_et_al_Microcirculation2006.pdf). A search snippet of a review also gave von Economo global mean about 2.5 mm, range 1.3-4.5 mm */
  LAYERS: [250, 200, 600, 300, 500, 650] as number[],
  /** pyramidal cell bodies: layer III and layer V. measured: human pyramidal soma radius Q1/median/Q3 7.2/8.3/9.4 um (diameter about 14-19 um, n=2403); Betz cells 60-110 um long (Aird-Rossiter et al. 2025, Decoding Gray Matter, arXiv 2501.02100 (Table 2, NeuroMorpho reconstructions); Szocsics et al. 2021, Brain Struct Funct (PMC7817582); https://arxiv.org/html/2501.02100v4) */
  PYR: [20, 40] as [number, number],
  /** stellate (granule) cell. measured: human granule-type neurons soma radius Q1/median/Q3 3.1/4.0/7.4 um (diameter about 8 um, n=82); human GABAergic interneurons radius 4.5 um (diameter 9 um, n=6) (Aird-Rossiter et al. 2025, Decoding Gray Matter, arXiv 2501.02100 (Table 2, NeuroMorpho reconstructions); https://arxiv.org/html/2501.02100v4) */
  STELLATE: 9,
  /** astrocyte body and the reach of its processes. measured: a human protoplasmic astrocyte spans 143 +/- 6 um, its longest process 98 um; in rodents 56 um (Oberheim et al. 2009, J Neurosci; https://pmc.ncbi.nlm.nih.gov/articles/PMC2819812/). The cell body, about 10 um, was not found in a source */
  ASTRO: [10, 70] as [number, number],
  /** oligodendrocyte; microglial cell. measured: oligodendrocyte soma radius median 4.1 um (Q1-Q3 3.4-5.0), i.e. about 8 um across (mouse/rat, n=58); human ramified microglia cell body 5.9 x 6.9 um (min/max Feret), area 30.8 um2 (Aird-Rossiter et al. 2025, Decoding Gray Matter (arXiv 2501.02100v4; Commun Biol), Table 2; Torres-Platas et al. 2014, J Neuroinflammation 11:12, Table 1; https://arxiv.org/html/2501.02100v4 ; https://pmc.ncbi.nlm.nih.gov/articles/PMC3906907/) */
  OLIGO: 8, MICRO: 6,
  /** capillary. measured: human cortex capillaries mean diameter 5.91 um (SD 1.30) and 6.56 um (SD 1.27) in two blocks; 7.38 um entorhinal cortex in another study (Cassot et al. 2006, Microcirculation 13:1-18 (Table 3); Mozumder et al. 2019, Neuroimage Clin (PMC6514265) citing Bouras 2006; http://www.zib.de/userpage/prohaska/2005/docs/Cassot_et_al_Microcirculation2006.pdf) */
  CAP: 7,
  /** how many times too thick the dendrites and axons are drawn */
  FIBRE_DRAWN: 5,
};

function cortex() {
  const { U } = X, rand = rng(31), W = 460, D = 120, depth = X.LAYERS.reduce((a, b) => a + b, 0), WM = 320;
  const top: number[] = [0]; for (const t of X.LAYERS) top.push(top[top.length - 1] - t);          // the top of each layer, pia at 0
  const f = X.FIBRE_DRAWN, pyr: THREE.BufferGeometry[] = [], stel: THREE.BufferGeometry[] = [], axons: THREE.BufferGeometry[] = [], lines: THREE.BufferGeometry[] = [];
  const axAt: THREE.Vector3[] = []; let pAt = V(0, 0, -99);
  const pyramid = (c: THREE.Vector3, s: number) => {
    pyr.push(stick(c.clone().add(V(0, -s * 0.5, 0)), c.clone().add(V(0, s * 0.7, 0)), s * 0.55, 8, true, s * 0.12));
    const tip = V(c.x + (rand() - 0.5) * 30, top[1] + 40 + rand() * 120, c.z);
    pyr.push(stick(c.clone().add(V(0, s * 0.6, 0)), tip, 0.6 * f, 4, false, 0.35 * f));
    for (let k = 0; k < 4; k++) pyr.push(stick(tip, tip.clone().add(V((rand() - 0.5) * 160, 30 + rand() * 80, (rand() - 0.5) * 60)), 0.3 * f, 3));
    for (let k = 0; k < 5; k++) { const a = (k / 5) * 2 * Math.PI + rand(); pyr.push(stick(c.clone().add(V(0, -s * 0.4, 0)), c.clone().add(V(Math.cos(a) * (60 + rand() * 50), -30 - rand() * 50, Math.sin(a) * 40)), 0.4 * f, 3, false, 0.2 * f)); }
    const end = V(c.x + (rand() - 0.5) * 20, -depth - WM + 10, c.z); axons.push(stick(c.clone().add(V(0, -s * 0.5, 0)), end, 0.35 * f, 4)); axAt.push(end);
    if (c.z > pAt.z && s > 30) pAt = c;
  };
  for (let k = 0; k < 26; k++) pyramid(V(-W + 30 + (k % 13) * 68 + rand() * 30, top[2] - 80 - rand() * (X.LAYERS[2] - 160), -D + 20 + rand() * (2 * D - 40)), X.PYR[0]);
  for (let k = 0; k < 11; k++) pyramid(V(-W + 45 + k * 84 + rand() * 20, top[4] - 120 - rand() * (X.LAYERS[4] - 240), -D + 25 + rand() * (2 * D - 50)), X.PYR[1]);
  let sAt = V(0, 0, -99);
  for (const [layer, n] of [[1, 60], [3, 110], [5, 46]] as [number, number][]) for (let k = 0; k < n; k++) {
    const c = V(-W + 12 + rand() * (2 * W - 24), top[layer] - 15 - rand() * (X.LAYERS[layer] - 30), -D + 10 + rand() * (2 * D - 20));
    stel.push(blob(X.STELLATE / 2, X.STELLATE / 2, X.STELLATE / 2, c.x, c.y, c.z, 6)); for (let j = 0; j < 4; j++) stel.push(stick(c, c.clone().add(V((rand() - 0.5) * 60, (rand() - 0.5) * 60, (rand() - 0.5) * 40)), 0.25 * f, 3));
    if (layer === 3 && c.z > sAt.z) sAt = c;
  }
  for (let k = 0; k < 22; k++) { const y = top[0] - 20 - rand() * (X.LAYERS[0] - 40), z = -D + rand() * 2 * D; axons.push(stick(V(-W, y, z), V(W, y, z), 0.3 * f, 3)); }
  for (let k = 1; k <= 6; k++) lines.push(stick(V(-W, top[k], D), V(W, top[k], D), 1.6, 4), stick(V(W, top[k], D), V(W, top[k], -D), 1.6, 4));
  // glia
  const cap = [tube([V(120, 0, 30), V(108, -500, 40), V(130, -1100, 25), V(112, -1800, 38), V(125, -depth - WM, 30)], X.CAP / 2, 6, 6), tube([V(108, -500, 40), V(-40, -560, 10), V(-200, -520, 30)], X.CAP / 2, 6, 4), tube([V(130, -1100, 25), V(240, -1160, 0)], X.CAP / 2, 6, 3)];
  const astro: THREE.BufferGeometry[] = [], astroAt = [V(60, -420, 46), V(170, -980, 40), V(-110, -600, 36), V(70, -1700, 50)], feet = [V(108, -470, 42), V(128, -1040, 28), V(-100, -545, 22), V(113, -1740, 39)];
  astroAt.forEach((c, i) => { astro.push(blob(X.ASTRO[0] / 2, X.ASTRO[0] / 2, X.ASTRO[0] / 2, c.x, c.y, c.z, 10)); for (let j = 0; j < 9; j++) { const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(); astro.push(stick(c, c.clone().addScaledVector(d, X.ASTRO[1] * (0.6 + 0.4 * rand())), 0.5 * f, 4, false, 0.2 * f)); } astro.push(stick(c, feet[i], 0.6 * f, 4), blob(6, 3, 6, feet[i].x, feet[i].y, feet[i].z, 8)); });
  const oligo: THREE.BufferGeometry[] = [], oligoAt: THREE.Vector3[] = [];
  for (let k = 0; k < 4; k++) { const c = V(-300 + k * 190 + rand() * 30, -depth - 60 - rand() * (WM - 140), 30 + rand() * 40); oligoAt.push(c); oligo.push(blob(X.OLIGO / 2, X.OLIGO / 2, X.OLIGO / 2, c.x, c.y, c.z, 10)); const near = [...axAt].sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z)).slice(0, 4); for (const a of near) { const y = c.y + (rand() - 0.5) * 80; oligo.push(stick(c, V(a.x, y, a.z), 0.3 * f, 3), new THREE.CylinderGeometry(0.9 * f, 0.9 * f, 70, 8).translate(a.x, y, a.z)); } }
  const micro: THREE.BufferGeometry[] = [], microAt = [V(-60, -300, 60), V(200, -700, 55), V(-180, -1300, 58), V(40, -2100, 62)];
  for (const c of microAt) { micro.push(blob(X.MICRO / 2, X.MICRO / 2 + 1.5, X.MICRO / 2, c.x, c.y, c.z, 8)); for (let j = 0; j < 6; j++) { const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), m = c.clone().addScaledVector(d, 18); micro.push(stick(c, m, 0.25 * f, 3), stick(m, m.clone().add(V((rand() - 0.5) * 22, (rand() - 0.5) * 22, (rand() - 0.5) * 22)), 0.2 * f, 3), stick(m, m.clone().add(V((rand() - 0.5) * 22, (rand() - 0.5) * 22, (rand() - 0.5) * 22)), 0.2 * f, 3)); } }
  const pia = box(-W, 0, -D, W, 12, D), white = box(-W, -depth - WM, -D, W, -depth - WM + 6, D);

  const mid = -(depth + WM) / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-cx-pyr', name: 'Pyramidal neurons', kind: `cell body ${um(X.PYR[0])} to ${um(X.PYR[1])}`, cls: 'organ', color: [0.75, 0.5, 0.2], geometry: fin(merge(pyr)), label: at(pAt, 20),
      clue: 'The output cells of the cortex: a cone-shaped body, one long dendrite rising to the surface, and an axon leaving for the white matter. They excite, with glutamate.',
      description: 'The main neurons of the cortex, and its output: a pyramid-shaped body with one apical dendrite rising towards the surface, several basal dendrites, and an axon that leaves through the white matter. They are excitatory (glutamate). Those of layer III send their axons to other parts of the cortex; the large ones of layer V project out of it: to the brainstem and the spinal cord (the corticospinal tract, from the motor cortex).' },
    { id: 'micro-cx-stel', name: 'Stellate (granule) neurons', kind: `${um(X.STELLATE)} · layers II, IV, VI`, cls: 'organ', color: [0.3, 0.5, 0.75], geometry: fin(merge(stel)), label: at(sAt, 5),
      clue: 'Small star-shaped cells that stay within the cortex. They crowd the fourth layer, where the fibres from the thalamus arrive, and many of them inhibit, with GABA.',
      description: 'Small interneurons whose processes stay within the cortex. They fill layer IV, where the incoming fibres from the thalamus end, so that layer is thick in sensory cortex and thin in motor cortex. Many interneurons are inhibitory (GABA).' },
    { id: 'micro-cx-axon', name: 'Axons', kind: `drawn ${X.FIBRE_DRAWN}× too thick`, cls: 'organ', color: [0.7, 0.62, 0.3], geometry: fin(merge(axons)), label: at(V(axAt[3].x, -depth - WM * 0.5, axAt[3].z), 2),
      clue: 'They leave the grey matter downward, gain myelin, and together make up the white matter beneath it.',
      description: 'The axons of the pyramidal cells run down into the white matter, where they are myelinated: to the cortex of the same side (association fibres), of the other side (commissural fibres, through the corpus callosum) or to lower centres (projection fibres, through the internal capsule). The fibres running sideways in layer I link neighbouring columns.' },
    { id: 'micro-cx-astro', name: 'Astrocytes', kind: `reach ${um(X.ASTRO[1])}`, cls: 'organ', color: [0.4, 0.62, 0.4], geometry: fin(merge(astro)), label: at(astroAt[0], X.ASTRO[0] / 2),
      clue: 'Star-shaped glia with end-feet on the capillaries. They help form the blood–brain barrier, take up spent transmitter and potassium, and feed the neurons.',
      description: 'Star-shaped glial cells, a fifth to two fifths of the glia of the brain. Their end-feet cover the capillaries and help maintain the blood–brain barrier; they take up glutamate and potassium from around synapses, supply the neurons with lactate, and form the scar after injury.' },
    { id: 'micro-cx-oligo', name: 'Oligodendrocytes', kind: `${um(X.OLIGO)} · in the white matter`, cls: 'organ', color: [0.6, 0.4, 0.7], geometry: fin(merge(oligo)), label: at(oligoAt[1], X.OLIGO / 2),
      clue: 'The cells that make myelin in the brain and spinal cord. Each one wraps a stretch of several different axons.',
      description: 'The myelin-forming cells of the central nervous system. One oligodendrocyte wraps segments of many axons (a Schwann cell, in the peripheral nerves, wraps one segment of one axon). Myelin speeds conduction by letting the impulse jump from node to node. In multiple sclerosis the immune system attacks this myelin.' },
    { id: 'micro-cx-micro', name: 'Microglia', kind: `${um(X.MICRO)} · the brain's macrophages`, cls: 'organ', color: [0.8, 0.3, 0.3], geometry: fin(merge(micro)), label: at(microAt[0], X.MICRO / 2),
      clue: 'Small glia with fine, restless branches: the resident phagocytes of the brain, which arrive in it from outside early in development.',
      description: 'The resident immune cells of the central nervous system: small cells with fine branches that constantly feel their surroundings. On injury or infection they become phagocytes. Unlike the other glia they come not from the neural tube but from blood-forming tissue (mesoderm), early in development.' },
    { id: 'micro-cx-cap', name: 'Capillary', kind: `${um(X.CAP)} across`, cls: 'artery', color: [0.75, 0.14, 0.12], geometry: fin(merge(cap)), label: at(V(130, -1100, 25 + X.CAP / 2)),
      clue: 'Its lining cells are sealed to one another by tight junctions, so that most substances reach the brain only if they are carried across.',
      description: 'Brain capillaries have a continuous lining sealed by tight junctions: the blood–brain barrier. Small lipid-soluble molecules (oxygen, CO2, alcohol, anaesthetics) cross freely; glucose and amino acids need carriers; most drugs and proteins do not cross.' },
    { id: 'micro-cx-pia', name: 'Pia mater', kind: 'on the surface of the brain', cls: 'organ', color: [0.5, 0.42, 0.45], geometry: fin(pia), label: at(V(-150, 12, D)),
      clue: 'The innermost and most delicate of the three coverings, clinging to the surface of the brain into every groove.',
      description: 'The innermost of the three meninges, a thin membrane that follows the surface of the brain into every sulcus. Above it is the subarachnoid space with the cerebrospinal fluid, then the arachnoid and the dura.' },
    { id: 'micro-cx-lines', name: 'Borders of the six layers', kind: 'a guide, not a structure', cls: 'organ', color: [0.3, 0.3, 0.34], geometry: fin(merge([...lines, white])), label: at(V(W, top[3], D)),
      description: 'Lines marking the six layers, from the surface: I molecular (few cells), II external granular, III external pyramidal, IV internal granular (input from the thalamus), V internal pyramidal (output to the brainstem and cord), VI multiform (output to the thalamus). Below is white matter. The lines are a guide: in tissue one layer shades into the next.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the thickness of the fibres. The cortex drawn is ${(depth / 1000).toFixed(1)} mm thick.`,
    `Not to scale: dendrites and axons are drawn ${X.FIBRE_DRAWN} times too thick. About 250 neurons are drawn where a block this size holds some fifty thousand.`,
    'Glia are about as numerous as neurons. The fourth kind in the central nervous system, the ependymal cells that line the ventricles and help make cerebrospinal fluid, are not in this view; in peripheral nerves the glia are Schwann cells and satellite cells.',
    'A real one: the neurons here are drawn. The traced shape of a real human pyramidal cell is in the scene "Real neurons: five traced cells".',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'cortex', title: 'Cerebral cortex and glia', view: [0.3, 0.15, 1], study: ['nervous'], organ: ['Brain'], build: cortex,
  names: ["Pyramidal neurons", "Stellate (granule) neurons", "Axons", "Astrocytes", "Oligodendrocytes", "Microglia", "Capillary", "Pia mater", "Borders of the six layers"],
  of: (o) => /gyrus|lobe$/i.test(o.name),
  blurb: 'A column of cerebral cortex from the pia to the white matter: pyramidal and stellate neurons in six layers, with astrocytes, oligodendrocytes and microglia.',
};
