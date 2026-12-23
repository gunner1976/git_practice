/**
 * Nerve signals, on the whole body (the Nervous view): pulses that travel along the atlas's own nerves and spinal tracts,
 * sensory (afferent) signals up to the brain and motor (efferent) signals down from it, and the reflexes that never
 * reach it first. Five states: touch and reach; the knee jerk; the withdrawal reflex; touch and pain, fibre by fibre;
 * the knee jerk phase by phase.
 *
 * What is the atlas's and what is drawn:
 *  - the lines through the arm, the leg and the spinal cord are centre lines of the atlas's own meshes (paths.ts): digital
 *    nerves, median, musculocutaneous, femoral, sciatic, tibial and plantar nerves, the trunks and roots of the brachial
 *    plexus, and in the cord the tracts the atlas models (cuneate and gracile fasciculi, lateral spinothalamic and lateral
 *    corticospinal tracts; the atlas models each as one mesh for both sides, so each side is taken from its own half);
 *  - drawn: the paths inside the brainstem and brain (the medial lemniscus, the internal capsule and corona radiata, both
 *    decussations), which the atlas does not model as tracts, are straight or bowed hops through landmarks it has
 *    (medulla, pons, midbrain, thalamus, base of the peduncle, pyramid, the pre- and postcentral gyri); the lumbar and
 *    sacral roots between the cord and the femoral and sciatic nerves; the heights of the cord segments L4 and S1;
 *    the hand and leg areas of the cortex (picked on the gyri by a drawn rule); the link from a nerve into its muscle;
 *  - the limbs move after the signals: the right arm reaches (elbow and shoulder flexed), the right leg kicks in the knee jerk
 *    (posed as if seated; the kick timed and sized by measured values) and lifts in the withdrawal reflex, each turned at its
 *    joints by a `limbs` track with the movement rig's weights (joint centres measured on the bones by gait.ts's `side`);
 *    the electromechanical delay is worked out from two measured latencies; the movements' sizes are drawn;
 *  - the speeds are cited ranges (Henley, Table 21.1) and measured nerve conduction velocities; where a value inside a
 *    range is chosen, it is named _DRAWN. Times are path lengths measured on this body over those speeds, plus synaptic
 *    delays (cited). Everything is shown slowed, by a stated factor.
 * The guide is in the README ("Motion of the body: nerve signals").
 */
import type { Curve, DeformTrack, Limb, LimbsTrack, Motion, MotionPhase, Readout, StreamLane, Track, Vec3 } from '../motionspec.ts';
import { sample } from '../motionspec.ts';
import { ANKLE_EASE_DRAWN, ARM_REACH, ELBOW_EASE_DRAWN, GROIN_DRAWN, HAND_BONES, KNEE_EASE_DRAWN, LEG_SKIN, side as jointsOf, type Side as Joints } from './gait.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { FIBRE } from './fibres.ts';
import { dist, farthest, lengthOf, middle, nearest, pointsOf, resample, route, STEP_DRAWN, type Step } from './paths.ts';

// ---------------------------------------------------------------- speeds and delays
/** Conduction speed of primary afferent axons, m/s: the shared table (./fibres.ts: Henley, Foundations of Neuroscience, Table 21.1), so that this motion and the muscle spindle scene show one range for each fibre */
const RANGE = { Aa: FIBRE.Aa.v, Ab: FIBRE.Ab.v, Ad: FIBRE.Ad.v, C: FIBRE.C.v } as const;
/** The speeds used for each kind of fibre, inside the cited ranges: Ia (muscle spindle) at the bottom of its range, Aβ (touch), Aδ (sharp pain) and C (dull pain) near the middle of theirs. Drawn: a choice inside each range */
const V_IA_DRAWN = 80, V_AB_DRAWN = 55, V_AD_DRAWN = 15, V_C_DRAWN = 1;
/** Motor conduction velocity of healthy adults, m/s. measured: median 57.8 ± 4.1, ulnar 60.6 ± 4.6, tibial 50.1 ± 5.7, fibular 49.5 ± 4.9 (Alanazy et al. 2020, Neurosciences (Riyadh) 25:25, "Electrodiagnostic reference data for motor nerve conduction studies in Saudi Arabia", Table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC8015621/). The median value is used for the musculocutaneous nerve and the tibial for the femoral and sciatic nerves (stand-ins: those nerves were not measured there) */
const V_MOTOR_ARM = 57.8, V_MOTOR_LEG = 50.1;
/** Central motor conduction time (motor cortex to the spinal motor neuron, by transcranial magnetic stimulation), ms. measured: "5.2–8 ms (±0.56–1.7 ms, SD) in the upper limb and 13.4–18.2 ms (±0.9–3.9 ms, SD) in the lower limb" (review of earlier studies), and in their own 91 volunteers 6.7 to 7.7 ms to hand and forearm muscles, 14.5 ± 2.7 ms to tibialis anterior (Jaiser et al. 2015, Muscle Nerve 51:706, "A multiple regression model of normal central and peripheral motor conduction times"; https://pmc.ncbi.nlm.nih.gov/articles/PMC4858813). The speed down the corticospinal tract is worked out from it over this body's drawn path */
const CMCT_ARM_MS = 7, CMCT_LEG_MS = 14.5;
/** Synaptic delay at a chemical synapse, ms: 0.5, the textbook figure, used at the spinal Ia synapse and the neuromuscular junction (a fast central synapse at body temperature can take as little as 0.15 ms: Sabatini and Regehr 1996, as the Synapse scene says). reference: a chemical synapse delays the signal by at least about 0.3 ms (Kandel, Principles of Neural Science 5e, Table 8-1); 0.5 ms is the usual textbook figure for the Ia synapse and the neuromuscular junction. 0.5 ms is used at every synapse, the neuromuscular junction included */
const SYNAPSE_MS = 0.5;
/** Patellar tendon reflex, tap to the onset of quadriceps EMG, ms. measured: young adults 17.68 ± 3.708, elderly 20.92 ± 3.013 (25 young and 15 elderly healthy people; Khatun et al. 2025, Front Neurol 15:1522121, CC BY; https://www.frontiersin.org/articles/10.3389/fneur.2024.1522121/full). Shown beside the latency computed here */
const KNEE_JERK_MS = [17.68, 3.708] as const;
/** Nociceptive flexion (withdrawal) reflex, the RIII response: EMG in "the 90–150 ms post-stimulation interval", a stimulus "strong enough to drive A-delta fibers" (Rhudy and France 2011, J Pain 12:782, "Reliability and validity of a brief method to assess nociceptive flexion reflex (NFR) threshold"; https://pmc.ncbi.nlm.nih.gov/articles/PMC3130810) */
const RIII_MS = [90, 150] as const;
/** The patellar reflex's force: tap to the onset of knee-extension force (force latency) median 62.6 ms, onset to peak force (contraction time) median 149.8 ms, in 17 asymptomatic adults (mean age 56.7). measured (Dixon and Howe 2005, BMC Musculoskelet Disord 6:46, table 2, CC BY 2.0; https://pmc.ncbi.nlm.nih.gov/articles/PMC1232853/) */
const KNEE_FORCE_MS = 62.6, KNEE_RISE_MS = 149.8;
/** The size of the kick: the knee swings y = 4.9 x − 1.8 degrees from rest for a hammer moving at x m/s (Tham, Abu Osman, Wan Abas and Lim 2013, PLoS One 8:e55702, regression in healthy adults, CC BY; https://doi.org/10.1371/journal.pone.0055702) */
const KICK_SLOPE = 4.9, KICK_OFFSET = 1.8;
/** The hammer's speed. Drawn (a firm clinical tap; the source's taps are not summarised in its text) */
const TAP_V_DRAWN = 2;
/** The time from the muscle's electrical activity to its force (electromechanical delay), ms: worked out as the measured force latency less the measured EMG latency (Dixon and Howe 2005 less Khatun 2025: two different groups, so only roughly) and used for every reflex here */
const EMD_MS = KNEE_FORCE_MS - 17.68;
/** The knee jerk is tested seated, the leg hanging: the right thigh is shown raised to the horizontal and the knee bent to a right angle, degrees. Drawn (the body stands; only the tested leg is posed as if seated) */
const SEAT_HIP_DRAWN = 90, SEAT_KNEE_DRAWN = 90;
/** After the kick the leg swings back and forth like a pendulum before it settles: this period and damping, ms and share lost a swing. Drawn */
const SWING_MS_DRAWN = 600, SWING_DAMP_DRAWN = 0.55;
/** Withdrawal: the right hip and knee flexed and the ankle dorsiflexed by these angles, degrees, reached in this time, ms, and held this long. Drawn (the reflex's EMG onset is measured, its movement's size is not taken from a source) */
const WD_HIP_DRAWN = 35, WD_KNEE_DRAWN = 70, WD_ANKLE_DRAWN = 15, WD_RISE_MS_DRAWN = 250, WD_HOLD_MS_DRAWN = 600;
/** Reach: the elbow flexed and the shoulder raised forwards by these angles, degrees, over this time, ms (minimum-jerk shape). Drawn */
const REACH_ELBOW_DRAWN = 60, REACH_SHOULDER_DRAWN = 20, REACH_MS_DRAWN = 500;
/** The movements are shown slower than life by this much (the signals are slowed far more). Drawn */
const SLOW_MOVE_DRAWN = 10;
/** Second- and third-order sensory axons inside the brain and cord (the medial lemniscus, thalamus to cortex, the spinothalamic tract), m/s. Drawn: no source opened gives their speed */
const V_CENTRAL_DRAWN = 30;
/** How long a contracting muscle is drawn lit after the signal arrives, and how long it takes to fade, ms of life. Drawn */
const TWITCH_MS_DRAWN = 20, FADE_MS_DRAWN = 12;
/** In the knee jerk, the tap is said to last this long before the Ia signal is called on its way, ms of life. Drawn */
const TAP_SHOWN_MS_DRAWN = 2;
/** Where the hammer strikes, when the patellar ligament is not loaded: this far below the lowest point of rectus femoris (the top of the kneecap), metres. Drawn */
const TAP_BELOW_RECTUS_DRAWN = 0.06;
/** Clarke's nucleus (C8 to L2), where the leg's spindle afferents relay to the posterior spinocerebellar tract: drawn this far above the L4 segment, metres (the atlas does not mark it) */
const CLARKE_ABOVE_L4_DRAWN = 0.04;
/** the right cerebellar hemisphere's lobules lit when the spinocerebellar signal arrives */
const CEREBELLUM_R = ['Anterior quadrangular lobule@r', 'Wing of central lobule@r', 'Biventral lobule@r'];
/** How long a lit region of the brain stays lit after a signal arrives, ms of life. Drawn */
const BRAIN_LIT_MS_DRAWN = 12;
/** Upper against lower motor neuron lesions: each of the four cases (normal; upper motor neuron lesion in shock; the same lesion later, spastic; lower motor neuron lesion) is given this much life, ms; the command leaves the cortex at its start and the tendon is tapped this far into it (plus 200 ms); in clonus the reflex repeats at this interval, this many times; each case is shown for this many seconds. Drawn: a schematic comparison (clonus beats at a few a second; its rate is not taken from a source here) */
const LESION_WINDOW_MS_DRAWN = 1500, LESION_TAP_MS_DRAWN = 60, CLONUS_MS_DRAWN = 170, CLONUS_BEATS_DRAWN = 3, LESION_SHOWN_DRAWN = 12;
/** The lower motor neuron lesion: the femoral nerve cut this share of the way along it from the inguinal ligament to the quadriceps. Drawn */
const FEMORAL_CUT_DRAWN = 0.3;
/** The plantar response: the lateral sole is stroked this far into each case, for this long, ms of life. Drawn */
const PLANTAR_AT_DRAWN = 900, PLANTAR_STROKE_MS_DRAWN = 120;
/** The big toe's answer at its metatarsophalangeal joint, degrees: extension (up-going, Babinski) and flexion (down-going, normal); the toe reaches it in this time, holds it this long, and returns in the same time, ms of life. Drawn: no source opened gives the angle or the time course */
const TOE_EXTEND_DRAWN = 40, TOE_FLEX_DRAWN = 10, TOE_RISE_MS_DRAWN = 150, TOE_HOLD_MS_DRAWN = 120;
/** What the big toe's hinge carries: from this far behind the head of the first metatarsal to this far in front of it (eased), along the foot, metres; within this half-width of the big toe's middle, eased over the band. Drawn (as gait.ts eases the toes) */
const TOE_EASE_DRAWN: [number, number] = [-0.004, 0.01], TOE_HALF_DRAWN = 0.009, TOE_BAND_DRAWN = 0.004;
/** The hemisection (Brown-Séquard): the cut this far above the lowest point of the cord's grey matter (the conus), metres, about the tenth thoracic segment; each test (vibration, pain, command) is given this much life and shown this long; the map of losses is held for this much life and shown this long. Drawn: the atlas does not mark the segments (from about T10 down, roughly two thoracic segments of about 2 cm, five lumbar and five sacral of 1 cm or less; not from a source opened here) */
const HEMI_ABOVE_CONUS_DRAWN = 0.12, HEMI_STEP_MS_DRAWN = 260, HEMI_STEP_SHOWN_DRAWN = 9, HEMI_MAP_MS_DRAWN = 400, HEMI_MAP_SHOWN_DRAWN = 8;
/** How much slower than life each state plays. Drawn, so that a pulse can be followed by eye */
const SLOW_REACH_DRAWN = 200, SLOW_KNEE_DRAWN = 250, SLOW_WITHDRAW_DRAWN = 100, SLOW_SPEEDS_DRAWN = 12;
/** In touch and reach: the time between the touch reaching the cortex and the command leaving it, as shown (seconds on screen). Drawn and not to scale: the deciding is not drawn */
const DECIDE_SHOWN_DRAWN = 2.5;
/** In touch and reach, the least time a step is shown for, seconds. Drawn */
const MIN_PHASE_SHOWN_DRAWN = 2.2;
/** In touch and reach, how long the contraction is shown, seconds. Drawn */
const TWITCH_SHOWN_DRAWN = 3.5;
/** In the phase-by-phase knee jerk, each phase is shown for this long, seconds. Drawn */
const PHASE_SHOWN_DRAWN = 3.5;
/** The quiet stretch at the end of each loop, as a share of what is shown. Drawn */
const REST_SHARE_DRAWN = 0.12;

// ---------------------------------------------------------------- where on the cord and the cortex (drawn rules)
/** The heights of cord segments above the lowest point of the cord's grey matter (the conus), metres: L4 (the knee jerk: L2–L4, chiefly L3–L4, L4 the root tested clinically, as the cord scene draws it; the femoral nerve) and S1 (the sciatic nerve to the hamstrings; the sole of the foot). Drawn: the lumbar and sacral segments lie in the last few centimetres of the cord, above the conus; the atlas does not mark them */
const L4_ABOVE_CONUS_DRAWN = 0.04, S1_ABOVE_CONUS_DRAWN = 0.03;
/** The hand area of the pre- and postcentral gyri: the most lateral point of the gyrus within this band of its height (share from its lowest to its highest point). The leg area: the highest point within this distance of the midline. Drawn: the homunculus puts the hand on the lateral convexity, about halfway, and the leg at the top and on the medial surface */
const HAND_BAND_DRAWN: [number, number] = [0.45, 0.65], LEG_MIDLINE_DRAWN = 0.015;

// ---------------------------------------------------------------- colours
const SENS: Vec3 = [0.3, 0.85, 1], MOTOR: Vec3 = [1, 0.62, 0.15], INHIB: Vec3 = [0.72, 0.45, 1], STIM: Vec3 = [1, 1, 1];
const PAIN_D: Vec3 = [1, 0.35, 0.5], PAIN_C: Vec3 = [0.95, 0.85, 0.3];
/** skin where vibration and position are lost (the hemisection's map) */
const LOST_DC: [number, number, number] = [0.6, 0.35, 1];
/** the skin regions on the front of each leg coloured in the hemisection's map (each costs a shader slot, so the front of the leg only) */
const HEMI_SKIN = ['Anterior region of thigh', 'Anterior region of knee', 'Anterior region of leg', 'Dorsum of foot'];
/** a contracting muscle (as walking lights its muscles), a muscle told to relax, a lit region of the brain */
const LIT: [number, number, number] = [1, 0.4, 0.08], CALM: [number, number, number] = [0.25, 0.45, 1], BRAIN: [number, number, number] = [0.3, 0.85, 1];
/** The dots' radius, metres; their train, in seconds on screen between dots. Drawn: a signal is far smaller than this */
const DOT_DRAWN = 0.005, TRAIN_DRAWN = 5, TRAIL_SHOWN_DRAWN = 0.05;

// ---------------------------------------------------------------- small helpers
type Side = 'l' | 'r';
const other = (s: Side): Side => (s === 'r' ? 'l' : 'r');
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const fmt = (v: number, d = 0) => v.toFixed(d);
const N = 256;

/** a piecewise-linear map from life (ms) to t (0 to 1), and back */
interface Warp { t(ms: number): number; ms(t: number): number }
function warp(knots: [number, number][]): Warp {
  const lerp = (x: number, a: number, b: number) => {
    const k = knots, n = k.length;
    if (x <= k[0][a]) return k[0][b];
    for (let i = 1; i < n; i++) if (x <= k[i][a]) { const s = k[i][a] - k[i - 1][a]; return s > 0 ? k[i - 1][b] + ((x - k[i - 1][a]) / s) * (k[i][b] - k[i - 1][b]) : k[i][b]; }
    return k[n - 1][b];
  };
  return { t: (ms) => lerp(ms, 0, 1), ms: (t) => lerp(t, 1, 0) };
}

/** one stretch of a signal: conducted along points at a speed, or held at a point for a time (a synapse) */
interface Leg { pts: Vec3[]; v?: number; ms?: number; what: string }
interface Signal { kind: 'sens' | 'motor' | 'inhib' | 'stim' | 'painD' | 'painC'; start: number; legs: Leg[] }
interface Timed { sig: Signal; pts: Vec3[]; ms: number[]; end: number; legs: { what: string; mm: number; ms: number; at: number }[] }
/** the life times along a signal (ms from its own start), and each leg's length and time */
function timeOf(sig: Signal): Timed {
  const pts: Vec3[] = [], ms: number[] = [], legs: Timed['legs'] = [];
  let now = sig.start;
  for (const leg of sig.legs) {
    if (!leg.pts.length) continue;
    const L = lengthOf(leg.pts), dt = leg.ms ?? (L / (leg.v ?? 1)) * 1000, at = now;
    if (leg.ms !== undefined) { const p = leg.pts[0]; pts.push(p); ms.push(now); now += dt; pts.push(p); ms.push(now); }
    else { const cum = [0]; for (let i = 1; i < leg.pts.length; i++) cum.push(cum[i - 1] + dist(leg.pts[i], leg.pts[i - 1])); leg.pts.forEach((p, i) => { pts.push(p); ms.push(now + (L > 0 ? (cum[i] / L) * dt : 0)); }); now += dt; }
    legs.push({ what: leg.what, mm: leg.ms !== undefined ? 0 : L * 1000, ms: dt, at });
  }
  return { sig, pts, ms, end: now, legs };
}

const DEG = Math.PI / 180;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const minJerk = (u: number) => { const x = clamp01(u); return x * x * x * (10 - 15 * x + 6 * x * x); };
/** a leg turned at hip, knee and ankle (the movement rig's weights, as walking turns it: gait.ts), curves in radians, flexion + */
function legLimb(S: Joints, hip: Curve, knee: Curve, ankle: Curve): Limb {
  const sd = S.s > 0 ? 'l' : 'r', l = Math.hypot(S.s * GROIN_DRAWN.out, 1);
  return { kind: 'leg', side: sd, skin: LEG_SKIN(sd), groin: { at: S.hip, dir: [(S.s * GROIN_DRAWN.out) / l, -1 / l, 0], from: GROIN_DRAWN.from, to: GROIN_DRAWN.to },
    hinges: [{ name: 'hip', centre: S.hip, axis: [-1, 0, 0], curve: hip }, { name: 'knee', centre: S.knee, axis: [1, 0, 0], curve: knee, along: [0, -1, 0], from: -KNEE_EASE_DRAWN, to: KNEE_EASE_DRAWN }, { name: 'ankle', centre: S.ankle, axis: [-1, 0, 0], curve: ankle, along: [0, -1, 0], from: -ANKLE_EASE_DRAWN, to: ANKLE_EASE_DRAWN }],
    bones: [{ parts: [`Femur@${sd}`], depth: 1 }, { parts: ['Tibia', 'Fibula', 'Patella'].map((b) => `${b}@${sd}`), depth: 2 }, { parts: [`Bones of foot.g@${sd}`], depth: 3 }] };
}
/** an arm turned at shoulder and elbow (as walking turns it), curves in radians, forwards and flexion + */
function armLimb(S: Joints, shoulder: Curve, elbow: Curve): Limb {
  const sd = S.s > 0 ? 'l' : 'r', f = [S.wrist[0] - S.elbow[0], S.wrist[1] - S.elbow[1], S.wrist[2] - S.elbow[2]], l = Math.hypot(f[0], f[1], f[2]) || 1;
  return { kind: 'arm', side: sd, line: [S.shoulder, S.elbow, S.wrist, S.tip], inner: ARM_REACH.inner, outer: ARM_REACH.outer, depth: ARM_REACH.depth, skin: [`Regions of upper limb.g@${sd}`],
    hinges: [{ name: 'shoulder', centre: S.shoulder, axis: [-1, 0, 0], curve: shoulder }, { name: 'elbow', centre: S.elbow, axis: [-1, 0, 0], curve: elbow, along: [f[0] / l, f[1] / l, f[2] / l], from: -ELBOW_EASE_DRAWN, to: ELBOW_EASE_DRAWN }],
    bones: [{ parts: [`Humerus@${sd}`], depth: 1 }, { parts: ['Radius', 'Ulna', ...HAND_BONES].map((b) => `${b}@${sd}`), depth: 2 }] };
}
/** the knee's extension in a knee jerk at ms after the tap: none until the force begins, a smooth rise to the kick at peak force, then a damped swing (degrees, + extension) */
function kickAt_(ms: number, amp: number): number {
  const a = KNEE_FORCE_MS, b = a + KNEE_RISE_MS;
  if (ms < a) return 0;
  if (ms < b) return amp * minJerk((ms - a) / KNEE_RISE_MS);
  const x = (ms - b) / SWING_MS_DRAWN;
  return amp * Math.cos(Math.PI * x) * Math.pow(1 - SWING_DAMP_DRAWN, x) * Math.max(0, 1 - x / 2);   // (settled by two half-swings, so the loop starts over from rest)
}

function build(ctx: BodyCtx): BodyState[] | null {
  const raw = pointsOf(ctx, 6000);
  const jR = jointsOf(ctx, 'r');
  /** the big toe of a side, measured on its bones: the head of the first metatarsal (its foremost 15 mm), the toe's middle and tip, and the way forwards along it; null if the bones are not loaded */
  const hallux = (sd: Side) => {
    const m1 = raw(`First metatarsal bone@${sd}`), bones = [`Proximal phalanx of first finger of foot@${sd}`, `Distal phalanx of first finger of foot@${sd}`], ph = bones.map((b) => raw(b));
    if (m1.length < 9 || ph.some((q) => q.length < 9)) return null;
    let zMax = -Infinity; for (let i = 2; i < m1.length; i += 3) zMax = Math.max(zMax, m1[i]);
    const head: Vec3 = [0, 0, 0]; let n = 0;
    for (let i = 0; i < m1.length; i += 3) if (m1[i + 2] > zMax - 0.015) { head[0] += m1[i]; head[1] += m1[i + 1]; head[2] += m1[i + 2]; n++; }
    const mtp: Vec3 = [head[0] / n, head[1] / n, head[2] / n], toeMid = middle(ph[0]), tip = farthest(ph[1], mtp);
    const f: Vec3 = [tip[0] - mtp[0], 0, tip[2] - mtp[2]], l = Math.hypot(f[0], f[2]) || 1;
    return { mtp, tip, at: [toeMid[0], mtp[1], mtp[2]] as Vec3, fwd: [f[0] / l, 0, f[2] / l] as Vec3, bones };
  };
  // the midline: the middle of the cord's central canal
  const canal = raw('Central canal');
  if (canal.length < 6) return null;
  const cx = middle(canal)[0];
  /** points by reference; `Tract#r` is the right half of a midline mesh (the atlas models each tract as one mesh for both sides) */
  const halves = new Map<string, Float32Array>();
  const P = (ref: string): Float32Array => {
    const m = /#([lr])$/.exec(ref);
    if (!m) return raw(ref);
    let h = halves.get(ref);
    if (!h) {
      const all = raw(ref.slice(0, -2)), keep: number[] = [], sgn = m[1] === 'l' ? 1 : -1;       // x is to the body's left
      for (let i = 0; i < all.length; i += 3) if ((all[i] - cx) * sgn > 0) keep.push(all[i], all[i + 1], all[i + 2]);
      h = Float32Array.from(keep.length >= 6 ? keep : all); halves.set(ref, h);
    }
    return h;
  };
  const has = (ref: string) => P(ref).length >= 6;
  const bounds = (Q: Float32Array) => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < Q.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], Q[i + a]); hi[a] = Math.max(hi[a], Q[i + a]); } return { lo, hi }; };
  const lowest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] < Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const highest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] > Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  /** the middle of a mesh's points within a few millimetres of a height (or the nearest point, where none is that close) */
  const atHeight = (ref: string, y: number): Vec3 => {
    const Q = P(ref); let sx = 0, sy = 0, sz = 0, n = 0;
    for (let i = 0; i < Q.length; i += 3) if (Math.abs(Q[i + 1] - y) < 0.004) { sx += Q[i]; sy += Q[i + 1]; sz += Q[i + 2]; n++; }
    return n ? [sx / n, sy / n, sz / n] : nearest(Q, [cx, y, middle(Q)[2]]);
  };
  const mid = (ref: string) => middle(P(ref));
  /** a line through the steps (references not loaded are left out); null if nothing is left */
  const line = (steps: Step[]): Vec3[] => {
    const kept = steps.filter((s) => ('tube' in s ? has(s.tube) : 'middle' in s ? has(s.middle) : true));
    const r = kept.length >= 2 ? route(P, kept) : null;
    return r ? r.pts : [];
  };
  /** a drawn link: straight, or bowed, through the given points */
  const drawn = (...q: Vec3[]): Vec3[] => resample(q, STEP_DRAWN);
  const bow = (a: Vec3, b: Vec3, by: Vec3): Vec3[] => line([{ at: a }, { hop: true, bulge: by }, { at: b }]);

  // ---- landmarks
  const needed = ['Median nerve@r', 'Femoral nerve@r', 'Sciatic nerve@r', 'Thalamus@l', 'Postcentral gyrus@l', 'Precentral gyrus@l', 'Cuneate fasciculus', 'Lateral corticospinal tract', 'Anterior horn of spinal cord'];
  if (!needed.every(has)) return null;
  const horn = bounds(P('Anterior horn of spinal cord')), conus = horn.lo[1];
  const yL4 = conus + L4_ABOVE_CONUS_DRAWN, yS1 = conus + S1_ABOVE_CONUS_DRAWN;
  const cortex = (ref: string, where: 'hand' | 'leg'): Vec3 => {
    const Q = P(ref), b = bounds(Q);
    let best = -Infinity, k = 0;
    for (let i = 0; i < Q.length; i += 3) {
      const h = (Q[i + 1] - b.lo[1]) / (b.hi[1] - b.lo[1] || 1);
      const s = where === 'hand' ? (h >= HAND_BAND_DRAWN[0] && h <= HAND_BAND_DRAWN[1] ? Math.abs(Q[i] - cx) : -Infinity) : Math.abs(Q[i] - cx) < LEG_MIDLINE_DRAWN ? Q[i + 1] : -Infinity;
      if (s > best) { best = s; k = i; }
    }
    return Number.isFinite(best) ? [Q[k], Q[k + 1], Q[k + 2]] : middle(Q);
  };
  const handS1 = cortex('Postcentral gyrus@l', 'hand'), legS1 = cortex('Postcentral gyrus@l', 'leg'), handM1 = cortex('Precentral gyrus@l', 'hand'), legM1 = cortex('Precentral gyrus@l', 'leg');
  const thal = (s: Side) => mid(`Thalamus@${s}`);
  // the brainstem, drawn: the medial lemniscus and the corticospinal fibres close to the midline (sign: +1 the left side)
  const sgn = (s: Side) => (s === 'l' ? 1 : -1);
  const stem = (ref: string, s: Side, off: number): Vec3 => { const m = has(`${ref}@${s}`) ? mid(`${ref}@${s}`) : has(ref) ? mid(ref) : thal(s); return [cx + sgn(s) * off, m[1], m[2]]; };
  const outward = (s: Side, k: number): Vec3 => [sgn(s) * k, k * 0.6, 0];

  // ---- the arm (right): touch from the middle fingertip up the median nerve; the command down to biceps
  const digits = P('Proper palmar digital branches of median nerve@r');
  const tip = digits.length >= 6 ? lowest(digits) : lowest(P('Median nerve@r'));
  const plexusRoots = has('Roots of brachial plexus@r') ? P('Roots of brachial plexus@r') : P('Median nerve@r');
  const armLevel = highest(P('Median nerve@r'))[1] + (bounds(plexusRoots).hi[1] - highest(P('Median nerve@r'))[1]) * 0.6;
  const dorsalEntryArm = atHeight('Cuneate fasciculus#r', Math.min(armLevel, bounds(P('Cuneate fasciculus#r')).hi[1] - 0.01));
  // the biceps' lower motor neurons lie at C5–C6: the anterior horn at the height where those roots leave (the top of the superior trunk of the plexus, which they form)
  const c56 = has('Superior trunk of brachial plexus@r') ? highest(P('Superior trunk of brachial plexus@r'))[1] : dorsalEntryArm[1], hornB = bounds(P('Anterior horn of spinal cord#r'));
  const ventralArm = atHeight('Anterior horn of spinal cord#r', Math.min(hornB.hi[1] - 0.005, Math.max(hornB.lo[1] + 0.005, c56)));
  const ganglionArm = has('Spinal ganglion@r') ? nearest(P('Spinal ganglion@r'), dorsalEntryArm) : dorsalEntryArm;
  const armNerve = line([{ at: tip }, { tube: 'Proper palmar digital branches of median nerve@r' }, { tube: 'Common palmar digital branches of median nerve@r' }, { tube: 'Median nerve@r' }, { tube: 'Middle trunk of brachial plexus@r' }, { tube: 'Roots of brachial plexus@r' }, { at: ganglionArm }]);
  const armRoot = drawn(ganglionArm, dorsalEntryArm);
  const cuneTop = highest(P('Cuneate fasciculus#r'));
  const dorsalColumnArm = line([{ at: dorsalEntryArm }, { tube: 'Cuneate fasciculus#r' }, { at: cuneTop }]);
  /** from a dorsal column nucleus across the medulla and up the medial lemniscus to the thalamus of the other side, then to the cortex */
  const lemniscus = (from: Vec3, s: Side): Vec3[] => drawn(from, stem('Medulla oblongata', s, 0.002), stem('Pons', s, 0.004), stem('Midbrain', s, 0.005), thal(s));
  const toCortex = (s: Side, to: Vec3) => bow(thal(s), to, outward(s, 0.012));
  // the command: hand area of the left motor cortex, internal capsule, base of the peduncle, pons, pyramid, decussation
  const lcsTop = highest(P('Lateral corticospinal tract#r'));
  const corticospinalBrain = (from: Vec3, s: Side): Vec3[] => [...bow(from, stem('Base of peduncle', s, 0.008), outward(s, 0.01)), ...drawn(stem('Base of peduncle', s, 0.008), stem('Pons', s, 0.006), has(`Pyramid of medulla oblongata@${s}`) ? mid(`Pyramid of medulla oblongata@${s}`) : stem('Medulla oblongata', s, 0.003), [cx, lcsTop[1] + 0.004, lcsTop[2]], lcsTop).slice(1)];
  const lcsDown = (to: Vec3) => line([{ at: lcsTop }, { tube: 'Lateral corticospinal tract#r' }, { at: atHeight('Lateral corticospinal tract#r', to[1]) }]);
  const bicepsParts = ['Short head of biceps brachii@r', 'Long head of biceps brachii@r', 'Brachialis muscle@r'];
  const biceps = bicepsParts.find(has);
  const armMotor = line([{ at: ventralArm }, { tube: 'Roots of brachial plexus@r' }, { tube: 'Superior trunk of brachial plexus@r' }, { tube: 'Anterior division of superior trunk of brachial plexus@r' }, { tube: 'Musculocutaneous nerve@r' }, ...(biceps ? [{ middle: biceps }] : [])]);

  // ---- the leg: the femoral nerve (L2 to L4) to the quadriceps, the sciatic nerve (L4 to S3) to the hamstrings and the sole
  const legSide = (s: Side) => {
    const fTop = highest(P(`Femoral nerve@${s}`)), sTop = highest(P(`Sciatic nerve@${s}`));
    const quad = [`Rectus femoris muscle@${s}`, `Vastus medialis muscle@${s}`].find(has), ham = [`Semitendinosus muscle@${s}`, `Long head of biceps femoris@${s}`].find(has);
    const dorsalL4 = atHeight(`Posterior horn of spinal cord#${s}`, yL4), ventralL4 = atHeight(`Anterior horn of spinal cord#${s}`, yL4);
    const dorsalS1 = atHeight(`Posterior horn of spinal cord#${s}`, yS1), ventralS1 = atHeight(`Anterior horn of spinal cord#${s}`, yS1);
    const cauda = has(`Cauda equina#${s}`) ? atHeight(`Cauda equina#${s}`, (sTop[1] + yS1) / 2) : [(sTop[0] + dorsalS1[0]) / 2, (sTop[1] + dorsalS1[1]) / 2, (sTop[2] + dorsalS1[2]) / 2] as Vec3;
    const femoral = (out: boolean) => line(out ? [{ at: fTop }, { tube: `Femoral nerve@${s}` }, ...(quad ? [{ middle: quad }] : [])] : [...(quad ? [{ middle: quad }] : [{ at: lowest(P(`Femoral nerve@${s}`)) }]), { tube: `Femoral nerve@${s}` }, { at: fTop }]);
    const sciaticToHam = line([{ at: sTop }, { tube: `Sciatic nerve@${s}` }, ...(ham ? [{ middle: ham }] : [])]);
    const plantar = P(`Medial plantar nerve@${s}`), sole = plantar.length >= 6 ? farthest(plantar, mid(`Tibial nerve@${s}`)) : lowest(P(`Tibial nerve@${s}`));
    const soleUp = line([{ at: sole }, { tube: `Medial plantar nerve@${s}` }, { tube: `Tibial nerve@${s}` }, { tube: `Sciatic nerve@${s}` }, { at: sTop }]);
    return { fTop, sTop, quad, ham, dorsalL4, ventralL4, dorsalS1, ventralS1, cauda, femoral, sciaticToHam, soleUp, sole };
  };
  const R = legSide('r'), L = legSide('l');
  const gracTop = has('Gracile fasciculus#r') ? highest(P('Gracile fasciculus#r')) : cuneTop;
  const gracileUp = (from: Vec3) => line([{ at: from }, { tube: 'Gracile fasciculus#r' }, { at: gracTop }]);
  const spinothalamicUp = (from: Vec3, s: Side): Vec3[] => {
    const top = has(`Lateral spinothalamic tract#${s}`) ? highest(P(`Lateral spinothalamic tract#${s}`)) : cuneTop;
    return [...line([{ at: from }, { tube: `Lateral spinothalamic tract#${s}` }, { at: top }]), ...drawn(top, stem('Medulla oblongata', s, 0.006), stem('Pons', s, 0.008), stem('Midbrain', s, 0.008), thal(s)).slice(1)];
  };
  const across = (a: Vec3, b: Vec3): Vec3[] => drawn(a, [cx, (a[1] + b[1]) / 2, Math.max(a[2], b[2]) + 0.002], b);   // through the anterior white commissure (drawn)

  // ---- the corticospinal speed, from the central motor conduction time over this body's drawn path
  const csArmPath = [...corticospinalBrain(handM1, 'l'), ...lcsDown(ventralArm).slice(1)];
  const vCsArm = lengthOf(csArmPath) / ((CMCT_ARM_MS - SYNAPSE_MS) / 1000);
  const csLegPath = [...corticospinalBrain(legM1, 'l'), ...lcsDown(R.ventralL4).slice(1)];
  const vCsLeg = lengthOf(csLegPath) / ((CMCT_LEG_MS - SYNAPSE_MS) / 1000);

  // ---- tracks shared by every state
  const box = (pts: Vec3[], pad = 0.04): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };
  const COLOURS: Record<Signal['kind'], Vec3> = { sens: SENS, motor: MOTOR, inhib: INHIB, stim: STIM, painD: PAIN_D, painC: PAIN_C };
  const NAMES: Record<Signal['kind'], string> = { sens: 'Sensory (afferent) signal', motor: 'Motor (efferent) signal', inhib: 'Inhibitory interneuron signal', stim: 'Stimulus', painD: 'Sharp pain (Aδ)', painC: 'Dull pain (C)' };

  /** one state: its signals (times in ms of life), the map from life to t, and what lights up */
  const state = (o: {
    key: string; name: string; signals: Timed[]; w: Warp; seconds: number; shown: number; uneven?: boolean; kind: Motion['kind'];
    lit: { refs: string[]; at: number; colour: [number, number, number]; hold?: number }[]; phases: MotionPhase[]; items: Readout[]; readNote: string; span: string; scale: string; note: string;
    limbs?: Limb[];
    /** more tracks (parts shown) */
    extra?: Track[];
  }): BodyState => {
    const timed = o.signals;
    const trail = TRAIL_SHOWN_DRAWN / o.shown, tracks: Track[] = [];
    if (o.limbs?.length) tracks.push({ kind: 'limbs', limbs: o.limbs } as LimbsTrack);
    for (const kind of Object.keys(COLOURS) as Signal['kind'][]) {
      const lanes: StreamLane[] = [];
      for (const s of timed) {
        if (s.sig.kind !== kind || s.pts.length < 2) continue;
        const t0 = o.w.t(s.ms[0]), t1 = o.w.t(s.ms[s.ms.length - 1]);
        if (!(t1 > t0)) continue;
        lanes.push({ points: s.pts, times: s.ms.map((m) => o.w.t(m) - t0), pulses: [[t0, Math.min(1, t1)]], train: kind === 'stim' ? 1 : TRAIN_DRAWN, trail: kind === 'stim' ? 0 : trail });
      }
      if (lanes.length) tracks.push({ kind: 'stream', name: NAMES[kind], colors: [COLOURS[kind]], radius: kind === 'stim' ? DOT_DRAWN * 2.2 : DOT_DRAWN, minPx: kind === 'stim' ? 12 : 7, lanes, brightness: 1.4 });
    }
    // lit muscles and brain regions: on at the arrival, held, then fading (a colour over the part, as walking lights its muscles)
    // (one track a part: where a part is lit more than once, the strongest colour of the moment wins)
    const byRef = new Map<string, [number, number, number, number][]>();
    for (const l of o.lit) {
      const hold = l.hold ?? TWITCH_MS_DRAWN;
      const colors = Array.from({ length: N }, (_, k) => {
        const m = o.w.ms(k / (N - 1)) - l.at;
        const a = m < 0 ? 0 : m < hold ? 1 : Math.max(0, 1 - (m - hold) / FADE_MS_DRAWN);
        return [...l.colour, 0.85 * a] as [number, number, number, number];
      });
      for (const ref of l.refs) { const c = byRef.get(ref); if (!c) byRef.set(ref, colors.map((x) => [...x] as [number, number, number, number])); else colors.forEach((x, k) => { if (x[3] > c[k][3]) c[k] = [...x] as [number, number, number, number]; }); }
    }
    for (const [ref, colors] of byRef) tracks.push({ kind: 'deform', part: ref, mode: 'colour', origin: [0, 0, 0], colors, glow: 0.45 } as DeformTrack);
    if (o.extra) tracks.push(...o.extra);
    const lifeCurve: Curve = Array.from({ length: 128 }, (_, k) => +o.w.ms(k / 127).toFixed(2));
    tracks.push({ kind: 'readout', items: [{ label: 'Real time', unit: 'ms', values: lifeCurve, digits: 1 }, ...o.items], note: o.readNote });
    // the phases in order, each a little after the one before (a phase that would begin at the same moment is nudged)
    const phases = o.phases.map((p) => ({ ...p }));
    for (let i = 1; i < phases.length; i++) phases[i].at = Math.min(0.99, Math.max(phases[i].at, phases[i - 1].at + 0.01));
    phases[0].at = 0;
    const motion: Motion = { kind: o.kind, seconds: o.seconds, shown: o.shown, loop: true, uneven: o.uneven, span: o.span, scale: o.scale, note: o.note, phases, tracks };
    return { key: o.key, name: o.name, motion };
  };
  const legsText = (t: Timed) => t.legs.filter((l) => l.mm > 0);
  const quads = (s: Side) => ['Rectus femoris muscle', 'Vastus lateralis muscle', 'Vastus medialis muscle', 'Vastus intermedius muscle'].map((m) => `${m}@${s}`);
  const hams = (s: Side) => ['Long head of biceps femoris', 'Short head of biceps femoris', 'Semitendinosus muscle', 'Semimembranosus muscle'].map((m) => `${m}@${s}`);
  const shared = 'The nerves, roots, plexus and spinal tracts are the atlas\'s own meshes, followed along their centre lines; the paths inside the brainstem and brain (medial lemniscus, internal capsule, both decussations) are not modelled as tracts in the atlas and are drawn as straight or bowed links between landmarks it has, and so are the lumbar and sacral roots in the spinal canal, the heights of the cord segments and the hand and leg areas of the cortex. Each dot is a signal drawn far larger than an axon, with a short trail, seen through the tissue. A real nerve carries thousands of axons, and a stimulus fires many of them; one pulse stands for the volley.';

  // ================================================================ 01 touch and reach
  const states: BodyState[] = [];
  {
    const sens = timeOf({ kind: 'sens', start: 0, legs: [
      { pts: armNerve, v: V_AB_DRAWN, what: 'Fingertip to the dorsal root ganglion (median nerve, Aβ)' },
      { pts: armRoot, v: V_AB_DRAWN, what: 'Dorsal root into the cord' },
      { pts: dorsalColumnArm, v: V_AB_DRAWN, what: 'Up the cuneate fasciculus (the same axon)' },
      { pts: [cuneTop], ms: SYNAPSE_MS, what: 'Synapse, nucleus cuneatus' },
      { pts: lemniscus(cuneTop, 'l'), v: V_CENTRAL_DRAWN, what: 'Across the medulla, up the medial lemniscus (drawn)' },
      { pts: [thal('l')], ms: SYNAPSE_MS, what: 'Synapse, thalamus' },
      { pts: toCortex('l', handS1), v: V_CENTRAL_DRAWN, what: 'Thalamus to the postcentral gyrus (drawn)' },
    ] });
    const arrive = sens.end;
    const motorStart = arrive + 1e-3;                                    // (the decision: not drawn to scale, see the warp)
    const mot = timeOf({ kind: 'motor', start: motorStart, legs: [
      { pts: corticospinalBrain(handM1, 'l'), v: vCsArm, what: 'Motor cortex to the pyramidal decussation (drawn)' },
      { pts: lcsDown(ventralArm), v: vCsArm, what: 'Down the lateral corticospinal tract' },
      { pts: [ventralArm], ms: SYNAPSE_MS, what: 'Synapse, anterior horn' },
      { pts: armMotor, v: V_MOTOR_ARM, what: 'Ventral root, plexus, musculocutaneous nerve' },
      { pts: [armMotor[armMotor.length - 1] ?? ventralArm], ms: SYNAPSE_MS, what: 'Neuromuscular junction' },
    ] });
    const stim = timeOf({ kind: 'stim', start: 0, legs: [{ pts: [tip], ms: 3, what: 'Touch' }] });
    const moveAt = mot.end + EMD_MS, endLife = Math.max(mot.end + TWITCH_MS_DRAWN + FADE_MS_DRAWN, moveAt + REACH_MS_DRAWN + 100);
    // the phases' bounds in life; each phase is slowed SLOW_REACH_DRAWN times but shown for at least MIN_PHASE_SHOWN_DRAWN, and the decision for DECIDE_SHOWN_DRAWN
    const bounds = [0, TAP_SHOWN_MS_DRAWN, sens.legs[2].at, sens.legs[3].at, sens.legs[6].at, arrive, motorStart, mot.legs[2].at, mot.end, endLife];
    const knots: [number, number][] = [[0, 0]];
    for (let i = 1; i < bounds.length; i++) knots.push([bounds[i], knots[i - 1][1] + (i === 6 ? DECIDE_SHOWN_DRAWN : i === bounds.length - 1 ? Math.max(TWITCH_SHOWN_DRAWN, ((endLife - mot.end) / 1000) * SLOW_MOVE_DRAWN) : Math.max(MIN_PHASE_SHOWN_DRAWN, ((bounds[i] - bounds[i - 1]) / 1000) * SLOW_REACH_DRAWN))]);
    const body = knots[knots.length - 1][1], shown = body / (1 - REST_SHARE_DRAWN);
    const w = warp([...knots.map(([a, b]) => [a, b / shown] as [number, number]), [endLife + 1e-3, 1]]);
    const phaseLife = bounds.slice(1).map((b, i) => b - bounds[i]);
    // the reach, and the arm let down again in the quiet stretch at the end of the loop (drawn)
    const reach = (t: number) => minJerk((w.ms(t) - moveAt) / REACH_MS_DRAWN) * (1 - minJerk((t - (1 - REST_SHARE_DRAWN)) / REST_SHARE_DRAWN));
    const brainBox = box([thal('l'), handS1, handM1, cuneTop], 0.05), armBox = box([...armNerve, dorsalEntryArm], 0.05);
    const csMs = mot.legs.slice(0, 2).reduce((a, l) => a + l.ms, 0), periphMs = mot.legs[3]?.ms ?? 0;
    states.push(state({
      key: 'reach', name: 'Touch and reach', kind: 'schematic', signals: [stim, sens, mot], w, seconds: endLife / 1000, shown, uneven: true,
      lit: [{ refs: ['Thalamus@l'], at: sens.legs[5]?.at ?? arrive, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }, { refs: ['Postcentral gyrus@l'], at: arrive, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }, { refs: ['Precentral gyrus@l'], at: motorStart - 1e-3, colour: LIT, hold: 8 }, { refs: bicepsParts, at: mot.end, colour: LIT, hold: EMD_MS + REACH_MS_DRAWN }],
      limbs: jR ? [armLimb(jR, sample((t) => REACH_SHOULDER_DRAWN * DEG * reach(t), N), sample((t) => REACH_ELBOW_DRAWN * DEG * reach(t), N))] : undefined,
      span: 'A touch on the right middle fingertip, and the reach that answers it',
      scale: `Slowed about ${SLOW_REACH_DRAWN} times, but each step is held on screen for at least ${MIN_PHASE_SHOWN_DRAWN} s, so short steps are slowed more: in life the touch takes ${fmt(arrive, 1)} ms to reach the cortex and the command ${fmt(mot.end - motorStart, 1)} ms to reach the biceps. Step by step in life: ${['touch', 'up the arm', 'dorsal column', 'medulla to thalamus', 'to the cortex'].map((n, i) => `${n} ${fmt(phaseLife[i], 1)} ms`).join(', ')}; deciding: not to scale (shown as ${DECIDE_SHOWN_DRAWN} s; it takes far longer than either signal); ${['down the corticospinal tract', 'anterior horn to biceps'].map((n, i) => `${n} ${fmt(phaseLife[i + 6], 1)} ms`).join(', ')}; then the movement, ${fmt(EMD_MS)} ms before force (electromechanical delay) and a ${REACH_MS_DRAWN} ms reach (drawn), shown ${SLOW_MOVE_DRAWN} times slower than life.`,
      note: `Schematic: the path is anatomical and each stretch is timed by a cited speed over its length measured on this body, but the speeds inside the brain are drawn and so is the pause to decide. ${shared}`,
      items: [
        { label: 'Touch: path', unit: 'mm', text: fmt(lengthOf(sens.pts) * 1000) },
        { label: 'Touch: time', unit: 'ms', text: fmt(arrive, 1) },
        { label: 'Touch: Aβ speed', unit: 'm/s', text: String(V_AB_DRAWN) },
        { label: 'Command: path', unit: 'mm', text: fmt((lengthOf(csArmPath) + lengthOf(armMotor)) * 1000) },
        { label: 'Command: time', unit: 'ms', text: fmt(mot.end - motorStart, 1) },
        { label: 'Corticospinal speed', unit: 'm/s', text: fmt(vCsArm) },
        { label: 'Motor axon speed', unit: 'm/s', text: String(V_MOTOR_ARM) },
        { label: 'Felt and sent by', unit: '', text: 'Left brain' },
      ],
      readNote: `Touch: Aβ fibre (myelinated, ${RANGE.Ab[0]}–${RANGE.Ab[1]} m/s), ${legsText(sens).map((l) => `${l.what[0].toLowerCase()}${l.what.slice(1)} ${fmt(l.mm)} mm, ${fmt(l.ms, 1)} ms`).join('; ')}. Command: corticospinal (cortex to anterior horn, ${fmt(lengthOf(csArmPath) * 1000)} mm, ${fmt(csMs, 1)} ms), then the α motor axon (${fmt(lengthOf(armMotor) * 1000)} mm, ${fmt(periphMs, 1)} ms). The right hand is felt and moved by the left hemisphere (contralateral). Lengths are measured on this body along the drawn path; times are length over speed plus ${SYNAPSE_MS} ms at each synapse. Speeds: Henley Table 21.1 (ranges), Alanazy 2020 (motor), Jaiser 2015 (central motor conduction time ${CMCT_ARM_MS} ms to the arm, from which the corticospinal speed is worked out). Speeds inside the brain are drawn (${V_CENTRAL_DRAWN} m/s). The real-time clock stands still while the brain decides, which is not drawn.`,
      phases: [
        { at: 0, name: 'Touch: a receptor fires', text: 'A touch deforms mechanoreceptors in the skin of the fingertip (Meissner and Merkel endings). Their membranes depolarise; at threshold an action potential starts in a large, myelinated Aβ axon of the median nerve.', frame: armBox },
        { at: w.t(TAP_SHOWN_MS_DRAWN), name: 'Up the arm by saltatory conduction', text: `The signal jumps from node to node of Ranvier at about ${V_AB_DRAWN} m/s, up the median nerve, through the brachial plexus to the dorsal root. The cell body of this first-order neuron sits in the dorsal root ganglion; its axon does not synapse there.` },
        { at: w.t(sens.legs[2]?.at ?? 0), name: 'Up the dorsal column, same side', text: 'In the cord the same axon turns upward in the dorsal column (fasciculus cuneatus, for the arm), on the same side as the hand. Fine touch, vibration and position travel this way: the dorsal column–medial lemniscus pathway.', frame: box([dorsalEntryArm, cuneTop, thal('l')], 0.06) },
        { at: w.t(sens.legs[3]?.at ?? 0), name: 'Cross in the medulla, relay in the thalamus', text: 'In the medulla it synapses in the nucleus cuneatus. The second neuron crosses the midline at once and rises as the medial lemniscus to the thalamus (ventral posterolateral nucleus), where the third neuron begins.', frame: brainBox },
        { at: w.t(sens.legs[6]?.at ?? arrive), name: 'Felt: somatosensory cortex', text: `The third neuron reaches the hand area of the left postcentral gyrus (primary somatosensory cortex): the right hand is felt by the left hemisphere. In life this took about ${fmt(arrive, 0)} ms here.` },
        { at: w.t(arrive) + 1e-4, name: 'Deciding to reach (not to scale)', text: 'Association areas and the premotor cortex plan a movement; this takes much longer than either signal and is not drawn to scale. Then upper motor neurons in the hand and arm area of the left precentral gyrus (primary motor cortex) fire.' },
        { at: w.t(motorStart), name: 'Down the corticospinal tract', text: `The command runs down through the internal capsule, the cerebral peduncle and the pons to the pyramids. At the pyramidal decussation most fibres cross, and descend in the right lateral corticospinal tract. Cortex to cervical cord takes about ${CMCT_ARM_MS} ms (central motor conduction time, measured with magnetic stimulation).`, frame: box([handM1, lcsTop, ventralArm], 0.06) },
        { at: w.t(mot.legs[2]?.at ?? motorStart), name: 'Anterior horn to biceps', text: `The upper motor neuron synapses on a lower (α) motor neuron in the anterior horn at C5–C6. Its axon leaves by the ventral root, through the brachial plexus and the musculocutaneous nerve, at about ${V_MOTOR_ARM} m/s.`, frame: box([ventralArm, ...armMotor], 0.06) },
        { at: w.t(mot.end), name: 'Contraction', text: `At the neuromuscular junction acetylcholine is released onto nicotinic receptors; the muscle fibres depolarise and contract. Biceps and brachialis flex the elbow: about ${fmt(EMD_MS)} ms after the signal arrives force begins (the electromechanical delay: calcium release and cross-bridges taking up the slack), and the forearm rises. The movement's size and speed are drawn (a smooth, minimum-jerk reach of ${REACH_ELBOW_DRAWN}° at the elbow).` },
      ],
    }));
  }

  // ================================================================ 02 the knee jerk, and 05 phase by phase
  const kneeJerk = (phased: boolean): BodyState => {
    const tap = R.quad ? mid(R.quad) : R.femoral(false)[0];
    const tendon = R.quad ? add(lowest(P(R.quad)), [0, -TAP_BELOW_RECTUS_DRAWN, 0.01]) : add(tap, [0, -0.15, 0.03]);
    const aff = timeOf({ kind: 'sens', start: 0, legs: [
      { pts: R.femoral(false), v: V_IA_DRAWN, what: 'Quadriceps spindle up the femoral nerve (Ia)' },
      { pts: drawn(R.fTop, R.dorsalL4), v: V_IA_DRAWN, what: 'Lumbar root into the cord at L4 (drawn)' },
      { pts: drawn(R.dorsalL4, R.ventralL4), v: V_IA_DRAWN, what: 'Into the anterior horn' },
      { pts: [R.ventralL4], ms: SYNAPSE_MS, what: 'One synapse on the α motor neuron' },
    ] });
    const synAt = aff.legs[3].at, monoEnd = aff.end;
    const eff = timeOf({ kind: 'motor', start: monoEnd, legs: [
      { pts: drawn(R.ventralL4, R.fTop), v: V_MOTOR_LEG, what: 'Ventral root (drawn)' },
      { pts: R.femoral(true), v: V_MOTOR_LEG, what: 'Down the femoral nerve to the quadriceps' },
      { pts: [R.femoral(true).slice(-1)[0] ?? R.fTop], ms: SYNAPSE_MS, what: 'Neuromuscular junction' },
    ] });
    const inter: Vec3 = [(R.dorsalL4[0] + R.ventralS1[0]) / 2 + 0.0015, (R.dorsalL4[1] + R.ventralS1[1]) / 2, (R.dorsalL4[2] + R.ventralS1[2]) / 2];
    const inh1 = timeOf({ kind: 'inhib', start: synAt, legs: [{ pts: drawn(R.ventralL4, inter), v: V_IA_DRAWN, what: 'Ia collateral' }, { pts: [inter], ms: SYNAPSE_MS, what: 'Synapse on an inhibitory interneuron' }, { pts: drawn(inter, R.ventralS1), v: V_CENTRAL_DRAWN, what: 'Interneuron to the hamstring motor neurons' }, { pts: [R.ventralS1], ms: SYNAPSE_MS, what: 'Inhibitory synapse' }] });
    const up = timeOf({ kind: 'sens', start: aff.legs[2].at, legs: [
      { pts: gracileUp(R.dorsalL4), v: V_IA_DRAWN, what: 'Up the gracile fasciculus' },
      { pts: [gracTop], ms: SYNAPSE_MS, what: 'Synapse, nucleus gracilis' },
      { pts: lemniscus(gracTop, 'l'), v: V_CENTRAL_DRAWN, what: 'Medial lemniscus (drawn)' },
      { pts: [thal('l')], ms: SYNAPSE_MS, what: 'Synapse, thalamus' },
      { pts: toCortex('l', legS1), v: V_CENTRAL_DRAWN, what: 'To the leg area of the cortex' },
    ] });
    const stim = timeOf({ kind: 'stim', start: 0, legs: [{ pts: [tendon], ms: 3, what: 'Tap' }] });
    const kickAt = eff.end, brainAt = up.end, quietAt = inh1.end;
    const endLife = Math.max(kickAt, brainAt) + TWITCH_MS_DRAWN + FADE_MS_DRAWN, moveAt = kickAt + EMD_MS, moveEnd = Math.max(endLife + 1, KNEE_FORCE_MS + KNEE_RISE_MS + 2 * SWING_MS_DRAWN);
    const amp = KICK_SLOPE * TAP_V_DRAWN - KICK_OFFSET;
    let w: Warp, shown: number;
    const cuts = [0, TAP_SHOWN_MS_DRAWN, synAt, monoEnd, kickAt, endLife, moveEnd];
    if (phased) { const np = cuts.length - 1; shown = PHASE_SHOWN_DRAWN * np / (1 - REST_SHARE_DRAWN); w = warp([...cuts.map((c, i) => [c, (i * PHASE_SHOWN_DRAWN) / shown] as [number, number]), [moveEnd + 1e-3, 1]]); }
    else { const b1 = (endLife / 1000) * SLOW_KNEE_DRAWN, b2 = ((moveEnd - endLife) / 1000) * SLOW_MOVE_DRAWN; shown = (b1 + b2) / (1 - REST_SHARE_DRAWN); w = warp([[0, 0], [endLife, b1 / shown], [moveEnd, (b1 + b2) / shown], [moveEnd + 1e-3, 1]]); }
    // the leg posed as if seated throughout: the lines through it, and the tap, carried into that pose by the movement rig's weights (as the shader carries the nerves)
    const seat = (p: Vec3): Vec3 => {
      if (!jR) return p;
      const sm = (a: number, b: number, x: number) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };
      const S = jR, gl = Math.hypot(GROIN_DRAWN.out, 1), gd: Vec3 = [(S.s * GROIN_DRAWN.out) / gl, -1 / gl, 0];
      const m = p[0] * S.s < -0.005 || p[1] > S.hip[1] + 0.12 ? 0 : sm(GROIN_DRAWN.from, GROIN_DRAWN.to, (p[0] - S.hip[0]) * gd[0] + (p[1] - S.hip[1]) * gd[1] + (p[2] - S.hip[2]) * gd[2]) * sm(-0.005, 0.025, p[0] * S.s);
      if (m <= 0) return p;
      const rotX = (q: Vec3, c: Vec3, a: number): Vec3 => { const y = q[1] - c[1], z = q[2] - c[2], co = Math.cos(a), si = Math.sin(a); return [q[0], c[1] + y * co - z * si, c[2] + y * si + z * co]; };
      const wk = m * sm(-KNEE_EASE_DRAWN, KNEE_EASE_DRAWN, -(p[1] - S.knee[1]));
      return rotX(rotX(p, S.knee, wk * SEAT_KNEE_DRAWN * DEG), S.hip, -m * SEAT_HIP_DRAWN * DEG);
    };
    // most of the spindle's report goes, uncrossed, to the cerebellum: up to Clarke's nucleus (drawn, above L4), the posterior spinocerebellar tract (the atlas's), the inferior cerebellar peduncle (drawn) to the cerebellum of the same side
    const clarke = atHeight('Posterior horn of spinal cord#r', R.dorsalL4[1] + CLARKE_ABOVE_L4_DRAWN), DSCT = 'Posterior spinocerebellar tract#r';
    const dsctTop = has(DSCT) ? highest(P(DSCT)) : clarke, cereb = has('Anterior quadrangular lobule@r') ? mid('Anterior quadrangular lobule@r') : has('Biventral lobule@r') ? mid('Biventral lobule@r') : thal('r');   // (the posterior spinocerebellar tract ends as mossy fibres in the anterior lobe and the paramedian (biventral) lobule of its own side, not in the tonsil)
    const cer = timeOf({ kind: 'sens', start: aff.legs[2].at, legs: [
      { pts: drawn(R.dorsalL4, clarke), v: V_IA_DRAWN, what: 'Up to Clarke\'s nucleus (drawn)' }, { pts: [clarke], ms: SYNAPSE_MS, what: 'Synapse, Clarke\'s nucleus' },
      { pts: [clarke, ...line([{ at: clarke }, { tube: DSCT }, { at: dsctTop }])], v: V_IA_DRAWN, what: 'Up the posterior spinocerebellar tract, same side' },
      { pts: drawn(dsctTop, cereb), v: V_IA_DRAWN, what: 'Inferior cerebellar peduncle to the cerebellum (drawn)' },
    ] });
    for (const x of [aff, eff, inh1, up, stim, cer]) x.pts = x.pts.map(seat);
    const legBox = box([...R.femoral(true).map(seat), R.dorsalL4, seat(tendon)], 0.05);
    const computed = kickAt;
    const lit = [{ refs: CEREBELLUM_R.filter(has), at: cer.end, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }, { refs: quads('r'), at: kickAt, colour: LIT, hold: EMD_MS + KNEE_RISE_MS }, { refs: hams('r'), at: quietAt, colour: CALM }, { refs: ['Postcentral gyrus@l'], at: brainAt, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }, { refs: ['Thalamus@l'], at: up.legs[3]?.at ?? brainAt, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }];
    const tText = (a: number) => `${fmt(a, 1)} ms`;
    const phases: MotionPhase[] = [
      { at: 0, name: 'Tap: the muscle is stretched', text: 'The hammer strikes the patellar ligament below the kneecap. That pulls on the quadriceps tendon and stretches the quadriceps a little, and its muscle spindles (stretch receptors lying among the muscle fibres) fire.', frame: legBox, from: [0.6, 0.1, 1] },
      { at: w.t(TAP_SHOWN_MS_DRAWN), name: 'Ia afferent to the cord', text: `The spindles' Ia axons, the largest and fastest sensory fibres (${RANGE.Aa[0]}–${RANGE.Aa[1]} m/s), carry the signal up the femoral nerve and in by the dorsal root at L2–L4. Their cell bodies are in the dorsal root ganglia.` },
      { at: w.t(synAt), name: 'One synapse in the cord', text: `In the anterior horn each Ia axon synapses directly on α motor neurons of the same muscle: a monosynaptic reflex, one synaptic delay (about ${SYNAPSE_MS} ms, the textbook figure; a fast central synapse at body temperature can take as little as 0.15 ms, see the Synapse scene). A collateral excites an inhibitory interneuron that silences the motor neurons of the antagonist, the hamstrings (reciprocal inhibition).`, frame: box([R.dorsalL4, R.ventralS1, R.fTop], 0.12) },
      { at: w.t(monoEnd), name: 'Motor signal back to the quadriceps', text: `The α motor neurons fire down the ventral root and the femoral nerve at about ${V_MOTOR_LEG} m/s. Meanwhile the hamstrings are told to relax (blue), so the knee can straighten unopposed.`, frame: legBox },
      { at: w.t(kickAt), name: 'Kick; the brain hears afterwards', text: `The quadriceps contracts. Worked out on this body: ${tText(computed)} from tap to the muscle, against ${KNEE_JERK_MS[0]} ± ${KNEE_JERK_MS[1]} ms measured in young adults. Much of the spindle's report also goes, uncrossed, up the posterior spinocerebellar tract to the cerebellum of the same side (unconscious proprioception, ${tText(cer.end)} here); a branch rises in the dorsal column to the cortex (${tText(brainAt)}). The reflex was already under way: even an instant answer from the cortex would need about ${CMCT_LEG_MS} ms more just to reach the lumbar cord.`, frame: box([...R.femoral(true).map(seat), thal('l'), legS1], 0.05) },
      { at: w.t(endLife), name: 'The leg swings up', text: `Force comes about ${fmt(KNEE_FORCE_MS, 0)} ms after the tap and peaks ${fmt(KNEE_RISE_MS, 0)} ms later (measured), the knee extending about ${fmt(amp, 0)}° for a firm tap (worked out from the measured relation of kick to hammer speed); then the leg falls back and swings a little, like a pendulum, before it settles (drawn). A brisk, spreading or repeated (clonic) jerk points to an upper motor neuron lesion; an absent one to damage of the arc: the femoral nerve or the roots L2–L4.`, frame: legBox, from: [1, 0.1, 0.3] },
    ];
    return state({
      key: phased ? 'kneephases' : 'kneejerk', name: phased ? 'Knee jerk, phase by phase' : 'Knee-jerk reflex', kind: 'schematic', signals: [stim, aff, eff, inh1, up, cer], w, seconds: moveEnd / 1000 / (1 - REST_SHARE_DRAWN), shown, uneven: true, lit,
      limbs: jR ? [legLimb(jR, sample(() => SEAT_HIP_DRAWN * DEG, 2), sample((t) => (SEAT_KNEE_DRAWN - kickAt_(w.ms(t), amp)) * DEG, N), [0, 0])] : undefined,
      span: 'One knee-jerk (patellar) reflex, right leg',
      scale: phased ? `Each of the ${cuts.length - 1} phases is shown for ${PHASE_SHOWN_DRAWN} s whatever its length in life: ${phases.map((p, i) => `${p.name} ${fmt(cuts[i + 1] - cuts[i], 1)} ms`).join('; ')}.` : `The signals are slowed ${SLOW_KNEE_DRAWN} times: tap to contraction takes ${fmt(kickAt, 1)} ms in life here, ${fmt((kickAt / 1000) * SLOW_KNEE_DRAWN, 1)} s on screen. The leg's movement (${fmt(moveEnd - endLife, 0)} ms in life) is slowed ${SLOW_MOVE_DRAWN} times.`,
      note: `Schematic: the path is anatomical and each stretch is timed by a cited speed over its length on this body; the spinal circuit is drawn inside the atlas's grey matter at drawn segment heights. The right leg is posed as if seated (thigh level, knee at a right angle: drawn; the rest of the body stands), and its lines are carried into that pose. The kick's timing and size are measured (force latency and contraction time, Dixon and Howe 2005; size from a ${TAP_V_DRAWN} m/s tap, drawn, by Tham et al. 2013); the swing after it is drawn. The leg is turned at the hip and knee by the movement rig's weights, as walking turns it. ${shared}`,
      items: [
        { label: 'Ia afferent', unit: 'mm', text: fmt(aff.legs[0].mm + aff.legs[1].mm + aff.legs[2].mm) },
        { label: 'Ia time', unit: 'ms', text: fmt(aff.legs[0].ms + aff.legs[1].ms + aff.legs[2].ms, 1) },
        { label: 'Motor axon', unit: 'mm', text: fmt(eff.legs[0].mm + eff.legs[1].mm) },
        { label: 'Motor time', unit: 'ms', text: fmt(eff.legs[0].ms + eff.legs[1].ms, 1) },
        { label: 'Tap to muscle, here', unit: 'ms', text: fmt(kickAt, 1) },
        { label: 'Measured (EMG)', unit: 'ms', text: `${KNEE_JERK_MS[0]} ± ${fmt(KNEE_JERK_MS[1], 1)}` },
        { label: 'Reaches left cortex', unit: 'ms', text: fmt(brainAt, 1) }, { label: 'Reaches right cerebellum', unit: 'ms', text: fmt(cer.end, 1) },
        { label: 'Ia speed', unit: 'm/s', text: String(V_IA_DRAWN) },
        { label: 'Knee extended by', unit: '°', values: sample((t) => kickAt_(w.ms(t), amp), N), digits: 0, sign: true },
        { label: 'Force begins (measured)', unit: 'ms', text: fmt(KNEE_FORCE_MS, 1) },
      ],
      readNote: `Fibres: Ia (Aα), ${RANGE.Aa[0]}–${RANGE.Aa[1]} m/s in the classical (cat) table, ${V_IA_DRAWN} used, a drawn choice (human group I afferents measure about 55–75 m/s, Macefield et al. 1989, as the spindle scene shows; at those speeds the Ia leg here would take about 0.5–3.4 ms longer); α motor axon ${V_MOTOR_LEG} m/s; two synapses (${fmt(2 * SYNAPSE_MS, 1)} ms: one in the cord, one at the muscle). The reflex stays on the right; the left hemisphere is informed (contralateral). Computed: lengths measured along the drawn path on this body, over the cited speeds, plus ${SYNAPSE_MS} ms a synapse. The measured latency (Khatun 2025) also contains the spindle's own response and the time for EMG to show; the computed one does not. The speed of the lemniscus and thalamocortical fibres is drawn.`,
      phases: phases.map((p, i) => (phased ? { ...p, at: i / (cuts.length - 1) * (1 - REST_SHARE_DRAWN) } : p)),
    });
  };
  const kneeStates = [kneeJerk(false), kneeJerk(true)];
  states.push(kneeStates[0]);

  // ================================================================ 03 the withdrawal reflex (right sole), crossed extensor
  {
    const aff = timeOf({ kind: 'painD', start: 0, legs: [
      { pts: R.soleUp, v: V_AD_DRAWN, what: 'Sole up the tibial and sciatic nerves (Aδ)' },
      { pts: drawn(R.sTop, R.cauda, R.dorsalS1), v: V_AD_DRAWN, what: 'Sacral root up the cauda equina into the cord (drawn)' },
      { pts: [R.dorsalS1], ms: SYNAPSE_MS, what: 'Synapse, posterior horn' },
    ] });
    const inAt = aff.end;
    const interR: Vec3 = [(R.dorsalS1[0] + R.ventralS1[0]) / 2, R.dorsalS1[1] + 0.003, (R.dorsalS1[2] + R.ventralS1[2]) / 2];
    const flex = timeOf({ kind: 'motor', start: inAt, legs: [
      { pts: drawn(R.dorsalS1, interR), v: V_CENTRAL_DRAWN, what: 'Excitatory interneuron' }, { pts: [interR], ms: SYNAPSE_MS, what: 'Synapse' },
      { pts: drawn(interR, R.ventralS1), v: V_CENTRAL_DRAWN, what: 'To flexor motor neurons' }, { pts: [R.ventralS1], ms: SYNAPSE_MS, what: 'Synapse, anterior horn' },
      { pts: drawn(R.ventralS1, R.cauda, R.sTop), v: V_MOTOR_LEG, what: 'Ventral root down the cauda equina (drawn)' },
      { pts: R.sciaticToHam, v: V_MOTOR_LEG, what: 'Sciatic nerve to the hamstrings' }, { pts: [R.sciaticToHam.slice(-1)[0] ?? R.sTop], ms: SYNAPSE_MS, what: 'Neuromuscular junction' },
    ] });
    const inhQ = timeOf({ kind: 'inhib', start: inAt, legs: [
      { pts: drawn(R.dorsalS1, R.ventralL4), v: V_CENTRAL_DRAWN, what: 'Inhibitory interneurons to the quadriceps motor neurons' }, { pts: [R.ventralL4], ms: 2 * SYNAPSE_MS, what: 'Two synapses' },
    ] });
    const crossed = timeOf({ kind: 'motor', start: inAt, legs: [
      { pts: across(R.dorsalS1, L.ventralL4), v: V_CENTRAL_DRAWN, what: 'Commissural interneurons cross the cord' }, { pts: [L.ventralL4], ms: 2 * SYNAPSE_MS, what: 'Synapses, left anterior horn' },
      { pts: drawn(L.ventralL4, L.fTop), v: V_MOTOR_LEG, what: 'Left ventral root (drawn)' }, { pts: L.femoral(true), v: V_MOTOR_LEG, what: 'Left femoral nerve to the quadriceps' }, { pts: [L.femoral(true).slice(-1)[0] ?? L.fTop], ms: SYNAPSE_MS, what: 'Neuromuscular junction' },
    ] });
    const crossPt: Vec3 = [cx, R.dorsalS1[1] + 0.002, Math.max(R.dorsalS1[2], R.ventralS1[2]) + 0.002];
    const stLeft = atHeight('Lateral spinothalamic tract#l', R.dorsalS1[1] + 0.004);
    const pain = timeOf({ kind: 'painD', start: inAt, legs: [
      { pts: drawn(R.dorsalS1, crossPt, stLeft), v: V_CENTRAL_DRAWN, what: 'Second neuron crosses at once (anterior white commissure)' },
      { pts: spinothalamicUp(stLeft, 'l'), v: V_CENTRAL_DRAWN, what: 'Up the left lateral spinothalamic tract (drawn speed)' },
      { pts: [thal('l')], ms: SYNAPSE_MS, what: 'Synapse, thalamus' }, { pts: toCortex('l', legS1), v: V_CENTRAL_DRAWN, what: 'To the cortex' },
    ] });
    const stim = timeOf({ kind: 'stim', start: 0, legs: [{ pts: [R.sole], ms: 4, what: 'Tack' }] });
    const sigEnd = Math.max(flex.end, crossed.end, pain.end) + TWITCH_MS_DRAWN + FADE_MS_DRAWN, moveAt = flex.end + EMD_MS, endLife = Math.max(sigEnd + 1, moveAt + WD_RISE_MS_DRAWN + WD_HOLD_MS_DRAWN);
    const b1 = (sigEnd / 1000) * SLOW_WITHDRAW_DRAWN, b2 = ((endLife - sigEnd) / 1000) * SLOW_MOVE_DRAWN, body = b1 + b2, shown = body / (1 - REST_SHARE_DRAWN);
    const w = warp([[0, 0], [sigEnd, b1 / shown], [endLife, body / shown], [endLife + 1e-3, 1]]);
    const lift = (t: number) => { const ms = w.ms(t); return minJerk((ms - moveAt) / WD_RISE_MS_DRAWN) * (1 - minJerk((ms - (endLife - WD_HOLD_MS_DRAWN / 2)) / (WD_HOLD_MS_DRAWN / 2))); };   // (lifted, held, and put down again before the loop starts over)
    const legsBox = box([...R.soleUp, L.fTop, R.dorsalS1, ...L.femoral(true)], 0.05);
    const affMm = aff.legs[0].mm + aff.legs[1].mm, affMs = aff.legs[0].ms + aff.legs[1].ms;
    states.push(state({
      key: 'withdrawal', name: 'Withdrawal reflex', kind: 'schematic', signals: [stim, aff, flex, inhQ, crossed, pain], w, seconds: endLife / 1000 / (1 - REST_SHARE_DRAWN), shown,
      lit: [{ refs: hams('r'), at: flex.end, colour: LIT, hold: endLife - flex.end - FADE_MS_DRAWN }, { refs: quads('r'), at: inhQ.end, colour: CALM, hold: endLife - inhQ.end - FADE_MS_DRAWN }, { refs: quads('l'), at: crossed.end, colour: LIT, hold: endLife - crossed.end - FADE_MS_DRAWN }, { refs: ['Thalamus@l'], at: pain.legs[2]?.at ?? pain.end, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }, { refs: ['Postcentral gyrus@l'], at: pain.end, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }],
      limbs: jR ? [legLimb(jR, sample((t) => WD_HIP_DRAWN * DEG * lift(t), N), sample((t) => WD_KNEE_DRAWN * DEG * lift(t), N), sample((t) => WD_ANKLE_DRAWN * DEG * lift(t), N))] : undefined,
      span: 'Stepping on a tack with the right foot',
      uneven: true,
      scale: `The signals are slowed ${SLOW_WITHDRAW_DRAWN} times (the slow part is the Aδ fibre: ${fmt(affMs, 0)} ms from sole to cord); the leg's movement, ${fmt(endLife - sigEnd, 0)} ms in life, ${SLOW_MOVE_DRAWN} times.`,
      note: `Schematic: the path is anatomical and the peripheral stretches are timed by cited speeds over this body's lengths; the spinal circuit (several interneurons, drawn as one or two synapses) and the speeds inside the cord and brain are drawn. The right leg is drawn lifting at the hip, knee and ankle (the hip and ankle flexors join the hamstrings; only the hamstrings are lit). The left leg, already straight, is not moved: its quadriceps light as they stiffen to take the weight. The lines stay where they lie at rest: the leg moves after the signals have passed. ${shared}`,
      items: [
        { label: 'Aδ afferent', unit: 'mm', text: fmt(affMm) },
        { label: 'Aδ time', unit: 'ms', text: fmt(affMs, 0) },
        { label: 'Aδ speed', unit: 'm/s', text: String(V_AD_DRAWN) },
        { label: 'Tack to hamstrings, here', unit: 'ms', text: fmt(flex.end, 0) },
        { label: 'Measured (RIII)', unit: 'ms', text: `${RIII_MS[0]}–${RIII_MS[1]}` },
        { label: 'Felt, left cortex', unit: 'ms', text: fmt(pain.end, 0) },
        { label: 'Right knee bent', unit: '°', values: sample((t) => WD_KNEE_DRAWN * lift(t), N), digits: 0 },
      ],
      readNote: `Fibre: Aδ, thinly myelinated, ${RANGE.Ad[0]}–${RANGE.Ad[1]} m/s. Spinothalamic fibres cross in the cord, so the right foot's pain is felt by the left hemisphere. Cord to right hamstrings ${fmt(flex.end - inAt, 1)} ms. Computed: lengths on this body over the cited speeds plus ${SYNAPSE_MS} ms a synapse. The measured window is for EMG in biceps femoris after an electric shock to the sural nerve (Rhudy and France 2011). The leg starts to move ${fmt(EMD_MS)} ms after the hamstrings' signal arrives (the electromechanical delay worked out for the knee jerk); its flexion (hip ${WD_HIP_DRAWN}°, knee ${WD_KNEE_DRAWN}°, ankle ${WD_ANKLE_DRAWN}° in ${WD_RISE_MS_DRAWN} ms) is drawn. Speeds of interneurons and spinothalamic fibres are drawn (${V_CENTRAL_DRAWN} m/s).`,
      phases: [
        { at: 0, name: 'Tack: nociceptors fire', text: 'A sharp point excites free nerve endings (nociceptors) in the sole. The first, sharp pain travels in thinly myelinated Aδ fibres of the medial plantar, tibial and sciatic nerves.', frame: legsBox, from: [0.5, 0.1, 1] },
        { at: w.t(aff.legs[1].at), name: 'Into the cord', text: 'The afferent enters by a dorsal root of the lower lumbar or sacral cord (L4 to S1; drawn here at one height) and synapses in the posterior horn. No single synapse links it to a motor neuron: the withdrawal reflex is polysynaptic, through interneurons.' },
        { at: w.t(inAt), name: 'Withdraw, and stand on the other leg', text: 'Excitatory interneurons fire the flexors of the same leg (the hamstrings bend the knee) while inhibitory interneurons relax its extensors (quadriceps, blue). Commissural interneurons cross the cord and do the opposite on the left: its quadriceps contracts to take the weight (crossed extensor reflex).' },
        { at: w.t(Math.min(flex.end, crossed.end)), name: 'Leg lifted before it hurts', text: `The hamstrings contract about ${fmt(flex.end, 0)} ms after the tack here (in the laboratory this reflex is scored in biceps femoris ${RIII_MS[0]}–${RIII_MS[1]} ms after a shock). The pain signal has crossed in the cord and is still climbing the left spinothalamic tract.`, frame: box([R.dorsalS1, thal('l'), legS1], 0.07) },
        { at: w.t(pain.legs[2]?.at ?? pain.end), name: 'Pain is felt', text: `Relayed in the left thalamus, the signal reaches the leg area of the left postcentral gyrus (${fmt(pain.end, 0)} ms here): the reflex did not wait for the brain: here the pain reaches the cortex at about the time the hamstrings start to contract (the speeds inside the cord and brain are drawn).` },
      ],
    }));
  }

  // ================================================================ 04 touch and pain: the fibres race
  {
    const enter = (s: Side) => atHeight(`Posterior horn of spinal cord#${s}`, dorsalEntryArm[1]);
    const crossPt: Vec3 = [cx, dorsalEntryArm[1] + 0.002, dorsalEntryArm[2] + 0.004];
    const stL = atHeight('Lateral spinothalamic tract#l', dorsalEntryArm[1] + 0.006);
    const painPath = (kind: 'painD' | 'painC', v: number, fibre: string) => timeOf({ kind, start: 0, legs: [
      { pts: [...armNerve, ...armRoot.slice(1)], v, what: `Fingertip to the cord (${fibre})` },
      { pts: drawn(dorsalEntryArm, enter('r')), v, what: 'Into the posterior horn' },
      { pts: [enter('r')], ms: SYNAPSE_MS, what: 'Synapse' },
      { pts: drawn(enter('r'), crossPt, stL), v: V_CENTRAL_DRAWN, what: 'Crosses at once' },
      { pts: spinothalamicUp(stL, 'l'), v: V_CENTRAL_DRAWN, what: 'Left spinothalamic tract' },
      { pts: [thal('l')], ms: SYNAPSE_MS, what: 'Thalamus' }, { pts: toCortex('l', handS1), v: V_CENTRAL_DRAWN, what: 'Cortex' },
    ] });
    const touch = timeOf({ kind: 'sens', start: 0, legs: [
      { pts: [...armNerve, ...armRoot.slice(1)], v: V_AB_DRAWN, what: 'Fingertip to the cord (Aβ)' }, { pts: dorsalColumnArm, v: V_AB_DRAWN, what: 'Dorsal column' },
      { pts: [cuneTop], ms: SYNAPSE_MS, what: 'Nucleus cuneatus' }, { pts: lemniscus(cuneTop, 'l'), v: V_CENTRAL_DRAWN, what: 'Medial lemniscus' },
      { pts: [thal('l')], ms: SYNAPSE_MS, what: 'Thalamus' }, { pts: toCortex('l', handS1), v: V_CENTRAL_DRAWN, what: 'Cortex' },
    ] });
    const d = painPath('painD', V_AD_DRAWN, 'Aδ'), c = painPath('painC', V_C_DRAWN, 'C');
    const stim = timeOf({ kind: 'stim', start: 0, legs: [{ pts: [tip], ms: 20, what: 'Pinprick' }] });
    const endLife = c.end + BRAIN_LIT_MS_DRAWN + FADE_MS_DRAWN * 4;
    const body = (endLife / 1000) * SLOW_SPEEDS_DRAWN, shown = body / (1 - REST_SHARE_DRAWN);
    const w = warp([[0, 0], [endLife, body / shown], [endLife + 1e-3, 1]]);
    const periph = (t: Timed) => t.legs[0];
    states.push(state({
      key: 'speeds', name: 'Touch and pain: fibre speeds', kind: 'schematic', signals: [stim, touch, d, c], w, seconds: endLife / 1000 / (1 - REST_SHARE_DRAWN), shown,
      lit: [{ refs: ['Postcentral gyrus@l'], at: touch.end, colour: BRAIN, hold: 30 }, { refs: ['Postcentral gyrus@l'], at: d.end, colour: [PAIN_D[0], PAIN_D[1], PAIN_D[2]], hold: 40 }, { refs: ['Postcentral gyrus@l'], at: c.end, colour: [PAIN_C[0], PAIN_C[1], PAIN_C[2]], hold: 60 }],
      span: 'A pinprick on the right middle fingertip, carried by three kinds of fibre at once',
      scale: `Even slowed, the Aβ signal is in the cortex in ${fmt((touch.end / 1000) * SLOW_SPEEDS_DRAWN, 2)} s on screen; the C fibre takes ${fmt((c.end / 1000) * SLOW_SPEEDS_DRAWN, 1)} s.`,
      note: `Schematic: the three fibres take one drawn path to the cord (in life they run side by side in the same nerve); their speeds are inside the cited ranges and their times are this body's lengths over those speeds. ${shared}`,
      items: [
        { label: 'Fingertip to cord', unit: 'mm', text: fmt(periph(touch).mm) },
        { label: 'Aβ, to cortex', unit: 'ms', text: fmt(touch.end, 0) },
        { label: 'Aδ, to cortex', unit: 'ms', text: fmt(d.end, 0) },
        { label: 'C, to cortex', unit: 'ms', text: fmt(c.end, 0) },
        { label: 'Speeds used', unit: 'm/s', text: `${V_AB_DRAWN} · ${V_AD_DRAWN} · ${V_C_DRAWN}` },
        { label: 'Felt by', unit: '', text: 'Left brain' },
      ],
      readNote: `Aβ (touch) myelinated, ${RANGE.Ab[0]}–${RANGE.Ab[1]} m/s, ${fmt(periph(touch).ms, 1)} ms to the cord; Aδ (sharp first pain) thinly myelinated, ${RANGE.Ad[0]}–${RANGE.Ad[1]} m/s, ${fmt(periph(d).ms, 0)} ms; C (dull second pain) unmyelinated, ${RANGE.C[0]}–${RANGE.C[1]} m/s, ${fmt(periph(c).ms, 0)} ms. All three are felt by the left hemisphere (contralateral). ` + 'Ranges and diameters: Henley Table 21.1 (Aβ 6–12 µm, Aδ 1–5 µm, C 0.2–1.5 µm across). Lengths are this body\'s; the speeds within each range and inside the brain are drawn.',
      phases: [
        { at: 0, name: 'One pinprick, three fibres', text: 'The prick fires touch receptors (Aβ fibres) and nociceptors (Aδ and C fibres) in the same patch of skin. All three run in the median nerve.', frame: box([...armNerve, thal('l'), handS1], 0.05) },
        { at: w.t(touch.end), name: 'Touch arrives first', text: `The thick, myelinated Aβ fibre conducts fastest: the touch is in the cortex in about ${fmt(touch.end, 0)} ms, by the dorsal column–medial lemniscus pathway (crossing in the medulla).` },
        { at: w.t(d.legs[3]?.at ?? d.end), name: 'Sharp first pain (Aδ)', text: `The thinly myelinated Aδ fibre reaches the cord in about ${fmt(periph(d).ms, 0)} ms. Its second neuron crosses in the cord at once and climbs the spinothalamic tract: a sharp, well-localised first pain.` },
        { at: w.t(d.end) + 0.02, name: 'Waiting for the C fibre', text: 'Unmyelinated C fibres have no nodes of Ranvier: the action potential must regenerate along every patch of membrane, so conduction is continuous and slow (about 1 m/s). Myelin and diameter are what make a fibre fast.' },
        { at: w.t(c.legs[1]?.at ?? c.end), name: 'Dull second pain (C)', text: `About ${fmt(c.end / 1000, 1)} s after the prick the C signal arrives: the dull, burning second pain that follows the sharp one.` },
      ],
    }));
  }
  states.push({ ...kneeStates[1] });
  // ================================================================ 06 upper against lower motor neuron lesions
  {
    const W = LESION_WINDOW_MS_DRAWN;
    const brainPart = corticospinalBrain(legM1, 'l'), capsule = brainPart[Math.max(1, Math.round(brainPart.length * 0.25))] ?? brainPart[0];
    const vCs = lengthOf(csLegPath) / ((CMCT_LEG_MS - SYNAPSE_MS) / 1000);
    // the lower motor neuron lesion: the femoral nerve cut in the thigh (it carries the quadriceps' motor axons and its Ia afferents both)
    const femOut = R.femoral(true), cutK = Math.max(1, Math.round(femOut.length * FEMORAL_CUT_DRAWN)), femCut = femOut[cutK] ?? R.fTop;
    const femInAll = R.femoral(false), inK = femInAll.reduce((b, p, i) => (dist(p, femCut) < dist(femInAll[b], femCut) ? i : b), 0);
    const cmd = (start: number, cut: 'none' | 'umn' | 'lmn') => cut === 'umn'
      ? timeOf({ kind: 'motor', start, legs: [{ pts: brainPart.slice(0, Math.max(2, brainPart.indexOf(capsule) + 1)), v: vCs, what: 'Corticospinal fibres, stopped at the lesion' }] })
      : timeOf({ kind: 'motor', start, legs: [
        { pts: csLegPath, v: vCs, what: 'Upper motor neuron: cortex to the anterior horn' },
        { pts: [R.ventralL4], ms: SYNAPSE_MS, what: 'Synapse on the lower motor neuron' },
        { pts: drawn(R.ventralL4, R.fTop), v: V_MOTOR_LEG, what: 'Ventral root (drawn)' },
        { pts: cut === 'lmn' ? femOut.slice(0, cutK + 1) : femOut, v: V_MOTOR_LEG, what: cut === 'lmn' ? 'Femoral nerve, stopped at the cut' : 'Lower motor neuron: femoral nerve to the quadriceps' },
      ] });
    const tendon = R.quad ? add(lowest(P(R.quad)), [0, -TAP_BELOW_RECTUS_DRAWN, 0.01]) : R.femoral(false)[0];
    const ia = (start: number, cut = false) => timeOf({ kind: 'sens', start, legs: cut ? [{ pts: femInAll.slice(0, Math.max(2, inK + 1)), v: V_IA_DRAWN, what: 'Ia afferent, stopped at the cut' }]
      : [{ pts: femInAll, v: V_IA_DRAWN, what: 'Ia afferent' }, { pts: drawn(R.fTop, R.dorsalL4, R.ventralL4), v: V_IA_DRAWN, what: 'Into the cord at L4 (drawn)' }, { pts: [R.ventralL4], ms: SYNAPSE_MS, what: 'Synapse' }] });
    const out = (start: number) => timeOf({ kind: 'motor', start, legs: [{ pts: drawn(R.ventralL4, R.fTop), v: V_MOTOR_LEG, what: 'Ventral root (drawn)' }, { pts: femOut, v: V_MOTOR_LEG, what: 'Femoral nerve to the quadriceps' }] });
    // the plantar response: the lateral sole stroked; the cutaneous afferent up the tibial and sciatic nerves to S1 (drawn as the withdrawal state's, at the Aδ speed used there)
    const plantar = (start: number) => timeOf({ kind: 'painD', start, legs: [{ pts: R.soleUp, v: V_AD_DRAWN, what: 'Sole up the tibial and sciatic nerves' }, { pts: drawn(R.sTop, R.cauda, R.dorsalS1), v: V_AD_DRAWN, what: 'Sacral root into the cord at S1 (drawn)' }] });
    const tapAt = (k: number) => k * W + LESION_TAP_MS_DRAWN + 200, strokeAt = (k: number) => k * W + PLANTAR_AT_DRAWN;
    const signals: Timed[] = [], lit: { refs: string[]; at: number; colour: [number, number, number]; hold?: number }[] = [];
    const tap = (k: number) => timeOf({ kind: 'stim', start: tapAt(k), legs: [{ pts: [tendon], ms: 5, what: 'Tap' }] });
    const stroke = (k: number) => timeOf({ kind: 'stim', start: strokeAt(k), legs: [{ pts: [R.sole], ms: PLANTAR_STROKE_MS_DRAWN, what: 'Stroke on the sole' }] });
    const mark = (k: number, at: Vec3) => timeOf({ kind: 'stim', start: k * W, legs: [{ pts: [at], ms: W - 20, what: 'Lesion' }] });
    // the big toe's answer in each case (degrees at the metatarsophalangeal joint, + extension, up-going): normal flexor, mute in shock, extensor later, flexor after a femoral nerve cut
    const toeAnswer = [-TOE_FLEX_DRAWN, 0, TOE_EXTEND_DRAWN, -TOE_FLEX_DRAWN];
    const toeStart: number[] = [];
    // 0 normal
    const c0 = cmd(0, 'none'); signals.push(c0); lit.push({ refs: quads('r'), at: c0.end, colour: LIT, hold: 60 });
    const a0 = ia(tapAt(0)); signals.push(tap(0), a0, out(a0.end));
    lit.push({ refs: quads('r'), at: out(a0.end).end, colour: LIT, hold: 50 });
    // 1 upper motor neuron lesion, the first hours to days: shock. The command stops in the internal capsule; the Ia volley arrives and no motor neuron answers
    signals.push(cmd(W, 'umn'), mark(1, capsule));
    signals.push(tap(1), ia(tapAt(1)));
    lit.push({ refs: quads('r'), at: W, colour: CALM, hold: W - 40 });
    // 2 the same lesion days to months later: the reflex released and repeating (clonus)
    signals.push(cmd(2 * W, 'umn'), mark(2, capsule));
    const a2 = ia(tapAt(2)); signals.push(tap(2), a2);
    for (let b = 0; b < CLONUS_BEATS_DRAWN; b++) { const o = out(a2.end + b * CLONUS_MS_DRAWN); signals.push(o); lit.push({ refs: quads('r'), at: o.end, colour: LIT, hold: 70 }); if (b) signals.push(ia(a2.end + b * CLONUS_MS_DRAWN - (a2.end - tapAt(2)))); }
    // 3 lower motor neuron lesion: the femoral nerve cut; the command reaches the cut, and so does nothing from the spindle
    signals.push(cmd(3 * W, 'lmn'), mark(3, femCut));
    signals.push(tap(3), ia(tapAt(3), true));
    lit.push({ refs: quads('r'), at: 3 * W, colour: CALM, hold: W - 40 });
    for (let k = 0; k < 4; k++) { const pl = plantar(strokeAt(k)); signals.push(stroke(k), pl); toeStart.push(pl.end + EMD_MS); }
    for (let k = 0; k < 4; k++) lit.push({ refs: ['Precentral gyrus@l'], at: k * W, colour: BRAIN, hold: 30 });
    const endLife = 4 * W, shown = (4 * LESION_SHOWN_DRAWN) / (1 - REST_SHARE_DRAWN);
    const w = warp([[0, 0], [endLife, (4 * LESION_SHOWN_DRAWN) / shown], [endLife + 1e-3, 1]]);
    /** the big toe's angle at ms of life: in each case it moves after its stroke, is held, and returns before the next case (degrees) */
    const toeAt = (ms: number) => { const k = Math.min(3, Math.max(0, Math.floor(ms / W))), a = toeAnswer[k], s = toeStart[k] ?? 0; return a * minJerk((ms - s) / TOE_RISE_MS_DRAWN) * (1 - minJerk((ms - s - TOE_RISE_MS_DRAWN - TOE_HOLD_MS_DRAWN) / TOE_RISE_MS_DRAWN)); };
    const toe = hallux('r');
    const limbs: Limb[] = toe ? [{ kind: 'part', side: 'r', hinges: [{ name: 'big toe', centre: toe.mtp, axis: [-1, 0, 0], curve: sample((t) => toeAt(w.ms(t)) * DEG, N) }], region: { at: toe.at, dir: toe.fwd, from: TOE_EASE_DRAWN[0], to: TOE_EASE_DRAWN[1], half: TOE_HALF_DRAWN, band: TOE_BAND_DRAWN, above: toe.at[1] + 1, below: toe.at[1] - 0.06 }, reach: 0.05, bones: [{ parts: toe.bones, depth: 1 }] }] : [];
    const whole = box([legM1, capsule, R.ventralL4, ...femOut], 0.05), cordBox = box([R.ventralL4, R.fTop, tendon], 0.06), footBox = box([R.sole, ...(toe ? [toe.mtp, toe.tip] : [])], 0.03);
    const life = (ms: number) => `${fmt(ms, 0)} ms`;
    states.push(state({
      key: 'lesions', name: 'Upper against lower motor neuron lesions', kind: 'schematic', signals, w, seconds: endLife / 1000 / (1 - REST_SHARE_DRAWN), shown,
      lit, limbs: limbs.length ? limbs : undefined,
      span: 'The same command, tap and stroke of the sole four times: normal; an upper motor neuron lesion in its first hours to days (shock); the same lesion days to months later (spastic); a lower motor neuron lesion (the femoral nerve cut)',
      scale: `Each case is ${W} ms of life shown in ${LESION_SHOWN_DRAWN} s (about ${fmt((LESION_SHOWN_DRAWN * 1000) / W)} times slower). The four cases are not one patient's minutes: the second is hours to days after the lesion, the third days to months after it (the time between them is not shown). The repeated reflex of clonus and its rate, the toe's movement and its size are drawn.`,
      note: `Schematic: the two neurons and the reflex arc are the knee jerk's (state 02); the lesions are marked by white dots, in the internal capsule (drawn on the corticospinal path) and on the femoral nerve in the thigh. The leg is not moved; only the big toe is turned, at its metatarsophalangeal joint, to show the plantar response; the toe is seen in the ghosted skin and its nerves (the other toes stay still: in the Babinski sign they also fan, not drawn). Signs: Moskowitz and Schroeppel 2018 and Qu et al. 2020 (opened); spinal shock and its resolution: Gong et al. 2025 review (opened); the textbook pattern (Kandel, Principles of Neural Science, not opened). ${shared}`,
      items: [
        { label: 'Upper motor neuron', unit: '', text: 'cortex → corticospinal tract' },
        { label: 'Lower motor neuron', unit: '', text: 'anterior horn → nerve → muscle' },
        { label: 'UMN, hours–days', unit: '', text: 'flaccid, reflexes ↓ or lost' },
        { label: 'UMN, days–months', unit: '', text: 'spastic, Babinski +' },
        { label: 'LMN, femoral cut', unit: '', text: 'flaccid, no jerk' },
        ...(toe ? [{ label: 'Big toe (+ up-going)', unit: '°', values: sample((t) => toeAt(w.ms(t)), N), digits: 0, sign: true }] : []),
      ],
      readNote: `Upper motor neuron signs once established: weakness with spasticity (velocity-dependent, clasp-knife), brisk reflexes and clonus, an extensor plantar response (Babinski: the big toe goes up, the others fan), little wasting. Just after a sudden lesion (stroke: cerebral shock; cord injury: spinal shock) tone and reflexes are lost first. Lower motor neuron signs: flaccid weakness, reduced or absent reflexes, marked wasting, fasciculations when the cell bodies are dying, a flexor (down-going) plantar response. Timings are this body's lengths over the cited speeds; clonus, the toe's angle (${TOE_EXTEND_DRAWN}° up, ${TOE_FLEX_DRAWN}° down) and its timing are drawn.`,
      phases: [
        { at: 0, name: 'Normal: two neurons to every muscle', text: 'A voluntary command uses two motor neurons: the upper motor neuron, from the precentral gyrus down the corticospinal tract (crossing at the pyramids), and the lower motor neuron, from the anterior horn out along the nerve to the muscle: the final common path. The tap, a little later, fires one normal knee jerk.', frame: whole, from: [0.6, 0.1, 1] },
        { at: w.t(strokeAt(0)), name: 'Normal plantar response: the toe goes down', text: `A firm stroke up the outer edge of the sole (S1, through the tibial nerve) makes the big toe flex, down-going: the normal flexor plantar response in an adult. Here the toe moves about ${life(toeStart[0])} into the case (drawn).`, frame: footBox, from: [0.45, 0.12, 1] },
        { at: w.t(W), name: 'Upper motor neuron lesion: hours to days (shock)', text: 'A sudden lesion of the internal capsule (a stroke), the brainstem or the cord above the segment stops the command: the muscle is weak. Above the pyramidal decussation the weakness is on the opposite side; in the cord, on the same side. At first the limb is flaccid, with tendon reflexes reduced or absent below the lesion: shock (cerebral shock after a stroke; spinal shock after a cord injury, where tone and tendon reflexes are lost below the level of injury).', frame: whole, from: [0.6, 0.1, 1] },
        { at: w.t(tapAt(1)), name: 'Shock: the tap brings no reflex', text: 'The spindle still fires and the Ia volley reaches the cord, but the motor neurons, suddenly deprived of their descending drive, do not answer: no knee jerk. The plantar response may be absent too; the Babinski sign is not always present in the first hours after a stroke and can appear later (Qu et al. 2020, citing Louis et al. 1995). Drawn here as no movement of the toe.', frame: cordBox, from: [0.6, 0.1, 1] },
        { at: w.t(2 * W), name: 'Days to months later: spastic', text: 'Over the following days to months the shock resolves: reflexes return and tone rises, and then exceed normal (Gong et al. 2025, after spinal cord injury). The descending pathways normally hold the spinal reflexes down, much of that through the reticulospinal tracts that travel with the corticospinal fibres; without them the motor neurons become hyperexcitable.', frame: whole, from: [0.6, 0.1, 1] },
        { at: w.t(tapAt(2)), name: 'The reflex released: hyperreflexia, clonus', text: 'The knee jerk is now brisk and may repeat by itself (clonus); tone rises with the speed of a stretch (spasticity, clasp-knife). The lower motor neuron and the muscle are intact, so there is little wasting and no fasciculation.', frame: cordBox, from: [0.6, 0.1, 1] },
        { at: w.t(strokeAt(2)), name: 'Babinski sign: the big toe goes up', text: 'The same stroke now makes the big toe extend (up-going) and, in life, the other toes extend and fan: the Babinski sign, the extensor plantar response of a corticospinal lesion (Qu et al. 2020 found it in 33% of 351 people in the first week after an ischaemic stroke). Infants show it normally until the corticospinal tract matures. The toe is lifted by extensor hallucis longus (L5, deep fibular nerve; not drawn).', frame: footBox, from: [0.45, 0.12, 1] },
        { at: w.t(3 * W), name: 'Lower motor neuron lesion: the femoral nerve cut', text: 'The final common path is cut: here the femoral nerve in the thigh. The command passes the cortex, the tract and the anterior horn, and stops at the cut: nothing reaches the quadriceps. The same signs come from losing the anterior horn cells (poliomyelitis, spinal muscular atrophy) or the roots, but the quadriceps pool spans L2 to L4, so a lesion of one segment or one root only weakens the knee jerk; it takes the nerve, or all three, to abolish it.', frame: whole, from: [0.6, 0.1, 1] },
        { at: w.t(tapAt(3)), name: 'No reflex: flaccid and wasting', text: 'The femoral nerve carries the spindle afferents too, so the Ia volley also stops at the cut: no knee jerk. Tone is low (flaccid), and the muscle wastes within weeks without its nerve; a cut nerve\'s muscle fibres fibrillate, seen only on EMG (visible twitches, fasciculations, are most typical when the anterior horn cells themselves are dying, as in amyotrophic lateral sclerosis, which kills both neurons and mixes the two sets of signs). The sole is supplied by the tibial nerve, untouched: the plantar response stays flexor.', frame: cordBox, from: [0.6, 0.1, 1] },
      ],
    }));
  }
  // ================================================================ 07 hemisection of the cord (Brown-Séquard)
  {
    const yLes = conus + HEMI_ABOVE_CONUS_DRAWN;
    /** a path cut where it first passes the lesion's height (going up, or going down) */
    const upTo = (pts: Vec3[]) => { const k = pts.findIndex((p) => p[1] >= yLes); return k < 0 ? pts : pts.slice(0, Math.max(2, k + 1)); };
    const downTo = (pts: Vec3[]) => { const k = pts.findIndex((p) => p[1] <= yLes); return k < 0 ? pts : pts.slice(0, Math.max(2, k + 1)); };
    const top = (ref: string, fallback: Vec3) => (has(ref) ? highest(P(ref)) : fallback);
    const gracTopL = top('Gracile fasciculus#l', gracTop), lcsTopL = top('Lateral corticospinal tract#l', lcsTop);
    const legS1R = cortex('Postcentral gyrus@r', 'leg'), legM1R = cortex('Precentral gyrus@r', 'leg');
    /** the corticospinal path from a leg area of the motor cortex (side s), crossing at the pyramids, to the top of the other side's lateral corticospinal tract */
    const csTo = (from: Vec3, s: Side, to: Vec3): Vec3[] => [...bow(from, stem('Base of peduncle', s, 0.008), outward(s, 0.01)), ...drawn(stem('Base of peduncle', s, 0.008), stem('Pons', s, 0.006), has(`Pyramid of medulla oblongata@${s}`) ? mid(`Pyramid of medulla oblongata@${s}`) : stem('Medulla oblongata', s, 0.003), [cx, to[1] + 0.004, to[2]], to).slice(1)];
    const S_ = (s: Side) => (s === 'r' ? R : L);
    /** a foot's afferent to its S1 segment: up the plantar, tibial and sciatic nerves and the cauda equina */
    const footIn = (s: Side, v: number) => [{ pts: S_(s).soleUp, v, what: 'Sole up the tibial and sciatic nerves' }, { pts: drawn(S_(s).sTop, S_(s).cauda, S_(s).dorsalS1), v, what: 'Sacral root into the cord (drawn)' }];
    const dcUp = (s: Side) => line([{ at: S_(s).dorsalS1 }, { tube: `Gracile fasciculus#${s}` }, { at: s === 'r' ? gracTop : gracTopL }]);
    const stUp = (s: Side, at: Vec3) => line([{ at }, { tube: `Lateral spinothalamic tract#${s}` }, { at: top(`Lateral spinothalamic tract#${s}`, cuneTop) }]);
    const stEntry = (s: Side) => atHeight(`Lateral spinothalamic tract#${other(s)}`, S_(s).dorsalS1[1] + 0.004);
    const crossAt = (s: Side): Vec3 => [cx, S_(s).dorsalS1[1] + 0.002, Math.max(S_(s).dorsalS1[2], S_(s).ventralS1[2]) + 0.002];
    const T1 = 0, T2 = HEMI_STEP_MS_DRAWN, T3 = 2 * HEMI_STEP_MS_DRAWN;
    // 1 vibration and position from both feet (Aβ, dorsal columns): the right one stops at the lesion, the left one reaches the right cortex
    const dcR = timeOf({ kind: 'sens', start: T1, legs: [...footIn('r', V_AB_DRAWN), { pts: upTo(dcUp('r')), v: V_AB_DRAWN, what: 'Up the right gracile fasciculus: cut' }] });
    const dcL = timeOf({ kind: 'sens', start: T1, legs: [...footIn('l', V_AB_DRAWN), { pts: dcUp('l'), v: V_AB_DRAWN, what: 'Up the left gracile fasciculus, below and past the lesion (on the other side)' }, { pts: [gracTopL], ms: SYNAPSE_MS, what: 'Nucleus gracilis' }, { pts: lemniscus(gracTopL, 'r'), v: V_CENTRAL_DRAWN, what: 'Medial lemniscus' }, { pts: [thal('r')], ms: SYNAPSE_MS, what: 'Thalamus' }, { pts: toCortex('r', legS1R), v: V_CENTRAL_DRAWN, what: 'Cortex' }] });
    // 2 pain and temperature from both feet (Aδ, spinothalamic, crossing at once): the right foot's crosses below the lesion and is felt; the left foot's crosses into the right tract and stops
    const stR = timeOf({ kind: 'painD', start: T2, legs: [...footIn('r', V_AD_DRAWN), { pts: [S_('r').dorsalS1], ms: SYNAPSE_MS, what: 'Synapse, posterior horn' }, { pts: drawn(S_('r').dorsalS1, crossAt('r'), stEntry('r')), v: V_CENTRAL_DRAWN, what: 'Crosses in the anterior white commissure' }, { pts: spinothalamicUp(stEntry('r'), 'l'), v: V_CENTRAL_DRAWN, what: 'Up the left spinothalamic tract, past the lesion' }, { pts: [thal('l')], ms: SYNAPSE_MS, what: 'Thalamus' }, { pts: toCortex('l', legS1), v: V_CENTRAL_DRAWN, what: 'Cortex' }] });
    const stL = timeOf({ kind: 'painD', start: T2, legs: [...footIn('l', V_AD_DRAWN), { pts: [S_('l').dorsalS1], ms: SYNAPSE_MS, what: 'Synapse, posterior horn' }, { pts: drawn(S_('l').dorsalS1, crossAt('l'), stEntry('l')), v: V_CENTRAL_DRAWN, what: 'Crosses in the anterior white commissure' }, { pts: upTo(stUp('r', stEntry('l'))), v: V_CENTRAL_DRAWN, what: 'Up the right spinothalamic tract: cut' }] });
    // 3 commands to both legs: the left cortex's (to the right leg) crosses at the pyramids and is cut in the right lateral corticospinal tract; the right cortex's reaches the left leg
    const lcsDownL = (to: Vec3) => line([{ at: lcsTopL }, { tube: 'Lateral corticospinal tract#l' }, { at: atHeight('Lateral corticospinal tract#l', to[1]) }]);
    const mR = timeOf({ kind: 'motor', start: T3, legs: [{ pts: corticospinalBrain(legM1, 'l'), v: vCsLeg, what: 'Left motor cortex to the pyramidal decussation' }, { pts: downTo(lcsDown(R.ventralL4)), v: vCsLeg, what: 'Down the right lateral corticospinal tract: cut' }] });
    const mL = timeOf({ kind: 'motor', start: T3, legs: [{ pts: csTo(legM1R, 'r', lcsTopL), v: vCsLeg, what: 'Right motor cortex to the pyramidal decussation' }, { pts: lcsDownL(L.ventralL4), v: vCsLeg, what: 'Down the left lateral corticospinal tract' }, { pts: [L.ventralL4], ms: SYNAPSE_MS, what: 'Anterior horn' }, { pts: drawn(L.ventralL4, L.fTop), v: V_MOTOR_LEG, what: 'Ventral root (drawn)' }, { pts: L.femoral(true), v: V_MOTOR_LEG, what: 'Left femoral nerve to the quadriceps' }] });
    const stims = (['r', 'l'] as Side[]).flatMap((s) => [T1, T2].map((t) => timeOf({ kind: 'stim', start: t, legs: [{ pts: [S_(s).sole], ms: 6, what: t === T1 ? 'Tuning fork' : 'Pinprick' }] })));
    const lesionAt = (ref: string) => atHeight(ref, yLes);
    const endLife = T3 + HEMI_STEP_MS_DRAWN, mapLife = endLife + HEMI_MAP_MS_DRAWN;
    const marks = ['Gracile fasciculus#r', 'Lateral corticospinal tract#r', 'Lateral spinothalamic tract#r'].filter(has).map((ref) => timeOf({ kind: 'stim', start: 0, legs: [{ pts: [lesionAt(ref)], ms: mapLife - 1, what: 'Lesion' }] }));
    const shownBody = 3 * HEMI_STEP_SHOWN_DRAWN + HEMI_MAP_SHOWN_DRAWN, shown = shownBody / (1 - REST_SHARE_DRAWN);
    const w = warp([[0, 0], [T2, HEMI_STEP_SHOWN_DRAWN / shown], [T3, (2 * HEMI_STEP_SHOWN_DRAWN) / shown], [endLife, (3 * HEMI_STEP_SHOWN_DRAWN) / shown], [mapLife, shownBody / shown], [mapLife + 1e-3, 1]]);
    const cord = box([lesionAt('Lateral corticospinal tract#r'), R.dorsalS1, L.dorsalS1], 0.05), whole = box([legM1, R.dorsalS1, L.dorsalS1, R.sole, L.sole], 0.05);
    const legsBox = box([R.sole, L.sole, R.fTop, L.fTop, lesionAt('Lateral corticospinal tract#r')], 0.06);
    states.push(state({
      key: 'hemisection', name: 'Cord hemisection (Brown-Séquard)', kind: 'schematic', signals: [...marks, ...stims, dcR, dcL, stR, stL, mR, mL], w, seconds: mapLife / 1000 / (1 - REST_SHARE_DRAWN), shown, uneven: true,
      lit: [
        { refs: ['Postcentral gyrus@r'], at: dcL.end, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }, { refs: ['Postcentral gyrus@l'], at: stR.end, colour: [PAIN_D[0], PAIN_D[1], PAIN_D[2]], hold: BRAIN_LIT_MS_DRAWN },
        { refs: ['Rectus femoris muscle@l'], at: mL.end, colour: LIT, hold: mapLife - mL.end }, { refs: ['Rectus femoris muscle@r'], at: mR.end, colour: CALM, hold: mapLife - mR.end },
        { refs: HEMI_SKIN.map((r) => `${r}@r`), at: endLife, colour: LOST_DC, hold: HEMI_MAP_MS_DRAWN - FADE_MS_DRAWN }, { refs: HEMI_SKIN.map((r) => `${r}@l`), at: endLife, colour: [PAIN_D[0], PAIN_D[1], PAIN_D[2]], hold: HEMI_MAP_MS_DRAWN - FADE_MS_DRAWN },
      ],
      span: 'One half of the cord (the right) cut in the lower thoracic cord: vibration, pain and a command tested on both legs, then the map of what is lost',
      scale: `Each test is ${HEMI_STEP_MS_DRAWN} ms of life shown in ${HEMI_STEP_SHOWN_DRAWN} s; the map at the end is held. The signals' times are this body's lengths over the cited speeds (Aβ ${V_AB_DRAWN} m/s, Aδ ${V_AD_DRAWN} m/s, inside the cord and brain ${V_CENTRAL_DRAWN} m/s, drawn).`,
      note: `Schematic: the tracts are the atlas's own (gracile fasciculus, lateral corticospinal and lateral spinothalamic tracts, each half taken from its side); the lesion's height, about the tenth thoracic segment, is drawn (${fmt(HEMI_ABOVE_CONUS_DRAWN * 100)} cm above the lowest point of the grey matter; the atlas does not mark segments), and so are the sacral roots and the paths in the brain. White dots mark the cut in the three tracts. The skin of the front of the legs is coloured at the end for what is lost: purple, vibration and position (and strength) on the right; red, pain and temperature on the left. The skin of the trunk below the lesion is not coloured, though it shares the losses. Deficits: Moskowitz and Schroeppel 2018 (Trauma Surg Acute Care Open) and patient.info (Brown-Séquard syndrome), both opened; tract positions: Neuroscience Online (UTHealth Houston), opened. ${shared}`,
      items: [
        { label: 'Cut (drawn level)', unit: '', text: 'right half, T10' },
        { label: 'Right leg', unit: '', text: 'weak; no vibration' },
        { label: 'Left leg', unit: '', text: 'no pain or temperature' },
        { label: 'Pain loss begins', unit: '', text: '1–2 segments lower' },
        { label: 'Right, at the level', unit: '', text: 'all lost; LMN' },
        { label: 'BSS among cord injuries', unit: '%', text: '1–4' },
      ],
      readNote: 'The rule: a tract that has already crossed is cut on the side it now runs; one that crosses higher up is cut on the side it entered. The dorsal columns (vibration, position, fine touch) and the lateral corticospinal tract (the leg\'s upper motor neurons, crossed at the pyramids) run on the same side as the leg they serve, so their loss is ipsilateral. The spinothalamic fibres cross within a segment or two of entering, so pain and temperature from the other leg are lost. Share of traumatic cord injuries: estimated 1–4% (Moskowitz and Schroeppel 2018, citing McKinley 2007). Times: this body\'s lengths over the cited speeds; the lesion\'s height and the speeds inside the cord and brain are drawn.',
      phases: [
        { at: 0, name: 'One half of the cord is cut', text: 'A hemisection, from a stab wound or a tumour, cuts one half of the cord: here the right, in the lower thoracic cord (drawn). The white dots mark three tracts in that half: the gracile fasciculus (dorsal column: vibration, position and fine touch, from the same side), the lateral corticospinal tract (the command to the same side\'s leg, already crossed at the pyramids) and the lateral spinothalamic tract (pain and temperature from the other side, crossed in the cord). A tuning fork is set on both soles.', frame: cord, from: [0.3, 0.2, -1] },
        { at: w.t(dcL.legs[2]?.at ?? T1 + 1), name: 'Vibration: the right leg\'s is stopped', text: 'Vibration and position travel up the dorsal column of their own side without crossing, until the medulla. The right leg\'s signal runs up the right gracile fasciculus into the cut and stops: vibration and position are lost in the right leg. The left leg\'s runs up the intact left column, crosses in the medulla and reaches the right cortex.', frame: whole, from: [0.3, 0.2, -1] },
        { at: w.t(T2), name: 'Pain: the left leg\'s is stopped', text: 'A pinprick on both soles. Pain and temperature fibres synapse in the posterior horn, and the second neuron crosses in the anterior white commissure within a segment or two, then climbs the spinothalamic tract of the other side. The right foot\'s pain crosses below the cut and climbs the intact left tract: felt. The left foot\'s crosses into the right tract and runs into the cut: pain and temperature are lost in the left leg.', frame: whole, from: [0.3, 0.2, 1] },
        { at: w.t(T3), name: 'The command: the right leg is weak', text: 'The left motor cortex sends a command to the right leg; its fibres crossed at the pyramids and descend in the right lateral corticospinal tract, which is cut: the right leg is weak. Below the cut it is an upper motor neuron weakness, flaccid at first (spinal shock) and later spastic with brisk reflexes and an up-going toe. The right cortex\'s command to the left leg passes untouched (its rectus femoris lit; the right one blue, silent).', frame: whole, from: [0.6, 0.1, 1] },
        { at: w.t(endLife), name: 'The map: what is lost, and where', text: 'Ipsilateral (right): weakness and loss of vibration and position below the lesion. Contralateral (left): loss of pain and temperature beginning a segment or two below it, because the fibres entering just below the cut rise a little before crossing and are caught in it. At the level of the cut, on the right, a narrow band loses all sensation and its muscles show lower motor neuron signs (the horn and the entering roots are destroyed). Pure hemisection is rare: most patients have a partial form (Brown-Séquard-plus), and it has the best outlook of the incomplete cord syndromes: more than 75% walk without aids after rehabilitation (Moskowitz and Schroeppel 2018).', frame: legsBox, from: [0, 0.1, 1] },
      ],
    }));
  }
  return states;
}

export const nerves: BodyMotion = {
  key: 'nerves', title: 'Nerve signals',
  study: ['nervous'], organs: [],
  // (the target muscles too: the Nervous view shows them, see study.ts, and the lines end in them)
  needs: ['Spinal nerves.g', 'Spinal cord.g', 'Brain.g', 'Short head of biceps brachii', 'Rectus femoris muscle', 'Semitendinosus muscle', 'Bones of free part of lower limb.g', 'Bones of free part of upper limb.g'],
  // (the limb bones are fetched, though the Nervous view does not draw them: the joint centres are measured on them, and the limbs turn about them)
  build,
};
