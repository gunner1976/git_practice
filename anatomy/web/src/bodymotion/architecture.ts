/**
 * How each muscle is built, for its bulge (./muscleaction.ts `thicken`): its fibre length, its belly length and the angle of
 * its fibres (pennation), and from them its class, pennate (short fibres slanting between aponeuroses) or fusiform (long
 * fibres running the length of the belly).
 *
 * Sources.
 *   WARD       Ward, Eng, Smallwood and Lieber 2009, "Are current measurements of lower extremity muscle architecture
 *              accurate?", Clin Orthop Relat Res 467:1074, PMC2650051, Table 3 opened (21 cadavers; means): mass (g),
 *              muscle length Lm (cm), fibre length Lf (cm), pennation angle (degrees).
 *   LIEBER     Lieber, Jacobson, Fazeli, Abrams and Botte 1992, "Architecture of selected muscles of the arm and forearm",
 *              J Hand Surg Am, https://doi.org/10.1016/0363-5023(92)90444-t, abstract opened: the brachioradialis "with
 *              its long fibers arranged at a small pennation angle", the pronator teres pennate, with three times its
 *              physiological cross-section for the same mass. Its tables were not opened: the upper limb has classes here,
 *              no numbers.
 *   TEXTBOOK   the other classes (the deltoid multipennate, the triceps and the rotator cuff pennate, the biceps, brachialis and
 *              coracobrachialis fusiform, the long forearm muscles pennate) as the standard anatomy texts describe them; not
 *              checked against a measured table for this build.
 *
 * The class is computed where WARD gives the numbers: a fibre that spans less than half of its belly (Lf·cos θ / Lm < 0.5)
 * leaves the rest of the belly's length to the aponeuroses it runs between: pennate. Otherwise fusiform.
 */

export type Build = 'pennate' | 'fusiform';
export interface Arch { build: Build; /** fibre length × cos(pennation) over the belly's length: how much of the belly one fibre spans, along it */ span: number; /** pennation angle, degrees, where measured */ theta?: number; src: string }

/** WARD Table 3: [mass g, Lm cm, Lf cm, pennation °] */
const WARD: Record<string, [number, number, number, number]> = {
  psoas: [97.7, 24.25, 11.69, 10.6], iliacus: [113.7, 20.61, 10.66, 14.3], gmax: [547.2, 26.95, 15.69, 21.9], gmed: [273.5, 19.99, 7.33, 20.5],
  sartorius: [78.5, 44.81, 40.3, 1.3], rf: [110.6, 36.28, 7.59, 13.9], vl: [375.9, 27.34, 9.94, 18.4], vi: [171.9, 41.2, 9.93, 4.5], vm: [239.4, 43.9, 9.68, 29.6],
  gracilis: [52.5, 28.69, 22.78, 8.2], al: [74.7, 21.84, 10.82, 7.1], ab: [54.6, 15.39, 10.31, 6.1], am: [324.7, 37.9, 14.44, 15.5],
  bflh: [113.4, 34.73, 9.76, 11.6], bfsh: [59.8, 22.39, 11.03, 12.3], st: [99.7, 29.67, 19.3, 12.9], sm: [134.3, 29.34, 6.9, 15.1],
  ta: [80.1, 25.98, 6.83, 9.6], ehl: [20.9, 24.25, 7.48, 9.4], edl: [41.0, 29.0, 6.93, 10.8], pl: [57.7, 27.08, 5.08, 14.1], pb: [24.2, 23.75, 4.54, 11.5],
  mg: [113.5, 26.94, 5.1, 9.9], lg: [62.2, 22.35, 5.88, 12.0], sol: [275.8, 40.54, 4.4, 28.3], fhl: [38.9, 26.88, 5.27, 16.9], fdl: [20.3, 27.33, 4.46, 13.6], tp: [58.4, 31.03, 3.78, 13.7],
};
/** the app's muscles (./muscledata.ts keys) made of WARD's rows; two rows are combined weighted by their masses */
const FROM_WARD: Record<string, string[]> = {
  iliopsoas: ['psoas', 'iliacus'], 'gluteus-maximus': ['gmax'], 'gluteus-medius': ['gmed'], sartorius: ['sartorius'], 'rectus-femoris': ['rf'],
  'vastus-lateralis': ['vl'], 'vastus-intermedius': ['vi'], 'vastus-medialis': ['vm'], gracilis: ['gracilis'], 'adductor-longus': ['al'], 'adductor-brevis': ['ab'],
  'adductor-magnus': ['am'], 'biceps-femoris-long': ['bflh'], 'biceps-femoris-short': ['bfsh'], semitendinosus: ['st'], semimembranosus: ['sm'],
  'tibialis-anterior': ['ta'], ehl: ['ehl'], edl: ['edl'], 'fibularis-longus': ['pl'], 'fibularis-brevis': ['pb'], gastrocnemius: ['mg', 'lg'], soleus: ['sol'],
  fhl: ['fhl'], fdl: ['fdl'], 'tibialis-posterior': ['tp'],
};
/** a fibre spanning less than this share of its belly marks a pennate muscle with aponeuroses (the rule above). Drawn */
const PENNATE_SPAN_DRAWN = 0.5;
const DEG = Math.PI / 180;
function fromWard(rows: string[]) {
  const R = rows.map((r) => WARD[r]), m = R.reduce((s, r) => s + r[0], 0), w = (i: number) => R.reduce((s, r) => s + r[0] * r[i], 0) / m;
  const lm = w(1), lf = w(2), th = w(3);
  return { span: (lf * Math.cos(th * DEG)) / lm, theta: th };
}
const MEASURED: Record<string, Arch> = Object.fromEntries(Object.entries(FROM_WARD).map(([k, rows]) => {
  const { span, theta } = fromWard(rows);
  return [k, { build: span < PENNATE_SPAN_DRAWN ? 'pennate' : 'fusiform', span, theta, src: `Ward 2009 (${rows.length > 1 ? 'two rows, by mass' : 'Table 3'})` } as Arch];
}));
/** the mean span of WARD's pennate muscles: used where a muscle's own is not (archOf, below). Computed */
const PENNATE_SPANS = Object.values(MEASURED).filter((a) => a.build === 'pennate').map((a) => a.span);
const MEAN_SPAN = { pennate: PENNATE_SPANS.reduce((s, x) => s + x, 0) / PENNATE_SPANS.length };
/** the classes of muscles WARD has not measured (LIEBER, TEXTBOOK above) */
const CLASS: Record<string, [Build, string]> = {
  'deltoid-front': ['pennate', 'textbook: multipennate'], 'deltoid-middle': ['pennate', 'textbook: multipennate'], 'deltoid-back': ['pennate', 'textbook: multipennate'],
  supraspinatus: ['pennate', 'textbook'], infraspinatus: ['pennate', 'textbook'], 'teres-minor': ['pennate', 'textbook'], subscapularis: ['pennate', 'textbook: multipennate'],
  triceps: ['pennate', 'textbook'], 'gluteus-minimus': ['pennate', 'textbook'], 'pronator-teres': ['pennate', 'Lieber 1992'], fcr: ['pennate', 'textbook'], fcu: ['pennate', 'textbook'],
  ecrl: ['pennate', 'textbook'], ecrb: ['pennate', 'textbook'], ecu: ['pennate', 'textbook'], fds: ['pennate', 'textbook'], fdp: ['pennate', 'textbook'], 'fibularis-tertius': ['pennate', 'textbook'],
  biceps: ['fusiform', 'textbook'], brachialis: ['fusiform', 'textbook'], brachioradialis: ['fusiform', 'Lieber 1992'], coracobrachialis: ['fusiform', 'textbook'],
};
/**
 * A muscle's build: measured (WARD), else its class, else fusiform (a muscle of unknown build is taken to swell evenly round
 * its axis). For a fusiform muscle, and where WARD has no numbers, the span is the mean of WARD's pennate muscles: at a fixed joint
 * angle the belly shortens only as far as what is in series with its fibres stretches, and the shortening used for it
 * (./muscleaction.ts ISO_SHORT_KELP) was measured in pennate calf muscles, so it is used with the span of such muscles. A
 * fusiform muscle's fibres span its whole belly, but their shortening at a fixed angle is set by its own tendon, which no
 * opened source measured; this keeps it from being given the calf's fibre shortening over its whole length. A choice
 */
export function archOf(key: string): Arch {
  if (MEASURED[key]) return MEASURED[key].build === 'pennate' ? MEASURED[key] : { ...MEASURED[key], span: MEAN_SPAN.pennate, src: `${MEASURED[key].src}: fusiform, so the span of Ward's pennate muscles is used (below)` };
  const c = CLASS[key];
  if (c) return { build: c[0], span: MEAN_SPAN.pennate, src: `${c[1]}; the span is the mean of Ward 2009's pennate muscles` };
  return { build: 'fusiform', span: MEAN_SPAN.pennate, src: 'no source: taken as fusiform; the span the mean of Ward 2009\'s pennate muscles' };
}
export const ARCH_SRC = 'Ward et al. 2009 (lower limb, measured); Lieber et al. 1992 (brachioradialis fusiform, pronator teres pennate); the rest by their textbook build';
