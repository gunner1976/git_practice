import * as THREE from 'three';
import { blob, merge, V, tube, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The embryo at four, six and eight weeks. In millimetres, then enlarged by one factor. "reference": the usual value
 * of embryology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const W = {
  /** metres of the scene per millimetre: 8 times life size */
  U: 0.008,
  /** crown to rump at about 4, 6 and 8 weeks after fertilization. measured: stage 13: 28-32 days, 4-6 mm; stage 17: 42-44 days, 11-14 mm; stage 23: 56-60 days, 27-31 mm (UNSW Embryology (M. Hill), Carnegie stage 13, 17 and 23 pages and the Carnegie Stages table; https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_stage_13 ; https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_stage_17 ; https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_stage_23 ; https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_Stages) */
  CRL: [5, 12, 30] as [number, number, number],
  /** the yolk sac at four weeks. measured: median 3.6 mm (3.0-4.5) by ultrasound 28 days after fertilization in pregnancies dated by IVF (Ouyang et al. 2020, BMC Pregnancy Childbirth; https://pmc.ncbi.nlm.nih.gov/articles/PMC7488996/) */
  YOLK: 3.6,
  /** pairs of somites at four weeks. measured: stage 13 (28-32 days): 30 somite pairs; stage 12: 21-29; on average 44 pairs eventually form (UNSW Embryology (M. Hill), Carnegie stage 13 page, Carnegie Stages table, Somitogenesis page; https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_stage_13 ; https://embryology.med.unsw.edu.au/embryology/index.php/Somitogenesis) */
  SOMITES: 30,
};

function embryo8() {
  const { U } = W, C = [V(-24, 4, 0), V(-8, 2, 0), V(16, 0, 0)];
  const body: THREE.BufferGeometry[] = [], head: THREE.BufferGeometry[] = [], heart: THREE.BufferGeometry[] = [], som: THREE.BufferGeometry[] = [], limb: THREE.BufferGeometry[] = [], arch: THREE.BufferGeometry[] = [], eye: THREE.BufferGeometry[] = [], tail: THREE.BufferGeometry[] = [], cord: THREE.BufferGeometry[] = [];
  const somAt = V(0, 0, 0);
  /** a point on the body's axis moved outward, away from the middle of the embryo: on to the back */
  const out = (p: THREE.Vector3, c: THREE.Vector3, d: number) => { const n = V(p.x - c.x, p.y - c.y, 0).normalize(); return V(p.x + n.x * d, p.y + n.y * d, 0); };
  const P = (c: THREE.Vector3, s: number, x: number, y: number, z = 0) => V(c.x + x * s, c.y + y * s, c.z + z * s);
  // four weeks: curled in a C, the heart the largest thing in it
  { const c = C[0], s = W.CRL[0], back = [[0.05, 0.48], [-0.2, 0.3], [-0.31, 0], [-0.24, -0.3], [-0.02, -0.5]] as [number, number][];
    body.push(tube(back.map(([x, y]) => P(c, s, x * 0.75, y * 0.82)), 0.13 * s, 10, 5), blob(0.12 * s, 0.12 * s, 0.11 * s, c.x - 0.02 * s, c.y - 0.42 * s, 0, 10));
    head.push(blob(0.19 * s, 0.17 * s, 0.15 * s, c.x + 0.14 * s, c.y + 0.33 * s, 0, 14));
    heart.push(blob(0.17 * s, 0.16 * s, 0.14 * s, c.x + 0.06 * s, c.y + 0.02 * s, 0, 14));
    for (let k = 0; k < 4; k++) arch.push(blob(0.035 * s, 0.07 * s, 0.13 * s, c.x + (0.21 - k * 0.035) * s, c.y + (0.2 - k * 0.035) * s, 0, 8).rotateZ(0));
    const curve = new THREE.CatmullRomCurve3(back.map(([x, y]) => P(c, s, x * 0.75, y * 0.82)));
    for (let k = 0; k < W.SOMITES / 2; k++) { const p = out(curve.getPoint(0.12 + (k / (W.SOMITES / 2)) * 0.84), c, 0.09 * s); for (const z of [-1, 1]) som.push(blob(0.028 * s, 0.028 * s, 0.03 * s, p.x, p.y, z * 0.095 * s, 6)); }
    for (const z of [-1, 1]) limb.push(blob(0.045 * s, 0.05 * s, 0.04 * s, c.x - 0.08 * s, c.y + 0.03 * s, z * 0.15 * s, 8), blob(0.045 * s, 0.05 * s, 0.04 * s, c.x - 0.02 * s, c.y - 0.33 * s, z * 0.14 * s, 8));
    tail.push(tube([P(c, s, -0.02, -0.46), P(c, s, 0.12, -0.5), P(c, s, 0.2, -0.4)], 0.05 * s, 8, 4));
    cord.push(tube([P(c, s, 0.1, -0.18), P(c, s, 0.36, -0.3), P(c, s, 0.62, -0.42)], 0.05 * s, 8, 4)); }
  const yolkAt = P(C[0], W.CRL[0], 0.62, -0.42).add(V(W.YOLK / 2 - 0.2, -W.YOLK / 4, 0)), yolk = blob(W.YOLK / 2, W.YOLK / 2, W.YOLK / 2, yolkAt.x, yolkAt.y, 0, 18);
  // six weeks: the head grows fastest; paddles for hands and feet
  { const c = C[1], s = W.CRL[1], back = [[0.02, 0.36], [-0.2, 0.22], [-0.27, -0.05], [-0.18, -0.33], [0.0, -0.46]] as [number, number][];
    body.push(tube(back.map(([x, y]) => P(c, s, x * 0.7, y * 0.85)), 0.16 * s, 12, 5), blob(0.15 * s, 0.15 * s, 0.14 * s, c.x + 0.0 * s, c.y - 0.37 * s, 0, 12));
    head.push(blob(0.25 * s, 0.24 * s, 0.2 * s, c.x + 0.1 * s, c.y + 0.27 * s, 0, 16));
    heart.push(blob(0.17 * s, 0.17 * s, 0.15 * s, c.x + 0.12 * s, c.y - 0.06 * s, 0, 14));
    for (const z of [-1, 1]) { eye.push(blob(0.035 * s, 0.035 * s, 0.02 * s, c.x + 0.2 * s, c.y + 0.24 * s, z * 0.19 * s, 8)); limb.push(blob(0.1 * s, 0.05 * s, 0.035 * s, c.x + 0.16 * s, c.y + 0.02 * s, z * 0.19 * s, 10), blob(0.1 * s, 0.05 * s, 0.035 * s, c.x + 0.14 * s, c.y - 0.34 * s, z * 0.17 * s, 10)); }
    const curve = new THREE.CatmullRomCurve3(back.map(([x, y]) => P(c, s, x * 0.7, y * 0.85)));
    for (let k = 0; k < 16; k++) { const p = out(curve.getPoint(0.2 + (k / 16) * 0.76), c, 0.11 * s); if (k === 7) somAt.set(p.x, p.y, 0.142 * s); for (const z of [-1, 1]) som.push(blob(0.024 * s, 0.024 * s, 0.026 * s, p.x, p.y, z * 0.115 * s, 6)); }
    tail.push(tube([P(c, s, 0.0, -0.44), P(c, s, 0.1, -0.5), P(c, s, 0.16, -0.45)], 0.035 * s, 8, 4));
    cord.push(tube([P(c, s, 0.18, -0.2), P(c, s, 0.42, -0.26), P(c, s, 0.6, -0.2), P(c, s, 0.72, -0.3)], 0.045 * s, 8, 5)); }
  // eight weeks: every organ is laid down; it looks human
  { const c = C[2], s = W.CRL[2];
    head.push(blob(0.25 * s, 0.25 * s, 0.22 * s, c.x + 0.02 * s, c.y + 0.25 * s, 0, 18));
    body.push(blob(0.19 * s, 0.3 * s, 0.17 * s, c.x - 0.03 * s, c.y - 0.2 * s, 0, 16), tube([P(c, s, -0.03, 0.06), P(c, s, -0.03, -0.02)], 0.1 * s, 10, 2));
    for (const z of [-1, 1]) {
      eye.push(blob(0.03 * s, 0.03 * s, 0.015 * s, c.x + 0.2 * s, c.y + 0.22 * s, z * 0.13 * s, 8));
      limb.push(tube([P(c, s, 0.0, -0.02, z * 0.17), P(c, s, 0.1, -0.12, z * 0.2), P(c, s, 0.22, -0.06, z * 0.16)], 0.035 * s, 8, 4), blob(0.04 * s, 0.03 * s, 0.03 * s, c.x + 0.24 * s, c.y - 0.05 * s, z * 0.16 * s, 8));
      limb.push(tube([P(c, s, -0.02, -0.44, z * 0.1), P(c, s, 0.14, -0.4, z * 0.13), P(c, s, 0.16, -0.52, z * 0.12)], 0.04 * s, 8, 4), blob(0.045 * s, 0.025 * s, 0.03 * s, c.x + 0.19 * s, c.y - 0.53 * s, z * 0.12 * s, 8));
    }
    cord.push(tube([P(c, s, 0.14, -0.26), P(c, s, 0.3, -0.34), P(c, s, 0.42, -0.26), P(c, s, 0.52, -0.38)], 0.03 * s, 8, 5)); }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(2, 0, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3((v.x + 2) * U, v.y * U + lift, (v.z + dz) * U);
  const mm = (v: number) => `${v} mm`, s2 = W.CRL[2], s1 = W.CRL[1], s0 = W.CRL[0];
  const parts: MicroPart[] = [
    { id: 'micro-e8-head', name: 'Head and brain', kind: 'grows fastest', cls: 'organ', color: [0.5, 0.33, 0.31], geometry: fin(merge(head)), label: at(P(C[2], s2, -0.08, 0.42, 0.14)),
      clue: 'The front end of the neural tube, swelling into three and then five bulges. By the end of the embryonic period it makes up nearly half the length.',
      description: 'The front of the neural tube swells into three vesicles (forebrain, midbrain, hindbrain), then five. The head grows faster than the rest: at eight weeks it is nearly half the embryo\'s length. The neural tube closed in week four.' },
    { id: 'micro-e8-heart', name: 'Heart bulge', kind: 'beating from day 22', cls: 'organ', color: [0.5, 0.1, 0.12], geometry: fin(merge(heart)), label: at(P(C[0], s0, 0.06, 0.02, 0.14)),
      clue: 'The first organ to work: a tube that begins to beat about three weeks after fertilization and then folds and divides into four chambers. In the early embryo it is the biggest swelling on the front.',
      description: 'The heart begins as a single tube and starts to beat about day 22: the first organ to function, because the embryo is by then too large to be fed by diffusion. It loops and is divided by septa into four chambers by about week eight. Beside it at six weeks is the bulge of the liver, which makes the first blood cells after the yolk sac.' },
    { id: 'micro-e8-somite', name: 'Somites', kind: `about ${W.SOMITES} pairs at four weeks`, cls: 'organ', color: [0.6, 0.45, 0.18], geometry: fin(merge(som)), label: at(somAt),
      clue: 'Paired blocks of mesoderm in a row down the back, added one pair after another from head to tail. Each becomes a vertebra and rib, the muscle beside them, and the dermis of the skin over them.',
      description: 'Paired blocks of paraxial mesoderm beside the neural tube, forming in order from head to tail (their number dates an embryo). Each divides into a part that becomes vertebra and rib (sclerotome), a part that becomes skeletal muscle (myotome) and a part that becomes the dermis (dermatome): the origin of the body\'s segments and of the strip of skin each spinal nerve serves.' },
    { id: 'micro-e8-arch', name: 'Pharyngeal arches', kind: 'at four weeks', cls: 'organ', color: [0.42, 0.28, 0.55], geometry: fin(merge(arch)), label: at(P(C[0], s0, 0.2, 0.2, 0.13)),
      clue: 'A row of bars on each side of the future neck, like the gill bars of a fish embryo. In humans they become the jaws, the bones of the middle ear, and the muscles of the face and throat.',
      description: 'Bars of tissue on each side of the head end, each with its own nerve, artery and cartilage. They resemble the gill arches of fish but become, in humans, the jaws, the little bones of the middle ear, the hyoid and larynx, and the muscles of chewing, expression and swallowing; the pouches between them give the thymus and parathyroids. A classic example of homologous structures.' },
    { id: 'micro-e8-limb', name: 'Limb buds, then limbs', kind: 'buds, paddles, then fingers', cls: 'organ', color: [0.24, 0.36, 0.52], geometry: fin(merge(limb)), label: at(P(C[1], s1, 0.16, 0.02, 0.2)),
      clue: 'Small swellings on the side of the trunk that lengthen into paddles; then the tissue between the future fingers dies away, cell by cell, to separate them.',
      description: 'The arm buds appear at about day 26 and the leg buds a day or two later. They grow out as paddles (week six); the fingers and toes are then separated by programmed cell death (apoptosis) of the webs between them. Thalidomide, taken in these weeks, stopped the limbs forming.' },
    { id: 'micro-e8-eye', name: 'Eye', kind: 'from six weeks', cls: 'organ', color: [0.08, 0.08, 0.14], geometry: fin(merge(eye)), label: at(P(C[2], s2, 0.2, 0.22, 0.145)),
      clue: 'It begins as an outgrowth of the forebrain that meets the surface and makes the skin there fold in to form the lens: one tissue instructing another.',
      description: 'The eye forms from two tissues: a cup that grows out from the forebrain (the future retina) and the surface ectoderm over it, which the cup induces to fold in as the lens. Pigment makes it visible from about week six.' },
    { id: 'micro-e8-tail', name: 'Tail', kind: 'gone by eight weeks', cls: 'organ', color: [0.45, 0.3, 0.26], geometry: fin(merge(tail)), label: at(P(C[0], s0, 0.2, -0.4, 0.05)),
      clue: 'Present in the early embryo and then removed by programmed cell death, leaving only the last small bones of the spine.',
      description: 'The human embryo has a tail from week four, most prominent in week five. It regresses by apoptosis in weeks seven and eight; the coccyx is what remains: a vestigial structure.' },
    { id: 'micro-e8-body', name: 'Trunk', kind: `${mm(s0)}, ${mm(s1)}, ${mm(s2)} crown to rump`, cls: 'organ', color: [0.48, 0.3, 0.28], geometry: fin(merge(body)), label: at(P(C[2], s2, -0.2, -0.2, 0.1)),
      description: 'In week four the flat embryo folds into a cylinder, closing the gut tube inside. Weeks three to eight are the embryonic period, when every organ is laid down (organogenesis) and the embryo is most easily harmed by drugs, alcohol, infections and radiation (teratogens). From week nine it is a fetus: the organs grow and mature.' },
    { id: 'micro-e8-cord', name: 'Umbilical cord', kind: 'to the placenta', cls: 'organ', color: [0.45, 0.16, 0.26], geometry: fin(merge(cord)), label: at(P(C[1], s1, 0.6, -0.2, 0.045)),
      clue: 'The stalk that joins the embryo\'s belly to the placenta, carrying two arteries out and one vein back.',
      description: 'The connecting stalk becomes the umbilical cord, carrying two arteries to the placenta and one vein back. The cords are cut short in this drawing.' },
    { id: 'micro-e8-yolk', name: 'Yolk sac', kind: `${mm(W.YOLK)} at four weeks`, cls: 'organ', color: [0.58, 0.48, 0.16], geometry: fin(yolk), label: at(yolkAt, W.YOLK / 2),
      clue: 'A small sac hanging from the belly of the early embryo. It holds no yolk to speak of in humans, but it makes the first blood cells and briefly houses the cells that will become eggs or sperm.',
      description: 'A sac attached to the midgut. In humans it stores no yolk; it makes the embryo\'s first blood cells and blood vessels, and the primordial germ cells, which arise in the epiblast, gather in its wall before migrating to the gonads. It shrinks after week eight. The other membranes round the embryo: the amnion (the fluid-filled bag), the chorion (the outer membrane, part of the placenta) and the allantois.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size in every direction. Three embryos at one scale, about 4, 6 and 8 weeks after fertilization: ${s0}, ${s1} and ${s2} mm from crown to rump (Carnegie stages 13, 17 and 23, measured on preserved embryos; the first is at the late end of four weeks). (Doctors count from the last period, which adds two weeks.)`,
    'Simplified: each embryo is built from rounded shapes and shows only its outline and landmarks; the membranes are left out, and the cords are cut short.',
    'By eight weeks every organ system is present. The rest of pregnancy is growth: about 50 cm and 3.4 kg at birth.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'embryo8', title: 'Embryo at four, six and eight weeks', view: [0.2, 0.1, 1], study: ['reproductive'], build: embryo8,
  names: ["Head and brain", "Heart bulge", "Somites", "Pharyngeal arches", "Limb buds, then limbs", "Eye", "Tail", "Trunk", "Umbilical cord", "Yolk sac"],
  of: () => false,
  blurb: 'Three embryos at one scale: curled round its beating heart at four weeks, with paddles for limbs at six, and recognizably human at eight.',
};
