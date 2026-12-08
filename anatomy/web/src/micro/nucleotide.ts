import * as THREE from 'three';
import { blob, merge, V, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Nucleotides: the five bases, two base pairs, and ATP, drawn as skeletons of their ring atoms. In nanometres, then
 * enlarged by one factor. "reference": the usual value of chemistry texts (see MEASUREMENTS.md for which were checked).
 */
const D = {
  /** metres of the scene per nanometre: 100 million times life size */
  U: 0.1,
  /** a bond in the ring of a base. measured: 0.134-0.140 nm (C-N in pyridine rings 0.1337 and 0.1352; benzene C-C 0.139-0.140) (Wikipedia, Carbon–nitrogen bond; Benzene; Bond length; https://en.wikipedia.org/wiki/Carbon%E2%80%93nitrogen_bond) */
  RING: 0.137,
  /** a hydrogen bond between paired bases, from one heavy atom to the other. measured: 0.281 and 0.290 nm (N-H...O 2.810 Å, N...H-N 2.898 Å), in a pair of molecules that mimics adenine with thymine, not in DNA itself (Base pair analogs in the gas phase, Proc Natl Acad Sci USA 2003 (abstract, PMC283493); https://pmc.ncbi.nlm.nih.gov/articles/PMC283493) */
  HBOND: 0.29,
  /** a bond in the sugar ring. measured: C-C 0.1535-0.154 nm; C-O 0.143 nm (mean of 3 C-C and 2 C-O in the ring 0.149) (Wikipedia, Carbon–carbon bond; Bond length; Carbon–oxygen bond; https://en.wikipedia.org/wiki/Carbon%E2%80%93oxygen_bond) */
  SUGAR: 0.15,
  /** the ball each atom is drawn as (smaller than the atom, so that the bonds can be seen) */
  ATOM_DRAWN: 0.05,
  /** the ball each phosphate group (one phosphorus and four oxygens) is drawn as, and the spacing of the three */
  PHOSPHATE_DRAWN: 0.1,
};

type Atom = { p: THREE.Vector3; e: 'C' | 'N' | 'O' };

function nucleotide() {
  const { U } = D, b = D.RING, r = D.ATOM_DRAWN, deg = Math.PI / 180;
  const nit: THREE.BufferGeometry[] = [], oxy: THREE.BufferGeometry[] = [], hb: THREE.BufferGeometry[] = [];
  const ball = (p: THREE.Vector3, k = 1) => blob(r * k, r * k, r * k, p.x, p.y, 0, 10);
  /** build a base from ring atoms (in order round each ring) and atoms hung outside it; its carbons and bonds are returned, its nitrogens and oxygens go to their own parts */
  const build = (ring: Atom[][], subs: { from: THREE.Vector3; p: THREE.Vector3; e: 'C' | 'N' | 'O' }[]) => {
    const g: THREE.BufferGeometry[] = [], seen = new Set<string>(), key = (p: THREE.Vector3) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`;
    for (const atoms of ring) atoms.forEach((a, i) => { const n = atoms[(i + 1) % atoms.length]; g.push(stick(a.p, n.p, 0.016, 6)); if (seen.has(key(a.p))) return; seen.add(key(a.p)); (a.e === 'N' ? nit : g).push(ball(a.p, a.e === 'N' ? 1.15 : 1)); });
    for (const s of subs) { g.push(stick(s.from, s.p, 0.016, 6)); (s.e === 'N' ? nit : s.e === 'O' ? oxy : g).push(ball(s.p, s.e === 'C' ? 1 : 1.15)); }
    return merge(g);
  };
  const out = (c: THREE.Vector3, p: THREE.Vector3, d = b) => p.clone().add(p.clone().sub(c).normalize().multiplyScalar(d));
  /** a purine with its six-ring centred on c, N1 pointing left: adenine (amino on C6) or guanine (oxygen on C6, amino on C2) */
  const purine = (c: THREE.Vector3, kind: 'A' | 'G') => {
    const h = (a: number) => V(c.x + b * Math.cos(a * deg), c.y + b * Math.sin(a * deg));
    const c6 = h(120), n1 = h(180), c2 = h(-120), n3 = h(-60), c4 = h(0), c5 = h(60);
    // the five-ring shares the C4-C5 edge
    const m = c4.clone().add(c5).multiplyScalar(0.5), dir = m.clone().sub(c).normalize(), pc = m.clone().add(dir.clone().multiplyScalar(b * 0.688)), rp = b * 0.851, a0 = Math.atan2(dir.y, dir.x) / deg, q = (a: number) => V(pc.x + rp * Math.cos((a0 + a) * deg), pc.y + rp * Math.sin((a0 + a) * deg));
    const n7 = q(72), c8 = q(0), n9 = q(-72);
    const subs = kind === 'A' ? [{ from: c6, p: out(c, c6), e: 'N' as const }] : [{ from: c6, p: out(c, c6), e: 'O' as const }, { from: c2, p: out(c, c2), e: 'N' as const }];
    return { g: build([[{ p: n1, e: 'N' }, { p: c2, e: 'C' }, { p: n3, e: 'N' }, { p: c4, e: 'C' }, { p: c5, e: 'C' }, { p: c6, e: 'C' }], [{ p: c5, e: 'C' }, { p: n7, e: 'N' }, { p: c8, e: 'C' }, { p: n9, e: 'N' }, { p: c4, e: 'C' }]], subs), n1, top: out(c, c6), bot: out(c, c2), n9, c8, pc };
  };
  /** a pyrimidine centred on c, N3 pointing right: cytosine, thymine or uracil */
  const pyrimidine = (c: THREE.Vector3, kind: 'C' | 'T' | 'U') => {
    const h = (a: number) => V(c.x + b * Math.cos(a * deg), c.y + b * Math.sin(a * deg));
    const n3 = h(0), c4 = h(60), c5 = h(120), c6 = h(180), n1 = h(-120), c2 = h(-60);
    const subs: { from: THREE.Vector3; p: THREE.Vector3; e: 'C' | 'N' | 'O' }[] = [{ from: c2, p: out(c, c2), e: 'O' }, { from: c4, p: out(c, c4), e: kind === 'C' ? 'N' : 'O' }];
    if (kind === 'T') subs.push({ from: c5, p: out(c, c5), e: 'C' });
    return { g: build([[{ p: n1, e: 'N' }, { p: c2, e: 'C' }, { p: n3, e: 'N' }, { p: c4, e: 'C' }, { p: c5, e: 'C' }, { p: c6, e: 'C' }]], subs), n3, top: out(c, c4), bot: out(c, c2), n1, c5 };
  };
  const gap = D.HBOND + 2 * b, bond = (p: THREE.Vector3, q: THREE.Vector3) => hb.push(stick(p, q, 0.012, 5));
  // adenine with thymine: two hydrogen bonds
  const yAT = 2.3, T = pyrimidine(V(-gap / 2 - 0.1, yAT), 'T'), Ad = purine(V(gap / 2 - 0.1, yAT), 'A'); bond(T.top, Ad.top); bond(T.n3, Ad.n1);
  // guanine with cytosine: three
  const yGC = 1.25, Cy = pyrimidine(V(-gap / 2 - 0.1, yGC), 'C'), Gu = purine(V(gap / 2 - 0.1, yGC), 'G'); bond(Cy.top, Gu.top); bond(Cy.n3, Gu.n1); bond(Cy.bot, Gu.bot);
  // uracil, alone: thymine without its methyl group
  const yU = 0.3, Ur = pyrimidine(V(-gap / 2 - 0.1, yU), 'U');
  // ATP: adenine, ribose, three phosphates
  const yA = -0.85, A2 = purine(V(0.45, yA), 'A'), sdir = A2.n9.clone().sub(A2.pc).normalize(), c1 = A2.n9.clone().add(sdir.clone().multiplyScalar(D.SUGAR));
  const sr = D.SUGAR * 0.851, sc = c1.clone().add(V(-0.02, -sr, 0)), sv = (a: number) => V(sc.x + sr * Math.cos(a * deg), sc.y + sr * Math.sin(a * deg));
  const C1 = sv(90), C2 = sv(18), C3 = sv(-54), C4 = sv(-126), O4 = sv(162), C5 = out(sc, C4, D.SUGAR), O2 = out(sc, C2, D.SUGAR * 0.9), O3 = out(sc, C3, D.SUGAR * 0.9);
  const sugar = merge([...[C1, C2, C3, C4, O4].map((p, i, l) => stick(p, l[(i + 1) % 5], 0.016, 6)), ...[C1, C2, C3, C4, C5].map((p) => ball(p)), stick(c1, A2.n9, 0.016, 6), stick(C4, C5, 0.016, 6), stick(C3, O3, 0.016, 6), stick(C2, O2, 0.016, 6)]);
  oxy.push(ball(O4, 1.15), ball(O3, 1.15));
  const oh2 = ball(O2, 1.3);
  const phos: THREE.BufferGeometry[] = [], pd = D.PHOSPHATE_DRAWN, pAt: THREE.Vector3[] = [];
  for (let k = 0; k < 3; k++) { const p = V(C5.x - 0.22 - k * 0.27, C5.y - 0.04 * k, 0); pAt.push(p); phos.push(blob(pd, pd, pd, p.x, p.y, 0, 12), stick(k ? pAt[k - 1] : C5, p, 0.016, 6)); }

  const lift = 1.2, mid = (yAT + 0.4 + yA - 0.55) / 2, fin = (g: THREE.BufferGeometry) => g.translate(0.05, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = r) => new THREE.Vector3((v.x + 0.05) * U, (v.y - mid) * U + lift, dz * U);
  const col = (x: number, y: number, z: number) => [x, y, z] as [number, number, number];
  const parts: MicroPart[] = [
    { id: 'micro-nu-a', name: 'Adenine', kind: 'purine · pairs with thymine or uracil', cls: 'organ', color: col(0.3, 0.5, 0.3), geometry: fin(merge([Ad.g, A2.g])), label: at(Ad.c8),
      clue: 'A two-ringed base with a single amino group and no oxygen. It makes two hydrogen bonds with its partner, and is also the base of the cell\'s energy currency.',
      description: 'A purine: two fused rings (six atoms and five), with an amino group. It pairs with thymine in DNA, and with uracil in RNA, by two hydrogen bonds. It is also the base of ATP, NAD+, FAD and coenzyme A, and of the signal cyclic AMP. Drawn twice here: in the pair above and in ATP below.' },
    { id: 'micro-nu-t', name: 'Thymine', kind: 'pyrimidine · in DNA only', cls: 'organ', color: col(0.6, 0.45, 0.15), geometry: fin(T.g), label: at(T.c5),
      clue: 'A one-ringed base with two oxygens and a methyl group. It is found in DNA but not in RNA.',
      description: 'A pyrimidine: one ring, with two carbonyl oxygens and a methyl group. It pairs with adenine by two hydrogen bonds and is found only in DNA. Ultraviolet light can join two neighbouring thymines (a thymine dimer), a kind of DNA damage that excision repair removes.' },
    { id: 'micro-nu-g', name: 'Guanine', kind: 'purine · pairs with cytosine', cls: 'organ', color: col(0.5, 0.3, 0.5), geometry: fin(Gu.g), label: at(Gu.c8),
      clue: 'A two-ringed base with one oxygen and one amino group on its ring. It makes three hydrogen bonds with its partner, so DNA rich in this pair is harder to pull apart.',
      description: 'A purine with a carbonyl oxygen and an amino group. It pairs with cytosine by three hydrogen bonds, so DNA rich in G-C pairs melts at a higher temperature. It is the base of GTP, which drives protein synthesis and G proteins. Purines are broken down to uric acid, which causes gout when it crystallizes.' },
    { id: 'micro-nu-c', name: 'Cytosine', kind: 'pyrimidine · pairs with guanine', cls: 'organ', color: col(0.25, 0.45, 0.6), geometry: fin(Cy.g), label: at(Cy.c5),
      clue: 'A one-ringed base with one oxygen and one amino group. If it loses that amino group it turns into the base that belongs only in RNA.',
      description: 'A pyrimidine with one carbonyl oxygen and one amino group. It pairs with guanine by three hydrogen bonds. Losing the amino group (deamination) turns it into uracil, which DNA repair recognizes as an error; methylating it (at CpG sites) silences genes.' },
    { id: 'micro-nu-u', name: 'Uracil', kind: 'pyrimidine · in RNA only', cls: 'organ', color: col(0.55, 0.3, 0.25), geometry: fin(Ur.g), label: at(Ur.c5),
      clue: 'A one-ringed base with two oxygens and nothing else: its DNA counterpart with the methyl group missing. It is used in RNA.',
      description: 'Thymine without the methyl group. RNA uses uracil where DNA uses thymine, and it pairs with adenine in the same way. Having thymine in DNA lets the cell tell a proper base from a cytosine that has lost its amino group.' },
    { id: 'micro-nu-n', name: 'Nitrogen atoms', kind: 'in the rings and the amino groups', cls: 'organ', color: col(0.2, 0.3, 0.65), geometry: fin(merge(nit)), label: at(Gu.n1),
      clue: 'The element that makes these rings bases: four in each double ring, two in each single ring, with more hanging outside as amino groups. They give and accept the hydrogen bonds.',
      description: 'The bases are rings of carbon and nitrogen: four nitrogens in a purine\'s rings, two in a pyrimidine\'s. Ring nitrogens and amino groups are the donors and acceptors of the hydrogen bonds between paired bases. The nitrogens come from amino acids (glutamine, aspartate, glycine) when the bases are made.' },
    { id: 'micro-nu-o', name: 'Oxygen atoms', kind: 'carbonyl groups of the bases; the sugar ring and its 3′ hydroxyl', cls: 'organ', color: col(0.6, 0.2, 0.2), geometry: fin(merge(oxy)), label: at(Cy.bot),
      clue: 'On the bases these stand outside the ring, double-bonded to it, and accept hydrogen bonds; one more closes the sugar ring.',
      description: 'On the bases, carbonyl oxygens accept hydrogen bonds from the partner base. In the sugar, one oxygen closes the ring, and the hydroxyl on the 3′ carbon is where the next nucleotide is joined: a chain grows only at its 3′ end, so DNA and RNA are made 5′ to 3′.' },
    { id: 'micro-nu-h', name: 'Hydrogen bonds', kind: `${D.HBOND} nm · two for A-T, three for G-C`, cls: 'organ', color: col(0.6, 0.55, 0.15), geometry: fin(merge(hb)), label: at(Cy.n3.clone().lerp(Gu.n1, 0.5), 0.012),
      clue: 'Weak links between a base and its partner on the other strand: two in one kind of pair, three in the other. Heat breaks them and the strands part.',
      description: 'Each base pairs with one partner: a purine with a pyrimidine, so every pair is the same width. A-T pairs have two hydrogen bonds and G-C pairs three (Chargaff\'s rules: A = T and G = C). They are weak, so the strands can be separated by helicase, or by heat, and rejoin on cooling. Much of the helix\'s stability comes from the stacking of the flat bases on one another.' },
    { id: 'micro-nu-sugar', name: 'Ribose', kind: 'five-carbon sugar · a ring of four carbons and an oxygen', cls: 'organ', color: col(0.45, 0.45, 0.5), geometry: fin(sugar), label: at(C4),
      clue: 'The five-carbon sugar in the middle of every nucleotide: the base hangs on its first carbon and the phosphates on its fifth.',
      description: 'A five-carbon sugar in a ring of four carbons and one oxygen. The base is joined to carbon 1′ (a glycosidic bond), the phosphates to carbon 5′. Base plus sugar is a nucleoside; with phosphate, a nucleotide. In a chain, the phosphate links the 3′ carbon of one sugar to the 5′ carbon of the next (a phosphodiester bond). Ribose is made by the pentose phosphate pathway.' },
    { id: 'micro-nu-oh', name: '2′ hydroxyl group', kind: 'present in RNA, missing in DNA', cls: 'organ', color: col(0.62, 0.35, 0.1), geometry: fin(oh2), label: at(O2, r * 1.3),
      clue: 'One oxygen on the sugar that RNA has and DNA lacks. It makes RNA easier to break, which is one reason the permanent copy of the genes is kept in the other.',
      description: 'The hydroxyl on the second carbon of the sugar. RNA has it (ribose); DNA does not (deoxyribose). It can attack the neighbouring phosphodiester bond, so RNA is cut by alkali and is short-lived, while DNA is stable.' },
    { id: 'micro-nu-p', name: 'Phosphate groups', kind: 'three in ATP · drawn as one ball each', cls: 'organ', color: col(0.62, 0.42, 0.1), geometry: fin(merge(phos)), label: at(pAt[2], pd),
      clue: 'Three in a row on the sugar, each strongly negative. Splitting off the last releases the energy cells run on; one of them stays behind in every link of a DNA chain.',
      description: 'ATP carries three, joined by two phosphoanhydride bonds. Their negative charges repel, and the products of hydrolysis are more stable, so splitting ATP to ADP and phosphate releases about 30 kJ per mole (−7.3 kcal) under standard conditions. A nucleic acid is built from the triphosphates: two phosphates are released as each nucleotide is added, and one stays in the backbone, giving DNA and RNA their negative charge.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size. Top: thymine paired with adenine, then cytosine with guanine, then uracil; bottom: ATP. A ring bond is ${D.RING} nm; a hydrogen bond ${D.HBOND} nm.`,
    'Simplified: the rings are drawn as regular hexagons and pentagons with every bond the same length; hydrogens are not drawn; in each pair the bases are set so that the hydrogen bonds are straight and parallel, which is close to but not exactly the real geometry.',
    'Purines (A, G) have two rings; pyrimidines (C, T, U) have one. DNA: A, T, G, C on deoxyribose. RNA: A, U, G, C on ribose.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'nucleotide', title: 'Nucleotides: the bases and ATP', view: [0, 0.05, 1], build: nucleotide,
  names: ["Adenine", "Thymine", "Guanine", "Cytosine", "Uracil", "Nitrogen atoms", "Oxygen atoms", "Hydrogen bonds", "Ribose", "2′ hydroxyl group", "Phosphate groups"],
  of: () => false,
  blurb: 'The five bases as rings of carbon and nitrogen, the two base pairs with their hydrogen bonds, and ATP: base, sugar and three phosphates.',
};
