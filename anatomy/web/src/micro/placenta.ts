import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, box, type MicroPart, type MicroScene, type Motion, type Vec3, type Track } from './kit.ts';

/**
 * Villi of the placenta, at term. In micrometres, then enlarged by one factor. "reference": the usual value of
 * embryology and histology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const L = {
  /** metres of the scene per micrometre: 900 times life size */
  U: 9e-4,
  /** terminal villus and the stem it branches from, across. measured: terminal villi diameter 30-80 um; stem villi diameter 100-3000 um (Hermans et al. 2023, Int J Mol Sci (PMC9959375); https://pmc.ncbi.nlm.nih.gov/articles/PMC9959375/) */
  VILLUS: 64, STEM: 110,
  /** syncytiotrophoblast, thickness. measured: mean thickness of syncytiotrophoblast at term: alpha zones (over capillaries, no nuclei) 1.81 +/- 0.10 um, beta zones (nucleated) 4.59 +/- 0.15 um (Durst-Zivkovic & Grbesa 1991, Int J Dev Biol 35:269-273; https://ijdb.ehu.eus/article/pdf/1814409) */
  SYN: 5,
  /** cytotrophoblast cell. measured: isolated mononuclear trophoblasts averaged 10 um in diameter, with occasional cells measuring up to 20-30 um (Kliman et al. 1986, Endocrinology 118:1567 (PMID 3512258); https://pubmed.ncbi.nlm.nih.gov/3512258/) */
  CYTO: 10,
  /** fetal capillary. measured: mean vessel diameter of the terminal villi 12.3 um (vessel casts) or 14.5 um (semithin sections); sinusoidal dilations up to 50 um (Kaufmann et al. 1985, Anat Embryol 173:203-214 (PMID 4083522); https://pubmed.ncbi.nlm.nih.gov/4083522/) */
  CAP: 13,
  /** red blood cell. measured: human red cells approximately 7.5 to 8.7 um in diameter and 1.7 to 2.2 um in thickness (Diez-Silva et al. 2010, MRS Bull (PMC2998922); https://pmc.ncbi.nlm.nih.gov/articles/PMC2998922/) */
  RBC: 7.8,
  /** the mouth of a spiral artery as drawn. In life it is far wider than this whole view: about 2.5 mm at its mouth at term, 0.4-0.5 mm upstream (Burton et al. 2009, Placenta; https://pmc.ncbi.nlm.nih.gov/articles/PMC2697319/) */
  SPIRAL_DRAWN: 120,
};

function placenta() {
  const { U } = L, rand = rng(73), R = L.VILLUS / 2, top = 300, bot = -230;
  const plateG = box(-260, top, -90, 260, top + 50, 90), decidua = box(-260, bot - 60, -90, 260, bot, 90);
  const fork = V(0, 130, 0), ends = [V(-150, -40, 20), V(0, -90, 30), V(150, -20, -10)];
  const syn: THREE.BufferGeometry[] = [tube([V(0, top, 0), V(4, 220, 0), fork], L.STEM / 2, 16, 4)], art: THREE.BufferGeometry[] = [], vein: THREE.BufferGeometry[] = [], cyto: THREE.BufferGeometry[] = [];
  art.push(tube([V(-14, top + 50, 0), V(-12, 220, 0), fork.clone().add(V(-10, 0, 0))], 9, 6, 4)); vein.push(tube([V(16, top + 50, 0), V(16, 220, 0), fork.clone().add(V(10, 0, 0))], 11, 6, 4));
  const quat = (d: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d);
  ends.forEach((e, i) => {
    const d = e.clone().sub(fork), len = d.length(), u = d.clone().normalize(), m = fork.clone().lerp(e, 0.5), open = i === 1;
    // the middle villus has its near side left off
    syn.push(new THREE.CylinderGeometry(R, R, len, 24, 1, true, open ? Math.PI * 0.75 : 0, open ? Math.PI * 1.5 : Math.PI * 2).applyQuaternion(quat(u)).translate(m.x, m.y, m.z), open ? new THREE.SphereGeometry(R, 24, 12, Math.PI * 1.25, Math.PI * 1.5, 0, Math.PI / 2).rotateX(Math.PI).applyQuaternion(quat(u)).translate(e.x, e.y, e.z) : blob(R, R, R, e.x, e.y, e.z, 16));
    const side = V(u.y, -u.x, 0).normalize(), a0 = fork.clone().addScaledVector(side, -10), v0 = fork.clone().addScaledVector(side, 10), tip = e.clone().addScaledVector(u, R * 0.45);
    art.push(tube([a0, m.clone().addScaledVector(side, -R * 0.55), e.clone().addScaledVector(side, -R * 0.5), tip], L.CAP / 2, 6, 5));
    vein.push(tube([tip, e.clone().addScaledVector(side, R * 0.5), m.clone().addScaledVector(side, R * 0.55), v0], L.CAP / 2, 6, 5), tube([m.clone().addScaledVector(side, -R * 0.55), m.clone().add(V(0, 0, -R * 0.55)), m.clone().addScaledVector(side, R * 0.55)], L.CAP / 2 - 1, 6, 4));
    for (let k = 0; k < 5; k++) { const t = 0.2 + rand() * 0.75, an = rand() * 2 * Math.PI; if (open && Math.sin(an) > -0.2) continue; const p = fork.clone().lerp(e, t).add(V(Math.cos(an), 0, Math.sin(an)).applyQuaternion(quat(u)).multiplyScalar(R - L.SYN - L.CYTO / 2 + 1)); cyto.push(blob(L.CYTO / 2, L.CYTO / 2, L.CYTO / 2 - 1, p.x, p.y, p.z, 8)); }
  });
  const rbcs: THREE.BufferGeometry[] = [], seg = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq())); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
  let rAt = V(0, 0, -99);
  for (let k = 0, n = 0; k < 4000 && n < 150; k++) { const p = V(-250 + rand() * 500, bot + 10 + rand() * (top - bot - 20), -80 + rand() * 160); if (ends.some((e) => seg(p, fork, e) < R + 8) || seg(p, fork, V(0, top, 0)) < L.STEM / 2 + 8) continue; n++; rbcs.push(blob(L.RBC / 2, 1.1, L.RBC / 2, 0, 0, 0, 8).applyQuaternion(quat(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize())).translate(p.x, p.y, p.z)); if (p.z > rAt.z) rAt = p; }
  const spiral: THREE.Vector3[] = []; for (let k = 0; k <= 24; k++) { const t = k / 24; spiral.push(V(-150 + Math.cos(t * 9) * 26 * (1 - t * 0.6), bot - 60 + t * 62, 30 + Math.sin(t * 9) * 26 * (1 - t * 0.6))); }
  const spiralG = merge([tube(spiral, 16 + 0, 8, 2), stick(V(-150, bot + 2, 30), V(-150, bot + 26, 30), 16, 12, false, L.SPIRAL_DRAWN / 2)]);
  const uvein = stick(V(120, bot - 60, -30), V(120, bot + 4, -30), 14, 10);

  const mid = (top + 50 + bot - 60) / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`, e1 = ends[1], m1 = fork.clone().lerp(e1, 0.5);
  const parts: MicroPart[] = [
    { id: 'micro-pl-syn', name: 'Syncytiotrophoblast', kind: `${um(L.SYN)} thick · villus ${um(L.VILLUS)}`, cls: 'organ', color: [0.65, 0.4, 0.6], geometry: fin(merge(syn)), open: true, label: at(ends[0].clone().add(V(-R * 0.6, R * 0.5, R * 0.5))),
      clue: 'The outer covering of every villus: one continuous sheet of cytoplasm with many nuclei and no cell boundaries, bathed in the mother\'s blood. It is the barrier, and it makes hCG.',
      description: 'The outer layer of the villus: a single giant cell with many nuclei, made by the fusion of cytotrophoblast cells. It lies directly in the mother\'s blood. Everything exchanged crosses it; having no gaps between cells, it lets nothing slip between. It is also an endocrine organ: it makes hCG (which keeps the corpus luteum alive in early pregnancy, and is what a pregnancy test detects) and later the progesterone and estrogens that maintain the pregnancy.' },
    { id: 'micro-pl-cyto', name: 'Cytotrophoblast', kind: `${um(L.CYTO)} · few at term`, cls: 'organ', color: [0.8, 0.6, 0.25], geometry: fin(merge(cyto)), label: at(m1.clone().add(V(-R + L.SYN + 4, 0, -4))),
      clue: 'Separate cells lying under the outer sheet. They divide and fuse into it to keep it growing; by the end of pregnancy few are left.',
      description: 'Individual cells under the syncytium: its stem cells, which divide and fuse into it. They form a full layer early in pregnancy and become sparse by term, thinning the barrier as the fetus needs more.' },
    { id: 'micro-pl-art', name: 'Fetal vessels from the umbilical arteries', kind: `oxygen-poor · capillary ${um(L.CAP)}`, cls: 'vein', color: [0.3, 0.35, 0.7], geometry: fin(merge(art)), label: at(m1.clone().add(V(-R * 0.55, 20, 6))),
      clue: 'They bring the fetus\'s blood to the villi to be refreshed. Though they carry blood away from the heart of the fetus, the blood in them is low in oxygen.',
      description: 'Two umbilical arteries carry blood from the fetus to the placenta: oxygen-poor and loaded with CO2 and wastes. They branch into the capillaries of the villi. (An artery is named for carrying blood away from the heart, not for the oxygen in it.)' },
    { id: 'micro-pl-vein', name: 'Fetal vessels to the umbilical vein', kind: 'oxygen-rich', cls: 'artery', color: [0.8, 0.15, 0.12], geometry: fin(merge(vein)), label: at(m1.clone().add(V(R * 0.55, -10, 6))),
      clue: 'They carry the refreshed blood back to the fetus. Though it runs in a vein, it is the most oxygen-rich blood the fetus has.',
      description: 'The capillaries drain to the single umbilical vein, which carries oxygen-rich blood to the fetus; part of it (about a quarter in the human fetus) bypasses the liver through the ductus venosus, and the rest passes through the liver first. Fetal haemoglobin binds oxygen more tightly than the mother\'s (its curve lies to the left), so oxygen passes from her blood to the fetus\'s.' },
    { id: 'micro-pl-rbc', name: 'Maternal blood', kind: `red cells ${um(L.RBC)}`, cls: 'artery', color: [0.7, 0.1, 0.08], geometry: fin(merge(rbcs)), label: at(rAt, 2),
      clue: 'It fills the space round the villi, outside any vessel. It never mixes with what flows in the fetus\'s capillaries: the two are always separated by the covering of the villus and the wall of the capillary.',
      description: 'The mother\'s blood fills the space between the villi, outside her vessels, and bathes them. The two circulations do not mix. Across the barrier pass oxygen, CO2, glucose, amino acids, water, wastes, and IgG antibodies (the newborn\'s first, passive, immunity); and also alcohol, many drugs and some viruses.' },
    { id: 'micro-pl-spiral', name: 'Spiral artery', kind: 'drawn far too small: its mouth is 2.5 mm wide', cls: 'artery', color: [0.75, 0.3, 0.25], geometry: fin(spiralG), label: at(V(-150, bot + 14, 30 + L.SPIRAL_DRAWN / 4)),
      clue: 'A coiled vessel of the uterus whose end has been remodelled into a wide open funnel, pouring the mother\'s blood over the villi.',
      description: 'The arteries of the uterine lining. In pregnancy invading trophoblast cells replace their muscular walls, turning them into wide, low-resistance funnels that pour blood into the space round the villi. When this remodelling fails, the result can be pre-eclampsia.' },
    { id: 'micro-pl-uvein', name: 'Uterine vein', kind: 'drains the space', cls: 'vein', color: [0.3, 0.32, 0.6], geometry: fin(uvein), label: at(V(120, bot + 4, -16)),
      clue: 'The mother\'s blood, having given up oxygen and taken on wastes, drains back into her circulation by these.',
      description: 'Veins of the uterine wall that drain the space between the villi back to the mother.' },
    { id: 'micro-pl-plate', name: 'Chorionic plate', kind: 'the fetal side', cls: 'organ', color: [0.55, 0.45, 0.5], geometry: fin(plateG), label: at(V(-180, top + 50, 90)),
      clue: 'The fetal face of the placenta, from which the villi hang like trees and on which the umbilical cord is attached.',
      description: 'The fetal surface of the placenta, covered by the amnion. The umbilical cord (two arteries and one vein) attaches here, and the villous trees hang from it. The chorion, with its villi, comes from the trophoblast.' },
    { id: 'micro-pl-decidua', name: 'Decidua', kind: 'the maternal side', cls: 'organ', color: [0.65, 0.4, 0.4], geometry: fin(decidua), label: at(V(180, bot, 90)),
      clue: 'The lining of the uterus, transformed for pregnancy: the mother\'s share of the placenta, and the layer that is shed after birth.',
      description: 'The lining of the uterus (endometrium) as transformed in pregnancy: the maternal part of the placenta. It is shed after delivery with the rest of the placenta (the afterbirth).' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. A terminal villus is ${L.VILLUS} µm across and its covering ${L.SYN} µm; the whole placenta at term is about 20 cm across and 2 to 3 cm thick.`,
    'Not in proportion: the space from the chorionic plate to the decidua is drawn half a millimetre deep, where it is some two centimetres, filled with thousands of branching villi; three are drawn, one with its near side left off. The spiral artery is drawn far too small: its mouth, about 2.5 mm across at term, is five times as wide as this whole view.',
    'Simplified: the villi are plain tubes; the connective tissue inside them and the fetal red cells are not drawn.',
  ];
  return { parts, facts };
}

/**
 * Exchange in the placenta, as motion: a diagram. The mother's blood washes over the villi, the fetus's blood runs
 * inside them, and gases and nutrients cross the wall between; the two bloods never mix.
 */
const X = {
  /** the mother's blood flowing through the placenta at term, mL a minute. seen in a search result only: about 600-700, 80% of the flow to the uterus (Wang and Zhao 2010, Vascular Biology of the Placenta, chapter 2, NCBI Bookshelf NBK53254; the page itself could not be opened from here) */
  MATERNAL_FLOW: [600, 700] as [number, number],
  /** oxygen saturation of the fetal blood going to and coming from the placenta, per cent. measured: descending aorta (which feeds the umbilical arteries) about 55; umbilical vein 80-85 (Rudolph 2009, Congenital Diseases of the Heart, 3rd ed., chapter 1; https://catalogimages.wiley.com/images/db/pdf/9781405162456.excerpt.pdf). Animal: fetal lamb */
  SAT: [55, 82] as [number, number],
  /** how long the loop is said to stand for: a drawing choice (a steady flow has no beginning or end) */
  LOOP_S_DRAWN: 60,
};
function exchange(): Motion {
  const R = L.VILLUS / 2, top = 300, bot = -230, mid = (top + 50 + bot - 60) / 2;
  const add = (a: Vec3, b: Vec3, f = 1): Vec3 => [a[0] + b[0] * f, a[1] + b[1] * f, a[2] + b[2] * f];
  // the middle villus, which is the opened one: its two capillaries as they are built
  const fork: Vec3 = [0, 130, 0], e: Vec3 = [0, -90, 30], d: Vec3 = [e[0] - fork[0], e[1] - fork[1], e[2] - fork[2]], len = Math.hypot(...d), u: Vec3 = [d[0] / len, d[1] / len, d[2] / len];
  const sl = Math.hypot(u[1], u[0]), side: Vec3 = [u[1] / sl, -u[0] / sl, 0], m: Vec3 = add(fork, d, 0.5), tip = add(e, u, R * 0.45);
  const down: Vec3[] = [add(fork, side, -10), add(m, side, -R * 0.55), add(e, side, -R * 0.5), tip], up: Vec3[] = [tip, add(e, side, R * 0.5), add(m, side, R * 0.55), add(fork, side, 10)];
  // the mother's blood: up from the mouth of the spiral artery as a fountain, over the villi (in front of them and behind), and down to the vein
  const wash: Vec3[][] = Array.from({ length: 10 }, (_, k) => { const zz = (k % 2 ? -1 : 1) * (58 + (k % 3) * 9), hi = 120 + (k % 5) * 38, over = -60 + (k % 4) * 45;
    return [[-150, bot - 50, 30], [-150, bot + 30, 30], [-150 + (k % 3) * 20, bot + 150, zz], [over, hi, zz], [over + 120, hi - 60, zz], [150, bot + 120, zz * 0.6], [120, bot + 20, -30], [120, bot - 50, -30]] as Vec3[]; });
  // across the wall of the opened villus: from the space outside, through the covering, to a capillary inside (and back)
  const cross = (n: number, shift: number, inner: number): Vec3[][] => Array.from({ length: n }, (_, k) => { const f = 0.22 + 0.7 * ((k * 0.618 + shift) % 1), a = Math.PI * (0.8 + 1.4 * ((k * 0.382 + shift) % 1)), c = add(fork, d, f), n1: Vec3 = [Math.sin(a), 0, Math.cos(a)];
    return [add(c, n1, R + 26), add(c, n1, R + 2), add(c, n1, R - L.SYN - 3), add(c, side, (Math.sin(a) < 0 ? 1 : -1) * inner)] as Vec3[]; });
  const inward = cross(22, 0.2, R * 0.5), outward = cross(16, 0.7, R * 0.5).map((p) => [...p].reverse());
  const poor: Vec3 = [0.3, 0.32, 1], rich: Vec3 = [1, 0.12, 0.08];
  const villus: [Vec3, Vec3] = [[-75, -140, -60], [95, 150, 100]], seen: Vec3 = [1, 0.12, 0.75];
  const tracks: Track[] = [
    { kind: 'flow', name: "Mother's blood", paths: wash, count: 170, radius: 4.5, spread: 12, colors: [[1, 0.1, 0.06], [1, 0.1, 0.06], [0.95, 0.12, 0.1], [0.7, 0.1, 0.2], [0.55, 0.1, 0.3]], laps: 2 },
    { kind: 'flow', name: "Fetus's blood", paths: [[...down, ...up.slice(1)]], count: 34, radius: 8, colors: [poor, poor, [0.7, 0.2, 0.55], rich, rich], laps: 3 },
    { kind: 'flow', name: 'Oxygen and nutrients, to the fetus', paths: inward, count: 80, radius: 2.4, spread: 3, colors: [[0.6, 0.95, 1]], laps: 4 },
    { kind: 'flow', name: 'Carbon dioxide and wastes, to the mother', paths: outward, count: 60, radius: 2.4, spread: 3, colors: [[1, 0.9, 0.35]], laps: 4 },
  ];
  return {
    kind: 'schematic', seconds: X.LOOP_S_DRAWN, shown: 30, loop: true, span: 'A minute of steady flow', uneven: true,
    units: { per: L.U, origin: [0, 1.2 - mid * L.U, 0] },
    note: 'A diagram of exchange in the placenta, drawn on this scene\'s parts: which blood flows where and what crosses the wall of the villus are the textbook account (OpenStax Anatomy and Physiology, section 28.2). Nothing is tracked or timed. The dots of blood are about the size of red cells; the dots that cross the wall stand for molecules and are drawn enormously too large. The fetus\'s blood is shown only in the opened villus.',
    scale: `The dots show the routes, not the speed: nothing here is timed. At term about ${X.MATERNAL_FLOW[0]} to ${X.MATERNAL_FLOW[1]} mL of the mother's blood passes through the whole placenta each minute (a figure we saw quoted but could not open at its source).`,
    phases: [
      { at: 0, name: "The mother's blood enters the space", look: ['Spiral artery', 'Maternal blood', 'Decidua'],
        text: "The spiral arteries of the uterus open straight into the space between the villi. The mother's blood spurts in, spreads up toward the chorionic plate and washes over the villi: here it is outside any vessel, in direct contact with the syncytiotrophoblast, which is fetal tissue." },
      { at: 0.25, name: "The fetus's blood arrives, poor in oxygen", frame: villus, from: seen,
        text: `Inside each villus run the fetus's own capillaries. Their blood comes from the two umbilical arteries, which carry blood away from the fetal heart: it is poor in oxygen (about ${X.SAT[0]}% saturated, in fetal lambs) and loaded with carbon dioxide and urea. Arteries are named for the direction of flow, not for what they carry.` },
      { at: 0.5, name: 'Exchange across the wall of the villus', frame: villus, from: seen,
        text: "Oxygen and carbon dioxide cross by simple diffusion, each down its own gradient. Fetal haemoglobin binds oxygen more tightly than the mother's, so oxygen moves to the fetus even at the low pressures of the placenta. Glucose crosses by facilitated diffusion, amino acids by active transport, and IgG antibodies are carried across. The two circulations are kept apart: the syncytiotrophoblast and the capillary wall lie between them. Yet a little fetal blood does leak into the mother, above all at delivery: that is how an Rh-negative mother becomes sensitised against an Rh-positive baby." },
      { at: 0.75, name: 'Both bloods leave', look: ['Fetal vessels to the umbilical vein', 'Uterine vein', 'Chorionic plate'],
        text: `The fetus's blood, now rich in oxygen (about ${X.SAT[1]}%), gathers into the single umbilical vein and returns to the fetus. The mother's blood, having given up oxygen and taken on the fetus's wastes, drains from the floor of the space into the uterine veins. The placenta is the fetus's lung, gut and kidney at once.` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'placenta', title: 'Placenta: the villi', view: [0.25, 0.15, 1], study: ['reproductive'], build: placenta, motion: exchange(),
  names: ["Syncytiotrophoblast", "Cytotrophoblast", "Fetal vessels from the umbilical arteries", "Fetal vessels to the umbilical vein", "Maternal blood", "Spiral artery", "Uterine vein", "Chorionic plate", "Decidua"],
  of: () => false,
  blurb: 'Where mother and fetus exchange: villi carrying the fetus\'s capillaries, covered by the syncytiotrophoblast and bathed in the mother\'s blood.',
};
