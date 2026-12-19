/**
 * Aqueous humour and glaucoma, on the atlas's own right eye (the organ "Eye", state 07, built from vision.ts): the
 * fluid is made by the ciliary processes, flows through the pupil into the anterior chamber and leaves at the angle
 * between the iris and the cornea, through the trabecular meshwork into the canal of Schlemm (the main route) or back
 * through the ciliary body (the uveoscleral route); then open-angle glaucoma (the meshwork drains too little), angle
 * closure (a widening pupil, the iris pressed on the lens, the fluid trapped behind it bowing the iris forwards into the
 * angle) and the drugs, sorted by what they do.
 *
 * What is the atlas's and what is drawn:
 *  - the atlas's: the ciliary processes, iris, lens, cornea and optic disc (the scanned eye), lit; the iris is moved by a
 *    displacement field (wider pupil, periphery bowed forwards) in the angle-closure step;
 *  - drawn: the fluid (dots on routes placed by rule in the eye's own frame), the trabecular meshwork and the canal of
 *    Schlemm (the atlas has neither: a ring of marks at the root of the iris), the episcleral veins, the uveoscleral
 *    route, how much the iris bows, and the pressures of the examples (inside the cited ranges).
 */
import type { DeformTrack, FieldTrack, KeysTrack, MotionPhase, StreamLane, Track, TraceTrack, Vec3 } from '../motionspec.ts';
import { sample } from '../motionspec.ts';
import type { BodyState } from './index.ts';
import { dist, resample, STEP_DRAWN } from './paths.ts';
import { cylBox, lattice, PUPIL_DARK_MM, type Eye } from './vision.ts';

// ---------------------------------------------------------------- what is cited
/** Where it is made and how: "The aqueous humor is secreted by the ciliary epithelium lining the ciliary processes"; diffusion 5 %, ultrafiltration 15 %, active secretion 80 %; "The normal intraocular pressure amounts to 15 ± 3 mmHg"; it "leaves the eye by passive bulk flow via two pathways: the trabecular route and the uveoscleral route" (Göbel, Rüfer and Erb 2011, Klin Monbl Augenheilkd 228:104, abstract read through Europe PMC; https://doi.org/10.1055/s-0029-1246040). The ciliary epithelium is two layers, pigmented and non-pigmented, the latter facing the aqueous (Jacob and Civan 1996, Am J Physiol 271:C703, abstract; https://doi.org/10.1152/ajpcell.1996.271.3.c703) */
const IOP_MEAN = 15, IOP_SD = 3, SECRETION_SHARE = 80;
const MADE_SOURCE = 'Göbel et al. 2011; Jacob and Civan 1996';
/** The route and the pressures: "Aqueous humor is produced in the ciliary body, passes through the pupil, and drains through the trabecular meshwork (TM) and Schlemm's canal at the anterior chamber angle"; "The normal range for IOP measured by tonometry is 10 to 21 mm Hg"; in acute angle closure IOP is "typically 50 to 80 mm Hg", with "a shallow anterior chamber, corneal edema, fixed dilated pupil ... and a closed angle on gonioscopy", pain, a red eye, halos round lights, nausea and vomiting (Khazaeni, Zeppieri and Khazaeni, Acute Angle-Closure Glaucoma, StatPearls 2026, abstract read through Europe PMC; PMID 28613607). Open-angle glaucoma: "a chronic, progressive, and irreversible multifactorial optic neuropathy characterized by an open angle of the anterior chamber, typical optic nerve head changes, retinal nerve fiber layer thinning, and progressive loss of peripheral vision"; pressures over 21 mm Hg "do not necessarily cause glaucoma", and normal-pressure glaucoma exists (Tripathy and Zeppieri, Open Angle Glaucoma, StatPearls 2024, abstract; PMID 28722917) */
const IOP_NORMAL = [10, 21] as const, IOP_ACUTE = [50, 80] as const;
const ROUTE_SOURCE = 'Khazaeni et al.; Tripathy and Zeppieri (StatPearls)';
/** The two outflows and angle closure (Rhee, Overview of Glaucoma and Angle-Closure Glaucoma, Merck Manual Professional, opened; https://www.merckmanuals.com/professional/eye-disorders/glaucoma/overview-of-glaucoma and .../angle-closure-glaucoma): the trabecular route is "the major pathway, particularly in older adults"; the uveoscleral pathway "can make up to 50% of outflow in people younger than 30"; open angle: "IOP is elevated because outflow is inadequate despite an angle that appears macroscopically unobstructed"; angle closure: "the peripheral iris mechanically blocks outflow". In pupillary block, as the pupil dilates the iris is pulled towards the lens, "causing increasing iris–lens contact which prevents aqueous from passing between the lens and iris", and the fluid "pushes the peripheral iris anteriorly (causing a forward-bowing iris called iris bombe)"; a fixed mid-dilated pupil; triggers include dilating drops (cyclopentolate and phenylephrine), scopolamine, alpha-adrenergic agonists and drugs with anticholinergic effects; IOP "usually 40 to 80 mm Hg"; the definitive treatment is "laser peripheral iridotomy (LPI), which opens another pathway for fluid" */
const UVEO_YOUNG_SHARE = 50, UVEO_YOUNG_AGE = 30;
const MERCK_SOURCE = 'Merck Manual Professional, Overview of Glaucoma and Angle-Closure Glaucoma';
/** The drugs (Merck Manual Professional, table Medications Used to Treat Glaucoma, opened; https://www.merckmanuals.com/professional/multimedia/table/medications-used-to-treat-glaucoma): prostaglandin analogues "Primarily increases uveoscleral outflow"; beta-blockers "Decreases aqueous production"; carbonic anhydrase inhibitors "Decreases aqueous production"; rho kinase inhibitor "Increases conventional aqueous outflow"; direct miotics "Cause miosis, increase aqueous outflow"; osmotic diuretics draw fluid from the eye; alpha-2 agonists "Decreases aqueous production; may increase uveoscleral aqueous outflow". Beta-blockers act on the ciliary process and carbonic anhydrase inhibitors slow "the formation of bicarbonate ions" (OpenStax Pharmacology 38.4 Antiglaucoma Drugs, opened; https://openstax.org/books/pharmacology/pages/38-4-antiglaucoma-drugs) */
const DRUG_SOURCE = 'Merck Manual Professional (table of glaucoma medications); OpenStax Pharmacology 38.4';

// ---------------------------------------------------------------- drawn choices
/** The pressures of the examples, mm Hg: open-angle glaucoma (above the normal range), an acute angle closure (inside the cited 50–80), and after treatment. Drawn */
const IOP_OPEN_DRAWN = 28, IOP_CLOSED_DRAWN = 60;
/** The drawn routes, in the eye's frame (u along the axis from the lens's middle, r out from it, metres): the angle this far in front of the lens's front, the meshwork and the canal this far out from the iris's root, the episcleral vein this far further out; the uveoscleral route this far back; how close the anterior route keeps to the back of the cornea. Drawn */
const ANGLE_FWD_DRAWN = 0.0001, TM_OUT_DRAWN = 0.0002, CANAL_OUT_DRAWN = 0.0006, VEIN_OUT_DRAWN = 0.0018, UVEO_BACK_DRAWN = 0.006, CORNEA_GAP_DRAWN = 0.0006;
/** The meridians the fluid is drawn on (radians round the axis from the medial side; the lateral half is cut away). Drawn */
const MERIDIANS_DRAWN = [-Math.PI / 2, -Math.PI / 4, 0, Math.PI / 4, Math.PI / 2];
/** How far the iris's middle bows forwards in angle closure, metres. Drawn */
const BOMBE_DRAWN = 0.0008;
/** Each step held on screen, seconds; how often a dot leaves (share of the cycle), and fewer in a step that drains less. Drawn */
const STEP_SHOWN_DRAWN = 6, EVERY_DRAWN = 0.012, SLOW_DRAWN = 3;
/** Open-angle glaucoma: aqueous flow is normal and only the outflow resistance is raised, so the pressure rises until the gradient pushes the same flow out: F = C(IOP − Pev) + U (Goldmann's equation). measured: aqueous flow in untreated primary open-angle glaucoma was "not different from normal" (Levene, Bloom and Kimura 1976, Arch Ophthalmol 94:444, abstract read through Europe PMC; PMID 1267926). Drawn: the share of the step by which the pressure has reached its new level and the meshwork drains at the full rate again (the pressure trace's plateau, smooth(u / 0.6)) */
const OPEN_PLATEAU_DRAWN = 0.6;

type Rgba = [number, number, number, number];
const N = 160;
const FLUID: Vec3 = [0.55, 0.9, 1], OUT: Vec3 = [0.45, 1, 0.6], UVEO: Vec3 = [1, 0.8, 0.4], MAKE: Vec3 = [0.4, 1, 0.65], BAD: Vec3 = [1, 0.3, 0.25], RING: Vec3 = [0.85, 0.85, 1];
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];

export function aqueousState(E: Eye, hideParts: string[], cutHalf: string[]): BodyState {
  const NPH = 6, rest = 0.03, per = (1 - rest) / NPH, ph = (i: number) => i * per;
  const med = E.side === 'r' ? 1 : -1;                                                  // (e1 is towards the body's left: the right eye's medial side)
  const P = (u: number, r: number, th: number): Vec3 => E.at(u, med * r * Math.cos(th), r * Math.sin(th));
  const uIris = E.uf * 0.85, uAngle = uIris + ANGLE_FWD_DRAWN;
  const corneaBack = (r: number) => E.corneaU - CORNEA_GAP_DRAWN - (r * r) / (2 * 0.0068);       // (the back of the cornea: a sphere of 6.8 mm radius, drawn)
  // the routes on one meridian
  const back = (th: number) => resample([P(0, E.Rc, th), P(E.uf * 0.35, E.R + 0.0002, th), P(E.front(E.r0 + 0.0004) + 0.0002, E.r0 + 0.0004, th), P(uIris, E.r0 * 0.92, th)], STEP_DRAWN / 6);
  const front = (th: number) => { const r1 = (E.r0 + E.R1) / 2; return resample([P(uIris, E.r0 * 0.92, th), P(uIris + 0.0008, E.r0 * 0.8, th), P(Math.max(uAngle + 0.0006, corneaBack(r1)), r1, th), P(uAngle + 0.0002, E.R1 - 0.0003, th), P(uAngle, E.R1, th)], STEP_DRAWN / 6); };
  const trab = (th: number) => resample([P(uAngle, E.R1, th), P(uAngle + 0.0001, E.R1 + TM_OUT_DRAWN, th), P(uAngle + 0.0003, E.R1 + CANAL_OUT_DRAWN, th), P(uAngle + 0.0002, E.R1 + VEIN_OUT_DRAWN, th)], STEP_DRAWN / 6);
  const uveo = (th: number) => resample([P(uAngle, E.R1, th), P(uAngle - 0.0008, E.R1 + 0.0003, th), P(0, E.Rs - 0.0003, th), P(-UVEO_BACK_DRAWN * 0.5, E.Rs + 0.0002, th), P(-UVEO_BACK_DRAWN, E.Rs + 0.0006, th)], STEP_DRAWN / 6);
  const runs = (steps: number[], from: number, to: number, every = EVERY_DRAWN, life = per * 0.3): [number, number][] => {
    const r: [number, number][] = [];
    for (const i of steps) for (let x = ph(i) + per * from + 0.002; x + life <= ph(i) + per * to; x += every) r.push([x, x + life]);
    return r;
  };
  const lane = (pts: Vec3[], pulses: [number, number][]): StreamLane | null => {
    if (pts.length < 2 || !pulses.length) return null;
    const times = [0]; for (let k = 1; k < pts.length; k++) times.push(times[k - 1] + Math.max(1e-6, dist(pts[k], pts[k - 1])));
    return { points: pts, times, pulses, train: 3, trail: 0.003 };
  };
  const ok = (l: (StreamLane | null)[]) => l.filter((x): x is StreamLane => !!x);
  // when each leg runs: 0 made; 1 through the pupil; 2 out by both routes; 3 open angle (less out); 4 angle closure (trapped behind the iris); 5 drugs (all again)
  const M = MERIDIANS_DRAWN;
  // open angle (step 3): the fluid is made and crosses the pupil at the normal rate (measured flow in untreated open-angle
  // glaucoma is not different from normal: Levene et al. 1976, above); only the meshwork drains it slowly at first, while
  // the pressure climbs, and once the pressure has risen (the trace's plateau) it pushes the same flow out again
  const backRuns = [...runs([0, 1, 2, 3, 5], 0, 0.5), ...runs([4], 0, 0.9)];
  const frontRuns = runs([1, 2, 3, 5], 0.25, 0.8);
  const outRuns = [...runs([2, 5], 0.55, 1), ...runs([3], 0.35, OPEN_PLATEAU_DRAWN, EVERY_DRAWN * SLOW_DRAWN), ...runs([3], OPEN_PLATEAU_DRAWN, 1)];
  const uveoRuns = runs([2, 3, 5], 0.55, 1);
  // the trabecular meshwork and the canal of Schlemm: a ring of marks round the iris's root, on the uncut (medial) half
  const ring: Vec3[] = []; for (let k = 0; k <= 24; k++) ring.push(P(uAngle + 0.0003, E.R1 + CANAL_OUT_DRAWN, -Math.PI / 2 + (Math.PI * k) / 24));
  const ringLanes = (pulses: [number, number][]): StreamLane[] => ring.map((p) => ({ points: [p, add(p, [0, 1e-5, 0])], times: [0, 1], pulses, train: 1, trail: 0 }));
  // angle closure: the pupil widens to the dark pupil's size and the peripheral iris bows forwards (a field on the iris only)
  const span = Math.max(1e-6, E.R1 - E.r0), widen = Math.max(0, PUPIL_DARK_MM / 2000 - E.r0);
  const fieldF = (p: Vec3): Vec3 => {
    const { u, r, out } = E.cyl(p);
    const slab = smooth((u + 0.0006) / 0.0006) * (1 - smooth((u - E.uf - 0.0004) / 0.0006));
    const x = clamp((r - E.r0) / span), dr = widen * clamp((E.R1 - r) / span) * slab, du = BOMBE_DRAWN * Math.sin(Math.PI * clamp(x * 0.85 + 0.1)) ** 0.8 * slab * (1 - smooth((r - E.R1) / 0.0005));
    return add(mul(out, dr), mul(E.a, du));
  };
  const L = lattice(cylBox(E, -0.0012, E.uf + 0.0018, E.R1 + 0.0008), fieldF);
  const closing = (t: number) => smooth((t - ph(4)) / (per * 0.35)) * (1 - smooth((t - ph(5)) / (per * 0.15)));
  const field: FieldTrack = { kind: 'field', box: L.box, dims: L.dims, values: L.values, curve: sample(closing, N), only: ['iris'] };
  const lit = (part: string, c: (t: number) => Rgba, origin: Vec3 = E.c): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin, colors: Array.from({ length: N }, (_, k) => c(k / (N - 1))), glow: 0.5 });
  const inStep = (t: number, ...ii: number[]) => ii.some((i) => t >= ph(i) && t < ph(i + 1)) && t < 1 - rest;
  const iop = (t: number) => { const i = Math.min(NPH - 1, Math.floor(t / per)), u = clamp((t - ph(i)) / per); if (t >= 1 - rest) return IOP_MEAN;
    return i === 3 ? IOP_MEAN + (IOP_OPEN_DRAWN - IOP_MEAN) * smooth(u / 0.6) : i === 4 ? IOP_MEAN + (IOP_CLOSED_DRAWN - IOP_MEAN) * smooth(u / 0.7) : i === 5 ? IOP_CLOSED_DRAWN + (IOP_MEAN - IOP_CLOSED_DRAWN) * smooth(u / 0.5) : IOP_MEAN; };
  const IOP = sample(iop, N);
  const lateral = E.side === 'r' ? -1 : 1, half: [Vec3, Vec3] = [[E.c[0] + Math.min(0, lateral * 0.02), E.c[1] - 0.02, E.c[2] - 0.02], [E.c[0] + Math.max(0, lateral * 0.02), E.c[1] + 0.02, E.c[2] + 0.02]];
  const tracks: Track[] = [
    field,
    ...[...hideParts, `Vitreous body@${E.side}`].map((part): KeysTrack => ({ kind: 'keys', part, keys: [{ at: 0, show: false }] })),
    ...cutHalf.map((part): KeysTrack => ({ kind: 'keys', part, within: half, keys: [{ at: 0, show: false }] })),
    lit(`Ciliary processes@${E.side}`, (t) => (inStep(t, 0, 1, 2, 3, 4) ? [MAKE[0], MAKE[1], MAKE[2], inStep(t, 0) ? 0.85 : 0.4] : inStep(t, 5) ? [0.5, 0.6, 1, 0.7] : [0, 0, 0, 0])),
    lit(`Iris@${E.side}`, (t) => (inStep(t, 4) ? [BAD[0], BAD[1], BAD[2], 0.55 * closing(t)] : [0, 0, 0, 0])),
    lit(`Optic disc@${E.side}`, (t) => (inStep(t, 3) ? [BAD[0], BAD[1], BAD[2], 0.85] : [0, 0, 0, 0]), E.disc),
    { kind: 'stream', name: 'Aqueous humour, behind the iris (drawn)', colors: [FLUID], radius: 0.00012, minPx: 4, brightness: 1.5, lanes: ok(M.map((th) => lane(back(th), backRuns))) },
    { kind: 'stream', name: 'Through the pupil, across the anterior chamber (drawn)', colors: [FLUID], radius: 0.00012, minPx: 4, brightness: 1.5, lanes: ok(M.map((th) => lane(front(th), frontRuns))) },
    { kind: 'stream', name: 'Trabecular meshwork, canal of Schlemm, episcleral veins (drawn)', colors: [OUT], radius: 0.00012, minPx: 4, brightness: 1.5, lanes: ok(M.map((th) => lane(trab(th), outRuns))) },
    { kind: 'stream', name: 'Uveoscleral route, through the ciliary body (drawn)', colors: [UVEO], radius: 0.00012, minPx: 4, brightness: 1.4, lanes: ok(M.filter((_, k) => k % 2 === 0).map((th) => lane(uveo(th), uveoRuns))) },
    { kind: 'stream', name: 'Canal of Schlemm (drawn: not in the atlas)', colors: [RING], radius: 0.00016, minPx: 4, brightness: 1.1, lanes: ringLanes([[ph(2), ph(3)], [ph(4), 1 - rest]]) },
    { kind: 'stream', name: 'Trabecular meshwork: raised resistance (drawn)', colors: [BAD], radius: 0.00018, minPx: 5, brightness: 1.3, lanes: ringLanes([[ph(3), ph(4)]]) },
    { kind: 'trace', title: 'Eye pressure (drawn example)', x: { label: 'The six steps', unit: '', min: 0, max: NPH }, y: { label: 'pressure', unit: 'mm Hg', min: 0, max: 70 }, height: 80, drawn: true,
      series: [{ name: 'Intraocular pressure', color: '#7fd6ff', values: IOP }], marks: [{ y: IOP_NORMAL[1], label: `${IOP_NORMAL[1]}: top of normal` }] } as TraceTrack,
    { kind: 'readout', items: [
      { label: 'Pressure', unit: 'mm Hg', values: IOP, digits: 0 },
      { label: 'Normal', unit: 'mm Hg', text: `${IOP_NORMAL[0]}–${IOP_NORMAL[1]}` },
      { label: 'Mean', unit: 'mm Hg', text: `${IOP_MEAN} ± ${IOP_SD}` },
      { label: 'Angle closure', unit: 'mm Hg', text: `${IOP_ACUTE[0]}–${IOP_ACUTE[1]}` },
      { label: 'Uveoscleral, <30 y', unit: '%', text: `≤ ${UVEO_YOUNG_SHARE}` },
    ], note: `The pressures of the examples (${IOP_OPEN_DRAWN} and ${IOP_CLOSED_DRAWN} mm Hg) are drawn inside or above the cited ranges, not measured. Drugs that make less fluid: β-blockers, carbonic anhydrase inhibitors, α₂ agonists; that drain more: prostaglandin analogues (uveoscleral), rho kinase inhibitors and pilocarpine (trabecular). Sources: ${MADE_SOURCE}; ${ROUTE_SOURCE}; ${MERCK_SOURCE}; ${DRUG_SOURCE}.` },
  ];
  const anterior: [Vec3, Vec3] = cylBox(E, -E.ub - 0.002, E.corneaU + 0.003, E.Rs + 0.0015);
  const whole: [Vec3, Vec3] = [[Math.min(anterior[0][0], E.disc[0] - 0.004), Math.min(anterior[0][1], E.disc[1] - 0.004), Math.min(anterior[0][2], E.disc[2] - 0.003)], [Math.max(anterior[1][0], E.disc[0] + 0.004), Math.max(anterior[1][1], E.disc[1] + 0.004), Math.max(anterior[1][2], E.disc[2] + 0.003)]];
  const side: Vec3 = add(add(mul(E.e1, -med), mul(E.a, 0.75)), [0, 0.15, 0]);     // (from the lateral side and in front: the cut face and the front of the iris)
  const phases: MotionPhase[] = [
    { at: 0, name: 'Made by the ciliary processes', text: `Aqueous humour, a clear watery fluid, is made all the time by the epithelium of the ciliary processes (green), two layers of cells behind the iris: about ${SECRETION_SHARE} % of it by active secretion (ions pumped, water following), the rest by ultrafiltration and diffusion from the blood. It fills the posterior chamber, the narrow space between the iris and the lens.`, frame: anterior, from: side, look: [`Ciliary processes@${E.side}`] },
    { at: ph(1), name: 'Through the pupil into the anterior chamber', text: 'The fluid flows forwards between the back of the iris and the front of the lens, through the pupil, into the anterior chamber between the iris and the cornea. It feeds the lens and the cornea, which have no blood vessels, and its pressure keeps the eye in shape.', frame: anterior, from: side },
    { at: ph(2), name: 'Out at the angle: two routes', text: `It leaves at the angle between the iris and the cornea. Most goes through the trabecular meshwork into the canal of Schlemm (the ring, drawn: the atlas has neither), a circular vein that drains to the episcleral veins (green): the main route, especially in older adults. The rest seeps back through the ciliary muscle into the tissues round the eye (the uveoscleral route, yellow), up to ${UVEO_YOUNG_SHARE} % under the age of ${UVEO_YOUNG_AGE}. The balance of inflow and outflow sets the eye pressure: ${IOP_NORMAL[0]}–${IOP_NORMAL[1]} mm Hg, on average about ${IOP_MEAN}.`, frame: anterior, from: side },
    { at: ph(3), name: 'Open-angle glaucoma: the drain is slow', text: 'In primary open-angle glaucoma, the most common kind, the angle is open but the trabecular meshwork lets too little through (the ring at the angle, red): the fluid is still made and crosses the pupil at the normal rate, the drain lags behind, and the pressure rises slowly (here to an example of 28 mm Hg) until, at that higher pressure, as much fluid is pushed out as is made: the flow itself stays about normal, and only the resistance has risen. It is painless. Over years the optic nerve head is damaged (the optic disc, lit red, becomes cupped) and the visual field shrinks from the edges inwards, unnoticed until late. Not everyone with a high pressure gets it, and some get it at a normal pressure.', frame: whole, from: side, look: [`Optic disc@${E.side}`] },
    { at: ph(4), name: 'Angle closure: the iris blocks the drain', text: `In an eye with a narrow angle (often long-sighted and older, as the lens grows), a pupil that widens to mid-size presses the iris against the lens: fluid can no longer pass through the pupil (pupillary block). It builds up behind the iris and bows it forwards (iris bombé, lit red), and the peripheral iris closes the angle over the meshwork. The pressure rises within hours to ${IOP_ACUTE[0]}–${IOP_ACUTE[1]} mm Hg: a painful red eye, blurred vision, haloes round lights, headache, nausea and vomiting, a fixed mid-dilated pupil. Dim light, dilating drops (phenylephrine, cyclopentolate) and anticholinergic drugs can set it off. It is an emergency; a laser hole in the peripheral iris (iridotomy) gives the fluid another way through.`, frame: anterior, from: side, look: [`Iris@${E.side}`] },
    { at: ph(5), name: 'Drugs: make less, or drain more', text: 'Glaucoma drugs lower the pressure in one of two ways. Less fluid made (ciliary processes, lit blue): β-blockers (timolol), carbonic anhydrase inhibitors (acetazolamide by mouth, dorzolamide drops) and α₂ agonists (brimonidine, which may also raise uveoscleral outflow). More fluid drained: prostaglandin analogues (latanoprost), the most used, through the uveoscleral route; rho kinase inhibitors (netarsudil) through the meshwork; and pilocarpine, a muscarinic agonist that narrows the pupil, pulls the iris out of the angle and opens the meshwork. In an acute attack, osmotic agents (mannitol) also draw fluid out of the eye.', frame: anterior, from: side, look: [`Ciliary processes@${E.side}`] },
  ];
  return { key: 'glaucoma', name: 'Aqueous humour and glaucoma', motion: {
    kind: 'schematic', seconds: 1, shown: (NPH * STEP_SHOWN_DRAWN) / (1 - rest), loop: true, uneven: true, span: 'Where the fluid in the front of the eye is made and drained, and what goes wrong',
    scale: `Not a time course: each step is held ${STEP_SHOWN_DRAWN} s. In life the fluid is renewed over hours; open-angle glaucoma builds over years, an acute angle closure within hours.`,
    note: `Schematic, in a cutaway like the focusing state's. The ciliary processes, iris, lens, cornea and optic disc are the scanned eye's, lit; in the angle-closure step the iris is moved by a drawn field (the pupil widened to the dark pupil's measured ${PUPIL_DARK_MM} mm, the periphery bowed forwards by ${BOMBE_DRAWN * 1000} mm), and the angle is not seen to close exactly. The vitreous body is taken away too, so the back of the iris can be seen. The fluid's routes, the trabecular meshwork, the canal of Schlemm (a ring of marks: the atlas has neither), the episcleral veins and the uveoscleral route are drawn by rule in the eye's frame, and the pressures of the examples are drawn. Sources: ${MADE_SOURCE}; ${ROUTE_SOURCE}; ${MERCK_SOURCE}; ${DRUG_SOURCE}.`,
    phases, tracks,
  } };
}
