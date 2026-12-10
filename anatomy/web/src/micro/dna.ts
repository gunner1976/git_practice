import * as THREE from 'three';
import { type MicroPart, type MicroScene } from './kit.ts';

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

function dna(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the DNA scene needs its file of the real structure');
  const { U } = N, lift = 1.2, keys = ['strand1', 'strand2', 'at', 'gc', 'octamer', 'h1'] as const;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, y * U + lift, z * U);
  /** the point of a part nearest the viewer: for its label */
  const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let b = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i; return at(p.getX(b), p.getY(b), p.getZ(b)); };
  const g = {} as Record<(typeof keys)[number], THREE.BufferGeometry>, labels = {} as Record<(typeof keys)[number], THREE.Vector3>;
  for (const k of keys) { const raw = scan.get(k)!.clone(); labels[k] = front(raw); g[k] = raw.scale(U, U, U).translate(0, lift, 0); }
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
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction. ${N.SHOWN} base pairs of DNA: about ${N.WOUND} wound ${N.TURNS} times round the histones, and a straight end on each side held by histone H1. In it the helix rises ${N.RISE_HERE} nm for each pair and is ${N.WIDTH} nm wide; the wound part is ${N.DISC_HERE[0]} nm across and ${N.DISC_HERE[1]} nm thick between atom centres. A human cell has about six thousand million pairs.`,
    'Real, not drawn: every surface is made from the atoms of a human chromatosome solved by cryo-electron microscopy (Protein Data Bank entry 7K5X). Left out: two antibody fragments that were bound to it for the microscopy, and the flexible tails of the histones, which cannot be seen.',
    `How it is shown: smooth surfaces round groups of atoms, not single atoms. The DNA is a laboratory sequence chosen because it holds a nucleosome firmly; ${Math.round(N.GC_HERE * 100)}% of its pairs are G-C, against ${Math.round(N.GC * 100)}% in the human genome. Along a chromosome, nucleosomes follow one another like beads on a string, about ${N.LINKER} base pairs apart.`,
    'The central dogma: DNA is copied (replication), transcribed into RNA in the nucleus, and the RNA is translated into protein on ribosomes.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'dna', title: 'DNA and nucleosomes', view: [0.15, 0.1, 1], build: dna,
  names: ["Sugar–phosphate backbone (one strand)", "Sugar–phosphate backbone (the other strand)", "Adenine–thymine pairs", "Guanine–cytosine pairs", "Histone octamer", "Linker histone (H1)"],
  of: () => false,
  blurb: 'A real nucleosome, from its atomic structure: 197 base pairs of the double helix wound round a spool of eight human histones, with the two antiparallel backbones, the base pairs between them, and histone H1 where the DNA enters and leaves.',
};
