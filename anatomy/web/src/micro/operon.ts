import * as THREE from 'three';
import { blob, merge, V, rng, tube, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * Gene regulation in one scene: the lac operon of E. coli (inducible), the trp operon (repressible, with attenuation),
 * and a gene of a human cell with its enhancer, activator, Mediator and chromatin. In nanometres, then enlarged by one
 * factor. The DNA is drawn at its measured width, but its length is compressed: each gene, thousands of base pairs long
 * (more than a micrometre), is drawn a few tens of nanometres long. Every protein is a plain shape about the size of a
 * protein, not its real shape.
 *
 * DRAWN, NOT STRUCTURAL. Structures of these proteins are in the Protein Data Bank (CC0): for example 1LBG, the lac
 * repressor on its operator (alpha carbons only); 1CGP, CAP with cAMP on DNA; 1TRO, the trp repressor on its operator. Building this scene
 * from them would be the next step, as for the replication scene.
 */
const G = {
  /** metres of the scene per nanometre: 4 million times life size */
  U: 0.004,
  /** the double helix, across. measured: diameter 2 nm (OpenStax Biology 2e 14.2, as in the DNA scene; https://openstax.org/books/biology-2e/pages/14-2-dna-structure-and-sequencing) */
  DNA: 2,
  /** how long a gene is drawn, nm. A drawing: a gene of a few thousand base pairs is about a micrometre of DNA (0.34 nm a base pair), so the genes here are drawn roughly thirty times too short */
  GENE_DRAWN: 34,
  /** a protein drawn across (the repressors, CAP, RNA polymerase, the transcription factors, Mediator). A drawing: each is a ball near the size of a protein of its kind (a few to about 15 nm), not its shape */
  PROTEIN_DRAWN: 9,
  /** a small molecule (allolactose, cAMP, tryptophan, an acetyl group) drawn across. A drawing: they are under a nanometre, so these are a few times too large */
  SMALL_DRAWN: 1.6,
  /** a nucleosome: across and thick. measured: disc about 5.5 nm in height and 11 nm in diameter, 147 bp (Cutter and Hayes 2015, FEBS Lett; https://pmc.ncbi.nlm.nih.gov/articles/PMC4598263/), as in the DNA scene */
  NUCLEOSOME: [11, 5.5] as [number, number],
  /** the rows, nm apart. A drawing choice */
  ROW_DRAWN: 70,
};

/** Numbers said in the text */
const F = {
  /** genes of the trp operon; tryptophans that bind one repressor. measured: "These five genes are next to each other in what is called the tryptophan (trp) operon"; "two tryptophan molecules bind to the trp repressor" (OpenStax Biology 2e 16.2; https://openstax.org/books/biology-2e/pages/16-2-prokaryotic-gene-regulation) */
  TRP_GENES: 5, TRP_PER_REPRESSOR: 2,
  /** genes of the lac operon. measured: "three genes named lac Z, lac Y, and lac A" (same section) */
  LAC_GENES: 3,
  /** the trp leader transcript, nucleotides; Trp codons in the leader peptide. measured: "the ~160 nucleotide (nt) trp operon leader transcript"; "Translation of the two Trp codons of trpL is used to sense the availability of charged tRNATrp" (Yanofsky 2007, RNA 13:1141; https://pmc.ncbi.nlm.nih.gov/articles/PMC1924887/) */
  LEADER_NT: 160, LEADER_TRP_CODONS: 2,
  /** the TATA box, bases upstream of the start of transcription. measured: "25 to 35 bases upstream of the transcriptional start site" (OpenStax Biology 2e 16.4; https://openstax.org/books/biology-2e/pages/16-4-eukaryotic-transcription-gene-regulation) */
  TATA_UPSTREAM: [25, 35] as [number, number],
  /** the furthest known enhancer of a human gene of development, base pairs: the ZRS limb enhancer of Sonic hedgehog. measured: it "acts over approximately 1 Mb to control spatio-temporal expression of Shh in the limb bud" (Hill and Lettice 2013, Phil Trans R Soc B 368:20120357; https://pmc.ncbi.nlm.nih.gov/articles/PMC3682722/) */
  ZRS_BP: 1e6,
  /** base pairs of DNA wound on one nucleosome. measured: 147 (Cutter and Hayes 2015, as for NUCLEOSOME) */
  WOUND: 147,
  /** microRNA: length of the mature strand, nucleotides; share of human genes targeted, per cent. measured: mature miRNAs "containing 21–23 nucleotides"; made by RNA polymerase II as a pri-miRNA, cut in the nucleus by Drosha with DGCR8 (the Microprocessor), exported by Exportin-5, cut by Dicer to a duplex of about 22 nucleotides, one strand loaded into RISC; silencing "either via mRNA degradation or preventing mRNA from being translated"; miRNAs appear to target about 60% of human genes (Wikipedia, MicroRNA, opened, CC BY-SA; https://en.wikipedia.org/wiki/MicroRNA). "Argonaute 2 is an RNase and is the catalytic centre of RISC"; the passenger strand "is degraded by RISC"; cleavage needs "a near-perfect complementary match", "Translational repression only requires a partial sequence match" (Wikipedia, RNA-induced silencing complex, opened) */
  MIR_NT: [21, 23] as [number, number], MIR_GENES_PCT: 60,
};

const ROW = { lac: G.ROW_DRAWN, trp: 0, euk: -G.ROW_DRAWN, mir: -2 * G.ROW_DRAWN };

function operon() {
  const { U } = G, rand = rng(17), r = G.DNA / 2, L = G.GENE_DRAWN, PR = G.PROTEIN_DRAWN / 2, SM = G.SMALL_DRAWN / 2;
  const seg = (x0: number, x1: number, y: number) => tube([V(x0, y, 0), V((x0 + x1) / 2, y, 0), V(x1, y, 0)], r, 8, 2);
  const smalls = (n: number, c: THREE.Vector3, s: THREE.Vector3) => merge(Array.from({ length: n }, () => blob(SM, SM, SM, c.x + (rand() - 0.5) * s.x, c.y + (rand() - 0.5) * s.y, c.z + (rand() - 0.5) * s.z, 7)));
  const ball = (x: number, y: number, z = 0, k = 1) => blob(PR * k, PR * k * 0.85, PR * k * 0.85, x, y, z, 16);
  // ---- the lac operon: lacI (with its own promoter), the CAP site, the promoter, the operator, lacZ lacY lacA
  const yl = ROW.lac, xl = -110;
  const lacI = seg(xl, xl + L * 0.8, yl), lacLink = seg(xl + L * 0.8, xl + L * 0.8 + 18, yl);
  const capSite = seg(xl + L * 0.8 + 18, xl + L * 0.8 + 26, yl), lacProm = seg(xl + L * 0.8 + 26, xl + L * 0.8 + 40, yl), lacOp = seg(xl + L * 0.8 + 40, xl + L * 0.8 + 48, yl);
  const z0 = xl + L * 0.8 + 48, lacGenes = seg(z0, z0 + L * 2.6, yl);
  const opX = xl + L * 0.8 + 44, capX = xl + L * 0.8 + 22, promX = xl + L * 0.8 + 33;
  const lacRep = ball(opX, yl + PR + r, 0, 1.1), cap = merge([ball(capX, yl + PR + r, 0, 0.75), smalls(2, V(capX, yl + PR * 2 + 1, 2), V(3, 1, 1))]);
  const allo = smalls(5, V(opX + 6, yl + PR * 2 + 4, 3), V(10, 4, 3));
  const lacPol = ball(promX, yl - PR - r, 0, 1.4);
  const lacMrna = tube([V(z0 + 2, yl - 8, 3), V(z0 + L * 0.9, yl - 12, 4), V(z0 + L * 1.8, yl - 9, 3), V(z0 + L * 2.5, yl - 13, 4)], 0.6, 6, 6);
  // ---- the trp operon: promoter and operator, the leader with its attenuator, trpE to trpA
  const yt = ROW.trp, xt = -110;
  const trpPO = seg(xt + 18, xt + 38, yt), trpLink = seg(xt, xt + 18, yt), leader = seg(xt + 38, xt + 62, yt), trpGenes = seg(xt + 62, xt + 62 + L * 4, yt);
  const trpRep = ball(xt + 30, yt + PR + r + 14, 0, 0.9), trp = smalls(F.TRP_PER_REPRESSOR + 4, V(xt + 30, yt + PR * 2 + 18, 2), V(16, 5, 3));
  const ribosome = merge([ball(xt + 48, yt - PR - 10, 2, 1.2), ball(xt + 48, yt - PR - 10 - PR * 1.1, 2, 0.8)]);
  const hp = (cx: number, cy: number, h: number) => tube([V(cx - 1.5, cy, 3), V(cx - 1.8, cy - h * 0.6, 3), V(cx, cy - h, 3), V(cx + 1.8, cy - h * 0.6, 3), V(cx + 1.5, cy, 3)], 0.5, 6, 4);
  const hairpins = merge([tube([V(xt + 40, yt - 3, 3), V(xt + 70, yt - 6, 3)], 0.5, 6, 6), hp(xt + 58, yt - 6, 7), hp(xt + 66, yt - 6, 7)]);
  // ---- a human gene: chromatin, an enhancer on a loop of DNA, the activator, Mediator, the promoter and RNA polymerase II
  const ye = ROW.euk, xe = -120;
  const loopPts = [V(xe, ye, 0), V(xe + 45, ye, 0), V(xe + 75, ye + 4, 0), V(xe + 92, ye + 22, -2), V(xe + 100, ye + 38, -2), V(xe + 116, ye + 40, -2), V(xe + 124, ye + 26, -2), V(xe + 120, ye + 8, 0), V(xe + 126, ye, 0), V(xe + 240, ye, 0)];
  const curve = new THREE.CatmullRomCurve3(loopPts, false, 'centripetal');
  const enhAt = curve.getPointAt(0.43), promAt = curve.getPointAt(0.565);
  const piece = (u0: number, u1: number) => { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 12; k++) pts.push(curve.getPointAt(u0 + (u1 - u0) * (k / 12))); return tube(pts, r, 8, 3); };
  const dnaEuk = merge([piece(0, 0.41), piece(0.45, 0.545), piece(0.59, 0.6)]), enhancer = piece(0.41, 0.45), tata = piece(0.545, 0.59), eGene = piece(0.6, 1);
  const nucs: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) nucs.push(new THREE.CylinderGeometry(G.NUCLEOSOME[0] / 2, G.NUCLEOSOME[0] / 2, G.NUCLEOSOME[1], 18, 1).rotateZ(Math.PI / 2).translate(xe + 10 + k * 15, ye, 0));
  for (let k = 0; k < 3; k++) nucs.push(new THREE.CylinderGeometry(G.NUCLEOSOME[0] / 2, G.NUCLEOSOME[0] / 2, G.NUCLEOSOME[1], 18, 1).rotateZ(Math.PI / 2).translate(xe + 150 + k * 15, ye, 0));
  const acetyl = smalls(10, V(xe + 32, ye + G.NUCLEOSOME[0] / 2 + 1.5, 2), V(48, 2, 4));
  const activator = ball(enhAt.x, enhAt.y + PR + r, enhAt.z, 0.8);
  const mediator = merge([ball((enhAt.x + promAt.x) / 2 + 4, (enhAt.y + promAt.y) / 2 + 2, 6, 1.1), ball((enhAt.x + promAt.x) / 2 + 9, (enhAt.y + promAt.y) / 2 - 4, 6, 0.9)]);
  const gtf = merge([ball(promAt.x + 3, promAt.y - PR - r, 0, 1.4), ball(promAt.x - 6, promAt.y - PR * 0.7 - r, 2, 0.6)]);
  const eMrna = tube([V(promAt.x + 14, ye - 10, 3), V(promAt.x + 50, ye - 14, 4), V(promAt.x + 90, ye - 11, 3)], 0.6, 6, 6);
  // ---- a microRNA, from its gene to its target: the hairpin cut by Drosha in the nucleus, out through a pore, cut by Dicer, one strand in RISC on an mRNA
  const ym = ROW.mir, xm = -120, NE = -55;
  const hairpin = (cx: number, cy: number, h: number, tail: number) => merge([tube([V(cx - 1.4 - tail, cy, 2), V(cx - 1.4, cy, 2), V(cx - 1.4, cy + h * 0.5, 2), V(cx - 1.4, cy + h, 2), V(cx, cy + h + 2, 2), V(cx + 1.4, cy + h, 2), V(cx + 1.4, cy + h * 0.5, 2), V(cx + 1.4, cy, 2), V(cx + 1.4 + tail, cy, 2)], 0.5, 6, 4)]);
  const priMir = merge([seg(xm, xm + 20, ym), hairpin(xm + 30, ym + r, 14, 10)]);
  const drosha = merge([ball(xm + 30 - PR * 0.9, ym + 6, 2, 0.8), ball(xm + 30 + PR * 0.9, ym + 6, 2, 0.6)]);
  const envelope = merge([new THREE.BoxGeometry(2, 34, 18).translate(NE, ym + 26, 0), new THREE.BoxGeometry(2, 34, 18).translate(NE, ym - 24, 0)]);
  const exportin = merge([ball(NE, ym + 2, 0, 0.7), hairpin(NE - 1, ym + 6, 10, 0)]);
  const dicer = merge([ball(-22, ym + 4, 0, 1.2), hairpin(-22 + PR * 1.3, ym + 2, 10, 0)]);
  const duplex = merge([tube([V(-2, ym + 10, 2), V(8, ym + 10, 2)], 0.5, 6, 3), tube([V(-2, ym + 11.4, 2), V(8, ym + 11.4, 2)], 0.5, 6, 3)]);
  const risc = ball(40, ym + PR * 0.9 + 1, 0, 1.0);
  const guide = tube([V(34, ym + 1.6, 3.5), V(46, ym + 1.6, 3.5)], 0.5, 6, 3);
  const target = tube([V(18, ym, 0), V(50, ym, 0), V(80, ym - 2, 0), V(110, ym, 0)], 0.6, 6, 6);
  const tRibo = merge([ball(88, ym - PR - 1, 2, 0.9), ball(88, ym - PR - 1 - PR * 0.9, 2, 0.6)]);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const dr = 'drawn: a plain shape';
  const parts: MicroPart[] = [
    // the lac operon
    { id: 'micro-op-laci', name: 'lacI gene (makes the repressor)', kind: 'its own promoter · always on', cls: 'organ', color: [0.55, 0.55, 0.6], geometry: fin(merge([lacI, lacLink])), label: at(V(xl + 8, yl + 4, 2)),
      clue: 'A gene just upstream of the sugar operon, read all the time, that makes the protein that keeps the operon switched off.',
      description: 'lacI, a separate gene with its own promoter, transcribed constantly at a low level: it makes the lac repressor. A mutant repressor that cannot bind the operator (lacI\u207B) gives an operon that is always on (constitutive); a mutant that cannot bind the inducer (lacI\u02e2, a "super-repressor") gives one that can never be turned on. Because the repressor is a diffusible protein it acts in trans: a good lacI copy on a plasmid restores control of a lacI\u207B cell.' },
    { id: 'micro-op-capsite', name: 'CAP site', kind: 'where CAP-cAMP binds', cls: 'organ', color: [0.9, 0.55, 0.25], geometry: fin(capSite), label: at(V(capX - 3, yl - 4, 2)),
      clue: 'A short stretch just upstream of the sugar operon\u2019s promoter where an activator binds when the favourite sugar has run out.',
      description: 'The binding site of the catabolite activator protein, just upstream of the promoter. When CAP with cAMP is bound here it helps RNA polymerase bind the weak lac promoter, so transcription becomes high. A DNA sequence that acts only on the genes on its own molecule acts in cis.' },
    { id: 'micro-op-lacprom', name: 'lac promoter', kind: 'where RNA polymerase binds', cls: 'organ', color: [0.4, 0.75, 0.45], geometry: fin(lacProm), label: at(V(promX, yl + 4, 2)),
      clue: 'The stretch of DNA where the bacterial transcription enzyme lands to start copying the three sugar genes.',
      description: 'The promoter of the lac operon, where bacterial RNA polymerase (with its sigma factor) binds to start transcription. On its own it is weak, which is why the help of CAP is needed for high expression.' },
    { id: 'micro-op-lacop', name: 'lac operator', kind: 'where the repressor binds', cls: 'organ', color: [0.85, 0.3, 0.3], geometry: fin(lacOp), label: at(V(opX + 2, yl - 4, 2)),
      clue: 'A short stretch, overlapping the start of transcription, that the shut-off protein sits on to block the copying enzyme.',
      description: 'The operator, a short DNA sequence between the promoter and lacZ. With the repressor bound to it, RNA polymerase cannot transcribe the genes. An operator mutation that the repressor cannot bind (O\u1d9c) gives constitutive expression, but only of the genes on the same DNA molecule: it acts in cis.' },
    { id: 'micro-op-lacgenes', name: 'lacZ, lacY, lacA', kind: `${F.LAC_GENES} genes, one mRNA · drawn short`, cls: 'organ', color: [0.4, 0.6, 0.85], geometry: fin(lacGenes), label: at(V(z0 + L * 1.3, yl + 4, 2)),
      clue: 'Three genes read together into one message: a sugar-splitting enzyme, a membrane carrier for the sugar, and a transferase.',
      description: `The ${F.LAC_GENES} structural genes (OpenStax): lacZ (\u03b2-galactosidase, which splits lactose into glucose and galactose and also makes allolactose), lacY (lactose permease, which brings lactose in) and lacA (thiogalactoside transacetylase). They are transcribed together into one polycistronic mRNA, the mark of an operon, and translated while the mRNA is still being made.` },
    { id: 'micro-op-lacrep', name: 'Lac repressor', kind: dr, cls: 'organ', color: [0.85, 0.35, 0.35], geometry: fin(lacRep), label: at(V(opX, yl + PR * 2 + 2, PR)),
      clue: 'The protein that sits on the operator and blocks transcription until a sugar derivative binds it and changes its shape.',
      description: 'The lac repressor, made from lacI. Free, it binds the operator and blocks transcription. When lactose is present, its isomer allolactose binds the repressor and changes its shape (an allosteric change), so it lets go of the operator: negative control, and an inducible operon. IPTG, which cannot be broken down, is used in the laboratory as an inducer for the same reason.' },
    { id: 'micro-op-allo', name: 'Allolactose (the inducer)', kind: 'drawn larger than life', cls: 'organ', color: [0.95, 0.95, 0.75], geometry: fin(allo), label: at(V(opX + 12, yl + PR * 2 + 6, 4)),
      clue: 'A small sugar made from the milk sugar inside the cell, which binds the shut-off protein and pulls it off the DNA.',
      description: 'Allolactose, made from lactose by the small amount of \u03b2-galactosidase present even when the operon is off. It is the inducer: it binds the repressor and makes it release the operator (OpenStax). So the cell turns on the genes for using lactose only when lactose is there.' },
    { id: 'micro-op-cap', name: 'CAP with cAMP', kind: dr, cls: 'organ', color: [0.95, 0.65, 0.25], geometry: fin(cap), label: at(V(capX - 4, yl + PR * 2 + 2, 3)),
      clue: 'An activator that binds the operon only when the cell\u2019s preferred sugar is scarce and a second messenger has risen.',
      description: 'The catabolite activator protein with cyclic AMP. When glucose falls, cAMP accumulates in the cell and binds CAP; CAP-cAMP binds the CAP site and helps RNA polymerase, so transcription becomes high (OpenStax): positive control. With glucose present, cAMP is low and CAP stays off, so even with lactose the operon is transcribed only at a low rate: catabolite repression, which makes the bacterium use glucose first.' },
    { id: 'micro-op-lacpol', name: 'RNA polymerase (bacterial)', kind: dr, cls: 'organ', color: [0.45, 0.75, 0.55], geometry: fin(lacPol), label: at(V(promX - 6, yl - PR * 2 - 2, PR)),
      clue: 'The single transcription enzyme of the bacterium, waiting at the promoter for the operator to be cleared.',
      description: 'Bacterial RNA polymerase, one enzyme for all genes, guided to promoters by a sigma factor. It reads the template strand 3\u2032 to 5\u2032 and makes RNA 5\u2032 to 3\u2032. In bacteria transcription and translation happen together, in the same compartment: ribosomes start on the mRNA before it is finished, which is what makes attenuation of the trp operon possible.' },
    { id: 'micro-op-lacmrna', name: 'lac mRNA', kind: 'one message for three proteins', cls: 'organ', color: [0.45, 0.85, 1], geometry: fin(lacMrna), label: at(V(z0 + L * 2.2, yl - 14, 5)),
      clue: 'A single message copied from all three sugar genes at once.',
      description: 'A polycistronic mRNA, read from all three lac genes, with a ribosome-binding site before each. Bacterial mRNAs last only minutes, so when the inducer goes, the enzymes stop being made quickly.' },
    // the trp operon
    { id: 'micro-op-trppo', name: 'trp promoter and operator', kind: 'the operator lies within the promoter', cls: 'organ', color: [0.8, 0.45, 0.6], geometry: fin(merge([trpPO, trpLink])), label: at(V(xt + 28, yt - 4, 2)),
      clue: 'Where transcription of the amino acid operon starts, and where its repressor sits when the amino acid is plentiful.',
      description: 'The promoter of the trp operon, with the operator inside it. When the trp repressor is bound here, RNA polymerase cannot start.' },
    { id: 'micro-op-leader', name: 'trpL leader and attenuator', kind: `about ${F.LEADER_NT} nucleotides · drawn short`, cls: 'organ', color: [0.95, 0.75, 0.4], geometry: fin(leader), label: at(V(xt + 50, yt + 4, 2)),
      clue: 'A stretch at the start of the amino acid operon, read before the genes, whose RNA can fold into a stop signal.',
      description: `The leader (trpL), about ${F.LEADER_NT} nucleotides of transcript before the first gene (Yanofsky 2007). It codes a short leader peptide with ${F.LEADER_TRP_CODONS} tryptophan codons in a row, and its RNA has four segments that can pair 1:2 and 3:4 (the 3:4 hairpin is a terminator, the attenuator) or 2:3 (an antiterminator).` },
    { id: 'micro-op-trpgenes', name: 'trpE to trpA', kind: `${F.TRP_GENES} genes for making tryptophan · drawn short`, cls: 'organ', color: [0.7, 0.5, 0.85], geometry: fin(trpGenes), label: at(V(xt + 62 + L * 2, yt + 4, 2)),
      clue: 'The genes for the enzymes that build an aromatic amino acid, read together into one message.',
      description: `The ${F.TRP_GENES} structural genes of the trp operon (OpenStax), for the enzymes that make tryptophan from chorismate. An anabolic pathway: the cell turns it off when the product is plentiful.` },
    { id: 'micro-op-trprep', name: 'Trp repressor', kind: dr, cls: 'organ', color: [0.75, 0.4, 0.7], geometry: fin(trpRep), label: at(V(xt + 30, yt + PR * 2 + 16, PR)),
      clue: 'A protein that is inactive alone and binds the operator only when the amino acid it controls binds it: the product turns its own pathway off.',
      description: `The trp repressor. On its own it cannot bind the operator; when ${F.TRP_PER_REPRESSOR} tryptophan molecules bind it (tryptophan is the corepressor), it binds the operator and blocks transcription (OpenStax). This is a repressible operon, the usual design for a biosynthetic pathway; the lac operon, inducible, is the usual design for breaking down a nutrient. Both are negative control.` },
    { id: 'micro-op-trp', name: 'Tryptophan (the corepressor)', kind: 'drawn larger than life', cls: 'organ', color: [0.95, 0.85, 0.95], geometry: fin(trp), label: at(V(xt + 42, yt + PR * 2 + 20, 4)),
      clue: 'The amino acid itself, which binds the repressor and so switches off the genes for making it.',
      description: 'Tryptophan, the end product of the pathway. Bound to the repressor it turns the operon off, and as charged tRNA\u1d40\u02b3\u1d56 it also sets the attenuator: two separate ways in which the product controls its own synthesis.' },
    { id: 'micro-op-ribosome', name: 'Ribosome on the leader', kind: dr, cls: 'organ', color: [0.55, 0.6, 0.75], geometry: fin(ribosome), label: at(V(xt + 48 - PR * 1.2, yt - PR - 10, 3)),
      clue: 'A protein-making machine translating the short first stretch of the message while the RNA is still being made; where it stalls decides whether the RNA folds into a stop signal.',
      description: `A ribosome translating the leader peptide right behind RNA polymerase. If tryptophan is short, charged tRNA\u1d40\u02b3\u1d56 is scarce, and the ribosome stalls at the ${F.LEADER_TRP_CODONS} Trp codons; segment 1 is then covered, segment 2 pairs with 3 (the antiterminator), the 3:4 terminator cannot form, and transcription goes on into the genes. If tryptophan is plentiful, the ribosome runs on to cover segment 2, 3 pairs with 4, and transcription stops at the attenuator (Yanofsky 2007). This needs translation coupled to transcription, so it is a bacterial mechanism.` },
    { id: 'micro-op-hairpins', name: 'Leader RNA hairpins', kind: '1:2 and 3:4, or 2:3', cls: 'organ', color: [1, 0.8, 0.45], geometry: fin(hairpins), label: at(V(xt + 66, yt - 14, 4)),
      clue: 'Folds of the start of the newly made message; one of them, rich in G and C and followed by U\u2019s, makes the enzyme fall off the DNA.',
      description: 'The leader transcript folds one of two ways. 1:2 with 3:4: the 3:4 hairpin, followed by a run of U, is an intrinsic terminator, and RNA polymerase falls off before the genes. 2:3: the antiterminator, which prevents 3:4 from forming, so the genes are transcribed. The ribosome decides which, by where it is when segment 3 is made.' },
    // a human gene
    { id: 'micro-op-chromatin', name: 'Nucleosomes (closed chromatin)', kind: `${G.NUCLEOSOME[0]} nm · ${F.WOUND} bp on each`, cls: 'organ', color: [0.6, 0.5, 0.65], geometry: fin(merge(nucs)), label: at(V(xe + 25, ye + G.NUCLEOSOME[0] / 2 + 1, 4)),
      clue: 'DNA wound tightly round positively charged protein spools; while it is packed this way, the transcription machinery cannot reach it.',
      description: `DNA wound ${F.WOUND} base pairs at a time round octamers of histones (see the DNA scene). Histones are positively charged and DNA negatively, so they bind tightly, and tightly packed chromatin keeps a gene silent (OpenStax Biology 2e 16.3). Methylation of cytosines in CpG islands of a promoter also silences a gene.` },
    { id: 'micro-op-acetyl', name: 'Acetyl groups on histones', kind: 'histone acetyltransferases · drawn larger than life', cls: 'organ', color: [0.4, 0.9, 0.7], geometry: fin(acetyl), label: at(V(xe + 45, ye + G.NUCLEOSOME[0] / 2 + 3, 5)),
      clue: 'Small two-carbon tags added to the lysines of the spool proteins; they take away positive charge, so the DNA is held less tightly and can be read.',
      description: 'Acetyl groups added to lysines of the histone tails by histone acetyltransferases (often brought by activators). The charge becomes less positive and the binding of DNA to the histones is relaxed (OpenStax Biology 2e 16.3), so the chromatin opens and the gene can be transcribed. Histone deacetylases remove them and close it again. Changes like these, passed on when cells divide without changing the sequence, are epigenetic.' },
    { id: 'micro-op-enhancer', name: 'Enhancer', kind: 'can be thousands of bases away', cls: 'organ', color: [0.95, 0.5, 0.25], geometry: fin(enhancer), label: at(V(enhAt.x - 6, enhAt.y + 2, 2)),
      clue: 'A stretch of DNA that raises transcription of a gene from far away, upstream, downstream or within it, by binding activating proteins.',
      description: `An enhancer: a binding site for specific transcription factors that can lie upstream, downstream or inside the gene, thousands of nucleotides away (OpenStax Biology 2e 16.4); the limb enhancer of Sonic hedgehog lies about ${F.ZRS_BP / 1e6} million base pairs from its gene (Hill and Lettice 2013). The DNA bends or loops to bring it to the promoter. Silencers are the same idea for repressors. Because each gene has its own set of enhancers, the same genome is read differently in each cell type.` },
    { id: 'micro-op-activator', name: 'Activator (transcription factor)', kind: dr, cls: 'organ', color: [1, 0.6, 0.3], geometry: fin(activator), label: at(V(enhAt.x, enhAt.y + PR * 2 + 2, 3)),
      clue: 'A specific protein that binds the far-off stretch of DNA and, through a bridging complex, helps the transcription machinery at the promoter.',
      description: 'A specific transcription factor with a DNA-binding domain (zinc finger, helix-turn-helix, leucine zipper) and an activation domain. Many are switched on by signals: a steroid hormone with its receptor, or a factor phosphorylated by a kinase cascade. It recruits Mediator and histone acetyltransferases.' },
    { id: 'micro-op-mediator', name: 'Mediator', kind: 'a large complex · drawn', cls: 'organ', color: [0.7, 0.7, 0.85], geometry: fin(mediator), label: at(V((enhAt.x + promAt.x) / 2 + 14, (enhAt.y + promAt.y) / 2, 8)),
      clue: 'A large multi-protein bridge between the activating proteins on the distant DNA and the enzyme and general factors at the start of the gene.',
      description: 'Mediator, a large complex of many proteins (drawn as two balls) that binds activators at the enhancer and RNA polymerase II with the general transcription factors at the promoter, so passing the signal across the loop of DNA. Bacteria have nothing like it.' },
    { id: 'micro-op-tata', name: 'TATA box and promoter', kind: `${F.TATA_UPSTREAM[0]}-${F.TATA_UPSTREAM[1]} bases upstream`, cls: 'organ', color: [0.4, 0.75, 0.45], geometry: fin(tata), label: at(V(promAt.x - 4, promAt.y - 3, 3)),
      clue: 'The core of the start site of a eukaryotic gene, a short run of two bases about thirty bases before the start, where the general factors assemble.',
      description: `The core promoter. Its TATA box (consensus 5\u2032-TATAAA-3\u2032) lies ${F.TATA_UPSTREAM[0]} to ${F.TATA_UPSTREAM[1]} bases upstream of the start of transcription (OpenStax Biology 2e 16.4); the TATA-binding protein, part of TFIID, binds it first and the other general transcription factors and RNA polymerase II follow.` },
    { id: 'micro-op-pol2', name: 'General factors and RNA polymerase II', kind: dr, cls: 'organ', color: [0.45, 0.75, 0.55], geometry: fin(gtf), label: at(V(promAt.x + 6, promAt.y - PR * 2 - 3, 3)),
      clue: 'The basal machinery that assembles at the start of every protein-coding gene; without help from far away it starts only rarely.',
      description: 'The general (basal) transcription factors (TFIID with TBP, TFIIB, TFIIH and others) and RNA polymerase II, which makes mRNA. TFIIH phosphorylates the polymerase\u2019s tail to set it going. Unlike the bacterial enzyme, it cannot find a promoter by itself.' },
    { id: 'micro-op-egene', name: 'A eukaryotic gene', kind: 'one gene, one promoter · drawn short', cls: 'organ', color: [0.4, 0.6, 0.85], geometry: fin(eGene), label: at(V(promAt.x + 60, ye + 4, 2)),
      clue: 'A gene of a human cell, with its own promoter: unlike the bacterial cases above, its genes are not grouped under one switch.',
      description: 'A gene of a human cell: each has its own promoter and is transcribed alone (human genes are not grouped in operons; only a few eukaryotes, such as nematodes, have any), as pre-mRNA that is then capped, spliced and polyadenylated in the nucleus before it is exported and translated (see the replication scene). Genes that must work together are coordinated by sharing enhancer sequences and transcription factors, not by sharing an mRNA.' },
    { id: 'micro-op-dna', name: 'DNA (compressed)', kind: `${G.DNA} nm wide · lengths drawn short`, cls: 'organ', color: [0.6, 0.62, 0.68], geometry: fin(dnaEuk), label: at(V(xe + 84, ye + 14, 2)),
      clue: 'The double strand that loops back on itself so that a distant control element can reach the start of the gene.',
      description: `The double helix, drawn at its ${G.DNA} nm width but with its length shortened many times over: a gene of a few thousand base pairs would be about a micrometre long here, and an enhancer can be ${F.ZRS_BP.toLocaleString('en-GB')} base pairs away. The loop is what lets distant elements act.` },
    { id: 'micro-op-emrna', name: 'pre-mRNA', kind: 'one gene, one message', cls: 'organ', color: [0.45, 0.85, 1], geometry: fin(eMrna), label: at(V(promAt.x + 80, ye - 13, 5)),
      clue: 'The first copy of the human gene, which must be processed in the nucleus before it can be translated.',
      description: 'The primary transcript of RNA polymerase II, which is capped, spliced and given a poly(A) tail before it leaves the nucleus. Translation cannot start until it reaches the cytoplasm, so the attenuation trick of bacteria is impossible here.' },
    // microRNA
    { id: 'micro-op-primir', name: 'pri-miRNA (a hairpin)', kind: 'made by RNA polymerase II · drawn short', cls: 'organ', color: [0.95, 0.55, 0.75], geometry: fin(priMir), label: at(V(xm + 30, ym + 22, 3)),
      clue: 'A transcript of a gene that codes no protein: it folds back on itself into a stem and loop, the first form of a tiny regulator.',
      description: 'A microRNA gene is transcribed by RNA polymerase II into a long primary transcript (pri-miRNA) that folds back on itself into a hairpin: a stem of paired bases and a loop (Wikipedia, MicroRNA). It is capped and tailed like an mRNA, but it codes no protein.' },
    { id: 'micro-op-drosha', name: 'Drosha and DGCR8 (the Microprocessor)', kind: `in the nucleus · ${dr}`, cls: 'organ', color: [0.75, 0.4, 0.6], geometry: fin(drosha), label: at(V(xm + 18, ym - 6, 4)),
      clue: 'A pair of proteins in the nucleus that crop the folded transcript, freeing the short stem-loop that will be exported.',
      description: 'Drosha, an RNase III enzyme, with its partner DGCR8: "DGCR8 orients the catalytic RNase III domain of Drosha to liberate hairpins from pri-miRNAs" (Wikipedia). The freed hairpin, the pre-miRNA, has a 2-nucleotide overhang at its 3\u2032 end that the exporter recognises.' },
    { id: 'micro-op-envelope', name: 'Nuclear envelope (a pore)', kind: 'drawn as two blocks with a gap', cls: 'organ', color: [0.5, 0.5, 0.6], geometry: fin(envelope), label: at(V(NE + 2, ym + 44, 4)),
      clue: 'The double wall that keeps the genes apart from the protein-making machinery, crossed only at its pores.',
      description: 'The nuclear envelope, drawn as a wall with one pore. Processing of microRNA is split between nucleus and cytoplasm: Drosha acts inside, Dicer outside.' },
    { id: 'micro-op-exportin', name: 'Exportin-5 (carries the pre-miRNA out)', kind: `at the pore · ${dr}`, cls: 'organ', color: [0.55, 0.75, 0.9], geometry: fin(exportin), label: at(V(NE - 4, ym - 8, 4)),
      clue: 'A transport protein that recognises the short stem-loop by its overhanging end and takes it through the pore into the cytoplasm.',
      description: 'Exportin-5, with Ran-GTP, carries the pre-miRNA through a nuclear pore into the cytoplasm, recognising its two-nucleotide 3\u2032 overhang (Wikipedia, MicroRNA).' },
    { id: 'micro-op-dicer', name: 'Dicer', kind: `in the cytoplasm · ${dr}`, cls: 'organ', color: [0.9, 0.45, 0.3], geometry: fin(dicer), label: at(V(-26, ym + 16, 4)),
      clue: 'An enzyme of the cytoplasm that cuts the loop off the short hairpin, leaving a short double strand; the same enzyme makes small interfering RNAs.',
      description: `Dicer, another RNase III enzyme, cuts the loop away, leaving a duplex of about 22 nucleotides (Wikipedia, MicroRNA). It also cuts long double-stranded RNA into siRNAs, the tool of RNA interference in the laboratory.` },
    { id: 'micro-op-mirna', name: 'miRNA duplex', kind: `about 22 nucleotides · mature strand ${F.MIR_NT[0]}-${F.MIR_NT[1]}`, cls: 'organ', color: [1, 0.75, 0.85], geometry: fin(duplex), label: at(V(3, ym + 18, 4)),
      clue: 'A very short double strand of RNA: one strand will guide, the other is thrown away.',
      description: `The short duplex left by Dicer. One strand, the guide (the mature microRNA, ${F.MIR_NT[0]} to ${F.MIR_NT[1]} nucleotides), is loaded into RISC; "The other strand, known as the passenger strand, is degraded by RISC" (Wikipedia, RNA-induced silencing complex).` },
    { id: 'micro-op-risc', name: 'RISC: Argonaute with the guide strand', kind: `${dr}`, cls: 'organ', color: [0.85, 0.3, 0.55], geometry: fin(merge([risc, guide])), label: at(V(40, ym + PR * 2 + 4, 3)),
      clue: 'A protein complex holding a tiny piece of RNA, one chain only, that pairs with a message and silences it, by blocking its translation or by cutting it.',
      description: `The RNA-induced silencing complex. Its core is an Argonaute protein ("Argonaute 2 is an RNase and is the catalytic centre of RISC", Wikipedia) holding the guide strand, which pairs with a target mRNA, usually in its 3\u2032 untranslated region, by its "seed" near the 5\u2032 end. In animals the pairing is usually partial, and the message is kept from being translated and decays; a near-perfect match lets Argonaute cut it, as with siRNA. One microRNA can damp hundreds of messages: they appear to target about ${F.MIR_GENES_PCT} per cent of human genes (Wikipedia, MicroRNA).` },
    { id: 'micro-op-target', name: 'Target mRNA (silenced)', kind: 'in the cytoplasm · drawn short', cls: 'organ', color: [0.45, 0.85, 1], geometry: fin(merge([target, tRibo])), label: at(V(95, ym + 8, 3)),
      clue: 'A finished message in the cytoplasm whose translation is turned down after it is made, by a short RNA paired with it.',
      description: 'A mature mRNA in the cytoplasm, with a ribosome on it. With RISC bound to its 3\u2032 untranslated region, fewer ribosomes translate it and it is broken down sooner: gene regulation after transcription, which operons, enhancers and chromatin do not touch.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e9 / 1e6)} million times life size. The DNA is drawn at its ${G.DNA} nm width and the nucleosomes at their ${G.NUCLEOSOME[0]} nm, but every length along the DNA is compressed: each gene is drawn about ${G.GENE_DRAWN} nm long where it is about a micrometre, roughly thirty times too short.`,
    `Drawn, not structural: every protein is a ball about ${G.PROTEIN_DRAWN} nm across, near the size of the real one but not its shape; Mediator is in truth larger and many-lobed. The small molecules are beads a few times too large.`,
    'Four rows: the lac and trp operons are of the bacterium E. coli; the third row is a gene of a human cell, and the bottom row a human microRNA from its gene to its target, across the nuclear envelope. They are drawn side by side to compare, not because they meet. The RNA hairpins and the 22-nucleotide duplex are drawn, not to scale along their length.',
  ];
  return { parts, facts };
}

const SEQ = {
  /** how long the sequence stands for, minutes: an operon switches on within a few minutes of its inducer; drawn as 10. A drawing choice; no single figure is claimed */
  MINUTES_DRAWN: 10,
  /** how long it plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 42,
};
function regulation(): Motion {
  const { U } = G, PR = G.PROTEIN_DRAWN / 2, L = G.GENE_DRAWN;
  const P = [0, 0.12, 0.24, 0.37, 0.49, 0.61, 0.74, 0.87];
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.7, glow = 0.55): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const show = (part: string, from: number, to = 1): Track => ({ kind: 'keys', part, keys: [{ at: 0, show: false }, { at: from, show: true }, ...(to < 1 ? [{ at: to, show: false }] : [])] });
  const xl = -110, z0 = xl + L * 0.8 + 48, yl = ROW.lac;
  const tracks: Track[] = [
    // lac: the repressor lifts off when allolactose arrives; CAP comes when glucose runs out; the polymerase runs along the genes
    show('Allolactose (the inducer)', P[1]),
    { kind: 'keys', part: 'Allolactose (the inducer)', keys: [{ at: P[1], pos: [6, 10, 0] }, { at: P[1] + 0.06, pos: [0, 0, 0] }] },
    { kind: 'keys', part: 'Lac repressor', keys: [{ at: P[1] + 0.04, pos: [0, 0, 0] }, { at: P[1] + 0.1, pos: [4, 16, 0] }] },
    show('CAP with cAMP', P[2]),
    { kind: 'keys', part: 'CAP with cAMP', keys: [{ at: P[2], pos: [-6, 14, 0] }, { at: P[2] + 0.05, pos: [0, 0, 0] }] },
    { kind: 'keys', part: 'RNA polymerase (bacterial)', keys: [{ at: P[2] + 0.05, pos: [0, 0, 0] }, { at: P[3] - 0.01, pos: [z0 + L * 2.4 - (xl + L * 0.8 + 33), 0, 0], ease: 'linear' }, { at: P[3], pos: [0, 0, 0], ease: 'step' }] },
    show('lac mRNA', P[2] + 0.08),
    lit('lacZ, lacY, lacA', [0.5, 0.75, 1], P[2] + 0.04, P[2] + 0.07, P[3] - 0.02, P[3]),
    lit('lac operator', [1, 0.4, 0.4], 0, 0.02, P[1] + 0.04, P[1] + 0.08),
    // trp: the repressor comes down with tryptophan; then the ribosome and the hairpins
    { kind: 'keys', part: 'Trp repressor', keys: [{ at: P[3], pos: [0, 0, 0] }, { at: P[3] + 0.06, pos: [0, -14, 0] }, { at: P[4] + 0.02, pos: [0, -14, 0] }, { at: P[4] + 0.06, pos: [0, 0, 0] }] },
    { kind: 'keys', part: 'Tryptophan (the corepressor)', keys: [{ at: P[3], pos: [0, 0, 0] }, { at: P[3] + 0.05, pos: [0, -12, 0] }, { at: P[4] + 0.02, pos: [0, -12, 0] }, { at: P[4] + 0.06, pos: [0, 0, 0] }] },
    show('Ribosome on the leader', P[4]),
    show('Leader RNA hairpins', P[4] + 0.03),
    lit('trpL leader and attenuator', [1, 0.8, 0.4], P[4], P[4] + 0.02, P[5] - 0.01, P[5] + 0.02),
    lit('Leader RNA hairpins', [1, 0.9, 0.5], P[4] + 0.03, P[4] + 0.05, P[5] - 0.01, P[5] + 0.02, 0.8),
    // a human gene: acetylation opens the chromatin; then the activator, Mediator and the polymerase
    show('Acetyl groups on histones', P[5] + 0.02),
    { kind: 'keys', part: 'Nucleosomes (closed chromatin)', keys: [{ at: P[5], color: [0.6, 0.5, 0.65], tint: 0 }, { at: P[5] + 0.04, color: [0.5, 1, 0.8], tint: 0.45 }, { at: 0.99, color: [0.5, 1, 0.8], tint: 0.45 }, { at: 1, color: [0.5, 1, 0.8], tint: 0 }], glow: 0.3 },
    show('Activator (transcription factor)', P[6]),
    show('Mediator', P[6] + 0.03),
    show('pre-mRNA', P[6] + 0.08),
    lit('Enhancer', [1, 0.6, 0.3], P[6], P[6] + 0.02, P[7] - 0.01, P[7] + 0.01, 0.8),
    lit('TATA box and promoter', [0.5, 1, 0.55], P[6] + 0.03, P[6] + 0.05, P[7] - 0.01, P[7] + 0.01, 0.8),
    // microRNA: Drosha, out through the pore, Dicer, RISC on its target
    lit('Drosha and DGCR8 (the Microprocessor)', [1, 0.5, 0.75], P[7], P[7] + 0.015, P[7] + 0.04, P[7] + 0.05, 0.8),
    lit('Exportin-5 (carries the pre-miRNA out)', [0.6, 0.85, 1], P[7] + 0.04, P[7] + 0.05, P[7] + 0.07, P[7] + 0.08, 0.8),
    lit('Dicer', [1, 0.55, 0.35], P[7] + 0.07, P[7] + 0.08, P[7] + 0.09, P[7] + 0.1, 0.8),
    show('miRNA duplex', P[7] + 0.08),
    lit('RISC: Argonaute with the guide strand', [1, 0.4, 0.65], P[7] + 0.09, P[7] + 0.1, 0.99, 1, 0.8),
    lit('Target mRNA (silenced)', [0.35, 0.45, 0.6], P[7] + 0.1, P[7] + 0.115, 0.99, 1, 0.7, 0.2),
    { kind: 'flow', name: 'The hairpin, out of the nucleus to Dicer and RISC (a marker)', paths: [[[-90, ROW.mir + 16, 3], [-70, ROW.mir + 8, 2], [-55, ROW.mir + 2, 2], [-35, ROW.mir + 6, 2], [-22, ROW.mir + 8, 3], [3, ROW.mir + 12, 3], [25, ROW.mir + 6, 3], [40, ROW.mir + 3, 3]]], count: 6, radius: 1.0 * U, colors: [[1, 0.6, 0.8]], emit: [P[7] + 0.005, P[7] + 0.08], life: 0.05, brightness: 1.4 },
    { kind: 'flow', name: 'cAMP rising as glucose runs out (a marker)', paths: [[[xl + L * 0.8 + 22 - 20, yl + 30, 4], [xl + L * 0.8 + 22, yl + PR * 2 + 2, 2]]], count: 6, radius: 0.9 * U, colors: [[1, 0.7, 0.3]], emit: [P[2], P[2] + 0.06], life: 0.05, brightness: 1.4 },
  ];
  return {
    kind: 'schematic', seconds: SEQ.MINUTES_DRAWN * 60, shown: SEQ.SHOWN_DRAWN, loop: false, span: 'Four switches, one after another', uneven: true,
    units: { per: U, origin: [0, 1.2, 0] },
    note: 'A diagram of how genes are switched on and off, drawn on the parts of this scene (OpenStax Biology 2e 16.2-16.4; Yanofsky 2007 for attenuation; Wikipedia, MicroRNA, for the last step). The proteins move between drawn places; nothing is computed or timed.',
    scale: `An operon turns on within minutes of its inducer, and a human gene over minutes to hours; ${SEQ.MINUTES_DRAWN} minutes are taken here (a drawing choice). The four systems are shown one after another; no step is shown at its true speed.`,
    phases: [
      { at: P[0], name: 'lac: no lactose, the repressor blocks', look: ['Lac repressor', 'lac operator', 'lacI gene (makes the repressor)'],
        text: 'The lac repressor, made all the time from lacI, sits on the operator, and RNA polymerase cannot transcribe lacZ, lacY and lacA. With no lactose there is nothing to digest, so the cell does not waste energy making the enzymes: negative control.' },
      { at: P[1], name: 'lac: lactose arrives, the repressor lets go', look: ['Allolactose (the inducer)', 'Lac repressor'],
        text: 'Lactose enters and a little is turned into allolactose, the inducer. Allolactose binds the repressor and changes its shape, and it falls off the operator: an inducible operon. But while glucose is still present, cAMP is low, CAP is not bound, and transcription stays low (catabolite repression).' },
      { at: P[2], name: 'lac: glucose gone, CAP-cAMP turns it up', look: ['CAP with cAMP', 'RNA polymerase (bacterial)', 'lacZ, lacY, lacA'],
        text: 'When glucose runs out, cAMP rises and binds CAP; CAP-cAMP binds next to the promoter and helps RNA polymerase, which now transcribes all three genes into one polycistronic mRNA at a high rate. High only with lactose present and glucose absent: both conditions must be met.' },
      { at: P[3], name: 'trp: plenty of tryptophan, repressed', look: ['Trp repressor', 'Tryptophan (the corepressor)', 'trp promoter and operator'],
        text: `The trp operon's ${F.TRP_GENES} genes code the enzymes that make tryptophan (five polypeptides that form three enzymes). When tryptophan is plentiful, ${F.TRP_PER_REPRESSOR} molecules bind the trp repressor, which can then bind the operator and block transcription: a repressible operon, the product turning off its own synthesis. Without tryptophan the repressor falls off and the genes are read.` },
      { at: P[4], name: 'trp: attenuation, the second brake', look: ['Ribosome on the leader', 'Leader RNA hairpins', 'trpL leader and attenuator'],
        text: `Transcription that does start runs first through the leader, whose peptide has ${F.LEADER_TRP_CODONS} tryptophan codons. If charged tRNA-Trp is plentiful, the ribosome runs on, the RNA folds into the 3:4 terminator hairpin, and RNA polymerase falls off before the genes. If tryptophan is short, the ribosome stalls at the Trp codons, the 2:3 antiterminator forms, and the genes are transcribed. It works only because bacteria translate while they transcribe.` },
      { at: P[5], name: 'Eukaryotes: acetylation opens the chromatin', look: ['Nucleosomes (closed chromatin)', 'Acetyl groups on histones'], deeper: 'µ:dna',
        text: 'In a human cell, DNA is wound on nucleosomes, and a tightly packed gene cannot be read. Histone acetyltransferases add acetyl groups to lysines of the histone tails; their positive charge falls, the DNA is held less tightly and the chromatin opens. Deacetylases close it again, and methylation of CpG islands in a promoter silences a gene.' },
      { at: P[6], name: 'Enhancer, activator, Mediator, polymerase', look: ['Enhancer', 'Activator (transcription factor)', 'Mediator', 'TATA box and promoter'],
        text: `An activator binds an enhancer that may be thousands of bases away (about a million for the limb enhancer of Sonic hedgehog); the DNA loops, and Mediator bridges the activator to the general transcription factors and RNA polymerase II assembled on the TATA box, ${F.TATA_UPSTREAM[0]} to ${F.TATA_UPSTREAM[1]} bases upstream of the start. Each human gene has its own promoter; human genes are not grouped in operons.` },
      { at: P[7], name: 'After transcription: a microRNA silences a message', look: ['pri-miRNA (a hairpin)', 'Drosha and DGCR8 (the Microprocessor)', 'Dicer', 'RISC: Argonaute with the guide strand'],
        text: `Genes are also turned down after they are read. A microRNA gene is transcribed by RNA polymerase II into a hairpin (pri-miRNA). In the nucleus Drosha with DGCR8 crops out the stem-loop; Exportin-5 takes it through a pore; in the cytoplasm Dicer cuts off the loop, leaving a duplex of about 22 nucleotides. One strand, the guide, is loaded into RISC on an Argonaute protein; the other is destroyed. The guide pairs with the 3\u2032 untranslated region of target mRNAs: partial pairing blocks their translation and speeds their decay, a perfect match lets Argonaute cut them (as with siRNA). MicroRNAs appear to target about ${F.MIR_GENES_PCT} per cent of human genes (Wikipedia, MicroRNA).` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'operon', title: 'Gene regulation: operons, enhancers, chromatin and microRNA', view: [0.05, 0.15, 1], build: operon, motion: regulation(), first: 'lac operator', wide: 30,
  names: ["lacI gene (makes the repressor)", "CAP site", "lac promoter", "lac operator", "lacZ, lacY, lacA", "Lac repressor", "Allolactose (the inducer)", "CAP with cAMP", "RNA polymerase (bacterial)", "lac mRNA", "trp promoter and operator", "trpL leader and attenuator", "trpE to trpA", "Trp repressor", "Tryptophan (the corepressor)", "Ribosome on the leader", "Leader RNA hairpins", "Nucleosomes (closed chromatin)", "Acetyl groups on histones", "Enhancer", "Activator (transcription factor)", "Mediator", "TATA box and promoter", "General factors and RNA polymerase II", "A eukaryotic gene", "DNA (compressed)", "pre-mRNA", "pri-miRNA (a hairpin)", "Drosha and DGCR8 (the Microprocessor)", "Nuclear envelope (a pore)", "Exportin-5 (carries the pre-miRNA out)", "Dicer", "miRNA duplex", "RISC: Argonaute with the guide strand", "Target mRNA (silenced)"],
  of: () => false,
  blurb: 'How genes are switched: the lac operon (repressor, inducer, CAP-cAMP), the trp operon (corepressor and attenuation), a human gene with its enhancer, activator, Mediator, TATA box and histone acetylation, and a microRNA (Drosha, Dicer, RISC) silencing a message. Drawn, not structural.',
};
