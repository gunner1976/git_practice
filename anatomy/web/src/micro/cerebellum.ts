import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, box, ico, weld, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The cortex of the cerebellum. In micrometres, then enlarged by one factor. "reference": the usual value of
 * neuroanatomy texts (see MEASUREMENTS.md for which were checked against a source).
 */
const C = {
  /** metres of the scene per micrometre: 500 times life size */
  U: 5e-4,
  /** the layers: molecular and granular. measured: molecular layer 322 +/- 32 um, granular layer 319 +/- 20 um (5 human cerebella, ex vivo) (Liu et al. 2021, Neuroimage (PMC8603939); https://pmc.ncbi.nlm.nih.gov/articles/PMC8603939/) */
  MOLECULAR: 340, GRANULAR: 300,
  /** Purkinje cell body: across and tall. measured: human cell bodies 25-35 um across (Busch and Hansel 2025; https://pmc.ncbi.nlm.nih.gov/articles/PMC11999696/); no source was found for a height above about 40 um */
  PURKINJE: [32, 38] as [number, number],
  /** granule cell. measured: cerebellar granule cell soma diameter 7 um (cat) (Fiala and Harris 1999 table, SynapseWeb, Univ. of Texas; https://synapseweb.clm.utexas.edu/tutorials/morphology-dendrites/some-typical-dimensions-dendrites-few-types-neurons) */
  GRANULE: 6,
  /** basket or stellate cell. measured: human basket cells soma radius Q1/median/Q3 4.6/5.2/5.4 um (diameter about 10.4 um, n=11); rodent 5.9 um (diameter 11.8) (Aird-Rossiter et al. 2025, Decoding Gray Matter, arXiv 2501.02100 (Table 2, NeuroMorpho reconstructions); https://arxiv.org/html/2501.02100v4) */
  BASKET: 10,
  /** how many times too thick the fibres are drawn */
  FIBRE_DRAWN: 3,
};

function cerebellum() {
  const { U } = C, rand = rng(59), W = 420, D = 110, WM = 160, f = C.FIBRE_DRAWN, yP = 0, yTop = C.MOLECULAR, yG = -C.GRANULAR;
  const purk: THREE.BufferGeometry[] = [], pax: THREE.BufferGeometry[] = [], cells = [V(-270, yP, 40), V(-70, yP, -30), V(120, yP, 55), V(300, yP, -50)];
  const grow = (p: THREE.Vector3, a: number, len: number, r: number, n: number, z: number) => { const q = V(p.x + Math.sin(a) * len, Math.min(yTop - 6, p.y + Math.cos(a) * len), z); purk.push(stick(p, q, r, 4, false, r * 0.7)); if (n > 0) { grow(q, a - 0.35 - rand() * 0.25, len * 0.78, r * 0.7, n - 1, z); grow(q, a + 0.35 + rand() * 0.25, len * 0.78, r * 0.7, n - 1, z); if (n > 2) grow(q, a + (rand() - 0.5) * 0.3, len * 0.7, r * 0.7, n - 2, z); } };
  for (const c of cells) {
    purk.push(blob(C.PURKINJE[0] / 2, C.PURKINJE[1] / 2, C.PURKINJE[0] / 2, c.x, c.y + C.PURKINJE[1] / 2, c.z, 14));
    const base = V(c.x, c.y + C.PURKINJE[1] - 4, c.z); grow(base, -0.45, 62, 1.3 * f, 5, c.z); grow(base, 0.45, 62, 1.3 * f, 5, c.z);
    pax.push(tube([V(c.x, c.y + 4, c.z), V(c.x + 8, yG * 0.5, c.z), V(c.x - 5, yG - 20, c.z), V(c.x + 4, yG - WM, c.z)], 0.6 * f, 5, 5));
  }
  const g = ico(C.GRANULE / 2), gran: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 2600; k++) gran.push(g.clone().translate(-W + 4 + rand() * (2 * W - 8), yG + 4 + rand() * (C.GRANULAR - 12), -D + 4 + rand() * (2 * D - 8)));
  const par: THREE.BufferGeometry[] = []; let parAt = V(0, 0, 0);
  for (let k = 0; k < 16; k++) { const x = -W + 30 + rand() * (2 * W - 60), y0 = yG + 20 + rand() * (C.GRANULAR - 40), y1 = 40 + rand() * (C.MOLECULAR - 70), z = -D + 30 + rand() * (2 * D - 60); par.push(blob(C.GRANULE / 2 + 0.6, C.GRANULE / 2 + 0.6, C.GRANULE / 2 + 0.6, x, y0, z, 8), stick(V(x, y0, z), V(x, y1, z), 0.3 * f, 3), stick(V(x, y1, -D), V(x, y1, D), 0.3 * f, 3)); if (k === 0) parAt = V(x, y1, D); }
  for (let k = 0; k < 60; k++) { const x = -W + rand() * 2 * W, y = 20 + rand() * (C.MOLECULAR - 30); par.push(stick(V(x, y, -D), V(x, y, D), 0.25 * f, 3)); }
  const c0 = cells[1], climb = [tube([V(c0.x - 30, yG - WM, c0.z + 6), V(c0.x - 22, yG, c0.z + 6), V(c0.x - 16, -10, c0.z + 8), V(c0.x - 12, 30, c0.z + 12), V(c0.x + 10, 55, c0.z + 12), V(c0.x - 8, 80, c0.z + 6), V(c0.x - 26, 120, c0.z + 5), V(c0.x - 40, 170, c0.z + 5)], 0.7 * f, 5, 6), tube([V(c0.x + 10, 55, c0.z + 12), V(c0.x + 26, 110, c0.z + 5), V(c0.x + 44, 165, c0.z + 5)], 0.6 * f, 5, 4)];
  const mossy: THREE.BufferGeometry[] = [], mossAt: THREE.Vector3[] = [];
  for (const [x, z] of [[-340, 60], [20, 70], [220, 20]]) { const e = V(x + 20, yG + 120 + rand() * 100, z); mossAt.push(e); mossy.push(tube([V(x, yG - WM, z), V(x + 8, yG - 20, z), e], 0.8 * f, 5, 4), blob(9, 7, 9, e.x, e.y, e.z, 10), stick(V(x + 8, yG - 20, z), V(x - 30, yG + 60, z + 10), 0.6 * f, 4), blob(8, 6, 8, x - 30, yG + 60, z + 10, 10)); }
  const bask: THREE.BufferGeometry[] = [], baskAt: THREE.Vector3[] = [];
  for (let k = 0; k < 9; k++) { const c = V(-W + 50 + k * 90 + rand() * 20, k % 3 === 0 ? 45 + rand() * 30 : 120 + rand() * 190, -D + 30 + rand() * (2 * D - 60)); baskAt.push(c); bask.push(blob(C.BASKET / 2, C.BASKET / 2, C.BASKET / 2, c.x, c.y, c.z, 8)); for (let j = 0; j < 4; j++) bask.push(stick(c, c.clone().add(V((rand() - 0.5) * 90, (rand() - 0.5) * 50, (rand() - 0.5) * 20)), 0.3 * f, 3)); }
  const b0 = baskAt[0], pc = cells.reduce((a, b) => (Math.abs(b.x - b0.x) < Math.abs(a.x - b0.x) ? b : a));
  bask.push(tube([b0, V((b0.x + pc.x) / 2, b0.y - 10, (b0.z + pc.z) / 2), V(pc.x + 20, 40, pc.z)], 0.4 * f, 4, 4), new THREE.TorusGeometry(C.PURKINJE[0] / 2 + 2, 0.45 * f, 4, 16).rotateX(Math.PI / 2).translate(pc.x, 22, pc.z), new THREE.TorusGeometry(C.PURKINJE[0] / 2 + 1, 0.45 * f, 4, 16).rotateX(Math.PI / 2).translate(pc.x, 36, pc.z));
  const white = box(-W, yG - WM, -D, W, yG - WM + 8, D), pia = box(-W, yTop, -D, W, yTop + 8, D);

  const mid = (yTop + yG - WM) / 2, lift = 1.2, fin = (gm: THREE.BufferGeometry) => gm.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-cb-purkinje', name: 'Purkinje cells', kind: `body ${um(C.PURKINJE[0])} × ${um(C.PURKINJE[1])}`, cls: 'organ', color: [0.75, 0.45, 0.2], geometry: fin(merge(purk)), label: at(V(cells[2].x, 28, cells[2].z), C.PURKINJE[0] / 2),
      clue: 'A single row of very large cells, each with a huge flat fan of dendrites. Their axons are the only way out of the cerebellar cortex, and they inhibit, with GABA.',
      description: 'Large neurons in a single row, each with a great flat fan of dendrites spread across the molecular layer, where it receives some 200,000 synapses from parallel fibres and the many contacts of one climbing fibre. Their axons are the only output of the cerebellar cortex, and they are inhibitory (GABA): they act on the deep nuclei of the cerebellum, which send on to the brainstem and, through the thalamus, the motor cortex.' },
    { id: 'micro-cb-paxon', name: 'Axons of the Purkinje cells', kind: `drawn ${f}× too thick`, cls: 'organ', color: [0.6, 0.35, 0.15], geometry: fin(merge(pax)), label: at(V(cells[2].x - 5, yG - 20, cells[2].z), 3),
      clue: 'They run down through the granular layer into the white matter, to end on the deep nuclei: the cortex of the cerebellum speaks only by holding those nuclei back.',
      description: 'The axon of each Purkinje cell runs down into the white matter to the deep cerebellar nuclei (and the vestibular nuclei). Since it inhibits, the cortex of the cerebellum works by shaping the output of those nuclei.' },
    { id: 'micro-cb-granule', name: 'Granule cells', kind: `${um(C.GRANULE)}`, cls: 'organ', color: [0.35, 0.4, 0.7], geometry: fin(weld(gran)), label: at(V(-200, yG * 0.5, D)),
      clue: 'Tiny neurons packed in their billions under the row of large cells: more than half of all the neurons in the brain. They excite, with glutamate.',
      description: 'Very small, densely packed neurons: about fifty billion, more than all the rest of the brain together. They receive the mossy fibres and send their axons up into the molecular layer. They are the only excitatory cells of the cerebellar cortex (glutamate).' },
    { id: 'micro-cb-parallel', name: 'Parallel fibres', kind: `drawn ${f}× too thick`, cls: 'organ', color: [0.3, 0.6, 0.6], geometry: fin(merge(par)), label: at(parAt),
      clue: 'The axon of each tiny cell rises to the top layer and splits in a T; the two arms run for millimetres along the fold, crossing the dendritic fans of hundreds of the large cells.',
      description: 'The axon of a granule cell rises into the molecular layer, splits in a T, and runs along the folium at right angles to the fans of the Purkinje cells, touching hundreds of them. They run towards and away from the viewer here.' },
    { id: 'micro-cb-climb', name: 'Climbing fibre', kind: 'from the inferior olive', cls: 'organ', color: [0.8, 0.2, 0.2], geometry: fin(merge(climb)), label: at(V(c0.x - 26, 120, c0.z + 5), 3),
      clue: 'An axon from the brainstem that winds up the dendrites of one large cell like ivy, and makes it fire powerfully. It carries the error signal that teaches a movement.',
      description: 'An axon from the inferior olive of the medulla. Each Purkinje cell receives just one, which winds up its dendrites and excites it powerfully. Climbing fibres are thought to signal errors in movement; they adjust the strength of the parallel fibre synapses, which is how a motor skill is learned.' },
    { id: 'micro-cb-mossy', name: 'Mossy fibres', kind: 'input from the cord, pons and inner ear', cls: 'organ', color: [0.6, 0.6, 0.2], geometry: fin(merge(mossy)), label: at(mossAt[1], 9),
      clue: 'The main input to the cerebellum: they bring news of the body\'s position and of the movement planned, and end in knots among the tiny cells.',
      description: 'Most of the input to the cerebellum: from the spinal cord (where the limbs are), the vestibular system (balance) and, by way of the pons, the cerebral cortex (the movement intended). They end in swellings among the granule cells. The cerebellum compares what was intended with what is happening and smooths the difference: damage to it gives clumsy, overshooting movement (ataxia), not paralysis.' },
    { id: 'micro-cb-basket', name: 'Basket and stellate cells', kind: `${um(C.BASKET)} · interneurons`, cls: 'organ', color: [0.65, 0.35, 0.65], geometry: fin(merge(bask)), label: at(baskAt[4], C.BASKET / 2),
      clue: 'Small inhibitory cells of the top layer. One kind wraps the body of a large cell in a cage of endings.',
      description: 'Inhibitory interneurons (GABA) of the molecular layer, excited by the parallel fibres. A basket cell wraps the body of a Purkinje cell in a basket of endings; stellate cells end on its dendrites. They narrow the patch of Purkinje cells that a beam of parallel fibres excites.' },
    { id: 'micro-cb-edge', name: 'Pia mater and white matter', kind: 'top and bottom of the cortex', cls: 'organ', color: [0.4, 0.36, 0.38], geometry: fin(merge([pia, white])), label: at(V(-250, yTop + 8, D)),
      description: 'Above, the pia mater on the surface of the folium; below, the white matter, by which every fibre enters and leaves. Between them, three layers: molecular (fibres and dendrites, few cells), the single row of Purkinje cells, and granular.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the thickness of the fibres. The molecular layer is ${C.MOLECULAR} µm, the granular layer ${C.GRANULAR} µm.`,
    `Not to scale: axons and dendrites are drawn ${f} times too thick. The granule cells are thinned out about twenty times, and each Purkinje cell's fan has in life many more branches, studded with spines.`,
    'The cerebellum coordinates movement, balance and posture and learns motor skills; it does not start movements.',
    'A real one: the Purkinje cells here are drawn. The traced shape of a real human Purkinje cell, with all 925 of its branch points, is in the scene "Real neurons: five traced cells".',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'cerebellum', title: 'Cerebellar cortex', view: [0.2, 0.2, 1], study: ['nervous'], organ: ['Brain'], build: cerebellum,
  names: ["Purkinje cells", "Axons of the Purkinje cells", "Granule cells", "Parallel fibres", "Climbing fibre", "Mossy fibres", "Basket and stellate cells", "Pia mater and white matter"],
  of: (o) => /cerebell/i.test(o.name),
  blurb: 'The three layers of the cerebellar cortex: Purkinje cells with their flat fans of dendrites, the granule cells and their parallel fibres, and the fibres that climb in from the brainstem.',
};
