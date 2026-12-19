import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene, type Motion, type Vec3 } from './kit.ts';

/**
 * A liver lobule. In micrometres, then enlarged by one factor. "reference": the usual value of histology texts
 * (see the README for which were checked against a source).
 */
const L = {
  /** metres of the scene per micrometre: 250 times life size */
  U: 2.5e-4,
  /** the lobule: across (flat to flat). measured: liver lobule approximately 1.1 mm in diameter and 1.7 mm in length; elsewhere 1 to 1.3 mm (Deng et al. 2019, Micromachines (PMC6843249); Otumala et al. 2023, Lab Chip (PMC13062817); https://pmc.ncbi.nlm.nih.gov/articles/PMC6843249/) */
  LOBULE: 1000,
  /** classic lobules in the human liver. reference: "The human liver contains 50,000 to 100,000 individual lobules" (Guyton and Hall, Textbook of Medical Physiology, 14th ed., ch. 71, standard textbook, not opened here); an estimate, since the borders of a lobule are not visible in human liver (unlike the pig's) */
  LOBULES: [50000, 100000] as [number, number],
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
      description: `The outline of one classic lobule: a hexagon about a millimetre across with a portal triad at each corner and the central vein in the middle. In the human liver there is no wall here: the line only marks the unit. The human liver has some ${L.LOBULES[0].toLocaleString('en-GB')} to ${L.LOBULES[1].toLocaleString('en-GB')} of them (an estimate: their borders are not visible in human liver).` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The lobule is ${L.LOBULE / 1000} mm across; a hepatocyte is ${L.CELL} µm; a slice ${HT} µm thick is drawn.`,
    'One departure from scale, marked on the part: the bile canaliculi are drawn three times too thick.',
    'Simplified: the plates are straight and regular (real ones branch and join); the space between sinusoid and hepatocyte, with its fat-storing cells, is not drawn.',
  ];
  return { parts, facts };
}

/**
 * The two flows of the lobule, as motion: blood inward along the sinusoids, bile outward along the canaliculi. A diagram
 * of the directions; one speed is measured (in mice) and sets the time scale.
 */
const FLOW = {
  /** how fast red cells move along a sinusoid, micrometres a second. measured: 325.68 +/- 112.66 in the control group, by two-photon microscopy of the living liver (Ma et al. 2019, World J Gastroenterol 25:1355, "Hemodynamic changes in hepatic sinusoids of hepatic steatosis mice"; https://pmc.ncbi.nlm.nih.gov/articles/PMC6429340/). Animal: mouse (C57BL/6, under anaesthesia) */
  SINUSOID_SPEED: 326,
  /** the length of a sinusoid as drawn here, micrometres: from the edge of the lobule to the central vein (half the lobule less the vein and the margin) */
  SINUSOID_DRAWN: 450,
  /** the time to cross the lobule, seconds: our arithmetic, the drawn length over the measured speed */
  get CROSS_S() { return Math.round((this.SINUSOID_DRAWN / this.SINUSOID_SPEED) * 10) / 10; },
};
function lobuleFlow(): Motion {
  const A = L.LOBULE / 2, HT = 6 * L.CELL, C = L.CELL, n = 48, yS = HT - C * 0.6, yB = HT + 3;
  const reach = (t: number) => { const a = ((t % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6; return A / Math.cos(a); };
  const corner = (k: number) => { const t = Math.PI / 6 + k * Math.PI / 3, r = A / Math.cos(Math.PI / 6); return [Math.cos(t) * r, Math.sin(t) * r] as [number, number]; };
  /** the nearest corner to a direction, and the three things that stand there */
  const triad = (t: number) => { const k = Math.floor((((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 3)), [cx, cz] = corner(k), r = Math.hypot(cx, cz), ox = cx / r, oz = cz / r, sx = -oz, sz = ox;
    return { vein: [cx - ox * 6, cz - oz * 6], artery: [cx + sx * 30 + ox * 8, cz + sz * 30 + oz * 8], duct: [cx - sx * 28 + ox * 10, cz - sz * 28 + oz * 10] }; };
  const fromVein: Vec3[][] = [], fromArtery: Vec3[][] = [], bile: Vec3[][] = [];
  for (let k = 0; k < n; k++) {
    const t = (k / n) * Math.PI * 2 + 0.03, r0 = k % 4 === 0 ? L.CENTRAL / 2 + 14 : k % 2 === 0 ? 190 : 330, r1 = reach(t) - 40;
    const ts = t + Math.PI / n, dx = Math.cos(ts), dz = Math.sin(ts), rs = Math.max(L.CENTRAL / 2, r0 - 60), re = reach(ts) - 45, at = triad(ts);
    // a sinusoid that is drawn short joins its neighbour that reaches the vein (real sinusoids branch and join all the way in)
    const kl = Math.round(k / 4) * 4, tl = (kl / n) * Math.PI * 2 + 0.03 + Math.PI / n, join: Vec3[] = rs > L.CENTRAL / 2 ? [[Math.cos(tl) * rs * 0.8, yS, Math.sin(tl) * rs * 0.8]] : [];
    const inward: Vec3[] = [[dx * re, yS, dz * re], [dx * rs, yS, dz * rs], ...join, [Math.cos(tl) * (L.CENTRAL / 2 - 6), yS - 6, Math.sin(tl) * (L.CENTRAL / 2 - 6)], [Math.cos(tl) * 12, yS - 50, Math.sin(tl) * 12]];
    fromVein.push([[at.vein[0], yS, at.vein[1]], ...inward]);
    if (k % 2 === 0) fromArtery.push([[at.artery[0], yS, at.artery[1]], ...inward]);
    const bt = triad(t);
    bile.push([[Math.cos(t) * r0, yB, Math.sin(t) * r0], [Math.cos(t) * r1, yB, Math.sin(t) * r1], [bt.duct[0], yB + 2, bt.duct[1]], [bt.duct[0], yB + 36, bt.duct[1]]]);
  }
  return {
    kind: 'schematic', seconds: FLOW.CROSS_S, shown: 10, loop: true, span: 'Blood crossing the lobule, from its edge to the central vein',
    units: { per: L.U, origin: [0, 1.15, 0] },
    note: `A diagram of the two flows of the liver lobule, drawn on this scene's parts: blood inward along the sinusoids, bile outward along the canaliculi. The directions are the textbook ones. The time scale comes from one measurement, the speed of red cells in the sinusoids of living mice (${FLOW.SINUSOID_SPEED} µm a second; Ma and others 2019), applied to the ${FLOW.SINUSOID_DRAWN} µm of a sinusoid as drawn here; the paths of the dots are drawn, not tracked. The dots of blood are drawn a little wider than a sinusoid and those of bile several times wider than a canaliculus, so that both can be seen.`,
    scale: 'Only the blood is timed, and by a speed measured in mice laid over the length drawn here: it is our arithmetic, not a measured crossing time, and no such speed was found for the human liver. How fast bile moves along a canaliculus is not a number we found, and it is drawn at the speed of the blood.',
    phases: [
      { at: 0, name: 'Blood arrives two ways', frame: [[250, 60, 100], [620, 200, 440]],
        text: 'At each corner of the lobule stands a portal triad. The portal venule brings most of the blood: it comes from the capillaries of the gut, so it is poor in oxygen but loaded with what was just absorbed. The hepatic arteriole brings a smaller stream of oxygen-rich blood from the aorta. The two mix as they enter the sinusoids.' },
      { at: 0.25, name: 'Along the sinusoid: the hepatocytes work on it', frame: [[30, 80, -40], [480, 190, 330]],
        text: 'The mixed blood runs inward between the plates of hepatocytes. The wall of a sinusoid is full of gaps, so plasma bathes the cells directly. They take up glucose and store it as glycogen (or release it), take up amino acids, make urea from ammonia and make the plasma proteins, and detoxify drugs. Kupffer cells in the sinusoid eat bacteria and worn-out red cells. This is why everything absorbed from the gut passes the liver first.' },
      { at: 0.5, name: 'Out by the central vein', frame: [[-170, 40, -170], [170, 200, 170]],
        text: 'The sinusoids empty into the central vein in the middle of the lobule. Central veins join into the hepatic veins, which enter the inferior vena cava just below the heart. So the portal vein runs between two sets of capillaries: those of the gut and the sinusoids of the liver. That arrangement is a portal system.' },
      { at: 0.75, name: 'Bile runs the other way', frame: [[150, 110, 40], [620, 200, 450]], deeper: 'µ:bilirubin',
        text: 'Hepatocytes secrete bile (bile salts, cholesterol, and bilirubin from broken-down haem) into the canaliculi, fine channels between neighbouring cells that never touch the blood. Bile flows outward, against the blood, to the bile ductule of the triad, then by the hepatic ducts to the gallbladder, where it is stored and concentrated, and to the duodenum, where bile salts emulsify fat.' },
    ],
    tracks: [
      { kind: 'flow', name: 'Blood from the gut (portal vein)', paths: fromVein, count: 290, radius: 6.5, colors: [[0.5, 0.3, 0.95], [0.55, 0.25, 0.8], [0.45, 0.25, 0.75], [0.3, 0.3, 0.8]], laps: 1 },
      { kind: 'flow', name: 'Blood from the aorta (hepatic artery)', paths: fromArtery, count: 100, radius: 6.5, colors: [[1, 0.15, 0.1], [0.8, 0.2, 0.45], [0.45, 0.25, 0.75], [0.3, 0.3, 0.8]], laps: 1 },
      { kind: 'flow', name: 'Blood leaving (central vein)', paths: [[[5, yS - 40, 4], [8, 40, -6], [-4, -60, 5], [0, -200, 0]]], count: 30, radius: 6.5, spread: 22, colors: [[0.3, 0.3, 0.8]], laps: 1 },
      { kind: 'flow', name: 'Bile', paths: bile, count: 190, radius: 3.5, colors: [[0.55, 0.9, 0.15]], laps: 1 },
      { kind: 'keys', part: 'Kupffer cells', glow: 0.6, keys: [{ at: 0.22, color: [0.75, 0.7, 1], tint: 0 }, { at: 0.28, color: [0.75, 0.7, 1], tint: 0.9 }, { at: 0.46, color: [0.75, 0.7, 1], tint: 0.9 }, { at: 0.52, color: [0.75, 0.7, 1], tint: 0 }] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'liver', title: 'Liver lobule', view: [0.3, 0.75, 1], organ: ['Liver'], study: ['digestive'], build: liver, motion: lobuleFlow(),
  names: ["Hepatocytes", "Sinusoids", "Central vein", "Portal venule", "Hepatic arteriole", "Bile ductule", "Bile canaliculi", "Kupffer cells", "Edge of the lobule"],
  of: (o) => o.tissue === 'liver',
  blurb: 'One lobule of the liver in slice: plates of hepatocytes round the central vein, with a portal triad at each corner.',
};
