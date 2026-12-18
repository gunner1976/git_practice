import * as THREE from 'three';
import { type MicroPart, type MicroScene, type Motion, type Track, type Vec3, type Key } from './kit.ts';

/**
 * Mitosis in a real cell: one living HeLa cell (a human cancer cell line) followed through division by confocal
 * microscopy, from the open Image Data Resource study idr0052 (Walther et al. 2018, J Cell Biol; CC BY 4.0). The
 * study's software marked the stained DNA and the cell in each of 40 stacks taken 90 s apart;
 * pipeline/scans/mitosis/build.py makes a surface of both marks at six of those moments and sets the six side by side
 * (each moved, none turned on its own; the whole series is turned once). Nothing is modelled by hand. In micrometres, then enlarged by one factor.
 */
const X = {
  /** metres of the scene per micrometre: 7,000 times life size */
  U: 0.007,
  /** how far each moment is moved along its row from the one before (um); the one turn given to the whole series about the microscope's axis so that the division axis is upright (degrees); how far the second row of three is set below the first (um; the file holds the six in one row, and the scene moves the last three down and back so that they fit a tall screen). A drawing choice */
  ROW: [26, 15, 54] as [number, number, number],
  /** a voxel in the plane and in depth (um); seconds between stacks; stacks; slices in a stack; the field and the depth covered (um). measured: 0.2516 by 0.2516 by 0.75 um; 90 s; 40; 31; 64.4 um and 23.25 um (the header of every file, which agrees with the study's own description; Image Data Resource idr0052, Walther et al. 2018; https://doi.org/10.17867/10000123) */
  VOXEL: [0.25, 0.75, 90, 40, 31, 64.4, 23.25] as number[],
  /** minutes from the first stack of the six moments shown (stacks 1, 6, 14, 20, 24 and 40). measured: 0, 7.5, 19.5, 28.5, 34.5 and 58.5 min (our measurement of Image Data Resource idr0052, cell0004_R0018 of experiment 160515_SMC4gfpz82z68_MitoSys1; https://doi.org/10.17867/10000123) */
  TIMES: [0, 7.5, 19.5, 28.5, 34.5, 58.5] as number[],
  /** height above the glass (um) at which each of the six cells is cut open: the level of the middle of its chromatin. A drawing choice */
  CUT: [7.7, 9.1, 8.8, 9.7, 8.5, 6.1] as number[],
  /** the cell seen from above: long, across and high (um) at the start, at 7.5 min, on average while the plate stood, and at the end. measured: 37.7 by 18.4 by 14.3; 22.7 by 20.5 by 17.3; 21.5 by 20.9 by at least 19.0 (the mark ends flat at its top); 46.4 by 20.5 by 12.8 (our measurement of the same cell) */
  CELL: [37.7, 18.4, 14.3, 22.7, 20.5, 17.3, 21.5, 20.9, 19.0, 46.4, 20.5, 12.8] as number[],
  /** the cell's volume through the hour (cubic um): mean, least, most; and the ball of that volume across (um). measured: 4,836; 4,576 to 5,069; 21.0 (our measurement of the same cell, 40 stacks) */
  VOLUME: [4836, 4576, 5069, 21.0] as number[],
  /** the marked chromatin region (cubic um): at the start, at 1.5 min, at 7.5 min, on average while the plate stood, at its least after the sets parted (at 31.5 min), at the end. measured: 1,425; 1,675; 893; 735; 633; 1,457 (our measurement of the same cell) */
  CHROMATIN: [1425, 1675, 893, 735, 633, 1457] as number[],
  /** the nucleus at the start, and the lump at 7.5 min: the extent holding 95% of the marked voxels along its three main axes (um). measured: 15.0 by 11.8 by 8.6; 12.6 by 11.5 by 9.2 (our measurement of the same cell) */
  LUMP: [15.0, 11.8, 8.6, 12.6, 11.5, 9.2] as number[],
  /** the plate: in the stack shown, wide, high and thick (um); over the six stacks in which it stood, the range of its width and of its thickness; the minutes of the first and last of them. measured: 14.1 by 12.7 by 4.6; 13.3 to 14.3 and 4.6 to 5.3; 18.0 and 25.5 min (our measurement of the same cell; "a plate" is a single mass whose spread along its thin axis is within 15% of the least of the series) */
  PLATE: [14.1, 12.7, 4.6, 13.3, 14.3, 4.6, 5.3, 18.0, 25.5] as number[],
  /** the angle, in the plane of the glass, between the line square to the plate at 19.5 min and the mean line along which the two sets part from 28.5 to 34.5 min (degrees). measured: 11 (63.8 against 75.2 degrees in the stack; our measurement of the same cell) */
  SKEW: 11,
  /** the two chromatin masses, centre to centre (um), at 28.5, 30.0, 31.5, 34.5 and 58.5 min; the volume of each at 28.5 and at 34.5 min (cubic um). measured: 12.1, 14.2, 15.5, 16.8 and 22.6; 448 and 431; 353 and 336 (our measurement of the same cell) */
  APART: [12.1, 14.2, 15.5, 16.8, 22.6, 448, 431, 353, 336] as number[],
  /** how fast the two masses part (um a minute): from the last plate (25.5 min) to the first stack with two masses (28.5 min); in each of the next three steps of 1.5 min. measured: 4.0; 1.4, 0.9 and 0.5 (our measurement of the same cell; the full extent of the chromatin along the division axis grows by 4.0 and then 3.0 um a minute over the same three minutes) */
  SPEED: [4.0, 1.4, 0.9, 0.5] as number[],
  /** minutes: when the single mass was first thick again (the sets parting); the first stack with two marked masses; the furrow first clear; the furrow deep. measured: 27.0; 28.5; 33.0; 34.5, each known only to the 1.5 min between stacks (our measurement of the same cell) */
  WHEN: [27.0, 28.5, 33.0, 34.5] as number[],
  /** the waist: the least cross-section of the cell between the two masses as a share of the cross-sections on either side, at 31.5, 33.0 and 34.5 min; its area then and at the end (square um) and the circle of that area across (um). measured: 0.97, 0.73 and 0.38; 88 and 101 square um; 10.6 and 11.3 um (our measurement of the same cell, in slabs 0.5 um thick across the division axis) */
  WAIST: [0.97, 0.73, 0.38, 88, 101, 10.6, 11.3] as number[],
  /** at the end: the two nuclei (cubic um); the two halves of the outline, divided at the waist (cubic um). measured: 726 and 732; 2,395 and 2,627 (our measurement of the same cell) */
  DAUGHTERS: [726, 732, 2395, 2627] as number[],
  /** the blur given to the marks before a surface is made, in the plane for the chromatin and for the cell, and in depth (um); the most it changes a volume. A drawing choice */
  BLUR: [0.3, 0.5, 0.75, 0.04] as number[],
  /** copies of most chromosomes in a HeLa cell, where a normal human cell has two (46 chromosomes). measured: by read depth most loci are present in three copies; chromosome painting of 12 metaphase spreads of HeLa Kyoto found a hypotriploid karyotype (Landry et al. 2013, G3 3:1213; https://doi.org/10.1534/g3.113.005777) */
  COPIES: 3,
};

function mitosisreal(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of a real cell dividing needs its file of real data');
  const { U } = X, lift = 1.2, T = X.TIMES;
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 1) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  /** a node of the file, set in its row: the last three moments go under the first three (moved whole, not turned or resized) */
  const node = (name: string) => { const g = scan.get(name)!.clone(), t = +name.slice(-1); if (t >= 3) g.translate(-3 * X.ROW[0], -X.ROW[2], 0); return g; };
  const G = (name: string, dx: number, dy: number, dz?: number) => { const geometry = fin(node(name)); return { geometry, label: far(geometry, dx, dy, dz) }; };
  /** the same node at all six moments, joined into one part */
  const all = (name: string) => {
    const pos: number[] = [], idx: number[] = [];
    for (let t = 0; t < T.length; t++) { const g = node(`${name}_t${t}`), p = g.attributes.position, base = pos.length / 3; for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i)); if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) idx.push(base + i); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); return fin(o);
  };
  const wall = all('cell'), face = all('cellcut');
  const k = (v: number) => v.toLocaleString('en'), um = (v: number) => `${v} µm`, min = (v: number) => `${v} min`, drawn = 'the scene "Mitosis"';
  const [nucleus0, , lump, , least] = X.CHROMATIN;
  const parts: MicroPart[] = [
    { id: 'micro-mr-pro', name: 'Prophase: chromatin condensing in the nucleus', kind: `${min(T[0])} · the nucleus, ${X.LUMP[0]} by ${X.LUMP[1]} µm`, cls: 'organ', color: [0.34, 0.32, 0.62], ...G('chromatin_t0', -0.3, 1, 0.6),
      clue: 'The opening stage of division. The DNA, copied beforehand, packs itself into short thick threads while the envelope round it is still whole, and the two centrosomes move to opposite sides.',
      description: `The first stage of mitosis. In interphase the DNA is spread through the nucleus as chromatin, and it is copied there, in S phase. For division each chromosome condenses into two identical sister chromatids joined at the centromere. The centrosome is copied in interphase; in prophase the two move to opposite sides of the nucleus and become the poles of the spindle. Shown: the first stack of the series (${min(T[0])}), taken when the microscope's software recognised a cell in prophase. The marked region is still the whole nucleus, ${X.LUMP[0]} by ${X.LUMP[1]} µm across and about ${Math.round(X.LUMP[2])} µm through (each the extent that holds 95% of the marked voxels; its outermost points span 18.4 by 14.8 by 12.5 µm) and ${k(nucleus0)} µm³, in a cell that still lies spread on the glass, ${Math.round(X.CELL[0])} µm long. The condensing threads inside it are too fine for this microscope to mark one by one, and the envelope and the centrosomes are not in the data: they are drawn in ${drawn}.` },
    { id: 'micro-mr-prometa', name: 'Prometaphase: chromosomes free of the nucleus', kind: `${min(T[1])} · a ragged lump, ${Math.round(X.LUMP[3])} µm across`, cls: 'organ', color: [0.46, 0.26, 0.6], ...G('chromatin_t1', 0.2, 1, 0.6),
      clue: 'The stage that starts when the envelope round the DNA breaks up. The fibres of the spindle can now reach the packed DNA, catch each piece at its waist and begin to move it towards the middle of the cell.',
      description: `The stage between prophase and metaphase. The nuclear envelope breaks up at the end of prophase (and the nucleolus disappears), letting the spindle reach the chromosomes. Spindle microtubules attach to the kinetochore at each chromatid's centromere, and the chromosomes are moved towards the equator of the cell. Shown: ${min(T[1])}. The marked region has shrunk from the whole nucleus (${k(nucleus0)} µm³) to a ragged lump of ${lump} µm³, ${X.LUMP[3]} by ${X.LUMP[4]} µm across (the extent that holds 95% of the marked voxels; its outermost points span about 16 µm), and the cell has drawn itself up almost into a ball (${X.CELL[3]} by ${X.CELL[4]} µm, ${um(X.CELL[5])} high). The stage is judged from that shape and from the time: the envelope is not in the data, so the moment it broke up cannot be read from them.` },
    { id: 'micro-mr-meta', name: 'Metaphase: chromosomes at the plate', kind: `${min(T[2])} · ${um(X.PLATE[0])} wide, ${um(X.PLATE[2])} thick`, cls: 'organ', color: [0.58, 0.2, 0.5], ...G('chromatin_t2', 0.5, 1, 0.5),
      clue: 'The stage at which every packed piece of DNA sits on the equator of the cell, held from both ends of the spindle. A checkpoint keeps the cell waiting here until all of them are attached.',
      description: `The chromosomes line up on the equator, each attached by its kinetochores to both poles. A checkpoint holds the cell in metaphase until every chromosome is attached to both poles. Drugs that stop microtubules forming or shortening (colchicine, the vinca drugs, taxol) stop division before anaphase, because that checkpoint is never satisfied (with no microtubules the plate does not even form), which is why some are used against cancer. Shown: ${min(T[2])}, the thinnest plate of the series: a slab ${um(X.PLATE[0])} wide, ${um(X.PLATE[1])} high and ${um(X.PLATE[2])} thick (each the extent that holds 95% of the marked voxels, so a little less than edge to edge), standing on its edge so that you see it as a bar, in a cell that is now a ball ${Math.round(X.VOLUME[3])} µm across. The bar is not quite level: it lay about ${X.SKEW}° off square to the line along which the two sets later parted. A plate stood from ${min(X.PLATE[7])} to ${min(X.PLATE[8])}. It is one mass because the microscope cannot separate the chromosomes: its slices are ${um(X.VOXEL[1])} apart, about the width of one chromatid, and the software marked the stained region as a whole, blur included, so the mark is larger than the chromosomes themselves.` },
    { id: 'micro-mr-ana', name: 'Anaphase: the two sets moving apart', kind: `${min(T[3])} · ${um(X.APART[0])} apart`, cls: 'organ', color: [0.62, 0.24, 0.3], ...G('chromatin_t3', 0.3, 1, 0.5),
      clue: 'The stage in which the two identical copies of each packed piece of DNA let go of each other and are drawn to opposite ends of the cell by the shortening fibres of the spindle.',
      description: `The sister chromatids separate and move to opposite poles. Some spindle microtubules attach to the kinetochore at each chromatid's centromere and, by shortening, pull the sisters to opposite poles; others overlap in the middle and push the poles apart. Each daughter gets a full set (in a normal cell, a full diploid set): mitosis makes two genetically identical cells. Shown: ${min(T[3])}, the first stack in which two separate masses are marked, ${um(X.APART[0])} apart centre to centre (${X.APART[5]} and ${X.APART[6]} µm³). Three minutes earlier there was one plate, so the sets parted at about ${X.SPEED[0]} µm a minute, each moving at half of that; over the next stacks they slowed to ${X.SPEED[1]}, ${X.SPEED[2]} and ${X.SPEED[3]} µm a minute. The cell has no furrow yet. The spindle that does the pulling is not in the data: it is drawn in ${drawn}.` },
    { id: 'micro-mr-telo', name: 'Telophase: a set at each pole', kind: `${min(T[4])} · ${um(X.APART[3])} apart · furrow deep`, cls: 'organ', color: [0.62, 0.4, 0.16], ...G('chromatin_t4', 0.3, 1, 0.5),
      clue: 'The last stage: at each end of the cell the DNA begins to loosen again and a new envelope forms round it, while a tightening ring pinches the cell in at its waist.',
      description: `The chromosomes have reached the poles and begin to decondense, and the nuclear envelope re-forms round each set. Cytokinesis: a ring of actin filaments and myosin under the membrane at the equator tightens, forming the cleavage furrow and dividing the cytoplasm. It begins in late anaphase and ends after telophase. (Plant cells build a plate instead.) Shown: ${min(T[4])}: two compact masses ${um(X.APART[3])} apart (${X.APART[7]} and ${X.APART[8]} µm³); the marked chromatin was at its least, ${least} µm³ in all, at 31.5 min, and has begun to swell again. The furrow was first clear at ${min(X.WHEN[2])}, six to seven and a half minutes after the sets began to part (between 25.5 and 27 min); here the waist of the cell is down to ${Math.round(X.WAIST[2] * 100)}% of the cross-section on either side. The ring and the new envelopes are not in the data, only the furrow and the masses.` },
    { id: 'micro-mr-daughters', name: 'Daughter nuclei (two new cells)', kind: `${min(T[5])} · ${X.DAUGHTERS[0]} and ${X.DAUGHTERS[1]} µm³`, cls: 'organ', color: [0.3, 0.46, 0.56], ...G('chromatin_t5', 0.3, 1, 0.5),
      clue: 'What division leaves behind: two membrane-wrapped stores of DNA, each holding the same full set of genes, one for each new cell, each of which now goes back into G1.',
      description: `The result of mitosis: two nuclei with the same chromosomes, in two cells that return to interphase (G1). The chromosomes decondense to chromatin again. Mitosis makes two genetically identical cells. (Meiosis, in the gonads only, divides twice and halves the number.) Shown: ${min(T[5])}, the last stack: two nuclei of ${X.DAUGHTERS[0]} and ${X.DAUGHTERS[1]} µm³, ${um(X.APART[4])} apart, each about half the ${k(nucleus0)} µm³ of the nucleus at the start, in cells that have spread out on the glass again. As a cancer cell line, HeLa does not have the normal 46 chromosomes: it carries about ${X.COPIES} copies of most of them.` },
    { id: 'micro-mr-cell', name: 'Cell membrane (the outline of the cell)', kind: `a ball ${Math.round(X.VOLUME[3])} µm across in metaphase · cut open`, cls: 'organ', color: [0.4, 0.55, 0.62], geometry: wall, label: far(wall, -1, 0.6, 0.3), open: true,
      clue: 'The boundary of the cell. A cell that lies flat on a surface draws itself up into a ball to divide; later a ring of actin and myosin just under this boundary pinches it in at the waist.',
      description: `The cell rounds up to divide. The cell cycle: G1 (growth), S (the DNA is copied), G2 (more growth, and a check that the copy is sound), then M: mitosis and cytokinesis. G1, S and G2 together are interphase, where the cell spends most of its life. Checkpoints, run by cyclins and their kinases, guard each step; p53 halts the cycle if the DNA is damaged. Cancer is the loss of these controls. Shown: the real outline of the cell at the six moments, each cut open at the level of the middle of its chromatin (${Math.min(...X.CUT)} to ${Math.max(...X.CUT)} µm above the glass) so that you can look in. At the start it lay spread on the glass, ${X.CELL[0]} by ${X.CELL[1]} µm and ${um(X.CELL[2])} high; by ${min(T[1])} it was a ball about ${Math.round(X.VOLUME[3])} µm across of the same volume (about ${k(Math.round(X.VOLUME[0] / 100) * 100)} µm³ throughout); then it lengthened, pinched in, and after an hour its two halves (${k(X.DAUGHTERS[2])} and ${k(X.DAUGHTERS[3])} µm³) had spread out again. The outline is the border of the space reached by a dye in the fluid round the cell, so it could not show a membrane between two daughter cells that lie against each other; the software also treats both daughters as one cell and smooths its mark, which is shallower than the real furrow: at the end it is still one piece with a waist about ${Math.round(X.WAIST[6])} µm across, and the data do not say whether the two cells have separated.` },
    { id: 'micro-mr-cut', name: 'Cytoplasm (where each cell is cut open)', kind: 'flat cut faces · the spindle is not in the data', cls: 'organ', color: [0.24, 0.33, 0.38], geometry: face, label: far(face, 1, -0.4, 1),
      clue: 'Everything between the DNA and the boundary of the cell: fluid, organelles and, during division, the spindle. It is shared out between the two new cells when the ring pinches through.',
      description: `All of the cell outside the nucleus. In mitosis it holds the mitotic spindle: microtubules growing from the two centrosomes. The organelles in it are shared out between the daughters, and cytokinesis divides it. Shown: flat faces, not a structure: where the top of each cell was taken away, the cut passes through the cytoplasm, and the chromatin stands up out of it. Only the DNA and the outline of the cell were marked in these data, so the faces are blank: the spindle, the centrosomes, the kinetochores and the nuclear envelope are not in the data; all but the kinetochores are drawn in ${drawn}.` },
  ];
  const facts = [
    `Scale: ${k(Math.round(U * 1e6))} times life size. One cell six times, in two rows of three read left to right, top row first: at ${T.slice(0, 5).join(', ')} and ${T[5]} minutes. You look down the microscope's axis on to the glass the cell grew on. Each cell lies where it lay in the microscope's field, moved ${um(X.ROW[0])} further along than the one before (and the last three set ${um(X.ROW[2])} lower, as a second row); none is turned or resized on its own, though the whole series is turned once, by ${X.ROW[1]}°, so that the division axis is upright.`,
    `Real: a HeLa cell (a human cancer cell line) growing in a dish, alive, imaged every ${X.VOXEL[2]} s for an hour by a confocal microscope (Walther and others 2018, Journal of Cell Biology; Image Data Resource idr0052, open data). Its DNA carried a fluorescent label, and a fluorescent dye in the fluid round the cells left the cell itself dark; one of its proteins (SMC4, part of condensin) had also been given a fluorescent tag by gene editing, which is not used here. The study's software marked the DNA and the cell in each of the ${X.VOXEL[3]} stacks; the surfaces here are made from those marks at six of them, and nothing is modelled by hand.`,
    `The chromosomes appear as one mass because the microscope cannot separate them: a voxel is ${um(X.VOXEL[0])} in the plane of the glass but the slices are ${um(X.VOXEL[1])} apart, about the width of one chromatid, and the mark takes in the stained region as a whole, blur included. So the volumes of chromatin given here are those of the marked region, larger than the chromosomes themselves, and no chromosome, chromatid or centromere can be seen.`,
    `Changed: the marks were blurred slightly (${X.BLUR[0]} µm in the plane for the chromatin, ${X.BLUR[1]} µm for the cell, ${X.BLUR[2]} µm in depth) to take away the steps of the voxels, which alters their volumes by up to ${Math.round(X.BLUR[3] * 100)}%, and the surfaces were thinned to about 100,000 triangles. Each cell is cut open from above, at the level of the middle of its chromatin, and the cut is closed by a flat face.`,
    `Automatic: the marks were made by the study's software. The paper on that software (Cai and others 2018, Nature) says the marks were looked over by eye and that cells with a few badly marked stacks were run again with other settings; neither paper says that any mark was redrawn by hand. Checked here against the images at seven moments: they follow them, but at ${min(X.WHEN[0])} the images already show two sets of chromosomes where the mark is still one piece, and the marked outline is smoother than the furrow in the images. The marked outline also ends in a flat top, so the rounded cell was probably a little taller than its mark.`,
    `Measured in this cell (each time known only to the 1.5 minutes between stacks): the series starts at 0 with the cell already in prophase (the judgement of the microscope's software, not a measured beginning); a plate from ${X.PLATE[7]} to ${X.PLATE[8]} min, ${X.PLATE[3]} to ${X.PLATE[4]} µm wide and ${X.PLATE[5]} to ${X.PLATE[6]} µm thick; the sets parting by ${min(X.WHEN[0])}, about nine minutes after the plate first stood, at about ${X.SPEED[0]} µm a minute (the distance between the centres of the two masses, averaged over the three minutes from the last plate to the first two masses); two masses by ${min(X.WHEN[1])}; a furrow by ${min(X.WHEN[2])}, deep by ${min(X.WHEN[3])}; two nuclei ${um(X.APART[4])} apart at ${min(T[5])}. This is one cell of one cancer cell line: other cells keep other times and sizes (this nucleus, with about three copies of most chromosomes, already copied, is much larger than the 9 µm nucleus of the drawn scene).`,
    `Not in the data, so not shown: the spindle, the centrosomes, the kinetochores, the nuclear envelope, the contractile ring and the single chromosomes. All of these but the kinetochores are drawn in ${drawn}, which also shows interphase but has no separate prometaphase (its prophase cell is drawn late, with the envelope already in pieces); this series begins in prophase.`,
  ];
  return { parts, facts };
}

/**
 * Mitosis, as motion: the six real moments of the scene shown one after another in one place, as the microscope saw
 * them. Every frame is recorded data, so the motion is labelled 'recorded'; nothing is drawn between the frames.
 */
const LAPSE = {
  /** the share of the playing time given to the opening view (the six moments side by side, as the scene is built) before the recording plays. A drawing choice */
  OPENING_DRAWN: 0.1,
  /** how long the last of the six moments is held, minutes of the recording's own time. A drawing choice */
  HOLD_LAST_DRAWN: 6.5,
  /** how long the whole plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 24,
  /** where each moment's cell stands in the scene, as two corners (um): three in the upper row, three in the lower. measured: our measurement of the file's meshes (micro-mitosisreal.glb), which leaves at least 5 um between one cell and the next */
  ROOMS: [[-76, -52], [-52, -25.5], [-25.5, 0], [-76, -51.3], [-51.3, -27], [-27, 0]] as [number, number][],
};
function timeLapse(): Motion {
  const T = X.TIMES, open = LAPSE.OPENING_DRAWN, total = T[5] + LAPSE.HOLD_LAST_DRAWN, on = T.map((m) => open + (1 - open) * (m / total));
  /** the move that puts moment k back where the cell lay under the microscope when the first was taken: the scene sets the six side by side, ROW[0] apart, and the last three a row lower */
  const back = (k: number): Vec3 => [-(k % 3) * X.ROW[0], k >= 3 ? X.ROW[2] : 0, 0];
  const room = (k: number): [Vec3, Vec3] => [[LAPSE.ROOMS[k][0], k < 3 ? -26 : -80, -12], [LAPSE.ROOMS[k][1], k < 3 ? 20 : -26, 12]];
  /** moment k: as built for the opening view, then put back in its place under the microscope and drawn only from its own time to the next */
  const frame = (part: string, k: number, piece = false): Track => {
    const keys: Key[] = [{ at: 0, pos: [0, 0, 0], show: true }, { at: open, pos: back(k), ease: 'step', show: k === 0 }];
    if (k > 0) keys.push({ at: on[k], show: true });
    if (k < 5) keys.push({ at: on[k + 1], show: false });
    return piece ? { kind: 'keys', part, within: room(k), keys } : { kind: 'keys', part, keys };
  };
  const stages = ['Prophase: chromatin condensing in the nucleus', 'Prometaphase: chromosomes free of the nucleus', 'Metaphase: chromosomes at the plate', 'Anaphase: the two sets moving apart', 'Telophase: a set at each pole', 'Daughter nuclei (two new cells)'];
  const here: [Vec3, Vec3] = [[-80, -25, -10], [-50, 24, 10]], min = (v: number) => `${v} min`;
  const perMin = ((1 - open) * LAPSE.SHOWN_DRAWN) / total;
  return {
    kind: 'recorded', seconds: total * 60, shown: LAPSE.SHOWN_DRAWN, loop: false, span: 'An hour in the life of one cell', uneven: true,
    units: { per: X.U, origin: [0, 1.2, 0] },
    note: `Recorded: each of the six shapes is the real cell and its real chromosomes at one moment, ${T.map((m) => m).join(', ')} minutes from the first picture (Walther and others 2018, Image Data Resource idr0052). The microscope took 40 pictures, ${X.VOXEL[2]} s apart; only these six are in the scene, so 34 are missing and the picture jumps from one to the next: nothing between them is drawn or smoothed. For the moving part each shape is put back where it lay under the microscope (the scene sets them side by side), so the drift of the cell from frame to frame is real too.`,
    scale: `After the opening view the six pictures follow at their real spacing (${T.map((m) => m).join(', ')} minutes), a minute of the recording to ${perMin.toFixed(2)} s; each is held until the next was taken, and the last for ${LAPSE.HOLD_LAST_DRAWN} minutes' worth.`,
    phases: [
      { at: 0, name: 'Six moments of one cell',
        text: 'The scene as it is built: one living human cell at six moments of the same division, set side by side. Play on to see them in order where the cell actually lay, as a time-lapse of six frames.' },
      { at: on[0] + 1e-6, name: `Prophase (${min(T[0])})`, frame: here,
        text: `The chromatin is condensing into chromosomes inside the nucleus, which still has its envelope: the mass is as large as the nucleus, ${X.LUMP[0]} by ${X.LUMP[1]} µm. The DNA was copied earlier, in S phase, so each chromosome is two sister chromatids. Outside the nucleus the two centrosomes are moving apart and the spindle is forming; neither is in this data.` },
      { at: on[1], name: `Prometaphase (${min(T[1])})`, frame: here,
        text: `The nuclear envelope has broken down and the chromosomes lie free in the cell as one ragged lump about ${Math.round(X.LUMP[3])} µm across. Spindle microtubules attach to the kinetochore of each chromatid and pull the chromosomes to and fro. The cell has drawn itself up almost into a ball, as a dividing cell does, though it stays tethered to the dish.` },
      { at: on[2], name: `Metaphase (${min(T[2])})`, frame: here,
        text: `The chromosomes are lined up across the middle of the cell on the metaphase plate, here ${X.PLATE[0]} µm wide and only ${X.PLATE[2]} µm thick, each attached to both poles. The cell waits here until every chromosome is attached (the spindle checkpoint): in this cell the plate stood for several frames.` },
      { at: on[3], name: `Anaphase (${min(T[3])})`, frame: here,
        text: `All at once the sister chromatids separate, and each, now a chromosome in its own right, is pulled to its pole. In this frame the two sets are already ${X.APART[0]} µm apart. Anaphase is the shortest stage: 1.5 minutes earlier the software still marked one mass, though the images then already showed the two sets parting.` },
      { at: on[4], name: `Telophase and cytokinesis (${min(T[4])})`, frame: here,
        text: `A set of chromosomes at each pole, ${X.APART[3]} µm apart; a nuclear envelope re-forms round each and the chromosomes begin to loosen. A ring of actin and myosin is pinching the cell in two between them (cytokinesis): look at the waist of the outline.` },
      { at: on[5], name: `Two daughter cells (${min(T[5])})`, frame: here,
        text: `Two cells, each with a nucleus (${X.DAUGHTERS[0]} and ${X.DAUGHTERS[1]} µm³) holding a full copy of the genome, flattening onto the dish again. Each daughter is genetically identical to the parent, has about half its volume, and enters interphase (G1).` },
    ],
    tracks: [
      ...stages.map((s, k) => frame(s, k)),
      ...stages.map((_, k) => frame('Cell membrane (the outline of the cell)', k, true)),
      ...stages.map((_, k) => frame('Cytoplasm (where each cell is cut open)', k, true)),
    ],
  };
}

export const scene: MicroScene = {
  key: 'mitosisreal', title: 'Mitosis: a real cell dividing', view: [0.1, 0.25, 1], build: mitosisreal, motion: timeLapse(),
  names: ["Prophase: chromatin condensing in the nucleus", "Prometaphase: chromosomes free of the nucleus", "Metaphase: chromosomes at the plate", "Anaphase: the two sets moving apart", "Telophase: a set at each pole", "Daughter nuclei (two new cells)", "Cell membrane (the outline of the cell)", "Cytoplasm (where each cell is cut open)"],
  of: () => false,
  blurb: 'One living human cell followed under the microscope for an hour, at six moments: its DNA gathers into a plate, parts into two sets, and the cell pinches in to make two.',
};
