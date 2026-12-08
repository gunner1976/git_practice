import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The four levels of protein structure, ending in haemoglobin. In nanometres, then enlarged by one factor.
 * "reference": the usual value of biochemistry texts (see MEASUREMENTS.md for which were checked against a source).
 */
const Q = {
  /** metres of the scene per nanometre: 14 million times life size */
  U: 0.014,
  /** distance from one amino acid to the next along a stretched chain. measured: mean distance between consecutive alpha carbons 3.80 A, standard deviation 0.05 A (trans peptides; cis about 2.9 A) (Huang et al. 2011 J Struct Funct Genomics, "Statistical Measures on Residue-Level Protein Structural Properties" (PMC3694722); https://pmc.ncbi.nlm.nih.gov/articles/PMC3694722/) */
  RESIDUE: 0.38,
  /** alpha helix: residues in a turn, rise for each residue, radius. measured: 3.6 residues a turn, rise 1.5 A a residue, pitch 5.4 A; radius 2.3 A (to the alpha carbons) (SWISS-MODEL course "Secondary structure and backbone conformation"; Wikipedia "Alpha helix" (fallback); PMC5453303 and PMC10620413 for the radius; https://swissmodel.expasy.org/course/text/chapter1.htm ; https://en.wikipedia.org/wiki/Alpha_helix ; https://pmc.ncbi.nlm.nih.gov/articles/PMC5453303/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC10620413/) */
  HELIX: [3.6, 0.15, 0.23] as [number, number, number],
  /** beta sheet: rise for each residue, and distance between neighbouring strands. measured: 3.5 A between adjacent residues along a strand (7 A for the two-residue repeat); neighbouring hydrogen-bonded strands about 4.8 A apart ("roughly 5 A" in Wikipedia) (SWISS-MODEL course chapter 1; Gonzaga CHEM 440 "beta strands and beta sheets"; PMC13614187 (typical interstrand distance ~4.8 A); Wikipedia "Beta sheet" (fallback); https://swissmodel.expasy.org/course/text/chapter1.htm ; https://web02.gonzaga.edu/faculty/cronk/CHEM440pub/beta.html ; https://pmc.ncbi.nlm.nih.gov/articles/PMC13614187/ ; https://en.wikipedia.org/wiki/Beta_sheet). A Pearson tutorial giving 3.5 A antiparallel and about 3.2 A parallel was seen in a search snippet only */
  SHEET: [0.34, 0.48] as [number, number],
  /** one globin chain, folded. measured: 45 x 35 x 25 A (sperm whale myoglobin); 4.5 x 3.5 x 2.5 nm (Urnes 1965 J Gen Physiol, "The Crystal-Solution Problem of Sperm Whale Myoglobin" (PMC2195474, citing Kendrew); PMC8831746; Berg, Biochemistry 8e section 2.4 (search snippet); https://pmc.ncbi.nlm.nih.gov/articles/PMC2195474/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC8831746/). The Berg textbook sentence ("overall dimensions are 45 x 35 x 25 A") was seen in a search snippet only; the publisher site and NCBI Bookshelf could not be fetched */
  GLOBIN: [4.5, 3.5, 2.5] as [number, number, number],
  /** haemoglobin, four chains. measured: 64 x 55 x 50 A ("Open junctions in the endothelium of the postcapillary venules of the diaphragm", J Cell Biol 1978 (PMC2110216), quoting the X-ray dimensions; https://pmc.ncbi.nlm.nih.gov/articles/PMC2110216/) */
  HB: [6.5, 5.5, 5] as [number, number, number],
  /** a haem group, across. measured: a bare porphyrin ring holding a metal atom is about 1.1 nm across by scanning tunnelling microscopy; that is the ring haem is built on, not haem itself, and was seen in a search result only (self-assembly of Ni(II) porphine on Ag/Si(111), STM study; https://www.researchgate.net/publication/231082849) */
  HAEM: 1,
};

function protein() {
  const { U } = Q, rand = rng(163), [perTurn, rise, hr] = Q.HELIX;
  const bead = (p: THREE.Vector3, r = 0.16) => blob(r, r, r, p.x, p.y, p.z, 8);
  // 1 primary: a chain of amino acids, zigzag
  const chain: THREE.BufferGeometry[] = [], c1: THREE.Vector3[] = []; for (let k = 0; k < 16; k++) c1.push(V(-13 + (k % 2) * 0.16, 3 - k * Q.RESIDUE * 0.92, (k % 2) * 0.1));
  for (const p of c1) chain.push(bead(p)); chain.push(tube(c1, 0.05, 5, 1));
  // 2 secondary: an alpha helix and its hydrogen bonds, and a sheet of three strands
  const helix: THREE.BufferGeometry[] = [], hb: THREE.BufferGeometry[] = [], hp: THREE.Vector3[] = [], hx = -9.6;
  for (let k = 0; k < 30; k++) { const a = (k / perTurn) * 2 * Math.PI; hp.push(V(hx + Math.cos(a) * hr, 2.3 - k * rise, Math.sin(a) * hr)); }
  helix.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hp), 180, 0.07, 6, false)); for (const p of hp) helix.push(bead(p, 0.11));
  for (let k = 0; k + 4 < hp.length; k++) hb.push(stick(hp[k], hp[k + 4], 0.022, 4));
  const sheet: THREE.BufferGeometry[] = [], sx = -6.6;
  for (let j = 0; j < 3; j++) { const pts: THREE.Vector3[] = []; for (let k = 0; k < 13; k++) pts.push(V(sx + j * Q.SHEET[1], 2.2 - k * Q.SHEET[0], (k % 2 ? 0.09 : -0.09))); sheet.push(tube(pts, 0.06, 5, 1)); for (const p of pts) sheet.push(bead(p, 0.1)); if (j) for (let k = 1; k < 13; k += 2) hb.push(stick(V(sx + (j - 1) * Q.SHEET[1], 2.2 - k * Q.SHEET[0], 0.09), V(sx + j * Q.SHEET[1], 2.2 - k * Q.SHEET[0], 0.09), 0.022, 4)); }
  // 3 tertiary: one globin chain, eight helices folded round a haem
  const [gx, gy, gz] = Q.GLOBIN, gc = V(-1.4, 0.2, 0), globin: THREE.BufferGeometry[] = [], haem: THREE.BufferGeometry[] = [], ends: THREE.Vector3[] = [];
  // the globin fold: two layers of helices crossing each other (A, E, F in front; B, G, H behind), C and D short, joined in order A to H
  const rods: [number, number, number, number, number, number][] = [[-1.8, 1.0, 0.65, 0.2, 1.4, 0.65], [-0.4, 1.2, -0.65, -1.5, -1.2, -0.65], [-1.7, -1.4, -0.3, -1.9, -0.9, 0.3], [-1.95, -0.6, 0.45, -1.75, -0.2, 0.65], [-1.5, -0.1, 0.65, 1.2, 0.5, 0.65], [1.6, -0.7, 0.65, -0.6, -1.2, 0.65], [-0.2, -1.4, -0.65, 0.8, 1.3, -0.65], [1.9, 1.0, -0.65, 0.9, -1.3, -0.65]];
  void gx; void gy; void gz;
  for (const [x0, y0, z0, x1, y1, z1] of rods) { const a = V(gc.x + x0, gc.y + y0, gc.z + z0), b = V(gc.x + x1, gc.y + y1, gc.z + z1); globin.push(stick(a, b, 0.36, 10, true)); ends.push(a, b); }
  for (let k = 1; k + 1 < ends.length; k += 2) globin.push(tube([ends[k], ends[k].clone().lerp(ends[k + 1], 0.5).add(V(0, 0, 0.1)), ends[k + 1]], 0.07, 5, 3));
  const disc = (p: THREE.Vector3, tilt: number) => new THREE.CylinderGeometry(Q.HAEM / 2, Q.HAEM / 2, 0.12, 14).rotateX(Math.PI / 2 + tilt).translate(p.x, p.y, p.z);
  haem.push(disc(gc.clone().add(V(0.5, -0.3, 1.0)), 0));
  // 4 quaternary: haemoglobin, two alpha and two beta chains, a haem in each
  const hc = V(6.6, 0, 0), [qx, qy, qz] = Q.HB, alpha: THREE.BufferGeometry[] = [], beta: THREE.BufferGeometry[] = [], iron: THREE.BufferGeometry[] = [];
  for (const [sxx, syy, isA] of [[-1, 1, 1], [1, -1, 1], [1, 1, 0], [-1, -1, 0]] as [number, number, number][]) {
    const p = hc.clone().add(V(sxx * qx * 0.235, syy * qy * 0.235, sxx * syy * qz * 0.1)); (isA ? alpha : beta).push(blob(qx * 0.27, qy * 0.27, qz * 0.3, p.x, p.y, p.z, 16));
    const h = p.clone().add(V(sxx * 0.5, syy * 0.3, qz * 0.3 - 0.02)); haem.push(disc(h, 0)); iron.push(blob(0.12, 0.12, 0.12, h.x, h.y, h.z + 0.08, 8));
  }
  iron.push(blob(0.12, 0.12, 0.12, gc.x + 0.5, gc.y - 0.3, gc.z + 1.09, 8));
  void rand;

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(2.2, 0, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3((v.x + 2.2) * U, v.y * U + lift, (v.z + dz) * U);
  const nm = (v: number) => `${v} nm`;
  const parts: MicroPart[] = [
    { id: 'micro-pr-chain', name: 'Primary structure', kind: `amino acids ${nm(Q.RESIDUE)} apart`, cls: 'organ', color: [0.6, 0.45, 0.15], geometry: fin(merge(chain)), label: at(c1[4], 0.22),
      clue: 'The order of amino acids in the chain, joined by peptide bonds and read from the amino end to the carboxyl end. It is what the gene specifies, and everything else follows from it.',
      description: 'The sequence of amino acids, joined by peptide bonds (formed by losing water; rigid and flat, because of resonance), written from the N terminus to the C terminus. It is set by the gene, and it determines how the chain will fold. One changed amino acid can matter: in sickle cell disease a valine replaces a glutamate in the beta chain of haemoglobin.' },
    { id: 'micro-pr-helix', name: 'Alpha helix', kind: `${perTurn} residues a turn, ${nm(+(perTurn * rise).toFixed(2))}`, cls: 'organ', color: [0.55, 0.18, 0.22], geometry: fin(merge(helix)), label: at(hp[9], 0.12),
      clue: 'A right-handed coil of the backbone, held by hydrogen bonds between each residue and the one four places on, with the side chains pointing outward.',
      description: 'One of the two common kinds of secondary structure: the backbone coils in a right-handed spiral, 3.6 residues to a turn, held by hydrogen bonds between the C=O of one residue and the N–H four residues along. The side chains point outward. Proline, with no N–H to give, breaks a helix.' },
    { id: 'micro-pr-sheet', name: 'Beta sheet', kind: `strands ${nm(Q.SHEET[1])} apart`, cls: 'organ', color: [0.2, 0.32, 0.6], geometry: fin(merge(sheet)), label: at(V(sx + Q.SHEET[1], 2.2 - 4 * Q.SHEET[0], 0.1)),
      clue: 'Stretched lengths of chain lying side by side, joined to their neighbours by hydrogen bonds, with a pleat at every residue and the side chains alternately above and below.',
      description: 'The other common secondary structure: nearly straight strands lie side by side, parallel or antiparallel, joined by hydrogen bonds between the backbones of neighbouring strands. The sheet is pleated, with side chains alternating above and below. Silk is nearly all beta sheet.' },
    { id: 'micro-pr-hbond', name: 'Hydrogen bonds', kind: 'between backbone groups', cls: 'organ', color: [0.6, 0.55, 0.15], geometry: fin(merge(hb)), label: at(hp[14].clone().lerp(hp[18], 0.5), 0.05),
      clue: 'Weak attractions between the C=O of one backbone group and the N–H of another. Individually feeble, together they hold the coils and sheets in shape; heat or extreme pH breaks them.',
      description: 'Secondary structure is held by hydrogen bonds between backbone groups only, not side chains. They are weak, so heat, acid, base or urea can break them and unfold the protein (denaturation) without cutting the chain: the primary structure survives, and some proteins refold when conditions return.' },
    { id: 'micro-pr-globin', name: 'Tertiary structure (one globin chain)', kind: `${Q.GLOBIN.join(' × ')} nm`, cls: 'organ', color: [0.42, 0.26, 0.45], geometry: fin(merge(globin)), label: at(gc.clone().add(V(-0.8, 1.2, 1.03))),
      clue: 'The whole three-dimensional fold of one chain, held mostly by interactions between side chains: oily ones buried inside away from water, charged ones outside, and a few sulphur–sulphur bridges.',
      description: 'The three-dimensional shape of one whole chain: here eight helices folded round a haem, as in myoglobin. It is held by interactions between side chains: above all the burying of hydrophobic side chains away from water (the hydrophobic effect), with hydrogen bonds, ionic bonds (salt bridges) and, in proteins outside the cell, covalent disulphide bridges between cysteines. Chaperone proteins help chains fold.' },
    { id: 'micro-pr-alpha', name: 'Quaternary structure: alpha chains', kind: `haemoglobin ${Q.HB.join(' × ')} nm`, cls: 'organ', color: [0.5, 0.16, 0.16], geometry: fin(merge(alpha)), label: at(hc.clone().add(V(-qx * 0.3, qy * 0.42, qz * 0.2))),
      clue: 'The pair of subunits that the fetal and adult forms of the oxygen carrier share: two of the four that fit together to make the working protein. Because the four are in contact, oxygen binding to one makes the others bind it more readily.',
      description: 'Quaternary structure is the arrangement of several folded chains (subunits) in one protein: adult haemoglobin has two alpha and two beta chains. Because the subunits touch, a change in one is passed to the others: when one haem binds oxygen the rest bind it more easily (cooperativity), which gives the S-shaped oxygen curve. Myoglobin, a single chain, has a simple hyperbolic curve.' },
    { id: 'micro-pr-beta', name: 'Quaternary structure: beta chains', kind: 'the other pair', cls: 'organ', color: [0.18, 0.26, 0.5], geometry: fin(merge(beta)), label: at(hc.clone().add(V(qx * 0.3, qy * 0.42, qz * 0.2))),
      clue: 'The second pair of subunits of the oxygen carrier. The fetus uses a different version of this pair, which holds oxygen more tightly; a single wrong amino acid in it causes sickle cell disease.',
      description: 'The beta chains bind 2,3-BPG between them, which lowers the affinity for oxygen. Fetal haemoglobin has gamma chains in their place, which bind 2,3-BPG poorly, so it takes oxygen from the mother\'s blood. Sickle cell disease is a single amino acid change in the beta chain.' },
    { id: 'micro-pr-haem', name: 'Haem groups', kind: `${nm(Q.HAEM)} across · one in each chain`, cls: 'organ', color: [0.6, 0.35, 0.1], geometry: fin(merge(haem)), label: at(gc.clone().add(V(0.82, -0.3, 1.07))),
      clue: 'A flat ring that is not made of amino acids, tucked into a pocket of each chain. It holds the metal atom that binds oxygen, and gives blood its colour.',
      description: 'A flat porphyrin ring, not made of amino acids: a prosthetic group. One sits in a pocket of each chain and holds an iron atom. It is what makes blood red; when red cells are broken down it is converted to bilirubin.' },
    { id: 'micro-pr-iron', name: 'Iron atoms', kind: 'one oxygen molecule each', cls: 'organ', color: [0.6, 0.6, 0.2], geometry: fin(merge(iron)), label: at(gc.clone().add(V(0.5, -0.3, 1.22))),
      clue: 'One at the centre of each ring, in the 2+ state, binding one oxygen molecule reversibly. Carbon monoxide binds the same site about two hundred times more strongly.',
      description: 'An iron ion (Fe2+) at the centre of each haem binds one O2 reversibly: four per haemoglobin. Carbon monoxide competes for the same site and binds far more tightly. If the iron is oxidized to Fe3+ (methaemoglobin) it cannot carry oxygen.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction. Left to right: a chain of amino acids (primary), an alpha helix and a beta sheet (secondary), one folded globin chain (tertiary), and the four chains of haemoglobin (quaternary).`,
    'Simplified: each amino acid is a bead on the backbone and its side chain is not drawn; in the folded chain each helix is a rod; in haemoglobin each chain is a smooth lump.',
    'Twenty amino acids, differing in their side chains: nonpolar, polar, acidic, basic. A protein\'s shape is its function: an enzyme\'s active site, an antibody\'s binding site, a channel\'s pore.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'protein', title: 'Protein structure: haemoglobin', view: [0.15, 0.15, 1], build: protein,
  names: ["Primary structure", "Alpha helix", "Beta sheet", "Hydrogen bonds", "Tertiary structure (one globin chain)", "Quaternary structure: alpha chains", "Quaternary structure: beta chains", "Haem groups", "Iron atoms"],
  of: () => false,
  blurb: 'The four levels of protein structure at one scale: a chain of amino acids, a helix and a sheet, one folded globin chain, and the four chains of haemoglobin with their haems.',
};
