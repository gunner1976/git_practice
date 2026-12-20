import * as THREE from 'three';
import { blob, merge, V, tube, type MicroPart, type MicroScene, type Motion, type Vec3, type Track } from './kit.ts';

/**
 * The circulation of the fetus at term: the three shunts. In millimetres, then enlarged by one factor. "reference":
 * the usual value of embryology and fetal echocardiography texts (see MEASUREMENTS.md for which were checked).
 */
const F = {
  /** metres of the scene per millimetre: 1.6 times life size */
  U: 1.6e-3,
  /** the heart, across. measured: heart width (cm) = 0.12 x gestational age (weeks) - 0.76, i.e. 40 mm at 40 weeks, 38 mm at 38 weeks (Lussier EC et al., PLoS One 2020;15:e0233179 (PMC7316227), Table 1; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=7316227&rettype=xml) */
  HEART: 40,
  /** vessels, across: umbilical vein, an umbilical artery, ductus venosus, ductus arteriosus, aorta, pulmonary trunk, venae cavae. measured: UV area 52.1 mm2 (= 8.1 mm across) and each UA area 15.2-15.5 mm2 (= 4.4 mm) after 30 weeks; DV 1.81 mm after 30 weeks; DA 3.6 mm (Lussier, 38 wk) to 6.3 mm (Garcia-Canadilla, 40 wk); aorta 6.3 mm annulus (38 wk), 8.7 mm ascending and 6.6 mm descending (40 wk); pulmonary 7.5 mm annulus (38 wk), 9.2 mm main artery (40 wk); SVC median 5.2 mm at 40 wk (2.5th-97.5th: 3.7-6.8); IVC 4.3 mm in third-trimester controls (Rostamzadeh S et al., Iran J Radiol 2015 (PMC4623771); Pokharel P, Ansari MA, JNMA 2017 (PMID 28598448, abstract); Lussier EC et al., PLoS One 2020 (PMC7316227); Garcia-Canadilla P et al., PLoS Comput Biol 2014 (PMC4055406), Table 1; Stefopoulou M et al., Front Pediatr 2021 (PMC8289903), Table 2; Ayas Ozkan M et al., J Clin Med 2026 (PMC12898270); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=4623771&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=28598448&rettype=abstract&retmode=text ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=7316227&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=4055406&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=8289903&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=12898270&rettype=xml) */
  UV: 8, UA: 4, DV: 2, DA: 5, AORTA: 7, PT: 8, CAVA: 6,
  /** foramen ovale. measured: mean foramen ovale width increased from 3 mm at 18 weeks to 6 mm at term (Kiserud T, Rasmussen S, Ultrasound Obstet Gynecol 2001;17:119 (PMID 11251919, abstract); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=11251919&rettype=abstract&retmode=text) */
  FO: 6,
  /** the placenta: across and thick. measured: normal placenta about 22 cm in diameter, 2 to 2.5 cm thick (Rathbun KM, Hildebrand JP, Placenta Abnormalities, StatPearls 2022 (PMID 29083591, abstract); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=29083591&rettype=abstract&retmode=text). Another StatPearls page (20 cm by 3 cm) was seen only in a search snippet */
  PLACENTA: [200, 25] as [number, number],
  /** length of umbilical cord drawn; in life it is about 500-600 mm and coiled */
  CORD_DRAWN: 150,
};

function fetal() {
  const { U } = F, t = (p: [number, number, number][], d: number, n = 6) => tube(p.map(([x, y, z]) => V(x, y, z)), d / 2, 10, n);
  const nav: [number, number, number] = [0, -34, 34];
  const ra = blob(11, 12, 10, -13, 70, 2, 16), rv = blob(11, 13, 10, -5, 51, 8, 16), la = blob(10, 10, 9, 9, 74, -8, 16), lv = blob(10, 14, 9, 12, 53, 0, 16);
  const fo = new THREE.TorusGeometry(F.FO / 2, 1, 8, 20).rotateY(Math.PI / 2).translate(-2.5, 73, -3);
  const svc = t([[-17, 122, -4], [-16, 100, -2], [-14, 82, 0]], F.CAVA), ivc = t([[-10, -40, -14], [-10, 0, -12], [-11, 30, -6], [-13, 58, 0]], F.CAVA);
  const pt = merge([t([[-4, 62, 10], [-1, 78, 8], [2, 90, 0]], F.PT), t([[2, 90, 0], [-10, 92, -8], [-24, 86, -10]], 3), t([[2, 90, 0], [12, 94, -10], [26, 86, -12]], 3)]);
  const da = t([[2, 90, 0], [7, 95, -6], [11, 96, -12]], F.DA, 4);
  const aorta = merge([t([[10, 64, 0], [6, 82, 2], [6, 98, -2], [10, 102, -10], [11, 96, -14], [9, 60, -18], [7, 0, -18], [5, -52, -16]], F.AORTA, 8), t([[6, 99, -3], [4, 112, -4], [2, 124, -4]], 4), t([[9, 101, -8], [14, 114, -8], [16, 124, -8]], 4), t([[5, -52, -16], [-8, -66, -14]], 4), t([[5, -52, -16], [18, -66, -14]], 4)]);
  const ua = merge([-1, 1].map((s) => t([[5 + s * 9, -62, -14], [s * 16, -60, 4], [s * 9, -44, 26], [s * 3, -36, 33], [s * 3 + 30, -44, 60], [s * 3 + 70, -70, 80], [110 + s * 6, -96, 70 + s * 4]], F.UA, 6)));
  const uv = t([[112, -92, 72], [72, -64, 84], [32, -40, 62], nav, [-3, -22, 28], [-7, -4, 18], [-9, 6, 8]], F.UV, 7);
  const dv = t([[-9, 6, 8], [-10, 14, 0], [-11, 24, -5]], F.DV, 4), portal = t([[-9, 6, 8], [-18, 8, 6], [-28, 12, 4]], 4, 4);
  const liver = new THREE.SphereGeometry(1, 28, 18, Math.PI, Math.PI).scale(30, 17, 20).translate(-12, 14, 0);
  const lungs = merge([blob(14, 24, 12, -30, 80, -12, 16), blob(13, 23, 12, 30, 80, -14, 16)]);
  const placenta = new THREE.CylinderGeometry(F.PLACENTA[0] / 2, F.PLACENTA[0] / 2 * 0.94, F.PLACENTA[1], 40).rotateZ(-0.5).rotateX(0.3).translate(190, -150, 60);
  const cordEnd = t([[112, -92, 72], [130, -106, 70], [150, -122, 66]], 12, 4);

  const cx = 70, cy = -20, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(-cx, -cy, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3((x - cx) * U, (y - cy) * U + lift, z * U);
  const mm = (v: number) => `${v} mm`;
  const parts: MicroPart[] = [
    { id: 'micro-fc-uv', name: 'Umbilical vein', kind: `${mm(F.UV)} · the richest blood`, cls: 'artery', color: [0.85, 0.1, 0.08], geometry: fin(uv), label: at(32, -40, 62 + F.UV / 2),
      clue: 'The single vessel that brings blood back from the placenta. Though a vein, it carries the best-oxygenated blood the fetus has.',
      description: 'One vein carries blood from the placenta, through the cord and the navel, to the liver: oxygenated (about 80% saturated) and full of nutrients. After birth it closes and becomes the round ligament of the liver.' },
    { id: 'micro-fc-dv', name: 'Ductus venosus', kind: `${mm(F.DV)} · past the liver`, cls: 'artery', color: [0.8, 0.2, 0.2], geometry: fin(dv), label: at(-10, 14, 2),
      clue: 'The first of the three shunts: a short channel that lets part of the blood arriving from the placenta skip the liver and go straight to the great vein below the heart.',
      description: 'A shunt through the liver: it carries part of the umbilical vein\'s blood (about a quarter in the human fetus: 30% at mid-pregnancy, 20% near term) straight into the inferior vena cava, bypassing the liver\'s capillaries, so that oxygen-rich blood reaches the heart quickly. It closes within days of birth (the ligamentum venosum).' },
    { id: 'micro-fc-ivc', name: 'Inferior vena cava', kind: `${mm(F.CAVA)} · mixed`, cls: 'vein', color: [0.6, 0.2, 0.45], geometry: fin(ivc), label: at(-10, 0, -9),
      clue: 'The great vein from the lower body. Above the liver it carries a mixture: used blood from the legs with fresh blood from the placenta, aimed at the opening between the two upper chambers.',
      description: 'Blood from the lower body, joined by the placental blood from the ductus venosus. Where it enters the right atrium, the stream is directed across the chamber at the foramen ovale.' },
    { id: 'micro-fc-fo', name: 'Foramen ovale', kind: `${mm(F.FO)} · right atrium to left`, cls: 'organ', color: [0.9, 0.75, 0.15], geometry: fin(fo), label: at(-2.5, 76, -3),
      clue: 'The second shunt: an opening with a flap in the wall between the two upper chambers of the heart. It lets blood pass from right to left, skipping the lungs; the first breath shuts it.',
      description: 'An opening in the wall between the atria, with a flap on the left side. Because the unexpanded lungs resist flow, pressure is higher on the right, and the better-oxygenated blood from the inferior vena cava passes through it to the left atrium, left ventricle and so to the heart muscle and brain. At birth the lungs open, pressure in the left atrium rises above the right, and the flap is pressed shut (the fossa ovalis). If it stays open: a patent foramen ovale.' },
    { id: 'micro-fc-right', name: 'Right atrium and ventricle', kind: 'pump most of the output', cls: 'heart', color: [0.5, 0.25, 0.5], geometry: fin(merge([ra, rv])), label: at(-5, 51, 18),
      clue: 'In the fetus this side of the heart does the larger share of the work, and most of what it pumps does not reach the lungs.',
      description: 'The right side receives the blood of both venae cavae. What does not cross the foramen ovale, mostly the oxygen-poor blood from the head, goes to the right ventricle and the pulmonary trunk. In the fetus the two ventricles pump in parallel, not in series, and the right does more.' },
    { id: 'micro-fc-left', name: 'Left atrium and ventricle', kind: 'to the heart and brain', cls: 'heart', color: [0.7, 0.2, 0.25], geometry: fin(merge([la, lv])), label: at(12, 53, 9),
      clue: 'Filled mostly through the opening from the other side, not from the lungs. Its blood, the best in the heart, goes first to the heart muscle and the brain.',
      description: 'The left side is filled mainly through the foramen ovale, since little blood returns from the lungs. It pumps this better-oxygenated blood into the ascending aorta: the coronary arteries and the arteries to the head leave first.' },
    { id: 'micro-fc-pt', name: 'Pulmonary trunk', kind: `${mm(F.PT)} · little goes on to the lungs`, cls: 'vein', color: [0.35, 0.3, 0.65], geometry: fin(pt), label: at(-1, 78, 12),
      clue: 'The artery leaving the right ventricle. Only a small share of its flow continues into the lungs, whose vessels are clamped down (about a tenth of the heart\'s whole output in the textbooks; 13 to 25% as measured in human fetuses); the rest takes a short cut.',
      description: 'The lungs are full of fluid and their vessels are constricted (low oxygen constricts pulmonary vessels, the opposite of its effect elsewhere), so their resistance is high and only about 13 to 25% of the combined output passes through them in the human fetus (about 8% in fetal lambs).' },
    { id: 'micro-fc-da', name: 'Ductus arteriosus', kind: `${mm(F.DA)} · pulmonary trunk to aorta`, cls: 'vein', color: [0.45, 0.25, 0.7], geometry: fin(da), label: at(7, 97.5, -6),
      clue: 'The third shunt: a short, muscular vessel joining the artery to the lungs with the body\'s main artery. It carries most of the right ventricle\'s output past the lungs.',
      description: 'A short vessel from the pulmonary trunk to the aorta, joining it beyond the branches to the head. Most of the right ventricle\'s output takes it, bypassing the lungs. It is held open by prostaglandins and low oxygen; after birth, rising oxygen makes its muscle contract and it closes in a day or two (the ligamentum arteriosum). Still open: a patent ductus arteriosus, which can be closed with a prostaglandin inhibitor.' },
    { id: 'micro-fc-aorta', name: 'Aorta', kind: `${mm(F.AORTA)}`, cls: 'artery', color: [0.6, 0.2, 0.4], geometry: fin(aorta), label: at(8, 20, -14),
      clue: 'The body\'s main artery. Beyond the point where the short cut from the lung artery joins it, its blood is a poorer mixture than what went to the head.',
      description: 'The ascending aorta and arch carry the best blood to the heart and head. The descending aorta, after the ductus arteriosus has joined, carries a less oxygenated mixture (about 55% saturated, in fetal lambs) to the trunk and legs, and about half of it goes on to the placenta.' },
    { id: 'micro-fc-ua', name: 'Umbilical arteries', kind: `two · ${mm(F.UA)} · to the placenta`, cls: 'vein', color: [0.3, 0.3, 0.7], geometry: fin(ua), label: at(16, -60, 6),
      clue: 'Two vessels that leave the main vessels of the pelvis, run up to the navel and out along the cord. Though they lead away from the heart, they carry oxygen-poor blood and wastes out to the placenta to be refreshed.',
      description: 'Two arteries branch from the internal iliac arteries, pass beside the bladder to the navel and run in the cord to the placenta, carrying oxygen-poor blood and wastes. After birth they close (the medial umbilical ligaments). The cord: two arteries and one vein in a jelly.' },
    { id: 'micro-fc-svc', name: 'Superior vena cava', kind: `${mm(F.CAVA)} · from the head`, cls: 'vein', color: [0.25, 0.3, 0.7], geometry: fin(svc), label: at(-16, 104, 2),
      clue: 'The great vein from the head and arms. Its oxygen-poor stream crosses the right atrium downward into the right ventricle, hardly mixing with the stream from below.',
      description: 'Oxygen-poor blood from the head and arms. In the right atrium it is directed down through the tricuspid valve, crossing the richer stream from the inferior vena cava with little mixing.' },
    { id: 'micro-fc-liver', name: 'Liver', kind: 'the back half is drawn', cls: 'organ', color: [0.45, 0.2, 0.16], geometry: fin(merge([liver, portal])), open: true, label: at(-30, 20, 10),
      description: 'Part of the umbilical blood passes through the liver by the portal vein; the rest bypasses it. The fetal liver also makes blood cells, before the marrow takes over.' },
    { id: 'micro-fc-lungs', name: 'Lungs (not yet breathing)', kind: 'fluid-filled', cls: 'organ', color: [0.6, 0.4, 0.42], geometry: fin(lungs), label: at(30, 86, -2),
      clue: 'Filled with fluid and receiving little blood until the first breath. The placenta does their work.',
      description: 'The fetal lungs are filled with fluid and exchange no gas: the placenta is the organ of gas exchange, nutrition and excretion. Surfactant, made from about week 24 and plentiful by week 35, lets the alveoli stay open after the first breath; premature babies may lack it.' },
    { id: 'micro-fc-placenta', name: 'Placenta and cord', kind: `${mm(F.PLACENTA[0])} across`, cls: 'organ', color: [0.55, 0.25, 0.3], geometry: fin(merge([placenta, cordEnd])), label: at(170, -120, 90),
      description: 'Where the fetus\'s blood exchanges with the mother\'s without mixing: open Placenta: the villi for how. The cord is cut short in this drawing.' },
  ];
  const facts = [
    `Scale: ${U * 1000} times life size in every direction, for a fetus at term: the heart is ${F.HEART} mm across, the placenta ${F.PLACENTA[0]} mm. Seen from the front; the body is not drawn.`,
    `Not to scale: the umbilical cord is drawn ${F.CORD_DRAWN} mm long where it is 500 to 600 mm and coiled. The course of each vessel is schematic.`,
    'Redder is richer in oxygen. Three shunts: ductus venosus (past the liver), foramen ovale (right atrium to left) and ductus arteriosus (pulmonary trunk to aorta); the last two bypass the lungs. All three close after birth.',
  ];
  return { parts, facts };
}

/**
 * The fetal circulation as motion: two streams of dots that follow the blood through the three shunts, coloured by how
 * much oxygen it carries. A diagram of the route. The saturations are measured ones; the speed of the dots is not.
 */
const O = {
  /** oxygen saturation of the blood, per cent, by place. measured: umbilical vein about 80-85; superior vena cava, and inferior vena cava below the liver, 35-40; right ventricle and pulmonary artery about 50; left ventricle and ascending aorta about 65; descending aorta about 55 (Rudolph 2009, Congenital Diseases of the Heart, 3rd ed., chapter 1 "The fetal circulation", Wiley; https://catalogimages.wiley.com/images/db/pdf/9781405162456.excerpt.pdf). Animal: fetal lambs with catheters left in place, late in gestation; the chapter says the values of the human fetus in the womb "are not well defined" */
  UV: 82, CAVA: 38, RV: 50, LV: 65, DESC: 55,
  /** the share of the umbilical vein's blood that takes the ductus venosus past the liver, per cent. measured: about 55 on average, range 20-90 (same chapter). Animal: fetal lamb */
  DUCTUS_VENOSUS: 55,
  /** the share of the combined output of the two ventricles that goes through the lungs, per cent. measured: 7-9 at term in fetal lambs; in human fetuses about 13 before 20 weeks and about 25 after 32 weeks, by ultrasound (same chapter) */
  LUNGS: [8, 25] as [number, number],
  /** the combined output of the two ventricles, millilitres a minute for each kilogram of the fetus. measured: about 400-450 in the human fetus in the last third of gestation, 450-500 in fetal lambs (same chapter) */
  OUTPUT: [400, 450] as [number, number],
  /** how long the loop is said to stand for: a drawing choice (a steady flow has no beginning or end) */
  LOOP_S_DRAWN: 60,
};
function shunts(): Motion {
  /** a colour for a saturation: blue at the poorest blood of the fetus, red at the richest */
  const tone = (s: number): Vec3 => { const u = Math.min(1, Math.max(0, (s - 35) / 50)); return [0.2 + 0.78 * u, 0.26 - 0.14 * u, 0.9 - 0.82 * u]; };
  /** a stretch of a vessel as a stream of dots. The dots ride on the wall of the vessel (scattered just outside it), because dots inside a closed tube could not be seen; a vessel thinner than a dot carries them as beads */
  const ball = 1.5, pace = 150;
  const run = (name: string, pts: Vec3[], r: number, sats: number[], laps?: number): Track => {
    const len = pts.reduce((a, q, k) => (k ? a + Math.hypot(q[0] - pts[k - 1][0], q[1] - pts[k - 1][1], q[2] - pts[k - 1][2]) : 0), 0);
    return { kind: 'flow', name, paths: [pts], count: Math.max(4, Math.round((len / 5) * (r > ball ? 1.6 : 1))), radius: r >= 2 ? ball : 1.2, spread: r > ball ? r + ball * 0.5 : 0, laps: laps ?? Math.max(1, Math.round(pace / len)), colors: sats.map(tone) };
  };
  const RICH = 'Richer blood (from the placenta)', POOR = 'Poorer blood (from the body)';
  const streams: Track[] = [
    // the rich stream: umbilical vein, ductus venosus, inferior vena cava, across the atria, left ventricle, aorta, head
    run(RICH, [[112, -92, 72], [72, -64, 84], [32, -40, 62], [0, -34, 34], [-3, -22, 28], [-7, -4, 18], [-9, 6, 8]], F.UV / 2, [O.UV]),
    run(RICH, [[-9, 6, 8], [-10, 14, 0], [-11, 24, -5]], F.DV / 2, [O.UV], 5),
    run(RICH, [[-11, 24, -5], [-11, 30, -6], [-13, 58, 0]], F.CAVA / 2, [O.UV, 70]),
    run(RICH, [[-13, 60, 12.5], [-13, 70, 13], [-3, 73, 9.5], [8, 75, 2.5], [12, 62, 8.5], [12, 52, 10]], 0, [70, 67, O.LV], 3),
    run(RICH, [[10, 64, 0], [6, 82, 2], [6, 98, -2]], F.AORTA / 2, [O.LV]),
    run(RICH, [[6, 99, -3], [4, 112, -4], [2, 124, -4]], 2, [O.LV]), run(RICH, [[9, 101, -8], [14, 114, -8], [16, 124, -8]], 2, [O.LV]),
    // the poor stream: superior vena cava, right atrium and ventricle, pulmonary trunk, ductus arteriosus, descending aorta, umbilical arteries
    run(POOR, [[-17, 122, -4], [-16, 100, -2], [-14, 82, 0]], F.CAVA / 2, [O.CAVA]),
    run(POOR, [[-15, 80, 9], [-12, 68, 12.5], [-7, 57, 17.5], [-4, 47, 18.5]], 0, [O.CAVA, O.RV], 3),
    run(POOR, [[-4, 62, 10], [-1, 78, 8], [2, 90, 0]], F.PT / 2, [O.RV]),
    run(POOR, [[2, 90, 0], [7, 95, -6], [11, 96, -12]], F.DA / 2, [O.RV, O.DESC]),
    run(POOR, [[11, 96, -14], [9, 60, -18], [7, 0, -18], [5, -52, -16]], F.AORTA / 2, [O.DESC]),
    ...[-1, 1].map((s) => run(POOR, [[5 + s * 9, -62, -14], [s * 16, -60, 4], [s * 9, -44, 26], [s * 3, -36, 33], [s * 3 + 30, -44, 60], [s * 3 + 70, -70, 80], [110 + s * 6, -96, 70 + s * 4]], F.UA / 2, [O.DESC])),
    // poor blood from the legs, which keeps for the most part to the right heart; and the trickle through the lungs
    run(POOR, [[-10, -40, -14], [-10, 0, -12], [-11, 24, -5]], F.CAVA / 2, [O.CAVA]),
    run(POOR, [[2, 90, 0], [-10, 92, -8], [-24, 86, -10]], 1.5, [O.RV], 1), run(POOR, [[2, 90, 0], [12, 94, -10], [26, 86, -12]], 1.5, [O.RV], 1),
  ];
  const sat = `${O.UV}%`;
  return {
    kind: 'schematic', seconds: O.LOOP_S_DRAWN, shown: 30, loop: true, span: 'A minute of steady flow', uneven: true,
    units: { per: F.U, origin: [-70 * F.U, 1.2 + 20 * F.U, 0] },
    note: 'A diagram of the route of the blood before birth, drawn on this scene\'s vessels: two streams of dots, coloured by the oxygen saturation measured at each place in fetal lambs (Rudolph 2009, chapter 1). The dots are drawn far larger than blood cells and ride on the outside of the vessels and across the front of the heart, where they can be seen (the blood is inside); their speed is not to scale, and the beat of the heart is not drawn.',
    scale: `The dots show the route and how rich the blood is, not how fast it goes: nothing here is timed. In life the two ventricles together pump about ${O.OUTPUT[0]} to ${O.OUTPUT[1]} mL a minute for each kilogram of the fetus, and they work side by side, not one after the other as they do after birth.`,
    phases: [
      { at: 0, name: 'From the placenta: the umbilical vein', look: ['Umbilical vein', 'Placenta and cord'],
        text: `The fetus does not breathe: its blood takes up oxygen in the placenta. The umbilical vein carries that blood to the fetus. It is a vein because it runs toward the heart, yet it holds the richest blood of all, about ${sat} saturated (measured in fetal lambs).` },
      { at: 0.17, name: 'First shunt: the ductus venosus', look: ['Ductus venosus', 'Liver', 'Inferior vena cava'],
        text: `At the liver about half of this blood in fetal lambs (${O.DUCTUS_VENOSUS}% on average; in the human fetus less, about 30% at mid-pregnancy and 20% near term) takes the ductus venosus straight into the inferior vena cava, past the liver's sinusoids. There it meets the poor blood coming up from the legs (${O.CAVA}%), but the two streams mix only in part.` },
      { at: 0.34, name: 'Second shunt: the foramen ovale', look: ['Foramen ovale', 'Right atrium and ventricle', 'Left atrium and ventricle'],
        text: `In the right atrium the valve of the inferior vena cava (the Eustachian valve) and the lower edge of the septum secundum (the crista dividens) aim the rich stream from the inferior vena cava at the foramen ovale, a flap-covered hole in the wall between the atria, and it passes into the left atrium without going through the lungs. Pressure is higher on the right side than on the left before birth, which is what keeps the flap open.` },
      { at: 0.5, name: 'Left heart: the best blood to the heart and brain', look: ['Left atrium and ventricle', 'Aorta'],
        text: `The left ventricle pumps this blood (about ${O.LV}% saturated, a fetal-lamb value) into the ascending aorta, and the first branches of the aorta are the coronary arteries and the arteries to the head. So the heart muscle and the brain get the richest blood the fetus has.` },
      { at: 0.64, name: 'Right heart, and the third shunt: the ductus arteriosus', look: ['Superior vena cava', 'Pulmonary trunk', 'Ductus arteriosus', 'Lungs (not yet breathing)'],
        text: `Poor blood from the head (${O.CAVA}% in lambs) comes down the superior vena cava, through the right atrium into the right ventricle, and out into the pulmonary trunk. The lungs are full of fluid and their vessels are tightly constricted, so their resistance is high: most of this blood turns through the ductus arteriosus into the aorta instead. Only about 13 to ${O.LUNGS[1]}% of the heart's output goes through the lungs in the human fetus (by ultrasound; ${O.LUNGS[0]}% in fetal lambs at term).` },
      { at: 0.82, name: 'Back to the placenta: the umbilical arteries', look: ['Aorta', 'Umbilical arteries', 'Placenta and cord'],
        text: `The ductus arteriosus joins the aorta after the branches to the head, so the lower body gets a poorer mixture (about ${O.DESC}% in lambs). Much of it leaves by the two umbilical arteries, branches of the internal iliac arteries, for the placenta, where it gives up carbon dioxide and takes on oxygen. At birth the first breaths open the lungs and the cord is clamped: pressure on the left rises above the right and presses the flap of the foramen ovale shut at once, while the two ducts constrict and close over the following hours to days.` },
    ],
    tracks: [
      ...streams,
      { kind: 'keys', part: 'Foramen ovale', glow: 0.7, keys: [{ at: 0.3, color: [1, 0.9, 0.3], tint: 0 }, { at: 0.36, color: [1, 0.9, 0.3], tint: 1 }, { at: 0.48, color: [1, 0.9, 0.3], tint: 1 }, { at: 0.54, color: [1, 0.9, 0.3], tint: 0 }] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'fetal', title: 'Fetal circulation', view: [0.1, 0.1, 1], study: ['circulatory', 'reproductive'], organ: ['Heart'], build: fetal, motion: shunts(), first: 'Left atrium and ventricle', wide: 7,
  names: ["Umbilical vein", "Ductus venosus", "Inferior vena cava", "Foramen ovale", "Right atrium and ventricle", "Left atrium and ventricle", "Pulmonary trunk", "Ductus arteriosus", "Aorta", "Umbilical arteries", "Superior vena cava", "Liver", "Lungs (not yet breathing)", "Placenta and cord"],
  of: () => false,
  blurb: 'The heart and great vessels of the fetus with the placenta: the umbilical vessels and the three shunts that carry blood past the liver and the lungs.',
};
