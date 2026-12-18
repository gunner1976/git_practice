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
 *    sacral roots between the cord and the femoral and sciatic nerves; the heights of the cord segments L3 and S1;
 *    the hand and leg areas of the cortex (picked on the gyri by a drawn rule); the link from a nerve into its muscle;
 *  - the speeds are cited ranges (Henley, Table 21.1) and measured nerve conduction velocities; where a value inside a
 *    range is chosen, it is named _DRAWN. Times are path lengths measured on this body over those speeds, plus synaptic
 *    delays (cited). Everything is shown slowed, by a stated factor.
 * The guide is in the README ("Motion of the body: nerve signals").
 */
import type { Curve, DeformTrack, Motion, MotionPhase, Readout, StreamLane, Track, Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { dist, farthest, lengthOf, middle, nearest, pointsOf, resample, route, STEP_DRAWN, type Step } from './paths.ts';

// ---------------------------------------------------------------- speeds and delays
/** Conduction speed of primary afferent axons, m/s. measured: Group I / Aα "80-120 (Fastest)", Group II / Aβ "35-75", Group III / Aδ "5-30", Group IV / C "0.5-2 (Slowest)"; diameters 13-20, 6-12, 1-5 and 0.2-1.5 µm (Henley, Foundations of Neuroscience, Michigan State University Libraries, CC BY-NC-SA 4.0, 4.4 Somatosensory Systems, Table 21.1 "Diameter and conduction speed of primary afferent axons"; https://med.libretexts.org/Bookshelves/Neuroscience/Foundations_of_Neuroscience_(Henley)/04%3A_Sensory_Systems/4.04%3A_Somatosensory_Systems) */
const RANGE = { Aa: [80, 120], Ab: [35, 75], Ad: [5, 30], C: [0.5, 2] } as const;
/** The speeds used for each kind of fibre, inside the cited ranges: Ia (muscle spindle) at the bottom of its range, Aβ (touch), Aδ (sharp pain) and C (dull pain) near the middle of theirs. Drawn: a choice inside each range */
const V_IA_DRAWN = 80, V_AB_DRAWN = 55, V_AD_DRAWN = 15, V_C_DRAWN = 1;
/** Motor conduction velocity of healthy adults, m/s. measured: median 57.8 ± 4.1, ulnar 60.6 ± 4.6, tibial 50.1 ± 5.7, fibular 49.5 ± 4.9 (Alanazy et al. 2020, Neurosciences (Riyadh) 25:25, "Electrodiagnostic reference data for motor nerve conduction studies in Saudi Arabia", Table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC8015621/). The median value is used for the musculocutaneous nerve and the tibial for the femoral and sciatic nerves (stand-ins: those nerves were not measured there) */
const V_MOTOR_ARM = 57.8, V_MOTOR_LEG = 50.1;
/** Central motor conduction time (motor cortex to the spinal motor neuron, by transcranial magnetic stimulation), ms. measured: "5.2–8 ms (±0.56–1.7 ms, SD) in the upper limb and 13.4–18.2 ms (±0.9–3.9 ms, SD) in the lower limb" (review of earlier studies), and in their own 91 volunteers 6.7 to 7.7 ms to hand and forearm muscles, 14.5 ± 2.7 ms to tibialis anterior (Jaiser et al. 2015, Muscle Nerve 51:706, "A multiple regression model of normal central and peripheral motor conduction times"; https://pmc.ncbi.nlm.nih.gov/articles/PMC4858813). The speed down the corticospinal tract is worked out from it over this body's drawn path */
const CMCT_ARM_MS = 7, CMCT_LEG_MS = 14.5;
/** Synaptic delay at a chemical synapse, ms. seen in a search result only: about 0.5 to 1 ms (StatPearls, Physiology, Synapse; https://www.ncbi.nlm.nih.gov/books/NBK526047/). 0.5 ms is used at every synapse, the neuromuscular junction included */
const SYNAPSE_MS = 0.5;
/** Patellar tendon reflex, tap to the onset of quadriceps EMG, ms. measured: young adults 17.68 ± 3.708, elderly 20.92 ± 3.013 (25 young and 15 elderly healthy people; Khatun et al. 2025, Front Neurol 15:1522121, CC BY; https://www.frontiersin.org/articles/10.3389/fneur.2024.1522121/full). Shown beside the latency computed here */
const KNEE_JERK_MS = [17.68, 3.708] as const;
/** Nociceptive flexion (withdrawal) reflex, the RIII response: EMG in "the 90–150 ms post-stimulation interval", a stimulus "strong enough to drive A-delta fibers" (Rhudy and France 2011, J Pain 12:782, "Reliability and validity of a brief method to assess nociceptive flexion reflex (NFR) threshold"; https://pmc.ncbi.nlm.nih.gov/articles/PMC3130810) */
const RIII_MS = [90, 150] as const;
/** Second- and third-order sensory axons inside the brain and cord (the medial lemniscus, thalamus to cortex, the spinothalamic tract), m/s. Drawn: no source opened gives their speed */
const V_CENTRAL_DRAWN = 30;
/** How long a contracting muscle is drawn lit after the signal arrives, and how long it takes to fade, ms of life. Drawn */
const TWITCH_MS_DRAWN = 20, FADE_MS_DRAWN = 12;
/** In the knee jerk, the tap is said to last this long before the Ia signal is called on its way, ms of life. Drawn */
const TAP_SHOWN_MS_DRAWN = 2;
/** Where the hammer strikes, when the patellar ligament is not loaded: this far below the lowest point of rectus femoris (the top of the kneecap), metres. Drawn */
const TAP_BELOW_RECTUS_DRAWN = 0.06;
/** How long a lit region of the brain stays lit after a signal arrives, ms of life. Drawn */
const BRAIN_LIT_MS_DRAWN = 12;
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
/** The heights of cord segments above the lowest point of the cord's grey matter (the conus), metres: L3 (the knee jerk, the femoral nerve) and S1 (the sciatic nerve to the hamstrings; the sole of the foot). Drawn: the lumbar and sacral segments lie in the last few centimetres of the cord, above the conus; the atlas does not mark them */
const L3_ABOVE_CONUS_DRAWN = 0.05, S1_ABOVE_CONUS_DRAWN = 0.03;
/** The hand area of the pre- and postcentral gyri: the most lateral point of the gyrus within this band of its height (share from its lowest to its highest point). The leg area: the highest point within this distance of the midline. Drawn: the homunculus puts the hand on the lateral convexity, about halfway, and the leg at the top and on the medial surface */
const HAND_BAND_DRAWN: [number, number] = [0.45, 0.65], LEG_MIDLINE_DRAWN = 0.015;

// ---------------------------------------------------------------- colours
const SENS: Vec3 = [0.3, 0.85, 1], MOTOR: Vec3 = [1, 0.62, 0.15], INHIB: Vec3 = [0.72, 0.45, 1], STIM: Vec3 = [1, 1, 1];
const PAIN_D: Vec3 = [1, 0.35, 0.5], PAIN_C: Vec3 = [0.95, 0.85, 0.3];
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

function build(ctx: BodyCtx): BodyState[] | null {
  const raw = pointsOf(ctx, 6000);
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
  const yL3 = conus + L3_ABOVE_CONUS_DRAWN, yS1 = conus + S1_ABOVE_CONUS_DRAWN;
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
  const ventralArm = atHeight('Anterior horn of spinal cord#r', dorsalEntryArm[1]);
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
    const dorsalL3 = atHeight(`Posterior horn of spinal cord#${s}`, yL3), ventralL3 = atHeight(`Anterior horn of spinal cord#${s}`, yL3);
    const dorsalS1 = atHeight(`Posterior horn of spinal cord#${s}`, yS1), ventralS1 = atHeight(`Anterior horn of spinal cord#${s}`, yS1);
    const cauda = has(`Cauda equina#${s}`) ? atHeight(`Cauda equina#${s}`, (sTop[1] + yS1) / 2) : [(sTop[0] + dorsalS1[0]) / 2, (sTop[1] + dorsalS1[1]) / 2, (sTop[2] + dorsalS1[2]) / 2] as Vec3;
    const femoral = (out: boolean) => line(out ? [{ at: fTop }, { tube: `Femoral nerve@${s}` }, ...(quad ? [{ middle: quad }] : [])] : [...(quad ? [{ middle: quad }] : [{ at: lowest(P(`Femoral nerve@${s}`)) }]), { tube: `Femoral nerve@${s}` }, { at: fTop }]);
    const sciaticToHam = line([{ at: sTop }, { tube: `Sciatic nerve@${s}` }, ...(ham ? [{ middle: ham }] : [])]);
    const plantar = P(`Medial plantar nerve@${s}`), sole = plantar.length >= 6 ? farthest(plantar, mid(`Tibial nerve@${s}`)) : lowest(P(`Tibial nerve@${s}`));
    const soleUp = line([{ at: sole }, { tube: `Medial plantar nerve@${s}` }, { tube: `Tibial nerve@${s}` }, { tube: `Sciatic nerve@${s}` }, { at: sTop }]);
    return { fTop, sTop, quad, ham, dorsalL3, ventralL3, dorsalS1, ventralS1, cauda, femoral, sciaticToHam, soleUp, sole };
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
  const csLegPath = [...corticospinalBrain(legM1, 'l'), ...lcsDown(R.ventralL3).slice(1)];
  const vCsLeg = lengthOf(csLegPath) / ((CMCT_LEG_MS - SYNAPSE_MS) / 1000);

  // ---- tracks shared by every state
  const box = (pts: Vec3[], pad = 0.04): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };
  const COLOURS: Record<Signal['kind'], Vec3> = { sens: SENS, motor: MOTOR, inhib: INHIB, stim: STIM, painD: PAIN_D, painC: PAIN_C };
  const NAMES: Record<Signal['kind'], string> = { sens: 'Sensory (afferent) signal', motor: 'Motor (efferent) signal', inhib: 'Inhibitory interneuron signal', stim: 'Stimulus', painD: 'Sharp pain (Aδ)', painC: 'Dull pain (C)' };

  /** one state: its signals (times in ms of life), the map from life to t, and what lights up */
  const state = (o: {
    key: string; name: string; signals: Timed[]; w: Warp; seconds: number; shown: number; uneven?: boolean; kind: Motion['kind'];
    lit: { refs: string[]; at: number; colour: [number, number, number]; hold?: number }[]; phases: MotionPhase[]; items: Readout[]; readNote: string; span: string; scale: string; note: string;
  }): BodyState => {
    const timed = o.signals;
    const trail = TRAIL_SHOWN_DRAWN / o.shown, tracks: Track[] = [];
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
    for (const l of o.lit) {
      const hold = l.hold ?? TWITCH_MS_DRAWN;
      const colors = Array.from({ length: N }, (_, k) => {
        const m = o.w.ms(k / (N - 1)) - l.at;
        const a = m < 0 ? 0 : m < hold ? 1 : Math.max(0, 1 - (m - hold) / FADE_MS_DRAWN);
        return [...l.colour, 0.85 * a] as [number, number, number, number];
      });
      for (const ref of l.refs) tracks.push({ kind: 'deform', part: ref, mode: 'colour', origin: [0, 0, 0], colors, glow: 0.45 } as DeformTrack);
    }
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
    const endLife = mot.end + TWITCH_MS_DRAWN + FADE_MS_DRAWN;
    // the phases' bounds in life; each phase is slowed SLOW_REACH_DRAWN times but shown for at least MIN_PHASE_SHOWN_DRAWN, and the decision for DECIDE_SHOWN_DRAWN
    const bounds = [0, TAP_SHOWN_MS_DRAWN, sens.legs[2].at, sens.legs[3].at, sens.legs[6].at, arrive, motorStart, mot.legs[2].at, mot.end, endLife];
    const knots: [number, number][] = [[0, 0]];
    for (let i = 1; i < bounds.length; i++) knots.push([bounds[i], knots[i - 1][1] + (i === 6 ? DECIDE_SHOWN_DRAWN : i === bounds.length - 1 ? TWITCH_SHOWN_DRAWN : Math.max(MIN_PHASE_SHOWN_DRAWN, ((bounds[i] - bounds[i - 1]) / 1000) * SLOW_REACH_DRAWN))]);
    const body = knots[knots.length - 1][1], shown = body / (1 - REST_SHARE_DRAWN);
    const w = warp([...knots.map(([a, b]) => [a, b / shown] as [number, number]), [endLife + 1e-3, 1]]);
    const phaseLife = bounds.slice(1).map((b, i) => b - bounds[i]);
    const brainBox = box([thal('l'), handS1, handM1, cuneTop], 0.05), armBox = box([...armNerve, dorsalEntryArm], 0.05);
    const csMs = mot.legs.slice(0, 2).reduce((a, l) => a + l.ms, 0), periphMs = mot.legs[3]?.ms ?? 0;
    states.push(state({
      key: 'reach', name: 'Touch and reach', kind: 'schematic', signals: [stim, sens, mot], w, seconds: endLife / 1000, shown, uneven: true,
      lit: [{ refs: ['Thalamus@l'], at: sens.legs[5]?.at ?? arrive, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }, { refs: ['Postcentral gyrus@l'], at: arrive, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }, { refs: ['Precentral gyrus@l'], at: motorStart - 1e-3, colour: LIT, hold: 8 }, { refs: bicepsParts, at: mot.end, colour: LIT }],
      span: 'A touch on the right middle fingertip, and the reach that answers it',
      scale: `Slowed about ${SLOW_REACH_DRAWN} times, but each step is held on screen for at least ${MIN_PHASE_SHOWN_DRAWN} s, so short steps are slowed more: in life the touch takes ${fmt(arrive, 1)} ms to reach the cortex and the command ${fmt(mot.end - motorStart, 1)} ms to reach the biceps. Step by step in life: ${['touch', 'up the arm', 'dorsal column', 'medulla to thalamus', 'to the cortex'].map((n, i) => `${n} ${fmt(phaseLife[i], 1)} ms`).join(', ')}; deciding: not to scale (shown as ${DECIDE_SHOWN_DRAWN} s; it takes far longer than either signal); ${['down the corticospinal tract', 'anterior horn to biceps', 'contraction (drawn)'].map((n, i) => `${n} ${fmt(phaseLife[i + 6], 1)} ms`).join(', ')}, the last shown in ${TWITCH_SHOWN_DRAWN} s.`,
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
        { at: w.t(mot.end), name: 'Contraction', text: 'At the neuromuscular junction acetylcholine is released onto nicotinic receptors; the muscle fibres depolarise and contract. Biceps and brachialis flex the elbow (the arm itself is not moved in this picture).' },
      ],
    }));
  }

  // ================================================================ 02 the knee jerk, and 05 phase by phase
  const kneeJerk = (phased: boolean): BodyState => {
    const tap = R.quad ? mid(R.quad) : R.femoral(false)[0];
    const tendon = R.quad ? add(lowest(P(R.quad)), [0, -TAP_BELOW_RECTUS_DRAWN, 0.01]) : add(tap, [0, -0.15, 0.03]);
    const aff = timeOf({ kind: 'sens', start: 0, legs: [
      { pts: R.femoral(false), v: V_IA_DRAWN, what: 'Quadriceps spindle up the femoral nerve (Ia)' },
      { pts: drawn(R.fTop, R.dorsalL3), v: V_IA_DRAWN, what: 'Lumbar root into the cord at L3 (drawn)' },
      { pts: drawn(R.dorsalL3, R.ventralL3), v: V_IA_DRAWN, what: 'Into the anterior horn' },
      { pts: [R.ventralL3], ms: SYNAPSE_MS, what: 'One synapse on the α motor neuron' },
    ] });
    const synAt = aff.legs[3].at, monoEnd = aff.end;
    const eff = timeOf({ kind: 'motor', start: monoEnd, legs: [
      { pts: drawn(R.ventralL3, R.fTop), v: V_MOTOR_LEG, what: 'Ventral root (drawn)' },
      { pts: R.femoral(true), v: V_MOTOR_LEG, what: 'Down the femoral nerve to the quadriceps' },
      { pts: [R.femoral(true).slice(-1)[0] ?? R.fTop], ms: SYNAPSE_MS, what: 'Neuromuscular junction' },
    ] });
    const inter: Vec3 = [(R.dorsalL3[0] + R.ventralS1[0]) / 2 + 0.0015, (R.dorsalL3[1] + R.ventralS1[1]) / 2, (R.dorsalL3[2] + R.ventralS1[2]) / 2];
    const inh1 = timeOf({ kind: 'inhib', start: synAt, legs: [{ pts: drawn(R.ventralL3, inter), v: V_IA_DRAWN, what: 'Ia collateral' }, { pts: [inter], ms: SYNAPSE_MS, what: 'Synapse on an inhibitory interneuron' }, { pts: drawn(inter, R.ventralS1), v: V_CENTRAL_DRAWN, what: 'Interneuron to the hamstring motor neurons' }, { pts: [R.ventralS1], ms: SYNAPSE_MS, what: 'Inhibitory synapse' }] });
    const up = timeOf({ kind: 'sens', start: aff.legs[2].at, legs: [
      { pts: gracileUp(R.dorsalL3), v: V_IA_DRAWN, what: 'Up the gracile fasciculus' },
      { pts: [gracTop], ms: SYNAPSE_MS, what: 'Synapse, nucleus gracilis' },
      { pts: lemniscus(gracTop, 'l'), v: V_CENTRAL_DRAWN, what: 'Medial lemniscus (drawn)' },
      { pts: [thal('l')], ms: SYNAPSE_MS, what: 'Synapse, thalamus' },
      { pts: toCortex('l', legS1), v: V_CENTRAL_DRAWN, what: 'To the leg area of the cortex' },
    ] });
    const stim = timeOf({ kind: 'stim', start: 0, legs: [{ pts: [tendon], ms: 3, what: 'Tap' }] });
    const kickAt = eff.end, brainAt = up.end, quietAt = inh1.end;
    const endLife = Math.max(kickAt, brainAt) + TWITCH_MS_DRAWN + FADE_MS_DRAWN;
    let w: Warp, shown: number;
    const cuts = [0, TAP_SHOWN_MS_DRAWN, synAt, monoEnd, kickAt, endLife];
    if (phased) { const np = cuts.length - 1; shown = PHASE_SHOWN_DRAWN * np / (1 - REST_SHARE_DRAWN); w = warp([...cuts.map((c, i) => [c, (i * PHASE_SHOWN_DRAWN) / shown] as [number, number]), [endLife + 1e-3, 1]]); }
    else { const body = (endLife / 1000) * SLOW_KNEE_DRAWN; shown = body / (1 - REST_SHARE_DRAWN); w = warp([[0, 0], [endLife, body / shown], [endLife + 1e-3, 1]]); }
    const legBox = box([...R.femoral(true), R.dorsalL3, tendon], 0.05);
    const computed = kickAt;
    const lit = [{ refs: quads('r'), at: kickAt, colour: LIT }, { refs: hams('r'), at: quietAt, colour: CALM }, { refs: ['Postcentral gyrus@l'], at: brainAt, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }, { refs: ['Thalamus@l'], at: up.legs[3]?.at ?? brainAt, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }];
    const tText = (a: number) => `${fmt(a, 1)} ms`;
    const phases: MotionPhase[] = [
      { at: 0, name: 'Tap: the muscle is stretched', text: 'The hammer strikes the patellar ligament below the kneecap. That pulls on the quadriceps tendon and stretches the quadriceps a little, and its muscle spindles (stretch receptors lying among the muscle fibres) fire.', frame: legBox, from: [0.6, 0.1, 1] },
      { at: w.t(TAP_SHOWN_MS_DRAWN), name: 'Ia afferent to the cord', text: `The spindles' Ia axons, the largest and fastest sensory fibres (${RANGE.Aa[0]}–${RANGE.Aa[1]} m/s), carry the signal up the femoral nerve and in by the dorsal root at L2–L4. Their cell bodies are in the dorsal root ganglia.` },
      { at: w.t(synAt), name: 'One synapse in the cord', text: `In the anterior horn each Ia axon synapses directly on α motor neurons of the same muscle: a monosynaptic reflex, one synaptic delay (about ${SYNAPSE_MS} ms). A collateral excites an inhibitory interneuron that silences the motor neurons of the antagonist, the hamstrings (reciprocal inhibition).`, frame: box([R.dorsalL3, R.ventralS1, R.fTop], 0.12) },
      { at: w.t(monoEnd), name: 'Motor signal back to the quadriceps', text: `The α motor neurons fire down the ventral root and the femoral nerve at about ${V_MOTOR_LEG} m/s. Meanwhile the hamstrings are told to relax (blue), so the knee can straighten unopposed.`, frame: legBox },
      { at: w.t(kickAt), name: 'Kick; the brain hears afterwards', text: `The quadriceps contracts and the leg kicks (the leg itself is not moved here). Worked out on this body: ${tText(computed)} from tap to the muscle, against ${KNEE_JERK_MS[0]} ± ${KNEE_JERK_MS[1]} ms measured in young adults. A branch of the signal rises in the dorsal column to the cortex (${tText(brainAt)}), but the reflex was already under way: even an instant answer from the cortex would need about ${CMCT_LEG_MS} ms more just to reach the lumbar cord.`, frame: box([...R.femoral(true), thal('l'), legS1], 0.05) },
    ];
    return state({
      key: phased ? 'kneephases' : 'kneejerk', name: phased ? 'Knee jerk, phase by phase' : 'Knee-jerk reflex', kind: 'schematic', signals: [stim, aff, eff, inh1, up], w, seconds: endLife / 1000 / (1 - REST_SHARE_DRAWN), shown, uneven: phased || undefined, lit,
      span: 'One knee-jerk (patellar) reflex, right leg',
      scale: phased ? `Each of the ${cuts.length - 1} phases is shown for ${PHASE_SHOWN_DRAWN} s whatever its length in life: ${phases.map((p, i) => `${p.name} ${fmt(cuts[i + 1] - cuts[i], 1)} ms`).join('; ')}.` : `Tap to contraction takes ${fmt(kickAt, 1)} ms in life here, ${fmt((kickAt / 1000) * SLOW_KNEE_DRAWN, 1)} s on screen; the rest of the loop is the muscle relaxing and a quiet pause.`,
      note: `Schematic: the path is anatomical and each stretch is timed by a cited speed over its length on this body; the spinal circuit is drawn inside the atlas's grey matter at drawn segment heights. ${shared}`,
      items: [
        { label: 'Ia afferent', unit: 'mm', text: fmt(aff.legs[0].mm + aff.legs[1].mm + aff.legs[2].mm) },
        { label: 'Ia time', unit: 'ms', text: fmt(aff.legs[0].ms + aff.legs[1].ms + aff.legs[2].ms, 1) },
        { label: 'Motor axon', unit: 'mm', text: fmt(eff.legs[0].mm + eff.legs[1].mm) },
        { label: 'Motor time', unit: 'ms', text: fmt(eff.legs[0].ms + eff.legs[1].ms, 1) },
        { label: 'Tap to muscle, here', unit: 'ms', text: fmt(kickAt, 1) },
        { label: 'Measured (EMG)', unit: 'ms', text: `${KNEE_JERK_MS[0]} ± ${fmt(KNEE_JERK_MS[1], 1)}` },
        { label: 'Reaches left cortex', unit: 'ms', text: fmt(brainAt, 1) },
        { label: 'Ia speed', unit: 'm/s', text: String(V_IA_DRAWN) },
      ],
      readNote: `Fibres: Ia (Aα), ${RANGE.Aa[0]}–${RANGE.Aa[1]} m/s, ${V_IA_DRAWN} used; α motor axon ${V_MOTOR_LEG} m/s; two synapses (${fmt(2 * SYNAPSE_MS, 1)} ms: one in the cord, one at the muscle). The reflex stays on the right; the left hemisphere is informed (contralateral). Computed: lengths measured along the drawn path on this body, over the cited speeds, plus ${SYNAPSE_MS} ms a synapse. The measured latency (Khatun 2025) also contains the spindle's own response and the time for EMG to show; the computed one does not. The speed of the lemniscus and thalamocortical fibres is drawn.`,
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
      { pts: drawn(R.dorsalS1, R.ventralL3), v: V_CENTRAL_DRAWN, what: 'Inhibitory interneurons to the quadriceps motor neurons' }, { pts: [R.ventralL3], ms: 2 * SYNAPSE_MS, what: 'Two synapses' },
    ] });
    const crossed = timeOf({ kind: 'motor', start: inAt, legs: [
      { pts: across(R.dorsalS1, L.ventralL3), v: V_CENTRAL_DRAWN, what: 'Commissural interneurons cross the cord' }, { pts: [L.ventralL3], ms: 2 * SYNAPSE_MS, what: 'Synapses, left anterior horn' },
      { pts: drawn(L.ventralL3, L.fTop), v: V_MOTOR_LEG, what: 'Left ventral root (drawn)' }, { pts: L.femoral(true), v: V_MOTOR_LEG, what: 'Left femoral nerve to the quadriceps' }, { pts: [L.femoral(true).slice(-1)[0] ?? L.fTop], ms: SYNAPSE_MS, what: 'Neuromuscular junction' },
    ] });
    const crossPt: Vec3 = [cx, R.dorsalS1[1] + 0.002, Math.max(R.dorsalS1[2], R.ventralS1[2]) + 0.002];
    const stLeft = atHeight('Lateral spinothalamic tract#l', R.dorsalS1[1] + 0.004);
    const pain = timeOf({ kind: 'painD', start: inAt, legs: [
      { pts: drawn(R.dorsalS1, crossPt, stLeft), v: V_CENTRAL_DRAWN, what: 'Second neuron crosses at once (anterior white commissure)' },
      { pts: spinothalamicUp(stLeft, 'l'), v: V_CENTRAL_DRAWN, what: 'Up the left lateral spinothalamic tract (drawn speed)' },
      { pts: [thal('l')], ms: SYNAPSE_MS, what: 'Synapse, thalamus' }, { pts: toCortex('l', legS1), v: V_CENTRAL_DRAWN, what: 'To the cortex' },
    ] });
    const stim = timeOf({ kind: 'stim', start: 0, legs: [{ pts: [R.sole], ms: 4, what: 'Tack' }] });
    const endLife = Math.max(flex.end, crossed.end, pain.end) + TWITCH_MS_DRAWN + FADE_MS_DRAWN;
    const body = (endLife / 1000) * SLOW_WITHDRAW_DRAWN, shown = body / (1 - REST_SHARE_DRAWN);
    const w = warp([[0, 0], [endLife, body / shown], [endLife + 1e-3, 1]]);
    const legsBox = box([...R.soleUp, L.fTop, R.dorsalS1, ...L.femoral(true)], 0.05);
    const affMm = aff.legs[0].mm + aff.legs[1].mm, affMs = aff.legs[0].ms + aff.legs[1].ms;
    states.push(state({
      key: 'withdrawal', name: 'Withdrawal reflex', kind: 'schematic', signals: [stim, aff, flex, inhQ, crossed, pain], w, seconds: endLife / 1000 / (1 - REST_SHARE_DRAWN), shown,
      lit: [{ refs: hams('r'), at: flex.end, colour: LIT, hold: 40 }, { refs: quads('r'), at: inhQ.end, colour: CALM, hold: 40 }, { refs: quads('l'), at: crossed.end, colour: LIT, hold: 40 }, { refs: ['Thalamus@l'], at: pain.legs[2]?.at ?? pain.end, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }, { refs: ['Postcentral gyrus@l'], at: pain.end, colour: BRAIN, hold: BRAIN_LIT_MS_DRAWN }],
      span: 'Stepping on a tack with the right foot',
      scale: `The slow part is the Aδ fibre: ${fmt(affMs, 0)} ms from sole to cord.`,
      note: `Schematic: the path is anatomical and the peripheral stretches are timed by cited speeds over this body's lengths; the spinal circuit (several interneurons, drawn as one or two synapses) and the speeds inside the cord and brain are drawn. Only the hamstrings are shown flexing; in life the hip and ankle flexors join them. ${shared}`,
      items: [
        { label: 'Aδ afferent', unit: 'mm', text: fmt(affMm) },
        { label: 'Aδ time', unit: 'ms', text: fmt(affMs, 0) },
        { label: 'Aδ speed', unit: 'm/s', text: String(V_AD_DRAWN) },
        { label: 'Tack to hamstrings, here', unit: 'ms', text: fmt(flex.end, 0) },
        { label: 'Measured (RIII)', unit: 'ms', text: `${RIII_MS[0]}–${RIII_MS[1]}` },
        { label: 'Felt, left cortex', unit: 'ms', text: fmt(pain.end, 0) },
      ],
      readNote: `Fibre: Aδ, thinly myelinated, ${RANGE.Ad[0]}–${RANGE.Ad[1]} m/s. Spinothalamic fibres cross in the cord, so the right foot's pain is felt by the left hemisphere. Cord to right hamstrings ${fmt(flex.end - inAt, 1)} ms. Computed: lengths on this body over the cited speeds plus ${SYNAPSE_MS} ms a synapse. The measured window is for EMG in biceps femoris after an electric shock to the sural nerve (Rhudy and France 2011). Speeds of interneurons and spinothalamic fibres are drawn (${V_CENTRAL_DRAWN} m/s).`,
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
  return states;
}

export const nerves: BodyMotion = {
  key: 'nerves', title: 'Nerve signals',
  study: ['nervous'], organs: [],
  // (the target muscles too: the Nervous view shows them, see study.ts, and the lines end in them)
  needs: ['Spinal nerves.g', 'Spinal cord.g', 'Brain.g', 'Short head of biceps brachii', 'Rectus femoris muscle', 'Semitendinosus muscle'],
  build,
};
