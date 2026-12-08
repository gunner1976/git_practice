import * as THREE from 'three';
import { blob, merge, V, tube, stick, plate, type MicroPart, type MicroScene } from './kit.ts';

/**
 * A lymph node, as a thick slice through its middle. In millimetres, then enlarged by one factor. "reference": the
 * usual value of histology and radiology texts (see the README for which were checked against a source).
 */
const N = {
  /** metres of the scene per millimetre: 40 times life size */
  U: 0.04,
  /** the node: long and short axis. measured: short axis greater than 10 mm usually considered abnormal; long axis 2-25 mm, average 15 mm (Spijkers et al. 2020, Pediatr Radiol (doi 10.1007/s00247-019-04595-y); Wikipedia: Lymph node (last resort, for long axis); https://link.springer.com/article/10.1007/s00247-019-04595-y). Both figures seen only in search-result snippets (pages not opened in full) */
  NODE: [10, 6.4] as [number, number],
  /** a follicle, and the germinal centre in it. measured: primary lymphoid follicles average 1 mm in diameter; measured section areas: follicle median 0.045 mm2 (range up to 6.4 mm2), germinal centre median 0.020 mm2 (range up to 2.7 mm2) (Basicmedicalkey: The Normal Lymph Node (textbook chapter excerpt); Seidl et al. 2018, Sci Rep (PMC5871837); https://basicmedicalkey.com/the-normal-lymph-node/). Weak sourcing - textbook excerpt site plus derived diameters */
  FOLLICLE: 0.8, GERMINAL: 0.46,
  /** thickness of the slice drawn */
  SLICE: 0.5,
};

function lymphnode() {
  const { U } = N, a = N.NODE[0] / 2, b = N.NODE[1] / 2, TAU = 2 * Math.PI;
  const out = (t: number, k: number) => { const u = ((t + Math.PI) % TAU + TAU) % TAU - Math.PI, f = 1 - 0.28 * Math.exp(-((u / 0.4) ** 2)); return new THREE.Vector2(a * k * f * Math.cos(t), b * k * f * Math.sin(t)); };
  const o3 = (t: number, k: number, z = 0) => { const p = out(t, k); return V(p.x, p.y, z); };
  const ring = (k: number, t0 = 0, t1 = TAU, n = 96) => Array.from({ length: n + (t1 - t0 < TAU ? 1 : 0) }, (_, i) => out(t0 + ((t1 - t0) * i) / n, k));
  const h = N.SLICE / 2, capsule: THREE.BufferGeometry[] = [plate(ring(1), -h, h, [ring(0.965)])];
  const para = plate([...ring(0.7, 0.6, TAU - 0.6, 60), ...ring(0.47, 0.6, TAU - 0.6, 60).reverse()], -h, h - 0.05);
  const fol: THREE.BufferGeometry[] = [], germ: THREE.BufferGeometry[] = [], sinus: THREE.BufferGeometry[] = [], cords: THREE.BufferGeometry[] = [];
  const nf = 11, tf = (k: number) => 0.75 + (k * (TAU - 1.5)) / (nf - 1), zf = h + 0.03;
  for (let k = 0; k < nf; k++) {
    const c = o3(tf(k), 0.83);
    fol.push(new THREE.SphereGeometry(N.FOLLICLE / 2, 20, 14, Math.PI * 0.75, Math.PI * 1.5).translate(c.x, c.y, 0));
    if (k % 4 !== 1) germ.push(blob(N.GERMINAL / 2, N.GERMINAL / 2, N.GERMINAL / 2, c.x, c.y, 0, 12));
    if (k < nf - 1) { const t = (tf(k) + tf(k + 1)) / 2; capsule.push(stick(o3(t, 0.965), o3(t, 0.62), 0.05, 5)); sinus.push(stick(o3(t + 0.035, 0.935, zf), o3(t + 0.035, 0.47, zf), 0.05, 5)); }
  }
  sinus.push(tube(Array.from({ length: 60 }, (_, i) => o3(0.5 + ((TAU - 1) * i) / 59, 0.935, zf)), 0.05, 5, 2));
  const hil = V(2.75, 0, 0);
  for (let j = 0; j < 9; j++) {
    const t = 0.9 + (j * (TAU - 1.8)) / 8, s = o3(t, 0.47), m = s.clone().lerp(hil, 0.5).add(V(0, (j % 2 ? 0.25 : -0.25), 0));
    cords.push(tube([s, m, hil.clone().add(V(-0.5, (j - 4) * 0.09, 0))], 0.12, 6, 4), stick(m, m.clone().add(V(0.1, j % 2 ? 0.55 : -0.55, 0)), 0.1, 6, true));
    const s2 = o3(t + 0.18, 0.47, zf); sinus.push(tube([s2, s2.clone().lerp(hil, 0.5).add(V(0, (j % 2 ? 0.05 : -0.05), 0)), V(hil.x + 0.1, (j - 4) * 0.05, zf)], 0.07, 5, 4));
  }
  const aff = [1.2, 2.2, 3.4, 4.6].map((t) => tube([o3(t, 1.42).add(V(0.5, 0.2, 0)), o3(t, 1.2), o3(t, 0.975)], 0.14, 8, 4));
  const eff = tube([V(hil.x + 0.1, 0.1, 0), V(4.3, 0.5, 0), V(6.6, 0.7, 0)], 0.2, 8, 4);
  const zv = h + 0.12, art: THREE.BufferGeometry[] = [tube([V(6.6, -0.25, zv), V(4.2, -0.15, zv), V(3.0, -0.1, zv), V(2.0, -0.1, zv)], 0.1, 6, 4)], vein: THREE.BufferGeometry[] = [tube([V(6.6, -0.9, zv), V(4.2, -0.6, zv), V(3.0, -0.4, zv), V(2.1, -0.45, zv)], 0.13, 6, 4)], hev: THREE.BufferGeometry[] = [];
  for (const t of [1.1, 2.4, 3.9, 5.2]) art.push(tube([V(2.0, -0.1, zv), o3(t, 0.3, zv), o3(t, 0.6, zv)], 0.06, 5, 4));
  [1.4, 2.0, 2.8, 3.5, 4.3, 4.9].forEach((t) => { const p = o3(t, 0.6, zv), q = o3(t + 0.14, 0.55, zv); hev.push(stick(p, q, 0.09, 8, true)); vein.push(tube([q, o3(t + 0.1, 0.3, zv), V(2.1, -0.45, zv)], 0.05, 5, 4)); });

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(-0.8, 0, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3((v.x - 0.8) * U, v.y * U + lift, v.z * U);
  const mm = (v: number) => `${v} mm`, f3 = o3(tf(3), 0.83), f1 = o3(tf(1), 0.83);
  const parts: MicroPart[] = [
    { id: 'micro-ln-follicle', name: 'Lymphoid follicles (B cells)', kind: `${mm(N.FOLLICLE)} across`, cls: 'organ', color: [0.35, 0.4, 0.7], geometry: fin(merge(fol)), open: true, label: at(f1.clone().add(V(-0.2, 0.2, N.FOLLICLE * 0.3))),
      clue: 'Round clusters in the outer zone of the node: the home of the cells that will make antibodies.',
      description: 'Round clusters of B cells in the cortex. A follicle that has not met its antigen is uniform (primary). When B cells are activated, with the help of T cells, it develops a germinal centre and is called secondary. Each is cut open here.' },
    { id: 'micro-ln-germinal', name: 'Germinal centres', kind: `${mm(N.GERMINAL)} · dividing B cells`, cls: 'organ', color: [0.75, 0.55, 0.25], geometry: fin(merge(germ)), label: at(f3.clone().add(V(0, 0, N.GERMINAL / 2))),
      clue: 'They appear in the middle of a follicle during an immune response: B cells dividing fast, mutating their antibody genes, and being selected for the best fit.',
      description: 'The pale centre of an active follicle, where activated B cells divide rapidly. Here their antibody genes are mutated (somatic hypermutation) and the cells that bind antigen best are kept (affinity maturation); they switch the class of antibody they make (IgM to IgG, IgA or IgE); and they leave as plasma cells or memory B cells. This is why nodes swell during an infection.' },
    { id: 'micro-ln-para', name: 'Paracortex (T cells)', kind: 'between follicles and medulla', cls: 'organ', color: [0.62, 0.35, 0.55], geometry: fin(para), label: at(o3(3.0, 0.585, h)),
      clue: 'The zone deep to the follicles: the T-cell zone, where dendritic cells arriving from the tissues show antigen to them.',
      description: 'The deep cortex: the T-cell zone. Dendritic cells that have picked up antigen in the tissues arrive by the lymph and present it here on MHC molecules; the rare T cell whose receptor fits is activated and multiplies. Helper T cells (CD4, MHC II) then help B cells at the edge of the follicles; cytotoxic T cells (CD8, MHC I) leave to kill infected cells.' },
    { id: 'micro-ln-hev', name: 'High endothelial venules', kind: 'where lymphocytes enter', cls: 'vein', color: [0.3, 0.3, 0.75], geometry: fin(merge(hev)), label: at(o3(2.07, 0.575, zv + 0.09)),
      clue: 'Small veins with unusually tall lining cells, in the T-cell zone: the door by which lymphocytes leave the blood to enter the node.',
      description: 'Venules of the paracortex with tall endothelial cells. Most lymphocytes enter a node here, from the blood, not by the lymph: they recirculate, blood → node → lymph → blood, passing through node after node until they meet their antigen.' },
    { id: 'micro-ln-cords', name: 'Medullary cords (plasma cells)', kind: 'antibody factories', cls: 'organ', color: [0.75, 0.42, 0.3], geometry: fin(merge(cords)), label: at(o3(2.2, 0.3, 0.12)),
      clue: 'Strands of tissue in the core of the node, packed with the cells that pour out antibody into the lymph as it leaves.',
      description: 'Strands of lymphoid tissue in the medulla, rich in plasma cells: B cells that have become antibody factories. Their antibodies leave in the lymph and reach the blood.' },
    { id: 'micro-ln-sinus', name: 'Lymph sinuses', kind: 'the path of lymph through the node', cls: 'nerve', color: [0.8, 0.75, 0.4], geometry: fin(merge(sinus)), label: at(o3(2.2, 0.935, zf)),
      clue: 'The channels lymph seeps through: under the capsule, inward between the follicles, then between the cords to the exit. Macrophages lining them filter out what the lymph carries.',
      description: 'The channels the lymph flows through: the subcapsular sinus under the capsule, cortical sinuses inward beside the trabeculae, and medullary sinuses between the cords to the hilum. They are crossed by a mesh of fibres and lined with macrophages, which filter out microbes, debris and cancer cells. Drawn as lines along their course.' },
    { id: 'micro-ln-afferent', name: 'Afferent lymphatic vessels', kind: 'lymph in, through the capsule', cls: 'ligament', color: [0.55, 0.65, 0.35], geometry: fin(merge(aff)), label: at(o3(2.2, 1.2, 0.14)),
      clue: 'Several vessels that enter all over the rounded surface, bringing the fluid drained from the tissues, with whatever antigens and cells it has picked up.',
      description: 'Several vessels bring lymph in through the convex surface. Lymph is the fluid filtered out of the capillaries and not taken back (about 3 litres a day), with proteins, fats absorbed from the gut (as chylomicrons, through the lacteals), antigens and cells. Valves keep it moving one way.' },
    { id: 'micro-ln-efferent', name: 'Efferent lymphatic vessel', kind: 'lymph out, at the hilum', cls: 'ligament', color: [0.4, 0.6, 0.3], geometry: fin(eff), label: at(V(5.4, 0.62, 0.2)),
      clue: 'The vessel that leaves at the notch: fewer leave than enter. It carries the filtered fluid, with antibodies and activated lymphocytes added, on towards the veins in the neck.',
      description: 'Lymph leaves by one or two vessels at the hilum, carrying antibodies and activated lymphocytes. It passes on through further nodes, then by the thoracic duct (or the right lymphatic duct) into the veins at the base of the neck.' },
    { id: 'micro-ln-artery', name: 'Artery of the node', kind: 'enters at the hilum', cls: 'artery', color: [0.75, 0.14, 0.12], geometry: fin(merge(art)), label: at(V(5.2, -0.2, zv + 0.1)),
      clue: 'It enters at the notch and branches to the outer zones, bringing the blood from which most lymphocytes enter the node.',
      description: 'The blood supply enters at the hilum and branches out to the cortex.' },
    { id: 'micro-ln-vein', name: 'Vein of the node', kind: 'leaves at the hilum', cls: 'vein', color: [0.28, 0.32, 0.62], geometry: fin(merge(vein)), label: at(V(5.2, -0.72, zv + 0.13)),
      clue: 'It leaves at the notch, gathering the small veins of the T-cell zone.',
      description: 'The vein gathers the venules of the cortex, among them the high endothelial venules, and leaves at the hilum.' },
    { id: 'micro-ln-capsule', name: 'Capsule and trabeculae', kind: 'the frame of the node', cls: 'fascia', color: [0.55, 0.45, 0.4], geometry: fin(merge(capsule)), label: at(o3(3.9, 0.985, h)),
      clue: 'A coat of connective tissue with partitions running inward, which hold the soft tissue of the node in shape.',
      description: 'A coat of dense connective tissue, with partitions (trabeculae) running in between the follicles. A fine mesh of reticular fibres fills the rest and holds the cells.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size in every direction. A slice ${N.SLICE} mm thick through a node ${N.NODE[0]} mm long; a follicle is ${N.FOLLICLE} mm across.`,
    'From outside in: capsule; cortex with its follicles (B cells); paracortex (T cells); medulla (cords of plasma cells, and sinuses). The notch where the vessels enter and leave is the hilum.',
    'Simplified: the zones are drawn as plain shapes with sharp edges, where in life they shade into each other, and the sinuses and blood vessels are drawn as lines. There are several hundred nodes in the body.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'lymphnode', title: 'Lymph node', view: [0.15, 0.2, 1], study: ['lymphatic', 'immune'], build: lymphnode,
  names: ["Lymphoid follicles (B cells)", "Germinal centres", "Paracortex (T cells)", "High endothelial venules", "Medullary cords (plasma cells)", "Lymph sinuses", "Afferent lymphatic vessels", "Efferent lymphatic vessel", "Artery of the node", "Vein of the node", "Capsule and trabeculae"],
  of: (o) => o.system === 'lymphatic' && /node/i.test(o.name),
  blurb: 'A slice through a lymph node: follicles of B cells with their germinal centres, the T-cell zone, the medulla, and the path lymph takes through it.',
};
