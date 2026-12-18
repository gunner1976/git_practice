/**
 * Digestion, on the body itself: a meal followed from the first bite to the rectum, in five states.
 *   01 Chewing and swallowing  the jaw opens and closes at its measured hinge, the salivary glands glow, the tongue pushes
 *                              the bolus back, the soft palate rises, the epiglottis folds down over the larynx, and a
 *                              contraction wave carries the bolus down the oesophagus into the stomach. Close to real time.
 *   02 Stomach                 one peristaltic wave (three a minute) running to the pylorus: chyme pushed forward, a few mL
 *                              squirted into the duodenum, the rest thrown back (retropulsion).
 *   03 Small intestine         segmentation at its measured rates; bile from the gallbladder and pancreatic juice down
 *                              their ducts; chyme mixed to and fro over the villi. Real time.
 *   04 Large intestine         about a day: haustral churning, water absorbed, a mass movement, the rectum filling.
 *   05 The meal, stage by stage the whole journey, each of nine stages given the same time on screen (for the quiz),
 *                              with the hormones and what is being digested drawn as graphs and the pH where the meal is.
 *
 * SCHEMATIC, every state, with what is measured said in each note. The shapes are the atlas's. Measured and applied:
 * the rate and the gape of chewing, the speed of the oesophageal wave and when the lower sphincter closes (scaled to this
 * body's oesophagus), three gastric waves a minute and 3 mL a wave, segmentation 12 and 8 times a minute, haustral
 * contractions every 30 minutes, the transit times of each stage. Drawn: the movement of the soft palate, the epiglottis,
 * the tongue and the hyoid; how far the stomach and gut walls narrow; the line through the small intestine (the atlas
 * models jejunum and ileum as one mass: see gutpath.ts); the levels of the hormones. Every number is a constant below
 * with its source; a drawing choice ends in _DRAWN. Sources opened for this file:
 *   OpenStax Anatomy and Physiology 2e, 23.2 to 23.7 (https://openstax.org/books/anatomy-and-physiology-2e/pages/23-1-overview-of-the-digestive-system);
 *   Pasinato et al. 2017, CoDAS 29(2), doi 10.1590/2317-1782/20172016074 (chewing: rate and vertical range, full text);
 *   Fuentes et al. 2018, BioMed Res Int, PMC6140131 (chewing: cycles before the first swallow, full text);
 *   Roman, Lin, Pandolfino and Kahrilas 2010, Am J Gastroenterol 106:443, PMC3049837 (the oesophageal wave: latency to the
 *   contractile deceleration point and to the closing of the lower sphincter, full text);
 *   Pandolfino et al. 2009, Neurogastroenterol Motil, PMC2883458 (the fast and slow segments of the oesophageal wave, full text).
 *   Fallingborg 1999, Dan Med Bull 46:183 (pH along the gut): its abstract seen in a search result only.
 *
 * How the picture is made (see ../player.ts):
 *   jaw            a `rigid` track turns the mandible and the lower teeth about the line through the two condyles; a
 *                  `field` carries the soft tissue below the occlusal plane with it (tongue, floor of the mouth, gums of
 *                  the lower jaw, chin, skin), worked out from the same turn;
 *   soft palate,   `keys` on the whole part (no shader slot): turned about its front edge, about its base, and raised
 *   epiglottis,
 *   tongue, hyoid
 *   gut walls      `deform` tracks: radial narrowing waves along straight pieces of the oesophagus (three) and the
 *                  stomach (two), the haustra of the colon; colour for segmentation and for glands that secrete;
 *   food           `stream` tracks along the gut's lines (gutpath.ts): bolus, chyme, faeces; bile and pancreatic juice.
 */
import { sample, through, type Curve, type DeformTrack, type MotionPhase, type StreamLane, type Track, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { measureGut, type Gut } from './gutpath.ts';

// ---------------------------------------------------------------- chewing
/** Chewing rate. measured: 1.29 ± 0.16 Hz in habitual chewing of a gummy candy, cycle 0.76 s (Pasinato et al. 2017, CoDAS 29(2), table 2; https://doi.org/10.1590/2317-1782/20172016074). 1.46 ± 0.21 cycles/s for peanuts (Fuentes et al. 2018, BioMed Res Int; https://pmc.ncbi.nlm.nih.gov/articles/PMC6140131/) */
const CHEW_HZ = 1.29;
/** How far the chin goes down in a chewing cycle. measured: vertical range 12.43 ± 3.11 mm, a chin marker against a forehead marker (Pasinato et al. 2017, table 2, as above) */
const GAPE_M = 0.01243;
/** Cycles before the first swallow. measured: mean 21.6, median 18, range 10 to 49, for 3.5 g of peanuts (Fuentes et al. 2018, as above). Said in the text; four are shown */
const CYCLES_MEDIAN = 18;
/** Chewing cycles shown before the swallow. Drawn: four of the median eighteen, to keep the state short */
const CHEW_SHOWN_DRAWN = 4;
/** Saliva. measured: 1 to 1.5 L a day, 99.4 % water, pH 6.35 to 6.85 (OpenStax A&P 2e, 23.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/23-3-the-mouth-pharynx-and-esophagus) */
const SALIVA = { lPerDay: '1–1.5', ph: '6.35–6.85' };
/** Swallowing, the whole of it. measured: "about 4 to 8 seconds for solid or semisolid food, and about 1 second for very soft food and liquids" (OpenStax A&P 2e, 23.3, as above) */
const DEGLUTITION_S = '4–8';

// ---------------------------------------------------------------- swallowing
/** The oral (voluntary) phase: the tongue presses the bolus back against the palate into the oropharynx. Drawn: 1 s (the source gives the whole swallow only) */
const ORAL_DRAWN = 1.0;
/** The pharyngeal phase, from the bolus at the back of the tongue to its entry into the oesophagus. Drawn: 0.75 s */
const PHARYNX_DRAWN = 0.75;
/** When the upper oesophageal sphincter relaxes, after the pharyngeal phase begins. Drawn: 0.3 s */
const UES_AFTER_DRAWN = 0.3;
/** The oesophageal wave. measured: median latency from the relaxation of the upper sphincter to the contractile deceleration point 6.0 s (5th to 95th percentile 4.8 to 7.6), and to the contraction of the lower sphincter 9.2 s (6.5 to 11.5); the deceleration point lay about 20.1 cm from the pharynx in a median oesophageal length of about 31 cm (Roman, Lin, Pandolfino and Kahrilas 2010, Am J Gastroenterol 106:443; https://pmc.ncbi.nlm.nih.gov/articles/PMC3049837/). The wave runs fast above the deceleration point and slowly below it (median 4.2 and 1.0 cm/s: Pandolfino et al. 2009, Neurogastroenterol Motil; https://pmc.ncbi.nlm.nih.gov/articles/PMC2883458/). Here the two latencies are applied to this body's oesophagus, the deceleration point at the same share of its length */
const CDP_LATENCY = 6.0, LES_LATENCY = 9.2, CDP_SHARE = 0.71, FAST_CM_S = 4.2, SLOW_CM_S = 1.0;
/** Oesophagus length. measured: approximately 25.4 cm (OpenStax A&P 2e, 23.3, as above) */
const OESOPHAGUS_CM = 25.4;
/** How long the narrowing lasts at one place as the wave passes, and the stretch ahead of it that the bolus distends: seconds. Drawn */
const SQUEEZE_S_DRAWN = 2.4, BULGE_S_DRAWN = 1.0;
/** How much the oesophagus narrows (a share of its radius) and how much the bolus widens it. Drawn */
const SQUEEZE_DRAWN = -0.55, BULGE_DRAWN = 0.25;
/** How far ahead of the contraction the bolus rides: metres. Drawn */
const LEAD_DRAWN = 0.02;
/** After the bolus enters the stomach: receptive relaxation, shown for this long. Drawn */
const AFTER_DRAWN = 1.6;
/** The soft palate's turn up and back about its front edge, the epiglottis's turn down over the laryngeal inlet about its base (radians), and the rise of the hyoid and larynx (metres, up and forwards). Drawn: the directions are the textbook's, the sizes are not measured here */
const PALATE_TURN_DRAWN = 0.55, EPIGLOTTIS_TURN_DRAWN = -1.35, HYOID_RISE_DRAWN: Vec3 = [0, 0.015, 0.008];
/** The tongue pressed up and back against the palate in the oral phase: metres. Drawn */
const TONGUE_PUSH_DRAWN: Vec3 = [0, 0.004, -0.005];

// ---------------------------------------------------------------- stomach
/** Mixing waves. measured: "at intervals of approximately 20 seconds"; the pylorus "holds around 30 mL"; "about 3 mL of chyme at a time" through the pyloric sphincter; emptied "within 2 to 4 hours", "6 hours or longer" for fatty chyme; capacity "as much as 4 liters"; HCl gives pH 1.5 to 3.5; the gastric phase of secretion "lasts 3 to 4 hours" (OpenStax A&P 2e, 23.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/23-4-the-stomach) */
const WAVE_S = 20, PYLORUS_ML = 30, SQUIRT_ML = 3, EMPTY_H = '2–4', FATTY_H = 6, STOMACH_L = 4, STOMACH_PH = '1.5–3.5';
/** How long a wave takes to run from the body of the stomach to the pylorus, as a share of the interval between waves. Drawn */
const WAVE_RUN_DRAWN = 0.75;
/** How much the body and the antrum narrow as a wave passes (shares of their distance from the line). Drawn: the antrum's waves are the strong ones */
const BODY_SQUEEZE_DRAWN = -0.18, ANTRUM_SQUEEZE_DRAWN = -0.45;
/** A meal, for the sum in the readout. Drawn */
const MEAL_ML_DRAWN = 1000;

// ---------------------------------------------------------------- small intestine
/** Segmentation and transit. measured: about 12 a minute in the duodenum, about 8 in the ileum; "about 3 to 5 hours for all chyme to leave the small intestine"; the migrating motility complex takes "90 to 120 minutes" to reach the end of the ileum; 3.05 m long in life (duodenum 25.4 cm, jejunum 0.9 m, ileum 1.8 m); villi 0.5 to 1 mm long, 20 to 40 a square millimetre; surface enlarged more than 600-fold; 90 % of the water absorbed here (OpenStax A&P 2e, 23.5; https://openstax.org/books/anatomy-and-physiology-2e/pages/23-5-the-small-and-large-intestines) */
const SEG_DUODENUM = 12, SEG_ILEUM = 8, SMALL_H = '3–5', MMC_MIN = '90–120', SMALL_M = 3.05;
/** Bile and pancreatic juice. measured: "about one liter of bile each day"; "over a liter of pancreatic juice each day", pH 7.1 to 8.2 (OpenStax A&P 2e, 23.6; https://openstax.org/books/anatomy-and-physiology-2e/pages/23-6-accessory-organs-in-digestion-the-liver-pancreas-and-gallbladder) */
const BILE_L = 1, PANCREATIC = { l: '>1', ph: '7.1–8.2' };
/** Fluid. measured: about 9 L enter the small intestine a day, about 90 % of it absorbed there; less than 1 L enters the large intestine (OpenStax A&P 2e, 23.7; https://openstax.org/books/anatomy-and-physiology-2e/pages/23-7-chemical-digestion-and-absorption-a-closer-look) */
const FLUID_L = 9;
/** How much the gallbladder shrinks when it contracts (a share of its size). Drawn */
const GALLBLADDER_SQUEEZE_DRAWN = -0.22;
/** How far chyme is carried to and fro by segmentation: metres. Drawn */
const SLOSH_M_DRAWN = 0.008;

// ---------------------------------------------------------------- large intestine
/** The large intestine. measured: residue lingers "typically for 12 to 24 hours"; haustral contractions "about every 30 minutes, and each last about 1 minute"; mass movements "three or four times per day"; of 500 mL of residue entering the caecum a day about 150 mL become faeces; the rectum is the final 20.3 cm (OpenStax A&P 2e, 23.5, as above) */
const LARGE_H = '12–24', HAUSTRA_MIN = 30, MASS_PER_DAY = '3–4', RESIDUE_ML = 500, FAECES_ML = 150;
/** pH along the gut. seen in a search result only (the abstract of Fallingborg 1999, Dan Med Bull 46:183, PubMed 10421978, which could not be opened): about 6 in the duodenum, rising to about 7.4 in the terminal ileum, 5.7 in the caecum, 6.7 in the rectum. The stomach's is OpenStax's 1.5 to 3.5 (2.5 drawn); the mouth's is saliva's 6.35 to 6.85 (6.6 drawn) */
const PH = { mouth: 6.6, stomach: 2.5, duodenum: 6, ileum: 7.4, caecum: 5.7, rectum: 6.7 };
/** How much the haustra narrow and swell (a share of the radius). Drawn */
const HAUSTRA_DRAWN = -0.16;

// ---------------------------------------------------------------- the whole meal
/** How long each stage lasts in life, for the stage-by-stage state: mid values of the ranges above (stomach 3 h of 2 to 4; small intestine 4 h of 3 to 5; large intestine 18 h of 12 to 24). Drawn as mid values */
const STOMACH_S_DRAWN = 3 * 3600, SMALL_S_DRAWN = 4 * 3600, LARGE_S_DRAWN = 18 * 3600;
/** How long each of the nine stages is shown: seconds. Drawn */
const STAGE_SHOWN_DRAWN = 4.5;

// ---------------------------------------------------------------- colours of what flows
const FOOD: Vec3 = [0.98, 0.78, 0.42], CHYME: Vec3 = [0.95, 0.93, 0.78], ACID: Vec3 = [0.98, 0.98, 0.9], GUTCHYME: Vec3 = [0.85, 0.82, 0.2];
const LIQUID: Vec3 = [0.72, 0.5, 0.2], FAECES: Vec3 = [0.42, 0.24, 0.08], BILE: Vec3 = [0.35, 0.85, 0.2], JUICE: Vec3 = [0.6, 0.88, 1];
/** dots' radius (metres) and least size on screen. Drawn: each dot stands for a little of the food, not a particle */
const DOT_DRAWN = 0.0032, DOT_PX_DRAWN = 4;

// ---------------------------------------------------------------- helpers
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
/** a piecewise-linear map from life (seconds) to the state's t: each stretch of life [l0, l1] to [u0, u1] */
interface Clock { u(life: number): number; life(u: number): number }
function clock(map: [number, number, number, number][]): Clock {
  return {
    u: (l) => { for (const [l0, l1, u0, u1] of map) if (l <= l1 || map[map.length - 1][1] === l1) return lerp(u0, u1, clamp((l - l0) / (l1 - l0 || 1))); return 1; },
    life: (u) => { for (const [l0, l1, u0, u1] of map) if (u <= u1 + 1e-9) return lerp(l0, l1, clamp((u - u0) / (u1 - u0 || 1))); return map[map.length - 1][1]; },
  };
}
const N = 600;

/** the swallow's timeline in life, seconds from the first bite */
interface Swallow { chewEnd: number; oralEnd: number; pharynxEnd: number; ues: number; lesShut: number; end: number; L: number; Lm: number; tongueBack: number; wave(dt: number): number; bolus(life: number): number }
function swallowTimeline(g: Gut, cycles: number): Swallow {
  const chewEnd = cycles / CHEW_HZ, oralEnd = chewEnd + ORAL_DRAWN, pharynxEnd = oralEnd + PHARYNX_DRAWN, ues = oralEnd + UES_AFTER_DRAWN;
  const L = g.oesophagus.length, Lm = g.mouth.length, cdp = L * CDP_SHARE;
  // where the wave is (metres down this oesophagus) a time dt after the upper sphincter relaxed: the measured latencies, fast then slow
  const wave = (dt: number) => (dt <= 0 ? 0 : dt <= CDP_LATENCY ? (cdp * dt) / CDP_LATENCY : Math.min(L, cdp + ((L - cdp) * (dt - CDP_LATENCY)) / (LES_LATENCY - CDP_LATENCY)));
  // the back of the tongue: the second landmark of the mouth's line
  let tongueBack = Lm * 0.35;
  { const p = g.mouth.pts; let s = 0, best = Infinity; for (let i = 1; i < p.length; i++) { s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]); const d = Math.abs(p[i][2] - (p[0][2] - 0.6 * (p[0][2] - p[p.length - 1][2]))); if (d < best && s < Lm * 0.7) { best = d; tongueBack = s; } } }
  const lesShut = ues + LES_LATENCY, end = lesShut + AFTER_DRAWN;
  // the head of the bolus, metres along mouth + oesophagus
  const bolus = (l: number) => {
    if (l < chewEnd) return 0.012 + 0.003 * Math.sin(2 * Math.PI * CHEW_HZ * l);
    if (l < oralEnd) return lerp(0.012, tongueBack, ss(chewEnd, oralEnd, l));
    if (l < pharynxEnd) return lerp(tongueBack, Lm + 0.01, ss(oralEnd, pharynxEnd, l));
    return Math.max(Lm + 0.01, Lm + Math.min(L + 0.05, wave(l - ues) + LEAD_DRAWN));
  };
  return { chewEnd, oralEnd, pharynxEnd, ues, lesShut, end, L, Lm, tongueBack, wave, bolus };
}

/** the tracks of chewing and swallowing, timed by `c` (life seconds to t) over the stretch of t from u0 to u1; `glands`: which salivary glands glow */
function swallowTracks(g: Gut, S: Swallow, c: Clock, glands: string[]): Track[] {
  const tracks: Track[] = [], lifeAt = (u: number) => c.life(u);
  const inSwallow = (u: number) => lifeAt(u) <= S.end;
  // ---- the jaw: open and shut, a smooth cycle at the measured rate, only while chewing
  const open = sample((u) => { const l = lifeAt(u); return l < S.chewEnd && inSwallow(u) ? 0.5 * (1 - Math.cos(2 * Math.PI * CHEW_HZ * l)) : 0; }, N);
  if (g.jaw) {
    const j = g.jaw;
    tracks.push({ kind: 'rigid', parts: ['Mandible', 'Lower medial incisor', 'Lower lateral incisor', 'Lower canine', 'Lower first premolar', 'Lower second premolar', 'Lower first molar tooth', 'Lower second molar tooth'], pivot: j.pivot, turn: [j.axis[0] * j.angle, j.axis[1] * j.angle, j.axis[2] * j.angle], curve: open });
    tracks.push({ kind: 'field', box: j.box, dims: j.dims, values: j.weight, curve: open, except: ['bone', 'tooth', 'cartilage'] });
  }
  // ---- salivary glands: glow while chewing (saliva, with amylase and lipase)
  const glow = sample((u) => { const l = lifeAt(u); return ss(-0.2, 0.6, l) * (1 - ss(S.oralEnd, S.oralEnd + 1, l)); }, N);
  for (const gl of glands) tracks.push({ kind: 'deform', part: gl, mode: 'colour', origin: [0, 0, 0], colors: glow.map((v) => [0.25, 0.85, 1, 0.75 * v]), glow: 0.6 });
  // ---- oral phase: the tongue presses up and back
  const k = (l: number) => clamp(c.u(l));
  tracks.push({ kind: 'keys', part: 'Tongue', keys: [{ at: 0, pos: [0, 0, 0] }, { at: k(S.chewEnd), pos: [0, 0, 0] }, { at: k(S.chewEnd + ORAL_DRAWN * 0.6), pos: TONGUE_PUSH_DRAWN }, { at: k(S.pharynxEnd + 0.3), pos: [0, 0, 0] }] });
  // ---- pharyngeal phase: the soft palate rises, the larynx rises, the epiglottis folds down over its inlet
  const up = (a: number, b: number) => [{ at: 0, rot: [0, 0, 0] as Vec3 }, { at: k(a), rot: [0, 0, 0] as Vec3 }, { at: k(a + 0.25), rot: [1, 0, 0] as Vec3 }, { at: k(b), rot: [1, 0, 0] as Vec3 }, { at: k(b + 0.4), rot: [0, 0, 0] as Vec3 }];
  if (g.palate) for (const part of ['Soft palate', 'Uvula of palate']) tracks.push({ kind: 'keys', part, pivot: g.palate, keys: up(S.oralEnd - 0.15, S.pharynxEnd).map((x) => ({ at: x.at, rot: [x.rot[0] * PALATE_TURN_DRAWN, 0, 0] as Vec3 })) });
  const rise = up(S.oralEnd, S.pharynxEnd + 0.1);
  if (g.hyoid) tracks.push({ kind: 'keys', part: 'Hyoid bone', keys: rise.map((x) => ({ at: x.at, pos: [HYOID_RISE_DRAWN[0] * x.rot[0], HYOID_RISE_DRAWN[1] * x.rot[0], HYOID_RISE_DRAWN[2] * x.rot[0]] as Vec3 })) });
  if (g.epiglottis) tracks.push({ kind: 'keys', part: 'Epiglottis', pivot: g.epiglottis, keys: rise.map((x) => ({ at: x.at, rot: [EPIGLOTTIS_TURN_DRAWN * x.rot[0], 0, 0] as Vec3, pos: [HYOID_RISE_DRAWN[0] * x.rot[0], HYOID_RISE_DRAWN[1] * x.rot[0], HYOID_RISE_DRAWN[2] * x.rot[0]] as Vec3 })) });
  // ---- the oesophageal wave: a narrowing that runs down each straight piece, the bolus widening the wall just ahead of it
  // the wall at the top of the oesophagus, over the state's t: widened as the bolus arrives, then squeezed
  const life0 = S.ues;
  const wall = (dl: number) => (dl < -BULGE_S_DRAWN || dl > SQUEEZE_S_DRAWN ? 0 : dl < 0 ? BULGE_DRAWN * Math.sin((Math.PI * (dl + BULGE_S_DRAWN)) / BULGE_S_DRAWN) : SQUEEZE_DRAWN * Math.sin((Math.PI * dl) / SQUEEZE_S_DRAWN));
  // the time the wave reaches a distance s down the oesophagus, after the sphincter relaxed (the inverse of S.wave)
  const arrive = (s: number) => { let lo = 0, hi = LES_LATENCY; for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (S.wave(m) < s) lo = m; else hi = m; } return (lo + hi) / 2; };
  for (const p of g.oesoPieces) {
    const s0 = p.from * S.L, s1 = p.to * S.L, t0 = arrive(s0);
    // the curve is the wall at the piece's top end; each point further down is later by the wave's own arrival there
    const curve = sample((u) => (inSwallow(u) ? wall(lifeAt(u) - life0 - t0) : 0), N);
    // the lateness along the piece, as a share of the state's t (the clock is linear through the oesophageal stretch)
    const slope = (c.u(S.end) - c.u(S.ues)) / (S.end - S.ues);
    const delay = sample((x) => (arrive(s0 + x * (s1 - s0)) - t0) * slope, 24);
    tracks.push({ kind: 'deform', part: 'Oesophagus', within: p.box, mode: 'radial', origin: p.origin, axis: p.axis, length: p.length, curve, amount: 1, delay });
  }
  return tracks;
}

/** the gut's lines as lanes for a tide of dots: each piece of the way a lane of its own, with its own colours */
function tide(points: Vec3[], shift: Curve, count: number, span: [number, number], colors: Vec3[], spread: number, turn?: number): StreamLane {
  return { points, shift, count, span, colors, spread, turn, inside: 9 };
}

/** colour bands of segmentation along a part: neighbouring bands contract in turn; `per` contractions in the state's t, `bands` of them */
function segmentation(part: string, origin: Vec3, axis: Vec3, length: number, per: number, bands: number, on: (u: number) => number, colour: Vec3): DeformTrack {
  const half = 0.5 / per;
  return { kind: 'deform', part, mode: 'colour', origin, axis, length, glow: 0.35,
    colors: sample((u) => on(u) * Math.max(0, Math.sin(2 * Math.PI * per * u)) ** 2, N).map((v) => [colour[0], colour[1], colour[2], 0.7 * v]),
    delay: sample((x) => (Math.floor(x * bands) % 2) * half, bands * 8) };
}

/** the box (origin, axis, length) of a line: from its first point to its last */
function chord(pts: Vec3[]) { const a = pts[0], b = pts[pts.length - 1], d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 0.01; return { origin: a, axis: [d[0] / L, d[1] / L, d[2] / L] as Vec3, length: L }; }

function build(ctx: BodyCtx): BodyState[] | null {
  const g = measureGut(ctx, GAPE_M);
  if (!g) return null;
  const female = ctx.sex === 'f';
  const cm = (m: number) => (m * 100).toFixed(0);
  const lineNote = `Lines: the oesophagus, duodenum, colon${g.hasRectum ? ', rectum' : ''} and the bile and pancreatic ducts are centre lines of this body's meshes; the stomach's is drawn through the middles of its body and antrum; the mouth and pharynx are drawn through landmarks; the jejunum and ileum are one solid mass in the atlas, so a serpentine line of ${(g.small.length).toFixed(1)} m is drawn inside it (${SMALL_M} m in life); there is no caecum, so the line passes from the ileum into the bottom of the ascending colon${g.hasRectum ? '' : '; this atlas body has no rectum, so the line ends at the sigmoid colon'}.`;
  const states: BodyState[] = [];

  // ================================================================ 01 chewing and swallowing
  {
    const S = swallowTimeline(g, CHEW_SHOWN_DRAWN), c = clock([[0, S.end, 0, 1]]), u = (l: number) => c.u(l);
    const tracks = swallowTracks(g, S, c, ['Parotid gland', 'Submandibular gland']);
    const Lmo = S.Lm + S.L;
    const bolusLane = tide([...g.mouth.pts, ...g.oesophagus.pts.slice(1)], sample((x) => S.bolus(c.life(x)) / Lmo, N), 7, [-0.035 / Lmo, 0], [FOOD], 0.004);
    const intoStomach = tide(g.stomach.pts, sample((x) => 0.4 * ss(S.lesShut - 2.2, S.end, c.life(x)), N), 9, [-0.1, 0], [FOOD, CHYME], 0.006);
    tracks.push({ kind: 'stream', name: 'Bolus of chewed food', colors: [FOOD], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, lanes: [bolusLane, intoStomach] });
    const gapeMm = sample((x) => { const l = c.life(x); return l < S.chewEnd ? GAPE_M * 1000 * 0.5 * (1 - Math.cos(2 * Math.PI * CHEW_HZ * l)) : 0; }, N);
    const along = sample((x) => Math.min(Lmo, S.bolus(c.life(x))) * 100, N);
    tracks.push({ kind: 'trace', title: 'Jaw opening at the chin', x: { label: 'Time', unit: 's', min: 0, max: +S.end.toFixed(1) }, y: { label: 'opening', unit: 'mm', min: 0, max: 14 }, height: 70, series: [{ name: 'Chin down', color: '#e0a458', values: gapeMm }] });
    tracks.push({ kind: 'trace', title: 'The bolus: how far it has gone from the mouth', x: { label: 'Time', unit: 's', min: 0, max: +S.end.toFixed(1) }, y: { label: 'distance', unit: 'cm', min: 0, max: Math.ceil(Lmo * 10) * 10 }, height: 80, drawn: true,
      series: [{ name: 'Bolus', color: '#f0c070', values: along }], marks: [{ y: S.Lm * 100, label: 'upper sphincter' }, { y: Lmo * 100, label: 'lower sphincter' }] });
    const upper = (S.L * CDP_SHARE) / CDP_LATENCY;
    tracks.push({ kind: 'readout', items: [
      { label: 'Bolus from the lips', unit: 'cm', values: along, digits: 0 },
      { label: 'Chewing rate', unit: 'Hz', text: String(CHEW_HZ) }, { label: 'Chin travel a cycle', unit: 'mm', text: (GAPE_M * 1000).toFixed(1) },
      { label: 'Jaw turn for it (this body)', unit: '°', text: g.jaw ? ((g.jaw.angle * 180) / Math.PI).toFixed(0) : '–' },
      { label: 'Saliva a day', unit: 'L', text: SALIVA.lPerDay }, { label: 'Saliva pH', unit: '', text: SALIVA.ph },
      { label: 'Oesophagus here', unit: 'cm', text: cm(S.L) }, { label: 'Oesophagus (textbook)', unit: 'cm', text: String(OESOPHAGUS_CM) },
      { label: 'Wave, upper part (this body)', unit: 'cm/s', text: (upper * 100).toFixed(1) }, { label: 'Lower sphincter shuts after', unit: 's', text: String(LES_LATENCY) },
    ], note: `Measured: the chewing rate and the chin's travel (Pasinato et al. 2017), the latencies of the oesophageal wave (Roman et al. 2010), saliva (OpenStax 23.3). Computed for this body: the jaw's turn that gives that travel at its chin, and the wave's speed down its own oesophagus (${cm(S.L)} cm here). Everything else is drawn.` });
    const side: Vec3 = [1, 0.05, 0.25], front: Vec3 = [0.25, 0.05, 1];
    const phases: MotionPhase[] = [
      { at: 0, name: 'Chewing (mastication)', text: `The jaw opens and closes about ${CHEW_HZ} times a second, hinged at the temporomandibular joints; the chin travels about ${(GAPE_M * 1000).toFixed(0)} mm a cycle. Masseter, temporalis and the medial pterygoids close it. Teeth and tongue break and mix the food with saliva (1 to 1.5 L a day): salivary amylase starts on starch; lingual lipase is mixed in too, but only begins working once activated in the stomach. For 3.5 g of peanuts, people chewed a median of ${CYCLES_MEDIAN} times (10 to 49) before the first swallow; ${CHEW_SHOWN_DRAWN} are shown.`, look: ['Mandible', 'Tongue'], from: side },
      { at: u(S.chewEnd), name: 'Oral phase (voluntary)', text: 'The tongue presses up against the hard palate and pushes the bolus back into the oropharynx. This is the only voluntary part of swallowing; from here on it is a reflex.', look: ['Tongue', 'Soft palate'], from: side },
      { at: u(S.oralEnd), name: 'Pharyngeal phase (reflex)', text: 'Touch receptors in the pharynx trigger the swallowing centre in the medulla. The soft palate and uvula rise to seal off the nasopharynx; the larynx and hyoid rise; the epiglottis folds down over the laryngeal inlet, so food does not enter the airway; breathing stops for a moment. The upper oesophageal sphincter opens.', look: ['Epiglottis', 'Soft palate', 'Pharynx.g'], from: side },
      { at: u(S.pharynxEnd), name: 'Oesophageal phase: peristalsis', text: `A wave of contraction runs down the oesophagus behind the bolus, relaxation ahead of it: about ${(upper * 100).toFixed(1)} cm/s in its upper part here (in measured swallows it slows to about ${SLOW_CM_S} cm/s near the end; fast segments run at about ${FAST_CM_S}). Skeletal muscle in the upper third, both kinds in the middle third, smooth muscle in the lower third. Nothing is digested here; mucus eases the way.`, look: ['Oesophagus'], from: front },
      { at: u(S.ues + LES_LATENCY - 2.2), name: 'Lower oesophageal sphincter', text: `The lower oesophageal sphincter relaxed early in the swallow and lets the bolus into the stomach; it closes again about ${LES_LATENCY} s after the swallow began, so acid does not reflux (when it fails: heartburn, GERD). The stomach relaxes to receive the food (receptive relaxation, a vagal reflex), so its pressure hardly rises as it fills.`, look: ['Oesophagus', 'Stomach'], from: front },
    ];
    states.push({ key: 'swallow', name: 'Chewing and swallowing', motion: {
      kind: 'schematic', seconds: +S.end.toFixed(2), shown: +(S.end * 2).toFixed(1), loop: false, span: `${CHEW_SHOWN_DRAWN} chewing cycles and one swallow`,
      scale: `Real timing slowed twice: the chewing rate and the oesophageal wave are measured; the oral and pharyngeal phases are given drawn durations (${ORAL_DRAWN} s and ${PHARYNX_DRAWN} s; the whole swallow takes ${DEGLUTITION_S} s for solid food, OpenStax).`,
      note: `Schematic in its shapes, measured in its timing. The jaw turns as a hinge about the line through its two condyles, measured on this mandible, by the angle that lowers its chin ${(GAPE_M * 1000).toFixed(1)} mm (the measured travel of a chin marker in chewing); in life the condyles also slide forward, which is not drawn. The tongue, the floor of the mouth, the lower gums and the skin of the chin follow the jaw by a lattice worked out from the same turn. The movements of the tongue, soft palate, hyoid and epiglottis are drawn (their directions are the textbook's). The oesophageal wave keeps the measured latencies applied to this body's oesophagus; the narrowing is drawn on three straight pieces of it. ${lineNote}`,
      phases, tracks } });
  }

  // ================================================================ 02 stomach: one wave
  {
    const pieceRun = g.stomachPieces.map((p) => p.to - p.from);
    const pulse = (u: number, piece: number) => {
      // a wave starts at the top of the body at t = 0 and runs to the pylorus in WAVE_RUN_DRAWN of the interval; the curve is the wall at the piece's top
      const start = piece ? pieceRun[0] * WAVE_RUN_DRAWN : 0;
      let x = u - start; x -= Math.floor(x);
      const w = 0.28; return x < w ? Math.sin((Math.PI * x) / w) ** 2 : 0;
    };
    const tracks: Track[] = g.stomachPieces.map((p, i) => ({ kind: 'deform' as const, part: 'Stomach', within: p.box, mode: 'radial' as const, origin: p.origin, axis: p.axis, length: p.length,
      curve: sample((u) => pulse(u, i), N), amount: i ? ANTRUM_SQUEEZE_DRAWN : BODY_SQUEEZE_DRAWN, delay: pieceRun[i] * WAVE_RUN_DRAWN }));
    // chyme: pushed towards the pylorus as the wave nears it, a little through, the rest thrown back
    const atPylorus = WAVE_RUN_DRAWN;
    const shift = sample((u) => 0.12 * ss(0.15, atPylorus, u) - 0.12 * ss(atPylorus, 1, u) - 0.02 * Math.sin(2 * Math.PI * u), N);
    const chyme = tide(g.stomach.pts, shift, 70, [0.06, 0.86], [ACID], 0.016);
    const squirt = sample((u) => 0.05 + Math.exp(-(((u - atPylorus) / 0.05) ** 2)) * 3, N);
    const duod: StreamLane = { points: g.duodenum.pts, times: g.duodenum.pts.map((_, i) => (i / (g.duodenum.pts.length - 1)) * 60), rate: 0.4, speed: squirt, colors: [ACID, GUTCHYME], spread: 0.003 };
    tracks.push({ kind: 'stream', name: 'Chyme: food, acid and pepsin', colors: [ACID, GUTCHYME], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, lanes: [chyme, duod] });
    const perMin = 60 / WAVE_S, mlMin = SQUIRT_ML * perMin;
    tracks.push({ kind: 'readout', items: [
      { label: 'Waves', unit: 'a minute', text: String(perMin) }, { label: 'Through the pylorus', unit: 'mL a wave', text: String(SQUIRT_ML) },
      { label: 'So, emptying', unit: 'mL/min', text: String(mlMin) }, { label: `A ${MEAL_ML_DRAWN / 1000} L meal at that rate`, unit: 'h', text: (MEAL_ML_DRAWN / mlMin / 60).toFixed(1) },
      { label: 'Emptied in (textbook)', unit: 'h', text: EMPTY_H }, { label: 'Fatty meal', unit: 'h', text: `${FATTY_H} or more` },
      { label: 'Pylorus holds', unit: 'mL', text: String(PYLORUS_ML) }, { label: 'Stomach holds up to', unit: 'L', text: String(STOMACH_L) }, { label: 'pH', unit: '', text: STOMACH_PH },
    ], note: `From OpenStax 23.4: the interval between waves, 3 mL a wave, emptying in ${EMPTY_H} h. Computed: ${SQUIRT_ML} mL × ${perMin} waves a minute = ${mlMin} mL/min, which would empty a ${MEAL_ML_DRAWN / 1000} L meal (drawn) in about ${(MEAL_ML_DRAWN / mlMin / 60).toFixed(1)} h, a little faster than the textbook's range (in life emptying slows as the duodenum feeds back).` });
    const front: Vec3 = [0.75, -0.3, 0.65];                         // (from the left and below: the liver hides the stomach from in front)
    const phases: MotionPhase[] = [
      { at: 0, name: 'A wave starts in the body', text: `Pacemaker cells (interstitial cells of Cajal) in the wall of the greater curvature set the rhythm: a ring of contraction starts in the body about every ${WAVE_S} s, three a minute. Parietal cells secrete HCl (pH ${STOMACH_PH}), which kills microbes and turns pepsinogen from chief cells into pepsin: protein digestion begins. Gastrin from G cells drives acid secretion.`, look: ['Stomach'], from: front },
      { at: 0.3, name: 'Propulsion to the antrum', text: 'The ring deepens as it reaches the thick-walled antrum and drives the chyme ahead of it towards the pylorus. Food is churned with gastric juice into chyme, a soupy mix. Gastric lipase works a little on fat; salivary amylase goes on inside the bolus until acid reaches it.', look: ['Stomach'], from: front },
      { at: atPylorus - 0.08, name: 'The pylorus: a few millilitres pass', text: `The pyloric sphincter opens only a little: about ${SQUIRT_ML} mL of the most liquid chyme is squirted into the duodenum with each wave. Fat or acid in the duodenum slows emptying (the enterogastric reflex, CCK, secretin and GIP).`, look: ['Stomach', 'Duodenum'], from: front },
      { at: atPylorus + 0.05, name: 'Retropulsion: grinding', text: 'The contracting antrum closes on the shut pylorus and throws the rest of the chyme back into the body of the stomach; the to-and-fro grinds solid particles small, and only liquid chyme with fine particles passes the pylorus. The next wave starts.', look: ['Stomach'], from: front },
    ];
    states.push({ key: 'stomach', name: 'Stomach: churning', motion: {
      kind: 'schematic', seconds: WAVE_S, shown: 10, loop: true, span: 'One gastric wave',
      scale: `The interval between waves (${WAVE_S} s) is measured; how fast a wave runs down the stomach is drawn (${Math.round(WAVE_RUN_DRAWN * WAVE_S)} s). Emptying takes ${EMPTY_H} hours: about ${Math.round((3 * 3600) / WAVE_S)} of these waves.`,
      note: `Schematic. One wave of the stomach's rhythm, three a minute (OpenStax 23.4), drawn as a ring of narrowing that runs along two straight pieces of this stomach (its body and its antrum) from the body to the pylorus; how deep the ring is, and how fast it runs, are drawn. The dots of chyme go forwards and back as the textbook describes; each dot stands for a little chyme, not a particle. The squirt into the duodenum is drawn in time with the wave's arrival. ${lineNote}`,
      phases, tracks } });
  }

  // ================================================================ 03 small intestine
  {
    const sec = 15;                                                    // one cycle of 12 a minute and of 8 a minute both: 3 and 2 contractions
    const dpc = (SEG_DUODENUM * sec) / 60, ipc = (SEG_ILEUM * sec) / 60;
    const tracks: Track[] = [];
    const D = chord(g.duodenum.pts), J = chord([g.small.pts[0], g.small.pts[g.small.pts.length - 1]]);
    tracks.push(segmentation('Duodenum', D.origin, D.axis, D.length, dpc, 8, () => 1, [1, 0.45, 0.5]));
    const jTop: Vec3 = [g.small.pts[0][0], Math.max(...g.small.pts.map((p) => p[1])), g.small.pts[0][2]], jLow = Math.min(...g.small.pts.map((p) => p[1]));
    tracks.push(segmentation('Jejunum', jTop, [0, -1, 0], Math.max(0.02, jTop[1] - jLow), ipc, 10, () => 1, [1, 0.45, 0.5]));
    void J;
    // the gallbladder contracts (CCK) and glows; the pancreas glows (secretin, CCK)
    const gb = sample((u) => ss(0, 0.25, u) * (1 - ss(0.85, 1, u)), N);
    tracks.push({ kind: 'deform', part: 'Gallbladder', mode: 'radial', about: 'point', origin: g.bile ? g.bile.pts[0] : D.origin, curve: gb, amount: GALLBLADDER_SQUEEZE_DRAWN });
    tracks.push({ kind: 'deform', part: 'Gallbladder', mode: 'colour', origin: [0, 0, 0], colors: gb.map((v) => [0.35, 0.95, 0.2, 0.7 * v]), glow: 0.5 });
    tracks.push({ kind: 'deform', part: 'Pancreas', mode: 'colour', origin: [0, 0, 0], colors: gb.map((v) => [0.55, 0.85, 1, 0.65 * v]), glow: 0.5 });
    // chyme carried to and fro by segmentation (little net movement in 15 s: about 1 cm a minute in life)
    const lanes: StreamLane[] = [];
    const dl = g.duodenum.length, sl = g.small.length;
    lanes.push(tide(g.duodenum.pts, sample((u) => (SLOSH_M_DRAWN / dl) * Math.sin(2 * Math.PI * dpc * u), N), 22, [0.05, 0.95], [GUTCHYME], 0.004));
    lanes.push(tide(g.small.pts, sample((u) => (SLOSH_M_DRAWN / sl) * Math.sin(2 * Math.PI * ipc * u), N), 110, [0.02, 0.98], [GUTCHYME], 0.004));
    tracks.push({ kind: 'stream', name: 'Chyme with bile', colors: [GUTCHYME], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, lanes });
    const ducts: StreamLane[] = [];
    if (g.bile) ducts.push({ points: g.bile.pts, times: g.bile.pts.map((_, i) => (i / (g.bile!.pts.length - 1)) * 5), rate: 2, speed: gb.map((v) => 0.05 + v), colors: [BILE], spread: 0.0015 });
    if (g.pancreatic) ducts.push({ points: g.pancreatic.pts, times: g.pancreatic.pts.map((_, i) => (i / (g.pancreatic!.pts.length - 1)) * 7.5), rate: 2, speed: gb.map((v) => 0.05 + v), colors: [JUICE], spread: 0.0015 });
    if (ducts.length) tracks.push({ kind: 'stream', name: 'Bile (green) and pancreatic juice (blue)', colors: [BILE, JUICE], radius: DOT_DRAWN * 0.7, minPx: 3, lanes: ducts });
    tracks.push({ kind: 'readout', items: [
      { label: 'Segmentation, duodenum', unit: 'a minute', text: String(SEG_DUODENUM) }, { label: 'Segmentation, ileum', unit: 'a minute', text: String(SEG_ILEUM) },
      { label: 'Time in the small intestine', unit: 'h', text: SMALL_H }, { label: 'Migrating motility complex', unit: 'min', text: MMC_MIN },
      { label: 'Length in life', unit: 'm', text: String(SMALL_M) }, { label: 'Drawn line here', unit: 'm', text: (g.duodenum.length + g.small.length).toFixed(1) },
      { label: 'Bile a day', unit: 'L', text: String(BILE_L) }, { label: 'Pancreatic juice a day', unit: 'L', text: PANCREATIC.l }, { label: 'Pancreatic juice pH', unit: '', text: PANCREATIC.ph },
      { label: 'pH, duodenum to ileum', unit: '', text: `${PH.duodenum} → ${PH.ileum}` }, { label: 'Fluid in a day', unit: 'L', text: String(FLUID_L) }, { label: 'Of it absorbed here', unit: '%', text: '90' },
    ], note: 'All from OpenStax 23.5 to 23.7, except the pH (Fallingborg 1999, from a search result only). The drawn line is far shorter than the real intestine: see the note.' });
    const front: Vec3 = [0, 0.05, 1];
    const phases: MotionPhase[] = [
      { at: 0, name: 'Acid chyme arrives: secretin', text: `Acid chyme entering the duodenum makes its S cells release secretin: the pancreas answers with a watery juice rich in bicarbonate (pH ${PANCREATIC.ph}), which neutralises the acid so that the pancreatic and brush border enzymes can work (they need a pH near neutral).`, look: ['Duodenum', 'Pancreas'], from: front },
      { at: 0.2, name: 'Fat and protein: CCK and bile', text: `Fat and protein in the duodenum make its I cells release CCK: the gallbladder contracts and the sphincter of the hepatopancreatic ampulla relaxes, so bile runs down the common bile duct into the duodenum (the liver makes about ${BILE_L} L a day). Bile salts emulsify fat into small droplets: bile is not an enzyme. GIP, from K cells of the duodenum and jejunum in response to glucose and fat, slows the stomach and boosts insulin.`, look: ['Gallbladder', 'Bile duct', 'Duodenum'], from: front },
      { at: 0.42, name: 'Pancreatic enzymes', text: 'CCK also drives the pancreas\'s enzymes: amylase (starch), lipase (fat, with bile), nucleases, and the proteases as inactive precursors. Enteropeptidase on the brush border turns trypsinogen into trypsin, which activates the rest (chymotrypsin, carboxypeptidase).', look: ['Pancreas', 'Duodenum'], from: front },
      { at: 0.62, name: 'Segmentation: mixing', text: `Rings of circular muscle contract and relax in turn, neighbour against neighbour (drawn as alternating bands): about ${SEG_DUODENUM} times a minute in the duodenum and ${SEG_ILEUM} in the ileum, shown at that real rate. Chyme is mixed to and fro with the juices over the mucosa, with little net movement; between meals the migrating motility complex sweeps the remains on (${MMC_MIN} min to reach the end of the ileum).`, look: ['Jejunum', 'Duodenum'], from: front },
      { at: 0.82, name: 'Absorption at the villi', text: 'Brush border enzymes finish the job: disaccharidases make monosaccharides, peptidases make amino acids and di- and tripeptides; fatty acids and monoglycerides are carried by micelles to the cells, which absorb them, rebuild triglycerides and pack them into chylomicrons that leave by lacteals. Most carbohydrate and protein is absorbed in the jejunum; bile salts and vitamin B12 in the terminal ileum. Open "Intestinal villi" under the microscope, below, to see the villi and their microvilli.', look: ['Jejunum'], from: front },
    ];
    states.push({ key: 'small', name: 'Small intestine', motion: {
      kind: 'schematic', seconds: sec, shown: sec, loop: true, span: `${sec} s of the small intestine at work`,
      scale: `Segmentation at its measured rates (${SEG_DUODENUM} and ${SEG_ILEUM} a minute), in real time; the hormones and the flow of bile and juice are drawn in the order the text gives, not timed. Chyme spends ${SMALL_H} hours in the small intestine.`,
      note: `Schematic. Segmentation is drawn as alternating bands of colour on the duodenum and on the atlas's mass of jejunum and ileum (the atlas does not model the coils as a tube, so no wall can be narrowed), contracting at the measured rates; the dots of chyme slosh to and fro along drawn lines. The gallbladder's squeeze and the glow of gallbladder and pancreas stand for CCK and secretin at work; their size and timing are drawn. Bile and pancreatic juice ride the centre lines of this body's bile duct and pancreatic duct. ${lineNote}`,
      phases, tracks } });
  }

  // ================================================================ 04 large intestine: about a day
  {
    const parts = ['Ascending colon', 'Transverse colon', 'Descending colon'];
    const P = [0, 0.16, 0.48, 0.66, 0.82];                             // the phases' starts
    const haustra = (u: number) => (u < P[1] || u > P[3] ? 0 : Math.sin(2 * Math.PI * 6 * (u - P[1])) ** 2);
    const mass = (u: number) => ss(P[3], P[3] + 0.03, u) * (1 - ss(P[4] - 0.02, P[4] + 0.04, u));
    const tracks: Track[] = [];
    const share = (name: string) => g.colonParts.find((p) => p.name === name)?.at ?? 0;
    for (const name of parts) {
      const a = share(name), next = g.colonParts[g.colonParts.findIndex((p) => p.name === name) + 1]?.at ?? 1;
      const seg = g.colon.pts.slice(Math.floor(a * (g.colon.pts.length - 1)), Math.max(Math.floor(a * (g.colon.pts.length - 1)) + 2, Math.ceil(next * (g.colon.pts.length - 1))));
      if (seg.length < 2) continue;
      const ch = chord(seg);
      tracks.push({ kind: 'deform', part: name, mode: 'radial', origin: ch.origin, axis: ch.axis, length: ch.length,
        curve: sample((u) => haustra(u) * HAUSTRA_DRAWN + (name === 'Ascending colon' ? 0 : mass(u) * HAUSTRA_DRAWN * 1.6), N), amount: 1, delay: sample((x) => (Math.floor(x * 7) % 2) * 0.04, 56) });
    }
    const turn = share('Descending colon') || 0.5;
    const shift = sample((u) => u < P[1] ? 0.32 * ss(0, P[1], u) : u < P[2] ? 0.32 + 0.1 * ss(P[1], P[2], u) + 0.02 * Math.sin(2 * Math.PI * 6 * (u - P[1])) : u < P[3] ? 0.42 + 0.05 * ss(P[2], P[3], u) : 0.47 + 0.53 * ss(P[3], P[4], u), N);
    tracks.push({ kind: 'stream', name: 'Residue: liquid (amber), then faeces (brown) as water is taken out', colors: [LIQUID, FAECES], radius: DOT_DRAWN * 1.2, minPx: DOT_PX_DRAWN,
      lanes: [{ ...tide(g.colon.pts, shift, 90, [-0.45, 0], [LIQUID, FAECES], 0.006, turn), inside: 9 }] });
    tracks.push({ kind: 'readout', items: [
      { label: 'Time in the large intestine', unit: 'h', text: LARGE_H }, { label: 'Haustral contractions', unit: 'every min', text: String(HAUSTRA_MIN) },
      { label: 'Mass movements', unit: 'a day', text: MASS_PER_DAY }, { label: 'Residue in a day', unit: 'mL', text: String(RESIDUE_ML) }, { label: 'Becomes faeces', unit: 'mL', text: String(FAECES_ML) },
      { label: 'pH, caecum to rectum', unit: '', text: `${PH.caecum} → ${PH.rectum}` },
    ], note: 'From OpenStax 23.5 (and the pH from Fallingborg 1999, a search result only).' });
    const front: Vec3 = [0, 0.05, 1];
    const phases: MotionPhase[] = [
      { at: P[0], name: 'Through the ileocaecal valve', text: `The ileocaecal valve, usually shut, opens when the ileum's segmentation strengthens after a meal (the gastroileal reflex), and the residue enters the caecum (not modelled here: the line starts at the bottom of the ascending colon). About ${RESIDUE_ML} mL a day, still liquid.`, look: ['Ascending colon'], from: front },
      { at: P[1], name: 'Haustral churning', text: `When a pouch (haustrum) fills, its wall contracts and squeezes the residue into the next: about every ${HAUSTRA_MIN} minutes, each contraction lasting about a minute (drawn as the colon narrowing and widening in alternate stretches). Peristalsis here is slow.`, look: ['Colon.g'], from: front },
      { at: P[2], name: 'Water absorbed; bacteria at work', text: `Water and salts are taken back, so the residue thickens (amber to brown): of ${RESIDUE_ML} mL entering a day, about ${FAECES_ML} mL becomes faeces. Trillions of bacteria ferment fibre, making gas and short-chain fatty acids, and vitamin K and some B vitamins.`, look: ['Colon.g'], from: front },
      { at: P[3], name: 'Mass movement', text: `${MASS_PER_DAY} times a day, usually during or just after a meal (the gastrocolic reflex), a long stretch of colon contracts as one, its haustra flattening, and drives the contents from the transverse colon into the descending and sigmoid colon${g.hasRectum ? ' and on into the rectum' : ''}.`, look: ['Transverse colon', 'Descending colon', 'Sigmoid colon'], from: front },
      { at: P[4], name: 'Rectum: the defecation reflex', text: `Faeces stretch the wall of the rectum; stretch receptors start the defecation reflex (parasympathetic, through the sacral spinal cord): the rectum contracts and the internal anal sphincter (smooth muscle, involuntary) relaxes. The external anal sphincter is skeletal muscle and voluntary, so defecation can be put off.${g.hasRectum ? '' : ' This atlas body has no rectum: the line ends at the sigmoid colon.'}`, look: g.hasRectum ? ['Sigmoid colon', 'Rectum'] : ['Sigmoid colon'], from: front },
    ];
    states.push({ key: 'large', name: 'Large intestine', motion: {
      kind: 'schematic', seconds: 18 * 3600, shown: 30, loop: false, uneven: true, span: 'About a day in the large intestine',
      scale: `Not one time scale: the residue stays ${LARGE_H} hours (18 h is used), haustral contractions come every ${HAUSTRA_MIN} minutes and last one (six are shown in ${Math.round((P[3] - P[1]) * 30)} s), a mass movement takes moments and comes ${MASS_PER_DAY} times a day.`,
      note: `Schematic. The haustral contractions and the mass movement are drawn as narrowing of straight pieces of this body's ascending, transverse and descending colon; how much is drawn. The dots stand for the residue, coloured by how much water has been taken out. ${lineNote}`,
      phases, tracks } });
  }

  // ================================================================ 05 the whole meal, stage by stage
  {
    const K = 9, at = (k: number) => k / K;
    const S = swallowTimeline(g, CHEW_SHOWN_DRAWN);
    // the clock of the first three stages: chewing, mouth and pharynx, oesophagus (life seconds to t)
    const c = clock([[0, S.chewEnd, 0, at(1)], [S.chewEnd, S.ues, at(1), at(2)], [S.ues, S.end, at(2), at(3)], [S.end, S.end + 1e6, at(3), 1]]);       // (the oesophageal stage from the opening of the upper sphincter, so that its clock is linear)
    const tracks = swallowTracks(g, S, c, ['Parotid gland']);
    const Lmo = S.Lm + S.L;
    const st = (k: number, u: number) => clamp((u - at(k)) * K);       // how far through stage k, 0 to 1
    // ---- the stomach: waves while the meal is in it (stages 3 and 4), drawn quicker than life
    const pieceRun = g.stomachPieces.map((p) => p.to - p.from), waves = 5;
    const stomachOn = (u: number) => ss(at(3) + 0.02, at(3) + 0.06, u) * (1 - ss(at(5) - 0.02, at(5), u));
    g.stomachPieces.forEach((p, i) => {
      const per = (at(5) - at(3)) / waves, start = i ? pieceRun[0] * WAVE_RUN_DRAWN * per : 0;
      tracks.push({ kind: 'deform', part: 'Stomach', within: p.box, mode: 'radial', origin: p.origin, axis: p.axis, length: p.length, amount: i ? ANTRUM_SQUEEZE_DRAWN : BODY_SQUEEZE_DRAWN,
        curve: sample((u) => { let x = (u - at(3) - start) / per; x -= Math.floor(x); return stomachOn(u) * (x < 0.28 ? Math.sin((Math.PI * x) / 0.28) ** 2 : 0); }, 1200), delay: pieceRun[i] * WAVE_RUN_DRAWN * per });
    });
    // ---- duodenum: gallbladder and pancreas (stage 5), segmentation (stages 5 and 6)
    const duo = sample((u) => ss(at(5), at(5) + 0.03, u) * (1 - ss(at(6) + 0.03, at(7), u)), N);
    tracks.push({ kind: 'deform', part: 'Gallbladder', mode: 'radial', about: 'point', origin: g.bile ? g.bile.pts[0] : g.duodenum.pts[0], curve: duo, amount: GALLBLADDER_SQUEEZE_DRAWN });
    tracks.push({ kind: 'deform', part: 'Gallbladder', mode: 'colour', origin: [0, 0, 0], colors: duo.map((v) => [0.35, 0.95, 0.2, 0.7 * v]), glow: 0.5 });
    tracks.push({ kind: 'deform', part: 'Pancreas', mode: 'colour', origin: [0, 0, 0], colors: duo.map((v) => [0.55, 0.85, 1, 0.65 * v]), glow: 0.5 });
    const D = chord(g.duodenum.pts);
    tracks.push(segmentation('Duodenum', D.origin, D.axis, D.length, 10, 8, (u) => ss(at(5), at(5) + 0.02, u) * (1 - ss(at(7) - 0.02, at(7), u)), [1, 0.45, 0.5]));
    // ---- the colon: haustra (stage 7), the mass movement (stage 8)
    const share = (name: string) => g.colonParts.find((p) => p.name === name)?.at ?? 0;
    for (const name of ['Ascending colon', 'Transverse colon', 'Descending colon']) {
      const a = share(name), next = g.colonParts[g.colonParts.findIndex((p) => p.name === name) + 1]?.at ?? 1, n = g.colon.pts.length - 1;
      const seg = g.colon.pts.slice(Math.floor(a * n), Math.max(Math.floor(a * n) + 2, Math.ceil(next * n)));
      if (seg.length < 2) continue;
      const ch = chord(seg);
      tracks.push({ kind: 'deform', part: name, mode: 'radial', origin: ch.origin, axis: ch.axis, length: ch.length, amount: 1, delay: sample((x) => (Math.floor(x * 7) % 2) * (0.5 / 8 / K), 56),
        curve: sample((u) => (u > at(7) && u < at(8) ? Math.sin(2 * Math.PI * 4 * st(7, u)) ** 2 * HAUSTRA_DRAWN : 0) + (name === 'Ascending colon' ? 0 : ss(at(8), at(8) + 0.02, u) * (1 - ss(0.97, 1, u)) * HAUSTRA_DRAWN * 1.6), 1200) });
    }
    // ---- the food: a bolus down the mouth and oesophagus; the stomach filling and emptying; chyme through the small intestine; residue through the colon
    const bolus = tide([...g.mouth.pts, ...g.oesophagus.pts.slice(1)], sample((x) => (x < at(3) ? S.bolus(c.life(x)) / Lmo : 2), 1200), 7, [-0.035 / Lmo, 0], [FOOD], 0.004);
    const stomach = tide(g.stomach.pts, sample((u) => (u < at(3) ? 0.9 * ss(at(2) + 0.08, at(3), u) * 0.2 : u < at(4) ? 0.18 + 0.72 * st(3, u) : 0.9 + 1.05 * st(4, u) + 0.03 * Math.sin(2 * Math.PI * waves * st(4, u))), 1200), 60, [-0.9, -0.02], [FOOD, ACID], 0.014, 0.25);
    const small = tide([...g.duodenum.pts, ...g.small.pts.slice(1)], sample((u) => (u < at(4) ? 0 : u < at(5) ? 0.08 * st(4, u) : u < at(6) ? 0.08 + 0.17 * st(5, u) : u < at(7) ? 0.25 + 0.75 * st(6, u) + 0.01 * Math.sin(2 * Math.PI * 6 * st(6, u)) : 1 + 1.1 * st(7, u)), 1200), 90, [-1, -0.01], [ACID, GUTCHYME], 0.004, g.duodenum.length / (g.duodenum.length + g.small.length) * 0.6);
    const turn = share('Descending colon') || 0.5;
    const colon = tide(g.colon.pts, sample((u) => (u < at(6) + 0.06 ? 0 : u < at(8) ? 0.45 * ss(at(6) + 0.06, at(8), u) : 0.45 + 0.55 * ss(at(8), at(8) + 0.06, u)), 1200), 60, [-0.45, -0.01], [LIQUID, FAECES], 0.006, turn);
    tracks.push({ kind: 'stream', name: 'The meal: bolus (tan), chyme (pale, then yellow with bile), residue (amber to brown)', colors: [FOOD, ACID, GUTCHYME, LIQUID, FAECES], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, lanes: [bolus, stomach, small, colon] });
    // ---- graphs: hormones and what is being digested, both drawn; pH and the time since the first bite, by stage
    const step = (vals: number[]) => sample((u) => { const k = Math.min(K - 1, Math.floor(u * K)), e = u * K - k, a = vals[k], b = vals[Math.min(K - 1, k + 1)]; return a + (b - a) * ss(0.75, 1, e); }, 360);
    tracks.push({ kind: 'trace', title: 'Hormones (relative, drawn)', x: { label: 'Stage', unit: '', min: 1, max: K }, y: { label: 'level', unit: '', min: 0, max: 1.1 }, height: 80,
      series: [
        { name: 'Gastrin', color: '#e0a458', values: step([0.2, 0.25, 0.25, 1, 0.9, 0.3, 0.1, 0.05, 0.05]) },
        { name: 'Secretin', color: '#7fc4ff', values: step([0, 0, 0, 0, 0.2, 1, 0.4, 0.05, 0]) },
        { name: 'CCK', color: '#8fe07a', values: step([0, 0, 0, 0, 0.2, 1, 0.6, 0.1, 0]) },
        { name: 'GIP', color: '#e07ab8', values: step([0, 0, 0, 0, 0.1, 0.8, 0.7, 0.1, 0]) },
      ] });
    tracks.push({ kind: 'trace', title: 'What is being digested (relative, drawn)', x: { label: 'Stage', unit: '', min: 1, max: K }, y: { label: 'activity', unit: '', min: 0, max: 1.1 }, height: 80,
      series: [
        { name: 'Carbohydrate', color: '#f0d060', values: step([0.4, 0.4, 0.2, 0.15, 0.05, 1, 0.9, 0.15, 0]) },
        { name: 'Protein', color: '#e06060', values: step([0, 0, 0, 0.5, 0.7, 1, 0.9, 0, 0]) },
        { name: 'Fat', color: '#c0a0ff', values: step([0.05, 0.05, 0.05, 0.15, 0.2, 1, 0.9, 0, 0]) },
      ] });
    const lifeH = [0, S.chewEnd, S.ues, S.end, S.end + STOMACH_S_DRAWN / 3, S.end + STOMACH_S_DRAWN, S.end + STOMACH_S_DRAWN + SMALL_S_DRAWN / 4, S.end + STOMACH_S_DRAWN + SMALL_S_DRAWN, S.end + STOMACH_S_DRAWN + SMALL_S_DRAWN + LARGE_S_DRAWN * 0.75, S.end + STOMACH_S_DRAWN + SMALL_S_DRAWN + LARGE_S_DRAWN].map((s) => s / 3600);
    const hours = sample((u) => { const k = Math.min(K - 1, Math.floor(u * K)); return lerp(lifeH[k], lifeH[k + 1], u * K - k); }, 720);
    const ph = through([[0, PH.mouth], [at(3), PH.mouth], [at(3) + 0.04, PH.stomach], [at(5) - 0.005, PH.stomach], [at(5) + 0.02, PH.duodenum], [at(7) - 0.01, PH.ileum], [at(7) + 0.02, PH.caecum], [1, PH.rectum]], 360);
    tracks.push({ kind: 'readout', items: [
      { label: 'Time since the first bite', unit: 'h', values: hours, digits: 1 }, { label: 'pH where the meal is', unit: '', values: ph, digits: 1 },
      { label: 'Stomach', unit: 'h', text: EMPTY_H }, { label: 'Small intestine', unit: 'h', text: SMALL_H }, { label: 'Large intestine', unit: 'h', text: LARGE_H },
    ], note: `Times: the swallow's measured, the rest the mid values of OpenStax's ranges (stomach ${EMPTY_H} h, small intestine ${SMALL_H} h, large intestine ${LARGE_H} h). pH: saliva and stomach OpenStax; the intestine Fallingborg 1999 (a search result only). The hormone and digestion graphs are drawn: their order and where they act are the textbook's, their levels are not measured.` });
    const front: Vec3 = [0.15, 0.05, 1], side: Vec3 = [1, 0.05, 0.25], belly: Vec3 = [0.75, -0.3, 0.65];
    const phases: MotionPhase[] = [
      { at: at(0), name: 'Mouth: chewing and saliva', text: `Mechanical digestion: the teeth grind, the tongue mixes. Chemical digestion begins: salivary amylase on starch (carbohydrate); lingual lipase is secreted here but only acts once activated in the stomach. The sight, smell and taste of food start the cephalic phase: the vagus nerve already drives gastric secretion and gastrin.`, look: ['Mandible', 'Tongue'], from: side },
      { at: at(1), name: 'Swallowing: oral and pharyngeal phases', text: 'The tongue pushes the bolus back (voluntary); then a reflex: the soft palate closes the nasopharynx, the larynx rises and the epiglottis covers it, the upper oesophageal sphincter opens.', look: ['Epiglottis', 'Soft palate', 'Pharynx.g'], from: side },
      { at: at(2), name: 'Oesophagus: peristalsis', text: `A wave of contraction carries the bolus down, about ${OESOPHAGUS_CM} cm in under ten seconds; the lower oesophageal sphincter opens to let it into the stomach and shuts behind it. Nothing is digested in the oesophagus.`, look: ['Oesophagus'], from: front },
      { at: at(3), name: 'Stomach: filling and acid', text: `Receptive relaxation lets the stomach fill without its pressure rising. Food stretches the wall and raises the pH; G cells release gastrin, parietal cells HCl (pH ${STOMACH_PH}), chief cells pepsinogen, which acid turns into pepsin: protein digestion begins. Parietal cells also release intrinsic factor, needed to absorb vitamin B12.`, look: ['Stomach'], from: belly },
      { at: at(4), name: 'Stomach: churning and emptying', text: `Three waves a minute churn the food into chyme and push about ${SQUIRT_ML} mL at a time through the pylorus; the stomach is empty in ${EMPTY_H} hours (longer after a fatty meal).`, look: ['Stomach', 'Duodenum'], from: belly },
      { at: at(5), name: 'Duodenum: bile, pancreatic juice, secretin, CCK', text: 'Acid makes the duodenum release secretin (bicarbonate from the pancreas neutralises it); fat and protein make it release CCK (the gallbladder empties bile down the common bile duct; the pancreas sends amylase, lipase and proteases); glucose and fat make its K cells release GIP (slows the stomach, boosts insulin). Most chemical digestion happens here.', look: ['Duodenum', 'Gallbladder', 'Pancreas'], from: front },
      { at: at(6), name: 'Jejunum and ileum: absorption', text: `Segmentation mixes; brush border enzymes finish carbohydrate and protein; micelles carry fat to the cells, which send it out as chylomicrons into the lacteals. Nearly everything is absorbed here (most carbohydrate and protein in the jejunum; bile salts and B12 in the terminal ileum), with about 90 % of the water. ${SMALL_H} hours.`, look: ['Jejunum'], from: front },
      { at: at(7), name: 'Large intestine: water and bacteria', text: `Haustral churning and slow peristalsis; water and salts are absorbed, bacteria ferment what is left and make vitamin K. The residue stays ${LARGE_H} hours.`, look: ['Colon.g'], from: front },
      { at: at(8), name: 'Mass movement and rectum', text: `A mass movement (${MASS_PER_DAY} a day, often after a meal: the gastrocolic reflex) drives faeces into the ${g.hasRectum ? 'rectum' : 'sigmoid colon and rectum'}; stretch starts the defecation reflex: the internal anal sphincter relaxes by reflex, the external one is under voluntary control.`, look: g.hasRectum ? ['Sigmoid colon', 'Rectum'] : ['Descending colon', 'Sigmoid colon'], from: front },
    ];
    const factor = (life: number) => { const f = STAGE_SHOWN_DRAWN / life; return f >= 1 ? `slowed about ${f.toFixed(1)} times` : `sped up about ${(1 / f).toFixed(1)} times`; };
    const lifeTotal = S.end + STOMACH_S_DRAWN + SMALL_S_DRAWN + LARGE_S_DRAWN;
    states.push({ key: 'meal', name: 'The meal, stage by stage', motion: {
      kind: 'schematic', seconds: +lifeTotal.toFixed(0), shown: K * STAGE_SHOWN_DRAWN, loop: false, uneven: true, span: 'A meal, from the first bite to the rectum',
      scale: `Each of the nine stages is shown for ${STAGE_SHOWN_DRAWN} s whatever it takes in life: chewing (${CHEW_SHOWN_DRAWN} cycles, ${S.chewEnd.toFixed(1)} s) ${factor(S.chewEnd)}, the swallow up to the opening of the upper sphincter (${(S.ues - S.chewEnd).toFixed(1)} s) ${factor(S.ues - S.chewEnd)}, the oesophagus (${(S.end - S.ues).toFixed(0)} s) ${factor(S.end - S.ues)}; the stomach (3 h, shown in two stages) is sped up about ${Math.round(STOMACH_S_DRAWN / (2 * STAGE_SHOWN_DRAWN))} times, the small intestine (4 h, two stages) about ${Math.round(SMALL_S_DRAWN / (2 * STAGE_SHOWN_DRAWN))} times, the large intestine (18 h, two stages) about ${Math.round(LARGE_S_DRAWN / (2 * STAGE_SHOWN_DRAWN)).toLocaleString('en-GB')} times. The stomach's waves are drawn ${waves} times in its two stages, not the ${Math.round(STOMACH_S_DRAWN / WAVE_S)} of life.`,
      note: `Schematic: the order of events and where each happens are the textbook's; each stage is given the same time. One mouthful is followed down the oesophagus; in the stomach the dots stand for the whole meal filling it and leaving through the pylorus; then the chyme through the intestines. The jaw, the swallow and the oesophageal wave are those of the first state; the stomach's waves, the segmentation and the colon's movements are drawn. ${lineNote}`,
      phases, tracks } });
  }
  void female;
  return states;
}

export const digestion: BodyMotion = {
  key: 'digestion', title: 'Digestion',
  study: ['digestive'], organs: [],
  needs: ['Oesophagus', 'Stomach', 'Duodenum', 'Mandible', 'Epiglottis'],
  build,
};
