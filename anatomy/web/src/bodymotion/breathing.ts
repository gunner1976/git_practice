/**
 * Breathing, on the body itself: ribs, sternum, diaphragm and lungs, with a spirogram and live numbers, in seven states.
 *
 * COMPUTED, not recorded. The shapes are the atlas's (and the female body's, carried from it). What moves them is
 * worked out here from published physiology: a volume of air over time (the spirogram), and from that volume the turn
 * of each rib about an axis through its head and the descent of the dome of the diaphragm, each tied to measured
 * values at stated lung volumes. Every number is a constant below with its source; a constant that is a drawing choice
 * ends in _DRAWN and says so. Sources opened for this file:
 *   OpenStax Anatomy and Physiology 2e, 22.3 and 22.4; OpenStax Biology 2e, 39.2 and 39.3;
 *   StatPearls chapters, read as the book XML that Europe PMC serves for each NBK number;
 *   Lutfi 2017 and Boussuges et al. 2021 and Addison et al. 2024 (open access, full text);
 *   Wilson et al. 1987 and Beyer et al. 2016 (their abstracts on PubMed only: the full papers are not open).
 *
 * How the picture is made (see ../player.ts for the engine):
 *   ribs and sternum   `rigid` tracks: each rib turns as a whole about its own axis, the sternum rides on the true ribs;
 *   everything soft    two `field` tracks (lattices of displacements): one is the chest wall's motion carried into what
 *                      lies between and against the ribs (costal cartilages, intercostal muscles, pleura, lung, skin),
 *                      the other is the descent of the dome carried into the lungs above it and the organs under it.
 *                      Both fall to nothing at the spine, the trachea and main bronchi, and away from the chest.
 */
import { sample, type Curve, type FieldTrack, type Motion, type MotionPhase, type Readout, type RigidTrack, type Track, type TraceTrack, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { AIR, SWITCH_LPM, airflowNote, airflowTrack, measureAirway, type Opening } from './airflow.ts';

// ---------------------------------------------------------------- volumes (litres of air)
/** Tidal volume. measured: about 500 mL, the air that enters the lungs in a quiet breath (OpenStax Anatomy and Physiology 2e, 22.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/22-3-the-process-of-breathing). 0.5 L in OpenStax Biology 2e, table 39.1 */
export const TV = 0.5;
/** Inspiratory reserve volume. measured: 3.1 L, average adult male (OpenStax Biology 2e, table 39.1; https://openstax.org/books/biology-2e/pages/39-2-gas-exchange-across-respiratory-surfaces) */
const IRV = 3.1;
/** Expiratory reserve volume. measured: 1.2 L, average adult male (the same table); "up to 1200 milliliters for males" in OpenStax Anatomy and Physiology 2e, 22.3 */
const ERV = 1.2;
/** Residual volume. measured: 1.2 L, average adult male (OpenStax Biology 2e, table 39.1; https://openstax.org/books/biology-2e/pages/39-2-gas-exchange-across-respiratory-surfaces) */
const RV = 1.2;
/** Functional residual capacity, ERV + RV. measured: 2.4 L (the same table) */
export const FRC = ERV + RV;
/** Total lung capacity. measured: 6.0 L (the same table); about 6000 mL for males and about 4200 mL for females in OpenStax Anatomy and Physiology 2e, 22.3 */
const TLC = RV + ERV + TV + IRV;
/** Vital capacity, ERV + TV + IRV. measured: 4.8 L (the same table); "between 4000 and 5000 milliliters" in OpenStax Anatomy and Physiology 2e, 22.3 */
const VC = ERV + TV + IRV;
/** Inspiratory capacity, TV + IRV: from FRC to TLC. measured: 3.6 L (the same table) */
const IC = TV + IRV;
/** Total lung capacity of the average woman. measured: about 4200 mL (OpenStax Anatomy and Physiology 2e, 22.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/22-3-the-process-of-breathing). Said in the note on the female body; the curves are the male table's */
const TLC_FEMALE = 4.2;
/** Anatomical dead space. measured: about 150 mL a breath, some 30 % of a normal tidal volume (Omole, Launico and Coppola, Physiology, Lung Dead Space, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK482501/) */
export const DEAD_SPACE = 0.15;

// ---------------------------------------------------------------- timing
/** Breaths a minute at rest. measured: 12 to 18 in adults (OpenStax Anatomy and Physiology 2e, 22.3); 12 to 20 (Chourpiliadis and Bhardwaj, Physiology, Respiratory Rate, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK537306/). 15 is drawn here, inside both */
export const RATE = 15;
/** Inspiration to expiration in time. measured: 1 to 2 as the normal value for a person breathing spontaneously, lengthening to 1 to 4 or more where the airways are obstructed (Addison et al. 2024, IEEE J Transl Eng Health Med 12:721, quoting the textbook view; https://doi.org/10.1109/JTEHM.2024.3496196) */
export const I_TO_E = 2;
/** How quickly a passive expiration dies away: the time constant of the shape drawn between the measured end points (start of expiration, FRC). Not measured: chosen so that the flow peaks near half a litre a second and the last second of the breath is the pause */
export const RECOIL_TAU_DRAWN = 0.35;
/** Ventilation in hard exercise. measured: from about 10 L/min at rest to more than 100 L/min at high intensity (Patel, Horenstein and Zwibel, Exercise Physiology, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK482280/) */
const EXERCISE_VENTILATION = 100;
/** How that 100 L/min is divided here: 40 breaths a minute of 2.5 L, begun 0.6 L below FRC, in and out in equal time. A drawing choice (the source gives the total only): about half the vital capacity a breath */
const EXERCISE_RATE_DRAWN = 40, EXERCISE_TV_DRAWN = EXERCISE_VENTILATION / EXERCISE_RATE_DRAWN, EXERCISE_BELOW_FRC_DRAWN = 0.6;

// ---------------------------------------------------------------- forced expiration
/** FEV1 over FVC in health. measured: FEV1 is about 75 % to 85 % of the FVC in healthy lungs (David, Goldin and Edwards, Forced Expiratory Volume, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK540970/); above 0.70 is read as normal (Ponce, Sankari and Sharma, Pulmonary Function Tests, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK482339/) */
const FEV1_RATIO = 0.8;
/** The same in obstruction. measured: below 69 % in obstructive disease (OpenStax Biology 2e, 39.3; https://openstax.org/books/biology-2e/pages/39-3-breathing). 0.5 is the example drawn */
const FEV1_RATIO_OBSTRUCTIVE_DRAWN = 0.5;
/** The same in restriction. measured: 88 % to 90 % in restrictive disease (OpenStax Biology 2e, 39.3); FEV1 and FVC both fall, so the ratio stays normal or rises (David, Goldin and Edwards, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK540970/) */
const FEV1_RATIO_RESTRICTIVE = 0.9;
/** The volumes of the obstructive example: residual volume, FRC and total lung capacity. Direction measured: air trapping raises all three (Denault and Khalil, Physiology, Residual Volume, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK493170/). The sizes are a drawing choice, not a patient */
const OBSTRUCTIVE_DRAWN = { rv: 2.2, frc: 3.4, tlc: 6.4 };
/** The volumes of the restrictive example. Direction measured: FEV1, FVC and total lung capacity are all reduced (David, Goldin and Edwards, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK540970/). The sizes (a total lung capacity of 60 % of normal) are a drawing choice */
const RESTRICTIVE_DRAWN = { rv: 0.9, frc: 1.6, tlc: 3.6 };

// ---------------------------------------------------------------- pressures
/** Millimetres of mercury in a centimetre of water (the density of mercury, 13.595 times water's) */
const MMHG_PER_CMH2O = 1 / 1.3595;
/** Intrapleural pressure at rest and at the end of a quiet inspiration. measured: it drops from -5 to -8 cmH2O during tidal inspiration (Lutfi 2017, Multidiscip Respir Med 12:3; https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5299792/). That is -3.7 to -5.9 mmHg: "approximately -4 mm Hg" at rest in OpenStax Anatomy and Physiology 2e, 22.3, and in Neupane and Jamil, Physiology, Transpulmonary Pressure, StatPearls (https://www.ncbi.nlm.nih.gov/books/NBK559004/) */
const PLEURAL_REST_CMH2O = -5, PLEURAL_INSPIRED_CMH2O = -8;
/** Alveolar pressure in a quiet inspiration. measured: one cmH2O below atmospheric (Lutfi 2017, as above): 0.74 mmHg. Here it is put at the moment of fastest flow and made proportional to flow at every other moment, so it is as far above atmospheric in expiration as the flow out is fast: that shape is drawn */
const ALVEOLAR_SWING_CMH2O = 1;
/** Gas pressures. measured: oxygen about 104 mmHg in alveolar air and about 100 mmHg in the blood of the pulmonary veins; carbon dioxide about 40 mmHg in the alveoli and about 45 mmHg in the blood arriving in the capillaries; oxygen about 40 mmHg in blood returning from the tissues (OpenStax Anatomy and Physiology 2e, 22.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/22-4-gas-exchange). Steady values: the small swing with each breath is not drawn */
export const GAS = { alveolarO2: 104, leavingO2: 100, alveolarCO2: 40, arrivingCO2: 45, arrivingO2: 40 };

// ---------------------------------------------------------------- ventilation and perfusion
/** Barometric pressure at sea level (mmHg) and the respiratory exchange ratio of the alveolar gas equation. measured: "Pb is the barometric pressure (760 mmHg at sea level)"; "R is the respiratory quotient and is approximately 0.8 at steady state on standard diet"; the worked example given there is PAO2 = 0.21 × (760 − 47) − (40/0.8) = 100 mmHg (Sarkar, Niranjan and Banyal 2017, Lung India 34:47; https://pmc.ncbi.nlm.nih.gov/articles/PMC5234199/). The water vapour pressure, 47 mmHg, is airflow.ts's own alvH2O, from OpenStax 22.4 */
const BAROMETRIC = 760, EXCHANGE_RATIO = 0.8;
/** The alveolar-arterial difference in oxygen in health, and how it changes with age (mmHg). measured: "In young person, the A-a oxygen difference is <10 mmHg"; "The A-a oxygen difference increases with age ... The drop in PaO2 after 70 years is about 0.43 mmHg per year"; a widened difference means a shunt, a diffusion problem or V/Q mismatch, while hypoventilation alone leaves it normal (Sarkar et al. 2017, as above) */
const AA_YOUNG_MAX = 10, PAO2_FALL_PER_YEAR_OVER_70 = 0.43;
/** The share of the cardiac output that is shunt even in health, per cent, and the normal whole-lung ventilation-perfusion ratio. measured: "Normally, we have a small fraction of the shunt (2-3% of CO)" through bronchial, mediastinal and thebesian veins; "Normal V/Q level is 0.8"; "Ventilation and perfusion is higher at the base and lower at the apex of the lungs. However, V/Q ratio is higher at the apex and lower at the base" (Sarkar et al. 2017, as above) */
const SHUNT_PCT = [2, 3] as [number, number], VQ_WHOLE_LUNG = 0.8;
/** The ratio at the top and the bottom of the upright lung. Reference: the figures physiology texts give, about 3 at the apex and about 0.6 at the base; no open-access source giving these two numbers was found while this was built, so they are marked as drawn. Their direction is measured (Sarkar et al. 2017, as above), and the shape between them here is a straight line in the logarithm of the ratio: drawn */
const VQ_APEX_DRAWN = 3.0, VQ_BASE_DRAWN = 0.6;
/** How much less blood the apex gets than the base, as a ratio. Drawn: the gradient of perfusion is steeper than that of ventilation (measured, Sarkar et al. 2017) and this is the factor used to draw it; the ventilation gradient then follows from the two ratios above */
const PERFUSION_APEX_OVER_BASE_DRAWN = 1 / 20;
/** How the ratio is drawn between the base and the apex: it rises as the height to this power, so most of the lung sits near the whole-lung value and only the top few slices run high. Drawn, and chosen so that the two drawn curves' totals come out at the measured whole-lung ratio of 0.8 (a straight line in the logarithm would give 1.1, which would contradict it) */
const VQ_SHAPE_DRAWN = 1.75;

// ---------------------------------------------------------------- the chest wall and the diaphragm
const DEG = Math.PI / 180;
/** How far each rib turns between FRC and TLC. measured, by computed tomography of two men lying down: the pump-handle and bucket-handle parts of the turn are 11 and 13 degrees for rib 3, and both fall with rib number to 7 and 10 degrees at rib 7; the axis passes near the spine, at about 35 degrees to the midplane for all five ribs (Wilson, Rehder, Krayer, Hoffman, Whitney and Rodarte 1987, J Appl Physiol 62:1872; abstract, https://pubmed.ncbi.nlm.nih.gov/3597261/). Seen in the abstract only, which does not define the two parts. They are taken here in the usual sense: pump-handle, a turn about the side-to-side axis through the head of the rib (the front end rises and carries the sternum forwards and up); bucket-handle, a turn about the line from the head of the rib to the sternal end of its cartilage, the two joints the handle hangs between (the side of the rib swings up and out, its two ends stay). So read, the one turn they add up to has its axis at 37 to 40 degrees to the midplane for ribs 3 and 7 of this body, which agrees with the 35 reported */
const RIB_TURN = { from: 3, to: 7, pump: [11 * DEG, 7 * DEG], bucket: [13 * DEG, 10 * DEG] };
/** Ribs the measurement does not cover. Drawn: ribs 1 and 2 are given rib 3's angles, ribs 8 to 12 continue the measured decline. Its direction is measured: the range of motion of the costovertebral joints falls steadily from the first to the tenth (Beyer, Van Sint Jan, Chèze, Sholukha and Feipel 2016, Respir Physiol Neurobiol 232:57; abstract, https://pubmed.ncbi.nlm.nih.gov/27421681/) */
const pumpOf = (rib: number) => Math.max(0, RIB_TURN.pump[0] + ((Math.max(rib, RIB_TURN.from) - RIB_TURN.from) * (RIB_TURN.pump[1] - RIB_TURN.pump[0])) / (RIB_TURN.to - RIB_TURN.from));
const bucketOf = (rib: number) => Math.max(0, RIB_TURN.bucket[0] + ((Math.max(rib, RIB_TURN.from) - RIB_TURN.from) * (RIB_TURN.bucket[1] - RIB_TURN.bucket[0])) / (RIB_TURN.to - RIB_TURN.from));
/** How the turn follows the volume between and beyond the two volumes it was measured at: in proportion to the air above FRC, and by the same proportion below FRC. A drawing choice: the same Beyer 2016 abstract reports that most of the movement comes in the lower half of the inspiratory capacity */
const ribShare_DRAWN = (aboveFrc: number) => aboveFrc / IC;
/** Descent of the dome of the diaphragm. measured, by M-mode ultrasound of the right side in seated men: 1.9 cm (SD 0.5; normal 0.9 to 2.8) in quiet breathing and 6.6 cm (SD 1.3; normal 4.1 to 9.0) from FRC to TLC; in women 1.7 and 5.4 cm (Boussuges, Finance, Chaumet and Brégeon 2021, ERJ Open Res 7:00714-2020; https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7983192/) */
const DOME_QUIET = 0.019, DOME_DEEP = 0.066;
/** The same below FRC, where it was not measured: the dome rises by the deep breath's centimetres to the litre. Drawn */
const DOME_PER_LITRE_BELOW_DRAWN = DOME_DEEP / IC;
/** descent of the dome (metres, down positive) for a volume of air above FRC (litres): straight lines through the measured points, the quiet breath taken to be the 0.5 L tidal volume */
function domeDescent(above: number) {
  if (above <= 0) return above * DOME_PER_LITRE_BELOW_DRAWN;
  if (above <= TV) return (above / TV) * DOME_QUIET;
  return DOME_QUIET + ((above - TV) / (IC - TV)) * (DOME_DEEP - DOME_QUIET);
}
/** How far from a moving surface (a rib, the sternum, the dome) soft tissue is still carried whole, and where it is left alone: metres. Drawn: wide enough for the skin and muscle over the ribs, narrow enough that the arm stays where it is */
const CARRY_DRAWN = 0.04, LET_GO_DRAWN = 0.09;
/** The belly wall that the dome's descent pushes out: as wide as this share of the widest span of the ribs, and moved whole from this far in front of the lumbar spine (less behind it): metres. Drawn */
const BELLY_WIDTH_DRAWN = 0.95, BELLY_DEPTH_DRAWN = 0.09;
/** The spacing of the lattice the two fields are worked out on: metres. Drawn: about half the distance between two ribs */
const LATTICE_DRAWN = 0.0135;
/** How much of the diaphragm's height above its rim is muscle that gives as the dome descends (the dome above it moves as one): metres. Drawn */
const DOME_RAMP_DRAWN = 0.045;
/** How far above the dome the lung is drawn down with it, and how far below it the organs of the belly are pushed: metres. Drawn: long enough that no layer is folded through the next at the deepest breath */
const DOME_REACH_UP_DRAWN = 0.11, DOME_REACH_DOWN_DRAWN = 0.08;

// ---------------------------------------------------------------- the body's own geometry
const ORDINAL = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
const SIDES: ['l' | 'r', number][] = [['l', 1], ['r', -1]];
const ribRef = (k: number, side: 'l' | 'r') => `${ORDINAL[k - 1]} rib@${side}`;
/** the middle of the `share` of points for which `score` is least */
function extreme(P: Float32Array, score: (x: number, y: number, z: number) => number, share = 0.03): Vec3 {
  const n = P.length / 3, idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => score(P[a * 3], P[a * 3 + 1], P[a * 3 + 2]) - score(P[b * 3], P[b * 3 + 1], P[b * 3 + 2])).slice(0, Math.max(Math.min(n, 6), Math.floor(n * share)));
  const c: Vec3 = [0, 0, 0];
  for (const i of idx) { c[0] += P[i * 3] / idx.length; c[1] += P[i * 3 + 1] / idx.length; c[2] += P[i * 3 + 2] / idx.length; }
  return c;
}
/** how far a point is moved when it is turned by the rotation vector w about c (exactly, not to first order), added to `out` times k */
function turned(x: number, y: number, z: number, c: Vec3, w: Vec3, k: number, out: Vec3) {
  const th = Math.hypot(w[0], w[1], w[2]);
  if (th < 1e-9) return;
  const ax = w[0] / th, ay = w[1] / th, az = w[2] / th, rx = x - c[0], ry = y - c[1], rz = z - c[2];
  const cx = ay * rz - az * ry, cy = az * rx - ax * rz, cz = ax * ry - ay * rx, dot = ax * rx + ay * ry + az * rz, co = Math.cos(th), si = Math.sin(th);
  out[0] += k * (rx * co + cx * si + ax * dot * (1 - co) - rx); out[1] += k * (ry * co + cy * si + ay * dot * (1 - co) - ry); out[2] += k * (rz * co + cz * si + az * dot * (1 - co) - rz);
}
const smooth = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

/** What is worked out once from the body as loaded: how each rib turns, how the sternum rides, and the two fields. */
interface Chest {
  ribs: { ref: string; rib: number; pivot: Vec3; turn: Vec3 }[];
  sternum: { pivot: Vec3; turn: Vec3; shift: Vec3 } | null;
  box: [Vec3, Vec3]; dims: [number, number, number];
  /** the chest wall's field at total lung capacity, and the dome's for a descent of one metre */
  wall: Float32Array; dome: Float32Array;
  /** the chest, measured on this body at total lung capacity: how much wider (between the two outermost points of the ribs) and deeper (at the middle of the sternum) than at FRC, in metres */
  wider: number; deeper: number;
  /** the front of the belly pushed out by the dome's descent: how far (metres) at its most for a metre of descent, and the area it is spread over (m²); null where it cannot be worked out */
  belly: { perMetre: number; area: number } | null;
  /** the lungs as drawn: the volume their surfaces enclose (litres), and how much each field adds to it (litres at total lung capacity; litres for a metre of descent). null where no surface is to hand */
  lungs: { rest: number; wall: number; domePerMetre: number } | null;
}
function measure(ctx: BodyCtx): Chest | null {
  // every rib that is loaded: its head (the costovertebral joint, which both parts of the turn pass through), the sternal
  // end of its cartilage (for a floating rib, its own tip), and its turn at total lung capacity as one rotation vector:
  // the pump-handle part about the side-to-side axis plus the bucket-handle part about the line between the two ends.
  // (`anchor`: points on the surfaces that have a say in the fields; `kind`: whose motion each speaks for)
  const ribs: Chest['ribs'] = [], anchor: number[] = [], kind: number[] = [];
  const add = (P: Float32Array, n: number, motion: number) => { const count = P.length / 3, step = Math.max(1, Math.floor(count / n)); for (let i = 0; i < count; i += step) { anchor.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); kind.push(motion); } };
  let widest: { p: Vec3; rib: number } | null = null;
  for (let k = 1; k <= 12; k++) for (const [side, sign] of SIDES) {
    const P = ctx.points(ribRef(k, side));
    if (P.length < 9) continue;
    const pivot = extreme(P, (x) => Math.abs(x)), front = extreme(P, (_x, _y, z) => -z, 0.02), out = extreme(P, (x) => -Math.abs(x), 0.01);
    const C = ctx.points(`Costal cartilage of ${ORDINAL[k - 1].toLowerCase()} rib@${side}`), end = C.length >= 9 ? extreme(C, (x) => Math.abs(x), 0.05) : front;
    const len = Math.hypot(end[0] - pivot[0], end[1] - pivot[1], end[2] - pivot[2]) || 1, b = (sign * bucketOf(k)) / len;
    ribs.push({ ref: ribRef(k, side), rib: k, pivot, turn: [-pumpOf(k) + b * (end[0] - pivot[0]), b * (end[1] - pivot[1]), b * (end[2] - pivot[2])] });
    add(P, 26, ribs.length - 1); anchor.push(...front, ...pivot); kind.push(ribs.length - 1, ribs.length - 1);
    if (C.length >= 9) add(C, 9, ribs.length - 1);                    // (its cartilage goes with it: the two ends of the handle do not move apart)
    if (!widest || Math.abs(out[0]) > Math.abs(widest.p[0])) widest = { p: out, rib: ribs.length - 1 };
  }
  if (ribs.length < 12 || !widest) return null;                       // (the skeleton has not arrived)
  const STERNUM = ribs.length, STILL = STERNUM + 1;
  // the sternum: a body moving in the midplane, fitted to where the true ribs would carry the sternal ends of their cartilages
  let sternum: Chest['sternum'] = null;
  {
    const ends: { p: Vec3; d: Vec3 }[] = [];
    for (let k = 1; k <= 7; k++) for (const [side] of SIDES) {
      const C = ctx.points(`Costal cartilage of ${ORDINAL[k - 1].toLowerCase()} rib@${side}`), r = ribs.find((x) => x.ref === ribRef(k, side));
      if (C.length < 9 || !r) continue;
      const p = extreme(C, (x) => Math.abs(x), 0.05), d: Vec3 = [0, 0, 0];
      turned(p[0], p[1], p[2], r.pivot, r.turn, 1, d); ends.push({ p, d });
    }
    if (ends.length >= 4) {
      const n = ends.length, y0 = ends.reduce((a, e) => a + e.p[1], 0) / n, z0 = ends.reduce((a, e) => a + e.p[2], 0) / n, ty = ends.reduce((a, e) => a + e.d[1], 0) / n, tz = ends.reduce((a, e) => a + e.d[2], 0) / n;
      let num = 0, den = 0;
      for (const e of ends) { const ry = e.p[1] - y0, rz = e.p[2] - z0; num += -(e.d[1] - ty) * rz + (e.d[2] - tz) * ry; den += ry * ry + rz * rz; }
      sternum = { pivot: [0, y0, z0], turn: [den > 0 ? num / den : 0, 0, 0], shift: [0, ty, tz] };
      add(ctx.points('Sternum.g'), 36, STERNUM);
    }
  }
  // what stays where it is: the spine, the windpipe and the two main bronchi
  for (const ref of ['Thoracic vertebrae.g', 'Lumbar vertebrae.g', 'Vertebra C7', 'Vertebra C6']) add(ctx.points(ref), ref.endsWith('.g') ? 110 : 10, STILL);
  for (const ref of ['Trachea', 'Left main bronchus', 'Right main bronchus']) add(ctx.points(ref), 14, STILL);
  // the dome: the top of the diaphragm as a map of heights over the ground plan, and how much of the descent each place
  // takes. Its rim (the lowest of it, looking outwards from its middle in each direction) is where it is fastened to the
  // lower ribs, their cartilages and the spine, and is left to them; the muscle rising from the rim gives more the higher
  // it is, and the dome above moves down as one.
  const dia = ctx.points('Diaphragm'), CELL = 0.011;
  let domeAt: (x: number, z: number, out: { h: number; rise: number }) => boolean = () => false;
  if (dia.length >= 9) {
    let cx = 0, cz = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const n = dia.length / 3, SECT = 20, rim = new Float32Array(SECT).fill(Infinity);
    for (let i = 0; i < n; i++) { const x = dia[i * 3], z = dia[i * 3 + 2]; cx += x / n; cz += z / n; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const sector = (x: number, z: number) => Math.min(SECT - 1, Math.floor(((Math.atan2(z - cz, x - cx) + Math.PI) / (2 * Math.PI)) * SECT));
    for (let i = 0; i < n; i++) { const k = sector(dia[i * 3], dia[i * 3 + 2]); rim[k] = Math.min(rim[k], dia[i * 3 + 1]); }
    const gx = Math.max(2, Math.ceil((x1 - x0) / CELL) + 1), gz = Math.max(2, Math.ceil((z1 - z0) / CELL) + 1), H = new Float32Array(gx * gz).fill(-Infinity), R = new Float32Array(gx * gz);
    for (let i = 0; i < n; i++) { const c = Math.min(gz - 1, Math.round((dia[i * 3 + 2] - z0) / CELL)) * gx + Math.min(gx - 1, Math.round((dia[i * 3] - x0) / CELL)); if (dia[i * 3 + 1] > H[c]) H[c] = dia[i * 3 + 1]; }
    for (let pass = 0; pass < 2; pass++) { const was = H.slice(); for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { if (was[j * gx + i] > -Infinity) continue; let sum = 0, got = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = was[(j + b) * gx + i + a]; if (i + a >= 0 && i + a < gx && j + b >= 0 && j + b < gz && q > -Infinity) { sum += q; got++; } } if (got >= 3) H[j * gx + i] = sum / got; } }
    for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const c = j * gx + i; if (H[c] === -Infinity) continue; const k = sector(x0 + i * CELL, z0 + j * CELL); R[c] = smooth(0.006, DOME_RAMP_DRAWN, H[c] - Math.min(rim[k], rim[(k + 1) % SECT], rim[(k + SECT - 1) % SECT])); }
    domeAt = (x, z, out) => {
      const fx = (x - x0) / CELL, fz = (z - z0) / CELL, i = Math.floor(fx), j = Math.floor(fz), ex = fx - i, ez = fz - j;
      let w = 0, h = 0, r = 0;
      for (let c = 0; c < 4; c++) { const a = c & 1, b = c >> 1, ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= gx || jj >= gz) continue; const q = jj * gx + ii; if (H[q] === -Infinity) continue; const k = (a ? ex : 1 - ex) * (b ? ez : 1 - ez); w += k; h += k * H[q]; r += k * R[q]; }
      if (w < 0.05) return false;
      out.h = h / w; out.rise = r * Math.min(1, w * 1.5) / w;      // (and it tapers off at the edge of the ground plan)
      return true;
    };
  }
  // the box: everything within reach of a moving surface
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < anchor.length / 3; i++) { if (kind[i] === STILL) continue; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], anchor[i * 3 + a] - LET_GO_DRAWN - 0.005); hi[a] = Math.max(hi[a], anchor[i * 3 + a] + LET_GO_DRAWN + 0.005); } }
  // the belly: from the bottom of the sternum (the xiphoid) down to the top of the pubic symphysis, in front of the lumbar
  // spine, out to the lower ribs at the sides. The box is taken down and forward to hold it.
  const sternumP = ctx.points('Sternum.g'), lumbar = ctx.points('Lumbar vertebrae.g'), hip = ctx.points('Hip bone');
  let belly: { top: number; bottom: number; half: number; spine: number } | null = null;
  if (sternumP.length >= 9 && lumbar.length >= 9 && hip.length >= 9) {
    const top = extreme(sternumP, (_x, y) => y, 0.02)[1];
    const front = Array.from({ length: hip.length / 3 }, (_, i) => i).filter((i) => Math.abs(hip[i * 3]) < 0.03);   // (the pubic bones, at the midline)
    const pub = front.length ? front.reduce((a, i) => Math.max(a, hip[i * 3 + 1]), -Infinity) : NaN;
    const spine = extreme(lumbar, (_x, _y, z) => -z, 0.02)[2];
    if (Number.isFinite(pub) && top - pub > 0.12) {
      belly = { top, bottom: pub, half: Math.abs(widest.p[0]) * BELLY_WIDTH_DRAWN, spine };
      lo[1] = Math.min(lo[1], pub - 0.03); hi[2] = Math.max(hi[2], extreme(sternumP, (_x, _y, z) => -z, 0.02)[2] + 0.12);
      lo[0] = Math.min(lo[0], -belly.half - 0.03); hi[0] = Math.max(hi[0], belly.half + 0.03);
    }
  }
  const dims = [0, 1, 2].map((a) => Math.min(72, Math.max(2, Math.ceil((hi[a] - lo[a]) / LATTICE_DRAWN) + 1))) as [number, number, number];
  // The fields. At each point of the lattice:
  //  - the chest wall's motion is that of the ribs and sternum near it, each saying where its own motion would carry THAT
  //    point (a rib, with its cartilage: its turn about its axis; the sternum: its ride) with a say that falls with the
  //    fourth power of its distance: tissue against a rib moves exactly as the rib does, and tissue between two ribs is
  //    shared between them;
  //  - how much of that motion the point takes falls from all, at the wall, to none at what stays still (the spine, the
  //    windpipe), by how near each is, and to none at the middle of the dome;
  //  - the dome's descent is taken whole at the dome and less with height above it (the lower lung is drawn down) and
  //    with depth below it (the organs under it are pushed down), place by place over the ground plan.
  const A = Float32Array.from(anchor), K = Uint8Array.from(kind), nA = K.length, says = new Float64Array(STERNUM + 1), EPS2 = 0.004 ** 2, d: Vec3 = [0, 0, 0], at = { h: 0, rise: 0 };
  const [nx, ny, nz] = dims, wall = new Float32Array(nx * ny * nz * 3), dome = new Float32Array(nx * ny * nz * 3);
  const inside = (P: Float32Array, i: number) => P[i] > lo[0] - 0.12 && P[i] < hi[0] + 0.12 && P[i + 1] > lo[1] - 0.12 && P[i + 1] < hi[1] + 0.12;
  const use: number[] = []; for (let i = 0; i < nA; i++) if (K[i] !== STILL || inside(A, i * 3)) use.push(i);
  /** how much of a motion a point takes: by how near it is to what moves that way, against how near it is to everything else (fourth powers of the two distances) */
  const share = (mine: number, others: number) => { if (!Number.isFinite(others)) return 1; if (!Number.isFinite(mine)) return 0; const a = others * others, b = mine * mine; return (a * a) / (a * a + b * b + 1e-18); };
  for (let iz = 0; iz < nz; iz++) for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
    const x = lo[0] + (ix / (nx - 1)) * (hi[0] - lo[0]), y = lo[1] + (iy / (ny - 1)) * (hi[1] - lo[1]), z = lo[2] + (iz / (nz - 1)) * (hi[2] - lo[2]), o = ((iz * ny + iy) * nx + ix) * 3;
    if (ix === 0 || iy === 0 || iz === 0 || ix === nx - 1 || iy === ny - 1 || iz === nz - 1) continue;     // nothing at the faces of the box
    says.fill(0);
    let all = 0, nearWall = Infinity, nearStill = Infinity;
    for (const i of use) {
      const dx = x - A[i * 3], dy = y - A[i * 3 + 1], dz = z - A[i * 3 + 2], q = dx * dx + dy * dy + dz * dz, k = K[i];
      if (k === STILL) { if (q < nearStill) nearStill = q; }
      else { const w = 1 / ((q + EPS2) * (q + EPS2)); says[k] += w; all += w; if (q < nearWall) nearWall = q; }
    }
    // the dome over (or under) this place: how far off it is, and how much of the descent it takes there
    let held = 0;
    if (domeAt(x, z, at) && at.rise > 0.01) {
      const up = y - at.h;
      // (against the chest wall the lung is drawn down over a shorter height: its lower edge slides down the wall, the lung above it stays with the ribs)
      dome[o + 1] = -at.rise * (up >= 0 ? 1 - smooth(0.004, Math.min(DOME_REACH_UP_DRAWN, Math.sqrt(nearWall) + 0.05), up) : 1 - smooth(0.004, DOME_REACH_DOWN_DRAWN, -up));
      held = at.rise * (1 - smooth(0.01, 0.06, Math.abs(up))) * smooth(0.015, 0.045, Math.sqrt(nearWall));   // (the middle of the dome is not lifted by the ribs around it; its edge, fastened to them, is)
    }
    const carry = 1 - smooth(CARRY_DRAWN, LET_GO_DRAWN, Math.sqrt(nearWall));
    if (carry <= 0 || all <= 0) continue;
    d[0] = d[1] = d[2] = 0;
    for (let k = 0; k < STERNUM; k++) if (says[k] > all * 1e-4) turned(x, y, z, ribs[k].pivot, ribs[k].turn, says[k] / all, d);
    if (sternum && says[STERNUM] > all * 1e-4) { const s = says[STERNUM] / all; turned(x, y, z, sternum.pivot, sternum.turn, s, d); d[1] += s * sternum.shift[1]; d[2] += s * sternum.shift[2]; }
    const take = carry * share(Math.sqrt(nearWall), Math.sqrt(nearStill)) * (1 - held);
    wall[o] = d[0] * take; wall[o + 1] = d[1] * take; wall[o + 2] = d[2] * take;
  }
  // the chest's own measures at total lung capacity
  const out: Vec3 = [0, 0, 0];
  turned(widest.p[0], widest.p[1], widest.p[2], ribs[widest.rib].pivot, ribs[widest.rib].turn, 1, out);
  const wider = 2 * Math.abs(widest.p[0] + out[0]) - 2 * Math.abs(widest.p[0]), deeper = sternum ? sternum.shift[2] : 0;
  // the lungs as drawn: what the two fields do to the volume their surfaces enclose
  let lungs: Chest['lungs'] = null;
  const surf = ctx.surfaces?.('Lungs.g') ?? [];
  if (surf.length) {
    const at = (F: Float32Array, px: number, py: number, pz: number, k: number, to: Vec3) => {
      const gx = ((px - lo[0]) / (hi[0] - lo[0])) * (nx - 1), gy = ((py - lo[1]) / (hi[1] - lo[1])) * (ny - 1), gz = ((pz - lo[2]) / (hi[2] - lo[2])) * (nz - 1);
      to[0] = px; to[1] = py; to[2] = pz;
      if (gx < 0 || gy < 0 || gz < 0 || gx > nx - 1 || gy > ny - 1 || gz > nz - 1) return;
      const jx = Math.min(nx - 2, Math.floor(gx)), jy = Math.min(ny - 2, Math.floor(gy)), jz = Math.min(nz - 2, Math.floor(gz)), fx = gx - jx, fy = gy - jy, fz = gz - jz;
      for (let c = 0; c < 8; c++) { const ax = c & 1, ay = (c >> 1) & 1, az = c >> 2, w = (ax ? fx : 1 - fx) * (ay ? fy : 1 - fy) * (az ? fz : 1 - fz) * k, q = (((jz + az) * ny + jy + ay) * nx + jx + ax) * 3; to[0] += w * F[q]; to[1] += w * F[q + 1]; to[2] += w * F[q + 2]; }
    };
    const volume = (F: Float32Array | null, k: number) => {
      let v = 0; const a: Vec3 = [0, 0, 0], b: Vec3 = [0, 0, 0], c: Vec3 = [0, 0, 0];
      for (const s of surf) { const P = s.positions, I = s.index; for (let t = 0; t + 2 < I.length; t += 3) {
        const i = I[t] * 3, j = I[t + 1] * 3, l = I[t + 2] * 3;
        if (F) { at(F, P[i], P[i + 1], P[i + 2], k, a); at(F, P[j], P[j + 1], P[j + 2], k, b); at(F, P[l], P[l + 1], P[l + 2], k, c); } else { a[0] = P[i]; a[1] = P[i + 1]; a[2] = P[i + 2]; b[0] = P[j]; b[1] = P[j + 1]; b[2] = P[j + 2]; c[0] = P[l]; c[1] = P[l + 1]; c[2] = P[l + 2]; }
        v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      } }
      return Math.abs(v) * 1000;
    };
    const rest = volume(null, 0);
    lungs = { rest, wall: volume(wall, 1) - rest, domePerMetre: (volume(dome, 0.02) - rest) / 0.02 };
  }
  // The belly wall. What lies under the dome cannot be squeezed (it is mostly water): the volume the dome sweeps down, which
  // is the volume it adds to the lungs above it (measured just above, on this body), must come out at the belly. It is
  // spread over the front of the belly by a drawn profile (most at the middle of its height, none at the xiphoid or the
  // pubis, fading towards the flanks), and carried from the skin back into what lies in front of the spine.
  let bellyOut: Chest['belly'] = null;
  if (belly && lungs && lungs.domePerMetre > 0) {
    const B = belly, wy = (y: number) => { const u = (y - B.bottom) / (B.top - B.bottom); return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 0.8; };
    const wx = (x: number) => 1 - smooth(0.55 * B.half, B.half, Math.abs(x));
    // the costal margin: for each 1 cm across, the lowest point of the front of the lower cartilages and ribs
    const marg = new Map<number, number>();
    for (let k = 7; k <= 10; k++) for (const [side] of SIDES) for (const P of [ctx.points(`Costal cartilage of ${ORDINAL[k - 1].toLowerCase()} rib@${side}`), ctx.points(ribRef(k, side))]) {
      for (let i = 0; i < P.length; i += 3) { if (P[i + 2] < B.spine + 0.05) continue; const bx = Math.round(P[i] * 100); marg.set(bx, Math.min(marg.get(bx) ?? Infinity, P[i + 1])); }
    }
    const marginAt = (x: number) => { const bx = Math.round(x * 100); for (let d = 0; d < 6; d++) { const m = marg.get(bx + d) ?? marg.get(bx - d); if (m !== undefined) return Math.min(m, B.top); } return B.top; };
    let area = 0; const h = 0.005;
    for (let y = B.bottom; y < B.top; y += h) for (let x = -B.half; x < B.half; x += h) area += wx(x) * wy(y) * (1 - smooth(marginAt(x) - 0.04, marginAt(x), y)) * h * h;
    if (area > 0.005) {
      const perMetre = (lungs.domePerMetre / 1000) / area;
      for (let iz = 1; iz < nz - 1; iz++) for (let iy = 1; iy < ny - 1; iy++) for (let ix = 1; ix < nx - 1; ix++) {
        const x = lo[0] + (ix / (nx - 1)) * (hi[0] - lo[0]), y = lo[1] + (iy / (ny - 1)) * (hi[1] - lo[1]), z = lo[2] + (iz / (nz - 1)) * (hi[2] - lo[2]);
        // (only below the costal margin and below the dome: the diaphragm itself, and the chest above it, are left to the other moves)
        const under = (domeAt(x, z, at) ? 1 - smooth(at.h - 0.05, at.h - 0.01, y) : 1) * (1 - smooth(marginAt(x) - 0.04, marginAt(x), y));
        const w = wx(x) * wy(y) * smooth(B.spine + 0.01, B.spine + BELLY_DEPTH_DRAWN, z) * under;
        if (w > 0) dome[((iz * ny + iy) * nx + ix) * 3 + 2] += perMetre * w;
      }
      bellyOut = { perMetre, area };
    }
  }
  return { ribs, sternum, box: [lo, hi], dims, wall, dome, wider, deeper, lungs, belly: bellyOut };
}

// ---------------------------------------------------------------- the six states
/** samples of every curve: as many as the shader keeps for one (so the ribs, moved here, and the fields, moved there, read the same numbers) */
const N = 128;
const curve = (f: (seconds: number) => number, seconds: number): Curve => sample((t) => f(t * seconds), N);
/** a rise or fall between two levels with no jolt at either end */
const glide = (from: number, to: number, t: number, t0: number, t1: number) => from + (to - from) * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))));
/** flow in litres a second (in: positive) from a volume curve over `seconds` */
const flowOf = (V: Curve, seconds: number, loop: boolean): Curve => V.map((_, k) => { const n = V.length, a = loop ? (k - 1 + (n - 1)) % (n - 1) : Math.max(0, k - 1), b = loop ? (k + 1) % (n - 1) : Math.min(n - 1, k + 1), steps = loop ? 2 : b - a; return ((V[b] - V[a]) / (steps || 1)) * ((n - 1) / seconds); });
const fmt = (v: number, d = 1) => v.toFixed(d);
const SPIRO = '#7fc4ff', FAINT = '#8a9099', WARM = '#e0a458', ROSE = '#e58ca0';

/** the spirogram's brackets: the four volumes that do not overlap, and the capacities made of them */
function spans(v: { rv: number; frc: number; tlc: number; tv: number }): NonNullable<TraceTrack['spans']> {
  return [
    { from: 0, to: v.rv, label: 'RV', col: 0 }, { from: v.rv, to: v.frc, label: 'ERV', col: 0 }, { from: v.frc, to: v.frc + v.tv, label: 'TV', col: 0 }, { from: v.frc + v.tv, to: v.tlc, label: 'IRV', col: 0 },
    { from: 0, to: v.frc, label: 'FRC', col: 1 }, { from: v.rv, to: v.tlc, label: 'VC', col: 1 }, { from: 0, to: v.tlc, label: 'TLC', col: 2 },
  ];
}
const NORMAL = { rv: RV, frc: FRC, tlc: TLC, tv: TV };
/** the lungs drawn with a wet surface while they breathe (wetlook.ts) */
const WET = ['lung'];

function build(ctx: BodyCtx): BodyState[] | null {
  const chest = measure(ctx);
  if (!chest) return null;
  const female = ctx.sex === 'f';
  // what the atlas's own lungs do under these movements, said plainly
  const L = chest.lungs, drawnQuiet = L ? L.wall * ribShare_DRAWN(TV) + L.domePerMetre * DOME_QUIET : 0, drawnDeep = L ? L.wall + L.domePerMetre * DOME_DEEP : 0;
  const lungNote = L ? ` On this body the lungs as drawn enclose ${fmt(L.rest)} L (tissue and air together) and, moved this way, gain ${Math.round(drawnQuiet * 100) * 10} mL in the quiet breath and ${fmt(drawnDeep)} L from FRC to total lung capacity: the numbers and the spirogram are the textbook's ${TV * 1000} mL and ${fmt(IC)} L, which this one body does not match exactly.` : '';
  // where the lungs gain: the dome's share of the quiet breath, which is gained at the bases
  const baseNote = L && drawnQuiet > 0 ? ` In the quiet breath ${Math.round(((L.domePerMetre * DOME_QUIET) / drawnQuiet) * 100)} % of what these lungs gain comes from the dome's descent, so they grow most at their bases.` : '';
  const B = chest.belly;
  const bellyNote = B ? ` The belly wall is pushed forwards by the volume the dome sweeps down (what lies under it is taken as incompressible): spread over ${Math.round(B.area * 1e4)} cm² of the front of the belly, about ${fmt(B.perMetre * DOME_QUIET * 1000, 0)} mm at its most in the quiet breath and ${fmt(B.perMetre * DOME_DEEP * 1000, 0)} mm in the deep one (computed; the profile is drawn, and in life the flanks and the lower ribs take some of it).` : ' The belly wall is not moved.';
  // the air itself, in and out of the airway (airflow.ts), moved by the same volume curve
  const airway = measureAirway(ctx);
  const air = (V: Curve, open: Opening[]): Track[] => { const t = airway ? airflowTrack(airway, V, open) : null; return t ? [t] : []; };
  const airNote = airway ? airflowNote(airway) : '';
  const note = `Computed, not recorded. The shapes are the atlas's; the air in the lungs over time is drawn from textbook volumes (OpenStax), and from it each rib is turned about an axis through its head (angles measured between FRC and total lung capacity, Wilson 1987) and the dome of the diaphragm is lowered (ultrasound, Boussuges 2021); lungs, pleura, cartilages, muscle and skin follow those two.${lungNote}${airNote}${female ? ` The volumes are the average man's; a woman's are smaller (total lung capacity about ${fmt(TLC_FEMALE)} L).` : ''}${baseNote}${bellyNote}`;
  const scaleNote = 'Between the measured volumes the turn of the ribs is drawn in proportion to the air above FRC.';

  /** everything that moves the body, for a volume of air over the cycle (litres, absolute) */
  const moves = (V: Curve): Track[] => {
    const share = V.map((v) => ribShare_DRAWN(v - FRC)), sink = V.map((v) => domeDescent(v - FRC));
    const rigid: RigidTrack[] = chest.ribs.map((r) => ({ kind: 'rigid', parts: [r.ref], pivot: r.pivot, turn: r.turn, curve: share }));
    if (chest.sternum) rigid.push({ kind: 'rigid', parts: ['Sternum.g'], pivot: chest.sternum.pivot, turn: chest.sternum.turn, shift: chest.sternum.shift, curve: share });
    const fields: FieldTrack[] = [
      { kind: 'field', box: chest.box, dims: chest.dims, values: chest.wall, curve: share, except: ['bone', 'tooth'] },
      { kind: 'field', box: chest.box, dims: chest.dims, values: chest.dome, curve: sink, except: ['bone', 'tooth', 'cartilage', 'ligament'] },   // (the cartilages and membranes of the chest wall go with the ribs alone)
    ];
    return [...rigid, ...fields];
  };
  /** the live numbers every state has, for a volume curve, its own FRC, and its flow */
  const live = (V: Curve, frc: number, flow: Curve): Readout[] => [
    { label: 'Above FRC', unit: 'mL', values: V.map((v) => (v - frc) * 1000), sign: true },
    { label: 'Flow (in +)', unit: 'L/s', values: flow, digits: 2, sign: true },
    { label: 'Diaphragm down', unit: 'cm', values: V.map((v) => domeDescent(v - FRC) * 100), digits: 1, sign: true },
    { label: 'Chest wider', unit: 'mm', values: V.map((v) => ribShare_DRAWN(v - FRC) * chest.wider * 1000), digits: 0, sign: true },
    { label: 'Chest deeper', unit: 'mm', values: V.map((v) => ribShare_DRAWN(v - FRC) * chest.deeper * 1000), digits: 0, sign: true },
  ];
  const gases: Readout[] = [
    { label: 'Alveolar PO₂', unit: 'mmHg', text: String(GAS.alveolarO2) }, { label: 'Alveolar PCO₂', unit: 'mmHg', text: String(GAS.alveolarCO2) },
    { label: 'Blood leaving, PO₂', unit: 'mmHg', text: String(GAS.leavingO2) }, { label: 'Blood arriving, PCO₂', unit: 'mmHg', text: String(GAS.arrivingCO2) },
    { label: 'Air in, O₂', unit: '%', text: String(AIR.o2) }, { label: 'Air in, CO₂', unit: '%', text: String(AIR.co2) }, { label: 'Alveolar air, O₂', unit: '%', text: String(AIR.alvO2) }, { label: 'Alveolar air, CO₂', unit: '%', text: String(AIR.alvCO2) },
  ];
  const readNote = 'Volume, flow and pressures follow the curve. Diaphragm and chest are this body\'s, measured against its place at a normal FRC. Gas pressures are the textbook\'s steady values.';
  const spirogram = (title: string, seconds: number, series: TraceTrack['series'], v = NORMAL, extra: Partial<TraceTrack> = {}): TraceTrack => ({
    kind: 'trace', title, x: { label: 'Time', unit: 's', min: 0, max: seconds }, y: { label: 'lung volume', unit: 'L', min: 0, max: 7 }, series, spans: spans(v), drawn: true, height: 150,
    marks: [{ y: v.frc, label: 'FRC' }], ...extra,
  });

  // ---- 01 quiet breath: in for a third of the cycle, out by recoil, and a pause
  const quiet = (() => {
    const T = 60 / RATE, Ti = T / (1 + I_TO_E);
    const V = curve((t) => FRC + TV * (t < Ti ? 0.5 - 0.5 * Math.cos((Math.PI * t) / Ti) : (1 + (t - Ti) / RECOIL_TAU_DRAWN) * Math.exp(-(t - Ti) / RECOIL_TAU_DRAWN)), T);
    V[N - 1] = V[0];
    const flow = flowOf(V, T, true), peakIn = Math.max(...flow);
    // pressures: the pleural pressure follows the volume between its two measured values, and the alveolar pressure the flow
    const alv = flow.map((f) => (-ALVEOLAR_SWING_CMH2O * f) / peakIn), pleural = V.map((v, k) => PLEURAL_REST_CMH2O + (PLEURAL_INSPIRED_CMH2O - PLEURAL_REST_CMH2O) * ((v - FRC) / TV) + alv[k]);
    const mm = (c: Curve) => c.map((x) => x * MMHG_PER_CMH2O), minute = TV * RATE, alveolar = (TV - DEAD_SPACE) * RATE;
    const u = (s: number) => s / T;
    const phases: MotionPhase[] = [
      { at: 0, name: 'Inspiration begins', text: `The rhythm generators of the medulla fire. The phrenic nerve (C3 to C5) makes the diaphragm contract and flatten, and the external intercostal muscles lift the ribs up and out. Inspiration is the active half of a quiet breath.` },
      { at: u(Ti * 0.22), name: 'Air flows in', text: `The chest is larger, so by Boyle's law the pressure in the alveoli falls: about 1 cmH₂O (under 1 mmHg) below the atmosphere, and air flows down that gradient: in through the nostrils, where hairs and mucus trap particles and the conchae warm and moisten it, then the pharynx, the larynx, the trachea and the bronchi. The lungs follow the chest wall because the pressure between the pleurae is lower still: about −4 mmHg at rest, falling to about −6 mmHg.` },
      { at: u(Ti * 0.88), name: 'End of inspiration', text: `Flow stops when alveolar pressure is back at atmospheric. About ${TV * 1000} mL has come in, but ${DEAD_SPACE * 1000} mL of it stays in the airways (dead space) and exchanges no gas: alveolar ventilation is (${TV * 1000} − ${DEAD_SPACE * 1000}) mL × ${RATE} a minute = ${fmt(alveolar, 2)} L/min, of a minute ventilation of ${fmt(minute)} L/min.` },
      { at: u(Ti * 1.08), name: 'Expiration: passive recoil', text: `The muscles relax. The lungs recoil by their elastic fibres and by the surface tension of the alveoli (kept low enough by surfactant that they do not collapse), alveolar pressure rises a little above the atmosphere, and air flows out. A quiet expiration costs no muscle work.` },
      { at: u(Ti + 1.55), name: 'Pause at FRC', text: `The inward recoil of the lungs is balanced by the outward spring of the chest wall: ${fmt(FRC)} L stays in the lungs (the functional residual capacity). The next breath is set mainly by carbon dioxide: central chemoreceptors in the medulla sense it as a fall in pH; oxygen matters only when it falls very low (about 60 mmHg or less).` },
    ];
    const tracks: Track[] = [...moves(V), ...air(V, ['nose']),
      spirogram('Spirogram', T, [{ name: 'Lung volume', color: SPIRO, values: V }]),
      { kind: 'trace', title: 'Pressures', x: { label: 'Time', unit: 's', min: 0, max: T }, y: { label: 'pressure against the atmosphere', unit: 'mmHg', min: -7, max: 1.5 }, height: 112,
        series: [{ name: 'Alveolar', color: WARM, values: mm(alv) }, { name: 'Intrapleural', color: ROSE, values: mm(pleural) }], marks: [{ y: 0, label: 'atmosphere' }, { y: Math.round(PLEURAL_REST_CMH2O * MMHG_PER_CMH2O * 10) / 10, label: 'pleural, at rest' }] },
      { kind: 'readout', note: readNote, items: [...live(V, FRC, flow),
        { label: 'Breaths', unit: '/min', text: String(RATE) },
        { label: 'Alveolar pressure', unit: 'mmHg', values: mm(alv), digits: 1, sign: true }, { label: 'Intrapleural pressure', unit: 'mmHg', values: mm(pleural), digits: 1, sign: true },
        { label: 'Minute ventilation', unit: 'L/min', text: fmt(minute) }, { label: 'Alveolar ventilation', unit: 'L/min', text: fmt(alveolar, 2) }, ...gases] }];
    const motion: Motion = { wet: WET, kind: 'computed', seconds: T, shown: T, loop: true, span: 'One quiet breath', note, scale: `${scaleNote} Inspiration takes a third of the breath (1 to 2); the shape of the passive expiration between its measured ends is drawn.`, phases, tracks };
    return { V, T, flow, motion };
  })();

  // ---- 01b the same quiet breath through the mouth
  const quietMouth = (() => {
    const t = airway ? airflowTrack(airway, quiet.V, ['mouth']) : null;
    if (!t) return null;
    const phases = quiet.motion.phases.map((p, i) => (i === 1 ? { ...p, text: p.text.replace(/in through the nostrils, where hairs and mucus trap particles and the conchae warm and moisten it, then/, 'in through the mouth, which bypasses the nose: the air reaches the trachea cooler, drier and less filtered. It joins the nasal route in') } : p));
    const tracks = (quiet.motion.tracks as Track[]).map((x) => (x.kind === 'stream' ? t : x));
    return { key: 'mouth', name: 'Quiet breath, mouth', motion: { ...quiet.motion, span: 'One quiet breath through the mouth', phases, tracks } as Motion };
  })();

  // ---- 02 a deep breath: to total lung capacity, then out to residual volume
  const deep = (() => {
    const T = 12;
    const f = (t: number) => (t < 3.6 ? glide(FRC, TLC, t, 0.6, 3.6) : t < 9 ? glide(TLC, RV, t, 4.6, 9) : glide(RV, FRC, t, 10, 11.6));
    const V = curve(f, T); V[N - 1] = V[0];
    const flow = flowOf(V, T, true), u = (s: number) => s / T;
    const phases: MotionPhase[] = [
      { at: 0, name: 'At rest, at FRC', text: `The end of a quiet expiration: ${fmt(FRC)} L in the lungs. From here ${fmt(IC)} L more can be drawn in (the inspiratory capacity) and ${fmt(ERV)} L more pushed out (the expiratory reserve volume).` },
      { at: u(0.6), name: 'Deep inspiration', text: `The diaphragm and external intercostals contract hard, and accessory muscles of the neck (the scalenes among them) lift the upper ribs and sternum. Beyond the tidal ${TV * 1000} mL this is the inspiratory reserve volume, ${fmt(IRV)} L.` },
      { at: u(3.6), name: 'Total lung capacity', text: `The lungs hold all they can: about ${fmt(TLC)} L in the average man, ${fmt(TLC_FEMALE)} L in the average woman. How far lungs and chest wall stretch for a given pull is their compliance; surfactant raises the lungs' by lowering the surface tension of the alveoli.` },
      { at: u(4.6), name: 'Forced expiration', text: `Expiration past the resting level is active. The abdominal muscles (the obliques among them) push the abdominal organs up against the diaphragm, and the internal intercostals pull the ribs down. Below FRC this is the expiratory reserve volume, ${fmt(ERV)} L.` },
      { at: u(9), name: 'Residual volume', text: `About ${fmt(RV)} L cannot be breathed out: it keeps the alveoli open. Everything between here and total lung capacity is the vital capacity, ${fmt(VC)} L. A spirometer cannot measure residual volume, nor the capacities that include it (FRC, TLC).` },
      { at: u(10), name: 'Back to FRC', text: `The muscles of expiration let go, and the chest wall springs outwards to where its recoil and the lungs' recoil balance again: FRC. No muscle is needed to return here from either side.` },
    ];
    const tracks: Track[] = [...moves(V), ...air(V, ['nose']), spirogram('Spirogram', T, [{ name: 'Lung volume', color: SPIRO, values: V }], NORMAL, { marks: [{ y: TLC, label: 'TLC' }, { y: FRC, label: 'FRC' }, { y: RV, label: 'RV' }] }),
      { kind: 'readout', note: readNote, items: [...live(V, FRC, flow), { label: 'Lung volume', unit: 'L', values: V, digits: 2 }, { label: 'Vital capacity', unit: 'L', text: fmt(VC) }, { label: 'Total lung capacity', unit: 'L', text: fmt(TLC) }, { label: 'Residual volume', unit: 'L', text: fmt(RV) }] }];
    const motion: Motion = { wet: WET, kind: 'computed', seconds: T, shown: T, loop: true, span: 'One deep breath in and out', note, scale: `${scaleNote} How long a person takes over a deliberate breath is their own choice: these twelve seconds are drawn.`, phases, tracks };
    return { motion };
  })();

  // ---- 03, 05, 06 a forced expiration from full, with normal lungs, obstructed airways, and stiff lungs
  /** the manoeuvre for a set of volumes and a ratio of FEV1 to FVC: the volume blown out dies away as one exponential, which fixes the first second's share */
  const blast = (v: { rv: number; frc: number; tlc: number }, ratio: number) => {
    const T = 11, t0 = 2.9, fvc = v.tlc - v.rv, tau = -1 / Math.log(1 - ratio);
    const f = (t: number) => (t < t0 ? glide(v.frc, v.tlc, t, 0.4, 2.3) : t < 9 ? v.rv + fvc * Math.exp(-(t - t0) / tau) : glide(v.rv + fvc * Math.exp(-(9 - t0) / tau), v.frc, t, 9, 10.6));
    const V = curve(f, T); V[N - 1] = V[0];
    return { T, t0, fvc, fev1: fvc * ratio, tau, V, flow: flowOf(V, T, true) };
  };
  const forced = (key: string, name: string, v: { rv: number; frc: number; tlc: number }, ratio: number, words: { full: string; first: string; rest: string; back: string; span: string }, compare: boolean): BodyState => {
    const b = blast(v, ratio), n = blast(NORMAL, FEV1_RATIO), u = (s: number) => s / b.T;
    const phases: MotionPhase[] = [
      { at: 0, name: 'A full breath in', text: words.full },
      { at: u(b.t0), name: 'The first second (FEV1)', text: words.first },
      { at: u(b.t0 + 1), name: 'The rest of the breath (FVC)', text: words.rest },
      { at: u(9), name: 'Back to FRC', text: words.back },
    ];
    const out = (x: ReturnType<typeof blast>, tlc: number) => x.V.map((q) => tlc - q), ex = (x: ReturnType<typeof blast>) => x.flow.map((q) => -q);
    const series = compare ? [{ name: 'Normal', color: FAINT, values: n.V }, { name, color: SPIRO, values: b.V }] : [{ name: 'Lung volume', color: SPIRO, values: b.V }];
    const loops = compare ? [{ name: 'Normal', color: FAINT, values: ex(n), xs: out(n, NORMAL.tlc) }, { name, color: SPIRO, values: ex(b), xs: out(b, v.tlc) }] : [{ name: 'Flow', color: SPIRO, values: ex(b), xs: out(b, v.tlc) }];
    const tracks: Track[] = [...moves(b.V), ...air(b.V, ['mouth']),
      spirogram('Forced expiration', b.T, series, { ...v, tv: TV }, { times: [{ x: b.t0, label: 'blow' }, { x: b.t0 + 1, label: '1 s' }], marks: [{ y: v.tlc, label: 'TLC' }, { y: v.rv, label: 'RV' }] }),
      { kind: 'trace', title: 'Flow-volume loop', x: { label: 'Volume breathed out from full', unit: 'L', min: 0, max: 5 }, y: { label: 'flow out', unit: 'L/s', min: -5, max: 9 }, height: 118, series: loops, marks: [{ y: 0, label: 'out above, in below' }] },
      { kind: 'readout', note: readNote, items: [...live(b.V, v.frc, b.flow),
        { label: 'FEV1', unit: 'L', text: fmt(b.fev1, 2) }, { label: 'FVC', unit: 'L', text: fmt(b.fvc, 2) }, { label: 'FEV1 / FVC', unit: '', text: fmt(ratio, 2) },
        { label: 'Total lung capacity', unit: 'L', text: fmt(v.tlc) }, { label: 'FRC', unit: 'L', text: fmt(v.frc) }, { label: 'Residual volume', unit: 'L', text: fmt(v.rv) }] }];
    return { key, name, motion: { wet: WET, kind: 'computed', seconds: b.T, shown: b.T, loop: true, span: words.span, note, scale: `${scaleNote} The blow is drawn as one exponential fall, fixed by FEV1 and FVC: a real one starts with a sharper peak, and the falling limb of the flow-volume loop comes out as a straight line. In real obstruction that limb is scooped out (concave), which this drawing cannot show. The loops all start at 0 because volume is counted from full; on a scale of absolute lung volume the obstructive loop would sit at larger volumes and the restrictive one at smaller.`, phases, tracks } };
  };
  const normalBlast = forced('forced', 'Forced expiration', NORMAL, FEV1_RATIO, {
    span: 'One forced expiration',
    full: `Spirometry starts from full lungs: a maximal inspiration to total lung capacity, ${fmt(TLC)} L, breathed through a mouthpiece (the nose is clipped, so all the air goes by the mouth).`,
    first: `Then the hardest, fastest expiration possible. The volume blown out in the first second is the FEV1: about ${fmt(VC * FEV1_RATIO, 1)} L here. Flow is fastest at the start and falls as the lungs empty.`,
    rest: `The blow goes on until no more comes: the total is the forced vital capacity, FVC, ${fmt(VC)} L. In healthy lungs FEV1 is about 75 to 85 per cent of FVC (0.8 here); a ratio above 0.7 is read as normal.`,
    back: `What is left is the residual volume, ${fmt(RV)} L, which spirometry cannot see. The chest springs back to FRC when the muscles let go.`,
  }, false);
  const obstructive = forced('obstructive', 'Obstructive pattern', OBSTRUCTIVE_DRAWN, FEV1_RATIO_OBSTRUCTIVE_DRAWN, {
    span: 'One forced expiration, airways obstructed',
    full: `Asthma or COPD: the airways are narrowed, so air is slow to leave and some is trapped. The chest already sits high and wide at rest and the diaphragm low and flat: FRC, residual volume and total lung capacity are all raised (hyperinflation).`,
    first: `The same effort moves far less air in the first second. FEV1 falls much more than FVC, so FEV1/FVC is low: below 0.7 (0.5 here, against 0.8). The grey line is the normal blow.`,
    rest: `Expiration drags on: resistance is high, and in emphysema the lungs have also lost elastic fibres, so their recoil is weak and more air stays behind. Breathing out can take four times as long as breathing in, or more.`,
    back: `More air than normal is left behind: a raised residual volume is air trapping. The pattern to remember: low FEV1/FVC, raised RV.`,
  }, true);
  const restrictive = forced('restrictive', 'Restrictive pattern', RESTRICTIVE_DRAWN, FEV1_RATIO_RESTRICTIVE, {
    span: 'One forced expiration, lungs stiff',
    full: `Pulmonary fibrosis: the lungs are stiff (low compliance), so the same muscle effort expands them less. Total lung capacity and vital capacity are small, and the chest and diaphragm move little.`,
    first: `The airways are not obstructed, so what air there is leaves quickly. FEV1 is low only because FVC is low.`,
    rest: `FEV1 and FVC fall together, so FEV1/FVC is normal or high (0.9 here, against 0.8). The grey line is the normal blow: the restrictive one is smaller but empties at least as fast.`,
    back: `The pattern to remember: low volumes with a normal or raised FEV1/FVC. It is the total lung capacity, not the ratio, that shows restriction.`,
  }, true);

  // ---- 04 exercise: deeper and faster
  const exercise = (() => {
    const T = 60 / EXERCISE_RATE_DRAWN, lowV = FRC - EXERCISE_BELOW_FRC_DRAWN;
    const V = curve((t) => lowV + EXERCISE_TV_DRAWN * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / T)), T); V[N - 1] = V[0];
    const flow = flowOf(V, T, true), minute = EXERCISE_TV_DRAWN * EXERCISE_RATE_DRAWN, alveolar = (EXERCISE_TV_DRAWN - DEAD_SPACE) * EXERCISE_RATE_DRAWN;
    const phases: MotionPhase[] = [
      { at: 0, name: 'Start of inspiration', text: `In exercise the muscles make more carbon dioxide and acid, and signals from the motor cortex and the moving limbs reach the respiratory centres: breathing becomes deeper and faster. Each breath now starts below FRC, because expiration has become active.` },
      { at: 0.12, name: 'Inspiration, deep and fast', text: `The diaphragm, the external intercostals and the accessory muscles all work. Above a ventilation of about ${SWITCH_LPM} L/min most people breathe through the nose and mouth together. Tidal volume rises several times over (${fmt(EXERCISE_TV_DRAWN)} L drawn here, against ${TV} L at rest), eating into both reserve volumes.` },
      { at: 0.46, name: 'End of inspiration', text: `Minute ventilation is tidal volume × rate: ${fmt(EXERCISE_TV_DRAWN)} L × ${EXERCISE_RATE_DRAWN} = ${Math.round(minute)} L/min, against ${fmt(TV * RATE)} L/min at rest. Dead space is still about ${DEAD_SPACE * 1000} mL a breath, so deep breaths waste less: alveolar ventilation is ${Math.round(alveolar)} L/min.` },
      { at: 0.58, name: 'Active expiration', text: `There is no time to wait for recoil. The abdominal muscles and internal intercostals drive the air out and push the end of expiration below FRC. In moderate exercise this rise in ventilation holds arterial carbon dioxide and pH close to their resting values; in very hard exercise like this, lactic acid lowers the pH and ventilation rises further still, pushing arterial carbon dioxide below its resting value.` },
    ];
    const tracks: Track[] = [...moves(V), ...air(V, ['nose', 'mouth']), spirogram('Spirogram', T, [{ name: 'Rest', color: FAINT, values: sample((t) => quiet.V[Math.round(((t * T) / quiet.T % 1) * (N - 1))], N) }, { name: 'Exercise', color: SPIRO, values: V }]),
      { kind: 'readout', note: readNote, items: [...live(V, FRC, flow), { label: 'Breaths', unit: '/min', text: String(EXERCISE_RATE_DRAWN) }, { label: 'Tidal volume', unit: 'L', text: fmt(EXERCISE_TV_DRAWN) }, { label: 'Minute ventilation', unit: 'L/min', text: String(Math.round(minute)) }, { label: 'Alveolar ventilation', unit: 'L/min', text: String(Math.round(alveolar)) }] }];
    const motion: Motion = { wet: WET, kind: 'computed', seconds: T, shown: T, loop: true, span: 'One breath in hard exercise', note, scale: `${scaleNote} The total, 100 L/min, is from a source; its division into ${EXERCISE_RATE_DRAWN} breaths of ${fmt(EXERCISE_TV_DRAWN)} L is drawn.`, phases, tracks };
    return { motion };
  })();

  // ---- 05 ventilation and perfusion down the lung, and the A-a gradient: the quiet breath, read region by region
  const vq = (() => {
    const T = quiet.T, V = quiet.V, flow = quiet.flow;
    // height up the lung, 0 at the base and 1 at the apex: the drawn gradients and the ratio between them
    const M = 24, h = Array.from({ length: M }, (_, k) => k / (M - 1));
    const ratio = h.map((u) => VQ_BASE_DRAWN * (VQ_APEX_DRAWN / VQ_BASE_DRAWN) ** u ** VQ_SHAPE_DRAWN);
    const perf = h.map((u) => PERFUSION_APEX_OVER_BASE_DRAWN ** u);
    const vent = perf.map((q, k) => q * ratio[k]);
    const sum = (c: number[]) => c.reduce((a, b) => a + b, 0);
    // the whole lung: the ratio of the two totals, which is what V/Q means for the lung as a whole
    const whole = sum(vent) / sum(perf);
    // the alveolar gas equation, with this app's own air and the measured exchange ratio
    const fio2 = AIR.o2 / 100, inspired = fio2 * (BAROMETRIC - AIR.alvH2O), pAO2 = inspired - GAS.alveolarCO2 / EXCHANGE_RATIO;
    const aaTable = GAS.alveolarO2 - GAS.leavingO2;
    const minute = TV * RATE, alveolar = (TV - DEAD_SPACE) * RATE;
    const phases: MotionPhase[] = [
      { at: 0, name: 'Both are greater at the base', look: ['Lungs.g'],
        text: `Stand up and gravity shares the lung out unevenly. The base is perfused better than the apex, because the blood has to be lifted to the top and the pressure in the pulmonary artery is low (about 25/9 mmHg). The base is also ventilated better, because the weight of the lung above it leaves the pleural pressure less negative there, so the alveoli at the base start smaller and sit on the steep part of their own pressure-volume curve, with more room to expand. Both gradients run the same way (Sarkar et al. 2017).` },
      { at: 0.22, name: 'Perfusion falls off faster: V/Q rises up the lung', look: ['Lungs.g'],
        text: `The two gradients are not equally steep: perfusion falls from base to apex much more steeply than ventilation does. So their ratio runs the other way — high at the apex, low at the base. The textbook figures are about ${VQ_APEX_DRAWN} at the apex and ${VQ_BASE_DRAWN} at the base (drawn here; the direction is measured), while the whole lung together sits near ${VQ_WHOLE_LUNG}. This is the single most common reason that arterial blood is never quite as rich in oxygen as alveolar air.` },
      { at: 0.42, name: 'What that does to each region, and why the apex matters', look: ['Lungs.g'],
        text: `A high ratio means air in excess of blood: the alveoli of the apex are nearer inspired air, with a higher PO₂ and a lower PCO₂, and the little blood leaving them is well saturated — but there is little of it, so it cannot make up for the rest. A low ratio at the base means blood in excess of air: its PO₂ is lower, and because the saturation curve is flat at the top, the extra saturation from the apex cannot cancel the shortfall from the base. The apex being dry, airy and poorly perfused is also why reactivated tuberculosis settles there, and why emboli, carried by the most blood, lodge most often in the lower lobes.` },
      { at: 0.62, name: 'The two extremes: shunt and dead space', look: ['Lungs.g', 'Trachea'],
        text: `Push the ratio to its limits. V/Q = 0 is a shunt: blood passes alveoli that get no air at all (collapse, consolidation, a right-to-left heart defect), so it leaves with mixed venous blood's oxygen. Giving oxygen barely helps, because the shunted blood never meets the oxygen — the test that distinguishes a shunt from ordinary mismatch. Even healthy lungs have a small one, ${SHUNT_PCT[0]} to ${SHUNT_PCT[1]} % of the cardiac output, through bronchial, mediastinal and thebesian veins. V/Q = ∞ is dead space: alveoli that get air but no blood (an embolus, or apical zone 1 when alveolar pressure exceeds pulmonary arterial pressure, as after a haemorrhage) and the ${DEAD_SPACE * 1000} mL of conducting airway in every breath, which never exchanges anything. The lung answers low V/Q by hypoxic vasoconstriction — the pulmonary artery narrows where oxygen is low, which is the opposite of what systemic arteries do — and so moves blood towards better-ventilated parts.` },
      { at: 0.8, name: 'The alveolar gas equation and the A–a gradient', look: ['Lungs.g'],
        text: `To see whether the lung itself is at fault, work out what the alveolar PO₂ ought to be and compare it with the arterial blood: PAO₂ = FiO₂ × (Patm − PH₂O) − PaCO₂/R. With this app's own air (${AIR.o2} % oxygen, water vapour ${AIR.alvH2O} mmHg at ${BAROMETRIC} mmHg, PaCO₂ ${GAS.alveolarCO2} mmHg, R ${EXCHANGE_RATIO}) that is ${fmt(inspired, 0)} − ${fmt(GAS.alveolarCO2 / EXCHANGE_RATIO, 0)} = ${fmt(pAO2, 0)} mmHg — close to, but not the same as, the ${GAS.alveolarO2} mmHg of the measured table this app shows elsewhere, which is why a gradient must be worked out from one person's own blood gas and not from mixed sources. The difference PAO₂ − PaO₂ is under ${AA_YOUNG_MAX} mmHg in a young adult and widens with age (after 70, PaO₂ falls about ${PAO2_FALL_PER_YEAR_OVER_70} mmHg a year). A wide gradient points at the lung: V/Q mismatch, shunt or a diffusion barrier. A normal gradient with a low PaO₂ means the person is simply not breathing enough — hypoventilation — or the air itself is thin, as at altitude.` },
    ];
    const tracks: Track[] = [...moves(V), ...air(V, ['nose']),
      { kind: 'trace', title: 'Down the upright lung (apex at the right)', x: { label: 'height up the lung', unit: '', min: 0, max: 1 }, y: { label: 'relative to perfusion at the base, and the ratio', unit: '×', min: 0, max: 3.2 }, height: 130,
        series: [
          { name: 'Ventilation', color: SPIRO, xs: h, values: vent },
          { name: 'Perfusion', color: ROSE, xs: h, values: perf },
          { name: 'V/Q', color: WARM, xs: h, values: ratio },
        ], marks: [{ y: VQ_WHOLE_LUNG, label: `whole lung, ${VQ_WHOLE_LUNG}` }, { y: 1, label: 'the base' }] },
      { kind: 'readout', note: `Ventilation, perfusion and their ratio are drawn curves (the direction is measured, the apex and base ratios are the textbook's: see the constants). The whole-lung ratio, ${fmt(whole, 2)}, is computed from them as the ratio of the two totals, and the shape of the drawn ratio curve was chosen so that it comes out at the measured ${VQ_WHOLE_LUNG}; the alveolar PO₂ is computed from the alveolar gas equation with this file's own air and PaCO₂. A caution about the whole-lung figure: this app's own quiet breath gives an alveolar ventilation of ${fmt(alveolar, 2)} L/min, and a resting cardiac output is about 5 L/min, which would make the ratio of the two about 1; the textbook ${VQ_WHOLE_LUNG} comes from a slightly smaller alveolar ventilation (about 4.2 L/min). The order, not the decimal, is what matters. The rest are published values.`, items: [
        { label: 'V/Q at the apex (drawn)', unit: '', text: fmt(VQ_APEX_DRAWN, 1) },
        { label: 'V/Q at the base (drawn)', unit: '', text: fmt(VQ_BASE_DRAWN, 1) },
        { label: 'V/Q of these two curves together (computed)', unit: '', text: fmt(whole, 2) },
        { label: 'V/Q of the whole lung, textbook', unit: '', text: String(VQ_WHOLE_LUNG) },
        { label: 'Alveolar ventilation', unit: 'L/min', text: fmt(alveolar, 2) },
        { label: 'Minute ventilation', unit: 'L/min', text: fmt(minute) },
        { label: 'Inspired PO₂, humidified (computed)', unit: 'mmHg', text: fmt(inspired, 0) },
        { label: 'Alveolar PO₂ by the gas equation (computed)', unit: 'mmHg', text: fmt(pAO2, 0) },
        { label: 'Alveolar PO₂, measured table', unit: 'mmHg', text: String(GAS.alveolarO2) },
        { label: 'Arterial PO₂, measured table', unit: 'mmHg', text: String(GAS.leavingO2) },
        { label: 'A–a difference from those two', unit: 'mmHg', text: String(aaTable) },
        { label: 'A–a difference, upper limit in the young', unit: 'mmHg', text: `<${AA_YOUNG_MAX}` },
        { label: 'Shunt in health', unit: '% of output', text: `${SHUNT_PCT[0]}–${SHUNT_PCT[1]}` },
      ] },
      spirogram('Spirogram', T, [{ name: 'Lung volume', color: SPIRO, values: V }]),
    ];
    const motion: Motion = {
      wet: WET, kind: 'computed', seconds: T, shown: T, loop: true, span: 'One quiet breath, read region by region',
      note: `${note} The body moves as in the quiet breath. What is added here is read, not moved: the graph's ventilation and perfusion curves are drawn (their direction is measured and the apex and base ratios are the textbook's), the whole-lung ratio and the alveolar PO₂ are computed from them and from the alveolar gas equation, and every other number is a published one (Sarkar et al. 2017, Lung India 34:47; OpenStax 22.3 and 22.4).`,
      scale: `${scaleNote} The breath is at its real speed; the regional differences shown in the graph do not change within a breath and are not animated.`,
      phases, tracks,
    };
    return { motion };
  })();

  // ---- for the quiz: the six one after another, each named only by what it is
  const tour = (() => {
    const bN = blast(NORMAL, FEV1_RATIO).V, bO = blast(OBSTRUCTIVE_DRAWN, FEV1_RATIO_OBSTRUCTIVE_DRAWN).V, bR = blast(RESTRICTIVE_DRAWN, FEV1_RATIO_RESTRICTIVE).V;
    const each = 6, parts: { name: string; text: string; V: (t: number) => number }[] = [
      { name: 'Quiet breathing', text: `About ${TV * 1000} mL a breath, ${RATE} breaths a minute, between FRC and a little above it; expiration is passive.`, V: (t) => quiet.V[Math.round((((t * 1.5) % 1 + 1) % 1) * (N - 1))] },
      { name: 'Vital capacity breath', text: `From total lung capacity (${fmt(TLC)} L) right down to residual volume (${fmt(RV)} L): the ${fmt(VC)} L between them is the vital capacity.`, V: (t) => (t < 0.45 ? glide(FRC, TLC, t, 0.05, 0.4) : t < 0.9 ? glide(TLC, RV, t, 0.48, 0.86) : glide(RV, FRC, t, 0.9, 1)) },
      { name: 'Forced expiration, normal', text: `A fast fall from full: about 80 per cent of the forced vital capacity leaves in the first second (FEV1/FVC about 0.8).`, V: (t) => bN[Math.round(t * (N - 1))] },
      { name: 'Exercise', text: `Deeper and much faster breaths that use both reserve volumes: minute ventilation rises from about ${fmt(TV * RATE)} to about ${EXERCISE_VENTILATION} L/min.`, V: (t) => (FRC - EXERCISE_BELOW_FRC_DRAWN) + EXERCISE_TV_DRAWN * (0.5 - 0.5 * Math.cos(2 * Math.PI * t * 4)) },
      { name: 'Obstructive pattern', text: `A slow, drawn-out fall from full, ending high: FEV1/FVC is low and residual volume is raised (air trapping), as in asthma or COPD.`, V: (t) => bO[Math.round(t * (N - 1))] },
      { name: 'Restrictive pattern', text: `Small volumes that empty quickly: total lung capacity is low and FEV1/FVC is normal or high, as in pulmonary fibrosis.`, V: (t) => bR[Math.round(t * (N - 1))] },
    ];
    const T = each * parts.length, V: Curve = sample((t) => { const i = Math.min(parts.length - 1, Math.floor(t * parts.length)); return parts[i].V(Math.min(0.9999, t * parts.length - i)); }, N);
    const motion: Motion = { wet: WET, kind: 'computed', seconds: T, shown: T, loop: false, span: 'Six patterns of breathing, one after another', note, uneven: true, scale: 'Each pattern is squeezed into six seconds: only its shape and its levels are to be read, not its speed.', phases: parts.map((p, i) => ({ at: i / parts.length, name: p.name, text: p.text })),
      tracks: [...moves(V), spirogram('Spirogram', T, [{ name: 'Lung volume', color: SPIRO, values: V }], NORMAL, { drawn: false, spans: [], marks: [{ y: TLC, label: 'normal TLC' }, { y: FRC, label: 'normal FRC' }, { y: RV, label: 'normal RV' }], height: 120 }),
        { kind: 'readout', items: [{ label: 'Lung volume', unit: 'L', values: V, digits: 1 }, { label: 'Diaphragm down', unit: 'cm', values: V.map((v) => domeDescent(v - FRC) * 100), digits: 1, sign: true }] }] };
    return { motion };
  })();

  return [
    { key: 'quiet', name: 'Quiet breath', motion: quiet.motion },
    ...(quietMouth ? [quietMouth] : []),
    { key: 'deep', name: 'Deep breath', motion: deep.motion },
    normalBlast,
    { key: 'exercise', name: 'Exercise', motion: exercise.motion },
    { key: 'vq', name: 'Ventilation and perfusion', motion: vq.motion },
    obstructive, restrictive,
    { key: 'tour', name: 'Six patterns', motion: tour.motion, hidden: true },
  ];
}

export const breathing: BodyMotion = {
  key: 'breathing', title: 'Breathing',
  study: ['respiratory'], organs: ['Lungs and airway'],
  needs: ['Ribs.g', 'Sternum.g', 'Costal cartilages.g', 'Thoracic vertebrae.g', 'Diaphragm', 'Lungs.g'],
  build,
};
