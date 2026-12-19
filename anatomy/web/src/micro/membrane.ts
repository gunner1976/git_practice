import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { blob, rng, merge, V, stick, type MicroPart, type MicroScene, type Motion, type Vec3 } from './kit.ts';

/**
 * A patch of plasma membrane. The proteins are real: surfaces computed from human structures in the Protein Data Bank
 * (CC0) by pipeline/molecules/membrane.py: the potassium channel Kv1.3 (7SSX), the sodium-potassium pump (7E20), the
 * beta-3 adrenergic receptor with adrenaline and its G protein (9IJE), band 3 with glycophorin A and its first sugars
 * (7UZ3), and an actin filament (9QEW). The lipids and the free ions are drawn, in their measured sizes and numbers.
 * In nanometres, then enlarged by one factor. Outside the cell is up.
 */
const M = {
  /** metres of the scene per nanometre: 12 million times life size */
  U: 0.012,
  /** thickness of the bilayer, head to head. measured: phosphate-to-phosphate 42.5 A apical plasma membrane, 35.6 A basolateral, 37.5 A ER; pure POPC head-to-head 3.70 nm; textbook about 4 nm with 3 nm hydrophobic (Mitra et al. 2004 PNAS 101:4083 (PMC384699); Grote and Lyubartsev 2020 J Phys Chem B Table 4 (PMC7584372); Cell Biology by the Numbers; https://pmc.ncbi.nlm.nih.gov/articles/PMC384699). Borderline, at the top of the range. Animal: rat hepatocyte membranes (Mitra, snippet only) */
  THICK: 4.2,
  /** area of membrane taken by one lipid. measured: area per lipid POPC 0.643 nm2 at 303 K, DPPC 0.631 nm2 at 323 K, DMPC 0.599 nm2 (experiment) (Grote and Lyubartsev 2020 J Phys Chem B (PMC7584372), experimental column after Kucerka et al; https://pmc.ncbi.nlm.nih.gov/articles/PMC7584372/) */
  AREA: 0.65,
  /** share of the lipid molecules that are cholesterol. measured: about 30-40% of the lipids of a plasma membrane (BioNumbers 113404, after Lange et al. 1989, cultured human fibroblasts; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=113404) */
  CHOLESTEROL: 0.33,
  /** concentrations in mmol per litre: outside and inside. measured: Na+ 145 mM outside, 12 mM inside; K+ 4 mM outside, 155 mM inside (OpenStax Biology 2e, Table 35.1 Ion Concentration Inside and Outside Neurons; https://openstax.org/books/biology-2e/pages/35-2-how-neurons-communicate). K inside is 155 in OpenStax against 140 in the model (10% apart; 140 is the figure in other texts, seen as snippets) */
  NA: [145, 12] as [number, number], K: [4, 140] as [number, number],
  /** ionic radii. measured: K+ 1.33 A, Na+ 0.95 A (Pauling-type radii); alternatively K+ 138 pm, Na+ 102 pm (Stony Brook Neurotext: Ion Channel Permeation and Selectivity; MIT OCW 5.111 lecture notes; https://neurotext.library.stonybrook.edu/C4/C4_3/C4_3.html). Seen in search-result snippets, pages not opened */
  ION: [0.1, 0.14] as [number, number],
  /** how many times too large the ions are drawn */
  ION_DRAWN: 2.5,
  /** depth of fluid drawn on each side */
  FLUID: 6,
  /** where each real protein stands in the patch (x, z): a choice */
  PLACE_DRAWN: { channel: [-15, -6], glyco: [-7, 7], pump: [5, -7], receptor: [15, 6] } as Record<string, [number, number]>,
  /** where each protein crosses the membrane: circles (x, z, radius) from its own middle that are left free of lipid. measured: from the atoms within 1.6 nm of the mid-plane (our measurement of the coordinates of PDB 7SSX, 7UZ3, 7E20 and 9IJE) */
  HOLES: { channel: [[1.95, 1.11, 3.05], [1.15, -1.97, 3.03], [-1.93, -1.18, 3.03], [-1.13, 1.91, 3.04]], glyco: [[-5.89, 0.31, 0.91], [-2.7, 0.18, 2.59], [5.89, -0.3, 0.9], [2.7, -0.18, 2.59]], pump: [[0.51, -0.05, 2.28], [1.19, 2.35, 2.18], [1.49, -2.27, 0.59]], receptor: [[-0.35, -0.08, 1.82]] } as Record<string, [number, number, number][]>,
  /** how far each protein reaches above and below the middle of the membrane, and how wide it is there. measured: (our measurement of the coordinates of PDB 7SSX, 7UZ3, 7E20 and 9IJE) */
  REACH: { channel: [2.6, -7.8, 3.2, 5.0], glyco: [3.8, -3.4, 5.6, 6.3], pump: [6.7, -9.9, 3.5, 5.1], receptor: [2.9, -8.2, 1.7, 5.3] } as Record<string, [number, number, number, number]>,
  /** the actin filament: rise from one subunit to the next, turn between them (degrees), and width. measured: 2.75 nm, 166.6 degrees and 7.8 nm across its atoms in human beta-actin (our measurement of the coordinates of PDB 9QEW; https://www.rcsb.org/structure/9QEW) */
  ACTIN_HELIX: [2.75, 166.6, 7.8] as [number, number, number],
  /** a cholesterol molecule, end to end. measured: 1.6 nm, as bound to band 3 in a human red cell membrane (our measurement of the coordinates of PDB 7UZ3; https://www.rcsb.org/structure/7UZ3) */
  CHOLESTEROL_LONG: 1.6,
};

function membrane(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the membrane scene needs its file of real structures');
  const { U } = M, rand = rng(11), X = 24, Z = 15, hy = M.THICK / 2 - 0.4, step = Math.sqrt(M.AREA);
  const ico = (r: number) => { const g = new THREE.IcosahedronGeometry(r, 0); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; };
  const weld = (l: THREE.BufferGeometry[]) => { const g = mergeVertices(merge(l)); g.computeVertexNormals(); return g; };
  const holes: [number, number, number][] = Object.keys(M.PLACE_DRAWN).flatMap((k) => M.HOLES[k].map(([x, z, r]) => [M.PLACE_DRAWN[k][0] + x, M.PLACE_DRAWN[k][1] + z, r + 0.35] as [number, number, number]));
  const put = (k: string, where: string) => scan.get(k)!.clone().translate(M.PLACE_DRAWN[where][0], 0, M.PLACE_DRAWN[where][1]);
  const head = ico(0.38), heads: THREE.BufferGeometry[] = [], tails: THREE.BufferGeometry[] = [], chol: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) for (let x = -X + step / 2; x < X; x += step) for (let z = -Z + step / 2; z < Z; z += step) {
    const px = x + (rand() - 0.5) * 0.24, pz = z + (rand() - 0.5) * 0.24;
    if (holes.some(([hx, hz, r]) => Math.hypot(px - hx, pz - hz) < r)) continue;
    if (rand() < M.CHOLESTEROL) { chol.push(blob(0.3, M.CHOLESTEROL_LONG / 2 - 0.1, 0.2, px, s * (hy - M.CHOLESTEROL_LONG / 2 + 0.1), pz, 6), blob(0.17, 0.17, 0.17, px, s * (hy - 0.02), pz, 6)); continue; }
    heads.push(head.clone().translate(px, s * hy, pz));
    tails.push(stick(V(px - 0.16, s * (hy - 0.3), pz), V(px - 0.22, s * 0.12, pz + 0.1), 0.1, 3), stick(V(px + 0.16, s * (hy - 0.3), pz), V(px + 0.24, s * 0.12, pz - 0.1), 0.1, 3));
  }
  // the real proteins, each where it is placed
  const chan = put('channel', 'channel'), pump = put('pump', 'pump'), gpcr = merge([put('receptor', 'receptor'), put('hormone', 'receptor')]), gprot = put('gprotein', 'receptor'), glyco = put('glyco', 'glyco');
  chol.push(put('chol_bound', 'glyco'));
  const actinY = -hy - M.FLUID - M.ACTIN_HELIX[2] / 2 - 2.6, actinZ = 2, actin = scan.get('actin')!.clone().translate(0, actinY, actinZ);
  const boundK = put('channel_k', 'channel').toNonIndexed(); boundK.deleteAttribute('normal');
  // ions, in their true numbers for the volume of fluid drawn (1 mmol/L is 0.0006 ions per cubic nm)
  const vol = 2 * X * 2 * Z * M.FLUID, count = (mm: number) => Math.round(mm * 6.022e-4 * vol);
  const blocked = (p: THREE.Vector3) => Object.keys(M.PLACE_DRAWN).some((k) => { const [top, bottom, rt, rb] = M.REACH[k], d = Math.hypot(p.x - M.PLACE_DRAWN[k][0], p.z - M.PLACE_DRAWN[k][1]); return p.y > 0 ? d < rt + 0.5 && p.y < top + 0.5 : d < rb + 0.5 && p.y > bottom - 0.5; }) || (Math.abs(p.y - actinY) < M.ACTIN_HELIX[2] / 2 + 0.5 && Math.abs(p.z - actinZ) < M.ACTIN_HELIX[2] / 2 + 0.5);
  const scatter = (n: number, s: number, r: number) => { const g = ico(r * M.ION_DRAWN), l: THREE.BufferGeometry[] = []; let front = V(0, 0, -99); while (l.length < n) { const p = V((rand() - 0.5) * 2 * X, s * (hy + 0.7 + rand() * (M.FLUID - 0.7)), (rand() - 0.5) * 2 * Z); if (blocked(p)) continue; l.push(g.clone().translate(p.x, p.y, p.z)); if (p.z > front.z && Math.abs(p.x) < 15) front = p; } return { l, front }; };
  const nOut = count(M.NA[0]), nIn = count(M.NA[1]), kOut = count(M.K[0]), kIn = count(M.K[1]);
  const naO = scatter(nOut, 1, M.ION[0]), naI = scatter(nIn, -1, M.ION[0]), kO = scatter(kOut, 1, M.ION[1]), kI = scatter(kIn, -1, M.ION[1]);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, y * U + lift, z * U);
  /** the point of a part nearest the viewer: for its label (before `fin`) */
  const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let b = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i; return at(p.getX(b), p.getY(b), p.getZ(b)); };
  const lab = { chan: front(chan), pump: front(pump), gpcr: front(gpcr), gprot: front(gprot), glyco: front(glyco), actin: front(actin) };
  const nm = (v: number) => `${v} nm`;
  const parts: MicroPart[] = [
    { id: 'micro-me-head', name: 'Phospholipid heads', kind: 'hydrophilic · phosphate', cls: 'organ', color: [0.3, 0.5, 0.75], geometry: fin(weld(heads)), label: at(-16, hy + 0.3, Z - 0.5),
      clue: 'The charged, water-loving end of each membrane lipid: these line both faces of the membrane, against the water on each side.',
      description: 'Each phospholipid has a head with a charged phosphate group, which mixes with water (hydrophilic), on a glycerol backbone. The heads face the water on both sides. A molecule with a water-loving and a water-fearing end is amphipathic, and in water such molecules assemble into a bilayer by themselves.' },
    { id: 'micro-me-tail', name: 'Fatty acid tails', kind: `hydrophobic core · bilayer ${nm(M.THICK)}`, cls: 'organ', color: [0.75, 0.62, 0.25], geometry: fin(merge(tails)), label: at(-17.5, 0.2, Z - 0.3),
      clue: 'The oily middle of the membrane: two hydrocarbon chains from each lipid, hidden from the water. Small uncharged molecules cross here freely; ions cannot.',
      description: 'Two fatty acid chains on each phospholipid, hidden from water in the middle of the bilayer. This oily core is the barrier: small nonpolar molecules (O2, CO2, steroids) dissolve in it and cross freely, water crosses slowly, and ions and large polar molecules (glucose) cannot cross without a protein. Unsaturated tails (with kinked double bonds) pack loosely and make the membrane more fluid; saturated ones pack tightly.' },
    { id: 'micro-me-chol', name: 'Cholesterol', kind: `${Math.round(M.CHOLESTEROL * 100)}% of the lipid molecules`, cls: 'organ', color: [0.8, 0.4, 0.2], geometry: fin(merge(chol)), label: at(-14, hy - 0.6, Z - 0.5),
      clue: 'A rigid ringed lipid wedged between the others. It evens out the fluidity of the membrane, stiffening it when warm and keeping it from setting solid when cold.',
      description: 'A rigid molecule of four rings tucked between the phospholipids, its small polar OH group by the heads. It buffers fluidity: at body temperature it restrains the tails and makes the membrane less fluid and less leaky; in the cold it keeps them from packing into a gel. It is also the starting material of the steroid hormones, bile acids and vitamin D.' },
    { id: 'micro-me-channel', name: 'Potassium channel', kind: 'four subunits round a pore · human Kv1.3', cls: 'organ', color: [0.25, 0.45, 0.22], geometry: fin(chan), label: lab.chan,
      clue: 'A protein with a narrow water-filled pore that lets one kind of ion flow down its gradient, with no energy spent. The ones that are always open set the resting potential.',
      description: 'An ion channel: a pore through the membrane that lets one kind of ion pass down its electrochemical gradient: passive (facilitated diffusion), and very fast. Potassium leak channels are open at rest; K+ flowing out through them leaves the inside negative, which is the main origin of the resting membrane potential (about −70 mV in a neuron). Other channels are gated by voltage (the action potential), by a ligand (at a synapse) or by stretch. Shown is a real one: the human voltage-gated potassium channel Kv1.3, from its atomic structure, with three potassium ions caught in the narrowest part of its pore (the selectivity filter).' },
    { id: 'micro-me-pump', name: 'Sodium–potassium pump', kind: 'Na+/K+ ATPase', cls: 'organ', color: [0.7, 0.3, 0.5], geometry: fin(pump), label: lab.pump,
      clue: 'It spends one ATP to push three Na+ out and bring two K+ in, both against their gradients. A resting cell spends much of its energy on it.',
      description: 'Primary active transport: for each ATP it splits, it moves 3 Na+ out and 2 K+ in, both uphill. It builds and keeps the gradients that everything else runs on: the resting potential, the action potential, and secondary active transport (sodium flowing back in drags glucose or amino acids with it, as in the gut and kidney). It also keeps cells from swelling. A third or more of a resting cell\'s ATP goes here. Shown is the real human pump, from its atomic structure, in the state that holds potassium.' },
    { id: 'micro-me-gpcr', name: 'G protein-coupled receptor', kind: 'seven helices · with adrenaline bound', cls: 'organ', color: [0.2, 0.32, 0.6], geometry: fin(gpcr), label: lab.gpcr,
      clue: 'It crosses the membrane seven times. A hormone that cannot enter the cell binds it on the outside, and it passes the message to a relay on the inner face.',
      description: 'A receptor whose chain crosses the membrane seven times. Peptide hormones and catecholamines (epinephrine, glucagon), which cannot cross the membrane, bind it on the outside; it changes shape and activates a G protein on the inside. The signal is passed on by second messengers: fast, amplified and short-lived. The opsins of the retina and the receptors for smell are of this family. Shown is a real one: the human beta-3 adrenergic receptor, with a molecule of adrenaline (epinephrine) bound in its pocket.' },
    { id: 'micro-me-g', name: 'G protein', kind: 'three subunits: α, β, γ', cls: 'organ', color: [0.75, 0.55, 0.2], geometry: fin(gprot), label: lab.gprot,
      clue: 'A relay of three subunits on the inner face. Switched on by its receptor, one subunit swaps GDP for GTP, lets go, and turns on an enzyme such as adenylyl cyclase.',
      description: 'A relay on the inner face, of three subunits. When the receptor is activated, the alpha subunit swaps its GDP for GTP and separates; it then switches an enzyme on or off: adenylyl cyclase (Gs raises cAMP, Gi lowers it) or phospholipase C (Gq: IP3 and calcium). cAMP activates protein kinase A. The alpha subunit turns itself off by splitting its GTP. Shown is a real Gs protein as it sits docked on its receptor (its three chains are from cattle and rat, nearly identical to the human ones).' },
    { id: 'micro-me-glyco', name: 'Glycoprotein', kind: 'sugar chains on the outside', cls: 'organ', color: [0.55, 0.35, 0.65], geometry: fin(glyco), label: lab.glyco,
      clue: 'A membrane protein carrying chains of sugars, always on the outer face. These are the cell\'s identity tags: blood groups are an example.',
      description: 'A membrane protein with branching chains of sugars attached, always on the outer face. With the glycolipids they form the cell\'s sugar coat (glycocalyx), used in recognition and adhesion: the ABO blood groups are differences in these sugars, and the MHC proteins that show antigens to T cells are glycoproteins. Shown is a real one, from human red cells: band 3, which exchanges chloride for bicarbonate, with glycophorin A, which carries the MN blood group. Only the first few sugars of the chain could be seen in the structure; they are the small balls on top.' },
    { id: 'micro-me-na', name: 'Sodium ions', kind: `${nOut} outside, ${nIn} inside · drawn ${M.ION_DRAWN}× too large`, cls: 'organ', color: [0.85, 0.75, 0.15], geometry: fin(weld([...naO.l, ...naI.l])), label: at(naO.front.x, naO.front.y, naO.front.z),
      clue: 'The ion that is more than ten times as concentrated outside the cell as inside. When channels for it open it rushes in: the upstroke of the action potential.',
      description: `The main positive ion outside cells: about ${M.NA[0]} mmol/L outside and ${M.NA[1]} inside. Both the concentration gradient and the negative voltage inside pull it inward, so when voltage-gated sodium channels open it rushes in and the cell depolarizes. The numbers drawn are true for this volume of fluid: ${nOut} outside, ${nIn} inside.` },
    { id: 'micro-me-k', name: 'Potassium ions', kind: `${kOut} outside, ${kIn} inside · drawn ${M.ION_DRAWN}× too large`, cls: 'organ', color: [0.6, 0.25, 0.75], geometry: fin(weld([...kO.l, ...kI.l, boundK])), label: at(kI.front.x, kI.front.y, kI.front.z),
      clue: 'The ion that is about thirty-five times as concentrated inside the cell as outside. Its slow leak outward is what makes the inside of the resting cell negative.',
      description: `The main positive ion inside cells: about ${M.K[1]} mmol/L inside and ${M.K[0]} outside. It leaks out through channels that are open at rest until the negative voltage it leaves behind holds it back: the resting potential lies near potassium's equilibrium (Nernst) potential, about −90 mV. Its outflow also repolarizes the cell after an action potential. Drawn: ${kOut} outside, ${kIn} inside.` },
    { id: 'micro-me-actin', name: 'Actin filament (cytoskeleton)', kind: `${nm(M.ACTIN_HELIX[2])} across`, cls: 'organ', color: [0.5, 0.22, 0.18], geometry: fin(actin), label: lab.actin,
      clue: 'The thinnest fibre of the cell\'s skeleton, running under the membrane and tied to it by linking proteins. It gives the cell its shape and holds some membrane proteins in place.',
      description: 'A microfilament: two strands of actin, the thinnest of the three fibres of the cytoskeleton (microtubules are 25 nm, intermediate filaments about 10). A mesh of it lies under the membrane, tied to membrane proteins by linkers; it shapes the cell, and restrains proteins that would otherwise drift freely in the plane of the membrane (the fluid mosaic). Shown is a real filament of human actin: the five subunits of the structure, continued along their own helix (each subunit 2.75 nm on and turned 167 degrees).' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction, except the ions. The patch is ${2 * X} by ${2 * Z} nm; the bilayer is ${M.THICK} nm thick. Outside the cell is up.`,
    `Not to scale: the ions are drawn ${M.ION_DRAWN} times too large (Na+ is ${M.ION[0]} nm in radius, K+ ${M.ION[1]} nm). Their numbers are true for the ${M.FLUID} nm of fluid drawn on each side.`,
    'Not drawn: water (about 33 molecules in every cubic nanometre: nearly 600,000 in the fluid drawn on the two sides), chloride and the other ions, and the proteins dissolved on both sides.',
    'Real, not drawn: every protein here is the surface of a structure from the Protein Data Bank (the channel, the pump, the receptor with adrenaline and its G protein, band 3 with glycophorin, and actin), and the cholesterol molecules beside band 3 were found there in a real red cell membrane. Drawn: the lipids, the rest of the cholesterol, and the free ions. Where each protein stands in the patch is a choice.',
  ];
  return { parts, facts };
}

/**
 * The cycle of the sodium-potassium pump, as motion: a diagram of the order of events (the Post-Albers cycle), drawn on
 * the real pump. The pump's shape is one real structure and does not change here; the ions are balls on drawn paths.
 */
const P = {
  /** ions carried by one pump in a second. measured: rate of transport of the Na+/K+ ATPase 450 a second, in mammals (BioNumbers 103161, after Gennis 1989, Biomembranes, and Stein 1990, Channels, Carriers and Pumps; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=103161). The entry gives no temperature and asks for a better reference; a measured turnover of the purified kidney enzyme is about 48 (pig) and 43 (rabbit) cycles a second, i.e. about 215 to 240 ions a second, about half this figure (Lüpfert, Grell, Pintschovius, Apell, Cornelius and Clarke 2001, Biophys J 81:2069; https://pmc.ncbi.nlm.nih.gov/articles/PMC1301680/; abstract read; the temperature of the turnover is not stated there, its kinetic experiments are at 24 C) */
  IONS_PER_S: 450,
  /** ions carried in one cycle: three sodium out, two potassium in, for one ATP. reference: the stoichiometry of every text (OpenStax Biology 2e, 5.3 Active Transport; https://openstax.org/books/biology-2e/pages/5-3-active-transport) */
  PER_CYCLE: [3, 2] as [number, number],
  /** one cycle, seconds: our arithmetic, ions in a cycle over ions in a second */
  get CYCLE_S() { return (this.PER_CYCLE[0] + this.PER_CYCLE[1]) / this.IONS_PER_S; },
  /** how many times too large the moving ions are drawn, against sodium's radius */
  BALL_DRAWN: 6,
};
function pumpCycle(): Motion {
  const [px, pz] = M.PLACE_DRAWN.pump, r = M.ION[0] * P.BALL_DRAWN;
  /** the binding sites, in the middle of the membrane inside the pump; its mouth on the inner face and on the outer face (drawn: the structure shown is closed) */
  const site = (k: number): Vec3 => [px + 0.5 + (k - 1) * 0.5, -0.3, pz + 0.3], inner = (k: number): Vec3 => [px + 4.6 + k * 0.5, -3.2 - k * 0.4, pz + 3.6], outer = (k: number): Vec3 => [px - 0.4 + k * 0.6, 7.6, pz + 1.2];
  const inside = (k: number): Vec3 => [px + 9 + k * 2.2, -6.5 - (k % 2) * 3, pz + 7 + k * 1.5], outside = (k: number): Vec3 => [px - 5 + k * 4.5, 10.5 + (k % 2) * 1.6, pz + 5 + k];
  const na: Vec3 = [1, 0.85, 0.15], kc: Vec3 = [0.8, 0.4, 1], warm: Vec3 = [1, 0.55, 0.15];
  const atp: Vec3[] = [[px + 15, -12, pz + 9], [px + 7, -8, pz + 6], [px + 3.4, -6.2, pz + 4.6]];
  const view: [Vec3, Vec3] = [[px - 8, -11, pz - 3], [px + 13, 11, pz + 8]];
  const ms = (P.CYCLE_S * 1000).toFixed(0);
  return {
    kind: 'schematic', seconds: P.CYCLE_S, shown: 24, loop: true, span: 'One cycle of the pump', uneven: true,
    units: { per: M.U, origin: [0, 1.2, 0] },
    note: `A diagram of the order of events in one cycle of the sodium–potassium pump, drawn on the real structure. The shape of the pump is real (PDB 7E20) and the movement is drawn: the pump is one fixed structure, so its opening to one side and then the other is not shown, only told. The ions are balls ${P.BALL_DRAWN} times too large on drawn paths, and ATP, ADP and phosphate are plain balls. The numbers three, two and one are the pump's real stoichiometry.`,
    scale: `The six steps are shown at equal length; how long each takes in life is not given here. The whole cycle takes about ${ms} ms, from a published rate of ${P.IONS_PER_S} ions a second for mammalian pumps (no temperature is given with it; the purified kidney enzyme has been measured at about 45 cycles a second, about half as fast, and pumps in a living cell usually run below their maximum).`,
    phases: [
      { at: 0, name: 'Three sodium ions bind inside', frame: view,
        text: 'The pump begins open to the cytoplasm (the form called E1), where its binding sites hold Na⁺ tightly. Three Na⁺ bind, although sodium is scarce inside the cell: the sites have a high affinity for it in this form.' },
      { at: 0.17, name: 'ATP phosphorylates the pump', frame: view,
        text: 'With the sodium in place the pump splits one ATP and keeps the phosphate, bonded to an aspartate of its own chain; ADP leaves. This is primary active transport: the energy comes directly from ATP. The pump closes over the ions.' },
      { at: 0.34, name: 'Sodium is released outside', frame: view,
        text: 'Phosphorylation changes the pump\'s shape (to the form E2-P): it opens to the outside, and its sites now hold Na⁺ weakly. The three Na⁺ leave, against a gradient of more than ten to one.' },
      { at: 0.5, name: 'Two potassium ions bind outside', frame: view,
        text: 'In this form the sites hold K⁺ tightly instead. Two K⁺ bind from the fluid outside, where potassium is scarce.' },
      { at: 0.66, name: 'The phosphate leaves', frame: view,
        text: 'The binding of K⁺ makes the pump shed its phosphate. Without it the pump returns to its first shape, closing over the potassium and then opening to the cytoplasm again. Digoxin and ouabain block the pump by binding it from outside in the phosphorylated form.' },
      { at: 0.83, name: 'Potassium is released inside', frame: view,
        text: 'Open to the inside again, the sites hold K⁺ weakly, and the two K⁺ leave into the cytoplasm; ATP binding speeds this. Net for one ATP: three positive charges out and two in, so the pump is electrogenic and adds a few millivolts to the resting potential. Its main work is the gradients themselves.' },
    ],
    tracks: [
      { kind: 'flow', name: 'Sodium ions (Na⁺)', count: 3, radius: r, colors: [na], emit: [0.02, 0.1], life: 0.08, hold: 0.36, paths: [0, 1, 2].map((k) => [inside(k), inner(k), site(k)]) },
      { kind: 'flow', name: 'ATP, then ADP', count: 1, radius: 0.7, colors: [[0.3, 1, 0.45]], emit: [0.18, 0.19], life: 0.07, hold: 0.28, paths: [atp] },
      { kind: 'flow', name: 'ATP, then ADP', count: 1, radius: 0.6, colors: [[0.3, 1, 0.45], [0.2, 0.55, 0.3]], emit: [0.28, 0.285], life: 0.07, paths: [[...atp].reverse()] },
      { kind: 'keys', part: 'Sodium–potassium pump', glow: 0.5, keys: [{ at: 0.24, color: warm, tint: 0 }, { at: 0.3, color: warm, tint: 0.55 }, { at: 0.68, color: warm, tint: 0.55 }, { at: 0.76, color: warm, tint: 0 }] },
      { kind: 'flow', name: 'Sodium ions (Na⁺)', count: 3, radius: r, colors: [na], emit: [0.36, 0.42], life: 0.09, paths: [0, 1, 2].map((k) => [site(k), outer(k), outside(k)]) },
      { kind: 'flow', name: 'Potassium ions (K⁺)', count: 2, radius: r * 1.3, colors: [kc], emit: [0.52, 0.58], life: 0.08, hold: 0.85, paths: [0, 2].map((k) => [outside(k + 0.5), outer(k), site(k)]) },
      { kind: 'flow', name: 'Phosphate', count: 1, radius: 0.45, colors: [[1, 0.6, 0.2]], emit: [0.7, 0.705], life: 0.09, paths: [[[px + 3, -5.4, pz + 4.4], [px + 8, -9, pz + 7], [px + 13, -13, pz + 9]]] },
      { kind: 'flow', name: 'Potassium ions (K⁺)', count: 2, radius: r * 1.3, colors: [kc], emit: [0.85, 0.9], life: 0.09, paths: [0, 2].map((k) => [site(k), inner(k), inside(k + 0.5)]) },
    ],
  };
}

export const scene: MicroScene = {
  key: 'membrane', title: 'Cell membrane', view: [0.3, 0.25, 1], build: membrane, motion: pumpCycle(),
  names: ["Phospholipid heads", "Fatty acid tails", "Cholesterol", "Potassium channel", "Sodium–potassium pump", "G protein-coupled receptor", "G protein", "Glycoprotein", "Sodium ions", "Potassium ions", "Actin filament (cytoskeleton)"],
  of: () => false,
  blurb: 'A patch of plasma membrane with real proteins in it (human, but for a G protein from cattle and rat), from their atomic structures: a potassium channel, the sodium pump, an adrenaline receptor and its G protein, a glycoprotein and actin, in a lipid bilayer with cholesterol and with sodium and potassium ions in their true numbers.',
};
