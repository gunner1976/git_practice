import * as THREE from 'three';
import { pathway, type PathSpec, type MicroScene } from './kit.ts';

/**
 * Fatty acid synthesis: from citrate leaving the mitochondrion to palmitate and stored triglyceride. The molecules are
 * real: their atoms are placed from the coordinates of the wwPDB Chemical Component Dictionary (CC0), which copies them
 * from experimental structures in the Protein Data Bank. The enzyme beside them is the real surface of a mammalian
 * fatty acid synthase (PDB 2VZ8, CC0). Both are made by pipeline/molecules/lipogenesis.py (which uses small.py for the
 * molecules; the entries are listed in pipeline/molecules/small-lipogenesis.json). In nanometres, then enlarged by one
 * factor. Where the molecules and the enzyme stand, and the arrows, are a diagram.
 */
const N = {
  /** metres of the scene per nanometre: 55 million times life size */
  U: 0.055,
  /** a carbon-carbon single bond as it is in these molecules. measured: mean 0.152 nm over the 145 such bonds of the eleven molecules, 0.149 to 0.154 by molecule (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  BOND: 0.152,
  /** palmitate, bent as it lies in the protein it was crystallized with. measured: 1.44 by 0.56 nm between atom centres (palmitic acid as found in PDB entry 1LIE; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  PALMITATE: [1.44, 0.56] as [number, number],
  /** fatty acid synthase, the dimer: across, tall, thick. measured: 20.0 by 17.0 by 8.5 nm between atom centres, along its three principal directions (our measurement of the coordinates of PDB 2VZ8; https://www.rcsb.org/structure/2VZ8) */
  FAS: [20.0, 17.0, 8.5] as [number, number, number],
  /** residues of each chain that the crystal shows, of 2512. measured: 1962 and 2004 alpha carbons (our count in PDB 2VZ8) */
  FAS_SEEN: [1962, 2004] as [number, number], FAS_CHAIN: 2512,
  /** where the enzyme is set, in the nanometres of the diagram: to the right of the molecules, level with the chain building */
  FAS_AT: [13.9, 0.6] as [number, number],
};

const spec: PathSpec = {
  U: N.U, prefix: 'micro-lg',
  mols: [
    { key: 'citrate', name: 'Citrate', kind: 'six carbons · carries acetyl groups out of the mitochondrion', color: [0.45, 0.42, 0.3], at: [-0.5, -5.2],
      clue: 'The six-carbon acid of the citric acid cycle in a second job: it carries two-carbon units out of the mitochondrion, whose inner membrane their usual carrier cannot cross. Its arrival in the cytosol also switches on the committed enzyme.',
      description: 'Acetyl-CoA is made inside the mitochondrion and cannot cross its inner membrane. After a meal, when ATP is plentiful and the citric acid cycle slows at isocitrate dehydrogenase, citrate builds up and leaves for the cytosol: the citrate shuttle. There ATP-citrate lyase splits it, using one ATP, into acetyl-CoA and oxaloacetate; the oxaloacetate goes back as malate or pyruvate, and malic enzyme makes NADPH on the way. Citrate also activates acetyl-CoA carboxylase and inhibits phosphofructokinase-1, so it both supplies the carbon and gives the signal.' },
    { key: 'acetylcoa', name: 'Acetyl-CoA', kind: 'two carbons on coenzyme A · the building block', color: [0.3, 0.45, 0.25], at: [-0.75, -3.5],
      clue: 'The two-carbon unit from which the whole chain is built, held on a large carrier through a sulphur atom. Here it comes from carbohydrate eaten beyond need.',
      description: 'A two-carbon acetyl group joined through sulphur to coenzyme A, a carrier made from the vitamin pantothenate (B5). In the fed state it comes mainly from glucose by way of pyruvate, which is how excess carbohydrate becomes fat. All sixteen carbons of palmitate come from eight of these: one starts the chain as it is, and seven are first made into malonyl-CoA. The reverse is not possible: animals cannot make glucose from acetyl-CoA.' },
    { key: 'bicarbonate', name: 'Bicarbonate', kind: 'carbon dioxide dissolved in water · added, then lost again', color: [0.42, 0.42, 0.45], at: [1.25, -3.45],
      clue: 'Dissolved carbon dioxide: the carbon that is added to the two-carbon unit in the committed step and comes off again in every round of chain building, so that none of it ends up in the fat.',
      description: 'The form in which CO2 is dissolved in the cell. Acetyl-CoA carboxylase fixes it onto acetyl-CoA to make malonyl-CoA. The same carbon leaves as CO2 when the malonyl group is joined to the growing chain, and its leaving is what drives that joining forward. So no carbon from bicarbonate appears in the finished fatty acid.' },
    { key: 'atp', name: 'ATP', kind: 'energy for the committed step · seven for one palmitate', color: [0.5, 0.32, 0.22], at: [1.65, -2.6],
      clue: 'The energy carrier spent, one for each two-carbon unit, to attach carbon dioxide in the committed step. Seven are used in building one sixteen-carbon chain.',
      description: 'Acetyl-CoA carboxylase splits one ATP to ADP and phosphate for each malonyl-CoA it makes: seven for one palmitate. One more is spent by ATP-citrate lyase for each acetyl-CoA brought out of the mitochondrion, which the usual sum does not count. The cell also reads its ATP as a signal: when ATP falls and AMP rises, AMP-activated kinase phosphorylates the carboxylase and switches synthesis off.' },
    { key: 'biotin', name: 'Biotin', kind: 'vitamin B7 · carries carbon dioxide on carboxylases', color: [0.45, 0.3, 0.5], at: [1.6, -1.6],
      clue: 'A vitamin fixed to the committed enzyme as a swinging arm that picks up carbon dioxide and hands it on. The carboxylases that use ATP all need it, and raw egg white keeps it from being absorbed.',
      description: 'Vitamin B7, bound to a lysine of the enzyme, and not used up. It is the cofactor of the carboxylases that add CO2 with the help of ATP, such as acetyl-CoA carboxylase (here), pyruvate carboxylase (gluconeogenesis) and propionyl-CoA carboxylase (odd-chain fatty acids). Deficiency is rare; avidin, a protein of raw egg white, binds biotin very tightly and prevents its absorption.' },
    { key: 'malonylcoa', name: 'Malonyl-CoA', kind: 'three carbons on coenzyme A · the donor of two-carbon units', color: [0.22, 0.45, 0.48], at: [-0.8, -1.4],
      clue: 'The activated three-carbon unit that gives two of its carbons to the chain in every round and loses the third as carbon dioxide. It also bars fatty acids from entering the mitochondrion to be burned.',
      description: 'Made from acetyl-CoA by acetyl-CoA carboxylase: the committed and rate-limiting step of fatty acid synthesis. It donates every two-carbon unit after the first. It also inhibits carnitine palmitoyltransferase I (CPT I, also called carnitine acyltransferase I), the gate through which fatty acids enter the mitochondrion on the carnitine shuttle, so newly made fat is not at once burned: synthesis and beta-oxidation do not run together.' },
    { key: 'nadph', name: 'NADPH', kind: 'reducing power · fourteen for one palmitate', color: [0.3, 0.4, 0.58], at: [1.75, -0.4],
      clue: 'The carrier of hydrogen for building, as distinct from burning: two are used in every round to turn a carbonyl group into a plain CH2. It comes chiefly from the pentose phosphate pathway.',
      description: 'Each round of chain building has two reductions, and each uses one NADPH: fourteen for one palmitate. It comes from the pentose phosphate pathway (glucose 6-phosphate dehydrogenase) and from malic enzyme, both in the cytosol. Synthesis uses NADPH, while beta-oxidation makes NADH and FADH2, so the cell keeps building and burning on separate carriers. NADPH differs from NADH only by one extra phosphate, on the ribose of its adenosine.' },
    { key: 'butyrylcoa', name: 'Butyryl-CoA (the chain after one round)', kind: 'four carbons · on the enzyme it hangs from the carrier protein', color: [0.5, 0.4, 0.25], at: [-0.85, 0.7],
      clue: 'The chain after its first round of building: four carbons, fully reduced. Six more rounds, each adding two carbons, will finish it.',
      description: 'One round on fatty acid synthase joins two carbons from malonyl-CoA to the chain (condensation, with loss of CO2), reduces the new carbonyl group (NADPH), removes water (dehydration), and reduces the double bond (NADPH): the chemistry of beta-oxidation in reverse. After the first round the chain has four carbons. During synthesis the chain is not on coenzyme A, as it is drawn here, but on the acyl carrier protein, which holds it by the same sulphur-ended arm (phosphopantetheine, from pantothenate) that coenzyme A has.' },
    { key: 'palmitate', name: 'Palmitate', kind: `sixteen carbons, no double bonds (16:0) · ${N.PALMITATE.join(' × ')} nm as bent here`, color: [0.3, 0.46, 0.3], at: [-0.6, 2.4],
      clue: 'The product: a saturated chain of sixteen carbons, cut free from the enzyme when it reaches that length. Joined to coenzyme A it switches off the committed step.',
      description: 'After seven rounds the chain has sixteen carbons and a thioesterase, part of the synthase, cuts it free: 8 acetyl-CoA + 7 ATP + 14 NADPH give 1 palmitate. Longer chains and double bonds are made afterwards in the endoplasmic reticulum. Human desaturases cannot put a double bond beyond carbon 9, counted from the acid end, so linoleic acid (omega-6) and alpha-linolenic acid (omega-3) must come from food: the essential fatty acids. Palmitoyl-CoA inhibits acetyl-CoA carboxylase, which is feedback by the end product.' },
    { key: 'g3p', name: 'Glycerol 3-phosphate', kind: 'three carbons · the backbone for the fat', color: [0.25, 0.42, 0.52], at: [1.8, 4.4],
      clue: 'The three-carbon backbone, in its activated form, onto which the chains are fastened one after another. The liver can make it from the free backbone; fat tissue has to make it from glucose.',
      description: 'The activated form of glycerol. It is made by reducing dihydroxyacetone phosphate, from glycolysis, in both liver and fat tissue, or directly from glycerol by glycerol kinase, which the liver has and fat tissue lacks. So fat tissue can store fat only while glucose is entering it, which needs insulin. Fatty acids, first joined to coenzyme A, are then added to it one at a time.' },
    { key: 'triglyceride', name: 'Triglyceride', kind: 'three fatty acids on glycerol · the storage and export form', color: [0.48, 0.38, 0.28], at: [-0.4, 4.4],
      clue: 'Three chains joined by ester bonds to a three-carbon backbone: uncharged, stored without water, the most compact fuel the body has. The liver does not keep it but sends it out in VLDL.',
      description: 'Three fatty acids esterified to glycerol (a triacylglycerol). The liver packs it with cholesterol and apolipoprotein B-100 into VLDL and sends it through the blood to fat tissue, where lipoprotein lipase frees the fatty acids to be stored again. Fat yields about 9 kcal per gram, more than twice as much as carbohydrate, and is stored dry. When the liver makes more than it can export, as with alcohol, obesity or diabetes, triglyceride builds up in it: fatty liver. The one shown is modelled as tristearin, with three chains of eighteen carbons, as it was fitted into a crystal of a membrane protein (cytochrome c oxidase of beef heart); the fat really bound there has mixed chains, mostly oleate.' },
  ],
  elements: {
    O: { name: 'Oxygen atoms', kind: 'in carboxyl, ester, hydroxyl and phosphate groups', color: [0.6, 0.2, 0.2],
      clue: 'The element stripped from the chain as it is built: each round takes one off the carbon skeleton. That the finished chain has so little of it is why fat holds so much energy.',
      description: 'A fatty acid has only two oxygens, both in the carboxyl group at its end; the rest is carbon and hydrogen. That makes fat highly reduced: it yields more energy per gram than sugar, which has an oxygen on nearly every carbon, and it does not mix with water. Most of the oxygens seen here belong to the carriers: the phosphates and sugars of coenzyme A, ATP and NADPH. Hydrogens are not shown.' },
    N: { name: 'Nitrogen atoms', kind: 'in the carriers and the vitamin, never in the fat', color: [0.2, 0.3, 0.65],
      clue: 'Found here only in the helpers (the carriers, the energy currency and the vitamin), never in the product: a fat is made of carbon, hydrogen and a little of one other element.',
      description: 'The nitrogens belong to the adenine rings of coenzyme A, ATP and NADPH, to the nicotinamide ring of NADPH, to the two amide links in the arm of coenzyme A, and to biotin. Fatty acids and triglycerides contain none, so burning fat produces no urea.' },
    P: { name: 'Phosphorus atoms', kind: 'in ATP, NADPH, coenzyme A and glycerol 3-phosphate', color: [0.62, 0.42, 0.1],
      clue: 'The centre of each charged group on the carriers and the energy currency. The hydrogen carrier used for building differs from the one used for burning by just one more of these.',
      description: 'Each marks a phosphate group. ATP has three in a row; coenzyme A has two in its middle and one on its ribose; NADPH has two in its middle and the one extra, on a ribose, that distinguishes it from NADH. Enzymes tell NADPH from NADH by that extra phosphate, which lets the cell run reductive synthesis and oxidative breakdown at the same time from separate pools.' },
    S: { name: 'Sulphur atoms', kind: 'the working end of coenzyme A · and one in biotin', color: [0.6, 0.55, 0.15],
      clue: 'The atom by which a carrier holds its cargo: the two-carbon unit, the three-carbon donor and the growing chain are each joined to it by an energy-rich bond.',
      description: 'Acyl groups are carried as thioesters: joined to the sulphur at the end of the phosphopantetheine arm of coenzyme A or of the acyl carrier protein. A thioester is an energy-rich bond, which makes the acyl group easy to hand on. Biotin has a sulphur as well, in one of its two rings, which takes no part in its work.' },
  },
  tracks: [
    { id: 'path', name: 'Lipogenesis (the whole route)', kind: 'in the cytosol · liver, fat tissue, lactating breast', color: [0.45, 0.45, 0.5],
      arrows: [[[-0.5, -4.75], [-0.5, -4.35]], [[-0.5, -0.68], [-0.5, -0.2]], [[0.9, -0.4], [-0.2, -0.4]], [[-0.5, 1.4], [-0.5, 1.85]], [[-0.2, 1.5], [0.7, 1.8], [1.6, 1.6], [1.8, 1.05], [1.45, 0.75]], [[-0.5, 2.92], [-0.5, 3.5]], [[1.2, 4.4], [0.88, 4.4]]],
      clue: 'The whole route from the six-carbon acid leaving the mitochondrion up to stored fat. It runs in the cytosol, chiefly of the liver, after a meal, when insulin is high.',
      description: 'The making of fatty acids from acetyl-CoA, and so from excess carbohydrate. It runs in the cytosol, mainly of the liver, also of fat tissue and the lactating breast, in the fed state: insulin switches it on, glucagon and adrenaline switch it off. It is not beta-oxidation run backwards: synthesis is in the cytosol, holds the chain on the acyl carrier protein, uses NADPH and adds two carbons at a time from malonyl-CoA, while breakdown is in the mitochondrion, holds the chain on coenzyme A, makes NADH and FADH2 and releases acetyl-CoA. Read from the bottom up; the curved arrow stands for the six further rounds of chain building.' },
    { id: 'acc', name: 'Acetyl-CoA carboxylase (the committed step)', kind: 'rate-limiting · needs biotin, ATP and carbon dioxide', color: [0.55, 0.3, 0.3],
      arrows: [[[-0.5, -2.8], [-0.5, -2.3]], [[0.75, -2.6], [-0.2, -2.6]]],
      clue: 'The step that commits two-carbon units to becoming fat, and the slowest of the route: the place where hormones and the cell\'s own signals turn the making of fat up or down.',
      description: 'Acetyl-CoA + CO2 (as bicarbonate) + ATP give malonyl-CoA, on an enzyme that needs biotin: the committed and rate-limiting step of fatty acid synthesis. It is activated by citrate, which makes the enzyme join into active filaments, and by insulin, which has a phosphate removed from it. It is inhibited by palmitoyl-CoA, the end product, and by phosphorylation: by AMP-activated kinase when the cell is short of energy, and under glucagon and adrenaline.' },
  ],
};

function lipogenesis(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the lipogenesis scene needs its file of real molecules');
  const parts = pathway(scan, spec);
  const raw = scan.get('fas');
  if (!raw) throw new Error('the lipogenesis scene needs the surface of the enzyme (pipeline/molecules/lipogenesis.py)');
  // the enzyme, placed as pathway() places the molecules: the diagram centred on its molecules, enlarged, lifted
  const { U } = N, lift = 1.2, all = spec.mols.flatMap((m) => [m.at, ...(m.also ?? [])]);
  const cx = (Math.min(...all.map((a) => a[0])) + Math.max(...all.map((a) => a[0]))) / 2, cy = (Math.min(...all.map((a) => a[1])) + Math.max(...all.map((a) => a[1]))) / 2;
  const g = raw.clone().translate(N.FAS_AT[0] - cx, N.FAS_AT[1] - cy, 0).scale(U, U, U).translate(0, lift, 0);
  const p = g.attributes.position; let b = 0;
  for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i;
  parts.push({ id: 'micro-lg-fas', name: 'Fatty acid synthase', kind: `one protein of two chains · ${N.FAS[0].toFixed(0)} × ${N.FAS[1].toFixed(0)} nm`, cls: 'organ', color: [0.3, 0.28, 0.44], geometry: g, label: new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)),
    clue: 'One very large protein, a pair of identical chains, that itself carries out every reaction of every round of chain building, passing the chain from one active site to the next on a swinging arm. It is drawn to the same scale as the molecules.',
    description: `A single multi-enzyme protein: two identical chains of about 2,500 amino acids, each with seven enzyme activities and an acyl carrier protein. The carrier holds the growing chain on a long arm made from pantothenate (vitamin B5) and swings it from one active site to the next: condensation, reduction, dehydration, reduction, seven times over, and then release of palmitate. Insulin and a diet rich in carbohydrate increase the amount of the enzyme; fasting lowers it. Shown is the real surface of the enzyme of the pig, set to one side at the same scale as the molecules, which react in the clefts at its two sides. The carrier protein and the releasing enzyme at the end of each chain move too freely to be seen in the crystal, and are missing here.` });
  const facts = [
    `Scale: ${(N.U * 1e9 / 1e6).toFixed(0)} million times life size for every molecule and for the enzyme. A carbon-carbon single bond in these molecules is on average ${N.BOND} nm; palmitate, bent as it is here, is ${N.PALMITATE.join(' by ')} nm; fatty acid synthase is ${N.FAS[0].toFixed(0)} by ${N.FAS[1].toFixed(0)} nm and ${N.FAS[2]} nm thick. Read from the bottom up: citrate, acetyl-CoA, malonyl-CoA, the growing chain, palmitate, triglyceride.`,
    'Real, not drawn: each molecule\'s atoms are placed from coordinates measured in a crystal structure in the Protein Data Bank (through its dictionary of chemical components), so each is shown in one real shape, the one it had when bound to a protein. The enzyme is the surface computed from the atoms of pig fatty acid synthase (Protein Data Bank entry 2VZ8, X-ray, 3.2 Å). Hydrogens are not shown: X-rays do not see them.',
    `A diagram: where the molecules stand, and the arrows between them. The enzyme is set to one side so that the molecules can be seen; in the cell they are dissolved and tumbling, and the chain is built inside the enzyme. Each molecule's part is its carbon atoms and bonds; the oxygens, nitrogens, phosphorus and sulphur atoms are parts of their own.`,
    `Simplified or left out: only the first of the seven rounds is drawn, and not its three intermediates; the growing chain is shown on coenzyme A, though on the enzyme it is on the acyl carrier protein; oxaloacetate, free coenzyme A, ADP and the steps between glycerol 3-phosphate and triglyceride are not shown; the triglyceride is tristearin (three chains of 18 carbons, where palmitate has 16), the form the dictionary holds. Of the enzyme's ${N.FAS_CHAIN} amino acids in each chain the crystal shows ${N.FAS_SEEN[0]} and ${N.FAS_SEEN[1]}.`,
    'The sum: 8 acetyl-CoA + 7 ATP + 14 NADPH give 1 palmitate (with 8 CoA, 7 ADP, 7 phosphate, 14 NADP+ and 6 water). Synthesis against beta-oxidation: cytosol against mitochondrion; acyl carrier protein against coenzyme A; NADPH against NAD+ and FAD; two carbons added from malonyl-CoA against two carbons removed as acetyl-CoA.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'lipogenesis', title: 'Making fat: fatty acid synthesis', view: [0, 0.05, 1], first: 'Lipogenesis (the whole route)', wide: 1.4, build: lipogenesis,
  names: ["Citrate", "Acetyl-CoA", "Bicarbonate", "ATP", "Biotin", "Malonyl-CoA", "NADPH", "Butyryl-CoA (the chain after one round)", "Palmitate", "Glycerol 3-phosphate", "Triglyceride", "Oxygen atoms", "Nitrogen atoms", "Phosphorus atoms", "Sulphur atoms", "Lipogenesis (the whole route)", "Acetyl-CoA carboxylase (the committed step)", "Fatty acid synthase"],
  of: () => false,
  blurb: 'How the liver turns excess carbohydrate into fat after a meal, shown with the real shapes of the molecules: citrate out of the mitochondrion, the committed step to malonyl-CoA, the chain built two carbons at a time to palmitate, and its storage as triglyceride. Beside them, to the same scale, the real enzyme that builds the chain.',
};
