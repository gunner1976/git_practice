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
  /** the borders of the three zones, as shares of the way out from the central vein to the edge of the lobule (zone 3 inside the first, zone 1 outside the second). A drawing choice: the zones are gradients, and no source gives their borders (in mice a sharp midzonal border separates cells with periportal and pericentral markers: Savoca et al. 2024) */
  ZONES_DRAWN: [0.36, 0.68] as [number, number],
  /** a stellate (Ito) cell drawn: long, thick, wide. measured: the small flat nuclei at the sinusoids of real mouse liver are about 9 by 7 by 4 um (the real liver scene's own measurement, LINING; endothelial, Kupffer and stellate together) */
  STELLATE: [9, 4, 7] as [number, number, number],
  /** a stellate cell's processes: how many, how thick and how far each reaches along the sinusoid, um. Drawn: "Each cell has several long cytoplasmic protrusions that extend from the cell body and wrap around the sinusoids" (Wikipedia, Hepatic stellate cell, opened, CC BY-SA); no length or thickness was opened, so these are a drawing (real processes are far thinner) */
  PROCESS_DRAWN: [4, 0.6, 16] as [number, number, number],
  /** its vitamin A droplets: how many, and how wide, um. Drawn: lipid droplets that hold vitamin A as retinyl palmitate (Wikipedia, Hepatic stellate cell, as above); their number and size here are a choice */
  DROPLET_DRAWN: [6, 1.4] as [number, number],
  /** the space of Disse, with the sinusoid's lining, from blood to hepatocyte, um (not drawn: a quarter of a millimetre here). measured: median 0.86 um, 10th to 90th percentile 0.33 to 1.95 (the real liver scene's own measurement of mouse liver, WALL) */
  DISSE: 0.86,
};

/** The zones and the space of Disse, said in the text */
const Z = {
  /** oxygen used by periportal hepatocytes for each one used by pericentral ones. measured: "OCR of PP hepatocytes was ~4 times that of PC hepatocytes"; zone 1 "highly oxidative and active in ureagenesis", zone 3 "more glycolytic"; CYP2E1 "expressed ... pericentrally" (Savoca et al. 2024, Biochem Biophys Res Commun 735:150457, abstract opened; PMID 39146811). Mouse */
  OCR_FOLD: 4,
  /** paracetamol. measured: "overdose causes mitochondrial dysfunction and centrilobular necrosis in the liver"; "Most of the drug is eliminated by glucuronidation and sulfation"; "some is converted by CYP2E1 and other cytochrome P450 enzymes to a reactive intermediate" that "can deplete liver glutathione (GSH)" (McGill and Jaeschke 2013, Pharm Res 30:2174, abstract opened; PMID 23462933) */
  APAP: 'McGill and Jaeschke 2013',
  /** stellate cells. measured: located "in the space of Disse, between liver sinusoidal endothelia cells (LSECs) and hepatocytes"; "the major vitamin A-storing cells of the liver"; when activated they produce "the excessive extracellular matrix" of fibrosis (Physiol Res 2021, 70:821, "Hepatic Stellate Cell: A Double-Edged Sword in the Liver", abstract opened; PMID 34717063); "account for up to 50%-80% of vitamin A" (Li and Jiang 2014, Sheng Wu Gong Cheng Xue Bao 30:1059, English abstract; PMID 25345007) */
  VITA_PCT: [50, 80] as [number, number],
  /** fat in fatty liver, and what sets the zones. measured: "The pericentral venous zone (Zone 3) is the initial site of steatosis and oxidative stress" (Zhonghua Gan Zang Bing Za Zhi 2026, 34:400, English abstract opened; PMID 42036238); "the oxygen gradient within the liver acinus is a regulator of zonation", with β-catenin and hedgehog signalling (Kietzmann 2017, Redox Biol 11:622, abstract opened; PMID 28126520) */
  FAT: 'a 2026 review of fatty liver',
};

function liver() {
  const { U } = L, rand = rng(53), A = L.LOBULE / 2, HT = 6 * L.CELL, C = L.CELL;
  // how far the lobule reaches in a direction (a hexagon with a corner on the x axis)
  const reach = (t: number) => { const a = ((t % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6; return A / Math.cos(a); };
  // plates of liver cells radiating from the central vein, one cell thick; shorter ones fill in as the plates fan apart
  const zone: THREE.BufferGeometry[][] = [[], [], []], stellate: THREE.BufferGeometry[] = [], droplet: THREE.BufferGeometry[] = [], sinus: THREE.BufferGeometry[] = [], canal: THREE.BufferGeometry[] = [], kupffer: THREE.BufferGeometry[] = [];
  const box = new THREE.BoxGeometry(C * 0.9, C * 0.9, C * 0.9, 1, 1, 1), n = 48;
  const zoneAt = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  let stAt = V(0, 0, 0), sinAt = V(0, 0, 0), canAt = V(0, 0, 0), kupAt = V(0, 0, 0);
  for (let k = 0; k < n; k++) {
    const t = (k / n) * Math.PI * 2 + 0.03, r0 = k % 4 === 0 ? L.CENTRAL / 2 + 14 : k % 2 === 0 ? 190 : 330, r1 = reach(t) - 40;
    const d = V(Math.cos(t), 0, Math.sin(t));
    // each cell in its zone by how far out it lies (zone 1 by the triads at the edge, zone 3 by the central vein)
    const zoneOf = (r: number) => { const f = (r - L.CENTRAL / 2) / (reach(t) - L.CENTRAL / 2); return f > L.ZONES_DRAWN[1] ? 0 : f > L.ZONES_DRAWN[0] ? 1 : 2; };
    for (let r = r0; r < r1; r += C) { const z = zoneOf(r); for (let y = C / 2; y < HT; y += C) zone[z].push(box.clone().rotateY(-t).translate(d.x * r, y, d.z * r)); if (k === 6) zoneAt[z] = V(d.x * r, HT, d.z * r); }
    // the bile canaliculus between the cells of the plate, running outward along its top
    canal.push(stick(V(d.x * r0, HT + 0.5, d.z * r0), V(d.x * r1, HT + 0.5, d.z * r1), 1.5, 4));
    if (k === 6) canAt = V(d.x * (r0 + r1) * 0.6, HT + 2, d.z * (r0 + r1) * 0.6);
    // the sinusoid in the gap beside it, running in to the central vein
    const ts = t + Math.PI / n, ds = V(Math.cos(ts), 0, Math.sin(ts)), rs = Math.max(L.CENTRAL / 2, r0 - 60), re = reach(ts) - 45;
    for (const y of [C, HT - C * 0.6, HT / 2]) sinus.push(stick(V(ds.x * rs, y, ds.z * rs), V(ds.x * re, y, ds.z * re), L.SINUSOID / 2, 5));
    if (k === 7) sinAt = V(ds.x * (rs + re) / 2, HT - C * 0.6 + 5, ds.z * (rs + re) / 2);
    // a stellate cell in the space of Disse, flat against the plate beside the sinusoid
    // (its long processes wrap the sinusoid, two round it and two along it; vitamin A droplets bulge from its body)
    if (k % 3 === 1) {
      const r = rs + (0.2 + rand() * 0.6) * (re - rs), sd = V(-ds.z, 0, ds.x), y0 = HT - C * 0.6, out = V(-sd.x, 0, -sd.z), upv = V(0, 1, 0);
      const body = V(ds.x * r - sd.x * (L.SINUSOID / 2 + 2), y0 + 4, ds.z * r - sd.z * (L.SINUSOID / 2 + 2));
      stellate.push(blob(L.STELLATE[0] / 2, L.STELLATE[1] / 2, L.STELLATE[2] / 2, body.x, body.y, body.z, 8));
      const ring = L.SINUSOID / 2 + 1.4, [nP, thick, reachP] = L.PROCESS_DRAWN;
      // a point on the sinusoid's surface: `along` um down it from the body, at angle a round it (0: the body's side)
      const on = (along: number, a: number) => V(ds.x * (r + along), y0, ds.z * (r + along)).addScaledVector(out, Math.cos(a) * ring).addScaledVector(upv, Math.sin(a) * ring);
      for (let j = 0; j < nP; j++) {
        const pts = j < 2
          ? [body, on((j ? 1 : -1) * 3, 0.3), on((j ? 1 : -1) * 4.5, -0.9), on((j ? 1 : -1) * 5.5, -2.0), on((j ? 1 : -1) * 6, -2.9)]
          : [body, on((j === 2 ? 1 : -1) * reachP * 0.4, 0.9), on((j === 2 ? 1 : -1) * reachP * 0.75, 1.3), on((j === 2 ? 1 : -1) * reachP, 1.7)];
        stellate.push(tube(pts, thick, 5, 3));
      }
      const [nD, dD] = L.DROPLET_DRAWN;
      for (let j = 0; j < nD; j++) { const a = (j / nD) * Math.PI * 2 + rand(), p = body.clone().addScaledVector(ds, Math.cos(a) * L.STELLATE[0] * 0.28).addScaledVector(upv, Math.sin(a) * L.STELLATE[1] * 0.3 + 0.6).addScaledVector(sd, -L.STELLATE[2] * 0.22); droplet.push(blob(dD / 2, dD / 2, dD / 2, p.x, p.y, p.z, 6)); }
      if (k === 10) stAt = V(ds.x * r - sd.x * 7, HT - C * 0.6 + 8, ds.z * r - sd.z * 7);
    }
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
    { id: 'micro-li-zone1', name: 'Hepatocytes, zone 1 (by the portal triads)', kind: `each ${um(L.CELL)} · periportal`, cls: 'liver', color: [0.6, 0.25, 0.14], geometry: fin(merge(zone[0])), label: at(zoneAt[0]),
      clue: 'The liver cells nearest the corners, first to meet the incoming blood: the most oxygen, the most urea-making and glucose-making, and the first to see what the gut absorbed.',
      description: `The working cells of the liver, in plates one cell thick with blood on two sides: here the part of each plate nearest the portal triads, zone 1 of the acinus (periportal). They get the blood first, richest in oxygen and in what the gut absorbed, and are the most oxidative: in mice they use about ${Z.OCR_FOLD} times the oxygen of zone 3 cells and are the most active in making urea (Savoca et al. 2024). All hepatocytes store glucose as glycogen and release it, make albumin, clotting factors and lipoproteins, make bile, and detoxify drugs.` },
    { id: 'micro-li-zone2', name: 'Hepatocytes, zone 2 (midzone)', kind: `each ${um(L.CELL)} · midzonal`, cls: 'liver', color: [0.5, 0.2, 0.13], geometry: fin(merge(zone[1])), label: at(zoneAt[1]),
      clue: 'The liver cells halfway along the plate, between the cells that meet the fresh blood and those beside the draining vein.',
      description: 'The middle third of each plate, zone 2 of the acinus. Its cells have properties between the other two; the zones are a gradient, not walls, and which genes a cell switches on depends on where it sits along the flow of blood: the oxygen gradient, and signals such as β-catenin and hedgehog that the oxygen level itself tunes (Kietzmann 2017).' },
    { id: 'micro-li-zone3', name: 'Hepatocytes, zone 3 (by the central vein)', kind: `each ${um(L.CELL)} · pericentral`, cls: 'liver', color: [0.4, 0.16, 0.15], geometry: fin(merge(zone[2])), label: at(zoneAt[2]),
      clue: 'The liver cells nearest the draining vein: last to get the blood and its oxygen, richest in the enzyme that turns a common painkiller into a poison, and so the first to die in shock and in that overdose.',
      description: `Zone 3 of the acinus (pericentral, or centrilobular): the cells around the central vein, the last to get the blood, by then poorest in oxygen. They are more glycolytic, and rich in cytochrome P450 enzymes, among them CYP2E1 (Savoca et al. 2024, mouse). So they are the first to die when blood flow or oxygen fails (shock, heart failure: "centrilobular necrosis"), and in a paracetamol (acetaminophen) overdose: most of the drug is safely glucuronidated and sulphated, but some is turned by CYP2E1 into a reactive metabolite (NAPQI) that uses up glutathione and then damages mitochondria and kills these cells (${Z.APAP}); acetylcysteine works by restoring glutathione. In fatty liver disease fat also collects first in zone 3 (${Z.FAT}).` },
    { id: 'micro-li-sinusoid', name: 'Sinusoids', kind: `${um(L.SINUSOID)} across`, cls: 'artery', color: [0.75, 0.12, 0.1], geometry: fin(merge(sinus)), label: at(sinAt),
      clue: 'Wide, leaky capillaries between the plates. Blood from the gut and blood from the heart mix here and flow slowly inward, in contact with the cells all the way.',
      description: 'Wide capillaries between the plates, with large gaps in their walls and no basement membrane, so plasma reaches the hepatocytes directly. Portal blood (about three quarters, rich in what the gut has absorbed, poorer in oxygen than arterial blood, yet bringing about half of the liver\'s oxygen) and arterial blood (a quarter, rich in oxygen) mix in them and flow inward to the central vein. Between the lining and the hepatocytes is the space of Disse, a slit of plasma into which the hepatocytes push microvilli; with the lining it is about 0.86 µm from blood to cell (mouse, measured in the real liver scene), far too thin to draw here.' },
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
    { id: 'micro-li-stellate', name: 'Stellate (Ito) cells, in the space of Disse', kind: `drawn ${L.STELLATE[0]} µm long · between sinusoid and plate`, cls: 'organ', color: [0.95, 0.8, 0.35], geometry: fin(merge(stellate)), label: at(stAt),
      clue: 'Cells hidden in the thin slit between the lining of the blood channels and the liver cells, holding most of the body\u2019s store of a fat-soluble vitamin; injured liver turns them into scar-makers.',
      description: `Hepatic stellate cells (Ito cells, fat-storing cells), in the space of Disse between the sinusoid lining and the hepatocytes. At rest they hold vitamin A in fat droplets: up to ${Z.VITA_PCT[0]} to ${Z.VITA_PCT[1]} per cent of the body\u2019s vitamin A (Li and Jiang 2014). In long-standing injury (alcohol, viral hepatitis, fatty liver) they are activated into myofibroblast-like cells that lay down collagen in the space of Disse: fibrosis, and at its end cirrhosis (Physiol Res 2021 review). Drawn as flat cells against the plates, one beside every third sinusoid, each with ${L.PROCESS_DRAWN[0]} long processes wrapping the sinusoid ("several long cytoplasmic protrusions that extend from the cell body and wrap around the sinusoids", Wikipedia) and its droplets of vitamin A (yellow). The body is drawn at the size of the flat nuclei measured at the sinusoids, a drawing: the processes are drawn far thicker than life.` },
    { id: 'micro-li-droplets', name: 'Vitamin A droplets (in the stellate cells)', kind: `drawn ${L.DROPLET_DRAWN[1]} µm · retinyl palmitate`, cls: 'organ', color: [1, 0.92, 0.2], geometry: fin(merge(droplet)), label: at(stAt.clone().add(V(0, 6, 0))),
      clue: 'Small globules of fat that give these perisinusoidal cells their old name, "fat-storing cells": the body\u2019s main store of the retinol needed for vision. They are lost when the cell is activated in a damaged liver.',
      description: `Lipid droplets in the stellate cells, which hold vitamin A as retinyl palmitate (Wikipedia, Hepatic stellate cell): ${Z.VITA_PCT[0]} to ${Z.VITA_PCT[1]} per cent of the body\u2019s vitamin A is kept in them. When the cell is activated by injury it loses the droplets and its star shape and becomes a myofibroblast that makes collagen. The number and size drawn here are a choice.` },
    { id: 'micro-li-limit', name: 'Edge of the lobule', kind: `${L.LOBULE / 1000} mm across`, cls: 'tendon', color: [0.6, 0.6, 0.65], geometry: fin(merge(ring)), label: at(V((c0.x + corner(1).x) / 2, HT + 2, (c0.z + corner(1).z) / 2)),
      clue: 'The six-sided outline of one unit, with a trio of vessels at each corner and the draining vein at its centre.',
      description: `The outline of one classic lobule: a hexagon about a millimetre across with a portal triad at each corner and the central vein in the middle. In the human liver there is no wall here: the line only marks the unit. The human liver has some ${L.LOBULES[0].toLocaleString('en-GB')} to ${L.LOBULES[1].toLocaleString('en-GB')} of them (an estimate: their borders are not visible in human liver).` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The lobule is ${L.LOBULE / 1000} mm across; a hepatocyte is ${L.CELL} µm; a slice ${HT} µm thick is drawn.`,
    'One departure from scale, marked on the part: the bile canaliculi are drawn three times too thick. The hepatocytes are three parts, one for each zone of the acinus.',
    `Simplified: the plates are straight and regular (real ones branch and join). The space of Disse is about ${L.DISSE} µm wide and is not drawn; its stellate cells are. The three zones are drawn as rings round the central vein, their borders at ${L.ZONES_DRAWN.map((v) => Math.round(v * 100)).join(' and ')} per cent of the way out (a drawing choice). Strictly they belong to the acinus of Rappaport, the unit fed by one portal tract, where zone 1 hugs the line of vessels between two triads and zone 3 lies at the tips by the central veins: near the corners and the centre of this lobule the two agree.`,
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
        text: 'At each corner of the lobule stands a portal triad. The portal venule brings most of the blood: it comes from the capillaries of the gut, so it is poorer in oxygen than arterial blood (yet, with three times the flow, it brings about half of the liver\'s oxygen) and loaded with what was just absorbed. The hepatic arteriole brings a smaller stream of oxygen-rich blood from the aorta. The two mix as they enter the sinusoids.' },
      { at: 0.25, name: 'Along the sinusoid: the hepatocytes work on it', frame: [[30, 80, -40], [480, 190, 330]],
        text: 'The mixed blood runs inward between the plates of hepatocytes. The wall of a sinusoid is full of gaps, so plasma bathes the cells directly. They take up glucose and store it as glycogen (or release it), take up amino acids, make urea from ammonia and make the plasma proteins, and detoxify drugs. Kupffer cells in the sinusoid eat bacteria and worn-out red cells. This is why everything absorbed from the gut passes the liver first.' },
      { at: 0.38, name: 'Zones 1, 2 and 3: what the blood loses on the way', look: ['Hepatocytes, zone 1 (by the portal triads)', 'Hepatocytes, zone 3 (by the central vein)'], frame: [[-170, 40, -170], [620, 200, 450]],
        text: `As the blood runs inward the cells take oxygen and nutrients out of it, so the cells along a plate live in different blood. Zone 1, by the triads (lit amber): the most oxygen; in mice these cells use about ${Z.OCR_FOLD} times the oxygen of zone 3 cells, and are the most active in making urea. Zone 3, by the central vein (lit dark red): the least oxygen, rich in CYP2E1. So shock and heart failure kill zone 3 first, and so does a paracetamol overdose, whose toxic metabolite is made by CYP2E1 there (${Z.APAP}).` },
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
      { kind: 'keys', part: 'Hepatocytes, zone 1 (by the portal triads)', glow: 0.15, keys: [{ at: 0.36, color: [1, 0.62, 0.25], tint: 0 }, { at: 0.4, color: [1, 0.62, 0.25], tint: 0.55 }, { at: 0.47, color: [1, 0.62, 0.25], tint: 0.55 }, { at: 0.5, color: [1, 0.62, 0.25], tint: 0 }] },
      { kind: 'keys', part: 'Hepatocytes, zone 3 (by the central vein)', glow: 0.3, keys: [{ at: 0.36, color: [0.55, 0.05, 0.1], tint: 0 }, { at: 0.4, color: [0.55, 0.05, 0.1], tint: 0.7 }, { at: 0.47, color: [0.55, 0.05, 0.1], tint: 0.7 }, { at: 0.5, color: [0.55, 0.05, 0.1], tint: 0 }] },
      { kind: 'keys', part: 'Kupffer cells', glow: 0.6, keys: [{ at: 0.22, color: [0.75, 0.7, 1], tint: 0 }, { at: 0.28, color: [0.75, 0.7, 1], tint: 0.9 }, { at: 0.46, color: [0.75, 0.7, 1], tint: 0.9 }, { at: 0.52, color: [0.75, 0.7, 1], tint: 0 }] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'liver', title: 'Liver lobule', view: [0.3, 0.75, 1], organ: ['Liver'], study: ['digestive'], build: liver, motion: lobuleFlow(),
  names: ["Hepatocytes, zone 1 (by the portal triads)", "Hepatocytes, zone 2 (midzone)", "Hepatocytes, zone 3 (by the central vein)", "Sinusoids", "Central vein", "Portal venule", "Hepatic arteriole", "Bile ductule", "Bile canaliculi", "Kupffer cells", "Stellate (Ito) cells, in the space of Disse", "Vitamin A droplets (in the stellate cells)", "Edge of the lobule"],
  of: (o) => o.system === 'digestive' && /^liver$|segment of liver/i.test(o.name),
  blurb: 'One lobule of the liver in slice: plates of hepatocytes round the central vein, shaded by the zones of the acinus, with a portal triad at each corner and stellate cells in the space of Disse.',
};
