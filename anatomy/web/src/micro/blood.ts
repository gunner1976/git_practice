import * as THREE from 'three';
import { blob, rng, merge, V, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Blood, in a small vein. In micrometres, then enlarged by one factor. "reference": the usual value of haematology
 * texts (see the README for which were checked against a source).
 */
const D = {
  /** metres of the scene per micrometre: 5000 times life size */
  U: 5e-3,
  /** red blood cell: across, and thick at the rim (thinner in the middle). measured: 7.5 to 8.7 um in diameter and 1.7 to 2.2 um in thickness (Diez-Silva et al. 2010, MRS Bull (PMC2998922); https://pmc.ncbi.nlm.nih.gov/articles/PMC2998922/) */
  RBC: [7.8, 2.5] as [number, number],
  /** white cells, across. measured: neutrophils 12-15 um, eosinophils 12-15 um, basophils 10-12 um, small lymphocytes 6-9 um, monocytes 12-20 um (Histology Guide (Sorenson and Brelje, Univ. of Minnesota), blood smear MH 033hr; https://histologyguide.com/slideview/MH-033hr-blood-smear/07-slide-1.html) */
  NEUTROPHIL: 12, EOSINOPHIL: 13, BASOPHIL: 11, LYMPHOCYTE: 8, MONOCYTE: 17,
  /** platelet. measured: platelets 2-4 um in diameter (OpenStax Anatomy and Physiology 2e, section 18.4; same range in Histology Guide blood smear page; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-4-leukocytes-and-platelets) */
  PLATELET: 2.5,
  /** the venule they are in. measured: a venule is generally 8-100 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  VESSEL: 44,
};

function blood() {
  const { U } = D, rand = rng(83), VR = D.VESSEL / 2, L = 78;
  // the vessel: its far half
  const wall = new THREE.CylinderGeometry(VR, VR, L, 36, 6, true, Math.PI * 0.5, Math.PI).rotateZ(Math.PI / 2);
  // a red cell: a disc with a dimple on each face
  const rr = D.RBC[0] / 2, prof: THREE.Vector2[] = [];
  for (let k = 0; k <= 12; k++) { const x = (k / 12) * rr, t = x / rr, h = (D.RBC[1] / 2) * (0.42 + 0.58 * Math.sin(Math.min(1, t * 1.25) * Math.PI / 2) ** 2) * Math.sqrt(Math.max(0, 1 - t ** 6)); prof.push(new THREE.Vector2(Math.max(1e-3, x), h)); }
  for (let k = 12; k >= 0; k--) prof.push(new THREE.Vector2(prof[k].x, -prof[k].y));
  const rbc = new THREE.LatheGeometry(prof, 14);
  // white cells: one of each kind, each with the near quarter cut away to show its nucleus
  const whites: { key: string; r: number; at: THREE.Vector3; nucleus: THREE.BufferGeometry[] }[] = [
    { key: 'neutrophil', r: D.NEUTROPHIL / 2, at: V(-24, 3, 6), nucleus: [[-2.2, 1.2, 0.5], [0.4, 2.3, 0.8], [2.4, 0.6, 0.2], [1.2, -2.0, 0.6]].map(([x, y, z]) => blob(1.9, 1.7, 1.5, x, y, z, 8)) },
    { key: 'eosinophil', r: D.EOSINOPHIL / 2, at: V(4, -6, 8), nucleus: [[-2.3, 0.3, 0.6], [2.3, 0.3, 0.6]].map(([x, y, z]) => blob(2.5, 2.3, 2.0, x, y, z, 8)) },
    { key: 'basophil', r: D.BASOPHIL / 2, at: V(26, 8, 4), nucleus: [[-1.6, 0.4, 0.4], [1.6, -0.2, 0.4]].map(([x, y, z]) => blob(2.3, 2.0, 1.8, x, y, z, 8)) },
    { key: 'lymphocyte', r: D.LYMPHOCYTE / 2, at: V(-6, 10, 10), nucleus: [blob(3.1, 3.1, 3.1, 0.2, 0, 0, 10)] },
    { key: 'monocyte', r: D.MONOCYTE / 2, at: V(-30, -9, 2), nucleus: [new THREE.TorusGeometry(3.6, 2.3, 8, 12, Math.PI * 1.3).rotateZ(0.6).translate(0.5, 0, 0.5)] },
  ];
  const body: Record<string, THREE.BufferGeometry> = {}, nuclei: THREE.BufferGeometry[] = [];
  for (const w of whites) { body[w.key] = new THREE.SphereGeometry(w.r, 20, 14, Math.PI * 0.75, Math.PI * 1.5).translate(w.at.x, w.at.y, w.at.z); for (const g of w.nucleus) nuclei.push(g.translate(w.at.x, w.at.y, w.at.z)); }
  // red cells and platelets, wherever there is room
  const reds: THREE.BufferGeometry[] = [], plates: THREE.BufferGeometry[] = [], taken: [THREE.Vector3, number][] = whites.map((w) => [w.at, w.r + 1]);
  let redAt = V(0, 0, 0), plAt = V(0, 0, 0);
  for (let k = 0, n = 0; k < 6000 && n < 70; k++) {
    const p = V((rand() - 0.5) * (L - 8), (rand() - 0.5) * 2 * VR, (rand() - 0.5) * 2 * VR);
    if (Math.hypot(p.y, p.z) > VR - 3.2 || taken.some(([q, r]) => q.distanceTo(p) < r + 3.6)) continue;
    taken.push([p, 3.4]); n++;
    reds.push(rbc.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize())).translate(p.x, p.y, p.z));
    if (p.z > redAt.z) redAt = p;
  }
  for (let k = 0, n = 0; k < 3000 && n < 9; k++) {
    const p = V((rand() - 0.5) * (L - 6), (rand() - 0.5) * 2 * VR, (rand() - 0.5) * 2 * VR);
    if (Math.hypot(p.y, p.z) > VR - 1.6 || taken.some(([q, r]) => q.distanceTo(p) < r + 1.4)) continue;
    taken.push([p, 1.4]); n++;
    plates.push(blob(D.PLATELET / 2, 0.45, D.PLATELET / 2, 0, 0, 0, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize())).translate(p.x, p.y, p.z));
    if (p.z > plAt.z) plAt = p;
  }
  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, W = Object.fromEntries(whites.map((w) => [w.key, w]));
  const lab = (k: string) => at(W[k].at.clone().add(V(-W[k].r * 0.75, W[k].r * 0.4, W[k].r * 0.5)));
  const parts: MicroPart[] = [
    { id: 'micro-bl-rbc', name: 'Red blood cells', kind: `${um(D.RBC[0])} across, ${um(D.RBC[1])} thick`, cls: 'artery', color: [0.7, 0.08, 0.07], geometry: fin(merge(reds)), label: at(redAt),
      clue: 'By far the most numerous. A disc dimpled on both faces, with no nucleus and no mitochondria, packed with the protein that carries oxygen.',
      description: 'About five million per microlitre: nearly half the volume of blood (the haematocrit). A biconcave disc with no nucleus and no mitochondria, so it carries the most haemoglobin, has the most surface for its volume, and uses none of the oxygen it carries (it lives on glycolysis). Each haemoglobin binds four O2, cooperatively: the sigmoid curve, shifted right by acid and CO2 (the Bohr effect), and also by heat and 2,3-BPG. It lives about 120 days; old ones are removed in the spleen and liver.' },
    { id: 'micro-bl-platelet', name: 'Platelets', kind: `${um(D.PLATELET)} across`, cls: 'nerve', color: [0.85, 0.75, 0.4], geometry: fin(merge(plates)), label: at(plAt),
      clue: 'Not cells but fragments pinched off a giant cell in the marrow. They stick where a vessel is damaged and plug the leak, and the clotting cascade is built on them.',
      description: 'Fragments of megakaryocytes, without a nucleus: 150,000 to 400,000 per microlitre. Where a vessel is damaged they stick to the exposed collagen, clump into a plug and release factors; the clotting cascade then turns fibrinogen into a mesh of fibrin (thrombin does it) that holds the plug.' },
    { id: 'micro-bl-neutrophil', name: 'Neutrophil', kind: `${um(D.NEUTROPHIL)} · 50–70% of white cells`, cls: 'organ', color: [0.72, 0.6, 0.7], geometry: fin(body.neutrophil), open: true, label: lab('neutrophil'),
      clue: 'The commonest white cell and the first to reach an infection. A phagocyte with a nucleus of three to five lobes; it dies in the act, and pus is mostly these.',
      description: 'The most common white cell, with a nucleus of three to five lobes. A phagocyte of the innate immune system: first to arrive at a bacterial infection, it engulfs and kills with enzymes and reactive oxygen, and lives only hours to days. A granulocyte.' },
    { id: 'micro-bl-lymphocyte', name: 'Lymphocyte', kind: `${um(D.LYMPHOCYTE)} · 20–40%`, cls: 'organ', color: [0.5, 0.6, 0.85], geometry: fin(body.lymphocyte), open: true, label: lab('lymphocyte'),
      clue: 'A small cell that is almost all nucleus: the cell of adaptive immunity. Some make antibodies, some kill infected cells, some direct the rest, and some remember.',
      description: 'A small cell, nearly filled by its round nucleus: the cell of adaptive immunity. B cells (which mature in the bone marrow) become plasma cells and make antibodies: humoral immunity. T cells (which mature in the thymus) are helper cells (CD4, which direct the response) or cytotoxic cells (CD8, which kill infected cells): cell-mediated immunity. Each recognizes one antigen; memory cells make the second response faster. Natural killer cells are lymphocytes of the innate system.' },
    { id: 'micro-bl-monocyte', name: 'Monocyte', kind: `${um(D.MONOCYTE)} · 2–8%`, cls: 'organ', color: [0.6, 0.65, 0.75], geometry: fin(body.monocyte), open: true, label: lab('monocyte'),
      clue: 'The largest white cell, with a kidney-shaped nucleus. It leaves the blood and becomes a macrophage: a long-lived phagocyte that also shows antigen to T cells.',
      description: 'The largest white cell, with a kidney-shaped nucleus. It leaves the blood for the tissues and becomes a macrophage (or a dendritic cell): a phagocyte that also presents antigen on MHC class II to helper T cells, linking innate and adaptive immunity.' },
    { id: 'micro-bl-eosinophil', name: 'Eosinophil', kind: `${um(D.EOSINOPHIL)} · 1–4%`, cls: 'organ', color: [0.85, 0.45, 0.4], geometry: fin(body.eosinophil), open: true, label: lab('eosinophil'),
      clue: 'A granulocyte with a two-lobed nucleus and granules that stain red. Its numbers rise in parasitic worm infections and in allergy.',
      description: 'A granulocyte with a two-lobed nucleus and red-staining granules. It attacks parasites too large to engulf, releasing its granules onto them, and takes part in allergic reactions and asthma.' },
    { id: 'micro-bl-basophil', name: 'Basophil', kind: `${um(D.BASOPHIL)} · under 1%`, cls: 'organ', color: [0.3, 0.3, 0.6], geometry: fin(body.basophil), open: true, label: lab('basophil'),
      clue: 'The rarest white cell. Its dark granules hold histamine, released in allergic reactions; the mast cell of the tissues does the same job.',
      description: 'The rarest white cell, with dark granules of histamine and heparin. When antigen cross-links the IgE on its surface it releases them: vessels dilate and leak. That is the allergic reaction, and at its worst anaphylaxis. Mast cells are its counterpart in the tissues.' },
    { id: 'micro-bl-nuclei', name: 'Nuclei of the white cells', kind: 'their shapes tell the cells apart', cls: 'vein', color: [0.3, 0.15, 0.5], geometry: fin(merge(nuclei)), label: at(W.neutrophil.at.clone().add(V(0.4, 2.3, 2.4))),
      clue: 'Red cells and platelets have none. In the cells that do have one, its shape is the quickest way to tell the kinds apart: many-lobed, two-lobed, round, kidney-shaped.',
      description: 'Only the white cells have a nucleus, and its shape names the cell: three to five lobes in a neutrophil, two in an eosinophil or basophil, round and filling the cell in a lymphocyte, kidney-shaped in a monocyte. (A way to remember the white cells in order of number: never let monkeys eat bananas.)' },
    { id: 'micro-bl-wall', name: 'Vessel wall (endothelium)', kind: `a venule ${um(D.VESSEL)} across`, cls: 'vein', color: [0.45, 0.25, 0.4], geometry: fin(wall), open: true, label: at(V(-L * 0.3, VR * 0.7, -VR * 0.7)),
      clue: 'A single layer of flat cells lining the heart and every tube that carries blood. White cells squeeze out between these cells to reach an infection.',
      description: 'The single layer of flat cells that lines every vessel. Here, in the small veins just after the capillaries, white cells leave the blood: they roll, stick and squeeze between the endothelial cells (diapedesis), drawn by chemical signals from the infected tissue. Half of the vessel is drawn.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. A red cell is ${D.RBC[0]} µm across; the vessel is ${D.VESSEL} µm.`,
    'The numbers are not in proportion: one white cell of each kind is drawn among 70 red cells, where there is in life about one white cell to 700 red cells, and 1 platelet to about 20. The rest of the volume is plasma: water, proteins (albumin, antibodies, clotting factors), salts, nutrients, hormones, wastes.',
    'Simplified: the white cells are balls with a quarter cut away; their granules are not drawn.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'blood', title: 'Blood', view: [0.3, 0.3, 1], study: ['circulatory', 'immune'], build: blood,
  names: ["Red blood cells", "Platelets", "Neutrophil", "Lymphocyte", "Monocyte", "Eosinophil", "Basophil", "Nuclei of the white cells", "Vessel wall (endothelium)"],
  of: () => false,
  blurb: 'Blood in a small vein: red cells, platelets, and one of each kind of white cell cut open to show its nucleus.',
};
