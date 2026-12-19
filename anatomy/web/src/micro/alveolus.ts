import * as THREE from 'three';
import { blob, rng, merge, V, tube, type MicroPart, type MicroScene, type Motion, type Vec3, through } from './kit.ts';
import type { TraceTrack } from '../motionspec.ts';

/**
 * The end of the airway: a respiratory bronchiole and an alveolar sac. In micrometres, then enlarged by one factor.
 * "reference": the usual value of histology texts (see the README for which were checked against a source).
 */
const A = {
  /** metres of the scene per micrometre: 300 times life size */
  U: 3e-4,
  /** an alveolus, across. measured: an alveolus is approximately 200 um in diameter; alveolar sacs 250 um (OpenStax Anatomy and Physiology 2e, section 22.1; Hsia, Hyde and Weibel 2016, Compr Physiol (PMC5026132); https://openstax.org/books/anatomy-and-physiology-2e/pages/22-1-organs-and-structures-of-the-respiratory-system) */
  ALVEOLUS: 200,
  /** respiratory bronchiole, across. measured: inner diameter of human acinar airways decreases from ~500 um (transitional bronchiole) to 270 um (generation 10) (Hsia, Hyde and Weibel 2016, Compr Physiol (PMC5026132); https://pmc.ncbi.nlm.nih.gov/articles/PMC5026132/) */
  BRONCHIOLE: 400,
  /** capillary. measured: capillary lumen 5-10 um; human erythrocytes are of a similar size as the diameter of alveolar capillaries (OpenStax Anatomy and Physiology 2e, section 20.1; Hsia, Hyde and Weibel 2016 (PMC5026132); https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
  /** type II cell, and a macrophage. measured: alveolar macrophage diameter 21.2 +/- 0.3 um (human); type 2 alveolar cell edge length 9.34 um, macrophage radius 10.6 um (human parameter table) (BioNumbers BNID 103565 (Krombach et al. 1997, Environ Health Perspect); Blickensdorf et al. 2019, Front Immunol (PMC6370618), Table 1; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=103565) */
  TYPE2: 10, MACROPHAGE: 20,
  /** arteriole and venule beside the bronchiole. measured: venule generally 8-100 um in diameter; arteriole lumen averaging 30 um or less (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  VESSEL: 90,
  /** the barrier between air and blood (not drawn: thinner than a line at this scale). measured: air-blood tissue barrier harmonic mean thickness 0.62 +/- 0.04 um (arithmetic mean 2.2 um); respiratory membrane approximately 0.5 um thick (Hsia, Hyde and Weibel 2016, Compr Physiol (PMC5026132), Table 1; OpenStax Anatomy and Physiology 2e, section 22.1; https://pmc.ncbi.nlm.nih.gov/articles/PMC5026132/) */
  BARRIER: 0.5,
  /** a type I cell. measured: "the type-1 cell has a volume of 1800 μm3 and covers 5000 μm2 of surface"; type I cells "cover 95% of the alveolar surface", and "there are twice as many type-2 cells" (Hsia, Hyde and Weibel 2016, Compr Physiol 6:827 (PMC5026132); https://pmc.ncbi.nlm.nih.gov/articles/PMC5026132/). Its mean thickness is computed from these: 1800 / 5000 = 0.36 µm */
  /** club cells, across and standing up from the lining: drawn (a dome on a cuboidal cell of the bronchiolar lining, about the size of the type II cell above) */
  CLUB_DRAWN: [12, 14] as [number, number],
  TYPE1_AREA: 5000, TYPE1_VOLUME: 1800, TYPE1_COVER: 0.95,
  /** where the pulmonary veins run. measured (as a place, not a number): "The pulmonary veins remain in a peripheral or interacinar position", in the septa between acini and lobules, while the arteries run with the airways (Hsia, Hyde and Weibel 2016, as above). The venule's path here is drawn to that rule */
};

function alveolus() {
  const { U } = A, rand = rng(31), R = A.ALVEOLUS / 2, BR = A.BRONCHIOLE / 2;
  // the bronchiole comes in from the left and narrows into the duct; the alveoli open off the duct all round and at its end
  // (its near side is cut away along the first stretch, so the club cells of its lining can be seen)
  const bronchPts = [new THREE.Vector2(BR, 0), new THREE.Vector2(BR, 620), new THREE.Vector2(150, 780), new THREE.Vector2(135, 860)];
  const bronch = merge([
    new THREE.LatheGeometry(bronchPts.slice(0, 2), 28, Math.PI / 2, Math.PI).rotateZ(-Math.PI / 2).translate(-1000, 0, 0),
    new THREE.LatheGeometry(bronchPts.slice(1), 28).rotateZ(-Math.PI / 2).translate(-1000, 0, 0),
  ]);
  const muscle: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) { const pts: THREE.Vector3[] = []; for (let j = 0; j <= 20; j++) { const t = (j / 20) * Math.PI * 2 + k, x = -960 + k * 85 + (j / 20) * 60, z = Math.sin(t) * (BR + 5); if (x < -380 && z > 0) { if (pts.length > 1) muscle.push(tube(pts.splice(0), 9, 6, 2)); else pts.length = 0; continue; } pts.push(V(x, Math.cos(t) * (BR + 5), z)); } if (pts.length > 1) muscle.push(tube(pts, 9, 6, 2)); }
  // club cells: domes standing up from the lining of the far half, among its (undrawn) cuboidal cells
  const club: THREE.BufferGeometry[] = [];
  let clubAt = V(0, 0, 0);
  const rc = rng(41);
  for (let k = 0; k < 40; k++) {
    const x = -940 + rc() * 520, a = Math.PI * (0.12 + rc() * 0.76), d = V(0, Math.cos(a), -Math.sin(a));
    const p = V(x, d.y * (BR - A.CLUB_DRAWN[1] * 0.35), d.z * (BR - A.CLUB_DRAWN[1] * 0.35));
    club.push(new THREE.SphereGeometry(1, 10, 7).scale(A.CLUB_DRAWN[0] / 2, A.CLUB_DRAWN[0] / 2, A.CLUB_DRAWN[1] / 2).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d)).translate(p.x, p.y, p.z));
    if (Math.abs(d.y) < 0.35 && (clubAt.lengthSq() === 0 || x > clubAt.x)) clubAt = p.clone().addScaledVector(d, -A.CLUB_DRAWN[1] * 0.4);
  }
  // alveoli: centres on rings round the duct, and a few closing its end
  const centres: THREE.Vector3[] = [];
  for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 6; k++) { const t = (k / 6) * Math.PI * 2 + ring * 0.5; centres.push(V(-60 + ring * 175, Math.cos(t) * 215, Math.sin(t) * 215)); }
  for (let k = 0; k < 4; k++) { const t = (k / 4) * Math.PI * 2 + 0.4; centres.push(V(470, Math.cos(t) * 105, Math.sin(t) * 105)); }
  const axisPoint = (c: THREE.Vector3) => V(Math.min(c.x, 330), 0, 0);
  const type1: THREE.BufferGeometry[] = [];
  let type1At = V(0, 0, 0);
  const walls: THREE.BufferGeometry[] = [], rings: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], type2: THREE.BufferGeometry[] = [], mac: THREE.BufferGeometry[] = [];
  const up = V(0, 1, 0), arcs: THREE.Vector3[][] = [];
  let openAt = V(0, 0, 0), type2At = V(0, 0, 0), macAt = V(0, 0, 0);
  centres.forEach((c, i) => {
    const toAxis = axisPoint(c).sub(c).normalize(), q = new THREE.Quaternion().setFromUnitVectors(up, toAxis);
    // a ball with a mouth towards the duct; the nearest one to the viewer is cut in half to show its inside
    const opened = i === 1;
    const g = new THREE.SphereGeometry(R, 24, 16, opened ? Math.PI * 1.0 : 0, opened ? Math.PI * 1.0 : Math.PI * 2, 0.62, Math.PI - 0.62).applyQuaternion(q).translate(c.x, c.y, c.z);
    walls.push(g);
    rings.push(new THREE.TorusGeometry(R * Math.sin(0.62), 3, 6, 24).rotateX(Math.PI / 2).translate(0, R * Math.cos(0.62), 0).applyQuaternion(q).translate(c.x, c.y, c.z));
    // capillaries: a net of arcs over the ball
    for (let k = 0; k < 9; k++) {
      const n = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), u = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(n).normalize(), w = n.clone().cross(u), tilt = 0.25 + rand() * 0.5, pts: THREE.Vector3[] = [];
      const a0 = rand() * 6.28, span = 2.2 + rand() * 2.4;
      for (let j = 0; j <= 14; j++) { const t = a0 + (j / 14) * span, p = u.clone().multiplyScalar(Math.cos(t) * Math.cos(tilt)).addScaledVector(w, Math.sin(t) * Math.cos(tilt)).addScaledVector(n, Math.sin(tilt)).multiplyScalar(R + 4.5); if (p.clone().normalize().dot(toAxis) < 0.72) pts.push(p.add(c)); }
      if (pts.length > 3) { caps.push(tube(pts, A.CAP / 2, 5, 2)); if (opened) arcs.push(pts.map((p) => p.clone())); }
    }
    // type II cells in the wall, bulging inward
    for (let k = 0; k < 3; k++) { const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(); if (d.dot(toAxis) > 0.6) continue; const p = c.clone().addScaledVector(d, R - 3); type2.push(blob(A.TYPE2 / 2, A.TYPE2 / 2, A.TYPE2 / 2, p.x, p.y, p.z, 8)); if (opened && d.z < 0) type2At = p; }
    if (opened || i % 5 === 0) { const d = V(rand() - 0.5, -0.6, rand() - 0.5).normalize(), p = c.clone().addScaledVector(d, R - 14); mac.push(blob(A.MACROPHAGE / 2, A.MACROPHAGE * 0.36, A.MACROPHAGE / 2, p.x, p.y, p.z, 10)); if (opened) macAt = p; }
    // type I cells: on the opened alveolus, its inner face tiled with thin cells of the measured area (each patch about
    // 5000 µm² of the sphere), each with its flattened nucleus; a narrow gap stands for the junctions between them
    if (opened) {
      const side = Math.sqrt(A.TYPE1_AREA) / (R - 1.5), gap = 0.035;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) {
        const ph = Math.PI + 0.25 + a * (side + gap), th = Math.PI / 2 - side - gap / 2 + b * (side + gap);
        type1.push(new THREE.SphereGeometry(R - 1.5, 8, 6, ph, side, th, side).applyQuaternion(q).translate(c.x, c.y, c.z));
        // the nucleus: where the cell is thickest, a flat lens bulging into the air space (drawn: about 8 by 3 µm)
        const pm = ph + side / 2, tm = th + side / 2, dir = V(-Math.cos(pm) * Math.sin(tm), Math.cos(tm), Math.sin(pm) * Math.sin(tm)).applyQuaternion(q);
        const at = c.clone().addScaledVector(dir, R - 2.5);
        type1.push(new THREE.SphereGeometry(1, 10, 6).scale(4, 4, 1.5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir)).translate(at.x, at.y, at.z));
        if (a === 1 && b === 0) type1At = at;
      }
    }
    if (opened) { openAt = c.clone(); sac = { c: c.clone(), toAxis: toAxis.clone(), arcs }; }   // kept for the motion
  });
  if (!type2At.lengthSq()) { type2At = openAt.clone().add(V(0, R - 3, -20)); type2.push(blob(5, 5, 5, type2At.x, type2At.y, type2At.z, 8)); }
  // the blood: an arteriole in with the bronchiole (oxygen-poor), and a venule out (oxygen-rich) that leaves the other
  // way, out to the edge of the acinus, where the veins run in the septa between acini and lobules, away from the airway
  const art = tube([V(-1000, BR + 70, 40), V(-500, BR + 60, 60), V(-150, 300, 120), V(60, 330, 150)], A.VESSEL / 2, 12, 5);
  const ven = tube(VENULE.map((p) => V(...p)), A.VESSEL / 2, 12, 5);
  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0.05, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U + 0.05, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-al-bronchiole', name: 'Respiratory bronchiole', kind: `airway · ${A.BRONCHIOLE / 1000} mm across`, cls: 'mucosa', color: [0.72, 0.42, 0.4], geometry: fin(bronch), open: true, label: at(V(-760, BR * 0.7, BR * 0.7)),
      clue: 'The last of the airways with a wall of its own, and the first with air sacs opening off its wall: the airways that only carry air end just upstream of it. It has no cartilage to hold it open, only a wall of smooth muscle.',
      description: 'The first airway of the respiratory zone, some seventeen to nineteen branchings down from the trachea: a few alveoli already open off its wall. The conducting airways end just upstream, at the terminal bronchiole. A bronchiole has no cartilage, no glands and few goblet cells: its lining is low cuboidal, part ciliated, with club cells (named), and its wall is smooth muscle, so its width is set by that muscle. Its near side is cut away along the first stretch to show the lining. The air in the airways above it, down to the terminal bronchiole, takes no part in gas exchange: the anatomical dead space, about 150 mL.' },
    { id: 'micro-al-club', name: 'Club cells', kind: 'domes in the bronchiolar lining', cls: 'gland', color: [0.95, 0.85, 0.55], geometry: fin(merge(club)), label: at(clubAt),
      clue: 'Non-ciliated cells of the small airways whose rounded tops bulge into the lumen. They secrete a protective protein, detoxify inhaled chemicals, and can divide to repair the lining.',
      description: 'The secretory cells of the bronchioles (formerly Clara cells), non-ciliated, with a dome-shaped top that bulges above the ciliated cells beside them. Where the airway loses its goblet cells and glands they take over: they secrete club cell secretory protein (CC16, a 16 kDa secretoglobin) and other parts of the lining fluid; they hold high levels of cytochrome P450 enzymes, which detoxify inhaled chemicals (and can turn some into toxins); and after injury some of them divide and replace the ciliated cells, as basal cells do higher up (Almuntashiri et al. 2020, J Clin Med 9:4039, PMC7764992). Their number and size are drawn; the cuboidal ciliated cells between them are not.' },
    { id: 'micro-al-muscle', name: 'Smooth muscle', kind: 'spiral bands', cls: 'muscle', color: [0.55, 0.2, 0.22], geometry: fin(merge(muscle)), label: at(V(-780, 0, BR + 9)),
      clue: 'Bands round the airway that narrow it when they contract. Epinephrine in the blood relaxes them (through beta-2 receptors); in asthma they tighten.',
      description: 'Bands of smooth muscle spiralling round the bronchiole. Contracting, they narrow it and raise the resistance to airflow (resistance varies inversely with the fourth power of the radius: halve the radius and it rises sixteen times). Parasympathetic nerves (acetylcholine) constrict; epinephrine acting on beta-2 receptors dilates, which is how an asthma inhaler works.' },
    { id: 'micro-al-alveoli', name: 'Alveoli', kind: `each ${um(A.ALVEOLUS)} across`, cls: 'lung', color: [0.78, 0.5, 0.5], geometry: fin(merge(walls)), open: true, label: at(centres[8].clone().add(V(0, 0, R))),
      clue: 'The air sacs where gas exchange happens: hundreds of millions of them, with a wall one flat cell thick and a total surface of some 70 to 130 square metres (half a tennis court at the larger figure).',
      description: 'The air sacs, where gas is exchanged: about 480 million in the two lungs, with a surface usually given as some 70 square metres (modern measurements by electron-microscope stereology give about 130). Oxygen diffuses from the air into the blood and carbon dioxide the other way, each down its own gradient of partial pressure. The wall is a single layer of very flat type I cells (named on the opened alveolus); between the air and the blood there is only that cell, a fused basement membrane and the capillary wall, half a micrometre in all (too thin to draw here). One alveolus is drawn cut open.' },
    { id: 'micro-al-capillary', name: 'Pulmonary capillaries', kind: `${um(A.CAP)} across`, cls: 'artery', color: [0.7, 0.12, 0.1], geometry: fin(merge(caps)), label: at(centres[2].clone().add(V(0, 0, R + 5))),
      clue: 'A net of the narrowest vessels wrapped over each air sac, so dense that the blood flows round the sac almost as a sheet. A red cell spends under a second here and is fully loaded in a third of that.',
      description: 'A dense net of capillaries over every alveolus: the blood flows round the air sac almost as a sheet. A red blood cell spends about three quarters of a second here at rest and is loaded with oxygen in a third of that, which leaves a reserve for exercise. Carbon dioxide leaves the blood at the same time: bicarbonate is turned back into CO2 by carbonic anhydrase in the red cells.' },
    { id: 'micro-al-type2', name: 'Type II cells', kind: `${um(A.TYPE2)} across · about ${Math.round((1 - A.TYPE1_COVER) * 100)} % of the surface`, cls: 'gland', color: [0.9, 0.7, 0.25], geometry: fin(merge(type2)), label: at(type2At),
      clue: 'Rounded, cuboidal ones set in the wall of the air sac that secrete surfactant, the detergent that keeps the sacs from collapsing.',
      description: 'Cuboidal cells set into the alveolar wall that make surfactant: a mixture of lipids and proteins that lowers the surface tension of the fluid lining the alveolus. Without it small alveoli would collapse into large ones and the lung would be far stiffer; premature babies, who do not make it yet, struggle to breathe. Type II cells also divide to replace the type I cells.' },
    { id: 'micro-al-macrophage', name: 'Alveolar macrophage', kind: `${um(A.MACROPHAGE)} across`, cls: 'vein', color: [0.5, 0.45, 0.75], geometry: fin(merge(mac)), label: at(macAt),
      clue: 'A wandering cell in the air sac that engulfs dust and microbes that got past the airways\' mucus.',
      description: 'A phagocyte that wanders over the alveolar surface and engulfs dust, bacteria and debris that got past the mucus and cilia of the airways: part of innate immunity. (Also called a dust cell.)' },
    { id: 'micro-al-elastic', name: 'Elastic fibres', kind: 'at the mouths of the alveoli', cls: 'ligament', color: [0.85, 0.82, 0.6], geometry: fin(merge(rings)), label: at(centres[13].clone().add(V(-R * 0.6, 0, R * 0.55))),
      clue: 'Stretched when the lung fills, they pull back when the muscles relax: the reason quiet breathing out needs no muscle.',
      description: 'Elastic fibres run through the walls of the alveoli and ring their mouths. Breathing in stretches them (the diaphragm and external intercostals do the work); when those relax the fibres recoil and air is pushed out, so quiet expiration is passive. In emphysema they are destroyed: the lung loses its recoil and the walls between alveoli break down.' },
    { id: 'micro-al-arteriole', name: 'Pulmonary arteriole', kind: `${um(A.VESSEL)} across · oxygen-poor blood`, cls: 'vein', color: [0.25, 0.3, 0.7], geometry: fin(art), label: at(V(-500, BR + 60, 60 + A.VESSEL / 2)),
      clue: 'It travels with the airway and brings blood from the right side of the heart: blood that is low in oxygen, though it is in an artery.',
      description: 'A branch of the pulmonary artery, travelling with the airway. It carries oxygen-poor blood from the right ventricle (it is an artery because it leaves the heart). Unlike systemic arterioles it constricts where oxygen is low, sending blood away from poorly ventilated alveoli so that ventilation and perfusion stay matched.' },
    { id: 'micro-al-venule', name: 'Pulmonary venule', kind: `${um(A.VESSEL)} across · oxygen-rich blood`, cls: 'artery', color: [0.8, 0.15, 0.12], geometry: fin(ven), label: at(V(...VENULE[2]).add(V(0, 0, A.VESSEL / 2))),
      clue: 'It collects the blood that has passed over the air sacs and starts it on its way to the left side of the heart: blood rich in oxygen, though it is in a vein. It does not go back the way the artery came.',
      description: 'A tributary of the pulmonary veins. It carries the freshly oxygenated blood away, towards the left atrium. Unlike the artery it does not follow the airway: it runs out to the edge of the acinus, and the veins it joins run in the connective-tissue septa between acini and lobules, apart from the bronchi and arteries, which travel together in the middle (the bronchovascular bundle). They meet the airways again only near the hilum. On a CT this is why disease of the small airways is centrilobular and disease spreading in the septa (oedema, lymphangitis) outlines the lobule.' },
    { id: 'micro-al-type1', name: 'Type I cells', kind: `${(A.TYPE1_AREA / 1000).toFixed(0)},000 µm² each · ${(A.TYPE1_VOLUME / A.TYPE1_AREA).toFixed(2)} µm thick on average`, cls: 'lung', color: [0.93, 0.72, 0.74], geometry: fin(merge(type1)), label: at(type1At),
      clue: 'The very flat cells that make the wall of the air sac: few in number, but they cover nearly all of its surface, and gas crosses through them.',
      description: `The flat cells (squamous pneumocytes) that line the alveolus: each spreads a sheet of cytoplasm over about ${A.TYPE1_AREA.toLocaleString()} µm² from a volume of ${A.TYPE1_VOLUME.toLocaleString()} µm³, so it averages ${(A.TYPE1_VOLUME / A.TYPE1_AREA).toFixed(2)} µm thick, and thinner still away from its nucleus. There are half as many of them as of type II cells, yet they cover about ${Math.round(A.TYPE1_COVER * 100)} % of the surface. Oxygen and carbon dioxide diffuse through them, through the fused basement membrane and through the capillary's endothelium: about 0.2 µm where it is thinnest and about 0.6 µm on average (harmonic mean, Gehr et al. 1978). They are long-lived and rarely divide; when they are injured, type II cells divide and turn into new ones. Six are drawn on the opened alveolus (the gaps between them stand for their tight junctions); their thickness cannot be drawn at this scale.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. An alveolus is ${A.ALVEOLUS} µm across, the bronchiole ${A.BRONCHIOLE / 1000} mm, a capillary ${A.CAP} µm.`,
    `Not drawn because it is too thin at this scale: the barrier between air and blood, about ${A.BARRIER} µm (here a seventh of a millimetre).`,
    'Simplified: the alveoli are plain balls (real ones are pressed into polyhedra and share their walls); the capillary net is far denser in life; one sac of twenty-two alveoli stands for some 480 million.',
  ];
  return { parts, facts };
}

/** the opened alveolus as it was built (its capillaries are placed by chance), for the motion: its centre, the way to its mouth, and its capillaries */
let sac: { c: THREE.Vector3; toAxis: THREE.Vector3; arcs: THREE.Vector3[][] } | undefined;

/**
 * One quiet breath, and the exchange of gases, as motion. The rate, the pressures and the time a red cell spends in the
 * capillary are published; the stretch and the paths of the dots are drawn.
 */
const B = {
  /** breaths a minute at rest. measured: adults 12 to 18 (OpenStax Anatomy and Physiology 2e, section 22.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/22-3-the-process-of-breathing). 15 is used, as in the whole body's quiet breath (breathing.ts): one breath in 4 s */
  RATE: 15,
  /** air moved by one quiet breath, millilitres. measured: tidal volume about 500 (same section) */
  TIDAL: 500,
  /** partial pressure of oxygen, mm Hg: in alveolar air, and in the blood arriving at the capillary. measured: about 104 and about 40, a difference of 64 (OpenStax Anatomy and Physiology 2e, section 22.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/22-4-gas-exchange) */
  O2: [104, 40] as [number, number],
  /** partial pressure of carbon dioxide, mm Hg: in the blood arriving, and in alveolar air. measured: about 45 and about 40, a difference of 5; carbon dioxide is about 20 times more soluble (same section) */
  CO2: [45, 40] as [number, number],
  /** time a red cell spends in an alveolar capillary at rest, seconds, and the time by which its oxygen has reached the level of the alveolar air. reference: 0.75, and "within 0.25 seconds (i.e., a third of the distance around the capillary)" (Binks, Pulmonary Physiology for Pre-Clinical Students, chapter 8, Virginia Tech Publishing; https://pressbooks.lib.vt.edu/pulmonaryphysiology/chapter/perfusion-and-diffusion-limitations-in-gas-exchange/) */
  TRANSIT: 0.75, LOADED: 0.25,
  /** how much wider an alveolus is drawn at the top of the breath, as a fraction: a drawing choice */
  STRETCH_DRAWN: 0.06,
  /** the share of the breath spent breathing in. measured: inspiration to expiration 1 to 2 in a person breathing spontaneously (Addison et al. 2024, IEEE J Transl Eng Health Med 12:721; https://doi.org/10.1109/JTEHM.2024.3496196), as in the whole body's quiet breath (breathing.ts, I_TO_E): a third */
  IN_SHARE: 1 / 3,
};
/**
 * Surface tension, Laplace's law and surfactant. The pressure that holds a wet sphere of radius r open against a surface
 * tension γ is P = 2γ / r (the Young–Laplace equation, as in Wikipedia, Pulmonary surfactant). Surface tension, mN/m, from
 * the table in that article: water at 25 °C 70; surfactant at equilibrium at 36 °C 25; a healthy lung at total lung
 * capacity 30, between 40 and 60 % of it 1 to 6 (3.5 used), below 40 % under 1 (0.5 used)
 * (https://en.wikipedia.org/wiki/Pulmonary_surfactant). Surfactant is about half dipalmitoylphosphatidylcholine (DPPC),
 * with SP-A to SP-D; it is made from about 24 weeks of gestation (lamellar bodies at 22 to 24 weeks: StatPearls, Lecithin Sphingomyelin Ratio; the fetal scenes say 24) and reaches mature levels at about 35; a
 * lecithin/sphingomyelin ratio below 2 to 1 is evidence of deficiency (Khawar, Marwaha and Griese, Surfactant, StatPearls,
 * NBK546600). Compliance is the change of volume for a change of pressure, C = ΔV/ΔP; it is higher on the way out than on
 * the way in at the same pressure (hysteresis); surfactant raises it, fibrosis lowers it (Edwards et al., Physiology,
 * Pulmonary Compliance, StatPearls, NBK554517). Drawn: the alveolus is taken to be 100 µm in radius at total lung
 * capacity (this scene's 200 µm across), so that its share of total lung capacity is (r / 100 µm)³
 */
const L = { WATER: 70, EQUILIBRIUM: 25, TLC: 30, MID: 3.5, LOW: 0.5, R_TLC_DRAWN: 100, DPPC_PCT: 50, MADE_WEEKS: 24, MATURE_WEEKS: 35, LS_RATIO: 2 };
/** cm of water per pascal (1 cmH2O = 98.0665 Pa, by definition) */
const CMH2O = 98.0665;
function breath(): Motion {
  /** round the opened alveolus (the second of the first ring: its centre does not depend on chance) */
  const OPEN: [Vec3, Vec3] = [[-150, 20, 100], [30, 200, 275]];
  const R = A.ALVEOLUS / 2, life = 60 / B.RATE, swell = through([[0, 0], [B.IN_SHARE, 1], [1, 0]], 96);
  return {
    kind: 'schematic', seconds: life, shown: 10, loop: true, span: 'One quiet breath',
    units: { per: A.U, origin: [0.05, 1.2, 0] },
    note: `A diagram drawn on this scene's parts. One breath at ${B.RATE} a minute; the red cells take about the published ${B.TRANSIT} s through the capillary and have turned red a third of the way along, as the textbooks give it (OpenStax; Binks, Pulmonary Physiology). Breathing in takes a third of the breath and breathing out two thirds (1 to 2, as in the whole body's breath). Drawn, not measured: the stretch of the alveoli (${Math.round(B.STRETCH_DRAWN * 100)}% wider) and the paths of the dots. The dots of gas stand for molecules and are drawn enormously too large; blood is shown only on the opened alveolus and on the outside of the two larger vessels.`,
    scale: 'Gas crosses the wall all through the breath, not in turns as the captions take it; and breathing out begins as soon as breathing in ends (a third of the way through, as the shrinking shows), not at the last caption.',
    phases: [
      { at: 0, name: 'Breathing in: the alveoli stretch', look: ['Alveoli', 'Respiratory bronchiole'],
        text: `The diaphragm contracts and the chest widens. The lungs are held to the chest wall by the pleura, so they are pulled wider too; pressure in the alveoli falls just below that of the atmosphere, and air flows in down the pressure gradient (Boyle's law: more volume, less pressure). A quiet breath brings in about ${B.TIDAL} mL.` },
      { at: 0.33, name: 'Oxygen crosses into the blood', frame: OPEN, from: [0.2, 0.75, 0.6],
        text: `Oxygen diffuses from the air of the alveolus, where its partial pressure is about ${B.O2[0]} mm Hg, into blood arriving at about ${B.O2[1]}: through the thin type I cell, the fused basement membranes and the capillary wall, half a micrometre in all. A red cell spends about ${B.TRANSIT} s in the capillary and is fully loaded within the first ${B.LOADED} s, so there is time to spare, even in exercise.` },
      { at: 0.55, name: 'Carbon dioxide crosses into the air', frame: OPEN, from: [0.2, 0.75, 0.6],
        text: `Carbon dioxide goes the other way, from blood at about ${B.CO2[0]} mm Hg to alveolar air at about ${B.CO2[1]}. The gradient is small, but carbon dioxide is about 20 times more soluble than oxygen, so it crosses just as fast. Each gas follows its own partial pressure gradient; neither is pumped.` },
      { at: 0.66, name: 'Breathing out: elastic recoil', look: ['Elastic fibres', 'Alveoli', 'Type II cells'],
        text: 'Quiet breathing out takes no muscle work. The diaphragm relaxes, and the stretched elastic fibres and the surface tension of the film of water lining the alveoli pull the lung back; pressure in the alveoli rises just above atmospheric and the air leaves. Surfactant from the type II cells lowers that surface tension, so the alveoli do not collapse at the end of the breath.' },
      { at: 0.84, name: 'Surface tension, Laplace and surfactant', look: ['Type II cells', 'Alveoli'],
        text: `The film of water lining each alveolus pulls it smaller, with a pressure P = 2T / r (Laplace's law, the graph): the smaller the alveolus, the higher the pressure, so with plain water (T about ${L.WATER} mN/m) small alveoli would empty into large ones and collapse. Surfactant, made by the type II cells (about half of it the phospholipid DPPC, with the proteins SP-A to SP-D), lowers T, and lowers it most as the alveolus shrinks and its molecules crowd together: about ${L.TLC} mN/m at full inflation, ${L.MID - 2.5} to ${L.MID + 2.5} at half, under 1 below that. So P falls as r falls, small and large alveoli stay open together, and the lungs are easier to stretch: higher compliance (C = ΔV/ΔP). At the same pressure the lung holds more air breathing out than breathing in (hysteresis). Compliance is low in fibrosis (stiff lungs) and high in emphysema (lost elastic recoil). Babies born before surfactant is mature (it is made from about ${L.MADE_WEEKS} weeks and mature at about ${L.MATURE_WEEKS}) get neonatal respiratory distress syndrome: a lecithin/sphingomyelin ratio in amniotic fluid below ${L.LS_RATIO} to 1 warns of it; corticosteroids given to the mother before birth hasten surfactant and help prevent it; surfactant put into the airway treats it.` },
    ],
    tracks: () => {
      if (!sac) alveolus();
      const { c, toAxis, arcs } = sac!, v = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z], o = v(c), mean = 1 + B.STRETCH_DRAWN / 2;
      const grow = (part: string) => ({ kind: 'deform' as const, part, mode: 'radial' as const, about: 'point' as const, origin: o, curve: swell, amount: B.STRETCH_DRAWN });
      const out = (p: THREE.Vector3, f: number) => v(c.clone().addScaledVector(p.clone().sub(c), f));
      // the capillaries of the opened alveolus, at its middle size
      const beads = arcs.map((a) => a.map((p) => out(p, mean)));
      // where gas crosses: points of those capillaries, from the air inside the alveolus (not across its mouth)
      const spots = arcs.flatMap((a) => a.filter((_, k) => k % 3 === 1)).filter((p) => p.clone().sub(c).normalize().dot(toAxis) < 0.5);
      const o2 = spots.map((p) => [out(p, 0.45), out(p, 0.93), out(p, mean)]), co2 = spots.map((p) => [out(p, mean), out(p, 0.93), out(p, 0.45)]);
      // air: in through the mouth from the alveolar duct, and out again
      const mouth = c.clone().addScaledVector(toAxis, R * 0.8), duct = c.clone().addScaledVector(toAxis, R * 1.9);
      const air = spots.filter((_, k) => k % 2 === 0).map((p) => [v(duct), v(mouth), out(p, 0.25), out(p, 0.6)]);
      const blue: Vec3 = [0.3, 0.32, 1], red: Vec3 = [1, 0.12, 0.08];
      return [
        grow('Alveoli'), grow('Pulmonary capillaries'), grow('Type II cells'), grow('Alveolar macrophage'), grow('Elastic fibres'),
        { kind: 'flow', name: 'Red cells', paths: beads, count: beads.length * 6, radius: 7.5, colors: [blue, red, red, red], laps: Math.round(life / B.TRANSIT) },
        { kind: 'flow', name: 'Red cells', paths: [[[-1000, BR() + 70, 40], [-500, BR() + 60, 60], [-150, 300, 120], [60, 330, 150]]], count: 70, radius: 8, spread: A.VESSEL / 2 + 4, colors: [blue], laps: 2 },
        { kind: 'flow', name: 'Red cells', paths: [VENULE], count: 80, radius: 8, spread: A.VESSEL / 2 + 4, colors: [red], laps: 2 },
        { kind: 'flow', name: 'Air', paths: air, count: 70, radius: 4, spread: 14, colors: [[0.75, 0.9, 1]], emit: [0.02, B.IN_SHARE - 0.08], life: 0.14 },
        { kind: 'flow', name: 'Air', paths: air.map((p) => [...p].reverse()), count: 70, radius: 4, spread: 14, colors: [[0.75, 0.9, 1]], emit: [B.IN_SHARE + 0.02, 0.9], life: 0.14 },
        { kind: 'flow', name: 'Oxygen (O₂)', paths: o2, count: 90, radius: 3.6, spread: 4, colors: [[0.6, 0.95, 1], [1, 0.5, 0.45]], laps: 3 },
        { kind: 'flow', name: 'Carbon dioxide (CO₂)', paths: co2, count: 70, radius: 3.6, spread: 4, colors: [[0.75, 0.6, 1], [1, 0.9, 0.35]], laps: 3 },
        laplace(),
      ];
    },
  };
}
const BR = () => A.BRONCHIOLE / 2;
/** Laplace's law for one alveolus, P = 2T / r, against its radius: with water, with surfactant at equilibrium, and with surfactant as the alveolus shrinks (T falling with the share of total lung capacity, as in L above); cm of water */
function laplace(): TraceTrack {
  const rs = Array.from({ length: 29 }, (_, k) => 30 + k * 2.5), P = (T: number, r: number) => (2 * T * 1e-3) / (r * 1e-6) / CMH2O;
  const share = (r: number) => (r / L.R_TLC_DRAWN) ** 3, Tlung = (r: number) => { const f = share(r); return f >= 1 ? L.TLC : f >= 0.6 ? L.MID + (L.TLC - L.MID) * (f - 0.6) / 0.4 : f >= 0.4 ? L.LOW + (L.MID - L.LOW) * (f - 0.4) / 0.2 : L.LOW; };
  return { kind: 'trace', title: "Laplace's law in one alveolus (P = 2T/r)", x: { label: 'Radius (full lung at 100)', unit: 'µm', min: 30, max: 100 }, y: { label: 'pressure to keep it open', unit: 'cmH₂O', min: 0, max: 50 }, height: 112,
    marks: [{ y: +P(L.WATER, L.R_TLC_DRAWN).toFixed(1), label: 'water, r 100 µm' }],
    series: [
      { name: `Water (${L.WATER} mN/m)`, color: '#7fb8ff', values: rs.map((r) => P(L.WATER, r)), xs: rs, still: true },
      { name: `Surfactant at equilibrium (${L.EQUILIBRIUM} mN/m)`, color: '#e0c060', values: rs.map((r) => P(L.EQUILIBRIUM, r)), xs: rs, still: true },
      { name: 'Surfactant in a breathing lung', color: '#8fe08a', values: rs.map((r) => P(Tlung(r), r)), xs: rs, still: true },
    ] };
}
/** the venule's path, µm: from the far side of the sac out and down to the edge of the acinus (where the septum would be), not back along the airway. Drawn to the rule in A above */
const VENULE: Vec3[] = [[470, -230, 120], [560, -400, 170], [600, -640, 190], [620, -900, 170]];

export const scene: MicroScene = {
  key: 'alveolus', title: 'Alveoli', view: [0.25, 0.3, 1], organ: ['Lungs and airway'], study: ['respiratory'], build: alveolus, motion: breath(),
  names: ["Respiratory bronchiole", "Club cells", "Smooth muscle", "Alveoli", "Pulmonary capillaries", "Type II cells", "Alveolar macrophage", "Elastic fibres", "Pulmonary arteriole", "Pulmonary venule", "Type I cells"],
  of: (o) => o.system === 'respiratory' && o.tissue === 'lung',
  blurb: 'The end of the airway: a respiratory bronchiole opening into a sac of alveoli, each wrapped in capillaries.',
};
