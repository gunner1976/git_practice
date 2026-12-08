import * as THREE from 'three';
import { blob, rng, merge, V, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * DNA wound on nucleosomes. In nanometres, then enlarged by one factor. "reference": the usual value of molecular
 * biology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const N = {
  /** metres of the scene per nanometre: 9 million times life size */
  U: 9e-3,
  /** the double helix: width, rise for each base pair, base pairs in one turn. measured: diameter 2 nm; 0.34 nm between base pairs; 10 bp per turn (OpenStax); 10.4 +/- 0.1 bp per turn in solution (Wang 1979) (OpenStax Biology 2e sec. 14.2; Wang JC, PNAS 1979;76:200 (abstract); https://openstax.org/books/biology-2e/pages/14-2-dna-structure-and-sequencing ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=284332&rettype=abstract&retmode=text) */
  WIDTH: 2, RISE: 0.34, PER_TURN: 10.5,
  /** a nucleosome: across and thick; base pairs wound on it, and turns. measured: disc about 5.5 nm in height and 11 nm in diameter, 147 bp, about 1 3/4 left-handed turns (Cutter and Hayes); 147 bp in 1.65 turns (Zhu 2018) (Cutter AR, Hayes JJ, FEBS Lett 2015 (PMC4598263); Zhu F et al., Nature 2018 (PMC6173309); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=4598263&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6173309&rettype=xml) */
  NUCLEOSOME: [11, 5.5] as [number, number], WOUND: 147, TURNS: 1.65,
  /** linker DNA between nucleosomes. measured: linker section of variable length (20-80 bp); human HeLa repeat 183-188 bp, i.e. linkers of 36-41 bp (Kinner A et al., Nucleic Acids Res 2008 (PMC2553572); Bass MV et al., J Biol Chem 2019 (PMC6422092); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=2553572&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6422092&rettype=xml). The 36- and 41-bp linkers are in the fetched Bass abstract; their attribution to HeLa repeat lengths was seen in a search snippet only */
  LINKER: 40,
  /** share of base pairs that are G-C. measured: genomic GC content 40.9% (40.87-40.91% by sex) (Piovesan A et al., BMC Res Notes 2019;12:106 (PMC6391780); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6391780&rettype=xml) */
  GC: 0.41,
};

function dna() {
  const { U } = N, rand = rng(151), rw = N.NUCLEOSOME[0] / 2 - N.WIDTH / 2, pitch = (N.NUCLEOSOME[1] - N.WIDTH) / (N.TURNS - 0.65);
  // the path of the helix's axis: a straight run, round a spool, a linker, round a second spool, a straight run
  const key: THREE.Vector3[] = [], spools = [V(-9.5, 0, 0), V(9.5, 1.5, 0)], lead = 30 * N.RISE;
  const wind = (c: THREE.Vector3, a0: number, dir: number) => { const n = 26; for (let i = 0; i <= n; i++) { const t = i / n, a = a0 - dir * t * N.TURNS * 2 * Math.PI; key.push(V(c.x + Math.cos(a) * rw, c.y + Math.sin(a) * rw, c.z + (t - 0.5) * pitch * N.TURNS)); } };
  key.push(V(spools[0].x - rw - 0.5, spools[0].y - lead - 3, -pitch * 0.83), V(spools[0].x - rw - 0.1, spools[0].y - 3, -pitch * 0.83));
  wind(spools[0], Math.PI, 1);
  key.push(V(0, 6.6, 0.6));
  wind(spools[1], Math.PI * 0.75, 1);
  const last = key[key.length - 1], prev = key[key.length - 2], out = last.clone().sub(prev).normalize(); key.push(last.clone().addScaledVector(out, 3), last.clone().addScaledVector(out, 3 + lead));
  const curve = new THREE.CatmullRomCurve3(key, false, 'centripetal'), len = curve.getLength(), bp = Math.floor(len / N.RISE), per = 3, seg = bp * per, fr = curve.computeFrenetFrames(seg, false);
  const s1: THREE.Vector3[] = [], s2: THREE.Vector3[] = [], at: THREE.BufferGeometry[] = [], gc: THREE.BufferGeometry[] = [], r = N.WIDTH / 2;
  let atAt = V(0, 0, 0), gcAt = V(0, 0, 0);
  for (let i = 0; i <= seg; i++) {
    const p = curve.getPointAt(i / seg), th = ((i / per) / N.PER_TURN) * 2 * Math.PI, n = fr.normals[i], b = fr.binormals[i];
    const a = p.clone().addScaledVector(n, Math.cos(th) * r).addScaledVector(b, Math.sin(th) * r), c = p.clone().addScaledVector(n, Math.cos(th + 2.6) * r).addScaledVector(b, Math.sin(th + 2.6) * r);
    s1.push(a); s2.push(c);
    if (i % per === 0) { const isGC = rand() < N.GC; (isGC ? gc : at).push(stick(a, c, 0.16, 4)); if (i === per * 12) atAt = a.clone().lerp(c, 0.5); if (isGC && i < per * 28) gcAt = a.clone().lerp(c, 0.5); }
  }
  const strand = (pts: THREE.Vector3[]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), pts.length, 0.22, 5, false);
  const oct: THREE.BufferGeometry[] = [], h1: THREE.BufferGeometry[] = [];
  spools.forEach((c, k) => { for (const z of [-1.1, 1.1]) for (let j = 0; j < 4; j++) { const a = (j / 4) * 2 * Math.PI + (z > 0 ? 0.6 : 0); oct.push(blob(1.75, 1.75, 1.45, c.x + Math.cos(a) * 1.7, c.y + Math.sin(a) * 1.7, c.z + z, 12)); } h1.push(blob(1.3, 1.5, 1.2, c.x - rw * (k ? 0.75 : 1.02), c.y + (k ? rw * 0.72 : 0.6), c.z + (k ? -1.6 : 1.6), 10)); });

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), lab = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, v.y * U + lift, (v.z + dz) * U);
  const nm = (v: number) => `${v} nm`;
  const parts: MicroPart[] = [
    { id: 'micro-dn-s1', name: 'Sugar–phosphate backbone (one strand)', kind: `helix ${nm(N.WIDTH)} wide`, cls: 'organ', color: [0.3, 0.45, 0.75], geometry: fin(strand(s1)), label: lab(s1[per * 6]),
      clue: 'One of the two rails of the ladder: a chain of alternating units that has a direction, read from its 5′ end to its 3′ end. The bases hang from it, facing inward.',
      description: 'Each strand is a chain of nucleotides: the sugar (deoxyribose) of one is joined to the next through a phosphate (a phosphodiester bond), 3′ carbon to 5′ carbon, so the strand has a direction. The backbone is on the outside and negatively charged; the bases point inward. New DNA is always made in the 5′ to 3′ direction.' },
    { id: 'micro-dn-s2', name: 'Sugar–phosphate backbone (the other strand)', kind: 'runs the opposite way', cls: 'organ', color: [0.75, 0.4, 0.25], geometry: fin(strand(s2)), label: lab(s2[per * 20]),
      clue: 'The second rail. It runs in the opposite direction to the first and its sequence is fixed by the first: each can serve as the pattern for rebuilding the other.',
      description: 'The second strand runs the opposite way (antiparallel) and is complementary: its sequence follows from the first by the pairing rules. So each strand is a template for the other: in replication the two separate and each gets a new partner (semiconservative replication). The two strands are not opposite each other across the helix, which leaves a wide (major) and a narrow (minor) groove, where proteins read the bases.' },
    { id: 'micro-dn-at', name: 'Adenine–thymine pairs', kind: 'two hydrogen bonds', cls: 'organ', color: [0.8, 0.7, 0.2], geometry: fin(merge(at)), label: lab(atAt),
      clue: 'A rung of the ladder made by one purine and one pyrimidine held by two hydrogen bonds: the weaker of the two kinds of rung. In RNA one partner is replaced by uracil.',
      description: 'Adenine (a purine, two rings) pairs with thymine (a pyrimidine, one ring) by two hydrogen bonds. A purine always pairs with a pyrimidine, so every rung is the same width; hence the amounts of A and T are equal, and of G and C (Chargaff\'s rules). In RNA uracil takes thymine\'s place.' },
    { id: 'micro-dn-gc', name: 'Guanine–cytosine pairs', kind: `three hydrogen bonds · ${Math.round(N.GC * 100)}% of the pairs`, cls: 'organ', color: [0.35, 0.6, 0.4], geometry: fin(merge(gc)), label: lab(gcAt),
      clue: 'A rung made by one purine and one pyrimidine held by three hydrogen bonds: DNA rich in these needs more heat to pull its strands apart.',
      description: 'Guanine (purine) pairs with cytosine (pyrimidine) by three hydrogen bonds, so stretches rich in G–C are harder to separate and melt at a higher temperature. The stacking of the flat bases on one another, more than the hydrogen bonds, holds the helix together.' },
    { id: 'micro-dn-oct', name: 'Histone octamer', kind: `nucleosome ${nm(N.NUCLEOSOME[0])} × ${nm(N.NUCLEOSOME[1])}`, cls: 'organ', color: [0.6, 0.35, 0.6], geometry: fin(merge(oct)), label: lab(spools[0], 2.6),
      clue: 'A spool of eight small, positively charged proteins round which the DNA is wound nearly twice. The spool with its DNA is the bead of the "beads on a string".',
      description: `Eight histone proteins (two each of H2A, H2B, H3 and H4), rich in the positively charged amino acids lysine and arginine, which bind the negative backbone of DNA. About ${N.WOUND} base pairs wind ${N.TURNS} times round it: a nucleosome. Chemical marks on the histone tails control access: acetylation loosens the DNA and switches genes on; chromatin that is tightly packed (heterochromatin) is silent, and loosely packed (euchromatin) is active.` },
    { id: 'micro-dn-h1', name: 'Linker histone (H1)', kind: 'where the DNA enters and leaves', cls: 'organ', color: [0.8, 0.3, 0.3], geometry: fin(merge(h1)), label: lab(V(spools[0].x - rw * 1.02, spools[0].y + 0.6, 1.6), 1.2),
      clue: 'A ninth protein that sits where the DNA enters and leaves the spool, clamping it there and drawing the beads together into a thicker fibre.',
      description: 'A histone that binds where the DNA enters and leaves the nucleosome and helps pack nucleosomes together into thicker fibres, and those, in a dividing cell, into chromosomes. Two metres of DNA are fitted this way into a nucleus a few micrometres across.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction. ${bp} base pairs are drawn, ${(len).toFixed(0)} nm of helix: ${N.RISE} nm to a pair, ${N.PER_TURN} pairs to a turn, ${N.WIDTH} nm wide. A human cell has about six thousand million pairs.`,
    'Simplified: each backbone is a smooth cord and each base pair a rod; the atoms, the tails of the histones and the water are not drawn. The sequence is random.',
    'The central dogma: DNA is copied (replication), transcribed into RNA in the nucleus, and the RNA is translated into protein on ribosomes.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'dna', title: 'DNA and nucleosomes', view: [0.2, 0.15, 1], build: dna,
  names: ["Sugar–phosphate backbone (one strand)", "Sugar–phosphate backbone (the other strand)", "Adenine–thymine pairs", "Guanine–cytosine pairs", "Histone octamer", "Linker histone (H1)"],
  of: () => false,
  blurb: 'A stretch of the double helix wound round two spools of histones: the two antiparallel backbones, the base pairs between them, and the proteins that pack them.',
};
