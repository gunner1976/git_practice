import * as THREE from 'three';
import { box, merge, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Villi of a real human placenta: one block, half a millimetre on a side, of scan DAPHNE-61_167971 of BioImage Archive
 * S-BIAD4303 (Rosalind Franklin Institute; CC0), a normal placenta imaged by synchrotron X-ray micro-CT at 0.81 um with
 * its villous tissue and its fetal vessels marked by trained software and corrected by hand.
 * pipeline/scans/placenta/build_placenta.py makes a surface of each mark; nothing is modelled except the frame. In
 * micrometres, then enlarged by one factor.
 */
const P = {
  /** metres of the scene per micrometre: 1,700 times life size */
  U: 0.0017,
  /** the block: its side (um), the size of a voxel (um), its volume (cubic mm). measured: 640 voxels of 0.81 um, so 518.4 um; 0.139 cubic mm (our measurement of BioImage Archive S-BIAD4303, scan DAPHNE-61_167971; https://doi.org/10.6019/S-BIAD4303) */
  BLOCK: [518.4, 0.81, 0.139] as [number, number, number],
  /** the plane, in micrometres in front of the middle of the block, beyond which the villi are left out so that the inside can be seen. A drawing choice */
  CUT: 40.5,
  /** half the width of the bars of the drawn frame (um). A drawing choice */
  BAR: 1.5,
  /** share of the block that is villous tissue (its vessels included) and that is the space between; share of tissue in the whole scan of 1.63 by 1.30 by 1.63 mm. measured: 54.8% and 45.2%; 72.0% (our measurement of the same scan) */
  TISSUE: [0.548, 0.452, 0.72] as [number, number, number],
  /** surface of the villi: in the block (square mm), for each cubic mm of placenta, for each cubic mm of villous tissue. measured: 2.78; 19.9; 36.4 (our measurement of the same scan) */
  SURFACE: [2.78, 19.9, 36.4] as [number, number, number],
  /** how thick the villi are, as the widest ball that fits at each place, by volume: the median and the thickest place (um); the shares under 40, from 40 to 80, from 80 to 150 and over 150 um. measured: 68 and 208 um; 15.5%, 48.3%, 28.2% and 8.0% (our measurement of the same scan) */
  THICK: [68, 208] as [number, number], SHARES: [0.155, 0.483, 0.282, 0.08] as number[],
  /** the hollow of the vessels: its share of the volume of the villi; its width, as the widest ball that fits, by volume: median and widest (um); the share of it under 10 um wide; the separate pieces it is in. measured: 9.2%; 40 and 71 um; 6.5%; 90 pieces, the largest holding 72% (our measurement of the same scan) */
  VESSELS: [0.092, 40, 71, 0.065, 90] as number[],
  /** how much of the thick villi (80 um and over) and of the thinner ones the vessel mark fills. measured: 23.0% and 1.3% (our measurement of the same scan) */
  FILLED: [0.23, 0.013] as [number, number],
};

function villi(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of real placental villi needs its file of real data');
  const { U } = P, lift = 1.2;
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 1) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  const G = (name: string, dx: number, dy: number, dz?: number) => { const geometry = fin(scan.get(name)!.clone()); return { geometry, label: far(geometry, dx, dy, dz) }; };
  // the edges of the whole block, drawn, so that the part left out in front can be judged
  const a = P.BLOCK[0] / 2, r = P.BAR, bars: THREE.BufferGeometry[] = [];
  for (const y of [-a, a]) for (const z of [-a, a]) bars.push(box(-a, y - r, z - r, a, y + r, z + r));
  for (const x of [-a, a]) for (const z of [-a, a]) bars.push(box(x - r, -a, z - r, x + r, a, z + r));
  for (const x of [-a, a]) for (const y of [-a, a]) bars.push(box(x - r, y - r, -a, x + r, y + r, a));
  const frame = fin(merge(bars));
  const pct = (v: number) => `${Math.round(v * 100)}%`, pct1 = (v: number) => `${Math.round(v * 1000) / 10}%`, um = (v: number) => `${v} µm`, side = Math.round(P.BLOCK[0]), drawn = 'the scene "Placenta: the villi"';
  const parts: MicroPart[] = [
    { id: 'micro-vi-villi', name: 'Villi (the villous tree)', kind: `${pct(P.TISSUE[0])} of the block · about half of it 40 to 80 µm thick`, cls: 'organ', color: [0.6, 0.42, 0.48], ...G('villi_cut', -1, 0.6, 0.4), open: true,
      clue: `Branching fingers of the fetus's side of the placenta that hang in the mother's blood. Oxygen and food cross their thin covering into the fetus's own capillaries inside, and wastes cross back.`,
      description: `The branches of the villous trees that hang from the chorionic plate into the mother's blood: the fetus's share of the placenta, where everything is exchanged. Each villus is covered by the syncytiotrophoblast, a single giant cell with many nuclei, made by the fusion of cytotrophoblast cells; everything exchanged crosses it, and having no gaps between cells, it lets nothing slip between. Across the barrier pass oxygen, CO2, glucose, amino acids, water, wastes, and IgG antibodies (the newborn's first, passive, immunity); and also alcohol, many drugs and some viruses. The branching makes a large surface: ${P.SURFACE[1]} mm² of villus for every cubic millimetre of this block. Shown: the real surface of the villi in a block ${side} µm on a side of one normal human placenta, imaged with X-rays at ${um(P.BLOCK[1])}; the part of the block toward you is left out so that the inside can be seen. A thick trunk (a stem villus, up to ${um(P.THICK[1])} across) runs through one side and finger-like villi fill the rest; ${pct(P.SHARES[1])} of the tissue lies in villi 40 to 80 µm thick. The surface was marked by trained software and corrected by hand, and villi that touch are joined into one. The layers of the wall are not in the data: they are drawn in ${drawn}.` },
    { id: 'micro-vi-vessels', name: 'Fetal vessels', kind: `${pct(P.VESSELS[0])} of the villi · the larger vessels only`, cls: 'organ', color: [0.62, 0.14, 0.12], ...G('fetal_vessels', 1, -0.3, 0.6),
      clue: `They bring the fetus's blood out to the placenta to be refreshed and carry it back again. What flows in them never mixes with the mother's blood outside.`,
      description: `The fetus's own blood vessels inside the villi. Two umbilical arteries carry blood from the fetus to the placenta: oxygen-poor and loaded with CO2 and wastes. They branch into the capillaries of the villi. The capillaries drain to the single umbilical vein, which carries oxygen-rich blood to the fetus. Fetal haemoglobin binds oxygen more tightly than the mother's (its curve lies to the left), so oxygen passes from her blood to the fetus's. Shown: the real hollow of the vessels of this block, which were filled with resin before imaging: the larger vessels of the stem villus and its branches, ${pct1(P.VESSELS[0])} of the volume of the villi, half of that in vessels over ${um(P.VESSELS[1])} wide and the widest ${um(P.VESSELS[2])}. Almost none of the capillaries of the thin villi were marked (the mark fills ${pct1(P.FILLED[0])} of the thick villi and ${pct1(P.FILLED[1])} of the thin ones), so the thin villi look empty here, though in life each carries loops of capillaries (drawn in ${drawn}). The data do not tell arteries from veins, so all are one colour.` },
    { id: 'micro-vi-space', name: 'Maternal blood (the empty space; frame drawn)', kind: `${pct(P.TISSUE[1])} of the block · empty in the specimen`, cls: 'organ', color: [0.55, 0.55, 0.55], geometry: frame, label: far(frame, 1, 1, 1),
      clue: `It fills the space round the villi, outside any vessel. It never mixes with what flows in the fetus's capillaries: the two are always separated by the covering of the villus and the wall of the capillary.`,
      description: `The mother's blood fills the space between the villi, outside her vessels, and bathes them. The two circulations do not mix. Shown: none of it. This placenta was washed through with fluid before it was fixed, so the space is empty; within the block everything that is not villus, ${pct(P.TISSUE[1])} of it, is that space. The drawn frame marks the edges of the block, ${side} µm long, so that the part left out in front can be judged. The spiral arteries that pour the blood in, the veins that drain it and the two plates of the placenta lie far outside a block this small: they are drawn in ${drawn}.` },
    { id: 'micro-vi-cut', name: 'Cut through the villi (not anatomy)', kind: 'flat faces where the block was cut', cls: 'organ', color: [0.36, 0.24, 0.27], ...G('villi_cut_faces', -0.4, -0.6, 1),
      description: `Not a structure: the flat faces where the sides of the block, and the cut made to open it, pass through villous tissue. They show the villi in section. Shown: the faces that close the surface at the edges of the block and at a plane ${um(P.CUT)} in front of its middle. The vessels are not cut at that plane: those of the part left out stand free in front of it.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString('en')} times life size. The block is a cube ${side} µm on a side (${P.BLOCK[2]} mm³); the whole placenta at term is about 20 cm across and 2 to 3 cm thick, so this is a very small sample of it.`,
    `Real: human. One block of one normal placenta, delivered by caesarean section, imaged with synchrotron X-rays with voxels of ${um(P.BLOCK[1])} (BioImage Archive S-BIAD4303, open data). Before imaging one lobe of the placenta (a cotyledon) was washed through from both sides for 3 hours, fixed, its fetal vessels filled with resin, and a small piece embedded in wax.`,
    `With these caveats: the villi and the vessels were marked by trained software and corrected by hand, not traced throughout by people. The vessel mark holds the larger vessels and almost none of the capillaries of the terminal villi, and it does not tell arteries from veins. Filling under pressure, fixing and wax may have changed the sizes. To be drawn on a phone the surfaces are lightly blurred and thinned (a triangle of the villi is about 10 µm long and one of the vessels about 6 µm).`,
    `Measured in this block: ${pct(P.TISSUE[0])} villi to ${pct(P.TISSUE[1])} space for the mother's blood (in the whole scan, ${pct(P.TISSUE[2])} villi: this block was picked because it is more open and has more thin villi than most of the scan, so its figures are not typical of the whole); ${P.SURFACE[1]} mm² of villous surface for each mm³; by thickness, ${pct1(P.SHARES[0])} of the villous tissue is under 40 µm, ${pct1(P.SHARES[1])} from 40 to 80 µm (the size of terminal villi), ${pct1(P.SHARES[2])} from 80 to 150 µm and ${pct1(P.SHARES[3])} over 150 µm (stem villi); the median is ${um(P.THICK[0])}. Which villi are terminal, intermediate or stem is judged here by thickness alone.`,
    `Not in the data, so not shown: the syncytiotrophoblast and cytotrophoblast, the capillaries of the terminal villi, the mother's blood, the spiral arteries and uterine veins, the chorionic plate and the decidua. They are drawn in ${drawn}. The frame is drawn.`,
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'villi', title: 'Placental villi: a real block', view: [0.3, 0.2, 1], study: ['reproductive'], build: villi,
  names: ["Villi (the villous tree)", "Fetal vessels", "Maternal blood (the empty space; frame drawn)", "Cut through the villi (not anatomy)"],
  of: () => false,
  blurb: 'Half a millimetre of a real human placenta, from X-ray micro-CT: the branching villi with the larger fetal vessels inside them, cut open, and the empty space where the mother\'s blood flows.',
};
