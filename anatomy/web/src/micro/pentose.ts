import * as THREE from 'three';
import { pathway, type PathSpec, type MicroScene } from './kit.ts';

/**
 * The pentose phosphate pathway: making NADPH and ribose 5-phosphate from glucose 6-phosphate. The molecules are
 * real: their atoms are placed from the coordinates of the wwPDB Chemical Component Dictionary (CC0), which copies
 * them from experimental structures in the Protein Data Bank (pipeline/molecules/small.py; the entries are listed in
 * pipeline/molecules/small-pentose.json). In nanometres, then enlarged by one factor. Where the molecules stand, and
 * the arrows, are a diagram.
 */
const N = {
  /** metres of the scene per nanometre: 55 million times life size */
  U: 0.055,
  /** a carbon-carbon single bond as it is in these molecules. measured: mean 0.152 nm over the eleven molecules that have one, 0.145 to 0.156 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  BOND: 0.152,
  /** glucose 6-phosphate, along its length and across its ring. measured: 0.90 by 0.43 nm between atom centres (6-O-phosphono-alpha-D-glucopyranose as found in PDB entry 2HO7; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  G6P: [0.9, 0.43] as [number, number],
  /** NADPH, as folded when bound to its protein. measured: 1.29 by 1.00 nm between atom centres (as found in PDB entry 1DGF; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  NADPH: [1.29, 1.0] as [number, number],
};

const spec: PathSpec = {
  U: N.U, prefix: 'micro-pp',
  mols: [
    { key: 'g6p', name: 'Glucose 6-phosphate', kind: `six carbons · ${N.G6P.map((v) => v.toFixed(2)).join(' × ')} nm · where the pathway leaves glycolysis`, color: [0.35, 0.35, 0.6], at: [-1.3, 4.6],
      clue: 'The starting sugar, shared with glycolysis and the glycogen store. Its first carbon is oxidized by the rate-limiting enzyme of this route, the enzyme whose lack is the commonest enzyme deficiency in humans.',
      description: 'Glucose 6-phosphate dehydrogenase (G6PD) oxidizes carbon 1, passing a hydride (a hydrogen nucleus with two electrons) to NADP+. The product is a lactone, not shown, which lactonase opens to 6-phosphogluconate. This first step is the committed, rate-limiting and irreversible one. It is inhibited by NADPH, so that the flow follows the ratio of NADP+ to NADPH and the pathway runs only as fast as NADPH is used; insulin increases the amount of the enzyme. Shown in its ring form.' },
    { key: 'pg6', name: '6-Phosphogluconate', kind: 'six carbons · a sugar acid', color: [0.5, 0.3, 0.5], at: [-1.3, 3.3],
      clue: 'The sugar acid formed when the first carbon of the starting sugar has been oxidized from an aldehyde to a carboxyl group. The next enzyme oxidizes it again, and that first carbon leaves as a gas.',
      description: 'Glucose 6-phosphate with carbon 1 oxidized to a carboxyl group. 6-Phosphogluconate dehydrogenase then oxidizes carbon 3 and removes carbon 1 as CO2 (an oxidative decarboxylation), making the second NADPH and the five-carbon sugar ribulose 5-phosphate. Shown as an open chain.' },
    { key: 'co2', name: 'Carbon dioxide', kind: 'carbon 1 of the glucose, lost', color: [0.4, 0.4, 0.42], at: [-0.35, 2.55],
      clue: 'The gas given off at the second oxidation. Its loss is what turns a hexose into a pentose, and one leaves for each sugar that enters.',
      description: 'Released by 6-phosphogluconate dehydrogenase: it is carbon 1 of the glucose 6-phosphate. One CO2 is lost, and two NADPH are made, for each glucose 6-phosphate that passes through the oxidative phase. Unlike the CO2 of the citric acid cycle it is made in the cytosol, and the pathway uses no oxygen.' },
    { key: 'ru5p', name: 'Ribulose 5-phosphate', kind: 'five carbons · a ketose · the end of the oxidative phase', color: [0.25, 0.5, 0.45], at: [-1.3, 1.9],
      clue: 'The five-carbon keto sugar in which the one-way steps end. Two reversible enzymes turn it into its two isomers: an aldose for nucleotides, and the ketose that the carbon-shuffling enzymes need.',
      description: 'The product of the oxidative phase: a five-carbon ketose, with its carbonyl on carbon 2. Ribose 5-phosphate isomerase turns it into the aldose ribose 5-phosphate; ribulose 5-phosphate 3-epimerase inverts carbon 3 to give xylulose 5-phosphate. Both reactions are freely reversible. Shown as an open chain.' },
    { key: 'r5p', name: 'Ribose 5-phosphate', kind: 'five carbons · an aldose · the sugar of nucleotides', color: [0.3, 0.42, 0.6], at: [-2.0, 0.35],
      clue: 'The five-carbon aldose from which the cell builds its nucleotides, and so RNA, DNA, ATP and the coenzymes NAD and FAD. A dividing cell can make it from intermediates of glycolysis without making any NADPH.',
      description: 'The sugar of nucleotides. It is activated to PRPP (phosphoribosyl pyrophosphate), on which the purine ring is built and to which the pyrimidine ring is attached; the deoxyribose of DNA is made later, from finished ribonucleotides. A cell that needs ribose but not NADPH makes it by running the non-oxidative phase backwards from fructose 6-phosphate and glyceraldehyde 3-phosphate. Shown in the open-chain form that this record holds; in water most of it closes into the five-membered ring found in nucleotides.' },
    { key: 'xu5p', name: 'Xylulose 5-phosphate', kind: 'five carbons · a ketose · the donor of two carbons', color: [0.5, 0.42, 0.22], at: [-0.6, 0.35],
      clue: 'A five-carbon ketose that differs from its precursor only in the arrangement at the third carbon. It gives up a two-carbon piece to the enzyme that depends on thiamine.',
      description: 'The epimer of ribulose 5-phosphate at carbon 3, and the donor of two-carbon units for transketolase. Transketolase, which needs thiamine pyrophosphate (from vitamin B1), moves two carbons from this ketose to an aldose; transaldolase, which needs no cofactor, moves three. The activity of transketolase in red blood cells is the laboratory test for thiamine deficiency, as in alcoholism with Wernicke-Korsakoff syndrome. Shown as an open chain.' },
    { key: 'f6p', name: 'Fructose 6-phosphate', kind: 'six carbons · returns to glycolysis', color: [0.3, 0.5, 0.3], at: [-2.0, -1.45],
      clue: 'A six-carbon ketose, an intermediate of glycolysis, into which most of the carbon of unwanted pentoses is rebuilt.',
      description: 'One of the two products of the non-oxidative phase, and an intermediate of glycolysis and gluconeogenesis. Three pentose phosphates (15 carbons) are rearranged into two fructose 6-phosphates and one glyceraldehyde 3-phosphate (12 and 3 carbons), by way of the seven-carbon sedoheptulose 7-phosphate and the four-carbon erythrose 4-phosphate, which are not shown. It can be turned back into glucose 6-phosphate and sent through the oxidative phase again, which is how a cell that needs only NADPH can oxidize a glucose 6-phosphate completely to CO2. Shown in its ring form.' },
    { key: 'g3p', name: 'Glyceraldehyde 3-phosphate', kind: 'three carbons · returns to glycolysis', color: [0.55, 0.35, 0.25], at: [-0.6, -1.45],
      clue: 'The three-carbon aldose, also an intermediate of glycolysis, left behind each time the thiamine-dependent enzyme takes two carbons from a five-carbon ketose.',
      description: 'The other product returned to glycolysis: what remains of xylulose 5-phosphate when transketolase has taken its top two carbons. Because every reaction of the non-oxidative phase is reversible, and this and fructose 6-phosphate are intermediates of glycolysis, the two pathways exchange carbon in either direction, according to whether the cell needs NADPH, ribose or ATP.' },
    { key: 'nadp', name: 'NADP+', kind: 'the oxidized carrier · NAD+ with one more phosphate', color: [0.42, 0.42, 0.25], at: [1.3, 4.6],
      clue: 'The empty electron carrier of biosynthesis. It differs from the carrier used in burning fuel only by one extra charged group on a ribose, which is enough for enzymes to tell the two apart.',
      description: 'Nicotinamide adenine dinucleotide phosphate in its oxidized form: NAD+ with a phosphate on carbon 2 of the ribose of its adenosine. The extra phosphate does not change the chemistry but lets enzymes tell the two coenzymes apart, so that the cell keeps two pools: NAD mostly oxidized (NAD+), ready to take electrons from fuels, and NADP mostly reduced (NADPH), ready to give electrons for synthesis. Its nicotinamide ring comes from niacin (vitamin B3). The supply of NADP+ sets the pace of the pathway.' },
    { key: 'nadph', name: 'NADPH', kind: `the reduced carrier · ${N.NADPH.map((v) => v.toFixed(2)).join(' × ')} nm · reducing power for synthesis and defence`, color: [0.25, 0.45, 0.55], at: [1.3, 2.75],
      clue: 'The loaded electron carrier that this pathway exists to make: two for every sugar oxidized. It supplies electrons for making fatty acids and cholesterol and for destroying peroxide, and it inhibits the rate-limiting enzyme that produces it.',
      description: 'The reduced form, carrying a hydride (a hydrogen nucleus with two electrons) on its nicotinamide ring. NADPH is the cell\'s reducing power for building and for defence: the synthesis of fatty acids, cholesterol and steroid hormones; keeping glutathione reduced; the cytochrome P450 enzymes that detoxify drugs; and, in neutrophils and macrophages, NADPH oxidase, which makes superoxide for the respiratory burst that kills bacteria. NADH, by contrast, carries electrons from fuels to the electron transport chain to make ATP: NADPH is for building, NADH for burning. That is why the pathway is busiest in the liver, fat, the adrenal cortex, the lactating breast and red blood cells.' },
    { key: 'gssg', name: 'Glutathione disulphide (oxidized)', kind: 'two glutathiones joined through their sulphurs', color: [0.5, 0.3, 0.38], at: [1.4, 0.75],
      clue: 'Two tripeptides joined by a bridge between their sulphurs: the spent form of the cell\'s main antioxidant, left when it has destroyed a molecule of hydrogen peroxide. NADPH is needed to split it again.',
      description: 'Formed when glutathione peroxidase, a selenium enzyme, uses two glutathiones to reduce hydrogen peroxide to water. Glutathione reductase then uses NADPH to break the disulphide bond and restore the two reduced glutathiones. A red blood cell has no mitochondria, so the pentose phosphate pathway is its only source of NADPH for this. Often written GSSG.' },
    { key: 'gsh', name: 'Glutathione (reduced)', kind: 'a tripeptide with a free thiol · two are made from each disulphide', color: [0.3, 0.48, 0.35], at: [1.4, -0.95], also: [[1.4, -1.8]],
      clue: 'A tripeptide whose free sulphur-hydrogen group gives up electrons to destroy hydrogen peroxide. Red blood cells that cannot keep it in this state burst when exposed to oxidant drugs, infections or fava beans.',
      description: 'Glutamate, cysteine and glycine, with the thiol of the cysteine as its working group; often written GSH. It removes hydrogen peroxide and keeps the thiol groups of proteins such as haemoglobin reduced. In glucose 6-phosphate dehydrogenase deficiency, which is X-linked recessive and the commonest enzyme deficiency in humans, red cells cannot make enough NADPH to keep glutathione reduced. After oxidant drugs (primaquine, sulphonamides, dapsone), infections or fava beans, their haemoglobin is oxidized and precipitates as Heinz bodies, and the cells are destroyed: an acute haemolytic anaemia. The deficiency is common where malaria is, because it gives some protection against it.' },
  ],
  elements: {
    O: { name: 'Oxygen atoms', kind: 'in hydroxyl, carbonyl, carboxyl and phosphate groups', color: [0.6, 0.2, 0.2],
      clue: 'The element that the first carbon gains at each oxidation: an aldehyde becomes an acid, and then leaves as a gas that holds two of them.',
      description: 'Oxidation here means losing electrons to NADP+: carbon 1 gains bonds to oxygen, going from aldehyde to carboxyl group to CO2. The other oxygens are the hydroxyl groups of the sugars, the carbonyl that makes each sugar an aldose (on carbon 1) or a ketose (on carbon 2), and the four of each phosphate. Hydrogens are not shown.' },
    P: { name: 'Phosphorus atoms', kind: 'one at the centre of each phosphate group', color: [0.62, 0.42, 0.1],
      clue: 'The centre of each charged group: one on every sugar of this route, and three in the electron carrier, the third being all that tells it from the carrier used in burning fuel.',
      description: 'Every sugar of the pathway carries one phosphate, which keeps it in the cell. NADP+ and NADPH have three: two in the bridge between their two nucleotides, as in NAD+, and the extra one on the ribose of the adenosine half. No ATP is made or used in the pathway itself.' },
    N: { name: 'Nitrogen atoms', kind: 'in the rings of the coenzyme and in glutathione', color: [0.2, 0.3, 0.65],
      clue: 'Absent from every sugar here. It marks the two ring systems of the electron carrier, one of them the vitamin-derived ring that accepts the electrons, and the peptide bonds of the antioxidant tripeptide.',
      description: 'The sugar phosphates contain none. NADP+ and NADPH have seven each: five in adenine, one in the nicotinamide ring (the hydride is carried on the carbon opposite it), and one in the amide group beside that ring. Glutathione has three, one from each of its amino acids.' },
    S: { name: 'Sulphur atoms', kind: 'the thiol of each glutathione', color: [0.6, 0.55, 0.15],
      clue: 'The working end of the antioxidant tripeptide: free when it is ready for use, joined to its twin in a bridge when it is spent.',
      description: 'The sulphur of the cysteine in glutathione. As a free thiol (-SH) it can give up a hydrogen atom (a proton and an electron); two oxidized glutathiones are joined through their sulphurs by a disulphide bond, the same kind of bond that links cysteines in proteins. NADPH supplies the electrons that break it again.' },
  },
  tracks: [
    { id: 'oxidative', name: 'Oxidative phase', kind: 'irreversible · 2 NADPH and 1 CO2 for each glucose 6-phosphate · in the cytosol', color: [0.55, 0.3, 0.3],
      arrows: [[[-1.3, 4.22], [-1.3, 3.8]], [[-1.3, 2.92], [-1.3, 2.5]], [[-1.25, 2.72], [-0.75, 2.6]], [[1.3, 4.02], [1.3, 3.6]], [[0.75, 2.1], [0.3, 1.2], [0.45, 0.15], [1.1, -0.12]], [[1.4, 0.05], [1.4, -0.3]]],
      clue: 'The one-way first part of the route: two oxidations and the loss of one carbon, giving two loaded electron carriers for each sugar that enters. The carrier it makes is also what holds it back.',
      description: 'Glucose 6-phosphate + 2 NADP+ + water → ribulose 5-phosphate + 2 NADPH + CO2, in the cytosol, by three enzymes: glucose 6-phosphate dehydrogenase, lactonase and 6-phosphogluconate dehydrogenase. It is irreversible and is controlled at glucose 6-phosphate dehydrogenase, the rate-limiting enzyme, which NADPH inhibits and insulin induces. The arrows on the right belong with it: NADP+ is loaded to NADPH (once at each oxidation), and NADPH is then spent, here on turning glutathione disulphide back into two glutathiones. That last reaction, by glutathione reductase, is a use of the NADPH and not a step of the pathway.' },
    { id: 'nonoxidative', name: 'Non-oxidative phase', kind: 'reversible · transketolase (thiamine) and transaldolase', color: [0.3, 0.42, 0.55],
      arrows: [[[-1.447, 1.268], [-1.747, 0.848]], [[-1.893, 0.952], [-1.593, 1.372]], [[-1.153, 1.268], [-0.853, 0.848]], [[-0.707, 0.952], [-1.007, 1.372]], [[-1.9, -0.05], [-1.5, -0.33]], [[-0.7, -0.05], [-1.1, -0.33]], [[-1.4, -0.58], [-1.8, -0.86]], [[-1.2, -0.58], [-0.8, -0.86]]],
      clue: 'The reversible second part: an isomerase, an epimerase and two enzymes that move two- and three-carbon pieces from one sugar to another, one of them needing thiamine. It lets the cell make pentoses for nucleotides or send their carbon back to glycolysis, whichever it needs.',
      description: 'Ribulose 5-phosphate is turned into ribose 5-phosphate (isomerase) and xylulose 5-phosphate (epimerase). Transketolase, which needs thiamine pyrophosphate (vitamin B1), and transaldolase then rearrange three pentose phosphates into two fructose 6-phosphates and one glyceraldehyde 3-phosphate. Every step is reversible, and none makes or uses ATP or NADPH, so the direction follows need: a dividing cell that wants ribose runs it backwards from glycolysis, and a cell that wants only NADPH returns the pentoses to glycolysis. The seven-carbon and four-carbon sugars made on the way are not shown.' },
  ],
};

function pentose(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the pentose phosphate scene needs its file of real molecules');
  const parts = pathway(scan, spec);
  const facts = [
    `Scale: ${(N.U * 1e9 / 1e6).toFixed(0)} million times life size for each molecule. A carbon-carbon single bond in them is ${N.BOND} nm; glucose 6-phosphate is ${N.G6P.map((v) => v.toFixed(2)).join(' by ')} nm and NADPH ${N.NADPH.map((v) => v.toFixed(2)).join(' by ')} nm. Read down the left side: glucose 6-phosphate, the two oxidations, then the three pentose phosphates and the two sugars returned to glycolysis. On the right, NADP+ becomes NADPH, which is spent on keeping glutathione reduced.`,
    'Real, not drawn: each molecule\'s atoms are placed from coordinates measured in a crystal structure in the Protein Data Bank (through its dictionary of chemical components), so each is shown in one real shape, in most cases the one it had when bound to a protein (glucose 6-phosphate was bound to an RNA molecule). That is why NADP+ and NADPH look differently folded: they come from two different proteins, and the difference is not caused by the reduction. For glyceraldehyde 3-phosphate the dictionary gives measured coordinates without naming the entry. One exception: the carbon dioxide is drawn from the dictionary\'s computed coordinates (straight, as the free molecule is), because its measured set is of a bent group bonded to an enzyme.',
    'Hydrogens are not shown: X-rays do not see them. So the hydrogen that NADPH carries, and the hydrogens on the sulphur of glutathione, are missing, and NADP+ and NADPH have the same atoms here. Glucose 6-phosphate and fructose 6-phosphate are in their ring forms; 6-phosphogluconate, the three pentose phosphates and glyceraldehyde 3-phosphate are open chains, as the dictionary holds them.',
    'A diagram: where the molecules stand and the arrows between them. NADP+ and NADPH are shown once, though one NADP+ is reduced at each of the two oxidations; glutathione is shown twice because one disulphide gives two. Left out: the enzymes, the lactone between glucose 6-phosphate and 6-phosphogluconate, sedoheptulose 7-phosphate and erythrose 4-phosphate, and the hydrogen peroxide that glutathione destroys. Each molecule\'s part is its carbon atoms and bonds; the oxygens, phosphorus atoms, nitrogens and sulphurs are parts of their own.',
    'In sum: glucose 6-phosphate + 2 NADP+ + water → ribulose 5-phosphate + 2 NADPH + CO2 (one way); 3 pentose phosphates ⇄ 2 fructose 6-phosphate + glyceraldehyde 3-phosphate (either way).',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'pentose', title: 'The pentose phosphate pathway: NADPH and ribose', view: [0, 0.05, 1], build: pentose,
  names: ["Glucose 6-phosphate", "6-Phosphogluconate", "Carbon dioxide", "Ribulose 5-phosphate", "Ribose 5-phosphate", "Xylulose 5-phosphate", "Fructose 6-phosphate", "Glyceraldehyde 3-phosphate", "NADP+", "NADPH", "Glutathione disulphide (oxidized)", "Glutathione (reduced)", "Oxygen atoms", "Phosphorus atoms", "Nitrogen atoms", "Sulphur atoms", "Oxidative phase", "Non-oxidative phase"],
  of: () => false,
  blurb: 'How the cell makes NADPH for building and for defence, and ribose for nucleotides, shown with the real shapes of the molecules: the two one-way oxidations of glucose 6-phosphate, the reversible shuffling of sugars back to glycolysis, and NADPH at work keeping glutathione reduced.',
};
