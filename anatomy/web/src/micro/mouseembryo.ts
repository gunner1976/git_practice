import * as THREE from 'three';
import { type MicroPart, type MicroScene } from './kit.ts';

/**
 * The three germ layers and what they first become, in real embryos: three MOUSE embryos of the eMouseAtlas
 * (University of Edinburgh; CC BY 4.0), at 7, 8.5 and 9 days. No human embryo of these ages, with its tissues marked, is available under a licence that allows it to be reworked in
 * three dimensions. Each tissue is the surface of the region that the atlas's anatomists painted in the stack of
 * sections (pipeline/scans/embryo/build_germlayers.py). In micrometres, then enlarged by one factor.
 */
const M = {
  /** metres of the scene per micrometre: 400 times life size */
  U: 0.0004,
  /** the 7-day embryo (an "egg cylinder"): its length without the cone on top, its width, and the height of the part that becomes the embryo. measured: 696, 267 and 335 um (our measurement of the eMouseAtlas model EMA10, Theiler stage 10, E7.0; https://doi.org/10.7488/ds/2141) */
  CUP: [696, 267, 335] as number[],
  /** thickness of the three layers at 7 days: ectoderm, mesoderm, endoderm. measured: about 31, 15 and 8 um (our measurement of the same model: twice the volume over the area of each painted layer gives 30.7, 14.5 and 8.0, and the distance across the sheet in voxels gives 32.3, 16.7 and 8.8; the mesoderm figure is the middle of its two estimates) */
  LAYERS: [31, 15, 8] as number[],
  /** the primitive streak at 7 days: its length. measured: 308 um (our measurement of the same model) */
  STREAK: 308,
  /** greatest length of the 8.5-day and the 9-day embryo. measured: 1.74 and 2.08 mm (our measurement of the eMouseAtlas models EMA24, Theiler stage 13, E8.5, and EMA27, Theiler stage 14, E9.0; https://doi.org/10.7488/ds/2149 ; https://doi.org/10.7488/ds/2182) */
  LONG: [1.74, 2.08] as number[],
  /** pairs of somites at 8.5 and at 9 days. measured: about 12, and 17 (give or take one), counted after splitting the painted somite region into blocks by computer (the atlas paints the somites as one region, not block by block) and halving the number of blocks (our measurement of the same two models) */
  SOMITES: [12, 17] as number[],
  /** one somite across at 8.5 and at 9 days (the ball of the same volume). measured: 96 and 111 um (our measurement of the same two models) */
  SOMITE: [96, 111] as number[],
  /** the neural tube at 9 days, top to bottom and side to side, and the notochord across. measured: 170 by 109 um, and about 17 um (our measurement of the model EMA27, median of 30 cross-sections at the level of the somites) */
  TUBE: [170, 109, 17] as number[],
};

function mouseembryo(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of real germ layers needs its file of real data');
  const { U } = M, lift = 1.2;
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  const join = (names: string[]) => {
    const l = names.map((n) => scan.get(n)!.toNonIndexed()), n = l.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3); let o = 0;
    for (const g of l) { pos.set(g.attributes.position.array as Float32Array, o); o += g.attributes.position.count * 3; }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return fin(out);
  };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 0.6) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  const G = (names: string[], dx: number, dy: number, dz?: number) => { const geometry = join(names); return { geometry, label: far(geometry, dx, dy, dz) }; };
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-me-ecto', name: 'Ectoderm (epiblast)', kind: `day 7 · ${um(M.LAYERS[0])} thick`, cls: 'organ', color: [0.2, 0.36, 0.62], ...G(['e7_ectoderm'], -1, -0.3),
      clue: 'The thickest of the three layers at the start, and the parent of the other two. What stays in it becomes the outer layer of the skin and, by folding in, the whole nervous system.',
      description: `The epiblast: the layer all three germ layers come from. Cells that stay in it are ectoderm, which gives the epidermis with its hair, nails and glands, the lens and cornea, the enamel of the teeth, the linings of the mouth and anus, and, through the neural plate, the nervous system. Here it is about ${um(M.LAYERS[0])} thick, the thickest of the three. In a mouse it lines the inside of a cup; in a human embryo of this stage (the third week) it is the top of a flat disc. ("Ecto": the outside, and what makes us attractive and aware.)` },
    { id: 'micro-me-meso', name: 'Mesoderm', kind: `day 7 · ${um(M.LAYERS[1])} thick`, cls: 'organ', color: [0.62, 0.2, 0.2], ...G(['e7_mesoderm'], 1, -0.2),
      clue: 'The middle layer, formed by cells that dived in between the other two. From it come muscle, bone, blood and the heart, the kidneys and the gonads.',
      description: `The middle germ layer, made by cells that left the epiblast through the primitive streak and spread out between the other two layers, as wings on each side: at this age it has not yet reached all the way round to the front. About ${um(M.LAYERS[1])} thick here. It will form the somites (vertebrae, ribs, skeletal muscle, dermis), the intermediate mesoderm (kidneys and gonads), and the lateral plate (heart, blood vessels and blood, the walls of the gut, the bones of the limbs). ("Meso": the means of getting around.)` },
    { id: 'micro-me-endo', name: 'Endoderm', kind: `day 7 · ${um(M.LAYERS[2])} thick`, cls: 'organ', color: [0.64, 0.52, 0.1], ...G(['e7_endoderm'], -0.4, -1),
      clue: 'The thinnest of the three layers at the start. From it come the linings of the gut and the airways, and the organs that bud from the gut: liver, pancreas, thyroid, bladder.',
      description: `The inner germ layer of the body, though in the cup-shaped mouse embryo it lies on the outside at this age (the cup turns inside out, in effect, when the embryo folds). It is a single thin sheet, about ${um(M.LAYERS[2])} thick. It gives the epithelial lining of the digestive tract and of the airways and lungs, and the organs that bud from the gut tube: liver, pancreas, thyroid, parathyroids, thymus, and the lining of the bladder. ("Endo": the endernal organs.)` },
    { id: 'micro-me-streak', name: 'Primitive streak', kind: `${um(M.STREAK)} long at day 7`, cls: 'organ', color: [0.46, 0.24, 0.62], ...G(['e7_streak', 'e85_primitive_streak', 'primitive_streak'], 1, -0.3),
      clue: 'A strip in the midline at the tail end where cells of the first layer dive inward and spread out beneath: the movement that turns one layer into three.',
      description: `Gastrulation. Cells of the epiblast move to a strip in the midline at the future tail end, the primitive streak, and pass inward through it. The first to go become endoderm; the next spread between the two layers and become mesoderm; those that stay behind are ectoderm. So all three layers come from the epiblast, which came from the inner cell mass. The streak marks the tail end and the midline: with it the embryo has head and tail, left and right. Here it is ${um(M.STREAK)} long at day 7, and it is still at work at the tail end of the two older embryos, adding to the body from behind. The atlas's anatomists marked as streak the region where they could not tell epiblast from mesoderm (at 7 days) or notochord from neural tube (in the two older embryos).` },
    { id: 'micro-me-extra', name: 'Extra-embryonic tissues', kind: 'future placenta and membranes', cls: 'organ', color: [0.46, 0.42, 0.4], ...G(['e7_extraembryonic', 'e7_ectoplacental_cone'], -0.3, 1),
      clue: 'The upper half of the seven-day cylinder and the cap on top of it: not part of the body at all, but the makings of the placenta and of the sacs round the embryo.',
      description: 'Everything above the embryo proper at day 7: tissues that come from the trophoblast (the cone and the extra-embryonic ectoderm), from the early endoderm (the visceral endoderm) and from mesoderm that left the epiblast through the streak, and will make the placenta (the cone on top grows into the wall of the uterus), the yolk sac, the amnion and the chorion. Only the lower part of the cylinder becomes the mouse. In people the same division holds: the trophoblast makes the chorion and the fetal part of the placenta, and the inner cell mass makes the embryo and also the amnion, the yolk sac and the extra-embryonic mesoderm. The cone is cut off at the edge of the block of tissue that was imaged.' },

    { id: 'micro-me-tube', name: 'Neural tube', kind: `ectoderm · ${M.TUBE[0]} by ${um(M.TUBE[1])}`, cls: 'organ', color: [0.16, 0.42, 0.66], ...G(['e85_neural_tube', 'neural_tube'], 0.2, 1),
      clue: 'A strip of the outer layer that has folded into a groove and closed into a hollow tube along the back: the beginning of the brain and spinal cord.',
      description: `Neurulation. Signals from the notochord thicken the ectoderm above it into the neural plate; its edges rise as folds, meet and fuse into the neural tube. The tube becomes the brain and spinal cord (the central nervous system); its hollow becomes the ventricles and the central canal. In these two embryos the wide front end is the future brain, with the bulge of the optic vesicle (the future retina), and the tail end is still open as two folds: closure runs like a zip. At the level of the somites the tube is ${M.TUBE[0]} µm high and ${M.TUBE[1]} µm wide at 9 days. If the tube fails to close: spina bifida below, anencephaly above; folic acid before and early in pregnancy lowers the risk.` },
    { id: 'micro-me-crest', name: 'Neural crest', kind: 'ectoderm · at day 9, in the head', cls: 'organ', color: [0.1, 0.52, 0.6], ...G(['neural_crest'], 1, 0.5),
      clue: 'Cells that break away from the lips of the closing tube and wander through the embryo. They become the peripheral nervous system, the pigment cells, the adrenal medulla and more.',
      description: 'Cells from the crests of the neural folds that leave as the tube closes and migrate widely. They form the peripheral nervous system (sensory and autonomic ganglia, Schwann cells), the adrenal medulla, the pigment cells of the skin (melanocytes), and much of the bone and cartilage of the face. The atlas marks two clumps of them beside the hindbrain of the 9-day embryo: the beginnings of the ganglia of cranial nerves V and of VII and VIII. The streams of crest cells in the trunk are not marked.' },
    { id: 'micro-me-noto', name: 'Notochord', kind: `mesoderm · ${um(M.TUBE[2])} across`, cls: 'organ', color: [0.55, 0.1, 0.38], ...G(['e85_notochord', 'notochord'], -0.6, -1),
      clue: 'A thin rod in the midline, right under the future spinal cord. It tells the layer above it to become nervous tissue; in the adult it survives only as the soft core of the spinal discs.',
      description: `A rod of mesoderm along the midline: the mark of a chordate. It induces the ectoderm above it to form the neural plate, and then tells the underside of the neural tube to make motor neurons (induction: one tissue directing the fate of its neighbour; the signal is Sonic hedgehog). Here it is only about ${um(M.TUBE[2])} across and lies right against the underside of the neural tube. In the adult it remains only as the nucleus pulposus of the intervertebral discs.` },
    { id: 'micro-me-somite', name: 'Somites', kind: `mesoderm · ${M.SOMITES[0]} pairs, then ${M.SOMITES[1]}`, cls: 'organ', color: [0.64, 0.26, 0.2], ...G(['e85_somites', 'somites'], 0.3, -1),
      clue: 'Paired blocks in a row beside the future spinal cord, added one pair after another from head to tail. Each becomes a vertebra and rib, the muscle beside them, and the dermis of the skin over them.',
      description: `Paired blocks of paraxial mesoderm beside the neural tube, forming in order from head to tail, a pair every two hours or so in a mouse (every five hours or so in a human embryo): count them, about ${M.SOMITES[0]} pairs at 8.5 days and ${M.SOMITES[1]} half a day later. Each is about ${um(M.SOMITE[0])} across at 8.5 days and ${um(M.SOMITE[1])} at 9 days (the ball of the same volume). Each divides into a part that becomes vertebra and rib (sclerotome), a part that becomes skeletal muscle (myotome) and a part that becomes the dermis (dermatome): the origin of the body's segments and of the strip of skin each spinal nerve serves.` },
    { id: 'micro-me-psm', name: 'Presomitic mesoderm', kind: 'mesoderm · not yet cut into blocks', cls: 'organ', color: [0.6, 0.36, 0.42], ...G(['e85_presomitic_mesoderm', 'presomitic_mesoderm'], 0.5, 1),
      clue: 'An unsegmented band at the tail end, fed with new cells from behind; blocks are pinched off its front end one pair at a time, in step with a molecular clock.',
      description: 'The band of paraxial mesoderm at the tail end that has not yet been divided. New cells enter it from the primitive streak at the tail end, and somites bud off its front end one pair at a time. The rhythm comes from genes that switch on and off in a cycle in these cells (the segmentation clock); where the clock meets a moving front of signals, a boundary forms.' },
    { id: 'micro-me-heart', name: 'Heart tube', kind: 'mesoderm · the first organ to work', cls: 'organ', color: [0.5, 0.08, 0.12], ...G(['e85_heart', 'heart'], -1, 0.1),
      clue: 'The first organ to work: a single tube under the head that has begun to beat and is folding into a loop, before it has any chambers or valves.',
      description: 'The heart begins as a single tube of mesoderm under the head, already beating at these ages (in a human embryo from about day 22): the first organ to function, because the embryo is by now too large to be fed by diffusion. Blood enters at the tail end of the tube (the future atria) and leaves at the head end. The tube loops to the right and is later divided by septa into four chambers. Shown is the outside of the tube with the blood in it; the atlas paints its regions (venous end, common atrium, primitive ventricle, outflow), which are joined here.' },
    { id: 'micro-me-gut', name: 'Gut tube', kind: 'endoderm', cls: 'organ', color: [0.62, 0.48, 0.1], ...G(['e85_gut', 'gut'], -0.3, -1),
      clue: 'The innermost layer rolled into a tube that runs the length of the body: its lining will be that of the pharynx, stomach and intestines, and the liver, pancreas and lungs bud from it.',
      description: 'As the embryo folds, the sheet of endoderm is rolled into a tube inside the body: foregut at the head end (pharynx, oesophagus, stomach, and the buds of the lungs, liver and pancreas), midgut in the middle, at first wide open to the yolk sac, and hindgut at the tail. Only the lining comes from endoderm; the muscle and connective tissue of the gut wall are mesoderm, and its nerves come from the neural crest. At 8.5 days the gut is still an open sheet over much of its length; half a day later more of it has closed.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size, the same for all three. From the left: a mouse embryo at 7 days, cut open down its length (${M.CUP[0]} µm long without its cap); at 8.5 days (${M.LONG[0]} mm); and at 9 days (${M.LONG[1]} mm). Colours: blues for ectoderm and what comes of it (neural tube, neural crest), reds for mesoderm and what comes of it (notochord, somites, presomitic mesoderm, heart), yellows for endoderm and the gut. The streak is violet and the extra-embryonic tissues grey.`,
    'Real, but mouse: these are three embryos of the eMouseAtlas, cut into serial sections, rebuilt in three dimensions, and painted tissue by tissue by anatomists; each part shown is the surface of a painted region. Human embryos this young have been rebuilt in three dimensions too (the 3D Atlas of Human Embryology, Carnegie stages 7 to 23), but not under a licence that lets their tissues be reworked for this scene. In human terms they correspond roughly to the third week (gastrulation) and the fourth (neural tube, first somites, beating heart).',
    'Where the mouse differs: at 7 days a mouse embryo is a cup, with the ectoderm inside and the endoderm outside; a human embryo of that stage is a flat disc of the same layers, ectoderm on top (as drawn in the scene "Germ layers and the neural tube"). At 8.5 days the mouse embryo is bent backward in a U and then turns; the human embryo does not go through this. The layers, the streak, and what each layer becomes are the same.',
    'Limits of the data: the boundaries are where the anatomists drew them, and some are stated to be arbitrary (the edge of the streak; a flat plane where the embryo proper ends). Fine ribbing on the two older embryos comes from the stacking of the sections. The notochord and the gut sheet at 8.5 days are only a few picture elements thick, so their surfaces are approximate.',
    'Not shown, though in the data: the skin and the loose tissue filling the head and body (they would hide everything), the blood vessels, and the membranes round the two older embryos.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'mouseembryo', title: 'Germ layers in real embryos (mouse)', view: [0.15, 0.1, 1], study: ['reproductive', 'nervous'], build: mouseembryo,
  names: ["Ectoderm (epiblast)", "Mesoderm", "Endoderm", "Primitive streak", "Extra-embryonic tissues", "Neural tube", "Neural crest", "Notochord", "Somites", "Presomitic mesoderm", "Heart tube", "Gut tube"],
  of: () => false,
  blurb: 'Three real mouse embryos, painted tissue by tissue: the three germ layers and the streak at 7 days, then the neural tube, notochord, somites, heart and gut that they become.',
};
