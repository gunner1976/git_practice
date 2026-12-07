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

export const MICRO: MicroScene[] = [
  { key: 'cardiac', title: 'Cardiac muscle', view: [0.7, 0.55, 1], organ: 'Heart', first: 'Sarcolemma', build: cardiac,
    of: (o) => o.system === 'cardiovascular' && o.tissue === 'muscle' && (o.parents.includes('Heart.g') || /ventricle|atrium/i.test(o.name)),
    blurb: 'The muscle of the heart wall, built to measured sizes. One cell is opened, and around its nucleus the near half of its contents is taken out as well.' },
];
