/**
 * Hormones, on the whole body (the Endocrine view): a gland lights as it secretes, its hormone leaves in the blood as dots
 * that ride the atlas's own vessels (the routes of circulation.ts: out by the gland's vein, through the right heart, the
 * lungs and the left heart, out by the aorta and its branches) to the organs it acts on, which light as it arrives; and
 * the signal that closes each loop (negative feedback, or the one positive loop) travels back. Six states:
 *   01 blood glucose after a meal (insulin and glucagon), 02 the stress axis (CRH, ACTH, cortisol; adrenaline),
 *   03 the thyroid axis (TRH, TSH, T4 and T3; iodine), 04 calcium (PTH, calcitriol, calcitonin),
 *   05 water: ADH from the posterior pituitary, 06 oxytocin: labour and let-down (the female body only).
 *
 * What is measured, what is drawn, said in each state:
 *  - the lines are the centre lines of this body's vessels, chained by circulation.ts; from a gland to the nearest of its
 *    veins on those routes, and from the nearest artery to a target, a straight drawn link stands for the small vessels;
 *  - the hormone-level graphs: where a source gives numbers (fasting and peak glucose, time to peak, basal insulin
 *    secretion and the insulin secreted after a meal, the window of the cortisol peak, the normal range of calcium,
 *    the osmotic threshold of ADH) the curve passes through them; its shape between them is drawn (`_DRAWN`), and a
 *    curve with no number behind it is labelled schematic on its axis;
 *  - the dots do not travel at the speed of blood: hormone time courses last minutes to hours, and are shown speeded up
 *    hundreds of times, while a hormone reaches any organ in about one circulation time (about a minute at rest,
 *    circulation.ts); at that speed-up a dot would arrive at once, so each dot is drawn crossing the body in a few seconds
 *    on screen, at one drawn speed, and stands for a stream of hormone secreted over a stretch of the graph.
 * Every state is labelled schematic. The guide is in the README ("Motion of the body: hormones").
 */
import type { Curve, DeformTrack, Motion, MotionPhase, Readout, StreamLane, Track, TraceTrack, Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { measureCirculation, type Loop } from './circulation.ts';
import { dist, lengthOf, middle, nearest, pointsOf, resample, STEP_DRAWN } from './paths.ts';

// ---------------------------------------------------------------- numbers, each with its source
/** Normal blood glucose. measured: "Blood glucose concentration is tightly maintained between 70 mg/dL and 100 mg/dL" (OpenStax A&P 2e, 17.9, figure 17.19 caption; the figure's own text gives 70 to 110; https://openstax.org/books/anatomy-and-physiology-2e/pages/17-9-the-endocrine-pancreas) */
const GLUCOSE_NORMAL = [70, 100] as const;
/** Islet cells of the human islet. measured: "~60% beta cells, ~30% alpha cells, remainder delta cells (<10%)" (Ionescu-Tirgoviste et al. 2015, Sci Rep, PMC4586491, as in micro/islet.ts; Cabrera et al. 2006, PNAS 103:2334, gave 55 % beta, 38 % alpha, 7 % delta). OpenStax 17.9 gives the older rodent-like 75 / 20 / 4 */
const ISLET_PCT = { alpha: 30, beta: 60, delta: 10 };
/** Glucose in healthy people in everyday life, by continuous monitoring. measured: "the mean fasting glucose concentration was about 80 mg/dl"; "The highest postprandial glucose concentrations were observed after breakfast: 132.3 ± 16.7 mg/dl"; "Mean time to peak glucose concentration was between 46 and 50 minutes"; after the fast-absorbed meals "a rapid decline after 2 hours" (Freckmann et al. 2007, J Diabetes Sci Technol 1:695, "Continuous Glucose Profiles in Healthy Subjects under Everyday Life Conditions and after Different Meals"; https://pmc.ncbi.nlm.nih.gov/articles/PMC2769652) */
const GLU_FAST = 80, GLU_PEAK = 132.3, GLU_PEAK_MIN = 48, GLU_FALL_MIN = 120;
/** Insulin secretion of normal subjects, by deconvolution of C-peptide over 24 h with three meals. measured: basal 5.4 ± 0.5 nmol/h; secreted in the 4 h after breakfast 63 ± 5 nmol (lunch 67, dinner 65); "insulin secretion returned to baseline between meals"; basal secretion "50 ± 2.1% of total 24-h insulin production" (Polonsky, Given and Van Cauter 1988, J Clin Invest 81:442, "Twenty-four-hour profiles and pulsatile patterns of insulin secretion in normal and obese subjects"; https://pmc.ncbi.nlm.nih.gov/articles/PMC329589) */
const INS_BASAL = 5.4, INS_MEAL_4H = 63, INS_BASAL_SHARE = 50;
/** The incretin effect. measured: GIP (K cells, upper gut) and GLP-1 (L cells, lower gut) "are responsible for the incretin effect: a two- to three-fold higher insulin secretory response to oral as compared to intravenous glucose administration" (Nauck and Meier 2018, Diabetes Obes Metab 20 Suppl 1:5, abstract; PMID 29364588, as in micro/islet.ts); GLP-1 "is extremely rapidly metabolized and inactivated by the enzyme dipeptidyl peptidase IV even before the hormone has left the gut" (Holst 2007, Physiol Rev 87:1409, abstract; PMID 17928588). The incretins' curve here is drawn: it rises with absorption, its level is not measured */
const INCRETIN_FOLD = 'two to three';
/** The shape of the insulin and glucose curves between the cited points, and the fall of glucagon after a carbohydrate meal. Drawn: the sources give the points, not the curves; glucagon's size is drawn (after a mixed meal rich in protein glucagon can rise instead, which is said in the text) */
const INS_PEAK_MIN_DRAWN = 45, GLUCAGON_LOW_DRAWN = 0.65, GLU_LATE_DIP_DRAWN = 76;
/** The cortisol response to an acute psychological stressor. measured: across 208 laboratory studies "a significant quadratic effect, with a peak 21–40 min from stressor onset"; tasks that were both uncontrollable and social-evaluative still raised cortisol 41–60 min after they ended (0.28 SD), other tasks "returned to baseline levels by 21–40 min poststressor" (Dickerson and Kemeny 2004, Psychol Bull 130:355, "Acute stressors and cortisol responses: a theoretical integration and synthesis of laboratory research"; https://pubmed.ncbi.nlm.nih.gov/15122924/) */
const CORT_PEAK_MIN = [21, 40] as const;
/** Adrenaline. measured: secreted with noradrenaline at "approximately a 4 to 1 ratio" (OpenStax A&P 2e, 17.6; https://openstax.org/books/anatomy-and-physiology-2e/pages/17-6-the-adrenal-glands). Plasma half-life: under 5 min; measured: epinephrine half-time "~3" min (Goldstein et al. 2010, Clin Auton Res 20:331, "Catecholamines 101", table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC3046107/) */
const ADRENALINE_RATIO = 4, ADRENALINE_HALF_MIN = 5;
/** The timing of the stress curves that no source here gives a number for: the stressor lasts 15 min (as a typical laboratory task), adrenaline rises within a minute, ACTH peaks 10 min before cortisol. Drawn */
const STRESSOR_MIN_DRAWN = 15, ACTH_LEAD_MIN_DRAWN = 10, CORT_PEAK_DRAWN = 30;
/** Thyroid hormones. measured: T4's "long half-life (8 days) serves as a reservoir or prohormone for T3"; "Only one fifth of circulating T3 is secreted directly by the thyroid"; "Approximately 0.3% of total serum T3 and 0.03% of total serum T4 are free" (MSD Manual Professional, Overview of Thyroid Function; https://www.msdmanuals.com/professional/endocrine-and-metabolic-disorders/thyroid-disorders/overview-of-thyroid-function). "less than one percent of the circulating T3 and T4 remains unbound" (OpenStax A&P 2e, 17.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/17-4-the-thyroid-gland) */
const T4_HALF_DAYS = 8, T3_SECRETED_SHARE = '1/5', T3_FREE_PCT = 0.3, T4_FREE_PCT = 0.03;
/** TSH half-life in the blood. measured: "The average t½ in euthyroid subjects was 53.9 minutes", 75 to 97 min in mildly hypothyroid patients (Odell et al. 1967, J Clin Invest 46:953, "Estimation of the Secretion Rate of Thyrotropin in Man"; https://pmc.ncbi.nlm.nih.gov/articles/PMC297099/); the 50 to 80 min seen in a search result spans these */
const TSH_HALF_MIN = [50, 80] as const;
/** Hypercalcaemia that the feedback does not end. measured: "The most common causes of hypercalcemia are hyperparathyroidism and cancer"; "some of these tumors secrete a PTH-related peptide that binds to PTH receptors in both bone and kidney", "most commonly with squamous cell carcinoma, renal cell carcinoma, breast cancer"; "In humoral hypercalcemia of malignancy, PTH is often decreased or undetectable", "Suppressed PTH differentiates humoral hypercalcemia of malignancy from primary hyperparathyroidism"; "Osteolytic hypercalcemia can be caused by metastatic solid tumors", multiple myeloma the commonest haematological cause (Merck Manual Professional, Hypercalcemia, opened; https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/electrolyte-disorders/hypercalcemia) */
const HYPERCA_SOURCE = 'Merck Manual Professional, Hypercalcemia';
/** Calcium. measured: "Normal total serum calcium concentration ranges from 8.8 to 10.4 mg/dL (2.20 to 2.60 mmol/L)"; "approximately 99% of body calcium is in bone"; "PTH increases serum calcium within minutes"; "roughly 1000 mg of calcium is ingested each day", "roughly 200 to 400 mg" absorbed (MSD Manual Professional, Overview of Disorders of Calcium Concentration; https://www.msdmanuals.com/professional/endocrine-and-metabolic-disorders/electrolyte-disorders/overview-of-disorders-of-calcium-concentration) */
const CA_NORMAL = [8.8, 10.4] as const, CA_BONE_PCT = 99, CA_INTAKE_MG = 1000, CA_ABSORBED_MG = '200–400';
/** The calcium story's own values: a fall to 8.6 and a rise to 10.6 mg/dL, just outside the range. Drawn examples */
const CA_LOW_DRAWN = 8.6, CA_HIGH_DRAWN = 10.6, CA_REST_DRAWN = 9.5;
/** Iodine. measured: "adequate intake (150 mcg/day)"; "Requirements are higher for pregnant (220 mcg/day) and lactating (290 mcg/day) women" (MSD Manual Professional, Iodine Deficiency; https://www.msdmanuals.com/professional/nutritional-disorders/mineral-deficiency-and-toxicity/iodine-deficiency). "dietary iodine is required for the synthesis of T3 and T4" (OpenStax 17.4) */
const IODINE_UG = 150;
/** ADH (vasopressin). measured: the osmotic threshold at which plasma AVP rises from baseline, 280 (272–284) mOsm/kg in 25 normal adults (Robertson et al. 1973, as tabulated by Armstrong and Johnson 2018, Nutrients 10:1928, table 4; "the mean osmotic threshold values range from 280–288"; normal plasma osmolality "285–295 mOsm/kg"; https://pmc.ncbi.nlm.nih.gov/articles/PMC6315424/). Half-life: measured, 5.6 min for infused AVP by bioassay (Fabian et al. 1969, J Physiol 204:653; https://pmc.ncbi.nlm.nih.gov/articles/PMC1351579/) and "the mean plasma half-life 24.1 min" with labelled AVP (Baumann and Dingman 1976, J Clin Invest 57:1109; https://pmc.ncbi.nlm.nih.gov/articles/PMC436762/) */
const ADH_THRESHOLD = 280, POSM_NORMAL = [285, 295] as const, ADH_HALF_MIN = [6, 24] as const;
/** Urine of a normal person after dehydration. measured: "often > 1.020 specific gravity or > 700 mOsm/kg" (MSD Manual Professional, Central Diabetes Insipidus; https://www.msdmanuals.com/professional/endocrine-and-metabolic-disorders/pituitary-disorders/central-diabetes-insipidus) */
const URINE_CONC = 700;
/** The water story's own values: osmolality drifts from 287 to 296 mOsm/kg over hours without a drink, and comes back after a drink. Drawn */
const POSM_START_DRAWN = 287, POSM_HIGH_DRAWN = 296;
/** Oxytocin. measured: "The median half-life of oxytocin after a single injection of 2 u. was 3·2 min", 4·8 min "when the hormone was infused" (Fabian et al. 1969, J Physiol 204:653, by bioassay; https://pmc.ncbi.nlm.nih.gov/articles/PMC1351579/); breastfeeding causes "an immediate and short lasting (20 minutes) release of oxytocin", pulsatile early after birth, about 5 pulses in 10 minutes (Uvnäs Moberg et al. 2020, PLoS One, "Maternal plasma levels of oxytocin during breastfeeding—A systematic review"; https://pubmed.ncbi.nlm.nih.gov/32756565/) */
const OXY_HALF_MIN = [3.2, 4.8] as const, OXY_PULSES_10MIN = 5;

// ---------------------------------------------------------------- how it is drawn
/** How fast a dot crosses the body on screen, metres a second (the dots are not at the speed of blood: see above). Drawn */
const SCREEN_SPEED_DRAWN = 0.75;
/** The dots' radius, metres, and the least size on screen. Drawn: a hormone molecule is far smaller; each dot stands for a stream of them */
const DOT_DRAWN = 0.007, MARK_DRAWN = 0.014;
/** The most dots of one hormone in one state (each a pulse with a short train). Drawn: enough to see the stream, few enough for a phone */
const PULSES_MAX_DRAWN = 30, TRAIN_DRAWN = 3, TRAIL_SHOWN_DRAWN = 0.09;
/** How strongly a gland or a target is lit at the peak of its curve. Drawn */
const LIT_DRAWN = 0.8, GLOW_DRAWN = 0.5;
/** Where tissues the view does not draw are marked: the thigh muscle this far lateral to the femoral artery, the fat of the belly this far inside the skin. Drawn */
const MUSCLE_LATERAL_DRAWN = 0.045, FAT_DEPTH_DRAWN = 0.015, FEMUR_LATERAL_DRAWN = 0.03;
const N = 160;

// ---------------------------------------------------------------- colours
type RGB = Vec3;
const C = {
  glucose: [1, 1, 1] as RGB, insulin: [0.25, 1, 0.45] as RGB, glucagon: [1, 0.6, 0.15] as RGB, incretin: [1, 0.85, 0.2] as RGB,
  releasing: [1, 0.45, 0.85] as RGB, tropic: [0.3, 0.85, 1] as RGB, cortisol: [1, 0.9, 0.25] as RGB, adrenaline: [1, 0.25, 0.25] as RGB, nerve: [1, 0.62, 0.15] as RGB,
  feedback: [0.72, 0.45, 1] as RGB, thyroid: [0.55, 0.6, 1] as RGB, iodine: [0.85, 0.55, 0.25] as RGB,
  pth: [0.2, 0.95, 0.8] as RGB, calcitonin: [0.4, 0.55, 1] as RGB, calcium: [0.95, 0.95, 0.85] as RGB, calcitriol: [1, 0.75, 0.4] as RGB,
  adh: [0.35, 0.6, 1] as RGB, oxytocin: [1, 0.4, 0.7] as RGB, mark: [0.85, 0.85, 0.85] as RGB,
};
const hex = (c: RGB) => `#${c.map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('')}`;

// ---------------------------------------------------------------- the build
type Leg = Loop['legs'][number];
const VEIN: Leg[] = ['vein'], ARTERY: Leg[] = ['eject', 'artery'];

function build(ctx: BodyCtx): BodyState[] | null {
  const Circ = measureCirculation(ctx);
  if (!Circ) return null;
  const P = pointsOf(ctx, 4000);
  const has = (ref: string) => P(ref).length >= 6;
  const mid = (ref: string) => middle(P(ref));
  const need = ['Hypothalamus', 'Adenohypophysis', 'Neurohypophysis', 'Thyroid gland', 'Suprarenal gland@r', 'Pancreas', 'Liver+', 'Kidney@r'];
  if (!need.every(has)) return null;
  const female = ctx.sex === 'f';
  const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const lowest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] < Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const box = (pts: Vec3[], pad = 0.06): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };

  // ---- places
  const hyp = mid('Hypothalamus'), adeno = mid('Adenohypophysis'), neuro = mid('Neurohypophysis'), thyroid = mid('Thyroid gland');
  const adrR = mid('Suprarenal gland@r'), adrL = has('Suprarenal gland@l') ? mid('Suprarenal gland@l') : adrR;
  const panc = mid('Pancreas'), liver = mid('Liver+'), kidR = mid('Kidney@r'), kidL = has('Kidney@l') ? mid('Kidney@l') : kidR;
  const heart = has('Heart.g') ? mid('Heart.g') : has('Left ventricle') ? mid('Left ventricle') : add(thyroid, [0, -0.2, -0.02]);
  const para = ['Superior parathyroid gland@r', 'Inferior parathyroid gland@r', 'Superior parathyroid gland@l', 'Inferior parathyroid gland@l'].filter(has);
  const paraPt = para.length ? mid(para[0]) : add(thyroid, [0, 0, -0.01]);
  const duo = has('Duodenum') ? mid('Duodenum') : add(panc, [-0.03, -0.02, 0.02]);
  // the thigh, from the leg route: the middle of the right femoral artery; muscle lateral to it, the femur behind and lateral (drawn places)
  const legLoop = Circ.loops.find((l) => l.name === 'Right leg') ?? Circ.loops[Circ.loops.length - 1];
  const fem = legLoop.line.pts.filter((_, k) => legLoop.refs[k] === 'Femoral artery@r');
  const thigh: Vec3 = fem.length ? fem[Math.floor(fem.length / 2)] : legLoop.line.pts[Math.floor(legLoop.line.pts.length * 0.3)];
  const muscle: Vec3 = add(thigh, [-MUSCLE_LATERAL_DRAWN, 0, -0.005]);
  const femur: Vec3 = has('Femur@r') ? nearest(P('Femur@r'), thigh) : add(thigh, [-FEMUR_LATERAL_DRAWN, 0, -0.03]);
  // the fat of the belly: just inside the front of the skin, a hand's breadth below the pancreas (drawn)
  const skin = P('sys:integumentary');
  const belly: Vec3 = (() => {
    const y = panc[1] - 0.1; let best: Vec3 | null = null;
    for (let i = 0; i < skin.length; i += 3) if (Math.abs(skin[i + 1] - y) < 0.01 && Math.abs(skin[i] - panc[0] - 0.04) < 0.03 && (!best || skin[i + 2] > best[2])) best = [skin[i], skin[i + 1], skin[i + 2]];
    return best ? add(best, [0, 0, -FAT_DEPTH_DRAWN]) : add(panc, [0.04, -0.1, 0.1]);
  })();
  const cordAt = (y: number): Vec3 => { const Q = P('Spinal cord.g'); return Q.length >= 6 ? nearest(Q, [hyp[0], y, adrR[2] - 0.06]) : [hyp[0], y, adrR[2] - 0.06]; };
  const medulla = has('Medulla oblongata+') ? mid('Medulla oblongata+') : add(hyp, [0, -0.05, -0.03]);

  // ---- the paths a hormone takes: gland, its vein on the circulation routes, the heart and lungs, the artery nearest the target, the target
  /** the point of the routes nearest X among points of the given legs (and, if given, on these vessels) */
  const nearestOn = (X: Vec3, legs: Leg[], refs?: string[]) => {
    let best = Infinity, li = 0, k = 0;
    Circ.loops.forEach((l, i) => l.line.pts.forEach((p, j) => {
      if (!legs.includes(l.legs[j]) || (refs && !refs.includes(l.refs[j] ?? ''))) return;
      const d = dist(p, X); if (d < best) { best = d; li = i; k = j; }
    }));
    return Number.isFinite(best) ? { l: Circ.loops[li], k } : null;
  };
  const hop = (a: Vec3, b: Vec3) => resample([a, b], STEP_DRAWN);
  const PORTAL = ['Hepatic portal vein', 'Superior mesenteric vein'];
  /** gland → blood → target. `portal`: the gland drains to the portal vein (pancreas, gut), so the liver is passed first; `toLiver`: stop at the liver */
  const blood = (from: Vec3, to: Vec3, o: { portal?: boolean; toLiver?: boolean } = {}): Vec3[] => {
    const v = nearestOn(from, VEIN, o.portal ? PORTAL : undefined) ?? nearestOn(from, VEIN);
    if (!v) return hop(from, to);
    const out: Vec3[] = [...hop(from, v.l.line.pts[v.k])];
    if (o.toLiver) {
      let e = v.k; while (e < v.l.legs.length - 1 && v.l.legs[e] !== 'liver') e++;
      out.push(...v.l.line.pts.slice(v.k, e + 1), ...hop(v.l.line.pts[e], to).slice(1));
      return out;
    }
    out.push(...v.l.line.pts.slice(v.k));
    const a = nearestOn(to, ARTERY);
    if (!a) return [...out, ...hop(out[out.length - 1], to)];
    out.push(...a.l.line.pts.slice(0, a.k + 1), ...hop(a.l.line.pts[a.k], to).slice(1));
    return out;
  };
  /** a drawn line through landmarks (a nerve, the pituitary stalk, the portal vessels) */
  const drawn = (...q: Vec3[]) => resample(q, STEP_DRAWN);
  const stalkTop: Vec3 = [hyp[0], hyp[1] - 0.004, hyp[2]];
  const portalLine = drawn(stalkTop, [(hyp[0] + adeno[0]) / 2, (hyp[1] + adeno[1]) / 2, Math.max(hyp[2], adeno[2]) + 0.002], adeno);
  const stalkLine = drawn(stalkTop, [(hyp[0] + neuro[0]) / 2, (hyp[1] + neuro[1]) / 2, (hyp[2] + neuro[2]) / 2], neuro);

  // ---- one state
  interface Emit { name: string; colour: RGB; lanes: Vec3[][]; level: Curve; n?: number; mark?: boolean }
  interface Lit { ref: string; colour: RGB; level: Curve }
  const litOk = (l: Lit) => has(l.ref);
  const state = (o: {
    key: string; name: string; seconds: number; shown: number; uneven?: boolean; span: string; scale: string; note: string;
    emits: Emit[]; lit: Lit[]; marks: { at: Vec3; name: string }[]; traces: TraceTrack[]; items: Readout[]; readNote: string; phases: MotionPhase[];
  }): BodyState => {
    const tracks: Track[] = [];
    for (const e of o.emits) {
      const lanes: StreamLane[] = [];
      const cum = [0]; for (let k = 1; k < e.level.length; k++) cum.push(cum[k - 1] + Math.max(0, (e.level[k] + e.level[k - 1]) / 2));
      const total = cum[cum.length - 1];
      const usable = e.lanes.filter((l) => l.length >= 2);
      if (!usable.length || total <= 0) continue;
      // (as many dots for a brief burst as for a long rise: their spacing in time follows the curve)
      const n = e.n ?? PULSES_MAX_DRAWN;
      const byLane: [number, number][][] = usable.map(() => []);
      for (let i = 0; i < n; i++) {
        // the moment the i-th dot leaves: where the cumulative secretion passes (i + ½)/n of its total
        const want = ((i + 0.5) / n) * total; let k = 1; while (k < cum.length - 1 && cum[k] < want) k++;
        const t0 = (k - 1 + (want - cum[k - 1]) / Math.max(1e-9, cum[k] - cum[k - 1])) / (e.level.length - 1);
        const li = i % usable.length, share = lengthOf(usable[li]) / SCREEN_SPEED_DRAWN / o.shown;
        const a = Math.min(t0, Math.max(0, 0.999 - share)), b = Math.min(0.999, a + share);
        if (b > a) byLane[li].push([a, b]);
      }
      usable.forEach((pts, li) => {
        if (!byLane[li].length) return;
        const times = [0]; for (let k = 1; k < pts.length; k++) times.push(times[k - 1] + Math.max(1e-6, dist(pts[k], pts[k - 1])));
        lanes.push({ points: pts, times, pulses: byLane[li], train: TRAIN_DRAWN, trail: TRAIL_SHOWN_DRAWN / o.shown });
      });
      if (lanes.length) tracks.push({ kind: 'stream', name: e.name, colors: [e.colour], radius: DOT_DRAWN, minPx: 7, lanes, brightness: 1.4 });
    }
    // where tissues not drawn in this view are: a still mark, the whole time
    if (o.marks.length) tracks.push({ kind: 'stream', name: `Marked, not drawn here: ${o.marks.map((m) => m.name).join(', ')}`, colors: [C.mark], radius: MARK_DRAWN, minPx: 9,
      lanes: o.marks.map((m) => ({ points: [m.at, add(m.at, [0, 1e-4, 0])], times: [0, 1], pulses: [[0, 0.9999]] as [number, number][], train: 1, trail: 0 })) });
    for (const l of o.lit.filter(litOk)) tracks.push({ kind: 'deform', part: l.ref, mode: 'colour', origin: [0, 0, 0], glow: GLOW_DRAWN,
      colors: l.level.map((v) => [l.colour[0], l.colour[1], l.colour[2], LIT_DRAWN * Math.min(1, Math.max(0, v))] as [number, number, number, number]) } as DeformTrack);
    tracks.push(...o.traces);
    tracks.push({ kind: 'readout', items: o.items, note: o.readNote });
    const motion: Motion = { kind: 'schematic', seconds: o.seconds, shown: o.shown, uneven: o.uneven, loop: true, span: o.span, scale: o.scale, note: o.note, phases: o.phases, tracks };
    return { key: o.key, name: o.name, motion };
  };
  /** a curve over a window of life (minutes): t ↔ minutes */
  const win = (m0: number, m1: number) => ({ t: (m: number) => (m - m0) / (m1 - m0), m: (t: number) => m0 + t * (m1 - m0), curve: (f: (m: number) => number) => Array.from({ length: N }, (_, k) => f(m0 + (k / (N - 1)) * (m1 - m0))) });
  /** a smooth curve through (minute, value) points */
  const path = (pts: [number, number][]) => { const xs = pts.map((p) => p[0]); return (m: number) => { if (m <= xs[0]) return pts[0][1]; if (m >= xs[xs.length - 1]) return pts[pts.length - 1][1]; let k = 0; while (m > xs[k + 1]) k++; const u = (m - xs[k]) / (xs[k + 1] - xs[k]), e = u * u * (3 - 2 * u); return pts[k][1] + (pts[k + 1][1] - pts[k][1]) * e; }; };
  const norm = (c: Curve, lo = Math.min(...c), hi = Math.max(...c)) => c.map((v) => (v - lo) / Math.max(1e-9, hi - lo));
  const delay = (c: Curve, by: number) => c.map((_, k) => c[Math.max(0, k - Math.round(by * (c.length - 1)))]);
  const graph = (title: string, y: TraceTrack['y'], x: TraceTrack['x'], series: TraceTrack['series'], marks?: TraceTrack['marks'], times?: TraceTrack['times']): TraceTrack =>
    ({ kind: 'trace', title, x, y, series, marks, times, drawn: true, height: 96 });
  const shared = 'The vessels are this body\'s own (Z-Anatomy), followed along their centre lines as for the blood round the body; from a gland to its nearest vein on those routes, and from the nearest artery to a target, a drawn straight link stands for the small vessels. The dots do not move at the speed of blood: a hormone reaches any organ in about one circulation time (about a minute at rest), far too fast to see at this speed-up, so each dot is drawn crossing the body in a few seconds, at one drawn speed, and stands for hormone secreted over a stretch of the graph. Lit glands and targets follow the graph; the colour is drawn, not a measurement.';
  const states: BodyState[] = [];
  const fromFront: Vec3 = [0, 0.08, 1], fromSide: Vec3 = [0.9, 0.1, 0.5];
  const headBox = box([hyp, adeno, neuro], 0.05), neckBox = box([thyroid, paraPt, hyp], 0.06), abdBox = box([panc, liver, adrR, adrL, kidR], 0.08), trunkBox = box([hyp, panc, liver, adrR, thigh], 0.06);

  // ================================================================ 01 blood glucose after a meal
  {
    const W = win(-30, 180), shown = 42;
    const glu = path([[-30, GLU_FAST], [0, GLU_FAST], [GLU_PEAK_MIN, GLU_PEAK], [GLU_FALL_MIN, 92], [150, 82], [170, GLU_LATE_DIP_DRAWN], [180, GLU_LATE_DIP_DRAWN + 1]]);
    // insulin secretion: basal plus a drawn bump, scaled so that 0 to 240 min secretes the measured 63 nmol
    const bump = path([[-30, 0], [0, 0], [15, 0.55], [INS_PEAK_MIN_DRAWN, 1], [90, 0.55], [150, 0.12], [200, 0], [240, 0]]);
    let area = 0; for (let m = 0; m < 240; m += 0.5) area += (bump(m) * 0.5) / 60;
    const kIns = (INS_MEAL_4H - INS_BASAL * 4) / area;
    const ins = (m: number) => INS_BASAL + kIns * bump(m);
    const gcg = path([[-30, 1], [0, 1], [30, GLUCAGON_LOW_DRAWN], [100, GLUCAGON_LOW_DRAWN + 0.05], [150, 0.92], [175, 1.15], [180, 1.15]]);
    const absorb = path([[-30, 0], [5, 0], [25, 1], [70, 0.8], [130, 0.15], [160, 0]]);
    const incretin = path([[-30, 0], [3, 0], [15, 1], [60, 0.75], [120, 0.25], [160, 0]]);
    const gluC = W.curve(glu), insC = W.curve(ins), gcgC = W.curve(gcg);
    const insN = norm(insC, INS_BASAL * 0.6), gcgN = W.curve((m) => Math.max(0, gcg(m) - 0.85) / 0.3);
    const peakIns = Math.max(...insC);
    states.push(state({
      key: 'glucose', name: 'Blood glucose after a meal', seconds: 210 * 60, shown,
      span: 'Half an hour fasting, then three hours after a carbohydrate meal',
      scale: `The dots are drawn crossing the body in a few seconds; in life a hormone reaches its targets within about a minute.`,
      note: `Schematic. Glucose follows healthy people's measured fasting level (about ${GLU_FAST} mg/dL), peak (${GLU_PEAK} mg/dL after breakfast) and time to peak (46–50 min) (Freckmann et al. 2007); insulin secretion starts at the measured basal rate (${INS_BASAL} nmol/h) and secretes the measured ${INS_MEAL_4H} nmol in the 4 h after a meal (Polonsky et al. 1988); the shapes between those numbers, glucagon's fall and the incretins' (GIP and GLP-1) curve are drawn; the incretin effect, ${INCRETIN_FOLD} times the insulin by mouth as by vein, is Nauck and Meier 2018. Skeletal muscle and fat are not drawn in this view: their places (the thigh, the belly) are marked. ${shared}`,
      emits: [
        { name: 'Glucose absorbed from the gut', colour: C.glucose, level: W.curve(absorb), n: 24, lanes: [blood(duo, panc, { portal: true }), blood(duo, muscle, { portal: true }), blood(duo, liver, { portal: true, toLiver: true })] },
        { name: 'GIP and GLP-1 (gut K and L cells): the incretins', colour: C.incretin, level: W.curve(incretin), n: 10, lanes: [blood(duo, panc, { portal: true })] },
        { name: 'Insulin (beta cells)', colour: C.insulin, level: insN, lanes: [blood(panc, liver, { portal: true, toLiver: true }), blood(panc, muscle, { portal: true }), blood(panc, belly, { portal: true })] },
        { name: 'Glucagon (alpha cells)', colour: C.glucagon, level: gcgN, n: 12, lanes: [blood(panc, liver, { portal: true, toLiver: true })] },
      ],
      lit: [{ ref: 'Pancreas', colour: C.insulin, level: insN }, { ref: 'Liver+', colour: C.insulin, level: delay(insN, 0.03) }],
      marks: [{ at: muscle, name: 'thigh muscle' }, { at: belly, name: 'belly fat' }],
      traces: [
        graph('Blood glucose', { label: 'glucose', unit: 'mg/dL', min: 60, max: 150 }, { label: 'minutes from the first bite', unit: 'min', min: -30, max: 180 }, [{ name: 'Glucose (CGM means, shape drawn)', color: '#e8e8e8', values: gluC }],
          [{ y: GLUCOSE_NORMAL[0], label: `${GLUCOSE_NORMAL[0]}` }, { y: GLUCOSE_NORMAL[1], label: `${GLUCOSE_NORMAL[1]} (normal range, OpenStax)` }], [{ x: 0, label: 'meal' }, { x: GLU_PEAK_MIN, label: 'peak' }]),
        graph('Hormones from the islets', { label: 'insulin secretion', unit: 'nmol/h', min: 0, max: Math.ceil(peakIns / 5) * 5 + 5 }, { label: 'minutes from the first bite', unit: 'min', min: -30, max: 180 },
          [{ name: 'Insulin secretion', color: hex(C.insulin), values: insC }], [{ y: INS_BASAL, label: 'basal' }]),
        { ...graph('Glucagon (schematic)', { label: 'relative to fasting (drawn)', unit: '×', min: 0.5, max: 1.25 }, { label: 'minutes from the first bite', unit: 'min', min: -30, max: 180 },
          [{ name: 'Glucagon', color: hex(C.glucagon), values: gcgC }], [{ y: 1, label: 'fasting' }]), height: 64 },
      ],
      items: [
        { label: 'Minutes from the meal', unit: 'min', values: W.curve((m) => m), digits: 0 },
        { label: 'Glucose', unit: 'mg/dL', values: gluC, digits: 0 },
        { label: 'Insulin secretion', unit: 'nmol/h', values: insC, digits: 1 },
        { label: 'Glucagon vs fasting (drawn)', unit: '×', values: gcgC, digits: 2 },
        { label: 'Islet cells: β · α · δ', unit: '%', text: `${ISLET_PCT.beta} · ${ISLET_PCT.alpha} · ${ISLET_PCT.delta}` },
        { label: 'Insulin, 4 h after a meal', unit: 'nmol', text: String(INS_MEAL_4H) },
        { label: 'Basal share of daily insulin', unit: '%', text: String(INS_BASAL_SHARE) },
      ],
      readNote: `Glucose: Freckmann 2007 (continuous monitors in healthy people: fasting about ${GLU_FAST}, peak ${GLU_PEAK} mg/dL at 46–50 min); normal range ${GLUCOSE_NORMAL[0]}–${GLUCOSE_NORMAL[1]} mg/dL: OpenStax 17.9. Insulin: Polonsky 1988 (basal ${INS_BASAL} nmol/h; ${INS_MEAL_4H} nmol in 4 h after breakfast; basal secretion is half the day's insulin). The curves between these points and the glucagon line are drawn.`,
      phases: [
        { at: 0, name: 'Fasting: glucagon holds glucose up', text: `Before the meal glucose sits near ${GLU_FAST} mg/dL. Alpha cells (about ${ISLET_PCT.alpha} % of an islet) release glucagon, which reaches the liver first by the portal vein and makes it break down glycogen (glycogenolysis) and make new glucose from amino acids (gluconeogenesis). Beta cells keep up a low basal insulin secretion.`, frame: abdBox, from: fromFront },
        { at: W.t(5), name: 'Glucose absorbed into the portal vein', text: 'Glucose absorbed in the small intestine enters the superior mesenteric and hepatic portal veins and passes the liver before reaching the rest of the body (white dots). Rising glucose reaches the islets in their arterial blood.' },
        { at: W.t(9), name: 'The gut warns the islets: incretins', text: `As the meal is absorbed, K cells of the duodenum and jejunum release GIP and L cells further down release GLP-1 (yellow dots, their curve drawn). At the beta cells they act through Gs and cAMP to amplify insulin release, but only while glucose is high: glucose by mouth releases ${INCRETIN_FOLD} times the insulin of the same glucose given into a vein (the incretin effect; Nauck and Meier 2018). GLP-1 also holds back glucagon, slows the stomach and curbs appetite; DPP-4 inactivates it extremely rapidly, much of it before it has left the gut (Holst 2007), so drugs use GLP-1 agonists that resist DPP-4 (semaglutide) or DPP-4 inhibitors (sitagliptin).`, frame: abdBox },
        { at: W.t(15), name: 'Beta cells release insulin', text: `Glucose enters beta cells (about ${ISLET_PCT.beta} % of an islet) by facilitated diffusion (GLUT1 and GLUT3 in human beta cells; GLUT2 in rodents and in the liver) and is burned: ATP rises, ATP-sensitive K⁺ channels close, the cell depolarises, Ca²⁺ enters and insulin granules are released by exocytosis. Insulin leaves by the portal vein, so the liver sees the highest level. Rising glucose also suppresses glucagon. Open "Pancreatic islet" under the microscope to see the cells.`, frame: abdBox },
        { at: W.t(GLU_PEAK_MIN - 10), name: 'Insulin acts: liver, muscle, fat', text: `Insulin lets skeletal muscle and fat take up glucose (GLUT4 moved to the membrane), tells the liver to store it as glycogen and to stop releasing it, and tells fat to store triglyceride. Glucose peaks about ${GLU_PEAK_MIN} min after the meal (about ${Math.round(GLU_PEAK)} mg/dL in healthy people) while insulin secretion is near its peak.`, frame: trunkBox },
        { at: W.t(GLU_FALL_MIN - 20), name: 'Negative feedback: glucose falls, insulin falls', text: 'As glucose falls back towards the fasting range, beta cells release less insulin: the stimulus switches off its own response. This is negative feedback.' },
        { at: W.t(155), name: 'Back to fasting: glucagon rises again', text: `About two to three hours after the meal glucose has returned near fasting, insulin is back at its basal rate (${INS_BASAL} nmol/h), and glucagon rises again to keep glucose from falling too far. Type 1 diabetes: no beta cells, no insulin; type 2: tissues resist insulin.` },
      ],
    }));
  }

  // ================================================================ 02 the stress axis
  {
    const W = win(-5, 90), shown = 48;
    const adr = path([[-5, 0], [0, 0], [1.5, 1], [STRESSOR_MIN_DRAWN, 0.85], [STRESSOR_MIN_DRAWN + ADRENALINE_HALF_MIN, 0.3], [STRESSOR_MIN_DRAWN + 15, 0.02], [90, 0]]);
    const crh = path([[-5, 0], [0, 0], [3, 1], [STRESSOR_MIN_DRAWN, 0.8], [CORT_PEAK_DRAWN, 0.2], [45, 0.05], [90, 0]]);
    const acth = path([[-5, 0], [0, 0], [CORT_PEAK_DRAWN - ACTH_LEAD_MIN_DRAWN, 1], [CORT_PEAK_DRAWN + 5, 0.35], [50, 0.08], [90, 0]]);
    const cort = path([[-5, 0], [3, 0], [CORT_PEAK_DRAWN, 1], [55, 0.45], [80, 0.1], [90, 0.05]]);
    const fb = path([[-5, 0], [CORT_PEAK_DRAWN - 8, 0], [CORT_PEAK_DRAWN + 5, 1], [60, 0.4], [80, 0]]);
    const cordY = (adrR[1] + adrL[1]) / 2 + 0.02;
    const nerve = (to: Vec3) => drawn(hyp, medulla, cordAt(medulla[1] - 0.05), cordAt(cordY), to);
    const adrC = W.curve(adr), crhC = W.curve(crh), acthC = W.curve(acth), cortC = W.curve(cort);
    states.push(state({
      key: 'stress', name: 'Stress: the HPA axis and adrenaline', seconds: 95 * 60, shown,
      span: 'An acute stressor of about 15 minutes (drawn), and the hour and a half after it began',
      scale: 'Adrenaline answers in seconds by a nerve; cortisol by three hormones in a row over minutes to an hour.',
      note: `Schematic. The peak of cortisol is placed inside the window found across laboratory studies (${CORT_PEAK_MIN[0]}–${CORT_PEAK_MIN[1]} min after the stressor began: Dickerson and Kemeny 2004); everything else on the graph (the size of each curve, the stressor's length, when CRH and ACTH peak, adrenaline's fall, drawn from its half-life of under ${ADRENALINE_HALF_MIN} min) is drawn, on a scale where each hormone's own peak is 1. The hypophyseal portal vessels, the pituitary stalk and the sympathetic nerve to the adrenal medulla are drawn lines through landmarks; the atlas has no meshes for them. ${shared}`,
      emits: [
        { name: 'Sympathetic nerve signal', colour: C.nerve, level: W.curve((m) => (m > 0 && m < STRESSOR_MIN_DRAWN ? 1 : 0)), n: 8, lanes: [nerve(adrR), nerve(adrL)] },
        { name: 'Adrenaline (adrenal medulla)', colour: C.adrenaline, level: adrC, n: 22, lanes: [blood(adrR, heart), blood(adrL, liver), blood(adrR, muscle)] },
        { name: 'CRH (hypothalamus, portal vessels)', colour: C.releasing, level: crhC, n: 12, lanes: [portalLine] },
        { name: 'ACTH (anterior pituitary)', colour: C.tropic, level: acthC, n: 20, lanes: [blood(adeno, adrR), blood(adeno, adrL)] },
        { name: 'Cortisol (adrenal cortex)', colour: C.cortisol, level: cortC, n: 22, lanes: [blood(adrR, liver), blood(adrL, muscle), blood(adrR, belly)] },
        { name: 'Negative feedback: cortisol at the brain', colour: C.feedback, level: W.curve(fb), n: 12, lanes: [blood(adrR, hyp), blood(adrL, adeno)] },
      ],
      lit: [
        { ref: 'Hypothalamus', colour: C.releasing, level: crhC }, { ref: 'Adenohypophysis', colour: C.tropic, level: acthC },
        { ref: 'Suprarenal gland@r', colour: C.cortisol, level: W.curve((m) => Math.max(adr(m), cort(m))) }, { ref: 'Suprarenal gland@l', colour: C.cortisol, level: W.curve((m) => Math.max(adr(m), cort(m))) },
        { ref: 'Heart.g', colour: C.adrenaline, level: delay(adrC, 0.02) }, { ref: 'Liver+', colour: C.cortisol, level: delay(cortC, 0.03) },
      ],
      marks: [{ at: muscle, name: 'thigh muscle' }, { at: belly, name: 'belly fat' }],
      traces: [graph('Stress hormones (each to its own peak)', { label: 'share of its peak (schematic)', unit: '', min: 0, max: 1.1 }, { label: 'minutes from the start of the stressor', unit: 'min', min: -5, max: 90 },
        [{ name: 'Adrenaline', color: hex(C.adrenaline), values: adrC }, { name: 'CRH', color: hex(C.releasing), values: crhC }, { name: 'ACTH', color: hex(C.tropic), values: acthC }, { name: 'Cortisol', color: hex(C.cortisol), values: cortC }],
        undefined, [{ x: 0, label: 'stressor' }, { x: CORT_PEAK_MIN[0], label: '21' }, { x: CORT_PEAK_MIN[1], label: '40 min: cortisol peak window' }])],
      items: [
        { label: 'Minutes from the stressor', unit: 'min', values: W.curve((m) => m), digits: 0 },
        { label: 'Cortisol peak (measured window)', unit: 'min', text: `${CORT_PEAK_MIN[0]}–${CORT_PEAK_MIN[1]}` },
        { label: 'Adrenaline : noradrenaline', unit: '', text: `${ADRENALINE_RATIO} : 1` },
        { label: 'Adrenaline half-life', unit: 'min', text: `< ${ADRENALINE_HALF_MIN}` },
      ],
      readNote: `Cortisol peak window: Dickerson and Kemeny 2004 (208 studies). Adrenaline 4 : 1 with noradrenaline: OpenStax 17.6; half-life under ${ADRENALINE_HALF_MIN} min (about 3: Goldstein et al. 2010). The curves are drawn.`,
      phases: [
        { at: 0, name: 'A stressor: the hypothalamus responds', text: 'A threat is perceived. The hypothalamus starts two responses at once: a fast one by nerves (sympathetic) and a slow one by hormones (the hypothalamic–pituitary–adrenal axis).', frame: trunkBox, from: fromFront },
        { at: W.t(0.5), name: 'Fast: nerve to the adrenal medulla, adrenaline', text: `Sympathetic preganglionic fibres run from the cord straight to the adrenal medulla (orange), whose chromaffin cells act as postganglionic neurons: they release adrenaline and noradrenaline (about ${ADRENALINE_RATIO} : 1) into the blood within seconds. Adrenaline raises heart rate and contractility, opens the airways, and breaks down glycogen: in the liver to glucose for the blood, in muscle to fuel the muscle itself (muscle has no glucose 6-phosphatase, so it cannot release glucose): fight or flight.` },
        { at: W.t(3), name: 'CRH down the portal vessels', text: 'Neurosecretory cells of the paraventricular nucleus release corticotropin-releasing hormone (CRH) into the hypophyseal portal capillaries, which carry it straight to the anterior pituitary without passing the rest of the circulation (pink).', frame: headBox, from: fromSide },
        { at: W.t(8), name: 'ACTH to the adrenal cortex', text: 'Corticotroph cells of the anterior pituitary answer with ACTH (blue), a peptide carried in the blood to both adrenal glands. There it drives the zona fasciculata of the cortex to make cortisol from cholesterol.', frame: trunkBox },
        { at: W.t(CORT_PEAK_MIN[0] - 4), name: 'Cortisol acts', text: `Cortisol (yellow), a steroid, peaks about ${CORT_PEAK_MIN[0]}–${CORT_PEAK_MIN[1]} min after the stressor began. It raises blood glucose (gluconeogenesis in the liver, from amino acids released by muscle and glycerol from fat), and suppresses inflammation and the immune response.` },
        { at: W.t(CORT_PEAK_DRAWN + 3), name: 'Negative feedback ends it', text: 'Cortisol returning to the brain (violet) inhibits CRH release by the hypothalamus and ACTH release by the anterior pituitary, so the axis switches itself off and cortisol falls back. Adrenaline, with a half-life of minutes, is already gone once the nerve stops firing. Long-term stress keeps cortisol high (Cushing-like effects); steroid drugs suppress the axis by this same feedback.', frame: box([hyp, adeno, adrR], 0.08) },
      ],
    }));
  }

  // ================================================================ 03 the thyroid axis
  {
    const W = win(0, 100), shown = 45;
    const t4 = path([[0, 0.75], [15, 0.55], [45, 0.6], [75, 0.85], [100, 0.78]]);
    const trh = path([[0, 0.3], [12, 0.9], [40, 0.85], [65, 0.3], [100, 0.25]]);
    const tsh = path([[0, 0.3], [20, 0.95], [50, 0.8], [75, 0.3], [100, 0.3]]);
    const iod = path([[0, 1], [25, 0.5], [100, 0.4]]);
    const t4C = W.curve(t4), trhC = W.curve(trh), tshC = W.curve(tsh), relC = norm(W.curve((m) => Math.max(0, tsh(m - 12) - 0.25)));   // (release follows TSH, a little later: drawn)
    const fbC = W.curve((m) => (m > 55 ? Math.max(0, (t4(m) - 0.65) / 0.2) : 0));
    states.push(state({
      key: 'thyroid', name: 'Thyroid axis', seconds: 14 * 86400, shown, uneven: true,
      span: 'The thyroid loop, drawn over a few weeks',
      scale: `Schematic: the time axis is not to scale. TSH has a half-life of about ${TSH_HALF_MIN[0]}–${TSH_HALF_MIN[1]} min in the blood, T4 of about ${T4_HALF_DAYS} days, so a change in T4 takes days to weeks to settle.`,
      note: `Schematic: the order of events and the feedback are textbook (OpenStax 17.4); every curve and the time axis are drawn. The free fractions and T4's half-life are from the MSD Manual. ${shared}`,
      emits: [
        { name: `Iodide from the gut (about ${IODINE_UG} µg a day)`, colour: C.iodine, level: W.curve(iod), n: 10, lanes: [blood(duo, thyroid, { portal: true })] },
        { name: 'TRH (hypothalamus, portal vessels)', colour: C.releasing, level: trhC, n: 12, lanes: [portalLine] },
        { name: 'TSH (anterior pituitary)', colour: C.tropic, level: tshC, n: 16, lanes: [blood(adeno, thyroid)] },
        { name: 'T4 and T3 (thyroid follicles)', colour: C.thyroid, level: relC, n: 26, lanes: [blood(thyroid, liver), blood(thyroid, heart), blood(thyroid, muscle)] },
        { name: 'Negative feedback: T4 and T3 at the brain', colour: C.feedback, level: fbC, n: 12, lanes: [blood(thyroid, adeno), blood(thyroid, hyp)] },
      ],
      lit: [{ ref: 'Hypothalamus', colour: C.releasing, level: trhC }, { ref: 'Adenohypophysis', colour: C.tropic, level: tshC }, { ref: 'Thyroid gland', colour: C.thyroid, level: relC }, { ref: 'Heart.g', colour: C.thyroid, level: delay(relC, 0.04) }, { ref: 'Liver+', colour: C.thyroid, level: delay(relC, 0.04) }],
      marks: [{ at: muscle, name: 'thigh muscle' }],
      traces: [graph('The thyroid loop', { label: 'level (schematic)', unit: '', min: 0, max: 1.1 }, { label: 'time (drawn, not to scale)', unit: '', min: 0, max: 100 },
        [{ name: 'TRH', color: hex(C.releasing), values: trhC }, { name: 'TSH', color: hex(C.tropic), values: tshC }, { name: 'T4 (free)', color: hex(C.thyroid), values: t4C }])],
      items: [
        { label: 'T4 half-life', unit: 'days', text: String(T4_HALF_DAYS) },
        { label: 'TSH half-life', unit: 'min', text: `${TSH_HALF_MIN[0]}–${TSH_HALF_MIN[1]}` },
        { label: 'Free in plasma: T3 · T4', unit: '%', text: `${T3_FREE_PCT} · ${T4_FREE_PCT}` },
        { label: 'T3 secreted by the thyroid', unit: 'of T3', text: T3_SECRETED_SHARE },
        { label: 'Iodine needed (adults)', unit: 'µg/day', text: String(IODINE_UG) },
      ],
      readNote: `T4 half-life ${T4_HALF_DAYS} days, ${T3_SECRETED_SHARE} of T3 secreted directly (the rest made from T4 in the tissues), free T3 ${T3_FREE_PCT} % and T4 ${T4_FREE_PCT} %: MSD Manual. TSH half-life: Odell et al. 1967 (53.9 min in euthyroid adults); iodine intake: MSD Manual. The curves are drawn.`,
      phases: [
        { at: 0, name: 'Iodide is trapped', text: 'Iodide absorbed from the gut (amber) reaches the thyroid, whose follicular cells pump it in (Na⁺/I⁻ symporter). In the colloid it is oxidised and joined to tyrosines of thyroglobulin: two iodinated tyrosines make T4 (four iodines), or T3 (three). Without iodine no T3 or T4 is made, TSH stays high and the gland swells (a goitre).', frame: neckBox, from: fromFront },
        { at: W.t(8), name: 'T4 falls: TRH from the hypothalamus', text: 'Low T3 and T4 in the blood are sensed by the hypothalamus, which releases thyrotropin-releasing hormone (TRH) into the portal vessels to the anterior pituitary (pink).', frame: headBox, from: fromSide },
        { at: W.t(18), name: 'TSH to the thyroid', text: 'Thyrotrophs of the anterior pituitary release TSH (blue), which reaches the thyroid in the blood and drives every step: iodide uptake, hormone synthesis, and the taking back of colloid and release of T4 and T3.', frame: neckBox },
        { at: W.t(38), name: 'T4 and T3 act on almost every cell', text: `The thyroid releases mostly T4; only ${T3_SECRETED_SHARE} of the T3 in the blood comes from it, the rest is made from T4 in the tissues (liver, kidney, muscle). Over 99 % travels bound to proteins. Inside cells T3 binds nuclear receptors and changes gene expression: more Na⁺/K⁺-ATPase and mitochondria, higher basal metabolic rate and heat, faster heart (more β-receptors), growth and brain development.`, frame: trunkBox, from: fromFront },
        { at: W.t(58), name: 'Negative feedback on TSH and TRH', text: 'Rising T3 and T4 inhibit TSH release by the pituitary and TRH release by the hypothalamus (violet), so the loop settles. In primary hypothyroidism TSH is high (no feedback); in Graves disease antibodies stimulate the TSH receptor and TSH is suppressed.', frame: box([hyp, thyroid], 0.07), from: fromSide },
      ],
    }));
  }

  // ================================================================ 04 calcium
  {
    const W = win(0, 100), shown = 45;
    const ca = path([[0, CA_REST_DRAWN], [18, CA_LOW_DRAWN], [30, 8.9], [45, CA_REST_DRAWN], [60, 9.6], [70, CA_HIGH_DRAWN], [85, 9.9], [100, CA_REST_DRAWN]]);
    const pth = path([[0, 0.25], [15, 1], [32, 0.8], [45, 0.3], [60, 0.15], [100, 0.25]]);
    const ctn = path([[0, 0.1], [62, 0.1], [72, 1], [88, 0.4], [100, 0.1]]);
    const ctr = path([[0, 0.1], [22, 0.1], [35, 0.9], [55, 0.5], [70, 0.15], [100, 0.1]]);
    const caC = W.curve(ca), pthC = W.curve(pth), ctnC = W.curve(ctn), ctrC = W.curve(ctr);
    const lowCa = W.curve((m) => (m > 5 && m < 25 ? 1 : 0)), highFb = W.curve((m) => (m > 38 && m < 50 ? 1 : 0));
    states.push(state({
      key: 'calcium', name: 'Calcium: PTH and calcitonin', seconds: 24 * 3600, shown, uneven: true,
      span: 'Calcium falling and then rising, drawn over about a day',
      scale: 'Schematic: the time axis is not to scale. PTH raises blood calcium within minutes; calcitriol acts on the gut over hours to days.',
      note: `Schematic: the normal range (${CA_NORMAL[0]}–${CA_NORMAL[1]} mg/dL) is the MSD Manual's; the fall to ${CA_LOW_DRAWN} and the rise to ${CA_HIGH_DRAWN} are drawn examples, and so are the hormone curves and the time axis. Bone is not drawn in this view: the femur's place in the thigh is marked. The actions are OpenStax 17.4 and 17.5. ${shared}`,
      emits: [
        { name: 'Low calcium sensed', colour: C.feedback, level: lowCa, n: 4, lanes: [drawn(add(paraPt, [0, 0.01, 0.01]), paraPt)] },
        { name: 'PTH (parathyroid glands)', colour: C.pth, level: pthC, n: 24, lanes: [blood(paraPt, femur), blood(paraPt, kidR), blood(paraPt, kidL)] },
        { name: 'Calcitriol (active vitamin D, kidney)', colour: C.calcitriol, level: ctrC, n: 12, lanes: [blood(kidR, duo), blood(kidL, duo)] },
        { name: 'Calcium into the blood', colour: C.calcium, level: W.curve((m) => (m < 45 ? pth(m) : m > 55 && m < 72 ? 1 : 0)), n: 16, lanes: [blood(femur, paraPt), blood(duo, thyroid, { portal: true })] },
        { name: 'Calcium sensed: PTH stops (negative feedback)', colour: C.feedback, level: highFb, n: 4, lanes: [blood(femur, paraPt)] },
        { name: 'Calcitonin (thyroid C cells)', colour: C.calcitonin, level: ctnC, n: 14, lanes: [blood(thyroid, femur), blood(thyroid, kidR)] },
      ],
      lit: [...para.map((ref) => ({ ref, colour: C.pth, level: pthC })), { ref: 'Kidney@r', colour: C.calcitriol, level: W.curve((m) => Math.max(pth(m), ctr(m)) * 0.8) }, { ref: 'Kidney@l', colour: C.calcitriol, level: W.curve((m) => Math.max(pth(m), ctr(m)) * 0.8) }, { ref: 'Thyroid gland', colour: C.calcitonin, level: ctnC }, { ref: 'Duodenum', colour: C.calcitriol, level: delay(ctrC, 0.05) }],
      marks: [{ at: femur, name: 'femur (bone)' }],
      traces: [
        graph('Blood calcium', { label: 'total serum calcium', unit: 'mg/dL', min: 8, max: 11 }, { label: 'time (drawn, not to scale)', unit: '', min: 0, max: 100 }, [{ name: 'Calcium (example, drawn)', color: '#f0efe0', values: caC }],
          [{ y: CA_NORMAL[0], label: `${CA_NORMAL[0]}` }, { y: CA_NORMAL[1], label: `${CA_NORMAL[1]} (normal range)` }]),
        graph('Hormones', { label: 'level (schematic)', unit: '', min: 0, max: 1.1 }, { label: 'time (drawn)', unit: '', min: 0, max: 100 },
          [{ name: 'PTH', color: hex(C.pth), values: pthC }, { name: 'Calcitriol', color: hex(C.calcitriol), values: ctrC }, { name: 'Calcitonin', color: hex(C.calcitonin), values: ctnC }]),
      ],
      items: [
        { label: 'Calcium', unit: 'mg/dL', values: caC, digits: 1 },
        { label: 'Normal range', unit: 'mg/dL', text: `${CA_NORMAL[0]}–${CA_NORMAL[1]}` },
        { label: 'Body calcium in bone', unit: '%', text: String(CA_BONE_PCT) },
        { label: 'Eaten · absorbed a day', unit: 'mg', text: `${CA_INTAKE_MG} · ${CA_ABSORBED_MG}` },
      ],
      readNote: 'Normal range, the share in bone, intake and absorption: MSD Manual. The example\'s calcium and the hormone curves are drawn.',
      phases: [
        { at: 0, name: 'Calcium falls: parathyroids sense it', text: `Blood calcium drops below its normal range (${CA_NORMAL[0]}–${CA_NORMAL[1]} mg/dL). Chief cells of the four parathyroid glands, behind the thyroid, sense it through a calcium-sensing receptor and release parathyroid hormone (PTH, teal).`, frame: neckBox, from: [0.3, 0.1, -1] },
        { at: W.t(10), name: 'PTH: bone and kidney', text: `PTH reaches bone, where it stimulates osteoclasts (through osteoblasts) to resorb matrix and release calcium (${CA_BONE_PCT} % of body calcium is in bone), and inhibits deposition by osteoblasts. In the kidney it increases calcium reabsorption in the distal tubule, increases phosphate excretion, and switches on 1α-hydroxylase.`, frame: box([kidR, kidL, femur, paraPt], 0.06), from: fromFront },
        { at: W.t(24), name: 'Calcitriol: the gut absorbs more', text: 'The kidney makes calcitriol (1,25-dihydroxyvitamin D, a steroid hormone, amber), which raises calcium absorption in the small intestine (duodenum). Calcium returns to the blood from bone, kidney and gut.' },
        { at: W.t(40), name: 'Negative feedback: PTH falls', text: 'As calcium returns to normal, the parathyroids sense it and stop releasing PTH (violet).', frame: neckBox },
        { at: W.t(58), name: 'Calcium rises: calcitonin', text: `Calcium rises above its range (${CA_HIGH_DRAWN} mg/dL here). Parafollicular (C) cells of the thyroid release calcitonin (blue), which inhibits osteoclasts and reduces calcium absorption in the gut and reabsorption in the kidney, so calcium falls back. In adults calcitonin plays a minor part; PTH is the main regulator.`, frame: box([thyroid, femur, kidR], 0.06) },
        { at: W.t(86), name: 'When calcium stays high: PTH or a look-alike', text: `Not drawn: here the feedback works and calcium comes back. The commonest causes of a calcium that stays high are two (${HYPERCA_SOURCE}). Primary hyperparathyroidism: a parathyroid gland (most often a benign adenoma) keeps making PTH although calcium is high, so PTH is high or inappropriately normal. Cancer: some tumours (most often squamous cell carcinomas, renal cell carcinoma and breast cancer) secrete PTH-related peptide (PTHrP), which acts on the same receptors in bone and kidney; the parathyroids sense the high calcium and stop, so PTH itself is low or undetectable, which is how the two are told apart. Cancer in bone (metastases, multiple myeloma) also dissolves it directly.`, frame: neckBox },
      ],
    }));
  }

  // ================================================================ 05 water: ADH
  {
    const W = win(0, 360), shown = 45;
    const posm = path([[0, POSM_START_DRAWN], [200, POSM_HIGH_DRAWN], [215, POSM_HIGH_DRAWN], [260, 289], [300, 286], [360, POSM_START_DRAWN]]);
    const adhLevel = (m: number) => Math.max(0.05, Math.min(1, (posm(m) - ADH_THRESHOLD) / (POSM_HIGH_DRAWN - ADH_THRESHOLD)));
    const posmC = W.curve(posm), adhC = W.curve((m) => adhLevel(m) ** 1.6);
    const drinkAt = 210;
    states.push(state({
      key: 'adh', name: 'Water: ADH', seconds: 360 * 60, shown,
      span: 'A morning without a drink, then a large glass of water',
      scale: `ADH has a half-life of ${ADH_HALF_MIN[0]}–${ADH_HALF_MIN[1]} min in the blood, so it follows osmolality closely.`,
      note: `Schematic: the osmotic threshold of ADH (${ADH_THRESHOLD} mOsm/kg) and the normal range of plasma osmolality (${POSM_NORMAL[0]}–${POSM_NORMAL[1]}) are from Armstrong and Johnson 2018; the osmolality of this example and the ADH curve are drawn. The axons of the supraoptic and paraventricular nuclei down the pituitary stalk are a drawn line through landmarks. ${female ? '' : 'Oxytocin, the other hormone of the posterior pituitary, is a state of the female body: switch to Female. '}${shared}`,
      emits: [
        { name: 'ADH down the stalk (neurosecretion)', colour: C.nerve, level: adhC, n: 18, lanes: [stalkLine] },
        { name: 'ADH (vasopressin) in the blood', colour: C.adh, level: delay(adhC, 0.01), n: 24, lanes: [blood(neuro, kidR), blood(neuro, kidL)] },
        { name: 'Water drunk', colour: C.glucose, level: W.curve((m) => (m > drinkAt && m < drinkAt + 40 ? 1 : 0)), n: 10, lanes: [blood(duo, hyp, { portal: true }), blood(duo, kidR, { portal: true })] },
      ],
      lit: [{ ref: 'Hypothalamus', colour: C.adh, level: adhC }, { ref: 'Neurohypophysis', colour: C.adh, level: adhC }, { ref: 'Kidney@r', colour: C.adh, level: delay(adhC, 0.03) }, { ref: 'Kidney@l', colour: C.adh, level: delay(adhC, 0.03) }],
      marks: [],
      traces: [
        graph('Plasma osmolality', { label: 'osmolality', unit: 'mOsm/kg', min: 276, max: 300 }, { label: 'minutes', unit: 'min', min: 0, max: 360 }, [{ name: 'Osmolality (example, drawn)', color: '#d8d8d8', values: posmC }],
          [{ y: ADH_THRESHOLD, label: 'ADH threshold' }, { y: POSM_NORMAL[0], label: `${POSM_NORMAL[0]}` }, { y: POSM_NORMAL[1], label: `${POSM_NORMAL[1]} (normal range)` }], [{ x: drinkAt, label: 'drink' }]),
        graph('ADH', { label: 'level (schematic)', unit: '', min: 0, max: 1.1 }, { label: 'minutes', unit: 'min', min: 0, max: 360 }, [{ name: 'ADH', color: hex(C.adh), values: adhC }]),
      ],
      items: [
        { label: 'Osmolality', unit: 'mOsm/kg', values: posmC, digits: 0 },
        { label: 'ADH threshold (normal adults)', unit: 'mOsm/kg', text: `${ADH_THRESHOLD} (272–284)` },
        { label: 'Normal osmolality', unit: 'mOsm/kg', text: `${POSM_NORMAL[0]}–${POSM_NORMAL[1]}` },
        { label: 'ADH half-life', unit: 'min', text: `${ADH_HALF_MIN[0]}–${ADH_HALF_MIN[1]}` },
      ],
      readNote: `Threshold (Robertson 1973) and normal range: Armstrong and Johnson 2018, table 4. Half-life: Fabian et al. 1969 (bioassay) to Baumann and Dingman 1976 (labelled AVP). The example's curves are drawn.`,
      phases: [
        { at: 0, name: 'Water lost: osmolality creeps up', text: 'Without a drink, water is lost in breath, sweat and urine; the blood\'s solutes become more concentrated. Osmoreceptors in the hypothalamus shrink as water leaves them, and fire faster.', frame: headBox, from: fromSide },
        { at: W.t(40), name: 'Neurosecretion down the stalk', text: 'ADH is made in the cell bodies of the supraoptic (and paraventricular) nuclei of the hypothalamus, carried down their axons through the pituitary stalk (orange), and stored in the posterior pituitary. When these neurons fire, action potentials release it from the axon terminals into the blood. The posterior pituitary makes no hormone of its own.' },
        { at: W.t(80), name: 'ADH at the collecting ducts', text: `ADH (blue) binds V2 receptors on the principal cells of the collecting ducts; cAMP moves aquaporin-2 channels into their luminal membrane, so water leaves the urine for the hypertonic medulla. Less urine, more concentrated (above ${URINE_CONC} mOsm/kg after going without water). Thirst rises with it. High doses also constrict arterioles (V1), hence the name vasopressin.`, frame: abdBox, from: fromFront },
        { at: W.t(drinkAt), name: 'A drink: negative feedback', text: 'Water absorbed from the gut dilutes the blood; osmolality falls back below the threshold, the osmoreceptors slow, ADH release stops, and with a half-life of minutes ADH falls. Aquaporins are taken back in, and a large volume of dilute urine follows. Alcohol inhibits ADH; diabetes insipidus is a lack of ADH (central) or of response to it (nephrogenic).' },
      ],
    }));
  }

  // ================================================================ 06 oxytocin (female)
  if (female && has('Uterus')) {
    const W = win(0, 100), shown = 48;
    const uterus = mid('Uterus'), cervix = has('Cervix of uterus') ? mid('Cervix of uterus') : lowest(P('Uterus'));
    const breast: Vec3 = has('Mammary gland@r') ? mid('Mammary gland@r') : add(heart, [-0.08, 0.03, 0.1]);
    // labour: contractions and oxytocin escalating together (positive feedback) until birth at 62; let-down from 75
    const BIRTH = 62, SUCK = 75;
    const wave = (m: number) => (m < BIRTH ? (0.25 + 0.75 * (m / BIRTH)) * (0.5 + 0.5 * Math.cos(((m % 12) / 12) * 2 * Math.PI) ** 2) : 0);
    const oxyLab = (m: number) => (m < BIRTH ? 0.2 + 0.8 * (m / BIRTH) ** 1.5 : m < BIRTH + 6 ? 0.9 * (1 - (m - BIRTH) / 6) : 0);
    const oxySuck = (m: number) => (m >= SUCK ? 0.55 * Math.max(0, Math.sin(((m - SUCK) / 5) * Math.PI)) : 0);
    const oxyC = W.curve((m) => oxyLab(m) + oxySuck(m)), contrC = W.curve(wave);
    const up = (from: Vec3) => drawn(from, cordAt(from[1] + 0.05), cordAt(medulla[1] - 0.05), medulla, hyp);
    states.push(state({
      key: 'oxytocin', name: 'Oxytocin: labour and let-down', seconds: 12 * 3600, shown, uneven: true,
      span: 'The last hours of labour, the birth, and a first feed (drawn)',
      scale: `Schematic: the time axis is not to scale (labour lasts hours). Oxytocin has a half-life of ${OXY_HALF_MIN[0]}–${OXY_HALF_MIN[1]} min in the blood, so each burst is brief.`,
      note: `Schematic: positive feedback in labour and the milk ejection reflex as the textbook gives them (OpenStax 17.3); the curves and the time axis are drawn. Early in breastfeeding oxytocin comes in pulses, about ${OXY_PULSES_10MIN} in 10 min (Uvnäs Moberg et al. 2020, a systematic review). The nerves from the cervix and the nipple are drawn lines through the cord and brainstem; the breast is marked. ${shared}`,
      emits: [
        { name: 'Stretch of the cervix (sensory nerve)', colour: C.tropic, level: W.curve((m) => (m < BIRTH ? wave(m) : 0)), n: 12, lanes: [up(cervix)] },
        { name: 'Suckling (sensory nerve)', colour: C.tropic, level: W.curve((m) => (m >= SUCK ? 1 : 0)), n: 5, lanes: [up(breast)] },
        { name: 'Oxytocin down the stalk (neurosecretion)', colour: C.nerve, level: oxyC, n: 16, lanes: [stalkLine] },
        { name: 'Oxytocin in the blood', colour: C.oxytocin, level: delay(oxyC, 0.01), n: 26, lanes: [blood(neuro, uterus), blood(neuro, breast)] },
      ],
      lit: [{ ref: 'Hypothalamus', colour: C.oxytocin, level: oxyC }, { ref: 'Neurohypophysis', colour: C.oxytocin, level: oxyC }, { ref: 'Uterus', colour: C.oxytocin, level: contrC }],
      marks: [{ at: breast, name: 'breast' }],
      traces: [graph('Oxytocin and contractions', { label: 'level (schematic)', unit: '', min: 0, max: 1.1 }, { label: 'time (drawn, not to scale)', unit: '', min: 0, max: 100 },
        [{ name: 'Oxytocin', color: hex(C.oxytocin), values: oxyC }, { name: 'Uterine contraction', color: '#e0a080', values: contrC }], undefined, [{ x: BIRTH, label: 'birth' }, { x: SUCK, label: 'feed' }])],
      items: [
        { label: 'Oxytocin half-life', unit: 'min', text: `${OXY_HALF_MIN[0]}–${OXY_HALF_MIN[1]}` },
        { label: 'Pulses in breastfeeding', unit: 'per 10 min', text: `≈ ${OXY_PULSES_10MIN}` },
        { label: 'Kind of loop', unit: '', text: 'Positive feedback' },
      ],
      readNote: 'Half-life: Fabian et al. 1969 (bioassay). Pulses: Uvnäs Moberg et al. 2020. The curves are drawn.',
      phases: [
        { at: 0, name: 'The baby presses on the cervix', text: 'Late in labour the baby\'s head stretches the cervix. Stretch receptors send signals up the cord and brainstem to the paraventricular and supraoptic nuclei of the hypothalamus (blue).', frame: box([uterus, hyp], 0.08), from: fromFront },
        { at: W.t(6), name: 'Oxytocin released from the posterior pituitary', text: 'Their axons carry oxytocin down the stalk and release it into the blood from the posterior pituitary (pink dots), like ADH.' },
        { at: W.t(14), name: 'Stronger contractions: positive feedback', text: 'Oxytocin binds receptors on the smooth muscle of the uterus (myometrium), whose numbers rise late in pregnancy, and makes it contract harder. Harder contractions push the baby on, stretch the cervix more and release still more oxytocin: positive feedback, the loop amplifies itself instead of switching off.', frame: box([uterus, cervix], 0.08) },
        { at: W.t(BIRTH), name: 'Birth ends the loop', text: 'Once the baby is born the cervix is no longer stretched, the signal stops and the loop ends. A positive feedback loop needs an outside event to end it. Synthetic oxytocin is given to induce or speed labour.' },
        { at: W.t(SUCK), name: 'Suckling: milk let-down', text: 'Suckling stimulates the nipple; the signal reaches the hypothalamus and oxytocin is released in bursts. It contracts the myoepithelial cells around the alveoli of the breast, ejecting milk (let-down). Making milk is prolactin\'s work, from the anterior pituitary.', frame: box([breast, hyp], 0.08), from: fromFront },
      ],
    }));
  }
  return states;
}

export const endocrine: BodyMotion = {
  key: 'endocrine', title: 'Hormones',
  study: ['endocrine'], organs: [],
  // the glands, the targets this view draws, and the vessels the hormones ride (the circulation routes); the reproductive
  // organs too, so that the female body's uterus, loaded with them, is counted and the oxytocin state is built once it has come
  needs: ['Endocrine glands.g', 'Hypothalamus', 'Pancreas', 'Liver+', 'Kidney', 'Heart.g', 'Abdominal aorta', 'Femoral artery', 'sys:reproductive'],
  build,
};
