import * as THREE from 'three';
import { blob, rng, merge, V, box, type MicroPart, type MicroScene, type Motion, type Vec3, type Key } from './kit.ts';

/**
 * The inner membrane of a mitochondrion: the electron transport chain and ATP synthase, from real structures (human, except complex IV: cattle chains fitted into the human supercomplex) in
 * the Protein Data Bank (CC0), all by cryo-electron microscopy or X-ray: the supercomplex of complexes I, III (a pair)
 * and IV (5XTH), complex II (8GS8), ATP synthase (8H9S) and cytochrome c (3ZCF). The surfaces are computed from their
 * atoms by pipeline/molecules/atp.py, which also measures the sizes marked "our measurement" below. The membrane and
 * the protons are drawn. In nanometres, then enlarged by one factor.
 */
const T = {
  /** metres of the scene per nanometre: 6 million times life size */
  U: 0.006,
  /** the membrane, between the head groups of its two layers. measured: 3.6 +/- 0.07 nm head group to head group in the inner membrane (cryo-electron tomography, mouse cells); with its proteins the membrane is 6-8 nm thick by electron microscopy, and protein is 60-70% of its mass (Medina et al. 2026 J Cell Biol, Surface Morphometrics (PMC12755900); Iovine et al. 2021 Trends Biochem Sci (PMC11008732); https://pmc.ncbi.nlm.nih.gov/articles/PMC12755900/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC11008732/) */
  MEMBRANE: 3.6,
  /** complex I: length of its arm in the membrane, and how far its other arm reaches into the matrix from the middle of the membrane. measured: 19.4 nm and 15.7 nm in human complex I (our measurement of the coordinates of PDB 5XTH; https://www.rcsb.org/structure/5XTH); published as 18-22 nm and about 15 nm */
  CI: [19.4, 15.7] as [number, number],
  /** complex II: height. measured: 12.2 nm in human complex II (our measurement of the coordinates of PDB 8GS8; https://www.rcsb.org/structure/8GS8); pig heart 12.5 nm */
  CII: 12.2,
  /** complex III (a pair): height. measured: 16.9 nm in the human pair (our measurement of the coordinates of PDB 5XTH); published as 15.1 nm for the crystal structures */
  CIII: 16.9,
  /** complex IV: height. measured: 12.5 nm in complex IV as it is modelled in the human supercomplex, with bovine chains (our measurement of the coordinates of PDB 5XTH, whose entities 45 to 57 are Bos taurus); bovine crystal structures 11-12 nm */
  CIV: 12.5,
  /** cytochrome c. measured: 3.8 by 3.1 by 3.5 nm, human, 104 amino acids (our measurement of the coordinates of PDB 3ZCF; https://www.rcsb.org/structure/3ZCF) */
  CYTC: 3.5,
  /** ATP synthase: its head across, and its whole height. measured: 11.9 nm and 23.5 nm in human ATP synthase (our measurement of the coordinates of PDB 8H9S; https://www.rcsb.org/structure/8H9S) */
  SYNTHASE: [11.9, 23.5] as [number, number],
  /** subunits in the ring that the protons turn. measured: 8 in human ATP synthase (PDB 8H9S, chains 1 to 8) */
  RING: 8,
  /** protein chains in the structures of complex I, each half of complex III, complex IV and ATP synthase. measured: 45, 11, 13 and 28 (PDB 5XTH and 8H9S; complex IV has 14 in other structures) */
  COUNT: [45, 11, 13, 28] as [number, number, number, number],
  /** protons drawn. At pH 7 this volume would hold less than one free proton: they are drawn to show the direction of flow */
  PROTONS_DRAWN: 70,
  /** the strip of membrane drawn: from, to along it, and from, to across it (set by where the structures stand) */
  STRIP_DRAWN: [-29, 36.5, -11.5, 13.5] as [number, number, number, number],
};

function atp(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the ATP scene needs its file of real structures');
  const { U } = T, rand = rng(167), h = T.MEMBRANE / 2, [x0, x1, z0, z1] = T.STRIP_DRAWN;
  const lift = 1.2, cx = (x0 + x1) / 2, cy = -4.4;
  const fin = (g: THREE.BufferGeometry) => g.translate(-cx, -cy, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3((x - cx) * U, (y - cy) * U + lift, z * U);
  /** the point of a part nearest the viewer: for its label */
  const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let b = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i; return at(p.getX(b), p.getY(b), p.getZ(b)); };
  const keys = ['c1', 'c2', 'q', 'c3', 'cytc', 'c4', 'f0', 'f1'] as const;
  const g = {} as Record<(typeof keys)[number], THREE.BufferGeometry>, labels = {} as Record<(typeof keys)[number], THREE.Vector3>;
  for (const k of keys) { const raw = scan.get(k)!.clone(); labels[k] = front(raw); g[k] = fin(raw); }
  // drawn: the membrane as the two sheets of its head groups, and the protons
  const mem = merge([box(x0, h - 0.25, z0, x1, h, z1), box(x0, -h, z0, x1, -h + 0.25, z1)]);
  const ions: THREE.BufferGeometry[] = []; let pAt = V(0, 0, -99);
  for (let k = 0; k < T.PROTONS_DRAWN; k++) { const up = k < T.PROTONS_DRAWN * 0.85, p = V(x0 + 2 + rand() * (x1 - x0 - 4), up ? h + 2 + rand() * 9 : -h - 3 - rand() * 12, z0 + 1 + rand() * (z1 - z0 - 2)); ions.push(blob(0.32, 0.32, 0.32, p.x, p.y, p.z, 6)); if (up && p.z > pAt.z) pAt = p; }
  const nm = (v: number) => `${v} nm`;
  const parts: MicroPart[] = [
    { id: 'micro-at-mem', name: 'Inner mitochondrial membrane', kind: `${nm(T.MEMBRANE)} between its two layers of head groups · drawn`, cls: 'organ', color: [0.2, 0.26, 0.34], geometry: fin(mem), label: at(x0 + 3, h, z1),
      clue: 'The folded one of the organelle\'s two boundaries, the one facing its interior. It lets almost nothing through unaided, protons included, and that tightness is what allows a gradient to be built across it.',
      description: 'The inner of the mitochondrion\'s two membranes, folded into cristae to give more area. It is impermeable to ions, protons included, so a gradient can be held across it; apart from small uncharged molecules such as O2, CO2 and water, everything crosses by a carrier. Above it here is the intermembrane space; below, the matrix, where the citric acid cycle and the breakdown of fatty acids make the NADH and FADH2 that feed the chain. Its two faces are drawn as two thin sheets.' },
    { id: 'micro-at-c1', name: 'Complex I', kind: `${nm(T.CI[0])} long · NADH dehydrogenase · ${T.COUNT[0]} subunits`, cls: 'organ', color: [0.18, 0.3, 0.58], geometry: g.c1, label: labels.c1,
      clue: 'The largest of the chain and its usual entry point: it takes a pair of electrons from NADH, hands them to the small carrier in the membrane, and pumps four protons across.',
      description: 'NADH dehydrogenase: an L-shaped giant with one arm in the membrane and one in the matrix. It takes two electrons from NADH (regenerating NAD+), passes them through iron–sulphur clusters to ubiquinone, and pumps four protons out of the matrix. Shown is the real surface of human complex I, from its atomic structure, in the place it has beside complexes III and IV.' },
    { id: 'micro-at-c2', name: 'Complex II', kind: `${nm(T.CII)} tall · succinate dehydrogenase`, cls: 'organ', color: [0.2, 0.45, 0.25], geometry: g.c2, label: labels.c2,
      clue: 'The second way into the chain: an enzyme of the citric acid cycle itself, passing electrons from FADH2 to the carrier in the membrane. It pumps no protons, which is why FADH2 yields less ATP.',
      description: 'Succinate dehydrogenase: the one enzyme of the citric acid cycle that sits in the membrane. It passes electrons from succinate, by way of FADH2, to ubiquinone. It pumps no protons, so electrons entering here yield less ATP (about 1.5 per FADH2 against 2.5 per NADH). Shown is the real surface of human complex II; where it stands beside the others is a choice.' },
    { id: 'micro-at-q', name: 'Ubiquinone (coenzyme Q)', kind: 'carrier inside the membrane', cls: 'organ', color: [0.6, 0.5, 0.1], geometry: g.q, label: labels.q,
      clue: 'A small, oily molecule, not a protein, that moves within the membrane itself. It collects electrons from the first two complexes and delivers them to the third.',
      description: 'A small lipid-soluble molecule that diffuses within the membrane, carrying electrons (and protons) from complexes I and II to complex III. Each ball is an atom of a real ubiquinone (a short-tailed one, as found bound inside human complex II); the two in the open membrane are copies of it set there.' },
    { id: 'micro-at-c3', name: 'Complex III', kind: `${nm(T.CIII)} tall · a pair`, cls: 'organ', color: [0.48, 0.2, 0.45], geometry: g.c3, label: labels.c3,
      clue: 'The middle station: it takes electrons from the oily carrier in the membrane, passes them one at a time to a small protein on the outer face, and pumps four protons.',
      description: 'The cytochrome bc1 complex, which works as a pair. It passes electrons from ubiquinone to cytochrome c, one at a time, and moves four protons to the intermembrane space. Shown is the real surface of the human pair.' },
    { id: 'micro-at-cytc', name: 'Cytochrome c', kind: `${nm(T.CYTC)} · on the outer face`, cls: 'organ', color: [0.58, 0.14, 0.12], geometry: g.cytc, label: labels.cytc,
      clue: 'A small protein with a haem, loosely attached to the outer face of the membrane, ferrying one electron at a time between the last two complexes. If it leaks out into the cytosol the cell kills itself.',
      description: 'A small water-soluble protein with a haem, on the intermembrane face. It carries one electron at a time from complex III to complex IV. Released into the cytosol when the mitochondrion is damaged, it triggers apoptosis. Shown is the real surface of human cytochrome c; where it floats between complexes III and IV is a choice.' },
    { id: 'micro-at-c4', name: 'Complex IV', kind: `${nm(T.CIV)} tall · cytochrome c oxidase`, cls: 'organ', color: [0.14, 0.42, 0.46], geometry: g.c4, label: labels.c4,
      clue: 'The end of the chain: it hands the electrons to oxygen, making water. This is what the oxygen we breathe is for; cyanide and carbon monoxide stop it.',
      description: 'Cytochrome c oxidase. It passes the electrons to O2, the final electron acceptor, reducing it to water (four electrons and four protons for each O2), and pumps two more protons for each pair. Without oxygen the chain backs up and stops. Cyanide and carbon monoxide block it. Shown is the real surface of complex IV where it sits in the human supercomplex; the chains in this entry are those of the cattle enzyme, fitted into the human map.' },
    { id: 'micro-at-f0', name: 'ATP synthase: rotor in the membrane', kind: `F0 · ring of ${T.RING} · turned by protons`, cls: 'organ', color: [0.55, 0.34, 0.12], geometry: g.f0, label: labels.f0,
      clue: 'A ring of subunits set in the membrane that turns as protons flow back through it, down their gradient: a turbine driven by the gradient the chain has built.',
      description: 'The membrane part (F0) of ATP synthase: a ring that rotates as protons pass through it down their electrochemical gradient, back into the matrix. The gradient (the proton-motive force: a difference in both pH and voltage) is the link between electron transport and ATP: chemiosmosis. Uncouplers such as dinitrophenol let protons leak back without passing here, so the energy is lost as heat; brown fat does this on purpose. In humans the ring has eight subunits, so eight protons turn it once. Shown is the real surface of the membrane part of human ATP synthase.' },
    { id: 'micro-at-f1', name: 'ATP synthase: head in the matrix', kind: `F1 · ${nm(T.SYNTHASE[0])} across · makes ATP`, cls: 'organ', color: [0.55, 0.2, 0.16], geometry: g.f1, label: labels.f1,
      clue: 'A knob on a stalk, hanging into the organelle\'s interior. The turning stalk forces its six subunits through a cycle of shapes that presses ADP and phosphate together.',
      description: 'The catalytic head (F1), held still by a side arm while the central stalk turns inside it. Each turn drives its three catalytic sites through shapes that bind ADP and phosphate, join them, and release ATP: three ATP a turn. This is oxidative phosphorylation, the source of about 26 to 28 of the roughly 30 to 32 ATP from one glucose (the other four are made directly, two in glycolysis and two in the citric acid cycle). Shown is the real surface of the head, its central stalk and the side arm of human ATP synthase.' },
    { id: 'micro-at-h', name: 'Protons', kind: 'drawn to show the flow', cls: 'organ', color: [0.6, 0.58, 0.2], geometry: fin(merge(ions)), label: at(pAt.x, pAt.y, pAt.z + 0.32),
      clue: 'Pumped out of the matrix by three of the complexes, so that they crowd the outer side, and let back in only through the turbine.',
      description: 'Protons are pumped from the matrix to the intermembrane space at complexes I, III and IV (about ten for each NADH) and return through ATP synthase (eight for the three ATP of one turn; with the proton that brings in each phosphate, about four for each ATP). The intermembrane space becomes more acid and more positive than the matrix. The dots show the direction only: at pH 7 a volume this size holds less than one free proton at any moment.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction. A strip of inner membrane ${Math.round(x1 - x0)} nm long; the intermembrane space is above it and the matrix below.`,
    'Real, not drawn: every protein here is the surface of a structure from the Protein Data Bank, all of them human except complex IV, whose chains in entry 5XTH are those of the cattle enzyme fitted into the human supercomplex. Complexes I, III and IV stand as they were found together, as one supercomplex (entry 5XTH); complex II (8GS8), ATP synthase (8H9S) and cytochrome c (3ZCF) are set beside them, and where they are set is a choice.',
    'Drawn: the membrane (two thin sheets where its head groups are) and the protons, which are far too large and far too many. Each surface wraps the atoms smoothly; single atoms are not shown.',
    'Electrons run downhill: NADH → I → Q → III → cytochrome c → IV → O2. FADH2 enters at II. The energy released pumps protons; the protons, returning, make ATP.',
  ];
  return { parts, facts };
}

/**
 * Oxidative phosphorylation, as motion: a diagram of the order of events, drawn on the real structures. In life all of
 * it goes on at once; here two electrons are followed down the chain, and then the synthase is turned once.
 */
const O = {
  /** turns of the rotor in a second. measured: about 130 revolutions a second at saturating ATP, for the F1 head of a heat-loving bacterium (Bacillus PS3) alone, running backwards (splitting ATP), by high-speed imaging of single molecules; each 120 degree step is a 90 degree and a 30 degree substep (Yasuda, Noji, Yoshida, Kinosita and Itoh 2001, Nature 410:898; https://pubmed.ncbi.nlm.nih.gov/11309608/). Abstract read. Not the human enzyme and not in a membrane */
  TURNS_PER_S: 130,
  /** protons pumped out for two electrons from NADH, at complexes I, III and IV. reference: 4, 4 and 2, the figures of the textbooks (Berg, Tymoczko and Stryer, Biochemistry, ch. 18; https://www.ncbi.nlm.nih.gov/books/NBK22505/). Not re-opened for this motion */
  PUMPED: [4, 4, 2] as [number, number, number],
  /** ATP made in one turn: one at each of the three catalytic sites of the head. reference: the binding-change mechanism (same chapter) */
  ATP_PER_TURN: 3,
  /** which way the ring is turned here: clockwise seen from the intermembrane space, the direction of synthesis (the reverse of the counter-clockwise turn seen from the membrane side when F1 splits ATP: Noji, Yasuda, Yoshida and Kinosita 1997, Nature 386:299). From memory of that paper, not re-opened */
  SENSE: -1,
  /** the ring of the rotor: its axis (x, z) and the box round it (nm). The axis is that of the head, which stands on it (our measurement of this scene's surfaces); the box is a choice, and takes a little of the stator at its corners */
  RING_DRAWN: [27.3, 0, 3.15] as [number, number, number],
  /** how many times too large the moving balls are drawn: an electron has no size to draw, and a proton is a hundred thousand times smaller than a ball of 0.55 nm */
  BALL_DRAWN: 0.55,
};
function oxphos(): Motion {
  const [x0, x1] = T.STRIP_DRAWN, cx = (x0 + x1) / 2, cy = -4.4, [rx, rz, rr] = O.RING_DRAWN;
  const hot: Vec3 = [1, 0.9, 0.25], e: Vec3 = [1, 0.95, 0.3], h: Vec3 = [1, 0.45, 0.35];
  /** a part lit while the electrons are in it */
  const lit = (part: string, from: number, to: number) => ({ kind: 'keys' as const, part, glow: 0.7, keys: [{ at: Math.max(0, from - 0.03), color: hot, tint: 0 }, { at: from + 0.02, color: hot, tint: 0.6 }, { at: to - 0.02, color: hot, tint: 0.6 }, { at: Math.min(1, to + 0.03), color: hot, tint: 0 }] as Key[] });
  /** protons through a complex, from the matrix (below) to the intermembrane space (above), drawn in front of it */
  const up = (n: number, x: number, z: number, wide: number): Vec3[][] => Array.from({ length: n }, (_, k) => { const dx = (k - (n - 1) / 2) * wide; return [[x + dx, -7.5, z + 1.5], [x + dx, -1, z], [x + dx, 2.5, z], [x + dx * 1.6, 8 + (k % 2) * 1.5, z + 1]] as Vec3[]; });
  const turn = (O.SENSE * 2 * Math.PI) / 3, ms = (1000 / O.TURNS_PER_S).toFixed(1);
  const chain: [Vec3, Vec3] = [[-27, -17, -9], [19, 11, 13]], synthase: [Vec3, Vec3] = [[18, -20, -7], [36, 10, 10]];
  return {
    kind: 'schematic', seconds: 1 / O.TURNS_PER_S, shown: 28, loop: true, span: 'One turn of ATP synthase', uneven: true,
    units: { per: T.U, origin: [-cx * T.U, -cy * T.U + 1.2, 0] },
    note: `A diagram of the order of events, drawn on the real structures. The shapes are real (PDB 5XTH, 8GS8, 8H9S, 3ZCF) and the movement is drawn. The balls are electrons and protons, which have no size that could be drawn at this scale (they are ${O.BALL_DRAWN} nm balls here), and they run in front of the proteins, not through them, so that they can be seen. Only the ring of the rotor is turned: the stalk that turns with it inside the head is part of the head's surface and stays still, and the box that picks out the ring takes a little of the stator with it. Cytochrome c is moved from complex III to complex IV by hand.`,
    scale: `Only the turn of the rotor has a measured time here: about ${ms} ms, from ${O.TURNS_PER_S} turns a second measured on the head of a bacterial enzyme running backwards (Yasuda and others 2001), not on the human enzyme in its membrane. Making ATP, the whole enzyme is usually quoted at about 100 ATP a second (some 30 turns), so in life a turn probably takes several times longer. The steps of the electrons are shown one after another at equal length; in life they overlap and each takes far less than a millisecond.`,
    phases: [
      { at: 0, name: 'NADH gives two electrons to complex I', frame: chain,
        text: 'NADH from the citric acid cycle is oxidized at the arm of complex I that reaches into the matrix. Its two electrons pass along a chain of iron–sulphur clusters to ubiquinone in the membrane, and the energy released pumps four protons out of the matrix. FADH₂ enters at complex II instead, which pumps none: that is why it yields less ATP.' },
      { at: 0.15, name: 'Ubiquinone carries them to complex III', frame: chain,
        text: 'Ubiquinone (coenzyme Q) is a small lipid-soluble carrier that moves within the membrane. Reduced to ubiquinol, it carries two electrons and two protons from complexes I and II to complex III, which pumps four more protons by the Q cycle.' },
      { at: 0.3, name: 'Cytochrome c carries them to complex IV', frame: chain,
        text: 'Complex III passes the electrons, one at a time, to cytochrome c: a small water-soluble protein on the outer face of the inner membrane, with a haem iron that switches between Fe³⁺ and Fe²⁺. It carries each electron to complex IV.' },
      { at: 0.45, name: 'Complex IV gives them to oxygen', frame: chain,
        text: 'Complex IV (cytochrome c oxidase) hands the electrons to O₂, the final acceptor, making water: four electrons and four protons for each O₂. It pumps two protons for each pair of electrons. Cyanide and carbon monoxide block this step. Ten protons in all have left the matrix for one NADH.' },
      { at: 0.6, name: 'Protons return through ATP synthase', frame: synthase,
        text: `The pumped protons make the intermembrane space more acid and more positive than the matrix: the proton-motive force. Their only way back is through ATP synthase. Each proton binds one subunit of the ring in the membrane and rides it round; the ring of ${T.RING} turns once for ${T.RING} protons. This coupling of a gradient to synthesis is chemiosmosis.` },
      { at: 0.8, name: 'The turning stalk makes ATP', frame: synthase,
        text: `The ring turns a stalk inside the head, which does not turn. Each third of a turn shifts all three of the head's catalytic sites one step on through their cycle (open, loose, tight): each in turn binds ADP and phosphate, joins them, and releases ATP: ${O.ATP_PER_TURN} ATP a turn (the binding-change mechanism). With the proton spent on bringing in phosphate, this comes to about 2.5 ATP for each NADH and 1.5 for each FADH₂. Uncouplers such as dinitrophenol let protons leak back, and the energy is lost as heat.` },
    ],
    tracks: [
      lit('Complex I', 0.02, 0.17), lit('Ubiquinone (coenzyme Q)', 0.15, 0.31), lit('Complex II', 0.17, 0.26), lit('Complex III', 0.27, 0.36), lit('Complex IV', 0.45, 0.6),
      { kind: 'flow', name: 'Electrons', count: 2, radius: O.BALL_DRAWN, colors: [e], emit: [0.02, 0.05], life: 0.12, spread: 0.3, paths: [[[-9.3, -15.5, 5.8], [-9.2, -11, 5.9], [-8.6, -5, 5.9], [-8, -0.6, 6.2]]] },
      { kind: 'flow', name: 'Electrons', count: 2, radius: O.BALL_DRAWN, colors: [e], emit: [0.15, 0.18], life: 0.13, spread: 0.3, paths: [[[-8, -0.6, 6.2], [-6, -0.6, 10], [-2.5, -0.6, 12.6], [1, -0.4, 12.2]]] },
      { kind: 'flow', name: 'Electrons', count: 2, radius: O.BALL_DRAWN, colors: [[0.75, 0.9, 0.3]], emit: [0.18, 0.2], life: 0.1, spread: 0.3, paths: [[[-21.5, -8.5, 4.2], [-21.5, -2, 4.4], [-19, -0.6, 6], [-15, -0.6, 8.5]]] },
      { kind: 'flow', name: 'Electrons', count: 2, radius: O.BALL_DRAWN, colors: [e], emit: [0.3, 0.33], life: 0.06, spread: 0.2, paths: [[[1, -0.4, 12.2], [2.5, 4, 11.5], [4, 7.6, 7.4]]] },
      { kind: 'keys', part: 'Cytochrome c', glow: 0.6, keys: [{ at: 0, pos: [0, 0, 0] }, { at: 0.26, pos: [0, 0, 0] }, { at: 0.32, pos: [-2.4, -0.2, 1.2], color: hot, tint: 0 }, { at: 0.36, pos: [-2.4, -0.2, 1.2], color: hot, tint: 0.6 }, { at: 0.44, pos: [3, -1.1, -0.6], color: hot, tint: 0.6 }, { at: 0.48, pos: [3, -1.1, -0.6], color: hot, tint: 0 }, { at: 0.58, pos: [0, 0, 0] }] },
      { kind: 'flow', name: 'Electrons', count: 2, radius: O.BALL_DRAWN, colors: [e, [0.5, 0.8, 1]], emit: [0.46, 0.49], life: 0.1, spread: 0.2, paths: [[[10, 6, 6.2], [11.5, 2, 6.9], [12, -1, 6.9], [12.5, -8, 6.5], [13, -12, 7]]] },
      { kind: 'flow', name: 'Protons (H⁺)', count: O.PUMPED[0], radius: O.BALL_DRAWN, colors: [h], emit: [0.05, 0.14], life: 0.1, paths: up(O.PUMPED[0], 2, 5.6, 2.6) },
      { kind: 'flow', name: 'Protons (H⁺)', count: O.PUMPED[1], radius: O.BALL_DRAWN, colors: [h], emit: [0.24, 0.33], life: 0.1, paths: up(O.PUMPED[1], 1.7, 12.2, 1.6) },
      { kind: 'flow', name: 'Protons (H⁺)', count: O.PUMPED[2], radius: O.BALL_DRAWN, colors: [h], emit: [0.48, 0.54], life: 0.1, paths: up(O.PUMPED[2], 14.5, 6.8, 1.6) },
      // the ring: three thirds of a turn (a turn keyed as one step would be no turn at all)
      { kind: 'keys', part: 'ATP synthase: rotor in the membrane', within: [[rx - rr, -8, rz - rr], [rx + rr, 7, rz + rr - 0.35]], pivot: [rx, 0, rz], keys: [{ at: 0.6, rot: [0, 0, 0] }, { at: 0.73, rot: [0, turn, 0], ease: 'linear' }, { at: 0.86, rot: [0, 2 * turn, 0], ease: 'linear' }, { at: 0.99, rot: [0, 3 * turn, 0], ease: 'linear' }] },
      { kind: 'flow', name: 'Protons (H⁺)', count: T.RING, radius: O.BALL_DRAWN, colors: [h], emit: [0.6, 0.93], life: 0.06, paths: [[[21, 10, 6.5], [23, 4.5, 4.6], [24, 1.2, 3.9], [24, -1.4, 3.9], [22.5, -5, 5], [20.5, -9, 7]]] },
      { kind: 'flow', name: 'ATP', count: O.ATP_PER_TURN, radius: 0.7, colors: [[0.3, 1, 0.45]], emit: [0.7, 0.96], life: 0.07, paths: [[[28, -13, 6.6], [31, -15, 8.5], [35, -18, 10]]] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'atp', title: 'Making ATP: the electron transport chain', view: [0.15, 0.12, 1], build: atp, motion: oxphos(),
  names: ["Inner mitochondrial membrane", "Complex I", "Complex II", "Ubiquinone (coenzyme Q)", "Complex III", "Cytochrome c", "Complex IV", "ATP synthase: rotor in the membrane", "ATP synthase: head in the matrix", "Protons"],
  of: () => false,
  blurb: 'A strip of the inner mitochondrial membrane with the real machines in it, from atomic structures of the human ones (complex IV from cattle): the four complexes that pass electrons to oxygen, three of them pumping protons, and the ATP synthase that the protons turn.',
};
