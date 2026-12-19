import * as THREE from 'three';
import { blob, rng, merge, V, tube, type MicroPart, type MicroScene, type Motion, type Vec3 } from './kit.ts';

/**
 * Blood, in a small vein. In micrometres, then enlarged by one factor. "reference": the usual value of haematology
 * texts (see the README for which were checked against a source).
 */
const D = {
  /** metres of the scene per micrometre: 5000 times life size */
  U: 5e-3,
  /** red blood cell: across, and thick at the rim (thinner in the middle). measured: 7.5 to 8.7 um in diameter and 1.7 to 2.2 um in thickness; at the rim up to about 2.6 um and about 0.8 um at the centre (Evans and Fung 1972, Microvasc Res 4:335; the standard reference, cited by the reviewing panel, not opened here). The 2.5 um drawn is the rim (Diez-Silva et al. 2010, MRS Bull (PMC2998922); https://pmc.ncbi.nlm.nih.gov/articles/PMC2998922/) */
  RBC: [7.8, 2.5] as [number, number],
  /** white cells, across. measured: neutrophils 12-15 um, eosinophils 12-15 um, basophils 10-12 um, small lymphocytes 6-9 um, monocytes 12-20 um (Histology Guide (Sorenson and Brelje, Univ. of Minnesota), blood smear MH 033hr; https://histologyguide.com/slideview/MH-033hr-blood-smear/07-slide-1.html) */
  NEUTROPHIL: 12, EOSINOPHIL: 13, BASOPHIL: 11, LYMPHOCYTE: 8, MONOCYTE: 17,
  /** platelet. measured: platelets 2-4 um in diameter (OpenStax Anatomy and Physiology 2e, section 18.4; same range in Histology Guide blood smear page; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-4-leukocytes-and-platelets) */
  PLATELET: 2.5,
  /** the venule they are in. measured: a venule is generally 8-100 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  VESSEL: 44,
  /** a capillary's lumen, um. measured: "The diameter of a capillary lumen ranges from 5-10 micrometers; the smallest are just barely wide enough for an erythrocyte to squeeze through" (OpenStax Anatomy and Physiology 2e, section 20.1); 6 is chosen near the narrow end, narrower than a red cell */
  CAPILLARY: 6,
  /** how fast red cells move through a capillary, um/s. measured: in the arteriolar limb of human nailfold capillaries "in most cases the values were of the order 1-2 mm/sec", at most about 2.5 (Butti et al. 1975, Microvasc Res 10:220, as quoted in BioNumbers 115132; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=115132); the low end is taken */
  CELL_SPEED: 1000,
  /** the shape a red cell takes in single file. measured (as a shape, not in numbers): red cells take "bullet/parachute and slipper shapes, and single-file flow in capillary vessels and multi-file flow in larger vessels" (Ebrahimi and Bagchi 2022, Sci Rep 12:4304, CC BY; https://doi.org/10.1038/s41598-022-08357-z). The parachute's proportions here are drawn */
  SHAPE: 'parachute',
  /** how far apart the cells in the capillary are, centre to centre, um. Drawn: in life the spacing is irregular, with plasma gaps of all lengths */
  SPACING_DRAWN: 12,
  /** the haematocrit of blood as it leaves a vessel (the "discharge" haematocrit, what a blood count reports). measured: "Normal hematocrit values for females range from 37 to 47, with a mean value of 41", "for males, hematocrit ranges from 42 to 52, with a mean of 47"; males about 5.4 million red cells per µL, females 4.8 million (OpenStax Anatomy and Physiology 2e, 18.1 and 18.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-1-an-overview-of-blood). The mean of the two means, 44 %, is used */
  HCT_MALE: 0.47, HCT_FEMALE: 0.41, RBC_PER_UL_MALE: 5.4e6,
  /** the Fåhræus effect: inside a narrow tube the red cells run faster than the plasma (they keep to the middle, leaving a cell-poor layer at the wall), so at any moment a small vessel holds fewer of them than the blood that flows out of it. Tube over discharge haematocrit, D in µm: HT/HD = HD + (1 − HD)(1 + 1.7 e^(−0.415 D) − 0.6 e^(−0.011 D)) (Pries, Secomb, Gaehtgens and Gross 1990, Circ Res 67:826, as given in the Wikipedia article "Fåhræus effect"; the paper itself not opened). Fåhræus saw it in tubes under 0.3 mm (same article). Computed below for this venule */
  FAHRAEUS: [1.7, 0.415, 0.6, 0.011] as [number, number, number, number],
  /** the red cells are packed into the far half of the venule only (the near half is left as plasma so the white cells can be seen). How hard the placing tries before it stops: drawn */
  PACK_TRIES_DRAWN: 100000,
  /** anaemia. measured: haemoglobin below 13.0 g/dL in adult men and 12.0 in non-pregnant women (2024 WHO cutoffs); by mean cell volume, microcytic below 80 fL, normocytic 80 to 100; iron deficiency is the commonest cause worldwide, its cells "microcytic, hypochromic ... characterized by increased central pallor" (Regalla, Killeen and Khurana, Anemia, StatPearls 2026, NBK499994). The iron-deficient cell drawn holds MICROCYTE_FL_DRAWN fL, its central pallor drawn wider */
  HB_MEN: 13, HB_WOMEN: 12, MCV_MICRO: 80, MCV_MACRO: 100, MICROCYTE_FL_DRAWN: 70,
  /** sickle cell disease. measured: hemoglobin S results from "a single nucleotide substitution in HBB that replaces glutamic acid with valine at position 6 of the β-globin chain"; "Under conditions of reduced oxygen tension, deoxygenated HbS polymerizes, causing erythrocyte deformation, increased rigidity, hemolysis, and vaso-occlusion"; fetal haemoglobin "inhibits HbS polymerization"; dehydrated cells sickle more readily; the carrier state gives partial protection against falciparum malaria (Mangla, Agarwal and Penney, Sickle Cell Disease, StatPearls 2026, NBK482164); "Erythrocytes live up to 120 days" (OpenStax Anatomy and Physiology 2e, 18.3). The sickled cell's length and the number of fibres are drawn */
  RBC_DAYS: 120, SICKLE_LENGTH_DRAWN: 11, FIBRES_DRAWN: 7,
};
/** Mean cell volume, fL (= µm³): computed from OpenStax's male means, haematocrit over count: 0.47 / 5.4 million per µL = 87 fL. The disc drawn here (the profile in blood() below) holds 87 µm³, computed from its own shape */
/** one platelet to about 20 red cells (as the facts line says: 150,000 to 450,000 per µL against about 5 million) */
const PLATELET_PER_RED = 20;
const MCV_FL = (D.HCT_MALE / D.RBC_PER_UL_MALE) * 1e9;
/** the blood's haematocrit, and in this venule the tube haematocrit the Fåhræus effect leaves: computed */
const HCT_BLOOD = (D.HCT_MALE + D.HCT_FEMALE) / 2;
const fahraeus = (d: number, hd: number) => { const [a, b, c, e] = D.FAHRAEUS; return hd * (hd + (1 - hd) * (1 + a * Math.exp(-b * d) - c * Math.exp(-e * d))); };
const HCT_TUBE = fahraeus(D.VESSEL, HCT_BLOOD);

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
  // Red cells packed into the far half of the venule to the tube haematocrit computed above: each cell, for the test of
  // whether it touches another, is seven balls (one in the middle, six round the rim) 2.2 µm thick, a little thinner than
  // the drawn rim; cells are put down one by one where they touch nothing (random sequential packing), turned so that
  // they mostly stand edge-on to the flow, as they do in a moving stream. The packing jams at about a third of the
  // volume, so the haematocrit drawn is counted afterwards and said.
  const SR = 1.1, RING = rr - SR, half = (VR * VR * Math.PI / 2) * (L - 8), want = Math.round((HCT_TUBE * half) / MCV_FL);
  const ballsOf = (c: THREE.Vector3, n: THREE.Vector3) => { const u = new THREE.Vector3().crossVectors(n, Math.abs(n.x) < 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), w = new THREE.Vector3().crossVectors(n, u); const out = [c.clone()]; for (let k = 0; k < 6; k++) { const t = (k * Math.PI) / 3; out.push(c.clone().addScaledVector(u, Math.cos(t) * RING).addScaledVector(w, Math.sin(t) * RING)); } return out; };
  const cells: THREE.Vector3[][] = [], bins = new Map<string, THREE.Vector3[][]>(), G = 8, bin = (x: number, y: number, z: number) => `${Math.floor(x / G)},${Math.floor(y / G)},${Math.floor(z / G)}`;
  for (let k = 0; k < D.PACK_TRIES_DRAWN && cells.length < want; k++) {
    const x = (rand() - 0.5) * (L - 8), a = Math.PI * (1 + rand()), rad = Math.sqrt(rand()) * (VR - 1.4), c = V(x, rad * Math.cos(a), Math.min(-0.5, rad * Math.sin(a)));
    const phi = rand() * 2 * Math.PI, tilt = (rand() - 0.5), n = V(Math.sin(tilt), Math.cos(tilt) * Math.cos(phi), Math.cos(tilt) * Math.sin(phi));
    const S = ballsOf(c, n);
    if (S.some((p) => Math.hypot(p.y, p.z) > VR - 2.2 || p.z > 0.3 || whites.some((w) => w.at.distanceTo(p) < w.r + SR))) continue;
    const gx = Math.floor(x / G), gy = Math.floor(c.y / G), gz = Math.floor(c.z / G);
    let free = true;
    for (let i = -1; i <= 1 && free; i++) for (let j = -1; j <= 1 && free; j++) for (let l = -1; l <= 1 && free; l++) for (const o of bins.get(`${gx + i},${gy + j},${gz + l}`) ?? []) { if (o[0].distanceToSquared(c) > 64) continue; if (S.some((p) => o.some((q) => p.distanceToSquared(q) < 4 * SR * SR))) { free = false; break; } }
    if (!free) continue;
    cells.push(S); const kb = bin(c.x, c.y, c.z); (bins.get(kb) ?? (bins.set(kb, []), bins.get(kb)!)).push(S);
    reds.push(rbc.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n)).translate(c.x, c.y, c.z));
    taken.push([c, rr]);
    if (c.z > redAt.z || redAt.lengthSq() === 0) redAt = c;
  }
  const hctDrawn = (cells.length * MCV_FL) / half;
  for (let k = 0, n = 0, np = Math.round(cells.length / PLATELET_PER_RED); k < 3000 && n < np; k++) {
    const p = V((rand() - 0.5) * (L - 6), (rand() - 0.5) * 2 * VR, (rand() - 0.5) * 2 * VR);
    if (Math.hypot(p.y, p.z) > VR - 1.6 || taken.some(([q, r]) => q.distanceTo(p) < r + 1.4)) continue;
    taken.push([p, 1.4]); n++;
    plates.push(blob(D.PLATELET / 2, 0.45, D.PLATELET / 2, 0, 0, 0, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize())).translate(p.x, p.y, p.z));
    if (p.z > plAt.z) plAt = p;
  }
  // a capillary below the venule, its far half drawn, with red cells in single file folded into parachutes, nose downstream (+x)
  const CR = D.CAPILLARY / 2, CY = -VR - 10, CZ = 6;
  const capWall = new THREE.CylinderGeometry(CR + 0.5, CR + 0.5, L, 24, 4, true, Math.PI * 0.5, Math.PI).rotateZ(Math.PI / 2).translate(0, CY, CZ);
  const chute = new THREE.LatheGeometry([[0, 2.2], [1.1, 2.0], [2.0, 1.3], [2.55, 0], [2.6, -1.6], [2.35, -2.2], [2.05, -1.6], [1.6, -0.2], [0.9, 0.7], [0, 1.0]].map(([r, y]) => new THREE.Vector2(Math.max(1e-3, r), y)), 16).rotateZ(-Math.PI / 2);
  const inCap: THREE.BufferGeometry[] = [];
  for (let x = -L / 2 + 2.5; x <= L / 2 - D.SPACING_DRAWN - 2; x += D.SPACING_DRAWN) inCap.push(chute.clone().translate(x, CY, CZ));
  // a sickled cell floating in the plasma of the near half, its front cut away to show the fibres of polymerised HbS lying
  // along it; and an iron-deficient red cell beside it, smaller and paler, with a wider central pallor
  const sickleAt = V(14, -12, 9), Rc = D.SICKLE_LENGTH_DRAWN * 0.75, th = (D.SICKLE_LENGTH_DRAWN / 2) / Rc, rMax = D.RBC[1] * 0.75;
  const arc = (s: number, off = 0, a = 0): THREE.Vector3 => { const t = -th + 2 * th * s, rr2 = Rc + off * Math.cos(a); return V(sickleAt.x + rr2 * Math.sin(t), sickleAt.y - Rc + rr2 * Math.cos(t), sickleAt.z + off * Math.sin(a)); };
  const thick = (s: number) => rMax * Math.sin(Math.PI * s) ** 0.7 + 0.08;
  const sickle = (() => { const pos: number[] = [], idx: number[] = [], NS = 28, NA = 12; for (let i = 0; i <= NS; i++) for (let j = 0; j <= NA; j++) { const a = Math.PI + (j / NA) * Math.PI, p = arc(i / NS, thick(i / NS), a); pos.push(p.x, p.y, p.z); } for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; })();
  const fibres: THREE.BufferGeometry[] = [];
  for (let k = 0; k < D.FIBRES_DRAWN; k++) { const a = Math.PI * (1.1 + 0.8 * (k / (D.FIBRES_DRAWN - 1))), f = 0.55 * ((k % 3) / 2 + 0.3); fibres.push(tube(Array.from({ length: 9 }, (_, i) => { const s = 0.12 + (0.76 * i) / 8; return arc(s, thick(s) * f, a); }), 0.16, 5, 2)); }
  const microAt = V(16, 12, 12), mScale = Math.cbrt(D.MICROCYTE_FL_DRAWN / MCV_FL), mprof: THREE.Vector2[] = [];
  for (let k = 0; k <= 12; k++) { const x = (k / 12) * rr * mScale, t = x / (rr * mScale), h = (D.RBC[1] / 2) * mScale * (0.2 + 0.8 * Math.sin(Math.min(1, t * 1.15) * Math.PI / 2) ** 3) * Math.sqrt(Math.max(0, 1 - t ** 6)); mprof.push(new THREE.Vector2(Math.max(1e-3, x), h)); }
  for (let k = 12; k >= 0; k--) mprof.push(new THREE.Vector2(mprof[k].x, -mprof[k].y));
  const microcyte = new THREE.LatheGeometry(mprof, 16).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0.3, 0.2, 1).normalize())).translate(microAt.x, microAt.y, microAt.z);
  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, W = Object.fromEntries(whites.map((w) => [w.key, w]));
  const lab = (k: string) => at(W[k].at.clone().add(V(-W[k].r * 0.75, W[k].r * 0.4, W[k].r * 0.5)));
  const parts: MicroPart[] = [
    { id: 'micro-bl-rbc', name: 'Red blood cells', kind: `${um(D.RBC[0])} across, ${um(D.RBC[1])} thick`, cls: 'artery', color: [0.7, 0.08, 0.07], geometry: fin(merge(reds)), label: at(redAt),
      clue: 'By far the most numerous. A disc dimpled on both faces, with no nucleus and no mitochondria, packed with the protein that carries oxygen.',
      description: 'About five million per microlitre: nearly half the volume of blood (the haematocrit), though a little less inside a small vessel like this one at any moment (the Fåhræus effect: see the facts). A biconcave disc with no nucleus and no mitochondria, so it carries the most haemoglobin, has the most surface for its volume, and uses none of the oxygen it carries (it lives on glycolysis). Each haemoglobin binds four O2, cooperatively: the sigmoid curve, shifted right by acid and CO2 (the Bohr effect), and also by heat and 2,3-BPG. It lives about 120 days; old ones are removed in the spleen and liver. New ones are made in the red marrow, driven by erythropoietin, which fibroblasts between the tubules of the kidney release when the oxygen reaching them falls (Haase 2013, Blood Rev 27:41).' },
    { id: 'micro-bl-platelet', name: 'Platelets', kind: `${um(D.PLATELET)} across`, cls: 'nerve', color: [0.85, 0.75, 0.4], geometry: fin(merge(plates)), label: at(plAt),
      clue: 'Not cells but fragments pinched off a giant cell in the marrow. They stick where a vessel is damaged and plug the leak, and the clotting cascade is built on them.',
      description: 'Fragments of megakaryocytes, without a nucleus: about 150,000 to 450,000 per microlitre. Where a vessel is damaged they stick to the exposed collagen, clump into a plug and release factors; the clotting cascade then turns fibrinogen into a mesh of fibrin (thrombin does it) that holds the plug.' },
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
    { id: 'micro-bl-capcells', name: 'Red cells in a capillary', kind: `single file · ${D.CELL_SPEED / 1000} mm/s`, cls: 'artery', color: [0.66, 0.1, 0.08], geometry: fin(merge(inCap)), label: at(V(-L * 0.2, CY + CR, CZ + CR)),
      clue: 'In the narrowest vessels these pass one at a time, folded into a cup shape, with no room to spare: the flexibility of a cell without a nucleus is what lets them through.',
      description: `A capillary is often narrower than a red cell (${D.CAPILLARY} µm here against ${D.RBC[0]} µm), so the cells go through one at a time (single file), each folded by the flow into a parachute or slipper shape, and spring back to discs on the far side. Its lack of a nucleus and its flexible membrane skeleton (spectrin) let it bend; a stiff cell (as in sickle cell disease) can block the capillary. The narrow passage brings the haemoglobin within a few micrometres of the tissue, and the slow speed, about ${D.CELL_SPEED / 1000} mm/s, gives the second or so a cell takes to cross a capillary for oxygen to leave it.` },
    { id: 'micro-bl-capillary', name: 'Capillary wall', kind: `lumen ${um(D.CAPILLARY)} across`, cls: 'vein', color: [0.5, 0.3, 0.42], geometry: fin(capWall), open: true, label: at(V(L * 0.3, CY + CR * 0.4, CZ - CR)),
      clue: 'The narrowest vessel, its wall a single layer of cells and their basement membrane: where gases, nutrients and wastes cross between blood and tissue.',
      description: `The smallest blood vessel, 5 to 10 µm across: a single layer of endothelial cells on a basement membrane, with no muscle. Its thin wall and the slow flow make it the place of exchange: oxygen, carbon dioxide, glucose and wastes diffuse across it, and fluid is filtered out at its arterial end and partly drawn back at its venous end (the Starling forces). Capillaries drain into venules like the one above. Half of it is drawn.` },
    { id: 'micro-bl-sickle', name: 'Sickled red cell (HbS)', kind: 'β-globin Glu6Val · cut open', cls: 'artery', color: [0.55, 0.06, 0.1], geometry: fin(sickle), open: true, label: at(arc(0.5, rMax, Math.PI * 1.5)),
      clue: 'A red cell bent into a stiff crescent: one changed amino acid in its haemoglobin lets the molecules stack into long fibres when they give up their oxygen.',
      description: `Sickle cell disease: a single base change in the β-globin gene (HBB) puts valine in place of glutamic acid at position 6, making haemoglobin S. When HbS gives up its oxygen the molecules stick to one another and polymerise into long fibres that stretch the cell into a stiff crescent (the sickle). The rigid cells block small vessels (vaso-occlusion: pain crises, acute chest syndrome, stroke, a spleen destroyed by infarcts in childhood) and break up early (haemolysis: a red cell normally lives up to ${D.RBC_DAYS} days). It is inherited recessively: with one copy (sickle trait) a person is usually well, and partly protected against falciparum malaria, which is why the gene is common in sub-Saharan Africa. Low oxygen, dehydration and acidosis make it sickle; fetal haemoglobin (HbF) blocks the polymer, which is why symptoms begin as HbF falls after birth and why hydroxyurea, which raises HbF, helps (Mangla et al., StatPearls; OpenStax 18.3). Its front is cut away to show the fibres; its length is drawn.` },
    { id: 'micro-bl-hbs', name: 'HbS polymer fibres', kind: 'deoxygenated HbS · drawn far too thick', cls: 'nerve', color: [0.95, 0.75, 0.55], geometry: fin(merge(fibres)), label: at(arc(0.3, 0, Math.PI)),
      clue: 'Long rods built of the altered haemoglobin, stacked molecule on molecule once it has let go of its oxygen. They are what bends the cell.',
      description: 'Fibres of polymerised deoxy-haemoglobin S lying along the cell. The valine at position 6 of each β chain sits on the surface of the molecule and, when the molecule is deoxygenated, fits into a pocket on its neighbour, so the molecules line up into long fibres; they lie side by side and force the cell into its crescent. Given oxygen again they can melt, but repeated sickling damages the membrane until the cell stays sickled. Each fibre is a rope of 14 strands of haemoglobin molecules, about 21 nm across, far thinner than can be drawn beside a cell: drawn hugely too thick, and only a few of them.' },
    { id: 'micro-bl-microcyte', name: 'Iron-deficient red cell', kind: `microcytic, hypochromic · about ${D.MICROCYTE_FL_DRAWN} fL`, cls: 'artery', color: [0.86, 0.45, 0.42], geometry: fin(microcyte), label: at(microAt.clone().add(V(0, 3.2, 1))),
      clue: 'A red cell from a body short of iron: smaller than its neighbours, with less of its oxygen-carrying protein, so it looks pale with a wide pale centre.',
      description: `Anaemia is too little haemoglobin: below ${D.HB_MEN} g/dL in men and ${D.HB_WOMEN} g/dL in non-pregnant women (2024 WHO cutoffs). It is sorted by the size of the cells, the mean cell volume: microcytic below ${D.MCV_MICRO} fL, normocytic ${D.MCV_MICRO} to ${D.MCV_MACRO}, macrocytic above. The commonest cause in the world is lack of iron (blood loss, poor intake or absorption): without iron too little haem is made, so the cells are small (microcytic) and pale (hypochromic), with a wider central pallor, as drawn here (${D.MICROCYTE_FL_DRAWN} fL against ${Math.round(MCV_FL)} fL for the normal cells round it). Lack of vitamin B12 or folate gives large cells instead (megaloblastic, macrocytic). Less haemoglobin carries less oxygen however well each molecule binds it: the oxygen saturation stays normal while the oxygen content falls (Regalla et al., StatPearls; OpenStax 18.3).` },
    { id: 'micro-bl-wall', name: 'Vessel wall (endothelium)', kind: `a venule ${um(D.VESSEL)} across`, cls: 'vein', color: [0.45, 0.25, 0.4], geometry: fin(wall), open: true, label: at(V(-L * 0.3, VR * 0.7, -VR * 0.7)),
      clue: 'A single layer of flat cells lining the heart and every tube that carries blood. White cells squeeze out between these cells to reach an infection.',
      description: 'The single layer of flat cells that lines every vessel. Here, in the small veins just after the capillaries, white cells leave the blood: they roll, stick and squeeze between the endothelial cells (diapedesis), drawn by chemical signals from the infected tissue. Half of the vessel is drawn.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. A red cell is ${D.RBC[0]} µm across; the vessel is ${D.VESSEL} µm.`,
    `Haematocrit: the blood's is ${Math.round(D.HCT_FEMALE * 100)} % in women and ${Math.round(D.HCT_MALE * 100)} % in men on average (OpenStax). In a ${D.VESSEL} µm vessel fewer cells are present at any moment than in the blood that flows out of it (the Fåhræus effect: the cells crowd to the fast middle and leave a cell-poor layer of plasma at the wall), about ${Math.round(HCT_TUBE * 100)} % for a blood haematocrit of ${Math.round(HCT_BLOOD * 100)} % (computed by the formula of Pries et al. 1990). The far half of this venule is packed with ${cells.length} red cells of ${Math.round(MCV_FL)} µm³ each: ${Math.round(hctDrawn * 100)} % of its volume${hctDrawn < HCT_TUBE - 0.01 ? ' (the packing, done at random, jams a little short of the target)' : ''}. The near half is left as plasma, a cut-away, so the white cells can be seen. Plasma is the rest: water, proteins (albumin, antibodies, clotting factors), salts, nutrients, hormones, wastes.`,
    `The white cells are not in proportion: one of each kind is drawn among ${cells.length} red cells, where in life there is about one white cell to 700 red cells. Platelets are: about 1 to 20 red cells.`,
    'Simplified: the white cells are balls with a quarter cut away; their granules are not drawn.',
    `Two cells are not from healthy blood: a sickled cell (cut open to show its HbS fibres, which are drawn hugely too thick) and an iron-deficient cell (${D.MICROCYTE_FL_DRAWN} fL, against ${Math.round(MCV_FL)} fL): they show two different disorders (though both kinds can appear together, as in sickle β-thalassaemia), and are put here to compare with the normal discs.`,
    `The capillary below is ${D.CAPILLARY} µm across, narrower than a red cell: there the cells pass in single file, folded into parachutes (their shape is drawn; their spacing, ${D.SPACING_DRAWN} µm, is drawn, where in life the plasma gaps between them are irregular).`,
  ];
  return { parts, facts };
}

/**
 * The red cells in the capillary, moving: every cell moves on by one spacing over the cycle, at the measured speed, so
 * the cycle repeats without a jump (a cell leaving the cut end at the right is replaced by one coming in at the left).
 * The venule's cells are shown still.
 */
function flow(): Motion {
  const T = D.SPACING_DRAWN / D.CELL_SPEED, VR = D.VESSEL / 2;
  const cap: [Vec3, Vec3] = [[-30, -VR - 22, -10], [30, -VR + 2, 16]];
  return {
    kind: 'computed', seconds: T, shown: 6, loop: true, span: `The time a cell takes to move one place on (${D.SPACING_DRAWN} µm)`,
    units: { per: D.U, origin: [0, 1.2, 0] },
    note: `The red cells in the capillary move at ${D.CELL_SPEED / 1000} mm/s, the low end of what is measured in human nailfold capillaries (1 to 2 mm/s). The artery, capillaries and vein scene uses the textbook's mean over all capillaries, about 0.3 mm/s (flow over the whole capillary cross-section): speeds differ several-fold between beds and from moment to moment, and both figures are of that order. They pass in single file, each folded into a parachute (the shape seen in capillaries; its proportions are drawn), ${D.SPACING_DRAWN} µm apart (drawn: in life the gaps are irregular). The cells in the venule above, the white cells and the platelets are shown still.`,
    scale: `At this speed a cell crosses a capillary about a millimetre long in about a second, the time there is for oxygen to leave it.`,
    phases: [
      { at: 0, name: 'Single file through a capillary', frame: cap,
        text: `The capillary (${D.CAPILLARY} µm) is narrower than a red cell (${D.RBC[0]} µm), so the cells go through one at a time, each folded by the flow into a cup or parachute shape with its rounded nose forward, at about ${D.CELL_SPEED / 1000} mm/s. A cell without a nucleus, with a flexible membrane skeleton, can do this; a stiff one (a sickled cell) can stick and block the vessel.` },
      { at: 0.4, name: 'Exchange with the tissue', frame: cap,
        text: 'Squeezed against the thin wall, the haemoglobin passes within a micrometre or two of the tissue; plasma trapped between the cells is stirred as they move. Oxygen diffuses out down its gradient and carbon dioxide in. Beyond the capillary bed the cells spring back into biconcave discs and the capillaries drain into venules like the one above.' },
      { at: 0.65, name: 'Sickle cell disease', look: ['Sickled red cell (HbS)', 'HbS polymer fibres'], deeper: 'µ:protein',
        text: 'One changed amino acid (valine for glutamic acid at position 6 of β-globin) makes haemoglobin S. Where oxygen is low, as in a capillary like this one, deoxygenated HbS polymerises into fibres that bend the cell into a stiff crescent. Stiff cells jam the narrow vessels (vaso-occlusion) and are destroyed early (haemolytic anaemia). Fetal haemoglobin stops the polymer: hydroxyurea works by raising it.' },
      { at: 0.82, name: 'Anaemia: too little haemoglobin', look: ['Iron-deficient red cell', 'Red blood cells'], deeper: 'µ:protein',
        text: `Anaemia is haemoglobin below ${D.HB_MEN} g/dL in men or ${D.HB_WOMEN} in non-pregnant women (11 in pregnancy). Sort it by cell size (mean cell volume): small and pale cells (below ${D.MCV_MICRO} fL) in iron deficiency, the commonest cause, and in thalassaemia; large cells in B12 or folate lack. The blood holds less haemoglobin, so it carries less oxygen though the saturation of what haemoglobin there is stays normal; the heart beats faster to make up.` },
    ],
    tracks: [
      { kind: 'keys', part: 'Red cells in a capillary', keys: [{ at: 0, pos: [0, 0, 0] }, { at: 1, pos: [D.SPACING_DRAWN, 0, 0], ease: 'linear' }] },
      { kind: 'readout', items: [{ label: 'Red cell speed', unit: 'mm/s', text: String(D.CELL_SPEED / 1000) }, { label: 'Capillary lumen', unit: 'µm', text: String(D.CAPILLARY) }, { label: 'Red cell', unit: 'µm', text: String(D.RBC[0]) },
        { label: 'Mean cell volume', unit: 'fL', text: String(Math.round(MCV_FL)) }, { label: 'Anaemia below (men / women)', unit: 'g/dL', text: `${D.HB_MEN} / ${D.HB_WOMEN}` }, { label: 'Microcytic below', unit: 'fL', text: String(D.MCV_MICRO) }],
        note: 'Measured values (OpenStax; human nailfold capillaries; the WHO cutoffs as given in StatPearls); the mean cell volume is computed from OpenStax\'s haematocrit and count; the spacing and the cells\' shapes are drawn.' },
    ],
  };
}

export const scene: MicroScene = {
  key: 'blood', title: 'Blood', view: [0.3, 0.3, 1], study: ['circulatory', 'immune'], build: blood, motion: flow(),
  names: ["Red blood cells", "Platelets", "Neutrophil", "Lymphocyte", "Monocyte", "Eosinophil", "Basophil", "Nuclei of the white cells", "Red cells in a capillary", "Capillary wall", "Sickled red cell (HbS)", "HbS polymer fibres", "Iron-deficient red cell", "Vessel wall (endothelium)"],
  of: () => false,
  blurb: 'Blood in a small vein, its far half packed with red cells to a real haematocrit: red cells, platelets, and one of each kind of white cell cut open to show its nucleus; a sickled cell and an iron-deficient one to compare; below it a capillary, where red cells pass in single file.',
};
