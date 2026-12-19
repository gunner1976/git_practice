/**
 * The brain's diffuse neurotransmitter systems, on the atlas's own brainstem, basal ganglia and cortex (the organ
 * "Neurotransmitter systems"): one state, a schematic sequence. Four small groups of neurons in the brainstem and the
 * basal forebrain send axons over wide areas of the brain: dopamine (substantia nigra and ventral tegmental area),
 * serotonin (raphe nuclei), noradrenaline (locus coeruleus) and acetylcholine (nucleus basalis and the medial septum).
 * Each is shown in turn: its source marked, its targets lit, signals drawn as dots along its projections; then what goes
 * wrong in disease and what drugs do.
 *
 * What is the atlas's and what is drawn:
 *  - the atlas's: the midbrain, pons, medulla, thalamus, hypothalamus, caudate nucleus, putamen, globus pallidus, septal
 *    nuclei, hippocampus and the frontal, precentral and temporal gyri, lit as targets;
 *  - drawn: the source nuclei the atlas does not model (substantia nigra, ventral tegmental area, raphe nuclei, locus
 *    coeruleus, nucleus basalis), each a marker placed by a stated rule on the atlas's own parts; the nucleus accumbens (a
 *    marker where the caudate's head meets the putamen); and every projection, a drawn line from source to target. No
 *    speed or amount is shown: the dots stand for where the axons go, not for how fast signals travel.
 */
import type { DeformTrack, Motion, MotionPhase, StreamLane, Track, Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { dist, middle, pointsOf, resample, STEP_DRAWN } from './paths.ts';

// ---------------------------------------------------------------- what is cited
/** Dopamine: "Dopaminergic neurons arise from the ventral tegmental area and the substantia nigra. These neurons give rise to four dopaminergic pathways: the nigrostriatal, the mesolimbic, the mesocortical and tuberoinfundibular pathways ... involved in the control of movement, learning, motivation reward and hormone synthesis and release" (Mercuri et al. 1997, Neuroscience 79:323, abstract; https://doi.org/10.1016/s0306-4522(97)00135-8). The substantia nigra: "Projections from the SN to the putamen, called the nigrostriatal pathway, are critically involved in the motor deficits observed in Parkinson disease" (Sonne, Reddy and Beato, Neuroanatomy, Substantia Nigra, StatPearls 2024, abstract; PMID 30725680). The VTA's dopamine onto "neurons in the nucleus accumbens", and "mesocortical dopaminergic projections from the ventral tegmental area to the prelimbic cortex" (Vincent and Solt 2023, Curr Opin Anaesthesiol 36:468, abstract; https://doi.org/10.1097/aco.0000000000001293); D1 and D2 receptors "playing a major role in reward" (Plaisance et al. 2024, Health Psychol Res 12:125273, abstract; https://doi.org/10.52965/001c.125273). Antipsychotics: overactive mesolimbic signalling and positive symptoms, reduced mesocortical activity and negative symptoms and cognitive impairment, nigrostriatal blockade and extrapyramidal symptoms, tuberoinfundibular blockade and raised prolactin (Lieberman 2004, CNS Drugs 18:251, abstract; https://doi.org/10.2165/00023210-200418040-00005) */
const DA_SOURCE = 'Mercuri et al. 1997; Sonne et al. (StatPearls); Vincent and Solt 2023; Lieberman 2004';
/** Serotonin: "synthesized in the raphe nuclei of the brainstem and the enterochromaffin cells of the intestinal mucosa"; low serotonin is linked to "major depressive disorder, post-traumatic stress disorder, obsessive-compulsive disorder, and anxiety disorders", and "therapies that affect serotonin are often considered first-line" (Bamalan, Moore and Al Khalili, Physiology, Serotonin, StatPearls 2023, abstract; PMID 31424752) */
const HT_SOURCE = 'Bamalan et al. (StatPearls)';
/** Noradrenaline: the locus coeruleus is "a component of the reticular activating system", which "mediates consciousness, wakefulness, and attentiveness"; it "exerts its effects primarily through norepinephrine release"; "Arousal, sleep-wake cycle, memory, emotions, and stress are all influenced by the locus coeruleus" (Khroud, Reddy and Saadabadi, Neuroanatomy, Locus Coeruleus, StatPearls 2022, abstract; PMID 30020642) */
const NE_SOURCE = 'Khroud et al. (StatPearls)';
/** Acetylcholine: the nucleus basalis of Meynert is "a cholinergic nuclear group located in the sublenticular region" that "projects to most of the cerebral cortex" and "is atrophic in dementia of the Alzheimer type" (Cummings and Benson 1987, Alzheimer Dis Assoc Disord 1:128, abstract; https://doi.org/10.1097/00002093-198701030-00003); "The basal forebrain cholinergic complex comprising medial septum, horizontal and vertical diagonal band of Broca, and nucleus basalis of Meynert provides the major cholinergic projections to the cerebral cortex and hippocampus" (Schliebs and Arendt 2011, Behav Brain Res 221:555, abstract; https://doi.org/10.1016/j.bbr.2010.11.058) */
const ACH_SOURCE = 'Cummings and Benson 1987; Schliebs and Arendt 2011';

// ---------------------------------------------------------------- drawn choices
/** Where the drawn nuclei are put, metres: the ventral tegmental area this far from the midline (the substantia nigra further out, at the front of the midbrain); the locus coeruleus this far to each side of the midline at the top of the fourth ventricle's floor; the nucleus basalis this far below the globus pallidus. Drawn (placed by these rules on the atlas's parts) */
const VTA_SIDE_DRAWN = 0.003, SN_SIDE_DRAWN = 0.008, LC_SIDE_DRAWN = 0.004, NBM_BELOW_DRAWN = 0.004;
/** Each system held on screen, seconds; the dots: radius, how many follow each head, how often they leave. Drawn */
const STEP_SHOWN_DRAWN = 7, DOT_DRAWN = 0.0011, TRAIN_DRAWN = 4, EVERY_DRAWN = 0.035;
const DA: Vec3 = [1, 0.55, 0.25], HT: Vec3 = [0.55, 0.9, 0.5], NE: Vec3 = [1, 0.35, 0.45], ACH: Vec3 = [0.45, 0.7, 1], MARK: Vec3 = [1, 1, 1];
const N = 200;
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const box = (pts: Vec3[], pad: number): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };

function build(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 4000);
  const has = (ref: string) => P(ref).length >= 6;
  if (!['Midbrain', 'Pons', 'Caudate nucleus', 'Putamen'].every(has)) return null;
  const mid = (ref: string) => middle(P(ref));
  const pick = (Q: Float32Array, f: (p: Vec3) => number): Vec3 => { let best = -Infinity, k = 0; for (let i = 0; i < Q.length; i += 3) { const v = f([Q[i], Q[i + 1], Q[i + 2]]); if (v > best) { best = v; k = i; } } return [Q[k], Q[k + 1], Q[k + 2]]; };
  const side = (s: 'l' | 'r') => (s === 'l' ? 1 : -1);
  const one = (ref: string, s: 'l' | 'r') => (has(`${ref}@${s}`) ? `${ref}@${s}` : ref);
  const mb = P('Midbrain'), cx = middle(mb)[0];
  // the drawn nuclei, placed on the atlas's parts
  const mbFront = pick(mb, (p) => p[2] - 2 * Math.abs(p[0] - cx));                                  // (the front of the midbrain, at the midline)
  const vta = (s: 'l' | 'r'): Vec3 => [cx + side(s) * VTA_SIDE_DRAWN, mbFront[1], mbFront[2] - 0.003];
  const sn = (s: 'l' | 'r'): Vec3 => [cx + side(s) * SN_SIDE_DRAWN, mbFront[1] + 0.001, mbFront[2] - 0.005];
  const fourth = has('Fourth ventricle') ? P('Fourth ventricle') : P('Pons');
  const v4top = pick(fourth, (p) => p[1]);
  const lc = (s: 'l' | 'r'): Vec3 => [cx + side(s) * LC_SIDE_DRAWN, v4top[1] - 0.003, v4top[2]];
  const raphe: Vec3[] = (() => { const top = add(mid('Midbrain'), [0, 0, -0.002]), low = has('Medulla oblongata') ? mid('Medulla oblongata') : add(mid('Pons'), [0, -0.02, 0]); return [top, mid('Pons'), low].map((p) => [cx, p[1], p[2]] as Vec3); })();
  const gp = (s: 'l' | 'r') => (has(one('Globus pallidus', s)) ? P(one('Globus pallidus', s)) : P(one('Putamen', s)));
  const nbm = (s: 'l' | 'r'): Vec3 => add(pick(gp(s), (p) => -p[1]), [0, -NBM_BELOW_DRAWN, 0]);
  const septum: Vec3 = has('Septal nuclei') ? mid('Septal nuclei') : add(mid('Caudate nucleus'), [0, 0, 0.01]);
  // targets
  const caud = (s: 'l' | 'r') => mid(one('Caudate nucleus', s)), put = (s: 'l' | 'r') => mid(one('Putamen', s));
  const accumbens = (s: 'l' | 'r'): Vec3 => { const c = P(one('Caudate nucleus', s)), head = pick(c, (p) => p[2] - 2 * p[1]); return add(head, [side(s) * 0.002, -0.004, 0]); };
  const cortex = (ref: string, s: 'l' | 'r', fb: Vec3): Vec3 => (has(one(ref, s)) ? mid(one(ref, s)) : fb);
  const pfc = (s: 'l' | 'r') => cortex('Superior frontal gyrus', s, add(caud(s), [0, 0.04, 0.04]));
  const motor = (s: 'l' | 'r') => cortex('Precentral gyrus', s, add(caud(s), [side(s) * 0.02, 0.05, 0]));
  const temporal = (s: 'l' | 'r') => cortex('Superior temporal gyrus (Lateral part)', s, add(put(s), [side(s) * 0.02, -0.01, 0]));
  const hippo = (s: 'l' | 'r') => (has(one('Hippocampus', s)) ? mid(one('Hippocampus', s)) : add(put(s), [0, -0.02, -0.02]));
  const thal = (s: 'l' | 'r') => (has(one('Thalamus', s)) ? mid(one('Thalamus', s)) : add(mbFront, [side(s) * 0.01, 0.015, 0]));
  const hypo = has('Hypothalamus') ? pick(P('Hypothalamus'), (p) => -Math.abs(p[1] - mbFront[1] - 0.006) - Math.abs(p[0] - cx)) : add(mbFront, [0, 0.005, 0.015]);
  const pit = has('Hypophysis.g') ? mid('Hypophysis.g') : add(hypo, [0, -0.012, 0.004]);
  const cord: Vec3 = add(raphe[2], [0, -0.03, -0.004]);
  const cereb: Vec3 = add(v4top, [0, -0.004, -0.025]);

  const NPH = 5, rest = 0.04, per = (1 - rest) / NPH, ph = (i: number) => i * per;
  /** a line from a source to a target: bowed a little upwards and outwards (drawn) */
  const line = (a: Vec3, b: Vec3, bow = 0.006): Vec3[] => { const m: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + bow, (a[2] + b[2]) / 2]; return resample([a, m, b], STEP_DRAWN / 2); };
  const lane = (pts: Vec3[], t0: number, t1: number): StreamLane | null => {
    if (pts.length < 2) return null;
    const times = [0]; for (let k = 1; k < pts.length; k++) times.push(times[k - 1] + Math.max(1e-6, dist(pts[k], pts[k - 1])));
    const pulses: [number, number][] = []; for (let x = t0 + 0.004; x + per * 0.3 <= t1 - 0.004; x += EVERY_DRAWN) pulses.push([x, x + per * 0.3]);
    return pulses.length ? { points: pts, times, pulses, train: TRAIN_DRAWN, trail: 0.004 } : null;
  };
  const sides = ['l', 'r'] as const;
  const sys = (name: string, c: Vec3, i: number, paths: Vec3[][], also: [number, number][] = []): Track => ({ kind: 'stream', name, colors: [c], radius: DOT_DRAWN, minPx: 5, brightness: 1.4,
    lanes: [...paths.map((p) => lane(p, ph(i), ph(i + 1))), ...also.flatMap(([a, b]) => paths.map((p) => lane(p, a, b)))].filter((x): x is StreamLane => !!x) });
  const lastStep: [number, number] = [ph(4), 1 - rest];
  const tracks: Track[] = [
    sys('Dopamine: nigrostriatal (substantia nigra to striatum)', DA, 0, sides.flatMap((s) => [line(sn(s), put(s)), line(sn(s), caud(s), 0.01)]), [lastStep]),
    sys('Dopamine: mesolimbic and mesocortical (ventral tegmental area)', [1, 0.8, 0.35], 0, sides.flatMap((s) => [line(vta(s), accumbens(s)), line(vta(s), pfc(s), 0.015)])),
    sys('Dopamine: tuberoinfundibular (hypothalamus to pituitary)', [1, 0.7, 0.6], 0, [line(hypo, pit, 0.001)]),
    sys('Serotonin (raphe nuclei)', HT, 1, [...sides.flatMap((s) => [line(raphe[0], pfc(s), 0.02), line(raphe[0], motor(s), 0.02), line(raphe[0], temporal(s), 0.01), line(raphe[0], hippo(s)), line(raphe[0], thal(s))]), line(raphe[2], cord, 0)]),
    sys('Noradrenaline (locus coeruleus)', NE, 2, [...sides.flatMap((s) => [line(lc(s), pfc(s), 0.02), line(lc(s), motor(s), 0.02), line(lc(s), hippo(s)), line(lc(s), thal(s)), line(lc(s), temporal(s), 0.01)]), line(lc('r'), cereb, 0), line(lc('l'), cord, 0)]),
    sys('Acetylcholine (nucleus basalis, medial septum)', ACH, 3, [...sides.flatMap((s) => [line(nbm(s), pfc(s), 0.02), line(nbm(s), motor(s), 0.02), line(nbm(s), temporal(s), 0.01), line(septum, hippo(s), 0.008)])], [lastStep]),
  ];
  // the drawn nuclei: markers, each shown while its system is
  const marks: { at: Vec3; on: [number, number][] }[] = [
    ...sides.flatMap((s) => [{ at: sn(s), on: [[ph(0), ph(1)], lastStep] as [number, number][] }, { at: vta(s), on: [[ph(0), ph(1)]] as [number, number][] }, { at: accumbens(s), on: [[ph(0), ph(1)]] as [number, number][] }]),
    { at: hypo, on: [[ph(0), ph(1)]] },
    ...raphe.map((at) => ({ at, on: [[ph(1), ph(2)]] as [number, number][] })),
    ...sides.map((s) => ({ at: lc(s), on: [[ph(2), ph(3)]] as [number, number][] })),
    ...sides.map((s) => ({ at: nbm(s), on: [[ph(3), ph(4)], lastStep] as [number, number][] })),
  ];
  tracks.push({ kind: 'stream', name: 'Drawn nuclei (not modelled in the atlas)', colors: [MARK], radius: DOT_DRAWN * 1.5, minPx: 7, brightness: 1.3,
    lanes: marks.flatMap((m) => m.on.map((on) => ({ points: [m.at, add(m.at, [0, 1e-5, 0])], times: [0, 1], pulses: [on], train: 1, trail: 0 }))) });
  // the atlas's targets, lit in each system's colour while it plays
  const lit = (ref: string, steps: { i: number; c: Vec3 }[], a = 0.6) => {
    if (!has(ref)) return;
    tracks.push({ kind: 'deform', part: ref, mode: 'colour', origin: mid(ref), glow: 0.5, colors: Array.from({ length: N }, (_, k) => {
      const t = k / (N - 1), s = steps.find((x) => t >= ph(x.i) && t < (x.i === 4 ? 1 - rest : ph(x.i + 1)));
      if (!s) return [0, 0, 0, 0] as [number, number, number, number];
      const e = smooth((t - ph(s.i)) / 0.015) * (1 - smooth((t - (s.i === 4 ? 1 - rest : ph(s.i + 1))) / 0.015 + 1));
      return [s.c[0], s.c[1], s.c[2], a * clamp(e)] as [number, number, number, number];
    }) } as DeformTrack);
  };
  for (const s of sides) {
    lit(one('Caudate nucleus', s), [{ i: 0, c: DA }, { i: 4, c: DA }]); lit(one('Putamen', s), [{ i: 0, c: DA }, { i: 4, c: DA }]);
    lit(one('Superior frontal gyrus', s), [{ i: 0, c: DA }, { i: 1, c: HT }, { i: 2, c: NE }, { i: 3, c: ACH }], 0.45);
    lit(one('Hippocampus', s), [{ i: 1, c: HT }, { i: 2, c: NE }, { i: 3, c: ACH }, { i: 4, c: ACH }]);
  }
  lit('Hypothalamus', [{ i: 0, c: [1, 0.7, 0.6] }]);
  lit('Septal nuclei', [{ i: 3, c: ACH }], 0.8);
  tracks.push({ kind: 'readout', items: [
    { label: 'Dopamine', unit: '', text: 'substantia nigra, ventral tegmental area; hypothalamus' },
    { label: 'Serotonin', unit: '', text: 'raphe nuclei' },
    { label: 'Noradrenaline', unit: '', text: 'locus coeruleus' },
    { label: 'Acetylcholine', unit: '', text: 'nucleus basalis, medial septum' },
  ], note: `Sources: ${DA_SOURCE}; ${HT_SOURCE}; ${NE_SOURCE}; ${ACH_SOURCE}. The nuclei are drawn markers placed by rule on the atlas's parts; the lines are drawn routes, not traced fibres.` });
  const all = box([...sides.flatMap((s) => [pfc(s), motor(s), temporal(s), hippo(s)]), cord, cereb, pit], 0.012);
  const deep = box([...sides.flatMap((s) => [put(s), caud(s), sn(s), accumbens(s)]), hypo, pit, mid('Midbrain')], 0.012);
  const from: Vec3 = [0.85, 0.3, 0.6];
  const phases: MotionPhase[] = [
    { at: 0, name: 'Dopamine: four pathways', text: 'Most dopamine neurons sit in the ventral midbrain. From the substantia nigra the nigrostriatal pathway runs to the striatum (putamen and caudate): movement. From the ventral tegmental area the mesolimbic pathway runs to the nucleus accumbens (reward and motivation, the target of addictive drugs) and the mesocortical pathway to the prefrontal cortex (planning, working memory). The tuberoinfundibular pathway, from the arcuate nucleus of the hypothalamus to the median eminence, releases dopamine into the portal blood, which carries it to the anterior pituitary: there it holds prolactin down.', frame: deep, from, look: ['Putamen', 'Caudate nucleus'] },
    { at: ph(1), name: 'Serotonin: the raphe nuclei', text: 'Serotonin (5-HT) neurons lie in the raphe nuclei along the midline of the brainstem. The upper ones project to almost the whole forebrain (cortex, hippocampus, thalamus, hypothalamus), the lower ones down the spinal cord. Serotonin bears on mood, sleep and appetite; it is also made outside the brain, by the enterochromaffin cells of the gut.', frame: all, from },
    { at: ph(2), name: 'Noradrenaline: the locus coeruleus', text: 'A small nucleus in the upper pons, beside the fourth ventricle, sends noradrenaline over the whole cortex, the hippocampus, thalamus, cerebellum and cord. With the raphe and the reticular formation it is part of the reticular activating system: arousal, wakefulness and attention, rising in stress, quiet in REM sleep.', frame: all, from },
    { at: ph(3), name: 'Acetylcholine: the basal forebrain', text: 'Cholinergic neurons of the basal forebrain: the nucleus basalis (of Meynert), below the lentiform nucleus, projects to most of the cerebral cortex; the medial septum projects to the hippocampus. They support attention, learning and memory.', frame: all, from, look: ['Septal nuclei', 'Hippocampus'] },
    { at: ph(4), name: 'Disease and drugs', text: 'Parkinson disease: the substantia nigra\'s neurons die, the nigrostriatal pathway fails (tremor, rigidity, slowness); L-DOPA replaces the dopamine. Schizophrenia (the dopamine hypothesis): too much mesolimbic dopamine is thought to give the positive symptoms, which D2-blocking antipsychotics calm, at the cost of nigrostriatal side effects (extrapyramidal symptoms) and tuberoinfundibular ones (more prolactin); too little mesocortical dopamine goes with the negative symptoms. Depression: drugs that raise serotonin (SSRIs) are first-line. Alzheimer disease: the nucleus basalis wastes and the cortex loses acetylcholine.', frame: deep, from },
  ];
  const motion: Motion = {
    kind: 'schematic', seconds: 1, shown: (NPH * STEP_SHOWN_DRAWN) / (1 - rest), loop: true, uneven: true, span: 'Four neurotransmitter systems, one after another',
    scale: `Not a time course: each system is held ${STEP_SHOWN_DRAWN} s. The dots show where the axons go, not how fast signals travel along them.`,
    note: `Schematic. The brainstem, basal ganglia, septal nuclei, hippocampus and cortex are the atlas's, lit as targets. The atlas does not model the substantia nigra, ventral tegmental area, raphe nuclei, locus coeruleus or nucleus basalis: they are drawn as white markers placed by rule (in the front of the midbrain, along the midline of the brainstem, at the top of the floor of the fourth ventricle, below the globus pallidus), and the nucleus accumbens is a marker where the head of the caudate meets the putamen. Every line is a drawn route. Sources: ${DA_SOURCE}; ${HT_SOURCE}; ${NE_SOURCE}; ${ACH_SOURCE}.`,
    phases, tracks,
  };
  return [{ key: 'systems', name: 'Dopamine, serotonin, noradrenaline, acetylcholine', motion }];
}

export const modulators: BodyMotion = {
  key: 'modulators', title: 'Neurotransmitter systems',
  study: [], organs: ['Neurotransmitter systems'],
  needs: ['Midbrain', 'Pons', 'Caudate nucleus', 'Putamen'],
  build,
};
