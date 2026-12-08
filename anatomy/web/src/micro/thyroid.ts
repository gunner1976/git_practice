import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { blob, rng, merge, V, type MicroPart, type MicroScene } from './kit.ts';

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
      description: 'A single layer of cells walling each follicle. They pump iodide in from the blood, secrete the protein thyroglobulin into the middle, attach iodine to its tyrosines there, and later take it back up and cut off the finished hormones: T4 (thyroxine, four iodines) and T3 (three, the more active; most is made from T4 in the tissues). These raise the basal metabolic rate and are needed for growth and for the developing brain. They are lipid-soluble and, like steroids, act on receptors inside the cell. Driven by TSH from the anterior pituitary; T3 and T4 feed back on it. The cells are tall when active, flat when idle.' },
    { id: 'micro-th-colloid', name: 'Colloid', kind: 'stored thyroglobulin', cls: 'organ', color: [0.8, 0.6, 0.3], geometry: fin(merge(coll)), label: at(V(F[0][0] + 10, F[0][1] + 5, F[0][2] + F[0][3] - H.CELL - 2)),
      clue: 'The gel that fills each hollow ball: a protein on which the hormone is built and stored, enough for weeks. No other endocrine gland stores its product outside its cells.',
      description: 'The gel filling each follicle: thyroglobulin, with the hormone built into it. The thyroid is the only endocrine gland that stores its hormone outside its cells, and it holds several weeks\' supply. Without iodine in the diet the hormone cannot be made, TSH rises, and the gland enlarges: a goitre.' },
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

export const scene: MicroScene = {
  key: 'thyroid', title: 'Thyroid follicles', view: [0.3, 0.2, 1], study: ['endocrine'], build: thyroid,
  names: ["Follicular cells", "Colloid", "Parafollicular (C) cells", "Capillaries", "Parathyroid gland (edge)"],
  of: (o) => /thyroid/i.test(o.name),
  blurb: 'Follicles of the thyroid: a wall of hormone-making cells round a store of colloid, with C cells between them and the edge of a parathyroid gland.',
};
