/**
 * Vision, on the atlas's own eyes (the scanned eye of the Visible Human Male, HuBMAP; see README "The eyes"): two motions.
 *
 *  - `vision`, carried by the opened organ **Eye** (the right eye and its optic nerve): 01 focusing far and near (the lens
 *    rounds and the ciliary ring narrows by measured amounts, the pupil narrows, light is drawn as rays converging on the
 *    fovea); 02 the pupillary light reflex in this eye (the pupil's diameter over time follows measured means); 03 light
 *    to signal in the retina (phototransduction in words, a way down to the retina under the microscope); then the
 *    dark (the pupil widens), dark adaptation (the rod-free centre of the fovea lit for the cones, the rest of the retina
 *    for the rods), and short sight, long sight, presbyopia and astigmatism with their spectacle lenses (where the rays
 *    meet computed in the textbook's thin-lens eye).
 *  - `visualpath`, carried by the opened organ **Visual pathway** (both eyes, the optic nerves, chiasm and tracts, the
 *    lateral geniculate bodies, the oculomotor nerves and their accessory (Edinger–Westphal) nuclei, the occipital
 *    cortex round the calcarine sulcus): 04 each half of the visual field to the opposite cortex; 05 the light reflex of
 *    both pupils, direct and consensual.
 *
 *  - `eyeMoves`, carried by the opened organ **Eye movements** (both eyes with their six muscles, lids and nerves, and the
 *    brainstem nuclei): the H test by saccades timed by the main sequence, with Listing's law; convergence for near, by the
 *    angle computed from this body's eyes; the vestibulo-ocular reflex (gain 1); the corneal reflex and the blink. The globes
 *    are turned at their centres by a `limbs` track of kind 'part', their muscles stretched behind them.
 *
 * What is the atlas's and what is drawn:
 *  - every shape is the scan's; the lens, the iris and the ciliary ring are moved by displacement fields worked out
 *    here from the measured changes (a rule of this file stretches the tissue between the measured points);
 *  - drawn: the rays of light (straight segments bent at the cornea and the lens, aimed at the fovea), the fibres on the
 *    retina, the routes through the chiasm and the optic radiation, the pretectal nucleus (the atlas has none), the
 *    ciliary ganglion and the short ciliary nerves (the atlas has neither), and every speed of a signal (the dots are
 *    drawn far slower than life, and the split of a measured total between the steps is drawn).
 * The guide is in the README ("Motion of the body: vision").
 */
import type { Curve, DeformTrack, FieldTrack, KeysTrack, Limb, LimbsTrack, Motion, MotionPhase, Readout, StreamLane, StreamTrack, Track, TraceTrack, Vec3 } from '../motionspec.ts';
import { sample, through } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { dist, farthest, middle, nearest, pointsOf, resample, route, STEP_DRAWN, type Step } from './paths.ts';
import { headTurn, TURN_S_DRAWN } from './hearing.ts';
import { aqueousState } from './aqueous.ts';

// ---------------------------------------------------------------- measured values
/** Accommodation, from far (6 m) to each young subject's own near point (14.5 to 20.9 cm): lens thickness increased 0.33 mm, anterior chamber depth decreased 0.31 mm, equatorial diameter decreased 0.32 mm, ciliary ring diameter decreased 0.44 mm, "with no ... forward ciliary body movement". measured: MRI, 15 emmetropes aged 19-29 (Kasthurirangan, Markwell, Atchison and Pope 2011, J Vis 11(3):19, "MRI study of the changes in crystalline lens shape with accommodation and aging in humans", abstract; https://doi.org/10.1167/11.3.19) */
const LT_INC = 0.33e-3, ACD_DEC = 0.31e-3, EQ_DEC = 0.32e-3, CIL_DEC = 0.44e-3;
/** The near points of those subjects, metres: from 14.5 to 20.9 cm; the far target at 6 m (same source). The middle is used for the near object */
const NEAR_M = [0.145, 0.209] as const, FAR_M = 6;
/** The same changes per dioptre, by ultrasound biomicroscopy in 26 subjects aged 21-36: anterior chamber depth −0.055 mm/D, lens thickness +0.076 mm/D. measured (Ramasubramanian and Glasser 2015, J Refract Surg 31:266, "Can ultrasound biomicroscopy be used to predict accommodation accurately?", abstract; https://doi.org/10.3928/1081597X-20150319-06). Shown beside the MRI values as a check */
const ACD_PER_D = 0.055, LT_PER_D = 0.076;
/** The cornea does about two thirds of the eye's focusing. measured: "The cornea is responsible for two-thirds of the eye's refractive power" (Elsheikh et al. 2015, Eye Vis (Lond) 2:20, abstract; https://pmc.ncbi.nlm.nih.gov/articles/PMC4676159/) */
const CORNEA_SHARE = 2 / 3;
/** The pupillary light reflex, healthy adults (470 eyes, NPi-200 pupillometer): resting size 4.38 ± 0.80 mm, minimum 2.87 ± 0.49 mm, constriction 34.67 %, constriction velocity 2.74 ± 0.68 mm/s (maximum 4.16 ± 0.98), latency 0.23 ± 0.02 s, dilation velocity 1.13 ± 0.25 mm/s. measured (Rattan, Girgla, Mahajan and Prasher 2024, Indian J Ophthalmol 72:1611, "Measurement of dynamic pupillometry parameters in adult Indian population", abstract; https://pmc.ncbi.nlm.nih.gov/articles/PMC11668190/) */
const PUPIL_REST_MM = 4.38, PUPIL_MIN_MM = 2.87, PLR_LAT_S = 0.23, PLR_CV_MM_S = 2.74, PLR_DV_MM_S = 1.13;
/** The pupil in the dark: scotopic pupil diameter 5.63 ± 0.459 mm in healthy adults aged 19–40 (6.43 at 6–18, 4.95 at 41–75), automatic pupillometry after dark adaptation, 30 people per group. measured (Biçer, Zor and Küçük 2022, Indian J Ophthalmol, "Do static and dynamic pupillary parameters differ according to childhood, adulthood, and old age?", table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC9789821/). The widening runs at the dilation velocity of Rattan 2024 (above), measured after a light goes off */
export const PUPIL_DARK_MM = 5.63;
/** The pattern-reversal visual evoked potential: "a positive mid occipital peak that occurs at a mean latency of 100 ms" (Sharma, Joshi, Singh and Kumar 2015, J Clin Diagn Res 9:CC12, abstract; https://pmc.ncbi.nlm.nih.gov/articles/PMC4572953/). Taken as the time by which the signal is in the primary visual cortex */
const P100_MS = 100;
/** The pathway facts (OpenStax Anatomy and Physiology 2e, 14.2 Central Processing, CC BY-NC-SA 4.0, cited for facts only: "the axons projecting from the medial side of the retina decussate at the optic chiasm ... the left field of view of each eye is processed on the right side of the brain"; https://openstax.org/books/anatomy-and-physiology-2e/pages/14-2-central-processing); the light reflex: optic nerve to the pretectal nucleus, to "the Edinger–Westphal nuclei in the oculomotor complex in both sides of the midbrain", oculomotor nerve, ciliary ganglion, acetylcholine onto the circular fibres; "Shining light in one eye will elicit constriction of both pupils" (OpenStax A&P 2e, 16.3 The Cranial Nerve Exam; https://openstax.org/books/anatomy-and-physiology-2e/pages/16-3-the-cranial-nerve-exam). The near reflex: convergence, contraction of the ciliary muscle and pupillary constriction, efferent limb the Edinger–Westphal nucleus and the oculomotor nerve (Motlagh and Geetha, Physiology, Accommodation, StatPearls 2022, abstract, read through Europe PMC; https://www.ncbi.nlm.nih.gov/books/NBK542189/). The narrowing of the pupil at near is driven by convergence more than by accommodation (Feil, Moser and Abegg 2017, Graefes Arch Clin Exp Ophthalmol 255:2247, abstract; https://doi.org/10.1007/s00417-017-3770-2) */
const SOURCES = 'OpenStax A&P 2e 14.2 and 16.3; Motlagh and Geetha (StatPearls); Feil et al. 2017';

/** Dark adaptation (Kalloniatis and Luu, Light and Dark Adaptation, Webvision, University of Utah, opened; https://webvision.med.utah.edu/book/part-viii-psychophysics-of-vision/light-and-dark-adaptation/). measured: "After 5 to 8 minutes, a second mechanism of vision comes into play" (the rod–cone break; 7 min is used, inside that range); "The curve asymptotes to a minimum (absolute threshold) at about 10 -5 cd/m 2 after about forty minutes in the dark"; the cones mediate vision "above a certain luminance level (about 0.03 cd/m2)". The curve is shown over 45 minutes */
const DARK_BREAK_MIN = 7, DARK_FULL_MIN = 40, DARK_TOTAL_MIN = 45;
/** The threshold curve's shape: its start and the cones' plateau in log units above the final threshold, the time constants of the cone and rod branches (minutes), how long it plays on screen (seconds), and the quiet share at the end of the loop. Drawn: shaped to the measured times, not fitted to data */
const DARK_START_DRAWN = 4, DARK_CONE_PLATEAU_DRAWN = 2.6, DARK_CONE_TAU_DRAWN = 1.5, DARK_ROD_TAU_DRAWN = 8.5, DARK_SHOWN_DRAWN = 36, DARK_REST_DRAWN = 0.1;
/** Where the rods and cones are. measured: "No rods in central 200 µm"; the "central rod free area" is 400–600 µm across (Polyak 1941), 750 (Hendrickson and Youdelis 1984), 570 (Yamada 1969), 250 µm (Ahnelt et al. 1987); the fovea is 1.5 mm across from rim to rim; the macula is "3 mm of intense pigmentation, surrounded by 1 mm wide zone of less pigmentation"; "Rod acuity peak is at 5.2° or 1.5 mm from foveal center where there are 100,000 rods/mm²", and rods peak at 160,000/mm² about 5 mm from the centre; cones peak at the centre of the fovea at 96,900–281,000/mm² (mean 161,900; Curcio et al. 1987); 6.4 million cones and 110–125 million rods in all (Kolb, Facts and Figures Concerning the Human Retina, Webvision, University of Utah, opened; https://webvision.med.utah.edu/book/part-xiii-facts-and-figures-concerning-the-human-retina/) */
const ROD_FREE_UM = [250, 750] as const, FOVEA_MM = 1.5, RODS_AT_1_5MM = 100000, CONES_PEAK = 161900;
/** The lit cone spot: a disc this wide (metres, across), fading out to the second width: the middle of the measured rod-free widths. Drawn */
const ROD_FREE_DRAWN = [0.0005, 0.0009] as const;
/** How much of the cones' yellow stays on the rod-free centre once the rods have taken over (it cannot see the dimmest lights, but it is still there), and how much less blue the macula takes than the rest of the retina (fewer rods near the fovea). Drawn */
const CONE_LEFT_DRAWN = 0.3, MACULA_RODS_DRAWN = 0.8;

// ---------------------------------------------------------------- drawn choices
/** How much the pupil narrows at the near point, as a share of its diameter as scanned. Drawn: the near response narrows it (Feil 2017) by an amount not taken from a source */
const PUPIL_NEAR_SHARE_DRAWN = 0.8;
/** How far in front of the cornea the far rays begin, and where the near object is drawn, metres. Drawn: the near object is drawn much closer than the near point (15 to 21 cm), so that it fits beside the eye */
const RAY_START_DRAWN = 0.022, NEAR_OBJECT_DRAWN = 0.045;
/** The rays' offsets from the axis at the cornea, as shares of the pupil's radius, and how far behind the retina an unaccommodated near image falls (metres). Drawn */
const RAY_OFFSETS_DRAWN = [-0.85, -0.42, 0, 0.42, 0.85], BLUR_BEHIND_DRAWN = 0.0025;
/** How far the lens's movement is carried into the fluid in front of and behind it before it fades out, metres. Drawn */
const FADE_FRONT_DRAWN = 0.0012, FADE_BACK_DRAWN = 0.0010;
/** The spacing of the displacement fields' lattices, metres. Drawn: finer than the gap between the iris and the lens */
const LATTICE_DRAWN = 0.00034;
/** Where the ciliary ganglion is drawn: this far behind the back of the globe along the optic nerve, and this far to its lateral side, metres. Drawn (the atlas has no ganglion) */
const GANGLION_BEHIND_DRAWN = 0.012, GANGLION_LATERAL_DRAWN = 0.003;
/** Where the pretectal nucleus is drawn: this far in front of the middle of the superior colliculus, and this far from the midline, metres. Drawn (the atlas has no pretectal area) */
const PRETECTAL_FORWARD_DRAWN = 0.005, PRETECTAL_SIDE_DRAWN = 0.004;
/** The drawn split of the reflex's 0.23 s latency between its steps (shares, adding to 1): retina, optic nerve and tract to the pretectal nucleus, pretectal to Edinger–Westphal, oculomotor nerve to the ganglion, short ciliary nerves, the muscle's own delay. Drawn: the measured total is shared out by a rule */
const LAT_SPLIT_DRAWN = [0.22, 0.16, 0.06, 0.14, 0.08, 0.34];
/** Where the visual-field objects are drawn: this far in front of the eyes and this far to the side, metres. Drawn */
const FIELD_AHEAD_DRAWN = 0.11, FIELD_SIDE_DRAWN = 0.07;
/** How far the optic radiation is bowed out to the side, metres. Drawn (Meyer's loop and the radiation are not in the atlas) */
const RADIATION_BOW_DRAWN = 0.012;
/** Light kept on, and the whole record, in the light reflex, seconds of life. Drawn (a stimulus of our choosing); the redilation is taken to start one latency after the light goes off (drawn: the latency to dilation is not in the source) */
const LIGHT_ON_S_DRAWN = 0.4, LIGHT_OFF_S_DRAWN = 2.6, LIGHT_END_S_DRAWN = 5.2;
/** The dark state: the light goes off at this moment, the dark is held till this one, and the record ends here, seconds of life. Drawn (a stimulus of our choosing; the latency of the widening is taken equal to the light reflex's, as in the light reflex's redilation) */
const DARK_OFF_S_DRAWN = 0.5, DARK_ON_S_DRAWN = 3.4, DARK_END_S_DRAWN = 5.6;
/** The long ciliary nerves are drawn on the medial side of the globe (they run forwards between the sclera and the choroid, nasally and temporally), this far out from the sclera as a share of the globe's radius. Drawn */
const LONG_CILIARY_OUT_DRAWN = 1.04;
/** How much slower than life the light reflex is shown, and the least time each step of its latency is held on screen (seconds). Drawn */
const SLOW_LIGHT_DRAWN = 3, LAT_STEP_SHOWN_DRAWN = 2;
/** Each step of a schematic state held on screen, seconds. Drawn */
const STEP_SHOWN_DRAWN = 3.2;

// ---------------------------------------------------------------- refractive errors (state 06)
/** The textbook's eye, a single thin lens: "a lens-to-retina distance of 2.00 cm (a typical value)", so 50.0 D for distant vision; the normal near point 25 cm; "the near point ... increases with age (becoming meters for some older people)". Myopia: "The eye overconverges the nearly parallel rays from a distant object, and the rays cross in front of the retina"; a myope "whose far point is 30.0 cm" needs "−3.51 D" with "the spectacle (corrective) lens ... held 1.50 cm away from the eye". Hyperopia: a person "whose near point is 1.00 m" needs "3.24 D" to see an object at 25.0 cm. Astigmatism: "rays passing through a vertical region of the eye may focus closer than rays passing through a horizontal region"; "If an eyeglass prescription has a cylindrical correction, it is there to correct astigmatism". (OpenStax College Physics 2e, 26.1 Physics of the Eye and 26.2 Vision Correction, CC BY 4.0, cited for facts; https://openstax.org/books/college-physics-2e/pages/26-2-vision-correction, opened) */
const EYE_DI_M = 0.02, NEAR_NORMAL_M = 0.25, SPECT_M = 0.015, MYOPE_FAR_M = 0.30, MYOPE_LENS_D = -3.51, HYPER_NEAR_M = 1.0, HYPER_LENS_D = 3.24;
/** Accommodation measured objectively, binocular: 3.8 ± 0.9 D at 30–39 years, 0.1 ± 0.4 D over 50. measured (Hammer, Heggemann and Auffarth 2023, Ophthalmol Sci 3:100309, dynamic stimulation aberrometry, 91 patients, abstract read through Europe PMC; https://doi.org/10.1016/j.xops.2023.100309). The speed and accuracy of accommodation hold "until the age of about 40, when the amplitude falls below that needed for normal near work" (Charman 2008, Clin Exp Optom 91:207, abstract; https://doi.org/10.1111/j.1444-0938.2008.00256.x) */
const ACC_30S_D = 3.8, ACC_OVER50_D = 0.1, PRESBYOPIA_AGE = 40;
/** The astigmatism shown: one meridian this many dioptres too strong. Drawn (a moderate value; no source) */
const CYL_D_DRAWN = 1.5;
/** The spectacle lens as drawn: its half-height, its thickness at the thin and the thick part (metres), and how many dots outline it. Drawn */
const SPECT_HALF_DRAWN = 0.007, SPECT_THIN_DRAWN = 0.0006, SPECT_THICK_DRAWN = 0.0024, SPECT_DOTS_DRAWN = 18;

// ---------------------------------------------------------------- colours
const LIGHT: Vec3 = [1, 0.93, 0.55], BLUR: Vec3 = [1, 0.45, 0.3], AFF: Vec3 = [0.3, 0.85, 1], PARA: Vec3 = [0.45, 1, 0.55], SYMP: Vec3 = [1, 0.5, 0.18];
const LEFT_FIELD: Vec3 = [0.35, 0.7, 1], RIGHT_FIELD: Vec3 = [1, 0.62, 0.2];
type Rgba = [number, number, number, number];
const N = 160;

// ---------------------------------------------------------------- small vector helpers
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3, fb: Vec3 = [0, 0, 1]): Vec3 => { const l = len(a); return l > 1e-12 ? mul(a, 1 / l) : fb; };
const lerp = (a: Vec3, b: Vec3, u: number): Vec3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
const fmt = (v: number, d = 0) => v.toFixed(d);
const fin = (v: number, fb: number) => (Number.isFinite(v) ? v : fb);

/** a lattice over a box, the move of each point worked out by `f` (x fastest, then y, then z) */
export function lattice(box: [Vec3, Vec3], f: (p: Vec3) => Vec3): { box: [Vec3, Vec3]; dims: [number, number, number]; values: Float32Array } {
  const size = sub(box[1], box[0]);
  const dims = size.map((s) => Math.max(4, Math.min(64, Math.round(s / LATTICE_DRAWN) + 1))) as [number, number, number];
  const values = new Float32Array(dims[0] * dims[1] * dims[2] * 3);
  let k = 0;
  for (let z = 0; z < dims[2]; z++) for (let y = 0; y < dims[1]; y++) for (let x = 0; x < dims[0]; x++) {
    const p: Vec3 = [box[0][0] + (size[0] * x) / (dims[0] - 1), box[0][1] + (size[1] * y) / (dims[1] - 1), box[0][2] + (size[2] * z) / (dims[2] - 1)];
    const v = f(p);
    values[k++] = fin(v[0], 0); values[k++] = fin(v[1], 0); values[k++] = fin(v[2], 0);
  }
  return { box, dims, values };
}

/** one stretch of a signal's line, shown from t0 to t1 */
const pulseLane = (pts: Vec3[], runs: [number, number][], train = 4, trail = 0.004, colors?: Vec3[]): StreamLane | null => {
  if (pts.length < 2) return null;
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.max(1e-6, dist(pts[i], pts[i - 1])));
  const ok = runs.filter((r) => r[1] > r[0] && r[0] >= 0 && r[1] <= 1);
  return ok.length ? { points: pts, times: cum, pulses: ok, train, trail, ...(colors ? { colors } : {}) } : null;
};
const lanes = (l: (StreamLane | null)[]) => l.filter((x): x is StreamLane => !!x);
/** a colour over a part, on between moments of t (a lit nucleus, a contracting muscle) */
const litColours = (on: (t: number) => number, c: Vec3, a = 0.85): Rgba[] => Array.from({ length: N }, (_, k) => [c[0], c[1], c[2], a * clamp(on(k / (N - 1)))] as Rgba);
const window_ = (t0: number, t1: number, ramp = 0.02) => (t: number) => smooth((t - t0) / ramp) * (1 - smooth((t - t1) / ramp));

// ---------------------------------------------------------------- one eye, measured from its meshes
export interface Eye {
  side: 'l' | 'r';
  /** the middle of the lens, the optical axis (towards the cornea), two directions across it (e1 towards the body's left) */
  c: Vec3; a: Vec3; e1: Vec3; e2: Vec3;
  /** the lens: its front and back half-thickness along the axis and its radius; the front of the cornea on the axis (all from c, metres) */
  uf: number; ub: number; R: number; corneaU: number;
  /** the pupil's radius in the scan, the root of the iris, the inner edge of the ciliary ring and its outer edge at the sclera */
  r0: number; R1: number; Rc: number; Rs: number;
  /** the fovea, the optic disc, the globe's middle and radius */
  fovea: Vec3; disc: Vec3; globe: Vec3; Rg: number;
  /** a point at the axial distance u and the offset h along e1 (and k along e2) */
  at(u: number, h: number, k?: number): Vec3;
  /** u, r and the direction out from the axis, for a point */
  cyl(p: Vec3): { u: number; r: number; out: Vec3 };
  /** the front and back of the lens at a radius (u from c) */
  front(r: number): number; back(r: number): number;
}
function measureEye(P: (ref: string) => Float32Array, side: 'l' | 'r'): Eye | null {
  const s = `@${side}`;
  const L = P(`Lens${s}`), Co = P(`Cornea${s}`), Fo = P(`Fovea centralis${s}`), Ir = P(`Iris${s}`), Ci = P(`Ciliary muscle${s}`), Sc = P(`Sclera${s}`), Di = P(`Optic disc${s}`);
  if ([L, Co, Fo, Ir].some((q) => q.length < 6)) return null;
  const c = middle(L), fovea = middle(Fo);
  const a = unit(sub(c, fovea), unit(sub(middle(Co), c)));
  const e1 = unit(cross([0, 1, 0], a), [1, 0, 0]), e2 = cross(a, e1);
  const cyl = (p: Vec3) => { const d = sub(p, c), u = dot(d, a), radial = sub(d, mul(a, u)), r = len(radial); return { u, r, out: r > 1e-9 ? mul(radial, 1 / r) : e1 }; };
  const range = (Q: Float32Array, f: (p: Vec3) => number) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < Q.length; i += 3) { const v = f([Q[i], Q[i + 1], Q[i + 2]]); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; };
  const [lu0, lu1] = range(L, (p) => cyl(p).u), [, lr1] = range(L, (p) => cyl(p).r);
  const uf = clamp(lu1, 0.0012, 0.003), ub = clamp(-lu0, 0.0012, 0.003), R = clamp(lr1, 0.0032, 0.0052);
  const [, cu1] = range(Co, (p) => cyl(p).u);
  const [ir0, ir1] = range(Ir, (p) => cyl(p).r);
  const r0 = clamp(ir0, 0.0010, 0.0028), R1 = clamp(ir1, r0 + 0.002, 0.0064);
  const [ci0, ci1] = Ci.length >= 6 ? range(Ci, (p) => cyl(p).r) : [R1 - 0.0006, R1 + 0.0024];
  const Rc = clamp(ci0, R + 0.0004, R1 + 0.0006), Rs = clamp(ci1, Rc + 0.0015, Rc + 0.004);
  const globe = Sc.length >= 6 ? middle(Sc) : add(c, mul(a, -0.011));
  let Rg = 0; if (Sc.length >= 6) { let n = 0; for (let i = 0; i < Sc.length; i += 3) { Rg += dist([Sc[i], Sc[i + 1], Sc[i + 2]], globe); n++; } Rg /= n; } else Rg = 0.012;
  return {
    side, c, a, e1, e2, uf, ub, R, corneaU: clamp(cu1, uf + 0.0015, 0.007), r0, R1, Rc, Rs, fovea, disc: Di.length >= 6 ? middle(Di) : fovea, globe, Rg: clamp(Rg, 0.009, 0.014),
    at: (u, h, k = 0) => add(add(c, mul(a, u)), add(mul(e1, h), mul(e2, k))),
    cyl,
    front: (r) => uf * Math.sqrt(Math.max(0, 1 - (r / R) ** 2)),
    back: (r) => -ub * Math.sqrt(Math.max(0, 1 - (r / R) ** 2)),
  };
}

/** The sphincter pupillae: a ring of smooth muscle round the pupil's edge, about 0.75 to 1 mm wide (textbook anatomy, as given by the neurology review of this model; the scanned iris has no separate sphincter or dilator). Drawn: its width, and its place as a band on the scanned iris */
const SPHINCTER_W_DRAWN = 0.0009;
/** the sphincter, lit on the scanned iris: everything of the iris within SPHINCTER_W_DRAWN of the pupil's edge as built (a colour about a point on the axis in the iris's plane, fading out just beyond) */
const sphincter = (E: Eye, on: (t: number) => number): DeformTrack => ({ kind: 'deform', part: `Iris@${E.side}`, mode: 'colour', origin: E.at(E.uf * 0.85, 0), about: 'point', length: 0.008, fade: [E.r0 + SPHINCTER_W_DRAWN * 0.8, E.r0 + SPHINCTER_W_DRAWN * 1.3], colors: litColours(on, PARA, 0.75), glow: 0.35 });
/** an eye's lateral side, across its own axis (e1 is towards the body's left: the right eye's lateral side is the other way): the one rule by which the ciliary ganglion and the short ciliary nerves are placed, in every state */
const lateralOf = (E: Eye): Vec3 => mul(E.e1, E.side === 'r' ? -1 : 1);
/** The light reflex's clock: life (seconds) to t, with each step of the latency held on screen for at least LAT_STEP_SHOWN_DRAWN, and the pupil's diameter over t */
function lightClock() {
  const life = LIGHT_END_S_DRAWN, on = LIGHT_ON_S_DRAWN, off = LIGHT_OFF_S_DRAWN;
  const drop = (PUPIL_REST_MM - PUPIL_MIN_MM) / PLR_CV_MM_S, rise = (PUPIL_REST_MM - PUPIL_MIN_MM) / PLR_DV_MM_S;
  const c0 = on + PLR_LAT_S, c1 = c0 + drop, d0 = off + PLR_LAT_S, d1 = Math.min(life - 0.05, d0 + rise);
  const diam = (s: number) => (s < c0 ? PUPIL_REST_MM : s < c1 ? PUPIL_REST_MM - PLR_CV_MM_S * (s - c0) : s < d0 ? PUPIL_MIN_MM : s < d1 ? PUPIL_MIN_MM + PLR_DV_MM_S * (s - d0) : PUPIL_REST_MM);
  const cum = [0]; for (const f of LAT_SPLIT_DRAWN) cum.push(cum[cum.length - 1] + f * PLR_LAT_S);
  const knots: [number, number][] = [[0, 0]];
  const to = (s: number, least = 0) => { const [s0, k0] = knots[knots.length - 1]; knots.push([s, k0 + Math.max(least, (s - s0) * SLOW_LIGHT_DRAWN)]); };
  to(on); for (let i = 1; i < cum.length; i++) to(on + cum[i], LAT_STEP_SHOWN_DRAWN); to(life);
  const shown = knots[knots.length - 1][1];
  const map = (x: number, a: 0 | 1, b: 0 | 1) => { for (let i = 1; i < knots.length; i++) if (x <= knots[i][a] || i === knots.length - 1) { const [p, q] = [knots[i - 1], knots[i]], w = q[a] - p[a]; return p[b] + (w > 0 ? clamp((x - p[a]) / w) : 0) * (q[b] - p[b]); } return x; };
  const tOf = (s: number) => map(s, 0, 1) / shown, lifeAt = (t: number) => map(t * shown, 1, 0);
  return { life, on, off, c0, d0, cum, shown, tOf, lifeAt, D: sample((t) => diam(lifeAt(t)), N) };
}
/** the box (body frame) of a stretch of an eye's axis, as wide as `rMax` all round */
export function cylBox(E: Eye, u0: number, u1: number, rMax: number): [Vec3, Vec3] {
  const p0 = E.at(u0, 0), p1 = E.at(u1, 0), lo: Vec3 = [0, 0, 0], hi: Vec3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) { const w = rMax * Math.sqrt(Math.max(0, 1 - E.a[i] ** 2)) + 0.0002; lo[i] = Math.min(p0[i], p1[i]) - w; hi[i] = Math.max(p0[i], p1[i]) + w; }
  return [lo, hi];
}

/**
 * The lens's change from far to near, as a field over everything but the iris and the ciliary body: the front half of the
 * lens stretched forwards so that its front moves by the measured decrease of the anterior chamber, the back half so that
 * its back moves by the rest of the measured thickening, the whole lens drawn in to the measured equatorial diameter;
 * the fluid against it and the zonular fibres follow, fading out (drawn rule between the measured points).
 */
function lensField(E: Eye): FieldTrack {
  const kF = ACD_DEC / E.uf, kB = (LT_INC - ACD_DEC) / E.ub, eq = EQ_DEC / 2, cil = CIL_DEC / 2;
  const band = (u: number) => smooth((u + E.ub + 0.0007) / 0.0007) * (1 - smooth((u - 0.0006) / 0.0005));   // (the zonular fibres' slab, round the lens's equator)
  const ring = (r: number) => (r <= E.R ? (eq * r) / E.R : r <= E.Rc ? eq + ((cil - eq) * (r - E.R)) / Math.max(1e-6, E.Rc - E.R) : cil * (1 - smooth((r - E.Rc) / Math.max(1e-6, E.Rs - E.Rc))));
  const f = (p: Vec3): Vec3 => {
    const { u, r, out } = E.cyl(p);
    let du = 0, dr = 0;
    if (r < E.R) {
      const fu = E.front(r), bu = E.back(r);
      if (u >= bu && u <= fu) { du = u >= 0 ? u * kF : u * kB; dr = (eq * r) / E.R; }
      else if (u > fu) { du = fu * kF * (1 - smooth((u - fu) / FADE_FRONT_DRAWN)); dr = ((eq * r) / E.R) * (1 - smooth((u - fu) / FADE_FRONT_DRAWN)); }
      else { du = bu * kB * (1 - smooth((bu - u) / FADE_BACK_DRAWN)); dr = ((eq * r) / E.R) * (1 - smooth((bu - u) / FADE_BACK_DRAWN)); }
      dr = Math.max(dr, ring(r) * band(u) * smooth((r - E.R * 0.8) / (E.R * 0.2)));
    } else dr = ring(r) * band(u);
    return add(mul(E.a, du), mul(out, -dr));
  };
  const L = lattice(cylBox(E, -E.ub - 0.0016, E.uf + FADE_FRONT_DRAWN + 0.0004, E.Rs + 0.0005), f);
  return { kind: 'field', box: L.box, dims: L.dims, values: L.values, curve: [0, 1], except: ['iris', 'bone', 'skin', 'skin_in'] };
}
/**
 * The iris and the ciliary body (one class of tissue in this atlas): the pupil's edge moved in by 1 (metres, times the
 * curve), the iris stretched evenly between it and its root, which stays; with `near`, also the ciliary ring drawn in by
 * the measured amount and the iris carried forwards on the lens's front.
 */
function irisField(E: Eye, near: boolean): FieldTrack {
  const span = Math.max(1e-6, E.R1 - E.r0), cil = CIL_DEC / 2, kF = ACD_DEC / E.uf;
  const f = (p: Vec3): Vec3 => {
    const { u, r, out } = E.cyl(p);
    const slab = smooth((u + 0.0006) / 0.0006) * (1 - smooth((u - E.uf - 0.0004) / 0.0006));
    let dr = clamp((E.R1 - r) / span) * slab, du = 0;
    if (near) {
      dr *= E.r0 * (1 - PUPIL_NEAR_SHARE_DRAWN);                                      // (the pupil's edge moves in this far, metres, at full accommodation)
      const ringBand = smooth((u + E.ub * 0.8) / 0.0006) * (1 - smooth((u - E.uf * 0.7) / 0.0006));
      const ring = r < E.Rc - 0.0006 ? 0 : r < E.Rc ? cil * smooth((r - E.Rc + 0.0006) / 0.0006) : cil * (1 - smooth((r - E.Rc) / Math.max(1e-6, E.Rs - E.Rc)));
      dr += ring * ringBand;
      du = r < E.R ? E.front(r) * kF * (1 - smooth((r - E.R * 0.75) / (E.R * 0.3))) * slab : 0;
    }
    return add(mul(out, -dr), mul(E.a, du));
  };
  const L = lattice(cylBox(E, near ? -E.ub - 0.0012 : -0.0012, E.uf + 0.0016, (near ? E.Rs : E.R1) + 0.0005), f);
  return { kind: 'field', box: L.box, dims: L.dims, values: L.values, curve: [0, 1], only: ['iris'] };
}

/** a ray of light: from where it starts, bent at the cornea and at the front and back of the lens, to where it ends */
function ray(E: Eye, start: Vec3, h: number, k: number, end: Vec3, lensShare = 1): Vec3[] {
  return resample([start, ...bends(E, h, k, lensShare), end], STEP_DRAWN / 4);
}
/** where a ray is bent: at the cornea, and at the front and back of the lens */
function bends(E: Eye, h: number, k: number, lensShare = 1): [Vec3, Vec3, Vec3] {
  const cu = E.corneaU - (h * h + k * k) / (2 * 0.0078);                                   // (the front of the cornea: a sphere of 7.8 mm radius, drawn)
  const C = E.at(cu, h, k);
  const rL = Math.hypot(h, k) * 0.9 * lensShare;
  const Lf = E.at(E.front(rL), h * 0.9 * lensShare, k * 0.9 * lensShare), Lb = E.at(E.back(rL * 0.85), h * 0.78 * lensShare, k * 0.78 * lensShare);
  return [C, Lf, Lb];
}

// ================================================================ the eye on its own (organ: Eye)
function buildEye(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 6000);
  const E = measureEye(P, 'r');
  if (!E) return null;
  const states: BodyState[] = [];
  const pupilR = E.r0, fovea = E.fovea;
  const nearD = 2 / (NEAR_M[0] + NEAR_M[1]), farD = 1 / FAR_M;
  const sclera = ['Sclera@r', 'Choroid@r', 'Retina@r'];
  /** the tear apparatus and the eyeball's sling, filed under the eye in the atlas: taken away in the cutaway */
  const TEAR = ['Lacrimal gland@r', 'Lacrimal canaliculus@r', 'Lacrimal sac@r', 'Nasolacrimal duct@r', 'Suspensory ligament of eyeball@r'];
  /** cut in half in the cutaway (each costs a shader slot) */
  const CUT_HALF = ['Iris@r', 'Ciliary body@r', 'Ciliary muscle@r', 'Ciliary processes@r', 'Zonular fibres@r'];

  // ---------------------------------------------------------------- 01 focusing far and near
  {
    // t: far (0–0.2), a near object with the lens still flat (0.2–0.38), accommodating (0.38–0.52), near in focus (0.52–0.76), relaxing (0.76–0.88), far
    const T = { near: 0.2, acc0: 0.38, acc1: 0.52, rel0: 0.76, rel1: 0.88 };
    const acc = through([[0, 0], [T.acc0, 0], [T.acc1, 1], [T.rel0, 1], [T.rel1, 0], [1, 0]], N);
    const far = E.at(E.corneaU + RAY_START_DRAWN, 0), nearObj = E.at(E.corneaU + NEAR_OBJECT_DRAWN, 0);
    const behind = sub(fovea, mul(E.a, BLUR_BEHIND_DRAWN));
    /** where a ray aimed at a point behind the retina crosses the plane of the fovea (the blur circle) */
    const onRetina = (Lb: Vec3, aim: Vec3): Vec3 => { const d = sub(aim, Lb), s = dot(sub(fovea, Lb), E.a) / (dot(d, E.a) || -1e-9); return add(Lb, mul(d, clamp(s, 0, 1))); };
    const farRays: Vec3[][] = [], blurRays: Vec3[][] = [], nearRays: Vec3[][] = [];
    for (const o of RAY_OFFSETS_DRAWN) for (const [hh, kk] of [[o, 0], [0, o]] as [number, number][]) {
      if (o === 0 && kk !== 0) continue;
      const h = hh * pupilR, k = kk * pupilR;
      farRays.push(ray(E, add(far, add(mul(E.e1, h), mul(E.e2, k))), h, k, fovea));
      const nb = ray(E, nearObj, h, k, behind), lb = nb[nb.length - 2] ?? nb[0];
      const cut = nb.slice(0, -1); cut.push(onRetina(lb, behind));
      blurRays.push(resample(cut, STEP_DRAWN / 4));
      nearRays.push(ray(E, nearObj, h * 0.85, k * 0.85, fovea));
    }
    const every = 0.012, life = 0.05;
    const runs = (t0: number, t1: number): [number, number][] => { const r: [number, number][] = []; for (let t = t0; t + life <= t1 + 1e-9; t += every) r.push([t, t + life]); return r; };
    const streams: StreamTrack[] = [
      { kind: 'stream', name: 'Light from a far object', colors: [LIGHT], radius: 0.00018, minPx: 5, brightness: 1.5, lanes: lanes(farRays.map((p) => pulseLane(p, [...runs(0, T.near), ...runs(T.rel1, 1)], 3, 0.003))) },
      { kind: 'stream', name: 'Light from a near object, focused behind the retina', colors: [BLUR], radius: 0.00018, minPx: 5, brightness: 1.5, lanes: lanes(blurRays.map((p) => pulseLane(p, runs(T.near, T.acc0 + 0.06), 3, 0.003))) },
      { kind: 'stream', name: 'Light from a near object, focused on the fovea', colors: [LIGHT], radius: 0.00018, minPx: 5, brightness: 1.5, lanes: lanes(nearRays.map((p) => pulseLane(p, runs(T.acc0 + 0.08, T.rel0 + 0.04), 3, 0.003))) },
    ];
    const pupilMm = sample((t) => E.r0 * 2000 * (1 - (1 - PUPIL_NEAR_SHARE_DRAWN) * acc[Math.round(t * (N - 1))]), N);
    const dioptres = sample((t) => farD + (nearD - farD) * acc[Math.round(t * (N - 1))], N);
    const lensT = sample((t) => (E.uf + E.ub + LT_INC * acc[Math.round(t * (N - 1))]) * 1000, N);
    const lensField_ = lensField(E), iris = irisField(E, true);
    iris.curve = acc; lensField_.curve = acc;
    // a cutaway: the coats and the tear apparatus taken away, and the lateral half of the iris, the ciliary body and the zonular fibres (keyed pieces drawn into a point), so that the lens is seen in profile
    const hide: KeysTrack[] = [...sclera, ...TEAR].map((part) => ({ kind: 'keys', part, keys: [{ at: 0, show: false }] }));
    const lateral = E.side === 'r' ? -1 : 1, half: [Vec3, Vec3] = [[E.c[0] + Math.min(0, lateral * 0.02), E.c[1] - 0.02, E.c[2] - 0.02], [E.c[0] + Math.max(0, lateral * 0.02), E.c[1] + 0.02, E.c[2] + 0.02]];
    const cut: KeysTrack[] = CUT_HALF.map((part) => ({ kind: 'keys', part, within: half, keys: [{ at: 0, show: false }] }));
    const anterior: [Vec3, Vec3] = cylBox(E, -E.ub - 0.003, E.corneaU + 0.004, E.Rs + 0.001);
    const whole: [Vec3, Vec3] = [[Math.min(anterior[0][0], fovea[0] - 0.004), Math.min(anterior[0][1], fovea[1] - 0.004), Math.min(anterior[0][2], fovea[2] - 0.002)], [Math.max(anterior[1][0], fovea[0] + 0.004), Math.max(anterior[1][1], fovea[1] + 0.004), Math.max(anterior[1][2], nearObj[2] + 0.002)]];
    const side: Vec3 = add(mul(E.e1, E.side === 'r' ? -1 : 1), [0, 0.12, 0]);   // (from the lateral side, square to the axis)
    const tracks: Track[] = [
      lensField_, iris, ...hide, ...cut,
      { kind: 'deform', part: 'Ciliary muscle@r', mode: 'colour', origin: E.c, colors: litColours((t) => acc[Math.round(t * (N - 1))], PARA, 0.8), glow: 0.5 } as DeformTrack,
      ...streams,
      { kind: 'readout', items: [
        { label: 'Looking at', unit: 'm', values: sample((t) => (t < T.near || t >= T.rel1 ? FAR_M : (NEAR_M[0] + NEAR_M[1]) / 2), N), digits: 2 },
        { label: 'Accommodation', unit: 'D', values: dioptres, digits: 1 },
        { label: 'Lens thickness', unit: 'mm', values: lensT, digits: 2 },
        { label: 'Pupil', unit: 'mm', values: pupilMm, digits: 1 },
        { label: 'Lens thicker by', unit: 'mm', text: fmt(LT_INC * 1000, 2) },
        { label: 'Chamber shallower by', unit: 'mm', text: fmt(ACD_DEC * 1000, 2) },
        { label: 'Lens narrower by', unit: 'mm', text: fmt(EQ_DEC * 1000, 2) },
        { label: 'Ciliary ring narrower', unit: 'mm', text: fmt(CIL_DEC * 1000, 2) },
        { label: 'Per D, ultrasound', unit: 'mm/D', text: `+${LT_PER_D}/−${ACD_PER_D}` },
        { label: 'Cornea\'s share', unit: '', text: `about ${Math.round(CORNEA_SHARE * 3)}/3` },
      ], note: `The lens, the anterior chamber and the ciliary ring change by the MRI measurements of young eyes looking from 6 m to their own near points (${fmt(NEAR_M[0] * 100, 1)}–${NEAR_M[1] * 100} cm; Kasthurirangan 2011), applied to this scanned lens (${fmt((E.uf + E.ub) * 1000, 1)} mm thick, ${fmt(E.R * 2000, 1)} mm across as scanned); the per-dioptre values (Ramasubramanian and Glasser 2015) are of the same order. Accommodation is 1/distance. The pupil starts as scanned and its narrowing at near is drawn.` },
    ];
    states.push({ key: 'focus', name: 'Focusing near and far', motion: {
      kind: 'schematic', seconds: 24, shown: 24, loop: true, uneven: true, span: 'Looking at something far away, then at something near, then far again',
      scale: 'The glance itself is drawn at about its real pace; the light is not: it crosses the eye in well under a billionth of a second, so each dot is a ray drawn far slower than light. How fast the lens changes in life is not taken from a source here.',
      note: `A cutaway: the coats of the eye (sclera, choroid, retina) and the tear glands and ducts are taken away, and the lateral half of the iris, ciliary body and zonular fibres, so that the lens is seen in profile from the side; the fovea, the macula and the optic disc are left in place. The lens, iris and ciliary ring move by measured amounts, stretched between them by a drawn rule; the rays are drawn as straight lines bent at the cornea and the lens and aimed at the fovea, not traced through the eye's real optics. The near object is drawn ${NEAR_OBJECT_DRAWN * 100} cm from the eye; the real near points were ${fmt(NEAR_M[0] * 100, 1)}–${NEAR_M[1] * 100} cm.`,
      phases: [
        { at: 0, name: 'Far: light arrives parallel', text: `Light from a far object arrives as parallel rays. The cornea bends it most (about ${Math.round(CORNEA_SHARE * 3)}/3 of the eye's focusing power); the lens adds the rest, and the rays meet on the fovea. The ciliary muscle is relaxed, so the zonular fibres are taut and pull the lens flat.`, frame: whole, from: side },
        { at: T.near, name: 'A near object: the image falls behind the retina', text: 'Rays from a near object spread apart as they arrive. With the lens still flat, they would meet behind the retina, so the spot on the retina is a blur (red).', frame: whole, from: side },
        { at: T.acc0, name: 'Accommodation: the ciliary muscle contracts', text: `The blur drives the near reflex (cortex, then the midbrain). Parasympathetic fibres from the Edinger–Westphal nucleus run in the oculomotor nerve (III) to the ciliary ganglion, and the short ciliary nerves make the ciliary muscle contract (green). Its ring narrows (by ${fmt(CIL_DEC * 1000, 2)} mm measured), the zonular fibres go slack, and the elastic lens rounds up.`, frame: anterior, from: side, look: ['Lens@r', 'Ciliary muscle@r'] },
        { at: T.acc1, name: 'Near: in focus, pupil narrowed', text: `The rounder lens bends light more (about ${fmt(nearD, 1)} dioptres of accommodation for a near point at ${fmt((NEAR_M[0] + NEAR_M[1]) * 50, 0)} cm): the lens is ${fmt(LT_INC * 1000, 2)} mm thicker, its front ${fmt(ACD_DEC * 1000, 2)} mm further forwards, and the rays meet on the fovea again. The two eyes also turn in (convergence) and the pupils narrow: the near triad.`, frame: whole, from: side },
        { at: T.rel0, name: 'Far again: the muscle relaxes', text: 'The ciliary muscle relaxes, the ring widens, the zonular fibres tighten and pull the lens flat; the pupil widens. With age the lens stiffens and can no longer round up (presbyopia).', frame: anterior, from: side },
      ],
      tracks,
    } });
  }

  // ---------------------------------------------------------------- 02 the pupillary light reflex, this eye
  {
    const K = lightClock(), { life, tOf, lifeAt, on, off, c0, d0, D, cum } = K;
    const iris = irisField(E, false);
    iris.curve = D.map((d) => E.r0 - d / 2000);                       // (the pupil's edge moved in from where it was scanned, metres)
    const disc = E.disc;
    const nerve = route(P, [{ at: disc }, { tube: 'Optic nerve (II)@r' }]);
    const nervePts = nerve ? nerve.pts : [disc];
    const back = sub(E.globe, mul(E.a, E.Rg));
    // the ciliary ganglion (drawn) beside the nerve behind the eye, and the short ciliary nerves forwards round the globe to the iris
    const behindPt = nervePts.find((q) => dist(q, back) > GANGLION_BEHIND_DRAWN) ?? nervePts[nervePts.length - 1];
    const lateral = lateralOf(E);
    const ganglion = add(behindPt, mul(lateral, GANGLION_LATERAL_DRAWN));
    const arc: Vec3[] = [];
    for (let i = 0; i <= 24; i++) { const s = i / 24, ang = Math.PI * (0.92 - 0.62 * s), d = add(mul(E.a, Math.cos(ang)), mul(lateral, Math.sin(ang))); arc.push(add(E.globe, mul(d, E.Rg * 1.04))); }
    const irisEdge = E.at(E.uf * 0.8, 0).map((v, i) => v + lateral[i] * (E.r0 + 0.0008)) as Vec3;
    const shortCiliary = resample([ganglion, ...arc, irisEdge], STEP_DRAWN / 2);
    const frontRay = (h: number) => ray(E, E.at(E.corneaU + RAY_START_DRAWN, h), h, 0, fovea);
    // the steps of the latency, drawn
    const at = (s: number) => tOf(on + s);
    const tracks: Track[] = [
      iris, ...TEAR.map((part): KeysTrack => ({ kind: 'keys', part, keys: [{ at: 0, show: false }] })),
      { kind: 'stream', name: 'Light shone into the eye', colors: [LIGHT], radius: 0.0002, minPx: 5, brightness: 1.5, lanes: lanes([-0.7, 0, 0.7].map((h) => { const r: [number, number][] = []; for (let s = on; s + 0.1 < off; s += 0.15) r.push([tOf(s), tOf(s + 0.1)]); return pulseLane(frontRay(h * E.r0), r, 2, 0.002); })) },
      { kind: 'stream', name: 'Afferent: retina, optic nerve (II)', colors: [AFF], radius: 0.0006, minPx: 7, brightness: 1.4, lanes: lanes([pulseLane(resample([fovea, disc], STEP_DRAWN / 4), [[at(0), at(cum[1])]]), pulseLane(nervePts, [[at(cum[1]), at(cum[2])]], 5, 0.004)]) },
      { kind: 'stream', name: 'Efferent: short ciliary nerves (parasympathetic)', colors: [PARA], radius: 0.0006, minPx: 7, brightness: 1.4, lanes: lanes([pulseLane(shortCiliary, [[at(cum[4]), at(cum[5])]], 5, 0.004)]) },
      { kind: 'deform', part: 'Retina@r', mode: 'colour', origin: fovea, about: 'point', length: 0.004, fade: [0.0015, 0.004], colors: litColours((t) => (t >= tOf(on) && t < tOf(off) ? 1 : 0), LIGHT, 0.9), glow: 0.9 } as DeformTrack,
      sphincter(E, (t) => { const s = lifeAt(t); return s >= c0 - 0.05 && s < d0 ? 1 : 0; }),
      { kind: 'trace', title: 'Pupil diameter (this eye)', x: { label: 'On screen (the latency drawn longer)', unit: 's', min: 0, max: +K.shown.toFixed(1) }, y: { label: 'diameter', unit: 'mm', min: 2, max: 5 }, height: 84, drawn: true,
        series: [{ name: 'Pupil', color: '#7fe08a', values: D }, { name: 'Light', color: '#f5e08a', values: sample((t) => (lifeAt(t) >= on && lifeAt(t) < off ? 4.85 : 2.05), N) }],
        marks: [{ y: PUPIL_REST_MM, label: `${PUPIL_REST_MM} rest` }, { y: PUPIL_MIN_MM, label: `${PUPIL_MIN_MM} min` }], times: [{ x: +(tOf(on) * K.shown).toFixed(2), label: 'light on' }, { x: +(tOf(c0) * K.shown).toFixed(2), label: 'starts' }, { x: +(tOf(off) * K.shown).toFixed(2), label: 'off' }] } as TraceTrack,
      { kind: 'readout', items: [
        { label: 'Pupil', unit: 'mm', values: D, digits: 2 },
        { label: 'Time', unit: 's', values: sample((t) => lifeAt(t), N), digits: 2 },
        { label: 'Latency', unit: 's', text: String(PLR_LAT_S) },
        { label: 'Constriction velocity', unit: 'mm/s', text: String(PLR_CV_MM_S) },
        { label: 'Dilation velocity', unit: 'mm/s', text: String(PLR_DV_MM_S) },
        { label: 'Narrowed by', unit: '%', text: fmt(((PUPIL_REST_MM - PUPIL_MIN_MM) / PUPIL_REST_MM) * 100, 1) },
      ], note: `Pupil sizes, latency and speeds: means of 470 healthy eyes (Rattan et al. 2024). The curve runs straight between them at the mean velocities; the light's timing and the start of redilation one latency after it goes off are drawn. The scanned pupil is ${fmt(E.r0 * 2000, 1)} mm across; the iris is stretched evenly between its edge and its root to the size of the moment.` },
    ];
    const front: Vec3 = [-0.35, 0.15, 1];
    const eyeBox: [Vec3, Vec3] = cylBox(E, -0.02, E.corneaU + 0.003, 0.013);
    const phases: MotionPhase[] = [
      { at: 0, name: 'Dim: the pupil at rest', text: `In ordinary light the pupil is about ${PUPIL_REST_MM} mm across: a balance between the sphincter pupillae (a ring of circular fibres at the pupil's edge, parasympathetic, acetylcholine on M3 receptors; drawn as a green band when it contracts) and the dilator pupillae (radial fibres behind it, sympathetic, noradrenaline on α1 receptors). So atropine-like drugs and α1 agonists both widen the pupil, and a broken sympathetic chain (Horner syndrome) leaves a small pupil.`, from: front },
      { at: tOf(on), name: 'Light on: the afferent limb', text: 'Light reaches the retina. Photoreceptors and the light-sensitive (melanopsin) ganglion cells send the signal out through the optic disc along the optic nerve (II): the afferent limb.', frame: eyeBox, from: [-0.8, 0.3, 0.6] },
      { at: at(cum[2]), name: 'Midbrain: pretectal and Edinger–Westphal nuclei', text: 'Out of view here (open Visual pathway to see it): the fibres reach the pretectal nucleus of the midbrain, which signals the Edinger–Westphal nuclei on both sides. Their preganglionic parasympathetic fibres run in the oculomotor nerve (III) to the ciliary ganglion behind the eye.' },
      { at: at(cum[4]), name: 'Efferent: short ciliary nerves to the iris', text: 'From the ciliary ganglion the short ciliary nerves run forwards round the globe to the iris and release acetylcholine onto the muscarinic receptors of the sphincter pupillae.', frame: eyeBox, from: [-0.8, 0.3, 0.6] },
      { at: tOf(c0), name: 'The pupil narrows', text: `${PLR_LAT_S} s after the light came on the pupil starts to narrow, at about ${PLR_CV_MM_S} mm/s, to about ${PUPIL_MIN_MM} mm (means of healthy adults). The other pupil narrows too (the consensual reflex), because each pretectal nucleus signals both Edinger–Westphal nuclei.`, from: front },
      { at: tOf(off), name: 'Light off: the pupil widens again', text: `When the light goes, the parasympathetic drive falls and the pupil widens more slowly, about ${PLR_DV_MM_S} mm/s, with the sympathetic dilator. A pupil that narrows to light in neither eye points to damage to its own oculomotor nerve; if light in one eye narrows neither pupil while light in the other narrows both, the optic nerve of the first eye is damaged.`, from: front },
    ];
    states.push({ key: 'light', name: 'Pupillary light reflex', motion: {
      kind: 'schematic', seconds: life, shown: K.shown, loop: true, uneven: true, span: 'A light shone into the right eye for 2.2 s',
      scale: `Shown ${SLOW_LIGHT_DRAWN} times slower than life, except the ${PLR_LAT_S} s latency, whose ${LAT_SPLIT_DRAWN.length} steps (retina, optic nerve, midbrain, oculomotor nerve, short ciliary nerves, the muscle's own delay) are held at least ${LAT_STEP_SHOWN_DRAWN} s each. Only the total latency is measured: its split between the steps is drawn.`,
      note: `Schematic: the pupil's sizes, latency and speeds are measured means (Rattan et al. 2024), the reflex arc is the textbook's (${SOURCES}). The optic nerve is the atlas's; the ciliary ganglion and short ciliary nerves are drawn (the atlas has neither), and the midbrain is out of this view.`,
      phases, tracks,
    } });
  }

  // ---------------------------------------------------------------- 02b the dark: the pupil widens (sympathetic, the dilator pupillae)
  {
    const off = DARK_OFF_S_DRAWN, on = DARK_ON_S_DRAWN, life = DARK_END_S_DRAWN;
    const rise = (PUPIL_DARK_MM - PUPIL_REST_MM) / PLR_DV_MM_S, drop = (PUPIL_DARK_MM - PUPIL_REST_MM) / PLR_CV_MM_S;
    const w0 = off + PLR_LAT_S, w1 = w0 + rise, n0 = on + PLR_LAT_S, n1 = n0 + drop;
    const diam = (x: number) => (x < w0 ? PUPIL_REST_MM : x < w1 ? PUPIL_REST_MM + PLR_DV_MM_S * (x - w0) : x < n0 ? PUPIL_DARK_MM : x < n1 ? PUPIL_DARK_MM - PLR_CV_MM_S * (x - n0) : PUPIL_REST_MM);
    const shown = life * SLOW_LIGHT_DRAWN, tOf = (x: number) => x / life, lifeAt = (t: number) => t * life;
    const D = sample((t) => diam(lifeAt(t)), N);
    const iris = irisField(E, false);
    iris.curve = D.map((d) => E.r0 - d / 2000);                      // (the pupil's edge moved from where it was scanned, metres: outwards in the dark)
    // the long ciliary nerves (drawn): from behind the globe beside the optic nerve, forwards round its medial side to the iris
    const medial = mul(lateralOf(E), -1), arc: Vec3[] = [];
    for (let i = 0; i <= 24; i++) { const u = i / 24, ang = Math.PI * (0.9 - 0.6 * u), d = add(mul(E.a, Math.cos(ang)), mul(medial, Math.sin(ang))); arc.push(add(E.globe, mul(d, E.Rg * LONG_CILIARY_OUT_DRAWN))); }
    const irisEdge = add(E.at(E.uf * 0.8, 0), mul(medial, E.r0 + 0.0012));
    const longCiliary = resample([...arc, irisEdge], STEP_DRAWN / 2);
    const dark = (t: number) => { const x = lifeAt(t); return x >= off && x < on ? 1 : 0; };
    const dil = (t: number) => { const x = lifeAt(t); return x >= w0 - 0.05 && x < n0 ? 1 : 0; };
    const front: Vec3 = [-0.35, 0.15, 1], eyeBox: [Vec3, Vec3] = cylBox(E, -0.02, E.corneaU + 0.003, 0.013);
    const tracks: Track[] = [
      iris, ...TEAR.map((part): KeysTrack => ({ kind: 'keys', part, keys: [{ at: 0, show: false }] })),
      { kind: 'deform', part: `Iris@${E.side}`, mode: 'colour', origin: E.c, colors: litColours(dil, SYMP, 0.7), glow: 0.35 } as DeformTrack,
      { kind: 'stream', name: 'Sympathetic: long ciliary nerves (noradrenaline on α₁)', colors: [SYMP], radius: 0.0006, minPx: 7, brightness: 1.4, lanes: lanes([pulseLane(longCiliary, [[tOf(off + PLR_LAT_S * 0.4), tOf(w0)], [tOf(w0 + 0.3), tOf(w0 + 0.3 + PLR_LAT_S * 0.6)]], 5, 0.004)]) },
      { kind: 'stream', name: 'Light shone into the eye', colors: [LIGHT], radius: 0.0002, minPx: 5, brightness: 1.5, lanes: lanes([-0.7, 0, 0.7].map((h) => { const r: [number, number][] = []; for (let x = 0; x + 0.1 < life; x += 0.15) if (x + 0.1 < off || x >= on) r.push([tOf(x), tOf(x + 0.1)]); return pulseLane(ray(E, E.at(E.corneaU + RAY_START_DRAWN, h * E.r0), h * E.r0, 0, fovea), r, 2, 0.002); })) },
      { kind: 'trace', title: 'Pupil diameter (this eye)', x: { label: 'Life', unit: 's', min: 0, max: life }, y: { label: 'diameter', unit: 'mm', min: 3.5, max: 6.2 }, height: 84, drawn: true,
        series: [{ name: 'Pupil', color: '#ffa060', values: D }, { name: 'Light', color: '#f5e08a', values: sample((t) => (dark(t) ? 3.6 : 6.05), N) }],
        marks: [{ y: PUPIL_REST_MM, label: `${PUPIL_REST_MM} lit` }, { y: PUPIL_DARK_MM, label: `${PUPIL_DARK_MM} dark` }], times: [{ x: off, label: 'dark' }, { x: on, label: 'light' }] } as TraceTrack,
      { kind: 'readout', items: [
        { label: 'Pupil', unit: 'mm', values: D, digits: 2 },
        { label: 'Time', unit: 's', values: sample((t) => lifeAt(t), N), digits: 2 },
        { label: 'In the dark, age 19–40', unit: 'mm', text: String(PUPIL_DARK_MM) },
        { label: 'Widening speed', unit: 'mm/s', text: String(PLR_DV_MM_S) },
        { label: 'Dilator', unit: '', text: 'sympathetic, NA on α₁' },
        { label: 'Sphincter', unit: '', text: 'parasympathetic, ACh on M₃' },
      ], note: `The lit and dark sizes and the speeds are measured means (lit ${PUPIL_REST_MM} mm and both speeds: Rattan et al. 2024; dark ${PUPIL_DARK_MM} mm at 19–40 years: Biçer et al. 2022, two different groups). The curve runs straight between them; the moments the light goes and comes back, and the latency of the widening, are drawn.` },
    ];
    states.push({ key: 'dark', name: 'Dark: the pupil widens (sympathetic)', motion: {
      kind: 'schematic', seconds: life, shown, loop: true, span: 'The room goes dark for about three seconds, then the light comes back',
      scale: `Shown ${SLOW_LIGHT_DRAWN} times slower than life.`,
      note: `The iris is the scanned one, stretched evenly between its edge and its root to the size of the moment. The scanned eye has no separate dilator (the older atlas marks only a point for it), so the whole iris is lit orange while the dilator pulls: in life the dilator pupillae is a thin sheet of radial myoepithelial fibres on the back of the iris, from its root to the sphincter. The sphincter's narrowing at the end is not lit here (one colour can lie on a part at a time; its band is lit in the light reflex). The long ciliary nerves are drawn (the atlas has none); the rest of the pathway (hypothalamus, C8–T2, the superior cervical ganglion, the internal carotid artery) is in the organ Autonomic nervous system, state 03. ${SOURCES}.`,
      phases: [
        { at: 0, name: 'Lit: two muscles in balance', text: `In ordinary light the pupil is about ${PUPIL_REST_MM} mm across: the sphincter pupillae (a ring at the pupil's edge, parasympathetic: acetylcholine on M₃) and the dilator pupillae (radial fibres behind the rest of the iris, sympathetic: noradrenaline on α₁) pull against each other.`, frame: eyeBox, from: front },
        { at: tOf(off), name: 'Dark: the parasympathetic drive falls', text: 'With less light on the retina, the pretectal nuclei drive the Edinger–Westphal nuclei less: the sphincter relaxes. This relaxation does much of the widening in darkness; the sympathetic pull of the dilator adds to it.', frame: eyeBox, from: front },
        { at: tOf(off + PLR_LAT_S * 0.4), name: 'The dilator contracts (sympathetic, α₁)', text: `At the same time the sympathetic pathway fires: the third neuron, from the superior cervical ganglion, reaches the eye in the long ciliary nerves (orange dots) and releases noradrenaline on α₁ receptors of the dilator, which pulls the pupil's edge outwards (the iris lit orange). The pupil widens at about ${PLR_DV_MM_S} mm/s.`, frame: eyeBox, from: [-0.8, 0.3, 0.6] },
        { at: tOf(w1 - 0.2), name: 'Wide in the dark', text: `Adapted to the dark, a young adult's pupil is about ${PUPIL_DARK_MM} mm across (larger in children, smaller with age), letting in about ${fmt((PUPIL_DARK_MM / PUPIL_REST_MM) ** 2, 1)} times the light of the lit pupil (area goes with the diameter squared). In Horner syndrome, with the sympathetic pathway cut, the pupil stays small and widens late: the difference between the eyes is greatest in the dark.`, frame: eyeBox, from: front },
        { at: tOf(on), name: 'Light again: back to the sphincter', text: `The light comes back: the light reflex narrows the pupil again at about ${PLR_CV_MM_S} mm/s (the sphincter: see the light reflex), and the dilator's drive falls. Phenylephrine (an α₁ agonist) widens the pupil by the dilator; tropicamide and atropine widen it by blocking the sphincter's muscarinic receptors; pilocarpine narrows it. In an eye with a narrow angle, a widening pupil can close the drainage angle (angle-closure glaucoma: see the state Aqueous humour and glaucoma).`, frame: eyeBox, from: front },
      ],
      tracks,
    } });
  }

  // ---------------------------------------------------------------- 03 light to signal: the retina
  {
    const NP = 6, step = (1 - 0.06) / NP, tAt = (i: number) => i * step;
    const nerve = route(P, [{ at: E.disc }, { tube: 'Optic nerve (II)@r' }]);
    const rays = [-0.6, 0, 0.6].map((h) => ray(E, E.at(E.corneaU + RAY_START_DRAWN, h * E.r0), h * E.r0, 0, fovea));
    // ganglion cell axons along the inner surface of the retina from the fovea to the optic disc (drawn, bowed into the eye)
    const inward = mul(E.a, 0.0012);
    const fibre = route(P, [{ at: fovea }, { hop: true, bulge: inward }, { at: E.disc }]);
    const loop = (t0: number, t1: number, every: number, life: number): [number, number][] => { const r: [number, number][] = []; for (let t = t0; t + life <= t1; t += every) r.push([t, t + life]); return r; };
    const tracks: Track[] = [
      { kind: 'stream', name: 'Light', colors: [LIGHT], radius: 0.0002, minPx: 5, brightness: 1.5, lanes: lanes(rays.map((p) => pulseLane(p, loop(0, tAt(4), 0.02, 0.06), 2, 0.003))) },
      { kind: 'stream', name: 'Ganglion cell signals', colors: [AFF], radius: 0.0005, minPx: 7, brightness: 1.4, lanes: lanes([pulseLane(fibre ? fibre.pts : [fovea, E.disc], loop(tAt(4), tAt(5) + 0.02, 0.03, 0.06), 4, 0.005), pulseLane(nerve ? nerve.pts : [E.disc, E.disc], loop(tAt(5), 0.99, 0.03, 0.08), 4, 0.005)]) },
      { kind: 'deform', part: 'Fovea centralis@r', mode: 'colour', origin: fovea, colors: litColours(window_(tAt(1), tAt(4) + 0.03), LIGHT, 0.9), glow: 0.9 } as DeformTrack,
      { kind: 'deform', part: 'Macula lutea@r', mode: 'colour', origin: fovea, colors: litColours(window_(tAt(2), tAt(4) + 0.03), [0.25, 0.3, 0.9], 0.6), glow: 0.5 } as DeformTrack,
      { kind: 'deform', part: 'Optic disc@r', mode: 'colour', origin: E.disc, colors: litColours(window_(tAt(4) + 0.04, 0.99), AFF, 0.85), glow: 0.6 } as DeformTrack,
      ...[...TEAR, 'Vitreous body@r'].map((part): KeysTrack => ({ kind: 'keys', part, keys: [{ at: 0, show: false }] })),
      // a cutaway: the lateral half of the coats drawn into a point, to look into the back of the eye
      ...sclera.map((part): KeysTrack => ({ kind: 'keys', part, within: [[E.c[0] + Math.min(0, (E.side === 'r' ? -1 : 1) * 0.03), E.c[1] - 0.03, E.c[2] - 0.04], [E.c[0] + Math.max(0, (E.side === 'r' ? -1 : 1) * 0.03), E.c[1] + 0.03, E.c[2] + 0.02]], keys: [{ at: 0, show: false }] })),
      { kind: 'readout', items: [
        { label: 'Rhodopsin (rods), peak', unit: 'nm', text: '498' }, { label: 'Cones, peaks', unit: 'nm', text: '420 · 534 · 564' },
        { label: 'Visible light', unit: 'nm', text: '380–720' }, { label: 'In the cortex by', unit: 'ms', text: `about ${P100_MS}` },
      ], note: 'Wavelengths: OpenStax A&P 2e, 14.1. The time to the cortex is the mean latency of the P100 of the visual evoked potential (Sharma et al. 2015).' },
    ];
    const box: [Vec3, Vec3] = cylBox(E, -0.021, E.corneaU + 0.003, 0.013);
    const from: Vec3 = add(mul(E.e1, E.side === 'r' ? -1 : 1), [0, 0.2, -0.25]);
    states.push({ key: 'retina', name: 'Light to signal: the retina', motion: {
      kind: 'schematic', seconds: P100_MS / 1000, shown: (NP * STEP_SHOWN_DRAWN) / (1 - 0.06), loop: true, uneven: true, span: 'One flash, from light on the fovea to signals leaving the eye',
      scale: `Each step is held for ${STEP_SHOWN_DRAWN} s. In life light crosses the eye in under a billionth of a second, and the whole chain from the retina to the visual cortex takes about ${P100_MS} ms (the P100 of the visual evoked potential); the steps inside the retina are not timed here.`,
      note: 'Schematic: the order of phototransduction (OpenStax A&P 2e, 14.1). A cutaway: the lateral half of the sclera, choroid and retina is taken away, and the vitreous body, so that the inside of the back of the eye can be seen; the fovea and the macula glow where the light lands. The fibres across the retina to the optic disc are drawn; the optic nerve is the atlas\'s. Open the retina under the microscope to see the cells.',
      phases: [
        { at: 0, name: 'Light reaches the fovea', text: 'Light focused by the cornea and the lens passes through the inner layers of the retina to the rods and cones at the back of it. At the fovea those layers are pushed aside and cones are packed most densely, with no rods at all at its very centre, so it sees most sharply.', frame: box, from, deeper: 'µ:retina' },
        { at: tAt(1), name: 'A photon isomerises retinal', text: 'In a photoreceptor\'s outer segment a photon changes 11-cis-retinal, bound to its opsin, into all-trans-retinal. Rods use rhodopsin (most sensitive at 498 nm); the three cones peak at 420, 534 and 564 nm.', deeper: 'µ:retina' },
        { at: tAt(2), name: 'A G protein closes cation channels', text: 'The activated opsin turns on the G protein transducin, which activates phosphodiesterase. cGMP falls, the cGMP-gated cation channels (Na⁺ and Ca²⁺) close, and the photoreceptor hyperpolarises: light makes it release less glutamate.', deeper: 'µ:retina' },
        { at: tAt(3), name: 'Bipolar and ganglion cells', text: 'Less glutamate changes the bipolar cells (ON cells depolarise, OFF cells hyperpolarise); they pass the signal to the ganglion cells, the first cells in the chain to fire action potentials. At the fovea each midget ganglion cell is fed by a single cone (and each cone drives one ON and one OFF ganglion cell); in the periphery many rods converge on one.', deeper: 'µ:retinacells' },
        { at: tAt(4), name: 'Across the retina to the optic disc', text: 'The ganglion cell axons run over the inner surface of the retina to the optic disc. There are no photoreceptors on the disc: it is the blind spot.' },
        { at: tAt(5), name: 'Out along the optic nerve', text: `About a million axons leave as the optic nerve (II), on their way to the chiasm, the lateral geniculate body and the visual cortex, which they reach about ${P100_MS} ms after the flash.` },
      ],
      tracks,
    } });
  }

  // ---------------------------------------------------------------- 03b dark adaptation: cones, then rods
  {
    const MIN = DARK_TOTAL_MIN, tOf = (min: number) => (min / MIN) * (1 - DARK_REST_DRAWN);
    /** the two branches of the threshold over the minutes in the dark (log units above the final, rod-adapted threshold): a drawn shape, timed by the measured break and the measured end */
    const cone = (m: number) => DARK_CONE_PLATEAU_DRAWN + (DARK_START_DRAWN - DARK_CONE_PLATEAU_DRAWN) * Math.exp(-m / DARK_CONE_TAU_DRAWN);
    const rodA = cone(DARK_BREAK_MIN) * Math.exp(DARK_BREAK_MIN / DARK_ROD_TAU_DRAWN), rod = (m: number) => Math.min(DARK_START_DRAWN + 0.4, rodA * Math.exp(-m / DARK_ROD_TAU_DRAWN));
    const minAt = (t: number) => Math.min(MIN, (t / (1 - DARK_REST_DRAWN)) * MIN);
    const rodsLead = (t: number) => smooth((minAt(t) - DARK_BREAK_MIN + 1) / 3);
    const box: [Vec3, Vec3] = cylBox(E, -0.021, E.corneaU + 0.003, 0.013);
    const from: Vec3 = add(mul(E.e1, E.side === 'r' ? -1 : 1), [0, 0.2, -0.25]);
    const tracks: Track[] = [
      { kind: 'trace', title: 'Dark adaptation: the faintest light seen', x: { label: 'Time in the dark', unit: 'min', min: 0, max: MIN }, y: { label: 'log threshold above the final (shape drawn)', unit: 'log', min: 0, max: DARK_START_DRAWN + 0.5 },
        series: [{ name: 'Cones', color: '#f2c94c', values: sample((t) => cone(minAt(t)), N) }, { name: 'Rods', color: '#6fa8ff', values: sample((t) => rod(minAt(t)), N) }],
        times: [{ x: DARK_BREAK_MIN, label: 'rod–cone break' }, { x: DARK_FULL_MIN, label: '40 min' }], drawn: true, height: 120 },
      // the rod-free centre of the fovea (cones only) lit yellow while the cones set the threshold, a soft disc about the
      // middle of the fovea as wide as the measured rod-free zone; the rest of the retina, the macula round the fovea
      // included (rods outnumber cones there), lit blue once the rods take over
      { kind: 'deform', part: 'Fovea centralis@r', mode: 'colour', origin: fovea, about: 'point', length: 0.002, fade: [ROD_FREE_DRAWN[0] / 2, ROD_FREE_DRAWN[1] / 2], colors: sample((t) => 0, N).map((_, k) => { const t = k / (N - 1), a = t > 1 - DARK_REST_DRAWN ? 0 : 0.95 * (1 - (1 - CONE_LEFT_DRAWN) * rodsLead(t)) * smooth(t / 0.02); return [1, 0.82, 0.25, a] as Rgba; }), glow: 0.9 } as DeformTrack,
      ...(['Macula lutea@r', 'Retina@r'] as const).map((part): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: fovea, colors: sample((t) => 0, N).map((_, k) => { const t = k / (N - 1), a = t > 1 - DARK_REST_DRAWN ? 0 : (part === 'Retina@r' ? 1 : MACULA_RODS_DRAWN) * 0.75 * rodsLead(t) * (0.4 + 0.6 * minAt(t) / MIN); return [0.35, 0.55, 1, a] as Rgba; }), glow: 0.5 })),
      ...[...TEAR, 'Vitreous body@r'].map((part): KeysTrack => ({ kind: 'keys', part, keys: [{ at: 0, show: false }] })),
      ...sclera.map((part): KeysTrack => ({ kind: 'keys', part, within: [[E.c[0] + Math.min(0, (E.side === 'r' ? -1 : 1) * 0.03), E.c[1] - 0.03, E.c[2] - 0.04], [E.c[0] + Math.max(0, (E.side === 'r' ? -1 : 1) * 0.03), E.c[1] + 0.03, E.c[2] + 0.02]], keys: [{ at: 0, show: false }] })),
      { kind: 'readout', items: [
        { label: 'Minutes in the dark', unit: 'min', values: sample((t) => minAt(t), N), digits: 0 },
        { label: 'Rod–cone break', unit: 'min', text: '5–8' }, { label: 'Fully dark-adapted', unit: 'min', text: 'about 40' },
        { label: 'Absolute threshold', unit: 'cd/m²', text: 'about 10⁻⁵' }, { label: 'Cones work above', unit: 'cd/m²', text: 'about 0.03' },
        { label: 'Rhodopsin peak', unit: 'nm', text: '498' }, { label: 'Red–green deficiency', unit: '', text: '1 in 12 men, 1 in 200 women' },
        { label: 'Rod-free centre, across', unit: 'µm', text: `${ROD_FREE_UM[0]}–${ROD_FREE_UM[1]}` }, { label: 'Fovea, across', unit: 'mm', text: String(FOVEA_MM) },
        { label: 'Rods 1.5 mm from the centre', unit: '/mm²', text: RODS_AT_1_5MM.toLocaleString('en-GB') }, { label: 'Cones at the very centre', unit: '/mm²', text: `about ${CONES_PEAK.toLocaleString('en-GB')}` },
      ], note: 'Times and levels: Kalloniatis and Luu, Light and Dark Adaptation (Webvision, opened): the break after 5 to 8 minutes, the curve reaching its floor, about 10⁻⁵ cd/m², after about forty minutes; cones mediate vision above about 0.03 cd/m². The curve\'s shape and its height in log units are drawn. Where the rods and cones are: Kolb, Facts and Figures Concerning the Human Retina (Webvision, opened). Colour vision deficiency: MedlinePlus Genetics (opened), among people of Northern European ancestry. Rhodopsin: OpenStax A&P 2e, 14.1.' },
    ];
    states.push({ key: 'darkadapt', name: 'Dark adaptation: cones, then rods', motion: {
      kind: 'schematic', seconds: MIN * 60 / (1 - DARK_REST_DRAWN), shown: DARK_SHOWN_DRAWN / (1 - DARK_REST_DRAWN), loop: true, span: 'From bright light into the dark, about forty minutes',
      scale: `About ${MIN} minutes in the dark shown in ${DARK_SHOWN_DRAWN} s (about ${Math.round((MIN * 60) / DARK_SHOWN_DRAWN)} times faster than life).`,
      note: `Schematic: the threshold curve is drawn in the measured shape and to the measured times (Webvision), its height in log units drawn. The rod-free centre of the fovea is lit yellow while the cones set the threshold (a soft disc about ${ROD_FREE_DRAWN[0] * 1000} mm across, inside the measured ${ROD_FREE_UM[0]}–${ROD_FREE_UM[1]} µm rod-free zone); the rest of the retina, the macula round the fovea included, is lit blue once the rods take over: 1.5 mm from the centre, well inside the macula, there are already about ${RODS_AT_1_5MM.toLocaleString('en-GB')} rods per mm². A picture of which cells see, not a measurement. The cutaway is the retina state's (the lateral half of the coats and the vitreous body taken away). The pupil's widening in the dark is the "Dark" state.`,
      phases: [
        { at: 0, name: 'Out of bright light: the pigments are bleached', text: 'Bright light has bleached much of the photopigment: in rhodopsin, light turned 11-cis-retinal into all-trans-retinal, which leaves the opsin. In the dark the pigment must be rebuilt, the all-trans-retinal carried to the pigment epithelium, turned back into 11-cis and returned. Until then the eye is insensitive: step from sunlight into a cinema and you see almost nothing.', frame: box, from },
        { at: tOf(0.6), name: 'Cones recover first', text: 'The cones regain their sensitivity quickly: the faintest light that can be seen falls steeply for a few minutes, then levels off. The yellow spot is the centre of the fovea, a few hundred micrometres across, where there are only cones; outside the central fovea, the rest of the macula included, rods soon outnumber them. The cones alone cannot do better: in the dark they are far less sensitive than rods (bleaching half the cone pigment raises the cone threshold by about 1.5 log units, half the rhodopsin raises the rod threshold by about 10 log units).' },
        { at: tOf(DARK_BREAK_MIN), name: 'The rod–cone break', text: 'After 5 to 8 minutes the slowly recovering rods become more sensitive than the cones, and the curve drops again: the rod–cone break. From here the dimmest lights are seen by rods, which have one pigment and so give no colour: a dim coloured spot looks grey. The centre of the fovea has no rods, so a dim star is seen better a little off-centre.' },
        { at: tOf(20), name: 'Rods keep gaining sensitivity', text: 'The rod threshold keeps falling as rhodopsin regenerates; the time course of dark adaptation and of rhodopsin regeneration are the same. Vitamin A (retinol) is the source of retinal: lacking it, rhodopsin cannot be rebuilt and night blindness follows.' },
        { at: tOf(DARK_FULL_MIN - 2), name: 'Fully dark-adapted, about 40 minutes', text: 'After about forty minutes the curve reaches its floor, an absolute threshold near 10⁻⁵ cd/m², vastly more sensitive than at the start. This is scotopic (rod) vision; above about 0.03 cd/m² the cones join in (the mesopic range, where both work), and in bright light the cones alone see (photopic).' },
        { at: tOf(MIN) + 0.01, name: 'Colour needs cones: colour blindness', text: 'Colour comes from comparing three cones: S (short, blue; opsin gene OPN1SW), M (middle, green; OPN1MW) and L (long, red; OPN1LW), peaking near 420, 534 and 564 nm. OPN1LW and OPN1MW lie on the X chromosome, so red–green colour deficiency is X-linked recessive: about 1 in 12 men and 1 in 200 women of Northern European ancestry. A man needs one altered X; a woman, two. Blue–yellow deficiency (OPN1SW) is rarer.' },
      ],
      tracks,
    } });
  }
  // ---------------------------------------------------------------- 06 refractive errors and their lenses
  {
    // where the eye brings parallel or near light to a focus, in the textbook's thin-lens eye (computed: 1/f = 1/do + 1/di,
    // OpenStax 26.1), as a distance in front of (+) or behind (−) the retina, then scaled to this scanned eye's lens-to-fovea length
    const P0 = 1 / EYE_DI_M;
    const shiftOf = (power: number, objectM: number) => EYE_DI_M - 1 / (power - (Number.isFinite(objectM) ? 1 / objectM : 0));   // (m; + in front of the retina)
    const MYO = shiftOf(P0 + 1 / MYOPE_FAR_M, Infinity);                                   // (the myope relaxed, looking far)
    const HYP = shiftOf(1 / HYPER_NEAR_M + P0, NEAR_NORMAL_M);                              // (the hyperope at full effort, an object at 25 cm)
    const PRES = shiftOf(P0 + ACC_OVER50_D, NEAR_NORMAL_M);                                 // (an emmetropic eye over 50, an object at 25 cm)
    const AST = shiftOf(P0 + CYL_D_DRAWN, Infinity);                                         // (the stronger meridian, looking far)
    const READ_D = 1 / (NEAR_NORMAL_M - SPECT_M);    // (reading lens: an object at 25 cm imaged at infinity, the 0.1 D left taken as none; computed as in OpenStax 26.2)
    const eyeLen = dist(E.c, fovea), k = eyeLen / EYE_DI_M;                                // (this eye's lens-to-fovea length over the textbook's)
    const NPH = 7, rest = 0.04, per = (1 - rest) / NPH, ph = (i: number) => i * per;
    const far = (h: number, kk: number) => E.at(E.corneaU + RAY_START_DRAWN, h, kk), nearObj = E.at(E.corneaU + NEAR_OBJECT_DRAWN, 0);
    const spect = (h: number, kk: number) => E.at(E.corneaU + SPECT_M, h, kk);
    /** a point on the axis `s` metres (textbook eye) in front of the fovea (+) or behind it (−) */
    const focusAt = (s: number) => add(fovea, mul(E.a, s * k));
    /** a ray through the given points, then bent at the cornea and the lens towards a focus, carried on to the plane of the fovea (in front: it crosses and spreads; behind: it is cut where it meets the retina) */
    const toRetina = (pre: Vec3[], h: number, kk: number, s: number): Vec3[] => {
      const F = focusAt(s), [C, Lf, Lb] = bends(E, h, kk);
      const d = sub(F, Lb), along = dot(sub(fovea, Lb), E.a) / (dot(d, E.a) || -1e-9);
      return resample([...pre, C, Lf, Lb, add(Lb, mul(d, Math.max(0, along)))], STEP_DRAWN / 4);
    };
    /** rays in one meridian (`vert`: offsets along e2, seen edge-on from the side), from a far or the near object, through a spectacle lens of power `D` (0: none), to a focus `s` */
    const bundle = (vert: boolean, near: boolean, D: number, s: number): Vec3[][] => RAY_OFFSETS_DRAWN.map((o) => {
      const h0 = o * pupilR, hh = vert ? 0 : h0, kk = vert ? h0 : 0;
      const start = near ? nearObj : far(hh, kk);
      // through the spectacle: from a far object the height grows by (1 − D·d) over the gap d to the cornea (thin lens); from the near object the ray is aimed at the cornea point
      const g = near ? 1 : 1 - D * SPECT_M;
      const pre: Vec3[] = D !== 0 ? [start, near ? spect(hh * (1 - SPECT_M / NEAR_OBJECT_DRAWN), kk * (1 - SPECT_M / NEAR_OBJECT_DRAWN)) : spect(hh, kk)] : [start];
      return toRetina(pre, hh * g, kk * g, s);
    });
    const every = 0.012, life = 0.05;
    const runs = (t0: number, t1: number): [number, number][] => { const r: [number, number][] = []; for (let x = t0; x + life <= t1 + 1e-9; x += every) r.push([x, x + life]); return r; };
    const half = (i: number) => ph(i) + per * 0.5;
    type Bit = { name: string; col: Vec3; rays: Vec3[][]; on: [number, number] };
    const bits: Bit[] = [
      { name: 'Light focused on the retina', col: LIGHT, rays: [...bundle(false, false, 0, 0), ...bundle(true, false, 0, 0)], on: [ph(0), ph(1)] },
      { name: 'Light focused off the retina (a blur)', col: BLUR, rays: [...bundle(false, false, 0, MYO), ...bundle(true, false, 0, MYO)], on: [ph(1), ph(2)] },
      { name: 'Light focused on the retina', col: LIGHT, rays: [...bundle(false, false, MYOPE_LENS_D, 0), ...bundle(true, false, MYOPE_LENS_D, 0)], on: [ph(2), ph(3)] },
      { name: 'Light focused off the retina (a blur)', col: BLUR, rays: [...bundle(false, true, 0, HYP), ...bundle(true, true, 0, HYP)], on: [ph(3), ph(4)] },
      { name: 'Light focused on the retina', col: LIGHT, rays: [...bundle(false, true, HYPER_LENS_D, 0), ...bundle(true, true, HYPER_LENS_D, 0)], on: [ph(4), ph(5)] },
      { name: 'Light focused off the retina (a blur)', col: BLUR, rays: [...bundle(false, true, 0, PRES), ...bundle(true, true, 0, PRES)], on: [ph(5), half(5)] },
      { name: 'Light focused on the retina', col: LIGHT, rays: [...bundle(false, true, READ_D, 0), ...bundle(true, true, READ_D, 0)], on: [half(5), ph(6)] },
      { name: 'Light focused on the retina', col: LIGHT, rays: bundle(false, false, 0, 0), on: [ph(6), half(6) + per * 0.5] },
      { name: 'Light focused off the retina (a blur)', col: BLUR, rays: bundle(true, false, 0, AST), on: [ph(6), half(6)] },
      { name: 'Light focused on the retina', col: LIGHT, rays: bundle(true, false, -CYL_D_DRAWN, 0), on: [half(6), 1 - rest] },
    ];
    const byName = new Map<string, { col: Vec3; lanes: StreamLane[] }>();
    for (const b of bits) { const g = byName.get(b.name) ?? { col: b.col, lanes: [] }; byName.set(b.name, g); g.lanes.push(...lanes(b.rays.map((p) => pulseLane(p, runs(b.on[0] + 0.004, b.on[1] - 0.004), 3, 0.003)))); }
    const streams: StreamTrack[] = [...byName].map(([name, g]) => ({ kind: 'stream', name, colors: [g.col], radius: 0.00018, minPx: 5, brightness: 1.5, lanes: g.lanes }));
    /** a spectacle lens in section (the plane of the axis and e2, as seen from the side): dots along its two faces; `minus`: thin in the middle; shown between two moments */
    const lens = (minus: boolean, on: [number, number]): StreamLane[] => {
      const out: StreamLane[] = [];
      for (let i = 0; i <= SPECT_DOTS_DRAWN; i++) {
        const y = -SPECT_HALF_DRAWN + (2 * SPECT_HALF_DRAWN * i) / SPECT_DOTS_DRAWN, e = (y / SPECT_HALF_DRAWN) ** 2;
        const th = minus ? SPECT_THIN_DRAWN + (SPECT_THICK_DRAWN - SPECT_THIN_DRAWN) * e : SPECT_THICK_DRAWN - (SPECT_THICK_DRAWN - SPECT_THIN_DRAWN) * e;
        for (const side of [1, -1]) { const p = E.at(E.corneaU + SPECT_M + (side * th) / 2, 0, y); out.push({ points: [p, add(p, mul(E.a, 1e-5))], times: [0, 1], pulses: [on], train: 1, trail: 0 }); }
      }
      return out;
    };
    const glass: Vec3 = [0.75, 0.95, 1];
    const lensTracks: StreamTrack[] = [
      { kind: 'stream', name: 'Diverging (minus) spectacle lens, in section', colors: [glass], radius: 0.00022, minPx: 4, brightness: 1.2, lanes: lens(true, [ph(2), ph(3) - 0.002]) },
      { kind: 'stream', name: 'Converging (plus) spectacle lens, in section', colors: [[1, 0.85, 0.6]], radius: 0.00022, minPx: 4, brightness: 1.2, lanes: [...lens(false, [ph(4), ph(5) - 0.002]), ...lens(false, [half(5), ph(6) - 0.002])] },
      { kind: 'stream', name: 'Cylindrical lens (curved in one meridian only), in section', colors: [[0.75, 0.7, 1]], radius: 0.00022, minPx: 4, brightness: 1.2, lanes: lens(true, [half(6), 1 - rest]) },
    ];
    const blurOn = (t: number) => (t >= ph(1) && t < ph(2)) || (t >= ph(3) && t < ph(4)) || (t >= ph(5) && t < half(5)) || (t >= ph(6) && t < half(6));
    const hide: KeysTrack[] = [...sclera, ...TEAR].map((part) => ({ kind: 'keys', part, keys: [{ at: 0, show: false }] }));
    const lateral = E.side === 'r' ? -1 : 1, halfBox: [Vec3, Vec3] = [[E.c[0] + Math.min(0, lateral * 0.02), E.c[1] - 0.02, E.c[2] - 0.02], [E.c[0] + Math.max(0, lateral * 0.02), E.c[1] + 0.02, E.c[2] + 0.02]];
    const cut: KeysTrack[] = CUT_HALF.map((part) => ({ kind: 'keys', part, within: halfBox, keys: [{ at: 0, show: false }] }));
    const sideView: Vec3 = add(mul(E.e1, E.side === 'r' ? -1 : 1), [0, 0.12, 0]);
    const whole: [Vec3, Vec3] = cylBox(E, -eyeLen - 0.002, E.corneaU + NEAR_OBJECT_DRAWN + 0.002, 0.009);
    const close: [Vec3, Vec3] = cylBox(E, -eyeLen - 0.002, E.corneaU + SPECT_M + 0.004, 0.008);
    // where the rays meet in each case (computed), marked
    const meet = (s: number, on: [number, number]): StreamLane => { const p = focusAt(s); return { points: [p, add(p, mul(E.a, 1e-5))], times: [0, 1], pulses: [on], train: 1, trail: 0 }; };
    const foci: StreamTrack = { kind: 'stream', name: 'Where the rays meet (computed)', colors: [[1, 1, 1]], radius: 0.00032, minPx: 7, brightness: 1.6,
      lanes: [meet(0, [ph(0), ph(1)]), meet(MYO, [ph(1), ph(2)]), meet(0, [ph(2), ph(3)]), meet(HYP, [ph(3), ph(4)]), meet(0, [ph(4), ph(5)]), meet(PRES, [ph(5), half(5)]), meet(0, [half(5), ph(6)]), meet(0, [ph(6), 1 - rest]), meet(AST, [ph(6), half(6)])] };
    const step = (vals: number[]) => sample((t) => { if (t >= 1 - rest) return vals[vals.length - 1]; const i = Math.min(NPH - 1, Math.floor(t / per)); return t - ph(i) < per * 0.5 ? vals[i * 2] : vals[i * 2 + 1]; }, N);
    const mm = (s: number) => +(s * 1000).toFixed(2);
    const tracks: Track[] = [
      ...hide, ...cut,
      { kind: 'deform', part: 'Fovea centralis@r', mode: 'colour', origin: fovea, colors: sample((t) => 0, N).map((_, i) => { const t = i / (N - 1), c = blurOn(t) ? BLUR : LIGHT; return [c[0], c[1], c[2], t >= 1 - rest ? 0 : 0.85] as Rgba; }), glow: 0.8 } as DeformTrack,
      ...streams, ...lensTracks, foci,
      { kind: 'readout', items: [
        { label: 'Focus from the retina (textbook eye)', unit: 'mm, + in front', values: step([0, 0, mm(MYO), mm(MYO), 0, 0, mm(HYP), mm(HYP), 0, 0, mm(PRES), 0, mm(AST), 0]), digits: 2, sign: true },
        { label: 'Spectacle lens', unit: 'D', values: step([0, 0, 0, 0, MYOPE_LENS_D, MYOPE_LENS_D, 0, 0, HYPER_LENS_D, HYPER_LENS_D, 0, +READ_D.toFixed(2), 0, -CYL_D_DRAWN]), digits: 2, sign: true },
        { label: 'Eye, relaxed (textbook)', unit: 'D', text: `${P0.toFixed(1)}` },
        { label: 'Normal near point', unit: 'cm', text: String(NEAR_NORMAL_M * 100) },
        { label: 'Myope\'s far point', unit: 'cm', text: String(MYOPE_FAR_M * 100) },
        { label: 'Hyperope\'s near point', unit: 'm', text: HYPER_NEAR_M.toFixed(2) },
        { label: 'Accommodation, age 30–39', unit: 'D', text: String(ACC_30S_D) },
        { label: 'Accommodation, over 50', unit: 'D', text: String(ACC_OVER50_D) },
      ], note: `The examples and the lens powers −3.51 and +3.24 D are OpenStax College Physics 2e, 26.2; the reading lens (+${READ_D.toFixed(2)} D) and every focus distance are computed here by the same thin-lens rule in the textbook's eye (2.00 cm from lens to retina, ${P0} D), then drawn scaled to this eye's lens-to-fovea length (${fmt(eyeLen * 1000, 1)} mm). Accommodation by age: Hammer et al. 2023. The astigmatism (${CYL_D_DRAWN} D) is drawn.` },
    ];
    states.push({ key: 'refraction', name: 'Short sight, long sight and their lenses', motion: {
      kind: 'schematic', seconds: 1, shown: NPH * 4.5 / (1 - rest), loop: true, uneven: true, span: 'Seven eyes, one after another, each looked at for a moment',
      scale: 'Not a time course: each case is held 4.5 s. The light crosses the eye in under a billionth of a second; each dot is a ray drawn far slower than light.',
      note: `Schematic. The eye is the scanned one, unchanged: the errors are shown by where the rays meet, not by reshaping it (a myopic eye is often too long, a hyperopic one too short). The rays are drawn as straight lines bent at the spectacle, the cornea and the lens, aimed at a focus computed in the textbook's single-lens eye. Far rays start ${RAY_START_DRAWN * 1000} mm in front of the eye; the near object is drawn ${NEAR_OBJECT_DRAWN * 100} cm away (the examples are for 25 cm). The spectacle lens is drawn in section ${SPECT_M * 1000} mm in front of the cornea, as in the textbook's examples. A cutaway like the focusing state's.`,
      phases: [
        { at: 0, name: 'Normal sight: focused on the retina', text: `In a normal (emmetropic) eye, relaxed, parallel light from a far object is brought to a focus on the retina. In the textbook's simple eye, a single lens 2.00 cm from the retina, that takes ${P0.toFixed(0)} dioptres (D = 1/focal length in metres); for a near object at ${NEAR_NORMAL_M * 100} cm the lens must add ${(1 / NEAR_NORMAL_M).toFixed(0)} D more by accommodating.`, frame: close, from: sideView },
        { at: ph(1), name: 'Myopia: the focus falls in front of the retina', text: `Short sight: the eye is too strong for its length (usually too long), so light from far away crosses in front of the retina and has spread again by the time it lands: a blur. Near objects, whose light arrives diverging, can still be focused. Here the far point is ${MYOPE_FAR_M * 100} cm: the relaxed eye is ${(1 / MYOPE_FAR_M).toFixed(2)} D too strong, and the focus lies about ${fmt(MYO * 1000, 2)} mm in front of the retina (computed).`, frame: close, from: sideView },
        { at: ph(2), name: 'Corrected: a diverging (minus) lens', text: `A diverging lens, thin in the middle and thick at the edge, spreads the light before the eye so that a far object seems to lie at the far point. Worn ${SPECT_M * 100} cm in front of the eye, it needs ${MYOPE_LENS_D} D: a negative power. The lens does not change the eye; it changes where the light seems to come from.`, frame: close, from: sideView },
        { at: ph(3), name: 'Hyperopia: the focus falls behind the retina', text: `Long sight: the eye is too weak for its length (usually too short). A young hyperope can accommodate to see far, but then has too little left for near: light from a book ${NEAR_NORMAL_M * 100} cm away would meet about ${fmt(-HYP * 1000, 2)} mm behind the retina (computed for a near point of ${HYPER_NEAR_M.toFixed(2)} m), so the spot on the retina is a blur.`, frame: whole, from: sideView },
        { at: ph(4), name: 'Corrected: a converging (plus) lens', text: `A converging lens, thick in the middle, starts bending the light before it reaches the eye, so the near object's image falls on the retina. For a near point of ${HYPER_NEAR_M.toFixed(2)} m and a book at ${NEAR_NORMAL_M * 100} cm it needs +${HYPER_LENS_D} D: a positive power.`, frame: whole, from: sideView },
        { at: ph(5), name: 'Presbyopia: the lens no longer rounds up', text: `With age the lens stiffens and accommodation fades: about ${ACC_30S_D} D at 30–39 years, about ${ACC_OVER50_D} D over 50 (measured objectively), so from about ${PRESBYOPIA_AGE} it is not enough for reading. The ciliary muscle still contracts; the lens cannot follow. A book at ${NEAR_NORMAL_M * 100} cm then focuses about ${fmt(-PRES * 1000, 2)} mm behind the retina (computed) until reading glasses, a plus lens of about +${READ_D.toFixed(2)} D (computed for a book at 25 cm with no accommodation left; at the usual 40 cm it is about +2.6 D), do the focusing the lens no longer does.`, frame: whole, from: sideView },
        { at: ph(6), name: 'Astigmatism: two meridians, two foci', text: `The cornea is curved more in one direction than the other, so light in one meridian focuses at a different depth from the other (here the vertical meridian, shown edge-on, about ${fmt(AST * 1000, 2)} mm in front, while the horizontal one is on the retina): lines in one direction look sharper. A cylindrical lens, curved in one meridian only (a cylinder in the prescription), corrects it.`, frame: close, from: sideView },
      ],
      tracks,
    } });
  }
  // ---------------------------------------------------------------- 07 aqueous humour and glaucoma (aqueous.ts)
  states.push(aqueousState(E, [...sclera, ...TEAR], CUT_HALF));
  return states;
}

// ================================================================ both eyes and the pathway (organ: Visual pathway)
function buildPath(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 6000);
  const R = measureEye(P, 'r'), L = measureEye(P, 'l');
  if (!R || !L) return null;
  const has = (ref: string) => P(ref).length >= 6;
  if (!['Optic chiasm', 'Optic tract@r', 'Optic tract@l', 'Lateral geniculate body@r', 'Lateral geniculate body@l'].every(has)) return null;
  const mid = (ref: string) => middle(P(ref));
  const cx = (R.c[0] + L.c[0]) / 2;
  const chiasm = mid('Optic chiasm');
  const states: BodyState[] = [];
  const nerveTo = (E: Eye) => {
    const ref = `Optic nerve (II)@${E.side}`, entry = nearest(P('Optic chiasm'), farthest(P(ref), E.disc));
    const r = route(P, [{ at: E.disc }, { tube: ref }, { at: entry }]); return r ? r.pts : resample([E.disc, entry], STEP_DRAWN);
  };
  const nerveEnd = (E: Eye) => { const q = nerveTo(E); return q[q.length - 1]; };
  /** the chiasm's back corner on a side (where that optic tract leaves) */
  const tractStart = (s: 'l' | 'r') => nearest(P(`Optic tract@${s}`), chiasm);
  const tract = (s: 'l' | 'r') => { const r = route(P, [{ at: tractStart(s) }, { tube: `Optic tract@${s}` }, { at: mid(`Lateral geniculate body@${s}`) }]); return r ? r.pts : resample([tractStart(s), mid(`Lateral geniculate body@${s}`)], STEP_DRAWN); };
  const v1 = (s: 'l' | 'r') => (has(`Calcarine sulcus@${s}`) ? mid(`Calcarine sulcus@${s}`) : has(`Occipital pole@${s}`) ? mid(`Occipital pole@${s}`) : add(mid(`Lateral geniculate body@${s}`), [0, 0.005, -0.05]));
  const radiation = (s: 'l' | 'r') => { const a = mid(`Lateral geniculate body@${s}`), b = v1(s), sg = s === 'l' ? 1 : -1; const r = route(P, [{ at: a }, { hop: true, bulge: [sg * RADIATION_BOW_DRAWN, 0.004, 0] }, { at: b }]); return r ? r.pts : [a, b]; };

  // ---------------------------------------------------------------- 04 each half of the visual field
  {
    const NP = 6, rest = 0.06, step = (1 - rest) / NP, tAt = (i: number) => i * step;
    const ahead = Math.max(R.corneaU, L.corneaU) + FIELD_AHEAD_DRAWN;
    const centre = add([cx, (R.c[1] + L.c[1]) / 2, (R.c[2] + L.c[2]) / 2], mul(unit(add(R.a, L.a)), ahead));
    const objL = add(centre, [FIELD_SIDE_DRAWN, 0, 0]), objR = add(centre, [-FIELD_SIDE_DRAWN, 0, 0]);   // (x is the body's left)
    // the six legs (retina, optic nerve, chiasm, tract, relay, radiation) placed on the phases, each phase held alike
    const legT = [1, 1.5, 2, 3, 3.6, 4, 5].map(tAt);
    const tracks: Track[] = [];
    const sens: { name: string; col: Vec3; obj: Vec3; target: 'l' | 'r' }[] = [
      { name: 'Left visual field', col: LEFT_FIELD, obj: objL, target: 'r' },
      { name: 'Right visual field', col: RIGHT_FIELD, obj: objR, target: 'l' },
    ];
    const spots: { E: Eye; p: Vec3; col: Vec3 }[] = [];
    for (const f of sens) {
      const rays: StreamLane[] = [], fibres: StreamLane[] = [];
      for (const E of [L, R]) {
        // the ray through the middle of the lens onto the retina, as far behind it as the fovea is
        const d = unit(sub(E.c, f.obj)), onRetina = add(E.c, mul(d, dist(E.c, E.fovea)));
        spots.push({ E, p: onRetina, col: f.col });
        const r = pulseLane(resample([f.obj, E.at(E.corneaU, 0), E.c, onRetina], STEP_DRAWN / 2), [[0, tAt(1)], [tAt(1) * 0.35, tAt(1) * 1.2]], 2, 0.004);
        if (r) rays.push(r);
        const crosses = (onRetina[0] - E.c[0]) * (E.side === 'l' ? 1 : -1) < 0;   // (the nasal half of a retina, towards the midline: its fibres cross at the chiasm)
        const onDisc = resample([onRetina, add(lerp(onRetina, E.disc, 0.5), mul(E.a, 0.0012)), E.disc], STEP_DRAWN / 4);
        const nerve = nerveTo(E), end = nerve[nerve.length - 1], ts = tractStart(f.target);
        const cross = resample([end, crosses ? [cx, (end[1] + ts[1]) / 2, (end[2] + ts[2]) / 2] as Vec3 : lerp(end, ts, 0.5), ts], STEP_DRAWN / 2);
        const legs = [onDisc, nerve, cross, tract(f.target), [mid(`Lateral geniculate body@${f.target}`), mid(`Lateral geniculate body@${f.target}`)], radiation(f.target)];
        legs.forEach((pts, i) => { const l = pulseLane(pts, [[legT[i], legT[i + 1]]], 4, 0.006); if (l) fibres.push(l); });
      }
      tracks.push({ kind: 'stream', name: `${f.name}: light`, colors: [f.col], radius: 0.0007, minPx: 5, brightness: 1.4, lanes: rays });
      tracks.push({ kind: 'stream', name: `${f.name}: signal`, colors: [f.col], radius: 0.0011, minPx: 7, brightness: 1.5, lanes: fibres });
    }
    for (const s of spots) tracks.push({ kind: 'deform', part: `Retina@${s.E.side}`, mode: 'colour', origin: s.p, about: 'point', length: 0.005, fade: [0.0015, 0.0045], colors: litColours(window_(tAt(1) * 0.6, tAt(NP)), s.col, 0.9), glow: 0.8 } as DeformTrack);
    for (const s of ['l', 'r'] as const) {
      const col = s === 'r' ? LEFT_FIELD : RIGHT_FIELD;
      tracks.push({ kind: 'deform', part: `Lateral geniculate body@${s}`, mode: 'colour', origin: mid(`Lateral geniculate body@${s}`), colors: litColours(window_(legT[4], tAt(NP)), col, 0.85), glow: 0.6 } as DeformTrack);
      if (has(`Calcarine sulcus@${s}`)) tracks.push({ kind: 'deform', part: `Calcarine sulcus@${s}`, mode: 'colour', origin: v1(s), colors: litColours(window_(legT[6] - 0.01, tAt(NP) + 0.02), col, 0.85), glow: 0.6 } as DeformTrack);
      if (has(`Cuneus@${s}`)) tracks.push({ kind: 'deform', part: `Cuneus@${s}`, mode: 'colour', origin: v1(s), colors: litColours(window_(legT[6], tAt(NP) + 0.02), col, 0.45), glow: 0.3 } as DeformTrack);
    }
    tracks.push({ kind: 'readout', items: [
      { label: 'Left field goes to', unit: '', text: 'right cortex' }, { label: 'Right field goes to', unit: '', text: 'left cortex' },
      { label: 'Crosses at the chiasm', unit: '', text: 'nasal fibres' }, { label: 'In the visual cortex by', unit: 'ms', text: `about ${P100_MS}` },
    ], note: `Pathway: OpenStax A&P 2e, 14.2. Time: the mean latency of the P100 (Sharma et al. 2015); how it is shared out between the steps is drawn.` });
    const whole: [Vec3, Vec3] = [[cx - 0.07, Math.min(R.c[1], L.c[1]) - 0.03, v1('r')[2] - 0.015], [cx + 0.07, Math.max(R.c[1], L.c[1]) + 0.045, centre[2] + 0.01]];
    const brain: [Vec3, Vec3] = [[cx - 0.045, chiasm[1] - 0.02, v1('r')[2] - 0.02], [cx + 0.045, chiasm[1] + 0.04, chiasm[2] + 0.02]];
    const below: Vec3 = [0.05, -1, 0.3], above: Vec3 = [0, 1, 0.25];
    states.push({ key: 'fields', name: 'Visual fields to the cortex', motion: {
      kind: 'schematic', seconds: P100_MS / 1000, shown: (NP * STEP_SHOWN_DRAWN) / (1 - rest), loop: true, uneven: true, span: 'Something seen on the left and something on the right, from the eyes to the visual cortex',
      scale: `Each step is held for ${STEP_SHOWN_DRAWN} s; in life the signal is in the primary visual cortex about ${P100_MS} ms after the light (the P100 of the visual evoked potential). The split of that time between the steps is drawn.`,
      note: `Schematic: the eyes, optic nerves, chiasm, optic tracts, lateral geniculate bodies and occipital cortex are the atlas's; the rays, the fibres across the retina, the paths through the chiasm and the optic radiation (with Meyer's loop, not in the atlas) are drawn. The objects are drawn ${FIELD_AHEAD_DRAWN * 100} cm in front of the eyes. Sources: ${SOURCES}.`,
      phases: [
        { at: 0, name: 'Light from each half of the field', text: 'Light from the left half of what you see (blue) passes through the lenses and lands on the right-hand half of each retina; light from the right (orange) lands on the left-hand halves. The image on each retina is upside down and reversed.', frame: whole, from: above },
        { at: tAt(1), name: 'Retina to optic nerve', text: 'Ganglion cells of each half-retina send their axons to the optic disc and out along the optic nerve (II) of that eye. Each optic nerve still carries both halves of the field.', frame: whole, from: above },
        { at: tAt(2), name: 'The chiasm sorts by field', text: 'At the optic chiasm the fibres from the nasal (inner) half of each retina cross; those from the temporal (outer) half stay on their own side. So each optic tract carries the opposite half of the field from both eyes. A pituitary tumour pressing on the middle of the chiasm cuts the crossing fibres: both outer halves of the field are lost (bitemporal hemianopia).', frame: brain, from: below, look: ['Optic chiasm'] },
        { at: tAt(3), name: 'Relay in the lateral geniculate body', text: 'Most fibres of the optic tract end in the lateral geniculate nucleus of the thalamus. A few leave earlier for the superior colliculus (eye movements to what is seen) and the pretectal area (the pupils), and some, at the chiasm, to the suprachiasmatic nucleus (the body clock).', frame: brain, from: below },
        { at: tAt(4), name: 'Optic radiation', text: 'Neurons of the lateral geniculate body project through the optic radiation to the occipital lobe; the fibres for the upper field loop forwards into the temporal lobe first (Meyer\'s loop, drawn as one bowed line here).', frame: whole, from: above },
        { at: tAt(5), name: 'Primary visual cortex: the opposite side', text: `The signal reaches the primary visual cortex (V1) on the banks of the calcarine sulcus, about ${P100_MS} ms after the light: the left half of the field is seen by the right hemisphere, the right half by the left. The fovea has a disproportionately large share of it.`, frame: whole, from: above },
      ],
      tracks,
    } });
  }

  // ---------------------------------------------------------------- 05 the light reflex of both pupils
  {
    const K = lightClock(), { life, tOf, lifeAt, on, off, c0, d0, D, cum } = K;
    const fields = [R, L].map((E) => { const f = irisField(E, false); f.curve = D.map((d) => E.r0 - d / 2000); return f; });
    const at = (s: number) => tOf(on + s);
    const sc = (s: 'l' | 'r') => (has(`Superior colliculus@${s}`) ? mid(`Superior colliculus@${s}`) : add(mid(`Lateral geniculate body@${s}`), [s === 'l' ? -0.01 : 0.01, 0, -0.004]));
    const pretectal = (s: 'l' | 'r'): Vec3 => { const m = sc(s); return [cx + (s === 'l' ? 1 : -1) * PRETECTAL_SIDE_DRAWN, m[1], m[2] + PRETECTAL_FORWARD_DRAWN]; };
    const ew = (s: 'l' | 'r') => (has(`Accessory nucleus of oculomotor nerve@${s}`) ? mid(`Accessory nucleus of oculomotor nerve@${s}`) : add(sc(s), [0, -0.005, 0.006]));
    const ganglion = (E: Eye) => {
      const nerve = nerveTo(E), back = sub(E.globe, mul(E.a, E.Rg)), p = nerve.find((q) => dist(q, back) > GANGLION_BEHIND_DRAWN) ?? nerve[Math.floor(nerve.length / 3)];
      return add(p, mul(lateralOf(E), GANGLION_LATERAL_DRAWN));
    };
    const shortCiliary = (E: Eye) => {
      const g = ganglion(E), lat = lateralOf(E), arc: Vec3[] = [];
      for (let i = 0; i <= 18; i++) { const s = i / 18, ang = Math.PI * (0.92 - 0.62 * s), d = unit(add(mul(E.a, Math.cos(ang)), mul(lat, Math.sin(ang)))); arc.push(add(E.globe, mul(d, E.Rg * 1.04))); }
      return resample([g, ...arc, add(E.at(E.uf * 0.8, 0), mul(lat, E.r0 + 0.0008))], STEP_DRAWN / 2);
    };
    const cn3 = (s: 'l' | 'r', E: Eye) => {
      const ref = `Oculomotor nerve (III)@${s}`, g = ganglion(E);
      if (!has(ref)) return resample([ew(s), g], STEP_DRAWN);
      const Q = P(ref), start = nearest(Q, ew(s)), end = nearest(Q, g);
      const r = route(P, [{ at: ew(s) }, { at: start }, { tube: ref }, { at: end }, { at: g }]);
      return r ? r.pts : resample([ew(s), start, end, g], STEP_DRAWN);
    };
    const lit = R;                                                    // (the light is shone into the right eye)
    const aff: (StreamLane | null)[] = [];
    const nerve = nerveTo(lit), end = nerve[nerve.length - 1];
    aff.push(pulseLane(resample([lit.fovea, lit.disc], STEP_DRAWN / 4), [[at(0), at(cum[1])]]));
    for (const s of ['l', 'r'] as const) {
      // the fibres for the pupils leave both optic tracts (half of the right eye's cross at the chiasm) for the pretectal nucleus of each side
      const ts = tractStart(s), tr = tract(s), q = tr[Math.max(0, tr.length - 4)] ?? ts;
      const pts = [...nerve, ...resample([end, ts], STEP_DRAWN / 2).slice(1), ...tr.slice(1, Math.max(2, tr.length - 3)), ...resample([q, pretectal(s)], STEP_DRAWN / 2).slice(1)];
      aff.push(pulseLane(pts, [[at(cum[1]), at(cum[2])]], 5, 0.005));
    }
    const eff: (StreamLane | null)[] = [];
    for (const s of ['l', 'r'] as const) for (const t of ['l', 'r'] as const) aff.push(pulseLane(resample([pretectal(s), [cx, (pretectal(s)[1] + ew(t)[1]) / 2, (pretectal(s)[2] + ew(t)[2]) / 2], ew(t)], STEP_DRAWN / 2), [[at(cum[2]), at(cum[3])]], 3, 0.004));
    for (const [s, E] of [['r', R], ['l', L]] as const) { eff.push(pulseLane(cn3(s, E), [[at(cum[3]), at(cum[4])]], 5, 0.005)); eff.push(pulseLane(shortCiliary(E), [[at(cum[4]), at(cum[5])]], 4, 0.004)); }
    const rays = [-0.6, 0, 0.6].map((h) => { const r: [number, number][] = []; for (let s = on; s + 0.1 < off; s += 0.15) r.push([tOf(s), tOf(s + 0.1)]); return pulseLane(ray(lit, lit.at(lit.corneaU + RAY_START_DRAWN * 2, h * lit.r0), h * lit.r0, 0, lit.fovea), r, 2, 0.002); });
    const tracks: Track[] = [
      ...fields,
      { kind: 'stream', name: 'Light shone into the right eye', colors: [LIGHT], radius: 0.0005, minPx: 5, brightness: 1.5, lanes: lanes(rays) },
      { kind: 'stream', name: 'Afferent: optic nerve and tract to the pretectal nuclei', colors: [AFF], radius: 0.0009, minPx: 7, brightness: 1.4, lanes: lanes(aff) },
      { kind: 'stream', name: 'Efferent: oculomotor nerve (III), ciliary ganglion, short ciliary nerves', colors: [PARA], radius: 0.0009, minPx: 7, brightness: 1.4, lanes: lanes(eff) },
      ...(['l', 'r'] as const).filter((s) => has(`Accessory nucleus of oculomotor nerve@${s}`)).map((s): DeformTrack => ({ kind: 'deform', part: `Accessory nucleus of oculomotor nerve@${s}`, mode: 'colour', origin: ew(s), colors: litColours(window_(at(cum[3]) - 0.005, at(cum[3]) + 0.12), PARA, 0.9), glow: 0.8 })),
      ...[L, R].map((E) => sphincter(E, (t) => { const x = lifeAt(t); return x >= c0 - 0.05 && x < d0 ? 1 : 0; })),
      { kind: 'deform', part: 'Retina@r', mode: 'colour', origin: lit.fovea, about: 'point', length: 0.004, fade: [0.0015, 0.004], colors: litColours((t) => (t >= tOf(on) && t < tOf(off) ? 1 : 0), LIGHT, 0.9), glow: 0.9 } as DeformTrack,
      { kind: 'trace', title: 'Pupil diameter', x: { label: 'On screen (the latency drawn longer)', unit: 's', min: 0, max: +K.shown.toFixed(1) }, y: { label: 'diameter', unit: 'mm', min: 2, max: 5 }, height: 84, drawn: true,
        series: [{ name: 'Both pupils', color: '#7fe08a', values: D }, { name: 'Light (right eye)', color: '#f5e08a', values: sample((t) => (lifeAt(t) >= on && lifeAt(t) < off ? 4.85 : 2.05), N) }],
        marks: [{ y: PUPIL_REST_MM, label: `${PUPIL_REST_MM} rest` }, { y: PUPIL_MIN_MM, label: `${PUPIL_MIN_MM} min` }], times: [{ x: +(tOf(on) * K.shown).toFixed(2), label: 'light on' }, { x: +(tOf(off) * K.shown).toFixed(2), label: 'off' }] } as TraceTrack,
      { kind: 'readout', items: [
        { label: 'Right pupil (direct)', unit: 'mm', values: D, digits: 2 }, { label: 'Left pupil (consensual)', unit: 'mm', values: D, digits: 2 },
        { label: 'Latency', unit: 's', text: String(PLR_LAT_S) }, { label: 'Afferent', unit: '', text: 'CN II' }, { label: 'Efferent', unit: '', text: 'CN III (parasympathetic)' },
      ], note: 'Sizes, latency and speeds: means of healthy eyes (Rattan et al. 2024). Both pupils are drawn alike, as the textbook says they constrict together (OpenStax A&P 2e, 16.3); a small difference between them in life is not shown.' },
    ];
    const head: [Vec3, Vec3] = [[cx - 0.05, Math.min(R.c[1], L.c[1]) - 0.025, sc('r')[2] - 0.01], [cx + 0.05, sc('r')[1] + 0.02, Math.max(R.c[2], L.c[2]) + 0.03]];
    const eyes: [Vec3, Vec3] = [[cx - 0.05, R.c[1] - 0.02, R.c[2] - 0.02], [cx + 0.05, R.c[1] + 0.02, R.c[2] + 0.015]];
    const front: Vec3 = [0, 0.1, 1], above: Vec3 = [0.1, 1, 0.3];
    states.push({ key: 'pupils', name: 'Light reflex, both pupils', motion: {
      kind: 'schematic', seconds: life, shown: K.shown, loop: true, uneven: true, span: 'A light shone into the right eye for 2.2 s',
      scale: `Shown ${SLOW_LIGHT_DRAWN} times slower than life, except the ${PLR_LAT_S} s latency, whose ${LAT_SPLIT_DRAWN.length} steps are held at least ${LAT_STEP_SHOWN_DRAWN} s each. Only the total latency is measured: its split between the steps is drawn.`,
      note: `Schematic: the reflex arc is the textbook's (${SOURCES}); the eyes, optic nerves, chiasm, tracts, oculomotor nerves and their accessory (Edinger–Westphal) nuclei are the atlas's. The pretectal nuclei, the crossing between them, the ciliary ganglia and the short ciliary nerves are drawn. Only the pupils' parasympathetic side is shown.`,
      phases: [
        { at: 0, name: 'Both pupils at rest', text: `Both pupils about ${PUPIL_REST_MM} mm across in ordinary light.`, frame: eyes, from: front },
        { at: tOf(on), name: 'Light in the right eye: CN II', text: 'Light falls on the right retina only. The signal leaves along the right optic nerve (II); at the chiasm about half the fibres cross, so both optic tracts carry it.', frame: head, from: above },
        { at: at(cum[1]), name: 'Both pretectal nuclei', text: 'Before the lateral geniculate body, the pupillary fibres leave each optic tract for the pretectal nucleus of the midbrain (drawn: the atlas has no pretectal area).', frame: head, from: above },
        { at: at(cum[2]), name: 'Both Edinger–Westphal nuclei', text: 'Each pretectal nucleus signals the Edinger–Westphal (accessory oculomotor) nuclei of both sides, crossing in the posterior commissure. This bilateral wiring is why one eye\'s light narrows both pupils.', frame: head, from: above, look: ['Accessory nucleus of oculomotor nerve'] },
        { at: at(cum[3]), name: 'CN III to the ciliary ganglia', text: 'Preganglionic parasympathetic fibres run in each oculomotor nerve (III) to the ciliary ganglion behind the eye; postganglionic short ciliary nerves carry the signal to the sphincter pupillae (acetylcholine, muscarinic receptors).', frame: head, from: above },
        { at: tOf(c0), name: 'Direct and consensual constriction', text: `Both pupils narrow together, ${PLR_LAT_S} s after the light, to about ${PUPIL_MIN_MM} mm: the right directly, the left consensually. Light in a blind eye narrows neither pupil, but light in the other eye still narrows both (an afferent, CN II defect); a pupil that never narrows, whichever eye is lit, has lost its own CN III (efferent).`, frame: eyes, from: front },
        { at: tOf(off), name: 'Light off: both widen', text: `With the light off the parasympathetic drive falls and both pupils widen again, more slowly (about ${PLR_DV_MM_S} mm/s), under the sympathetic dilator.`, frame: eyes, from: front },
      ],
      tracks,
    } });
  }
  return states;
}


// ================================================================ the eyes moving (organ: Eye movements)
// ---------------------------------------------------------------- measured values
/** Saccades follow the main sequence. measured: duration 23 + 2.7A ms for an amplitude of A degrees (Collewijn et al. 1988, search-coil recordings, as quoted by Duchowski et al. 2017); the same review quotes Baloh et al. 1975's "MT = 37 + 2.7A", which is shown beside it as the upper end of the measured range. Peak velocity v = v_a (1 − e^(−A/A_0)) with "v_a = 551 degrees/second and A_0 = 14 degrees as fit by Baloh et al." (Duchowski et al. 2017, J Eye Mov Res 10(3), "An Inverse-Linear Logistic Model of The Main Sequence", CC BY 4.0; https://pmc.ncbi.nlm.nih.gov/articles/PMC7166123/) */
const SACC_MS0 = 23, SACC_MS0_BALOH = 37, SACC_MS_PER_DEG = 2.7, VPEAK_MAX = 551, VPEAK_A0 = 14;
/** The vestibulo-ocular reflex's gain (eye velocity over head velocity). measured: "horizontal VOR gain is tightly clustered around a gain of 1.0 at low velocities" (McGarvie et al. 2015, Front Neurol 6:154, video head impulse test in 91 healthy people, CC BY; https://pmc.ncbi.nlm.nih.gov/articles/PMC4495346/) */
const VOR_GAIN = 1.0;
/** Listing's law, by which the eye's torsion is computed: "eye torsion in any gaze direction is that reached by a single rotation from primary eye position" (Demer 2006, Curr Opin Neurol 19:4, "Current concepts of mechanical and neural factors in ocular motility", author manuscript; https://pmc.ncbi.nlm.nih.gov/articles/PMC1847330/) */
const LISTING_SOURCE = 'Demer 2006';
/** The muscles and their nerves: "The superior oblique is innervated by the trochlear nerve. The lateral rectus ... is innervated by the abducens nerve. All of the other muscles are innervated by the oculomotor nerve, as is the levator palpebrae superioris"; "when each of these muscles contract, the eye moves toward the contracting muscle" (OpenStax A&P 2e, 14.1, cited for facts only; https://openstax.org/books/anatomy-and-physiology-2e/pages/14-1-sensory-perception) */
const EOM_SOURCE = 'OpenStax A&P 2e 14.1';
/** The blink: "The down phase is roughly twice as fast as the up phase, lasting roughly 75–100 milliseconds"; blinks come "roughly 15 times per minute"; a blink "begins with inhibition of the levator palpebrae", then "the orbicularis oculi (OO) muscle contracts"; reflex blinks "occur when trigeminal afferents from the cornea or eyelid are activated"; the motor neurons of OO lie "in the facial nucleus", those of the levator "in the oculomotor nucleus" (Willett, Maenner and Mayo 2023, Front Syst Neurosci 17:1242654, CC BY; https://doi.org/10.3389/fnsys.2023.1242654) */
const BLINK_DOWN_MS = [75, 100] as const, BLINK_UP_RATIO = 2, BLINK_PER_MIN = 15;

// ---------------------------------------------------------------- drawn choices
/** The six cardinal positions of the H test, degrees from straight ahead. Drawn (a usual clinical excursion; the eye's own range is larger) */
const CARDINAL_DEG_DRAWN = 25;
/** Each fixation held, seconds of life; each saccade and each fixation as shown on screen, seconds. Drawn */
const FIX_S_DRAWN = 0.4, SACC_SHOWN_DRAWN = 1.6, FIX_SHOWN_DRAWN = 2.4;
/** The steady firing that holds a position, as a share of the burst that moved the eye there. Drawn (the pulse-step pattern of eye motor neurons; its sizes are not measured here) */
const STEP_SHARE_DRAWN = 0.5;
/** How far behind the back of the globe the extraocular muscles and nerves are eased out of the eye's turn, metres: further back they stay put (they arise at the apex of the orbit). Drawn */
const EOM_EASE_DRAWN = 0.02;
/** Vergence: the time to converge or diverge, the holds far and near, seconds of life; shown slowed this many times. Drawn (vergence is far slower than a saccade; its speed is not from a source here) */
const VERGE_S_DRAWN = 0.8, FAR_HOLD_S_DRAWN = 0.8, NEAR_HOLD_S_DRAWN = 1.2, SLOW_VERGE_DRAWN = 3;
/** The blink: its down phase (inside the measured 75–100 ms), how long the lids stay shut, the rest after it, seconds of life. Drawn */
const BLINK_DOWN_S_DRAWN = 0.09, BLINK_SHUT_S_DRAWN = 0.05, BLINK_REST_S_DRAWN = 0.25, BLINK_TOUCH_S_DRAWN = 0.1;
/** The corneal reflex's latency, touch to the orbicularis oculi, seconds. Drawn: a mechanically evoked corneal reflex has no early R1 and is slower than the R2 of the electrically evoked blink reflex ("The corneal reflex and the R2 component of the blink reflex", Neurology 1985, abstract summary: the corneal responses had a longer latency and duration than R2), and R2 itself is about 31–35 ms in healthy controls (electrical supraorbital stimulation; Cureus 2023, search summary). The value is a choice a little beyond R2; the normal corneal latencies (Ongerboer de Visser 1977) were not opened */
const CORNEAL_LAT_S_DRAWN = 0.042, R2_MS = [31, 35] as const;
/** The upper lid is turned this much further than the gap at its lowest point, so that it meets the lower lid along its whole curved margin, not only in the middle. Drawn */
const LID_OVERLAP_DRAWN = 1.12;
/** The share of the globe's radius in front of its centre where the lid's turn eases in (behind it the levator's belly and the superior rectus stay). Drawn */
const LID_FRONT_DRAWN: [number, number] = [0.5, 0.7];
/** The blink shown this many times slower than life, and the latency held this long on screen, seconds. Drawn */
const SLOW_BLINK_DRAWN = 25, LAT_SHOWN_DRAWN = 5;
/** The spinal trigeminal nucleus (not in the atlas), drawn this far below the facial motor nucleus, metres */
const TRIG_BELOW_DRAWN = 0.008;
/** A head turn shown this many times slower (as the hearing state shows it) */
const SLOW_VOR_DRAWN = 6;
const MOTOR: Vec3 = [1, 0.62, 0.15], VEST: Vec3 = [0.6, 1, 0.75], TOUCH: Vec3 = [1, 1, 1], ACT: Vec3 = [1, 0.4, 0.08], CALM: Vec3 = [0.25, 0.45, 1];
const DEG = Math.PI / 180;

// ---------------------------------------------------------------- an eye's own frame, and turns of it
type Q4 = [number, number, number, number];
const qAxis = (a: Vec3, ang: number): Q4 => { const k = Math.sin(ang / 2); return [a[0] * k, a[1] * k, a[2] * k, Math.cos(ang / 2)]; };
const qMul = (a: Q4, b: Q4): Q4 => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
/** the least turn that takes the unit vector a to the unit vector b */
const qFrom = (a: Vec3, b: Vec3): Q4 => { const c = cross(a, b), q: Q4 = [c[0], c[1], c[2], 1 + dot(a, b)], l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
/** an eye, and its frame: f its line of sight as scanned (taken as the primary position), u up, s towards the body's left */
interface EyeFrame { E: Eye; g: Vec3; f: Vec3; u: Vec3; s: Vec3 }
const frameOf = (E: Eye): EyeFrame => { const f = E.a, u = unit(sub([0, 1, 0], mul(f, f[1])), [0, 1, 0]); return { E, g: E.globe, f, u, s: cross(u, f) }; };
/** the line of sight for Fick angles: θ about the vertical (+ towards the body's left), then φ about the horizontal (+ up) */
const gazeDir = (F: EyeFrame, th: number, ph: number): Vec3 => add(add(mul(F.s, Math.sin(th) * Math.cos(ph)), mul(F.u, Math.sin(ph))), mul(F.f, Math.cos(th) * Math.cos(ph)));
/** Listing's law: the torsion about the line of sight that, laid under the Fick turns, makes the eye's turn one single rotation from the primary position. Computed */
function listing(F: EyeFrame, th: number, ph: number): number {
  const qF = qMul(qAxis(F.u, th), qAxis(mul(F.s, -1), ph)), qL = qFrom(F.f, gazeDir(F, th, ph)), r = qMul([-qF[0], -qF[1], -qF[2], qF[3]], qL);
  return fin(2 * Math.atan2(r[0] * F.f[0] + r[1] * F.f[1] + r[2] * F.f[2], r[3]), 0);
}
/** the Fick angles of a line of sight */
const fick = (F: EyeFrame, d: Vec3): [number, number] => [Math.atan2(dot(d, F.s), dot(d, F.f)), Math.asin(clamp(dot(d, F.u), -1, 1))];
/** an eye as a part of the body turned at its centre: yaw, then pitch, then Listing's torsion, whatever lies in front of a plane behind the globe; the
 *  muscles and nerves behind are eased out over EOM_EASE_DRAWN, so they stretch and bend as the globe turns */
function eyeLimb(F: EyeFrame, yaw: Curve, pitch: Curve, tors: Curve): Limb {
  const all = { along: F.f, from: -1, to: -0.99 };
  return {
    kind: 'part', side: F.E.side, region: { at: F.g, dir: F.f, from: -(F.E.Rg + EOM_EASE_DRAWN), to: -(F.E.Rg + 0.001), half: 0.02, band: 0.006, below: F.g[1] - 0.03 },
    hinges: [{ name: 'about the vertical', centre: F.g, axis: F.u, curve: yaw }, { name: 'about the horizontal', centre: F.g, axis: mul(F.s, -1), curve: pitch, ...all }, { name: 'torsion', centre: F.g, axis: F.f, curve: tors, ...all }],
    bones: [],
  };
}
/** minimum jerk from 0 to 1. Drawn as the saccade's shape: its duration is the main sequence's */
const minJerk = (u: number) => { const x = clamp(u); return x * x * x * (10 - 15 * x + 6 * x * x); };
/** a clock from knots [life (s), shown (s)]: t of a moment of life, and life at t */
function clockOf(k: [number, number][]) {
  const shown = k[k.length - 1][1];
  const map = (x: number, a: 0 | 1, b: 0 | 1) => { for (let i = 1; i < k.length; i++) if (x <= k[i][a] || i === k.length - 1) { const p = k[i - 1], q = k[i], w = q[a] - p[a]; return p[b] + (w > 0 ? clamp((x - p[a]) / w) : 0) * (q[b] - p[b]); } return x; };
  return { shown, life: k[k.length - 1][0], tOf: (s: number) => map(s, 0, 1) / shown, lifeAt: (t: number) => map(t * shown, 1, 0) };
}
const MUSCLES = { LR: 'Lateral rectus muscle', MR: 'Medial rectus muscle', SR: 'Superior rectus muscle', IR: 'Inferior rectus muscle', SO: 'Superior oblique muscle', IO: 'Inferior oblique muscle' } as const;
type Mk = keyof typeof MUSCLES;
const NERVE: Record<Mk, string> = { LR: 'abducens nerve (VI)', MR: 'oculomotor nerve (III)', SR: 'oculomotor nerve (III)', IR: 'oculomotor nerve (III)', SO: 'trochlear nerve (IV)', IO: 'oculomotor nerve (III)' };
/** the lids and the levator, filed among the eye's muscles: taken away while the eyes move (the levator would be carried with the globe) */
const LIDS = ['Superior tarsus', 'Inferior tarsus', 'Palpebral part of orbicularis oculi', 'Levator palpebrae superioris'];

function buildMoves(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 6000);
  const R = measureEye(P, 'r'), L = measureEye(P, 'l');
  if (!R || !L) return null;
  const has = (ref: string) => P(ref).length >= 6, mid = (ref: string) => middle(P(ref));
  const FR = frameOf(R), FL = frameOf(L), eyes = [FR, FL] as const, other = (s: 'l' | 'r'): 'l' | 'r' => (s === 'l' ? 'r' : 'l');
  const cx = (R.globe[0] + L.globe[0]) / 2;
  const states: BodyState[] = [];
  const nuc = (k: 'III' | 'IV' | 'VI', s: 'l' | 'r'): Vec3 => { const ref = `Nucleus of ${k === 'III' ? 'oculomotor' : k === 'IV' ? 'trochlear' : 'abducens'} nerve@${s}`; return has(ref) ? mid(ref) : add([cx, (R.globe[1] + L.globe[1]) / 2 + 0.01, R.globe[2] - 0.07], [s === 'l' ? 0.004 : -0.004, k === 'VI' ? -0.012 : 0, k === 'VI' ? -0.01 : -0.004]); };
  const muscleAt = (m: Mk, s: 'l' | 'r') => (has(`${MUSCLES[m]}@${s}`) ? mid(`${MUSCLES[m]}@${s}`) : (s === 'l' ? L : R).globe);
  /** a line through steps, or a straight one through the given points where a structure is missing */
  const line = (steps: Step[], ...fb: Vec3[]) => { const kept = steps.filter((x) => ('tube' in x ? has(x.tube) : 'middle' in x ? has(x.middle) : true)); const r = kept.length >= 2 ? route(P, kept) : null; return r && r.pts.length >= 2 ? r.pts : resample(fb, STEP_DRAWN); };
  const nerveRef = (m: Mk, s: 'l' | 'r') => (m === 'LR' ? `Abducens nerve (VI)@${s}` : m === 'SO' ? `Trochlear nerve (IV)@${s}` : `Oculomotor nerve (III)@${s}`);
  /** the motor nerve from its nucleus to a muscle: the trochlear nerve from the opposite nucleus (it crosses), the superior rectus from the opposite oculomotor subnucleus */
  const motorLine = (m: Mk, s: 'l' | 'r') => {
    const ref = nerveRef(m, s), from = m === 'LR' ? nuc('VI', s) : m === 'SO' ? nuc('IV', other(s)) : m === 'SR' ? nuc('III', other(s)) : nuc('III', s);
    const enter = has(ref) ? nearest(P(ref), from) : from, to = muscleAt(m, s);
    return line([{ at: from }, ...(m === 'SR' ? [{ at: nuc('III', s) }] : []), { at: enter }, { tube: ref }, { at: to }], from, to);
  };
  /** the internuclear neurons of the abducens nucleus: across the midline and up the medial longitudinal fasciculus to the oculomotor nucleus (drawn) */
  const mlf = (from: 'l' | 'r') => resample([nuc('VI', from), [cx, (nuc('VI', from)[1] + nuc('III', other(from))[1]) / 2, (nuc('VI', from)[2] + nuc('III', other(from))[2]) / 2 + 0.002], nuc('III', other(from))], STEP_DRAWN / 2);
  const lidsAway: KeysTrack[] = LIDS.flatMap((p) => (['l', 'r'] as const).map((sd): KeysTrack => ({ kind: 'keys', part: `${p}@${sd}`, keys: [{ at: 0, show: false }] })));
  const eyesBox: [Vec3, Vec3] = [[cx - 0.055, Math.min(R.globe[1], L.globe[1]) - 0.03, R.globe[2] - 0.05], [cx + 0.055, Math.max(R.globe[1], L.globe[1]) + 0.03, R.globe[2] + 0.025]];
  const front: Vec3 = [0, 0.15, 1], above: Vec3 = [0, 1, 0.45];
  const ipd = dist(add(R.globe, mul(R.a, R.corneaU)), add(L.globe, mul(L.a, L.corneaU)));
  const litTrack = (part: string, level: (t: number) => number, c: Vec3 = ACT, a = 0.85): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: [0, 0, 0], colors: litColours(level, c, a), glow: 0.4 });

  // ---------------------------------------------------------------- 01 the six cardinal positions (the H test), by saccades
  {
    const A = CARDINAL_DEG_DRAWN * DEG;
    const T: { name: string; th: number; ph: number }[] = [
      { name: 'Straight ahead', th: 0, ph: 0 }, { name: 'Right', th: -A, ph: 0 }, { name: 'Right and up', th: -A, ph: A }, { name: 'Right', th: -A, ph: 0 }, { name: 'Right and down', th: -A, ph: -A }, { name: 'Right', th: -A, ph: 0 },
      { name: 'Straight ahead', th: 0, ph: 0 }, { name: 'Left', th: A, ph: 0 }, { name: 'Left and up', th: A, ph: A }, { name: 'Left', th: A, ph: 0 }, { name: 'Left and down', th: A, ph: -A }, { name: 'Left', th: A, ph: 0 }, { name: 'Straight ahead', th: 0, ph: 0 },
    ];
    // each segment: a fixation, then a saccade to the next position, timed by the main sequence
    const ampDeg = (a: (typeof T)[number], b: (typeof T)[number]) => Math.acos(clamp(dot(gazeDir(FR, a.th, a.ph), gazeDir(FR, b.th, b.ph)), -1, 1)) / DEG;
    const dur = (a: number) => (SACC_MS0 + SACC_MS_PER_DEG * a) / 1000;
    const k: [number, number][] = [[0, 0]], seg: { s0: number; s1: number; from: number; to: number }[] = [];
    let life = 0, shown = 0;
    for (let i = 0; i < T.length; i++) {
      life += FIX_S_DRAWN; shown += FIX_SHOWN_DRAWN; k.push([life, shown]);
      if (i === T.length - 1) break;
      const d = dur(ampDeg(T[i], T[i + 1]));
      seg.push({ s0: life, s1: life + d, from: i, to: i + 1 });
      life += d; shown += SACC_SHOWN_DRAWN; k.push([life, shown]);
    }
    const C = clockOf(k), NS = 720;
    const at = (s: number) => { for (const g of seg) { if (s < g.s0) return { th: T[g.from].th, ph: T[g.from].ph, moving: -1, i: g.from }; if (s < g.s1) { const e = minJerk((s - g.s0) / (g.s1 - g.s0)); return { th: T[g.from].th + (T[g.to].th - T[g.from].th) * e, ph: T[g.from].ph + (T[g.to].ph - T[g.from].ph) * e, moving: seg.indexOf(g), i: g.to }; } } const z = T[T.length - 1]; return { th: z.th, ph: z.ph, moving: -1, i: T.length - 1 }; };
    const curves = (F: EyeFrame) => {
      const yaw: number[] = [], pitch: number[] = [], tors: number[] = [];
      for (let j = 0; j < NS; j++) { const g = at(C.lifeAt(j / (NS - 1))); yaw.push(g.th); pitch.push(g.ph); tors.push(listing(F, g.th, g.ph)); }
      return { yaw, pitch, tors };
    };
    const cR = curves(FR), cL = curves(FL);
    // which muscles hold a position: a horizontal one (abducting: lateral rectus; adducting: medial), and in abduction the vertical recti, in adduction the obliques
    const holds = (s: 'l' | 'r', th: number, ph: number): Partial<Record<Mk, number>> => {
      const o: Partial<Record<Mk, number>> = {}, abd = s === 'r' ? th < 0 : th > 0;
      if (Math.abs(th) > 1e-6) o[abd ? 'LR' : 'MR'] = Math.abs(th) / A;
      if (ph > 1e-6) o[abd ? 'SR' : 'IO'] = ph / A; else if (ph < -1e-6) o[abd ? 'IR' : 'SO'] = -ph / A;
      return o;
    };
    const level = (m: Mk, s: 'l' | 'r') => (t: number) => {
      const lf = C.lifeAt(t), g = at(lf);
      if (g.moving >= 0) { const sg = seg[g.moving], a = holds(s, T[sg.from].th, T[sg.from].ph)[m] ?? 0, b = holds(s, T[sg.to].th, T[sg.to].ph)[m] ?? 0; return b > a + 1e-6 ? 1 : STEP_SHARE_DRAWN * Math.min(a, b); }
      return STEP_SHARE_DRAWN * (holds(s, T[g.i].th, T[g.i].ph)[m] ?? 0);
    };
    const tracks: Track[] = [{ kind: 'limbs', limbs: [eyeLimb(FR, cR.yaw, cR.pitch, cR.tors), eyeLimb(FL, cL.yaw, cL.pitch, cL.tors)] } as LimbsTrack, ...lidsAway];
    for (const s of ['r', 'l'] as const) for (const m of Object.keys(MUSCLES) as Mk[]) tracks.push(litTrack(`${MUSCLES[m]}@${s}`, level(m, s)));
    // the bursts: a pulse down the nerve of each muscle that pulls harder for the next position, as the saccade starts
    const lanesM: StreamLane[] = [], lanesI: StreamLane[] = [];
    const lineCache = new Map<string, Vec3[]>(), cached = (key: string, f: () => Vec3[]) => { let v = lineCache.get(key); if (!v) lineCache.set(key, v = f()); return v; };
    for (const sg of seg) for (const s of ['r', 'l'] as const) for (const m of Object.keys(MUSCLES) as Mk[]) {
      const a = holds(s, T[sg.from].th, T[sg.from].ph)[m] ?? 0, b = holds(s, T[sg.to].th, T[sg.to].ph)[m] ?? 0;
      if (!(b > a + 1e-6)) continue;
      const t0 = C.tOf(sg.s0), t1 = C.tOf(sg.s1), run: [number, number] = [Math.max(0, t0 - (t1 - t0) * 0.7), t0 + (t1 - t0) * 0.5];
      // a medial rectus in a sideways saccade: driven from the opposite abducens nucleus up the medial longitudinal fasciculus
      if (m === 'MR' && Math.abs(T[sg.to].th) > Math.abs(T[sg.from].th) + 1e-6) { const l = pulseLane(cached(`mlf${s}`, () => mlf(other(s))), [[Math.max(0, run[0] - 0.012), run[0] + 0.006]], 4, 0.003); if (l) lanesI.push(l); }
      const l = pulseLane(cached(`${m}${s}`, () => motorLine(m, s)), [run], 4, 0.003); if (l) lanesM.push(l);
    }
    if (lanesM.length) tracks.push({ kind: 'stream', name: 'Burst of the motor neurons (III, IV, VI)', colors: [MOTOR], radius: 0.0008, minPx: 6, brightness: 1.4, lanes: lanesM });
    if (lanesI.length) tracks.push({ kind: 'stream', name: 'Internuclear neurons (medial longitudinal fasciculus)', colors: [VEST], radius: 0.0008, minPx: 6, brightness: 1.4, lanes: lanesI });
    const deg = (c: number[]) => c.map((v) => +(v / DEG).toFixed(2));
    const amp = CARDINAL_DEG_DRAWN, D = dur(amp) * 1000, vMs = VPEAK_MAX * (1 - Math.exp(-amp / VPEAK_A0)), vMj = (1.875 * amp) / dur(amp);
    const maxTors = Math.max(...cR.tors.map((v) => Math.abs(v))) / DEG;
    tracks.push({ kind: 'trace', title: 'Right eye: where it points', x: { label: 'On screen (each saccade drawn as long as a fixation)', unit: 's', min: 0, max: +C.shown.toFixed(1) }, y: { label: 'angle', unit: '°', min: -30, max: 30 }, height: 96, drawn: true, marks: [{ y: 0, label: '' }],
      series: [{ name: 'To the right (+)', color: '#e0a458', values: deg(cR.yaw.map((v) => -v)) }, { name: 'Up (+)', color: '#7fc4ff', values: deg(cR.pitch) }, { name: 'Torsion, Listing (+ top to the right)', color: '#c9a3ff', values: deg(cR.tors) }] } as TraceTrack);
    tracks.push({ kind: 'readout', items: [
      { label: 'Gaze, to the right', unit: '°', values: deg(cR.yaw.map((v) => -v)), digits: 0, sign: true },
      { label: 'Gaze, up', unit: '°', values: deg(cR.pitch), digits: 0, sign: true },
      { label: 'Torsion (Listing)', unit: '°', values: deg(cR.tors), digits: 1, sign: true },
      { label: `A ${amp}° saccade lasts`, unit: 'ms', text: fmt(D) },
      { label: 'Its peak speed, main sequence', unit: '°/s', text: fmt(vMs) },
      { label: 'Peak speed of the drawn profile', unit: '°/s', text: fmt(vMj) },
      { label: 'Life, whole test', unit: 's', text: fmt(C.life, 1) },
    ], note: `Saccade durations follow the main sequence, ${SACC_MS0} + ${SACC_MS_PER_DEG} ms per degree (Collewijn et al. 1988, search coils, via Duchowski et al. 2017; Baloh et al. 1975 fitted ${SACC_MS0_BALOH} + ${SACC_MS_PER_DEG} ms, so a ${amp}° saccade measures ${fmt(D)}–${fmt(SACC_MS0_BALOH + SACC_MS_PER_DEG * amp)} ms by the two criteria); the shape within each is drawn as a minimum-jerk curve, whose peak speed (${fmt(vMj)}°/s) comes out close to the measured main sequence's (${fmt(vMs)}°/s). The torsion in oblique gaze (up to ${fmt(maxTors, 1)}° here) is computed by Listing's law (${LISTING_SOURCE}) about each eye's line of sight as scanned, taken as its primary position.` } as Track);
    const phT = (i: number) => C.tOf(seg[i] ? seg[i].s0 - 0.12 : 0);
    const mus = (m: Mk, s: 'l' | 'r') => `${MUSCLES[m]}@${s}`;
    states.push({ key: 'saccades', name: 'Moving the eyes: the six cardinal positions', motion: {
      kind: 'computed', seconds: +C.life.toFixed(2), shown: +C.shown.toFixed(1), loop: true, uneven: true, span: 'The H test: both eyes to the six cardinal positions and back, by saccades',
      scale: `Each saccade (${fmt(D)} ms in life for ${amp}°) is shown in ${SACC_SHOWN_DRAWN} s, about ${fmt(SACC_SHOWN_DRAWN / dur(amp))} times slower than life; each fixation (${FIX_S_DRAWN} s in life, drawn) in ${FIX_SHOWN_DRAWN} s.`,
      note: `The eyes, their six muscles and their nerves are the atlas's. Each globe is turned whole about its own centre (the middle of its sclera) by the angles of the moment, in the order of a Fick gimbal (about the vertical, then the horizontal, then the line of sight), so that the eye obeys Listing's law; the muscles and nerves behind it are carried less and less over ${EOM_EASE_DRAWN * 1000} mm behind the globe, so they stretch and bend rather than slide (a drawn rule; the trochlea, a pulley fixed to the bone, is carried a little too). The excursion (${amp}°) and the fixations are drawn; the saccades' durations are the measured main sequence. Which muscle lifts or lowers the eye in each position, and their nerves, are the textbook's (${EOM_SOURCE}). The lids are taken away. The nuclei are the atlas's; the paths between them (the medial longitudinal fasciculus) are drawn.`,
      phases: [
        { at: 0, name: 'Straight ahead: the primary position', text: 'Six muscles move each eye: four recti (superior, inferior, medial, lateral) from a ring of tendon at the back of the orbit, and two obliques. A rectus turns the eye towards itself; the obliques pull on the back of the globe from the front of the orbit, so the superior oblique turns it down (and twists it in), the inferior oblique up. Here the eyes look straight ahead, every muscle holding a little tone.', frame: eyesBox, from: front },
        { at: phT(0), name: 'Right: lateral rectus (VI) and medial rectus (III)', text: `A saccade to the right: the right lateral rectus (abducens nerve, VI) and the left medial rectus (oculomotor nerve, III) pull together, the yoke muscles. The right abducens nucleus drives both: its own motor neurons, and internuclear neurons that cross the midline and climb the medial longitudinal fasciculus (MLF) to the left oculomotor nucleus. A lesion of the MLF stops the adducting eye (internuclear ophthalmoplegia). A burst moves the eye (${fmt(D)} ms for ${amp}°); a steadier firing holds it there.`, frame: eyesBox, from: above, look: [mus('LR', 'r'), mus('MR', 'l')] },
        { at: phT(1), name: 'Right and up: superior rectus and inferior oblique', text: 'Looking up and to the right, the right eye is abducted: in abduction its superior rectus lifts it (III). The left eye is adducted: in adduction its inferior oblique lifts it (III). This is the logic of the H test: each cardinal position isolates one muscle of each eye.', frame: eyesBox, from: front, look: [mus('SR', 'r'), mus('IO', 'l')] },
        { at: phT(3), name: 'Right and down: inferior rectus and superior oblique (IV)', text: 'Down and to the right: the abducted right eye is lowered by its inferior rectus (III); the adducted left eye by its superior oblique, the only muscle of the trochlear nerve (IV). Its tendon runs through the trochlea, a pulley at the front of the orbit, so it pulls the eye down when the eye looks in. A trochlear palsy shows when reading or going downstairs, and the head tilts away from the bad side.', frame: eyesBox, from: front, look: [mus('IR', 'r'), mus('SO', 'l')] },
        { at: phT(6), name: 'Left: the mirror image', text: 'To the left, the left lateral rectus (VI) and the right medial rectus (III, by the MLF from the left abducens nucleus) pull. An abducens palsy leaves that eye unable to look out: double vision side by side, worse towards the weak side.', frame: eyesBox, from: above, look: [mus('LR', 'l'), mus('MR', 'r')] },
        { at: phT(7), name: 'Left and up, left and down', text: 'Up and to the left: left superior rectus, right inferior oblique; down and to the left: left inferior rectus, right superior oblique. Every muscle except the lateral rectus and the superior oblique is the oculomotor nerve\'s: in a complete oculomotor palsy the eye rests down and out, the lid droops (levator palpebrae) and the pupil is wide.', frame: eyesBox, from: front },
        { at: phT(11), name: 'Saccades: fast, ballistic, timed by size', text: `Saccades are the fastest movements of the body: ${fmt(D)} ms for ${amp}°, peaking near ${fmt(vMs)}°/s. Their duration grows with their size (${SACC_MS0} + ${SACC_MS_PER_DEG} ms per degree, the main sequence), and vision is suppressed while they last. In an oblique position each eye is also twisted a little about its line of sight (${fmt(maxTors, 1)}° here), by Listing's law.`, frame: eyesBox, from: front },
      ],
      tracks,
    } });
  }

  // ---------------------------------------------------------------- 02 the near response: convergence, with the pupils
  {
    const nearD = (NEAR_M[0] + NEAR_M[1]) / 2, readD = 0.25;
    const fwd = unit(add(R.a, L.a)), corneas = mul(add(add(R.globe, mul(R.a, R.corneaU)), add(L.globe, mul(L.a, L.corneaU))), 0.5);
    const aim = (F: EyeFrame, d: number) => fick(F, unit(sub(add(corneas, mul(fwd, d)), F.g)));
    const [thR, phR] = aim(FR, nearD), [thL, phL] = aim(FL, nearD), [thR25] = aim(FR, readD), [thL25] = aim(FL, readD);
    const [thR0, phR0] = aim(FR, FAR_M), [thL0, phL0] = aim(FL, FAR_M);
    const s1 = FAR_HOLD_S_DRAWN, s2 = s1 + VERGE_S_DRAWN, s3 = s2 + NEAR_HOLD_S_DRAWN, s4 = s3 + VERGE_S_DRAWN, life = s4 + FAR_HOLD_S_DRAWN;
    const c = (s: number) => (s < s1 ? 0 : s < s2 ? smooth((s - s1) / VERGE_S_DRAWN) : s < s3 ? 1 : s < s4 ? 1 - smooth((s - s3) / VERGE_S_DRAWN) : 0);
    const NS = 240, conv = sample((t) => c(t * life), NS);
    const curves = (F: EyeFrame, th0: number, ph0: number, th1: number, ph1: number) => { const yaw = conv.map((v) => th0 + (th1 - th0) * v), pitch = conv.map((v) => ph0 + (ph1 - ph0) * v); return { yaw, pitch, tors: yaw.map((y, i) => listing(F, y, pitch[i])) }; };
    const cR = curves(FR, thR0, phR0, thR, phR), cL = curves(FL, thL0, phL0, thL, phL);
    const per = (a: number, b: number) => Math.abs(a - b) / DEG;
    const convR = per(thR, thR0), convL = per(thL, thL0), conv25 = (per(thR25, thR0) + per(thL25, thL0)) / 2, textbook = Math.atan(ipd / 2 / nearD) / DEG;
    const irises = [R, L].map((E) => { const f = irisField(E, false); f.curve = conv.map((v) => E.r0 * (1 - PUPIL_NEAR_SHARE_DRAWN) * v); return f; });
    const t = (s: number) => s / life;
    const tracks: Track[] = [{ kind: 'limbs', limbs: [eyeLimb(FR, cR.yaw, cR.pitch, cR.tors), eyeLimb(FL, cL.yaw, cL.pitch, cL.tors)] } as LimbsTrack, ...irises, ...lidsAway,
      litTrack('Medial rectus muscle@r', (x) => c(x * life)), litTrack('Medial rectus muscle@l', (x) => c(x * life)),
      ...(['l', 'r'] as const).filter((s) => has(`Accessory nucleus of oculomotor nerve@${s}`)).map((s) => litTrack(`Accessory nucleus of oculomotor nerve@${s}`, (x) => c(x * life), PARA)),
    ];
    const runs: [number, number][] = []; for (let s = s1 - 0.25; s < s2 - 0.1; s += 0.12) runs.push([t(s), t(s + 0.35)]);
    tracks.push({ kind: 'stream', name: 'Motor signal to both medial recti (III)', colors: [MOTOR], radius: 0.0008, minPx: 6, brightness: 1.4, lanes: lanes([pulseLane(motorLine('MR', 'r'), runs, 4, 0.004), pulseLane(motorLine('MR', 'l'), runs, 4, 0.004)]) });
    tracks.push({ kind: 'readout', items: [
      { label: 'Looking at', unit: 'cm', values: sample((x) => (c(x * life) > 0.5 ? nearD * 100 : FAR_M * 100), NS), digits: 0 },
      { label: 'Each eye turned in', unit: '°', values: sample((x) => c(x * life) * (convR + convL) / 2, NS), digits: 1 },
      { label: 'Pupil', unit: 'mm', values: conv.map((v) => R.r0 * 2000 * (1 - (1 - PUPIL_NEAR_SHARE_DRAWN) * v)), digits: 1 },
      { label: 'Between the pupils, this body', unit: 'mm', text: fmt(ipd * 1000, 1) },
      { label: `At ${fmt(nearD * 100)} cm: right, left`, unit: '°', text: `${fmt(convR, 1)}, ${fmt(convL, 1)}` },
      { label: 'atan(half that ÷ distance)', unit: '°', text: fmt(textbook, 1) },
      { label: `At ${readD * 100} cm (reading)`, unit: '°', text: fmt(conv25, 1) },
    ], note: `Computed on this body: the near object is put on the midline ${fmt(nearD * 100)} cm in front of the corneas (the middle of the measured near points, Kasthurirangan 2011), and each eye is turned so that its line of sight, as scanned, passes through it; the turn differs a little from atan(half the distance between the pupils ÷ the distance) because the eyes turn about their centres, behind the corneas. The pupils' narrowing is drawn (${Math.round((1 - PUPIL_NEAR_SHARE_DRAWN) * 100)} %). The lens's own change is shown on the opened Eye.` });
    states.push({ key: 'near', name: 'Looking near: convergence', motion: {
      kind: 'computed', seconds: +life.toFixed(2), shown: +(life * SLOW_VERGE_DRAWN).toFixed(1), loop: true, span: 'Looking from far away to something near, and back',
      note: `The angle each eye turns in is computed from this body's eyes (their centres and corneas as scanned) and the measured near point; the globe is turned whole about its centre, its muscles stretching behind it (drawn rule), and the medial recti light as they contract. How fast the eyes converge (${VERGE_S_DRAWN} s) is drawn, and so is the pupils' narrowing. The lids are taken away.`,
      phases: [
        { at: 0, name: 'Far: the lines of sight nearly parallel', text: `Looking at something far away, the two lines of sight are nearly parallel. The eyes of this body are ${fmt(ipd * 1000)} mm apart (pupil to pupil).`, frame: eyesBox, from: above },
        { at: t(s1), name: 'Near: both eyes turn in', text: `To fuse the image of something near, both medial recti contract (oculomotor nerve, III) and the eyes turn in towards the nose: a vergence movement, the two eyes turning in opposite directions, unlike a saccade. At ${fmt(nearD * 100)} cm each eye turns in about ${fmt((convR + convL) / 2, 1)}° here; at a reading distance of ${readD * 100} cm, ${fmt(conv25, 1)}°.`, frame: eyesBox, from: above, look: ['Medial rectus muscle'] },
        { at: t(s2), name: 'The near triad', text: 'Convergence comes with the other two parts of the near response: the pupils narrow (greater depth of focus) and the ciliary muscle contracts so the lens rounds up (accommodation; see the opened Eye). All three are driven from the midbrain through the oculomotor nerve: convergence by its motor fibres, the pupil and the lens by parasympathetic fibres from the Edinger–Westphal nucleus.', frame: eyesBox, from: front },
        { at: t(s3), name: 'Far again: divergence', text: 'Looking away, the medial recti relax and the eyes diverge; the pupils widen. A pupil that narrows for near but not to light (light–near dissociation, the Argyll Robertson pupil) shows that the two pathways part in the midbrain.', frame: eyesBox, from: above },
      ],
      tracks,
    } });
  }

  // ---------------------------------------------------------------- 03 the vestibulo-ocular reflex: the head turns, the eyes turn back
  {
    const life = TURN_S_DRAWN[4], NS = 240;
    const head = (s: number) => headTurn(s), hv = (s: number) => (head(s + 0.005) - head(s - 0.005)) / 0.01;
    const eye = sample((x) => -VOR_GAIN * head(x * life), NS);
    const cR = { yaw: eye, pitch: eye.map(() => 0), tors: eye.map(() => 0) };
    const peakV = Math.max(...sample((x) => Math.abs(hv(x * life)), 400));
    const tracks: Track[] = [{ kind: 'limbs', limbs: [eyeLimb(FR, cR.yaw, cR.pitch, cR.tors), eyeLimb(FL, cR.yaw, cR.pitch, cR.tors)] } as LimbsTrack, ...lidsAway];
    // eyes held to the body's left (after a turn of the head to the right): the left lateral and the right medial rectus; and the mirror image
    const left = (x: number) => clamp(eye[Math.round(clamp(x) * (NS - 1))] / Math.max(1e-6, Math.max(...eye))), push = (x: number, sg: number) => clamp((sg * -hv(x * life)) / peakV);
    tracks.push(litTrack('Lateral rectus muscle@l', (x) => Math.max(STEP_SHARE_DRAWN * left(x), push(x, 1))), litTrack('Medial rectus muscle@r', (x) => Math.max(STEP_SHARE_DRAWN * left(x), push(x, 1))));
    tracks.push(litTrack('Lateral rectus muscle@r', (x) => push(x, -1)), litTrack('Medial rectus muscle@l', (x) => push(x, -1)));
    // the three-neuron arc from each lateral canal: vestibular nerve, vestibular nucleus, across to the opposite abducens nucleus; on to its lateral rectus, and up the MLF to the other oculomotor nucleus and its medial rectus
    const arc = (s: 'l' | 'r') => {
      const canal = has(`Lateral semicircular canal@${s}`) ? mid(`Lateral semicircular canal@${s}`) : add((s === 'l' ? L : R).globe, [0, 0, -0.08]);
      const vn = has(`Vestibular nuclei@${s}`) ? mid(`Vestibular nuclei@${s}`) : nuc('VI', s);
      const VIII = `Vestibulocochlear nerve (VIII)@${s}`;
      const toNuc = line([{ at: canal }, ...(has(VIII) ? [{ at: nearest(P(VIII), canal) }, { tube: VIII }, { at: nearest(P(VIII), vn) }] : []), { at: vn }], canal, vn);
      const cross_ = resample([vn, [cx, (vn[1] + nuc('VI', other(s))[1]) / 2, (vn[2] + nuc('VI', other(s))[2]) / 2] as Vec3, nuc('VI', other(s))], STEP_DRAWN / 2);
      return { lr: [...toNuc, ...cross_.slice(1), ...motorLine('LR', other(s)).slice(1)], mr: [...toNuc, ...cross_.slice(1), ...mlf(other(s)).slice(1), ...motorLine('MR', s).slice(1)] };
    };
    const spikes = (sg: number): [number, number][] => { const out: [number, number][] = []; let acc = 0; for (let k = 0; k < 2000; k++) { const s = (k / 2000) * life, r = Math.max(0, sg * -hv(s)) * 3.5; acc += r * (life / 2000); if (acc >= 1) { acc -= 1; const tt = s / life; if (tt + 0.12 <= 1) out.push([tt, tt + 0.12]); } } return out; };
    const aR = arc('r'), aL = arc('l'), sR = spikes(1), sL = spikes(-1);
    tracks.push({ kind: 'stream', name: 'Vestibulo-ocular reflex: canal, vestibular and abducens nuclei, eye muscles', colors: [VEST], radius: 0.0008, minPx: 6, brightness: 1.4, lanes: lanes([pulseLane(aR.lr, sR, 4, 0.004), pulseLane(aR.mr, sR, 4, 0.004), pulseLane(aL.lr, sL, 4, 0.004), pulseLane(aL.mr, sL, 4, 0.004)]) });
    const headDeg = sample((x) => (-head(x * life) * 180) / Math.PI, NS);
    tracks.push({ kind: 'trace', title: 'Head and eyes (in the head), turning to the right +', x: { label: 'Time', unit: 's', min: 0, max: life }, y: { label: 'angle', unit: '°', min: -40, max: 40 }, height: 84, drawn: true, marks: [{ y: 0, label: '' }],
      series: [{ name: 'Head', color: '#c8d0dc', values: headDeg }, { name: 'Eyes in the head', color: '#7fe08a', values: eye.map((v) => -(v * 180) / Math.PI) }, { name: 'Gaze in space (head + eyes)', color: '#f5e08a', values: headDeg.map((h, i) => h - (eye[i] * 180) / Math.PI) }] } as TraceTrack);
    tracks.push({ kind: 'readout', items: [
      { label: 'Head turned right', unit: '°', values: headDeg, digits: 0 },
      { label: 'Eyes turned left in the head', unit: '°', values: eye.map((v) => (v * 180) / Math.PI), digits: 0 },
      { label: 'VOR gain (measured)', unit: '', text: `about ${VOR_GAIN.toFixed(1)}` },
    ], note: 'The eyes turn by the head\'s angle times the measured gain of the reflex (about 1: McGarvie et al. 2015), so the gaze stays on the target. The head\'s turn is the drawn one of the hearing state "Turning the head"; the reflex\'s few milliseconds of delay are not shown.' });
    states.push({ key: 'vor', name: 'Head turns, eyes stay on target (VOR)', motion: {
      kind: 'schematic', seconds: life, shown: life * SLOW_VOR_DRAWN, loop: true, span: 'A turn of the head to the right and back, looking at something straight ahead',
      scale: `Shown ${SLOW_VOR_DRAWN} times slower than life, as the turn of the head is in the hearing state; the signals are not timed (the reflex takes a few milliseconds, too short to see at this speed).`,
      note: `The picture turns with the head, so the head stands still on screen and the eyes turn the other way in their orbits; the head's own turn is in the graph. The eyes' angle is the head's times the measured gain (about 1), turning the atlas's globes about their centres; the turn of the head and the pulses' rate are drawn. The canals, vestibulocochlear nerves, vestibular, abducens and oculomotor nuclei, and the eye nerves are the atlas's; the links between the nuclei (across the midline, the medial longitudinal fasciculus) are drawn. The lids are taken away.`,
      phases: [
        { at: 0, name: 'Looking at a target', text: 'The eyes fix on something straight ahead. To keep its image still on the fovea while the head moves, the eyes must turn exactly as much as the head, the other way: the vestibulo-ocular reflex (VOR).', frame: eyesBox, from: above },
        { at: TURN_S_DRAWN[0] / life, name: 'The head turns right: the right canal fires', text: 'Turning the head to the right excites the right lateral semicircular canal (see the Ear). Its vestibular nerve (VIII) drives the right vestibular nuclei, which excite the opposite (left) abducens nucleus: the left lateral rectus (VI) and, by the medial longitudinal fasciculus, the right medial rectus (III). Both eyes turn left. Three neurons, a few milliseconds: one of the fastest reflexes in the body.', frame: eyesBox, from: above, look: ['Lateral rectus muscle@l', 'Medial rectus muscle@r'] },
        { at: TURN_S_DRAWN[1] / life, name: 'Head still: the eyes hold', text: `The head stops; the canal's signal fades and a steady firing holds the eyes where they are. The eyes have turned ${fmt(-headTurn(TURN_S_DRAWN[1]) / DEG)}° in the head while the gaze stayed on the target (the measured gain of the reflex is about ${VOR_GAIN.toFixed(1)}).`, frame: eyesBox, from: above },
        { at: TURN_S_DRAWN[2] / life, name: 'Turning back: the left canal drives', text: 'Turning back to the left excites the left canal: the right lateral rectus and the left medial rectus bring the eyes back. Testing it at the bedside: a quick head turn while the patient looks at the examiner\'s nose; if the eyes slip with the head and need a catch-up saccade, the vestibular side of that ear is weak (the head impulse test). Cold water in one ear (caloric test) drives the same reflex.', frame: eyesBox, from: above, look: ['Lateral rectus muscle@r', 'Medial rectus muscle@l'] },
      ],
      tracks,
    } });
  }

  // ---------------------------------------------------------------- 04 the corneal reflex: touch one cornea, both eyes blink
  {
    const lidOf = (F: EyeFrame) => {
      const s = F.E.side, U = P(`Superior tarsus@${s}`), Lo = P(`Inferior tarsus@${s}`);
      if (U.length < 6 || Lo.length < 6) return null;
      const h = (p: Vec3) => dot(sub(p, F.g), F.u);
      let pu = [U[0], U[1], U[2]] as Vec3, pl = [Lo[0], Lo[1], Lo[2]] as Vec3;
      for (let i = 0; i < U.length; i += 3) { const p: Vec3 = [U[i], U[i + 1], U[i + 2]]; if (h(p) < h(pu)) pu = p; }
      for (let i = 0; i < Lo.length; i += 3) { const p: Vec3 = [Lo[i], Lo[i + 1], Lo[i + 2]]; if (h(p) > h(pl)) pl = p; }
      // the lid turns about a point a little in front of the globe's centre, found so that its margin clears the front of the cornea (a drawn rule)
      const apex = dot(sub(add(F.E.globe, mul(F.E.a, F.E.corneaU)), F.g), F.f) + 0.0006;
      let k = 0; for (; k < 0.008; k += 0.0002) { const cpt = add(F.g, mul(F.f, k)), r = len(sub(pu, cpt)); if (k + r >= apex) break; }
      const c = add(F.g, mul(F.f, k)), ang = (p: Vec3) => Math.atan2(dot(sub(p, c), F.u), dot(sub(p, c), F.f));
      return { c, k, close: Math.max(0.1, ang(pu) - ang(pl)) * LID_OVERLAP_DRAWN, fissure: mul(add(pu, pl), 0.5), gap: h(pu) - h(pl) };
    };
    const lR = lidOf(FR), lL = lidOf(FL);
    if (lR && lL) {
      const up = BLINK_DOWN_S_DRAWN * BLINK_UP_RATIO;
      const sT = BLINK_TOUCH_S_DRAWN, sA = sT + CORNEAL_LAT_S_DRAWN, sB = sA + BLINK_DOWN_S_DRAWN, sC = sB + BLINK_SHUT_S_DRAWN, sD = sC + up, life = sD + BLINK_REST_S_DRAWN;
      const C = clockOf([[0, 0], [sT, sT * SLOW_BLINK_DRAWN], [sA, sT * SLOW_BLINK_DRAWN + LAT_SHOWN_DRAWN], [life, sT * SLOW_BLINK_DRAWN + LAT_SHOWN_DRAWN + (life - sA) * SLOW_BLINK_DRAWN]]);
      const shut = (s: number) => (s < sA ? 0 : s < sB ? smooth((s - sA) / BLINK_DOWN_S_DRAWN) : s < sC ? 1 : s < sD ? 1 - smooth((s - sC) / up) : 0);
      const NS = 360, lidCurve = (l: NonNullable<typeof lR>) => sample((x) => l.close * shut(C.lifeAt(x)), NS);
      const lidLimb = (F: EyeFrame, l: NonNullable<typeof lR>): Limb => ({ kind: 'part', side: F.E.side, region: { at: l.fissure, dir: F.u, from: -0.0008, to: 0.0022, half: 0.022, band: 0.006 },
        hinges: [{ name: 'hold', centre: l.c, axis: F.s, curve: [0, 0] }, { name: 'upper lid', centre: l.c, axis: F.s, curve: lidCurve(l), along: F.f, from: F.E.Rg * LID_FRONT_DRAWN[0] - l.k, to: F.E.Rg * LID_FRONT_DRAWN[1] - l.k }], bones: [] });
      const tracks: Track[] = [{ kind: 'limbs', limbs: [lidLimb(FR, lR), lidLimb(FL, lL)] } as LimbsTrack];
      const oo = (s: 'l' | 'r') => `Palpebral part of orbicularis oculi@${s}`;
      for (const s of ['l', 'r'] as const) { tracks.push(litTrack(oo(s), (x) => { const lf = C.lifeAt(x); return lf >= sA - 0.004 && lf < sC ? 1 : 0; })); tracks.push(litTrack(`Levator palpebrae superioris@${s}`, (x) => { const lf = C.lifeAt(x); return lf >= sA - 0.012 && lf < sC + 0.02 ? 1 : 0; }, CALM, 0.35)); }
      // the arc: the right cornea, the ophthalmic nerve (V1) to the trigeminal root, the spinal trigeminal nucleus (drawn), both facial motor nuclei, both facial nerves to the orbicularis oculi
      const cornea = add(R.globe, mul(R.a, R.corneaU)), fm = (s: 'l' | 'r'): Vec3 => (has(`Motor nucleus of facial nerve@${s}`) ? mid(`Motor nucleus of facial nerve@${s}`) : add(nuc('VI', s), [0, -0.004, 0.002]));
      const trig: Vec3 = [cx - 0.004, fm('r')[1] - TRIG_BELOW_DRAWN, fm('r')[2]];
      const V1 = 'Ophthalmic nerve@r', root = 'Sensory root of trigeminal nerve@r';
      const aff = line([{ at: cornea }, ...(has(V1) ? [{ at: nearest(P(V1), cornea) }, { tube: V1 }] : []), ...(has(root) ? [{ tube: root }] : []), { at: trig }], cornea, trig);
      const toNuc = (s: 'l' | 'r') => resample(([trig, [cx, trig[1] + 0.002, trig[2] + 0.002], fm(s)] as Vec3[]).filter((_, i) => s === 'l' || i !== 1), STEP_DRAWN / 4);
      const VII = (s: 'l' | 'r') => `Facial nerve (VII)@${s}`;
      const eff = (s: 'l' | 'r') => { const to = mid(oo(s)); return line([{ at: fm(s) }, ...(has(VII(s)) ? [{ at: nearest(P(VII(s)), fm(s)) }, { tube: VII(s) }, { at: nearest(P(VII(s)), to) }] : []), { at: to }], fm(s), to); };
      const t = (s: number) => C.tOf(s), split = [sT, sT + CORNEAL_LAT_S_DRAWN * 0.4, sT + CORNEAL_LAT_S_DRAWN * 0.55, sA];
      tracks.push({ kind: 'stream', name: 'Touch on the right cornea', colors: [TOUCH], radius: 0.0012, minPx: 10, brightness: 1.6, lanes: lanes([pulseLane([add(cornea, mul(R.a, 0.008)), cornea], [[t(sT) - 0.02, t(sT) + 0.005]], 1, 0)]) });
      tracks.push({ kind: 'stream', name: 'Afferent: ophthalmic nerve (V1), trigeminal nucleus', colors: [AFF], radius: 0.0008, minPx: 6, brightness: 1.4, lanes: lanes([pulseLane(aff, [[t(split[0]), t(split[1])]], 5, 0.004), pulseLane(toNuc('r'), [[t(split[1]), t(split[2])]], 3, 0.003), pulseLane(toNuc('l'), [[t(split[1]), t(split[2])]], 3, 0.003)]) });
      tracks.push({ kind: 'stream', name: 'Efferent: facial nerves (VII), both sides', colors: [MOTOR], radius: 0.0008, minPx: 6, brightness: 1.4, lanes: lanes([pulseLane(eff('r'), [[t(split[2]), t(split[3])]], 5, 0.004), pulseLane(eff('l'), [[t(split[2]), t(split[3])]], 5, 0.004)]) });
      tracks.push({ kind: 'readout', items: [
        { label: 'Time', unit: 'ms', values: sample((x) => C.lifeAt(x) * 1000, NS), digits: 0 },
        { label: 'Upper lids closed', unit: '%', values: sample((x) => shut(C.lifeAt(x)) * 100, NS), digits: 0 },
        { label: 'Lid turn to shut, right', unit: '°', text: fmt(lR.close / DEG) },
        { label: 'Lid gap, this body', unit: 'mm', text: fmt(lR.gap * 1000, 1) },
        { label: 'Closing (measured)', unit: 'ms', text: `${BLINK_DOWN_MS[0]}–${BLINK_DOWN_MS[1]}` },
        { label: 'Opening', unit: '', text: `about ${BLINK_UP_RATIO}× slower` },
        { label: 'Blinks at rest', unit: 'a minute', text: `about ${BLINK_PER_MIN}` },
      ], note: `The closing time (${fmt(BLINK_DOWN_S_DRAWN * 1000)} ms used), the slower opening and the resting rate are measured (Willett et al. 2023). The lid's turn is computed on this body: from the upper lid's margin down to the lower lid's. The reflex's latency (${fmt(CORNEAL_LAT_S_DRAWN * 1000)} ms) and its split between the nerves are drawn: a touch on the cornea is answered somewhat later than the R2 of the electrically evoked blink reflex (about ${R2_MS[0]}–${R2_MS[1]} ms).` });
      const lidsBox: [Vec3, Vec3] = [[cx - 0.05, R.globe[1] - 0.02, R.globe[2] - 0.005], [cx + 0.05, R.globe[1] + 0.02, R.globe[2] + 0.03]];
      const wide: [Vec3, Vec3] = [[cx - 0.06, fm('r')[1] - 0.02, fm('r')[2] - 0.01], [cx + 0.06, R.globe[1] + 0.03, R.globe[2] + 0.03]];
      states.push({ key: 'blink', name: 'Corneal reflex: both eyes blink', motion: {
        kind: 'schematic', seconds: +life.toFixed(3), shown: +C.shown.toFixed(1), loop: true, uneven: true, span: 'A touch on the right cornea, and the blink of both eyes',
        scale: `Shown ${SLOW_BLINK_DRAWN} times slower than life, except the ${fmt(CORNEAL_LAT_S_DRAWN * 1000)} ms latency (drawn), held ${LAT_SHOWN_DRAWN} s on screen so its path can be followed.`,
        note: `The lids, the orbicularis oculi, the levator, the ophthalmic and facial nerves and the facial motor nuclei are the atlas's; the spinal trigeminal nucleus and the links between the nuclei are drawn. Each upper lid is turned down over the eye, about a point found so that its margin clears the cornea, until it meets the lower lid along its margin (a drawn rule: in life the lid slides over the eye and changes shape); the lower lid is left still.`,
        phases: [
          { at: 0, name: 'The cornea is touched', text: 'A wisp of cotton touches the right cornea. Its free nerve endings belong to the ophthalmic division of the trigeminal nerve (V1): the afferent limb.', frame: lidsBox, from: front },
          { at: t(sT) + 0.005, name: 'V1 to the trigeminal nucleus, then both facial nuclei', text: 'The signal runs back in the ophthalmic nerve and the trigeminal root to the spinal trigeminal nucleus of the brainstem, whose neurons reach the facial motor nuclei of both sides. That is why touching one cornea makes both eyes blink: a direct and a consensual response.', frame: wide, from: above },
          { at: t(split[2]), name: 'Facial nerve (VII) to the orbicularis oculi', text: 'The facial nerves carry the command to the orbicularis oculi of both eyes (the efferent limb). At the same moment the levator palpebrae (oculomotor nerve) is switched off (blue), so the lid can fall.', frame: wide, from: front },
          { at: t(sA), name: 'Both lids close', text: `The upper lids sweep down in about ${BLINK_DOWN_MS[0]}–${BLINK_DOWN_MS[1]} ms, wiping the cornea and spreading the tear film. If the right cornea is touched and only the left eye blinks, the right facial nerve is weak; if neither blinks, but both do when the left cornea is touched, the right V1 is damaged.`, frame: lidsBox, from: front },
          { at: t(sC), name: 'The lids open again, more slowly', text: `The orbicularis relaxes and the levator lifts the lid again, about ${BLINK_UP_RATIO} times more slowly than it closed. Without a touch, we blink about ${BLINK_PER_MIN} times a minute.`, frame: lidsBox, from: front },
        ],
        tracks,
      } });
    }
  }
  return states;
}
export const eyeMoves: BodyMotion = {
  key: 'eyemove', title: 'Moving the eyes',
  study: [], organs: ['Eye movements'],
  needs: ['Eyeball.g', 'Extra-ocular muscles.g', 'Oculomotor nerve (III)', 'Abducens nerve (VI)', 'Trochlear nerve (IV)'],
  build: buildMoves,
};

export const vision: BodyMotion = {
  key: 'vision', title: 'Vision: the eye',
  study: [], organs: ['Eye'],
  needs: ['Lens@r', 'Iris@r', 'Cornea@r', 'Fovea centralis@r', 'Optic nerve (II)@r'],
  build: buildEye,
};
export const visualPath: BodyMotion = {
  key: 'visualpath', title: 'Vision: the pathway',
  study: [], organs: ['Visual pathway'],
  needs: ['Lens', 'Iris', 'Cornea', 'Fovea centralis', 'Optic nerve (II)', 'Optic chiasm', 'Optic tract', 'Lateral geniculate body'],
  build: buildPath,
};
