import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, stick, fib, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * A salivary gland, as a piece of a lobule of a mixed gland (the submandibular): serous acini with zymogen granules, mucous
 * acini capped by serous demilunes, myoepithelial cells round them, and the ducts in order, intercalated, striated and
 * excretory, with capillaries and autonomic nerve fibres. In micrometres, then enlarged by one factor. Sources opened:
 *   OpenStax A&P 2e 23.3 (https://openstax.org/books/anatomy-and-physiology-2e/pages/23-3-the-mouth-pharynx-and-esophagus):
 *   "an average of 1 to 1.5 liters of saliva is secreted each day"; "Saliva is essentially (99.4 percent) water"; salivary
 *   amylase; pH "between 6.35 and 6.85"; IgA, lysozyme; "the parotid glands secrete a watery solution that contains salivary
 *   amylase"; the submandibular "cells similar to those of the parotid glands, as well as mucus-secreting cells"; "The
 *   sublingual glands contain mostly mucous cells"; parasympathetic stimulation via the glossopharyngeal and facial nerves;
 *   "sympathetic stimulation takes over, reducing salivation and producing the symptom of dry mouth"; mumps in the parotid.
 *   OpenStax 4.2 (pages/4-2-epithelial-tissue): "The serous gland produces watery, blood-plasma-like secretions rich in enzymes
 *   such as alpha amylase, whereas the mucous gland releases watery to viscous products rich in the glycoprotein mucin".
 *   Porcheri and Mitsiadis 2019, Physiology, Pathology and Regeneration of Salivary Glands, Cells 8:976 (PMC6769486): the
 *   three major glands "account for more than 90% of salivary secretion"; striated ducts "composed of columnar epithelial
 *   cells whose appearance is due to infoldings of the basal membrane"; intercalated ducts "a wall of flat cuboidal
 *   epithelial cells"; secretion is fluid from plasma, exocytosis of granules, and "mechanical contraction of the secretory
 *   end-pieces mediated by specialized myoepithelial cells"; "The final serous secretion is, therefore, a watery hypotonic
 *   fluid"; lysozyme "mainly produced by the demilune portion of the SMG and SL".
 *   Abd El-Aziz et al. 2026, Ion Channel Integration and Functional Coupling in Salivary Gland Fluid Secretion, Cells 15:369
 *   (PMC12939591): "acinar cells produce a primary isotonic fluid rich in NaCl, which is subsequently modified by reabsorbing
 *   Na+ and Cl− while secreting K+ and HCO3−, yielding hypotonic final saliva"; "The relative water impermeability of ductal
 *   epithelium, due to low aquaporin expression, prevents water reabsorption"; AQP5 in acinar cells; myoepithelial cells
 *   "surround the acini and smaller ducts".
 *   Kim 2023, Xerostomia and Its Cellular Targets, Int J Mol Sci 24:5358 (PMC10049126): "The main causes of xerostomia are
 *   aging, radiation to the head and neck, and Sjögren's syndrome; however, the most common cause is drug-induced xerostomia,
 *   which is associated with more than 400 different drugs".
 *   Wikipedia (last resort): Salivary gland: sialolithiasis "most commonly the submandibular ducts"; the parotid's
 *   parasympathetic supply from CN IX via the otic ganglion, the submandibular and sublingual from CN VII via the submandibular
 *   ganglion; the submandibular glands make "Around 70%" of the saliva in the mouth, the
 *   parotids "25%", the sublingual "About 5%"; Lacrimal gland: "a compound tubuloacinar gland" whose acini are "large serous
 *   cells" "surrounded by well-developed myoepithelial cells"; Bulbourethral gland: "a clear fluid rich in mucoproteins".
 */
const L = {
  /** metres of the scene per micrometre: 1500 times life size */
  U: 1.5e-3,
  /** an acinus across, and its cells, µm. Drawn: no human measurement was found in the sources opened */
  SEROUS_ACINUS_DRAWN: 44, MUCOUS_ACINUS_DRAWN: 54, CELL_DRAWN: 13,
  /** a zymogen granule, µm. Drawn about 1 µm */
  GRANULE_DRAWN: 1.1,
  /** the ducts, across (outer), µm. Drawn, in the order of size the sources give: intercalated smallest, then striated, then excretory */
  INTERCALATED_DRAWN: 9, STRIATED_DRAWN: 36, EXCRETORY_DRAWN: 60,
  /** a capillary, µm. measured: capillary lumen 5-10 µm (OpenStax A&P 2e 20.1, as in vessels.ts) */
  CAP: 7,
  /** saliva a day, litres; its water, %; its pH. measured: OpenStax A&P 2e 23.3 */
  DAILY_L: [1, 1.5] as [number, number], WATER_PCT: 99.4, PH: [6.35, 6.85] as [number, number],
  /** the share of saliva in the mouth from each gland, %. measured: submandibular "Around 70%", parotid "25%", sublingual "About 5%" (Wikipedia, Salivary gland; last resort) */
  SHARE: { submandibular: 70, parotid: 25, sublingual: 5 },
  /** the slice: its thickness, µm. Drawn */
  SLICE_DRAWN: 50,
};

type P2 = [number, number];
/** where things are, µm, in the plane of the slice */
const SEROUS: P2[] = [[-215, 70], [-225, -40], [-145, 110], [-170, -110]], MUCOUS: P2[] = [[-120, -55], [-135, 35]];
const JUNCTION = V(-70, 0, 0), STRIATED_END = V(90, 8, 0), EXCRETORY_END = V(240, 20, 0);
const striatedPath = () => [JUNCTION.clone(), V(-20, -6, 0), V(30, 10, 0), STRIATED_END.clone()];
const excretoryPath = () => [STRIATED_END.clone(), V(140, 12, 0), V(190, 22, 0), EXCRETORY_END.clone()];
/** the path of an intercalated duct from an acinus to the striated duct */
/** a tube cut lengthwise: only its back half (the triangles behind the plane of its path), so that what flows in it shows */
const halfTube = (pts: THREE.Vector3[], r: number, radial = 16, per = 6): THREE.BufferGeometry => {
  const g = tube(pts, r, radial, per).toNonIndexed(), p = g.attributes.position, keep: number[] = [];
  for (let i = 0; i < p.count; i += 3) if (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2) <= 0.5) for (let j = 0; j < 3; j++) keep.push(p.getX(i + j), p.getY(i + j), p.getZ(i + j));
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((keep.length / 3) * 2).fill(0), 2)); out.computeVertexNormals();
  return out;
};
const icPath = (c: P2, r: number) => { const d = V(JUNCTION.x - c[0], JUNCTION.y - c[1], 0).normalize(); return [V(c[0], c[1], 0).addScaledVector(d, r * 0.55), V((c[0] + JUNCTION.x) / 2, (c[1] + JUNCTION.y) / 2 + 6, 0), JUNCTION.clone()]; };

function salivary() {
  const { U } = L, rand = rng(7311), H = L.SLICE_DRAWN / 2;
  const serous: THREE.BufferGeometry[] = [], gran: THREE.BufferGeometry[] = [], mucous: THREE.BufferGeometry[] = [], demi: THREE.BufferGeometry[] = [], myo: THREE.BufferGeometry[] = [];
  /** a ball of wedge-shaped cells round a small lumen: each cell a blob along its radius, its nucleus toward the base */
  const acinus = (c: P2, R: number, n: number, into: THREE.BufferGeometry[], wedge: number, granules: boolean, only?: (d: THREE.Vector3) => boolean) => {
    const centre = V(c[0], c[1], 0);
    for (let k = 0; k < n; k++) {
      const d = fib(n, k); if (only && !only(d)) continue;
      const mid = centre.clone().addScaledVector(d, R * 0.58), g = blob(wedge, R * 0.3, wedge, 0, 0, 0, 10);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)).translate(mid.x, mid.y, mid.z);
      into.push(g);
      into.push(blob(2.6, 2.6, 2.6, centre.x + d.x * R * 0.75, centre.y + d.y * R * 0.75, centre.z + d.z * R * 0.75, 8));   // the nucleus, at the base
      if (granules) for (let j = 0; j < 5; j++) { const p = centre.clone().addScaledVector(d, R * (0.25 + 0.18 * rand())).add(V((rand() - 0.5) * 4, (rand() - 0.5) * 4, (rand() - 0.5) * 4)); gran.push(blob(L.GRANULE_DRAWN, L.GRANULE_DRAWN, L.GRANULE_DRAWN, p.x, p.y, p.z, 6)); }
    }
    // the myoepithelial cells: thin bands hugging the outside of the acinus
    for (let k = 0; k < 3; k++) myo.push(new THREE.TorusGeometry(R * 0.5 + 1.2, 0.9, 4, 28, Math.PI * 1.2).rotateX(k * 1.05).rotateY(k * 0.9 + 0.4).translate(c[0], c[1], 0));
  };
  for (const c of SEROUS) acinus(c, L.SEROUS_ACINUS_DRAWN, 16, serous, 6.4, true);
  for (const c of MUCOUS) {
    acinus(c, L.MUCOUS_ACINUS_DRAWN, 18, mucous, 7.6, false);
    // the demilune: a cap of serous cells on the far side of the mucous acinus (away from its duct)
    const away = V(c[0] - JUNCTION.x, c[1] - JUNCTION.y, 0).normalize();
    acinus([c[0] + away.x * L.MUCOUS_ACINUS_DRAWN * 0.48, c[1] + away.y * L.MUCOUS_ACINUS_DRAWN * 0.48], L.SEROUS_ACINUS_DRAWN * 0.62, 14, demi, 4.8, true, (d) => d.dot(away) > 0.05);
  }
  // the ducts: intercalated (thin, flat cuboidal), striated (columnar cells with basal striations), excretory (wider, in the septum)
  const inter = merge([...SEROUS.map((c) => halfTube(icPath(c, L.SEROUS_ACINUS_DRAWN), L.INTERCALATED_DRAWN / 2, 10, 4)), ...MUCOUS.map((c) => halfTube(icPath(c, L.MUCOUS_ACINUS_DRAWN), L.INTERCALATED_DRAWN / 2, 10, 4))]);
  const sr = L.STRIATED_DRAWN / 2, striated = halfTube(striatedPath(), sr, 24, 6);   // cut lengthwise: the back half
  const stripes: THREE.BufferGeometry[] = [], sc = new THREE.CatmullRomCurve3(striatedPath());
  for (let i = 2; i < 30; i++) {                                         // the basal striations: folds of membrane packed with mitochondria
    const u = i / 31, p = sc.getPointAt(u), tg = sc.getTangentAt(u);
    for (let a = 0; a < 10; a++) {
      const ang = Math.PI + (a / 9) * Math.PI, n = V(0, Math.cos(ang), Math.sin(ang)); n.sub(tg.clone().multiplyScalar(n.dot(tg))).normalize();   // on the back half only
      stripes.push(stick(p.clone().addScaledVector(n, sr * 0.55), p.clone().addScaledVector(n, sr + 0.4), 0.45, 4));
    }
  }
  const excretory = halfTube(excretoryPath(), L.EXCRETORY_DRAWN / 2, 26, 6);
  const septum = box(120, -80, -H - 40, 270, 110, -L.EXCRETORY_DRAWN / 2 - 2);   // behind the duct, which is cut lengthwise
  // capillaries along the striated duct (it is richly supplied), and an autonomic nerve fibre with its swellings among the acini
  const caps = merge([tube([V(-80, 28, 10), V(-20, 26, 14), V(40, 36, 12), V(100, 34, 8)], L.CAP / 2, 8, 4), tube([V(-60, -30, -8), V(0, -32, -12), V(60, -22, -10), V(110, -18, -6)], L.CAP / 2, 8, 4)]);
  const nervePts = [V(-260, -150, 6), V(-200, -80, 8), V(-180, 10, 12), V(-190, 100, 10), V(-150, 150, 6)];
  const beads = new THREE.CatmullRomCurve3(nervePts).getSpacedPoints(14).map((p) => blob(2.2, 2.2, 2.2, p.x, p.y, p.z, 6));
  const nerve = merge([tube(nervePts, 1, 6, 5), ...beads]);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = H) => new THREE.Vector3(x * U, y * U + lift, z * U);
  const parts: MicroPart[] = [
    { id: 'micro-sa-ser', name: 'Serous acinar cells', kind: `pyramidal, round basal nuclei · acinus drawn ${L.SEROUS_ACINUS_DRAWN} µm`, cls: 'organ', color: [0.55, 0.28, 0.4], geometry: fin(merge(serous)), label: at(SEROUS[0][0], SEROUS[0][1] + 20),
      clue: 'Wedge-shaped cells clustered round a tiny lumen, dark-staining, with round nuclei at their base: they make a watery, enzyme-rich secretion; the whole parotid is made of them.',
      description: `Serous acini: wedge-shaped (pyramidal) cells round a small lumen, with round nuclei toward the base, basophilic rough ER below them and zymogen granules at the apex. They make a watery, plasma-like fluid rich in protein: salivary amylase (which begins starch digestion), with lysozyme, lactoferrin and other proteins. The parotid is purely serous; so is the lacrimal gland, and the pancreas's acini are serous too. The fluid comes first: acetylcholine on muscarinic (M3) receptors raises calcium, opening chloride channels on the luminal side; sodium follows between the cells and water through aquaporin-5, making a primary saliva that is isotonic, like plasma.` },
    { id: 'micro-sa-gran', name: 'Zymogen granules', kind: `secretory granules at the apex · drawn ${L.GRANULE_DRAWN} µm`, cls: 'organ', color: [0.66, 0.4, 0.2], geometry: fin(merge(gran)), label: at(SEROUS[1][0], SEROUS[1][1]),
      clue: 'Packets of an enzyme stored at the top of the gland cells, released by fusing with the membrane when a meal is near; the enzyme starts breaking down starch.',
      description: 'Membrane-bound granules of stored protein (mostly salivary amylase), made on the rough ER, packed in the Golgi and stored at the apex of the serous cell. On a signal (sympathetic beta-adrenergic stimulation by cyclic AMP especially, and parasympathetic) they fuse with the luminal membrane and empty their contents: exocytosis, regulated secretion. Their number and size are drawn.' },
    { id: 'micro-sa-muc', name: 'Mucous acinar cells', kind: `pale, flattened basal nuclei · acinus drawn ${L.MUCOUS_ACINUS_DRAWN} µm`, cls: 'organ', color: [0.6, 0.62, 0.66], geometry: fin(merge(mucous)), label: at(MUCOUS[0][0] + 10, MUCOUS[0][1] - 24),
      clue: 'Pale, foamy-looking gland cells with flattened nuclei pressed against their base, round a wider lumen: they make the thick, slippery part of saliva.',
      description: 'Mucous cells: larger, pale and foamy in a stained section because their mucin droplets wash out, with flattened nuclei pressed to the base, round a wider lumen. Mucins, heavily glycosylated proteins, make saliva viscous and slippery: they lubricate food into a bolus for swallowing and coat the mouth. The sublingual gland is mostly mucous; the submandibular is mixed (mostly serous); the bulbourethral glands and the greater vestibular glands make a similar mucoid fluid.' },
    { id: 'micro-sa-demi', name: 'Serous demilunes', kind: 'serous cells capping a mucous acinus', cls: 'organ', color: [0.5, 0.25, 0.38], geometry: fin(merge(demi)), label: at(MUCOUS[0][0] - 40, MUCOUS[0][1] - 20),
      clue: 'A crescent of dark, enzyme-making cells sitting like a cap on the end of a pale, mucus-making cluster, in the mixed glands.',
      description: 'A half-moon cap of serous cells on the end of a mucous acinus, typical of the mixed glands (the submandibular and sublingual). Their secretion reaches the lumen through small channels between the mucous cells; they make much of the lysozyme of these glands. The cap is partly an artefact of ordinary fixation: in rapidly frozen tissue the serous cells line the lumen beside the mucous cells.' },
    { id: 'micro-sa-myo', name: 'Myoepithelial cells', kind: 'contractile cells round the acini', cls: 'muscle', color: [0.62, 0.24, 0.2], geometry: fin(merge(myo)), label: at(SEROUS[2][0] + L.SEROUS_ACINUS_DRAWN / 2, SEROUS[2][1]),
      clue: 'Flat, branching cells with the contractile machinery of muscle, lying between the gland cells and their basement membrane; they squeeze the secretion out.',
      description: 'Star-shaped (basket) cells that lie inside the basement membrane of the acini and intercalated ducts, wrapping them with branching processes. They are epithelial in origin but full of actin and myosin, like smooth muscle; on autonomic stimulation they contract, squeezing the secretion into the ducts and bracing the acini against back-pressure. The lacrimal gland has well-developed ones too.' },
    { id: 'micro-sa-ic', name: 'Intercalated ducts', kind: `flat cuboidal cells · drawn ${L.INTERCALATED_DRAWN} µm`, cls: 'organ', color: [0.62, 0.5, 0.34], geometry: fin(inter), open: true, label: at(-100, 70),
      clue: 'The first, narrowest channels leaving the clusters of gland cells, lined by low cuboidal cells.',
      description: 'The first ducts, small and lined by low (flat) cuboidal cells, which drain each acinus; myoepithelial cells reach along them. They carry the primary saliva, still isotonic, on to the striated ducts.' },
    { id: 'micro-sa-str', name: 'Striated duct', kind: `columnar cells with basal striations · drawn ${L.STRIATED_DRAWN} µm`, cls: 'organ', color: [0.6, 0.36, 0.3], geometry: fin(merge([striated, ...stripes.map((g) => g.toNonIndexed())])), open: true, label: at(10, sr + 4),
      clue: 'The ducts that change the saliva on its way out: their tall cells, striped at the base by folded membrane full of mitochondria, take back salt and add potassium and bicarbonate, without letting water follow.',
      description: 'Ducts lined by tall columnar cells whose basal membrane is folded deeply, with mitochondria packed in the folds: the stripes (striations), as in the kidney\'s proximal tubule, for the same reason: active transport. Their Na+/K+-ATPase on the basal side drives sodium out of the lumen (through ENaC) and chloride follows (through CFTR); potassium is secreted into the lumen and bicarbonate too (by Cl−/HCO3− exchange and CFTR). Their membranes have few aquaporins, so water cannot follow the salt: the saliva leaves hypotonic, low in Na+ and Cl−, rich in K+ and HCO3−, a buffer for the mouth. Rich capillaries lie along them. They are found within the lobules (intralobular).' },
    { id: 'micro-sa-exc', name: 'Excretory duct', kind: `in the connective tissue between lobules · drawn ${L.EXCRETORY_DRAWN} µm`, cls: 'organ', color: [0.55, 0.45, 0.36], geometry: fin(excretory), open: true, label: at(200, 50),
      clue: 'The larger channels in the fibrous partitions between the lobules, joining into the main one that carries saliva into the mouth.',
      description: 'Interlobular and then main excretory ducts, in the connective tissue septa. The main ducts open into the mouth: the parotid duct (Stensen\'s) opposite the upper second molar; the submandibular duct (Wharton\'s) under the tongue beside the frenulum, where stones (sialolithiasis) are commonest; the sublingual by many small ducts.' },
    { id: 'micro-sa-sep', name: 'Connective tissue septum', kind: 'between the lobules', cls: 'fascia', color: [0.4, 0.33, 0.28], geometry: fin(septum), label: at(250, -70),
      description: 'The connective tissue dividing the gland into lobules, carrying the excretory ducts, the larger vessels and the nerves. A capsule of it surrounds the whole gland.' },
    { id: 'micro-sa-cap', name: 'Capillaries', kind: `${L.CAP} µm`, cls: 'artery', color: [0.62, 0.15, 0.14], geometry: fin(caps), label: at(40, 36),
      clue: 'Small blood vessels around the gland cells and its ducts: the source of the water of saliva and the sink for the salt the ducts take back.',
      description: 'Capillaries round the acini and along the striated ducts. Saliva\'s water comes from the plasma through them, and the sodium taken back by the ducts returns to them.' },
    { id: 'micro-sa-nerve', name: 'Autonomic nerve fibres', kind: 'with swellings (varicosities) that release transmitter', cls: 'nerve', color: [0.66, 0.6, 0.22], geometry: fin(nerve), label: at(nervePts[2].x, nervePts[2].y),
      clue: 'Fine fibres among the gland cells, beaded with swellings that release transmitter: one kind brings a copious watery flow, the other a scant, protein-rich one.',
      description: 'Postganglionic autonomic fibres, beaded with varicosities that release transmitter onto the acini, myoepithelial cells and vessels. Parasympathetic (the main drive): from the salivatory nuclei of the brainstem through the facial nerve (VII; submandibular ganglion, for the submandibular and sublingual) and the glossopharyngeal (IX; otic ganglion, for the parotid); acetylcholine on M3 receptors brings a large volume of watery saliva. Many drugs, anticholinergics among them, dry the mouth: drugs are the commonest cause of xerostomia. Sympathetic (from the superior cervical ganglion; noradrenaline): a small volume rich in protein and mucin, the dry, sticky mouth of fear. Both increase secretion; they differ in what it is.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, but the sizes of the acini, cells, granules and ducts are drawn (no human measurement was found in the sources opened), and the ducts are much shorter than in life. A slice ${L.SLICE_DRAWN} µm thick through part of a lobule of a mixed gland, the submandibular.`,
    `The three major glands differ in their acini: the parotid is purely serous, the submandibular mixed (mostly serous, with mucous acini and demilunes), the sublingual mostly mucous. The submandibular glands make about ${L.SHARE.submandibular} % of the saliva in the mouth, the parotids ${L.SHARE.parotid} %, the sublingual about ${L.SHARE.sublingual} % (roughly, unstimulated); minor glands in the lips, cheeks, palate and tongue add a small share besides. The lacrimal gland is built like the parotid: serous acini with myoepithelial cells; but it has no striated ducts, and its parasympathetic supply is the facial nerve through the pterygopalatine ganglion (not the submandibular or otic).`,
    'Simplified: the acini are drawn as balls of cells, not branching tubes; the striations are drawn as rods; only two capillaries and one nerve fibre are drawn.',
  ];
  return { parts, facts };
}

/** One bout of secretion. A diagram: the order is right; the timing is not to scale. */
const FLOW = {
  /** the seconds it plays in. Chosen */
  SHOWN: 30,
  /** where each step begins (share of the sequence). Chosen */
  NERVE_AT: 0.1, FLUID_AT: 0.2, GRANULE_AT: 0.36, SQUEEZE_AT: 0.48, DUCT_AT: 0.6, SYMP_AT: 0.8,
};
function secreting(): Motion {
  const F = FLOW;
  const sal: Vec3[][] = [...SEROUS.map((c) => icPath(c, L.SEROUS_ACINUS_DRAWN)), ...MUCOUS.map((c) => icPath(c, L.MUCOUS_ACINUS_DRAWN))].map((p) => [...p, ...striatedPath().slice(1), ...excretoryPath().slice(1)].map((v) => [v.x, v.y, v.z] as Vec3));
  const sc = new THREE.CatmullRomCurve3(striatedPath()), sr = L.STRIATED_DRAWN / 2;
  // ions across the striated duct wall: sodium out of the lumen toward the capillaries, potassium and bicarbonate in
  const naOut: Vec3[][] = [], kIn: Vec3[][] = [];
  for (let i = 0; i < 6; i++) {
    const p = sc.getPointAt(0.15 + i * 0.13), up = i % 2 ? 1 : -1;
    naOut.push([[p.x, p.y, 0], [p.x + 2, p.y + up * sr * 0.6, 2], [p.x + 4, p.y + up * (sr + 12), 6]]);
    kIn.push([[p.x + 8, p.y - up * (sr + 12), -4], [p.x + 9, p.y - up * sr * 0.6, -2], [p.x + 10, p.y, 0]]);
  }
  const nerve: Vec3[][] = [[[-260, -150, 6], [-200, -80, 8], [-180, 10, 12], [-190, 100, 10], [-150, 150, 6]]];
  const hot: Vec3 = [1, 0.55, 0.2], blue: Vec3 = [0.45, 0.65, 1];
  const keyed = (part: string, at: number, until: number, c: Vec3, glow = 0): Track => ({ kind: 'keys', part, glow, keys: [{ at: 0, color: c, tint: 0 }, { at, tint: 0 }, { at: at + 0.03, tint: 0.8 }, { at: until, tint: 0.8 }, { at: until + 0.04, tint: 0 }] });
  return {
    kind: 'schematic', seconds: 10, shown: F.SHOWN, loop: true, uneven: true, span: 'One bout of secretion',
    scale: 'Not to time: the steps are shown in their order, each given about the same time; in life the nerve signal, the fluid and the release of granules follow one another within the same few seconds, and the change in the ducts as the saliva flows.',
    units: { per: L.U, origin: [0, 1.2, 0] },
    note: 'A diagram of a salivary gland at work: a parasympathetic signal; the acinar cells make an isotonic, plasma-like primary saliva and release their zymogen granules; the myoepithelial cells squeeze; the striated duct takes back Na+ and Cl− and adds K+ and HCO3−, without water, so the saliva leaving is hypotonic (OpenStax 23.3; Porcheri and Mitsiadis 2019; Abd El-Aziz et al. 2026). The dots are markers, far larger than ions or molecules; their numbers and speeds are drawn.',
    phases: [
      { at: 0, name: 'At rest', look: ['Serous acinar cells'],
        text: `A slow flow keeps the mouth moist even in sleep: ${L.DAILY_L[0]} to ${L.DAILY_L[1]} litres a day in all, ${L.WATER_PCT} % water, pH ${L.PH[0]} to ${L.PH[1]}. Serous acini (dark, granular) and mucous acini (pale) drain through intercalated, striated and excretory ducts in turn.` },
      { at: F.NERVE_AT, name: 'A parasympathetic signal', look: ['Autonomic nerve fibres'],
        text: 'Taste, smell, sight or thought of food reach the salivatory nuclei of the brainstem, which fire parasympathetic fibres in the facial (VII) and glossopharyngeal (IX) nerves. Their acetylcholine acts on muscarinic M3 receptors of the acinar cells.' },
      { at: F.FLUID_AT, name: 'Primary saliva: isotonic', look: ['Intercalated ducts'],
        text: 'The rise in calcium inside the acinar cells opens chloride channels on their luminal side; sodium follows between the cells and water through aquaporin-5. The primary saliva in the acinus is isotonic, like plasma in its sodium, chloride and potassium.' },
      { at: F.GRANULE_AT, name: 'Zymogen granules released', look: ['Zymogen granules'],
        text: 'The serous cells empty their zymogen granules into the lumen by exocytosis: salivary amylase (starch to maltose), lysozyme and other proteins; the mucous cells release mucin, which makes saliva slippery. Sympathetic stimulation, through cyclic AMP, drives this protein release most strongly.' },
      { at: F.SQUEEZE_AT, name: 'Myoepithelial cells squeeze', look: ['Myoepithelial cells'],
        text: 'The myoepithelial cells round the acini and intercalated ducts contract (shown by their colour, not by a change of shape), pressing the secretion on into the ducts.' },
      { at: F.DUCT_AT, name: 'The striated duct makes it hypotonic', look: ['Striated duct'],
        text: 'In the striated (and excretory) ducts, Na+ and Cl− are taken back and K+ and HCO3− secreted, driven by the Na+/K+-ATPase in the basal folds, which are packed with mitochondria. The duct lets little water through, so salt leaves without water: the saliva becomes hypotonic.' },
      { at: F.SYMP_AT, name: 'Sympathetic: scant and thick', look: ['Autonomic nerve fibres', 'Mucous acinar cells'],
        text: 'Sympathetic stimulation (noradrenaline) gives a small volume of saliva rich in protein and mucin: the dry, sticky mouth of fear or stress. A dry mouth (xerostomia) comes most often from drugs (over 400 kinds), and from radiation to the head and neck, Sjögren syndrome and age; mumps swells the parotids.' },
    ],
    tracks: [
      { kind: 'flow', name: 'Nerve impulses (markers)', paths: nerve, count: 6, radius: 4, colors: [[1, 0.9, 0.3]], emit: [F.NERVE_AT, F.NERVE_AT + 0.06], life: 0.06, brightness: 1.6 },
      { kind: 'flow', name: 'Saliva: isotonic (blue), turning hypotonic (pale) in the striated duct (markers)', paths: sal, count: 240, radius: 2.2, colors: [[0.35, 0.55, 1], [0.35, 0.55, 1], [0.8, 0.9, 1]], spread: 2, emit: [F.FLUID_AT, 0.98], life: 0.2 },
      { kind: 'flow', name: 'Na+ and Cl− taken back (markers)', paths: naOut, count: 80, radius: 2, colors: [[1, 0.85, 0.2]], emit: [F.DUCT_AT, 0.98], life: 0.06 },
      { kind: 'flow', name: 'K+ and HCO3− secreted (markers)', paths: kIn, count: 80, radius: 2, colors: [[0.75, 0.4, 1]], emit: [F.DUCT_AT + 0.02, 0.98], life: 0.06 },
      keyed('Zymogen granules', F.GRANULE_AT, F.SQUEEZE_AT, hot, 0.6),
      keyed('Myoepithelial cells', F.SQUEEZE_AT, F.DUCT_AT, [1, 0.35, 0.25], 0.5),
      keyed('Striated duct', F.DUCT_AT, F.SYMP_AT - 0.02, [0.9, 0.7, 0.3], 0.2),
      keyed('Mucous acinar cells', F.SYMP_AT, 0.95, blue, 0.2),
    ],
  };
}

export const scene: MicroScene = {
  key: 'salivary', title: 'Salivary gland: acini and ducts', view: [0.1, 0.1, 1], study: ['digestive'], build: salivary, motion: secreting(),
  names: ["Serous acinar cells", "Zymogen granules", "Mucous acinar cells", "Serous demilunes", "Myoepithelial cells", "Intercalated ducts", "Striated duct", "Excretory duct", "Connective tissue septum", "Capillaries", "Autonomic nerve fibres"],
  of: (o) => /^(parotid|accessory parotid|submandibular|sublingual) gland$|^(parotid|submandibular) duct$|^lacrimal gland$|^bulbourethral gland$|^greater vestibular gland$/i.test(o.name),
  blurb: 'A piece of a mixed salivary gland: serous acini full of zymogen granules, pale mucous acini with serous demilunes, myoepithelial cells, and the intercalated, striated and excretory ducts. Its motion follows one bout of secretion: an isotonic primary saliva, then made hypotonic in the striated duct (Na+ and Cl− back, K+ and HCO3− out).',
};
