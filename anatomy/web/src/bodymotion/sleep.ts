/**
 * Sleep, on the atlas's own brainstem, thalamus and eyes (the organ "Sleep and the EEG"): two states.
 *
 *  - 01 the stages one after another, each with a few seconds of its EEG drawn: awake with the eyes open (beta), awake
 *    and relaxed with the eyes shut (alpha), N1 (theta), N2 (sleep spindles and a K-complex), N3 (delta), REM (a waking-
 *    like EEG, rapid eye movements, the body's muscles slack). The thalamus is lit in N2 (spindles are made between its
 *    reticular nucleus and the cortex), the pons in REM (REM sleep and its atonia are driven from the dorsal pons), and the
 *    eyes dart in REM.
 *  - 02 a night: a hypnogram of about five cycles of some 90 minutes, deep N3 in the first half, REM periods growing
 *    longer towards morning, with the same parts lit and the eyes darting in each REM period.
 *
 * What is the atlas's and what is drawn:
 *  - the brainstem, thalamus, hypothalamus, pineal gland and eyes are the atlas's; the eyes are turned whole at their
 *    middles (a rigid track, no shader slot);
 *  - every waveform is drawn: a sum of sine waves at a frequency inside the cited band, at drawn amplitudes (only the order
 *    of the amplitudes, low and fast awake to high and slow in N3, is from the source); the hypnogram is a drawn night
 *    built to the cited cycle length and to where N3 and REM fall; the eye movements and the muscle tone are drawn levels.
 * The guide is in the README ("Motion of the body: sleep").
 */
import type { Motion, MotionPhase, RigidTrack, Track, TraceTrack, Vec3 } from '../motionspec.ts';
import { sample } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { middle, pointsOf } from './paths.ts';

// ---------------------------------------------------------------- what is cited
/** The waves of each stage (OpenStax Psychology 2e, 4.3 Stages of Sleep, CC BY 4.0, cited for facts; https://openstax.org/books/psychology-2e/pages/4-3-stages-of-sleep, opened): awake, "beta waves ... have the highest frequency (13–30 Hz) and lowest amplitude"; relaxed, early stage 1, "alpha waves ... (8–12 Hz) and higher in amplitude than beta waves"; stage 1 "theta waves ... (4–7 Hz), and higher in amplitude"; stage 2: theta "interrupted by brief bursts of activity known as sleep spindles", and "K-complexes ... a very high amplitude pattern"; stage 3 "low frequency (less than 3 Hz), high amplitude delta waves"; REM: "rapid movements of the eyes", brain waves "very similar to those observed when a person is awake", "paralysis of muscle systems in the body with the exception of those that make circulation and respiration possible"; stage 1 brings "a marked decrease in both overall muscle tension and core body temperature" */
const BETA_HZ = [13, 30] as const, ALPHA_HZ = [8, 12] as const, THETA_HZ = [4, 7] as const, DELTA_BELOW_HZ = 3;
/** Sleep spindles: thalamocortical oscillations "(10-15 Hz)", regulated by the parvalbumin neurons of the thalamic reticular nucleus (Thankachan et al. 2019, Sci Rep 9:3607, abstract read through Europe PMC; https://doi.org/10.1038/s41598-019-40398-9) */
const SPINDLE_HZ = [10, 15] as const;
/** The K-complex: "a sharp, well-delineated, high-voltage, biphasic wave that lasts for more than 0.5 seconds", "the largest event in a healthy human EEG", in stage N2 with the spindles (Gandhi and Emmady, Physiology, K Complex, StatPearls 2023, abstract read through Europe PMC; PMID 32491401) */
const K_MIN_S = 0.5;
/** The cycles: "The body cycles through all stages approximately 4 to 6 times each night, averaging 90 minutes for each cycle" (Patel, Reddy, Shumway and Araujo, Physiology, Sleep Stages, StatPearls 2024, abstract read through Europe PMC; PMID 30252388). "The first half of the night is dominated by slow wave sleep (SWS), whereas rapid eye movement (REM) sleep prevails in the second half" (Wagner and Born 2008, Stress 11:28, abstract; https://doi.org/10.1080/10253890701408822) */
const CYCLES = [4, 6] as const, CYCLE_MIN = 90;
/** REM and its atonia: "REM-active glutamatergic neurons in the sublaterodorsal nucleus (SLD) of the dorsal pons are critical for generation of REM sleep atonia", through descending projections (Ramaligam, Chen, Saper and Lu 2013, Sleep Med 14:707, abstract; https://doi.org/10.1016/j.sleep.2013.03.017) */
const REM_SOURCE = 'Ramaligam et al. 2013';

// ---------------------------------------------------------------- drawn choices
/** The frequency drawn for each stage, Hz, each inside its cited band (REM drawn as mixed fast waves like waking), and the drawn amplitudes (relative: only their order is from the source). Drawn */
const F_DRAWN = { beta: 20, alpha: 10, theta: 5.5, spindle: 13, delta: 1.5, remFast: 18, remSlow: 6 };
const A_DRAWN = { beta: 0.12, alpha: 0.3, theta: 0.38, spindle: 0.3, k: 1.1, delta: 0.9, rem: 0.13 };
/** Seconds of EEG drawn for each stage, samples a second, the spindle's and the K-complex's place in the N2 sample (s). Drawn */
const EEG_S_DRAWN = 2, EEG_RATE_DRAWN = 120, SPINDLE_AT_DRAWN = [0.2, 1.0], K_AT_DRAWN = 1.05;
/** Each stage held on screen, seconds; the night shown in this many seconds. Drawn */
const STAGE_SHOWN_DRAWN = 6, NIGHT_SHOWN_DRAWN = 60;
/** The drawn night, minutes: [stage, length]. Built to about five cycles of about 90 minutes, N3 in the first cycles and REM lengthening later (the sources above); the minutes themselves are drawn, not measured */
const NIGHT_DRAWN: [Stage, number][] = [
  ['W', 10], ['N1', 5], ['N2', 15], ['N3', 40], ['N2', 10], ['REM', 10],
  ['N2', 20], ['N3', 35], ['N2', 20], ['REM', 20],
  ['N2', 30], ['N3', 15], ['N2', 25], ['REM', 25],
  ['N1', 5], ['N2', 50], ['REM', 40], ['W', 3],
  ['N2', 52], ['REM', 40], ['W', 10],
];
/** How far the eyes are turned in a rapid eye movement (radians), and how many movements a stage sample shows. Drawn */
const EYE_TURN_DRAWN = 0.22, REM_SACCADES_DRAWN = 5;
type Stage = 'W' | 'N1' | 'N2' | 'N3' | 'REM';
const LEVEL: Record<Stage, number> = { W: 4, REM: 3, N1: 2, N2: 1, N3: 0 };
const N = 240;

const THAL: Vec3 = [0.55, 0.75, 1], PONS: Vec3 = [0.75, 0.5, 1];
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
const box = (pts: Vec3[], pad: number): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };
/** a fixed, repeatable jitter (so the drawn waves are the same every time) */
const jitter = (k: number) => { const x = Math.sin(k * 12.9898) * 43758.5453; return x - Math.floor(x) - 0.5; };

/** a few seconds of drawn EEG for one stage, s in seconds from the start of its sample */
function eeg(stage: 'Wo' | 'Wc' | 'N1' | 'N2' | 'N3' | 'REM', s: number): number {
  const sin = (f: number, ph = 0) => Math.sin(2 * Math.PI * f * s + ph);
  const fast = 0.03 * jitter(Math.round(s * EEG_RATE_DRAWN) + 7);
  switch (stage) {
    case 'Wo': return A_DRAWN.beta * (0.6 * sin(F_DRAWN.beta) + 0.4 * sin(F_DRAWN.beta * 1.27, 1)) + fast;
    case 'Wc': return A_DRAWN.alpha * sin(F_DRAWN.alpha) * (0.75 + 0.25 * sin(0.4)) + fast;
    case 'N1': return A_DRAWN.theta * (0.7 * sin(F_DRAWN.theta) + 0.3 * sin(F_DRAWN.theta * 1.3, 2)) + fast;
    case 'N2': {
      const [a, b] = SPINDLE_AT_DRAWN, env = s > a && s < b ? Math.sin(Math.PI * (s - a) / (b - a)) ** 2 : 0;
      const u = s - K_AT_DRAWN, k = u > 0 && u < 0.9 ? -Math.sin(Math.PI * u / 0.45) * Math.exp(-u * 1.2) * (u < 0.45 ? 1 : 0.55) : 0;   // (a sharp negative swing, then a slower positive one: biphasic, over 0.9 s)
      return A_DRAWN.theta * 0.8 * sin(F_DRAWN.theta * 0.95) + A_DRAWN.spindle * env * sin(F_DRAWN.spindle) + A_DRAWN.k * k + fast;
    }
    case 'N3': return A_DRAWN.delta * (0.8 * sin(F_DRAWN.delta) + 0.2 * sin(F_DRAWN.delta * 0.6, 1)) + fast;
    case 'REM': return A_DRAWN.rem * (0.55 * sin(F_DRAWN.remFast) + 0.45 * sin(F_DRAWN.remSlow, 0.5)) + fast;
  }
}

function build(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 4000);
  const has = (ref: string) => P(ref).length >= 6;
  if (!['Thalamus', 'Pons'].every(has)) return null;
  const mid = (ref: string) => middle(P(ref));
  const eyes = (['r', 'l'] as const).filter((s) => has(`Sclera@${s}`));
  /** the eyes turned left and right by a curve (radians about "up"), whole, at their middles */
  const eyeTracks = (curve: number[]): RigidTrack[] => eyes.map((s) => ({ kind: 'rigid', parts: [`Eyeball.g@${s}`], pivot: mid(`Sclera@${s}`), turn: [0, 1, 0], curve }));
  const lit = (ref: string, c: Vec3, on: (t: number) => number, a = 0.75): Track[] => (has(ref) ? [{ kind: 'deform', part: ref, mode: 'colour', origin: mid(ref), colors: Array.from({ length: N }, (_, k) => [c[0], c[1], c[2], a * clamp(on(k / (N - 1)))] as [number, number, number, number]), glow: 0.6 }] : []);
  const all = box([mid('Thalamus'), mid('Pons'), ...(has('Pineal gland') ? [mid('Pineal gland')] : []), ...eyes.map((s) => mid(`Sclera@${s}`))], 0.03);
  const stem = box([mid('Thalamus'), mid('Pons'), ...(has('Medulla oblongata') ? [mid('Medulla oblongata')] : [])], 0.025);
  const side: Vec3 = [1, 0.25, 0.45];
  const states: BodyState[] = [];

  // ---------------------------------------------------------------- 01 the stages and their EEG
  {
    const ST = ['Wo', 'Wc', 'N1', 'N2', 'N3', 'REM'] as const, NS = ST.length, rest = 0.03, per = (1 - rest) / NS;
    const stageAt = (t: number) => Math.min(NS - 1, Math.floor(t / per)), sIn = (t: number) => (t - stageAt(t) * per) / per * EEG_S_DRAWN;
    const n = NS * EEG_S_DRAWN * EEG_RATE_DRAWN;
    const wave = Array.from({ length: n + 1 }, (_, k) => { const t = (k / n) * (1 - rest); return eeg(ST[stageAt(t)], sIn(t)); });
    // (the trace runs over the whole cycle: the quiet end holds the last value)
    const eegValues = sample((t) => (t >= 1 - rest ? 0 : wave[Math.round((t / (1 - rest)) * n)]), n + Math.round(n * rest / (1 - rest)));
    const remSacc = (t: number) => { const i = stageAt(t); if (ST[i] !== 'REM' && ST[i] !== 'Wo') return 0; const u = (t - i * per) / per, k = Math.floor(u * REM_SACCADES_DRAWN * (ST[i] === 'Wo' ? 0.6 : 1)); return ((k % 2) ? 1 : -1) * (ST[i] === 'Wo' ? 0.5 : 1); };
    const eogValues = sample((t) => (t >= 1 - rest ? 0 : 0.6 + 0.25 * remSacc(t)), 1200);
    const tone = [0.9, 0.8, 0.55, 0.45, 0.4, 0.05];                                         // (drawn: high awake, lower asleep, lowest in REM)
    const emgValues = sample((t) => (t >= 1 - rest ? 0.2 : 0.18 + 0.12 * tone[stageAt(t)] * (0.5 + jitter(Math.round(t * 1200)))), 1200);
    const eyeCurve = sample((t) => (t >= 1 - rest ? 0 : EYE_TURN_DRAWN * remSacc(t)), 600);
    const tracks: Track[] = [
      ...eyeTracks(eyeCurve),
      ...lit('Thalamus', THAL, (t) => (stageAt(t) === 3 && t < 1 - rest ? 1 : 0)),
      ...lit('Pons', PONS, (t) => (stageAt(t) === 5 && t < 1 - rest ? 1 : 0)),
      { kind: 'trace', title: 'EEG, a few seconds of each stage (drawn)', x: { label: `Seconds shown (${EEG_S_DRAWN} s of each stage)`, unit: 's', min: 0, max: +(NS * EEG_S_DRAWN / (1 - rest)).toFixed(1) }, y: { label: 'voltage, relative', unit: '', min: -1.2, max: 1.2 }, height: 110, drawn: true,
        series: [{ name: 'EEG', color: '#9fd3ff', values: eegValues }], times: ST.map((_, i) => ({ x: i * EEG_S_DRAWN, label: ['awake', 'eyes shut', 'N1', 'N2', 'N3', 'REM'][i] })) } as TraceTrack,
      { kind: 'trace', title: 'Eyes and chin muscle (drawn)', x: { label: 'Seconds shown', unit: 's', min: 0, max: +(NS * EEG_S_DRAWN / (1 - rest)).toFixed(1) }, y: { label: 'relative', unit: '', min: 0, max: 1 }, height: 70,
        series: [{ name: 'Eye movements (EOG)', color: '#ffd27a', values: eogValues }, { name: 'Muscle tone (EMG)', color: '#ff8a7a', values: emgValues }] } as TraceTrack,
      { kind: 'readout', items: [
        { label: 'Main rhythm drawn', unit: 'Hz', values: sample((t) => (t >= 1 - rest ? 0 : [F_DRAWN.beta, F_DRAWN.alpha, F_DRAWN.theta, F_DRAWN.theta, F_DRAWN.delta, F_DRAWN.remFast][stageAt(t)]), N), digits: 1 },
        { label: 'Beta', unit: 'Hz', text: `${BETA_HZ[0]}–${BETA_HZ[1]}` }, { label: 'Alpha', unit: 'Hz', text: `${ALPHA_HZ[0]}–${ALPHA_HZ[1]}` },
        { label: 'Theta', unit: 'Hz', text: `${THETA_HZ[0]}–${THETA_HZ[1]}` }, { label: 'Spindles', unit: 'Hz', text: `${SPINDLE_HZ[0]}–${SPINDLE_HZ[1]}` },
        { label: 'Delta', unit: 'Hz', text: `below ${DELTA_BELOW_HZ}` }, { label: 'K-complex lasts', unit: 's', text: `more than ${K_MIN_S}` },
      ], note: 'Bands: OpenStax Psychology 2e, 4.3 (beta, alpha, theta, delta), Thankachan et al. 2019 (spindles), Gandhi and Emmady (K-complex). Each wave is drawn at a frequency inside its band; the amplitudes are drawn, only their order (lowest awake, highest in N3) from the source.' },
    ];
    const phases: MotionPhase[] = [
      { at: 0, name: 'Awake, alert: beta waves', text: `Awake and attending, the EEG is fast and small: beta waves, ${BETA_HZ[0]}–${BETA_HZ[1]} Hz, the highest frequency and lowest amplitude, irregular because many cortical neurons fire out of step. Muscle tone is high and the eyes move.`, frame: all, from: side },
      { at: per, name: 'Relaxed, eyes shut: alpha waves', text: `Relaxed with the eyes closed, the EEG slows and grows into regular alpha waves, ${ALPHA_HZ[0]}–${ALPHA_HZ[1]} Hz, more synchronised than beta. This is still wakefulness, the doorway to sleep.`, frame: all, from: side },
      { at: 2 * per, name: 'N1: theta, drifting off', text: `Stage N1, light sleep: alpha gives way to slower, larger theta waves, ${THETA_HZ[0]}–${THETA_HZ[1]} Hz. Breathing and heart rate slow, muscle tension and body temperature fall. Woken now, people often say they were not asleep.`, frame: all, from: side },
      { at: 3 * per, name: 'N2: spindles and K-complexes', text: `Stage N2: theta waves broken by sleep spindles, brief bursts at ${SPINDLE_HZ[0]}–${SPINDLE_HZ[1]} Hz made by a loop between the thalamus (its reticular nucleus, lit) and the cortex, and by K-complexes, single large two-phase waves lasting more than ${K_MIN_S} s, the largest event of the healthy EEG, sometimes set off by a sound or a touch.`, frame: stem, from: side, look: ['Thalamus'] },
      { at: 4 * per, name: 'N3: delta, deep slow-wave sleep', text: `Stage N3, deep or slow-wave sleep: high, slow delta waves, below ${DELTA_BELOW_HZ} Hz, with large groups of neurons firing together. Heart rate and breathing are slowest and the sleeper is hardest to wake. Sleepwalking and night terrors arise from this stage, and are rarely remembered. (Sleep laboratories score N3 when waves of 0.5–2 Hz and at least 75 µV fill a fifth of a 30-second epoch.)`, frame: all, from: side },
      { at: 5 * per, name: 'REM: a waking brain in a slack body', text: `REM sleep: the EEG looks like waking (fast, small, mixed), the eyes dart under the lids, and dreams are vivid; but the body's muscles are slack, apart from the diaphragm and the eyes (paradoxical sleep). REM and its atonia are driven from the dorsal pons (lit), which inhibits the motor neurons of the cord through the medulla. Deprived of REM, people make it up later (REM rebound). If the atonia fails, sleepers act out their dreams (REM sleep behaviour disorder, often an early sign of Parkinson disease); in narcolepsy, with too little hypocretin (orexin) from the hypothalamus, pieces of REM break into waking: sudden sleep and loss of muscle tone (cataplexy).`, frame: all, from: side, look: ['Pons'] },
    ];
    const motion: Motion = {
      kind: 'schematic', seconds: NS * EEG_S_DRAWN / (1 - rest), shown: NS * STAGE_SHOWN_DRAWN / (1 - rest), loop: true, uneven: true, span: 'A few seconds of EEG from each stage, one after another',
      scale: `Each stage's ${EEG_S_DRAWN} s of EEG is drawn over ${STAGE_SHOWN_DRAWN} s; in a night the stages last minutes to an hour, and they do not follow in this simple order (see the night).`,
      note: `Schematic: the bands and what marks each stage are cited (OpenStax Psychology 2e 4.3; Thankachan et al. 2019; Gandhi and Emmady; ${REM_SOURCE}); every waveform, the eye and muscle traces and the eye movements are drawn. The thalamus and the pons are the atlas's, lit to show where spindles and REM come from (the reticular nucleus and the sublaterodorsal nucleus are not modelled on their own).`,
      phases, tracks,
    };
    states.push({ key: 'stages', name: 'Sleep stages and their EEG', motion });
  }

  // ---------------------------------------------------------------- 02 a night: the hypnogram
  {
    const total = NIGHT_DRAWN.reduce((a, [, m]) => a + m, 0);
    const starts: number[] = []; { let s = 0; for (const [, m] of NIGHT_DRAWN) { starts.push(s); s += m; } }
    const stageAtMin = (m: number): Stage => { for (let i = NIGHT_DRAWN.length - 1; i >= 0; i--) if (m >= starts[i]) return NIGHT_DRAWN[i][0]; return 'W'; };
    const minAt = (t: number) => t * total;
    const hyp = sample((t) => LEVEL[stageAtMin(minAt(t))], 960);
    const isRem = (t: number) => stageAtMin(minAt(t)) === 'REM';
    // the eyes dart in each REM period: a drawn train of movements, faster on screen than in life
    const eyeCurve = sample((t) => (isRem(t) ? EYE_TURN_DRAWN * (Math.floor(minAt(t) / 1.5) % 2 ? 1 : -1) : 0), 960);
    const remStarts = NIGHT_DRAWN.map(([s], i) => (s === 'REM' ? starts[i] : -1)).filter((m) => m >= 0);
    const n3First = starts[NIGHT_DRAWN.findIndex(([s]) => s === 'N3')];
    const tracks: Track[] = [
      ...eyeTracks(eyeCurve),
      ...lit('Thalamus', THAL, (t) => (stageAtMin(minAt(t)) === 'N2' ? 1 : 0), 0.6),
      ...lit('Pons', PONS, (t) => (isRem(t) ? 1 : 0)),
      { kind: 'trace', title: 'Hypnogram of a drawn night', x: { label: 'Hours asleep', unit: 'h', min: 0, max: +(total / 60).toFixed(1) }, y: { label: 'stage (N3 0, N2 1, N1 2, REM 3, awake 4)', unit: '', min: -0.3, max: 4.3 }, height: 110, drawn: true,
        series: [{ name: 'Stage', color: '#b9a6ff', values: hyp }], marks: [{ y: 3, label: 'REM' }, { y: 0, label: 'N3' }], times: remStarts.map((m, i) => ({ x: +(m / 60).toFixed(2), label: i === 0 ? 'REM' : '' })).filter((x) => x.label) } as TraceTrack,
      { kind: 'readout', items: [
        { label: 'Time asleep', unit: 'h', values: sample((t) => minAt(t) / 60, N), digits: 1 },
        { label: 'Stage', unit: '(N3 0 … awake 4)', values: sample((t) => LEVEL[stageAtMin(minAt(t))], N) },
        { label: 'Cycles a night', unit: '', text: `${CYCLES[0]}–${CYCLES[1]}` },
        { label: 'One cycle', unit: 'min', text: `about ${CYCLE_MIN}` },
      ], note: 'Cycles: Patel et al., Physiology, Sleep Stages (StatPearls); slow-wave sleep in the first half of the night, REM in the second: Wagner and Born 2008. The night itself is drawn to those rules, not a recording.' },
    ];
    const tOf = (m: number) => clamp(m / total, 0, 0.999);
    const phases: MotionPhase[] = [
      { at: 0, name: 'Falling asleep', text: 'Lights out: through relaxed wakefulness and a few minutes of N1 into N2. The suprachiasmatic nucleus, the daily clock, has been letting the pineal gland make melatonin since dusk.', frame: all, from: side },
      { at: tOf(n3First), name: 'First cycle: deep N3', text: `Within the first hour the sleeper sinks into N3, deep slow-wave sleep, and stays there longest early in the night: the first half of the night is dominated by slow-wave sleep.`, frame: all, from: side },
      { at: tOf(remStarts[0]), name: 'The first REM period, short', text: `After about ${CYCLE_MIN} minutes the cycle ends in a short REM period (the eyes dart, the pons lit, the body slack), then a new cycle begins. A night has about ${CYCLES[0]} to ${CYCLES[1]} such cycles, averaging ${CYCLE_MIN} minutes each.`, frame: stem, from: side, look: ['Pons'] },
      { at: tOf(CYCLE_MIN), name: 'Second and third cycles: less N3, longer REM', text: 'The next cycles repeat the pattern: down through N2 into N3, back up, and a REM period, but each with less N3 and a longer REM period than the one before.', frame: all, from: side },
      { at: tOf(starts[NIGHT_DRAWN.findIndex(([s], i) => s === 'N1' && i > 10)]), name: 'Later cycles: no N3, long REM', text: 'In the second half of the night the cycles hold little or no N3 and longer REM periods: REM sleep prevails in the second half of the night. Brief awakenings, mostly forgotten, are normal.', frame: all, from: side },
      { at: tOf(remStarts[remStarts.length - 1]), name: 'Morning: the longest REM period', text: 'The last REM periods are the longest, so a sleeper woken by an alarm is often woken from REM in the middle of a dream. Cutting a night short in the morning cuts mostly REM; after a late bedtime N3 still comes first, because deep sleep follows how long one has been awake, not the clock.', frame: all, from: side, look: ['Pons'] },
    ];
    const motion: Motion = {
      kind: 'schematic', seconds: total * 60, shown: NIGHT_SHOWN_DRAWN, loop: true, span: 'One night of about eight hours',
      scale: `About ${(total / 60).toFixed(0)} hours shown in ${NIGHT_SHOWN_DRAWN} s (about ${Math.round((total * 60) / NIGHT_SHOWN_DRAWN)} times faster than life); the eye movements are drawn as a slow back-and-forth.`,
      note: `Schematic: a drawn night built to the cited rules (about ${CYCLE_MIN}-minute cycles, ${CYCLES[0]}–${CYCLES[1]} a night; N3 early, REM late), not a recording. The thalamus is lit in N2, the pons in REM, and the eyes dart in each REM period, as in the stages state.`,
      phases, tracks,
    };
    states.push({ key: 'night', name: 'A night: the hypnogram', motion });
  }
  return states;
}

export const sleep: BodyMotion = {
  key: 'sleep', title: 'Sleep and the EEG',
  study: [], organs: ['Sleep and the EEG'],
  needs: ['Thalamus', 'Pons'],
  build,
};
