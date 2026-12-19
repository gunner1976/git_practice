import * as THREE from 'three';
import { blob, rng, merge, V, stick, box, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Fibrocartilage, in the intervertebral disc: a block cut from the annulus fibrosus where it meets the nucleus pulposus,
 * resting on the cartilage endplate. The lamellae are concentric rings round the nucleus; over a block this small they
 * are flat sheets, one behind the other, each cut back a little more than the one behind it so that all of them show.
 * In micrometres, then enlarged by one factor. "measured": checked against the source named; a constant with neither
 * word is a choice made for the drawing (named _DRAWN).
 */
const F = {
  /** metres of the scene per micrometre: 400 times life size */
  U: 4e-4,
  /** a lamella of the annulus, thick: drawn at a value inside the published range. measured: the human annulus has 15-25 lamellae of varied width, 0.05-0.5 mm, thicker from outer to inner (Hershkovitz et al. 2026, Life 16:466, a review citing earlier studies; CC BY; https://www.mdpi.com/2075-1729/16/3/466) */
  LAMELLA: 110, LAMELLAE_IN_DISC: [15, 25] as [number, number],
  /** the angle the collagen bundles make with the horizontal, alternating in sign from one lamella to the next. measured: mean collagen fibre angles 21-31 degrees in the outer annulus and 15-19 in the inner, in moderately degenerated human discs (Pfirrmann grade III) by second harmonic generation microscopy (Dittmar, van Rijsbergen and Ito 2016, Global Spine J 6:439, abstract read via Europe PMC; https://doi.org/10.1055/s-0035-1564805) */
  ANGLE_OUTER: 26, ANGLE_INNER: 17,
  /** a bundle of collagen fibres, across. measured: type I collagen fibres about 10 um in diameter (Salvatore et al. 2021, as in the Cartilage and tendon scene, cartilage.ts) */
  BUNDLE: 10,
  /** a chondrocyte-like cell of the inner annulus and the nucleus. measured: mean cell diameter 13 um in adult human articular cartilage (Hunziker et al. 2002, as in the Cartilage and tendon scene) */
  CHONDROCYTE: 13,
  /** how many cells the nucleus pulposus holds. measured: chondrocyte-like cells at a low density, approximately 5000 cells/mm3 (Conza et al. 2026, Medicina 62:758, a review; CC BY; https://www.mdpi.com/1648-9144/62/4/758) */
  NP_CELLS_PER_MM3: 5000,
  /** the cartilage endplate, thick. measured: mean thickness 0.62 +/- 0.29 mm, thinner at the centre (as cited by Hershkovitz et al. 2026, above). Only its upper part is drawn: see ENDPLATE_SHOWN_DRAWN */
  ENDPLATE: 620,
  /** the share of the adult disc's volume that is nucleus. measured: 40-50 % (Hershkovitz et al. 2026, above) */
  NP_SHARE: [40, 50] as [number, number],
  /** the block: width (round the disc), height (up the spine), and the depth of nucleus behind the lamellae; how much of the endplate is shown. Drawn */
  BLOCK_DRAWN: [760, 420, 170] as [number, number, number], ENDPLATE_SHOWN_DRAWN: 90,
  /** a fibroblast-like cell of the outer annulus, length and width. Drawn: no human size was found in the sources opened */
  FIBROBLAST_DRAWN: [24, 6] as [number, number],
  /** the spacing of the bundles across a lamella, and the depth of the layer of nucleus whose cells are drawn (the cells are counted from the density for that layer). Drawn */
  SPACING_DRAWN: 20, CELL_LAYER_DRAWN: 20,
};

/** a line at angle a (radians) through the point (0, c) clipped to the rectangle [x0, x1] by [y0, y1]: its two ends, or null */
function clip(a: number, c: number, x0: number, x1: number, y0: number, y1: number): [number, number, number, number] | null {
  const t = Math.tan(a); let xa = x0, xb = x1;
  if (Math.abs(t) > 1e-6) { const xy0 = (y0 - c) / t, xy1 = (y1 - c) / t; xa = Math.max(x0, Math.min(xy0, xy1)); xb = Math.min(x1, Math.max(xy0, xy1)); }
  if (xb - xa < 8) return null;
  return [xa, c + t * xa, xb, c + t * xb];
}

function fibrocartilage() {
  const { U } = F, rand = rng(211), [W, H, NPD] = F.BLOCK_DRAWN, T = F.LAMELLA, n = 4, x0 = -W / 2, y0 = -H / 2, y1 = H / 2;
  // lamella k (0 the outermost, nearest the eye) has its front face at z = zf(k) and is cut back on the right to xEnd(k)
  const zf = (k: number) => n * T - k * T, xEnd = (k: number) => x0 + W * (0.36 + 0.16 * k);
  const outerSlabs: THREE.BufferGeometry[] = [], innerSlabs: THREE.BufferGeometry[] = [], oneWay: THREE.BufferGeometry[] = [], otherWay: THREE.BufferGeometry[] = [];
  const fibro: THREE.BufferGeometry[] = [], chondro: THREE.BufferGeometry[] = [], halo: THREE.BufferGeometry[] = [];
  for (let k = 0; k < n; k++) {
    (k < 2 ? outerSlabs : innerSlabs).push(box(x0, y0, zf(k) - T, xEnd(k), y1, zf(k) - 1));
    const deg = (k < 2 ? F.ANGLE_OUTER : F.ANGLE_INNER) * (k % 2 ? -1 : 1), a = (deg * Math.PI) / 180;
    // only the stretch that is not hidden by the lamella in front of it is drawn
    const left = k ? xEnd(k - 1) - 6 : x0, right = xEnd(k), step = F.SPACING_DRAWN / Math.cos(a), span = Math.abs(Math.tan(a)) * W;
    for (let c = y0 - span; c < y1 + span; c += step) {
      const seg = clip(a, c, left, right, y0 + F.BUNDLE / 2, y1 - F.BUNDLE / 2);
      if (!seg) continue;
      const g = stick(V(seg[0], seg[1], zf(k) - 3), V(seg[2], seg[3], zf(k) - 3), F.BUNDLE / 2, 6, true);
      (k % 2 ? otherWay : oneWay).push(g);
      // cells in rows between the bundles, lying along them
      const len = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]), off = V(-Math.sin(a), Math.cos(a), 0).multiplyScalar(F.SPACING_DRAWN / 2);
      for (let s = 14 + rand() * 20; s < len - 10; s += 38 + rand() * 30) {
        const p = V(seg[0] + ((seg[2] - seg[0]) * s) / len, seg[1] + ((seg[3] - seg[1]) * s) / len, zf(k) + 1).add(off);
        if (p.y < y0 + 8 || p.y > y1 - 8 || p.x < left + 6 || p.x > right - 6) continue;
        if (k < 2) { const [l, w] = F.FIBROBLAST_DRAWN; fibro.push(blob(l / 2, w / 2, w / 2, 0, 0, 0, 8).rotateZ(a).translate(p.x, p.y, p.z)); }
        else { const r = F.CHONDROCYTE / 2; chondro.push(blob(r, r * 0.9, r * 0.8, p.x, p.y, p.z, 10)); halo.push(blob(r + 3, r * 0.9 + 3, r * 0.8 + 1, p.x, p.y, p.z - 1.5, 10)); }
      }
    }
  }
  // the nucleus pulposus behind the innermost lamella
  const zN = zf(n - 1) - T, nucleus = box(x0, y0, zN - NPD, x0 + W, y1, zN);
  // its cells: counted from the measured density for a layer under the faces that show (front strip and top)
  const L = F.CELL_LAYER_DRAWN, frontStrip = (x0 + W - xEnd(n - 1)) * H * L, top = W * NPD * L, mm3 = (frontStrip + top) * 1e-9, count = Math.max(1, Math.round(mm3 * F.NP_CELLS_PER_MM3));
  const npCells: THREE.BufferGeometry[] = [], r = F.CHONDROCYTE / 2;
  for (let i = 0; i < count; i++) {
    const onTop = rand() < top / (frontStrip + top);
    const p = onTop ? V(x0 + 10 + rand() * (W - 20), y1 - 4, zN - 10 - rand() * (NPD - 20)) : V(xEnd(n - 1) + 10 + rand() * (x0 + W - xEnd(n - 1) - 20), y0 + 10 + rand() * (H - 20), zN + 1);
    npCells.push(blob(r, r * 0.9, r * 0.9, p.x, p.y, p.z, 10), blob(r + 4, r * 0.9 + 4, r * 0.9 + 4, p.x, p.y, p.z - 0.5, 10));
  }
  // the cartilage endplate under the lamellae and the nucleus: hyaline cartilage, its cells in small groups
  const E = F.ENDPLATE_SHOWN_DRAWN, endplate = box(x0, y0 - E, zN - NPD, x0 + W, y0, zf(0));
  const epCells: THREE.BufferGeometry[] = [];
  for (let x = x0 + 20; x < x0 + W - 10; x += 34 + rand() * 18) { const y = y0 - 18 - rand() * (E - 36); for (let j = 0; j < 1 + Math.floor(rand() * 2); j++) epCells.push(blob(r, r * 0.8, r * 0.8, x + j * (r * 2 + 2), y, zf(0) + 1, 10)); }

  const lift = 1.25, cz = (zf(0) + zN - NPD) / 2, fin = (g: THREE.BufferGeometry) => g.translate(0, 0, -cz).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, (v.z - cz) * U);
  const deg = (v: number) => `${v}°`;
  const parts: MicroPart[] = [
    { id: 'micro-fc-outer', name: 'Outer annulus lamellae', kind: `drawn ${T} µm each · 15–25 in a disc`, cls: 'organ', color: [0.3, 0.32, 0.37], geometry: fin(merge(outerSlabs)), label: at(V(x0 + 30, y1 - 30, zf(0))),
      clue: 'The tough outer rings of the disc, mostly collagen in sheets, anchored to the rims of the vertebrae.',
      description: `The outer annulus fibrosus: concentric sheets (lamellae) of collagen, ${F.LAMELLAE_IN_DISC[0]} to ${F.LAMELLAE_IN_DISC[1]} of them in a human disc, each 0.05 to 0.5 mm thick, the inner ones thicker. It is the more fibrous part, nearest to dense connective tissue: mostly type I collagen in tight bundles. It is anchored to the rims of the vertebral bodies and holds in the pressure of the nucleus. A weakened posterior annulus is where a disc herniates.` },
    { id: 'micro-fc-inner', name: 'Inner annulus lamellae', kind: 'more cartilage-like', cls: 'organ', color: [0.24, 0.31, 0.42], geometry: fin(merge(innerSlabs)), label: at(V(xEnd(2) - 40, y1 - 30, zf(2))),
      clue: 'The inner rings of the disc, closer to cartilage: more of the matrix that holds water, round cells, and the collagen of hyaline cartilage as well as that of tendon.',
      description: 'The inner annulus is fibrocartilage proper: its lamellae have more proteoglycan (aggrecan, which holds water) and more type II collagen, the collagen of hyaline cartilage, beside type I, and its cells are round and chondrocyte-like. Fibrocartilage is the only cartilage with type I collagen as well as type II. Most inner lamellae insert into the cartilage endplate.' },
    { id: 'micro-fc-fibres-a', name: 'Collagen bundles (tilted one way)', kind: `about ${deg(F.ANGLE_OUTER)} outer, ${deg(F.ANGLE_INNER)} inner · ${F.BUNDLE} µm`, cls: 'organ', color: [0.78, 0.62, 0.36], geometry: fin(merge(oneWay)), label: at(V(x0 + 90, -40, zf(0) + 4)),
      clue: 'Parallel cords of fibre in one sheet, all slanting the same way; in the sheet behind they slant the opposite way.',
      description: `In each lamella the collagen bundles are parallel and slant at an angle to the horizontal (measured ${F.ANGLE_OUTER - 5}–${F.ANGLE_OUTER + 5}° in the outer annulus and ${F.ANGLE_INNER - 2}–${F.ANGLE_INNER + 2}° in the inner, in discs with moderate degeneration). In the next lamella they slant the other way: a crossed, angle-ply layup, like plywood. Under a twist, the bundles slanting with it are stretched and the others go slack, so the disc resists twisting either way.` },
    { id: 'micro-fc-fibres-b', name: 'Collagen bundles (tilted the other way)', kind: 'the next lamella: the opposite slant', cls: 'organ', color: [0.4, 0.6, 0.8], geometry: fin(merge(otherWay)), label: at(V(xEnd(0) + 40, 60, zf(1) + 4)),
      clue: 'The fibres of the next sheet in, slanting the opposite way to those in front, so that the layers cross like plywood.',
      description: 'The bundles of the alternate lamellae slant the opposite way. The alternation makes the annulus strong in twisting and bending in every direction while still letting it bulge a little, and lets the lamellae slide on one another (interlamellar shear). Tears often start between lamellae, where they separate (delamination).' },
    { id: 'micro-fc-fibroblasts', name: 'Fibroblast-like cells', kind: `outer annulus · drawn ${F.FIBROBLAST_DRAWN[0]} µm long`, cls: 'organ', color: [0.85, 0.3, 0.25], geometry: fin(merge(fibro)), label: at(V(x0 + 150, 120, zf(0) + 4)),
      clue: 'Long thin cells in rows between the collagen bundles of the outer rings, lying along them.',
      description: 'The cells of the outer annulus are elongated and fibroblast-like, lying in rows between the bundles and along them, like the cells of tendon. In the embryo the annulus cells, from the sclerotome of the somites, line up in concentric circles and lay the collagen of the lamellae along themselves.' },
    { id: 'micro-fc-chondro', name: 'Chondrocyte-like cells', kind: `inner annulus · ${F.CHONDROCYTE} µm`, cls: 'organ', color: [0.85, 0.3, 0.25], geometry: fin(merge(chondro)), label: at(V(xEnd(1) + 50, -80, zf(2) + 6)),
      clue: 'Round cells in rows between the bundles of the inner rings, each in a little space of its own.',
      description: 'In the inner annulus the cells are round and chondrocyte-like, each in a lacuna, lined up in rows between the collagen bundles: the look that tells fibrocartilage from hyaline cartilage (scattered cells in a glassy matrix) and from tendon (long cells, no lacunae).' },
    { id: 'micro-fc-lacunae', name: 'Lacunae', kind: 'the spaces the cells sit in', cls: 'organ', color: [0.55, 0.62, 0.72], geometry: fin(merge(halo)), label: at(V(xEnd(2) + 20, 20, zf(3) + 6)),
      description: 'Each chondrocyte-like cell sits in a space in the matrix (a lacuna), as in all cartilage. The adult disc has blood vessels only in the outermost lamellae of the annulus; the inner annulus and the nucleus (avascular at every age) have none, so most of its cells live on what diffuses in, through the endplates and from the outer edge.' },
    { id: 'micro-fc-np', name: 'Nucleus pulposus', kind: `gel · ${F.NP_SHARE[0]}–${F.NP_SHARE[1]} % of the disc`, cls: 'organ', color: [0.34, 0.4, 0.5], geometry: fin(nucleus), label: at(V(x0 + W - 50, 0, zN)),
      clue: 'The soft, watery centre of the disc. It resists compression and spreads the load outward onto the rings.',
      description: `The gel-like centre of the disc, ${F.NP_SHARE[0]}–${F.NP_SHARE[1]} % of its volume in an adult: a highly hydrated gel of aggrecan (which draws in water) with fine, randomly oriented collagen (mostly type II) and elastin. Under load it presses outward evenly on the annulus. It comes from the notochord. With age it loses water, so the disc thins and stiffens. Through a weakened posterior annulus it can protrude, usually posterolaterally, beside the narrow posterior longitudinal ligament: a herniated disc, most often at L4/L5 or L5/S1, which may press on a spinal nerve root (sciatica).` },
    { id: 'micro-fc-npcells', name: 'Nucleus pulposus cells', kind: `about ${F.NP_CELLS_PER_MM3} per mm³ · ${count} drawn`, cls: 'organ', color: [0.9, 0.4, 0.3], geometry: fin(merge(npCells)), label: at(V(x0 + W - 60, y1 - 4, zN - 60)),
      clue: 'A few scattered round cells in the gel at the centre of the disc; in a child there were also large cells left from the notochord.',
      description: `Chondrocyte-like cells scattered sparsely in the gel (about ${F.NP_CELLS_PER_MM3} per cubic millimetre), each sometimes in a capsule. Large vacuolated notochordal cells fill the young nucleus but in humans dwindle through childhood and are largely gone by about the age of ten. The ${count} drawn are the number that density gives for a ${F.CELL_LAYER_DRAWN} µm layer under the faces that show.` },
    { id: 'micro-fc-endplate', name: 'Cartilage endplate', kind: `hyaline · ${F.ENDPLATE} µm thick (top ${F.ENDPLATE_SHOWN_DRAWN} µm shown)`, cls: 'organ', color: [0.22, 0.3, 0.42], geometry: fin(merge([endplate, ...epCells])), label: at(V(x0 + 40, y0 - F.ENDPLATE_SHOWN_DRAWN / 2, zf(0))),
      clue: 'A thin glassy plate between the disc and the bone of the vertebra, through which the disc is fed.',
      description: `A layer of hyaline cartilage (type II collagen and proteoglycan) between the disc and the bony vertebral body, about ${(F.ENDPLATE / 1000).toFixed(1)} mm thick and thinner at the centre. The inner lamellae and the nucleus are anchored to it, and nutrients diffuse through it from the vessels of the vertebral body into the disc, which has none of its own except in the outermost lamellae of the annulus. Only its upper part is drawn.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. Four lamellae are drawn, each ${T} µm thick (measured 50–500 µm; a disc has ${F.LAMELLAE_IN_DISC[0]}–${F.LAMELLAE_IN_DISC[1]}), the outer two slanting at ±${F.ANGLE_OUTER}° and the inner two at ±${F.ANGLE_INNER}°; the cells of the nucleus are counted from their measured density (${F.NP_CELLS_PER_MM3} per mm³).`,
    'Simplified: the lamellae are flat over a block this small (in the disc they are rings round the nucleus); the bundles are drawn only on the face of each lamella that shows; the change from outer to inner annulus is a step here and gradual in life; the endplate is cut, only its top shown; the shapes of the outer cells are drawn.',
    'The same tissue, fibrocartilage, joins the pubic bones at the pubic symphysis, makes the menisci of the knee, the labra of the shoulder and hip and the articular discs, and lines the bone end of many tendons and ligaments: at a fibrocartilaginous enthesis the tendon passes through four zones, tendon, uncalcified fibrocartilage, calcified fibrocartilage (behind a tidemark) and bone.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'fibrocartilage', title: 'Fibrocartilage: the intervertebral disc', view: [0.35, 0.5, 1], study: ['skeletal'], build: fibrocartilage,
  names: ["Outer annulus lamellae", "Inner annulus lamellae", "Collagen bundles (tilted one way)", "Collagen bundles (tilted the other way)", "Fibroblast-like cells", "Chondrocyte-like cells", "Lacunae", "Nucleus pulposus", "Nucleus pulposus cells", "Cartilage endplate"],
  of: (o) => /intervertebral disc|nucleus pulposus|interpubic disc|symphysis|^(medial|lateral) meniscus$|labrum|articular disc/i.test(o.name),
  blurb: 'Fibrocartilage, the tissue of the intervertebral disc, the menisci and the pubic symphysis: crossed lamellae of collagen in the annulus fibrosus, slanting one way then the other, with cells in rows between the bundles; the gel of the nucleus pulposus; and the cartilage endplate. Type I collagen as in tendon, with type II as in hyaline cartilage.',
};
