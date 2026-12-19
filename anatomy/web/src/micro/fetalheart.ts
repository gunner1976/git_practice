import * as THREE from 'three';
import { merge, type MicroPart, type MicroScene, type Motion, type Vec3, type Track } from './kit.ts';

/**
 * The heart and great vessels of the human fetus from real data: the label map of the normal heart of the KCL fetal
 * heart MRI atlas (King's College London; CC0 1.0; Uus et al. 2022, J Cardiovasc Magn Reson 24:71), an average of
 * magnetic resonance images taken before birth. Each label is the BLOOD in a chamber or vessel, drawn by hand on the
 * averaged image; pipeline/scans/placenta/build_heart.py makes a surface of each and smooths it lightly; nothing is
 * modelled. In millimetres (x the fetus's left, y toward the head, z the front), then enlarged by one factor.
 */
const H = {
  /** metres of the scene per millimetre: 14 times the size of the atlas */
  U: 0.014,
  /** the fetuses that were averaged: their age in weeks of gestation, from and to, and how many. measured: "third-trimester singleton pregnancies (gestational age 29 to 34 weeks)"; 29 fetuses without reported anomalies by the atlas's README, 28 healthy controls by the paper's abstract (Uus et al. 2022, J Cardiovasc Magn Reson 24:71; https://doi.org/10.1186/s12968-022-00902-z) */
  AGE: [29, 34] as [number, number], FETUSES: [28, 29] as [number, number],
  /** everything labelled: across, high, front to back (mm); and the size of a voxel. measured: 36.0 by 65.4 by 48.6 mm; 0.6 mm (our measurement of the KCL fetal heart MRI atlas, normal heart; https://gin.g-node.org/kcl_cdb/fetal_heart_mri_atlases) */
  ALL: [36.0, 65.4, 48.6] as [number, number, number], VOXEL: 0.6,
  /** the blood of the four chambers together: across, high, front to back (mm) and its volume (mL). measured: 34.8 by 26.4 by 38.4 mm; 10.1 mL (our measurement of the same atlas) */
  HEART: [34.8, 26.4, 38.4, 10.1] as number[],
  /** blood in the right atrium, right ventricle, left atrium and left ventricle (mL). measured: 3.25, 2.80, 1.63 and 2.38 mL, a blur over the whole heartbeat (our measurement of the same atlas) */
  BLOOD: [3.25, 2.8, 1.63, 2.38] as number[],
  /** least distance between the blood of the two atria, and of the two ventricles (mm). measured: 1.5 and 2.8 mm, with nothing labelled between (our measurement of the same atlas) */
  GAP: [1.5, 2.8] as [number, number],
  /** pulmonary trunk: across and long (mm). measured: 7.9 mm (6.8 to 8.3), 9.5 mm from the ventricle to where it divides (our measurement of the same atlas: the circle of equal area on sections across the vessel) */
  TRUNK: [7.9, 9.5] as [number, number],
  /** the aorta, across (mm): ascending part and arch; its narrowest place, the isthmus, and the length that is under 4 mm; descending part. measured: 5.4 (4.9 to 6.1); 3.0 and 5 mm; 5.8 (5.6 to 6.0) (our measurement of the same atlas) */
  AORTA: [5.4, 3.0, 5, 5.8] as number[],
  /** arterial duct (ductus arteriosus): across, and the length of its label (mm). measured: 3.8 mm (3.6 to 4.7); 15.5 mm (our measurement of the same atlas) */
  DUCT: [3.8, 15.5] as [number, number],
  /** right and left pulmonary artery, across (mm). measured: 2.6 and 2.8 mm (our measurement of the same atlas) */
  LUNG_ARTERIES: [2.6, 2.8] as [number, number],
  /** pulmonary veins: separate pieces labelled, and the blood in them (mL). measured: 4 pieces, two on each side (82 to 217 voxels each), and a fifth piece that is one stray voxel; 0.13 mL (our measurement of the same atlas) */
  LUNG_VEINS: [4, 0.13] as [number, number],
  /** brachiocephalic, left common carotid and left subclavian artery, across (mm). measured: 2.8, 2.2 and 2.3 mm; at 3 to 5 voxels across these are good to about 0.6 mm (our measurement of the same atlas) */
  ARCH_BRANCHES: [2.8, 2.2, 2.3] as number[],
  /** superior vena cava, across; inferior vena cava, across, at its widest, and the length labelled (mm). measured: 5.0; 3.4, 5.3 and about 22 (our measurement of the same atlas) */
  SVC: 5.0, IVC: [3.4, 5.3, 22] as number[],
  /** left brachiocephalic (innominate) vein, arch of the azygos vein, and trachea, across (mm). measured: 3.1, 2.3 and 3.5 mm (our measurement of the same atlas) */
  OTHERS: [3.1, 2.3, 3.5] as number[],
  /** length of descending aorta labelled (mm). measured: 46 mm along the middle of the label (its height alone is 45.6 mm; the 39 mm of length_mm is the path through its skeleton, which stops short of both ends) (our measurement of the same atlas) */
  DESCENDING: 46,
};

function fetalheart(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of the real fetal heart needs its file of real data');
  const { U } = H, lift = 1.2;
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 1) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  /** one part from one or more labels of the atlas */
  const G = (names: string[], dx: number, dy: number, dz?: number) => { const l = names.map((n) => scan.get(n)!.clone()); const geometry = fin(l.length > 1 ? merge(l) : l[0]); return { geometry, label: far(geometry, dx, dy, dz) }; };
  const mm = (v: number) => `${v} mm`, ml = (v: number) => `${v} mL`, drawn = 'the scene "Fetal circulation"';
  const parts: MicroPart[] = [
    { id: 'micro-fh-ra', name: 'Right atrium', kind: `${ml(H.BLOOD[0])} of blood`, cls: 'organ', color: [0.46, 0.26, 0.52], ...G(['right_atrium'], -1, 0.2, 0.4),
      clue: 'The upper chamber that takes in both great veins. The richer stream, from below, is aimed across it at the opening into the chamber beside it; the poorer one, from the head, passes down into the pump beneath.',
      description: `The right side receives the blood of both venae cavae. The stream from the inferior vena cava, which carries the blood from the placenta, is directed across the chamber at the foramen ovale and passes to the left atrium; what does not cross, mostly the oxygen-poor blood from the head, goes to the right ventricle and the pulmonary trunk. Because the unexpanded lungs resist flow, pressure is higher on the right. At birth the lungs open, pressure in the left atrium rises above the right, and the flap is pressed shut (the fossa ovalis). Shown: the blood in the right atrium, ${ml(H.BLOOD[0])} in this average, not its wall. The foramen ovale is not in the data: the blood of the two atria is labelled as two separate pools, ${mm(H.GAP[0])} apart at the nearest, with nothing marked between them. It is drawn in ${drawn}.` },
    { id: 'micro-fh-rv', name: 'Right ventricle', kind: `${ml(H.BLOOD[1])} of blood · pumps the larger share`, cls: 'organ', color: [0.38, 0.28, 0.58], ...G(['right_ventricle'], -0.3, -0.5, 1),
      clue: 'In the fetus this side of the heart does the larger share of the work, and most of what it pumps does not reach the lungs.',
      description: `In the fetus the two ventricles pump in parallel, not in series, and the right does more. It sends its blood into the pulmonary trunk, and most of that takes the ductus arteriosus to the descending aorta, bypassing the lungs. After birth the two sides pump in series: the right serves only the lungs, at low pressure, and the wall of the left ventricle becomes the thicker. Shown: the blood in the right ventricle, ${ml(H.BLOOD[1])} against ${ml(H.BLOOD[3])} in the left. The images are not timed to the heartbeat, so each chamber is a blur over the whole beat; the muscle and the valves are not in the data.` },
    { id: 'micro-fh-la', name: 'Left atrium', kind: `${ml(H.BLOOD[2])} of blood`, cls: 'organ', color: [0.6, 0.26, 0.3], ...G(['left_atrium'], 0.8, 0.4, -0.6),
      clue: 'Filled mostly through the opening from the other side, not from the lungs. The small veins from the lungs end here too, but before birth they bring little.',
      description: `The left side is filled mainly through the foramen ovale, since little blood returns from the lungs. So the left atrium holds the better-oxygenated blood of the heart: the stream from the placenta that crossed from the right atrium, with a little from the pulmonary veins. Shown: the blood in the left atrium, ${ml(H.BLOOD[2])}, the smallest of the four pools here; the pulmonary veins enter it at the back. The opening it is filled through is not in the data (see ${drawn}).` },
    { id: 'micro-fh-lv', name: 'Left ventricle', kind: `${ml(H.BLOOD[3])} of blood · to the heart and brain`, cls: 'organ', color: [0.62, 0.2, 0.22], ...G(['left_ventricle'], 1, -0.6, 0.5),
      clue: `It pumps the best blood in the heart into the first stretch of the body's main artery, so that the heart muscle and the brain are served first.`,
      description: `The left ventricle pumps the better-oxygenated blood of the left side into the ascending aorta: the coronary arteries and the arteries to the head leave first. In the fetus the two ventricles pump in parallel, not in series, and the right does more. Shown: the blood in the left ventricle, ${ml(H.BLOOD[3])}, lying to the left and in front of the left atrium; its wall is not in the data, and the blood of the two ventricles lies ${mm(H.GAP[1])} apart where the unlabelled septum is.` },
    { id: 'micro-fh-trunk', name: 'Pulmonary trunk', kind: `${mm(H.TRUNK[0])} · wider than the aorta`, cls: 'organ', color: [0.3, 0.32, 0.62], ...G(['pulmonary_trunk'], 0.2, 0.4, 1),
      clue: `The artery leaving the right ventricle. Only a small share of its flow (about a tenth of the heart's whole output in the textbooks, 13 to 25% as measured in human fetuses) continues into the lungs, whose vessels are clamped down; the rest takes a short cut.`,
      description: `The artery that leaves the right ventricle and divides into the arteries of the two lungs; the ductus arteriosus runs on from it to the aorta. The lungs are full of fluid and their vessels are constricted (low oxygen constricts pulmonary vessels, the opposite of its effect elsewhere), so their resistance is high and only a small share of the heart's output passes through them: about a tenth in the textbook account, which rests on fetal lambs, and 11 to 25% in Doppler and MRI measurements on human fetuses. Shown: the blood in the trunk, ${mm(H.TRUNK[1])} long. In this atlas it is ${mm(H.TRUNK[0])} across where the ascending aorta and arch, measured as one tube, are ${mm(H.AORTA[0])} (the ascending part alone is about 6 mm): before birth it is the wider of the two great arteries, as the right ventricle pumps the larger share.` },
    { id: 'micro-fh-duct', name: 'Ductus arteriosus (arterial duct)', kind: `${mm(H.DUCT[0])} · pulmonary trunk to aorta`, cls: 'organ', color: [0.62, 0.5, 0.1], ...G(['arterial_duct'], 1, 0.6, 0),
      clue: `One of the three shunts of the fetus: a short, muscular vessel joining the artery to the lungs with the body's main artery. It carries most of the right ventricle's output past the lungs.`,
      description: `A short vessel from the pulmonary trunk to the aorta, joining it beyond the branches to the head. Most of the right ventricle's output takes it, bypassing the lungs. It is held open by prostaglandins and low oxygen; after birth, rising oxygen makes its muscle contract and it closes within a few days, and over the following weeks it becomes a fibrous cord (the ligamentum arteriosum). Still open: a patent ductus arteriosus, which can be closed with a prostaglandin inhibitor such as indomethacin; an infusion of prostaglandin E keeps it open in a newborn whose heart defect needs it. Shown: the blood in the duct as the atlas labels it, ${mm(H.DUCT[0])} across, running back from the trunk to meet the aorta just beyond its narrowest place. Its label is ${mm(H.DUCT[1])} long, but where the trunk ends and the duct begins is the choice of the person who drew the labels.` },
    { id: 'micro-fh-arch', name: 'Ascending aorta and aortic arch', kind: `${mm(H.AORTA[0])} · ${mm(H.AORTA[1])} at the isthmus`, cls: 'organ', color: [0.62, 0.16, 0.14], ...G(['aorta_ascending_and_arch'], -0.6, 0.5, 1),
      clue: `The first stretch of the body's main artery, from the left ventricle up and over toward the back. The coronary vessels and the branches to the head leave it before the short cut from the lungs' artery joins, so they get the best blood.`,
      description: `The ascending aorta and arch carry the best blood to the heart and head. The last stretch of the arch, between the left subclavian artery and the place where the ductus arteriosus joins, is the isthmus: before birth little blood passes through it, since the head and arms have taken most of what the left ventricle pumps and the lower body is fed through the duct, and it is the narrowest part of the aorta. A narrowing that remains here after birth is a coarctation of the aorta. Shown: the blood in the ascending aorta and arch, ${mm(H.AORTA[0])} across, narrowing to about ${mm(H.AORTA[1])} over its last ${mm(H.AORTA[2])} before the descending aorta (${mm(H.AORTA[3])}).` },
    { id: 'micro-fh-branches', name: 'Arteries to the head and arms', kind: 'three branches of the arch', cls: 'organ', color: [0.62, 0.32, 0.16], ...G(['brachiocephalic_artery', 'left_common_carotid_artery', 'left_subclavian_artery'], 0, 1, 0.3),
      clue: 'Three branches that leave the top of the arch before the short cut from the lungs\' artery joins the main artery. They carry the better-oxygenated blood of the left ventricle to the brain and the upper limbs.',
      description: `The brachiocephalic artery (to the right arm and the right side of the head and neck), the left common carotid artery and the left subclavian artery leave the arch in that order. They leave before the ductus arteriosus joins, so the brain and the arms receive better-oxygenated blood than the trunk and legs. Shown: the blood in the three vessels, ${H.ARCH_BRANCHES[0]}, ${H.ARCH_BRANCHES[1]} and ${H.ARCH_BRANCHES[2]} mm across, three labels of the atlas joined into one part here; each ends in a rounded cap where the labelling stopped.` },
    { id: 'micro-fh-desc', name: 'Descending aorta', kind: `${mm(H.AORTA[3])} · a poorer mixture`, cls: 'organ', color: [0.56, 0.22, 0.4], ...G(['aorta_descending'], 0.3, -1, -0.3),
      clue: `The body's main artery. Beyond the point where the short cut from the lung artery joins it, its blood is a poorer mixture than what went to the head.`,
      description: `The descending aorta, after the ductus arteriosus has joined, carries a less oxygenated mixture (about 55% saturated, in fetal lambs) to the trunk and legs, and about half of it goes on to the placenta. So before birth the lower body gets poorer blood than the heart and head. Shown: the blood in ${mm(H.DESCENDING)} of the descending aorta, ${mm(H.AORTA[3])} across, running down the back of the chest. It ends in a rounded cap where the labelling stopped, well above the umbilical arteries, which are not in the data.` },
    { id: 'micro-fh-lungarteries', name: 'Right and left pulmonary arteries', kind: `${H.LUNG_ARTERIES[0]} and ${mm(H.LUNG_ARTERIES[1])} · little flow before birth`, cls: 'organ', color: [0.36, 0.42, 0.62], ...G(['right_pulmonary_artery', 'left_pulmonary_artery'], -1, 0, -0.2),
      clue: `The two vessels that lead from the lungs' great artery into the lungs themselves. Before birth they take only a small share of its flow, because the vessels of the fluid-filled lungs are clamped down; with the first breaths they open up.`,
      description: `The pulmonary trunk divides into a right and a left pulmonary artery, one for each lung. Before birth the vessels of the lungs are constricted, so little of the trunk's flow enters them and the rest takes the ductus arteriosus. With the first breaths the lungs fill with air, oxygen rises, their vessels relax, resistance falls and the whole output of the right ventricle passes through them. Shown: the blood in the two arteries with their first branches, ${H.LUNG_ARTERIES[0]} and ${mm(H.LUNG_ARTERIES[1])} across against ${mm(H.TRUNK[0])} for the trunk and ${mm(H.DUCT[0])} for the duct; two labels of the atlas joined into one part here.` },
    { id: 'micro-fh-lungveins', name: 'Pulmonary veins', kind: `${H.LUNG_VEINS[0]} short pieces · ${ml(H.LUNG_VEINS[1])}`, cls: 'organ', color: [0.52, 0.3, 0.44], ...G(['pulmonary_veins'], 1, 0, -1),
      clue: 'Small vessels that bring blood back from the lungs to the upper left chamber. Before birth they carry little, and it is not rich in oxygen, since the lungs exchange no gas.',
      description: `Four veins, two from each lung, enter the back of the left atrium. Before birth little blood returns through them, and it is oxygen-poor, because the fetal lungs exchange no gas. After birth they carry the whole output back from the lungs, rich in oxygen: the only veins of the adult that carry oxygen-rich blood. Shown: the blood in short lengths of the veins where they meet the left atrium, labelled in ${H.LUNG_VEINS[0]} separate pieces, two on each side (a fifth speck of the same label, one voxel, shows as a dot beside the lower right one), ${ml(H.LUNG_VEINS[1])} in all.` },
    { id: 'micro-fh-svc', name: 'Superior vena cava', kind: `${mm(H.SVC)} · from the head`, cls: 'organ', color: [0.22, 0.3, 0.62], ...G(['svc'], -1, 0.8, 0.3),
      clue: 'The great vein from the head and arms. Its oxygen-poor stream crosses the right atrium downward into the right ventricle, hardly mixing with the stream from below.',
      description: `Oxygen-poor blood from the head and arms. In the right atrium it is directed down through the tricuspid valve, crossing the richer stream from the inferior vena cava with little mixing. Shown: the blood in the vein, ${mm(H.SVC)} across, down to the right atrium; the left brachiocephalic vein joins it from the left and the arch of the azygos vein from behind. The label runs on about 7 mm above the first of these, into what is by name the right brachiocephalic vein.` },
    { id: 'micro-fh-ivc', name: 'Inferior vena cava', kind: `${mm(H.IVC[0])} · mixed`, cls: 'organ', color: [0.56, 0.2, 0.46], ...G(['ivc'], -0.6, -1, 0.3),
      clue: 'The great vein from the lower body. Above the liver it carries a mixture: used blood from the legs with fresh blood from the placenta, aimed at the opening between the two upper chambers.',
      description: `Blood from the lower body, joined by the placental blood from the ductus venosus. Where it enters the right atrium, the stream is directed across the chamber at the foramen ovale. Shown: the blood in its last ${mm(H.IVC[2])}, ${mm(H.IVC[0])} across (${mm(H.IVC[1])} at its widest), ending below in a rounded cap where the labelling stopped. A stub about 3 mm long joins it from the front just below the heart and is part of the same label: the end of a vein coming up through the liver (a hepatic vein or the ductus venosus; the atlas does not say which). The ductus venosus and the umbilical vein, which bring the blood of the placenta to it, have no label of their own in the data: they are drawn in ${drawn}.` },
    { id: 'micro-fh-innominate', name: 'Left brachiocephalic vein (innominate vein)', kind: `${mm(H.OTHERS[0])} · joins the superior vena cava`, cls: 'organ', color: [0.2, 0.42, 0.6], ...G(['innominate_vein'], 1, 0.6, 0.6),
      clue: 'It crosses in front of the branches of the arch, bringing blood from the left side of the head and the left arm over to the great vein on the other side.',
      description: `The vein of the left arm and the left side of the head and neck. It crosses the midline in front of the arteries of the arch to join the vein of the right side, and the two form the superior vena cava. Its blood is oxygen-poor, like all that the superior vena cava carries. Shown: the blood in the vein, ${mm(H.OTHERS[0])} across; the atlas calls it the innominate vein.` },
    { id: 'micro-fh-azygos', name: 'Azygos vein (its arch)', kind: `${mm(H.OTHERS[1])} · into the superior vena cava`, cls: 'organ', color: [0.14, 0.46, 0.5], ...G(['azygos_vein'], -0.3, -0.3, -1),
      clue: 'It drains the wall of the chest and arches forward over the root of the right lung to empty into the great vein from the head and arms.',
      description: `The azygos vein runs up the back of the chest on the right of the spine, collecting the veins between the ribs, and arches forward over the root of the right lung into the superior vena cava. It links the territories of the two venae cavae, so blood can find a way round through it if one of them is blocked. Shown: the blood in its arch and in about 14 mm of the vein below it, ${mm(H.OTHERS[1])} across; the atlas calls the whole label the arch.` },
    { id: 'micro-fh-trachea', name: 'Trachea', kind: `${mm(H.OTHERS[2])} · holds fluid before birth`, cls: 'organ', color: [0.5, 0.5, 0.46], ...G(['trachea'], 0.2, 1, -0.5),
      clue: 'The windpipe. Before birth it holds fluid, not air: the lungs exchange no gas until the first breath.',
      description: `The airway from the larynx to the lungs. The fetal lungs are filled with fluid and exchange no gas: the placenta is the organ of gas exchange, nutrition and excretion. Surfactant, made from about week 24 and plentiful by week 35, lets the alveoli stay open after the first breath; premature babies may lack it. Shown: the trachea as the atlas labels it, ${mm(H.OTHERS[2])} across, down past where it divides: the label takes in about 8 mm of each main bronchus. It is here as a landmark: the arch of the aorta passes on its left. The lungs themselves are not in the data.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times the size of the atlas. Everything labelled is ${H.ALL[0]} mm across, ${H.ALL[1]} mm high and ${H.ALL[2]} mm from front to back; the blood of the four chambers together is ${H.HEART[0]} mm across and ${H.HEART[3]} mL. Seen from the front, the fetus's left is on your right.`,
    `Real: human hearts before birth. This is an average of ${H.FETUSES[0]} or ${H.FETUSES[1]} healthy fetuses (the atlas's README says ${H.FETUSES[1]}, its paper ${H.FETUSES[0]}) of ${H.AGE[0]} to ${H.AGE[1]} weeks of gestation, from magnetic resonance images taken in the womb and corrected for the fetus's movement: the open fetal heart atlas of King's College London. A clinician drew the labels by hand on the averaged image (its voxels are ${H.VOXEL} mm, but the scans it was built from had 1.25 mm pixels in slices 2.5 mm thick, so the true detail is about a millimetre), and each surface here is made from one label; nothing is modelled.`,
    `What is shown is the BLOOD inside the heart and vessels, not their walls: in these images flowing blood is dark and it is the dark that was labelled. So the chambers stand apart where the unlabelled walls and valves lie between them, and every vessel ends in a rounded cap where the labelling stopped, not where the vessel ends. The images are not timed to the heartbeat, so the chambers are blurred over the whole beat, and an average of many fetuses is smoother than any one heart.`,
    `The fetal circulation as it can be read here: the pulmonary trunk (${mm(H.TRUNK[0])}) is wider than the aorta (${mm(H.AORTA[0])}), the arteries of the lungs are small (${H.LUNG_ARTERIES[0]} and ${mm(H.LUNG_ARTERIES[1])}), and the ductus arteriosus (${mm(H.DUCT[0])}) runs on into the descending aorta (in life it carries most of the right ventricle's blood past the lungs; that is known from measurements of flow, which this atlas does not hold), joining it just beyond the narrow isthmus (${mm(H.AORTA[1])}). The arteries to the head leave the arch before that, with the better blood.`,
    'At birth: the first breaths open the lungs and their vessels, so blood flows through them and returns to the left atrium; the ductus arteriosus closes in a day or two and becomes the ligamentum arteriosum; and the two sides of the heart, which pumped in parallel, now pump in series.',
    `Not in the data, so not shown: the foramen ovale, the ductus venosus, the umbilical vein and arteries, the placenta, the liver and the lungs (all drawn in ${drawn}); the heart muscle, the septa and the valves; the coronary arteries. All 19 labels of the atlas are used; the three branches of the arch are joined into one part, and so are the two pulmonary arteries. The colours are a drawing choice, redder for blood richer in oxygen: the data hold no measure of oxygen.`,
  ];
  return { parts, facts };
}

/**
 * The two streams of the fetal heart, as motion, drawn on the real shapes. The shapes are data; the movement is not:
 * no flow was measured in these images. The centre lines below were worked out from the atlas's own meshes (the middle
 * of each of a few slices across a vessel), in millimetres.
 */
const FLOW = {
  /** oxygen saturation of the blood, per cent, by place. measured: superior vena cava, and inferior vena cava below the liver, 35-40; right ventricle and pulmonary artery about 50; left ventricle and ascending aorta about 65; descending aorta about 55 (Rudolph 2009, Congenital Diseases of the Heart, 3rd ed., chapter 1 "The fetal circulation", Wiley; https://catalogimages.wiley.com/images/db/pdf/9781405162456.excerpt.pdf). Animal: fetal lambs; the chapter says the values of the human fetus in the womb "are not well defined" */
  CAVA: 38, RV: 50, LV: 65, DESC: 55,
  /** the share of the combined output of the two ventricles that goes through the lungs, per cent. measured: about 13 before 20 weeks and about 25 after 32 weeks in human fetuses, by ultrasound; 7-9 at term in fetal lambs (same chapter) */
  LUNGS: [8, 25] as [number, number],
  /** how long the loop is said to stand for: a drawing choice (a steady flow has no beginning or end) */
  LOOP_S_DRAWN: 60,
  /** centre lines of the labelled blood, from the meshes: each vessel in the direction its blood flows */
  SVC: [[-11.4, 27.7, 0.4], [-10.1, 22.7, 0], [-9.8, 18.2, -1.1], [-9.9, 13.7, -2], [-9.7, 8.9, -1.7]] as Vec3[],
  IVC: [[-12.1, -30.6, -10], [-11.9, -26.6, -9], [-11.6, -22.5, -7.7], [-9.4, -17.9, -3.5], [-9, -14.2, -3]] as Vec3[],
  TRUNK: [[4.2, 11.1, 7.4], [4.4, 11.7, 4.7], [4.3, 12, 2], [4.3, 12.5, -0.8]] as Vec3[],
  DUCT: [[4.6, 14.5, -2.8], [5.5, 14.7, -6.7], [5.2, 13.8, -10.2], [2.7, 11.9, -13.9]] as Vec3[],
  DESCENDING: [[1.1, 11.2, -17.4], [-0.4, 5.7, -18.9], [-1.3, -0.1, -19.6], [-2.1, -5.8, -20.2], [-2.9, -11.5, -20.7], [-3.5, -17.3, -21], [-4, -23, -21.2], [-4.4, -28.8, -21.3]] as Vec3[],
  ARCH: [[-2.4, 4.3, 1.9], [-2.3, 6.4, 3.2], [-4, 10.1, 2.4], [-4.2, 13.4, 0.8], [-2.7, 16.7, -2.1], [-0.2, 18.1, -6.5], [1.4, 17.6, -11.6], [1.5, 15.1, -15.4]] as Vec3[],
  HEAD: [[[-0.3, 21.9, -4], [-1.8, 25, -2.4], [-5.1, 27.8, -2.1], [-8.1, 30.4, -3.5]], [[1.8, 22.2, -6.1], [3.6, 26.2, -6], [4.5, 29.9, -4.6]], [[2.9, 21.7, -11.1], [5.2, 24.7, -10.3], [7.5, 27.1, -8.7]]] as Vec3[][],
  LUNG: [[[0.2, 10.3, -3.3], [-4.9, 9.3, -5.4], [-10.3, 7.3, -7.7], [-15.4, 1.9, -12.9]], [[4.8, 11, -3.6], [6.4, 9.3, -8.5], [7.8, 4.9, -14], [8.5, -1.4, -18.3]]] as Vec3[][],
  /** the middles of the four chambers' blood (the mean of each mesh's points) */
  RA: [-8.7, -3, 5.2] as Vec3, RVC: [1, 0.4, 15.7] as Vec3, LA: [0.75, -0.4, -6.5] as Vec3, LVC: [9.1, -5.1, 5.65] as Vec3,
};
function streams(): Motion {
  const tone = (s: number): Vec3 => { const u = Math.min(1, Math.max(0, (s - 35) / 50)); return [0.2 + 0.78 * u, 0.26 - 0.14 * u, 0.9 - 0.82 * u]; };
  const RICH = 'Richer blood (toward the left heart)', POOR = 'Poorer blood (toward the right heart)', ball = 0.8;
  /** dots riding on the surface of a vessel's blood (scattered just outside it, since inside they could not be seen) */
  const on = (name: string, pts: Vec3[], r: number, sats: number[], laps = 2): Track => ({ kind: 'flow', name, paths: [pts], count: Math.round(pts.length * 9 * (r / 2.5)), radius: ball, spread: r + ball * 0.5, laps, colors: sats.map(tone) });
  /** dots from the middle of one chamber to the middle of the next: seen only in the gap between them, where the unlabelled wall or valve lies */
  const gap = (name: string, a: Vec3, b: Vec3, sats: number[]): Track => ({ kind: 'flow', name, paths: [[a, b]], count: 26, radius: ball, spread: 2.2, laps: 2, colors: sats.map(tone) });
  return {
    kind: 'schematic', seconds: FLOW.LOOP_S_DRAWN, shown: 30, loop: true, span: 'A minute of steady flow', uneven: true,
    units: { per: H.U, origin: [0, 1.2, 0] },
    note: 'The shapes are real (an average of magnetic resonance images of human fetuses); the movement is drawn. No flow was measured in these images: the dots follow the textbook route of the blood before birth, along centre lines worked out from the meshes, and are coloured by saturations measured in fetal lambs (Rudolph 2009). The dots ride on the surface of the labelled blood, where they can be seen, and cross between chambers in straight lines; the beat of the heart is not drawn.',
    scale: 'The dots show the route and how rich the blood is, not how fast it goes: nothing here is timed.',
    phases: [
      { at: 0, name: 'Two streams enter the right atrium', look: ['Inferior vena cava', 'Superior vena cava', 'Right atrium'],
        text: `The inferior vena cava brings a mixture: rich blood from the placenta, which has come past the liver by the ductus venosus, with poor blood from the legs. The superior vena cava brings poor blood from the head (about ${FLOW.CAVA}% saturated, in fetal lambs). The two streams cross in the right atrium and mix only in part.` },
      { at: 0.2, name: 'The richer stream crosses to the left atrium', look: ['Right atrium', 'Left atrium', 'Left ventricle'],
        text: 'The richer part of the stream from the inferior vena cava (the blood that came by the ductus venosus) is aimed at the foramen ovale, a flap-covered hole in the wall between the atria, and so reaches the left atrium without passing the lungs; the rest of the caval blood, the larger part, goes on to the right ventricle. The hole itself is not in these data: what was labelled is blood, and it lies in the gap you see between the two atria.' },
      { at: 0.4, name: 'Left ventricle: the best blood to the heart and brain', look: ['Left ventricle', 'Ascending aorta and aortic arch', 'Arteries to the head and arms'],
        text: `The left ventricle pumps this blood (about ${FLOW.LV}% saturated, a fetal-lamb value) into the ascending aorta. Its first branches are the coronary arteries and the three arteries of the arch to the head and arms, so the heart muscle and the brain get the richest blood the fetus has.` },
      { at: 0.6, name: 'Right ventricle: past the lungs by the ductus arteriosus', look: ['Right ventricle', 'Pulmonary trunk', 'Ductus arteriosus (arterial duct)', 'Right and left pulmonary arteries'],
        text: `The poorer blood (about ${FLOW.RV}% in lambs) goes from the right atrium to the right ventricle and out by the pulmonary trunk. The fluid-filled lungs resist flow, so only about 13 to ${FLOW.LUNGS[1]}% of the heart's output in the human fetus (by ultrasound; ${FLOW.LUNGS[0]}% in fetal lambs at term) takes the small pulmonary arteries; the rest runs through the wide ductus arteriosus into the aorta.` },
      { at: 0.8, name: 'Descending aorta: to the body and the placenta', look: ['Descending aorta', 'Ductus arteriosus (arterial duct)'], from: [0.9, 0.1, -0.5],
        text: `The duct joins the aorta beyond the branches to the head, so the lower body gets a poorer mixture (about ${FLOW.DESC}% in lambs). Much of it goes on by the umbilical arteries to the placenta to be loaded with oxygen again. Before birth the two ventricles pump side by side into the same aorta; after birth, with the duct and the foramen closed, they pump one after the other.` },
    ],
    tracks: [
      on(POOR, FLOW.SVC, 2.6, [FLOW.CAVA]), gap(POOR, FLOW.RA, FLOW.RVC, [FLOW.CAVA, FLOW.RV]), on(POOR, FLOW.TRUNK, 3.7, [FLOW.RV], 3), on(POOR, FLOW.DUCT, 2.4, [FLOW.RV, FLOW.DESC], 3),
      on(POOR, FLOW.DESCENDING, 3.3, [FLOW.DESC], 1), on(POOR, FLOW.LUNG[0], 2.4, [FLOW.RV], 1), on(POOR, FLOW.LUNG[1], 2.6, [FLOW.RV], 1),
      on(RICH, FLOW.IVC, 2.2, [60, 67]), gap(RICH, FLOW.RA, FLOW.LA, [67, FLOW.LV]), gap(RICH, FLOW.LA, FLOW.LVC, [FLOW.LV]), on(RICH, FLOW.ARCH, 3, [FLOW.LV, FLOW.LV, 60], 1),
      ...FLOW.HEAD.map((p) => on(RICH, p, 1.8, [FLOW.LV], 3)),
    ],
  };
}

export const scene: MicroScene = {
  key: 'fetalheart', title: 'Fetal heart and great vessels (real)', view: [0.7, 0.15, 1], study: ['circulatory', 'reproductive'], build: fetalheart, motion: streams(),
  names: ["Right atrium", "Right ventricle", "Left atrium", "Left ventricle", "Pulmonary trunk", "Ductus arteriosus (arterial duct)", "Ascending aorta and aortic arch", "Arteries to the head and arms", "Descending aorta", "Right and left pulmonary arteries", "Pulmonary veins", "Superior vena cava", "Inferior vena cava", "Left brachiocephalic vein (innominate vein)", "Azygos vein (its arch)", "Trachea"],
  of: () => false,
  blurb: 'An average of 28 or 29 real human hearts before birth, from MRI in the womb: the blood in its four chambers and great vessels, with the ductus arteriosus joining the pulmonary trunk to the aorta.',
};
