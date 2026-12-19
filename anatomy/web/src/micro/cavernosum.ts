import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, sample, type MicroPart, type MicroScene, type Motion, type Key, type Vec3 } from './kit.ts';

/**
 * Erectile tissue: a block of the corpus cavernosum cut across, from the cavernous artery in its middle out to the surface
 * of the tunica albuginea, drawn as a histological section in three dimensions. In micrometres, then enlarged by one
 * factor. Sources opened: Boston University Sexual Medicine, Male genital anatomy (the corpora are "numerous sinusoids
 * (lacunar spaces)", larger centrally and smaller and more numerous peripherally, between "flattened columns or sinusoidal
 * trabeculae composed of fibrous tissue, elastin fibers and smooth muscle"; the tunica "consists of two layers, the outer
 * longitudinal and the inner circular"; "multiple helicine arteries" open into the spaces; emissary veins collect from the
 * "subalbugineal venous plexuses"; veno-occlusion is passive, the subtunical venules compressed against the tunica; the glans
 * has no tunica; the spongiosum's tunica is thinner; https://www.bumc.bu.edu/sexualmedicine/physicianinformation/male-genital-anatomy);
 * Schnabellehner et al. 2024, Penile cavernous sinusoids are Prox1-positive hybrid vessels, Vasc Biol 6:e230014 (CC BY-NC;
 * "During the flaccid state, the pc-Ss are tonically constricted by sSMs and only slowly perfused by blood"; mouse);
 * OpenStax A&P 2e 27.1 (the NO, cGMP and PDE5 chain, as quoted in bodymotion/reproduction.ts). Every shape is drawn.
 */
const C = {
  /** metres of the scene per micrometre: 160 times life size */
  U: 1.6e-4,
  /** the tunica albuginea of the corpora cavernosa. measured: 0.8 +/- 0.1 mm at 7 o'clock, 1.2 +/- 0.2 mm at 9 o'clock and 2.2 +/- 0.4 mm at 11 o'clock, in seven cadavers; its thickness and strength are mostly the outer longitudinal layer, which is missing in the ventral groove (Hsu et al. 1994, J Urol 151:1205; abstract read at Europe PMC; https://europepmc.org/article/MED/8158761). Drawn at the thinnest value measured, 800 um */
  TUNICA: 800,
  /** how that thickness is shared between the inner circular and outer longitudinal layers (um). Drawn: Hsu et al. give no split, only that the outer layer sets the thickness */
  INNER_DRAWN: 300, OUTER_DRAWN: 500,
  /** the cavernous tissue below the tunica that is shown, and the block's width and slice (um). Drawn */
  CAVERNOUS_DRAWN: 1400, WIDTH_DRAWN: 1600, SLICE_DRAWN: 120,
  /** the sinusoids when full, half-widths across and deep (um): small under the tunica, larger towards the middle (as Boston University's page describes). Drawn; no size was found in the sources opened */
  SINUS_OUTER_DRAWN: [55, 42] as [number, number], SINUS_MIDDLE_DRAWN: [115, 95] as [number, number], SINUS_INNER_DRAWN: [145, 120] as [number, number],
  /** how deep a full sinusoid is when the tissue is flaccid, as a share of its full depth: slit-like. Drawn */
  SLIT_DRAWN: 0.25,
  /** a subtunical venule, half-widths (um). Drawn */
  VENULE_DRAWN: [30, 18] as [number, number],
  /** an emissary vein through the tunica, and a helicine artery, across (um). Drawn */
  EMISSARY_DRAWN: 40, HELICINE_DRAWN: 24,
  /** the cavernous (deep) artery, outer radius and wall (um). Drawn: it is cut across in the middle of the corpus */
  ARTERY_DRAWN: 150, ARTERY_WALL_DRAWN: 40,
  /** a varicosity of a cavernous nerve ending, across (um). measured for autonomic varicosities in general: 0.5-2.0 um (Goyal and Chaudhury 2013, as in smooth.ts); drawn here 12 um, eight times too large, so that it shows at this enlargement */
  VARICOSITY_DRAWN: 12,
};

/** the layout, shared by the build and the motion (um): y runs from the middle of the corpus (−) out to the surface (+); the front face of the slice is z = 0 */
const H = C.CAVERNOUS_DRAWN + C.TUNICA, Y0 = -H / 2, YT = Y0 + C.CAVERNOUS_DRAWN, YI = YT + C.INNER_DRAWN, Y1 = H / 2, X = C.WIDTH_DRAWN / 2;
const ROWS: { y: number; size: [number, number]; xs: number[] }[] = [
  { y: YT - 80, size: C.SINUS_OUTER_DRAWN, xs: [-700, -560, -420, -280, -140, 0, 140, 280, 420, 560, 700] },
  { y: YT - 330, size: C.SINUS_MIDDLE_DRAWN, xs: [-640, -380, -120, 140, 400, 660] },
  { y: YT - 650, size: C.SINUS_INNER_DRAWN, xs: [-600, -290, 290, 600] },
];
const ART: Vec3 = [0, Y0 + 230, 0], VEN_Y = YT - C.VENULE_DRAWN[1] - 4, EMI_X = 430;
/** the band of a row of sinusoids, for the motion (um) */
const rowBox = (r: (typeof ROWS)[number]): [Vec3, Vec3] => [[-X - 10, r.y - r.size[1] - 30, -20], [X + 10, r.y + r.size[1] + 30, 20]];
/** the centre lines of the helicine arteries: from the cavernous artery, coiling, into a sinusoid of the inner or middle row */
const HELICINE: { from: Vec3; to: Vec3 }[] = [
  { from: [-130, ART[1] + 60, 3], to: [-290, ROWS[2].y, 3] }, { from: [130, ART[1] + 60, 3], to: [290, ROWS[2].y, 3] },
  { from: [-60, ART[1] + 140, 3], to: [-120, ROWS[1].y, 3] }, { from: [60, ART[1] + 140, 3], to: [140, ROWS[1].y, 3] },
  { from: [-150, ART[1] - 20, 3], to: [-600, ROWS[2].y - 40, 3] }, { from: [150, ART[1] - 20, 3], to: [600, ROWS[2].y - 40, 3] },
];
const coilPts = (a: Vec3, b: Vec3, turns = 3.5, amp = 26) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), n = V(-d.y, d.x, 0).normalize(); return Array.from({ length: 29 }, (_, k) => { const u = k / 28; return A.clone().lerp(B, u).addScaledVector(n, amp * Math.sin(u * turns * Math.PI * 2) * Math.sin(Math.PI * u)); }); };
/** the nerve endings: wavy fibres along the trabeculae between the rows */
const NERVES: [number, number][][] = [
  Array.from({ length: 17 }, (_, k) => [-760 + k * 95, YT - 205 + 18 * Math.sin(k * 1.7)] as [number, number]),
  Array.from({ length: 17 }, (_, k) => [-760 + k * 95, YT - 490 + 22 * Math.sin(k * 1.3 + 1)] as [number, number]),
];

function cavernosum() {
  const { U } = C, rand = rng(509), Z = C.SLICE_DRAWN;
  // the tunica albuginea: two layers of dense collagen. Cut across the penis, the inner layer's bundles run round the corpus
  // (along the cut face, x) and the outer layer's run along the penis (cut across: their ends show as dots)
  const inner = [box(-X, YT, -Z, X, YI, 0)], outer = [box(-X, YI, -Z, X, Y1, 0)];
  for (let y = YT + 22; y < YI - 10; y += 34) inner.push(tube(Array.from({ length: 13 }, (_, k) => V(-X + 4 + (k * (2 * X - 8)) / 12, y + 7 * Math.sin(k * 1.9 + y), 1.5)), 5, 4, 2));
  for (let i = 0; i < 150; i++) { const x = -X + 20 + rand() * (2 * X - 40), y = YI + 20 + rand() * (C.OUTER_DRAWN - 40); outer.push(blob(9 + rand() * 6, 9 + rand() * 6, 3, x, y, 1, 7)); }
  // the cavernous tissue: the trabeculae (smooth muscle with collagen and elastin) are the slab itself; the sinusoids are cut
  // open on its face, each a blood space with its endothelial lining
  const trab = box(-X, Y0, -Z, X, YT, 0), blood: THREE.BufferGeometry[] = [], endo: THREE.BufferGeometry[] = [];
  for (const r of ROWS) for (const x0 of r.xs) {
    const x = x0 + (rand() - 0.5) * 30, y = r.y + (rand() - 0.5) * 24, rx = r.size[0] * (0.85 + 0.3 * rand()), ry = r.size[1] * (0.85 + 0.3 * rand());
    blood.push(blob(rx, ry, 4, x, y, 1, 18));
    endo.push(new THREE.TorusGeometry(1, 0.05, 4, 32).scale(rx + 3, ry + 3, 30).translate(x, y, 2));
  }
  // the subtunical venular plexus just under the tunica, and an emissary vein leaving through it
  const ven: THREE.BufferGeometry[] = [];
  for (let x = -X + 50; x < X - 20; x += 110) ven.push(blob(C.VENULE_DRAWN[0], C.VENULE_DRAWN[1], 4, x + (rand() - 0.5) * 20, VEN_Y, 2, 12));
  const emi = tube([V(EMI_X, VEN_Y, 3), V(EMI_X + 40, YI, 3), V(EMI_X + 110, Y1 + 30, 3)], C.EMISSARY_DRAWN / 2, 8, 6);
  // the cavernous artery cut across, and the helicine arteries coiling out of it into the sinusoids
  const artery = merge([new THREE.TorusGeometry(C.ARTERY_DRAWN - C.ARTERY_WALL_DRAWN / 2, C.ARTERY_WALL_DRAWN / 2, 8, 40).scale(1, 1, 0.25).translate(ART[0], ART[1], 3), blob(C.ARTERY_DRAWN - C.ARTERY_WALL_DRAWN, C.ARTERY_DRAWN - C.ARTERY_WALL_DRAWN, 3, ART[0], ART[1], 1, 24)]);
  const hel = HELICINE.map((h) => tube(coilPts(h.from, h.to), C.HELICINE_DRAWN / 2, 6, 3));
  // the cavernous nerve endings: fine fibres along the trabeculae, with varicosities
  const nerve: THREE.BufferGeometry[] = [];
  for (const n of NERVES) { const pts = n.map(([x, y]) => V(x, y, 3)); nerve.push(tube(pts, 3, 4, 3)); pts.forEach((p, k) => { if (k % 2) nerve.push(blob(C.VARICOSITY_DRAWN / 2, C.VARICOSITY_DRAWN / 2, 4, p.x, p.y, p.z, 8)); }); }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = 6) => new THREE.Vector3(x * U, y * U + lift, z * U);
  const um = (v: number) => `${v} µm`, s1 = ROWS[1], s2 = ROWS[2];
  const parts: MicroPart[] = [
    { id: 'micro-cv-outer', name: 'Tunica albuginea: outer longitudinal layer', kind: `${um(C.OUTER_DRAWN)} drawn · collagen bundles along the penis`, cls: 'ligament', color: [0.74, 0.71, 0.63], geometry: fin(merge(outer)), label: at(-560, YI + C.OUTER_DRAWN * 0.6),
      clue: 'The surface half of the tough coat round each erectile body, its collagen bundles running the length of the organ: it gives the coat most of its strength and thickness.',
      description: `The outer layer of the tunica albuginea: dense collagen (with some elastin) whose bundles run along the length of the penis, so in this cross-section their cut ends show as dots. It sets most of the tunica's thickness and strength (Hsu and others 1994 measured the whole tunica at 0.8 to 2.2 mm round the corpus, thinnest ventrally, where the outer layer is missing in the groove for the corpus spongiosum). Together the two layers are what lets the corpora become rigid rather than only swell: they resist the pressure of the filled spaces inside. Tearing it in a forced bend of the erect penis is a penile fracture; a fibrous plaque in it bends the erection (Peyronie's disease).` },
    { id: 'micro-cv-inner', name: 'Tunica albuginea: inner circular layer', kind: `${um(C.INNER_DRAWN)} drawn · collagen bundles round the corpus`, cls: 'ligament', color: [0.8, 0.76, 0.68], geometry: fin(merge(inner)), label: at(380, YT + C.INNER_DRAWN * 0.55),
      clue: 'The deeper half of the tough coat, its fibres running round each erectile body; the small veins that drain the blood spaces are pressed against it in erection.',
      description: 'The inner layer of the tunica albuginea, its collagen bundles running round the corpus (along the cut face here). It sends struts into the corpus that support the trabeculae, and it is the hard surface against which the subtunical venules are flattened when the sinusoids fill: that is the veno-occlusion that holds the blood in. The corpus spongiosum\'s tunica is much thinner, so it stays softer and the urethra inside it stays open for ejaculation; the glans has no tunica at all.' },
    { id: 'micro-cv-venules', name: 'Subtunical venular plexus', kind: `drawn ${um(C.VENULE_DRAWN[0] * 2)} across`, cls: 'vein', color: [0.3, 0.36, 0.7], geometry: fin(merge(ven)), label: at(-330, VEN_Y),
      clue: 'A layer of small thin-walled veins just under the tough coat that drain the blood spaces; when the spaces fill they are squashed flat against the coat and the blood cannot leave.',
      description: 'Thin-walled venules that collect blood from the peripheral sinusoids and run just under the tunica albuginea before leaving through it as emissary veins. Flaccid, they are open and blood drains freely. In erection the filling sinusoids press them against the inner layer of the tunica and they collapse: corporal veno-occlusion, a passive process that needs no muscle. If it fails (venous leak) the erection cannot be held, however much blood comes in.' },
    { id: 'micro-cv-emissary', name: 'Emissary vein', kind: `drawn ${um(C.EMISSARY_DRAWN)} across · through the tunica`, cls: 'vein', color: [0.26, 0.3, 0.62], geometry: fin(emi), label: at(EMI_X + 80, YI + 260),
      clue: 'A small vein that pierces the tough coat obliquely, carrying blood out; in erection it is pinched between the coat\'s layers.',
      description: 'Emissary veins collect blood from the subtunical plexus and cross the tunica albuginea obliquely, between its layers, to the circumflex veins and the deep dorsal vein. Stretching of the tunica in full erection pinches them too, adding to the veno-occlusion.' },
    { id: 'micro-cv-sinus', name: 'Sinusoids (cavernous spaces)', kind: `${um(C.SINUS_OUTER_DRAWN[0] * 2)} to ${um(C.SINUS_INNER_DRAWN[0] * 2)} across when full · drawn`, cls: 'artery', color: [0.55, 0.08, 0.1], geometry: fin(merge(blood)), label: at(s2.xs[2], s2.y),
      clue: 'The blood spaces of erectile tissue, larger in the middle and smaller near the coat: almost empty slits when it is soft, filled with arterial blood in erection.',
      description: 'The cavernous spaces (sinusoids, lacunae): a sponge of interconnected blood spaces lined by endothelium, larger in the middle of the corpus and smaller and more numerous near the tunica. In the flaccid state the smooth muscle round them is contracted and they are collapsed slits, slowly perfused. When the muscle relaxes they fill with arterial blood from the helicine arteries and expand, which presses on the venules beneath the tunica. Their size here is drawn.' },
    { id: 'micro-cv-endo', name: 'Sinusoidal endothelium', kind: 'one cell thick · drawn as a line', cls: 'vein', color: [0.95, 0.75, 0.7], geometry: fin(merge(endo)), label: at(s1.xs[4] + s1.size[0], s1.y + 40),
      clue: 'The single layer of flat cells lining every blood space; with the nerve endings, it makes the gas that relaxes the muscle beneath.',
      description: 'A single layer of endothelial cells lines every sinusoid. It is a second source of nitric oxide: endothelial NO synthase (eNOS) is switched on by shear stress and acetylcholine as blood flows in, and keeps the erection going after the nerves have started it (the nerve endings use neuronal NOS, nNOS). Diabetes, smoking and atherosclerosis damage it, which is why erectile dysfunction is often an early sign of vascular disease. In the mouse its cells carry lymphatic markers as well as blood-vessel ones (Schnabellehner and others 2024).' },
    { id: 'micro-cv-trab', name: 'Trabecular smooth muscle', kind: 'with collagen and elastin · the slab between the spaces', cls: 'muscle', color: [0.7, 0.42, 0.42], geometry: fin(trab), label: at(-330, s2.y + 10),
      clue: 'The contractile tissue in the walls between the blood spaces: kept short at rest by sympathetic fibres, it must relax for the spaces to fill.',
      description: 'The trabeculae between the sinusoids: smooth muscle with collagen and elastin. This muscle decides the state of the organ. At rest it is tonically contracted (sympathetic noradrenaline on α1 receptors, with endothelin), the spaces are slits and the arteries narrow. Nitric oxide from the nerve endings and endothelium diffuses in and switches on soluble guanylyl cyclase: cGMP rises, protein kinase G lowers calcium and the muscle relaxes, by the same chain as in the smooth muscle of blood vessels. PDE5 breaks cGMP down; sildenafil and the other PDE5 inhibitors block it. Detumescence is the muscle contracting again.' },
    { id: 'micro-cv-helicine', name: 'Helicine arteries', kind: `drawn ${um(C.HELICINE_DRAWN)} across · coiled`, cls: 'artery', color: [0.85, 0.22, 0.2], geometry: fin(merge(hel)), label: at(HELICINE[3].to[0] - 60, (HELICINE[3].from[1] + HELICINE[3].to[1]) / 2),
      clue: 'Small coiled branches of the deep artery that open straight into the blood spaces: narrow and tortuous at rest, they straighten and widen to let blood rush in.',
      description: 'Branches of the cavernous artery that open directly into the sinusoids. In the flaccid state their smooth muscle is contracted and they are coiled and narrow (hence "helicine"); relaxed by NO, they widen and straighten and the inflow of arterial blood rises many times. Their coils and size are drawn.' },
    { id: 'micro-cv-artery', name: 'Cavernous artery', kind: `drawn ${um(C.ARTERY_DRAWN * 2)} across · cut across`, cls: 'artery', color: [0.78, 0.3, 0.28], geometry: fin(artery), label: at(ART[0] + C.ARTERY_DRAWN, ART[1] - 40),
      clue: 'The deep vessel running down the middle of each erectile body, a branch of the internal pudendal; its coiled branches feed the blood spaces.',
      description: 'The cavernous (deep) artery of the penis runs along the centre of each corpus cavernosum, a branch of the internal pudendal artery (from the internal iliac). It is cut across here. Its wall relaxes with the trabeculae, and it gives off the helicine arteries. Atherosclerosis of the pelvic arteries is the commonest cause of erectile dysfunction from too little inflow.' },
    { id: 'micro-cv-nerve', name: 'Cavernous nerve endings', kind: `varicosities drawn ${um(C.VARICOSITY_DRAWN)}, about eight times too large`, cls: 'organ', color: [0.9, 0.78, 0.18], geometry: fin(merge(nerve)), label: at(NERVES[0][12][0], NERVES[0][12][1]),
      clue: 'Fine autonomic fibres along the walls between the blood spaces, from the sacral spinal cord by way of fibres that pass beside the prostate; their swellings release the gas that starts it all.',
      description: 'Endings of the cavernous nerves: parasympathetic fibres from the sacral cord (S2 to S4, through the pelvic splanchnic nerves and the pelvic plexus, running beside the prostate) and sympathetic fibres (T11 to L2). Their varicosities release nitric oxide made by neuronal NOS (nitrergic, non-adrenergic non-cholinergic), with acetylcholine, to start an erection; the sympathetic ones release noradrenaline that keeps the muscle contracted at rest and ends the erection. The cavernous nerves can be injured in radical prostatectomy.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the nerve varicosities (about eight times too large) and the endothelium, drawn as a line. The tunica is drawn ${C.TUNICA} µm thick, the thinnest value measured round the corpus (0.8 to 2.2 mm, Hsu and others 1994); the block shows ${C.CAVERNOUS_DRAWN} µm of the cavernous tissue under it, from the cavernous artery outwards.`,
    'Drawn as a histological section: the trabeculae are the cut face of the slab, and the sinusoids, venules and arteries are cut open on it. The sizes and number of the sinusoids, the coils of the helicine arteries and the share of the tunica in each layer are drawn, not measured.',
    'Where it is: the two corpora cavernosa of the penis and, with a thinner tunica, the corpus spongiosum round the urethra; the glans has no tunica. The clitoris is built the same way (it arises from the same cells as the glans penis, OpenStax 27.2): its body and crura are corpora cavernosa and the bulbs of the vestibule are spongy tissue, with the same nerves and the same NO and cGMP chain.',
    'The motion is schematic: the order follows the textbooks; the amounts are drawn, and the sinusoids are drawn opening in depth only (not in width), so that the trabeculae stay where they are.',
  ];
  return { parts, facts };
}

/**
 * Flaccid to erect and back, on the section. The order and the chain (NO, soluble guanylyl cyclase, cGMP, protein kinase G;
 * PDE5; veno-occlusion against the tunica) are from OpenStax A&P 2e 27.1 as quoted in bodymotion/reproduction.ts, and agree
 * with that state on the body and with the cGMP arm of the receptors scene; the amounts and all the timing are drawn.
 */
const ER = {
  /** where each step begins, as shares of the sequence. Drawn: no time is given; the order is the textbooks' (and the body's erection state) */
  AT_DRAWN: { signal: 0.14, relax: 0.3, occlude: 0.48, pde5: 0.64, detumescence: 0.8 },
  /** the seconds it plays in. Drawn */
  SHOWN_DRAWN: 28,
};
function erection(): Motion {
  const A = ER.AT_DRAWN, sm = (a: number, b: number, t: number) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
  /** how full the sinusoids are: 0 slit-like, 1 full. Drawn */
  const fill = (t: number) => sm(A.relax, A.occlude - 0.02, t) * (1 - sm(A.detumescence + 0.02, 0.95, t));
  const no = (t: number) => sm(A.signal, A.signal + 0.06, t) * (1 - sm(A.detumescence - 0.04, A.detumescence + 0.06, t));
  const outflow = (t: number) => 1 - 0.92 * sm(A.occlude - 0.04, A.occlude + 0.06, t) * (1 - sm(A.detumescence + 0.04, 0.95, t));
  const inflow = (t: number) => 0.15 + 0.85 * sm(A.relax - 0.04, A.relax + 0.04, t) * (1 - 0.6 * sm(A.occlude, A.occlude + 0.1, t)) * (1 - sm(A.detumescence, A.detumescence + 0.06, t));
  const slit = C.SLIT_DRAWN, K = [0, A.relax, A.relax + 0.06, A.occlude - 0.02, A.detumescence + 0.02, 0.88, 0.95, 1];
  const rowKeys = (y: number): Key[] => K.map((at) => ({ at, scale: [1, slit + (1 - slit) * fill(at), 1] as Vec3 }));
  const tint = (c: Vec3, pts: [number, number][]): Key[] => pts.map(([at, tint]) => ({ at, color: c, tint }));
  const venY = YT; // the venules are flattened up against the inner surface of the tunica
  // the paths of the blood: in through the helicine arteries; out from the outer sinusoids, through the plexus and the emissary vein
  const inPaths: Vec3[][] = HELICINE.map((h) => coilPts(h.from, h.to).map((p) => [p.x, p.y, 8] as Vec3));
  const outPaths: Vec3[][] = [-560, -280, 0, 280, 560].map((x) => [[x, ROWS[0].y, 8], [x + 30, VEN_Y, 8], [EMI_X, VEN_Y, 8], [EMI_X + 40, YI, 8], [EMI_X + 110, Y1 + 20, 8]] as Vec3[]);
  const noPaths: Vec3[][] = [...NERVES.flatMap((n) => n.filter((_, k) => k % 2).map(([x, y], k) => [[x, y, 8], [x + (k % 2 ? 30 : -30), y + (k % 3 ? 40 : -40), 8]] as Vec3[])),
    ...ROWS[1].xs.map((x) => [[x, ROWS[1].y + ROWS[1].size[1], 8], [x + 20, ROWS[1].y + ROWS[1].size[1] + 50, 8]] as Vec3[])];
  const N = 96, cg = sample(no, N), fl = sample(fill, N), of = sample(outflow, N);
  return {
    kind: 'schematic', seconds: 60, shown: ER.SHOWN_DRAWN, loop: true, uneven: true, span: 'Flaccid, erect and flaccid again',
    units: { per: C.U, origin: [0, 1.2, 0] },
    note: 'A diagram of the sequence on a drawn section of the corpus cavernosum: the order and the chain of messengers are the textbook ones (OpenStax 27.1, as in the erection state on the body and the receptors scene); how far the spaces open, how far the venules flatten, the dots (nitric oxide and blood, far too large) and the curves are drawn. The sinusoids are drawn opening in depth only.',
    scale: 'Not to one time scale: the steps are shown at about equal length. In life the change from flaccid to full erection takes seconds to a minute or so and an erection may last many minutes; no times are given in the sources used, so none are drawn.',
    phases: [
      { at: 0, name: 'Flaccid: the muscle is contracted', look: ['Trabecular smooth muscle', 'Sinusoids (cavernous spaces)'],
        text: 'At rest sympathetic fibres (noradrenaline on α1 receptors) keep the trabecular smooth muscle and the helicine arteries contracted. The sinusoids are collapsed slits, only slowly perfused, and the subtunical venules are open: what little blood comes in drains freely through the emissary veins.' },
      { at: A.signal, name: 'Nitric oxide from nerves and endothelium', look: ['Cavernous nerve endings', 'Sinusoidal endothelium'],
        text: 'Arousal or a genital reflex drives the sacral parasympathetic neurons (S2 to S4); their fibres reach the corpora as the cavernous nerves, whose varicosities release nitric oxide (neuronal NOS). The endothelium lining the sinusoids adds more (endothelial NOS), especially once blood starts to flow. NO is a gas: it diffuses straight into the smooth muscle cells.' },
      { at: A.relax, name: 'cGMP relaxes the muscle: the sinusoids fill', look: ['Helicine arteries', 'Sinusoids (cavernous spaces)'],
        text: 'In the smooth muscle NO switches on soluble guanylyl cyclase, which makes cGMP from GTP; cGMP activates protein kinase G, calcium falls and the muscle relaxes (the same arm as in the receptors scene). The helicine arteries widen and straighten, arterial blood pours in, and the sinusoids open out from slits into large blood-filled spaces.' },
      { at: A.occlude, name: 'Veno-occlusion against the tunica', look: ['Subtunical venular plexus', 'Tunica albuginea: inner circular layer'],
        text: 'The swelling sinusoids press the thin-walled subtunical venules flat against the inner layer of the tunica albuginea, and the stretched tunica pinches the emissary veins: blood comes in but can hardly leave. The pressure rises until the corpora are rigid, held by the tough two-layered tunica. This step is passive; when it fails (venous leak) an erection cannot be kept.' },
      { at: A.pde5, name: 'PDE5 and its inhibitors', look: ['Trabecular smooth muscle'],
        text: 'Phosphodiesterase 5 (PDE5) in the smooth muscle breaks cGMP down to GMP all the time; the erection lasts while NO makes cGMP faster than PDE5 removes it. Sildenafil and the other PDE5 inhibitors slow the breakdown, so they need the nerve signal (and NO) to work. With nitrate drugs, which also raise cGMP, they can drop blood pressure dangerously.' },
      { at: A.detumescence, name: 'Detumescence', look: ['Emissary vein', 'Trabecular smooth muscle'],
        text: 'After ejaculation, or when arousal ends, sympathetic noradrenaline contracts the trabecular muscle and the helicine arteries again and PDE5 clears the cGMP. Inflow falls, the sinusoids shrink back to slits, the venules reopen and the blood drains out. An erection lasting over 4 hours (priapism) is an emergency: in the common low-flow form the trapped blood loses its oxygen and the tissue can scar.' },
    ],
    tracks: [
      // the sinusoids open in depth row by row (each row squashed about its own line when flaccid), and their lining with them
      ...ROWS.flatMap((r) => [
        { kind: 'keys' as const, part: 'Sinusoids (cavernous spaces)', within: rowBox(r), pivot: [0, r.y, 0] as Vec3, keys: rowKeys(r.y) },
        { kind: 'keys' as const, part: 'Sinusoidal endothelium', within: rowBox(r), pivot: [0, r.y, 0] as Vec3, glow: 0.6, keys: rowKeys(r.y).map((k) => ({ ...k, color: [0.6, 1, 0.65] as Vec3, tint: 0.8 * no(k.at) * (1 - fill(k.at) * 0.4) })) },
      ]),
      // the venules flattened up against the tunica, and reopened
      { kind: 'keys', part: 'Subtunical venular plexus', pivot: [0, venY, 0], keys: [{ at: 0, scale: 1 }, { at: A.occlude - 0.04, scale: 1 }, { at: A.occlude + 0.05, scale: [1, 0.25, 1] }, { at: A.detumescence + 0.03, scale: [1, 0.25, 1] }, { at: 0.92, scale: 1 }] },
      { kind: 'keys', part: 'Emissary vein', keys: tint([0.12, 0.12, 0.2], [[0, 0], [A.occlude - 0.02, 0], [A.occlude + 0.06, 0.6], [A.detumescence + 0.03, 0.6], [0.92, 0]]) },
      // the muscle: contracted (dark) at rest, relaxed (pale) in erection
      { kind: 'keys', part: 'Trabecular smooth muscle', keys: [...tint([0.36, 0.12, 0.14], [[0, 0.75], [A.relax - 0.02, 0.75], [A.relax + 0.08, 0]]), ...tint([0.36, 0.12, 0.14], [[A.detumescence - 0.01, 0], [A.detumescence + 0.08, 0.75], [1, 0.75]])] },
      { kind: 'keys', part: 'Helicine arteries', glow: 0.5, keys: tint([1, 0.45, 0.35], [[0, 0], [A.relax - 0.03, 0], [A.relax + 0.05, 0.7], [A.occlude + 0.06, 0.35], [A.detumescence, 0.35], [A.detumescence + 0.06, 0], [1, 0]]) },
      { kind: 'keys', part: 'Cavernous nerve endings', glow: 1, keys: tint([0.4, 1, 0.5], [[0, 0], [A.signal - 0.01, 0], [A.signal + 0.03, 0.9], [A.relax + 0.08, 0.6], [A.detumescence - 0.04, 0.4], [A.detumescence + 0.02, 0], [1, 0]]) },
      { kind: 'flow', name: 'Nitric oxide (a marker, far too large)', paths: noPaths, count: 80, radius: 6, colors: [[0.4, 1, 0.5]], spread: 14, emit: [A.signal, A.occlude], life: 0.06, brightness: 1.4 },
      { kind: 'flow', name: 'Arterial blood flowing in (far too large)', paths: inPaths, count: 70, radius: 7, colors: [[1, 0.35, 0.3]], laps: 6, speed: sample(inflow, N) },
      { kind: 'flow', name: 'Venous blood leaving', paths: outPaths, count: 50, radius: 7, colors: [[0.45, 0.5, 1]], laps: 5, speed: sample(outflow, N) },
      { kind: 'trace', title: 'In the corpus (drawn shapes, not measurements)', x: { label: 'flaccid → erect → flaccid', unit: '', min: 0, max: 1 }, y: { label: 'relative', unit: '', min: 0, max: 1.05 }, drawn: true, height: 104,
        series: [{ name: 'NO and cGMP', color: '#5ff08a', values: cg }, { name: 'Sinusoids filled', color: '#e04848', values: fl }, { name: 'Venous outflow', color: '#6a86ff', values: of }],
        times: [{ x: A.relax, label: 'muscle relaxes' }, { x: A.occlude, label: 'venules shut' }, { x: A.detumescence, label: 'PDE5, sympathetic' }] },
      { kind: 'readout', items: [
        { label: 'Starts it', unit: '', text: 'parasympathetic S2–S4, cavernous nerves: NO (nNOS), then endothelium (eNOS)', wide: true },
        { label: 'Chain', unit: '', text: 'NO → soluble guanylyl cyclase → cGMP → protein kinase G → less Ca²⁺ → smooth muscle relaxes', wide: true },
        { label: 'Holds it', unit: '', text: 'subtunical venules pressed against the tunica albuginea (passive)', wide: true },
        { label: 'Ends it', unit: '', text: 'PDE5 (cGMP → GMP) and sympathetic noradrenaline (α1)', wide: true },
      ], note: 'Steady statements from OpenStax A&P 2e 27.1 and Boston University\'s anatomy page, not numbers worked out; the curves above are drawn shapes.' },
    ],
  };
}

export const scene: MicroScene = {
  key: 'cavernosum', title: 'Erectile tissue: corpus cavernosum', view: [0.15, 0.1, 1], study: ['reproductive'], build: cavernosum, motion: erection(),
  names: ["Tunica albuginea: outer longitudinal layer", "Tunica albuginea: inner circular layer", "Subtunical venular plexus", "Emissary vein", "Sinusoids (cavernous spaces)", "Sinusoidal endothelium", "Trabecular smooth muscle", "Helicine arteries", "Cavernous artery", "Cavernous nerve endings"],
  of: (o) => /corpus cavernosum|corpus spongiosum|glans penis|bulb of (penis|vestibule)|(body|crus|glans) of clitoris/i.test(o.name),
  blurb: 'A section of erectile tissue from the cavernous artery out to the two-layered tunica albuginea: blood spaces lined by endothelium between trabeculae of smooth muscle, helicine arteries, the venules under the tunica, and the nerve endings; it goes from flaccid to erect and back.',
};
