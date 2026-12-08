import * as THREE from 'three';
import { blob, rng, merge, V, stick, box, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The inner membrane of a mitochondrion: the electron transport chain and ATP synthase. In nanometres, then enlarged
 * by one factor. "reference": the usual value of biochemistry texts (see MEASUREMENTS.md for which were checked).
 */
const T = {
  /** metres of the scene per nanometre: 6 million times life size */
  U: 0.006,
  /** thickness of the membrane. measured: typical mitochondrial membrane ~6-8 nm thick (EM); lipid bilayer of the inner membrane 3.6 +/- 0.07 nm head group to head group (cryo-ET, mouse cells), 3.4 nm in yeast; protein 60-70% by mass (other texts ~75-80%) (Iovine et al. 2021 Trends Biochem Sci, "Mitochondrial Compartmentalization: Emerging Themes in Structure and Function" (PMC11008732); Medina et al. 2026 J Cell Biol, Surface Morphometrics (PMC12755900); https://pmc.ncbi.nlm.nih.gov/articles/PMC11008732/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC12755900/). Protein share: the JCB paper quotes 60-70% by mass (Krebs 1979); "about 75%" (Cooper, The Cell) and "80:20" (Wikipedia) were seen in search snippets only */
  MEMBRANE: 6,
  /** complex I: length of its arm in the membrane, and height of its arm in the matrix. measured: membrane arm 180 A long (Yarrowia mitochondrial complex I); ~220 A by electron microscopy; peripheral arm extends ~145 A above the membrane (140 A for the Thermus fragment); matrix arm "extends 15 nm out of the membrane" (bovine) (Drose et al. 2011 PLoS Biol (PMC3160329); Zickermann et al. 2009 review, Biochim Biophys Acta (PMC2699368); Althoff et al. 2011 EMBO J (PMC3243592); https://pmc.ncbi.nlm.nih.gov/articles/PMC3160329/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC2699368/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC3243592/) */
  CI: [18, 14] as [number, number],
  /** complex II: height. measured: a head 8.0 nm high on a membrane anchor about 4.5 nm high, pig heart; the sum is ours, and the figures were seen in a search result, not on the paper's own page (Sun et al. 2005, Cell 121:1043; https://pubmed.ncbi.nlm.nih.gov/15989954/) */
  CII: 12.5,
  /** complex III (a pair): height. measured: 15.1 nm, of which 4.1 in the intermembrane space, 3.5 in the membrane and 7.5 in the matrix (Crofts, bc1 complex summary, University of Illinois Biophysics 354; https://www-archiv.fdm.uni-hamburg.de/b-online/library/crofts/bioph354/bc-complex_summary.html) */
  CIII: 15,
  /** complex IV: height. measured: 11 nm, 11-12 nm by two-dimensional crystals, bovine (Tihova et al. 1993, Biochem J; https://pmc.ncbi.nlm.nih.gov/articles/PMC1134204/) */
  CIV: 11,
  /** cytochrome c. measured: 2.5 by 2.5 by 3.7 nm; "diameter of 3.4 nm" (BioNumbers BNID 108067 (Beveridge & Graham 1991 Microbiol Rev); Althoff et al. 2011 EMBO J (PMC3243592); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=108067 ; https://pmc.ncbi.nlm.nih.gov/articles/PMC3243592/) */
  CYTC: 3,
  /** ATP synthase: its head, and its whole height. measured: "10 nm in diameter and 20 nm in height" (F0F1, E. coli); F1 about 130 A high including the central stalk plus membrane F0 about 60 A (BioNumbers BNID 111322 (Borsch et al., citing Boyer 1997 and Yoshida 2001); Carnegie Mellon Biochemistry I structure page (1E79/1C17); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=111322 ; https://www.andrew.cmu.edu/course/03-231/ProtStruc/1e79-1c17Bb.htm). Seen in search snippets only: "10-nm F1 head" (Paramecium mitochondrial cryo-EM) and rat liver F1 120 x 120 x 74 A */
  SYNTHASE: [10, 20] as [number, number],
  /** protons drawn. At pH 7 this volume would hold less than one free proton: they are drawn to show the direction of flow */
  PROTONS_DRAWN: 60,
};

function atp() {
  const { U } = T, rand = rng(167), X = 38, Z = 9, h = T.MEMBRANE / 2;
  const mem = merge([box(-X, h - 0.5, -Z, X, h, Z), box(-X, -h, -Z, X, -h + 0.5, Z)]);
  // the intermembrane space is above, the matrix below
  const c1 = merge([blob(T.CI[0] / 2, h + 1.2, 4.2, -25, 0, 0, 16), blob(4.4, T.CI[1] / 2, 4.2, -25 + T.CI[0] / 2 - 4.5, -h - T.CI[1] / 2 + 2, 0, 16)]);
  const c2 = merge([blob(3.2, h + 0.3, 3.2, -9, -0.4, 2, 14), blob(3.6, (T.CII - T.MEMBRANE) / 2 + 0.6, 3.6, -9, -h - (T.CII - T.MEMBRANE) / 2, 2, 14)]);
  const c3 = merge([-1, 1].map((s) => merge([blob(2.8, T.CIII / 2, 3.4, 1 + s * 2.4, -1.2, 0, 14), blob(2.4, 2.4, 2.6, 1 + s * 2.6, h + 2.2, 0, 12)])));
  const c4 = blob(4.2, T.CIV / 2, 3.8, 13, 0.4, 0, 14);
  const cyt = [blob(T.CYTC / 2, T.CYTC / 2, T.CYTC / 2, 7.2, h + T.CYTC / 2 + 0.6, 2.6, 12)];
  const q = [blob(0.8, 0.5, 0.8, -13.5, 0, 5, 8), blob(0.8, 0.5, 0.8, -4, 0.3, 4, 8), stick(V(-13.5, 0, 5), V(-11, 0.2, 5.4), 0.18, 5), stick(V(-4, 0.3, 4), V(-1.8, 0.1, 4.4), 0.18, 5)];
  const sx = 27, f0: THREE.BufferGeometry[] = [], f1: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 10; k++) { const a = (k / 10) * 2 * Math.PI; f0.push(stick(V(sx + Math.cos(a) * 2.4, -h - 0.3, Math.sin(a) * 2.4), V(sx + Math.cos(a) * 2.4, h + 0.3, Math.sin(a) * 2.4), 0.8, 8, true)); }
  f0.push(blob(2.0, h + 0.2, 2.6, sx + 4.4, 0, 0, 12));
  const headY = -(T.SYNTHASE[1] - h - T.SYNTHASE[0] / 2);
  f1.push(stick(V(sx, -h, 0), V(sx, headY + 2, 0), 1.1, 8, true));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * Math.PI; f1.push(blob(2.6, T.SYNTHASE[0] / 2, 2.6, sx + Math.cos(a) * 2.6, headY, Math.sin(a) * 2.6, 12)); }
  f1.push(stick(V(sx + 5.2, 0, 0), V(sx + 5.4, headY - 2, 0), 0.6, 6, true), blob(1.4, 1.2, 1.6, sx + 3.8, headY - T.SYNTHASE[0] / 2 + 0.6, 0, 10));
  const ions: THREE.BufferGeometry[] = [];
  for (let k = 0; k < T.PROTONS_DRAWN; k++) { const up = k < T.PROTONS_DRAWN * 0.85; ions.push(blob(0.32, 0.32, 0.32, -X + 4 + rand() * (2 * X - 8), up ? h + 1.5 + rand() * 9 : -h - 2 - rand() * 12, -Z + 1 + rand() * (2 * Z - 2), 6)); }
  for (const [x, z] of [[-25, 5.2], [1, 5], [13, 4.8]] as [number, number][]) for (let k = 0; k < 3; k++) ions.push(blob(0.32, 0.32, 0.32, x + (k - 1) * 0.5, -h + k * T.MEMBRANE / 2, z, 6));
  for (let k = 0; k < 3; k++) ions.push(blob(0.32, 0.32, 0.32, sx + 3.4, h - k * T.MEMBRANE / 2, 3.2, 6));

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, 5, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, (y + 5) * U + lift, z * U);
  const nm = (v: number) => `${v} nm`;
  const parts: MicroPart[] = [
    { id: 'micro-at-mem', name: 'Inner mitochondrial membrane', kind: `${nm(T.MEMBRANE)} thick`, cls: 'organ', color: [0.2, 0.26, 0.34], geometry: fin(mem), label: at(-X + 3, h + 0.1, Z - 1),
      clue: 'The folded one of the organelle\'s two boundaries, the one facing its interior. It lets almost nothing through unaided, protons included, and that tightness is what allows a gradient to be built across it.',
      description: 'The inner of the mitochondrion\'s two membranes, folded into cristae to give more area. It is impermeable to ions, protons included, so a gradient can be held across it; apart from small uncharged molecules such as O2, CO2 and water, everything crosses by a carrier. Above it here is the intermembrane space; below, the matrix, where the citric acid cycle and the breakdown of fatty acids make the NADH and FADH2 that feed the chain. Its two faces are drawn as two thin sheets.' },
    { id: 'micro-at-c1', name: 'Complex I', kind: `${nm(T.CI[0])} long · NADH dehydrogenase`, cls: 'organ', color: [0.18, 0.3, 0.58], geometry: fin(c1), label: at(-27, -h - 6, 4.5),
      clue: 'The largest of the chain and its usual entry point: it takes a pair of electrons from NADH, hands them to the small carrier in the membrane, and pumps four protons across.',
      description: 'NADH dehydrogenase: an L-shaped giant with one arm in the membrane and one in the matrix. It takes two electrons from NADH (regenerating NAD+), passes them through iron–sulphur clusters to ubiquinone, and pumps four protons out of the matrix.' },
    { id: 'micro-at-c2', name: 'Complex II', kind: `${nm(T.CII)} tall · succinate dehydrogenase`, cls: 'organ', color: [0.2, 0.45, 0.25], geometry: fin(c2), label: at(-9, -h - 3, 5.9),
      clue: 'The second way into the chain: an enzyme of the citric acid cycle itself, passing electrons from FADH2 to the carrier in the membrane. It pumps no protons, which is why FADH2 yields less ATP.',
      description: 'Succinate dehydrogenase: the one enzyme of the citric acid cycle that sits in the membrane. It passes electrons from succinate, by way of FADH2, to ubiquinone. It pumps no protons, so electrons entering here yield less ATP (about 1.5 per FADH2 against 2.5 per NADH).' },
    { id: 'micro-at-q', name: 'Ubiquinone (coenzyme Q)', kind: 'carrier inside the membrane', cls: 'organ', color: [0.6, 0.5, 0.1], geometry: fin(merge(q)), label: at(-13.5, 0, 6),
      clue: 'A small, oily molecule, not a protein, that moves within the membrane itself. It collects electrons from the first two complexes and delivers them to the third.',
      description: 'A small lipid-soluble molecule that diffuses within the membrane, carrying electrons (and protons) from complexes I and II to complex III.' },
    { id: 'micro-at-c3', name: 'Complex III', kind: `${nm(T.CIII)} tall · a pair`, cls: 'organ', color: [0.48, 0.2, 0.45], geometry: fin(c3), label: at(1 - 2.6, h + 2.4, 2.8),
      clue: 'The middle station: it takes electrons from the oily carrier in the membrane, passes them one at a time to a small protein on the outer face, and pumps four protons.',
      description: 'The cytochrome bc1 complex, which works as a pair. It passes electrons from ubiquinone to cytochrome c, one at a time, and moves four protons to the intermembrane space.' },
    { id: 'micro-at-cytc', name: 'Cytochrome c', kind: `${nm(T.CYTC)} · on the outer face`, cls: 'organ', color: [0.58, 0.14, 0.12], geometry: fin(merge(cyt)), label: at(7.2, h + T.CYTC / 2 + 0.6, 2.6 + T.CYTC / 2 + 0.2),
      clue: 'A small protein with a haem, loosely attached to the outer face of the membrane, ferrying one electron at a time between the last two complexes. If it leaks out into the cytosol the cell kills itself.',
      description: 'A small water-soluble protein with a haem, on the intermembrane face. It carries one electron at a time from complex III to complex IV. Released into the cytosol when the mitochondrion is damaged, it triggers apoptosis.' },
    { id: 'micro-at-c4', name: 'Complex IV', kind: `${nm(T.CIV)} tall · cytochrome c oxidase`, cls: 'organ', color: [0.14, 0.42, 0.46], geometry: fin(c4), label: at(13, h + 1.2, 3.6),
      clue: 'The end of the chain: it hands the electrons to oxygen, making water. This is what the oxygen we breathe is for; cyanide and carbon monoxide stop it.',
      description: 'Cytochrome c oxidase. It passes the electrons to O2, the final electron acceptor, reducing it to water (four electrons and four protons for each O2), and pumps two more protons for each pair. Without oxygen the chain backs up and stops. Cyanide and carbon monoxide block it.' },
    { id: 'micro-at-f0', name: 'ATP synthase: rotor in the membrane', kind: 'F0 · turned by protons', cls: 'organ', color: [0.55, 0.34, 0.12], geometry: fin(merge(f0)), label: at(sx + 4.4, h + 0.5, 0),
      clue: 'A ring of subunits set in the membrane that turns as protons flow back through it, down their gradient: a turbine driven by the gradient the chain has built.',
      description: 'The membrane part (F0) of ATP synthase: a ring that rotates as protons pass through it down their electrochemical gradient, back into the matrix. The gradient (the proton-motive force: a difference in both pH and voltage) is the link between electron transport and ATP: chemiosmosis. Uncouplers such as dinitrophenol let protons leak back without passing here, so the energy is lost as heat; brown fat does this on purpose.' },
    { id: 'micro-at-f1', name: 'ATP synthase: head in the matrix', kind: `F1 · ${nm(T.SYNTHASE[0])} · makes ATP`, cls: 'organ', color: [0.55, 0.2, 0.16], geometry: fin(merge(f1)), label: at(sx, -(T.SYNTHASE[1] - h - T.SYNTHASE[0] / 2), 5.6),
      clue: 'A knob on a stalk, hanging into the organelle\'s interior. The turning stalk forces its six subunits through a cycle of shapes that presses ADP and phosphate together.',
      description: 'The catalytic head (F1), held still by a side arm while the central stalk turns inside it. Each turn drives its three catalytic sites through shapes that bind ADP and phosphate, join them, and release ATP: three ATP a turn. This is oxidative phosphorylation, the source of about 26 to 28 of the roughly 30 to 32 ATP from one glucose (the other four are made directly, two in glycolysis and two in the citric acid cycle).' },
    { id: 'micro-at-h', name: 'Protons', kind: 'drawn to show the flow', cls: 'organ', color: [0.6, 0.58, 0.2], geometry: fin(merge(ions)), label: at(-20, h + 8, Z - 2),
      clue: 'Pumped out of the matrix by three of the complexes, so that they crowd the outer side, and let back in only through the turbine.',
      description: 'Protons are pumped from the matrix to the intermembrane space at complexes I, III and IV (about ten for each NADH) and return through ATP synthase (about four for each ATP). The intermembrane space becomes more acid and more positive than the matrix. The dots show the direction only: at pH 7 a volume this size holds less than one free proton at any moment.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction. A strip of inner membrane ${2 * X} nm long; the intermembrane space is above it and the matrix below.`,
    'Not to scale: the protons are drawn far too large and far too many. The complexes are smooth lumps of about the right size (the published sizes are of yeast, cattle and bacterial enzymes), set in a row for clarity; in life they are scattered and often clustered.',
    'Electrons run downhill: NADH → I → Q → III → cytochrome c → IV → O2. FADH2 enters at II. The energy released pumps protons; the protons, returning, make ATP.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'atp', title: 'Making ATP: the electron transport chain', view: [0.2, 0.15, 1], build: atp,
  names: ["Inner mitochondrial membrane", "Complex I", "Complex II", "Ubiquinone (coenzyme Q)", "Complex III", "Cytochrome c", "Complex IV", "ATP synthase: rotor in the membrane", "ATP synthase: head in the matrix", "Protons"],
  of: () => false,
  blurb: 'A strip of the inner mitochondrial membrane: the four complexes that pass electrons to oxygen, three of them pumping protons, and the ATP synthase that the protons turn.',
};
