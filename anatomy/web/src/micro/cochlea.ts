import * as THREE from 'three';
import { merge, stick, V, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * A real cochlea, whole: the inner hair cells and the nerve cell bodies of the spiral ganglion that software marked (it misses some) in the right cochlea of
 * one MOUSE (sample M_02R of CochleaNet, BioImage Archive S-BIAD4285; CC BY 4.0; Roos et al., bioRxiv 2025 and Molecular
 * Therapy 2026). The cochlea was decalcified, stained whole, made transparent and imaged by light-sheet microscopy at
 * 0.38 um; trained software then marked each cell, and nobody corrected it. pipeline/scans/cochlea/build.py picks the
 * row and the ganglion out of those marks, measures them and makes the meshes; nothing is modelled except the axis.
 * In micrometres, then enlarged by one factor.
 */
const K = {
  /** metres of the scene per micrometre: 800 times life size */
  U: 0.0008,
  /** the animal's age in days; the size of a voxel (um). measured: 52 days, a wild-type mouse, right cochlea, sex not recorded; 0.38 um in all three axes (the record of BioImage Archive S-BIAD4285, CochleaNet; https://doi.org/10.6019/S-BIAD4285) */
  SPECIMEN: [52, 0.38] as [number, number],
  /** inner hair cells: marks in the file; marks of at least 5,000 voxels; cells in the row; cells in its basal, middle and apical thirds. measured: 682; 649; 635; 213, 222 and 200 (our measurement of BioImage Archive S-BIAD4285, file M_IHC.ome.zarr.zip; https://doi.org/10.6019/S-BIAD4285) */
  IHC: [682, 649, 635, 213, 222, 200] as number[],
  /** the row of inner hair cells: length along its centre line (um); turns about its axis; distance from the axis at the apical end and where it is greatest (um); rise along the axis (um). measured: 5,241 (5,165 to 5,276 with other settings of the smoothing); 1.77; 236 and 561; 1,081 (our measurement of the same data set) */
  ROW: [5241, 1.77, 236, 561, 1081] as number[],
  /** spacing along the row: its length over the number of gaps (um); the median distance between the centres of neighbours (um); cells for each millimetre. measured: 8.3; 9.1; 121 (our measurement of the same data set) */
  SPACING: [8.3, 9.1, 121] as number[],
  /** an inner hair cell as marked: long, and across its narrow and its wide way (um, medians of the extent of the marked voxels); marks more than 1.6 times the median volume, probably two cells joined. measured: 29.4; 11.5 and 13.8; 10 (our measurement of the same data set) */
  CELL: [29.4, 11.5, 13.8, 10] as number[],
  /** triangles each inner hair cell is thinned to, and the share of its volume the thinned surface keeps. A drawing choice (60); measured: 90% (our measurement of the same data set) */
  THIN: [60, 0.9] as [number, number],
  /** nerve cell bodies: marks in the file; in the spiral ganglion; in the second cluster; scattered and left out. measured: 13,868; 11,820; 1,869; 179 (our measurement of BioImage Archive S-BIAD4285, file M_SGN.ome.zarr.zip; https://doi.org/10.6019/S-BIAD4285) */
  SGN: [13868, 11820, 1869, 179] as number[],
  /** the spiral ganglion: length of its centre line (um); turns about the row's axis; usual distance from the axis (um); from an inner hair cell to the nearest nerve cell body (um, median). measured: 2,114 (1,988 to 2,249 with other settings); 1.56; 219; 211 (our measurement of the same data set) */
  CANAL: [2114, 1.56, 219, 211] as number[],
  /** a nerve cell body of the spiral ganglion as marked: the ball of equal volume across (um); its extent along its own three axes (um); nerve cell bodies for each inner hair cell; the share of its volume inside the eight-faced solid drawn for it. measured: 11.4; 9.5, 11.0 and 14.4; 18.6; 33% (our measurement of the same data set) */
  NEURON: [11.4, 9.5, 11.0, 14.4, 18.6, 0.33] as number[],
  /** the second cluster: the ball of equal volume of one of its cells across (um); the cluster long, wide and thick (um, a box with the same spread); the gap to the nearest cell of the spiral ganglion (um). measured: 13.3; 427, 297 and 116; 97 (our measurement of the same data set) */
  OTHER: [13.3, 427, 297, 116, 97] as number[],
  /** the axis: where it crosses the scene (X and Z, um), from the fit to the row; the heights it is drawn between (um) and the radius of the rod (um). measured: 6.0 and 10.7 (our measurement of the same data set); the rest A drawing choice */
  AXIS: [6.0, 10.7, -660, 690, 5] as number[],
  /** how well the software found cells in the authors' tests against cell centres marked by three people in twelve whole image sections of other cochleae and of this one: for hair cells, the share of its marks that were cells and the share of cells it found; the same for nerve cell bodies. measured: 0.933 and 0.822; 0.887 and 0.880 (Roos et al., the test records reproducibility/model_accuracy/IHC_3D.json and SGN_3D.json of the CochleaNet code; https://github.com/computational-cell-analytics/cochlea-net) */
  TEST: [0.933, 0.822, 0.887, 0.88] as number[],
  /** pitch along a mouse's cochlea, not measured in this animal: kHz at the apical end, a third, two thirds and the basal end of the length. measured: 4.8, 12, 31 and 79, from d = 82.5 log10(f) - 56.5, d the distance from the apex in per cent; the map was measured only from 7.2 to 61.8 kHz (10% to 90% of the length), so 4.8 and 79 are the line carried beyond it (Mueller et al. 2005, Hear Res 202:63, as given by Muniak et al. 2013, J Comp Neurol; https://pmc.ncbi.nlm.nih.gov/articles/PMC3992438/) */
  PITCH: [4.8, 12, 31, 79] as number[],
  /** the same four places by the function in the code of the data set's authors (kHz). measured: 1.5, 5.7, 22 and 86, from f = 1.46 x 10^(1.77 x), x the share of the length from the apex (Roos et al., flamingo_tools/postprocessing/cochlea_mapping.py; https://github.com/computational-cell-analytics/cochlea-net) */
  PITCH2: [1.5, 5.7, 22, 86] as number[],
  /** what is heard: a mouse, lowest and highest (kHz); a person, lowest (Hz) and highest (kHz). measured: "from 1 to about 100 kHz"; "between 20 Hz and 20 kHz" (Reynolds et al. 2010, J Am Assoc Lab Anim Sci; https://pmc.ncbi.nlm.nih.gov/articles/PMC2949429/) */
  HEARD: [1, 100, 20, 20] as number[],
  /** a human cochlea, for comparison: turns, the mean and the range of 15; inner hair cells, from and to; length of the row (mm). measured: 2.63 turns, 876 to 1,051 degrees (Danielian et al. 2020, Hear Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC7100312/); 3,000 to 3,500 (Pujol, Journey into the World of Hearing: Inner hair cells; https://www.cochlea.eu/en/hair-cells/inner-hair-cells-ihcs); about 35 mm, as in the scene "Organ of Corti (hearing)" */
  HUMAN: [2.63, 2.4, 2.9, 3000, 3500, 35] as number[],
  /** the row of inner hair cells of other mice, long (mm). measured: 5.23, standard deviation 0.24, n = 23, CBA/J strain (Muniak et al. 2013, J Comp Neurol; https://pmc.ncbi.nlm.nih.gov/articles/PMC3992438/) */
  MICE: [5.23, 0.24, 23] as [number, number, number],
};

function cochlea(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of a real cochlea needs its file of real data');
  const { U } = K, lift = 1.2;
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 1) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  const G = (name: string, dx: number, dy: number, dz?: number) => { const geometry = fin(scan.get(name)!.clone()); return { geometry, label: far(geometry, dx, dy, dz) }; };
  // the axis the row winds round: a drawn rod along the line that build.py fits to the row
  const [ax, az, y0, y1, rr] = K.AXIS, rod = fin(merge([stick(V(ax, y0, az), V(ax, y1, az), rr, 10, true)]));
  const k = (v: number) => v.toLocaleString('en'), mm = (v: number) => `${(v / 1000).toFixed(1)} mm`, um = (v: number) => `${v} µm`, pct = (v: number) => `${Math.round(v * 100)}%`;
  const drawn = 'the scene "Organ of Corti (hearing)"', per = Math.round(K.NEURON[4]);
  const shown = (n: number, which: string) => `Shown: the ${n} cells of the ${which} third of the length of the row in one mouse, each its real shape as the software marked it, thinned to ${K.THIN[0]} triangles: a flask about ${Math.round(K.CELL[0])} µm long and ${Math.round(K.CELL[1])} to ${Math.round(K.CELL[2])} µm across.`;
  const parts: MicroPart[] = [
    { id: 'micro-ch-ihc-base', name: 'Inner hair cells of the base (highest pitch)', kind: `${K.IHC[3]} cells · the first third of the row`, cls: 'organ', color: [0.62, 0.2, 0.16], ...G('ihc_base', 1, -0.2, 0.2),
      clue: 'The true sensory receptors of hearing at the start of the coil, nearest the oval window. The floor they stand on is narrow and stiff there, so they answer to tones of the greatest frequency.',
      description: `The real receptors of hearing, here those at the base of the cochlea (near the oval window). The basilar membrane is narrow and stiff at the base, where high pitches peak, and wide and floppy at the apex, where low pitches peak: place codes pitch (tonotopy). When the hair bundle is bent towards its tallest row, channels at the tips open and potassium flows in from the endolymph (which is rich in it); the cell depolarizes, calcium enters at its base and it releases glutamate onto the nerve ending. ${shown(K.IHC[3], 'basal')} In a mouse this third answers to roughly ${K.PITCH[2]} to ${K.PITCH[3]} kHz by a published map, all of it above the ${K.HEARD[3]} kHz that a person can hear; pitch was not measured in this animal. The hair bundles, the membranes and the outer hair cells are not in the data: they are drawn in ${drawn}.` },
    { id: 'micro-ch-ihc-mid', name: 'Inner hair cells of the middle (middle pitch)', kind: `${K.IHC[4]} cells · the second third of the row`, cls: 'organ', color: [0.22, 0.5, 0.24], ...G('ihc_middle', -0.3, 0, 1),
      clue: 'The same sensory receptors of hearing half-way along the row. Each place along the row answers best to its own frequency, and these answer to the tones in between the top and the bottom of the range.',
      description: `The same receptor cells half-way along the cochlea. A single row of them runs the whole length of the spiral. About 95% of the fibres of the cochlear nerve begin on inner hair cells, each fibre on one cell, so each carries the pitch of one place. Loudness is coded by how fast the nerve fibres fire. ${shown(K.IHC[4], 'middle')} In a mouse this third answers to roughly ${K.PITCH[1]} to ${K.PITCH[2]} kHz by the same map. The cells stand side by side with their centres about ${Math.round(K.SPACING[1])} µm apart; counted along the row there are ${K.SPACING[2]} to the millimetre.` },
    { id: 'micro-ch-ihc-apex', name: 'Inner hair cells of the apex (lowest pitch)', kind: `${K.IHC[5]} cells · the last third of the row`, cls: 'organ', color: [0.2, 0.34, 0.62], ...G('ihc_apex', 0.2, 1, 0.2),
      clue: 'The same sensory receptors of hearing at the far, tightly wound end of the row. The floor they stand on is wide and floppy there, so they answer to the deepest tones, those of the least frequency.',
      description: `The same receptor cells at the apex, the tightly wound far end of the cochlea, where the basilar membrane is wide and floppy and low pitches peak. Inner hair cells are not replaced if they die: loud noise and some drugs cause permanent loss. ${shown(K.IHC[5], 'apical')} In a mouse this third answers to roughly ${Math.round(K.PITCH[0])} to ${K.PITCH[1]} kHz by the same map, whose low end lies below the pitches at which that map was measured; the function used by the data set's authors gives about ${K.PITCH2[0]} to ${K.PITCH2[1]} kHz for this third (a mouse's cochlea is tuned much higher than ours, whose apex answers to the lowest pitches we hear, about ${K.HEARD[2]} Hz). The row ends here, where the coil has tightened to ${um(K.ROW[2])} from its axis, from as much as ${um(K.ROW[3])} in the first turn.` },
    { id: 'micro-ch-sgn', name: 'Spiral ganglion (nerve cell bodies)', kind: `${k(K.SGN[1])} cell bodies · about ${per} for each inner hair cell`, cls: 'organ', color: [0.6, 0.5, 0.2], ...G('spiral_ganglion', -1, 0.1, 0.5),
      clue: 'The first neurons of the hearing pathway: bipolar cells that sit in the bony core of the cochlea, each with one end on a sensory cell and the other in the brainstem.',
      description: `The bipolar neurons of the spiral ganglion, whose cell bodies lie in the bony core of the cochlea, in a channel (Rosenthal's canal) that winds inside the row of hair cells. One process ends on a hair cell (ten or more fibres on each inner hair cell; a few thin fibres cross the tunnel to the outer hair cells); the other joins the cochlear part of the vestibulocochlear nerve (VIII) to the cochlear nuclei of the brainstem. From there: superior olive, inferior colliculus, medial geniculate nucleus of the thalamus, auditory cortex. Shown: the ${k(K.SGN[1])} cell bodies that the software marked in this mouse's ganglion: a strand about ${mm(K.CANAL[0])} long along its centre line (2.0 to 2.2 mm with other settings of the smoothing) that makes ${K.CANAL[1]} turns, lies about ${um(K.CANAL[3])} inside the row (from a hair cell to the nearest cell body) and stops short of the row's apical end. That is about ${per} cell bodies for each inner hair cell counted, the few neurons that serve outer hair cells and the software's mistakes included; in the authors' tests the software missed more hair cells than nerve cell bodies, so the true figure is probably lower (the authors counted about 12 synapses, one for each fibre, on each inner hair cell in four cochleae, this one among them). Each is drawn as a small eight-faced solid at its measured centre, as long, wide and deep as it was measured (a body about ${Math.round(K.NEURON[0])} µm across), not in its real shape; the fibres are not marked in the data.` },
    { id: 'micro-ch-other', name: 'Second ganglion at the base (probably vestibular)', kind: `${k(K.SGN[2])} larger cell bodies · not named in the data`, cls: 'organ', color: [0.45, 0.36, 0.55], ...G('ganglion_other', 0, -0.6, 1),
      clue: 'Larger nerve cell bodies massed outside the coil, at its foot. If they are what they seem, they carry balance, not hearing, into the same cranial nerve (VIII).',
      description: `A separate, solid mass of ${k(K.SGN[2])} stained nerve cell bodies beside the base of the cochlea, larger on the whole than those of the spiral ganglion (a median of about ${Math.round(K.OTHER[0])} µm across against ${Math.round(K.NEURON[0])} µm). The data set does not name it. By its place, the size of its cells and the stain it is probably the vestibular ganglion: the bipolar neurons of balance, whose far ends reach the hair cells of the semicircular canals, the utricle and the saccule and whose fibres join those of hearing in the vestibulocochlear nerve (VIII). That reading is ours and has not been checked. Shown: every cell body the software marked in this cluster, each as an eight-faced solid at its measured centre and size; the cluster is about ${K.OTHER[1]} by ${K.OTHER[2]} by ${K.OTHER[3]} µm and lies ${um(K.OTHER[4])} clear of the spiral ganglion. The software was trained to mark spiral ganglion neurons, so how well it marks these is unknown.` },
    { id: 'micro-ch-axis', name: 'Axis of the coil (drawn; the modiolus)', kind: 'drawn · fitted to the row', cls: 'organ', color: [0.5, 0.5, 0.5], geometry: rod, label: far(rod, 0, 1, 0),
      clue: 'The line the whole cochlea winds round. In life the bony core stands along it, with the fibres of the hearing nerve gathering inside on their way to the brainstem.',
      description: `A drawn rod, not data: the straight line that the row of inner hair cells winds round, fitted to the row. In life the bony core of the cochlea, the modiolus, stands along it, and the fibres of the cochlear nerve run down inside it to leave at the base. A shelf of bone winds round the core of the cochlea like the thread of a screw; the basilar membrane is attached to its free edge, and the nerve fibres run between its two plates. Shown: the fitted line only; the mineral of the bone was dissolved and the tissue made transparent to image the cells, and the bone is not in the data. About this line the row makes ${K.ROW[1]} turns and climbs ${mm(K.ROW[4])}.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString('en')} times life size. The row of inner hair cells is ${mm(K.ROW[0])} long and makes ${K.ROW[1]} turns; the coil is about ${mm(2 * K.ROW[3])} across at its base and ${mm(K.ROW[4])} high. This is a mouse: a human cochlea makes about two and a half to two and three quarter turns (${K.HUMAN[0]} on average in one study of 15), its row is about ${K.HUMAN[5]} mm long and holds ${k(K.HUMAN[3])} to ${k(K.HUMAN[4])} inner hair cells, against ${K.IHC[2]} counted here.`,
    `Real: the right cochlea of one wild-type mouse, ${K.SPECIMEN[0]} days old (open data set CochleaNet, BioImage Archive S-BIAD4285). It was fixed, its bone decalcified, stained whole with antibodies (against Vglut3, the transporter that loads glutamate into the vesicles of inner hair cells, and against parvalbumin for the nerve cell bodies), dehydrated, made transparent and imaged whole by light-sheet fluorescence microscopy with voxels of ${um(K.SPECIMEN[1])}. Sizes are those of the treated specimen, which may have shrunk a little.`,
    `Automatic, not checked by people: every cell was marked by trained software (two neural networks), and the record says the marks were not proofread. In the authors' own tests against cell centres that three people marked in twelve whole image sections for each kind of cell (figures from the test records in the authors' code), ${pct(K.TEST[0])} of the software's hair cell marks were cells and it found ${pct(K.TEST[1])} of the cells; for nerve cell bodies ${pct(K.TEST[2])} and ${pct(K.TEST[3])}. So the counts here may be off by about a tenth; ${K.CELL[3]} of the ${K.IHC[2]} hair cell shapes are large enough to be two cells joined.`,
    `What was changed: the specimen is turned so that the axis of the coil stands upright with the apex on top; nothing is mirrored or stretched, and no part is moved against another. Left out are ${K.IHC[0] - K.IHC[2]} marks of the hair cell file that are small or lie away from the row, and ${K.SGN[3]} scattered marks of the nerve cell file. Each hair cell is thinned to ${K.THIN[0]} triangles (it keeps ${pct(K.THIN[1])} of its volume). Each nerve cell body is an eight-faced solid as long, wide and deep as the cell (it holds ${pct(K.NEURON[5])} of the cell's volume), so the ganglion looks more loosely packed than it is.`,
    `Pitch was not measured in this animal. The row is divided into thirds by length, and the pitches quoted come from a map made in other mice (about ${Math.round(K.PITCH[0])} kHz at the apex to about ${K.PITCH[3]} kHz at the base, though it was measured only between about 7 and 62 kHz, so both ends are carried beyond the measurements; the function used by the data set's authors runs from ${K.PITCH2[0]} to ${K.PITCH2[3]} kHz). A mouse hears from about ${K.HEARD[0]} to about ${K.HEARD[1]} kHz and a person from about ${K.HEARD[2]} Hz to ${K.HEARD[3]} kHz: the order is the same in both, high at the base and low at the apex.`,
    `Not marked in the data, so not shown: the outer hair cells, the supporting cells, the hair bundles, the basilar and tectorial membranes, the bone, the nerve fibres and their synapses, and the fluid spaces. The cross-section of the organ is drawn in ${drawn}. The row and the ganglion both stop within about 30 µm of one face of the imaged block at the base, so the very start of the basal turn may lie outside it; the row's length is close to the ${K.MICE[0]} mm that others found on average in mice of one strain (n = ${K.MICE[2]}).`,
  ];
  return { parts, facts };
}

/**
 * Three tones, as motion: where along the row of hair cells each pitch is answered. The shapes are real; the movement
 * is drawn. From a source: the map of pitch along a mouse's cochlea (above) and how long the travelling wave takes to
 * reach its place in another animal. Drawn: the bands of colour, their speed, and which nerve cells light up.
 */
const TONE = {
  /** the three tones, kHz: one for each third of the row, chosen inside the ranges of K.PITCH (31 to 79, 12 to 31 and 4.8 to 12 kHz). A choice */
  KHZ_CHOSEN: [50, 20, 8] as [number, number, number],
  /** how long the travelling wave takes from the stapes to its place: near the base (a place tuned to 9 to 10 kHz) and far up the coil (a place tuned to about 500 Hz), ms. measured: 30 microseconds, and "delays are considerably longer, ~1-1.5 ms", both in the CHINCHILLA, not the mouse (Robles and Ruggero 2001, Physiol Rev 81:1305; https://pmc.ncbi.nlm.nih.gov/articles/PMC3590856/) */
  DELAY: [0.03, 1, 1.5] as [number, number, number],
  /** how long each tone is taken to last, s, and the seconds it all plays in. A choice */
  EACH_CHOSEN: 0.2, SHOWN: 24,
};
function tones(): Motion {
  // the row climbs the axis of the coil from its base (low in the picture) to its apex: the three thirds, by their heights (um)
  const thirds: [string, number, number][] = [['Inner hair cells of the base (highest pitch)', -563, 174], ['Inner hair cells of the middle (middle pitch)', 20, 245], ['Inner hair cells of the apex (lowest pitch)', 230, 630]];
  const start = [0.08, 0.38, 0.68], len = 0.26, step = 0.045, w = 0.05, every = 0.085;       // when each tone begins; how long it sounds; the time a wave is drawn taking to cross one third; the length of a wave; one wave after another
  /** the colour of a third over the sequence: a train of waves for every tone that reaches it, bright where the tone is answered, faint where the wave only passes */
  const colours = (third: number) => Array.from({ length: 512 }, (_, k) => {
    const t = k / 511; let a = 0;
    for (let tone = third; tone < 3; tone++) for (let s = start[tone]; s < start[tone] + len - step * (tone + 1) - w; s += every) { const u = (t - s) / w; if (u > 0 && u < 1) a = Math.max(a, Math.sin(u * Math.PI) * (tone === third ? 1 : 0.4)); }
    return [1, 0.85, 0.3, a] as [number, number, number, number];
  });
  const waves: Track[] = thirds.map(([part, y0, y1], i): Track => ({ kind: 'deform', part, mode: 'colour', origin: [0, y0, 0], axis: [0, 1, 0], length: y1 - y0, delay: [i * step, (i + 1) * step], colors: colours(i), glow: 0.9 }));
  // the nerve cells: the stretch of the ganglion at the height of each third (the ganglion is one part, so a slab of it is lit)
  const slabs: [number, number][] = [[-630, -220], [-220, 180], [180, 590]], c: Vec3 = [1, 0.9, 0.4];
  const nerve: Track[] = slabs.map(([y0, y1], i): Track => ({ kind: 'keys', part: 'Spiral ganglion (nerve cell bodies)', within: [[-360, y0, -340], [320, y1, 330]], pivot: [0, (y0 + y1) / 2, 0], glow: 0.8,
    keys: [{ at: 0, color: c, tint: 0 }, { at: start[i] + step * (i + 0.5), color: c, tint: 0 }, { at: start[i] + step * (i + 1), color: c, tint: 0.85 }, { at: start[i] + len - 0.02, color: c, tint: 0.85 }, { at: start[i] + len + 0.03, color: c, tint: 0 }] }));
  const [hi, mi, lo] = TONE.KHZ_CHOSEN;
  return {
    kind: 'schematic', seconds: 3 * TONE.EACH_CHOSEN, shown: TONE.SHOWN, loop: false, uneven: true, span: 'Three tones, one after another',
    units: { per: K.U, origin: [0, 1.2, 0] },
    note: `The shapes are real (a mouse's cochlea); the movement is drawn. Nothing was recorded from this ear. That high tones are answered at the base and low tones at the apex is measured, and the three tones (${hi}, ${mi} and ${lo} kHz) are chosen to fall in the three thirds of the row by a published map of the mouse's cochlea; the bands of light, which stand for the travelling wave of the basilar membrane under these cells, and the lighting of a slab of the ganglion at the same height, are a diagram. A band lights a whole third, although in life each tone is answered over a much shorter stretch.`,
    scale: `Not to scale. Each tone is a chosen burst of ${TONE.EACH_CHOSEN} s. The wave is shown crawling along the row; in life it takes about ${TONE.DELAY[0] * 1000} millionths of a second to reach a place near the base and ${TONE.DELAY[1]} to ${TONE.DELAY[2]} ms to reach one far up the coil (measured in the chinchilla, not the mouse), and a new wave follows with every cycle of the tone: ${(hi * 1000).toLocaleString('en-GB')} a second for the first tone here.`,
    phases: [
      { at: 0, name: 'Silence',
        text: 'The row of inner hair cells winds from the base of the cochlea, by the oval window, to its apex. The basilar membrane they stand on is narrow and stiff at the base and wide and floppy at the apex, so each place along it vibrates best at its own pitch: a map of frequency laid out along the coil (tonotopy).' },
      { at: start[0], name: `A high tone (${hi} kHz): answered at the base`,
        text: 'The stapes pushes on the oval window and a travelling wave sets off along the basilar membrane. For a high pitch it grows to its peak almost at once, near the base, and dies there. Only the hair cells of that stretch are bent enough to release transmitter, and only the nerve cells wired to them fire.' },
      { at: start[1], name: `A middle tone (${mi} kHz): further along`,
        text: 'A lower pitch passes the base as a small wave and peaks further up the coil, then dies just beyond its peak. Which nerve fibres fire tells the brain the pitch (place coding); how fast they fire tells it the loudness.' },
      { at: start[2], name: `A low tone (${lo} kHz): at the apex`,
        text: `The lowest pitches travel the whole length and peak near the apex. A mouse hears from about ${K.HEARD[0]} to ${K.HEARD[1]} kHz; a person from ${K.HEARD[2]} Hz to ${K.HEARD[3]} kHz, laid out the same way, base high and apex low. Loud noise and ageing damage the base first, so the high pitches are lost first.` },
      { at: start[2] + len, name: 'To the brain',
        text: 'The nerve cells of the spiral ganglion are bipolar neurons: one process to a hair cell, the other into the cochlear nerve (cranial nerve VIII) and on to the cochlear nuclei of the brainstem. The map of pitch is kept at every station up to the auditory cortex in the temporal lobe.' },
    ],
    tracks: [...waves, ...nerve],
  };
}

export const scene: MicroScene = {
  key: 'cochlea', title: 'Cochlea, whole: real hair cells and ganglion (mouse)', view: [-0.25, 0.8, 1], study: ['nervous'], organ: ['Ear'], build: cochlea, motion: tones(),
  names: ["Inner hair cells of the base (highest pitch)", "Inner hair cells of the middle (middle pitch)", "Inner hair cells of the apex (lowest pitch)", "Spiral ganglion (nerve cell bodies)", "Second ganglion at the base (probably vestibular)", "Axis of the coil (drawn; the modiolus)"],
  of: () => false,
  blurb: 'A real mouse cochlea imaged whole: the single row of inner hair cells winding from base to apex, coloured by the pitch each stretch answers to, and the thousands of nerve cell bodies of the spiral ganglion inside it.',
};
