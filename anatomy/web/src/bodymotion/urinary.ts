/**
 * The urinary system at work, on the whole body (the Excretory view, both bodies): blood into the kidneys, filtrate
 * down the nephron, urine gathered in the calyces and pelvis, carried down the ureters in boluses by peristaltic waves,
 * stored in the bladder, and let out by the micturition reflex. Five states:
 *   01 Kidneys at work          real time: blood in the renal arteries and veins, urine trickling through the calyces,
 *                               one peristaltic wave down each ureter carrying a bolus into the bladder.
 *   02 Filling and emptying     hours of filling shown in seconds: the bladder swells, stretch signals rise to the
 *                               pons, the guarding reflex holds; then the micturition reflex: detrusor contracts,
 *                               both sphincters open, urine leaves by the urethra.
 *   03 Plenty of water          as 01 at the flow of a large drink (low ADH: dilute urine, big boluses).
 *   04 Short of water           as 01 at the least flow that clears the day's wastes (high ADH: concentrated urine;
 *                               renin, angiotensin and aldosterone, in words only).
 *   05 Blood to urine, phase by phase   ten phases of equal length on screen, for the quiz.
 *
 * What is the atlas's and what is drawn:
 *  - the kidneys (Visible Human Male, HuBMAP), calyces, pelvis, ureters, bladder and urethra are this body's meshes;
 *    the lines through the calyces, pelvis, ureters, urethra, renal vessels and pelvic nerves are their centre lines
 *    (paths.ts). The female urethra is modelled in-house on the Visible Human Female pelvis (see the README).
 *  - drawn: the shape of the peristaltic wave (its speed and how often it comes are measured), how much the bladder is
 *    allowed to shrink, where the sphincters sit on the urethra, the paths of the nerve signals inside the cord and
 *    brainstem (a line up the central canal; the pontine micturition centre at the middle of the pons, since the atlas
 *    has no such nucleus), the heights of the sacral (S2–S4) and the thoracolumbar (T11–L2) segments above the conus,
 *    and the timing of each nerve signal (they are slowed far more than anything else, and say so).
 *  - computed: the bladder's size from its volume (its radius as the cube root of volume over the volume measured on
 *    this mesh), the bolus volume (urine flow over wave rate), the blood speed (flow over this vessel's cross-section),
 *    the fluid left in the tubule after each segment (OpenStax's shares of 180 L), the times to the first urge.
 * Every number is a constant below with its source; a drawing choice ends in _DRAWN. Sources opened for this file:
 *   OpenStax Anatomy and Physiology 2e (Rice University, CC BY-NC-SA 4.0; cited for facts only): 25.1, 25.2, 25.5, 25.6, 25.8;
 *   Kondo 1969, Nagoya J Med Sci 32:387 (ureteral peristalsis in 21 people and 19 dogs; full text);
 *   Fowler, Griffiths and de Groat 2008, Nat Rev Neurosci 9:453 (the neural control of micturition; full text);
 *   Yang, Pham, Choo and Hu 2014, PNAS 111:11932 (duration of urination, mammals; as in the scene "Bladder wall");
 *   Hayslett, Kashgarian and Epstein 1967, J Clin Invest 46:1254 (transit along the rat nephron; as in the scene "Nephron").
 * The guide is in the README ("Motion of the body: urine").
 */
import { sample, through, type Curve, type DeformTrack, type Motion, type MotionPhase, type Readout, type StreamLane, type Track, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { dist, farthest, junction, lengthOf, middle, nearest, pointsOf, resample, route, STEP_DRAWN, type Step } from './paths.ts';
import { RENAL_FLOW_REST_ML_MIN, RENAL_SHARE_REST } from './circulation.ts';

// ---------------------------------------------------------------- the kidneys: blood and filtrate
/** Cardiac output at rest, and the share that flows through the kidneys: one number across the app, taken from
 *  circulation.ts (OpenStax A&P 2e table 20.3, 1100 of 5800 mL/min = 19.0 %, applied to the heartbeat's own resting output
 *  of 5.25 L/min: 996 mL a minute). OpenStax 25.5 says instead "Cardiac output is about 5000 mL/minute, of which 21
 *  percent flows through the kidney" (1050 mL/min), and "Approximately 20 percent or one liter enters the kidneys to be
 *  filtered" (https://openstax.org/books/anatomy-and-physiology-2e/pages/25-5-physiology-of-urine-formation): the three
 *  agree to within about 5 %, and the table's share is used here so that this motion, the blood round the body and the pressure
 *  motion all show the same renal blood flow */
const RENAL_SHARE = RENAL_SHARE_REST, RENAL_ML_MIN = RENAL_FLOW_REST_ML_MIN;
/** Glomerular filtration rate, mL/min, and its range; and what it makes a day, L. measured: "about 125 mL/min filtrate produced in males (range of 90 to 140 mL/min) and 105 mL/min filtrate produced in females (range of 80 to 125 mL/min)"; "about 180 L/day in males and 150 L/day in females" (OpenStax A&P 2e, 25.5, as above) */
const GFR = { m: { mlMin: 125, range: '90–140', lDay: 180 }, f: { mlMin: 105, range: '80–125', lDay: 150 } };
/** The pressures across the glomerular filter, mmHg. measured: "NFP = 55 – [15 + 30] = 10 mm Hg" (glomerular blood hydrostatic pressure, capsular hydrostatic pressure, blood colloid osmotic pressure) (OpenStax A&P 2e, 25.5, as above) */
const GBHP = 55, CHP = 15, BCOP = 30, NFP = GBHP - (CHP + BCOP);
/** Filtrate returned to the blood, and urine a day. measured: "Ninety-nine percent of this filtrate is returned to the circulation by reabsorption so that only about 1–2 liters of urine are produced per day" (OpenStax A&P 2e, 25.5, as above) */
const REABSORBED_PCT = 99, URINE_L_DAY: [number, number] = [1, 2];
/** Urine a day in the ordinary state shown: the middle of the normal range. Drawn */
const URINE_MID_DRAWN = 1.5;
/** Along the nephron. measured: "About 67 percent of the water, Na+, and K+ entering the nephron is reabsorbed in the PCT"; "Almost 100 percent of glucose, amino acids ... are normally recovered here"; the descending limb: "reabsorption of up to 15 percent of the water entering the nephron"; "Approximately 80 percent of filtered water has been recovered by the time the dilute forming urine enters the DCT"; "The DCT will recover another 10–15 percent"; "About 10 percent (about 18 L) reaches the collecting ducts"; the medulla rises "from about 300 mOsmol/kg to about 1200 mOsmol/kg"; the ascending limb dilutes the fluid "to approximately 50–100 mOsmol/L"; without ADH "about 20–25 liters of urine would be produced" (OpenStax A&P 2e, 25.6 Tubular Reabsorption; https://openstax.org/books/anatomy-and-physiology-2e/pages/25-6-tubular-reabsorption) */
const PCT_SHARE = 0.67, BY_DCT_SHARE = 0.8, TO_DUCTS_SHARE = 0.1, MEDULLA_OSM: [number, number] = [300, 1200], DILUTE_OSM = '50–100', NO_ADH_L = '20–25';
/** Urine. measured: "Urine osmolarity ranges from a low of 50–100 mOsmol/L to as high as 1200 mOsmol/L H2O"; "The kidneys must produce a minimum urine volume of about 500 mL/day to rid the body of wastes"; polyuria ">2.5 L/day"; "Dehydration produces darker, concentrated urine"; colour "Pale yellow to deep amber"; pH from 4.5 to 8.0 (OpenStax A&P 2e, 25.1 Physical Characteristics of Urine; https://openstax.org/books/anatomy-and-physiology-2e/pages/25-1-physical-characteristics-of-urine) */
const URINE_OSM_MIN = 100, URINE_OSM_MAX = 1200, URINE_MIN_L_DAY = 0.5, URINE_PH = '4.5–8.0';
/** The solutes a day's urine must carry, mOsmol: the least volume at the highest concentration (0.5 L × 1200 mOsmol/L). Computed from the two figures above */
const SOLUTE_MOSM_DAY = URINE_MIN_L_DAY * URINE_OSM_MAX;
/** After a large drink, the urine is taken to be at the dilute end, 100 mOsmol/L (the top of OpenStax's 50–100), so the same solutes leave in 6 L a day while it lasts (a rate, not a daily total). Computed from the figures above; the drink itself is drawn */
const DRINK_L_DAY = SOLUTE_MOSM_DAY / URINE_OSM_MIN;
/** How long fluid takes along the nephron, s: through the first 55 to 60 % of the proximal tubule (its surface convolutions), and from the glomerulus to the early distal tubule. measured: 12.8 ± 0.7 and 66.9 ± 2.4 by timing a dye on the surface of the kidney; animal: rat, under anaesthesia (Hayslett, Kashgarian and Epstein 1967, J Clin Invest 46:1254; https://www.jci.org/articles/view/105618/files/pdf), as in the scene "Nephron" */
const PCT_S = 12.8, TO_DISTAL_S = 66.9;

// ---------------------------------------------------------------- ureters, bladder, urethra
/** The ureteral wave in people: "The frequency, which varied in the rate from 0.5 to 10 times per minute, reached its peak, 4.7 ± 2.00 times/min, at the level of 10 cm above the orifice in man"; its amplitude peaked at 5 cm above the orifice, "19.8 ± 13.49 mmHg" (21 patients with normal upper tracts, a catheter and strain gauge). Its speed, "2.5 to 5.5 cm per second, (average 3.8 cm per sec), with urine flow rates below 0.2 cc per ureter per minute", was measured in two dogs; in dogs the waves came more often (7.4 to 15.5 a minute) above 0.5 mL a minute a ureter (Kondo 1969, Nagoya J Med Sci 32:387, "The contraction of the ureter I. Observations in normal human and dog ureters"; https://nagoya.repo.nii.ac.jp/record/16598/files/v32n34p387_394.pdf) */
const WAVES_PER_MIN = 4.7, WAVES_RANGE = '0.5–10', WAVE_M_S = 0.038, WAVE_SPEED_RANGE = '2.5–5.5', WAVE_MMHG = 19.8;
/** Ureter length. measured: "The ureters are approximately 30 cm long" (OpenStax A&P 2e, 25.2 Gross Anatomy of Urine Transport; https://openstax.org/books/anatomy-and-physiology-2e/pages/25-2-gross-anatomy-of-urine-transport) */
const URETER_CM = 30;
/** The bladder. measured: "When bladder volume reaches about 150 mL, an urge to void is sensed but is easily overridden"; incontinence "as bladder volume approaches 300 to 400 mL"; "Volumes in adults can range from nearly zero to 500–600 mL" (OpenStax A&P 2e, 25.2, as above), as in the scene "Bladder wall, empty and full" */
const URGE_ML = 150, LIMIT_ML: [number, number] = [300, 400], CAPACITY_ML: [number, number] = [500, 600];
/** The urethra. measured: female "about 4 cm"; male "averages 20 cm in length" (OpenStax A&P 2e, 25.2, as above) */
const URETHRA_CM = { f: 4, m: 20 };
/** How long emptying takes, s. measured: "all mammals above 3 kg in weight empty their bladders over nearly constant duration of 21 ± 13 s", measured in animals, not in people (Yang, Pham, Choo and Hu 2014, PNAS 111:11932; https://doi.org/10.1073/pnas.1402289111), as in the scene "Bladder wall, empty and full" */
const VOID_S = 21;
/** The bladder volume after voiding and when the cycle begins, and the volume at which voiding is chosen here (between the first urge and the limit), mL. Drawn */
const V_EMPTY_DRAWN = 50, V_VOID_DRAWN = 350;
/** The bladder's volume as built, mL, when it cannot be measured on the mesh (the check script). Drawn */
const V_MESH_FALLBACK_DRAWN = 300;
/** How far the bladder's radius may be shrunk or swollen from the mesh as built (shares). Drawn: below this the wall would fold, above it pass into the pubis */
const SCALE_RANGE_DRAWN: [number, number] = [-0.4, 0.45];
/** The peristaltic wave's shape on the wall: how long the ring of contraction lasts at one place, and the stretch ahead of it that the bolus widens (s); how much it narrows and widens (shares of the radius). Drawn */
const SQUEEZE_S_DRAWN = 2.2, BULGE_S_DRAWN = 0.9, SQUEEZE_DRAWN = -0.5, BULGE_DRAWN = 0.35;
/** The right ureter's waves begin this share of a cycle after the left's (they are not coupled). Drawn */
const RIGHT_LAG_DRAWN = 0.4;
/** How fast urine trickles through the calyces and pelvis on screen, m/s. Drawn: no measurement was found */
const CALYX_M_S_DRAWN = 0.006;
/** Blood speed is kept between these, m/s, where a mesh is drawn too thin or thick (as circulation.ts does). Drawn */
const BLOOD_V_DRAWN: [number, number] = [0.02, 0.6];
/** Where the sphincters sit on the urethra: the internal at the bladder neck; the external at the middle of its modelled
 *  mesh. Male: metres down the atlas's urethra from its top, measured on it by pipeline/male/build.py (the sphincter's
 *  centre, round the membranous urethra just below the apex of the prostate). Female: the share of her urethra halfway through the sphincter urethrae as
 *  pipeline/skin/perineal_muscles.py draws it (25 to 60 % of its length, SU_SPAN_DRAWN) */
const EXT_SPHINCTER_M = 0.0248, EXT_SPHINCTER_F_SHARE = 0.425;
/** How big a sphincter's coloured patch is, metres across. Drawn */
const SPHINCTER_BOX_DRAWN = 0.018;

// ---------------------------------------------------------------- nerves (Fowler, Griffiths and de Groat 2008)
/** The pathways. measured (in words): parasympathetic preganglionic fibres "arise from the S2–S4 spinal segments"; sympathetic fibres "originate in the T11–L2 segments"; somatic motor neurons "arise in S2–S4 motor neurons in Onuf's nucleus" and "reach the periphery through the pudendal nerves"; "Reflex micturition is mediated by a spinobulbospinal pathway" through Barrington's nucleus, the pontine micturition centre; the periaqueductal grey "receives and passes ascending bladder signals to higher brain centres"; Aδ afferents "respond to passive distension"; acetylcholine contracts the detrusor "mediated principally by the M3 muscarinic receptor"; nitric oxide from parasympathetic nerves relaxes the urethral smooth muscle; noradrenaline "activates β3 adrenergic receptors to relax bladder smooth muscle" and "α1 adrenergic receptors to contract urethral smooth muscle"; storage is held by "the 'guarding reflex'" (Fowler, Griffiths and de Groat 2008, Nat Rev Neurosci 9:453, "The neural control of micturition"; https://pmc.ncbi.nlm.nih.gov/articles/PMC2897743/) */
const SACRAL = 'S2–S4', THORACOLUMBAR = 'T11–L2';
/** The heights of the sacral (S2–S4) and thoracolumbar (T11–L2) segments above the lowest point of the cord's grey matter (the conus), metres. Drawn: the atlas does not mark the segments */
const SACRAL_ABOVE_CONUS_DRAWN = 0.012, SYMP_ABOVE_CONUS_DRAWN = 0.075;
/** How long a nerve signal takes on screen, s, whatever the length. Drawn: in life an autonomic signal crosses the body in well under a second, far too fast to see at these time scales */
const SIGNAL_SHOWN_DRAWN = 1.6;

// ---------------------------------------------------------------- time on screen (drawn)
/** Filling and emptying: how long in life the choice to void, the reflex firing and the refilling at the end are taken to last (s), and how long each of the six stages is shown (s). Drawn */
const DECIDE_S_DRAWN = 60, REFLEX_S_DRAWN = 3, REFILL_S_DRAWN = 5, STAGE_SHOWN_DRAWN = [10, 10, 4, 6, 9, 3];
/** Phase by phase: how long each phase is shown (s), the quiet share at the end of the loop, the life given to the blood's phase and to the stretches not timed here (s). Drawn */
const PHASE_SHOWN_DRAWN = 4, PHASE_REST_DRAWN = 0.06, BLOOD_S_DRAWN = 1, UNTIMED_S_DRAWN = 600;

// ---------------------------------------------------------------- colours
const BLOOD_IN: Vec3 = [0.95, 0.15, 0.12], BLOOD_OUT: Vec3 = [0.3, 0.35, 0.95];
const URINE: Vec3 = [1, 0.86, 0.25], URINE_PALE: Vec3 = [0.85, 0.95, 1], URINE_DARK: Vec3 = [0.8, 0.36, 0.02];
const SENS: Vec3 = [0.3, 0.85, 1], PARA: Vec3 = [1, 0.62, 0.15], SYMP: Vec3 = [0.95, 0.4, 0.85], SOMA: Vec3 = [0.55, 1, 0.35];
/** a contracting wall, a relaxed one, an open sphincter, a glowing region */
const LIT: [number, number, number] = [1, 0.4, 0.08], CALM: [number, number, number] = [0.3, 0.55, 1], OPEN: [number, number, number] = [0.3, 1, 0.45], GLOW: [number, number, number] = [1, 0.85, 0.3];
/** dots' radius (metres) and least size on screen. Drawn: each dot stands for a little fluid, or for a volley of nerve signals */
const DOT_DRAWN = 0.004, DOT_PX_DRAWN = 6, SIG_DRAWN = 0.0045;

// ---------------------------------------------------------------- helpers
type Side = 'l' | 'r';
const SIDES: Side[] = ['l', 'r'];
const N = 480;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a || 1)); return u * u * (3 - 2 * u); };
const fmt = (v: number, d = 0) => v.toFixed(d);
const box = (pts: Vec3[], pad: number): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };
/** colours over t: n samples of a function giving red, green, blue and amount */
const rgbaOf = (f: (t: number) => number[], n = 64): [number, number, number, number][] => Array.from({ length: n }, (_, k) => f(k / (n - 1)) as [number, number, number, number]);
const cumOf = (pts: Vec3[]) => { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + dist(pts[i], pts[i - 1])); return c; };
/** a piecewise-linear map from life (s) to t and back, through knots [life, t] */
interface Warp { t(life: number): number; life(t: number): number }
function warp(knots: [number, number][]): Warp {
  const lerp = (x: number, a: number, b: number) => {
    const k = knots, n = k.length;
    if (x <= k[0][a]) return k[0][b];
    for (let i = 1; i < n; i++) if (x <= k[i][a]) { const s = k[i][a] - k[i - 1][a]; return s > 0 ? k[i - 1][b] + ((x - k[i - 1][a]) / s) * (k[i][b] - k[i - 1][b]) : k[i][b]; }
    return k[n - 1][b];
  };
  return { t: (l) => lerp(l, 0, 1), life: (t) => lerp(t, 1, 0) };
}
/** the signed volume inside a closed surface, m³ (the largest of several meshes) */
function volumeOf(s: { positions: Float32Array; index: ArrayLike<number> }[]): number {
  let best = 0;
  for (const { positions: p, index: ix } of s) {
    let v = 0;
    for (let i = 0; i + 2 < ix.length; i += 3) {
      const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
      v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
    }
    if (Math.abs(v) > Math.abs(best)) best = v;
  }
  return Math.abs(best);
}

function build(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 6000), has = (ref: string) => P(ref).length >= 6, mid = (ref: string) => middle(P(ref));
  const female = ctx.sex === 'f', sexKey = female ? 'f' : 'm';
  const urethraRef = female ? 'Female urethra' : 'Urethra';
  const needed = ['Urinary bladder', urethraRef, 'Ureter@l', 'Ureter@r', 'Renal pelvis@l', 'Renal pelvis@r'];
  if (!needed.every(has)) return null;
  const lowest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] < Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const highest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] > Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  /** a line through the steps (references not loaded are left out) */
  const lineR = (steps: Step[]): { pts: Vec3[]; r: number[] } => {
    const kept = steps.filter((s) => ('tube' in s ? has(s.tube) : 'middle' in s ? has(s.middle) : true));
    const r = kept.length >= 2 ? route(P, kept) : null;
    return r ? { pts: r.pts, r: r.r } : { pts: [], r: [] };
  };
  const line = (steps: Step[]): Vec3[] => lineR(steps).pts;
  const drawn = (...q: Vec3[]): Vec3[] => resample(q, STEP_DRAWN);

  // ---- the bladder: its middle, its volume as built (measured on the mesh), its size at a volume
  const B = P('Urinary bladder'), bMid = middle(B);
  const surf = ctx.surfaces?.('Urinary bladder');
  const vMeshMl = surf?.length ? volumeOf(surf) * 1e6 : V_MESH_FALLBACK_DRAWN, measured = !!surf?.length;
  const sizeAt = (ml: number) => clamp(Math.cbrt(Math.max(1, ml) / vMeshMl) - 1, SCALE_RANGE_DRAWN[0], SCALE_RANGE_DRAWN[1]);

  // ---- per side: the calyces to the pelvis, the ureter to the bladder, the renal vessels
  const sideOf = (s: Side) => {
    const S = s === 'l' ? 'Left' : 'Right';
    const ureter = P(`Ureter@${s}`), pelvis = P(`Renal pelvis@${s}`);
    const pelvisExit = junction(pelvis, ureter);
    const ureterLow = lowest(ureter), entry = nearest(B, ureterLow);
    const ureterLine = line([{ at: pelvisExit }, { tube: `Ureter@${s}` }, { at: entry }]);
    const calyx = line([{ tube: `Minor calyces@${s}` }, { tube: `Major calyces@${s}` }, { tube: `Renal pelvis@${s}` }, { at: pelvisExit }]);
    const artery = lineR([{ tube: `${S} renal artery` }, { tube: `Intrarenal arteries of ${s === 'l' ? 'left' : 'right'} kidney` }]);
    const vein = lineR([{ tube: `Intrarenal veins of ${s === 'l' ? 'left' : 'right'} kidney` }, { tube: `${S} renal vein` }, { at: has('Inferior vena cava (abdominal part)') ? nearest(P('Inferior vena cava (abdominal part)'), mid(`${S} renal vein`)) : mid(`${S} renal vein`) }]);
    const L = lengthOf(ureterLine);
    // three straight pieces of the ureter for the wave (a deform has one straight axis)
    const cum = cumOf(ureterLine), pieces: { box: [Vec3, Vec3]; origin: Vec3; axis: Vec3; length: number; s0: number; s1: number }[] = [];
    for (let k = 0; k < 3; k++) {
      const s0 = (L * k) / 3, s1 = (L * (k + 1)) / 3, pts = ureterLine.filter((_, i) => cum[i] >= s0 - 1e-9 && cum[i] <= s1 + 1e-9);
      if (pts.length < 2) continue;
      const a = pts[0], b = pts[pts.length - 1], d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d) || 0.01;
      pieces.push({ box: box(pts, 0.009), origin: a, axis: [d[0] / len, d[1] / len, d[2] / len], length: len, s0, s1 });
    }
    return { s, ureterLine, calyx, artery, vein, L, pieces, cum };
  };
  const side = { l: sideOf('l'), r: sideOf('r') };
  if (side.l.ureterLine.length < 2 || side.r.ureterLine.length < 2) return null;

  // ---- the urethra: from the bladder neck to the outside; where the two sphincters sit
  const uLine = line([{ at: nearest(P(urethraRef), bMid) }, { tube: urethraRef }]);
  const uLen = lengthOf(uLine), uCum = cumOf(uLine);
  const atAlong = (d: number): Vec3 => { const i = uCum.findIndex((c) => c >= d); return uLine[i < 0 ? uLine.length - 1 : i]; };
  const intSph = uLine[0], extSph = atAlong(female ? uLen * EXT_SPHINCTER_F_SHARE : Math.min(uLen * 0.6, EXT_SPHINCTER_M));
  const sphBox = (p: Vec3): [Vec3, Vec3] => box([p], Math.min(SPHINCTER_BOX_DRAWN, uLen * 0.35) / 2);     // (no more than a third of a short urethra, so the two stay apart)

  // ---- nerves (left side drawn; in life both): optional, the motion stands without them
  const nervesOK = ['Pudendal nerve@l', 'Anterior horn of spinal cord', 'Central canal', 'Pons'].every(has);
  /** the pelvic autonomic nerves (pelvic splanchnic, hypogastric, inferior hypogastric plexus) are modelled for the female pelvis only: on the male body the way from the cord to the bladder is drawn */
  const pelvicNerves = has('Pelvic splanchnic nerves@l');
  let afferent: Vec3[] = [], ascend: Vec3[] = [], descend: Vec3[] = [], pelvicOut: Vec3[] = [], pudendal: Vec3[] = [], sympathetic: Vec3[] = [], pmc: Vec3 = bMid, sacral: Vec3 = bMid;
  if (nervesOK) {
    const horn = P('Anterior horn of spinal cord'), conus = lowest(horn)[1];
    const atHeight = (ref: string, y: number): Vec3 => { const Q = P(ref); let sx = 0, sy = 0, sz = 0, n = 0; for (let i = 0; i < Q.length; i += 3) if (Math.abs(Q[i + 1] - y) < 0.004) { sx += Q[i]; sy += Q[i + 1]; sz += Q[i + 2]; n++; } return n ? [sx / n, sy / n, sz / n] : nearest(Q, [middle(Q)[0], y, middle(Q)[2]]); };
    sacral = atHeight('Anterior horn of spinal cord', conus + SACRAL_ABOVE_CONUS_DRAWN);
    const symp = atHeight('Anterior horn of spinal cord', conus + SYMP_ABOVE_CONUS_DRAWN);
    const pud = P('Pudendal nerve@l'), pudTop = highest(pud);
    const cauda = (a: Vec3): Vec3 => (has('Cauda equina') ? atHeight('Cauda equina', (a[1] + sacral[1]) / 2) : [(a[0] + sacral[0]) / 2, (a[1] + sacral[1]) / 2, (a[2] + sacral[2]) / 2]);
    const toCord = (a: Vec3) => drawn(a, cauda(a), sacral);
    if (pelvicNerves) {
      const plexus = has('Inferior hypogastric plexus@l') ? mid('Inferior hypogastric plexus@l') : mid('Pelvic splanchnic nerves@l');
      const wall = nearest(B, plexus), psnTop = farthest(P('Pelvic splanchnic nerves@l'), plexus);
      afferent = [...line([{ at: wall }, { tube: 'Inferior hypogastric plexus@l' }, { tube: 'Pelvic splanchnic nerves@l' }, { at: psnTop }]), ...toCord(psnTop).slice(1)];
      const hyp = has('Hypogastric nerve@l') ? highest(P('Hypogastric nerve@l')) : plexus;
      sympathetic = [...drawn(symp, hyp), ...line([{ at: hyp }, { tube: 'Hypogastric nerve@l' }, { tube: 'Inferior hypogastric plexus@l' }, { at: wall }]).slice(1)];
    } else {
      // drawn: from the bladder's back wall to where the sacral nerves leave the pelvis (the top of the pudendal nerve, which leaves S2–S4 with them), then up the cauda equina
      const wall = nearest(B, pudTop);
      afferent = [...drawn(wall, pudTop), ...toCord(pudTop).slice(1)];
      sympathetic = drawn(symp, [(symp[0] + wall[0]) / 2, (symp[1] + wall[1]) / 2, Math.max(symp[2], wall[2])], wall);
    }
    pelvicOut = [...afferent].reverse();
    const canal = P('Central canal'), top = highest(canal);
    const upCord = line([{ at: sacral }, { tube: 'Central canal' }, { at: top }]);
    pmc = mid('Pons');
    const pag = has('Midbrain') ? mid('Midbrain') : pmc;
    ascend = [...upCord, ...drawn(top, has('Medulla oblongata') ? mid('Medulla oblongata') : top, pmc, pag).slice(1)];
    descend = [...drawn(pmc, has('Medulla oblongata') ? mid('Medulla oblongata') : top, top), ...[...upCord].reverse().slice(1)];
    pudendal = [...toCord(pudTop).reverse(), ...line([{ at: pudTop }, { tube: 'Pudendal nerve@l' }, { at: extSph }]).slice(1)];
  }
  const nerveNote = pelvicNerves
    ? 'their path into the cord is the pelvic splanchnic, hypogastric and pudendal nerves and the inferior hypogastric plexus (modelled in-house on the Visible Human Female pelvis)'
    : 'their path into the cord is the atlas\'s pudendal nerve; this atlas body has no pelvic splanchnic or hypogastric nerves (they are modelled for the female body only), so the way from the bladder to the sacral nerves, and from the thoracolumbar cord to the bladder, is drawn';

  // ---- shared pieces
  const gfr = GFR[sexKey], renalMlMin = RENAL_ML_MIN;
  /** blood: a stream along a line at flow over the cross-section; `scale` multiplies its times (so that on a warped state it moves at its real speed on screen) */
  /** the speed of blood where the vessel's radius is r (one kidney's flow over the cross-section measured on the mesh, kept between drawn limits) */
  const speedAt = (r: number) => clamp(((renalMlMin / 2) * 1e-6 / 60) / (Math.PI * Math.max(r, 1e-4) ** 2), BLOOD_V_DRAWN[0], BLOOD_V_DRAWN[1]);
  const bloodLane = (l: { pts: Vec3[]; r: number[] }, colour: Vec3, scale: number): StreamLane | null => {
    if (l.pts.length < 2) return null;
    const times = [0]; for (let i = 1; i < l.pts.length; i++) times.push(times[i - 1] + (dist(l.pts[i], l.pts[i - 1]) / speedAt((l.r[i] + l.r[i - 1]) / 2)) * scale);
    return { points: l.pts, times, rate: 6 / scale, colors: [colour], spread: 0.0012 };
  };
  const firstR = (l: { r: number[] }) => { const a = l.r.slice(0, Math.max(1, Math.floor(l.r.length / 4))).filter((x) => x > 0).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0.003; };
  const vRenal = speedAt(firstR(side.l.artery)), rRenal = firstR(side.l.artery);
  const calyxLane = (pts: Vec3[], colour: Vec3, scale: number): StreamLane | null => (pts.length < 2 ? null : { points: pts, times: cumOf(pts).map((c) => (c / CALYX_M_S_DRAWN) * scale), rate: 1.2 / scale, colors: [colour], spread: 0.0015 });
  /** the peristaltic wall at one place, a time dt (s of life) after the wave's ring reaches it */
  const wallAt = (dt: number) => (dt < -BULGE_S_DRAWN || dt > SQUEEZE_S_DRAWN ? 0 : dt < 0 ? BULGE_DRAWN * Math.sin((Math.PI * (dt + BULGE_S_DRAWN)) / BULGE_S_DRAWN) : SQUEEZE_DRAWN * Math.sin((Math.PI * dt) / SQUEEZE_S_DRAWN));
  /** the deform tracks of the waves down one ureter: `starts` are the lives at which a wave leaves the pelvis; `lifeOf` maps t to life; `slope` is dt/dlife where the clock is linear (for the delay along a piece) */
  const ureterWaves = (sd: ReturnType<typeof sideOf>, starts: number[], lifeOf: (t: number) => number, slope: number): DeformTrack[] => sd.pieces.map((p) => ({
    kind: 'deform', part: `Ureter@${sd.s}`, within: p.box, mode: 'radial', origin: p.origin, axis: p.axis, length: p.length, amount: 1,
    curve: sample((t) => { const l = lifeOf(t); let w = 0; for (const s0 of starts) w += wallAt(l - s0 - p.s0 / WAVE_M_S); return w; }, N),
    delay: (p.length / WAVE_M_S) * slope,
  }));
  /** a bolus riding a wave down a ureter: a pulse (shares of t) from the pelvis to the bladder */
  const bolusLane = (sd: ReturnType<typeof sideOf>, pulses: [number, number][], colour: Vec3): StreamLane => ({ points: sd.ureterLine, times: sd.cum.map((c) => c / WAVE_M_S), pulses, train: 4, trail: 0.004, colors: [colour] });
  const colourTrack = (part: string, colors: [number, number, number, number][], glow = 0.45, within?: [Vec3, Vec3]): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: [0, 0, 0], colors, glow, ...(within ? { within } : {}) });
  const shared = `The kidneys (Visible Human Male), calyces, pelvis, ureters, bladder and ${female ? 'urethra (modelled in-house on the Visible Human Female pelvis)' : 'urethra'} are this body's meshes, and the dots follow their centre lines; the renal arteries and veins are the atlas's, followed into the kidney along their branches. A dot stands for a little urine or blood, drawn far larger than any cell.`;
  const ureterCm = (lengthOf(side.l.ureterLine) * 100 + lengthOf(side.r.ureterLine) * 100) / 2;
  const states: BodyState[] = [];

  // ================================================================ 01, 03, 04: kidneys at work (real time), at three flows
  const atWork = (key: string, name: string, lDay: number, colour: Vec3, hydration: 'normal' | 'drink' | 'dry'): BodyState => {
    const cycle = 60 / WAVES_PER_MIN, tracks: Track[] = [];
    const lag = clamp(RIGHT_LAG_DRAWN, 0, 1 - (Math.max(side.l.L, side.r.L) / WAVE_M_S) / cycle - 0.02);
    const lifeOf = (t: number) => t * cycle;
    for (const sd of [side.l, side.r]) {
      const start = sd === side.l ? 0 : lag * cycle;
      tracks.push(...ureterWaves(sd, [start - cycle, start, start + cycle], lifeOf, 1 / cycle));
    }
    // the dots: blood, urine in the calyces, a bolus down each ureter
    const blood = [side.l, side.r].flatMap((sd) => [bloodLane(sd.artery, BLOOD_IN, 1), bloodLane(sd.vein, BLOOD_OUT, 1)]).filter((x): x is StreamLane => !!x);
    if (blood.length) tracks.push({ kind: 'stream', name: 'Blood: in by the renal artery (red), out by the renal vein (blue)', colors: [BLOOD_IN, BLOOD_OUT], radius: DOT_DRAWN * 0.8, minPx: 3, lanes: blood });
    const trickle = [side.l, side.r].map((sd) => calyxLane(sd.calyx, colour, 1)).filter((x): x is StreamLane => !!x);
    const boluses = [side.l, side.r].map((sd) => { const start = sd === side.l ? 0 : lag; return bolusLane(sd, [[start, Math.min(1, start + sd.L / WAVE_M_S / cycle)]], colour); });
    tracks.push({ kind: 'stream', name: 'Urine: through the calyces and pelvis, then a bolus down each ureter', colors: [colour], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, lanes: [...trickle, ...boluses], brightness: 1.4 });
    // pressure in the lower ureter: the wave's shape (drawn) to the measured amplitude
    const lowS = side.l.L - 0.05;
    const press = sample((t) => Math.max(0, -wallAt(lifeOf(t) - lowS / WAVE_M_S) / -SQUEEZE_DRAWN) * WAVE_MMHG, 200);
    tracks.push({ kind: 'trace', title: 'Left ureter, 5 cm above the bladder: pressure of the wave', x: { label: 'Time', unit: 's', min: 0, max: +cycle.toFixed(1) }, y: { label: 'above resting', unit: 'mmHg', min: 0, max: 25 }, height: 70, drawn: true,
      series: [{ name: 'Wave', color: '#f0c070', values: press }], marks: [{ y: WAVE_MMHG, label: `${WAVE_MMHG} measured peak` }] });
    const mlMin = (lDay * 1000) / 1440, perUreter = mlMin / 2, bolus = perUreter / WAVES_PER_MIN, osm = SOLUTE_MOSM_DAY / lDay;
    const items: Readout[] = [
      { label: 'Renal blood flow', unit: 'mL/min', text: fmt(renalMlMin) },
      { label: 'Filtered (GFR)', unit: 'mL/min', text: `${gfr.mlMin} (${gfr.range})` },
      { label: 'Filtered a day', unit: 'L', text: String(gfr.lDay) },
      { label: 'Urine', unit: hydration === 'normal' ? 'L/day' : 'L/day, at this rate', text: fmt(lDay, 1) },
      { label: 'Urine concentration', unit: 'mOsmol/L', text: fmt(Math.min(URINE_OSM_MAX, osm)) },
      { label: 'Reabsorbed', unit: '%', text: fmt(100 * (1 - lDay / gfr.lDay), 1) },
      { label: 'Ureter waves', unit: '/min', text: String(WAVES_PER_MIN) },
      { label: 'Wave speed', unit: 'cm/s', text: fmt(WAVE_M_S * 100, 1) },
      { label: 'Bolus, each wave', unit: 'mL', text: fmt(bolus, 2) },
      { label: 'Ureters here', unit: 'cm', text: fmt(ureterCm) },
      { label: 'To the first urge', unit: 'h', text: fmt((URGE_ML - V_EMPTY_DRAWN) / (mlMin * 60), 1) },
    ];
    if (hydration !== 'normal') items.push({ label: 'ADH (vasopressin)', unit: '', text: hydration === 'dry' ? 'high' : 'low' });
    if (hydration === 'dry') items.push({ label: 'Renin → angiotensin II → aldosterone', unit: '', text: 'up' });
    const why = hydration === 'dry'
      ? `Short of water: plasma osmolarity rises, the posterior pituitary releases ADH, and aquaporins are moved into the apical membrane of the principal cells of the collecting ducts, so water follows the salty medulla (up to ${MEDULLA_OSM[1]} mOsmol/kg) back into the blood. The urine falls to the least the kidney can make, about ${URINE_MIN_L_DAY * 1000} mL a day, at its highest concentration, ${URINE_OSM_MAX} mOsmol/L: dark amber. If the extracellular volume falls too, the juxtaglomerular cells release renin; renin turns angiotensinogen (from the liver) into angiotensin I, ACE (made in the lungs) turns that into angiotensin II, which constricts arterioles and makes the adrenal cortex release aldosterone, which keeps Na⁺ (and water with it) and lets K⁺ go.`
      : hydration === 'drink'
        ? `After a large drink plasma osmolarity falls and ADH is switched off: the collecting ducts stay closed to water, and the dilute fluid that leaves the loop of Henle (${DILUTE_OSM} mOsmol/L) runs out as pale urine. With no ADH at all about ${NO_ADH_L} L a day would leave. Here the urine is taken at ${URINE_OSM_MIN} mOsmol/L, so the day's wastes would leave in ${fmt(DRINK_L_DAY, 0)} L a day while it lasts; the boluses are bigger, and the bladder reaches the first urge sooner.`
        : `About ${URINE_MID_DRAWN} L a day, in the middle of the normal ${URINE_L_DAY[0]}–${URINE_L_DAY[1]} L.`;
    const phases: MotionPhase[] = [
      { at: 0, name: 'Blood in, filtrate out', text: `About ${Math.round(RENAL_SHARE * 100)} % of the cardiac output, ${fmt(renalMlMin)} mL a minute, enters the kidneys by the renal arteries. In the glomeruli of the cortex a net pressure of ${NFP} mmHg pushes ${gfr.mlMin} mL a minute of plasma through the filter: ${gfr.lDay} L a day${female ? ' (the female figure)' : ''}. ${REABSORBED_PCT} % of it comes back. Open "Glomerulus: a real piece" and "Nephron" under the microscope, below.`, from: [0, 0.1, -1], frame: box([...side.l.calyx, ...side.r.calyx, ...side.l.artery.pts, ...side.r.artery.pts], 0.05) },
      { at: 0.12, name: 'Urine drips into the calyces', text: `Urine leaves the collecting ducts at the tips of the pyramids (the papillae) into the minor calyces, then the major calyces and the renal pelvis, the funnel at the hilum. ${why}` },
      { at: 0.3, name: 'A peristaltic wave down the ureter', text: `When the pelvis fills, a ring of smooth-muscle contraction starts at its outlet and runs down the ureter at about ${fmt(WAVE_M_S * 100, 1)} cm/s, pushing a bolus of urine ahead of it. In people the waves come ${WAVES_RANGE} times a minute (${WAVES_PER_MIN} on average 10 cm above the bladder, where they were most frequent); each carries about ${fmt(bolus, 2)} mL here (the flow over the wave rate).`, frame: box([...side.l.ureterLine, ...side.r.ureterLine], 0.04), from: [0, 0.1, 1] },
      { at: 0.55, name: 'The bolus squirts into the bladder', text: `The ureter runs obliquely through the bladder wall, so the filling bladder presses it shut: urine goes in, not back. These ureters are ${fmt(ureterCm)} cm long here (about ${URETER_CM} cm in the textbook adult); the two do not keep step.`, frame: box([bMid, ...side.l.ureterLine.slice(-20), ...side.r.ureterLine.slice(-20)], 0.04) },
    ];
    const motion: Motion = {
      kind: 'schematic', seconds: cycle, shown: cycle, loop: true, span: 'One ureteral wave on each side',
      scale: `One cycle is the interval between waves at ${WAVES_PER_MIN} a minute. In the left renal artery the blood moves at about ${fmt(vRenal * 100)} cm/s (one kidney's flow over this artery's cross-section, ${fmt(rRenal * 2000, 1)} mm across on the mesh, kept within drawn limits); the urine in the calyces at a drawn ${CALYX_M_S_DRAWN * 1000} mm/s.`,
      note: `Schematic in its shapes, measured in its timing and volumes. The wave's speed (measured in dogs) and its rate and amplitude (measured in people) are Kondo's (1969); its shape on the wall, and the trickle through the calyces, are drawn. The flows and shares are OpenStax's. ${shared}`,
      phases, tracks: [...tracks, { kind: 'readout', items, note: 'Renal blood flow, GFR, the daily filtrate and the shares are OpenStax\'s (25.5, 25.6); the wave rate, speed and peak are Kondo\'s; the bolus (urine flow ÷ waves ÷ 2 ureters), the share reabsorbed, the concentration (the day\'s solutes, 0.5 L × 1200 mOsmol/L, over the flow) and the time to the first urge (from a drawn 50 mL) are worked out here. The ureters are measured on this body.' }],
    };
    return { key, name, motion };
  };
  states.push(atWork('kidneys', 'Kidneys at work', URINE_MID_DRAWN, URINE, 'normal'));

  // ================================================================ 02 filling and emptying: the micturition reflex
  {
    const mlH = (URINE_MID_DRAWN * 1000) / 24;
    // life (s): fill to the urge, fill to the choice, hold and decide, the reflex fires, voiding, rest
    const L1 = ((URGE_ML - V_EMPTY_DRAWN) / mlH) * 3600, L2 = ((V_VOID_DRAWN - URGE_ML) / mlH) * 3600, L3 = DECIDE_S_DRAWN, L4 = REFLEX_S_DRAWN, L5 = VOID_S, L6 = REFILL_S_DRAWN;
    const shownOf = STAGE_SHOWN_DRAWN;
    const lives = [L1, L2, L3, L4, L5, L6], knots: [number, number][] = [[0, 0]];
    let lsum = 0, ssum = 0; const total = shownOf.reduce((a, b) => a + b, 0);
    lives.forEach((l, i) => { lsum += l; ssum += shownOf[i]; knots.push([lsum, ssum / total]); });
    const w = warp(knots), T = (k: number) => knots[k][1];            // where stage k begins
    const lifeAll = lsum;
    // bladder volume over t
    const vol = sample((t) => {
      const l = w.life(t);
      if (l <= L1 + L2) return V_EMPTY_DRAWN + (mlH * l) / 3600;
      if (l <= L1 + L2 + L3 + L4) return V_VOID_DRAWN;
      if (l <= L1 + L2 + L3 + L4 + L5) return V_VOID_DRAWN - (V_VOID_DRAWN - V_EMPTY_DRAWN * 0.4) * ss(0, 1, (l - (L1 + L2 + L3 + L4)) / L5);
      return V_EMPTY_DRAWN * 0.4 + (V_EMPTY_DRAWN * 0.6) * ss(0, 1, (l - (L1 + L2 + L3 + L4 + L5)) / L6);
    }, N);
    const tracks: Track[] = [];
    tracks.push({ kind: 'deform', part: 'Urinary bladder', mode: 'radial', about: 'point', origin: bMid, amount: 1, curve: vol.map(sizeAt) });
    const voidOn = (t: number) => ss(T(3), T(3) + 0.02, t) * (1 - ss(T(5) - 0.01, T(5) + 0.01, t));
    // the detrusor: relaxed (blue, β3) while filling, contracting (orange) while voiding
    tracks.push(colourTrack('Urinary bladder', rgbaOf((t) => { const v = voidOn(t), f = 1 - v; return [LIT[0] * v + CALM[0] * f, LIT[1] * v + CALM[1] * f, LIT[2] * v + CALM[2] * f, 0.25 + 0.55 * v]; }, N), 0.4));
    // the sphincters: shut (orange) while storing, open (green) while voiding; the external opens a little after the internal
    const sph = (lagT: number) => rgbaOf((t) => { const o = ss(T(3) + lagT, T(3) + lagT + 0.02, t) * (1 - ss(T(5) - 0.01, T(5) + 0.01, t)), c = 1 - o; return [OPEN[0] * o + LIT[0] * c, OPEN[1] * o + LIT[1] * c, OPEN[2] * o + LIT[2] * c, 0.85]; }, N);
    tracks.push(colourTrack(urethraRef, sph(0), 0.6, sphBox(intSph)), colourTrack(urethraRef, sph(0.015), 0.6, sphBox(extSph)));
    // the pons glows when the micturition centre fires
    if (nervesOK) tracks.push(colourTrack('Pons', rgbaOf((t) => [GLOW[0], GLOW[1], GLOW[2], 0.85 * ss(T(2) + 0.03, T(2) + 0.05, t) * (1 - ss(T(4), T(4) + 0.03, t))], N), 0.5));
    // the dots: urine arriving from the ureters while filling (each dot stands for many boluses), and leaving by the urethra
    const sig = SIGNAL_SHOWN_DRAWN / total;
    const arrivals = (lag: number): [number, number][] => { const out: [number, number][] = []; for (let u = 0.01 + lag; u < T(2) - 0.06; u += 0.045) out.push([u, u + 0.05]); return out; };
    const flowOut: [number, number][] = []; for (let u = T(4); u < T(5) - 0.04; u += 0.012) flowOut.push([u, Math.min(1, u + 0.035)]);
    tracks.push({ kind: 'stream', name: 'Urine: from the ureters while filling (each dot many boluses), out by the urethra while voiding', colors: [URINE], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, brightness: 1.4, lanes: [
      { ...bolusLane(side.l, arrivals(0), URINE), train: 2 }, { ...bolusLane(side.r, arrivals(0.02), URINE), train: 2 },
      { points: uLine, times: cumOf(uLine), pulses: flowOut, train: 3, trail: 0.003, colors: [URINE] },
    ] });
    // nerve signals, as pulses
    if (nervesOK) {
      const lanes: { pts: Vec3[]; at: number[]; c: Vec3; name: string }[] = [];
      const every = (a: number, b: number, step: number) => { const o: number[] = []; for (let u = a; u < b - sig; u += step) o.push(u); return o; };
      // stretch: sparse while little is in the bladder, denser as it fills; they rise to the periaqueductal grey and the pons
      lanes.push({ pts: [...afferent, ...ascend.slice(1)], at: [...every(0.02, T(1), 0.07), ...every(T(1), T(3), 0.03)], c: SENS, name: 'Stretch (afferent): pelvic nerve, cord, up to the pons' });
      // storage: the guarding reflex (sympathetic to the bladder and its neck, pudendal to the external sphincter)
      lanes.push({ pts: sympathetic, at: every(0.03, T(3), 0.06), c: SYMP, name: `Sympathetic (${THORACOLUMBAR}), hypogastric nerve: detrusor relaxed, internal sphincter shut` });
      lanes.push({ pts: pudendal, at: every(0.05, T(3), 0.06), c: SOMA, name: `Somatic (Onuf's nucleus, ${SACRAL}), pudendal nerve: external sphincter shut` });
      // the choice made: the pontine micturition centre fires down the cord, and the sacral parasympathetic outflow empties the bladder
      lanes.push({ pts: descend, at: every(T(3) - 0.04, T(4) + 0.02, 0.012), c: PARA, name: 'Pontine micturition centre down the cord' });
      lanes.push({ pts: pelvicOut, at: every(T(3), T(5) - 0.02, 0.025), c: PARA, name: `Parasympathetic (${SACRAL}), pelvic splanchnic nerves: detrusor contracts` });
      const byColour = new Map<string, { c: Vec3; lanes: StreamLane[]; names: string[] }>();
      for (const l of lanes) {
        if (l.pts.length < 2 || !l.at.length) continue;
        const k = l.c.join(','), g = byColour.get(k) ?? { c: l.c, lanes: [], names: [] };
        g.lanes.push({ points: l.pts, times: cumOf(l.pts), pulses: l.at.map((u) => [u, Math.min(1, u + sig)] as [number, number]), train: 3, trail: 0.004, colors: [l.c] });
        g.names.push(l.name); byColour.set(k, g);
      }
      for (const g of byColour.values()) tracks.push({ kind: 'stream', name: g.names.join('; '), colors: [g.c], radius: SIG_DRAWN, minPx: 6, lanes: g.lanes, brightness: 1.4 });
    }
    tracks.push({ kind: 'trace', title: 'Urine in the bladder', x: { label: 'Time', unit: '', min: 0, max: 1 }, y: { label: 'volume', unit: 'mL', min: 0, max: 600 }, height: 84, drawn: true,
      series: [{ name: 'Volume', color: '#f0c070', values: vol }], marks: [{ y: URGE_ML, label: 'first urge' }],
      spans: [{ from: LIMIT_ML[0], to: LIMIT_ML[1], label: 'can no longer be held' }, { from: CAPACITY_ML[0], to: CAPACITY_ML[1], label: 'capacity' }] });
    const hours = sample((t) => w.life(t) / 3600, N);
    tracks.push({ kind: 'readout', items: [
      { label: 'In the bladder', unit: 'mL', values: vol }, { label: 'Hours since emptied', unit: 'h', values: hours, digits: 1 },
      { label: 'Filling at', unit: 'mL/h', text: fmt(mlH) }, { label: 'First urge', unit: 'mL', text: String(URGE_ML) },
      { label: 'Held to', unit: 'mL', text: `${LIMIT_ML[0]}–${LIMIT_ML[1]}` }, { label: 'Emptying takes', unit: 's', text: `${VOID_S} ± 13` },
      { label: 'Urethra here', unit: 'cm', text: fmt(uLen * 100, 1) }, { label: `Urethra, textbook ${female ? 'female' : 'male'}`, unit: 'cm', text: String(URETHRA_CM[sexKey]) },
      { label: 'Bladder mesh holds', unit: 'mL', text: measured ? fmt(vMeshMl) : `${V_MESH_FALLBACK_DRAWN} (drawn)` },
    ], note: `The volumes at the urge, the limit and capacity are OpenStax's (25.2); the filling rate is ${URINE_MID_DRAWN} L a day over 24 h; emptying in ${VOID_S} ± 13 s is measured across mammals above 3 kg, not in people (Yang 2014). The bladder's size is worked out from the volume (its radius as the cube root of the volume over the ${measured ? 'measured' : 'drawn'} volume of this mesh, kept between drawn limits). The urethra is measured on this body.` });
    const frame = box([bMid, intSph, extSph, ...uLine], 0.06);
    const phases: MotionPhase[] = [
      { at: 0, name: 'Filling: the guarding reflex', text: `Urine arrives at about ${fmt(mlH)} mL an hour. The bladder wall is smooth muscle (the detrusor) lined with transitional epithelium; it stretches with little rise in pressure. Sympathetic fibres from ${THORACOLUMBAR} in the hypogastric nerve relax the detrusor (β3) and shut the internal sphincter at the bladder neck (α1); the pudendal nerve keeps the external sphincter, skeletal muscle, shut. Open "Bladder wall, empty and full" under the microscope, below.`, frame, from: [0.7, 0.1, 0.7] },
      { at: T(1), name: 'First urge at about 150 mL', text: `Stretch receptors in the wall fire faster (Aδ fibres in the pelvic splanchnic nerves, into the sacral cord at ${SACRAL}); the signal climbs to the periaqueductal grey, which relays it to the pontine micturition centre and to the cortex. At about ${URGE_ML} mL the urge is felt, and easily put off.`, frame: box([bMid, sacral, pmc], 0.08) },
      { at: T(2), name: 'The choice to void', text: `The bladder is now ${V_VOID_DRAWN} mL; at ${LIMIT_ML[0]}–${LIMIT_ML[1]} mL it could no longer be held. Higher centres (the prefrontal cortex) stop holding the pontine micturition centre (Barrington's nucleus) back, and it switches from storing to voiding.` },
      { at: T(3), name: 'The micturition reflex fires', text: `The pontine centre drives the sacral parasympathetic neurons (${SACRAL}): the pelvic splanchnic nerves release acetylcholine onto M3 receptors and the detrusor contracts; nitric oxide relaxes the internal sphincter. The sympathetic outflow stops, and the pudendal motor neurons are inhibited, so the external sphincter relaxes: the voluntary part.`, frame: box([bMid, sacral, pmc, extSph], 0.08) },
      { at: T(4), name: 'Voiding', text: `Urine leaves by the urethra, ${fmt(uLen * 100, 1)} cm here (the textbook ${female ? 'female\'s about 4' : 'male\'s about 20'} cm; ${female ? 'the male\'s averages 20' : 'the female\'s is about 4'}). The bladder empties in well under a minute (${VOID_S} ± 13 s, measured across mammals heavier than about 3 kg).`, frame },
      { at: T(5), name: 'Empty: storage again', text: 'The detrusor relaxes, the sphincters close, and filling begins again. The reflex can run on its own in the spinal cord (in infants, or after a spinal injury above the sacral segments); voluntary control needs the pons, the cortex and an intact pudendal nerve.' },
    ];
    const life = (x: number) => (x >= 3600 ? `${fmt(x / 3600, 1)} h` : `${fmt(x)} s`);
    states.push({ key: 'bladder', name: 'Filling and emptying', motion: {
      kind: 'schematic', seconds: lifeAll, shown: total, loop: true, uneven: true, span: 'One filling and emptying of the bladder',
      scale: `Each stage is shown for its own time: filling to the urge ${life(L1)} in life (shown in ${shownOf[0]} s), to ${V_VOID_DRAWN} mL ${life(L2)} (${shownOf[1]} s), deciding ${life(L3)} drawn (${shownOf[2]} s), the reflex firing ${life(L4)} drawn (${shownOf[3]} s), voiding ${life(L5)} (${shownOf[4]} s), refilling ${life(L6)} drawn (${shownOf[5]} s). Every nerve signal is drawn as one dot taking ${SIGNAL_SHOWN_DRAWN} s on screen to cross the body, which in life takes a fraction of a second.`,
      note: `Schematic. The order of events and the pathways are those of Fowler, Griffiths and de Groat 2008 and OpenStax 25.2; the volumes are OpenStax's. The bladder's swelling is drawn as a uniform growth of this mesh, so its shape does not change as a real bladder's does, and it may touch its neighbours when full. The sphincters are shown as coloured patches on the urethra: the internal (smooth muscle, at the bladder neck) has no mesh; the external, modelled on both bodies in the muscular system (round the membranous urethra in the male, the middle of the urethra in the female), has its patch on the middle of that mesh. The nerve signals run on one side only (in life both); ${nerveNote}; inside the cord and brainstem a drawn line up the central canal to the middle of the pons (the atlas has no pontine micturition centre). ${shared}`,
      phases, tracks,
    } });
  }
  states.push(atWork('drink', 'Plenty of water (low ADH)', DRINK_L_DAY, URINE_PALE, 'drink'));
  states.push(atWork('dry', 'Short of water (high ADH)', URINE_MIN_L_DAY, URINE_DARK, 'dry'));

  // ================================================================ 05 blood to urine, phase by phase
  {
    const NP = 10, PH_SHOWN = PHASE_SHOWN_DRAWN, REST = PHASE_REST_DRAWN, shown = (NP * PH_SHOWN) / (1 - REST);
    const at = (k: number) => (k / NP) * (1 - REST), win = (k: number, t: number) => (t >= at(k) && t < at(k + 1) ? (t - at(k)) / (at(1)) : t < at(k) ? -1 : 2);
    const on = (k: number, t: number, fade = 0.15) => { const u = win(k, t); return u < 0 || u > 1 ? 0 : ss(0, fade, u) * (1 - ss(1 - fade, 1, u)); };
    const onFrom = (k: number, t: number) => (t < at(k) ? 0 : t >= at(NP) ? 0 : ss(at(k), at(k) + 0.02, t));
    const tracks: Track[] = [];
    // regions that light, phase by phase
    const lightIn = (k: number[], c: [number, number, number]) => rgbaOf((t) => [c[0], c[1], c[2], 0.8 * Math.max(...k.map((q) => on(q, t)))], N);
    // (the cortex and the pyramids lie under the kidney's capsule: the whole kidney is lit, gold for the cortex's phases and blue for the medulla's; the papillae too, for a cut)
    for (const s of SIDES) tracks.push(colourTrack(`Kidney@${s}`, rgbaOf((t) => { const g = Math.max(on(1, t), on(2, t), on(4, t)), b = Math.max(on(3, t), on(5, t)); return [GLOW[0] * g + 0.35 * b, GLOW[1] * g + 0.65 * b, GLOW[2] * g + 1 * b, 0.6 * Math.max(g, b)]; }, N)), colourTrack(`Renal papillae@${s}`, lightIn([3, 5], [0.35, 0.65, 1])));
    // the ureter wave (left), the bolus, in phase 6
    const sd = side.l, run = sd.L / WAVE_M_S, t6 = at(6), lifeOf6 = (t: number) => ((t - t6) / at(1)) * run * 1.15;
    tracks.push(...ureterWaves(sd, [0], lifeOf6, at(1) / (run * 1.15)));
    // the bladder fills (7), holds (8), empties (9)
    const vol = sample((t) => (t < at(6) ? V_EMPTY_DRAWN : t < at(8) ? V_EMPTY_DRAWN + (V_VOID_DRAWN - V_EMPTY_DRAWN) * ss(at(6) + at(1) * 0.8, at(8) - at(1) * 0.4, t) : t < at(9) ? V_VOID_DRAWN : t < at(10) ? V_VOID_DRAWN - (V_VOID_DRAWN - V_EMPTY_DRAWN) * ss(at(9) + at(1) * 0.15, at(10) - at(1) * 0.1, t) : V_EMPTY_DRAWN), N);
    tracks.push({ kind: 'deform', part: 'Urinary bladder', mode: 'radial', about: 'point', origin: bMid, amount: 1, curve: vol.map(sizeAt) });
    tracks.push(colourTrack('Urinary bladder', rgbaOf((t) => { const v = on(9, t, 0.05), f = 1 - v; return [LIT[0] * v + CALM[0] * f, LIT[1] * v + CALM[1] * f, LIT[2] * v + CALM[2] * f, 0.2 + 0.6 * v]; }, N), 0.4));
    const sph = (d: number) => rgbaOf((t) => { const o = on(9, t - d, 0.05), c = 1 - o; return [OPEN[0] * o + LIT[0] * c, OPEN[1] * o + LIT[1] * c, OPEN[2] * o + LIT[2] * c, 0.85]; }, N);
    tracks.push(colourTrack(urethraRef, sph(0), 0.6, sphBox(intSph)), colourTrack(urethraRef, sph(0.01), 0.6, sphBox(extSph)));
    if (nervesOK) tracks.push(colourTrack('Pons', lightIn([8], GLOW), 0.5));
    // dots: blood all along (at its real speed on screen), urine in the calyces (phase 5 on), the bolus (6), voiding (9), nerve signals (7–9)
    const life = [BLOOD_S_DRAWN, 0, PCT_S, TO_DISTAL_S - PCT_S, 0, 0, run, ((V_VOID_DRAWN - V_EMPTY_DRAWN) / ((URINE_MID_DRAWN * 1000) / 24)) * 3600, 60, VOID_S];
    const seconds = life.reduce((a, b) => a + b, 0) + UNTIMED_S_DRAWN;
    const k = seconds / shown;                                         // (life seconds per second on screen: dots in phase-free lanes move at their real speed on screen)
    const blood = [side.l, side.r].flatMap((s) => [bloodLane(s.artery, BLOOD_IN, k), bloodLane(s.vein, BLOOD_OUT, k)]).filter((x): x is StreamLane => !!x);
    if (blood.length) tracks.push({ kind: 'stream', name: 'Blood: renal artery (red), renal vein (blue)', colors: [BLOOD_IN, BLOOD_OUT], radius: DOT_DRAWN * 0.8, minPx: 3, lanes: blood });
    const drips: [number, number][] = []; for (let u = at(5); u < at(10) - 0.05; u += 0.02) drips.push([u, u + 0.05]);
    const out: [number, number][] = []; for (let u = at(9) + at(1) * 0.2; u < at(10) - 0.03; u += 0.008) out.push([u, Math.min(1, u + 0.025)]);
    tracks.push({ kind: 'stream', name: 'Urine: calyces and pelvis, a bolus down the left ureter, out by the urethra', colors: [URINE], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, brightness: 1.4, lanes: [
      ...[side.l, side.r].filter((s) => s.calyx.length >= 2).map((s) => ({ points: s.calyx, times: cumOf(s.calyx), pulses: drips, train: 2, trail: 0.004, colors: [URINE] })),
      bolusLane(sd, [[t6, Math.min(1, t6 + at(1) / 1.15)]], URINE),
      { points: uLine, times: cumOf(uLine), pulses: out, train: 3, trail: 0.003, colors: [URINE] },
    ] });
    if (nervesOK) {
      const pul = (pts: Vec3[], starts: number[], c: Vec3): StreamLane => ({ points: pts, times: cumOf(pts), pulses: starts.map((u) => [u, Math.min(1, u + at(1) * 0.45)] as [number, number]), train: 3, trail: 0.004, colors: [c] });
      const span = (k0: number, n: number) => Array.from({ length: n }, (_, i) => at(k0) + (at(1) * 0.5 * i) / n);
      tracks.push({ kind: 'stream', name: 'Stretch signals (afferent) to the pons', colors: [SENS], radius: SIG_DRAWN, minPx: 6, brightness: 1.4, lanes: [pul([...afferent, ...ascend.slice(1)], span(7, 4), SENS)] });
      tracks.push({ kind: 'stream', name: 'Pons down the cord; parasympathetic out to the detrusor', colors: [PARA], radius: SIG_DRAWN, minPx: 6, brightness: 1.4, lanes: [pul(descend, span(8, 3), PARA), pul(pelvicOut, [...span(8, 3).map((u) => u + at(1) * 0.45), ...span(9, 3)], PARA)] });
      tracks.push({ kind: 'stream', name: 'Guarding: sympathetic and pudendal', colors: [SYMP, SOMA], radius: SIG_DRAWN, minPx: 6, brightness: 1.4, lanes: [pul(sympathetic, span(7, 3), SYMP), pul(pudendal, span(7, 3), SOMA)] });
    }
    // the fluid left along the nephron, L/day (OpenStax's shares of the filtrate)
    const left = [gfr.lDay, gfr.lDay, gfr.lDay * (1 - PCT_SHARE), gfr.lDay * (1 - BY_DCT_SHARE), gfr.lDay * TO_DUCTS_SHARE, URINE_MID_DRAWN, URINE_MID_DRAWN, URINE_MID_DRAWN, URINE_MID_DRAWN, URINE_MID_DRAWN];
    const vals = [0, gfr.lDay, gfr.lDay * (1 - PCT_SHARE), gfr.lDay * (1 - BY_DCT_SHARE), gfr.lDay * TO_DUCTS_SHARE, URINE_MID_DRAWN, URINE_MID_DRAWN, URINE_MID_DRAWN, URINE_MID_DRAWN, URINE_MID_DRAWN];
    const leftCurve = through([...vals.flatMap((v, i) => [[at(i), v], [at(i + 1) - 0.006, v]] as [number, number][]), [1, URINE_MID_DRAWN]], N);
    tracks.push({ kind: 'trace', title: 'Fluid still in the tubules, as litres a day', x: { label: 'Phase', unit: '', min: 0, max: NP }, y: { label: 'flow', unit: 'L/day', min: 0, max: 200 }, height: 76,
      series: [{ name: 'Left in the tubule', color: '#f0c070', values: leftCurve }], marks: [{ y: gfr.lDay, label: `${gfr.lDay} L filtered` }] });
    tracks.push({ kind: 'readout', items: [
      { label: 'Renal blood flow', unit: 'mL/min', text: fmt(renalMlMin) }, { label: 'GFR', unit: 'mL/min', text: String(gfr.mlMin) },
      { label: 'Net filtration pressure', unit: 'mmHg', text: `${GBHP} − (${CHP} + ${BCOP}) = ${NFP}` },
      { label: 'Left after the proximal tubule', unit: 'L/day', text: fmt(gfr.lDay * (1 - PCT_SHARE)) }, { label: 'Reaching the collecting ducts', unit: 'L/day', text: fmt(gfr.lDay * TO_DUCTS_SHARE) },
      { label: 'Urine', unit: 'L/day', text: `${URINE_L_DAY[0]}–${URINE_L_DAY[1]}` }, { label: 'Urine concentration', unit: 'mOsmol/L', text: `${DILUTE_OSM}–${URINE_OSM_MAX}` }, { label: 'Urine pH', unit: '', text: URINE_PH },
    ], note: `OpenStax 25.5 and 25.6: the flows, pressures and shares; the litres left after each segment are their shares of the ${gfr.lDay} L filtered (OpenStax gives 180 L for men; 150 L for women), worked out here.` });
    const kidneyBox = box([...side.l.calyx, ...side.r.calyx, ...side.l.artery.pts, ...side.r.artery.pts], 0.05), back: Vec3 = [0, 0.1, -1];
    const phases: MotionPhase[] = [
      { at: at(0), name: 'Blood in by the renal artery', text: `About a fifth of the cardiac output (${Math.round(RENAL_SHARE * 100)} %, ${fmt(renalMlMin)} mL a minute) enters the kidneys. The renal artery branches down to an afferent arteriole for each glomerulus; an efferent arteriole leaves it and feeds the capillaries round the tubules.`, frame: kidneyBox, from: back },
      { at: at(1), name: 'Filtration at the glomerulus', text: `The glomerular blood pressure (${GBHP} mmHg) against the capsule's (${CHP}) and the plasma proteins' pull (${BCOP}) leaves a net ${NFP} mmHg: ${gfr.mlMin} mL of plasma a minute, ${gfr.lDay} L a day, crosses the filter. The filtrate is plasma without cells or proteins. Open "Glomerulus: a real piece" under the microscope, below.` },
      { at: at(2), name: 'Proximal tubule: most is taken back', text: `About ${Math.round(PCT_SHARE * 100)} % of the water, Na⁺ and K⁺, and almost all the glucose and amino acids, are reabsorbed here, in the cortex (about ${PCT_S} s along it, timed in rats). Open "Nephron" under the microscope, below.` },
      { at: at(3), name: 'Loop of Henle: the gradient', text: `In the medulla the descending limb loses water to the salty interstitium (${MEDULLA_OSM[0]} rising to ${MEDULLA_OSM[1]} mOsmol/kg deep down); the ascending limb pumps salt out but lets no water follow, so the fluid leaves it dilute (${DILUTE_OSM} mOsmol/L). Countercurrent multiplication.` },
      { at: at(4), name: 'Distal tubule: fine adjustment', text: `By the start of the distal convoluted tubule about ${Math.round(BY_DCT_SHARE * 100)} % of the filtered water has been recovered and the fluid is dilute. The early distal tubule (the diluting segment) goes on taking back salt but is almost watertight; the further 10–15 % of the water is taken back after it (late distal tubule, connecting tubule, cortical collecting duct), and only when ADH is present. Aldosterone (from the adrenal cortex, driven by angiotensin II or high K⁺) adds Na⁺ reabsorption and K⁺ secretion here and in the collecting duct.` },
      { at: at(5), name: 'Collecting duct: ADH sets the volume', text: `About ${Math.round(TO_DUCTS_SHARE * 100)} % of the filtrate (${fmt(gfr.lDay * TO_DUCTS_SHARE)} L a day) reaches the collecting ducts. ADH from the posterior pituitary puts aquaporins in their walls, and water leaves for the salty medulla: the urine ends at ${URINE_L_DAY[0]}–${URINE_L_DAY[1]} L a day, ${DILUTE_OSM} to ${URINE_OSM_MAX} mOsmol/L. It drips from the papillae into the calyces.` },
      { at: at(6), name: 'Down the ureter by peristalsis', text: `From the renal pelvis a wave of smooth muscle runs down the ureter at about ${fmt(WAVE_M_S * 100, 1)} cm/s (measured in dogs), ${WAVES_PER_MIN} times a minute (in people), each pushing a bolus; ${fmt(run, 1)} s for these ${fmt(sd.L * 100)} cm.`, frame: box([...side.l.ureterLine, bMid], 0.04), from: [0, 0.1, 1] },
      { at: at(7), name: 'The bladder fills and stretches', text: `Over hours the bladder fills; the guarding reflex keeps it shut (sympathetic ${THORACOLUMBAR} relaxing the detrusor and closing the internal sphincter; the pudendal nerve keeping the external sphincter closed). Stretch signals climb from ${SACRAL}; the first urge comes at about ${URGE_ML} mL.`, frame: box([bMid, sacral, intSph], 0.08) },
      { at: at(8), name: 'The pons switches to voiding', text: `Signals relayed by the periaqueductal grey reach the pontine micturition centre (Barrington's nucleus). When the cortex allows it, the centre switches from storage to voiding and fires down the cord to the sacral segments (${SACRAL}).`, frame: box([bMid, sacral, pmc], 0.06) },
      { at: at(9), name: 'Micturition', text: `Parasympathetic fibres (pelvic splanchnic nerves, acetylcholine on M3 receptors) contract the detrusor; nitric oxide opens the internal sphincter; the pudendal motor neurons fall silent and the external sphincter, skeletal muscle, relaxes. Urine leaves by the urethra: ${fmt(uLen * 100, 1)} cm here (textbook: female about ${URETHRA_CM.f} cm, male about ${URETHRA_CM.m} cm).`, frame: box([bMid, ...uLine], 0.06) },
    ];
    const lifeText = (x: number) => (x >= 3600 ? `${fmt(x / 3600, 1)} h` : x >= 1 ? `${fmt(x, 1)} s` : 'continuous');
    states.push({ key: 'phases', name: 'Blood to urine, phase by phase', motion: {
      kind: 'schematic', seconds, shown, loop: true, uneven: true, span: 'From blood to voiding',
      scale: `Each of the ten phases is shown for ${PH_SHOWN} s whatever its length in life: ${phases.map((p, i) => `${p.name.toLowerCase()} ${i === 0 ? 'about a second (drawn)' : i === 1 || i === 4 || i === 5 ? (i === 1 ? 'continuous' : 'not measured here') : lifeText(life[i])}`).join('; ')}. The blood dots move at their real speed on screen; the nerve signals are drawn far slower than life.`,
      note: `Schematic: one pass from blood to voiding, for the quiz. The flows, pressures and shares are OpenStax's; the times along the nephron are from rats (Hayslett 1967); the ureteral wave is Kondo's (1969); the nerve pathways are Fowler, Griffiths and de Groat's (2008). The nephron is microscopic: here its segments are shown by lighting the whole kidney, gold for the cortex (glomeruli, proximal and distal tubules) and blue for the medulla (loops of Henle and collecting ducts), since both lie under its capsule, and the papillae, the tips of the pyramids (loops of Henle and collecting ducts run down the pyramids to open there; the nine and ten pyramids are each a mesh of their own, too many to light at once). ${shared}`,
      phases, tracks,
    } });
  }
  return states;
}

export const urinary: BodyMotion = {
  key: 'urinary', title: 'Urine: kidneys to bladder',
  study: ['excretory'], organs: [],
  // the pudendal nerve, the cord and the pons (the nervous file), drawn faintly in the Excretory view (study.ts); the pelvic autonomic nerves are the female body's own
  needs: ['Urinary system.g', 'Left renal artery', 'Pudendal nerve', 'Pons'],
  build,
};
