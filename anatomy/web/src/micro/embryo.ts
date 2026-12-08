import * as THREE from 'three';
import { blob, merge, V, ico, weld, fib, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The first week: from the fertilized egg to the blastocyst. In micrometres, then enlarged by one factor.
 * "reference": the usual value of embryology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const E = {
  /** metres of the scene per micrometre: 900 times life size */
  U: 9e-4,
  /** the fertilized egg, across; its zona pellucida. measured: ooplasm about 100 um, 110-120 um without the zona (Zamboni); zona 16 to 18 um thick (Allen 1930), 17.5 um (Dickmann 1965) (ORahilly & Muller, Developmental Stages in Human Embryos, stage 1 (Endowment for Human Development copy); https://www.ehd.org/developmental-stages/stage1.php) */
  ZYGOTE: 112, ZONA: 16,
  /** a pronucleus; a polar body. measured: pronuclear area: sperm-derived 435 to 556 um2, oocyte-derived 399 to 514 um2 (time-lapse); classic electron microscopy: each pronucleus about 30 um (Orevich et al. 2022, J Assist Reprod Genet (PMC8866592, abstract); ORahilly & Muller stage 1 citing Zamboni 1966; https://pmc.ncbi.nlm.nih.gov/articles/PMC8866592/) */
  PRONUCLEUS: 24, POLAR: 12,
  /** the blastocyst, across, once expanded; its zona, stretched thin. measured: expanded blastocyst defined as inner diameter of 170 um or more; mean width of transferred blastocysts 183 um (pregnant) vs 144 um (not pregnant) (Kobayashi et al. 2020, Reprod Med Biol (PMC7542021); Singh et al. 2026, J Hum Reprod Sci (PMC13432211); https://pmc.ncbi.nlm.nih.gov/articles/PMC7542021/). THIN (5): no human figure opened; search snippets only (a patent text saying 3 to 20 um or more at the blastocyst stage, and a mouse value of 5.4 um at E5) */
  BLASTOCYST: 190, THIN: 5,
  /** cells in the blastocyst drawn: trophoblast and inner cell mass. measured: on day 5, 58 cells: 38 trophoblast and 20 inner cell mass; on day 7, 126: 81 and 46 (Hardy, Handyside and Winston 1989, Development 107:597; https://pubmed.ncbi.nlm.nih.gov/2612378/) */
  CELLS: [38, 20] as [number, number],
};

function embryo() {
  const { U } = E, R0 = E.ZYGOTE / 2, half = (n: number) => R0 / Math.cbrt(n);                    // cleavage divides the same volume among more cells
  const C = [V(-200, 110, 0), V(0, 110, 0), V(200, 110, 0), V(-200, -120, 0), V(-10, -120, 0), V(205, -120, 0)];
  const shell = (r: number, c: THREE.Vector3) => new THREE.SphereGeometry(r, 36, 24, Math.PI * 0.8, Math.PI * 1.4).translate(c.x, c.y, c.z);
  const zona: THREE.BufferGeometry[] = C.slice(0, 5).map((c) => shell(R0 + E.ZONA, c)); zona.push(shell(E.BLASTOCYST / 2 + E.THIN, C[5]));
  const zyg = [new THREE.SphereGeometry(R0, 32, 20, Math.PI * 0.75, Math.PI * 1.5).translate(C[0].x, C[0].y, C[0].z)];
  const pro = [blob(E.PRONUCLEUS / 2, E.PRONUCLEUS / 2, E.PRONUCLEUS / 2, C[0].x - 12, C[0].y + 4, 4, 14), blob(E.PRONUCLEUS / 2 - 1, E.PRONUCLEUS / 2 - 1, E.PRONUCLEUS / 2 - 1, C[0].x + 12, C[0].y - 5, 6, 14)];
  const polar = C.slice(0, 3).flatMap((c) => [blob(E.POLAR / 2, E.POLAR / 2, E.POLAR / 2, c.x - 8, c.y + R0 + 6, 20, 10), blob(E.POLAR / 2 - 1, E.POLAR / 2 - 1, E.POLAR / 2 - 1, c.x + 6, c.y + R0 + 7, 24, 10)]);
  const ball = (c: THREE.Vector3, r: number, dirs: THREE.Vector3[], d: number) => dirs.map((u) => blob(r, r, r, c.x + u.x * d, c.y + u.y * d, c.z + u.z * d, 16));
  const s3 = 1 / Math.sqrt(3), cube = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => V(x * s3, y * s3, z * s3))));
  const tetra = [V(s3, s3, s3), V(s3, -s3, -s3), V(-s3, s3, -s3), V(-s3, -s3, s3)];
  const blast = [...ball(C[1], half(2) * 0.96, [V(-1, 0, 0), V(1, 0, 0)], half(2) * 0.8), ...ball(C[2], half(4) * 0.97, tetra, half(4) * 1.05), ...ball(C[3], half(8) * 0.98, cube, half(8) * 1.5)];
  const r16 = half(16), morula = [...ball(C[4], r16, Array.from({ length: 12 }, (_, k) => fib(12, k)), R0 - r16 * 0.9), ...ball(C[4], r16, tetra, r16 * 0.95)];
  const Rb = E.BLASTOCYST / 2, tr = Math.sqrt((4 * (Rb - 5) ** 2) / E.CELLS[0]) * 1.02, troph: THREE.BufferGeometry[] = [], eye = V(0.3, 0.2, 1).normalize();
  for (let k = 0; k < E.CELLS[0]; k++) { const u = fib(E.CELLS[0], k); if (u.dot(eye) > 0.3) continue; troph.push(blob(tr, 5, tr, 0, 0, 0, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), u)).translate(C[5].x + u.x * (Rb - 5), C[5].y + u.y * (Rb - 5), C[5].z + u.z * (Rb - 5))); }
  const ic = ico(11), icm: THREE.BufferGeometry[] = [], pole = V(-0.5, -0.55, -0.67).normalize(), ic0 = C[5].clone().addScaledVector(pole, Rb - 30);
  for (let k = 0; k < E.CELLS[1]; k++) { const u = fib(E.CELLS[1], k); icm.push(ic.clone().translate(ic0.x + u.x * 20 * (k % 3 ? 1 : 0.4), ic0.y + u.y * 20 * (k % 3 ? 1 : 0.4), ic0.z + u.z * 14 * (k % 3 ? 1 : 0.4))); }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, v.y * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-em-zygote', name: 'Zygote', kind: `day 0 · ${um(E.ZYGOTE)}`, cls: 'organ', color: [0.8, 0.62, 0.3], geometry: fin(merge(zyg)), open: true, label: at(C[0].clone().add(V(-R0 * 0.6, -R0 * 0.5, R0 * 0.55))),
      clue: 'The single cell formed when sperm and egg fuse. It can give rise to every cell of the body and of the placenta: it is totipotent.',
      description: 'The fertilized egg: one diploid cell, formed in the ampulla of the uterine tube. The sperm\'s entry made the egg finish meiosis II and harden its coat against other sperm. The zygote is totipotent: it can form the whole embryo and the placenta. Nearly all its cytoplasm, and all its mitochondria, come from the mother. Cut open to show the two pronuclei.' },
    { id: 'micro-em-pro', name: 'Pronuclei', kind: `${um(E.PRONUCLEUS)} · one from each parent`, cls: 'vein', color: [0.4, 0.22, 0.55], geometry: fin(merge(pro)), label: at(V(C[0].x - 12, C[0].y + 4, 4 + E.PRONUCLEUS / 2)),
      clue: 'Two haploid nuclei side by side in the newly fertilized egg, one from the mother and one from the father, before their chromosomes come together.',
      description: 'The two haploid nuclei of the fertilized egg, one from the egg and one from the sperm, 23 chromosomes each. Each copies its DNA; then their membranes break down and the chromosomes line up together on the first mitotic spindle: only then is there one diploid set.' },
    { id: 'micro-em-polar', name: 'Polar bodies', kind: `${um(E.POLAR)}`, cls: 'organ', color: [0.5, 0.5, 0.55], geometry: fin(merge(polar)), label: at(V(C[1].x - 8, C[1].y + R0 + 6, 20 + E.POLAR / 2)),
      clue: 'Tiny cells under the egg\'s coat: the discarded halves of the egg\'s two meiotic divisions, which took chromosomes but almost no cytoplasm.',
      description: 'The small cells cast off at the egg\'s two meiotic divisions: the first at ovulation, the second after the sperm enters. The divisions are unequal so that the egg keeps nearly all the cytoplasm: meiosis in the female gives one egg and polar bodies, where in the male it gives four sperm. They degenerate.' },
    { id: 'micro-em-blast', name: 'Cleavage: 2, 4 and 8 cells', kind: 'days 1 to 3 · no growth', cls: 'organ', color: [0.72, 0.5, 0.4], geometry: fin(merge(blast)), label: at(C[2].clone().add(V(0, 0, half(4) * 2))),
      clue: 'Fast divisions with no growth between them: the cells get smaller each time, and the whole stays the size of the egg, still inside its coat.',
      description: 'Cleavage: rapid mitotic divisions without growth, as the embryo is carried down the uterine tube. The cells (blastomeres) halve in volume each time, so the embryo stays the size of the egg: here 2, 4 and 8 cells of the same total volume. Up to the 8-cell stage each cell is still totipotent: if the embryo splits, identical (monozygotic) twins result.' },
    { id: 'micro-em-morula', name: 'Morula', kind: 'day 3 to 4 · 16 cells drawn', cls: 'organ', color: [0.7, 0.42, 0.5], geometry: fin(merge(morula)), label: at(C[4].clone().add(V(0, 0, R0))),
      clue: 'A solid ball of sixteen or more cells, named for a mulberry. At this stage the embryo reaches the uterus.',
      description: 'A solid ball of 16 to 32 cells, about three to four days after fertilization, when the embryo enters the uterus. The cells flatten against each other (compaction) and for the first time differ: those outside will form trophoblast, those inside the inner cell mass.' },
    { id: 'micro-em-troph', name: 'Trophoblast', kind: 'outer layer of the blastocyst', cls: 'organ', color: [0.4, 0.55, 0.7], geometry: fin(merge(troph)), label: at(C[5].clone().add(V(-Rb * 0.75, Rb * 0.55, Rb * 0.2))),
      clue: 'The outer shell of flat cells of the hollow embryo. It makes no part of the baby: it burrows into the wall of the uterus and becomes the placenta, and it secretes hCG.',
      description: 'The outer layer of the blastocyst: flat cells joined by tight junctions, which pump fluid inward to make the cavity. It forms no part of the embryo itself: it implants into the uterine lining (about day 6 to 7) and becomes the chorion and the fetal part of the placenta. It makes hCG, which rescues the corpus luteum so that progesterone keeps the lining in place.' },
    { id: 'micro-em-icm', name: 'Inner cell mass', kind: 'becomes the embryo', cls: 'organ', color: [0.8, 0.45, 0.25], geometry: fin(weld(icm)), label: at(ic0.clone().add(V(8, 12, 14))),
      clue: 'A clump of cells at one side of the cavity, from which the whole body will form. Its cells can become any tissue of the body but not placenta: pluripotent. Embryonic stem cells come from it.',
      description: 'The cluster of cells inside the blastocyst that becomes the embryo. Its cells are pluripotent: any tissue of the body, but not placenta. Embryonic stem cells are taken from it. In the second and third weeks it flattens into a disc and, in gastrulation, forms three germ layers: ectoderm (nervous system, epidermis), mesoderm (muscle, bone, blood, heart, kidneys, gonads) and endoderm (the lining of the gut and airways, liver, pancreas).' },
    { id: 'micro-em-zona', name: 'Zona pellucida', kind: `${um(E.ZONA)}, then stretched thin`, cls: 'organ', color: [0.42, 0.58, 0.62], geometry: fin(merge(zona)), open: true, label: at(C[3].clone().add(V(-(R0 + E.ZONA) * 0.72, (R0 + E.ZONA) * 0.62, (R0 + E.ZONA) * 0.25))),
      clue: 'The coat the egg was ovulated in. It holds the dividing cells together and keeps the embryo from sticking to the wall of the tube; the embryo must hatch from it to implant.',
      description: 'The glycoprotein coat of the egg. After fertilization it blocks further sperm, holds the blastomeres together, and stops the embryo implanting in the tube. As the blastocyst swells it thins, and the embryo hatches out of it in the uterus, just before implantation. Implantation in the tube instead is an ectopic pregnancy.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. Six stages at the same scale, left to right, top row then bottom: zygote, 2 cells, 4 cells, 8 cells, morula, blastocyst. The egg is ${E.ZYGOTE} µm across; the expanded blastocyst ${E.BLASTOCYST} µm.`,
    'The space inside the blastocyst is its fluid-filled cavity (the blastocoel). Each coat is cut open so that the cells can be seen.',
    `Simplified: cells are balls; the blastocyst is drawn with ${E.CELLS[0] + E.CELLS[1]} cells, as on day 5.`,
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'embryo', title: 'The first week: egg to blastocyst', view: [0.2, 0.15, 1], study: ['reproductive'], build: embryo,
  names: ["Zygote", "Pronuclei", "Polar bodies", "Cleavage: 2, 4 and 8 cells", "Morula", "Trophoblast", "Inner cell mass", "Zona pellucida"],
  of: () => false,
  blurb: 'Six stages at one scale: the fertilized egg, cleavage to 2, 4 and 8 cells, the morula, and the blastocyst with its trophoblast and inner cell mass.',
};
