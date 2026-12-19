/**
 * Air in and out of the airway, for the breathing motion (breathing.ts): dots of air come in at the nostrils or the
 * lips, through the nasal cavity (or the mouth), the pharynx, the larynx, the trachea and the bronchi, into the lungs,
 * and out again, moved by the same volume curve that moves the chest. Cyan is fresh air (oxygen-rich), amber air that
 * has been in the alveoli (carbon dioxide-rich).
 *
 * SCHEMATIC in its mapping, COMPUTED in its timing. Each dot is a parcel of air fixed in a column that moves to and fro
 * as plug flow: its place is its place at the start plus the volume breathed in since (the spirogram's own curve), laid
 * along the line so that the drawn airway (from the opening to the end of a segmental bronchus) holds the anatomical
 * dead space, a drawn stretch beyond it stands for the alveoli, and a drawn stretch outside the face for the air about
 * to be breathed in. So the air in the trachea at the end of an expiration is alveolar air, and is the first to go back
 * in; the last 150 mL breathed in never reaches the alveoli and comes out unchanged. Real air mixes in the alveoli and
 * divides among some 23 generations of branches: here each line of dots is drawn as if the whole breath ran along it.
 *
 * Lines: the nasal cavity, trachea and bronchi are centre lines of this body's meshes (paths.ts). The pharynx is drawn
 * through landmarks measured on this body (the back of the nasal cavity, the epiglottis, the larynx). The mouth is drawn from between the front teeth, over the tongue, to the oropharynx.
 */
import type { Curve, StreamLane, StreamTrack, Vec3 } from '../motionspec.ts';
import type { BodyCtx } from './index.ts';
import { farthest, middle, pointsOf, resample, route, tubeLine } from './paths.ts';

/** Anatomical dead space. measured: about 150 mL a breath (Omole, Launico and Coppola, Physiology, Lung Dead Space, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK482501/), as in breathing.ts */
const DEAD_SPACE = 0.15;
/** Atmospheric and alveolar air. measured: O₂ 20.9 % (158.8 mmHg) and CO₂ 0.04 % (0.3 mmHg) in the atmosphere; O₂ 13.7 % (104 mmHg) and CO₂ 5.2 % (40 mmHg) in the alveoli; water vapour 3.0 against 47 mmHg (OpenStax Anatomy and Physiology 2e, 22.4, tables 22.2 and 22.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/22-4-gas-exchange) */
export const AIR = { o2: 20.9, co2: 0.04, po2: 158.8, pco2: 0.3, alvO2: 13.7, alvCO2: 5.2, alvPO2: 104, alvPCO2: 40, h2o: 3.0, alvH2O: 47 };
/** In exercise people switch from the nose to the nose and mouth. seen in a search result only (the abstract of Niinimaa, Cole, Mintz and Shephard, Respiration Physiology 1980/81, PubMed 7244427, which could not be opened): those who switched did so at a minute ventilation of 35.3 ± 10.8 L/min, and the nose then carried 57 % of it */
export const SWITCH_LPM = 35;
/** How far outside the face the air about to come in is drawn, and how far into the lung beyond a segmental bronchus the alveoli are: metres. Drawn */
const OUT_DRAWN = 0.05, ALV_DRAWN = 0.035;
/** The volume of air the stretch outside the face stands for, and the stretch beyond the bronchi: litres. Drawn (the column goes on beyond both: a dot leaving one end is the next parcel at the other) */
const OUT_VOL_DRAWN = 0.3, ALV_VOL_DRAWN = 0.3;
/** Dots: about this many across the dead space of each line, and at most this many in all. Drawn */
const PER_DEAD_SPACE_DRAWN = 9, MAX_DOTS_DRAWN = 2400;
const FRESH: Vec3 = [0.5, 0.92, 1], USED: Vec3 = [1, 0.62, 0.16];
/** How many airways of each kind the breath divides among, so that the total cross-section at a place is this body's measured
 *  section of the branch the line follows times their number: 1 trachea, 2 main bronchi (the right's intermediate bronchus
 *  taken with them), 5 lobar bronchi (3 right, 2 left), 18 segmental bronchi (10 right, 8 left: "Anatomy, Thorax, Lungs",
 *  StatPearls, https://www.ncbi.nlm.nih.gov/books/NBK470197/, seen in a search result only; some count 9 or 10 on the left).
 *  The speed of the air along a line is then the flow over that total section: v = Q / A, as for the blood */
const AIRWAYS = (tube: string) => /segmental/i.test(tube) ? 18 : /lobar/i.test(tube) ? 5 : /main bronchus|Intermediate/i.test(tube) ? 2 : 1;

/** Total cross-section of all the airways of one generation, m²: Weibel's symmetric model (Weibel 1963, "Morphometry of the
 *  Human Lung"), as tabulated in Zarei et al. 2013, J Non-Equilib Thermodyn 38:119: trachea (generation 0) 2.54 cm²,
 *  generation 3 1.97 cm². Main (1) and lobar (2) bronchi are interpolated between those two (_DRAWN). The section hardly
 *  changes down to the segmental bronchi, so the air hardly slows there; it slows sharply only in the small airways beyond */
const WEIBEL_G0_CM2 = 2.54, WEIBEL_G3_CM2 = 1.97;
const WEIBEL_TOTAL_M2 = (tube: string) => {
  const g = AIRWAYS(tube) === 18 ? 3 : AIRWAYS(tube) === 5 ? 2 : AIRWAYS(tube) === 2 ? 1 : 0;
  return (WEIBEL_G0_CM2 + (WEIBEL_G3_CM2 - WEIBEL_G0_CM2) * g / 3) * 1e-4;
};

/** the bronchi followed, trachea outwards: one line for each, to the tip of a segmental bronchus */
const BRANCHES: string[][] = [
  ['Right main bronchus', 'Right superior lobar bronchus', 'Apical segmental bronchus of right lung (BI)'],
  ['Right main bronchus', 'Right superior lobar bronchus', 'Anterior segmental bronchus of right lung (BIII)'],
  ['Right main bronchus', 'Intermediate bronchus', 'Middle lobar bronchus', 'Lateral segmental bronchus of right lung (BIV)'],
  ['Right main bronchus', 'Intermediate bronchus', 'Right inferior lobar bronchus', 'Superior segmental bronchus of right lung (BVI)'],
  ['Right main bronchus', 'Intermediate bronchus', 'Right inferior lobar bronchus', 'Lateral basal segmental bronchus of right lung (BIX)'],
  ['Left main bronchus', 'Left superior lobar bronchus', 'Apicoposterior segmental bronchus of left lung (BI+BII)'],
  ['Left main bronchus', 'Left superior lobar bronchus', 'Superior lingular segmental bronchus of left lung (BIV)'],
  ['Left main bronchus', 'Left inferior lobar bronchus', 'Superior segmental bronchus of left lung (BVI)'],
  ['Left main bronchus', 'Left inferior lobar bronchus', 'Lateral basal segmental bronchus of left lung (BIX)'],
];

export type Opening = 'nose' | 'mouth';
export interface Airway {
  /** from each opening (outside the face first) to the top of the trachea */
  upper: { opening: Opening; side: string; pts: Vec3[]; outside: number }[];
  /** from the top of the trachea to the tip of each segmental bronchus and on into the lung (the last `alv` points beyond the bronchus) */
  lower: { pts: Vec3[]; alv: number; area: number[] }[];
  /** the pharynx is drawn through landmarks (always, now: kept for the note) */
  drawnPharynx: boolean;
}
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const len = (p: Vec3[]) => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(...sub(p[i], p[i - 1])); return L; };
/** the points of P with x on one side (+1 left, −1 right) */
const side = (P: Float32Array, s: number) => { const out: number[] = []; for (let i = 0; i < P.length; i += 3) if (P[i] * s > 0.0015) out.push(P[i], P[i + 1], P[i + 2]); return Float32Array.from(out); };
/** the middle of the share of points for which `score` is least */
function extreme(P: Float32Array, score: (p: Vec3) => number, share = 0.1): Vec3 {
  const n = P.length / 3, idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => score([P[a * 3], P[a * 3 + 1], P[a * 3 + 2]]) - score([P[b * 3], P[b * 3 + 1], P[b * 3 + 2]])).slice(0, Math.max(1, Math.floor(n * share)));
  const c: Vec3 = [0, 0, 0]; for (const i of idx) { c[0] += P[i * 3] / idx.length; c[1] += P[i * 3 + 1] / idx.length; c[2] += P[i * 3 + 2] / idx.length; } return c;
}

export function measureAirway(ctx: BodyCtx): Airway | null {
  const pts = pointsOf(ctx, 4000), has = (r: string) => pts(r).length >= 9;
  if (!has('Trachea') || !has('Mucosa of nasal cavity')) return null;
  // ---- the larynx and the top of the trachea
  const trachea = pts('Trachea'), top = extreme(trachea, (p) => -p[1], 0.05);
  const thyroid = has('Thyroid cartilage') ? middle(pts('Thyroid cartilage')) : add(top, [0, 0.02, 0.005]);
  const cricoid = has('Cricoid cartilage') ? middle(pts('Cricoid cartilage')) : add(top, [0, 0.01, 0]);
  const larynx: Vec3 = [0, (thyroid[1] + cricoid[1]) / 2 + 0.006, cricoid[2]];          // (between the vocal folds: the thyroid's height, behind its prominence)
  const epi = has('Epiglottis') ? middle(pts('Epiglottis')) : add(larynx, [0, 0.025, 0]);
  const inlet: Vec3 = [0, epi[1] - 0.004, epi[2] - 0.008];                                // the laryngeal inlet, just behind the epiglottis (drawn)
  // ---- the nasal cavity, each side: from the front of the mucosa to its back (the choana)
  const mucosa = pts('Mucosa of nasal cavity');
  const nose = ([['l', 1], ['r', -1]] as const).map(([s, sign]) => {
    const half = side(mucosa, sign);
    const front = extreme(half, (p) => -p[2], 0.04), back = farthest(half, front);
    const tl = tubeLine(half, front, back);
    const alar = pts(`Major alar cartilage@${s}`);
    const nostril = alar.length >= 9 ? extreme(alar, (p) => p[1] - 0.3 * p[2], 0.15) : add(front, [0, -0.01, 0.01]);
    return { s, nostril, line: tl ? tl.pts : [front, back] };
  });
  const choana = mul(add(nose[0].line[nose[0].line.length - 1], nose[1].line[nose[1].line.length - 1]), 0.5);
  // ---- the pharynx, drawn through landmarks (the digestive system's pharynx is not loaded in the respiratory view, and the
  // line must not depend on what happens to have been loaded): down from just behind the back of the nasal cavity to the
  // laryngeal inlet, the oropharynx between them
  const naso: Vec3 = [0, choana[1] - 0.008, choana[2] - 0.012];
  const oro: Vec3 = [0, (naso[1] + inlet[1]) / 2, (naso[2] + inlet[2]) / 2 - 0.003];
  const pharynx: Vec3[] = [choana, naso, oro, inlet], drawnPharynx = true;
  const throat = [...pharynx, larynx, top];
  // ---- the mouth: from between the front teeth over the tongue to the oropharynx
  const upperI = pts('Upper medial incisor'), lowerI = pts('Lower medial incisor');
  const oroIdx = Math.max(1, Math.floor(pharynx.length / 2)), oroPt = pharynx[oroIdx];
  let mouth: Vec3[] | null = null;
  if (upperI.length >= 9 && lowerI.length >= 9) {
    const u = extreme(upperI, (p) => p[1], 0.1), l = extreme(lowerI, (p) => -p[1], 0.1);
    const lips: Vec3 = [0, (u[1] + l[1]) / 2, Math.max(u[2], l[2]) + 0.008];               // the lips, just in front of the teeth (drawn)
    const palate: Vec3 = [0, lips[1] + 0.006, (lips[2] + oroPt[2]) / 2];                     // over the tongue, under the palate (drawn)
    mouth = [lips, add(lips, [0, 0, -0.012]), palate, ...pharynx.slice(oroIdx), larynx, top];
  }
  const upper: Airway['upper'] = [];
  const outside = (open: Vec3, next: Vec3) => add(open, mul(unit(sub(open, next)), OUT_DRAWN));
  for (const n of nose) {
    const way = [n.nostril, ...n.line, ...throat], out = outside(n.nostril, n.line[Math.min(2, n.line.length - 1)]);
    upper.push({ opening: 'nose', side: n.s, pts: resample([out, ...way], 0.004), outside: 0 });
  }
  if (mouth) { const out = outside(mouth[0], mouth[1]); upper.push({ opening: 'mouth', side: 'm', pts: resample([out, ...mouth], 0.004), outside: 0 }); }
  // where the outside ends on each (the opening): the first point at or past the outside stretch's length
  for (const u of upper) { let L = 0, k = 0; while (k < u.pts.length - 1 && L < OUT_DRAWN - 1e-4) { L += Math.hypot(...sub(u.pts[k + 1], u.pts[k])); k++; } u.outside = k; }
  // ---- the trachea and the bronchi, each line on into the lung
  const lower: Airway['lower'] = [];
  for (const b of BRANCHES) {
    const steps = ['Trachea', 'Trachea', ...b];
    const r = route(pts, [{ at: top }, { tube: 'Trachea' }, ...b.map((tube) => ({ tube }))]);
    if (!r || r.pts.length < 3) continue;
    const p = r.pts, end = p[p.length - 1], dir = unit(sub(end, p[Math.max(0, p.length - 6)]));
    const beyond = resample([end, add(end, mul(dir, ALV_DRAWN))], 0.004).slice(1);
    // the total cross-section the breath passes at each point (m²): the branch's measured radius, times how many such branches
    // (the total section by airway generation from Weibel's model, not this body's mesh radii times the count: the meshes'
    // segmental bronchi are too narrow for that product to be right, and in life the total section hardly changes to here)
    const area = r.pts.map((_, i) => WEIBEL_TOTAL_M2(steps[r.step[i]] ?? 'Trachea'));
    for (let i = 0; i < area.length; i++) if (!(area[i] > 0)) { let j = i; while (j < area.length && !(area[j] > 0)) j++; area[i] = j < area.length ? area[j] : i ? area[i - 1] : 0; }
    const sm = area.map((_, i) => { let a = 0, n = 0; for (let k = Math.max(0, i - 3); k <= Math.min(area.length - 1, i + 3); k++) { a += area[k]; n++; } return a / n; });
    lower.push({ pts: [...p, ...beyond], alv: beyond.length, area: [...sm, ...beyond.map(() => sm[sm.length - 1] || 0)] });
  }
  if (!lower.length || !upper.length) return null;
  return { upper, lower, drawnPharynx };
}

/**
 * The stream of air for one state: lines from the chosen openings to every branch, dots fixed in the moving column.
 * `V` is the lung volume over the cycle (litres), as the spirogram draws it.
 */
export function airflowTrack(A: Airway, V: Curve, open: Opening[]): StreamTrack | null {
  const ups = A.upper.filter((u) => open.includes(u.opening));
  if (!ups.length) return null;
  const v0 = V[0];
  // the volumes the line stands for: air outside the face, the dead space (the drawn airway), air in the alveoli
  const out = OUT_VOL_DRAWN, alv = ALV_VOL_DRAWN, total = out + DEAD_SPACE + alv;
  const lanes: StreamLane[] = [], n = ups.length * A.lower.length;
  const per = Math.max(8, Math.min(Math.ceil((total / DEAD_SPACE) * PER_DEAD_SPACE_DRAWN), Math.floor(MAX_DOTS_DRAWN / n)));
  for (const u of ups) for (const l of A.lower) {
    const pts = [...u.pts, ...l.pts.slice(1)], k0 = u.outside, k1 = pts.length - 1 - l.alv;
    // the share of the line at each point: outside, airway and alveoli each by length within its own volume
    // (within the airway, by volume: each stretch's length times the total cross-section there, so that the air goes as
    // fast as flow over that section; the upper airway, from the opening to the trachea, is given the trachea's section)
    const trA = l.area[0] || 1, A = [...u.pts.map(() => trA), ...l.area.slice(1)];
    const cum = [0]; for (let i = 1; i < pts.length; i++) { const ds = Math.hypot(...sub(pts[i], pts[i - 1])); cum.push(cum[i - 1] + (i > k0 && i <= k1 ? ds * ((A[i] + A[i - 1]) / 2) / trA : ds)); }
    const f0 = out / total, f1 = (out + DEAD_SPACE) / total;
    const marks = cum.map((c, i) => (i <= k0 ? (f0 * c) / (cum[k0] || 1) : i <= k1 ? f0 + ((f1 - f0) * (c - cum[k0])) / (cum[k1] - cum[k0] || 1) : f1 + ((1 - f1) * (c - cum[k1])) / (cum[pts.length - 1] - cum[k1] || 1)));
    marks[marks.length - 1] = 1;
    for (let i = 1; i < marks.length; i++) if (marks[i] < marks[i - 1]) marks[i] = marks[i - 1];
    lanes.push({ points: pts, marks, shift: V.map((v) => (v - v0) / total), count: per, span: [0, 1], turn: f1 + 0.02, inside: f0, wrap: true, colors: [FRESH, USED], spread: 0.0015 });
  }
  return { kind: 'stream', name: 'Air: cyan fresh (O₂-rich), amber from the alveoli (CO₂-rich)', colors: [FRESH, USED], radius: 0.0018, minPx: 2.5, lanes };
}
/** a sentence for the note: what is measured and what is drawn in the air's path and motion */
export function airflowNote(A: Airway) {
  return ` Air (schematic in its mapping, timed by the volume curve): dots of air move as plug flow along lines through the nostrils or lips, ${A.drawnPharynx ? 'a pharynx drawn through landmarks of this body' : 'the pharynx'}, the larynx, the trachea and nine segmental bronchi (centre lines of this body's meshes); the drawn airway stands for the whole ${DEAD_SPACE * 1000} mL dead space (in life the conducting airways run on past the segmental bronchi for some twelve more generations, to the terminal bronchioles, which are not drawn), a 5 cm stretch outside the face and a 3.5 cm stretch beyond each bronchus stand for ${OUT_VOL_DRAWN * 1000} mL of air each (outside, and in the alveoli), and every line carries the whole breath. Real air divides among many more branches and mixes in the alveoli.${speedNote(A)}`;
}
/** how much slower the air goes at the end of the segmental bronchi than in the trachea, on this body */
function speedNote(A: Airway) {
  const r = A.lower.map((l) => { const a0 = l.area[0], a1 = l.area[l.area.length - 1 - l.alv]; return a0 > 0 && a1 > 0 ? a1 / a0 : NaN; }).filter(Number.isFinite);
  const m = r.length ? r.reduce((a, v) => a + v, 0) / r.length : NaN;
  return ` Along the airway the air goes as fast as the flow over the total cross-section of all the airways of that generation (Weibel's model: 2.54 cm² at the trachea, about 2.0 cm² at the segmental bronchi${Number.isFinite(m) ? `, so the air there moves at about ${(1 / m).toFixed(1)} times its tracheal speed` : ''}); it slows sharply only in the small airways beyond, where the total section grows to hundreds of cm², and it is near standstill in the alveoli. The nose, pharynx and larynx are given the trachea's section (drawn), though the nose is narrower and its air faster.`;
}
void len;
