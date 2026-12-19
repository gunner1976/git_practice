/**
 * How the body holds its blood pressure, on the whole body (the organ "Blood pressure control", and the Circulatory
 * view's quiz topic). Three states:
 *   01 Standing up: the baroreflex      seconds. Pressure falls as blood pools in the legs; the carotid sinus and the
 *                                      aortic arch fire less; the medulla (nucleus of the solitary tract) lets go of
 *                                      the sympathetic outflow and withdraws the vagus; the SA node speeds up, the
 *                                      ventricle contracts harder, the arterioles and the veins narrow; pressure comes
 *                                      back. MAP = CO × TPR is shown live.
 *   02 A rise in pressure               seconds, the same machinery the other way: more firing, more vagus, less
 *                                      sympathetic drive, a slower heart and wider arterioles.
 *   03 Low blood volume: RAAS and ADH   minutes to hours. The juxtaglomerular apparatus releases renin; renin cuts
 *                                      angiotensinogen (made by the liver) to angiotensin I; ACE on the endothelium of
 *                                      the lungs makes angiotensin II; angiotensin II narrows arterioles, drives
 *                                      aldosterone from the zona glomerulosa of the adrenal cortex and ADH from the
 *                                      posterior pituitary, and the kidney keeps salt and water.
 *
 * What is this body's and what is drawn, said in every state:
 *  - the vessels, the nerves (glossopharyngeal, vagus, sympathetic trunk), the brainstem nuclei (nucleus of the solitary
 *    tract, nucleus ambiguus, dorsal motor nucleus of the vagus), the SA node, the kidneys, liver, lungs, adrenal glands
 *    and posterior pituitary are the atlas's own meshes, followed along their centre lines (paths.ts);
 *  - the carotid sinus itself is not a mesh: its place is drawn where the internal carotid artery leaves the common
 *    carotid. Arterioles, the juxtaglomerular apparatus, the macula densa and ACE on the pulmonary endothelium are
 *    microscopic: each is a drawn mark at the organ it belongs to;
 *  - the numbers: blood pressure, heart rate and stroke volume over time are drawn examples that stay inside published
 *    limits; mean arterial pressure, cardiac output and total peripheral resistance are COMPUTED from them live, by
 *    MAP = DP + ⅓(SP − DP), CO = HR × SV and MAP − RAP = CO × TPR (right atrial pressure RAP held at 3 mmHg);
 *  - the time scales are stated: the baroreflex works within one or two heartbeats (seconds), the renin–angiotensin
 *    system over minutes to hours. Nerve signals are drawn far slower than life, and say so.
 * Every number is a constant below with its source; a drawing choice ends in _DRAWN. Sources opened for this file:
 *   Denault, Khalil and Brown, Physiology, Baroreceptors, StatPearls (NBK538172);
 *   DeMers, Wachs and Berlin, Physiology, Mean Arterial Pressure, StatPearls (NBK538226);
 *   Trammel, Sapra and Hill, Physiology, Systemic Vascular Resistance, StatPearls (NBK556075);
 *   Kaur, Rout and Almutlaq, Physiology, Renin Angiotensin System, StatPearls (NBK470410);
 *   Ringer, Hashmi and Lappin, Orthostatic Hypotension, StatPearls (NBK448192);
 *   OpenStax Anatomy and Physiology 2e, 20.2 and 20.4 (CC BY, cited for facts only).
 */
import type { Curve, DeformTrack, Motion, MotionPhase, Readout, StreamLane, Track, TraceTrack, Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { CO_REST_L_MIN, RAP_REST_MMHG, RENAL_FLOW_REST_ML_MIN, RENAL_SHARE_REST } from './circulation.ts';
import { dist, junction, lengthOf, middle, nearest, pointsOf, resample, route, STEP_DRAWN, type Step } from './paths.ts';

// ---------------------------------------------------------------- pressure, output and resistance
/** A normal adult blood pressure, mmHg. measured: "120/80" (OpenStax A&P 2e, 20.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-2-blood-flow-blood-pressure-and-resistance), as in heartbeat.ts */
const SBP_REST = 120, DBP_REST = 80;
/** Mean arterial pressure from a cuff reading. measured: "MAP = DP + 1/3(SP – DP)"; "To perfuse vital organs requires the maintenance of a minimum MAP of 60 mmHg" (DeMers, Wachs and Berlin, Physiology, Mean Arterial Pressure, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK538226/) */
const mapOf = (sbp: number, dbp: number) => dbp + (sbp - dbp) / 3, MAP_MIN = 60;
/** How pressure, flow and resistance hang together. measured: "This relationship is expressed mathematically as MAP = CO x TPR, where CO stands for cardiac output, and MAP stands for mean arterial pressure" (Trammel, Sapra and Hill, Physiology, Systemic Vascular Resistance, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK556075/). TPR is given here in mmHg per litre a minute (Wood units). Strictly the pressure that drives blood through the systemic vessels is the fall from the aorta to the right atrium, so TPR = (MAP − RAP) / CO; the right atrial pressure is taken here as the resting 3 mmHg (RAP_REST_MMHG, circulation.ts, Merck table) and held there. (Before this change TPR was MAP / CO, about 3 % higher at rest: 17.8 against 17.2 mmHg per L/min.) In life the right atrial pressure falls a little on standing and rises with a fluid load: that is not drawn */
const tprOf = (map: number, co: number) => (map - RAP_REST_MMHG) / Math.max(0.1, co);
/** Heart rate and stroke volume at rest. measured: 75 a minute and 70 mL, as in heartbeat.ts (OpenStax A&P 2e, 19.4; Klabunde, Cardiovascular Physiology Concepts, hd002e): a cardiac output of 5.25 L/min, the number circulation.ts shares */
const HR_REST = 75, SV_REST = 70;
/** Standing up. measured: "approximately 300 to 800 mL of blood pools in the lower extremities"; orthostatic hypotension is "a sustained drop in systolic blood pressure (SBP) of at least 20 mm Hg or diastolic blood pressure of 10 mm Hg within 3 minutes of standing"; in people without it "transient changes in blood pressure return to the values before postural change within 15 seconds"; a rise of more than 15 beats a minute on standing points away from a neurogenic cause (Ringer, Hashmi and Lappin, Orthostatic Hypotension, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK448192/) */
const POOL_ML: [number, number] = [300, 800], OH_DROP: [number, number] = [20, 10], RECOVER_S = 15, HR_RISE = 15;
/** The example drawn for a healthy person standing: systolic dips 14 mmHg and diastolic 6 (inside the 20/10 that would make it orthostatic hypotension), stroke volume falls from 70 to 46 mL as the legs fill and settles at 50 while one goes on standing, the rate rises by the 15 a minute above, and the pressure is back within the measured 15 s. Those sizes are drawn, in the directions and proportions physiology texts give for standing: stroke volume and cardiac output down by a fifth to a quarter, heart rate and peripheral resistance up, mean pressure held. Drawn */
const STAND_DIP_DRAWN: [number, number] = [14, 6], SV_DIP_DRAWN = 24, SV_STANDING_DRAWN = 50, STAND_AT_DRAWN = 3;
/** The example drawn for a rise in pressure brought by a sudden rise in the blood coming back to the heart (a litre of fluid run in, or lying down from standing): systolic up 25 mmHg and diastolic up 12 before the reflex answers, the rate down 18 a minute, stroke volume up (more filling, and longer to fill at the slower rate), so that the computed resistance falls as the arterioles widen. Drawn */
const RISE_DRAWN: [number, number] = [25, 12], HR_FALL_DRAWN = 8, PRESSOR_AT_DRAWN = 3;

// ---------------------------------------------------------------- the baroreflex
/** Where the arterial baroreceptors are and how they report. measured: "high-pressure arterial baroreceptors located in the carotid sinuses and aortic arch"; "Carotid sinus afferents travel along the carotid sinus nerve, a branch of the glossopharyngeal nerve, and have their cell bodies in the petrosal ganglion"; "Aortic and cardiopulmonary afferents travel primarily through the vagus nerve, with their cell bodies located in the nodose ganglion"; "baroreceptor afferents terminate primarily in the NTS, where they release glutamate onto second-order neurons"; "The NTS sends excitatory projections to the caudal ventrolateral medulla, whose inhibitory neurons project to the rostral ventrolateral medulla—a major source of excitatory drive to sympathetic preganglionic neurons"; "The NTS also sends excitatory projections to cardiac parasympathetic neurons in the nucleus ambiguus"; "Baroreceptor terminals contain stretch-activated ion channels, including PIEZO1 and PIEZO2"; "Arterial baroreceptors are tonically active, and increases in arterial blood pressure increase vessel-wall stretch and raise their firing rate"; with a lasting change in pressure "the arterial baroreceptor pressure-response relationship shifts toward the prevailing pressure, a process known as resetting" (Denault, Khalil and Brown, Physiology, Baroreceptors, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK538172/) */
const BARO_NERVES = { sinus: 'glossopharyngeal nerve (IX)', arch: 'vagus nerve (X)' };
/** How fast the loop closes. Not a measured number here: a myelinated A fibre conducts at tens of metres a second, so the whole loop takes well under a second and the heart answers within a beat or two. The dots are drawn crossing the body in about a second, far slower than the signal travels; the pressure curves themselves are in real time */
const SIGNAL_S_DRAWN = 1.1;

// ---------------------------------------------------------------- renin, angiotensin, aldosterone, ADH
/** The renin–angiotensin–aldosterone system. measured: "Juxtaglomerular cells, located within the afferent arterioles of the kidney, contain prorenin"; renin is released on four stimuli, among them the afferent arteriole's own stretch ("the pressure transducer mechanism within afferent arterioles"), "sodium and chloride delivery to the distal convoluted tubule is monitored by the macula densa", and "increased β-adrenergic sympathetic activity, acting through β1-receptors"; "Circulating renin exhibits a half-life of 10 to 15 minutes"; "Angiotensinogen is primarily synthesized and constitutively secreted by the liver"; "Renin cleaves the N-terminal of angiotensinogen, generating angiotensin I"; "Angiotensin-converting enzyme (ACE) is expressed on the plasma membranes of vascular endothelial cells, predominantly within the pulmonary circulation"; "Circulating angiotensin II has a very short half-life of less than 60 seconds"; angiotensin II "induces vasoconstriction by contracting vascular smooth muscle in arterioles", "stimulates aldosterone secretion from the adrenal cortex in the zona glomerulosa", "increases sodium reabsorption by enhancing the activity of the sodium-hydrogen antiporter in the proximal convoluted tubule", "elevates sympathetic outflow from the central nervous system" and "triggers the release of vasopressin"; aldosterone "increases the abundance of ENaCs at the apical membrane" of the principal cells and "contributes to salt and water homeostasis by modulating thirst" (Kaur, Rout and Almutlaq, Physiology, Renin Angiotensin System, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK470410/) */
const RENIN_HALF_MIN: [number, number] = [10, 15], ANG2_HALF_S = 60;
/** The window the RAAS state is drawn over, and when the bleed or the salt loss happens in it: minutes. Drawn (the source gives half-lives and the order of events, not a time course) */
const RAAS_WINDOW_DRAWN: [number, number] = [-20, 180], RAAS_AT_DRAWN = 0;
/** How long aldosterone takes to act: it works through a nuclear receptor and new protein, so hours rather than minutes. The direction is measured ("The effects of aldosterone are mediated through nuclear cytosolic receptors": NBK470410); the hours on the graph are drawn */
const ALDO_HOURS_DRAWN = 2;
/** ADH (vasopressin). measured: the osmotic threshold at which plasma AVP rises, 280 (272–284) mOsm/kg, and a normal plasma osmolality of 285–295 (Robertson et al. 1973, as tabulated by Armstrong and Johnson 2018, Nutrients 10:1928, table 4; https://pmc.ncbi.nlm.nih.gov/articles/PMC6315424/), as in endocrine.ts. Volume, not osmolality, is the stimulus here: a large fall in volume releases ADH even when osmolality is normal (NBK470410: angiotensin II "triggers the release of vasopressin") */
const ADH_THRESHOLD = 280;
/** How much of the cardiac output the kidneys take at rest: circulation.ts's one number (19.0 % of 5.25 L/min) */
const RENAL_PCT = Math.round(RENAL_SHARE_REST * 1000) / 10, RENAL_ML_MIN = Math.round(RENAL_FLOW_REST_ML_MIN);

// ---------------------------------------------------------------- how it is drawn
/** How fast a dot of hormone crosses the body on screen, metres a second, and the dots' size. Drawn (as in endocrine.ts: a hormone reaches any organ in about one circulation time, far too fast to see at this speed-up) */
const SCREEN_SPEED_DRAWN = 0.75, DOT_DRAWN = 0.007, MARK_DRAWN = 0.014;
/** The most dots of one signal in one state, the train behind each, and how long a trail it leaves. Drawn */
const PULSES_MAX_DRAWN = 26, TRAIN_DRAWN = 3, TRAIL_DRAWN = 0.09;
/** How strongly a structure is lit at the peak of its curve, and its glow. Drawn */
const LIT_DRAWN = 0.8, GLOW_DRAWN = 0.5;
/** Where tissues this view cannot draw are marked: an arteriole this far lateral to the femoral artery, the juxtaglomerular apparatus inside the renal cortex, ACE on the capillary endothelium inside the lower lobe of a lung. Drawn */
const ARTERIOLE_LATERAL_DRAWN = 0.035;
/** Samples of every curve */
const N = 160;

type RGB = Vec3;
const C = {
  baro: [0.45, 0.8, 1] as RGB, vagus: [0.3, 1, 0.5] as RGB, symp: [1, 0.55, 0.15] as RGB,
  renin: [0.2, 0.95, 0.8] as RGB, ang: [1, 0.3, 0.3] as RGB, aldo: [1, 0.85, 0.3] as RGB, adh: [0.4, 0.6, 1] as RGB,
  mark: [0.85, 0.85, 0.85] as RGB,
};
const hex = (c: RGB) => `#${c.map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('')}`;
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

function build(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 4000);
  const has = (ref: string) => P(ref).length >= 6;
  const mid = (ref: string) => middle(P(ref));
  const need = ['Aortic arch', 'Medulla oblongata', 'Vagus nerve (X)', 'Kidney@r', 'Liver', 'Suprarenal gland@r'];
  if (!need.every(has)) return null;
  const line = (steps: Step[]) => route(P, steps)?.pts ?? null;
  const drawn = (...q: Vec3[]) => resample(q, STEP_DRAWN);
  const box = (pts: Vec3[], pad = 0.06): [Vec3, Vec3] => {
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); }
    return [lo, hi];
  };

  // ---- places
  const arch = mid('Aortic arch'), medulla = mid('Medulla oblongata');
  const nts = has('Nucleus of solitary tract') ? mid('Nucleus of solitary tract') : add(medulla, [0, 0.004, -0.004]);
  const ambig = has('Nucleus ambiguus') ? mid('Nucleus ambiguus') : add(medulla, [0, -0.002, -0.002]);
  const dmv = has('Posterior nucleus of vagus nerve') ? mid('Posterior nucleus of vagus nerve') : nts;
  const sa = has('Sinoatrial (SA) node') ? mid('Sinoatrial (SA) node') : has('Right atrium') ? mid('Right atrium') : add(arch, [-0.02, -0.05, 0.01]);
  const lv = has('Left ventricle') ? mid('Left ventricle') : add(arch, [0.01, -0.07, 0.01]);
  const kidR = mid('Kidney@r'), kidL = has('Kidney@l') ? mid('Kidney@l') : kidR;
  const liver = mid('Liver'), adrR = mid('Suprarenal gland@r'), adrL = has('Suprarenal gland@l') ? mid('Suprarenal gland@l') : adrR;
  const neuro = has('Neurohypophysis') ? mid('Neurohypophysis') : add(medulla, [0, 0.04, 0.01]);
  const hyp = has('Hypothalamus') ? mid('Hypothalamus') : add(neuro, [0, 0.01, -0.005]);
  const lungR = has('Inferior lobe of right lung') ? mid('Inferior lobe of right lung') : add(arch, [-0.06, -0.04, 0]);
  const lungL = has('Inferior lobe of left lung') ? mid('Inferior lobe of left lung') : add(arch, [0.06, -0.04, 0]);
  /** the carotid sinus: drawn where the internal carotid artery leaves the common carotid (the atlas has no sinus) */
  const sinusOf = (s: 'l' | 'r'): Vec3 | null => {
    const ic = P(`Internal carotid artery@${s}`), cc = P(s === 'r' ? 'Right common carotid artery' : 'Left common carotid artery');
    if (ic.length < 6) return null;
    return cc.length >= 6 ? junction(ic, cc) : nearest(ic, [0, -1e3, 0]);
  };
  const sinusR = sinusOf('r'), sinusL = sinusOf('l');
  /** an arteriole of the thigh: drawn lateral to the femoral artery (arterioles are microscopic) */
  const femoral = has('Femoral artery@r') ? P('Femoral artery@r') : null;
  const thigh: Vec3 = femoral ? middle(femoral) : add(kidR, [0, -0.3, 0]);
  const arteriole: Vec3 = add(thigh, [-ARTERIOLE_LATERAL_DRAWN, 0, -0.005]);
  /** the juxtaglomerular apparatus: drawn inside the cortex of each kidney (it is microscopic) */
  const jgOf = (k: Vec3, s: 'l' | 'r'): Vec3 => (has(`Renal cortex@${s}`) ? nearest(P(`Renal cortex@${s}`), k) : k);
  const jgR = jgOf(kidR, 'r'), jgL = jgOf(kidL, 'l');

  // ---- lines along the atlas's own nerves and vessels, with a drawn link where a structure is missing
  const afferentOf = (s: 'l' | 'r'): Vec3[][] => {
    const out: Vec3[][] = [];
    const sinus = s === 'r' ? sinusR : sinusL;
    const ix = sinus && has(`Glossopharyngeal nerve (IX)@${s}`) ? line([{ at: sinus }, { tube: `Glossopharyngeal nerve (IX)@${s}` }, { at: nts }]) : null;
    if (ix) out.push(ix); else if (sinus) out.push(drawn(sinus, nts));
    const x = has(`Vagus nerve (X)@${s}`) ? line([{ at: arch }, { tube: `Vagus nerve (X)@${s}` }, { at: nts }]) : null;
    if (x) out.push(x); else out.push(drawn(arch, nts));
    return out;
  };
  const vagalOf = (s: 'l' | 'r'): Vec3[] | null => (has(`Vagus nerve (X)@${s}`) ? line([{ at: ambig }, { tube: `Vagus nerve (X)@${s}` }, { at: sa }]) : drawn(ambig, sa));
  /** the sympathetic way out: medulla → the lateral horn of the cord → the sympathetic trunk → the heart and the arterioles */
  const cordAt = (y: number): Vec3 => {
    const Q = has('Intermediolateral nucleus') ? P('Intermediolateral nucleus') : has('Spinal cord.g') ? P('Spinal cord.g') : null;
    return Q ? nearest(Q, [0, y, arch[2] - 0.08]) : [0, y, arch[2] - 0.08];
  };
  const sympOf = (s: 'l' | 'r', to: Vec3): Vec3[] => {
    const top = cordAt(medulla[1] - 0.06), at = cordAt(to[1] + 0.03);
    const trunk = has(`Sympathetic trunk@${s}`) ? line([{ at }, { tube: `Sympathetic trunk@${s}` }, { at: to }]) : null;
    return [...drawn(medulla, top, at), ...(trunk ? trunk.slice(1) : drawn(at, to).slice(1))];
  };
  /** blood from one place to another, down the aorta: the atlas's own aorta where it can, a drawn link at each end */
  const aorta = line([{ middle: 'Aortic arch' }, ...(has('Thoracic aorta') ? [{ tube: 'Thoracic aorta' }] : []), ...(has('Abdominal aorta') ? [{ tube: 'Abdominal aorta' }] : [])] as Step[]);
  const downAorta = (to: Vec3): Vec3[] => {
    if (!aorta) return drawn(arch, to);
    let k = 0; for (let i = 1; i < aorta.length; i++) if (dist(aorta[i], to) < dist(aorta[k], to)) k = i;
    return [...aorta.slice(0, k + 1), ...drawn(aorta[k], to).slice(1)];
  };
  /** from an organ back to the lungs: a drawn link to the vena cava's place, the right heart, and on to a lung */
  const toLung = (from: Vec3, lung: Vec3): Vec3[] => drawn(from, [sa[0], from[1], sa[2]], sa, lung);

  // ---- one state, built as in endocrine.ts (the same stream, deform-colour and readout tracks)
  interface Emit { name: string; colour: RGB; lanes: (Vec3[] | null)[]; level: Curve; n?: number; cross?: number }
  interface Lit { ref: string; colour: RGB; level: Curve }
  const state = (o: {
    key: string; name: string; seconds: number; shown: number; uneven?: boolean; span: string; scale: string; note: string;
    emits: Emit[]; lit: Lit[]; marks: { at: Vec3; name: string }[]; traces: TraceTrack[]; items: Readout[]; readNote: string; phases: MotionPhase[];
  }): BodyState => {
    const tracks: Track[] = [];
    for (const e of o.emits) {
      const usable = e.lanes.filter((l): l is Vec3[] => !!l && l.length >= 2);
      const cum = [0]; for (let k = 1; k < e.level.length; k++) cum.push(cum[k - 1] + Math.max(0, (e.level[k] + e.level[k - 1]) / 2));
      const total = cum[cum.length - 1];
      if (!usable.length || total <= 0) continue;
      const n = e.n ?? PULSES_MAX_DRAWN, byLane: [number, number][][] = usable.map(() => []);
      for (let i = 0; i < n; i++) {
        const want = ((i + 0.5) / n) * total; let k = 1; while (k < cum.length - 1 && cum[k] < want) k++;
        const t0 = (k - 1 + (want - cum[k - 1]) / Math.max(1e-9, cum[k] - cum[k - 1])) / (e.level.length - 1);
        const li = i % usable.length;
        const share = (e.cross ?? lengthOf(usable[li]) / SCREEN_SPEED_DRAWN) / o.shown;
        const a = Math.min(t0, Math.max(0, 0.999 - share)), b = Math.min(0.999, a + share);
        if (b > a) byLane[li].push([a, b]);
      }
      const lanes: StreamLane[] = [];
      usable.forEach((pts, li) => {
        if (!byLane[li].length) return;
        const times = [0]; for (let k = 1; k < pts.length; k++) times.push(times[k - 1] + Math.max(1e-6, dist(pts[k], pts[k - 1])));
        lanes.push({ points: pts, times, pulses: byLane[li], train: TRAIN_DRAWN, trail: TRAIL_DRAWN / o.shown });
      });
      if (lanes.length) tracks.push({ kind: 'stream', name: e.name, colors: [e.colour], radius: DOT_DRAWN, minPx: 7, lanes, brightness: 1.4 });
    }
    if (o.marks.length) tracks.push({ kind: 'stream', name: `Marked, not drawn here: ${o.marks.map((m) => m.name).join(', ')}`, colors: [C.mark], radius: MARK_DRAWN, minPx: 9,
      lanes: o.marks.map((m) => ({ points: [m.at, add(m.at, [0, 1e-4, 0])], times: [0, 1], pulses: [[0, 0.9999]] as [number, number][], train: 1, trail: 0 })) });
    for (const l of o.lit.filter((x) => has(x.ref))) tracks.push({ kind: 'deform', part: l.ref, mode: 'colour', origin: [0, 0, 0], glow: GLOW_DRAWN,
      colors: l.level.map((v) => [l.colour[0], l.colour[1], l.colour[2], LIT_DRAWN * Math.min(1, Math.max(0, v))] as [number, number, number, number]) } as DeformTrack);
    tracks.push(...o.traces);
    tracks.push({ kind: 'readout', items: o.items, note: o.readNote });
    const motion: Motion = { kind: 'schematic', seconds: o.seconds, shown: o.shown, uneven: o.uneven, loop: true, span: o.span, scale: o.scale, note: o.note, phases: o.phases, tracks };
    return { key: o.key, name: o.name, motion };
  };
  /** a curve over a window (the state's own x axis), and a smooth curve through (x, value) points */
  const win = (a: number, b: number) => ({ t: (x: number) => (x - a) / (b - a), curve: (f: (x: number) => number) => Array.from({ length: N }, (_, k) => f(a + (k / (N - 1)) * (b - a))), x: (t: number) => a + t * (b - a) });
  const path = (pts: [number, number][]) => { const xs = pts.map((p) => p[0]); return (x: number) => { if (x <= xs[0]) return pts[0][1]; if (x >= xs[xs.length - 1]) return pts[pts.length - 1][1]; let k = 0; while (x > xs[k + 1]) k++; const u = (x - xs[k]) / (xs[k + 1] - xs[k]), e = u * u * (3 - 2 * u); return pts[k][1] + (pts[k + 1][1] - pts[k][1]) * e; }; };
  const graph = (title: string, y: TraceTrack['y'], x: TraceTrack['x'], series: TraceTrack['series'], marks?: TraceTrack['marks'], times?: TraceTrack['times'], height = 104): TraceTrack =>
    ({ kind: 'trace', title, x, y, series, marks, times, drawn: true, height });
  const fmt = (v: number, d = 0) => v.toFixed(d);

  const shared = `The vessels, nerves and nuclei are this body's own meshes (Z-Anatomy), followed along their centre lines. The carotid sinus is not a mesh: its place is drawn where the internal carotid artery leaves the common carotid. Arterioles, the juxtaglomerular apparatus and ACE on the pulmonary capillary endothelium are microscopic: each is a drawn mark on the organ it belongs to. Mean arterial pressure is computed from the drawn pressures as MAP = DP + ⅓(SP − DP) (StatPearls), cardiac output as rate × stroke volume, and total peripheral resistance from MAP − RAP = CO × TPR (StatPearls gives MAP = CO × TPR; the right atrial pressure RAP is held at the normal 3 mmHg), in mmHg per litre a minute.`;
  const states: BodyState[] = [];
  const fromFront: Vec3 = [0, 0.08, 1], fromSide: Vec3 = [0.9, 0.1, 0.4];
  const headBox = box([medulla, nts, ...(sinusR ? [sinusR] : []), ...(sinusL ? [sinusL] : [])], 0.05);
  const heartBox = box([arch, sa, lv], 0.07);
  const loopBox = box([medulla, arch, sa, lv, thigh], 0.07);
  const abdBox = box([kidR, kidL, liver, adrR, adrL], 0.07);
  const raasBox = box([liver, kidR, kidL, adrR, lungR, lungL, neuro], 0.07);

  // ================================================================ 01 standing up
  // ================================================================ 02 a rise in pressure
  // (both states are the same machinery, so they are built by one function, with their own curves and words)
  const reflex = (o: {
    key: string; name: string; span: string; at: number; seconds: number;
    sbp: (s: number) => number; dbp: (s: number) => number; hr: (s: number) => number; sv: (s: number) => number;
    note: string; phases: (W: ReturnType<typeof win>, v: { map: Curve; co: Curve; tpr: Curve }) => MotionPhase[];
  }) => {
    const W = win(0, o.seconds);
    const sbpC = W.curve(o.sbp), dbpC = W.curve(o.dbp), hrC = W.curve(o.hr), svC = W.curve(o.sv);
    const mapC = sbpC.map((s, k) => mapOf(s, dbpC[k]));
    const coC = hrC.map((h, k) => (h * svC[k]) / 1000);
    const tprC = mapC.map((m, k) => tprOf(m, coC[k]));
    // the baroreceptors fire with the pressure (their rate is drawn on a scale of its own, 1 at the resting mean)
    const fire = mapC.map((m) => m / mapOf(SBP_REST, DBP_REST));
    const up = (c: Curve) => c.map((v) => Math.max(0, v - 1) * 6);
    const down = (c: Curve) => c.map((v) => Math.max(0, 1 - v) * 6);
    const sympLevel = down(fire), vagusLevel = up(fire);
    return state({
      key: o.key, name: o.name, seconds: o.seconds, shown: o.seconds, span: o.span,
      scale: `Real time: the pressures and the rate run as they do in life. The nerve signals are the exception: each dot is drawn crossing the body in about ${SIGNAL_S_DRAWN} s, while a myelinated baroreceptor fibre conducts at tens of metres a second, so in life the whole loop closes well inside one beat and the heart answers within a beat or two.`,
      note: `${o.note} ${shared}`,
      emits: [
        { name: `Baroreceptors firing: carotid sinus (${BARO_NERVES.sinus}) and aortic arch (${BARO_NERVES.arch}) to the medulla`, colour: C.baro, level: fire, n: 24, cross: SIGNAL_S_DRAWN, lanes: [...afferentOf('r'), ...afferentOf('l')] },
        { name: 'Vagus to the SA node (parasympathetic: slower)', colour: C.vagus, level: vagusLevel, n: 14, cross: SIGNAL_S_DRAWN, lanes: [vagalOf('r'), vagalOf('l')] },
        { name: 'Sympathetic outflow: SA node, ventricle, arterioles', colour: C.symp, level: sympLevel, n: 18, cross: SIGNAL_S_DRAWN, lanes: [sympOf('r', sa), sympOf('l', lv), sympOf('r', add(kidR, [0, 0.01, 0])), sympOf('l', arteriole)] },
      ],
      lit: [
        ...(sinusR ? [{ ref: 'Internal carotid artery', colour: C.baro, level: fire }] : []),
        { ref: 'Aortic arch', colour: C.baro, level: fire },
        { ref: 'Nucleus of solitary tract', colour: C.baro, level: fire },
        { ref: 'Nucleus ambiguus', colour: C.vagus, level: vagusLevel },
        { ref: 'Sinoatrial (SA) node', colour: C.symp, level: sympLevel.map((v, k) => Math.max(v, vagusLevel[k])) },
        { ref: 'Left ventricle', colour: C.symp, level: sympLevel },
      ],
      marks: [{ at: arteriole, name: 'an arteriole of the thigh' }, ...(sinusR ? [{ at: sinusR, name: 'the right carotid sinus' }] : []), ...(sinusL ? [{ at: sinusL, name: 'the left carotid sinus' }] : [])],
      traces: [
        graph('Arterial pressure', { label: 'pressure', unit: 'mmHg', min: 50, max: 160 }, { label: 'seconds', unit: 's', min: 0, max: o.seconds },
          [{ name: 'Systolic', color: '#ff8a7a', values: sbpC }, { name: 'Mean (computed)', color: '#ffffff', values: mapC }, { name: 'Diastolic', color: '#8ab4ff', values: dbpC }],
          [{ y: mapOf(SBP_REST, DBP_REST), label: `${Math.round(mapOf(SBP_REST, DBP_REST))} (resting MAP)` }, { y: MAP_MIN, label: `${MAP_MIN} (least for perfusion)` }],
          [{ x: o.at, label: o.key === 'stand' ? 'stands up' : 'pressure rises' }, { x: o.at + RECOVER_S, label: `${RECOVER_S} s later` }], 120),
        graph('Heart rate and stroke volume', { label: 'rate · volume', unit: '/min · mL', min: 40, max: 120 }, { label: 'seconds', unit: 's', min: 0, max: o.seconds },
          [{ name: 'Heart rate', color: hex(C.symp), values: hrC }, { name: 'Stroke volume', color: hex(C.vagus), values: svC }], [{ y: HR_REST, label: `${HR_REST} at rest` }]),
        graph('What the equation gives', { label: 'CO (L/min) · TPR (mmHg per L/min)', unit: '', min: 0, max: 30 }, { label: 'seconds', unit: 's', min: 0, max: o.seconds },
          [{ name: 'Cardiac output', color: '#9ad8ff', values: coC }, { name: 'Total peripheral resistance', color: hex(C.ang), values: tprC }], [{ y: tprOf(mapOf(SBP_REST, DBP_REST), (HR_REST * SV_REST) / 1000), label: 'resting TPR' }]),
      ],
      items: [
        { label: 'Seconds', unit: 's', values: W.curve((s) => s), digits: 0 },
        { label: 'Blood pressure, systolic', unit: 'mmHg', values: sbpC, digits: 0 },
        { label: 'Blood pressure, diastolic', unit: 'mmHg', values: dbpC, digits: 0 },
        { label: 'MAP (computed)', unit: 'mmHg', values: mapC, digits: 0 },
        { label: 'Heart rate', unit: '/min', values: hrC, digits: 0 },
        { label: 'Stroke volume', unit: 'mL', values: svC, digits: 0 },
        { label: 'Cardiac output (computed)', unit: 'L/min', values: coC, digits: 2 },
        { label: 'TPR = (MAP − RAP) ÷ CO (computed)', unit: 'mmHg per L/min', values: tprC, digits: 1 },
        { label: 'Baroreceptor firing (drawn scale)', unit: '× resting', values: fire, digits: 2 },
      ],
      readNote: `Pressure, rate and stroke volume are the drawn example; MAP, cardiac output and TPR are computed from them (MAP = DP + ⅓(SP − DP) and MAP = CO × TPR: StatPearls NBK538226 and NBK556075; strictly the pressure across the systemic circulation is MAP minus right atrial pressure, so TPR = (MAP − RAP) ÷ CO with RAP held at the normal ${RAP_REST_MMHG} mmHg). Baroreceptor firing is drawn: it rises and falls with the mean pressure, as measured ("increases in arterial blood pressure increase vessel-wall stretch and raise their firing rate": NBK538172), but no rate in impulses a second is claimed.`,
      phases: o.phases(W, { map: mapC, co: coC, tpr: tprC }),
    });
  };

  {
    const T = 30, at = STAND_AT_DRAWN;
    const sbp = path([[0, SBP_REST], [at, SBP_REST], [at + 1.5, SBP_REST - STAND_DIP_DRAWN[0]], [at + 4, SBP_REST - 4], [at + RECOVER_S, SBP_REST], [T, SBP_REST]]);
    const dbp = path([[0, DBP_REST], [at, DBP_REST], [at + 1.5, DBP_REST - STAND_DIP_DRAWN[1]], [at + 4, DBP_REST + 1], [at + RECOVER_S, DBP_REST + 2], [T, DBP_REST + 2]]);
    const hr = path([[0, HR_REST], [at, HR_REST], [at + 2.5, HR_REST + HR_RISE], [at + 10, HR_REST + 10], [T, HR_REST + 8]]);
    const sv = path([[0, SV_REST], [at, SV_REST], [at + 1.5, SV_REST - SV_DIP_DRAWN], [at + 8, SV_STANDING_DRAWN], [T, SV_STANDING_DRAWN]]);
    states.push(reflex({
      key: 'stand', name: 'Standing up: the baroreflex', span: 'Half a minute: lying still, standing up, and the reflex answering', at, seconds: T, sbp, dbp, hr, sv,
      note: `Schematic. Standing moves ${POOL_ML[0]}–${POOL_ML[1]} mL of blood into the legs and a healthy person's pressure is back "within 15 seconds" (StatPearls, Orthostatic Hypotension); the example's dip (${STAND_DIP_DRAWN[0]}/${STAND_DIP_DRAWN[1]} mmHg, inside the ${OH_DROP[0]}/${OH_DROP[1]} that would make it orthostatic hypotension) and its rise of ${HR_RISE} a minute are drawn to those limits, and the shapes between them are drawn.`,
      phases: (W, v) => [
        { at: 0, name: 'Lying still: the loop is already working', text: `Pressure sits at ${SBP_REST}/${DBP_REST} mmHg, a mean of ${Math.round(mapOf(SBP_REST, DBP_REST))}. The baroreceptors are not switched off at rest: they fire all the time (tonically), faster as the vessel wall is stretched more, through stretch-gated channels (PIEZO1 and PIEZO2) in their endings in the wall of the carotid sinus and the aortic arch. That steady traffic is what the medulla reads.`, frame: loopBox, from: fromFront },
        { at: W.t(at), name: 'Standing: blood pools in the legs', text: `On standing, ${POOL_ML[0]}–${POOL_ML[1]} mL of blood pools in the veins of the legs and pelvis. Less blood comes back to the heart, so the ventricle fills less; by the Frank–Starling relation it ejects less (stroke volume falls from ${SV_REST} to about ${SV_REST - SV_DIP_DRAWN} mL here) and pressure dips.`, frame: loopBox },
        { at: W.t(at + 1.2), name: 'The receptors fire less', text: `Less stretch, less firing. The carotid sinus reports down the carotid sinus nerve, a branch of the ${BARO_NERVES.sinus}, whose cell bodies lie in the petrosal ganglion; the aortic arch reports down the ${BARO_NERVES.arch}, whose cell bodies lie in the nodose ganglion. Both end in the nucleus of the solitary tract in the medulla, where they release glutamate.`, frame: headBox, from: fromSide },
        { at: W.t(at + 2), name: 'The medulla answers: sympathetic up, vagus down', text: 'The solitary nucleus excites the caudal ventrolateral medulla, whose inhibitory neurons hold down the rostral ventrolateral medulla, the main drive to the sympathetic preganglionic neurons; it also excites the cardiac vagal neurons of the nucleus ambiguus. Firing less therefore lifts that brake: sympathetic outflow rises and vagal outflow falls. This is negative feedback, not a switch: the loop works by how fast the receptors fire.', frame: headBox },
        { at: W.t(at + 3), name: 'Heart and vessels obey', text: `Noradrenaline on β₁ receptors of the SA node speeds the heart (here by ${HR_RISE} a minute, the figure above which a rise is taken as non-neurogenic) and makes the ventricle contract harder; on α₁ receptors of the arterioles it narrows them, which raises total peripheral resistance, and on the veins it squeezes blood back towards the heart. The vagus, which would slow the heart through M₂ receptors, falls quiet.`, frame: heartBox, from: fromFront },
        { at: W.t(at + 6), name: 'Pressure is back: MAP = CO × TPR', text: `Within the measured ${RECOVER_S} s the mean is back near ${Math.round(mapOf(SBP_REST, DBP_REST))} mmHg, carried by a faster heart and narrower arterioles: cardiac output about ${fmt(v.co[Math.round(((at + 8) / T) * (N - 1))], 2)} L/min and resistance about ${fmt(v.tpr[Math.round(((at + 8) / T) * (N - 1))], 1)} mmHg per L/min. If the loop fails, the pressure stays down: a sustained fall of at least ${OH_DROP[0]} systolic or ${OH_DROP[1]} diastolic within three minutes of standing is orthostatic hypotension, and if the mean falls far enough towards the ${MAP_MIN} mmHg needed to perfuse vital organs, the brain is underperfused and one may faint.`, frame: loopBox },
      ],
    }));
  }
  {
    const T = 30, at = PRESSOR_AT_DRAWN;
    const sbp = path([[0, SBP_REST], [at, SBP_REST], [at + 2, SBP_REST + RISE_DRAWN[0]], [at + 8, SBP_REST + 8], [at + 18, SBP_REST + 3], [T, SBP_REST + 3]]);
    const dbp = path([[0, DBP_REST], [at, DBP_REST], [at + 2, DBP_REST + RISE_DRAWN[1]], [at + 8, DBP_REST + 4], [at + 18, DBP_REST + 1], [T, DBP_REST + 1]]);
    const hr = path([[0, HR_REST], [at + 1, HR_REST], [at + 5, HR_REST - HR_FALL_DRAWN], [at + 14, HR_REST - 6], [T, HR_REST - 5]]);
    // (more blood comes back, and the slower beat leaves longer to fill, so stroke volume rises: cardiac output is
    //  therefore held while the arterioles widen, and the computed resistance falls, which is what the reflex does)
    const sv = path([[0, SV_REST], [at, SV_REST], [at + 1, SV_REST + 14], [at + 6, SV_REST + 22], [at + 14, SV_REST + 18], [T, SV_REST + 14]]);
    states.push(reflex({
      key: 'pressor', name: 'A rise in pressure: the reflex slows the heart', span: 'Half a minute: a sudden rise in pressure, and the reflex answering', at, seconds: T, sbp, dbp, hr, sv,
      note: `Schematic, and the mirror image of standing up: every step is the measured pathway (StatPearls, Physiology, Baroreceptors) read the other way. The size of the rise (${RISE_DRAWN[0]}/${RISE_DRAWN[1]} mmHg) and the fall of ${HR_FALL_DRAWN} a minute are drawn; no patient is shown.`,
      phases: (W, v) => [
        { at: 0, name: 'At rest', text: `Pressure ${SBP_REST}/${DBP_REST} mmHg; the receptors fire steadily and the medulla holds the heart and the vessels where they are.`, frame: loopBox, from: fromFront },
        { at: W.t(at), name: 'Pressure rises', text: `More blood comes back to the heart than a moment ago — a litre of fluid run into a vein, or simply lying down after standing. The ventricle fills more and ejects more, so pressure rises to ${SBP_REST + RISE_DRAWN[0]}/${DBP_REST + RISE_DRAWN[1]} mmHg, a mean of about ${Math.round(v.map[Math.round(((at + 2) / T) * (N - 1))])}.`, frame: loopBox },
        { at: W.t(at + 1.2), name: 'The receptors fire faster', text: 'The walls of the carotid sinus and the aortic arch are stretched more, so the receptors fire faster, and more traffic reaches the nucleus of the solitary tract.', frame: headBox, from: fromSide },
        { at: W.t(at + 2.2), name: 'Vagus up, sympathetic down', text: 'More input to the solitary nucleus means more excitation of the cardiac vagal neurons in the nucleus ambiguus and more inhibition of the sympathetic drive from the rostral ventrolateral medulla. Acetylcholine on M₂ receptors of the SA node slows the heart within a beat; the arterioles, losing their sympathetic tone, widen.', frame: headBox },
        { at: W.t(at + 4), name: 'Pressure comes down', text: `The rate falls by about ${HR_FALL_DRAWN} a minute, and as the arterioles widen the computed resistance settles from ${fmt(v.tpr[Math.round((at / T) * (N - 1))], 1)} mmHg per L/min at rest to about ${fmt(v.tpr[N - 3], 1)} here, so the mean comes back down (cardiac output stays a little above rest: the slower beat has longer to fill, and more blood is coming back). Pressing on the carotid sinus does this on purpose (carotid sinus massage, used to slow a fast heart).`, frame: heartBox, from: fromFront },
        { at: W.t(at + 18), name: 'If the rise lasts: resetting', text: 'The reflex guards against sudden changes, not against lasting ones. If pressure stays high, the receptors reset: their pressure–response curve shifts towards the pressure now prevailing, and the reflex defends the new, higher level. That is why the baroreflex does not cure hypertension; in chronic hypertension it is reset and less sensitive.', frame: loopBox },
      ],
    }));
  }

  // ================================================================ 03 RAAS and ADH
  {
    const W = win(RAAS_WINDOW_DRAWN[0], RAAS_WINDOW_DRAWN[1]), shown = 48, at = RAAS_AT_DRAWN;
    const T = (RAAS_WINDOW_DRAWN[1] - RAAS_WINDOW_DRAWN[0]) * 60;
    // the example: a loss of blood or salt at minute 0, pressure recovering over hours
    const sbp = path([[-20, SBP_REST], [at, SBP_REST], [at + 10, 96], [60, 104], [120, 112], [180, 116]]);
    const dbp = path([[-20, DBP_REST], [at, DBP_REST], [at + 10, 62], [60, 68], [120, 74], [180, 77]]);
    const renin = path([[-20, 0.08], [at, 0.08], [at + 15, 1], [90, 0.8], [150, 0.4], [180, 0.3]]);
    const ang2 = path([[-20, 0.08], [at + 3, 0.08], [at + 22, 1], [95, 0.82], [155, 0.42], [180, 0.3]]);
    const aldo = path([[-20, 0.05], [at + 10, 0.05], [at + 45, 0.9], [ALDO_HOURS_DRAWN * 60, 1], [180, 0.85]]);
    const adh = path([[-20, 0.1], [at + 5, 0.1], [at + 25, 0.85], [120, 0.6], [180, 0.45]]);
    const sbpC = W.curve(sbp), dbpC = W.curve(dbp), mapC = sbpC.map((s, k) => mapOf(s, dbpC[k]));
    const reninC = W.curve(renin), ang2C = W.curve(ang2), aldoC = W.curve(aldo), adhC = W.curve(adh);
    const naC = W.curve(path([[-20, 0.35], [at, 0.35], [at + 40, 0.5], [120, 0.9], [180, 0.95]]));   // sodium kept by the tubule (drawn scale)
    const toArch = (from: Vec3, lung: Vec3) => [...toLung(from, lung), ...drawn(lung, arch).slice(1)];
    states.push(state({
      key: 'raas', name: 'Low blood volume: renin, angiotensin, aldosterone, ADH', seconds: T, shown, uneven: true,
      span: 'Three hours after a loss of blood or salt (the graph starts twenty minutes before it)',
      scale: `Minutes to hours, speeded up about ${Math.round(T / shown)} times: this is the slow arm of blood-pressure control. The baroreflex, in the other two states, works within seconds. Renin's half-life in the blood is ${RENIN_HALF_MIN[0]}–${RENIN_HALF_MIN[1]} min and angiotensin II's is under ${ANG2_HALF_S} s, so angiotensin II follows renin closely; aldosterone acts through a nuclear receptor and new protein, so its effect comes on over hours.`,
      note: `Schematic. The pathway and every half-life are from StatPearls (Physiology, Renin Angiotensin System): juxtaglomerular cells in the afferent arteriole, the macula densa watching sodium and chloride delivery, β₁ sympathetic drive, angiotensinogen from the liver, ACE on the endothelium of the pulmonary circulation, aldosterone from the zona glomerulosa, vasopressin released on angiotensin II. The pressures and the hormone curves are a drawn example; the time axis is drawn. The juxtaglomerular apparatus, the macula densa and ACE are microscopic and are marked, not drawn. ${shared}`,
      emits: [
        { name: `Renin from the juxtaglomerular cells (half-life ${RENIN_HALF_MIN[0]}–${RENIN_HALF_MIN[1]} min)`, colour: C.renin, level: reninC, n: 20, lanes: [toArch(jgR, lungR), toArch(jgL, lungL)] },
        { name: 'Angiotensinogen from the liver (always in the plasma)', colour: C.aldo, level: W.curve(() => 0.4), n: 10, lanes: [toArch(liver, lungR)] },
        { name: `Angiotensin II, made by ACE in the lungs (half-life under ${ANG2_HALF_S} s)`, colour: C.ang, level: ang2C, n: 24, lanes: [downAorta(adrR), downAorta(adrL), downAorta(arteriole), downAorta(kidR), drawn(arch, hyp)] },
        { name: 'Aldosterone from the zona glomerulosa', colour: C.aldo, level: aldoC, n: 16, lanes: [[...toArch(adrR, lungR), ...downAorta(kidR).slice(1)], [...toArch(adrL, lungL), ...downAorta(kidL).slice(1)]] },
        { name: 'ADH (vasopressin) from the posterior pituitary', colour: C.adh, level: adhC, n: 16, lanes: [[...drawn(neuro, arch), ...downAorta(kidR).slice(1)], [...drawn(neuro, arch), ...downAorta(kidL).slice(1)]] },
      ],
      lit: [
        { ref: 'Kidney@r', colour: C.renin, level: reninC }, { ref: 'Kidney@l', colour: C.renin, level: reninC },
        { ref: 'Liver', colour: C.aldo, level: W.curve(() => 0.35) },
        { ref: 'Inferior lobe of right lung', colour: C.ang, level: ang2C }, { ref: 'Inferior lobe of left lung', colour: C.ang, level: ang2C },
        { ref: 'Suprarenal gland@r', colour: C.aldo, level: aldoC }, { ref: 'Suprarenal gland@l', colour: C.aldo, level: aldoC },
        { ref: 'Neurohypophysis', colour: C.adh, level: adhC },
      ],
      marks: [{ at: jgR, name: 'the juxtaglomerular apparatus of the right kidney' }, { at: jgL, name: 'of the left' }, { at: arteriole, name: 'an arteriole of the thigh' }, { at: lungR, name: 'ACE on the pulmonary capillary endothelium' }],
      traces: [
        graph('Arterial pressure', { label: 'pressure', unit: 'mmHg', min: 50, max: 140 }, { label: 'minutes from the loss', unit: 'min', min: RAAS_WINDOW_DRAWN[0], max: RAAS_WINDOW_DRAWN[1] },
          [{ name: 'Systolic', color: '#ff8a7a', values: sbpC }, { name: 'Mean (computed)', color: '#ffffff', values: mapC }, { name: 'Diastolic', color: '#8ab4ff', values: dbpC }],
          [{ y: mapOf(SBP_REST, DBP_REST), label: `${Math.round(mapOf(SBP_REST, DBP_REST))} (resting MAP)` }, { y: MAP_MIN, label: `${MAP_MIN} (least for perfusion)` }], [{ x: at, label: 'blood or salt lost' }]),
        graph('The cascade (each to its own peak)', { label: 'share of its peak (schematic)', unit: '', min: 0, max: 1.1 }, { label: 'minutes', unit: 'min', min: RAAS_WINDOW_DRAWN[0], max: RAAS_WINDOW_DRAWN[1] },
          [{ name: 'Renin', color: hex(C.renin), values: reninC }, { name: 'Angiotensin II', color: hex(C.ang), values: ang2C }, { name: 'Aldosterone', color: hex(C.aldo), values: aldoC }, { name: 'ADH', color: hex(C.adh), values: adhC }],
          undefined, [{ x: ALDO_HOURS_DRAWN * 60, label: `${ALDO_HOURS_DRAWN} h` }]),
        graph('Sodium kept by the tubule (schematic)', { label: 'reabsorption (drawn scale)', unit: '', min: 0, max: 1.1 }, { label: 'minutes', unit: 'min', min: RAAS_WINDOW_DRAWN[0], max: RAAS_WINDOW_DRAWN[1] },
          [{ name: 'Sodium reabsorbed', color: '#cfe8a0', values: naC }], undefined, undefined, 64),
      ],
      items: [
        { label: 'Minutes from the loss', unit: 'min', values: W.curve((m) => m), digits: 0 },
        { label: 'Blood pressure, systolic', unit: 'mmHg', values: sbpC, digits: 0 },
        { label: 'MAP (computed)', unit: 'mmHg', values: mapC, digits: 0 },
        { label: 'Renin half-life', unit: 'min', text: `${RENIN_HALF_MIN[0]}–${RENIN_HALF_MIN[1]}` },
        { label: 'Angiotensin II half-life', unit: 's', text: `< ${ANG2_HALF_S}` },
        { label: 'Renal blood flow at rest', unit: 'mL/min', text: `${RENAL_ML_MIN} (${RENAL_PCT} % of the output)` },
        { label: 'ADH osmotic threshold', unit: 'mOsm/kg', text: String(ADH_THRESHOLD) },
      ],
      readNote: `Half-lives, the pathway and the sites of action: StatPearls NBK470410. Renal blood flow: ${RENAL_PCT} % of the resting cardiac output of ${CO_REST_L_MIN} L/min (OpenStax table 20.3, as in circulation.ts and urinary.ts). The ADH threshold is the osmotic one (Armstrong and Johnson 2018); here the stimulus is volume, not osmolality. The pressures and hormone curves are drawn.`,
      phases: [
        { at: 0, name: 'Before: the kidneys watch the pressure', text: `At rest the two kidneys take ${RENAL_PCT} % of the cardiac output, about ${RENAL_ML_MIN} mL a minute. The juxtaglomerular cells in the wall of each afferent arteriole hold prorenin, and are stretched by the pressure in that arteriole; the macula densa, a patch of the same nephron's distal tubule lying against them, tastes the sodium and chloride coming past. Both are microscopic and are marked here, not drawn.`, frame: abdBox, from: fromFront },
        { at: W.t(at + 4), name: 'Blood or salt is lost: renin is released', text: `Pressure falls, the afferent arteriole is stretched less, less sodium reaches the macula densa, and the baroreflex's sympathetic outflow acts on β₁ receptors of the same cells. Any of these releases renin into the blood (teal); renin is an enzyme, not a hormone acting on a receptor, and lasts ${RENIN_HALF_MIN[0]}–${RENIN_HALF_MIN[1]} min in the plasma.`, frame: abdBox },
        { at: W.t(at + 12), name: 'Angiotensinogen from the liver, cut to angiotensin I', text: 'The liver makes angiotensinogen all the time and pours it into the blood (amber). Renin cuts its N-terminal end to give angiotensin I, which does almost nothing by itself.', frame: raasBox },
        { at: W.t(at + 20), name: 'ACE in the lungs makes angiotensin II', text: 'Blood carrying angiotensin I passes the lungs. Angiotensin-converting enzyme sits on the plasma membrane of vascular endothelial cells, mostly in the pulmonary circulation; it cuts off two more amino acids and makes angiotensin II (red). ACE inhibitors (the "-pril" drugs) block this step; ARBs ("-sartan") block the AT₁ receptor instead.', frame: box([lungR, lungL, arch], 0.06), from: fromFront },
        { at: W.t(at + 30), name: 'Angiotensin II: six actions at once', text: 'It contracts the smooth muscle of arterioles (so TPR rises); it drives aldosterone from the zona glomerulosa of the adrenal cortex; it makes the proximal tubule take back more sodium (through the Na⁺/H⁺ antiporter); it raises sympathetic outflow; and it releases vasopressin (ADH) from the posterior pituitary, and brings on thirst. Its half-life is under a minute, so it follows renin closely.', frame: raasBox },
        { at: W.t(at + 55), name: 'Aldosterone and ADH: the kidney keeps salt and water', text: `Aldosterone (amber), a steroid from the zona glomerulosa, enters the principal cells of the collecting duct and, through a nuclear receptor and new protein, puts more ENaC channels in their apical membrane: more sodium is taken back, and water follows. That takes hours, not minutes (about ${ALDO_HOURS_DRAWN} h on this graph: drawn). ADH (blue) puts aquaporin-2 in the same cells' luminal membrane, so water alone is kept, and in large amounts it constricts arterioles (V₁) as well.`, frame: abdBox },
        { at: W.t(120), name: 'Volume restored: feedback closes the loop', text: 'As volume and pressure come back, the afferent arteriole is stretched more, the macula densa sees more sodium, sympathetic drive falls, and renin release stops: negative feedback again, but over hours instead of seconds. The kidney is the long-term controller of blood pressure; the baroreflex only buys time.', frame: raasBox },
      ],
    }));
  }
  return states;
}

export const pressure: BodyMotion = {
  key: 'pressure', title: 'Blood pressure control',
  study: [], organs: ['Blood pressure control'],
  needs: ['Aortic arch', 'Thoracic aorta', 'Abdominal aorta', 'Medulla oblongata', 'Vagus nerve (X)', 'Glossopharyngeal nerve (IX)', 'Internal carotid artery', 'Heart.g', 'Kidney', 'Liver', 'Suprarenal gland', 'Lungs.g', 'Sympathetic trunk', 'Femoral artery', 'Neurohypophysis'],
  build,
};
