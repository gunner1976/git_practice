import * as THREE from 'three';
import { along, rod, blob, rng, merge, V, tube, run, coil as coilIn, type MicroPart, type MicroScene, through, type Key, type Motion, type Track, type Vec3 } from './kit.ts';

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
      description: 'The stepped junction where two cardiac muscle cells meet end to end; only cardiac muscle has it. It holds two kinds of contact: desmosomes, which rivet the cells together against the pull of contraction, and gap junctions, which let ions pass so that the action potential spreads from cell to cell.' },
    { id: 'micro-disc-face', name: 'Intercalated disc (face)', kind: 'cell junction', cls: 'tendon', color: [0.62, 0.3, 0.3], geometry: fin(face), label: at(new THREE.Vector3(XB + 0.45, OY - A * 0.6, OZ + B * 0.55)),
      description: 'The same junction seen face on, where the next cell has been cut away. On it are the two kinds of contact: gap junctions (green) and desmosomes (dark). The rest of the face is where the myofibrils of the two cells are anchored to it.' },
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
    { id: 'micro-capillary', name: 'Capillary', kind: `vessel · ${um(C.CAP)} across`, cls: 'artery', color: [0.75, 0.1, 0.08], geometry: fin(merge(caps)), label: at(new THREE.Vector3(-66, -0.5 * PY + Math.sin(-66 / 31 + 3.7) * 0.7, 1.5 * PZ + Math.cos(-66 / 27 + 3.7) * 0.5 + C.CAP / 2)),
      description: 'Every cardiac muscle cell lies beside a capillary: the supply of oxygen has to match the demand of all those mitochondria. The blood comes from the coronary arteries, which fill mostly while the heart relaxes (diastole). A red blood cell, 7 to 8 micrometres across, only just fits.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size, the same for every part, so the parts are in true proportion to each other. One sarcomere (Z line to Z line) is ${SL} µm.`,
    `As built, myofibrils fill ${fibPct}% of the cell and mitochondria ${mitoPct}% (measured in heart muscle: about 48–60% and 22–37%).`,
    'Simplified: the T tubules are drawn straight and the membrane without thickness; the sarcoplasmic reticulum is drawn on one row of myofibrils; real myofibrils and mitochondria are less regular than these rods and rows. Sizes and their sources are listed in the README.',
  ];
  return { parts, facts };
}

/**
 * One beat of a ventricular cell, as motion. From a source: the levels and the durations of the action potential, the
 * share of the calcium that comes from outside, the speed of conduction. Drawn: the shape of the curve between those
 * landmarks, the level of the plateau, the colours, the ions and their paths, how long the impulse is shown taking to
 * cross the picture, when and by how much the cell shortens. So the motion is labelled 'schematic'.
 */
const BEAT = {
  /** resting potential of a ventricular cell, mV. measured: "approximately -80 mV for cells in the atria and -90 mV for cells in the ventricles" (OpenStax Anatomy and Physiology 2e, 19.2 Cardiac Muscle and Electrical Activity; https://openstax.org/books/anatomy-and-physiology-2e/pages/19-2-cardiac-muscle-and-electrical-activity) */
  REST: -90,
  /** peak of the upstroke, mV, and how long the upstroke lasts, ms. measured: "raises the membrane potential to approximately +30 mV"; "The rapid depolarization period typically lasts 3-5 ms" (same section) */
  PEAK: 30, UPSTROKE: 4,
  /** the plateau and the repolarization, ms. measured: "The relatively long plateau phase lasts approximately 175 ms"; "The repolarization lasts approximately 75 ms"; "The entire event lasts between 250 and 300 ms" (same section) */
  PLATEAU: 175, REPOLARIZATION: 75,
  /** refractory periods, ms. measured: "The absolute refractory period for cardiac contractile muscle lasts approximately 200 ms, and the relative refractory period lasts approximately 50 ms" (same section) */
  REFRACTORY: [200, 50] as [number, number],
  /** share of the calcium for contraction that enters from outside during the plateau, per cent. measured: "Approximately 20 percent of the calcium required for contraction is supplied by the influx of Ca2+ during the plateau phase. The remaining Ca2+ for contraction is released from storage in the sarcoplasmic reticulum" (same section) */
  CALCIUM_OUTSIDE: 20,
  /** speed of conduction from cell to cell in working heart muscle, m/s. measured: "primarily by cell-to-cell conduction at a velocity of about 0.5 m/sec", said of atrial muscle (Klabunde, Cardiovascular Physiology Concepts, Normal and Abnormal Electrical Conduction; https://cvphysiology.com/arrhythmias/a003). For ventricular muscle: "The velocity of conduction of the excitatory action potential signal along both atrial and ventricular muscle fibers is about 0.3 to 0.5 m/sec" (Guyton and Hall, Textbook of Medical Physiology, Physiology of Cardiac Muscle; read in the reproduction at https://www.brainkart.com/article/Physiology-of-Cardiac-Muscle_19213/, not in the book itself). 0.5 is the top of that range */
  SPEED: 0.5,
  /** the levels of the plateau at its start and end, mV. Drawn, not measured: the source gives the plateau's length and says the potential "declines relatively slowly" */
  PLATEAU_DRAWN: [15, 0] as [number, number],
  /** the window of time the trace covers, ms; when the impulse reaches the right-hand edge of the picture, ms; the seconds it plays in */
  WINDOW: 400, START: 40, SHOWN: 20,
  /** how long the impulse is drawn taking to cross the 220 um of the picture, ms. Drawn, not to scale: at 0.5 m/s it takes 0.44 ms */
  CROSSING_DRAWN: 20,
  /** how much the cells are drawn shortening, as a fraction of their length, and when the shortening is drawn greatest, ms after the upstroke. Drawn, not measured */
  SHORTENING_DRAWN: 0.1, PEAK_FORCE_DRAWN: 150,
};
function beat(): Motion {
  const W = BEAT.WINDOW, T0 = BEAT.START, T1 = T0 + BEAT.UPSTROKE, T2 = T1 + BEAT.PLATEAU, T3 = T2 + BEAT.REPOLARIZATION, ms = (v: number) => v / W;
  const { A, B, SL } = C, PY = 2 * A + 1.2, PZ = 2 * B + 1.0, XA = -58, XB = 56, NX = -8;
  const vm = through([[0, BEAT.REST], [ms(T0), BEAT.REST], [ms(T1), BEAT.PEAK], [ms(T1 + 14), BEAT.PLATEAU_DRAWN[0]], [ms(T2), BEAT.PLATEAU_DRAWN[1]], [ms(T3), BEAT.REST], [1, BEAT.REST]], 400);
  /** the colour laid over a membrane: red at the upstroke, orange through the plateau, violet as it repolarizes */
  const mix = (a: number[], b: number[], u: number) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, u))) as [number, number, number, number];
  const colour = (t: number): [number, number, number, number] => (t < T0 ? [1, 0.25, 0.05, 0] : t < T1 + 4 ? mix([1, 0.25, 0.05, 0], [1, 0.22, 0.03, 1], (t - T0) / BEAT.UPSTROKE)
    : t < T1 + 30 ? mix([1, 0.22, 0.03, 1], [1, 0.55, 0.1, 0.8], (t - T1 - 4) / 26) : t < T2 ? [1, 0.55, 0.1, 0.8] : t < T3 ? mix([1, 0.55, 0.1, 0.8], [0.45, 0.2, 0.8, 0], (t - T2) / BEAT.REPOLARIZATION) : [0.45, 0.2, 0.8, 0]);
  const colours = (strength: number) => Array.from({ length: 256 }, (_, k) => { const c = colour((k / 255) * W); return [c[0], c[1], c[2], c[3] * strength] as [number, number, number, number]; });
  // the impulse comes in from the right, through the junction whose face is shown, and runs to the left
  const along = { origin: [110, 0, 0] as Vec3, axis: [-1, 0, 0] as Vec3, length: 220, delay: ms(BEAT.CROSSING_DRAWN) };
  const reach = (x: number) => T0 + ((110 - x) / 220) * BEAT.CROSSING_DRAWN;                      // when the impulse is drawn reaching x, ms
  const tFace = reach(XB), tWin = reach(NX);
  // every part is shortened together about the middle of the bundle, and thickened so that its volume stays the same
  const s = BEAT.SHORTENING_DRAWN, squeeze = (extra: Key[] = []): Key[] => ([...extra, { at: 0, scale: 1 }, { at: ms(T1 + 15), scale: 1 }, { at: ms(T1 + BEAT.PEAK_FORCE_DRAWN), scale: [1 - s, 1 / Math.sqrt(1 - s), 1 / Math.sqrt(1 - s)] }, { at: ms(T3 + 60), scale: 1 }] as Key[]).sort((a, b) => a.at - b.at);
  const still = ['Cardiac muscle cell (myocyte)', 'Intercalated disc', 'Desmosome', 'Sarcolemma', 'T tubule', 'Myofibril', 'Z line', 'Mitochondrion', 'Nucleus', 'Capillary'];
  const flash = (from: number, to: number, c: Vec3): Key[] => [{ at: 0, color: c, tint: 0 }, { at: ms(from), color: c, tint: 0 }, { at: ms(from + 6), color: c, tint: 1 }, { at: ms(to), color: c, tint: 1 }, { at: ms(to + 30), color: c, tint: 0 }];
  // paths of the ions, in micrometres
  const OY = PY, OZ = PZ, face: Vec3[][] = Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * Math.PI * 2 + 0.3, y = OY + Math.cos(a) * A * 0.55, z = OZ + Math.sin(a) * B * 0.55; return [[XB + 7, y, z], [XB - 6, y, z]] as Vec3[]; });
  const tubules: Vec3[][] = []; for (let x = XA + SL / 2 + 19 * SL; x < 5; x += SL) tubules.push([[x, OY + A * 0.98, OZ + 0.35], [x, OY + A * 0.42, OZ + 0.35]], [[x, OY - A * 0.98, OZ + 0.35], [x, OY - A * 0.42, OZ + 0.35]]);
  const stores: Vec3[][] = []; for (let x = -20; x < 4; x += SL) for (const y of [-6, -3.6, -1.2, 1.2, 3.6, 6]) stores.push([[x + 0.2, OY + y, OZ - 0.3], [x + 1, OY + y + 0.3, OZ - 1.4]]);
  const window: [Vec3, Vec3] = [[NX - 16, OY - A - 1, OZ - B], [NX + 16, OY + A + 1, OZ + B]], junction: [Vec3, Vec3] = [[XB - 26, OY - A - 2, OZ - B], [XB + 14, OY + A + 2, OZ + B]];
  return {
    kind: 'schematic', seconds: W / 1000, shown: BEAT.SHOWN, loop: false, span: 'The window of the trace, with one action potential of a ventricular cell',
    units: { per: C.U, origin: [0, 1, 0] },
    note: `The trace is the membrane potential of a ventricular cell: its resting level (${BEAT.REST} mV), its peak (+${BEAT.PEAK} mV) and the lengths of its upstroke (3 to 5 ms), plateau (about ${BEAT.PLATEAU} ms) and repolarization (about ${BEAT.REPOLARIZATION} ms) are from OpenStax Anatomy and Physiology; the shape between them and the level of the plateau are drawn. Every membrane is coloured by the same curve, each place a little later: red at the upstroke, orange through the plateau, fading as it repolarizes. The dots are ions, drawn thousands of times too large, on paths that are drawn. How much the cells shorten (${Math.round(s * 100)}%) and when are drawn, not measured.`,
    scale: `The spread across the picture is not to that scale. From cell to cell the impulse travels at about 0.3 to ${BEAT.SPEED} m/s, so in life it crosses the 220 µm drawn here in well under a millisecond (about 0.4 to 0.7 ms): every cell in view fires almost together. Here the crossing is shown taking ${BEAT.CROSSING_DRAWN} ms, about ${Math.round(BEAT.CROSSING_DRAWN / 0.44)} times too long, so that it can be seen passing through the junction.`,
    phases: [
      { at: 0, name: 'Resting potential',
        text: `Between beats the membrane of a ventricular cell rests at about ${BEAT.REST} mV, held there by potassium leaving through open K⁺ channels. Unlike a pacemaker cell of the SA node it does not drift towards threshold by itself: it waits for its neighbour.` },
      { at: ms(T0), name: 'The impulse arrives through gap junctions', frame: junction,
        text: `The cell next door has fired, and positive ions pass from it through the gap junctions of the intercalated disc. That brings this cell to threshold: fast voltage-gated Na⁺ channels open and the potential leaps to about +${BEAT.PEAK} mV in 3 to 5 ms. The same happens at the next disc, so the impulse runs from cell to cell at about ${BEAT.SPEED} m/s and the wall behaves as one unit (a functional syncytium).` },
      { at: ms(tWin + 8), name: 'Plateau: calcium enters', frame: window,
        text: `The Na⁺ channels inactivate, but slow voltage-gated (L-type) Ca²⁺ channels in the sarcolemma and the T tubules have opened. Ca²⁺ coming in balances K⁺ going out, so the potential stays near zero for about ${BEAT.PLATEAU} ms: the plateau, which nerve and skeletal muscle do not have.` },
      { at: ms(tWin + 30), name: 'Calcium-induced calcium release', frame: window,
        text: `The Ca²⁺ that enters is itself the signal: it opens the release channels (ryanodine receptors) of the sarcoplasmic reticulum, which pours out far more. About ${BEAT.CALCIUM_OUTSIDE}% of the calcium for a contraction comes from outside the cell and the rest from this store.` },
      { at: ms(T1 + 70), name: 'Contraction',
        text: 'Ca²⁺ binds troponin C, tropomyosin moves off the binding sites on actin, and the myosin heads pull: the Z lines move closer together and every cell shortens and thickens. Desmosomes hold the cells together against the pull. Because the cells were excited almost together, they contract together: systole.' },
      { at: ms(T2), name: 'Repolarization and the refractory period',
        text: `The Ca²⁺ channels close while K⁺ keeps leaving, and in about ${BEAT.REPOLARIZATION} ms the potential is back at ${BEAT.REST} mV. For about ${BEAT.REFRACTORY[0]} ms from the upstroke (the absolute refractory period) no stimulus can fire the cell again; for about ${BEAT.REFRACTORY[1]} ms after that (the relative refractory period) only a stronger-than-normal stimulus can. The muscle has begun to relax before it can be re-excited, so heart muscle cannot be held in tetanus.` },
      { at: ms(T3), name: 'Relaxation',
        text: 'Ca²⁺ is pumped back into the sarcoplasmic reticulum (SERCA, using ATP) and out of the cell (the Na⁺/Ca²⁺ exchanger). It leaves troponin, tropomyosin covers the binding sites again, and the cell lengthens as the chamber fills: diastole.' },
    ],
    tracks: [
      { kind: 'trace', title: 'Membrane potential of a ventricular cell', x: { label: 'Time', unit: 'ms', min: 0, max: W }, y: { label: 'potential', unit: 'mV', min: -100, max: 40 },
        series: [{ name: 'Membrane potential', color: '#e0a458', values: vm }], marks: [{ y: BEAT.REST, label: 'rest' }, { y: 0, label: '0 mV' }] },
      { kind: 'deform', part: 'Cardiac muscle cell (myocyte)', mode: 'colour', ...along, colors: colours(0.75), glow: 0.35 },
      { kind: 'deform', part: 'Sarcolemma', mode: 'colour', ...along, colors: colours(0.8), glow: 0.35 },
      { kind: 'deform', part: 'T tubule', mode: 'colour', ...along, colors: colours(1), glow: 0.9 },
      ...still.map((part): Track => ({ kind: 'keys', part, pivot: [0, 0, 0], keys: squeeze() })),
      { kind: 'keys', part: 'Intercalated disc (face)', pivot: [0, 0, 0], keys: squeeze(flash(tFace - 2, tFace + 20, [1, 0.5, 0.15])) },
      { kind: 'keys', part: 'Gap junction', glow: 1.2, pivot: [0, 0, 0], keys: squeeze(flash(tFace - 3, tFace + 14, [0.5, 1, 0.8])) },
      { kind: 'keys', part: 'Sarcoplasmic reticulum', glow: 0.8, pivot: [0, 0, 0], keys: squeeze(flash(tWin + 30, T1 + 110, [0.6, 0.85, 1])) },
      { kind: 'flow', name: 'Positive ions passing through the gap junctions', paths: face, count: 48, radius: 0.35, colors: [[1, 0.8, 0.15]], spread: 1.2, emit: [ms(tFace - 3), ms(tFace + 12)], life: ms(14) },
      { kind: 'flow', name: 'Calcium (Ca²⁺) entering through the T tubules', paths: tubules, count: 70, radius: 0.22, colors: [[0.55, 0.9, 1]], spread: 0.25, emit: [ms(tWin + 6), ms(T2 - 20)], life: ms(40) },
      { kind: 'flow', name: 'Calcium released from the sarcoplasmic reticulum', paths: stores, count: 260, radius: 0.16, colors: [[0.75, 0.95, 1]], spread: 0.5, emit: [ms(tWin + 30), ms(tWin + 80)], life: ms(30), hold: ms(T2 + 10) },
    ],
  };
}

export const scene: MicroScene = {
  key: 'cardiac', title: 'Cardiac muscle', view: [0.7, 0.55, 1], organ: 'Heart', study: ['circulatory', 'muscular'], first: 'Sarcolemma', build: cardiac, motion: beat(),
  names: ["Cardiac muscle cell (myocyte)", "Intercalated disc", "Intercalated disc (face)", "Desmosome", "Gap junction", "Sarcolemma", "T tubule", "Sarcoplasmic reticulum", "Myofibril", "Z line", "Mitochondrion", "Nucleus", "Capillary"],
  of: (o) => o.system === 'cardiovascular' && o.tissue === 'heart',
  blurb: 'The muscle of the heart wall, built to measured sizes. One cell is opened, and around its nucleus the near half of its contents is taken out as well.',
};
