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
