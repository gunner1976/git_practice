import * as THREE from 'three';
import { tube, blob, merge, stick, V, type Key, type MicroPart, type MicroScene, type Motion, type Vec3 } from './kit.ts';

/**
 * DNA wound on a nucleosome, from a real one: a human chromatosome solved by cryo-electron microscopy at 2.9 Å
 * (Protein Data Bank entry 7K5X, CC0; Zhou et al. 2021, Mol Cell): the eight human histones, 197 base pairs of DNA
 * and the folded part of linker histone H1.0. The surfaces are computed from its atoms by pipeline/molecules/dna.py,
 * which also measures the sizes marked "our measurement" below. In nanometres, then enlarged by one factor.
 */
const N = {
  /** metres of the scene per nanometre: 25 million times life size */
  U: 0.025,
  /** the double helix: width, rise for each base pair, base pairs in one turn. measured: diameter 2 nm; 0.34 nm between base pairs; 10 bp per turn (OpenStax); 10.4 +/- 0.1 bp per turn in solution (Wang 1979) (OpenStax Biology 2e sec. 14.2; Wang JC, PNAS 1979;76:200 (abstract); https://openstax.org/books/biology-2e/pages/14-2-dna-structure-and-sequencing ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=284332&rettype=abstract&retmode=text) */
  WIDTH: 2, RISE: 0.34, PER_TURN: 10.5,
  /** a nucleosome: across and thick; base pairs wound on it, and turns. measured: disc about 5.5 nm in height and 11 nm in diameter, 147 bp, about 1 3/4 left-handed turns (Cutter and Hayes); 147 bp in 1.65 turns (Zhu 2018) (Cutter AR, Hayes JJ, FEBS Lett 2015 (PMC4598263); Zhu F et al., Nature 2018 (PMC6173309); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=4598263&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6173309&rettype=xml) */
  NUCLEOSOME: [11, 5.5] as [number, number], WOUND: 147, TURNS: 1.65,
  /** linker DNA between nucleosomes. measured: linker section of variable length (20-80 bp); human HeLa repeat 183-188 bp, i.e. linkers of 36-41 bp (Kinner A et al., Nucleic Acids Res 2008 (PMC2553572); Bass MV et al., J Biol Chem 2019 (PMC6422092); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=2553572&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6422092&rettype=xml). The 36- and 41-bp linkers are in the fetched Bass abstract; their attribution to HeLa repeat lengths was seen in a search snippet only */
  LINKER: 40,
  /** share of base pairs that are G-C. measured: genomic GC content 40.9% (40.87-40.91% by sex) (Piovesan A et al., BMC Res Notes 2019;12:106 (PMC6391780); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6391780&rettype=xml) */
  GC: 0.41,
  /** base pairs in the piece of DNA shown, and the rise for each pair measured in it. measured: 197 base pairs; 0.338 nm a pair along its straight ends; 2.1 nm between phosphorus atoms across the helix (our measurement of the coordinates of PDB 7K5X; https://www.rcsb.org/structure/7K5X) */
  SHOWN: 197, RISE_HERE: 0.338,
  /** the wound part as it is in the structure, between atom centres: across and thick. measured: 11.0 nm (10.4 to 11.5, by the direction it is measured in) and 5.1 nm (our measurement of the coordinates of PDB 7K5X) */
  DISC_HERE: [11.0, 5.1] as [number, number],
  /** share of G-C pairs in the piece shown, a laboratory sequence that holds a nucleosome firmly. measured: 59% (PDB 7K5X, chain I) */
  GC_HERE: 0.59,
};

/**
 * A replication fork, drawn beside the real nucleosome at the same scale: the two parent strands, the new strands, the
 * proteins as plain shapes. Everything here is drawn (schematic): the lengths are the published ones, the shapes are not.
 */
const R = {
  /** how fast a fork moves, base pairs a second. measured: in human cells (HEK293 and RPE1) by DNA fibre labelling, "~ 0.33 kb/min" in early S phase and "~ 0.97 kb/min" in late S phase (PrimPol phosphorylation study, Nucleic Acids Res 2026, CC BY; https://doi.org/10.1093/nar/gkag1339); 1 kb/min is taken, about 17 bp/s */
  FORK_BP_S: 1000 / 60,
  /** an Okazaki fragment, nucleotides. measured: in yeast "ligation-competent Okazaki fragments ... are sized according to the nucleosome repeat" (Smith and Whitehouse 2012, Nature 483:434, abstract read; https://pubmed.ncbi.nlm.nih.gov/22419157/); the human repeat is 183-188 bp (N.LINKER's sources), so 185 is taken: an inference from yeast, not a human measurement */
  OKAZAKI: 185,
  /** an RNA primer, nucleotides. Drawn: about ten, the usual textbook figure, not checked against a paper */
  PRIMER_DRAWN: 10,
  /** where the fork is drawn: below the nucleosome, nm, and where it starts and how much is already copied behind it. Drawn */
  Y_DRAWN: -24, START_DRAWN: -40, BEHIND_DRAWN: -110, AHEAD_DRAWN: 250,
  /** the gap of single-stranded template on the lagging side, nm, and how long polymerase delta takes over a fragment, s. Drawn */
  GAP_DRAWN: 16, DELTA_S_DRAWN: 6,
  /** half the distance between the two daughter molecules, nm. Drawn */
  ARM: 4,
};
/** where the fork's pieces lie, in nm */
function forkLayout() {
  const nm = (bp: number) => bp * N.RISE, frag = nm(R.OKAZAKI), xs = R.START_DRAWN, xe = xs + frag;
  const primerAt = xs + R.GAP_DRAWN, fragEnd = primerAt - frag;               // the new fragment's primer, and where the last fragment ends
  const T = R.OKAZAKI / R.FORK_BP_S, tPrimer = (R.GAP_DRAWN / frag) * T, tDone = tPrimer + 0.3 + R.DELTA_S_DRAWN;
  return { frag, xs, xe, primerAt, fragEnd, T, tPrimer, tDone, Y: R.Y_DRAWN, primer: nm(R.PRIMER_DRAWN) };
}

function dna(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the DNA scene needs its file of the real structure');
  const { U } = N, lift = 1.2, keys = ['strand1', 'strand2', 'at', 'gc', 'octamer', 'h1'] as const;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, y * U + lift, z * U);
  /** the point of a part nearest the viewer: for its label */
  const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let b = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i; return at(p.getX(b), p.getY(b), p.getZ(b)); };
  const g = {} as Record<(typeof keys)[number], THREE.BufferGeometry>, labels = {} as Record<(typeof keys)[number], THREE.Vector3>;
  for (const k of keys) { const raw = scan.get(k)!.clone(); labels[k] = front(raw); g[k] = raw.scale(U, U, U).translate(0, lift, 0); }
  // the replication fork (drawn)
  const F = forkLayout(), Y = F.Y, A = R.ARM, X0 = R.BEHIND_DRAWN;
  const helix = (x0: number, x1: number, phase: number) => { const pts: THREE.Vector3[] = []; for (let x = x0; x <= x1 + 1e-6; x += (x1 - x0) / Math.max(2, Math.round((x1 - x0) / 0.5))) { const a = (x / (N.RISE * N.PER_TURN)) * Math.PI * 2 + phase; pts.push(V(x, Y + Math.cos(a), Math.sin(a))); } return tube(pts, 0.35, 5, 1); };
  const rodX = (x0: number, x1: number, y: number, r = 0.35) => stick(V(x0, y, 0), V(x1, y, 0), r, 6);
  const fparts = {
    parent: merge([helix(F.xs, R.AHEAD_DRAWN, 0), helix(F.xs, R.AHEAD_DRAWN, Math.PI * 0.8)]),
    templates: merge([rodX(X0, F.xs, Y + A), rodX(X0, F.xs, Y - A), stick(V(F.xs, Y + A, 0), V(F.xs + 3, Y, 0), 0.35, 6), stick(V(F.xs, Y - A, 0), V(F.xs + 3, Y, 0), 0.35, 6)]),
    leading: rodX(X0, F.xs, Y + A + 2),
    lagging: rodX(X0, F.fragEnd - F.primer, Y - A - 2),
    fragment: rodX(F.fragEnd, F.primerAt - F.primer, Y - A - 2),
    primers: rodX(F.primerAt - F.primer, F.primerAt, Y - A - 2, 0.45),
    helicase: new THREE.TorusGeometry(2.6, 1.4, 8, 18).rotateY(Math.PI / 2).translate(F.xs + 4, Y + 0.6, 0),
    epsilon: blob(3.2, 2.6, 2.6, F.xs - 1.5, Y + A + 3.2, 0, 12),
    delta: blob(3, 2.6, 2.6, F.primerAt + 1, Y - A - 3.4, 0, 12),
    primase: blob(2.2, 2, 2, F.xs + 1, Y - A - 1, 2, 10),
    ligase: blob(2.2, 2, 2, F.fragEnd, Y - A - 4.4, 0, 10),
  };
  const fg = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0);
  const nm = (v: number) => `${v} nm`;
  const parts: MicroPart[] = [
    { id: 'micro-dn-s1', name: 'Sugar–phosphate backbone (one strand)', kind: `helix ${nm(N.WIDTH)} wide`, cls: 'organ', color: [0.2, 0.32, 0.6], geometry: g.strand1, label: labels.strand1,
      clue: 'One of the two rails of the ladder: a chain of alternating units that has a direction, read from its 5′ end to its 3′ end. The bases hang from it, facing inward.',
      description: 'Each strand is a chain of nucleotides: the sugar (deoxyribose) of one is joined to the next through a phosphate (a phosphodiester bond), 3′ carbon to 5′ carbon, so the strand has a direction. The backbone is on the outside and negatively charged; the bases point inward. New DNA is always made in the 5′ to 3′ direction. Shown is the real surface of one strand\'s sugars and phosphates.' },
    { id: 'micro-dn-s2', name: 'Sugar–phosphate backbone (the other strand)', kind: 'runs the opposite way', cls: 'organ', color: [0.58, 0.3, 0.16], geometry: g.strand2, label: labels.strand2,
      clue: 'The second rail. It runs in the opposite direction to the first and its sequence is fixed by the first: each can serve as the pattern for rebuilding the other.',
      description: 'The second strand runs the opposite way (antiparallel) and is complementary: its sequence follows from the first by the pairing rules. So each strand is a template for the other: in replication the two separate and each gets a new partner (semiconservative replication). The two strands are not opposite each other across the helix, which leaves a wide (major) and a narrow (minor) groove, where proteins read the bases.' },
    { id: 'micro-dn-at', name: 'Adenine–thymine pairs', kind: 'two hydrogen bonds', cls: 'organ', color: [0.6, 0.52, 0.12], geometry: g.at, label: labels.at,
      clue: 'A rung of the ladder made by one purine and one pyrimidine held by two hydrogen bonds: the weaker of the two kinds of rung. In RNA one partner is replaced by uracil.',
      description: 'Adenine (a purine, two rings) pairs with thymine (a pyrimidine, one ring) by two hydrogen bonds. A purine always pairs with a pyrimidine, so every rung is the same width; hence the amounts of A and T are equal, and of G and C (Chargaff\'s rules). In RNA uracil takes thymine\'s place. Shown are the real bases of the A-T pairs, seen in the grooves between the backbones.' },
    { id: 'micro-dn-gc', name: 'Guanine–cytosine pairs', kind: `three hydrogen bonds · ${Math.round(N.GC * 100)}% of the pairs in the genome`, cls: 'organ', color: [0.22, 0.48, 0.28], geometry: g.gc, label: labels.gc,
      clue: 'A rung made by one purine and one pyrimidine held by three hydrogen bonds: DNA rich in these needs more heat to pull its strands apart.',
      description: 'Guanine (purine) pairs with cytosine (pyrimidine) by three hydrogen bonds, so stretches rich in G–C are harder to separate and melt at a higher temperature. The stacking of the flat bases on one another, more than the hydrogen bonds, holds the helix together.' },
    { id: 'micro-dn-oct', name: 'Histone octamer', kind: `nucleosome ${nm(N.NUCLEOSOME[0])} × ${nm(N.NUCLEOSOME[1])}`, cls: 'organ', color: [0.5, 0.26, 0.5], geometry: g.octamer, label: labels.octamer,
      clue: 'A spool of eight small, positively charged proteins round which the DNA is wound nearly twice. The spool with its DNA is the bead of the "beads on a string".',
      description: `Eight histone proteins (two each of H2A, H2B, H3 and H4), rich in the positively charged amino acids lysine and arginine, which bind the negative backbone of DNA. About ${N.WOUND} base pairs wind ${N.TURNS} times round it: a nucleosome. Chemical marks on the histone tails control access: acetylation loosens the DNA and switches genes on; chromatin that is tightly packed (heterochromatin) is silent, and loosely packed (euchromatin) is active. Shown is the real surface of the eight human histones; their flexible tails, which the microscope cannot see, are missing.` },
    { id: 'micro-dn-h1', name: 'Linker histone (H1)', kind: 'where the DNA enters and leaves', cls: 'organ', color: [0.6, 0.2, 0.2], geometry: g.h1, label: labels.h1,
      clue: 'A ninth protein that sits where the DNA enters and leaves the spool, clamping it there and drawing the beads together into a thicker fibre.',
      description: 'A histone that binds where the DNA enters and leaves the nucleosome and helps pack nucleosomes together into thicker fibres, and those, in a dividing cell, into chromosomes. Two metres of DNA are fitted this way into a nucleus a few micrometres across. Shown is the folded middle part of human H1.0; its long tails are too mobile to be seen.' },
    { id: 'micro-dn-parent', name: 'Parent DNA, not yet copied', kind: 'double helix ahead of the fork', cls: 'organ', color: [0.35, 0.36, 0.5], geometry: fg(fparts.parent), label: at(F.xe + 20, Y + 1, 1),
      clue: 'The stretch the copying machinery has not reached: still two strands wound round each other.',
      description: 'The unreplicated double helix ahead of the fork. As the fork advances it is unwound, which overwinds the DNA further ahead; topoisomerases cut and rejoin it to relieve the strain. Nucleosomes ahead are taken apart and put back on both daughters behind.' },
    { id: 'micro-dn-templates', name: 'Template strands (the parent strands, separated)', kind: 'each read 3′ to 5′', cls: 'organ', color: [0.3, 0.4, 0.62], geometry: fg(fparts.templates), label: at(X0 + 20, Y + A, 0.5),
      clue: 'The two old strands, pulled apart at the fork; each is read by the copying enzyme and ends up paired with a new partner.',
      description: 'Behind the fork the two parent strands are apart, and each is a template: the polymerase reads it 3′ to 5′ and adds nucleotides that pair with it. Each daughter molecule keeps one old strand and one new (semiconservative replication, shown by Meselson and Stahl).' },
    { id: 'micro-dn-leading', name: 'Leading strand (new)', kind: 'made continuously, 5′ to 3′', cls: 'organ', color: [0.2, 0.62, 0.35], geometry: fg(fparts.leading), label: at(X0 + 40, Y + A + 2, 0.5),
      clue: 'The new strand that can be made in one piece, because its direction of synthesis is the direction the fork moves.',
      description: 'DNA polymerases add nucleotides only to a 3′ end, so a new strand grows 5′ to 3′. On this side that is the way the fork moves, so the strand is made continuously, by polymerase epsilon, from a single primer at the origin.' },
    { id: 'micro-dn-lagging', name: 'Lagging strand (earlier fragments, joined)', kind: 'made in pieces, against the fork', cls: 'organ', color: [0.55, 0.62, 0.2], geometry: fg(fparts.lagging), label: at(X0 + 20, Y - A - 2, 0.5),
      clue: 'The other new strand: it has to be made backwards, away from the fork, in short pieces that are later sealed together.',
      description: 'On this side, growing 5′ to 3′ means growing away from the fork, so the strand is made in short pieces (Okazaki fragments), each started from its own RNA primer, and joined afterwards.' },
    { id: 'micro-dn-okazaki', name: 'Okazaki fragment', kind: `about ${R.OKAZAKI} nucleotides`, cls: 'organ', color: [0.72, 0.6, 0.18], geometry: fg(fparts.fragment), label: at((F.fragEnd + F.primerAt) / 2, Y - A - 2.5, 0.5),
      clue: 'One short piece of the discontinuous new strand, begun at a primer near the fork and extended back towards the piece before it.',
      description: `A piece of the lagging strand, made by polymerase delta (after polymerase alpha has extended the RNA primer with a short stretch of DNA) back to the previous piece. In eukaryotes they are short, about the length of DNA on one nucleosome (${R.OKAZAKI} here; in bacteria a thousand or more), and their ends fall where nucleosomes are being put back on the new DNA.` },
    { id: 'micro-dn-primer', name: 'RNA primers', kind: `about ${R.PRIMER_DRAWN} nucleotides`, cls: 'artery', color: [0.85, 0.2, 0.2], geometry: fg(fparts.primers), label: at(F.primerAt, Y - A - 2, 1),
      clue: 'A few ribonucleotides laid down first, because the copying enzyme cannot start a strand from nothing: it can only extend an existing end.',
      description: 'DNA polymerases cannot start a chain: they extend a 3′ end. Primase (part of polymerase alpha-primase) lays a short RNA primer, which polymerase extends with DNA. Later the RNA is removed (RNase H and FEN1) and the gap filled with DNA.' },
    { id: 'micro-dn-helicase', name: 'Helicase', kind: 'a ring round one strand (CMG)', cls: 'nerve', color: [0.62, 0.5, 0.15], geometry: fg(fparts.helicase), label: at(F.xs + 4, Y + 4, 2),
      clue: 'The ring motor at the tip of the fork that pulls the two strands apart, breaking the hydrogen bonds between the bases, using ATP.',
      description: 'The replicative helicase (in eukaryotes CMG: Cdc45, MCM2-7 and GINS) encircles one strand and moves along it using ATP, unzipping the double helix. Single-strand binding protein (RPA) coats the exposed strands, and topoisomerase relieves the twisting ahead.' },
    { id: 'micro-dn-epsilon', name: 'DNA polymerase epsilon (leading strand)', kind: 'adds nucleotides 5′ to 3′', cls: 'nerve', color: [0.25, 0.55, 0.5], geometry: fg(fparts.epsilon), label: at(F.xs - 1.5, Y + A + 5.5, 1),
      clue: 'The enzyme that builds the continuous new strand, riding along with the ring motor and checking its own work.',
      description: 'The polymerase of the leading strand. It adds deoxynucleotides to the 3′ end (each a nucleoside triphosphate, releasing pyrophosphate), and proofreads with a 3′ to 5′ exonuclease, so mistakes are about one in ten million before mismatch repair.' },
    { id: 'micro-dn-delta', name: 'DNA polymerase delta (lagging strand)', kind: 'extends each primer', cls: 'nerve', color: [0.25, 0.45, 0.62], geometry: fg(fparts.delta), label: at(F.primerAt + 1, Y - A - 6, 1),
      clue: 'The enzyme that builds each short piece of the discontinuous strand, from a primer back to the previous piece.',
      description: 'The polymerase of the lagging strand: it extends each primer into an Okazaki fragment and, reaching the previous fragment, displaces its RNA primer so that it can be cut off. Like epsilon it proofreads. Both are held on the DNA by the sliding clamp, PCNA.' },
    { id: 'micro-dn-primase', name: 'Primase', kind: 'makes the RNA primers', cls: 'nerve', color: [0.62, 0.3, 0.45], geometry: fg(fparts.primase), label: at(F.xs + 1, Y - A - 3, 3),
      clue: 'The enzyme that lays a short stretch of RNA so that the copying enzyme has an end to extend; on one side it must do so again and again.',
      description: 'An RNA polymerase that makes the short primers DNA synthesis starts from: once for the leading strand at an origin, and again for every Okazaki fragment on the lagging strand.' },
    { id: 'micro-dn-ligase', name: 'DNA ligase', kind: 'seals the nicks', cls: 'nerve', color: [0.5, 0.5, 0.5], geometry: fg(fparts.ligase), label: at(F.fragEnd, Y - A - 7, 1),
      clue: 'The enzyme that joins the short pieces into one strand, making the last bond of the backbone between them.',
      description: 'When the primer has been removed and the gap filled, a nick is left in the backbone between two fragments. DNA ligase (ligase I) seals it, forming a phosphodiester bond using ATP, and the lagging strand becomes continuous.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction. ${N.SHOWN} base pairs of DNA: about ${N.WOUND} wound ${N.TURNS} times round the histones, and a straight end on each side held by histone H1. In it the helix rises ${N.RISE_HERE} nm for each pair and is ${N.WIDTH} nm wide; the wound part is ${N.DISC_HERE[0]} nm across and ${N.DISC_HERE[1]} nm thick between atom centres. A human cell has about six thousand million pairs.`,
    'Real, not drawn: every surface is made from the atoms of a human chromatosome solved by cryo-electron microscopy (Protein Data Bank entry 7K5X). Left out: two antibody fragments that were bound to it for the microscopy, and the flexible tails of the histones, which cannot be seen.',
    `How it is shown: smooth surfaces round groups of atoms, not single atoms. The DNA is a laboratory sequence chosen because it holds a nucleosome firmly; ${Math.round(N.GC_HERE * 100)}% of its pairs are G-C, against ${Math.round(N.GC * 100)}% in the human genome. Along a chromosome, nucleosomes follow one another like beads on a string, about ${N.LINKER} base pairs apart.`,
    'The central dogma: DNA is copied (replication), transcribed into RNA in the nucleus, and the RNA is translated into protein on ribosomes.',
    `Drawn, below the real nucleosome and at the same scale: a replication fork. Its lengths are published values (a fork moves about ${Math.round(R.FORK_BP_S * 60)} bases a minute in human cells; an Okazaki fragment is about ${R.OKAZAKI} nucleotides); the strands are drawn as plain rods behind the fork and the proteins as plain shapes, not from their structures.`,
  ];
  return { parts, facts };
}

/**
 * Replication at the fork, as motion: one Okazaki fragment's worth of fork movement, in real time at the measured fork
 * speed. Schematic: the order is right and the fork's speed and the fragment's length are published, but the timing of
 * the primer, of polymerase delta and of ligation is drawn, and so are all the shapes.
 */
function replicate(): Motion {
  const F = forkLayout(), T = F.T, t = (s: number) => s / T, Y = F.Y, A = R.ARM, X0 = R.BEHIND_DRAWN;
  const fork: Key[] = [{ at: 0, pos: [0, 0, 0] }, { at: 1, pos: [F.frag, 0, 0], ease: 'linear' }];
  const lengthen = (pivot: number, from: number, to: number): Key[] => [{ at: 0, scale: [1, 1, 1] }, { at: 1, scale: [(to - pivot) / (from - pivot), 1, 1], ease: 'linear' }];
  const hot: Vec3 = [1, 0.85, 0.3], d0 = t(F.tPrimer + 0.3), d1 = t(F.tDone);
  const view: [Vec3, Vec3] = [[X0 + 20, Y - 14, -10], [F.xe + 25, Y + 14, 10]], whole: [Vec3, Vec3] = [[X0 + 20, Y - 14, -10], [F.xe + 25, 16, 10]];
  return {
    kind: 'schematic', seconds: T, shown: 3 * T, loop: false, span: `The fork moving on by one Okazaki fragment (${R.OKAZAKI} bases)`,
    units: { per: N.U, origin: [0, 1.2, 0] },
    note: `A drawn replication fork. The fork moves at ${Math.round(R.FORK_BP_S * 60)} bases a minute (measured in human cells), so one fragment's length of ${R.OKAZAKI} bases takes ${T.toFixed(0)} s, shown at that pace slowed three times. When the primer is laid, how long polymerase delta takes and when ligase seals the nick are drawn, and so are the shapes; the parent helix ahead is shortened from the fork's side, which squeezes its turns by up to a fifth, and the previous fragment's primer is not drawn.`,
    phases: [
      { at: 0, name: 'Helicase opens the fork', frame: whole,
        text: 'At an origin of replication the helicase (a ring of proteins, CMG) is loaded and moves along the DNA using ATP, separating the two strands: a replication fork. Each origin sends out two forks, one each way, and a human genome has tens of thousands of origins, which is how six thousand million base pairs are copied in a few hours of S phase.' },
      { at: t(0.8), name: 'Leading strand: made continuously', frame: view,
        text: `A DNA polymerase can only add to a 3′ end, so new DNA grows 5′ to 3′, reading its template 3′ to 5′. On the leading side that is the direction the fork moves: polymerase epsilon follows the helicase and makes the new strand in one piece, at about ${Math.round(R.FORK_BP_S)} bases a second.` },
      { at: t(F.tPrimer), name: 'Primase lays a primer', frame: view,
        text: `On the lagging side the new strand must grow away from the fork. As the helicase exposes enough template, primase lays a short RNA primer (about ${R.PRIMER_DRAWN} nucleotides) near the fork: polymerases cannot start a chain from nothing.` },
      { at: d0, name: 'Polymerase delta makes an Okazaki fragment', frame: view,
        text: `Polymerase alpha adds a short stretch of DNA to the primer and polymerase delta then extends it, backwards from the fork, until it meets the previous fragment: an Okazaki fragment of about ${R.OKAZAKI} nucleotides, the length of DNA on one nucleosome. Meanwhile the fork has moved on, exposing template for the next one.` },
      { at: d1, name: 'The primer is removed and ligase joins', frame: view,
        text: 'Reaching the previous fragment, polymerase delta pushes its RNA primer aside; the flap is cut off (FEN1, with RNase H) and the gap filled with DNA. DNA ligase seals the last nick in the backbone, using ATP, and the lagging strand is continuous.' },
      { at: t(F.tDone + 1), name: 'Two daughter molecules', frame: whole,
        text: 'Behind the fork are two double helices, each with one parent strand and one new strand: semiconservative replication. Histones are put back on both within a few hundred bases of the fork, half of them old and half new, so the DNA is wound on nucleosomes like the real one above.' },
    ],
    tracks: [
      // the parent helix is shortened from the fork's side as the fork advances (which squeezes its turns by up to a fifth: drawn)
      { kind: 'keys', part: 'Parent DNA, not yet copied', pivot: [R.AHEAD_DRAWN, Y, 0], keys: lengthen(R.AHEAD_DRAWN, F.xs, F.xe) },
      { kind: 'keys', part: 'Template strands (the parent strands, separated)', pivot: [X0, Y, 0], keys: lengthen(X0, F.xs + 3, F.xe + 3) },
      { kind: 'keys', part: 'Leading strand (new)', pivot: [X0, Y, 0], keys: lengthen(X0, F.xs, F.xe) },
      { kind: 'keys', part: 'Helicase', keys: fork },
      { kind: 'keys', part: 'DNA polymerase epsilon (leading strand)', keys: fork },
      { kind: 'keys', part: 'Primase', glow: 0.8, keys: [{ at: 0, pos: [0, 0, 0], color: hot, tint: 0 }, { at: t(F.tPrimer - 0.4), color: hot, tint: 0 }, { at: t(F.tPrimer), color: hot, tint: 1 }, { at: t(F.tPrimer + 1), color: hot, tint: 0 }, { at: 1, pos: [F.frag, 0, 0], ease: 'linear' }] },
      // the new fragment grows back from its primer to the last fragment; polymerase delta rides its growing end
      { kind: 'keys', part: 'Okazaki fragment', pivot: [F.primerAt - F.primer, Y, 0], keys: [{ at: 0, scale: [0.01, 1, 1], show: false }, { at: d0, scale: [0.01, 1, 1], show: true }, { at: d1, scale: [1, 1, 1], ease: 'linear' }] },
      { kind: 'keys', part: 'DNA polymerase delta (lagging strand)', keys: [{ at: 0, show: false, pos: [0, 0, 0] }, { at: t(F.tPrimer), show: true, pos: [0, 0, 0] }, { at: d0, pos: [0, 0, 0] }, { at: d1, pos: [F.fragEnd - F.primerAt, 0, 0], ease: 'linear' }] },
      // the new primer appears when it is laid (the previous fragment's primer, already removed, is not drawn)
      { kind: 'keys', part: 'RNA primers', keys: [{ at: 0, show: false }, { at: t(F.tPrimer), show: true }] },
      { kind: 'keys', part: 'DNA ligase', glow: 0.8, keys: [{ at: 0, show: false, color: hot, tint: 0 }, { at: d1 - t(0.2), show: true, color: hot, tint: 0 }, { at: d1 + t(0.3), color: hot, tint: 1 }, { at: d1 + t(1.2), color: hot, tint: 0 }] },
      { kind: 'readout', items: [{ label: 'Fork speed', unit: 'bases/min', text: String(Math.round(R.FORK_BP_S * 60)) }, { label: 'Okazaki fragment', unit: 'nucleotides', text: String(R.OKAZAKI) },
        { label: 'Bases copied', unit: '', values: [0, R.OKAZAKI], digits: 0 }],
        note: 'The fork speed is measured in human cells; the fragment length is the nucleosome repeat, as found in yeast.' },
    ],
  };
}

export const scene: MicroScene = {
  key: 'dna', title: 'DNA and nucleosomes', view: [0.15, 0.1, 1], first: 'Histone octamer', wide: 9, build: dna, motion: replicate(),
  names: ["Sugar–phosphate backbone (one strand)", "Sugar–phosphate backbone (the other strand)", "Adenine–thymine pairs", "Guanine–cytosine pairs", "Histone octamer", "Linker histone (H1)", "Parent DNA, not yet copied", "Template strands (the parent strands, separated)", "Leading strand (new)", "Lagging strand (earlier fragments, joined)", "Okazaki fragment", "RNA primers", "Helicase", "DNA polymerase epsilon (leading strand)", "DNA polymerase delta (lagging strand)", "Primase", "DNA ligase"],
  of: () => false,
  blurb: 'A real nucleosome, from its atomic structure, and below it a drawn replication fork: 197 base pairs of the double helix wound round a spool of eight human histones, with the two antiparallel backbones, the base pairs between them, and histone H1 where the DNA enters and leaves.',
};
