import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { blob, rng, merge, V, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * Follicles of the thyroid gland. In micrometres, then enlarged by one factor. "reference": the usual value of
 * histology texts (see the README for which were checked against a source).
 */
const H = {
  /** metres of the scene per micrometre: 700 times life size */
  U: 7e-4,
  /** follicles, across: smallest and largest drawn. measured: 0.05 to 0.5 mm in diameter (Anatomy Atlases, Atlas of Microscopic Anatomy, Plate 15.285 Thyroid Gland (human, H and E); https://www.anatomyatlases.org/MicroscopicAnatomy/Section15/Plate15285.shtml). Pathology Outlines gives the same 50-500 microns (snippet); a Charles University text gives a narrower 50-200 um */
  FOLLICLE: [140, 250] as [number, number],
  /** a follicular cell. measured: height 6.4 um (sd 1.1) in normal human thyroid, 9.6 um in the overactive gland of Graves' disease; one textbook overview gives about 15 um (Takamatsu et al. 1992, J Clin Endocrinol Metab 75:1145, abstract; https://pubmed.ncbi.nlm.nih.gov/1400885/) */
  CELL: 7,
  /** a parafollicular (C) cell. measured: described as two or three times larger than the follicular cells, and up to 40 um; a statement of relative size, no mean was found (Borda et al., The C-cells: current concepts, Rom J Morphol Embryol 45:53; https://rjme.ro/RJME/resources/files/53_61_BordaAngela%20C%20cells.pdf) */
  C_CELL: 18,
  /** capillary. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
};

function thyroid() {
  const { U } = H, rand = rng(19), eye = V(0.3, 0.2, 1).normalize();
  const F: [number, number, number, number][] = [[0, 0, 0, 125], [-215, 45, -20, 95], [222, 60, -30, 100], [-85, -200, 10, 85], [128, -180, 0, 90], [-155, 215, -40, 80], [60, 210, -20, 90], [-275, -125, -30, 70], [300, -110, -20, 75]];
  const cell = (r: number) => { const g = new THREE.IcosahedronGeometry(r, 0); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; };
  const fib = (n: number, k: number) => { const y = 1 - (2 * (k + 0.5)) / n, r = Math.sqrt(1 - y * y), a = k * 2.399963; return V(Math.cos(a) * r, y, Math.sin(a) * r); };
  const weld = (l: THREE.BufferGeometry[]) => { const g = mergeVertices(merge(l)); g.computeVertexNormals(); return g; };
  const fc = cell(H.CELL / 2), foll: THREE.BufferGeometry[] = [], coll: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [];
  F.forEach(([x, y, z, r], i) => {
    const rr = r - H.CELL / 2, n = Math.round((4 * Math.PI * rr * rr) / (H.CELL * H.CELL * 0.92));
    for (let k = 0; k < n; k++) { const d = fib(n, k); if ((i === 0 || i === 4) && d.dot(eye) > 0.3) continue; foll.push(fc.clone().translate(x + d.x * rr, y + d.y * rr, z + d.z * rr)); }
    coll.push(blob(r - H.CELL - 1, r - H.CELL - 1, r - H.CELL - 1, x, y, z, 24));
    for (let k = 0; k < 2; k++) { if ((i === 0 || i === 4) && k === 0) continue; caps.push(new THREE.TorusGeometry(r + H.CAP / 2 + 1, H.CAP / 2, 6, 40).rotateX(rand() * 3).rotateY(rand() * 3).translate(x, y, z)); }
  });
  const cc = cell(H.C_CELL / 2), cs: THREE.BufferGeometry[] = []; let cAt = V(0, 0, -999);
  for (let k = 0, n = 0; k < 4000 && n < 9; k++) {
    const p = V((rand() - 0.5) * 520, (rand() - 0.5) * 420, 20 + rand() * 70), gap = Math.min(...F.map(([x, y, z, r]) => p.distanceTo(V(x, y, z)) - r));
    if (gap < H.C_CELL / 2 + 6 || gap > 24) continue;
    n++; cs.push(cc.clone().translate(p.x, p.y, p.z), cc.clone().translate(p.x + 13, p.y + 9, p.z - 6)); if (p.z > cAt.z) cAt = p;
  }
  const P = V(300, -310, -40), PR = 110, pc = cell(5.5), para: THREE.BufferGeometry[] = [];
  { const n = Math.round((4 * Math.PI * PR * PR) / (11 * 11 * 0.92)); for (let k = 0; k < n; k++) { const d = fib(n, k); para.push(pc.clone().translate(P.x + d.x * PR, P.y + d.y * PR, P.z + d.z * PR)); } }
  const paraG = merge([weld(para), blob(PR - 4, PR - 4, PR - 4, P.x, P.y, P.z, 24)]);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, 40, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, (v.y + 40) * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-th-cells', name: 'Follicular cells', kind: `one layer · ${um(H.CELL)}`, cls: 'organ', color: [0.6, 0.3, 0.5], geometry: fin(weld(foll)), label: at(V(F[1][0], F[1][1], F[1][2] + F[1][3])),
      clue: 'A single layer of cells forming the wall of each hollow ball. They trap iodide from the blood and make the hormones that set the metabolic rate.',
      description: 'A single layer of cells walling each follicle. They pump iodide in from the blood (the sodium-iodide symporter, NIS, at their outer face; pendrin lets it out at the inner face), secrete the protein thyroglobulin into the middle, attach iodine to its tyrosines there, and later take it back up and cut off the finished hormones: T4 (thyroxine, four iodines) and T3 (three, the more active; most is made from T4 in the tissues). These raise the basal metabolic rate and are needed for growth and for the developing brain. They are lipid-soluble but enter cells by transporters (such as MCT8), and, like steroids, act on receptors inside the cell, in the nucleus. Driven by TSH from the anterior pituitary; T3 and T4 feed back on it. The cells are tall when active, flat when idle.' },
    { id: 'micro-th-colloid', name: 'Colloid', kind: 'stored thyroglobulin', cls: 'organ', color: [0.8, 0.6, 0.3], geometry: fin(merge(coll)), label: at(V(F[0][0] + 10, F[0][1] + 5, F[0][2] + F[0][3] - H.CELL - 2)),
      clue: 'The gel that fills each hollow ball: a protein on which the hormone is built and stored, enough for two to three months. No other endocrine gland stores its product outside its cells.',
      description: 'The gel filling each follicle: thyroglobulin, with the hormone built into it. The thyroid is the only endocrine gland that stores its hormone outside its cells, and it holds two to three months\' supply. Without iodine in the diet the hormone cannot be made, TSH rises, and the gland enlarges: a goitre.' },
    { id: 'micro-th-c', name: 'Parafollicular (C) cells', kind: `${um(H.C_CELL)} · calcitonin`, cls: 'organ', color: [0.3, 0.5, 0.75], geometry: fin(weld(cs)), label: at(cAt.clone().add(V(0, 0, H.C_CELL / 2))),
      clue: 'Larger, paler cells in the gaps between the hollow balls, not touching the stored gel. Their hormone lowers blood calcium.',
      description: 'Cells lying between the follicles. They release calcitonin when blood calcium is high: it slows the osteoclasts, so less calcium leaves bone ("calcitonin tones down calcium"). In humans its effect is small beside that of parathyroid hormone.' },
    { id: 'micro-th-cap', name: 'Capillaries', kind: `${um(H.CAP)} across`, cls: 'artery', color: [0.7, 0.14, 0.12], geometry: fin(merge(caps)), label: at(V(F[2][0], F[2][1] + F[2][3] * 0.6, F[2][2] + F[2][3] * 0.8 + H.CAP)),
      clue: 'A basket of them wraps every hollow ball: like all endocrine glands, this one has no duct and secretes straight into the blood.',
      description: 'Each follicle is wrapped in a basket of leaky (fenestrated) capillaries: the gland has one of the richest blood supplies in the body. Hormones leave into them; endocrine glands have no ducts. Drawn as two hoops round each follicle.' },
    { id: 'micro-th-para', name: 'Parathyroid gland (edge)', kind: 'chief cells · PTH', cls: 'organ', color: [0.4, 0.55, 0.35], geometry: fin(paraG), label: at(P.clone().add(V(-PR * 0.6, PR * 0.6, PR * 0.5))),
      clue: 'A separate small organ on the back of the thyroid, of small tightly packed cells. Its hormone raises blood calcium, and life is not possible without it.',
      description: 'Four small glands lie on the back of the thyroid. Their chief cells sense blood calcium directly and release parathyroid hormone (PTH) when it falls. PTH raises it: bone is resorbed (osteoclasts, indirectly), the kidney reabsorbs more calcium and excretes phosphate, and the kidney activates vitamin D, which increases absorption from the gut. Only an edge is drawn, as a ball: the gland is 3 to 6 mm across, far larger than this view.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. Nine follicles, ${H.FOLLICLE[0]} to ${H.FOLLICLE[1]} µm across, two of them opened; a follicular cell is ${H.CELL} µm.`,
    'Not to scale: the piece of parathyroid gland stands for the edge of a gland 3 to 6 mm across.',
    'Simplified: the cells are drawn as small balls; the connective tissue between the follicles is not drawn.',
  ];
  return { parts, facts };
}

/**
 * Making, storing and releasing thyroid hormone, as motion: a diagram of the order of events at one follicle. The
 * amounts made in a day are from a source; the timing of the steps is a drawing choice. Labelled 'schematic'.
 */
const HORMONE = {
  /** how much T3 the body turns over in a day (ug), how its production compares with that of T4, and the half-life of T3 in the blood (days). measured: T3 production rate 27.6 ug a day; ratio of T3 to T4 production 0.31; half-life of T3 1.0 days; normal subjects, by labelled hormone (Nicoloff, Low, Dussault and Fisher 1972, J Clin Invest 51:473; abstract read at Europe PMC; https://pmc.ncbi.nlm.nih.gov/articles/PMC302152/) */
  T3_UG_DAY: 27.6, T3_TO_T4: 0.31, T3_HALF_LIFE_DAYS: 1.0,
  /** how much of the hormone in the blood is bound to carrier proteins. quoted: "less than one percent of the circulating T3 and T4 remains unbound" (OpenStax Anatomy and Physiology 2e, section 17.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/17-4-the-thyroid-gland) */
  BOUND_PERCENT: 99,
  /** how long one round plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 20,
  /** sodium ions carried in with each iodide by the sodium-iodide symporter (NIS). measured: NIS "transports two sodium cations (Na+) for each iodide anion (I−) into the cell", in "the basolateral membrane of thyroid follicular cells"; perchlorate, pertechnetate and thiocyanate "affect iodide capture by competitive inhibition" (Wikipedia, Sodium/iodide cotransporter, opened, CC BY-SA; https://en.wikipedia.org/wiki/Sodium/iodide_cotransporter). Pendrin "extrudes the I− across the cell's apical membrane into the thyroid colloid" (Wikipedia, Pendrin, opened). The thionamides "inhibit the enzyme thyroid peroxidase"; propylthiouracil also blocks the conversion of T4 to T3 (Wikipedia, Thionamide, opened) */
  NA_PER_IODIDE: 2,
};
function makingHormone(): Motion {
  const r0 = 125, eye = V(0.3, 0.2, 1).normalize(), u = new THREE.Vector3().crossVectors(eye, V(0, 1, 0)).normalize(), v = new THREE.Vector3().crossVectors(eye, u);
  /** a point at distance r from the middle of the large opened follicle, just behind the rim of its opening, at angle a round the rim */
  const P = (a: number, r: number): Vec3 => { const d = eye.clone().multiplyScalar(0.2).addScaledVector(u, Math.cos(a) * 0.98).addScaledVector(v, Math.sin(a) * 0.98).normalize(); return [d.x * r, d.y * r, d.z * r]; };
  const round = (n: number, f: (a: number) => Vec3[]) => Array.from({ length: n }, (_, k) => f((k / n) * Math.PI * 2 + 0.2));
  const wall = r0 - H.CELL / 2;
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.7, glow = 0.5): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const t4 = Math.round(HORMONE.T3_UG_DAY / HORMONE.T3_TO_T4);
  const one: [Vec3, Vec3] = [[-150, -150, -80], [150, 150, 150]];
  return {
    kind: 'schematic', seconds: 86400, shown: HORMONE.SHOWN_DRAWN, loop: true, span: 'A day\'s hormone', uneven: true,
    units: { per: H.U, origin: [0, 1.2 + 40 * H.U, 0] },
    note: 'A diagram of the order of events in making thyroid hormone, drawn at the rim of the large opened follicle of this scene. The dots are iodide, thyroglobulin and hormone, drawn thousands of times too large and not tracked. The daily amounts are from measurements with labelled hormone in normal people (Nicoloff and others 1972).',
    scale: `Not to scale in time: the steps do not follow one another within a day. The gland works from a store: colloid made earlier is what is taken back in today. What a day amounts to: about ${Math.round(HORMONE.T3_UG_DAY)} µg of T3 is turned over and about ${t4} µg of T4 made (our arithmetic from the measured ratio, ${HORMONE.T3_TO_T4}).`,
    phases: [
      { at: 0, name: 'Iodide is trapped', frame: one,
        text: `The follicular cells pump iodide (I⁻) in from the blood at their outer (basolateral) face, against its gradient, by the sodium-iodide symporter (NIS), which carries ${HORMONE.NA_PER_IODIDE} Na⁺ in with each I⁻: secondary active transport, driven by the Na⁺ gradient that the Na⁺/K⁺-ATPase keeps up. Perchlorate and thiocyanate compete with iodide for NIS and so block the trap; pertechnetate, also carried in by NIS, is used to image it. At the inner (apical) face pendrin, an exchanger of chloride for iodide, lets the iodide out into the colloid; its loss causes Pendred syndrome, goitre with deafness. No other tissue concentrates iodine nearly as much (the salivary glands, the stomach and the breast in lactation take up some by the same symporter, but only the thyroid builds it into hormone), which is why radioactive iodine can be used to image or destroy the thyroid.` },
      { at: 0.16, name: 'Thyroglobulin is secreted into the follicle', frame: one,
        text: 'The same cells make thyroglobulin, a large protein rich in tyrosine, and release it by exocytosis at their inner face into the closed space of the follicle. Iodide is passed through into the same space.' },
      { at: 0.32, name: 'Iodination and coupling', look: ['Colloid'],
        text: 'At the inner face of the cells thyroid peroxidase oxidises the iodide and fastens it to tyrosines of thyroglobulin, one or two iodines to each. It then couples pairs of them: two doubly iodinated tyrosines make T4 (thyroxine), one single and one double make T3. The hormone is still part of the protein. The antithyroid drugs (thionamides: propylthiouracil, methimazole, carbimazole) inhibit thyroid peroxidase, so no new hormone is made, though the store in the colloid lasts a while; propylthiouracil also blocks the conversion of T4 to T3 in the tissues.' },
      { at: 0.48, name: 'Stored as colloid', look: ['Colloid'],
        text: 'The iodinated thyroglobulin is the colloid. No other endocrine gland stores its hormone outside its cells, and in such quantity: the gland can go on releasing hormone for a long time after its supply of iodine stops.' },
      { at: 0.6, name: 'TSH: colloid is taken back in', frame: one,
        text: 'TSH from the anterior pituitary drives every step, and above all this one: the follicular cells take up droplets of colloid by endocytosis. Lysosomes fuse with the droplets and their enzymes cut T4 and T3 free of the thyroglobulin.' },
      { at: 0.76, name: 'Into the blood', look: ['Capillaries', 'Follicular cells'],
        text: `T4 and T3 leave through the outer face of the cell into the capillaries, where more than ${HORMONE.BOUND_PERCENT} percent travels bound to carrier proteins. Most of what is released is T4; the tissues turn it into T3, the active form (half-life in blood about ${HORMONE.T3_HALF_LIFE_DAYS.toFixed(0)} day). T3 and T4 hold back TSH and TRH: negative feedback. The C cells between the follicles are separate: they make calcitonin.` },
    ],
    tracks: [
      { kind: 'flow', name: 'Iodide (drawn far too large)', paths: round(12, (a) => [P(a, r0 + 34), P(a, r0 + 6), P(a, wall - 8)]), count: 60, radius: 2.4, colors: [[0.7, 0.45, 1]], spread: 4, emit: [0.02, 0.2], life: 0.12 },
      { kind: 'keys', part: 'Follicular cells', glow: 0.2, keys: [{ at: 0.04, color: [1, 0.75, 0.35], tint: 0 }, { at: 0.12, color: [1, 0.75, 0.35], tint: 0.35 }, { at: 0.3, color: [1, 0.75, 0.35], tint: 0.35 }, { at: 0.4, color: [1, 0.75, 0.35], tint: 0 }, { at: 0.6, color: [0.62, 0.45, 0.9], tint: 0 }, { at: 0.68, color: [0.62, 0.45, 0.9], tint: 0.35 }, { at: 0.8, color: [0.62, 0.45, 0.9], tint: 0.35 }, { at: 0.9, color: [0.62, 0.45, 0.9], tint: 0 }] },
      { kind: 'flow', name: 'Thyroglobulin (drawn far too large)', paths: round(12, (a) => [P(a + 0.25, wall), P(a + 0.25, wall - 22), P(a + 0.25, wall - 34)]), count: 50, radius: 3.2, colors: [[1, 0.8, 0.3]], spread: 4, emit: [0.17, 0.32], life: 0.1, hold: 0.44 },
      lit('Colloid', [0.62, 0.35, 0.9], 0.32, 0.44, 0.6, 0.74, 0.4, 0.25),
      { kind: 'flow', name: 'Colloid taken back in (drawn)', paths: round(12, (a) => [P(a + 0.1, wall - 26), P(a + 0.1, wall)]), count: 40, radius: 3.2, colors: [[0.62, 0.35, 0.9]], spread: 3, emit: [0.6, 0.72], life: 0.08 },
      { kind: 'flow', name: 'T3 and T4 (drawn far too large)', paths: round(12, (a) => [P(a + 0.1, wall), P(a + 0.1, r0 + 14), P(a + 0.1, r0 + 60)]), count: 60, radius: 2.4, colors: [[0.3, 0.9, 1]], spread: 4, emit: [0.72, 0.9], life: 0.1 },
      lit('Capillaries', [0.3, 0.9, 1], 0.78, 0.84, 0.94, 1, 0.5, 0.5),
    ],
  };
}

export const scene: MicroScene = {
  key: 'thyroid', title: 'Thyroid follicles', view: [0.3, 0.2, 1], study: ['endocrine'], build: thyroid, motion: makingHormone(),
  names: ["Follicular cells", "Colloid", "Parafollicular (C) cells", "Capillaries", "Parathyroid gland (edge)"],
  of: (o) => /thyroid/i.test(o.name) && !/cartilage|ligament|membrane/i.test(o.name),
  blurb: 'Follicles of the thyroid: a wall of hormone-making cells round a store of colloid, with C cells between them and the edge of a parathyroid gland.',
};
