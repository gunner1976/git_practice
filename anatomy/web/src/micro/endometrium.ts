import * as THREE from 'three';
import { rng, merge, V, tube, box, type MicroPart, type MicroScene, type Motion, type Track, type Vec3, through } from './kit.ts';

/**
 * The lining of the uterus, before and after ovulation. In millimetres, then enlarged by one factor. "reference":
 * the usual value of histology and ultrasound texts (see MEASUREMENTS.md for which were checked against a source).
 */
const D = {
  /** metres of the scene per millimetre: 45 times life size */
  U: 0.045,
  /** the functional layer: late in the first half of the cycle, and late in the second. measured: Functional layer occupies the upper two thirds of the entire thickness; ultrasound (both walls) 9.2 mm late follicular, 10.4 +/- 0.3 mm at ovulation; 7 to 14 mm favourable range later (GLOWM, The Endometrial Cycle; Baerwald & Pierson 2004, Ultrasound Obstet Gynecol 24:453 (PMC2891966); https://www.glowm.com/section-view/heading/The-Endometrial-Cycle/item/292). Secretory 7-14 mm (Wikipedia Endometrium, last-resort source; Radiopaedia snippet 7-16 mm) gives 2.3-5.3 mm (model 5.5, at the top end) */
  FUNCTIONAL: [3, 5.5] as [number, number],
  /** the basal layer, which is not shed. measured: 0.5 mm; 0.5-1 mm; 1 mm; 1-2 mm (different authors) (Cousins et al. 2021, Front Cell Dev Biol (0.5 mm, citing McLennan & Rydell 1965); Vet Med Sci, PMC9297784 (0.5-1 mm); J Clin Med 2022, PMC9316454 (1 mm, Setoguchi 1979); review PMC7364758 (1-2 mm); https://pmc.ncbi.nlm.nih.gov/articles/PMC8063057/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC9297784/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC9316454/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC7364758/) */
  BASAL: 1,
  /** a gland, across: straight and narrow, then wide and coiled. measured: Diameter of glands 126.5 +/- 17.6 um in control cycles, biopsy on day 6 after ovulation (Sirayapiwat et al. 2007, J Assist Reprod Genet 24:579 (PMC3455003); https://pmc.ncbi.nlm.nih.gov/articles/PMC3455003/) */
  GLAND: [0.06, 0.13] as [number, number],
  /** a spiral artery. measured: mean 0.023 mm in the late secretory phase, in three women, the only direct measurement found; the 0.2 mm often quoted is for pregnancy (Huang, Chen and Chen 1996, Zhonghua Fu Chan Ke Za Zhi 31:523, abstract; https://pubmed.ncbi.nlm.nih.gov/9275437/) */
  ARTERY: 0.025,
  /** depth of muscle drawn; the muscle coat is 12-15 mm thick in all */
  MUSCLE: 2.2,
};

function endometrium() {
  const { U } = D, rand = rng(113), Z = 1.1, W = 3.6;
  const func: THREE.BufferGeometry[] = [], basal: THREE.BufferGeometry[] = [], myo: THREE.BufferGeometry[] = [], glands: THREE.BufferGeometry[] = [], art: THREE.BufferGeometry[] = [], surf: THREE.BufferGeometry[] = [];
  const pts: Record<string, THREE.Vector3> = {};
  const block = (x0: number, phase: 0 | 1) => {
    const f = D.FUNCTIONAL[phase], top = D.BASAL + f, zf = Z + 0.02;
    func.push(box(x0, D.BASAL, -Z, x0 + W, top, Z)); basal.push(box(x0, 0, -Z, x0 + W, D.BASAL, Z)); surf.push(box(x0, top, -Z, x0 + W, top + 0.05, Z));
    for (let k = 0; k < 9; k++) myo.push(new THREE.CylinderGeometry(0.16, 0.16, W, 8).rotateZ(Math.PI / 2).translate(x0 + W / 2, -0.2 - (k % 3) * 0.7 - 0.2 * (k % 2), -Z + 0.25 + Math.floor(k / 3) * 0.8 + (k % 3) * 0.1));
    for (let k = 0; k < 6; k++) myo.push(new THREE.CylinderGeometry(0.16, 0.16, 2 * Z, 8).rotateX(Math.PI / 2).translate(x0 + 0.3 + k * 0.6, -0.55 - (k % 2) * 0.7, 0));
    for (let i = 0; i < 4; i++) {                                           // glands on the cut face: straight, then coiled and wide
      const x = x0 + 0.5 + i * 0.85, p: THREE.Vector3[] = [], n = phase ? 40 : 10;
      for (let j = 0; j <= n; j++) { const t = j / n, y = 0.25 + t * (top - 0.25); p.push(V(x + (phase ? Math.sin(t * 26) * 0.2 * Math.min(1, t * 3) : Math.sin(t * 3 + i) * 0.04), y, zf + (phase ? Math.cos(t * 26) * 0.06 : 0))); }
      glands.push(tube(p, D.GLAND[phase] / 2, 6, phase ? 2 : 4)); if (i === 1) pts['gland' + phase] = p[Math.floor(n * 0.6)].clone().add(V(0, 0, D.GLAND[phase] / 2));
    }
    for (let i = 0; i < 3; i++) {                                           // spiral arteries: short, then long and tightly coiled
      const x = x0 + 0.92 + i * 0.85, reach = phase ? top - 0.4 : D.BASAL + f * 0.45, p: THREE.Vector3[] = [], n = phase ? 60 : 24;
      for (let j = 0; j <= n; j++) { const t = j / n, y = -0.3 + t * (reach + 0.3), c = y > D.BASAL * 0.8 ? 1 : 0.15; p.push(V(x + Math.sin(t * (phase ? 60 : 22)) * 0.1 * c, y, zf + 0.12 + Math.cos(t * (phase ? 60 : 22)) * 0.07 * c)); }
      art.push(tube(p, D.ARTERY / 2, 5, 2)); if (i === 1) pts['art' + phase] = p[Math.floor(n * 0.7)].clone().add(V(0, 0, D.ARTERY / 2));
    }
    pts['func' + phase] = V(x0 + 0.15, D.BASAL + f * 0.75, Z); pts['basal' + phase] = V(x0 + 0.15, D.BASAL * 0.5, Z); pts['myo' + phase] = V(x0 + W * 0.5, -0.4, Z - 0.5); pts['surf' + phase] = V(x0 + W * 0.7, top + 0.05, Z);
    void rand;
  };
  block(-W - 0.4, 0); block(0.4, 1);

  const mid = (D.BASAL + D.FUNCTIONAL[1] - D.MUSCLE) / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, v.z * U);
  const mm = (v: number) => `${v} mm`;
  const parts: MicroPart[] = [
    { id: 'micro-en-func', name: 'Functional layer', kind: `${mm(D.FUNCTIONAL[0])}, then ${mm(D.FUNCTIONAL[1])}`, cls: 'organ', color: [0.72, 0.4, 0.4], geometry: fin(merge(func)), label: at(pts.func1),
      clue: 'The upper, thicker part of the lining of the uterus. It is built up afresh in each cycle, made ready for an embryo, and shed as the menstrual flow if none arrives.',
      description: 'The part of the endometrium that changes through the cycle. After a period, estrogen from the growing follicle rebuilds it (the proliferative phase: left). After ovulation, progesterone from the corpus luteum makes it thick, soft and secretory, ready for implantation (the secretory phase: right). If no embryo implants, the corpus luteum fails, progesterone falls, the spiral arteries clamp shut and the layer dies and is shed: menstruation. If one does, hCG keeps the corpus luteum, and the lining becomes the decidua.' },
    { id: 'micro-en-basal', name: 'Basal layer', kind: `${mm(D.BASAL)} · not shed`, cls: 'organ', color: [0.55, 0.3, 0.35], geometry: fin(merge(basal)), label: at(pts.basal0),
      clue: 'The deep part of the lining, against the muscle. It stays behind at each period, and the next lining grows back from it.',
      description: 'The deep layer, which is kept at menstruation. It has its own straight arteries, which do not respond to the hormones, and holds the bases of the glands, from which the functional layer is regrown.' },
    { id: 'micro-en-gland', name: 'Uterine glands', kind: `${mm(D.GLAND[0])} straight, then ${mm(D.GLAND[1])} coiled`, cls: 'organ', color: [0.8, 0.65, 0.3], geometry: fin(merge(glands)), label: at(pts.gland1),
      clue: 'Tubes running from the surface to the base of the lining. Straight and narrow while estrogen acts alone; wide, coiled and full of glycogen-rich secretion under progesterone.',
      description: 'Simple tubular glands. In the proliferative phase they are straight and narrow; in the secretory phase they widen, coil like a corkscrew and secrete a glycogen-rich fluid that would feed an embryo before it implants.' },
    { id: 'micro-en-artery', name: 'Spiral arteries', kind: `${mm(D.ARTERY)} across`, cls: 'artery', color: [0.8, 0.12, 0.1], geometry: fin(merge(art)), label: at(pts.art1),
      clue: 'Coiled vessels that grow up through the lining as it thickens. When progesterone is withdrawn they go into spasm, and the tissue they fed dies and is shed.',
      description: 'The arteries of the functional layer, which lengthen and coil as it grows. When progesterone falls at the end of a cycle without pregnancy, they constrict: the layer is starved, breaks down and bleeds. In pregnancy they are the arteries that are opened out to supply the placenta.' },
    { id: 'micro-en-surface', name: 'Surface epithelium', kind: 'one layer of cells', cls: 'organ', color: [0.45, 0.55, 0.65], geometry: fin(merge(surf)), label: at(pts.surf1),
      clue: 'The single layer of cells facing the cavity of the uterus. A blastocyst must attach to it and pass through it to implant.',
      description: 'A simple columnar epithelium lining the cavity, continuous with the glands. The blastocyst attaches to it about six to seven days after fertilization, during the few days in the secretory phase when it is receptive.' },
    { id: 'micro-en-myo', name: 'Myometrium', kind: `smooth muscle · ${mm(D.MUSCLE)} of it drawn`, cls: 'muscle', color: [0.6, 0.22, 0.2], geometry: fin(merge(myo)), label: at(pts.myo1),
      clue: 'The thick smooth muscle of the wall of the uterus. Oxytocin makes it contract in labour, in a loop that feeds on itself.',
      description: 'The muscle coat of the uterus: interwoven bundles of smooth muscle, 12 to 15 mm thick. In pregnancy its cells enlarge enormously and progesterone keeps them quiet. In labour, stretch of the cervix releases oxytocin, which makes the muscle contract, which stretches the cervix further: positive feedback. Prostaglandins act on it too (and cause menstrual cramps).' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size in every direction. Left: late in the proliferative phase (about day 12), functional layer ${D.FUNCTIONAL[0]} mm. Right: late in the secretory phase (about day 24), ${D.FUNCTIONAL[1]} mm. The cavity of the uterus is at the top.`,
    'The cycle: menstruation (days 1 to 5), proliferative phase (estrogen; the follicular phase of the ovary), ovulation (about day 14, after the LH surge), secretory phase (progesterone; the luteal phase).',
    'Simplified: the glands and arteries are drawn on the cut face; the connective tissue (stroma) is a plain block, and only the inner part of the muscle is drawn.',
  ];
  return { parts, facts };
}

/**
 * The lining of the uterus through one cycle, as motion. The thickness of the layer that is shed follows the two
 * measured thicknesses of the scene and the textbook days; the curve between them is drawn. Labelled 'schematic'.
 */
const CYCLE = {
  /** the days of the cycle: its length, the last day of bleeding, the day of ovulation. quoted: "the average length of a menstrual cycle is 28 days", "typically from 21 to 32 days"; the menses phase "averages approximately five days" and "can last from 2 to 7 days"; "In a typical 28-day menstrual cycle, ovulation occurs on day 14" (OpenStax Anatomy and Physiology 2e, section 27.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/27-2-anatomy-and-physiology-of-the-ovarian-reproductive-system) */
  DAYS: 28, MENSES: 5, OVULATION: 14,
  /** how long the corpus luteum lasts without a pregnancy, days. quoted: "approximately 10 to 12 days" (same section) */
  LUTEUM: [10, 12] as [number, number],
  /** how much of the functional layer is drawn left at the end of bleeding, as a share of its thickness late in the first half, and the day by which it is drawn fully thick again in the second half. Drawn: the sources say only that this layer is shed and regrows */
  LEFT_DRAWN: 0.1, FULL_DAY_DRAWN: 22,
};
function cycle(): Motion {
  const W = 3.6, [f0, f1] = D.FUNCTIONAL, day = (d: number) => d / CYCLE.DAYS, low = CYCLE.LEFT_DRAWN * f0;
  /** the thickness of the functional layer through the cycle, mm: through the two measured thicknesses, the rest drawn */
  const marks: [number, number][] = [[0, f1], [day(CYCLE.MENSES), low], [day(CYCLE.OVULATION), f0], [day(CYCLE.FULL_DAY_DRAWN), f1], [1, f1]];
  const thick = through(marks, 113);
  // each block: its functional layer, glands, arteries and surface, squeezed toward the basal layer. The left block (drawn at 3 mm) follows the cycle to ovulation and waits there; the right block follows all of it
  const block = (x0: number, f: number, top: number): Track[] => {
    const s = (mm: number) => Math.min(1, mm / f), ks = marks.map(([at, mm]) => ({ at, mm: Math.min(mm, f) }));
    const squeeze = (part: string, lo: number, hi: number): Track => ({ kind: 'keys', part, within: [[x0 - 0.05, lo, -1.6], [x0 + W + 0.05, hi, 1.7]], pivot: [x0 + W / 2, D.BASAL, 0], keys: ks.map(({ at, mm }) => ({ at, scale: [1, s(mm), 1] as Vec3 })) });
    return [
      squeeze('Functional layer', D.BASAL - 0.03, top + 0.2), squeeze('Uterine glands', D.BASAL, top + 0.3), squeeze('Spiral arteries', D.BASAL, top + 0.3),
      { kind: 'keys', part: 'Surface epithelium', within: [[x0 - 0.05, top - 0.1, -1.6], [x0 + W + 0.05, top + 0.2, 1.7]], keys: ks.map(({ at, mm }) => ({ at, pos: [0, -(1 - s(mm)) * f, 0] as Vec3 })) },
    ];
  };
  const blood: Vec3 = [0.75, 0.05, 0.05];
  const shed: Vec3[][] = [];
  for (let k = 0; k < 5; k++) { shed.push([[0.7 + k * 0.7, D.BASAL + 2.2, 1.2], [0.8 + k * 0.7, D.BASAL + f1 + 1.3, 1.25]]); shed.push([[-3.7 + k * 0.7, D.BASAL + 1.2, 1.2], [-3.6 + k * 0.7, D.BASAL + f0 + 1.3, 1.25]]); }
  const [l0, l1] = CYCLE.LUTEUM, mid = (D.BASAL + D.FUNCTIONAL[1] - D.MUSCLE) / 2;
  return {
    kind: 'schematic', seconds: CYCLE.DAYS * 86400, shown: CYCLE.DAYS, loop: true, span: 'One menstrual cycle',
    units: { per: D.U, origin: [0, 1.2 - mid * D.U, 0] },
    note: `The two blocks of this scene are one lining at two moments; here each is squeezed and let grow to show the days between. The thickness of the layer that is shed passes through the two thicknesses of the scene (worked out from ultrasound of the whole lining, not measured as such; the second set at the top of its range) (${f0} mm late in the first half, ${f1} mm late in the second) on the textbook days (OpenStax); the curve between them, and what is left after bleeding, are drawn. The left block shows the lining up to ovulation and then waits; the right block follows the whole cycle, so in its first half its glands are drawn coiled when they would be straight.`,
    scale: 'One second for each day. A cycle of 28 days is the average; 21 to 32 is usual.',
    phases: [
      { at: 0, name: `Menstruation (days 1 to ${CYCLE.MENSES})`,
        text: 'Day 1 is the first day of bleeding. With no pregnancy the corpus luteum has failed and progesterone and estrogen have fallen. The spiral arteries clamp shut, the functional layer dies for want of blood and is shed with the blood from the broken vessels. The basal layer, fed by its own straight arteries, stays.' },
      { at: day(CYCLE.MENSES), name: `Proliferative phase (to day ${CYCLE.OVULATION})`, look: ['Functional layer', 'Uterine glands'],
        text: `Estrogen from the growing follicles of the ovary rebuilds the functional layer from the basal layer: the surface is covered again, the glands grow long and straight, and the spiral arteries grow up into the new tissue. By ovulation the layer is about ${f0} mm thick. This is the follicular phase of the ovary.` },
      { at: day(CYCLE.OVULATION), name: `Ovulation (day ${CYCLE.OVULATION})`,
        text: 'A surge of LH releases the oocyte, and the emptied follicle becomes the corpus luteum. From here the ovary\'s main hormone is progesterone. The first half of the cycle varies in length from woman to woman; the second half is nearly constant.' },
      { at: day(CYCLE.OVULATION + 1.5), name: 'Secretory phase', look: ['Uterine glands', 'Spiral arteries'],
        text: `Progesterone from the corpus luteum stops the lining dividing and makes it secrete: the glands widen, coil and fill with a fluid rich in glycogen, and the spiral arteries lengthen and coil. The layer reaches about ${f1} mm, ready for a blastocyst to implant about a week after ovulation. This is the luteal phase of the ovary.` },
      { at: day(CYCLE.DAYS - 3), name: 'The corpus luteum fails', look: ['Spiral arteries', 'Functional layer'],
        text: `Without hCG from an embryo the corpus luteum lasts only about ${l0} to ${l1} days. As it degenerates, progesterone falls, the spiral arteries begin to constrict, and the cycle starts again. If an embryo has implanted, its hCG keeps the corpus luteum, and so the lining, alive.` },
    ],
    tracks: [
      ...block(-W - 0.4, f0, D.BASAL + f0), ...block(0.4, f1, D.BASAL + f1),
      { kind: 'keys', part: 'Functional layer', keys: [{ at: 0, color: blood, tint: 0.45 }, { at: day(CYCLE.MENSES) * 0.8, color: blood, tint: 0.45 }, { at: day(CYCLE.MENSES + 2), color: blood, tint: 0 }, { at: day(CYCLE.DAYS - 2), color: blood, tint: 0 }, { at: 1, color: blood, tint: 0.45 }] },
      { kind: 'keys', part: 'Spiral arteries', keys: [{ at: 0, color: [0.3, 0.02, 0.05], tint: 0.7 }, { at: day(CYCLE.MENSES), color: [0.3, 0.02, 0.05], tint: 0 }, { at: day(CYCLE.DAYS - 3), color: [0.3, 0.02, 0.05], tint: 0 }, { at: 1, color: [0.3, 0.02, 0.05], tint: 0.7 }] },
      { kind: 'flow', name: 'Blood and shed lining (drawn)', paths: shed, count: 60, radius: 0.07, colors: [[0.8, 0.05, 0.05]], spread: 0.25, emit: [0.005, day(CYCLE.MENSES) * 0.85], life: 0.05 },
      { kind: 'trace', title: 'Functional layer', x: { label: 'Day of the cycle', unit: '', min: 0, max: CYCLE.DAYS }, y: { label: 'thickness', unit: 'mm', min: 0, max: 6 },
        series: [{ name: 'thickness', color: '#e58a8a', values: thick }], times: [{ x: CYCLE.MENSES, label: 'bleeding ends' }, { x: CYCLE.OVULATION, label: 'ovulation' }] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'endometrium', title: 'Uterus lining through the cycle', view: [0.2, 0.15, 1], study: ['reproductive'], organ: ['Uterus and ovaries'], build: endometrium, motion: cycle(),
  names: ["Functional layer", "Basal layer", "Uterine glands", "Spiral arteries", "Surface epithelium", "Myometrium"],
  of: (o) => /^uterus|endometri|myometri/i.test(o.name),
  blurb: 'The lining of the uterus twice over: rebuilt under estrogen before ovulation, and thick and secretory under progesterone after it, with its glands and spiral arteries.',
};
