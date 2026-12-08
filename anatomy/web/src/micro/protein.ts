import * as THREE from 'three';
import { blob, merge, V, tube, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The four levels of protein structure, from real proteins. Everything but the string of beads at the top is made from
 * atomic coordinates of the Protein Data Bank (CC0): human deoxyhaemoglobin (2HHB, X-ray, 1.74 Å) and, for the beta
 * sheet, human transthyretin (1F41, X-ray, 1.3 Å); see pipeline/molecules/protein.py, which also prints the sizes
 * below as it measures them in the coordinates. In nanometres, then enlarged by one factor.
 */
const Q = {
  /** metres of the scene per nanometre: 30 million times life size */
  U: 0.03,
  /** distance from one amino acid to the next along a stretched chain. measured: mean distance between consecutive alpha carbons 3.80 A, standard deviation 0.05 A (trans peptides; cis about 2.9 A) (Huang et al. 2011 J Struct Funct Genomics, "Statistical Measures on Residue-Level Protein Structural Properties" (PMC3134574); https://pmc.ncbi.nlm.nih.gov/articles/PMC3134574/) */
  RESIDUE: 0.38,
  /** alpha helix: residues in a turn, rise for each residue, radius to the alpha carbons. measured: 3.65, 0.151 nm and 0.229 nm in helix E of the beta chain of human haemoglobin (our measurement of the coordinates of PDB 2HHB; https://www.rcsb.org/structure/2HHB); the textbook values are 3.6, 0.15 and 0.23 */
  HELIX: [3.65, 0.151, 0.229] as [number, number, number],
  /** beta sheet: rise for each residue, and distance between neighbouring strands. measured: 0.331 nm and 0.48 nm in a four-stranded sheet of human transthyretin (our measurement of the coordinates of PDB 1F41; https://www.rcsb.org/structure/1F41) */
  SHEET: [0.331, 0.48] as [number, number],
  /** a hydrogen bond of the backbone, from oxygen to nitrogen. measured: mean 0.298 nm in the helix (15 bonds) and 0.288 nm between the strands (20 bonds) (our measurement of the coordinates of PDB 2HHB and 1F41) */
  HBOND: 0.29,
  /** one globin chain, folded. measured: 4.8 by 4.3 by 2.8 nm between atom centres, the beta chain of human haemoglobin (our measurement of the coordinates of PDB 2HHB); myoglobin is given as 4.5 by 3.5 by 2.5 */
  GLOBIN: [4.8, 4.3, 2.8] as [number, number, number],
  /** residues and helices in that chain. measured: 146 and 8 (PDB 2HHB, chain B; https://www.rcsb.org/structure/2HHB) */
  FOLD: [146, 8] as [number, number],
  /** haemoglobin, four chains. measured: 6.6 by 5.6 by 5.4 nm between atom centres (our measurement of the coordinates of PDB 2HHB); published as 6.4 by 5.5 by 5.0 */
  HB: [6.6, 5.6, 5.4] as [number, number, number],
  /** a haem group, across its ring (between opposite bridging carbons). measured: 0.69 nm; 1.6 nm with its side chains (our measurement of the coordinates of PDB 2HHB) */
  HAEM: 0.7,
};
/** the first residues of the beta chain of human haemoglobin (PDB 2HHB, chain B) */
const SEQ = ['Val', 'His', 'Leu', 'Thr', 'Pro', 'Glu', 'Glu', 'Lys', 'Ser', 'Ala', 'Val', 'Thr'];

function protein(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the protein scene needs its file of real structures');
  const { U } = Q, get = (k: string, x: number, y: number) => scan.get(k)!.clone().translate(x, y, 0);
  // 1 primary: a string of beads, the only thing here that is drawn
  const chain: THREE.BufferGeometry[] = [], c1: THREE.Vector3[] = [], yA = 8.6;
  for (let k = 0; k < SEQ.length; k++) c1.push(V((k - (SEQ.length - 1) / 2) * Q.RESIDUE * 0.94, yA + (k % 2 ? 0.07 : -0.07), 0));
  for (const p of c1) chain.push(blob(0.15, 0.15, 0.15, p.x, p.y, p.z, 10)); chain.push(tube(c1, 0.05, 5, 1));
  // 2 secondary: a real helix and a real sheet, and their hydrogen bonds
  const yB = 5.6, helix = get('helix', -1.7, yB), sheet = get('sheet', 1.5, yB), bonds = merge([get('helix_bonds', -1.7, yB), get('sheet_bonds', 1.5, yB)]);
  // 3 tertiary: the real path of one chain, with its haem
  const yC = 0.9, globin = get('globin', 0, yC);
  // 4 quaternary: the four real chains
  const yD = -5.2, alpha = get('alpha', 0, yD), beta = get('beta', 0, yD);
  const haems = merge([get('globin_haem', 0, yC), get('haems', 0, yD)]), irons = merge([get('globin_iron', 0, yC), get('irons', 0, yD)]);

  const lift = 1.2, mid = 1.6, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, (v.z + dz) * U);
  /** the point of a part nearest the viewer: for its label (call before `fin`) */
  const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let b = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i; return at(V(p.getX(b), p.getY(b), p.getZ(b))); };
  const nm = (v: number) => `${v} nm`;
  const labels = { helix: front(helix), sheet: front(sheet), bonds: front(bonds), globin: front(globin), alpha: front(alpha), beta: front(beta), haems: front(haems), irons: front(irons) };
  const parts: MicroPart[] = [
    { id: 'micro-pr-chain', name: 'Primary structure', kind: `amino acids ${nm(Q.RESIDUE)} apart · the first ${SEQ.length} of beta globin`, cls: 'organ', color: [0.6, 0.45, 0.15], geometry: fin(merge(chain)), label: at(c1[4], 0.22),
      clue: 'The order of amino acids in the chain, joined by peptide bonds and read from the amino end to the carboxyl end. It is what the gene specifies, and everything else follows from it.',
      description: 'The sequence of amino acids, joined by peptide bonds (formed by losing water; rigid and flat, because of resonance), written from the N terminus to the C terminus. It is set by the gene, and it determines how the chain will fold. One changed amino acid can matter: in sickle cell disease a valine replaces a glutamate in the beta chain of haemoglobin. The beads are the first twelve residues of the beta chain of human haemoglobin: Val-His-Leu-Thr-Pro-Glu-Glu-Lys-Ser-Ala-Val-Thr; the sixth is the glutamate that sickle cell disease changes to valine. The beads are drawn; the order is real.' },
    { id: 'micro-pr-helix', name: 'Alpha helix', kind: `${Q.HELIX[0]} residues a turn, ${nm(+(Q.HELIX[0] * Q.HELIX[1]).toFixed(2))} · from haemoglobin`, cls: 'organ', color: [0.55, 0.18, 0.22], geometry: fin(helix), label: labels.helix,
      clue: 'A right-handed coil of the backbone, held by hydrogen bonds between each residue and the one four places on, with the side chains pointing outward.',
      description: 'One of the two common kinds of secondary structure: the backbone coils in a right-handed spiral, 3.6 residues to a turn, held by hydrogen bonds between the C=O of one residue and the N–H four residues along. The side chains point outward. Proline, with no N–H to give, breaks a helix. This one is real: helix E of the beta chain of human haemoglobin, twenty residues, from the atomic structure.' },
    { id: 'micro-pr-sheet', name: 'Beta sheet', kind: `strands ${nm(Q.SHEET[1])} apart · from transthyretin`, cls: 'organ', color: [0.2, 0.32, 0.6], geometry: fin(sheet), label: labels.sheet,
      clue: 'Stretched lengths of chain lying side by side, joined to their neighbours by hydrogen bonds, with a pleat at every residue and the side chains alternately above and below.',
      description: 'The other common secondary structure: nearly straight strands lie side by side, parallel or antiparallel, joined by hydrogen bonds between the backbones of neighbouring strands. The sheet is pleated, with side chains alternating above and below. Silk is nearly all beta sheet. This one is real: four strands of human transthyretin, the blood protein that carries thyroid hormone (haemoglobin has no sheets).' },
    { id: 'micro-pr-hbond', name: 'Hydrogen bonds', kind: `${nm(Q.HBOND)} from oxygen to nitrogen`, cls: 'organ', color: [0.6, 0.55, 0.15], geometry: fin(bonds), label: labels.bonds,
      clue: 'Weak attractions between the C=O of one backbone group and the N–H of another. Individually feeble, together they hold the coils and sheets in shape; heat or extreme pH breaks them.',
      description: 'Secondary structure is held by hydrogen bonds between backbone groups only, not side chains. They are weak, so heat, acid, base or urea can break them and unfold the protein (denaturation) without cutting the chain: the primary structure survives, and some proteins refold when conditions return. Each rod joins a backbone oxygen and nitrogen that lie closer than 0.35 nm in the real structures.' },
    { id: 'micro-pr-globin', name: 'Tertiary structure (one globin chain)', kind: `${Q.GLOBIN.join(' × ')} nm · ${Q.FOLD[0]} residues, ${Q.FOLD[1]} helices`, cls: 'organ', color: [0.42, 0.26, 0.45], geometry: fin(globin), label: labels.globin,
      clue: 'The whole three-dimensional fold of one chain, held mostly by interactions between side chains: oily ones buried inside away from water, charged ones outside, and a few sulphur–sulphur bridges.',
      description: 'The three-dimensional shape of one whole chain: here eight helices folded round a haem, as in myoglobin. It is held by interactions between side chains: above all the burying of hydrophobic side chains away from water (the hydrophobic effect), with hydrogen bonds, ionic bonds (salt bridges) and, in proteins outside the cell, covalent disulphide bridges between cysteines. Chaperone proteins help chains fold. The tube follows the real backbone of the beta chain of human haemoglobin, from its atomic structure.' },
    { id: 'micro-pr-alpha', name: 'Quaternary structure: alpha chains', kind: `haemoglobin ${Q.HB.join(' × ')} nm`, cls: 'organ', color: [0.5, 0.16, 0.16], geometry: fin(alpha), label: labels.alpha,
      clue: 'The pair of subunits that the fetal and adult forms of the oxygen carrier share: two of the four that fit together to make the working protein. Because the four are in contact, oxygen binding to one makes the others bind it more readily.',
      description: 'Quaternary structure is the arrangement of several folded chains (subunits) in one protein: adult haemoglobin has two alpha and two beta chains. Because the subunits touch, a change in one is passed to the others: when one haem binds oxygen the rest bind it more easily (cooperativity), which gives the S-shaped oxygen curve. Myoglobin, a single chain, has a simple hyperbolic curve. The surfaces are those of the real chains, from the atomic structure of human deoxyhaemoglobin.' },
    { id: 'micro-pr-beta', name: 'Quaternary structure: beta chains', kind: 'the other pair', cls: 'organ', color: [0.18, 0.26, 0.5], geometry: fin(beta), label: labels.beta,
      clue: 'The second pair of subunits of the oxygen carrier. The fetus uses a different version of this pair, which holds oxygen more tightly; a single wrong amino acid in it causes sickle cell disease.',
      description: 'The beta chains bind 2,3-BPG between them, which lowers the affinity for oxygen. Fetal haemoglobin has gamma chains in their place, which bind 2,3-BPG poorly, so it takes oxygen from the mother\'s blood. Sickle cell disease is a single amino acid change in the beta chain.' },
    { id: 'micro-pr-haem', name: 'Haem groups', kind: `${nm(Q.HAEM)} across the ring · one in each chain`, cls: 'organ', color: [0.6, 0.35, 0.1], geometry: fin(haems), label: labels.haems,
      clue: 'A flat ring that is not made of amino acids, tucked into a pocket of each chain. It holds the metal atom that binds oxygen, and gives blood its colour.',
      description: 'A flat porphyrin ring, not made of amino acids: a prosthetic group. One sits in a pocket of each chain and holds an iron atom. It is what makes blood red; when red cells are broken down it is converted to bilirubin.' },
    { id: 'micro-pr-iron', name: 'Iron atoms', kind: 'one oxygen molecule each', cls: 'organ', color: [0.6, 0.6, 0.2], geometry: fin(irons), label: labels.irons,
      clue: 'One at the centre of each ring, in the 2+ state, binding one oxygen molecule reversibly. Carbon monoxide binds the same site about two hundred times more strongly.',
      description: 'An iron ion (Fe2+) at the centre of each haem binds one O2 reversibly: four per haemoglobin. Carbon monoxide competes for the same site and binds far more tightly. If the iron is oxidized to Fe3+ (methaemoglobin) it cannot carry oxygen.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction. From the top: a chain of amino acids (primary), an alpha helix and a beta sheet (secondary), one folded globin chain (tertiary), and the four chains of haemoglobin (quaternary).`,
    'Real, not drawn: the helix, the sheet, the folded chain and the four chains are made from the atomic coordinates of human haemoglobin and human transthyretin in the Protein Data Bank (entries 2HHB and 1F41). Only the string of beads at the top is a drawing.',
    'How they are shown: in the helix and sheet, a ball on each alpha carbon and a thin line along the backbone, with side chains left out; the folded chain as a tube along its backbone; the four chains as their outer surfaces; each haem atom as a ball.',
    'Twenty amino acids, differing in their side chains: nonpolar, polar, acidic, basic. A protein\'s shape is its function: an enzyme\'s active site, an antibody\'s binding site, a channel\'s pore.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'protein', title: 'Protein structure: haemoglobin', view: [0.1, 0.08, 1], build: protein,
  names: ["Primary structure", "Alpha helix", "Beta sheet", "Hydrogen bonds", "Tertiary structure (one globin chain)", "Quaternary structure: alpha chains", "Quaternary structure: beta chains", "Haem groups", "Iron atoms"],
  of: () => false,
  blurb: 'The four levels of protein structure in real proteins, at one scale: a chain of amino acids, a helix and a sheet, one folded globin chain, and the four chains of human haemoglobin with their haems, from their atomic structures.',
};
