import * as THREE from 'three';
import { blob, rng, merge, V, plate, stick, sample, type MicroPart, type MicroScene, type Motion, type Key, type Vec3 } from './kit.ts';

/**
 * Gout and pseudogout: two drops of joint fluid from a flare, side by side under the microscope, as a polarising microscope
 * with a first-order red compensator shows them. In micrometres, then enlarged by one factor. Sources opened: the MSD
 * Manual Professional table "Microscopic Examination of Crystals in Joints" (shapes, sizes, strength and sign of
 * birefringence; https://www.msdmanuals.com/professional/multimedia/table/microscopic-examination-of-crystals-in-joints);
 * Merck Manual Professional, Gout and Calcium Pyrophosphate Deposition Disease (fluid, causes, drugs; URLs below);
 * Wikipedia, Gout (last resort: the urate crystals show "yellow color when aligned parallel to the axis of the red
 * compensator"; about half of cases at the base of the big toe; https://en.wikipedia.org/wiki/Gout).
 * Pseudogout: "rhomboid- or rod-shaped crystals in synovial fluid that are not birefringent, or are weakly positively birefringent"; arthritis usually "in the knee, wrist, or other large peripheral joints"; deposits become "more common with age"; linked with hyperparathyroidism, hemochromatosis, hypomagnesemia and hypophosphatasia; chondrocalcinosis alone needs no treatment; "Treatment of acute CPPD disease is similar to that for acute gout" (Merck Manual Professional, Calcium Pyrophosphate Deposition Disease, opened; https://www.merckmanuals.com/professional/musculoskeletal-and-connective-tissue-disorders/crystal-induced-arthritides/calcium-pyrophosphate-deposition-disease).
 */
const G = {
  /** metres of the scene per micrometre: 2000 times life size */
  U: 2e-3,
  /** a crystal's length. measured: monosodium urate "Needle- or rod-like", 2–15 um, strong birefringence, negative elongation; calcium pyrophosphate dihydrate "Rhomboid- or rod-like", 2–15 um, "Weak, or often none", positive (MSD Manual Professional, Microscopic Examination of Crystals in Joints, table; https://www.msdmanuals.com/professional/multimedia/table/microscopic-examination-of-crystals-in-joints). Drawn within that range */
  MSU_LEN: [5, 14] as [number, number], CPP_LEN: [4, 9] as [number, number],
  /** how thick a needle and how wide a rhomboid are drawn (um). Drawn: no width is given in the table */
  MSU_WIDTH_DRAWN: 0.8, CPP_WIDTH_DRAWN: 2.6,
  /** a neutrophil, across. measured: 12-15 um (as in blood.ts, Histology Guide, University of Minnesota) */
  NEUTROPHIL: 12,
  /** each drop of fluid on the slide, the part of it in view (um). Drawn */
  FIELD_DRAWN: 34,
  /** the joint fluid in a flare of gout. measured: "usually 2,000 to 100,000 white blood cells/mcL, with > 80% polymorphonuclear white blood cells"; "needle-shaped, strongly negatively birefringent urate crystals"; hyperuricaemia, "serum urate > 6.8 mg/dL [> 0.4 mmol/L]", "is almost always present"; decreased renal excretion "is by far the most common cause of hyperuricemia"; triggers include trauma, infection, surgery, thiazide diuretics and purine-rich food or alcohol; the first flare "is usually monoarticular and often involves the first metatarsophalangeal joint"; "Tophi are MSU crystal aggregates that most often develop in joint and cutaneous tissue"; flares: NSAIDs in high doses, colchicine 1.2 mg then 0.6 mg an hour later, best within 12 to 24 hours, or prednisone about 0.5 mg/kg; long term "Blocking urate production with xanthine oxidase inhibitors (XOI) (allopurinol or febuxostat)" to "< 6 mg/dL (< 0.35 mmol/L)" (Merck Manual Professional, Gout, opened; https://www.merckmanuals.com/professional/musculoskeletal-and-connective-tissue-disorders/crystal-induced-arthritides/gout) */
  WBC_PER_UL: [2000, 100000] as [number, number], PMN_PCT: 80, URATE_HIGH_MG_DL: 6.8, URATE_TARGET_MG_DL: 6, COLCHICINE_MG: [1.2, 0.6] as [number, number],
};

/**
 * Joint fluid read by group, as the readout's table and the last step. measured: the Merck Manual Professional table
 * "Classification of Synovial Effusions" (https://www.merckmanuals.com/professional/multimedia/table/classification-of-synovial-effusions):
 * appearance "Clear", "Straw-colored, clear", "Yellow, cloudy", "Turbid or purulent", "Bloody"; white cells /µL "<200",
 * "200–1,000", "1,000–50,000", "5,000–>100,000", "Affected by amount of blood"; neutrophils "<25", "<25", ">50", "Usually
 * >85" %; culture "Often positive" only when infected; infected counts are lower with less virulent organisms (gonococcal,
 * Lyme, tuberculous, fungal) or partial treatment; noninfectious effusions "rarely" reach 100,000. Viscosity (high in normal
 * and osteoarthritic fluid, low in inflammatory and septic, variable when bloody): Wikipedia, Template:Synovial fluid
 * analysis (last resort; it cites Flynn et al., Oxford American Handbook of Clinical Medicine 2013, and Seidman and Limaiem,
 * Synovial Fluid Analysis, StatPearls), which draws the lines elsewhere (osteoarthritis under 5,000, inflammatory
 * 2,000–50,000, septic over 50,000 with over 75 % neutrophils): the cut-offs differ between sources and overlap in life
 */
const FLUID_GROUPS = [
  { name: 'Normal', look: 'clear', viscosity: 'high', wbc: '< 200 white cells/µL', pmn: '< 25 %' },
  { name: 'Non-inflammatory (osteoarthritis, trauma)', look: 'straw-coloured, clear', viscosity: 'high', wbc: '200–1,000 white cells/µL', pmn: '< 25 %' },
  { name: 'Inflammatory (rheumatoid, gout, CPP)', look: 'yellow, cloudy', viscosity: 'low', wbc: '1,000–50,000 white cells/µL', pmn: '> 50 %' },
  { name: 'Septic (infected)', look: 'turbid, purulent', viscosity: 'low', wbc: '5,000 to > 100,000 white cells/µL', pmn: 'usually > 85 %' },
  { name: 'Haemorrhagic (trauma, haemophilia, anticoagulants)', look: 'bloody', viscosity: 'variable', wbc: 'white cells set by the blood in it', pmn: 'not graded' },
];

/** the two drops (um): gout on the left, pseudogout on the right */
const GOUT: Vec3 = [-40, 0, 0], PSEUDO: Vec3 = [40, 0, 0], AXIS: Vec3 = [0, 44, 2];
const C = { field: [0.5, 0.5, 0.47] as Vec3, magenta: [0.72, 0.24, 0.55] as Vec3, plain: [0.85, 0.85, 0.82] as Vec3, yellow: [1, 0.86, 0.15] as Vec3, blue: [0.25, 0.5, 1] as Vec3, paleYellow: [0.95, 0.82, 0.35] as Vec3, paleBlue: [0.42, 0.5, 0.95] as Vec3 };

function crystals() {
  const { U } = G, rand = rng(613), R = G.FIELD_DRAWN;
  const field = [blob(R, R, 0.6, GOUT[0], GOUT[1], -1.2, 40), blob(R, R, 0.6, PSEUDO[0], PSEUDO[1], -1.2, 40)];
  /** a needle, its long axis at angle a (radians from the x axis) */
  const needle = (x: number, y: number, a: number, len: number) => stick(V(x - (Math.cos(a) * len) / 2, y - (Math.sin(a) * len) / 2, 0.6), V(x + (Math.cos(a) * len) / 2, y + (Math.sin(a) * len) / 2, 0.6), G.MSU_WIDTH_DRAWN / 2, 6, true);
  /** a rhomboid (a parallelogram plate), its long axis at angle a */
  const rhomb = (x: number, y: number, a: number, len: number) => { const w = G.CPP_WIDTH_DRAWN, sk = w * 0.6, pts = [[-len / 2, -w / 2], [len / 2 - sk, -w / 2], [len / 2, w / 2], [-len / 2 + sk, w / 2]].map(([u, v]) => new THREE.Vector2(x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a))); return plate(pts, 0.2, 0.9); };
  const lenOf = (r: [number, number]) => r[0] + rand() * (r[1] - r[0]);
  // the neutrophils, three in each drop; a crystal inside some of them (phagocytosed)
  const cells: THREE.BufferGeometry[] = [], nuclei: THREE.BufferGeometry[] = [], cellAt: Vec3[] = [];
  const cellSpots: [number, number][] = [[-14, 12], [10, -14], [16, 14]];
  for (const c of [GOUT, PSEUDO]) for (const [dx, dy] of cellSpots) {
    const x = c[0] + dx, y = c[1] + dy, r = G.NEUTROPHIL / 2; cellAt.push([x, y, 0]);
    cells.push(blob(r, r * 0.95, 1.6, x, y, -0.2, 24));
    for (const [nx, ny] of [[-2.2, 1.2], [0.4, 2.3], [2.4, 0.4], [0.8, -2.2]]) nuclei.push(blob(1.7, 1.5, 1.0, x + nx, y + ny, 1.2, 8));
  }
  // the crystals, each lying roughly left–right (along the compensator's axis as it starts) or up–down, a little scattered
  const msu: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []], cpp: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []];
  const scatter = (c: Vec3, n: number, make: (x: number, y: number, a: number) => THREE.BufferGeometry, into: [THREE.BufferGeometry[], THREE.BufferGeometry[]], inCells: number[]) => {
    let k = 0;
    for (const i of inCells) { const p = cellAt[i], ud = k++ % 2; into[ud].push(make(p[0] + 1.5, p[1] - 1.5, (ud ? Math.PI / 2 : 0) + (rand() - 0.5) * 0.3)); }
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0;
      for (let tries = 0; tries < 30; tries++) { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (R - 7); x = c[0] + Math.cos(a) * d; y = c[1] + Math.sin(a) * d; if (cellAt.every((q) => Math.hypot(q[0] - x, q[1] - y) > G.NEUTROPHIL / 2 + 6)) break; }
      const ud = i % 2; into[ud].push(make(x, y, (ud ? Math.PI / 2 : 0) + (rand() - 0.5) * 0.35));
    }
  };
  scatter(GOUT, 14, (x, y, a) => needle(x, y, a, lenOf(G.MSU_LEN)), msu, [0, 1]);
  scatter(PSEUDO, 10, (x, y, a) => rhomb(x, y, a, lenOf(G.CPP_LEN)), cpp, [3, 5]);
  // the compensator's axis, drawn as a double-headed arrow over the two drops
  const ax = merge([stick(V(AXIS[0] - 12, AXIS[1], AXIS[2]), V(AXIS[0] + 12, AXIS[1], AXIS[2]), 0.5, 6), ...[-1, 1].map((s) => new THREE.ConeGeometry(1.4, 3, 10).rotateZ(-s * Math.PI / 2).translate(AXIS[0] + s * 13.5, AXIS[1], AXIS[2]))]);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = 1) => new THREE.Vector3(x * U, y * U + lift, z * U);
  const parts: MicroPart[] = [
    { id: 'micro-cr-field', name: 'Joint fluid on the slide', kind: `two drops · ${G.FIELD_DRAWN * 2} µm of each in view`, cls: 'organ', color: [0.62, 0.2, 0.48], geometry: fin(merge(field)), label: at(GOUT[0] - 22, GOUT[1] - 24),
      clue: 'What is drawn off a swollen knee or toe with a needle and spread on glass: between crossed polarisers with a red plate its background looks magenta.',
      description: `Joint (synovial) fluid taken with a needle from a hot, swollen joint: gout on the left, pseudogout on the right. In a flare it is inflammatory, usually ${G.WBC_PER_UL[0].toLocaleString()} to ${G.WBC_PER_UL[1].toLocaleString()} white cells per µL, over ${G.PMN_PCT} % of them neutrophils (Merck), so infection must be ruled out by culture as well. Under a polarising microscope with a first-order red compensator the background is magenta and birefringent crystals stand out yellow or blue.` },
    { id: 'micro-cr-neut', name: 'Neutrophils', kind: `${G.NEUTROPHIL} µm · lobed nucleus`, cls: 'organ', color: [0.86, 0.8, 0.86], geometry: fin(merge([...cells, ...nuclei])), label: at(cellAt[2][0] + 6, cellAt[2][1] + 4),
      clue: 'The white cells that crowd the fluid in a flare; they swallow the crystals, and that sets off the inflammation.',
      description: 'Neutrophils, the white cells that fill the joint fluid in a crystal flare, each with a nucleus of three to five lobes. They engulf the crystals (a crystal inside a white cell, or outside it, is diagnostic: Merck); the crystals activate the inflammasome in them and in the macrophages of the synovium, releasing interleukin-1, which brings more neutrophils: the joint becomes red, hot and very painful within hours. Colchicine works here, on the neutrophils\' microtubules, and blocking IL-1 also works.' },
    { id: 'micro-cr-msu-lr', name: 'Urate needles lying left–right', kind: `monosodium urate · ${G.MSU_LEN[0]}–${G.MSU_LEN[1]} µm`, cls: 'organ', color: C.plain, geometry: fin(merge(msu[0])), label: at(GOUT[0] + 4, GOUT[1] - 4),
      clue: 'Needle-shaped crystals from a gouty toe, set along the red plate\'s axis: bright yellow, the sign of strong negative birefringence.',
      description: 'Monosodium urate crystals: needle- or rod-shaped, 2 to 15 µm long, strongly negatively birefringent (MSD table). Under the red compensator a negatively birefringent crystal is yellow when its long axis lies parallel to the compensator\'s axis and blue when it lies across it (Wikipedia, Gout). These lie left–right, along the axis as it starts: yellow. Found free in the fluid or inside neutrophils, during a flare and often between flares too.' },
    { id: 'micro-cr-msu-ud', name: 'Urate needles lying up–down', kind: `monosodium urate · ${G.MSU_LEN[0]}–${G.MSU_LEN[1]} µm`, cls: 'organ', color: C.plain, geometry: fin(merge(msu[1])), label: at(GOUT[0] - 6, GOUT[1] + 22),
      clue: 'The same gout crystals turned a quarter turn, across the red plate\'s axis: they show blue.',
      description: 'The same monosodium urate needles, lying across the compensator\'s axis: blue. Turning the compensator (in practice, the microscope\'s stage) a quarter turn swaps the two colours. That swap, yellow along and blue across, is what tells negative birefringence (urate) from positive (calcium pyrophosphate), which does the opposite.' },
    { id: 'micro-cr-cpp-lr', name: 'CPP crystals lying left–right', kind: `calcium pyrophosphate dihydrate · ${G.CPP_LEN[0]}–${G.CPP_LEN[1]} µm`, cls: 'organ', color: C.plain, geometry: fin(merge(cpp[0])), label: at(PSEUDO[0] - 4, PSEUDO[1] - 6),
      clue: 'Short, blunt rhomboids from an older person\'s knee or wrist, set along the red plate\'s axis: faintly blue, weakly positive.',
      description: 'Calcium pyrophosphate dihydrate (CPP) crystals of pseudogout: rhomboid- or rod-shaped, 2 to 15 µm, weakly positively birefringent or not birefringent at all (MSD table; Merck). Positive birefringence is the opposite of urate: blue along the compensator\'s axis, yellow across it (this follows from the sign; the source opened for the colours states it for urate). Their colours are faint, and many show none: they are easy to miss. Drawn left–right, along the axis as it starts: pale blue.' },
    { id: 'micro-cr-cpp-ud', name: 'CPP crystals lying up–down', kind: `calcium pyrophosphate dihydrate · ${G.CPP_LEN[0]}–${G.CPP_LEN[1]} µm`, cls: 'organ', color: C.plain, geometry: fin(merge(cpp[1])), label: at(PSEUDO[0] + 2, PSEUDO[1] + 24),
      clue: 'Pseudogout\'s rhomboids set across the red plate\'s axis: faintly yellow.',
      description: 'The same calcium pyrophosphate crystals across the compensator\'s axis: faintly yellow. Pseudogout (acute CPP crystal arthritis) usually strikes the knee, the wrist or another large joint of an older person; an X-ray often shows calcium in the cartilage (chondrocalcinosis), which alone needs no treatment. It is linked with hyperparathyroidism, haemochromatosis, low magnesium and hypophosphatasia (Merck).' },
    { id: 'micro-cr-axis', name: 'Compensator axis', kind: 'the slow axis of the red plate · a sign, not a thing on the slide', cls: 'organ', color: [0.95, 0.95, 0.95], geometry: fin(ax), label: at(AXIS[0] + 16, AXIS[1]),
      clue: 'The direction marked on the red plate of a polarising microscope: a crystal\'s colour depends on how it lies to this line.',
      description: 'The axis of the first-order red compensator, the plate slid into a polarising microscope between the crossed polarisers. It is not part of the specimen: the arrow is drawn to show which way it lies. What a crystal\'s colour means depends on its angle to this line, which is why a crystal is judged by its colour along and across it, not by colour alone.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size; the needles are drawn ${G.MSU_WIDTH_DRAWN} µm thick and the rhomboids ${G.CPP_WIDTH_DRAWN} µm wide (no width is given in the sources). The crystals are drawn within the measured 2 to 15 µm (MSD table).`,
    'Drawn, not photographed: the colours are those a red compensator gives in a textbook description (yellow and blue on magenta), laid on simple shapes; real crystals vary in brightness with their angle and thickness, and many CPP crystals show no colour at all.',
    `Gout in numbers (Merck): urate above ${G.URATE_HIGH_MG_DL} mg/dL is almost always present; the long-term target on treatment is under ${G.URATE_TARGET_MG_DL} mg/dL. Tophi, the chalky deposits of urate in and round joints and in the skin (ear, elbow, fingers), are millimetres across and are not drawn at this scale.`,
  ];
  return { parts, facts };
}

/** The polarising microscope: bright field, then the red compensator on, turned and turned back; then the disease. Schematic */
const SHOW = {
  /** where each step begins, and how long the whole plays (s). Drawn */
  AT_DRAWN: { red: 0.14, turn: 0.3, cpp: 0.44, urate: 0.58, flare: 0.72, groups: 0.86 }, SHOWN_DRAWN: 34,
};
function microscope(): Motion {
  const A = SHOW.AT_DRAWN, t1 = A.turn + 0.04, t2 = A.cpp - 0.04, on = A.red + 0.02;
  /** a crystal's colour: plain in bright field; then along (`a`) or across (`b`) the axis, swapped while the axis is turned */
  const col = (a: Vec3, b: Vec3, tint = 0.95): Key[] => [
    { at: 0, color: C.plain, tint: 0 }, { at: A.red, color: C.plain, tint: 0 }, { at: on, color: a, tint }, { at: A.turn, color: a, tint }, { at: t1, color: b, tint }, { at: t2, color: b, tint }, { at: A.cpp, color: a, tint }, { at: 1, color: a, tint },
  ];
  const turn = sample((t) => { const s = (x: number) => Math.min(1, Math.max(0, x)); const up = s((t - A.turn) / (t1 - A.turn)), down = s((t - t2) / (A.cpp - t2)); return up - down; }, 128);
  return {
    kind: 'schematic', seconds: 60, shown: SHOW.SHOWN_DRAWN, loop: true, uneven: true, span: 'Looking at joint fluid under a polarising microscope',
    units: { per: G.U, origin: [0, 1.2, 0] },
    note: 'A diagram of what the microscopist sees and does, not a recording: the colours are the textbook rule laid on drawn crystals; the compensator is drawn turning (in practice the stage is turned), and the last three steps add no change to the picture.',
    scale: 'Not a time course: each step is shown for a few seconds. Turning the compensator takes a moment; a gout flare builds over hours, and urate builds up over years.',
    phases: [
      { at: 0, name: 'Joint fluid in a flare', look: ['Neutrophils', 'Joint fluid on the slide'],
        text: `Fluid drawn from a hot, swollen joint, seen in ordinary light: inflammatory fluid, usually ${G.WBC_PER_UL[0].toLocaleString()} to ${G.WBC_PER_UL[1].toLocaleString()} white cells per µL with over ${G.PMN_PCT} % neutrophils, and crystals, free or inside the neutrophils. Either is diagnostic of a crystal arthritis. Infection can look the same and can coexist, so the fluid is also cultured.` },
      { at: A.red, name: 'Polarised light: urate needles are strongly negative', look: ['Urate needles lying left–right', 'Urate needles lying up–down'],
        text: 'Between crossed polarisers with a first-order red compensator the background turns magenta. Monosodium urate needles (gout, left) are strongly negatively birefringent: yellow when they lie along the compensator\'s axis, blue when they lie across it. Bright and needle-shaped: easy to see.' },
      { at: A.turn, name: 'A quarter turn swaps the colours', look: ['Compensator axis', 'Urate needles lying left–right'],
        text: 'Turned a quarter turn, the same crystals change colour: the left–right needles go blue and the up–down ones yellow. Colour alone means nothing; colour along the axis is the test. Negative (urate): yellow along. Positive (calcium pyrophosphate): blue along.' },
      { at: A.cpp, name: 'Pseudogout: CPP crystals are weakly positive', look: ['CPP crystals lying left–right', 'CPP crystals lying up–down'],
        text: 'Calcium pyrophosphate dihydrate crystals (right) are rhomboid or rod-shaped and weakly positively birefringent, or not at all: faintly blue along the axis and faintly yellow across it, easily missed. Pseudogout usually affects the knee or wrist of an older person, often with calcium in the cartilage on X-ray (chondrocalcinosis), and is linked with hyperparathyroidism, haemochromatosis, low magnesium and hypophosphatasia. Its flares are treated like gout\'s.' },
      { at: A.urate, name: 'Where urate comes from', look: ['Urate needles lying left–right'],
        text: `Uric acid is the end of purine breakdown: xanthine oxidase turns hypoxanthine into xanthine and xanthine into uric acid, and humans have no uricase to break it down further. In the body's fluids it is mostly monosodium urate, barely soluble: above about ${G.URATE_HIGH_MG_DL} mg/dL, present in almost everyone with gout, it can crystallise, more readily in cool joints at the ends of the limbs. Too little excretion by the kidney is by far the commonest cause; making too much is the cause in only about one case in ten. Flares are set off by alcohol, purine-rich food, thiazide diuretics, surgery, injury or illness.` },
      { at: A.flare, name: 'The flare, tophi and the drugs', look: ['Neutrophils'],
        text: `The first flare is usually in one joint, often the base of the big toe (the first metatarsophalangeal joint; podagra): red, hot, swollen and exquisitely tender within hours. Years of high urate leave tophi, chalky lumps of urate in and round joints and in the skin. A flare is treated with a high-dose NSAID, colchicine (${G.COLCHICINE_MG[0]} mg, then ${G.COLCHICINE_MG[1]} mg an hour later, best within a day) or a corticosteroid. Long term, xanthine oxidase inhibitors, allopurinol or febuxostat, cut urate production, aiming at a urate under ${G.URATE_TARGET_MG_DL} mg/dL.` },
      { at: A.groups, name: 'Reading the fluid: five groups', look: ['Joint fluid on the slide', 'Neutrophils'],
        text: `Fluid from any swollen joint is sorted by its look, how stringy it is, and its white cells (the table below, from Merck): normal fluid is clear and viscous with under 200 cells per µL; non-inflammatory fluid (osteoarthritis, trauma) is straw-coloured and still viscous with 200 to 1,000, mostly not neutrophils; inflammatory fluid (rheumatoid arthritis, gout, pseudogout) is yellow and cloudy, its hyaluronan broken down so it is thin, with 1,000 to 50,000 cells, over half neutrophils; septic fluid is turbid or purulent with 5,000 to over 100,000, usually over 85 % neutrophils, and its culture is often positive; haemorrhagic fluid is bloody (trauma, haemophilia, anticoagulants). The bands overlap and sources draw them differently, so crystals do not rule out infection: the fluid is always cultured too.` },
    ],
    tracks: [
      { kind: 'keys', part: 'Joint fluid on the slide', keys: [{ at: 0, color: C.field, tint: 1 }, { at: A.red, color: C.field, tint: 1 }, { at: on, color: C.field, tint: 0 }, { at: 0.985, color: C.field, tint: 0 }, { at: 1, color: C.field, tint: 1 }] },
      { kind: 'keys', part: 'Neutrophils', keys: [{ at: 0, color: [0.8, 0.7, 0.85], tint: 0 }, { at: A.red, color: [0.8, 0.7, 0.85], tint: 0 }, { at: on, color: [0.55, 0.3, 0.5], tint: 0.6 }, { at: 1, color: [0.55, 0.3, 0.5], tint: 0.6 }] },
      { kind: 'keys', part: 'Urate needles lying left–right', glow: 0.5, keys: col(C.yellow, C.blue) },
      { kind: 'keys', part: 'Urate needles lying up–down', glow: 0.5, keys: col(C.blue, C.yellow) },
      { kind: 'keys', part: 'CPP crystals lying left–right', glow: 0.2, keys: col(C.paleBlue, C.paleYellow, 0.8) },
      { kind: 'keys', part: 'CPP crystals lying up–down', glow: 0.2, keys: col(C.paleYellow, C.paleBlue, 0.8) },
      { kind: 'keys', part: 'Compensator axis', keys: [{ at: 0, show: false, ease: 'step' }, { at: A.red, show: true, ease: 'step' }, { at: 0.985, show: false, ease: 'step' }] },
      { kind: 'rigid', parts: ['Compensator axis'], pivot: AXIS, turn: [0, 0, Math.PI / 2], curve: turn },
      { kind: 'readout', items: [
        { label: 'Urate (gout)', unit: '', text: 'needles, 2–15 µm, strong, negative: yellow along the axis', wide: true },
        { label: 'CPP (pseudogout)', unit: '', text: 'rhomboids or rods, 2–15 µm, weak or none, positive: blue along the axis', wide: true },
        { label: 'Gout flare fluid', unit: 'white cells/µL', text: `${G.WBC_PER_UL[0].toLocaleString()}–${G.WBC_PER_UL[1].toLocaleString()}, > ${G.PMN_PCT} % neutrophils`, wide: true },
        ...FLUID_GROUPS.map((f) => ({ label: f.name, unit: '', text: `${f.look} · viscosity ${f.viscosity} · ${f.wbc} · neutrophils ${f.pmn}`, wide: true })),
        { label: 'Urate in gout', unit: 'mg/dL', text: `> ${G.URATE_HIGH_MG_DL}` },
        { label: 'Target on treatment', unit: 'mg/dL', text: `< ${G.URATE_TARGET_MG_DL}` },
      ], note: 'Steady values from the MSD table, the Merck chapters on gout and CPP disease and Merck\'s table "Classification of Synovial Effusions" (viscosity from Wikipedia\'s synovial fluid table), not worked out; sources draw the bands differently.' },
    ],
  };
}

export const scene: MicroScene = {
  key: 'crystals', title: 'Gout and pseudogout: crystals in joint fluid', view: [0, 0.05, 1], study: ['skeletal'], build: crystals, motion: microscope(),
  names: ["Joint fluid on the slide", "Neutrophils", "Urate needles lying left–right", "Urate needles lying up–down", "CPP crystals lying left–right", "CPP crystals lying up–down", "Compensator axis"],
  of: () => false,
  blurb: 'Two drops of joint fluid under a polarising microscope with a red compensator: needle-shaped urate crystals of gout, strongly negative, and rhomboid calcium pyrophosphate crystals of pseudogout, weakly positive, among neutrophils; where urate comes from and the drugs.',
};
