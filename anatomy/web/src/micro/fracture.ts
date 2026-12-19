import * as THREE from 'three';
import { merge, rng, blob, V, type MicroPart, type MicroScene, type Motion, type Key, type Vec3 } from './kit.ts';

/**
 * Fracture healing: the shaft of a long bone broken straight across, cut in half along its length so that the inside
 * shows, with every stage of healing built in place; the motion shows them one after another. In millimetres, then
 * enlarged by one factor. "measured": checked against the source named; a constant with neither word is a choice made
 * for the drawing (named _DRAWN). The shapes here are a diagram at the scale of the whole bone, not of cells.
 */
const FX = {
  /** metres of the scene per millimetre: 10 times life size */
  U: 1e-2,
  /** when the clot has become a fracture haematoma, hours. measured: "about six to eight hours after the fracture, the clotting blood forms a fracture hematoma" (OpenStax Anatomy and Physiology 2e, 6.5; https://openstax.org/books/anatomy-and-physiology-2e/pages/6-5-fractures-bone-repair) */
  HAEMATOMA_H: [6, 8] as [number, number],
  /** when the calli begin, hours. measured: "Within about 48 hours after the fracture, chondrocytes from the endosteum create an internal callus ... while the periosteal chondrocytes and osteoblasts create an external callus" (OpenStax 6.5, as above) */
  CALLUS_H: 48,
  /** inflammation: when it peaks (hours) and when it is over (days); granulation tissue (days). measured: "Inflammation peaks by 24 hours and completes by seven days"; "Within 7-14 days, they form a loose aggregate of cells, interspersed with small blood vessels, known as granulation tissue" (Wikipedia, Bone healing, last resort, read in its source text; https://en.wikipedia.org/wiki/Bone_healing) */
  INFLAMMATION_PEAK_H: 24, INFLAMMATION_END_D: 7, GRANULATION_D: [7, 14] as [number, number],
  /** remodelling: when it begins (weeks) and how long it may take (years). measured: "Remodeling begins as early as three to four weeks after fracture and may take 3 to 5 years to complete" (Wikipedia, Bone healing, as above, last resort) */
  REMODEL_START_W: [3, 4] as [number, number], REMODEL_Y: [3, 5] as [number, number],
  /** the shaft: outer radius, the thickness of its cortex, the length shown, the gap of the break. Drawn: a shaft of an adult limb bone, not any one bone */
  SHAFT_R_DRAWN: 11, CORTEX_DRAWN: 4, LENGTH_DRAWN: 56, GAP_DRAWN: 1.4,
  /** how far from the break the bone dies, and how far the calli reach along the shaft and how thick the external callus is. Drawn */
  DEAD_DRAWN: 3, CALLUS_REACH_DRAWN: 11, CALLUS_THICK_DRAWN: 4,
};

/** the half of a solid of revolution about the x axis that lies behind z = 0, between the radii lo(x) and hi(x), with its
 *  cut faces on z = 0 */
function half(x0: number, x1: number, lo: (x: number) => number, hi: (x: number) => number, n = 24): THREE.BufferGeometry {
  const xs = Array.from({ length: n + 1 }, (_, k) => x0 + ((x1 - x0) * k) / n);
  const outline = [...xs.map((x) => new THREE.Vector2(Math.max(0.01, hi(x)), x)), ...xs.slice().reverse().map((x) => new THREE.Vector2(Math.max(0.001, lo(x)), x))];
  const shell = new THREE.LatheGeometry(outline, 40, Math.PI / 2, Math.PI).rotateZ(-Math.PI / 2);
  const face = (s: number) => { const sh = new THREE.Shape(); sh.moveTo(xs[0], s * hi(xs[0])); for (const x of xs) sh.lineTo(x, s * hi(x)); for (const x of xs.slice().reverse()) sh.lineTo(x, s * lo(x)); return new THREE.ShapeGeometry(sh); };
  const faces = lo(x0) < 0.02 && lo(x1) < 0.02 ? [(() => { const sh = new THREE.Shape(); sh.moveTo(xs[0], hi(xs[0])); for (const x of xs) sh.lineTo(x, hi(x)); for (const x of xs.slice().reverse()) sh.lineTo(x, -hi(x)); return new THREE.ShapeGeometry(sh); })()] : [face(1), face(-1)];
  return merge([shell, ...faces.map((f) => f.translate(0, 0, 0.02))]);
}

function fracture() {
  const { U } = FX, R = FX.SHAFT_R_DRAWN, Ri = R - FX.CORTEX_DRAWN, L = FX.LENGTH_DRAWN / 2, g = FX.GAP_DRAWN / 2, dead = FX.DEAD_DRAWN, reach = FX.CALLUS_REACH_DRAWN, th = FX.CALLUS_THICK_DRAWN, rand = rng(7);
  const c = (v: number) => () => v;
  // the two fragments of cortex, and the dead bone at their broken ends
  const cortex = merge([half(-L, -g - dead, c(Ri), c(R)), half(g + dead, L, c(Ri), c(R))]);
  const deadBone = merge([half(-g - dead, -g, c(Ri), c(R)), half(g, g + dead, c(Ri), c(R))]);
  const marrow = half(-L, L, c(0), c(Ri - 0.05), 48).translate(0, 0, -0.04);
  const peri = merge([half(-L, -g - 0.3, c(R), c(R + 0.35)), half(g + 0.3, L, c(R), c(R + 0.35))]);
  // the haematoma: blood in the gap, in the marrow either side, and under the lifted periosteum
  const bump = (reachX: number, h: number) => (x: number) => (Math.abs(x) >= reachX ? 0 : h * (1 - (x / reachX) ** 2));
  const clotOut = bump(6, 2.4);
  const haematoma = merge([half(-6, 6, c(0), (x) => (Math.abs(x) < g ? R + clotOut(x) : Ri * (1 - (Math.abs(x) / 6) ** 2) + 0.01)).translate(0, 0, 0.01), half(-6, 6, c(R + 0.36), (x) => R + 0.37 + clotOut(x))]);
  const granulation = merge([half(-5, 5, c(0), (x) => (Math.abs(x) < g ? R + 1.2 : Ri * (1 - (Math.abs(x) / 5) ** 2) + 0.01)).translate(0, 0, 0.015)]);
  // the soft callus: fibrocartilage inside, between the ends and in the marrow (the internal callus); a collar of cartilage outside (the external callus)
  const collar = bump(reach, th), internal = half(-reach * 0.7, reach * 0.7, c(0), (x) => (Math.abs(x) < g ? R : Ri * (1 - (x / (reach * 0.7)) ** 2) + 0.01)).translate(0, 0, 0.02);
  const external = half(-reach, reach, c(R + 0.36), (x) => R + 0.37 + collar(x));
  // the hard callus: the same places, now woven (trabecular) bone, a little slimmer; its marrow spaces drawn as dark pits on the cut face
  const hardIn = half(-reach * 0.7, reach * 0.7, c(0), (x) => (Math.abs(x) < g ? R : Ri * (1 - (x / (reach * 0.7)) ** 2) + 0.01)).translate(0, 0, 0.025);
  const hardOut = half(-reach, reach, c(R + 0.36), (x) => R + 0.37 + collar(x) * 0.85);
  const pits: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 70; k++) { const x = (rand() - 0.5) * 2 * reach * 0.9, s = rand() < 0.5 ? 1 : -1, top = R + 0.37 + collar(x) * 0.8, y = Math.abs(x) < reach * 0.6 && rand() < 0.45 ? rand() * Ri * 0.8 : R + 0.6 + rand() * Math.max(0.1, top - R - 1); if (y > top - 0.3) continue; pits.push(blob(0.45 + rand() * 0.35, 0.35 + rand() * 0.25, 0.05, x, s * y, 0.06, 6)); }
  // remodelled: the cortex joined again across the break, with a slight swelling left outside
  const swell = bump(reach * 0.8, 0.7);
  const remodelled = merge([half(-g - dead, g + dead, c(Ri), (x) => R + swell(x)).translate(0, 0, 0.01), half(-reach * 0.8, -g - dead, c(R + 0.01), (x) => R + swell(x)), half(g + dead, reach * 0.8, c(R + 0.01), (x) => R + swell(x))]);

  const lift = 1.25, fin = (geo: THREE.BufferGeometry) => geo.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const parts: MicroPart[] = [
    { id: 'micro-fx-cortex', name: 'Compact bone of the shaft (cortex)', kind: `drawn ${FX.CORTEX_DRAWN} mm thick`, cls: 'bone', color: [0.4, 0.34, 0.24], geometry: fin(cortex), label: at(V(-L + 4, R - 1, 0.1)),
      clue: 'The thick wall of dense bone of the shaft, here broken straight across.',
      description: 'The wall of compact bone of the shaft, cut along its length to show the inside. A break tears the vessels in it (in the osteons), in the periosteum outside it and in the marrow inside it. The fracture shown is transverse and closed (the skin is intact), and healed by callus: secondary, or indirect, healing, the usual kind when the ends can move a little (a cast or a splint).' },
    { id: 'micro-fx-marrow', name: 'Marrow cavity', kind: 'medullary cavity', cls: 'artery', color: [0.42, 0.22, 0.1], geometry: fin(marrow), label: at(V(-L + 6, 0, 0.1)),
      clue: 'The space inside the shaft, holding marrow; it bleeds into the break and supplies cells to the inner callus.',
      description: 'The medullary cavity, holding (in an adult shaft) mostly yellow marrow, lined by the endosteum. Its torn vessels bleed into the break, and the endosteum gives the cells of the internal callus.' },
    { id: 'micro-fx-peri', name: 'Periosteum', kind: 'torn at the break', cls: 'ligament', color: [0.55, 0.38, 0.3], geometry: fin(peri), label: at(V(-L + 8, R + 0.35, 0.1)),
      clue: 'The living covering of the bone, torn at the break; its inner cells build the outer collar of the callus.',
      description: 'The fibrous covering of the bone with its inner osteogenic layer. Its cells are a main source of the repair: they make the external callus, cartilage and bone, round the break. This is why a child\'s thick, active periosteum heals a fracture fast.' },
    { id: 'micro-fx-dead', name: 'Dead bone at the broken ends', kind: `drawn ${FX.DEAD_DRAWN} mm`, cls: 'bone', color: [0.22, 0.2, 0.18], geometry: fin(deadBone), label: at(V(-g - dead / 2, R - 1, 0.1)),
      clue: 'The ends of the broken bone, whose cells die when their blood supply is cut; later they are eaten away.',
      description: 'The disruption of blood flow at the break kills the bone cells round it: the osteocytes of the broken ends die and their lacunae empty. Over the following weeks osteoclasts resorb this dead bone.' },
    { id: 'micro-fx-haematoma', name: 'Fracture haematoma', kind: `clotted blood · by ${FX.HAEMATOMA_H[0]}–${FX.HAEMATOMA_H[1]} h`, cls: 'artery', color: [0.42, 0.05, 0.06], geometry: fin(haematoma), label: at(V(0, R + 1.6, 0.1)),
      clue: 'The clot that fills a break within hours, from the torn vessels; it starts the inflammation and is the scaffold the repair begins on.',
      description: `Blood from the torn vessels clots in and round the break; about ${FX.HAEMATOMA_H[0]} to ${FX.HAEMATOMA_H[1]} hours after the fracture it has formed a fracture haematoma. Platelets and the cells of the clot release signals (inflammation, which peaks by about ${FX.INFLAMMATION_PEAK_H} hours and is over within about a week): neutrophils and then macrophages come in, clearing debris, and the clot is the scaffold that the repair tissue grows into.` },
    { id: 'micro-fx-granulation', name: 'Granulation tissue', kind: `formed by days ${FX.GRANULATION_D[0]}–${FX.GRANULATION_D[1]}`, cls: 'organ', color: [0.6, 0.2, 0.22], geometry: fin(granulation), label: at(V(0, -Ri * 0.5, 0.1)),
      clue: 'The soft, pink repair tissue of new capillaries and fibroblasts that replaces the clot.',
      description: `Capillaries and fibroblasts grow into the clot and replace it with granulation tissue (in about ${FX.GRANULATION_D[0]} to ${FX.GRANULATION_D[1]} days). Mesenchymal cells from the periosteum, the endosteum and the marrow come in with it and differentiate into chondroblasts and osteoblasts.` },
    { id: 'micro-fx-soft-int', name: 'Internal callus (fibrocartilage)', kind: 'soft callus, inside', cls: 'cartilage', color: [0.3, 0.42, 0.6], geometry: fin(internal), label: at(V(-reach * 0.35, -Ri * 0.4, 0.12)),
      clue: 'Cartilage that bridges the broken ends from inside, made by cells of the lining of the marrow cavity.',
      description: `Beginning within about ${FX.CALLUS_H} hours, osteoprogenitor cells from the endosteum differentiate into chondroblasts and secrete a fibrocartilaginous matrix between the two ends of the broken bone: the internal callus. With the external callus it splints the break from within (the soft callus).` },
    { id: 'micro-fx-soft-ext', name: 'External callus (cartilage and bone)', kind: 'soft callus, outside', cls: 'cartilage', color: [0.24, 0.36, 0.56], geometry: fin(external), label: at(V(reach * 0.5, R + collar(reach * 0.5) + 0.4, 0.12)),
      clue: 'A collar of cartilage, with new bone at its ends, laid round the outside of the break by the cells of the bone\'s covering.',
      description: 'Round the outside of the break the periosteal chondrocytes make hyaline cartilage and the periosteal osteoblasts make bone, a collar thickest over the gap: the external callus. It stabilises the fracture; a callus is the swelling that can be felt, and seen on an X-ray once it mineralises.' },
    { id: 'micro-fx-hard', name: 'Hard callus (woven bone)', kind: 'over several weeks', cls: 'bone', color: [0.56, 0.47, 0.3], geometry: fin(merge([hardIn, hardOut, ...pits])), label: at(V(-reach * 0.55, R + collar(reach * 0.55) * 0.85 + 0.4, 0.12)),
      clue: 'The bony callus that replaces the cartilage: spongy, quickly made bone that unites the two ends.',
      description: 'Over the next several weeks osteoclasts resorb the dead bone, osteogenic cells divide and become osteoblasts, and the cartilage of the calli is replaced by trabecular bone by endochondral ossification, as in a growth plate: the cartilage calcifies, vessels grow in, and woven bone is laid on it. The internal and external calli unite into one bony (hard) callus that joins the ends: clinical union.' },
    { id: 'micro-fx-remodelled', name: 'Remodelled bone', kind: `from ${FX.REMODEL_START_W[0]}–${FX.REMODEL_START_W[1]} weeks, for up to ${FX.REMODEL_Y[1]} years`, cls: 'bone', color: [0.46, 0.39, 0.27], geometry: fin(remodelled), label: at(V(reach * 0.35, R + swell(reach * 0.35) + 0.3, 0.12)),
      clue: 'The callus rebuilt into ordinary compact bone joining the two ends, often with a slight swelling left outside.',
      description: `Osteoclasts and osteoblasts working together (remodelling units, as in the Bone remodelling scene) replace the woven bone of the callus with lamellar bone: compact bone replaces spongy bone at the outer margins, and the marrow cavity opens again. It begins as early as ${FX.REMODEL_START_W[0]} to ${FX.REMODEL_START_W[1]} weeks and may take ${FX.REMODEL_Y[0]} to ${FX.REMODEL_Y[1]} years. A slight swelling may remain on the outer surface, but often the region is remodelled until no trace is left.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e3)} times life size. The shaft is drawn ${2 * R} mm across with a ${FX.CORTEX_DRAWN} mm cortex, a typical size for an adult limb bone, not one measured bone; the shapes of the haematoma and the calli are drawn. Every stage is built in place, one inside another; the motion shows them in turn.`,
    'Simplified: a clean transverse break with its ends in line and a narrow gap; the calli are smooth shapes, not tissue at the scale of cells (the Growth plate and Bone remodelling scenes show those steps cell by cell). The haematoma and calli are drawn on the back half only, as the bone is.',
    'Not shown: primary (direct) healing, where the ends are held rigidly together with no gap (a plate and screws) and remodelling units tunnel straight across the break with no callus at all.',
  ];
  return { parts, facts };
}

/** The stages of secondary fracture healing, as motion. Their order and the times in the text are from the sources named
 *  on the constants; how long each stage is shown, and every look, are drawn. */
const FXM = {
  /** the seconds it plays in. Chosen */
  SHOWN: 40,
  /** the stretch of life the sequence covers: from the break to the end of the hard callus, about three months. Chosen for the statement of time scale; remodelling goes on for years after */
  WEEKS_DRAWN: 12,
};
function healing(): Motion {
  const show = (from: number, to = 2, glowAt?: number): Key[] => [{ at: 0, show: false, ...(glowAt !== undefined ? { color: [1, 0.95, 0.7] as Vec3, tint: 0 } : {}) }, { at: from, show: true, ...(glowAt !== undefined ? { tint: 0.5 } : {}) }, ...(glowAt !== undefined ? [{ at: Math.min(0.999, from + glowAt), tint: 0 }] : []), ...(to <= 1 ? [{ at: to, show: false }] : [])];
  const grow = (from: number, full: number, to = 2): Key[] => [{ at: 0, show: false, scale: [0.4, 0.6, 1] }, { at: from, show: true, scale: [0.4, 0.6, 1] }, { at: full, scale: [1, 1, 1], ease: 'out' }, ...(to <= 1 ? [{ at: to, show: false }] : [])];
  const pivot: Vec3 = [0, 0, 0];
  const cells: Vec3[][] = [[[-20, 0, -1], [-8, 1, -1], [0, 0, -0.5]], [[20, -2, -1], [8, -1, -1], [0, 1, -0.5]], [[-6, 14, -2], [-2, 12.5, -1], [0, 11.5, -0.5]], [[6, -14, -2], [2, -12.5, -1], [0, -11, -0.5]]];
  return {
    kind: 'schematic', seconds: FXM.WEEKS_DRAWN * 7 * 86400, shown: FXM.SHOWN, loop: false, uneven: true, span: 'A broken shaft healing',
    units: { per: FX.U, origin: [0, 1.25, 0] },
    note: 'A diagram of secondary fracture healing in the order OpenStax gives it (6.5, Figure 6.21): haematoma, internal and external calli, the calli replaced by trabecular bone, remodelling; with the inflammation and granulation tissue between the first two. The times are from OpenStax and, as a last resort, Wikipedia; the shapes, and how long each step is shown, are drawn.',
    scale: `Not to one time scale: each stage is given about equal time. In life the haematoma has formed by ${FX.HAEMATOMA_H[0]}–${FX.HAEMATOMA_H[1]} hours; inflammation peaks by ${FX.INFLAMMATION_PEAK_H} hours and is over by about ${FX.INFLAMMATION_END_D} days; granulation tissue forms over the first one to two weeks (by ${FX.GRANULATION_D[0]}–${FX.GRANULATION_D[1]} days), while the calli begin to form within it from about ${FX.CALLUS_H} hours; the cartilage is replaced by bone over several weeks; remodelling begins at ${FX.REMODEL_START_W[0]}–${FX.REMODEL_START_W[1]} weeks and may take ${FX.REMODEL_Y[0]}–${FX.REMODEL_Y[1]} years.`,
    phases: [
      { at: 0, name: 'Break: the fracture haematoma', look: ['Fracture haematoma'],
        text: `The break tears vessels in the periosteum, the osteons and the marrow. The blood clots, and about ${FX.HAEMATOMA_H[0]} to ${FX.HAEMATOMA_H[1]} hours after the fracture it has formed a fracture haematoma. Cut off from their blood, the bone cells at the broken ends die.` },
      { at: 0.18, name: 'Inflammation and granulation tissue', look: ['Granulation tissue', 'Dead bone at the broken ends'],
        text: `Inflammation peaks by about ${FX.INFLAMMATION_PEAK_H} hours: neutrophils, then macrophages, clear the debris and release signals that call in mesenchymal cells. Capillaries and fibroblasts grow into the clot and turn it into granulation tissue over about ${FX.GRANULATION_D[0]}–${FX.GRANULATION_D[1]} days.` },
      { at: 0.38, name: 'Soft callus: fibrocartilage and cartilage', look: ['Internal callus (fibrocartilage)', 'External callus (cartilage and bone)'],
        text: `From about ${FX.CALLUS_H} hours, cells from the endosteum, turned chondroblasts, secrete fibrocartilage between the ends (the internal callus), while periosteal chondrocytes and osteoblasts make a collar of hyaline cartilage and bone round the outside (the external callus). The soft callus splints the break, but it is not yet strong.` },
      { at: 0.6, name: 'Hard callus: woven bone', look: ['Hard callus (woven bone)'],
        text: 'Over the next several weeks osteoclasts resorb the dead bone, and the cartilage of the calli is replaced by trabecular (woven) bone by endochondral ossification. The calli unite into a bony hard callus that joins the ends: the fracture is united, and shows on an X-ray as a bony collar.' },
      { at: 0.8, name: 'Remodelling', look: ['Remodelled bone'],
        text: `Remodelling, by osteoclasts and osteoblasts, replaces the woven bone with lamellar compact bone, reopens the marrow cavity and trims the collar along the lines of stress. It begins at about ${FX.REMODEL_START_W[0]}–${FX.REMODEL_START_W[1]} weeks and may take ${FX.REMODEL_Y[0]}–${FX.REMODEL_Y[1]} years; a slight swelling may remain, but often no trace is left.` },
    ],
    tracks: [
      { kind: 'keys', part: 'Fracture haematoma', pivot, keys: [...grow(0.02, 0.14, 0.32)] },
      { kind: 'keys', part: 'Dead bone at the broken ends', keys: [{ at: 0, color: [0.4, 0.34, 0.24], tint: 1 }, { at: 0.12, tint: 0 }, { at: 0.62, show: true }, { at: 0.72, show: false }] },
      { kind: 'keys', part: 'Granulation tissue', glow: 0.3, keys: show(0.24, 0.5, 0.1) },
      { kind: 'keys', part: 'Internal callus (fibrocartilage)', pivot, keys: grow(0.4, 0.5, 0.66) },
      { kind: 'keys', part: 'External callus (cartilage and bone)', pivot, keys: grow(0.4, 0.52, 0.66) },
      { kind: 'keys', part: 'Hard callus (woven bone)', glow: 0.3, keys: [...show(0.6, 0.9, 0.1)] },
      { kind: 'keys', part: 'Remodelled bone', glow: 0.3, keys: show(0.84, 2, 0.1) },
      { kind: 'keys', part: 'Periosteum', keys: [{ at: 0, color: [0.82, 0.68, 0.56], tint: 0 }, { at: 0.4, color: [0.5, 0.85, 0.55], tint: 0.6 }, { at: 0.6, tint: 0 }] },
      { kind: 'flow', name: 'Inflammatory and repair cells coming in', paths: cells, count: 60, radius: 0.28, colors: [[0.95, 0.95, 0.9]], spread: 1.5, emit: [0.14, 0.42], life: 0.08 },
      { kind: 'readout', items: [
        { label: 'Haematoma formed', unit: 'h', text: `${FX.HAEMATOMA_H[0]}–${FX.HAEMATOMA_H[1]}` },
        { label: 'Calli begin', unit: 'h', text: `~${FX.CALLUS_H}` },
        { label: 'Granulation tissue', unit: 'days', text: `${FX.GRANULATION_D[0]}–${FX.GRANULATION_D[1]}` },
        { label: 'Remodelling', unit: 'years', text: `up to ${FX.REMODEL_Y[0]}–${FX.REMODEL_Y[1]}` },
      ], note: 'Steady values: OpenStax 6.5 (haematoma, calli); Wikipedia, Bone healing (granulation tissue, remodelling), a last resort.' },
    ],
  };
}

export const scene: MicroScene = {
  key: 'fracture', title: 'Fracture healing', view: [0.35, 0.45, 1], study: ['skeletal'], build: fracture, motion: healing(),
  names: ["Compact bone of the shaft (cortex)", "Marrow cavity", "Periosteum", "Dead bone at the broken ends", "Fracture haematoma", "Granulation tissue", "Internal callus (fibrocartilage)", "External callus (cartilage and bone)", "Hard callus (woven bone)", "Remodelled bone"],
  of: (o) => o.tissue === 'bone' && /femur|tibia|fibula|humerus|radius|ulna|clavicle/i.test(o.name),
  blurb: 'How a broken long bone heals: the fracture haematoma, inflammation and granulation tissue, the soft callus (fibrocartilage inside, a collar of cartilage outside), the hard callus of woven bone, and remodelling back to compact bone, with the times each step takes.',
};
