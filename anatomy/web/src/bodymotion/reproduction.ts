/**
 * Reproduction, on the whole body (the Reproductive view). What it shows depends on the body on screen:
 *  - the female body: the ovarian and uterine (menstrual) cycle over 28 days, driven by the hypothalamus and the anterior
 *    pituitary (GnRH, FSH, LH) and answered by the ovary (oestradiol, then progesterone from the corpus luteum), with the
 *    switch to positive feedback that makes the LH surge, ovulation, the egg carried down the uterine tube, the lining of the
 *    uterus built, readied and shed; and, as a second state, what changes if the egg is fertilised (the conceptus carried to
 *    the uterus, implantation, hCG rescuing the corpus luteum);
 *  - the male body: the hypothalamic–pituitary–testis axis over one LH pulse (GnRH, LH to the Leydig cells and
 *    testosterone, FSH to the Sertoli cells and inhibin, negative feedback), and the making and path of sperm (about 64
 *    days in the seminiferous tubules from spermatogonium to sperm, then about 12 in the epididymis, so about 76 to the
 *    ejaculate, worked out; then the ductus deferens, ejaculatory duct and urethra, with what the glands add).
 *
 * What is the atlas's and what is drawn:
 *  - the uterine tube, the ductus deferens, the ejaculatory ducts and the urethra are followed along the centre lines of
 *    the atlas's own meshes (paths.ts); the ovaries, fimbriae, uterus, testes, epididymides, glands, hypothalamus and
 *    anterior pituitary are the atlas's own meshes, lit by colour;
 *  - drawn: the line a hormone takes in the blood (straight, bowed, from gland to target: in life it goes by the veins, the
 *    heart and the arteries, and reaches every tissue); the number of dots, which stands for the level of a hormone, not
 *    for molecules; the shapes of the hormone curves (textbook shapes, each scaled to its own peak, placed on cited days);
 *    the path within the epididymis (a coiled duct about 6 m long, drawn as a line down the organ).
 *  - Every day and hour is cited in a constant comment; anything chosen is named _DRAWN. Every state is 'schematic'.
 * The guide is in the README ("Motion of the body: reproduction").
 */
import { through, type Curve, type DeformTrack, type MotionPhase, type Readout, type StreamLane, type Track, type TraceTrack, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { dist, farthest, middle, nearest, pointsOf, resample, route, STEP_DRAWN, type Step } from './paths.ts';

// ---------------------------------------------------------------- the female cycle: days (OpenStax and the studies cited)
/** the cycle, its usual range, the days of bleeding and the day of ovulation. quoted: "the average length of a menstrual cycle is 28 days"; "typically from 21 to 32 days"; the menses phase "averages approximately five days", "can last from 2 to 7 days"; "In a typical 28-day menstrual cycle, ovulation occurs on day 14" (OpenStax A&P 2e, 27.2) */
const CYCLE_DAYS = 28, CYCLE_RANGE = [21, 32] as const, MENSES_DAYS = 5, MENSES_RANGE = [2, 7] as const, OVULATION_DAY = 14;
/** how long the corpus luteum lasts without a pregnancy, days. quoted: "If no pregnancy occurs within approximately 10 to 12 days, the corpus luteum will degrade into the corpus albicans" (OpenStax A&P 2e, 27.2) */
const LUTEUM_DAYS = [10, 12] as const;
/** the endometrial glands' secretion after ovulation, days. quoted: "Over the next 10 to 12 days, the endometrial glands secrete a fluid rich in glycogen" (OpenStax A&P 2e, 27.2) */
const SECRETORY_DAYS = [10, 12] as const;
/** from the peak of LH in the blood to ovulation, hours. measured: median 16.5 h (95% confidence limits of the median 9.5 to 23.0; 8 to 40 h in single women) from the peak, 32.0 h from the first rise, in 107 women (World Health Organization task force 1980, Am J Obstet Gynecol 138:383; https://europepmc.org/article/MED/6775535) */
const LH_PEAK_TO_OVULATION_H = 16.5, LH_RISE_TO_OVULATION_H = 32;
/** where an unfertilised egg is, hours after ovulation. measured: "a period of retention in the ampulla, which lasts approximately 72 hours, followed by rapid transit through the isthmus and appearance of the ovum in the endometrial cavity around 80 hours after ovulation" (23 women, eggs located at operation 24 to 144 h after the LH peak; Croxatto et al. 1978, Am J Obstet Gynecol 132:629, abstract; https://pubmed.ncbi.nlm.nih.gov/717467/) */
const AMPULLA_H = 72, UTERUS_H = 80;
/** how long an egg lives, and how long sperm live, in the tube. quoted: "an oocyte can survive independently for only approximately 24 hours following ovulation"; sperm "can survive in the uterine tubes for another 3–5 days"; sperm reach the tube in a journey that "usually takes from 30 minutes to 2 hours"; "an unfertilized oocyte cannot survive the 72-hour journey to the uterus" (OpenStax A&P 2e, 28.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/28-1-fertilization) */
const OOCYTE_LIFE_H = 24, SPERM_LIFE_D = [3, 5] as const, SPERM_TRIP_H = [0.5, 2] as const;
/** the conceptus on its way. quoted: "Approximately 3 days after fertilization, a 16-cell conceptus reaches the uterus"; "Once inside the uterus, the conceptus floats freely for several more days"; "The blastocyst typically implants in the fundus of the uterus or on the posterior wall"; "Just a few days after implantation, the trophoblast has secreted enough hCG for an at-home urine pregnancy test to give a positive result" (OpenStax A&P 2e, 28.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/28-2-embryonic-development) */
const MORULA_IN_UTERUS_D = 3;
/** hCG first in the urine, days after ovulation (the authors used it to date implantation). measured: 6 to 12 days; "118 women (84 percent) had implantation on day 8, 9, or 10" (141 pregnancies that lasted at least six weeks; Wilcox, Baird and Weinberg 1999, N Engl J Med 340:1796, abstract; https://pubmed.ncbi.nlm.nih.gov/10362823/) */
const IMPLANT_D = [8, 10] as const, IMPLANT_RANGE_D = [6, 12] as const;
/** when the blastocyst attaches to the lining, days after fertilisation. reference: Carnegie stage 4, "the attaching blastocyst, which is probably 5-6 days old", "approximately 5-6 postovulatory days" (O'Rahilly and Müller, Developmental Stages in Human Embryos, Carnegie Institution 1987, stage 4; https://medicalmuseum.health.mil/assets/documents/collections/hdac/stage04.pdf); "At the end of the first week, the blastocyst comes in contact with the uterine wall and adheres to it" (OpenStax A&P 2e, 28.2); the embryo and endometrium scenes say 6 to 7 days. Drawn: 6, where those meet. The hCG it begins to make is first found in the urine 8 to 10 days after ovulation (Wilcox 1999, IMPLANT_D above), a day or more after attachment */
const ATTACH_AFTER_FERT_D_DRAWN = 6;
/** the ovary. measured: ovarian volume "rises from 0.7 mL ... at 2 years of age to a peak of 7.7 mL (95% CI 6.5-9.2 mL) at 20 years of age with a subsequent decline to about 2.8 mL ... at the menopause" (normative model from 59,994 measurements; Kelsey et al. 2013, PLoS One 8:e71465, abstract; https://pmc.ncbi.nlm.nih.gov/articles/PMC3760857/). The dominant ovary swells as its follicle grows, shrinks when the follicle ruptures and swells again with the corpus luteum (Jokubkiene et al. 2006, Hum Reprod 21:2661, abstract, 3D ultrasound in 14 women; no volumes in the abstract) */
const OVARY_ML = 7.7;
/** the ovary's length, mm. quoted: "Paired ovals, they are each about 2 to 3 cm in length, about the size of an almond" (OpenStax A&P 2e, 27.2). The upper value is kept for the long axis while the ovary is drawn larger, so that the growth goes into its width and thickness, as a follicle bulging from it does */
const OVARY_LONG_MM = 30;
/** the dominant follicle's diameter on the day the others die back, mm, and the corpus luteum's volume as a share of the follicle's at ovulation. Drawn: the follicle is drawn growing evenly from this size on day 7 to FOLLICLE_MM at ovulation (in life it grows about 1 to 2 mm a day: not sourced here) */
const FOLLICLE_START_MM_DRAWN = 10, START_DAY_DRAWN = 7, LUTEUM_SHARE_DRAWN = 0.6;
/** beats of the cilia of the uterine tube. measured: mean 5.3 ± 0.2 Hz; at the fimbriae 5.8 ± 0.3 Hz in the secretory phase, 4.9 ± 0.2 Hz in the proliferative (tubes of 26 women; Lyons et al. 2002, Hum Reprod 17:584, abstract; https://pubmed.ncbi.nlm.nih.gov/11870107/) */
const CILIA_HZ = 5.3;
/** the dominant follicle at ovulation, mm. measured: about 25 mm (NICHD Ovarian Nomenclature Workshop 2021; https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021; as cited in micro/follicle.ts) */
const FOLLICLE_MM = 25;
/** the functional layer of the endometrium, mm, late in the first half and late in the second (the two thicknesses of the endometrium scene, worked out there from ultrasound of the whole lining: GLOWM, The Endometrial Cycle; Baerwald and Pierson 2004, PMC2891966; see micro/endometrium.ts) */
const FUNCTIONAL_MM = [3, 5.5] as const;
/** how much of the functional layer is left at the end of bleeding (a share of its first thickness), and the day by which it is fully thick in the second half. Drawn, as in the endometrium scene */
const LEFT_DRAWN = 0.1, FULL_DAY_DRAWN = 22;

// ---------------------------------------------------------------- the male axis and sperm
/** LH pulses in men. measured: "LH interpulse intervals varied from 30 to 480 min (mean 119 +/- 32)"; "Mean FSH levels showed marked variation between individual subjects, with discrete pulses rarely observed"; "T secretion was found to lag behind LH secretion by approximately 40 min" (20 normal men, LH sampled every 10 min, testosterone every 20 min in 10 of them; Spratt et al. 1988, Am J Physiol 254:E658, abstract; https://pubmed.ncbi.nlm.nih.gov/3129947/) */
const LH_INTERVAL_MIN = 119, LH_INTERVAL_SD = 32, LH_INTERVAL_RANGE = [30, 480] as const, T_LAG_MIN = 40;
/** testosterone made a day, mg, and how much higher it is in the testis than in the blood. quoted: "Leydig cells produce approximately 6 to 7 mg of testosterone per day"; "testosterone concentrations that are 100 times higher in the testes than in the circulation" (OpenStax A&P 2e, 27.1) */
const T_MG_DAY = [6, 7] as const, T_TESTIS_FOLD = 100;
/** spermatogenesis, days. quoted: "One production cycle, from spermatogonia through formed sperm, takes approximately 64 days. A new cycle starts approximately every 16 days"; "Approximately 100 to 300 million sperm are produced each day" (OpenStax A&P 2e, 27.1). measured: labelled sperm first in the ejaculate after "a mean +/- SD of 64 +/- 8 days (range 42 to 76)" (11 men drinking heavy water; Misell et al. 2006, J Urol 175:242, abstract; https://pubmed.ncbi.nlm.nih.gov/16406920/) */
const SPERMATOGENESIS_D = 64, SPERMATOGENESIS_SD = 8, SPERMATOGENESIS_RANGE = [42, 76] as const, NEW_CYCLE_D = 16, SPERM_PER_DAY_M = [100, 300] as const;
/** Misell's heavy water labels DNA as it is made, so the first labelled sperm are those whose last DNA synthesis (in the preleptotene spermatocyte, just before meiosis) took up the label: the measured 64 +/- 8 days run from that point to the ejaculate, not from the spermatogonium, and do not contradict OpenStax's 64 days for the whole making in the testis. The time in the testis is OpenStax's; spermatogonium to ejaculate is worked out below */
const LABEL_TO_EJACULATE_D = SPERMATOGENESIS_D;
/** the epididymis. quoted: "it would be approximately 6 m (20 feet) long if straightened. It takes an average of 12 days for sperm to move through the coils of the epididymis, with the shortest recorded transit time in humans being one day" (OpenStax A&P 2e, 27.1) */
const EPIDIDYMIS_M = 6, EPIDIDYMIS_D = 12, EPIDIDYMIS_MIN_D = 1;
const TESTIS_D = SPERMATOGENESIS_D, TO_EJACULATE_D = TESTIS_D + EPIDIDYMIS_D;
/** semen. quoted: the seminal vesicles "contribute approximately 60 percent of the semen volume"; "Sperm make up only 5 percent of the final volume of semen" (OpenStax A&P 2e, 27.1). The rest (35 %), mostly the prostate's, is worked out by subtraction: OpenStax gives no share for the prostate or the bulbourethral glands */
const SEMINAL_SHARE = 60, SPERM_SHARE = 5;
/** semen, lower reference limits (5th centiles of men whose partners conceived within 12 months). measured: volume 1.4 mL, 39 million sperm an ejaculate, 16 million a mL (WHO laboratory manual for the examination and processing of human semen, 6th ed., 2021, table 8.1, lower 5th centiles; Cooper et al. 2010 gave 1.5 mL and 15 million/mL) */
const SEMEN_ML = 1.4, SPERM_EJ_M = 39, SPERM_ML_M = 16;

// ---------------------------------------------------------------- drawing choices
/** how long a hormone's dots take from gland to target on screen, seconds. Drawn: in life a hormone reaches any tissue within about a minute (one circulation: 5 L of blood at 5 L a minute, OpenStax 18.1 and 19.4) */
const TRAVEL_SHOWN_DRAWN = 1.3;
/** dots a second on screen when a hormone is at its peak. Drawn: the number of dots stands for the level */
const DOTS_AT_PEAK_DRAWN = 1.6;
/** the ampullary–isthmic junction, as a share of the tube's length from the fimbriae. Drawn: the ampulla is the wide middle and outer part of the tube, the isthmus its narrow inner end (OpenStax 27.2 gives no lengths) */
const AIJ_SHARE_DRAWN = 0.62;
/** from ovulation to the egg in the fimbriae and into the ampulla, hours. Drawn: the sources give no time for pick-up */
const PICKUP_H_DRAWN = 0.5, INTO_AMPULLA_H_DRAWN = 2;
/** how long the female cycle plays, seconds a day; the fertilisation state's span (days of the cycle) and seconds a day. Drawn */
const SHOWN_PER_DAY_DRAWN = 2, FERT_FROM_DAY_DRAWN = 12, FERT_TO_DAY_DRAWN = 31, FERT_SHOWN_PER_DAY_DRAWN = 2;
/** in the fertilisation state: intercourse this many days before ovulation, and fertilisation this many hours after it. Drawn, inside the cited lives of sperm and egg */
const INTERCOURSE_BEFORE_D_DRAWN = 1, FERTILISE_AFTER_H_DRAWN = 6;
/** the male axis: one LH pulse interval shown in this many seconds; how long after GnRH the LH peak comes, and LH's fall, minutes. Drawn: the shape of a pulse */
const AXIS_SHOWN_DRAWN = 24, LH_PEAK_MIN_DRAWN = 12, LH_FALL_MIN_DRAWN = 45;
/** the sperm state: seconds on screen for spermatogenesis, the epididymis, emission, ejaculation and a rest. Drawn */
const SHOWN_SPERMATOGENESIS_DRAWN = 12, SHOWN_EPIDIDYMIS_DRAWN = 8, SHOWN_EMISSION_DRAWN = 9, SHOWN_EJACULATION_DRAWN = 6, SHOWN_REST_DRAWN = 3;
/** emission and ejaculation, seconds of life, for the time scale. Drawn: no source opened gives their duration */
const EMISSION_S_DRAWN = 5, EJACULATION_S_DRAWN = 5;
/** The first expulsive contractions of ejaculation come about 0.8 s apart (Masters and Johnson 1966, the figure textbooks
 *  repeat; not opened): the bulbospongiosus (and the ischiocavernosus, more faintly) is lit in a pulse at that interval of
 *  life, on the stage's time scale. Each pulse's share of the interval is drawn */
const EJ_CONTRACTION_S = 0.8, EJ_PULSE_SHARE_DRAWN = 0.45;

// ---------------------------------------------------------------- erection and ejaculation (a schematic state on the male body)
/** the mechanism, in words. quoted: "nitric oxide (NO) is released from nerve endings near blood vessels within the corpora
 *  cavernosa and spongiosum. Release of NO activates a signaling pathway that results in relaxation of the smooth muscles
 *  that surround the penile arteries, causing them to dilate"; "the increased pressure of the filled chambers compresses
 *  the thin-walled penile venules, preventing venous drainage of the penis"; "an enzyme called phosphodiesterase (PDE)
 *  degrades a key component of the NO signaling pathway called cGMP"; "PDE type 5 is the type of PDE found in the tissues
 *  of the penis"; "men with health problems—especially those with cardiac disease taking nitrates—should avoid Viagra"
 *  (OpenStax A&P 2e, 27.1). The spinal segments are those of the pelvic nerves in Fowler, Griffiths and de Groat 2008
 *  (parasympathetic S2–S4, sympathetic T11–L2, somatic S2–S4 through the pudendal nerves; as urinary.ts), and the same as
 *  the corpus cavernosum's description (description_overrides.json). The levels drawn are shapes, not measurements */
const PARASYMP = 'S2–S4', SYMP = 'T11–L2', SOMATIC = 'S2–S4';
/** how long the state plays, seconds, and its parts as shares of it. Drawn: no time is given; the order is the textbooks' */
const ERECTION_SHOWN_DRAWN = 30;
const ER_AT_DRAWN = { signal: 0.07, relax: 0.2, occlude: 0.36, pde5: 0.5, emission: 0.62, ejaculation: 0.72, detumescence: 0.84 };
/** colours of the signals and of the blood held. Drawn */
const ER_COL = { para: [0.35, 1, 0.55] as Vec3, symp: [1, 0.65, 0.2] as Vec3, soma: [0.55, 0.75, 1] as Vec3, held: [0.8, 0.08, 0.1] as Vec3, vein: [0.25, 0.35, 1] as Vec3 };

// ---------------------------------------------------------------- colours (linear RGB for the dots and glows; CSS for the graphs)
const COL = {
  gnrh: [0.35, 1, 0.8] as Vec3, fsh: [0.72, 0.5, 1] as Vec3, lh: [0.3, 0.62, 1] as Vec3, e2: [1, 0.45, 0.65] as Vec3, p4: [1, 0.82, 0.25] as Vec3,
  hcg: [0.55, 0.95, 0.4] as Vec3, t: [1, 0.55, 0.15] as Vec3, inhibin: [0.3, 0.9, 0.85] as Vec3, egg: [1, 1, 0.95] as Vec3, sperm: [0.85, 0.92, 1] as Vec3,
  seminal: [1, 0.9, 0.45] as Vec3, prostate: [0.95, 0.95, 0.9] as Vec3, blood: [0.75, 0.04, 0.06] as Vec3,
};
const CSS = { gnrh: '#5fffcc', fsh: '#b88cff', lh: '#5aa0ff', e2: '#ff7fa8', p4: '#ffd04a', hcg: '#8ee86a', t: '#ff9a3c', lining: '#e58a8a' };
const N = 256;

// ---------------------------------------------------------------- small helpers
const lerp = (a: Vec3, b: Vec3, u: number): Vec3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const fmt = (v: number, d = 0) => v.toFixed(d);
const read = (c: Curve, x: number) => { const f = Math.min(1, Math.max(0, x)) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(f)); return c[i] + (c[i + 1] - c[i]) * (f - i); };
/** the cumulative length along a line (its own units for the pulses' `times`) */
const along = (pts: Vec3[]) => { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.max(1e-6, dist(pts[i], pts[i - 1]))); return c; };
/** when the dots of a hormone leave its gland: as many as the running total of its level says (DOTS_AT_PEAK_DRAWN a second on screen at the peak) */
function launches(level: Curve, shown: number, travel: number): number[] {
  const perT = DOTS_AT_PEAK_DRAWN * shown, out: number[] = [], M = 1024;
  let acc = 0.5;
  for (let k = 0; k < M; k++) { const t = k / M; acc += (read(level, t) * perT) / M; if (acc >= 1) { acc -= 1; if (t < 1 - travel - 1e-3) out.push(t); } }
  return out;
}
/** a lane of pulses along a line, leaving at the given moments and each taking `travel` of the cycle */
const pulseLane = (pts: Vec3[], at: number[], travel: number, colors?: Vec3[]): StreamLane | null =>
  pts.length >= 2 && at.length ? { points: pts, times: along(pts), pulses: at.map((t0) => [t0, Math.min(1, t0 + travel)] as [number, number]), train: 3, trail: travel / 14, ...(colors ? { colors } : {}) } : null;
/** a lane that carries one thing along a line on a timetable: `when` is the moment (0 to 1) it is at each point */
function timedLane(pts: Vec3[], when: number[]): StreamLane | null {
  if (pts.length < 2) return null;
  const t0 = when[0], t1 = when[when.length - 1];
  if (!(t1 > t0)) return null;
  // times must rise: a point held is given the next moment
  const times = when.map((w) => w - t0);
  for (let i = 1; i < times.length; i++) times[i] = Math.max(times[i], times[i - 1]);
  if (!(times[times.length - 1] > 0)) return null;
  return { points: pts, times, pulses: [[t0, Math.min(1, t1)]], train: 1, trail: 0 };
}
/** a glow over a part: its colour and strength over the cycle */
const glow = (part: string, colors: [number, number, number, number][], strength = 0.5, within?: [Vec3, Vec3]): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: [0, 0, 0], colors, glow: strength, ...(within ? { within } : {}) });
const colourOver = (f: (t: number) => [number, number, number, number]) => Array.from({ length: N }, (_, k) => f(k / (N - 1)));
/** a box round some points */
const boxOf = (pts: Vec3[], pad = 0.04): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };
/** the volume enclosed by a structure's surfaces, cubic metres (the sum of signed tetrahedra from the origin); null in the check script, which has no surfaces */
function volumeOf(ctx: BodyCtx, ref: string): number | null {
  const S = ctx.surfaces?.(ref); if (!S?.length) return null;
  let v = 0;
  for (const { positions: p, index: ix } of S) for (let i = 0; i + 2 < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return Math.abs(v) > 1e-9 ? Math.abs(v) : null;
}
/** the phases in order, each a little after the one before */
function ordered(phases: MotionPhase[]): MotionPhase[] {
  const out = phases.map((p) => ({ ...p }));
  out[0].at = 0;
  for (let i = 1; i < out.length; i++) out[i].at = Math.min(0.99, Math.max(out[i].at, out[i - 1].at + 0.01));
  return out;
}

function build(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 6000);
  const has = (ref: string) => P(ref).length >= 6;
  const mid = (ref: string) => middle(P(ref));
  const lowest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] < Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const highest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] > Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const line = (steps: Step[]): Vec3[] => { const r = route(P, steps); return r ? r.pts : []; };
  const drawn = (...q: Vec3[]): Vec3[] => resample(q, STEP_DRAWN);
  /** a drawn line through the blood, from a gland to a target: bowed forwards, so that it does not run inside the spine */
  const blood = (a: Vec3, b: Vec3): Vec3[] => { const m = lerp(a, b, 0.5); return resample([a, add(lerp(a, m, 0.5), [0, 0, 0.03]), add(m, [0, 0, 0.06]), add(lerp(m, b, 0.5), [0, 0, 0.03]), b], STEP_DRAWN * 3); };

  if (!has('Adenohypophysis') || !has('Hypothalamus')) return null;
  const pit = mid('Adenohypophysis');
  // the hypothalamus: its point nearest to just above the pituitary (the atlas's mesh reaches far down; its middle is not the place)
  const hyp = nearest(P('Hypothalamus'), add(pit, [0, 0.016, 0.004]));
  const gnrhLine = drawn(hyp, lerp(hyp, pit, 0.5), pit);
  /** only the part of the atlas's hypothalamus round that point is lit (its mesh reaches far below the brain). Drawn: 15 mm each way */
  const hypBox = boxOf([hyp], 0.015);

  return ctx.sex === 'f' ? female() : male();

  // ================================================================ the female body
  function female(): BodyState[] | null {
    const need = ['Ovary@r', 'Ovary@l', 'Uterine tube@r', 'Uterus'];
    if (!need.every(has)) return null;
    const ovR = mid('Ovary@r'), ovL = mid('Ovary@l'), uterus = mid('Uterus');
    const endo = has('Endometrium') ? mid('Endometrium') : uterus;
    const fimR = has('Fimbriae of uterine tube@r') ? mid('Fimbriae of uterine tube@r') : nearest(P('Uterine tube@r'), ovR);
    const follicle0 = nearest(P('Ovary@r'), fimR);           // the dominant follicle: on the face of the right ovary towards the fimbriae (drawn: either ovary may ovulate)
    const tube = line([{ at: fimR }, { tube: 'Uterine tube@r' }, { at: endo }]);
    if (tube.length < 3) return null;
    const tubeCum = along(tube), tubeLen = tubeCum[tubeCum.length - 1];
    const aij = tube[tubeCum.findIndex((c) => c >= tubeLen * AIJ_SHARE_DRAWN)] ?? tube[tube.length - 1];
    const pelvis = boxOf([ovR, ovL, uterus, fimR], 0.05), axisBox = boxOf([hyp, pit, ovR, ovL, uterus], 0.06), adnexa = boxOf([ovR, fimR, aij, endo], 0.035);
    const front: Vec3 = [0, 0.1, 1];
    const T = (day: number) => day / CYCLE_DAYS;              // the female cycle: t from the day (day 1 begins at 0)

    // ---- the ovaries at a young woman's size: the scanned ones are an older woman's, so both are enlarged to the measured
    // mean at 20 (keys, put back after), and the right one swells with its dominant follicle up to ovulation and with the
    // corpus luteum after (each as a sphere added to the ovary's own volume, an upper estimate: the follicle bulges out)
    const scanMl = (volumeOf(ctx, 'Ovary@r') ?? 0) * 1e6, luteolysisDay = OVULATION_DAY + LUTEUM_DAYS[0];
    const sphereMl = (dMm: number) => (Math.PI / 6) * (dMm / 10) ** 3;
    const follicleMl = (day: number) => {
      if (day < START_DAY_DRAWN) return 0;
      if (day <= OVULATION_DAY) return sphereMl(FOLLICLE_START_MM_DRAWN + ((FOLLICLE_MM - FOLLICLE_START_MM_DRAWN) * (day - START_DAY_DRAWN)) / (OVULATION_DAY - START_DAY_DRAWN));
      const cl = LUTEUM_SHARE_DRAWN * sphereMl(FOLLICLE_MM);
      if (day < OVULATION_DAY + 0.5) return sphereMl(FOLLICLE_MM) + (cl * 0.3 - sphereMl(FOLLICLE_MM)) * ((day - OVULATION_DAY) / 0.5);    // the follicle empties
      if (day < OVULATION_DAY + 3) return cl * (0.3 + (0.7 * (day - OVULATION_DAY - 0.5)) / 2.5);                                           // the corpus luteum forms
      return day < luteolysisDay ? cl : day < CYCLE_DAYS ? cl * Math.max(0.15, 1 - (day - luteolysisDay) / 3) : cl * 0.15;
    };
    /** keys that grow an ovary about its middle, over the days given (day for each t), the dominant one with its follicle:
     *  its longest extent (along the body's x, y or z, whichever is longest: an approximation of its long axis) is set to
     *  OVARY_LONG_MM, and the other two grow alike to give the volume */
    const ovaryKeys = (part: string, pivot: Vec3, dayAt: (t: number) => number, dominant: boolean, held = false): Track | null => {
      const ml0 = (volumeOf(ctx, part) ?? 0) * 1e6, Q = P(part);
      if (!(ml0 > 0.1) || Q.length < 9) return null;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < Q.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], Q[i + a]); hi[a] = Math.max(hi[a], Q[i + a]); }
      const ext = [0, 1, 2].map((a) => hi[a] - lo[a]), long = ext.indexOf(Math.max(...ext)), kLong = OVARY_LONG_MM / 1000 / ext[long];
      const keys = Array.from({ length: 113 }, (_, k) => {
        const t = k / 112, d = dayAt(t), ml = OVARY_ML + (dominant ? (held && d > OVULATION_DAY + 3 ? LUTEUM_SHARE_DRAWN * sphereMl(FOLLICLE_MM) : follicleMl(d)) : 0);
        const kShort = Math.sqrt(ml / ml0 / kLong), sc: Vec3 = [kShort, kShort, kShort]; sc[long] = kLong;
        return { at: t, scale: sc, ease: 'linear' as const };
      });
      return { kind: 'keys', part, pivot, keys };
    };
    const atOvulationMl = OVARY_ML + sphereMl(FOLLICLE_MM);
    // the egg leaves from the face of the right ovary as it is drawn at ovulation (grown about its middle)
    // (an even growth to the volume at ovulation, close enough for where the egg leaves: the long axis grows less, the others more)
    const kOv = scanMl > 0.1 ? Math.cbrt(atOvulationMl / scanMl) : 1, follicle: Vec3 = lerp(ovR, follicle0, kOv);

    // ---- the hormones over the cycle: textbook shapes, each scaled to its own peak; the days they turn on are cited above
    const lhPeak = OVULATION_DAY - LH_PEAK_TO_OVULATION_H / 24, lhRise = OVULATION_DAY - LH_RISE_TO_OVULATION_H / 24;
    const luteolysis = OVULATION_DAY + LUTEUM_DAYS[0];        // the corpus luteum begins to fail (10 to 12 days after ovulation)
    /** the shapes between the cited days are drawn (after the usual textbook figure, e.g. OpenStax Figure 27.15): FSH a little raised early, held down, a smaller surge with LH; LH low but for the surge; oestradiol rising to a peak shortly (hours) before the LH peak, falling, a second smaller rise in the luteal phase; progesterone low until ovulation and highest in the middle of the luteal phase */
    const cyc = (pts: [number, number][]) => through(pts.map(([d, v]) => [T(d), v] as [number, number]), N);
    const FSH = cyc([[0, 0.5], [3, 0.62], [7, 0.45], [11, 0.3], [lhRise, 0.38], [lhPeak, 0.75], [OVULATION_DAY + 1, 0.28], [21, 0.15], [luteolysis, 0.2], [27, 0.42], [28, 0.5]]);
    const LH = cyc([[0, 0.14], [8, 0.16], [lhRise, 0.25], [lhPeak, 1], [OVULATION_DAY + 0.6, 0.35], [OVULATION_DAY + 2, 0.15], [22, 0.11], [28, 0.14]]);
    const E2 = cyc([[0, 0.14], [6, 0.24], [10, 0.55], [lhPeak - 0.6, 1], [OVULATION_DAY + 0.8, 0.35], [17, 0.42], [21, 0.62], [luteolysis + 0.5, 0.42], [28, 0.14]]);
    const P4 = cyc([[0, 0.04], [lhRise, 0.05], [OVULATION_DAY + 0.5, 0.1], [17, 0.5], [21, 1], [luteolysis + 0.5, 0.6], [27.3, 0.06], [28, 0.04]]);
    /** GnRH: not measurable in a woman's portal blood; drawn to follow the gonadotropins */
    const GNRH = FSH.map((f, k) => Math.max(f, LH[k]) * 0.85 + 0.1);
    const lining = cyc([[0, FUNCTIONAL_MM[1]], [MENSES_DAYS, LEFT_DRAWN * FUNCTIONAL_MM[0]], [OVULATION_DAY, FUNCTIONAL_MM[0]], [FULL_DAY_DRAWN, FUNCTIONAL_MM[1]], [28, FUNCTIONAL_MM[1]]]);
    const shown = CYCLE_DAYS * SHOWN_PER_DAY_DRAWN;

    /** the hormone dots: GnRH to the pituitary; FSH and LH to both ovaries; oestradiol and progesterone back to the hypothalamus and pituitary (feedback) and to the uterus */
    const hormoneTracks = (levels: { gnrh: Curve; fsh: Curve; lh: Curve; e2: Curve; p4: Curve; hcg?: Curve }, sh: number, from: Vec3, extra: Track[] = []): Track[] => {
      const tr = TRAVEL_SHOWN_DRAWN / sh, tracks: Track[] = [];
      const stream = (name: string, col: Vec3, lanes: (StreamLane | null)[]) => { const l = lanes.filter((x): x is StreamLane => !!x); if (l.length) tracks.push({ kind: 'stream', name, colors: [col], radius: 0.0035, minPx: 6, lanes: l, brightness: 1.3 }); };
      const lt = (c: Curve) => launches(c, sh, tr);
      stream('GnRH (hypothalamus to pituitary)', COL.gnrh, [pulseLane(gnrhLine, lt(levels.gnrh), tr)]);
      stream('FSH (pituitary to ovaries)', COL.fsh, [pulseLane(blood(pit, ovR), lt(levels.fsh), tr), pulseLane(blood(pit, ovL), lt(levels.fsh.map((v) => v * 0.6)), tr)]);
      stream('LH (pituitary to ovaries)', COL.lh, [pulseLane(blood(pit, ovR), lt(levels.lh), tr), pulseLane(blood(pit, ovL), lt(levels.lh.map((v) => v * 0.6)), tr)]);
      stream('Oestradiol (ovary to brain and uterus)', COL.e2, [pulseLane(blood(from, pit), lt(levels.e2.map((v) => v * 0.6)), tr), pulseLane(blood(from, hyp), lt(levels.e2.map((v) => v * 0.5)), tr), pulseLane(drawn(from, endo), lt(levels.e2.map((v) => v * 0.6)), tr * 0.5)]);
      stream('Progesterone (ovary to brain and uterus)', COL.p4, [pulseLane(blood(from, pit), lt(levels.p4.map((v) => v * 0.6)), tr), pulseLane(blood(from, hyp), lt(levels.p4.map((v) => v * 0.5)), tr), pulseLane(drawn(from, endo), lt(levels.p4.map((v) => v * 0.6)), tr * 0.5)]);
      if (levels.hcg) stream('hCG (conceptus to corpus luteum)', COL.hcg, [pulseLane(drawn(endo, lerp(endo, ovR, 0.5), from), lt(levels.hcg), tr * 0.5)]);
      return [...tracks, ...extra];
    };
    /** the glows: hypothalamus by GnRH, pituitary by FSH and LH, the right ovary by oestradiol then progesterone, the left a cohort that dies back, the uterus by its phase */
    const glowTracks = (levels: { gnrh: Curve; fsh: Curve; lh: Curve; e2: Curve; p4: Curve }, x: (t: number) => number, menses: (t: number) => number, tubeOn: (t: number) => number): Track[] => {
      const mix = (a: Vec3, b: Vec3, u: number): Vec3 => lerp(a, b, Math.min(1, Math.max(0, u)));
      return [
        // the broad ligament and mesovarium hang in front of the ovary and tube like a sheet: hidden while this plays (put back after)
        ...['Broad ligament of uterus', 'Mesovarium'].filter(has).map((part): Track => ({ kind: 'keys', part, keys: [{ at: 0, show: false }] })),
        glow('Hypothalamus', colourOver((t) => [...COL.gnrh, 0.2 + 0.6 * read(levels.gnrh, t)]), 0.5, hypBox),
        glow('Adenohypophysis', colourOver((t) => { const f = read(levels.fsh, t), l = read(levels.lh, t); return [...mix(COL.fsh, COL.lh, l / (f + l + 1e-6)), 0.25 + 0.7 * Math.max(f, l)]; }), 0.7),
        glow('Ovary@r', colourOver((t) => { const e = read(levels.e2, t), p = read(levels.p4, t); return [...mix(COL.e2, COL.p4, p / (e + p + 1e-6)), 0.3 + 0.65 * Math.max(e, p)]; }), 0.8),
        glow('Ovary@l', colourOver((t) => { const d = x(t); return [...COL.e2, d < 3 ? 0.15 + 0.1 * d : d < 9 ? 0.45 - 0.05 * (d - 3) : 0.15]; }), 0.4),
        glow('Uterus', colourOver((t) => { const m = menses(t), d = x(t), sec = d > OVULATION_DAY ? Math.min(1, (d - OVULATION_DAY) / 4) : 0; return m > 0 ? [...COL.blood, 0.45 + 0.4 * m] : [...mix([1, 0.5, 0.58], [1, 0.72, 0.4], sec), 0.25 + 0.35 * (read(lining, T(Math.min(d, CYCLE_DAYS - 0.1))) / FUNCTIONAL_MM[1])]; }), 0.55),
        ...(has('Endometrium') ? [glow('Endometrium', colourOver((t) => (menses(t) > 0 ? [...COL.blood, 0.8] : [1, 0.6, 0.6, 0.5])), 0.4)] : []),
        glow('Uterine tube@r', colourOver((t) => [1, 0.85, 0.7, 0.45 * tubeOn(t)]), 0.4),
        ...(has('Fimbriae of uterine tube@r') ? [glow('Fimbriae of uterine tube@r', colourOver((t) => [1, 0.85, 0.7, 0.7 * tubeOn(t)]), 0.5)] : []),
      ];
    };

    // ================================================ 01 the cycle (no pregnancy)
    const states: BodyState[] = [];
    {
      const tOv = T(OVULATION_DAY), h = (hours: number) => T(OVULATION_DAY + hours / 24);
      // the egg: from the follicle to the fimbriae, into the ampulla, held there, through the isthmus into the uterus
      const aijK = tube.indexOf(aij);
      const ampullaIn = Math.min(4, Math.max(1, Math.floor(aijK / 6)));
      const eggPts: Vec3[] = [follicle, ...tube.slice(0, aijK + 1), ...tube.slice(aijK + 1)];
      const eggWhen = eggPts.map((_, i) => {
        if (i === 0) return tOv;
        const k = i - 1;                                    // index along the tube line
        if (k === 0) return h(PICKUP_H_DRAWN);
        if (k <= ampullaIn) return h(PICKUP_H_DRAWN + ((INTO_AMPULLA_H_DRAWN - PICKUP_H_DRAWN) * k) / ampullaIn);
        if (k <= aijK) return h(INTO_AMPULLA_H_DRAWN + ((AMPULLA_H - INTO_AMPULLA_H_DRAWN) * (tubeCum[k] - tubeCum[ampullaIn])) / Math.max(1e-6, tubeCum[aijK] - tubeCum[ampullaIn]));
        return h(AMPULLA_H + ((UTERUS_H - AMPULLA_H) * (tubeCum[k] - tubeCum[aijK])) / Math.max(1e-6, tubeLen - tubeCum[aijK]));
      });
      const egg = timedLane(eggPts, eggWhen);
      const eggTrack: Track[] = egg ? [{ kind: 'stream', name: 'The egg (oocyte), unfertilised', colors: [COL.egg], radius: 0.0045, minPx: 11, lanes: [{ ...egg, colors: [COL.egg, [0.7, 0.68, 0.62]] }], brightness: 1.5 }] : [];
      const levels = { gnrh: GNRH, fsh: FSH, lh: LH, e2: E2, p4: P4 };
      const day = (t: number) => t * CYCLE_DAYS;
      const menses = (t: number) => { const d = day(t); return d < MENSES_DAYS ? 1 - d / MENSES_DAYS * 0.6 : 0; };
      const tubeOn = (t: number) => { const d = day(t); return d >= OVULATION_DAY - 0.3 && d <= OVULATION_DAY + UTERUS_H / 24 ? 1 : 0; };
      const traces: TraceTrack[] = [
        { kind: 'trace', title: 'Hormones (textbook shapes)', x: { label: 'Day of the cycle', unit: 'days', min: 0, max: CYCLE_DAYS }, y: { label: 'level, each to its own peak', unit: '', min: 0, max: 1 },
          series: [{ name: 'FSH', color: CSS.fsh, values: FSH }, { name: 'LH', color: CSS.lh, values: LH }, { name: 'Oestradiol', color: CSS.e2, values: E2 }, { name: 'Progesterone', color: CSS.p4, values: P4 }],
          times: [{ x: MENSES_DAYS, label: 'bleeding ends' }, { x: OVULATION_DAY, label: 'ovulation' }, { x: luteolysis, label: 'luteolysis' }], drawn: true, height: 120 },
        { kind: 'trace', title: 'Lining of the uterus', x: { label: 'Day of the cycle', unit: 'days', min: 0, max: CYCLE_DAYS }, y: { label: 'functional layer', unit: 'mm', min: 0, max: 6 },
          series: [{ name: 'functional layer', color: CSS.lining, values: lining }], times: [{ x: OVULATION_DAY, label: 'ovulation' }], drawn: true, height: 72 },
      ];
      const items: Readout[] = [
        { label: 'Day of the cycle', unit: '', values: Array.from({ length: 113 }, (_, k) => Math.min(CYCLE_DAYS, Math.floor((k / 112) * CYCLE_DAYS) + 1)) },
        { label: 'Functional layer', unit: 'mm', values: lining, digits: 1 },
        { label: 'Cycle', unit: 'days', text: `${CYCLE_DAYS}` },
        { label: 'Bleeding', unit: 'days', text: `${MENSES_RANGE[0]}–${MENSES_RANGE[1]}` },
        { label: 'Ovulation lag', unit: 'h after LH peak', text: `${LH_PEAK_TO_OVULATION_H}` },
        { label: 'Follicle, ovulating', unit: 'mm', text: `${FOLLICLE_MM}` },
        ...(scanMl > 0.1 ? [{ label: 'Ovary (right) shown', unit: 'mL', values: Array.from({ length: 113 }, (_, k) => OVARY_ML + follicleMl((k / 112) * CYCLE_DAYS)), digits: 1 } as Readout,
          { label: 'Ovary as scanned', unit: 'mL', text: scanMl.toFixed(1) }, { label: 'Ovary at 20 (measured mean)', unit: 'mL', text: `${OVARY_ML}` }] : []),
        { label: 'Egg lives', unit: 'h', text: `${OOCYTE_LIFE_H}` },
        { label: 'Egg in ampulla', unit: 'h', text: `${AMPULLA_H}` },
        { label: 'Egg in uterus at', unit: 'h', text: `${UTERUS_H}` },
        { label: 'Tubal cilia', unit: 'Hz', text: `${CILIA_HZ}` },
        { label: 'Corpus luteum', unit: 'days', text: `${LUTEUM_DAYS[0]}–${LUTEUM_DAYS[1]}` },
      ];
      const phases: MotionPhase[] = [
        { at: 0, name: `Menses (days 1 to ${MENSES_DAYS})`, frame: pelvis, from: front, deeper: 'Endometrium',
          text: `Day 1 is the first day of bleeding. The last cycle's corpus luteum has failed, so progesterone and oestradiol are low: the spiral arteries of the lining constrict, the functional layer dies and is shed with blood; the basal layer stays. Freed from their negative feedback, GnRH, FSH and LH are already rising again (purple and blue dots) and a new group of follicles begins to grow.` },
        { at: T(MENSES_DAYS), name: 'Follicular phase: FSH grows follicles', frame: axisBox, from: front, deeper: 'Ovary@r',
          text: `FSH makes a group of tertiary follicles grow; LH drives their theca cells to make androgens, which the granulosa cells turn into oestradiol (pink dots). Oestradiol rebuilds the lining of the uterus (the proliferative phase). Moderate oestradiol feeds back negatively on the hypothalamus and pituitary, FSH falls, and every follicle but the largest, the dominant follicle, dies back (atresia).` },
        { at: T(10.5), name: 'High oestradiol: positive feedback', frame: axisBox, from: front,
          text: 'The dominant follicle makes so much oestradiol, for so long, that the feedback on the anterior pituitary switches from negative to positive: instead of holding LH and FSH down, high oestradiol makes the pituitary release more. This is the only point in the cycle where the feedback is positive.' },
        { at: T(lhRise), name: 'The LH surge', frame: axisBox, from: front,
          text: `A great burst of LH (with a smaller one of FSH) leaves the anterior pituitary. It makes the primary oocyte finish meiosis I and become a secondary oocyte, arrested in metaphase II, and starts enzymes that weaken the wall of the follicle. Ovulation follows about ${LH_PEAK_TO_OVULATION_H} hours after the LH peak (${LH_RISE_TO_OVULATION_H} h after it first rises).` },
        { at: tOv, name: `Ovulation (day ${OVULATION_DAY})`, frame: adnexa, from: front, deeper: 'Ovary@r',
          text: `The follicle bursts and the egg, in its cloud of cumulus cells, is swept into the uterine tube by the fimbriae (the ovary and tube are not joined: the egg crosses a small gap). Cilia beating towards the uterus (about ${CILIA_HZ} times a second) and contractions of the tube, strengthened by oestradiol, carry it into the ampulla, where it is held for about ${AMPULLA_H} hours. Unfertilised, it lives only about ${OOCYTE_LIFE_H} hours; what is left reaches the uterus about ${UTERUS_H} hours after ovulation and is lost.` },
        { at: T(OVULATION_DAY + 1.2), name: 'Luteal phase: progesterone', frame: axisBox, from: front, deeper: 'Ovary@r',
          text: `LH turns the emptied follicle into the corpus luteum, which makes progesterone (yellow dots) and some oestradiol. Progesterone makes the lining secretory: its glands coil and secrete a fluid rich in glycogen for ${SECRETORY_DAYS[0]} to ${SECRETORY_DAYS[1]} days, ready for an embryo. Progesterone and oestradiol together feed back negatively on the hypothalamus and pituitary, so GnRH, LH and FSH stay low and no new follicle is chosen.` },
        { at: T(luteolysis), name: 'No pregnancy: the corpus luteum fails', frame: pelvis, from: front, deeper: 'Endometrium',
          text: `With no embryo there is no hCG, and after ${LUTEUM_DAYS[0]} to ${LUTEUM_DAYS[1]} days the corpus luteum degenerates into the corpus albicans (luteolysis). Progesterone and oestradiol fall; the lining loses its support and will be shed on day 1 of the next cycle; and with the negative feedback lifted, FSH starts to rise again.` },
      ];
      states.push({ key: 'cycle', name: 'Menstrual cycle, 28 days', motion: {
        kind: 'schematic', seconds: CYCLE_DAYS * 86400, shown, loop: true, span: 'One menstrual cycle, with no pregnancy',
        scale: `${SHOWN_PER_DAY_DRAWN} s for each day. The dots of a hormone take ${TRAVEL_SHOWN_DRAWN} s to reach their target here; in life a hormone reaches any tissue in the blood within about a minute, so their travel is not to the time scale. A cycle of ${CYCLE_DAYS} days is the average; ${CYCLE_RANGE[0]} to ${CYCLE_RANGE[1]} is usual, and the first half varies more than the second.`,
        note: `Schematic. The days are cited (ovulation on day ${OVULATION_DAY}, the LH peak ${LH_PEAK_TO_OVULATION_H} h before it, the corpus luteum's ${LUTEUM_DAYS[0]}–${LUTEUM_DAYS[1]} days, the egg ${AMPULLA_H} h in the ampulla and in the uterus at ${UTERUS_H} h); the shapes of the hormone curves between them are the textbook's, drawn, each scaled to its own peak (their units and sizes differ by a thousandfold). The hypothalamus, pituitary, ovaries, tube and uterus are the atlas's; the egg follows the centre line of this body's right uterine tube; the hormones' lines through the blood are drawn straight from gland to target, and the number of dots stands for the level. The lining of the uterus is inside the uterus and cannot be seen here: the uterus is coloured by its phase. The scanned ovaries are an older woman's (${scanMl > 0.1 ? scanMl.toFixed(1) + ' mL' : 'small'}), so while this plays both are enlarged about their middles to the measured mean volume at 20 (${OVARY_ML} mL, Kelsey et al. 2013), their long axis to ${OVARY_LONG_MM} mm (OpenStax: 2 to 3 cm) and the other two alike, and the right one grows further with its dominant follicle, from ${FOLLICLE_START_MM_DRAWN} mm on day ${START_DAY_DRAWN} (drawn) to ${FOLLICLE_MM} mm at ovulation, when it is drawn at about ${atOvulationMl.toFixed(0)} mL (worked out: the ovary plus a sphere of ${FOLLICLE_MM} mm, an upper estimate, since part of the follicle takes the place of ovarian tissue); it shrinks when the follicle ruptures and swells again with the corpus luteum (drawn at ${Math.round(LUTEUM_SHARE_DRAWN * 100)} % of the follicle). Their shape is the scan's; they are put back to the scanned size afterwards. Either ovary may ovulate; the right is shown.`,
        phases: ordered(phases),
        tracks: [
          ...hormoneTracks(levels, shown, ovR, eggTrack),
          ...glowTracks(levels, day, menses, tubeOn),
          ...[ovaryKeys('Ovary@r', ovR, day, true), ovaryKeys('Ovary@l', ovL, () => 0, false)].filter((x): x is Track => !!x),
          ...traces,
          { kind: 'readout', items, note: `Steady values are typical: the cycle is ${CYCLE_DAYS} days on average (${CYCLE_RANGE[0]}–${CYCLE_RANGE[1]} usual), bleeding about ${MENSES_DAYS}; the egg's hours count from ovulation. The day and the thickness of the functional layer follow the cycle (thickness: the endometrium scene's two values on the textbook's days, the curve between drawn). Days and hours: OpenStax 27.2 and 28.1; LH peak to ovulation, WHO 1980; the egg in the tube, Croxatto 1978; cilia, Lyons 2002; follicle size, NICHD 2021.` },
        ],
      } });
    }

    // ================================================ 02 if the egg is fertilised
    {
      const d0 = FERT_FROM_DAY_DRAWN, d1 = FERT_TO_DAY_DRAWN, span = d1 - d0, shownF = span * FERT_SHOWN_PER_DAY_DRAWN;
      const Tf = (d: number) => (d - d0) / span, dayF = (t: number) => d0 + t * span;
      const tOv = Tf(OVULATION_DAY), hF = (hours: number) => Tf(OVULATION_DAY + hours / 24);
      // attachment (and the start of hCG) a drawn 6 days after fertilisation; hCG first in the urine 8 to 10 days after ovulation (Wilcox)
      const fertH = FERTILISE_AFTER_H_DRAWN, implantD = OVULATION_DAY + fertH / 24 + ATTACH_AFTER_FERT_D_DRAWN, urineD = OVULATION_DAY + (IMPLANT_D[0] + IMPLANT_D[1]) / 2;
      // hormones over these days: the cycle's until ovulation; then progesterone and oestradiol held up by hCG (drawn shapes)
      const fromCycle = (c: Curve) => (d: number) => read(c, (d % CYCLE_DAYS) / CYCLE_DAYS);
      const rescue = (d: number) => Math.min(1, Math.max(0, (d - implantD) / 3));
      const levelOf = (f: (d: number) => number) => Array.from({ length: N }, (_, k) => f(dayF(k / (N - 1))));
      const p4f = levelOf((d) => (d <= 21 ? fromCycle(P4)(d) : Math.max(d < CYCLE_DAYS ? fromCycle(P4)(d) : 0, 0.9 + 0.1 * rescue(d))));
      const e2f = levelOf((d) => (d <= 21 ? fromCycle(E2)(d) : Math.max(d < CYCLE_DAYS ? fromCycle(E2)(d) : 0, 0.62 + 0.2 * rescue(d))));
      const lhf = levelOf((d) => (d > 21 ? Math.min(0.12, fromCycle(LH)(d)) : fromCycle(LH)(d))), fshf = levelOf((d) => (d > 21 ? Math.min(0.15, fromCycle(FSH)(d)) : fromCycle(FSH)(d)));
      /** hCG: none before attachment; a rising curve after it (it reaches the urine about two days later, Wilcox's day 9). Drawn shape */
      const hcg = levelOf((d) => (d < implantD ? 0 : Math.min(1, ((d - implantD) / (d1 - implantD)) ** 1.6)));
      const gn = fshf.map((f, k) => Math.max(f, lhf[k]) * 0.85 + 0.1);
      const levels = { gnrh: gn, fsh: fshf, lh: lhf, e2: e2f, p4: p4f, hcg };
      // sperm: up the vagina, cervix and uterus into the right tube, to the ampulla
      const vagTop = has('Vagina') ? highest(P('Vagina')) : lowest(P('Uterus'));
      const vagLow = has('Vagina') ? lowest(P('Vagina')) : vagTop;
      const ampulla = tube[Math.max(1, Math.round(tube.indexOf(aij) * 0.45))];
      const spermLine = [...drawn(vagLow, vagTop, has('Cervix of uterus') ? mid('Cervix of uterus') : vagTop, endo), ...tube.slice(tube.indexOf(ampulla)).reverse().slice(1)];
      const tSex = Tf(OVULATION_DAY - INTERCOURSE_BEFORE_D_DRAWN);
      const spermLanes: StreamLane[] = [];
      for (let k = 0; k < 9; k++) { const s = tSex + k * 0.0025, e = s + (SPERM_TRIP_H[0] + (SPERM_TRIP_H[1] - SPERM_TRIP_H[0]) * k / 8) / 24 / span; spermLanes.push({ points: spermLine, times: along(spermLine), pulses: [[s, Math.min(0.99, Math.max(e, s + 0.02))]], train: 2, trail: 0.002 }); }
      // the egg, then the conceptus: to the ampulla; fertilised there; down to the uterus by day 3 after fertilisation; free; implants at the back of the fundus
      const ampK = tube.indexOf(ampulla);
      const fundus = (() => { const E = P(has('Endometrium') ? 'Endometrium' : 'Uterus'); let k = 0; for (let i = 3; i < E.length; i += 3) if (E[i + 1] - 0.5 * E[i + 2] > E[k + 1] - 0.5 * E[k + 2]) k = i; return [E[k], E[k + 1], E[k + 2]] as Vec3; })();
      const conPts: Vec3[] = [follicle, ...tube.slice(0, ampK + 1), ...tube.slice(ampK + 1), lerp(endo, fundus, 0.5), fundus];
      const inUterus = (MORULA_IN_UTERUS_D * 24 + fertH);
      const conWhen = conPts.map((_, i) => {
        if (i === 0) return tOv;
        const k = i - 1;
        if (k === 0) return hF(PICKUP_H_DRAWN);
        if (k <= ampK) return hF(PICKUP_H_DRAWN + ((fertH - PICKUP_H_DRAWN) * k) / Math.max(1, ampK));
        if (k < tube.length) return hF(fertH + ((inUterus - fertH) * (tubeCum[k] - tubeCum[ampK])) / Math.max(1e-6, tubeLen - tubeCum[ampK]));
        if (k === tube.length) return hF(inUterus + 24);
        return Tf(implantD);
      });
      const con = timedLane(conPts, conWhen);
      const extra: Track[] = [
        { kind: 'stream', name: 'Sperm', colors: [COL.sperm], radius: 0.0018, minPx: 4, lanes: spermLanes, brightness: 1.2 },
        ...(con ? [{ kind: 'stream', name: 'The egg, then the conceptus', colors: [COL.egg], radius: 0.0045, minPx: 11, lanes: [{ ...con, colors: [COL.egg, COL.hcg] }], brightness: 1.5 } as Track] : []),
      ];
      const dayN = (t: number) => dayF(t);
      const menses = () => 0;
      const tubeOn = (t: number) => { const d = dayN(t); return d >= OVULATION_DAY - INTERCOURSE_BEFORE_D_DRAWN && d <= OVULATION_DAY + inUterus / 24 ? 1 : 0; };
      const phases: MotionPhase[] = [
        { at: 0, name: 'Before ovulation: sperm arrive', frame: pelvis, from: front,
          text: `Sperm deposited in the vagina pass the cervix (its mucus thin under high oestradiol) and the uterus and reach the uterine tubes in ${SPERM_TRIP_H[0] * 60} minutes to ${SPERM_TRIP_H[1]} hours. On the way they are capacitated, primed to fertilise. They can live in the tubes for ${SPERM_LIFE_D[0]} to ${SPERM_LIFE_D[1]} days, so intercourse a few days before ovulation can lead to pregnancy.` },
        { at: tOv, name: 'Ovulation and fertilisation in the ampulla', frame: adnexa, from: front,
          text: `The egg is swept into the tube and meets the capacitated sperm in the ampulla, within the ${OOCYTE_LIFE_H} hours it can live. Hundreds of sperm release their acrosomal enzymes (the acrosomal reaction) to clear the corona radiata and zona pellucida, and one fuses with the oocyte; the cortical reaction (cortical granules hardening the zona, the zona reaction) and a slower block in the egg membrane keep every other out (the fast electrical block of sea urchins and frogs has not been found in mammals). The oocyte finishes meiosis II and gives off its second polar body. The two haploid pronuclei do not fuse: each copies its DNA, their envelopes break down, and the chromosomes meet on the first mitotic spindle of the diploid zygote.` },
        { at: hF(fertH + 12), name: 'Cleavage on the way down', frame: adnexa, from: front, deeper: 'µ:embryo',
          text: `Cilia and the tube's peristalsis carry the conceptus towards the uterus while it divides (cleavage) without growing. About ${MORULA_IN_UTERUS_D} days after fertilisation a morula of about 16 cells reaches the uterus.` },
        { at: Tf(OVULATION_DAY + MORULA_IN_UTERUS_D + 1), name: 'Blastocyst, free in the uterus', frame: pelvis, from: front,
          text: 'For several more days it floats free, fed by the secretions of the lining, and becomes a blastocyst: an inner cell mass (the future embryo) and a trophoblast round a fluid-filled cavity. It hatches from the zona pellucida, ready to implant.' },
        { at: Tf(implantD), name: 'Implantation and hCG', frame: pelvis, from: front, deeper: 'Endometrium',
          text: `About ${ATTACH_AFTER_FERT_D_DRAWN} days after fertilisation (the end of the first week) the blastocyst attaches and begins to burrow in, usually in the fundus or the back wall of the uterus. Its trophoblast starts to secrete hCG (green dots), which is first found in the mother's urine a day or more later, ${IMPLANT_D[0]} to ${IMPLANT_D[1]} days after ovulation (${IMPLANT_RANGE_D[0]}–${IMPLANT_RANGE_D[1]} in all), which acts like LH on the corpus luteum: within a few days enough hCG reaches the urine for a pregnancy test to read positive.` },
        { at: Tf(luteolysis + 0.5), name: 'The corpus luteum is rescued', frame: axisBox, from: front, deeper: 'µ:placenta',
          text: 'hCG keeps the corpus luteum alive past the day it would have failed, so progesterone and oestradiol stay high, the lining is kept, and there is no menstruation. Their negative feedback keeps FSH and LH low. By about 7 to 9 weeks the placenta takes over making progesterone (the luteal–placental shift).' },
      ];
      states.push({ key: 'fertilised', name: 'If the egg is fertilised', motion: {
        kind: 'schematic', seconds: span * 86400, shown: shownF, loop: true, span: `Days ${d0} to ${d1} of the cycle, with a pregnancy`,
        scale: `${FERT_SHOWN_PER_DAY_DRAWN} s for each day; the sperm's trip of ${SPERM_TRIP_H[0] * 60} min to ${SPERM_TRIP_H[1]} h and the hormones' travel are shown longer than they last. Intercourse is drawn ${INTERCOURSE_BEFORE_D_DRAWN} day before ovulation and fertilisation ${FERTILISE_AFTER_H_DRAWN} h after it.`,
        note: `Schematic. The days are cited (the morula in the uterus ${MORULA_IN_UTERUS_D} days after fertilisation; attachment at the end of the first week, drawn at ${ATTACH_AFTER_FERT_D_DRAWN} days; hCG in the urine ${IMPLANT_D[0]}–${IMPLANT_D[1]} days after ovulation, Wilcox 1999); the hormone curves after ovulation, and hCG, are drawn shapes. The sperm's line through the cervix and uterus is drawn; the tube is the centre line of this body's right uterine tube. In life most sperm never reach the tube, and the conceptus is about 0.1 mm across: the dots are far larger than what they stand for.`,
        phases: ordered(phases),
        tracks: [
          ...hormoneTracks(levels, shownF, ovR, extra),
          ...glowTracks({ gnrh: gn, fsh: fshf, lh: lhf, e2: e2f, p4: p4f }, dayN, menses, tubeOn),
          ...[ovaryKeys('Ovary@r', ovR, dayN, true, true), ovaryKeys('Ovary@l', ovL, () => 0, false)].filter((x): x is Track => !!x),
          { kind: 'trace', title: 'Hormones (drawn shapes)', x: { label: 'Day of the cycle', unit: 'days', min: d0, max: d1 }, y: { label: 'level, each to its own peak', unit: '', min: 0, max: 1 },
            series: [{ name: 'LH', color: CSS.lh, values: lhf }, { name: 'Oestradiol', color: CSS.e2, values: e2f }, { name: 'Progesterone', color: CSS.p4, values: p4f }, { name: 'hCG', color: CSS.hcg, values: hcg }],
            times: [{ x: OVULATION_DAY, label: 'ovulation' }, { x: implantD, label: 'attaches' }, { x: urineD, label: 'hCG in urine' }, { x: CYCLE_DAYS, label: 'no menses' }], drawn: true, height: 120 },
          { kind: 'readout', items: [
            { label: 'Day of the cycle', unit: '', values: Array.from({ length: 129 }, (_, k) => Math.floor(d0 + (k / 128) * span) % CYCLE_DAYS + 1) },
            { label: 'Days after ovulation', unit: '', values: Array.from({ length: 129 }, (_, k) => Math.max(0, Math.floor(d0 + (k / 128) * span - OVULATION_DAY))) },
            { label: 'Sperm reach the tube', unit: 'h', text: `${SPERM_TRIP_H[0]}–${SPERM_TRIP_H[1]}` },
            { label: 'Sperm live', unit: 'days', text: `${SPERM_LIFE_D[0]}–${SPERM_LIFE_D[1]}` },
            { label: 'Egg lives', unit: 'h', text: `${OOCYTE_LIFE_H}` },
            { label: 'Morula in uterus', unit: 'days', text: `${MORULA_IN_UTERUS_D}` },
            { label: 'Attaches, after fertilisation', unit: 'days', text: `about ${ATTACH_AFTER_FERT_D_DRAWN}` },
            { label: 'hCG in urine, after ovulation', unit: 'days', text: `${IMPLANT_D[0]}–${IMPLANT_D[1]}` },
          ], note: `The morula reaches the uterus about ${MORULA_IN_UTERUS_D} days after fertilisation (OpenStax 28.1 and 28.2); the blastocyst attaches at the end of the first week (OpenStax 28.2; Carnegie stage 4, about 5 to 6 days, O'Rahilly and Müller 1987), drawn at ${ATTACH_AFTER_FERT_D_DRAWN} days; hCG is first found in the urine ${IMPLANT_D[0]} to ${IMPLANT_D[1]} days after ovulation in 84 % of pregnancies that lasted (${IMPLANT_RANGE_D[0]} to ${IMPLANT_RANGE_D[1]} in all; Wilcox et al. 1999, who used it to date implantation).` },
        ],
      } });
    }
    return states;
  }

  // ================================================================ the male body
  function male(): BodyState[] | null {
    const need = ['Testis@r', 'Testis@l', 'Epididymis@r', 'Ductus deferens@r', 'Urethra', 'Prostate'];
    if (!need.every(has)) return null;
    const teR = mid('Testis@r'), teL = mid('Testis@l');
    const states: BodyState[] = [];
    const front: Vec3 = [0, 0.1, 1];
    const axisBox = boxOf([hyp, pit, teR, teL], 0.06);
    const scrotum = boxOf([teR, teL, mid('Epididymis@r')], 0.09);

    // ================================================ 01 the axis, over one LH pulse
    {
      const min = (m: number) => m / LH_INTERVAL_MIN;
      /** relative levels over one interval: GnRH a brief pulse; LH up to its peak then down; testosterone peaking about 40 min after LH (Spratt 1988); FSH steady (rarely pulsatile). Drawn shapes */
      const gn = through([[0, 0.15], [min(2), 1], [min(8), 0.15], [1, 0.15]], N);
      const lh = through([[0, 0.25], [min(2), 0.3], [min(LH_PEAK_MIN_DRAWN), 1], [min(LH_PEAK_MIN_DRAWN + LH_FALL_MIN_DRAWN), 0.4], [min(100), 0.27], [1, 0.25]], N);
      const tt = through([[0, 0.55], [min(LH_PEAK_MIN_DRAWN), 0.6], [min(LH_PEAK_MIN_DRAWN + T_LAG_MIN), 1], [min(100), 0.65], [1, 0.55]], N);
      const fsh = Array.from({ length: N }, () => 0.45);
      const inh = Array.from({ length: N }, () => 0.35);
      const shown = AXIS_SHOWN_DRAWN, tr = TRAVEL_SHOWN_DRAWN / shown, lt = (c: Curve) => launches(c, shown, tr);
      const tracks: Track[] = [];
      const stream = (name: string, col: Vec3, lanes: (StreamLane | null)[]) => { const l = lanes.filter((x): x is StreamLane => !!x); if (l.length) tracks.push({ kind: 'stream', name, colors: [col], radius: 0.0035, minPx: 6, lanes: l, brightness: 1.3 }); };
      stream('GnRH (hypothalamus to pituitary)', COL.gnrh, [pulseLane(gnrhLine, lt(gn.map((v) => v * 2)), tr)]);
      stream('LH (pituitary to Leydig cells)', COL.lh, [pulseLane(blood(pit, teR), lt(lh), tr), pulseLane(blood(pit, teL), lt(lh), tr)]);
      stream('FSH (pituitary to Sertoli cells)', COL.fsh, [pulseLane(blood(pit, teR), lt(fsh), tr), pulseLane(blood(pit, teL), lt(fsh), tr)]);
      stream('Testosterone (testis to hypothalamus and pituitary)', COL.t, [pulseLane(blood(teR, hyp), lt(tt.map((v) => v * 0.6)), tr), pulseLane(blood(teL, pit), lt(tt.map((v) => v * 0.6)), tr)]);
      stream('Inhibin (Sertoli cells to pituitary)', COL.inhibin, [pulseLane(blood(teR, pit), lt(inh), tr)]);
      tracks.push(
        glow('Hypothalamus', colourOver((t) => [...COL.gnrh, 0.2 + 0.7 * read(gn, t)]), 0.5, hypBox),
        glow('Adenohypophysis', colourOver((t) => [...COL.lh, 0.25 + 0.7 * read(lh, t)]), 0.7),
        glow('Testis', colourOver((t) => [...COL.t, 0.2 + 0.65 * read(tt, t)]), 0.55),
        { kind: 'trace', title: 'Hormones in the blood (drawn shapes)', x: { label: 'Time', unit: 'min', min: 0, max: LH_INTERVAL_MIN }, y: { label: 'level, each to its own peak', unit: '', min: 0, max: 1 },
          series: [{ name: 'LH', color: CSS.lh, values: lh }, { name: 'Testosterone', color: CSS.t, values: tt }, { name: 'FSH', color: CSS.fsh, values: fsh }],
          times: [{ x: LH_PEAK_MIN_DRAWN, label: 'LH peak' }, { x: LH_PEAK_MIN_DRAWN + T_LAG_MIN, label: 'T about 40 min later' }], drawn: true, height: 110 },
        { kind: 'readout', items: [
          { label: 'Minutes', unit: 'min', values: Array.from({ length: 121 }, (_, k) => Math.round((k / 120) * LH_INTERVAL_MIN)) },
          { label: 'LH pulse interval', unit: 'min', text: `${LH_INTERVAL_MIN} ± ${LH_INTERVAL_SD}` },
          { label: 'T lags LH', unit: 'min', text: `${T_LAG_MIN}` },
          { label: 'T made', unit: 'mg/day', text: `${T_MG_DAY[0]}–${T_MG_DAY[1]}` },
          { label: 'T, testis : blood', unit: '', text: `${T_TESTIS_FOLD} : 1` },
          { label: 'Sperm a day', unit: 'million', text: `${SPERM_PER_DAY_M[0]}–${SPERM_PER_DAY_M[1]}` },
        ], note: `Pulse interval (mean ± 32 as the abstract gives it; single intervals of ${LH_INTERVAL_RANGE[0]} to ${LH_INTERVAL_RANGE[1]} min) measured in 20 men sampled every 10 minutes, and the lag of testosterone (T) behind LH in 10 of them sampled every 20 minutes (Spratt et al. 1988); amounts: OpenStax 27.1. The shapes of the curves are drawn; FSH is drawn steady because discrete FSH pulses were rarely seen.` },
      );
      const phases: MotionPhase[] = [
        { at: 0, name: 'GnRH pulse from the hypothalamus', frame: axisBox, from: front,
          text: 'Neurons of the hypothalamus release a pulse of GnRH into the hypophyseal portal vessels, which carry it straight to the anterior pituitary. The release is pulsatile: a steady GnRH signal would shut the pituitary\'s response down.' },
        { at: min(5), name: 'LH and FSH from the anterior pituitary', frame: axisBox, from: front,
          text: `GnRH makes the gonadotrophs release LH (blue) and FSH (purple) into the blood. LH comes in pulses, here one every ${LH_INTERVAL_MIN} minutes on average (single intervals from ${LH_INTERVAL_RANGE[0]} to ${LH_INTERVAL_RANGE[1]}); FSH changes slowly.` },
        { at: min(LH_PEAK_MIN_DRAWN), name: 'LH on Leydig cells: testosterone', frame: scrotum, from: front, deeper: 'Testis@r',
          text: `In the testis LH binds the Leydig (interstitial) cells between the seminiferous tubules, which make testosterone from cholesterol, ${T_MG_DAY[0]} to ${T_MG_DAY[1]} mg a day. Testosterone in the testis is about ${T_TESTIS_FOLD} times its level in the blood. In the blood it peaks about ${T_LAG_MIN} minutes after LH.` },
        { at: min(LH_PEAK_MIN_DRAWN + 20), name: 'FSH on Sertoli cells: sperm and inhibin', frame: scrotum, from: front, deeper: 'µ:testis',
          text: 'FSH binds the Sertoli cells, which wrap every developing germ cell from the basement membrane to the lumen. With the high local testosterone they support spermatogenesis, and they release inhibin (teal) into the blood.' },
        { at: min(LH_PEAK_MIN_DRAWN + T_LAG_MIN), name: 'Negative feedback', frame: axisBox, from: front,
          text: 'Testosterone (orange) acts on the hypothalamus and the anterior pituitary to reduce GnRH and LH; inhibin acts on the pituitary to reduce FSH. As testosterone falls, GnRH is released again: a negative feedback loop that keeps testosterone within its normal range. (In the female cycle a high, sustained oestradiol can switch this to positive feedback; in the male it does not.)' },
      ];
      states.push({ key: 'axis', name: 'Hormones: one LH pulse', motion: {
        kind: 'schematic', seconds: LH_INTERVAL_MIN * 60, shown, loop: true, span: 'One interval between LH pulses',
        scale: `The dots of a hormone take ${TRAVEL_SHOWN_DRAWN} s to reach their target here, about ${fmt((TRAVEL_SHOWN_DRAWN / shown) * LH_INTERVAL_MIN, 0)} minutes of this clock; in life about one minute.`,
        note: `Schematic. The interval between LH pulses (${LH_INTERVAL_MIN} min) and the lag of testosterone behind LH (${T_LAG_MIN} min) are measured means (Spratt et al. 1988); the shapes of the curves, and the timing of GnRH, are drawn. The hypothalamus, pituitary and testes are the atlas's meshes, lit; the hormones' lines through the blood are drawn straight from gland to target, and the number of dots stands for the level.`,
        phases: ordered(phases), tracks,
      } });
    }

    // ================================================ 02 sperm: made, matured, carried
    {
      const side = (s: 'r' | 'l') => {
        const epi = P(`Epididymis@${s}`), head = highest(epi), tail = lowest(epi);
        const te = mid(`Testis@${s}`);
        const inEpi = resample([te, head, lerp(head, tail, 0.5), tail], STEP_DRAWN);
        const tip = farthest(P('Urethra'), mid('Prostate'));
        const steps: Step[] = [{ at: tail }, { tube: `Ductus deferens@${s}` }, ...(has(`Ejaculatory duct@${s}`) ? [{ tube: `Ejaculatory duct@${s}` }] : []), { tube: 'Urethra' }, { at: tip }];
        const r = route(P, steps), out = r ? r.pts : [], ure = r ? r.step.indexOf(steps.length - 2) : -1;
        const sem = has(`Seminal gland@${s}`) && has(`Ejaculatory duct@${s}`) ? line([{ middle: `Seminal gland@${s}` }, { tube: `Ejaculatory duct@${s}` }, { tube: 'Urethra' }, { at: tip }]) : [];
        return { inEpi, out, ure, sem, tip, tail };
      };
      const R = side('r'), L = side('l');
      if (R.out.length < 3) return states;
      const tip = R.tip;
      const pro = line([{ middle: 'Prostate' }, { tube: 'Urethra' }, { at: tip }]);
      // the timetable: life (days) to shown (s), piece by piece
      // (testis, then epididymis: together the measured whole, so no stretch is counted twice)
      const life = [0, TESTIS_D, TO_EJACULATE_D, TO_EJACULATE_D + EMISSION_S_DRAWN / 86400, TO_EJACULATE_D + (EMISSION_S_DRAWN + EJACULATION_S_DRAWN) / 86400];
      const shownAt = [0, SHOWN_SPERMATOGENESIS_DRAWN, SHOWN_SPERMATOGENESIS_DRAWN + SHOWN_EPIDIDYMIS_DRAWN, SHOWN_SPERMATOGENESIS_DRAWN + SHOWN_EPIDIDYMIS_DRAWN + SHOWN_EMISSION_DRAWN, SHOWN_SPERMATOGENESIS_DRAWN + SHOWN_EPIDIDYMIS_DRAWN + SHOWN_EMISSION_DRAWN + SHOWN_EJACULATION_DRAWN];
      const shown = shownAt[4] + SHOWN_REST_DRAWN, at = (k: number) => shownAt[k] / shown;
      // the shared emission line, and where along it the ejaculatory duct begins (the seminal fluid joins) and the urethra (the prostate's)
      const lanesSperm: StreamLane[] = [];
      for (const S of [R, L]) {
        if (S.inEpi.length >= 2) for (let k = 0; k < 4; k++) { const s = at(1) - 0.04 + k * 0.012; lanesSperm.push({ points: S.inEpi, times: along(S.inEpi), pulses: [[s, at(2) - 0.01 + k * 0.004]], train: 3, trail: 0.004 }); }
        if (S.out.length >= 2) {
          const cum = along(S.out), L0 = cum[cum.length - 1], split = S.ure > 0 ? cum[S.ure] / L0 : 0.8;
          // through the ductus and ejaculatory duct during emission, then down the urethra in ejaculation
          const when = cum.map((c) => (c / L0 <= split ? at(2) + (at(3) - at(2)) * (c / L0 / split) : at(3) + (at(4) - at(3)) * ((c / L0 - split) / (1 - split))));
          for (let k = 0; k < 5; k++) { const lane = timedLane(S.out, when.map((w) => Math.min(0.995, w + k * 0.006))); if (lane) lanesSperm.push({ ...lane, train: 3, trail: 0.003 }); }
        }
      }
      const fluid = (pts: Vec3[], startAt: number, n: number): StreamLane[] => {
        if (pts.length < 2) return [];
        const out: StreamLane[] = [];
        for (let k = 0; k < n; k++) { const s = startAt + k * 0.008; out.push({ points: pts, times: along(pts), pulses: [[s, Math.min(0.995, s + (at(4) - at(3)) * 0.9)]], train: 3, trail: 0.004 }); }
        return out;
      };
      const semLanes = [...fluid(R.sem, at(2) + (at(3) - at(2)) * 0.55, 6), ...fluid(L.sem, at(2) + (at(3) - at(2)) * 0.58, 6)];
      const proLanes = fluid(pro, at(2) + (at(3) - at(2)) * 0.75, 5);
      const pulse = (a: number, b: number, on: number) => (t: number) => (t >= a && t <= b ? on : 0);
      const tracks: Track[] = [
        { kind: 'stream', name: 'Sperm', colors: [COL.sperm], radius: 0.0022, minPx: 5, lanes: lanesSperm, brightness: 1.3 },
        ...(semLanes.length ? [{ kind: 'stream', name: `Seminal vesicle fluid (about ${SEMINAL_SHARE} %)`, colors: [COL.seminal], radius: 0.0025, minPx: 5, lanes: semLanes, brightness: 1.2 } as Track] : []),
        ...(proLanes.length ? [{ kind: 'stream', name: 'Prostatic fluid', colors: [COL.prostate], radius: 0.0025, minPx: 5, lanes: proLanes, brightness: 1.2 } as Track] : []),
        glow('Testis', colourOver((t) => [0.55, 0.75, 1, 0.15 + 0.5 * pulse(0, at(1), 1)(t)]), 0.5),
        glow('Epididymis', colourOver((t) => [0.55, 0.75, 1, 0.1 + 0.6 * pulse(at(1) - 0.02, at(2), 1)(t)]), 0.55),
        glow('Ductus deferens', colourOver((t) => [1, 0.8, 0.5, 0.6 * pulse(at(2), at(3), 1)(t)]), 0.5),
        ...(has('Seminal gland') ? [glow('Seminal gland', colourOver((t) => [...COL.seminal, 0.7 * pulse(at(2) + (at(3) - at(2)) * 0.45, at(4), 1)(t)]), 0.6)] : []),
        glow('Prostate', colourOver((t) => [...COL.prostate, 0.6 * pulse(at(2) + (at(3) - at(2)) * 0.7, at(4), 1)(t)]), 0.5),
        ...(has('Ejaculatory duct') ? [glow('Ejaculatory duct', colourOver((t) => [1, 0.8, 0.5, 0.7 * pulse(at(2) + (at(3) - at(2)) * 0.5, at(4), 1)(t)]), 0.6)] : []),
        glow('Urethra', colourOver((t) => [1, 0.8, 0.5, 0.6 * pulse(at(3) - 0.01, at(4), 1)(t)]), 0.5),
        // the perineal muscles' rhythmic contractions (in the muscular system: lit when it is shown)
        // (not looked for with has(): they are in the muscular system, often not loaded when this is built; the player finds them once it is)
        ...(['Bulbospongiosus muscle', 'Ischiocavernosus muscle'] as const).map((m, k) => glow(m, colourOver((t) => {
          if (t < at(3) || t > at(4)) return [1, 0.35, 0.25, 0];
          const lifeS = (t - at(3)) / (at(4) - at(3)) * EJACULATION_S_DRAWN, ph = (lifeS / EJ_CONTRACTION_S) % 1;
          return [1, 0.35, 0.25, (k ? 0.45 : 0.85) * (ph < EJ_PULSE_SHARE_DRAWN ? Math.sin(Math.PI * ph / EJ_PULSE_SHARE_DRAWN) : 0)];
        }), 0.7)),
        { kind: 'readout', items: [
          { label: 'Days', unit: '', values: Array.from({ length: 161 }, (_, k) => { const s = (k / 160) * shown; let i = 0; while (i < 3 && s > shownAt[i + 1]) i++; const u = Math.min(1, (s - shownAt[i]) / (shownAt[i + 1] - shownAt[i])); return Math.round(life[i] + (life[i + 1] - life[i]) * u); }) },
          { label: 'In the testis', unit: 'days', text: `${TESTIS_D}` },
          { label: 'To the ejaculate (worked out)', unit: 'days', text: `${TO_EJACULATE_D}` },
          { label: 'Labelled DNA to ejaculate (measured)', unit: 'days', text: `${LABEL_TO_EJACULATE_D} ± ${SPERMATOGENESIS_SD}` },
          { label: 'New round every', unit: 'days', text: `${NEW_CYCLE_D}` },
          { label: 'In epididymis', unit: 'days', text: `${EPIDIDYMIS_D}` },
          { label: 'Epididymal duct', unit: 'm', text: `${EPIDIDYMIS_M}` },
          { label: 'Seminal vesicles', unit: '% of semen', text: `${SEMINAL_SHARE}` },
          { label: 'Sperm', unit: '% of semen', text: `${SPERM_SHARE}` },
          { label: 'Prostate, others', unit: '% of semen', text: `${100 - SEMINAL_SHARE - SPERM_SHARE}` },
          { label: 'Semen, at least', unit: 'mL', text: `${SEMEN_ML}` },
          { label: 'Sperm, at least', unit: 'million', text: `${SPERM_EJ_M}` },
        ], note: `Days follow the stages. About ${TESTIS_D} days from spermatogonium to sperm in the testis and about ${EPIDIDYMIS_D} in the epididymis, as little as ${EPIDIDYMIS_MIN_D} (OpenStax 27.1); so about ${TO_EJACULATE_D} days to the ejaculate, worked out. Measured: with heavy water, labelled sperm first reach the ejaculate after ${LABEL_TO_EJACULATE_D} ± ${SPERMATOGENESIS_SD} days (${SPERMATOGENESIS_RANGE[0]} to ${SPERMATOGENESIS_RANGE[1]}; Misell 2006). The label goes into DNA as it is made, so the first labelled sperm come from cells whose last DNA synthesis, just before meiosis, took it up: that measure starts after the spermatogonial divisions and is shorter than the whole. Shares of semen: OpenStax (seminal vesicles, sperm); the rest by difference, mostly the prostate's. The bulbourethral glands are modelled (pea-sized, to published sizes) but take no part in this motion. Lower limits of semen (an ejaculate of at least ${SEMEN_ML} mL with at least ${SPERM_EJ_M} million sperm, ${SPERM_ML_M} million a mL): WHO laboratory manual, 6th edition 2021 (Campbell et al. 2021), Table 8.3.` },
      ];
      const shownSec = (k: number) => shownAt[k + 1] - shownAt[k];
      const phases: MotionPhase[] = [
        { at: 0, name: 'Spermatogenesis in the seminiferous tubules', frame: scrotum, from: front, deeper: 'Testis@r',
          text: `From puberty on, spermatogonia at the edge of each tubule divide by mitosis; some become primary spermatocytes, which go through meiosis (secondary spermatocytes, then haploid spermatids) and are remodelled into sperm (spermiogenesis), moving towards the lumen, held all the way by Sertoli cells. From spermatogonium to the ejaculate takes about ${TO_EJACULATE_D} days (measured, ${TO_EJACULATE_D} ± ${SPERMATOGENESIS_SD}), so, less the epididymis, about ${TESTIS_D} in the testis; a new round starts about every ${NEW_CYCLE_D} days: ${SPERM_PER_DAY_M[0]} to ${SPERM_PER_DAY_M[1]} million sperm a day.` },
        { at: at(1), name: 'Into the epididymis: maturing', frame: scrotum, from: front, deeper: 'Epididymis@r',
          text: `Sperm leave the tubules unable to swim. In the epididymis, a single coiled duct about ${EPIDIDYMIS_M} m long, they are moved along by its smooth muscle over about ${EPIDIDYMIS_D} days and gain the ability to swim; they are stored in its tail until ejaculation.` },
        { at: at(2), name: 'Emission: the ductus deferens', frame: boxOf([...R.out.slice(0, Math.max(2, Math.floor(R.out.length * 0.7)))], 0.04), from: [0.7, 0.1, 0.7],
          text: 'At emission, sympathetic nerves make the smooth muscle of each ductus (vas) deferens contract in waves: sperm are pushed up through the spermatic cord and the inguinal canal, over the bladder, to its widened end (the ampulla) behind the bladder.' },
        { at: at(2) + (at(3) - at(2)) * 0.45, name: 'The glands add their fluids', frame: boxOf([mid('Prostate'), ...(has('Seminal gland') ? [mid('Seminal gland')] : [])], 0.04), from: [0.7, 0.1, -0.7],
          text: `Each ductus joins the duct of its seminal vesicle to form the ejaculatory duct, which runs through the prostate. The seminal vesicles add a fluid rich in fructose that feeds the sperm, about ${SEMINAL_SHARE} % of the semen; the seminal vesicles' fluid is also alkaline and carries the proteins (semenogelins) that make the semen clot; the prostate adds a thin, milky, slightly acidic fluid rich in citrate, zinc and the protease PSA, which liquefies the clot within 15 to 30 minutes; the bulbourethral glands (modelled, not lit in this motion) add a clear lubricating mucus before ejaculation. Sperm are only about ${SPERM_SHARE} % of the volume.` },
        { at: at(3), name: 'Ejaculation through the urethra', frame: boxOf([mid('Prostate'), tip], 0.04), from: [0.9, 0.1, 0.4],
          text: `Rhythmic contractions of the muscles around the base of the penis (bulbospongiosus, with the ischiocavernosus; skeletal muscle, pudendal nerve, S2 to S4), the first about ${EJ_CONTRACTION_S} s apart, drive the semen down the urethra and out (they pulse red when the muscular system is shown), while the internal urethral sphincter stays shut so that none goes back into the bladder. An ejaculate is usually at least ${SEMEN_ML} mL with at least ${SPERM_EJ_M} million sperm (lower reference limits).` },
      ];
      states.push({ key: 'sperm', name: 'Sperm: made and carried', motion: {
        kind: 'schematic', seconds: life[4] * 86400, shown, loop: true, uneven: true, span: 'From spermatogonium to ejaculation',
        scale: `Each stage has its own pace: spermatogenesis, about ${TESTIS_D} days in the testis, is shown in ${shownSec(0)} s; the epididymis, ${EPIDIDYMIS_D} days, in ${shownSec(1)} s; emission and ejaculation, seconds in life (about ${EMISSION_S_DRAWN} s and ${EJACULATION_S_DRAWN} s are drawn: no source opened gives them), in ${shownSec(2)} s and ${shownSec(3)} s.`,
        note: `Schematic. The path is the atlas's: the centre lines of this body's ductus deferens, ejaculatory ducts and urethra; through the testis and epididymis it is drawn (the epididymis is a coiled duct about ${EPIDIDYMIS_M} m long, drawn here as a line down the organ). The days are cited; the glands' shares are OpenStax's (the prostate's by difference). Each dot stands for many millions of sperm or a share of a gland's fluid; the order in which the glands empty is not drawn. The bulbourethral glands are modelled (in-house, to published sizes) but not lit.`,
        phases: ordered(phases), tracks,
      } });
    }

    // ================================================ 03 erection, emission and ejaculation (schematic: colour only, nothing moves)
    if (has('Corpus cavernosum of penis') && has('Corpus spongiosum of penis')) {
      const A = ER_AT_DRAWN, pro = mid('Prostate'), cav = mid('Corpus cavernosum of penis'), spo = mid('Corpus spongiosum of penis');
      const root = nearest(P('Corpus cavernosum of penis'), pro), bulb = nearest(P('Corpus spongiosum of penis'), pro);
      const step = (a: number, b: number, rise = 0.03, fall = 0.03) => (t: number) => Math.min(1, Math.max(0, (t - a) / rise)) * (1 - Math.min(1, Math.max(0, (t - b) / fall)));
      // the levels over the state: drawn shapes, in the textbook order
      const no = colourOver((t) => [0, 0, 0, step(A.signal, A.detumescence, 0.05, 0.05)(t)]).map((c) => c[3]);
      const cgmp = colourOver((t) => [0, 0, 0, Math.min(step(A.signal + 0.05, A.detumescence, 0.1, 0.08)(t), 1)]).map((c) => c[3]);
      const filled = colourOver((t) => [0, 0, 0, step(A.relax, A.detumescence + 0.03, 0.14, 0.12)(t)]).map((c) => c[3]);
      const outflow = filled.map((f, k) => { const t = k / (N - 1); return Math.max(0.12, 0.6 - 0.48 * step(A.occlude, A.detumescence + 0.03, 0.06, 0.08)(t)) + (t > A.detumescence ? 0.4 * step(A.detumescence + 0.03, 1.2, 0.04)(t) : 0); });
      // the signals' paths, all drawn: the cavernous nerves (from the pelvic plexus beside the prostate to the roots of the
      // corpora: S2–S4, pelvic splanchnic), the hypogastric (sympathetic, T11–L2) to the glands, the pudendal to the muscles
      const side: Vec3 = [0.016, 0, 0];
      const cavernous = (sg: 1 | -1) => drawn(add(pro, [sg * 0.02, 0.01, -0.012]), add(pro, [sg * 0.014, -0.014, 0.004]), add(root, [sg * 0.004, 0, 0]), add(lerp(root, cav, 0.4), [sg * 0.006, 0, 0]));
      const hypogastric = has('Seminal gland') ? drawn(add(mid('Seminal gland'), [0.02, 0.07, -0.02]), add(mid('Seminal gland'), [0.01, 0.02, 0]), mid('Seminal gland'), pro) : drawn(add(pro, [0.02, 0.08, -0.03]), pro);
      const pudendal = drawn(add(bulb, [0.05, 0.03, -0.06]), add(bulb, [0.03, 0, -0.02]), add(bulb, side));
      const every = (a: number, b: number, gap: number) => { const o: number[] = []; for (let t = a; t < b; t += gap) o.push(t); return o; };
      const lane = (pts: Vec3[], at: number[], travel = 0.05): StreamLane | null => pulseLane(pts, at, travel);
      const lanes = (arr: (StreamLane | null)[]) => arr.filter((x): x is StreamLane => !!x);
      const contraction = (k: number) => colourOver((t) => {
        if (t < A.ejaculation || t > A.detumescence) return [1, 0.35, 0.25, 0];
        const ph = ((t - A.ejaculation) * ERECTION_SHOWN_DRAWN / EJ_CONTRACTION_S) % 1;
        return [1, 0.35, 0.25, (k ? 0.45 : 0.85) * (ph < EJ_PULSE_SHARE_DRAWN ? Math.sin(Math.PI * ph / EJ_PULSE_SHARE_DRAWN) : 0)];
      });
      const tracks: Track[] = [
        { kind: 'stream', name: `Parasympathetic (${PARASYMP}, cavernous nerves): nitric oxide`, colors: [ER_COL.para], radius: 0.0018, minPx: 5, brightness: 1.4,
          lanes: lanes([lane(cavernous(1), every(A.signal, A.detumescence - 0.04, 0.035)), lane(cavernous(-1), every(A.signal + 0.017, A.detumescence - 0.04, 0.035))]) },
        { kind: 'stream', name: `Sympathetic (${SYMP}, hypogastric): emission, then detumescence`, colors: [ER_COL.symp], radius: 0.0018, minPx: 5, brightness: 1.4,
          lanes: lanes([lane(hypogastric, [...every(0, A.signal, 0.03), ...every(A.emission - 0.03, A.ejaculation, 0.025), ...every(A.detumescence, 0.97, 0.03)])]) },
        { kind: 'stream', name: `Somatic (pudendal, ${SOMATIC}): bulbospongiosus and ischiocavernosus`, colors: [ER_COL.soma], radius: 0.0018, minPx: 5, brightness: 1.4,
          lanes: lanes([lane(pudendal, [A.occlude + 0.04, ...every(A.ejaculation - 0.02, A.detumescence - 0.03, EJ_CONTRACTION_S / ERECTION_SHOWN_DRAWN)], 0.03)]) },
        glow('Corpus cavernosum of penis', colourOver((t) => [...ER_COL.held, 0.08 + 0.72 * read(filled, t)]), 0.6),
        glow('Corpus spongiosum of penis', colourOver((t) => [...ER_COL.held, 0.06 + 0.5 * read(filled, t)]), 0.5),
        glow('Glans penis', colourOver((t) => [...ER_COL.held, 0.05 + 0.35 * read(filled, t)]), 0.4),
        glow('Deep artery of penis', colourOver((t) => [1, 0.2, 0.15, 0.15 + 0.75 * step(A.relax - 0.04, A.occlude + 0.06, 0.05, 0.08)(t)]), 0.7),
        glow('Deep dorsal vein of penis', colourOver((t) => [...ER_COL.vein, 0.75 * read(outflow, t)]), 0.6),
        glow('Ductus deferens', colourOver((t) => [1, 0.8, 0.5, 0.65 * step(A.emission, A.ejaculation + 0.04)(t)]), 0.5),
        ...(has('Seminal gland') ? [glow('Seminal gland', colourOver((t) => [...COL.seminal, 0.7 * step(A.emission + 0.02, A.ejaculation + 0.04)(t)]), 0.6)] : []),
        glow('Prostate', colourOver((t) => [...COL.prostate, 0.6 * step(A.emission + 0.04, A.ejaculation + 0.04)(t)]), 0.5),
        // (the perineal muscles are in the muscular system: lit when it is shown, as in the sperm state)
        glow('Bulbospongiosus muscle', contraction(0), 0.7),
        glow('Ischiocavernosus muscle', colourOver((t) => { const c = contraction(1)[Math.round(t * (N - 1))]; return [1, 0.35, 0.25, Math.max(c[3], 0.4 * step(A.occlude + 0.04, A.ejaculation - 0.02, 0.03, 0.03)(t))]; }), 0.7),
        { kind: 'trace', title: 'In the corpora (drawn shapes, not measured)', x: { label: 'Through the sequence', unit: '', min: 0, max: 1 }, y: { label: 'level, each to its own peak', unit: '', min: 0, max: 1 },
          series: [{ name: 'NO and cGMP', color: '#5ff08a', values: cgmp }, { name: 'Blood held', color: '#e04848', values: filled }, { name: 'Venous outflow', color: '#6a86ff', values: outflow }],
          times: [{ x: A.occlude, label: 'veins pressed shut' }, { x: A.ejaculation, label: 'ejaculation' }, { x: A.detumescence, label: 'PDE5, sympathetic' }], drawn: true, height: 110 },
        { kind: 'readout', items: [
          { label: 'Erection', unit: '', text: `parasympathetic, ${PARASYMP}: pelvic splanchnic and cavernous nerves`, wide: true },
          { label: 'Chain', unit: '', text: 'NO → soluble guanylyl cyclase → cGMP → protein kinase G → less Ca²⁺ → smooth muscle relaxes', wide: true },
          { label: 'Held by', unit: '', text: 'venules pressed against the tunica albuginea (veno-occlusion)', wide: true },
          { label: 'Ended by', unit: '', text: 'PDE5 (cGMP → GMP) and sympathetic noradrenaline (α1)', wide: true },
          { label: 'Emission', unit: '', text: `sympathetic, ${SYMP}: ductus, seminal vesicles, prostate; bladder neck shut`, wide: true },
          { label: 'Ejaculation', unit: '', text: `somatic, pudendal ${SOMATIC}: bulbospongiosus, about ${EJ_CONTRACTION_S} s apart`, wide: true },
        ], note: 'The mechanism and the PDE5 inhibitors: OpenStax A&P 2e, 27.1; the spinal segments: Fowler, Griffiths and de Groat 2008. Nothing is measured on screen: the three curves are drawn shapes in the textbook order, and the penis is not drawn changing shape.' },
      ];
      const box = boxOf([pro, cav, spo, root], 0.05);
      const phases: MotionPhase[] = [
        { at: 0, name: 'Flaccid: sympathetic tone', frame: box, from: [0.9, -0.1, 0.5],
          text: `At rest the smooth muscle of the penile arteries and of the trabeculae between the blood spaces of the corpora is kept contracted by sympathetic fibres (noradrenaline on α1 receptors, ${SYMP}): little arterial blood enters, and it drains freely through the veins.` },
        { at: A.signal, name: 'Parasympathetic signal: nitric oxide', frame: box, from: [0.9, -0.1, 0.5],
          text: `Arousal, or a reflex from touch of the genitals (in through the pudendal nerve), drives the sacral parasympathetic neurons (${PARASYMP}): their fibres leave in the pelvic splanchnic nerves and reach the corpora as the cavernous nerves, which run beside the prostate (green dots, drawn). Their endings release nitric oxide (NO), and the endothelium of the blood spaces adds more.` },
        { at: A.relax, name: 'cGMP relaxes the smooth muscle: blood flows in', frame: box, from: [0.9, -0.1, 0.5], deeper: 'µ:receptors',
          text: 'NO crosses into the smooth muscle and switches on soluble guanylyl cyclase, which makes cGMP from GTP; cGMP activates protein kinase G, calcium falls and the muscle relaxes. The deep (cavernous) arteries widen and the blood spaces of the corpora cavernosa, and less so the corpus spongiosum, fill with arterial blood (red).' },
        { at: A.occlude, name: 'Veno-occlusion: the blood is held', frame: box, from: [0.9, -0.1, 0.5],
          text: 'The swelling spaces press the thin-walled venules that drain them against the tough tunica albuginea round each corpus cavernosum, so blood cannot leave (the vein, blue, dims): inflow exceeds outflow and the corpora become rigid. The ischiocavernosus (pudendal nerve) squeezes the crura for more rigidity. The corpus spongiosum, with a thinner tunica, stays softer, so the urethra stays open.' },
        { at: A.pde5, name: 'PDE5 and its inhibitors', frame: box, from: [0.9, -0.1, 0.5],
          text: 'Phosphodiesterase type 5 (PDE5), the form in the penis, breaks cGMP down to GMP all the time; erection lasts while NO makes cGMP faster than PDE5 removes it. PDE5 inhibitors (sildenafil and others) slow the breakdown, so the cGMP that NO makes lasts longer: they need the nerve signal to work. Nitrates also raise cGMP (by giving NO), so the two together can drop the blood pressure dangerously.' },
        { at: A.emission, name: `Emission: sympathetic (${SYMP})`, frame: boxOf([pro, ...(has('Seminal gland') ? [mid('Seminal gland')] : []), bulb], 0.05), from: [0.7, 0.1, -0.7],
          text: `Sympathetic fibres from ${SYMP} (hypogastric nerves, orange) make the smooth muscle of the ductus deferens, seminal vesicles and prostate contract, so sperm and the glands\' fluids are carried into the prostatic urethra. The internal urethral sphincter at the bladder neck closes, so that semen does not go back into the bladder.` },
        { at: A.ejaculation, name: `Ejaculation: somatic (pudendal, ${SOMATIC})`, frame: boxOf([pro, bulb, spo], 0.05), from: [0.9, -0.3, 0.4],
          text: `Expulsion is by skeletal muscle: rhythmic contractions of the bulbospongiosus round the bulb (and of the ischiocavernosus), driven through the pudendal nerve (${SOMATIC}, blue), the first about ${EJ_CONTRACTION_S} s apart, drive the semen down the urethra (they pulse red when the muscular system is shown). Emission and ejaculation together are a spinal reflex, with control from the brain.` },
        { at: A.detumescence, name: 'Detumescence', frame: box, from: [0.9, -0.1, 0.5],
          text: 'Sympathetic noradrenaline contracts the smooth muscle again and PDE5 clears the cGMP: the arteries narrow, the blood spaces shrink, the venules open and blood drains out by the deep dorsal vein. An erection lasting more than 4 hours (priapism) needs urgent care: in the common ischaemic (low-flow) form the trapped blood loses its oxygen and the corpora can scar (the rarer high-flow form, after injury to an artery, is not an emergency).' },
      ];
      states.push({ key: 'erection', name: 'Erection and ejaculation (schematic)', motion: {
        kind: 'schematic', seconds: 600, shown: ERECTION_SHOWN_DRAWN, loop: true, uneven: true, span: 'From arousal to detumescence',
        scale: 'Not to time scale: the steps are shown in their textbook order, each for a few seconds; in life an erection develops over seconds to a minute and can last many minutes, while emission and ejaculation take seconds.',
        note: 'Schematic, by colour only: the atlas\'s corpora, glans, deep arteries, deep dorsal vein, glands and the modelled perineal muscles are lit in turn; the shape of the penis does not change. The nerves\' paths are drawn (this atlas body has no pelvic splanchnic or cavernous nerves), and the curves are drawn shapes, not measurements. Mechanism: OpenStax A&P 2e, 27.1; spinal segments: Fowler, Griffiths and de Groat 2008.',
        phases: ordered(phases), tracks,
      } });
    }
    return states;
  }
}

export const reproduction: BodyMotion = {
  key: 'reproduction', title: 'Reproduction',
  study: ['reproductive'], organs: [],
  // (the hypothalamus and the anterior pituitary: the Reproductive view shows them, see study.ts)
  needs: ['Genital systems.g', 'Adenohypophysis', 'Hypothalamus'],
  build,
};
