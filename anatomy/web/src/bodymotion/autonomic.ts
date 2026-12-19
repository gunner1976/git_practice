/**
 * The autonomic nervous system, on the whole body (the organ "Autonomic nervous system", and its quiz topic). Three
 * states, each a schematic sequence of steps (the order is right; the timing is not to scale, and says so):
 *   01 Fight or flight: sympathetic   the hypothalamus drives the preganglionic neurons of the lateral horn (T1–L2); they
 *                                     leave by the ventral roots and white rami into the chain; synapse in a chain ganglion
 *                                     (to the eye by the superior cervical ganglion, to the heart and lungs from the upper
 *                                     thoracic ganglia, to sweat glands and vessels of the body wall) or pass through it in
 *                                     the splanchnic nerves to the prevertebral (coeliac, superior mesenteric) ganglia of the
 *                                     gut, or straight to the adrenal medulla, a modified ganglion that pours adrenaline
 *                                     into the blood. Each organ is lit as it answers.
 *   02 Rest and digest: parasympathetic   craniosacral: III to the ciliary ganglion and the eye; VII to the lacrimal and
 *                                     submandibular glands; IX to the parotid; X to the heart, lungs and gut; S2–S4 by the
 *                                     pelvic splanchnic nerves to the bladder, rectum and erectile tissue.
 *   03 The pupil widens: three neurons   the oculosympathetic pathway (hypothalamus → ciliospinal centre at C8–T2 →
 *                                     superior cervical ganglion → along the internal carotid artery → long ciliary nerves
 *                                     → dilator pupillae), with Horner syndrome and the drugs of the pupil. The eye's own
 *                                     dilation (the dilator lit, the pupil widening by measured amounts) is the Eye organ's
 *                                     state "Dark: the pupil widens" (vision.ts).
 *
 * What is the atlas's and what is drawn, said in every state:
 *  - the atlas's: the hypothalamus, brainstem nuclei (Edinger–Westphal, dorsal vagal, ambiguus; the facial motor nucleus only as the landmark for the drawn superior salivatory nucleus), the
 *    intermediolateral nucleus (one mesh the whole length of the cord: it is lit only over the segments named), the
 *    sympathetic trunks and their ganglia, nerves III, V1, VII, IX and X, the pelvic splanchnic nerves and inferior
 *    hypogastric plexus (modelled on the female pelvis only), the internal carotid artery and every organ lit;
 *  - drawn: the descending central pathway, the white and grey rami, the splanchnic nerves of the abdomen, the cardiac
 *    nerves, every ganglion the atlas lacks (superior cervical: the top of the atlas's trunk; ciliary, pterygopalatine,
 *    submandibular, otic; coeliac at the root of the coeliac trunk, superior mesenteric at the root of its artery), the
 *    long ciliary nerves, the superior and inferior salivatory nuclei, and the heights of the cord segments (placed by
 *    the textbook's offsets between segments and vertebrae, below);
 *  - no number here is measured on this body: the counts, ranges and shares are cited constants; the dots' speed is drawn.
 * Every number is a constant below with its source; a drawing choice ends in _DRAWN.
 */
import type { DeformTrack, Motion, MotionPhase, Readout, StreamLane, Track, Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { dist, middle, nearest, pointsOf, resample, route, STEP_DRAWN, type Step } from './paths.ts';

// ---------------------------------------------------------------- what is cited
/** The divisions and their transmitters (OpenStax Anatomy and Physiology 2e, 15.1 Divisions of the Autonomic Nervous System, CC BY 4.0, cited for facts only; https://openstax.org/books/anatomy-and-physiology-2e/pages/15-1-divisions-of-the-autonomic-nervous-system): "All preganglionic fibers, both sympathetic and parasympathetic, release ACh"; ganglionic neurons "have nicotinic receptors", "a ligand-gated cation channel"; "Postganglionic sympathetic fibers release norepinephrine", except "fibers that project to sweat glands and to blood vessels associated with skeletal muscles", which release ACh; the muscarinic receptor is "a G protein–coupled receptor"; the chain: "There are typically 23 ganglia in the chain on either side of the spinal column" (3 cervical, 12 thoracic, 4 lumbar, 4 sacral); the collateral (prevertebral) ganglia "the celiac ganglion, the superior mesenteric ganglion, and the inferior mesenteric ganglion"; the adrenal medulla is "functionally, a sympathetic ganglion" of chromaffin cells; one preganglionic sympathetic neuron "may have 10–20 targets"; parasympathetic preganglionic fibres end in "terminal ganglia, which are located near—or even within—the target effector" (intramural); the oculomotor nerve to the ciliary ganglion, the facial and glossopharyngeal nerves to the ganglia of the salivary glands, the vagus "to the terminal ganglia of the thoracic and abdominal cavities", and "the lateral horn of the sacral spinal cord" */
const OPENSTAX = 'OpenStax A&P 2e, 15.1';
const CHAIN_GANGLIA = 23, TARGETS_PER_PREGANGLIONIC: [number, number] = [10, 20];
/** The segments of the sympathetic outflow: "T1 to L2~L3", from the intermediolateral nucleus of the lateral grey column; "Postganglionic neurons of sweat glands release acetylcholine" onto muscarinic receptors (Wikipedia, Sympathetic nervous system, CC BY-SA 4.0; https://en.wikipedia.org/wiki/Sympathetic_nervous_system). T1–L2 is used, the usual textbook range */
const SYMP_SEGMENTS = 'T1–L2';
/** The parasympathetic sacral outflow, segments S2 to S4 (Moore, Clinically Oriented Anatomy, 8e, ch. 1, the autonomic nervous system: the pelvic splanchnic nerves; standard textbook anatomy; OpenStax names only "the sacral spinal cord") */
const PARA_SACRAL = 'S2–S4';
/** The splanchnic nerves: greater "T5–T9", to the coeliac ganglia; lesser "T9–T12" (often given as T10–T11), to the superior mesenteric or aorticorenal ganglion; least "T12", to the renal plexus; the greater splanchnic also reaches the adrenal medulla (Wikipedia, Greater splanchnic nerve, CC BY-SA 4.0; https://en.wikipedia.org/wiki/Greater_splanchnic_nerve) */
const GREATER_SPL = 'T5–T9', LESSER_SPL = 'T10–T11', LEAST_SPL = 'T12';
/** What the adrenal medulla releases: "Adrenaline composes about 85% of the released catecholamines, and noradrenaline the other 15%"; its chromaffin cells are "modified postganglionic sympathetic neurons" without axons or dendrites (Wikipedia, Adrenal medulla, CC BY-SA 4.0; https://en.wikipedia.org/wiki/Adrenal_medulla) */
const ADRENALINE_PCT = 80;   // the textbook round figure (Guyton and Hall 14e, ch. 61: about 80 per cent of the medulla\'s secretion is epinephrine), as the adrenal micro scene gives it; Wikipedia\'s 85 % lies within the measured spread
/** The oculosympathetic pathway: first-order neurons from "the posterolateral side of the hypothalamus" through the brainstem to the cord at C8, T1 and T2; second-order up the cervical chain, ending "in the superior cervical ganglion"; third-order "travels with the internal carotid artery" to the long ciliary nerves, the dilator pupillae and the superior tarsal (Müller's) muscle; in Horner syndrome ptosis, miosis and anhidrosis, with a normal light reflex; cocaine drops fail to dilate the affected pupil, apraclonidine reverses the anisocoria, hydroxyamphetamine fails to dilate it when the third neuron is the one damaged (Wikipedia, Horner's syndrome, CC BY-SA 4.0; https://en.wikipedia.org/wiki/Horner%27s_syndrome) */
const CILIOSPINAL = 'C8–T2';
/** Fibre speeds. Preganglionic autonomic axons are group B: "a medium conduction velocity of 3 to 14 m/s" (Wikipedia, Group B nerve fiber, after Erlanger and Gasser; https://en.wikipedia.org/wiki/Group_B_nerve_fiber). Postganglionic axons are unmyelinated C fibres, 0.5–2 m/s (Henley, Foundations of Neuroscience, Table 21.1, as nerves.ts cites it) */
const V_B: [number, number] = [3, 14], V_C: [number, number] = [0.5, 2];

// ---------------------------------------------------------------- drawn choices
/** Which vertebra each cord segment is drawn opposite. Drawn by the textbook rule that the cord grows less than the column, so its segments lie above the vertebrae of the same number, by about one in the lower cervical and upper thoracic cord, two or three in the lower thoracic, the lumbar segments opposite T11–T12 and the sacral in the conus at about L1 (Moore 8e, ch. 4; standard anatomy). Each value is a vertebra's middle and a share towards the next one down */
const SEGMENT_AT_DRAWN: Record<string, [string, string, number]> = {
  'C8–T2': ['Vertebra C7', 'Vertebra T1', 0.6],
  T1: ['Vertebra C7', 'Vertebra T1', 0.9],
  T3: ['Vertebra T2', 'Vertebra T3', 0.5],
  'T5–T9': ['Vertebra T5', 'Vertebra T6', 0.5],
  'T10–T11': ['Vertebra T8', 'Vertebra T9', 0.5],
  'L1–L2': ['Vertebra T11', 'Vertebra T12', 0.5],
};
/** The sacral segments S2–S4 are drawn this far above the lowest point of the cord's grey matter (the conus), metres. Drawn */
const SACRAL_ABOVE_CONUS_DRAWN = 0.008;
/** Each step of a state is held this long on screen, seconds; the dots cross their lane in this share of a step. Drawn */
const STEP_SHOWN_DRAWN = 4.2, CROSS_SHARE_DRAWN = 0.7;
/** The dots: radius, train, trail (share of the cycle). Drawn: a signal is far smaller than this */
const DOT_DRAWN = 0.0045, TRAIN_DRAWN = 4, TRAIL_DRAWN = 0.012, MARK_DRAWN = 0.004;
/** How strongly a structure is lit, and its glow. Drawn */
const LIT_DRAWN = 0.82, GLOW_DRAWN = 0.5;
/** Where tissue the atlas does not model is marked: a sweat gland in the skin of the back, this far behind the spine of the vertebra at the level of the greater splanchnic outflow; the ciliary ganglion this far behind the eyeball, metres. Drawn */
const SKIN_BEHIND_DRAWN = 0.035, CILIARY_BEHIND_DRAWN = 0.012;
/** Samples of every curve */
const N = 200;

// ---------------------------------------------------------------- colours
type RGB = Vec3;
const C = {
  central: [0.78, 0.62, 1] as RGB, pre: [1, 0.72, 0.3] as RGB, symp: [1, 0.42, 0.18] as RGB, para: [0.4, 1, 0.55] as RGB, prePara: [0.75, 1, 0.45] as RGB,
  hormone: [1, 0.9, 0.35] as RGB, calm: [0.3, 0.5, 1] as RGB, mark: [0.85, 0.85, 0.85] as RGB,
};
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const lerp = (a: Vec3, b: Vec3, u: number): Vec3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const smooth = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };

function build(ctx: BodyCtx): BodyState[] | null {
  const raw = pointsOf(ctx, 5000);
  const canal = raw('Central canal');
  if (canal.length < 6) return null;
  const cx = middle(canal)[0];
  /** points by reference; `Ref#r` is the right half of a midline mesh (x is to the body's left) */
  const halves = new Map<string, Float32Array>();
  const P = (ref: string): Float32Array => {
    const m = /#([lr])$/.exec(ref);
    if (!m) return raw(ref);
    let h = halves.get(ref);
    if (!h) {
      const all = raw(ref.slice(0, -2)), keep: number[] = [], sgn = m[1] === 'l' ? 1 : -1;
      for (let i = 0; i < all.length; i += 3) if ((all[i] - cx) * sgn > 0) keep.push(all[i], all[i + 1], all[i + 2]);
      h = Float32Array.from(keep.length >= 6 ? keep : all); halves.set(ref, h);
    }
    return h;
  };
  const has = (ref: string) => P(ref).length >= 6;
  const need = ['Intermediolateral nucleus', 'Sympathetic trunk@r', 'Vagus nerve (X)@r', 'Medulla oblongata', 'Suprarenal gland@r', 'Stomach', 'Vertebra T1', 'Vertebra T12'];
  if (!need.every(has)) return null;
  const mid = (ref: string) => middle(P(ref));
  const drawn = (...q: Vec3[]) => resample(q, STEP_DRAWN);
  const line = (steps: Step[], a: Vec3, b: Vec3): Vec3[] => {
    const kept = steps.filter((s) => ('tube' in s ? has(s.tube) : 'middle' in s ? has(s.middle) : true));
    const r = kept.length >= 2 ? route(P, kept) : null;
    return r && r.pts.length >= 2 ? r.pts : drawn(a, b);
  };
  const lowY = (Q: Float32Array) => { let y = Infinity; for (let i = 1; i < Q.length; i += 3) y = Math.min(y, Q[i]); return y; };
  const highest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] > Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  /** the middle of a mesh's points within a few millimetres of a height (or its nearest point) */
  const atHeight = (ref: string, y: number): Vec3 => {
    const Q = P(ref); let sx = 0, sy = 0, sz = 0, n = 0;
    for (let i = 0; i < Q.length; i += 3) if (Math.abs(Q[i + 1] - y) < 0.004) { sx += Q[i]; sy += Q[i + 1]; sz += Q[i + 2]; n++; }
    return n ? [sx / n, sy / n, sz / n] : nearest(Q, [Q[0], y, middle(Q)[2]]);
  };
  const box = (pts: Vec3[], pad = 0.05): [Vec3, Vec3] => {
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); }
    return [lo, hi];
  };

  // ---- the cord's segments, by the drawn rule above
  const conus = lowY(P('Intermediolateral nucleus'));
  const vMid = (v: string) => (has(v) ? mid(v)[1] : NaN);
  const segY = (seg: string): number => {
    const [a, b, s] = SEGMENT_AT_DRAWN[seg];
    const ya = vMid(a), yb = vMid(b);
    return Number.isFinite(ya) && Number.isFinite(yb) ? ya + (yb - ya) * s : vMid('Vertebra T1');
  };
  const iml = (y: number) => atHeight('Intermediolateral nucleus#r', y);
  const trunk = (y: number) => atHeight('Sympathetic trunk@r', y);
  const yT1 = segY('T1'), yL2 = segY('L1–L2'), yCS = segY('C8–T2'), yT3 = segY('T3'), yGr = segY('T5–T9'), yLe = segY('T10–T11'), yS = conus + SACRAL_ABOVE_CONUS_DRAWN;

  // ---- places in the brain and the head
  const medulla = mid('Medulla oblongata');
  const hyp: Vec3 = has('Hypothalamus') ? nearest(P('Hypothalamus'), has('Third ventricle') ? mid('Third ventricle') : add(medulla, [0, 0.05, -0.02])) : add(medulla, [0, 0.05, -0.02]);
  const midbrain = has('Midbrain') ? mid('Midbrain') : lerp(hyp, medulla, 0.4), pons = has('Pons') ? mid('Pons') : lerp(hyp, medulla, 0.7);
  const ew = has('Accessory nucleus of oculomotor nerve@r') ? mid('Accessory nucleus of oculomotor nerve@r') : midbrain;
  const facialN = has('Motor nucleus of facial nerve@r') ? mid('Motor nucleus of facial nerve@r') : pons;
  const ssn = add(facialN, [0.002, 0.003, 0.002]);                              // (the superior salivatory nucleus: drawn beside the facial motor nucleus)
  const dmv = has('Posterior nucleus of vagus nerve@r') ? mid('Posterior nucleus of vagus nerve@r') : medulla;
  const isn = add(dmv, [-0.001, 0.004, -0.001]);                                // (the inferior salivatory nucleus: drawn just above the dorsal vagal nucleus)
  const irisR = has('Iris@r') ? mid('Iris@r') : add(hyp, [-0.03, 0.01, 0.07]);
  const eyeBack = has('Optic nerve (II)@r') ? nearest(P('Optic nerve (II)@r'), add(irisR, [0, 0, -0.02])) : add(irisR, [0, 0, -0.02]);
  const ciliaryG = lerp(irisR, eyeBack, 1 + CILIARY_BEHIND_DRAWN / Math.max(0.005, dist(irisR, eyeBack)));
  const lacr = has('Lacrimal gland@r') ? mid('Lacrimal gland@r') : add(irisR, [-0.015, 0.01, 0]);
  const subm = has('Submandibular gland@r') ? mid('Submandibular gland@r') : add(medulla, [-0.03, -0.06, 0.05]);
  const parot = has('Parotid gland@r') ? mid('Parotid gland@r') : add(medulla, [-0.05, -0.03, 0.01]);

  // ---- places in the trunk
  const sa = has('Sinoatrial (SA) node') ? mid('Sinoatrial (SA) node') : add(medulla, [-0.02, -0.3, 0.05]);
  const lv = has('Left ventricle') ? mid('Left ventricle') : add(sa, [0.04, -0.03, 0.01]);
  const bronR = has('Right main bronchus') ? mid('Right main bronchus') : add(sa, [-0.03, 0.06, -0.02]);
  const bronL = has('Left main bronchus') ? mid('Left main bronchus') : add(sa, [0.03, 0.06, -0.02]);
  const stomach = mid('Stomach'), liver = has('Liver') ? mid('Liver') : add(stomach, [-0.08, 0.01, 0]);
  const adrR = mid('Suprarenal gland@r'), adrL = has('Suprarenal gland@l') ? mid('Suprarenal gland@l') : adrR;
  const bladder = has('Urinary bladder') ? mid('Urinary bladder') : add(stomach, [0, -0.35, 0]);
  const rectum = has('Rectum') ? mid('Rectum') : add(bladder, [0, 0, -0.04]);
  const aortaQ = has('Abdominal aorta') ? P('Abdominal aorta') : null;
  const rootOf = (ref: string, fb: Vec3): Vec3 => (has(ref) && aortaQ ? nearest(P(ref), middle(aortaQ)) : fb);
  const coeliacG = add(rootOf('Coeliac trunk', add(adrR, [0.02, 0, 0.03])), [-0.006, 0, 0]);   // (the coeliac ganglion: drawn beside the root of the coeliac trunk)
  const smG = add(rootOf('Superior mesenteric artery', add(coeliacG, [0, -0.02, 0])), [-0.006, 0, 0]);
  const colon = has('Transverse colon') ? mid('Transverse colon') : add(stomach, [0, -0.08, 0]);
  // a sweat gland of the back, marked behind the spine at the greater splanchnic level
  const spine = has('Vertebra T6') ? highest(P('Vertebra T6')) : trunk(yGr);
  let back: Vec3 = spine; { const V = P('Vertebra T6'); let k = 0; for (let i = 3; i < V.length; i += 3) if (V[i + 2] < V[k + 2]) k = i; if (V.length >= 6) back = [V[k], V[k + 1], V[k + 2]]; }
  const sweat: Vec3 = add(back, [-0.02, 0, -SKIN_BEHIND_DRAWN]);

  // ---- the lines
  const scg = highest(P('Sympathetic trunk@r'));
  const down = (to: Vec3) => drawn(hyp, midbrain, pons, medulla, to);                       // (the descending central pathway: drawn)
  const white = (y: number) => drawn(iml(y), add(lerp(iml(y), trunk(y), 0.5), [0, 0, 0.004]), trunk(y));   // (ventral root and white ramus: drawn)
  const inChain = (y0: number, y1: number) => line([{ at: trunk(y0) }, { tube: 'Sympathetic trunk@r' }, { at: trunk(y1) }], trunk(y0), trunk(y1));
  const toHeart = [...drawn(trunk(yT3), lerp(trunk(yT3), sa, 0.5), sa)], toLV = drawn(trunk(yT3), lerp(trunk(yT3), lv, 0.5), lv);
  const toLungs = [drawn(trunk(yT3), bronR), drawn(trunk(yT3), bronL)];
  const toSweat = drawn(trunk(yGr), add(trunk(yGr), [0, 0, -0.02]), sweat);                 // (grey ramus and a spinal nerve to the skin: drawn)
  const greater = drawn(trunk(yGr), add(trunk(yGr), [0.006, -0.03, 0.02]), coeliacG);       // (the greater splanchnic nerve: drawn)
  const lesser = drawn(trunk(yLe), add(trunk(yLe), [0.004, -0.02, 0.02]), smG);
  const toAdrenal = drawn(trunk(yLe), add(trunk(yLe), [0, -0.01, 0.015]), adrR);
  const toStomach = drawn(coeliacG, stomach), toLiver = drawn(coeliacG, liver), toColon = drawn(smG, colon);
  const toBladderS = drawn(trunk(yL2), add(trunk(yL2), [0.01, -0.05, 0.03]), bladder);       // (lumbar splanchnics and the hypogastric nerves: drawn)
  // adrenaline in the blood: from the adrenals to the heart, the liver and the lungs (drawn as straight links: it goes by the veins and the heart)
  const blood = [drawn(adrR, liver), drawn(adrR, sa), drawn(adrL, lv), drawn(adrR, bronR)];
  // the head: the superior cervical ganglion to the eye along the internal carotid artery
  const ica = 'Internal carotid artery@r';
  const toEye = [...line([{ at: scg }, ...(has(ica) ? [{ at: nearest(P(ica), scg) }, { tube: ica }, { at: highest(P(ica)) }] as Step[] : [])], scg, irisR), ...drawn(has(ica) ? highest(P(ica)) : scg, ciliaryG, irisR).slice(1)];
  // parasympathetic: III, VII, IX, X, and the sacral outflow
  const III = 'Oculomotor nerve (III)@r', VII = 'Facial nerve (VII)@r', IX = 'Glossopharyngeal nerve (IX)@r', X = 'Vagus nerve (X)@r';
  const nerveTo = (from: Vec3, nerve: string, to: Vec3): Vec3[] => (has(nerve) ? [...line([{ at: from }, { at: nearest(P(nerve), from) }, { tube: nerve }, { at: nearest(P(nerve), to) }], from, to), ...drawn(nearest(P(nerve), to), to).slice(1)] : drawn(from, to));
  const cn3 = nerveTo(ew, III, ciliaryG), short = drawn(ciliaryG, irisR);
  const cn7a = nerveTo(ssn, VII, lacr), cn7b = nerveTo(ssn, VII, subm);
  const cn9 = nerveTo(isn, IX, parot);
  const vagusTo = (to: Vec3) => nerveTo(dmv, X, to);
  const sacralOut = (to: Vec3): Vec3[] => {
    const from = iml(yS), sac = has('Sacrum') ? mid('Sacrum') : add(from, [0, -0.15, 0.02]);
    const psn = has('Pelvic splanchnic nerves@r') ? nearest(P('Pelvic splanchnic nerves@r'), sac) : null;
    const plexus = has('Inferior hypogastric plexus@r') ? mid('Inferior hypogastric plexus@r') : null;
    return drawn(from, sac, ...(psn ? [psn] : []), ...(plexus ? [plexus] : []), to);
  };

  // ---- one state: steps in order; signals that run within a step; structures lit from a step on
  interface Emit { name: string; colour: RGB; lanes: Vec3[][]; step: number; to?: number }
  interface Lit { ref: string; colour: RGB; from: number; to?: number; within?: [Vec3, Vec3] }
  const state = (o: { key: string; name: string; span: string; note: string; steps: MotionPhase[]; emits: Emit[]; lit: Lit[]; marks: { at: Vec3; name: string }[]; items: Readout[]; readNote: string }): BodyState => {
    const n = o.steps.length, shown = n * STEP_SHOWN_DRAWN, tOf = (s: number) => Math.min(0.999, s / n);
    const tracks: Track[] = [];
    const byName = new Map<string, { colour: RGB; lanes: StreamLane[] }>();
    for (const e of o.emits) {
      const a = tOf(e.step), b = tOf(e.to ?? e.step + CROSS_SHARE_DRAWN);
      for (const pts of e.lanes) {
        if (pts.length < 2 || !(b > a)) continue;
        const times = [0]; for (let k = 1; k < pts.length; k++) times.push(times[k - 1] + Math.max(1e-6, dist(pts[k], pts[k - 1])));
        const g = byName.get(e.name) ?? { colour: e.colour, lanes: [] }; byName.set(e.name, g);
        g.lanes.push({ points: pts, times, pulses: [[a, b]], train: TRAIN_DRAWN, trail: TRAIL_DRAWN });
      }
    }
    for (const [name, g] of byName) tracks.push({ kind: 'stream', name, colors: [g.colour], radius: DOT_DRAWN, minPx: 7, lanes: g.lanes, brightness: 1.4 });
    if (o.marks.length) tracks.push({ kind: 'stream', name: `Marked, not modelled: ${o.marks.map((m) => m.name).join('; ')}`, colors: [C.mark], radius: MARK_DRAWN, minPx: 6,
      lanes: o.marks.map((m) => ({ points: [m.at, add(m.at, [0, 1e-4, 0])], times: [0, 1], pulses: [[0, 0.9999]] as [number, number][], train: 1, trail: 0 })) });
    for (const l of o.lit) {
      if (!has(l.ref)) continue;
      const a = tOf(l.from), b = l.to === undefined ? 1.01 : tOf(l.to);
      const colors = Array.from({ length: N }, (_, k) => { const t = k / (N - 1), v = smooth((t - a) / 0.02) * (1 - smooth((t - b) / 0.02)); return [l.colour[0], l.colour[1], l.colour[2], LIT_DRAWN * v] as [number, number, number, number]; });
      tracks.push({ kind: 'deform', part: l.ref, mode: 'colour', origin: [0, 0, 0], colors, glow: GLOW_DRAWN, ...(l.within ? { within: l.within } : {}) } as DeformTrack);
    }
    tracks.push({ kind: 'readout', items: o.items, note: o.readNote });
    const phases = o.steps.map((p, i) => ({ ...p, at: i === 0 ? 0 : tOf(i) }));
    const motion: Motion = {
      kind: 'schematic', seconds: shown, shown, loop: true, span: o.span,
      scale: `Not to scale: each step is held ${STEP_SHOWN_DRAWN} s. In life preganglionic axons (group B, ${V_B[0]}–${V_B[1]} m/s) and postganglionic ones (C, ${V_C[0]}–${V_C[1]} m/s) carry a signal from the cord to an organ in a fraction of a second to about a second, and the organs answer over seconds; adrenaline in the blood acts within the circulation time.`,
      note: `${o.note} ${shared}`, phases, tracks,
    };
    return { key: o.key, name: o.name, motion };
  };
  const shared = `The hypothalamus, brainstem nuclei, intermediolateral nucleus (one mesh the length of the cord: lit only over the segments named), sympathetic trunks and their ganglia, cranial nerves III, V1, VII, IX and X, the internal carotid artery and the organs are the atlas's; the pelvic splanchnic nerves and inferior hypogastric plexus are modelled on the female pelvis only (on the male body that way is drawn). Drawn: the central pathway down the brainstem, the rami, the splanchnic and cardiac nerves, the ganglia the atlas lacks (superior cervical at the top of the atlas's trunk, coeliac and superior mesenteric beside the roots of their arteries, ciliary, pterygopalatine, submandibular, otic), the salivatory nuclei, and the heights of the cord segments (the textbook's offsets between segments and vertebrae). Only the right side's pathways are drawn; both sides work alike. Facts: ${OPENSTAX}.`;
  const imlBox = (y0: number, y1: number): [Vec3, Vec3] => [[cx - 0.02, Math.min(y0, y1), -1], [cx + 0.02, Math.max(y0, y1), 1]];
  const synapses: Readout[] = [
    { label: 'Preganglionic → ganglion', unit: '', text: 'ACh, nicotinic (N)' },
    { label: 'Sympathetic → most organs', unit: '', text: 'NA, α₁ α₂ β₁ β₂' },
    { label: 'Sympathetic → sweat glands', unit: '', text: 'ACh, muscarinic' },
    { label: 'Parasympathetic → organs', unit: '', text: 'ACh, muscarinic (M₂ heart, M₃)' },
    { label: 'Adrenal medulla', unit: '', text: `ACh, nicotinic → ${ADRENALINE_PCT} % adrenaline` },
  ];
  const view: Vec3 = [0.55, 0.12, 1], side: Vec3 = [-1, 0.1, 0.2];
  const headBox = box([hyp, irisR, medulla, parot, subm], 0.04), chestBox = box([trunk(yT1), sa, bronR, bronL, trunk(yGr)], 0.05), abdBox = box([trunk(yGr), coeliacG, stomach, liver, adrR, adrL, colon], 0.05);
  const allBox = box([hyp, irisR, sa, stomach, adrR, bladder, trunk(yL2)], 0.05), pelvisBox = box([iml(yS), bladder, rectum, trunk(yL2)], 0.05);
  const states: BodyState[] = [];

  // ================================================================ 01 fight or flight
  states.push(state({
    key: 'flight', name: 'Fight or flight: sympathetic',
    span: 'A sudden threat: the sympathetic division from the hypothalamus to every organ it reaches',
    note: 'Schematic: the order of events and the anatomy are the textbook\'s; organs are lit as they answer (orange: driven; blue: held back).',
    marks: [{ at: scg, name: 'the superior cervical ganglion (the top of the atlas\'s trunk)' }, { at: coeliacG, name: 'the coeliac ganglion' }, { at: smG, name: 'the superior mesenteric ganglion' }, { at: sweat, name: 'a sweat gland of the skin of the back' }],
    steps: [
      { at: 0, name: 'A threat: the hypothalamus', text: 'Fear, exercise, cold or a fall in blood pressure drive the hypothalamus and the brainstem\'s sympathetic centres (the rostral ventrolateral medulla). Their axons run down the brainstem and the lateral white matter of the cord to the preganglionic neurons.', frame: allBox, from: view, look: ['Hypothalamus'] },
      { at: 0, name: 'Lateral horn, T1–L2: the preganglionic neurons', text: `The sympathetic preganglionic cell bodies lie in the intermediolateral nucleus (lateral horn) of segments ${SYMP_SEGMENTS} only: the thoracolumbar outflow. Their thin myelinated axons (group B) leave by the ventral roots and the white rami communicantes into the sympathetic chain. At every ganglion they release acetylcholine onto nicotinic receptors, a ligand-gated cation channel.`, frame: box([iml(yT1), iml(yL2), trunk(yT1), trunk(yL2)], 0.04), from: side },
      { at: 0, name: 'The chain: synapse, climb or pass through', text: `Each chain has about ${CHAIN_GANGLIA} ganglia, from the neck to the coccyx. A preganglionic axon may synapse in the ganglion of its own level, climb or descend the chain to synapse higher or lower (there are no white rami above T1 or below L2, so the head and the legs are reached this way), or pass straight through to a prevertebral ganglion. One preganglionic neuron reaches ${TARGETS_PER_PREGANGLIONIC[0]}–${TARGETS_PER_PREGANGLIONIC[1]} postganglionic ones: the response is widespread.`, frame: box([trunk(yT1), trunk(yL2), scg], 0.04), from: side },
      { at: 0, name: 'Head, heart and lungs', text: 'From the superior cervical ganglion, postganglionic axons climb on the internal carotid artery to the eye: the dilator pupillae contracts (α₁) and the pupil widens. From the cervical and upper thoracic ganglia, cardiac nerves release noradrenaline on β₁ receptors of the SA node (faster) and the ventricles (stronger). β₂ receptors (reached more by adrenaline in the blood) relax the bronchial smooth muscle: the airways widen.', frame: box([scg, sa, bronR, bronL, irisR], 0.04), from: view },
      { at: 0, name: 'Splanchnic nerves: the gut slows', text: `Preganglionic axons from ${GREATER_SPL} (greater splanchnic nerve) and ${LESSER_SPL} (lesser) pass through the chain without synapsing and end in the prevertebral ganglia in front of the aorta: the coeliac and the superior mesenteric. Their postganglionic axons slow the stomach and intestine and close their sphincters (α₁), narrow the gut's arterioles (α₁), and turn glycogen to glucose in the liver (β₂, α₁).`, frame: abdBox, from: [0.5, 0.15, -1] },
      { at: 0, name: 'Adrenal medulla: a ganglion that secretes', text: `Some splanchnic axons go straight to the adrenal medulla, with no synapse on the way. Its chromaffin cells are modified postganglionic neurons without axons: nicotinic receptors excite them, and they release catecholamines into the blood, about ${ADRENALINE_PCT} % adrenaline and the rest noradrenaline, which reach every organ, β₂ receptors included.`, frame: abdBox, from: [0.5, 0.15, -1] },
      { at: 0, name: 'Skin and bladder: the exceptions', text: 'Grey rami carry postganglionic axons back into every spinal nerve, to the arterioles of the skin (α₁: pale, cold skin), the hair muscles, and the sweat glands. The sweat glands are the exception: sympathetic, but their postganglionic axons release acetylcholine onto muscarinic receptors. Lower down, from L1–L2, the bladder\'s detrusor relaxes (β₃) and its internal sphincter closes (α₁): no voiding in a crisis.', frame: allBox, from: [0.3, 0.1, -1] },
      { at: 0, name: 'Altogether: fight or flight', text: 'Pupils wide, heart fast and strong, airways open, glucose up, blood moved from skin and gut to the muscles, digestion and voiding put off, sweating. One short preganglionic and one long postganglionic neuron, the ganglia near the spine: a widespread, fast answer, prolonged by adrenaline in the blood.', frame: allBox, from: view },
    ],
    emits: [
      { name: 'Central drive: hypothalamus and brainstem to the cord', colour: C.central, lanes: [down(iml(yT1)), down(iml(yGr))], step: 0, to: 1.6 },
      { name: 'Preganglionic (ACh on nicotinic receptors)', colour: C.pre, lanes: [white(yT1), white(yT3), white(yGr), white(yLe), white(yL2)], step: 1 },
      { name: 'Preganglionic (ACh on nicotinic receptors)', colour: C.pre, lanes: [inChain(yT1, scg[1]), inChain(yL2, trunk(yL2)[1] - 0.06)], step: 2 },
      { name: 'Postganglionic sympathetic (noradrenaline)', colour: C.symp, lanes: [toEye, toHeart, toLV, ...toLungs], step: 3 },
      { name: 'Preganglionic (ACh on nicotinic receptors)', colour: C.pre, lanes: [greater, lesser], step: 4, to: 4.4 },
      { name: 'Postganglionic sympathetic (noradrenaline)', colour: C.symp, lanes: [toStomach, toLiver, toColon], step: 4.4, to: 4.95 },
      { name: 'Preganglionic (ACh on nicotinic receptors)', colour: C.pre, lanes: [toAdrenal], step: 5, to: 5.4 },
      { name: 'Adrenaline in the blood', colour: C.hormone, lanes: blood, step: 5.4, to: 5.98 },
      { name: 'Postganglionic sympathetic to sweat glands (ACh, muscarinic)', colour: C.para, lanes: [toSweat], step: 6, to: 6.5 },
      { name: 'Postganglionic sympathetic (noradrenaline)', colour: C.symp, lanes: [toBladderS], step: 6.4, to: 6.95 },
    ],
    lit: [
      { ref: 'Hypothalamus', colour: C.central, from: 0, to: 2 },
      { ref: 'Intermediolateral nucleus', colour: C.pre, from: 1, within: imlBox(yT1, yL2) },
      { ref: 'Ganglia of sympathetic trunk@r', colour: C.pre, from: 2 },
      { ref: 'Iris@r', colour: C.symp, from: 3.6 }, { ref: 'Sinoatrial (SA) node', colour: C.symp, from: 3.6 }, { ref: 'Left ventricle', colour: C.symp, from: 3.6 },
      { ref: 'Right main bronchus', colour: C.symp, from: 3.6 }, { ref: 'Left main bronchus', colour: C.symp, from: 3.6 },
      { ref: 'Stomach', colour: C.calm, from: 4.9 }, { ref: 'Liver', colour: C.symp, from: 4.9 },
      { ref: 'Suprarenal gland@r', colour: C.hormone, from: 5.3 }, { ref: 'Suprarenal gland@l', colour: C.hormone, from: 5.3 },
      { ref: 'Urinary bladder', colour: C.calm, from: 6.9 },
    ],
    items: [{ label: 'Outflow', unit: '', text: `${SYMP_SEGMENTS} (thoracolumbar)` }, { label: 'Chain ganglia, each side', unit: '', text: `about ${CHAIN_GANGLIA}` }, ...synapses],
    readNote: `Transmitters and receptors: ${OPENSTAX}; the segments and the sweat-gland exception: Wikipedia, Sympathetic nervous system; the splanchnic levels: Wikipedia, Greater splanchnic nerve; the adrenal share: Wikipedia, Adrenal medulla. Which receptor each organ uses (β₁ heart, β₂ bronchi, α₁ arterioles and sphincters, β₃ detrusor) is standard pharmacology.`,
  }));

  // ================================================================ 02 rest and digest
  states.push(state({
    key: 'rest', name: 'Rest and digest: parasympathetic',
    span: 'After a meal, at rest: the parasympathetic division from the brainstem and the sacral cord',
    note: 'Schematic: the order of the steps is a reading order (in life they act together); organs are lit as they answer (green: driven).',
    marks: [{ at: ciliaryG, name: 'the ciliary ganglion' }, { at: ssn, name: 'the superior salivatory nucleus' }, { at: isn, name: 'the inferior salivatory nucleus' }],
    steps: [
      { at: 0, name: 'Craniosacral: four cranial nerves and S2–S4', text: `The parasympathetic preganglionic neurons lie in brainstem nuclei of cranial nerves III, VII, IX and X, and in the lateral grey of the sacral cord, ${PARA_SACRAL}: the craniosacral outflow. Their axons are long; they end in terminal ganglia near or inside the organ, whose short postganglionic axons release acetylcholine onto muscarinic receptors.`, frame: allBox, from: view },
      { at: 0, name: 'III: the pupil narrows, the lens focuses near', text: 'From the Edinger–Westphal nucleus in the midbrain, the oculomotor nerve carries preganglionic fibres to the ciliary ganglion behind the eye; the short ciliary nerves make the sphincter pupillae and the ciliary muscle contract (M₃).', frame: headBox, from: view, look: ['Iris@r'] },
      { at: 0, name: 'VII: tears and saliva', text: 'From the superior salivatory nucleus of the pons, the facial nerve carries fibres to the pterygopalatine ganglion (the lacrimal gland and the glands of the nose) and, by the chorda tympani, to the submandibular ganglion (the submandibular and sublingual glands): a large flow of watery saliva (it is sympathetic drive that raises its enzyme, amylase, and makes it thicker).', frame: headBox, from: side },
      { at: 0, name: 'IX: the parotid', text: 'From the inferior salivatory nucleus of the medulla, the glossopharyngeal nerve carries fibres to the otic ganglion, whose postganglionic axons reach the parotid gland.', frame: headBox, from: side },
      { at: 0, name: 'X: heart, lungs and gut', text: 'From the dorsal motor nucleus of the vagus (and, for the heart, the nucleus ambiguus) the vagus carries most of the parasympathetic outflow: to the heart (M₂ on the SA node: slower; little effect on the ventricles), the airways (M₃: narrower, more mucus), and the gut as far as about the splenic flexure of the colon, through intramural ganglia (more motility and secretion, acid from the stomach, sphincters relaxed).', frame: box([dmv, sa, bronR, stomach], 0.05), from: view },
      { at: 0, name: 'S2–S4: bladder, rectum and genitals', text: 'Pelvic splanchnic nerves from S2–S4 reach the inferior hypogastric plexus and the walls of the pelvic organs: the detrusor contracts (M₃) and voiding begins; the rectum and the colon beyond the splenic flexure empty; erection (by nitric oxide from the same nerves).', frame: pelvisBox, from: [0.6, 0.1, 1] },
      { at: 0, name: 'Altogether: rest and digest', text: 'Slower heart, narrower pupils and airways, saliva and tears, a working gut, voiding. Ganglia close to the organ and few targets per neuron: precise, local answers, and acetylcholine at both synapses (nicotinic in the ganglion, muscarinic at the organ). Atropine blocks the muscarinic step: a fast heart, a wide pupil, a dry mouth.', frame: allBox, from: view },
    ],
    emits: [
      { name: 'Preganglionic parasympathetic (ACh on nicotinic receptors)', colour: C.prePara, lanes: [cn3], step: 1, to: 1.5 },
      { name: 'Postganglionic parasympathetic (ACh on muscarinic receptors)', colour: C.para, lanes: [short], step: 1.5, to: 1.9 },
      { name: 'Preganglionic parasympathetic (ACh on nicotinic receptors)', colour: C.prePara, lanes: [cn7a, cn7b], step: 2 },
      { name: 'Preganglionic parasympathetic (ACh on nicotinic receptors)', colour: C.prePara, lanes: [cn9], step: 3 },
      { name: 'Preganglionic parasympathetic (ACh on nicotinic receptors)', colour: C.prePara, lanes: [vagusTo(sa), vagusTo(bronR), vagusTo(stomach)], step: 4 },
      { name: 'Preganglionic parasympathetic (ACh on nicotinic receptors)', colour: C.prePara, lanes: [sacralOut(bladder), sacralOut(rectum)], step: 5 },
    ],
    lit: [
      { ref: 'Accessory nucleus of oculomotor nerve@r', colour: C.prePara, from: 1, to: 2 }, { ref: 'Iris@r', colour: C.para, from: 1.85 },
      { ref: 'Lacrimal gland@r', colour: C.para, from: 2.7 }, { ref: 'Submandibular gland@r', colour: C.para, from: 2.7 }, { ref: 'Parotid gland@r', colour: C.para, from: 3.7 },
      { ref: 'Posterior nucleus of vagus nerve@r', colour: C.prePara, from: 4, to: 5 }, { ref: 'Nucleus ambiguus@r', colour: C.prePara, from: 4, to: 5 },
      { ref: 'Sinoatrial (SA) node', colour: C.calm, from: 4.7 }, { ref: 'Right main bronchus', colour: C.para, from: 4.7 }, { ref: 'Left main bronchus', colour: C.para, from: 4.7 }, { ref: 'Stomach', colour: C.para, from: 4.7 },
      { ref: 'Intermediolateral nucleus', colour: C.prePara, from: 5, within: imlBox(yS - 0.006, yS + 0.006) },
      { ref: 'Urinary bladder', colour: C.para, from: 5.7 }, { ref: 'Rectum', colour: C.para, from: 5.7 },
    ],
    items: [{ label: 'Outflow', unit: '', text: `III, VII, IX, X; ${PARA_SACRAL}` }, { label: 'Ganglia', unit: '', text: 'terminal, in or near the organ' }, ...synapses],
    readNote: `Transmitters, ganglia and the cranial nerves: ${OPENSTAX}; the sacral segments: Moore, Clinically Oriented Anatomy. Which nucleus feeds which ganglion and gland, and the receptors at each organ, are standard anatomy and pharmacology. The SA node is lit blue: the vagus slows it.`,
  }));

  // ================================================================ 03 the oculosympathetic pathway
  states.push(state({
    key: 'pupil', name: 'The pupil widens: three neurons (Horner)',
    span: 'In the dark or in fright: the sympathetic pathway to the dilator of the pupil',
    note: 'Schematic: three neurons in order. The eye itself widening its pupil by measured amounts is the Eye organ\'s state "Dark: the pupil widens".',
    marks: [{ at: scg, name: 'the superior cervical ganglion (the top of the atlas\'s trunk)' }, { at: iml(yCS), name: `the ciliospinal centre, ${CILIOSPINAL}` }],
    steps: [
      { at: 0, name: 'First neuron: hypothalamus to C8–T2', text: `Darkness or fright drives the posterolateral hypothalamus. Its axons run, uncrossed, down the brainstem and the lateral cord to the ciliospinal centre in the lateral horn at ${CILIOSPINAL}. A stroke of the lateral medulla (Wallenberg) or a lesion of the cervical cord cuts this neuron.`, frame: box([hyp, medulla, iml(yCS)], 0.05), from: side, look: ['Hypothalamus'] },
      { at: 0, name: 'Second neuron: up the chain to the superior cervical ganglion', text: 'Preganglionic axons leave at T1, pass over the apex of the lung, and climb the cervical sympathetic chain to the superior cervical ganglion at the top of it, where they release acetylcholine onto nicotinic receptors. A tumour at the apex of the lung (Pancoast) or neck surgery cuts this neuron.', frame: box([iml(yCS), trunk(yT1), scg, bronR], 0.05), from: side },
      { at: 0, name: 'Third neuron: along the internal carotid artery to the eye', text: 'Postganglionic axons climb on the wall of the internal carotid artery into the skull and the cavernous sinus, join the ophthalmic nerve (V1) and its nasociliary branch, and reach the eye in the long ciliary nerves: noradrenaline on α₁ receptors of the dilator pupillae (radial fibres on the back of the iris) and of the superior tarsal (Müller) muscle, which holds the upper lid up. A dissection of the carotid wall cuts this neuron.', frame: headBox, from: view, look: ['Iris@r'] },
      { at: 0, name: 'Horner syndrome', text: 'Cut anywhere along these three neurons: a small pupil (miosis) that widens slowly in the dark, a slight droop of the upper lid (ptosis, the superior tarsal muscle), and less sweating of that side of the face (anhidrosis, when the lesion lies before the branching for the face\'s sweat glands). The pupil still narrows to light: that is parasympathetic.', frame: headBox, from: view },
      { at: 0, name: 'Drugs of the pupil', text: 'Wider (mydriasis): α₁ agonists (phenylephrine) contract the dilator; antimuscarinics (tropicamide, atropine) relax the sphincter and the ciliary muscle too. Narrower (miosis): muscarinic agonists (pilocarpine); opioids. In Horner syndrome, cocaine drops (which block noradrenaline reuptake) fail to widen the affected pupil, apraclonidine widens it (its receptors have become supersensitive), and hydroxyamphetamine fails when the third neuron is the one cut.', frame: headBox, from: view },
    ],
    emits: [
      { name: 'First neuron: hypothalamus to the ciliospinal centre', colour: C.central, lanes: [down(iml(yCS))], step: 0 },
      { name: 'Second neuron: preganglionic (ACh, nicotinic)', colour: C.pre, lanes: [[...white(yT1), ...inChain(yT1, scg[1]).slice(1)]], step: 1 },
      { name: 'Third neuron: postganglionic (noradrenaline, α₁)', colour: C.symp, lanes: [toEye], step: 2 },
    ],
    lit: [
      { ref: 'Hypothalamus', colour: C.central, from: 0, to: 1.2 },
      { ref: 'Intermediolateral nucleus', colour: C.pre, from: 0.7, within: imlBox(yCS - 0.012, yCS + 0.012) },
      { ref: 'Ganglia of sympathetic trunk@r', colour: C.pre, from: 1.5 },
      { ref: 'Internal carotid artery@r', colour: C.symp, from: 2, to: 2.8 },
      { ref: 'Ophthalmic nerve@r', colour: C.symp, from: 2.4 },
      { ref: 'Iris@r', colour: C.symp, from: 2.7 },
    ],
    items: [{ label: 'Ciliospinal centre', unit: '', text: CILIOSPINAL }, { label: 'Neurons', unit: '', text: '3 (central, pre-, postganglionic)' }, { label: 'Dilator', unit: '', text: 'NA on α₁' }, { label: 'Sphincter', unit: '', text: 'ACh on M₃ (parasympathetic)' }],
    readNote: 'The pathway, the signs and the tests: Wikipedia, Horner\'s syndrome. The drugs\' receptors are standard pharmacology.',
  }));
  return states;
}

export const autonomic: BodyMotion = {
  key: 'autonomic', title: 'Autonomic nervous system',
  study: [], organs: ['Autonomic nervous system'],
  needs: ['Intermediolateral nucleus', 'Sympathetic trunk', 'Vagus nerve (X)', 'Medulla oblongata', 'Hypothalamus', 'Suprarenal gland', 'Stomach', 'Liver', 'Transverse colon', 'Thoracic vertebrae.g', 'Cervical vertebrae.g', 'Central canal'],
  // (the liver and transverse colon are fetched for where the lines end and the liver is lit; the organ view does not list them, so they do not crowd the picture)
  build,
};
