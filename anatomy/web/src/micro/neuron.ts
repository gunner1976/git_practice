import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * A motor neuron. In micrometres, then enlarged by one factor. "measured": checked against the source named;
 * "reference": the usual value of histology texts.
 */
const S = {
  /** metres of the scene per micrometre: 400 times life size */
  U: 4e-4,
  /** cell body, across. measured: large (alpha) motoneuron cell bodies 33-59 um, intermediate 24-33 um, human L5 (Kawamura, O'Brien, Okazaki and Dyck 1977 J Neuropathol Exp Neurol 36:861; https://mayoclinic.elsevierpure.com/en/publications/lumbar-motoneurons-of-man-ii-the-number-and-diameter-distribution) */
  SOMA: 55,
  /** nucleus. measured: motor cell bodies 67-135 um with a nucleus of 11-18 um (classic description) (Ferrucci et al. 2018 Histol Histopathol 33:1021 (review, quoting an older description); https://air.unimi.it/retrieve/ac8ba2d2-f917-47af-9b47-46b2ac2127af/Ferrucci-33-1021-1046-2018_compressed.pdf). Weak support: figure seen only in a search-result snippet, the PDF could not be read as text, and the species of the quoted description was not confirmed. Pale nucleus with a single prominent nucleolus is confirmed by several university histology pages (snippets) */
  NUCLEUS: 15,
  /** axon, and the outside of its myelin. measured: optimal g-ratio (axon/fibre) 0.6, matches some peripheral fibres; large human ventral-root motor axons are over 7 um (Chomiak and Hu 2009 PLoS One (PMC2771903), after Rushton 1951; https://pmc.ncbi.nlm.nih.gov/articles/PMC2771903/). Absolute sizes only loosely checked: a human post-mortem study classes ventral-root fibres over 7 um as motor (snippet); the human alpha-fibre peak diameter (Kawamura 1977 part I) could not be read */
  AXON: 6, FIBRE: 10,
  /** internode: the stretch of myelin made by one Schwann cell. measured: about 100 times the outer diameter of the fibre (Nat Commun 2015, 10.1038/ncomms9073) */
  INTERNODE: 1000,
  /** node of Ranvier, the bare gap. measured: 1-1.5 um (eLife 2017;6:e23329, in rat) */
  NODE: 1.2,
  /** a dendrite where it leaves the cell body. measured: 8 um in a spinal alpha-motoneuron (SynapseWeb table after Fiala and Harris 1999; https://synapseweb.clm.utexas.edu/tutorials/morphology-dendrites/some-typical-dimensions-dendrites-few-types-neurons). Animal: cat; no human figure found */
  DENDRITE: 8,
  /** how far the dendrites are drawn. They are cut short: in the same cell they extend about 1,100 um */
  REACH: 380,
  /** axon terminal (bouton). measured: cortical boutons average major diameter 1.1 um; C-boutons on alpha-motoneurons 3-6 um in human (3-8 um cat) (Bunce et al. 2011 Neuroimage (PMC3500621, snippet); Deardorff et al. 2014 Front Neural Circuits (PMC4167003); https://pmc.ncbi.nlm.nih.gov/articles/PMC4167003/). 2 um lies between ordinary boutons (about 1 um, rhesus monkey cortex, snippet only) and the large C-boutons on human motoneurons (3-6 um, full text read, citing Pullen 1992) */
  BOUTON: 2,
};

function neuron() {
  const { U } = S, rand = rng(41), R = S.SOMA / 2;
  // the cell body, and the dendrites: each a tapering branch that forks twice or three times
  const soma = blob(R, R * 0.85, R * 0.8, 0, 0, 0, 28);
  const dend: THREE.BufferGeometry[] = [], tips: THREE.Vector3[] = [], spine: THREE.BufferGeometry[] = [];
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, r: number, len: number, depth: number) => {
    const pts = [from.clone()]; let p = from.clone(), d = dir.clone().normalize();
    const n = Math.max(3, Math.round(len / 18));
    for (let k = 0; k < n; k++) { d.add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.35)).normalize(); p = p.clone().addScaledVector(d, len / n); pts.push(p); }
    const half = Math.floor(pts.length / 2);
    dend.push(tube(pts.slice(0, half + 1), r, 7, 2), tube(pts.slice(half), r * 0.8, 7, 2));
    for (let k = 1; k < pts.length; k += 2) if (depth > 0 && rand() < 0.7) { const out = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(); spine.push(stick(pts[k], pts[k].clone().addScaledVector(out, r * 0.8 + 1.4), 0.25, 5), blob(0.55, 0.55, 0.55, pts[k].x + out.x * (r * 0.8 + 1.6), pts[k].y + out.y * (r * 0.8 + 1.6), pts[k].z + out.z * (r * 0.8 + 1.6), 6)); }
    if (depth >= 3 || r < 0.7) { tips.push(p); return; }
    for (const sgn of [-1, 1]) { const side = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(d).normalize(); grow(p, d.clone().addScaledVector(side, sgn * (0.5 + rand() * 0.4)), r * 0.62, len * (0.6 + rand() * 0.25), depth + 1); }
  };
  const starts = [V(0.9, 0.5, 0.1), V(-0.9, 0.45, 0.2), V(0.3, 0.95, -0.4), V(-0.35, 0.9, 0.5), V(0.75, -0.2, -0.65), V(-0.8, -0.1, -0.6), V(0.1, 0.4, 0.95)];
  for (const s of starts) { const d = s.clone().normalize(); grow(V(d.x * R * 0.9, d.y * R * 0.78, d.z * R * 0.74), d, S.DENDRITE / 2, 150 + rand() * 60, 0); }
  // the axon: hillock, a bare first stretch, then three internodes of myelin with nodes between, then the bare end branches
  const AX = S.AXON / 2, FR = S.FIBRE / 2, y0 = -R * 0.8;
  const hillock = new THREE.CylinderGeometry(AX, R * 0.42, 22, 20, 1, true).rotateX(Math.PI).translate(0, y0 - 9, 0);
  let y = y0 - 20 - 30;                                                // 30 um of initial segment
  const myelin: THREE.BufferGeometry[] = [], nodes: THREE.BufferGeometry[] = [], schwann: THREE.BufferGeometry[] = [], nodeAt: THREE.Vector3[] = [];
  for (let k = 0; k < 3; k++) {
    const top = y, bot = y - S.INTERNODE;
    // the sheath, tapering in at each end (the paranode)
    const pts = [new THREE.Vector2(AX + 0.3, 0), new THREE.Vector2(FR, 6), new THREE.Vector2(FR, S.INTERNODE - 6), new THREE.Vector2(AX + 0.3, S.INTERNODE)];
    myelin.push(new THREE.LatheGeometry(pts, 20).translate(0, bot, 0));
    schwann.push(blob(2.2, 6, 3, FR + 0.9, (top + bot) / 2, 0, 12));     // the Schwann cell's nucleus, on the outside of its sheath
    y = bot - S.NODE;
    nodes.push(new THREE.TorusGeometry(AX + 0.15, 0.35, 6, 20).rotateX(Math.PI / 2).translate(0, bot - S.NODE / 2, 0)); nodeAt.push(V(AX, bot - S.NODE / 2, 0));
  }
  const endY = y - 60;
  const axon = [stick(V(0, y0 - 20, 0), V(0, endY, 0), AX, 14)];
  // the end branches and their boutons, on a muscle fibre
  const boutons: THREE.BufferGeometry[] = [], target = V(0, endY - 120, 0), ends: THREE.Vector3[] = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + rand(), e = V(Math.cos(a) * (18 + rand() * 30), target.y + 26 + rand() * 4, Math.sin(a) * (10 + rand() * 12));
    const mid = V(e.x * 0.5, endY - 45 - rand() * 20, e.z * 0.5);
    axon.push(tube([V(0, endY + 2, 0), mid, e], 0.9, 6, 4));
    boutons.push(blob(S.BOUTON * 0.9, S.BOUTON * 0.6, S.BOUTON * 0.9, e.x, e.y - 0.6, e.z, 10)); ends.push(e);
  }
  const fibre = new THREE.CylinderGeometry(25, 25, 220, 28, 1).rotateZ(Math.PI / 2).translate(0, target.y, 0);
  // synapses that other neurons make on this one: their end branches on the dendrites and the cell body
  const inputs: THREE.BufferGeometry[] = [], inAt = V(0, 0, 0);
  for (let k = 0; k < 9; k++) {
    const t = tips[Math.floor(rand() * tips.length)], on = k < 3 ? V(rand() - 0.5, rand() * 0.6, rand() - 0.5).normalize().multiplyScalar(R * 0.86) : t.clone().multiplyScalar(0.45 + rand() * 0.3);
    const out = on.clone().normalize(), from = on.clone().addScaledVector(out, 40 + rand() * 40).add(V(rand() * 30 - 15, rand() * 30 - 15, rand() * 30 - 15));
    inputs.push(tube([from, from.clone().lerp(on, 0.6).add(V(rand() * 8 - 4, rand() * 8 - 4, 0)), on.clone().addScaledVector(out, 1.6)], 0.5, 5, 4), blob(1.4, 1.4, 1.4, on.x + out.x * 1.2, on.y + out.y * 1.2, on.z + out.z * 1.2, 8));
    if (k === 0) inAt.copy(on);
  }
  const fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, 1.5, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + 1.5, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-soma', name: 'Cell body (soma)', kind: `about ${um(S.SOMA)} across`, cls: 'nerve', color: [0.55, 0.42, 0.24], geometry: fin(soma), label: at(V(R * 0.5, -R * 0.3, R * 0.6)),
      clue: 'Holds the nucleus and makes the proteins the whole cell needs. The small changes in voltage arriving from all the incoming synapses add up across its membrane.',
      description: 'The part of the neuron that holds the nucleus and most of the organelles, and makes its proteins (the rough ER here is dense enough to stain: Nissl substance). The graded potentials set up by the incoming synapses (excitatory ones depolarize, inhibitory ones hyperpolarize) spread over its membrane and add up, in space and in time. Take it away to see the nucleus.' },
    { id: 'micro-neuron-nucleus', name: 'Nucleus', kind: `organelle · ${um(S.NUCLEUS)}`, cls: 'vein', color: [0.34, 0.26, 0.6], geometry: fin(merge([blob(S.NUCLEUS / 2, S.NUCLEUS / 2, S.NUCLEUS / 2, 0, 2, 0, 16), blob(2.2, 2.2, 2.2, 3, 4, S.NUCLEUS / 2 - 1.5, 8)])), label: at(V(0, 2, S.NUCLEUS / 2)),
      clue: 'Holds the DNA. A mature nerve cell has left the cell cycle, so this never divides again.',
      description: 'Large, pale and round, with one dark nucleolus. A mature neuron has left the cell cycle (G0) and does not divide: neurons lost in the adult are, with few exceptions, not replaced.' },
    { id: 'micro-dendrite', name: 'Dendrites', kind: `${um(S.DENDRITE)} at the base, tapering`, cls: 'nerve', color: [0.5, 0.4, 0.2], geometry: fin(merge([...dend, ...spine])), label: at(tips[2].clone().multiplyScalar(0.55)),
      clue: 'The branches that receive: most of the synapses from other cells are on these. They carry graded potentials towards the cell body, fading with distance.',
      description: 'The branched processes that receive signals. Most synapses from other neurons end on them, many on the small spines along their length. They carry graded potentials, not action potentials: a change in voltage that is larger for a stronger input and fades as it spreads towards the cell body.' },
    { id: 'micro-input', name: 'Incoming synapses', kind: 'axon terminals of other neurons', cls: 'artery', color: [0.75, 0.3, 0.5], geometry: fin(merge(inputs)), label: at(inAt),
      clue: 'Where other cells pass their signals to this one: each may push the membrane a little towards firing, or away from it.',
      description: 'The end branches of other neurons, on the dendrites and the cell body. A motor neuron has thousands. Each releases a transmitter that opens ion channels in this cell: an excitatory postsynaptic potential (EPSP) if the membrane is depolarized, an inhibitory one (IPSP) if it is hyperpolarized or held near rest. No single one is enough to fire the cell: they are summed.' },
    { id: 'micro-hillock', name: 'Axon hillock', kind: 'trigger zone', cls: 'nerve', color: [0.75, 0.38, 0.08], geometry: fin(hillock), label: at(V(R * 0.2, y0 - 8, R * 0.2)),
      clue: 'Where the decision is made. If the summed input reaches threshold here, an action potential begins; if not, nothing is sent.',
      description: 'The cone where the axon leaves the cell body. With the bare first stretch of the axon just below it, it has the highest density of voltage-gated sodium channels, so it has the lowest threshold: if the summed potentials reach about -55 mV here, an action potential starts, always of the same size (all or none). A stronger stimulus gives more action potentials per second, not bigger ones.' },
    { id: 'micro-axon', name: 'Axon', kind: `${um(S.AXON)} across; in life up to a metre long`, cls: 'nerve', color: [0.62, 0.5, 0.18], geometry: fin(merge(axon)), label: at(V(AX, y0 - 38, 0)),
      clue: 'The single long process that carries the action potential away from the cell body, without loss, to the terminals.',
      description: 'The one process that sends. It carries action potentials away from the cell body: sodium channels open and sodium enters (depolarization), then potassium channels open and potassium leaves (repolarization), and the sodium-potassium pump restores the gradients. The refractory period behind the impulse keeps it travelling one way. Only its first three millimetres are drawn: at this scale an axon to the foot would be 400 metres long.' },
    { id: 'micro-myelin', name: 'Myelin sheath', kind: `fibre ${um(S.FIBRE)} across; each stretch ${S.INTERNODE / 1000} mm`, cls: 'fascia', color: [0.66, 0.63, 0.55], geometry: fin(merge(myelin)), label: at(V(FR, y0 - 50 - S.INTERNODE * 0.3, 0)),
      clue: 'Layers of membrane, mostly lipid, wrapped round and round the fibre. It insulates, so the impulse does not have to be renewed along the wrapped stretches.',
      description: 'Many layers of cell membrane wrapped around the axon: an insulator, mostly lipid, which is why white matter is white. It stops current leaking out and lowers the membrane\'s capacitance, so the depolarization at one node reaches the next quickly and the impulse jumps from node to node (saltatory conduction): up to 100 m/s and more, against about 1 m/s in a bare fibre of this size. Each stretch (internode) is about a hundred times as long as the fibre is thick. In multiple sclerosis the myelin of the central nervous system is lost.' },
    { id: 'micro-node', name: 'Node of Ranvier', kind: `gap · ${um(S.NODE)}`, cls: 'artery', color: [0.9, 0.25, 0.2], geometry: fin(merge(nodes)), label: at(nodeAt[0]),
      clue: 'A gap of about a micrometre where the fibre is bare. The channels are crowded here: the only places along the wrapped fibre where the impulse is renewed.',
      description: 'The short bare gap between two stretches of myelin. The voltage-gated sodium channels of a myelinated axon are concentrated here, so this is where the action potential is regenerated, node after node. Marked with a red ring: the gap itself is a thousandth of the length of the myelin either side of it.' },
    { id: 'micro-schwann', name: 'Schwann cell', kind: 'glial cell · one to each stretch of myelin', cls: 'vein', color: [0.5, 0.42, 0.7], geometry: fin(merge(schwann)), label: at(V(FR + 2.6, y0 - 50 - S.INTERNODE / 2, 0)),
      clue: 'The supporting cell that makes the wrapping in a peripheral nerve: one of these for each wrapped stretch. In the brain and spinal cord another cell does this, for many fibres at once.',
      description: 'The glial cell that makes myelin in the peripheral nervous system. Each one wraps a single stretch of a single axon; its nucleus (drawn) lies on the outside of the sheath. In the central nervous system the oligodendrocyte does the same, each for many axons. Schwann cells also help a cut peripheral axon to regrow, which central axons do not.' },
    { id: 'micro-terminal', name: 'Axon terminals', kind: `boutons · ${um(S.BOUTON)}`, cls: 'artery', color: [0.8, 0.3, 0.55], geometry: fin(merge(boutons)), label: at(ends[1]),
      clue: 'The swollen ends. When the impulse arrives, calcium enters and vesicles of transmitter fuse with the membrane.',
      description: 'The swollen ends of the axon\'s branches, each pressed to the cell it signals to. The arriving action potential opens voltage-gated calcium channels; calcium enters; vesicles fuse with the membrane and release their transmitter into the cleft (here acetylcholine, on a muscle fibre: the neuromuscular junction). See the Synapse scene for what is inside one.' },
    { id: 'micro-target', name: 'Muscle fibre (the cell it signals to)', kind: 'postsynaptic cell · 50 µm across', cls: 'muscle', color: [0.55, 0.16, 0.14], geometry: fin(fibre), label: at(V(70, target.y + 12, 20)),
      clue: 'The cell on the receiving side of this neuron\'s terminals. Its receptors open when the transmitter binds, and it contracts.',
      description: 'A short piece of the skeletal muscle fibre this motor neuron drives. Acetylcholine opens the nicotinic receptors of its motor end plate; the fibre depolarizes, fires its own action potential and contracts. One motor neuron and all the fibres it drives are a motor unit.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The cell body is ${S.SOMA} µm across and the dendrites are drawn out to about ${S.REACH} µm and cut short there (in life they reach about a millimetre); the axon is ${S.AXON} µm thick, and what is drawn of it is ${((y0 - endY) / 1000).toFixed(1)} mm long: three stretches of myelin of ${S.INTERNODE / 1000} mm each, a hundred times the fibre's thickness, which is the measured proportion.`,
    'Simplified: the branching of the dendrites is generated, not traced from a real cell; a real motor neuron has thousands of incoming synapses and its dendrites reach further; the axon is cut short.',
    'A real one: this cell is drawn from published sizes. Traced shapes of real neurons, among them a motor neuron, are in the scene "Real neurons: five traced cells".',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'neuron', title: 'Neuron', view: [0.3, 0.1, 1], organ: ['Brain'], study: ['nervous'], first: 'Cell body (soma)', wide: 9, build: neuron,
  names: ["Cell body (soma)", "Nucleus", "Dendrites", "Incoming synapses", "Axon hillock", "Axon", "Myelin sheath", "Node of Ranvier", "Schwann cell", "Axon terminals", "Muscle fibre (the cell it signals to)"],
  of: (o) => o.system === 'nervous' && (o.tissue === 'nerve' || o.tissue === 'brain' || o.tissue === 'white_matter'),
  blurb: 'A motor neuron: cell body and dendrites, and the first three millimetres of its myelinated axon, down to its terminals on a muscle fibre.',
};
