/**
 * Cerebrospinal fluid, on the atlas's own ventricles (the organ "Ventricles and CSF"): one state, a schematic sequence.
 * CSF is made by the choroid plexus of the lateral ventricles, flows through the interventricular foramina into the
 * third ventricle, down the cerebral aqueduct into the fourth ventricle, out by its median and lateral apertures into
 * the subarachnoid space, up over the brain, and is absorbed at the arachnoid granulations into the superior sagittal
 * sinus, whose blood drains by the transverse and sigmoid sinuses to the internal jugular vein.
 *
 * What is the atlas's and what is drawn:
 *  - the atlas's: both lateral ventricles, the third and fourth ventricles, the aqueduct, the central canal, both choroid
 *    plexuses, the dural venous sinuses and the internal jugular vein; each dot runs along their own centre lines or
 *    middles (paths.ts);
 *  - drawn: the interventricular foramina (the closest points of each lateral ventricle and the third ventricle), the
 *    apertures of the fourth ventricle (its lowest-backmost and most lateral points), the subarachnoid space (the atlas
 *    does not model the arachnoid: a drawn bow over the back of the brain to the top of the head) and the arachnoid
 *    granulations (marks on the superior sagittal sinus);
 *  - the numbers are cited constants; the turnover is computed from two of them. The flow is shown as dots, at no real
 *    speed: in life about a third of a millilitre is made each minute.
 */
import type { DeformTrack, Motion, MotionPhase, Readout, StreamLane, Track, Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { dist, junction, middle, nearest, pointsOf, resample, route, STEP_DRAWN, type Step } from './paths.ts';

// ---------------------------------------------------------------- what is cited
/** Production and route (OpenStax Anatomy and Physiology 2e, 13.3 Circulation and the Central Nervous System, CC BY 4.0, cited for facts only; https://openstax.org/books/anatomy-and-physiology-2e/pages/13-3-circulation-and-the-central-nervous-system): "CSF is produced by filtering of the blood that is performed by a specialized membrane known as a choroid plexus"; "The choroid plexuses are found in all four ventricles"; the lateral ventricles "are connected to the third ventricle by two openings called the interventricular foramina"; the third ventricle "opens into the cerebral aqueduct that passes through the midbrain"; "The aqueduct opens into the fourth ventricle"; "The single median aperture and the pair of lateral apertures connect to the subarachnoid space"; the central canal "is essentially a cul-de-sac"; "The CSF is then reabsorbed into the blood at the arachnoid granulations, where the arachnoid membrane emerges into the dural sinuses"; "a total of about 500 milliliters daily" */
const MADE_ML_DAY = 500;
/** Volume and share: "about 125–150 mL of CSF at any one time", replaced "three to four times a day", "about 20 mL an hour"; the choroid plexus makes "about two-thirds to 80%" of it; opening pressure lying on the side "10–18 cmH2O" (Wikipedia, Cerebrospinal fluid, CC BY-SA 4.0; https://en.wikipedia.org/wiki/Cerebrospinal_fluid) */
const VOLUME_ML: [number, number] = [125, 150], PLEXUS_SHARE: [number, number] = [67, 80], OPENING_CMH2O: [number, number] = [10, 18];
/** The turnover a day, computed: what is made in a day over what is there at once */
const TURNOVER: [number, number] = [MADE_ML_DAY / VOLUME_ML[1], MADE_ML_DAY / VOLUME_ML[0]];

// ---------------------------------------------------------------- drawn choices
/** Each step held on screen, seconds; the dots cross their stretch in this share of a step. Drawn */
const STEP_SHOWN_DRAWN = 4.5, CROSS_SHARE_DRAWN = 0.8;
/** The subarachnoid space is drawn as a bow this far behind and above the brain's back, metres. Drawn */
const SAS_BACK_DRAWN = 0.03;
/** Dots: radius, train, trail; marks. Drawn */
const DOT_DRAWN = 0.0022, TRAIN_DRAWN = 5, TRAIL_DRAWN = 0.01, MARK_DRAWN = 0.0022;
const N = 160;
const CSF: Vec3 = [0.45, 0.85, 1], BLOOD: Vec3 = [0.45, 0.55, 1], PLEX: Vec3 = [1, 0.55, 0.45], MARK: Vec3 = [0.9, 0.9, 0.9];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const smooth = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };

function build(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 5000);
  const has = (ref: string) => P(ref).length >= 6;
  if (!['Lateral ventricle@r', 'Third ventricle', 'Fourth ventricle', 'Aqueduct of midbrain'].every(has)) return null;
  const mid = (ref: string) => middle(P(ref));
  const drawn = (...q: Vec3[]) => resample(q, STEP_DRAWN / 2);
  const line = (steps: Step[], a: Vec3, b: Vec3): Vec3[] => {
    const kept = steps.filter((s) => ('tube' in s ? has(s.tube) : 'middle' in s ? has(s.middle) : true));
    const r = kept.length >= 2 ? route(P, kept) : null;
    return r && r.pts.length >= 2 ? r.pts : drawn(a, b);
  };
  const pick = (Q: Float32Array, f: (p: Vec3) => number): Vec3 => { let best = -Infinity, k = 0; for (let i = 0; i < Q.length; i += 3) { const v = f([Q[i], Q[i + 1], Q[i + 2]]); if (v > best) { best = v; k = i; } } return [Q[k], Q[k + 1], Q[k + 2]]; };
  const box = (pts: Vec3[], pad = 0.02): [Vec3, Vec3] => {
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); }
    return [lo, hi];
  };

  // ---- places
  const third = mid('Third ventricle'), fourthQ = P('Fourth ventricle'), fourth = middle(fourthQ), cx = third[0];
  const lv = (s: 'l' | 'r') => (has(`Lateral ventricle@${s}`) ? `Lateral ventricle@${s}` : 'Lateral ventricle@r');
  const plexus = (s: 'l' | 'r'): Vec3 => (has(`Choroid plexus@${s}`) ? nearest(P(`Choroid plexus@${s}`), mid(lv(s))) : mid(lv(s)));
  const foramen = (s: 'l' | 'r'): Vec3 => junction(P(lv(s)), P('Third ventricle'));
  const median: Vec3 = pick(fourthQ, (p) => -p[1] - p[2]);                       // (lowest and furthest back)
  const lateralAp = (s: 'l' | 'r'): Vec3 => pick(fourthQ, (p) => (s === 'l' ? 1 : -1) * (p[0] - cx));
  const sss = has('Superior sagittal sinus') ? P('Superior sagittal sinus') : null;
  const top: Vec3 = sss ? pick(sss, (p) => p[1]) : add(third, [0, 0.07, 0]);
  const granulations: Vec3[] = sss ? [-0.03, 0, 0.03].map((dz) => nearest(sss, add(top, [0, 0, dz]))) : [top];
  const canalTop = has("Central canal'") ? pick(P("Central canal'"), (p) => p[1]) : add(fourth, [0, -0.02, 0]);
  const canalLow = has("Central canal'") ? pick(P("Central canal'"), (p) => -p[1]) : add(canalTop, [0, -0.02, 0]);

  // ---- lines
  const inLateral = (s: 'l' | 'r') => drawn(plexus(s), foramen(s));
  const toThird = (s: 'l' | 'r') => drawn(foramen(s), third);
  const aqueduct = line([{ at: third }, { tube: 'Aqueduct of midbrain' }, { middle: 'Fourth ventricle' }], third, fourth);
  const outMedian = drawn(fourth, median), outLateral = (s: 'l' | 'r') => drawn(fourth, lateralAp(s));
  const back = (p: Vec3): Vec3 => add(p, [0, 0, -SAS_BACK_DRAWN]);
  const sas = (from: Vec3, g: Vec3) => resample([from, add(back(from), [0, -0.005, 0]), back([g[0], (from[1] + g[1]) / 2, Math.min(from[2], g[2]) - 0.03]), add(g, [0, 0.004, -0.01]), g], STEP_DRAWN / 2);
  const intoCanal = drawn(fourth, canalTop, canalLow);
  const veins = line([{ at: granulations[0] }, { tube: 'Superior sagittal sinus' }, { tube: 'Transverse sinus@r' }, { tube: 'Sigmoid sinus@r' }, { tube: 'Internal jugular vein@r' }], granulations[0], add(granulations[0], [0, -0.12, 0]));

  // ---- the state
  const whole = box([third, fourth, median, top, canalLow, ...veins], 0.01);
  const steps: MotionPhase[] = [
    { at: 0, name: 'Made by the choroid plexus', text: `Tufts of capillaries covered by ependymal cells, the choroid plexus, line the floor of each lateral ventricle (and the roofs of the third and fourth). This choroid epithelium secretes CSF from the plasma: about ${MADE_ML_DAY} mL a day, ${PLEXUS_SHARE[0]}–${PLEXUS_SHARE[1]} % of it from the plexus, the rest from the brain's extracellular fluid. Tight junctions between the cells of this choroid epithelium (a modified ependyma; the ordinary ependyma lining the rest of the ventricles has none) make the blood–CSF barrier.`, look: ['Choroid plexus@r', 'Lateral ventricle@r'], from: [-0.7, 0.4, 0.6] },
    { at: 0, name: 'Through the interventricular foramina', text: 'From each lateral ventricle, a C-shaped cavity in its own hemisphere, the fluid passes through an interventricular foramen (of Monro) into the single third ventricle, the slit between the two halves of the diencephalon.', from: [0, 0.4, 1] },
    { at: 0, name: 'Down the cerebral aqueduct', text: 'From the third ventricle it runs down the narrow aqueduct of the midbrain into the fourth ventricle, between the pons and medulla in front and the cerebellum behind. The aqueduct is the narrowest point: blocked (aqueductal stenosis), the ventricles above it swell (non-communicating hydrocephalus).', look: ['Aqueduct of midbrain', 'Fourth ventricle'], from: [1, 0.2, 0.1] },
    { at: 0, name: 'Out by the apertures', text: 'Three openings in the fourth ventricle let the fluid out into the subarachnoid space: one median aperture (of Magendie) and two lateral apertures (of Luschka). A little runs down the central canal of the cord, a dead end.', frame: box([fourth, median, lateralAp('l'), lateralAp('r'), canalLow], 0.015), from: [0.3, 0.2, -1] },
    { at: 0, name: 'Round the brain and cord', text: `In the subarachnoid space, between the arachnoid and the pia, the fluid bathes the whole brain and spinal cord: a cushion that makes the brain weigh far less than it does in air. At any moment there are ${VOLUME_ML[0]}–${VOLUME_ML[1]} mL; a lumbar puncture below the end of the cord samples it (opening pressure lying on the side ${OPENING_CMH2O[0]}–${OPENING_CMH2O[1]} cmH₂O). The space is drawn, not modelled.`, frame: whole, from: [1, 0.3, -0.5] },
    { at: 0, name: 'Absorbed at the arachnoid granulations', text: `Arachnoid granulations, pouches of arachnoid pushed into the superior sagittal sinus, let the fluid pass into the venous blood one way, driven by its higher pressure. Made ${MADE_ML_DAY} mL a day with ${VOLUME_ML[0]}–${VOLUME_ML[1]} mL present: the whole volume is replaced about ${TURNOVER[0].toFixed(1)}–${TURNOVER[1].toFixed(1)} times a day (computed). If absorption fails (after meningitis or a bleed) the ventricles swell though the pathway is open: communicating hydrocephalus.`, frame: whole, from: [0.6, 0.6, 0.6] },
    { at: 0, name: 'Into the veins of the neck', text: 'The sinus blood, with the absorbed CSF, runs back in the transverse and sigmoid sinuses to the internal jugular vein. In older adults a slowly enlarging ventricular system with normal pressure (normal-pressure hydrocephalus) gives the triad of a wide-based gait, urinary incontinence and dementia.', frame: whole, from: [0.6, 0.3, -0.8] },
  ];
  const n = steps.length, shown = n * STEP_SHOWN_DRAWN, tOf = (s: number) => Math.min(0.999, s / n);
  const flows: { name: string; colour: Vec3; lanes: Vec3[][]; step: number }[] = [
    { name: 'CSF', colour: CSF, lanes: [inLateral('r'), inLateral('l')], step: 0.2 },
    { name: 'CSF', colour: CSF, lanes: [toThird('r'), toThird('l')], step: 1 },
    { name: 'CSF', colour: CSF, lanes: [aqueduct], step: 2 },
    { name: 'CSF', colour: CSF, lanes: [outMedian, outLateral('l'), outLateral('r'), intoCanal], step: 3 },
    { name: 'CSF', colour: CSF, lanes: [sas(median, granulations[1]), sas(lateralAp('r'), granulations[0]), sas(lateralAp('l'), granulations[2])], step: 4 },
    { name: 'Venous blood with the absorbed CSF', colour: BLOOD, lanes: [veins], step: 5.6 },
  ];
  const groups = new Map<string, { colour: Vec3; lanes: StreamLane[] }>();
  for (const f of flows) for (const pts of f.lanes) {
    if (pts.length < 2) continue;
    const a = tOf(f.step), b = tOf(f.step + CROSS_SHARE_DRAWN);
    const times = [0]; for (let k = 1; k < pts.length; k++) times.push(times[k - 1] + Math.max(1e-6, dist(pts[k], pts[k - 1])));
    const g = groups.get(f.name) ?? { colour: f.colour, lanes: [] }; groups.set(f.name, g);
    g.lanes.push({ points: pts, times, pulses: [[a, b], [Math.min(0.99, a + 0.04), Math.min(0.999, b + 0.04)]], train: TRAIN_DRAWN, trail: TRAIL_DRAWN });
  }
  const tracks: Track[] = [];
  for (const [name, g] of groups) tracks.push({ kind: 'stream', name, colors: [g.colour], radius: DOT_DRAWN, minPx: 6, lanes: g.lanes, brightness: 1.4 });
  const marks: { at: Vec3; name: string }[] = [...granulations.map((g) => ({ at: g, name: 'arachnoid granulations' })), { at: foramen('r'), name: 'interventricular foramina' }, { at: median, name: 'median aperture' }];
  tracks.push({ kind: 'stream', name: 'Marked, not modelled: the interventricular foramina, the apertures, the arachnoid granulations', colors: [MARK], radius: MARK_DRAWN, minPx: 5,
    lanes: [...marks, { at: foramen('l'), name: '' }, { at: lateralAp('l'), name: '' }, { at: lateralAp('r'), name: '' }].map((m) => ({ points: [m.at, add(m.at, [0, 1e-4, 0])], times: [0, 1], pulses: [[0, 0.9999]] as [number, number][], train: 1, trail: 0 })) });
  const lit = (ref: string, colour: Vec3, from: number, to = 7) => {
    if (!has(ref)) return;
    const a = tOf(from), b = to >= n ? 1.01 : tOf(to);
    tracks.push({ kind: 'deform', part: ref, mode: 'colour', origin: [0, 0, 0], glow: 0.5,
      colors: Array.from({ length: N }, (_, k) => { const t = k / (N - 1), v = smooth((t - a) / 0.02) * (1 - smooth((t - b) / 0.02)); return [colour[0], colour[1], colour[2], 0.75 * v] as [number, number, number, number]; }) } as DeformTrack);
  };
  lit('Choroid plexus@r', PLEX, 0, 1); lit('Choroid plexus@l', PLEX, 0, 1);
  lit('Lateral ventricle@r', CSF, 0, 2); lit('Lateral ventricle@l', CSF, 0, 2);
  lit('Third ventricle', CSF, 1, 3); lit('Aqueduct of midbrain', CSF, 2, 3.5); lit('Fourth ventricle', CSF, 2.6, 4.2);
  lit('Superior sagittal sinus', BLOOD, 5, 7);
  const items: Readout[] = [
    { label: 'Made a day', unit: 'mL', text: String(MADE_ML_DAY) },
    { label: 'Present at once', unit: 'mL', text: `${VOLUME_ML[0]}–${VOLUME_ML[1]}` },
    { label: 'Replaced a day (computed)', unit: '×', text: `${TURNOVER[0].toFixed(1)}–${TURNOVER[1].toFixed(1)}` },
    { label: 'From the choroid plexus', unit: '%', text: `${PLEXUS_SHARE[0]}–${PLEXUS_SHARE[1]}` },
    { label: 'Opening pressure, lying', unit: 'cmH₂O', text: `${OPENING_CMH2O[0]}–${OPENING_CMH2O[1]}` },
  ];
  tracks.push({ kind: 'readout', items, note: 'The route and the daily amount: OpenStax A&P 2e, 13.3; the volume, the plexus\'s share and the pressure: Wikipedia, Cerebrospinal fluid. The turnover is computed from the two.' });
  const motion: Motion = {
    kind: 'schematic', seconds: shown, shown, loop: true, span: 'The path of cerebrospinal fluid, from where it is made to where it leaves',
    scale: `Not to scale: each step is held ${STEP_SHOWN_DRAWN} s. In life the fluid is made at about ${(MADE_ML_DAY / 24).toFixed(0)} mL an hour and a drop takes hours to make the whole journey; its flow also pulses with each heartbeat.`,
    note: 'The ventricles, the choroid plexuses, the aqueduct, the central canal and the venous sinuses are the atlas\'s; the dots follow their middles and centre lines. Drawn: the interventricular foramina (where each lateral ventricle comes closest to the third), the apertures of the fourth ventricle, the subarachnoid space (a bow over the back of the brain: the atlas does not model the arachnoid) and the arachnoid granulations (marks on the superior sagittal sinus). The brain itself is left out so that the cavities can be seen.',
    phases: steps.map((p, i) => ({ ...p, at: i === 0 ? 0 : tOf(i) })), tracks,
  };
  return [{ key: 'flow', name: 'Cerebrospinal fluid: made, flowing, absorbed', motion }];
}

export const csf: BodyMotion = {
  key: 'csf', title: 'Cerebrospinal fluid',
  study: [], organs: ['Ventricles and CSF'],
  needs: ['Lateral ventricle', 'Third ventricle', 'Fourth ventricle', 'Aqueduct of midbrain', 'Choroid plexus'],
  build,
};

// ================================================================ a lumbar puncture: where, and what the fluid shows (organ: Lumbar puncture)
/** The procedure and the readings (Merck Manual Professional Edition, Lumbar Puncture, cited for facts; https://www.merckmanuals.com/professional/neurologic-disorders/neurologic-tests-and-procedures/lumbar-puncture, opened): the needle "is inserted into the L3-to-L4 or L4-to-L5 interspace (the L4 spinous process is typically on a line between the posterior-superior iliac crests)", aimed "rostrally toward the patient's umbilicus"; "a discernible pop"; "4 tubes are each filled with about 2 to 10 mL"; "A post–lumbar puncture headache occurs in about 10% of patients". Normal: pressure 100–200 mm H₂O, white cells 0–3 /µL (lymphocytes), glucose 50–100 mg/dL, "CSF:blood glucose ratio is about 0.6", protein 20–45 mg/dL; "Normal CSF is clear and colorless; ≥ 300 cells/microL produces cloudiness". Acute bacterial meningitis: pressure ↑, 100–10,000 /µL neutrophils (PMN), glucose ↓, protein > 100 mg/dL. Viral infections: pressure normal or ↑, 100–2,000 lymphocytes, glucose normal, protein normal or ↑. Cerebral haemorrhage: bloody; in a subarachnoid haemorrhage the fluid stays "uniformly bloody throughout collection; xanthochromia is often present if several hours have passed", while a traumatic tap shows "Gradual clearing of the CSF between the first and fourth tubes". Guillain–Barré syndrome: 0–100 cells, protein > 100 mg/dL; oligoclonal bands "aid in diagnosing a demyelinating disorder such as multiple sclerosis" */
const LP = {
  PRESSURE_MMH2O: [100, 200], CELLS: [0, 3], GLUCOSE_MGDL: [50, 100], RATIO: 0.6, PROTEIN_MGDL: [20, 45], CLOUDY_CELLS: 300, TUBE_ML: [2, 10], HEADACHE_PCT: 10,
  BACT_CELLS: [100, 10000], BACT_PROTEIN: 100, VIRAL_CELLS: [100, 2000], GBS_CELLS: [0, 100], GBS_PROTEIN: 100,
} as const;
/** Single findings that each mark bacterial rather than viral meningitis "with 99% certainty or better": CSF glucose below 1.9 mmol/L, CSF-to-blood glucose ratio below 0.23, protein above 2.2 g/L, more than 2,000 × 10⁶/L leukocytes, more than 1,180 × 10⁶/L neutrophils; "none could rule it out". measured: 422 patients (Spanos, Harrell and Durack 1989, JAMA 262:2700, abstract read through Europe PMC; https://doi.org/10.1001/jama.1989.03430190084036) */
const SPANOS = { GLUCOSE_MMOL: 1.9, RATIO: 0.23, PROTEIN_GL: 2.2, CELLS: 2000, PMN: 1180 } as const;
/** Glucose in the fluid is about 60 % of the plasma's, as measured: "As expected, CSF glucose was ~ 60% of plasma glucose levels" (25 women at spinal anaesthesia: Hwang et al. 2015, PLoS One 10:e0128582, abstract; https://doi.org/10.1371/journal.pone.0128582). Newer age-related limits for protein are higher than the classical ones: median 320–460 mg/L at 18–70 years, 95th centile 530–690 mg/L, 332 people without neurological disease (Hegen et al. 2016, Clin Chem Lab Med 54:285, abstract; https://doi.org/10.1515/cclm-2015-0253) */
const RATIO_MEASURED = 0.6, HEGEN_MEDIAN_MGL = [320, 460] as const, HEGEN_P95_MGL = [530, 690] as const;   // Hegen et al. 2016: median and 95th centile, 18–70 years

/** The needle, drawn: how far behind the canal the skin is drawn, how far lower the needle enters than it ends (aimed up towards the navel), how many dots draw it; the share of the way from the back of the disc to the spinous processes at which the canal's middle is taken where the cauda equina gives none. Drawn */
const SKIN_BACK_DRAWN = 0.055, NEEDLE_RISE_DRAWN = 0.008, NEEDLE_DOTS_DRAWN = 22, CANAL_SHARE_DRAWN = 0.22;
/** Each step held, seconds. Drawn */
const LP_STEP_SHOWN_DRAWN = 6;
const CLEAR: Vec3 = [0.65, 0.9, 1], CLOUDY: Vec3 = [0.95, 0.9, 0.62], BLOODY: Vec3 = [0.95, 0.15, 0.12], NEEDLE: Vec3 = [0.85, 0.88, 0.95], CORD_END: Vec3 = [1, 0.85, 0.3];

function buildTap(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 6000);
  const has = (ref: string) => P(ref).length >= 6;
  if (!['Vertebra L3', 'Vertebra L4'].every(has)) return null;
  const L3 = P('Vertebra L3'), L4 = P('Vertebra L4');
  const pick = (Q: Float32Array, f: (p: Vec3) => number): Vec3 => { let best = -Infinity, k = 0; for (let i = 0; i < Q.length; i += 3) { const v = f([Q[i], Q[i + 1], Q[i + 2]]); if (v > best) { best = v; k = i; } } return [Q[k], Q[k + 1], Q[k + 2]]; };
  const cx = (middle(L3)[0] + middle(L4)[0]) / 2;
  // the spinous processes' tips (furthest back near the midline), the interspace between them, and the back of the disc
  const tip = (Q: Float32Array) => pick(Q, (p) => -p[2] - 4 * Math.abs(p[0] - cx));
  const t3 = tip(L3), t4 = tip(L4), gap: Vec3 = [cx, (t3[1] + t4[1]) / 2, (t3[2] + t4[2]) / 2];
  const disc = has('Intervertebral disc L3-L4') ? pick(P('Intervertebral disc L3-L4'), (p) => -p[2] - 4 * Math.abs(p[0] - cx)) : [cx, gap[1], gap[2] + 0.045] as Vec3;
  // the canal's middle at the interspace: the middle of the cauda equina there (measured), or a share of the way back from the disc (drawn)
  let canal: Vec3 = [cx, (disc[1] + gap[1]) / 2, disc[2] + (gap[2] - disc[2]) * CANAL_SHARE_DRAWN];
  if (has('Cauda equina')) { const C = P('Cauda equina'), near: number[] = []; for (let i = 0; i < C.length; i += 3) if (Math.abs(C[i + 1] - canal[1]) < 0.006 && Math.abs(C[i] - cx) < 0.012 && C[i + 2] < disc[2] && C[i + 2] > gap[2]) near.push(C[i], C[i + 1], C[i + 2]); if (near.length >= 9) canal = middle(Float32Array.from(near)); }
  const skin: Vec3 = [cx, canal[1] - NEEDLE_RISE_DRAWN, canal[2] - SKIN_BACK_DRAWN];
  // where the atlas's cord ends (its lowest point), and at which vertebra that lies (measured on this body)
  const cordRef = ['Central canal', 'Anterior horn of spinal cord'].find(has);
  const conus: Vec3 | null = cordRef ? pick(P(cordRef), (p) => -p[1]) : null;
  const levels = ['T12', 'L1', 'L2', 'L3'].filter((v) => has(`Vertebra ${v}`)).map((v) => { const Q = P(`Vertebra ${v}`); let lo = Infinity, hi = -Infinity; for (let i = 1; i < Q.length; i += 3) { lo = Math.min(lo, Q[i]); hi = Math.max(hi, Q[i]); } return { v, lo, hi }; });
  const conusAt = conus ? levels.filter((l) => conus[1] >= l.lo - 0.004 && conus[1] <= l.hi + 0.004).map((l) => l.v).join('/') : '';
  const NPH = 7, rest = 0.04, per = (1 - rest) / NPH, ph = (i: number) => i * per;
  const needlePts = Array.from({ length: NEEDLE_DOTS_DRAWN }, (_, i) => { const u = i / (NEEDLE_DOTS_DRAWN - 1); return [skin[0] + (canal[0] - skin[0]) * u, skin[1] + (canal[1] - skin[1]) * u, skin[2] + (canal[2] - skin[2]) * u] as Vec3; });
  const out = add(skin, [0, -0.004, -0.02]);
  const stay = (p: Vec3, on: [number, number]): StreamLane => ({ points: [p, add(p, [0, 1e-5, 0])], times: [0, 1], pulses: [on], train: 1, trail: 0 });
  // the needle goes in during step 2 (each dot appears as the tip passes it) and stays to the end
  const inAt = (i: number) => ph(1) + per * 0.5 * (i / (NEEDLE_DOTS_DRAWN - 1));
  const drip = (t0: number, t1: number): [number, number][] => { const r: [number, number][] = []; for (let x = t0 + 0.003; x + per * 0.18 <= t1 - 0.003; x += per * 0.12) r.push([x, x + per * 0.18]); return r; };
  const dripLane = (runs: [number, number][]): StreamLane | null => { const pts = resample([canal, skin, out], STEP_DRAWN / 2); if (!runs.length) return null; const times = [0]; for (let k = 1; k < pts.length; k++) times.push(times[k - 1] + Math.max(1e-6, dist(pts[k], pts[k - 1]))); return { points: pts, times, pulses: runs, train: 3, trail: 0.004 }; };
  const tracks: Track[] = [
    { kind: 'stream', name: 'Spinal needle (drawn)', colors: [NEEDLE], radius: 0.0009, minPx: 4, brightness: 1.1, lanes: needlePts.map((p, i) => stay(p, [inAt(i), 1 - rest])) },
    ...([['Clear fluid', CLEAR, [...drip(ph(1) + per * 0.6, ph(3)), ...drip(ph(4), ph(5)), ...drip(ph(6), 1 - rest)]], ['Cloudy fluid (many white cells)', CLOUDY, drip(ph(3), ph(4))], ['Bloody fluid', BLOODY, drip(ph(5), ph(6))]] as [string, Vec3, [number, number][]][])
      .map(([name, c, runs]): Track => ({ kind: 'stream', name, colors: [c], radius: 0.0012, minPx: 6, brightness: 1.4, lanes: [dripLane(runs)].filter((x): x is StreamLane => !!x) })),
  ];
  if (conus) tracks.push({ kind: 'stream', name: 'End of the spinal cord (the conus), marked', colors: [CORD_END], radius: 0.0028, minPx: 10, brightness: 1.8, lanes: [stay(conus, [0.002, ph(2)])] });
  const lit = (ref: string, c: Vec3, on: (t: number) => number, a = 0.7) => { if (has(ref)) tracks.push({ kind: 'deform', part: ref, mode: 'colour', origin: middle(P(ref)), colors: Array.from({ length: N }, (_, k) => { const v = on(k / (N - 1)); return [c[0], c[1], c[2], a * v] as [number, number, number, number]; }), glow: 0.4 } as DeformTrack); };
  const first = (t: number) => smooth(t / 0.01) * (1 - smooth((t - ph(2)) / 0.01));
  lit('Cauda equina', [0.95, 0.85, 0.35], first, 0.6);
  lit('Vertebra L3', [0.6, 0.85, 1], first, 0.45); lit('Vertebra L4', [0.6, 0.85, 1], first, 0.45);
  const r = (a: readonly number[]) => `${a[0].toLocaleString('en-GB')}–${a[1].toLocaleString('en-GB')}`;
  tracks.push({ kind: 'readout', items: [
    { label: 'Normal: pressure', unit: 'cmH₂O', text: r(LP.PRESSURE_MMH2O.map((v) => v / 10)) },
    { label: 'Normal: white cells', unit: '/µL', text: r(LP.CELLS) },
    { label: 'Normal: glucose', unit: 'mg/dL', text: r(LP.GLUCOSE_MGDL) },
    { label: 'Glucose, CSF : blood', unit: '', text: `≈ ${LP.RATIO}` },
    { label: 'Normal: protein', unit: 'mg/dL', text: r(LP.PROTEIN_MGDL) },
    { label: 'Bacterial: neutrophils', unit: '/µL', text: r(LP.BACT_CELLS) },
    { label: 'Bacterial: protein', unit: 'mg/dL', text: `> ${LP.BACT_PROTEIN}` },
    { label: 'Bacterial: glucose', unit: '', text: 'low' },
    { label: 'Viral: lymphocytes', unit: '/µL', text: r(LP.VIRAL_CELLS) },
    { label: 'Viral: glucose', unit: '', text: 'normal' },
    { label: 'Bacterial, ~99 %, if ratio', unit: '', text: `< ${SPANOS.RATIO}` },
    { label: '… or protein', unit: 'g/L', text: `> ${SPANOS.PROTEIN_GL}` },
    { label: 'Guillain–Barré: protein', unit: 'mg/dL', text: `> ${LP.GBS_PROTEIN}` },
  ], note: `Normal values and the patterns: Merck Manual Professional, Lumbar Puncture (approximations; "exceptions are common"). The single findings that mark bacterial meningitis: Spanos et al. 1989 (422 patients). The glucose ratio of about ${RATIO_MEASURED}: also measured by Hwang et al. 2015. Where the cord ends is measured on this body; the needle, its depth and the drops are drawn.` });
  const view = box3([t3, t4, disc, skin, ...(conus ? [conus] : [])], 0.03);
  const close = box3([t3, t4, disc, skin, canal], 0.015);
  const side: Vec3 = [1, 0.15, -0.35];
  const motion: Motion = {
    kind: 'schematic', seconds: 1, shown: (NPH * LP_STEP_SHOWN_DRAWN) / (1 - rest), loop: true, uneven: true, span: 'A lumbar puncture, then what the fluid shows in health and in five conditions',
    scale: `Not a time course: each step is held ${LP_STEP_SHOWN_DRAWN} s. The procedure takes minutes; the drops are drawn.`,
    note: `Schematic. The vertebrae, the cauda equina and the end of the cord are the atlas's (the cord's lowest point is marked${conusAt ? `, here at the level of ${conusAt}` : ''}); the needle, its path between the spinous processes of L3 and L4 and the drops of fluid are drawn, and the colours of the fluid stand for what the tubes look like. The values are a clinical manual's approximations, cited in the readout.`,
    phases: [
      { at: 0, name: 'Where: below the end of the cord', text: `In adults the spinal cord ends at about the level of L1–L2${conusAt ? ` (in this body the atlas's cord ends at ${conusAt}, marked)` : ''}; below it the dural sac holds only the roots of the cauda equina, floating in cerebrospinal fluid. So the needle goes in between L3 and L4 or L4 and L5, where it can push the roots aside but cannot reach the cord. The L4 spinous process lies on the line between the iliac crests.`, frame: view, from: side, look: ['Cauda equina'] },
      { at: ph(1), name: 'Into the subarachnoid space', text: `With the patient lying on the side, curled up, the needle passes between the spinous processes, aimed up towards the navel, through the ligaments, the dura and the arachnoid: often with a felt "pop". The pressure is read on a manometer: about ${r(LP.PRESSURE_MMH2O)} mm H₂O (${LP.PRESSURE_MMH2O[0] / 10}–${LP.PRESSURE_MMH2O[1] / 10} cm H₂O; other references give 10–18 cm H₂O lying on the side, as the flow state does). Four tubes of ${r(LP.TUBE_ML)} mL are filled. About ${LP.HEADACHE_PCT} % of patients have a headache afterwards.`, frame: close, from: side },
      { at: ph(2), name: 'Normal fluid', text: `Clear and colourless, almost free of cells (${r(LP.CELLS)} lymphocytes per µL), glucose ${r(LP.GLUCOSE_MGDL)} mg/dL (about ${LP.RATIO} of the blood's, so it is always read against a blood glucose), protein ${r(LP.PROTEIN_MGDL)} mg/dL: far less than plasma, because the blood–CSF barrier keeps most proteins out. (Newer age-adjusted upper limits are higher: 95th centile ${HEGEN_P95_MGL[0] / 10}–${HEGEN_P95_MGL[1] / 10} mg/dL at 18–70 years, median ${HEGEN_MEDIAN_MGL[0] / 10}–${HEGEN_MEDIAN_MGL[1] / 10} mg/dL.)`, frame: close, from: side },
      { at: ph(3), name: 'Bacterial meningitis', text: `Cloudy (${LP.CLOUDY_CELLS} or more cells per µL turn it turbid), under raised pressure, with ${r(LP.BACT_CELLS)} white cells per µL, mostly neutrophils; glucose low (used up by the bacteria and the white cells) and protein high (over ${LP.BACT_PROTEIN} mg/dL, the barrier leaking). A glucose ratio below ${SPANOS.RATIO}, protein above ${SPANOS.PROTEIN_GL} g/L or more than ${SPANOS.CELLS.toLocaleString('en-GB')} white cells per µL each point to bacteria with about 99 % certainty, but none rules them out. Gram stain and culture name the organism.`, frame: close, from: side },
      { at: ph(4), name: 'Viral meningitis', text: `Clear or slightly hazy, pressure normal or a little raised, ${r(LP.VIRAL_CELLS)} white cells per µL but mostly lymphocytes, glucose normal, protein normal or a little raised. The normal glucose is the key difference from bacterial meningitis.`, frame: close, from: side },
      { at: ph(5), name: 'Blood: a bleed or a traumatic tap', text: 'Blood in the fluid. In a subarachnoid haemorrhage it is equally bloody in all four tubes, and after several hours the spun fluid is often yellow (xanthochromia, from broken-down red cells). If the needle itself nicked a vein (a traumatic tap), the blood clears from the first tube to the fourth.', frame: close, from: side },
      { at: ph(6), name: 'High protein, few cells: Guillain–Barré; bands: MS', text: `In Guillain–Barré syndrome the protein is high (over ${LP.GBS_PROTEIN} mg/dL) with few cells (usually under 10 per µL; the manual allows up to ${LP.GBS_CELLS[1]}, but more than 50 points to another disease): a high protein without many cells. In the first week the protein is still normal in a third to a half of patients. In multiple sclerosis the fluid may look normal but its immunoglobulin shows oligoclonal bands, antibodies made within the nervous system.`, frame: close, from: side },
    ],
    tracks,
  };
  return [{ key: 'tap', name: 'Lumbar puncture: reading the fluid', motion }];
}
const box3 = (pts: Vec3[], pad: number): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };

export const lumbar: BodyMotion = {
  key: 'lumbar', title: 'Lumbar puncture',
  study: [], organs: ['Lumbar puncture'],
  needs: ['Vertebra L3', 'Vertebra L4', 'Cauda equina'],
  build: buildTap,
};
