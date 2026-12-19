import * as THREE from 'three';
import { blob, box, merge, V, rng, tube, stick, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The absorptive cell of the small intestine, carrier by carrier: three enterocytes side by side, one from each stretch of
 * the small intestine, each with the carriers that stretch is known for (iron in the duodenum; sugars, amino acids,
 * peptides and fat in the jejunum; vitamin B12 and bile acids in the terminal ileum). In micrometres, then enlarged by one
 * factor. The carriers and the molecules are drawn as patches and beads hundreds of times too large, and say so.
 * "measured": checked against the source named.
 */
const E = {
  /** metres of the scene per micrometre: 6000 times life size */
  U: 0.006,
  /** the absorptive cell, tall. measured: surface epithelium 35 +/- 1.9 um high in normal duodenal biopsies (Das et al. 2019, Intest Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC6667359/); 33 um, as in the villus scene */
  CELL_H: 33,
  /** the cell, wide and deep. A drawing choice: real enterocytes are narrower columns; they are drawn wider so that the carriers of each can be seen side by side */
  CELL_W_DRAWN: 12,
  /** microvilli, long. measured: "microvilli (singular = microvillus) are much smaller (1 µm) than villi" (OpenStax A&P 2e 23.5, opened; https://openstax.org/books/anatomy-and-physiology-2e/pages/23-5-the-small-and-large-intestines); ~100 nm diameter by ~1-3 um length depending on region (BioNumbers BNID 111734 citing Wheater's Functional Histology, snippet only). OpenStax's 1 um is drawn, the same value the villus scene uses (it imports this one) */
  MICROVILLUS: 1,
  /** a microvillus drawn across: three times too thick, so that the brush border shows at all */
  MICROVILLUS_DRAWN: 0.3,
  /** the nucleus, across. measured: a cell nucleus is about 6 um across (as in the generic cell and collecting duct scenes) */
  NUCLEUS: 6,
  /** a patch of carriers in a membrane, across. A drawing: a real carrier is about 10 nm, so these are about 150 times too large */
  PATCH_DRAWN: 1.5,
  /** a chylomicron, across. measured: "CM are the largest lipoproteins, ranging from 75-1,200 nm in diameter" (Gugliucci 2024, Front Endocrinol 14:1322869; https://www.frontiersin.org/journals/endocrinology/articles/10.3389/fendo.2023.1322869/full). Drawn at the top of that range */
  CHYLO: 1.2,
  /** a micelle, ferritin shell, intrinsic factor and the other single molecules, drawn across. A drawing: they are a few nanometres to tens of nanometres, so these are tens to hundreds of times too large */
  BEAD_DRAWN: 0.6,
  /** the capillary under the cells. measured: capillary lumen 5-10 um (OpenStax A&P 2e 20.1), 8 um as in the villus scene */
  CAPILLARY: 8,
  /** the lacteal, drawn across. measured: lymphatic capillaries may reach 100 um in diameter (Histology Guide EM 357, as in the villus scene, which draws 30 um); drawn here at 10 um, a third of that, so that it fits under one cell */
  LACTEAL_DRAWN: 10,
};

/** the length of a microvillus, shared with the villus scene so that one structure has one length on the ladder */
export const MICROVILLUS_UM = E.MICROVILLUS;

/** Numbers said in the text and the readout */
const F = {
  /** sodium ions carried with each glucose by SGLT1. measured: "SGLT1/Sglt1 is a secondary active transporter that translocates one d-glucose molecule together with two sodium ions into cells" (Koepsell 2020, Pflugers Arch 472:1207; https://pmc.ncbi.nlm.nih.gov/articles/PMC7462918/); "transports sodium and glucose with a 2:1 stoichiometry" (Song et al. 2016, Expert Opin Ther Targets 20:1109; https://pmc.ncbi.nlm.nih.gov/articles/PMC5045806/) */
  NA_PER_GLUCOSE: 2,
  /** monosaccharides absorbed, grams per hour. measured: "absorbing monosaccharides at an estimated rate of 120 grams per hour" (OpenStax A&P 2e 23.7; https://openstax.org/books/anatomy-and-physiology-2e/pages/23-7-chemical-digestion-and-absorption-a-closer-look) */
  SUGAR_G_H: 120,
  /** share of dietary lipid and of protein absorbed in the small intestine, per cent. measured: "About 95 percent of lipids are absorbed in the small intestine"; "Almost all (95 to 98 percent) protein is digested and absorbed in the small intestine" (same section) */
  FAT_PCT: 95, PROTEIN_PCT: [95, 98] as [number, number],
  /** iron lost each day, mg, and iron in the whole body, g; iron recycled from old red cells, mg a day. measured: "The daily losses of iron, 1-2 mg in adults, represent less than 0.1% of the 3-4 g of total iron in the human body"; "The recycling of erythrocytes generates a stream of 20-25 mg of iron a day" (Ganz and Nemeth 2012, Biochim Biophys Acta 1823:1434; https://pmc.ncbi.nlm.nih.gov/articles/PMC4048856/) */
  IRON_LOSS_MG: [1, 2] as [number, number], BODY_IRON_G: [3, 4] as [number, number], IRON_RECYCLED_MG: [20, 25] as [number, number],
  /** iron atoms one ferritin shell can hold. measured: "up to 4,500 iron atoms" (Gulec, Anderson and Collins 2014, Am J Physiol GI 307:G397; https://pmc.ncbi.nlm.nih.gov/articles/PMC4137115/) */
  FERRITIN_FE: 4500,
  /** vitamin B12: body store, mg; need, ug a day; share of an oral dose taken up without intrinsic factor, per cent. measured: "typically 3-5 mg"; 2 to 4 ug/day; "1-5% of the oral dose of vitamin B12 is passively absorbed along the entire length of the digestive tract" (Halczuk et al. 2023, Nutrients 15:2734; https://pmc.ncbi.nlm.nih.gov/articles/PMC10305463/) */
  B12_STORE_MG: [3, 5] as [number, number], B12_NEED_UG: [2, 4] as [number, number], B12_PASSIVE_PCT: [1, 5] as [number, number],
  /** bile acids reabsorbed in the terminal ileum, per cent. measured: "Most bile acids (95%) are reabsorbed in the brush border membrane of the terminal ileum" (Chiang 2013, Compr Physiol 3:1191; https://pmc.ncbi.nlm.nih.gov/articles/PMC4422175/) */
  BILE_ACID_PCT: 95,
  /** chylomicron diameter, nm. measured: 75-1,200 nm (Gugliucci 2024, as for CHYLO above) */
  CHYLO_NM: [75, 1200] as [number, number],
};

const X = { duo: -E.CELL_W_DRAWN, jej: 0, ile: E.CELL_W_DRAWN };
const FRONT = 3.6;                       // how far forward (z) the carriers sit on a face, so the front view shows them
const CAP_Y = -0.7 - E.CAPILLARY / 2 - 0.6, CAP_Z = 3, LAC_Y = CAP_Y - E.CAPILLARY / 2 - E.LACTEAL_DRAWN / 2 - 1.5, LAC_Z = -3.5;

function enterocyte() {
  const { U } = E, rand = rng(53), H = E.CELL_H, W = E.CELL_W_DRAWN, HALF = W / 2;
  /** a cell opened at the front: its back, sides, top and bottom as thin walls, so that what is inside can be seen */
  const cell = (x: number) => { const a = x - HALF * 0.95, b = x + HALF * 0.95, z0 = -HALF * 0.95, z1 = HALF * 0.95, t = 0.3; return merge([box(a, 0, z0, b, H, z0 + t), box(a, 0, z0, a + t, H, z1), box(b - t, 0, z0, b, H, z1), box(a, H - t, z0, b, H, z1), box(a, 0, z0, b, t, z1)]); };
  /** a patch in a membrane: blobs at these x on the apical (top) or basolateral (bottom) face, at the front */
  const patch = (xs: number[], where: 'apical' | 'basal', dz = 0) => {
    const p = E.PATCH_DRAWN / 2, y = where === 'apical' ? H : 0, out: THREE.BufferGeometry[] = [];
    for (const x of xs) out.push(blob(p, p * 0.8, p, x, y, FRONT + dz, 9), blob(p, p * 0.8, p, x + 0.3, y, FRONT - 2.2 + dz, 9));
    return { g: merge(out), at: V(xs[0], y, FRONT + dz) };
  };
  const beads = (n: number, c: THREE.Vector3, spread: THREE.Vector3, r = E.BEAD_DRAWN / 2, seg = 7) => { const out: THREE.BufferGeometry[] = []; for (let k = 0; k < n; k++) out.push(blob(r, r, r, c.x + (rand() - 0.5) * spread.x, c.y + (rand() - 0.5) * spread.y, c.z + (rand() - 0.5) * spread.z, seg)); return merge(out); };
  // the brush border: a lawn of microvilli on every cell
  const mv: THREE.BufferGeometry[] = [];
  for (const x0 of [X.duo, X.jej, X.ile]) for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) {
    const x = x0 - HALF * 0.85 + (i + 0.5) * (W * 0.85 / 9), z = -HALF * 0.85 + (j + 0.5) * (W * 0.85 / 5);
    mv.push(stick(V(x, H, z), V(x, H + E.MICROVILLUS, z), E.MICROVILLUS_DRAWN / 2, 5, true));
  }
  const tj: THREE.BufferGeometry[] = [];
  for (const x of [X.duo, X.jej, X.ile]) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as [number, number][]) tj.push(box(x + a * HALF * 0.95 - 0.2, H - 1.4, b * HALF * 0.95 - 0.2, x + a * HALF * 0.95 + 0.2, H - 0.4, b * HALF * 0.95 + 0.2));
  const nuclei = merge([X.duo, X.jej, X.ile].map((x) => blob(E.NUCLEUS / 2 * 0.8, E.NUCLEUS / 2 * 1.3, E.NUCLEUS / 2 * 0.8, x, 7, -1.5, 12)));
  // the jejunal cell: sugars, amino acids, peptides, fat
  const sglt1 = patch([X.jej - 4.2], 'apical'), glut5 = patch([X.jej - 1.6], 'apical'), aa = patch([X.jej + 1.2], 'apical'), pept1 = patch([X.jej + 3.9], 'apical');
  const glut2 = patch([X.jej - 3], 'basal');
  const pump = patch([X.duo + 3.6, X.jej + 3.4, X.ile + 3.6], 'basal');
  const ser: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) { const y = H * (0.55 + k * 0.08); ser.push(tube([V(X.jej - 4, y, -1), V(X.jej - 1.5, y + 0.8, 0.6), V(X.jej + 1, y - 0.5, -0.4), V(X.jej + 3.8, y + 0.4, 0.8)], 0.28, 6, 4)); }
  const chylo = merge([V(X.jej + 1.5, H * 0.45, 1.5), V(X.jej + 2.6, H * 0.3, 2.2), V(X.jej + 0.6, H * 0.18, 1.2), V(X.jej + 2, 1.6, 0.4), V(X.jej + 1.4, -1.2, -1.6)].map((p) => blob(E.CHYLO / 2, E.CHYLO / 2, E.CHYLO / 2, p.x, p.y, p.z, 10)));
  const micelles = beads(9, V(X.jej, H + 4, 1), V(W * 0.7, 2, 6), 0.5, 8);
  // the duodenal cell: iron
  const dcytb = patch([X.duo - 3.6], 'apical'), dmt1 = patch([X.duo - 0.6], 'apical'), fpn = patch([X.duo - 1.6], 'basal');
  const ferritin = beads(10, V(X.duo + 0.5, H * 0.45, 1.5), V(W * 0.55, H * 0.3, 4), E.BEAD_DRAWN / 2, 8);
  const hepcidin = beads(6, V(X.duo - 1.5, CAP_Y + 1.2, CAP_Z + 1), V(4, 2, 2), 0.35, 6);
  // the ileal cell: vitamin B12 and bile acids
  const cubam = patch([X.ile - 3.2], 'apical'), asbt = patch([X.ile + 1.6], 'apical');
  const ifb12 = beads(6, V(X.ile - 3, H + 3.6, 2), V(4, 2, 3), 0.45, 8);
  const basement = box(-W * 1.55, -0.7, -HALF * 1.1, W * 1.55, 0, HALF * 1.1);
  const cap = new THREE.CylinderGeometry(E.CAPILLARY / 2, E.CAPILLARY / 2, W * 3.1, 16, 1, true).rotateZ(Math.PI / 2).translate(0, CAP_Y, CAP_Z);
  const lacteal = new THREE.CylinderGeometry(E.LACTEAL_DRAWN / 2, E.LACTEAL_DRAWN / 2, W * 1.6, 16, 1, true).rotateZ(Math.PI / 2).translate(X.jej + 3, LAC_Y, LAC_Z);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const up = (v: THREE.Vector3, d = E.PATCH_DRAWN) => at(v.clone().add(V(0, d, 0))), down = (v: THREE.Vector3, d = E.PATCH_DRAWN) => at(v.clone().add(V(0, -d, 0)));
  const dr = 'drawn far larger than life';
  const parts: MicroPart[] = [
    { id: 'micro-ent-duo', name: 'Duodenal enterocyte', kind: `${E.CELL_H} µm tall · where iron is taken up`, cls: 'organ', color: [0.4, 0.3, 0.26], geometry: fin(cell(X.duo)), label: at(V(X.duo - HALF * 0.6, H * 0.85, -HALF * 0.6)),
      clue: 'An absorptive cell from the first stretch of the small intestine: the only place where the body decides how much of one metal it takes in.',
      description: 'An absorptive cell of the duodenum. Most iron is taken up here and in the first part of the jejunum, and this is the only point at which the body controls how much iron it has: there is no regulated way to excrete it. The same cell also takes up sugars and amino acids, which are drawn on the middle cell.' },
    { id: 'micro-ent-jej', name: 'Jejunal enterocyte', kind: `${E.CELL_H} µm tall · sugars, amino acids, fat`, cls: 'organ', color: [0.38, 0.34, 0.24], geometry: fin(cell(X.jej)), label: at(V(X.jej, H * 0.92, -HALF * 0.6)),
      clue: 'An absorptive cell from the middle stretch of the small intestine, where most sugar, protein and fat of a meal is taken in.',
      description: `An absorptive cell of the jejunum, where most of a meal is absorbed: about ${F.FAT_PCT} per cent of fat and ${F.PROTEIN_PCT[0]} to ${F.PROTEIN_PCT[1]} per cent of protein are absorbed in the small intestine, and its carriers can take in monosaccharides at an estimated ${F.SUGAR_G_H} g an hour (OpenStax). Water-soluble nutrients leave its base for the capillary and the portal vein; fat leaves as chylomicrons for the lacteal.` },
    { id: 'micro-ent-ile', name: 'Ileal enterocyte', kind: `${E.CELL_H} µm tall · B12 and bile acids`, cls: 'organ', color: [0.32, 0.32, 0.29], geometry: fin(cell(X.ile)), label: at(V(X.ile + HALF * 0.6, H * 0.85, -HALF * 0.6)),
      clue: 'An absorptive cell from the last stretch of the small intestine, with two receptors and carriers found almost nowhere else in the gut.',
      description: `An absorptive cell of the terminal ileum. Two things are taken up here and hardly anywhere else: vitamin B12 bound to intrinsic factor, and bile acids (about ${F.BILE_ACID_PCT} per cent are reclaimed). So removing or inflaming the terminal ileum (Crohn disease, resection) can cause B12 deficiency and bile-acid diarrhoea, and, if the bile-acid pool runs down, poor fat absorption and gallstones.` },
    { id: 'micro-ent-brush', name: 'Brush border (microvilli)', kind: `microvilli ${E.MICROVILLUS} µm long · drawn ${Math.round(E.MICROVILLUS_DRAWN / 0.1)}× too thick`, cls: 'organ', color: [0.7, 0.62, 0.5], geometry: fin(merge(mv)), label: at(V(X.jej - 4.5, H + E.MICROVILLUS, HALF * 0.8)),
      clue: 'A lawn of tiny finger-like projections of the cell membrane facing the food, carrying the last digestive enzymes and the carriers.',
      description: 'The microvilli: about 100 nm across and 1 to 3 µm long, up to thousands on each cell, held up by actin. With the villi and the circular folds they multiply the absorbing surface. Their membrane carries the brush-border enzymes (lactase, sucrase-isomaltase, maltase, aminopeptidases, enteropeptidase) that finish digestion right at the carriers, and the carriers themselves. Lactase falls after childhood in most of the world, which is lactose intolerance.' },
    { id: 'micro-ent-sglt1', name: 'SGLT1 (sodium-glucose cotransporter)', kind: `${F.NA_PER_GLUCOSE} Na⁺ with each glucose or galactose · ${dr}`, cls: 'organ', color: [0.95, 0.75, 0.25], geometry: fin(sglt1.g), label: up(sglt1.at),
      clue: 'The apical carrier that drags two of the cell\u2019s commonest outside ions in with each glucose or galactose: secondary active transport.',
      description: `SGLT1 (SLC5A1), in the apical membrane: it carries ${F.NA_PER_GLUCOSE} sodium ions with each molecule of glucose or galactose (Koepsell 2020). It uses no ATP itself: the energy is the sodium gradient that the Na\u207A/K\u207A-ATPase keeps up at the other face, so this is secondary active transport, and glucose can be taken in against its own gradient. Oral rehydration solution works through it: glucose drags sodium in, and water follows. Fructose does not use it. A faulty SGLT1 causes glucose-galactose malabsorption, with severe diarrhoea in the newborn.` },
    { id: 'micro-ent-glut5', name: 'GLUT5 (fructose carrier)', kind: `facilitated diffusion · ${dr}`, cls: 'organ', color: [0.95, 0.5, 0.3], geometry: fin(glut5.g), label: up(glut5.at),
      clue: 'The apical carrier for the sugar of fruit: no sodium, no ATP, only down its own concentration gradient.',
      description: 'GLUT5 (SLC2A5), in the brush border: it lets fructose through by facilitated diffusion, down its concentration gradient, with no sodium and no ATP (OpenStax: fructose "is absorbed and transported by facilitated diffusion alone"; Koepsell 2020 for the carrier). Fructose then leaves the base of the cell by GLUT2 (and some GLUT5). Because it can only follow its gradient, a large load of fructose is absorbed less completely than glucose, which is why too much fruit juice can cause diarrhoea.' },
    { id: 'micro-ent-aa', name: 'Amino acid carriers', kind: `most with Na⁺ · ${dr}`, cls: 'organ', color: [0.45, 0.75, 0.95], geometry: fin(aa.g), label: up(aa.at),
      clue: 'A family of apical transport proteins that take single protein building blocks in, most of them with sodium.',
      description: 'A family of carriers, each for a group of amino acids (neutral, basic, acidic, imino), most of them coupled to sodium like SGLT1 (OpenStax: "Most carriers are linked to the active transport of sodium"). A fault in the neutral amino acid carrier B\u2070AT1 causes Hartnup disease, with too little tryptophan absorbed and pellagra-like signs. Amino acids leave the base of the cell by other carriers and go to the liver by the portal vein.' },
    { id: 'micro-ent-pept1', name: 'PepT1 (di- and tripeptides, with H⁺)', kind: `driven by protons · ${dr}`, cls: 'organ', color: [0.4, 0.55, 0.95], geometry: fin(pept1.g), label: up(pept1.at),
      clue: 'An apical carrier that takes in protein fragments two or three units long, driven by protons rather than sodium.',
      description: 'PepT1 (SLC15A1): a high-capacity, low-affinity carrier that takes di- and tripeptides into the cell with protons (Smith, Cl\u00e9men\u00e7on and Hediger 2013). The proton gradient is kept partly by the apical Na\u207A/H\u207A exchanger (NHE3), which in turn depends on the Na\u207A/K\u207A-ATPase, so this too is driven, at one more remove, by the pump. Inside the cell, peptidases cut the peptides to amino acids, which leave the base. PepT1 also carries peptide-like drugs (cefadroxil, enalapril, valacyclovir). Much of the protein of a meal enters as small peptides rather than single amino acids.' },
    { id: 'micro-ent-glut2', name: 'GLUT2 (sugar exit)', kind: `basolateral · facilitated diffusion · ${dr}`, cls: 'organ', color: [0.95, 0.65, 0.45], geometry: fin(glut2.g), label: down(glut2.at),
      clue: 'The carrier in the lower face through which all three simple sugars leave the cell for the blood, down their gradients.',
      description: 'GLUT2 (SLC2A2), in the basolateral membrane: glucose, galactose and fructose leave the cell through it by facilitated diffusion, down the gradient SGLT1 and GLUT5 have built up inside, into the capillary and on to the portal vein. It is the same carrier as in the liver cell (and in the beta cells of rodents; human beta cells rely mainly on GLUT1 and GLUT3, as the islet scene says). With a high glucose in the gut some GLUT2 is also put into the apical membrane, a point still debated.' },
    { id: 'micro-ent-pump', name: 'Na⁺/K⁺-ATPase', kind: `3 Na⁺ out, 2 K⁺ in · ${dr}`, cls: 'organ', color: [0.9, 0.35, 0.3], geometry: fin(pump.g), label: down(pump.at),
      clue: 'The pump in the lower face of every cell here that burns ATP to keep one ion low inside: the energy behind most of the carriers above.',
      description: 'The sodium-potassium pump of the basolateral membrane: three Na\u207A out and two K\u207A in for each ATP. It keeps sodium inside the cell low and the inside negative, and that gradient is what SGLT1, the sodium-coupled amino acid carriers, NHE3 (and so PepT1) and ASBT run on. It sits on the lower face only, which is what makes the transport go one way, from the gut to the blood.' },
    { id: 'micro-ent-ser', name: 'Smooth ER: fat rebuilt', kind: 'triglycerides remade, chylomicrons packed', cls: 'organ', color: [0.85, 0.8, 0.45], geometry: fin(merge(ser)), label: at(V(X.jej - 4, H * 0.75, 1)),
      clue: 'Tubes inside the cell where the fragments of fat that came in are joined back together and wrapped in protein for export.',
      description: 'The smooth endoplasmic reticulum, where monoglycerides and fatty acids that diffused in from the micelles are rebuilt into triglycerides, together with cholesterol esters and phospholipids. With apolipoprotein B-48 (one per particle), loaded by microsomal triglyceride transfer protein (MTP), they are packed into chylomicrons and passed through the Golgi (Gugliucci 2024). Without MTP (abetalipoproteinaemia) fat piles up in the enterocytes and fat-soluble vitamins are lost.' },
    { id: 'micro-ent-chylo', name: 'Chylomicrons', kind: `${E.CHYLO * 1000} nm, the largest · to the lacteal`, cls: 'organ', color: [1, 0.95, 0.75], geometry: fin(chylo), label: at(V(X.jej + 2.6, H * 0.3, 2.8)),
      clue: 'Droplets of rebuilt fat wrapped in protein, leaving the base of the cell; too large for a blood capillary, they enter lymph instead.',
      description: `Chylomicrons: the largest lipoproteins, ${F.CHYLO_NM[0]} to ${F.CHYLO_NM[1]} nm across (Gugliucci 2024), each with one apolipoprotein B-48. They leave the base of the cell by exocytosis and are too large to pass into a blood capillary, so they enter the lacteal, travel up the lymph to the thoracic duct, and reach the blood at the root of the neck without passing the liver first. Short- and medium-chain fatty acids are not packed: they go straight into the portal blood. Drawn here at the largest size; most are smaller.` },
    { id: 'micro-ent-micelles', name: 'Micelles (bile salts and fat)', kind: `in the lumen · ${dr}`, cls: 'organ', color: [0.9, 0.9, 0.55], geometry: fin(micelles), label: at(V(X.jej + 3, H + 5, 2)),
      clue: 'Tiny clusters, made by bile from the liver, that ferry the products of fat digestion through the watery layer next to the cells.',
      description: 'Mixed micelles: bile salts and lecithin around the fatty acids, monoglycerides, cholesterol and fat-soluble vitamins (A, D, E, K) that pancreatic lipase has freed. Fat itself does not dissolve in the watery layer over the brush border; the micelles carry it there, the lipids diffuse into the cell, and the bile salts stay behind in the lumen to be used again, and are finally reclaimed in the terminal ileum (the cell on the right). Without bile (a blocked bile duct) fat and the fat-soluble vitamins are lost in pale, fatty stools.' },
    { id: 'micro-ent-dcytb', name: 'Dcytb (ferric reductase)', kind: `Fe³⁺ to Fe²⁺ · ${dr}`, cls: 'organ', color: [0.75, 0.4, 0.25], geometry: fin(dcytb.g), label: up(dcytb.at),
      clue: 'An apical enzyme that changes iron in food to the form the next carrier can take, using electrons from vitamin C inside the cell.',
      description: 'Duodenal cytochrome b (DCYTB, CYBRD1): a ferric reductase in the brush border. Most iron in food that is not in haem is ferric (Fe\u00b3\u207A), which DMT1 cannot carry; DCYTB reduces it to ferrous (Fe\u00b2\u207A) with electrons from ascorbate inside the cell (Gulec, Anderson and Collins 2014). Vitamin C in a meal helps iron absorption for the same reason. Mice without DCYTB absorb iron almost normally, so other reductases help too. Haem iron, from meat, is taken up by a separate route and absorbed efficiently.' },
    { id: 'micro-ent-dmt1', name: 'DMT1 (Fe²⁺ in, with H⁺)', kind: `proton-coupled · ${dr}`, cls: 'organ', color: [0.55, 0.7, 0.35], geometry: fin(dmt1.g), label: up(dmt1.at),
      clue: 'The apical carrier that takes the reduced form of the metal in, together with a proton from the acid that has come down from the stomach.',
      description: 'Divalent metal transporter 1 (DMT1, SLC11A2): it carries ferrous iron into the cell together with H\u207A (proton-coupled), which is why the acid arriving from the stomach helps and why acid-suppressing drugs and gastrectomy can lead to iron deficiency. It also carries other divalent metals, such as manganese, and lead.' },
    { id: 'micro-ent-ferritin', name: 'Ferritin (iron stored)', kind: `up to ${F.FERRITIN_FE.toLocaleString('en-GB')} Fe a shell · ${dr}`, cls: 'organ', color: [0.7, 0.45, 0.25], geometry: fin(ferritin), label: at(V(X.duo + 2.6, H * 0.55, 3.5)),
      clue: 'Hollow protein shells inside the cell that lock away the metal the body does not need now; it is lost when the cell is shed a few days later.',
      description: `Ferritin: a protein shell that can hold up to ${F.FERRITIN_FE.toLocaleString('en-GB')} iron atoms (Gulec 2014). Iron that the body does not need is kept here instead of being passed on, and most of it is lost when the enterocyte is shed from the tip of the villus a few days later: a way of not absorbing iron that has already entered the cell. Ferritin in the blood, made by the liver and macrophages, is the usual measure of the body's iron stores.` },
    { id: 'micro-ent-fpn', name: 'Ferroportin and hephaestin', kind: `the only iron exit · ${dr}`, cls: 'organ', color: [0.8, 0.3, 0.2], geometry: fin(fpn.g), label: down(fpn.at),
      clue: 'The single exit for the metal in the lower face of the cell, with a copper enzyme beside it that re-oxidises the metal for its carrier in the blood.',
      description: 'Ferroportin (SLC40A1) is the only known exporter of iron from cells, here in the basolateral membrane. Hephaestin, a copper-containing ferroxidase anchored beside it, oxidises the iron back to Fe\u00b3\u207A, the form transferrin carries in the blood (Gulec 2014). Ferroportin is where the hormone hepcidin acts, so this exit, not the entry, is the main point of control. Copper deficiency impairs it, which is one way copper deficiency causes anaemia.' },
    { id: 'micro-ent-hepcidin', name: 'Hepcidin (from the liver)', kind: `a peptide hormone in the blood · ${dr}`, cls: 'organ', color: [0.85, 0.55, 0.85], geometry: fin(hepcidin), label: at(V(X.duo - 3, CAP_Y + 2.6, CAP_Z + 2.4)),
      clue: 'A small hormone made by the liver when iron is plentiful or in inflammation; it binds the cell\u2019s iron exit and has it destroyed.',
      description: `Hepcidin: a peptide hormone made by hepatocytes. When iron is plentiful, or in inflammation (through IL-6), the liver makes more; it binds ferroportin, which is taken into the cell and destroyed, so iron stays in the enterocyte (and in macrophages) and is lost when the cell is shed (Ganz and Nemeth 2012). Active red-cell production lowers it. Too much hepcidin gives the low serum iron of the anaemia of chronic disease; too little, from faults in HFE and related genes, gives hereditary haemochromatosis, with iron overload. The body loses only ${F.IRON_LOSS_MG[0]} to ${F.IRON_LOSS_MG[1]} mg of iron a day out of ${F.BODY_IRON_G[0]} to ${F.BODY_IRON_G[1]} g, so absorption must be matched to that.` },
    { id: 'micro-ent-cubam', name: 'Cubilin-amnionless receptor (cubam)', kind: `takes up B12 with intrinsic factor · ${dr}`, cls: 'organ', color: [0.85, 0.35, 0.6], geometry: fin(cubam.g), label: up(cubam.at),
      clue: 'The binding protein complex of the last stretch of the small intestine that recognises the stomach\u2019s carrier protein with its vitamin bound, and takes both in.',
      description: 'Cubam, the receptor made of cubilin and amnionless, in the brush border of the distal ileum: it recognises intrinsic factor with vitamin B12 bound and takes the complex in by endocytosis. In the cell B12 is freed in lysosomes, leaves the base and travels in the blood on transcobalamin, the form cells take up (Halczuk et al. 2023). Faults in cubilin or amnionless cause Imerslund-Gr\u00e4sbeck syndrome, B12 deficiency with protein in the urine (cubilin also works in the proximal tubule).' },
    { id: 'micro-ent-ifb12', name: 'Intrinsic factor with B12', kind: `from the stomach · ${dr}`, cls: 'organ', color: [0.95, 0.45, 0.65], geometry: fin(ifb12), label: at(V(X.ile - 5, H + 4.6, 3)),
      clue: 'A protein from the acid-secreting cells of the stomach, carrying a cobalt-containing vitamin down the whole small intestine to the one place that can take it in.',
      description: `Vitamin B12 bound to intrinsic factor. In the stomach, acid and pepsin free B12 from food and it binds haptocorrin; in the duodenum pancreatic proteases digest haptocorrin and B12 passes to intrinsic factor, made by the parietal cells (the same cells that make the acid). The complex resists digestion until the terminal ileum. Without intrinsic factor (pernicious anaemia, an autoimmune gastritis, or gastrectomy) B12 is not absorbed: a megaloblastic anaemia with nerve damage follows, but only after years, because the body holds ${F.B12_STORE_MG[0]} to ${F.B12_STORE_MG[1]} mg against a need of ${F.B12_NEED_UG[0]} to ${F.B12_NEED_UG[1]} µg a day. Large oral doses still work, because ${F.B12_PASSIVE_PCT[0]} to ${F.B12_PASSIVE_PCT[1]} per cent of a dose is absorbed passively without intrinsic factor (Halczuk 2023).` },
    { id: 'micro-ent-asbt', name: 'ASBT (bile acids, with Na⁺)', kind: `the ileal bile-acid carrier · ${dr}`, cls: 'organ', color: [0.4, 0.8, 0.45], geometry: fin(asbt.g), label: up(asbt.at),
      clue: 'A sodium-driven carrier of the last stretch of the small intestine that reclaims the detergents of bile so the liver can use them again.',
      description: `The apical sodium-dependent bile acid transporter (ASBT, SLC10A2) of the terminal ileum. It takes conjugated bile acids back with sodium; they leave the base by OST\u03b1-OST\u03b2 and return to the liver in the portal vein (Dawson and Karpen 2015). About ${F.BILE_ACID_PCT} per cent are reclaimed each pass: the enterohepatic circulation, shown in the bilirubin scene. Bile-acid sequestrants (cholestyramine) block this recycling, so the liver makes new bile acid from cholesterol and LDL cholesterol in the blood falls.` },
    { id: 'micro-ent-tj', name: 'Tight junctions', kind: 'the seal round the top of every cell', cls: 'organ', color: [0.64, 0.62, 0.48], geometry: fin(merge(tj)), label: at(V(X.ile - HALF * 0.95, H - 0.9, HALF * 0.95)),
      clue: 'A belt that seals the cells together just under the brush border, so that most of what is absorbed must go through the cells, past their carriers.',
      description: 'A belt of claudins and occludin round the top of every cell. It forces most nutrients through the cells and their carriers. The small intestine is a fairly leaky epithelium, so water and some sodium also pass between the cells, following the solutes the carriers move; in coeliac disease and other inflammation the seal weakens.' },
    { id: 'micro-ent-nuclei', name: 'Nuclei', kind: `about ${E.NUCLEUS} µm · near the base`, cls: 'organ', color: [0.45, 0.38, 0.55], geometry: fin(nuclei), label: at(V(X.jej, 7 + E.NUCLEUS * 0.65, -1)),
      clue: 'The control centres of the three cells, sitting low, near the blood side.',
      description: 'The nuclei of the absorptive cells, in the lower part of each column. Enterocytes live only a few days: they are made in the crypts, climb the villus and are shed at its tip, taking with them any iron stored in their ferritin.' },
    { id: 'micro-ent-basement', name: 'Basement membrane', kind: 'what the cells stand on', cls: 'organ', color: [0.64, 0.594, 0.457], geometry: fin(basement), label: at(V(X.ile + HALF, -0.35, HALF)),
      clue: 'The thin mat of collagen and laminin under the sheet of cells.',
      description: 'The basal lamina of collagen IV and laminin under the epithelium. Everything absorbed crosses it on its way to the capillary or the lacteal of the villus core.' },
    { id: 'micro-ent-capillary', name: 'Capillary (to the portal vein)', kind: `${E.CAPILLARY} µm across`, cls: 'artery', color: [0.64, 0.13, 0.1], geometry: fin(cap), open: true, label: at(V(X.ile + 2, CAP_Y, CAP_Z + E.CAPILLARY / 2)),
      clue: 'The small blood vessel under the cells. Sugars, amino acids, iron and the vitamin it carries away all pass the liver first.',
      description: 'A fenestrated capillary of the villus core. Sugars, amino acids, short-chain fatty acids, iron (on transferrin), B12 (on transcobalamin) and bile acids leave the cells into it, and it drains to the hepatic portal vein, so they pass the liver before the rest of the body (first-pass metabolism).' },
    { id: 'micro-ent-lacteal', name: 'Lacteal (lymph)', kind: `drawn ${E.LACTEAL_DRAWN} µm · real ones are wider`, cls: 'organ', color: [0.92, 0.9, 0.8], geometry: fin(lacteal), open: true, label: at(V(X.jej + 3 + W * 0.7, LAC_Y, LAC_Z + E.LACTEAL_DRAWN / 2)),
      clue: 'The blind-ended lymph vessel of the villus core: the only way out for the large fat droplets.',
      description: 'The lacteal, the lymph capillary in the middle of the villus (see the villus scene). Chylomicrons enter it through gaps between its cells, and the lymph, milky after a fatty meal (chyle), runs to the thoracic duct and the veins of the neck, so dietary fat reaches the blood without first passing the liver. Drawn narrower than life so that it fits under one cell.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size. The cells are ${E.CELL_H} µm tall, as measured in the duodenum; they are drawn ${E.CELL_W_DRAWN} µm wide, wider than real enterocytes, so that the carriers of each can be seen.`,
    'One sheet, three stretches of gut: the left cell is from the duodenum (iron), the middle from the jejunum (sugars, amino acids, peptides, fat), the right from the terminal ileum (B12, bile acids). In life each cell carries more than is drawn on it (the duodenal cell also takes up sugars, for example), and the three are far apart.',
    `Off scale: every carrier is a patch about ${E.PATCH_DRAWN} µm across, about 150 times too large, and there are thousands of each spread over the whole face; micelles, ferritin shells, intrinsic factor and hepcidin are beads tens to hundreds of times too large; the microvilli are three times too thick. Chylomicrons are drawn at ${E.CHYLO * 1000} nm, the top of their range.`,
    'Drawn, not scanned: the cells are blocks built to the sizes above, opened at the front so that the inside shows. Which patch sits where on a face is a drawing choice.',
  ];
  return { parts, facts };
}

/**
 * The carriers at work, one kind of nutrient after another: a diagram of the order of events on the parts of this scene.
 */
const ABS = {
  /** how long the sequence stands for, hours: a meal is absorbed over hours, the carriers all working at once. A drawing choice; no single figure is claimed */
  HOURS_DRAWN: 3,
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 42,
};
function carriers(): Motion {
  const { U } = E, H = E.CELL_H;
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.75, glow = 0.55): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const capFront = CAP_Z + E.CAPILLARY / 2 - 1, inCap = CAP_Y + 1;
  const through = (x: number, xOut: number, z = FRONT): Vec3[] => [[x, H + 4.5, z], [x, H + 0.2, z], [x, H * 0.7, z - 0.4], [(x + xOut) / 2, H * 0.35, z - 0.6], [xOut, 0.3, z], [xOut, -1.5, capFront], [xOut + 1.5, inCap, CAP_Z + 1]];
  const naIn = (x: number): Vec3[] => [[x - 0.4, H + 4.5, FRONT + 0.6], [x - 0.4, H + 0.2, FRONT + 0.4], [x - 0.6, H * 0.5, FRONT - 0.5], [X.jej + 3.4, 0.6, FRONT]];
  const pumpOut = (x: number): Vec3[] => [[x - 1, H * 0.45, FRONT - 1], [x, 0.4, FRONT], [x, -1.4, capFront], [x + 1, inCap, CAP_Z]];
  const kIn = (x: number): Vec3[] => [[x + 0.6, inCap, CAP_Z], [x + 0.4, -1.4, capFront], [x + 0.3, 0.4, FRONT], [x - 1.4, H * 0.4, FRONT - 1.4]];
  const fat: Vec3[][] = [0, 1, 2].map((k) => [[X.jej - 2 + k * 2, H + 4.2, 1 + k * 0.5], [X.jej - 2 + k * 2, H + 0.2, 1], [X.jej - 2 + k, H * 0.62, 0], [X.jej + 1, H * 0.4, 1.2], [X.jej + 1.8, 0.5, 0.2], [X.jej + 2.5, -2.4, LAC_Z + 1.5], [X.jej + 3, LAC_Y, LAC_Z]]);
  const iron: Vec3[] = [[X.duo - 3.6, H + 4.5, FRONT], [X.duo - 3.6, H + 0.6, FRONT], [X.duo - 0.6, H + 0.4, FRONT], [X.duo - 0.6, H * 0.6, FRONT - 0.4], [X.duo - 1.6, H * 0.3, FRONT - 0.3], [X.duo - 1.6, 0.3, FRONT], [X.duo - 1.6, -1.5, capFront], [X.duo, inCap, CAP_Z + 1]];
  const b12: Vec3[] = [[X.ile - 3.2, H + 4.2, FRONT], [X.ile - 3.2, H + 0.2, FRONT], [X.ile - 2, H * 0.55, FRONT - 1], [X.ile - 1, H * 0.25, FRONT - 0.5], [X.ile - 1, 0.3, FRONT], [X.ile - 1, -1.5, capFront], [X.ile + 1, inCap, CAP_Z + 1]];
  const bileAcid: Vec3[] = [[X.ile + 1.6, H + 4.2, FRONT], [X.ile + 1.6, H + 0.2, FRONT], [X.ile + 2.2, H * 0.5, FRONT - 1], [X.ile + 2.6, 0.3, FRONT], [X.ile + 2.6, -1.5, capFront], [X.ile + 4, inCap, CAP_Z + 1]];
  const P = [0, 0.14, 0.28, 0.42, 0.56, 0.72, 0.86];
  const dot = 0.7 * U;
  const tracks: Track[] = [
    lit('Na⁺/K⁺-ATPase', [1, 0.45, 0.4], 0, 0.03, 0.12, 0.16),
    lit('SGLT1 (sodium-glucose cotransporter)', [1, 0.85, 0.3], P[1], P[1] + 0.03, P[2] - 0.01, P[2] + 0.02),
    lit('GLUT2 (sugar exit)', [1, 0.7, 0.45], P[1] + 0.04, P[1] + 0.07, P[3] - 0.01, P[3] + 0.02),
    lit('GLUT5 (fructose carrier)', [1, 0.55, 0.35], P[2], P[2] + 0.03, P[3] - 0.01, P[3] + 0.02),
    lit('Amino acid carriers', [0.5, 0.85, 1], P[3], P[3] + 0.03, P[4] - 0.01, P[4] + 0.02),
    lit('PepT1 (di- and tripeptides, with H⁺)', [0.5, 0.65, 1], P[3], P[3] + 0.03, P[4] - 0.01, P[4] + 0.02),
    lit('Micelles (bile salts and fat)', [1, 1, 0.6], P[4], P[4] + 0.02, P[4] + 0.08, P[4] + 0.12),
    lit('Smooth ER: fat rebuilt', [1, 0.95, 0.5], P[4] + 0.03, P[4] + 0.06, P[5] - 0.02, P[5] + 0.01),
    lit('Chylomicrons', [1, 1, 0.85], P[4] + 0.06, P[4] + 0.09, P[5] - 0.01, P[5] + 0.02, 0.6),
    lit('Lacteal (lymph)', [1, 1, 0.8], P[4] + 0.09, P[4] + 0.12, P[5] - 0.01, P[5] + 0.02, 0.55),
    lit('Dcytb (ferric reductase)', [0.95, 0.55, 0.3], P[5], P[5] + 0.02, P[5] + 0.07, P[5] + 0.09),
    lit('DMT1 (Fe²⁺ in, with H⁺)', [0.6, 0.9, 0.35], P[5] + 0.02, P[5] + 0.04, P[5] + 0.09, P[5] + 0.11),
    lit('Ferritin (iron stored)', [0.95, 0.6, 0.3], P[5] + 0.04, P[5] + 0.06, P[6] - 0.01, P[6] + 0.02, 0.6),
    { kind: 'keys', part: 'Ferroportin and hephaestin', glow: 0.55, keys: [{ at: P[5] + 0.04, color: [1, 0.4, 0.25], tint: 0 }, { at: P[5] + 0.06, color: [1, 0.4, 0.25], tint: 0.8 }, { at: P[5] + 0.1, color: [1, 0.4, 0.25], tint: 0.8 }, { at: P[5] + 0.12, color: [0.25, 0.22, 0.25], tint: 0.6 }, { at: P[6] - 0.01, color: [0.25, 0.22, 0.25], tint: 0.6 }, { at: P[6] + 0.02, color: [0.25, 0.22, 0.25], tint: 0 }] },
    { kind: 'keys', part: 'Hepcidin (from the liver)', glow: 0.6, keys: [{ at: 0, show: false }, { at: P[5] + 0.08, show: true, color: [1, 0.6, 1], tint: 0.7 }, { at: P[6] - 0.005, color: [1, 0.6, 1], tint: 0.7 }, { at: P[6], show: false }] },
    lit('Intrinsic factor with B12', [1, 0.5, 0.75], P[6], P[6] + 0.02, 0.96, 1),
    lit('Cubilin-amnionless receptor (cubam)', [1, 0.4, 0.7], P[6] + 0.01, P[6] + 0.03, 0.96, 1),
    lit('ASBT (bile acids, with Na⁺)', [0.45, 1, 0.5], P[6] + 0.05, P[6] + 0.07, 0.97, 1),
    { kind: 'flow', name: 'Na⁺ pumped out (a marker)', paths: [pumpOut(X.duo + 3.6), pumpOut(X.jej + 3.4), pumpOut(X.ile + 3.6)], count: 18, radius: dot, colors: [[1, 0.7, 0.25]], emit: [0.01, 0.12], life: 0.06, brightness: 1.3 },
    { kind: 'flow', name: 'K⁺ pumped in (a marker)', paths: [kIn(X.duo + 3.6), kIn(X.jej + 3.4), kIn(X.ile + 3.6)], count: 12, radius: dot, colors: [[0.55, 1, 0.45]], emit: [0.01, 0.12], life: 0.06, brightness: 1.3 },
    { kind: 'flow', name: `Na⁺ in with glucose (${F.NA_PER_GLUCOSE} for each)`, paths: [naIn(X.jej - 4.2)], count: 16, radius: dot, colors: [[1, 0.7, 0.25]], emit: [P[1] + 0.01, P[2] - 0.02], life: 0.06, spread: 0.5 * U, brightness: 1.3 },
    { kind: 'flow', name: 'Glucose and galactose (a marker)', paths: [through(X.jej - 4.2, X.jej - 3)], count: 8, radius: 0.85 * U, colors: [[1, 1, 0.95]], emit: [P[1] + 0.01, P[2] - 0.02], life: 0.08, brightness: 1.4 },
    { kind: 'flow', name: 'Fructose (a marker)', paths: [through(X.jej - 1.6, X.jej - 3, FRONT - 0.6)], count: 8, radius: 0.85 * U, colors: [[1, 0.55, 0.35]], emit: [P[2] + 0.01, P[3] - 0.02], life: 0.08, brightness: 1.4 },
    { kind: 'flow', name: 'Amino acids and peptides (a marker)', paths: [through(X.jej + 1.2, X.jej + 1.2), through(X.jej + 3.9, X.jej + 2.4)], count: 14, radius: 0.8 * U, colors: [[0.5, 0.7, 1], [0.5, 0.85, 1]], emit: [P[3] + 0.01, P[4] - 0.02], life: 0.08, brightness: 1.4 },
    { kind: 'flow', name: 'Fat: micelle to chylomicron to lacteal (a marker)', paths: fat, count: 12, radius: 0.95 * U, colors: [[1, 1, 0.55], [1, 0.95, 0.6], [1, 1, 0.9]], emit: [P[4] + 0.01, P[5] - 0.03], life: 0.1, brightness: 1.3 },
    { kind: 'flow', name: 'Iron: Fe³⁺ to Fe²⁺ to Fe³⁺ on transferrin (a marker)', paths: [iron], count: 8, radius: 0.8 * U, colors: [[0.85, 0.35, 0.15], [0.5, 0.95, 0.4], [0.5, 0.95, 0.4], [0.5, 0.95, 0.4], [0.85, 0.35, 0.15]], emit: [P[5] + 0.01, P[5] + 0.08], life: 0.07, brightness: 1.4 },
    { kind: 'flow', name: 'B12 and bile acids (a marker)', paths: [b12, bileAcid], count: 10, radius: 0.8 * U, colors: [[1, 0.45, 0.7], [0.5, 1, 0.55]], emit: [P[6] + 0.01, 0.97], life: 0.08, brightness: 1.4 },
    {
      kind: 'readout', note: 'Steady values from the sources named in this scene; nothing here is computed.',
      items: [
        { label: 'SGLT1: Na⁺ per glucose', unit: '', text: `${F.NA_PER_GLUCOSE} : 1` },
        { label: 'Fat absorbed in the small intestine', unit: '%', text: `about ${F.FAT_PCT}` },
        { label: 'Chylomicrons', unit: 'nm', text: `${F.CHYLO_NM[0]}–${F.CHYLO_NM[1]}` },
        { label: 'Iron lost a day (and so absorbed)', unit: 'mg', text: `${F.IRON_LOSS_MG[0]}–${F.IRON_LOSS_MG[1]}` },
        { label: 'Iron in the body', unit: 'g', text: `${F.BODY_IRON_G[0]}–${F.BODY_IRON_G[1]}` },
        { label: 'Bile acids reclaimed (ileum)', unit: '%', text: `about ${F.BILE_ACID_PCT}` },
      ],
    },
  ];
  return {
    kind: 'schematic', seconds: ABS.HOURS_DRAWN * 3600, shown: ABS.SHOWN_DRAWN, loop: false, span: 'The absorption of a meal, carrier by carrier', uneven: true,
    units: { per: U, origin: [0, 1.2, 0] },
    note: 'A diagram of what each carrier does, drawn on the parts of this scene (OpenStax A&P 23.7, and the reviews named on each part). The beads of sodium, potassium, sugars, peptides, fat, iron, B12 and bile acids are markers, drawn, not counted, and far larger than molecules. Nothing here is computed.',
    scale: `A meal is absorbed over hours (about ${ABS.HOURS_DRAWN} are taken here: a drawing choice), with all of these carriers working at once and in different stretches of the gut. The captions take them one after another, each for the same time, so no step is shown at its true speed.`,
    phases: [
      { at: P[0], name: 'The pump sets the gradient', look: ['Na⁺/K⁺-ATPase', 'Capillary (to the portal vein)'],
        text: 'On the lower (basolateral) face of every absorptive cell, the Na\u207A/K\u207A-ATPase pumps three sodium ions out and two potassium ions in for each ATP. Sodium inside the cell stays low and the inside negative. Most of the carriers in the upper face run on that gradient, not on ATP of their own.' },
      { at: P[1], name: 'Glucose and galactose: in with sodium', look: ['SGLT1 (sodium-glucose cotransporter)', 'GLUT2 (sugar exit)'], deeper: 'µ:villus',
        text: `SGLT1 in the brush border carries ${F.NA_PER_GLUCOSE} Na\u207A with each glucose or galactose. Sodium runs down its gradient and drags the sugar in against the sugar\u2019s own gradient: secondary active transport. The sugar then leaves the base by GLUT2, by facilitated diffusion, into the capillary and the portal vein. Oral rehydration solution works this way: glucose pulls sodium in, and water follows.` },
      { at: P[2], name: 'Fructose: facilitated diffusion', look: ['GLUT5 (fructose carrier)', 'GLUT2 (sugar exit)'],
        text: 'Fructose enters by GLUT5, a carrier that only lets it run down its concentration gradient: facilitated diffusion, no sodium, no ATP. It leaves by GLUT2 like the other sugars. Because nothing drives it uphill, a large load of fructose is absorbed less completely than glucose.' },
      { at: P[3], name: 'Amino acids and small peptides', look: ['Amino acid carriers', 'PepT1 (di- and tripeptides, with H⁺)'],
        text: 'Single amino acids enter on a family of carriers, most of them coupled to sodium. Di- and tripeptides enter on PepT1 with a proton, the proton gradient being kept by the Na\u207A/H\u207A exchanger NHE3, which itself runs on the sodium gradient. Inside, peptidases cut them to amino acids, which leave the base for the portal blood. About 95 to 98 per cent of protein is digested and absorbed in the small intestine.' },
      { at: P[4], name: 'Fat: micelle to chylomicron to lacteal', look: ['Micelles (bile salts and fat)', 'Smooth ER: fat rebuilt', 'Chylomicrons', 'Lacteal (lymph)'],
        text: `Bile-salt micelles carry fatty acids and monoglycerides to the brush border, where they diffuse into the cell; the bile salts stay in the lumen. In the smooth ER they are rebuilt into triglycerides, wrapped with apolipoprotein B-48 by MTP into chylomicrons (${F.CHYLO_NM[0]} to ${F.CHYLO_NM[1]} nm), and released from the base. Too large for blood capillaries, they enter the lacteal and reach the blood by the thoracic duct, bypassing the liver.` },
      { at: P[5], name: 'Iron in the duodenum, under hepcidin', look: ['Dcytb (ferric reductase)', 'DMT1 (Fe²⁺ in, with H⁺)', 'Ferritin (iron stored)', 'Ferroportin and hephaestin'],
        text: `Dcytb reduces Fe\u00b3\u207A in food to Fe\u00b2\u207A, which DMT1 carries in with a proton. Inside, iron is stored in ferritin or leaves by ferroportin, the only exit, where hephaestin oxidises it back to Fe\u00b3\u207A for transferrin. When iron is plentiful (or in inflammation) the liver makes hepcidin, which has ferroportin destroyed: the iron stays in the cell and is lost when it is shed. Only ${F.IRON_LOSS_MG[0]} to ${F.IRON_LOSS_MG[1]} mg is lost a day, so that is about what is absorbed.` },
      { at: P[6], name: 'B12 and bile acids in the terminal ileum', look: ['Intrinsic factor with B12', 'Cubilin-amnionless receptor (cubam)', 'ASBT (bile acids, with Na⁺)'],
        text: `Vitamin B12, carried on intrinsic factor from the stomach\u2019s parietal cells, is taken in by cubam in the distal ileum and leaves in the blood on transcobalamin. Beside it, ASBT reclaims bile acids with sodium, about ${F.BILE_ACID_PCT} per cent of them, back to the liver by the portal vein. Pernicious anaemia (no intrinsic factor) or loss of the terminal ileum causes B12 deficiency, which shows only after years, as the body holds ${F.B12_STORE_MG[0]} to ${F.B12_STORE_MG[1]} mg.` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'enterocyte', title: 'Absorptive cell: the carriers', view: [0.15, 0.25, 1], organ: ['Digestive canal'], study: ['digestive'], build: enterocyte, motion: carriers(), first: 'Jejunal enterocyte', wide: 1.6,
  names: ["Duodenal enterocyte", "Jejunal enterocyte", "Ileal enterocyte", "Brush border (microvilli)", "SGLT1 (sodium-glucose cotransporter)", "GLUT5 (fructose carrier)", "Amino acid carriers", "PepT1 (di- and tripeptides, with H⁺)", "GLUT2 (sugar exit)", "Na⁺/K⁺-ATPase", "Smooth ER: fat rebuilt", "Chylomicrons", "Micelles (bile salts and fat)", "Dcytb (ferric reductase)", "DMT1 (Fe²⁺ in, with H⁺)", "Ferritin (iron stored)", "Ferroportin and hephaestin", "Hepcidin (from the liver)", "Cubilin-amnionless receptor (cubam)", "Intrinsic factor with B12", "ASBT (bile acids, with Na⁺)", "Tight junctions", "Nuclei", "Basement membrane", "Capillary (to the portal vein)", "Lacteal (lymph)"],
  of: (o) => o.system === 'digestive' && /duodenum|jejunum|ileum|small intestine/i.test(o.name),
  blurb: 'The absorptive cell, carrier by carrier: SGLT1, GLUT5 and GLUT2 for sugars, amino acid carriers and PepT1, micelles to chylomicrons, iron through Dcytb, DMT1, ferritin and ferroportin under hepcidin, and B12 on intrinsic factor in the terminal ileum.',
};
