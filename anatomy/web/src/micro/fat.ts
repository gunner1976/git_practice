import * as THREE from 'three';
import { pathway, merge, type PathSpec, type MicroScene } from './kit.ts';

/**
 * Burning fat: a triglyceride taken apart, and one fatty acid cut into two-carbon pieces (beta-oxidation). The
 * molecules are real: their atoms are placed from the coordinates of the wwPDB Chemical Component Dictionary (CC0),
 * which copies them from experimental structures in the Protein Data Bank (pipeline/molecules/fat.py, which uses
 * small.py and only turns some of them over as rigid bodies; the entries are listed in
 * pipeline/molecules/small-fat.json). In nanometres, then enlarged by one factor. Where the molecules stand, and the
 * arrows, are a diagram.
 */
const B = {
  /** metres of the scene per nanometre: 55 million times life size */
  U: 0.055,
  /** a carbon-carbon single bond as it is in these molecules. measured: mean 0.152 nm over the 217 such bonds of the sixteen molecules, 0.149 to 0.154 by molecule (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  BOND: 0.152,
  /** palmitate, bent as it lies in the protein it was crystallized with. measured: 1.44 by 0.56 nm between atom centres (palmitic acid as found in PDB entry 1LIE; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  PALMITATE: [1.44, 0.56] as [number, number],
  /** carbons in the fatty acid shown (palmitate). measured: 16 (C16:0); most common saturated fatty acid in animals; 21-30% of human depot fat (Wikipedia, Palmitic acid; https://en.wikipedia.org/wiki/Palmitic_acid) */
  CARBONS: 16,
};
const N = B.CARBONS, rounds = N / 2 - 1;

/** molecules and arrows that are not parts of their own: each is folded into the part named here (a part shown as more than one molecule, or with its own arrows) */
const FOLD: [string, string[]][] = [['carnitine', ['freecarnitine', 'shuttle']], ['acyl', ['butyryl']], ['nadh', ['fadh2']], ['ketone', ['hydroxybutyrate', 'acetone', 'ketogenesis']]];

const spec: PathSpec = {
  U: B.U, prefix: 'micro-fa',
  mols: [
    { key: 'tri', name: 'Triglyceride', kind: `three chains of ${N} carbons on glycerol`, color: [0.5, 0.44, 0.3], at: [-1.71, 4.4],
      clue: 'The storage form: three long chains hung on a three-carbon backbone, packed without water in fat cells. Gram for gram it holds more than twice the energy of sugar.',
      description: 'The storage form of fat: three fatty acids joined to glycerol by ester bonds, kept as droplets in fat cells. It is reduced and holds no water, so it stores about 9 kcal a gram against 4 for carbohydrate. During fasting or exercise, hormone-sensitive lipase (switched on by glucagon and adrenaline, off by insulin) releases the fatty acids, which travel in the blood bound to albumin. The one shown is tripalmitin, with three chains of sixteen carbons, as it lies in the pocket of a bacterial protein that binds lipids.' },
    { key: 'glycerol', name: 'Glycerol', kind: 'three carbons', color: [0.25, 0.45, 0.5], at: [0.8, 4.8],
      clue: 'The three-carbon backbone left when the chains are removed. It goes to the liver, and is the only part of an ordinary, even-chained fat that can be made into glucose.',
      description: 'The three-carbon backbone. It goes to the liver, is phosphorylated and enters glycolysis or gluconeogenesis as a three-carbon sugar phosphate: the only part of an ordinary, even-chained fat that can become glucose.' },
    { key: 'acid', name: 'Fatty acid (palmitate)', kind: `${N} carbons · ${B.PALMITATE.join(' × ')} nm as bent here`, color: [0.55, 0.38, 0.2], at: [1.15, 4.05],
      clue: 'One freed chain: a long run of carbons with an acid group at one end. Before it can be burned it is joined to coenzyme A, at the cost of two ATP.',
      description: `A long hydrocarbon chain with a carboxyl group at one end: here palmitate, ${N} carbons, saturated (no double bonds). In the cytosol it is activated by being joined to coenzyme A, which costs the equivalent of two ATP (ATP is split to AMP). Most cells burn fatty acids; the brain burns very little of them (it relies on glucose and, in a long fast, ketone bodies), and red blood cells cannot (no mitochondria). It is shown bent, as it lies inside the protein that carries fatty acids in a fat cell.` },
    { key: 'carnitine', name: 'Carnitine shuttle', kind: 'across the inner mitochondrial membrane', color: [0.3, 0.52, 0.36], at: [1.5, 3.0],
      clue: 'The gate into the organelle where fat is burned: a long chain cannot cross on coenzyme A, so it is handed to a small carrier for the crossing. This is the step that sets the rate, and it is blocked while fat is being made.',
      description: 'Long fatty acyl-CoA cannot cross the inner mitochondrial membrane. Carnitine acyltransferase I (CPT I) moves the chain on to carnitine, it crosses, and it is handed back to coenzyme A inside. CPT I is the rate-limiting step of fat burning and is inhibited by malonyl-CoA, the first intermediate of fatty acid synthesis, so the cell does not make and burn fat at once. Shown are carnitine carrying a chain and, below it, carnitine set free again to go back for another. The chain it carries here has eight carbons (octanoylcarnitine): no measured structure of carnitine with palmitate is in the dictionary. In the body a chain as short as eight carbons would not need the shuttle at all: fatty acids of twelve carbons or fewer cross into the matrix on their own and are joined to coenzyme A there.' },
    { key: 'freecarnitine', name: 'Carnitine', kind: 'folded into the part Carnitine shuttle', color: [0.3, 0.52, 0.36], at: [1.9, 1.95], description: '' },
    { key: 'acyl', name: 'Fatty acyl-CoA', kind: `${N} carbons, then two fewer each round · shown at ${N} and at 4`, color: [0.5, 0.3, 0.5], at: [-1.41, 2.55],
      clue: 'The chain on its carrier, shown twice: at its full length as it comes in, and as the four carbons that are left when six rounds have each taken two away.',
      description: `The chain joined to coenzyme A. After each round of beta-oxidation it is two carbons shorter: ${Array.from({ length: rounds }, (_, k) => N - 2 * k).join(', ')} carbons. The first and the last of these are shown: palmitoyl-CoA above and butyryl-CoA below it. ${N} carbons take ${rounds} rounds, the last of which splits four carbons into two acetyl-CoA. Chains with an odd number of carbons leave a three-carbon piece (propionyl-CoA) that can be made into glucose.` },
    { key: 'butyryl', name: 'Butyryl-CoA', kind: 'folded into the part Fatty acyl-CoA', color: [0.5, 0.3, 0.5], at: [-1.51, 1.05], description: '' },
    { key: 'enoyl', name: 'Enoyl-CoA', kind: 'after step 1 · a double bond between carbons 2 and 3 · here crotonyl-CoA', color: [0.22, 0.45, 0.48], at: [1.97, -0.4],
      clue: 'The chain after the first of the four steps: one hydrogen has been taken from the second carbon and one from the third, leaving a double bond between them and loading the flavin carrier.',
      description: 'Acyl-CoA dehydrogenase removes two hydrogens, one from the alpha carbon and one from the beta carbon, leaving a trans double bond between them and making FADH2. There are separate dehydrogenases for very long, long, medium and short chains. Lack of the medium-chain one (MCAD deficiency) is the commonest inherited disorder of fat burning: in a fast the blood glucose falls and, unusually, few or no ketone bodies appear. Shown is the four-carbon one, crotonyl-CoA, as it lies in the human enzyme of the next step.' },
    { key: 'hydroxy', name: '3-Hydroxyacyl-CoA', kind: 'after step 2 · water added across the double bond · here 3-hydroxybutyryl-CoA', color: [0.5, 0.42, 0.22], at: [-1.6, -0.4],
      clue: 'The chain after the second step: water has been added across the double bond, which puts an OH group on the third carbon, the one the pathway is named for. No carrier is loaded in this step.',
      description: 'Enoyl-CoA hydratase adds water across the double bond, leaving a hydroxyl group on the beta carbon (carbon 3), always of the L form. The dehydrogenase of the next step accepts only that form. For long chains, this step and the two after it are carried out by one enzyme complex of the inner membrane, the mitochondrial trifunctional protein, and lack of its dehydrogenase (LCHAD deficiency) is another inherited disorder of fat burning. Shown is the four-carbon one, as it lies in the human dehydrogenase that works on it.' },
    { key: 'keto', name: '3-Ketoacyl-CoA', kind: 'after step 3 · the hydroxyl oxidized to a keto group · here acetoacetyl-CoA', color: [0.52, 0.32, 0.42], at: [-1.8, -1.75],
      clue: 'The chain after the third step: the OH group on the third carbon has been oxidized to C=O, which loads the nicotinamide carrier. Only the cut remains, between the second carbon and the third.',
      description: '3-Hydroxyacyl-CoA dehydrogenase oxidizes the hydroxyl group to a keto group and makes NADH. Thiolase then cuts the bond between the alpha and beta carbons with the sulphur of a fresh coenzyme A: two carbons leave as acetyl-CoA, and the rest is a fatty acyl-CoA two carbons shorter, ready for the next round. In the last round, shown here, the keto compound is acetoacetyl-CoA, so that both halves are acetyl-CoA. The liver also makes this molecule the other way, from two acetyl-CoA, as the first step toward ketone bodies.' },
    { key: 'acetyl', name: 'Acetyl-CoA', kind: `${N / 2} from one chain`, color: [0.3, 0.45, 0.25], at: [-1.66, -3.1], also: [[1.06, -3.1, 3.1416]],
      clue: 'The two-carbon piece cut off in every round, on its carrier: eight from this chain, each ready for the citric acid cycle.',
      description: `Two carbons on coenzyme A: ${N / 2} from one palmitate. Each enters the citric acid cycle and yields about 10 ATP. Because the step from pyruvate to acetyl-CoA cannot be reversed, these carbons cannot be made into glucose. When fat is being made, acetyl-CoA is the starting material (in the cytosol, using NADPH). The two shown are the two halves of the chain's last four carbons.` },
    { key: 'nadh', name: 'NADH and FADH2', kind: 'one of each in every round', color: [0.3, 0.4, 0.58], at: [1.1, -1.75, 3.1416],
      clue: 'The carriers loaded in each round, one of each kind, which take the electrons to the chain in the inner membrane.',
      description: `Each round makes one FADH2 and one NADH: ${rounds} of each from palmitate. With the ${N / 2} acetyl-CoA (about 10 ATP each), that is about ${(N / 2) * 10} + ${rounds * 2.5} + ${rounds * 1.5} = ${(N / 2) * 10 + rounds * 4} ATP, less 2 for activation: about ${(N / 2) * 10 + rounds * 4 - 2} ATP from one palmitate, against about 30 from one glucose. FADH2, with its three joined rings (the flavin, from riboflavin, vitamin B2), is the upper one, beside the first oxidation; NADH (from niacin, vitamin B3) is the lower one, beside the second. FADH2 does not really float free: it stays bound to its dehydrogenase and hands its electrons on through another flavoprotein (ETF) to ubiquinone.` },
    { key: 'fadh2', name: 'FADH2', kind: 'folded into the part NADH and FADH2', color: [0.3, 0.4, 0.58], at: [1.7, 1.05], description: '' },
    { key: 'ketone', name: 'Ketone bodies', kind: 'four, four and three carbons', color: [0.55, 0.36, 0.22], at: [1.0, -4.35],
      clue: 'Small water-soluble fuels the liver makes from two-carbon pieces when they pile up, in fasting or untreated diabetes. The brain learns to burn them; one of them can be smelled on the breath.',
      description: 'Acetoacetate, beta-hydroxybutyrate and acetone. In prolonged fasting, or in untreated type 1 diabetes, the liver burns so much fat, and uses so much oxaloacetate for making glucose, that acetyl-CoA cannot all enter the citric acid cycle; the liver turns it into ketone bodies. They are water-soluble fuels for the heart, muscle and, after some days of fasting, the brain, which spares muscle protein. The liver cannot use them itself. Acetone is breathed out. In excess they acidify the blood: ketoacidosis. Acetoacetate is the one under the arrow; beta-hydroxybutyrate, to its left, is made from it by reduction with NADH, and acetone, to its right, forms from it by loss of carbon dioxide. The route from acetyl-CoA runs through HMG-CoA, in the mitochondria of the liver, and HMG-CoA synthase sets its rate.' },
    { key: 'hydroxybutyrate', name: 'beta-Hydroxybutyrate', kind: 'folded into the part Ketone bodies', color: [0.55, 0.36, 0.22], at: [-0.08, -4.35], description: '' },
    { key: 'acetone', name: 'Acetone', kind: 'folded into the part Ketone bodies', color: [0.55, 0.36, 0.22], at: [2.03, -4.35], description: '' },
  ],
  elements: {
    O: { name: 'Oxygen atoms', kind: 'in carboxyl, ester, hydroxyl, keto and phosphate groups', color: [0.6, 0.2, 0.2],
      clue: 'The element a fat has least of: two at the acid end of each chain and none along it, which is why the chain holds so much energy. Each round puts one on the third carbon, to prepare the cut.',
      description: 'A fatty acid has only two oxygens, both in the carboxyl group at its end; the rest is carbon and hydrogen. That makes fat highly reduced: it yields more energy per gram than sugar, which has an oxygen on nearly every carbon, and it does not mix with water. In each round of beta-oxidation one oxygen, from water, is added to the beta carbon, first as a hydroxyl and then as a keto group. Most of the oxygens seen here belong to the carriers: the phosphates and sugars of coenzyme A, NADH and FADH2. Hydrogens are not shown.' },
    N: { name: 'Nitrogen atoms', kind: 'in the carriers and in carnitine, never in the fat', color: [0.2, 0.3, 0.65],
      clue: 'Found here only in the helpers, never in the fuel: in the rings of the large carriers, and at the charged head of the small one that takes the chain across the membrane.',
      description: 'The nitrogens belong to the adenine rings of coenzyme A, NADH and FADH2, to the nicotinamide of NADH and the flavin of FADH2, to the two amide links in the arm of coenzyme A, and to carnitine, whose single nitrogen carries three methyl groups and a positive charge. Fatty acids, triglycerides and ketone bodies contain none, so burning fat produces no urea.' },
    P: { name: 'Phosphorus atoms', kind: 'in coenzyme A, NADH and FADH2', color: [0.62, 0.42, 0.1],
      clue: 'The centre of each charged group on the carriers: three on the large one that holds the chain, two on each of the pair that take the electrons. The fat itself, and the small fuels made from it, have none.',
      description: 'Each marks a phosphate group. Coenzyme A has two in its middle and one on its ribose; NADH and FADH2 each have two, which join their two halves. The fuels themselves carry no phosphate: where the intermediates of glycolysis are held by phosphate groups, those of fat burning are held by coenzyme A, a large charged handle that cannot cross a membrane. That is why the chain has to change to carnitine to enter the mitochondrion.' },
    S: { name: 'Sulphur atoms', kind: 'the working end of coenzyme A', color: [0.6, 0.55, 0.15],
      clue: 'The atom by which the large carrier holds its cargo: the long chain, each intermediate and the two-carbon piece are all joined to it by an energy-rich bond, and a fresh one makes the cut that ends every round.',
      description: 'Acyl groups are carried as thioesters: joined to the sulphur at the end of the arm of coenzyme A, which is made from pantothenate (vitamin B5). A thioester is an energy-rich bond, and making the first one is what costs two ATP equivalents when the fatty acid is activated. The last step of each round is a thiolysis: the sulphur of a second coenzyme A attacks the keto carbon and takes the rest of the chain, so the shortened chain is already activated and no more ATP is needed.' },
  },
  tracks: [
    { id: 'lipolysis', name: 'Lipolysis', kind: 'in fat cells · the three chains freed one after another', color: [0.5, 0.45, 0.4],
      arrows: [[[-0.6, 4.1], [0.2, 4.06]], [[-0.2, 4.83], [0.28, 4.8]]],
      clue: 'The freeing of the chains from the store, in fat cells. The hormones of fasting and of exercise switch it on, and the hormone of the fed state switches it off.',
      description: 'The hydrolysis of stored triglyceride in fat cells. Three lipases work in turn: adipose triglyceride lipase takes off the first chain, hormone-sensitive lipase the second and monoacylglycerol lipase the third, which leaves glycerol. Glucagon and adrenaline act through cyclic AMP and protein kinase A, which phosphorylates hormone-sensitive lipase and perilipin, the protein that coats the fat droplet; insulin reverses this. It is not to be confused with lipoprotein lipase, on the walls of capillaries, which insulin increases in fat tissue and which frees fatty acids from the triglyceride of lipoproteins in the blood so that the tissue can take them up.' },
    { id: 'beta', name: 'Beta-oxidation', kind: 'four steps a round, in the mitochondrial matrix', color: [0.45, 0.45, 0.5],
      arrows: [[[0.4, 0.95], [0.6, 0.12]], [[0.47, 0.62], [0.7, 0.38], [0.98, 0.33], [1.1, 0.42]], [[0.5, -0.2], [0.05, -0.14]], [[-0.3, -0.5], [-0.42, -1.25]], [[-0.34, -0.78], [-0.2, -1.3], [-0.04, -1.64], [0.03, -1.72]], [[-0.52, -1.95], [-0.33, -2.6]], [[-0.3, 2.0], [-0.1, 1.5]]],
      clue: 'The repeated cycle of four reactions in the matrix that shortens the chain by two carbons each time, cutting between the second and third carbon.',
      description: 'A repeating set of four reactions in the mitochondrial matrix: oxidation (making FADH2), addition of water, a second oxidation (making NADH), and cleavage by coenzyme A (thiolysis), which removes two carbons as acetyl-CoA. The beta carbon is the one oxidized, hence the name; the cut is between the alpha and beta carbons. It needs oxygen, since the carriers must be re-oxidized by the electron transport chain. Glucagon and adrenaline favour it; insulin favours making fat instead. The arrow between the two fatty acyl-CoA stands for the first six rounds. The others are the four steps of the seventh and last round, read downward, with a hooked arrow to the carrier that each oxidation loads.' },
    { id: 'shuttle', name: 'the arrows of the carnitine shuttle', kind: 'folded into the part Carnitine shuttle', color: [0.3, 0.52, 0.36],
      description: '',
      arrows: [[[1.2, 3.7], [1.2, 3.3]], [[0.5, 3.03], [0.12, 2.8]], [[1.78, 2.62], [1.86, 2.4]]],
    },
    { id: 'ketogenesis', name: 'the arrows to the ketone bodies', kind: 'folded into the part Ketone bodies', color: [0.55, 0.36, 0.22],
      description: '',
      arrows: [[[1.0, -3.74], [1.0, -4.0]], [[0.66, -4.35], [0.38, -4.35]], [[1.36, -4.35], [1.64, -4.35]]],
    },
  ],
};

function fat(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the fat scene needs its file of real molecules');
  const all = pathway(scan, spec), by = new Map(all.map((p) => [p.id, p])), id = (k: string) => `${spec.prefix}-${k}`, gone = new Set<string>();
  const part = (k: string) => { const p = by.get(id(k)); if (!p) throw new Error(`no part ${k}`); return p; };
  for (const [keep, more] of FOLD) { const p = part(keep); p.geometry = merge([p.geometry, ...more.map((k) => part(k).geometry)]); for (const k of more) gone.add(id(k)); }
  const parts = all.filter((p) => !gone.has(p.id));
  const facts = [
    `Scale: ${(B.U * 1e9 / 1e6).toFixed(0)} million times life size for each molecule. A carbon-carbon bond in them is ${B.BOND} nm; palmitate, bent as it is here, is ${B.PALMITATE.join(' by ')} nm. Read from the top down: the triglyceride and what it is split into, the carnitine shuttle, the chain on coenzyme A, the four steps of one round, acetyl-CoA, and the ketone bodies.`,
    'Real, not drawn: each molecule\'s atoms are placed from coordinates measured in a structure in the Protein Data Bank (through its dictionary of chemical components), so each is shown in one real shape, the one it had when bound to a protein. Fifteen come from X-ray crystals and one, crotonyl-CoA, from electron microscopy. Several were caught in the enzymes of this very pathway: crotonyl-CoA in human enoyl-CoA hydratase, 3-hydroxybutyryl-CoA in human 3-hydroxyacyl-CoA dehydrogenase and acetoacetyl-CoA in the hydratase of the rat. Carnitine and octanoylcarnitine were caught in two relatives of the enzymes of the shuttle, the carnitine acetyltransferase and the peroxisomal carnitine octanoyltransferase of the mouse, not in CPT I or CPT II themselves. Hydrogens are not shown: neither method sees them.',
    'A diagram: where the molecules stand and the arrows between them. In the cell they are dissolved and tumbling, and the steps happen inside enzymes, on both sides of the mitochondrial membranes. Each molecule\'s part is its carbon atoms and bonds; the oxygens, nitrogens, phosphorus and sulphur atoms are parts of their own. Some molecules were turned over whole, so that the ends where the chemistry happens meet in the middle; none was reshaped. The two acetyl-CoA are one measured structure shown twice, the second turned half way round.',
    `Simplified or left out: only the last of the ${rounds} rounds is shown step by step, on four carbons, because that is the chain length for which all four molecules of a round have measured structures; the chain on carnitine has 8 carbons, not ${N}; the arrow runs straight from the free fatty acid to carnitine, though the chain is first joined to coenzyme A in the cytosol and it is that acyl-CoA which hands it to carnitine; a double bond is drawn like a single one; FADH2 is shown apart from its enzyme; free coenzyme A, water, ATP, FAD, NAD+, the enzymes and the membranes are not shown, nor are the steps between acetyl-CoA and acetoacetate.`,
    'Fat is burned for energy only with oxygen and only in mitochondria (peroxisomes shorten very long chains first, but make no ATP); its carbons cannot be made into glucose (except glycerol, and the last three carbons of an odd-numbered chain). Making fat is not this run backwards: it happens in the cytosol, from acetyl-CoA, two carbons at a time, using NADPH.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'fat', title: 'Burning fat: beta-oxidation', view: [0, 0.05, 1], build: fat,
  names: ["Triglyceride", "Glycerol", "Fatty acid (palmitate)", "Carnitine shuttle", "Fatty acyl-CoA", "Enoyl-CoA", "3-Hydroxyacyl-CoA", "3-Ketoacyl-CoA", "Acetyl-CoA", "NADH and FADH2", "Ketone bodies", "Oxygen atoms", "Nitrogen atoms", "Phosphorus atoms", "Sulphur atoms", "Lipolysis", "Beta-oxidation"],
  of: () => false,
  blurb: 'A triglyceride taken apart, and one sixteen-carbon chain cut into eight two-carbon pieces, shown with the real shapes of the molecules: where the energy of fat comes from, and where ketone bodies come from.',
};
