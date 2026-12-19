/**
 * The audiogram, on the atlas's own right ear (the organ "Auditory pathway", state 03, built from hearing.ts): pure-tone
 * thresholds by air and by bone from 250 Hz to 8 kHz for five ears one after another: normal hearing, a conductive loss
 * (the air–bone gap), a sensorineural loss (air and bone down together), a noise-induced loss (the notch at 4 kHz) and
 * age-related loss (presbycusis, sloping down at the high pitches). The ear's parts are lit where each loss lies.
 *
 * What is cited and what is drawn: where hearing counts as normal, how bone conduction is tested, the 4 kHz notch and its
 * partial recovery at 8 kHz, and the high pitches going first with age are cited; every threshold of the five example ears
 * is drawn to those rules (none is a patient's audiogram).
 */
import type { DeformTrack, Motion, MotionPhase, Track, TraceTrack, Vec3 } from '../motionspec.ts';
import { sample } from '../motionspec.ts';
import type { BodyState } from './index.ts';
import { middle } from './paths.ts';

// ---------------------------------------------------------------- what is cited
/** Pure-tone audiometry (Hamiter, Hearing Loss, Merck Manual Professional, opened; https://www.merckmanuals.com/professional/ear,-nose,-and-throat-disorders/hearing-loss/hearing-loss): air conduction tested from 125 or 250 Hz to 8000 Hz through earphones, bone conduction up to 4 kHz through an oscillator on the mastoid or forehead; "hearing loss is considered present if the patient's threshold is > 20 dB HL", normal thresholds "0 dB +/− 10 dB"; with "conductive hearing loss over 25 dB" bone conduction is louder than air (the Rinne reverses). Noise: "Hearing loss typically occurs first at 4 kHz" and spreads to lower and higher pitches with more exposure; it "may be less severe at 8 kHz than at 4 kHz"; it develops with chronic exposure to noise "> 85 decibels". Age: "Higher frequencies are more affected than lower frequencies"; it becomes clinically significant when "it affects the critical 2- to 4-kHz range", at about 55 to 65 years */
const NORMAL_MAX_DB = 20, BONE_MAX_HZ = 4000, NOISE_HZ = 4000, NOISE_DB = 85, CONDUCTIVE_RINNE_DB = 25;
const MERCK_SOURCE = 'Merck Manual Professional, Hearing Loss';
/** An air–bone gap marks a conductive component; air and bone raised together without a gap, a sensorineural loss (Salmon et al., Audiogram Interpretation, StatPearls 2026, abstract read through Europe PMC; PMID 35201707). Presbycusis is "bilateral age-related hearing loss", noticeable around 60, chiefly from the hair cells, the stria vascularis and the spiral ganglion neurons, hardest on "high-frequency components of speech (voiceless consonants, such as p, k, f, s, and ch)" (Cheslock and De Jesus, Presbycusis, StatPearls 2023, abstract; PMID 32644646) */
const STATPEARLS_SOURCE = 'Salmon et al.; Cheslock and De Jesus (StatPearls)';
/** The Carhart notch of otosclerosis: with a fixed stapes, bone conduction is reduced "on average, 5 dB at 500 Hz, 10 dB at 1000 Hz, 15 dB at 2000 Hz, and 5 dB at 4,000 Hz", which Carhart put down to "mechanical factors associated with stapedial fixation" (Carhart 1971, as quoted by Emanuel, Carhart's notch, AudiologyOnline 2009, opened; https://www.audiologyonline.com/ask-the-experts/carhart-s-notch-new-research-184). It is not specific: a 2013 systematic review found insufficient evidence for its diagnostic value (Otolaryngol Head Neck Surg, DOI 10.1177/0194599813495661; title and conclusion read in search results, not opened). The dB per test pitch from 250 Hz to 4 kHz (none quoted at 250 Hz) */
const CARHART_DB = [0, 5, 10, 15, 5], CARHART_HZ = 2000;
const CARHART_SOURCE = 'Carhart 1971, quoted by Emanuel (AudiologyOnline)';

// ---------------------------------------------------------------- drawn choices
/** The test pitches, Hz, and each example ear's thresholds there, dB HL (air, then bone; bone is tested only to 4 kHz, so it has no 8 kHz value and its line stops at 4 kHz). The conductive ear is an otosclerosis (the stapes lit): its bone line is a normal ear's with the Carhart notch subtracted. Drawn to the cited rules, not a patient's */
const HZ = [250, 500, 1000, 2000, 4000, 8000];
const EARS_DRAWN: { key: string; air: number[]; bone: number[] }[] = [
  { key: 'normal', air: [5, 5, 0, 5, 10, 10], bone: [0, 5, 0, 5, 5] },
  { key: 'conductive', air: [45, 45, 40, 40, 40, 45], bone: [0, 5, 0, 5, 5].map((v, k) => v + CARHART_DB[k]) },
  { key: 'sensorineural', air: [40, 40, 45, 50, 55, 60], bone: [35, 40, 45, 50, 55] },
  { key: 'noise', air: [10, 10, 10, 20, 55, 30], bone: [5, 10, 10, 20, 50] },
  { key: 'age', air: [15, 15, 20, 35, 55, 70], bone: [10, 15, 20, 35, 55] },
];
/** Each ear held on screen, seconds. Drawn */
const STEP_SHOWN_DRAWN = 7;

type Rgba = [number, number, number, number];
const N = 600;
const OK: Vec3 = [0.3, 0.85, 1], HURT: Vec3 = [0.55, 0.5, 0.6], BLOCK: Vec3 = [1, 0.3, 0.25];
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const box = (pts: Vec3[], pad: number): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };

export function audiogramState(P: (ref: string) => Float32Array): BodyState | null {
  const has = (ref: string) => P(ref).length >= 6;
  if (!['Cochlea@r', 'Stapes@r', 'Tympanic membrane@r'].every(has)) return null;
  const mid = (ref: string) => middle(P(ref));
  const NPH = EARS_DRAWN.length, rest = 0.03, per = (1 - rest) / NPH, ph = (i: number) => i * per;
  const nf = HZ.length, span = nf - 1;                     // (each ear's panel is nf − 1 octave steps wide on the x axis)
  /** the plotted value at t: a panel per ear, the line drawn from 250 Hz to 8 kHz across its panel (thresholds drawn downwards: minus dB) */
  const along = (t: number, pick: (e: (typeof EARS_DRAWN)[number]) => number[]) => {
    const tt = Math.min(t, 1 - rest - 1e-9) / (1 - rest) * NPH, i = Math.min(NPH - 1, Math.floor(tt)), x = clamp(tt - i) * span;
    const v = pick(EARS_DRAWN[i]), k = Math.min(v.length - 2, Math.floor(x)), f = Math.min(1, x - k), a = v[k], b = v[k + 1];
    return -(a + (b - a) * f);
  };
  // (bone has no value above 4 kHz: the last octave of each ear's panel is a gap in its line, and the value there, held level, is never drawn)
  const air = sample((t) => along(t, (e) => e.air), N), bone = sample((t) => along(t, (e) => [...e.bone, e.bone[e.bone.length - 1]]), N);
  const ear = (t: number) => Math.min(NPH - 1, Math.floor(Math.min(t, 1 - rest - 1e-9) / per));
  const colour = (part: string, c: (i: number) => Rgba): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: mid(part), colors: Array.from({ length: 160 }, (_, k) => { const t = k / 159; return t >= 1 - rest ? [0, 0, 0, 0] : c(ear(t)); }), glow: 0.6 });
  const W = NPH * span / (1 - rest);
  const boneGaps = EARS_DRAWN.map((_, i): [number, number] => [(i * span + (span - 1)) / W, ((i + 1) * span) / W]);
  const tracks: Track[] = [
    colour('Cochlea@r', (i) => (i === 2 || i === 4 ? [HURT[0], HURT[1], HURT[2], 0.85] : i === 3 ? [1, 0.55, 0.3, 0.8] : [OK[0], OK[1], OK[2], 0.6])),
    colour('Stapes@r', (i) => (i === 1 ? [BLOCK[0], BLOCK[1], BLOCK[2], 0.9] : [0, 0, 0, 0])),
    { kind: 'trace', title: 'Audiogram, right ear (drawn examples)', x: { label: `Five ears, each 250 Hz to 8 kHz`, unit: '', min: 0, max: +W.toFixed(2) }, y: { label: 'threshold, dB HL drawn downwards (minus)', unit: 'dB', min: -90, max: 10 }, height: 120, drawn: true,
      series: [{ name: 'Air conduction', color: '#ff7a7a', values: air }, { name: 'Bone conduction (tested to 4 kHz)', color: '#9fd3ff', values: bone, gaps: boneGaps }],
      marks: [{ y: -NORMAL_MAX_DB, label: `${NORMAL_MAX_DB} dB HL` }],
      times: EARS_DRAWN.map((e, i) => ({ x: i * span, label: e.key })) } as TraceTrack,
    { kind: 'readout', items: [
      { label: 'Air threshold here', unit: 'dB HL', values: air.map((v) => -v), digits: 0 },
      { label: 'Normal', unit: 'dB HL', text: '0 ± 10' },
      { label: 'A loss above', unit: 'dB HL', text: String(NORMAL_MAX_DB) },
      { label: 'Bone tested to', unit: 'Hz', text: String(BONE_MAX_HZ) },
      { label: 'Noise notch', unit: 'Hz', text: String(NOISE_HZ) },
      { label: 'Carhart notch (bone)', unit: 'Hz', text: String(CARHART_HZ) },
      { label: 'Harmful noise', unit: 'dB', text: `> ${NOISE_DB}` },
    ], note: `The rules are cited (${MERCK_SOURCE}; ${STATPEARLS_SOURCE}; ${CARHART_SOURCE}); every threshold of the five example ears is drawn to them, not taken from a patient. Each panel runs ${HZ.join(", ")} Hz from left to right; thresholds are drawn downwards, as on a clinical audiogram (shown with a minus sign).` },
  ];
  const frame = box([mid('Cochlea@r'), mid('Stapes@r'), mid('Tympanic membrane@r')], 0.012);
  const from: Vec3 = [-0.6, 0.35, 0.8];
  const phases: MotionPhase[] = [
    { at: 0, name: 'Reading an audiogram: normal', text: `An audiogram plots the quietest tone heard at each pitch, from low (250 Hz, left) to high (8 kHz, right), in dB of hearing level: 0 is the average young ear, and lower on the chart means a louder tone was needed. Air conduction (red) is tested through earphones; bone conduction (blue), through a vibrator on the mastoid, skips the outer and middle ear and is tested only up to ${BONE_MAX_HZ} Hz. Normal thresholds lie near 0 (± 10); above ${NORMAL_MAX_DB} dB HL counts as a loss.`, frame, from },
    { at: ph(1), name: 'Conductive loss: the air–bone gap', text: `If the outer or middle ear fails (wax, fluid behind the eardrum, a fixed stapes, lit red), sound through the air is lost but the cochlea is fine: bone conduction stays near normal while air conduction falls. The space between them is the air–bone gap, the mark of a conductive loss (here about 20 to 45 dB; somewhere between about 13 and 40 dB of gap, often quoted as ${CONDUCTIVE_RINNE_DB} dB, bone is heard louder than air and the Rinne turns negative). This example is otosclerosis, the stapes fixed in the oval window: bone dips a little around ${CARHART_HZ} Hz (the Carhart notch, about ${CARHART_DB[3]} dB, drawn to Carhart's average). Carhart put it down to the mechanics of the fixed stapes, not to damage of the cochlea; it is not specific to otosclerosis.`, frame, from, look: ['Stapes@r'] },
    { at: ph(2), name: 'Sensorineural loss: both down together', text: 'If the cochlea or the cochlear nerve fails (the cochlea greyed), air and bone conduction are lost alike: both lines fall together with no gap between them. A loss in both, with a gap, is called mixed.', frame, from, look: ['Cochlea@r'] },
    { at: ph(3), name: 'Noise: the notch at 4 kHz', text: `Years of noise above about ${NOISE_DB} dB (or one blast) damage the outer hair cells, and the loss appears first around ${NOISE_HZ} Hz, a notch with better hearing again at 8 kHz; with more exposure it widens to the pitches on either side. Bone follows air: it is a sensorineural loss.`, frame, from, look: ['Cochlea@r'] },
    { at: ph(4), name: 'Age: presbycusis slopes down at the high pitches', text: 'With age, hair cells, the stria vascularis and spiral ganglion neurons are lost, first at the base of the cochlea where the high pitches are heard: the audiogram slopes down to the right, in both ears alike. It matters once it reaches 2 to 4 kHz, often at 55 to 65 years: voiceless consonants (s, f, k, p) fade and speech is heard but not understood, worst in noise. Bone follows air: sensorineural.', frame, from, look: ['Cochlea@r'] },
  ];
  const motion: Motion = {
    kind: 'schematic', seconds: 1, shown: (NPH * STEP_SHOWN_DRAWN) / (1 - rest), loop: true, uneven: true, span: 'Five example audiograms, one after another',
    scale: `Not a time course: each ear is held ${STEP_SHOWN_DRAWN} s while its audiogram is drawn from low pitch to high. A real test takes several minutes per ear.`,
    note: `Schematic. Every threshold is a drawn example built to the cited rules (${MERCK_SOURCE}; ${STATPEARLS_SOURCE}), not a recording; the cochlea and stapes are the atlas's, lit where each loss lies (the whole cochlea is lit: where along it each pitch is heard is in the ear's state Pitch). Bone conduction is drawn only to 4 kHz, as it is tested: its line stops there, and each ear's last octave has air alone. The conductive ear's bone dip at 2 kHz (the Carhart notch of otosclerosis) is drawn to Carhart's average (${CARHART_SOURCE}).`,
    phases, tracks,
  };
  return { key: 'audiogram', name: 'The audiogram: kinds of hearing loss', motion };
}
