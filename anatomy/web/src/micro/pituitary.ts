import * as THREE from 'three';
import { blob, merge, V, tube, loop, plate, box, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The pituitary gland and the base of the hypothalamus, as a slice down the middle. In millimetres, then enlarged
 * by one factor. "reference": the usual value of anatomy texts (see MEASUREMENTS.md for which were checked).
 */
const P = {
  /** metres of the scene per millimetre: 26 times life size */
  U: 0.026,
  /** the gland: front to back, and tall. measured: height 6.45 +/- 1.7 mm (men), 6.46 +/- 1.57 mm (women); depth (front to back) 10.59 +/- 1.71 and 10.49 +/- 1.57 mm; width 9.08 +/- 2.59 and 9.21 +/- 1.86 mm (Ibinaiye et al. 2015, J Clin Imaging Sci, MRI of 100+ normal subjects (PMC4485185); https://pmc.ncbi.nlm.nih.gov/articles/PMC4485185/) */
  GLAND: [11.8, 6.5] as [number, number],
  /** the stalk: length and width. measured: stalk length 5.91 +/- 1.24 mm; diameter at the pituitary insertion 2.32 +/- 0.39 (AP) and 2.16 +/- 0.37 mm (transverse); 3.25-3.35 mm at the optic chiasm (Satogami et al. 2010, AJNR Am J Neuroradiol, 3T MRI (PMC7964128); https://pmc.ncbi.nlm.nih.gov/articles/PMC7964128/) */
  STALK: [5.5, 2] as [number, number],
  /** thickness of the slice drawn */
  SLICE: 1,
  /** how wide the neurons' cell bodies and axons are drawn: far larger than life */
  NEURON_DRAWN: [0.5, 0.07] as [number, number],
};

function pituitary() {
  const { U } = P, h = P.SLICE / 2, zf = h + 0.08;
  const ant = plate(loop([[-7, -1], [-6.5, -4.3], [-3.2, -5.2], [0.1, -4.6], [0.55, -1], [-0.2, 1.1], [-2.6, 1.3], [-5.6, 0.6]], 48), -h, h);
  const post = plate(loop([[1.1, -0.8], [1.2, -3.9], [2.9, -4.7], [4.5, -3.6], [4.8, -1.2], [3.3, 0.5], [1.9, 0.75]], 40), -h, h);
  const stalk = plate(loop([[-0.1, 1.2], [1.2, 0.85], [2.5, 0.75], [2.3, 3.5], [2.1, 6.3], [0.3, 6.3], [0.4, 3.5]], 32), -h * 0.9, h * 0.9);
  const hypo = box(-6.5, 6.3, -h, 8.5, 11.3, h);
  const sella = plate([[-8.6, 0.2], [-8.0, -5], [-4, -6.6], [1, -6.6], [5.2, -5.4], [6.4, -0.4], [7.6, -0.2], [7.2, -7.4], [0, -8.6], [-9.6, -7], [-9.8, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), -h, h);
  const [sr, ar] = P.NEURON_DRAWN;
  // short neurons end on the first capillary bed; long ones run down the stalk to the posterior lobe
  const short: THREE.BufferGeometry[] = [], long: THREE.BufferGeometry[] = [], sAt: THREE.Vector3[] = [], lAt: THREE.Vector3[] = [];
  [[-3.2, 9.6], [-1.6, 10.3], [-0.2, 9.4]].forEach(([x, y], i) => { const c = V(x, y, zf); sAt.push(c); const e = V(0.7 + i * 0.35, 6.55 + (i % 2) * 0.25, zf); short.push(blob(sr, sr, sr * 0.6, c.x, c.y, c.z, 10), tube([c, V((x + e.x) / 2, y - 1.4, zf), e], ar, 5, 4), blob(0.14, 0.14, 0.1, e.x, e.y, e.z, 8)); });
  [[4.6, 10.4], [6.0, 9.6], [7.3, 10.5]].forEach(([x, y], i) => { const c = V(x, y, zf); lAt.push(c); const e = V(2.2 + i * 0.75, -1.4 - i * 0.9, zf); long.push(blob(sr * 1.25, sr * 1.25, sr * 0.7, c.x, c.y, c.z, 10), tube([c, V(3 + i * 0.5, 7.4, zf), V(1.75 + i * 0.12, 5.5, zf), V(1.9 + i * 0.12, 2.5, zf), V(2.0 + i * 0.3, 0.5, zf), e], ar, 5, 6), blob(0.2, 0.2, 0.12, e.x, e.y, e.z, 8)); });
  const web = (pts: [number, number][], r: number) => tube(pts.map(([x, y]) => V(x, y, zf + 0.05)), r, 5, 4);
  const plexus1 = [web([[0.3, 6.2], [0.9, 6.7], [1.5, 6.3], [2.0, 6.8], [2.2, 6.2]], 0.09), web([[0.5, 6.7], [1.1, 6.25], [1.8, 6.75]], 0.08)];
  const portal = [web([[0.6, 6.2], [0.55, 4], [0.2, 1.6], [-0.8, 0.6]], 0.11), web([[1.2, 6.25], [0.95, 4], [0.6, 2], [-0.1, 0.2]], 0.11), web([[1.8, 6.3], [1.35, 4.2], [0.9, 2.4], [0.2, -0.6]], 0.1)];
  const plexus2 = [web([[-0.8, 0.6], [-2.2, 0.1], [-3.8, -0.4], [-5.4, -0.6], [-6.3, -1.6]], 0.08), web([[-0.1, 0.2], [-1.4, -1.2], [-3, -1.8], [-4.6, -2.2], [-6, -3.2]], 0.08), web([[0.2, -0.6], [-0.9, -2.6], [-2.4, -3.4], [-4, -3.8], [-5.4, -4.2]], 0.08), web([[-2.2, 0.1], [-3, -1.8], [-2.4, -3.4]], 0.07), web([[-3.8, -0.4], [-4.6, -2.2], [-4, -3.8]], 0.07), web([[-1.4, -1.2], [-0.9, -2.6]], 0.07)];
  const veins = [web([[-6.3, -1.6], [-7.4, -2.2], [-9.4, -1.8]], 0.14), web([[-6, -3.2], [-7.4, -2.2]], 0.12), web([[3.6, -3.6], [5.2, -3.2], [7.4, -2.6]], 0.13)];
  const arteries = [web([[-4.4, 8.2], [-1.6, 7.2], [0.3, 6.2]], 0.12), web([[8.4, -1.2], [6, -1.6], [4.2, -1.8], [3, -1.2]], 0.12), web([[3, -1.2], [2.2, -1.4], [2.9, -2.3], [3.6, -3.6]], 0.08), web([[3, -1.2], [3.7, -0.6]], 0.07)];

  const mid = 1.4, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0.6, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = h) => new THREE.Vector3((x + 0.6) * U, (y - mid) * U + lift, z * U);
  const mm = (v: number) => `${v} mm`;
  const parts: MicroPart[] = [
    { id: 'micro-pi-ant', name: 'Anterior pituitary', kind: `gland ${mm(P.GLAND[0])} × ${mm(P.GLAND[1])}`, cls: 'organ', color: [0.7, 0.42, 0.35], geometry: fin(ant), label: at(-4.6, -2.8),
      clue: 'The front lobe, a true gland that grew up from the roof of the mouth. It makes six hormones, each released on orders that arrive from the hypothalamus by blood.',
      description: 'The front lobe (adenohypophysis): glandular tissue, formed in the embryo from the roof of the mouth. It makes and releases FSH and LH (to the gonads), ACTH (to the adrenal cortex), TSH (to the thyroid), prolactin (milk production) and growth hormone ("FLAT PEG", with endorphins). The first four act on other endocrine glands (tropic hormones). Each is released or held back by a hormone from the hypothalamus, and by feedback from its target.' },
    { id: 'micro-pi-post', name: 'Posterior pituitary', kind: 'nerve endings, not a gland', cls: 'organ', color: [0.62, 0.5, 0.25], geometry: fin(post), label: at(3.8, -3.2),
      clue: 'The back lobe: not glandular at all but a downgrowth of the brain, made of axon endings. It stores and releases two hormones made in the hypothalamus.',
      description: 'The back lobe (neurohypophysis): an extension of the brain, made of the endings of axons from the hypothalamus, with supporting glia. It makes nothing itself: it stores and releases ADH (vasopressin: the collecting ducts of the kidney keep water) and oxytocin (contraction of the uterus in labour; let-down of milk), both made in cell bodies in the hypothalamus. Oxytocin in labour is a positive feedback loop.' },
    { id: 'micro-pi-stalk', name: 'Infundibulum (stalk)', kind: `${mm(P.STALK[0])} long`, cls: 'organ', color: [0.55, 0.45, 0.4], geometry: fin(stalk), label: at(0.5, 3.6, h * 0.9),
      clue: 'The stalk on which the gland hangs from the brain. Axons run down it to the back lobe, and the portal vessels run down it to the front lobe.',
      description: 'The stalk joining the gland to the hypothalamus. It carries the axons bound for the posterior lobe and the portal veins bound for the anterior lobe.' },
    { id: 'micro-pi-hypo', name: 'Hypothalamus', kind: 'floor of the brain', cls: 'brain', color: [0.6, 0.5, 0.48], geometry: fin(hypo), label: at(-5.2, 10.6),
      clue: 'The part of the brain just above the gland that controls it: the link between the nervous system and the endocrine system.',
      description: 'The region of the brain above the pituitary, forming the floor of the third ventricle. It keeps the body\'s internal state steady (temperature, water, hunger, the daily rhythm) and controls the pituitary: the front lobe through hormones sent down the portal vessels, the back lobe through axons.' },
    { id: 'micro-pi-short', name: 'Releasing-hormone neurons', kind: 'drawn far larger than life', cls: 'organ', color: [0.2, 0.45, 0.8], geometry: fin(merge(short)), label: at(sAt[1].x, sAt[1].y, zf + 0.3),
      clue: 'Small nerve cells of the hypothalamus whose short axons end not on other cells but on capillaries at the top of the stalk, where they secrete the signals that switch the front lobe on or off.',
      description: 'Neurons whose axons end on the first capillary bed, at the top of the stalk, and release hormones into it: GnRH (releases FSH and LH), CRH (ACTH), TRH (TSH), GHRH (growth hormone), and two that inhibit: somatostatin (growth hormone) and dopamine (prolactin). Three are drawn, thousands of times too large.' },
    { id: 'micro-pi-long', name: 'ADH and oxytocin neurons', kind: 'drawn far larger than life', cls: 'organ', color: [0.8, 0.25, 0.2], geometry: fin(merge(long)), label: at(lAt[1].x, lAt[1].y, zf + 0.35),
      clue: 'Large nerve cells of the hypothalamus whose long axons run down the stalk and end on capillaries in the back lobe: the hormone is made in the cell body and released from the ending.',
      description: 'Large neurons of the supraoptic and paraventricular nuclei. They make ADH or oxytocin in the cell body, carry it down the axon, and release it from the ending into the capillaries of the posterior lobe when the neuron fires: neurosecretion. ADH is released when the blood is too concentrated or its volume falls. Three are drawn, thousands of times too large.' },
    { id: 'micro-pi-plexus1', name: 'Primary capillary plexus', kind: 'at the top of the stalk', cls: 'artery', color: [0.8, 0.25, 0.25], geometry: fin(merge(plexus1)), label: at(2.0, 6.8, zf + 0.14),
      clue: 'The first of two beds of fine vessels in a row. Here blood picks up the hypothalamus\'s hormones, before it has gone anywhere else.',
      description: 'A capillary bed in the median eminence, at the top of the stalk. The releasing and inhibiting hormones enter the blood here.' },
    { id: 'micro-pi-portal', name: 'Portal veins', kind: 'capillaries to capillaries', cls: 'vein', color: [0.45, 0.25, 0.65], geometry: fin(merge(portal)), label: at(0.95, 4, zf + 0.16),
      clue: 'Vessels that run down the stalk from one bed of fine vessels to a second, instead of back to the heart: they deliver the hypothalamus\'s hormones undiluted to the front lobe.',
      description: 'The hypophyseal portal veins. A portal system joins two capillary beds in series; here it carries the hypothalamic hormones the short distance to the anterior lobe at full strength, where the general circulation would dilute them to nothing. (The body has two other portal systems: from gut to liver, and in the kidney, where the glomerulus is followed by the capillaries round the tubules.)' },
    { id: 'micro-pi-plexus2', name: 'Secondary capillary plexus', kind: 'in the anterior lobe', cls: 'artery', color: [0.75, 0.3, 0.45], geometry: fin(merge(plexus2)), label: at(-3, -1.8, zf + 0.13),
      clue: 'The second bed of fine vessels, among the cells of the front lobe: the hypothalamus\'s hormones leave the blood here, and the lobe\'s own hormones enter it.',
      description: 'The capillary bed of the anterior lobe. The hypothalamic hormones leave it to act on the gland\'s cells, and the hormones those cells release enter it and go on to the body.' },
    { id: 'micro-pi-artery', name: 'Hypophyseal arteries', kind: 'superior and inferior', cls: 'artery', color: [0.8, 0.12, 0.1], geometry: fin(merge(arteries)), label: at(-1.6, 7.2, zf + 0.17),
      clue: 'Branches of the internal carotid: the upper one feeds the capillaries at the top of the stalk, the lower one feeds the back lobe directly.',
      description: 'Branches of the internal carotid artery. The superior one supplies the primary plexus (so the anterior lobe gets its blood by way of the portal veins); the inferior one supplies the posterior lobe.' },
    { id: 'micro-pi-vein', name: 'Hypophyseal veins', kind: 'hormones out to the body', cls: 'vein', color: [0.28, 0.32, 0.65], geometry: fin(merge(veins)), label: at(-7.4, -2.2, zf + 0.19),
      clue: 'They carry the hormones of both lobes out of the gland to the general circulation.',
      description: 'Veins that drain both lobes into the venous sinuses around the gland, taking the hormones to the body.' },
    { id: 'micro-pi-sella', name: 'Sella turcica', kind: 'of the sphenoid bone', cls: 'bone', color: [0.6, 0.57, 0.48], geometry: fin(sella), label: at(-4, -7.2),
      clue: 'The saddle-shaped hollow in the floor of the skull in which the gland sits.',
      description: 'The "Turkish saddle": the hollow in the sphenoid bone that holds the pituitary. The optic chiasm lies just above and in front, so a tumour of the gland growing upward presses on it and narrows the field of vision on both sides.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size in every direction, except the neurons. A slice ${P.SLICE} mm thick down the middle of a gland ${P.GLAND[0]} mm from front to back; the front of the head is to the left.`,
    'Not to scale: the six neurons are drawn thousands of times too large, and three stand for each kind; the vessels are drawn on the face of the slice.',
    'Two ways the hypothalamus controls the gland: hormones by the portal veins to the anterior lobe; axons to the posterior lobe.',
  ];
  return { parts, facts };
}

/**
 * The two ways the hypothalamus drives the pituitary, as motion: a diagram of the order of events. One time is from a
 * source (the gap between pulses of LH, which follow pulses of GnRH); the rest is a drawing choice. 'schematic'.
 */
const PULSE = {
  /** the time from one pulse of LH to the next, minutes, which follows the pulses of GnRH from the hypothalamus. measured: 94 +/- 4 (SEM) min in the early follicular phase, 71 +/- 4 min late in it, and 103 to 216 min through the luteal phase; blood taken every 10 min for 20 to 24 h in normal women, 51 cycles (Filicori, Santoro, Merriam and Crowley 1986, J Clin Endocrinol Metab 62:1136; abstract read at Europe PMC; https://europepmc.org/article/MED/3084534) */
  LH_MIN: 94,
  /** how fast the milk-ejection reflex of oxytocin acts. quoted: "Within seconds, cells in the milk ducts contract" (OpenStax Anatomy and Physiology 2e, section 17.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/17-3-the-pituitary-gland-and-hypothalamus) */
  MILK_QUOTED: 'within seconds',
  /** how long one round plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 20,
};
function twoLobes(): Motion {
  const z = P.SLICE / 2 + 0.2;
  const portal: Vec3[][] = [
    [[0.7, 6.55, z], [0.6, 6.2, z], [0.55, 4, z], [0.2, 1.6, z], [-0.8, 0.6, z], [-2.2, 0.1, z], [-3.8, -0.4, z]],
    [[1.05, 6.8, z], [1.2, 6.25, z], [0.95, 4, z], [0.6, 2, z], [-0.1, 0.2, z], [-1.4, -1.2, z], [-3, -1.8, z]],
    [[1.4, 6.55, z], [1.8, 6.3, z], [1.35, 4.2, z], [0.9, 2.4, z], [0.2, -0.6, z], [-0.9, -2.6, z], [-2.4, -3.4, z]]];
  const away: Vec3[][] = [[[-3.8, -0.4, z], [-5.4, -0.6, z], [-6.3, -1.6, z], [-7.4, -2.2, z], [-9.4, -1.8, z]], [[-3, -1.8, z], [-4.6, -2.2, z], [-6, -3.2, z], [-7.4, -2.2, z], [-9.4, -1.8, z]]];
  const down: Vec3[][] = [0, 1, 2].map((i) => [[[4.6, 6.0, 7.3][i], [10.4, 9.6, 10.5][i], z], [3 + i * 0.5, 7.4, z], [1.75 + i * 0.12, 5.5, z], [1.9 + i * 0.12, 2.5, z], [2.0 + i * 0.3, 0.5, z], [2.2 + i * 0.75, -1.4 - i * 0.9, z]] as Vec3[]);
  const leave: Vec3[][] = [0, 1, 2].map((i) => [[2.2 + i * 0.75, -1.4 - i * 0.9, z], [2.9, -2.3, z], [3.6, -3.6, z], [5.2, -3.2, z], [7.4, -2.6, z]] as Vec3[]);
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.7, glow = 0.5): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const stalk: [Vec3, Vec3] = [[-7.5, -5.5, -1], [8.8, 11.4, 1]];
  return {
    kind: 'schematic', seconds: PULSE.LH_MIN * 60, shown: PULSE.SHOWN_DRAWN, loop: true, span: 'From one pulse of releasing hormone to the next', uneven: true,
    units: { per: P.U, origin: [0.6 * P.U, 1.2 - 1.4 * P.U, 0] },
    note: 'A diagram of the two routes from the hypothalamus to the pituitary, drawn on this scene\'s parts: by the blood of the portal veins to the anterior lobe, and by nerve fibres to the posterior lobe. The dots are hormone molecules (and, on the long neurons, a marker for the nerve impulse); they are drawn, not tracked, and vastly too large. The time between pulses is that of LH in the blood of normal women (Filicori and others 1986).',
    scale: `GnRH is released in pulses, and LH follows them: about one every ${PULSE.LH_MIN} minutes early in the follicular phase. The journey down the portal veins and the answer of the gland take only a small part of that time; the steps are shown at equal length. The posterior lobe keeps its own time: oxytocin acts ${PULSE.MILK_QUOTED} of suckling.`,
    phases: [
      { at: 0, name: 'Releasing-hormone neurons fire', frame: stalk,
        text: `Small neurons of the hypothalamus make the releasing and inhibiting hormones (GnRH, CRH, TRH, GHRH, somatostatin, dopamine). They fire in bursts, so the hormone comes in pulses: for GnRH about one every ${PULSE.LH_MIN} minutes early in the cycle. Their short axons end not on other cells but on capillaries at the top of the stalk.` },
      { at: 0.12, name: 'Down the portal veins', look: ['Primary capillary plexus', 'Portal veins', 'Secondary capillary plexus'],
        text: 'The hormone enters the primary capillary plexus, runs down the portal veins and reaches a second capillary bed in the anterior lobe. Two capillary beds in series are a portal system: the hormone arrives undiluted, in an amount far too small to act anywhere else in the body.' },
      { at: 0.4, name: 'The anterior pituitary answers', look: ['Anterior pituitary', 'Secondary capillary plexus'],
        text: 'The anterior lobe is a true gland. Its cells carry receptors for the releasing hormones and secrete their own hormones in answer: FSH and LH, ACTH, TSH, prolactin and growth hormone.' },
      { at: 0.52, name: 'Out to the body', look: ['Hypophyseal veins', 'Anterior pituitary'],
        text: 'The pituitary hormones leave by the hypophyseal veins for their targets: gonads, adrenal cortex, thyroid, breast, liver and bone. The hormones those targets make then hold back both the hypothalamus and the pituitary: negative feedback.' },
      { at: 0.7, name: 'The posterior lobe: a nerve impulse', look: ['ADH and oxytocin neurons', 'Posterior pituitary', 'Infundibulum (stalk)'],
        text: 'The posterior lobe makes nothing. ADH (mainly the supraoptic nucleus) and oxytocin (mainly the paraventricular nucleus; each nucleus makes some of both) are made in the cell bodies of large neurons in the hypothalamus, carried down their axons through the stalk and stored in the endings. Release needs an action potential down the same axon.' },
      { at: 0.84, name: 'Released straight into the blood', look: ['Posterior pituitary', 'Hypophyseal veins'],
        text: 'The endings release their hormone into the capillaries of the posterior lobe and it leaves by the veins: no portal vessels and no second hormone. ADH is released when the blood is too concentrated and makes the collecting ducts take back water; oxytocin, released on suckling, ejects milk within seconds (the textbook\'s words), and contracts the uterus in labour.' },
    ],
    tracks: [
      lit('Releasing-hormone neurons', [1, 0.85, 0.3], 0, 0.04, 0.14, 0.2, 0.9, 0.8),
      { kind: 'flow', name: 'Releasing hormone (drawn far too large)', paths: portal, count: 45, radius: 0.085, colors: [[0.4, 1, 0.5]], spread: 0.05, emit: [0.08, 0.2], life: 0.26 },
      lit('Anterior pituitary', [1, 0.7, 0.3], 0.38, 0.44, 0.62, 0.7, 0.35, 0.2),
      { kind: 'flow', name: 'Anterior pituitary hormone (drawn far too large)', paths: away, count: 40, radius: 0.085, colors: [[1, 0.6, 0.15]], spread: 0.05, emit: [0.46, 0.62], life: 0.16 },
      lit('ADH and oxytocin neurons', [1, 0.85, 0.3], 0.68, 0.72, 0.84, 0.9, 0.9, 0.8),
      { kind: 'flow', name: 'Nerve impulse (a marker)', paths: down, count: 6, radius: 0.12, colors: [[1, 0.9, 0.3]], emit: [0.72, 0.74], life: 0.1, brightness: 1.6 },
      { kind: 'flow', name: 'ADH or oxytocin (drawn far too large)', paths: leave, count: 36, radius: 0.085, colors: [[0.45, 0.75, 1]], spread: 0.05, emit: [0.83, 0.93], life: 0.1 },
    ],
  };
}

export const scene: MicroScene = {
  key: 'pituitary', title: 'Pituitary and hypothalamus', view: [0.1, 0.1, 1], study: ['endocrine', 'nervous'], build: pituitary, motion: twoLobes(),
  names: ["Anterior pituitary", "Posterior pituitary", "Infundibulum (stalk)", "Hypothalamus", "Releasing-hormone neurons", "ADH and oxytocin neurons", "Primary capillary plexus", "Portal veins", "Secondary capillary plexus", "Hypophyseal arteries", "Hypophyseal veins", "Sella turcica"],
  of: (o) => /hypophysis|pituitary|hypothalamus/i.test(o.name),
  blurb: 'A slice down the middle of the pituitary: the two lobes, the stalk, the portal vessels that carry the hypothalamus\'s hormones to the front lobe, and the axons that reach the back lobe.',
};
