import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene, type Motion, type Vec3 } from './kit.ts';

/**
 * A chemical synapse. In nanometres, then enlarged by one factor. "measured": checked against the source named;
 * "reference": the usual value of texts.
 */
const Y = {
  /** metres of the scene per nanometre: 100,000 times life size */
  U: 1e-4,
  /** the cleft. measured: median 21.2 nm by electron microscopy of synapses of cultured rat neurons (Glebov et al. 2016, Sci Rep 6:22703; https://pmc.ncbi.nlm.nih.gov/articles/PMC4782104/), and about 26 nm from membrane centre to membrane centre, so about 22 nm face to face, by cryo-electron tomography (Tao et al. 2018, J Neurosci 38:1493); 20 nm is the usual figure */
  CLEFT: 22,
  /** synaptic vesicle. measured: 25-60 nm in mammalian central synapses, most near 40 (same review) */
  VESICLE: 40,
  /** postsynaptic density: thickness, and across. measured: 20-50 nm thick; about 0.04 um2 in area, so about 230 nm across (hippocampal reconstructions) */
  PSD: [35, 230] as [number, number],
  /** the terminal (bouton) and the dendritic spine it meets. measured: bouton average major diameter 1.1 um; spine head width mean 0.46 um, median 0.40 um, range 0.84 um; spine length mean 1.50 um (Swanger et al. 2011 Mol Brain Table 2, pooled EM studies (PMC3213078); Bunce et al. 2011 Neuroimage (PMC3500621); https://pmc.ncbi.nlm.nih.gov/articles/PMC3213078/). Animals: rat hippocampus (spines), rhesus monkey cortex (boutons, snippet only) */
  BOUTON: 1000, SPINE: 600,
  /** channels, receptors and transporters, across. measured: nicotinic acetylcholine receptor: whole pentamer about 160 A long and up to about 80 A in diameter (Unwin group, MRC Laboratory of Molecular Biology: acetylcholine receptor page; https://www2.mrc-lmb.cam.ac.uk/groups/nu/ach-receptor2.php). Animal: Torpedo (electric ray), 55-80% identical to the human muscle receptor */
  PROTEIN: 10,
  /** mitochondrion: width and length. measured: mitochondria 100-500 nm across; presynaptic mitochondria volume 0.043-0.056 um3 (mean), small and short (SynapseWeb size table; Delgado et al. 2019 Biol Open (PMC6737966); https://pmc.ncbi.nlm.nih.gov/articles/PMC6737966). Animal: mouse (hippocampus CA1, accumbens, cortex) */
  MITO: [250, 500] as [number, number],
};

function synapse() {
  const { U } = Y, rand = rng(5), R = Y.BOUTON / 2;
  // the terminal: a ball, flattened where it meets the spine, opened towards the viewer; the axon that brings the impulse
  const flat = -R * 0.72;                                                // the height of its lower, flat face (the presynaptic membrane)
  const shellPts: THREE.Vector2[] = [];
  for (let k = 0; k <= 28; k++) { const a = (k / 28) * Math.PI, yy = Math.cos(a) * R; shellPts.push(new THREE.Vector2(Math.max(1e-3, Math.sin(a) * R * (yy < flat ? 0 : 1)), Math.max(yy, flat))); }
  const face = Math.sqrt(R * R - flat * flat);
  const pts = shellPts.filter((p, k) => k === 0 || p.y > flat + 1e-6); pts.push(new THREE.Vector2(face, flat), new THREE.Vector2(1e-3, flat));
  const terminal = new THREE.LatheGeometry(pts, 40, Math.PI * 0.75, Math.PI * 1.5);          // a quarter left out, towards the viewer
  const axon = tube([V(-260, R * 2.6, -120), V(-140, R * 1.7, -60), V(-40, R * 1.15, -10), V(0, R * 0.9, 0)], 100, 16, 5);
  // vesicles: a reserve higher up, a crowd near the active zone, a few docked on it and one in the act of fusing
  const ves: THREE.BufferGeometry[] = [], vr = Y.VESICLE / 2, taken: THREE.Vector3[] = [];
  const place = (p: THREE.Vector3) => { if (taken.some((q) => q.distanceTo(p) < Y.VESICLE * 1.05)) return false; taken.push(p); ves.push(blob(vr, vr, vr, p.x, p.y, p.z, 8)); return true; };
  for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; place(V(Math.cos(a) * 70 * (k % 2 ? 1 : 0.45), flat + vr + 3, Math.sin(a) * 70 * (k % 2 ? 1 : 0.45))); }   // docked
  for (let k = 0, n = 0; k < 4000 && n < 150; k++) {
    const p = V((rand() - 0.5) * 2 * R, flat + vr + 8 + rand() * R * 1.25, (rand() - 0.5) * 2 * R);
    const near = Math.exp(-((p.y - flat) / 260)) * Math.exp(-Math.hypot(p.x, p.z) / 320);     // crowded towards the active zone
    if (p.length() < R - vr - 12 && rand() < near * 1.6 + 0.03 && place(p)) n++;
  }
  const fusing = merge([blob(vr, vr * 0.7, vr, 150, flat + vr * 0.35, 40, 10), blob(vr * 0.45, vr * 0.3, vr * 0.45, 150, flat - 2, 40, 8)]);
  // the cleft, and transmitter in it: a cloud below the fusing vesicle
  const gap = flat - Y.CLEFT;                                           // the top of the spine: the postsynaptic membrane
  const nt: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 220; k++) { const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 150; nt.push(blob(1.6, 1.6, 1.6, 150 + Math.cos(a) * r, gap + 2 + rand() * (Y.CLEFT - 4), 40 + Math.sin(a) * r, 5)); }
  const cleftRing = new THREE.TorusGeometry(face + 6, 3, 6, 48).rotateX(Math.PI / 2).translate(0, flat - Y.CLEFT / 2, 0);
  // the spine: its head under the terminal, its neck down to the dendrite
  const SR = Y.SPINE / 2, headPts: THREE.Vector2[] = [new THREE.Vector2(1e-3, gap), new THREE.Vector2(face * 0.9, gap), new THREE.Vector2(SR * 1.02, gap - 60)];
  for (let k = 3; k <= 12; k++) { const a = (k / 12) * Math.PI * 0.82; headPts.push(new THREE.Vector2(Math.max(70, Math.cos(a - Math.PI / 2 + 1.0) * SR), gap - 60 - (k - 2) * 42)); }
  headPts.push(new THREE.Vector2(70, gap - 760));
  const spine = new THREE.LatheGeometry(headPts, 36, Math.PI * 0.75, Math.PI * 1.5);
  const dendrite = new THREE.CylinderGeometry(330, 330, 2200, 28, 1).rotateZ(Math.PI / 2).translate(0, gap - 760 - 330, 0);
  // the postsynaptic density under the membrane, receptors through the membrane over it
  const psd = new THREE.CylinderGeometry(Y.PSD[1] / 2, Y.PSD[1] / 2, Y.PSD[0], 28, 1).translate(60, gap - 6 - Y.PSD[0] / 2, 20);
  const P = Y.PROTEIN, recs: THREE.BufferGeometry[] = [], chans: THREE.BufferGeometry[] = [], pumps: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 44; k++) { const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * Y.PSD[1] * 0.5; recs.push(stick(V(60 + Math.cos(a) * r, gap - 5, 20 + Math.sin(a) * r), V(60 + Math.cos(a) * r, gap + 7, 20 + Math.sin(a) * r), P / 2, 7, true)); }
  // calcium channels in the presynaptic membrane beside the docked vesicles; reuptake transporters round the edge of the face
  for (let k = 0; k < 26; k++) { const a = rand() * Math.PI * 2, r = 20 + rand() * 90; chans.push(stick(V(Math.cos(a) * r, flat - 5, Math.sin(a) * r), V(Math.cos(a) * r, flat + 7, Math.sin(a) * r), P / 2, 7, true)); }
  for (let k = 0; k < 30; k++) { const a = (k / 30) * Math.PI * 2 + rand() * 0.1, r = face * (0.78 + rand() * 0.16); pumps.push(stick(V(Math.cos(a) * r, flat - 5, Math.sin(a) * r), V(Math.cos(a) * r, flat + 8, Math.sin(a) * r), P * 0.6, 6, true)); }
  const mito = [blob(Y.MITO[1] / 2, Y.MITO[0] / 2, Y.MITO[0] / 2, -120, R * 0.38, -150, 14), blob(Y.MITO[0] / 2, Y.MITO[1] / 2, Y.MITO[0] / 2, 210, R * 0.25, -190, 14)];
  // an astrocyte's process beside the cleft
  const glia = tube([V(face + 150, flat + 420, -80), V(face + 70, flat + 120, -40), V(face + 45, flat - 40, 0), V(face + 90, gap - 300, 30), V(face + 220, gap - 560, 60)], 55, 12, 5);

  const lift = 1.25, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const nm = (v: number) => `${v} nm`;
  const parts: MicroPart[] = [
    { id: 'micro-syn-terminal', name: 'Axon terminal (presynaptic)', kind: `about ${Y.BOUTON / 1000} µm across`, cls: 'organ', color: [0.55, 0.4, 0.16], geometry: fin(merge([terminal, axon])), open: true, label: at(V(-R * 0.75, R * 0.3, R * 0.55)),
      clue: 'The sending side. It is where the action potential arrives, and what it does there is turn an electrical signal into the release of a chemical.',
      description: 'The swollen end of an axon, drawn opened. When the action potential arrives, voltage-gated calcium channels open; the calcium that enters makes vesicles fuse with the membrane and release their transmitter. The signal passes one way only: from this side to the other.' },
    { id: 'micro-syn-vesicle', name: 'Synaptic vesicles', kind: `${nm(Y.VESICLE)} across`, cls: 'organ', color: [0.8, 0.45, 0.06], geometry: fin(merge(ves)), label: at(taken[20] ?? V(0, 0, 0)),
      clue: 'Small membrane bags, each filled with a few thousand molecules of transmitter, waiting near the membrane.',
      description: 'Membrane bags of neurotransmitter, each holding a few thousand molecules: one bag is one quantum. Some are docked at the active zone, held there by SNARE proteins, ready to go; the rest are a reserve. After release their membrane is taken back in and refilled.' },
    { id: 'micro-syn-fusing', name: 'Vesicle fusing (exocytosis)', kind: 'release', cls: 'organ', color: [0.95, 0.6, 0.1], geometry: fin(fusing), label: at(V(150, flat + vr * 0.6, 40 + vr)),
      clue: 'The moment of release: a bag\'s membrane joins the cell\'s membrane and its contents spill into the gap. Calcium is the trigger.',
      description: 'A vesicle whose membrane has joined the presynaptic membrane, emptying its transmitter into the cleft: exocytosis. Calcium binding to a protein on the vesicle (synaptotagmin) is the trigger, and the SNARE proteins do the pulling. Botulinum and tetanus toxins cut the SNAREs, so nothing is released.' },
    { id: 'micro-syn-calcium', name: 'Voltage-gated calcium channels', kind: `membrane proteins · about ${nm(Y.PROTEIN)}`, cls: 'vein', color: [0.3, 0.45, 0.85], geometry: fin(merge(chans)), label: at(V(-70, flat, 60)),
      clue: 'They open when the membrane depolarizes and let in the ion that triggers release. They sit right beside the docked bags.',
      description: 'Channels in the presynaptic membrane, beside the docked vesicles, that open when the action potential depolarizes the terminal. Calcium is ten thousand times more concentrated outside the cell than inside, so it rushes in; the rise in calcium next to the vesicles is the signal for release. More impulses, more calcium, more transmitter.' },
    { id: 'micro-syn-cleft', name: 'Synaptic cleft', kind: `gap · ${nm(Y.CLEFT)}`, cls: 'tendon', color: [0.6, 0.62, 0.7], geometry: fin(cleftRing), label: at(V(face + 6, flat - Y.CLEFT / 2, 0)),
      clue: 'The gap between the two cells. The signal crosses it by diffusion, which takes well under a millisecond because it is so narrow.',
      description: `The space between the two membranes, ${Y.CLEFT} nm wide (the ring marks its edge). The transmitter crosses it by diffusion in microseconds. A chemical synapse has a delay of about 0.15 ms at a fast synapse at body temperature (the 0.5 ms of textbooks comes from cooler preparations and slower synapses), nearly all of it spent opening the calcium channels and fusing the vesicles, not crossing the gap; it conducts one way because the vesicles are on one side and the receptors on the other; at an electrical synapse the cells are joined by gap junctions and there is no cleft to cross.` },
    { id: 'micro-syn-nt', name: 'Neurotransmitter', kind: 'molecules, drawn three times too large', cls: 'organ', color: [0.1, 0.75, 0.4], geometry: fin(merge(nt)), label: at(V(150, gap + Y.CLEFT / 2, 150)),
      clue: 'The chemical messenger itself: released on one side, it binds on the other, and it must then be removed for the signal to end.',
      description: 'The molecules released by one vesicle, spreading across the cleft: for example glutamate (the main excitatory transmitter of the brain), GABA and glycine (inhibitory), acetylcholine (at the neuromuscular junction and in the autonomic system), dopamine, serotonin, norepinephrine. The signal ends when it is removed: taken back up, broken down by an enzyme (acetylcholinesterase splits acetylcholine), or lost by diffusion. A molecule is under a nanometre across; these dots are drawn about three times too large to be seen at all, the one departure from scale in this scene.' },
    { id: 'micro-syn-receptor', name: 'Receptors', kind: `membrane proteins · about ${nm(Y.PROTEIN)}`, cls: 'artery', color: [0.85, 0.25, 0.3], geometry: fin(merge(recs)), label: at(V(60, gap + 4, 20 + Y.PSD[1] * 0.4)),
      clue: 'Proteins in the receiving membrane that bind the messenger. Some are themselves ion channels and open at once; others work through a G protein and are slower.',
      description: 'Proteins in the postsynaptic membrane that bind the transmitter. Ionotropic receptors are ligand-gated ion channels: binding opens them at once (sodium in: an EPSP; chloride in or potassium out: an IPSP). Metabotropic receptors are G protein-coupled: slower, longer-lasting, working through second messengers. Whether a transmitter excites or inhibits depends on the receptor, not on the transmitter.' },
    { id: 'micro-syn-psd', name: 'Postsynaptic density', kind: `${nm(Y.PSD[0])} thick, ${nm(Y.PSD[1])} across`, cls: 'ligament', color: [0.5, 0.4, 0.45], geometry: fin(psd), label: at(V(60 - Y.PSD[1] * 0.4, gap - 20, 20 + Y.PSD[1] * 0.3)),
      clue: 'A dense mat of proteins just under the receiving membrane that holds the receptors in place opposite the release site.',
      description: 'A dense plate of scaffolding and signalling proteins under the postsynaptic membrane, opposite the active zone. It anchors the receptors where the transmitter arrives. Adding receptors here makes the synapse stronger: part of how synapses change with use (long-term potentiation), which is thought to underlie learning.' },
    { id: 'micro-syn-reuptake', name: 'Reuptake transporters', kind: 'membrane proteins', cls: 'organ', color: [0.9, 0.8, 0.1], geometry: fin(merge(pumps)), label: at(V(-face * 0.85, flat, face * 0.2)),
      clue: 'They carry the messenger back into the sending cell, ending the signal and saving the molecule for reuse. Several antidepressants and stimulants act on them.',
      description: 'Carriers that take the transmitter back into the terminal (and into nearby glia), driven by the sodium gradient. This ends the signal and recycles the transmitter. Drugs that block them leave more transmitter in the cleft for longer: SSRIs block the reuptake of serotonin; cocaine blocks that of dopamine, noradrenaline and serotonin.' },
    { id: 'micro-syn-mito', name: 'Mitochondria', kind: `${nm(Y.MITO[0])} by ${nm(Y.MITO[1])}`, cls: 'liver', color: [0.8, 0.4, 0.15], geometry: fin(merge(mito)), label: at(V(-120, R * 0.38, -150 + Y.MITO[0] / 2)),
      clue: 'They supply the ATP for refilling the bags and for the pumps that restore the ion gradients after each impulse.',
      description: 'A terminal uses a great deal of ATP: to refill and recycle vesicles, to pump calcium back out, and to run the sodium-potassium pump after every impulse.' },
    { id: 'micro-syn-spine', name: 'Dendritic spine (postsynaptic)', kind: `head about ${Y.SPINE / 1000} µm across`, cls: 'organ', color: [0.36, 0.3, 0.55], geometry: fin(merge([spine, dendrite])), open: true, label: at(V(-SR * 0.7, gap - 200, SR * 0.6)),
      clue: 'The receiving side: a small knob on a branch of the next cell. Each one takes a single input, and they are added to and removed as the brain learns.',
      description: 'A small knob on a dendrite of the receiving neuron, the site of one excitatory synapse; the dendrite it stands on runs across below. The change in voltage here is a graded potential, a fraction of a millivolt to a few millivolts; it takes many together, summed at the axon hillock, to fire the cell.' },
    { id: 'micro-syn-glia', name: 'Astrocyte process', kind: 'glial cell', cls: 'organ', color: [0.2, 0.42, 0.5], geometry: fin(glia), label: at(V(face + 70, flat + 120, -40 + 55)),
      clue: 'A supporting cell\'s arm beside the gap. It takes up stray messenger and potassium, and keeps one synapse\'s signal from spilling into the next.',
      description: 'A fine process of an astrocyte wrapped beside the synapse. It takes up transmitter (most glutamate is cleared this way and handed back as glutamine) and potassium, and so keeps the signal at one synapse from spreading to its neighbours. Astrocytes also form part of the blood-brain barrier.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e9).toLocaleString()} times life size in every direction. The terminal is ${Y.BOUTON / 1000} µm across, the cleft ${Y.CLEFT} nm, a vesicle ${Y.VESICLE} nm. Move in to the cleft to see the receptors.`,
    'One departure from scale, marked on the part: the transmitter molecules are drawn about three times too large.',
    'Simplified: the membranes have no thickness (in life about 5 nm); the proteins are plain pegs; the cytoskeleton and the scaffolding of the active zone are left out.',
    'The real ones: the channels, receptors, transporters and the fusion machinery drawn here as plain shapes are shown from their real atomic structures, at one scale, in the scene "Molecules of the synapse".',
  ];
  return { parts, facts };
}

/**
 * Transmission across the synapse, as motion: a diagram of the order of events. The times in life are published and
 * given below; they run from a microsecond to many seconds, so the steps are shown at equal length and the player says so.
 */
const T = {
  /** from the start of the presynaptic action potential to the start of the postsynaptic current, microseconds. measured: 150 us at physiological temperature, at rat cerebellar synapses (Sabatini and Regehr 1996, Nature 384:170; https://pubmed.ncbi.nlm.nih.gov/8906792/). The usual textbook figure for the synaptic delay, about 0.5 ms, is for cooler preparations */
  DELAY_US: 150,
  /** from the entry of calcium to the fusion of the vesicle, microseconds. measured: vesicle fusion lags behind calcium influx by 60 us (same paper; https://pubmed.ncbi.nlm.nih.gov/8906792/) */
  FUSION_US: 60,
  /** how fast glutamate diffuses in the cleft, square micrometres per millisecond. measured: 0.33 in the cleft of cerebellar mossy fibre synapses, about a third of its value in free solution near body temperature (free solution: 0.76 at 25 C, at most 0.96 at 35 C) (Nielsen, DiGregorio and Silver 2004, Neuron 42:757, as quoted with the free value by Kinney et al. 2013, J Comp Neurol 521:448; https://pmc.ncbi.nlm.nih.gov/articles/PMC3540825/) */
  D_CLEFT: 0.33,
  /** the time to diffuse straight across the cleft, microseconds: our arithmetic, width squared over twice the diffusion coefficient */
  get CROSS_US() { return ((Y.CLEFT / 1000) ** 2 / (2 * this.D_CLEFT)) * 1000; },
  /** taking the vesicle's membrane back in, seconds. measured: a single slow mode of endocytosis with a time constant of 15 s after one impulse or a short burst, at synapses of cultured rat hippocampal neurons at room temperature, and about 10 s at 35 C (Granseth and Lagnado 2008, J Physiol 586:5969; https://pmc.ncbi.nlm.nih.gov/articles/PMC2655433) (Granseth, Odermatt, Royle and Lagnado 2006, Neuron 51:773; https://pubmed.ncbi.nlm.nih.gov/16982422/) */
  RECYCLE_S: 15,
};
function transmission(): Motion {
  const R = Y.BOUTON / 2, flat = -R * 0.72, gap = flat - Y.CLEFT, face = Math.sqrt(R * R - flat * flat), vr = Y.VESICLE / 2;
  const pore: Vec3 = [150, flat - 2, 40], psd: Vec3 = [60, gap, 20];
  const ring = (n: number, f: (a: number, k: number) => Vec3[]) => Array.from({ length: n }, (_, k) => f((k / n) * Math.PI * 2 + 0.3, k));
  const warm: Vec3 = [1, 0.62, 0.12];
  // the impulse: a warm band that runs down the axon and over the terminal
  const band = Array.from({ length: 64 }, (_, k) => { const x = k / 63, a = x < 0.01 ? 0 : x < 0.04 ? (x - 0.01) / 0.03 : x < 0.1 ? 1 - (x - 0.04) / 0.06 : 0; return [1, 0.5, 0.1, 0.85 * a] as [number, number, number, number]; });
  /** the active zone and the membrane opposite it: where the view goes for the steps at the cleft */
  const zone: [Vec3, Vec3] = [[20, gap - 90, -100], [300, flat + 110, 150]];
  /** the terminal and the spine are opened on one side (+x): from there the cleft is seen in section. (Turned a little toward +z, past the astrocyte's process, which stands in the opening) */
  const inside: Vec3 = [0.79, 0.2, 0.62];
  /** paths spread over the opened quarter, where they can be seen */
  const fan = (n: number, f: (a: number, k: number) => Vec3[]) => Array.from({ length: n }, (_, k) => f(((k + 0.5) / n - 0.5) * 1.4, k));
  const cross = T.CROSS_US < 1 ? `${T.CROSS_US.toFixed(1)} µs` : `${Math.round(T.CROSS_US)} µs`;
  return {
    kind: 'schematic', seconds: T.RECYCLE_S, shown: 21, loop: true, span: 'From one impulse to the vesicle being ready again', uneven: true,
    units: { per: Y.U, origin: [0, 1.25, 0] },
    note: 'A diagram of the order of events at a chemical synapse, drawn on this scene\'s parts. The times in life are measured ones: the delay and the lag of fusion at synapses of the rat cerebellum at body temperature (Sabatini and Regehr 1996), the recycling in cultured rat hippocampal neurons at room temperature (Granseth and others 2006). The time to cross the cleft is our own arithmetic from the measured diffusion of glutamate (Nielsen and others 2004), not a measurement. the dots are ions and transmitter molecules, drawn several times too large, and their paths are drawn, not tracked.',
    scale: `The steps are shown at equal length, which they are not. From the impulse to the postsynaptic current takes about ${T.DELAY_US} µs at a fast synapse of the rat cerebellum at body temperature, against the 0.5 to 1 ms of textbooks, which comes from cooler preparations and slower synapses (the vesicle fuses ${T.FUSION_US} µs after calcium enters, and crossing the cleft takes about ${cross}); clearing the transmitter takes milliseconds; taking the vesicle's membrane back takes seconds (time constant ${T.RECYCLE_S} s in cultured rat hippocampal neurons at room temperature, about 10 s at 35 °C).`,
    phases: [
      { at: 0, name: 'The impulse arrives', look: ['Axon terminal (presynaptic)', 'Postsynaptic density'],
        text: 'An action potential runs down the axon and depolarizes the membrane of the terminal. Up to here the signal is electrical; the synapse turns it into a chemical one. A vesicle is docked at the active zone, held by SNARE proteins and ready.' },
      { at: 0.13, name: 'Calcium enters', frame: zone, from: inside,
        text: 'The depolarization opens the voltage-gated calcium channels of the presynaptic membrane. Ca²⁺ is about ten thousand times more concentrated outside the cell than inside, so it rushes in, right beside the docked vesicles. More impulses, more calcium, more transmitter released.' },
      { at: 0.27, name: 'The vesicle fuses: exocytosis', frame: zone, from: inside,
        text: `Ca²⁺ binds synaptotagmin on the vesicle, and the SNARE proteins pull the vesicle's membrane into the presynaptic membrane. The vesicle opens and spills its few thousand molecules of transmitter into the cleft: one quantum. At a fast synapse at body temperature this follows the entry of calcium by only about ${T.FUSION_US} µs.` },
      { at: 0.41, name: 'Transmitter crosses the cleft', frame: zone, from: inside,
        text: `The transmitter crosses the ${Y.CLEFT} nm of the cleft by diffusion alone. Over so short a distance diffusion is very fast: about ${cross}. That is why the synaptic delay is spent almost entirely on opening the calcium channels and fusing the vesicle, not on crossing the gap.` },
      { at: 0.55, name: 'Receptors open: the postsynaptic potential', frame: zone, from: inside,
        text: 'The transmitter binds its receptors. Ionotropic receptors are ion channels and open at once: Na⁺ entering depolarizes the spine (an EPSP); at an inhibitory synapse Cl⁻ entering or K⁺ leaving does the opposite (an IPSP). The potential is graded, a few millivolts at most, and fades; many must add up at the axon hillock to fire the cell.' },
      { at: 0.69, name: 'Clearance', frame: zone, from: inside,
        text: 'The signal ends only when the transmitter is removed: carried back into the terminal and into the astrocyte by reuptake transporters, split by an enzyme in the cleft (acetylcholinesterase, for acetylcholine), or lost by diffusion. Drugs that block reuptake, such as SSRIs, leave it in the cleft for longer.' },
      { at: 0.84, name: 'The vesicle is recycled', frame: [[0, gap - 60, -150], [330, flat + 300, 190]], from: inside,
        text: `The vesicle's membrane is taken back into the terminal by endocytosis, made into a vesicle again and refilled with transmitter, using ATP from the mitochondria. This is by far the slowest step: seconds (time constant about ${T.RECYCLE_S} s in cultured neurons at room temperature, about 10 s near body temperature), against well under a millisecond for release. A faster first step, membrane taken back within a tenth of a second, has also been seen at body temperature. Another vesicle docks, and the synapse is ready.` },
    ],
    tracks: [
      { kind: 'deform', part: 'Axon terminal (presynaptic)', mode: 'colour', origin: [-260, R * 2.6, -120], axis: [0.15, -0.98, 0.07], length: 1690, delay: 0.08, colors: band, glow: 0.5 },
      // calcium: the channels light up and the ion comes in through the membrane
      { kind: 'keys', part: 'Voltage-gated calcium channels', glow: 0.9, keys: [{ at: 0.1, color: [0.45, 0.7, 1], tint: 0 }, { at: 0.15, color: [0.45, 0.7, 1], tint: 1 }, { at: 0.27, color: [0.45, 0.7, 1], tint: 1 }, { at: 0.34, color: [0.45, 0.7, 1], tint: 0 }] },
      { kind: 'flow', name: 'Calcium ions (Ca²⁺)', count: 70, radius: 2.2, colors: [[0.55, 0.8, 1]], spread: 5, emit: [0.14, 0.27], life: 0.07,
        paths: fan(10, (a, k) => { const r = 40 + (k % 3) * 28; return [[Math.cos(a) * r, gap + 4, Math.sin(a) * r], [Math.cos(a) * r, flat + 12, Math.sin(a) * r], [Math.cos(a) * r * 0.8, flat + 34, Math.sin(a) * r * 0.8]] as Vec3[]; }) },
      // the docked vesicle: round and just above the membrane, then flattened into it, then gone (taken back); the next one comes down from the reserve
      { kind: 'keys', part: 'Vesicle fusing (exocytosis)', pivot: [150, flat, 40], keys: [
        { at: 0, pos: [0, 16, 0], scale: [1, 1.43, 1], show: true }, { at: 0.27, pos: [0, 16, 0], scale: [1, 1.43, 1] }, { at: 0.34, pos: [0, 0, 0], scale: 1 }, { at: 0.8, pos: [0, 0, 0], scale: 1 },
        { at: 0.88, pos: [0, 0, 0], scale: [1.5, 0.05, 1.5] }, { at: 0.885, show: false }, { at: 0.92, pos: [-40, 150, 10], scale: [1, 1.43, 1], show: true, ease: 'step' }, { at: 1, pos: [0, 16, 0], scale: [1, 1.43, 1] }] },
      // the transmitter: out of the pore and across; the cloud of the scene itself spreads from the pore, stays while the receptors are open, then thins away
      { kind: 'flow', name: 'Neurotransmitter', count: 150, radius: 1.6, colors: [[0.15, 0.9, 0.45]], spread: 7, emit: [0.31, 0.43], life: 0.1, hold: 0.69,
        paths: ring(14, (a, k) => { const r = 30 + (k % 4) * 32; return [pore, [150 + Math.cos(a) * r * 0.5, flat - 11, 40 + Math.sin(a) * r * 0.5], [130 + Math.cos(a) * r, gap + 3, 34 + Math.sin(a) * r]] as Vec3[]; }) },
      { kind: 'keys', part: 'Neurotransmitter', pivot: pore, keys: [{ at: 0, show: false }, { at: 0.33, show: true, scale: [0.04, 0.3, 0.04] }, { at: 0.5, scale: 1 }, { at: 0.69, scale: 1 }, { at: 0.83, scale: [1.9, 1, 1.9] }, { at: 0.835, show: false }] },
      // receptors open; sodium enters the spine, which depolarizes a little and recovers
      { kind: 'keys', part: 'Receptors', glow: 0.9, keys: [{ at: 0.5, color: [1, 0.55, 0.5], tint: 0 }, { at: 0.56, color: [1, 0.55, 0.5], tint: 1 }, { at: 0.7, color: [1, 0.55, 0.5], tint: 1 }, { at: 0.78, color: [1, 0.55, 0.5], tint: 0 }] },
      { kind: 'flow', name: 'Sodium ions (Na⁺)', count: 60, radius: 2.2, colors: [[1, 0.8, 0.15]], spread: 5, emit: [0.56, 0.7], life: 0.07,
        paths: fan(9, (a, k) => { const r = 50 + (k % 3) * 40; return [[Math.cos(a) * r, gap + 9, psd[2] + Math.sin(a) * r], [Math.cos(a) * r, gap - 8, psd[2] + Math.sin(a) * r], [Math.cos(a) * r * 0.9, gap - 70, psd[2] + Math.sin(a) * r * 0.9]] as Vec3[]; }) },
      { kind: 'keys', part: 'Dendritic spine (postsynaptic)', keys: [{ at: 0.55, color: warm, tint: 0 }, { at: 0.64, color: warm, tint: 0.3 }, { at: 0.9, color: warm, tint: 0 }] },
      // clearance: the transporters work, and the transmitter leaves the cleft for the terminal and the astrocyte
      { kind: 'keys', part: 'Reuptake transporters', glow: 0.8, keys: [{ at: 0.66, color: [1, 0.95, 0.4], tint: 0 }, { at: 0.7, color: [1, 0.95, 0.4], tint: 1 }, { at: 0.82, color: [1, 0.95, 0.4], tint: 1 }, { at: 0.88, color: [1, 0.95, 0.4], tint: 0 }] },
      { kind: 'flow', name: 'Neurotransmitter', count: 110, radius: 1.6, colors: [[0.15, 0.9, 0.45], [0.6, 0.9, 0.3]], spread: 6, emit: [0.69, 0.82], life: 0.08,
        paths: [...fan(10, (a) => [[130 + Math.cos(a * 2.2) * 70, gap + 8, 34 + Math.sin(a * 2.2) * 70], [Math.cos(a) * face * 0.86, flat - 8, Math.sin(a) * face * 0.86], [Math.cos(a) * face * 0.84, flat + 30, Math.sin(a) * face * 0.84]] as Vec3[]),
          [[190, gap + 10, 30], [face + 20, flat - 14, 10], [face + 60, flat - 30, 0]], [[170, gap + 10, 50], [face + 20, flat - 10, 20], [face + 62, flat + 40, -10]]] },
      // recycling: the membrane comes back in beside the active zone as a new vesicle and rejoins the reserve
      { kind: 'flow', name: 'Vesicle taken back (endocytosis)', count: 2, radius: vr, colors: [[0.95, 0.6, 0.1]], emit: [0.86, 0.9], life: 0.09, brightness: 0.9,
        paths: [[[235, flat + 4, 70], [240, flat + 70, 80], [200, flat + 190, 60]], [[200, flat + 4, -90], [205, flat + 80, -95], [170, flat + 200, -70]]] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'synapse', title: 'Synapse', view: [0.35, 0.12, 1], study: ['nervous'], build: synapse, motion: transmission(),
  names: ["Axon terminal (presynaptic)", "Synaptic vesicles", "Vesicle fusing (exocytosis)", "Voltage-gated calcium channels", "Synaptic cleft", "Neurotransmitter", "Receptors", "Postsynaptic density", "Reuptake transporters", "Mitochondria", "Dendritic spine (postsynaptic)", "Astrocyte process"],
  of: () => false,
  blurb: 'One chemical synapse: an axon terminal opened to show its vesicles, the cleft, and the spine of the next neuron with its receptors.',
};
