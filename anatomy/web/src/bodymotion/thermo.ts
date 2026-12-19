/**
 * Temperature regulation, on the whole body (the Skin view, both bodies): the hypothalamus as a thermostat, and what the
 * skin, the sweat glands, the skeletal muscles and the thyroid do when the core is too warm, too cold, or when a fever
 * moves the set point. Three states, all labelled schematic:
 *   01 Too hot (exercise)   warm sensors to the preoptic hypothalamus; sympathetic cholinergic signals to the sweat
 *                           glands (sweat leaves the skin and evaporates) and to the skin's vessels (active vasodilation:
 *                           the skin flushes); the core comes back towards the set point when the exercise stops.
 *   02 Too cold             cold sensors to the hypothalamus; sympathetic noradrenergic vasoconstriction (the skin pales);
 *                           goose bumps; shivering (motor signals to skeletal muscle); brown fat (infants only, in words);
 *                           the thyroid over weeks.
 *   03 Fever                pyrogens (IL-1, IL-6, TNF) reach the hypothalamus, PGE2 raises the set point; chills and
 *                           shivering while the core climbs; the plateau; the crisis (flushing and sweating) when the set
 *                           point falls again.
 *
 * What is the atlas's and what is drawn:
 *  - the skin is this body's skin; its colour is tinted as one (its regions share one material), so the whole skin flushes
 *    or pales together, while in life the hands, feet, nose and ears change most;
 *  - the nerve lines are drawn through the atlas's landmarks (hypothalamus, midbrain, pons, medulla, the central canal
 *    of the cord, the lateral spinothalamic tract, the sympathetic trunk, the femoral nerve), with drawn links from the
 *    cord to the skin and to the trunk, since the atlas has no cutaneous nerves to the places shown; the brainstem relay
 *    of temperature signals is not drawn;
 *  - the pyrogens' line from the infection to the hypothalamus is drawn (in life they ride the blood);
 *  - the sweat dots leave a few dozen places on the forehead, chest, belly and back (in life 2 to 4 million glands);
 *  - every time course (how high the core goes, how fast, how long the fever lasts) is drawn between cited levels: the
 *    normal range, the levels that define fever and danger, the resting and the largest skin blood flows, the sweat rates.
 * Every number is a constant below with its source; a drawing choice ends in _DRAWN. Sources opened for this file:
 *   OpenStax Anatomy and Physiology 2e (Rice University; the book page now states CC BY-NC-SA 4.0): 5.2, 5.3, 15.1, 17.4, 21.2, 24.6;
 *   OpenStax Microbiology (Rice University; the book page now states CC BY-NC-SA 4.0): 17.5 Inflammation and Fever;
 *   Baker 2019, Temperature (Austin) 6:211 "Physiology of sweat gland function" (full text, Europe PMC);
 *   Low, Jones, Cable, Alexander and Kenney 2020, Eur J Appl Physiol 120:1 "Historical reviews of the assessment of
 *   human cardiovascular function: interrogation and understanding of the control of skin blood flow" (full text);
 *   Walter, Hanna-Jumma, Carraretto and Forni 2016, Crit Care 20:200 "The pathophysiological basis and consequences of
 *   fever" (full text);
 *   Carpentier et al. 2018, Front Endocrinol 9:447 "Brown adipose tissue energy metabolism in humans" (full text);
 *   Saito 2013, Diabetes Metab J 37:22 "Brown adipose tissue as a regulator of energy expenditure and body fat in
 *   humans" (full text);
 *   Ricciotti and FitzGerald 2011, Arterioscler Thromb Vasc Biol 31:986 "Prostaglandins and inflammation" (full text).
 * The guide is in the README ("Motion of the body: temperature").
 */
import { sample, type Curve, type KeysTrack, type MotionPhase, type Readout, type StreamLane, type Track, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { middle, nearest, pointsOf, resample, route, STEP_DRAWN, type Step } from './paths.ts';

// ---------------------------------------------------------------- the thermostat (OpenStax 24.6; Walter 2016)
/** Core temperature, °C. measured: "The core temperature of the body remains steady at around 36.5–37.5 °C"; "approximately 60 percent of the energy produced is in the form of heat"; "Thermoregulation is an example of negative feedback"; "The hypothalamus in the brain is the master switch that works as a thermostat"; if too high it increases "the circulation of the blood to the surface" and initiates sweating; if below the set point it initiates shivering, "In addition, thyroid hormone will stimulate more energy use and heat production"; thermoneutral for a naked human "an ambient air temperature of around 84 °F" (OpenStax A&P 2e, 24.6 Energy and Heat Balance; https://openstax.org/books/anatomy-and-physiology-2e/pages/24-6-energy-and-heat-balance) */
const CORE_RANGE: [number, number] = [36.5, 37.5], HEAT_SHARE = 0.6, NEUTRAL_F = 84;
/** Heat lost at rest, by each way, %. measured: conduction "about 3 percent", convection "About 15 percent", radiation "About 60 percent", evaporation "at rest, about 20 percent"; "Sweating is the primary means of cooling the body during exercise" (OpenStax A&P 2e, 24.6, as above) */
const LOSS_PCT = { radiation: 60, evaporation: 20, convection: 15, conduction: 3 };
/** The usual set point, and the definitions of fever and of dangerous heat, °C. measured: "The normal human temperature is considered to be 37 °C, but may vary by up to 1 °C in healthy individuals"; fever is "a core temperature of 38.3 °C or higher"; "Hyperthermia above 40 °C appears to carry a high mortality by whatever cause"; "Direct cell death in humans occurs at temperatures of around 41 °C"; pyrogens act on the OVLT, "endogenous pyrogens (e.g. interleukin (IL)-1, IL-6, tumour necrosis factor (TNF)-α)", and "stimulate fever production in the pre-optic area (POA) of the hypothalamus by the second messengers prostaglandin E2 (PGE2), and ceramide" (Walter, Hanna-Jumma, Carraretto and Forni 2016, Crit Care 20:200; https://pmc.ncbi.nlm.nih.gov/articles/PMC4944485/) */
const SET_POINT = 37, FEVER_C = 38.3, DANGER_C = 40, CELL_DEATH_C = 41;

// ---------------------------------------------------------------- sweat (OpenStax 5.3; Baker 2019)
/** Sweat. measured: "approximately 500 mL of sweat (insensible perspiration) are secreted a day"; when warm, sweat glands "will be stimulated by the sympathetic nervous system to produce large amounts of sweat, as much as 0.7 to 1.5 L per hour for an active person"; in the cold "the arterioles constrict to minimize heat loss, particularly in the ends of the digits and tip of the nose ... the skin taking on a whitish hue" (OpenStax A&P 2e, 5.3 Functions of the Integumentary System; https://openstax.org/books/anatomy-and-physiology-2e/pages/5-3-functions-of-the-integumentary-system) */
const INSENSIBLE_ML_DAY = 500, ACTIVE_SWEAT_L_H: [number, number] = [0.7, 1.5];
/** Sweat glands and their nerves. measured: "Humans have ~2–4 million eccrine sweat glands in total"; "An increase in body temperature is sensed by central and skin thermoreceptors and this information is processed by the preoptic area of the hypothalamus"; "Sweat production is stimulated through the release of acetylcholine from nonmyelinated class C sympathetic postganglionic fibers, which binds to muscarinic (subtype 3) receptors"; "The latent heat of vaporization of sweat is 580 kcal of heat per 1 kg of evaporated sweat (2426 J per gram of sweat)" (Baker 2019, Temperature (Austin) 6:211; https://pmc.ncbi.nlm.nih.gov/articles/PMC6773238/). "Postganglionic sympathetic fibers release norepinephrine, except for fibers that project to sweat glands and to blood vessels associated with skeletal muscles, which release ACh" (OpenStax A&P 2e, 15.1 Divisions of the Autonomic Nervous System; https://openstax.org/books/anatomy-and-physiology-2e/pages/15-1-divisions-of-the-autonomic-nervous-system) */
const GLANDS_MILLION = '2–4', LATENT_J_G = 2426;

// ---------------------------------------------------------------- skin blood flow (Low et al. 2020)
/** Skin blood flow. measured: "At rest in thermoneutral environments, blood flow to the skin averages about 250 ml/min and comprises approximately 5% of cardiac output"; it ranges "from near zero with severe cold stress to as high as 5–7 l/min with severe supine passive heating"; reflex vasoconstriction to cold "is entirely dependent on the sympathetic release of transmitters, only 60% of VC is mediated by noradrenaline" (co-transmitters "possibly neuropeptide Y and ATP"); "reflex vasodilation during whole-body heating was mediated through the release of sympathetic co-transmitter(s)" from cholinergic nerves (Low, Jones, Cable, Alexander and Kenney 2020, Eur J Appl Physiol 120:1; https://pmc.ncbi.nlm.nih.gov/articles/PMC6969866/) */
const SKIN_BF_REST_L = 0.25, SKIN_BF_REST_PCT_CO = 5, SKIN_BF_MAX_L = '5–7', VC_NA_PCT = 60;

// ---------------------------------------------------------------- the cold (OpenStax 5.2, 17.4; Carpentier 2018; Saito 2013)
/** Goose bumps. measured: the arrector pili "contracts in response to nerve signals from the sympathetic nervous system, making the external hair shaft 'stand up.' The primary purpose for this is to trap a layer of air to add insulation" (OpenStax A&P 2e, 5.2 Accessory Structures of the Skin; https://openstax.org/books/anatomy-and-physiology-2e/pages/5-2-accessory-structures-of-the-skin) */
const PILI = 'arrector pili';
/** The testes, kept cooler than the core. measured: sperm production "proceeds more efficiently when the testes are kept 2 to 4°C below core body temperature"; "By contracting simultaneously, the dartos and cremaster muscles can elevate the testes in cold weather (or water), moving the testes closer to the body and decreasing the surface area of the scrotum to retain heat. Alternatively, as the environmental temperature increases, the scrotum relaxes" (OpenStax A&P 2e, 27.1 Anatomy and Physiology of the Testicular Reproductive System; https://openstax.org/books/anatomy-and-physiology-2e/pages/27-1-anatomy-and-physiology-of-the-testicular-reproductive-system) */
const TESTIS_BELOW_C: [number, number] = [2, 4];
/** The thyroid. measured: low T3 and T4 "stimulate the release of thyrotropin-releasing hormone (TRH) from the hypothalamus, which triggers secretion of TSH from the anterior pituitary"; T3 and T4 influence "the body's basal metabolic rate"; "This so-called calorigenic effect (calor- = 'heat') raises body temperature" (OpenStax A&P 2e, 17.4 The Thyroid Gland; https://openstax.org/books/anatomy-and-physiology-2e/pages/17-4-the-thyroid-gland) */
const CALORIGENIC = 'calorigenic';
/** Brown fat. measured: "In infants, the predominant interscapular distribution found in small mammals also occurs, but regresses with age and is lost at adulthood"; in adults "the small BAT total tissue mass makes its relative contribution to basal and cold-induced thermogenesis very small" (Carpentier et al. 2018, Front Endocrinol 9:447; https://pmc.ncbi.nlm.nih.gov/articles/PMC6090055/). "UCP1 acts to uncouple oxidative phosphorylation from ATP synthesis, thereby dissipating energy as heat"; "In humans, significant amounts of BAT are present in newborns"; adults exposed "to cold (19℃) with light clothing for 2 hours" show uptake "in the supraclavicular and paraspinal regions" (Saito 2013, Diabetes Metab J 37:22; https://pmc.ncbi.nlm.nih.gov/articles/PMC3579148/) */
const ADULT_BAT_COLD_C = 19, ADULT_BAT_H = 2;

// ---------------------------------------------------------------- fever (OpenStax Microbiology 17.5; OpenStax A&P 21.2)
/** Fever. measured: LPS "may induce the leukocytes to release endogenous pyrogens such as interleukin-1 (IL-1), IL-6, interferon-γ (IFN-γ), and tumor necrosis factor (TNF)"; these "can then lead to the release of prostaglandin E2 (PGE2) from other cells, resetting the hypothalamus to initiate fever"; "During fever, the skin may appear pale due to vasoconstriction"; "The hypothalamus will also stimulate shivering"; "The crisis phase occurs when the fever breaks. The hypothalamus stimulates vasodilation ... The hypothalamus also stimulates sweating"; superantigens can cause "very high, life-threatening fevers in excess of 42 °C" (OpenStax Microbiology, 17.5 Inflammation and Fever; https://openstax.org/books/microbiology/pages/17-5-inflammation-and-fever). "Nonsteroidal anti-inflammatory drugs such as aspirin and ibuprofen relieve pain by inhibiting prostaglandin production" (OpenStax A&P 2e, 21.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/21-2-barrier-defenses-and-the-innate-immune-response). "The clinical efficacy of structurally distinct NSAIDs, all of which share this capacity for prostanoid inhibition, points to the importance of these mediators in the promotion of pain, fever and inflammation" (Ricciotti and FitzGerald 2011, Arterioscler Thromb Vasc Biol 31:986; https://pmc.ncbi.nlm.nih.gov/articles/PMC3081099/) */
const SUPERANTIGEN_C = 42;

// ---------------------------------------------------------------- the time courses (drawn between the cited levels)
/** Too hot: minutes of life: rest, then exercise from START to STOP, then recovery to END; the core's plateau in exercise, °C; how many minutes it takes to get there (its time constant); the core level at which sweating and vasodilation begin, °C; the peak sweat rate (inside OpenStax's 0.7–1.5 L/h) and skin blood flow (under the 5–7 L/min of severe passive heating; in exercise the muscles take much of the cardiac output). Drawn */
const HOT_DRAWN = { start: 5, stop: 60, end: 90, plateau: 38.1, tau: 9, onset: 37.2, sweat: 1.0, flow: 3 };
/** Too cold: minutes of life in the cold room, then the weeks of the thyroid's part (shown in the last stretch); how far the core dips before shivering catches it, °C; the skin blood flow in the cold, L/min (near zero); the cold sensors' and the hypothalamus's levels are not modelled. Drawn */
const COLD_DRAWN = { minutes: 45, weeks: 3, dip: 36.8, held: 36.9, flow: 0.04 };
/** Fever: hours of life: pyrogens at INFECT, set point raised at RAISE to FEVER; the core climbs with a time constant of TAU hours; the set point falls back at BREAK; END. The fever's height, 39 °C, sits between the definition (38.3) and danger (40). Drawn */
const FEVER_DRAWN = { infect: 0.5, raise: 1.2, fever: 39, tau: 0.55, brk: 7, end: 11, sweat: 0.8, flow: 1.6 };
/** How long each state plays, s. Drawn */
const SHOWN_HOT_DRAWN = 40, SHOWN_COLD_DRAWN = 44, SHOWN_FEVER_DRAWN = 44;
/** How long a nerve signal takes on screen to cross the body, s, whatever the length. Drawn: in life a signal takes a fraction of a second, far too fast to see at these time scales */
const SIGNAL_SHOWN_DRAWN = 1.6;
/** Where the sympathetic outflow and the arm's sensory fibres meet the cord: this share of the cord's central canal down from its top; the leg's: this share. Drawn: the atlas does not mark the segments */
const CORD_ARM_DRAWN = 0.18, CORD_SYMP_DRAWN = 0.3, CORD_LEG_DRAWN = 0.82;
/** How far a sweat droplet is drawn rising off the skin before it is gone (evaporated), metres; the places it leaves from on each region. Drawn */
const SWEAT_RISE_DRAWN = 0.03, PORES_DRAWN = { forehead: 6, chest: 10, back: 10, belly: 6 };
/** The skin's tint: flushed and pale, as linear red, green, blue, and how much of it at most. Drawn */
const FLUSH: Vec3 = [1, 0.18, 0.12], PALE: Vec3 = [0.5, 0.62, 0.92], TINT_DRAWN = 0.5;

// ---------------------------------------------------------------- colours of the dots
const WARM: Vec3 = [1, 0.55, 0.15], COLD: Vec3 = [0.35, 0.7, 1], CHOL: Vec3 = [0.3, 1, 0.6], NORAD: Vec3 = [0.95, 0.35, 0.85], MOTOR: Vec3 = [0.65, 1, 0.25], HORMONE: Vec3 = [1, 0.85, 0.3], PYRO: Vec3 = [1, 0.95, 0.2], SWEAT: Vec3 = [0.75, 0.92, 1];
/** dots' radius, metres. Drawn: each stands for a volley of nerve signals, a little sweat or a little cytokine */
const SIG_DRAWN = 0.0045, DROP_DRAWN = 0.0035;

// ---------------------------------------------------------------- helpers
const N = 240;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a || 1)); return u * u * (3 - 2 * u); };
const fmt = (v: number, d = 0) => v.toFixed(d);
const box = (pts: Vec3[], pad: number): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };
/** a value that follows its target with a lag (first order, time constant tau), stepped in small steps from t = 0 */
function lagged(target: (x: number) => number, x0: number, x1: number, tau: number, start: number, n = N): Curve {
  const out: number[] = [], steps = 20; let v = start, x = x0;
  const dx = (x1 - x0) / (n - 1) / steps;
  for (let k = 0; k < n; k++) { if (k) for (let s = 0; s < steps; s++) { x += dx; v += (target(x) - v) * (1 - Math.exp(-dx / tau)); } out.push(v); }
  return out;
}
const read = (c: Curve, t: number) => { const f = clamp(t) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(f)); return c[i] + (c[i + 1] - c[i]) * (f - i); };
/** a cheap, repeatable random number from two integers */
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** the skin, region by region (all of it but the hair and the eyes) */
const SKIN = ['Regions of epicranium.g', 'Auricular region.g', 'Regions of face.g', 'Regions of neck.g', 'Regions of thorax.g', 'Regions of abdomen.g', 'Regions of back.g', 'Regions of perineum.g', 'Regions of upper limb.g', 'Regions of lower limb.g'];

function build(ctx: BodyCtx): BodyState[] | null {
  const raw = pointsOf(ctx, 6000);
  const canal = raw('Central canal');
  if (canal.length < 6 || raw('Hypothalamus').length < 6 || raw('Regions of thorax.g').length < 6) return null;
  const cx = middle(canal)[0];
  /** points by reference; `Tract#r` is one half of a midline mesh (the atlas models a tract as one mesh for both sides) */
  const halves = new Map<string, Float32Array>();
  const P = (ref: string): Float32Array => {
    const m = /#([lr])$/.exec(ref);
    if (!m) return raw(ref);
    let h = halves.get(ref);
    if (!h) { const all = raw(ref.slice(0, -2)), keep: number[] = [], sg = m[1] === 'l' ? 1 : -1; for (let i = 0; i < all.length; i += 3) if ((all[i] - cx) * sg > 0) keep.push(all[i], all[i + 1], all[i + 2]); h = Float32Array.from(keep.length >= 6 ? keep : all); halves.set(ref, h); }
    return h;
  };
  const has = (ref: string) => P(ref).length >= 6;
  const mid = (ref: string) => middle(P(ref));
  const lowest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] < Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const highest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] > Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const atHeight = (ref: string, y: number): Vec3 => { const Q = P(ref); let sx = 0, sy = 0, sz = 0, n = 0; for (let i = 0; i < Q.length; i += 3) if (Math.abs(Q[i + 1] - y) < 0.004) { sx += Q[i]; sy += Q[i + 1]; sz += Q[i + 2]; n++; } return n ? [sx / n, sy / n, sz / n] : nearest(Q, [cx, y, middle(Q)[2]]); };
  const line = (steps: Step[]): Vec3[] => { const kept = steps.filter((s) => ('tube' in s ? has(s.tube) : 'middle' in s ? has(s.middle) : true)); const r = kept.length >= 2 ? route(P, kept) : null; return r ? r.pts : []; };
  const drawn = (...q: Vec3[]): Vec3[] => resample(q, STEP_DRAWN);
  const join = (...parts: Vec3[][]): Vec3[] => { const out: Vec3[] = []; for (const p of parts) for (const q of p) if (!out.length || Math.hypot(q[0] - out[out.length - 1][0], q[1] - out[out.length - 1][1], q[2] - out[out.length - 1][2]) > 1e-5) out.push(q); return out; };

  // ---- landmarks: the hypothalamus, the brainstem, the cord
  const hyp = mid('Hypothalamus');
  const stem = (ref: string): Vec3 => (has(ref) ? [cx, mid(ref)[1], mid(ref)[2]] : hyp);
  const canalTop = highest(canal), canalBot = lowest(canal), cordY = (share: number) => canalTop[1] + (canalBot[1] - canalTop[1]) * share;
  /** from the hypothalamus down the brainstem (drawn) to the top of the cord */
  const brainDown = drawn(hyp, stem('Midbrain'), stem('Pons'), stem('Medulla oblongata'), canalTop);
  /** down the cord to a height, along its central canal */
  const cordDown = (y: number) => line([{ at: canalTop }, { tube: 'Central canal' }, { at: atHeight('Central canal', y) }]);
  /** up the lateral spinothalamic tract of one side from a height, then the brainstem (drawn) to the hypothalamus */
  const upTo = (y: number, s: 'l' | 'r'): Vec3[] => {
    const tract = `Lateral spinothalamic tract#${s}`;
    if (!has('Lateral spinothalamic tract')) return join(drawn(atHeight('Central canal', y), canalTop), drawn(canalTop, stem('Medulla oblongata'), stem('Pons'), stem('Midbrain'), hyp));
    const top = highest(P(tract));
    return join(line([{ at: atHeight(tract, y) }, { tube: tract }, { at: top }]), drawn(top, stem('Medulla oblongata'), stem('Pons'), stem('Midbrain'), hyp));
  };

  // ---- places on the skin
  const T = P('Regions of thorax.g'), tc = middle(T);
  const skinAt = (ref: string, toward: Vec3): Vec3 => (has(ref) ? nearest(P(ref), toward) : nearest(T, toward));
  const armSkin = skinAt('Antebrachial region.g@l', has('Antebrachial region.g@l') ? [mid('Antebrachial region.g@l')[0], mid('Antebrachial region.g@l')[1], mid('Antebrachial region.g@l')[2] + 0.2] : tc);
  const thighSkin = skinAt('Femoral region.g@l', has('Femoral region.g@l') ? [mid('Femoral region.g@l')[0], mid('Femoral region.g@l')[1], mid('Femoral region.g@l')[2] + 0.3] : tc);
  const chestSkin = nearest(T, [cx + 0.08, tc[1] + 0.03, tc[2] + 0.3]);
  const foreheadSkin = has('Regions of epicranium.g') ? nearest(P('Regions of epicranium.g'), [cx, hyp[1] + 0.06, hyp[2] + 0.3]) : [hyp[0], hyp[1] + 0.06, hyp[2] + 0.09] as Vec3;

  // ---- nerve lines
  const yArm = cordY(CORD_ARM_DRAWN), ySymp = cordY(CORD_SYMP_DRAWN), yLeg = cordY(CORD_LEG_DRAWN);
  // sensory: from the skin of the left forearm and thigh into the cord (drawn), across, and up the right spinothalamic tract
  const warmArm = join(drawn(armSkin, [(armSkin[0] + cx) / 2 + 0.03, yArm, (armSkin[2] + atHeight('Central canal', yArm)[2]) / 2], atHeight('Central canal', yArm)), upTo(yArm, 'r'));
  const warmLeg = join(drawn(thighSkin, [(thighSkin[0] + cx) / 2, (thighSkin[1] + yLeg) / 2, thighSkin[2] - 0.03], atHeight('Central canal', yLeg)), upTo(yLeg, 'r'));
  // sympathetic: down the cord to the thoracic outflow, out to the sympathetic trunk (left), then drawn to the skin
  const trunkRef = has('Sympathetic trunk@l') ? 'Sympathetic trunk@l' : '';
  const ganglion = trunkRef ? atHeight(trunkRef, ySymp) : atHeight('Central canal', ySymp);
  const toTrunk = join(brainDown, cordDown(ySymp), drawn(atHeight('Central canal', ySymp), ganglion));
  const bowTo = (a: Vec3, b: Vec3, out: number): Vec3[] => drawn(a, [(a[0] + b[0]) / 2 + out, (a[1] + b[1]) / 2, Math.max(a[2], b[2]) + 0.02], b);
  const sympArm = join(toTrunk, bowTo(ganglion, armSkin, 0.05));
  const sympChest = join(toTrunk, bowTo(ganglion, chestSkin, 0.02));
  const sympLeg = join(toTrunk, trunkRef ? line([{ at: ganglion }, { tube: trunkRef }, { at: atHeight(trunkRef, Math.max(yLeg, lowest(P(trunkRef))[1] + 0.01)) }]) : [], bowTo(trunkRef ? atHeight(trunkRef, Math.max(yLeg, lowest(P(trunkRef))[1] + 0.01)) : ganglion, thighSkin, 0.03));
  // to the forehead: up the cervical sympathetic trunk from the thoracic outflow, then drawn to the skin
  const trunkTop = trunkRef ? highest(P(trunkRef)) : canalTop;
  const sympHead = join(toTrunk, trunkRef ? line([{ at: ganglion }, { tube: trunkRef }, { at: trunkTop }]) : [], drawn(trunkTop, [(trunkTop[0] + foreheadSkin[0]) / 2, foreheadSkin[1] - 0.04, foreheadSkin[2] - 0.02], foreheadSkin));
  // motor (shivering): down the cord to the lumbar segments, out by the femoral nerve to the thigh; both sides
  const shiver = (s: 'l' | 'r'): Vec3[] => {
    const fem = `Femoral nerve@${s}`;
    if (!has(fem)) return join(brainDown, cordDown(yLeg));
    const top = highest(P(fem)), end = lowest(P(fem));
    return join(brainDown, cordDown(yLeg), drawn(atHeight('Central canal', yLeg), top), line([{ at: top }, { tube: fem }, { at: end }]));
  };
  const shiverL = shiver('l'), shiverR = shiver('r');
  // the thyroid axis: hypothalamus to the anterior pituitary (TRH, by the portal vessels: drawn), TSH by the blood to the thyroid (drawn), T3 and T4 out to the body (drawn)
  const pit = has('Adenohypophysis') ? mid('Adenohypophysis') : [hyp[0], hyp[1] - 0.012, hyp[2] + 0.006] as Vec3;
  const thy = has('Thyroid gland') ? mid('Thyroid gland') : [cx, canalTop[1] - 0.06, tc[2] + 0.05] as Vec3;
  const trhTsh = drawn(hyp, pit, [pit[0], (pit[1] + thy[1]) / 2, thy[2] - 0.01], thy);
  const t3Out = [drawn(thy, [cx + 0.02, tc[1] + 0.05, tc[2]], [chestSkin[0], tc[1] - 0.05, tc[2]]), drawn(thy, [cx - 0.03, tc[1], tc[2]], [cx - 0.06, thighSkin[1] + 0.05, thighSkin[2] - 0.05])];
  // pyrogens: from a site of infection (drawn: in the chest) by the blood up the neck to the hypothalamus (drawn)
  const neck = has('Regions of neck.g') ? mid('Regions of neck.g') : [cx, canalTop[1] - 0.02, tc[2]] as Vec3;
  const infection: Vec3 = [cx + 0.05, tc[1] + 0.02, tc[2]];
  const pyroLine = drawn(infection, [cx + 0.03, neck[1] - 0.03, neck[2] + 0.01], [cx + 0.02, neck[1] + 0.03, neck[2]], hyp);
  const pyroLine2 = drawn([cx - 0.06, tc[1] - 0.04, tc[2]], [cx - 0.03, neck[1] - 0.03, neck[2] + 0.01], [cx - 0.02, neck[1] + 0.03, neck[2]], hyp);

  // ---- sweat pores: places on the skin, and the way out of it there
  const pores: { at: Vec3; out: Vec3 }[] = [];
  const addPores = (ref: string, n: number, keep: (p: Vec3) => boolean, centre: (p: Vec3) => Vec3, seed: number) => {
    if (!has(ref)) return;
    const Q = P(ref), cand: Vec3[] = [];
    for (let i = 0; i < Q.length; i += 3) { const p: Vec3 = [Q[i], Q[i + 1], Q[i + 2]]; if (keep(p)) cand.push(p); }
    for (let k = 0; k < n && cand.length; k++) {
      const p = cand[Math.floor(hash(seed, k) * cand.length)], c = centre(p), d: Vec3 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], L = Math.hypot(...d) || 1;
      pores.push({ at: p, out: [d[0] / L, d[1] / L, d[2] / L] });
    }
  };
  const axis = (p: Vec3): Vec3 => [cx, p[1], tc[2]];
  const head = has('Regions of epicranium.g') ? middle(P('Regions of epicranium.g')) : hyp;
  addPores('Frontal region', PORES_DRAWN.forehead, () => true, () => [head[0], head[1] - 0.04, head[2] - 0.04], 1);
  addPores('Regions of thorax.g', PORES_DRAWN.chest, (p) => p[2] > tc[2] + 0.02, axis, 2);
  addPores('Regions of back.g', PORES_DRAWN.back, (p) => p[2] < tc[2] - 0.02, axis, 3);
  addPores('Regions of abdomen.g', PORES_DRAWN.belly, (p) => p[2] > tc[2], axis, 4);
  const poreLanes = pores.map((q) => ({ points: [[q.at[0] + q.out[0] * 0.002, q.at[1] + q.out[1] * 0.002, q.at[2] + q.out[2] * 0.002], [q.at[0] + q.out[0] * SWEAT_RISE_DRAWN, q.at[1] + q.out[1] * SWEAT_RISE_DRAWN + 0.01, q.at[2] + q.out[2] * SWEAT_RISE_DRAWN]] as Vec3[], times: [0, 1] }));
  /** sweat droplets: each pore lets one go now and then, more often the higher the sweat rate (a share of its peak) */
  const sweatTrack = (rate: (t: number) => number, shown: number): Track | null => {
    const life = 1.4 / shown, lanes: StreamLane[] = [];
    poreLanes.forEach((l, i) => {
      const pulses: [number, number][] = [];
      for (let k = 0, t = hash(i, 9) * 0.02; t + life <= 1; k++, t += 0.9 / shown) if (hash(i, k) < rate(t) * 0.9) pulses.push([t, t + life]);
      if (pulses.length) lanes.push({ ...l, pulses, train: 1, trail: 0, colors: [SWEAT] });
    });
    return lanes.length ? { kind: 'stream', name: 'Sweat leaving the skin and evaporating (a few places drawn; in life 2–4 million glands)', colors: [SWEAT], radius: DROP_DRAWN, minPx: 4, lanes, xray: false, brightness: 1.3 } : null;
  };
  /** nerve signals (or hormone, or cytokine) as pulses along lines, sent every `step` (a share of t) between moments a and b, grouped into one legend entry */
  const sig = (shown: number) => SIGNAL_SHOWN_DRAWN / shown;
  const signals = (name: string, c: Vec3, lines: Vec3[][], windows: [number, number, number][], shown: number, radius = SIG_DRAWN): Track | null => {
    const dur = sig(shown), lanes: StreamLane[] = [];
    lines.forEach((pts, j) => {
      if (pts.length < 2) return;
      const pulses: [number, number][] = [];
      for (const [a, b, step] of windows) for (let u = a + j * step * 0.37; u + dur <= Math.min(1, b + dur); u += step) pulses.push([u, Math.min(1, u + dur)]);
      if (!pulses.length) return;
      const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
      lanes.push({ points: pts, times: cum, pulses, train: 3, trail: 0.004, colors: [c] });
    });
    return lanes.length ? { kind: 'stream', name, colors: [c], radius, minPx: 6, lanes, brightness: 1.4 } : null;
  };
  /** the skin's colour over t: flushed by f(t), pale by p(t) (0 to 1); as keys on every region of skin (no shader slot) */
  const skinTracks = (f: (t: number) => number, p: (t: number) => number): KeysTrack[] => {
    const keys = Array.from({ length: 41 }, (_, k) => { const t = k / 40, a = f(t), b = p(t), c = a >= b ? FLUSH : PALE; return { at: t, color: c, tint: TINT_DRAWN * Math.max(a, b), ease: 'linear' as const }; });
    // (where flushing hands over to pallor, the colour jumps only when the tint is nought)
    return SKIN.map((part) => ({ kind: 'keys', part, keys }));
  };
  const steady = (label: string, unit: string, text: string): Readout => ({ label, unit, text });
  const headBox = box([hyp, canalTop, foreheadSkin, pit, thy, chestSkin], 0.1), wholeBox = box([foreheadSkin, thighSkin, armSkin, chestSkin, [cx - 0.2, tc[1], tc[2]]], 0.12);
  const front: Vec3 = [0.25, 0.1, 1], side: Vec3 = [1, 0.1, 0.35];
  const shared = `The skin is this body's own, tinted as one (its regions share one material): in life the hands, feet, ears and nose change colour most. The nerve lines are drawn through the atlas's hypothalamus, brainstem, central canal, lateral spinothalamic tract, sympathetic trunk and femoral nerve, with drawn links to the skin; one side is drawn, in life both. Each nerve dot stands for a volley of signals and takes ${SIGNAL_SHOWN_DRAWN} s on screen to cross the body, far slower than life.`;
  const states: BodyState[] = [];

  // ================================================================ 01 too hot: exercise
  {
    const H = HOT_DRAWN, shown = SHOWN_HOT_DRAWN, min = (m: number) => m / H.end;
    const work = (m: number) => (m >= H.start && m < H.stop ? 1 : 0);
    const core = lagged((m) => SET_POINT + (H.plateau - SET_POINT) * work(m), 0, H.end, H.tau, SET_POINT);
    const drive = (t: number) => clamp((read(core, t) - H.onset) / (H.plateau - 0.15 - H.onset));       // effectors, by how far the core is above their onset (drawn)
    const sweat = sample((t) => INSENSIBLE_ML_DAY / 24000 + (H.sweat - INSENSIBLE_ML_DAY / 24000) * drive(t), N);
    const flow = sample((t) => SKIN_BF_REST_L + (H.flow - SKIN_BF_REST_L) * drive(t), N);
    const tracks: Track[] = [...skinTracks((t) => drive(t), () => 0)];
    const sw = sweatTrack((t) => drive(t), shown); if (sw) tracks.push(sw);
    const on = (a: number, b: number) => [min(a), min(b)];
    const w1 = on(H.start + 2, H.stop + 10), [a1, b1] = w1;
    const sens = signals('Warm sensors: skin and core (sensory) up to the preoptic hypothalamus', WARM, [warmArm, warmLeg], [[a1, b1, 0.06]], shown); if (sens) tracks.push(sens);
    const [a2, b2] = on(H.start + 8, H.stop + 12);
    const chol = signals('Sympathetic cholinergic: to the sweat glands (acetylcholine, M3) and the skin\'s vessels (active vasodilation)', CHOL, [sympArm, sympChest, sympHead, sympLeg], [[a2, b2, 0.05]], shown); if (chol) tracks.push(chol);
    tracks.push({ kind: 'trace', title: 'Core temperature', x: { label: 'Time', unit: 'min', min: 0, max: H.end }, y: { label: 'core', unit: '°C', min: 36.4, max: 40.4 }, height: 82, drawn: true,
      series: [{ name: 'Core (drawn)', color: '#f08a50', values: core }, { name: 'Set point', color: '#9aa0a8', values: sample(() => SET_POINT, 8) }],
      marks: [{ y: DANGER_C, label: `${DANGER_C} °C: dangerous` }], spans: [{ from: CORE_RANGE[0], to: CORE_RANGE[1], label: 'normal' }], times: [{ x: H.start, label: 'exercise' }, { x: H.stop, label: 'stop' }] });
    tracks.push({ kind: 'trace', title: 'Sweat rate and skin blood flow', x: { label: 'Time', unit: 'min', min: 0, max: H.end }, y: { label: 'L/h · L/min', unit: '', min: 0, max: 3.5 }, height: 76, drawn: true,
      series: [{ name: 'Sweat, L/h (drawn)', color: '#8fd3ff', values: sweat }, { name: 'Skin blood flow, L/min (drawn)', color: '#ff6b5a', values: flow }],
      marks: [{ y: SKIN_BF_REST_L, label: `${SKIN_BF_REST_L * 1000} mL/min at rest` }], spans: [{ from: ACTIVE_SWEAT_L_H[0], to: ACTIVE_SWEAT_L_H[1], label: 'sweat, active' }] });
    const watts = sweat.map((v) => (v * 1000 * LATENT_J_G) / 3600);
    tracks.push({ kind: 'readout', items: [
      { label: 'Core', unit: '°C', values: core, digits: 1 }, { label: 'Sweat', unit: 'L/h', values: sweat, digits: 2 }, { label: 'Skin blood flow', unit: 'L/min', values: flow, digits: 2 },
      { label: 'Heat carried off if all the sweat evaporates', unit: 'W', values: watts },
      steady('Set point', '°C', String(SET_POINT)), steady('Normal core', '°C', `${CORE_RANGE[0]}–${CORE_RANGE[1]}`), steady('Sweat when active', 'L/h', `${ACTIVE_SWEAT_L_H[0]}–${ACTIVE_SWEAT_L_H[1]}`),
      steady('Sweat unnoticed', 'mL/day', String(INSENSIBLE_ML_DAY)), steady('Eccrine sweat glands', 'million', GLANDS_MILLION), steady('Heat to evaporate sweat', 'J/g', String(LATENT_J_G)),
      steady('Skin blood flow at rest', 'mL/min', `${SKIN_BF_REST_L * 1000} (about ${SKIN_BF_REST_PCT_CO} % of cardiac output)`), steady('Skin blood flow, severe heating', 'L/min', SKIN_BF_MAX_L),
      steady('Energy of metabolism that becomes heat', '%', String(HEAT_SHARE * 100)),
    ], note: `The normal range and the 60 % are OpenStax's (24.6); the sweat rates, OpenStax's (5.3); the glands and the 2426 J/g, Baker's (2019); the skin blood flows, Low et al.'s (2020). The core, the sweat rate and the skin blood flow over time are drawn between those levels; the heat carried off is worked out here (sweat rate × 2426 J/g), and in life not all sweat evaporates.` });
    const phases: MotionPhase[] = [
      { at: 0, name: 'At the set point', text: `At rest in a comfortable room the core sits near its set point, ${SET_POINT} °C (normal ${CORE_RANGE[0]}–${CORE_RANGE[1]} °C). The skin gets about ${SKIN_BF_REST_L * 1000} mL of blood a minute, some ${SKIN_BF_REST_PCT_CO} % of the cardiac output (the blood-round-the-body motion uses a different table, OpenStax 20.3, which gives the skin about 500 mL/min: published resting figures for a thermoneutral room range this widely), and about ${INSENSIBLE_ML_DAY} mL of sweat a day leaves unnoticed. At rest most heat leaves by radiation (${LOSS_PCT.radiation} %), then evaporation (${LOSS_PCT.evaporation} %), convection (${LOSS_PCT.convection} %) and conduction (${LOSS_PCT.conduction} %).`, frame: wholeBox, from: front },
      { at: min(H.start), name: 'Exercise: muscles make heat', text: `Working muscles burn more fuel. About ${HEAT_SHARE * 100} % of its energy is lost as heat already in making ATP, and more as the muscle uses it: only a fifth to a quarter ends up as work, and the rest, three-quarters or more, is heat. The blood carries it round, and the core temperature rises above the set point: the error that the hypothalamus will act on (negative feedback).`, deeper: 'µ:atp' },
      { at: min(H.start + 4), name: 'Warm sensors signal the hypothalamus', text: 'Warm thermoreceptors (free nerve endings in the skin) and warm-sensitive neurons in the core and the brain itself fire faster. Their signals climb the cord and the brainstem to the preoptic area of the hypothalamus, the thermostat, which compares the core with its set point.', frame: box([hyp, armSkin, thighSkin, canalTop], 0.06), from: front, deeper: 'µ:skin' },
      { at: min(H.start + 10), name: 'Sweating: cooling by evaporation', text: `The hypothalamus drives the sympathetic outflow to the ${GLANDS_MILLION} million eccrine sweat glands. Unusually for a sympathetic nerve, the postganglionic fibres (thin, unmyelinated C fibres) release acetylcholine, onto M3 muscarinic receptors. Sweat rises to ${ACTIVE_SWEAT_L_H[0]}–${ACTIVE_SWEAT_L_H[1]} L an hour in an active person; each gram that evaporates takes ${LATENT_J_G} J of heat with it. In humid air less evaporates and it cools less.`, frame: box([foreheadSkin, chestSkin, [cx, tc[1] - 0.12, tc[2]]], 0.1), from: front, deeper: 'µ:skin' },
      { at: min(H.start + 16), name: 'Skin flushes: vasodilation', text: `Sympathetic cholinergic nerves (their co-transmitters, not noradrenaline) open the arterioles of the dermis: active vasodilation. Warm blood is shifted from the core to the skin, which reddens and gives off heat by radiation and convection. Skin blood flow can rise from ${SKIN_BF_REST_L * 1000} mL/min to ${SKIN_BF_MAX_L} L/min in severe heating; here a drawn ${H.flow} L/min, since working muscle needs much of the cardiac output too. In a man the scrotum relaxes in the heat and the testes hang further from the core, with more surface to lose heat; in the spermatic cord the pampiniform plexus, a net of veins round the testicular artery, cools the incoming arterial blood by countercurrent exchange; with the heat lost through the thin scrotal skin, this helps keep the testes ${TESTIS_BELOW_C[0]}–${TESTIS_BELOW_C[1]} °C below the core.`, frame: wholeBox, from: front, deeper: 'µ:vessels' },
      { at: min(H.start + 30), name: 'A new balance', text: `Heat lost now matches heat made, and the core holds a little above the set point while the exercise lasts (here a drawn ${H.plateau} °C). Above ${DANGER_C} °C hyperthermia carries a high mortality, whatever its cause.`, frame: headBox, from: side, deeper: 'Hypothalamus' },
      { at: min(H.stop), name: 'Back to the set point', text: 'The exercise stops: less heat is made, the core falls back towards the set point, and as the error shrinks the hypothalamus withdraws the sweating and the flushing. Negative feedback: the response removes its own stimulus.', frame: wholeBox, from: front },
    ];
    states.push({ key: 'hot', name: 'Too hot (exercise)', motion: {
      kind: 'schematic', seconds: H.end * 60, shown, loop: true, span: 'Exercise in a warm room and recovery',
      scale: `Rest ${H.start} min, exercise ${H.stop - H.start} min, recovery ${H.end - H.stop} min (all drawn). Every nerve signal is drawn as dots taking ${SIGNAL_SHOWN_DRAWN} s on screen, which in life take a fraction of a second; each sweat droplet is shown for 1.4 s.`,
      note: `Schematic. The order of events and the pathways are OpenStax's (24.6, 5.3) and Baker's (2019); the levels on the graphs are cited (see the numbers), the curves between them drawn. ${shared}`,
      phases, tracks,
    } });
  }

  // ================================================================ 02 too cold
  {
    const C = COLD_DRAWN, shown = SHOWN_COLD_DRAWN, weekS = 7 * 86400;
    // the clock: the cold room in the first 80 % of the screen time, the weeks of the thyroid's part in the last 20 % (uneven)
    const split = 0.8, minOf = (t: number) => (t <= split ? (t / split) * C.minutes : C.minutes), at = (m: number) => (m / C.minutes) * split;
    const cool = (t: number) => ss(at(1), at(8), t);                                   // the skin cools: the sensors' drive (drawn)
    const vc = (t: number) => ss(at(5), at(10), t);                                    // vasoconstriction (drawn)
    const shiv = (t: number) => ss(at(18), at(22), t) * (1 - 0.5 * ss(split, 1, t));    // shivering: less once the thyroid has raised heat production (drawn)
    const core = sample((t) => { const m = minOf(t); return SET_POINT - (SET_POINT - C.dip) * ss(4, 18, m) + (C.held - C.dip) * ss(20, 32, m); }, N);
    const flow = sample((t) => SKIN_BF_REST_L - (SKIN_BF_REST_L - C.flow) * vc(t), N);
    const shivering = sample((t) => 100 * shiv(t), N);
    const tracks: Track[] = [...skinTracks(() => 0, (t) => 0.3 * cool(t) + 0.7 * vc(t))];
    const s1 = signals('Cold sensors: skin (sensory) up to the preoptic hypothalamus', COLD, [warmArm, warmLeg], [[at(2), split, 0.05]], shown); if (s1) tracks.push(s1);
    const s2 = signals(`Sympathetic noradrenergic: the skin's arterioles constrict; the ${PILI} muscles contract`, NORAD, [sympArm, sympChest, sympHead, sympLeg], [[at(6), split, 0.05], [split, 1, 0.1]], shown); if (s2) tracks.push(s2);
    const s3 = signals('Motor signals to skeletal muscle: shivering', MOTOR, [shiverL, shiverR], [[at(18), split, 0.018], [split, 1, 0.05]], shown); if (s3) tracks.push(s3);
    const s4 = signals('TRH, TSH (drawn by the blood) and thyroid hormone (T3, T4) out to the body', HORMONE, [trhTsh, ...t3Out], [[split + 0.01, 1, 0.045]], shown); if (s4) tracks.push(s4);
    const xCold = { label: `Time: ${C.minutes} min, then ${C.weeks} weeks`, unit: '', min: 0, max: 1 };
    tracks.push({ kind: 'trace', title: 'Core temperature', x: xCold, y: { label: 'core', unit: '°C', min: 35.5, max: 38 }, height: 72, drawn: true,
      series: [{ name: 'Core (drawn)', color: '#7fc4ff', values: core }, { name: 'Set point', color: '#9aa0a8', values: sample(() => SET_POINT, 8) }], spans: [{ from: CORE_RANGE[0], to: CORE_RANGE[1], label: 'normal' }], times: [{ x: split, label: 'weeks' }] });
    tracks.push({ kind: 'trace', title: 'Skin blood flow', x: xCold, y: { label: 'flow', unit: 'L/min', min: 0, max: 0.3 }, height: 62, drawn: true,
      series: [{ name: 'Skin blood flow (drawn)', color: '#ff6b5a', values: flow }], marks: [{ y: SKIN_BF_REST_L, label: `${SKIN_BF_REST_L * 1000} mL/min at rest` }] });
    tracks.push({ kind: 'trace', title: 'Shivering', x: xCold, y: { label: 'drawn', unit: '% of its peak', min: 0, max: 110 }, height: 56, drawn: true,
      series: [{ name: 'Shivering (drawn)', color: '#a6ff40', values: shivering }] });
    tracks.push({ kind: 'readout', items: [
      { label: 'Core', unit: '°C', values: core, digits: 1 }, { label: 'Skin blood flow', unit: 'L/min', values: flow, digits: 2 }, { label: 'Shivering', unit: '% of its peak (drawn)', values: shivering },
      steady('Set point', '°C', String(SET_POINT)), steady('Skin blood flow at rest', 'mL/min', String(SKIN_BF_REST_L * 1000)), steady('Skin blood flow, severe cold', '', 'near zero'),
      steady('Reflex vasoconstriction by noradrenaline', '%', `${VC_NA_PCT} (the rest by co-transmitters)`), steady('Comfortable naked', '°F', `about ${NEUTRAL_F} (${fmt((NEUTRAL_F - 32) / 1.8, 0)} °C)`),
      steady('Brown fat in this adult body', '', 'none drawn: an infant\'s, between the shoulder blades'),
    ], note: `Skin blood flows and the share by noradrenaline: Low et al. (2020). The comfortable temperature: OpenStax 24.6 (its °C worked out here). The core, the flow and the shivering over time are drawn; the shivering is shown as a share of its own peak, with no number.` });
    const phases: MotionPhase[] = [
      { at: 0, name: 'A cold room: the skin cools', text: `Below about ${NEUTRAL_F} °F (${fmt((NEUTRAL_F - 32) / 1.8, 0)} °C) a naked body loses more heat than it makes at rest. The skin cools first; the core, for now, is still at its set point (${SET_POINT} °C).`, frame: wholeBox, from: front },
      { at: at(2), name: 'Cold sensors signal the hypothalamus', text: 'Cold thermoreceptors in the skin fire faster; their signals climb the cord and the brainstem to the preoptic hypothalamus, which turns on heat conservation before the core has fallen far.', frame: box([hyp, armSkin, thighSkin, canalTop], 0.06), from: front, deeper: 'µ:skin' },
      { at: at(6), name: 'Vasoconstriction: the skin pales', text: `Sympathetic nerves constrict the arterioles of the skin: about ${VC_NA_PCT} % of the effect is noradrenaline, the rest co-transmitters (perhaps neuropeptide Y and ATP). Skin blood flow falls from ${SKIN_BF_REST_L * 1000} mL/min towards zero, most in the fingers, toes and tip of the nose, which turn whitish; warm blood is kept in the core, so less heat reaches the surface. Too long and too cold, and the skin itself can freeze (frostbite).`, frame: wholeBox, from: front, deeper: 'µ:vessels' },
      { at: at(12), name: 'Goose bumps', text: `The same sympathetic outflow contracts the ${PILI} muscles, smooth muscle at each hair follicle: the hairs stand up, which in furred animals traps a layer of insulating air (in people, with sparse body hair, it adds almost none), and the skin puckers into goose bumps. In a man the cold also draws the testes up: the cremaster (skeletal muscle on the spermatic cord) and the dartos (smooth muscle under the skin of the scrotum) contract together, holding them against the body and wrinkling the scrotum to shrink the surface that loses heat. Sperm are made best ${TESTIS_BELOW_C[0]}–${TESTIS_BELOW_C[1]} °C below the core, so the scrotum works as a thermostat of its own.`, deeper: 'µ:skin' },
      { at: at(18), name: 'Shivering', text: 'The core has begun to fall. Through the brainstem and the motor neurons of the cord, the hypothalamus drives involuntary, rhythmic contraction of skeletal muscle (here the thigh, by the femoral nerve): the body uses more energy and makes more heat, and the core is brought back up.', frame: box([shiverL[shiverL.length - 1], shiverR[shiverR.length - 1], canalTop], 0.08), from: front, deeper: 'µ:muscle' },
      { at: at(26), name: 'Brown fat (mainly infants)', text: `Non-shivering heat: sympathetic nerves release noradrenaline onto brown fat, whose mitochondria carry UCP1, which lets protons back across the inner membrane without making ATP, so the energy leaves as heat. A newborn has much of it, between the shoulder blades; it regresses with age and an adult keeps only small deposits (at the base of the neck and beside the spine, seen in people cooled to ${ADULT_BAT_COLD_C} °C for ${ADULT_BAT_H} h), too little to matter much. This adult body has none drawn.`, deeper: 'µ:atp' },
      { at: split, name: 'Over weeks: the thyroid', text: `In a lasting cold, TRH from the hypothalamus releases TSH from the anterior pituitary, and the thyroid's T3 and T4 raise the basal metabolic rate: their ${CALORIGENIC} effect makes more heat in every cell. This is slow (the ${C.weeks} weeks here are drawn), and is shown far faster than the rest.`, frame: headBox, from: front, deeper: 'Thyroid gland' },
    ];
    states.push({ key: 'cold', name: 'Too cold', motion: {
      kind: 'schematic', seconds: C.minutes * 60 + C.weeks * weekS, shown, loop: true, uneven: true, span: 'A cold room, then a lasting cold',
      scale: `The first ${C.minutes} min (drawn) are shown in ${fmt(shown * split, 0)} s; then ${C.weeks} weeks (drawn) of the thyroid's part in ${fmt(shown * (1 - split), 0)} s. Every nerve signal is drawn as dots taking ${SIGNAL_SHOWN_DRAWN} s on screen, in life a fraction of a second.`,
      note: `Schematic. The order of events: OpenStax 24.6, 5.2, 5.3 and 17.4; vasoconstriction, Low et al. 2020; brown fat, Carpentier et al. 2018 and Saito 2013. The core's dip and recovery, the timing of each response and the length of the thyroid's part are drawn. Shivering is shown as motor signals to the thigh muscles, which lie under the skin and are not moved: in life they shake, far too fast and too small to draw at this scale. The ${PILI} muscles are microscopic: see them under the microscope. ${shared}`,
      phases, tracks,
    } });
  }

  // ================================================================ 03 fever
  {
    const F = FEVER_DRAWN, shown = SHOWN_FEVER_DRAWN, hr = (h: number) => h / F.end;
    const setPoint = sample((t) => { const h = t * F.end; return SET_POINT + (F.fever - SET_POINT) * ss(F.raise, F.raise + 0.25, h) * (1 - ss(F.brk, F.brk + 0.3, h)); }, N);
    const core = lagged((h) => read(setPoint, h / F.end), 0, F.end, F.tau, SET_POINT);
    const err = (t: number) => read(setPoint, t) - read(core, t);           // + : too cold for the new set point; − : too warm
    const chill = (t: number) => clamp(err(t) / 0.8), heat = (t: number) => clamp(-err(t) / 0.6);
    const sweat = sample((t) => INSENSIBLE_ML_DAY / 24000 + (F.sweat - INSENSIBLE_ML_DAY / 24000) * heat(t), N);
    const flow = sample((t) => SKIN_BF_REST_L + (F.flow - SKIN_BF_REST_L) * heat(t) - (SKIN_BF_REST_L - COLD_DRAWN.flow) * chill(t), N);
    const tracks: Track[] = [...skinTracks((t) => heat(t), (t) => chill(t))];
    const sw = sweatTrack((t) => heat(t), shown); if (sw) tracks.push(sw);
    const py = signals('Pyrogens: IL-1, IL-6, TNF from white cells, carried by the blood to the hypothalamus (line drawn)', PYRO, [pyroLine, pyroLine2], [[hr(F.infect), hr(F.raise + 0.4), 0.025]], shown, SIG_DRAWN * 1.1); if (py) tracks.push(py);
    // chills: vasoconstriction and shivering while the core is below the new set point; crisis: dilation and sweating
    const winOf = (f: (t: number) => number, lvl: number): [number, number] => { let a = -1, b = -1; for (let k = 0; k <= 200; k++) { const t = k / 200; if (f(t) > lvl) { if (a < 0) a = t; b = t; } } return [Math.max(0, a), Math.max(a + 0.02, b)]; };
    const [c0, c1] = winOf(chill, 0.25), [h0, h1] = winOf(heat, 0.25);
    const n1 = signals('Sympathetic noradrenergic: the skin\'s arterioles constrict (pale, cold skin)', NORAD, [sympArm, sympChest, sympHead, sympLeg], [[c0, c1, 0.05]], shown); if (n1) tracks.push(n1);
    const m1 = signals('Motor signals to skeletal muscle: shivering (the chills)', MOTOR, [shiverL, shiverR], [[c0 + 0.01, c1, 0.02]], shown); if (m1) tracks.push(m1);
    const ch = signals('Sympathetic cholinergic: sweating and vasodilation (the crisis)', CHOL, [sympArm, sympChest, sympHead, sympLeg], [[h0, h1, 0.05]], shown); if (ch) tracks.push(ch);
    tracks.push({ kind: 'trace', title: 'Set point and core temperature', x: { label: 'Time', unit: 'h', min: 0, max: F.end }, y: { label: 'temperature', unit: '°C', min: 36.4, max: 41 }, height: 92, drawn: true,
      series: [{ name: 'Set point (drawn)', color: '#c8a0ff', values: setPoint }, { name: 'Core (drawn)', color: '#f08a50', values: core }],
      marks: [{ y: FEVER_C, label: `${FEVER_C} °C: fever` }, { y: DANGER_C, label: `${DANGER_C} °C: dangerous` }], spans: [{ from: CORE_RANGE[0], to: CORE_RANGE[1], label: 'normal' }] });
    tracks.push({ kind: 'readout', items: [
      { label: 'Set point', unit: '°C', values: setPoint, digits: 1 }, { label: 'Core', unit: '°C', values: core, digits: 1 }, { label: 'Core minus set point', unit: '°C', values: sample((t) => -err(t), N), digits: 1, sign: true },
      { label: 'Sweat', unit: 'L/h', values: sweat, digits: 2 }, { label: 'Skin blood flow', unit: 'L/min', values: flow, digits: 2 },
      steady('Fever', '°C', `${FEVER_C} or higher`), steady('High mortality above', '°C', String(DANGER_C)), steady('Cells die at about', '°C', String(CELL_DEATH_C)), steady('Superantigen fevers can pass', '°C', String(SUPERANTIGEN_C)),
    ], note: `The definitions of fever and danger and the cell-death temperature are Walter et al.'s (2016); the superantigen fevers, OpenStax Microbiology (17.5). The set point, the core, the sweat and the skin blood flow over time are drawn: the core follows the set point with a drawn lag, and the responses follow the gap between them.` });
    const phases: MotionPhase[] = [
      { at: 0, name: 'Infection: pyrogens released', text: 'Microbes, or their products such as the lipopolysaccharide (LPS) of gram-negative bacteria (exogenous pyrogens), make white cells such as macrophages release endogenous pyrogens: the cytokines IL-1, IL-6 and TNF (and interferon-γ). The blood carries them to the brain.', frame: box([infection, hyp, neck], 0.08), from: front, deeper: 'µ:whitecells' },
      { at: hr(F.raise), name: 'PGE2 raises the set point', text: `At the edge of the brain (the OVLT, by the third ventricle) the cytokines lead to prostaglandin E2, which acts on the preoptic hypothalamus and raises its set point (here to a drawn ${F.fever} °C). Aspirin and ibuprofen block prostaglandin synthesis, which is how they bring a fever down.`, frame: headBox, from: side, deeper: 'Hypothalamus' },
      { at: hr(F.raise + 0.25), name: 'Chills: the core climbs', text: 'The core, at first still near 37 °C, is now below the new set point, so the body acts as if it were cold: the skin\'s arterioles constrict (pale, cold skin), the person feels cold and shivers (the chills), and heat is gained until the core reaches the new set point.', frame: wholeBox, from: front, deeper: 'µ:muscle' },
      { at: hr(F.raise + 3 * F.tau + 0.4), name: 'Plateau: the fever holds', text: `The core has reached the set point: heat made matches heat lost again, now at ${F.fever} °C, and the chills stop. Fever is a core of ${FEVER_C} °C or more; the heat helps the defences (white cells work harder, many microbes grow best at lower temperatures). Above ${DANGER_C} °C it does harm.`, frame: headBox, from: side },
      { at: hr(F.brk), name: 'Crisis: the fever breaks', text: 'The pyrogens are cleared (or an antipyretic blocks PGE2 synthesis), and the set point drops back to 37 °C. Now the core is too warm for the set point: the skin flushes (vasodilation) and sweating soaks it, and heat pours out. This is the crisis.', frame: wholeBox, from: front, deeper: 'µ:skin' },
      { at: hr(F.brk + 3 * F.tau + 0.6), name: 'Back to normal', text: `The core is back at its set point (${SET_POINT} °C), and the sweating and flushing fade: a thermostat that worked throughout, round a set point that moved.`, frame: wholeBox, from: front },
    ];
    states.push({ key: 'fever', name: 'Fever', motion: {
      kind: 'schematic', seconds: F.end * 3600, shown, loop: true, span: 'One fever, rise to crisis',
      scale: `The hours are drawn: a fever's course varies from hours to days. Every nerve signal is drawn as dots taking ${SIGNAL_SHOWN_DRAWN} s on screen, in life a fraction of a second; each cytokine dot stands for much cytokine.`,
      note: `Schematic. The sequence (pyrogens, PGE2, a raised set point; chills while the core climbs; a plateau; the crisis) is OpenStax Microbiology's (17.5) and Walter et al.'s (2016); the levels are cited, the time course and the height of this fever are drawn. ${shared}`,
      phases, tracks,
    } });
  }
  return states;
}

export const thermo: BodyMotion = {
  key: 'thermo', title: 'Temperature: hot, cold and fever',
  study: ['skin'], organs: [],
  // the hypothalamus, cord and nerves (the nervous file, loaded by the opening view), and the thyroid and pituitary (the small endocrine file)
  needs: ['Regions of thorax.g', 'Hypothalamus', 'Central canal', 'Sympathetic trunk', 'Femoral nerve', 'Thyroid gland', 'Adenohypophysis'],
  build,
};
