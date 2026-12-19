import * as THREE from 'three';
import { blob, rng, merge, V, box, through, type MicroPart, type MicroScene, type Key, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * Skeletal, cardiac and smooth muscle side by side, each opened so that the inside shows: skeletal above, cardiac in the
 * middle, smooth below. In micrometres, then enlarged by one factor. The sizes are those of the three scenes of each
 * tissue (muscle.ts, sarcomere.ts, cardiac.ts, smooth.ts), where their sources are given in full.
 */
const T = {
  /** metres of the scene per micrometre: 2000 times life size */
  U: 2e-3,
  /** a skeletal fibre as drawn, across: a slender one. measured: fibres up to 100 um across (OpenStax Anatomy and Physiology 2e, 10.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle). Drawn 40 so that it sits beside the other two */
  SK_FIBRE: 40,
  /** skeletal sarcomere at rest, its A band; a skeletal nucleus (length, width). measured: as in the Skeletal muscle fibre and Sarcomere scenes: 2.4 um (within 2.0-2.5; human vastus lateralis 2.84 at rest in vivo), thick filaments 1.65 um (PMC5034364); myonuclei 11-25 um long, under the sarcolemma */
  SK_SL: 2.4, A: 1.65, SK_NUC: [12, 4] as [number, number],
  /** cardiac sarcomere; a cardiac cell, width and thickness, and length; its nucleus. measured: as in the Cardiac muscle scene: sarcomere 2.0-2.3 um, cells about 20 um wide and 141-148 um long in human ventricle (PMC2833295; PMC4295200); nuclei 15-16 by 4-5 um (Zach et al. 2016, PMC4978441) */
  CA_SL: 2.0, CA_CELL: [20, 13, 75] as [number, number, number], CA_NUC: [14, 5] as [number, number],
  /** a smooth muscle cell, length and width; its nucleus; a dense body. measured: as in the Smooth muscle scene: cells about 30 to 200 um long (OpenStax 10.8), a few um wide; nucleus cigar-shaped; dense bodies up to 1.5 um (rabbit, Bond and Somlyo 1982) */
  SM_CELL: [130, 7] as [number, number], SM_NUC: [15, 3] as [number, number], DENSE: 0.7,
  /** share of the calcium for a heartbeat that enters from outside, per cent. measured: "Approximately 20 percent of the calcium required for contraction is supplied by the influx of Ca2+ during the plateau phase" (OpenStax Anatomy and Physiology 2e, 19.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/19-2-cardiac-muscle-and-electrical-activity) */
  CA_OUTSIDE: 20,
  /** gap junctions and the intercalated disc as drawn: three times larger than life (plaques up to about 1 um) so that they show; the disc's thickness. Drawn */
  GAP_DRAWN: 2.4, DISC_DRAWN: 1.2,
};

const Y_SK = 62, Y_CA = 0, Y_SM = -58, X0 = -78, X1 = 78;

/** a cylinder along x, the near half (z > 0) taken away, with a flattened cross-section (sy, sz) */
const halfTube = (ry: number, rz: number, x0: number, x1: number, y: number, z = 0, open = true) => new THREE.CylinderGeometry(1, 1, x1 - x0, 32, 1, open, Math.PI / 2, Math.PI).scale(ry, 1, rz).rotateZ(-Math.PI / 2).translate((x0 + x1) / 2, y, z);

function muscletypes() {
  const { U } = T, rand = rng(5);
  // ---- skeletal: one long cylindrical fibre, striated, its many nuclei at the edge under the membrane
  const R = T.SK_FIBRE / 2, skFibre = halfTube(R, R, X0, X1, Y_SK), bands: THREE.BufferGeometry[] = [];
  for (let x = X0 + T.SK_SL / 2; x + T.A / 2 < X1; x += T.SK_SL) bands.push(halfTube(R - 0.5, R - 0.5, x - T.A / 2, x + T.A / 2, Y_SK));
  const skNuc: THREE.BufferGeometry[] = [];
  for (const [x, a] of [[-55, 2.1], [-20, 3.6], [12, 2.5], [44, 4.0], [66, 2.9], [-38, 4.4]] as [number, number][]) skNuc.push(blob(T.SK_NUC[0] / 2, T.SK_NUC[1] / 2, T.SK_NUC[1] / 2, x, Y_SK - Math.sin(a) * (R - 2.2), Math.cos(a) * (R - 2.2), 12));
  // ---- cardiac: short cells joined end to end by stepped intercalated discs, one branching; one nucleus in the middle of each
  const [cw, ct, cl] = T.CA_CELL, cR = cw / 2, cZ = ct / 2, jx = -4;
  const caCells = [halfTube(cR, cZ, X0, jx, Y_CA), halfTube(cR, cZ, jx, X1, Y_CA)];
  const caBands: THREE.BufferGeometry[] = [];
  for (let x = X0 + 1.5; x < X1 - 1; x += T.CA_SL) if (Math.abs(x - jx) > 1.4) caBands.push(halfTube(cR - 0.3, cZ - 0.3, x - 0.6, x + 0.6, Y_CA));
  // the branch: a third cell leaving the junction downwards to the right
  const ang = -0.42, bl = cl * 0.75, branch = new THREE.CylinderGeometry(1, 1, bl, 32, 1, true, Math.PI / 2, Math.PI).scale(cR * 0.85, 1, cZ * 0.85).rotateZ(-Math.PI / 2 + ang).translate(jx + 4 + Math.cos(ang) * bl / 2, Y_CA - 4 + Math.sin(ang) * bl / 2, 0);
  caCells.push(branch);
  for (let s = 3; s < bl - 2; s += T.CA_SL) caBands.push(new THREE.CylinderGeometry(1, 1, 1.2, 24, 1, true, Math.PI / 2, Math.PI).scale(cR * 0.85 - 0.3, 1, cZ * 0.85 - 0.3).rotateZ(-Math.PI / 2 + ang).translate(jx + 4 + Math.cos(ang) * s, Y_CA - 4 + Math.sin(ang) * s, 0));
  // the disc: a stepped plate across the cell where the two cells meet, and a second where the branch leaves
  const disc: THREE.BufferGeometry[] = [], gaps: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) { const y0 = Y_CA - cR + (k * cw) / 4, x = jx + (k % 2 ? 1.6 : -1.6); disc.push(box(x - T.DISC_DRAWN / 2, y0, -cZ, x + T.DISC_DRAWN / 2, y0 + cw / 4, 0.2)); if (k < 3) disc.push(box(Math.min(x, jx + (k % 2 ? -1.6 : 1.6)) - 0.6, y0 + cw / 4 - 0.6, -cZ, Math.max(x, jx + (k % 2 ? -1.6 : 1.6)) + 0.6, y0 + cw / 4 + 0.6, 0.2)); }
  for (const [y, z] of [[-6, -2], [-1, -4.5], [4, -1.5], [7, -3.5]] as [number, number][]) gaps.push(blob(T.GAP_DRAWN / 2, T.GAP_DRAWN / 2, T.GAP_DRAWN / 2, jx + 2.6, Y_CA + y, z, 8));
  const bx = jx + 4 + Math.cos(ang) * (bl - 1), by = Y_CA - 4 + Math.sin(ang) * (bl - 1);
  disc.push(new THREE.CylinderGeometry(1, 1, T.DISC_DRAWN, 24, 1, false, Math.PI / 2, Math.PI).scale(cR * 0.85, 1, cZ * 0.85).rotateZ(-Math.PI / 2 + ang).translate(bx, by, 0));
  const caNuc = [blob(T.CA_NUC[0] / 2, T.CA_NUC[1] / 2, T.CA_NUC[1] / 2, -42, Y_CA, -0.5, 14), blob(T.CA_NUC[0] / 2, T.CA_NUC[1] / 2, T.CA_NUC[1] / 2, 38, Y_CA, -0.5, 14)];
  // ---- smooth: spindle cells, staggered, no striations; dense bodies scattered through them; one nucleus at the middle of each
  const [sl, sw] = T.SM_CELL, prof = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return new THREE.Vector2(Math.max(0.05, (sw / 2) * Math.sin(Math.PI * t) ** 0.75), (t - 0.5) * sl); });
  const smCells: THREE.BufferGeometry[] = [], smNuc: THREE.BufferGeometry[] = [], dense: THREE.BufferGeometry[] = [];
  const at0: [number, number, number][] = [[-14, Y_SM + 8, 0], [24, Y_SM + 3, -1], [-30, Y_SM - 3, -1], [10, Y_SM - 9, 0], [-4, Y_SM + 14, -2], [40, Y_SM + 12, -2]];
  for (const [x, y, z] of at0) {
    smCells.push(new THREE.LatheGeometry(prof, 14, Math.PI / 2, Math.PI).rotateZ(-Math.PI / 2).translate(x, y, z));
    smNuc.push(blob(T.SM_NUC[0] / 2, T.SM_NUC[1] / 2, T.SM_NUC[1] / 2, x, y, z - 0.3, 12));
    for (let k = 0; k < 16; k++) { const u = (rand() - 0.5) * 0.8, rr = (sw / 2) * Math.sin(Math.PI * (u + 0.5)) ** 0.75 * 0.8, a = Math.PI / 2 + rand() * Math.PI; if (Math.abs(u * sl) < T.SM_NUC[0] / 2 + 1) continue; dense.push(blob(T.DENSE / 2 + 0.3, T.DENSE / 2 + 0.3, T.DENSE / 2 + 0.3, x + u * sl, y - Math.sin(a) * rr * rand(), z + Math.cos(a) * rr * rand(), 6)); }
  }
  for (const [x, y] of [[-20, Y_SM + 4.5], [16, Y_SM - 3], [-26, Y_SM - 6], [22, Y_SM + 6.5]] as [number, number][]) gaps.push(blob(T.GAP_DRAWN / 2, T.GAP_DRAWN / 2, T.GAP_DRAWN / 2, x, y, -2.5, 8));

  const lift = 1.25, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-mt-skfibre', name: 'Skeletal muscle fibre', kind: `one long cell · drawn ${um(T.SK_FIBRE)} across`, cls: 'muscle', color: [0.55, 0.18, 0.16], geometry: fin(skFibre), open: true, label: at(V(X0 + 12, Y_SK + R * 0.7, -R * 0.7)),
      clue: 'A very long cylinder made by the fusion of many cells, striped, and moved only when its nerve tells it: under voluntary control.',
      description: 'Skeletal muscle: long cylindrical fibres (up to 30 cm), each formed by the fusion of many myoblasts, striated, voluntary, and driven only by its motor neuron at one end plate. It has T tubules at each junction of A and I bands (two to a sarcomere) and a large sarcoplasmic reticulum. Each fibre is on its own: no gap junctions join fibres, so the nervous system grades force by recruiting units.' },
    { id: 'micro-mt-cacells', name: 'Cardiac muscle cells', kind: `short, branched · about ${cw} by ${ct} µm across, 100–150 µm long`, cls: 'heart', color: [0.62, 0.2, 0.24], geometry: fin(merge(caCells)), open: true, label: at(V(X1 - 15, Y_CA + cR * 0.7, -cZ * 0.7)),
      clue: 'Short, branched, striped cells joined end to end into a network, beating on their own without any nerve, and unable to be tetanised.',
      description: 'Cardiac muscle: short branched cells, striated, involuntary, joined end to end by intercalated discs into a network that contracts as one (a functional syncytium). Pacemaker cells set the rhythm; nerves only change its rate and force. A long action potential with a long refractory period (about 200 ms) stops the heart from being tetanised. T tubules lie at each Z line (one to a sarcomere). Almost wholly aerobic, rich in mitochondria.' },
    { id: 'micro-mt-smcells', name: 'Smooth muscle cells', kind: `spindles · ${um(T.SM_CELL[0])} long, ${um(T.SM_CELL[1])} wide`, cls: 'muscle', color: [0.7, 0.36, 0.32], geometry: fin(merge(smCells)), open: true, label: at(V(40 + T.SM_CELL[0] * 0.3, Y_SM + 12, -2)),
      clue: 'Small tapering cells with no stripes, in sheets in the walls of hollow organs and vessels, contracting slowly and holding tone for hours with little energy.',
      description: 'Smooth muscle: spindle-shaped cells, 30 to 200 µm long, not striated (no sarcomeres), involuntary, in the walls of the gut, airways, vessels, bladder and uterus. No T tubules (the cells are thin; caveolae instead) and a sparse sarcoplasmic reticulum. In single-unit (visceral) muscle, gap junctions couple the cells into a sheet; multiunit muscle (iris, large airways, vas deferens) has few. Smooth muscle can divide (hyperplasia).' },
    { id: 'micro-mt-bands', name: 'Striations (A bands)', kind: `every ${T.SK_SL} µm (skeletal), ${T.CA_SL} µm (cardiac)`, cls: 'muscle', color: [0.28, 0.06, 0.07], geometry: fin(merge([...bands, ...caBands])), open: true, label: at(V(X0 + 30.6, Y_SK - R + 0.5, -2)),
      clue: 'Dark bands repeated a couple of micrometres apart across two of the three tissues, because their contractile units are lined up in register. The third has none.',
      description: 'The dark A bands, where the thick filaments lie, repeated once per sarcomere, in register across the cell: skeletal and cardiac muscle are striated, smooth muscle is not. A resting skeletal sarcomere is longer (about 2.4 µm here, near the plateau of overlap) than a cardiac one at rest (about 2.0 µm), which lies on the ascending limb of the length-tension curve: stretching the heart wall with more filling lengthens its sarcomeres towards the best overlap and raises the force (the Frank–Starling law).' },
    { id: 'micro-mt-sknuc', name: 'Nuclei at the edge (skeletal)', kind: `many · ${T.SK_NUC[0]} by ${um(T.SK_NUC[1])}`, cls: 'vein', color: [0.34, 0.26, 0.62], geometry: fin(merge(skNuc)), label: at(V(-20, Y_SK - Math.sin(3.6) * (R - 2.2), Math.cos(3.6) * (R - 2.2) + 1.5)),
      clue: 'Many in one cell and pressed to its rim, just under the membrane: the mark of a cell made by fusion.',
      description: 'A skeletal fibre has hundreds of nuclei, flattened at its edge under the sarcolemma. On a slide, peripheral nuclei mark skeletal muscle.' },
    { id: 'micro-mt-canuc', name: 'Central nucleus (cardiac)', kind: `one (or two) to a cell · ${T.CA_NUC[0]} by ${um(T.CA_NUC[1])}`, cls: 'vein', color: [0.34, 0.26, 0.62], geometry: fin(merge(caNuc)), label: at(V(38, Y_CA + T.CA_NUC[1] / 2, -0.5)),
      clue: 'One per cell, sometimes two, lying in the middle of the cell rather than at its edge.',
      description: 'A cardiac muscle cell usually has one nucleus (sometimes two), in the middle of the cell. Cardiac cells barely divide after birth, so dead heart muscle is replaced by scar.' },
    { id: 'micro-mt-smnuc', name: 'Central nucleus (smooth)', kind: `one to a cell · ${T.SM_NUC[0]} by ${um(T.SM_NUC[1])}`, cls: 'vein', color: [0.34, 0.26, 0.62], geometry: fin(merge(smNuc)), label: at(V(at0[1][0], at0[1][1], at0[1][2] + 1)),
      clue: 'One, cigar-shaped, at the widest middle part of each tapering cell; it corkscrews when the cell contracts.',
      description: 'One elongated nucleus at the middle of each smooth muscle cell, where it is widest.' },
    { id: 'micro-mt-disc', name: 'Intercalated discs', kind: 'where cardiac cells meet', cls: 'tendon', color: [0.95, 0.85, 0.55], geometry: fin(merge(disc)), label: at(V(jx + 1.6, Y_CA + cR - 2, 0.3)),
      clue: 'Stepped junctions across the striped cells of one tissue only, where one cell meets the next: they hold the cells together and let the impulse pass straight on.',
      description: 'The junctions where cardiac cells meet end to end, stepped like a staircase. Desmosomes and adherens junctions in them hold the cells together against the pull of each beat; gap junctions let ions, and so the action potential, pass directly from cell to cell. Only cardiac muscle has them.' },
    { id: 'micro-mt-gap', name: 'Gap junctions', kind: `drawn ${T.GAP_DRAWN} µm, larger than life`, cls: 'gland', color: [0.4, 0.9, 0.6], geometry: fin(merge(gaps)), label: at(V(16, Y_SM - 3, -1)),
      clue: 'Channels joining the inside of one cell to the next, so that excitation spreads through a sheet or network of cells without a nerve to each. Two of the three tissues have them.',
      description: 'Clusters of connexon channels joining the cytoplasm of neighbouring cells: in the intercalated discs of cardiac muscle, and between the cells of single-unit smooth muscle. They make each tissue contract as a unit. Skeletal fibres have none: each needs its own nerve ending.' },
    { id: 'micro-mt-dense', name: 'Dense bodies', kind: `${um(T.DENSE)}, drawn ${um(T.DENSE + 0.6)}`, cls: 'tendon', color: [0.2, 0.12, 0.12], geometry: fin(merge(dense)), label: at(V(at0[0][0] + 30, at0[0][1], at0[0][2])),
      clue: 'Small dark points scattered through the cells of the unstriped tissue, and on their membrane, where the thin filaments are anchored: they do the job of the Z discs.',
      description: 'Dense bodies anchor the actin filaments of smooth muscle, in the cytoplasm and on the membrane (dense plaques), joined by intermediate filaments: the equivalent of Z discs. Because the filaments run obliquely between them, the cell shortens and twists like a corkscrew.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. The skeletal fibre is a slender one (${T.SK_FIBRE} µm; up to 100 in life); a short piece of each tissue is drawn, opened so that the nuclei show.`,
    `Not to scale: the gap junctions are drawn about three times too large. The filaments, the sarcoplasmic reticulum and the T tubules are not drawn here: see the scene of each tissue.`,
    'Simplified: the cells are smooth tubes and spindles; the striations are rings on the back wall of the opened cells.',
  ];
  return { parts, facts };
}

/**
 * Excitation to contraction in the three, side by side, as motion. A diagram: the sources of calcium and what it binds are
 * the textbook ones; the times are not to scale (stated in `scale`).
 */
const TM = {
  /** a skeletal twitch, ms. measured: "A twitch can last for a few milliseconds or 100 milliseconds" (OpenStax 10.4, as in the Smooth muscle scene) */
  SKELETAL_MS: 100,
  /** a ventricular action potential, ms. computed: APD90 258.5 ms by the O'Hara-Rudy model at 75 a minute (as in the Cardiac muscle scene) */
  CARDIAC_AP_MS: 258.5,
  /** one smooth muscle contraction, s. measured: "a total contraction time of 1 to 3 seconds", about 30 times a skeletal twitch (Guyton and Hall, as in the Smooth muscle scene) */
  SMOOTH_S: [1, 3] as [number, number],
  /** how far each is drawn shortening, and the seconds it plays in. Drawn */
  SHORTENING_DRAWN: 0.08, SHOWN: 24,
};
function compare(): Motion {
  const s = TM.SHORTENING_DRAWN, fat = 1 / Math.sqrt(1 - s);
  const sq = (a: number, b: number, c: number, d: number): Key[] => [{ at: 0, scale: 1 }, { at: a, scale: 1 }, { at: b, scale: [1 - s, fat, fat] }, { at: c, scale: [1 - s, fat, fat] }, { at: d, scale: 1 }, { at: 1, scale: 1 }];
  const sk = sq(0.42, 0.47, 0.5, 0.56), ca = sq(0.43, 0.52, 0.58, 0.68), sm = sq(0.5, 0.7, 0.84, 0.97);
  const tint = (a: number, b: number, c: Vec3, m = 0.5): Key[] => [{ at: 0, color: c, tint: 0 }, { at: a, color: c, tint: 0 }, { at: a + 0.03, color: c, tint: m }, { at: b, color: c, tint: m }, { at: Math.min(1, b + 0.06), color: c, tint: 0 }];
  const mix = (a: Key[], b: Key[]) => [...a, ...b].sort((x, y) => x.at - y.at);
  const R = T.SK_FIBRE / 2, cR = T.CA_CELL[0] / 2;
  // calcium: skeletal from its reticulum inside the fibre; cardiac a little from outside, then much more from its reticulum; smooth from outside
  const inside = (y: number, r: number, n: number, x0: number, x1: number): Vec3[][] => Array.from({ length: n }, (_, k) => { const x = x0 + ((x1 - x0) * k) / (n - 1), a = 1.9 + (k % 5) * 0.6; return [[x, y - Math.sin(a) * r * 0.85, Math.cos(a) * r * 0.85], [x + 0.6, y - Math.sin(a) * r * 0.3, Math.cos(a) * r * 0.3]] as Vec3[]; });
  const fromOut = (y: number, r: number, n: number, x0: number, x1: number): Vec3[][] => Array.from({ length: n }, (_, k) => { const x = x0 + ((x1 - x0) * k) / (n - 1), up = k % 2 ? 1 : -1; return [[x, y + up * (r + 6), -1], [x, y + up * r * 0.3, -1.5]] as Vec3[]; });
  const piv = (y: number): Vec3 => [0, y, 0];
  const tension = (a: number, b: number, c: number, d: number) => through([[0, 0], [a, 0], [b, 100], [c, 100], [d, 0], [1, 0]], 160);
  return {
    kind: 'schematic', seconds: TM.SMOOTH_S[1], shown: TM.SHOWN, loop: true, uneven: true, span: 'One contraction of each',
    units: { per: T.U, origin: [0, 1.25, 0] },
    note: 'A diagram comparing the three: where the calcium for contraction comes from, what it binds, and how long each contraction lasts relative to the others. The order of events is the textbook one; the dots (calcium ions, thousands of times too large), their paths, the colours and how far each shortens (8%) are drawn.',
    scale: `Not to one scale: a skeletal twitch lasts up to about ${TM.SKELETAL_MS} ms, a ventricular action potential about ${Math.round(TM.CARDIAC_AP_MS)} ms (so its contraction lasts about as long), and a smooth muscle contraction ${TM.SMOOTH_S[0]} to ${TM.SMOOTH_S[1]} s. The order in which they relax is right; the skeletal and cardiac steps are stretched so that they can be followed.`,
    phases: [
      { at: 0, name: 'Three kinds of muscle', look: ['Skeletal muscle fibre', 'Cardiac muscle cells', 'Smooth muscle cells'],
        text: 'Skeletal: long, striated, many nuclei at the edge, voluntary. Cardiac: short, branched, striated, one central nucleus, joined by intercalated discs, involuntary and self-exciting. Smooth: spindle cells, not striated, one central nucleus, involuntary, in the walls of hollow organs.' },
      { at: 0.12, name: 'What excites each', look: ['Intercalated discs', 'Gap junctions'],
        text: 'Skeletal: only its motor neuron, by acetylcholine on nicotinic receptors at one end plate per fibre. Cardiac: the action potential arrives through gap junctions in the intercalated discs from the neighbouring cell, set going by the pacemaker. Smooth: autonomic varicosities, hormones, stretch, or pacemaker cells, spreading through gap junctions in single-unit muscle.' },
      { at: 0.24, name: 'Where the calcium comes from',
        text: `Skeletal: entirely from its sarcoplasmic reticulum; the voltage sensor in the T tubule (DHP receptor) pulls the ryanodine receptor open mechanically. Cardiac: about ${T.CA_OUTSIDE}% enters from outside through L-type channels during the plateau, and that calcium triggers release of the rest from the reticulum (calcium-induced calcium release). Smooth: mostly from outside, through voltage- and ligand-gated channels, with some from a sparse reticulum.` },
      { at: 0.36, name: 'What calcium binds: troponin or calmodulin', look: ['Striations (A bands)', 'Dense bodies'],
        text: 'In skeletal and cardiac muscle Ca²⁺ binds troponin C on the thin filament; tropomyosin moves off the myosin-binding sites of actin. Smooth muscle has no troponin: Ca²⁺ binds calmodulin, which switches on myosin light-chain kinase; the kinase phosphorylates myosin, and only then do the heads pull. Striated muscle is regulated on the thin filament, smooth muscle on the thick.' },
      { at: 0.46, name: 'Contraction: fast, longer, slow',
        text: 'The skeletal fibre twitches and relaxes first; the cardiac cells hold their contraction through the long plateau of their action potential and cannot be tetanised (the refractory period lasts nearly as long as the contraction); the smooth cells shorten slowly, twisting between their dense bodies, and can hold tone with latch-bridges at little cost in ATP.' },
      { at: 0.72, name: 'Relaxation',
        text: 'Calcium is pumped back into the reticulum by SERCA (and, in cardiac and smooth muscle, also out of the cell by the Na⁺/Ca²⁺ exchanger and a Ca²⁺ pump). Troponin lets go, or myosin light-chain phosphatase removes the phosphate. Relaxation, like contraction, uses ATP.' },
    ],
    tracks: [
      { kind: 'trace', title: `Tension of each (shapes drawn, not to one scale)`, x: { label: 'Time', unit: 'not to scale', min: 0, max: 1 }, y: { label: 'tension', unit: '% of its own peak', min: 0, max: 110 },
        series: [{ name: 'Skeletal', color: '#e0a458', values: tension(0.42, 0.47, 0.5, 0.56) }, { name: 'Cardiac', color: '#ff7a8a', values: tension(0.43, 0.52, 0.58, 0.68) }, { name: 'Smooth', color: '#7fc4ff', values: tension(0.5, 0.7, 0.84, 0.97) }] },
      { kind: 'readout', items: [
        { label: 'Skeletal: Ca²⁺ from', unit: '', text: 'SR only' }, { label: 'binds', unit: '', text: 'troponin C' },
        { label: 'Cardiac: Ca²⁺ from', unit: '', text: `${T.CA_OUTSIDE}% outside + SR` }, { label: 'binds', unit: '', text: 'troponin C' },
        { label: 'Smooth: Ca²⁺ from', unit: '', text: 'mostly outside' }, { label: 'binds', unit: '', text: 'calmodulin' },
      ], note: `Textbook facts (OpenStax 10.7, 10.8 and 19.2); the ${T.CA_OUTSIDE}% is OpenStax's figure.` },
      { kind: 'keys', part: 'Skeletal muscle fibre', glow: 0.4, pivot: piv(Y_SK), keys: mix(sk, tint(0.12, 0.5, [1, 0.6, 0.25])) },
      { kind: 'keys', part: 'Nuclei at the edge (skeletal)', pivot: piv(Y_SK), keys: sk },
      { kind: 'keys', part: 'Cardiac muscle cells', glow: 0.4, pivot: piv(Y_CA), keys: mix(ca, tint(0.14, 0.58, [1, 0.5, 0.35])) },
      { kind: 'keys', part: 'Central nucleus (cardiac)', pivot: piv(Y_CA), keys: ca },
      { kind: 'keys', part: 'Intercalated discs', glow: 0.8, pivot: piv(Y_CA), keys: mix(ca, tint(0.12, 0.24, [1, 1, 0.6], 0.8)) },
      { kind: 'keys', part: 'Smooth muscle cells', glow: 0.4, pivot: piv(Y_SM), keys: mix(sm, tint(0.16, 0.84, [1, 0.6, 0.3])) },
      { kind: 'keys', part: 'Central nucleus (smooth)', pivot: piv(Y_SM), keys: sm },
      { kind: 'keys', part: 'Dense bodies', glow: 0.6, pivot: piv(Y_SM), keys: mix(sm, tint(0.36, 0.84, [1, 0.9, 0.5])) },
      { kind: 'keys', part: 'Gap junctions', glow: 1.2, keys: tint(0.12, 0.24, [0.6, 1, 0.75], 0.9) },
      { kind: 'flow', name: 'Ca²⁺ from the sarcoplasmic reticulum', paths: [...inside(Y_SK, R, 24, X0 + 10, X1 - 10), ...inside(Y_CA, cR, 14, X0 + 8, X1 - 8)], count: 260, radius: 0.55, colors: [[0.75, 0.95, 1]], spread: 1.5, emit: [0.26, 0.34], life: 0.05, hold: 0.5 },
      { kind: 'flow', name: 'Ca²⁺ from outside the cell', paths: [...fromOut(Y_CA, cR, 8, X0 + 10, X1 - 10), ...fromOut(Y_SM, T.SM_CELL[1] / 2 + 6, 14, -60, 60)], count: 160, radius: 0.55, colors: [[1, 0.95, 0.5]], spread: 1.5, emit: [0.24, 0.32], life: 0.05, hold: 0.7 },
    ] as Track[],
  };
}

export const scene: MicroScene = {
  key: 'muscletypes', title: 'Skeletal, cardiac and smooth muscle compared', view: [0.25, 0.2, 1], study: ['muscular'], build: muscletypes, motion: compare(),
  names: ["Skeletal muscle fibre", "Cardiac muscle cells", "Smooth muscle cells", "Striations (A bands)", "Nuclei at the edge (skeletal)", "Central nucleus (cardiac)", "Central nucleus (smooth)", "Intercalated discs", "Gap junctions", "Dense bodies"],
  of: () => false,
  blurb: 'The three kinds of muscle side by side, opened: striations or none, where the nuclei lie, intercalated discs and gap junctions, dense bodies; and in motion, where each takes its calcium from, troponin against calmodulin, and how long each contraction lasts.',
};
