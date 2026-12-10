import * as THREE from 'three';
import { pathway, type PathSpec, type MicroScene } from './kit.ts';

/**
 * Glycolysis and the citric acid cycle, shown with the real shapes of their main intermediates. The molecules are
 * real: their atoms are placed from the coordinates of the wwPDB Chemical Component Dictionary (CC0), which copies
 * them from experimental structures in the Protein Data Bank; carbon dioxide is taken straight from a Protein Data
 * Bank entry (pipeline/molecules/metabolism.py says why; the entries are listed in
 * pipeline/molecules/small-metabolism.json). In nanometres, then enlarged by one factor. Where the molecules stand,
 * and the arrows, are a diagram.
 */
const N = {
  /** metres of the scene per nanometre: 55 million times life size */
  U: 0.055,
  /** a carbon-carbon single bond as it is in these molecules. measured: mean 0.152 nm over the twelve molecules that have one, 0.144 to 0.156 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  BOND: 0.152,
  /** glucose, across its ring and its side group. measured: 0.63 by 0.44 nm between atom centres (alpha-D-glucopyranose, the reducing-end glucose unit of the maltose in PDB entry 1ANF; our measurement) */
  GLUCOSE: [0.63, 0.44] as [number, number],
  /** acetyl-CoA, its length and its width as it is folded here. measured: 1.92 by 1.04 nm between atom centres (as found bound to citrate synthase in PDB entry 4CSC; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  ACETYL_COA: [1.92, 1.04] as [number, number],
  /** carbon to oxygen in carbon dioxide, as it is in the structure the molecule is taken from. measured: 0.122 nm for both bonds, and 180 degrees between them (the carbon dioxide in the active site of human carbonic anhydrase II, PDB entry 3D92, X-ray, 1.1 Å; our measurement; https://www.rcsb.org/structure/3D92). The value for the free gas is 116.3 pm (Wikipedia, Carbon dioxide; https://en.wikipedia.org/wiki/Carbon_dioxide) */
  CO: 0.122,
};

const spec: PathSpec = {
  U: N.U, prefix: 'micro-mb',
  mols: [
    { key: 'glucose', name: 'Glucose', kind: `six carbons · ${N.GLUCOSE.join(' × ')} nm`, color: [0.3, 0.42, 0.6], at: [0, 4.6],
      clue: 'The six-carbon sugar the pathway starts from. It is phosphorylated the moment it enters the cell, which traps it there and costs the first ATP.',
      description: 'A six-carbon sugar, the starting point. It enters the cell through a GLUT transporter and is at once phosphorylated by hexokinase (glucokinase in the liver), which traps it inside: the first ATP spent. Shown in its ring form, as it is in water.' },
    { key: 'fbp', name: 'Fructose 1,6-bisphosphate', kind: 'six carbons, two phosphates', color: [0.25, 0.5, 0.5], at: [0, 3.55],
      clue: 'The product of the committed, rate-limiting step, which spends the second ATP. The enzyme that makes it is switched off by ATP and citrate and on by AMP. It is then split into two halves.',
      description: 'Phosphofructokinase-1 adds a second phosphate, spending the second ATP. This is the committed and rate-limiting step of glycolysis: the enzyme is inhibited by ATP and citrate (signs that the cell has energy) and activated by AMP and by fructose 2,6-bisphosphate (which insulin raises). Aldolase then splits the six carbons into two three-carbon pieces.' },
    { key: 'g3p', name: 'Glyceraldehyde 3-phosphate', kind: 'three carbons · two of them', color: [0.3, 0.55, 0.35], at: [-0.75, 2.45], also: [[0.75, 2.45, 3.1416]],
      clue: 'One of the two three-carbon halves of the split sugar. Its oxidation is the only step of the cytosolic pathway that reduces NAD+.',
      description: 'The three-carbon sugar phosphate that both halves of the split sugar become, so everything after this happens twice for each glucose. Glyceraldehyde 3-phosphate dehydrogenase oxidizes it and reduces NAD+ to NADH. The cell has little NAD+, so that NADH must be turned back: by the electron transport chain when there is oxygen, by fermentation when there is not.' },
    { key: 'pyr', name: 'Pyruvate', kind: 'three carbons · two of them', color: [0.55, 0.35, 0.2], at: [-0.75, 1.6], also: [[0.75, 1.6]],
      clue: 'The three-carbon end product of the cytosolic pathway, two for each sugar. With oxygen it goes into the mitochondrion; without, it is reduced to lactate so that NAD+ is regenerated.',
      description: 'The end of glycolysis: two for each glucose, with a net gain of 2 ATP and 2 NADH, made in the cytosol without oxygen. With oxygen, pyruvate enters the mitochondrion. Without it, lactate dehydrogenase reduces pyruvate to lactate, regenerating the NAD+ that glycolysis needs (yeast make ethanol and CO2 instead): fermentation, which adds no ATP.' },
    { key: 'acetyl', name: 'Acetyl-CoA', kind: 'two carbons on coenzyme A', color: [0.5, 0.25, 0.5], at: [0, 0],
      clue: 'Two carbons on a carrier: what is left of a three-carbon acid after one carbon has gone as CO2. Fats and some amino acids are also broken down to it, and it cannot be turned back into sugar.',
      description: 'In the mitochondrial matrix the pyruvate dehydrogenase complex removes one carbon as CO2, reduces NAD+ to NADH, and joins the remaining two carbons to coenzyme A. The step is irreversible, which is why fatty acids, which are broken down to acetyl-CoA (beta-oxidation), cannot be made into glucose. The complex needs thiamine (vitamin B1) among its cofactors and is inhibited by its products, acetyl-CoA and NADH. Nearly all of the molecule is coenzyme A; the two carbons are at the bottom here, on the sulphur at the tip of its arm.' },
    { key: 'oaa', name: 'Oxaloacetate', kind: 'four carbons', color: [0.55, 0.3, 0.3], at: [-1.65, -2.7],
      clue: 'The four-carbon acceptor that takes on the two incoming carbons and is made again at the end of every turn: the reason the pathway is a cycle.',
      description: 'A four-carbon acid that accepts the two carbons of acetyl-CoA and is regenerated at the end of each turn, so a little of it serves again and again. It is also where gluconeogenesis starts (pyruvate carboxylase makes it from pyruvate).' },
    { key: 'cit', name: 'Citrate', kind: 'six carbons', color: [0.6, 0.5, 0.15], at: [1.65, -2.7],
      clue: 'Four carbons plus two make six: the first product of the cycle, which gives the cycle one of its names. When it builds up it slows the breakdown of sugar and is sent out to make fat.',
      description: 'Citrate synthase joins acetyl-CoA to oxaloacetate: 2 + 4 = 6 carbons. Citrate is rearranged to isocitrate. When energy is plentiful citrate builds up, leaves the mitochondrion, inhibits phosphofructokinase-1 and supplies the acetyl-CoA for making fatty acids.' },
    { key: 'akg', name: 'Alpha-ketoglutarate', kind: 'five carbons', color: [0.3, 0.5, 0.6], at: [1.65, -4.6],
      clue: 'Five carbons: what is left after the first carbon is lost as CO2 at the rate-limiting step of the cycle. It is also where amino groups are taken on and given up.',
      description: 'Isocitrate dehydrogenase, the rate-limiting enzyme of the cycle, removes the first CO2 and makes the first NADH, leaving five carbons. Alpha-ketoglutarate dehydrogenase (a complex like pyruvate dehydrogenase) then removes the second CO2 and makes the second NADH. Alpha-ketoglutarate also accepts amino groups to become glutamate (transamination).' },
    { key: 'suc', name: 'Succinate', kind: 'four carbons', color: [0.3, 0.55, 0.3], at: [0, -5.55],
      clue: 'Four carbons, formed in the one step of the cycle that makes GTP directly. The enzyme that oxidizes it sits in the inner membrane and is itself complex II of the electron transport chain.',
      description: 'Succinyl-CoA is converted to succinate, making one GTP (equivalent to ATP) by substrate-level phosphorylation. Succinate dehydrogenase, which is complex II of the electron transport chain and sits in the inner membrane, then oxidizes succinate to fumarate and makes FADH2.' },
    { key: 'mal', name: 'Malate', kind: 'four carbons', color: [0.5, 0.4, 0.55], at: [-1.65, -4.6],
      clue: 'Four carbons, made by adding water to fumarate. Its oxidation gives the last NADH of the turn and restores the acceptor. It also shuttles the electrons of cytosolic NADH into the mitochondrion.',
      description: 'Fumarate takes on water to become malate; malate dehydrogenase oxidizes malate to oxaloacetate, making the third NADH of the turn and closing the cycle. The malate-aspartate shuttle uses the same reaction to carry the electrons of cytosolic NADH into the mitochondrion.' },
    { key: 'co2', name: 'Carbon dioxide', kind: 'six for each glucose · four are shown', color: [0.35, 0.35, 0.4], at: [-1.3, 1.1], also: [[1.3, 1.1], [2.25, -3.65], [1.3, -5.75]],
      clue: 'A single atom of the fuel\'s skeleton joined to two oxygens, given off once on the way into the cycle and twice in each turn. It is the waste gas of the lungs, and all six atoms of the sugar\'s skeleton end as it.',
      description: 'One is released when pyruvate becomes acetyl-CoA and two in each turn of the cycle: three for each pyruvate, six for each glucose. All six carbons of glucose leave as the CO2 we breathe out. The oxygen we breathe in is not used here: it is used at the end of the electron transport chain, to make water.' },
    { key: 'nadh', name: 'NADH and FADH2', kind: 'the two electron carriers · NADH above, FADH2 below', color: [0.52, 0.5, 0.4], at: [0, -3.65],
      clue: 'The carriers that take the electrons removed from the fuel to the chain in the inner membrane. Ten of one kind and two of the other are made from each sugar.',
      description: 'The electrons stripped from the fuel are carried as NADH and FADH2 to the electron transport chain. For each glucose: 10 NADH (2 in glycolysis, 2 on the way into the cycle, 6 in the cycle) and 2 FADH2. Each NADH yields about 2.5 ATP and each FADH2 about 1.5. The cycle is drawn once here but turns twice for each glucose. High NADH slows the cycle. One of each is shown, with the ring that carries the electrons on the left, turned to face you: the single ring of nicotinamide (from niacin, vitamin B3) in NADH, the three joined rings of the flavin (from riboflavin, vitamin B2) in FADH2.' },
  ],
  elements: {
    O: { name: 'Oxygen atoms', kind: 'in hydroxyl, carbonyl, carboxyl and phosphate groups · and in carbon dioxide', color: [0.6, 0.2, 0.2],
      clue: 'The element that makes these molecules sugars and acids: one on nearly every carbon of the sugar, two on each acid end, four in every charged group, and two on each carbon that leaves as waste gas.',
      description: 'A sugar has an oxygen on nearly every carbon (hydroxyl groups), which is why it dissolves so well in water; the acids of the cycle carry two on each end carbon (a carboxyl group); each phosphate group brings four. Burning the fuel means oxidizing its carbons step by step until each holds two oxygens and nothing else: carbon dioxide. Those oxygens come from the fuel itself and from water, not from the air. Hydrogens are not shown.' },
    P: { name: 'Phosphorus atoms', kind: 'one at the centre of each phosphate group', color: [0.62, 0.42, 0.1],
      clue: 'The centre of each charged group. Two of the groups are put on the sugar at the cost of two ATP; later each three-carbon piece carries two, and hands both to ADP. Their charge also keeps the intermediates inside the cell.',
      description: 'Each marks a phosphate group: one phosphorus with four oxygens round it. The two on fructose 1,6-bisphosphate come from ATP (the investment phase). Each three-carbon piece then picks up a second, inorganic phosphate, and hands both to ADP (the payoff phase): four ATP made for two spent, a net gain of two. Making ATP in this way, by passing a phosphate straight from a substrate to ADP, is substrate-level phosphorylation; it needs no membrane and no oxygen. For each glucose it gives a net 2 ATP in glycolysis (4 made, 2 spent) and 2 GTP in the cycle. The other 26 to 28 of the roughly 30 to 32 come from the NADH and FADH2 by oxidative phosphorylation. Red blood cells, which have no mitochondria, live on the two from glycolysis. The carriers have phosphates of their own: three in coenzyme A, two each in NADH and FADH2.' },
    N: { name: 'Nitrogen and sulphur atoms', kind: 'only in the carriers: coenzyme A, NADH and FADH2', color: [0.2, 0.3, 0.65],
      clue: 'Found here only in the three large carrier molecules, never in the fuel. One of them, a larger ball than the rest, is the hook that the two-carbon unit hangs from.',
      description: 'All are nitrogens but one. The nitrogens are in the adenine that coenzyme A, NADH and FADH2 all contain (on the right in the two carriers of electrons), in the two amide links of the arm of coenzyme A, in the nicotinamide of NADH and in the three-ring flavin of FADH2. The one sulphur is the larger ball at the tip of the arm of coenzyme A: the acetyl group is joined to it by a thioester, an energy-rich bond, and breaking that bond is what drives the first step of the cycle. Glucose, pyruvate and the acids of the cycle contain neither element.' },
  },
  tracks: [
    { id: 'gly', name: 'Glycolysis', kind: 'ten steps in the cytosol', color: [0.45, 0.45, 0.5],
      arrows: [[[0, 4.2], [0, 3.9]], [[-0.35, 3.13], [-0.62, 2.9]], [[0.35, 3.13], [0.62, 2.9]], [[-0.75, 2.17], [-0.75, 1.95]], [[0.75, 2.17], [0.75, 1.95]]],
      clue: 'The first stage: ten steps in the cytosol of every cell, needing no oxygen and no organelle, that split one sugar into two three-carbon acids.',
      description: 'Ten enzyme steps in the cytosol of every cell, needing no oxygen: glucose + 2 NAD+ + 2 ADP + 2 phosphate → 2 pyruvate + 2 NADH + 2 ATP. Three steps are irreversible and regulated (hexokinase, phosphofructokinase-1, pyruvate kinase); gluconeogenesis, in the liver, goes round them with different enzymes. Insulin speeds glycolysis; glucagon slows it in the liver. Only the main intermediates are shown.' },
    { id: 'link', name: 'Pyruvate oxidation (the link step)', kind: 'into the mitochondrial matrix', color: [0.5, 0.4, 0.45],
      arrows: [[[-0.75, 1.4], [-0.42, 1.12]], [[0.75, 1.4], [0.42, 1.12]], [[0, -1.27], [0, -1.6]]],
      clue: 'The step between the two pathways, where the fuel crosses into the organelle and is cut from three carbons to two.',
      description: 'Pyruvate is carried across the inner mitochondrial membrane and oxidized by the pyruvate dehydrogenase complex: pyruvate + NAD+ + CoA → acetyl-CoA + NADH + CO2, twice for each glucose. This step joins glycolysis to the cycle and commits the carbons to being burned or made into fat.' },
    { id: 'cycle', name: 'Citric acid cycle', kind: 'eight steps in the matrix · twice for each glucose', color: [0.5, 0.45, 0.4],
      arrows: [[[-1.45, -2.38], [-0.75, -2.02], [0, -1.9], [0.75, -2.02], [1.3, -2.3]], [[1.65, -3.1], [1.65, -4.15]], [[1.4, -4.95], [0.95, -5.32], [0.6, -5.46]], [[-0.45, -5.5], [-0.9, -5.35], [-1.3, -5.03]], [[-1.65, -4.2], [-1.65, -3.15]]],
      clue: 'Eight steps in the matrix that take in two carbons, give off two as CO2, and return to where they began, having loaded three NADH, one FADH2 and one GTP.',
      description: 'Also called the Krebs or tricarboxylic acid (TCA) cycle: eight steps in the mitochondrial matrix. Each turn takes in one acetyl-CoA and gives 3 NADH, 1 FADH2, 1 GTP and 2 CO2. It uses no oxygen itself but stops without it, because the NADH and FADH2 can then not be re-oxidized by the chain. It is slowed by ATP and NADH and speeded by ADP and calcium. It is the common end of the breakdown of sugars, fats and amino acids.' },
  ],
};

function metabolism(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the metabolism scene needs its file of real molecules');
  const parts = pathway(scan, spec);
  const facts = [
    `Scale: ${(N.U * 1e9 / 1e6).toFixed(0)} million times life size for each molecule. A carbon-carbon bond in them is ${N.BOND} nm; glucose is ${N.GLUCOSE.join(' by ')} nm; acetyl-CoA, folded as it is here, is ${N.ACETYL_COA.join(' by ')} nm; the bonds of carbon dioxide are ${N.CO} nm in the crystal structure it is taken from (0.116 nm in the free gas; the difference comes from the way the crystallographers modelled the molecule, not from any stretching by the enzyme). Where the molecules are set, and the arrows, are a diagram: glycolysis runs down from the top (in the cytosol), the link step leads into the cycle below (in the mitochondrial matrix), which runs clockwise.`,
    'Real, not drawn: each molecule\'s atoms are placed from coordinates measured in a crystal structure in the Protein Data Bank (through its dictionary of chemical components), so each is shown in one real shape, the one it had when bound to a protein; that protein is not always an enzyme of these pathways (and glucose is one half of a maltose, two glucoses joined, held by a bacterial protein that binds sugars), though acetyl-CoA, oxaloacetate and malate are as they lie in citrate synthase. Carbon dioxide is the molecule caught in the active site of human carbonic anhydrase II (entry 3D92); the dictionary\'s own carbon dioxide is a bent group attached to a protein, and was not used. The dictionary does not say which entry its glyceraldehyde 3-phosphate comes from, so for that one molecule neither the method nor the protein can be named. Hydrogens are not shown: X-rays do not see them.',
    'A diagram: where the molecules stand, which way each is turned, and the arrows between them. In the cell they are dissolved and tumbling. Carbon dioxide is set beside each step that gives it off; the two carriers are set in the middle of the cycle only because there is room. Each molecule\'s part is its carbon atoms and bonds; the oxygens, the phosphorus atoms, and the nitrogens together with the one sulphur (in one colour, the sulphur a slightly larger ball), are parts of their own.',
    'Simplified or left out: only the main intermediates are shown (four of the molecules of glycolysis; five of the eight of the cycle, without isocitrate, succinyl-CoA and fumarate). Splitting fructose 1,6-bisphosphate gives one glyceraldehyde 3-phosphate and one dihydroxyacetone phosphate, which is then turned into a second glyceraldehyde 3-phosphate; both halves are shown as that. ATP, ADP, GTP, NAD+, FAD, free coenzyme A and water are not shown. The cycle is shown once, with the two carbon dioxides of one turn, but turns twice for each glucose; one NADH and one FADH2 stand for the twelve carriers made.',
    'Count the carbons: 6 → 6 → 3 + 3 → 3 + 3 → 2 + 2 (and 2 CO2); then in each turn 4 + 2 = 6 → 5 → 4 → 4 → 4. For one glucose in all: 6 CO2, 10 NADH, 2 FADH2, a net 2 ATP and 2 GTP made directly.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'metabolism', title: 'Glycolysis and the citric acid cycle', view: [0, 0.05, 1], build: metabolism,
  names: ["Glucose", "Fructose 1,6-bisphosphate", "Glyceraldehyde 3-phosphate", "Pyruvate", "Acetyl-CoA", "Oxaloacetate", "Citrate", "Alpha-ketoglutarate", "Succinate", "Malate", "Carbon dioxide", "NADH and FADH2", "Oxygen atoms", "Phosphorus atoms", "Nitrogen and sulphur atoms", "Glycolysis", "Pyruvate oxidation (the link step)", "Citric acid cycle"],
  of: () => false,
  blurb: 'The main intermediates in their real shapes, to scale: one six-carbon sugar split into two pyruvates in the cytosol, then burned two carbons at a time in the cycle, loading the carriers that feed the electron transport chain.',
};
