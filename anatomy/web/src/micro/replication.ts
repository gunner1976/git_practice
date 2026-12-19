import * as THREE from 'three';
import { blob, merge, V, tube, rng, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The middle of the central dogma, in one scene: a replication fork on the left, RNA polymerase II reading a gene in
 * the middle, and the spliceosome cutting an intron out on the right. Lengths are in nanometres and are then enlarged
 * by one factor; the DNA itself is drawn at its measured width and pitch.
 *
 * DRAWN, NOT STRUCTURAL. The enzymes here are simple shapes standing for proteins, roughly the size the real ones are
 * but not their shape: no surface in this scene is computed from deposited coordinates. The scenes that are built from
 * real structures, and show what proteins of this size really look like, are the DNA scene (a human chromatosome,
 * PDB 7K5X), the ribosome scene (a human ribosome, PDB 9SPI) and the cell membrane, immune and filament scenes. Cryo-
 * electron microscopy structures of all three machines drawn here are public and free (the human replisome, RNA
 * polymerase II and the spliceosome), and building this scene from them is the next step: see the README.
 */
const P = {
  /** metres of the scene per nanometre: 4 million times life size */
  U: 0.004,
  /** the double helix: across, and the rise of one base pair along it. measured: 2.0 nm wide with its atoms and a rise of 0.338 nm a base pair, measured in this project from the coordinates of PDB 7K5X; the scene uses the textbook rise of 0.34 nm (see the DNA scene); the textbook figures for B-DNA are 2 nm and 0.34 nm, with 10.5 base pairs a turn */
  DNA: 2.0, RISE: 0.34,
  /** base pairs in one turn of B-DNA. reference: 10.5 in solution (the DNA scene measures 10.2 on the nucleosome, where the helix is bent) */
  TURN: 10.5,
  /** a single strand drawn, across. A drawing: a single strand is about 1 nm across */
  STRAND_DRAWN: 0.8,
  /** the enzymes drawn, across: the helicase ring, a DNA polymerase, primase, the clamp, ligase, RNA polymerase II, and one spliceosome subunit. measured in the sense that each is drawn near the size of the real machine: the MCM2-7 helicase ring is about 13 nm across, a DNA polymerase about 10 nm, the sliding clamp about 8 nm with a 3.5 nm hole, RNA polymerase II about 14 nm, the whole spliceosome about 25 nm. Their shapes are not measured */
  HELICASE: 13, POL: 10, PRIMASE: 8, CLAMP: 8, LIGASE: 7, POLII: 14, SNRNP: 9,
  /** an Okazaki fragment, bases. reference: about 100 to 200 bases in eukaryotes, roughly the length of DNA on one nucleosome */
  OKAZAKI: [100, 200] as [number, number],
  /** how fast a replication fork moves in human cells, kilobases a minute. measured: about 1 to 3 kb/min by single-molecule work, depending on cell type and the stage of S phase; DNA combing of HeLa cells gives a mean of about 0.7 kb/min with a maximum of 2.0, and BioNumbers gives 2 to 3 kb/min for human forks in a review (Méchali 2010) (BioNumbers-indexed studies; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=111770 (human 2-3 kb/min, Méchali 2010) and id=111200 (mean 1.46 kb/min in keratinocytes by DNA combing)) */
  FORK_KB_MIN: [0.5, 2] as [number, number],
  /** how fast RNA polymerase II reads, kilobases a minute. measured: median 1.25 kb/min in three human cell lines and about 1.75 in two others by BruDRB-seq (BioNumbers 111271; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=111271); median 3.13 kb/min in HEK293 cells by another assay (BioNumbers 111212) */
  POLII_KB_MIN: [1.25, 3.13] as [number, number],
  /** the ends of an intron, and the share of human genes that are spliced in more than one way. reference: almost every intron begins GU and ends AG, with a branch-point adenine about 20 to 50 bases before the end; about 95 per cent of human genes with more than one exon are alternatively spliced */
  ALT_SPLICED: 95,
};

function replication() {
  const { U } = P, rand = rng(101);
  const R = P.DNA / 2;
  /** a double helix along x, from x0 to x1: two strands wound round each other */
  const helix = (x0: number, x1: number, y: number, z: number, phase = 0): THREE.BufferGeometry[] => {
    const out: THREE.BufferGeometry[] = [], pitch = P.RISE * P.TURN;
    for (const off of [0, Math.PI]) {
      const pts: THREE.Vector3[] = [];
      for (let x = x0; x <= x1 + 1e-6; x += pitch / 12) { const a = phase + off + (x / pitch) * Math.PI * 2; pts.push(V(x, y + Math.cos(a) * R * 0.75, z + Math.sin(a) * R * 0.75)); }
      out.push(tube(pts, P.STRAND_DRAWN / 2, 5, 2));
    }
    return out;
  };
  /** one open strand, wandering */
  const strand = (pts: THREE.Vector3[], r = P.STRAND_DRAWN / 2) => tube(pts, r, 5, 3);

  // ---------------------------------------------------------------- the replication fork (left)
  const FX = -78, FY = 16;
  const parent = merge(helix(FX - 34, FX, FY, 0));
  const helicase = merge([new THREE.CylinderGeometry(P.HELICASE / 2, P.HELICASE / 2, 7, 18, 1, true).rotateZ(Math.PI / 2).translate(FX + 4, FY, 0),
    new THREE.TorusGeometry(P.HELICASE / 2, 1.2, 8, 20).rotateY(Math.PI / 2).translate(FX + 7.4, FY, 0)]);
  const lead: THREE.Vector3[] = [], lag: THREE.Vector3[] = [];
  for (let i = 0; i <= 22; i++) { const t = i / 22; lead.push(V(FX + 8 + t * 56, FY + 5.5 + Math.sin(t * 5) * 0.6, Math.cos(t * 4) * 1.2)); }
  for (let i = 0; i <= 26; i++) { const t = i / 26; lag.push(V(FX + 8 + t * 60, FY - 5.5 - Math.sin(t * 7) * 1.4, -Math.cos(t * 5) * 1.6)); }
  const leadStrand = strand(lead), lagStrand = strand(lag);
  const polLead = blob(P.POL / 2, P.POL / 2 * 0.8, P.POL / 2 * 0.8, FX + 22, FY + 8.5, 1.5, 12);
  const polLag = blob(P.POL / 2, P.POL / 2 * 0.8, P.POL / 2 * 0.8, FX + 34, FY - 9.5, -2, 12);
  const clamps = merge([new THREE.TorusGeometry(P.CLAMP / 2, 1.3, 7, 16).rotateY(Math.PI / 2).rotateZ(0.2).translate(FX + 28, FY + 6.2, 1.5),
    new THREE.TorusGeometry(P.CLAMP / 2, 1.3, 7, 16).rotateY(Math.PI / 2).rotateZ(-0.2).translate(FX + 40, FY - 6.6, -2)]);
  const primase = blob(P.PRIMASE / 2, P.PRIMASE / 2 * 0.85, P.PRIMASE / 2 * 0.85, FX + 50, FY - 10.5, -1, 11);
  const primers: THREE.BufferGeometry[] = [], okazaki: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const x = FX + 18 + k * 17, pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(V(x + t * 10, FY - 5.5 - Math.sin(t * 3) * 0.8, -1.4 - t * 0.4)); }
    okazaki.push(strand(pts, P.STRAND_DRAWN / 2 * 1.15));
    const q: THREE.Vector3[] = [];
    for (let i = 0; i <= 5; i++) { const t = i / 5; q.push(V(x + 10 + t * 5, FY - 5.6 - 0.4, -1.8)); }
    primers.push(strand(q, P.STRAND_DRAWN / 2 * 1.3));
  }
  const ligase = blob(P.LIGASE / 2, P.LIGASE / 2 * 0.85, P.LIGASE / 2 * 0.85, FX + 20, FY - 11, 2.5, 11);
  const ssb: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) ssb.push(blob(2.4, 2.0, 2.0, FX + 10 + k * 6, FY + 5.0 + (k % 2) * 1.2, -2.2 + (k % 3) * 0.8, 9));
  const topo = merge([new THREE.TorusGeometry(5, 1.4, 8, 18).rotateY(Math.PI / 2).translate(FX - 20, FY, 0)]);

  // ---------------------------------------------------------------- RNA polymerase II (middle)
  const TX = -6, TY = -8;
  const gene = merge(helix(TX - 40, TX + 46, TY, 0));
  const polii = merge([blob(P.POLII / 2, P.POLII / 2 * 0.9, P.POLII / 2 * 0.9, TX, TY, 0, 14),
    new THREE.CylinderGeometry(1.1, 1.1, 9, 8).rotateZ(0.5).translate(TX + P.POLII / 2 - 1, TY + 5, 2)]);
  const bubble = merge(helix(TX - 7, TX + 7, TY, 0, 1.2).map((g) => g.scale(1, 1.6, 1.6)));
  const rna: THREE.Vector3[] = [];
  for (let i = 0; i <= 26; i++) { const t = i / 26; rna.push(V(TX - 2 - t * 30, TY - 9 - t * 10 + Math.sin(t * 8) * 1.5, 3 + Math.cos(t * 6) * 2)); }
  const nascent = strand(rna, P.STRAND_DRAWN / 2 * 1.1);
  const cap = blob(2.2, 2.2, 2.2, rna[rna.length - 1].x, rna[rna.length - 1].y, rna[rna.length - 1].z, 9);
  const factors: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) factors.push(blob(3.0, 2.4, 2.4, TX - 12 - k * 5, TY + 5 + (k % 2) * 2, -1 + (k % 3), 9));

  // ---------------------------------------------------------------- the spliceosome (right)
  const SX = 62, SY = 14;
  const pre: THREE.Vector3[] = [];
  for (let i = 0; i <= 30; i++) { const t = i / 30; pre.push(V(SX - 36 + t * 72, SY + Math.sin(t * 6) * 1.2, Math.cos(t * 5) * 1.5)); }
  const preRna = strand(pre, P.STRAND_DRAWN / 2 * 1.1);
  const exons = merge([blob(5.5, 1.9, 1.9, SX - 30, SY + 0.2, 0.6, 9), blob(5.5, 1.9, 1.9, SX + 30, SY - 0.1, -0.4, 9)]);
  const lariat: THREE.Vector3[] = [];
  for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2; lariat.push(V(SX + Math.cos(a) * 8, SY - 14 + Math.sin(a) * 6, Math.sin(a * 1.5) * 2)); }
  const loop = strand(lariat, P.STRAND_DRAWN / 2);
  const snrnps: THREE.BufferGeometry[] = [];
  const names = ['U1', 'U2', 'U5', 'U4/U6'];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4, r = P.SNRNP * 0.95;
    snrnps.push(blob(P.SNRNP / 2, P.SNRNP / 2 * 0.85, P.SNRNP / 2 * 0.85, SX + Math.cos(a) * r, SY - 2 + Math.sin(a) * r * 0.6, Math.sin(a) * 3, 11));
  }
  const mature: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20; mature.push(V(SX - 22 + t * 44, SY - 26 + Math.sin(t * 5) * 1, 1 + Math.cos(t * 4))); }
  const matureRna = merge([strand(mature, P.STRAND_DRAWN / 2 * 1.1), blob(2.2, 2.2, 2.2, mature[0].x - 1.5, mature[0].y, mature[0].z, 9),
    ...Array.from({ length: 6 }, (_, k) => blob(1.3, 1.3, 1.3, mature[mature.length - 1].x + 2 + k * 2.6, mature[mature.length - 1].y - k * 0.4, mature[mature.length - 1].z, 7))]);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const nm = (v: number) => `${v} nm`, drawn = 'drawn, not a measured shape';
  const parts: MicroPart[] = [
    { id: 'micro-rp-parent', name: 'Parent DNA', kind: `${nm(P.DNA)} across · ${P.TURN} base pairs a turn`, cls: 'organ', color: [0.5, 0.5, 0.62], geometry: fin(merge([parent, topo])), label: at(V(FX - 30, FY + R, 0)),
      clue: 'The double helix that is about to be copied, with the enzyme ahead of it that cuts and rejoins one strand to let the twisting out.',
      description: `The parent double helix, drawn at the textbook width and pitch, which the DNA scene's measurement of a real structure confirms (${nm(P.DNA)} across, a rise of ${P.RISE} nm a base pair, about ${P.TURN} base pairs a turn). Ahead of the fork a topoisomerase, drawn as the ring on the left, cuts one strand or both, lets the helix turn, and seals it again: without it the DNA ahead would be wound ever tighter as the fork opens. Topoisomerase II is the target of etoposide and doxorubicin, and its bacterial counterparts (DNA gyrase and topoisomerase IV) are the target of the quinolone antibiotics.` },
    { id: 'micro-rp-helicase', name: 'Helicase', kind: `the ring that opens the helix · ${drawn}`, cls: 'organ', color: [0.64, 0.391, 0.178], geometry: fin(helicase), label: at(V(FX + 4, FY + P.HELICASE / 2, 0)),
      clue: 'A ring of protein that runs along one strand and prises the two apart, using ATP. Everything else at the fork follows it.',
      description: `The replicative helicase (MCM2-7, with its partners CDC45 and GINS, which together are called CMG): a ring of about ${nm(P.HELICASE)} that encircles the leading-strand template and pulls the duplex apart, one ATP at a time. It is loaded onto the origins of replication in G1 and is only allowed to open once, in S phase, which is how a cell copies its DNA exactly once a cycle. The fork it makes moves at about ${P.FORK_KB_MIN[0]} to ${P.FORK_KB_MIN[1]} kilobases a minute in human cells.` },
    { id: 'micro-rp-ssb', name: 'Single-strand binding protein', kind: `keeps the opened strands apart · ${drawn}`, cls: 'organ', color: [0.414, 0.527, 0.64], geometry: fin(merge(ssb)), label: at(V(FX + 22, FY + 6.5, -2.2)),
      clue: 'It coats the opened halves of the helix so they neither snap back together nor fold on themselves, and so the copying enzymes can work.',
      description: 'Replication protein A (RPA) in man, SSB in bacteria: it coats the single-stranded DNA behind the helicase, stops it pairing with itself or being digested, and is the signal that calls in the repair and checkpoint machinery when a fork stalls.' },
    { id: 'micro-rp-leading', name: 'Leading strand', kind: 'copied in one piece, towards the fork', cls: 'organ', color: [0.299, 0.64, 0.469], geometry: fin(leadStrand), label: at(V(FX + 48, FY + 6.5, 1.2)),
      clue: 'The one of the two new chains that can be made continuously, because the way the fork opens and the way the enzyme must build are the same.',
      description: 'The new strand made continuously. A DNA polymerase can only add to a 3\u2032 end, so it reads its template 3\u2032 to 5\u2032 and builds 5\u2032 to 3\u2032; on this template that direction is towards the fork, so one primer is enough and the polymerase (Pol \u03b5 in man) simply follows the helicase.' },
    { id: 'micro-rp-lagging', name: 'Lagging strand and Okazaki fragments', kind: `${P.OKAZAKI[0]}\u2013${P.OKAZAKI[1]} bases each · made backwards`, cls: 'organ', color: [0.64, 0.489, 0.226], geometry: fin(merge([lagStrand, ...okazaki])), label: at(V(FX + 40, FY - 7, -1.6)),
      clue: 'Here the enzyme must build away from the fork, so this new chain is made in short back-stitches as more template is uncovered, and each piece must be sealed to the next.',
      description: `The other new strand. Because its template runs the other way, the polymerase (Pol \u03b4) must work away from the fork, so it waits for a stretch to be uncovered, is primed again, and makes a short piece: an Okazaki fragment of about ${P.OKAZAKI[0]} to ${P.OKAZAKI[1]} bases in man (one to two thousand in bacteria). The result is a strand sewn together from back-stitches, which is why replication is called semidiscontinuous.` },
    { id: 'micro-rp-primase', name: 'Primase and the RNA primers', kind: `every new piece starts as RNA · ${drawn}`, cls: 'organ', color: [0.64, 0.264, 0.489], geometry: fin(merge([primase, ...primers])), label: at(V(FX + 50, FY - 10.5 - P.PRIMASE / 2, -1)),
      clue: 'No DNA-copying enzyme can start a chain from nothing: this one lays down a short piece of the other nucleic acid first, which the copier then extends.',
      description: 'Primase (in man, part of the Pol \u03b1-primase complex) lays down a short RNA primer, about ten bases, because DNA polymerase can only extend an existing 3\u2032 end. The leading strand needs one primer; the lagging strand needs one for every fragment. The RNA is later removed and replaced by DNA, and this is also why linear chromosomes cannot be finished at their 5\u2032 ends, so they shorten each division unless telomerase extends them.' },
    { id: 'micro-rp-pol', name: 'DNA polymerase', kind: `builds 5\u2032 to 3\u2032, proof-reads · ${drawn}`, cls: 'organ', color: [0.213, 0.391, 0.64], geometry: fin(merge([polLead, polLag])), label: at(V(FX + 22, FY + 8.5 + P.POL / 2, 1.5)),
      clue: 'The copier itself, one on each new strand. It adds bases only to a 3\u2032 end, and it can also run backwards to cut out its own mistakes.',
      description: 'DNA polymerase: \u03b5 on the leading strand and \u03b4 on the lagging strand in man. It adds a nucleotide whose base pairs with the template, releasing pyrophosphate, and its 3\u2032 to 5\u2032 exonuclease lets it back up and cut out a wrong base (proof-reading). Between base pairing, proof-reading and mismatch repair afterwards, about one error in 10\u2079 or 10\u00b9\u2070 bases is left. Faults in mismatch repair give Lynch syndrome; some antiviral drugs are nucleotides this kind of enzyme cannot extend.' },
    { id: 'micro-rp-clamp', name: 'Sliding clamp', kind: `a ring that holds the enzyme on · ${drawn}`, cls: 'organ', color: [0.489, 0.452, 0.64], geometry: fin(clamps), label: at(V(FX + 28, FY + 6.2 + P.CLAMP / 2, 1.5)),
      clue: 'A doughnut of protein that encircles the DNA and tethers the copying enzyme to it, so that it does not fall off after a few bases.',
      description: 'PCNA, a ring of three identical pieces that encircles the DNA and holds the polymerase on it, raising how far the enzyme goes before it lets go (processivity) from tens of bases to thousands. A clamp loader opens and places it, using ATP. PCNA is also the platform that repair enzymes and chromatin assembly factors ride on behind the fork.' },
    { id: 'micro-rp-ligase', name: 'DNA ligase', kind: `seals the last nick · ${drawn}`, cls: 'organ', color: [0.32, 0.64, 0.64], geometry: fin(ligase), label: at(V(FX + 20, FY - 11 - P.LIGASE / 2, 2.5)),
      clue: 'The enzyme that makes the final bond between two pieces of a strand, after the RNA has been removed and replaced by DNA.',
      description: 'DNA ligase I seals the remaining nick between one fragment and the next, once the RNA primer has been cut out (by RNase H and the flap endonuclease FEN1) and the gap filled with DNA. It makes a phosphodiester bond using ATP. The same enzyme family finishes every repair pathway, which is why it is used in the laboratory to join DNA.' },
    { id: 'micro-rp-gene', name: 'Gene being transcribed', kind: 'the template strand and the coding strand', cls: 'organ', color: [0.45, 0.48, 0.6], geometry: fin(gene), label: at(V(TX + 36, TY + R, 0)),
      clue: 'The stretch of DNA that is read here. Only one of its two halves serves as template, and the RNA that comes off has the sequence of the other.',
      description: 'The gene. Only the template (antisense) strand is read, 3\u2032 to 5\u2032; the RNA therefore has the sequence of the coding (sense) strand, with uracil for thymine. Which strand is the template differs from gene to gene along a chromosome. The promoter lies upstream (the TATA box about 25 bases before the start in many genes), and enhancers may lie thousands of bases away, reached by looping the DNA.' },
    { id: 'micro-rp-polii', name: 'RNA polymerase II', kind: `reads ${P.POLII_KB_MIN[0]}\u2013${P.POLII_KB_MIN[1]} kb a minute · ${drawn}`, cls: 'organ', color: [0.64, 0.301, 0.226], geometry: fin(merge([polii, bubble])), label: at(V(TX, TY + P.POLII / 2, 0)),
      clue: 'The enzyme that makes messenger RNA. It opens a short bubble in the DNA, reads one strand, needs no primer to start, and does not proof-read as carefully as the DNA copier.',
      description: `RNA polymerase II, the enzyme that makes messenger RNA and most small nuclear RNAs (I makes ribosomal RNA, III transfer RNA; \u03b1-amanitin, from the death cap, blocks II). It opens a bubble of about fourteen base pairs, reads the template and builds RNA 5\u2032 to 3\u2032 without a primer, at a median of about ${P.POLII_KB_MIN[0]} to ${P.POLII_KB_MIN[1]} kilobases a minute in human cells. Its long tail, the C-terminal domain, is drawn as the stalk: phosphorylated at one set of positions it leaves the promoter, at another it carries the capping, splicing and cleavage machinery along with it, which is why processing happens while transcription is still going on.` },
    { id: 'micro-rp-factors', name: 'General transcription factors', kind: `they place the enzyme on the promoter · ${drawn}`, cls: 'organ', color: [0.64, 0.512, 0.299], geometry: fin(merge(factors)), label: at(V(TX - 12, TY + 7, 0)),
      clue: 'The proteins that must gather on the promoter before the enzyme can start: one of them bends the DNA, another unwinds it and lets the enzyme go.',
      description: 'The general factors (TFIID, whose TBP subunit binds the TATA box and bends the DNA sharply, then TFIIA, B, F, E and H). TFIIH unwinds the DNA and phosphorylates the polymerase\u2019s tail so that it leaves the promoter. Activators bound at enhancers, and the Mediator complex, raise how often this happens: that is where most control of a gene lies.' },
    { id: 'micro-rp-nascent', name: 'Nascent pre-mRNA and its cap', kind: 'RNA leaving the enzyme, capped at once', cls: 'organ', color: [0.64, 0.533, 0.249], geometry: fin(merge([nascent, cap])), label: at(V(rna[18].x, rna[18].y, rna[18].z + 2)),
      clue: 'The new chain coming out of the enzyme. Its front end is given a protective structure within seconds, while the rest is still being made.',
      description: 'The pre-messenger RNA. As soon as about 25 bases have emerged, a modified guanine is joined to the 5\u2032 end backwards (the 7-methylguanosine cap), which protects the RNA, marks it for export and is what the ribosome\u2019s small subunit finds. At the other end, a signal (AAUAAA) has the transcript cut and about 200 adenines added, the poly-A tail. Capping, splicing and tailing all happen while the polymerase is still reading: processing is co-transcriptional.' },
    { id: 'micro-rp-pre', name: 'Exons and the intron between them', kind: 'the transcript before splicing', cls: 'organ', color: [0.44, 0.64, 0.48], geometry: fin(merge([preRna, exons])), label: at(V(SX - 30, SY + 2.4, 0.6)),
      clue: 'The thicker pieces of the transcript are kept; the stretch joining them will be cut away. Almost every such stretch begins GU and ends AG.',
      description: `The two exons (the thicker pieces) with an intron between them. Almost every intron begins GU and ends AG, with a branch-point adenine 20 to 50 bases before its end. Human genes are mostly intron: a gene of tens of thousands of bases may keep only one or two thousand. About ${P.ALT_SPLICED} per cent of human genes with more than one exon are spliced in more than one way, so one gene makes several proteins, which is one reason 20,000 genes can build a person. A mutation at a splice site is a common cause of disease (some thalassaemias).` },
    { id: 'micro-rp-spliceosome', name: 'Spliceosome', kind: `five snRNPs: U1, U2, U5, U4/U6 · ${drawn}`, cls: 'organ', color: [0.527, 0.339, 0.64], geometry: fin(merge(snrnps)), label: at(V(SX, SY - 2 + P.SNRNP / 2, 3)),
      clue: 'The machine that cuts the unwanted stretch out and joins the kept parts together. It is built of RNA and protein, and the RNA does the chemistry.',
      description: 'The spliceosome: five small nuclear ribonucleoproteins (snRNPs, each a small nuclear RNA with proteins) and over a hundred other proteins, assembled on each intron in turn. U1 recognises the 5\u2032 splice site and U2 the branch point; U4, U5 and U6 join; the complex rearranges, U1 and U4 leave, and U6 with U2 forms the catalytic centre. The chemistry is done by RNA, not protein: the spliceosome is a ribozyme, like the ribosome. Antibodies against these particles (anti-Sm, anti-U1 RNP) are markers of lupus and mixed connective tissue disease, which is how they were discovered.' },
    { id: 'micro-rp-lariat', name: 'Intron lariat', kind: 'the cut-out loop', cls: 'organ', color: [0.6, 0.4, 0.5], geometry: fin(loop), label: at(V(SX, SY - 20, 0)),
      clue: 'The shape the removed stretch takes as it leaves: its front end has been joined to a base in its middle, making a lasso.',
      description: 'The intron, cut out as a lasso. Two transesterifications do it: the 2\u2032-OH of the branch-point adenine attacks the 5\u2032 splice site, making the loop, and the freed 3\u2032 end of the first exon then attacks the 3\u2032 splice site, joining the exons and releasing the lariat, which is debranched and destroyed. No ATP is spent on the bonds themselves: each step trades one bond for another.' },
    { id: 'micro-rp-mature', name: 'Mature mRNA', kind: 'capped, spliced, tailed, ready for export', cls: 'organ', color: [0.64, 0.573, 0.303], geometry: fin(matureRna), label: at(V(mature[10].x, mature[10].y - 1.5, mature[10].z)),
      clue: 'The finished message: exons joined, a cap at one end and a long run of one base at the other, now ready to leave the nucleus for the ribosomes.',
      description: 'The finished messenger RNA: cap, 5\u2032 untranslated region, the joined exons as one open reading frame, 3\u2032 untranslated region and poly-A tail. It is checked (a stop codon in the wrong place has it destroyed: nonsense-mediated decay), carried through a nuclear pore, and read by ribosomes in the cytoplasm, which the ribosome scene shows from real structures. How long it survives is itself controlled, by its tail and by microRNAs binding its 3\u2032 end.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9).toLocaleString('en-GB')} times life size in every direction. The DNA is drawn at its measured size: ${nm(P.DNA)} across with a rise of ${P.RISE} nm a base pair.`,
    'DRAWN, NOT STRUCTURAL: the enzymes are simple shapes about the size of the real machines (the helicase ring 13 nm, a DNA polymerase 10 nm, RNA polymerase II 14 nm, the spliceosome about 25 nm), but their shapes are not measured and no surface here comes from deposited coordinates. The scenes built from real structures are the DNA, ribosome, cell membrane, muscle filament and immune ones.',
    'A diagram, not a place: the three machines are set side by side so that the central dogma can be read across one picture. In life replication and transcription of the same gene do not run side by side like this, and the spliceosome works on the transcript while the polymerase is still reading it.',
    'Off scale in time: the fork and the polymerase move at a few kilobases a minute, which is thousands of base pairs for every one drawn here; a few turns of helix stand for the whole gene.',
  ];
  return { parts, facts };
}

/** The three machines in turn, as a diagram: the order of the steps is right, the timing is not to scale. */
const SEQ = {
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 26,
  /** how long it stands for in life, minutes: about the time a polymerase takes to read a gene of a few kilobases at the measured rate (2 kb at about 1.25-3.13 kb/min is roughly one minute) */
  MINUTES_DRAWN: 2,
};
function dogma(): Motion {
  const { U } = P;
  const FX = -78, FY = 16, TX = -6, TY = -8, SX = 62, SY = 14;
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.7, glow = 0.5): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  return {
    kind: 'schematic', seconds: SEQ.MINUTES_DRAWN * 60, shown: SEQ.SHOWN_DRAWN, loop: false, span: 'Copying, reading and cutting, one after another', uneven: true,
    units: { per: U, origin: [0, 1.2, 0] },
    note: 'A diagram of the order of the steps at a replication fork, at RNA polymerase II and at the spliceosome, drawn on the shapes of this scene. Nothing is computed and no shape is measured; the beads that travel are markers for nucleotides and for the new chains, far larger than the real ones. The three machines are shown one after another, which in a cell they are not.',
    scale: `A fork moves at about ${P.FORK_KB_MIN[0]} to ${P.FORK_KB_MIN[1]} kilobases a minute and RNA polymerase II reads at about ${P.POLII_KB_MIN[0]} to ${P.POLII_KB_MIN[1]}, both measured in human cells, so the ${SEQ.MINUTES_DRAWN} minutes this sequence stands for would carry either of them past thousands of base pairs: far more than the few turns drawn. Splicing of one intron takes seconds to a few minutes. The steps are not at their true shares of the time.`,
    phases: [
      { at: 0, name: 'The helix is opened', look: ['Helicase', 'Parent DNA', 'Single-strand binding protein'], deeper: 'µ:dna',
        text: 'At an origin of replication the helicase ring, loaded in G1 and released in S phase, pulls the two strands apart; single-strand binding protein coats them and a topoisomerase ahead lets the twisting out. Two forks leave each origin in opposite directions, and a human cell opens tens of thousands of them to copy its genome once.' },
      { at: 0.14, name: 'Primed with RNA', look: ['Primase and the RNA primers'],
        text: 'No DNA polymerase can begin a chain: primase lays down about ten bases of RNA, and that 3\u2032 end is what the polymerase extends. The leading strand needs one primer, the lagging strand one for every fragment.' },
      { at: 0.26, name: 'The leading strand: one long run', look: ['Leading strand', 'DNA polymerase', 'Sliding clamp'],
        text: 'DNA polymerase adds nucleotides to the 3\u2032 end, held on the DNA by the sliding clamp. On this template, building 5\u2032 to 3\u2032 means following the fork, so one run does the whole stretch. Each added base is checked, and the enzyme can back up and cut out a mistake.' },
      { at: 0.4, name: 'The lagging strand: back-stitches', look: ['Lagging strand and Okazaki fragments', 'DNA ligase'],
        text: `On the other template the enzyme must work away from the fork, so it makes short pieces of ${P.OKAZAKI[0]} to ${P.OKAZAKI[1]} bases as more template is uncovered. The RNA primers are cut out and replaced with DNA, and ligase seals each nick. One strand continuous, one in pieces: semidiscontinuous replication, and the reason chromosome ends cannot be finished without telomerase.` },
      { at: 0.54, name: 'Transcription begins', look: ['General transcription factors', 'RNA polymerase II', 'Gene being transcribed'],
        text: 'At a promoter the general factors gather, TBP bends the DNA, TFIIH unwinds it and phosphorylates the polymerase\u2019s tail, and RNA polymerase II leaves the promoter. It needs no primer, opens a bubble of about fourteen base pairs, and reads only the template strand.' },
      { at: 0.68, name: 'RNA comes off, and is capped', look: ['Nascent pre-mRNA and its cap'],
        text: 'The new RNA leaves the enzyme and is capped at its 5\u2032 end within seconds. The polymerase\u2019s tail carries the capping, splicing and cleavage machinery with it, so the transcript is processed while it is still being made.' },
      { at: 0.8, name: 'The spliceosome assembles', look: ['Spliceosome', 'Exons and the intron between them'],
        text: 'U1 binds the 5\u2032 splice site and U2 the branch point; U4, U5 and U6 arrive; the complex rearranges so that U6 and U2 form a catalytic centre made of RNA. The order is checked at each step, which is how exons are joined in the right order.' },
      { at: 0.9, name: 'The intron leaves as a lariat', look: ['Intron lariat', 'Mature mRNA'],
        text: `Two transesterifications cut the intron out as a lasso and join the exons. The finished message \u2014 cap, exons, poly-A tail \u2014 leaves the nucleus for the ribosomes. Splicing the same transcript in different ways makes different proteins from one gene, which happens in about ${P.ALT_SPLICED} per cent of human genes that have more than one exon.` },
    ],
    tracks: [
      lit('Helicase', [1, 0.7, 0.3], 0, 0.06, 0.5, 0.56),
      lit('Single-strand binding protein', [0.6, 0.85, 1], 0.04, 0.1, 0.5, 0.56, 0.5),
      lit('Primase and the RNA primers', [1, 0.45, 0.8], 0.12, 0.18, 0.46, 0.54),
      lit('DNA polymerase', [0.4, 0.7, 1], 0.24, 0.3, 0.5, 0.56),
      lit('Sliding clamp', [0.8, 0.75, 1], 0.24, 0.3, 0.5, 0.56, 0.5),
      lit('Leading strand', [0.5, 1, 0.7], 0.24, 0.32, 0.5, 0.58),
      lit('Lagging strand and Okazaki fragments', [1, 0.8, 0.4], 0.38, 0.44, 0.52, 0.6),
      lit('DNA ligase', [0.5, 1, 1], 0.44, 0.5, 0.54, 0.6),
      lit('General transcription factors', [1, 0.8, 0.45], 0.52, 0.58, 0.68, 0.74),
      lit('RNA polymerase II', [1, 0.5, 0.35], 0.54, 0.6, 0.8, 0.86),
      lit('Nascent pre-mRNA and its cap', [1, 0.85, 0.4], 0.66, 0.72, 0.86, 0.92),
      lit('Spliceosome', [0.85, 0.55, 1], 0.78, 0.84, 0.95, 1),
      lit('Intron lariat', [0.8, 0.5, 0.6], 0.88, 0.92, 0.97, 1),
      lit('Mature mRNA', [1, 0.95, 0.5], 0.9, 0.94, 0.98, 1, 0.85),
      { kind: 'flow', name: 'Nucleotides joining the new strands (a marker)', paths: [[[FX + 8, FY + 5.5, 1.2], [FX + 30, FY + 6.2, 1.4], [FX + 60, FY + 5.6, 1]], [[FX + 8, FY - 5.5, -1.6], [FX + 34, FY - 6.4, -1.8], [FX + 64, FY - 5.6, -1.4]]], count: 14, radius: 0.9 * U, colors: [[0.5, 1, 0.8]], emit: [0.22, 0.52], life: 0.1, brightness: 1.4 },
      { kind: 'flow', name: 'RNA leaving the polymerase (a marker)', paths: [[[TX - 2, TY - 9, 3], [TX - 16, TY - 14, 4], [TX - 32, TY - 19, 3]]], count: 10, radius: 1 * U, colors: [[1, 0.85, 0.35]], emit: [0.6, 0.86], life: 0.12, brightness: 1.4 },
      { kind: 'flow', name: 'The spliced message going to the ribosomes (a marker)', paths: [[[SX - 22, SY - 26, 1], [SX, SY - 27, 1.5], [SX + 22, SY - 26, 1]]], count: 6, radius: 1 * U, colors: [[1, 0.95, 0.5]], emit: [0.9, 0.99], life: 0.1, brightness: 1.4 },
      {
        kind: 'readout', note: 'The two speeds and the fragment length are published measurements; nothing in this scene is computed, and no shape in it is measured.',
        items: [
          { label: 'Replication fork', unit: 'kb a minute', text: `${P.FORK_KB_MIN[0]}\u2013${P.FORK_KB_MIN[1]}` },
          { label: 'RNA polymerase II', unit: 'kb a minute', text: `${P.POLII_KB_MIN[0]}\u2013${P.POLII_KB_MIN[1]}` },
          { label: 'Okazaki fragment', unit: 'bases', text: `${P.OKAZAKI[0]}\u2013${P.OKAZAKI[1]}` },
          { label: 'Base pairs a turn', unit: '', text: String(P.TURN) },
          { label: 'Genes spliced more than one way', unit: 'per cent', text: `about ${P.ALT_SPLICED}` },
        ],
      },
    ],
  };
}

export const scene: MicroScene = {
  key: 'replication', title: 'Replication, transcription and splicing', view: [0.05, 0.3, 1], build: replication, motion: dogma(), first: 'RNA polymerase II', wide: 5,
  names: ["Parent DNA", "Helicase", "Single-strand binding protein", "Leading strand", "Lagging strand and Okazaki fragments", "Primase and the RNA primers", "DNA polymerase", "Sliding clamp", "DNA ligase", "Gene being transcribed", "RNA polymerase II", "General transcription factors", "Nascent pre-mRNA and its cap", "Exons and the intron between them", "Spliceosome", "Intron lariat", "Mature mRNA"],
  of: () => false,
  blurb: 'The middle of the central dogma: a replication fork with its helicase, primers, leading and lagging strands and ligase; RNA polymerase II reading a gene; and the spliceosome cutting an intron out as a lariat. Drawn as a diagram, not from measured structures.',
};
