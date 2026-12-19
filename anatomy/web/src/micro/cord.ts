import * as THREE from 'three';
import { blob, merge, V as Vraw, tube, loop, plate, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';
import { ofCord } from './parts.ts';

/**
 * A segment of the spinal cord with its roots, and a reflex arc. The segment is L4, in the lumbar enlargement: the
 * reflex drawn on it is the knee jerk, which runs through L2 to L4, so the cross-section is the lumbar one and not the
 * cervical (its sizes are measured at L4 below). In millimetres, then enlarged by one factor.
 * "reference": the usual value of anatomy texts (see the README for which were checked against a source).
 */
const S = {
  /** metres of the scene per millimetre: 12 times life size */
  U: 0.012,
  /** the cord, side to side and front to back, at L4 (the lumbar enlargement, the level of the knee jerk). measured: L4 transverse 9.3 +/- 1.5 mm and anteroposterior 7.5 +/- 1.6 mm, the widest lumbar level being L3 (9.4 mm); C5 transverse 13.3 +/- 2.2 mm; T8 8.3 by 6.3 mm; all as means +/- 2 SD (Frostell et al. 2016, Front Neurol (PMC5179522), Table 5; https://pmc.ncbi.nlm.nih.gov/articles/PMC5179522/). The lumbar enlargement is narrower than the cervical: this scene is lumbar, because the reflex it runs is the knee jerk */
  CORD: [9.3, 7.5] as [number, number],
  /** dorsal root ganglion at L4: long and across. measured: the L4 ganglion is 8.6 +/- 1.5 mm long and 5.8 +/- 0.9 mm wide on 3D MRI of healthy volunteers, the ganglia growing in size from L1 to L5 (Shen et al. 2006, AJNR 27:2098, Table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC7977207/) */
  DRG: [8.6, 5.8] as [number, number],
  /** the roots at L4, across: dorsal and ventral. computed: no measurement of the two roots apart at L4 was found. These keep the ratio measured in the neck (dorsal root 4.61 +/- 0.87 mm at C7, ventral root 2.50 +/- 0.55 mm at C5; Liu et al. 2015 J Spinal Cord Med 38:532, https://pmc.ncbi.nlm.nih.gov/articles/PMC4612209/) and are scaled so that the two together have the cross-section measured for the whole L4 root, 9.8 mm2 (see NERVE): 3.1 and 1.7 mm */
  DROOT: 3.1, VROOT: 1.7,
  /** the spinal nerve they form, across. computed: 3.5 mm, the circle of the median cross-section of the L4 root in 15 healthy volunteers by high-resolution ultrasound, 9.8 mm2 (interquartile range 8.3-12.1) (Ravikanth 2021, J Neurosci Rural Pract 12:792; https://pmc.ncbi.nlm.nih.gov/articles/PMC8559074/) */
  NERVE: 3.5,
  /** length of cord drawn */
  LEN: 8,
};

/**
 * This scene's cross-section, its roots and its three neurons were first laid out on a cord 13 by 8 mm (C5). The
 * segment is now L4, which is smaller, so everything inside the cord is scaled with it and everything outside is
 * moved in by the difference; thicknesses are not scaled, since each is measured. The ventral horns are then drawn
 * `VENTRAL_WIDE` times wider than that scaling gives, because the lumbar enlargement holds the large motor pools of
 * the leg (a drawing choice). The motion is laid out through the same mapping, so its markers stay on the neurons.
 */
const WAS: [number, number] = [6.5, 4];
const VENTRAL_WIDE_DRAWN = 1.14;
const mx = (x: number) => (Math.abs(x) <= WAS[0] ? x * (S.CORD[0] / 2 / WAS[0]) : x - Math.sign(x) * (WAS[0] - S.CORD[0] / 2));
const my = (y: number) => y * (S.CORD[1] / 2 / WAS[1]);
const V = (x: number, y: number, z = 0) => Vraw(mx(x), my(y), z);
const mp = (p: [number, number][], wide = 1): [number, number][] => p.map(([x, y]) => [mx(x * wide), my(y)]);

function cord() {
  const { U } = S, a = S.CORD[0] / 2, b = S.CORD[1] / 2, z0 = -S.LEN / 2, z1 = S.LEN / 2, zr = z1 - S.DROOT / 2 - 0.15;
  const mirror = (p: [number, number][]) => p.map(([x, y]) => [-x, y] as [number, number]).reverse();
  const white = Array.from({ length: 96 }, (_, i) => { const t = (i / 96) * 2 * Math.PI, d = t - 1.5 * Math.PI, f = 1 - 0.55 * Math.exp(-((d / 0.07) ** 2)); return new THREE.Vector2(a * Math.cos(t), b * Math.sin(t) * f); });
  const dh: [number, number][] = [[0.9, 0.7], [1.9, 2.6], [2.5, 3.7], [3.1, 3.4], [2.6, 1.6], [2.3, 0.4]];
  const vh: [number, number][] = [[2.3, 0.4], [3.5, -1.2], [3.3, -2.8], [2.0, -3.2], [1.0, -2.4], [0.8, -0.9]];
  const im: [number, number][] = [[-0.9, 0.7], [0, 0.45], [0.9, 0.7], [2.3, 0.4], [0.8, -0.9], [0, -0.45], [-0.8, -0.9], [-2.3, 0.4]];
  const horn = (p: [number, number][], z: number) => merge([plate(loop(p, 40), z0, z, []), plate(loop(mirror(p), 40), z0, z, [])]);
  const whiteG = plate(white, z0, z1 - 0.3), dorsal = horn(mp(dh), z1), ventral = horn(mp(vh, VENTRAL_WIDE_DRAWN), z1), inter = plate(mp(im).map(([x, y]) => new THREE.Vector2(x, y)), z0, z1 - 0.04);
  const canal = new THREE.CylinderGeometry(0.16, 0.16, S.LEN + 0.1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.06);
  const dr: THREE.BufferGeometry[] = [], vr: THREE.BufferGeometry[] = [], drg: THREE.BufferGeometry[] = [], nerve: THREE.BufferGeometry[] = [];
  const G = V(11.4, 2.9, zr), J = V(18, 0.8, zr), E = 23;
  for (const s of [1, -1]) {
    const m = (v: THREE.Vector3) => V(v.x * s, v.y, v.z);
    dr.push(tube([V(2.9, 3.4, zr), V(5.2, 4.3, zr), V(7.8, 3.9, zr), G].map(m), S.DROOT / 2, 12, 5), tube([G, V(15.2, 1.7, zr), J].map(m), S.DROOT / 2 - 0.5, 12, 5));
    drg.push(blob(S.DRG[0] / 2, S.DRG[1] / 2, S.DRG[1] / 2, 0, 0, 0, 16).rotateZ(-0.42 * s).translate(G.x * s, G.y, G.z));
    vr.push(tube([V(3.2, -3.3, zr), V(6.5, -3.6, zr), V(12.5, -2.1, zr), J].map(m), S.VROOT / 2, 10, 5));
    nerve.push(tube([J, V(20.5, 0.5, zr), V(E, 0.2, zr)].map(m), S.NERVE / 2, 12, 5), tube([V(20.3, 0.5, zr), V(21.8, 3.2, zr - 1), V(22.4, 5.4, zr - 2.6)].map(m), 0.8, 8, 5));
  }
  // a break mark across both roots of each side, before the ganglion: the roots of the L4 segment (at about the T11-T12
  // vertebrae) run more than ten centimetres down the cauda equina to the L4-L5 foramen, left out here (two thin discs
  // across each root, the usual drawn sign of a part cut short)
  const brk: THREE.BufferGeometry[] = [];
  const disc = (p: THREE.Vector3, q: THREE.Vector3, r: number, off: number) => {
    const d = q.clone().sub(p).normalize(), c = p.clone().lerp(q, 0.5).addScaledVector(d, off);
    return new THREE.CylinderGeometry(r, r, 0.14, 20).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)).translate(c.x, c.y, c.z);
  };
  for (const s of [1, -1]) {
    const m = (v: THREE.Vector3) => new THREE.Vector3(v.x * s, v.y, v.z);
    for (const off of [-0.3, 0.3]) brk.push(disc(m(V(5.2, 4.3, zr)), m(V(7.8, 3.9, zr)), S.DROOT / 2 + 0.45, off), disc(m(V(6.5, -3.6, zr)), m(V(12.5, -2.1, zr)), S.VROOT / 2 + 0.45, off));
  }
  // three long tracts in the white matter, each side: where they lie in a lumbar cross-section (Neuroscience Online, UTHealth Houston, Section 2 ch. 3, opened:
  // the gracile and cuneate fasciculi fill the dorsal column, sacral fibres nearest the midline; the lateral corticospinal tract lies in the lateral
  // column; the lateral spinothalamic tract "more anteriorly and laterally"). Outlines drawn on the first layout's frame, inside the white matter
  const tract = (p: [number, number][]) => merge([plate(loop(mp(p), 30), z0 + 0.05, z1 - 0.22, []), plate(loop(mirror(mp(p)), 30), z0 + 0.05, z1 - 0.22, [])]);
  const gracile = tract([[0.15, 1.0], [0.9, 0.9], [1.9, 2.8], [2.1, 3.6], [1.0, 3.85], [0.15, 3.6]]);
  const lcs = tract([[3.0, 1.2], [3.4, 2.6], [4.6, 2.2], [5.3, 1.4], [5.0, 0.3], [3.7, 0.0]]);
  const lst = tract([[4.4, -0.6], [5.6, 0.0], [6.1, -1.0], [5.2, -2.1], [4.6, -1.8]]);
  const dura = new THREE.CylinderGeometry(1, 1, 3, 48, 1, true).scale(a + 2.2, 1, b + 2).rotateX(Math.PI / 2).translate(0, 0, z0 + 1.5);
  // one reflex arc, on the right, drawn on the cut face: far thicker than life
  const zf = z1 + 0.12, zd = zr + S.DROOT / 2 + 0.1, zv = zr + S.VROOT / 2 + 0.1, zn = zr + S.NERVE / 2 + 0.1, zg = zr + S.DRG[1] / 2 + 0.1, r = 0.09;
  const sens = [tube([V(E, 0.6, zn), V(20, 0.9, zn), V(17.2, 1.3, zd - 0.3), V(14.2, 2.2, zg - 0.3), V(8.6, 3.8, zg - 0.3), V(5.4, 4.3, zd), V(3.4, 3.9, zd - 0.6), V(2.7, 3.2, zf), V(2.2, 1.6, zf), V(2.3, -0.6, zf), V(2.45, -1.55, zf)], r, 6, 6), blob(0.38, 0.38, 0.3, mx(11.2), my(4.2), zg - 0.5, 10), tube([V(11.4, 3.1, zg - 0.05), V(11.3, 3.7, zg - 0.2), V(11.2, 4.2, zg - 0.5)], r, 6, 3), tube([V(2.2, 1.6, zf), V(1.7, 0.9, zf), V(1.45, 0.45, zf)], r * 0.8, 6, 3)];
  const mot = [blob(0.42, 0.42, 0.3, mx(2.5), my(-1.95), zf, 10), tube([V(2.5, -1.95, zf), V(2.9, -2.8, zf), V(3.6, -3.4, zv), V(6.5, -3.6, zv), V(12.5, -2.1, zv), V(17.6, 0.5, zv + 0.3), V(20, 0.2, zn), V(E, -0.1, zn)], r, 6, 6), tube([V(2.5, -1.95, zf), V(2.9, -1.6, zf), V(3.1, -1.2, zf)], r * 0.7, 5, 3), tube([V(2.5, -1.95, zf), V(2.0, -2.3, zf), V(1.7, -2.7, zf)], r * 0.7, 5, 3)];
  const intn = [blob(0.3, 0.3, 0.25, mx(1.4), my(0.2), zf, 10), tube([V(1.4, 0.2, zf), V(1.3, -0.8, zf), V(1.5, -1.9, zf), V(1.75, -2.35, zf)], r * 0.8, 6, 4), blob(0.36, 0.36, 0.28, mx(1.85), my(-2.55), zf, 10)];

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const mm = (v: number) => `${v} mm`;
  const parts: MicroPart[] = [
    { id: 'micro-sc-dorsal', name: 'Dorsal horn', kind: 'grey matter · sensory', cls: 'organ', color: [0.42, 0.3, 0.5], geometry: fin(dorsal), label: at(V(-2.3, 2.6, z1)),
      clue: 'The back arm of the grey butterfly on each side. Incoming sensory fibres end here.',
      description: 'The posterior part of the grey matter on each side: where the sensory (afferent) fibres of the dorsal root end, on interneurons and on the cells whose axons carry pain, temperature and touch up to the brain. Grey matter is cell bodies, dendrites and synapses; in the cord it is on the inside, the reverse of the brain\'s cortex.' },
    { id: 'micro-sc-ventral', name: 'Ventral horn', kind: 'grey matter · motor', cls: 'organ', color: [0.6, 0.3, 0.25], geometry: fin(ventral), label: at(V(-2.6, -1.8, z1)),
      clue: 'The broad front arm of the grey butterfly on each side. It holds the cell bodies of the neurons that drive the skeletal muscles.',
      description: 'The anterior part of the grey matter: the cell bodies of the lower motor neurons, whose axons leave by the ventral root to the skeletal muscles. It is larger at the levels that serve the limbs. Damage to these cells gives a limp (flaccid) paralysis.' },
    { id: 'micro-sc-inter', name: 'Intermediate grey matter', kind: 'interneurons · autonomic cells', cls: 'organ', color: [0.5, 0.4, 0.3], geometry: fin(inter), label: at(V(-1.2, 0.1, z1 - 0.04)),
      clue: 'The middle of the grey butterfly, joining its two sides round the central canal. In the chest levels it holds the first neurons of the sympathetic system.',
      description: 'The grey matter between the horns, with the commissure that joins the two sides. It is mostly interneurons. From T1 to L2 it bulges into a small lateral horn holding the preganglionic neurons of the sympathetic system (thoracolumbar outflow), and at S2 to S4 it holds those of the parasympathetic. This segment is L4, below both, so no lateral horn is drawn: there is none to draw here.' },
    { id: 'micro-sc-white', name: 'White matter', kind: `cord ${mm(S.CORD[0])} × ${mm(S.CORD[1])}`, cls: 'organ', color: [0.45, 0.42, 0.33], geometry: fin(whiteG), label: at(V(-5.2, -1.5, z1 - 0.3)),
      clue: 'The outer part of the cord: bundles of myelinated axons running up to the brain and down from it. The myelin gives it its colour.',
      description: 'Myelinated axons in tracts running the length of the cord: ascending (sensory) tracts to the brain, such as the dorsal columns (fine touch, vibration, position) and the spinothalamic tract (pain, temperature), and descending (motor) tracts from it, such as the corticospinal tract. In the cord the myelin is made by oligodendrocytes; in the roots and nerves, by Schwann cells.' },
    { id: 'micro-sc-gracile', name: 'Gracile fasciculus (dorsal column)', kind: 'ascending · same side · vibration, position', cls: 'organ', color: [0.3, 0.5, 0.95], geometry: fin(gracile), label: at(V(-1.1, 3.2, z1 - 0.22)),
      clue: 'The bundle between the two back horns that carries vibration, position sense and fine touch from the leg up to the medulla, on the side it came in, without crossing in the cord.',
      description: 'The dorsal column at this level: the central processes of the dorsal root ganglion cells, rising on their own side, uncrossed, to the nucleus gracilis in the medulla, where the second neuron crosses into the medial lemniscus. It carries vibration, position (conscious proprioception) and fine, discriminative touch. Fibres that enter low lie nearest the midline; above about T6 the arm\'s fibres add the cuneate fasciculus outside it, so at L4 the dorsal column is all gracile. Cut on one side (a hemisection), vibration and position are lost on the same side below the cut. Its outline is drawn, not measured.' },
    { id: 'micro-sc-lcs', name: 'Lateral corticospinal tract', kind: 'descending · already crossed · voluntary movement', cls: 'organ', color: [0.95, 0.55, 0.15], geometry: fin(lcs), label: at(V(-4.6, 2.0, z1 - 0.22)),
      clue: 'The descending bundle in the side of the cord that carries the commands for voluntary movement from the opposite motor cortex; its fibres crossed in the medulla.',
      description: 'Axons of upper motor neurons from the motor cortex of the other side, which crossed at the pyramidal decussation and descend in the lateral column to the ventral horn of every segment, chiefly through interneurons. Cut in the cord, the same side is weak below the cut, with (after spinal shock) spasticity, brisk reflexes and an up-going toe. Its outline is drawn, not measured: it lies in the back half of the lateral column, beside the dorsal horn.' },
    { id: 'micro-sc-lst', name: 'Lateral spinothalamic tract', kind: 'ascending · crossed in the cord · pain, temperature', cls: 'organ', color: [0.9, 0.25, 0.4], geometry: fin(lst), label: at(V(-5.6, -1.4, z1 - 0.22)),
      clue: 'The ascending bundle in the front of the side of the cord that carries pain and temperature from the opposite side of the body; its fibres crossed within a segment or two of entering.',
      description: 'Axons of second-order neurons of the dorsal horn, which cross in the anterior white commissure within a segment or two of entering (rising a little as they cross) and climb in the front of the lateral column to the thalamus. Pain, temperature and crude touch from the other side of the body. Cut on one side, pain and temperature are lost on the other side, starting a segment or two below the cut. Its outline is drawn, not measured; the dorsal spinocerebellar tract, which lies outside it higher up, has not yet formed at L4 (Clarke\'s nucleus is C8 to L2); the ventral one, from lumbar cells, is not marked.' },
    { id: 'micro-sc-canal', name: 'Central canal', kind: 'cerebrospinal fluid', cls: 'vein', color: [0.2, 0.3, 0.5], geometry: fin(canal), label: at(V(0, 0, z1 + 0.11)),
      clue: 'A fine channel down the very middle of the cord, continuous with the ventricles of the brain and lined by ependymal cells.',
      description: 'The remnant of the hollow of the embryo\'s neural tube: a fine channel of cerebrospinal fluid, lined by ependymal cells and continuous with the fourth ventricle.' },
    { id: 'micro-sc-droot', name: 'Dorsal root', kind: `${mm(S.DROOT)} · sensory fibres in`, cls: 'organ', color: [0.6, 0.52, 0.25], geometry: fin(merge(dr)), label: at(V(-5.2, 4.3, zr + S.DROOT / 2)),
      clue: 'The back root of each spinal nerve. Every fibre in it carries information into the cord.',
      description: 'The posterior root: only sensory (afferent) fibres, entering the cord. Cutting it removes feeling from that segment\'s strip of skin (its dermatome) and leaves movement. (Afferents arrive; efferents exit.)' },
    { id: 'micro-sc-drg', name: 'Dorsal root ganglion', kind: `${mm(S.DRG[0])} × ${mm(S.DRG[1])}`, cls: 'organ', color: [0.65, 0.4, 0.15], geometry: fin(merge(drg)), label: at(V(-G.x, G.y + 0.4, G.z + S.DRG[1] / 2)),
      clue: 'A swelling on the back root, outside the cord. It holds the cell bodies of all the sensory neurons of that nerve, and there are no synapses in it.',
      description: 'A swelling on the dorsal root that holds the cell bodies of the sensory neurons. Each is pseudounipolar: one process that splits, one branch to the skin, muscle or organ and the other into the cord. There are no synapses here. The ganglion is part of the peripheral nervous system; its cells come from the neural crest.' },
    { id: 'micro-sc-vroot', name: 'Ventral root', kind: `${mm(S.VROOT)} · motor fibres out`, cls: 'organ', color: [0.45, 0.5, 0.25], geometry: fin(merge(vr)), label: at(V(-6.5, -3.6, zr + S.VROOT / 2)),
      clue: 'The front root of each spinal nerve. Every fibre in it carries commands out of the cord, to muscles and (through ganglia) to glands and organs.',
      description: 'The anterior root: motor (efferent) fibres leaving the cord, the axons of the ventral horn cells and, at some levels, autonomic preganglionic fibres. It has no ganglion.' },
    { id: 'micro-sc-nerve', name: 'Spinal nerve', kind: `${mm(S.NERVE)} · mixed`, cls: 'organ', color: [0.62, 0.55, 0.2], geometry: fin(merge(nerve)), label: at(V(-21, 0.4, zr + S.NERVE / 2)),
      clue: 'Formed where the two roots join, so it carries fibres going both ways. There are 31 pairs.',
      description: 'The two roots join into a mixed nerve, sensory and motor, which leaves between two vertebrae and at once divides into a small dorsal ramus (to the back) and a large ventral ramus (to the limbs and the front of the trunk). 31 pairs: 8 cervical, 12 thoracic, 5 lumbar, 5 sacral, 1 coccygeal.' },
    { id: 'micro-sc-break', name: 'Break: roots cut short', kind: 'more than 10 cm left out', cls: 'organ', color: [0.85, 0.85, 0.82], geometry: fin(merge(brk)), label: at(V(-6.5, 5.6, zr + S.DROOT / 2)),
      description: 'The cord ends at about the L1-L2 vertebrae, so this L4 segment lies at about the T11-T12 vertebrae. Its dorsal and ventral roots run down more than ten centimetres in the cauda equina, in the subarachnoid space, to the L4 dorsal root ganglion and spinal nerve in the L4-L5 intervertebral foramen (Moore, Clinically Oriented Anatomy, ch. 4). Here they are cut short at these marks and the ganglion is drawn beside the segment. That is why a disc that bulges at L4-L5 presses on roots far below the segment they come from, and why damage in the lower canal (cauda equina syndrome) affects many roots at once.' },
    { id: 'micro-sc-dura', name: 'Dura mater', kind: 'outer covering, cut back', cls: 'organ', color: [0.36, 0.34, 0.4], geometry: fin(dura), open: true, label: at(V(-(a + 2.2) * 0.7, (b + 2) * 0.72, z0 + 3)),
      clue: 'The tough outermost of the three coverings of the cord and brain.',
      description: 'The outermost and toughest of the three meninges: dura mater, arachnoid mater, pia mater. The cerebrospinal fluid is in the subarachnoid space, between the arachnoid and the pia, which clings to the cord. Outside the dura, in the spinal canal, is the epidural space. Only the dura is drawn, cut back.' },
    { id: 'micro-sc-sensory', name: 'Sensory neuron', kind: 'drawn far thicker than life', cls: 'organ', color: [0.1, 0.3, 0.8], geometry: fin(merge(sens)), label: at(V(8.6, 3.8, zg - 0.3 + r)),
      clue: 'The first cell of a reflex: it runs from a stretch receptor in the muscle, past its own cell body in the ganglion, into the back of the cord, and straight on to the front horn.',
      description: 'The afferent limb of the knee-jerk reflex. A stretch receptor (muscle spindle) in the quadriceps fires; the impulse passes the cell body in the dorsal root ganglion, enters by the dorsal root, and the axon synapses directly on a motor neuron of the same muscle. One synapse: a monosynaptic reflex. A branch also excites an interneuron, and others carry the news up to the brain. The fibre is drawn about a hundred times too thick to be seen.' },
    { id: 'micro-sc-motor', name: 'Motor neuron', kind: 'drawn far thicker than life', cls: 'organ', color: [0.8, 0.1, 0.08], geometry: fin(merge(mot)), label: at(V(6.5, -3.6, zv + r)),
      clue: 'The last cell of a reflex: its body is in the front horn, and its axon leaves by the front root to end on muscle fibres, where it releases acetylcholine.',
      description: 'The efferent limb: an alpha motor neuron with its cell body in the ventral horn. Its axon leaves by the ventral root and ends on muscle fibres at neuromuscular junctions (acetylcholine). The muscle that was stretched contracts: the knee jerks, without the brain. Drawn about a hundred times too thick.' },
    { id: 'micro-sc-interneuron', name: 'Interneuron', kind: 'drawn far thicker than life', cls: 'organ', color: [0.1, 0.55, 0.2], geometry: fin(merge(intn)), label: at(V(1.4, 0.2, zf + 0.25)),
      clue: 'A cell that lies wholly inside the grey matter. In the knee jerk it is inhibitory: it quiets the motor neurons of the opposing muscle so that the leg can move.',
      description: 'A neuron that lies wholly within the grey matter. In this reflex an inhibitory interneuron, excited by the sensory fibre, silences the motor neuron of the antagonist muscle (the hamstrings) so that it relaxes as the quadriceps contracts: reciprocal inhibition. Withdrawal reflexes (from pain) always pass through interneurons: they are polysynaptic.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size in every direction. ${S.LEN} mm of cord at L4, ${S.CORD[0]} mm wide and ${S.CORD[1]} mm front to back: the lumbar enlargement, the level of the knee jerk this scene runs. Back (dorsal) is up. The cervical enlargement is wider (about 13 mm at C5) and the thoracic cord narrower (8.3 by 6.3 mm at T8).`,
    'The three neurons of the reflex are not to scale: their fibres are drawn about a hundred times too thick, and one of each stands for thousands. Everything else is to scale.',
    `Simplified: the grey matter is divided into horns by smooth outlines; the many rootlets by which each root joins the cord, the arachnoid and pia, and the vessels are not drawn. The roots are drawn short: the cord ends at about the L1-L2 vertebrae, so the L4 segment lies at about T11-T12 and its roots run down more than ten centimetres in the cauda equina to their ganglion and spinal nerve at the L4-L5 intervertebral foramen. The outlines were first drawn for a cord 13 by 8 mm and are scaled with this one; the ventral horns are then drawn ${Math.round((VENTRAL_WIDE_DRAWN - 1) * 100)} per cent wider still, because the lumbar enlargement holds the large motor pools of the leg (a drawing choice, not a measurement). There is proportionally more grey matter and less white matter here than in the neck, since fewer long tracts are passing.`,
    'Three tracts are marked on each side, where a hemisection (Brown-Séquard) would cut them: the gracile fasciculus (vibration, position: same side), the lateral corticospinal tract (movement: same side, crossed in the medulla) and the lateral spinothalamic tract (pain, temperature: from the other side, crossed in the cord). Cut one half of the cord and the same side loses strength, vibration and position below the cut; the other side loses pain and temperature from a segment or two below it. Their outlines are drawn from a textbook diagram (Neuroscience Online, UTHealth Houston), not measured; the other tracts are not marked.',
    'A real one: the motor neuron here is drawn. The traced shape of a real motor neuron (of a rat\'s cord) is in the scene "Real neurons: five traced cells".',
  ];
  return { parts, facts };
}

/**
 * The knee jerk, as motion: a diagram of the order of events on the three drawn neurons of the scene. One time is from
 * a source (tap to the start of the muscle's answer); how that time is shared between the steps is not, so the steps
 * are shown at lengths chosen for reading and the motion is labelled 'schematic'.
 */
const REFLEX = {
  /** from the tap on the patellar tendon to the start of the answer in the thigh muscle (rectus femoris, surface EMG), ms. measured: 17.68 +/- 3.708 ms in the younger group (mean age 23.8) and 20.92 +/- 3.013 ms in the older (mean age 59.8), 40 healthy people in all (Khatun et al. 2025, Front Neurol 15:1522121; https://pmc.ncbi.nlm.nih.gov/articles/PMC11822941/). Read through a machine summary of the full text, not line by line */
  LATENCY_MS: 18,
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 14,
};
function reflexArc(): Motion {
  const zr = S.LEN / 2 - S.DROOT / 2 - 0.15, zf = S.LEN / 2 + 0.12, zd = zr + S.DROOT / 2 + 0.1, zv = zr + S.VROOT / 2 + 0.1, zn = zr + S.NERVE / 2 + 0.1, zg = zr + S.DRG[1] / 2 + 0.1, E = 23, o = 0.12;
  // the same points the three neurons are built through, a little in front of them
  const M = (p: Vec3[]): Vec3[] => p.map(([x, y, z]) => [mx(x), my(y), z]);
  const inPath: Vec3[] = M([[E, 0.6, zn + o], [20, 0.9, zn + o], [17.2, 1.3, zd - 0.3 + o], [14.2, 2.2, zg - 0.3 + o], [8.6, 3.8, zg - 0.3 + o], [5.4, 4.3, zd + o], [3.4, 3.9, zd - 0.6 + o], [2.7, 3.2, zf + o], [2.2, 1.6, zf + o], [2.3, -0.6, zf + o], [2.45, -1.55, zf + o]]);
  const side: Vec3[] = M([[2.2, 1.6, zf + o], [1.7, 0.9, zf + o], [1.45, 0.45, zf + o]]);
  const inter: Vec3[] = M([[1.4, 0.2, zf + o], [1.3, -0.8, zf + o], [1.5, -1.9, zf + o], [1.75, -2.35, zf + o]]);
  const outPath: Vec3[] = M([[2.5, -1.95, zf + o], [2.9, -2.8, zf + o], [3.6, -3.4, zv + o], [6.5, -3.6, zv + o], [12.5, -2.1, zv + o], [17.6, 0.5, zv + 0.3 + o], [20, 0.2, zn + o], [E, -0.1, zn + o]]);
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.8): Track => ({ kind: 'keys', part, glow: 0.7, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const arc: [Vec3, Vec3] = [[mx(-1), my(-5.5), 0], [mx(24.5), my(6.5), 5]], horn: [Vec3, Vec3] = [[0, my(-4), 3], [mx(7), my(4.8), 5]];
  const ms = REFLEX.LATENCY_MS;
  return {
    kind: 'schematic', seconds: ms / 1000, shown: REFLEX.SHOWN_DRAWN, loop: true, span: 'From the tap on the tendon to the start of the kick', uneven: true,
    units: { per: S.U, origin: [0, 1.2, 0] },
    note: 'A diagram of the order of events in the knee-jerk reflex, drawn on the three neurons of this scene. The dots are markers for where the nerve impulse has got to; they are drawn, not tracked, and far larger than an axon. The one time from a source is the whole delay, measured from the tap to the first electrical answer of the thigh muscle in healthy people (Khatun and others 2025).',
    scale: `From the tap to the muscle's answer takes about ${ms} ms in healthy young adults (about 21 ms in older ones). Almost all of it is the journey along the nerve to the cord and back; the steps are not shown at their true shares of that time, and the muscle and its receptor lie outside the picture.`,
    phases: [
      { at: 0, name: 'The tendon is tapped', frame: arc,
        text: 'The tap stretches the quadriceps muscle for an instant. Stretch receptors inside the muscle (muscle spindles) are pulled, and the sensory neuron wrapped round them fires. The receptor and the muscle are in the thigh, outside this picture; the impulse enters from the right, along the spinal nerve.' },
      { at: 0.12, name: 'In by the dorsal root', frame: arc,
        text: 'The impulse runs toward the cord in the sensory (afferent) neuron. Its cell body sits in the dorsal root ganglion, off to the side of the fibre, and the fibre enters the cord by the dorsal root: sensory in at the back. A sensory neuron has no synapse in the ganglion.' },
      { at: 0.44, name: 'One synapse in the ventral horn', frame: horn,
        text: 'In the grey matter the sensory fibre ends directly on a motor neuron of the same muscle and excites it. One synapse and two neurons: a monosynaptic reflex, the fastest kind. No signal from the brain is needed, though a branch also carries the news upward.' },
      { at: 0.56, name: 'The opposing muscle is switched off', frame: horn,
        text: 'At the same moment a side branch of the sensory fibre excites an inhibitory interneuron, which holds down the motor neuron of the hamstrings, the muscle that would oppose the kick. This is reciprocal inhibition, and it adds a second synapse to that path.' },
      { at: 0.66, name: 'Out by the ventral root', frame: arc,
        text: 'The motor (efferent) neuron fires. Its axon leaves the cord by the ventral root: motor out at the front. The two roots join into the spinal nerve, which is why a spinal nerve is mixed and each root is not.' },
      { at: 0.88, name: 'The muscle contracts', frame: arc,
        text: `At the neuromuscular junction the motor neuron releases acetylcholine, the quadriceps contracts and the leg kicks. The muscle's first electrical answer comes about ${ms} ms after the tap. A reflex is tested because it needs every link: receptor, sensory fibre, cord segment (L2 to L4 for the knee, chiefly L4, the segment drawn here), motor fibre and muscle.` },
    ],
    tracks: [
      { kind: 'flow', name: 'Impulse in the sensory neuron (a marker)', paths: [inPath], count: 4, radius: 0.24, colors: [[1, 0.85, 0.2]], emit: [0.12, 0.15], life: 0.3, brightness: 1.6 },
      lit('Sensory neuron', [0.35, 0.65, 1], 0.1, 0.16, 0.44, 0.52),
      { kind: 'flow', name: 'Impulse in its side branch (a marker)', paths: [side], count: 2, radius: 0.2, colors: [[1, 0.85, 0.2]], emit: [0.5, 0.51], life: 0.06, brightness: 1.6 },
      lit('Interneuron', [0.3, 1, 0.45], 0.54, 0.58, 0.7, 0.78),
      { kind: 'flow', name: 'Impulse in the inhibitory interneuron (a marker)', paths: [inter], count: 3, radius: 0.2, colors: [[0.3, 1, 0.5]], emit: [0.57, 0.59], life: 0.08, brightness: 1.5 },
      lit('Motor neuron', [1, 0.45, 0.3], 0.44, 0.5, 0.9, 0.98),
      { kind: 'flow', name: 'Impulse in the motor neuron (a marker)', paths: [outPath], count: 4, radius: 0.24, colors: [[1, 0.85, 0.2]], emit: [0.66, 0.69], life: 0.2, brightness: 1.6 },
    ],
  };
}

export const scene: MicroScene = {
  key: 'cord', title: 'Spinal cord (L4) and the knee jerk', view: [0.2, 0.3, 1], study: ['nervous'], organ: ['Spine'], build: cord, motion: reflexArc(),
  names: ["Dorsal horn", "Ventral horn", "Intermediate grey matter", "White matter", "Gracile fasciculus (dorsal column)", "Lateral corticospinal tract", "Lateral spinothalamic tract", "Central canal", "Dorsal root", "Dorsal root ganglion", "Ventral root", "Spinal nerve", "Break: roots cut short", "Dura mater", "Sensory neuron", "Motor neuron", "Interneuron"],
  of: (o) => ofCord(o),
  blurb: 'A lumbar segment of the spinal cord (L4, the level of the knee jerk) cut across: grey and white matter with three long tracts marked, the two roots and the ganglion of its spinal nerve, and the three neurons of the reflex.',
};
