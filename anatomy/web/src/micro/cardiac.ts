import * as THREE from 'three';
import { along, rod, blob, rng, merge, V, tube, run, coil as coilIn, sample, type MicroPart, type MicroScene, type Key, type Motion, type Track, type Vec3 } from './kit.ts';
import { ordBeat, ORD_FAST_STEP, ORD_PACED_75, ORD_PACED_75_EPI, type OrdCurrents, type OrdSample } from './ord.ts';

/**
 * Cardiac muscle. Everything below is in micrometres and is then enlarged by one factor, so the parts keep their
 * true proportions to each other. "measured": checked against the source named; "reference": the usual value of
 * histology texts, not checked against a paper in this pass.
 */
const C = {
  /** metres of the scene per micrometre: 4000 times life size */
  U: 0.004,
  /** sarcomere, Z line to Z line. measured: 2.0-2.3 um in human ventricular cells (PMC2833295) */
  SL: 2.0,
  /** half-width and half-thickness of a cell. measured: human ventricular cells are about 20 um wide (21 +- 2, PMC2833295); "120 x 20 x 10 um" in a review (PMC4295200) */
  A: 10, B: 6.5,
  /** cell length. measured: 141-148 um in healthy human ventricle, commonly given as 100-150 */
  LEN: [100, 150] as [number, number],
  /** myofibril diameter. measured: myofibrils 1-2 um in diameter (vertebrate striated muscle, skeletal or cardiac) (Al-Khayat 2013, Glob Cardiol Sci Pract (PMC3963759); https://pmc.ncbi.nlm.nih.gov/articles/PMC3963759/) */
  FIBRIL: 1.2,
  /** mitochondrion: width and length. measured: 0.5-1 um by 1-2 um, in rows between the myofibrils (PMC4295200) */
  MITO: [1.0, 1.9] as [number, number],
  /** T tubule diameter. measured: 317 +- 24 nm in human ventricle (PMC6251183) */
  TT: 0.32,
  /** tubule of the sarcoplasmic reticulum. measured: SR tubules about 40 nm in diameter (rat ventricle); lumen of connecting SR tubules about 30 nm (rabbit ventricle) (Kong et al. 2013, PLoS Comput Biol (PMC3585382), citing Ogata and Yamasaki 1990, Anat Rec 228:277; Brochet et al. 2005, PNAS (PMC548797); https://pmc.ncbi.nlm.nih.gov/articles/PMC3585382/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC548797/). Animal data only (rat, rabbit); no human value found */
  SR: 0.05,
  /** Z line thickness. measured: slow and cardiac muscle Z-discs ~100-140 nm wide (fast muscle ~30-50 nm) (Luther 2009, J Muscle Res Cell Motil (PMC2799012); https://pmc.ncbi.nlm.nih.gov/articles/PMC2799012/) */
  Z: 0.12,
  /** nucleus, length and width. measured: nuclei of human cardiac myocytes: average length 15-16 um, width approximately 4-5 um (Zach et al. 2016, PLoS One (PMC4978441); https://pmc.ncbi.nlm.nih.gov/articles/PMC4978441/) */
  NUCLEUS: [14, 5] as [number, number],
  /** capillary, outer diameter. measured: blood capillary diameter 6.2 +/- 1.9 (newborn), 6.2 +/- 1.6 (children), 6.5 +/- 1.5 um (adults), human atrial myocardium (Popescu et al. 2015, J Cell Mol Med (PMC4288347), Table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC4288347/). The usual-value remark about one capillary per myocyte was not checked */
  CAP: 6,
  /** gap junction plaque and desmosome, across. measured: gap junction length by TEM 0.51 +/- 0.034 um (IQR 0.26-0.63) in interplicate region, 0.21 +/- 0.022 um in plicate region; desmosomes typically 0.2-0.5 um in diameter (Moise et al. 2021, J Gen Physiol (PMC8287520), Table 1; Yeruva and Waschke 2023, J Anat (PMC9773171); https://pmc.ncbi.nlm.nih.gov/articles/PMC8287520/) */
  GAP: 0.6, DESMO: 0.36,
  /** a Purkinje fibre cell (the conducting cells under the endocardium): length and diameter. measured: human Purkinje cells
   * "length 120–200 μm, diameter 30–50 µm", with myofibrils at the periphery and T tubules "sparse/discontinuous" (Stuyvers
   * 2025, Front Physiol 16:1676701, Table 1; https://www.frontiersin.org/articles/10.3389/fphys.2025.1676701/full). Larger and
   * paler than the working cells, with fewer myofibrils and glycogen round the nucleus (Wikipedia, Purkinje fibers;
   * https://en.wikipedia.org/wiki/Purkinje_fibers). Drawn: 40 µm across (round in section) and 140 µm long, inside both */
  PURK_D: 40, PURK_LEN: 140,
  /** how many myofibrils the Purkinje cell is drawn with, at its edge (a few, against a working cell's packed ones), the glycogen dots and the gap-junction plaques on its end. Drawn */
  PURK_FIBRILS_DRAWN: 14, PURK_GLYCOGEN_DRAWN: 260, PURK_GAPS_DRAWN: 44,
  /** conduction speed, m/s. measured: Purkinje fibres about 4, the bundle of His about 2, working ventricular muscle about 0.5 (Klabunde, CV Physiology, Normal and Abnormal Electrical Conduction; https://cvphysiology.com/arrhythmias/a003); a recent review gives about 1–2.5 m/s for human Purkinje fibres (Stuyvers 2025, Table 2) */
  PURK_SPEED: 4, PURK_SPEED_REVIEW: [1, 2.5] as [number, number],
};

function cardiac() {
  const { U, SL, A, B } = C, rand = rng(7);
  const PY = 2 * A + 1.2, PZ = 2 * B + 1.0, X0 = -110, X1 = 110;          // nine fibres, 220 um of their length
  /** an elliptical section: a shape of unit radius about y, laid along x */
  const ell = (g: THREE.BufferGeometry, x: number, y: number, z: number, s = 1) => g.rotateZ(-Math.PI / 2).scale(1, A * s, B * s).translate(x, y, z);
  /** a muscle cell: rounded ends, its surface faintly ringed in step with the sarcomeres inside it (the striations) */
  const cell = (len: number, x: number, y: number, z: number, s = 1) => {
    const pts: THREE.Vector2[] = [], cap = 2.5, n = Math.max(8, Math.round(len / SL) * 2);
    for (let i = 0; i <= n; i++) {
      const t = -len / 2 + (len * i) / n, e = Math.max(0, Math.min(t + len / 2, len / 2 - t));
      const round = e < cap ? Math.sqrt(1 - (1 - e / cap) ** 2) : 1;
      pts.push(new THREE.Vector2(Math.max(1e-4, (0.8 + 0.2 * round) * (i % 2 ? 1 : 0.975)), t));
    }
    pts.unshift(new THREE.Vector2(1e-4, -len / 2)); pts.push(new THREE.Vector2(1e-4, len / 2));
    return ell(new THREE.LatheGeometry(pts, 14), x, y, z, s);
  };
  const cells: THREE.BufferGeometry[] = [], discs: THREE.BufferGeometry[] = [];
  /** a junction between two cells: stepped by one sarcomere, as the name says ("intercalated") */
  const disc = (x: number, y: number, z: number) => {
    for (const [t0, dx] of [[0, -SL / 2], [Math.PI, SL / 2]] as [number, number][]) discs.push(ell(new THREE.CylinderGeometry(1, 1, 0.4, 24, 1, false, t0, Math.PI), x + dx, y, z, 1.03));
  };
  // the opened cell: the top front fibre, from XA to XB; beyond XB the fibre is cut away and the junction lies face on
  const OY = PY, OZ = PZ, XA = -58, XB = 56, LEN = XB - XA;
  const cellAt = new THREE.Vector3(), discAt = new THREE.Vector3(XA, OY - A * 0.55, OZ + B * 0.85);
  for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const y = j * PY, z = k * PZ;
    if (j === 1 && k === 1) { cells.push(cell(XA - X0 - 0.6, (X0 + XA) / 2, y, z)); disc(XA, y, z); continue; }
    let x = X0 - rand() * 60;
    while (x < X1) {
      const end = x + C.LEN[0] + rand() * (C.LEN[1] - C.LEN[0]), a = Math.max(x, X0), b = Math.min(end, X1);
      if (b - a > 8) { cells.push(cell(b - a - 0.6, (a + b) / 2, y, z, 0.96 + rand() * 0.05)); if (j === 0 && k === 1) cellAt.set((a + b) / 2, y + A * 0.2, z + B * 0.97); }
      if (end < X1 - 8 && end > X0 + 8) { disc(end, y, z); if (j <= 0 && k === 1) discAt.set(end, y + A * 0.5, z + B * 0.9); }
      x = end;
    }
  }
  // branches: short oblique cells that tie one fibre to the next, which makes the tissue one mesh of cells
  for (const [j1, j2, k, x] of [[-1, 0, 1, 78], [0, -1, 0, 40], [0, 1, -1, -30], [-1, 0, -1, 60], [0, 1, 0, -84]] as [number, number, number, number][]) {
    const a = new THREE.Vector3(x - 13, j1 * PY, k * PZ), b = new THREE.Vector3(x + 13, j2 * PY, k * PZ);
    const g = new THREE.CylinderGeometry(4.6, 4.6, a.distanceTo(b), 12, 1);
    cells.push(g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
  }

  // ---- inside the opened cell
  // its membrane, on the far side, underneath and on top: the near side is opened
  const shell = ell(new THREE.CylinderGeometry(1, 1, LEN, 32, 16, true, Math.PI * 0.36, Math.PI * 1.14), (XA + XB) / 2, OY, OZ);
  disc(XA, OY, OZ);
  const face = ell(new THREE.CylinderGeometry(1, 1, 0.4, 32, 1), XB + 0.2, OY, OZ, 1.03);   // the junction at the cut end, face on
  // the nucleus in the middle, and a window around it: there the near half of the cell's contents is taken out too,
  // so that the nucleus, and the tubules that are left standing, are seen
  const NX = -8, NL = C.NUCLEUS[0] / 2, NR = C.NUCLEUS[1] / 2, W0 = NX - 13, W1 = NX + 13;
  // myofibrils and columns of mitochondria side by side, close-packed across the cell (one in four columns is mitochondria)
  const P = C.FIBRIL, RF = C.FIBRIL / 2, MR = C.MITO[0] / 2, sites: { y: number; z: number; mito: boolean }[] = [];
  for (let r = -8; r <= 8; r++) for (let i = -10; i <= 10; i++) {
    const y = (i + 0.5 * (r & 1)) * P, z = r * P * 0.866;
    if ((y / (A - 1.25)) ** 2 + (z / (B - 1.25)) ** 2 <= 1) sites.push({ y, z, mito: (((i + 2 * r) % 4) + 4) % 4 === 0 });
  }
  /** the stretches of a column that are there: all of it, less the window on the near side, less the nucleus */
  const spans = (y: number, z: number, pad: number) => {
    let out: [number, number][] = [[XA + 0.5, XB - 0.5]];
    const cut = (a: number, b: number) => { out = out.flatMap(([s, e]) => (b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]].filter(([p, q]) => q - p > 0.5)) as [number, number][]); };
    if (z > -0.3) cut(W0, W1);
    if (Math.hypot(y, z) < NR + pad) cut(NX - NL - 0.6, NX + NL + 0.6);
    return out;
  };
  const inSpan = (l: [number, number][], x: number, m: number) => l.some(([s, e]) => x - m >= s && x + m <= e);
  const zAt: number[] = [];
  for (let x = XA + SL / 2; x < XB - 0.3; x += SL) zAt.push(x);
  const fibrils: THREE.BufferGeometry[] = [], zlines: THREE.BufferGeometry[] = [], mito: THREE.BufferGeometry[] = [];
  const pill = along(new THREE.CapsuleGeometry(MR, C.MITO[1] - 2 * MR, 1, 5), 0, 0, 0), ring = rod(RF + 0.04, C.Z, 0, 0, 0, 8, true);
  let nFib = 0, nMito = 0;
  for (const s of sites) {
    const l = spans(s.y, s.z, s.mito ? MR : RF);
    if (s.mito) { nMito++; for (const x of zAt) if (inSpan(l, x + SL / 2, C.MITO[1] / 2)) mito.push(pill.clone().translate(x + SL / 2, OY + s.y, OZ + s.z)); continue; }
    nFib++;
    for (const [a, b] of l) fibrils.push(rod(RF, b - a, (a + b) / 2, OY + s.y, OZ + s.z, 8));
    for (const x of zAt) if (inSpan(l, x, C.Z)) zlines.push(ring.clone().translate(x, OY + s.y, OZ + s.z));
  }
  // mitochondria under the membrane, a ring of columns (those of the opened side went with the membrane), and at the poles of the nucleus
  let nSub = 0;
  for (let t = 0; t < Math.PI * 2 - 0.01; t += (Math.PI * 2) / 46) {
    const y = Math.cos(t) * (A - 0.62), z = Math.sin(t) * (B - 0.62);
    nSub++;
    if (z > -0.3 * B && y < A * 0.8) continue;
    for (const x of zAt) if (x + SL < XB) mito.push(pill.clone().translate(x + SL / 2, OY + y, OZ + z));
  }
  for (const side of [-1, 1]) for (let k = 0; k < 5; k++) { const t = k * 1.26; mito.push(pill.clone().translate(NX + side * (NL + 1.6), OY + Math.cos(t) * 1.1, OZ - 1.0 + Math.sin(t) * 0.9)); }
  const nucleus = blob(NL, NR, NR, NX, OY, OZ);
  // T tubules: at every Z line the membrane runs into the cell, here from above, from below and from behind. In the
  // window those from above and below are left standing in front of the cut
  const tt: THREE.BufferGeometry[] = [], straight = (a: THREE.Vector3, b: THREE.Vector3, r: number, seg: number) => {
    const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), seg, 1, true);
    return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  const ttAt = new THREE.Vector3();
  for (const x of zAt) {
    const deep = Math.abs(x - NX) < NL + 0.6 ? 0.45 : 0.3;
    tt.push(straight(new THREE.Vector3(x, OY + A * 0.99, OZ + 0.35), new THREE.Vector3(x, OY + A * deep, OZ + 0.35), C.TT / 2, 6));
    tt.push(straight(new THREE.Vector3(x, OY - A * 0.99, OZ + 0.35), new THREE.Vector3(x, OY - A * deep, OZ + 0.35), C.TT / 2, 6));
    tt.push(straight(new THREE.Vector3(x, OY, OZ - B * 0.99), new THREE.Vector3(x, OY, OZ - B * (deep + 0.15)), C.TT / 2, 6));
    if (x > NX + 3 && !ttAt.lengthSq()) ttAt.set(x, OY + A * 0.72, OZ + 0.35 + C.TT / 2);
  }
  // sarcoplasmic reticulum: a sleeve of fine tubes around each fibril, widened into a ring beside each Z line. Every
  // fibril has one; it is drawn on those at the face of the window, where it can be seen
  const sr: THREE.BufferGeometry[] = [], RS = RF + 0.07, srAt = new THREE.Vector3();
  const loop = new THREE.TorusGeometry(RS, C.SR * 0.8, 4, 12).rotateY(Math.PI / 2);
  for (const s of sites) {
    if (s.mito || s.z > -0.3 || s.z < -0.3 - P * 0.95) continue;
    for (const x of zAt) {
      if (x < W0 || x + SL > W1) continue;
      for (const dx of [0.2, SL - 0.2]) sr.push(loop.clone().translate(x + dx, OY + s.y, OZ + s.z));
      for (let k = 0; k < 6; k++) { const t = k * Math.PI / 3 + 0.3; sr.push(rod(C.SR / 2, SL - 0.4, x + SL / 2, OY + s.y + Math.cos(t) * RS, OZ + s.z + Math.sin(t) * RS, 4, true)); }
      if (Math.abs(s.y - 3.6) < P * 0.6 && x > NX + NL && !srAt.lengthSq()) srAt.set(x + SL / 2, OY + s.y, OZ + s.z + RS);
    }
  }
  // on the face of the junction: gap junctions and desmosomes
  const gaps: THREE.BufferGeometry[] = [], desmo: THREE.BufferGeometry[] = [], gapAt = new THREE.Vector3(), desmoAt = new THREE.Vector3();
  for (let k = 0; k < 30; k++) {
    const t = rand() * Math.PI * 2, r = 0.15 + 0.72 * Math.sqrt(rand()), y = OY + Math.cos(t) * r * A, z = OZ + Math.sin(t) * r * B, g = k % 2 === 0;
    (g ? gaps : desmo).push(rod((g ? C.GAP : C.DESMO) / 2, 0.08, XB + 0.44, y, z, 10));
    if (g && z > OZ && !gapAt.lengthSq()) gapAt.set(XB + 0.5, y, z);
    if (!g && z > OZ && !desmoAt.lengthSq()) desmoAt.set(XB + 0.5, y, z);
  }
  // capillaries in the gaps between the fibres: four inside the bundle, four along its sides
  const caps: THREE.BufferGeometry[] = [];
  ([[0.5, 0.5, 0], [-0.5, 0.5, 1.7], [0.5, -0.5, 3.1], [-0.5, -0.5, 4.4], [-1.5, 0.5, 0.9], [1.5, -0.5, 2.2], [0.5, -1.5, 5.1], [-0.5, 1.5, 3.7]] as [number, number, number][]).forEach(([j, k, ph]) => {
    const pts: THREE.Vector3[] = [];
    for (let x = X0; x <= X1 + 1e-6; x += 22) pts.push(new THREE.Vector3(x, j * PY + Math.sin(x / 31 + ph) * 0.7, k * PZ + Math.cos(x / 27 + ph) * 0.5));
    caps.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, C.CAP / 2, 10));
  });
  // ---- a Purkinje fibre cell, opened as the working cell is, under the bundle (where, in the heart, the conducting network
  // runs just under the endocardium), and the next Purkinje cell joined to its end: large and pale, a few myofibrils at
  // its edge, glycogen round its nucleus, many gap junctions on its end
  const RP = C.PURK_D / 2, PYc = -PY - A - 2 - RP, PX0 = -78, PX1 = PX0 + C.PURK_LEN;
  const purkLathe = (len: number, phi0: number, phiLen: number) => {
    const pts: THREE.Vector2[] = [], cap = 6;
    for (let i = 0; i <= 24; i++) { const t = -len / 2 + (len * i) / 24, e = Math.max(0, Math.min(t + len / 2, len / 2 - t)); pts.push(new THREE.Vector2(Math.max(1e-4, RP * (e < cap ? Math.sqrt(1 - (1 - e / cap) ** 2) : 1)), t)); }
    return new THREE.LatheGeometry(pts, 28, phi0, phiLen).rotateZ(-Math.PI / 2);
  };
  const purk = merge([purkLathe(C.PURK_LEN, Math.PI * 0.36, Math.PI * 1.14).translate((PX0 + PX1) / 2, PYc, 0), purkLathe(X1 - PX1 - 0.8, 0, Math.PI * 2).translate((PX1 + 0.8 + X1) / 2, PYc, 0)]);
  const purkFace = new THREE.CylinderGeometry(RP * 0.99, RP * 0.99, 0.4, 32, 1).rotateZ(Math.PI / 2).translate(PX1 + 0.4, PYc, 0);
  const pNX = (PX0 + PX1) / 2 - 10;
  for (let i = 0; i < C.PURK_FIBRILS_DRAWN; i++) {
    const t = Math.PI * (0.62 + (0.86 * i) / (C.PURK_FIBRILS_DRAWN - 1)), r = RP - 1.6 - (i % 3) * 0.9;   // (the back half: the front is opened)
    fibrils.push(rod(RF, C.PURK_LEN - 16, (PX0 + PX1) / 2, PYc + Math.sin(t) * r, Math.cos(t) * r, 8));
  }
  const purkNucleus = blob(C.NUCLEUS[0] / 2 * 0.9, C.NUCLEUS[1] / 2 * 1.3, C.NUCLEUS[1] / 2 * 1.3, pNX, PYc, -2);
  const glyco: THREE.BufferGeometry[] = [], gl0 = new THREE.SphereGeometry(0.8, 5, 3);
  for (let i = 0; i < C.PURK_GLYCOGEN_DRAWN; i++) {
    // gathered round the nucleus, thinning outwards; only in the back half, behind the opening
    const u = rand(), x = pNX + (rand() - 0.5) * 2 * (14 + 40 * u), t = Math.PI * (0.55 + rand() * 0.95), r = (0.25 + 0.6 * Math.sqrt(rand())) * RP;
    const y = PYc + Math.sin(t) * r, z = Math.cos(t) * r;
    if (Math.hypot((x - pNX) / (C.NUCLEUS[0] / 2 + 1), (y - PYc) / (C.NUCLEUS[1] + 1), (z + 2) / (C.NUCLEUS[1] + 1)) < 1 || x < PX0 + 4 || x > PX1 - 2) continue;
    glyco.push(gl0.clone().translate(x, y, z));
  }
  const glycoAt = new THREE.Vector3(pNX + 18, PYc + RP * 0.35, RP * 0.25);
  for (let k = 0; k < C.PURK_GAPS_DRAWN; k++) {
    const t = rand() * Math.PI * 2, r = 0.12 + 0.8 * Math.sqrt(rand());
    gaps.push(rod(C.GAP / 2, 0.08, PX1 - 0.1, PYc + Math.cos(t) * r * RP, Math.sin(t) * r * RP, 10));
  }

  // the membrane's label goes to the rim of the opening, where it is seen edge on
  const rim = new THREE.Vector3(), q = new THREE.Vector3(), sp = shell.attributes.position;
  for (let i = 0, best = -Infinity; i < sp.count; i++) { q.fromBufferAttribute(sp, i); const v = q.y + q.z * 0.6 - Math.abs(q.x - (XA + 22)) * 0.05; if (v > best) { best = v; rim.copy(q); } }
  const front = sites.filter((s) => !s.mito).sort((a, b) => b.z - a.z || b.y - a.y)[0], side = sites.filter((s) => s.mito).sort((a, b) => b.z + b.y * 0.2 - a.z - a.y * 0.2)[0];

  // one enlargement for everything, and up to the height the body's organs are looked at
  const fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, 1, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + 1, v.z * U);
  const cross = Math.PI * A * B, pillVol = Math.PI * MR * MR * (C.MITO[1] - 2 * MR) + (4 / 3) * Math.PI * MR ** 3;
  const fibPct = Math.round((nFib * Math.PI * RF * RF) / cross * 100), mitoPct = Math.round(((nMito + nSub) * pillVol) / (SL * cross) * 100);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-cardiac-myocyte', name: 'Cardiac muscle cell (myocyte)', kind: `cell · ${C.LEN[0]}–${C.LEN[1]} µm long, about ${2 * A} µm wide`, cls: 'muscle', color: [0.46, 0.12, 0.11], geometry: fin(merge(cells)), label: at(cellAt),
      description: 'A short, branched, striated cell with one central nucleus (sometimes two). Cardiac muscle is involuntary and myogenic: it contracts without a nerve telling it to, at a rate set by the SA node and adjusted by the autonomic nervous system. The cells are joined end to end and by their branches, so the whole wall contracts as one unit (a functional syncytium).' },
    { id: 'micro-intercalated-disc', name: 'Intercalated disc', kind: 'cell junction', cls: 'tendon', color: [0.36, 0.1, 0.13], geometry: fin(merge(discs)), label: at(discAt),
      description: 'The stepped junction where two cardiac muscle cells meet end to end; only cardiac muscle has it. It holds three kinds of contact: the fascia adherens (N-cadherin), where the actin of the myofibrils is anchored so that the pull passes from cell to cell; desmosomes, which rivet the cells together against the pull of contraction (anchored to intermediate filaments, desmin); and gap junctions, which let ions pass so that the action potential spreads from cell to cell.' },
    { id: 'micro-disc-face', name: 'Intercalated disc (face)', kind: 'cell junction', cls: 'tendon', color: [0.62, 0.3, 0.3], geometry: fin(face), label: at(new THREE.Vector3(XB + 0.45, OY - A * 0.6, OZ + B * 0.55)),
      description: 'The same junction seen face on, where the next cell has been cut away. On it are gap junctions (green) and desmosomes (dark); the rest of the face is the fascia adherens, the third junction, where the actin of the myofibrils of the two cells is anchored. (In life most gap junctions lie on the steps of the disc that run along the cell, not on its transverse face as drawn.)' },
    { id: 'micro-desmosome', name: 'Desmosome', kind: `cell junction · about ${um(C.DESMO)} across`, cls: 'ligament', color: [0.3, 0.1, 0.2], geometry: fin(merge(desmo)), label: at(desmoAt),
      description: 'A spot weld between two cells: proteins (cadherins) cross the gap and are anchored inside each cell to intermediate filaments. Desmosomes carry the mechanical load, so that the cells are not pulled apart as they contract. Nothing passes through them: that is the work of the gap junctions.' },
    { id: 'micro-gap-junction', name: 'Gap junction', kind: `channels · a patch about ${um(C.GAP)} across`, cls: 'nerve', color: [0.25, 0.75, 0.62], geometry: fin(merge(gaps)), label: at(gapAt),
      description: 'A patch of channels (connexons) that join the cytoplasm of two cells directly. Ions flow through, so the cells are electrically coupled: an electrical synapse. This is why an impulse that starts at the SA node reaches every cell of the atria and then, through the AV node, of the ventricles. Each channel is a few nanometres across: what is drawn is the patch.' },
    { id: 'micro-sarcolemma', name: 'Sarcolemma', kind: 'cell membrane', cls: 'heart', color: [0.66, 0.36, 0.34], geometry: fin(shell), open: true, label: at(rim),
      description: 'The cell membrane of a muscle cell, here opened to show the inside. It carries the action potential, which in cardiac muscle has a long plateau: calcium enters through voltage-gated channels and keeps the cell depolarized. The long refractory period that results stops the heart from being held in a sustained contraction (tetanus).' },
    { id: 'micro-t-tubule', name: 'T tubule', kind: `membrane · ${um(C.TT)} across`, cls: 'heart', color: [0.86, 0.62, 0.5], geometry: fin(merge(tt)), label: at(ttAt),
      description: 'A tube of the sarcolemma that runs into the cell (transverse tubule), carrying the action potential deep inside so that every myofibril is reached at once. In cardiac muscle the T tubules lie at the Z lines. The calcium that enters through their voltage-gated channels triggers the release of far more calcium from the sarcoplasmic reticulum: calcium-induced calcium release. Around the nucleus, where the myofibrils in front have been taken out, the tubules are left standing.' },
    { id: 'micro-sr', name: 'Sarcoplasmic reticulum', kind: `organelle · tubes ${um(C.SR)} across`, cls: 'organ', color: [0.42, 0.6, 0.85], geometry: fin(merge(sr)), label: at(srAt),
      description: 'The smooth endoplasmic reticulum of a muscle cell, wrapped around each myofibril as a store of calcium (drawn here on one row of myofibrils, beside the nucleus; move in close: its tubes are a twentieth of a micrometre across). It releases calcium to start a contraction and pumps it back in, using ATP, to end it. It is less developed in cardiac than in skeletal muscle, so the heart also depends on calcium entering from outside the cell.' },
    { id: 'micro-myofibril', name: 'Myofibril', kind: `contractile bundle · ${um(C.FIBRIL)} across`, cls: 'muscle', color: [0.62, 0.2, 0.17], geometry: fin(merge(fibrils)), label: at(new THREE.Vector3(XA + LEN * 0.25, OY + front.y, OZ + front.z + RF)),
      description: 'A rod of contractile proteins running the length of the cell: thin filaments of actin and thick filaments of myosin, arranged in repeating units (sarcomeres). When calcium binds troponin, tropomyosin moves off the actin, myosin heads bind and pull, and the filaments slide past each other. The regular repeat is what makes the muscle striated.' },
    { id: 'micro-z-line', name: 'Z line', kind: `sarcomere boundary · every ${um(SL)}`, cls: 'tendon', color: [0.22, 0.07, 0.08], geometry: fin(merge(zlines)), label: at(new THREE.Vector3(zAt[Math.round(zAt.length * 0.15)], OY + front.y, OZ + front.z + RF + 0.05)),
      description: 'The boundary of a sarcomere: the thin filaments are anchored here. One sarcomere runs from Z line to Z line. In contraction the Z lines move closer together: the I band and H zone shorten, the A band does not. The Z lines of neighbouring myofibrils are in step, which is why the whole cell looks striped.' },
    { id: 'micro-mitochondrion', name: 'Mitochondrion', kind: `organelle · ${um(C.MITO[0])} by ${um(C.MITO[1])}`, cls: 'liver', color: [0.8, 0.45, 0.16], geometry: fin(merge(mito)), label: at(new THREE.Vector3(zAt[Math.round(zAt.length * 0.8)] + SL / 2, OY + side.y, OZ + side.z + MR)),
      description: 'Cardiac muscle is packed with mitochondria, in rows between the myofibrils, under the membrane and around the nucleus (a quarter to a third of the volume of the cell) because it works without rest and makes its ATP almost entirely by aerobic respiration. It tolerates a loss of blood supply poorly: behind a blocked coronary artery, heart muscle begins to die in well under an hour (a heart attack, or myocardial infarction).' },
    { id: 'micro-nucleus', name: 'Nucleus', kind: `organelle · about ${C.NUCLEUS[0]} by ${um(C.NUCLEUS[1])}`, cls: 'vein', color: [0.34, 0.26, 0.6], geometry: fin(nucleus), label: at(new THREE.Vector3(NX, OY + NR * 0.3, OZ + NR)),
      description: 'One, in the middle of the cell (skeletal muscle fibres have many, pushed to the edge; smooth muscle cells have one and no striations). Cardiac muscle cells barely divide after birth, so heart muscle that dies is replaced by scar.' },
    { id: 'micro-purkinje', name: 'Purkinje fibre cell', kind: `conducting cell · drawn ${C.PURK_D} µm across, ${C.PURK_LEN} µm long`, cls: 'heart', color: [0.8, 0.62, 0.58], geometry: fin(merge([purk, purkFace, purkNucleus])), open: true, label: at(new THREE.Vector3(PX0 + 22, PYc - RP * 0.75, RP * 0.4)),
      clue: 'The big pale cell under the bundle: a cardiac muscle cell built to conduct, not to pull.',
      description: `A Purkinje fibre cell: a cardiac muscle cell specialised to carry the impulse, in the network that runs just under the endocardium of the ventricles (Wikipedia, Purkinje fibers). It is larger than a working cell (human Purkinje cells 30–50 µm across and 120–200 µm long, against about 20 µm across for a working cell; Stuyvers 2025) and pale, because it has fewer myofibrils, kept at its edge, and much glycogen round its nucleus (dissolved out when a section is stained, so it looks empty). Its T tubules are sparse. Its ends are joined by many gap junctions, which with its width let the impulse travel fastest of all the heart's cells: about ${C.PURK_SPEED} m/s (Klabunde), against about 0.5 m/s in working muscle and 0.05 m/s in the AV node; a recent review gives ${C.PURK_SPEED_REVIEW[0]}–${C.PURK_SPEED_REVIEW[1]} m/s for human Purkinje fibres (Stuyvers 2025). So the whole of both ventricles is reached within about 75 ms and they contract together, from the apex up. Left alone (if nothing above reaches them) Purkinje fibres fire at about 20–40 a minute: the slow escape rhythm of complete heart block (Wikipedia).` },
    { id: 'micro-purkinje-glycogen', name: 'Glycogen (Purkinje cell)', kind: 'stored glucose · dots drawn far larger than life', cls: 'liver', color: [0.72, 0.55, 0.12], geometry: fin(merge(glyco)), label: at(glycoAt),
      clue: 'The store of fuel round the Purkinje cell\'s nucleus that makes the cell look pale in a stained section.',
      description: 'Glycogen, the branched polymer of glucose, packed round the nucleus of the Purkinje cell (Wikipedia, Purkinje fibers). It is a store of fuel the cell can break down without oxygen (glycolysis); it is lost from the cell when tissue is processed for staining, which is why Purkinje cells look pale and empty. The real particles are far too small to see at this scale; they are drawn as dots, many times larger than life, only to show where the store lies.' },
    { id: 'micro-capillary', name: 'Capillary', kind: `vessel · ${um(C.CAP)} across`, cls: 'artery', color: [0.75, 0.1, 0.08], geometry: fin(merge(caps)), label: at(new THREE.Vector3(-66, -0.5 * PY + Math.sin(-66 / 31 + 3.7) * 0.7, 1.5 * PZ + Math.cos(-66 / 27 + 3.7) * 0.5 + C.CAP / 2)),
      description: 'Every cardiac muscle cell lies beside a capillary: the supply of oxygen has to match the demand of all those mitochondria. The blood comes from the coronary arteries, which fill mostly while the heart relaxes (diastole). A red blood cell, 7 to 8 micrometres across, only just fits.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size, the same for every part, so the parts are in true proportion to each other. One sarcomere (Z line to Z line) is ${SL} µm.`,
    `Below the bundle: a Purkinje fibre cell, opened, and the next one joined to its end (drawn ${C.PURK_D} µm across, ${C.PURK_LEN} µm long; human Purkinje cells are 30–50 µm across, 120–200 µm long). Few myofibrils, at its edge (${C.PURK_FIBRILS_DRAWN} drawn); glycogen round its nucleus; ${C.PURK_GAPS_DRAWN} gap-junction plaques on its end, against 15 on the working cell's. The fastest conduction in the heart, about ${C.PURK_SPEED} m/s (Klabunde; ${C.PURK_SPEED_REVIEW[0]}–${C.PURK_SPEED_REVIEW[1]} m/s in a recent review of human fibres). In the heart these cells lie under the endocardium, not against the working muscle's bundle as drawn here.`,
    `As built, myofibrils fill ${fibPct}% of the cell and mitochondria ${mitoPct}% (measured in heart muscle: about 48–60% and 22–37%).`,
    'Simplified: the T tubules are drawn straight and the membrane without thickness; the sarcoplasmic reticulum is drawn on one row of myofibrils; real myofibrils and mitochondria are less regular than these rods and rows. Sizes and their sources are listed in the README.',
  ];
  return { parts, facts };
}

/**
 * One beat of a ventricular cell at 75 beats a minute, as motion. Computed: the membrane potential, the ionic currents
 * and the cytosolic calcium are the O'Hara-Rudy model of an undiseased human ventricular cell (ord.ts), integrated for
 * one beat of 800 ms (75 a minute) from its paced steady state, for an endocardial cell (which drives the colours) and an
 * epicardial one (on the graph). The landmarks the captions start at are that model's, written here as numbers so that
 * the list of phases exists before the model is run (it is run when the scene is played, and they are checked against
 * it then). From other sources: the speed of conduction and the share of calcium from outside. Drawn: the colours, the
 * ion dots and their paths, and how much and when the cells shorten.
 */
const BEAT = {
  /** one beat: 800 ms, 75 a minute. measured: a resting heart rate is "approximately 75 bpm but could range from 60-100" (OpenStax Anatomy and Physiology 2e, 19.4 Cardiac Physiology; https://openstax.org/books/anatomy-and-physiology-2e/pages/19-4-cardiac-physiology); 75 is taken, the rate of the heartbeat of the body */
  CYCLE: 800,
  /** where the upstroke falls in the cycle, ms: a choice, so that the cycle opens at rest */
  UPSTROKE_AT_DRAWN: 50,
  /** the model's landmarks, ms after the stimulus, endocardial cell at 75 a minute. computed: by ord.ts from ORD_PACED_75 (peak of the upstroke; end of phase 1, taken where the epicardial cell's notch is lowest; the potential back through 0 mV, the start of phase 3; APD90, the end of phase 3; the peak of cytosolic calcium) */
  PEAK: 6, PHASE1_END: 12, ZERO_DOWN: 162.5, APD90: 258.5, CA_PEAK: 54,
  /** the epicardial cell's: the lowest point of its notch, and its APD90. computed: by ord.ts from ORD_PACED_75_EPI */
  EPI_NOTCH: 11.5, EPI_APD90: 221,
  /** refractory periods, ms. measured: "The absolute refractory period for cardiac contractile muscle lasts approximately 200 ms, and the relative refractory period lasts approximately 50 ms" (OpenStax Anatomy and Physiology 2e, 19.2 Cardiac Muscle and Electrical Activity; https://openstax.org/books/anatomy-and-physiology-2e/pages/19-2-cardiac-muscle-and-electrical-activity) */
  REFRACTORY: [200, 50] as [number, number],
  /** share of the calcium for contraction that enters from outside during the plateau, per cent. measured: "Approximately 20 percent of the calcium required for contraction is supplied by the influx of Ca2+ during the plateau phase. The remaining Ca2+ for contraction is released from storage in the sarcoplasmic reticulum" (same section) */
  CALCIUM_OUTSIDE: 20,
  /** speed of conduction from cell to cell in working heart muscle, m/s. measured: "primarily by cell-to-cell conduction at a velocity of about 0.5 m/sec", said of atrial muscle (Klabunde, Cardiovascular Physiology Concepts, Normal and Abnormal Electrical Conduction; https://cvphysiology.com/arrhythmias/a003). For ventricular muscle: "The velocity of conduction of the excitatory action potential signal along both atrial and ventricular muscle fibers is about 0.3 to 0.5 m/sec" (Guyton and Hall, Textbook of Medical Physiology, Physiology of Cardiac Muscle; read in the reproduction at https://www.brainkart.com/article/Physiology-of-Cardiac-Muscle_19213/, not in the book itself). 0.5 is the top of that range */
  SPEED: 0.5,
  /** the seconds one beat plays in */
  SHOWN: 20,
  /** how much the cells are drawn shortening, as a fraction of their length, and when the shortening is drawn greatest and over, ms after the upstroke. Drawn, not measured: placed after the computed calcium peak and before the end of repolarization */
  SHORTENING_DRAWN: 0.1, PEAK_SHORT_DRAWN: 150, RELAXED_DRAWN: 400,
};
/**
 * The Purkinje fibre cell's action potential, schematic. The O'Hara-Rudy model of ord.ts is a working ventricular cell (it has
 * no funny current, If, and none of the Purkinje cell's own currents), so it cannot honestly give a Purkinje cell. The line
 * drawn instead passes through the measured averages of human Purkinje cells below, joined by a smooth curve that keeps
 * to them (the shape between them is drawn). Measured: Trovato, Passini, Nagy et al. 2020, Human Purkinje in silico model
 * enables mechanistic investigations into automaticity and pro-arrhythmic abnormalities, J Mol Cell Cardiol 142:24–38
 * (CC BY 4.0; https://pmc.ncbi.nlm.nih.gov/articles/PMC7294239/), opened through NCBI's E-utilities: Table 2, "Experiments",
 * human Purkinje cells paced at 1 Hz (mean ± SD): APD90 294 ± 76 ms, APD75 261 ± 67, APD50 210 ± 52, APD25 117 ± 46, APD10
 * 33 ± 35; amplitude (APA) 106 ± 7 mV; take-off potential (TOP) −85 ± 2.4 mV; potential at the end of repolarisation (EOP)
 * −86 ± 2 mV; dV/dt max 387 ± 143 V/s. Its text: the Purkinje action potential has "a faster depolarisation phase, a more
 * negative plateau and a longer AP duration (APD) compared to ventricular APs"; a "small diastolic depolarisation (~1 mV),
 * due to the action of I f", the difference between EOP and TOP; well-polarised Purkinje cells are quiescent, while those
 * with a less negative diastolic potential fire on their own, "in line with the BCL range of 1.3–3.0 s experimentally
 * observed", with "pacemaker activity in human PCs with elevated diastolic transmembrane potential (TOP ~ −70)".
 * The measurements are at 1 Hz (a cycle of 1000 ms); the scene's beat is 800 ms, at which they would be a little shorter.
 */
const PURK = {
  /** take-off and end-of-repolarisation potentials, mV, and the amplitude. measured (Trovato 2020, Table 2) */
  TOP: -85, EOP: -86, APA: 106,
  /** time to 10, 25, 50, 75 and 90 % repolarisation, ms after the upstroke. measured (Trovato 2020, Table 2, means) */
  APD: [[10, 33], [25, 117], [50, 210], [75, 261], [90, 294]] as [number, number][],
  /** the same, one standard deviation, ms (APD90). measured (same table) */
  APD90_SD: 76,
  /** the upstroke, ms: at 387 V/s an amplitude of 106 mV takes about 0.3 ms; drawn over 1 ms so that the curve, sampled every 1.6 ms, keeps it */
  UPSTROKE_DRAWN: 1,
  /** when the potential is drawn back at EOP, ms after the upstroke. Drawn (after APD90, before the diastolic drift) */
  BACK_DRAWN: 380,
  /** the cycle of a Purkinje cell that fires on its own, s. measured: 1.3–3.0 s (Trovato 2020, citing experiments on human Purkinje cells); that is 20–46 a minute */
  AUTO_BCL: [1.3, 3.0] as [number, number],
  /** the potential at which such a cell takes off, mV. measured: "TOP ~ −70" (Trovato 2020, citing experiments on human Purkinje cells) */
  AUTO_TOP: -70,
  /** the escape rhythm, beats a minute: what the ventricles beat at when nothing from above reaches them (complete heart block). measured: about 20–40 (Wikipedia, Purkinje fibers, as in the cell's card; Guyton and Hall give 15–40) */
  ESCAPE: [20, 40] as [number, number],
  /** the escape cycle drawn, ms (30 a minute, in both ranges above), and the lowest potential an automatic cell is drawn falling to between beats, mV (less negative than −86, as the source says; the value is drawn) */
  ESCAPE_CYCLE_DRAWN: 2000, AUTO_MDP_DRAWN: -78,
};
/** a smooth line through points that never overshoots them (monotone cubic, Fritsch and Carlson) */
function monotone(pts: [number, number][]): (x: number) => number {
  const n = pts.length, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), d = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]));
  const m = xs.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x: number) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], s = (x - xs[i]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * ys[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * ys[i + 1] + (s3 - s2) * h * m[i + 1];
  };
}
/** the Purkinje action potential from a take-off potential, back to `rest` (mV), ms after the upstroke: the measured APDs, the amplitude from take-off */
function purkinjeAP(top: number, rest: number) {
  const peak = top + PURK.APA, at = (pct: number) => peak - (pct / 100) * (peak - rest);
  return monotone([[0, top], [PURK.UPSTROKE_DRAWN, peak], ...PURK.APD.map(([p, t]): [number, number] => [t, at(p)]), [PURK.BACK_DRAWN, rest]]);
}
/** in sinus rhythm (the scene's beat): the measured potentials, with the measured ~1 mV diastolic drift from EOP up to TOP before the next upstroke */
function purkinjeBeat(cycle: number) {
  const ap = purkinjeAP(PURK.TOP, PURK.EOP);
  return (t: number) => (t <= PURK.BACK_DRAWN ? ap(t) : PURK.EOP + ((t - PURK.BACK_DRAWN) / (cycle - PURK.BACK_DRAWN)) * (PURK.TOP - PURK.EOP));
}
/** left alone: a cell that fires on its own, with a slow phase-4 rise from its drawn lowest potential to the measured take-off of such cells */
function purkinjeEscape() {
  const ap = purkinjeAP(PURK.AUTO_TOP, PURK.AUTO_MDP_DRAWN), C = PURK.ESCAPE_CYCLE_DRAWN;
  // (the slow rise: steepest just after repolarisation and flattening as it nears take-off, as If does; drawn)
  const rise = (u: number) => PURK.AUTO_MDP_DRAWN + (PURK.AUTO_TOP - PURK.AUTO_MDP_DRAWN) * (1 - (1 - u) ** 1.6);
  return (t: number) => { const s = t % C; return s <= PURK.BACK_DRAWN ? ap(s) : rise((s - PURK.BACK_DRAWN) / (C - PURK.BACK_DRAWN)); };
}

/** the model's beat, run once when it is first needed: endocardial and epicardial, sampled every half millisecond */
let ordRun: { endo: OrdSample[] & { peak?: OrdCurrents }; epi: OrdSample[] } | null = null;
function ordCycle() {
  if (ordRun) return ordRun;
  const endo = ordBeat({ ...ORD_PACED_75 }, BEAT.CYCLE, 0.5, false, ORD_FAST_STEP), epi = ordBeat({ ...ORD_PACED_75_EPI }, BEAT.CYCLE, 0.5, true, ORD_FAST_STEP);
  ordRun = { endo, epi };
  // the landmarks written in BEAT must still be the model's
  const vmax = Math.max(...endo.map((r) => r.v)), ipk = endo.findIndex((r) => r.v === vmax), v0 = endo[0].v;
  const got: Record<string, number> = { PEAK: endo[ipk].t, ZERO_DOWN: endo.find((r, i) => i > ipk + 40 && r.v < 0)?.t ?? 0, APD90: endo.find((r, i) => i > ipk && r.v < vmax - 0.9 * (vmax - v0))?.t ?? 0,
    CA_PEAK: endo.reduce((a, r) => (r.cai > a.cai ? r : a)).t };
  const evmax = Math.max(...epi.map((r) => r.v)), eipk = epi.findIndex((r) => r.v === evmax), notch = epi.findIndex((r, i) => i > eipk && r.v <= epi[i - 1].v && r.v <= epi[i + 1].v);
  Object.assign(got, { EPI_NOTCH: epi[notch].t, EPI_APD90: epi.find((r, i) => i > eipk && r.v < evmax - 0.9 * (evmax - epi[0].v))?.t ?? 0 });
  for (const [k, v] of Object.entries(got)) if (Math.abs(v - (BEAT[k as keyof typeof BEAT] as number)) > 2) console.warn(`cardiac: the model's ${k} is ${v} ms, not ${BEAT[k as keyof typeof BEAT]}`);
  return ordRun;
}
function beat(): Motion {
  const W = BEAT.CYCLE, U = BEAT.UPSTROKE_AT_DRAWN, ms = (v: number) => v / W, up = (v: number) => ms(U + v);
  /** a quantity of the model at a moment of the cycle (ms): the beat began at the upstroke, so the cycle's first U ms are its last */
  const read = (o: OrdSample[], key: 'v' | 'cai' | keyof OrdCurrents, tc: number) => { const t = (((tc - U) % W) + W) % W, f = t / 0.5, i = Math.min(o.length - 1, Math.floor(f)), j = (i + 1) % o.length; return o[i][key] + (o[j][key] - o[i][key]) * (f - i); };
  const curve = (o: OrdSample[], key: 'v' | 'cai' | keyof OrdCurrents, scale = 1, n = 500) => sample((x) => read(o, key, x * W) * scale, n);
  /** the Purkinje cell's potential (schematic, from measured averages) at a moment of the cycle, the upstroke at the same moment as the working cells' */
  const pBeat = purkinjeBeat(W), purk = (tc: number) => pBeat((((tc - U) % W) + W) % W);
  /** the Purkinje landmarks: where its colour turns from plateau to repolarizing (drawn at APD50: its plateau lies a little below 0 mV, so the working cells' 0 mV rule would call it repolarizing too soon), and APD90 */
  const pPhase3 = PURK.APD[2][1], pApd90 = PURK.APD[PURK.APD.length - 1][1];
  const { A, B, SL } = C, PY = 2 * A + 1.2, PZ = 2 * B + 1.0, XA = -58, XB = 56, NX = -8;
  // the impulse comes in from the right, through the junction whose face is shown, and runs to the left, at its real speed
  const crossing = 220 / (BEAT.SPEED * 1000);                                                        // ms for the 220 µm in view
  const along = { origin: [110, 0, 0] as Vec3, axis: [-1, 0, 0] as Vec3, length: 220, delay: ms(crossing) };
  const reach = (x: number) => ((110 - x) / 220) * crossing;                                         // ms after the impulse enters the picture
  const tFace = reach(XB), tWin = reach(NX);
  // every part is shortened together about the middle of the bundle, and thickened so that its volume stays the same
  const s = BEAT.SHORTENING_DRAWN, squeeze = (extra: Key[] = []): Key[] => ([...extra, { at: 0, scale: 1 }, { at: up(15), scale: 1 }, { at: up(BEAT.PEAK_SHORT_DRAWN), scale: [1 - s, 1 / Math.sqrt(1 - s), 1 / Math.sqrt(1 - s)] }, { at: up(BEAT.RELAXED_DRAWN), scale: 1 }] as Key[]).sort((a, b) => a.at - b.at);
  const still = ['Cardiac muscle cell (myocyte)', 'Intercalated disc', 'Desmosome', 'Sarcolemma', 'T tubule', 'Myofibril', 'Z line', 'Mitochondrion', 'Nucleus', 'Purkinje fibre cell', 'Glycogen (Purkinje cell)', 'Capillary'];
  const flash = (from: number, to: number, c: Vec3): Key[] => [{ at: 0, color: c, tint: 0 }, { at: up(from), color: c, tint: 0 }, { at: up(from + 2), color: c, tint: 1 }, { at: up(to), color: c, tint: 1 }, { at: up(to + 20), color: c, tint: 0 }];
  // paths of the ions, in micrometres
  const OY = PY, OZ = PZ, face: Vec3[][] = Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * Math.PI * 2 + 0.3, y = OY + Math.cos(a) * A * 0.55, z = OZ + Math.sin(a) * B * 0.55; return [[XB + 7, y, z], [XB - 6, y, z]] as Vec3[]; });
  const tubules: Vec3[][] = []; for (let x = XA + SL / 2 + 19 * SL; x < 5; x += SL) tubules.push([[x, OY + A * 0.98, OZ + 0.35], [x, OY + A * 0.42, OZ + 0.35]], [[x, OY - A * 0.98, OZ + 0.35], [x, OY - A * 0.42, OZ + 0.35]]);
  const stores: Vec3[][] = []; for (let x = -20; x < 4; x += SL) for (const y of [-6, -3.6, -1.2, 1.2, 3.6, 6]) stores.push([[x + 0.2, OY + y, OZ - 0.3], [x + 1, OY + y + 0.3, OZ - 1.4]]);
  const window: [Vec3, Vec3] = [[NX - 16, OY - A - 1, OZ - B], [NX + 16, OY + A + 1, OZ + B]], junction: [Vec3, Vec3] = [[XB - 26, OY - A - 2, OZ - B], [XB + 14, OY + A + 2, OZ + B]];
  return {
    kind: 'computed', seconds: W / 1000, shown: BEAT.SHOWN, loop: true, span: 'One beat of a ventricular cell, at 75 a minute',
    units: { per: C.U, origin: [0, 1, 0] },
    note: `The trace is computed: the O'Hara-Rudy model of an undiseased human ventricular cell (2011), its currents and calcium integrated step by step for one beat at 75 a minute, after a thousand beats to reach its steady state. The endocardial cell drives the colours of the membrane: red at the upstroke, orange through the plateau, fading as it repolarizes; the epicardial cell, with its notch, is the thinner line. Each place is coloured a little later than the one before, at the real speed of conduction (${BEAT.SPEED} m/s). The dots are ions, drawn thousands of times too large on drawn paths, released while the model's current or release flux is above a fifth of its peak. How much the cells shorten (${Math.round(s * 100)}%) and when is drawn. The Purkinje cell (green) is not computed: the O'Hara-Rudy model is of a working ventricular cell and has no Purkinje variant, so its line is schematic, drawn through the averages measured in human Purkinje cells (Trovato et al. 2020: take-off, amplitude and the times to 10–90% repolarization, at 60 a minute), and colours the Purkinje cell; its upstroke is drawn at the same moment as the working cells' (in the heart it fires a little before the muscle it supplies). The fourth graph, a Purkinje cell left alone, is schematic too: the take-off of cells that fire on their own and their cycle of ${PURK.AUTO_BCL[0]}–${PURK.AUTO_BCL[1]} s are measured; the rest is drawn.`,
    scale: `In life the impulse crosses the 220 µm in view in ${crossing.toFixed(2)} ms, so every cell in view fires almost at once. The upstroke at the start of the cycle (placed ${U} ms in) is ${BEAT.PEAK} ms long in the model.`,
    phases: [
      { at: 0, name: 'Phase 4: resting potential',
        text: `Between beats the membrane of a ventricular cell rests near -88 mV (computed), held there by K⁺ leaving through inward-rectifier channels (IK1). Unlike a pacemaker cell of the SA node it does not drift towards threshold by itself: it waits for its neighbour.` },
      { at: up(0), name: 'Phase 0: the upstroke', frame: junction,
        text: `The cell next door has fired, and positive ions pass from it through the gap junctions of the intercalated disc. That brings this cell to threshold: fast voltage-gated Na⁺ channels open and the potential leaps to about +40 mV in ${BEAT.PEAK} ms (computed; the sodium current is far off the scale of the graph, see the numbers). The impulse runs from cell to cell at about ${BEAT.SPEED} m/s and the wall behaves as one unit (a functional syncytium).` },
      { at: up(BEAT.PEAK), name: 'Phase 1: early repolarization', frame: window,
        text: 'The Na⁺ channels inactivate and the transient outward K⁺ current (Ito) flows briefly. In the endocardial cell (thick line) the potential only falls a little; in the epicardial cell (thin line), which has four times the Ito in the model, it falls further and recovers: the notch, "spike and dome".' },
      { at: up(BEAT.PHASE1_END), name: 'Phase 2: plateau, calcium enters', frame: window,
        text: `L-type Ca²⁺ channels in the sarcolemma and the T tubules have opened (ICaL, the inward current on the graph). Ca²⁺ coming in balances K⁺ going out (IKr, IKs), so the potential stays above 0 mV for about ${Math.round(BEAT.ZERO_DOWN / 10) * 10} ms (computed): the plateau, which nerve and skeletal muscle do not have. About ${BEAT.CALCIUM_OUTSIDE}% of the calcium for a contraction comes in this way.` },
      { at: up(30), name: 'Calcium-induced calcium release', frame: window,
        text: `The Ca²⁺ that enters is itself the signal: it opens the release channels (ryanodine receptors) of the sarcoplasmic reticulum, which pour out far more. In the model the release starts within two milliseconds of the upstroke and is over by about 12 ms; the calcium in the cytoplasm climbs from under 0.1 to about 0.4 µM and peaks ${BEAT.CA_PEAK} ms after the upstroke (computed; the epicardial cell on the same graph, with more L-type current and a faster calcium pump in the model, reaches about 0.8 µM sooner).` },
      { at: up(BEAT.CA_PEAK + 20), name: 'Contraction',
        text: 'Ca²⁺ binds troponin C, tropomyosin moves off the binding sites on actin, and the myosin heads pull: the Z lines move closer together and every cell shortens and thickens. Desmosomes hold the cells together against the pull. Because the cells were excited almost together, they contract together: systole.' },
      { at: up(BEAT.ZERO_DOWN), name: 'Phase 3: repolarization',
        text: `The L-type channels inactivate while the delayed-rectifier K⁺ currents (IKr, IKs) and then the inward rectifier (IK1) grow, and the potential falls back to rest: ${BEAT.APD90} ms after the upstroke it is 90% of the way (APD90, computed; ${BEAT.EPI_APD90} ms in the epicardial cell, whose shorter action potential is why the T wave of the ECG is upright). The ECG's QT interval is longer than any one cell's action potential (about 355 ms at this rate in the body's heartbeat): it runs from the upstroke of the first ventricular cell to excite to the repolarization of the last. Until about ${BEAT.REFRACTORY[0]} ms from the upstroke no stimulus can fire the cell again (absolute refractory period), and for about ${BEAT.REFRACTORY[1]} ms after that only a stronger one can (relative): heart muscle cannot be held in tetanus.` },
      { at: up(BEAT.APD90), name: 'Phase 4: relaxation and diastole',
        text: 'Ca²⁺ is pumped back into the sarcoplasmic reticulum (SERCA, using ATP) and out of the cell (the Na⁺/Ca²⁺ exchanger); it leaves troponin, tropomyosin covers the binding sites again, and the cell lengthens as the chamber fills: diastole, the longer part of a beat at 75 a minute.' },
      { at: up(pApd90), name: 'The Purkinje cell repolarizes last', look: ['Purkinje fibre cell'],
        text: `The Purkinje fibre cell below the bundle (the green line, schematic: drawn through averages measured in human Purkinje cells) fired with the working cells but has a lower plateau and a longer action potential: 90% repolarized at about ${pApd90} ms (measured ${pApd90} ± ${PURK.APD90_SD} ms at 60 a minute; Trovato et al. 2020), against ${BEAT.APD90} ms in the computed working cell. Then, in phase 4, it does not stay flat: a small inward current through HCN channels (the funny current, If) makes it drift up, here by about 1 mV (measured) before the next impulse from the SA node arrives and fires it first. That slow drift is automaticity: left alone (the fourth graph) a Purkinje cell that reaches threshold fires every ${PURK.AUTO_BCL[0]}–${PURK.AUTO_BCL[1]} s (about ${Math.round(60 / PURK.AUTO_BCL[1])}–${Math.round(60 / PURK.AUTO_BCL[0])} a minute), close to the ventricular escape rhythm of ${PURK.ESCAPE[0]}–${PURK.ESCAPE[1]} a minute in complete heart block. The SA node's phase 4 is far steeper, so it reaches threshold first and sets the rate; being driven faster than their own rate also depresses the Purkinje cells' automaticity (overdrive suppression), so after a sudden block the escape rhythm can take some seconds to appear.` },
    ],
    tracks: () => {
      const { endo, epi } = ordCycle(), pk = endo.peak!;
      const vm = curve(endo, 'v'), ca = curve(endo, 'cai', 1000), vp = sample((x) => purk(x * W), 500);
      const esc = purkinjeEscape(), escapeX = sample((x) => x * 2 * PURK.ESCAPE_CYCLE_DRAWN, 600), escape = escapeX.map(esc);
      /** the colour laid over a membrane, by the endocardial potential and where it is in the beat: red at the upstroke, orange on the plateau, violet as it repolarizes */
      const colours = (strength: number, pot = (tc: number) => read(endo, 'v', tc), zeroDown = BEAT.ZERO_DOWN) => Array.from({ length: 400 }, (_, k): [number, number, number, number] => {
        const tc = (k / 399) * W, t = (((tc - U) % W) + W) % W, v = pot(tc), dep = Math.min(1, Math.max(0, (v + 88) / 120));
        const c: [number, number, number] = t < 3 ? [1, 0.22, 0.03] : t < zeroDown ? [1, 0.22 + 0.33 * Math.min(1, t / 30), 0.05] : [0.6, 0.25, 0.75];
        return [c[0], c[1], c[2], dep * strength];
      });
      // the ions, released while their computed flux is above a fifth of its peak
      const window1 = (key: keyof OrdCurrents) => { const p = Math.abs(pk[key]); const i0 = endo.findIndex((r) => Math.abs(r[key]) > 0.2 * p); let i1 = endo.length - 1; while (i1 > i0 && Math.abs(endo[i1][key]) < 0.2 * p) i1--; return [endo[i0].t, endo[i1].t]; };
      const [ca0, ca1] = window1('ICaL'), [rel0, rel1] = window1('Jrel');
      const caHalf = endo.find((r) => r.t > BEAT.CA_PEAK && r.cai < (endo[0].cai + Math.max(...endo.map((q) => q.cai))) / 2)?.t ?? 250;
      const current = (key: keyof OrdCurrents, name: string, color: string) => ({ name, color, values: curve(endo, key) });
      return [
        { kind: 'trace', title: "Membrane potential: working cells computed (O'Hara-Rudy), Purkinje cell schematic", x: { label: 'Time', unit: 'ms', min: 0, max: W }, y: { label: 'potential', unit: 'mV', min: -100, max: 50 },
          series: [{ name: 'Endocardial cell', color: '#e0a458', values: vm }, { name: 'Epicardial cell', color: '#c98ad8', values: curve(epi, 'v') }, { name: 'Purkinje cell (schematic, measured averages)', color: '#7fe0a0', values: vp }],
          marks: [{ y: 0, label: '0 mV' }], times: [{ x: U, label: '0' }, { x: U + BEAT.PHASE1_END, label: '1 2' }, { x: U + BEAT.ZERO_DOWN, label: '3' }, { x: U + BEAT.APD90, label: '4' }] },
        { kind: 'trace', title: 'Membrane currents of the endocardial cell', x: { label: 'Time', unit: 'ms', min: 0, max: W }, y: { label: 'current (outward +)', unit: 'µA/µF', min: -2, max: 1 },
          series: [current('ICaL', 'ICaL (L-type Ca²⁺, in)', '#7fd0f0'), current('Ito', 'Ito (transient K⁺, out)', '#e06a5a'), current('IKr', 'IKr (K⁺, out)', '#6f9cf0'), current('IKs', 'IKs (K⁺, out)', '#a0e070'), current('IK1', 'IK1 (K⁺, out)', '#e8cf6a')] },
        { kind: 'trace', title: 'Calcium in the cytoplasm', x: { label: 'Time', unit: 'ms', min: 0, max: W }, y: { label: '[Ca²⁺]', unit: 'µM', min: 0, max: 0.9 },
          series: [{ name: 'Endocardial cell', color: '#e0a458', values: ca }, { name: 'Epicardial cell', color: '#c98ad8', values: curve(epi, 'cai', 1000) }] },
        { kind: 'readout', items: [{ label: 'Potential', unit: 'mV', values: vm, digits: 0, sign: true }, { label: 'Purkinje', unit: 'mV', values: vp, digits: 0, sign: true }, { label: 'Cytosolic Ca²⁺', unit: 'µM', values: ca, digits: 2 },
          { label: 'Peak INa (off the graph)', unit: 'µA/µF', text: String(Math.round(pk.INa)) }],
          note: `Computed by the O'Hara-Rudy model (endocardial cell, 75 beats a minute). The sodium current of the upstroke peaks at ${Math.round(pk.INa)} µA/µF for about a millisecond, over a hundred times the plateau currents. The Purkinje cell's potential is not computed: it is a line through averages measured in human Purkinje cells at 60 a minute (Trovato et al. 2020).` },
        { kind: 'trace', title: `A Purkinje cell left alone: phase-4 rise and escape beats (schematic, its upstroke drawn with the paced cells' amplitude; not in step with the beat above)`, x: { label: 'Time', unit: 'ms', min: 0, max: 2 * PURK.ESCAPE_CYCLE_DRAWN }, y: { label: 'potential', unit: 'mV', min: -90, max: 40 },
          series: [{ name: `Escape rhythm, one beat every ${PURK.ESCAPE_CYCLE_DRAWN / 1000} s (${60000 / PURK.ESCAPE_CYCLE_DRAWN} a minute)`, color: '#7fe0a0', values: escape, xs: escapeX, still: true },
            { name: `A well-polarized Purkinje cell: flat at ${PURK.EOP} mV, it fires only when an impulse reaches it`, color: '#9aa0a8', values: [PURK.EOP, PURK.EOP], xs: [PURK.BACK_DRAWN, 2 * PURK.ESCAPE_CYCLE_DRAWN], still: true }],
          marks: [{ y: PURK.AUTO_TOP, label: `take-off ${PURK.AUTO_TOP} mV` }], height: 120 },
        { kind: 'deform', part: 'Cardiac muscle cell (myocyte)', mode: 'colour', ...along, colors: colours(0.75), glow: 0.35 },
        { kind: 'deform', part: 'Sarcolemma', mode: 'colour', ...along, colors: colours(0.8), glow: 0.35 },
        { kind: 'deform', part: 'T tubule', mode: 'colour', ...along, colors: colours(1), glow: 0.9 },
        // the Purkinje cell, by its own (schematic) potential: it fires with the working cells and stays coloured longer; the impulse runs along it at its own speed
        { kind: 'deform', part: 'Purkinje fibre cell', mode: 'colour', ...along, delay: ms(220 / (C.PURK_SPEED * 1000)), colors: colours(0.7, purk, pPhase3), glow: 0.3 },
        ...still.map((part): Track => ({ kind: 'keys', part, pivot: [0, 0, 0], keys: squeeze() })),
        { kind: 'keys', part: 'Intercalated disc (face)', pivot: [0, 0, 0], keys: squeeze(flash(tFace - 1, tFace + 6, [1, 0.5, 0.15])) },
        { kind: 'keys', part: 'Gap junction', glow: 1.2, pivot: [0, 0, 0], keys: squeeze(flash(tFace - 1, tFace + 4, [0.5, 1, 0.8])) },
        { kind: 'keys', part: 'Sarcoplasmic reticulum', glow: 0.8, pivot: [0, 0, 0], keys: squeeze(flash(rel0, Math.max(rel1, BEAT.CA_PEAK), [0.6, 0.85, 1])) },
        { kind: 'flow', name: 'Positive ions passing through the gap junctions', paths: face, count: 48, radius: 0.35, colors: [[1, 0.8, 0.15]], spread: 1.2, emit: [up(tFace - 1), up(tFace + 4)], life: ms(6) },
        { kind: 'flow', name: 'Calcium (Ca²⁺) entering through the T tubules', paths: tubules, count: 70, radius: 0.22, colors: [[0.55, 0.9, 1]], spread: 0.25, emit: [up(tWin + ca0), up(tWin + ca1)], life: ms(40) },
        { kind: 'flow', name: 'Calcium released from the sarcoplasmic reticulum', paths: stores, count: 260, radius: 0.16, colors: [[0.75, 0.95, 1]], spread: 0.5, emit: [up(tWin + rel0), up(tWin + rel1)], life: ms(8), hold: up(caHalf) },
      ] as Track[];
    },
  };
}

export const scene: MicroScene = {
  key: 'cardiac', title: 'Cardiac muscle', view: [0.7, 0.55, 1], organ: 'Heart', study: ['circulatory', 'muscular'], first: 'Sarcolemma', build: cardiac, motion: beat(),
  names: ["Cardiac muscle cell (myocyte)", "Intercalated disc", "Intercalated disc (face)", "Desmosome", "Gap junction", "Sarcolemma", "T tubule", "Sarcoplasmic reticulum", "Myofibril", "Z line", "Mitochondrion", "Nucleus", "Purkinje fibre cell", "Glycogen (Purkinje cell)", "Capillary"],
  of: (o) => o.system === 'cardiovascular' && o.tissue === 'heart' && !/sinoatrial|sinuatrial/i.test(o.name),
  blurb: 'The muscle of the heart wall, built to measured sizes. One cell is opened, and around its nucleus the near half of its contents is taken out as well.',
};
