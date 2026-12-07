/**
 * Under the microscope: tissue at the scale of cells, built here from simple shapes to published measurements.
 * The sizes used are the constants at the top of each scene, each with where it comes from (the table is repeated in
 * the README); `facts` says what the scene's proportions come out as, and what is simplified. No model, image or
 * micrograph is read: segmented electron-microscope volumes of heart cells exist and could replace the drawn interior
 * once their licence is checked (see the README).
 *
 * Each scene is a list of named parts; main.ts turns them into meshes like any other structure, so they can be
 * tapped, labelled, taken away and listed.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface MicroPart {
  id: string; name: string;
  /** what it is and how large, for the line under its name */
  kind: string;
  /** the tissue class it is drawn with, and its colour */
  cls: string; color: [number, number, number];
  geometry: THREE.BufferGeometry;
  description: string;
  /** where its label points */
  label: THREE.Vector3;
  /** an opened shell: seen from inside too */
  open?: boolean;
}
export interface MicroScene {
  key: string; title: string; blurb: string; view: [number, number, number];
  /** the structures of the body that are made of this: the scene is offered from them */
  of(o: { name: string; system: string; tissue: string; parents: string[] }): boolean;
  /** the part the view opens on (the whole scene is around it) */
  first?: string;
  /** how many times wider than that part the opening view is (default: just the part) */
  wide?: number;
  /** and the opened organ (its label in study.ts) it is offered from */
  organ?: string;
  build(): { parts: MicroPart[]; /** its scale and proportions, and what is simplified: shown with the scene */ facts: string[] };
}

/** a shape made along y, laid along the fibre (x) */
const along = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.rotateZ(-Math.PI / 2).translate(x, y, z);
const rod = (r: number, len: number, x: number, y: number, z: number, seg = 8, open = false) => along(new THREE.CylinderGeometry(r, r, len, seg, 1, open), x, y, z);
const blob = (rx: number, ry: number, rz: number, x: number, y: number, z: number) => new THREE.SphereGeometry(1, 16, 10).scale(rx, ry, rz).translate(x, y, z);
function rng(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const merge = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map((g) => g.deleteAttribute('uv')))!;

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
  /** myofibril diameter. reference: 1-2 um */
  FIBRIL: 1.2,
  /** mitochondrion: width and length. measured: 0.5-1 um by 1-2 um, in rows between the myofibrils (PMC4295200) */
  MITO: [1.0, 1.9] as [number, number],
  /** T tubule diameter. measured: 317 +- 24 nm in human ventricle (PMC6251183) */
  TT: 0.32,
  /** tubule of the sarcoplasmic reticulum. reference: 0.02-0.06 um */
  SR: 0.05,
  /** Z line thickness. reference: about 0.1 um in cardiac muscle */
  Z: 0.12,
  /** nucleus, length and width. reference: about 10-15 by 5 um */
  NUCLEUS: [14, 5] as [number, number],
  /** capillary, outer diameter. reference: 5-8 um, about one beside every muscle cell */
  CAP: 6,
  /** gap junction plaque and desmosome, across. reference: up to about 1 um, and about 0.2-0.5 um */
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
 * The nephron. In micrometres, then enlarged by one factor. "measured": checked against the source named;
 * "reference": the usual value of histology and physiology texts (for the tubules the sources found disagree, and
 * give lumen or outer diameters without saying which: these are outer diameters).
 */
const N = {
  /** metres of the scene per micrometre: 80 times life size */
  U: 8e-5,
  /** renal corpuscle, across. reference: about 200 um */
  CORPUSCLE: 200,
  /** arterioles. measured: afferent 21.5 um, efferent 15.9 um in human kidney (PMC6293306) */
  AFFERENT: 22, EFFERENT: 16,
  /** glomerular and peritubular capillaries. reference: 8-10 um */
  CAPILLARY: 8,
  /** proximal tubule: length of its convoluted part, and diameter. reference: about 14 mm and 50-60 um */
  PCT: [14000, 55] as [number, number],
  /** thin limbs of the loop, and the thick ascending limb. reference: 12-20 um and about 30 um */
  THIN: 18, THICK: 30,
  /** distal convoluted tubule: length and diameter. reference: about 5 mm and 30-50 um */
  DCT: [5000, 40] as [number, number],
  /** collecting duct: where it starts in the cortex, and at the papilla. reference: 40 um widening to 200 um */
  DUCT: [40, 200] as [number, number],
  /** from this corpuscle (of a nephron beside the medulla) down to the medulla, and the depth of the medulla to the papilla. reference: a medulla 15-20 mm deep */
  TO_MEDULLA: 1000, MEDULLA: 16000,
};

function nephron() {
  const { U } = N, rand = rng(23), V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
  const tube = (pts: THREE.Vector3[], r: number, radial = 8, per = 3) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.max(4, pts.length * per), r, radial, false);
  const run = (pts: THREE.Vector3[]) => pts.reduce((a, q, k) => (k ? a + q.distanceTo(pts[k - 1]) : 0), 0);
  /** a convoluted stretch: a tube of a given length wandering inside a ball, keeping clear of itself and of what it is told to avoid, and leaving at `exit` */
  const coil = (start: THREE.Vector3, dir: THREE.Vector3, centre: THREE.Vector3, radius: number, length: number, exit: THREE.Vector3, sep: number, avoid: [THREE.Vector3, number][] = [], step = 60) => {
    const pts = [start.clone()], n = Math.round(length / step), f = V(0, 0, 0), v = V(0, 0, 0);
    let p = start.clone(), d = dir.clone().normalize();
    for (let k = 0; k < n; k++) {
      const t = k / n;
      f.copy(d).add(v.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.85));
      v.copy(p).sub(centre); const over = v.length() / radius;
      if (over > 0.8) f.addScaledVector(v.normalize(), -(over - 0.8) * 5);
      for (const [c, r] of avoid) { v.copy(p).sub(c); const q = v.length(); if (q < r) f.addScaledVector(v.normalize(), ((r - q) / r) * 4); }
      for (let j = 0; j < pts.length - 5; j += 2) { v.copy(p).sub(pts[j]); const q = v.length(); if (q < sep && q > 1e-3) f.addScaledVector(v.normalize(), ((sep - q) / sep) * 1.6); }
      if (t > 0.85) f.addScaledVector(v.copy(exit).sub(p).normalize(), ((t - 0.85) / 0.15) * 4);
      d = f.clone().normalize(); p = p.clone().addScaledVector(d, step); pts.push(p);
    }
    while (p.distanceTo(exit) > step * 1.5) { p = p.clone().addScaledVector(v.copy(exit).sub(p).normalize(), step); pts.push(p); }
    pts.push(exit.clone());
    return pts;
  };
  const R = N.CORPUSCLE / 2, vp = V(-0.45, 0.85, 0.1).normalize(), pole = vp.clone().multiplyScalar(R * 0.95), urinary = vp.clone().multiplyScalar(-R);
  const across = V(0.88, 0.47, 0).normalize();                              // across the vascular pole: afferent on one side, efferent on the other
  // the corpuscle: the capsule opened towards the viewer, the tuft of capillaries inside it
  const bowman = new THREE.SphereGeometry(R, 36, 24, Math.PI * 0.75, Math.PI * 1.5);
  const tuft: THREE.BufferGeometry[] = [];
  const inA = pole.clone().addScaledVector(across, -14), outE = pole.clone().addScaledVector(across, 14);
  for (let l = 0; l < 6; l++) tuft.push(tube(coil(inA, vp.clone().negate().add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5)), V(0, 0, 0), R * 0.74, 420 + rand() * 160, outE, 16, [], 14), N.CAPILLARY / 2, 6, 2));
  const affPath = [V(-980, 640, -120), V(-700, 520, -60), V(-380, 330, 0), V(-170, 215, 12), inA.clone().addScaledVector(vp, 22), inA];
  const effPath = [outE, outE.clone().addScaledVector(vp, 30), V(60, 260, 60), V(210, 330, 110), V(330, 250, 120)];
  // the proximal tubule: from the urinary pole, convoluted beside the corpuscle, then straight down into the medulla
  const pctC = V(540, -160, 0), E1 = V(380, -900, 0);
  const pct = coil(urinary, vp.clone().negate(), pctC, 520, N.PCT[0], E1, 95, [[V(0, 0, 0), R + 90]]);
  const straight = [E1, V(380, -1500, 0), V(380, -2200, 0), V(380, -2800, 0)];
  // the loop of Henle: thin limb down to near the papilla, a hairpin, thin limb up, then the thick ascending limb
  const bottom = -(N.TO_MEDULLA + N.MEDULLA) + 500;
  const down = [V(380, -2800, 0), V(380, -6000, 0), V(380, -10000, 0), V(380, bottom + 80, 0), V(350, bottom + 10, 0), V(315, bottom - 12, 0)];
  const upThin = [V(315, bottom - 12, 0), V(280, bottom + 10, 0), V(250, bottom + 80, 0), V(250, -12500, 0), V(250, -9000, 0)];
  const macula = vp.clone().multiplyScalar(R + 20);
  const upThick = [V(250, -9000, 0), V(250, -5000, 0), V(250, -1500, 0), V(232, -600, -110), V(140, -90, -185), V(10, 105, -150), V(-40, 135, -60), macula];
  // the distal convoluted tubule: from the macula densa to the collecting duct
  const DX = -1100, DZ = -100, E2 = V(DX + 70, 140, DZ);
  const dct = coil(macula, V(-0.7, 0.5, -0.3), V(-560, 330, -160), 330, N.DCT[0], E2, 75, [[V(0, 0, 0), R + 80]]);
  const join = [E2, V(DX + 20, 110, DZ), V(DX, 40, DZ)];
  // the collecting duct: down through cortex and medulla to the papilla, widening; other nephrons join it in the cortex
  const duct: THREE.BufferGeometry[] = [], ends = [1500, -1000, -6000, -11000, -15000, -(N.TO_MEDULLA + N.MEDULLA) - 300];
  ends.slice(1).forEach((y, k) => { const r = (N.DUCT[0] + ((N.DUCT[1] - N.DUCT[0]) * (k + (k === 0 ? 0 : 0.5))) / 4.5) / 2; duct.push(tube([V(DX, ends[k], DZ), V(DX, (ends[k] + y) / 2, DZ), V(DX, y, DZ)], r, 10)); });
  for (const [y, sx] of [[900, -1], [600, 1], [1250, 1]] as [number, number][]) duct.push(tube([V(DX + sx * 330, y + 190, DZ - 60), V(DX + sx * 170, y + 90, DZ - 20), V(DX, y, DZ)], N.DCT[1] / 2, 8));
  // the juxtaglomerular apparatus: the macula densa (a plate of the tubule's wall) against the arterioles, and the granular cells in the wall of the afferent arteriole
  const jga = [new THREE.SphereGeometry(1, 14, 10).scale(30, 9, 22).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), vp)).translate(macula.x - vp.x * 14, macula.y - vp.y * 14, macula.z - vp.z * 14),
    tube([affPath[3].clone().lerp(affPath[4], 0.55), affPath[4], affPath[4].clone().lerp(inA, 0.7)], N.AFFERENT / 2 + 6, 10)];
  // the blood: efferent arteriole into the capillaries round the tubules, and the vasa recta down beside the loop and back
  const caps: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) {
    const c = k % 3 === 2 ? V(-560, 330, -160) : pctC, rr = k % 3 === 2 ? 360 : 560;
    const a = c.clone().add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(rr * 1.2)), b = c.clone().add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(rr * 1.4));
    caps.push(tube(coil(k < 3 ? effPath[4] : a, V(rand() - 0.5, rand() - 0.5, rand() - 0.5), c, rr, 900 + rand() * 700, b, 30, [[V(0, 0, 0), R + 30]], 45), N.CAPILLARY / 2, 5, 2));
  }
  const vb = bottom + 500;
  const vasaD = [effPath[4], V(420, 0, 110), V(470, -700, 90), V(480, -1500, 80), V(480, -8000, 80), V(480, vb + 70, 80), V(500, vb + 5, 80), V(525, vb - 10, 80)];
  const vasaU = [V(525, vb - 10, 80), V(550, vb + 5, 80), V(570, vb + 70, 80), V(570, -8000, 80), V(570, -1400, 80), V(640, -500, 60), V(820, 300, 20), V(1000, 520, -40)];
  const links: THREE.BufferGeometry[] = [];
  for (let y = -2500; y > vb + 500; y -= 1800) links.push(tube([V(480, y, 80), V(525, y - 40, 96), V(570, y - 80, 80)], N.CAPILLARY / 2, 5));
  // where the cortex ends and the medulla begins
  const by = -N.TO_MEDULLA, rail = (a: THREE.Vector3, b: THREE.Vector3) => tube([a, a.clone().lerp(b, 0.5), b], 5, 5, 1);
  const border = [rail(V(-1550, by, -380), V(1050, by, -380)), rail(V(1050, by, -380), V(1050, by, 380)), rail(V(1050, by, 380), V(-1550, by, 380)), rail(V(-1550, by, 380), V(-1550, by, -380))];

  const fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, 1.65, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + 1.65, v.z * U);
  const mm = (v: number) => (v / 1000).toFixed(v < 9500 ? 1 : 0), um = (v: number) => `${v} µm`;
  const loopLen = run(straight) + run(down) + run(upThin) + run(upThick), total = run(pct) + loopLen + run(dct) + run(join);
  const parts: MicroPart[] = [
    { id: 'micro-bowman', name: "Bowman's capsule", kind: `renal corpuscle · ${um(N.CORPUSCLE)} across`, cls: 'kidney', color: [0.74, 0.5, 0.4], geometry: fin(bowman), open: true, label: at(V(-R * 0.72, -R * 0.55, R * 0.42)),
      description: 'The cup at the blind end of the nephron that holds the glomerulus; cup and glomerulus together are the renal corpuscle. Plasma is pushed out of the capillaries into the space of the capsule: about 125 mL a minute from all the nephrons together (the glomerular filtration rate), 180 L a day. The filtrate has everything plasma has except cells and proteins. Filtration is driven by blood pressure in the capillaries (about 55 mm Hg), opposed by the pressure in the capsule and by the osmotic pull of the plasma proteins. It is drawn opened; its inner layer, the podocytes that wrap each capillary, is too fine to draw at this scale.' },
    { id: 'micro-glomerulus', name: 'Glomerulus', kind: `capillaries · each ${um(N.CAPILLARY)} across`, cls: 'artery', color: [0.78, 0.1, 0.08], geometry: fin(merge(tuft)), label: at(V(18, -12, R * 0.6)),
      description: 'A tuft of capillaries between two arterioles, the only capillary bed in the body that is. Their wall is the filter: an endothelium full of pores, a basement membrane, and the slits between the foot processes of the podocytes. Size and negative charge keep proteins in. Because an arteriole, not a vein, drains it, the pressure in these capillaries stays high along their whole length.' },
    { id: 'micro-afferent', name: 'Afferent arteriole', kind: `vessel · ${um(N.AFFERENT)} across`, cls: 'artery', color: [0.8, 0.14, 0.1], geometry: fin(tube(affPath, N.AFFERENT / 2, 10)), label: at(affPath[2]),
      description: 'Brings blood to the glomerulus. Narrowing it lowers the pressure in the glomerulus and the filtration rate; widening it raises them. It does this by itself when blood pressure changes (the myogenic response), which keeps filtration steady. The granular cells in its wall release renin.' },
    { id: 'micro-efferent', name: 'Efferent arteriole', kind: `vessel · ${um(N.EFFERENT)} across`, cls: 'artery', color: [0.66, 0.12, 0.2], geometry: fin(tube(effPath, N.EFFERENT / 2, 10)), label: at(effPath[3]),
      description: 'Carries blood away from the glomerulus, on to a second set of capillaries around the tubules. It is narrower than the afferent arteriole, which keeps the pressure up in the glomerulus. Narrowing it further (angiotensin II does) raises that pressure and holds up the filtration rate when blood pressure is low.' },
    { id: 'micro-jga', name: 'Juxtaglomerular apparatus', kind: 'sensor', cls: 'nerve', color: [0.9, 0.7, 0.1], geometry: fin(merge(jga)), label: at(macula.clone().addScaledVector(vp, -14)),
      description: 'Where the tubule, having been down to the medulla and back, touches the arterioles of its own glomerulus. The macula densa, a plate of cells in the wall of the tubule, senses how much sodium chloride is going past; the granular (juxtaglomerular) cells in the wall of the afferent arteriole release renin when that falls, when blood pressure in the arteriole falls, or when sympathetic nerves fire. Renin starts the renin-angiotensin-aldosterone system: angiotensin II constricts arterioles and releases aldosterone, and blood pressure rises.' },
    { id: 'micro-pct', name: 'Proximal convoluted tubule', kind: `tubule · ${mm(run(pct))} mm long, ${um(N.PCT[1])} across`, cls: 'kidney', color: [0.8, 0.52, 0.3], geometry: fin(merge([tube(pct, N.PCT[1] / 2, 9, 2), tube(straight, N.PCT[1] / 2, 9)])), label: at(pct[Math.round(pct.length * 0.45)]),
      description: 'The longest and widest part of the tubule, and the one that does most of the work. It takes back about two thirds of the filtered sodium and water, and all of the glucose and amino acids (by cotransport with sodium, until the carriers are saturated: glucose appears in the urine in diabetes when the filtered load exceeds that). It takes back most of the bicarbonate and secretes hydrogen ions, organic acids, bases and many drugs. Its cells have a brush border and many mitochondria. The fluid stays isotonic with plasma. Its last, straight part runs down into the medulla.' },
    { id: 'micro-loop-down', name: 'Loop of Henle: descending limb', kind: `tubule · ${um(N.THIN)} across`, cls: 'kidney', color: [0.88, 0.72, 0.45], geometry: fin(tube(down, N.THIN / 2, 8, 6)), label: at(V(380, -5200, 0)),
      description: 'Thin, and permeable to water but not to salt. As it goes down through the ever saltier medulla, water leaves it by osmosis and the fluid inside becomes concentrated: up to about 1200 mOsm/L at the bottom of a long loop.' },
    { id: 'micro-loop-up', name: 'Loop of Henle: ascending limb', kind: `tubule · thin ${um(N.THIN)}, thick ${um(N.THICK)}`, cls: 'kidney', color: [0.72, 0.4, 0.3], geometry: fin(merge([tube(upThin, N.THIN / 2, 8, 6), tube(upThick, N.THICK / 2, 8, 5)])), label: at(V(250, -4200, 0)),
      description: 'Impermeable to water. Its thick part pumps sodium, potassium and chloride out (the Na-K-2Cl carrier that loop diuretics block). Salt leaves and water cannot follow, so the fluid arrives at the top dilute (about 100 mOsm/L) and the medulla around it is left salty. The two limbs side by side, flowing in opposite directions, multiply that effect along their length: the countercurrent multiplier. It is what makes concentrated urine possible.' },
    { id: 'micro-dct', name: 'Distal convoluted tubule', kind: `tubule · ${mm(run(dct))} mm long, ${um(N.DCT[1])} across`, cls: 'kidney', color: [0.6, 0.42, 0.55], geometry: fin(merge([tube(dct, N.DCT[1] / 2, 8, 2), tube(join, N.DCT[1] / 2, 8)])), label: at(dct[Math.round(dct.length * 0.5)]),
      description: 'Shorter and narrower than the proximal tubule, with no brush border. It takes back more sodium and chloride (the carrier that thiazide diuretics block) and, under parathyroid hormone, calcium. Its last part and the collecting duct are where aldosterone acts.' },
    { id: 'micro-duct', name: 'Collecting duct', kind: `duct · ${um(N.DUCT[0])} widening to ${um(N.DUCT[1])}`, cls: 'kidney', color: [0.86, 0.8, 0.5], geometry: fin(merge(duct)), label: at(V(DX, -3600, DZ)),
      description: 'Takes the fluid of many nephrons down through the medulla to the papilla, and decides how concentrated the urine will be. With ADH (vasopressin), water channels (aquaporins) are put into its wall and water leaves into the salty medulla: little, concentrated urine. Without ADH it stays watertight: much, dilute urine. Aldosterone makes its principal cells take back sodium and secrete potassium; its intercalated cells secrete acid or bicarbonate. It also lets urea out into the deep medulla, which adds to the gradient.' },
    { id: 'micro-peritubular', name: 'Peritubular capillaries', kind: `capillaries · ${um(N.CAPILLARY)} across`, cls: 'vein', color: [0.5, 0.2, 0.5], geometry: fin(merge(caps)), label: at(pctC.clone().add(V(260, 330, 120))),
      description: 'The second capillary bed, fed by the efferent arteriole, wound around the convoluted tubules. Its blood has lost fluid in the glomerulus, so its pressure is low and its proteins are concentrated: it readily takes up what the tubules reabsorb, and gives up what they secrete.' },
    { id: 'micro-vasa-recta', name: 'Vasa recta', kind: 'vessels', cls: 'vein', color: [0.42, 0.2, 0.62], geometry: fin(merge([tube(vasaD, 8, 7, 5), tube(vasaU, 10, 7, 5), ...links])), label: at(V(570, -6800, 80)),
      description: 'Straight vessels that go down into the medulla beside the loops of Henle and come back up. Going down, the blood gains salt and loses water; coming up, it does the reverse: a countercurrent exchanger. So the medulla is supplied with blood without its salt gradient being washed away.' },
    { id: 'micro-border', name: 'Border of cortex and medulla', kind: 'boundary', cls: 'tendon', color: [0.55, 0.55, 0.6], geometry: fin(merge(border)), label: at(V(1050, by, 380)),
      description: `Above this line is cortex: every renal corpuscle and convoluted tubule is there. Below it is medulla: only the straight parts, the loops of Henle, collecting ducts and vasa recta. This nephron is one of those beside the medulla (juxtamedullary, about one in seven), whose loop goes nearly to the papilla, ${mm(N.MEDULLA)} mm down. The others have short loops that turn back in the outer medulla.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size, the same for every part and in every direction. That is why the loop is so long and so thin: this tubule is about ${mm(total)} mm long and nowhere more than ${N.PCT[1]} µm (0.06 mm) thick. Move out to see all of it, and in to see the corpuscle.`,
    `Lengths as built: proximal convoluted tubule ${mm(run(pct))} mm, loop of Henle ${mm(loopLen)} mm, distal convoluted tubule ${mm(run(dct))} mm. A kidney has about a million nephrons.`,
    'Simplified: the convolutions are generated, not traced from a real tubule; the wall cells, the podocytes and the filtration slits are too small for this scale; one nephron and one set of vessels stand for the dense packing of the real tissue. Sizes and sources are in the README.',
  ];
  return { parts, facts };
}

export const MICRO: MicroScene[] = [
  { key: 'cardiac', title: 'Cardiac muscle', view: [0.7, 0.55, 1], organ: 'Heart', first: 'Sarcolemma', build: cardiac,
    of: (o) => o.system === 'cardiovascular' && o.tissue === 'heart',
    blurb: 'The muscle of the heart wall, built to measured sizes. One cell is opened, and around its nucleus the near half of its contents is taken out as well.' },  { key: 'nephron', title: 'Nephron', view: [0.25, 0.15, 1], organ: 'Kidney', first: "Bowman's capsule", wide: 14, build: nephron,
    of: (o) => o.system === 'urinary' && (o.tissue === 'kidney' || o.tissue === 'medulla'),
    blurb: 'One nephron of the kidney with its blood vessels, from the corpuscle in the cortex down to the papilla and back, at its true proportions.' },
];
