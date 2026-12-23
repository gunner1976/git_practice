/**
 * The muscle's own physics, for the exercises (./exercise.ts): a Hill-type muscle, written here (no code taken from any
 * solver). A muscle's force is its activation times the active force–length and force–velocity factors times its
 * maximum isometric force, plus a passive force when it is stretched past its optimal length:
 *
 *   F / F0 = a · fL(l) · fV(v) + fP(l)        l = fibre length / optimal fibre length, v = fibre speed / maximum speed
 *
 * Sources.
 *   The form is the classical Hill-type model, the one the Flexodeal finite-element solver builds into its fibres
 *   (Almonacid et al. 2024, SIAM J Appl Math 84:S538, https://doi.org/10.1137/22M1506985, not opened; Wakeling et al.
 *   2020, "The energy of muscle contraction. I", Front Physiol 11:813, CC BY, PMC7487973, opened: "the muscle tissue as
 *   nearly incompressible", bulk modulus 10^6 Pa for muscle, maximum isometric stress 200 kPa). Flexodeal itself
 *   (LGPL-2.1) is not shipped, linked or copied: its fitted curves are not used.
 *   The curves' shapes are the generic ones of Hill-type models, written in the simple forms below. Their constants are
 *   the commonly used ones (Thelen 2003, J Biomech Eng 125:70, and Zajac 1989, Crit Rev Biomed Eng 17:359; neither
 *   opened for this build): named here `_DRAWN` because they are chosen, not measured on this body.
 *   That a lengthening muscle resists with more than its isometric force, and that shortening faster gives less force,
 *   is Hill's and Katz's classical finding (Hill 1938, Proc R Soc B 126:136; Katz 1939, J Physiol 96:45; not opened),
 *   as every physiology text gives it (OpenStax A&P 2e, 10.4).
 *
 * Near-constant volume. Muscle is mostly water and keeps its volume as it changes length (Wakeling 2020, above: small
 * changes of volume do occur). So a fibre bundle that shortens to a share s of its length widens by 1/√s across: the
 * bulge, computed, in ./muscleaction.ts `thicken` from the change in length of each belly and from its fibres
 * shortening against the tendon as it works.
 */

/** active force–length: a bell about the optimal length, exp(−(l − 1)² / γ). γ = 0.45 as in Thelen 2003 (not opened). Drawn */
export const FL_WIDTH_DRAWN = 0.45;
/** passive force–length: (e^{k(l − 1)/ε0} − 1) / (e^k − 1), rising from the optimal length, 1 F0 at a strain of ε0. k = 4 and ε0 = 0.6 (Thelen 2003, not opened). Drawn */
export const FP_K_DRAWN = 4, FP_STRAIN_DRAWN = 0.6;
/** force–velocity, shortening: Hill's hyperbola (1 − v) / (1 + v / a), with a = 0.25 (the usual value; Zajac 1989, not opened). Drawn */
export const FV_A_DRAWN = 0.25;
/** force–velocity, lengthening: rises from 1 to a plateau of this many F0 (Hill-type models use 1.4 to 1.8; Thelen 2003 1.4–1.8, not opened). Drawn */
export const FV_ECC_MAX_DRAWN = 1.5;
/** how fast the lengthening side approaches its plateau: half way at this share of the maximum speed. Drawn */
export const FV_ECC_HALF_DRAWN = 0.1;
/** maximum shortening speed, optimal fibre lengths a second: 10 is the usual value for human muscle (Zajac 1989, not opened). Drawn */
export const VMAX_DRAWN = 10;

/** active force–length factor, 0 to 1 */
export const fL = (l: number) => Math.exp(-((l - 1) ** 2) / FL_WIDTH_DRAWN);
/** passive force–length factor (0 at and below the optimal length) */
export const fP = (l: number) => (l <= 1 ? 0 : (Math.exp((FP_K_DRAWN * (l - 1)) / FP_STRAIN_DRAWN) - 1) / (Math.exp(FP_K_DRAWN) - 1));
/** force–velocity factor; v is the fibre's speed over the maximum, shortening positive (so a lengthening muscle has v < 0) */
export function fV(v: number) {
  if (v >= 0) return Math.max(0, (1 - v) / (1 + v / FV_A_DRAWN));
  const u = -v;
  return 1 + (FV_ECC_MAX_DRAWN - 1) * (u / (u + FV_ECC_HALF_DRAWN));
}
/** points of a curve for a still line in a trace: xs and the factor at each */
export function curvePoints(f: (x: number) => number, lo: number, hi: number, n = 64) {
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < n; i++) { const x = lo + ((hi - lo) * i) / (n - 1); xs.push(x); ys.push(f(x)); }
  return { xs, ys };
}
