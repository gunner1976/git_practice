/**
 * Blood round the whole body: two states of the heartbeat (heartbeat.ts), "Around the body" at rest and in exercise.
 * The heart beats as in the other states, and dots of blood ride the real vessels of the atlas: out of the left
 * ventricle into the aorta, to the head, the arms, the gut and liver, the kidneys and the legs, across a drawn capillary
 * bed, back by the veins to the right atrium, through the right ventricle and the pulmonary arteries into the lungs,
 * and back by the pulmonary veins to the left atrium. Bright red is oxygen-rich, dark red oxygen-poor (as blood
 * is: deoxyhaemoglobin is a darker red): the colour changes in the
 * capillaries of the tissues and of the lungs.
 *
 * Why in the heartbeat and not a motion of its own: the flow is driven by the beat. Arterial dots surge while the
 * aortic valve is open and slow in diastole, timed by the same left ventricular volume curve that moves the heart,
 * so both must play on one clock; and the circulatory view carries one motion of the body, whose states are its chips.
 *
 * COMPUTED where it can be, DRAWN where it cannot, each said:
 *  - the lines are the centre lines of this body's own vessels (paths.ts), chained in anatomical order;
 *  - the flow in each vessel is the sum of the shares of the cardiac output that pass through it (OpenStax table 20.3,
 *    at rest and in maximal exercise), and the mean speed is flow ÷ the vessel's own cross-section as measured on the
 *    mesh (v = Q / πr²); in the aorta the speed follows the ejection curve beat by beat, further out it pulses less (a
 *    drawn share), and in the veins it is steady (drawn);
 *  - the capillary beds are microscopic: each is drawn as a short straight hop at the tissue, crossed in a stated time
 *    (the lungs' from a source; the rest drawn), not at a capillary's real speed of about 1 mm/s over 1 mm;
 *  - the time scale is real: two beats at rest (four in exercise) play in 1.6 s, as in life.
 */
import type { Curve, MotionPhase, Readout, StreamLane, Track, TraceTrack, Vec3 } from '../motionspec.ts';
import type { BodyCtx } from './index.ts';
import { lengthOf, pointsOf, route, type Line, type Step } from './paths.ts';

// ---------------------------------------------------------------- where the blood goes (mL/min)
/** Blood flow to each organ at rest and in maximal exercise. measured: skeletal muscle 1200 and 12,500; heart 250 and 750; brain 750 and 750; integument 500 and 1900; kidney 1100 and 600; gastrointestinal 1400 and 600; others (liver, spleen) 600 and 400; total 5800 and 17,500 (OpenStax Anatomy and Physiology 2e, 20.4, table 20.3, "Systemic Blood Flow During Rest, Mild Exercise, and Maximal Exercise in a Healthy Young Individual"; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-4-homeostatic-regulation-of-the-vascular-system). Each column sums to its total (checked: 1200 + 250 + 750 + 500 + 1100 + 1400 + 600 = 5800; 12,500 + 750 + 750 + 1900 + 600 + 600 + 400 = 17,500).
 *  How they are used. At rest the table's total (5.8 L/min) is a little above the heartbeat's own output (5.25 L/min), so
 *  each organ is given its share of that output (as urinary.ts and pressure.ts read the renal flow). In exercise the
 *  heartbeat's output is OpenStax's own 150 a minute × 130 mL = 19.5 L/min (19.4), 2.0 L/min more than the table's
 *  column: there each organ is given the table's own flow in mL/min (the brain its 750, as cerebral autoregulation
 *  holds it), and the 2.0 L/min the table does not place is given to skeletal muscle (EXCESS_TO_MUSCLE_DRAWN): in hard
 *  exercise nearly all of a rise in output goes to the working muscle, as the table's own rest-to-exercise column shows
 *  (muscle takes 11.3 of the 11.7 L/min rise). The two columns come from one table; the two outputs from two sections */
const FLOW_REST = { muscle: 1200, heart: 250, brain: 750, skin: 500, kidney: 1100, gut: 1400, other: 600 };
const FLOW_MAX = { muscle: 12500, heart: 750, brain: 750, skin: 1900, kidney: 600, gut: 600, other: 400 };
/** In exercise, the output above the table's total goes to skeletal muscle. Drawn (see above) */
const EXCESS_TO_MUSCLE_DRAWN = true;
/** How the flow to muscle and skin is divided between the limbs and the trunk: each leg 30 %, each arm 10 %, the trunk 20 % (not drawn: it leaves the aorta by small branches). Drawn: the source gives the totals only */
const LEG_SHARE_DRAWN = 0.3, ARM_SHARE_DRAWN = 0.1;
/** Cardiac output at rest, L/min: the heartbeat's own resting rate and stroke volume (75 a minute × 70 mL: heartbeat.ts, whose
 *  sources are OpenStax A&P 2e 19.4 and Klabunde). Written here as well so that every file that needs a resting output
 *  reads one number; heartbeat.ts computes it from its own HR_REST and stroke volume, which are these */
export const CO_REST_L_MIN = 5.25;
/** The share of the cardiac output that passes the two kidneys at rest: computed from the table above, 1100 of 5800 mL/min
 *  = 19.0 %. OpenStax 25.5 says instead "Cardiac output is about 5000 mL/minute, of which 21 percent flows through the
 *  kidney" (1050 mL/min); the two differ because they are different textbook tables, and the table above is used
 *  throughout this app, because the shares of every other organ are taken from it. Applied to the resting output above it
 *  gives the renal blood flow below, which is the one number used in circulation.ts, urinary.ts and pressure.ts */
export const RENAL_SHARE_REST = FLOW_REST.kidney / Object.values(FLOW_REST).reduce((a, v) => a + v, 0);
/** Renal blood flow at rest, mL/min, both kidneys: computed from the two above (19.0 % of 5.25 L/min) */
export const RENAL_FLOW_REST_ML_MIN = CO_REST_L_MIN * 1000 * RENAL_SHARE_REST;
/** Right atrial (central venous) pressure at rest, mmHg. measured: right atrium mean 3, range 0 to 8 (Merck Manual Professional, table "Normal Pressures in the Heart and Great Vessels", adapted from Fowler, Cardiac Diagnosis and Treatment, 3rd ed., 1980, p. 11; https://www.merckmanuals.com/professional/multimedia/table/normal-pressures-in-the-heart-and-great-vessels). Read by heartbeat.ts (the right heart and the jugular venous pulse) and pressure.ts (TPR = (MAP − RAP) / CO) */
export const RAP_REST_MMHG = 3;
/** Blood volume. measured: "Adult males typically average about 5 to 6 liters of blood. Females average 4–5 liters" (OpenStax A&P 2e, 18.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-1-an-overview-of-blood). 5 L is used */
const BLOOD_VOLUME_L = 5, BLOOD_VOLUME_F_L = 4.5;
/** Systemic veins hold "approximately 64 percent of the total blood volume" (OpenStax A&P 2e, 20.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-2-blood-flow-blood-pressure-and-resistance) */
const VEIN_SHARE = 0.64;
/** Time a red cell spends in a pulmonary capillary at rest. measured: 0.75 s (BioNumbers 101731, from Nunn 1993, Applied Respiratory Physiology; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=101731). In exercise it is shorter: a plateau of about 0.5 s at a cardiac output near 16 L/min was seen in a search result only (a UC Davis review), and is used for the exercise state */
const PULM_TRANSIT = 0.75, PULM_TRANSIT_EX = 0.5;
/** Red cell speed in human capillaries. seen in a search result only: 1 to 2 mm/s, at most about 2.5 mm/s, in the arterial limb of nailfold capillaries (BioNumbers 115132; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=115132). Said in the readout; not drawn to scale */
const CAP_SPEED_MM_S = '1–2';
/** How long a dot takes to cross a systemic capillary bed (and the liver's sinusoids). Drawn: of the order of a capillary's length over the speed above */
const SYS_CAPILLARY_DRAWN = 1;
/** How much of the aorta's beat-by-beat surge the arteries beyond the aortic arch keep (the rest is smoothed by the stretch and recoil of the elastic arteries). Drawn */
const ARTERY_PULSE_DRAWN = 0.45;
/** The speeds computed as flow over area are kept between these, metres a second, where a mesh's radius is not to be trusted (a vessel drawn too thin or too thick). Drawn */
const SPEED_MIN_DRAWN = 0.02, SPEED_MAX_DRAWN = 0.6;
/** How many dots pass a point each second for each litre a minute of flow. Drawn: enough to see the stream, few enough for a phone */
const DOTS_PER_LPM_DRAWN = 20;
/** The dots' radius: metres. Drawn: red cells are 7.5 µm across; each dot stands for a stream, not a cell */
const DOT_RADIUS_DRAWN = 0.0026;

/** The colours of the dots. Oxygen-rich blood is bright red and oxygen-poor blood a darker red, not blue (OpenStax A&P 2e, 18.3: "The bright red, oxygenated hemoglobin travels to the body tissues", releasing oxygen and "becoming darker red deoxyhemoglobin"; red cells are "biconcave disks ... plump at their periphery and very thin in the center", "about 7–8 micrometers" across; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-3-erythrocytes). The shades are drawn: the dark red is given a little blue so that it shows against the heart's own colour */
const RED: Vec3 = [0.95, 0.07, 0.08], BLUE: Vec3 = [0.3, 0.035, 0.12];

// ---------------------------------------------------------------- the routes
type Leg = 'fill' | 'eject' | 'artery' | 'micro' | 'liver' | 'vein' | 'fillR' | 'ejectR' | 'partery' | 'pmicro' | 'pvein';
type Piece = Step & { leg: Leg };
const T = (tube: string, leg: Leg): Piece => ({ tube, leg }), M = (m: string, leg: Leg): Piece => ({ middle: m, leg }), HOP = (leg: Leg): Piece => ({ hop: true, leg });
type Region = 'brain' | 'arm' | 'gut' | 'kidney' | 'leg';
interface Circuit { name: string; region: Region; steps: Piece[] }

const LEFT_HEART: Piece[] = [M('Left atrium', 'fill'), M('Mitral valve', 'fill'), M('Left ventricle', 'eject'), M('Aortic valve', 'eject'), T('Ascending aorta', 'eject'), T('Aortic arch', 'eject')];
const DOWN: Piece[] = [T('Thoracic aorta', 'artery'), T('Abdominal aorta', 'artery')];
const RIGHT_HEART: Piece[] = [M('Right atrium', 'fillR'), M('Tricuspid valve', 'fillR'), M('Right ventricle', 'ejectR'), M('Pulmonary valve', 'ejectR'), T('Pulmonary trunk', 'ejectR')];
const LUNGS: Piece[][] = [
  [T('Right pulmonary artery', 'ejectR'), T('Inferior lobar artery of right lung', 'partery'), HOP('pmicro'), T('Inferior basal vein of right lung', 'pvein'), T('Right inferior pulmonary vein', 'pvein')],
  [T('Left pulmonary artery', 'ejectR'), HOP('pmicro'), T('Inferior basal vein of left lung', 'pvein'), T('Left inferior pulmonary vein', 'pvein')],
  [T('Right pulmonary artery', 'ejectR'), T('Superior lobar artery of right lung', 'partery'), HOP('pmicro'), T('Apical vein of right lung', 'pvein'), T('Right superior pulmonary vein', 'pvein')],
  [T('Left pulmonary artery', 'ejectR'), HOP('pmicro'), T('Apicoposterior vein of left lung', 'pvein'), T('Left superior pulmonary vein', 'pvein')],
];
const head = (s: 'l' | 'r'): Piece[] => s === 'r'
  ? [T('Brachiocephalic trunk', 'artery'), T('Right common carotid artery', 'artery'), T('Internal carotid artery@r', 'artery'), HOP('micro'), T('Sigmoid sinus@r', 'vein'), T('Internal jugular vein@r', 'vein'), T('Right brachiocephalic vein', 'vein'), T('Superior vena cava', 'vein')]
  : [T('Left common carotid artery', 'artery'), T('Internal carotid artery@l', 'artery'), HOP('micro'), T('Sigmoid sinus@l', 'vein'), T('Internal jugular vein@l', 'vein'), T('Left brachiocephalic vein', 'vein'), T('Superior vena cava', 'vein')];
const arm = (s: 'l' | 'r'): Piece[] => [
  ...(s === 'r' ? [T('Brachiocephalic trunk', 'artery'), T('Right subclavian artery', 'artery')] : [T('Left subclavian artery', 'artery')]),
  T(`Axillary artery@${s}`, 'artery'), T(`Brachial artery@${s}`, 'artery'), T(`Ulnar artery@${s}`, 'artery'), HOP('micro'),
  T(`Basilic vein@${s}`, 'vein'), T(`Axillary vein@${s}`, 'vein'), T(s === 'r' ? 'Right subclavian vein' : 'Left subclavian vein', 'vein'), T(s === 'r' ? 'Right brachiocephalic vein' : 'Left brachiocephalic vein', 'vein'), T('Superior vena cava', 'vein')];
const kidney = (s: 'l' | 'r'): Piece[] => { const S = s === 'r' ? 'Right' : 'Left'; return [...DOWN, T(`${S} renal artery`, 'artery'), HOP('micro'), T(`${S} renal vein`, 'vein'), T('Inferior vena cava (abdominal part)', 'vein'), T('Inferior vena cava (thoracic part)', 'vein')]; };
const leg = (s: 'l' | 'r'): Piece[] => [...DOWN, T(`Common iliac artery@${s}`, 'artery'), T(`External iliac artery@${s}`, 'artery'), T(`Femoral artery@${s}`, 'artery'), T(`Popliteal artery@${s}`, 'artery'), T(`Posterior tibial artery@${s}`, 'artery'), HOP('micro'),
  T(`Posterior tibial veins@${s}`, 'vein'), T(`Popliteal vein@${s}`, 'vein'), T(`Femoral vein@${s}`, 'vein'), T(`External iliac vein@${s}`, 'vein'), T(`Common iliac vein@${s}`, 'vein'), T('Inferior vena cava (abdominal part)', 'vein'), T('Inferior vena cava (thoracic part)', 'vein')];
const gut: Piece[] = [...DOWN, T('Superior mesenteric artery', 'artery'), HOP('micro'), T('Superior mesenteric vein', 'vein'), T('Hepatic portal vein', 'vein'), HOP('liver'), T('Hepatic veins', 'vein'), T('Inferior vena cava (abdominal part)', 'vein'), T('Inferior vena cava (thoracic part)', 'vein')];
const SYSTEMIC: Circuit[] = [
  { name: 'Brain, right', region: 'brain', steps: head('r') }, { name: 'Brain, left', region: 'brain', steps: head('l') },
  { name: 'Right arm', region: 'arm', steps: arm('r') }, { name: 'Left arm', region: 'arm', steps: arm('l') },
  { name: 'Gut and liver', region: 'gut', steps: gut },
  { name: 'Right kidney', region: 'kidney', steps: kidney('r') }, { name: 'Left kidney', region: 'kidney', steps: kidney('l') },
  { name: 'Right leg', region: 'leg', steps: leg('r') }, { name: 'Left leg', region: 'leg', steps: leg('l') },
];

/** Each circuit as one line round the body (systemic, then pulmonary), and the leg of the journey of each point. */
export interface Loop { name: string; region: Region; line: Line; legs: Leg[]; refs: (string | null)[] }
export interface Circulation { loops: Loop[]; box: [Vec3, Vec3]; aortaR: number }
export function measureCirculation(ctx: BodyCtx): Circulation | null {
  const pts = pointsOf(ctx, 4000), loops: Loop[] = [];
  SYSTEMIC.forEach((c, i) => {
    const steps: Piece[] = [...LEFT_HEART, ...c.steps, ...RIGHT_HEART, ...LUNGS[i % LUNGS.length], M('Left atrium', 'pvein')];
    const line = route(pts, steps);
    if (!line) return;
    loops.push({ name: c.name, region: c.region, line, legs: line.step.map((s) => steps[s].leg), refs: line.step.map((s) => { const st = steps[s]; return 'tube' in st ? st.tube : null; }) });
  });
  if (loops.length < 3) return null;
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const l of loops) for (const p of l.line.pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
  // the ascending aorta's radius as measured, for its speed
  const ar = loops[0].line.r.filter((_, k) => loops[0].refs[k] === 'Ascending aorta' && loops[0].line.r[k] > 0).sort((a, b) => a - b);
  return { loops, box: [lo, hi], aortaR: ar.length ? ar[Math.floor(ar.length / 2)] : 0.012 };
}

// ---------------------------------------------------------------- one state
/** what the circulation needs from the beat (heartbeat.ts) */
export interface BeatLike { T: number; ao: number; s2: number; mo: number; V(t: number): number }
export interface CircState { tracks: Track[]; phases: MotionPhase[]; note: string; scale: string; seconds: number }

export function circulationState(C: Circulation, b: BeatLike, o: { hr: number; sv: number; edv: number; beats: number; exercise: boolean; female: boolean;
  /** only the blood within `r` of `c` (the heart and the roots of its vessels), with `perLpm` dots a second for each litre a minute, of radius `radius` */
  near?: { c: Vec3; r: number; perLpm: number; radius: number } }): CircState {
  const cycle = b.T * o.beats, co = (o.hr * o.sv) / 1000, flows = o.exercise ? FLOW_MAX : FLOW_REST;
  const tableTotal = Object.values(flows).reduce((a, v) => a + v, 0);
  // each organ's flow, L/min: at rest its share of this output; in exercise the table's own flow, the rest to muscle
  const absolute = o.exercise && co * 1000 >= tableTotal, excess = absolute ? co - tableTotal / 1000 : 0;
  const flowOf = (k: keyof typeof FLOW_REST) => (absolute ? flows[k] / 1000 + (k === 'muscle' && EXCESS_TO_MUSCLE_DRAWN ? excess : 0) : (co * flows[k]) / tableTotal);
  const share = (k: keyof typeof FLOW_REST) => flowOf(k) / co;
  // each circuit's flow (L/min), and what leaves the aorta without being drawn (the trunk's muscle and skin, "others"; the heart's own)
  const limbs = share('muscle') + share('skin');
  const regionShare: Record<Region, number> = { brain: share('brain') / 2, arm: limbs * ARM_SHARE_DRAWN, gut: share('gut'), kidney: share('kidney') / 2, leg: limbs * LEG_SHARE_DRAWN };
  const qOf = (l: Loop) => co * regionShare[l.region];
  const undrawn = co * (limbs * (1 - 2 * LEG_SHARE_DRAWN - 2 * ARM_SHARE_DRAWN) + share('other'));
  // the flow through each vessel: the circuits that pass through it, and the undrawn flow where it passes too
  const Q = new Map<string, number>(), drawnTotal = C.loops.reduce((a, l) => a + qOf(l), 0);
  for (const l of C.loops) for (const r of new Set(l.refs)) if (r) Q.set(r, (Q.get(r) ?? 0) + qOf(l));
  const plus = (r: string, q: number) => Q.set(r, (Q.get(r) ?? 0) + q);
  for (const r of ['Ascending aorta', 'Aortic arch', 'Thoracic aorta']) plus(r, undrawn);
  plus('Abdominal aorta', undrawn / 2); plus('Superior vena cava', undrawn / 2); plus('Inferior vena cava (thoracic part)', undrawn / 2); plus('Inferior vena cava (abdominal part)', undrawn / 4);
  // the whole output passes the lungs: the pulmonary vessels' flows scaled up to it
  const lungScale = co / Math.max(1e-6, drawnTotal);
  const pulmonary = (leg: Leg) => leg === 'ejectR' || leg === 'partery' || leg === 'pvein';

  // the speed over the cycle of each kind of stretch: ejection (the aortic valve's flow), filling (the mitral valve's), the arteries (some of the surge), the rest steady
  const NS = 256, ds = cycle / (NS - 1), s = (k: number) => (k * ds) % b.T;
  const dV = Array.from({ length: NS }, (_, k) => (b.V(s(k) + 0.002) - b.V(s(k) - 0.002)) / 0.004);
  const norm = (c: number[]) => { const m = c.reduce((a, v) => a + v, 0) / c.length || 1; return c.map((v) => v / m); };
  const eject = norm(dV.map((v) => Math.max(0, -v))), fill = norm(dV.map((v) => Math.max(0, v)));
  const artery = eject.map((v) => 1 - ARTERY_PULSE_DRAWN + ARTERY_PULSE_DRAWN * v);
  const speedOf: Record<Leg, Curve> = { fill, eject, artery, micro: [1, 1], liver: [1, 1], vein: [1, 1], fillR: fill, ejectR: eject, partery: artery, pmicro: [1, 1], pvein: [1, 1] };
  const colours: Record<Leg, Vec3[]> = { fill: [RED], eject: [RED], artery: [RED], micro: [RED, BLUE], liver: [BLUE], vein: [BLUE], fillR: [BLUE], ejectR: [BLUE], partery: [BLUE], pmicro: [BLUE, RED], pvein: [RED] };
  // how long a dot stays in each ventricle and its atrium: the ventricle's volume over its stroke volume, in beats (computed), half before the valve and half after
  const residence = (o.edv / o.sv) * b.T;
  const pulmTransit = o.exercise ? PULM_TRANSIT_EX : PULM_TRANSIT;

  const lanes: StreamLane[] = [], roundTrip = new Map<string, number>();
  let fastest = 0;
  for (const l of C.loops) {
    const q = qOf(l), P = l.line.pts, R = l.line.r, n = P.length;
    // the time to cross each stretch (to point k from point k − 1)
    const dt = new Array(n).fill(0);
    const groups = new Map<string, number[]>();                      // the chamber and hop stretches, shared out afterwards by length
    for (let k = 1; k < n; k++) {
      const leg = l.legs[k], ref = l.refs[k], len = Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2]);
      if (ref && (R[k] > 0 || R[k - 1] > 0)) {
        const r = R[k] > 0 && R[k - 1] > 0 ? (R[k] + R[k - 1]) / 2 : Math.max(R[k], R[k - 1]);
        const flow = ((Q.get(ref) ?? q) * (pulmonary(leg) ? lungScale : 1)) / 60000;     // m³/s
        const v = Math.min(SPEED_MAX_DRAWN, Math.max(SPEED_MIN_DRAWN, flow / (Math.PI * r * r)));
        dt[k] = len / v; fastest = Math.max(fastest, v);
      } else { const g = `${leg}`; const arr = groups.get(g) ?? []; arr.push(k); groups.set(g, arr); }
    }
    // stretches that are not tubes: through the heart (the residence time), across a capillary bed (its transit)
    for (const [leg, ks] of groups) {
      const total = leg === 'fill' || leg === 'fillR' || leg === 'eject' || leg === 'ejectR' ? residence / 2 : leg === 'pmicro' ? pulmTransit : leg === 'micro' || leg === 'liver' ? SYS_CAPILLARY_DRAWN * ks.reduce((a, k, i) => a + (i && k !== ks[i - 1] + 1 ? 1 : 0), 1) : 0;
      const L = ks.reduce((a, k) => a + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2]), 0) || 1;
      for (const k of ks) dt[k] = (total * Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1], P[k][2] - P[k - 1][2])) / L || 1e-4;
    }
    roundTrip.set(l.name, dt.reduce((a, v) => a + v, 0));
    // one lane for each leg of the journey (consecutive points of one leg), joined end to start
    for (let k = 0; k < n;) {
      let e = k; while (e + 1 < n && l.legs[e + 1] === l.legs[k]) e++;
      const s0 = k > 0 ? k - 1 : k, leg = l.legs[k], pts = P.slice(s0, e + 1), times = [0];
      for (let j = s0 + 1; j <= e; j++) times.push(times[times.length - 1] + Math.max(1e-4, dt[j]));
      const rate = Math.max(0.5, (o.near?.perLpm ?? DOTS_PER_LPM_DRAWN) * q * (pulmonary(leg) ? lungScale : 1));
      if (o.near) {
        // only the stretches near the heart: each run of points within reach, its times from its own start
        const { c, r } = o.near, inside = pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) <= r);
        for (let i = 0; i < pts.length;) {
          if (!inside[i]) { i++; continue; }
          let j = i; while (j + 1 < pts.length && inside[j + 1]) j++;
          if (j > i) { const t0 = times[i], tt = times.slice(i, j + 1).map((x) => x - t0); if (tt[tt.length - 1] > 0.02) lanes.push({ points: pts.slice(i, j + 1), times: tt, speed: speedOf[leg], colors: colours[leg].length > 1 ? [colours[leg][0], colours[leg][colours[leg].length - 1]] : colours[leg], rate, spread: 0.002 }); }
          i = j + 1;
        }
      } else if (pts.length >= 2) lanes.push({ points: pts, times, speed: speedOf[leg], colors: colours[leg], rate, spread: 0.0015 });
      k = e + 1;
    }
  }

  // ---- the numbers
  const A = Math.PI * C.aortaR * C.aortaR, ejectML = dV.map((v) => Math.max(0, -v));   // mL/s out of the left ventricle
  const aorticV = ejectML.map((f) => (f * 1e-6) / A), meanV = (co / 60000) / A, peakV = Math.max(...aorticV);
  const volume = o.female ? BLOOD_VOLUME_F_L : BLOOD_VOLUME_L, circTime = (volume / co) * 60;
  const pct = (k: keyof typeof FLOW_REST) => `${Math.round(share(k) * 100)} %`;
  const legTrip = [...roundTrip].find(([k]) => k === 'Right leg')?.[1], brainTrip = [...roundTrip].find(([k]) => k === 'Brain, right')?.[1];
  const items: Readout[] = [
    { label: 'Aortic speed', unit: 'm/s', values: aorticV, digits: 2 },
    { label: 'Cardiac output', unit: 'L/min', text: co.toFixed(1) }, { label: 'Aortic speed, peak', unit: 'm/s', text: peakV.toFixed(1) }, { label: 'Aortic speed, mean', unit: 'm/s', text: meanV.toFixed(2) },
    { label: 'Capillary speed (nailfold; textbook mean ≈ 0.3)', unit: 'mm/s', text: CAP_SPEED_MM_S }, { label: 'Lung capillary transit', unit: 's', text: String(pulmTransit) },
    { label: 'Blood volume', unit: 'L', text: String(volume) }, { label: 'Mean circulation time', unit: 's', text: circTime.toFixed(0) },
    ...(brainTrip ? [{ label: 'Round trip via the brain (drawn)', unit: 's', text: brainTrip.toFixed(0) }] : []), ...(legTrip ? [{ label: 'Round trip via a foot (drawn)', unit: 's', text: legTrip.toFixed(0) }] : []),
    { label: 'Brain', unit: 'of output', text: pct('brain') }, { label: 'Heart muscle', unit: 'of output', text: pct('heart') }, { label: 'Kidneys', unit: 'of output', text: pct('kidney') },
    { label: 'Gut', unit: 'of output', text: pct('gut') }, { label: 'Skeletal muscle', unit: 'of output', text: pct('muscle') }, { label: 'Skin', unit: 'of output', text: pct('skin') }, { label: 'Others (liver, spleen)', unit: 'of output', text: pct('other') },
  ];
  const trace: TraceTrack = { kind: 'trace', title: 'Flow out of the left ventricle', x: { label: 'Time', unit: 's', min: 0, max: +cycle.toFixed(2) }, y: { label: 'flow', unit: 'mL/s', min: 0, max: Math.ceil((Math.max(...ejectML) * 1.1) / 50) * 50 }, height: 96,
    series: [{ name: 'Into the aorta', color: '#e0626b', values: ejectML }], marks: [{ y: (co * 1000) / 60, label: 'mean (cardiac output)' }] };
  const tracks: Track[] = [
    { kind: 'stream', name: 'Blood: bright red oxygen-rich, dark red oxygen-poor', colors: [RED, BLUE], radius: DOT_RADIUS_DRAWN, minPx: 4.5, lanes, cells: true },
    trace,
    { kind: 'readout', items, note: `Computed: aortic speed is the ejection curve's flow over this body's aorta (${(C.aortaR * 2000).toFixed(0)} mm across as measured); the mean circulation time is blood volume over cardiac output. ${absolute ? `The organ flows are OpenStax's table 20.3, maximal exercise, in mL/min as the table gives them (total ${(tableTotal / 1000).toFixed(1)} L/min); the ${excess.toFixed(1)} L/min by which this state's output exceeds it is drawn going to skeletal muscle, and the percentages are of this state's ${co.toFixed(1)} L/min.` : `The shares are OpenStax's table 20.3 (rest), applied to this output.`} The round trips are the drawn picture's own, shorter than the mean: the venules and small veins, which hold much of the ${Math.round(VEIN_SHARE * 100)} % of the blood in the veins, are not drawn.` },
  ];

  // ---- the phases: two beats (four in exercise), told as the blood's journey
  const u = (sec: number) => sec / cycle, frame: [Vec3, Vec3] = C.box, from: Vec3 = [0, 0.08, 1];
  const phases: MotionPhase[] = o.exercise ? [
    { at: 0, name: 'Exercise: filling, fast', text: `At ${o.hr} beats a minute each beat lasts ${Math.round(b.T * 1000)} ms, and diastole has shrunk most. Venous return is high: contracting leg muscles squeeze their deep veins (the skeletal muscle pump, with valves keeping the flow one way) and deep breathing pulls blood into the chest.`, frame, from },
    { at: u(b.ao), name: 'Ejection: more, and faster', text: `${o.sv} mL leaves each ventricle per beat: cardiac output ${co.toFixed(1)} L/min, against about 5 at rest. The aorta's peak speed rises to about ${peakV.toFixed(1)} m/s here.` },
    { at: u(b.s2), name: 'Where it goes in exercise', text: `Arterioles in working muscle open (local CO₂, H⁺, adenosine and low O₂ dilate them) while sympathetic nerves narrow those of the gut and kidneys: muscle now takes ${pct('muscle')} of the output (OpenStax table 20.3, maximal exercise), the brain keeps the table's ${flows.brain} mL/min (its blood flow is held nearly constant by autoregulation), now only ${pct('brain')} of a larger output; the skin takes more, to shed heat. (The table's column sums to ${(tableTotal / 1000).toFixed(1)} L/min; this state's output is ${co.toFixed(1)}, and the ${excess.toFixed(1)} L/min between them is drawn going to muscle.)` },
    { at: u(b.T + b.ao), name: 'Three more beats', text: `Blood crosses a lung capillary faster (about ${pulmTransit} s against ${PULM_TRANSIT} s at rest), yet oxygen still has time to equilibrate: at rest it does so in about a third of the transit time. Muscle extracts more oxygen, so the venous blood returning is darker (lower in O₂).` },
  ] : [
    { at: 0, name: 'Filling: blood returns', text: `The atria fill from the veins: oxygen-poor blood (dark red) from the venae cavae into the right atrium, oxygen-rich blood (bright red) from the four pulmonary veins into the left. The AV valves are open and the ventricles fill, topped up by atrial systole. Flow in the peripheral veins is nearly steady; only the great veins next to the heart show a small pulse from the right atrium (the jugular venous pulse).`, frame, from },
    { at: u(b.ao), name: 'Ejection into the aorta', text: `The left ventricle ejects about ${o.sv} mL into the aorta: the blood there surges, to a peak of about ${peakV.toFixed(1)} m/s (computed here), and the elastic aorta stretches. The aorta carries the whole cardiac output, ${co.toFixed(1)} L/min, out to every organ: brain ${pct('brain')}, kidneys ${pct('kidney')}, gut ${pct('gut')}, skeletal muscle ${pct('muscle')}.` },
    { at: u(b.s2), name: 'Diastole: the arteries recoil', text: `The aortic valve shuts. The stretched elastic arteries recoil and keep blood moving through the arterioles, so flow further out is smoother than at the root (the arterioles, the main resistance, damp the pulse). In the capillaries flow is slowest (about 0.3 mm/s on average, the textbook figure used under the microscope; ${CAP_SPEED_MM_S} mm/s measured in nailfold capillaries), which gives time for exchange: bright red turns dark as oxygen leaves for the tissues.` },
    { at: u(b.T + b.ao), name: 'Ejection into the lungs', text: `At the same moment the right ventricle ejects the same volume into the pulmonary trunk, at a far lower pressure (about 25 mmHg against 120). In the alveolar capillaries a red cell spends about ${PULM_TRANSIT} s: dark red turns bright red as it takes up oxygen and gives off carbon dioxide. Pulmonary arteries carry oxygen-poor blood; pulmonary veins carry oxygen-rich blood.` },
    { at: u(b.T + b.s2), name: 'Two capillary beds in a row', text: `Blood from the gut passes a second capillary bed before returning: the hepatic portal vein takes it to the liver's sinusoids, where nutrients and toxins are handled. The whole blood volume (about ${volume} L) passes the heart about once a minute at rest: ${volume} L ÷ ${co.toFixed(1)} L/min ≈ ${circTime.toFixed(0)} s.` },
  ];

  const scale = `${o.beats} heartbeats at ${o.hr} a minute play in ${cycle.toFixed(1)} s, as in life (use 0.5× or 0.25× to follow a dot). The capillary beds are drawn as short hops crossed in ${SYS_CAPILLARY_DRAWN} s (lungs: ${pulmTransit} s); real capillaries are about a millimetre long and far too small to see here.`;
  const note = `Computed from measurements where it could be, schematic where it could not. The lines are the centre lines of this body's own vessels (Z-Anatomy), chained in anatomical order: one route each to the brain (both sides), the arms, the gut and liver (with the portal vein), the kidneys and the legs, joined to one of four routes through the lungs. The flow in each vessel is the share of the cardiac output that passes it (OpenStax table 20.3; the split of muscle and skin flow between limbs and trunk is drawn), and its mean speed is that flow over the vessel's own cross-section, kept between ${SPEED_MIN_DRAWN} and ${SPEED_MAX_DRAWN} m/s where a mesh is drawn too thin or too thick. In the aortic root the speed follows the ejection beat by beat; further out it keeps ${Math.round(ARTERY_PULSE_DRAWN * 100)} % of that surge (drawn), and in the veins it is steady (drawn). The pulse is drawn reaching every artery at once (the pulse wave travels at several metres a second). Each dot stands for a stream, drawn far larger than a cell (shaded like one, with a paler middle, and a little larger or smaller than the next), and is seen through the tissue. To make the picture repeat without a jump each stretch's time is rounded by about 1 % or less. Only some vessels are drawn; the coronary, trunk and other circulations are counted in the flows but not drawn.`;
  void fastest; void lengthOf;
  return { tracks, phases, note, scale, seconds: cycle };
}

/**
 * Blood in and around the beating heart, for the heartbeat's own states (heartbeat.ts): the same lanes, speeds and colours as
 * blood round the body, kept only within reach of the heart (the venae cavae and pulmonary veins as they arrive, the
 * chambers, the aorta and the pulmonary trunk as they leave), and denser and smaller so that it reads as blood. The aortic
 * dots surge only while the aortic valve is open and stand still while all four valves are shut; the dots through the
 * mitral and tricuspid valves follow the ventricle's filling: fast early (rapid filling), slow (diastasis), and again with
 * the atrial kick. Every speed is circulationState's (computed); the reach and the number of dots are drawn.
 */
export function heartBloodTrack(C: Circulation, b: BeatLike, o: { hr: number; sv: number; edv: number; beats: number; exercise: boolean; female: boolean }, centre: Vec3) {
  const st = circulationState(C, b, { ...o, near: { c: centre, r: HEART_REACH_DRAWN, perLpm: HEART_DOTS_PER_LPM_DRAWN, radius: HEART_DOT_DRAWN } });
  const tr = st.tracks.find((t) => t.kind === 'stream');
  if (!tr || tr.kind !== 'stream' || !tr.lanes.length) return null;
  return { ...tr, radius: HEART_DOT_DRAWN, minPx: 2.2, name: 'Blood: bright red oxygen-rich, dark red oxygen-poor' };
}
/** How far from the middle of the heart its blood is drawn: metres; how many dots a second for each litre a minute of flow; their radius: metres. Drawn */
const HEART_REACH_DRAWN = 0.085, HEART_DOTS_PER_LPM_DRAWN = 60, HEART_DOT_DRAWN = 0.0016;

