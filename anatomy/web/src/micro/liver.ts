import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * A liver lobule. In micrometres, then enlarged by one factor. "reference": the usual value of histology texts
 * (see the README for which were checked against a source).
 */
const L = {
  /** metres of the scene per micrometre: 250 times life size */
  U: 2.5e-4,
  /** the lobule: across (flat to flat). measured: liver lobule approximately 1.1 mm in diameter and 1.7 mm in length; elsewhere 1 to 1.3 mm (Deng et al. 2019, Micromachines (PMC6843249); Otumala et al. 2023, Lab Chip (PMC13062817); https://pmc.ncbi.nlm.nih.gov/articles/PMC6843249/) */
  LOBULE: 1000,
  /** hepatocyte. measured: hepatocytes 20-30 um; also reported 30 um and 30-40 um (Deng et al. 2019, Micromachines (PMC6843249); Hall et al. 2017, Sci Rep (PMC5247698); https://pmc.ncbi.nlm.nih.gov/articles/PMC6843249/) */
  CELL: 25,
  /** central vein; sinusoid. measured: hepatic sinusoids diameter ~5-10 um, length ~250-300 um (Usta et al. 2015, Technology (PMC4494128); https://pmc.ncbi.nlm.nih.gov/articles/PMC4494128/) */
  CENTRAL: 80, SINUSOID: 10,
  /** at each corner: portal venule, hepatic arteriole, bile ductule. measured: in the smallest portal tracts of biopsies the portal vein averages 35 um and the artery and bile duct about 12 um each (Otumala et al. 2023, Lab Chip, citing biopsy studies; https://pmc.ncbi.nlm.nih.gov/articles/PMC13062817/) */
  PORTAL: [35, 12, 12] as [number, number, number],
  /** bile canaliculus. measured: bile canaliculi with a diameter of about 1 um (average approximately 1-2 um); canaliculi about 1.4 um wide (Godoy et al. 2013, Arch Toxicol (PMC3753504); Donoghue et al. 2021, Micromachines (PMC7911320); https://pmc.ncbi.nlm.nih.gov/articles/PMC3753504/) */
  CANALICULUS: 1,
};

function liver() {
  const { U } = L, rand = rng(53), A = L.LOBULE / 2, HT = 6 * L.CELL, C = L.CELL;
  // how far the lobule reaches in a direction (a hexagon with a corner on the x axis)
  const reach = (t: number) => { const a = ((t % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6; return A / Math.cos(a); };
  // plates of liver cells radiating from the central vein, one cell thick; shorter ones fill in as the plates fan apart
  const cells: THREE.BufferGeometry[] = [], sinus: THREE.BufferGeometry[] = [], canal: THREE.BufferGeometry[] = [], kupffer: THREE.BufferGeometry[] = [];
  const box = new THREE.BoxGeometry(C * 0.9, C * 0.9, C * 0.9, 1, 1, 1), n = 48;
  let cellAt = V(0, 0, 0), sinAt = V(0, 0, 0), canAt = V(0, 0, 0), kupAt = V(0, 0, 0);
  for (let k = 0; k < n; k++) {
    const t = (k / n) * Math.PI * 2 + 0.03, r0 = k % 4 === 0 ? L.CENTRAL / 2 + 14 : k % 2 === 0 ? 190 : 330, r1 = reach(t) - 40;
    const d = V(Math.cos(t), 0, Math.sin(t));
    for (let r = r0; r < r1; r += C) for (let y = C / 2; y < HT; y += C) cells.push(box.clone().rotateY(-t).translate(d.x * r, y, d.z * r));
    if (k === 6) cellAt = V(d.x * (r0 + r1) / 2, HT, d.z * (r0 + r1) / 2);
    // the bile canaliculus between the cells of the plate, running outward along its top
    canal.push(stick(V(d.x * r0, HT + 0.5, d.z * r0), V(d.x * r1, HT + 0.5, d.z * r1), 1.5, 4));
    if (k === 6) canAt = V(d.x * (r0 + r1) * 0.6, HT + 2, d.z * (r0 + r1) * 0.6);
    // the sinusoid in the gap beside it, running in to the central vein
    const ts = t + Math.PI / n, ds = V(Math.cos(ts), 0, Math.sin(ts)), rs = Math.max(L.CENTRAL / 2, r0 - 60), re = reach(ts) - 45;
    for (const y of [C, HT - C * 0.6, HT / 2]) sinus.push(stick(V(ds.x * rs, y, ds.z * rs), V(ds.x * re, y, ds.z * re), L.SINUSOID / 2, 5));
    if (k === 7) sinAt = V(ds.x * (rs + re) / 2, HT - C * 0.6 + 5, ds.z * (rs + re) / 2);
    if (k % 3 === 0) { const r = rs + rand() * (re - rs); kupffer.push(blob(9, 5, 6, ds.x * r, HT - C * 0.6 + 3, ds.z * r, 8)); if (k === 9) kupAt = V(ds.x * r, HT - C * 0.6 + 8, ds.z * r); }
  }
  const central = new THREE.CylinderGeometry(L.CENTRAL / 2, L.CENTRAL / 2, HT + 260, 20, 1, true).translate(0, HT / 2 - 100, 0);
  // the six corners: a portal venule, a hepatic arteriole and a bile ductule at each
  const pv: THREE.BufferGeometry[] = [], ha: THREE.BufferGeometry[] = [], bd: THREE.BufferGeometry[] = [], ring: THREE.BufferGeometry[] = [];
  const corner = (k: number) => { const t = Math.PI / 6 + k * Math.PI / 3; return V(Math.cos(t) * A / Math.cos(Math.PI / 6), 0, Math.sin(t) * A / Math.cos(Math.PI / 6)); };
  for (let k = 0; k < 6; k++) {
    const c = corner(k), out = c.clone().normalize(), side = V(-out.z, 0, out.x);
    const up = (p: THREE.Vector3, r: number) => new THREE.CylinderGeometry(r, r, HT + 200, 14, 1, true).translate(p.x, HT / 2 - 60, p.z);
    pv.push(up(c.clone().addScaledVector(out, -6), L.PORTAL[0] / 2)); ha.push(up(c.clone().addScaledVector(side, 30).addScaledVector(out, 8), L.PORTAL[1] / 2)); bd.push(up(c.clone().addScaledVector(side, -28).addScaledVector(out, 10), L.PORTAL[2] / 2));
    // the limit of the lobule: a line from corner to corner
    ring.push(stick(V(c.x, HT + 1, c.z), V(corner(k + 1).x, HT + 1, corner(k + 1).z), 2.5, 4));
  }
  const lift = 1.15, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, c0 = corner(0), o0 = c0.clone().normalize(), s0 = V(-o0.z, 0, o0.x);
  const parts: MicroPart[] = [
    { id: 'micro-li-hepatocyte', name: 'Hepatocytes', kind: `each ${um(L.CELL)}`, cls: 'liver', color: [0.5, 0.2, 0.13], geometry: fin(merge(cells)), label: at(cellAt),
      clue: 'The working cells of the organ, in plates one cell thick with blood on both sides. They store glycogen, make the plasma proteins and bile, and detoxify.',
      description: 'The liver\'s own cells, in plates one cell thick that radiate from the central vein, each cell with blood on two sides. They take up glucose and store it as glycogen, and release it again (glycogenolysis, gluconeogenesis); make albumin, clotting factors and lipoproteins; turn ammonia into urea; make bile; and detoxify drugs and alcohol. Cells near the corners get the freshest, oxygen-rich blood; those by the central vein the least, and are the first to die when blood flow fails.' },
    { id: 'micro-li-sinusoid', name: 'Sinusoids', kind: `${um(L.SINUSOID)} across`, cls: 'artery', color: [0.75, 0.12, 0.1], geometry: fin(merge(sinus)), label: at(sinAt),
      clue: 'Wide, leaky capillaries between the plates. Blood from the gut and blood from the heart mix here and flow slowly inward, in contact with the cells all the way.',
      description: 'Wide capillaries between the plates, with large gaps in their walls and no basement membrane, so plasma reaches the hepatocytes directly. Portal blood (about three quarters, rich in what the gut has absorbed, poor in oxygen) and arterial blood (a quarter, rich in oxygen) mix in them and flow inward to the central vein.' },
    { id: 'micro-li-central', name: 'Central vein', kind: `${um(L.CENTRAL)} across`, cls: 'vein', color: [0.3, 0.3, 0.7], geometry: fin(central), open: true, label: at(V(0, HT + 80, L.CENTRAL / 2)),
      clue: 'In the middle of the unit, collecting the blood that has passed the cells. From here it goes by the hepatic veins to the inferior vena cava.',
      description: 'The vein in the middle of each lobule that collects the blood from the sinusoids. Central veins join into the hepatic veins, which empty into the inferior vena cava just below the heart.' },
    { id: 'micro-li-portal', name: 'Portal venule', kind: `${um(L.PORTAL[0])} across`, cls: 'vein', color: [0.4, 0.25, 0.6], geometry: fin(merge(pv)), label: at(V(c0.x - o0.x * 6, HT + 100, c0.z - o0.z * 6)),
      clue: 'A branch of the vein that brings blood from the intestines, stomach, spleen and pancreas: the sugars, amino acids and other water-soluble things absorbed from the gut arrive by this (most fat goes by the lymph instead).',
      description: 'A branch of the hepatic portal vein, at each corner of the lobule. It brings blood that has already passed through the capillaries of the gut, spleen and pancreas: a portal system, two capillary beds in series. Nutrients, drugs taken by mouth and the hormones of the pancreas all reach the liver first.' },
    { id: 'micro-li-artery', name: 'Hepatic arteriole', kind: `${um(L.PORTAL[1])} across`, cls: 'artery', color: [0.85, 0.15, 0.12], geometry: fin(merge(ha)), label: at(V(c0.x + s0.x * 30 + o0.x * 8, HT + 100, c0.z + s0.z * 30 + o0.z * 8)),
      clue: 'The smaller of the two vessels bringing blood in at the corners. Its blood comes from the aorta and is fully oxygenated.',
      description: 'A branch of the hepatic artery. It supplies about a quarter of the liver\'s blood but, because that blood is fully oxygenated, about half of its oxygen; the portal vein, with three times the flow, brings the rest.' },
    { id: 'micro-li-duct', name: 'Bile ductule', kind: `${um(L.PORTAL[2])} across`, cls: 'gland', color: [0.35, 0.6, 0.2], geometry: fin(merge(bd)), label: at(V(c0.x - s0.x * 28 + o0.x * 10, HT + 100, c0.z - s0.z * 28 + o0.z * 10)),
      clue: 'The third member of the trio at each corner. What it carries flows outward, the opposite way to the blood, towards the gallbladder and the duodenum.',
      description: 'With the portal venule and the arteriole it makes the portal triad. It carries bile away from the lobule, in the opposite direction to the blood, towards the hepatic ducts, the gallbladder (where it is stored and concentrated) and the duodenum.' },
    { id: 'micro-li-canaliculus', name: 'Bile canaliculi', kind: `${um(L.CANALICULUS)} across in life; drawn 3 µm`, cls: 'gland', color: [0.5, 0.75, 0.2], geometry: fin(merge(canal)), label: at(canAt),
      clue: 'Fine channels between neighbouring cells of a plate, sealed from the blood by tight junctions. The cells secrete into them, and the fluid runs out towards the corners.',
      description: 'Fine channels between adjacent hepatocytes, walled off from the blood by tight junctions. Hepatocytes secrete bile into them: bile salts (made from cholesterol; they emulsify fat, they do not digest it), bilirubin from broken-down haemoglobin, cholesterol and phospholipid. Drawn three times too thick to be visible, the one departure from scale here; one is shown along the top of each plate.' },
    { id: 'micro-li-kupffer', name: 'Kupffer cells', kind: 'macrophages in the sinusoids', cls: 'vein', color: [0.5, 0.45, 0.8], geometry: fin(merge(kupffer)), label: at(kupAt),
      clue: 'Phagocytes that sit in the blood channels and clear bacteria and worn-out red cells from the blood coming from the gut.',
      description: 'Macrophages fixed in the sinusoids. They remove bacteria and debris arriving from the gut and take part in breaking down old red blood cells.' },
    { id: 'micro-li-limit', name: 'Edge of the lobule', kind: `${L.LOBULE / 1000} mm across`, cls: 'tendon', color: [0.6, 0.6, 0.65], geometry: fin(merge(ring)), label: at(V((c0.x + corner(1).x) / 2, HT + 2, (c0.z + corner(1).z) / 2)),
      clue: 'The six-sided outline of one unit, with a trio of vessels at each corner and the draining vein at its centre.',
      description: 'The outline of one classic lobule: a hexagon about a millimetre across with a portal triad at each corner and the central vein in the middle. In the human liver there is no wall here: the line only marks the unit. The liver has about a million of them.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The lobule is ${L.LOBULE / 1000} mm across; a hepatocyte is ${L.CELL} µm; a slice ${HT} µm thick is drawn.`,
    'One departure from scale, marked on the part: the bile canaliculi are drawn three times too thick.',
    'Simplified: the plates are straight and regular (real ones branch and join); the space between sinusoid and hepatocyte, with its fat-storing cells, is not drawn.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'liver', title: 'Liver lobule', view: [0.3, 0.75, 1], organ: ['Liver'], study: ['digestive'], build: liver,
  names: ["Hepatocytes", "Sinusoids", "Central vein", "Portal venule", "Hepatic arteriole", "Bile ductule", "Bile canaliculi", "Kupffer cells", "Edge of the lobule"],
  of: (o) => o.tissue === 'liver',
  blurb: 'One lobule of the liver in slice: plates of hepatocytes round the central vein, with a portal triad at each corner.',
};
