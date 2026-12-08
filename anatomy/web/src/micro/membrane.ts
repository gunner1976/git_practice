import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { blob, rng, merge, V, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * A patch of cell membrane. In nanometres, then enlarged by one factor. "reference": the usual value of cell biology
 * and physiology texts (see the README for which were checked against a source).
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
  /** an actin filament, across. measured: actin microfilaments 5-7 nm (SynapseWeb (Harris lab, Univ. Texas): Relative sizes of cellular ultrastructural elements; https://synapseweb.clm.utexas.edu/8-how-small-it) */
  ACTIN: 7,
  /** depth of fluid drawn on each side */
  FLUID: 6,
};

function membrane() {
  const { U } = M, rand = rng(11), X = 20, Z = 13, hy = M.THICK / 2 - 0.4, step = Math.sqrt(M.AREA);
  const ico = (r: number) => { const g = new THREE.IcosahedronGeometry(r, 0); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; };
  const weld = (l: THREE.BufferGeometry[]) => { const g = mergeVertices(merge(l)); g.computeVertexNormals(); return g; };
  const holes: [number, number, number][] = [[-12, 0, 2.7], [1, -3, 3.7], [12, 4, 2.4], [-3, 8, 0.9]];
  const head = ico(0.38), heads: THREE.BufferGeometry[] = [], tails: THREE.BufferGeometry[] = [], chol: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) for (let x = -X + step / 2; x < X; x += step) for (let z = -Z + step / 2; z < Z; z += step) {
    const px = x + (rand() - 0.5) * 0.24, pz = z + (rand() - 0.5) * 0.24;
    if (holes.some(([hx, hz, r]) => Math.hypot(px - hx, pz - hz) < r)) continue;
    if (rand() < M.CHOLESTEROL) { chol.push(blob(0.3, 0.7, 0.2, px, s * (hy - 0.8), pz, 6), blob(0.17, 0.17, 0.17, px, s * (hy - 0.02), pz, 6)); continue; }
    heads.push(head.clone().translate(px, s * hy, pz));
    tails.push(stick(V(px - 0.16, s * (hy - 0.3), pz), V(px - 0.22, s * 0.12, pz + 0.1), 0.1, 3), stick(V(px + 0.16, s * (hy - 0.3), pz), V(px + 0.24, s * 0.12, pz - 0.1), 0.1, 3));
  }
  const chan: THREE.BufferGeometry[] = []; for (let k = 0; k < 4; k++) { const a = (k / 4) * 2 * Math.PI + 0.4; chan.push(blob(1.35, 3.4, 1.35, -12 + Math.cos(a) * 1.3, 0.2, Math.sin(a) * 1.3, 12)); }
  const pump = [blob(3.2, 3.6, 3.0, 1, -0.6, -3, 16), blob(3.4, 2.7, 3.2, 1.3, -5.2, -3, 16), blob(1.7, 1.6, 1.7, 3.2, -7.4, -2, 12), blob(1.3, 2.0, 1.3, 3.2, 3.9, -3.6, 12)];
  const gpcr: THREE.BufferGeometry[] = []; for (let k = 0; k < 7; k++) { const a = (k / 7) * 2 * Math.PI; gpcr.push(stick(V(12 + Math.cos(a) * 1.3, -2.9, 4 + Math.sin(a) * 1.3), V(12 + Math.cos(a + 0.35) * 1.25, 3.0, 4 + Math.sin(a + 0.35) * 1.25), 0.5, 8, true)); }
  const gprot = [blob(1.8, 1.5, 1.8, 11.2, -4.7, 4, 12), blob(1.7, 1.7, 1.7, 13.9, -5.3, 4.8, 12), blob(0.8, 0.8, 0.8, 14.3, -3.6, 5.9, 8)];
  const glyco: THREE.BufferGeometry[] = [stick(V(-3, -2.9, 8), V(-3, 3.4, 8), 0.5, 8, true), blob(1.3, 1.5, 1.3, -3, 4.6, 8, 12)];
  for (const [dx, dz] of [[-0.5, 0.2], [0.5, 0.3], [0, -0.5]]) for (let k = 0; k < 5; k++) glyco.push(blob(0.3, 0.3, 0.3, -3 + dx * (1 + k * 0.9), 6.2 + k * 0.62, 8 + dz * (1 + k * 0.9), 6));
  const actin = [new THREE.CylinderGeometry(M.ACTIN / 2, M.ACTIN / 2, 2 * X, 14).rotateZ(Math.PI / 2).translate(0, -hy - M.FLUID - M.ACTIN / 2 + 1, 3), blob(1.2, 2.2, 1.2, -6.5, -hy - 2.4, 3, 10), blob(1.5, 1.3, 1.5, -6.5, -hy - 0.9, 3, 10)];
  // ions, in their true numbers for the volume of fluid drawn (1 mmol/L is 0.0006 ions per cubic nm)
  const vol = 2 * X * 2 * Z * M.FLUID, count = (mm: number) => Math.round(mm * 6.022e-4 * vol);
  const blocked = (p: THREE.Vector3) => p.distanceTo(V(1.3, -5.2, -3)) < 4 || p.distanceTo(V(12.5, -4.9, 4.6)) < 3.3 || p.distanceTo(V(-3, 5.5, 8)) < 2.6 || p.distanceTo(V(3.2, 3.9, -3.6)) < 2.2 || (p.y < -hy - M.FLUID + 1.2 && Math.abs(p.z - 3) < 3.8) || p.distanceTo(V(-6.5, -hy - 1.8, 3)) < 2.4 || (Math.hypot(p.x + 12, p.z) < 1.9 && Math.abs(p.y) < 4.2);
  const scatter = (n: number, s: number, r: number) => { const g = ico(r * M.ION_DRAWN), l: THREE.BufferGeometry[] = []; let front = V(0, 0, -99); while (l.length < n) { const p = V((rand() - 0.5) * 2 * X, s * (hy + 0.7 + rand() * (M.FLUID - 0.7)), (rand() - 0.5) * 2 * Z); if (blocked(p)) continue; l.push(g.clone().translate(p.x, p.y, p.z)); if (p.z > front.z && Math.abs(p.x) < 15) front = p; } return { l, front }; };
  const nOut = count(M.NA[0]), nIn = count(M.NA[1]), kOut = count(M.K[0]), kIn = count(M.K[1]);
  const naO = scatter(nOut, 1, M.ION[0]), naI = scatter(nIn, -1, M.ION[0]), kO = scatter(kOut, 1, M.ION[1]), kI = scatter(kIn, -1, M.ION[1]);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, y * U + lift, z * U);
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
    { id: 'micro-me-channel', name: 'Potassium channel', kind: 'four subunits round a pore', cls: 'organ', color: [0.4, 0.6, 0.35], geometry: fin(merge(chan)), label: at(-12, 3.4, 1.4),
      clue: 'A protein with a narrow water-filled pore that lets one kind of ion flow down its gradient, with no energy spent. The ones that are always open set the resting potential.',
      description: 'An ion channel: a pore through the membrane that lets one kind of ion pass down its electrochemical gradient: passive (facilitated diffusion), and very fast. Potassium leak channels are open at rest; K+ flowing out through them leaves the inside negative, which is the main origin of the resting membrane potential (about −70 mV in a neuron). Other channels are gated by voltage (the action potential), by a ligand (at a synapse) or by stretch.' },
    { id: 'micro-me-pump', name: 'Sodium–potassium pump', kind: 'Na+/K+ ATPase', cls: 'organ', color: [0.7, 0.3, 0.5], geometry: fin(merge(pump)), label: at(1.3, -5.2, 0.3),
      clue: 'It spends one ATP to push three sodium ions out and bring two potassium ions in, both against their gradients. A resting cell spends much of its energy on it.',
      description: 'Primary active transport: for each ATP it splits, it moves 3 Na+ out and 2 K+ in, both uphill. It builds and keeps the gradients that everything else runs on: the resting potential, the action potential, and secondary active transport (sodium flowing back in drags glucose or amino acids with it, as in the gut and kidney). It also keeps cells from swelling. A third or more of a resting cell\'s ATP goes here.' },
    { id: 'micro-me-gpcr', name: 'G protein-coupled receptor', kind: 'seven helices', cls: 'organ', color: [0.3, 0.45, 0.7], geometry: fin(merge(gpcr)), label: at(12, 3.1, 5.4),
      clue: 'A receptor that crosses the membrane seven times. A hormone that cannot enter the cell binds it outside, and it passes the message to a relay protein inside.',
      description: 'A receptor whose chain crosses the membrane seven times. Peptide hormones and catecholamines (epinephrine, glucagon), which cannot cross the membrane, bind it on the outside; it changes shape and activates a G protein on the inside. The signal is passed on by second messengers: fast, amplified and short-lived. The opsins of the retina and the receptors for smell are of this family.' },
    { id: 'micro-me-g', name: 'G protein', kind: 'three subunits: α, β, γ', cls: 'organ', color: [0.75, 0.55, 0.2], geometry: fin(merge(gprot)), label: at(13.9, -5.3, 6.6),
      clue: 'A relay of three subunits on the inner face. Switched on by its receptor, one subunit swaps GDP for GTP, lets go, and turns on an enzyme such as adenylyl cyclase.',
      description: 'A relay on the inner face, of three subunits. When the receptor is activated, the alpha subunit swaps its GDP for GTP and separates; it then switches an enzyme on or off: adenylyl cyclase (Gs raises cAMP, Gi lowers it) or phospholipase C (Gq: IP3 and calcium). cAMP activates protein kinase A. The alpha subunit turns itself off by splitting its GTP.' },
    { id: 'micro-me-glyco', name: 'Glycoprotein', kind: 'sugar chains on the outside', cls: 'organ', color: [0.55, 0.35, 0.65], geometry: fin(merge(glyco)), label: at(-3, 8.6, 8.4),
      clue: 'A membrane protein carrying chains of sugars, always on the outer face. These are the cell\'s identity tags: blood groups are an example.',
      description: 'A membrane protein with branching chains of sugars attached, always on the outer face. With the glycolipids they form the cell\'s sugar coat (glycocalyx), used in recognition and adhesion: the ABO blood groups are differences in these sugars, and the MHC proteins that show antigens to T cells are glycoproteins.' },
    { id: 'micro-me-na', name: 'Sodium ions', kind: `${nOut} outside, ${nIn} inside · drawn ${M.ION_DRAWN}× too large`, cls: 'organ', color: [0.85, 0.75, 0.15], geometry: fin(weld([...naO.l, ...naI.l])), label: at(naO.front.x, naO.front.y, naO.front.z),
      clue: 'The ion that is more than ten times as concentrated outside the cell as inside. When channels for it open it rushes in: the upstroke of the action potential.',
      description: `The main positive ion outside cells: about ${M.NA[0]} mmol/L outside and ${M.NA[1]} inside. Both the concentration gradient and the negative voltage inside pull it inward, so when voltage-gated sodium channels open it rushes in and the cell depolarizes. The numbers drawn are true for this volume of fluid: ${nOut} outside, ${nIn} inside.` },
    { id: 'micro-me-k', name: 'Potassium ions', kind: `${kOut} outside, ${kIn} inside · drawn ${M.ION_DRAWN}× too large`, cls: 'organ', color: [0.6, 0.25, 0.75], geometry: fin(weld([...kO.l, ...kI.l])), label: at(kI.front.x, kI.front.y, kI.front.z),
      clue: 'The ion that is about thirty-five times as concentrated inside the cell as outside. Its slow leak outward is what makes the inside of the resting cell negative.',
      description: `The main positive ion inside cells: about ${M.K[1]} mmol/L inside and ${M.K[0]} outside. It leaks out through channels that are open at rest until the negative voltage it leaves behind holds it back: the resting potential lies near potassium's equilibrium (Nernst) potential, about −90 mV. Its outflow also repolarizes the cell after an action potential. Drawn: ${kOut} outside, ${kIn} inside.` },
    { id: 'micro-me-actin', name: 'Actin filament (cytoskeleton)', kind: `${nm(M.ACTIN)} across`, cls: 'organ', color: [0.6, 0.3, 0.25], geometry: fin(merge(actin)), label: at(8, -hy - M.FLUID - M.ACTIN / 2 + 1, 3 + M.ACTIN / 2),
      clue: 'The thinnest fibre of the cell\'s skeleton, running under the membrane and tied to it by linking proteins. It gives the cell its shape and holds some membrane proteins in place.',
      description: 'A microfilament: two strands of actin, the thinnest of the three fibres of the cytoskeleton (microtubules are 25 nm, intermediate filaments about 10). A mesh of it lies under the membrane, tied to membrane proteins by linkers; it shapes the cell, and restrains proteins that would otherwise drift freely in the plane of the membrane (the fluid mosaic).' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction, except the ions. The patch is ${2 * X} by ${2 * Z} nm; the bilayer is ${M.THICK} nm thick. Outside the cell is up.`,
    `Not to scale: the ions are drawn ${M.ION_DRAWN} times too large (Na+ is ${M.ION[0]} nm in radius, K+ ${M.ION[1]} nm). Their numbers are true for the ${M.FLUID} nm of fluid drawn on each side.`,
    'Not drawn: water (about 33 molecules in every cubic nanometre: 200,000 in this view), chloride and the other ions, and the proteins dissolved on both sides. The proteins are smooth blobs of about the right size, not their real shapes.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'membrane', title: 'Cell membrane', view: [0.3, 0.25, 1], build: membrane,
  names: ["Phospholipid heads", "Fatty acid tails", "Cholesterol", "Potassium channel", "Sodium–potassium pump", "G protein-coupled receptor", "G protein", "Glycoprotein", "Sodium ions", "Potassium ions", "Actin filament (cytoskeleton)"],
  of: () => false,
  blurb: 'A patch of plasma membrane: the lipid bilayer with cholesterol, a channel, the sodium pump, a receptor and its G protein, and sodium and potassium ions in their true numbers.',
};
