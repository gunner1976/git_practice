import * as THREE from 'three';
import { pathway, type PathSpec, type MicroScene } from './kit.ts';

/**
 * Cholesterol synthesis (the mevalonate pathway): from acetyl-CoA to cholesterol, with a statin and a bile acid. The
 * molecules are real: their atoms are placed from the coordinates of the wwPDB Chemical Component Dictionary (CC0),
 * which copies them from experimental structures in the Protein Data Bank. The enzyme beside them is the real surface
 * of the catalytic part of human HMG-CoA reductase (PDB 1HW9, CC0). Both are made by pipeline/molecules/cholesterol.py
 * (which uses small.py for the molecules; the entries are listed in pipeline/molecules/small-cholesterol.json). In
 * nanometres, then enlarged by one factor. Where the molecules and the enzyme stand, and the arrows, are a diagram.
 */
const N = {
  /** metres of the scene per nanometre: 55 million times life size */
  U: 0.055,
  /** a carbon-carbon single bond as it is in these molecules. measured: mean 0.154 nm over 196 bonds in eleven molecules, 0.147 to 0.155 by molecule (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  BOND: 0.154,
  /** cholesterol, along its rings and tail, and across. measured: 1.74 by 0.44 nm between atom centres (cholesterol as found in PDB entry 1LRI; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  CHOLESTEROL: [1.74, 0.44] as [number, number],
  /** the catalytic part of HMG-CoA reductase, four chains together. measured: 11.5 by 8.2 by 7.3 nm between atom centres, along its three principal directions (our measurement of the coordinates of PDB 1HW9; https://www.rcsb.org/structure/1HW9) */
  REDUCTASE: [11.5, 8.2, 7.3] as [number, number, number],
  /** where the enzyme is set, in the nanometres of the diagram: to the right of the molecules, level with the step it carries out */
  REDUCTASE_AT: [9.45, -1.9] as [number, number],
};

const spec: PathSpec = {
  U: N.U, prefix: 'micro-ch',
  mols: [
    { key: 'acetylcoa', name: 'Acetyl-CoA', kind: 'two carbons on coenzyme A · the source of every carbon', color: [0.3, 0.45, 0.25], at: [-0.95, -4.67],
      clue: 'The two-carbon unit from which every carbon of the sterol comes. Three of them are joined to make the six-carbon intermediate, and eighteen are used in all.',
      description: 'Every carbon of cholesterol comes from the acetyl group of acetyl-CoA, which reaches the cytosol from the mitochondrion as citrate, as it does for fatty acid synthesis. Thiolase joins two of them into acetoacetyl-CoA (not shown), and HMG-CoA synthase adds a third. One cholesterol takes eighteen acetyl-CoA, with ATP and NADPH besides: it is a costly molecule to make.' },
    { key: 'hmgcoa', name: 'HMG-CoA', kind: 'six carbons on coenzyme A · the fork to sterol or ketone bodies', color: [0.22, 0.45, 0.48], at: [-0.95, -2.89],
      clue: 'A six-carbon acid on its carrier, built from three two-carbon units. In the cytosol it goes on to the sterol; the same compound made inside the mitochondrion becomes ketone bodies instead.',
      description: '3-hydroxy-3-methylglutaryl-CoA, made from acetoacetyl-CoA and acetyl-CoA by HMG-CoA synthase. There are two synthases: the one in the cytosol feeds cholesterol synthesis, and the one in the mitochondria of the liver makes ketone bodies during fasting. HMG-CoA reductase then reduces it to mevalonate and sets coenzyme A free. It is shown in the shape it has in the active site of the human reductase.' },
    { key: 'statin', name: 'Simvastatin (a statin)', kind: 'a drug · resembles HMG-CoA and blocks the reductase', color: [0.5, 0.3, 0.45], at: [1.55, -3.0],
      clue: 'A drug whose acid end looks like the six-carbon substrate, so that it sits in the active site of the committed enzyme and keeps the substrate out. The liver answers by taking more LDL out of the blood.',
      description: 'Statins (simvastatin, atorvastatin, rosuvastatin and others) are competitive inhibitors of HMG-CoA reductase: the dihydroxy acid at one end resembles the HMG part of HMG-CoA, and the enzyme binds the drug far more tightly than its own substrate. With less cholesterol being made, the liver cell makes more LDL receptors and takes more LDL from the blood, and that is what lowers blood cholesterol most. The side effects to know are muscle pain, rarely muscle breakdown, and raised liver enzymes. Simvastatin is swallowed as a closed ring (a lactone) and opened in the body to the acid shown here, in the shape it has in the human enzyme.' },
    { key: 'nadph', name: 'NADPH', kind: 'reducing power · two for each mevalonate', color: [0.3, 0.4, 0.58], at: [1.55, -1.6],
      clue: 'The carrier of hydrogen for building. Two are used at the committed step, to reduce the carbon held on the carrier all the way to an alcohol, and more are used further up.',
      description: 'HMG-CoA reductase uses two NADPH to reduce the thioester carbon of HMG-CoA to the alcohol of mevalonate. More are used later: in joining the two halves of squalene, in adding an oxygen to it, and in trimming lanosterol. As in fatty acid synthesis, it comes from the pentose phosphate pathway and from malic enzyme.' },
    { key: 'mevalonate', name: 'Mevalonate', kind: 'six carbons · the product of the committed step', color: [0.5, 0.4, 0.25], at: [-0.8, -1.19],
      clue: 'The six-carbon product of the committed, rate-limiting step, now free of its carrier. From here the carbon can only go on to the five-carbon units and what is built from them.',
      description: 'Made from HMG-CoA by HMG-CoA reductase, on the membrane of the endoplasmic reticulum: the committed and rate-limiting step of cholesterol synthesis, and the one that statins block. Two kinases then add phosphates and a third enzyme removes CO2, at a cost of three ATP in all, to give the five-carbon unit isopentenyl pyrophosphate. The pathway is named after it.' },
    { key: 'ipp', name: 'Isopentenyl pyrophosphate', kind: 'five carbons · the activated isoprene unit', color: [0.3, 0.46, 0.3], at: [-0.8, -0.05],
      clue: 'The activated five-carbon building block: a short branched chain carrying two linked charged groups. Six of them make the thirty-carbon chain, and the same block builds many other lipids.',
      description: 'The "active isoprene": five carbons with a pyrophosphate, which is a good leaving group. It is interconverted with its isomer dimethylallyl pyrophosphate, and the units are joined head to tail: five and five give geranyl pyrophosphate (10 carbons), and one more gives farnesyl pyrophosphate (15). All isoprenoids are built from this unit: in humans cholesterol, ubiquinone and dolichol; in plants the carotenes and rubber.' },
    { key: 'fpp', name: 'Farnesyl pyrophosphate', kind: 'fifteen carbons · three isoprene units · the branch point', color: [0.45, 0.3, 0.5], at: [-0.8, 1.13],
      clue: 'Three five-carbon units joined in a row. Two of these, joined head to head, make the thirty-carbon chain; it is also where the route branches to other products, and it is hung on some proteins as a membrane anchor.',
      description: 'Fifteen carbons, from three isoprene units. Squalene synthase joins two of them head to head, using NADPH, to make squalene: the first step that leads only to sterols. It is also the branch point of the pathway: from it come the tail of ubiquinone (coenzyme Q of the electron transport chain), dolichol (which carries the sugars for N-linked glycoproteins) and the farnesyl and geranylgeranyl groups that anchor proteins such as Ras to membranes.' },
    { key: 'squalene', name: 'Squalene', kind: 'thirty carbons · an open chain of six isoprene units', color: [0.45, 0.42, 0.3], at: [-0.55, 2.38],
      clue: 'A thirty-carbon chain of carbon and hydrogen alone, made by joining two fifteen-carbon halves. Folded by an enzyme into the outline of four rings, it is closed into the first sterol.',
      description: 'A hydrocarbon of thirty carbons, made on the endoplasmic reticulum. Squalene monooxygenase adds one oxygen atom from O2, using NADPH, to make squalene epoxide, and a cyclase then folds the chain and closes it into four rings in a single step, giving lanosterol. It was first found in shark liver oil, hence its name. It is shown stretched out, as it lies in the protein it was crystallized with.' },
    { key: 'lanosterol', name: 'Lanosterol', kind: 'thirty carbons · the first sterol', color: [0.25, 0.42, 0.52], at: [-0.85, 3.72],
      clue: 'The first compound of the route with the four fused rings, made in one step by folding and closing the thirty-carbon chain. It still carries three methyl groups too many.',
      description: 'The first sterol: four fused rings, three of six carbons and one of five, with a hydroxyl group on carbon 3. Turning it into cholesterol takes about nineteen more steps on the endoplasmic reticulum, which remove three methyl groups (30 carbons become 27), shift one double bond and reduce another. Fungi make ergosterol instead of cholesterol by a similar route, and the azole antifungal drugs block the removal of a methyl group from lanosterol.' },
    { key: 'cholesterol', name: 'Cholesterol', kind: `27 carbons · four rings, one hydroxyl group, a tail · ${N.CHOLESTEROL.join(' × ')} nm`, color: [0.5, 0.32, 0.22], at: [-0.85, 5.02],
      clue: 'The product: a stiff, flat lipid of four fused rings with a single hydroxyl group and a short tail. It stiffens cell membranes, and bile acids and steroid hormones are made from it, and vitamin D from its immediate precursor.',
      description: 'Twenty-seven carbons: four fused rings, a hydroxyl group on carbon 3 and a branched tail on carbon 17. Nearly all of it is in cell membranes, where it sits between the phospholipids and evens out their fluidity. For storage and transport a fatty acid is joined to its hydroxyl group: by ACAT inside cells, and by LCAT on HDL in the blood. The liver sends it out in VLDL, which becomes LDL; cells take LDL up through the LDL receptor; HDL carries the excess back to the liver. In familial hypercholesterolaemia the LDL receptor is defective, LDL stays in the blood, and atherosclerosis and heart attacks come early.' },
    { key: 'cholate', name: 'Cholic acid (a bile acid)', kind: '24 carbons · one of the two forms in which the sterol leaves the body', color: [0.3, 0.46, 0.3], at: [1.45, 5.02],
      clue: 'Made by the liver from the finished sterol by adding hydroxyl groups and shortening the tail to an acid: a detergent that emulsifies fat in the gut. Most of it is taken back up in the ileum and used again.',
      description: 'A primary bile acid: the ring system of cholesterol with three hydroxyl groups on one face and a shortened tail ending in a carboxyl group, so that one side takes to water and the other to fat. The first step of making it, by 7-alpha-hydroxylase, is rate-limiting and is inhibited by bile acids. The liver joins it to glycine or taurine to make a bile salt, which emulsifies fat in the gut for lipase. About 95% is reabsorbed in the ileum and returned to the liver (the enterohepatic circulation); the rest, lost in the stool, is one of the two ways the body gets rid of cholesterol; the other, at least as large, is cholesterol itself, put out in the bile. More cholesterol in the bile than the bile salts can keep dissolved gives gallstones.' },
  ],
  elements: {
    O: { name: 'Oxygen atoms', kind: 'scarce on the lipids · plentiful on the carriers', color: [0.6, 0.2, 0.2],
      clue: 'The element whose scarcity makes the product a lipid: the finished sterol has just one, the thirty-carbon chain none at all, while the carriers and helpers are full of it.',
      description: 'Cholesterol has a single oxygen, in the hydroxyl group on carbon 3: it faces the water at the surface of a membrane, and it is where a fatty acid is attached to make a cholesteryl ester. That oxygen comes from O2, added to squalene just before the rings close; squalene itself has none. Most of the oxygens seen here belong to the phosphates and sugars of coenzyme A and NADPH. Hydrogens are not shown.' },
    N: { name: 'Nitrogen atoms', kind: 'only in coenzyme A and NADPH', color: [0.2, 0.3, 0.65],
      clue: 'Found here only in the two kinds of carrier, never in the lipids: neither the sterol, nor anything on the way to it, nor the drug shown contains any.',
      description: 'The nitrogens are in the adenine ring and the amide links of coenzyme A (in acetyl-CoA and HMG-CoA) and in the adenine and nicotinamide rings of NADPH. From mevalonate onward the pathway contains only carbon, hydrogen and oxygen, with phosphorus on the activated intermediates.' },
    P: { name: 'Phosphorus atoms', kind: 'a linked pair on each isoprene unit · others on the carriers', color: [0.62, 0.42, 0.1],
      clue: 'The centre of each charged group. A linked pair of them activates the five-carbon unit and leaves when units are joined; three ATP are spent on each unit to put them there.',
      description: 'Each marks a phosphate group. Isopentenyl and farnesyl pyrophosphate each carry two, linked together (a pyrophosphate): it is a good leaving group, and its departure drives the joining of the units. The others are in coenzyme A and NADPH. Squalene and the sterols have none, and so do not dissolve in water.' },
    S: { name: 'Sulphur atoms', kind: 'the working end of coenzyme A', color: [0.6, 0.55, 0.15],
      clue: 'The atom by which the carrier holds the two-carbon and the six-carbon acid, through an energy-rich bond. The committed step reduces the carbon joined to it and so sets the carrier free.',
      description: 'Acetyl-CoA and HMG-CoA are thioesters: the acyl group is joined to the sulphur at the end of coenzyme A. HMG-CoA reductase reduces that thioester carbon, in two stages and with two NADPH, to an alcohol, and coenzyme A leaves with its free thiol group (CoA-SH).' },
  },
  tracks: [
    { id: 'path', name: 'The mevalonate pathway', kind: 'cytosol and endoplasmic reticulum · the liver is the main site', color: [0.45, 0.45, 0.5],
      arrows: [[[-0.8, -3.98], [-0.8, -3.68]], [[-0.8, -2.16], [-0.8, -1.66]], [[0.7, -1.9], [-0.5, -1.9]], [[-0.8, -0.81], [-0.8, -0.51]], [[-0.8, 0.25], [-0.8, 0.55]], [[-0.8, 1.54], [-0.8, 1.84]], [[-0.8, 2.81], [-0.8, 3.11]], [[-0.8, 4.2], [-0.8, 4.5]]],
      clue: 'The whole route from two-carbon units to the 27-carbon sterol: some thirty steps, in the cytosol and on the endoplasmic reticulum, chiefly of the liver.',
      description: 'The making of cholesterol from acetyl-CoA, in the cytosol and on the endoplasmic reticulum. Every cell with a nucleus can do it, and the liver does the most. In order: acetyl-CoA, HMG-CoA, mevalonate, the five-carbon isoprene unit, farnesyl pyrophosphate (15 carbons), squalene (30), lanosterol (30), cholesterol (27). The step from HMG-CoA to mevalonate sets the rate: insulin favours it, glucagon and a shortage of energy hold it back, and cholesterol itself shuts it down. Read from the bottom up; only the main intermediates are shown.' },
    { id: 'fates', name: 'What cholesterol becomes', kind: 'membranes, bile acids, steroid hormones, vitamin D', color: [0.55, 0.3, 0.3],
      arrows: [[[0.26, 5.02], [0.57, 5.02]]],
      clue: 'The fates of the finished sterol. Its rings cannot be broken down for energy, so it is built into membranes, made into other molecules, or passed out in the bile.',
      description: 'Humans cannot break open the sterol rings, so cholesterol yields no energy; most of it stays in membranes. The liver makes bile acids from it, which is one of the two routes by which the body disposes of it; the other is cholesterol itself, put out in the bile. The adrenal cortex, ovaries and testes make the steroid hormones from it, by way of pregnenolone: cortisol, aldosterone and the sex hormones. In skin, ultraviolet light opens a ring of its precursor 7-dehydrocholesterol to make vitamin D3. Only the bile acid is drawn.' },
  ],
};

function cholesterol(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the cholesterol scene needs its file of real molecules');
  const parts = pathway(scan, spec);
  const raw = scan.get('reductase');
  if (!raw) throw new Error('the cholesterol scene needs the surface of the enzyme (pipeline/molecules/cholesterol.py)');
  // the enzyme, placed as pathway() places the molecules: the diagram centred on its molecules, enlarged, lifted
  const { U } = N, lift = 1.2, all = spec.mols.flatMap((m) => [m.at, ...(m.also ?? [])]);
  const cx = (Math.min(...all.map((a) => a[0])) + Math.max(...all.map((a) => a[0]))) / 2, cy = (Math.min(...all.map((a) => a[1])) + Math.max(...all.map((a) => a[1]))) / 2;
  const g = raw.clone().translate(N.REDUCTASE_AT[0] - cx, N.REDUCTASE_AT[1] - cy, 0).scale(U, U, U).translate(0, lift, 0);
  const p = g.attributes.position; let b = 0;
  for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i;
  parts.push({ id: 'micro-ch-reductase', name: 'HMG-CoA reductase', kind: `the rate-limiting enzyme · its catalytic part, ${N.REDUCTASE[0]} × ${N.REDUCTASE[1]} nm`, cls: 'organ', color: [0.3, 0.28, 0.44], geometry: g, label: new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)),
    clue: 'The enzyme of the committed, slowest step, anchored in the membrane of the endoplasmic reticulum. The cell\'s own sterol shuts it down, and the most widely prescribed cholesterol-lowering drugs sit in its active site.',
    description: 'The enzyme of the committed, rate-limiting step, in the membrane of the endoplasmic reticulum: HMG-CoA + 2 NADPH give mevalonate + CoA. Cholesterol holds it down in two ways: when sterols are plentiful the protein SREBP stays in the endoplasmic reticulum, so the genes for the reductase and for the LDL receptor are not switched on, and the enzyme itself is destroyed faster. Phosphorylation by AMP-activated kinase, favoured by glucagon, switches it off; insulin has the phosphate removed and switches it on. Statins occupy its active site in place of HMG-CoA. Shown is the real surface of the catalytic part of the human enzyme, four chains together, set to one side at the same scale as the molecules; the part that anchors it in the membrane was not in the crystal.' });
  const facts = [
    `Scale: ${(N.U * 1e9 / 1e6).toFixed(0)} million times life size for every molecule and for the enzyme. A carbon-carbon single bond in these molecules is on average ${N.BOND} nm; cholesterol is ${N.CHOLESTEROL.join(' by ')} nm; the catalytic part of HMG-CoA reductase is ${N.REDUCTASE.join(' by ')} nm. Read from the bottom up: acetyl-CoA, HMG-CoA, mevalonate, the isoprene unit, farnesyl pyrophosphate, squalene, lanosterol, cholesterol.`,
    'Real, not drawn: each molecule\'s atoms are placed from coordinates measured in a crystal structure in the Protein Data Bank (through its dictionary of chemical components), so each is shown in one real shape, the one it had when bound to a protein. HMG-CoA and simvastatin are as they lie in human HMG-CoA reductase (entries 1DQ9 and 1HW9). The enzyme is the surface computed from the protein atoms of entry 1HW9 (X-ray, 2.33 Å). Hydrogens are not shown: X-rays do not see them.',
    `A diagram: where the molecules stand, and the arrows between them. The statin stands beside HMG-CoA so that the two can be compared, and the enzyme is set to one side, level with the step it carries out; in the cell the molecules are dissolved or in the membrane, and the reaction happens inside the enzyme. Each molecule's part is its carbon atoms and bonds; the oxygens, nitrogens, phosphorus and sulphur atoms are parts of their own.`,
    'Simplified or left out: acetoacetyl-CoA, the phosphorylated forms of mevalonate, dimethylallyl and geranyl pyrophosphate, squalene epoxide and the nineteen or so steps from lanosterol to cholesterol are not shown; one of each molecule is drawn, though three acetyl-CoA make one HMG-CoA and six isoprene units one squalene; of the uses of cholesterol only a bile acid is drawn. The statin is simvastatin acid, the active form of the drug. The enzyme\'s membrane part, and the simvastatin, ADP and water in the crystal, are not in its surface.',
    'The carbons: 18 acetyl-CoA give 6 mevalonate, then 6 isoprene units (5 carbons each), 2 farnesyl pyrophosphate (15), 1 squalene (30), lanosterol (30) and cholesterol (27). Each mevalonate costs 2 NADPH to make and 3 ATP to turn into an isoprene unit.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'cholesterol', title: 'Making cholesterol: the mevalonate pathway', view: [0, 0.05, 1], first: 'The mevalonate pathway', wide: 1.55, build: cholesterol,
  names: ["Acetyl-CoA", "HMG-CoA", "Simvastatin (a statin)", "NADPH", "Mevalonate", "Isopentenyl pyrophosphate", "Farnesyl pyrophosphate", "Squalene", "Lanosterol", "Cholesterol", "Cholic acid (a bile acid)", "Oxygen atoms", "Nitrogen atoms", "Phosphorus atoms", "Sulphur atoms", "The mevalonate pathway", "What cholesterol becomes", "HMG-CoA reductase"],
  of: () => false,
  blurb: 'How the liver builds cholesterol from acetyl-CoA, shown with the real shapes of the molecules: up through HMG-CoA, mevalonate, the five-carbon isoprene unit and squalene to the four rings, with a statin beside the substrate it imitates and a bile acid as the end of the road. Beside them, to the same scale, the real enzyme of the rate-limiting step.',
};
