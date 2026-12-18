import * as THREE from 'three';
import { blob, merge, V, tube, through, type MicroPart, type MicroScene, type Motion, type Vec3, type Track } from './kit.ts';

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

/**
 * Haemoglobin taking up and giving up oxygen, as motion: a diagram of cooperative binding on the real molecule, with
 * the oxygen dissociation curve computed from the Hill equation. The molecule shown is the deoxy form throughout.
 */
const H = {
  /** the oxygen dissociation curve of normal adult blood as a Hill equation: the pressure at half saturation (mmHg) and the Hill coefficient. measured: n = 2.7 fits normal human blood between 20 and 98% saturation, with P50 about 26.8 mmHg; other sources give 26 to 28 mmHg and 2.6 to 3.0 (a review quoting the classic fit, usually credited to Severinghaus 1979, J Appl Physiol 46:599). Seen in a search-result snippet, page not opened */
  P50: 26.8, N: 2.7,
  /** how long a red cell spends in a capillary of the lung at rest, and how soon its haemoglobin is in balance with the air, seconds. measured: about 0.75 s (BioNumbers 101731, after Nunn 1993, Applied Respiratory Physiology; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=101731) and within 0.25 s (Pulmonary Physiology for Pre-Clinical Students, Virginia Tech, ch. 8; https://pressbooks.lib.vt.edu/pulmonaryphysiology/?p=41). Both seen in search-result snippets, pages not opened */
  TRANSIT_S: 0.75, LOAD_S: 0.25,
  /** the pressure of oxygen in the air sacs and in resting tissue, mmHg. reference: 100 and 40, the round figures of physiology texts */
  PO2: [100, 40] as [number, number],
  /** how far one pair of chains (alpha-1 beta-1) turns against the other when oxygen binds, degrees. reference: about 15 (Berg, Tymoczko and Stryer, Biochemistry, ch. 7, after Perutz; https://www.ncbi.nlm.nih.gov/books/NBK22596/). From memory of the text, not re-opened for this motion */
  TURN: 15,
  /** an oxygen molecule is drawn as one ball of this radius, nm; the molecule is about 0.3 long, so it is about three times too large */
  BALL_DRAWN: 0.45,
};
function oxygen(): Motion {
  const { U } = Q, sat = (p: number) => 100 * p ** H.N / (p ** H.N + H.P50 ** H.N), at = (s: number) => H.P50 * (s / (1 - s)) ** (1 / H.N);
  // the pressure of oxygen over the cycle: up in steps as the four sites fill, down again in the tissues (the points are chosen; the curve between pressure and saturation is the Hill equation)
  const on = [0.2, 0.44, 0.5, 0.56], off = [0.72, 0.77, 0.82, 0.87];
  const po2 = through([[0, 2], [0.14, 2], [0.26, at(0.25)], [0.4, at(0.25) + 2], [0.62, H.PO2[0]], [0.68, H.PO2[0]], [0.92, 2], [1, 2]]);
  const rest = Math.round(sat(H.PO2[1])), full = Math.round(sat(H.PO2[0]));
  return {
    kind: 'schematic', seconds: H.LOAD_S, shown: 22, loop: true, span: 'Loading with oxygen in a capillary of the lung', uneven: true,
    note: `A diagram of cooperative binding, drawn on the real molecule. The shape is real (human deoxyhaemoglobin, PDB 2HHB) and the movement is drawn: the molecule is shown in its deoxy form throughout, so the shift of the chains when oxygen binds is told, not shown. The oxygen molecules are balls about three times too large on drawn paths, binding in a drawn order. The graph is computed: the Hill equation with P50 = ${H.P50} mmHg and n = ${H.N}, published values for normal adult blood.`,
    scale: `The steps are shown at equal length, which they are not. A red cell spends about ${H.TRANSIT_S} s in a capillary of the lung at rest and its haemoglobin is full within about ${H.LOAD_S} s; each binding takes far less than a millisecond. The unloading in the tissues is shown in the same cycle, though it happens later, at the other end of the circulation.`,
    phases: [
      { at: 0, name: 'Deoxyhaemoglobin: the tense form', look: ['Quaternary structure: alpha chains', 'Quaternary structure: beta chains'],
        text: 'With no oxygen bound, the four chains are held tightly together by salt bridges: the tense (T) form. In it each iron sits a little out of the plane of its haem, and oxygen binds poorly.' },
      { at: 0.14, name: 'The first oxygen binds with difficulty', look: ['Quaternary structure: alpha chains', 'Quaternary structure: beta chains'],
        text: 'One O₂ binds the Fe²⁺ of one haem; the iron stays Fe²⁺ (it is oxygenated, not oxidized). Because the tense form holds oxygen weakly, the curve starts off shallow.' },
      { at: 0.3, name: 'The chains shift: the relaxed form', look: ['Quaternary structure: alpha chains', 'Quaternary structure: beta chains'],
        text: `Binding pulls the iron into the plane of the haem, and with it the histidine and the helix it hangs from. Each oxygen strains the T form further, and once two or three are bound the salt bridges between the chains break and the molecule switches as a whole (drawn here after the first, for clarity): one pair of chains turns against the other by about ${H.TURN}°: the relaxed (R) form, which binds oxygen far more tightly.` },
      { at: 0.42, name: 'The other three bind easily', look: ['Quaternary structure: alpha chains', 'Quaternary structure: beta chains'],
        text: `Each oxygen bound makes the next bind more readily: positive cooperativity, which is why the curve is S-shaped (a Hill coefficient near ${H.N}; myoglobin, with one chain, gives a plain hyperbola). In the lungs, at ${H.PO2[0]} mmHg, haemoglobin leaves about ${full}% full.` },
      { at: 0.68, name: 'In the tissues: oxygen is unloaded', look: ['Quaternary structure: alpha chains', 'Quaternary structure: beta chains'],
        text: `Where the pressure of oxygen is low, oxygen leaves, and each one lost makes the next leave more easily. CO₂, acid (the Bohr effect), warmth and 2,3-BPG all favour the tense form and shift the curve to the right, so working tissue gets more. At rest (${H.PO2[1]} mmHg) blood returns still about ${rest}% full; it is drawn here giving up all four, as it nearly does in hard-working muscle.` },
    ],
    // the four irons of the tetramer are found in the built part (the fifth, higher up, is the single chain's)
    tracks: (geometry) => {
      const g = geometry('Iron atoms'); if (!g) return [];
      const p = g.attributes.position, c: { x: number; y: number; z: number; n: number }[] = [];
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let hit = c.find((q) => Math.hypot(q.x / q.n - x, q.y / q.n - y, q.z / q.n - z) < 0.5 * U); if (!hit) { hit = { x: 0, y: 0, z: 0, n: 0 }; c.push(hit); } hit.x += x; hit.y += y; hit.z += z; hit.n++; }
      const fe = c.map((q) => [q.x / q.n, q.y / q.n, q.z / q.n] as Vec3).sort((a, b) => a[1] - b[1]).slice(0, 4).sort((a, b) => b[2] - a[2]);
      const mid: Vec3 = [0, 1, 2].map((k) => fe.reduce((s, f) => s + f[k], 0) / fe.length) as Vec3;
      const away = (f: Vec3, far: number): Vec3 => { const d = [f[0] - mid[0], f[1] - mid[1], f[2] - mid[2] + 1.2 * U], l = Math.hypot(d[0], d[1], d[2]) || 1; return [f[0] + (d[0] / l) * far * U, f[1] + (d[1] / l) * far * U, f[2] + (d[2] / l) * far * U]; };
      const red: Vec3 = [1, 0.12, 0.08], o2: Vec3 = [1, 0.3, 0.25], w = 0.8 * U;
      const tracks: Track[] = [];
      fe.forEach((f, k) => {
        tracks.push({ kind: 'flow', name: 'Oxygen (O₂)', count: 1, radius: H.BALL_DRAWN * U, colors: [o2], emit: [on[k] - 0.06, on[k] - 0.055], life: 0.06, hold: off[k], paths: [[away(f, 5), away(f, 2.2), away(f, 0.9)]] });
        tracks.push({ kind: 'flow', name: 'Oxygen (O₂)', count: 1, radius: H.BALL_DRAWN * U, colors: [o2, [0.6, 0.4, 0.9]], emit: [off[k], off[k] + 0.005], life: 0.07, paths: [[away(f, 0.9), away(f, 2.2), away(f, 5.5)]] });
        tracks.push({ kind: 'keys', part: 'Haem groups', within: [[f[0] - w, f[1] - w, f[2] - w], [f[0] + w, f[1] + w, f[2] + w]], glow: 0.9, keys: [{ at: on[k] - 0.01, color: red, tint: 0 }, { at: on[k] + 0.02, color: red, tint: 1 }, { at: off[k], color: red, tint: 1 }, { at: off[k] + 0.03, color: red, tint: 0 }] });
      });
      tracks.push({ kind: 'trace', title: 'Oxygen dissociation curve (Hill equation)', x: { label: 'pressure of oxygen', unit: 'mmHg', min: 0, max: 100 }, y: { label: 'saturation', unit: '%', min: 0, max: 100 },
        series: [{ name: 'Haemoglobin', color: '#e06a5a', xs: po2, values: po2.map(sat) }], marks: [{ y: 50, label: `half full at ${H.P50} mmHg` }], times: [{ x: H.PO2[1], label: 'tissue at rest' }] });
      return tracks;
    },
  };
}

export const scene: MicroScene = {
  key: 'protein', title: 'Protein structure: haemoglobin', view: [0.1, 0.08, 1], build: protein, motion: oxygen(),
  names: ["Primary structure", "Alpha helix", "Beta sheet", "Hydrogen bonds", "Tertiary structure (one globin chain)", "Quaternary structure: alpha chains", "Quaternary structure: beta chains", "Haem groups", "Iron atoms"],
  of: () => false,
  blurb: 'The four levels of protein structure in real proteins, at one scale: a chain of amino acids, a helix and a sheet, one folded globin chain, and the four chains of human haemoglobin with their haems, from their atomic structures.',
};
