/**
 * Under the microscope: tissue at the scale of cells, built here from simple shapes (there is no scan at this scale
 * under an open licence, and the forms are regular enough to draw). One millimetre of the scene stands for about one
 * micrometre. Each scene is a list of named parts; main.ts turns them into meshes like any other structure, so they
 * can be tapped, labelled, taken away and quizzed.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface MicroPart {
  id: string; name: string;
  /** what it is, for the line under its name */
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
  /** and the opened organ (its label in study.ts) it is offered from */
  organ?: string;
  build(): MicroPart[];
}

const along = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.rotateZ(-Math.PI / 2).translate(x, y, z);   // a shape made along y, laid along the fibre (x)
const rod = (r: number, len: number, x: number, y: number, z: number, seg = 20) => along(new THREE.CylinderGeometry(r, r, len, seg, 1), x, y, z);
/** a muscle cell: a rod with rounded ends, its surface faintly ringed where the sarcomeres inside it repeat (the striations) */
function cell(r: number, len: number, x: number, y: number, z: number, period = 0.0046) {
  const pts: THREE.Vector2[] = [], cap = Math.min(r * 0.45, len / 4), n = Math.max(8, Math.round(len / period) * 4);
  for (let i = 0; i <= n; i++) {
    const t = -len / 2 + (len * i) / n, e = Math.max(0, Math.min(t + len / 2, len / 2 - t));          // distance to the nearer end
    const round = e < cap ? Math.sqrt(1 - (1 - e / cap) ** 2) : 1;
    pts.push(new THREE.Vector2(Math.max(1e-5, r * (0.72 + 0.28 * round) * (1 - 0.022 * (0.5 + 0.5 * Math.cos((t / period) * Math.PI * 2)))), t));
  }
  pts.unshift(new THREE.Vector2(1e-5, -len / 2)); pts.push(new THREE.Vector2(1e-5, len / 2));
  return along(new THREE.LatheGeometry(pts, 18), x, y, z);
}
const blob = (rx: number, ry: number, rz: number, x: number, y: number, z: number) => new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz).translate(x, y, z);
function rng(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

function cardiac(): MicroPart[] {
  const R = 0.012, Y0 = 1.0, rand = rng(7), X0 = -0.11, X1 = 0.11;
  const cells: THREE.BufferGeometry[] = [], discs: THREE.BufferGeometry[] = [];
  // nine fibres, each a chain of cells joined end to end; the top front one is the one opened
  const rows: [number, number][] = [];
  for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) rows.push([Y0 + (j - 1) * 0.0235 + (k % 2 ? 0.006 : 0), (k - 1) * 0.0245]);
  const open = { y: Y0 + 0.0235, z: 0.0245, a: -0.05, b: 0.046 };              // the opened cell, from a to b along the fibre
  /** a junction between two cells: stepped, as the name says ("intercalated"), in two halves set a little apart */
  const disc = (x: number, y: number, z: number) => {
    for (const [t0, dx] of [[0, -0.0022], [Math.PI, 0.0022]] as [number, number][]) discs.push(along(new THREE.CylinderGeometry(R * 1.035, R * 1.035, 0.0026, 20, 1, false, t0, Math.PI), x + dx, y, z));
  };
  let discAt = new THREE.Vector3(), cellAt = new THREE.Vector3();
  rows.forEach(([y, z], i) => {
    const mine = Math.abs(y - open.y) < 1e-6 && Math.abs(z - open.z) < 1e-6;
    let x = X0 - rand() * 0.04;
    while (x < X1) {
      let len = 0.085 + rand() * 0.03, end = x + len;
      if (mine && x < open.a && end > open.a - 0.03) end = open.a;             // the cell before the opened one stops at its junction
      if (mine && x >= open.a - 1e-6) break;                                    // beyond it the fibre is cut away: the junction's face lies open
      const a = Math.max(x, X0), b = Math.min(end, X1);
      if (b - a > 0.01) {
        const r = R * (0.94 + rand() * 0.1);
        cells.push(cell(r, b - a - 0.003, (a + b) / 2, y, z));
        if (i === 4) cellAt.set((a + b) / 2, y + r * 0.6, z + r * 0.8);
      }
      if (end < X1 - 0.01 && end > X0 + 0.01) { disc(end, y, z); if (i === 7 && Math.abs(end) < 0.07) discAt.set(end, y + R * 0.5, z + R * 0.85); }
      x = end;
    }
  });
  // branches: short oblique cells that tie one fibre to the next, which makes the tissue one mesh of cells
  for (const [i, j, x] of [[1, 2, -0.075], [4, 5, 0.05], [7, 8, 0.08], [3, 4, -0.03], [6, 7, -0.085]] as [number, number, number][]) {
    const a = new THREE.Vector3(x - 0.012, rows[i][0], rows[i][1]), b = new THREE.Vector3(x + 0.012, rows[j][0], rows[j][1]);
    const g = new THREE.CylinderGeometry(R * 0.8, R * 0.8, a.distanceTo(b), 14, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    cells.push(g);
  }
  // the opened cell: its membrane on the far side only, and what is inside it
  const len = open.b - open.a, cx = (open.a + open.b) / 2, { y: oy, z: oz } = open;
  const shell = along(new THREE.CylinderGeometry(R, R, len, 28, 12, true, Math.PI * 0.36, Math.PI * 1.04), cx, oy, oz);
  disc(open.a, oy, oz);
  // its label goes to the rim of the opening, where the membrane is seen edge on
  const rim = new THREE.Vector3(), q = new THREE.Vector3(), sp = shell.attributes.position;
  for (let i = 0, best = -Infinity; i < sp.count; i++) { q.fromBufferAttribute(sp, i); const v = q.y + q.z * 0.6 - Math.abs(q.x - (cx - len * 0.28)) * 2; if (v > best) { best = v; rim.copy(q); } }
  const face = along(new THREE.CylinderGeometry(R * 1.035, R * 1.035, 0.0026, 28, 1), open.b + 0.0013, oy, oz);   // the junction at the cut end, face on
  const fibrils: THREE.BufferGeometry[] = [], zlines: THREE.BufferGeometry[] = [], mito: THREE.BufferGeometry[] = [], gaps: THREE.BufferGeometry[] = [];
  const spots: [number, number][] = [[0, 0]];
  for (let k = 0; k < 6; k++) spots.push([Math.cos(k * Math.PI / 3) * R * 0.56, Math.sin(k * Math.PI / 3) * R * 0.56]);
  for (const [dy, dz] of spots) {
    fibrils.push(rod(0.0029, len - 0.004, cx, oy + dy, oz + dz, 10));
    for (let x = open.a + 0.004; x < open.b - 0.003; x += 0.0046) zlines.push(rod(0.0032, 0.0007, x, oy + dy, oz + dz, 10));
  }
  for (let k = 0; k < 34; k++) {
    const t = rand() * Math.PI * 2, r = R * (0.28 + (k % 2) * 0.5), x = open.a + 0.008 + rand() * (len - 0.016);
    mito.push(blob(0.0042, 0.0015, 0.0015, x, oy + Math.cos(t) * r, oz + Math.sin(t) * r));
  }
  for (let k = 0; k < 16; k++) { const t = rand() * Math.PI * 2, r = R * (0.2 + rand() * 0.7); gaps.push(blob(0.0006, 0.0011, 0.0011, open.b + 0.0029, oy + Math.cos(t) * r, oz + Math.sin(t) * r)); }
  const desmo: THREE.BufferGeometry[] = [], tt: THREE.BufferGeometry[] = [], sr: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) { const t = k * 2.4 + 0.4, r = R * (0.35 + 0.5 * ((k * 7) % 5) / 5); desmo.push(blob(0.0007, 0.0021, 0.0013, open.b + 0.0029, oy + Math.cos(t) * r, oz + Math.sin(t) * r)); }
  // T tubules: the membrane runs into the cell at the Z lines, from above, below and behind (the near side is opened)
  const radial = (x: number, t: number, r0: number, r1: number, rad: number) => {
    const a = new THREE.Vector3(x, oy + Math.cos(t) * r0, oz + Math.sin(t) * r0), b = new THREE.Vector3(x, oy + Math.cos(t) * r1, oz + Math.sin(t) * r1);
    const g = new THREE.CylinderGeometry(rad, rad, a.distanceTo(b), 8, 1);
    return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  let nz = 0, ttAt = new THREE.Vector3();
  for (let x = open.a + 0.004; x < open.b - 0.003; x += 0.0046, nz++) {
    if (nz % 3 !== 1) continue;
    for (const t of [0.52, Math.PI * 0.8, Math.PI * 1.2, Math.PI * 1.75]) tt.push(radial(x, t, R * 0.99, R * 0.3, 0.00075));
    if (nz === 4) ttAt.set(x, oy + Math.cos(0.52) * R * 0.86, oz + Math.sin(0.52) * R * 0.86);
  }
  // sarcoplasmic reticulum: a sleeve of fine tubes around one fibril (every fibril has one; one is drawn)
  const [sy, sz] = spots[2], s0 = open.a + 0.004 + 0.0046 * 11, s1 = s0 + 0.0046 * 6, rs = 0.0039;
  for (let x = s0; x <= s1 + 1e-6; x += 0.0046) sr.push(new THREE.TorusGeometry(rs, 0.00062, 6, 20).rotateY(Math.PI / 2).translate(x, oy + sy, oz + sz));
  for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4; sr.push(rod(0.00042, s1 - s0, (s0 + s1) / 2, oy + sy + Math.cos(t) * rs, oz + sz + Math.sin(t) * rs, 6)); }
  const nucleus = blob(0.013, 0.0048, 0.0048, cx + 0.006, oy + 0.0035, oz + 0.004);
  const caps: THREE.BufferGeometry[] = [];
  for (const [y, z, ph] of [[Y0 + 0.012, 0.0125, 0], [Y0 - 0.011, -0.012, 1.7], [Y0 + 0.037, 0.0125, 3.1]] as [number, number, number][]) {
    const pts = []; for (let x = X0; x <= X1 + 1e-6; x += 0.03) pts.push(new THREE.Vector3(x, y + Math.sin(x * 40 + ph) * 0.0016, z + Math.cos(x * 33 + ph) * 0.0016));
    caps.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0031, 8));
  }
  const m = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map((g) => (g.index ? g : g.toNonIndexed()).deleteAttribute('uv')))!;
  const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  return [
    { id: 'micro-cardiac-myocyte', name: 'Cardiac muscle cell (myocyte)', kind: 'cell', cls: 'muscle', color: [0.46, 0.12, 0.11], geometry: m(cells), label: cellAt,
      description: 'A short, branched, striated cell with one central nucleus (sometimes two). Cardiac muscle is involuntary and myogenic: it contracts without a nerve telling it to, at a rate set by the SA node and adjusted by the autonomic nervous system. The cells are joined end to end and by their branches, so the whole wall contracts as one unit (a functional syncytium).' },
    { id: 'micro-intercalated-disc', name: 'Intercalated disc', kind: 'cell junction', cls: 'tendon', color: [0.36, 0.1, 0.13], geometry: m(discs), label: discAt,
      description: 'The stepped junction where two cardiac muscle cells meet end to end; only cardiac muscle has it. It holds two kinds of contact: desmosomes, which rivet the cells together against the pull of contraction, and gap junctions, which let ions pass so that the action potential spreads from cell to cell.' },
    { id: 'micro-disc-face', name: 'Intercalated disc (face)', kind: 'cell junction', cls: 'tendon', color: [0.62, 0.3, 0.3], geometry: face, label: P(open.b + 0.003, oy - R * 0.55, oz + R * 0.6),
      description: 'The same junction seen face on, where the next cell has been cut away. On it are the two kinds of contact: gap junctions (green) and desmosomes (dark).' },
    { id: 'micro-desmosome', name: 'Desmosome', kind: 'cell junction', cls: 'ligament', color: [0.3, 0.1, 0.2], geometry: m(desmo), label: P(open.b + 0.0035, oy + Math.cos(0.4) * R * 0.35, oz + Math.sin(0.4) * R * 0.35),
      description: 'A spot weld between two cells: proteins (cadherins) cross the gap and are anchored inside each cell to intermediate filaments. Desmosomes carry the mechanical load, so that the cells are not pulled apart as they contract. Nothing passes through them: that is the work of the gap junctions.' },
    { id: 'micro-gap-junction', name: 'Gap junction', kind: 'channel', cls: 'nerve', color: [0.25, 0.75, 0.62], geometry: m(gaps), label: P(open.b + 0.003, oy + R * 0.45, oz + R * 0.5),
      description: 'A cluster of channels (connexons) that join the cytoplasm of two cells directly. Ions flow through, so the cells are electrically coupled: an electrical synapse. This is why an impulse that starts at the SA node reaches every cell of the atria and then, through the AV node, of the ventricles.' },
    { id: 'micro-sarcolemma', name: 'Sarcolemma', kind: 'cell membrane', cls: 'heart', color: [0.66, 0.36, 0.34], geometry: shell, open: true, label: rim,
      description: 'The cell membrane of a muscle cell, here opened to show the inside. It carries the action potential, which in cardiac muscle has a long plateau: calcium enters through voltage-gated channels and keeps the cell depolarized. The long refractory period that results stops the heart from being held in a sustained contraction (tetanus).' },
    { id: 'micro-t-tubule', name: 'T tubule', kind: 'membrane', cls: 'heart', color: [0.78, 0.5, 0.46], geometry: m(tt), label: ttAt,
      description: 'A tube of the sarcolemma that runs into the cell (transverse tubule), carrying the action potential deep inside so that every myofibril is reached at once. In cardiac muscle the T tubules lie at the Z lines. The calcium that enters through their voltage-gated channels triggers the release of far more calcium from the sarcoplasmic reticulum: calcium-induced calcium release.' },
    { id: 'micro-sr', name: 'Sarcoplasmic reticulum', kind: 'organelle', cls: 'organ', color: [0.42, 0.6, 0.85], geometry: m(sr), label: P((s0 + s1) / 2 + 0.0023, oy + sy + rs * 0.7, oz + sz + rs * 0.75),
      description: 'The smooth endoplasmic reticulum of a muscle cell, wrapped around each myofibril as a store of calcium (drawn here around one). It releases calcium to start a contraction and pumps it back in, using ATP, to end it. It is less developed in cardiac than in skeletal muscle, so the heart also depends on calcium entering from outside the cell.' },
    { id: 'micro-myofibril', name: 'Myofibril', kind: 'contractile bundle', cls: 'muscle', color: [0.62, 0.2, 0.17], geometry: m(fibrils), label: P(cx - len * 0.22, oy + R * 0.56, oz),
      description: 'A rod of contractile proteins running the length of the cell: thin filaments of actin and thick filaments of myosin, arranged in repeating units (sarcomeres). When calcium binds troponin, tropomyosin moves off the actin, myosin heads bind and pull, and the filaments slide past each other. The regular repeat is what makes the muscle striated.' },
    { id: 'micro-z-line', name: 'Z line', kind: 'sarcomere boundary', cls: 'tendon', color: [0.22, 0.07, 0.08], geometry: m(zlines), label: P(cx + len * 0.1, oy + R * 0.56 + 0.003, oz + 0.001),
      description: 'The boundary of a sarcomere: the thin filaments are anchored here. One sarcomere runs from Z line to Z line. In contraction the Z lines move closer together: the I band and H zone shorten, the A band does not.' },
    { id: 'micro-mitochondrion', name: 'Mitochondrion', kind: 'organelle', cls: 'liver', color: [0.8, 0.45, 0.16], geometry: m(mito), label: P(cx + len * 0.3, oy + R * 0.2, oz + R * 0.75),
      description: 'Cardiac muscle is packed with mitochondria (about a third of the volume of the cell) because it works without rest and makes its ATP almost entirely by aerobic respiration. It tolerates a loss of blood supply poorly: behind a blocked coronary artery, heart muscle begins to die in well under an hour (a heart attack, or myocardial infarction).' },
    { id: 'micro-nucleus', name: 'Nucleus', kind: 'organelle', cls: 'vein', color: [0.34, 0.26, 0.6], geometry: nucleus, label: P(cx + 0.006, oy + 0.008, oz + 0.006),
      description: 'One, in the middle of the cell (skeletal muscle fibres have many, pushed to the edge; smooth muscle cells have one and no striations). Cardiac muscle cells barely divide after birth, so heart muscle that dies is replaced by scar.' },
    { id: 'micro-capillary', name: 'Capillary', kind: 'vessel', cls: 'artery', color: [0.75, 0.1, 0.08], geometry: m(caps), label: P(-0.06, Y0 + 0.012, 0.014),
      description: 'Every cardiac muscle cell lies beside a capillary: the supply of oxygen has to match the demand of all those mitochondria. The blood comes from the coronary arteries, which fill mostly while the heart relaxes (diastole).' },
  ];
}

export const MICRO: MicroScene[] = [
  { key: 'cardiac', title: 'Cardiac muscle', view: [0.7, 0.55, 1], organ: 'Heart', build: cardiac,
    of: (o) => o.system === 'cardiovascular' && o.tissue === 'muscle' && (o.parents.includes('Heart.g') || /ventricle|atrium/i.test(o.name)),
    blurb: 'The muscle of the heart wall, enlarged about a thousand times beside the body. One cell is opened to show what is inside it.' },
];
