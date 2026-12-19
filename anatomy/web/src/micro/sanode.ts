import * as THREE from 'three';
import { blob, merge, V, tube, rng, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * One pacemaker cell of the sinoatrial node, and the pacemaker potential it makes. Lengths are in micrometres and are
 * then enlarged by one factor, so the cell keeps its true proportions; the channels and receptors on its surface are
 * drawn as patches about a hundred times too large (a channel is about 10 nm across) and are marked so.
 *
 * The motion is computed: the voltage and every current drawn come from running a published model of the human sinus
 * node cell (Fabbri, Fantini, Wilders and Severi 2017), in three conditions (on its own, with acetylcholine, with
 * isoprenaline). Nothing in the trace is drawn by hand. How the numbers were made is set out in the README (under
 * "Scenes whose motion is computed from a published model") and in LICENSES.md: the model's CellML file from the
 * Physiome Model Repository was read, two things that stopped the parser were repaired without touching any equation
 * or parameter, it was exported to C and stepped forward (forward Euler, 1 µs) for 46 s in each condition, and the
 * last complete cycle, maximum diastolic potential to maximum diastolic potential, was sampled 81 times. The run
 * reproduces the paper's own table (cycle length 813 against 814 ms, and the same maximum diastolic potential,
 * overshoot, diastolic depolarisation rate and (dV/dt)max).
 */
const S = {
  /** metres of the scene per micrometre: 4000 times life size */
  U: 0.004,
  /** the cell: long, and across. measured: the model's own cell is a cylinder of length 67 µm and radius 3.9 µm, with a membrane capacitance of 57 pF, taken by its authors from isolated human sinus node cells (Fabbri et al. 2017, J Physiol 595:2365, model parameters L_cell, R_cell, C; https://pmc.ncbi.nlm.nih.gov/articles/PMC5374121/). Its true shape is spindle-like, which the cylinder of the model is not: drawn spindle-shaped */
  LEN: 67, RAD: 3.9,
  /** membrane capacitance, picofarads: the currents are divided by it to give the densities in the graph. measured: C = 5.7e-5 µF (Fabbri et al. 2017, model parameter C) */
  CAP_PF: 57,
  /** nucleus: long and across. reference: a single central oval nucleus in a nodal cell; the proportions here are drawn to fit the cell */
  NUCLEUS: [11, 3.4] as [number, number],
  /** a mitochondrion: across and long. measured: 0.5-1 µm by 1-2 µm in heart muscle (as in the cardiac muscle scene, PMC4295200) */
  MITO: [0.7, 1.6] as [number, number],
  /** a myofibril, across. measured: myofibrils 1-2 µm across in striated muscle (Al-Khayat 2013, PMC3963759). A nodal cell has few, thin and scattered, not in register: drawn at half the lower figure */
  FIBRIL: 0.5,
  /** a patch of channels drawn on the surface: across. A drawing: a real channel is about 10 nm, so these are about a hundred times too large */
  PATCH_DRAWN: 1.1,
  /** the neighbouring atrial cell, across: it is a working cell, wider than the nodal one. measured: human ventricular cells about 20 µm wide (PMC2833295, as in the cardiac muscle scene); atrial cells are narrower, about 10-12 µm: drawn at 11 */
  ATRIAL: 11,
};

/**
 * The pacemaker cycle, computed from the model named above. Voltage in millivolts; currents as densities in
 * picoamperes per picofarad (the current of the model divided by its 57 pF), which is how the paper gives them.
 * 81 samples over one cycle, from one maximum diastolic potential to the next.
 */
const RUN = {
  /** cycle length on its own, with 10 nmol/L acetylcholine, and with 1 µmol/L isoprenaline: milliseconds. computed: 813.4, 1027.2 and 638.7 ms (our run of the model of Fabbri et al. 2017; its own paper gives 814 ms on its own, a fall in rate of 20.8 % with the acetylcholine and a rise of 27.9 % with the isoprenaline, against our 20.3 % and 27.2 %) */
  CL: [813.4, 1027.2, 638.7] as [number, number, number],
  /** maximum diastolic potential, the top of the spike, and the take-off (where the upstroke passes 0.5 V/s), millivolts. computed: −58.9, +26.4 and −32.0 mV (our run; the paper's table gives −58.9 and +26.4) */
  MDP: -58.9, PEAK: 26.4, TAKEOFF: -32.0,
  /** how fast the cell drifts up in the first 100 ms after the maximum diastolic potential (the diastolic depolarisation rate), mV/s, on its own, with acetylcholine, with isoprenaline. computed: 48.0, 43.5 and 51.9 (our run; the paper gives 48.1 on its own and a fall of 9.8 % with acetylcholine, against our 9.4 %) */
  DDR: [48.0, 43.5, 51.9] as [number, number, number],
  /** the steepest rise of the upstroke, volts per second, in the three conditions. computed: 7.47, 7.06 and 12.28 (our run; the paper gives 7.4 on its own) */
  DVDT: [7.47, 7.06, 12.28] as [number, number, number],
  /** the largest density each current reaches on its own, pA/pF (inward negative). computed: funny current −0.02, T-type calcium −0.08, L-type calcium −6.32, rapid potassium +1.56, sodium-calcium exchange −1.59 (our run, read at 0.1 ms; the graph is sampled 81 times over the cycle and so clips the narrow calcium spike) */
  PEAKS: { f: -0.02, caT: -0.08, caL: -6.32, kr: 1.56, naca: -1.59 },
  /** the L-type calcium current with 1 µmol/L isoprenaline, pA/pF at its largest. computed: −10.38 (our run) */
  CAL_ISO: -10.38,
  /** the outward potassium current acetylcholine opens, pA/pF at its largest. computed: +0.19 with 10 nmol/L acetylcholine, none without it (our run) */
  KACH: 0.19,
  /** the bath the model sits in, mmol/L: sodium, potassium and calcium outside, potassium inside. measured: Nao 140, Ko 5.4, Cao 1.8, Ki 140 mM (Fabbri et al. 2017, model component Ionic_values) */
  BATH: [140, 5.4, 1.8, 140] as number[],
};
// the computed cycles: millivolts and pA/pF, 81 samples each, written by the run described above
const C_V = [-58.9, -58.7, -58.4, -58, -57.5, -57, -56.4, -55.8, -55.2, -54.6, -54, -53.4, -52.9, -52.4, -52, -51.6, -51.2, -50.8, -50.5, -50.2, -49.9, -49.6, -49.3, -49, -48.8, -48.6, -48.3, -48.1, -47.9, -47.7, -47.4, -47.2, -47, -46.8, -46.6, -46.4, -46.2, -46, -45.8, -45.6, -45.3, -45.1, -44.9, -44.7, -44.4, -44.2, -44, -43.7, -43.4, -43.1, -42.8, -42.5, -42.1, -41.7, -41.2, -40.7, -40.1, -39.4, -38.4, -37.1, -35.1, -31.3, -10.9, 22.1, 25.9, 26.3, 25.2, 22.9, 19.9, 16.3, 12, 7.1, 1.3, -5.4, -13.8, -26, -41.2, -52.4, -57.2, -58.6, -58.9];
const C_IF = [-0.01, -0.012, -0.014, -0.015, -0.017, -0.018, -0.019, -0.02, -0.021, -0.021, -0.022, -0.022, -0.022, -0.023, -0.023, -0.023, -0.023, -0.023, -0.023, -0.023, -0.023, -0.023, -0.022, -0.022, -0.022, -0.022, -0.022, -0.022, -0.021, -0.021, -0.021, -0.021, -0.02, -0.02, -0.02, -0.02, -0.019, -0.019, -0.019, -0.018, -0.018, -0.018, -0.017, -0.017, -0.017, -0.016, -0.016, -0.016, -0.015, -0.015, -0.014, -0.014, -0.014, -0.013, -0.013, -0.012, -0.011, -0.011, -0.01, -0.009, -0.008, -0.005, 0.005, 0.017, 0.014, 0.011, 0.008, 0.006, 0.004, 0.003, 0.002, 0.001, 0.001, 0.001, 0, 0, -0.001, -0.003, -0.005, -0.008, -0.01];
const C_ICAT = [-0.055, -0.062, -0.068, -0.073, -0.076, -0.078, -0.08, -0.08, -0.08, -0.079, -0.077, -0.074, -0.072, -0.069, -0.066, -0.063, -0.061, -0.058, -0.056, -0.054, -0.052, -0.051, -0.049, -0.048, -0.046, -0.045, -0.044, -0.042, -0.041, -0.04, -0.039, -0.038, -0.037, -0.036, -0.035, -0.034, -0.034, -0.033, -0.032, -0.031, -0.03, -0.029, -0.028, -0.027, -0.027, -0.026, -0.025, -0.024, -0.023, -0.022, -0.021, -0.02, -0.019, -0.018, -0.017, -0.016, -0.014, -0.013, -0.011, -0.009, -0.006, -0.003, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -0.006, -0.019, -0.033, -0.045, -0.055];
const C_ICAL = [-0.001, -0.002, -0.002, -0.002, -0.003, -0.003, -0.004, -0.004, -0.005, -0.006, -0.007, -0.008, -0.009, -0.01, -0.011, -0.013, -0.014, -0.015, -0.016, -0.017, -0.019, -0.02, -0.021, -0.022, -0.023, -0.025, -0.026, -0.027, -0.028, -0.03, -0.031, -0.032, -0.034, -0.035, -0.037, -0.038, -0.04, -0.042, -0.043, -0.045, -0.047, -0.049, -0.051, -0.053, -0.056, -0.059, -0.061, -0.065, -0.068, -0.072, -0.076, -0.081, -0.087, -0.094, -0.102, -0.112, -0.126, -0.145, -0.173, -0.219, -0.313, -0.607, -5.785, -1.486, -0.883, -0.66, -0.554, -0.497, -0.466, -0.449, -0.443, -0.445, -0.451, -0.449, -0.366, -0.111, -0.011, -0.002, -0.001, -0.001, -0.001];
const C_IKR = [0.144, 0.129, 0.124, 0.121, 0.12, 0.118, 0.117, 0.116, 0.115, 0.114, 0.113, 0.112, 0.111, 0.11, 0.109, 0.108, 0.107, 0.106, 0.105, 0.104, 0.103, 0.102, 0.101, 0.099, 0.098, 0.097, 0.096, 0.095, 0.094, 0.094, 0.093, 0.092, 0.091, 0.09, 0.089, 0.089, 0.088, 0.087, 0.087, 0.086, 0.086, 0.085, 0.085, 0.084, 0.084, 0.083, 0.083, 0.083, 0.083, 0.083, 0.083, 0.083, 0.083, 0.084, 0.084, 0.085, 0.086, 0.088, 0.09, 0.092, 0.096, 0.102, 0.108, 0.296, 0.313, 0.308, 0.326, 0.361, 0.413, 0.483, 0.576, 0.695, 0.845, 1.032, 1.261, 1.517, 1.445, 0.837, 0.366, 0.193, 0.144];
const A_V = [-58.7, -58.5, -58.1, -57.5, -56.9, -56.3, -55.6, -54.9, -54.2, -53.6, -53.1, -52.6, -52.1, -51.7, -51.3, -50.9, -50.6, -50.3, -50, -49.8, -49.5, -49.3, -49.1, -48.9, -48.6, -48.4, -48.2, -48.1, -47.9, -47.7, -47.5, -47.3, -47.2, -47, -46.8, -46.6, -46.5, -46.3, -46.1, -46, -45.8, -45.6, -45.5, -45.3, -45.1, -44.9, -44.7, -44.6, -44.4, -44.2, -43.9, -43.7, -43.5, -43.2, -43, -42.7, -42.4, -42, -41.6, -41.2, -40.7, -40.1, -39.3, -38.2, -36.7, -34, -26, 18.9, 23.5, 22.5, 19.7, 15.6, 10.6, 4.6, -2.6, -11.7, -26, -44.5, -55.3, -58.3, -58.7];
const A_IKACH = [0.006, 0.006, 0.006, 0.007, 0.007, 0.008, 0.008, 0.008, 0.009, 0.009, 0.009, 0.01, 0.01, 0.01, 0.01, 0.01, 0.011, 0.011, 0.011, 0.011, 0.011, 0.011, 0.011, 0.011, 0.011, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.012, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.014, 0.014, 0.014, 0.014, 0.015, 0.015, 0.016, 0.017, 0.023, 0.165, 0.183, 0.154, 0.12, 0.09, 0.067, 0.049, 0.035, 0.023, 0.014, 0.008, 0.006, 0.005, 0.006];
const I_V = [-57.4, -57.3, -56.9, -56.5, -56, -55.5, -55, -54.5, -54, -53.5, -53.1, -52.8, -52.4, -52.1, -51.8, -51.5, -51.3, -51, -50.8, -50.6, -50.3, -50.1, -49.9, -49.8, -49.6, -49.4, -49.2, -49, -48.8, -48.7, -48.5, -48.3, -48.1, -48, -47.8, -47.6, -47.4, -47.2, -47.1, -46.9, -46.7, -46.5, -46.3, -46, -45.8, -45.6, -45.3, -45, -44.7, -44.4, -44, -43.5, -43, -42.4, -41.5, -40.3, -38.2, -32.6, 16.5, 26.2, 28.2, 28.1, 26.5, 24, 21, 17.7, 14.2, 10.4, 6.4, 2.1, -2.5, -7.4, -12.7, -18.3, -24.8, -34.4, -45, -52.3, -55.8, -57.1, -57.4];
const I_ICAL = [-0.001, -0.001, -0.001, -0.001, -0.002, -0.002, -0.003, -0.003, -0.004, -0.004, -0.005, -0.006, -0.007, -0.007, -0.008, -0.009, -0.01, -0.011, -0.012, -0.013, -0.013, -0.014, -0.015, -0.016, -0.017, -0.018, -0.019, -0.021, -0.022, -0.023, -0.024, -0.025, -0.027, -0.028, -0.03, -0.031, -0.033, -0.035, -0.037, -0.039, -0.041, -0.044, -0.047, -0.05, -0.053, -0.057, -0.061, -0.066, -0.072, -0.079, -0.088, -0.099, -0.114, -0.136, -0.171, -0.235, -0.395, -1.415, -3.315, -1.452, -1.025, -0.844, -0.766, -0.734, -0.723, -0.719, -0.719, -0.721, -0.726, -0.733, -0.742, -0.752, -0.761, -0.748, -0.56, -0.129, -0.013, -0.002, -0.001, -0.001, -0.001];

function sanode() {
  const { U, LEN, RAD } = S, rand = rng(29), half = LEN / 2;
  /** the cell: a spindle about the x axis, its ends drawn out */
  const body = (r: number, len: number, seg = 22) => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= seg; i++) { const t = i / seg, x = -len / 2 + t * len; pts.push(new THREE.Vector2(Math.max(1e-4, r * Math.sin(Math.PI * t) ** 0.55), x)); }
    return new THREE.LatheGeometry(pts, 18).rotateZ(-Math.PI / 2);
  };
  const cell = body(RAD, LEN);
  const nucleus = blob(S.NUCLEUS[0] / 2, S.NUCLEUS[1] / 2, S.NUCLEUS[1] / 2, 0, 0, 0, 14);
  // a few thin myofibrils, not in register: a nodal cell is poor in them
  const fibrils: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2, rr = RAD * 0.52, y = Math.cos(a) * rr, z = Math.sin(a) * rr, x0 = -half * (0.55 + rand() * 0.3), x1 = half * (0.5 + rand() * 0.35);
    fibrils.push(tube([V(x0, y * 0.8, z * 0.8), V(x0 / 2, y, z), V(x1 / 2, y * 0.9, z * 1.05), V(x1, y * 0.7, z * 0.8)], S.FIBRIL / 2, 6, 3));
  }
  // mitochondria scattered along it
  const mitos: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 18; k++) {
    const a = rand() * Math.PI * 2, rr = RAD * (0.2 + rand() * 0.45), x = (rand() - 0.5) * LEN * 0.82;
    mitos.push(blob(S.MITO[1] / 2, S.MITO[0] / 2, S.MITO[0] / 2, 0, 0, 0, 8).rotateZ(rand() * 0.6 - 0.3).translate(x, Math.cos(a) * rr, Math.sin(a) * rr));
  }
  // the store of calcium just under the surface: short tubes (the "calcium clock")
  const sr: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) {
    const a = rand() * Math.PI * 2, rr = RAD * 0.82, x = (rand() - 0.5) * LEN * 0.8, len = 2 + rand() * 3;
    sr.push(tube([V(x - len / 2, Math.cos(a) * rr, Math.sin(a) * rr), V(x, Math.cos(a + 0.2) * rr, Math.sin(a + 0.2) * rr), V(x + len / 2, Math.cos(a + 0.35) * rr, Math.sin(a + 0.35) * rr)], 0.18, 5, 3));
  }
  /** a patch of one kind of channel or receptor on the surface: `n` of them, spread along the stretch from x0 to x1 */
  const patch = (n: number, x0: number, x1: number, seed: number): { g: THREE.BufferGeometry; at: THREE.Vector3[] } => {
    const r2 = rng(seed), out: THREE.BufferGeometry[] = [], at: THREE.Vector3[] = [], p = S.PATCH_DRAWN / 2;
    for (let k = 0; k < n; k++) {
      const x = x0 + ((k + 0.5) / n) * (x1 - x0), a = -0.9 + r2() * 1.8, rr = RAD * Math.sin((Math.PI * (x + half)) / LEN) ** 0.55;
      const y = Math.cos(a) * rr, z = Math.sin(a) * rr, c = V(x, y * 1.02, z * 1.02);
      out.push(blob(p, p, p * 0.7, c.x, c.y, c.z, 8)); at.push(c.clone().multiplyScalar(1).add(V(0, y > 0 ? p : -p, z > 0 ? p : -p)));
    }
    return { g: merge(out), at };
  };
  const hcn = patch(9, -half * 0.9, -half * 0.1, 3), cat = patch(6, -half * 0.05, half * 0.35, 11), cal = patch(7, half * 0.3, half * 0.92, 5);
  const kr = patch(7, -half * 0.55, half * 0.55, 17), girk = patch(4, -half * 0.75, -half * 0.3, 23), beta = patch(3, half * 0.1, half * 0.6, 31);
  const ncx = patch(5, -half * 0.3, half * 0.2, 41);
  // the neighbouring atrial cell, joined end to end
  const neighbour = body(S.ATRIAL / 2, LEN * 0.8).translate(LEN * 0.96, 0, 0);
  const junction = new THREE.CylinderGeometry(RAD * 0.5, RAD * 0.5, 0.5, 18).rotateZ(Math.PI / 2).translate(half + 0.3, 0, 0);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, dr = 'drawn about 100 times too large';
  const parts: MicroPart[] = [
    { id: 'micro-san-cell', name: 'Pacemaker cell', kind: `${um(LEN)} long, ${um(2 * RAD)} across · ${S.CAP_PF} pF`, cls: 'muscle', color: [0.62, 0.3, 0.3], geometry: fin(cell), label: at(V(-half * 0.55, RAD, 0)),
      clue: 'A small, pale heart muscle cell in the wall of the right atrium that never rests at a steady voltage: it drifts upward until it fires, over and over, and so sets the rate of the whole heart.',
      description: `A cell of the sinoatrial node: smaller and paler than a working heart muscle cell, poor in myofibrils, and with no stable resting potential. Between beats its voltage drifts up from about ${RUN.MDP} mV (the maximum diastolic potential) until it reaches threshold near ${RUN.TAKEOFF} mV and fires. Its upstroke is carried by calcium, not sodium, so it is slow: about ${RUN.DVDT[0]} V/s here, against several hundred in a working ventricular cell. On its own the model fires every ${Math.round(RUN.CL[0])} ms, ${(60000 / RUN.CL[0]).toFixed(1)} times a minute; in the body the whole node, freed of its nerves, beats faster (about 100 a minute in a young adult), and the vagus holds the resting rate near 75. The cell drawn is the one the model describes: ${um(LEN)} long and ${um(2 * RAD)} across, ${S.CAP_PF} pF of membrane.` },
    { id: 'micro-san-hcn', name: 'Funny channels (HCN4)', kind: `the funny current I\u0066 · ${dr}`, cls: 'organ', color: [0.64, 0.505, 0.135], geometry: fin(hcn.g), label: at(hcn.at[2]),
      clue: 'They open when the cell is made more negative, the reverse of most voltage-gated pores, which is why the current through them was given a nickname. Sodium comes in and the slow drift upward begins.',
      description: `HCN4 channels: they open on hyperpolarisation, not on depolarisation, which is why the current through them was named "funny" (I\u0066). They are mixed cation channels; near the maximum diastolic potential the net flow is inward (mostly Na\u207A), and it begins the slow drift upward. They are the target of ivabradine, a drug that slows the sinus rate without weakening contraction (its main side effect, flashes of light, comes from the same channels in the retina). Their gate is opened further by cAMP binding directly to the channel, which is how adrenaline and noradrenaline speed the heart and acetylcholine slows it. In this human model the current is small: at most ${RUN.PEAKS.f} pA/pF over the cycle, far less than in the rabbit cells the earlier models were built from.` },
    { id: 'micro-san-cat', name: 'T-type calcium channels', kind: `transient, low threshold · ${dr}`, cls: 'organ', color: [0.303, 0.539, 0.64], geometry: fin(cat.g), label: at(cat.at[1]),
      clue: 'They open at voltages too negative for the other kind of its ion, close quickly, and so take over the drift upward in its second half and carry the cell to threshold.',
      description: `Cav3.1 channels. They open at more negative voltages than the L-type channels (a low threshold) and close quickly (transient), so they carry the later part of the slow drift and bring the cell to threshold. Their peak here is ${RUN.PEAKS.caT} pA/pF. In the same stretch calcium leaks from the store under the membrane and is traded out by the sodium-calcium exchanger, which adds inward current too: the "calcium clock" that runs alongside the channel clock.` },
    { id: 'micro-san-cal', name: 'L-type calcium channels', kind: `the upstroke · ${dr}`, cls: 'organ', color: [0.135, 0.337, 0.64], geometry: fin(cal.g), label: at(cal.at[3]),
      clue: 'They carry the spike itself in this cell. In a working heart muscle cell the same kind only holds the plateau, because there sodium does the upstroke. Verapamil blocks them.',
      description: `Cav1.3 and Cav1.2 channels (long-lasting, high threshold). In a nodal cell these carry the upstroke: there are almost no working sodium channels at this voltage, so the spike is a calcium spike, which is why it rises at only about ${RUN.DVDT[0]} V/s and why calcium-channel blockers such as verapamil and diltiazem slow the heart and the AV node. Peak here ${RUN.PEAKS.caL} pA/pF, rising to ${RUN.CAL_ISO} pA/pF with isoprenaline.` },
    { id: 'micro-san-kr', name: 'Potassium channels (Kv11.1)', kind: `the repolarising current I\u2096\u1d63 · ${dr}`, cls: 'organ', color: [0.414, 0.64, 0.339], geometry: fin(kr.g), label: at(kr.at[5]),
      clue: 'They open late in the spike and let the main ion of the inside of a cell out, which brings the voltage back down to its most negative point. As they then close, the drift upward can begin again.',
      description: `The rapid delayed-rectifier channels (hERG, Kv11.1) carry I\u2096\u1d63, the main repolarising current of the nodal cell: it reaches ${RUN.PEAKS.kr} pA/pF at the end of the spike and takes the cell back to its maximum diastolic potential. Their slow closing afterwards is itself part of the pacemaker drift: while they are still open they hold the cell down, and as they shut the inward currents win. Drugs that block hERG lengthen repolarisation (long QT).` },
    { id: 'micro-san-girk', name: 'Acetylcholine-gated channels (M2 and GIRK)', kind: `the vagus\u2019s brake · ${dr}`, cls: 'organ', color: [0.565, 0.339, 0.64], geometry: fin(girk.g), label: at(girk.at[1]),
      clue: 'A receptor, and the pore it opens through a G protein, by which the nerve that slows the heart acts on it. Atropine blocks the receptor.',
      description: `The M2 muscarinic receptor and the potassium channel it opens. Acetylcholine from the vagus binds M2, a G\u1d62-coupled receptor; its \u03b2\u03b3 subunits open GIRK (Kir3.1/3.4) channels directly, and K\u207A leaves. The \u03b1\u1d62 subunit also lowers cAMP, which shifts the funny channels to more negative voltages and reduces the L-type current. In this model 10 nmol/L acetylcholine opens ${RUN.KACH} pA/pF of this current, flattens the drift (${RUN.DDR[1]} against ${RUN.DDR[0]} mV/s) and lengthens the cycle from ${Math.round(RUN.CL[0])} to ${Math.round(RUN.CL[1])} ms: the rate falls by ${Math.round((1 - RUN.CL[0] / RUN.CL[1]) * 100)} %. Atropine blocks M2, which is why it speeds the heart.` },
    { id: 'micro-san-beta', name: 'Beta-1 receptors', kind: `the sympathetic accelerator · ${dr}`, cls: 'organ', color: [0.64, 0.303, 0.202], geometry: fin(beta.g), label: at(beta.at[1]),
      clue: 'The receptor noradrenaline and adrenaline act on here. It works through a G protein that raises cAMP, and the rate rises.',
      description: `\u03b2\u2081 adrenergic receptors. Noradrenaline from the sympathetic nerves, and adrenaline in the blood, bind them; G\u209b raises cAMP, which opens the funny channels at more positive voltages and, through protein kinase A, enlarges the L-type calcium current and speeds the calcium pump of the store. The drift steepens and the cell fires sooner. In this model 1 µmol/L isoprenaline (a pure \u03b2 agonist) shortens the cycle from ${Math.round(RUN.CL[0])} to ${Math.round(RUN.CL[2])} ms, a rise in rate of ${Math.round((RUN.CL[0] / RUN.CL[2] - 1) * 100)} %, and nearly doubles the L-type current. \u03b2 blockers (metoprolol, bisoprolol) work here.` },
    { id: 'micro-san-ncx', name: 'Sodium-calcium exchanger', kind: `three Na\u207A in for one Ca\u00b2\u207A out · ${dr}`, cls: 'organ', color: [0.64, 0.427, 0.356], geometry: fin(ncx.g), label: at(ncx.at[2]),
      clue: 'A carrier that throws one positive ion out in exchange for three of another in. Because it moves one net charge inward each time, it adds to the drift upward whenever the store leaks under the membrane.',
      description: `NCX1. It trades one Ca\u00b2\u207A out for three Na\u207A in, so each cycle carries one positive charge inward: an electrogenic carrier. When the store leaks calcium under the membrane late in diastole, the exchanger turns that calcium into inward current. This is the limb of the "calcium clock"; peak here ${RUN.PEAKS.naca} pA/pF.` },
    { id: 'micro-san-sr', name: 'Sarcoplasmic reticulum', kind: 'the calcium store under the surface', cls: 'organ', color: [0.469, 0.427, 0.64], geometry: fin(merge(sr)), label: at(V(-half * 0.2, RAD * 0.82 + 0.2, RAD * 0.5)),
      clue: 'The internal store of calcium. In this cell it leaks small amounts late between beats, and that leak helps time the next beat.',
      description: 'The internal calcium store. In a nodal cell it releases small, local bursts of calcium through ryanodine receptors late in diastole; the exchanger turns them into inward current, so the store is part of the clock and not only of contraction. Its pump (SERCA2a, held back by phospholamban) is speeded by protein kinase A, which is part of how adrenaline raises the rate.' },
    { id: 'micro-san-mito', name: 'Mitochondria', kind: `${um(S.MITO[0])} × ${um(S.MITO[1])}`, cls: 'organ', color: [0.64, 0.44, 0.16], geometry: fin(merge(mitos)), label: at(V(-half * 0.35, 0, RAD * 0.65)),
      clue: 'They make the ATP the pumps need. There are fewer here than in a working heart muscle cell, because this cell hardly contracts.',
      description: 'Mitochondria. A nodal cell does little mechanical work, so it holds fewer of them than a working cardiac myocyte, in which they take about a third of the volume.' },
    { id: 'micro-san-fibrils', name: 'Myofibrils', kind: `few and scattered · ${um(S.FIBRIL)} across`, cls: 'muscle', color: [0.64, 0.373, 0.32], geometry: fin(merge(fibrils)), label: at(V(half * 0.3, RAD * 0.52, RAD * 0.52)),
      clue: 'The contractile bundles. Here they are few, thin and not lined up, so this cell looks pale under the microscope and barely shortens.',
      description: 'The contractile apparatus. In a nodal cell the myofibrils are few, thin and not in register, so there are no clear cross-striations and the cell is pale: it is built to fire, not to pull. This is why the node is hard to see by eye and is found by its artery and its position at the crista terminalis.' },
    { id: 'micro-san-nucleus', name: 'Nucleus', kind: `${um(S.NUCLEUS[0])} × ${um(S.NUCLEUS[1])}`, cls: 'organ', color: [0.45, 0.35, 0.55], geometry: fin(nucleus), label: at(V(0, S.NUCLEUS[1] / 2, 0)),
      clue: 'One central oval, as in every heart muscle cell (sometimes two).',
      description: 'A single central nucleus, as in cardiac muscle generally (a working cell sometimes has two). Nodal cells are not replaced: the node loses cells with age, which is one reason for sick sinus syndrome in the old.' },
    { id: 'micro-san-junction', name: 'Gap junction to the atrium', kind: 'connexin45: few and slow', cls: 'organ', color: [0.64, 0.604, 0.356], geometry: fin(junction), label: at(V(half + 0.3, RAD * 0.5, 0)),
      clue: 'Where this cell passes its impulse to the next. Here the channels are the kind that conduct poorly, which protects the pacemaker from being held down by the muscle around it.',
      description: 'Nodal cells are coupled to one another and, at the edge of the node, to atrial muscle, by gap junctions made mostly of connexin45, which conducts far less well than the connexin43 of working muscle. The poor coupling is useful: it keeps the much larger mass of atrial muscle, resting at −80 mV, from holding the pacemaker down, while still letting the impulse out through transitional cells. If it fails, the node fires but nothing follows (sinoatrial exit block).' },
    { id: 'micro-san-atrial', name: 'Neighbouring atrial cell', kind: `${um(S.ATRIAL)} across · working muscle`, cls: 'muscle', color: [0.64, 0.229, 0.201], geometry: fin(neighbour), label: at(V(LEN * 0.96, S.ATRIAL / 2, 0)),
      clue: 'The cell next door: larger, darker, packed with contractile bundles, and with a steady resting voltage until the impulse arrives.',
      description: 'A working atrial cell, drawn for comparison: wider, full of myofibrils in register, and resting steadily near −80 mV until the impulse reaches it. Its upstroke is carried by sodium channels and is tens of times faster than the nodal one. Working cells do not pace themselves; if the node fails, slower pacemakers take over (AV junction about 40 to 60 a minute, ventricle 20 to 40).' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The cell is ${um(LEN)} long and ${um(2 * RAD)} across, which are the dimensions of the cell in the model the motion is computed from.`,
    `Off scale: every channel, receptor and carrier is drawn as a patch about ${um(S.PATCH_DRAWN)} across, roughly a hundred times too large, and there are a handful of each where a real cell has thousands. Where each kind sits along the cell is a drawing choice: they are not segregated like that.`,
    `Computed, not drawn: the voltage and all the currents in the player come from running the model of Fabbri and others (2017) of the human sinus node cell, in three conditions. On its own it fires every ${Math.round(RUN.CL[0])} ms (${(60000 / RUN.CL[0]).toFixed(1)} a minute); the heartbeat motion of the whole body uses 75 a minute at rest, and the two agree to within 2 per cent.`,
    `The model's bath: Na\u207A ${RUN.BATH[0]}, K\u207A ${RUN.BATH[1]} and Ca\u00b2\u207A ${RUN.BATH[2]} mmol/L outside, K\u207A ${RUN.BATH[3]} inside. The membrane and neuron scenes quote the textbook body figures (Na\u207A 145 and K\u207A 4 outside), which differ a little: these are the solutions the experiments were done in.`,
    'Simplified: the spindle shape is drawn (the model itself treats the cell as a cylinder); the myofibrils, mitochondria and store are placed at random within measured sizes; the transitional cells between the node and the atrium are not drawn.',
  ];
  return { parts, facts };
}

/**
 * One pacemaker cycle, computed. The voltage and the currents are the model's own output (see the head of this file);
 * the colours, the ions and where they flow through are the drawing.
 */
function pacemaker(): Motion {
  const { U, LEN, RAD } = S, half = LEN / 2;
  const T = RUN.CL[0] / 1000;
  const mv = (v: number) => (v - RUN.MDP) / (RUN.PEAK - RUN.MDP);
  const colour = C_V.map((v) => {
    const u = Math.max(0, Math.min(1, mv(v)));
    return [0.25 + 0.55 * u, 0.12 + 0.3 * u, 0.1 + 0.1 * u, 0.2 + 0.4 * u] as [number, number, number, number];
  });
  /** a short path from outside the cell to inside it, through a patch on the surface (for the ions) */
  const through = (x: number, a: number, inward: boolean): Vec3[] => {
    const rr = RAD * Math.sin((Math.PI * (x + half)) / LEN) ** 0.55, y = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const o: Vec3 = [x, y * 2.1, z * 2.1], i: Vec3 = [x, y * 0.25, z * 0.25];
    return inward ? [o, [x, y * 1.25, z * 1.25], i] : [i, [x, y * 1.25, z * 1.25], o];
  };
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.75): Track => ({ kind: 'keys', part, glow: 0.6, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const ms = (x: number) => (x / 80) * RUN.CL[0];
  const xs = (cl: number) => Array.from({ length: 81 }, (_, k) => (k / 80) * cl);
  return {
    kind: 'computed', seconds: T, shown: 12, loop: true, span: 'One pacemaker cycle, from the most negative point to the next',
    units: { per: U, origin: [0, 1.2, 0] },
    note: `The voltage and every current shown are computed: the model of the human sinus node cell of Fabbri, Fantini, Wilders and Severi (2017, J Physiol 595:2365; CellML file from the Physiome Model Repository, which states no licence: only our computed output is shipped, see LICENSES.md) was run to a steady beat and one cycle sampled, on its own, with 10 nmol/L acetylcholine and with 1 µmol/L isoprenaline. The colour over the cell follows that computed voltage. The ions are markers for which current flows when: they are drawn, not counted, and are far larger than ions.`,
    scale: `One cycle lasts ${Math.round(RUN.CL[0])} ms in life (${(60000 / RUN.CL[0]).toFixed(1)} beats a minute), shown here in 12 s: slowed about 15 times. With acetylcholine the cycle is ${Math.round(RUN.CL[1])} ms and with isoprenaline ${Math.round(RUN.CL[2])} ms; both are drawn on the graph at their own lengths, so their spikes fall elsewhere than this one.`,
    phases: [
      { at: 0, name: 'The most negative point', look: ['Pacemaker cell', 'Potassium channels (Kv11.1)'],
        text: `The cell is at its maximum diastolic potential, ${RUN.MDP} mV. There is no resting potential to return to: the potassium channels that brought it down are already closing, and the drift upward starts at once. A working atrial cell beside it sits steadily at about −80 mV.` },
      { at: 0.06, name: 'The funny current starts the drift', look: ['Pacemaker cell', 'Funny channels (HCN4)'], deeper: 'µ:membrane',
        text: `Being this negative opens the HCN4 channels, and I\u0066 carries sodium inward. It is one of very few voltage-gated currents that open on hyperpolarisation rather than depolarisation, which is how it got its name. In this human model it is small (at most ${RUN.PEAKS.f} pA/pF) but it comes at the right moment, with no other inward current to compete. Ivabradine blocks it and slows the heart without touching contraction.` },
      { at: 0.3, name: 'T-type calcium and the calcium clock', look: ['Pacemaker cell', 'T-type calcium channels', 'Sodium-calcium exchanger'],
        text: `As the voltage passes about −55 mV the low-threshold T-type calcium channels begin to open and take over the drift. At the same time the store under the membrane leaks small bursts of calcium, and the sodium-calcium exchanger turns each one into inward current. Two clocks, one in the membrane and one in the store, are coupled and keep the beat.` },
      { at: 0.74, name: 'Threshold, and a calcium upstroke', look: ['Pacemaker cell', 'L-type calcium channels'],
        text: `Near ${RUN.TAKEOFF} mV the L-type calcium channels open and the cell fires. The spike is carried by calcium, not sodium: it rises at about ${RUN.DVDT[0]} V/s and reaches ${RUN.PEAK} mV, where a working ventricular cell rises some tens of times faster to a sharper peak. This is why verapamil and diltiazem slow the sinus and the AV node, and why the node conducts slowly.` },
      { at: 0.81, name: 'Potassium takes it back down', look: ['Pacemaker cell', 'Potassium channels (Kv11.1)'],
        text: `I\u2096\u1d63 through hERG channels rises to ${RUN.PEAKS.kr} pA/pF and potassium leaves, carrying the cell back to its most negative point. There is no long plateau as there is in ventricular muscle: the cell is already on its way to the next beat.` },
      { at: 0.93, name: 'What the nerves change', look: ['Pacemaker cell', 'Acetylcholine-gated channels (M2 and GIRK)', 'Beta-1 receptors'],
        text: `The two nerve supplies change the slope of the drift, not the spike. Acetylcholine from the vagus opens GIRK channels (${RUN.KACH} pA/pF here) and lowers cAMP: the drift flattens from ${RUN.DDR[0]} to ${RUN.DDR[1]} mV/s and the cycle lengthens to ${Math.round(RUN.CL[1])} ms. Isoprenaline, standing for noradrenaline, raises cAMP: the drift steepens to ${RUN.DDR[2]} mV/s, the calcium current nearly doubles and the cycle shortens to ${Math.round(RUN.CL[2])} ms. Both curves are on the graph.` },
    ],
    tracks: [
      { kind: 'deform', part: 'Pacemaker cell', mode: 'colour', origin: [0, 0, 0], colors: colour, glow: 0.18 },
      lit('Funny channels (HCN4)', [1, 0.85, 0.3], 0.02, 0.08, 0.34, 0.42),
      lit('T-type calcium channels', [0.4, 0.9, 1], 0.28, 0.34, 0.74, 0.8),
      lit('Sarcoplasmic reticulum', [0.7, 0.6, 1], 0.4, 0.5, 0.76, 0.84, 0.6),
      lit('L-type calcium channels', [0.3, 0.6, 1], 0.7, 0.75, 0.84, 0.92),
      lit('Potassium channels (Kv11.1)', [0.5, 1, 0.5], 0.78, 0.83, 0.97, 1),
      { kind: 'flow', name: 'Na\u207A inward through the funny channels (a marker)', paths: [through(-half * 0.7, 0.4, true), through(-half * 0.35, -0.5, true)], count: 6, radius: 0.5 * U, colors: [[1, 0.8, 0.25]], emit: [0.03, 0.4], life: 0.1, brightness: 1.4 },
      { kind: 'flow', name: 'Ca\u00b2\u207A inward, T-type then L-type (a marker)', paths: [through(half * 0.15, 0.5, true), through(half * 0.6, -0.4, true)], count: 8, radius: 0.5 * U, colors: [[0.35, 0.7, 1]], emit: [0.32, 0.86], life: 0.08, brightness: 1.5 },
      { kind: 'flow', name: 'K\u207A outward, repolarising (a marker)', paths: [through(-half * 0.2, 1.2, false), through(half * 0.25, -1.2, false)], count: 8, radius: 0.5 * U, colors: [[0.5, 1, 0.5]], emit: [0.8, 0.99], life: 0.08, brightness: 1.4 },
      {
        kind: 'trace', title: 'Membrane voltage: on its own, with acetylcholine, with noradrenaline (isoprenaline)',
        x: { label: 'time', unit: 'ms', min: 0, max: Math.ceil(RUN.CL[1] / 50) * 50 }, y: { label: 'V', unit: 'mV', min: -70, max: 40 },
        series: [
          { name: 'On its own', color: '#e8d6a8', values: C_V, xs: xs(RUN.CL[0]) },
          { name: 'Acetylcholine 10 nmol/L', color: '#b78fd8', values: A_V, xs: xs(RUN.CL[1]) },
          { name: 'Isoprenaline 1 µmol/L', color: '#e0795a', values: I_V, xs: xs(RUN.CL[2]) },
        ],
        marks: [{ y: RUN.MDP, label: `maximum diastolic potential ${RUN.MDP} mV` }, { y: RUN.TAKEOFF, label: `threshold about ${RUN.TAKEOFF} mV` }, { y: 0, label: '0 mV' }],
        times: [{ x: RUN.CL[0], label: `${Math.round(RUN.CL[0])} ms on its own` }],
        height: 128,
      },
      {
        kind: 'trace', title: 'The currents over one cycle (inward is negative)',
        x: { label: 'time', unit: 'ms', min: 0, max: RUN.CL[0] }, y: { label: 'current', unit: 'pA/pF', min: -1.8, max: 1.8 },
        series: [
          { name: 'I\u0066 (funny, HCN4)', color: '#f0c23c', values: C_IF },
          { name: 'I\u1d04\u2090\u209c (T-type)', color: '#6ec8f0', values: C_ICAT },
          { name: 'I\u1d04\u2090\u029f (L-type)', color: '#4a8cf0', values: C_ICAL },
          { name: 'I\u2096\u1d63 (potassium out)', color: '#86d972', values: C_IKR },
          { name: 'I\u2096,\u1d00\u1d04\u029c (with acetylcholine)', color: '#b78fd8', values: A_IKACH },
        ],
        marks: [{ y: 0, label: 'no current' }],
        drawn: true, height: 118,
      },
      {
        kind: 'readout', note: `Every number is computed from the model, except the rate of the resting heart, which is the body\u2019s own figure used by the heartbeat motion. The spike of the L-type current reaches ${RUN.PEAKS.caL} pA/pF, off the top of the graph above.`,
        items: [
          { label: 'Voltage', unit: 'mV', values: C_V, digits: 1 },
          { label: 'Funny current I\u0066', unit: 'pA/pF', values: C_IF, digits: 3 },
          { label: 'L-type calcium', unit: 'pA/pF', values: C_ICAL, digits: 2 },
          { label: 'Potassium I\u2096\u1d63', unit: 'pA/pF', values: C_IKR, digits: 2 },
          { label: 'Rate, on its own', unit: 'a minute', text: (60000 / RUN.CL[0]).toFixed(1) },
          { label: 'With acetylcholine', unit: 'a minute', text: (60000 / RUN.CL[1]).toFixed(1) },
          { label: 'With isoprenaline', unit: 'a minute', text: (60000 / RUN.CL[2]).toFixed(1) },
          { label: 'Resting heart (whole body)', unit: 'a minute', text: '75' },
        ],
      },
    ],
  };
}

export const scene: MicroScene = {
  key: 'sanode', title: 'Pacemaker cell of the SA node', view: [0.1, 0.35, 1], study: ['circulatory'], organ: ['Heart'], build: sanode, motion: pacemaker(), first: 'Pacemaker cell', wide: 2.1,
  names: ["Pacemaker cell", "Funny channels (HCN4)", "T-type calcium channels", "L-type calcium channels", "Potassium channels (Kv11.1)", "Acetylcholine-gated channels (M2 and GIRK)", "Beta-1 receptors", "Sodium-calcium exchanger", "Sarcoplasmic reticulum", "Mitochondria", "Myofibrils", "Nucleus", "Gap junction to the atrium", "Neighbouring atrial cell"],
  of: (o) => o.tissue === 'heart' && /sinoatrial|sinuatrial|crista terminalis/i.test(o.name),
  blurb: 'One cell of the heart\u2019s pacemaker, and the pacemaker potential computed from a published human model: the funny current, T- and L-type calcium, the potassium that brings it back down, and what the vagus and the sympathetic nerves do to the slope.',
};
