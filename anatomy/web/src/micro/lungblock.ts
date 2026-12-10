import * as THREE from 'three';
import { type MicroPart, type MicroScene } from './kit.ts';

/**
 * A block of real human lung: three quarters of a millimetre of the lower lobe of the left lung of one body donor
 * (Human Organ Atlas, donor LADAF-2020-27, a woman of 94; CC BY 4.0), imaged at the European Synchrotron by
 * hierarchical phase-contrast tomography at 2.45 um (Walsh et al. 2021, Nature Methods). The scan has no labels:
 * pipeline/scans/lung/build.py finds the tissue by a threshold, divides the air space by a rule, and makes a surface of
 * each; nothing is modelled by hand. In micrometres, then enlarged by one factor.
 */
const L = {
  /** metres of the scene per micrometre: 1,000 times life size */
  U: 0.001,
  /** the block shown: its side (um), the size of a voxel (um), its volume (cubic mm); the side (mm) and the volume (cubic mm) of the larger cube round it in which the measurements were made. measured: 306 voxels of 2.45 um, so 749.7 um; 0.421 cubic mm; 1.254 mm and 1.974 cubic mm (our measurement of the Human Organ Atlas data set "Zoom at 2.45um in the lower basal lobe of the left lung from the body donor LADAF-2020-27"; https://doi.org/10.15151/ESRF-DC-572194514) */
  BLOCK: [749.7, 2.45, 0.421, 1.254, 1.974] as number[],
  /** the donor's age in years. measured: 94, female, donor LADAF-2020-27 (the record of the same data set; https://human-organ-atlas.esrf.fr) */
  AGE: 94,
  /** share of the volume that is air space and that is tissue, in the larger cube; the air space's share of the block shown. measured: 87.2% and 12.8%; 84.7% (our measurement of the same data set) */
  AIR: [0.872, 0.128, 0.847] as number[],
  /** surface of the walls: for each cubic mm (square mm); in the whole block shown (square mm); the six faces of that block, for comparison (square mm). measured: 17.0; 7.25; 3.37 (our measurement of the same data set, at full detail, the faces of the cube left out) */
  SURFACE: [17.0, 7.25, 3.37] as number[],
  /** thickness of the walls (um): the median; the values that 5% and 95% of the wall lie under; twice the tissue volume over the surface, with the vessel's tissue counted in. measured: 12.6; 5.7 and 19.0; 15.0 (our measurement of the same data set: twice the distance from the middle of the wall to the air, the vessel left out) */
  WALL: [12.6, 5.7, 19.0, 15.0] as number[],
  /** the thinnest wall the scan can show (um): about two voxels; a thinner wall falls below the threshold. Our estimate, not a measurement */
  LIMIT: 5,
  /** compartments of the air space in the larger cube: their number; for each cubic mm; their number with a finer and a coarser setting of the rule; across, as the widest ball that fits (um): the median and the quartiles. measured: 77; 39; 122 and 58; 197, 132 and 290 (our measurement of the same data set) */
  SPACES: [77, 39, 122, 58, 197, 132, 290] as number[],
  /** mouths between compartments in the larger cube: their number; across, as the circle of equal area (um): the median and the quartiles. measured: 74; 100, 62 and 202 (our measurement of the same data set; areas counted in faces of 4.9 um, so approximate) */
  MOUTHS: [74, 100, 62, 202] as number[],
  /** the mean straight path through air from wall to wall (um): four times the air volume over the surface. measured: 205 (our measurement of the same data set) */
  CHORD: 205,
  /** the duct: long (um); the widest ball that fits (um); its usual cross-section, as the circle of equal area (um); its volume (cubic mm); with the finer setting of the rule, its chambers: their number, the narrowest and the widest (um), and the openings between them, the narrowest and the widest (um). measured: 875; 316; 398; 0.108; 4 chambers of 248 to 316; openings of 312 to 388 (our measurement of the same data set) */
  DUCT: [875, 316, 398, 0.108, 4, 248, 316, 312, 388] as number[],
  /** the mouths through which the duct runs on into two further compartments, across (um). measured: 316 and 268 (our measurement of the same data set) */
  NEXT: [316, 268] as number[],
  /** compartments that open into the duct by a narrow mouth: their number; their mouths, the narrowest and the widest (um); the compartments across, the narrowest and the widest (um); of the two that are shown, the mouths (um) and the widths (um). measured: 4; 49 to 88; 249 to 417; 88 and 68; 249 and 311 (our measurement of the same data set) */
  SIDE: [4, 49, 88, 249, 417, 88, 68, 249, 311] as number[],
  /** the vessel: across (um), the median along its length, the values a tenth and nine tenths of its length lie under, and its widest place; from end to end inside the block (um); its share of the tissue of the block. measured: 83; 54 and 120; 140; 950; 28% (our measurement of the same data set: tissue at least 50 um thick in one connected piece) */
  VESSEL: [83, 54, 120, 140, 950, 0.28] as number[],
  /** share of the cut plane that passes through tissue. measured: 11% (our measurement of the same data set) */
  CUT: 0.11,
  /** figures the scan cannot give, as the drawn scene "Alveoli" states them, with its sources: alveoli in the two lungs (millions); their surface (square metres); an alveolus across (um); the barrier between air and blood (um); a capillary across (um); the anatomical dead space (mL). Not measured here */
  TEXT: [480, 70, 200, 0.5, 8, 150] as number[],
};

function lungblock(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of a real block of lung needs its file of real data');
  const { U } = L, lift = 1.2;
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 1) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  const G = (name: string, dx: number, dy: number, dz?: number) => { const geometry = fin(scan.get(name)!.clone()); return { geometry, label: far(geometry, dx, dy, dz) }; };
  const pct = (v: number) => `${Math.round(v * 100)}%`, um = (v: number) => `${v} µm`, side = Math.round(L.BLOCK[0]), drawn = 'the scene "Alveoli"';
  const litres = Math.round((L.TEXT[1] * 1e6) / L.SURFACE[0] / 1e5) / 10;
  const parts: MicroPart[] = [
    { id: 'micro-lb-walls', name: 'Alveolar walls (septa between the air spaces)', kind: `${um(L.WALL[0])} thick · ${L.SURFACE[0]} mm² of surface in each mm³`, cls: 'organ', color: [0.6, 0.42, 0.42], ...G('walls_cut', -0.5, 1, 0.3), open: true,
      clue: 'The thin partitions between one air sac and the next. Each has air on both of its faces and the capillaries inside it, so that a huge surface is packed into the chest and gas has only a very short way to go.',
      description: `The partitions between the air sacs, where gas is exchanged: about ${L.TEXT[0]} million alveoli in the two lungs, with a surface of some ${L.TEXT[1]} square metres. Oxygen diffuses from the air into the blood and carbon dioxide the other way, each down its own gradient of partial pressure. By Fick's law the rate of diffusion rises with the surface and with the difference in partial pressure and falls with the thickness of the barrier. So emphysema, in which walls break down and leave fewer, larger spaces with less surface, and fibrosis, in which the walls thicken, both impair gas exchange. Shown: the real walls of a block of human lung ${side} µm on a side, with the half toward you cut away so that you look into the air spaces. Every wall is shared by the two spaces on either side of it. Here they measure ${um(L.WALL[0])} thick (median): that is the whole wall with its capillaries inside, which the scan cannot tell from the rest, not the barrier of ${um(L.TEXT[3])}.` },
    { id: 'micro-lb-cut', name: 'Cut through the walls (not anatomy)', kind: `flat faces where the block was cut · ${pct(L.CUT)} of the cut is tissue`, cls: 'organ', color: [0.4, 0.26, 0.27], ...G('walls_cut_faces', 0.9, -0.5, 1),
      description: `Not a structure: the flat faces where the cut that opens the block, and the six sides of the block, pass through tissue. They show the walls in section: mostly lines ${L.WALL[1]} to ${L.WALL[2]} µm thick, with broad patches where the cut passes through the vessel or runs along a wall. Only ${pct(L.CUT)} of the cut plane is tissue; the rest is air space. Shown: the cut was made in the scan before the surfaces were made, so every surface is closed at it.` },
    { id: 'micro-lb-duct', name: 'Alveolar duct (cast of its air space)', kind: `${um(L.DUCT[0])} long · about ${um(L.DUCT[2])} across`, cls: 'organ', color: [0.22, 0.38, 0.62], ...G('airspace_duct', 0.6, 0.2, 1),
      clue: 'The last stretch of the airway. It has no wall of its own: air sacs open off it all the way round, so gas is exchanged along its whole length.',
      description: `The last branches of the airway: the respiratory bronchioles lead into alveolar ducts, and the ducts end blind in alveolar sacs. A duct has no wall of its own; alveoli open off it all round, and the free edges of their walls are all that marks its outline. With the respiratory bronchioles and the alveoli it belongs to the respiratory zone, where gas is exchanged; the air in the airways above, down to the terminal bronchiole, takes no part in gas exchange: the anatomical dead space, about ${L.TEXT[5]} mL. Shown: a cast of the air in one passage of the block, the half behind the cut: the compartment that a computed rule, not a label, picks out as having the most openings. Whole, it is ${um(L.DUCT[0])} long and about ${um(L.DUCT[2])} across, a row of ${L.DUCT[4]} chambers ${L.DUCT[5]} to ${L.DUCT[6]} µm wide joined by openings ${L.DUCT[7]} to ${L.DUCT[8]} µm wide. Take it away to look into the chambers: the shallow cups in their walls are its alveoli, which no rule could separate from it.` },
    { id: 'micro-lb-next', name: 'Duct continuing (the same passage beyond a wide opening)', kind: `through openings ${L.NEXT[0]} and ${L.NEXT[1]} µm across`, cls: 'organ', color: [0.18, 0.5, 0.52], ...G('airspace_duct_next', -1, 0.6, 1),
      clue: 'Where the same airway passage goes on past an opening as wide as itself, toward the blind sacs in which it ends.',
      description: `Not a separate structure: the passage going on. An alveolar duct leads on to further ducts or to alveolar sacs, each a cluster of alveoli round a common space. Shown: casts of two compartments into which the duct opens through a mouth as wide as the passage itself (${L.NEXT[0]} and ${L.NEXT[1]} µm), so that the rule counts them as the same channel; there is no wall between them and the duct, only the line the rule draws. Only the small parts of them that lie behind the cut and inside the block are drawn. Whether each is more duct or an alveolar sac the scan does not say.` },
    { id: 'micro-lb-side', name: 'Air spaces opening into the duct (through narrow mouths)', kind: `${L.SIDE[7]} and ${L.SIDE[8]} µm across · mouths ${L.SIDE[5]} and ${L.SIDE[6]} µm`, cls: 'organ', color: [0.42, 0.52, 0.22], ...G('airspace_side', 0.2, 1, -0.4),
      clue: 'Neighbouring chambers of air that reach the main passage only through holes much narrower than themselves.',
      description: `Chambers of air beside the duct that communicate with it through openings much narrower than themselves. In the lung every air space is joined to the airway, and neighbouring alveoli are also joined by small pores in the wall they share (the pores of Kohn), through which air can pass sideways. Shown: casts of two of the ${L.SIDE[0]} compartments that the rule finds opening into the duct by narrow mouths (${L.SIDE[1]} to ${L.SIDE[2]} µm, against chambers ${L.SIDE[3]} to ${L.SIDE[4]} µm across): the parts of them behind the cut and inside the block, which lie behind and above the duct. They are as large as the duct's own chambers and each has other openings too, so they are neighbouring air spaces, perhaps of another duct or sac, rather than single alveoli of this one. The scan cannot show the pores of Kohn, and some of the narrow mouths may be gaps where a wall is too thin for it.` },
    { id: 'micro-lb-vessel', name: 'Small pulmonary vessel (artery or vein, not told apart)', kind: `about ${um(L.VESSEL[0])} across · ${um(L.VESSEL[3])} at its widest`, cls: 'organ', color: [0.6, 0.14, 0.12], ...G('vessel', -0.6, -1, 0.6),
      clue: 'It carries blood between the heart and the capillary net in the partitions of the air sacs. If it comes from the right ventricle, the blood in it is poor in oxygen; if it leads to the left atrium, rich.',
      description: `One of the vessels that carry blood to and from the capillaries in the alveolar walls. A branch of the pulmonary artery carries oxygen-poor blood from the right ventricle (it is an artery because it leaves the heart); a tributary of the pulmonary veins carries the freshly oxygenated blood away, towards the left atrium. Unlike systemic arterioles, pulmonary arterioles constrict where oxygen is low, sending blood away from poorly ventilated alveoli so that ventilation and perfusion stay matched. Shown: a real vessel with a branch, running through the walls of the block, behind the cut: typically ${um(L.VESSEL[0])} across (${L.VESSEL[1]} to ${L.VESSEL[2]} µm along most of its length), far wider than a capillary (${um(L.TEXT[4])}). It was found by a rule, not a label: tissue at least 50 µm thick in one long connected piece. The scan does not separate its hollow from its wall, and does not tell an artery from a vein.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString('en')} times life size. The block is a cube ${side} µm on a side (${L.BLOCK[2]} mm³) and the half toward you is cut away: you see ${side} by ${side} µm of cut face and ${Math.round(side / 2)} µm of depth behind it. The measurements were made in a larger cube round it, ${L.BLOCK[3]} mm on a side.`,
    `Real: human. One donor, a woman of ${L.AGE} (Human Organ Atlas, open data): the lower lobe of the left lung, for which the record lists no disease (it is not a COVID-19 lung), imaged with synchrotron X-rays at ${um(L.BLOCK[1])} detail. At her age the air spaces are larger than a young adult's, and the walls measure thicker than textbook values: do not take these sizes as typical of a young lung.`,
    `The lung was fixed in formalin, then filled with 70% ethanol and imaged in it: the air spaces here held alcohol, not air. Fixing and alcohol shrink tissue by an amount that is not recorded.`,
    `Computed, not labelled: nobody marked anything in this scan. Tissue is every place brighter than one threshold. The air space was divided by a rule (a watershed on the distance to the nearest wall) into ${L.SPACES[0]} compartments in the larger cube; a finer or a coarser setting gives ${L.SPACES[2]} or ${L.SPACES[3]}. "Duct", "duct continuing" and "air spaces opening into the duct" are names given to what that rule finds. The small holes in the thinnest walls are probably gaps of the method (a wall under about ${um(L.LIMIT)} falls below the threshold), not pores.`,
    `Measured: ${pct(L.AIR[0])} of the volume is air space and ${pct(L.AIR[1])} tissue. Wall surface: ${L.SURFACE[0]} mm² in each mm³; the whole block, ${L.BLOCK[2]} mm³, holds ${L.SURFACE[1]} mm² of it, twice the area of its own six faces (${L.SURFACE[2]} mm²), and at that rate about ${litres} litres of such tissue would hold the ${L.TEXT[1]} square metres of the two lungs. Walls: ${um(L.WALL[0])} thick (median; 5% of the wall is under ${L.WALL[1]} and 5% over ${L.WALL[2]} µm). Compartments: ${um(L.SPACES[4])} across (the widest ball that fits; median, with half of them between ${L.SPACES[5]} and ${L.SPACES[6]} µm; the textbook alveolus is about ${um(L.TEXT[2])}). Mouths between them: ${um(L.MOUTHS[1])} across (median; half between ${L.MOUTHS[2]} and ${L.MOUTHS[3]} µm). A straight line through the air meets a wall every ${um(L.CHORD)} on average.`,
    `Not in the data, so not shown: the capillaries inside the walls, the type I and type II cells, macrophages, surfactant, the barrier between air and blood (${um(L.TEXT[3])}, a fifth of a voxel), the elastic fibres, and the respiratory bronchiole with its smooth muscle, which lies outside this block. They are drawn in ${drawn}.`,
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'lungblock', title: 'Lung: a real block of alveoli', view: [0.22, 0.16, 1], organ: ['Lungs and airway'], study: ['respiratory'], build: lungblock,
  names: ["Alveolar walls (septa between the air spaces)", "Cut through the walls (not anatomy)", "Alveolar duct (cast of its air space)", "Duct continuing (the same passage beyond a wide opening)", "Air spaces opening into the duct (through narrow mouths)", "Small pulmonary vessel (artery or vein, not told apart)"],
  of: () => false,
  blurb: 'Three quarters of a millimetre of a real human lung, from synchrotron X-ray tomography: the thin shared walls of the air spaces cut open, casts of an alveolar duct and the spaces that open into it, and a small blood vessel.',
};
