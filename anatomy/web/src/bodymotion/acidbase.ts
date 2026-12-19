/**
 * Acid–base balance and the control of breathing, on the whole body (the organ "Acid–base and the control of
 * breathing", and the Respiratory view's quiz topic). Six states, every one of them one breath long and in real time:
 *   01 The bicarbonate buffer      CO₂ + H₂O ⇌ H₂CO₃ ⇌ H⁺ + HCO₃⁻, carbonic anhydrase in the red cell, the chloride
 *                                  shift and the Haldane effect, with blood followed from a tissue to the lung.
 *   02 The control of breathing    the preBötzinger complex and the medullary groups, the phrenic nerve to the
 *                                  diaphragm, central chemoreceptors (CSF H⁺) and peripheral ones (carotid bodies by
 *                                  CN IX, aortic bodies by CN X), and the Hering–Breuer reflex up the vagus.
 *   03 Respiratory acidosis        hypoventilation: PaCO₂ up, pH down, and the kidney's answer over days.
 *   04 Respiratory alkalosis       hyperventilation: PaCO₂ down, pH up.
 *   05 Metabolic acidosis          ketoacidosis, with Kussmaul breathing as the respiratory compensation.
 *   06 Metabolic alkalosis         vomiting, with a slight hypoventilation as the compensation.
 *
 * COMPUTED where it can be, DRAWN where it cannot, said in each state:
 *  - the pH of every state is computed live by Henderson–Hasselbalch from the bicarbonate and PaCO₂ shown, not typed in;
 *  - PaCO₂ itself is computed from the state's own breathing: the alveolar ventilation equation
 *    PACO₂ = 713 mmHg × V̇CO₂ ÷ V̇A, with the body's CO₂ output fixed by the resting values of breathing.ts (a rate of
 *    15 a minute, a tidal volume of 0.5 L, a dead space of 0.15 L and an alveolar PCO₂ of 40 mmHg), so that the normal
 *    breath in this file gives exactly the 40 mmHg the rest of the app shows. The rate of each state is the drawn
 *    choice; its depth is then computed from the PaCO₂ the disorder is defined by;
 *  - the bicarbonate of each state comes from a published compensation rule (Winter's formula; the acute and chronic
 *    rise of bicarbonate per 10 mmHg of PaCO₂; the expected PaCO₂ of metabolic alkalosis), each cited below;
 *  - the air itself is the same stream as the breathing motion's (airflow.ts, airflowTrack), driven by this state's own
 *    volume curve, which is breathing.ts's quiet-breath shape at this state's rate and depth;
 *  - the carotid and aortic bodies, the central chemoreceptors, the preBötzinger complex, the phrenic nerve and the
 *    red cell are not in the atlas: each is a drawn mark or a drawn line, and says so.
 * Sources opened for this file:
 *   OpenStax Anatomy and Physiology 2e 22.3, 22.5, 26.4 and 26.5 (CC BY, cited for facts only);
 *   Hopkins, Sanvictores and Sharma, Physiology, Acid Base Balance, StatPearls (NBK507807);
 *   Castro, Zubair and Gattinoni, Arterial Blood Gas Analysis, StatPearls (NBK536919);
 *   Patel, Sharma and Gallo de Moraes, Respiratory Acidosis, StatPearls (NBK482430);
 *   Brinkman, Sharma and Hopkins, Respiratory Alkalosis, StatPearls (NBK482117);
 *   Burger, Schaller and Arul, Metabolic Acidosis, StatPearls (NBK482146);
 *   Brinkman, Sharma and Gillion, Physiology, Metabolic Alkalosis, StatPearls (NBK482291);
 *   Chourpiliadis, Bhardwaj and Smith, Physiology, Respiratory Rate, StatPearls (NBK537306);
 *   Brinkman, Toro and Sharma, Physiology, Respiratory Drive, StatPearls (NBK482414);
 *   Ghimire, Dhamoon and Newcomer, Ketoacidosis, StatPearls (NBK534848);
 *   Lizzo, Goyal and Kaur, Adult Diabetic Ketoacidosis, StatPearls (NBK560723).
 */
import { sample, type Curve, type DeformTrack, type Motion, type MotionPhase, type Readout, type StreamLane, type Track, type TraceTrack, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { AIR, airflowNote, airflowTrack, measureAirway, type Airway } from './airflow.ts';
import { DEAD_SPACE, FRC, GAS, I_TO_E, RATE, RECOIL_TAU_DRAWN, TV } from './breathing.ts';
import { dist, junction, lengthOf, middle, nearest, pointsOf, resample, route, STEP_DRAWN, type Step } from './paths.ts';

// ---------------------------------------------------------------- the buffer and the numbers of a blood gas
/** The bicarbonate buffer. measured: "CO 2 + H 2 O CA ↔ H 2 CO 3 ↔ H + + HCO 3−"; "A large fraction—about 70 percent—of the carbon dioxide molecules that diffuse into the blood" is carried as bicarbonate, "About 20 percent of carbon dioxide is bound by hemoglobin" as carbaminohaemoglobin, and "a small fraction—about 7 to 10 percent" stays dissolved; "This phenomenon is referred to as the chloride shift" (OpenStax A&P 2e, 22.5; https://openstax.org/books/anatomy-and-physiology-2e/pages/22-5-transport-of-gases). "Bicarbonate ions and carbonic acid are present in the blood in a 20:1 ratio if the blood pH is within the normal range"; "In red blood cells, carbonic anhydrase forces the dissociation of the acid" (OpenStax A&P 2e, 26.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/26-4-acid-base-balance) */
const CO2_CARRIED = { bicarbonate: 70, carbamino: 20, dissolved: '7–10' }, BUFFER_RATIO = 20;
/** Where carbonic anhydrase is. measured: "Carbonic anhydrase is in red blood cells, renal tubules, gastric mucosa, and pancreatic cells" (Hopkins, Sanvictores and Sharma, Physiology, Acid Base Balance, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK507807/) */
const CA_WHERE = 'red blood cells, the renal tubules, the gastric mucosa and the pancreas';
/** Henderson–Hasselbalch for the bicarbonate buffer: pH = 6.1 + log₁₀([HCO₃⁻] ÷ (0.03 × PaCO₂)), bicarbonate in mmol/L and PaCO₂ in mmHg. measured: "pH=6.1+log10([HCO3−]/(0.0307×PCO2))" (Wikipedia, Henderson–Hasselbalch equation, citing the standard form; https://en.wikipedia.org/wiki/Henderson%E2%80%93Hasselbalch_equation). The rounded 0.03 is the textbook constant and is used here, because with the normal 24 mmol/L and 40 mmHg it gives exactly the normal pH of 7.40 (0.0307 gives 7.39) */
const PK = 6.1, CO2_SOLUBILITY = 0.03;
const phOf = (hco3: number, paco2: number) => PK + Math.log10(hco3 / (CO2_SOLUBILITY * paco2));
/** A normal arterial blood gas. measured: "pH = 7.35 to 7.45 pCO2 = 35 to 45 mmHg pO2 = 75 to 100 mmHg HCO3- = 22 to 26 mEq/L" (Hopkins, Sanvictores and Sharma, StatPearls NBK507807; the same ranges in Castro, Zubair and Gattinoni, Arterial Blood Gas Analysis, StatPearls, https://www.ncbi.nlm.nih.gov/books/NBK536919/). "the pH of the human body ranges between 7.35 and 7.45, with the average at 7.40"; "A pH below 7.35 is an acidemia, and a pH above 7.45 is an alkalemia" (NBK507807). OpenStax 26.5 gives arterial pCO2 35–48 mmHg in men and 32–45 in women */
const PH_NORMAL: [number, number] = [7.35, 7.45], PACO2_NORMAL: [number, number] = [35, 45], HCO3_NORMAL: [number, number] = [22, 26];
/** The values the normal breath is worked out at: the middle of the bicarbonate range, and the alveolar PCO₂ the rest of the app uses (breathing.ts and airflow.ts: OpenStax 22.4, table 22.3) */
const HCO3_REST = 24, PACO2_REST = GAS.alveolarCO2;
/** How fast each buffer works. measured: "It takes only seconds for the chemical buffers in the blood to make adjustments to pH"; "The respiratory tract can adjust the blood pH upward in minutes by exhaling CO2"; the kidney's answer "takes hours to days to have an effect" (OpenStax A&P 2e, 26.4). "When the respiratory system compensates for metabolic pH disturbances, the effect occurs in minutes to hours. The metabolic compensation from the renal system takes longer to occur: days rather than minutes or hours" (NBK507807) */
const SPEED = { chemical: 'seconds', respiratory: 'minutes to hours', renal: 'days' };
/** Dry gas pressure in the alveoli, mmHg: the atmosphere less saturated water vapour at body temperature (760 − 47; the 47 mmHg is airflow.ts's own alvH2O, from OpenStax 22.4 table 22.2). Used in the alveolar ventilation equation below */
const DRY_MMHG = 760 - AIR.alvH2O;
/** Alveolar ventilation at rest, L/min: breathing.ts's own tidal volume, dead space and rate ((0.5 − 0.15) × 15) */
const VA_REST = (TV - DEAD_SPACE) * RATE;
/** The body's CO₂ output, L/min at body temperature and pressure: computed so that the resting alveolar ventilation above gives the alveolar PCO₂ of 40 mmHg, by PACO₂ = 713 × V̇CO₂ ÷ V̇A (the alveolar ventilation equation, which is the definition of the alveolar fraction of a gas: FACO₂ = V̇CO₂ ÷ V̇A, and PACO₂ = FACO₂ × (760 − 47)). It comes to 0.29 L/min, which is 243 mL/min at standard conditions: about a fifth above the usual resting figure of 200 mL/min (oxygen uptake about 250 mL/min at a respiratory quotient of 0.8), because the drawn rate of 15 and tidal volume of 0.5 L give an alveolar ventilation of 5.25 L/min against the textbook's 4.2 */
const VCO2 = (PACO2_REST * VA_REST) / DRY_MMHG;
/** PaCO₂ (mmHg) for an alveolar ventilation (L/min), and the ventilation needed for a PaCO₂: the same equation both ways. Arterial and alveolar PCO₂ are taken as equal, as they nearly are in health (the small difference is the dead space effect, which is not modelled) */
const paco2Of = (va: number) => (DRY_MMHG * VCO2) / Math.max(0.2, va);
const vaFor = (paco2: number) => (DRY_MMHG * VCO2) / paco2;

// ---------------------------------------------------------------- the four disorders, and how far each is compensated
/** Respiratory acidosis. measured: "In cases of acute respiratory acidosis, HCO3- will have increased by one mEq/L for every ten mmHg increase in PCO2 over a few minutes. In cases of chronic respiratory acidosis, HCO3- will have increased by four mEq/L for every ten mmHg increase in PCO2 over a time course of days"; "In chronic respiratory acidosis, renal compensation occurs gradually over the course of days"; "Central chemoreceptors in the medulla are sensitive to changes in the pH level" (Patel, Sharma and Gallo de Moraes, Respiratory Acidosis, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK482430/) */
const RESP_ACID_ACUTE = 1, RESP_ACID_CHRONIC = 4;
/** Respiratory alkalosis. measured: "Excess HCO3 levels are buffered ... through the renal decrease of H secretion and increasing HCO3 secretion; however, this metabolic process occurs over the course of days whereas respiratory disease can adjust CO2 levels in minutes to hours. Therefore, acute respiratory alkalosis is associated with a nearly normal (slightly reduced) bicarbonate since there has not been sufficient time to lower the HCO3 levels and chronic respiratory alkalosis is associated with low to normal HCO3 levels"; its causes include "anxiety-hyperventilation, pain, fear, stress", hypoxia and pulmonary disease (Brinkman, Sharma and Hopkins, Respiratory Alkalosis, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK482117/). The chapter gives no number for the fall, so the acute and chronic bicarbonates here are drawn: the acute one barely moved (−1 per 10 mmHg), the chronic one below the normal range (−4 per 10 mmHg); both inside the usual rules of thumb, HCO₃⁻ falling 1–2 mEq/L per 10 mmHg acutely and 4–5 chronically (MSD Manual Professional, table Primary Changes and Compensations in Simple Acid-Base Disorders) */
const RESP_ALK_ACUTE_DRAWN = 23, RESP_ALK_CHRONIC_DRAWN = 20;
/** Metabolic acidosis: how much the lungs blow off. measured: "Winter's formula: Expected CO2 = (Bicarbonate x 1.5) + 8 +/- 2. If the patient's pCO2 is within the predicted range, then there is no additional respiratory disturbance"; "Hyperventilation may also be present as a compensatory respiratory alkalosis" (Burger, Schaller and Arul, Metabolic Acidosis, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK482146/) */
const winters = (hco3: number) => hco3 * 1.5 + 8;
/** The example of metabolic acidosis: diabetic ketoacidosis. measured: "Commonly accepted criteria for DKA include blood glucose levels greater than 250 mg/dL, an arterial pH of less than 7.3, a serum bicarbonate level of less than 15 mEq/L, and the presence of ketonemia or ketonuria" (Lizzo, Goyal and Kaur, Adult Diabetic Ketoacidosis, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK560723/). A bicarbonate of 12 mEq/L is the drawn example, inside that criterion. "They may exhibit rapid, deep respirations as a compensatory mechanism, known as Kussmaul breathing" (Ghimire, Dhamoon and Newcomer, Ketoacidosis, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK534848/) */
const DKA_PH = 7.3, DKA_HCO3 = 18, DKA_GLUCOSE = 250, MET_ACID_HCO3_DRAWN = 12;
/** Metabolic alkalosis. measured: "Expected pCO2 = 0.7 (HCO3) + 20 mmHg +/- 5"; "the large volume loss of gastric secretions will correlate with a loss of hydrogen chloride, an acidic substance, leading to a relative increase in bicarbonate in the blood"; "Respiratory compensation for metabolic alkalosis is not as adept as its compensation for acidosis" (OpenStax 26.5); chloride-responsive alkalosis has a urine chloride below 10 mEq/L (Brinkman, Sharma and Gillion, Physiology, Metabolic Alkalosis, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK482291/) */
const expectedPaco2Alk = (hco3: number) => 0.7 * hco3 + 20;
/** The example of metabolic alkalosis: a bicarbonate of 36 mEq/L after prolonged vomiting. Drawn (the source gives the mechanism and the expected PaCO₂, not a patient) */
const MET_ALK_HCO3_DRAWN = 36;
/** The breathing rate of each state, breaths a minute. Drawn: the depth is then computed from the PaCO₂ each disorder is defined by (rate × (depth − dead space) = the alveolar ventilation that equation needs). Respiratory acidosis is drawn as a slow breath, respiratory alkalosis as the fast shallow breathing of hyperventilation, Kussmaul breathing as somewhat faster and deeper (StatPearls: "rapid, deep respirations"), metabolic alkalosis as a little slower than normal */
const RATE_DRAWN = { respacid: 10, respalk: 24, metacid: 18, metalk: 12 };

// ---------------------------------------------------------------- the control of breathing
/** The rhythm and the centres. measured: "This group of neurons, named the pre-Botzinger complex, generates and modifies the basic respiratory rhythm and eventually relays it to respiratory motor neurons"; "Cells in the pre-Botzinger complex are intrinsically chemosensitive to hypoxia"; "The Hering-Breuer reflex prevents excessive distension of lung parenchyma; lung overinflation stimulates parenchymal stretch receptors via the vagus nerve, inhibits the respiratory center, and also prevents the apneustic center in the pons from sending activating impulses"; "The primary peripheral chemoreceptor, carotid bodies, is at the bifurcation of a common carotid artery"; CO₂ "can easily permeate the blood-brain barrier and change the concentration of hydrogen anions in the cerebrospinal fluid" (Chourpiliadis, Bhardwaj and Smith, Physiology, Respiratory Rate, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK537306/) */
const PREBOTZ = 'preBötzinger complex';
/** Which receptor reports where, and how much. measured: "Peripheral chemoreceptors include the carotid and aortic bodies. The carotid bodies are located at the bifurcation of the common carotid arteries and send information to the respiratory center via cranial nerve IX, the glossopharyngeal nerve. The aortic bodies are situated within the aortic arch and send information to the brain via cranial nerve X, the vagus nerve"; "The carotid bodies comprise approximately 15% of the total driving force of respiration"; "In healthy individuals, the respiratory center is more sensitive to rising carbon dioxide sensed by central chemoreceptors than decreasing oxygen levels"; "Central chemoreceptors in the ventral surface of the medulla and the retrotrapezoid nucleus hold most of the remaining control"; the preBötzinger neurons "possess neurokinin 1 (NK1) receptors" (Brinkman, Toro and Sharma, Physiology, Respiratory Drive, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK482414/) */
const CAROTID_SHARE = 15;
/** When oxygen itself starts to drive breathing. measured: "If blood oxygen levels become quite low—about 60 mm Hg or less—then peripheral chemoreceptors stimulate" breathing; the dorsal respiratory group "receives input from sensors such as lung stretch receptors and peripheral chemoreceptors" and "communicates with the VRG to modify respiratory rhythm"; the pontine groups are the apneustic and pneumotaxic centres (OpenStax A&P 2e, 22.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/22-3-the-process-of-breathing) */
const HYPOXIC_DRIVE_MMHG = 60;
/** The segments the phrenic nerve comes from. measured: "C3 to C5", as breathing.ts says in its own caption (standard anatomy; not in OpenStax 22.3, which does not name the phrenic nerve). The nerve itself is not in the atlas, so its line is drawn from the cord at that height to the diaphragm */
const PHRENIC = 'C3 to C5';
/** How far below the medulla the cord is taken as C3–C5, metres. Drawn: about three vertebrae down from the foramen magnum on this body */
const PHRENIC_DOWN_DRAWN = 0.055;
/** How long a nerve signal is drawn taking to cross the body, seconds. Drawn: in life a myelinated fibre conducts at tens of metres a second, so every signal here would arrive within a few hundredths of a second */
const SIGNAL_S_DRAWN = 0.9;

// ---------------------------------------------------------------- how it is drawn
const DOT_DRAWN = 0.006, MARK_DRAWN = 0.014, TRAIN_DRAWN = 3, TRAIL_DRAWN = 0.05;
const LIT_DRAWN = 0.75, GLOW_DRAWN = 0.5;
/** Where the red cell's chemistry is marked: in the blood of a lower lobe of the lung and at the tissue it came from. Drawn (a red cell is 7.5 µm across) */
const TISSUE_MARK_DRAWN = 0.035;
const N = 128;

type RGB = Vec3;
const C = {
  co2: [1, 0.55, 0.2] as RGB, o2: [0.5, 0.92, 1] as RGB, acid: [1, 0.35, 0.4] as RGB, base: [0.45, 0.75, 1] as RGB,
  nerve: [1, 0.72, 0.2] as RGB, sense: [0.5, 0.85, 1] as RGB, vagus: [0.35, 1, 0.55] as RGB, renal: [0.3, 0.95, 0.8] as RGB,
  mark: [0.85, 0.85, 0.85] as RGB,
};
const hex = (c: RGB) => `#${c.map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('')}`;
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const fmt = (v: number, d = 1) => v.toFixed(d);

/** breathing.ts's own quiet-breath shape, at a given rate and depth: in for a third of the cycle (inspiration to
 *  expiration 1 : 2, Addison et al. 2024, as in breathing.ts), out by elastic recoil with its time constant, then a pause.
 *  The volume is absolute litres, from breathing.ts's FRC. */
function breathAt(rate: number, tv: number, seconds: number, frc = FRC): number {
  const T = 60 / rate, Ti = T / (1 + I_TO_E), s = seconds - Math.floor(seconds / T) * T;
  return frc + tv * (s < Ti ? 0.5 - 0.5 * Math.cos((Math.PI * s) / Ti) : (1 + (s - Ti) / RECOIL_TAU_DRAWN) * Math.exp(-(s - Ti) / RECOIL_TAU_DRAWN));
}
/** one cycle of that breath as a curve (the engine reads it over the state's own cycle) */
function breathCurve(rate: number, tv: number, frc = FRC): Curve {
  const T = 60 / rate, V = sample((t) => breathAt(rate, tv, t * T, frc), N);
  V[N - 1] = V[0];
  return V;
}

function build(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 4000);
  const has = (ref: string) => P(ref).length >= 6;
  const mid = (ref: string) => middle(P(ref));
  if (!['Medulla oblongata', 'Aortic arch', 'Vagus nerve (X)'].every(has)) return null;
  const airway: Airway | null = measureAirway(ctx);
  const line = (steps: Step[]) => route(P, steps)?.pts ?? null;
  const drawn = (...q: Vec3[]) => resample(q, STEP_DRAWN);
  const box = (pts: Vec3[], pad = 0.06): [Vec3, Vec3] => {
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); }
    return [lo, hi];
  };
  const lowest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] < Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };

  // ---- places
  const medulla = mid('Medulla oblongata'), arch = mid('Aortic arch');
  const nts = has('Nucleus of solitary tract') ? mid('Nucleus of solitary tract') : add(medulla, [0, 0.004, -0.004]);
  const pons = has('Pons') ? mid('Pons') : add(medulla, [0, 0.03, 0]);
  const ventricle4 = has('Fourth ventricle') ? mid('Fourth ventricle') : add(medulla, [0, 0.005, -0.006]);
  /** the ventral surface of the medulla, where the central chemoreceptors and the retrotrapezoid nucleus lie, and the
   *  ventrolateral medulla where the preBötzinger complex lies: both drawn on this body's medulla (neither is a mesh) */
  const ventral: Vec3 = (() => { const Q = P('Medulla oblongata'); let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 2] > Q[k + 2]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; })();
  const preBotz: Vec3 = add(medulla, [0.006, -0.002, 0.004]);
  const diaphragm = has('Diaphragm') ? mid('Diaphragm') : add(arch, [0, -0.12, 0]);
  const kidR = has('Kidney@r') ? mid('Kidney@r') : add(diaphragm, [-0.05, -0.08, -0.03]);
  const kidL = has('Kidney@l') ? mid('Kidney@l') : add(diaphragm, [0.05, -0.08, -0.03]);
  const lungR = has('Inferior lobe of right lung') ? mid('Inferior lobe of right lung') : add(arch, [-0.06, -0.05, 0]);
  const lungL = has('Inferior lobe of left lung') ? mid('Inferior lobe of left lung') : add(arch, [0.06, -0.05, 0]);
  const stomach = has('Stomach') ? mid('Stomach') : add(diaphragm, [0.04, -0.05, 0]);
  /** the carotid body: drawn at the bifurcation of the common carotid artery (the atlas has no carotid body) */
  const bodyOf = (s: 'l' | 'r'): Vec3 | null => {
    const ic = P(`Internal carotid artery@${s}`), cc = P(s === 'r' ? 'Right common carotid artery' : 'Left common carotid artery');
    if (ic.length < 6) return null;
    return cc.length >= 6 ? junction(ic, cc) : lowest(ic);
  };
  const carotidR = bodyOf('r'), carotidL = bodyOf('l');
  /** a working tissue the blood comes from: drawn beside the lower abdominal aorta, among the muscles of the trunk
   *  (every tissue makes CO₂; one place stands for all of them) */
  const tissue: Vec3 = add(kidR, [-TISSUE_MARK_DRAWN, -0.06, -0.02]);

  // ---- lines
  const afferent = (from: Vec3, nerve: string, s: 'l' | 'r'): Vec3[] | null => (has(`${nerve}@${s}`) ? line([{ at: from }, { tube: `${nerve}@${s}` }, { at: nts }]) : drawn(from, nts));
  const cordAt = (y: number): Vec3 => {
    const Q = has('Anterior horn of spinal cord') ? P('Anterior horn of spinal cord') : has('Spinal cord.g') ? P('Spinal cord.g') : null;
    return Q ? nearest(Q, [0, y, medulla[2]]) : [0, y, medulla[2]];
  };
  /** the phrenic nerve: drawn from the cord at C3–C5 to the diaphragm (the atlas has no phrenic nerve) */
  const phrenic = (side: number): Vec3[] => drawn(preBotz, cordAt(medulla[1] - PHRENIC_DOWN_DRAWN), add(diaphragm, [side * 0.04, 0.03, 0.02]), add(diaphragm, [side * 0.05, 0, 0.01]));
  /** blood from a tissue to the lung: a drawn line through the place of the vena cava and the right heart */
  const toLung = (from: Vec3, lung: Vec3): Vec3[] => drawn(from, [arch[0], from[1], arch[2] - 0.01], add(arch, [0, -0.04, 0.01]), lung);

  // ---- one state (the same stream, colour and readout tracks as endocrine.ts and pressure.ts)
  interface Emit { name: string; colour: RGB; lanes: (Vec3[] | null)[]; level: Curve; n?: number; cross?: number }
  interface Lit { ref: string; colour: RGB; level: Curve }
  const state = (o: {
    key: string; name: string; seconds: number; shown: number; span: string; scale: string; note: string;
    emits: Emit[]; lit: Lit[]; marks: { at: Vec3; name: string }[]; air?: Curve; traces: TraceTrack[]; items: Readout[]; readNote: string; phases: MotionPhase[];
  }): BodyState => {
    const tracks: Track[] = [];
    if (o.air && airway) { const t = airflowTrack(airway, o.air, ['nose']); if (t) tracks.push(t); }
    for (const e of o.emits) {
      const usable = e.lanes.filter((l): l is Vec3[] => !!l && l.length >= 2);
      const cum = [0]; for (let k = 1; k < e.level.length; k++) cum.push(cum[k - 1] + Math.max(0, (e.level[k] + e.level[k - 1]) / 2));
      const total = cum[cum.length - 1];
      if (!usable.length || total <= 0) continue;
      const n = e.n ?? 18, byLane: [number, number][][] = usable.map(() => []);
      for (let i = 0; i < n; i++) {
        const want = ((i + 0.5) / n) * total; let k = 1; while (k < cum.length - 1 && cum[k] < want) k++;
        const t0 = (k - 1 + (want - cum[k - 1]) / Math.max(1e-9, cum[k] - cum[k - 1])) / (e.level.length - 1);
        const li = i % usable.length, share = (e.cross ?? SIGNAL_S_DRAWN) / o.shown;
        const a = Math.min(t0, Math.max(0, 0.999 - share)), b = Math.min(0.999, a + share);
        if (b > a) byLane[li].push([a, b]);
      }
      const lanes: StreamLane[] = [];
      usable.forEach((pts, li) => {
        if (!byLane[li].length) return;
        const times = [0]; for (let k = 1; k < pts.length; k++) times.push(times[k - 1] + Math.max(1e-6, dist(pts[k], pts[k - 1])));
        lanes.push({ points: pts, times, pulses: byLane[li], train: TRAIN_DRAWN, trail: TRAIL_DRAWN });
      });
      if (lanes.length) tracks.push({ kind: 'stream', name: e.name, colors: [e.colour], radius: DOT_DRAWN, minPx: 7, lanes, brightness: 1.4 });
    }
    if (o.marks.length) tracks.push({ kind: 'stream', name: `Marked, not drawn here: ${o.marks.map((m) => m.name).join(', ')}`, colors: [C.mark], radius: MARK_DRAWN, minPx: 9,
      lanes: o.marks.map((m) => ({ points: [m.at, add(m.at, [0, 1e-4, 0])], times: [0, 1], pulses: [[0, 0.9999]] as [number, number][], train: 1, trail: 0 })) });
    for (const l of o.lit.filter((x) => has(x.ref))) tracks.push({ kind: 'deform', part: l.ref, mode: 'colour', origin: [0, 0, 0], glow: GLOW_DRAWN,
      colors: l.level.map((v) => [l.colour[0], l.colour[1], l.colour[2], LIT_DRAWN * Math.min(1, Math.max(0, v))] as [number, number, number, number]) } as DeformTrack);
    tracks.push(...o.traces);
    tracks.push({ kind: 'readout', items: o.items, note: o.readNote });
    const motion: Motion = { kind: 'schematic', seconds: o.seconds, shown: o.shown, loop: true, span: o.span, scale: o.scale, note: o.note, phases: o.phases, tracks, wet: ['lung'] };
    return { key: o.key, name: o.name, motion };
  };
  const graph = (title: string, y: TraceTrack['y'], x: TraceTrack['x'], series: TraceTrack['series'], marks?: TraceTrack['marks'], times?: TraceTrack['times'], drawnLine = true, height = 104): TraceTrack =>
    ({ kind: 'trace', title, x, y, series, marks, times, drawn: drawnLine, height });
  /** the Henderson–Hasselbalch curve: pH against PaCO₂ at a given bicarbonate, drawn whole (not as time goes) */
  const hhCurve = (hco3: number, label: string, paco2: number): TraceTrack => graph(
    `Henderson–Hasselbalch: pH against PaCO₂ at HCO₃⁻ ${fmt(hco3, 0)} mmol/L`,
    { label: 'pH (computed)', unit: '', min: 7.0, max: 7.7 }, { label: 'PaCO₂', unit: 'mmHg', min: 10, max: 90 },
    [{ name: `pH = 6.1 + log₁₀(HCO₃⁻ ÷ (0.03 × PaCO₂)) at HCO₃⁻ ${fmt(hco3, 0)}`, color: '#ffffff', values: sample((t) => phOf(hco3, 10 + t * 80), N) },
      { name: 'the same at the normal HCO₃⁻ 24', color: '#8a9099', values: sample((t) => phOf(HCO3_REST, 10 + t * 80), N) }],
    [{ y: PH_NORMAL[0], label: `${PH_NORMAL[0]}` }, { y: PH_NORMAL[1], label: `${PH_NORMAL[1]} (normal pH)` }],
    [{ x: PACO2_REST, label: '40' }, { x: paco2, label }], false, 120);
  const airNote = airway ? airflowNote(airway) : ' The air itself is not drawn here: this body\'s airway meshes are not all loaded.';
  const shared = `The brainstem, the nerves, the lungs, the diaphragm and the kidneys are the atlas's own meshes, followed along their centre lines. Not in the atlas, and so drawn or marked: the carotid and aortic bodies, the central chemoreceptors on the ventral surface of the medulla, the ${PREBOTZ} in the ventrolateral medulla, the phrenic nerve (drawn from the cord at ${PHRENIC} to the diaphragm), and the red cell, whose chemistry is marked in the blood. Nerve signals are drawn crossing the body in about ${SIGNAL_S_DRAWN} s; in life they take a few hundredths of a second.`;

  const states: BodyState[] = [];
  const fromFront: Vec3 = [0, 0.08, 1], fromSide: Vec3 = [0.9, 0.1, 0.4];
  const headBox = box([medulla, pons, nts], 0.04);
  const neckBox = box([medulla, arch, ...(carotidR ? [carotidR] : [])], 0.06);
  const chestBox = box([lungR, lungL, diaphragm, arch], 0.06);
  const wholeBox = box([medulla, lungR, lungL, diaphragm, kidR, kidL], 0.06);

  // ================================================================ 01 the bicarbonate buffer
  {
    const T = 60 / RATE, V = breathCurve(RATE, TV);
    const level = sample(() => 1, N);
    const tissueLung = [toLung(tissue, lungR), toLung(add(tissue, [0.01, 0.02, 0]), lungL)];
    states.push(state({
      key: 'buffer', name: 'The bicarbonate buffer: CO₂, H⁺ and HCO₃⁻', seconds: T, shown: T,
      span: 'One quiet breath, with blood coming from a tissue to the lung',
      scale: `Real time: one breath of ${fmt(T, 1)} s at ${RATE} a minute, as in the breathing motion. The chemical buffer itself works in ${SPEED.chemical}: far faster than the breath.`,
      note: `Schematic. The reaction, the shares of CO₂ carried each way (${CO2_CARRIED.bicarbonate} % as bicarbonate, ${CO2_CARRIED.carbamino} % as carbaminohaemoglobin, ${CO2_CARRIED.dissolved} % dissolved), the ${BUFFER_RATIO}:1 ratio of bicarbonate to carbonic acid at a normal pH and the chloride shift are OpenStax 22.5 and 26.4; the pH on the graph is computed by Henderson–Hasselbalch, not drawn. The journey of the blood is a drawn line through the place of the vena cava and the right heart, not the atlas's vessels (the blood round the body, in the Circulatory view, follows those).${airNote} ${shared}`,
      emits: [
        { name: 'CO₂ made by the tissues, carried to the lung (70 % of it as bicarbonate)', colour: C.co2, level, n: 22, cross: T * 0.8, lanes: tissueLung },
        { name: 'CO₂ breathed out', colour: C.co2, level: V.map((v, k) => (k > N / 3 ? Math.max(0, V[Math.max(0, k - 1)] - v) * 40 : 0)), n: 10, cross: T * 0.35, lanes: [drawn(lungR, add(lungR, [0, 0.2, 0.05])), drawn(lungL, add(lungL, [0, 0.2, 0.05]))] },
      ],
      lit: [
        { ref: 'Inferior lobe of right lung', colour: C.o2, level: V.map((v) => (v - FRC) / TV) },
        { ref: 'Inferior lobe of left lung', colour: C.o2, level: V.map((v) => (v - FRC) / TV) },
      ],
      marks: [{ at: tissue, name: 'a working tissue of the trunk, where CO₂ is made' }, { at: lungR, name: 'the pulmonary capillary, where the reaction runs backwards' }],
      air: V,
      traces: [
        hhCurve(HCO3_REST, '40 mmHg: a normal blood gas', PACO2_REST),
        graph('Lung volume', { label: 'lung volume', unit: 'L', min: 0, max: 7 }, { label: 'Time', unit: 's', min: 0, max: T },
          [{ name: 'Lung volume', color: '#7fc4ff', values: V }], [{ y: FRC, label: 'FRC' }], undefined, true, 96),
      ],
      items: [
        { label: 'pH (computed)', unit: '', text: fmt(phOf(HCO3_REST, PACO2_REST), 2) },
        { label: 'PaCO₂', unit: 'mmHg', text: String(PACO2_REST) },
        { label: 'HCO₃⁻', unit: 'mmol/L', text: String(HCO3_REST) },
        { label: 'CO₂ as bicarbonate', unit: '%', text: String(CO2_CARRIED.bicarbonate) },
        { label: 'CO₂ on haemoglobin', unit: '%', text: String(CO2_CARRIED.carbamino) },
        { label: 'CO₂ dissolved', unit: '%', text: CO2_CARRIED.dissolved },
        { label: 'HCO₃⁻ : H₂CO₃ at a normal pH', unit: '', text: `${BUFFER_RATIO} : 1` },
        { label: 'Normal pH', unit: '', text: `${PH_NORMAL[0]}–${PH_NORMAL[1]}` },
      ],
      readNote: `The shares and the ratio: OpenStax 22.5 and 26.4. The pH is computed from the bicarbonate and PaCO₂ shown by pH = ${PK} + log₁₀(HCO₃⁻ ÷ (${CO2_SOLUBILITY} × PaCO₂)); with ${HCO3_REST} mmol/L and ${PACO2_REST} mmHg that is ${fmt(phOf(HCO3_REST, PACO2_REST), 2)}. Normal ranges: StatPearls NBK507807.`,
      phases: [
        { at: 0, name: 'CO₂ leaves the tissues', text: 'A working cell makes CO₂. It diffuses out into the capillary and most of it goes on into the red cell, because that is where the enzyme is. A little stays dissolved in the plasma, and that dissolved CO₂ is what PaCO₂ measures.', frame: box([tissue, arch], 0.08), from: fromFront },
        { at: 0.12, name: 'Carbonic anhydrase: CO₂ + H₂O ⇌ H₂CO₃', text: `Inside the red cell carbonic anhydrase speeds the reaction CO₂ + H₂O ⇌ H₂CO₃ many thousands of times. The reaction happens without the enzyme too, but far too slowly to matter in the second the blood spends in a capillary. The enzyme is found in ${CA_WHERE}.` },
        { at: 0.26, name: 'H₂CO₃ ⇌ H⁺ + HCO₃⁻: the buffer', text: `Carbonic acid at once gives up a hydrogen ion: H₂CO₃ ⇌ H⁺ + HCO₃⁻. At a normal blood pH there are ${BUFFER_RATIO} bicarbonate ions for every molecule of carbonic acid. Haemoglobin takes up the H⁺ (it is the main buffer inside the red cell), so the pH of the blood hardly moves: that is what a buffer does.` },
        { at: 0.38, name: 'The chloride shift and the Haldane effect', text: `Bicarbonate leaves the red cell for the plasma on an exchanger that brings chloride in: the chloride shift, which keeps the charge balanced and lets the cell go on making bicarbonate. At the same time, haemoglobin that has given up its oxygen binds H⁺ and CO₂ more readily (the Haldane effect), so blood leaving a tissue carries CO₂ better precisely because it has just unloaded oxygen. The mirror image is the Bohr effect: H⁺ and CO₂ make haemoglobin let oxygen go.` },
        { at: 0.55, name: 'At the lung: every step runs backwards', text: `In the pulmonary capillary the blood meets alveolar air at a PCO₂ of ${PACO2_REST} mmHg, below the ${GAS.arrivingCO2} mmHg of the blood arriving. CO₂ diffuses out; bicarbonate comes back into the red cell as chloride leaves, takes up the H⁺ that haemoglobin releases as it picks up oxygen, and the whole chain runs the other way to CO₂ and water.`, frame: chestBox, from: fromFront },
        { at: 0.75, name: 'Breathing out is excreting acid', text: `The CO₂ blown out is acid the body never has to excrete as H⁺. That is why breathing controls pH: more ventilation blows off CO₂ and raises the pH (less carbonic acid), less ventilation holds CO₂ and lowers it. The chemical buffers answer in ${SPEED.chemical}, the lungs in ${SPEED.respiratory}, the kidney in ${SPEED.renal}.`, frame: wholeBox },
      ],
    }));
  }

  // ================================================================ 02 the control of breathing
  {
    const T = 60 / RATE, V = breathCurve(RATE, TV);
    const insp = V.map((v, k) => Math.max(0, (V[Math.min(N - 1, k + 1)] - v) * 40));   // the inspiratory burst: while the volume is rising
    const stretch = V.map((v) => Math.max(0, (v - FRC) / TV) ** 2);
    const steady = sample(() => 1, N);
    states.push(state({
      key: 'control', name: 'The control of breathing: rhythm and chemoreceptors', seconds: T, shown: T,
      span: 'One quiet breath, from the rhythm generator to the feedback',
      scale: `Real time: one breath of ${fmt(T, 1)} s at ${RATE} a minute, the same rate and depth as the breathing motion's quiet breath.`,
      note: `Schematic. The pathway is StatPearls (Physiology, Respiratory Rate and Physiology, Respiratory Drive) and OpenStax 22.3: the ${PREBOTZ} generates the rhythm, the dorsal group takes in the stretch receptors and the peripheral chemoreceptors, the ventral group drives the muscles, the pontine groups shape the pattern, the carotid bodies report by cranial nerve IX and the aortic bodies by cranial nerve X, and lung inflation inhibits the centre up the vagus (Hering–Breuer). Which structures are drawn is said below; the chest itself is not moved here (the breathing motion moves the ribs and the diaphragm, from measured angles and excursions).${airNote} ${shared}`,
      emits: [
        { name: `Rhythm from the ${PREBOTZ}, down the phrenic nerve (${PHRENIC}) to the diaphragm`, colour: C.nerve, level: insp, n: 14, cross: SIGNAL_S_DRAWN * 0.7, lanes: [phrenic(1), phrenic(-1)] },
        { name: `Carotid bodies → cranial nerve IX → nucleus of the solitary tract (about ${CAROTID_SHARE} % of the drive)`, colour: C.sense, level: steady, n: 12, lanes: [carotidR ? afferent(carotidR, 'Glossopharyngeal nerve (IX)', 'r') : null, carotidL ? afferent(carotidL, 'Glossopharyngeal nerve (IX)', 'l') : null] },
        { name: 'Aortic bodies → cranial nerve X → the medulla', colour: C.sense, level: steady, n: 8, lanes: [afferent(arch, 'Vagus nerve (X)', 'r'), afferent(arch, 'Vagus nerve (X)', 'l')] },
        { name: 'Hering–Breuer: lung stretch receptors up the vagus, inhibiting the centre', colour: C.vagus, level: stretch, n: 10, lanes: [afferent(lungR, 'Vagus nerve (X)', 'r'), afferent(lungL, 'Vagus nerve (X)', 'l')] },
      ],
      lit: [
        { ref: 'Medulla oblongata', colour: C.nerve, level: insp },
        { ref: 'Fourth ventricle', colour: C.acid, level: sample(() => 0.5, N) },
        { ref: 'Nucleus of solitary tract', colour: C.sense, level: steady },
        { ref: 'Diaphragm', colour: C.nerve, level: insp },
      ],
      marks: [
        { at: preBotz, name: `the ${PREBOTZ} (ventrolateral medulla)` }, { at: ventral, name: 'the central chemoreceptors on the ventral surface of the medulla' },
        ...(carotidR ? [{ at: carotidR, name: 'the right carotid body' }] : []), ...(carotidL ? [{ at: carotidL, name: 'the left carotid body' }] : []),
        { at: arch, name: 'the aortic bodies' },
      ],
      air: V,
      traces: [
        graph('Lung volume and the inspiratory burst', { label: 'lung volume (L) · burst (drawn scale)', unit: '', min: 0, max: 7 }, { label: 'Time', unit: 's', min: 0, max: T },
          [{ name: 'Lung volume', color: '#7fc4ff', values: V }, { name: 'Phrenic firing (drawn)', color: hex(C.nerve), values: insp.map((v) => FRC + v * 1.2) }, { name: 'Stretch receptors (drawn)', color: hex(C.vagus), values: stretch.map((v) => FRC + v * 1.2) }],
          [{ y: FRC, label: 'FRC' }], undefined, true, 128),
        hhCurve(HCO3_REST, '40 mmHg: what the centre defends', PACO2_REST),
      ],
      items: [
        { label: 'Breaths a minute', unit: '/min', text: String(RATE) },
        { label: 'Tidal volume', unit: 'L', text: fmt(TV, 2) },
        { label: 'Alveolar ventilation', unit: 'L/min', text: fmt(VA_REST, 2) },
        { label: 'PaCO₂ (computed from that ventilation)', unit: 'mmHg', text: fmt(paco2Of(VA_REST), 0) },
        { label: 'pH (computed)', unit: '', text: fmt(phOf(HCO3_REST, paco2Of(VA_REST)), 2) },
        { label: 'Carotid bodies, share of the drive', unit: '%', text: `≈ ${CAROTID_SHARE}` },
        { label: 'O₂ starts to drive breathing below', unit: 'mmHg', text: String(HYPOXIC_DRIVE_MMHG) },
        { label: 'Alveolar PO₂', unit: 'mmHg', text: String(GAS.alveolarO2) },
      ],
      readNote: `Rate, tidal volume and dead space: breathing.ts (OpenStax). PaCO₂ is computed from the alveolar ventilation by PACO₂ = ${DRY_MMHG} × V̇CO₂ ÷ V̇A with the body's CO₂ output fixed at ${fmt(VCO2, 2)} L/min, so a normal breath gives ${fmt(paco2Of(VA_REST), 0)} mmHg; pH follows by Henderson–Hasselbalch. The ${CAROTID_SHARE} % share and the ${HYPOXIC_DRIVE_MMHG} mmHg threshold: StatPearls NBK482414 and OpenStax 22.3.`,
      phases: [
        { at: 0, name: `The rhythm starts in the medulla`, text: `Breathing is not willed: a network in the ventrolateral medulla, the ${PREBOTZ}, bursts on its own (its neurons carry NK1 receptors, and are themselves sensitive to a lack of oxygen). Its burst is passed to the motor neurons through the ventral respiratory group; the dorsal group takes in what the sensors report, and the pontine groups (apneustic and pneumotaxic) smooth the pattern. Its place is drawn: the atlas has no such nucleus.`, frame: headBox, from: fromSide },
        { at: 0.06, name: `Down the phrenic nerve to the diaphragm`, text: `Motor neurons of the cord at ${PHRENIC} send the phrenic nerve to the diaphragm, and the thoracic segments send the intercostal nerves to the intercostal muscles. The diaphragm contracts and flattens, the chest grows, the pressure in the alveoli falls below the atmosphere and air flows in. The phrenic nerve is not in the atlas: its line here is drawn from the cord to the diaphragm.`, frame: chestBox, from: fromFront },
        { at: 0.2, name: 'Air in: the stretch receptors begin to report', text: 'As the lungs inflate, stretch receptors in the airway walls fire faster and send that up the vagus to the medulla. In a quiet breath this does little; in a large one it inhibits the inspiratory centre and ends the breath. That is the Hering–Breuer inflation reflex, which protects the lung from over-inflating.' },
        { at: 0.36, name: 'Expiration: CO₂ is blown off', text: `The muscles relax and the lungs recoil; air leaves and takes CO₂ with it. Alveolar PCO₂ stays near ${PACO2_REST} mmHg and PO₂ near ${GAS.alveolarO2} because the breath is matched to how much CO₂ the body is making.`, frame: chestBox },
        { at: 0.6, name: 'Central chemoreceptors: CO₂ read as pH in the CSF', text: 'CO₂ crosses the blood–brain barrier easily (H⁺ and HCO₃⁻ do not). In the cerebrospinal fluid it makes carbonic acid, which dissociates, and the pH there falls. Chemoreceptors on the ventral surface of the medulla and in the retrotrapezoid nucleus sense that H⁺ and drive the centre harder: rate and depth rise, CO₂ falls, the pH comes back. This is the main thing that sets breathing from moment to moment, and it is a response to acid, not to CO₂ itself.', frame: headBox, from: fromSide },
        { at: 0.78, name: 'Peripheral chemoreceptors: the carotid and aortic bodies', text: `The carotid bodies, at the bifurcation of each common carotid artery, report up the glossopharyngeal nerve (IX); the aortic bodies, in the arch, report up the vagus (X), both to the nucleus of the solitary tract in the medulla. They sense H⁺, CO₂ and, unlike the central receptors, oxygen itself, though only dissolved oxygen: they answer strongly when PaO₂ falls to about ${HYPOXIC_DRIVE_MMHG} mmHg or less. In health CO₂ does most of the driving, mostly through the central receptors; the carotid bodies supply a minority of the resting drive (one review puts it at about ${CAROTID_SHARE} %; other studies put their share of the CO₂ response nearer a third). Neither body is in the atlas: both are marked.`, frame: neckBox, from: fromFront },
        { at: 0.9, name: 'The loop', text: 'Breathing out is how the body excretes most of its acid, so the chemoreceptors are a pH loop as much as a gas loop. The next four states push it out of balance in each of the four ways, and show what comes back.', frame: wholeBox, from: fromFront },
      ],
    }));
  }

  // ================================================================ 03-06 the four disorders
  const disorder = (o: {
    key: string; name: string; rate: number; paco2: number; hco3: number; hco3Later: number; laterWhen: string; kind: 'respiratory' | 'metabolic';
    cause: string; span: string; note: string; lit: Lit[]; marks: { at: Vec3; name: string }[]; extra?: Readout[]; phases: (T: number) => MotionPhase[];
  }) => {
    const T = 60 / o.rate;
    // the depth that gives this PaCO₂ at this rate: alveolar ventilation over the rate, plus the dead space
    const tv = DEAD_SPACE + vaFor(o.paco2) / o.rate;
    const V = breathCurve(o.rate, tv);
    const ph = phOf(o.hco3, o.paco2), phLater = phOf(o.hco3Later, o.paco2);
    const insp = V.map((v, k) => Math.max(0, (V[Math.min(N - 1, k + 1)] - v) * 40));
    states.push(state({
      key: o.key, name: o.name, seconds: T, shown: T, span: o.span,
      scale: `Real time: one breath of ${fmt(T, 1)} s at ${o.rate} a minute (a quiet breath is ${RATE} a minute and ${fmt(TV, 2)} L). The disturbance and its compensation are not played: they are said in the captions, with their own time scales (${SPEED.chemical} for the chemical buffers, ${SPEED.respiratory} for the lungs, ${SPEED.renal} for the kidney).`,
      note: `${o.note} The depth of this breath is computed, not drawn: at the drawn rate of ${o.rate} a minute it is the depth that gives the PaCO₂ above, by the alveolar ventilation equation. pH is computed by Henderson–Hasselbalch from the PaCO₂ and bicarbonate shown.${airNote} ${shared}`,
      emits: [
        { name: 'The breath: rhythm down the phrenic nerve to the diaphragm', colour: C.nerve, level: insp, n: 12, cross: SIGNAL_S_DRAWN * 0.7, lanes: [phrenic(1), phrenic(-1)] },
        { name: o.kind === 'metabolic' ? 'Chemoreceptors driving the breath harder or holding it back' : 'Chemoreceptors reporting the CO₂', colour: C.sense, level: sample(() => 1, N), n: 10, lanes: [carotidR ? afferent(carotidR, 'Glossopharyngeal nerve (IX)', 'r') : null, afferent(arch, 'Vagus nerve (X)', 'l')] },
        { name: `The kidney's answer: H⁺ out, HCO₃⁻ kept (${SPEED.renal})`, colour: C.renal, level: sample(() => (o.kind === 'respiratory' ? 1 : 0.4), N), n: 10, cross: SIGNAL_S_DRAWN * 1.4, lanes: [drawn(add(kidR, [0, 0.02, 0]), add(kidR, [0, -0.06, 0.01])), drawn(add(kidL, [0, 0.02, 0]), add(kidL, [0, -0.06, 0.01]))] },
      ],
      lit: o.lit,
      marks: o.marks,
      air: V,
      traces: [
        hhCurve(o.hco3, `${fmt(o.paco2, 0)} mmHg here`, o.paco2),
        graph('This state\'s breath against a quiet one', { label: 'lung volume', unit: 'L', min: 0, max: 7 }, { label: 'Time', unit: 's', min: 0, max: T },
          [{ name: `This breath: ${o.rate} a minute, ${fmt(tv, 2)} L`, color: '#7fc4ff', values: V }, { name: `A quiet breath: ${RATE} a minute, ${fmt(TV, 2)} L`, color: '#8a9099', values: sample((t) => breathAt(RATE, TV, t * T), N) }],
          [{ y: FRC, label: 'FRC' }], undefined, true, 112),
      ],
      items: [
        { label: 'pH (computed)', unit: '', text: fmt(ph, 2) },
        { label: 'PaCO₂', unit: 'mmHg', text: fmt(o.paco2, 0) },
        { label: 'HCO₃⁻', unit: 'mmol/L', text: fmt(o.hco3, 0) },
        { label: `pH ${o.laterWhen} (computed)`, unit: '', text: fmt(phLater, 2) },
        { label: `HCO₃⁻ ${o.laterWhen}`, unit: 'mmol/L', text: fmt(o.hco3Later, 0) },
        { label: 'Breaths a minute (drawn)', unit: '/min', text: String(o.rate) },
        { label: 'Tidal volume (computed)', unit: 'L', text: fmt(tv, 2) },
        { label: 'Alveolar ventilation (computed)', unit: 'L/min', text: fmt((tv - DEAD_SPACE) * o.rate, 2) },
        { label: 'Normal pH · PaCO₂ · HCO₃⁻', unit: '', text: `${PH_NORMAL[0]}–${PH_NORMAL[1]} · ${PACO2_NORMAL[0]}–${PACO2_NORMAL[1]} · ${HCO3_NORMAL[0]}–${HCO3_NORMAL[1]}` },
        ...(o.extra ?? []),
      ],
      readNote: `pH = ${PK} + log₁₀(HCO₃⁻ ÷ (${CO2_SOLUBILITY} × PaCO₂)), computed live. Normal ranges: StatPearls NBK507807 and NBK536919. The compensation rule used for the bicarbonate is named in the caption; the breath's depth is computed from its rate and the PaCO₂.`,
      phases: o.phases(T),
    }));
  };

  // ---- 03 respiratory acidosis
  {
    const paco2 = 60, acute = HCO3_REST + (RESP_ACID_ACUTE * (paco2 - PACO2_REST)) / 10, chronic = HCO3_REST + (RESP_ACID_CHRONIC * (paco2 - PACO2_REST)) / 10;
    disorder({
      key: 'respacid', name: 'Respiratory acidosis: too little breathing', rate: RATE_DRAWN.respacid, paco2, hco3: acute, hco3Later: chronic, laterWhen: 'after days of renal compensation', kind: 'respiratory',
      cause: 'hypoventilation', span: 'One slow, shallow-minuted breath of a person who is not breathing enough',
      note: `Schematic. A PaCO₂ of ${paco2} mmHg is the drawn example; its bicarbonate is not drawn but computed from the measured rule: ${RESP_ACID_ACUTE} mmol/L for every 10 mmHg of PaCO₂ within minutes, ${RESP_ACID_CHRONIC} mmol/L for every 10 mmHg once the kidney has had days (StatPearls, Respiratory Acidosis). Causes: anything that hypoventilates — pneumonia, emphysema, congestive heart failure, a tired diaphragm, obesity hypoventilation, opioids.`,
      lit: [
        { ref: 'Inferior lobe of right lung', colour: C.acid, level: sample(() => 0.9, N) }, { ref: 'Inferior lobe of left lung', colour: C.acid, level: sample(() => 0.9, N) },
        { ref: 'Kidney@r', colour: C.renal, level: sample(() => 0.8, N) }, { ref: 'Kidney@l', colour: C.renal, level: sample(() => 0.8, N) },
      ],
      marks: [{ at: ventral, name: 'the central chemoreceptors' }, ...(carotidR ? [{ at: carotidR, name: 'the right carotid body' }] : [])],
      phases: () => [
        { at: 0, name: 'Breathing falls behind the CO₂ being made', text: `The body goes on making CO₂ at the same rate, but less air moves: here ${RATE_DRAWN.respacid} breaths a minute instead of ${RATE}, an alveolar ventilation of ${fmt(vaFor(paco2), 1)} L/min instead of ${fmt(VA_REST, 2)}. CO₂ therefore builds up: PaCO₂ rises to ${paco2} mmHg.`, frame: chestBox, from: fromFront },
        { at: 0.18, name: 'More CO₂ means more acid', text: `Every extra molecule of CO₂ makes carbonic acid, which gives up a hydrogen ion: the pH falls to ${fmt(phOf(acute, paco2), 2)}, below the normal ${PH_NORMAL[0]}. This is an acidaemia whose cause is the lung: PaCO₂ is high and pH is low, which is what makes it respiratory.` },
        { at: 0.35, name: `Minutes: bicarbonate rises a little`, text: `The blood's own buffers (mainly haemoglobin and other non-bicarbonate buffers inside cells), with no help yet from the kidney, raise bicarbonate by about ${RESP_ACID_ACUTE} mmol/L for every 10 mmHg of PaCO₂ — here to ${fmt(acute, 0)} mmol/L — which barely dents the pH. An acute respiratory acidosis is therefore a low pH with a high PaCO₂ and a nearly normal bicarbonate.`, frame: wholeBox },
        { at: 0.55, name: `Days: the kidney answers properly`, text: `Given ${SPEED.renal}, the tubule secretes more H⁺ (as ammonium and on phosphate) and reclaims more HCO₃⁻, so bicarbonate climbs to about ${RESP_ACID_CHRONIC} mmol/L for every 10 mmHg of PaCO₂: ${fmt(chronic, 0)} mmol/L here, and the pH comes back to ${fmt(phOf(chronic, paco2), 2)} — at the lower edge of the normal range, with a PaCO₂ still at ${paco2}. That is chronic respiratory acidosis, and it is why a long-standing CO₂ retainer can look almost normal on pH alone.`, frame: box([kidR, kidL], 0.06), from: fromFront },
        { at: 0.78, name: 'Why the drive does not simply fix it', text: 'Normally rising CO₂ would drive breathing harder through the central chemoreceptors. It cannot here, because what limits the breath is the lung or the pump itself, not the drive. Compensation never brings the pH all the way back: "It is rare for the compensation to make the pH completely normal at 7.4."', frame: headBox, from: fromSide },
      ],
    });
  }
  // ---- 04 respiratory alkalosis
  {
    const paco2 = 30;
    disorder({
      key: 'respalk', name: 'Respiratory alkalosis: too much breathing', rate: RATE_DRAWN.respalk, paco2, hco3: RESP_ALK_ACUTE_DRAWN, hco3Later: RESP_ALK_CHRONIC_DRAWN, laterWhen: 'after days', kind: 'respiratory',
      cause: 'hyperventilation', span: 'One fast, shallow breath of someone hyperventilating',
      note: `Schematic. A PaCO₂ of ${paco2} mmHg is the drawn example. The direction of the bicarbonate is measured — acute respiratory alkalosis keeps a nearly normal bicarbonate because the kidney needs days, and chronic alkalosis has "low to normal" bicarbonate (StatPearls, Respiratory Alkalosis) — but the two values here (${RESP_ALK_ACUTE_DRAWN} and ${RESP_ALK_CHRONIC_DRAWN} mmol/L) are drawn, since that chapter gives no number. Causes: anxiety, pain, fever, a pulmonary embolism, high altitude, salicylates, over-ventilation on a machine.`,
      lit: [
        { ref: 'Inferior lobe of right lung', colour: C.base, level: sample(() => 0.9, N) }, { ref: 'Inferior lobe of left lung', colour: C.base, level: sample(() => 0.9, N) },
        { ref: 'Kidney@r', colour: C.renal, level: sample(() => 0.5, N) }, { ref: 'Kidney@l', colour: C.renal, level: sample(() => 0.5, N) },
      ],
      marks: [{ at: ventral, name: 'the central chemoreceptors' }, ...(carotidL ? [{ at: carotidL, name: 'the left carotid body' }] : [])],
      phases: () => [
        { at: 0, name: 'Breathing runs ahead of the CO₂ being made', text: `At ${RATE_DRAWN.respalk} breaths a minute the alveolar ventilation is ${fmt(vaFor(paco2), 1)} L/min against the ${fmt(VA_REST, 2)} that would hold PaCO₂ at ${PACO2_REST}: CO₂ is blown off faster than it is made and PaCO₂ falls to ${paco2} mmHg.`, frame: chestBox, from: fromFront },
        { at: 0.2, name: 'Less CO₂ means less acid', text: `With less carbonic acid the pH rises to ${fmt(phOf(RESP_ALK_ACUTE_DRAWN, paco2), 2)}: an alkalaemia (above ${PH_NORMAL[1]}) whose cause is the lung. The tell is a low PaCO₂ with a high pH.` },
        { at: 0.4, name: 'Why the fingers tingle', text: 'A rising pH makes albumin bind more calcium, so the free, ionised calcium falls: tingling round the mouth and in the fingers, and cramps. Cerebral vessels also constrict as CO₂ falls, which is why light-headedness comes with it.', frame: wholeBox },
        { at: 0.6, name: `Days: the kidney lets bicarbonate go`, text: `Over ${SPEED.renal} the kidney secretes less H⁺ and lets more HCO₃⁻ out in the urine, so bicarbonate falls (here from ${RESP_ALK_ACUTE_DRAWN} towards ${RESP_ALK_CHRONIC_DRAWN} mmol/L) and the pH comes back towards ${fmt(phOf(RESP_ALK_CHRONIC_DRAWN, paco2), 2)}. This is exactly what happens on a mountain: the first days are an uncompensated respiratory alkalosis, and the kidney then trims the bicarbonate.`, frame: box([kidR, kidL], 0.06), from: fromFront },
        { at: 0.82, name: 'Breathing into a bag, and why it works', text: 'Rebreathing one\'s own air raises the inspired CO₂, so PaCO₂ climbs back and the pH falls to normal. It treats the gas, not the fear that caused the hyperventilation — and it is unsafe if the cause is really hypoxia (a clot, pneumonia), where the fast breathing is keeping the oxygen up.', frame: headBox, from: fromSide },
      ],
    });
  }
  // ---- 05 metabolic acidosis, with Kussmaul breathing
  {
    const hco3 = MET_ACID_HCO3_DRAWN, paco2 = Math.round(winters(hco3));
    disorder({
      key: 'metacid', name: 'Metabolic acidosis: Kussmaul breathing', rate: RATE_DRAWN.metacid, paco2, hco3, hco3Later: hco3, laterWhen: 'while the acid is still there', kind: 'metabolic',
      cause: 'acid gained, or bicarbonate lost', span: 'One deep, fast breath of someone in ketoacidosis',
      note: `Schematic. The example is diabetic ketoacidosis, whose criteria are an arterial pH below ${DKA_PH}, a bicarbonate below ${DKA_HCO3} mmol/L and a glucose above ${DKA_GLUCOSE} mg/dL (the American Diabetes Association's criteria; the StatPearls chapter uses 15 mmol/L); the ${hco3} mmol/L drawn here is inside them. The PaCO₂ is not drawn but computed from Winter's formula, the measured rule for how far the lungs compensate: expected PaCO₂ = 1.5 × HCO₃⁻ + 8 ± 2, here ${paco2} mmHg. "Rapid, deep respirations as a compensatory mechanism, known as Kussmaul breathing" (StatPearls, Ketoacidosis).`,
      lit: [
        { ref: 'Inferior lobe of right lung', colour: C.acid, level: sample(() => 0.9, N) }, { ref: 'Inferior lobe of left lung', colour: C.acid, level: sample(() => 0.9, N) },
        { ref: 'Kidney@r', colour: C.renal, level: sample(() => 0.9, N) }, { ref: 'Kidney@l', colour: C.renal, level: sample(() => 0.9, N) },
        { ref: 'Liver', colour: C.co2, level: sample(() => 0.4, N) },
      ],
      marks: [{ at: ventral, name: 'the central chemoreceptors' }, ...(carotidR ? [{ at: carotidR, name: 'the right carotid body' }] : [])],
      extra: [{ label: 'pH with no compensation (computed)', unit: '', text: fmt(phOf(hco3, PACO2_REST), 2) }, { label: 'Winter\'s expected PaCO₂', unit: 'mmHg', text: `${paco2} ± 2` }],
      phases: () => [
        { at: 0, name: 'Acid is made faster than it is excreted', text: `Without insulin, fat is broken down and the liver makes ketoacids (β-hydroxybutyrate, acetoacetate). Each gives up a hydrogen ion, which is buffered by bicarbonate: bicarbonate is used up and falls to ${hco3} mmol/L. The same thing happens, by other routes, in lactic acidosis, kidney failure and salicylate poisoning, or by losing bicarbonate in severe diarrhoea.`, frame: wholeBox, from: fromFront },
        { at: 0.16, name: 'Without the lungs the pH would be dire', text: `At a bicarbonate of ${hco3} mmol/L and a normal PaCO₂ of ${PACO2_REST}, Henderson–Hasselbalch gives a pH of ${fmt(phOf(hco3, PACO2_REST), 2)}. That is the acidosis before anything answers it.` },
        { at: 0.32, name: 'The chemoreceptors drive the breath', text: `H⁺ does not cross the blood–brain barrier, so the peripheral chemoreceptors — the carotid bodies above all — report the acid first and drive the breath. As CO₂ is blown off, the CSF at first becomes less acid (CO₂ leaves it faster than H⁺ and HCO₃⁻ can follow), which holds the central receptors back; over hours, as CSF bicarbonate falls, they join in and the breathing deepens further. The breath becomes deep and fast: Kussmaul breathing, here ${RATE_DRAWN.metacid} a minute at ${fmt(DEAD_SPACE + vaFor(paco2) / RATE_DRAWN.metacid, 2)} L, against ${RATE} at ${fmt(TV, 2)} L.`, frame: neckBox, from: fromFront },
        { at: 0.5, name: 'Winter\'s formula says how far that should go', text: `The expected PaCO₂ is 1.5 × ${hco3} + 8 = ${paco2} ± 2 mmHg. At that PaCO₂ the pH is ${fmt(phOf(hco3, paco2), 2)}: still acidaemic, but far better than ${fmt(phOf(hco3, PACO2_REST), 2)}. If the measured PaCO₂ were much higher, the lungs would be failing too (a second, respiratory acidosis); much lower, and there would be a respiratory alkalosis on top.`, frame: chestBox, from: fromFront },
        { at: 0.7, name: `The kidney: the slow, real answer (${SPEED.renal})`, text: 'The lungs only buy time: the acid is still there. The tubule excretes H⁺ buffered on ammonium and phosphate (titratable acid) and makes new bicarbonate, and the urine anion gap shows whether it is doing so. That takes days, and in ketoacidosis the acid must be stopped at its source with insulin and fluid.', frame: box([kidR, kidL], 0.06) },
        { at: 0.88, name: 'The anion gap tells you which acidosis', text: 'An acid gained brings its own unmeasured anion with it, so Na⁺ − (Cl⁻ + HCO₃⁻) widens: a high anion gap (ketoacidosis, lactate, uraemia, salicylate). Bicarbonate lost instead is replaced by chloride, and the gap stays normal (diarrhoea, renal tubular acidosis, carbonic anhydrase inhibitors).', frame: wholeBox },
      ],
    });
  }
  // ---- 06 metabolic alkalosis
  {
    const hco3 = MET_ALK_HCO3_DRAWN, paco2 = Math.round(expectedPaco2Alk(hco3));
    disorder({
      key: 'metalk', name: 'Metabolic alkalosis: vomiting', rate: RATE_DRAWN.metalk, paco2, hco3, hco3Later: hco3, laterWhen: 'while the chloride is still low', kind: 'metabolic',
      cause: 'acid lost, or bicarbonate gained', span: 'One slightly slow, deep breath after prolonged vomiting',
      note: `Schematic. A bicarbonate of ${hco3} mmol/L after prolonged vomiting is the drawn example; the PaCO₂ is computed from the measured rule, expected PaCO₂ = 0.7 × HCO₃⁻ + 20 ± 5, here ${paco2} mmHg (StatPearls, Physiology, Metabolic Alkalosis). "The large volume loss of gastric secretions will correlate with a loss of hydrogen chloride ... leading to a relative increase in bicarbonate." Other causes: diuretics, hyperaldosteronism, too much alkali.`,
      lit: [
        { ref: 'Stomach', colour: C.acid, level: sample(() => 0.8, N) },
        { ref: 'Kidney@r', colour: C.renal, level: sample(() => 0.7, N) }, { ref: 'Kidney@l', colour: C.renal, level: sample(() => 0.7, N) },
        { ref: 'Inferior lobe of right lung', colour: C.base, level: sample(() => 0.7, N) }, { ref: 'Inferior lobe of left lung', colour: C.base, level: sample(() => 0.7, N) },
      ],
      marks: [{ at: stomach, name: 'the parietal cells, losing H⁺ and Cl⁻' }, { at: ventral, name: 'the central chemoreceptors' }],
      extra: [{ label: 'pH with no compensation (computed)', unit: '', text: fmt(phOf(hco3, PACO2_REST), 2) }, { label: 'Expected PaCO₂ (0.7 × HCO₃⁻ + 20)', unit: 'mmHg', text: `${paco2} ± 5` }],
      phases: () => [
        { at: 0, name: 'Acid is lost from the stomach', text: 'A parietal cell that pumps H⁺ into the stomach puts a bicarbonate ion into the blood for each one (the alkaline tide). Normally that acid is met again in the duodenum. Vomiting, or a nasogastric tube, throws the hydrochloric acid away instead, so the bicarbonate stays: it rises here to ' + `${hco3} mmol/L.`, frame: box([stomach, kidR], 0.07), from: fromFront },
        { at: 0.18, name: 'The pH rises', text: `With a normal PaCO₂ the pH would be ${fmt(phOf(hco3, PACO2_REST), 2)}. Chloride and potassium go with the vomit too, and volume is lost: that matters for what comes next.` },
        { at: 0.35, name: 'The lungs hold their breath a little', text: `Breathing slows and the PaCO₂ is allowed to rise to about ${paco2} mmHg (0.7 × ${hco3} + 20 ± 5), which brings the pH to ${fmt(phOf(hco3, paco2), 2)}. The compensation is poor on purpose: hypoventilating also drops the oxygen, so "respiratory compensation for metabolic alkalosis is not as adept as its compensation for acidosis".`, frame: chestBox, from: fromFront },
        { at: 0.55, name: 'Why the kidney does not simply dump the bicarbonate', text: 'It easily could — and that is why a metabolic alkalosis needs a reason to persist: low volume, low chloride, low potassium or too much aldosterone. Short of volume, the tubule takes back sodium, and it can only do that with chloride (which is missing) or by exchanging it for H⁺ and K⁺, which keeps the alkalosis going.', frame: box([kidR, kidL], 0.06) },
        { at: 0.75, name: 'Chloride-responsive and chloride-resistant', text: 'A urine chloride below 10 mmol/L says the kidney is clinging to chloride: give salt water and the alkalosis goes (vomiting, diuretics). Above 20 mmol/L it is resistant: usually too much mineralocorticoid (or severe potassium loss, or a diuretic still acting), and salt water does not correct it.', frame: wholeBox },
        { at: 0.9, name: 'The four patterns in one line', text: `Acidosis with a high PaCO₂ is respiratory; acidosis with a low HCO₃⁻ is metabolic; alkalosis with a low PaCO₂ is respiratory; alkalosis with a high HCO₃⁻ is metabolic. In each, the other number moves the same way as the first to compensate — and compensation never quite reaches ${fmt(phOf(HCO3_REST, PACO2_REST), 2)}.`, frame: wholeBox },
      ],
    });
  }
  return states;
}

export const acidbase: BodyMotion = {
  key: 'acidbase', title: 'Acid–base and breathing',
  study: [], organs: ['Acid–base and the control of breathing'],
  needs: ['Medulla oblongata', 'Pons', 'Aortic arch', 'Vagus nerve (X)', 'Glossopharyngeal nerve (IX)', 'Internal carotid artery', 'Diaphragm', 'Lungs.g', 'Trachea', 'Kidney', 'Spinal cord.g'],
  build,
};
