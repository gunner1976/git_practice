/**
 * Language and the aphasias, on the atlas's own left hemisphere (the organ "Language areas"): one state, a schematic
 * sequence. A heard word goes from the primary auditory cortex (the transverse temporal gyri) to Wernicke's area (the
 * back of the superior temporal gyrus and the temporal plane), along the arcuate fasciculus to Broca's area (the
 * opercular and triangular parts of the inferior frontal gyrus), and on to the face area of the motor cortex; then each
 * classical aphasia is shown as a lesion of one of these, lit red: Broca, Wernicke, conduction, global.
 *
 * What is the atlas's and what is drawn:
 *  - the atlas's: the gyri, lit (the left hemisphere, the dominant one in most people). The atlas's superior temporal
 *    gyrus and precentral gyrus are each one mesh, so only their back end (Wernicke) and their lower end (the face area)
 *    are lit, by a soft spot placed by rule on the mesh;
 *  - drawn: the arcuate fasciculus (a curved line from the back of the superior temporal gyrus up round the end of the
 *    lateral sulcus, by the supramarginal gyrus, forwards to Broca's area, placed by rule just outside the cortex so that
 *    it can be seen: in life it runs in the white matter beneath),
 *    the signal as dots along it, and every lesion (a colour, not a scan).
 * The guide is in the README ("Motion of the body: language and the aphasias").
 */
import type { DeformTrack, Motion, MotionPhase, StreamLane, Track, Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { dist, middle, pointsOf, resample, STEP_DRAWN } from './paths.ts';

// ---------------------------------------------------------------- what is cited
/** The classical model: "language processing begins with comprehension in the Wernicke area, located in the posterior section of the superior temporal gyrus, Brodmann area 22. Information is then conveyed through the arcuate fasciculus to the Broca area in the inferior frontal gyrus, responsible for language output or expression"; Wernicke aphasia: "impaired language comprehension, with fluent yet nonsensical speech. Naming, repetition, reading, and writing are also affected"; patients "do not recognize their speech errors"; "The most common cause of WA is an ischemic stroke affecting the posteroinferior division of the middle cerebral artery of the dominant hemisphere" (Lui and Wroten, Wernicke Aphasia, StatPearls 2025, abstract read through Europe PMC; PMID 28722980) */
const WERNICKE_SOURCE = 'Lui and Wroten (StatPearls)';
/** Broca's area "located in the posterior inferior frontal gyrus of the dominant hemisphere at Brodmann areas 44 (pars opercularis) and 45 (pars triangularis)" (Stinnett, Reddy and Zabel, Neuroanatomy, Broca Area, StatPearls 2023, abstract; PMID 30252352). Broca aphasia "also called expressive aphasia"; aphasia "should be distinguished from dysarthria", a motor problem with "slurred speech but intact fluency and comprehension" (Acharya and Wroten, Broca Aphasia, StatPearls 2023, abstract; PMID 28613781) */
const BROCA_SOURCE = 'Stinnett et al.; Acharya and Wroten (StatPearls)';
/** The types: "Spoken language is received by the primary auditory cortices in the Heschl gyrus (transverse temporal gyrus) and processed in the Wernicke area in the posterior superior temporal gyrus. Written language is transmitted from the primary visual cortex in the occipital lobe to the angular gyrus and then to the Wernicke area"; "A posterior lesion involving the Wernicke area results in fluent aphasia, characterized by impaired comprehension and severe paraphasia. In contrast, an anterior lesion affecting the Broca area leads to nonfluent aphasia, in which patients have normal comprehension but produce speech that is telegraphic, effortful, and dysprosodic"; "A lesion in the arcuate fasciculus or the white matter tract connecting the Wernicke and Broca areas results in conduction aphasia, characterized by impaired repetition and phonemic paraphasia"; "Global aphasia is the most common type of aphasia, impacting both language comprehension and expression"; "Transcortical motor aphasia is a nonfluent type, similar to Broca aphasia, but with preserved repetition. Transcortical sensory aphasia is a fluent aphasia with impaired comprehension, resembling Wernicke aphasia but with intact repetition"; the centres lie in the dominant hemisphere, "most often the left, within the peri-Sylvian region" (Le, Lui and Lui, Aphasia, StatPearls 2024, abstract; PMID 32644741) */
const TYPES_SOURCE = 'Le et al. (StatPearls)';
/** Conduction aphasia: "both expression and comprehension are relatively preserved, but the patient demonstrates phonological sequencing errors, especially when repeating polysyllabic sentences"; newer work places the lesion in "area Spt, between the superior-posterior temporal and inferior parietal lobe", so that it "likely represents a parietotemporal disconnection syndrome ... as opposed to being purely a disconnection of the arcuate fasciculus" (Acharya, Lui and Maani, Conduction Aphasia, StatPearls 2024, abstract; PMID 30725691) */
const CONDUCTION_SOURCE = 'Acharya et al. (StatPearls)';

// ---------------------------------------------------------------- drawn choices
/** Each step held on screen, seconds. Drawn */
const STEP_SHOWN_DRAWN = 7;
/** The lit spots on single meshes: Wernicke's area, the back of the superior temporal gyrus, a spot round the middle of its hindmost share (this share of its length), full out to the first distance and gone by the second (metres); the face area, the lowest share of the precentral gyrus, likewise. Drawn */
const WERNICKE_SHARE_DRAWN = 0.35, WERNICKE_FADE_DRAWN: [number, number] = [0.012, 0.022];
const FACE_SHARE_DRAWN = 0.3, FACE_FADE_DRAWN: [number, number] = [0.01, 0.018];
/** The drawn routes are laid just outside the cortex so that they can be seen (in life the arcuate fasciculus runs in the white matter beneath): this far out from the gyrus's outer surface, found within this distance (up–down and front–back) of each point; the arcuate turns this far above the supramarginal gyrus's lowest point. Metres. Drawn */
const OUT_DRAWN = 0.003, NEAR_DRAWN = 0.007, AF_TURN_UP_DRAWN = 0.006;
/** The dots: radius, how many follow each head, how often they leave (share of the cycle). Drawn */
const DOT_DRAWN = 0.0016, TRAIN_DRAWN = 4, EVERY_DRAWN = 0.02;

type Rgba = [number, number, number, number];
const N = 240;
const HEAR: Vec3 = [0.15, 0.45, 1], WERN: Vec3 = [0.1, 0.8, 0.25], BROCA: Vec3 = [1, 0.5, 0.05], MOTOR: Vec3 = [1, 0.85, 0.1], READ: Vec3 = [0.55, 0.3, 1], LESION: Vec3 = [0.9, 0.05, 0.05], SIGNAL: Vec3 = [1, 1, 0.6];
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const box = (pts: Vec3[], pad: number): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };

const STG = 'Superior temporal gyrus (Lateral part)@l', PLANE = 'Temporal plane@l', HESCHL = 'Transverse temporal gyri@l';
const OPER = 'Opercular part of inferior frontal gyrus@l', TRI = 'Triangular part of inferior frontal gyrus@l';
const SMG = 'Supramarginal gyrus@l', ANG = 'Angular gyrus@l', PRE = 'Precentral gyrus@l';

function build(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 4000);
  const has = (ref: string) => P(ref).length >= 6;
  if (![OPER, STG, SMG].every(has)) return null;
  const mid = (ref: string) => middle(P(ref));
  /** the middle of the share of a part's points that score lowest by f */
  const end = (ref: string, f: (p: Vec3) => number, share: number): Vec3 => {
    const Q = P(ref), pts: Vec3[] = []; for (let i = 0; i < Q.length; i += 3) pts.push([Q[i], Q[i + 1], Q[i + 2]]);
    pts.sort((a, b) => f(a) - f(b)); const k = Math.max(1, Math.round(pts.length * share)), c: Vec3 = [0, 0, 0];
    for (let i = 0; i < k; i++) for (let a = 0; a < 3; a++) c[a] += pts[i][a] / k; return c;
  };
  const wern = end(STG, (p) => p[2], WERNICKE_SHARE_DRAWN);                       // (the back: z is forwards)
  const broca = has(TRI) ? middle(Float32Array.from([...P(OPER), ...P(TRI)])) : mid(OPER);
  const oper = mid(OPER), smg = mid(SMG);
  const face = has(PRE) ? end(PRE, (p) => p[1], FACE_SHARE_DRAWN) : add(oper, [0, 0.01, -0.01]);
  const heschl = has(HESCHL) ? mid(HESCHL) : add(wern, [-0.01, 0.005, 0.01]);
  const cx = has('Opercular part of inferior frontal gyrus@r') ? (oper[0] + mid('Opercular part of inferior frontal gyrus@r')[0]) / 2 : 0;   // (the midline, between the two hemispheres)
  const sgn = Math.sign(oper[0] - cx) || 1;
  /** the outer surface of the hemisphere beside a point: the most lateral point of the given parts near it in height and depth, pushed a little further out */
  const OUTER = [STG, SMG, OPER, TRI, PRE, HESCHL, ANG, PLANE, 'Postcentral gyrus@l', 'Middle temporal gyrus@l', 'Middle frontal gyrus@l', 'Orbital part of  inferior frontal gyrus@l', 'Insula (Subcentral gyrus and ant. and post. sulci*)@l'];
  const surf = (p: Vec3, refs: string[] = OUTER): Vec3 => {
    let best: Vec3 | null = null;
    for (const r of refs) { const Q = P(r); for (let i = 0; i < Q.length; i += 3) if (Math.abs(Q[i + 1] - p[1]) < NEAR_DRAWN && Math.abs(Q[i + 2] - p[2]) < NEAR_DRAWN && (!best || (Q[i] - best[0]) * sgn > 0)) best = [Q[i], Q[i + 1], Q[i + 2]]; }
    return best ? [best[0] + sgn * OUT_DRAWN, p[1], p[2]] : [p[0] + sgn * OUT_DRAWN * 4, p[1], p[2]];
  };
  // the drawn arcuate fasciculus: up from the back of the superior temporal gyrus, round the end of the lateral sulcus under the supramarginal gyrus, forwards over the insula to Broca's area
  const smgLow = end(SMG, (p) => p[1], 0.3);
  const turn: Vec3 = surf([smgLow[0], smgLow[1] + AF_TURN_UP_DRAWN, (smgLow[2] + wern[2]) / 2]);
  const front: Vec3 = surf([(smgLow[0] + oper[0]) / 2, Math.max(smgLow[1], oper[1]) + AF_TURN_UP_DRAWN, (smgLow[2] + oper[2]) / 2]);
  const along = (pts: Vec3[]) => { const r = resample(pts, STEP_DRAWN / 2); return r.map((p) => surf(p)); };   // (each point of the line kept just outside the surface)
  const af = along([surf(wern), turn, front, surf(oper)]);
  const hear = along([surf(heschl), surf(wern)]);
  const out = along([surf(oper), surf(face)]);
  const read = has(ANG) ? along([surf(mid(ANG)), surf(wern)]) : [];

  const NPH = 7, rest = 0.03, per = (1 - rest) / NPH, ph = (i: number) => i * per;
  const during = (...ii: number[]) => (t: number) => ii.some((i) => t >= ph(i) && t < ph(i + 1)) && t < 1 - rest;
  /** a line's dots, leaving while `on` says so (in the first part of each step only, so each word arrives before the step ends) */
  const lane = (pts: Vec3[], steps: number[], from = 0, to = 0.75): StreamLane | null => {
    if (pts.length < 2) return null;
    const times = [0]; for (let k = 1; k < pts.length; k++) times.push(times[k - 1] + Math.max(1e-6, dist(pts[k], pts[k - 1])));
    const pulses: [number, number][] = [];
    for (const i of steps) for (let x = ph(i) + per * from + 0.002; x + per * 0.25 <= ph(i) + per * to; x += EVERY_DRAWN) pulses.push([x, x + per * 0.25]);
    return pulses.length ? { points: pts, times, pulses, train: TRAIN_DRAWN, trail: 0.004 } : null;
  };
  const ok = (l: (StreamLane | null)[]) => l.filter((x): x is StreamLane => !!x);
  // which steps each leg of the signal runs in: 0 hear, 1 repeat; 2 Broca (heard and understood, carried forwards, but nothing comes out); 3 Wernicke (not understood, but speech still flows from Broca's area: fluent and empty); 4 conduction (understood and spoken, but the tract is cut, so nothing heard can be repeated); 5 global (nothing); 6 the table (all flowing)
  const tracks: Track[] = [
    { kind: 'stream', name: 'A heard word (drawn)', colors: [SIGNAL], radius: DOT_DRAWN, minPx: 6, brightness: 2, lanes: ok([lane(hear, [0, 1, 2, 3, 4, 5, 6], 0, 0.5)]) },
    { kind: 'stream', name: 'Arcuate fasciculus (drawn)', colors: [[0.85, 0.75, 1]], radius: DOT_DRAWN, minPx: 7, brightness: 2, lanes: ok([lane(af, [1, 2, 6], 0.25, 0.85)]) },
    { kind: 'stream', name: 'To the face area of the motor cortex (drawn)', colors: [MOTOR], radius: DOT_DRAWN, minPx: 7, brightness: 2, lanes: ok([lane(out, [1, 3, 4, 6], 0.55, 1)]) },
    ...(read.length ? [{ kind: 'stream', name: 'A read word, by the angular gyrus (drawn)', colors: [READ], radius: DOT_DRAWN, minPx: 6, brightness: 1.4, lanes: ok([lane(read, [0], 0.4, 0.95)]) } as Track] : []),
  ];
  /** a part lit by a colour that can change from step to step (null: unlit), with an optional soft spot */
  const paint = (ref: string, colour: (i: number) => [Vec3, number] | null, spot?: { at: Vec3; fade: [number, number] }) => {
    if (!has(ref)) return;
    const colors: Rgba[] = Array.from({ length: N }, (_, k) => {
      const t = k / (N - 1); if (t >= 1 - rest) return [0, 0, 0, 0];
      const i = Math.min(NPH - 1, Math.floor(t / per)), c = colour(i); if (!c) return [0, 0, 0, 0];
      const e = smooth((t - ph(i)) / 0.012) * (1 - smooth((t - ph(i + 1)) / 0.012 + 1));
      return [c[0][0], c[0][1], c[0][2], c[1] * clamp(e)];
    });
    tracks.push({ kind: 'deform', part: ref, mode: 'colour', origin: spot ? spot.at : mid(ref), ...(spot ? { about: 'point' as const, length: 0.05, fade: spot.fade } : {}), colors, glow: 0.8 } as DeformTrack);
  };
  const LES = (on: boolean, c: Vec3, a = 0.9): [Vec3, number] | null => (on ? [LESION, 0.9] : [c, a]);
  paint(HESCHL, (i) => (i === 5 ? [LESION, 0.8] : [HEAR, i === 0 ? 0.9 : 0.55]));
  paint(STG, (i) => LES(i === 3 || i === 5, WERN), { at: wern, fade: WERNICKE_FADE_DRAWN });
  paint(PLANE, (i) => LES(i === 3 || i === 5, WERN, 0.6));
  paint(OPER, (i) => (i === 0 ? null : LES(i === 2 || i === 5, BROCA, i === 3 || i === 4 ? 0.55 : 0.9)));
  paint(TRI, (i) => (i === 0 ? null : LES(i === 2 || i === 5, BROCA, i === 3 || i === 4 ? 0.55 : 0.9)));
  paint(SMG, (i) => (i === 4 || i === 5 ? [LESION, 0.85] : null));
  paint(ANG, (i) => (i === 0 ? [READ, 0.8] : null));
  paint(PRE, (i) => (i === 1 || i === 3 || i === 4 || i === 6 ? [MOTOR, 0.85] : null), { at: face, fade: FACE_FADE_DRAWN });

  tracks.push({ kind: 'readout', items: [
    { label: 'Broca', unit: '', text: 'not fluent' },
    { label: 'Wernicke', unit: '', text: 'fluent, empty' },
    { label: 'Conduction', unit: '', text: 'cannot repeat' },
    { label: 'Global', unit: '', text: 'all lost' },
    { label: 'Transcortical', unit: '', text: 'repeats' },
  ], note: `Sources: ${WERNICKE_SOURCE}; ${BROCA_SOURCE}; ${TYPES_SOURCE}; ${CONDUCTION_SOURCE}. The areas are the atlas's gyri of the left hemisphere; the arcuate fasciculus, the signal and the lesions are drawn.` });

  const all = box([wern, broca, smg, face, heschl, ...(has(ANG) ? [mid(ANG)] : [])], 0.02);
  const from: Vec3 = [1, 0.15, 0.05];
  const phases: MotionPhase[] = [
    { at: 0, name: 'Hearing a word: Wernicke\'s area', text: 'Language lives mostly in the left hemisphere, round the lateral (Sylvian) fissure. A spoken word reaches the primary auditory cortex (the transverse temporal gyri, blue, hidden in the fissure) and is understood in Wernicke\'s area, the back of the superior temporal gyrus (green; Brodmann area 22). A written word goes from the visual cortex to the angular gyrus (purple) and on to Wernicke\'s area.', frame: all, from },
    { at: ph(1), name: 'Saying it back: arcuate fasciculus to Broca\'s area', text: 'To repeat the word, the signal runs forwards in the arcuate fasciculus, a bundle of white matter that curves round the end of the lateral fissure, to Broca\'s area in the inferior frontal gyrus (its opercular and triangular parts, Brodmann areas 44 and 45, orange), which plans the speech; the face and mouth area of the motor cortex, just behind it, moves the lips, tongue and larynx.', frame: all, from },
    { at: ph(2), name: 'Broca aphasia: non-fluent', text: 'A lesion of Broca\'s area (red) gives a non-fluent, expressive aphasia: speech is slow, effortful and telegraphic, with the small grammar words left out, but comprehension is good, so the patient knows the words are wrong and is frustrated. Repetition is poor too, since it must come out through Broca\'s area. It is not dysarthria, a weakness of the speech muscles that slurs words but leaves language whole.', frame: all, from, look: [OPER, TRI] },
    { at: ph(3), name: 'Wernicke aphasia: fluent but empty', text: 'A lesion of Wernicke\'s area (red) gives a fluent, receptive aphasia: speech flows with normal rate and rhythm, in sentence-like strings, but makes little sense (wrong and made-up words), comprehension is poor, and so is repetition; the patient often does not notice the errors. The usual cause is a stroke in the lower (posteroinferior) division of the left middle cerebral artery.', frame: all, from, look: [STG] },
    { at: ph(4), name: 'Conduction aphasia: cannot repeat', text: 'A lesion between the two, classically in the arcuate fasciculus, under the supramarginal gyrus (red), gives a conduction aphasia: the patient speaks fluently and understands, but cannot repeat what is said, and mixes up the sounds of words (phonemic errors). Newer imaging puts the lesion at the junction of the temporal and parietal lobes (area Spt) as much as in the tract itself.', frame: all, from, look: [SMG] },
    { at: ph(5), name: 'Global aphasia: everything lost', text: 'A large lesion of the whole perisylvian region (both areas and what joins them, red) gives a global aphasia: speech, comprehension and repetition are all lost. It is the most common type early after a stroke (in acute stroke series).', frame: all, from },
    { at: ph(6), name: 'Telling them apart: fluency, comprehension, repetition', text: 'Three questions sort the aphasias: is speech fluent, is it understood, can the patient repeat? Broca: not fluent, understands, cannot repeat. Wernicke: fluent, does not understand, cannot repeat. Conduction: fluent, understands, cannot repeat. Global: none. In the transcortical aphasias the areas and the tract are spared but cut off from the rest of the brain, so repetition is kept: transcortical motor is like Broca, transcortical sensory like Wernicke.', frame: all, from },
  ];
  const motion: Motion = {
    kind: 'schematic', seconds: 1, shown: (NPH * STEP_SHOWN_DRAWN) / (1 - rest), loop: true, uneven: true, span: 'A word heard and repeated, then each classical aphasia',
    scale: `Not a time course: each step is held ${STEP_SHOWN_DRAWN} s. The dots show the route a word takes in the classical model, not how fast it travels.`,
    note: `Schematic (the classical Wernicke–Lichtheim–Geschwind model). The gyri are the atlas's, in the left hemisphere (dominant for language in most people): the opercular and triangular parts of the inferior frontal gyrus (Broca), the back of the superior temporal gyrus and the temporal plane (Wernicke; the superior temporal gyrus is one mesh in the atlas, so only a spot on its hindmost ${Math.round(WERNICKE_SHARE_DRAWN * 100)} % is lit), the transverse temporal gyri, the supramarginal and angular gyri, and the lowest part of the precentral gyrus (the face area, lit by a spot). The arcuate fasciculus is drawn as a curve placed by rule (it is not in the atlas), laid just outside the cortex so that it can be seen, though in life it runs in the white matter beneath, and so is every lesion: a colour on the gyri, not a scan. Real lesions follow arteries, not gyri, and rarely match the textbook types exactly. Sources: ${WERNICKE_SOURCE}; ${BROCA_SOURCE}; ${TYPES_SOURCE}; ${CONDUCTION_SOURCE}.`,
    phases, tracks,
  };
  return [{ key: 'areas', name: 'Language areas and the aphasias', motion }];
}

export const language: BodyMotion = {
  key: 'language', title: 'Language and the aphasias',
  study: [], organs: ['Language areas'],
  needs: [OPER, STG, SMG],
  build,
};
