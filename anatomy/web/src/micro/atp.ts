import * as THREE from 'three';
import { blob, rng, merge, V, box, type MicroPart, type MicroScene } from './kit.ts';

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

export const scene: MicroScene = {
  key: 'atp', title: 'Making ATP: the electron transport chain', view: [0.15, 0.12, 1], build: atp,
  names: ["Inner mitochondrial membrane", "Complex I", "Complex II", "Ubiquinone (coenzyme Q)", "Complex III", "Cytochrome c", "Complex IV", "ATP synthase: rotor in the membrane", "ATP synthase: head in the matrix", "Protons"],
  of: () => false,
  blurb: 'A strip of the inner mitochondrial membrane with the real machines in it, from atomic structures of the human ones (complex IV from cattle): the four complexes that pass electrons to oxygen, three of them pumping protons, and the ATP synthase that the protons turn.',
};
