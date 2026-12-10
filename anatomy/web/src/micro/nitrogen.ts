import * as THREE from 'three';
import { pathway, type PathSpec, type MicroScene } from './kit.ts';

/**
 * What becomes of an amino acid's nitrogen: transamination, deamination and the urea cycle. The molecules are real:
 * their atoms are placed from the coordinates of the wwPDB Chemical Component Dictionary (CC0), which copies them from
 * experimental structures in the Protein Data Bank (pipeline/molecules/nitrogen.py, which takes the atoms from
 * small.py and only turns each molecule, so that a keto acid and its amino acid, and the four forms of the carrier of
 * the cycle, lie the same way round; the entries are listed in pipeline/molecules/small-nitrogen.json). In
 * nanometres, then enlarged by one factor. Where the molecules stand, and the arrows, are a diagram. It replaces the
 * drawn scene nitrogen.ts and keeps its parts, their ids and their text.
 */
const A = {
  /** metres of the scene per nanometre: 65 million times life size */
  U: 0.065,
  /** a carbon-carbon single bond as it is in these molecules. measured: mean 0.152 nm over the 36 such bonds of the ten molecules that have one; the means of the molecules run from 0.144 to 0.153 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  BOND: 0.152,
  /** urea, across its two nitrogens and along the line of its carbon and oxygen. measured: 0.23 by 0.20 nm between atom centres (urea as found in PDB entry 1BV3; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  UREA: [0.23, 0.2] as [number, number],
  /** argininosuccinate, the largest molecule here, along its longest direction and across. measured: 1.29 by 0.38 nm between atom centres (argininosuccinate as found in PDB entry 9GGJ; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  ARGININOSUCCINATE: [1.29, 0.38] as [number, number],
};

const spec: PathSpec = {
  U: A.U, prefix: 'micro-ni',
  mols: [
    { key: 'amino', name: 'Amino acid', kind: 'here alanine · amino group, carboxyl group, side chain', color: [0.55, 0.4, 0.2], at: [-0.95, 4.2],
      clue: 'The starting fuel here: a central carbon carrying an acid group, a side chain, and the nitrogen that has to be removed before the rest can be burned.',
      description: 'A central (alpha) carbon carrying an amino group, a carboxyl group and a side chain. The one shown is alanine, whose side chain is a single methyl group. Twenty kinds make proteins; nine are essential (they must be eaten). The body has no store of amino acids: those not needed for protein are broken down, and the first step is to remove the nitrogen.' },
    { key: 'keto', name: 'Alpha-keto acid (carbon skeleton)', kind: 'here pyruvate · what is left without the nitrogen', color: [0.5, 0.3, 0.2], at: [-0.95, 3.2],
      clue: 'What remains once the nitrogen has gone: the rest of the molecule, which is burned in the citric acid cycle, or made into glucose, or into ketone bodies.',
      description: 'The carbon skeleton left after the amino group is removed. The one shown is pyruvate, the skeleton of alanine: it differs from alanine only at the central carbon, which carries an oxygen where alanine carries its amino group. Depending on the amino acid it becomes pyruvate or an intermediate of the citric acid cycle (glucogenic: it can be made into glucose) or acetyl-CoA (ketogenic). Leucine and lysine are purely ketogenic. In starvation, muscle protein supplies skeletons for making glucose.' },
    { key: 'akg', name: 'Alpha-ketoglutarate', kind: 'five carbons · takes the amino group', color: [0.3, 0.5, 0.6], at: [0.95, 4.2],
      clue: 'The five-carbon acid from the citric acid cycle that accepts the amino group from almost any amino acid.',
      description: 'An intermediate of the citric acid cycle that accepts amino groups: the usual partner in transamination. The enzymes (aminotransferases, such as ALT and AST, which leak into the blood when the liver is damaged) need pyridoxal phosphate, made from vitamin B6.' },
    { key: 'glu', name: 'Glutamate', kind: 'five carbons and the amino group', color: [0.3, 0.55, 0.35], at: [0.95, 3.2],
      clue: 'The amino acid that collects the nitrogen of all the others, then gives it up as ammonium in the liver.',
      description: 'Alpha-ketoglutarate with the amino group added. Glutamate collects nitrogen from the other amino acids, and in liver mitochondria glutamate dehydrogenase removes it as ammonium (oxidative deamination), giving back alpha-ketoglutarate. From other tissues nitrogen travels to the liver as glutamine, and from muscle as alanine.' },
    { key: 'ammonium', name: 'Ammonium', kind: 'free nitrogen · toxic', color: [0.6, 0.25, 0.55], at: [1.25, 2.2],
      clue: 'Free nitrogen, poisonous to the brain, which the liver must turn into something harmless at once. It rises in the blood when the liver fails.',
      description: 'Free ammonia (NH3; at body pH nearly all NH4+). It is toxic, above all to the brain, so the liver converts it to urea at once. When the liver fails, or an enzyme of the cycle is missing, ammonia rises in the blood and causes confusion and coma. It is shown as its nitrogen atom alone: its four hydrogens, like every hydrogen here, are left out.' },
    { key: 'cp', name: 'Carbamoyl phosphate', kind: 'one carbon, one nitrogen, a phosphate', color: [0.42, 0.5, 0.22], at: [1.25, 1.35],
      clue: 'Ammonium joined to carbon dioxide at the cost of two ATP, in the mitochondrion: the committed, rate-limiting step that brings the first nitrogen into the cycle.',
      description: 'Made in liver mitochondria from ammonium and CO2 (as bicarbonate), using two ATP, by carbamoyl phosphate synthetase I: the rate-limiting step of the urea cycle, switched on by N-acetylglutamate. It brings in the first of urea\'s two nitrogens, and its carbon. Its phosphate is the phosphorus atom with four oxygens around it.' },
    { key: 'orn', name: 'Ornithine', kind: 'five carbons, two nitrogens', color: [0.5, 0.3, 0.5], at: [-0.08, 0.75],
      clue: 'The carrier of the cycle: an amino acid not used in proteins, which takes on the incoming carbon and nitrogen and is made again at the end of every turn.',
      description: 'An amino acid that is not used in proteins. It is the carrier of the cycle, as oxaloacetate is for the citric acid cycle: it accepts the carbamoyl group and is regenerated when urea is split off.' },
    { key: 'cit', name: 'Citrulline', kind: 'six carbons, three nitrogens', color: [0.25, 0.45, 0.6], at: [1.35, -0.5],
      clue: 'The carrier with one carbon and one nitrogen added, made in the mitochondrion and then sent out to the cytosol for the rest of the cycle.',
      description: 'Ornithine plus the carbamoyl group, made in the mitochondrial matrix by ornithine transcarbamylase (the commonest inherited defect of the cycle, X-linked). Citrulline leaves for the cytosol, where the rest of the cycle runs.' },
    { key: 'asp', name: 'Aspartate', kind: 'four carbons · brings the second nitrogen', color: [0.55, 0.3, 0.3], at: [1.85, -1.8],
      clue: 'A four-carbon amino acid that comes in from the side, hands over its nitrogen, and leaves as a different four-carbon acid.',
      description: 'Brings urea\'s second nitrogen. It joins citrulline in a step that uses ATP (split to AMP: two more high-energy bonds), and its four carbons then leave as fumarate. Aspartate is itself made from oxaloacetate by transamination.' },
    { key: 'asu', name: 'Argininosuccinate', kind: `ten carbons, four nitrogens · ${A.ARGININOSUCCINATE.join(' × ')} nm`, color: [0.3, 0.5, 0.45], at: [0.03, -1.8],
      clue: 'The largest molecule of the cycle: the carrier and the incoming four-carbon amino acid joined, just before the four carbons are cut away again.',
      description: 'Citrulline joined to aspartate. It is then split: the four carbons that came with aspartate leave as fumarate, and the nitrogen stays behind on arginine.' },
    { key: 'fum', name: 'Fumarate', kind: 'four carbons · back to the citric acid cycle', color: [0.5, 0.4, 0.55], at: [-1.85, -1.85],
      clue: 'The four carbons that came in with the second nitrogen, leaving without it. They return to the citric acid cycle, which links the two cycles.',
      description: 'The carbon skeleton of aspartate, released when argininosuccinate is split. It is an intermediate of the citric acid cycle, and by way of malate and oxaloacetate it can become aspartate again: the link between the two cycles.' },
    { key: 'arg', name: 'Arginine', kind: 'six carbons, four nitrogens', color: [0.55, 0.42, 0.2], at: [-1.37, -0.5],
      clue: 'The amino acid from whose end urea is cut. It carries both waste nitrogens on a single carbon.',
      description: 'An ordinary amino acid of proteins, and the last intermediate: arginase cuts urea from its end and leaves ornithine. Arginine is also the source of nitric oxide.' },
    { key: 'urea', name: 'Urea', kind: `one carbon, two nitrogens, one oxygen · ${A.UREA.map((v) => v.toFixed(2)).join(' × ')} nm`, color: [0.4, 0.4, 0.45], at: [-1.65, 1.15],
      clue: 'The end product: small, uncharged and harmless, carrying two nitrogens on one carbon. It goes from the liver to the kidneys and makes up most of the nitrogen of urine.',
      description: 'The harmless, water-soluble form in which nitrogen leaves the body: one carbon, one oxygen and two nitrogens, one from ammonium and one from aspartate. It is made only in the liver, carried in the blood (the blood urea nitrogen measured in tests) and excreted by the kidneys; it also helps the kidney concentrate urine. Making one urea costs four high-energy phosphate bonds.' },
  ],
  elements: {
    N: { name: 'Nitrogen atoms', kind: 'follow them to urea', color: [0.2, 0.3, 0.65],
      clue: 'The element that makes amino acids different from sugar and fat as a fuel: it cannot be burned or stored, so every one of these must be passed along until it leaves in urine.',
      description: 'Every nitrogen bound in a molecule, in one colour (free ammonium has its own), so that they can be followed: from the amino acid to glutamate, to ammonium or aspartate, into the cycle and out as urea. Sugars and fats contain no nitrogen; proteins are about a sixth nitrogen by weight. Nitrogen balance compares what is eaten with what is lost: positive in growth and pregnancy, negative in starvation and illness.' },
    O: { name: 'Oxygen atoms', kind: 'in carboxyl, keto and phosphate groups · one in urea', color: [0.6, 0.2, 0.2],
      clue: 'The element that marks a keto acid: where an amino acid carries its nitrogen on the central carbon, the acid left behind carries one of these. Two more make up every acid group.',
      description: 'Every amino acid and keto acid here has a carboxyl group of two oxygens. A keto acid has one more, double-bonded to the carbon beside that group, and transamination exchanges exactly that oxygen for an amino group: compare pyruvate with alanine, and alpha-ketoglutarate with glutamate. Carbamoyl phosphate and citrulline carry an oxygen on the carbon that will be the carbon of urea; in argininosuccinate and arginine the nitrogen from aspartate has taken its place, and the oxygen of urea itself comes from the water with which arginase cuts urea off. Hydrogens are not shown.' },
    P: { name: 'Phosphorus atom', kind: 'the phosphate of carbamoyl phosphate', color: [0.62, 0.42, 0.1],
      clue: 'The single atom here that is not carbon, nitrogen or oxygen: the centre of a charged group that comes from ATP and makes its small molecule reactive enough to hand its carbon and nitrogen to the carrier.',
      description: 'It marks the phosphate group of carbamoyl phosphate. Carbamoyl phosphate synthetase I uses two ATP: the first activates bicarbonate, and the phosphate of the second stays on the product. That phosphate is what makes the carbamoyl group reactive: when ornithine transcarbamylase passes the group to ornithine, the phosphate is set free. No other molecule shown here contains phosphorus.' },
  },
  tracks: [
    { id: 'trans', name: 'Transamination and deamination', kind: 'moving the amino group, then freeing it', color: [0.45, 0.45, 0.5],
      arrows: [[[-0.68, 4.08], [-0.1, 3.75], [0.42, 3.4]], [[-0.95, 3.95], [-0.95, 3.58]], [[0.95, 3.93], [0.95, 3.62]], [[1.12, 2.9], [1.22, 2.5]]],
      clue: 'Two steps: an amino group is swapped from one carbon skeleton to another, with no free ammonia, and then released from the collector as ammonium.',
      description: 'Transamination moves an amino group from an amino acid to a keto acid without ever freeing ammonia; it is reversible, and is also how the non-essential amino acids are made. Deamination then releases the nitrogen from glutamate as ammonium.' },
    { id: 'cycle', name: 'Urea cycle', kind: 'in the liver · mitochondrion, then cytosol', color: [0.5, 0.45, 0.4],
      arrows: [[[0.53, 0.69], [0.75, 0.56], [0.95, 0.39], [1.11, 0.18], [1.22, -0.06]], [[1.22, -0.94], [1.15, -1.1], [1.06, -1.25], [0.96, -1.38], [0.84, -1.5]], [[-0.84, -1.5], [-0.96, -1.38], [-1.06, -1.25], [-1.15, -1.1], [-1.22, -0.94]], [[-1.22, -0.06], [-1.11, 0.18], [-0.95, 0.39], [-0.77, 0.55], [-0.57, 0.67]], [[1.25, 2.05], [1.25, 1.72]], [[1.2, 1.12], [1.04, 0.68]], [[1.58, -1.6], [1.26, -1.4]], [[-1.17, -1.33], [-1.42, -1.52]], [[-1.02, 0.52], [-1.38, 0.86]]],
      clue: 'The ring of reactions, in the liver only, that takes in two nitrogens and one carbon and returns to its starting carrier, having released them as one harmless molecule.',
      description: 'A cycle in the liver, begun in the mitochondria (carbamoyl phosphate, citrulline) and finished in the cytosol. In one turn: ammonium + CO2 + aspartate + 3 ATP → urea + fumarate. It was the first metabolic cycle discovered (Krebs and Henseleit, 1932). A high-protein diet or starvation raises the amounts of its enzymes.' },
  ],
};

/** the parts in the order of the drawn scene this one replaces, the two new element parts after the nitrogens */
const ORDER = ['amino', 'keto', 'akg', 'glu', 'trans', 'ammonium', 'cp', 'orn', 'cit', 'asp', 'asu', 'fum', 'arg', 'urea', 'n', 'el-o', 'el-p', 'cycle'];

function nitrogen(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the urea cycle scene needs its file of real molecules');
  const made = pathway(scan, spec);
  // the part of the nitrogen atoms keeps the id it had in the drawn scene (pathway() would call it micro-ni-el-n)
  for (const p of made) if (p.id === `${spec.prefix}-el-n`) p.id = `${spec.prefix}-n`;
  const parts = ORDER.map((k) => { const p = made.find((q) => q.id === `${spec.prefix}-${k}`); if (!p) throw new Error(`no part ${k}`); return p; });
  if (parts.length !== made.length) throw new Error('a part is missing from the order');
  const facts = [
    `Scale: ${(A.U * 1e9 / 1e6).toFixed(0)} million times life size for each molecule. A carbon-carbon single bond in them is ${A.BOND} nm; urea is ${A.UREA.map((v) => v.toFixed(2)).join(' by ')} nm and argininosuccinate ${A.ARGININOSUCCINATE.join(' by ')} nm. Where the molecules are set, and the arrows, are a diagram: transamination at the top, then free ammonium, then the cycle, which runs clockwise.`,
    'Real, not drawn: each molecule\'s atoms are placed from experimental coordinates in the Protein Data Bank\'s dictionary of chemical components, so each is shown in one real shape. For eight the dictionary names the structure they were copied from: seven crystal structures of a protein with the molecule bound to it (among them carbamoyl phosphate in human ornithine transcarbamylase, and argininosuccinate in the enzyme that splits it), and for citrulline a structure of it bound to a strand of RNA, solved in solution by NMR. For alanine, glutamate, ornithine, aspartate and arginine it names none. The amino acids are in the L form.',
    'Each molecule has only been turned, as a rigid body: alanine lies on pyruvate and glutamate on alpha-ketoglutarate, so that the amino group can be seen in the place of the keto oxygen, and ornithine, citrulline, argininosuccinate and arginine all have their amino acid end on the left, so that the end of the side chain, where the cycle does its work, is on the right. Hydrogens are not shown, so ammonium is a single nitrogen atom; a double bond is drawn as a single rod, like any other bond.',
    'A diagram: where the molecules stand and the arrows between them. In the cell they are dissolved and tumbling. Each molecule\'s part is its carbon atoms and bonds; the nitrogens bound in molecules, the oxygens and the phosphorus atom are parts of their own.',
    'Left out: the other amino acids and their carbon skeletons (alanine and pyruvate stand for them all); pyridoxal phosphate, ATP, bicarbonate, water and N-acetylglutamate; and glutamine, which carries nitrogen to the liver.',
    'Count the nitrogens: ornithine 2, citrulline 3, argininosuccinate 4, arginine 4, then urea takes 2 and ornithine is left with 2.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'nitrogen', title: 'Amino acids and the urea cycle', view: [0, 0.05, 1], build: nitrogen,
  names: ["Amino acid", "Alpha-keto acid (carbon skeleton)", "Alpha-ketoglutarate", "Glutamate", "Transamination and deamination", "Ammonium", "Carbamoyl phosphate", "Ornithine", "Citrulline", "Aspartate", "Argininosuccinate", "Fumarate", "Arginine", "Urea", "Nitrogen atoms", "Oxygen atoms", "Phosphorus atom", "Urea cycle"],
  of: () => false,
  blurb: 'Where the nitrogen of an amino acid goes: passed to glutamate, freed as ammonium, and built into urea in the liver, shown with the real shapes of the molecules, with the nitrogen atoms in one colour so that they can be followed.',
};
