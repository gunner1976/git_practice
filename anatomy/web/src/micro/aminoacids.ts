import * as THREE from 'three';
import { pathway, type PathSpec, type MicroScene } from './kit.ts';

/**
 * Making amino acids: the non-essential ones, each beside the intermediate of glycolysis or of the citric acid cycle
 * that it is made from, with the amino group followed from glutamate. The molecules are real: their atoms are placed
 * from the coordinates of the wwPDB Chemical Component Dictionary (CC0), which copies them from experimental
 * structures in the Protein Data Bank (pipeline/molecules/aminoacids.py, which takes the atoms from small.py and only
 * turns each molecule, so that an amino acid lies the same way round as the molecule it is made from; the entries are
 * listed in pipeline/molecules/small-aminoacids.json). In nanometres, then enlarged by one factor. Where the molecules
 * stand, and the arrows, are a diagram. The scene nitrogen.ts shows the same reactions run the other way, to dispose
 * of nitrogen; this one is about building with it.
 */
const N = {
  /** metres of the scene per nanometre: 65 million times life size */
  U: 0.065,
  /** a carbon-carbon single bond as it is in these molecules. measured: mean 0.150 nm over the 42 such bonds of the thirteen molecules; the means of the molecules run from 0.144 to 0.154 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  BOND: 0.15,
  /** glycine, the smallest amino acid, along its longest direction and across. measured: 0.33 by 0.20 nm between atom centres (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  GLYCINE: [0.33, 0.2] as [number, number],
  /** tyrosine, the longest molecule here, along its longest direction and across. measured: 0.88 by 0.29 nm between atom centres (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  TYROSINE: [0.88, 0.29] as [number, number],
};

const spec: PathSpec = {
  U: N.U, prefix: 'micro-aa',
  mols: [
    { key: 'akg', name: 'Alpha-ketoglutarate', kind: 'five carbons · from the citric acid cycle', color: [0.3, 0.5, 0.6], at: [-1.5, 3.9],
      clue: 'A five-carbon keto acid of the citric acid cycle, with no nitrogen of its own. It is the acceptor that picks up an amino group and so becomes the amino acid from which the others get theirs.',
      description: 'An intermediate of the citric acid cycle, and the carbon skeleton of glutamate. It gains its amino group in two ways: glutamate dehydrogenase, in the mitochondrion, joins free ammonium to it using NADPH (the same enzyme run the other way frees ammonium for the urea cycle), or a transaminase passes it the amino group of another amino acid. Each time glutamate gives its amino group away, alpha-ketoglutarate is what is left, ready to be used again.' },
    { key: 'glu', name: 'Glutamate', kind: 'five carbons · the hub for nitrogen', color: [0.3, 0.55, 0.35], at: [0.3, 3.9],
      clue: 'The amino acid through which nitrogen reaches all the others: it hands its amino group to one keto acid after another. Its own skeleton is the start of three more amino acids, and of the main inhibitory transmitter of the brain.',
      description: 'Alpha-ketoglutarate with an amino group on carbon 2. It is the donor in nearly every transamination, so the nitrogen of the non-essential amino acids comes by way of it. From its own skeleton come glutamine, proline (the chain closed into a ring) and arginine (through ornithine and the urea cycle; a growing child makes too little arginine and needs some in the diet). It is the main excitatory transmitter of the brain, and removing one carboxyl group, by an enzyme that needs vitamin B6, turns it into GABA, the main inhibitory one.' },
    { key: 'gln', name: 'Glutamine', kind: 'five carbons, two nitrogens · carries ammonia safely', color: [0.5, 0.3, 0.5], at: [1.9, 3.9],
      clue: 'Made by fixing free ammonia onto the side chain of another amino acid, at the cost of one ATP. This is how the brain makes ammonia harmless, and it is the commonest amino acid in the blood, carrying two nitrogens at a time.',
      description: 'Glutamine synthetase joins ammonium to the side-chain carboxyl group of glutamate, making an amide and using one ATP. This is how tissues, the brain above all, mop up toxic ammonia, and glutamine is the form in which nitrogen travels in the blood to the liver (for urea) and to the kidney, where glutaminase frees the ammonium again to carry acid out in the urine. Its amide nitrogen is given to the rings of purines and pyrimidines, to asparagine and to amino sugars. In liver failure the glutamine that piles up in the astrocytes of the brain is thought to draw in water and so add to the swelling and confusion.' },
    { key: 'pyr', name: 'Pyruvate', kind: 'three carbons · the end of glycolysis', color: [0.55, 0.35, 0.2], at: [-1.5, 2.7],
      clue: 'The three-carbon keto acid in which glycolysis ends. Given an amino group in a single step, it becomes the simplest amino acid that has a left and a right hand.',
      description: 'The product of glycolysis, and the carbon skeleton of alanine: one transamination, by alanine aminotransferase (ALT), turns one into the other, in either direction. A keto acid and its amino acid differ only at carbon 2, which carries an oxygen in the one and an amino group in the other; compare the two here.' },
    { key: 'ala', name: 'Alanine', kind: 'three carbons · from pyruvate in one step', color: [0.25, 0.45, 0.5], at: [0.3, 2.7],
      clue: 'A small amino acid with a methyl group for a side chain, made in one step from the end product of glycolysis. The enzyme that makes it leaks into the blood when liver cells are damaged.',
      description: 'Made from pyruvate by alanine aminotransferase (ALT), which takes the amino group from glutamate; a rise of ALT in the blood is a sign of injury to liver cells. Like every transaminase, ALT works through pyridoxal phosphate, made from vitamin B6, which holds the amino group between the two halves of the reaction. The central carbon of alanine carries four different groups, so the molecule has two mirror-image forms, L and D. Proteins use only the L form, of this and of every other chiral amino acid; the L form is the one shown.' },
    { key: 'oaa', name: 'Oxaloacetate', kind: 'four carbons · from the citric acid cycle', color: [0.55, 0.3, 0.3], at: [-1.5, 1.5],
      clue: 'A four-carbon keto acid of the citric acid cycle, the one that takes up acetyl-CoA at the start of every turn. Exchange its keto oxygen for an amino group and it is an acidic amino acid.',
      description: 'An intermediate of the citric acid cycle and of gluconeogenesis, and the carbon skeleton of aspartate. Aspartate aminotransferase (AST) turns one into the other. Because that reaction is freely reversible and runs on both sides of the mitochondrial membrane, the pair is also part of the malate-aspartate shuttle, which carries reducing power into the mitochondrion: malate carries it in, and aspartate brings the carbon skeleton back out.' },
    { key: 'asp', name: 'Aspartate', kind: 'four carbons · from oxaloacetate in one step', color: [0.5, 0.35, 0.45], at: [0.3, 1.5],
      clue: 'An acidic amino acid of four carbons, made in one step from an intermediate of the citric acid cycle. It supplies one of the two nitrogens of urea, and pieces of the rings of the bases of DNA and RNA.',
      description: 'Made from oxaloacetate by aspartate aminotransferase (AST), with glutamate giving the amino group and pyridoxal phosphate as the cofactor. AST, like ALT, is measured in the blood as a sign of damage to liver cells (and it rises after injury to heart and skeletal muscle too). Aspartate gives a nitrogen to the urea cycle and to the purine ring, and most of its skeleton becomes the pyrimidine ring. It is also the starting point for asparagine.' },
    { key: 'asn', name: 'Asparagine', kind: 'four carbons, two nitrogens · the amide of aspartate', color: [0.3, 0.5, 0.4], at: [0.3, 0.4],
      clue: 'A four-carbon amino acid whose side chain ends in an amide where its parent has an acid. The second nitrogen is handed over from another amide, at the cost of an ATP; some leukaemia cells cannot make enough of it.',
      description: 'Asparagine synthetase turns the side-chain carboxyl group of aspartate into an amide. The nitrogen comes from the amide of glutamine, not from free ammonium, and an ATP is split to AMP. The side chain is polar but uncharged, and is where N-linked sugar chains are attached to proteins. Some leukaemia cells make too little asparagine and depend on what is in the blood, which is why asparaginase, an enzyme that destroys it there, is used to treat acute lymphoblastic leukaemia.' },
    { key: 'pg3', name: '3-Phosphoglycerate', kind: 'three carbons and a phosphate · from glycolysis', color: [0.6, 0.45, 0.12], at: [-1.5, -0.9],
      clue: 'A three-carbon intermediate from the middle of glycolysis, still carrying its phosphate. Oxidised, given an amino group and then stripped of the phosphate, it becomes an amino acid with a hydroxyl group.',
      description: 'An intermediate of glycolysis, and the precursor of serine and through it of glycine and cysteine. Three steps make serine: the hydroxyl group on carbon 2 is oxidised to a keto group (using NAD+), an amino group is passed to it from glutamate, and the phosphate is removed by a phosphatase. The two intermediates are not shown.' },
    { key: 'ser', name: 'Serine', kind: 'three carbons · a hydroxyl group on the side chain', color: [0.5, 0.3, 0.5], at: [0.3, -0.9],
      clue: 'A three-carbon amino acid with a hydroxyl group on its side chain, a group that kinases phosphorylate in proteins. It gives up one carbon to become the smallest amino acid, and lends its skeleton to the one that carries sulphur.',
      description: 'Made from 3-phosphoglycerate in three steps, the amino group coming from glutamate. Its hydroxyl group is one of the three (with those of threonine and tyrosine) that protein kinases phosphorylate. Serine is the parent of glycine and of cysteine, which is the skeleton of serine with a sulphur atom in place of the side-chain oxygen. The sulphur comes from the essential amino acid methionine by way of homocysteine, in two steps that need vitamin B6. When the first of them (cystathionine synthase) is missing, homocysteine builds up and cysteine becomes essential: homocystinuria, with a dislocated lens, a tall thin build, learning difficulty and blood clots.' },
    { key: 'gly', name: 'Glycine', kind: `two carbons · the smallest amino acid · ${N.GLYCINE.join(' × ')} nm`, color: [0.25, 0.5, 0.5], at: [0.3, -2.0],
      clue: 'The smallest amino acid, with a single hydrogen for a side chain, so that it alone has no mirror image. It is made by cutting one carbon off its three-carbon parent.',
      description: 'Serine hydroxymethyltransferase removes the side-chain carbon of serine and hands it to tetrahydrofolate, the carrier of the one-carbon units that are later built into purines and thymine. Having two hydrogens on its central carbon, glycine is the only amino acid of the twenty that is not chiral. It fits where no other can (every third place in the collagen chain), is an inhibitory transmitter in the spinal cord, and goes whole into the purine ring. Haem is built from glycine and succinyl-CoA, and creatine from glycine and arginine.' },
    { key: 'phe', name: 'Phenylalanine', kind: 'nine carbons · essential · a benzene ring', color: [0.5, 0.4, 0.2], at: [-1.5, -3.3],
      clue: 'An essential amino acid with a plain benzene ring. The body cannot make it, but turns what it does not need for protein into its neighbour here; where the enzyme for that is missing, it builds up and harms the growing brain.',
      description: 'One of the nine amino acids that humans cannot make and must eat: histidine, isoleucine, leucine, lysine, methionine, phenylalanine, threonine, tryptophan and valine. It stands here because it is the only thing the body can make tyrosine from. In phenylketonuria (autosomal recessive) phenylalanine hydroxylase is missing: phenylalanine, and the phenylketones made from it, build up and, untreated, cause intellectual disability, with pale skin and hair and a musty smell. Every newborn is screened for it, and a diet low in phenylalanine (so no aspartame) with added tyrosine prevents the damage. Other essential amino acids are raw materials too: tryptophan for serotonin, melatonin and the vitamin niacin, histidine for histamine.' },
    { key: 'tyr', name: 'Tyrosine', kind: `nine carbons · phenylalanine with a hydroxyl group · ${N.TYROSINE.join(' × ')} nm`, color: [0.3, 0.5, 0.45], at: [0.3, -3.3],
      clue: 'Made by adding one hydroxyl group to the ring of an essential amino acid, so that it need not be eaten as long as its parent is. Adrenaline, thyroid hormone and the pigment of the skin are all made from it.',
      description: 'Phenylalanine hydroxylase, in the liver, adds a hydroxyl group to the ring, using oxygen and the cofactor tetrahydrobiopterin, which a second enzyme must then regenerate (a lack of the cofactor is a rarer cause of phenylketonuria). Tyrosine is therefore non-essential only while phenylalanine is supplied and the enzyme works; in phenylketonuria it becomes essential. From it are made the catecholamines (L-DOPA, then dopamine, noradrenaline and adrenaline; the first step, tyrosine hydroxylase, needs tetrahydrobiopterin as well), the thyroid hormones and the pigment melanin. Its hydroxyl group is the one phosphorylated by tyrosine kinases such as the insulin receptor.' },
  ],
  elements: {
    O: { name: 'Oxygen atoms', kind: 'in carboxyl, keto, hydroxyl and amide groups', color: [0.6, 0.2, 0.2],
      clue: 'The element that marks the difference between a keto acid and its amino acid: on carbon 2 the keto acid carries one of these where the amino acid carries its nitrogen. Two more make up every acid group.',
      description: 'Every molecule here has a carboxyl group of two oxygens, the acid of an amino acid. A keto acid has one more, double-bonded to carbon 2, and transamination replaces exactly that oxygen with an amino group: this is why pyruvate and alanine, oxaloacetate and aspartate, alpha-ketoglutarate and glutamate look so alike. Serine and tyrosine carry a hydroxyl oxygen on the side chain, and the amides glutamine and asparagine keep one of the two oxygens of the acid group they were made from. Hydrogens are not shown.' },
    N: { name: 'Nitrogen atoms', kind: 'follow them: every amino group comes by way of glutamate', color: [0.2, 0.3, 0.65],
      clue: 'The element the carbon skeletons lack and have to be given. Animals cannot take it from the air: it arrives in food as protein, and in the cell it is handed from one molecule to the next, hardly ever set free.',
      description: 'Follow them down the scene. Nitrogen comes in as ammonium fixed onto alpha-ketoglutarate or, far more often, as the amino group of an amino acid from food, and either way it is then on glutamate. Glutamate passes it to pyruvate, to oxaloacetate and to the precursor of serine; glycine keeps the nitrogen that serine had, and tyrosine the one that phenylalanine had. The second nitrogens of glutamine and asparagine are amides: the first from free ammonium, the second handed on from glutamine. The scene of the urea cycle shows the same reactions run the other way, to get rid of nitrogen.' },
    P: { name: 'Phosphorus atom', kind: 'the phosphate of 3-phosphoglycerate', color: [0.62, 0.42, 0.1],
      clue: 'The single atom here that is not carbon, oxygen or nitrogen: the centre of a charged group left on its molecule by glycolysis, and cut off with water in the last step on the way to serine.',
      description: 'It marks the phosphate group that 3-phosphoglycerate brings from glycolysis. The phosphate stays on through the oxidation and the transamination and is cut off only at the end, by phosphoserine phosphatase; removing it with water is what makes the route to serine run one way. None of the twenty amino acids contains phosphorus, although serine, threonine and tyrosine are phosphorylated afterwards, in proteins.' },
  },
  tracks: [
    { id: 'path', name: 'Amino acid synthesis', kind: 'eleven of the twenty · from glycolysis and the citric acid cycle', color: [0.45, 0.45, 0.5],
      arrows: [[[-0.97, 3.9], [-0.3, 3.9]], [[0.85, 3.9], [1.35, 3.9]], [[-1.18, 2.7], [-0.15, 2.7]], [[-1.03, 1.5], [-0.22, 1.5]], [[0.3, 1.17], [0.3, 0.85]], [[-0.95, -0.9], [-0.15, -0.9]], [[0.3, -1.2], [0.3, -1.58]], [[-1.0, -3.3], [-0.42, -3.3]]],
      clue: 'How the body builds eleven of the twenty building blocks of protein for itself, in a few steps each, from intermediates of glycolysis and the citric acid cycle. The other nine have to come from food.',
      description: 'Humans make eleven of the twenty amino acids, the non-essential ones: alanine, arginine, asparagine, aspartate, cysteine, glutamate, glutamine, glycine, proline, serine and tyrosine. Each is a few steps from an intermediate of glycolysis (3-phosphoglycerate, pyruvate) or of the citric acid cycle (alpha-ketoglutarate, oxaloacetate); tyrosine, made from an essential amino acid, is the exception. The nine whose routes are long and costly (the branched chains and the aromatic rings among them) are made only by plants and microbes, and are essential in the diet. Read each row from left to right: the precursor, then the amino acid made from it. What that is made into in turn stands to its right (glutamine) or below it (asparagine, glycine). These reactions go on in most tissues and are set by supply and need, not by one rate-limiting enzyme. Proline, arginine and cysteine are not drawn.' },
    { id: 'trans', name: 'Transamination', kind: 'the amino group handed on from glutamate · needs vitamin B6', color: [0.5, 0.3, 0.55],
      arrows: [[[0.55, 3.6], [1.1, 3.4], [1.3, 3.0], [1.15, 2.76], [0.75, 2.7]], [[1.3, 3.0], [1.3, 1.9], [1.15, 1.58], [0.9, 1.5]], [[1.3, 1.9], [1.3, -0.5], [1.15, -0.82], [0.8, -0.9]]],
      clue: 'The swap that gives a carbon skeleton its nitrogen: an amino group leaves one amino acid and lands on a keto acid, with no free ammonia at any point. The enzymes need a cofactor made from vitamin B6.',
      description: 'An aminotransferase moves the amino group of glutamate onto a keto acid, making a new amino acid and leaving alpha-ketoglutarate. So pyruvate gives alanine (ALT), oxaloacetate gives aspartate (AST), and the oxidised form of 3-phosphoglycerate gives the precursor of serine. The amino group rides for a moment on pyridoxal phosphate, the active form of vitamin B6, which is bound to the enzyme. The reaction is freely reversible, so the same enzymes take amino groups off again when amino acids are to be burned.' },
  ],
};

function aminoacids(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the amino acid scene needs its file of real molecules');
  const parts = pathway(scan, spec);
  const facts = [
    `Scale: ${(N.U * 1e9 / 1e6).toFixed(0)} million times life size for each molecule. A carbon-carbon single bond in them is ${N.BOND.toFixed(2)} nm; glycine is ${N.GLYCINE.join(' by ')} nm and tyrosine ${N.TYROSINE.join(' by ')} nm. Each family starts with the precursor on the left and the amino acid made from it beside it; what that is made into stands to the right (glutamine) or underneath (asparagine, glycine). The violet arrows carry the amino group from glutamate.`,
    'Real, not drawn: each molecule\'s atoms are placed from experimental coordinates in the Protein Data Bank\'s dictionary of chemical components, so each is shown in one real shape. For the four precursors the dictionary names the crystal structure they were copied from; for the nine amino acids it does not. The amino acids are in the L form, the form found in proteins. Each has only been turned, as a rigid body, to lie the same way round as the molecule it is made from, so that the two can be compared atom for atom: look at carbon 2, where the oxygen of the keto acid gives way to nitrogen. Hydrogens are not shown, and a double bond is drawn as a single rod.',
    'A diagram: where the molecules stand and the arrows between them. In the cell they are dissolved and tumbling. Each molecule\'s part is its carbon atoms and bonds; the oxygens, the nitrogens and the phosphorus atom are parts of their own.',
    'Left out: the intermediates between 3-phosphoglycerate and serine; the cofactors (pyridoxal phosphate, tetrahydrofolate, tetrahydrobiopterin); proline, arginine and cysteine among the non-essential amino acids; and eight of the nine essential ones.',
    'Essential (nine): histidine, isoleucine, leucine, lysine, methionine, phenylalanine, threonine, tryptophan, valine. Conditionally essential: arginine in growth; tyrosine and cysteine when phenylalanine or methionine cannot be used.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'aminoacids', title: 'Making amino acids', view: [0, 0.05, 1], build: aminoacids,
  names: ["Alpha-ketoglutarate", "Glutamate", "Glutamine", "Pyruvate", "Alanine", "Oxaloacetate", "Aspartate", "Asparagine", "3-Phosphoglycerate", "Serine", "Glycine", "Phenylalanine", "Tyrosine", "Oxygen atoms", "Nitrogen atoms", "Phosphorus atom", "Amino acid synthesis", "Transamination"],
  of: () => false,
  blurb: 'How the body makes the non-essential amino acids from intermediates of glycolysis and the citric acid cycle, shown with the real shapes of the molecules, in families, with the amino group followed from glutamate to each.',
};
