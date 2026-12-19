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
  /** the oxygen dissociation curve of normal adult blood as a Hill equation: the pressure at half saturation (mmHg) and the Hill coefficient. measured: "S(HbO2) = (PO2/P50)^n / (1 + (PO2/P50)^n). Here n = nH, the Hill coefficient, is approximately 2.7 for normal human blood; P50 is the value of PO2 at which Hb is 50 percent saturated by O2", with the standard P50 of the fit put at 26.8 mmHg (Dash, Korman and Bassingthwaighte 2016, Eur J Appl Physiol 116:97, equations 6 and 9 and Table 1; https://pmc.ncbi.nlm.nih.gov/articles/PMC4699875/). The same paper notes that with nH fixed at 2.7 the equation is inaccurate below 30 % and above 98 % saturation */
  P50: 26.8, N: 2.7,
  /** the standard conditions that P50 belongs to: pH inside the red cell, PCO2 (mmHg), 2,3-BPG inside the red cell (mmol/L) and temperature (°C). measured: pH(rbc) 7.24 (which is the plasma pH of 7.4 by pH(rbc) = 0.795 pH(pl) + 1.357), PCO2 40 mmHg, [DPG] 4.65 mM, 37 °C (Dash et al. 2016, Table 1, as above) */
  STD: { pH: 7.24, CO2: 40, DPG: 4.65, T: 37 },
  /** how P50 moves with each of them, one at a time: the polynomials fitted to the measurements, in the paper's own order (pH, PCO2, 2,3-BPG, temperature). measured: P50,dpH = P50,S − 25.535 (pH − pHs) + 10.646 (pH − pHs)² − 1.764 (pH − pHs)³; P50,dCO2 = P50,S + 1.273e−1 (PCO2 − PCO2,s) + 1.083e−4 (PCO2 − PCO2,s)²; P50,dDPG = P50,S + 795.63 ([DPG] − [DPG]s) − 19660.89 ([DPG] − [DPG]s)² with [DPG] in molar; P50,dT = P50,S + 1.435 (T − Ts) + 4.163e−2 (T − Ts)² + 6.86e−4 (T − Ts)³; and the four are combined by multiplying the normalized shifts, P50 = P50,S (P50,dH/P50,S)(P50,dCO2/P50,S)(P50,dDPG/P50,S)(P50,dT/P50,S) (Dash et al. 2016, equations 9a–9d and 10, as above) */
  SHIFT: { pH: [-25.535, 10.646, -1.764] as [number, number, number], CO2: [1.273e-1, 1.083e-4] as [number, number], DPG: [795.63, -19660.89] as [number, number], T: [1.435, 4.163e-2, 6.86e-4] as [number, number, number] },
  /** what hard-working muscle does to the blood around it, against arterial blood: temperature, PCO2 and plasma pH. measured: "arterio-venous (AV) temperature increases of 1 °C or so, PCO2 increases of nearly 10 mmHg, and pH decreases of about 0.1 pH unit, all combine to push the HbO2 dissociation curve to the right" in heart and skeletal muscle during exercise (Dash et al. 2016, after von Restorff et al. 1977, as above) */
  WORK: { dT: 1, dCO2: 10, dpH: -0.1 },
  /** the P50 of blood that is mostly fetal haemoglobin, and of an adult, mmHg. measured: cord blood of extremely preterm infants (70-90 % HbF) has a P50 of 18.3 ± 1.9 mmHg; in preterm infants later in life it had risen to 25.1 ± 2.7, "similar to an adult value of 26-27 mmHg" (Lakshminrusimha, Manja, Mathew and Suresh 2015, J Perinatol 35:8, quoting Emond et al. and De Halleux et al.; https://pmc.ncbi.nlm.nih.gov/articles/PMC4281291/) */
  P50_FETAL: 18.3, P50_FETAL_SD: 1.9,
  /** how much more tightly carbon monoxide binds haemoglobin than oxygen does. measured: "CO has an affinity for hemoglobin 200 to 250 times greater than oxygen" (Walker et al. 2015, Crit Care 19:351; https://pmc.ncbi.nlm.nih.gov/articles/PMC4624587/); another review gives 230 to 270 times and says CO "shifts the oxygen-hemoglobin dissociation curve to the left, inhibiting oxygen dissociation in the low-oxygen region" (Kinoshita et al. 2020, Toxicol Rep 7:169; https://pmc.ncbi.nlm.nih.gov/articles/PMC6992844/) */
  CO_AFFINITY: [200, 250] as [number, number],
  /** how long a red cell spends in a capillary of the lung at rest, and how soon its haemoglobin is in balance with the air, seconds. measured: about 0.75 s (BioNumbers 101731, after Nunn 1993, Applied Respiratory Physiology; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=101731) and within 0.25 s (Pulmonary Physiology for Pre-Clinical Students, Virginia Tech, ch. 8; https://pressbooks.lib.vt.edu/pulmonaryphysiology/?p=41). Both seen in search-result snippets, pages not opened */
  TRANSIT_S: 0.75, LOAD_S: 0.25,
  /** the pressure of oxygen in the air sacs and in resting tissue, mmHg. reference: 100 and 40, the round figures of physiology texts */
  PO2: [100, 40] as [number, number],
  /** how far one pair of chains (alpha-1 beta-1) turns against the other when oxygen binds, degrees. reference: about 15 (Berg, Tymoczko and Stryer, Biochemistry, ch. 7, after Perutz; https://www.ncbi.nlm.nih.gov/books/NBK22596/). From memory of the text, not re-opened for this motion */
  TURN: 15,
  /** an oxygen molecule is drawn as one ball of this radius, nm; the molecule is about 0.3 long, so it is about three times too large */
  BALL_DRAWN: 0.45,
  /** oxygen carried in blood, mL O2 per dL: CaO2 = 1.31 × Hb × SaO2 + 0.003 × PaO2. measured: "the oxygen-carrying capacity of hemoglobin (1.31 mL O₂/g)" as used in the content equation, and "the solubility of oxygen in plasma (0.003 mL O₂/dL/mmHg)"; "Most oxygen is carried by hemoglobin, with less than 2% dissolved in the plasma" (Ghan and Chatterjee, Oxygen Physiology, OpenAnesthesia, updated 2024; https://www.openanesthesia.org/o2_delivery_vs-_pao2/). The same page gives 1.39 mL/g as hemoglobin's theoretical maximum; 1.31 is the figure it puts in the equation */
  O2_PER_G: 1.31, O2_SOLUBILITY: 0.003,
  /** the haemoglobin of the two bloods compared, g/dL. Drawn: 15, inside normal and above the WHO cutoffs (13 in men, 12 in non-pregnant women, as the Blood scene gives them), and 8, a moderate-to-severe anaemia */
  HB_DRAWN: 15, HB_ANAEMIA_DRAWN: 8,
  /** how much 2,3-BPG rises in a chronic anaemia. measured: "an elevation in 2,3-DPG levels is expected during anaemic states", "a rise of around 50 % was seen in cases of end-stage renal disease" (anaemic patients on haemodialysis), and a normal concentration "similar to that of Hb (4–5 mmol/l)" (Jaafar, Kourie, El-Mallah and Obeid 2025, 2,3-Diphosphoglycerate: the forgotten metabolic regulator of oxygen affinity, Br J Nutr 134:803; https://pmc.ncbi.nlm.nih.gov/articles/PMC12795640/); "Increased concentration of 2,3-DPG is commonly seen as a physiological adaptation in chronic anemia" (OpenAnesthesia, as above). That 50 % is applied here to Dash's standard 4.65 mmol/L: an example, not a measurement of every anaemia (the same review says the rise differs between kinds, smaller in aplastic anaemia) */
  BPG_RISE_ANAEMIA: 0.5,
  /** a second way to size the same shift, as a check on the first: "a change of 430 mμmoles of 2,3-DPG/ml of red blood corpuscles (RBC) resulting in a change of the P50 of 1 mm Hg", linear "throughout a wide range" (Oski, Gottlieb, Miller and Delivoria-Papadopoulos 1970, J Clin Invest 49:400; https://pmc.ncbi.nlm.nih.gov/articles/PMC322482/). nmol per mL of red cells, per mmHg; mmol/L of red cells is µmol/mL, so 1 mmol/L is 1000 of these */
  BPG_PER_MMHG_OSKI: 430,
};
/**
 * Where the curve sits, for conditions that differ from the standard ones: Dash, Korman and Bassingthwaighte's
 * equation of state for P50 (equations 9a-9d and 10 of the paper, constants in H.SHIFT above). Each variable's own
 * polynomial is worked out with the other three held at their standard values, and the four normalized shifts are
 * multiplied, as the paper requires when several change at once. pH is the pH inside the red cell and 2,3-BPG its
 * concentration there (given here in mmol/L and converted to the molar units the polynomial is fitted in).
 */
function p50At(o: { pH?: number; CO2?: number; DPG?: number; T?: number }): number {
  const s = H.STD, P = H.P50, d = (v: number | undefined, std: number) => (v ?? std) - std;
  const h = d(o.pH, s.pH), c = d(o.CO2, s.CO2), g = d(o.DPG, s.DPG) / 1000, t = d(o.T, s.T);
  const pH = P + H.SHIFT.pH[0] * h + H.SHIFT.pH[1] * h ** 2 + H.SHIFT.pH[2] * h ** 3;
  const co2 = P + H.SHIFT.CO2[0] * c + H.SHIFT.CO2[1] * c ** 2;
  const dpg = P + H.SHIFT.DPG[0] * g + H.SHIFT.DPG[1] * g ** 2;
  const temp = P + H.SHIFT.T[0] * t + H.SHIFT.T[1] * t ** 2 + H.SHIFT.T[2] * t ** 3;
  return P * (pH / P) * (co2 / P) * (dpg / P) * (temp / P);
}
/** the saturation (%) at a pressure of oxygen (mmHg), for a curve with this P50: the Hill equation */
const satAt = (p: number, p50: number) => 100 * p ** H.N / (p ** H.N + p50 ** H.N);

function oxygen(): Motion {
  const { U } = Q, sat = (p: number) => satAt(p, H.P50), at = (s: number) => H.P50 * (s / (1 - s)) ** (1 / H.N);
  // the same curve for working muscle (warmer, more CO2, more acid) and for blood that is mostly fetal haemoglobin
  const work = p50At({ T: H.STD.T + H.WORK.dT, CO2: H.STD.CO2 + H.WORK.dCO2, pH: H.STD.pH + 0.795 * H.WORK.dpH });
  const fmt = (v: number) => v.toFixed(1);
  // the pressure of oxygen over the cycle: up in steps as the four sites fill, down again in the tissues (the points are chosen; the curve between pressure and saturation is the Hill equation)
  const on = [0.2, 0.44, 0.5, 0.56], off = [0.72, 0.77, 0.82, 0.87];
  const po2 = through([[0, 2], [0.14, 2], [0.26, at(0.25)], [0.4, at(0.25) + 2], [0.62, H.PO2[0]], [0.68, H.PO2[0]], [0.92, 2], [1, 2]]);
  const rest = Math.round(sat(H.PO2[1])), full = Math.round(sat(H.PO2[0]));
  // anaemia: the same curve of saturation, less haemoglobin to fill, and in a chronic anaemia more 2,3-BPG (H.BPG_RISE_ANAEMIA)
  const dpgAn = H.STD.DPG * (1 + H.BPG_RISE_ANAEMIA), p50An = p50At({ DPG: dpgAn }), p50Oski = H.P50 + ((dpgAn - H.STD.DPG) * 1000) / H.BPG_PER_MMHG_OSKI;
  const content = (p: number, hb: number, p50 = H.P50) => H.O2_PER_G * hb * satAt(p, p50) / 100 + H.O2_SOLUBILITY * p;
  const [pa, pv] = H.PO2, giveUp = (hb: number, p50 = H.P50) => content(pa, hb, p50) - content(pv, hb, p50);
  return {
    kind: 'schematic', seconds: H.LOAD_S, shown: 22, loop: true, span: 'Loading with oxygen in a capillary of the lung', uneven: true,
    note: `A diagram of cooperative binding, drawn on the real molecule. The shape is real (human deoxyhaemoglobin, PDB 2HHB) and the movement is drawn: the molecule is shown in its deoxy form throughout, so the shift of the chains when oxygen binds is told, not shown. The oxygen molecules are balls about three times too large on drawn paths, binding in a drawn order. The graph is computed: the Hill equation with P50 = ${H.P50} mmHg and n = ${H.N}, published values for normal adult blood, and the two shifted curves from the same paper's equation of state for P50 (working muscle: warmer, more CO₂, more acid; fetal blood: its measured P50). Each curve carries a dot that follows the pressure of oxygen over the cycle, so at any moment the three dots compare the three bloods at the same pressure.`,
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
      { at: 0.84, name: 'What shifts the curve, right and left', look: ['Quaternary structure: beta chains', 'Haem groups'],
        text: `The whole curve slides. To the right — oxygen given up more readily, P50 higher — by more CO₂, more H⁺ (the Bohr effect), warmth and 2,3-BPG, which the beta chains bind between them: all the marks of working tissue, so the muscle that needs oxygen is the muscle that gets it. Put the measured exercise changes into the published equation for P50 (1 °C warmer, ${H.WORK.dCO2} mmHg more CO₂, ${Math.abs(H.WORK.dpH)} of a pH unit more acid) and P50 moves from ${H.P50} to ${fmt(work)} mmHg: the orange curve. To the left — oxygen held more tightly — by the opposite of each, and by two things worth knowing: fetal haemoglobin, whose gamma chains bind 2,3-BPG poorly, so cord blood has a P50 near ${H.P50_FETAL} mmHg (the blue curve) and can take oxygen from the mother's blood across the placenta; and carbon monoxide, which binds ${H.CO_AFFINITY[0]} to ${H.CO_AFFINITY[1]} times more tightly than oxygen, so it both fills the sites and holds the remaining oxygen on, shifting the curve left exactly where the tissue needs it released. That is why carbon monoxide poisoning starves the tissues while the measured PO₂, and a standard pulse oximeter, look normal. Stored blood loses 2,3-BPG, which shifts it left in the same way; myoglobin, with one chain and no cooperativity, is further left still, which is how it takes oxygen from the blood at the muscle.` },
      { at: 0.93, name: 'Anaemia: less oxygen, the same saturation', look: ['Quaternary structure: beta chains', 'Haem groups'],
        text: `In anaemia each haemoglobin still fills as fully at the same pressure (the saturation reads normal: about ${full} % at ${pa} mmHg), but there is less of it. Oxygen content, ${H.O2_PER_G} × Hb × saturation + ${H.O2_SOLUBILITY} × PO₂ (the lower graph, computed), falls with the haemoglobin: about ${content(pa, H.HB_DRAWN).toFixed(1)} mL per dL of arterial blood at ${H.HB_DRAWN} g/dL, ${content(pa, H.HB_ANAEMIA_DRAWN).toFixed(1)} at ${H.HB_ANAEMIA_DRAWN}. The PaO₂ is normal too: it measures dissolved oxygen, not what haemoglobin holds. In a chronic anaemia the red cells make more 2,3-BPG, which moves the curve right so that more of what is carried is given up: with half as much again (an example: a rise of about 50 % is reported), the published equation puts P50 at ${p50An.toFixed(1)} mmHg, and the blood gives up ${giveUp(H.HB_ANAEMIA_DRAWN, p50An).toFixed(1)} instead of ${giveUp(H.HB_ANAEMIA_DRAWN).toFixed(1)} mL per dL between ${pa} and ${pv} mmHg (against ${giveUp(H.HB_DRAWN).toFixed(1)} with normal haemoglobin). The rest is made up by a higher cardiac output and by the tissues taking more of what arrives, so the venous PO₂ falls below the 40 mmHg used here (a higher extraction). Polycythaemia is the opposite: more content at the same saturation.` },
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
        series: [
          { name: 'Haemoglobin', color: '#e06a5a', xs: po2, values: po2.map(sat) },
          { name: `In working muscle (right: P50 ${fmt(work)})`, color: '#f0a05a', xs: po2, values: po2.map((p) => satAt(p, work)) },
          { name: `Fetal blood (left: P50 ${fmt(H.P50_FETAL)})`, color: '#7aa6e0', xs: po2, values: po2.map((p) => satAt(p, H.P50_FETAL)) },
        ],
        marks: [{ y: 50, label: `half full at ${H.P50} mmHg` }], times: [{ x: H.PO2[1], label: 'tissue at rest' }] });
      tracks.push({ kind: 'trace', title: 'Oxygen content: anaemia (computed)', x: { label: 'pressure of oxygen', unit: 'mmHg', min: 0, max: 100 }, y: { label: 'content', unit: 'mL O₂/dL', min: 0, max: 22 },
        series: [
          { name: `Haemoglobin ${H.HB_DRAWN} g/dL`, color: '#e06a5a', xs: po2, values: po2.map((p) => content(p, H.HB_DRAWN)) },
          { name: `Anaemia, ${H.HB_ANAEMIA_DRAWN} g/dL`, color: '#c9a0a0', xs: po2, values: po2.map((p) => content(p, H.HB_ANAEMIA_DRAWN)) },
          { name: `Anaemia, 2,3-BPG up (P50 ${fmt(p50An)})`, color: '#b58cff', xs: po2, values: po2.map((p) => content(p, H.HB_ANAEMIA_DRAWN, p50An)) },
        ],
        times: [{ x: H.PO2[1], label: 'tissue at rest' }] });
      tracks.push({ kind: 'readout', items: [
        { label: 'P50, normal adult blood', unit: 'mmHg', text: String(H.P50) },
        { label: 'P50 in working muscle (computed)', unit: 'mmHg', text: fmt(work) },
        { label: 'P50 of cord blood (mostly HbF)', unit: 'mmHg', text: `${H.P50_FETAL} ± ${H.P50_FETAL_SD}` },
        { label: 'Hill coefficient', unit: '', text: String(H.N) },
        { label: 'Carbon monoxide binds more tightly than O₂ by', unit: '×', text: `${H.CO_AFFINITY[0]}–${H.CO_AFFINITY[1]}` },
        { label: `Arterial O₂ content, Hb ${H.HB_DRAWN} / ${H.HB_ANAEMIA_DRAWN} g/dL`, unit: 'mL/dL', text: `${content(pa, H.HB_DRAWN).toFixed(1)} / ${content(pa, H.HB_ANAEMIA_DRAWN).toFixed(1)}`, wide: true },
        { label: `Saturation at ${pa} mmHg, normal and anaemic alike`, unit: '%', text: fmt(sat(pa)), wide: true },
        { label: 'P50 in chronic anaemia, 2,3-BPG up 50 % (Dash; by Oski\'s relation)', unit: 'mmHg', text: `${fmt(p50An)} (${fmt(p50Oski)})`, wide: true },
        { label: `O₂ given up, ${pa} to ${pv} mmHg: normal / anaemia / anaemia + BPG`, unit: 'mL/dL', text: `${giveUp(H.HB_DRAWN).toFixed(1)} / ${giveUp(H.HB_ANAEMIA_DRAWN).toFixed(1)} / ${giveUp(H.HB_ANAEMIA_DRAWN, p50An).toFixed(1)}`, wide: true },
      ], note: `Anaemia, computed: oxygen content is ${H.O2_PER_G} mL per g of haemoglobin times the saturation, plus ${H.O2_SOLUBILITY} mL/dL per mmHg dissolved (OpenAnesthesia); the haemoglobins ${H.HB_DRAWN} and ${H.HB_ANAEMIA_DRAWN} g/dL are drawn examples; the 2,3-BPG of a chronic anaemia is taken 50 % above Dash's standard ${H.STD.DPG} mmol/L (the rise reported in the anaemia of renal failure: Jaafar et al. 2025), and P50 is worked out from it by Dash's equation (${fmt(p50An)} mmHg). Oski et al. (1970) measured a steeper relation, 1 mmHg of P50 for each 0.43 mmol/L of 2,3-BPG in the red cells, which would give ${fmt(p50Oski)}: how far the curve moves is uncertain, its direction is not. P50 in working muscle is computed from the published equation of state (Dash et al. 2016) for 1 °C warmer, 10 mmHg more CO₂ and 0.1 of a pH unit more acid than arterial blood: ${fmt(work)} mmHg against ${H.P50}. The other numbers are measured ones from the sources listed with the sizes.` });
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
