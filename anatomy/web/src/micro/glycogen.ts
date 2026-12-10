import * as THREE from 'three';
import { pathway, type PathSpec, type MicroScene } from './kit.ts';

/**
 * Glycogen: storing glucose after a meal and releasing it again. The molecules are real. The small ones have their
 * atoms placed from the coordinates of the wwPDB Chemical Component Dictionary (CC0), which copies them from
 * experimental structures in the Protein Data Bank; the piece of glycogen is the six-glucose branched limit dextrin
 * of PDB entry 3L2L (chain C), taken atom for atom from the entry (pipeline/molecules/glycogen.py; the entries are
 * listed in pipeline/molecules/small-glycogen.json). In nanometres, then enlarged by one factor. Where the molecules
 * stand, and the arrows, are a diagram.
 */
const N = {
  /** metres of the scene per nanometre: 55 million times life size */
  U: 0.055,
  /** a carbon-carbon single bond as it is in these molecules. measured: mean 0.153 nm over the six small molecules that have one, 0.150 to 0.158 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  BOND: 0.153,
  /** glucose, across its ring and its side group. measured: 0.63 by 0.44 nm between atom centres (alpha-D-glucopyranose as found in PDB entry 1ANF; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  GLUCOSE: [0.63, 0.44] as [number, number],
  /** the piece of glycogen shown: its glucoses, how many are joined alpha-1,4 in a row, and how many alpha-1,6 branch points it has. measured: 6 glucoses (67 atoms without hydrogens); residues 1 to 5 joined C1 to O4, residue 6 joined C1 to O6 of residue 3; every link alpha, 0.143 to 0.145 nm (our measurement of the coordinates of PDB 3L2L, chain C, agreeing with the entry's own record of its branched entity 3; https://www.rcsb.org/structure/3L2L) */
  PIECE: { glucoses: 6, row: 5, branches: 1 },
  /** the piece, between atom centres, and what each glucose adds to the length of a chain (from one linking oxygen to the next along the row of five). measured: 1.85 by 1.21 nm; 0.45 nm a glucose, 0.42 to 0.47 (our measurement of the coordinates of PDB 3L2L; https://www.rcsb.org/structure/3L2L) */
  PIECE_SIZE: [1.85, 1.21] as [number, number], STEP: 0.45,
};

const spec: PathSpec = {
  U: N.U, prefix: 'micro-gg',
  mols: [
    { key: 'chain', name: 'Glycogen (a branched piece)', kind: `${N.PIECE.glucoses} glucoses of it, with ${N.PIECE.branches} branch point · ${N.PIECE_SIZE.join(' × ')} nm`, color: [0.25, 0.42, 0.58], at: [0, 4.2, -0.9],
      clue: 'The storage form of sugar in animals: chains of sugar units that fork every eight to twelve units, packed as granules in the cytosol of liver and muscle. Only a fragment of six units with a single fork is shown.',
      description: `The storage form of glucose in animals: chains of glucose joined by alpha-1,4 links, with a branch started by an alpha-1,6 link about every 8 to 12 glucoses, all growing outward from a small protein, glycogenin. What is shown is a real fragment, ${N.PIECE.glucoses} glucoses that pancreatic amylase could not digest (Protein Data Bank entry 3L2L): ${N.PIECE.row} in a row joined alpha-1,4, and one joined alpha-1,6 to the middle glucose of the row, which is a branch point. Branching keeps the molecule compact and soluble and gives it many free (non-reducing) ends, where glucose is added and removed, so that many enzyme molecules can work at once. The liver stores about 100 g to keep up the blood glucose between meals; muscle stores more in total but only for its own use. In Pompe disease (type II) the lysosomal enzyme that also digests glycogen, acid alpha-glucosidase (acid maltase), is missing, and glycogen fills the lysosomes of heart and muscle: the heart enlarges and fails in infancy.` },
    { key: 'udpg', name: 'UDP-glucose', kind: 'activated glucose · the donor for glycogen synthase', color: [0.42, 0.3, 0.55], at: [-1.25, 0.9],
      clue: 'The activated form of the sugar: one sugar unit hung on a uridine nucleotide through two phosphates. It is the immediate donor from which each unit is added to a growing chain.',
      description: 'Glucose 1-phosphate and UTP are joined by UDP-glucose pyrophosphorylase, releasing pyrophosphate, which is at once split by pyrophosphatase; that makes the step irreversible. The glucose is now activated: glycogen synthase passes it to the end of a chain and UDP leaves. Glycogenin uses the same donor to start a new molecule, attaching the first few glucoses to one of its own tyrosines. UDP-glucose is also the source of UDP-galactose and UDP-glucuronate.' },
    { key: 'utp', name: 'UTP', kind: 'uridine triphosphate · pays for the activation', color: [0.55, 0.3, 0.42], at: [-1.75, -0.8],
      clue: 'A nucleotide with three phosphates, the cousin of ATP that carbohydrate synthesis uses. One is spent for every sugar unit put into store.',
      description: 'Uridine triphosphate: the same high-energy chain of three phosphates as ATP, on the base uracil. One UTP is used for each glucose added to glycogen, and it is remade from UDP at the cost of one ATP (nucleoside diphosphate kinase). Counting the ATP used to make glucose 6-phosphate, storing one glucose costs two high-energy phosphates, a small price beside the 30 or so ATP the glucose will later yield.' },
    { key: 'udp', name: 'UDP', kind: 'uridine diphosphate · left when the glucose is added', color: [0.5, 0.38, 0.25], at: [-1.75, 2.75],
      clue: 'What is left of the carrier nucleotide when the rate-limiting enzyme of storage has handed its sugar unit to the end of a chain.',
      description: 'Released by glycogen synthase, the rate-limiting enzyme of glycogen synthesis, each time it adds a glucose by an alpha-1,4 link to the carbon-4 end (the non-reducing end) of a chain. Glycogen synthase can only lengthen a chain that already exists, which is why glycogenin is needed, and it cannot make branches. Branching enzyme does that: it cuts a block of six or seven glucoses from the end of a chain and re-attaches it by an alpha-1,6 link further in. Lack of branching enzyme (Andersen disease, type IV) gives glycogen with long unbranched chains, which damages the liver.' },
    { key: 'pi', name: 'Inorganic phosphate', kind: 'what cuts the chain: phosphorolysis, not hydrolysis', color: [0.55, 0.45, 0.2], at: [1.7, 2.3],
      clue: 'The small ion used, in place of water, to cut sugar units off the ends of the chains, so that each comes away already carrying a charged group and no ATP has to be spent on it.',
      description: 'Glycogen phosphorylase, the rate-limiting enzyme of glycogen breakdown, cuts the alpha-1,4 link at a non-reducing end with inorganic phosphate instead of water (phosphorolysis), releasing glucose 1-phosphate. The enzyme needs pyridoxal phosphate, made from vitamin B6, as its cofactor. Because the glucose comes off already phosphorylated, glycolysis starting from glycogen gains 3 ATP for each glucose instead of 2. Lack of the muscle enzyme is McArdle disease (type V): cramps and weakness on exertion, myoglobin in the urine, and no rise in blood lactate; lack of the liver enzyme is Hers disease (type VI).' },
    { key: 'g1p', name: 'Glucose 1-phosphate', kind: 'six carbons · the phosphate on carbon 1', color: [0.25, 0.5, 0.45], at: [0, -1.6],
      clue: 'The sugar as it comes off the store, and as it goes in: its charged group sits on the carbon that makes the link between units.',
      description: 'Glucose with its phosphate on carbon 1, the carbon that forms the links of glycogen. It is the product of glycogen phosphorylase and the starting point for UDP-glucose. Phosphoglucomutase moves the phosphate between carbon 1 and carbon 6, in either direction, by way of glucose 1,6-bisphosphate, so this one reversible enzyme serves both synthesis and breakdown.' },
    { key: 'g6p', name: 'Glucose 6-phosphate', kind: 'six carbons · the phosphate on carbon 6 · the crossroads', color: [0.35, 0.35, 0.6], at: [0, -2.9],
      clue: 'The sugar trapped in the cell by a charged group on its last carbon: the crossroads between the store, glycolysis and the blood. A high level of it switches the storing enzyme on.',
      description: 'Glucose with a phosphate on carbon 6, which keeps it in the cell. It is made from glucose by glucokinase in the liver and hexokinase in muscle, using ATP, and from glycogen by way of glucose 1-phosphate. In the liver its phosphate can be removed so that glucose reaches the blood; muscle lacks that enzyme, so there it goes straight into glycolysis and muscle glycogen fuels only the muscle itself. A high level of it signals plenty and activates glycogen synthase allosterically.' },
    { key: 'glucose', name: 'Glucose', kind: `six carbons · ${N.GLUCOSE.join(' × ')} nm`, color: [0.3, 0.45, 0.3], at: [0, -4.2],
      clue: 'The free sugar of the blood, which the store exists to keep steady. The liver takes it up after a meal and gives it back between meals; muscle takes it up but never gives it back.',
      description: 'Free glucose, shown in its ring form, as it is in water and in glycogen. After a meal it enters the liver through GLUT2 and muscle through GLUT4, the transporter that insulin brings to the cell surface. Blood glucose is held near 5 mmol/L: liver glycogen can supply it for about the first 12 to 24 hours of a fast, with gluconeogenesis taking over as the store runs out. About one glucose in ten leaves glycogen as free glucose, not as glucose 1-phosphate: the one at each branch point, cut off by debranching enzyme.' },
  ],
  elements: {
    O: { name: 'Oxygen atoms', kind: 'in hydroxyl groups, in the links between glucoses, and in phosphates', color: [0.6, 0.2, 0.2],
      clue: 'The element through which every link of the store is made: one of them bridges each pair of neighbouring sugar units, from carbon 1 of one to carbon 4, or at a fork carbon 6, of the next.',
      description: 'Each glycosidic link is a single oxygen joining carbon 1 of one glucose to carbon 4 of the next (alpha-1,4) or, at a branch, to carbon 6 (alpha-1,6): in the piece of glycogen there are four of the first kind and one of the second. Alpha means that the oxygen on carbon 1 points to the opposite side of the ring from carbon 6; the same glucose joined beta-1,4 is cellulose, which human enzymes cannot digest. The many hydroxyl groups are why glycogen holds so much water. Hydrogens are not shown.' },
    P: { name: 'Phosphorus atoms', kind: 'one at the centre of each phosphate group', color: [0.62, 0.42, 0.1],
      clue: 'The centre of each charged group. Putting such a group on the enzymes themselves, or taking it off, is how hormones switch the store between filling and emptying.',
      description: 'Each marks a phosphate group: on the sugars, in the nucleotides, and free. Phosphate groups also control the two key enzymes, in opposite senses. Phosphorylated, glycogen phosphorylase is active and glycogen synthase is inactive; dephosphorylated, the reverse. Glucagon and adrenaline, through cAMP and protein kinase A, cause the phosphorylation; insulin activates protein phosphatase 1, which removes the phosphates. So one signal turns breakdown on and synthesis off together, and the two do not run at once.' },
    N: { name: 'Nitrogen atoms', kind: 'two in each uracil ring', color: [0.2, 0.3, 0.65],
      clue: 'Found here only in the ring of the base that marks the carrier nucleotide; the sugars and the store itself contain none of this element.',
      description: 'The two nitrogens of uracil, the base of UTP, UDP and UDP-glucose. Carbohydrates contain only carbon, hydrogen and oxygen, so in this scene nitrogen picks out the nucleotide carrier. Cells use uridine nucleotides to carry activated sugars, as they use ATP for most other work.' },
  },
  tracks: [
    { id: 'synthesis', name: 'Glycogen synthesis (glycogenesis)', kind: 'after a meal · cytosol of liver and muscle · switched on by insulin', color: [0.3, 0.45, 0.5],
      arrows: [[[-0.95, 1.5], [-0.32, 2.85]], [[-0.8, 2.0], [-1.02, 2.2]], [[-0.3, -1.2], [-0.82, 0.1]], [[-1.1, -0.66], [-0.76, -0.47]], [[-0.18, -2.52], [-0.18, -2.1]], [[-0.18, -3.82], [-0.18, -3.4]]],
      clue: 'The route, read up the left side, by which sugar is put into store after a meal. Its controlling enzyme works only when it carries no added charged group, the state that insulin brings about.',
      description: 'Runs in the cytosol of liver and muscle in the fed state. Glucose is phosphorylated, the phosphate is moved to carbon 1, the glucose is activated as UDP-glucose, and glycogen synthase, the rate-limiting enzyme, adds it to the end of a chain. Glycogen synthase is active when it is dephosphorylated: insulin activates protein phosphatase 1, which removes its phosphates, while glucagon and adrenaline, through cAMP and protein kinase A, have it phosphorylated and switched off. Glucose 6-phosphate activates it allosterically. Each glucose stored costs two high-energy phosphates, one ATP and one UTP.' },
    { id: 'breakdown', name: 'Glycogen breakdown (glycogenolysis)', kind: 'between meals and in exercise · switched on by glucagon and adrenaline', color: [0.55, 0.32, 0.25],
      arrows: [[[0.32, 2.85], [1.05, 0.9], [0.42, -1.05]], [[1.5, 2.15], [1.08, 1.85]], [[0.18, -1.98], [0.18, -2.4]]],
      clue: 'The route, read down the right side, by which the store is emptied one sugar unit at a time from the free ends. Its controlling enzyme is switched on by adding a charged group to it, in answer to glucagon or adrenaline, and in muscle also by calcium and AMP.',
      description: 'Glycogen phosphorylase removes glucoses one at a time from the non-reducing ends as glucose 1-phosphate, stopping four glucoses short of a branch. Debranching enzyme then moves three of those four to another chain and cuts off the last one, held by the alpha-1,6 link, as free glucose; without it (Cori disease, type III) glycogen with short outer branches builds up, with a milder fasting hypoglycaemia. Glucagon in the liver, and adrenaline in liver and muscle, raise cAMP; protein kinase A activates phosphorylase kinase, which phosphorylates glycogen phosphorylase and so switches it on, and insulin reverses this. In muscle, the calcium released for contraction also activates phosphorylase kinase, and AMP activates phosphorylase directly, so breakdown keeps pace with work. Muscle has no receptors for glucagon.' },
    { id: 'export', name: 'Export from the liver', kind: 'glucose 6-phosphatase · endoplasmic reticulum · absent from muscle', color: [0.5, 0.45, 0.2],
      arrows: [[[0.18, -3.28], [0.18, -3.7]]],
      clue: 'The last step, which muscle cannot perform: the charged group is cut off with water so that the free sugar can leave the cell. Its absence causes the storage disease with the most profound hypoglycaemia in fasting.',
      description: 'Glucose 6-phosphatase, in the membrane of the endoplasmic reticulum of liver cells (and of the kidney), removes the phosphate from glucose 6-phosphate with water, and the free glucose leaves for the blood through GLUT2. Muscle does not have the enzyme, so muscle glycogen cannot raise the blood glucose. The same step ends gluconeogenesis, so its absence, von Gierke disease (type I), blocks both sources of blood glucose: severe fasting hypoglycaemia, a liver enlarged with glycogen, and raised lactate, uric acid and lipids in the blood.' },
  ],
};

function glycogen(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the glycogen scene needs its file of real molecules');
  const parts = pathway(scan, spec);
  const facts = [
    `Scale: ${(N.U * 1e9 / 1e6).toFixed(0)} million times life size for each molecule. A carbon-carbon single bond in them is ${N.BOND} nm; glucose is ${N.GLUCOSE.join(' by ')} nm; along a chain of glycogen each glucose adds ${N.STEP} nm. Read up the left side for synthesis, from glucose at the bottom to glycogen at the top, and down the right side for breakdown.`,
    `Real, not drawn: each small molecule's atoms are placed from coordinates measured in a crystal structure in the Protein Data Bank (through its dictionary of chemical components). The piece of glycogen is real too: chain C of entry 3L2L (pig pancreatic alpha-amylase, X-ray, 2.11 Å), a fragment left when the enzyme digested glycogen. It has ${N.PIECE.glucoses} glucoses, ${N.PIECE.row} joined alpha-1,4 in a row and one joined alpha-1,6 to the middle one: one real branch point. Hydrogens are not shown: X-rays do not see them.`,
    'A diagram: where the molecules stand and the arrows between them. A whole glycogen molecule has thousands of glucoses, up to tens of thousands, and its branches are chains several glucoses long; here the branch is a single glucose, which is just what debranching enzyme finds at a branch point once the rest of the branch has been moved away. The piece is turned so that the free end of its row of five points down toward the arrows and its branch points to the right.',
    'Each molecule\'s part is its carbon atoms and bonds; the oxygens, phosphorus atoms and nitrogens are parts of their own. Left out: the enzymes and glycogenin, the ATP that hexokinase or glucokinase uses, the pyrophosphate released when UDP-glucose is made, the free glucose released at branch points, and glycolysis, where muscle sends its glucose 6-phosphate.',
    'In sum: glucose + ATP + UTP + glycogen (n glucoses) → glycogen (n + 1) + ADP + UDP + 2 phosphate; and back: glycogen (n) + phosphate → glycogen (n − 1) + glucose 1-phosphate.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'glycogen', title: 'Glycogen: storing and releasing glucose', view: [0, 0.05, 1], build: glycogen,
  names: ["Glycogen (a branched piece)", "UDP-glucose", "UTP", "UDP", "Inorganic phosphate", "Glucose 1-phosphate", "Glucose 6-phosphate", "Glucose", "Oxygen atoms", "Phosphorus atoms", "Nitrogen atoms", "Glycogen synthesis (glycogenesis)", "Glycogen breakdown (glycogenolysis)", "Export from the liver"],
  of: () => false,
  blurb: 'How liver and muscle store glucose as glycogen after a meal and release it again, shown with the real shapes of the molecules, among them a real branched piece of glycogen: up the left to the store, down the right from it, and the one step that the liver can take and muscle cannot.',
};
