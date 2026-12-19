import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, box, ico, weld, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';
import { cerebellar } from './parts.ts';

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
  /** Golgi cell: its cell body, and how many granule cells there are to each Golgi cell in humans. measured: "an irregular soma (10–30 μm major diameter ...)", basal dendrites in the granular layer, "two or three apical dendrites" into the molecular layer, and "one Golgi cell to every several hundred or thousand granule cells (~6000 in cats ...; ~1200 in humans ...)" (D'Angelo et al. 2013, Front Neural Circuits 7:93, "The cerebellar Golgi cell and spatiotemporal organization of granular layer activity", opened at Europe PMC; https://europepmc.org/article/PMC/PMC3656346). Drawn: 20 µm, three cells */
  GOLGI: 20, GRANULE_PER_GOLGI: 1200,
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
  // Golgi cells: in the granular layer just under the Purkinje cells; basal dendrites among the granule cells (mossy fibre input), two or three apical
  // dendrites up into the molecular layer (parallel fibre input), and an axon that branches widely in the granular layer onto the granule cells' dendrites
  const golgi: THREE.BufferGeometry[] = [], golgiAt: THREE.Vector3[] = [];
  for (const [x, z] of [[-180, -40], [40, 30], [230, 60]] as [number, number][]) {
    const c = V(x, yG * 0.22 - rand() * 30, z); golgiAt.push(c);
    golgi.push(blob(C.GOLGI / 2, C.GOLGI / 2 * 0.8, C.GOLGI / 2, c.x, c.y, c.z, 10));
    for (const a of [-0.35, 0.1, 0.45]) golgi.push(tube([c, V(c.x + Math.sin(a) * 40, 60, c.z + 4), V(c.x + Math.sin(a) * 90, 150 + rand() * 120, c.z + 6)], 0.5 * f, 4, 4));   // apical dendrites
    for (let j = 0; j < 3; j++) golgi.push(stick(c, c.clone().add(V((rand() - 0.5) * 70, -20 - rand() * 50, (rand() - 0.5) * 30)), 0.5 * f, 3));   // basal dendrites
    const ax = c.clone().add(V(0, -30, 0)); golgi.push(stick(c, ax, 0.3 * f, 3));
    for (let j = 0; j < 7; j++) golgi.push(stick(ax, ax.clone().add(V((rand() - 0.5) * 220, (rand() - 0.5) * 120, (rand() - 0.5) * 80)), 0.22 * f, 3));   // the axon's plexus among the granule cells
  }
  // the deep cerebellar nuclei: a marker below the white matter where the Purkinje axons run on to it (not to scale: the nuclei lie deep in the white matter, far from this patch)
  const nucY = yG - WM - 60, nuclei = merge([blob(170, 26, 60, 0, nucY, 0, 18), ...cells.map((c) => tube([V(c.x + 4, yG - WM, c.z), V(c.x * 0.6, nucY + 40, c.z * 0.6), V(c.x * 0.25, nucY + 10, c.z * 0.3)], 0.6 * f, 5, 4))]);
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
      description: 'Most of the input to the cerebellum: from the spinal cord (where the limbs are), the vestibular system (balance) and, by way of the pons, the cerebral cortex (the movement intended). They end in swellings among the granule cells. The cerebellum compares what was intended with what is happening and smooths the difference: damage to it gives clumsy, overshooting movement (ataxia) on the same side of the body as the damage, not paralysis.' },
    { id: 'micro-cb-basket', name: 'Basket and stellate cells', kind: `${um(C.BASKET)} · interneurons`, cls: 'organ', color: [0.65, 0.35, 0.65], geometry: fin(merge(bask)), label: at(baskAt[4], C.BASKET / 2),
      clue: 'Small inhibitory cells of the top layer. One kind wraps the body of a large cell in a cage of endings.',
      description: 'Inhibitory interneurons (GABA) of the molecular layer, excited by the parallel fibres (the granular layer\'s own inhibitory cells are the Golgi cells). A basket cell wraps the body of a Purkinje cell in a basket of endings; stellate cells end on its dendrites. They narrow the patch of Purkinje cells that a beam of parallel fibres excites.' },
    { id: 'micro-cb-golgi', name: 'Golgi cells', kind: `body ${um(C.GOLGI)} (10–30 µm) · inhibitory interneurons`, cls: 'organ', color: [0.3, 0.7, 0.45], geometry: fin(merge(golgi)), label: at(golgiAt[1], C.GOLGI / 2),
      clue: 'Inhibitory interneurons of the deep layer, excited by the incoming fibres and by the axons of the tiny cells they then hold back: a brake on the input layer itself.',
      description: `Large inhibitory interneurons (GABA, some also glycine) of the granular layer, about one to every ${C.GRANULE_PER_GOLGI.toLocaleString('en')} granule cells in humans. Their basal dendrites in the granular layer are excited by mossy fibres, their two or three apical dendrites in the molecular layer by parallel fibres; their widely branching axon inhibits the granule cells' dendrites in the glomeruli (the knots where mossy fibres end). So they inhibit the granule cells both ahead of the input (feedforward) and after it (feedback), keeping the granule layer's activity brief and sparse. Drawn: three cells, their branches ${f} times too thick.` },
    { id: 'micro-cb-nuclei', name: 'Deep cerebellar nuclei (marker)', kind: 'not to scale · far deeper in the white matter', cls: 'organ', color: [0.55, 0.5, 0.6], geometry: fin(nuclei), label: at(V(120, nucY, 60)),
      clue: 'The only way out of the cerebellum: grey masses deep in its white matter, held back by the large cells of the cortex and driven by the incoming fibres.',
      description: 'Almost all output of the cerebellum leaves from the deep nuclei; only some Purkinje axons, from the flocculonodular lobe, go straight to the vestibular nuclei. From medial to lateral: fastigial (from the vermis; to the vestibular nuclei and the reticular formation), interposed (emboliform and globose; from the intermediate zone; to the opposite red nucleus) and dentate, the largest (from the lateral hemisphere; to the opposite red nucleus and the ventrolateral thalamus, and so to the motor cortex). The Purkinje axons inhibit them (GABA); the mossy and climbing fibres excite them on the way in (Neuroscience Online, UTHealth Houston, Section 3 ch. 5, opened). A marker only: the real nuclei lie deep in the white matter, far from any one patch of cortex, and are drawn here just below it with the Purkinje axons bent towards them.' },
    { id: 'micro-cb-edge', name: 'Pia mater and white matter', kind: 'top and bottom of the cortex', cls: 'organ', color: [0.4, 0.36, 0.38], geometry: fin(merge([pia, white])), label: at(V(-250, yTop + 8, D)),
      description: 'Above, the pia mater on the surface of the folium; below, the white matter, by which every fibre enters and leaves. Between them, three layers: molecular (fibres and dendrites, few cells), the single row of Purkinje cells, and granular.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the thickness of the fibres. The molecular layer is ${C.MOLECULAR} µm, the granular layer ${C.GRANULAR} µm.`,
    `Not to scale: axons and dendrites are drawn ${f} times too thick. The granule cells are thinned out about twenty times, and each Purkinje cell's fan has in life many more branches, studded with spines.`,
    'The cerebellum coordinates movement, balance and posture and learns motor skills; it does not start movements.',
    `The deep cerebellar nuclei are a marker, not to scale: they lie deep in the white matter, far below this patch. The Golgi cells are drawn three, with a body of ${C.GOLGI} µm (measured 10 to 30 µm).`,
    'A real one: the Purkinje cells here are drawn. The traced shape of a real human Purkinje cell, with all 925 of its branch points, is in the scene "Real neurons: five traced cells".',
  ];
  return { parts, facts };
}

/**
 * The circuit of the cerebellar cortex, as motion: a diagram of the order in which its cells pass a signal on. One
 * rate is from a source (complex spikes); the rest of the timing is a drawing choice. Labelled 'schematic'.
 */
const FIRING = {
  /** how often a Purkinje cell fires a complex spike (the answer to its climbing fibre), a second. measured: "the ultra-low CS firing rate (1 Hz)", in awake monkeys (Kobayashi et al. 1998, J Neurophysiol 80:832; abstract read at Europe PMC; https://europepmc.org/article/MED/9705472) */
  COMPLEX_HZ: 1,
  /** how long one round plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 18,
};
function circuit(): Motion {
  const yG = -C.GRANULAR, bot = yG - 160, mid = (C.MOLECULAR + bot) / 2;
  const cells: [number, number][] = [[-270, 40], [-70, -30], [120, 55], [300, -50]], [cx, cz] = cells[1];
  const mossy: Vec3[][] = ([[-340, 60], [20, 70], [220, 20]] as [number, number][]).map(([x, z]) => [[x, bot, z + 4], [x + 8, yG - 20, z + 4], [x + 16, yG + 100, z + 4]]);
  const out: Vec3[][] = cells.map(([x, z]) => [[x, 4, z + 3], [x + 8, yG * 0.5, z + 3], [x - 5, yG - 20, z + 3], [x + 4, bot, z + 3]]);
  const climb: Vec3[] = [[cx - 30, bot, cz + 9], [cx - 22, yG, cz + 9], [cx - 16, -10, cz + 11], [cx - 12, 30, cz + 15], [cx + 10, 55, cz + 15], [cx - 8, 80, cz + 9], [cx - 26, 120, cz + 8], [cx - 40, 170, cz + 8]];
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.7, glow = 0.5): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const go: Vec3 = [1, 0.8, 0.25], stop: Vec3 = [0.35, 0.55, 1];
  return {
    kind: 'schematic', seconds: 1 / FIRING.COMPLEX_HZ, shown: FIRING.SHOWN_DRAWN, loop: true, span: 'About the time from one complex spike to the next', uneven: true,
    units: { per: C.U, origin: [0, 1.2 - mid * C.U, 0] },
    note: 'A diagram of the order in which the cells of the cerebellar cortex pass a signal on, drawn on this scene\'s parts: yellow where a cell excites the next, blue where it inhibits. The dots mark an impulse; they are drawn, not tracked, and far larger than a fibre. The one rate from a source is that of complex spikes, in awake monkeys (Kobayashi and others 1998).',
    scale: `A Purkinje cell fires a complex spike only about ${FIRING.COMPLEX_HZ} time a second, and simple spikes far more often. Here one volley of each is drawn, in order; the steps are not to scale.`,
    phases: [
      { at: 0, name: 'Mossy fibres bring the input', look: ['Mossy fibres', 'Granule cells'],
        text: 'Most of what the cerebellum is told arrives by mossy fibres: copies of the motor commands from the cortex (by way of the pons), and reports of position and balance from the spinal cord and the inner ear. They end in the granular layer and excite the granule cells.' },
      { at: 0.16, name: 'Granule cells relay it upward', look: ['Granule cells', 'Parallel fibres'],
        text: 'Granule cells are the most numerous neurons in the brain. Each sends its axon up into the molecular layer, where it splits like a T into a parallel fibre running along the folium. Golgi cells, excited by the same mossy fibres and then by the parallel fibres, inhibit the granule cells in turn (blue), keeping the volley brief.' },
      { at: 0.3, name: 'Parallel fibres excite the Purkinje cells', look: ['Parallel fibres', 'Purkinje cells'],
        text: 'Each parallel fibre passes through the flat fans of many Purkinje cells, at right angles to them, and makes a weak excitatory synapse on each. A Purkinje cell adds up a vast number of such inputs and answers with ordinary action potentials, called simple spikes.' },
      { at: 0.46, name: 'Purkinje cells inhibit', look: ['Purkinje cells', 'Axons of the Purkinje cells'],
        text: 'The axon of the Purkinje cell is the only way out of the cerebellar cortex, and it is inhibitory (GABA). It ends on the deep cerebellar nuclei (marked below, not to scale), which carry the cerebellum\'s output onward: the dentate to the thalamus and so the motor cortex, the interposed to the red nucleus, the fastigial to the vestibular nuclei and the reticular formation. The cortex works by sculpting, braking those nuclei more or less.' },
      { at: 0.6, name: 'Interneurons sharpen the picture', look: ['Basket and stellate cells', 'Purkinje cells'],
        text: 'Basket and stellate cells are excited by the same parallel fibres and inhibit the Purkinje cells to either side, so that a narrow strip of them stands out.' },
      { at: 0.72, name: 'The climbing fibre: an error signal', look: ['Climbing fibre', 'Purkinje cells'],
        text: `Each Purkinje cell is also wrapped by one climbing fibre from the inferior olive of the medulla. When it fires, the whole cell answers with a large complex spike. This happens only about ${FIRING.COMPLEX_HZ} time a second (the usual figure, from monkeys), and is thought to report an error in a movement; it weakens the parallel-fibre synapses that were active just before. That is how the cerebellum learns to make a movement smooth.` },
    ],
    tracks: [
      { kind: 'flow', name: 'Impulse in the mossy fibres (a marker)', paths: mossy, count: 9, radius: 5, colors: [go], emit: [0.02, 0.06], life: 0.12, brightness: 1.6 },
      lit('Mossy fibres', go, 0, 0.04, 0.16, 0.24),
      lit('Granule cells', go, 0.12, 0.18, 0.3, 0.38, 0.5),
      lit('Parallel fibres', go, 0.24, 0.3, 0.46, 0.56, 0.9, 0.8),
      lit('Purkinje cells', go, 0.34, 0.42, 0.58, 0.64, 0.5, 0.3),
      { kind: 'flow', name: 'Impulse in the Purkinje axons, inhibitory (a marker)', paths: out, count: 16, radius: 5, colors: [stop], emit: [0.46, 0.6], life: 0.1, brightness: 1.5 },
      lit('Axons of the Purkinje cells', stop, 0.44, 0.48, 0.62, 0.7, 0.9, 0.8),
      lit('Basket and stellate cells', stop, 0.56, 0.62, 0.7, 0.76, 0.8, 0.6),
      lit('Golgi cells', stop, 0.2, 0.25, 0.32, 0.4, 0.8, 0.6),
      lit('Deep cerebellar nuclei (marker)', stop, 0.5, 0.56, 0.66, 0.74, 0.6, 0.4),
      { kind: 'flow', name: 'Impulse in the climbing fibre (a marker)', paths: [climb], count: 4, radius: 5, colors: [go], emit: [0.73, 0.75], life: 0.1, brightness: 1.6 },
      lit('Climbing fibre', go, 0.7, 0.74, 0.86, 0.92, 0.9, 0.8),
      { kind: 'keys', part: 'Purkinje cells', within: [[-262, -8, -47], [118, C.MOLECULAR + 2, -13]], glow: 1, keys: [{ at: 0.8, color: [1, 0.95, 0.6], tint: 0 }, { at: 0.84, color: [1, 0.95, 0.6], tint: 1 }, { at: 0.9, color: [1, 0.95, 0.6], tint: 1 }, { at: 0.97, color: [1, 0.95, 0.6], tint: 0 }] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'cerebellum', title: 'Cerebellar cortex', view: [0.2, 0.2, 1], study: ['nervous'], organ: ['Brain'], build: cerebellum, motion: circuit(),
  names: ["Purkinje cells", "Axons of the Purkinje cells", "Granule cells", "Parallel fibres", "Climbing fibre", "Mossy fibres", "Basket and stellate cells", "Golgi cells", "Deep cerebellar nuclei (marker)", "Pia mater and white matter"],
  of: (o) => cerebellar(o),
  blurb: 'The three layers of the cerebellar cortex: Purkinje cells with their flat fans of dendrites, the granule cells and their parallel fibres, and the fibres that climb in from the brainstem.',
};
