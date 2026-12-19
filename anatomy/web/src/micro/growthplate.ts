import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, type MicroPart, type MicroScene, type Key, type Motion, type Track, type Vec3 } from './kit.ts';
import { OSTEOCLAST_UM, OSTEOCLAST_SAYS } from './bone.ts';

/**
 * The growth plate (epiphyseal plate) of a growing long bone, as a slab cut along the bone: the zones of cartilage from
 * the epiphysis down to the new bone of the metaphysis. In micrometres, then enlarged by one factor. "measured": checked
 * against the source named; a constant with neither word is a choice made for the drawing (named _DRAWN).
 */
const G = {
  /** metres of the scene per micrometre: 500 times life size */
  U: 5e-4,
  /** a hypertrophic chondrocyte: width, height and depth, drawn so that its volume (4/3 pi abc) is the published one. measured: average hypertrophic cell volume 5,900 um3 in a human distal tibial growth plate (one adolescent, during closure) (White, Wilsman, Leiferman and Noonan 2008, J Child Orthop 2:175, abstract read via Europe PMC; https://doi.org/10.1007/s11832-008-0121-1). The shape (a little taller than wide) is drawn */
  HYPER: [22, 25, 20] as [number, number, number],
  /** how fast the plate adds length. measured: from age seven to maturity the distal femur contributes approximately 1.3 cm per year to femoral growth, except in the last two years, when it contributes half that (Pritchett 1992, Clin Orthop Relat Res 275:274, 244 children, abstract read via Europe PMC; https://doi.org/10.1097/00003086-199202000-00041) */
  GROWTH_CM_YEAR: 1.3,
  /** capillary. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
  /** heights of the zones as drawn (resting, proliferative, hypertrophic, calcified) and of the new bone below. No human zone heights were found in the sources opened; chosen in the proportions of textbook drawings */
  ZONES_DRAWN: [90, 260, 180, 50] as [number, number, number, number], SPONGIOSA_DRAWN: 240,
  /** a proliferative chondrocyte as drawn: a flat disc (width, height, depth) stacked like coins, and the spacing of the stack. Drawn */
  FLAT_DRAWN: [22, 7, 18] as [number, number, number], STACK_DRAWN: 9.5,
  /** a resting chondrocyte as drawn. Drawn (adult articular chondrocytes average 13 um across, Hunziker 2002, as in the Cartilage scene) */
  REST_DRAWN: 12,
  /** columns across the slab, and their spacing. Drawn */
  COLUMNS_DRAWN: 11, PITCH_DRAWN: 36,
  /** an osteoblast as drawn */
  OSTEOBLAST_DRAWN: 9,
  /** an osteoclast, across: the one size shared by the bone scenes, drawn at 80 um (bone.ts). measured: up to 100 um (UNSW Embryology, as in the Bone scene) */
  OSTEOCLAST: OSTEOCLAST_UM,
};

/** the heights (y, micrometres) of the zone boundaries: 0 is the top of the plate, under the bone of the epiphysis */
function levels() {
  const [r, p, h, c] = G.ZONES_DRAWN;
  return { yRest: 0, yProl: -r, yHyp: -r - p, yCalc: -r - p - h, yJunction: -r - p - h - c, yBottom: -r - p - h - c - G.SPONGIOSA_DRAWN };
}

function growthplate() {
  const { U } = G, rand = rng(61), L = levels(), D = 40, n = G.COLUMNS_DRAWN, P = G.PITCH_DRAWN, W = n * P + 20, x0 = -((n - 1) * P) / 2;
  const colX = Array.from({ length: n }, (_, i) => x0 + i * P);
  const zf = D - 1;                                                    // cells stand half out of the cut face
  // bone of the epiphysis above: a plate with marrow spaces
  const epi = box(-W / 2, 0, -D, W / 2, 140, D), marrowTop: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) marrowTop.push(blob(16 + rand() * 10, 14 + rand() * 8, 6, -W / 2 + 20 + rand() * (W - 40), 30 + rand() * 90, D + 1, 8));
  // the cartilage matrix, from the top of the plate down to where the vessels break in
  const matrix = box(-W / 2, L.yCalc, -D, W / 2, 0, D);
  // resting zone: small cells, scattered, single
  const rest: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 24; k++) { const r = G.REST_DRAWN / 2; rest.push(blob(r, r * 0.85, r * 0.8, -W / 2 + 14 + rand() * (W - 28), L.yProl + 14 + rand() * (G.ZONES_DRAWN[0] - 28), zf + 2, 10)); }
  // proliferative zone: flat cells stacked in columns along the long axis of the bone
  const prol: THREE.BufferGeometry[] = [], [fw, fh, fd] = G.FLAT_DRAWN, divCol = 5, divK = 6;
  let divAt = V(0, 0, 0);
  colX.forEach((x, i) => { for (let y = L.yProl - 6, k = 0; y > L.yHyp + 4; y -= G.STACK_DRAWN, k++) {
    const grow = 1 + 0.25 * ((L.yProl - y) / (L.yProl - L.yHyp));           // a little larger towards the bottom of the zone
    if (i === divCol && k === divK) { divAt = V(x, y, zf); continue; }
    prol.push(blob((fw / 2) * grow, (fh / 2) * grow, (fd / 2) * grow, x + (rand() - 0.5) * 2, y, zf, 10));
  } });
  // one cell dividing: its two daughters, still side by side across the column; they will stack one above the other
  const div = merge([blob(fw / 4, fh / 2, fd / 2, divAt.x - fw / 4 - 0.6, divAt.y, divAt.z, 10), blob(fw / 4, fh / 2, fd / 2, divAt.x + fw / 4 + 0.6, divAt.y, divAt.z, 10)]);
  // hypertrophic zone: the cells swell, each lying in a large lacuna, the column now a string of balloons
  const hyp: THREE.BufferGeometry[] = [], [hw, hh, hd] = G.HYPER;
  colX.forEach((x) => { for (let y = L.yHyp - 4 - 0.4 * hh, k = 0; y - hh / 2 > L.yCalc - 52; y -= hh + 8 - k * 0.4, k++) { const g = 0.75 + 0.25 * Math.min(1, k / 3); hyp.push(blob((hw / 2) * g, (hh / 2) * g, (hd / 2) * g, x, y, zf, 12)); } });
  // calcified cartilage: the longitudinal septa between the columns, mineralised, running on down as the cores of the new bone
  const septa: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= n; i++) { const x = x0 - P / 2 + i * P, bot = L.yBottom + 30 + rand() * 40; septa.push(box(x - 3, bot, -D + 4, x + 3, L.yCalc + 40, D - 2)); }
  // vessels break in from below, one capillary loop up each emptied column to the last cell
  const caps: THREE.BufferGeometry[] = [];
  colX.forEach((x, i) => { const top = L.yJunction + 6 + (i % 2) * 10; caps.push(tube([V(x - 7, L.yBottom - 20, zf - 6), V(x - 7, top - 10, zf - 6), V(x, top, zf - 6), V(x + 7, top - 10, zf - 6), V(x + 7, L.yBottom - 20, zf - 6)], G.CAP / 2, 7, 6)); });
  // the new bone: osteoblasts lay bone on the calcified cartilage cores (primary spongiosa); osteoclasts below trim it
  const bone: THREE.BufferGeometry[] = [], blasts: THREE.BufferGeometry[] = [], clasts: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 - P / 2 + i * P, top = L.yJunction - 30, bot = L.yBottom + 40;
    bone.push(box(x - 3 - 5, bot, -D + 2, x - 3, top, D - 1), box(x + 3, bot, -D + 2, x + 3 + 5, top, D - 1));
    for (let y = top - 6; y > bot + 6; y -= 22) for (const s of [-1, 1]) if (rand() < 0.8) blasts.push(blob(G.OSTEOBLAST_DRAWN / 2, G.OSTEOBLAST_DRAWN * 0.6, G.OSTEOBLAST_DRAWN / 2, x + s * (8 + G.OSTEOBLAST_DRAWN / 2), y, zf, 8));
  }
  for (const i of [1, 4, 7, 10]) { const x = x0 - P / 2 + i * P; clasts.push(blob(G.OSTEOCLAST / 2, 12, 14, x, L.yBottom + 22, zf - 4, 12)); for (let k = 0; k < 4; k++) clasts.push(blob(4, 3, 3, x - 18 + k * 12, L.yBottom + 28, zf + 9, 6)); }

  const lift = 1.25, mid = (140 + L.yBottom) / 2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, yc = (a: number, b: number) => (a + b) / 2;
  const parts: MicroPart[] = [
    { id: 'micro-gp-epibone', name: 'Bone of the epiphysis', kind: 'secondary ossification centre', cls: 'bone', color: [0.62, 0.56, 0.44], geometry: fin(merge([epi])), label: at(V(-W / 2 + 30, 120, D)),
      clue: 'The bony end of the bone, above the plate. It formed later than the shaft, from its own centre of ossification, and the plate is anchored to it.',
      description: 'The end (epiphysis) of the long bone, ossified from its own secondary centre (most such centres appear after birth; the distal femur\'s, at the knee shown in the motion, appears before it, from about 29 to 37 weeks of gestation, and is a sonographic sign of a term fetus), with marrow in its spaces. The growth plate is a disc of hyaline cartilage left between it and the shaft; the resting zone is anchored to it and does not move with growth.' },
    { id: 'micro-gp-marrowtop', name: 'Marrow spaces of the epiphysis', kind: 'among its trabeculae', cls: 'artery', color: [0.42, 0.12, 0.14], geometry: fin(merge(marrowTop)), label: at(V(0, 80, D + 6)),
      description: 'Spaces of the spongy bone of the epiphysis, holding red marrow and the epiphyseal vessels that feed the resting and proliferative zones from above.' },
    { id: 'micro-gp-matrix', name: 'Cartilage matrix', kind: 'hyaline cartilage of the plate', cls: 'organ', color: [0.42, 0.55, 0.66], geometry: fin(matrix), label: at(V(W / 2 - 10, yc(L.yProl, L.yHyp), D)),
      clue: 'The glassy gel the cells sit in, a disc across the bone between its end and its shaft. It is the only part of the bone that can grow from within.',
      description: 'Hyaline cartilage (type II collagen and proteoglycan). Cartilage can grow interstitially, by its cells dividing and swelling inside it, which bone cannot: that is why a long bone grows in length here and nowhere else. In the lower zone its matrix between the columns calcifies.' },
    { id: 'micro-gp-resting', name: 'Resting zone chondrocytes', kind: `small, single · ${um(G.REST_DRAWN)} (drawn)`, cls: 'organ', color: [0.7, 0.45, 0.25], geometry: fin(merge(rest)), label: at(V(x0 + P, yc(L.yRest, L.yProl), zf + 8)),
      clue: 'Small cells lying singly, nearest the end of the bone. They do not themselves make the bone longer; they anchor the plate and are the reserve the columns grow from.',
      description: 'The reserve (resting) zone, nearest the epiphysis: small chondrocytes lying singly or in pairs. They do not take part in growth directly; they anchor the plate to the epiphysis and are a reserve, a stem-like population from which new columns start.' },
    { id: 'micro-gp-prolif', name: 'Proliferative zone chondrocytes', kind: `flat, stacked in columns · drawn ${G.FLAT_DRAWN[0]} µm wide`, cls: 'organ', color: [0.86, 0.52, 0.22], geometry: fin(merge(prol)), label: at(V(colX[1], yc(L.yProl, L.yHyp), zf + 9)),
      clue: 'Flat cells stacked like piles of coins in columns along the length of the bone. They divide again and again, and this is where the new cells of growth come from.',
      description: 'Flattened chondrocytes in columns parallel to the long axis of the bone. They divide by mitosis, each daughter pushed into line in the column, which lengthens it. Growth hormone acts directly on the resting-zone cells above, starting new columns, and through IGF-1, made in the liver and locally, it drives these cells to divide (cartilage cells are particularly sensitive to IGFs). The columns run along the bone, so the cells added lengthen it and do not widen it.' },
    { id: 'micro-gp-div', name: 'Dividing chondrocyte', kind: 'one cell in mitosis', cls: 'gland', color: [0.95, 0.75, 0.25], geometry: fin(div), label: at(divAt.clone().add(V(0, 0, 10))),
      clue: 'One cell of a column caught as it splits in two. Its daughters end up one above the other, so the column gets one cell longer.',
      description: 'A chondrocyte of a column dividing. In the textbook picture the daughters, at first side by side across the column, slip one above the other, so the column gains a cell; live imaging of embryonic (chick) growth plates found that matrix laid down and the swelling of cells lengthen the cartilage more than the divisions themselves (Li et al. 2015). In achondroplasia an overactive fibroblast growth factor receptor 3 (a gain-of-function variant of FGFR3) holds back this proliferation and the hypertrophy below, and the long bones stay short.' },
    { id: 'micro-gp-hyper', name: 'Hypertrophic chondrocytes', kind: `swollen · about ${G.HYPER[0]} by ${G.HYPER[1]} µm, 5,900 µm³`, cls: 'organ', color: [0.9, 0.7, 0.42], geometry: fin(merge(hyp)), label: at(V(colX[5], yc(L.yHyp, L.yCalc), zf + 12)),
      clue: 'Lower in the column the cells stop dividing and swell many times over, which lengthens the column further. They then mineralise the matrix round them and die.',
      description: 'The zone of maturation and hypertrophy: the cells stop dividing and enlarge greatly (5,900 µm³ on average in the one human plate measured, from an adolescent during closure), which adds much of the length. They make the matrix round them calcify and signal blood vessels to grow in, then die (some may become bone-forming cells). Each lacuna they leave becomes a tunnel for the vessels. In rickets (vitamin D deficiency in a child) the matrix here cannot calcify, so the hypertrophic cells are not cleared: this zone grows tall and its columns fall into disorder, and the plate widens.' },
    { id: 'micro-gp-calc', name: 'Calcified cartilage (septa)', kind: 'between the columns', cls: 'bone', color: [0.5, 0.58, 0.68], geometry: fin(merge(septa)), label: at(V(x0 - P / 2 + 2 * P, yc(L.yCalc, L.yJunction), D)),
      clue: 'The walls between the columns, hardened with mineral at the bottom of the plate. The cells between them are dead, and they become the scaffold the first bone is laid on.',
      description: 'The zone of calcified matrix: the cartilage walls between columns (longitudinal septa) take up calcium phosphate, and the hypertrophic cells in the columns between them die. Capillaries and osteoblasts from the shaft break in, and the septa become the cores of the first trabeculae. This zone joins the plate to the shaft.' },
    { id: 'micro-gp-caps', name: 'Capillary loops', kind: `${um(G.CAP)} across`, cls: 'artery', color: [0.8, 0.14, 0.12], geometry: fin(merge(caps)), label: at(V(colX[2] + 7, L.yJunction - 60, zf - 6 + G.CAP / 2)),
      clue: 'Vessels from the shaft that push up into the emptied lacunae, each ending in a loop under the last swollen cell, bringing the bone-forming cells with them.',
      description: 'Metaphyseal capillaries invade the opened lacunae, each ending in a blind loop just under the last hypertrophic cell. They bring osteoblast precursors and the cells that remove cartilage. Where vessel invasion is blocked (shown in animals), the hypertrophic cells are not cleared and their zone lengthens.' },
    { id: 'micro-gp-spongiosa', name: 'Primary spongiosa (new bone)', kind: 'bone on cartilage cores', cls: 'bone', color: [0.72, 0.64, 0.48], geometry: fin(merge(bone)), label: at(V(x0 - P / 2 + 5 * P + 6, L.yJunction - 120, D - 1)),
      clue: 'The first bone of the shaft end: thin struts of bone laid over a core of hardened cartilage. Lower down it is trimmed and remodelled into ordinary spongy bone.',
      description: 'Woven bone laid by osteoblasts on the calcified septa: each strut has a core of calcified cartilage. Further from the plate it is resorbed and rebuilt as the secondary spongiosa of the metaphysis. The length added at the plate is thus turned into bone, and the bone grows in length by being added to at the shaft side of the plate.' },
    { id: 'micro-gp-blasts', name: 'Osteoblasts', kind: 'lining the new struts', cls: 'gland', color: [0.3, 0.66, 0.46], geometry: fin(merge(blasts)), label: at(V(x0 - P / 2 + 3 * P + 13, L.yJunction - 80, zf + 5)),
      clue: 'Cells lined up along the hardened cartilage walls, laying new bone matrix on them.',
      description: 'Osteoblasts, brought in with the vessels, line the calcified septa and lay down osteoid (collagen) that then mineralises: endochondral ossification, bone replacing a cartilage model. Thyroid hormone and growth hormone stimulate them.' },
    { id: 'micro-gp-clasts', name: 'Osteoclasts', kind: `trimming the new bone · ${OSTEOCLAST_SAYS}`, cls: 'vein', color: [0.55, 0.35, 0.7], geometry: fin(merge(clasts)), label: at(V(x0 - P / 2 + 4 * P, L.yBottom + 28, zf + 12)),
      clue: 'Large cells with many nuclei at the lower ends of the new struts, removing bone and cartilage so that the shaft keeps its shape as it lengthens.',
      description: 'Osteoclasts (and the cells that remove calcified cartilage) resorb the primary spongiosa from below, remodelling it into the secondary spongiosa and extending the marrow cavity; others, on the outer (periosteal) surface of the metaphysis, cut the flared end back to the width of the shaft as the bone lengthens (funnelisation, part of bone modelling).' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The hypertrophic cells are drawn at their measured volume (5,900 µm³: about ${G.HYPER[0]} µm across); the heights of the zones are chosen.`,
    `The plate is drawn as a slab cut along the bone, the epiphysis above and the shaft below. ${n} columns are drawn; a real plate has many thousands side by side across the bone.`,
    'Simplified: the proliferative cells are plain flat discs and the hypertrophic cells plain balls; one capillary loop runs up each emptied column; the septa are flat walls.',
    'Not drawn, in words: rickets. Calcium (and phosphate) are poorly absorbed from the small intestine without vitamin D (OpenStax A&P 2e, 6.6). In a growing child who lacks it, the cartilage of the plate fails to calcify, so the hypertrophic chondrocytes are not removed and vessels and osteoblasts cannot break in in order: the hypertrophic zone becomes tall and disorganised and the plate wide and irregular (on an X-ray the end of the shaft is wide, cupped and frayed), and the new bone below is laid as osteoid that does not mineralise. The soft bones bend under weight (bowed legs) and the rib ends swell (the rachitic rosary). In an adult, whose plates have closed, the same lack gives only the unmineralised osteoid: osteomalacia (soft bones that ache and can break, with wide seams of unmineralised osteoid; not drawn in any scene). This growth-plate picture is the textbook description; it was not checked against an opened source this round.',
  ];
  return { parts, facts };
}

/**
 * Two days of growth, as motion. The rate is measured (Pritchett 1992, distal femur); how it is shared between the
 * zones, and every look, are drawn.
 */
const GR = {
  /** the days shown, and the seconds they play in. Chosen */
  DAYS_DRAWN: 2, SHOWN: 30,
};
function growing(): Motion {
  const L = levels(), dayUm = (G.GROWTH_CM_YEAR * 1e4) / 365, total = dayUm * GR.DAYS_DRAWN, H = L.yProl - L.yCalc, s = (t: number) => t;
  const lin = Array.from({ length: 64 }, (_, k) => s(k / 63));
  // the stretch: nothing above the proliferative zone moves (the frame is the epiphysis); the added length grows evenly from the top of the proliferative zone to the bottom of the hypertrophic, and everything below is carried away by all of it
  const stretch = (part: string): Track => ({ kind: 'deform', part, mode: 'shift', origin: [0, L.yProl, 0], axis: [0, -1, 0], length: H, dir: [0, -1, 0], grow: true, curve: lin, amount: total });
  const carried = (part: string): Track => ({ kind: 'keys', part, keys: [{ at: 0, pos: [0, 0, 0], ease: 'linear' }, { at: 1, pos: [0, -total, 0], ease: 'linear' }] });
  const mid = (140 + L.yBottom) / 2;
  // the dividing cell: its daughters turn from side by side to one above the other (drawn), early in the window
  const divKeys: Key[] = [{ at: 0, rot: [0, 0, 0], color: [1, 0.9, 0.3], tint: 0 }, { at: 0.08, rot: [0, 0, 0], color: [1, 0.9, 0.3], tint: 0.8 }, { at: 0.3, rot: [0, 0, Math.PI / 2], color: [1, 0.9, 0.3], tint: 0.8 }, { at: 0.45, rot: [0, 0, Math.PI / 2], color: [1, 0.9, 0.3], tint: 0 }, { at: 1, rot: [0, 0, Math.PI / 2] }];
  const days = Array.from({ length: 64 }, (_, k) => (k / 63) * total);
  const frame = (y0: number, y1: number): [Vec3, Vec3] => [[-220, y1, -40], [220, y0, 40]];
  return {
    kind: 'computed', seconds: GR.DAYS_DRAWN * 86400, shown: GR.SHOWN, loop: false, span: `${GR.DAYS_DRAWN} days of growth at the knee`,
    units: { per: G.U, origin: [0, 1.25 - mid * G.U, 0] },
    note: `How much the column lengthens is computed from a measured rate: the distal femur adds about ${G.GROWTH_CM_YEAR} cm a year in childhood (Pritchett 1992), ${dayUm.toFixed(0)} µm a day, so ${total.toFixed(0)} µm in ${GR.DAYS_DRAWN} days, about ${(total / (G.HYPER[1] + 8)).toFixed(1)} hypertrophic cells' height. Drawn: the length is shown added evenly through the proliferative and hypertrophic zones (in life the swelling of the hypertrophic cells gives a large share, which differs between bones), and the epiphysis is held still while the shaft is pushed away.`,
    scale: 'In life the plate keeps its thickness: as fast as cells are added in the columns, the lowest ones die and are replaced by bone. Here only the adding is shown, so the plate ends a little thicker than it began.',
    phases: [
      { at: 0, name: 'The plate between epiphysis and shaft', look: ['Resting zone chondrocytes', 'Cartilage matrix'],
        text: 'A long bone grows in length only at its growth plates, discs of hyaline cartilage between the epiphysis and the shaft: cartilage can grow from within, bone cannot. From the epiphysis down: the resting zone, the proliferative zone, the zone of maturation and hypertrophy, and the zone of calcified matrix.' },
      { at: 0.08, name: 'A cell divides: growth hormone and IGF-1', look: ['Dividing chondrocyte'],
        text: 'In the proliferative zone the flat cells divide, and in the textbook picture the daughters slip into line so the column gains a cell. Growth hormone from the pituitary drives this directly and through IGF-1, made by the liver and by the cartilage itself. Too little growth hormone in childhood gives pituitary dwarfism; too much, gigantism.' },
      { at: 0.35, name: 'The columns lengthen and the cells swell', frame: frame(L.yHyp + 40, L.yCalc - 20),
        text: 'Lower down the cells stop dividing and swell to many times their volume (about 5,900 µm³ measured in one human plate). Division and swelling together push the epiphysis and the shaft apart, along the axis of the columns. In achondroplasia, an overactive FGFR3 slows both, and the limbs stay short.' },
      { at: 0.6, name: 'Calcified matrix: vessels and bone cells break in', look: ['Calcified cartilage (septa)', 'Capillary loops', 'Osteoblasts'],
        text: 'Round the lowest cells the matrix calcifies and the cells die. Capillaries from the shaft push up into the emptied lacunae, bringing osteoblasts, which lay bone on the calcified walls: the primary spongiosa. Osteoclasts below trim it into the spongy bone of the metaphysis.' },
      { at: 0.82, name: 'Closure: oestrogen ends growth', look: ['Resting zone chondrocytes', 'Bone of the epiphysis'],
        text: 'At puberty the sex hormones first speed growth (the growth spurt) and then close the plate: proliferation stops, the cartilage is replaced by bone, and only the epiphyseal line remains. Oestrogen does this in both sexes: a man whose oestrogen receptor did not work grew on into adulthood with open plates (Smith et al. 1994).' },
    ],
    tracks: [
      { kind: 'trace', title: `Length added to the bone (computed)`, x: { label: 'Time', unit: 'days', min: 0, max: GR.DAYS_DRAWN }, y: { label: 'length', unit: 'µm', min: 0, max: Math.ceil(total / 10) * 10 + 10 },
        series: [{ name: 'Length added', color: '#e0a458', values: days }], drawn: true },
      { kind: 'readout', items: [
        { label: 'Length added', unit: 'µm', values: days, digits: 0 },
        { label: 'Distal femur, per year', unit: 'cm', text: String(G.GROWTH_CM_YEAR) },
        { label: 'Per day', unit: 'µm', text: dayUm.toFixed(0) },
      ], note: `Computed from Pritchett's ${G.GROWTH_CM_YEAR} cm a year at the distal femur, ages seven to maturity (half that in the last two years).` },
      stretch('Cartilage matrix'), stretch('Proliferative zone chondrocytes'), stretch('Hypertrophic chondrocytes'), stretch('Dividing chondrocyte'),
      { kind: 'keys', part: 'Dividing chondrocyte', glow: 0.8, keys: divKeys },
      ...['Calcified cartilage (septa)', 'Capillary loops', 'Primary spongiosa (new bone)', 'Osteoblasts', 'Osteoclasts'].map(carried),
    ],
  };
}

export const scene: MicroScene = {
  key: 'growthplate', title: 'Growth plate (epiphyseal plate)', view: [0.2, 0.15, 1], study: ['skeletal'], build: growthplate, motion: growing(),
  names: ["Bone of the epiphysis", "Marrow spaces of the epiphysis", "Cartilage matrix", "Resting zone chondrocytes", "Proliferative zone chondrocytes", "Dividing chondrocyte", "Hypertrophic chondrocytes", "Calcified cartilage (septa)", "Capillary loops", "Primary spongiosa (new bone)", "Osteoblasts", "Osteoclasts"],
  of: (o) => o.tissue === 'bone' && /femur|tibia|fibula|humerus|radius|ulna/i.test(o.name),
  blurb: 'How a long bone grows in length: the zones of the growth plate from the resting cells under the epiphysis, through the columns of dividing and swelling cartilage cells, to the calcified cartilage that vessels and osteoblasts turn into bone. (The flat bones of the skull vault form without a cartilage model and have no such plate; most of the clavicle forms the same way, with a growth plate only at its sternal end: see Intramembranous ossification.)',
};
