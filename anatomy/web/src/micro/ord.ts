/**
 * The O'Hara-Rudy (ORd) model of an undiseased human ventricular cell: the membrane potential and the ionic currents
 * and calcium of one beat, integrated here from its published equations.
 *
 * Source: O'Hara T, Virág L, Varró A, Rudy Y (2011) Simulation of the undiseased human cardiac ventricular action
 * potential: model formulation and experimental validation. PLoS Comput Biol 7(5): e1002061.
 * https://doi.org/10.1371/journal.pcbi.1002061 . The article and its supplement (Text S1, the full equations) are
 * published under the Creative Commons Attribution licence (CC BY). This file is our own implementation in TypeScript of
 * those equations, for the endocardial cell (celltype 0); each equation and constant was checked against the CellML
 * encoding of the model in the Physiome Model Repository (https://models.physiomeproject.org/e/639/Ohara_Rudy_2011.cellml,
 * encoded by S. Niederer; read as a reference, no code taken from it). Units: ms, mV, µA/µF, mM.
 *
 * How it is integrated: the gates (and the other variables of the form dx/dt = (x∞ - x)/τ) by the Rush-Larsen step,
 * everything else by forward Euler; the step is 0.005 ms for the first 10 ms of a beat and longer after (see `beat`).
 * The model has to be paced for many beats before a beat no longer changes (its sodium and potassium drift for
 * hundreds); `ORD_PACED_75` (and `_EPI`) is the state reached after 1,000 beats at 75 a minute by this same code, so that one
 * beat is enough when the scene is opened (`ordBeat` with `ORD_FAST_STEP`: 6,500 steps for a beat of 800 ms, which changes APD90 by under
 * 0.5 ms and the peak by under 0.5 mV against steps five times shorter).
 */

/** the state, in a fixed order */
export const ORD_STATE = ['v', 'nai', 'nass', 'ki', 'kss', 'cai', 'cass', 'cansr', 'cajsr', 'm', 'hf', 'hs', 'j', 'hsp', 'jp', 'mL', 'hL', 'hLp', 'a', 'iF', 'iS', 'ap', 'iFp', 'iSp',
  'd', 'ff', 'fs', 'fcaf', 'fcas', 'jca', 'nca', 'ffp', 'fcafp', 'xrf', 'xrs', 'xs1', 'xs2', 'xk1', 'Jrelnp', 'Jrelp', 'CaMKt'] as const;
type Name = (typeof ORD_STATE)[number];
export type OrdState = Record<Name, number>;

/** the initial state of the CellML encoding (not at steady state) */
export const ORD_INITIAL: OrdState = {
  v: -87, nai: 7, nass: 7, ki: 145, kss: 145, cai: 1e-4, cass: 1e-4, cansr: 1.2, cajsr: 1.2, m: 0, hf: 1, hs: 1, j: 1, hsp: 1, jp: 1, mL: 0, hL: 1, hLp: 1,
  a: 0, iF: 1, iS: 1, ap: 0, iFp: 1, iSp: 1, d: 0, ff: 1, fs: 1, fcaf: 1, fcas: 1, jca: 1, nca: 0, ffp: 1, fcafp: 1, xrf: 0, xrs: 0, xs1: 0, xs2: 0, xk1: 1,
  Jrelnp: 0, Jrelp: 0, CaMKt: 0,
};

/** the state at the start of a beat after 1,000 beats at 75 a minute (a cycle of 800 ms) from ORD_INITIAL, by
 *  `ordPace(1000, 800)` and `ordPace(1000, 800, true)` of this file (stepped as in `stepAt`); by then a beat changes the
 *  sodium by under 0.001 mM. Endocardial, and epicardial */
export const ORD_PACED_75: OrdState = { v: -87.97576, nai: 7.597043, nass: 7.597145, ki: 144.2328, kss: 144.2327, cai: 9.304015e-05, cass: 9.256259e-05, cansr: 1.739426, cajsr: 1.628721, m: 0.00736346, hf: 0.6972006, hs: 0.6971623, j: 0.696944, hsp: 0.4538053, jp: 0.696791, mL: 0.0001891991, hL: 0.4837341, hLp: 0.2491276, a: 0.00100287, iF: 0.9995521, iS: 0.4882848, ap: 0.0005109896, iFp: 0.9995521, iSp: 0.5396964, d: 2.355348e-09, ff: 1.0, fs: 0.8809724, fcaf: 1.0, fcas: 0.9988671, jca: 0.9997162, nca: 0.003824455, ffp: 1.0, fcafp: 1.0, xrf: 1.175673e-05, xrs: 0.549651, xs1: 0.3227845, xs2: 0.0001934914, xk1: 0.9967671, Jrelnp: 2.768796e-07, Jrelp: 3.457613e-07, CaMKt: 0.01987003 };
export const ORD_PACED_75_EPI: OrdState = { v: -87.88472, nai: 8.26411, nass: 8.264207, ki: 143.3327, kss: 143.3327, cai: 8.180218e-05, cass: 8.146035e-05, cansr: 2.198762, cajsr: 2.045924, m: 0.007431179, hf: 0.6940335, hs: 0.6940077, j: 0.6938563, hsp: 0.4501467, jp: 0.6937455, mL: 0.0001924991, hL: 0.4870439, hLp: 0.2573967, a: 0.001009039, iF: 0.999545, iS: 0.999403, ap: 0.0005141348, iFp: 0.999545, iSp: 0.999506, d: 2.406565e-09, ff: 1.0, fs: 0.8957613, fcaf: 1.0, fcas: 0.9992858, jca: 0.999801, nca: 0.002346513, ffp: 1.0, fcafp: 1.0, xrf: 9.913385e-06, xrs: 0.5167494, xs1: 0.2932749, xs2: 0.0001954292, xk1: 0.9967906, Jrelnp: 4.805755e-07, Jrelp: 6.005381e-07, CaMKt: 0.02632784 };

// extracellular concentrations (mM), and physical constants
const NAO = 140, CAO = 1.8, KO = 5.4, R = 8314, T = 310, F = 96485, RTF = (R * T) / F;
// cell geometry (cm, µL)
const L = 0.01, RAD = 0.0011, VCELL = 1000 * 3.14 * RAD * RAD * L, AGEO = 2 * 3.14 * RAD * RAD + 2 * 3.14 * RAD * L, ACAP = 2 * AGEO;
const VMYO = 0.68 * VCELL, VNSR = 0.0552 * VCELL, VJSR = 0.0048 * VCELL, VSS = 0.02 * VCELL;
// the stimulus of the CellML file and the Matlab code: -80 µA/µF for 0.5 ms
export const ORD_STIM = { amp: -80, duration: 0.5 };

/** the currents and fluxes of one moment, for the graphs */
export interface OrdCurrents { INa: number; INaL: number; Ito: number; ICaL: number; IKr: number; IKs: number; IK1: number; INaCa: number; INaK: number; Jrel: number; Jup: number }

const sig = (x: number) => 1 / (1 + Math.exp(x));
/** (a·e^(zx) − b) / (e^(zx) − 1) · x, with the limit where x is near 0 */
const ghk = (x: number, z: number, a: number, b: number) => (Math.abs(z * x) < 1e-7 ? (a - b) / z : (x * (a * Math.exp(z * x) - b)) / (Math.exp(z * x) - 1));

/** One step of `dt` ms from state `s` (changed in place), with a stimulus current `stim` (µA/µF). Returns the currents. */
export function ordStep(s: OrdState, dt: number, stim: number, epi = false): OrdCurrents {
  // the epicardial cell differs from the endocardial (celltype 0) by these factors (celltype 1 of the model)
  const X = epi ? { NaL: 0.6, to: 4, Ca: 1.2, Kr: 1.3, Ks: 1.4, K1: 1.2, ncx: 1.1, nak: 0.9, Kb: 0.6, cmdn: 1.3, up: 1.3 } : { NaL: 1, to: 1, Ca: 1, Kr: 1, Ks: 1, K1: 1, ncx: 1, nak: 1, Kb: 1, cmdn: 1, up: 1 };
  const v = s.v, vfrt = v / RTF, vffrt = (v * F) / RTF;
  const rl = (x: number, inf: number, tau: number) => inf - (inf - x) * Math.exp(-dt / tau);
  // CaMK
  const KmCaMK = 0.15, CaMKo = 0.05, KmCaM = 0.0015;
  const CaMKb = (CaMKo * (1 - s.CaMKt)) / (1 + KmCaM / s.cass), CaMKa = CaMKb + s.CaMKt, fp = 1 / (1 + KmCaMK / CaMKa);
  // reversal potentials
  const ENa = RTF * Math.log(NAO / s.nai), EK = RTF * Math.log(KO / s.ki), EKs = RTF * Math.log((KO + 0.01833 * NAO) / (s.ki + 0.01833 * s.nai));
  // INa
  const mss = sig(-(v + 39.57) / 9.871), tm = 1 / (6.765 * Math.exp((v + 11.64) / 34.77) + 8.552 * Math.exp(-(v + 77.42) / 5.955));
  const hss = sig((v + 82.9) / 6.086), thf = 1 / (1.432e-5 * Math.exp(-(v + 1.196) / 6.285) + 6.149 * Math.exp((v + 0.5096) / 20.27));
  const ths = 1 / (0.009794 * Math.exp(-(v + 17.95) / 28.05) + 0.3343 * Math.exp((v + 5.73) / 56.66));
  const tj = 2.038 + 1 / (0.02136 * Math.exp(-(v + 100.6) / 8.281) + 0.3052 * Math.exp((v + 0.9941) / 38.45));
  const hssp = sig((v + 89.1) / 6.086);
  const h = 0.99 * s.hf + 0.01 * s.hs, hp = 0.99 * s.hf + 0.01 * s.hsp;
  const INa = 75 * (v - ENa) * s.m ** 3 * ((1 - fp) * h * s.j + fp * hp * s.jp);
  // INaL
  const mLss = sig(-(v + 42.85) / 5.264), hLss = sig((v + 87.61) / 7.488), hLssp = sig((v + 93.81) / 7.488), thL = 200;
  const INaL = 0.0075 * X.NaL * (v - ENa) * s.mL * ((1 - fp) * s.hL + fp * s.hLp);
  // Ito
  const ass = sig(-(v - 14.34) / 14.82), ta = 1.0515 / (1 / (1.2089 * (1 + Math.exp(-(v - 18.4099) / 29.3814))) + 3.5 / (1 + Math.exp((v + 100) / 29.3814)));
  const iss = sig((v + 43.94) / 5.711);
  const deltaEpi = epi ? 1 - 0.95 / (1 + Math.exp((v + 70) / 5)) : 1;
  const tiF = deltaEpi * (4.562 + 1 / (0.3933 * Math.exp(-(v + 100) / 100) + 0.08004 * Math.exp((v + 50) / 16.59)));
  const tiS = deltaEpi * (23.62 + 1 / (0.001416 * Math.exp(-(v + 96.52) / 59.05) + 1.78e-8 * Math.exp((v + 114.1) / 8.079)));
  const AiF = sig((v - 213.6) / 151.2), AiS = 1 - AiF, assp = sig(-(v - 24.34) / 14.82);
  const dtiDev = 1.354 + 1e-4 / (Math.exp((v - 167.4) / 15.89) + Math.exp(-(v - 12.23) / 0.2154)), dtiRec = 1 - 0.5 / (1 + Math.exp((v + 70) / 20));
  const i = AiF * s.iF + AiS * s.iS, ip = AiF * s.iFp + AiS * s.iSp;
  const Ito = 0.02 * X.to * (v - EK) * ((1 - fp) * s.a * i + fp * s.ap * ip);
  // ICaL, ICaNa, ICaK
  const dss = sig(-(v + 3.94) / 4.23), td = 0.6 + 1 / (Math.exp(-0.05 * (v + 6)) + Math.exp(0.09 * (v + 14)));
  const fss = sig((v + 19.58) / 3.696), tff = 7 + 1 / (0.0045 * Math.exp(-(v + 20) / 10) + 0.0045 * Math.exp((v + 20) / 10));
  const tfs = 1000 + 1 / (0.000035 * Math.exp(-(v + 5) / 4) + 0.000035 * Math.exp((v + 5) / 6));
  const f = 0.6 * s.ff + 0.4 * s.fs, fpp = 0.6 * s.ffp + 0.4 * s.fs;
  const tfcaf = 7 + 1 / (0.04 * Math.exp(-(v - 4) / 7) + 0.04 * Math.exp((v - 4) / 7)), tfcas = 100 + 1 / (0.00012 * Math.exp(-v / 3) + 0.00012 * Math.exp(v / 7));
  const Afcaf = 0.3 + 0.6 / (1 + Math.exp((v - 10) / 10)), fca = Afcaf * s.fcaf + (1 - Afcaf) * s.fcas, fcap = Afcaf * s.fcafp + (1 - Afcaf) * s.fcas;
  const k2n = 1000, km2n = s.jca, anca = 1 / (k2n / km2n + (1 + 0.002 / s.cass) ** 4);
  const PhiCaL = 4 * ghk(vfrt, 2, s.cass, 0.341 * CAO) * F, PhiCaNa = ghk(vfrt, 1, 0.75 * s.nass, 0.75 * NAO) * F, PhiCaK = ghk(vfrt, 1, 0.75 * s.kss, 0.75 * KO) * F;
  // (Phi = vffrt·(…)/(e^…−1) written through ghk: vffrt = vfrt·F)
  void vffrt;
  const PCa = 0.0001 * X.Ca, PCap = 1.1 * PCa, gate = s.d * (f * (1 - s.nca) + s.jca * fca * s.nca), gatep = s.d * (fpp * (1 - s.nca) + s.jca * fcap * s.nca);
  const ICaL = (1 - fp) * PCa * PhiCaL * gate + fp * PCap * PhiCaL * gatep;
  const ICaNa = (1 - fp) * 0.00125 * PCa * PhiCaNa * gate + fp * 0.00125 * PCap * PhiCaNa * gatep;
  const ICaK = (1 - fp) * 3.574e-4 * PCa * PhiCaK * gate + fp * 3.574e-4 * PCap * PhiCaK * gatep;
  // IKr
  const xrss = sig(-(v + 8.337) / 6.789), txrf = 12.98 + 1 / (0.3652 * Math.exp((v - 31.66) / 3.869) + 4.123e-5 * Math.exp(-(v - 47.78) / 20.38));
  const txrs = 1.865 + 1 / (0.06629 * Math.exp((v - 34.7) / 7.355) + 1.128e-5 * Math.exp(-(v - 29.74) / 25.94));
  const Axrf = sig((v + 54.81) / 38.21), xr = Axrf * s.xrf + (1 - Axrf) * s.xrs, rkr = sig((v + 55) / 75) * sig((v - 10) / 30);
  const IKr = 0.046 * X.Kr * Math.sqrt(KO / 5.4) * xr * rkr * (v - EK);
  // IKs
  const xs1ss = sig(-(v + 11.6) / 8.932), txs1 = 817.3 + 1 / (2.326e-4 * Math.exp((v + 48.28) / 17.8) + 0.001292 * Math.exp(-(v + 210) / 230));
  const txs2 = 1 / (0.01 * Math.exp((v - 50) / 20) + 0.0193 * Math.exp(-(v + 66.54) / 31)), KsCa = 1 + 0.6 / (1 + (3.8e-5 / s.cai) ** 1.4);
  const IKs = 0.0034 * X.Ks * KsCa * s.xs1 * s.xs2 * (v - EKs);
  // IK1
  const xk1ss = sig(-(v + 2.5538 * KO + 144.59) / (1.5692 * KO + 3.8115)), txk1 = 122.2 / (Math.exp(-(v + 127.2) / 20.36) + Math.exp((v + 236.8) / 69.33));
  const rk1 = sig((v + 105.8 - 2.6 * KO) / 9.493), IK1 = 0.1908 * X.K1 * Math.sqrt(KO) * rk1 * s.xk1 * (v - EK);
  // INaCa: the same exchanger in the bulk cytoplasm (80%) and the subspace (20%)
  const ncx = (na: number, ca: number) => {
    const kna1 = 15, kna2 = 5, kna3 = 88.12, kasymm = 12.5, wna = 6e4, wca = 6e4, wnaca = 5e3, kcaon = 1.5e6, kcaoff = 5e3, qna = 0.5224, qca = 0.167;
    const hca = Math.exp(qca * vfrt), hna = Math.exp(qna * vfrt);
    const h1 = 1 + (na / kna3) * (1 + hna), h2 = (na * hna) / (kna3 * h1), h3 = 1 / h1, h4 = 1 + (na / kna1) * (1 + na / kna2), h5 = (na * na) / (h4 * kna1 * kna2), h6 = 1 / h4;
    const h7 = 1 + (NAO / kna3) * (1 + 1 / hna), h8 = NAO / (kna3 * hna * h7), h9 = 1 / h7, h10 = kasymm + 1 + (NAO / kna1) * (1 + NAO / kna2), h11 = (NAO * NAO) / (h10 * kna1 * kna2), h12 = 1 / h10;
    const k1 = h12 * CAO * kcaon, k2 = kcaoff, k3p = h9 * wca, k3pp = h8 * wnaca, k3 = k3p + k3pp, k4p = (h3 * wca) / hca, k4pp = h2 * wnaca, k4 = k4p + k4pp;
    const k5 = kcaoff, k6 = h6 * ca * kcaon, k7 = h5 * h2 * wna, k8 = h8 * h11 * wna;
    const x1 = k2 * k4 * (k7 + k6) + k5 * k7 * (k2 + k3), x2 = k1 * k7 * (k4 + k5) + k4 * k6 * (k1 + k8), x3 = k1 * k3 * (k7 + k6) + k8 * k6 * (k2 + k3), x4 = k2 * k8 * (k4 + k5) + k3 * k5 * (k1 + k8);
    const sum = x1 + x2 + x3 + x4, E1 = x1 / sum, E2 = x2 / sum, E3 = x3 / sum, E4 = x4 / sum;
    const allo = 1 / (1 + (150e-6 / ca) ** 2), JNa = 3 * (E4 * k7 - E1 * k8) + E3 * k4pp - E2 * k3pp, JCa = E2 * k2 - E1 * k1;
    return 0.0008 * X.ncx * allo * (JNa + 2 * JCa);
  };
  const INaCa_i = 0.8 * ncx(s.nai, s.cai), INaCa_ss = 0.2 * ncx(s.nass, s.cass);
  // INaK
  const Knai = 9.073 * Math.exp((-0.155 * vfrt) / 3), Knao = 27.78 * Math.exp(((1 + 0.155) * vfrt) / 3);
  const Kki = 0.5, Kko = 0.3582, MgADP = 0.05, MgATP = 9.8, Kmgatp = 1.698e-7, H = 1e-7, Khp = 1.698e-7;
  const P = 4.2 / (1 + H / Khp + s.nai / 224 + s.ki / 292);
  const dI = (1 + s.nai / Knai) ** 3 + (1 + s.ki / Kki) ** 2 - 1, dO = (1 + NAO / Knao) ** 3 + (1 + KO / Kko) ** 2 - 1;
  const a1 = (949.5 * (s.nai / Knai) ** 3) / dI, b1 = 182.4 * MgADP, a2 = 687.2, b2 = (39.4 * (NAO / Knao) ** 3) / dO;
  const a3 = (1899 * (KO / Kko) ** 2) / dO, b3 = (79300 * P * H) / (1 + MgATP / Kmgatp), a4 = (639 * MgATP) / Kmgatp / (1 + MgATP / Kmgatp), b4 = (40 * (s.ki / Kki) ** 2) / dI;
  const x1 = a4 * a1 * a2 + b2 * b4 * b3 + a2 * b4 * b3 + b3 * a1 * a2, x2 = b2 * b1 * b4 + a1 * a2 * a3 + a3 * b1 * b4 + a2 * a3 * b4;
  const x3 = a2 * a3 * a4 + b3 * b2 * b1 + b2 * b1 * a4 + a3 * a4 * b1, x4 = b4 * b3 * b2 + a3 * a4 * a1 + b2 * a4 * a1 + b3 * b2 * a1, xs = x1 + x2 + x3 + x4;
  const INaK = 30 * X.nak * (3 * ((x1 / xs) * a3 - (x2 / xs) * b3) - 2 * ((x3 / xs) * a1 - (x4 / xs) * b1));
  // background currents and the sarcolemmal calcium pump
  const IKb = 0.003 * X.Kb * sig(-(v - 14.48) / 18.34) * (v - EK);
  const INab = 3.75e-10 * ghk(vfrt, 1, s.nai, NAO) * F;
  const ICab = 2.5e-8 * 4 * ghk(vfrt, 2, s.cai, 0.341 * CAO) * F;
  const IpCa = (0.0005 * s.cai) / (0.0005 + s.cai);
  // calcium release (RyR), uptake (SERCA), transfer and diffusion
  const bt = 4.75, Jrel_inf = (0.5 * bt * -ICaL) / (1 + (1.5 / s.cajsr) ** 8), tau_rel = Math.max(0.001, bt / (1 + 0.0123 / s.cajsr));
  const btp = 1.25 * bt, Jrel_infp = (0.5 * btp * -ICaL) / (1 + (1.5 / s.cajsr) ** 8), tau_relp = Math.max(0.001, btp / (1 + 0.0123 / s.cajsr));
  const Jrel = (1 - fp) * s.Jrelnp + fp * s.Jrelp;
  const Jupnp = (X.up * 0.004375 * s.cai) / (s.cai + 0.00092), Jupp = (X.up * 2.75 * 0.004375 * s.cai) / (s.cai + 0.00092 - 0.00017);
  const Jup = (1 - fp) * Jupnp + fp * Jupp - (0.0039375 * s.cansr) / 15;
  const Jtr = (s.cansr - s.cajsr) / 100, JdiffNa = (s.nass - s.nai) / 2, JdiffK = (s.kss - s.ki) / 2, Jdiff = (s.cass - s.cai) / 0.2;
  // buffers
  const Bcai = 1 / (1 + (0.05 * X.cmdn * 0.00238) / (0.00238 + s.cai) ** 2 + (0.07 * 0.0005) / (0.0005 + s.cai) ** 2);
  const Bcass = 1 / (1 + (0.047 * 0.00087) / (0.00087 + s.cass) ** 2 + (1.124 * 0.0087) / (0.0087 + s.cass) ** 2);
  const Bcajsr = 1 / (1 + (10 * 0.8) / (0.8 + s.cajsr) ** 2);
  // the derivatives of the concentrations and the voltage (forward Euler)
  const dv = -(INa + INaL + Ito + ICaL + ICaNa + ICaK + IKr + IKs + IK1 + INaCa_i + INaCa_ss + INaK + INab + IKb + IpCa + ICab + stim);
  const dnai = (-(INa + INaL + 3 * INaCa_i + 3 * INaK + INab) * ACAP) / (F * VMYO) + (JdiffNa * VSS) / VMYO;
  const dnass = (-(ICaNa + 3 * INaCa_ss) * ACAP) / (F * VSS) - JdiffNa;
  const dki = (-(Ito + IKr + IKs + IK1 + IKb + stim - 2 * INaK) * ACAP) / (F * VMYO) + (JdiffK * VSS) / VMYO;
  const dkss = (-ICaK * ACAP) / (F * VSS) - JdiffK;
  const dcai = Bcai * ((-(IpCa + ICab - 2 * INaCa_i) * ACAP) / (2 * F * VMYO) - (Jup * VNSR) / VMYO + (Jdiff * VSS) / VMYO);
  const dcass = Bcass * ((-(ICaL - 2 * INaCa_ss) * ACAP) / (2 * F * VSS) + (Jrel * VJSR) / VSS - Jdiff);
  const dcansr = Jup - (Jtr * VJSR) / VNSR, dcajsr = Bcajsr * (Jtr - Jrel);
  const dCaMKt = 0.05 * CaMKb * (CaMKb + s.CaMKt) - 0.00068 * s.CaMKt;
  s.v += dt * dv; s.nai += dt * dnai; s.nass += dt * dnass; s.ki += dt * dki; s.kss += dt * dkss; s.cai += dt * dcai; s.cass += dt * dcass;
  s.cansr += dt * dcansr; s.cajsr += dt * dcajsr; s.CaMKt += dt * dCaMKt;
  // the gates (Rush-Larsen)
  s.m = rl(s.m, mss, tm); s.hf = rl(s.hf, hss, thf); s.hs = rl(s.hs, hss, ths); s.j = rl(s.j, hss, tj); s.hsp = rl(s.hsp, hssp, 3 * ths); s.jp = rl(s.jp, hss, 1.46 * tj);
  s.mL = rl(s.mL, mLss, tm); s.hL = rl(s.hL, hLss, thL); s.hLp = rl(s.hLp, hLssp, 3 * thL);
  s.a = rl(s.a, ass, ta); s.iF = rl(s.iF, iss, tiF); s.iS = rl(s.iS, iss, tiS); s.ap = rl(s.ap, assp, ta); s.iFp = rl(s.iFp, iss, dtiDev * dtiRec * tiF); s.iSp = rl(s.iSp, iss, dtiDev * dtiRec * tiS);
  s.d = rl(s.d, dss, td); s.ff = rl(s.ff, fss, tff); s.fs = rl(s.fs, fss, tfs); s.fcaf = rl(s.fcaf, fss, tfcaf); s.fcas = rl(s.fcas, fss, tfcas); s.jca = rl(s.jca, fss, 75);
  s.ffp = rl(s.ffp, fss, 2.5 * tff); s.fcafp = rl(s.fcafp, fss, 2.5 * tfcaf); s.nca = rl(s.nca, (anca * k2n) / km2n, 1 / km2n);
  s.xrf = rl(s.xrf, xrss, txrf); s.xrs = rl(s.xrs, xrss, txrs); s.xs1 = rl(s.xs1, xs1ss, txs1); s.xs2 = rl(s.xs2, xs1ss, txs2); s.xk1 = rl(s.xk1, xk1ss, txk1);
  s.Jrelnp = rl(s.Jrelnp, Jrel_inf, tau_rel); s.Jrelp = rl(s.Jrelp, Jrel_infp, tau_relp);
  return { INa, INaL, Ito, ICaL, IKr, IKs, IK1, INaCa: INaCa_i + INaCa_ss, INaK, Jrel, Jup };
}

/** the step at a time in the beat (ms after the stimulus): short through the upstroke, longer through the plateau and at rest */
export const ORD_FAST_STEP = (t: number): number => (t < 10 ? 0.01 : t < 400 ? 0.1 : 0.25);
const stepAt = (t: number): number => (t < 10 ? 0.005 : t < 400 ? 0.02 : 0.05);

export interface OrdSample extends OrdCurrents { t: number; v: number; cai: number }
/** One beat of `bcl` ms from state `s` (changed in place), stimulated at its start. `every`: keep a sample every so many
 *  ms (`peak` is the largest of each current over every step, kept or not, with its sign) */
export function ordBeat(s: OrdState, bcl = 1000, every = 0, epi = false, step = stepAt): OrdSample[] & { peak?: OrdCurrents } {
  const out: OrdSample[] & { peak?: OrdCurrents } = [];
  let t = 0, next = 0, peak: OrdCurrents | null = null;
  while (t < bcl - 1e-9) {
    const dt = Math.min(step(t), bcl - t), stim = t < ORD_STIM.duration ? ORD_STIM.amp : 0;
    const keep = every > 0 && t >= next - 1e-9, v = s.v, cai = s.cai, c = ordStep(s, dt, stim, epi);
    if (keep) { out.push({ t, v, cai, ...c }); next += every; }
    if (!peak) peak = { ...c }; else for (const k in c) { const key = k as keyof OrdCurrents; if (Math.abs(c[key]) > Math.abs(peak[key])) peak[key] = c[key]; }
    t += dt;
  }
  if (peak) out.peak = peak;
  return out;
}
/** pace from `s0` (the CellML file's state if none) for `n` beats at `bcl` ms; returns the last state */
export function ordPace(n: number, bcl = 1000, epi = false, s0: OrdState = ORD_INITIAL): OrdState {
  const s = { ...s0 };
  for (let k = 0; k < n; k++) ordBeat(s, bcl, 0, epi);
  return s;
}
