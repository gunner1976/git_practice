import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, ico, weld, fib, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Red bone marrow. In micrometres, then enlarged by one factor. "reference": the usual value of histology and
 * haematology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const B = {
  /** metres of the scene per micrometre: 1500 times life size */
  U: 1.5e-3,
  /** megakaryocyte, across. measured: megakaryocytes are large, typically 50-100 um in diameter (OpenStax Anatomy and Physiology 2e, section 18.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-4-leukocytes-and-platelets) */
  MEGA: 55,
  /** fat cell. measured: iliac crest marrow adipocytes: about 50 um mean diameter at 15% fat fraction, about 65 um at 50%; rib marrow 49, 64 and 75 um at 20, 50 and 70% fat (Shah et al. 2003, J Nucl Med 44:774-783 (citing Rozman 1989 and Allen 1995); https://jnm.snmjournals.org/content/44/5/774) */
  FAT: 60,
  /** late red cell precursor (normoblast), and the macrophage it clusters round. measured: orthochromatic normoblast 8-12 um; human alveolar macrophage 21.2 +/- 0.3 um (LibreTexts Clinical Hematology Atlas (Taylor & Doty), Cells Series; Krombach et al. 1997, Environ Health Perspect (PMID 9400735); https://med.libretexts.org/Courses/Oregon_Institute_of_Technology/Clinical_Hematology_Atlas%3A_A_Pictorial_Guide_for_the_Hematology_Laboratory_(Taylor_and_Doty)/Cells_Series) */
  ERYTHRO: 9, MACROPHAGE: 20,
  /** a granulocyte precursor (myelocyte). measured: myelocyte cell size 10-18 um (LibreTexts Clinical Hematology Atlas (Taylor & Doty), Cells Series; https://med.libretexts.org/Courses/Oregon_Institute_of_Technology/Clinical_Hematology_Atlas%3A_A_Pictorial_Guide_for_the_Hematology_Laboratory_(Taylor_and_Doty)/Cells_Series) */
  MYELO: 14,
  /** blood stem cell. measured: CD34+ cell size fractions with mean sizes of 8.5, 9.3 and 13.5 um; the smallest fraction is the primitive, quiescent one (Wagner et al. 1995, Blood 86:512 (PMID 7541665); https://pubmed.ncbi.nlm.nih.gov/7541665/) */
  STEM: 8,
  /** sinusoid and arteriole, across. measured: mouse marrow sinusoidal capillaries of variable diameter 10-50 um (21 +/- 11 um mean); arterial vessels under 10 um; arteriole lumen in general averaging 30 um or less (Bixel et al. 2017, Cell Rep, intravital imaging (PMC5318670); OpenStax Anatomy and Physiology 2e, section 20.1; https://pmc.ncbi.nlm.nih.gov/articles/PMC5318670/) */
  SINUS: 38, ARTERIOLE: 14,
  /** platelet. measured: platelets are relatively small, 2-4 um in diameter (OpenStax Anatomy and Physiology 2e, section 18.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-4-leukocytes-and-platelets) */
  PLATELET: 2.5,
};

function marrow() {
  const { U } = B, rand = rng(23), X = 150, Y = 130, Z = 60;
  const bone = box(-X - 45, -Y, -Z, -X, Y, Z);
  const sp = [V(40, -Y, 10), V(55, -60, -5), V(30, 10, 10), V(60, 80, 0), V(45, Y, 5)], sinus = tube(sp, B.SINUS / 2, 14, 6);
  const art = tube([V(-110, -Y, 20), V(-100, -40, 25), V(-118, 40, 15), V(-104, Y, 22)], B.ARTERIOLE / 2, 8, 5);
  const taken: [THREE.Vector3, number][] = [], free = (p: THREE.Vector3, r: number) => !taken.some(([q, s]) => q.distanceTo(p) < r + s) && sp.every((q, i) => i === 0 || Math.hypot(p.x - (q.x + sp[i - 1].x) / 2, p.z - 5) > B.SINUS / 2 + r + 2 || Math.abs(p.y - (q.y + sp[i - 1].y) / 2) > 45) && Math.hypot(p.x + 108, p.z - 20) > B.ARTERIOLE / 2 + r + 1;
  const place = (r: number, tries = 400, x0 = -X + 4, x1 = X) => { for (let k = 0; k < tries; k++) { const p = V(x0 + r + rand() * (x1 - x0 - 2 * r), -Y + r + rand() * (2 * Y - 2 * r), -Z + r + rand() * (2 * Z - 2 * r)); if (free(p, r)) { taken.push([p, r]); return p; } } return null; };
  // megakaryocytes sit against the sinusoid and push a process into it, from which platelets bud
  const mega: THREE.BufferGeometry[] = [], megaN: THREE.BufferGeometry[] = [], plate: THREE.BufferGeometry[] = [], megaAt = [V(88, -40, 12), V(-4, 40, 14)];
  megaAt.forEach((c, i) => {
    taken.push([c, B.MEGA / 2]);
    mega.push(new THREE.SphereGeometry(B.MEGA / 2, 24, 16, Math.PI * 0.75, Math.PI * 1.5).translate(c.x, c.y, c.z));
    for (const [x, y, z] of [[-6, 4, 2], [5, 7, -3], [7, -5, 3], [-4, -7, -2], [0, 0, 6]]) megaN.push(blob(8, 7, 7, c.x + x, c.y + y, c.z + z, 10));
    const into = V(i ? 34 : 56, c.y + 6, 6); mega.push(tube([c.clone().lerp(into, 0.45), c.clone().lerp(into, 0.8), into, into.clone().add(V(0, 14, 0))], 2.2, 6, 4));
    for (let k = 0; k < 7; k++) plate.push(blob(B.PLATELET / 2, 0.5, B.PLATELET / 2, into.x + (rand() - 0.5) * 12, into.y + 14 + k * 5, into.z + (rand() - 0.5) * 12, 6));
  });
  const fat: THREE.BufferGeometry[] = []; let fatAt = V(0, 0, -99);
  for (let k = 0; k < 7; k++) { const p = place(B.FAT / 2); if (p) { fat.push(blob(B.FAT / 2, B.FAT / 2, B.FAT / 2, p.x, p.y, p.z, 18)); if (p.z > fatAt.z) fatAt = p; } }
  // red cell precursors gather round a macrophage: an erythroblastic island
  const eCell = ico(B.ERYTHRO / 2), ery: THREE.BufferGeometry[] = [], mac: THREE.BufferGeometry[] = []; let macAt = V(0, 0, -99);
  for (let k = 0; k < 5; k++) { const p = place(B.MACROPHAGE / 2 + B.ERYTHRO, 600, -40); if (!p) continue; mac.push(blob(B.MACROPHAGE / 2, B.MACROPHAGE / 2, B.MACROPHAGE / 2, p.x, p.y, p.z, 12)); if (p.z > macAt.z) macAt = p; for (let j = 0; j < 26; j++) { const d = fib(26, j); if (d.z > 0.55) continue; const r = B.MACROPHAGE / 2 + B.ERYTHRO / 2; ery.push(eCell.clone().translate(p.x + d.x * r, p.y + d.y * r, p.z + d.z * r)); } }
  const mCell = ico(B.MYELO / 2), myelo: THREE.BufferGeometry[] = []; let myAt = V(0, 0, -99);
  for (let k = 0; k < 90; k++) { const p = place(B.MYELO / 2 * 0.92, 60, -X + 4, 20); if (p) { myelo.push(mCell.clone().translate(p.x, p.y, p.z)); if (p.z > myAt.z) myAt = p; } }
  const stem: THREE.BufferGeometry[] = [], stemAt = [V(-X + 9, -70, 30), V(-X + 9, 20, 44), V(-96, 78, 30), V(-X + 9, 96, 10)];
  for (const p of stemAt) stem.push(blob(B.STEM / 2, B.STEM / 2, B.STEM / 2, p.x, p.y, p.z, 10));

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(20, 0, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3((v.x + 20) * U, v.y * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-bm-stem', name: 'Blood stem cells', kind: `${um(B.STEM)} · four drawn`, cls: 'organ', color: [0.85, 0.7, 0.15], geometry: fin(merge(stem)), label: at(stemAt[1], B.STEM / 2),
      clue: 'Rare cells, resting close to the bone and the small arteries, from which every kind of cell in the circulation descends. They can renew themselves for life.',
      description: 'Haematopoietic stem cells: multipotent, self-renewing, and rare (about one marrow cell in ten thousand). Each divides to keep itself going and to give two lines: myeloid (red cells, platelets, granulocytes, monocytes) and lymphoid (B, T and natural killer cells). They rest in niches near the bone surface and the small vessels. A marrow transplant is a transplant of these.' },
    { id: 'micro-bm-ery', name: 'Red cell precursors (erythroblasts)', kind: `${um(B.ERYTHRO)} · round a macrophage`, cls: 'organ', color: [0.7, 0.2, 0.25], geometry: fin(weld(ery)), label: at(macAt.clone().add(V(-B.MACROPHAGE / 2 - 4, 4, 2))),
      clue: 'Small dark cells clustered round a nurse cell, filling with haemoglobin. At the last step each throws out its nucleus, and what is left enters the blood.',
      description: 'Developing red cells, clustered round a macrophage in an "erythroblastic island". Driven by erythropoietin (EPO, made by the kidney when oxygen is low), they divide, fill with haemoglobin, and finally push out the nucleus; the macrophage eats it. The cell that leaves for the blood is a reticulocyte, which loses its last ribosomes in a day or two. The whole takes about a week; about two million red cells are made each second.' },
    { id: 'micro-bm-mac', name: 'Macrophage (nurse cell)', kind: `${um(B.MACROPHAGE)}`, cls: 'organ', color: [0.45, 0.55, 0.7], geometry: fin(merge(mac)), label: at(macAt, B.MACROPHAGE / 2),
      clue: 'The cell at the centre of each cluster of developing red cells: it hands them iron and eats the nuclei they throw out.',
      description: 'The macrophage at the middle of an erythroblastic island. It supplies iron to the developing red cells and engulfs the nuclei they expel. Macrophages of the marrow, spleen and liver also break down old red cells and recycle their iron.' },
    { id: 'micro-bm-myelo', name: 'Granulocyte precursors', kind: `${um(B.MYELO)} · towards the bone`, cls: 'organ', color: [0.6, 0.5, 0.7], geometry: fin(weld(myelo)), label: at(myAt, B.MYELO / 2),
      clue: 'The most numerous cells of the marrow: the developing neutrophils, eosinophils and basophils, with a large store of finished ones held ready for an infection.',
      description: 'The developing white cells of the granulocyte line: myeloblast, promyelocyte, myelocyte, then the band and the mature cell. They outnumber the red cell precursors about three to one, because a neutrophil lives only hours to days in the blood. The marrow holds a reserve that is released in an infection: the white cell count rises.' },
    { id: 'micro-bm-mega', name: 'Megakaryocytes', kind: `${um(B.MEGA)} · make platelets`, cls: 'organ', color: [0.75, 0.55, 0.45], geometry: fin(merge(mega)), open: true, label: at(megaAt[0].clone().add(V(-B.MEGA * 0.36, B.MEGA * 0.3, B.MEGA * 0.25))),
      clue: 'The giant cell of the marrow, with many copies of its DNA in one lobed nucleus. It reaches into a blood vessel and sheds thousands of fragments: the platelets.',
      description: 'The largest cell in the marrow. It copies its DNA again and again without dividing (up to 64 sets in one lobed nucleus), then pushes long processes through the wall of a sinusoid; the flow of blood breaks them into platelets, a few thousand from each cell. Driven by thrombopoietin, from the liver. A quarter is cut away here.' },
    { id: 'micro-bm-megan', name: 'Nucleus of a megakaryocyte', kind: 'one nucleus, many lobes', cls: 'vein', color: [0.35, 0.2, 0.55], geometry: fin(merge(megaN)), label: at(megaAt[0].clone().add(V(0, 0, 13))),
      clue: 'One huge, many-lobed store of DNA holding up to 64 copies of the genome: the cell copied its DNA again and again and never divided.',
      description: 'One nucleus with many lobes and many copies of the genome (polyploid), made by replicating the DNA without cell division (endomitosis). The extra copies let the cell make the mass of cytoplasm that becomes platelets.' },
    { id: 'micro-bm-plate', name: 'Platelets', kind: `${um(B.PLATELET)} · budding into the blood`, cls: 'organ', color: [0.85, 0.75, 0.4], geometry: fin(merge(plate)), label: at(V(56, megaAt[0].y + 34, 12)),
      clue: 'Fragments of cytoplasm without a nucleus, shed into the blood from the processes of the giant cell.',
      description: 'Fragments of megakaryocyte cytoplasm, shed into the sinusoid. They last about ten days in the blood, where they plug damaged vessels and start clotting.' },
    { id: 'micro-bm-sinus', name: 'Sinusoid', kind: `${um(B.SINUS)} across`, cls: 'vein', color: [0.5, 0.2, 0.35], geometry: fin(sinus), label: at(V(30, 10, 10 + B.SINUS / 2)),
      clue: 'A wide, thin-walled, leaky vessel. Finished blood cells squeeze through its wall to enter the circulation.',
      description: 'Wide, thin-walled vessels with gaps in their lining. New blood cells cross the wall to enter the circulation; only finished cells normally get through, so immature cells in the blood are a sign of disease.' },
    { id: 'micro-bm-art', name: 'Arteriole', kind: `${um(B.ARTERIOLE)} across`, cls: 'artery', color: [0.75, 0.14, 0.12], geometry: fin(art), label: at(V(-100, -40, 25 + B.ARTERIOLE / 2)),
      clue: 'The vessel that brings blood into the marrow, entering through the bone. Stem cells rest beside it.',
      description: 'Arteries enter the bone by the nutrient canals and branch in the marrow; they open into the sinusoids. Stem cells rest beside them.' },
    { id: 'micro-bm-fat', name: 'Fat cells', kind: `${um(B.FAT)}`, cls: 'organ', color: [0.8, 0.72, 0.4], geometry: fin(merge(fat)), label: at(fatAt, B.FAT / 2),
      clue: 'Large pale cells that take up more and more of the marrow with age: where they have replaced the blood-forming cells, the marrow is called yellow.',
      description: 'Fat cells make up about half of adult red marrow, and more with age. In the child nearly every bone holds red marrow; in the adult it remains in the flat bones, vertebrae, ribs, pelvis and the upper ends of the humerus and femur, and the shafts of the long bones hold yellow (fatty) marrow, which can turn red again when more blood is needed.' },
    { id: 'micro-bm-bone', name: 'Bone (a trabecula)', kind: 'spongy bone', cls: 'bone', color: [0.6, 0.57, 0.48], geometry: fin(bone), label: at(V(-X - 20, 60, Z)),
      clue: 'The marrow fills the spaces of this: the lattice of spongy bone inside the flat bones and the ends of the long bones.',
      description: 'A plate of spongy bone. Red marrow fills the spaces between such plates. The cells lining the bone help keep the stem cells in their niche.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. A megakaryocyte is ${B.MEGA} µm, a red cell precursor ${B.ERYTHRO} µm.`,
    'Not in proportion: real marrow is packed solid with cells; they are thinned out here so that each kind can be seen, and four stem cells are drawn where one in ten thousand cells would be none in a view this size. Lymphocytes (B cells mature here; T cells leave for the thymus), plasma cells and the supporting stromal cells are not drawn.',
    'Simplified: cells are balls; the stages of each line are not told apart.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'marrow', title: 'Red bone marrow', view: [0.3, 0.25, 1], study: ['skeletal', 'immune', 'circulatory'], build: marrow,
  names: ["Blood stem cells", "Red cell precursors (erythroblasts)", "Macrophage (nurse cell)", "Granulocyte precursors", "Megakaryocytes", "Nucleus of a megakaryocyte", "Platelets", "Sinusoid", "Arteriole", "Fat cells", "Bone (a trabecula)"],
  of: () => false,
  blurb: 'Where blood is made: stem cells by the bone, islands of developing red cells, granulocyte precursors, and megakaryocytes shedding platelets into a sinusoid.',
};
