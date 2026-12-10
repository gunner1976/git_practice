import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, box, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The lining of the roof of the nose and the olfactory bulb above it. In micrometres, then enlarged by one factor.
 * "reference": the usual value of histology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const O = {
  /** metres of the scene per micrometre: 600 times life size */
  U: 6e-4,
  /** thickness of the olfactory epithelium. measured: mean epithelial height 53.2 (age 30-39), 43.5 (40-49), 27.2 (50-59), 20.4 (60 and over) in men, similar in women; Gray (Standring 2005) cited as up to 100 um (Jafari 2006, PhD thesis, Univ. of Health Sciences Lahore (human olfactory mucosa); https://www.uhs.edu.pk/downloads/dr_fahim_thesis.pdf) */
  EPI: 55,
  /** receptor neuron: cell body, and the length of its cilia. measured: human receptor cell bodies about 4 to 6 um, 10 to 20 cilia each; mouse cilia generally 10-25 um, occasionally 40-45 um (Review in J Neurol Surg B Skull Base 2014 (PMC4176544); BioNumbers 112193 (mouse, snippet); https://pmc.ncbi.nlm.nih.gov/articles/PMC4176544/). CILIA 40 um: no human length found; the mouse figure (BioNumbers snippet, page timed out when opened) puts 40 at the long end; Wikipedia says up to 100 um without naming a species */
  NEURON: 6, CILIA: 40,
  /** layers above: connective tissue, and the bone (cribriform plate). measured: lamina propria 140-143 um in adults (Jafari 2006, thesis); the plate measured from 9 to 522 um */
  LAMINA: 140, BONE: 150,
  /** glomerulus, across. measured: in mammals glomeruli typically range between 50 and 120 um in diameter (Wikipedia, Glomerulus (olfaction), citing Pinching and Powell 1971 and Kosaka 1998 (last resort); https://en.wikipedia.org/wiki/Glomerulus_(olfaction)). 2008 (PMC2440537) measured human glomeruli but gives the diameters only in a supplement; one search snippet of a comparative table suggested about 60 um for humans but the table was garbled and the page blocked. Mouse median 77.5 um (snippet) */
  GLOM: 110,
  /** mitral cell body. measured: mitral cells have large cell bodies (over 20 um) (Nagayama, Homma and Imamura 2014, Front Neural Circuits (PMC4153298); https://pmc.ncbi.nlm.nih.gov/articles/PMC4153298/) */
  MITRAL: 26,
  /** how many times too thick the axons and cilia are drawn */
  FIBRE_DRAWN: 3,
};

function olfactory() {
  const { U } = O, rand = rng(67), W = 210, D = 32, f = O.FIBRE_DRAWN, y0 = 0, yE = O.EPI, yL = yE + O.LAMINA, yB = yL + O.BONE;
  const neu: THREE.BufferGeometry[] = [], cil: THREE.BufferGeometry[] = [], sup: THREE.BufferGeometry[] = [], basal: THREE.BufferGeometry[] = [], glom: THREE.BufferGeometry[] = [], mit: THREE.BufferGeometry[] = [];
  const holes = [-120, 20, 150], gc = holes.map((x, i) => V(x + (i - 1) * 6, yB + 40 + O.GLOM / 2, 0));
  let nAt = V(0, 0, -99);
  for (let k = 0; k < 22; k++) {
    const x = -W + 14 + k * 18.5 + rand() * 4, z = -D + 8 + rand() * (2 * D - 16), ys = 16 + rand() * 24, h = holes.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)), g = gc[holes.indexOf(h)];
    neu.push(blob(O.NEURON / 2, O.NEURON / 2 + 1, O.NEURON / 2, x, ys, z, 8), stick(V(x, ys, z), V(x, y0 + 1, z), 0.5 * f, 4), blob(1.8, 1.4, 1.8, x, y0, z, 6),
      tube([V(x, ys, z), V(x + (h - x) * 0.25, yE + 20, z * 0.7), V(h + (rand() - 0.5) * 14, yL - 10, z * 0.3), V(h + (rand() - 0.5) * 12, yB + 6, z * 0.3), g.clone().add(V((rand() - 0.5) * 50, -O.GLOM * 0.3, (rand() - 0.5) * 30))], 0.3 * f, 4, 5));
    for (let j = 0; j < 7; j++) { const a = (j / 7) * 2 * Math.PI + rand(), l = O.CILIA * (0.6 + 0.4 * rand()); cil.push(tube([V(x, y0 - 1, z), V(x + Math.cos(a) * l * 0.4, y0 - 5 - rand() * 4, z + Math.sin(a) * l * 0.3), V(x + Math.cos(a) * l, y0 - 7 - rand() * 6, z + Math.sin(a) * l * 0.6)], 0.12 * f, 3, 3)); }
    if (z > nAt.z) nAt = V(x, ys, z);
    sup.push(stick(V(x + 9, yE - 2, z), V(x + 9, y0 + 0.5, z), 3.2, 6, true, 4.4));
    if (k % 2 === 0) basal.push(blob(4.2, 3.4, 4.2, x + 4, yE - 4, z, 8));
  }
  for (const g of gc) glom.push(blob(O.GLOM / 2, O.GLOM / 2, O.GLOM / 2 * 0.55, g.x, g.y, g.z, 18));
  const mAt: THREE.Vector3[] = [];
  gc.forEach((g, i) => { for (const s of [-1, 1]) { const c = V(g.x + s * 34, g.y + O.GLOM / 2 + 60 + (s > 0 ? 18 : 0), 8); mAt.push(c); mit.push(blob(O.MITRAL / 2, O.MITRAL / 2 + 3, O.MITRAL / 2, c.x, c.y, c.z, 12), stick(c, g.clone().add(V(s * 10, O.GLOM * 0.25, 8)), 1.0 * f, 5, false, 0.5 * f), stick(g.clone().add(V(s * 10, O.GLOM * 0.25, 8)), g.clone().add(V(s * 26, -6, 8)), 0.4 * f, 4), stick(g.clone().add(V(s * 10, O.GLOM * 0.25, 8)), g.clone().add(V(-s * 8, -12, 8)), 0.4 * f, 4), tube([c, c.clone().add(V(-10, 26, 0)), V(c.x - 60, yB + 40 + O.GLOM + 118 + i * 5 + (s > 0 ? 4 : 0), 8), V(-W - 20, yB + 40 + O.GLOM + 122 + i * 5 + (s > 0 ? 4 : 0), 8)], 0.5 * f, 5, 5)); } });
  const bone: THREE.BufferGeometry[] = []; { const edges = [-W, ...holes.flatMap((h) => [h - 13, h + 13]), W]; for (let k = 0; k < edges.length; k += 2) bone.push(box(edges[k], yL, -D, edges[k + 1], yB, D)); }
  const gland = [blob(16, 14, 14, 78, yE + 44, -6, 12), blob(13, 12, 12, 100, yE + 56, 4, 12), blob(12, 11, 11, 62, yE + 62, 6, 12), tube([V(80, yE + 34, -4), V(84, yE - 10, -2), V(84, y0, -2)], 3, 6, 4)];

  const top = yB + 40 + O.GLOM + 140, mid = (top - 14) / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-ol-neuron', name: 'Olfactory receptor neurons', kind: `cell body ${um(O.NEURON)}`, cls: 'organ', color: [0.75, 0.5, 0.2], geometry: fin(merge(neu)), label: at(nAt, O.NEURON / 2),
      clue: 'Nerve cells exposed at the surface of the body: one end reaches the air of the nose, the other passes through the skull to the brain. They are replaced throughout life.',
      description: 'Bipolar neurons, about ten million of them: a dendrite ending in a knob at the surface, and a thin unmyelinated axon running up through the bone to the olfactory bulb. Each expresses just one of about 400 kinds of odorant receptor. They are among the few neurons replaced throughout life (every month or two), from the basal cells.' },
    { id: 'micro-ol-cilia', name: 'Olfactory cilia', kind: `${um(O.CILIA)} · in the mucus`, cls: 'organ', color: [0.85, 0.75, 0.3], geometry: fin(merge(cil)), label: at(V(nAt.x + 14, y0 - 8, nAt.z + 8)),
      clue: 'Long, motionless hairs spreading from the tip of each sensory cell into the mucus. The receptor proteins that bind odour molecules are in their membrane.',
      description: 'Each knob carries ten to twenty long cilia that lie in the mucus and do not beat. The odorant receptors are in their membrane: G protein-coupled receptors. A bound odorant activates a G protein, adenylyl cyclase makes cAMP, cAMP opens ion channels, and the neuron depolarizes and fires.' },
    { id: 'micro-ol-support', name: 'Supporting cells', kind: 'columns between the neurons', cls: 'organ', color: [0.55, 0.4, 0.55], geometry: fin(merge(sup)), label: at(V(-W + 14 + 9, 30, D - 4)),
      clue: 'Tall cells between the sensory neurons that hold them up, insulate them and break down what the mucus has trapped.',
      description: 'Tall columnar cells that support and insulate the receptor neurons, much as glia do, and detoxify inhaled chemicals.' },
    { id: 'micro-ol-basal', name: 'Basal cells', kind: 'stem cells', cls: 'organ', color: [0.35, 0.55, 0.45], geometry: fin(merge(basal)), label: at(V(-W + 18, yE - 4, D - 6)),
      clue: 'Stem cells at the base of the lining that go on making new sensory neurons through adult life: a rare thing in the nervous system.',
      description: 'Stem cells on the basement membrane. They divide to replace the receptor neurons and the supporting cells: one of very few places where new neurons are made in the adult.' },
    { id: 'micro-ol-gland', name: 'Olfactory (Bowman\'s) gland', kind: 'makes the mucus', cls: 'organ', color: [0.4, 0.5, 0.75], geometry: fin(merge(gland)), label: at(V(78, yE + 44, 8)),
      clue: 'Secreting cells under the lining, with a duct that opens on the surface. Its watery mucus dissolves odour molecules and washes the old ones away.',
      description: 'Glands in the connective tissue whose secretion covers the surface. Odorants must dissolve in this mucus to reach the cilia; binding proteins in it carry them, and the flow clears them away.' },
    { id: 'micro-ol-bone', name: 'Cribriform plate', kind: `${um(O.BONE)} · of the ethmoid bone`, cls: 'bone', color: [0.6, 0.57, 0.48], geometry: fin(merge(bone)), label: at(V(-60, (yL + yB) / 2, D)),
      clue: 'A thin sheet of bone in the roof of the nose, pierced like a sieve. The fibres of the nerve of smell pass up through its holes.',
      description: 'The sieve-like plate of the ethmoid bone that forms the roof of the nasal cavity and the floor of the skull above it. The bundles of olfactory axons (together, cranial nerve I) pass through its holes. A blow to the head can shear them off: loss of smell.' },
    { id: 'micro-ol-glom', name: 'Glomeruli', kind: `${um(O.GLOM)} · in the olfactory bulb`, cls: 'organ', color: [0.4, 0.6, 0.6], geometry: fin(merge(glom)), label: at(gc[1].clone().add(V(-O.GLOM * 0.3, O.GLOM * 0.2, O.GLOM * 0.28))),
      clue: 'Balls of synapses in the bulb. All the sensory cells that carry the same kind of receptor, scattered across the nose, send their axons to the same one: each stands for one receptor type.',
      description: 'Round knots of synapses in the olfactory bulb. The axons of all the receptor neurons that express the same receptor, thousands of them from all over the epithelium, converge on one or two glomeruli. A smell is a pattern of active glomeruli.' },
    { id: 'micro-ol-mitral', name: 'Mitral cells', kind: `${um(O.MITRAL)} · to the olfactory tract`, cls: 'organ', color: [0.7, 0.3, 0.3], geometry: fin(merge(mit)), label: at(mAt[3], O.MITRAL / 2),
      clue: 'The second neurons of the pathway. Their dendrites meet the incoming axons in the balls of synapses, and their axons run straight to the cortex without passing through the thalamus.',
      description: 'The output neurons of the bulb: each sends a dendrite into one glomerulus, and its axon runs back in the olfactory tract to the olfactory (piriform) cortex of the temporal lobe, the amygdala and the entorhinal cortex beside the hippocampus. Smell is the only sense that reaches the cortex without first relaying in the thalamus, and it reaches the limbic system directly: hence its pull on memory and emotion.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the thickness of the fibres. The lining is ${O.EPI} µm thick; a glomerulus is ${O.GLOM} µm.`,
    `Not to scale: axons, dendrites and cilia are drawn ${f} times too thick; twenty-two receptor neurons are drawn for three glomeruli, where thousands converge on each.`,
    'The nasal cavity is at the bottom, the brain at the top. Not drawn: the mucus itself, the other cells of the bulb, and the trigeminal endings in the nose that sense irritants.',
    'A real one: the mitral cells here are drawn. The traced shape of a real mitral cell (of a mouse) is in the scene "Real neurons: five traced cells".',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'olfactory', title: 'Smell: nose lining and olfactory bulb', view: [0.2, 0.15, 1], study: ['nervous'], build: olfactory,
  names: ["Olfactory receptor neurons", "Olfactory cilia", "Supporting cells", "Basal cells", "Olfactory (Bowman's) gland", "Cribriform plate", "Glomeruli", "Mitral cells"],
  of: (o) => /olfactory/i.test(o.name),
  blurb: 'From the roof of the nose to the brain: receptor neurons with their cilia, the bone their axons pass through, and the glomeruli and mitral cells of the olfactory bulb.',
};
