import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, sample, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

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

/**
 * The action potential, as motion. What is from a source and what is drawn:
 * the three levels of the trace and the length of the spike are published values; the exact shape of the curve between
 * them, the colours, the size of the ion dots and above all the speed at which the impulse is shown travelling are
 * drawing choices, said in the player. So the motion is labelled 'schematic'.
 */
const AP = {
  /** resting membrane potential, mV. measured: -70 mV is the value most commonly used; it varies between cells (OpenStax Anatomy and Physiology 2e, section 12.4 The Action Potential; https://openstax.org/books/anatomy-and-physiology-2e/pages/12-4-the-action-potential) */
  REST: -70,
  /** threshold, mV. measured: the voltage-gated sodium channels open once the membrane reaches -55 mV (same section; https://openstax.org/books/anatomy-and-physiology-2e/pages/12-4-the-action-potential) */
  THRESHOLD: -55,
  /** peak, mV. measured: the membrane potential reaches +30 mV by the time sodium has entered (same section; https://openstax.org/books/anatomy-and-physiology-2e/pages/12-4-the-action-potential) */
  PEAK: 30,
  /** how long the spike lasts, ms. measured: depolarization and repolarization take place "within approximately 2 milliseconds"; the inactivation gate closes after "a fraction of a millisecond" (same section; https://openstax.org/books/anatomy-and-physiology-2e/pages/12-4-the-action-potential). Drawn: threshold at 1.0 ms, peak at 1.4 ms, back through the resting level at about 2.4 ms */
  SPIKE: 2,
  /** the lowest point of the undershoot, mV. Drawn, not measured: the source says only that the potential falls below -70 mV while the potassium channels are still open */
  UNDERSHOOT_DRAWN: -80,
  /** conduction speed of a myelinated fibre, metres a second for each micrometre of its outer diameter (the "Hursh factor"). quoted, not measured there: "around 6" for large axons of peripheral nerves and the central nervous system, assumed by the authors for macaque pyramidal tract axons; the values in the literature run from 4.24 to 8.48 (Firmin et al. 2014, J Neurophysiol 112:1229, after Hursh 1939 and Swadlow and Waxman 1975; https://pmc.ncbi.nlm.nih.gov/articles/PMC4137254/). So this 10 um fibre conducts at about 60 m/s */
  HURSH: 6,
  /** the window of time the trace covers, ms, and the seconds it plays in */
  WINDOW: 6, SHOWN: 18,
  /** when the impulse is drawn reaching each place, ms after threshold at the trigger zone: the end of the bare first stretch, then each node of Ranvier, then the terminals. Drawn, not to scale: at 60 m/s the 3 mm take 0.05 ms */
  ARRIVE_DRAWN: [0.2, 0.55, 1.05, 1.55, 1.75] as [number, number, number, number, number],
  /** how much later the far end of a stretch of myelin is drawn than its near end, ms: the current under the myelin is fast, the wait is at the node. Drawn */
  UNDER_MYELIN_DRAWN: 0.15,
};
/** where things are along the axon, in micrometres: the same arithmetic as in neuron() */
function layout() {
  const R = S.SOMA / 2, y0 = -R * 0.8, top = y0 - 20, bare = top - 30, nodes: number[] = [];
  let y = bare;
  for (let k = 0; k < 3; k++) { const bot = y - S.INTERNODE; nodes.push(bot - S.NODE / 2); y = bot - S.NODE; }
  const endY = y - 60;
  return { R, y0, top, bare, nodes, endY, last: endY - 100 };
}
function actionPotential(): Motion {
  const L = layout(), W = AP.WINDOW, s = (u: number) => { const x = Math.min(1, Math.max(0, u)); return x * x * (3 - 2 * x); };
  const T0 = 1.0, TP = 1.4, TU = 2.6, TR = 4.0;                        // threshold, peak, the bottom of the undershoot, back at rest (ms)
  /** the membrane potential at the trigger zone, mV, at a time in ms */
  const vm = (ms: number) => (ms < 0.5 ? AP.REST : ms < T0 ? AP.REST + (AP.THRESHOLD - AP.REST) * ((ms - 0.5) / 0.5) ** 2 : ms < TP ? AP.THRESHOLD + (AP.PEAK - AP.THRESHOLD) * s((ms - T0) / (TP - T0))
    : ms < TU ? AP.PEAK + (AP.UNDERSHOOT_DRAWN - AP.PEAK) * s((ms - TP) / (TU - TP)) : ms < TR ? AP.UNDERSHOOT_DRAWN + (AP.REST - AP.UNDERSHOOT_DRAWN) * s((ms - TU) / (TR - TU)) : AP.REST);
  /** the colour laid over the membrane at that time: warm while it is depolarized, violet as it falls, blue through the undershoot. `ramp`: with the slow rise to threshold shown (the trigger zone) */
  const mix = (a: number[], b: number[], u: number) => a.map((v, i) => v + (b[i] - v) * u) as [number, number, number, number];
  const colour = (ms: number, ramp: boolean): [number, number, number, number] => (ms < T0 ? [1, 0.8, 0.25, ramp && ms > 0.5 ? 0.35 * ((ms - 0.5) / 0.5) : 0]
    : ms < TP ? mix([1, 0.7, 0.1, 0.5], [1, 0.22, 0.03, 1], s((ms - T0) / (TP - T0))) : ms < 2.36 ? mix([1, 0.22, 0.03, 1], [0.45, 0.15, 0.8, 0.9], (ms - TP) / (2.36 - TP))
    : ms < TR ? mix([0.2, 0.42, 1, 0.8], [0.2, 0.42, 1, 0], s((ms - 2.36) / (TR - 2.36))) : [0.2, 0.42, 1, 0]);
  const colours = (ramp: boolean, strength = 1) => Array.from({ length: 128 }, (_, k) => { const c = colour((k / 127) * W, ramp); return [c[0], c[1], c[2], c[3] * strength] as [number, number, number, number]; });
  /** how much a node swells as it fires: up with the spike, gone as it falls */
  const swell = sample((x) => { const ms = x * W; return ms < T0 ? 0 : ms < TP ? s((ms - T0) / (TP - T0)) : ms < 2.36 ? 1 - s((ms - TP) / (2.36 - TP)) : 0; }, 128);
  /** when the impulse is drawn reaching a height of the axon, ms after threshold */
  const [aBare, a1, a2, a3, aEnd] = AP.ARRIVE_DRAWN, at = [aBare, a1, a2, a3], um = AP.UNDER_MYELIN_DRAWN;
  const arrive = (y: number) => {
    if (y >= L.top) return 0;
    if (y >= L.bare) return aBare * ((L.top - y) / (L.top - L.bare));
    for (let k = 0; k < 3; k++) { const from = k ? L.nodes[k - 1] : L.bare; if (y > L.nodes[k] + 2) return at[k] + um * ((from - y) / (from - L.nodes[k])); }
    return y > L.nodes[2] - 2 ? a3 : a3 + (aEnd - a3) * Math.min(1, (L.nodes[2] - y) / (L.nodes[2] - L.last));
  };
  const span = L.top - L.last, delay = sample((u) => arrive(L.top - u * span) / W, 128);
  const along = { origin: [0, L.top, 0] as Vec3, axis: [0, -1, 0] as Vec3, length: span, delay };
  // ions at the trigger zone and at each node: sodium in while the spike rises, potassium out while it falls
  const sites = [{ y: (L.top + L.bare) / 2, t: T0 + 0.05 }, ...L.nodes.map((y, k) => ({ y, t: T0 + at[k + 1] }))], ions: Track[] = [];
  const ray = (y: number, a: number, inward: boolean): Vec3[] => { const far: Vec3 = [Math.cos(a) * 26, y, Math.sin(a) * 26], near: Vec3 = [Math.cos(a) * (S.AXON / 2 + 0.6), y, Math.sin(a) * (S.AXON / 2 + 0.6)]; return inward ? [far, near] : [near, far]; };
  for (const site of sites) {
    ions.push({ kind: 'flow', name: 'Sodium ions (Na⁺) going in', count: 24, radius: 1.0, colors: [[1, 0.78, 0.1]], paths: Array.from({ length: 8 }, (_, k) => ray(site.y, (k / 8) * Math.PI * 2, true)), emit: [site.t / W, (site.t + 0.4) / W], life: 0.3 / W });
    ions.push({ kind: 'flow', name: 'Potassium ions (K⁺) going out', count: 24, radius: 1.0, colors: [[0.35, 0.6, 1]], paths: Array.from({ length: 8 }, (_, k) => ray(site.y, ((k + 0.5) / 8) * Math.PI * 2, false)), emit: [(site.t + 0.45) / W, (site.t + 1.35) / W], life: 0.3 / W });
  }
  const ms = (v: number) => v / W;
  /** the cell body, the hillock and the bare first stretch of the axon: where the view is while the trace is drawn */
  const trigger: [Vec3, Vec3] = [[-42, L.bare - 12, -30], [42, L.R, 30]];
  return {
    kind: 'schematic', seconds: AP.WINDOW / 1000, shown: AP.SHOWN, loop: false, span: 'The window of the trace, with one action potential at the trigger zone',
    units: { per: S.U, origin: [0, 1.5, 0] },
    note: `The trace is the membrane potential at the trigger zone: its levels (${AP.REST}, ${AP.THRESHOLD} and +${AP.PEAK} mV) and its length (about ${AP.SPIKE} ms) are from OpenStax Anatomy and Physiology; the shape between them, the depth of the undershoot (drawn at ${AP.UNDERSHOOT_DRAWN} mV) and how long it lasts are drawn. Every point of the axon is coloured by the same curve, each a little later: warm while depolarized, violet as it repolarizes, blue through the undershoot. The dots are ions, drawn thousands of times too large, on paths that are drawn. The swelling of a node as it fires is a marker, not a change of size.`,
    scale: `The journey down the axon is not to that scale. A myelinated fibre ${S.FIBRE} µm across conducts at about ${AP.HURSH * S.FIBRE} m/s by the usual rule of ${AP.HURSH} m/s for each micrometre of its diameter (published values of that factor run from about 4 to 8), so in life the impulse covers the 3 mm drawn here in 0.05 ms, while the trigger zone has barely begun to depolarize, and the nodes fire almost together. Here it is shown taking ${aEnd} ms, about ${Math.round(aEnd / 0.05)} times too long, so that the jump from node to node can be seen.`,
    phases: [
      { at: 0, name: 'Resting potential', frame: trigger,
        text: `At rest the inside of the membrane is at about ${AP.REST} mV. Potassium leak channels let K⁺ out, which leaves the inside negative, and the sodium-potassium pump (3 Na⁺ out, 2 K⁺ in for each ATP) keeps the two gradients in place. The voltage-gated sodium and potassium channels are closed.` },
      { at: ms(0.5), name: 'Summation to threshold', frame: trigger,
        text: `Excitatory synapses on the dendrites and the cell body each depolarize the membrane a little (graded potentials). They add up in space and in time, and are summed at the axon hillock. If the total reaches threshold there, about ${AP.THRESHOLD} mV, the cell fires; if not, nothing is sent.` },
      { at: ms(T0), name: 'Depolarization: sodium rushes in', frame: trigger,
        text: `At threshold the voltage-gated Na⁺ channels open. Na⁺ flows in down its gradient, which depolarizes the membrane further and opens more channels: positive feedback. Within about half a millisecond the potential swings to about +${AP.PEAK} mV. The size of this spike is always the same: all or none.` },
      { at: ms(TP), name: 'Repolarization: potassium leaves', frame: trigger,
        text: 'At the peak the Na⁺ channels inactivate (a second gate closes them) and the slower voltage-gated K⁺ channels are open. K⁺ flows out and the potential falls back towards rest. While the Na⁺ channels are inactivated no stimulus, however strong, can fire the membrane again: the absolute refractory period. The impulse is already on its way down the axon.' },
      { at: ms(1.9), name: 'Saltatory conduction', frame: [[-45, L.nodes[1] - 75, -20], [45, L.nodes[1] + 75, 20]],
        text: `Under the myelin almost no current leaks out, so the depolarization spreads quickly inside the axon to the next node of Ranvier, where the Na⁺ channels are crowded and the action potential is made afresh. The impulse jumps from node to node (the view is at the second node: its red ring swells as it fires, a millimetre below the first and above the third): about ${AP.HURSH * S.FIBRE} m/s in a fibre this size, far faster than in a bare one, and at less cost to the pumps.` },
      { at: ms(2.4), name: 'Undershoot and refractory period', look: ['Axon terminals', 'Muscle fibre (the cell it signals to)'],
        text: 'The K⁺ channels are slow to close, so the potential dips below rest (hyperpolarization). During this relative refractory period only a stronger stimulus than usual can fire the membrane. Because the stretch just behind the impulse is refractory, the impulse cannot turn back: it travels one way, to the terminals, where it opens calcium channels and transmitter is released.' },
      { at: ms(TR), name: 'Back to rest',
        text: `The K⁺ channels close and the membrane is back at about ${AP.REST} mV, ready to fire again. Only a tiny fraction of the cell's ions crossed, so the gradients are hardly changed; the sodium-potassium pump restores them over time. A stronger stimulus does not make a bigger action potential: it makes more of them each second.` },
    ],
    tracks: [
      { kind: 'trace', title: 'Membrane potential at the trigger zone', x: { label: 'Time', unit: 'ms', min: 0, max: W }, y: { label: 'potential', unit: 'mV', min: -90, max: 40 },
        series: [{ name: 'Membrane potential', color: '#e0a458', values: sample((x) => vm(x * W), 240) }], marks: [{ y: AP.THRESHOLD, label: 'threshold' }, { y: AP.REST, label: 'rest' }] },
      // the incoming synapses fire, and the cell body follows them part of the way to threshold
      { kind: 'keys', part: 'Incoming synapses', glow: 0.5, keys: [{ at: 0, color: [1, 0.8, 0.25], tint: 0 }, { at: ms(0.3), color: [1, 0.8, 0.25], tint: 0 }, { at: ms(0.6), color: [1, 0.8, 0.25], tint: 0.9 }, { at: ms(1.1), color: [1, 0.8, 0.25], tint: 0.5 }, { at: ms(1.8), color: [1, 0.8, 0.25], tint: 0 }] },
      { kind: 'keys', part: 'Cell body (soma)', keys: [{ at: 0, color: [1, 0.8, 0.25], tint: 0 }, { at: ms(0.5), color: [1, 0.8, 0.25], tint: 0 }, { at: ms(1.0), color: [1, 0.8, 0.25], tint: 0.3 }, { at: ms(2.4), color: [1, 0.8, 0.25], tint: 0 }] },
      { kind: 'deform', part: 'Axon hillock', mode: 'colour', origin: [0, L.y0 + 2, 0], colors: colours(true), glow: 0.5 },
      { kind: 'deform', part: 'Axon', mode: 'colour', ...along, colors: colours(false), glow: 0.6 },
      // (the myelin itself does not fire: the pale band on it marks the current passing along the axon inside)
      { kind: 'deform', part: 'Myelin sheath', mode: 'colour', ...along, colors: colours(false, 0.3), glow: 0.2 },
      { kind: 'deform', part: 'Node of Ranvier', mode: 'colour', ...along, colors: colours(false), glow: 1.2 },
      { kind: 'deform', part: 'Node of Ranvier', mode: 'radial', ...along, curve: swell, amount: 9 },
      { kind: 'deform', part: 'Axon terminals', mode: 'colour', origin: [0, L.last, 0], axis: [0, -1, 0], length: 1, delay: [aEnd / W, aEnd / W], colors: colours(false), glow: 0.8 },
      ...ions,
    ],
  };
}

export const scene: MicroScene = {
  key: 'neuron', title: 'Neuron', view: [0.3, 0.1, 1], organ: ['Brain'], study: ['nervous'], first: 'Cell body (soma)', wide: 9, build: neuron, motion: actionPotential(),
  names: ["Cell body (soma)", "Nucleus", "Dendrites", "Incoming synapses", "Axon hillock", "Axon", "Myelin sheath", "Node of Ranvier", "Schwann cell", "Axon terminals", "Muscle fibre (the cell it signals to)"],
  of: (o) => o.system === 'nervous' && (o.tissue === 'nerve' || o.tissue === 'brain' || o.tissue === 'white_matter'),
  blurb: 'A motor neuron: cell body and dendrites, and the first three millimetres of its myelinated axon, down to its terminals on a muscle fibre.',
};
