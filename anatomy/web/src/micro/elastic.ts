import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Elastic cartilage, as in the auricle and the epiglottis: chondrocytes in lacunae, as in hyaline cartilage, in a matrix
 * threaded with a network of elastic fibres, under a perichondrium. In micrometres, then enlarged by one factor.
 * Text: OpenStax A&P 2e 4.3 ("Elastic cartilage contains elastic fibers as well as collagen and proteoglycans"; "The
 * external ear contains elastic cartilage"; "Elastic fiber contains the protein elastin along with lesser amounts of other
 * proteins and glycoproteins"; "A layer of dense irregular connective tissue, the perichondrium, encapsulates the
 * cartilage"; https://openstax.org/books/anatomy-and-physiology-2e/pages/4-3-connective-tissue-supports-and-protects).
 * No measurement of human elastic cartilage itself was found in the sources opened this round (a search of PMC for the
 * auricle gave tissue-engineering papers without native sizes), so the cell and perichondrium sizes are those of the
 * Cartilage and tendon scene, reused, and the fibres are drawn.
 */
const E = {
  /** metres of the scene per micrometre: 800 times life size, as the Cartilage and tendon scene */
  U: 8e-4,
  /** a chondrocyte. measured: in hyaline cartilage, mean cell diameter 13 um in adult human articular cartilage (Hunziker et al. 2002), 10 to 30 um (Scholten et al. 2011), as in cartilage.ts; reused here for elastic cartilage, whose own cells were not measured in the sources opened */
  CHONDROCYTE: 15,
  /** the perichondrium. measured: on human nasal (hyaline) cartilage, 186 +/- 146 um, range 90-596 um (Karacalar et al. 2005, as in cartilage.ts); reused here. No measurement on the auricle was found */
  PERICHONDRIUM: 100,
  /** capillary. measured: 5-10 um (OpenStax A&P 2e 20.1, as in cartilage.ts) */
  CAP: 8,
  /** an elastic fibre, across. Drawn: fine fibres, drawn this thick so that they show at this enlargement; no size was taken from a source */
  FIBRE_DRAWN: 2,
  /** how many fibres the network is drawn with, and how far each runs (um). Drawn */
  FIBRES_DRAWN: 140, FIBRE_RUN_DRAWN: 160,
  /** the block: width, depth from the perichondrium in, and thickness of the slice (um). Drawn; the plate of the auricle is
   *  much thicker than the depth shown, and its far face, with a second perichondrium, is not drawn */
  BLOCK_DRAWN: [300, 420, 60] as [number, number, number],
};

function elastic() {
  const { U } = E, rand = rng(311), [W, T, D2] = E.BLOCK_DRAWN, D = D2 / 2, x0 = -W / 2, top = T - E.PERICHONDRIUM;
  const matrix = box(x0, 0, -D, x0 + W, top, D), peri = box(x0, top, -D, x0 + W, T, D);
  // chondrocytes, single near the perichondrium (flattened) and in groups of two to four deeper in, each in its lacuna
  const cells: THREE.BufferGeometry[] = [], lacunae: THREE.BufferGeometry[] = [], centres: THREE.Vector3[] = [];
  let cAt = V(0, 0, 0);
  for (let i = 0; i < 24; i++) {
    const y = 26 + rand() * (top - 60), deep = 1 - y / top, c = V(x0 + 24 + rand() * (W - 48), y, D + 1), n = deep > 0.55 ? 3 + Math.round(rand()) : deep > 0.25 ? 2 : 1, r = (E.CHONDROCYTE / 2) * (0.75 + 0.45 * deep);
    for (let k = 0; k < n; k++) {
      const p = V(c.x + (k % 2) * r * 2.3, c.y + Math.floor(k / 2) * r * 2.2, c.z), ry = n === 1 ? r * 0.6 : r * 0.9;
      cells.push(blob(r, ry, 4, p.x, p.y, p.z, 10));
      lacunae.push(new THREE.TorusGeometry(1, 0.12, 5, 18).scale(r + 2.2, ry + 2.2, 1.6).translate(p.x, p.y, p.z));
      centres.push(p);
    }
    if (i === 4) cAt = c;
  }
  // the elastic fibre network: branching, wavy strands through the whole matrix, close round the lacunae
  const fibres: THREE.BufferGeometry[] = [];
  const inside = (p: THREE.Vector3) => p.set(THREE.MathUtils.clamp(p.x, x0 + 3, x0 + W - 3), THREE.MathUtils.clamp(p.y, 3, top - 3), THREE.MathUtils.clamp(p.z, -D + 3, D + 0.5));
  for (let i = 0; i < E.FIBRES_DRAWN; i++) {
    const near = i % 3 === 0 && centres.length ? centres[Math.floor(rand() * centres.length)] : null;
    let p = near ? V(near.x + (rand() - 0.5) * 30, near.y + (rand() - 0.5) * 30, D - rand() * 8) : V(x0 + rand() * W, rand() * top, D - rand() * D * 1.6);
    let d = V(rand() - 0.5, rand() - 0.5, (rand() - 0.5) * 0.3).normalize();
    const pts = [inside(p.clone())], steps = Math.round(E.FIBRE_RUN_DRAWN / 12);
    for (let k = 0; k < steps; k++) { d = d.add(V(rand() - 0.5, rand() - 0.5, (rand() - 0.5) * 0.3).multiplyScalar(0.9)).normalize(); p = p.clone().addScaledVector(d, 12); pts.push(inside(p.clone())); }
    fibres.push(tube(pts, E.FIBRE_DRAWN / 2, 4, 2));
  }
  // fibroblasts and chondroblasts of the perichondrium, and a capillary in it
  const blasts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) blasts.push(blob(11, 2.6, 4, x0 + 22 + i * 28, top + E.PERICHONDRIUM * (0.2 + 0.55 * (i % 2)), D + 1, 8));
  const cap = tube([V(x0, top + 70, D - 6), V(0, top + 64, D - 4), V(x0 + W, top + 72, D - 6)], E.CAP / 2, 8, 4);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -T / 2, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, (v.y - T / 2) * U + lift, v.z * U);
  const parts: MicroPart[] = [
    { id: 'micro-el-matrix', name: 'Matrix', kind: 'collagen and proteoglycan, as in hyaline cartilage', cls: 'organ', color: [0.4, 0.52, 0.62], geometry: fin(matrix), label: at(V(x0 + 40, top * 0.15, D)),
      clue: 'The firm gel round the cells, the same as in the glassy cartilage of the joints and airway rings, with no blood vessels in it.',
      description: 'The ground substance of the cartilage: type II collagen and proteoglycans that hold water, as in hyaline cartilage. Like all cartilage it has no blood vessels, nerves or lymphatics: the cells are fed by diffusion from the perichondrium.' },
    { id: 'micro-el-fibres', name: 'Elastic fibres', kind: `elastin · drawn ${E.FIBRE_DRAWN} µm across`, cls: 'organ', color: [0.1, 0.03, 0.12], geometry: fin(merge(fibres)), label: at(V(x0 + W * 0.7, top * 0.55, D)),
      clue: 'A dense, branching net of fibres made mostly of one rubbery protein. They let the ear be bent and spring back to its shape.',
      description: 'What sets elastic cartilage apart: a dense, branching network of elastic fibres through the matrix, thickest round the lacunae. An elastic fibre is mostly the protein elastin, cross-linked so that it can be stretched and recoil, on a scaffold of fibrillin microfibrils (fibrillin is the protein altered in Marfan syndrome). In a histology section they are shown by an elastin stain (Verhoeff\'s, which colours them black, Weigert\'s resorcin-fuchsin, dark purple, or orcein, red-brown); they are drawn here in a dark mauve after it. With the usual stain they hardly show. The auricle and the outer part of the ear canal, the cartilage of the auditory (Eustachian) tube, the epiglottis and the small corniculate and cuneiform cartilages of the larynx are elastic cartilage: they bend and spring back.' },
    { id: 'micro-el-cells', name: 'Chondrocytes', kind: `${E.CHONDROCYTE} µm · single and in small groups`, cls: 'organ', color: [0.78, 0.56, 0.32], geometry: fin(merge(cells)), label: at(cAt),
      clue: 'The cells of the tissue, each in its own cavity in the gel; deeper in they lie in twos and fours, the offspring of one cell.',
      description: 'The cells of cartilage, as in hyaline cartilage: each in a lacuna of the matrix it made, flattened and single near the perichondrium, rounder and in small groups (isogenous groups) deeper in. In elastic cartilage they make the elastic fibres as well as the collagen and proteoglycan. The cells are drawn at the size measured in hyaline cartilage: no measurement of elastic cartilage cells was found.' },
    { id: 'micro-el-lacunae', name: 'Lacunae', kind: 'the space each cell sits in', cls: 'organ', color: [0.9, 0.88, 0.8], geometry: fin(merge(lacunae)), label: at(V(cAt.x + E.CHONDROCYTE * 0.7, cAt.y, D + 2)),
      clue: 'The small cavities in the matrix, each holding a cell; in a section the cell often shrinks away from the wall and the cavity shows as a pale ring.',
      description: 'A lacuna is the space in the matrix that a chondrocyte occupies (OpenStax 4.3), as in hyaline cartilage and, with osteocytes, in bone. The elastic fibres are densest in the matrix just round it.' },
    { id: 'micro-el-peri', name: 'Perichondrium', kind: `${E.PERICHONDRIUM} µm`, cls: 'organ', color: [0.62, 0.44, 0.4], geometry: fin(merge([peri, ...blasts])), label: at(V(x0 + 50, T - 8, D)),
      clue: 'A sheath of dense connective tissue round the cartilage, carrying the blood vessels it lacks; its inner cells add new cartilage to the surface.',
      description: 'A layer of dense irregular connective tissue encapsulating the cartilage (OpenStax 4.3). Elastic cartilage always has one (unlike the articular cartilage of joints). Its vessels feed the cartilage by diffusion, and its inner cells (chondroblasts) lay down new cartilage on the surface (appositional growth). In the ear, skin lies directly on it; a blow can bleed between perichondrium and cartilage (an auricular haematoma), cutting the cartilage off from its supply: untreated, the cartilage dies and scars into a "cauliflower ear".' },
    { id: 'micro-el-cap', name: 'Capillary of the perichondrium', kind: `${E.CAP} µm`, cls: 'artery', color: [0.7, 0.2, 0.18], geometry: fin(cap), label: at(V(0, top + 64, D)),
      description: 'A capillary in the perichondrium: the nearest blood supply to the cartilage cells, which are fed by diffusion through the matrix.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the elastic fibres, drawn thicker than life so that they show. A slice ${D2} µm thick, ${T} µm from the surface in; the plate of the auricle is thicker than this, and its far face, with a second perichondrium, is not drawn.`,
    'The three kinds of cartilage: hyaline (joint surfaces, ribs, airway rings, nose; the growth plate), elastic (the external ear and its canal, the auditory tube, the epiglottis), and fibrocartilage (the intervertebral discs, the menisci, the pubic symphysis). All three have chondrocytes in lacunae and no blood vessels; elastic cartilage adds elastic fibres, fibrocartilage thick type I collagen.',
    'Sizes: the cells and the perichondrium are drawn at the sizes measured in hyaline cartilage (the Cartilage and tendon scene): no measurement of elastic cartilage itself was found. The number, course and thickness of the fibres are drawn.',
    'Colour: the fibres are drawn dark, after the way an elastin stain shows them, not as they look unstained.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'elastic', title: 'Elastic cartilage', view: [0.25, 0.2, 1], study: ['skeletal', 'respiratory'], build: elastic,
  names: ["Matrix", "Elastic fibres", "Chondrocytes", "Lacunae", "Perichondrium", "Capillary of the perichondrium"],
  of: (o) => /epiglottis|corniculate|cuneiform cartilage|auditory tube|^(helix|antihelix|crura of antihelix|tragus|antitragus|concha of auricle|cavity of concha|cymba conchae|eminentia conchae|eminentia scaphae|eminentia fossae triangularis|fossa antihelica|triangular fossa|anterior notch of auricle|intertragic incisure)$/i.test(o.name),
  blurb: 'Elastic cartilage, the tissue of the external ear and the epiglottis: chondrocytes in lacunae as in hyaline cartilage, in a matrix threaded with a dense network of elastic fibres, under a perichondrium.',
};
