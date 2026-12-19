/**
 * The immune response, on the whole body (the Immune system view): a cut in the skin of the left forearm, the innate
 * response at the cut in the first three days, a dendritic cell carrying antigen up the lymph to the draining node, the
 * adaptive response in that node over two weeks, and what comes back to the cut by efferent lymph and the blood; then
 * the antibody levels of a first and a second exposure, and a tour of the organs where lymphocytes are made and meet
 * antigen. Five states:
 *   01 A cut: the first three days     inflammation, neutrophils, macrophages, a dendritic cell to the node (72 h).
 *   02 In the node: two weeks          T and B cells activated, clonal expansion, plasma cells, effector cells and
 *                                      antibodies out by efferent lymph to the blood and back to the cut (14 days).
 *   03 First and second exposure       IgM then IgG; the second time faster, larger, mostly IgG; memory (100 days).
 *   04 Where immune cells come from    bone marrow, thymus, lymph nodes, spleen, tonsils; recirculation (a tour).
 *   05 The response, step by step      01 and 02 one phase at a time, for the quiz.
 *
 * What is the atlas's and what is drawn: the skin of the forearm, the lymph nodes, the spleen, thymus and tonsils, the
 * ulnar and brachial arteries and the veins are the atlas's. The cut is a drawn place on this body's skin (the most
 * forward point of the front of the left forearm, a third of the way up from the wrist), shown as a short line of dark
 * dots; the redness is drawn as a spot of colour on that skin that spreads outwards from the cut, the swelling as a drawn
 * displacement of the skin around it. Every cell is a dot
 * drawn far larger than life. The lymph lines are those of lymph.ts (beside the basilic vein, then from node group to
 * node group); the blood route from the left venous angle back to the arm is a drawn straight link standing for the
 * heart and lungs, then the atlas's brachial and ulnar arteries; the small vessels at the cut are a drawn hop.
 *
 * Every state is labelled schematic. The times of the landmarks are measured (each constant below gives its source);
 * the shapes of the curves between them, the numbers of dots and every travel time along a line are drawn (`_DRAWN`):
 * blood crosses the arm in seconds and lymph in a minute or so, far too fast to see on a timeline of days, so cells are
 * drawn travelling for some hours. Sources opened for this file:
 *   Motwani et al. 2016, J Pathol Clin Res 2:154 (UV-killed E. coli injected into the forearm skin of healthy men; CC BY);
 *   Fink 2012, Front Immunol 3:78 (circulating plasmablasts after infection and vaccination);
 *   OpenStax Anatomy and Physiology 2e (21.1 to 21.4), Microbiology (18.4) and Biology 2e (42.2), Rice University.
 * Janeway's Immunobiology on the NCBI Bookshelf refused automated access, so it is not cited.
 * The guide is in the README ("Motion of the body: immune response").
 */
import { sample, type Curve, type DeformTrack, type FieldTrack, type MotionPhase, type StreamLane, type StreamTrack, type Track, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { dist, junction, middle, nearest, pointsOf, resample, route, STEP_DRAWN } from './paths.ts';
import { BESIDE_VEIN_DRAWN } from './lymph.ts';

// ---------------------------------------------------------------- times, each with its source
/** Acute inflammation in human skin (24 healthy men; UV-killed E. coli injected into the forearm dermis; blisters raised at 4, 8, 14, 24, 48 and 72 h). measured: "Within 4 h of UVKEc injection, the injection site became red; this increased in size until 24 h and then faded by 72 h"; blood flow "plateaued from 4 h until 24 h, followed by a decline at 48 h before returning to baseline levels by 72 h"; "the influx of neutrophils at the site peaked at 4 h, which then gradually cleared, reducing by >90% at 48 h"; monocytes/macrophages: "a first peak was observed at 8 h and then a rise at 24 h", with CCR7 (the receptor that leads cells to lymph nodes) rising "from 24 to 48 h" and HLA-DR+ CD1c+ (dendritic) cells "peaking at 24 h"; "At 48 and 72 h, lymphocytes were therefore the major cell type present"; pro-inflammatory cytokines highest at 4 h (Motwani, Flint, De Maeyer, Fullerton et al. 2016, J Pathol Clin Res 2:154, "Novel translational model of resolving inflammation triggered by UV-killed E. coli"; https://pmc.ncbi.nlm.nih.gov/articles/PMC4958736) */
const RED_BY_H = 4, RED_GROWS_TO_H = 24, FLOW_FALLS_H = 48, RESOLVED_H = 72, NEUT_PEAK_H = 4, NEUT_90_GONE_H = 48, MAC_PEAK1_H = 8, MAC_RISE_H = 24, CCR7_H = [24, 48] as const, DC_PEAK_H = 24, LYMPHS_MAJOR_H = [48, 72] as const;
/** Circulating plasmablasts (antibody-secreting cells) after infection or vaccination. measured: "plasmablast numbers peak consistently at day 6 or 7"; after rabies vaccination "the ASC response in naïve individuals peaks at day 10 after primary vaccination", while "an accelerated response with a peak at day 7 is observed after booster vaccinations" (Fink 2012, Front Immunol 3:78, "Origin and function of circulating plasmablasts during acute viral infections"; https://www.frontiersin.org/articles/10.3389/fimmu.2012.00078/full) */
const PB_PEAK_D = [6, 7] as const, RABIES_PRIMARY_D = 10, RABIES_BOOST_D = 7;
/** The primary and secondary antibody response. measured: "a lag period, or latent period, of approximately 10 days"; "IgM levels reach their peak around 14 days after primary antigen exposure"; IgG levels "increase until they reach a peak about three weeks into the primary response"; on a second exposure "The lag period is decreased to only a few days" and "the production of IgG is significantly higher"; the secondary response "mostly involves IgG"; plasma cells of secondary responses live longer (OpenStax Microbiology, 18.4 B Lymphocytes and Humoral Immunity; https://openstax.org/books/microbiology/pages/18-4-b-lymphocytes-and-humoral-immunity) */
const LAG_D = 10, IGM_PEAK_D = 14, IGG_PEAK_D = 21;
/** How much more antibody the second time. measured: memory B cells that become plasma cells "output tens to hundreds-fold greater antibody amounts than were secreted during the primary response"; memory cells "circulate for a few years or even several decades" (OpenStax Biology 2e, 42.2 Adaptive Immune Response; https://openstax.org/books/biology-2e/pages/42-2-adaptive-immune-response) */
const FOLD_SAID = 'tens to hundreds';
/** T cells. measured: "only two percent of the thymocytes that enter the thymus leave it as mature, functional T cells"; dendritic cells' "major function is to bring antigens to regional draining lymph nodes"; "Memory T cells are long-lived and can even persist for a lifetime" (OpenStax A&P 2e, 21.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/21-3-the-adaptive-immune-response-t-lymphocytes-and-their-functional-types). B cells: the primary response "is delayed by several days"; "IgM is usually the first antibody made during a primary response"; IgG "the main antibody of secondary responses"; "Most protein antigens require signals from helper T cells"; "B cells differentiate in the bone marrow" (21.4). Inflammation: "heat, redness, pain, and swelling"; mast cells release histamine, which causes vasodilation (21.2). Organs: "The primary lymphoid organs are the bone marrow and thymus gland"; the spleen, the "filter of the blood"; lymphoid follicles with germinal centres of B cells in the node's cortex, plasma cells in its medulla (21.1) */
const THYMUS_SURVIVE_PCT = 2;

// ---------------------------------------------------------------- drawn choices
/** The span of each state, in life. 01: the measured course of inflammation; 02: two weeks; 03: two exposures. Drawn */
const H01 = RESOLVED_H, H02 = 14 * 24, D03 = 100;
/** Seconds each plays for at 1×. Drawn */
const SHOWN01_DRAWN = 36, SHOWN02_DRAWN = 42, SHOWN03_DRAWN = 40;
/** When the dendritic cell leaves the cut and reaches the node, h (drawn inside the measured CCR7 window), and how long it presents antigen there. Drawn */
const DC_LEAVE_DRAWN = 24, DC_ARRIVE_DRAWN = 36, DC_STAYS_DRAWN = 96;
/** How long a cell is drawn travelling: from the artery to the cut (neutrophils, monocytes), and from the node by lymph and blood to the cut (effector cells, antibodies), h. Drawn (in life seconds to minutes) */
const TO_CUT_DRAWN = 0.6, NODE_TO_CUT_DRAWN = 10;
/** Clonal expansion: when the first antigen-specific T cell is activated and each doubling after it, h; how many doublings are drawn (the real clone is thousands of cells); when they leave as effector cells. Drawn */
const T_FIRST_DRAWN = 40, T_DOUBLE_DRAWN = 12, T_GENS_DRAWN = 4, T_LEAVE_DRAWN: [number, number] = [118, 200];
/** B cells: when they are first activated (with the help of the helper T cells), doublings, and when they become plasma cells, h. Drawn */
const B_FIRST_DRAWN = 90, B_DOUBLE_DRAWN = 14, B_GENS_DRAWN = 3, B_PLASMA_DRAWN: [number, number] = [140, 175];
/** When the antibody dots begin to leave the node, and how often, h. Drawn (antibody appears in the blood after the measured lag of about 10 days; the first plasmablasts secrete before) */
const AB_FROM_DRAWN = 160, AB_EVERY_DRAWN = 5;
/** State 03: at most this many antibody dots, one each time the level has risen by a drawn step. Drawn */
const AB_DOTS_MAX_DRAWN = 90;
/** Neutrophils: when each leaves the blood, and when it dies at the cut (11 of 12 by 48 h: over 90 %, as measured), h. Drawn */
const NEUT_IN_DRAWN = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 8, 12], NEUT_DIE_DRAWN = [6, 9, 12, 15, 18, 22, 26, 30, 35, 40, 46, 66];
/** Monocytes becoming macrophages: two waves (as measured, at 8 h and from 24 h) and when each is gone, h. Drawn */
const MAC_IN_DRAWN = [4, 6, 8, 10, 20, 24, 28, 34], MAC_OUT_DRAWN = [80, 96, 110, 120, 130, 140, 150, 160];
/** Bacteria at the cut, and when each is eaten, h. Drawn */
const BACT_EATEN_DRAWN = [2, 3, 4, 5, 6, 8, 10, 14, 18, 24];
/** The redness: how far from the cut it reaches at most, metres; how far it has reached at once, as a share of that; and its colour. Drawn (the measured patch grew until 24 h; its size is not used) */
const RED_R_DRAWN = 0.04, RED_CORE_DRAWN = 0.3, RED: [number, number, number] = [0.95, 0.12, 0.08];
/** How far the distance from the cut is measured before it is cut off, metres: well beyond the redness, so that across the skin's long triangles it is read between true distances. Drawn */
const RED_REACH_DRAWN = 0.15;
/** The core of the redness (RED_CORE_DRAWN of its reach) is reached by this share of RED_BY_H. Drawn */
const RED_CORE_AT_DRAWN = 0.6;
/** The cut: its length along the forearm, metres, and how many dark dots draw it. Drawn */
const CUT_LONG_DRAWN = 0.022, CUT_DOTS_DRAWN = 14;
/** How far the skin swells at the cut, metres, and the size of the swollen patch. Drawn */
const SWELL_DRAWN = 0.004, SWELL_BOX_DRAWN = 0.035;
/** How far from its nearest point a node of the cubital group is taken to reach, metres. Drawn (the nodes are a few millimetres across) */
const NODE_REACH_DRAWN = 0.008;
/** How much the draining node swells (a share of its size). Drawn: reactive nodes enlarge, by how much varies */
const NODE_SWELL_DRAWN = 0.45;
/** The levels in the graph of state 03: log10 of the antibody level relative to before the first exposure. Drawn: the times are the sources', the heights are not; the second IgG peak is the first one's times FOLD_DRAWN, a value at the low end of "tens to hundreds-fold" */
const IGM1_DRAWN = 1.5, IGG1_DRAWN = 1.8, FOLD_DRAWN = 30, SECOND_AT_DRAWN = 60, SECOND_LAG_DRAWN = 3, SECOND_PEAK_DRAWN = 10;
/** Phase by phase (05) and the tour (04): how long each phase is shown, s, and the quiet share at the end. Drawn */
const PHASE_SHOWN_DRAWN = 3.6, PHASE_REST_DRAWN = 0.05, TOUR_SHOWN_DRAWN = 4.5;
/** A cell crawling in the tissue or in the node is drawn going once round its little loop in this many hours. Drawn */
const LOOP_H_DRAWN = 14;

// ---------------------------------------------------------------- colours and dots
const C = {
  bact: [0.45, 1, 0.35] as Vec3, hist: [1, 0.85, 0.3] as Vec3, neut: [0.85, 0.75, 1] as Vec3, mac: [1, 0.6, 0.25] as Vec3, dc: [1, 0.95, 0.4] as Vec3,
  t: [0.35, 0.9, 1] as Vec3, b: [1, 0.45, 0.85] as Vec3, plasma: [0.8, 0.4, 1] as Vec3, ab: [1, 0.8, 0.9] as Vec3, mem: [0.55, 1, 0.75] as Vec3,
};
const NODE_GLOW: [number, number, number] = [0.45, 0.95, 1], ARTERY: [number, number, number] = [1, 0.3, 0.25];
/** dots' radius, metres, and least size on screen, px. Drawn */
const DOT_DRAWN = 0.003, DOT_PX_DRAWN = 5;
const N = 160;

type Map = [number, number][];   // pairs of (hours of life, t), both rising
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a || 1)); return u * u * (3 - 2 * u); };
const lin = (pts: Map, x: number, inv = false) => {
  const A = inv ? 1 : 0, B = inv ? 0 : 1;
  if (x <= pts[0][A]) return pts[0][B];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][A]) { const u = (x - pts[i - 1][A]) / (pts[i][A] - pts[i - 1][A] || 1); return pts[i - 1][B] + u * (pts[i][B] - pts[i - 1][B]); }
  return pts[pts.length - 1][B];
};
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sc = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const box = (pts: Vec3[], pad: number): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };
const fmt = (v: number, d = 0) => v.toFixed(d);

// ---------------------------------------------------------------- the courses at the cut (shares of their own peak; shapes drawn through the measured landmarks)
const redness = (h: number) => (h <= 0 ? 0 : lin([[0, 0], [1, 0.35], [RED_BY_H, 0.85], [RED_GROWS_TO_H, 1], [FLOW_FALLS_H, 0.45], [RESOLVED_H, 0], [1e9, 0]], h));
const neutrophils = (h: number) => lin([[0, 0], [NEUT_PEAK_H, 1], [14, 0.55], [RED_GROWS_TO_H, 0.3], [NEUT_90_GONE_H, 0.08], [RESOLVED_H, 0.04], [120, 0], [1e9, 0]], h);
const macrophages = (h: number) => lin([[0, 0], [MAC_PEAK1_H, 0.6], [14, 0.45], [MAC_RISE_H, 0.8], [FLOW_FALLS_H, 1], [RESOLVED_H, 0.8], [160, 0.1], [1e9, 0]], h);
const lymphsAtCut = (h: number) => lin([[0, 0], [MAC_RISE_H, 0.15], [LYMPHS_MAJOR_H[0], 0.7], [LYMPHS_MAJOR_H[1], 1], [1e9, 1]], h);
/** antibody levels (log10 relative to before), over days since the first exposure */
const igm = (d: number) => lin([[0, 0], [LAG_D - 2, 0], [LAG_D, 0.5], [IGM_PEAK_D, IGM1_DRAWN], [IGG_PEAK_D, 1], [35, 0.35], [SECOND_AT_DRAWN, 0.2], [SECOND_AT_DRAWN + SECOND_LAG_DRAWN, 0.35], [SECOND_AT_DRAWN + 5, 0.9], [SECOND_AT_DRAWN + 10, 0.6], [85, 0.2], [1e9, 0.15]], d);
const igg = (d: number) => lin([[0, 0], [LAG_D + 1, 0], [IGM_PEAK_D, 0.8], [IGG_PEAK_D, IGG1_DRAWN], [40, 1.45], [SECOND_AT_DRAWN, 1.2], [SECOND_AT_DRAWN + SECOND_LAG_DRAWN, 1.3], [SECOND_AT_DRAWN + SECOND_PEAK_DRAWN, IGG1_DRAWN + Math.log10(FOLD_DRAWN)], [D03, IGG1_DRAWN + Math.log10(FOLD_DRAWN) - 0.3], [1e9, 3]], d);
/** in the node, the activated T cells and, in the blood, the plasmablasts (shares of their peak) over hours */
const tNode = (h: number) => lin([[0, 0], [T_FIRST_DRAWN, 0.03], [T_FIRST_DRAWN + T_GENS_DRAWN * T_DOUBLE_DRAWN, 0.5], [T_LEAVE_DRAWN[0], 1], [T_LEAVE_DRAWN[1], 0.45], [H02, 0.15], [1e9, 0.15]], h);
const plasmablasts = (h: number) => lin([[0, 0], [4 * 24, 0.05], [PB_PEAK_D[0] * 24, 1], [PB_PEAK_D[1] * 24, 1], [10 * 24, 0.3], [H02, 0.1], [1e9, 0.1]], h);
const nodeActive = (h: number) => lin([[0, 0], [DC_ARRIVE_DRAWN, 0.15], [T_FIRST_DRAWN + 48, 0.7], [B_PLASMA_DRAWN[0], 1], [T_LEAVE_DRAWN[1] + 40, 0.8], [H02, 0.35], [1e9, 0.35]], h);

function build(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 6000), has = (ref: string) => P(ref).length >= 6, mid = (ref: string) => middle(P(ref));
  const needed = ['Anterior region of forearm@l', 'Ulnar artery@l', 'Brachial artery@l', 'Basilic vein@l', 'Internal jugular vein@l', 'Left subclavian vein'];
  if (!needed.every(has)) return null;
  const nodeRef = ['Cubital nodes@l', 'Supratrochlear nodes@l'].find(has);
  if (!nodeRef) return null;

  // ---- the cut: the most forward point of the front of the forearm, a third of the way up from the wrist (drawn)
  const skin = P('Anterior region of forearm@l');
  let ylo = Infinity, yhi = -Infinity; for (let i = 1; i < skin.length; i += 3) { ylo = Math.min(ylo, skin[i]); yhi = Math.max(yhi, skin[i]); }
  const band = (Q: Float32Array, a: number, b: number) => { const out: Vec3[] = []; for (let i = 0; i < Q.length; i += 3) { const y = (Q[i + 1] - ylo) / (yhi - ylo || 1); if (y >= a && y <= b) out.push([Q[i], Q[i + 1], Q[i + 2]]); } return out; };
  const ring = band(skin, 0.28, 0.4);
  let cut: Vec3 = ring.length ? ring.reduce((a, p) => (p[2] > a[2] ? p : a)) : middle(skin);
  const around = [...ring, ...(has('Posterior region of forearm@l') ? band(P('Posterior region of forearm@l'), 0.28, 0.4) : [])];
  const axisMid: Vec3 = around.length ? sc(around.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / around.length) : sub(cut, [0, 0, 0.03]);
  let nrm = unit(sub(cut, [axisMid[0], cut[1], axisMid[2]]));
  if (!Number.isFinite(nrm[0]) || Math.hypot(...nrm) < 0.5) nrm = [0, 0, 1];
  cut = add(cut, sc(nrm, -0.0015));                                   // (just under the surface)
  const along: Vec3 = [0, 1, 0], e1 = unit(cross(nrm, along)), e2 = unit(cross(e1, nrm));
  const venule = add(cut, sc(nrm, -0.006));

  // ---- the lines
  const ulnar = P('Ulnar artery@l'), top = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] > Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const lowest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] < Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const artNear = nearest(ulnar, cut);
  const artery = route(P, [{ at: top(ulnar) }, { tube: 'Ulnar artery@l' }, { at: artNear }])?.pts ?? [top(ulnar), artNear];
  const angle = junction(P('Internal jugular vein@l'), P('Left subclavian vein'));
  const blood = route(P, [{ at: angle }, { hop: true }, { tube: 'Brachial artery@l' }, { tube: 'Ulnar artery@l' }, { at: artNear }])?.pts ?? [angle, artNear];
  // the group is several small nodes: the one nearest the group's middle is the draining node here (its points within a drawn reach of its nearest point)
  const NP_ = P(nodeRef), seedPt = nearest(NP_, mid(nodeRef)), own: Vec3[] = [];
  for (let i = 0; i < NP_.length; i += 3) { const q: Vec3 = [NP_[i], NP_[i + 1], NP_[i + 2]]; if (dist(q, seedPt) < NODE_REACH_DRAWN) own.push(q); }
  const node = own.length ? sc(own.reduce((a, q) => add(a, q), [0, 0, 0] as Vec3), 1 / own.length) : seedPt;
  const nodeR = Math.max(0.003, Math.min(0.01, own.reduce((m, q) => Math.max(m, dist(q, node)), 0)));
  // up the forearm: the lymph line beside the basilic vein (as lymph.ts draws it), from the point nearest the cut to the point nearest the node
  const bas = P('Basilic vein@l'), basLine = (route(P, [{ at: lowest(bas) }, { tube: 'Basilic vein@l' }, { at: nearest(bas, node) }])?.pts ?? []).map((p) => [p[0], p[1], p[2] + BESIDE_VEIN_DRAWN] as Vec3);
  let k0 = 0; basLine.forEach((p, i) => { if (dist(p, cut) < dist(basLine[k0], cut)) k0 = i; });
  const lymphUp = resample([cut, ...(basLine.length ? basLine.slice(k0) : []), node], STEP_DRAWN);
  const axil = ['Lateral axillary nodes@l', 'Central axillary nodes@l', 'Apical axillary nodes@l'].filter(has).map(mid);
  const efferent = resample([node, ...axil, angle], STEP_DRAWN);
  const outToCut = [...efferent, ...blood.slice(1), venule];
  const armBox = box([cut, node, ...artery], 0.05), cutBox = box([cut], 0.07), nodeBox = box([node], 0.035), routeBox = box([node, ...axil, angle, cut], 0.05);
  const front: Vec3 = [0.45, 0.1, 1];

  // ---- lanes: a path, timed in hours of life, carried by one pulse; placed on the timeline by the state's map
  type Part = { pts: Vec3[]; h: number };
  const seg = (pts: Vec3[], h: number): Part => ({ pts, h });
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  /** a cell crawling about a place for h hours: a wandering loop within r of it, in the plane of the skin (or any plane, in a node) */
  const crawl = (c: Vec3, r: number, h: number, flat = true): Part => {
    const a = flat ? e1 : unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), b = flat ? e2 : unit(cross(a, unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5])));
    const turns = Math.max(0.25, h / LOOP_H_DRAWN), n = Math.max(4, Math.round(turns * 18)), ph = rnd() * 6.283, rr = r * (0.45 + 0.55 * rnd());
    const pts = Array.from({ length: n + 1 }, (_, i) => { const u = ph + (i / n) * turns * 6.283, w = rr * (0.8 + 0.2 * Math.sin(u * 2.3 + ph)); return add(c, add(sc(a, Math.cos(u) * w), sc(b, Math.sin(u) * w))); });
    return { pts, h };
  };
  const hold = (p: Vec3, h: number): Part => ({ pts: [p, p], h });
  interface Lane { parts: Part[]; at: number }   // its parts, and when (hours of life) it begins
  const lens = (pts: Vec3[]) => { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + dist(pts[i], pts[i - 1])); return c; };
  /** the lane on a timeline: its points, and times placing them (shares of the cycle from where its pulse begins); null if it falls outside */
  const place = (l: Lane, T: (h: number) => number, end: number): StreamLane | null => {
    const pts: Vec3[] = [], hs: number[] = [];
    let now = l.at;
    for (const p of l.parts) {
      const c = lens(p.pts), L = c[c.length - 1];
      p.pts.forEach((q, i) => { const h = now + (L > 0 ? (c[i] / L) * p.h : (i / Math.max(1, p.pts.length - 1)) * p.h); if (h <= end + 1e-9 && (!hs.length || h >= hs[hs.length - 1])) { pts.push(q); hs.push(h); } });
      now += p.h;
    }
    if (pts.length < 2 || l.at >= end) return null;
    const t0 = T(l.at), ts = hs.map((h) => T(h) - t0), t1 = t0 + ts[ts.length - 1];
    if (!(t1 - t0 > 1e-4) || t1 > 1 + 1e-9) return null;
    return { points: pts, times: ts.map((x) => Math.max(0, x)), pulses: [[t0, Math.min(1, t1)]] };
  };
  const track = (name: string, colour: Vec3, lanes: Lane[], T: (h: number) => number, end: number, size = 1, train?: number): StreamTrack | null => {
    const ls = lanes.map((l) => place(l, T, end)).filter((x): x is StreamLane => !!x).map((l) => (train ? { ...l, train, trail: 0.004 } : l));
    return ls.length ? { kind: 'stream', name, colors: [colour], radius: DOT_DRAWN * size, minPx: Math.round(DOT_PX_DRAWN * size), brightness: 1.4, lanes: ls } : null;
  };

  // ---- every cell of the response, in hours of life since the cut
  const bacteria: Lane[] = BACT_EATEN_DRAWN.map((h) => ({ at: 0, parts: [crawl(cut, 0.007, h)] }));
  const histamine: Lane[] = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * 6.283, d = add(sc(e1, Math.cos(a)), sc(e2, Math.sin(a))); return { at: 0.05 * i, parts: [seg([cut, add(cut, sc(d, 0.03))], 0.8)] }; });
  const fromBlood = (h0: number, h1: number, r: number): Lane => ({ at: h0, parts: [seg(artery, TO_CUT_DRAWN * 0.7), seg([artNear, venule, add(cut, sc(e1, (rnd() - 0.5) * 0.01))], TO_CUT_DRAWN * 0.3), crawl(cut, r, h1 - h0 - TO_CUT_DRAWN)] });
  const neut: Lane[] = NEUT_IN_DRAWN.map((h, i) => fromBlood(h, Math.max(NEUT_DIE_DRAWN[i], h + 2), 0.012));
  const mac: Lane[] = MAC_IN_DRAWN.map((h, i) => fromBlood(h, MAC_OUT_DRAWN[i], 0.015));
  const dc: Lane[] = [{ at: 6, parts: [crawl(cut, 0.01, DC_LEAVE_DRAWN - 6), seg(lymphUp, DC_ARRIVE_DRAWN - DC_LEAVE_DRAWN), crawl(node, nodeR * 0.5, DC_STAYS_DRAWN, false)] }];
  const gens = (first: number, every: number, n: number) => { const out: number[] = [first]; for (let g = 1; g <= n; g++) for (let k = 0; k < 2 ** (g - 1); k++) out.push(first + g * every); return out; };
  const tBorn = gens(T_FIRST_DRAWN, T_DOUBLE_DRAWN, T_GENS_DRAWN);         // 1 + 1 + 2 + 4 + 8 = 16
  const nMemT = 2, tEff: Lane[] = [], tMem: Lane[] = [];
  tBorn.forEach((h, i) => {
    if (i < nMemT) { tMem.push({ at: h, parts: [crawl(node, nodeR * 0.8, H02 - h, false)] }); return; }
    const leave = T_LEAVE_DRAWN[0] + ((i - nMemT) / Math.max(1, tBorn.length - nMemT - 1)) * (T_LEAVE_DRAWN[1] - T_LEAVE_DRAWN[0]);
    tEff.push({ at: h, parts: [crawl(node, nodeR * 0.8, Math.max(2, leave - h), false), seg(outToCut, NODE_TO_CUT_DRAWN), crawl(cut, 0.014, 40 + 30 * rnd())] });
  });
  const bBorn = gens(B_FIRST_DRAWN, B_DOUBLE_DRAWN, B_GENS_DRAWN);           // 1 + 1 + 2 + 4 = 8
  const bCells: Lane[] = [], plasma: Lane[] = [], bMem: Lane[] = [];
  const medulla = add(node, sc(nrm, -nodeR * 0.3));
  bBorn.forEach((h, i) => {
    if (i === 0) { bMem.push({ at: h, parts: [crawl(node, nodeR * 0.7, H02 - h, false)] }); return; }
    const p = B_PLASMA_DRAWN[0] + (i / bBorn.length) * (B_PLASMA_DRAWN[1] - B_PLASMA_DRAWN[0]);
    bCells.push({ at: h, parts: [crawl(node, nodeR * 0.7, Math.max(2, p - h), false)] });
    plasma.push({ at: Math.max(p, h + 2), parts: [crawl(medulla, nodeR * 0.4, H02 - Math.max(p, h + 2), false)] });
  });
  const antibodies: Lane[] = [];
  for (let h = AB_FROM_DRAWN, k = 0; h < H02 - 2; h += AB_EVERY_DRAWN, k++) antibodies.push({ at: h, parts: [seg(outToCut, NODE_TO_CUT_DRAWN), hold(venule, 0.5 + (k % 3))] });

  /** the tracks of the response on a timeline: T maps hours of life to t, H back; `end` the last hour shown */
  const response = (T: (h: number) => number, H: (t: number) => number, end: number, spread = true): Track[] => {
    const tracks: Track[] = [];
    const over = (f: (h: number) => number) => sample((t) => f(H(t)), N);
    const colour = (part: string, f: (h: number) => number, c: [number, number, number], amount: number, glow: number, within?: [Vec3, Vec3]): DeformTrack =>
      ({ kind: 'deform', part, mode: 'colour', origin: [0, 0, 0], ...(within ? { within } : {}), glow, colors: over(f).map((v) => [c[0], c[1], c[2], clamp(v) * amount] as [number, number, number, number]) });
    // the redness: a spot on the skin about the cut that spreads outwards until 24 h (it reaches each distance later), and the cut itself
    tracks.push(spot(T, over((h) => redness(h)), spread));
    tracks.push(cutLine);
    // swelling: the skin about the cut pushed out, following the blood flow (drawn)
    const d = 5, sw = SWELL_BOX_DRAWN, lo: Vec3 = [cut[0] - sw, cut[1] - sw, cut[2] - sw], vals = new Float32Array(d * d * d * 3);
    for (let z = 0; z < d; z++) for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
      const q: Vec3 = [lo[0] + (x / (d - 1)) * 2 * sw, lo[1] + (y / (d - 1)) * 2 * sw, lo[2] + (z / (d - 1)) * 2 * sw], r = dist(q, cut) / sw;
      const w = x && y && z && x < d - 1 && y < d - 1 && z < d - 1 ? Math.max(0, 1 - r * r) : 0, k = ((z * d + y) * d + x) * 3;
      vals[k] = nrm[0] * w; vals[k + 1] = nrm[1] * w; vals[k + 2] = nrm[2] * w;
    }
    tracks.push({ kind: 'field', box: [lo, [cut[0] + sw, cut[1] + sw, cut[2] + sw]], dims: [d, d, d], values: vals, curve: over((h) => redness(h)), amount: SWELL_DRAWN, only: ['skin', 'skin_in'] } as FieldTrack);
    // the artery to the arm glows while the vessels at the cut are wide (the flow measured over the site); the node lights and swells while it works
    tracks.push(colour('Ulnar artery@l', (h) => redness(h), ARTERY, 0.6, 0.5));
    tracks.push(colour(nodeRef, nodeActive, NODE_GLOW, 0.9, 0.7));
    tracks.push({ kind: 'deform', part: nodeRef, mode: 'radial', about: 'point', origin: node, within: [sub(node, [nodeR * 1.6, nodeR * 1.6, nodeR * 1.6]), add(node, [nodeR * 1.6, nodeR * 1.6, nodeR * 1.6])], amount: NODE_SWELL_DRAWN, curve: over(nodeActive) });
    const add1 = (t: StreamTrack | null) => { if (t) tracks.push(t); };
    add1(track('Bacteria that got in at the cut', C.bact, bacteria, T, end, 0.7));
    add1(track('Histamine from mast cells (drawn)', C.hist, histamine, T, end, 0.55));
    add1(track('Neutrophils, out of the blood', C.neut, neut, T, end));
    add1(track('Monocytes, becoming macrophages', C.mac, mac, T, end, 1.2));
    add1(track('Dendritic cell carrying antigen', C.dc, dc, T, end, 1.5, 3));
    add1(track('Helper and killer T cells: the clone (effector cells leave)', C.t, tEff, T, end, 1, 2));
    add1(track('B cells of the clone', C.b, bCells, T, end));
    add1(track('Plasma cells (in the medulla)', C.plasma, plasma, T, end));
    add1(track('Antibodies, out to the blood and the cut', C.ab, antibodies, T, end, 0.6, 3));
    add1(track('Memory T and B cells', C.mem, [...tMem, ...bMem], T, end));
    return tracks;
  };
  /** the redness on the skin: a colour about the cut, reaching each distance from it later (by RED_GROWS_TO_H it has spread to RED_R_DRAWN), fading out beyond */
  const spot = (T: (h: number) => number, values: Curve, spread = true): DeformTrack => ({
    kind: 'deform', part: 'Anterior region of forearm@l', mode: 'colour', about: 'point', origin: cut, axis: [0, 1, 0], length: RED_REACH_DRAWN, glow: 1,
    colors: values.map((v) => [RED[0], RED[1], RED[2], 0.85 * clamp(v)] as [number, number, number, number]),
    // (it reaches each distance later, out to RED_R_DRAWN by RED_GROWS_TO_H, and fades out beyond)
    delay: sample((x) => { if (!spread) return 0; const r = (x * RED_REACH_DRAWN) / RED_R_DRAWN; return r <= RED_CORE_DRAWN ? T(RED_BY_H * RED_CORE_AT_DRAWN * (r / RED_CORE_DRAWN)) - T(0) : T(RED_BY_H * RED_CORE_AT_DRAWN + ((Math.min(1, r) - RED_CORE_DRAWN) / (1 - RED_CORE_DRAWN)) * (RED_GROWS_TO_H - RED_BY_H * RED_CORE_AT_DRAWN)) - T(0); }, 128),
    fade: [RED_R_DRAWN * 0.8, RED_R_DRAWN * 1.15],
  });
  /** the cut: a short line of dark dots along the forearm, still */
  const cutLine: StreamTrack = { kind: 'stream', name: 'The cut', colors: [[0.35, 0.02, 0.04]], radius: 0.0012, minPx: 3, brightness: 0.8,
    lanes: [{ points: [add(cut, sc(along, -CUT_LONG_DRAWN / 2)), add(cut, sc(along, CUT_LONG_DRAWN / 2))], shift: [0, 0], count: CUT_DOTS_DRAWN, span: [0, 1] }] };
  const shared = 'The skin, nodes and vessels are the atlas\'s; the cut, the redness (a spot of colour on the skin) and the swelling are drawn on this body, and every dot is a cell drawn far larger than life. The lymph runs beside the basilic vein to the cubital node, then from node group to node group, as lymph.ts draws it; the blood route back to the arm is a drawn straight link from the left venous angle (standing for the heart and lungs), then the brachial and ulnar arteries; the small vessels at the cut are a drawn hop. Cells are drawn travelling along these lines for hours, which in life take seconds (blood) to a minute or so (lymph).';
  const states: BodyState[] = [];

  // ================================================================ 01 the first three days
  {
    const T = (h: number) => clamp(h / H01), H = (t: number) => t * H01;
    const tracks = response(T, H, H01);
    tracks.push({ kind: 'trace', title: 'At the cut (each as a share of its own peak)', x: { label: 'Hours since the cut', unit: 'h', min: 0, max: H01 }, y: { label: 'share of peak', unit: '', min: 0, max: 1.05 }, drawn: true, height: 92,
      series: [
        { name: 'Redness, blood flow', color: '#ff7a6b', values: sample((t) => redness(H(t)), N) },
        { name: 'Neutrophils', color: '#d8c4ff', values: sample((t) => neutrophils(H(t)), N) },
        { name: 'Monocytes, macrophages', color: '#ffad60', values: sample((t) => macrophages(H(t)), N) },
        { name: 'Lymphocytes', color: '#7fe8ff', values: sample((t) => lymphsAtCut(H(t)), N) },
      ],
      times: [{ x: NEUT_PEAK_H, label: '4 h' }, { x: RED_GROWS_TO_H, label: '24 h' }, { x: NEUT_90_GONE_H, label: '48 h' }] });
    tracks.push({ kind: 'readout', items: [
      { label: 'Since the cut', unit: 'h', values: sample((t) => H(t), N) },
      { label: 'Red by', unit: 'h', text: String(RED_BY_H) }, { label: 'Spreads until', unit: 'h', text: String(RED_GROWS_TO_H) },
      { label: 'Neutrophil peak', unit: 'h', text: String(NEUT_PEAK_H) }, { label: '90 % gone by', unit: 'h', text: String(NEUT_90_GONE_H) },
      { label: 'Macrophage peak · rise', unit: 'h', text: `${MAC_PEAK1_H} · ${MAC_RISE_H}` }, { label: 'CCR7 up (macrophages)', unit: 'h', text: `${CCR7_H[0]}–${CCR7_H[1]}` },
      { label: 'Flow normal', unit: 'h', text: String(RESOLVED_H) },
    ], note: 'The hours are measured in the skin of the forearm of healthy men after an injection of killed bacteria (Motwani et al. 2016), not after a cut; the curves between them, and the dots, are drawn.' });
    const phases: MotionPhase[] = [
      { at: 0, name: 'The skin is cut', text: 'The skin is the first barrier. A cut breaks it and lets bacteria in. Damaged cells and the bacteria\'s own molecules are sensed by cells already in the tissue: mast cells and resident macrophages, which raise the alarm.', frame: cutBox, from: front, deeper: 'µ:skin' },
      { at: T(0.3), name: 'Inflammation: red, hot, swollen, painful', text: `Mast cells release histamine; with other signals it widens the small vessels (more blood: redness and heat) and makes them leaky (plasma leaks out: swelling). Pressure and chemical signals on the nerve endings cause pain. Here the site was red within ${RED_BY_H} h, and the redness spread until ${RED_GROWS_TO_H} h (Motwani 2016).`, deeper: 'µ:vessels' },
      { at: T(1.5), name: 'Neutrophils leave the blood', text: `Signals from the site make neutrophils stick to the wall of the small venules, squeeze between the cells of the wall and crawl towards the bacteria (chemotaxis), which they engulf. They are the first cells to arrive in numbers: here they peaked at ${NEUT_PEAK_H} h, and over 90 % were gone by ${NEUT_90_GONE_H} h.`, frame: armBox, from: front, deeper: 'µ:blood' },
      { at: T(MAC_PEAK1_H - 1), name: 'Macrophages clean up', text: `Monocytes follow the neutrophils out of the blood and become macrophages, which engulf bacteria, debris and the dying neutrophils. Here they peaked at ${MAC_PEAK1_H} h and rose again from ${MAC_RISE_H} h.`, frame: cutBox, from: front, deeper: 'µ:whitecells' },
      { at: T(DC_LEAVE_DRAWN - 4), name: 'A dendritic cell takes antigen to the node', text: `A dendritic cell takes up pieces of the bacteria, matures, and enters a lymphatic capillary; lymph carries it up the forearm to the draining node (here the cubital node above the elbow), where it shows the antigen to T cells. In the skin, dendritic cells peaked at ${DC_PEAK_H} h and monocytes and macrophages there raised CCR7, the receptor that leads cells to the nodes, from ${CCR7_H[0]} to ${CCR7_H[1]} h; its journey is drawn.`, frame: box([cut, node], 0.05), from: front, deeper: 'µ:lymphnode' },
      { at: T(FLOW_FALLS_H - 6), name: 'Resolution', text: `If the innate response wins, the signals stop: the vessels narrow, the swelling drains away by the lymph, and the redness had faded by ${RESOLVED_H} h. Lymphocytes were then the main cells at the site (${LYMPHS_MAJOR_H[0]}–${LYMPHS_MAJOR_H[1]} h). If the infection persists, the adaptive response (the next state) takes over.`, frame: armBox, from: front },
    ];
    states.push({ key: 'innate', name: 'A cut: the first three days', motion: {
      kind: 'schematic', seconds: H01 * 3600, shown: SHOWN01_DRAWN, loop: false, span: 'Three days after a cut',
      scale: `The times are those measured in a model of skin inflammation (killed bacteria injected into the forearm), not a real cut. Cells are drawn crossing from the artery to the cut in ${fmt(TO_CUT_DRAWN * 60)} minutes; in life it takes seconds.`,
      note: `Schematic. ${shared}`, phases, tracks,
    } });
  }

  // ================================================================ 02 in the node: two weeks
  {
    const T = (h: number) => clamp(h / H02), H = (t: number) => t * H02, D = (t: number) => H(t) / 24;
    const tracks = response(T, H, H02);
    const igmDays = (h: number) => clamp(igm(h / 24) / IGM1_DRAWN);
    tracks.push({ kind: 'trace', title: 'The adaptive response (each as a share of its own peak)', x: { label: 'Days since the cut', unit: 'd', min: 0, max: 14 }, y: { label: 'share of peak', unit: '', min: 0, max: 1.05 }, drawn: true, height: 92,
      series: [
        { name: 'T cells of the clone, in the node (drawn)', color: '#7fe8ff', values: sample((t) => tNode(H(t)), N) },
        { name: 'Plasmablasts in the blood', color: '#d07bff', values: sample((t) => plasmablasts(H(t)), N) },
        { name: 'IgM in the blood', color: '#ffc6dc', values: sample((t) => igmDays(H(t)), N) },
      ],
      times: [{ x: PB_PEAK_D[0], label: 'day 6–7' }, { x: LAG_D, label: 'day 10' }] });
    tracks.push({ kind: 'readout', items: [
      { label: 'Since the cut', unit: 'days', values: sample((t) => D(t), N), digits: 1 },
      { label: 'Plasmablast peak', unit: 'day', text: `${PB_PEAK_D[0]}–${PB_PEAK_D[1]}` }, { label: 'Antibody lag', unit: 'days', text: `~${LAG_D}` },
      { label: 'IgM · IgG peak', unit: 'day', text: `${IGM_PEAK_D} · ${IGG_PEAK_D}` }, { label: 'Thymocytes kept', unit: '%', text: String(THYMUS_SURVIVE_PCT) },
    ], note: 'Plasmablasts: Fink 2012 (after infection or vaccination); the antibody lag and peaks: OpenStax Microbiology 18.4; the 2 %: OpenStax A&P 21.3. When each cell is activated, divides and leaves is drawn, and the clone is drawn as 16 T cells and 8 B cells (in life thousands).' });
    const d = (x: number) => T(x * 24);
    const phases: MotionPhase[] = [
      { at: 0, name: 'Antigen reaches the node', text: 'Lymph from the cut brings antigen into the draining node by its afferent vessels, free and carried by dendritic cells, which settle among the T cells of the cortex. Swollen, tender nodes near an infection are the sign of what follows.', frame: box([cut, node], 0.05), from: front, deeper: 'µ:lymphnode' },
      { at: d(1.5), name: 'A helper T cell recognises it', text: 'Of the many naive T cells passing through the node, the few whose receptor fits the peptide shown on the dendritic cell\'s MHC class II (with a second, co-stimulating signal) are activated: these are CD4 helper T cells. CD8 T cells are activated by peptide on MHC class I.', frame: nodeBox, from: front, deeper: 'µ:immunemol' },
      { at: d(2.2), name: 'Clonal expansion', text: 'The activated T cell divides again and again, making a clone of identical cells with the same receptor; helper T cells secrete cytokines that drive the response, and killer (cytotoxic) T cells are made to kill infected cells. Drawn here as doublings every half-day; in life the clone grows to thousands.', frame: nodeBox, from: front, deeper: 'µ:whitecells' },
      { at: d(B_FIRST_DRAWN / 24), name: 'Helper T cells activate B cells', text: 'A B cell whose receptor binds the antigen takes it in and shows it on MHC class II; a helper T cell of the clone recognises it and gives the second signal. The B cell divides (in germinal centres of the follicles) and its daughters become plasma cells, which move to the medulla and secrete antibody, and memory B cells.', frame: nodeBox, from: front, deeper: 'µ:lymphnode' },
      { at: d(5), name: 'Effector cells leave the node', text: `Effector T cells and plasmablasts leave by the efferent lymph, through the axillary nodes to the left venous angle, and so into the blood. Plasmablasts in the blood peak at day ${PB_PEAK_D[0]} or ${PB_PEAK_D[1]} after an infection or a vaccine, often in people who had met the microbe before; after a first rabies vaccine, at day ${RABIES_PRIMARY_D} (Fink 2012).`, frame: routeBox, from: front, deeper: 'µ:whitecells' },
      { at: d(8), name: 'Antibodies and T cells reach the cut', text: `Antibody (IgM first, then IgG) reaches the cut in the blood and leaks out where the vessels are inflamed: it neutralises toxins and microbes, coats bacteria for phagocytes and activates complement. Effector T cells leave the blood there too. In a first response antibody appears in the blood after about ${LAG_D} days.`, frame: armBox, from: front, deeper: 'µ:immunemol' },
      { at: d(12), name: 'Memory remains', text: 'When the antigen is gone most effector cells die and the node shrinks back. Memory T and B cells remain, long-lived, so that the next time the same antigen comes the response is faster and larger (the next state).', frame: nodeBox, from: front },
    ];
    states.push({ key: 'adaptive', name: 'In the node: two weeks', motion: {
      kind: 'schematic', seconds: H02 * 3600, shown: SHOWN02_DRAWN, loop: false, span: 'Two weeks after the cut',
      scale: `Cells and antibodies are drawn taking ${NODE_TO_CUT_DRAWN} h from the node to the cut, and the dendritic cell ${DC_ARRIVE_DRAWN - DC_LEAVE_DRAWN} h from the cut to the node; in life lymph and blood carry them in minutes, though a dendritic cell may first crawl for hours in the lymphatic capillaries.`,
      note: `Schematic. The order and the measured days are right; when each cell divides and leaves is drawn. A small clean cut is usually dealt with by the innate response alone; this is what happens when antigen reaches the node and the adaptive response is needed. ${shared}`, phases, tracks,
    } });
  }

  // ================================================================ 03 first and second exposure
  {
    const T = (h: number) => clamp(h / (D03 * 24)), H = (t: number) => t * D03 * 24, Dd = (t: number) => t * D03;
    const tracks: Track[] = [];
    const over = (f: (d: number) => number) => sample((t) => f(Dd(t)), 256);
    const colour = (part: string, f: (d: number) => number, c: [number, number, number], amount: number, glow: number, within?: [Vec3, Vec3]): DeformTrack =>
      ({ kind: 'deform', part, mode: 'colour', origin: [0, 0, 0], ...(within ? { within } : {}), glow, colors: over(f).map((v) => [c[0], c[1], c[2], clamp(v) * amount] as [number, number, number, number]) });
    const second = SECOND_AT_DRAWN;
    // the infection at the cut: the first time red for three days; the second time (the same microbe, drawn at the same place) cleared before it shows much
    tracks.push(spot(T, over((x) => clamp(redness(x * 24) + 0.3 * redness((x - second) * 24 * 3)))), cutLine);
    const level = (x: number) => clamp((Math.pow(10, igg(x)) + Math.pow(10, igm(x)) - 2) / Math.pow(10, IGG1_DRAWN + Math.log10(FOLD_DRAWN)));
    tracks.push(colour(nodeRef, (x) => clamp(0.15 + 3 * level(x) + (x > 6 && x < 20 ? 0.5 : 0) + (x > second + 1 && x < second + 8 ? 0.4 : 0)), NODE_GLOW, 0.9, 0.7));
    // antibody dots: one leaves the node for every step of the level (more as it rises); memory cells stay
    const abl: Lane[] = [];
    let acc = 0; for (let x = 0; x < D03 - 3; x += 0.25) { acc += Math.pow(10, Math.max(igm(x), igg(x))) / 25; while (acc >= 1 && abl.length < AB_DOTS_MAX_DRAWN) { acc -= 1; abl.push({ at: x * 24, parts: [seg(efferent, 24), hold(angle, 4)] }); } }
    const add1 = (t: StreamTrack | null) => { if (t) tracks.push(t); };
    add1(track('Antibodies, out to the blood', C.ab, abl, T, D03 * 24, 0.6));
    add1(track('Memory B and T cells', C.mem, [{ at: 21 * 24, parts: [crawl(node, nodeR * 0.8, (D03 - 21) * 24, false)] }, { at: 25 * 24, parts: [crawl(node, nodeR * 0.6, (D03 - 25) * 24, false)] }], T, D03 * 24, 1.2));
    tracks.push({ kind: 'trace', title: 'Antibody in the blood: a first and a second exposure', x: { label: 'Days', unit: 'd', min: 0, max: D03 }, y: { label: 'log₁₀ level, relative', unit: '', min: 0, max: 3.4 }, drawn: true, height: 104,
      series: [{ name: 'IgM', color: '#ffc6dc', values: over(igm) }, { name: 'IgG', color: '#a7a0ff', values: over(igg) }],
      times: [{ x: 0, label: '1st' }, { x: second, label: '2nd' }] });
    tracks.push({ kind: 'readout', items: [
      { label: 'Day', unit: '', values: over((x) => x) },
      { label: 'Lag, 1st time', unit: 'days', text: `~${LAG_D}` }, { label: 'IgM · IgG peak', unit: 'day', text: `${IGM_PEAK_D} · ${IGG_PEAK_D}` },
      { label: 'Lag, 2nd time', unit: 'days', text: 'a few' }, { label: 'More, 2nd time', unit: '×', text: '10s–100s' },
      { label: 'Rabies ASC peak', unit: 'day', text: `${RABIES_PRIMARY_D} · ${RABIES_BOOST_D}` },
    ], note: 'Lag and peaks: OpenStax Microbiology 18.4; the fold ("tens to hundreds-fold"): OpenStax Biology 2e 42.2; rabies vaccine, antibody-secreting cells after the first dose and after a booster: Fink 2012. The heights in the graph are drawn (log scale; the second IgG peak drawn 30 times the first), and the day of the second exposure is chosen.' });
    const phases: MotionPhase[] = [
      { at: 0, name: 'First exposure', text: 'A microbe the body has never met. Only a few naive B and T cells can recognise it, and they must first be found, activated and multiplied (the previous state).', frame: armBox, from: front },
      { at: T((LAG_D - 3) * 24), name: 'The lag, then IgM', text: `For about ${LAG_D} days there is no antibody in the blood (the lag). The first antibody made is IgM, a pentamer with ten binding sites: good at clumping microbes and activating complement.`, frame: nodeBox, from: front, deeper: 'µ:lymphnode' },
      { at: T(IGM_PEAK_D * 24), name: 'Class switch to IgG', text: `IgM peaks at about day ${IGM_PEAK_D}. Helped by T cells, B cells switch class: the same binding site on a new constant region, so IgG is made instead. IgG peaks at about three weeks (day ${IGG_PEAK_D}), then slowly falls.`, frame: nodeBox, from: front, deeper: 'µ:immunemol' },
      { at: T(30 * 24), name: 'Memory cells wait', text: 'The plasma cells mostly die, but memory B and T cells remain, many more of them than the naive cells there were at first; memory cells can last for years or decades.', frame: nodeBox, from: front },
      { at: T(second * 24), name: 'Second exposure', text: 'The same antigen again. Memory cells recognise it at once: there is no need to find rare naive cells, and the memory B cells have already switched class and bind more tightly.', frame: armBox, from: front },
      { at: T((second + SECOND_LAG_DRAWN) * 24), name: 'Faster, larger, mostly IgG', text: `The lag is only a few days, and the antibody, mostly IgG, rises ${FOLD_SAID}-fold higher than the first time and lasts longer, so the microbe is usually cleared before it causes symptoms. This is how vaccines work: the vaccine is the first exposure. (Rabies vaccine: antibody-secreting cells peak at day ${RABIES_PRIMARY_D} the first time, day ${RABIES_BOOST_D} after a booster.)`, frame: nodeBox, from: front, deeper: 'µ:immunemol' },
    ];
    states.push({ key: 'memory', name: 'First and second exposure', motion: {
      kind: 'schematic', seconds: D03 * 86400, shown: SHOWN03_DRAWN, loop: false, span: `${D03} days`,
      scale: `The second exposure is drawn on day ${second}; it could come years later. One antibody dot stands for a rise in the level, not a number of molecules.`,
      note: `Schematic. The days of the lag and of the peaks are the textbook's; the heights of the curves are drawn (on a log scale). ${shared}`, phases, tracks,
    } });
  }

  // ================================================================ 04 where immune cells come from (a tour)
  {
    const thymus = ['Left lobe of thymus', 'Right lobe of thymus'].filter(has), spleen = has('Spleen') ? 'Spleen' : null, tonsils = ['Palatine tonsil@l', 'Palatine tonsil@r'].filter(has);
    if (thymus.length && spleen) {
      const thy = middle(Float32Array.from(thymus.flatMap((r) => [...P(r)]))), spl = mid(spleen);
      // red marrow is inside the bones, not in this view: a drawn point stands for it, in front of the thymus (where the sternum is)
      const marrow: Vec3 = add(thy, [0, -0.03, 0.035]);
      const ing = ['Superomedial superficial inguinal nodes@l', 'Inferior superficial inguinal nodes@l'].filter(has).map(mid)[0] ?? node;
      const ton = tonsils.length ? middle(Float32Array.from(tonsils.flatMap((r) => [...P(r)]))) : add(angle, [0, 0.1, 0.03]);
      const NP = 6, shown = (NP * TOUR_SHOWN_DRAWN) / (1 - PHASE_REST_DRAWN), at = (k: number) => (k / NP) * (1 - PHASE_REST_DRAWN);
      const tracks: Track[] = [];
      const lit = (ks: number[]) => sample((t) => Math.max(...ks.map((q) => ss(at(q), at(q) + 0.02, t) * (1 - ss(at(q + 1) - 0.02, at(q + 1), t)))), N);
      const colour = (part: string, curve: Curve, c: [number, number, number]): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: [0, 0, 0], glow: 0.6, colors: curve.map((v) => [c[0], c[1], c[2], 0.85 * v] as [number, number, number, number]) });
      for (const r of thymus) tracks.push(colour(r, lit([1]), [0.6, 0.9, 1]));
      tracks.push(colour(spleen, lit([3]), [1, 0.5, 0.45]));
      for (const r of tonsils) tracks.push(colour(r, lit([4]), [1, 0.7, 0.9]));
      for (const r of [nodeRef, 'Lateral axillary nodes@l', 'Superomedial superficial inguinal nodes@l'].filter(has)) tracks.push(colour(r, lit([2, 5]), NODE_GLOW));
      // dots on drawn straight links (the blood's own route is not followed here), each phase's in its window
      const go = (pts: Vec3[], k: number, n: number, c: Vec3): StreamLane[] => Array.from({ length: n }, (_, i): StreamLane => {
        const line = resample(pts, STEP_DRAWN), c0 = at(k) + ((i + 0.5) / n) * 0.55 * (at(k + 1) - at(k)), c1 = c0 + 0.4 * (at(k + 1) - at(k));
        const cum = lens(line); return { points: line, times: cum.map((x) => x || 0), pulses: [[c0, Math.min(1, c1)]], train: 3, trail: 0.003, colors: [c] };
      }).filter((l) => (l.times?.[l.times.length - 1] ?? 0) > 0);
      const st = (name: string, c: Vec3, lanes: StreamLane[]): StreamTrack => ({ kind: 'stream', name, colors: [c], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, brightness: 1.4, lanes });
      tracks.push(st('B cells, made in the marrow, to the lymph nodes and spleen', C.b, [...go([marrow, spl], 0, 3, C.b), ...go([marrow, node], 0, 3, C.b), ...go([marrow, ing], 0, 2, C.b)]));
      tracks.push(st('T cell precursors to the thymus; few leave as T cells', C.t, [...go([marrow, thy], 1, 6, C.t), ...go([thy, angle, node], 1, 1, C.t)]));
      const loopL = [node, ...axil, angle, add(angle, [0.05, -0.15, 0.02]), node];
      tracks.push(st('Lymphocytes recirculating: blood, node, lymph, blood', C.mem, go(loopL, 5, 6, C.mem)));
      tracks.push({ kind: 'readout', items: [
        { label: 'Primary lymphoid organs', unit: '', text: 'bone marrow, thymus' }, { label: 'Secondary', unit: '', text: 'lymph nodes, spleen, tonsils and other nodules' },
        { label: 'Thymocytes that leave as T cells', unit: '%', text: String(THYMUS_SURVIVE_PCT) },
      ], note: 'OpenStax A&P 2e, 21.1 and 21.3. The routes are drawn as straight links.' });
      const phases: MotionPhase[] = [
        { at: 0, name: 'Bone marrow: B cells are made', text: 'Every blood cell, lymphocytes included, comes from stem cells in the red bone marrow. B cells develop and mature there, then leave in the blood for the secondary organs. The marrow is inside the bones, not in this view: the dots start at a drawn point.', frame: box([marrow, spl, node], 0.06), from: [0.2, 0.1, 1], deeper: 'µ:marrow' },
        { at: at(1), name: 'Thymus: T cells mature', text: `T cell precursors leave the marrow for the thymus. There they learn to recognise the body's own MHC (positive selection), and those that react against the body's own molecules are killed (negative selection): only ${THYMUS_SURVIVE_PCT} % leave as mature T cells. The thymus shrinks after puberty.`, frame: box([thy], 0.08), from: [0, 0.1, 1], deeper: 'µ:thymus' },
        { at: at(2), name: 'Lymph nodes: filters of the lymph', text: 'Nodes sit along the lymph vessels. B cells gather in the follicles of the outer cortex, T cells in the paracortex beneath them; lymph from the tissues brings antigen in by afferent vessels, and it leaves by efferent ones. This is where an immune response to the tissues starts.', frame: box([node, ...axil, ing], 0.06), from: [0.3, 0.1, 1], deeper: 'µ:lymphnode' },
        { at: at(3), name: 'Spleen: the filter of the blood', text: 'The spleen filters the blood itself. In its red pulp macrophages remove old red cells and microbes; in its white pulp T and B cells meet antigens carried in the blood.', frame: box([spl], 0.08), from: [0.6, 0.1, 0.8], deeper: 'µ:spleen' },
        { at: at(4), name: 'Tonsils and mucosal lymphoid tissue', text: 'Lymphoid nodules under the mucosa (the tonsils in the throat, Peyer\'s patches in the gut) sample what is breathed in and swallowed.', frame: box([ton], 0.07), from: [0.5, 0.1, 1] },
        { at: at(5), name: 'Lymphocytes recirculate', text: 'Naive lymphocytes travel round and round: from the blood into a node, through it, out in the efferent lymph and back to the blood, so that the rare cells able to recognise any one antigen pass through the node where it has arrived.', frame: routeBox, from: front, deeper: 'µ:whitecells' },
      ];
      states.push({ key: 'organs', name: 'Where immune cells come from', motion: {
        kind: 'schematic', seconds: 3 * 7 * 86400, shown, loop: true, uneven: true, span: 'A tour of the immune organs',
        scale: `Each phase is shown for ${TOUR_SHOWN_DRAWN} s. In life a B cell takes days to mature in the marrow, a T cell weeks in the thymus; a lymphocyte recirculates through a node in hours.`,
        note: 'Schematic: where lymphocytes are made, trained and meet antigen. The organs are the atlas\'s; the marrow is a drawn point (it is inside the bones), and every route is a drawn straight link.', phases, tracks,
      } });
    }
  }

  // ================================================================ 05 the response, step by step (for the quiz)
  {
    const starts = [0, 0.3, 1.5, MAC_PEAK1_H - 1, DC_LEAVE_DRAWN - 4, T_FIRST_DRAWN, B_FIRST_DRAWN, 5 * 24, 10 * 24], NP = starts.length;
    const at = (k: number) => (k / NP) * (1 - PHASE_REST_DRAWN);
    const map: Map = [...starts.map((h, k) => [h, at(k)] as [number, number]), [H02, 1]];
    const T = (h: number) => lin(map, h), H = (t: number) => lin(map, t, true);
    const tracks = response(T, H, H02, false);   // (phase by phase the hours are stretched unevenly, so the redness does not spread here: a delay would be read in stretched time)
    tracks.push({ kind: 'readout', items: [{ label: 'Since the cut', unit: 'h', values: sample((t) => H(t), N) }], note: 'Hours of life at each moment shown; each phase is shown for the same time, whatever its length in life.' });
    const names = ['The barrier is broken', 'Inflammation', 'Neutrophils arrive', 'Macrophages', 'Antigen to the node', 'T cells activated and multiply', 'B cells become plasma cells', 'Effector cells and antibodies return', 'Memory'];
    const texts = [
      'A cut breaks the skin, the first barrier of innate immunity, and bacteria enter. Cells already in the tissue (mast cells, macrophages) sense the damage and the microbes.',
      `Mast cells release histamine: the small vessels widen (redness, heat) and leak plasma (swelling), and nerve endings are stimulated (pain). In skin the site was red within ${RED_BY_H} h.`,
      `Neutrophils stick to the venule wall, squeeze through it and follow the chemical trail to the bacteria, which they engulf; they peaked at ${NEUT_PEAK_H} h and were over 90 % gone by ${NEUT_90_GONE_H} h.`,
      `Monocytes leave the blood and become macrophages that engulf microbes, debris and dead neutrophils (peaks at ${MAC_PEAK1_H} h and from ${MAC_RISE_H} h).`,
      'A dendritic cell takes up antigen at the site and carries it up the lymph to the draining lymph node, where it shows peptides on MHC to T cells.',
      'A naive helper (CD4) T cell whose receptor fits the peptide on MHC class II is activated and divides into a clone: clonal expansion. Killer (CD8) T cells are activated on MHC class I.',
      'A B cell that binds the antigen gets the second signal from a helper T cell of the clone; it divides, and its daughters become plasma cells that secrete antibody (IgM first) and memory B cells.',
      `Effector T cells and antibody leave the node by efferent lymph, enter the blood at the venous angle and reach the site. Plasmablasts in the blood peak at day ${PB_PEAK_D[0]}–${PB_PEAK_D[1]} (day ${RABIES_PRIMARY_D} after a first rabies vaccine); antibody appears after about ${LAG_D} days.`,
      'Once the antigen is cleared most effector cells die; long-lived memory T and B cells remain, so a second exposure gives a faster, larger response.',
    ];
    const frames: { frame: [Vec3, Vec3]; deeper?: string }[] = [
      { frame: cutBox, deeper: 'µ:skin' }, { frame: cutBox, deeper: 'µ:vessels' }, { frame: armBox, deeper: 'µ:blood' }, { frame: cutBox, deeper: 'µ:whitecells' },
      { frame: box([cut, node], 0.05), deeper: 'µ:lymphnode' }, { frame: nodeBox, deeper: 'µ:immunemol' }, { frame: nodeBox, deeper: 'µ:lymphnode' }, { frame: routeBox, deeper: 'µ:immunemol' }, { frame: nodeBox },
    ];
    const phases: MotionPhase[] = names.map((name, k) => ({ at: at(k), name, text: texts[k], from: front, ...frames[k] }));
    states.push({ key: 'phases', name: 'The response, step by step', motion: {
      kind: 'schematic', seconds: H02 * 3600, shown: (NP * PHASE_SHOWN_DRAWN) / (1 - PHASE_REST_DRAWN), loop: false, uneven: true, span: 'Two weeks after a cut, step by step',
      scale: `Each of the ${NP} phases is shown for ${PHASE_SHOWN_DRAWN} s whatever its length in life: the first four together last about a day, the last ones days each (the readout gives the hours).`,
      note: `Schematic: the innate and the adaptive response one step at a time, for the quiz. The hours of the first phases were measured after killed bacteria were injected into forearm skin (Motwani et al. 2016), not after a cut. ${shared}`, phases, tracks,
    } });
  }
  return states;
}

export const immune: BodyMotion = {
  key: 'immune', title: 'The immune response',
  study: ['immune'], organs: [],
  // the skin of the forearm (the cut), the arm's vessels (the blood route; the cardiovascular file) and the nodes
  needs: ['Lymph node', 'Anterior region of forearm', 'Ulnar artery', 'Brachial artery', 'Basilic vein', 'Internal jugular vein', 'Left subclavian vein'],
  build,
};
