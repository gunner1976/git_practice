import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, sample, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';
import { cerebellar, cortical, csfSpace, ofCord } from './parts.ts';
import { HH, hhAt, hhRun, pulse, spikes, threshold } from './hh.ts';

/**
 * A motor neuron. In micrometres, then enlarged by one factor. "measured": checked against the source named;
 * "reference": the usual value of histology texts.
 */
const S = {
  /** metres of the scene per micrometre: 400 times life size */
  U: 4e-4,
  /** cell body, across. measured: large (alpha) motoneuron cell bodies 33-59 um, intermediate 24-33 um, human L5 (Kawamura, O'Brien, Okazaki and Dyck 1977 J Neuropathol Exp Neurol 36:861; https://mayoclinic.elsevierpure.com/en/publications/lumbar-motoneurons-of-man-ii-the-number-and-diameter-distribution); 40 um is taken, inside that human range and the size of the traced (rat) lumbar motor neuron of the scene Real neurons (neurons.ts R.MOTOR) */
  SOMA: 40,
  /** nucleus. measured: motor cell bodies 67-135 um with a nucleus of 11-18 um (classic description) (Ferrucci et al. 2018 Histol Histopathol 33:1021 (review, quoting an older description); https://air.unimi.it/retrieve/ac8ba2d2-f917-47af-9b47-46b2ac2127af/Ferrucci-33-1021-1046-2018_compressed.pdf). Weak support: figure seen only in a search-result snippet, the PDF could not be read as text, and the species of the quoted description was not confirmed. Pale nucleus with a single prominent nucleolus is confirmed by several university histology pages (snippets) */
  NUCLEUS: 15,
  /** axon, and the outside of its myelin. measured: optimal g-ratio (axon/fibre) 0.6, matches some peripheral fibres; large human ventral-root motor axons are over 7 um (Chomiak and Hu 2009 PLoS One (PMC2771903), after Rushton 1951; https://pmc.ncbi.nlm.nih.gov/articles/PMC2771903/). Absolute sizes only loosely checked: a human post-mortem study classes ventral-root fibres over 7 um as motor (snippet); the human alpha-fibre peak diameter (Kawamura 1977 part I) could not be read. The fibre, 10 um, also lies within the 8-11 um the traced motor neuron's axon measures beyond its first 0.8 mm (neurons.ts R.MOTOR_AXON) */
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
      description: 'Many layers of cell membrane wrapped around the axon: an insulator, mostly lipid, which is why white matter is white. It stops current leaking out and lowers the membrane\'s capacitance, so the depolarization at one node reaches the next quickly and the impulse jumps from node to node (saltatory conduction): up to 100 m/s and more, against a few metres a second in a bare fibre of this size (a bare fibre speeds up only with the square root of its diameter). Each stretch (internode) is about a hundred times as long as the fibre is thick. In multiple sclerosis the myelin of the central nervous system is lost.' },
    { id: 'micro-node', name: 'Node of Ranvier', kind: `gap · ${um(S.NODE)}`, cls: 'artery', color: [0.9, 0.25, 0.2], geometry: fin(merge(nodes)), label: at(nodeAt[0]),
      clue: 'A gap of about a micrometre where the fibre is bare. The channels are crowded here: the only places along the wrapped fibre where the impulse is renewed.',
      description: 'The short bare gap between two stretches of myelin. The voltage-gated sodium channels of a myelinated axon are concentrated here, so this is where the action potential is regenerated, node after node. Marked with a red ring: the gap itself is a thousandth of the length of the myelin either side of it.' },
    { id: 'micro-schwann', name: 'Schwann cell', kind: 'glial cell · one to each stretch of myelin', cls: 'vein', color: [0.5, 0.42, 0.7], geometry: fin(merge(schwann)), label: at(V(FR + 2.6, y0 - 50 - S.INTERNODE / 2, 0)),
      clue: 'The supporting cell that makes the wrapping in a peripheral nerve: one of these for each wrapped stretch. In the brain and spinal cord another cell does this, for many fibres at once.',
      description: 'The glial cell that makes myelin in the peripheral nervous system. Each one wraps a single stretch of a single axon; its nucleus (drawn) lies on the outside of the sheath. In the central nervous system the oligodendrocyte does the same, each for many axons. Schwann cells also help a cut peripheral axon to regrow; central axons, among oligodendrocytes and glial scar that inhibit growth, regrow very poorly.' },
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
 * The action potential, as motion, computed: the membrane potential and the sodium and potassium conductances are the
 * Hodgkin-Huxley equations integrated in hh.ts (the squid giant axon's membrane at 6.3 °C, the first complete set of
 * measured equations for an axon, and the basis of the classic textbook diagram). The threshold and the two
 * refractory periods are found by stimulating the same model again. What is drawn: the synaptic input that brings it to
 * threshold, the colours, and the ion dots and their paths.
 */
const AP = {
  /** the textbook resting potential and threshold of a neuron, mV. measured: rest about -70 mV; the voltage-gated sodium channels open at -55 mV (OpenStax Anatomy and Physiology 2e, section 12.4 The Action Potential; https://openstax.org/books/anatomy-and-physiology-2e/pages/12-4-the-action-potential). The model's rest is put at -70; its threshold is computed */
  REST: HH.REST_DRAWN, TEXTBOOK_THRESHOLD: -55,
  /** conduction speed of a myelinated fibre, metres a second for each micrometre of its outer diameter (the "Hursh factor"). quoted, not measured there: "around 6" for large axons of peripheral nerves and the central nervous system, assumed by the authors for macaque pyramidal tract axons; the values in the literature run from 4.24 to 8.48 (Firmin et al. 2014, J Neurophysiol 112:1229, after Hursh 1939 and Swadlow and Waxman 1975; https://pmc.ncbi.nlm.nih.gov/articles/PMC4137254/). So this 10 um fibre conducts at about 60 m/s */
  HURSH: 6,
  /** the synaptic input: three excitatory postsynaptic currents, each an alpha function (peak µA/cm², time to peak ms), at these times (ms). Drawn: chosen so that one or two alone stay below threshold and the third, summed with them, fires the model */
  EPSC_DRAWN: { amp: 3, tau: 0.5, at: [1, 2, 3] },
  /** the test pulse used to find threshold and the refractory periods: its width, ms, and the strongest tried, as a multiple of the resting threshold. Drawn: a choice of method; "absolute" is taken to mean that no pulse up to that strength fires */
  TEST_MS_DRAWN: 0.5, STRONGEST_DRAWN: 10,
  /** the window of time the trace covers, ms, and the seconds it plays in */
  WINDOW: 25, SHOWN: 36,
  /** integration step, ms (fourth-order Runge-Kutta: halving it changes the peak by under 0.1 mV) */
  DT: 0.02, DT_TEST: 0.02,
};
/** where things are along the axon, in micrometres: the same arithmetic as in neuron() */
function layout() {
  const R = S.SOMA / 2, y0 = -R * 0.8, top = y0 - 20, bare = top - 30, nodes: number[] = [];
  let y = bare;
  for (let k = 0; k < 3; k++) { const bot = y - S.INTERNODE; nodes.push(bot - S.NODE / 2); y = bot - S.NODE; }
  const endY = y - 60;
  return { R, y0, top, bare, nodes, endY, last: endY - 100 };
}
/** Everything the motion needs from the model, worked out once. */
function computeAP() {
  const E = AP.EPSC_DRAWN, epsc = (t: number) => E.at.reduce((a, t0) => (t < t0 ? a : a + E.amp * ((t - t0) / E.tau) * Math.exp(1 - (t - t0) / E.tau)), 0);
  const run = hhRun(epsc, AP.WINDOW, AP.DT), n = run.v.length;
  const iPk = run.v.indexOf(Math.max(...run.v)), tPk = run.t[iPk];
  const first = (from: number, ok: (i: number) => boolean) => { for (let i = from; i < n; i++) if (ok(i)) return i; return n - 1; };
  // the resting threshold: the weakest brief pulse that fires the model at rest, and how far it takes the membrane
  const fires = (I: (t: number) => number, tmax: number) => spikes(hhRun(I, tmax, AP.DT_TEST)).length > 0;
  const W = AP.TEST_MS_DRAWN, thr = threshold((a) => fires(pulse(1, W, a), 6), 100, 12);
  const atThr = hhRun(pulse(1, W, thr), 1 + W, AP.DT_TEST), vThr = atThr.v[atThr.v.length - 1];
  // the refractory periods: a test pulse d ms after the peak, on top of the same input; does a second spike follow?
  // (each test starts from the trace itself at the moment of the pulse: the run before it is the same)
  const tBack = run.t[first(iPk, (i) => run.v[i] < 0)];
  const second = (d: number, amp: number) => {
    const t1 = Math.max(tPk + d, tBack), r = hhRun((t) => epsc(t) + pulse(tPk + d, W, amp)(t), tPk + d + 8, AP.DT_TEST, undefined, hhAt(run, tPk + d));
    return spikes(r, t1).length > 0;
  };
  const halve = (ok: (d: number) => boolean, lo: number, hi: number) => { for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; } return hi; };
  const absolute = halve((d) => second(d, thr * AP.STRONGEST_DRAWN), 0, 15), relative = halve((d) => second(d, thr), absolute, 30);
  return {
    run, thr, vThr, tPk, vPk: run.v[iPk],
    /** upstroke: where it passes the computed threshold for good; repolarized: back through rest; lowest point of the undershoot; back within 0.5 mV of rest */
    tUp: run.t[first(0, (i) => run.v[i] > vThr && run.v[i + 1] > run.v[i] && run.v[Math.min(n - 1, i + 20)] > 0)],
    tZero: run.t[first(0, (i) => run.v[i] > 0)],
    tDown: run.t[first(iPk, (i) => run.v[i] < AP.REST)],
    ...(() => { let k = iPk; for (let i = iPk; i < n; i++) if (run.v[i] < run.v[k]) k = i; return { tLow: run.t[k], vLow: run.v[k] }; })(),
    gNaMax: Math.max(...run.gNa), gKMax: Math.max(...run.gK),
    absolute, relative,
  };
}
function actionPotential(): Motion {
  const L = layout(), W = AP.WINDOW, A = computeAP(), run = A.run, ms = (v: number) => v / W;
  const at = (series: number[], t: number) => { const f = Math.min(run.t.length - 1, Math.max(0, t / AP.DT)), i = Math.floor(f), j = Math.min(run.t.length - 1, i + 1); return series[i] + (series[j] - series[i]) * (f - i); };
  /** the colour of the membrane at a potential: warm while depolarized, blue below rest, nothing at rest */
  const tone = (v: number): [number, number, number, number] => {
    const stops: [number, number, number, number, number][] = [[A.vLow, 0.2, 0.42, 1, 0.85], [AP.REST - 0.6, 0.2, 0.42, 1, 0], [AP.REST + 0.6, 1, 0.8, 0.25, 0], [A.vThr, 1, 0.8, 0.25, 0.35], [0, 1, 0.5, 0.1, 0.8], [A.vPk, 1, 0.22, 0.03, 1]];
    let k = 0; while (k < stops.length - 2 && v > stops[k + 1][0]) k++;
    const a = stops[k], b = stops[k + 1], u = Math.min(1, Math.max(0, (v - a[0]) / (b[0] - a[0])));
    return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u, a[4] + (b[4] - a[4]) * u];
  };
  const colours = (strength = 1) => Array.from({ length: 160 }, (_, k) => { const c = tone(at(run.v, (k / 159) * W)); return [c[0], c[1], c[2], c[3] * strength] as [number, number, number, number]; });
  /** how much a node swells as it fires: with its depolarization above threshold (a marker, not a change of size) */
  const swell = sample((x) => Math.max(0, (at(run.v, x * W) - A.vThr) / (A.vPk - A.vThr)), 160);
  // conduction: from the trigger zone (the bare first stretch) down the fibre at the Hursh speed (µm per ms)
  const speed = AP.HURSH * S.FIBRE * 1000, from = (L.top + L.bare) / 2, span = L.top - L.last;
  const late = (y: number) => Math.max(0, from - y) / speed;                       // ms after the trigger zone
  const delay = sample((u) => ms(late(L.top - u * span)), 128), along = { origin: [0, L.top, 0] as Vec3, axis: [0, -1, 0] as Vec3, length: span, delay };
  const across = late(L.last);
  // the ions: sodium in while gNa is above a fifth of its peak, potassium out while gK is
  const window = (g: number[], max: number) => { const i0 = g.findIndex((v) => v > 0.2 * max); let i1 = i0; while (i1 < g.length - 1 && g[i1 + 1] > 0.2 * max) i1++; return [run.t[i0], run.t[i1]]; };
  const [na0, na1] = window(run.gNa, A.gNaMax), [k0, k1] = window(run.gK, A.gKMax);
  const sites = [from, ...L.nodes], ions: Track[] = [];
  const ray = (y: number, a: number, inward: boolean): Vec3[] => { const far: Vec3 = [Math.cos(a) * 26, y, Math.sin(a) * 26], near: Vec3 = [Math.cos(a) * (S.AXON / 2 + 0.6), y, Math.sin(a) * (S.AXON / 2 + 0.6)]; return inward ? [far, near] : [near, far]; };
  for (const y of sites) {
    const d = late(y);
    ions.push({ kind: 'flow', name: 'Sodium ions (Na⁺) going in', count: 24, radius: 1.0, colors: [[1, 0.78, 0.1]], paths: Array.from({ length: 8 }, (_, k) => ray(y, (k / 8) * Math.PI * 2, true)), emit: [ms(na0 + d), ms(na1 + d)], life: 0.3 / W });
    ions.push({ kind: 'flow', name: 'Potassium ions (K⁺) going out', count: 24, radius: 1.0, colors: [[0.35, 0.6, 1]], paths: Array.from({ length: 8 }, (_, k) => ray(y, ((k + 0.5) / 8) * Math.PI * 2, false)), emit: [ms(k0 + d), ms(k1 + d)], life: 0.3 / W });
  }
  // the cell body follows the potential part of the way; the incoming synapses light as each fires
  const soma = Array.from({ length: 49 }, (_, k) => { const t = (k / 48) * W, c = tone(at(run.v, t)); return { at: k / 48, color: [c[0], c[1], c[2]] as Vec3, tint: c[3] * 0.4 }; });
  const syn = AP.EPSC_DRAWN.at.flatMap((t0) => [{ at: ms(t0), color: [1, 0.8, 0.25] as Vec3, tint: 0 }, { at: ms(t0 + 0.3), color: [1, 0.8, 0.25] as Vec3, tint: 0.9 }, { at: ms(t0 + 0.9), color: [1, 0.8, 0.25] as Vec3, tint: 0 }]);
  const trigger: [Vec3, Vec3] = [[-42, L.bare - 12, -30], [42, L.R, 30]];
  const r1 = (v: number) => v.toFixed(1), r0 = (v: number) => Math.round(v);
  const absEnd = A.tPk + A.absolute, relEnd = A.tPk + A.relative;
  return {
    kind: 'computed', seconds: W / 1000, shown: AP.SHOWN, loop: false, span: 'The window of the trace, with one action potential at the trigger zone',
    units: { per: S.U, origin: [0, 1.5, 0] },
    note: `The trace is computed: the Hodgkin-Huxley equations of 1952, integrated step by step. They are the measured equations of the squid giant axon's membrane at 6.3 °C, not of a human neuron, with rest put at ${AP.REST} mV; everything else (the overshoot to ${A.vPk > 0 ? '+' : ''}${r1(A.vPk)} mV, the undershoot to ${r1(A.vLow)} mV, the sodium and potassium conductances, the threshold and the refractory periods) comes out of the equations. The three synaptic inputs are drawn. Every point of the axon is coloured by the computed potential, warm above rest and blue below, a little later the further it is from the trigger zone. The dots are ions, drawn thousands of times too large; they flow while each conductance is above a fifth of its peak.`,
    scale: `The model's time scale is the squid axon's at 6.3 °C. A mammalian axon at 37 °C is faster, but the squid equations cannot simply be warmed: warmed to 37 °C with the usual temperature factor (Q10 = 3) they no longer fire at all (computed with hh.ts for a 40 µA/cm², 0.5 ms pulse: the peak stays below -40 mV; the model already stops firing below 30 °C), so they are shown as measured. The impulse runs down the drawn 3 mm of myelinated fibre at about ${AP.HURSH * S.FIBRE} m/s (${AP.HURSH} m/s for each micrometre of its ${S.FIBRE} µm diameter), so it reaches the terminals ${(across * 1000).toFixed(0)} µs after the trigger zone fires: in this window the nodes fire almost together, as they do in life.`,
    phases: [
      { at: 0, name: 'Resting potential', frame: trigger,
        text: `At rest the inside of the membrane is at about ${AP.REST} mV. Potassium leaks out through open channels, which leaves the inside negative, and the sodium-potassium pump (3 Na⁺ out, 2 K⁺ in for each ATP) keeps the two gradients in place. The voltage-gated Na⁺ channels are closed (gNa near zero); a few K⁺ channels are open.` },
      { at: ms(AP.EPSC_DRAWN.at[0]), name: 'Summation to threshold', frame: trigger,
        text: `Three excitatory synapses fire a millisecond apart. Each alone depolarizes the membrane by only a few millivolts and fades (a graded potential); added together in time they reach threshold. Computed for this model, threshold is about ${r0(A.vThr)} mV: a brief pulse that takes the membrane ${r1(A.vThr - AP.REST)} mV above rest fires it, one a hair weaker does not. (Textbooks give about ${AP.TEXTBOOK_THRESHOLD} mV for a mammalian neuron.)` },
      { at: ms(A.tUp), name: 'Depolarization: sodium rushes in', frame: trigger,
        text: `Past threshold the voltage-gated Na⁺ channels open (the m gates), Na⁺ flows in down its gradient, the membrane depolarizes further and more channels open: positive feedback. gNa climbs to ${r0(A.gNaMax)} mS/cm² and the potential overshoots to +${r1(A.vPk)} mV, towards the sodium equilibrium potential (+${AP.REST + HH.E_NA} mV in this squid model; about +66 mV from the concentrations of the Membrane scene) but short of it, because the Na⁺ channels inactivate and the K⁺ channels open. The size is always the same: all or none.` },
      { at: ms(A.tZero), name: 'Saltatory conduction', frame: [[-45, L.nodes[1] - 75, -20], [45, L.nodes[1] + 75, 20]],
        text: `The depolarization spreads inside the axon. Under the myelin almost no current leaks out, so it reaches the next node of Ranvier, where the Na⁺ channels are crowded, and the action potential is made afresh there: it jumps from node to node at about ${AP.HURSH * S.FIBRE} m/s in a fibre this size. That is so fast that all three nodes in view (a millimetre apart) fire within ${(late(L.nodes[2]) * 1000).toFixed(0)} µs of each other: in life the "jump" is far too quick to see.` },
      { at: ms(A.tPk), name: 'Repolarization: potassium leaves', frame: trigger,
        text: `At the peak the Na⁺ channels inactivate (the h gates close) and the slower voltage-gated K⁺ channels open (the n gates): gK rises to ${r1(A.gKMax)} mS/cm² while gNa falls. K⁺ flows out and the potential falls back towards rest. From the start of the spike until ${r1(A.absolute)} ms after its peak no stimulus, however strong (none up to ${AP.STRONGEST_DRAWN} times the usual threshold, computed), fires the membrane again: the absolute refractory period, while the Na⁺ channels are inactivated.` },
      { at: ms(A.tDown), name: 'Undershoot', look: ['Axon terminals', 'Muscle fibre (the cell it signals to)'],
        text: `The K⁺ channels are slow to close, so the potential dips below rest, to ${r1(A.vLow)} mV (hyperpolarization), towards the potassium equilibrium potential. At the terminals the arriving impulse has opened voltage-gated Ca²⁺ channels and transmitter is released. Because the stretch just behind the impulse is refractory, the impulse cannot turn back: it travels one way.` },
      { at: ms(absEnd), name: 'Relative refractory period', frame: trigger,
        text: `From ${r1(A.absolute)} to ${r1(A.relative)} ms after the peak (computed) the membrane can fire again, but only to a stronger stimulus than usual: just after the absolute period only a pulse close to ${AP.STRONGEST_DRAWN} times the usual one fires it, and the threshold falls back to the usual as the Na⁺ channels recover from inactivation and the extra K⁺ channels close. This limits how often a neuron can fire.` },
      { at: ms(relEnd), name: 'Back to rest',
        text: `The membrane is back near ${AP.REST} mV and fires to the usual stimulus again. Only a tiny fraction of the cell's ions crossed, so the gradients are hardly changed; the sodium-potassium pump restores them over time. A stronger stimulus does not make a bigger action potential: it makes more of them each second.` },
    ],
    tracks: [
      { kind: 'trace', title: 'Membrane potential at the trigger zone (Hodgkin-Huxley, computed)', x: { label: 'Time', unit: 'ms', min: 0, max: W }, y: { label: 'potential', unit: 'mV', min: -90, max: 40 },
        series: [{ name: 'Membrane potential', color: '#e0a458', values: sample((x) => at(run.v, x * W), 240) }],
        marks: [{ y: r0(A.vThr), label: 'threshold (computed)' }],
        times: [{ x: +absEnd.toFixed(1), label: 'absolute refractory ends' }, { x: +relEnd.toFixed(1), label: 'relative ends' }] },
      { kind: 'trace', title: 'Conductances', x: { label: 'Time', unit: 'ms', min: 0, max: W }, y: { label: 'conductance', unit: 'mS/cm²', min: 0, max: 35 },
        series: [{ name: 'gNa (sodium)', color: '#e8cf6a', values: sample((x) => at(run.gNa, x * W), 240) }, { name: 'gK (potassium)', color: '#6f9cf0', values: sample((x) => at(run.gK, x * W), 240) }] },
      { kind: 'readout', items: [{ label: 'Potential', unit: 'mV', values: sample((x) => at(run.v, x * W), 240), digits: 1, sign: true }, { label: 'gNa', unit: 'mS/cm²', values: sample((x) => at(run.gNa, x * W), 240), digits: 1 }, { label: 'gK', unit: 'mS/cm²', values: sample((x) => at(run.gK, x * W), 240), digits: 1 }],
        note: 'All three are computed by the Hodgkin-Huxley equations (squid axon, 6.3 °C), at the trigger zone.' },
      { kind: 'keys', part: 'Incoming synapses', glow: 0.5, keys: [{ at: 0, color: [1, 0.8, 0.25], tint: 0 }, ...syn] },
      { kind: 'keys', part: 'Cell body (soma)', keys: soma },
      { kind: 'deform', part: 'Axon hillock', mode: 'colour', origin: [0, L.y0 + 2, 0], colors: colours(), glow: 0.5 },
      { kind: 'deform', part: 'Axon', mode: 'colour', ...along, colors: colours(), glow: 0.6 },
      // (the myelin itself does not fire: the pale band on it marks the axon inside)
      { kind: 'deform', part: 'Myelin sheath', mode: 'colour', ...along, colors: colours(0.3), glow: 0.2 },
      { kind: 'deform', part: 'Node of Ranvier', mode: 'colour', ...along, colors: colours(), glow: 1.2 },
      { kind: 'deform', part: 'Node of Ranvier', mode: 'radial', ...along, curve: swell, amount: 9 },
      { kind: 'deform', part: 'Axon terminals', mode: 'colour', origin: [0, L.last, 0], axis: [0, -1, 0], length: 1, delay: [ms(across), ms(across)], colors: colours(), glow: 0.8 },
      ...ions,
    ],
  };
}

export const scene: MicroScene = {
  key: 'neuron', title: 'Neuron', view: [0.3, 0.1, 1], organ: ['Spine'], study: ['nervous'], first: 'Cell body (soma)', wide: 9, build: neuron, motion: actionPotential(),
  names: ["Cell body (soma)", "Nucleus", "Dendrites", "Incoming synapses", "Axon hillock", "Axon", "Myelin sheath", "Node of Ranvier", "Schwann cell", "Axon terminals", "Muscle fibre (the cell it signals to)"],
  of: (o) => o.system === 'nervous' && (o.tissue === 'nerve' || ((o.tissue === 'brain' || o.tissue === 'white_matter') && !cerebellar(o) && !ofCord(o) && !cortical(o) && !csfSpace(o))),
  blurb: 'A motor neuron: cell body and dendrites, and the first three millimetres of its myelinated axon, down to its terminals on a muscle fibre.',
};
