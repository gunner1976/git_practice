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
 *  - 03 breathing in sleep: normal breathing, an obstructive apnoea (the throat closes while the chest keeps trying) and a
 *    central apnoea (the brainstem stops driving the breath, so the effort stops too), on drawn traces of airflow and
 *    effort; the soft palate and the oropharynx lit where the airway collapses, the medulla for the central kind.
 *
 * What is the atlas's and what is drawn:
 *  - the brainstem, thalamus, hypothalamus, pineal gland and eyes are the atlas's; the eyes are turned whole at their
 *    middles (a rigid track, no shader slot);
 *  - every waveform is drawn: a sum of sine waves at a frequency inside the cited band, at drawn amplitudes (only the order
 *    of the amplitudes, low and fast awake to high and slow in N3, is from the source); the hypnogram is a drawn night
 *    built to the cited cycle length and to where N3 and REM fall; the eye movements and the muscle tone are drawn levels.
 * The guide is in the README ("Motion of the body: sleep").
 */
import type { KeysTrack, Motion, MotionPhase, RigidTrack, Track, TraceTrack, Vec3 } from '../motionspec.ts';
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
/** Slow eye movements: their share of the time in each stage, "WASO: 61%, NREM sleep stage 1: 54%, REM sleep: 43%, NREM sleep stage 2: 21%, NREM sleep stage 3: 7%"; "SEMs are a phenomenon typical of the sleep onset period" (Pizza et al. 2011, Clin Neurophysiol 122:1556, 10 healthy women, abstract read through Europe PMC; https://doi.org/10.1016/j.clinph.2010.11.022) */
const SEM_N1_SHARE = 54;
/** The brainstem's cholinergic groups (pedunculopontine and laterodorsal tegmental, Ch5–6) project to the thalamus for arousal, and "Ch5,6 descending projections to dorsal pontine reticular formation contribute to M₂-dependent REM sleep" (Yeomans 2012, abstract; https://doi.org/10.1007/978-3-642-23274-9_11); they are drawn in the organ Neurotransmitter systems */
const ACH_REM_SOURCE = 'Yeomans 2012';
/** Sleep apnoea. Obstructive: "episodes of complete (apnea) or partial (hypopnea) collapse of the upper airway, leading to decreased oxygen desaturation or arousal from sleep", with "loud and disruptive snoring, witnessed apneas during sleep, and excessive daytime sleepiness" (Slowik, Sankari and Collen, Obstructive Sleep Apnea, StatPearls 2025, abstract read through Europe PMC; PMID 29083619). Central: "transient diminution or cessation of the respiratory rhythm generator located within the pontomedullary region of the brain"; "a cyclical phenomenon/pattern during sleep; periods of apnea or hypopnea alternating with hyperpnea"; with Cheyne–Stokes breathing in heart failure, and from opioids and brainstem stroke (Rana and Sankari, Central Sleep Apnea, StatPearls 2023, abstract; PMID 35201727). Definitions in adults: apnoea, "cessation of airflow lasting at least 10 seconds"; hypopnoea, a "30% or more reduction in airflow lasting ≥ 10 seconds" with a desaturation or an arousal; obstructive apnoea "accompanied by ongoing respiratory effort"; diagnosis at an apnoea–hypopnoea index of 5 or more an hour with symptoms or 15 without; mild 5–15, moderate 15–30, severe over 30; the airway collapses at the "nasopharynx, oropharynx, or both" as the muscles' tone falls in sleep; "7 times more common among people with obesity"; first-line treatment "a CPAP device or an oral appliance" (Owens, Obstructive Sleep Apnea, Merck Manual Professional, opened; https://www.merckmanuals.com/professional/pulmonary-disorders/sleep-apnea/obstructive-sleep-apnea) */
const APNOEA_S = 10, HYPOPNOEA_DROP = 30, AHI = { mild: 5, moderate: 15, severe: 30 }, OSA_OBESITY_X = 7;
const APNOEA_SOURCE = 'Slowik et al. and Rana and Sankari (StatPearls); Merck Manual Professional, Obstructive Sleep Apnea';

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
/** The slow rolling eye movements of N1: how often they swing (Hz, one swing each way in the stage's 2 s sample) and how far, as a share of a rapid eye movement. Drawn */
const SEM_HZ_DRAWN = 0.5, SEM_SIZE_DRAWN = 0.5;
/** The apnoea state, seconds of life: the length of each of its three stretches (normal, obstructive, central), a breath, the apnoea in each, and the playback. Drawn: each apnoea a little longer than the 10 s that defines one */
const AP_SPAN_S_DRAWN = 40, BREATH_S_DRAWN = 4, AP_LEN_S_DRAWN = 20, AP_START_S_DRAWN = 8, AP_SHOWN_S_DRAWN = 48;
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
    const remSacc = (t: number) => { const i = stageAt(t); if (ST[i] === 'N1') return SEM_SIZE_DRAWN * Math.sin(2 * Math.PI * SEM_HZ_DRAWN * sIn(t)); if (ST[i] !== 'REM' && ST[i] !== 'Wo') return 0; const u = (t - i * per) / per, k = Math.floor(u * REM_SACCADES_DRAWN * (ST[i] === 'Wo' ? 0.6 : 1)); return ((k % 2) ? 1 : -1) * (ST[i] === 'Wo' ? 0.5 : 1); };   // (N1: a slow swing; awake and REM: quick jumps)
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
      { at: 2 * per, name: 'N1: theta, drifting off', text: `Stage N1, light sleep: alpha gives way to slower, larger theta waves, ${THETA_HZ[0]}–${THETA_HZ[1]} Hz. The eyes roll slowly from side to side under the lids (slow eye movements: seen in about ${SEM_N1_SHARE} % of N1, a mark of falling asleep, unlike the quick jumps of waking and REM). Breathing and heart rate slow, muscle tension and body temperature fall. Woken now, people often say they were not asleep.`, frame: all, from: side },
      { at: 3 * per, name: 'N2: spindles and K-complexes', text: `Stage N2: theta waves broken by sleep spindles, brief bursts at ${SPINDLE_HZ[0]}–${SPINDLE_HZ[1]} Hz made by a loop between the thalamus (its reticular nucleus, lit) and the cortex, and by K-complexes, single large two-phase waves lasting more than ${K_MIN_S} s, the largest event of the healthy EEG, sometimes set off by a sound or a touch.`, frame: stem, from: side, look: ['Thalamus'] },
      { at: 4 * per, name: 'N3: delta, deep slow-wave sleep', text: `Stage N3, deep or slow-wave sleep: high, slow delta waves, below ${DELTA_BELOW_HZ} Hz, with large groups of neurons firing together. Heart rate and breathing are slowest and the sleeper is hardest to wake. Sleepwalking and night terrors arise from this stage, and are rarely remembered. (Sleep laboratories score N3 when waves of 0.5–2 Hz and at least 75 µV fill a fifth of a 30-second epoch.)`, frame: all, from: side },
      { at: 5 * per, name: 'REM: a waking brain in a slack body', text: `REM sleep: the EEG looks like waking (fast, small, mixed), the eyes dart under the lids, and dreams are vivid; but the body's muscles are slack, apart from the diaphragm and the eyes (paradoxical sleep). REM and its atonia are driven from the dorsal pons (lit), which inhibits the motor neurons of the cord through the medulla. Cholinergic neurons of the upper pons (the pedunculopontine and laterodorsal tegmental nuclei) fire in REM, while the locus coeruleus and the raphe fall silent: acetylcholine promotes REM. Deprived of REM, people make it up later (REM rebound). If the atonia fails, sleepers act out their dreams (REM sleep behaviour disorder, often an early sign of Parkinson disease); in narcolepsy, with too little hypocretin (orexin) from the hypothalamus, pieces of REM break into waking: sudden sleep and loss of muscle tone (cataplexy).`, frame: all, from: side, look: ['Pons'] },
    ];
    const motion: Motion = {
      kind: 'schematic', seconds: NS * EEG_S_DRAWN / (1 - rest), shown: NS * STAGE_SHOWN_DRAWN / (1 - rest), loop: true, uneven: true, span: 'A few seconds of EEG from each stage, one after another',
      scale: `Each stage's ${EEG_S_DRAWN} s of EEG is drawn over ${STAGE_SHOWN_DRAWN} s; in a night the stages last minutes to an hour, and they do not follow in this simple order (see the night).`,
      note: `Schematic: the bands and what marks each stage are cited (OpenStax Psychology 2e 4.3; Thankachan et al. 2019; Gandhi and Emmady; ${REM_SOURCE}; slow eye movements in N1: Pizza et al. 2011; cholinergic REM-on neurons: ${ACH_REM_SOURCE}); every waveform, the eye and muscle traces and the eye movements are drawn. The thalamus and the pons are the atlas's, lit to show where spindles and REM come from (the reticular nucleus and the sublaterodorsal nucleus are not modelled on their own).`,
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

  // ---------------------------------------------------------------- 03 breathing in sleep: obstructive and central apnoea
  {
    const span = AP_SPAN_S_DRAWN, life = 3 * span, lifeAt = (t: number) => t * life;
    /** which stretch (0 normal, 1 obstructive, 2 central) and the seconds into it */
    const part = (x: number) => { const i = Math.min(2, Math.floor(x / span)); return { i, s: x - i * span }; };
    const inApnoea = (x: number) => { const { i, s } = part(x); return i > 0 && s >= AP_START_S_DRAWN && s < AP_START_S_DRAWN + AP_LEN_S_DRAWN; };
    const breath = (s: number) => Math.sin(2 * Math.PI * s / BREATH_S_DRAWN);
    /** drawn airflow and effort, relative (the breath's swing), and the oxygen saturation's fall, relative (0 to 1) */
    const flow = (x: number) => { const { i, s } = part(x); if (i === 0) return 0.5 * breath(s); if (inApnoea(x)) return 0.02 * jitter(Math.round(x * 20)); const after = s - AP_START_S_DRAWN - AP_LEN_S_DRAWN; return (after >= 0 && after < 3 * BREATH_S_DRAWN ? 0.85 : 0.5) * breath(s); };
    const effort = (x: number) => { const { i, s } = part(x); if (i === 0) return 0.45 * breath(s); if (i === 1) { if (inApnoea(x)) return (0.35 + 0.4 * (s - AP_START_S_DRAWN) / AP_LEN_S_DRAWN) * breath(s); const after = s - AP_START_S_DRAWN - AP_LEN_S_DRAWN; return (after >= 0 && after < 3 * BREATH_S_DRAWN ? 0.8 : 0.45) * breath(s); }
      if (inApnoea(x)) return 0; const before = AP_START_S_DRAWN - s, after = s - AP_START_S_DRAWN - AP_LEN_S_DRAWN;   // (central: the drive waxes and wanes around the pause)
      const w = before > 0 ? 0.2 + 0.6 * clamp(before / AP_START_S_DRAWN) : after >= 0 ? 0.2 + 0.6 * Math.sin(Math.PI * clamp(after / (span - AP_START_S_DRAWN - AP_LEN_S_DRAWN))) : 0.45; return w * breath(s); };
    const flowC = (x: number) => (part(x).i === 2 ? effort(x) * 1.05 : flow(x));
    const AF = sample((t) => flowC(lifeAt(t)), 1200), EF = sample((t) => effort(lifeAt(t)), 1200);
    const obstructed = (t: number) => (part(lifeAt(t)).i === 1 && inApnoea(lifeAt(t)) ? 1 : 0);
    const central = (t: number) => (part(lifeAt(t)).i === 2 && inApnoea(lifeAt(t)) ? 1 : 0);
    const upper = ['Soft palate', 'Uvula of palate', 'Oropharynx', 'Tongue'].filter(has);
    const med = has('Medulla oblongata') ? 'Medulla oblongata' : 'Pons';
    const tOf = (x: number) => clamp(x / life, 0, 0.999);
    const tracks: Track[] = [
      // the throat's parts recoloured whole by keys (no shader slot: the atlas's mouth parts are lit this way), red while the airway is shut
      ...upper.map((part): KeysTrack => { const a0 = tOf(span + AP_START_S_DRAWN), a1 = tOf(span + AP_START_S_DRAWN + AP_LEN_S_DRAWN), c: Vec3 = [1, 0.12, 0.08], k = part === 'Tongue' ? 0.45 : 0.85;
        return { kind: 'keys', part, glow: 0.9, keys: [{ at: 0, color: c, tint: 0 }, { at: a0, color: c, tint: 0 }, { at: a0 + 0.015, color: c, tint: k }, { at: a1, color: c, tint: k }, { at: a1 + 0.015, color: c, tint: 0 }] }; }),
      ...lit(med, [0.55, 0.7, 1], (t) => central(t)),
      { kind: 'trace', title: 'Breathing in sleep (drawn)', x: { label: 'Seconds of life', unit: 's', min: 0, max: life }, y: { label: 'relative', unit: '', min: -1, max: 1 }, height: 100, drawn: true,
        series: [{ name: 'Airflow at the nose and mouth', color: '#8fe3ff', values: AF }, { name: 'Effort of the chest and belly', color: '#ffb36b', values: EF }],
        times: [{ x: 0, label: 'normal' }, { x: span + AP_START_S_DRAWN, label: 'obstructive' }, { x: 2 * span + AP_START_S_DRAWN, label: 'central' }] } as TraceTrack,
      { kind: 'readout', items: [
        { label: 'Apnoea now', unit: '', values: sample((t) => (obstructed(t) ? 1 : central(t) ? 2 : 0), N), words: ['normal', 'obstructive', 'central'] },
        { label: 'Apnoea: no airflow for', unit: 's', text: `${APNOEA_S} or more` },
        { label: 'Hypopnoea (with a desaturation or an arousal): airflow down', unit: '%', text: `≥ ${APNOEA_S} s, a fall of ≥ ${HYPOPNOEA_DROP}` },
        { label: 'AHI, mild / moderate / severe', unit: '/h', text: `${AHI.mild}–${AHI.moderate} / ${AHI.moderate}–${AHI.severe} / over ${AHI.severe}` },
        { label: 'OSA with obesity', unit: '×', text: String(OSA_OBESITY_X) },
      ], note: `"Apnoea now": whether the traces show normal breathing, an obstructive or a central apnoea at this moment. Definitions, thresholds and causes: ${APNOEA_SOURCE}. The traces are drawn (a sine for each breath; the lengths of the pauses are drawn a little over the ${APNOEA_S} s that define an apnoea), not a recording; oxygen saturation is not drawn.` },
    ];
    const head = box([...upper.map(mid), mid(med), mid('Pons'), ...(has('Nasopharynx') ? [mid('Nasopharynx')] : [])], 0.025);
    const fromSide: Vec3 = [1, 0.1, 0.15];
    const phases: MotionPhase[] = [
      { at: 0, name: 'Normal breathing in sleep', text: 'Asleep, breathing goes on by itself: the rhythm generator in the brainstem (pons and medulla) drives the diaphragm and the chest, and air flows in and out with each effort. The muscles that hold the throat open lose some of their tone in sleep, most of all in REM.', frame: head, from: fromSide },
      { at: tOf(span + AP_START_S_DRAWN), name: 'Obstructive apnoea: the throat closes', text: `In obstructive sleep apnoea the floppy upper airway collapses (here the soft palate and oropharynx, lit red; it can close at the nasopharynx, the oropharynx or both): airflow stops while the chest and belly keep heaving, harder and harder, against the closed throat. A pause of ${APNOEA_S} s or more is an apnoea; a fall in airflow of ${HYPOPNOEA_DROP} % or more for ${APNOEA_S} s with a desaturation or an arousal is a hypopnoea. It is about ${OSA_OBESITY_X} times more common with obesity.`, frame: head, from: fromSide, look: upper.slice(0, 2) },
      { at: tOf(span + AP_START_S_DRAWN + AP_LEN_S_DRAWN), name: 'Arousal: a snort, then big breaths', text: 'Oxygen falls and carbon dioxide rises until the sleeper half-wakes (an arousal, usually not remembered): the throat muscles tighten, the airway opens with a loud snort, and a few big breaths follow. This can happen hundreds of times a night: loud snoring, witnessed pauses, unrefreshing sleep and daytime sleepiness, and in the long run high blood pressure and heart disease.', frame: head, from: fromSide },
      { at: tOf(2 * span), name: 'Central apnoea: the drive waxes and wanes', text: 'In central sleep apnoea the airway is open but the brainstem\'s drive to breathe fades and returns in cycles: breaths grow smaller, stop, then grow again (in heart failure this crescendo and decrescendo is Cheyne–Stokes breathing). Opioids and a brainstem stroke are other causes.', frame: head, from: fromSide, look: [med] },
      { at: tOf(2 * span + AP_START_S_DRAWN), name: 'Central apnoea: no effort, no flow', text: 'During the pause there is no effort at all: the chest and belly are still and no air moves (the medulla lit). That is how a sleep study tells the two apart: no airflow with effort is obstructive; no airflow without effort is central.', frame: head, from: fromSide, look: [med] },
      { at: tOf(2 * span + AP_START_S_DRAWN + AP_LEN_S_DRAWN), name: 'Measuring and treating', text: `A sleep study counts apnoeas and hypopnoeas per hour of sleep (the apnoea–hypopnoea index, AHI): ${AHI.mild} or more with symptoms, or ${AHI.moderate} or more without, makes the diagnosis; ${AHI.mild}–${AHI.moderate} is mild, ${AHI.moderate}–${AHI.severe} moderate, over ${AHI.severe} severe. Obstructive apnoea is treated first with CPAP (air under pressure that splints the throat open) or an oral appliance, and weight loss; central apnoea by treating its cause.`, frame: head, from: fromSide },
    ];
    const motion: Motion = {
      kind: 'schematic', seconds: life, shown: AP_SHOWN_S_DRAWN, loop: true, span: 'Normal breathing, an obstructive apnoea and a central apnoea, in sleep',
      scale: `${life} s of life shown in ${AP_SHOWN_S_DRAWN} s (about ${(life / AP_SHOWN_S_DRAWN).toFixed(1)} times faster than life).`,
      note: `Schematic: the definitions, thresholds and causes are cited (${APNOEA_SOURCE}); the airflow and effort traces are drawn, not recorded. The soft palate, oropharynx and tongue are the atlas's, lit while the airway is closed, but the collapse itself is not drawn (the airway keeps its scanned shape). The medulla is lit for the central apnoea's missing drive (the rhythm generator lies in the pons and medulla).`,
      phases, tracks,
    };
    states.push({ key: 'apnoea', name: 'Breathing in sleep: obstructive and central apnoea', motion });
  }
  return states;
}

export const sleep: BodyMotion = {
  key: 'sleep', title: 'Sleep and the EEG',
  study: [], organs: ['Sleep and the EEG'],
  needs: ['Thalamus', 'Pons'],
  build,
};
