import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, box, type MicroPart, type MicroScene, type Key, type Motion, type Vec3 } from './kit.ts';

/**
 * Intramembranous ossification: a slab of the embryonic skull vault where a flat bone is forming straight from
 * mesenchyme, with no cartilage model. The skin side is up, the brain side down; the slab is cut so that the cells stand
 * on its front face. In micrometres, then enlarged by one factor. "measured": checked against the source named; a
 * constant with neither word is a choice made for the drawing (named _DRAWN).
 */
const IM = {
  /** metres of the scene per micrometre: 400 times life size */
  U: 4e-4,
  /** lacuna with its osteocyte, length and width. measured: as in the Bone scene (bone.ts): lacunae about 15 um in their largest dimension, human lacunae about 14-25 um long and 5-10 um wide (Repp et al. 2017, Bone Reports, PMC5369863) */
  LACUNA: [20, 9] as [number, number],
  /** capillary. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
  /** when it begins: the week of embryonic life in which ossification (by either path) starts. measured: "By the sixth or seventh week of embryonic life, the actual process of bone development, ossification (osteogenesis), begins" (OpenStax Anatomy and Physiology 2e, 6.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/6-4-bone-formation-and-development) */
  START_WEEK: [6, 7] as [number, number],
  /** how soon osteoid hardens. measured: osteoid "calcifies (hardens) within a few days as mineral salts are deposited on it" (OpenStax 6.4, as above) */
  CALCIFY_DAYS: 'a few days',
  /** the slab: width, height and depth. Drawn */
  SLAB_DRAWN: [600, 300, 160] as [number, number, number],
  /** a strut of woven bone, across; the osteoid on a new strut. Drawn: no thickness of embryonic skull trabeculae was found in the sources opened */
  STRUT_DRAWN: 22, OSTEOID_DRAWN: 6,
  /** a mesenchymal cell's body (length, height) and its processes; an osteoblast. Drawn (osteoblasts are drawn 12 um in the Bone remodelling scene too) */
  MESENCHYME_DRAWN: [14, 8] as [number, number], PROCESS_DRAWN: 16, OSTEOBLAST_DRAWN: 12,
  /** the periosteum's fibrous layer, and each later plate of compact bone, thick. Drawn */
  PERIOSTEUM_DRAWN: 16, TABLE_DRAWN: 18,
};

/** the struts of the woven bone: a branching net radiating from the centre of ossification, in the plane of the bone */
function net(rand: () => number, W: number) {
  const nodes: THREE.Vector3[] = [], links: [number, number][] = [];
  const cols = 10, rows = 4, dx = (W - 120) / (cols - 1), dy = 34;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) nodes.push(V(-(W - 120) / 2 + i * dx + (rand() - 0.5) * 18, -((rows - 1) * dy) / 2 + j * dy + (rand() - 0.5) * 14, 0));
  const id = (i: number, j: number) => i * rows + j;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (i < cols - 1) links.push([id(i, j), id(i + 1, j)]);                 // along the plane of the bone: the struts radiate from the centre
    if (j < rows - 1 && rand() < 0.55) links.push([id(i, j), id(i, j + 1)]);  // cross-ties
  }
  return { nodes, links };
}

function intramembranous() {
  const { U } = IM, rand = rng(83), [W, H, Dp] = IM.SLAB_DRAWN, D = Dp / 2, zf = D;
  // the mesenchyme: loose embryonic connective tissue, the matrix the cells lie in
  const mes = box(-W / 2, -H / 2, -D, W / 2, H / 2, D - 1);
  const { nodes, links } = net(rand, W), r = IM.STRUT_DRAWN / 2;
  // the struts: mineralised in the middle (the oldest bone, nearest the centre), still osteoid at the growing edges
  const woven: THREE.BufferGeometry[] = [], osteoid: THREE.BufferGeometry[] = [], blasts: THREE.BufferGeometry[] = [], ocy: THREE.BufferGeometry[] = [];
  const EDGE = W * 0.3;
  for (const [a, b] of links) {
    const p = nodes[a].clone().setZ(zf - 2), q = nodes[b].clone().setZ(zf - 2), mid = p.clone().add(q).multiplyScalar(0.5), edge = Math.abs(mid.x) > EDGE;
    (edge ? osteoid : woven).push(stick(p, q, edge ? r * 0.8 : r, 10, true));
    const d = q.clone().sub(p), len = d.length(), n = V(-d.y, d.x, 0).normalize();
    // a seam of osteoid along each side of an older strut, seen on the cut face
    if (!edge) for (const side of [-1, 1]) { const o = n.clone().multiplyScalar(side * (r + IM.OSTEOID_DRAWN / 2 - 1)); osteoid.push(stick(p.clone().add(o), q.clone().add(o), IM.OSTEOID_DRAWN / 2, 6, true)); }
    // osteoblasts in a row along each side of the strut, on the cut face
    for (let s = 10; s < len - 6; s += 15) for (const side of [-1, 1]) if (rand() < 0.8) { const c = p.clone().addScaledVector(d, s / len).addScaledVector(n, side * (r + IM.OSTEOID_DRAWN + IM.OSTEOBLAST_DRAWN / 2 - 1)); blasts.push(blob(IM.OSTEOBLAST_DRAWN / 2, IM.OSTEOBLAST_DRAWN / 2.4, IM.OSTEOBLAST_DRAWN / 2, c.x, c.y, zf + 1, 8)); }
    // osteocytes walled into the mineralised struts, lying along them
    if (!edge && len > 30) { const c = p.clone().addScaledVector(d, 0.3 + rand() * 0.4), ang = Math.atan2(d.y, d.x); ocy.push(blob(IM.LACUNA[0] / 2, IM.LACUNA[1] / 2, 3, 0, 0, 0, 8).rotateZ(ang).translate(c.x, c.y, zf + r * 0.6)); }
  }
  for (const nd of nodes) if (Math.abs(nd.x) <= EDGE + 20) woven.push(blob(r * 1.2, r * 1.2, r, nd.x, nd.y, zf - 2, 10));
  // mesenchymal cells: star-shaped, scattered through the rest of the slab, each with a few long processes
  const mcells: THREE.BufferGeometry[] = [];
  const clear = (x: number, y: number) => nodes.every((nd) => Math.hypot(nd.x - x, nd.y - y) > 28);
  for (let k = 0, tries = 0; k < 46 && tries < 900; tries++) {
    const x = -W / 2 + 16 + rand() * (W - 32), y = -H / 2 + 14 + rand() * (H - 28);
    if (!clear(x, y) || Math.abs(y) > H / 2 - 40) continue;
    k++;
    const [ml, mh] = IM.MESENCHYME_DRAWN, a0 = rand() * Math.PI;
    mcells.push(blob(ml / 2, mh / 2, mh / 2, 0, 0, 0, 8).rotateZ(a0).translate(x, y, zf + 1));
    for (let j = 0; j < 3; j++) { const a = a0 + j * 2.1 + rand() * 0.5; mcells.push(stick(V(x, y, zf + 1), V(x + Math.cos(a) * IM.PROCESS_DRAWN, y + Math.sin(a) * IM.PROCESS_DRAWN, zf + 1), 1.1, 5)); }
  }
  // the first cluster: mesenchymal cells crowded at the centre of ossification, turning into osteoprogenitor cells
  const centre: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 34; k++) { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 62; centre.push(blob(6.5, 5.5, 5, Math.cos(a) * d * 1.5, Math.sin(a) * d * 0.7, zf + 3, 8)); }
  // capillaries: in among the struts (they will become the red marrow of the diploë), and above and below
  const caps: THREE.BufferGeometry[] = [];
  for (const y of [-17, 17]) caps.push(tube(Array.from({ length: 9 }, (_, k) => V(-W / 2 + 10 + (k * (W - 20)) / 8, y + (k % 2 ? 6 : -6), zf + 1)), IM.CAP / 2, 7, 4));
  for (const y of [-H / 2 + 48, H / 2 - 48]) caps.push(tube(Array.from({ length: 7 }, (_, k) => V(-W / 2 + 10 + (k * (W - 20)) / 6, y + (k % 2 ? 5 : -5), zf + 1)), IM.CAP / 2, 7, 4));
  // the periosteum forming on both faces of the new bone, and its inner layer of bone-forming cells
  const yPo = 92, P = IM.PERIOSTEUM_DRAWN;
  const peri = merge([box(-W / 2, yPo, -D, W / 2, yPo + P, D + 1), box(-W / 2, -yPo - P, -D, W / 2, -yPo, D + 1)]);
  const osteogenic: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) for (let x = -W / 2 + 12; x < W / 2 - 8; x += 18) osteogenic.push(blob(7, 3.2, 5, x + (rand() - 0.5) * 4, s * (yPo - 4), zf + 2, 8));
  // later: plates of compact bone laid under the periosteum on both faces: the outer and inner tables, the spongy bone between them the diploë
  const T = IM.TABLE_DRAWN, tables = merge([box(-W / 2, yPo - 8 - T, -D, W / 2, yPo - 8, D), box(-W / 2, -yPo + 8, -D, W / 2, -yPo + 8 + T, D)]);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const parts: MicroPart[] = [
    { id: 'micro-im-mes', name: 'Mesenchyme', kind: 'embryonic connective tissue', cls: 'organ', color: [0.22, 0.25, 0.3], geometry: fin(mes), label: at(V(-W / 2 + 40, H / 2 - 24, D)),
      clue: 'The loose embryonic tissue the flat bones of the skull are made straight from, with no cartilage model in between.',
      description: 'Loose embryonic connective tissue (mesenchyme), here a sheet between the skin and the brain where a flat bone of the skull vault will form. In intramembranous ossification compact and spongy bone develop straight from it; in endochondral ossification (the long bones and the base of the skull) the mesenchyme first makes a model of hyaline cartilage that bone then replaces.' },
    { id: 'micro-im-mcells', name: 'Mesenchymal cells', kind: `star-shaped · drawn ${IM.MESENCHYME_DRAWN[0]} µm`, cls: 'organ', color: [0.85, 0.5, 0.3], geometry: fin(merge(mcells)), label: at(V(-W / 2 + 60, -H / 2 + 40, zf + 4)),
      clue: 'Undifferentiated star-shaped cells with long processes. Some will become capillaries, others bone-forming cells.',
      description: 'Undifferentiated cells of the mesenchyme, star-shaped, touching one another by long processes. They gather together and begin to specialise: some become the cells of capillaries, others osteogenic (osteoprogenitor) cells and then osteoblasts. The same cells round the growing edge go on differentiating into new osteoblasts as the bone spreads.' },
    { id: 'micro-im-centre', name: 'Ossification centre', kind: 'a cluster of osteoprogenitor cells', cls: 'gland', color: [0.95, 0.72, 0.3], geometry: fin(merge(centre)), label: at(V(40, 46, zf + 8)),
      clue: 'A crowd of cells where the mesenchyme has gathered: the first bone-forming cells of a flat bone appear here.',
      description: 'Where the mesenchymal cells crowd together and differentiate, osteogenic cells and then osteoblasts appear in a cluster: the centre of ossification. Each flat bone of the vault starts from one or more such centres and spreads outward from them, which is why the bone first grows as struts radiating from a point.' },
    { id: 'micro-im-caps', name: 'Capillaries', kind: `${IM.CAP} µm across`, cls: 'artery', color: [0.78, 0.14, 0.12], geometry: fin(merge(caps)), label: at(V(W / 2 - 60, H / 2 - 48, zf)),
      clue: 'Vessels that grow in among the new bone; crowded between its struts, they become the red marrow.',
      description: 'Capillaries form in the mesenchyme (some of its cells become their walls), and bone is laid round them: osteoid secreted around the capillaries gives a lattice of struts. Crowded by the growing struts, the vessels between them later condense into red marrow, in the spongy bone (the diploë) between the two plates of a skull bone.' },
    { id: 'micro-im-osteoid', name: 'Osteoid', kind: `unmineralised matrix · drawn ${IM.OSTEOID_DRAWN} µm seam`, cls: 'organ', color: [0.85, 0.72, 0.38], geometry: fin(merge(osteoid)), label: at(V(EDGE + 70, 0, zf + 6)),
      clue: 'The fresh, soft collagen matrix that bone-forming cells lay down first; mineral is added to it within days.',
      description: `Uncalcified bone matrix, mostly type I collagen, secreted by the osteoblasts. It calcifies (hardens) within ${IM.CALCIFY_DAYS} as mineral salts (calcium phosphate, as hydroxyapatite) are deposited on it. At the growing edges the newest struts are still osteoid; on the older struts it is a thin seam under the osteoblasts.` },
    { id: 'micro-im-woven', name: 'Woven bone (trabeculae)', kind: `struts · drawn ${IM.STRUT_DRAWN} µm`, cls: 'bone', color: [0.55, 0.46, 0.32], geometry: fin(merge(woven)), label: at(V(-60, -17, zf + r)),
      clue: 'Thin mineralised struts radiating from the centre: the first bone, with its collagen laid down in no particular order.',
      description: 'The first bone: struts (trabeculae) of mineralised matrix radiating from the centre of ossification and joining into a lattice. It is woven bone, its collagen laid down quickly and irregularly, with many cells; later it is remodelled into lamellar bone. The lattice becomes the spongy bone between the two plates of the skull bone.' },
    { id: 'micro-im-blasts', name: 'Osteoblasts', kind: `lining the struts · drawn ${IM.OSTEOBLAST_DRAWN} µm`, cls: 'gland', color: [0.3, 0.66, 0.46], geometry: fin(merge(blasts)), label: at(V(-150, 30, zf + 6)),
      clue: 'Rows of cells along each new strut, secreting the matrix that it is made of.',
      description: 'Osteoblasts, differentiated from the osteogenic cells, line the struts in rows and secrete osteoid on them. The mineralised matrix grows round some of them and traps them, and new osteoblasts keep differentiating from the mesenchyme round the struts, so the struts thicken and lengthen.' },
    { id: 'micro-im-ocy', name: 'Osteocytes (trapped)', kind: `in lacunae · ${IM.LACUNA[0]} by ${IM.LACUNA[1]} µm`, cls: 'vein', color: [0.3, 0.25, 0.55], geometry: fin(merge(ocy)), label: at(V(-20, 20, zf + r + 4)),
      clue: 'Bone-forming cells that have been walled in by the matrix they made, and now live in small spaces inside the struts.',
      description: 'Osteoblasts walled in by the matrix they secreted, once it calcifies, become osteocytes. Each lies in a lacuna, touching its neighbours through fine canals (canaliculi), and no longer makes much matrix; it maintains the bone and senses strain.' },
    { id: 'micro-im-osteogenic', name: 'Osteogenic layer of the periosteum', kind: 'inner layer: bone-forming cells', cls: 'gland', color: [0.46, 0.72, 0.5], geometry: fin(merge(osteogenic)), label: at(V(W / 2 - 120, yPo - 4, zf + 6)),
      clue: 'A layer of bone-forming cells on the surface of the new bone, under its fibrous covering, that lays compact bone on the outside.',
      description: 'Osteoblasts on the surfaces of the new spongy bone become the inner, osteogenic layer of the periosteum. They lay down a protective layer of compact bone on each face (the outer and inner tables), and later make the bone thicker (appositional growth) and repair it after a fracture.' },
    { id: 'micro-im-peri', name: 'Periosteum (fibrous layer)', kind: `drawn ${IM.PERIOSTEUM_DRAWN} µm`, cls: 'ligament', color: [0.45, 0.36, 0.3], geometry: fin(peri), label: at(V(-W / 2 + 70, yPo + IM.PERIOSTEUM_DRAWN, D)),
      clue: 'The tough covering that forms on each face of the new bone, from mesenchyme condensed round it.',
      description: 'The mesenchyme on each face of the new bone condenses into the periosteum: an outer fibrous layer of dense connective tissue and the inner osteogenic layer. In the skull, the periosteum of the inner surface is the outer (periosteal) layer of the dura mater, and that of the outer surface is the pericranium.' },
    { id: 'micro-im-tables', name: 'Compact bone (outer and inner tables)', kind: `later · drawn ${IM.TABLE_DRAWN} µm`, cls: 'bone', color: [0.5, 0.42, 0.3], geometry: fin(tables), label: at(V(W / 2 - 60, -yPo + 8 + IM.TABLE_DRAWN, D)),
      clue: 'Plates of dense bone laid on both faces of the spongy lattice, giving a skull bone its sandwich structure.',
      description: 'Compact bone laid by the periosteum superficial to the trabecular bone on both faces: the outer and inner tables of a skull bone. The spongy bone with red marrow between them is the diploë. At birth this is not finished: the skull is not fully ossified and the fontanelles and sutures are open, so the skull can deform during birth.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The osteocytes' lacunae (${IM.LACUNA[0]} by ${IM.LACUNA[1]} µm) and the capillaries (${IM.CAP} µm) are drawn to their measured sizes; the struts, the osteoid seam, the periosteum and the plates are drawn.`,
    'Shown in its finished state: the motion builds it up step by step, from the gathering of the mesenchyme to the plates of compact bone. The struts lie in one plane, radiating from one centre; a real flat bone has struts in every direction and often more than one centre.',
    'Contrast with endochondral ossification (the Growth plate scene): there, bone replaces a model of hyaline cartilage, and a long bone lengthens at a growth plate; here there is no cartilage at any stage, and the bone grows by spreading at its edges and by being added to on its faces.',
  ];
  return { parts, facts };
}

/** The steps of intramembranous ossification (OpenStax 6.4, Figure 6.16), as motion. Their order is from the source; the
 *  time each step is given is not to scale, and the looks are drawn. */
const IMM = {
  /** the seconds it plays in. Chosen */
  SHOWN: 36,
  /** the stretch of life the sequence covers, in weeks: from the start of ossification to birth (it goes on after). Chosen for the statement of time scale */
  WEEKS_DRAWN: 34,
};
function steps(): Motion {
  const pivot: Vec3 = [0, 0, IM.SLAB_DRAWN[2] / 2];
  const grow = (from: number, to: number, extra: Partial<Key> = {}): Key[] => [{ at: 0, show: false, scale: [0.06, 0.35, 1] }, { at: from, show: true, scale: [0.06, 0.35, 1], ...extra }, { at: to, scale: [1, 1, 1], ease: 'out' }];
  const appear = (from: number, glow = false): Key[] => [{ at: 0, show: false, ...(glow ? { color: [1, 0.95, 0.6] as Vec3, tint: 0 } : {}) }, { at: from, show: true, ...(glow ? { tint: 0.6 } : {}) }, ...(glow ? [{ at: Math.min(1, from + 0.12), tint: 0 }] : [])];
  return {
    kind: 'schematic', seconds: IMM.WEEKS_DRAWN * 7 * 86400, shown: IMM.SHOWN, loop: false, uneven: true, span: 'A flat bone of the skull forming',
    units: { per: IM.U, origin: [0, 1.2, 0] },
    note: 'A diagram of the four steps of intramembranous ossification in the order OpenStax gives them (6.4, Figure 6.16): mesenchyme gathers into a centre of ossification; osteoid traps osteoblasts, which become osteocytes; trabeculae and the periosteum form; compact bone forms on both faces and the crowded vessels become red marrow. How the cells look and how fast the struts spread are drawn.',
    scale: `Not to one time scale: the steps are given about equal time so each can be read. In life ossification starts in the sixth or seventh week of the embryo; the osteoid of each strut hardens within ${IM.CALCIFY_DAYS}; the skull vault is still not fully ossified at birth, and the flat bones of the face are the last to finish, at the end of the adolescent growth spurt.`,
    phases: [
      { at: 0, name: 'Mesenchyme gathers: the centre of ossification', look: ['Ossification centre', 'Mesenchymal cells'],
        text: `From about the ${IM.START_WEEK[0]}th or ${IM.START_WEEK[1]}th week of the embryo (the clavicle, the first bone of the body to ossify and also intramembranous, from the 5th), in the sheets of mesenchyme that will be the skull vault, mesenchymal cells crowd together and differentiate: some become capillaries, others osteogenic cells and then osteoblasts, in a cluster called a centre of ossification. There is no cartilage model.` },
      { at: 0.2, name: 'Osteoblasts lay osteoid', look: ['Osteoid', 'Osteoblasts'],
        text: `The osteoblasts secrete osteoid, the uncalcified matrix (mostly type I collagen), round the capillaries, in struts that spread outward from the centre. Within ${IM.CALCIFY_DAYS} it calcifies as calcium phosphate is deposited on it.` },
      { at: 0.4, name: 'Osteoblasts trapped: osteocytes', look: ['Osteocytes (trapped)', 'Woven bone (trabeculae)'],
        text: 'The hardening matrix walls in some of the osteoblasts; once trapped they are osteocytes, in lacunae, linked by canaliculi. New osteoblasts keep differentiating from the mesenchyme round the struts, which join into a lattice of woven bone.' },
      { at: 0.58, name: 'Trabeculae and periosteum form', look: ['Periosteum (fibrous layer)', 'Osteogenic layer of the periosteum'],
        text: 'The lattice of trabeculae grows, and the mesenchyme on its two faces condenses into the periosteum; the osteoblasts on the surface of the spongy bone become its inner, osteogenic layer.' },
      { at: 0.76, name: 'Compact plates and red marrow', look: ['Compact bone (outer and inner tables)', 'Capillaries'],
        text: 'The periosteum lays compact bone superficial to the trabecular bone on both faces: the outer and inner tables of a skull bone. The trabecular bone crowds the vessels between its struts, which condense into red marrow, in the spongy bone between the plates (the diploë). At birth the vault is still incomplete: fontanelles and open sutures let the skull deform in the birth canal.' },
    ],
    tracks: [
      { kind: 'keys', part: 'Ossification centre', glow: 0.6, keys: [{ at: 0, show: true, color: [1, 0.85, 0.4], tint: 0 }, { at: 0.06, tint: 0.7 }, { at: 0.2, tint: 0.2 }, { at: 0.3, show: false }] },
      { kind: 'keys', part: 'Osteoid', pivot, glow: 0.3, keys: grow(0.18, 0.5, { color: [1, 0.95, 0.6], tint: 0.6 }).concat([{ at: 0.6, tint: 0 }]) },
      { kind: 'keys', part: 'Osteoblasts', pivot, keys: grow(0.18, 0.5) },
      { kind: 'keys', part: 'Woven bone (trabeculae)', pivot, keys: grow(0.3, 0.55) },
      { kind: 'keys', part: 'Osteocytes (trapped)', glow: 0.5, keys: appear(0.42, true) },
      { kind: 'keys', part: 'Periosteum (fibrous layer)', keys: appear(0.6) },
      { kind: 'keys', part: 'Osteogenic layer of the periosteum', glow: 0.5, keys: appear(0.6, true) },
      { kind: 'keys', part: 'Compact bone (outer and inner tables)', glow: 0.3, keys: appear(0.78, true) },
      { kind: 'readout', items: [
        { label: 'Ossification begins', unit: 'week', text: `${IM.START_WEEK[0]}–${IM.START_WEEK[1]}` },
        { label: 'Osteoid calcifies', unit: '', text: `in ${IM.CALCIFY_DAYS}` },
        { label: 'At birth', unit: '', text: 'fontanelles open' },
      ], note: 'Steady values from OpenStax Anatomy and Physiology 2e, 6.4.' },
    ],
  };
}

export const scene: MicroScene = {
  key: 'intramembranous', title: 'Intramembranous ossification', view: [0.2, 0.3, 1], study: ['skeletal'], build: intramembranous, motion: steps(),
  names: ["Mesenchyme", "Mesenchymal cells", "Ossification centre", "Capillaries", "Osteoid", "Woven bone (trabeculae)", "Osteoblasts", "Osteocytes (trapped)", "Osteogenic layer of the periosteum", "Periosteum (fibrous layer)", "Compact bone (outer and inner tables)"],
  of: (o) => o.tissue === 'bone' && /^(parietal|frontal|nasal|lacrimal|zygomatic|palatine) bone$|^maxilla$|^vomer$|^mandible$|^clavicle$/i.test(o.name),
  blurb: 'How the flat bones of the skull vault and face, and most of the clavicle, form straight from mesenchyme with no cartilage model: a centre of ossification, osteoblasts laying osteoid round capillaries, osteocytes trapped in woven bone, the periosteum, and the compact plates on either face.',
};
