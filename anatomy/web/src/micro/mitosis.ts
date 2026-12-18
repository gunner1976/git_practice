import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene, type Motion, type Vec3, type Track } from './kit.ts';

/**
 * Mitosis: one cell at six moments. In micrometres, then enlarged by one factor. "reference": the usual value of
 * cell biology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const X = {
  /** metres of the scene per micrometre: 5000 times life size */
  U: 5e-3,
  /** the cell, across. measured: HeLa: confluent cells compact to a diameter of about 20 um; volume about 2000 um3, range 500-4000 um3 (sphere of 15-20 um) (Milo & Phillips, Cell Biology by the Numbers, How big is a human cell (BNID 100434, 103718, 105877, 105878); http://book.bionumbers.org/how-big-is-a-human-cell/) */
  CELL: 20,
  /** the nucleus in interphase. measured: Nuclear diameters typically range between 2 and 10 microns; human fibroblast nucleus roughly 10 micron (Milo & Phillips, Cell Biology by the Numbers, How big are nuclei; http://book.bionumbers.org/how-big-are-nuclei/) */
  NUCLEUS: 9,
  /** a metaphase chromosome: length, and width of one chromatid. measured: Largest human metaphase chromatid: cylinder of about 0.6 um diameter and about 7 um length; chromatid diameter 0.6 um. OpenStax figure: condensed chromosome about 1400 nm wide (two chromatids) (Daban 2015, Sci Rep 5:14891 (PMC4597206); OpenStax Biology 2e sec 10.1; https://pmc.ncbi.nlm.nih.gov/articles/PMC4597206) */
  CHROMOSOME: [4, 0.7] as [number, number],
  /** chromosomes drawn; a human cell has 46 */
  DRAWN: 8,
  /** how many times too thick the spindle fibres are drawn (a microtubule is 25 nm) */
  FIBRE_DRAWN: 5,
  /** centrosome. measured: Centriole pair of two approx 200 by 400 nm barrels; pericentriolar material extends outwards to a diameter of about 1 micron (Fry, Sampson, Shak & Shackleton 2017, F1000Research 6:1622 (PMC5583744); https://pmc.ncbi.nlm.nih.gov/articles/PMC5583744). Search snippet of Schatten 2008 (PMC2386528) also says approximately 1 um in size */
  CENTROSOME: 1,
};

function mitosis() {
  const { U } = X, rand = rng(131), R = X.CELL / 2, n = X.DRAWN, f = X.FIBRE_DRAWN, [cl, cw] = X.CHROMOSOME;
  const C = [V(-29, 15, 0), V(0, 15, 0), V(29, 15, 0), V(-33, -15, 0), V(-4, -15, 0), V(32, -15, 0)];
  const shell = (r: number, c: THREE.Vector3, sx = 1) => new THREE.SphereGeometry(r, 32, 22, Math.PI * 0.75, Math.PI * 1.5).scale(sx, 1, 1).translate(c.x, c.y, c.z);
  const cellG: THREE.BufferGeometry[] = [], env: THREE.BufferGeometry[] = [], chr: THREE.BufferGeometry[] = [], spin: THREE.BufferGeometry[] = [], cen: THREE.BufferGeometry[] = [], ringG: THREE.BufferGeometry[] = [];
  const chromatid = (p: THREE.Vector3, dir: THREE.Vector3, len: number) => stick(p.clone().addScaledVector(dir, -len / 2), p.clone().addScaledVector(dir, len / 2), cw / 2, 6, true);
  const pair = (p: THREE.Vector3, tilt: number) => { const a = V(Math.sin(tilt + 0.25), Math.cos(tilt + 0.25), 0), b = V(Math.sin(tilt - 0.25), Math.cos(tilt - 0.25), 0); chr.push(chromatid(p.clone().add(V(0, 0, cw * 0.4)), a, cl), chromatid(p.clone().add(V(0, 0, -cw * 0.4)), b, cl)); };
  const vee = (p: THREE.Vector3, toward: number) => { for (const s of [-1, 1]) chr.push(stick(p, p.clone().add(V(-toward * cl * 0.42, s * cl * 0.3, (rand() - 0.5) * 0.6)), cw / 2, 6, true)); };
  const centro = (p: THREE.Vector3) => { cen.push(stick(p.clone().add(V(-0.3, 0, 0)), p.clone().add(V(0.3, 0, 0)), 0.2, 6, true), stick(p.clone().add(V(0.1, -0.3, 0.3)), p.clone().add(V(0.1, 0.3, 0.3)), 0.2, 6, true)); };
  const fibre = (a: THREE.Vector3, b: THREE.Vector3) => spin.push(stick(a, b, 0.0125 * f, 3));
  // 1 interphase: chromatin loose in the nucleus
  cellG.push(shell(R, C[0])); env.push(shell(X.NUCLEUS / 2, C[0]));
  { const p: THREE.Vector3[] = []; for (let k = 0; k < 60; k++) p.push(C[0].clone().add(V((rand() - 0.5), (rand() - 0.5), (rand() - 0.5) * 0.8).normalize().multiplyScalar(X.NUCLEUS / 2 * 0.8 * Math.cbrt(rand())).add(V(0, 0, -0.6)))); chr.push(tube(p, 0.12, 4, 3)); }
  centro(C[0].clone().add(V(X.NUCLEUS / 2 + 1.3, 1.5, 1))); centro(C[0].clone().add(V(X.NUCLEUS / 2 + 1.5, 0.2, 1.6)));
  // 2 prophase: chromosomes condense, the envelope breaks up, the centrosomes part
  cellG.push(shell(R, C[1]));
  for (let k = 0; k < 9; k++) { const a = (k / 9) * 2 * Math.PI; if (Math.sin(a) > 0.3 && k % 2) continue; env.push(new THREE.SphereGeometry(X.NUCLEUS / 2 + 0.6, 10, 8, a + Math.PI, 0.45, 0.6 + (k % 3) * 0.5, 0.6).translate(C[1].x, C[1].y, C[1].z)); }
  for (let k = 0; k < n; k++) pair(C[1].clone().add(V((rand() - 0.5) * 5.5, (rand() - 0.5) * 5.5, (rand() - 0.5) * 3 - 0.5)), rand() * 3);
  const p1 = [C[1].clone().add(V(-5.5, 3.6, 0.6)), C[1].clone().add(V(5.2, 4.2, 0.6))]; p1.forEach(centro); for (let k = 0; k < 6; k++) fibre(p1[0], p1[0].clone().lerp(p1[1], 0.55).add(V(0, (k - 2.5) * 0.5, 0))), fibre(p1[1], p1[1].clone().lerp(p1[0], 0.55).add(V(0, (k - 2.5) * 0.5, 0)));
  // 3 metaphase: lined up on the equator, each attached to both poles
  cellG.push(shell(R, C[2])); const pm = [C[2].clone().add(V(-7.4, 0, 0)), C[2].clone().add(V(7.4, 0, 0))]; pm.forEach(centro);
  for (let k = 0; k < n; k++) { const q = C[2].clone().add(V(0, (k - (n - 1) / 2) * 1.25, (k % 2 ? 1.1 : -1.1))); pair(q, 0); fibre(pm[0], q.clone().add(V(-0.3, 0, 0))); fibre(pm[1], q.clone().add(V(0.3, 0, 0))); }
  for (const p of pm) for (let k = 0; k < 5; k++) fibre(p, p.clone().add(V(Math.sign(p.x - C[2].x) * 1.8, (k - 2) * 1.1, 0)));
  // 4 anaphase: the sister chromatids are pulled apart
  cellG.push(shell(R, C[3], 1.12)); const pa = [C[3].clone().add(V(-8.6, 0, 0)), C[3].clone().add(V(8.6, 0, 0))]; pa.forEach(centro);
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const q = C[3].clone().add(V(s * 4.4, (k - (n - 1) / 2) * 1.2, (k % 2 ? 1 : -1))); vee(q, s); fibre(pa[s < 0 ? 0 : 1], q); }
  for (let k = 0; k < 5; k++) fibre(pa[0].clone().lerp(pa[1], 0.3).add(V(0, (k - 2) * 0.9, -0.5)), pa[0].clone().lerp(pa[1], 0.7).add(V(0, (k - 2) * 0.9, -0.5)));
  // 5 telophase: two nuclei re-form, and a ring pinches the cell in two
  cellG.push(shell(R * 0.82, C[4].clone().add(V(-6, 0, 0)), 1.05), shell(R * 0.82, C[4].clone().add(V(6, 0, 0)), 1.05));
  for (const s of [-1, 1]) { const c = C[4].clone().add(V(s * 7.2, 0, 0)); env.push(shell(3.4, c)); for (let k = 0; k < n; k++) chr.push(stick(c.clone().add(V((rand() - 0.5) * 3, (rand() - 0.5) * 3.6, (rand() - 0.5) * 2 - 0.6)), c.clone().add(V((rand() - 0.5) * 4, (rand() - 0.5) * 4, (rand() - 0.5) * 2 - 0.6)), cw * 0.38, 5, true)); centro(c.clone().add(V(s * 4.4, 0.5, 0.8))); }
  for (let k = 0; k < 5; k++) fibre(C[4].clone().add(V(-3.4, (k - 2) * 0.5, -0.4)), C[4].clone().add(V(3.4, (k - 2) * 0.5, -0.4)));
  ringG.push(new THREE.TorusGeometry(R * 0.5, 0.35, 8, 28, Math.PI * 1.5).rotateY(Math.PI / 2).rotateX(-Math.PI * 0.25).translate(C[4].x, C[4].y, C[4].z));
  // 6 two daughter cells
  for (const s of [-1, 1]) { const c = C[5].clone().add(V(s * 8.6, 0, 0)); cellG.push(shell(R * 0.79, c)); env.push(shell(X.NUCLEUS / 2 * 0.8, c)); const p: THREE.Vector3[] = []; for (let k = 0; k < 34; k++) p.push(c.clone().add(V(rand() - 0.5, rand() - 0.5, (rand() - 0.5) * 0.8).normalize().multiplyScalar(X.NUCLEUS / 2 * 0.62 * Math.cbrt(rand())).add(V(0, 0, -0.5)))); chr.push(tube(p, 0.12, 4, 3)); centro(c.clone().add(V(s * (X.NUCLEUS / 2 * 0.8 + 1.2), 1, 0.8))); }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, v.y * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-mi-chr', name: 'Chromosomes', kind: `${n} drawn of 46 · ${um(cl)} long`, cls: 'organ', color: [0.4, 0.2, 0.65], geometry: fin(merge(chr)), label: at(C[2].clone().add(V(0, ((n - 1) / 2) * 1.25, 1.1)), cw),
      clue: 'The DNA of the cell, packed for moving: each one two identical copies joined at a waist, lined up across the middle of the cell and then pulled apart, one copy to each side.',
      description: 'In interphase the DNA is spread through the nucleus as chromatin, and it is copied there, in S phase. For division each chromosome condenses into two identical sister chromatids joined at the centromere. Prophase: they condense. Metaphase: they line up on the equator, each attached by its kinetochores to both poles. Anaphase: the sisters separate and move to opposite poles. Telophase: they decondense. Each daughter gets a full diploid set: mitosis makes two genetically identical cells. (Meiosis, in the gonads only, divides twice and halves the number.)' },
    { id: 'micro-mi-spindle', name: 'Spindle fibres', kind: `microtubules · drawn ${f}× too thick`, cls: 'organ', color: [0.3, 0.6, 0.4], geometry: fin(merge(spin)), label: at(pm[0].clone().lerp(C[2], 0.5).add(V(0, 2.2, 0.5))),
      clue: 'Protein tracks that grow out from the two poles and catch each chromosome at its waist. By shortening, they draw the two copies apart.',
      description: 'The mitotic spindle: microtubules growing from the two centrosomes. Some attach to the kinetochore at each chromatid\'s centromere and, by shortening, pull the sisters to opposite poles; others overlap in the middle and push the poles apart. A checkpoint holds the cell in metaphase until every chromosome is attached to both poles. Drugs that stop microtubules forming or shortening (colchicine, the vinca drugs, taxol) stop division, which is why some are used against cancer.' },
    { id: 'micro-mi-centro', name: 'Centrosomes', kind: `${um(X.CENTROSOME)} · the poles`, cls: 'organ', color: [0.85, 0.7, 0.15], geometry: fin(merge(cen)), label: at(pm[1], 0.5),
      clue: 'A pair of small cylinders set at right angles, copied before division. The two pairs move to opposite ends of the cell and the spindle grows out from them.',
      description: 'The microtubule-organizing centres: each a pair of centrioles at right angles (nine triplets of microtubules each). The centrosome is copied in interphase; in prophase the two move to opposite sides of the nucleus and become the poles of the spindle.' },
    { id: 'micro-mi-env', name: 'Nuclear envelope', kind: `nucleus ${um(X.NUCLEUS)}`, cls: 'organ', color: [0.6, 0.45, 0.6], geometry: fin(merge(env)), open: true, label: at(C[0].clone().add(V(-X.NUCLEUS * 0.36, X.NUCLEUS * 0.3, X.NUCLEUS * 0.25))),
      clue: 'The double membrane round the DNA. It breaks into pieces as division begins, so that the spindle can reach the chromosomes, and re-forms round each set at the end.',
      description: 'The double membrane of the nucleus. It breaks up at the end of prophase (and the nucleolus disappears), letting the spindle reach the chromosomes, and re-forms round each set of chromosomes in telophase.' },
    { id: 'micro-mi-ring', name: 'Contractile ring', kind: 'actin and myosin', cls: 'organ', color: [0.8, 0.3, 0.25], geometry: fin(merge(ringG)), label: at(C[4].clone().add(V(0, R * 0.5 * 0.7, R * 0.5 * 0.7))),
      clue: 'A belt of the same two proteins that work muscle, just under the membrane round the cell\'s waist. It tightens like a drawstring and pinches the cell in two.',
      description: 'Cytokinesis: a ring of actin filaments and myosin under the membrane at the equator tightens, forming the cleavage furrow and dividing the cytoplasm. It begins in late anaphase and ends after telophase. (Plant cells build a plate instead.)' },
    { id: 'micro-mi-cell', name: 'Cell membrane', kind: `cell ${um(X.CELL)}`, cls: 'organ', color: [0.4, 0.55, 0.65], geometry: fin(merge(cellG)), open: true, label: at(C[3].clone().add(V(-R * 0.8, R * 0.62, R * 0.25))),
      description: 'The cell rounds up to divide. The cell cycle: G1 (growth), S (the DNA is copied), G2 (more growth, and a check that the copy is sound), then M: mitosis and cytokinesis. G1, S and G2 together are interphase, where the cell spends most of its life. Cells that have stopped dividing are in G0. Checkpoints, run by cyclins and their kinases, guard each step; p53 halts the cycle if the DNA is damaged. Cancer is the loss of these controls.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction, except the spindle fibres. The same cell six times, left to right, top row then bottom: interphase, prophase, metaphase, anaphase, telophase with cytokinesis, two daughter cells. Each is cut open at the front.`,
    `Not to scale: the spindle fibres are drawn ${f} times too thick. ${n} chromosomes are drawn where a human cell has 46.`,
    'Simplified: prometaphase is not drawn separately; the organelles, which are shared out between the daughters, are left out.',
  ];
  return { parts, facts };
}

/**
 * Mitosis in order, as motion: the view goes from one drawn moment to the next, and in anaphase the chromatids are
 * drawn travelling from the equator to where this scene draws them. The six cells are drawings; the times are measured.
 */
const K = {
  /** the phases of the cell cycle in HeLa cells, hours: G1, S, G2, mitosis, and the whole cycle. measured: 8.9, 9.5, 3.7 and 0.9 h, doubling time 22.6 h, by time-lapse imaging of living HeLa Kyoto cells (table 1 of an article in PMC; https://pmc.ncbi.nlm.nih.gov/articles/PMC4829660/table/t1). Seen in a search-result snippet, page not opened; BioNumbers 109226 gives about 50 minutes for mitosis */
  CYCLE_H: [8.9, 9.5, 3.7, 0.9, 22.6] as number[],
  /** where the six cells stand (micrometres), as the scene draws them, and how far each reaches to either side */
  CELLS_DRAWN: [[-29, 15, 11.5], [0, 15, 11.5], [29, 15, 11.5], [-33, -15, 12.5], [-4, -15, 16], [32, -15, 18]] as [number, number, number][],
  /** in the anaphase cell: where the chromatids are drawn (their kinetochores, from the equator), and how near the equator the motion starts them */
  ANAPHASE_DRAWN: [4.4, 0.8, 8.6] as [number, number, number],
};
function division(): Motion {
  const at = [0, 0.16, 0.33, 0.5, 0.67, 0.84], box = (k: number): [Vec3, Vec3] => { const [x, y, w] = K.CELLS_DRAWN[k]; return [[x - w, y - 11, -10], [x + w, y + 11, 10]]; };
  const [ax, ay] = K.CELLS_DRAWN[3], [out, start, pole] = K.ANAPHASE_DRAWN, go = out - start, T0 = 0.52, T1 = 0.65;
  const tracks: Track[] = [];
  for (const s of [-1, 1]) {
    const lo = Math.min(s * 2.2, s * 5.1), hi = Math.max(s * 2.2, s * 5.1), flo = Math.min(s * (out - 0.15), s * (pole + 0.2)), fhi = Math.max(s * (out - 0.15), s * (pole + 0.2));
    // the chromatids of one side: at the equator until anaphase begins, then out to where they are drawn
    tracks.push({ kind: 'keys', part: 'Chromosomes', within: [[ax + lo, ay - 7, -4], [ax + hi, ay + 7, 4]], keys: [{ at: 0, pos: [0, 0, 0] }, { at: at[3] - 0.03, pos: [0, 0, 0] }, { at: at[3] - 0.02, pos: [-s * go, 0, 0], ease: 'step' }, { at: T0, pos: [-s * go, 0, 0] }, { at: T1, pos: [0, 0, 0] }] });
    // their fibres, from the pole: long at first, shortening as the chromatids come in
    tracks.push({ kind: 'keys', part: 'Spindle fibres', within: [[ax + flo, ay - 7, -4], [ax + fhi, ay + 7, 4]], pivot: [ax + s * pole, ay, 0], keys: [{ at: 0, scale: [1, 1, 1] }, { at: at[3] - 0.03, scale: [1, 1, 1] }, { at: at[3] - 0.02, scale: [(pole - start) / (pole - out), 1, 1], ease: 'step' }, { at: T0, scale: [(pole - start) / (pole - out), 1, 1] }, { at: T1, scale: [1, 1, 1] }] });
  }
  const [g1, sPh, g2, m, whole] = K.CYCLE_H;
  return {
    kind: 'schematic', seconds: whole * 3600, shown: 30, loop: true, span: 'One cell cycle', uneven: true,
    units: { per: X.U, origin: [0, 1.2, 0] },
    note: 'The six cells are drawings of one cell at six moments, and the view goes from each to the next. Between them nothing is drawn but one thing: in the anaphase cell the chromatids start at the equator and travel to where the scene draws them, their fibres shortening. That movement is drawn, not measured, and the cell is not drawn growing longer as it does in life.',
    scale: `The six steps are shown at equal length, which they are not. In HeLa cells, human cells in culture, the phases add up to about ${Math.round(g1 + sPh + g2 + m)} hours (the doubling time measured was ${whole} h): G1 ${g1} h, S ${sPh} h and G2 ${g2} h, which together are interphase, and mitosis only about ${Math.round(m * 60)} minutes, of which anaphase is a small part.`,
    phases: [
      { at: at[0], name: 'Interphase', frame: box(0),
        text: 'Most of a cell\'s life. In G1 it grows; in S it copies its DNA, so that every chromosome becomes two identical sister chromatids joined at the centromere; in G2 it grows again and checks the copy. The centrosome is copied too. The chromatin is loose, and no chromosomes can be seen.' },
      { at: at[1], name: 'Prophase', frame: box(1),
        text: 'The chromatin condenses into visible chromosomes, each of two sister chromatids. The centrosomes move apart and the spindle of microtubules grows between them. The nuclear envelope breaks up (prometaphase), and spindle fibres attach to the kinetochores at the centromeres.' },
      { at: at[2], name: 'Metaphase', frame: box(2),
        text: 'The chromosomes line up on the equator of the cell, the metaphase plate, each attached to both poles: one sister to each. The cell waits here until every kinetochore is attached (the spindle checkpoint). Karyotypes are made from cells stopped at this stage.' },
      { at: at[3], name: 'Anaphase', frame: box(3),
        text: 'The protein holding the sisters together is cut, all at once. The sister chromatids part, and each, now a chromosome in its own right, is drawn to its pole as its fibres shorten; the poles also move apart. Each side gets one copy of every chromosome: 46 and 46 in a human cell.' },
      { at: at[4], name: 'Telophase and cytokinesis', frame: box(4),
        text: 'A nuclear envelope forms round each set of chromosomes, which loosen again, and the spindle is taken down. A contractile ring of actin and myosin tightens round the middle of the cell and pinches the cytoplasm in two.' },
      { at: at[5], name: 'Two daughter cells', frame: box(5),
        text: 'Two cells, genetically identical to each other and to the parent, each diploid (2n) and each back in G1. Mitosis is for growth, repair and replacement; cells that divide without their checkpoints are the beginning of cancer.' },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'mitosis', title: 'Mitosis', view: [0.15, 0.15, 1], build: mitosis, motion: division(),
  names: ["Chromosomes", "Spindle fibres", "Centrosomes", "Nuclear envelope", "Contractile ring", "Cell membrane"],
  of: () => false,
  blurb: 'One cell at six moments of division: the chromosomes condense, line up, and are pulled apart by the spindle, and a ring pinches the cell in two.',
};
