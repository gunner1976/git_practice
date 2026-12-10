import * as THREE from 'three';
import { type MicroPart, type MicroScene } from './kit.ts';

/**
 * The embryo from four to eight weeks, on real data: six surface models of embryos of the Carnegie Collection (Human
 * Developmental Anatomy Center, National Museum of Health and Medicine), published on NIH 3D by K. Browne under CC BY
 * (entries 3DPX-016950 to 3DPX-016955). Each is the outer surface of one preserved embryo, made by outlining it in images (the
 * entries do not say which; most likely its serial sections). pipeline/scans/embryo/build_embryo8.py thins them and sets them in a row; it also sets their size, because
 * the files are not at life size (see CRL). In millimetres, then enlarged by one factor.
 * The coloured patches are ours: circles round points picked by eye on each surface (landmarks-embryo8.json).
 */
const W = {
  /** metres of the scene per millimetre: 20 times life size */
  U: 0.02,
  /** greatest length (crown to rump) of the six embryos, stages 12, 14, 16, 18, 20 and 23. measured: 3.9, 6.7, 10.5, 14.0, 20 and 31 mm: the lengths given for Carnegie embryos no. 8943, 6502, 6517, 4430, 462 and 9226 on the Virtual Human Embryo pages that the six NIH 3D entries link to (https://www.ehd.org/virtual-human-embryo/ ; https://3d.nih.gov/entries/3DPX-016950). The model files are in unlike units, so each was scaled to its specimen's stated length: the sizes shown rest on these six figures, the shapes on the files */
  CRL: [3.9, 6.7, 10.5, 14, 20, 31] as number[],
  /** days after fertilization for each of the six stages. measured: stage 12: 26-30 days (3-5 mm); 14: 31-35 (5-7 mm); 16: 37-42 (8-11 mm); 18: 44-48 (13-17 mm); 20: 51-53 (18-22 mm); 23: 56-60 (27-31 mm) (UNSW Embryology (M. Hill), Carnegie Stages table; https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_Stages) */
  DAYS: [[26, 30], [31, 35], [37, 42], [44, 48], [51, 53], [56, 60]] as number[][],
  /** pairs of somites at stage 12. measured: stage 12: 21-29 somite pairs; stage 13: 30; on average 44 pairs eventually form (UNSW Embryology (M. Hill), Carnegie Stages table and Somitogenesis page; https://embryology.med.unsw.edu.au/embryology/index.php/Somitogenesis) */
  SOMITES: [21, 29] as number[],
  /** the yolk sac at four weeks (not in the data, so not shown). measured: median 3.6 mm (3.0-4.5) by ultrasound 28 days after fertilization in pregnancies dated by IVF (Ouyang et al. 2020, BMC Pregnancy Childbirth; https://pmc.ncbi.nlm.nih.gov/articles/PMC7488996/) */
  YOLK: 3.6,
  /** radius of each coloured patch, as a share of its embryo's length: arches, heart, somites, limbs, eye, ear, tail, cord. A drawing choice: the patches only point; their edges mean nothing */
  PATCH: { arch: 0.075, heart: 0.12, somite: 0.085, limb: 0.07, eye: 0.034, ear: 0.04, tail: 0.055, cord: 0.075 },
  /** points picked by eye on each surface (pipeline/scans/embryo/landmarks-embryo8.json), in the file's millimetres: stage, feature, x, y, z. A drawing choice: where each patch is centred */
  MARK: [
    [0, 'ear', -33.288, -12.173, 0.238], [0, 'arch', -33.84, -12.601, 0.211], [0, 'heart', -34.306, -13.106, 0.332], [0, 'somite', -33.204, -14.0, 0.35], [0, 'tail', -34.688, -14.893, 0.266],
    [1, 'arch', -27.552, -10.736, 0.967], [1, 'heart', -27.188, -11.517, 0.882], [1, 'arm', -26.151, -12.168, 1.175], [1, 'leg', -28.07, -14.252, 0.988], [1, 'somite', -25.736, -13.926, 0.587], [1, 'cord', -29.522, -11.908, 0.291], [1, 'tail', -29.004, -12.949, 0.398],
    [2, 'eye', -18.801, -8.849, 1.452], [2, 'arm', -15.221, -10.84, 2.082], [2, 'leg', -17.864, -14.087, 1.484], [2, 'tail', -19.824, -13.04, 0.247], [2, 'cord', -20.165, -11.573, 0.499], [2, 'heart', -17.011, -10.84, 1.551],
    [3, 'eye', -5.038, -7.691, 2.252], [3, 'ear', -2.983, -7.278, 2.197], [3, 'arm', -4.319, -9.622, 2.521], [3, 'leg', -5.552, -14.174, 1.345], [3, 'cord', -9.354, -11.829, 0.158], [3, 'heart', -4.524, -11.002, 2.099],
    [4, 'eye', 8.952, -3.177, 3.327], [4, 'ear', 12.218, -2.578, 3.898], [4, 'arm', 7.999, -5.572, 3.067], [4, 'leg', 6.502, -14.156, 1.803], [4, 'cord', 4.461, -9.565, 1.704],
    [5, 'eye', 25.369, 4.355, 3.588], [5, 'ear', 29.499, 5.288, 4.851], [5, 'arm', 24.757, 0.933, 2.091], [5, 'leg', 20.933, -13.687, 1.237], [5, 'cord', 23.992, -9.332, 3.85],
  ] as [number, string, number, number, number][],
  /** the top of each head, for the labels of the six embryos (same file) */
  HEAD: [[-34.306, -12.057, 0.078], [-29.107, -10.345, 0.765], [-19.568, -7.173, 1.17], [-5.038, -3.829, 1.975], [9.904, 1.415, 3.876], [27.357, 10.888, 6.067]] as number[][],
};

function embryo8(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the embryo scene needs its file of real data');
  const { U } = W, lift = 1.2, stages = ['cs12', 'cs14', 'cs16', 'cs18', 'cs20', 'cs23'];
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, y * U + lift, z * U);
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  // each surface is divided into the patches round its landmarks and the rest; no vertex is moved
  const rest: THREE.BufferGeometry[] = [], patch: Record<string, THREE.BufferGeometry[]> = {}, where: Record<string, THREE.Vector3> = {};
  const size = (f: string) => W.PATCH[(f === 'arm' || f === 'leg' ? 'limb' : f) as keyof typeof W.PATCH];
  stages.forEach((name, s) => {
    const g = scan.get(name)!, p = g.attributes.position, ix = g.index!, marks = W.MARK.filter((m) => m[0] === s), keep: number[] = [], got = marks.map(() => [] as number[]);
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2), x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3, y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3, z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
      let hit = -1, best = 1;
      marks.forEach((m, k) => { const d = Math.hypot(x - m[2], y - m[3], z - m[4]) / (size(m[1]) * W.CRL[s]); if (d < best) { best = d; hit = k; } });
      (hit < 0 ? keep : got[hit]).push(a, b, c);
    }
    const cut = (list: number[]) => { const o = new THREE.BufferGeometry(); o.setAttribute('position', p.clone()); o.setIndex(list); return fin(o.toNonIndexed()); };
    rest.push(cut(keep));
    marks.forEach((m, k) => { if (!got[k].length) throw new Error(`no surface at the ${m[1]} mark of ${name}`); (patch[m[1]] ??= []).push(cut(got[k])); where[`${m[1]}${s}`] = at(m[2], m[3], m[4] + 0.02 * W.CRL[s]); });
  });
  const join = (l: THREE.BufferGeometry[]) => { const n = l.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3); let o = 0; for (const g of l) { pos.set(g.attributes.position.array as Float32Array, o); o += g.attributes.position.count * 3; } const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.computeVertexNormals(); return out; };
  const mm = (v: number) => `${v} mm`, days = (s: number) => `days ${W.DAYS[s][0]} to ${W.DAYS[s][1]}`, head = (s: number) => at(W.HEAD[s][0], W.HEAD[s][1], W.HEAD[s][2]);
  const skin: [number, number, number] = [0.52, 0.36, 0.33];
  const parts: MicroPart[] = [
    { id: 'micro-e8-s12', name: 'Embryo at 4 weeks (stage 12)', kind: `${mm(W.CRL[0])} · ${days(0)}`, cls: 'organ', color: skin, geometry: rest[0], label: head(0),
      clue: 'The youngest of the row: smaller than a grain of rice, curled in a C, with a heart already beating, a row of segments down its back, and no limbs yet.',
      description: `A real embryo of Carnegie stage 12, ${mm(W.CRL[0])} long: about four weeks after fertilization (${days(0)}), six weeks by the way doctors count, from the last period. In this week the flat embryo folds into a cylinder, closing the gut tube inside, and the neural tube finishes closing (the front end about day 25, the back end about day 27; failure gives anencephaly or spina bifida, and folic acid lowers the risk). On the surface you can see the ridges of the pharyngeal arches, the bulge of the heart, the row of somites and the tail end; no limb buds can be seen on this one yet (the arm buds are only just starting at this stage). The belly side is open: the model stops at cut edges where the embryo was joined to its yolk sac and membranes, which are not in the data.` },
    { id: 'micro-e8-s14', name: 'Embryo at 5 weeks (stage 14)', kind: `${mm(W.CRL[1])} · ${days(1)}`, cls: 'organ', color: skin, geometry: rest[1], label: head(1),
      clue: 'The second of the row: buds for all four limbs have appeared, the heart makes the largest swelling on its front, and it has a distinct tail.',
      description: `A real embryo of Carnegie stage 14, ${mm(W.CRL[1])} long, about five weeks after fertilization (${days(1)}). The arm buds appeared at about day 26 and the leg buds a day or two later; both are now plain. The heart bulge is the biggest thing on the front, the somites show as a row of blocks down the back, and the tail is at its most prominent. The lens of the eye is forming, but on the surface the eye is at most a faint dimple.` },
    { id: 'micro-e8-s16', name: 'Embryo at 6 weeks (stage 16)', kind: `${mm(W.CRL[2])} · ${days(2)}`, cls: 'organ', color: skin, geometry: rest[2], label: head(2),
      clue: 'The third of the row: its limbs end in flat paddles, the eye can now be seen, and the head has begun to outgrow the rest.',
      description: `A real embryo of Carnegie stage 16, ${mm(W.CRL[2])} long, about six weeks after fertilization (${days(2)}). The limb buds have lengthened and end in a hand plate and a foot plate. The eye is visible (its pigment has formed), and the head, driven by the brain, is growing faster than the trunk. The bulge on the front is now heart and liver together: the liver makes the blood cells at this age, after the yolk sac and before the bone marrow.` },
    { id: 'micro-e8-s18', name: 'Embryo at nearly 7 weeks (stage 18)', kind: `${mm(W.CRL[3])} · ${days(3)}`, cls: 'organ', color: skin, geometry: rest[3], label: head(3),
      clue: 'The fourth of the row: ridges for the fingers show in its hand plates, the outer ear has appeared, and the tail has shrunk to a small point.',
      description: `A real embryo of Carnegie stage 18, ${mm(W.CRL[3])} long, nearly seven weeks after fertilization (${days(3)}). Rays for the fingers show in the hand plate while the foot is still a plate (the arm stays a few days ahead of the leg throughout). The external ear is forming from six small swellings round the first pharyngeal groove, and the eyelids are beginning. The heart is by now dividing into its four chambers.` },
    { id: 'micro-e8-s20', name: 'Embryo at 7½ weeks (stage 20)', kind: `${mm(W.CRL[4])} · ${days(4)}`, cls: 'organ', color: skin, geometry: rest[4], label: head(4),
      clue: 'The fifth of the row: the arm is bent at an elbow, the fingers are distinct, and the toes are just beginning.',
      description: `A real embryo of Carnegie stage 20, ${mm(W.CRL[4])} long, about seven and a half weeks after fertilization (${days(4)}). The arms have lengthened and bend at the elbows, the fingers are distinct, and the toes are beginning. The webs between the digits are removed by programmed cell death (apoptosis). The trunk is straightening and the head is nearly half of the whole.` },
    { id: 'micro-e8-s23', name: 'Embryo at 8 weeks (stage 23)', kind: `${mm(W.CRL[5])} · ${days(5)}`, cls: 'organ', color: skin, geometry: rest[5], label: head(5),
      clue: 'The last and largest of the row, at the close of the second month: unmistakably human, with a face, separate fingers and toes, knees and elbows, and no tail.',
      description: `A real embryo of Carnegie stage 23, ${mm(W.CRL[5])} long: eight weeks after fertilization (${days(5)}), the last stage of the embryonic period. Every organ system is now laid down. Weeks three to eight are the time of organogenesis, when the embryo is most easily harmed by drugs, alcohol, infections and radiation (teratogens); thalidomide, taken in these weeks, left the limbs severely shortened or missing. From week nine it is called a fetus, and the rest of pregnancy is growth and maturing: about 50 cm and 3.4 kg at birth.` },

    { id: 'micro-e8-arch', name: 'Pharyngeal arches', kind: 'weeks 4 and 5', cls: 'organ', color: [0.42, 0.28, 0.58], geometry: join(patch.arch), label: where.arch1,
      clue: 'A row of bars on each side of the future neck, like the gill bars of a fish embryo. In humans they become the jaws, the bones of the middle ear, and the muscles of the face and throat.',
      description: 'Bars of tissue on each side of the head end, each with its own nerve, artery and cartilage. They resemble the gill arches of fish but become, in humans, the jaws, the little bones of the middle ear, the hyoid and larynx, and the muscles of chewing, expression and swallowing; the pouches between them give the thymus and parathyroids. A classic example of homologous structures. Marked on the two youngest embryos, where the ridges can be seen.' },
    { id: 'micro-e8-heart', name: 'Heart bulge', kind: 'beating from day 22', cls: 'organ', color: [0.55, 0.12, 0.14], geometry: join(patch.heart), label: where.heart1,
      clue: 'The first organ to work: a tube that begins to beat about three weeks after fertilization and then folds and divides into four chambers. In the early embryo it is the biggest swelling on the front.',
      description: 'The heart begins as a single tube and starts to beat about day 22: the first organ to function, because the embryo is by then too large to be fed by diffusion. It loops and is divided by septa into four chambers by about week eight. From six weeks the bulge is heart and liver together. Marked on the four youngest embryos; later the chest wall has closed over it.' },
    { id: 'micro-e8-somite', name: 'Somites', kind: `${W.SOMITES[0]} to ${W.SOMITES[1]} pairs at four weeks`, cls: 'organ', color: [0.62, 0.46, 0.16], geometry: join(patch.somite), label: where.somite1,
      clue: 'Paired blocks of mesoderm in a row down the back, added one pair after another from head to tail. Each becomes a vertebra and rib, the muscle beside them, and the dermis of the skin over them.',
      description: 'Paired blocks of paraxial mesoderm beside the neural tube, forming in order from head to tail (their number dates an embryo). Each divides into a part that becomes vertebra and rib (sclerotome), a part that becomes skeletal muscle (myotome) and a part that becomes the dermis (dermatome): the origin of the body\'s segments and of the strip of skin each spinal nerve serves. The patches mark part of the row of ridges on the two youngest embryos.' },
    { id: 'micro-e8-arm', name: 'Arm: bud, plate, fingers', kind: 'from day 26', cls: 'organ', color: [0.2, 0.42, 0.6], geometry: join(patch.arm), label: where.arm2,
      clue: 'A swelling high on the side of the trunk that lengthens into a paddle; ridges then appear in the paddle, and the tissue between them dies away to free five digits.',
      description: 'Follow it along the row: a bud at five weeks, a hand plate at six, finger rays at nearly seven, separate fingers by eight. A limb bud is a core of mesoderm in a jacket of ectoderm; the ridge of ectoderm at its tip keeps it growing outward, and a patch of cells at its hind edge (making the signal Sonic hedgehog) tells thumb side from little-finger side. The fingers are separated by programmed cell death (apoptosis) of the webs between them. Marked on the side toward you only.' },
    { id: 'micro-e8-leg', name: 'Leg: bud, plate, toes', kind: 'a few days behind the arm', cls: 'organ', color: [0.15, 0.5, 0.45], geometry: join(patch.leg), label: where.leg2,
      clue: 'A swelling low on the side of the trunk that follows the same steps as the one above it, a few days later: paddle, ridges, then separate toes.',
      description: 'The leg bud appears a day or two after the arm bud and stays a few days behind it: at nearly seven weeks the hand has finger rays while the foot is still a plate; by eight weeks the toes are separate. The limbs also rotate as they grow, the arm outward and the leg inward, which is why the elbow points back and the knee forward. Marked on the side toward you only.' },
    { id: 'micro-e8-eye', name: 'Eye', kind: 'from six weeks', cls: 'organ', color: [0.1, 0.1, 0.2], geometry: join(patch.eye), label: where.eye3,
      clue: 'It begins as an outgrowth of the forebrain that meets the surface and makes the skin there fold in to form the lens: one tissue instructing another.',
      description: 'The eye forms from two tissues: a cup that grows out from the forebrain (the future retina) and the surface ectoderm over it, which the cup induces to fold in as the lens: the classic example of induction. Pigment makes it visible from about week six; the eyelids grow over it at the end of the embryonic period. It starts on the side of the head and moves to the front as the face forms.' },
    { id: 'micro-e8-ear', name: 'Ear', kind: 'a pit at week 4, an ear by week 7', cls: 'organ', color: [0.6, 0.3, 0.45], geometry: join(patch.ear), label: where.ear4,
      clue: 'On the youngest of the row it is a pit sinking in from the surface beside the hindbrain; on the older ones, a flap growing low on the side of the head.',
      description: 'Two different things are marked. On the four-week embryo it is the otic pit: surface ectoderm beside the hindbrain sinking in to become the inner ear (cochlea and semicircular canals). On the three oldest it is the external ear, built from six small swellings on the first and second pharyngeal arches; it begins low on the neck and rises as the jaw grows. The little bones of the middle ear come from the cartilages of those two arches.' },
    { id: 'micro-e8-tail', name: 'Tail', kind: 'gone by eight weeks', cls: 'organ', color: [0.4, 0.5, 0.2], geometry: join(patch.tail), label: where.tail2,
      clue: 'Present in the early embryo and then removed by programmed cell death, leaving only the last small bones of the spine.',
      description: 'The human embryo has a tail from week four, most prominent in week five. It regresses by apoptosis in weeks seven and eight; the coccyx is what remains: a vestigial structure. Marked on the three youngest embryos.' },
    { id: 'micro-e8-cord', name: 'Umbilical cord', kind: 'cut short', cls: 'organ', color: [0.5, 0.18, 0.3], geometry: join(patch.cord), label: where.cord4,
      clue: 'The stalk that joins the embryo\'s belly to the placenta, carrying two arteries out and one vein back.',
      description: `The connecting stalk becomes the umbilical cord, carrying two arteries to the placenta (with blood low in oxygen) and one vein back (with oxygenated blood). In weeks six to ten loops of the gut lie out in the cord, for want of room in the belly, and then return. Each model from five weeks on ends at the cut stump of its cord; the four-week one has an open belly instead. The yolk sac, which hangs from the cord (about ${W.YOLK} mm across at four weeks; it makes the first blood cells, and the primordial germ cells gather in its wall), and the amnion and chorion round the embryo are not in the data.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size, the same for all six, so the growth is real: ${W.CRL.join(', ')} mm from crown to rump, at about 4, 5, 6, nearly 7, 7½ and 8 weeks after fertilization (Carnegie stages 12, 14, 16, 18, 20 and 23). Doctors count from the last period, which adds two weeks.`,
    'Real: each is the surface of one preserved human embryo of the Carnegie Collection, rebuilt by outlining it in images (most likely of its microscope sections; the entry does not say) and published on NIH 3D. They are six different embryos, not one followed through time.',
    'With these caveats: the model files are not at life size, so each was set to the length recorded for the Carnegie embryo that its entry links to (the entry names no specimen, so this match is our inference); the surfaces were cleaned up by their maker to an unknown degree; and preserved, sectioned embryos shrink and distort somewhat.',
    'Ours, not data: the coloured patches. Each is a circle round a point we picked by eye on the real surface, to point at a feature; its edge is not the edge of anything. Features are marked on the side toward you only.',
    'Not in the data, so not shown: anything inside (brain, heart, gut), the yolk sac, and the membranes. The surface of each embryo is all there is.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'embryo8', title: 'Embryo from four to eight weeks', view: [0.15, 0.08, 1], study: ['reproductive'], build: embryo8,
  names: ["Embryo at 4 weeks (stage 12)", "Embryo at 5 weeks (stage 14)", "Embryo at 6 weeks (stage 16)", "Embryo at nearly 7 weeks (stage 18)", "Embryo at 7½ weeks (stage 20)", "Embryo at 8 weeks (stage 23)", "Pharyngeal arches", "Heart bulge", "Somites", "Arm: bud, plate, fingers", "Leg: bud, plate, toes", "Eye", "Ear", "Tail", "Umbilical cord"],
  of: () => false,
  blurb: 'Six real embryos at one scale, from the Carnegie Collection: curled round its beating heart at four weeks, with paddles for limbs at six, and recognizably human at eight.',
};
