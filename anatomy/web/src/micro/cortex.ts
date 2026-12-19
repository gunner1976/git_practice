import * as THREE from 'three';
import { box, type MicroPart, type MicroScene } from './kit.ts';
import { cortical } from './parts.ts';

/**
 * The cerebral cortex, surface to white matter, on real data: a column cut from "H01", a piece of human temporal
 * cortex imaged by serial-section electron microscopy at 4 nm and reconstructed by machine (Shapson-Coe et al. 2024,
 * Science; Lichtman lab at Harvard and Google; CC BY 4.0). pipeline/scans/h01 takes six pyramidal cells and three
 * interneurons that people proofread, eight glial cells as the machine segmented them, every blood vessel of the
 * block and the authors' layer borders, and (as markers at their real places and sizes) every other cell body in the block.
 * In micrometres, then enlarged by one factor. The pia is drawn; the neurons are thickened (THICKER).
 */
const X = {
  /** metres of the scene per micrometre: 600 times life size */
  U: 6e-4,
  /** the block shown: across, tall (from above the surface to 40 um of white matter), and thick (the whole thickness of the sample). measured: 640 by 2,300 by 175 um (our cut of the H01 data set; https://h01-release.storage.googleapis.com/landing.html) */
  BOX: [640, 2300, 175] as number[],
  /** thickness of the six layers, I to VI, and of the whole cortex here. measured: 370, 344, 481, 218, 497 and 319 um, together 2.23 mm (2.19 to 2.27 across the block): our measurement of the authors' layer annotation (2024 revision) along five lines up the column; the top is where the reconstruction ends, taken as the surface */
  LAYERS: [370, 344, 481, 218, 497, 319] as number[],
  /** height of the tissue surface in the file's frame (um). measured: 1,115 at the middle of the block, 1,093 to 1,134 across it (our measurement of the same data) */
  SURFACE: 1134,
  /** cell bodies, the ball of equal volume, median of about 120 cells of each kind: pyramidal, interneuron, astrocyte, oligodendrocyte, microglia or precursor cell. measured: 17.7, 12.9, 12.3, 7.5 and 6.9 um (our measurement of the data set's cell-body masks) */
  SOMA: [17.7, 12.9, 12.3, 7.5, 6.9] as number[],
  /** the large layer V pyramidal cell shown: its cell body, and how far its apical dendrite rises. measured: 24.4 um; 1,135 um, to the top of layer II, where it leaves the sample (our measurement of proofread cell 4157825456) */
  BIG: [24.4, 1135] as number[],
  /** dendrite and axon inside the block for one pyramidal cell; their usual width. measured: 4.8 to 15.0 mm for each of the six cells; 0.5 to 0.6 um across (our measurement of the proofread skeletons; the width is that of the largest ball that fits inside) */
  CABLE: [4.8, 15, 0.55] as number[],
  /** added to the radius of every branch of the nine neurons so that they can be seen (their cell bodies grow by the same). A drawing choice */
  THICKER: 1.5,
  /** astrocytes shown: across. measured: 68 to 122 um (our measurement of three machine-segmented cells) */
  ASTRO: [68, 122] as number[],
  /** blood vessels of the block: usual width, length in each cubic millimetre, share of the volume. measured: median 5.0 um (3.7 to 7.2 for the middle 80%), 257 mm per cubic mm, 0.72% (our measurement of the data set's vessel mask in this block) */
  VESSEL: [5.0, 257, 0.0072] as number[],
  /** cells in the whole sample by the data set's own table: all, neurons, glia; glia for each neuron; share that are oligodendrocytes. measured: 49,379; 16,087; 32,315; 2.0; 41% (our count of the data set's table of cell bodies) */
  CELLS: [49379, 16087, 32315, 2.0, 0.41] as number[],
  /** cell bodies with their centre in the block: all, neurons, glia; glial cells for each neuron in layers I to VI. measured: 14,177; 5,857; 8,140; 1.4 (our count of the data set's table of cell bodies inside the block; 180 more are blood-vessel cells or unclassed) */
  IN_BLOCK: [14177, 5857, 8140, 1.4] as number[],
  /** neurons in each cubic millimetre of layers I to VI, to the nearest thousand. measured: 6,300; 46,900; 20,200; 42,600; 19,200; 15,100 (our count of cell bodies by layer in the block, over the volume of each layer between the authors' borders; on the data set's 8 nm grid, which the paper says is compressed 28% in the cutting direction (corrected pixel 5.55 by 4 nm), so densities with the authors' correction are 1.3875 times lower; our own checks of the squeeze at larger scales are in pipeline/scans/h01/compression_check.json; shrinkage from fixing unknown) */
  DENSITY: [6, 47, 20, 43, 19, 15] as number[],
};

function cortex(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the cortex scene needs its file of real data');
  const { U } = X, lift = 1.2;
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 1) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  /** a node of the file; `t`: made thicker by this much along its surface normals */
  const G = (name: string, dx: number, dy: number, dz?: number, t = 0) => {
    const g = scan.get(name)!.clone();
    if (t) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t); }
    const geometry = fin(g); return { geometry, label: far(geometry, dx, dy, dz) };
  };
  const [w, , d] = X.BOX, pia = fin(box(-w / 2, X.SURFACE + 4, -d / 2, w / 2, X.SURFACE + 10, d / 2));
  const um = (v: number) => `${v} µm`, total = X.LAYERS.reduce((a, b) => a + b, 0), k = (v: number) => v.toLocaleString('en');
  const parts: MicroPart[] = [
    { id: 'micro-cx-pyr', name: 'Pyramidal neurons', kind: `six real cells · cell bodies 19 to 24 µm (usual for the kind: ${um(X.SOMA[0])})`, cls: 'organ', color: [0.2, 0.36, 0.62], ...G('pyramidal', 0.3, 1, 0.5, X.THICKER),
      clue: 'The output cells of the cortex: a cone-shaped body, one long dendrite rising to the surface, and an axon leaving for the white matter. They excite, with glutamate.',
      description: `The main neurons of the cortex, and its output: a pyramid-shaped body with one apical dendrite rising towards the surface, several basal dendrites, and an axon that leaves through the white matter. They are excitatory (glutamate). Those of layer III send their axons to other parts of the cortex; the large ones of layer V project out of it: to the brainstem and the spinal cord (the corticospinal tract, from the motor cortex). In the white matter the axons are myelinated and run to the cortex of the same side (association fibres), of the other side (commissural fibres, through the corpus callosum) or to lower centres (projection fibres, through the internal capsule). Shown: six real human pyramidal cells, one or two from each of layers II to VI, each checked by people. The large one of layer V has a cell body ${um(X.BIG[0])} across and an apical dendrite that climbs ${k(X.BIG[1])} µm, to the top of layer II, where it leaves the sample cut short; each cell has ${X.CABLE[0]} to ${X.CABLE[1]} mm of dendrite and axon inside this block alone. The sample is only about 170 µm thick (${X.BOX[2]} µm on the data set's grid), so branches end where they leave it, and a large part of each basal tree is missing.` },
    { id: 'micro-cx-inter', name: 'Interneurons', kind: `three real cells · cell bodies 13 to 19 µm (usual for the kind: ${um(X.SOMA[1])})`, cls: 'organ', color: [0.62, 0.4, 0.1], ...G('interneurons', -1, 0.3, 0.5, X.THICKER),
      clue: 'Smaller nerve cells whose branches all stay within the grey matter. Most of them inhibit, with GABA, and so shape the firing of the output cells round them.',
      description: `Neurons whose processes stay within the cortex. Most are inhibitory (GABA), about a fifth to a quarter of cortical neurons, and they come in many shapes. The small excitatory ones are the spiny stellate cells (granule cells) that crowd layer IV, where the incoming fibres from the thalamus end, so that layer is thick in sensory cortex and thin in motor cortex. Shown: three real human interneurons, from layer I, layer III and just under the border of layers IV and V drawn here (the data set tags that one as layer IV), checked by people; the one in layer III has a dense local axon. No spiny stellate cell is among the cells that have been checked, so none is shown.` },
    { id: 'micro-cx-astro', name: 'Astrocytes', kind: `three real cells · ${X.ASTRO[0]} to ${um(X.ASTRO[1])} across`, cls: 'organ', color: [0.2, 0.5, 0.25], ...G('astrocytes', -1, 0.5, 0.6),
      clue: 'Star-shaped glia with end-feet on the capillaries. They help form the blood–brain barrier, take up spent transmitter and potassium, and feed the neurons.',
      description: `Star-shaped glial cells, a fifth to two fifths of the glia of the brain. Their end-feet cover the capillaries and help maintain the blood–brain barrier; they take up glutamate and potassium from around synapses, supply the neurons with lactate, and form the scar after injury. Shown: three real human astrocytes (layers I, III and V) as the machine marked them, not checked by people. A real astrocyte is a bush of countless fine leaflets; here each is shown as the envelope of that bush, which encloses rather more than the cell itself.` },
    { id: 'micro-cx-oligo', name: 'Oligodendrocytes', kind: `three real cells · cell body about ${um(X.SOMA[3])}`, cls: 'organ', color: [0.46, 0.26, 0.6], ...G('oligodendrocytes', 1, -0.3, 0.6),
      clue: 'The cells that make myelin in the brain and spinal cord. Each one wraps a stretch of several different axons.',
      description: `The myelin-forming cells of the central nervous system. One oligodendrocyte wraps segments of many axons (a Schwann cell, in the peripheral nerves, wraps one segment of one axon). Myelin speeds conduction by letting the impulse jump from node to node. In multiple sclerosis the immune system attacks this myelin. Shown: three real human oligodendrocytes (layers IV to VI) as the machine marked them: the small cell body and its processes, without the myelin sheaths at their ends. In this sample they are the commonest cell of all: ${Math.round(X.CELLS[4] * 100)}% of the cell bodies in its table, half of them in the white matter.` },
    { id: 'micro-cx-micro', name: 'Microglia', kind: `two real cells · cell bodies 7 and 10 µm (usual for the class: ${um(X.SOMA[4])})`, cls: 'organ', color: [0.6, 0.16, 0.36], ...G('microglia', 1, 0.2, 0.6),
      clue: 'Small glia with fine, restless branches: the resident phagocytes of the brain, which arrive in it from outside early in development.',
      description: 'The resident immune cells of the central nervous system: small cells with fine branches that constantly feel their surroundings. On injury or infection they become phagocytes. Unlike the other glia they come not from the neural tube but from blood-forming tissue (mesoderm), early in development. Shown: two real cells of layer V as the machine marked them. The table of cell bodies puts microglia and the precursor cells of oligodendrocytes in one class (the authors sorted about two thirds of them apart by machine, but not in this table), so either of these could be a precursor cell; these two were chosen for their shape.' },
    { id: 'micro-cx-cap', name: 'Capillaries and small vessels', kind: `usually ${um(X.VESSEL[0])} across · ${X.VESSEL[1]} mm in each mm³`, cls: 'organ', color: [0.6, 0.14, 0.12], ...G('capillaries', 1, 0.6, 0.8),
      clue: 'Its lining cells are sealed to one another by tight junctions, so that most substances reach the brain only if they are carried across.',
      description: `Brain capillaries have a continuous lining sealed by tight junctions: the blood–brain barrier. Small lipid-soluble molecules (oxygen, CO2, alcohol, anaesthetics) cross freely; glucose and amino acids need carriers; most drugs and proteins do not cross. Shown: every blood vessel of this block of human cortex: ${X.VESSEL[1]} mm of vessel in each cubic millimetre of the data set's grid (about 207 mm with the authors' correction for the squeeze of cutting; they give about 230 mm for their whole cubic millimetre), though only ${(X.VESSEL[2] * 100).toFixed(1)}% of the volume, so that no neuron is far from one. Nearly all are capillaries, about ${um(X.VESSEL[0])} across; a few larger vessels enter from the surface. Each is drawn as a round tube with the true cross-section area; in this sample, removed at an operation, the emptied vessels were really flattened. Gaps in the net are gaps in the data.` },
    { id: 'micro-cx-pia', name: 'Pia mater', kind: 'on the surface of the brain · drawn', cls: 'organ', color: [0.5, 0.42, 0.45], geometry: pia, label: far(pia, -0.5, 1, 1),
      clue: 'The innermost and most delicate of the three coverings, clinging to the surface of the brain into every groove.',
      description: 'The innermost of the three meninges, a thin membrane that follows the surface of the brain into every sulcus. Above it is the subarachnoid space with the cerebrospinal fluid, then the arachnoid and the dura. Drawn, not data: the sample has no marked pia; the plate is flat and set at the highest point where the reconstructed tissue ends, so in places it lies up to 0.1 mm above it.' },
    { id: 'micro-cx-lines', name: 'Borders of the six layers', kind: 'a guide, not a structure', cls: 'organ', color: [0.3, 0.3, 0.34], ...G('layers', 1, 0.2, 1), open: true,
      description: `Sheets marking the six layers, from the surface: I molecular (few neurons), II external granular, III external pyramidal, IV internal granular (input from the thalamus), V internal pyramidal (output to the brainstem and cord), VI multiform (output to the thalamus). Below is white matter. Here they are ${X.LAYERS.join(', ')} µm thick, ${(total / 1000).toFixed(2)} mm in all on the data set's grid; with the authors' correction for the squeeze of cutting, about 430, 390, 555, 255, 620 and 405 µm, 2.6 mm in all. The sheets are where the authors of the data set drew the borders, as smooth curves: a guide, for in tissue one layer shades into the next.` },
  ];
  // every other cell body of the block, as a marker at its real place and size (when the file has them)
  const marks: [string, string, string, string, [number, number, number], string, string][] = [
    ['somas_pyramidal', 'micro-cx-all-pyr', 'Cell bodies: all pyramidal neurons', 'markers at real positions', [0.3, 0.42, 0.6], 'The rest of the cortex\'s output cells in this block: densest in the second and fourth layers, nearly absent from the first.', 'pyramidal cells'],
    ['somas_interneuron', 'micro-cx-all-inter', 'Cell bodies: all interneurons', 'markers at real positions', [0.6, 0.46, 0.2], 'The rest of the local, mostly inhibitory nerve cells in this block: the only nerve cells at all common in the first layer.', 'interneurons'],
    ['somas_other_neurons', 'micro-cx-all-other', 'Cell bodies: other neurons', 'markers at real positions', [0.3, 0.52, 0.56], 'The nerve cells of this block that the data set puts in neither of the two main classes, among them the few it labels spiny stellate (most of those lie in layer V here, not in the input layer), each marked where it sits.', 'neurons of the other classes (other spiny cells, those not classified, and 86 that the data set labels spiny stellate, most of them in layer V)'],
    ['somas_astrocyte', 'micro-cx-all-astro', 'Cell bodies: all astrocytes', 'markers at real positions', [0.3, 0.52, 0.3], 'The rest of the star-shaped glia in this block, spread fairly evenly through layers II to VI and three to four times as crowded in the first.', 'astrocytes'],
    ['somas_oligodendrocyte', 'micro-cx-all-oligo', 'Cell bodies: all oligodendrocytes', 'markers at real positions', [0.5, 0.36, 0.6], 'The rest of the myelin-making glia in this block: more and more of them toward the white matter.', 'oligodendrocytes'],
    ['somas_microglia_opc', 'micro-cx-all-micro', 'Cell bodies: all microglia and precursor cells', 'markers at real positions', [0.6, 0.3, 0.42], 'The rest in this block of the class that holds the brain\'s phagocytes together with the cells that can still become myelin-makers.', 'microglia and oligodendrocyte precursor cells (one class in the data, with a few C-shaped glial cells)'],
  ];
  for (const [node, id, name, kind, color, clue, what] of marks) {
    if (!scan.has(node)) continue;
    const g = G(node, 1, -0.2, 1), n = Math.round(g.geometry.index!.count / 24);                 // (each marker is an octahedron: 8 triangles)
    parts.push({ id, name, kind: `${k(n)} · ${kind}`, cls: 'organ', color, ...g, clue,
      description: `The cell bodies of all the other ${what} of this block, ${k(n)} of them, from the data set's table of cells. Each is a small marker at the real position of a real cell body, as wide as the ball of that body's volume; the shape is not real, and the cell's branches are not shown. Hide the other parts to see how the layers differ in what they hold.` });
  }
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size. A column of human cerebral cortex ${X.BOX[0]} µm across and ${X.BOX[2]} µm thick, from the surface down through all six layers (${(total / 1000).toFixed(2)} mm) into the white matter.`,
    'Real: this is a piece of the temporal lobe of one person, removed at an operation for epilepsy, cut into more than five thousand sections, imaged by electron microscope at 4 nm and put together again by computer (the H01 data set). The nine neurons were then checked and corrected by people; the glia and the vessels are as the computer made them and may have errors; the cell-body markers take their place and size from the computer and their kind from the authors, who identified the cells by hand.',
    `Changed so that a phone can show it: the dendrites and axons, usually about ${X.CABLE[2]} µm across in the pyramidal cells and 0.3 to 0.5 in the interneurons, are drawn as round tubes of the recorded width and then made ${X.THICKER} µm thicker all round (the neurons' cell bodies grow by the same, about a sixth); their spines are left out; fine wiggles are straightened. Nothing is moved. One distortion comes with the data and is left as it is. The authors report that cutting squeezed the sections by 28% in one direction, and they correct their volumes and densities for it; the released data keep the squeeze, and so does this scene. Here the cell bodies are indeed about a quarter narrower one way than the other. But when we tried stretching the whole block by the authors' factor, the layers came out slanted against the upright dendrites, and the capillary net came out a quarter longer one way than the others; on the data set's own grid both are as anatomy expects. So nothing is stretched: lengths are those of the data set's grid (the cortex here is 2.2 mm thick on it; the authors' correction would make it about 2.6 mm), and densities are given both ways.`,
    `Seventeen cells are shown in full; the other neurons and glia of the block, 13,980 of them, are shown as markers where their cell bodies are. The data set's table has ${k(X.IN_BLOCK[0])} cell bodies in the block (180 of them, blood-vessel cells and cells of unknown kind, are not shown), ${k(X.IN_BLOCK[1])} of them neurons: ${X.IN_BLOCK[3]} glial cells for each neuron in the grey matter (${X.CELLS[3].toFixed(1)} in the whole sample, which has more white matter; for the whole human brain glia and neurons are about equal in number). The table for the whole sample lists ${k(X.CELLS[0])} cell bodies; the paper counts about 57,000 cells, because it adds some 8,000 in the walls of the blood vessels (the table has only 285 of those).`,
    `The layers by what they hold: neurons in each cubic millimetre, layers I to VI, about ${X.DENSITY.map((v) => v + ',000').join('; ')} on the data set's grid, and about 4,500; 34,000; 15,000; 31,000; 14,000; 11,000 with the authors' correction for the squeeze of cutting (they give about 16,000 for their whole sample). Layer I has almost no pyramidal cells; layers II and IV are the crowded ones; oligodendrocytes grow more numerous toward the white matter.`,
    'Not in this view: the fourth kind of glia in the central nervous system, the ependymal cells that line the ventricles and help make cerebrospinal fluid; myelin; synapses (the paper counts about 150 million of them). In the peripheral nervous system the glia are Schwann cells, round the axons of the nerves, and satellite cells, round the nerve cell bodies in the ganglia. One human pyramidal cell traced on its own, dendrites and axon, is in the scene "Real neurons: five traced cells".',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'cortex', title: 'Cerebral cortex and glia', view: [0.25, 0.1, 1], study: ['nervous'], organ: ['Brain'], build: cortex,
  names: ["Pyramidal neurons", "Interneurons", "Astrocytes", "Oligodendrocytes", "Microglia", "Capillaries and small vessels", "Pia mater", "Borders of the six layers", "Cell bodies: all pyramidal neurons", "Cell bodies: all interneurons", "Cell bodies: other neurons", "Cell bodies: all astrocytes", "Cell bodies: all oligodendrocytes", "Cell bodies: all microglia and precursor cells"],
  of: (o) => cortical(o),
  blurb: 'A real column of human cerebral cortex from the surface to the white matter: pyramidal cells and interneurons, astrocytes, oligodendrocytes and microglia, and every capillary, where they really lie.',
};
