import * as THREE from 'three';
import { rng, merge, V, stick, type MicroPart, type MicroScene, type Motion, type Vec3, type Track, type Key } from './kit.ts';

/**
 * Meiosis: one cell followed through its two divisions. In micrometres, then enlarged by one factor. "reference":
 * the usual value of cell biology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const Y = {
  /** metres of the scene per micrometre: 5000 times life size */
  U: 5e-3,
  /** the cell at the start (a primary spermatocyte). measured: freshly isolated human pachytene (primary) spermatocytes: diameter 14 to 16 um (Liu Y et al., Sci Rep 2015;5:8084 (PMC5155379); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=5155379&rettype=xml) */
  CELL: 16,
  /** chromosomes drawn: a long pair and a short pair. measured: single chromatid width 0.68 +/- 0.04 um, paired chromosome 1.23 um, 66 Mb per um of length (so about 0.7-4 um long) by volume EM; largest human chromatid about 0.6 um by about 7 um (Daban) (Cisneros-Soberanis F et al., J Cell Biol 2024 (PMC11346515); Daban JR, Sci Rep 2015 (PMC4597206); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=11346515&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=4597206&rettype=xml). Lengths of 5 and 3 um fall inside the published span (about 0.7 to 7 um for mitotic metaphase chromosomes); the upper end of the assumed 2-10 um was not confirmed (10 um is seen only in spread preparations, not checked) */
  CHROMOSOME: [5, 3, 0.7] as [number, number, number],
  /** how many times too thick the spindle fibres are drawn (a microtubule is 25 nm) */
  FIBRE_DRAWN: 5,
};

function meiosis() {
  const { U } = Y, rand = rng(137), R = Y.CELL / 2, f = Y.FIBRE_DRAWN, [long, short, cw] = Y.CHROMOSOME, R2 = R / Math.cbrt(2), R4 = R / Math.cbrt(4);
  const col = 20, row = 27, C = [V(-col, row, 0), V(col, row, 0), V(-col, 0, 0), V(col, 0, 0), V(-col, -row, 0), V(col, -row, 0)];
  const shell = (r: number, c: THREE.Vector3, sx = 1) => new THREE.SphereGeometry(r, 30, 20, Math.PI * 0.75, Math.PI * 1.5).scale(sx, 1, 1).translate(c.x, c.y, c.z);
  const mat: THREE.BufferGeometry[] = [], pat: THREE.BufferGeometry[] = [], cellG: THREE.BufferGeometry[] = [], spin: THREE.BufferGeometry[] = [], cen: THREE.BufferGeometry[] = [], chi: THREE.BufferGeometry[] = [];
  /** one chromatid, upright at p; a recombinant one has its upper third from the other parent */
  const chromatid = (p: THREE.Vector3, len: number, owner: 0 | 1, swapped: boolean, lean = 0) => {
    const d = V(Math.sin(lean), Math.cos(lean), 0), a = p.clone().addScaledVector(d, -len / 2), b = p.clone().addScaledVector(d, len / 2), m = p.clone().addScaledVector(d, len / 6), own = owner ? pat : mat, other = owner ? mat : pat;
    if (swapped) { own.push(stick(a, m, cw / 2, 6, true)); other.push(stick(m, b, cw / 2, 6, true)); } else own.push(stick(a, b, cw / 2, 6, true));
  };
  /** a chromosome of two sister chromatids; after crossing over one of the two is recombinant */
  const chromosome = (p: THREE.Vector3, len: number, owner: 0 | 1, lean = 0) => { chromatid(p.clone().add(V(-cw * 0.45, 0, 0)), len, owner, owner === 1, lean - 0.12); chromatid(p.clone().add(V(cw * 0.45, 0, 0)), len, owner, owner === 0, lean + 0.12); };
  const centro = (p: THREE.Vector3) => cen.push(stick(p.clone().add(V(-0.3, 0, 0)), p.clone().add(V(0.3, 0, 0)), 0.2, 6, true), stick(p.clone().add(V(0.1, -0.3, 0.3)), p.clone().add(V(0.1, 0.3, 0.3)), 0.2, 6, true));
  const fibre = (a: THREE.Vector3, b: THREE.Vector3) => spin.push(stick(a, b, 0.0125 * f, 3));
  // 1 prophase I: each chromosome finds its partner, and the two exchange pieces
  cellG.push(shell(R, C[0]));
  for (const [x, y, len] of [[-2.6, 0.8, long], [2.8, -1.2, short]] as [number, number, number][]) { const p = C[0].clone().add(V(x, y, -0.3)); chromosome(p.clone().add(V(-cw * 1.15, 0, 0)), len, 0); chromosome(p.clone().add(V(cw * 1.15, 0, 0)), len, 1); chi.push(new THREE.TorusGeometry(cw * 0.75, 0.13, 6, 16).rotateX(Math.PI / 2).translate(p.x, p.y + len / 6, p.z)); }
  centro(C[0].clone().add(V(-6.2, 3.2, 0.6))); centro(C[0].clone().add(V(5.8, 4, 0.6)));
  // 2 metaphase I: the pairs, not single chromosomes, line up; which partner faces which pole is chance
  cellG.push(shell(R, C[1])); const p1 = [C[1].clone().add(V(-6.8, 0, 0)), C[1].clone().add(V(6.8, 0, 0))]; p1.forEach(centro);
  for (const [y, len, flip] of [[2.6, long, 0], [-3, short, 1]] as [number, number, number][]) for (const s of [-1, 1]) { const q = C[1].clone().add(V(s * cw * 1.3, y, s * 0.2)); chromosome(q, len, ((s < 0 ? 0 : 1) ^ flip) as 0 | 1); fibre(p1[s < 0 ? 0 : 1], q); }
  // 3 anaphase I: whole chromosomes part; sister chromatids stay together. The number is halved here
  cellG.push(shell(R, C[2], 1.1)); const p2 = [C[2].clone().add(V(-7.8, 0, 0)), C[2].clone().add(V(7.8, 0, 0))]; p2.forEach(centro);
  for (const [y, len, flip] of [[2.4, long, 0], [-2.8, short, 1]] as [number, number, number][]) for (const s of [-1, 1]) { const q = C[2].clone().add(V(s * 4.2, y, s * 0.2)); chromosome(q, len, ((s < 0 ? 0 : 1) ^ flip) as 0 | 1, s * 0.5); fibre(p2[s < 0 ? 0 : 1], q); }
  for (let k = 0; k < 4; k++) fibre(p2[0].clone().lerp(p2[1], 0.3).add(V(0, (k - 1.5) * 0.9, -0.5)), p2[0].clone().lerp(p2[1], 0.7).add(V(0, (k - 1.5) * 0.9, -0.5)));
  // 4 metaphase II: two cells, each with one of every pair; no DNA was copied in between
  const two = (c: THREE.Vector3) => [c.clone().add(V(-R2 * 1.04, 0, 0)), c.clone().add(V(R2 * 1.04, 0, 0))];
  two(C[3]).forEach((c, i) => { cellG.push(shell(R2, c)); const up = c.clone().add(V(0, R2 * 0.72, 0)), dn = c.clone().add(V(0, -R2 * 0.72, 0)); centro(up); centro(dn);
    for (const [x, len, flip] of [[-1.6, long, 0], [1.7, short, 1]] as [number, number, number][]) { const q = c.clone().add(V(x, 0, 0)); chromosome(q, len * 0.9, ((i ? 1 : 0) ^ flip) as 0 | 1, Math.PI / 2); fibre(up, q.clone().add(V(0, 0.3, 0))); fibre(dn, q.clone().add(V(0, -0.3, 0))); } });
  // 5 anaphase II: now the sister chromatids part, as in mitosis
  two(C[4]).forEach((c, i) => { cellG.push(shell(R2, c)); const up = c.clone().add(V(0, R2 * 0.8, 0)), dn = c.clone().add(V(0, -R2 * 0.8, 0)); centro(up); centro(dn);
    for (const [x, len, flip] of [[-1.6, long, 0], [1.7, short, 1]] as [number, number, number][]) { const o = ((i ? 1 : 0) ^ flip) as 0 | 1; for (const s of [-1, 1]) { const q = c.clone().add(V(x, s * R2 * 0.38, 0)); chromatid(q, len * 0.8, o, (s > 0) === (o === 0), Math.PI / 2); fibre(s > 0 ? up : dn, q); } } });
  // 6 four cells, each haploid, no two alike
  let k6 = 0; for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const c = C[5].clone().add(V(sx * R4 * 1.05, sy * R4 * 1.05, 0)); cellG.push(shell(R4, c)); const i = sx > 0 ? 1 : 0;
    for (const [x, len, flip] of [[-1.3, long, 0], [1.4, short, 1]] as [number, number, number][]) { const o = ((i ? 1 : 0) ^ flip) as 0 | 1; chromatid(c.clone().add(V(x, 0, -0.4)), len * 0.7, o, (sy > 0) === (o === 0), (rand() - 0.5) * 0.8); } k6++; }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, v.y * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-me2-mat', name: 'Chromosomes from the mother', kind: `${um(long)} and ${um(short)} drawn`, cls: 'organ', color: [0.75, 0.25, 0.3], geometry: fin(merge(mat)), label: at(C[1].clone().add(V(-cw * 1.3 - cw * 0.45, 2.6 - long * 0.3, 0)), cw),
      clue: 'Of each pair, the one that arrived in the egg at fertilization. In the first division each finds its partner from the other parent, swaps pieces with it, and then parts from it. In the first division each finds its partner from the other parent, swaps pieces with it, and then parts from it.',
      description: 'A diploid cell has two of each chromosome, one from each parent: homologous pairs, carrying the same genes in possibly different versions (alleles). Before meiosis each is copied, so each consists of two sister chromatids. Meiosis I separates the homologous pairs (the reduction division: diploid to haploid); meiosis II separates the sister chromatids, as mitosis does. One round of DNA copying, two divisions, four haploid cells.' },
    { id: 'micro-me2-pat', name: 'Chromosomes from the father', kind: 'the homologous partners', cls: 'organ', color: [0.25, 0.4, 0.75], geometry: fin(merge(pat)), label: at(C[1].clone().add(V(cw * 1.3 + cw * 0.45, 2.6 - long * 0.3, 0)), cw),
      clue: 'The partner of each maternal chromosome. After the exchange of pieces, some of its chromatids carry a segment from the other grandparent of the future child, so its two sister chromatids are no longer identical.',
      description: 'The partner set. Which of each pair goes to which pole in meiosis I is chance, and each pair is sorted independently of the others (independent assortment: with 23 pairs, over eight million combinations, before crossing over is counted). This is the physical basis of Mendel\'s laws of segregation and independent assortment.' },
    { id: 'micro-me2-chi', name: 'Chiasmata (crossing over)', kind: 'in prophase I', cls: 'organ', color: [0.85, 0.7, 0.15], geometry: fin(merge(chi)), label: at(C[0].clone().add(V(-2.6 + cw * 0.75, 0.8 + long / 6, -0.3))),
      clue: 'The points where two partner chromosomes, lying side by side, have broken and rejoined with each other, exchanging matching pieces.',
      description: 'In prophase I the homologous chromosomes pair up along their length (synapsis), forming a tetrad of four chromatids, and non-sister chromatids exchange matching segments: crossing over. The crossing points are seen as chiasmata. It creates new combinations of alleles on one chromosome (recombination); genes far apart on a chromosome are separated by it more often, which is how they are mapped. In the drawing the swapped ends carry the other parent\'s colour.' },
    { id: 'micro-me2-spindle', name: 'Spindle fibres', kind: `drawn ${f}× too thick`, cls: 'organ', color: [0.3, 0.6, 0.4], geometry: fin(merge(spin)), label: at(p1[0].clone().lerp(C[1], 0.5).add(V(0, 1.6, 0.3))),
      clue: 'In the first division each one attaches a whole chromosome, both its copies, to one pole; in the second, as in mitosis, the two copies are attached to opposite poles.',
      description: 'In meiosis I both sister chromatids of a chromosome attach to the same pole, so whole chromosomes separate; in meiosis II the sisters attach to opposite poles. When a pair fails to separate (nondisjunction), a gamete gets one chromosome too many or too few: trisomy 21 (Down syndrome) is the commonest trisomy among live births, more frequent with the mother\'s age.' },
    { id: 'micro-me2-centro', name: 'Centrosomes', kind: 'the poles', cls: 'organ', color: [0.6, 0.45, 0.6], geometry: fin(merge(cen)), label: at(p1[1], 0.5),
      description: 'The poles of each spindle. They are copied before each of the two divisions; the DNA is copied only once, before the first.' },
    { id: 'micro-me2-cell', name: 'Cell membrane', kind: `first cell ${um(Y.CELL)}`, cls: 'organ', color: [0.4, 0.55, 0.65], geometry: fin(merge(cellG)), open: true, label: at(C[2].clone().add(V(-R * 0.8, R * 0.62, R * 0.25))),
      description: 'Drawn as in the testis, where the divisions are equal and one primary spermatocyte gives four sperm. In the ovary the divisions are unequal: one large egg and small polar bodies, and the egg pauses twice (in prophase I from before birth until ovulation, and in metaphase II until fertilization).' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction, except the spindle fibres. Six moments, left to right and top to bottom: prophase I, metaphase I, anaphase I, metaphase II (two cells), anaphase II, and the four cells that result. Each is cut open at the front.`,
    `Not to scale: the spindle fibres are drawn ${f} times too thick. Two pairs of chromosomes are drawn where a human cell has 23, with one crossover in each pair; in life there are one to three for each pair.`,
    'Compare mitosis: one division, two identical diploid cells, in every tissue. Meiosis: two divisions, four different haploid cells, in the gonads only.',
  ];
  return { parts, facts };
}

/**
 * Meiosis in order, as motion: the view goes from one drawn moment to the next, and in the two anaphases the
 * chromosomes are drawn travelling from the equator to where this scene draws them. The cells are drawings.
 */
const W = {
  /** how far the germ cells of a man have come at set times after their last copying of DNA, days. measured: labelled cells were preleptotene spermatocytes at 1 hour, midpachytene spermatocytes at 16 days and immature spermatids at 32 days after tritiated thymidine; one cycle of the epithelium lasts 16 days and the whole of spermatogenesis about 64 (Heller and Clermont 1963, Science 140:184; https://pubmed.ncbi.nlm.nih.gov/13953583/). Abstract read */
  DAYS: [16, 32] as [number, number],
  /** in the cell of anaphase I: where the chromosomes are drawn from the equator, where the motion starts them, and the poles (micrometres, as the scene draws them) */
  FIRST_DRAWN: [4.2, 0.9, 7.8] as [number, number, number],
};
function divisions(): Motion {
  const R = Y.CELL / 2, R2 = R / Math.cbrt(2), col = 20, row = 27;
  const C: [number, number][] = [[-col, row], [col, row], [-col, 0], [col, 0], [-col, -row], [col, -row]], wide = [9.5, 9.5, 10.5, 14, 14, 11.5];
  const at = [0, 0.2, 0.36, 0.54, 0.68, 0.86], box = (k: number): [Vec3, Vec3] => [[C[k][0] - wide[k], C[k][1] - 9.5, -8], [C[k][0] + wide[k], C[k][1] + 9.5, 8]];
  const tracks: Track[] = [], chromosomes = ['Chromosomes from the mother', 'Chromosomes from the father'];
  /** a piece that waits at the equator until its anaphase begins, then travels out to where it is drawn */
  const travel = (from: Vec3, t0: number, t1: number, jump: number): Key[] => [{ at: 0, pos: [0, 0, 0] }, { at: jump - 0.01, pos: [0, 0, 0] }, { at: jump, pos: from, ease: 'step' }, { at: t0, pos: from }, { at: t1, pos: [0, 0, 0] }];
  const shorten = (by: Vec3, t0: number, t1: number, jump: number): Key[] => [{ at: 0, scale: [1, 1, 1] }, { at: jump - 0.01, scale: [1, 1, 1] }, { at: jump, scale: by, ease: 'step' }, { at: t0, scale: by }, { at: t1, scale: [1, 1, 1] }];
  // anaphase I: whole chromosomes, to the left and to the right
  { const [cx, cy] = C[2], [out, start, pole] = W.FIRST_DRAWN, go = out - start, jump = at[2] - 0.02, t0 = at[2] + 0.02, t1 = at[3] - 0.04;
    for (const s of [-1, 1]) {
      const b: [Vec3, Vec3] = [[cx + Math.min(s * 1.8, s * 6.7), cy - 7, -3], [cx + Math.max(s * 1.8, s * 6.7), cy + 7, 3]];
      for (const part of chromosomes) tracks.push({ kind: 'keys', part, within: b, keys: travel([-s * go, 0, 0], t0, t1, jump) });
      tracks.push({ kind: 'keys', part: 'Spindle fibres', within: [[cx + Math.min(s * (out - 0.12), s * (pole + 0.15)), cy - 7, -3], [cx + Math.max(s * (out - 0.12), s * (pole + 0.15)), cy + 7, 3]], pivot: [cx + s * pole, cy, 0], keys: shorten([(pole - start) / (pole - out), 1, 1], t0, t1, jump) });
    } }
  // anaphase II: sister chromatids, up and down, in both cells at once
  { const [cx, cy] = C[4], out = R2 * 0.38, start = 0.42, pole = R2 * 0.8, go = out - start, jump = at[4] - 0.02, t0 = at[4] + 0.02, t1 = at[5] - 0.05;
    for (const s of [-1, 1]) {
      const b: [Vec3, Vec3] = [[cx - 14, cy + Math.min(s * 1.6, s * 3.3), -3], [cx + 14, cy + Math.max(s * 1.6, s * 3.3), 3]];
      for (const part of chromosomes) tracks.push({ kind: 'keys', part, within: b, keys: travel([0, -s * go, 0], t0, t1, jump) });
      tracks.push({ kind: 'keys', part: 'Spindle fibres', within: [[cx - 14, cy + Math.min(s * (out - 0.12), s * (pole + 0.15)), -3], [cx + 14, cy + Math.max(s * (out - 0.12), s * (pole + 0.15)), 3]], pivot: [cx, cy + s * pole, 0], keys: shorten([1, (pole - start) / (pole - out), 1], t0, t1, jump) });
    } }
  const days = (W.DAYS[0] + W.DAYS[1]) / 2;
  return {
    kind: 'schematic', seconds: days * 86400, shown: 30, loop: true, span: 'Meiosis in the testis', uneven: true,
    units: { per: Y.U, origin: [0, 1.2, 0] },
    note: 'The cells are drawings of one cell and its descendants at six moments, and the view goes from each to the next. Between them only two things are drawn: in anaphase I the chromosomes, and in anaphase II the chromatids, start at the equator and travel to where the scene draws them, their fibres shortening. That movement is drawn, not measured. Two pairs of chromosomes stand for 23.',
    scale: `The six steps are shown at equal length, which they are not. In a man, cells labelled as they last copy their DNA are in the middle of prophase I ${W.DAYS[0]} days later and are spermatids by day ${W.DAYS[1]} (Heller and Clermont 1963): prophase I takes weeks, and the two divisions themselves are much the shorter part. In a woman prophase I begins before birth and is finished only at ovulation, years or decades later.`,
    phases: [
      { at: at[0], name: 'Prophase I: pairing and crossing over', frame: box(0),
        text: 'The DNA has already been copied, so each chromosome is two sister chromatids. Each finds its homologous partner, one from the mother and one from the father, and the two lie side by side (synapsis) as a tetrad. Non-sister chromatids exchange pieces at chiasmata: crossing over, the first source of variety.' },
      { at: at[1], name: 'Metaphase I: pairs line up', frame: box(1),
        text: 'The homologous pairs, not single chromosomes, line up on the equator. Which partner faces which pole is chance, and independent for every pair: independent assortment, the second source of variety (2²³ combinations in a human).' },
      { at: at[2], name: 'Anaphase I: homologues part', frame: box(2),
        text: 'Whole chromosomes are drawn to the poles; the sister chromatids stay joined at their centromeres. This is the reductional division: each side receives one chromosome of every pair, so the number is halved here, from diploid to haploid. A pair that fails to part (nondisjunction) gives a gamete with one too many or one too few, as in trisomy 21.' },
      { at: at[3], name: 'Metaphase II: no copying in between', frame: box(3),
        text: 'Two cells, each haploid but with every chromosome still made of two chromatids. There is no S phase between the two divisions. The chromosomes line up singly on the equator, as in mitosis.' },
      { at: at[4], name: 'Anaphase II: sister chromatids part', frame: box(4),
        text: 'Now the centromeres divide and the sister chromatids are drawn apart, as in mitosis. Because of crossing over the two sisters are no longer identical.' },
      { at: at[5], name: 'Four haploid cells', frame: box(5),
        text: 'Four cells, each with one chromatid of each chromosome, and no two alike. In a man all four become sperm. In a woman the divisions are unequal: one large egg and small polar bodies, and meiosis II is completed only if the egg is fertilized.' },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'meiosis', title: 'Meiosis', view: [0.15, 0.1, 1], study: ['reproductive'], build: meiosis, motion: divisions(),
  names: ["Chromosomes from the mother", "Chromosomes from the father", "Chiasmata (crossing over)", "Spindle fibres", "Centrosomes", "Cell membrane"],
  of: () => false,
  blurb: 'One cell through the two divisions that make gametes: partner chromosomes pair and swap pieces, part from each other, and then their copies part, leaving four different haploid cells.',
};
