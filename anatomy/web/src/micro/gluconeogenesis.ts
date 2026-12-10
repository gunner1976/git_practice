import * as THREE from 'three';
import { pathway, type PathSpec, type MicroScene } from './kit.ts';

/**
 * Gluconeogenesis: making glucose from lactate, alanine and glycerol. The molecules are real: their atoms are placed
 * from the coordinates of the wwPDB Chemical Component Dictionary (CC0), which copies them from experimental
 * structures in the Protein Data Bank (pipeline/molecules/small.py; the entries are listed in
 * pipeline/molecules/small-gluconeogenesis.json). In nanometres, then enlarged by one factor. Where the molecules
 * stand, and the arrows, are a diagram.
 */
const N = {
  /** metres of the scene per nanometre: 55 million times life size */
  U: 0.055,
  /** a carbon-carbon single bond as it is in these molecules. measured: mean 0.152 nm over the twelve molecules, 0.144 to 0.156 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  BOND: 0.152,
  /** glucose, across its ring and its side group. measured: 0.63 by 0.44 nm between atom centres (alpha-D-glucopyranose as found in PDB entry 1ANF; our measurement) */
  GLUCOSE: [0.63, 0.44] as [number, number],
};

const spec: PathSpec = {
  U: N.U, prefix: 'micro-gn',
  mols: [
    { key: 'lactate', name: 'Lactate', kind: 'three carbons · from muscle and red cells', color: [0.5, 0.3, 0.2], at: [-1.7, -4.4],
      clue: 'A three-carbon acid sent to the liver by working muscle and by red blood cells, which make it when they have no oxygen or no mitochondria. The liver turns it back into sugar.',
      description: 'Made from pyruvate by muscle working without enough oxygen, and all the time by red blood cells. It travels to the liver, where lactate dehydrogenase turns it back into pyruvate and gluconeogenesis into glucose, which returns to the muscle: the Cori cycle. The liver pays the energy cost.' },
    { key: 'alanine', name: 'Alanine', kind: 'three carbons and an amino group · from muscle protein', color: [0.3, 0.45, 0.25], at: [0.1, -4.4],
      clue: 'An amino acid that carries both carbon and nitrogen from muscle to the liver during fasting. With its amino group removed it is exactly the three-carbon acid that the pathway starts from.',
      description: 'The main glucogenic amino acid. During fasting, muscle protein is broken down and its carbon and nitrogen leave as alanine (the glucose-alanine cycle). In the liver a transaminase (ALT) removes the amino group, which goes to urea, leaving pyruvate. Most amino acids can feed gluconeogenesis; leucine and lysine cannot.' },
    { key: 'pyruvate', name: 'Pyruvate', kind: 'three carbons · the starting point', color: [0.55, 0.35, 0.2], at: [-0.8, -3.3],
      clue: 'The three-carbon acid where the pathway begins. It cannot simply be turned back into the high-energy compound it came from in glycolysis, so it is first carried into the mitochondrion and given a fourth carbon.',
      description: 'The end of glycolysis and the start of gluconeogenesis. The last step of glycolysis (pyruvate kinase) is irreversible, so the way back is a detour of two steps. Two pyruvates are needed for one glucose.' },
    { key: 'oaa', name: 'Oxaloacetate', kind: 'four carbons · made in the mitochondrion', color: [0.55, 0.3, 0.3], at: [-0.8, -2.2],
      clue: 'A four-carbon acid made by adding carbon dioxide to the three-carbon one, by an enzyme that needs biotin and works only when acetyl-CoA is plentiful. It leaves the mitochondrion as malate.',
      description: 'Pyruvate carboxylase, in the mitochondrion, adds CO2 to pyruvate, using ATP and the vitamin biotin. The enzyme is switched on by acetyl-CoA: when fat is being burned, acetyl-CoA rises and directs pyruvate toward glucose instead of the citric acid cycle. Oxaloacetate cannot cross the mitochondrial membrane; it leaves as malate.' },
    { key: 'pep', name: 'Phosphoenolpyruvate', kind: 'three carbons and a phosphate', color: [0.6, 0.45, 0.12], at: [-0.8, -1.1],
      clue: 'A three-carbon compound with a very high-energy phosphate, made from the four-carbon acid by removing the carbon dioxide again, at the cost of a GTP. Glucagon raises the amount of the enzyme that makes it.',
      description: 'PEP carboxykinase (PEPCK) removes the CO2 again and adds a phosphate from GTP. With the step before, this is the first bypass: two enzymes and two high-energy phosphates to undo one step of glycolysis. Glucagon and cortisol increase the amount of PEPCK; insulin decreases it. From here the reversible steps of glycolysis run backwards.' },
    { key: 'g3p', name: 'Glyceraldehyde 3-phosphate', kind: 'three carbons · one of two halves', color: [0.3, 0.5, 0.35], at: [-0.8, 0.0],
      clue: 'A three-carbon sugar carrying one charged group, reached by running glycolysis backwards, using ATP and NADH. Two halves, this one and its isomer, are joined to make the six-carbon sugar.',
      description: 'Reached from phosphoenolpyruvate by the reversible steps of glycolysis run in reverse, which use one ATP and one NADH for each three-carbon unit. One molecule of it and one of dihydroxyacetone phosphate are joined by aldolase to make fructose 1,6-bisphosphate.' },
    { key: 'glycerol', name: 'Glycerol', kind: 'three carbons · from fat', color: [0.25, 0.45, 0.5], at: [2.0, -1.1],
      clue: 'The three-carbon backbone released when stored fat is broken down. It enters the pathway half way up, and is the only part of a fat that can become sugar.',
      description: 'Released from triglycerides in fat tissue. The liver phosphorylates it (glycerol kinase) and oxidizes it to dihydroxyacetone phosphate. It is the only part of a triglyceride that can be made into glucose: the fatty acids, which give acetyl-CoA, cannot (apart from the last three carbons of odd-numbered chains).' },
    { key: 'dhap', name: 'Dihydroxyacetone phosphate', kind: 'three carbons · the other half', color: [0.25, 0.4, 0.55], at: [1.0, 0.0],
      clue: 'The isomer of the other three-carbon half, with which it is freely interconverted. It is where the backbone of fat joins the pathway.',
      description: 'The other three-carbon sugar phosphate; triose phosphate isomerase interconverts the two. Glycerol enters here.' },
    { key: 'fbp', name: 'Fructose 1,6-bisphosphate', kind: 'six carbons, two phosphates', color: [0.25, 0.5, 0.5], at: [0.1, 1.25],
      clue: 'The six-carbon sugar with a phosphate at each end. In glycolysis making it is the committed step; here one of its phosphates is simply cut off by a different enzyme, the main control point of the pathway.',
      description: 'Made by joining the two three-carbon sugar phosphates. Fructose 1,6-bisphosphatase then removes the phosphate from carbon 1: the second bypass, going round phosphofructokinase-1, and the rate-limiting step of gluconeogenesis. It is inhibited by AMP and by fructose 2,6-bisphosphate, the very signals that activate glycolysis, so the two pathways are never both on. Glucagon lowers fructose 2,6-bisphosphate; insulin raises it.' },
    { key: 'f6p', name: 'Fructose 6-phosphate', kind: 'six carbons, one phosphate', color: [0.3, 0.42, 0.6], at: [0.1, 2.45],
      clue: 'The six-carbon sugar left when one of the two charged end groups has been cut off. A single rearrangement turns it into the last intermediate before the product.',
      description: 'An isomerase rearranges it to glucose 6-phosphate (the same reversible enzyme as in glycolysis).' },
    { key: 'g6p', name: 'Glucose 6-phosphate', kind: 'six carbons, one phosphate · trapped in the cell', color: [0.35, 0.35, 0.6], at: [0.1, 3.65],
      clue: 'The sugar the pathway makes, still carrying the charged group that keeps it inside the cell. Only organs with the enzyme that removes that group can release it into the blood: muscle cannot.',
      description: 'Glucose with a phosphate on carbon 6, which cannot cross the cell membrane. Glucose 6-phosphatase, in the endoplasmic reticulum of liver (and kidney) cells, removes the phosphate: the third bypass, going round hexokinase. Muscle lacks this enzyme, so muscle glycogen can feed only the muscle itself. Its absence in the liver is von Gierke disease (severe fasting hypoglycaemia).' },
    { key: 'glucose', name: 'Glucose', kind: `six carbons · ${N.GLUCOSE.join(' × ')} nm`, color: [0.3, 0.42, 0.6], at: [0.1, 4.85],
      clue: 'The product: free sugar released into the blood by the liver, to feed the brain and red blood cells when no food is coming in and the glycogen store is used up.',
      description: 'Free glucose leaves the liver cell (through GLUT2) for the blood. After about a day of fasting, when liver glycogen is gone, gluconeogenesis supplies nearly all the blood glucose that the brain and red cells need. Making one glucose from two pyruvates costs 4 ATP, 2 GTP and 2 NADH; glycolysis gives back only 2 ATP, so the pathway runs only when the liver is burning fat to pay for it. Shown in its ring form, as it is in water.' },
  ],
  elements: {
    O: { name: 'Oxygen atoms', kind: 'in hydroxyl, carboxyl and phosphate groups', color: [0.6, 0.2, 0.2],
      clue: 'The element that makes these molecules sugars and acids and lets them dissolve in water: one on nearly every carbon.',
      description: 'A sugar has an oxygen on nearly every carbon, as hydroxyl groups, which is why it dissolves so well in water; the acids carry two on their end carbon (a carboxyl group). Each phosphate group has four, one of them the oxygen that joins it to the carbon. Hydrogens are not shown.' },
    P: { name: 'Phosphorus atoms', kind: 'one at the centre of each phosphate group', color: [0.62, 0.42, 0.1],
      clue: 'The centre of each of the charged groups that trap these intermediates inside the cell. Two of the three bypass steps do nothing but cut such a group off with water.',
      description: 'Each marks a phosphate group. Phosphates keep the intermediates inside the cell. In glycolysis they are put on by kinases using ATP; in gluconeogenesis two of them are removed by phosphatases with water, giving no ATP back, which is what makes these steps run in the new direction.' },
    N: { name: 'Nitrogen atom', kind: 'the amino group of alanine', color: [0.2, 0.3, 0.65],
      clue: 'The single atom here that is not carbon, oxygen or phosphorus. It has to be removed, and sent off to be excreted, before its molecule can enter the pathway.',
      description: 'Alanine carries one amino group. It is passed to alpha-ketoglutarate by a transaminase and ends in urea. In prolonged fasting, the nitrogen in the urine measures how much muscle protein is being used to make glucose.' },
  },
  tracks: [
    { id: 'path', name: 'Gluconeogenesis', kind: 'in the liver · mitochondrion, cytosol, endoplasmic reticulum', color: [0.45, 0.45, 0.5],
      arrows: [[[-1.5, -4.15], [-1.05, -3.6]], [[-0.1, -4.15], [-0.6, -3.6]], [[-0.8, -0.85], [-0.8, -0.3]], [[-0.7, 0.3], [-0.25, 0.9]], [[0.9, 0.3], [0.45, 0.9]], [[1.8, -0.85], [1.25, -0.3]], [[0.1, 2.75], [0.1, 3.3]]],
      clue: 'The whole route from three-carbon acids up to free sugar, run mainly by the liver during fasting, and paid for by burning fat.',
      description: 'The making of new glucose from things that are not carbohydrate: lactate, amino acids (above all alanine) and glycerol. It happens in the liver, and in the kidney during long fasts. It is not glycolysis backwards: seven steps are shared and reversible, but the three irreversible steps of glycolysis are bypassed by four different enzymes. Glucagon, adrenaline and cortisol switch it on; insulin switches it off. Alcohol blocks it by using up NAD+, which is why drinking without eating can cause hypoglycaemia. Only the main intermediates are shown.' },
    { id: 'bypass', name: 'The three bypasses', kind: 'four enzymes that glycolysis does not use', color: [0.55, 0.3, 0.3],
      arrows: [[[-0.8, -3.05], [-0.8, -2.5]], [[-0.8, -1.95], [-0.8, -1.4]], [[0.1, 1.6], [0.1, 2.15]], [[0.1, 3.95], [0.1, 4.5]]],
      clue: 'The steps that differ from glycolysis: the places where a reaction that cannot be reversed has to be gone round by other enzymes. These are where the pathway is controlled.',
      description: 'Glycolysis has three irreversible steps. Gluconeogenesis goes round each: pyruvate to phosphoenolpyruvate by pyruvate carboxylase and PEP carboxykinase (round pyruvate kinase); fructose 1,6-bisphosphate to fructose 6-phosphate by fructose 1,6-bisphosphatase (round phosphofructokinase-1); glucose 6-phosphate to glucose by glucose 6-phosphatase (round hexokinase). Because each direction has its own enzyme at these points, the cell can switch one pathway on and the other off.' },
  ],
};

function gluconeogenesis(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the gluconeogenesis scene needs its file of real molecules');
  const parts = pathway(scan, spec);
  const facts = [
    `Scale: ${(N.U * 1e9 / 1e6).toFixed(0)} million times life size for each molecule. A carbon-carbon single bond in them is ${N.BOND} nm; glucose is ${N.GLUCOSE.join(' by ')} nm. Read from the bottom up: the three starting materials, then pyruvate, and so to glucose at the top.`,
    'Real, not drawn: each molecule\'s atoms are placed from coordinates measured in a crystal structure in the Protein Data Bank (through its dictionary of chemical components), so each is shown in one real shape, in most cases the one it had when bound to a protein (glucose 6-phosphate was bound to an RNA molecule, and the lactate comes from a structure of the ribosome). For alanine and glyceraldehyde 3-phosphate the dictionary gives measured coordinates without naming the entry. Hydrogens are not shown: X-rays rarely see them.',
    'A diagram: where the molecules stand and the arrows between them. In the cell they are dissolved and tumbling. Each molecule\'s part is its carbon atoms and bonds; the oxygens, phosphorus atoms and the nitrogen are parts of their own.',
    'Cost: 2 pyruvate + 4 ATP + 2 GTP + 2 NADH → 1 glucose. Glycolysis the other way yields 2 ATP and 2 NADH.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'gluconeogenesis', title: 'Making glucose: gluconeogenesis', view: [0, 0.05, 1], build: gluconeogenesis,
  names: ["Lactate", "Alanine", "Pyruvate", "Oxaloacetate", "Phosphoenolpyruvate", "Glyceraldehyde 3-phosphate", "Glycerol", "Dihydroxyacetone phosphate", "Fructose 1,6-bisphosphate", "Fructose 6-phosphate", "Glucose 6-phosphate", "Glucose", "Oxygen atoms", "Phosphorus atoms", "Nitrogen atom", "Gluconeogenesis", "The three bypasses"],
  of: () => false,
  blurb: 'How the liver makes new glucose from lactate, alanine and glycerol during fasting, shown with the real shapes of the molecules: up from pyruvate to glucose, with the three steps where the route departs from glycolysis.',
};
