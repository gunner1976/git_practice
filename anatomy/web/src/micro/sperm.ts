import * as THREE from 'three';
import { blob, merge, V, tube, stick, run, sample, type MicroPart, type MicroScene, type Motion, type Vec3 } from './kit.ts';

/**
 * A sperm cell. In micrometres, then enlarged by one factor. "reference": the usual value of histology texts and of
 * the WHO laboratory manual for semen (see the README for which were checked against a source).
 */
const Z = {
  /** metres of the scene per micrometre: 10,000 times life size */
  U: 1e-2,
  /** head: length, width, thickness. measured: head flattened, about 5 um long and 3 um wide; normal heads 4.0-4.5 um long, mean width 2.98 um; thickness 1.5 um (UNSW Embryology BGDA Practical; Asian J Androl sperm morphology review (PMC3739393); thickness from a Taylor and Francis book chapter abstract (search snippet); https://embryology.med.unsw.edu.au/embryology/index.php/BGDA_Practical_-_Male_Reproductive_Tract_Histology). Thickness 1.5 um was seen only in a search snippet (4.5 x 2.5 x 1.5 um, https://www.taylorfrancis.com/books/9780429257094/chapters/10.4324/9781482274103-20) and not corroborated elsewhere */
  HEAD: [5, 3, 1.5] as [number, number, number],
  /** share of the head under the acrosome. measured: acrosome comprising about 40-70% of the sperm head (Asian J Androl sperm morphology review (PMC3739393), quoting Menkveld 1990 strict criteria; https://pmc.ncbi.nlm.nih.gov/articles/PMC3739393) */
  ACROSOME: 0.6,
  /** midpiece: length and width. measured: middle piece about the same length as the head (head about 4.6 um), diameter about 0.8 um; middle piece about 5 um long (Williams 1950, Cytology of the human spermatozoon, Fertil Steril 1:199 (UNSW Embryology reprint); UNSW BGDA Practical; https://embryology.med.unsw.edu.au/embryology/index.php/Paper_-_Cytology_of_the_human_spermatozoon) */
  MID: [4.5, 0.8] as [number, number],
  /** turns of the mitochondrial sheath. measured: an estimated 10-12 gyres in humans (Gu, Zhao, Wang and Sun 2019, Reprod Biol Endocrinol 17:66 (PMC6696699); https://pmc.ncbi.nlm.nih.gov/articles/PMC6696699) */
  GYRES: 12,
  /** the rest of the tail: length, and width where it starts and ends. measured: principal piece about 45 um long plus end piece 5 um; tail about 45 um (UNSW Embryology BGDA Practical, Male Reproductive Tract Histology; Asian J Androl sperm morphology review (PMC3739393); https://embryology.med.unsw.edu.au/embryology/index.php/BGDA_Practical_-_Male_Reproductive_Tract_Histology) */
  TAIL: [48, 0.5, 0.2] as [number, number, number],
};

function sperm() {
  const { U } = Z, [hl, hw, ht] = Z.HEAD;
  const nucleus = blob(hl / 2 - 0.2, hw / 2 - 0.15, ht / 2 - 0.1, hl / 2 + 0.1, 0, 0, 24);
  const cap = Math.acos(1 - 2 * Z.ACROSOME);
  const acro = new THREE.SphereGeometry(1, 28, 16, Math.PI, Math.PI * 1.5, 0, cap).rotateZ(Math.PI / 2).scale(hl / 2, hw / 2, ht / 2).translate(hl / 2, 0, 0);
  const x0 = hl + 0.45, x1 = x0 + Z.MID[0];
  const cent = [stick(V(hl + 0.05, -0.18, 0), V(hl + 0.05, 0.18, 0), 0.1, 8, true), stick(V(hl + 0.2, 0, 0), V(hl + 0.5, 0, 0), 0.1, 8, true)];
  const helix: THREE.Vector3[] = [];
  for (let k = 0; k <= Z.GYRES * 12; k++) { const a = (k / 12) * 2 * Math.PI; helix.push(V(x0 + (k / (Z.GYRES * 12)) * Z.MID[0], Math.cos(a) * (Z.MID[1] / 2 - 0.15), Math.sin(a) * (Z.MID[1] / 2 - 0.15))); }
  const mito = tube(helix, 0.15, 6, 1);
  // the tail: a travelling wave that grows towards the tip
  const pts: THREE.Vector3[] = [], n = 60, reach = 42;
  for (let k = 0; k <= n; k++) { const t = k / n; pts.push(V(x1 + t * reach, 2.6 * t * Math.sin(t * Math.PI * 3), 0)); }
  const tail: THREE.BufferGeometry[] = [stick(V(hl + 0.45, 0, 0), V(x1, 0, 0), 0.2, 8)];
  for (let k = 0; k < 6; k++) { const seg = pts.slice(k * 10, k * 10 + 11), t = k / 5; tail.push(tube(seg, (Z.TAIL[1] + (Z.TAIL[2] - Z.TAIL[1]) * t) / 2, 8, 2)); }
  const whole = x1 + run(pts), cx = (x1 + reach) / 2;
  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(-cx, 0, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3((v.x - cx) * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-sp-acrosome', name: 'Acrosome', kind: `cap over ${Math.round(Z.ACROSOME * 100)}% of the head`, cls: 'organ', color: [0.3, 0.55, 0.7], geometry: fin(acro), open: true, label: at(V(0.5, -hw * 0.3, ht * 0.3)),
      clue: 'A cap made by the Golgi over the front of the head: a bag of enzymes that digest a way through the coat of the egg.',
      description: 'A cap over the front of the nucleus, made by the Golgi apparatus: in effect a large lysosome. When the sperm meets the zona pellucida of the egg it releases its enzymes (the acrosome reaction), which digest a path through. The first sperm to fuse with the egg sets off the cortical reaction, which hardens the zona and blocks any others. A quarter of it is cut away here.' },
    { id: 'micro-sp-nucleus', name: 'Nucleus', kind: `head ${um(hl)} × ${um(hw)} × ${um(ht)}`, cls: 'vein', color: [0.35, 0.2, 0.55], geometry: fin(nucleus), label: at(V(hl * 0.82, 0, ht / 2 - 0.15)),
      clue: 'It fills the head: 23 chromosomes packed about as tightly as DNA can be, with either an X or a Y that decides the sex of the child.',
      description: 'A haploid nucleus: 23 chromosomes, including one X or one Y, so the sperm decides the sex of the child. The DNA is packed on protamines in place of histones, far tighter than in other cells, and is not transcribed. The head is almost all nucleus: the cytoplasm was shed.' },
    { id: 'micro-sp-centriole', name: 'Centrioles (neck)', kind: 'base of the tail', cls: 'nerve', color: [0.85, 0.75, 0.3], geometry: fin(merge(cent)), label: at(V(hl + 0.3, 0.1, 0.1)),
      clue: 'A pair of small cylinders between head and tail. The tail grew from one of them, and the fertilized egg uses the sperm\'s for its first division.',
      description: 'Two centrioles in the short neck. The microtubules of the tail grew from one of them (it is the basal body of the flagellum); at fertilization the sperm brings the centriole that organizes the first spindle of the embryo.' },
    { id: 'micro-sp-mito', name: 'Mitochondria (midpiece)', kind: `${um(Z.MID[0])} long, ${Z.GYRES} turns`, cls: 'muscle', color: [0.7, 0.3, 0.15], geometry: fin(mito), label: at(V(x0 + Z.MID[0] / 2, Z.MID[1] / 2, 0.1)),
      clue: 'Wound in a tight spiral round the first part of the tail: they supply the ATP that drives it. None of them are passed on to the child.',
      description: 'Mitochondria wound end to end in a spiral round the start of the tail. They make ATP for the dynein motors of the flagellum. They are destroyed after fertilization: mitochondrial DNA is inherited from the mother only.' },
    { id: 'micro-sp-tail', name: 'Tail (flagellum)', kind: `${um(Z.TAIL[0])} beyond the midpiece`, cls: 'ligament', color: [0.6, 0.6, 0.5], geometry: fin(merge(tail)), label: at(pts[34]),
      clue: 'A long whip with nine pairs of microtubules round two single ones, bent by dynein motors: the only flagellum in the human body.',
      description: 'A flagellum. Its core, the axoneme, is nine doublets of microtubules round a central pair ("9 + 2"), the same as in a cilium; dynein arms on each doublet walk along the next, using ATP, and the sliding is turned into bending. The fuel for most of its length comes from glycolysis of the fructose in semen. The axoneme is 0.2 µm across, too fine to draw at this scale.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. Drawn ${whole.toFixed(0)} µm long from tip to tip; the head is ${hl} µm.`,
    'The egg it is made to reach is about 120 µm across: on this scale a ball 1.2 metres wide.',
    'Simplified: the cell membrane, the dense fibres and the sheath of the tail are not drawn separately; the wave of the tail is drawn in one plane.',
  ];
  return { parts, facts };
}

/**
 * The beat of the tail, as motion: the wave that is drawn in the tail is made to travel from the midpiece to the tip.
 * The frequency is a measured one; the shape of the wave is this scene's drawing.
 */
const B = {
  /** beats of the tail in a second. measured: a fundamental frequency of about 20 Hz in human sperm held by the head, in a thin fluid at 37 C, with a second harmonic on top of it (Saggiorato, Alvarez, Jikeli, Kaupp, Gompper and Elgeti 2017, Nat Commun 8:1415; https://doi.org/10.1038/s41467-017-01462-y). Seen in a search-result snippet, page not opened */
  HZ: 20,
  /** beats shown in one cycle of the motion: a choice */
  BEATS_DRAWN: 4,
};
function beat(): Motion {
  const x1 = Z.HEAD[0] + 0.45 + Z.MID[0], reach = 42, amp = 2.6, waves = 1.5, cx = (x1 + reach) / 2, nx = 96, box: [Vec3, Vec3] = [[x1, -4.5, -1.5], [x1 + reach + 0.6, 4.5, 1.5]];
  // a wave that travels is two waves that stand still, a quarter of a wavelength apart and a quarter of a beat out of step: so two lattices
  // of moves, each with its own curve in time. At t = 0 they add up to nothing, and the tail is as it was built
  const still = (shape: (s: number) => number) => { const v: number[] = []; for (let k = 0; k < 4; k++) for (let i = 0; i < nx; i++) { const s = Math.min(1, ((i / (nx - 1)) * (reach + 0.6)) / reach); v.push(0, amp * s * shape(s), 0); } return v; };
  const w = 2 * Math.PI * B.BEATS_DRAWN;
  const tailBox: [Vec3, Vec3] = [[0, -5, -3], [x1 + reach, 5, 3]];
  return {
    kind: 'schematic', seconds: B.BEATS_DRAWN / B.HZ, shown: 16, loop: true, span: `${B.BEATS_DRAWN} beats of the tail`,
    units: { per: Z.U, origin: [-cx * Z.U, 1.2, 0] },
    note: `The wave that this scene draws in the tail (one and a half wavelengths, growing toward the tip, in one plane) is made to travel from the midpiece to the tip at a measured frequency, about ${B.HZ} beats a second for human sperm (Saggiorato and others 2017). The shape and size of the wave are drawn, not measured. The cell is held still: in life the head swings a little from side to side, the whole cell rolls, and it moves forward.`,
    scale: 'Only the rate of beating is from a measurement; the shape of the wave is a drawing.',
    phases: [
      { at: 0, name: 'ATP from the midpiece', look: ['Mitochondria (midpiece)', 'Nucleus'],
        text: 'The mitochondria wound round the midpiece make ATP by oxidative phosphorylation; glycolysis along the tail makes more. The ATP feeds the dynein motors all along the axoneme, the 9 + 2 bundle of microtubules that runs the length of the tail.' },
      { at: 0.25, name: 'A bend forms at the base', frame: tailBox,
        text: 'Dynein arms on one side of the axoneme make neighbouring doublets slide past each other. The doublets are fixed at the base and linked to one another, so the sliding is turned into a bend. Then the other side takes over and the tail bends the other way.' },
      { at: 0.5, name: 'The bend travels to the tip', frame: tailBox,
        text: 'Each bend is passed along the tail from the midpiece to the tip, growing as it goes: a travelling wave. A flagellum beats like a whip in this way; a cilium of the airway instead makes a stiff stroke and a limp recovery, like an oar.' },
      { at: 0.75, name: 'The cell is pushed head first', frame: tailBox,
        text: 'The wave pushes the fluid backward, and the cell goes forward, head first. At this size water is as thick as syrup feels to us: the cell stops the instant the tail stops. The head carries only the nucleus and the acrosome, whose enzymes are needed at the egg.' },
    ],
    tracks: [
      { kind: 'field', box, dims: [nx, 2, 2], values: still((s) => Math.sin(waves * 2 * Math.PI * s)), curve: sample((t) => Math.cos(w * t) - 1, 128) },
      { kind: 'field', box, dims: [nx, 2, 2], values: still((s) => -Math.cos(waves * 2 * Math.PI * s)), curve: sample((t) => Math.sin(w * t), 128) },
      { kind: 'keys', part: 'Mitochondria (midpiece)', glow: 0.6, keys: [{ at: 0, color: [1, 0.85, 0.3], tint: 0 }, { at: 0.04, color: [1, 0.85, 0.3], tint: 0.6 }, { at: 0.22, color: [1, 0.85, 0.3], tint: 0.6 }, { at: 0.3, color: [1, 0.85, 0.3], tint: 0 }] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'sperm', title: 'Sperm cell', view: [0.15, 0.25, 1], study: ['reproductive'], build: sperm, first: 'Nucleus', wide: 4, motion: beat(),
  names: ["Acrosome", "Nucleus", "Centrioles (neck)", "Mitochondria (midpiece)", "Tail (flagellum)"],
  of: () => false,
  blurb: 'One sperm: the acrosome and nucleus of the head, the centrioles of the neck, the spiral of mitochondria and the tail.',
};
