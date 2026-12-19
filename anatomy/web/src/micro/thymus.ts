import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, loop, plate, ico, weld, type MicroPart, type MicroScene } from './kit.ts';

/**
 * A lobule of the thymus. In micrometres, then enlarged by one factor. "reference": the usual value of histology
 * texts (see MEASUREMENTS.md for which were checked against a source).
 */
const T = {
  /** metres of the scene per micrometre: 280 times life size */
  U: 2.8e-4,
  /** the lobule: across and tall. measured: lobule area about 3.0-3.2 x 10^6 um2 (group means; individual cases about 1.2-4.3 x 10^6), i.e. about 2.0 mm across as a circle (1.2-2.3 mm); medullary region about 1.05-1.3 mm across (human infants) (Moreira-Filho et al. 2018, Sci Rep 8:13169 (PMC6120939), Supplementary Figure S4 c and b; https://pmc.ncbi.nlm.nih.gov/articles/PMC6120939/ ; https://static-content.springer.com/esm/art%3A10.1038%2Fs41598-018-31583-3/MediaObjects/41598_2018_31583_MOESM1_ESM.pdf) */
  LOBULE: [1700, 1400] as [number, number],
  /** depth of the cortex. measured: mean cortical thickness about 300-350 um in each of four groups; individual cases about 140-430 um (human infants) (Moreira-Filho et al. 2018, Sci Rep 8:13169 (PMC6120939), Supplementary Figure S4 a; https://pmc.ncbi.nlm.nih.gov/articles/PMC6120939/ ; https://static-content.springer.com/esm/art%3A10.1038%2Fs41598-018-31583-3/MediaObjects/41598_2018_31583_MOESM1_ESM.pdf) */
  CORTEX: 330,
  /** thymic (Hassall's) corpuscle. measured: Hassall corpuscles vary in size from 25 to 200 um in diameter (Bergman, Afifi and Heidger, Atlas of Microscopic Anatomy, Plate 9.169 (anatomyatlases.org); https://anatomyatlases.org/MicroscopicAnatomy/Section09/Plate09169.shtml) */
  HASSALL: 90,
  /** thymocyte; epithelial reticular cell; macrophage. measured: largest cortical lymphocytes about 9 um; human alveolar macrophages 21.2 +/- 0.3 um (Bergman, Afifi and Heidger, Atlas of Microscopic Anatomy, Plate 9.169; BioNumbers 103565 (Krombach 1997); https://anatomyatlases.org/MicroscopicAnatomy/Section09/Plate09169.shtml). MACROPHAGE 18 um is at the edge of 15% below the 21.2 um alveolar macrophage figure (snippet only, not thymic). EPITHELIAL 18 um not covered: no size for epithelial reticular cells found */
  THYMOCYTE: 8, EPITHELIAL: 18, MACROPHAGE: 18,
  /** how many times too large the cells are drawn */
  CELL_DRAWN: 2,
  /** thickness of the slice drawn */
  SLICE: 200,
};

function thymus() {
  const { U } = T, rand = rng(101), a = T.LOBULE[0] / 2, b = T.LOBULE[1] / 2, h = T.SLICE / 2, zf = h + 4, d = T.CELL_DRAWN;
  const out: [number, number][] = [[-a, -b * 0.6], [-a * 0.95, b * 0.5], [-a * 0.5, b], [0, b * 0.85], [a * 0.55, b], [a, b * 0.4], [a * 0.92, -b * 0.7], [a * 0.3, -b], [-a * 0.5, -b * 0.95]];
  const outer = loop(out, 72), shrink = (k: number, ky = k) => loop(out.map(([x, y]) => [x * k, y * ky] as [number, number]), 72);
  const inner = shrink(1 - (2 * T.CORTEX) / T.LOBULE[0], 1 - (2 * T.CORTEX) / T.LOBULE[1]);
  const inside = (pts: THREE.Vector2[], x: number, y: number) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i].y > y) !== (pts[j].y > y) && x < ((pts[j].x - pts[i].x) * (y - pts[i].y)) / (pts[j].y - pts[i].y) + pts[i].x) c = !c; return c; };
  const cortex = plate(outer, -h, h, [inner.slice().reverse()]), medulla = plate(inner, -h, h - 10);
  const capsule = merge([plate(shrink(1.035), -h, h, [outer.slice().reverse()]), stick(V(0, b * 0.87, 0), V(0, b * 0.87 - T.CORTEX * 0.9, 0), 14, 6, true)]);
  const cell = ico((T.THYMOCYTE * d) / 2), thy: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9000 && thy.length < 1500; k++) { const x = (rand() - 0.5) * 2 * a, y = (rand() - 0.5) * 2 * b; if (!inside(outer, x, y)) continue; const med = inside(inner, x, y); if (med && rand() > 0.22) continue; thy.push(cell.clone().translate(x, y, (med ? h - 10 : h) + 3)); }
  const epi: THREE.BufferGeometry[] = [], mac: THREE.BufferGeometry[] = [], epiAt: THREE.Vector3[] = [], macAt: THREE.Vector3[] = [];
  for (let k = 0; k < 600 && epiAt.length < 26; k++) { const x = (rand() - 0.5) * 2 * a * 0.94, y = (rand() - 0.5) * 2 * b * 0.94; if (!inside(shrink(0.96), x, y) || epiAt.some((p) => Math.hypot(p.x - x, p.y - y) < 150)) continue; const c = V(x, y, zf + 6); epiAt.push(c); epi.push(blob((T.EPITHELIAL * d) / 2, (T.EPITHELIAL * d) / 2, 8, c.x, c.y, c.z, 10)); for (let j = 0; j < 5; j++) { const an = (j / 5) * 2 * Math.PI + rand(); epi.push(stick(c, c.clone().add(V(Math.cos(an) * (70 + rand() * 50), Math.sin(an) * (70 + rand() * 50), 0)), 3.5, 4, false, 1.5)); } }
  for (let k = 0; k < 600 && macAt.length < 9; k++) { const x = (rand() - 0.5) * 2 * a, y = (rand() - 0.5) * 2 * b; if (!inside(shrink(0.95), x, y) || inside(shrink(0.72), x, y) || macAt.some((p) => Math.hypot(p.x - x, p.y - y) < 260) || epiAt.some((p) => Math.hypot(p.x - x, p.y - y) < 60)) continue; const c = V(x, y, zf + 8); macAt.push(c); mac.push(blob((T.MACROPHAGE * d) / 2, (T.MACROPHAGE * d) / 2, 10, c.x, c.y, c.z, 10)); }
  const hass: THREE.BufferGeometry[] = [], hAt = [V(-150, 60, zf), V(210, -120, zf), V(60, 260, zf)];
  for (const c of hAt) for (let k = 4; k >= 1; k--) hass.push(new THREE.TorusGeometry((T.HASSALL / 2) * (k / 4), 5, 6, 24).translate(c.x, c.y, c.z + 4), ...(k === 1 ? [blob(8, 8, 5, c.x, c.y, c.z + 4, 8)] : []));
  const ring = shrink(1 - (2 * T.CORTEX) / T.LOBULE[0] + 0.04, 1 - (2 * T.CORTEX) / T.LOBULE[1] + 0.04), vessel: THREE.BufferGeometry[] = [];
  for (const [i0, i1] of [[4, 22], [40, 58]]) vessel.push(tube(ring.slice(i0, i1).map((p) => V(p.x, p.y, zf + 12)), 9, 6, 2));
  vessel.push(tube([V(0, b + 80, 0), V(6, b * 0.87 - T.CORTEX * 0.5, zf + 6), V(ring[8].x, ring[8].y, zf + 12)], 9, 6, 4), tube([V(ring[48].x, ring[48].y, zf + 12), V(a * 0.6, -b * 0.9, zf + 6), V(a * 0.7, -b - 90, 0)], 11, 6, 4));

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, v.y * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-ty-cortex', name: 'Cortex', kind: `${um(T.CORTEX)} deep · positive selection`, cls: 'organ', color: [0.4, 0.3, 0.6], geometry: fin(cortex), label: at(V(-a * 0.86, b * 0.1, h)),
      clue: 'The dark outer zone of each lobule, packed with immature T cells. Here each is tested for whether its receptor can recognize the body\'s own MHC molecules at all; those that cannot die.',
      description: 'The outer zone, dark because it is packed with dividing, immature T cells (thymocytes) that arrived from the bone marrow. Here each rearranges the genes of its T-cell receptor and carries both CD4 and CD8. Positive selection: a cell survives only if its receptor can bind the body\'s own MHC molecules, shown by the epithelial cells; one that binds MHC class I keeps CD8, one that binds class II keeps CD4.' },
    { id: 'micro-ty-medulla', name: 'Medulla', kind: 'negative selection', cls: 'organ', color: [0.62, 0.45, 0.6], geometry: fin(medulla), label: at(V(-a * 0.3, -b * 0.3, h - 10)),
      clue: 'The paler inner zone. Cells that reach it are tested once more, and any that bind the body\'s own molecules strongly are killed: this is how tolerance to self is built.',
      description: 'The paler inner zone, with fewer lymphocytes. Negative selection: the epithelial and dendritic cells here display a sample of the body\'s own proteins, and thymocytes that bind them strongly are made to die (apoptosis) or become regulatory T cells. This is central tolerance; when it fails, autoimmune disease can follow. Between the two tests, more than 95% of thymocytes die. The survivors leave as naive T cells.' },
    { id: 'micro-ty-thymocyte', name: 'Thymocytes (developing T cells)', kind: `${um(T.THYMOCYTE)} · drawn ${d}× too large`, cls: 'organ', color: [0.3, 0.42, 0.75], geometry: fin(weld(thy)), label: at(V(a * 0.78, b * 0.2, h + 8)),
      clue: 'Lymphocytes that came from the bone marrow and are maturing here: densely packed at the edge of the lobule, sparse in its centre, and most of them will die here.',
      description: 'T cells in the making: T for thymus. They enter from the marrow at the border of cortex and medulla, move out to the edge of the cortex, and work their way back in as they mature. A sample is drawn on the face of the slice.' },
    { id: 'micro-ty-epi', name: 'Epithelial reticular cells', kind: `${um(T.EPITHELIAL)} · drawn ${d}× too large`, cls: 'organ', color: [0.75, 0.55, 0.2], geometry: fin(merge(epi)), label: at(epiAt[2], 8),
      clue: 'Star-shaped cells joined in a network that is the framework of the organ. They show MHC molecules and self-proteins to the developing T cells, and so do the selecting.',
      description: 'Branching epithelial cells joined in a mesh: the framework of the thymus (other lymphoid organs have a framework of connective tissue). They present MHC and self-peptides to the thymocytes, secrete the hormones that drive their maturing (thymosin), and wrap the capillaries of the cortex to form the blood–thymus barrier, which keeps stray antigens away from cells still being tested.' },
    { id: 'micro-ty-mac', name: 'Macrophages', kind: `${um(T.MACROPHAGE)} · drawn ${d}× too large`, cls: 'organ', color: [0.4, 0.6, 0.5], geometry: fin(merge(mac)), label: at(macAt[0], 10),
      clue: 'They clear away the dead: more than nine in ten of the cells that mature here fail a test and are eaten.',
      description: 'Phagocytes scattered in the cortex. They engulf the great majority of thymocytes, which fail selection and die by apoptosis.' },
    { id: 'micro-ty-hassall', name: 'Thymic (Hassall\'s) corpuscles', kind: `${um(T.HASSALL)}`, cls: 'organ', color: [0.8, 0.45, 0.4], geometry: fin(merge(hass)), label: at(hAt[0], 8),
      clue: 'Whorls of flattened cells, layered like an onion, found only in the inner zone of this organ: the landmark by which it is recognized under the microscope.',
      description: 'Whorls of flattened, keratinizing epithelial cells, found only in the medulla of the thymus: they identify the organ. They are thought to help in making regulatory T cells.' },
    { id: 'micro-ty-vessel', name: 'Blood vessels', kind: 'at the border of cortex and medulla', cls: 'artery', color: [0.75, 0.14, 0.12], geometry: fin(merge(vessel)), label: at(V(ring[12].x, ring[12].y, zf + 21)),
      clue: 'They run along the border of the two zones. New arrivals from the marrow come in here, and finished T cells leave here.',
      description: 'Vessels run in the septa and along the border of cortex and medulla. Precursors from the marrow enter there, and mature T cells leave there, for the lymph nodes and spleen.' },
    { id: 'micro-ty-capsule', name: 'Capsule and septum', kind: 'divides the lobules', cls: 'organ', color: [0.5, 0.42, 0.4], geometry: fin(capsule), label: at(V(a * 0.4, b * 1.01, h)),
      description: 'A thin capsule with partitions that divide the cortex into lobules; the medulla is continuous from one lobule to the next. The thymus lies behind the breastbone, in front of the heart. It is largest in childhood and is slowly replaced by fat after puberty (involution): most of a lifetime\'s T cells are made early.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the cells. A slice ${T.SLICE} µm thick through a lobule ${T.LOBULE[0] / 1000} mm across; the cortex is ${T.CORTEX} µm deep.`,
    `Not to scale: the cells are drawn ${d} times too large, and a sample of them on the face of the slice, where in life the cortex is packed solid with thymocytes.`,
    'B cells mature in the bone marrow; T cells here. Both then meet antigen in the lymph nodes, spleen and gut.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'thymus', title: 'Thymus', view: [0.15, 0.2, 1], study: ['lymphatic', 'immune', 'endocrine'], build: thymus,
  names: ["Cortex", "Medulla", "Thymocytes (developing T cells)", "Epithelial reticular cells", "Macrophages", "Thymic (Hassall's) corpuscles", "Blood vessels", "Capsule and septum"],
  of: (o) => /^thymus|lobe of thymus/i.test(o.name),
  blurb: 'A lobule of the thymus: the cortex and medulla where T cells are tested, the epithelial cells that test them, and the corpuscles found nowhere else.',
};
