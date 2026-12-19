import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Compact and spongy bone. In micrometres, then enlarged by one factor. "reference": the usual value of histology
 * texts (see the README for which were checked against a source).
 */
const B = {
  /** metres of the scene per micrometre: 300 times life size */
  U: 3e-4,
  /** osteon, across; its central canal. measured: osteons 170-250 um in diameter; Haversian canal 60-90 um in diameter; human femur: osteon radius 116 +/- 36 um, canal radius 40 +/- 22 um (Shah, Thomsen and Palmquist 2018, J Dent Res (PMC6055115); Repp et al. 2017, Bone Reports (PMC5369863); https://pmc.ncbi.nlm.nih.gov/articles/PMC6055115/) */
  OSTEON: 220, CANAL: 70,
  /** a lamella. measured: 4 to 20 lamellae, each 3 to 7 um thick (Elsevier Complete Anatomy: Osteon (citing Dorland 2011; Gray 2016 gives 5-20 rings); https://www.elsevier.com/resources/anatomy/skeletal-system/bone/osteon/15958). 2012, Anat Rec, snippet) measured a thicker mean of 9.0 +/- 2.13 um in human cortical bone */
  LAMELLAE: 6,
  /** lacuna with its osteocyte. measured: lacunae about 15 um in their largest dimension; human lacunae about 14-25 um long and 5-10 um wide (Repp et al. 2017, Bone Reports (PMC5369863); Sci Rep 2020, doi 10.1038/s41598-020-61269-8 (search snippet); https://pmc.ncbi.nlm.nih.gov/articles/PMC5369863). The 15 um figure was read in the full text; the length and width ranges come from a search snippet of the Scientific Reports paper (publisher page redirected to a login) */
  LACUNA: [20, 9] as [number, number],
  /** canaliculus. measured: canaliculi of about 300 nm in diameter (reported values 100-500 nm); 100-400 nm (Repp et al. 2017, Bone Reports (PMC5369863); Shah et al. 2018, J Dent Res (PMC6055115); https://pmc.ncbi.nlm.nih.gov/articles/PMC5369863) */
  CANALICULUS: 0.3,
  /** a trabecula of spongy bone. measured: normal reference trabecular thickness 144.5 +/- 17.1 um (iliac crest) (Hatano et al. 2020, Arch Osteoporos (PMC7661412), reference value in a bone biopsy case report; https://pmc.ncbi.nlm.nih.gov/articles/PMC7661412/). Other human iliac crest series seen in search snippets: 131.3 +/- 28.1 um and 105 +/- 15 um (range 71-162 um) */
  TRABECULA: 150,
  /** osteoclast, across: drawn at 80 um, inside the published size, and the one size used by every bone scene (the Growth plate and Bone remodelling scenes import it as OSTEOCLAST_UM). measured: very large (up to 100 um), multinucleated: about 5-10 nuclei visible in a section, up to 50 in the cell (UNSW Embryology: Osteoclast histology image page; https://embryology.med.unsw.edu.au/embryology/index.php/File:Osteoclast.jpg). Wikipedia (snippet) gives a larger 150-200 um for human osteoclasts on bone */
  OSTEOCLAST: 80,
};
/** the osteoclast's size, shared with the other bone scenes so that all of them draw and label one value */
export const OSTEOCLAST_UM = B.OSTEOCLAST;
/** its label, the same in every bone scene */
export const OSTEOCLAST_SAYS = `drawn ${B.OSTEOCLAST} µm; up to 100 µm in life`;

function bone() {
  const { U } = B, rand = rng(29), R = B.OSTEON / 2, H = 700;
  // osteons side by side, standing along the length of the bone; the middle one is drawn telescoped, each lamella lower than the one inside it
  const centres: [number, number][] = [[0, 0], [-R * 2.02, 0], [R * 2.02, 0], [-R * 1.01, -R * 1.75], [R * 1.01, -R * 1.75]];
  const lam: THREE.BufferGeometry[] = [], vessels: THREE.BufferGeometry[] = [], cyt: THREE.BufferGeometry[] = [], cana: THREE.BufferGeometry[] = [];
  const ringOf = (r0: number, r1: number, h: number) => new THREE.LatheGeometry([new THREE.Vector2(r0, 0), new THREE.Vector2(r1, 0), new THREE.Vector2(r1, h), new THREE.Vector2(r0, h), new THREE.Vector2(r0, 0)], 28);
  const step = (R - B.CANAL / 2) / B.LAMELLAE;
  let lacAt = V(0, 0, 0), canAt = V(0, 0, 0);
  centres.forEach(([x, z], i) => {
    for (let k = 0; k < B.LAMELLAE; k++) {
      const r0 = B.CANAL / 2 + k * step, h = i === 0 ? H + 260 - k * 55 : H;
      lam.push(ringOf(r0 + 0.8, r0 + step - 0.8, h).translate(x, 0, z));
      // osteocytes in their lacunae between the lamellae, seen on the top face, with canaliculi running towards the canal
      if (k < B.LAMELLAE - 1) for (let j = 0; j < 5 + k * 2; j++) {
        const t = (j / (5 + k * 2)) * Math.PI * 2 + k, rr = r0 + step, top = i === 0 ? H + 260 - (k + 1) * 55 : H;
        cyt.push(blob(B.LACUNA[1] / 2, B.LACUNA[1] / 2 * 0.8, B.LACUNA[0] / 2, 0, 0, 0, 7).rotateY(-t).translate(x + Math.cos(t) * rr, top + 1, z + Math.sin(t) * rr));
        cana.push(stick(V(x + Math.cos(t) * (rr - step * 0.95), top + 1.5, z + Math.sin(t) * (rr - step * 0.95)), V(x + Math.cos(t) * (rr + step * 0.95), top + 1.5, z + Math.sin(t) * (rr + step * 0.95)), 0.75, 3));
        if (i === 0 && k === 2 && j === 2) { lacAt = V(x + Math.cos(t) * rr, top + 4, z + Math.sin(t) * rr); canAt = V(x + Math.cos(t) * (rr + step * 0.6), top + 3, z + Math.sin(t) * (rr + step * 0.6)); }
      }
    }
    const top = i === 0 ? H + 330 : H + 60;
    vessels.push(stick(V(x - 7, -60, z), V(x - 7, top, z), 7, 8), stick(V(x + 9, -60, z + 3), V(x + 9, top, z + 3), 10, 8), stick(V(x, -60, z - 12), V(x, top, z - 12), 3, 5));
  });
  // perforating canals: across, from the periosteum through the osteons to the marrow
  const perf: THREE.BufferGeometry[] = [];
  for (const y of [180, 470]) { perf.push(stick(V(-R * 3.4, y, 0), V(R * 3.4, y, 0), 14, 8)); perf.push(stick(V(-R * 1.01, y - 60, -R * 1.75), V(0, y, 0), 12, 8), stick(V(R * 1.01, y + 40, -R * 1.75), V(0, y, 0), 12, 8)); }
  // the bone between the osteons, and the lamellae that run round the whole shaft under the periosteum
  const X0 = -R * 3.05, X1 = R * 3.05, Z0 = -R * 2.8, Z1 = R * 1.06;
  const shape = new THREE.Shape(); shape.moveTo(X0, Z0); shape.lineTo(X1, Z0); shape.lineTo(X1, Z1); shape.lineTo(X0, Z1); shape.lineTo(X0, Z0);
  for (const [x, z] of centres) { const hole = new THREE.Path(); hole.absarc(x, z, R + 1, 0, Math.PI * 2, true); shape.holes.push(hole); }
  const matrix = new THREE.ExtrudeGeometry(shape, { depth: H - 2, bevelEnabled: false, curveSegments: 20 }).rotateX(Math.PI / 2).translate(0, H - 1, 0);
  const outer: THREE.BufferGeometry[] = [];
  // (the outside of the bone is to the right, the marrow behind)
  for (let k = 0; k < 4; k++) outer.push(new THREE.BoxGeometry(22, H + 40 + k * 55, Z1 - Z0).translate(X1 + 12 + k * 24, (H + 40 + k * 55) / 2, (Z0 + Z1) / 2));
  const peri = new THREE.BoxGeometry(30, H + 330, Z1 - Z0 + 60).translate(X1 + 12 + 4 * 24 + 6, (H + 330) / 2 - 20, (Z0 + Z1) / 2);
  const blast: THREE.BufferGeometry[] = [];
  for (let z = Z0 + 30; z < Z1; z += 34) blast.push(blob(9, 9, 12, X1 + 12 + 3 * 24, H + 40 + 3 * 55 + 10, z, 7));
  // spongy bone on the marrow side: a lattice of struts with marrow in the spaces, and an osteoclast at work on one
  const trab: THREE.BufferGeometry[] = [], marrow: THREE.BufferGeometry[] = [], T = B.TRABECULA / 2, nodes: THREE.Vector3[] = [];
  for (let ix = 0; ix < 4; ix++) for (let iy = 0; iy < 3; iy++) for (let iz = 0; iz < 2; iz++) nodes.push(V(X0 + 90 + ix * 400 + (rand() - 0.5) * 120, 60 + iy * 300 + (rand() - 0.5) * 100, Z0 - 180 - iz * 380 + (rand() - 0.5) * 100));
  nodes.forEach((a, i) => nodes.forEach((b, j) => { if (j > i && a.distanceTo(b) < 520) trab.push(tube([a, a.clone().lerp(b, 0.5).add(V((rand() - 0.5) * 40, (rand() - 0.5) * 40, (rand() - 0.5) * 40)), b], T * (0.6 + rand() * 0.3), 8, 3)); }));
  for (const a of nodes) trab.push(blob(T * 1.25, T * 1.25, T * 1.25, a.x, a.y, a.z, 10));
  for (let k = 0; k < 260; k++) { const p = V(X0 + rand() * (X1 - X0), rand() * H, Z0 - 60 - rand() * 560); if (nodes.every((a) => a.distanceTo(p) > T * 1.9)) marrow.push(blob(9 + rand() * 9, 9 + rand() * 9, 9 + rand() * 9, p.x, p.y, p.z, 6)); }
  const ocAt = nodes[9].clone().add(V(0, T * 1.2, T * 0.6)), clast = merge([blob(B.OSTEOCLAST / 2, B.OSTEOCLAST * 0.28, B.OSTEOCLAST / 2, ocAt.x, ocAt.y, ocAt.z, 12), ...[0, 1, 2, 3, 4].map((k) => blob(7, 6, 7, ocAt.x + Math.cos(k * 1.26) * 20, ocAt.y + 14, ocAt.z + Math.sin(k * 1.26) * 20, 6))]);

  const lift = 1.1, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0.1), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U + 0.1);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-bo-lamellae', name: 'Osteon (lamellae)', kind: `${um(B.OSTEON)} across`, cls: 'bone', color: [0.5, 0.42, 0.3], geometry: fin(merge(lam)), label: at(V(R * 0.55, H + 260 - 3 * 55, R * 0.4)),
      clue: 'The unit of compact bone: rings of mineralized matrix laid one inside the other round a canal, like the rings of a tree, running along the length of the bone.',
      description: 'The unit of compact bone (a Haversian system): concentric layers of matrix, the lamellae, around a central canal, running along the length of the bone. The matrix is collagen, which resists tension, hardened with crystals of calcium phosphate (hydroxyapatite), which resist compression. The collagen runs in a different direction in each lamella, which resists twisting. The middle osteon is drawn telescoped, each layer cut lower than the one inside it.' },
    { id: 'micro-bo-canal', name: 'Central (Haversian) canal', kind: `${um(B.CANAL)} across`, cls: 'artery', color: [0.75, 0.15, 0.12], geometry: fin(merge(vessels)), label: at(V(9, H + 330, 3 + 10)),
      clue: 'The channel down the middle of each unit. It carries the blood vessels and nerve that keep the bone cells alive.',
      description: 'The canal down the middle of each osteon, holding its blood vessels and a nerve (drawn standing out of the canals). Bone is a living, well-supplied tissue, which is why it bleeds and heals.' },
    { id: 'micro-bo-perforating', name: 'Perforating (Volkmann) canals', kind: 'across the bone', cls: 'artery', color: [0.6, 0.12, 0.2], geometry: fin(merge(perf)), label: at(V(R * 3.3, 470, 14)),
      clue: 'Channels that run across the bone, at right angles to the units, joining the vessels at their centres to each other, to the surface and to the marrow.',
      description: 'Canals that run across the bone, linking the central canals with each other, with the periosteum and with the marrow cavity.' },
    { id: 'micro-bo-osteocyte', name: 'Osteocytes (in lacunae)', kind: `${B.LACUNA[0]} by ${um(B.LACUNA[1])}`, cls: 'vein', color: [0.3, 0.25, 0.55], geometry: fin(merge(cyt)), label: at(lacAt),
      clue: 'Mature bone cells, each walled into a small chamber between the rings. They sense load and keep the matrix around them in repair.',
      description: 'Mature bone cells: osteoblasts that have walled themselves in. Each lies in a small chamber (lacuna) between lamellae and reaches its neighbours through the canaliculi. They maintain the matrix and sense mechanical load, signalling where bone should be added or removed.' },
    { id: 'micro-bo-canaliculi', name: 'Canaliculi', kind: `${um(B.CANALICULUS)} across in life; drawn 1.5 µm`, cls: 'tendon', color: [0.2, 0.15, 0.25], geometry: fin(merge(cana)), label: at(canAt),
      clue: 'Hair-fine channels through the hard matrix, linking the cell chambers to each other and to the central canal: the only way nutrients can reach a walled-in cell.',
      description: 'Fine channels through the matrix that carry the processes of the osteocytes, joined to each other by gap junctions. Nothing diffuses through mineralized matrix, so these are how the cells are fed from the central canal. Drawn five times too thick to be visible: a departure from scale, on the top faces only.' },
    { id: 'micro-bo-matrix', name: 'Interstitial bone', kind: 'between the osteons', cls: 'bone', color: [0.4, 0.33, 0.24], geometry: fin(matrix), label: at(V(-R * 1.0, H, -R * 0.75)),
      clue: 'The fill between the units: what is left of older units that were partly eaten away and built over. Bone is remodelled all life long.',
      description: 'The bone between osteons: the remains of older osteons that were partly resorbed when new ones were built. Bone is remodelled throughout life, about a tenth of the skeleton a year.' },
    { id: 'micro-bo-outer', name: 'Circumferential lamellae', kind: 'under the periosteum', cls: 'bone', color: [0.56, 0.48, 0.34], geometry: fin(merge(outer)), label: at(V(X1 + 12 + 24, H + 40 + 55, Z1)),
      clue: 'Layers that run right round the whole shaft, just under its outer membrane: how a bone grows thicker.',
      description: 'Lamellae that run round the whole circumference of the shaft, just under the periosteum, laid down as the bone grows in width (appositional growth). Growth in length happens elsewhere, at the cartilage growth plates.' },
    { id: 'micro-bo-periosteum', name: 'Periosteum', kind: 'outer membrane', cls: 'fascia', color: [0.75, 0.5, 0.45], geometry: fin(peri), label: at(V(X1 + 12 + 4 * 24 + 21, H * 0.5, Z1 + 30)),
      clue: 'The tough membrane wrapped round the outside of a bone. Tendons and ligaments are anchored into it, and its inner layer holds cells that can make new bone.',
      description: 'The fibrous membrane that covers a bone, rich in vessels and nerves (it is what hurts in a fracture). Tendons and ligaments anchor into it. Its inner layer holds the cells that build new bone, in growth and in the repair of a break.' },
    { id: 'micro-bo-osteoblast', name: 'Osteoblasts', kind: 'bone-building cells', cls: 'gland', color: [0.3, 0.65, 0.45], geometry: fin(merge(blast)), label: at(V(X1 + 12 + 3 * 24, H + 40 + 3 * 55 + 20, Z1 - 40)),
      clue: 'The builders. They secrete the collagen of new bone and bring about its mineralization; when they have walled themselves in they become the resident cells.',
      description: 'The cells that build bone: they secrete collagen (osteoid) and promote its mineralization, taking calcium and phosphate from the blood. Calcitonin does not act on them: its receptors are on osteoclasts, which it holds back. Once surrounded by matrix an osteoblast becomes an osteocyte.' },
    { id: 'micro-bo-trabeculae', name: 'Spongy bone (trabeculae)', kind: `struts ${um(B.TRABECULA)} thick`, cls: 'bone', color: [0.5, 0.43, 0.32], geometry: fin(merge(trab)), label: at(nodes[4].clone().add(V(0, 0, T * 1.3))),
      clue: 'A lattice of thin struts inside the bone, lined up along the lines of stress. It gives strength for little weight and has marrow in its spaces.',
      description: 'A lattice of thin struts (cancellous or trabecular bone) inside the ends of long bones and in flat bones, with no osteons: the struts are thin enough to be fed from the marrow. They line up along the lines of stress, giving strength with little weight. With its large surface it is where bone is lost first in osteoporosis.' },
    { id: 'micro-bo-marrow', name: 'Red bone marrow', kind: 'blood-forming cells', cls: 'artery', color: [0.6, 0.08, 0.1], geometry: fin(merge(marrow)), label: at(V(X0 + 300, 400, Z0 - 300)),
      clue: 'It fills the spaces of the lattice. All the blood cells are made here, from one kind of stem cell.',
      description: 'The tissue in the spaces of spongy bone where blood cells are made (haematopoiesis): red cells, platelets and all the white cells come from one kind of stem cell. Erythropoietin from the kidney drives the making of red cells. In adults the marrow of the long bones\' shafts turns to fat (yellow marrow).' },
    { id: 'micro-bo-osteoclast', name: 'Osteoclast', kind: `${OSTEOCLAST_SAYS} · many nuclei`, cls: 'vein', color: [0.55, 0.35, 0.7], geometry: fin(clast), label: at(ocAt.clone().add(V(0, 20, 0))),
      clue: 'The demolisher: a giant cell with many nuclei that dissolves bone with acid and enzymes, releasing its calcium to the blood. Parathyroid hormone increases its work.',
      description: 'A large cell with many nuclei, of the same family as macrophages, that resorbs bone: it seals onto the surface and secretes acid and enzymes, freeing calcium and phosphate into the blood. Parathyroid hormone (through the osteoblasts) raises its activity and so raises blood calcium; calcitonin inhibits it; vitamin D raises calcium by absorption from the gut.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. An osteon is ${B.OSTEON} µm across, its canal ${B.CANAL} µm; a trabecula is ${B.TRABECULA} µm thick.`,
    'One departure from scale, marked on the part: the canaliculi are drawn five times too thick.',
    `Simplified: ${B.LAMELLAE} thick lamellae are drawn to an osteon where there are four to twenty thin ones; the osteons are identical cylinders; lacunae and canaliculi are drawn on the top faces only.`,
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'bone', title: 'Bone', view: [0.3, 0.85, 1], study: ['skeletal'], build: bone,
  names: ["Osteon (lamellae)", "Central (Haversian) canal", "Perforating (Volkmann) canals", "Osteocytes (in lacunae)", "Canaliculi", "Interstitial bone", "Circumferential lamellae", "Periosteum", "Osteoblasts", "Spongy bone (trabeculae)", "Red bone marrow", "Osteoclast"],
  of: (o) => o.tissue === 'bone',
  blurb: 'A corner of a long bone: osteons of compact bone under the periosteum, and the spongy bone and marrow inside.',
};
