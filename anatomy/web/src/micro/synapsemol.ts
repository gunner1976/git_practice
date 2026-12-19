import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { merge, plate, V, type MicroPart, type MicroScene, type Motion, type Vec3, type Key } from './kit.ts';

/**
 * The molecules of a chemical synapse, seen from the side at one scale. The proteins are real: surfaces computed from
 * structures in the Protein Data Bank (CC0) by pipeline/molecules/synapsemol.py, which also measures the sizes marked
 * "our measurement" below and lists every entry, its species and what was dropped in pipeline/molecules/synapsemol.json:
 * the calcium channel Cav2.2 (7MIY), the SNARE complex (3HD7) with synaptotagmin (5W5C), the serotonin transporter with
 * paroxetine (5I6X), the vesicle's proton pump (9BRA) and glutamate transporter (8SBE), acetylcholinesterase with
 * donepezil (4EY7), the AMPA receptor (3KG2), the muscle acetylcholine receptor (9GU3), the GABA-A receptor with
 * alprazolam (6HUO), the muscarinic M2 receptor on its G protein (7T8X) and CaMKII (3SOA). The transmitters are from the
 * Chemical Component Dictionary. The three membranes are drawn: plain slabs, cut along the middle of their proteins. Each
 * membrane protein is moved as a rigid body so that its membrane-spanning helices cross the slab (how the membrane is
 * found from the helices is set out in the script).
 * In nanometres, then enlarged by one factor. The sending cell is above, the receiving cell below.
 */
const Q = {
  /** metres of the scene per nanometre: 6 million times life size */
  U: 0.006,
  /** the cleft, from the face of one membrane to the face of the other. measured: about 26 nm from the middle of the presynaptic membrane to the middle of the postsynaptic one, in excitatory and in inhibitory synapses, by cryo-electron tomography; less one membrane's thickness that is 22 nm (Tao et al. 2018 J Neurosci 38:1493; https://pmc.ncbi.nlm.nih.gov/articles/PMC5815350/). In fixed and stained sections: median 21.2 nm, and "20 nm" as the usual figure (Glebov et al. 2016 Sci Rep 6:22703; https://pmc.ncbi.nlm.nih.gov/articles/PMC4782104/). Animal: rat, cultured hippocampal neurons (both) */
  CLEFT: 22,
  /** thickness of a membrane. measured: bilayer thickness 37.5, 39.5, 35.6 and 42.5 A for the membranes of the endoplasmic reticulum, the Golgi, and the basolateral and apical cell surface, by X-ray scattering (Mitra et al. 2004 PNAS 101:4083; https://pmc.ncbi.nlm.nih.gov/articles/PMC384699/). Animal: rat liver cells; no figure for a synaptic membrane was looked up */
  THICK: 4,
  /** a synaptic vesicle, across. measured: 40.9 +- 5.0 nm (16,476 vesicles of excitatory synapses) and 41.3 +- 6.6 nm (inhibitory) by cryo-electron tomography (Tao et al. 2018 J Neurosci 38:1493; https://pmc.ncbi.nlm.nih.gov/articles/PMC5815350/); "an average diameter of approximately 40 nm" (Wang et al. 2024 Nature 631:899). Animal: rat, cultured hippocampal neurons */
  VESICLE: 40,
  /** proton pumps on one vesicle. measured: 71.3% of the vesicles with a pump had only one whole pump, 21.9% two (Wang et al. 2024 Nature 631:899; https://pmc.ncbi.nlm.nih.gov/articles/PMC11269182/). Animal: mouse brain */
  PUMPS: 1,
  /**
   * each membrane protein in its own frame (y across the membrane, the side away from the cytosol up, the mid-plane at 0):
   * how far it reaches up and down, and the half-widths (along and across the strip) of the hole it needs in the membrane.
   * measured: (our measurement of the coordinates of PDB 7MIY, 3HD7, 5I6X, 9BRA, 8SBE, 3KG2, 9GU3, 6HUO and 7T8X; the hole is the ellipse that covers 97 in 100 of the atoms within 1.6 nm of the mid-plane)
   */
  REACH: { cav: [11.5, -11.1, 4.6, 4.77], snare: [1.9, -13.9, 1.54, 0.81], sert: [4.2, -3.9, 2.69, 2.55], vatp: [6.9, -21.6, 8.44, 5.05], vglut: [2.9, -3.5, 2.95, 1.84], ampa: [14.8, -2.7, 2.68, 2.7], nachr: [7.9, -3.1, 3.28, 3.13], gabaa: [8.6, -3.9, 3.34, 3.31], m2: [2.6, -3.9, 1.87, 2.2] } as Record<string, [number, number, number, number]>,
  /** how far our membrane lies from the one the OPM database computes for the same entry: degrees between the two directions across the membrane. measured: (our comparison of the frames of synapsemol.py with opm.phar.lsa.umich.edu; 9GU3 and 9BRA are not in that database) */
  AGAINST_OPM: { cav: 1.4, snare: 2.7, sert: 2.7, vglut: 9.9, ampa: 0.2, gabaa: 3.3, m2: 4.9 } as Record<string, number>,
  /** the calcium channel: across. measured: 13.1 nm; its alpha-2/delta subunit reaches 11.5 nm from the mid-plane on the cleft side, its beta subunit 11.1 nm on the cytosol side (our measurement of the coordinates of PDB 7MIY; https://www.rcsb.org/structure/7MIY) */
  CAV_ACROSS: 13.1,
  /** the SNARE complex: the length of the rod, anchors included, and the width of the cylinder about the line through its anchors that holds the tilted bundle (the bundle of four helices itself is about 2.6 nm across). measured: 15.8 nm and 3.6 nm (our measurement of the coordinates of PDB 3HD7; https://www.rcsb.org/structure/3HD7) */
  SNARE: [15.8, 3.6] as [number, number],
  /** synaptotagmin's two C2 domains: length, and how well the SNARE helices of its own crystal fit the SNARE complex drawn. measured: 8.5 nm; 0.15 nm root-mean-square over 212 alpha carbons (our measurement and fit of PDB 5W5C on PDB 3HD7) */
  SYT: [8.5, 0.15] as [number, number],
  /** the proton pump: length, chains, the head across, the ring of c subunits across, and the copies of subunit c in it. measured: 28.5 nm, 33 chains, 12.1 nm, 8.1 nm and 9 (our measurement of the coordinates of PDB 9BRA; https://www.rcsb.org/structure/9BRA) */
  PUMP: [28.5, 33, 12.1, 8.1, 9] as [number, number, number, number, number],
  /** paroxetine in the serotonin transporter: its height from the mid-plane of the membrane. measured: 0.5 nm toward the cytosol, 24 atoms (our measurement of the coordinates of PDB 5I6X; https://www.rcsb.org/structure/5I6X) */
  PAROXETINE: -0.5,
  /** acetylcholinesterase, the pair of subunits: long, wide, deep. measured: 13.5 x 7.2 x 6.2 nm; one subunit 7.5 x 7.1 x 5.1 nm (our measurement of the coordinates of PDB 4EY7; https://www.rcsb.org/structure/4EY7) */
  ACHE: [13.5, 7.2, 6.2] as [number, number, number],
  /** the AMPA receptor: tall, and across its outer domains. measured: 17.5 nm and 15.2 nm (our measurement of the coordinates of PDB 3KG2; https://www.rcsb.org/structure/3KG2) */
  AMPA: [17.5, 15.2] as [number, number],
  /** the two receptors of five subunits: tall, across. measured: nicotinic receptor 11.0 and 9.4 nm, with 104 to 132 residues of each subunit's loop in the cytosol missing; GABA-A receptor 12.5 and 8.6 nm (our measurement of the coordinates of PDB 9GU3 and 6HUO) */
  FIVE: { nachr: [11.0, 9.4], gabaa: [12.5, 8.6] } as Record<string, [number, number]>,
  /** where the ligands sit, from the mid-plane of the membrane. measured: acetylcholine 4.8 nm out in the nicotinic receptor and 0.5 nm out in the M2 receptor; GABA 5.2 nm and alprazolam 4.8 nm out in the GABA-A receptor, the alprazolam touching one alpha-1 and the gamma-2 subunit (our measurement of the coordinates of PDB 9GU3, 7T8X and 6HUO) */
  LIGAND: { nachr: 4.8, m2: 0.5, gaba: 5.2, alprazolam: 4.8 } as Record<string, number>,
  /** the G protein under its receptor: long, wide, deep, and how far below the mid-plane it reaches. measured: 8.7 x 7.1 x 6.6 nm, to 8.9 nm (our measurement of the coordinates of PDB 7T8X; https://www.rcsb.org/structure/7T8X) */
  GPROTEIN: [8.7, 7.1, 6.6, 8.9] as [number, number, number, number],
  /** CaMKII: across two ways, thick, its ring of hub domains across, and subunits. measured: 15.1 x 15.6 x 11.5 nm, 10.5 nm, 12 (our measurement of the coordinates of PDB 3SOA, the whole enzyme as built by the crystal's symmetry; https://www.rcsb.org/structure/3SOA) */
  CAMKII: [15.1, 15.6, 11.5, 10.5, 12] as [number, number, number, number, number],
  /** the transmitters, end to end between atom centres. measured: glutamate 0.66, GABA 0.51, glycine 0.33, acetylcholine 0.70, dopamine 0.66, noradrenaline 0.77, serotonin 0.76 nm (our measurement of the coordinates of the Chemical Component Dictionary records GLU, ABU, GLY, ACH, LDP, LNR, SRO) */
  LONG: { glutamate: 0.66, gaba: 0.51, glycine: 0.33, acetylcholine: 0.7, dopamine: 0.66, noradrenaline: 0.77, serotonin: 0.76 } as Record<string, number>,
  /** how like the human protein the rat and mouse proteins drawn are: residues identical. measured: synaptobrevin-2 99.1%, syntaxin-1A 98.6%, SNAP-25 100%, synaptotagmin-1 98.1%, GluA2 99.5%, VGLUT2 97.8% (rat); V-ATPase subunit A 98.1%, synaptophysin 95.2% (mouse) (our alignment of the UniProt sequences; the other 15 kinds of subunit of the pump were not compared) */
  LIKE_HUMAN: { snare: 98.6, syt: 98.1, ampa: 99.5, vglut: 97.8 } as Record<string, number>,
  /** half the width of the strip of synapse drawn, and how far the membranes run back from the plane they are cut along: a choice */
  STRIP_DRAWN: [46, 9] as [number, number],
  /** where each protein stands along the strip (x): a choice */
  PLACE_DRAWN: { sert: -33, snare: 19, cav: 34, nachr: -35, m2: -19, ampa: 5, gabaa: 29 } as Record<string, number>,
  /** the vesicle: its middle (x), the gap left between it and the membrane, and where on it the pump and the transporter sit (degrees from its top): a choice */
  VESICLE_DRAWN: [-8, 6, -50, 55] as [number, number, number, number],
  /** the gap left between a membrane and a protein that is not in it, and round a protein in its hole: a choice */
  GAP_DRAWN: [3, 0.3] as [number, number],
};

function synapsemol(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of the molecules of the synapse needs its file of real structures');
  const { U } = Q, [X, Z] = Q.STRIP_DRAWN, T = Q.THICK, yPre = Q.CLEFT / 2 + T / 2, yPost = -yPre;
  const get = (k: string) => { const g = scan.get(k); if (!g) throw new Error(`no mesh for ${k}`); return g.clone(); };
  /** a real structure turned in the plane of the picture and set down: a rigid motion */
  const set = (k: string, x: number, y: number, turn = 0) => get(k).rotateZ(turn).translate(x, y, 0);
  const post = (k: string, where = k) => set(k, Q.PLACE_DRAWN[where], yPost);
  const pre = (k: string, where = k) => set(k, Q.PLACE_DRAWN[where], yPre, Math.PI);                 // turned over: the cleft is below this membrane
  // the vesicle: a ball of membrane above the presynaptic membrane, of which a slice is drawn
  const [vx, dock, pumpAt, loaderAt] = Q.VESICLE_DRAWN, R = Q.VESICLE / 2 - T / 2, vy = yPre + T / 2 + dock + Q.VESICLE / 2, rad = (d: number) => (d * Math.PI) / 180;
  const onVesicle = (k: string, deg: number) => set(k, vx + R * Math.sin(rad(deg)), vy + R * Math.cos(rad(deg)), Math.PI - rad(deg));   // its lumen side toward the middle of the vesicle
  // ---- the membranes, drawn: a slab cut along the middle of its proteins (the half toward the viewer taken away, so that
  // the part of each protein inside the membrane is seen), with a notch, half of its hole, for each protein
  const hole = (k: string) => [Q.REACH[k][2] + Q.GAP_DRAWN[1], Q.REACH[k][3] + Q.GAP_DRAWN[1]] as [number, number];
  const notch = (x: number, [a, b]: [number, number], n = 14) => Array.from({ length: n + 1 }, (_, k) => new THREE.Vector2(x - Math.cos((k / n) * Math.PI) * a, Math.sin((k / n) * Math.PI) * b));
  const slab = (y: number, keys: string[]) => plate([new THREE.Vector2(-X, Z), new THREE.Vector2(-X, 0), ...[...keys].sort((p, q) => Q.PLACE_DRAWN[p] - Q.PLACE_DRAWN[q]).flatMap((k) => notch(Q.PLACE_DRAWN[k], hole(k))), new THREE.Vector2(X, 0), new THREE.Vector2(X, Z)], -T / 2, T / 2).rotateX(-Math.PI / 2).translate(0, y, 0);
  const preMembrane = slab(yPre, ['sert', 'snare', 'cav']), postMembrane = slab(yPost, ['nachr', 'm2', 'ampa', 'gabaa']);
  const vesicle = shell(vx, vy, R, T, Z, [[R * rad(pumpAt), ...hole('vatp')], [R * rad(loaderAt), ...hole('vglut')]], 1.2);
  // ---- the real structures, each where it is placed
  const cav = pre('cav'), snare = pre('snare'), syt = pre('syt', 'snare'), sert = merge([pre('sert'), pre('sert_drug', 'sert')]);
  const pump = onVesicle('vatp', pumpAt), loader = onVesicle('vglut', loaderAt);
  const ampa = post('ampa'), nachr = merge([post('nachr'), post('nachr_ach', 'nachr')]), gabaa = merge([post('gabaa'), post('gabaa_gaba', 'gabaa'), post('gabaa_drug', 'gabaa')]);
  const m2 = merge([post('m2'), post('m2_ach', 'm2')]), gprot = post('gprotein', 'm2');
  const camkii = set('camkii', 17, yPost - T / 2 - Q.GAP_DRAWN[0] - Q.CAMKII[1] / 2);
  const ache = merge([set('ache', -27, 1.5), set('ache_drug', -27, 1.5)]);
  const row = (keys: string[], x: number, y: number) => merge(keys.map((k, i) => get(`nt_${k}`).translate(x + i * 1.7, y, 0)));          // a row in the cleft, 1.7 nm from one to the next: a choice
  const aminoAcids = row(['glutamate', 'gaba', 'glycine'], 3.3, 6.5), amines = row(['acetylcholine', 'dopamine', 'noradrenaline', 'serotonin'], -16, 3);

  const lift = 1.2, cy = 18, fin = (g: THREE.BufferGeometry) => g.translate(0, -cy, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, (y - cy) * U + lift, z * U);
  /** the point of a part nearest the viewer: for its label (before `fin`) */
  const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let b = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i; return at(p.getX(b), p.getY(b), p.getZ(b)); };
  const lab = { cav: front(cav), snare: front(snare), syt: front(syt), sert: front(sert), pump: front(pump), loader: front(loader), ache: front(ache), ampa: front(ampa), nachr: front(nachr), gabaa: front(gabaa), m2: front(m2), gprot: front(gprot), camkii: front(camkii), aminoAcids: front(aminoAcids), amines: front(amines) };
  const nm = (v: number) => `${v} nm`, into = (k: string) => +(Q.REACH[k][0] - T / 2).toFixed(1);
  const parts: MicroPart[] = [
    { id: 'micro-sm-pre', name: 'Presynaptic membrane (drawn)', kind: `drawn · ${nm(T)} thick`, cls: 'organ', color: [0.52, 0.5, 0.42], geometry: fin(preMembrane), label: at(X - 5, yPre, 0),
      clue: 'The boundary of the sending cell where it faces the next cell: the bags of messenger fuse with it, and it holds the channels that let the trigger ion in.',
      description: 'The membrane of the axon terminal where it faces the next cell: the terminal\'s cytosol is above it, the cleft below. When the action potential arrives, voltage-gated calcium channels open; the calcium that enters makes vesicles fuse with the membrane and release their transmitter. The signal passes one way only: from this side to the other. Drawn: a plain slab, the half toward you cut away; a real membrane is a double layer of lipid molecules with cholesterol, as in the cell membrane scene.' },
    { id: 'micro-sm-vesicle', name: 'Synaptic vesicle (membrane drawn)', kind: `${nm(Q.VESICLE)} across · a slice, drawn`, cls: 'organ', color: [0.58, 0.5, 0.34], geometry: fin(vesicle), label: at(vx + (Q.VESICLE / 2) * Math.sin(rad(140)), vy + (Q.VESICLE / 2) * Math.cos(rad(140)), 0),
      clue: 'A small bag of lipid filled with a few thousand molecules of transmitter, waiting near the place of release: one bag is one quantum.',
      description: 'A membrane bag of neurotransmitter holding a few thousand molecules: one bag is one quantum. Some are docked at the active zone, held there by SNARE proteins, ready to go; the rest are a reserve. After release their membrane is taken back in and refilled. Drawn: a slice through one vesicle as a plain shell, set a little above the membrane; its proton pump and its glutamate transporter are real structures, and the many other proteins that crowd a real vesicle are left out.' },
    { id: 'micro-sm-post', name: 'Postsynaptic membrane (drawn)', kind: `drawn · ${nm(T)} thick`, cls: 'organ', color: [0.42, 0.44, 0.52], geometry: fin(postMembrane), label: at(X - 5, yPost, 0),
      clue: 'The boundary of the receiving cell, facing the gap: it holds the proteins that bind the messenger, and the small change of voltage they cause starts here.',
      description: 'The membrane of the receiving cell (a dendritic spine, or a muscle fibre at the neuromuscular junction): the cleft is above it, the cell\'s cytosol below. Its receptors bind the transmitter and change the voltage across it. The change in voltage here is a graded potential, a fraction of a millivolt to a few millivolts; in a neuron it takes many together, summed at the axon hillock, to fire the cell, while at the neuromuscular junction a single end-plate potential of tens of millivolts is enough. Drawn: a plain slab, like the membrane above.' },
    { id: 'micro-sm-cav', name: 'Voltage-gated calcium channel (Cav2.2)', kind: `human N-type · ${nm(Q.CAV_ACROSS)} across`, cls: 'organ', color: [0.2, 0.36, 0.62], geometry: fin(cav), label: lab.cav,
      clue: 'It opens when the membrane depolarizes and lets in the ion that triggers release. In life these sit right beside the docked bags.',
      description: `A channel in the presynaptic membrane that opens when the action potential depolarizes the terminal. Calcium is ten thousand times more concentrated outside the cell than inside, so it rushes in; the rise in calcium next to the vesicles is the signal for release. More impulses, more calcium, more transmitter. In Lambert-Eaton syndrome antibodies against the calcium channels of motor nerve terminals (mostly the P/Q type, Cav2.1, a close relative of this one) cut the release of acetylcholine and weaken the muscles; the painkiller ziconotide, from a cone snail, blocks this very channel. Shown: the real structure of the N-type channel Cav2.2, from human: the pore-forming subunit in the membrane, a second subunit in the cytosol above it, and a third, with its sugar chains, hanging ${nm(into('cav'))} into the cleft.` },
    { id: 'micro-sm-snare', name: 'SNARE complex', kind: `rat · a rod ${nm(Q.SNARE[0])} long, with both anchors`, cls: 'organ', color: [0.62, 0.4, 0.12], geometry: fin(snare), label: lab.snare,
      clue: 'Three proteins, one from the bag and two from the cell membrane, whose helices wind into one tight bundle and so pull the two membranes together. Botulinum and tetanus toxins cut them.',
      description: `Synaptobrevin on the vesicle, and syntaxin and SNAP-25 on the cell membrane, zip their helices into a bundle of four that drags the two membranes together until they fuse. Calcium binding to a protein on the vesicle (synaptotagmin) is the trigger, and the SNARE proteins do the pulling. Botulinum and tetanus toxins cut the SNAREs, so nothing is released: botulinum at the neuromuscular junction (limp paralysis), tetanus in the inhibitory neurons of the spinal cord (rigid paralysis, lockjaw). Shown: the real structure of the complex with its two membrane anchors, from rat (at least ${Math.floor(Q.LIKE_HUMAN.snare)}% identical to the human proteins), as it is after fusion, when both anchors stand side by side in the one membrane; before fusion one anchor is in the vesicle and the bundle lies between the two membranes.` },
    { id: 'micro-sm-syt', name: 'Synaptotagmin-1 (calcium sensor)', kind: `rat · two calcium-binding domains · ${nm(Q.SYT[0])} long`, cls: 'organ', color: [0.6, 0.56, 0.2], geometry: fin(syt), label: lab.syt,
      clue: 'The trigger for release: a protein of the bag with two domains that bind the ion which rushes in when the terminal depolarizes, and that then let the bundle beside it finish its work.',
      description: `The calcium sensor of fast release: a vesicle protein whose two C2 domains bind the calcium that enters through the channels nearby. Calcium binding to a protein on the vesicle (synaptotagmin) is the trigger, and the SNARE proteins do the pulling. Without it vesicles still dock, but they no longer fuse in step with the action potential. Shown: the real structure of its two calcium-binding domains, from rat (${Math.round(Q.LIKE_HUMAN.syt)}% identical to the human protein), as it lies on the SNAREs in the primed state, before calcium arrives and before fusion (the SNARE complex drawn here is the one after fusion), set on the SNARE bundle here by matching the SNARE helices of its own crystal to those drawn; its anchor in the vesicle membrane is not in the structure, and complexin, which is, is left out.` },
    { id: 'micro-sm-sert', name: 'Serotonin transporter (with an SSRI bound)', kind: 'human · paroxetine in its binding site', cls: 'organ', color: [0.58, 0.3, 0.5], geometry: fin(sert), label: lab.sert,
      clue: 'It carries the messenger back into the sending cell, ending the signal and saving the molecule for reuse. Several antidepressants and stimulants act on carriers of this kind.',
      description: 'A carrier that takes serotonin back into the terminal, driven by the sodium gradient (secondary active transport). This ends the signal and recycles the transmitter. Drugs that block them leave more transmitter in the cleft for longer: SSRIs block the reuptake of serotonin; cocaine blocks that of dopamine, noradrenaline and serotonin. Shown: the real structure of the serotonin transporter, from human, with the SSRI paroxetine lodged where serotonin would bind, about halfway across the membrane; it carries three mutations that made it stable enough to crystallize, and the antibody fragment used to crystallize it is left out.' },
    { id: 'micro-sm-pump', name: 'Vesicle proton pump (V-ATPase)', kind: `mouse · ${nm(Q.PUMP[0])} long · ${Q.PUMP[1]} chains with synaptophysin`, cls: 'organ', color: [0.46, 0.3, 0.2], geometry: fin(pump), label: lab.pump,
      clue: 'A rotary motor in the wall of the bag that spends ATP to push hydrogen ions in. The gradient it builds drives the carriers that fill the bag with transmitter.',
      description: `A rotary pump: its head in the cytosol splits ATP and turns a ring of subunits in the membrane that carries H+ into the vesicle (primary active transport). The inside becomes acidic and positive, and that gradient drives the transporters that load the vesicle with transmitter. It is a relative of the ATP synthase of mitochondria, working in the opposite direction. On average a vesicle carries only about one. Shown: the real structure of the pump in synaptic vesicles, from mouse brain, with a molecule of synaptophysin, an abundant vesicle protein, beside its ring.` },
    { id: 'micro-sm-vglut', name: 'Vesicular glutamate transporter (VGLUT2)', kind: 'rat · twelve helices across the membrane', cls: 'organ', color: [0.22, 0.52, 0.5], geometry: fin(loader), label: lab.loader,
      clue: 'A carrier in the wall of the bag that loads it with the brain\'s main excitatory messenger, driven by the gradient the hydrogen-ion pump has built.',
      description: `The carrier that fills a vesicle with glutamate from the cytosol, using the gradient built by the proton pump (secondary active transport). Other transmitters have vesicle transporters of their own, and which one a neuron makes decides what it releases. Reserpine blocks the one for dopamine, noradrenaline and serotonin (VMAT), emptying their vesicles. Shown: the real structure of the vesicular glutamate transporter VGLUT2, from rat (${Math.round(Q.LIKE_HUMAN.vglut)}% identical to the human protein).` },
    { id: 'micro-sm-ache', name: 'Acetylcholinesterase (with donepezil bound)', kind: `human · two subunits · ${nm(Q.ACHE[0])} long`, cls: 'organ', color: [0.4, 0.56, 0.6], geometry: fin(ache), label: lab.ache,
      clue: 'The enzyme in the cleft that ends the signal at the nerve-muscle junction by splitting the messenger in two. Nerve gases and insecticides block it, and so do the drugs for myasthenia gravis.',
      description: 'An enzyme that splits acetylcholine into acetate and choline, ending the signal; the choline is taken back into the terminal and reused. The signal ends when it is removed: taken back up, broken down by an enzyme (acetylcholinesterase splits acetylcholine), or lost by diffusion. Inhibitors leave acetylcholine in the cleft: neostigmine and pyridostigmine treat myasthenia gravis, donepezil is used in Alzheimer\'s disease, and organophosphate insecticides and nerve agents such as sarin block it irreversibly. Shown: the real structure of the enzyme, from human, the two subunits of the crystal, each with a molecule of donepezil in the deep gorge that leads to its active site; in life it is tethered in the cleft, in fours on a collagen tail that is not in the structure, and does not float; where it is put here is a choice.' },
    { id: 'micro-sm-ampa', name: 'AMPA receptor (glutamate-gated channel)', kind: `rat GluA2 · four subunits · ${nm(Q.AMPA[0])} tall`, cls: 'organ', color: [0.6, 0.24, 0.24], geometry: fin(ampa), label: lab.ampa,
      clue: 'An ionotropic one: four subunits round a pore that opens at once when the brain\'s main excitatory messenger binds, and lets sodium in. Adding more of these is how a synapse grows stronger.',
      description: `The receptor behind most fast excitation in the brain. Ionotropic receptors are ligand-gated ion channels: binding opens them at once (sodium in: an EPSP; chloride in or potassium out: an IPSP). Its relative the NMDA receptor opens only if the membrane is already depolarized, which drives a magnesium ion out of its pore, and it lets calcium in: the signal that starts long-term potentiation, in which more AMPA receptors are added. Shown: the real structure of an AMPA receptor (GluA2), from rat (the natural rat protein is ${Q.LIKE_HUMAN.ampa}% identical to the human one; the crystallized form has eight residues changed, a loop shortened and its tail in the cytosol cut off), closed, with a blocking compound that is not drawn in place of glutamate; ${nm(into('ampa'))} of its ${nm(Q.AMPA[0])} stand in the cleft.` },
    { id: 'micro-sm-nachr', name: 'Nicotinic acetylcholine receptor', kind: `human muscle type · five subunits · ${nm(Q.FIVE.nachr[1])} across`, cls: 'organ', color: [0.32, 0.3, 0.6], geometry: fin(nachr), label: lab.nachr,
      clue: 'The ionotropic one of the nerve-muscle junction: five subunits round a pore that opens when two molecules of the motor neuron\'s messenger bind, letting sodium in. Curare blocks it; in myasthenia gravis antibodies attack it.',
      description: 'A ligand-gated ion channel of five subunits: when acetylcholine binds its two sites the pore opens to sodium and potassium, and the muscle fibre depolarizes (the end-plate potential). Curare and the snake toxin alpha-bungarotoxin block it and paralyse; in myasthenia gravis the body\'s own antibodies destroy it; nicotine opens the neuronal kinds, in autonomic ganglia and the brain. Shown: the real structure of the adult muscle receptor, from human, with acetylcholine in both binding sites, in the desensitized state (bound but shut, as after long exposure); the loop of each subunit in the cytosol could not be seen and is missing, and the antibody fragments used for the microscopy are left out.' },
    { id: 'micro-sm-gabaa', name: 'GABA-A receptor (with a benzodiazepine)', kind: `human · five subunits · ${nm(Q.FIVE.gabaa[0])} tall`, cls: 'organ', color: [0.26, 0.5, 0.26], geometry: fin(gabaa), label: lab.gabaa,
      clue: 'The main inhibitory one of the brain: five subunits round a pore that lets chloride in when the messenger binds, holding the cell below threshold. Sedatives of the diazepam family, barbiturates and alcohol make it work harder.',
      description: 'A ligand-gated chloride channel: when GABA binds, chloride flows in and the cell is held away from threshold (an IPSP). Benzodiazepines such as diazepam and alprazolam bind a site of their own and make the channel open more often when GABA is present; barbiturates hold it open longer; alcohol acts here too. They are positive allosteric modulators: sedative, anxiety-relieving and anticonvulsant. Shown: the real structure of a GABA-A receptor (two alpha-1, two beta-3 and one gamma-2 subunit), from human, with two molecules of GABA and one of alprazolam (Xanax) bound in its outer part, the alprazolam between an alpha and the gamma subunit; the engineered llama antibody fragment (a megabody) used for the microscopy is left out.' },
    { id: 'micro-sm-m2', name: 'Muscarinic acetylcholine receptor (M2)', kind: 'human · seven helices · metabotropic', cls: 'organ', color: [0.48, 0.28, 0.6], geometry: fin(m2), label: lab.m2,
      clue: 'A metabotropic one: seven helices through the membrane and no pore. When the messenger binds it switches on a relay inside the cell, so its effect is slower and lasts longer; this one slows the heart, and atropine blocks it.',
      description: 'Metabotropic receptors are G protein-coupled: slower, longer-lasting, working through second messengers. This one is how the vagus nerve slows the heart: its G protein lowers cAMP and opens potassium channels in the pacemaker cells. Whether a transmitter excites or inhibits depends on the receptor, not on the transmitter: acetylcholine excites skeletal muscle through the nicotinic receptor and quiets the heart through this one. Atropine blocks muscarinic receptors. Shown: the real structure of the M2 receptor, from human, with a molecule of acetylcholine in its pocket; a loop of the receptor inside the cell is not in the structure, and the antibody fragment used for the microscopy is left out.' },
    { id: 'micro-sm-g', name: 'G protein (Go)', kind: `human · three subunits: α, β, γ · ${nm(Q.GPROTEIN[0])} long`, cls: 'organ', color: [0.62, 0.48, 0.24], geometry: fin(gprot), label: lab.gprot,
      clue: 'A relay of three subunits on the inner face of the membrane. Switched on by its receptor, one subunit swaps GDP for GTP and lets go; this inhibitory kind lowers cAMP and opens potassium channels.',
      description: 'A relay on the inner face, of three subunits. When the receptor is activated, the alpha subunit swaps its GDP for GTP and separates; it then switches an enzyme on or off: adenylyl cyclase (Gs raises cAMP, Gi lowers it) or phospholipase C (Gq: IP3 and calcium). The alpha subunit turns itself off by splitting its GTP. Pertussis toxin disables the inhibitory Gi and Go proteins, and cholera toxin locks Gs on. Shown: the real structure of Go, an inhibitory G protein of the Gi family, from human, docked on the M2 receptor at the moment its GDP has left.' },
    { id: 'micro-sm-camkii', name: 'CaMKII (calcium–calmodulin kinase II)', kind: `human · ${Q.CAMKII[4]} subunits · ${nm(Q.CAMKII[1])} across`, cls: 'organ', color: [0.5, 0.2, 0.36], geometry: fin(camkii), label: lab.camkii,
      clue: 'An enzyme of twelve subunits, plentiful in the dense mat under the receiving membrane. The trigger ion coming in through NMDA channels switches it on, and it then keeps itself on: a molecular memory that strengthens the synapse.',
      description: `A kinase (it adds phosphate groups to serine and threonine) of the postsynaptic density, the dense plate of scaffolding and signalling proteins under the postsynaptic membrane; calcium bound to calmodulin switches it on. Once on, its subunits phosphorylate one another, so it stays active after the calcium has gone. Adding receptors here makes the synapse stronger: part of how synapses change with use (long-term potentiation), which is thought to underlie learning. This enzyme is needed for that. Shown: the real structure of the whole enzyme, from human, switched off (an engineered form: three residues changed, the link between the kinase and hub domains cut out, and a drug that is not drawn in each kinase domain): ${Q.CAMKII[4]} subunits, their hub domains in a ring ${nm(Q.CAMKII[3])} across with the kinase domains folded back against it; it is the only piece of the density drawn here, and the rest is not drawn.` },
    { id: 'micro-sm-aa', name: 'Glutamate, GABA and glycine', kind: `amino acid transmitters · ${Q.LONG.glycine} to ${nm(Q.LONG.glutamate)} long, true size`, cls: 'organ', color: [0.16, 0.6, 0.38], geometry: fin(aminoAcids), label: lab.aminoAcids,
      clue: 'The three small messengers that do most of the fast signalling of the brain and spinal cord: one excites, the other two inhibit. Each is a single molecule well under a nanometre long.',
      description: `From left to right: glutamate, the main excitatory transmitter of the brain; GABA, its main inhibitory one, made from glutamate by removing a carboxyl group; and glycine, inhibitory in the spinal cord and brainstem. Whether a transmitter excites or inhibits depends on the receptor, not on the transmitter. Strychnine blocks the glycine receptor and causes convulsions. Shown: the real shape of each molecule at its true size (glutamate is ${nm(Q.LONG.glutamate)} long), from the Chemical Component Dictionary of the Protein Data Bank; hydrogen atoms are not drawn, and one of each stands for the few thousand that a vesicle releases.` },
    { id: 'micro-sm-amine', name: 'Acetylcholine and the monoamines', kind: `with dopamine, noradrenaline, serotonin · about ${nm(Q.LONG.acetylcholine)} long, true size`, cls: 'organ', color: [0.6, 0.34, 0.1], geometry: fin(amines), label: lab.amines,
      clue: 'Four messengers from small groups of neurons with a wide reach: one works skeletal muscle and the parasympathetic system; the other three, made from the amino acids tyrosine and tryptophan, set reward, arousal and mood.',
      description: 'From left to right: acetylcholine (the neuromuscular junction, all autonomic ganglia, parasympathetic endings, and the sympathetic endings on sweat glands); dopamine (reward and movement: lost in Parkinson\'s disease, and blocked by antipsychotic drugs); noradrenaline, also called norepinephrine (sympathetic endings, arousal); and serotonin (mood, sleep: the target of SSRIs). Dopamine and noradrenaline are catecholamines made from tyrosine; serotonin is made from tryptophan. The signal ends when it is removed: taken back up, broken down by an enzyme (acetylcholinesterase splits acetylcholine), or lost by diffusion. Shown: the real shape of each molecule at its true size, from the Chemical Component Dictionary of the Protein Data Bank, without its hydrogen atoms.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction, with no exceptions. The strip of synapse is ${2 * X} nm wide; the cleft is ${Q.CLEFT} nm from membrane to membrane, each membrane ${T} nm thick, the vesicle ${Q.VESICLE} nm across. The sending cell is above, the receiving cell below.`,
    'Real, not drawn: every protein is the surface of a structure from the Protein Data Bank, solved by X-ray crystallography or cryo-electron microscopy. Human: the calcium channel, the serotonin transporter, acetylcholinesterase, the nicotinic, GABA-A and muscarinic receptors, the G protein and CaMKII. Rat: the SNARE complex, synaptotagmin, the AMPA receptor and the glutamate transporter of the vesicle (no whole human AMPA receptor was found in the Protein Data Bank). Mouse: the proton pump. The transmitters are real molecules at true size, and paroxetine, donepezil, alprazolam and the acetylcholine and GABA caught in their receptors lie inside the proteins where they were found.',
    `Drawn: the three membranes (plain slabs, cut along the middle of their proteins so that the part of each protein inside the membrane can be seen), where each molecule stands along them, and a single copy of each. Every membrane protein was moved as a rigid body, never reshaped, so that its membrane-spanning helices cross the slab; checked against the OPM database of proteins in membranes, the tilt differs by ${Math.min(...Object.values(Q.AGAINST_OPM))} to ${Math.max(...Object.values(Q.AGAINST_OPM))} degrees. Synaptotagmin is set on the SNARE complex by fitting the helices the two crystals share (to ${Q.SYT[1]} nm).`,
    'A composite: no one synapse holds all of these. Glutamate, GABA, acetylcholine and serotonin are released at different synapses; the muscle-type nicotinic receptor and acetylcholinesterase belong to the neuromuscular junction, whose cleft is wider, and the M2 receptor to the heart and the brain. The SNARE complex is shown as it is after fusion, and the vesicle is not joined to it.',
    'Left out: water, ions and the lipid molecules; the antibody fragments used to solve five of the structures; the parts missing from the structures, unseen or cut out beforehand (the loops of the receptors inside the cell, the anchor of synaptotagmin); and everything else at a synapse, such as the scaffold of the postsynaptic density, the adhesion molecules that span the cleft, the NMDA receptor and the cytoskeleton.',
  ];
  return { parts, facts };
}

/**
 * A slice of a hollow ball of membrane: the band from the plane of the picture to `deep` behind it (measured along its
 * surface), with a notch for each protein (where along its circumference, and the half-widths of its hole along and across the band).
 */
function shell(cx: number, cy: number, R: number, T: number, deep: number, holes: [number, number, number][], step: number): THREE.BufferGeometry {
  const L = 2 * Math.PI * R, nu = Math.round(L / step), nv = Math.max(2, Math.round(deep / step)), uv: [number, number][] = [], inside: boolean[] = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j <= nv; j++) {
    let u = (i / nu) * L, v = -deep + (j / nv) * deep, hit = false;
    for (const [u0, a, b] of holes) {
      let du = u - u0; du -= Math.round(du / L) * L;
      const q = Math.hypot(du / a, v / b);
      if (q < 1) { hit = true; u = u0 + (q < 1e-6 ? a : du / q); v = q < 1e-6 ? 0 : v / q; }       // moved out to the rim of the hole
    }
    uv.push([u, v]); inside.push(hit);
  }
  const id = (i: number, j: number) => ((i + nu) % nu) * (nv + 1) + j;
  const P = (k: number, rho: number) => { const al = uv[k][0] / R, be = uv[k][1] / R; return V(cx + rho * Math.cos(be) * Math.sin(al), cy + rho * Math.cos(be) * Math.cos(al), rho * Math.sin(be)); };
  const kept = (i: number, j: number) => j >= 0 && j < nv && ![id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)].every((k) => inside[k]);
  const pos: number[] = [], centre = V(cx, cy, 0), ab = V(0, 0, 0), ac = V(0, 0, 0);
  /** a triangle, wound to face along `out` */
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, out: THREE.Vector3) => { const flip = ab.copy(b).sub(a).cross(ac.copy(c).sub(a)).dot(out) < 0, [p, q] = flip ? [c, b] : [b, c]; pos.push(a.x, a.y, a.z, p.x, p.y, p.z, q.x, q.y, q.z); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    if (!kept(i, j)) continue;
    const ks = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], outer = ks.map((k) => P(k, R + T / 2)), inner = ks.map((k) => P(k, R - T / 2));
    const mid = outer[0].clone().add(outer[2]).add(inner[0]).add(inner[2]).multiplyScalar(0.25), away = mid.clone().sub(centre);
    tri(outer[0], outer[1], outer[2], away); tri(outer[0], outer[2], outer[3], away);
    away.negate(); tri(inner[0], inner[1], inner[2], away); tri(inner[0], inner[2], inner[3], away);
    // a wall wherever the cell beside this one is missing: the edges of the band and the rims of the holes
    const beside: [number, number][] = [[i, j - 1], [i + 1, j], [i, j + 1], [i - 1, j]];
    for (let e = 0; e < 4; e++) {
      if (kept(beside[e][0], beside[e][1])) continue;
      const a = e, b = (e + 1) % 4, out = outer[a].clone().add(outer[b]).add(inner[a]).add(inner[b]).multiplyScalar(0.25).sub(mid);
      tri(outer[a], outer[b], inner[b], out); tri(outer[a], inner[b], inner[a], out);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const welded = mergeVertices(g); welded.computeVertexNormals(); return welded;
}

/**
 * Transmission at a glutamate synapse, as motion: a diagram of the order of events, drawn on the real molecules. Each
 * protein is one fixed structure and none changes shape here; the ions and the transmitter are balls on drawn paths.
 */
const TM = {
  /** from the start of the presynaptic action potential to the start of the postsynaptic current, and from the entry of calcium to the fusion of the vesicle, microseconds. measured: 150 and 60 at physiological temperature, at synapses of the rat cerebellum (Sabatini and Regehr 1996, Nature 384:170; https://pubmed.ncbi.nlm.nih.gov/8906792/), as in the scene Synapse */
  DELAY_US: 150, FUSION_US: 60,
  /** the time to diffuse straight across the cleft: under a microsecond, our arithmetic in the scene Synapse (width squared over twice the diffusion coefficient of glutamate in the cleft, 0.33 square micrometres a millisecond: Nielsen, DiGregorio and Silver 2004, Neuron 42:757) */
  CROSS_US: 1,
  /** the moving balls, radius in nm: an ion is about 0.1, a proton far less; glutamate (0.66 nm long) is drawn half as large again */
  ION_DRAWN: 0.5, GLU: 0.5,
};
function molecules(): Motion {
  const T = Q.THICK, yPre = Q.CLEFT / 2 + T / 2, yPost = -yPre, at = Q.PLACE_DRAWN, [vx, dock, pumpAt, loaderAt] = Q.VESICLE_DRAWN, R = Q.VESICLE / 2 - T / 2, vy = yPre + T / 2 + dock + Q.VESICLE / 2, rad = (d: number) => (d * Math.PI) / 180;
  const on = (deg: number, r: number): Vec3 => [vx + r * Math.sin(rad(deg)), vy + r * Math.cos(rad(deg)), 1.5];
  const lit = (part: string, c: Vec3, a: number, b: number): { kind: 'keys'; part: string; glow: number; keys: Key[] } => ({ kind: 'keys', part, glow: 0.7, keys: [{ at: Math.max(0, a - 0.03), color: c, tint: 0 }, { at: a + 0.02, color: c, tint: 0.7 }, { at: b - 0.02, color: c, tint: 0.7 }, { at: Math.min(1, b + 0.03), color: c, tint: 0 }] });
  const blue: Vec3 = [0.45, 0.7, 1], hot: Vec3 = [1, 0.9, 0.3], red: Vec3 = [1, 0.5, 0.45], glu: Vec3 = [0.2, 0.95, 0.5];
  const top: [Vec3, Vec3] = [[-34, 8, -8], [44, 66, 8]], cleft: [Vec3, Vec3] = [[-16, -32, -8], [46, 30, 8]];
  const fan = (n: number, f: (k: number) => Vec3[]) => Array.from({ length: n }, (_, k) => f(k - (n - 1) / 2));
  return {
    kind: 'schematic', seconds: TM.DELAY_US * 1e-6, shown: 26, loop: true, span: 'From the impulse to the postsynaptic current', uneven: true,
    units: { per: Q.U, origin: [0, 1.2 - 18 * Q.U, 0] },
    note: 'A diagram of the order of events at a glutamate synapse, drawn on the real molecules. The shapes are real (structures of the Protein Data Bank) and the movement is drawn: every protein is one fixed structure, so no channel is seen to open and the vesicle is not seen to fuse; they are lit when they act. The ions and the transmitter are balls on drawn paths, the ions about five times too large and glutamate half as large again. The scene is a composite: only the parts of a glutamate synapse take part.',
    scale: `The steps are shown at equal length, which they are not. From the impulse to the postsynaptic current takes about ${TM.DELAY_US} µs at a fast synapse of the rat cerebellum at body temperature, of which the fusion of the vesicle takes ${TM.FUSION_US} µs after calcium enters (Sabatini and Regehr 1996). Filling a vesicle, the first step here, is far slower, and so is clearing the transmitter.`,
    phases: [
      { at: 0, name: 'The vesicle is filled', frame: top,
        text: 'The proton pump (V-ATPase) of the vesicle spends ATP to drive H⁺ into it, making the inside acid and positive. The vesicular glutamate transporter uses that gradient to load glutamate: secondary active transport. A full vesicle holds a few thousand molecules: one quantum.' },
      { at: 0.2, name: 'Calcium enters', frame: cleft,
        text: 'The action potential depolarizes the terminal and opens the voltage-gated calcium channels at the active zone. Ca²⁺ is about ten thousand times more concentrated outside than inside, so it rushes in, close to the docked vesicles.' },
      { at: 0.36, name: 'Synaptotagmin and the SNAREs fuse the vesicle', frame: cleft,
        text: `Ca²⁺ binds synaptotagmin, the calcium sensor on the vesicle. The SNARE proteins, one from the vesicle and two from the membrane, zip into a tight bundle of four helices that pulls the two membranes together until they fuse, about ${TM.FUSION_US} µs after calcium arrives. Botulinum and tetanus toxins cut SNAREs and so block release.` },
      { at: 0.5, name: 'Glutamate crosses the cleft', frame: cleft,
        text: `The transmitter spills into the cleft and crosses its ${Q.CLEFT} nm by diffusion alone, in about a microsecond. The whole synaptic delay is spent on the calcium channels and on fusion, not on the crossing.` },
      { at: 0.64, name: 'The AMPA receptor opens', frame: cleft,
        text: 'Glutamate binds the AMPA receptor, an ionotropic receptor: the receptor is itself the channel, and opens at once. Na⁺ flows in and depolarizes the membrane: an excitatory postsynaptic potential (EPSP). The GABA-A receptor beside it works the same way but passes Cl⁻, which inhibits. A metabotropic receptor, like the muscarinic one, has no pore: it signals through its G protein, more slowly and for longer.' },
      { at: 0.82, name: 'The signal is ended', frame: cleft,
        text: 'Transmission stops only when the transmitter is removed from the cleft. Glutamate is carried into nearby astrocytes and back into the terminal by transporters (not in this scene). Serotonin is taken back by its transporter, shown here blocked by an SSRI; acetylcholine is split by acetylcholinesterase, shown here blocked by donepezil. Blocking removal leaves more transmitter in the cleft for longer.' },
    ],
    tracks: [
      lit('Vesicle proton pump (V-ATPase)', hot, 0.01, 0.12),
      { kind: 'flow', name: 'Protons (H⁺)', count: 8, radius: 0.3, colors: [[1, 0.45, 0.35]], emit: [0.01, 0.1], life: 0.07, hold: 0.19, spread: 1.2, paths: [[on(pumpAt - 14, R + 22), on(pumpAt - 4, R + 9), on(pumpAt, R - 4), on(pumpAt + 20, R - 9)]] },
      lit('Vesicular glutamate transporter (VGLUT2)', hot, 0.08, 0.19),
      { kind: 'flow', name: 'Glutamate', count: 14, radius: TM.GLU, colors: [glu], emit: [0.08, 0.18], life: 0.07, hold: 0.5, spread: 2.5, paths: [[on(loaderAt + 10, R + 14), on(loaderAt, R + 5), on(loaderAt, R - 4), on(loaderAt - 60, R - 11)]] },
      lit('Voltage-gated calcium channel (Cav2.2)', blue, 0.2, 0.36),
      { kind: 'flow', name: 'Calcium ions (Ca²⁺)', count: 12, radius: TM.ION_DRAWN, colors: [[0.55, 0.8, 1]], emit: [0.21, 0.33], life: 0.09, hold: 0.48, spread: 0.8, paths: fan(3, (k) => [[at.cav + k * 3, 3, 3], [at.cav + k * 1.5, yPre - 5, 6.5], [at.cav - 3, yPre + 4, 6.5], [at.snare + 4 + k * 1.5, yPre + 9 + k, 4]]) },
      lit('Synaptotagmin-1 (calcium sensor)', blue, 0.36, 0.48), lit('SNARE complex', hot, 0.4, 0.52),
      { kind: 'flow', name: 'Glutamate', count: 26, radius: TM.GLU, colors: [glu], emit: [0.5, 0.6], life: 0.08, hold: 0.84, spread: 1.6, paths: fan(5, (k) => [[at.snare - 3, yPre - T / 2 - 0.5, 2.5], [at.snare - 6 + k * 2.5, 3, 3], [at.ampa + k * 3.2, yPost + 15.5 - Math.abs(k) * 1.2, 3.5]]) },
      lit('AMPA receptor (glutamate-gated channel)', red, 0.62, 0.84),
      { kind: 'flow', name: 'Sodium ions (Na⁺)', count: 14, radius: TM.ION_DRAWN, colors: [[1, 0.8, 0.15]], emit: [0.65, 0.8], life: 0.07, spread: 0.7, paths: fan(2, (k) => [[at.ampa + k * 7, -2, 5], [at.ampa + k * 3, yPost + 3, 5.2], [at.ampa + k * 2, yPost - 4, 4.5], [at.ampa + k * 5, yPost - 10, 4]]) },
      { kind: 'flow', name: 'Glutamate', count: 26, radius: TM.GLU, colors: [glu, [0.5, 0.8, 0.3]], emit: [0.84, 0.9], life: 0.08, spread: 2, paths: fan(4, (k) => [[at.ampa + k * 3.5, yPost + 15, 3.5], [at.ampa + k * 9, 0, 5], [at.ampa + k * 16, 2 + k, 9]]) },
      lit('Serotonin transporter (with an SSRI bound)', hot, 0.86, 0.97), lit('Acetylcholinesterase (with donepezil bound)', hot, 0.86, 0.97),
    ],
  };
}

export const scene: MicroScene = {
  key: 'synapsemol', title: 'Molecules of the synapse', view: [0.25, 0.08, 1], study: ['nervous'], build: synapsemol, motion: molecules(),
  names: ["Presynaptic membrane (drawn)", "Synaptic vesicle (membrane drawn)", "Postsynaptic membrane (drawn)", "Voltage-gated calcium channel (Cav2.2)", "SNARE complex", "Synaptotagmin-1 (calcium sensor)", "Serotonin transporter (with an SSRI bound)", "Vesicle proton pump (V-ATPase)", "Vesicular glutamate transporter (VGLUT2)", "Acetylcholinesterase (with donepezil bound)", "AMPA receptor (glutamate-gated channel)", "Nicotinic acetylcholine receptor", "GABA-A receptor (with a benzodiazepine)", "Muscarinic acetylcholine receptor (M2)", "G protein (Go)", "CaMKII (calcium–calmodulin kinase II)", "Glutamate, GABA and glycine", "Acetylcholine and the monoamines"],
  of: () => false,
  blurb: 'A chemical synapse at the scale of its molecules, from their real atomic structures (seven of the twelve are human, four rat, one mouse): the calcium channel, the SNARE complex and synaptotagmin, a vesicle\'s proton pump and glutamate transporter, the serotonin transporter with an SSRI in it, acetylcholinesterase, ionotropic and metabotropic receptors with their transmitters and drugs bound, and CaMKII, set in drawn membranes on either side of a cleft of true width, with the transmitters at true size.',
};
