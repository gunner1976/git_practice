/**
 * Lymph, on the whole body (the Lymphatic view): the fluid that leaks out of the blood capillaries and is not taken
 * back is gathered by lymphatic capillaries, carried up collecting vessels with valves, filtered by the nodes, gathered
 * into trunks and the cisterna chyli, and returned to the blood by the thoracic duct at the left venous angle (the
 * junction of the left internal jugular and subclavian veins), or, from the right upper body, by the right lymphatic
 * duct at the right venous angle. Four states:
 *   01 Lymph back to the blood     the whole body, speeded up, at the measured speed of lymph in the limbs.
 *   02 Muscle pump and breathing   real time: the body walks (./gait.ts, with the limb bones loaded faintly), and lymph in
 *                                  the legs moves when the calf squeezes it (timed by the calf's recorded EMG), the
 *                                  thoracic duct when the chest draws in a breath; the valves stop it going back between.
 *   03 Chyle after a fatty meal    milky lymph from the gut's lacteals by the mesenteric nodes to the cisterna chyli.
 *   04 Lymph, phase by phase       one packet from a foot to the left venous angle, for the quiz.
 *
 * What is the atlas's and what is drawn: the atlas has the lymph nodes (in their groups) and the veins, but no lymph
 * vessels, no thoracic duct and no cisterna chyli. So every lymph line is DRAWN: in the limbs alongside the great
 * saphenous and basilic veins, which the superficial collecting vessels accompany (centre lines of the veins, moved a
 * drawn few millimetres to one side), and from node group to node group as straight links between their middles (the
 * groups are the atlas's, in the textbook's order of drainage); the cisterna chyli is a drawn point behind and to the
 * right of the abdominal aorta at its upper end; the thoracic duct is drawn halfway between the thoracic aorta and the
 * azygos vein (where it lies in the posterior mediastinum), then over to the left venous angle. The venous angles are
 * measured: where the atlas's internal jugular and subclavian veins meet.
 * Every number is a constant below with its source; a drawing choice ends in _DRAWN. Sources opened for this file:
 *   OpenStax Anatomy and Physiology 2e (Rice University, CC BY-NC-SA 4.0; cited for facts only), 21.1;
 *   Rasmussen et al. 2010, Transl Oncol 3:362 (lymph speed and pulses in the limbs of 24 healthy people; full text);
 *   breathing rate and stride time as in breathing.ts (OpenStax 22.3) and gaitdata.ts (Fukuchi et al. 2018).
 * The guide is in the README ("Motion of the body: lymph").
 */
import { sample, type Curve, type DeformTrack, type Motion, type MotionPhase, type StreamLane, type Track, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { dist, junction, middle, nearest, pointsOf, resample, route, STEP_DRAWN } from './paths.ts';
import { FUKUCHI } from './gaitdata.ts';
import { calfLevel, strideTracks, walker } from './gait.ts';

// ---------------------------------------------------------------- volumes and speeds
/** Fluid filtered and returned. measured: "In humans, 20 liters of plasma is released into the interstitial space of the tissues each day due to capillary filtration. Of this, 17 liters is reabsorbed directly by the blood vessels"; the remaining three litres are returned by the lymphatic system; "Humans have about 500–600 lymph nodes"; lymph "is forced through the vessels by the movements of the body", skeletal muscle and breathing; one-way valves; the right lymphatic duct "receives lymph from only the upper right side of the body"; the ducts return lymph "at the junction of the jugular and subclavian veins"; lacteals take up dietary lipids as chyle (OpenStax A&P 2e, 21.1 Anatomy of the Lymphatic and Immune Systems; https://openstax.org/books/anatomy-and-physiology-2e/pages/21-1-anatomy-of-the-lymphatic-and-immune-systems) */
const FILTERED_L = 20, REABSORBED_L = 17, LYMPH_L = FILTERED_L - REABSORBED_L, NODES = '500–600';
/** Lymph in the superficial vessels of healthy limbs, imaged by near-infrared fluorescence after an injection of indocyanine green: apparent speed "0.8 ± 0.4 cm/sec" in the arms and "0.9 ± 0.7 cm/sec" in the legs; packets propelled "1.3 ± 1.2" a minute in the arms and "0.4 ± 0.3" in the legs (24 healthy volunteers, lying still) (Rasmussen et al. 2010, Transl Oncol 3:362, "Human lymphatic architecture and dynamic transport imaged using near-infrared fluorescence"; https://pmc.ncbi.nlm.nih.gov/articles/PMC3000461) */
const V_ARM = 0.008, V_LEG = 0.009, PULSES_ARM = 1.3, PULSES_LEG = 0.4;
/** The speed in the trunks and the thoracic duct, m/s. Drawn: no measurement was found; the legs' speed is used */
const V_TRUNK_DRAWN = V_LEG;
/** How long lymph is held in each node group as it percolates through the sinuses, s of life. Drawn: no measurement was found */
const NODE_S_DRAWN = 8;
/** Breaths a minute at rest. measured: 12 to 18 in adults (OpenStax A&P 2e, 22.3; as in breathing.ts). Here one breath is four strides long, 14.0 a minute (men) or 14.6 (women), inside that range */
const BREATH_RANGE = '12–18';
/** Inspiration to expiration in time, 1 to 2 (as in breathing.ts: Addison et al. 2024) */
const I_SHARE = 1 / 3;
/** A stride at comfortable speed, s, of young men or women (Fukuchi et al. 2018; gaitdata.ts) */
const strideOf = (sex: 'm' | 'f') => FUKUCHI[sex].comfortable.stride[0];
/** When in the stride the calf squeezes hardest: around push-off, the share of the stride from the heel strike; and how long the squeeze lasts. Drawn (push-off precedes the toe off at 0.62 of the stride: gaitdata.ts); used only where the body cannot walk (its limb bones not loaded): otherwise the squeeze follows the calf's recorded EMG */
const SQUEEZE_AT_DRAWN = 0.5, SQUEEZE_SHARE_DRAWN = 0.2;
/** The walking body's curves in the muscle-pump state: samples over its four strides */
const WALK_N = 256;
/** Between pushes, lymph still creeps at this share of the push's speed. Drawn: the valves stop it going back */
const CREEP_DRAWN = 0.08;
/** How much faster than life states 01 and 03 play. Drawn */
const FAST_DRAWN = 5;
/** Phase by phase: how long each phase is shown (s), the quiet share at the end of the loop, and the life given to the stretches not timed there (s). Drawn */
const PHASE_SHOWN_DRAWN = 3.5, PHASE_REST_DRAWN = 0.06, UNTIMED_S_DRAWN = 60;
/** The whole-body states show this much of life, s. Drawn */
const WHOLE_S_DRAWN = 60;

// ---------------------------------------------------------------- drawn geometry
/** How far the lymph line runs beside the vein it accompanies, metres (forwards). Drawn */
export const BESIDE_VEIN_DRAWN = 0.006;
/** The cisterna chyli: this far below the top of the abdominal aorta, to its right (−x) and behind (−z), metres. Drawn (it lies at L1–L2, behind and right of the aorta) */
const CISTERNA_DRAWN = { below: 0.03, right: 0.012, behind: 0.014 };
/** Where the thoracic duct leaves the aorta's side and crosses to the left venous angle: this far below the top of the descending thoracic aorta, metres. Drawn */
const DUCT_CROSS_DRAWN = 0.02;

// ---------------------------------------------------------------- colours
const LYMPH: Vec3 = [0.55, 1, 0.7], CHYLE: Vec3 = [1, 1, 0.9];
const GLOW: [number, number, number] = [0.55, 1, 0.7], VEIN: [number, number, number] = [0.35, 0.5, 1];
/** dots' radius (metres) and least size on screen. Drawn */
const DOT_DRAWN = 0.0035, DOT_PX_DRAWN = 4;

type Side = 'l' | 'r';
const N = 400;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a || 1)); return u * u * (3 - 2 * u); };
const fmt = (v: number, d = 0) => v.toFixed(d);
const box = (pts: Vec3[], pad: number): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };
const rgbaOf = (f: (t: number) => number[], n = 64): [number, number, number, number][] => Array.from({ length: n }, (_, k) => f(k / (n - 1)) as [number, number, number, number]);

/** a path of lymph: stretches conducted at a speed, and holds at a node */
interface Stretch { pts: Vec3[]; v?: number; hold?: number }
interface Path { pts: Vec3[]; times: number[]; node: number[] }
function timed(stretches: Stretch[]): Path {
  const pts: Vec3[] = [], times: number[] = [], node: number[] = [];
  let now = 0;
  for (const s of stretches) {
    if (!s.pts.length) continue;
    if (s.hold !== undefined) { const p = s.pts[0]; if (!pts.length) { pts.push(p); times.push(now); } now += s.hold; pts.push(p); times.push(now); node.push(now); continue; }
    for (let i = 0; i < s.pts.length; i++) {
      const p = s.pts[i];
      if (pts.length) { const d = dist(p, pts[pts.length - 1]); if (d < 1e-6) continue; now += d / (s.v ?? V_TRUNK_DRAWN); }
      pts.push(p); times.push(now);
    }
  }
  return { pts, times, node };
}

function build(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 6000), has = (ref: string) => P(ref).length >= 6, mid = (ref: string) => middle(P(ref));
  const needed = ['Internal jugular vein@l', 'Left subclavian vein', 'Internal jugular vein@r', 'Right subclavian vein', 'Thoracic aorta', 'Abdominal aorta'];
  if (!needed.every(has)) return null;
  const lowest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] < Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const highest = (Q: Float32Array): Vec3 => { let k = 0; for (let i = 3; i < Q.length; i += 3) if (Q[i + 1] > Q[k + 1]) k = i; return [Q[k], Q[k + 1], Q[k + 2]]; };
  const drawn = (...q: Vec3[]): Vec3[] => resample(q, STEP_DRAWN);
  /** the middles of the node groups that are loaded, in order */
  const nodes = (refs: string[]) => refs.filter(has).map(mid);
  /** a vein's centre line from its lowest point to the point nearest `to`, moved a drawn few millimetres forwards */
  const beside = (ref: string, to: Vec3): Vec3[] => {
    if (!has(ref)) return [];
    const Q = P(ref), r = route(P, [{ at: lowest(Q) }, { tube: ref }, { at: nearest(Q, to) }]);
    return (r?.pts ?? []).map((p) => [p[0], p[1], p[2] + BESIDE_VEIN_DRAWN] as Vec3);
  };
  const angle = { l: junction(P('Internal jugular vein@l'), P('Left subclavian vein')), r: junction(P('Internal jugular vein@r'), P('Right subclavian vein')) };

  // ---- the cisterna chyli and the thoracic duct (drawn)
  const abd = P('Abdominal aorta'), abdTop = highest(abd);
  const aortaAt = (Q: Float32Array, y: number): Vec3 => { let sx = 0, sz = 0, n = 0; for (let i = 0; i < Q.length; i += 3) if (Math.abs(Q[i + 1] - y) < 0.006) { sx += Q[i]; sz += Q[i + 2]; n++; } return n ? [sx / n, y, sz / n] : nearest(Q, [middle(Q)[0], y, middle(Q)[2]]); };
  const cAt = aortaAt(abd, abdTop[1] - CISTERNA_DRAWN.below);
  const cisterna: Vec3 = [cAt[0] - CISTERNA_DRAWN.right, cAt[1], cAt[2] - CISTERNA_DRAWN.behind];
  const tho = P('Thoracic aorta'), thoTop = highest(tho)[1], azy = has('Azygos vein') ? P('Azygos vein') : null;
  const yCross = thoTop - DUCT_CROSS_DRAWN, duct: Vec3[] = [cisterna];
  for (let y = cisterna[1] + 0.02; y < yCross; y += 0.015) {
    const A = aortaAt(y < lowest(tho)[1] ? abd : tho, y), Z = azy && y > lowest(azy)[1] && y < highest(azy)[1] ? aortaAt(azy, y) : [A[0] - 0.02, y, A[2] - 0.01] as Vec3;
    duct.push([(A[0] + Z[0]) / 2, y, (A[2] + Z[2]) / 2 - 0.004]);
  }
  const ductTop = duct[duct.length - 1];
  duct.push([(ductTop[0] + angle.l[0]) / 2, (ductTop[1] + angle.l[1]) / 2 + 0.01, ductTop[2]], [angle.l[0] - 0.004, angle.l[1] + 0.018, angle.l[2] - 0.008], angle.l);
  const ductLine = resample(duct, STEP_DRAWN);

  // ---- the routes
  const leg = (s: Side): Stretch[] => {
    const ing = nodes([`Superomedial superficial inguinal nodes@${s}`])[0] ?? mid(`Inferior superficial inguinal nodes@${s}`);
    const up = beside(`Great saphenous vein@${s}`, ing);
    const chain = [ing, ...nodes([`Proximal deep inguinal node@${s}`, `Medial external iliac nodes@${s}`, 'Intermediate common iliac nodes', 'Lateral aortic nodes']), cisterna];
    return [{ pts: up, v: V_LEG }, ...chain.flatMap((p, i): Stretch[] => [{ pts: drawn(i ? chain[i - 1] : up[up.length - 1] ?? p, p), v: i < 3 ? V_LEG : V_TRUNK_DRAWN }, ...(i < chain.length - 1 ? [{ pts: [p], hold: NODE_S_DRAWN }] : [])])];
  };
  const arm = (s: Side): Stretch[] => {
    const cub = nodes([`Cubital nodes@${s}`, `Supratrochlear nodes@${s}`])[0] ?? mid(`Lateral axillary nodes@${s}`);
    const up = beside(`Basilic vein@${s}`, cub);
    const chain = [cub, ...nodes([`Lateral axillary nodes@${s}`, `Central axillary nodes@${s}`, `Apical axillary nodes@${s}`]), angle[s]];
    return [{ pts: up, v: V_ARM }, ...chain.flatMap((p, i): Stretch[] => [{ pts: drawn(i ? chain[i - 1] : up[up.length - 1] ?? p, p), v: V_ARM }, ...(i < chain.length - 1 ? [{ pts: [p], hold: NODE_S_DRAWN }] : [])])];
  };
  const head = (s: Side): Stretch[] => {
    const chain = [...nodes([`Submandibular nodes@${s}`, `Jugulodigastric node@${s}`, `Inferior deep lateral cervical nodes@${s}`]), angle[s]];
    return chain.length < 2 ? [] : chain.slice(1).flatMap((p, i): Stretch[] => [{ pts: [chain[i]], hold: NODE_S_DRAWN }, { pts: drawn(chain[i], p), v: V_TRUNK_DRAWN }]);
  };
  const chest = (): Stretch[] => {
    const chain = [...nodes(['Inferior tracheobronchial nodes', 'Superior tracheobronchial nodes', 'Paratracheal thoracic nodes']), angle.r];
    return chain.length < 2 ? [] : chain.slice(1).flatMap((p, i): Stretch[] => [{ pts: [chain[i]], hold: NODE_S_DRAWN }, { pts: drawn(chain[i], p), v: V_TRUNK_DRAWN }]);
  };
  const gut = (): Stretch[] => {
    const chain = [...nodes(['Juxta-intestinal mesenteric nodes', 'Central superior mesenteric nodes', 'Pre-aortic nodes']), cisterna];
    return chain.length < 2 ? [] : chain.slice(1).flatMap((p, i): Stretch[] => [{ pts: [chain[i]], hold: NODE_S_DRAWN }, { pts: drawn(chain[i], p), v: V_TRUNK_DRAWN }]);
  };
  const up = (s: Stretch[]): Stretch[] => [...s, { pts: ductLine, v: V_TRUNK_DRAWN }];
  const paths = {
    legL: timed(up(leg('l'))), legR: timed(up(leg('r'))), armL: timed(arm('l')), armR: timed(arm('r')),
    headL: timed(head('l')), headR: timed(head('r')), chest: timed(chest()), gut: timed(up(gut())),
  };
  const ok = (p: Path) => p.pts.length >= 2 && p.times[p.times.length - 1] > 0;
  if (!ok(paths.legL) || !ok(paths.armL)) return null;
  const ductLen = ductLine.reduce((a, p, i) => (i ? a + dist(p, ductLine[i - 1]) : 0), 0);
  const lenOf = (p: Path) => p.pts.reduce((a, q, i) => (i ? a + dist(q, p.pts[i - 1]) : 0), 0);
  const streamOf = (p: Path, colour: Vec3, rate = 0.12, speed?: Curve): StreamLane | null => (ok(p) ? { points: p.pts, times: p.times, rate, colors: [colour], spread: 0.002, ...(speed ? { speed } : {}) } : null);
  const lanes = (list: (StreamLane | null)[]) => list.filter((x): x is StreamLane => !!x);
  const colourTrack = (part: string, colors: [number, number, number, number][], glow = 0.5): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: [0, 0, 0], colors, glow });
  const lymphMlMin = (LYMPH_L * 1000) / 1440;
  const shared = 'The atlas has the lymph nodes and the veins but no lymph vessels: every lymph line is drawn, beside the great saphenous and basilic veins in the limbs (which the superficial vessels accompany), then as straight links between the middles of the atlas\'s node groups in the order lymph drains through them; the cisterna chyli is a drawn point behind and right of the aorta, and the thoracic duct is drawn halfway between the aorta and the azygos vein, then over to the left venous angle, where the atlas\'s internal jugular and subclavian veins meet. A dot stands for a little lymph, drawn far larger than a cell; the dots wait in each node for a drawn time.';
  const nodeNote = `Lymph speed in the limbs is measured (Rasmussen 2010: ${fmt(V_LEG * 100, 1)} cm/s in the legs, ${fmt(V_ARM * 100, 1)} in the arms, in superficial vessels of people lying still); in the trunks and duct it is drawn the same; the wait in each node (${NODE_S_DRAWN} s) is drawn.`;
  const bodyBox = box([...paths.legL.pts, ...paths.armL.pts, angle.l, angle.r], 0.05);
  const states: BodyState[] = [];

  // ================================================================ 01 lymph back to the blood (and 03 chyle)
  const whole = (key: string, name: string, chyle: boolean): BodyState => {
    const seconds = WHOLE_S_DRAWN, tracks: Track[] = [];
    tracks.push({ kind: 'stream', name: 'Lymph', colors: [LYMPH], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, brightness: 1.3,
      lanes: lanes([streamOf(paths.legL, LYMPH), streamOf(paths.legR, LYMPH), streamOf(paths.armL, LYMPH), streamOf(paths.armR, LYMPH), streamOf(paths.headL, LYMPH), streamOf(paths.headR, LYMPH), streamOf(paths.chest, LYMPH), ...(chyle ? [] : [streamOf(paths.gut, LYMPH)])]) });
    if (chyle && ok(paths.gut)) tracks.push({ kind: 'stream', name: 'Chyle: milky lymph from the lacteals, full of chylomicrons', colors: [CHYLE], radius: DOT_DRAWN * 1.15, minPx: DOT_PX_DRAWN + 1, brightness: 1.5, lanes: lanes([streamOf(paths.gut, CHYLE, 0.5)]) });
    // where lymph enters the blood: the venous angles glow faintly
    for (const v of ['Left subclavian vein', 'Internal jugular vein@l', 'Right subclavian vein', 'Internal jugular vein@r']) tracks.push(colourTrack(v, [[...VEIN, 0.5], [...VEIN, 0.5]], 0.35));
    if (chyle) for (const n of ['Juxta-intestinal mesenteric nodes', 'Central superior mesenteric nodes']) tracks.push(colourTrack(n, [[...GLOW, 0.7], [...GLOW, 0.7]]));
    const toAngle = (p: Path) => p.times[p.times.length - 1];
    const items = [
      { label: 'Leaks out of capillaries', unit: 'L/day', text: String(FILTERED_L) }, { label: 'Taken back into them', unit: 'L/day', text: String(REABSORBED_L) },
      { label: 'Returned as lymph', unit: 'L/day', text: String(LYMPH_L) }, { label: 'Lymph into the veins', unit: 'mL/min', text: fmt(lymphMlMin, 1) },
      { label: 'Speed, legs · arms', unit: 'cm/s', text: `${fmt(V_LEG * 100, 1)} · ${fmt(V_ARM * 100, 1)}` }, { label: 'Packets a minute, legs · arms', unit: '/min', text: `${PULSES_LEG} · ${PULSES_ARM}` },
      { label: 'Left foot to the left angle', unit: 'cm', text: fmt(lenOf(paths.legL) * 100) }, { label: '… at that speed, with the nodes', unit: 'min', text: fmt(toAngle(paths.legL) / 60, 1) },
      { label: 'Thoracic duct drawn', unit: 'cm', text: fmt(ductLen * 100) }, { label: 'Lymph nodes in the body', unit: '', text: NODES },
    ];
    const phases: MotionPhase[] = chyle ? [
      { at: 0, name: 'Fat absorbed into the lacteals', text: 'In the small intestine the absorptive cells pack the absorbed fat into chylomicrons, too big to enter the blood capillaries. They pass instead into the lacteal, the lymphatic capillary in the middle of each villus, and make the lymph milky: chyle. Open "Intestinal villi" under the microscope, below.', frame: box([...paths.gut.pts], 0.08) },
      { at: 0.3, name: 'Through the mesenteric nodes', text: 'Chyle drains through the nodes of the mesentery (juxta-intestinal, then central superior mesenteric), then the pre-aortic nodes, into the intestinal trunk.' },
      { at: 0.55, name: 'Into the cisterna chyli', text: 'The intestinal trunk and the two lumbar trunks from the legs meet in the cisterna chyli, a sac behind the aorta at the level of the first lumbar vertebra (drawn here as a point; the atlas has no cisterna).', frame: box([cisterna, ...ductLine.slice(0, 10)], 0.08) },
      { at: 0.75, name: 'Up the thoracic duct into the blood', text: 'The thoracic duct carries the chyle up through the posterior mediastinum to the left venous angle, so dietary fat reaches the blood by the left subclavian vein, bypassing the liver at first (unlike sugars and amino acids, which go by the hepatic portal vein).', frame: box([...ductLine, angle.l], 0.06) },
    ] : [
      { at: 0, name: 'Fluid leaks, and is gathered', text: `Of the ${FILTERED_L} L of plasma that leaks out of the blood capillaries each day, ${REABSORBED_L} L is taken back into them; the remaining ${LYMPH_L} L is gathered by lymphatic capillaries and returned as lymph (OpenStax 21.1). Without it the tissues would swell (oedema).`, frame: bodyBox },
      { at: 0.25, name: 'Up the limbs to the nodes', text: `Collecting vessels with one-way valves carry lymph up the limbs (about ${fmt(V_LEG * 100, 1)} cm/s, measured in the legs) to the inguinal and axillary nodes, and from the head to the cervical nodes. Each node filters it: B and T cells and macrophages meet whatever antigen it carries. Open "Lymph node" under the microscope, below.` },
      { at: 0.5, name: 'Trunks and the thoracic duct', text: 'From the nodes lymph gathers in trunks. Those of the legs and the gut meet in the cisterna chyli; the thoracic duct carries it up through the chest, with the lymph of the left arm and the left side of the head, to the left venous angle.', frame: box([cisterna, ...ductLine, angle.l], 0.07) },
      { at: 0.75, name: 'Right upper body: the right lymphatic duct', text: 'Lymph from the right arm, the right side of the head and neck and the right side of the chest drains instead into the right lymphatic duct, which opens at the right venous angle (the junction of the right internal jugular and subclavian veins).', frame: box([angle.r, ...paths.armR.pts, ...paths.headR.pts], 0.06) },
    ];
    const motion: Motion = {
      kind: 'schematic', seconds, shown: seconds / FAST_DRAWN, loop: true, span: chyle ? 'A minute of chyle after a fatty meal' : 'A minute of lymph flow',
      scale: `Lymph from the left foot takes about ${fmt(toAngle(paths.legL) / 60, 1)} minutes to reach the blood here at the measured speed, with a drawn ${NODE_S_DRAWN} s in each node group. In life it moves in packets, ${PULSES_LEG} a minute in the legs and ${PULSES_ARM} in the arms at rest, not as the steady stream drawn.`,
      note: `Schematic. ${nodeNote} ${shared}`,
      phases, tracks: [...tracks, { kind: 'readout', items, note: `The volumes are OpenStax's (21.1); the speeds and packet rates Rasmussen 2010's; the litres a minute and the times along the drawn lines are worked out here, and depend on the drawn lines and node waits.` }],
    };
    return { key, name, motion };
  };
  states.push(whole('lymph', 'Lymph back to the blood', false));

  // ================================================================ 02 muscle pump and breathing (real time)
  {
    const STRIDE_S = strideOf(ctx.sex === 'f' ? 'f' : 'm'), cycle = 4 * STRIDE_S, tracks: Track[] = [];
    const bump = (c: number, w: number, u: number) => { let d = Math.abs(u - c); d = Math.min(d, 1 - d); return d < w / 2 ? Math.cos((Math.PI * d) / w) ** 2 : 0; };
    // the body walks, four strides to the cycle (if the limb bones are loaded: the joints are measured on them); then the calf squeezes as its recorded EMG says
    const W = walker(ctx, 'comfortable'), opp = W ? W.g.oppHeelStrike : 0.5;
    if (W) tracks.push(strideTracks(W, (f, shift = 0, n = WALK_N) => sample((t) => f(4 * t - shift), n)));
    const calf = (lag: number) => W ? sample((t) => CREEP_DRAWN + (1 - CREEP_DRAWN) * calfLevel(4 * t - lag), N) : sample((t) => { let v = CREEP_DRAWN; for (let k = 0; k < 4; k++) v += bump((k + SQUEEZE_AT_DRAWN + lag) / 4, SQUEEZE_SHARE_DRAWN / 4, t); return v; }, N);
    const breath = sample((t) => CREEP_DRAWN + (t < I_SHARE ? Math.sin((Math.PI * t) / I_SHARE) : 0), N);
    const split = (p: Path): Path => { const k = p.pts.findIndex((q) => dist(q, cisterna) < 1e-6); return k > 0 ? { pts: p.pts.slice(0, k + 1), times: p.times.slice(0, k + 1), node: [] } : p; };
    const ductPath = timed([{ pts: ductLine, v: V_TRUNK_DRAWN }]);
    tracks.push({ kind: 'stream', name: 'Lymph in the legs: pushed when the calf squeezes', colors: [LYMPH], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, brightness: 1.3, lanes: lanes([streamOf(split(paths.legL), LYMPH, 0.4, calf(W ? opp : 0)), streamOf(split(paths.legR), LYMPH, 0.4, calf(W ? 0 : 0.5))]) });
    tracks.push({ kind: 'stream', name: 'Lymph in the thoracic duct: drawn up as the chest breathes in', colors: [CHYLE], radius: DOT_DRAWN, minPx: DOT_PX_DRAWN, brightness: 1.3, lanes: lanes([streamOf(ductPath, LYMPH, 0.6, breath)]) });
    const leftCalf = calf(W ? opp : 0);
    if (has('Superomedial superficial inguinal nodes@l')) tracks.push(colourTrack('Superomedial superficial inguinal nodes@l', rgbaOf((t) => [...GLOW, 0.6 * Math.max(0, (leftCalf[Math.round(t * (leftCalf.length - 1))] - CREEP_DRAWN) / (1 - CREEP_DRAWN))], N), 0.4));
    const legBox = box([...split(paths.legL).pts], 0.06), chestBox = box([...ductLine, angle.l], 0.06);
    tracks.push({ kind: 'trace', title: 'What drives lymph: calf squeezes and a breath in', x: { label: 'Time', unit: 's', min: 0, max: +cycle.toFixed(1) }, y: { label: 'push', unit: 'relative', min: 0, max: 1.2 }, height: 72, drawn: true,
      series: [{ name: W ? 'Left calf (recorded EMG of gastrocnemius)' : 'Left calf (drawn)', color: '#7ee0a0', values: leftCalf }, { name: 'Breath in (drawn)', color: '#a0c8ff', values: breath }] });
    tracks.push({ kind: 'readout', items: [
      { label: 'Stride', unit: 's', text: fmt(STRIDE_S, 2) }, { label: 'Breaths', unit: '/min', text: fmt(60 / cycle, 1) },
      { label: 'Packet speed, legs', unit: 'cm/s', text: fmt(V_LEG * 100, 1) }, { label: 'Lymph into the veins', unit: 'mL/min', text: fmt(lymphMlMin, 1) },
    ], note: `The stride is the mean of young ${ctx.sex === 'f' ? 'women' : 'men'} walking at a comfortable speed (Fukuchi 2018); one breath is four strides, ${fmt(60 / cycle, 1)} a minute, inside OpenStax's ${BREATH_RANGE}, breathing in for a third of it (1 to 2). ${W ? 'When the calf squeezes follows the recorded EMG of the gastrocnemius (Van Criekinge 2023, as in walking); that the push is in proportion to it is drawn' : 'When the calf squeezes, and how hard, is drawn'}; the speed is Rasmussen's packet (propagation) speed, measured lying still.` });
    const phases: MotionPhase[] = [
      { at: 0, name: 'The calf squeezes, the valves open ahead', text: 'Lymph has no heart to pump it. As the leg muscles contract in walking they squeeze the collecting vessels between them; the one-way valves let the lymph go only towards the heart. The vessel walls also contract on their own, segment by segment, between the valves.', frame: legBox, from: [0.3, 0.1, 1] },
      { at: 0.5 / 4 + 0.02, name: 'Between squeezes the valves hold', text: 'When the muscle relaxes the pressure falls, and the valves close behind the lymph so it cannot slip back; fresh lymph fills the stretch below. Each stride moves it up a little.' },
      { at: 0.55, name: 'Breathing in draws lymph up the chest', text: `Breathing in lowers the pressure in the chest and raises it in the abdomen, so lymph is pressed out of the cisterna chyli and drawn up the thoracic duct; when breathing out, the valves hold it. At rest about ${BREATH_RANGE} breaths a minute.`, frame: chestBox },
    ];
    states.push({ key: 'pump', name: 'Muscle pump and breathing', motion: {
      kind: 'schematic', seconds: cycle, shown: cycle, loop: true, span: 'Four strides and one breath',
      note: `Schematic. The lymph moves at the measured mean speed of the legs (Rasmussen 2010), all of it while the calf squeezes or the chest breathes in and little between, which is the textbook account. ${W ? `The body walks as in walking (recorded joint angles of young adults, applied to this body: see the Muscular view's walking for what is recorded and what is drawn; the limb bones are shown faintly because the joints are measured on them; the engine keeps 128 samples of each joint's angle for the four strides, 32 a stride, so the movement is a little coarser than in walking), and the dots in the limbs are carried with them; the push follows the calf's recorded EMG, its size drawn` : 'The shape and timing of the pushes are drawn, and the legs do not move here: the limb bones, on which the joints are measured, are not loaded'}; the chest does not move here (see breathing). ${shared}`,
      phases, tracks,
    } });
  }
  states.push(whole('chyle', 'Chyle after a fatty meal', true));

  // ================================================================ 04 lymph, phase by phase
  {
    const NP = 8, PH = PHASE_SHOWN_DRAWN, REST = PHASE_REST_DRAWN, shown = (NP * PH) / (1 - REST), at = (k: number) => (k / NP) * (1 - REST);
    const tracks: Track[] = [];
    // one packet from the left foot to the left venous angle, placed phase by phase: up the leg in phase 2, waiting in the inguinal nodes in 3, to the cisterna in 4, up the duct in 5, into the vein in 6
    const leg = leg2();
    function leg2() {
      const ing = nodes(['Superomedial superficial inguinal nodes@l'])[0] ?? mid('Inferior superficial inguinal nodes@l');
      const upL = beside('Great saphenous vein@l', ing);
      const trunk = [ing, ...nodes(['Proximal deep inguinal node@l', 'Medial external iliac nodes@l', 'Intermediate common iliac nodes', 'Lateral aortic nodes']), cisterna];
      return { upL, ing, trunk: resample(trunk, STEP_DRAWN) };
    }
    const segs: { pts: Vec3[]; t0: number; t1: number }[] = [
      { pts: leg.upL, t0: at(1) + 0.01, t1: at(3) - 0.01 }, { pts: [leg.ing, leg.ing], t0: at(3) - 0.01, t1: at(4) },
      { pts: leg.trunk, t0: at(4), t1: at(5) - 0.01 }, { pts: ductLine, t0: at(5) - 0.01, t1: at(6) + 0.02 },
    ];
    const pts: Vec3[] = [], times: number[] = [];
    for (const s of segs) {
      if (s.pts.length < 2) continue;
      const cum = [0]; for (let i = 1; i < s.pts.length; i++) cum.push(cum[i - 1] + dist(s.pts[i], s.pts[i - 1]));
      const L = cum[cum.length - 1];
      s.pts.forEach((p, i) => { const tt = s.t0 + (L > 0 ? (cum[i] / L) : i / (s.pts.length - 1)) * (s.t1 - s.t0); if (!times.length || tt >= times[times.length - 1]) { pts.push(p); times.push(tt); } });
    }
    const t0 = times[0], t1 = times[times.length - 1];
    if (pts.length >= 2) tracks.push({ kind: 'stream', name: 'One packet of lymph, left foot to the left venous angle', colors: [LYMPH], radius: DOT_DRAWN * 1.5, minPx: 8, brightness: 1.6, lanes: [{ points: pts, times: times.map((x) => x - t0), pulses: [[t0, t1]], train: 6, trail: 0.004, colors: [LYMPH] }] });
    // the rest of the lymph, faint and steady (its real speed on screen)
    tracks.push({ kind: 'stream', name: 'Lymph elsewhere', colors: [[0.35, 0.65, 0.45]], radius: DOT_DRAWN * 0.7, minPx: 2, lanes: lanes([streamOf(paths.legR, [0.35, 0.65, 0.45], 0.1), streamOf(paths.armL, [0.35, 0.65, 0.45], 0.1), streamOf(paths.headL, [0.35, 0.65, 0.45], 0.1)]) });
    // the right duct's share: pulses in phase 7
    const right = lanes([paths.armR, paths.headR, paths.chest].map((p) => (ok(p) ? { points: p.pts, times: p.times, pulses: [[at(7), at(8) - 0.01]] as [number, number][], train: 4, trail: 0.006, colors: [LYMPH] } : null)));
    if (right.length) tracks.push({ kind: 'stream', name: 'Right arm, head and chest to the right lymphatic duct', colors: [LYMPH], radius: DOT_DRAWN * 1.3, minPx: 7, brightness: 1.5, lanes: right });
    const lit = (ks: number[], c: [number, number, number]) => rgbaOf((t) => [...c, 0.85 * Math.max(...ks.map((q) => ss(at(q), at(q) + 0.015, t) * (1 - ss(at(q + 1) - 0.015, at(q + 1), t))))], N);
    for (const n of ['Superomedial superficial inguinal nodes@l', 'Proximal deep inguinal node@l']) if (has(n)) tracks.push(colourTrack(n, lit([3], GLOW)));
    for (const v of ['Left subclavian vein', 'Internal jugular vein@l']) tracks.push(colourTrack(v, lit([6], VEIN), 0.45));
    for (const v of ['Right subclavian vein', 'Internal jugular vein@r']) tracks.push(colourTrack(v, lit([7], VEIN), 0.45));
    tracks.push({ kind: 'readout', items: [
      { label: 'Leaks out · taken back · lymph', unit: 'L/day', text: `${FILTERED_L} · ${REABSORBED_L} · ${LYMPH_L}` },
      { label: 'Speed, legs', unit: 'cm/s', text: fmt(V_LEG * 100, 1) }, { label: 'Foot to the left angle here', unit: 'cm', text: fmt(lenOf(paths.legL) * 100) },
    ], note: 'OpenStax 21.1 (volumes); Rasmussen 2010 (speed); the length is along the drawn line on this body.' });
    const footBox = box(leg.upL.slice(0, Math.max(2, Math.floor(leg.upL.length / 3))), 0.08);
    const phases: MotionPhase[] = [
      { at: at(0), name: 'Fluid leaks from the blood capillaries', text: `Blood pressure pushes plasma out of the capillaries into the spaces between cells: about ${FILTERED_L} L a day. Colloid osmotic pressure draws ${REABSORBED_L} L back in; the other ${LYMPH_L} L would stay and the tissue would swell (oedema) if the lymphatics did not take it.`, frame: footBox, from: [0.4, 0.1, 1] },
      { at: at(1), name: 'Into a lymphatic capillary', text: 'Lymphatic capillaries are blind-ended tubes whose endothelial cells overlap loosely, like flaps, held by anchoring filaments. When tissue fluid builds up it pushes the flaps open and enters; the flaps then close. Proteins, cells and microbes can enter too. Once inside, the fluid is lymph.' },
      { at: at(2), name: 'Collecting vessels with valves', text: `Capillaries join into collecting vessels with many one-way valves, which run beside the veins (here the great saphenous vein). Lymph moves at about ${fmt(V_LEG * 100, 1)} cm/s, in packets, pushed by the muscles around it, the vessels' own contractions and breathing.`, frame: box(leg.upL, 0.06) },
      { at: at(3), name: 'Filtered in the lymph nodes', text: `Afferent vessels enter the node; lymph percolates through its sinuses, where macrophages engulf debris and microbes and lymphocytes meet antigen, and leaves by efferent vessels. The body has about ${NODES} nodes; here the inguinal nodes. Open "Lymph node" under the microscope, below.`, frame: box([leg.ing], 0.08) },
      { at: at(4), name: 'Trunks and the cisterna chyli', text: 'From the inguinal nodes lymph passes the external and common iliac and lumbar nodes into the lumbar trunks, which meet the intestinal trunk (carrying chyle from the gut) in the cisterna chyli, behind the aorta at about the first lumbar vertebra (drawn here; the atlas has none).', frame: box(leg.trunk, 0.06) },
      { at: at(5), name: 'Up the thoracic duct', text: 'The thoracic duct, the largest lymph vessel, rises through the aortic opening of the diaphragm and the posterior mediastinum between the aorta and the azygos vein, then crosses to the left. It drains everything below the diaphragm, and the left half above it.', frame: box([...ductLine, angle.l], 0.06) },
      { at: at(6), name: 'Into the blood: left venous angle', text: 'The thoracic duct opens where the left internal jugular vein meets the left subclavian vein. A valve there stops blood from entering it. Lymph is now plasma again.', frame: box([angle.l], 0.07) },
      { at: at(7), name: 'Right upper body: right lymphatic duct', text: 'The right arm, the right side of the head and neck and the right side of the chest drain into the right lymphatic duct, which opens at the right venous angle. So lymph returns to the blood on both sides, just before the veins reach the heart.', frame: box([angle.r, ...paths.armR.pts], 0.06) },
    ];
    states.push({ key: 'phases', name: 'Lymph, phase by phase', motion: {
      kind: 'schematic', seconds: lenOf(paths.legL) / V_LEG + 2 * NODE_S_DRAWN + UNTIMED_S_DRAWN, shown, loop: true, uneven: true, span: 'One packet of lymph from the left foot to the blood',
      scale: `Each of the ${NP} phases is shown for ${PH} s whatever its length in life. At ${fmt(V_LEG * 100, 1)} cm/s, the ${fmt(lenOf(paths.legL) * 100)} cm from the left foot to the left venous angle along the drawn line take about ${fmt(lenOf(paths.legL) / V_LEG / 60, 1)} minutes; the leaking, the entry into the capillaries and the wait in the nodes are not timed here.`,
      note: `Schematic: one pass from tissue fluid to the blood, for the quiz. ${nodeNote} ${shared}`,
      phases, tracks,
    } });
  }
  return states;
}

export const lymph: BodyMotion = {
  key: 'lymph', title: 'Lymph back to the blood',
  study: ['lymphatic'], organs: [],
  // the veins the lymph runs beside and ends in (the cardiovascular file), some drawn faintly in the Lymphatic view (study.ts)
  needs: ['Lymph node', 'Internal jugular vein', 'Left subclavian vein', 'Thoracic aorta', 'Great saphenous vein'],
  build,
};
