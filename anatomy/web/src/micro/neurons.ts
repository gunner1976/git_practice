import * as THREE from 'three';
import { type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * Five real neurons, side by side at one scale: tracings of single dye-filled cells from NeuroMorpho.Org (CC BY 4.0),
 * each made into tubes of the recorded thickness by pipeline/scans/neuromorpho (build.py, then install.py). Somebody
 * followed every branch of each cell under a light microscope and recorded its path and its width.
 * In micrometres, then enlarged by one factor. The only change made here is THICKER, and the scene says so.
 */
const R = {
  /** metres of the scene per micrometre: 400 times life size */
  U: 0.0004,
  /** added to the radius of every branch of each cell (pyramidal, Purkinje, motor, ganglion, mitral), so that branches thinner than a pixel can be seen. A drawing choice; the cell bodies are not changed */
  THICKER: [1.1, 0.35, 1.4, 0.6, 1.2] as number[],
  /** where each cell body stands along the row. Printed by pipeline/scans/neuromorpho/install.py, which leaves 150 um between one cell's box and the next: a drawing choice */
  AT: [486.6, 1637.1, 2451.5, 3333.1, 4522.0] as number[],
  /** pyramidal cell: cell body across; length of all dendrites (mm); of the apical dendrite and its branches (mm); how far it rises above the cell body. measured: 18.7 um; 16.2 mm; 4.5 mm; 373 um (our measurement of NeuroMorpho.Org cell NMO_107146, a layer 2-3 pyramidal cell of human neocortex; Molnár et al. 2016, eLife; https://neuromorpho.org/neuron_info.jsp?neuron_name=Fig1b_140312-1rm6_pyr) */
  PYR: [18.7, 16.2, 4.5, 373] as number[],
  /** pyramidal cell: basal dendrites leaving the cell body, and the ends of all dendrites. measured: 6 and 95 (our measurement of the same tracing) */
  PYR_TREE: [6, 95] as number[],
  /** pyramidal cell: length of all the axon traced (mm); its branch points; side branches of the main stem; how far below the cell body it was followed; its usual width. measured: 23.9 mm; 155; 13; 793 um; 0.29 um (our measurement of the same tracing) */
  PYR_AXON: [23.9, 155, 13, 793, 0.29] as number[],
  /** Purkinje cell: cell body across; length of all dendrites (mm); branch points; the fan wide and high; its thickness (the middle 90% of its points). measured: 29.2 um; 51.7 mm; 925; 444 by 436 um; 24 um (our measurement of NeuroMorpho.Org cell NMO_307495, a human Purkinje cell; Masoli et al. 2024, Commun Biol; https://neuromorpho.org/neuron_info.jsp?neuron_name=Human_PC) */
  PURK: [29.2, 51.7, 925, 444, 436, 24] as number[],
  /** motor neuron: cell body across; dendrites leaving it; length of all dendrites (mm); their ends; furthest reach in a straight line. measured: 40 um; 7; 54.3 mm; 135; 959 um (our measurement of NeuroMorpho.Org cell NMO_32021, a motor neuron of the calf muscle in the lumbar cord of a RAT; Rotterman et al. 2014, J Neurosci; https://neuromorpho.org/neuron_info.jsp?neuron_name=Alvarez-Control-Cell-1) */
  MOTOR: [40, 7, 54.3, 135, 959] as number[],
  /** motor neuron: length of the main axon traced (mm); its width near the cell body and further out; its side branches. measured: 1.4 mm; 2.6 um over the first 30 um, 8 to 11 um beyond 0.8 mm; 3 (our measurement of the same tracing) */
  MOTOR_AXON: [1.4, 2.6, 9, 3] as number[],
  /** ganglion cell: cell body across and high; length of all dendrites (mm); their ends; the tree across (the circle of equal area); its thickness (the middle 90% of its points). measured: 37.5 by 23.5 um; 9.6 mm; 131; 520 um; 12 um (our measurement of NeuroMorpho.Org cell NMO_110412, a ganglion cell of a human retina; Kántor et al. 2018, Front Cell Neurosci; https://neuromorpho.org/neuron_info.jsp?neuron_name=160107_B6_1) */
  GANGLION: [37.5, 23.5, 9.6, 131, 520, 12] as number[],
  /** mitral cell: cell body across; length of everything the file marks as apical (mm): the primary dendrite with its tuft is 1.05 mm of it, the rest (0.79 mm) is one side branch that leaves the stem 56 um of path from the centre of the cell body and does not go to the tuft; the tuft's ends; the tuft across. measured: 25.2 um; 1.85 mm; 24 of the 26 ends lie in a tuft 86 by 91 by 64 um (our measurement of NeuroMorpho.Org cell NMO_35112, a mitral cell of the olfactory bulb of a MOUSE; Fukunaga et al. 2012, Neuron; https://neuromorpho.org/neuron_info.jsp?neuron_name=IF04208) */
  MITRAL: [25.2, 1.85, 24, 90] as number[],
  /** mitral cell: lateral dendrites leaving the cell body; their length (mm); their furthest reach; length of axon traced. measured: 4; 12.1 mm; 841 um; 258 um (our measurement of the same tracing) */
  MITRAL_SIDE: [4, 12.1, 841, 258] as number[],
};

function neurons(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of real neurons needs its file of real data');
  const { U } = R, lift = 1.2, x0 = R.AT[0];
  const cells = ['pyramidal', 'purkinje', 'motor', 'ganglion', 'mitral'];
  /** a part of one cell: its branches made thicker by that cell's THICKER (cell bodies are left alone), then placed in the scene */
  const take = (name: string) => {
    const g = scan.get(name)!.clone(), t = name.endsWith('_soma') ? 0 : R.THICKER[cells.indexOf(name.split('_')[0])];
    if (t) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t); }
    g.translate(-x0, 0, 0).scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals();
    return g;
  };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 0.3) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  const G = (name: string, dx: number, dy: number) => { const geometry = take(name); return { geometry, label: far(geometry, dx, dy) }; };
  const [py, pu, mo, ga, mi] = [R.PYR, R.PURK, R.MOTOR, R.GANGLION, R.MITRAL];
  const parts: MicroPart[] = [
    { id: 'micro-nr-pyr-soma', name: 'Pyramidal cell: cell body', kind: `human cortex · ${py[0]} µm across`, cls: 'organ', color: [0.6, 0.42, 0.14], ...G('pyramidal_soma', 0, 1),
      clue: 'The part of the commonest excitatory neuron of the cerebral cortex that holds the nucleus: the signals gathered by all its branches add up here.',
      description: `The cell body (soma) of a pyramidal neuron from layer 2-3 of the human cerebral cortex: the nucleus and most of the cell's protein-making machinery. Pyramidal cells are the main excitatory neurons of the cortex (their transmitter is glutamate) and about two-thirds or more of its neurons. The currents from thousands of synapses on the dendrites add up here, and if the membrane at the start of the axon reaches threshold, an action potential fires. A real one is a rounded pyramid with its point up; the tracing records it only as a centre and a width, so it is shown as a ball ${py[0]} µm across.` },
    { id: 'micro-nr-pyr-apical', name: 'Pyramidal cell: apical dendrite', kind: `one stem · ${py[2]} mm of branches`, cls: 'organ', color: [0.3, 0.5, 0.22], ...G('pyramidal_apical_dendrites', 0, 1),
      clue: 'A single thick stem that leaves the tip of this cortical neuron, climbs toward the surface of the brain and branches there.',
      description: `One thick dendrite leaves the top of the cell body and climbs toward the surface of the brain, branching as it goes: here it rises ${py[3]} µm and its branches add up to ${py[2]} mm. Its far branches, in the outermost layer of the cortex, receive input from other areas of cortex and from the thalamus; signals from so far away are weakened on the way down, and voltage-gated channels in the dendrite help to carry them. In life the dendrites are studded with spines, each the site of one excitatory synapse; the tracing does not record them.` },
    { id: 'micro-nr-pyr-basal', name: 'Pyramidal cell: basal dendrites', kind: `${R.PYR_TREE[0]} stems from the base`, cls: 'organ', color: [0.16, 0.42, 0.52], ...G('pyramidal_basal_dendrites', -1, 0.2),
      clue: 'Several branching stems that spread sideways from the lower corners of this cortical neuron and collect input from its near neighbours.',
      description: `${R.PYR_TREE[0]} dendrites leave the base of the cell body and spread sideways, taking input mostly from neighbouring neurons. Apical and basal together, this cell has ${py[1]} mm of dendrite ending in ${R.PYR_TREE[1]} tips, all of it within about 0.7 mm of the cell body. Dendrites receive: thousands of synapses, excitatory (depolarising, mostly on spines) and inhibitory (hyperpolarising, many on the shafts and cell body), whose graded potentials add up in space and time (summation).` },
    { id: 'micro-nr-pyr-axon', name: 'Pyramidal cell: axon', kind: `${R.PYR_AXON[0]} mm traced · ${R.PYR_AXON[4]} µm thin`, cls: 'organ', color: [0.6, 0.2, 0.16], ...G('pyramidal_axon', 0.6, -1),
      clue: 'The one process of this cortical neuron that sends rather than receives: it leaves the base, heads for the white matter and gives off many fine side branches on the way.',
      description: `The single axon leaves the base of the cell body and runs down toward the white matter; the tracing follows it ${R.PYR_AXON[3]} µm below the cell body and stops there (the file does not record why). On the way the main stem gives off ${R.PYR_AXON[2]} side branches (collaterals), which branch again and again (${R.PYR_AXON[1]} branch points) and synapse on neighbouring cells: ${R.PYR_AXON[0]} mm of axon in all, more than the dendrites, and typically only ${R.PYR_AXON[4]} µm wide. Layer 2-3 pyramidal cells send their main axon to other areas of cortex, some through the corpus callosum to the other hemisphere. The action potential starts at the initial segment, where voltage-gated sodium channels are densest. Myelin and synaptic endings are not recorded in a tracing.` },

    { id: 'micro-nr-purk-soma', name: 'Purkinje cell: cell body', kind: `human cerebellum · ${pu[0]} µm across`, cls: 'organ', color: [0.55, 0.3, 0.5], ...G('purkinje_soma', 0, -1),
      clue: 'The large flask-shaped part, holding the nucleus, of the only neuron whose axon leaves the cortex of the cerebellum.',
      description: `The cell body of a human Purkinje cell, ${pu[0]} µm across: among the largest in the brain. Purkinje cells stand in a single row between the molecular and granular layers of the cerebellar cortex. Their axons are the only output of that cortex, and they are inhibitory (GABA): they end on the deep cerebellar nuclei, which in turn drive the motor pathways. The axon was not traced, so it is not shown. Shown as a ball, because the tracing records the cell body only as a centre and a width.` },
    { id: 'micro-nr-purk-fan', name: 'Purkinje cell: dendritic fan', kind: `${pu[1]} mm of branches · ${pu[5]} µm thick`, cls: 'organ', color: [0.36, 0.22, 0.6], ...G('purkinje_dendrites', 0, 1),
      clue: 'An enormous tree of branches flattened into a single sheet, set at right angles to the fibres that run through it by the hundred thousand.',
      description: `The most elaborate dendritic tree in the nervous system, and flat: here ${pu[3]} by ${pu[4]} µm across but only about ${pu[5]} µm thick (turn it to see). It holds ${pu[1]} mm of dendrite and ${pu[2]} branch points, three times the dendrite of the pyramidal cell beside it. The parallel fibres of the granule cells run through the fan at right angles, each making a synapse or two as it passes: well over a hundred thousand excitatory synapses on one cell. One climbing fibre from the inferior olive of the brainstem wraps the thick branches and excites the cell powerfully; it signals errors, and weakens the parallel-fibre synapses active at that moment (long-term depression), which is one way a movement is learned.` },

    { id: 'micro-nr-motor-soma', name: 'Motor neuron: cell body', kind: `rat spinal cord · ${mo[0]} µm across`, cls: 'organ', color: [0.62, 0.36, 0.12], ...G('motor_soma', 0.3, 1),
      clue: 'The large nucleus-holding part of the cell in the ventral horn of the spinal cord that is the final common path to a muscle.',
      description: `The cell body of an alpha motor neuron, ${mo[0]} µm across, from the ventral horn of the lumbar spinal cord of a rat (no motor neuron from a human spinal cord has been traced and openly shared, only ones grown from stem cells in a dish; the plan is the same). This one drives fibres of the calf muscle. It is a lower motor neuron: everything the nervous system does to move that muscle ends on this cell, and damage to it gives weakness, wasting and lost reflexes. It is a multipolar neuron: many dendrites and one axon. The cell body follows the outlines that were recorded at successive depths of focus.` },
    { id: 'micro-nr-motor-dend', name: 'Motor neuron: dendrites', kind: `${mo[1]} stems · ${mo[2]} mm of branches`, cls: 'organ', color: [0.14, 0.45, 0.42], ...G('motor_dendrites', -0.4, 1),
      clue: 'Stems that leave this spinal cell in every direction and reach nearly a millimetre: the stretch receptors of its own muscle synapse directly on them.',
      description: `${mo[1]} dendrites leave the cell body in all directions and reach as far as ${mo[4]} µm, through much of the grey matter and into the white: ${mo[2]} mm of dendrite ending in ${mo[3]} tips. On them and on the cell body end tens of thousands of synapses: the sensory fibres from the stretch receptors (muscle spindles) of the same muscle, directly, which makes the one-synapse stretch reflex; interneurons of the cord, excitatory and inhibitory; and fibres descending from the brain (upper motor neurons). The cell fires when their summed effect at the start of the axon reaches threshold.` },
    { id: 'micro-nr-motor-axon', name: 'Motor neuron: axon', kind: `first ${R.MOTOR_AXON[0]} mm of it`, cls: 'organ', color: [0.6, 0.16, 0.2], ...G('motor_axon', 0, -1),
      clue: 'The thick process that leaves this spinal cell by the ventral root, runs the whole way to a muscle and releases acetylcholine there.',
      description: `The axon leaves by the ventral root and runs, without a synapse, all the way to the muscle, where each of its end branches forms a neuromuscular junction and releases acetylcholine onto nicotinic receptors. One motor neuron and all the muscle fibres it drives are a motor unit. Only the first ${R.MOTOR_AXON[0]} mm was traced; in a person such an axon can be a metre long. It is ${R.MOTOR_AXON[1]} µm wide at first and about ${R.MOTOR_AXON[2]} µm further out: a large axon, and in life myelinated, so that it conducts fast, the impulse jumping from node to node (saltatory conduction). Its ${R.MOTOR_AXON[3]} side branches turn back into the grey matter: such branches excite small inhibitory interneurons (Renshaw cells), which inhibit the same and neighbouring motor neurons (negative feedback). In the file a thin side branch of the axon is also tied to the cell body by a straight link 128 µm long that nobody traced; that link is left out.` },

    { id: 'micro-nr-rgc-soma', name: 'Retinal ganglion cell: cell body', kind: `human retina · ${ga[0]} µm across`, cls: 'organ', color: [0.6, 0.45, 0.12], ...G('ganglion_soma', 0.2, -1),
      clue: 'The nucleus-holding part of the output neuron of the eye: its axon, with about a million others, forms the optic nerve.',
      description: `The cell body of a large ganglion cell from a human retina, ${ga[0]} µm across and ${ga[1]} µm high. Ganglion cells are the output neurons of the retina: photoreceptors signal to bipolar cells, and bipolar cells to these. Their axons run across the inner surface of the retina to the optic disc and leave as the optic nerve, about a million in each eye, to the lateral geniculate nucleus of the thalamus and other targets. They fire action potentials; photoreceptors and bipolar cells signal with graded potentials only. The axon was not traced, so it is not shown.` },
    { id: 'micro-nr-rgc-dend', name: 'Retinal ganglion cell: dendrites', kind: `flat tree · ${ga[4]} µm across`, cls: 'organ', color: [0.2, 0.4, 0.6], ...G('ganglion_dendrites', 0, 1),
      clue: 'A flat tree spread within one thin layer of the eye’s inner lining: its width sets the patch of the visual field this output neuron answers to.',
      description: `The dendrites spread flat within the inner plexiform layer of the retina: ${ga[2]} mm of dendrite ending in ${ga[3]} tips, in a tree about ${ga[4]} µm across but only about ${ga[5]} µm thick (you are looking down on the retina; turn it to see it edge-on). They collect from bipolar cells (excitatory, glutamate) and amacrine cells (mostly inhibitory). The spread of the tree sets the cell's receptive field: a wide cell like this one pools many photoreceptors, which makes it sensitive but coarse, while the small ganglion cells of the fovea each answer to a single cone, which is why sight is sharpest there.` },

    { id: 'micro-nr-mit-soma', name: 'Mitral cell: cell body', kind: `mouse olfactory bulb · ${mi[0]} µm across`, cls: 'organ', color: [0.58, 0.4, 0.2], ...G('mitral_soma', 0, -1),
      clue: 'The nucleus-holding part of the principal neuron of the bulb that lies above the roof of the nose: the second cell on the pathway of smell.',
      description: `The cell body of a mitral cell from the olfactory bulb of a mouse, ${mi[0]} µm across (no human mitral cell has been traced and openly shared; the plan is the same). Mitral cells are the output neurons of the bulb, excitatory (glutamate), and the second neurons of the pathway of smell: receptor neuron in the nose → mitral cell → olfactory cortex. Shown as a ball, because the tracing records the cell body only as a centre and a width.` },
    { id: 'micro-nr-mit-tuft', name: 'Mitral cell: primary dendrite and tuft', kind: `to one glomerulus · tuft ${mi[3]} µm`, cls: 'organ', color: [0.3, 0.52, 0.2], ...G('mitral_apical_dendrites', 0.3, 1),
      clue: 'A single unbranched stem that rises to one ball of tangled endings, where the axons of receptor cells in the nose, all carrying the same receptor, synapse on it.',
      description: `One dendrite rises from the cell body and ends in a tuft (a textbook mitral cell's stem does not branch on the way; in this tracing it gives off one long side branch about 50 µm above the cell body, which runs sideways like a lateral dendrite): ${mi[2]} of its tips lie in a ball about ${mi[3]} µm across, which is the size of one glomerulus. In the glomerulus the axons of olfactory receptor neurons synapse on the tuft, and all the receptor neurons that reach one glomerulus carry the same odorant receptor (a G-protein-coupled receptor; each receptor neuron expresses just one kind of about 400 in people, 1,000 in mice). So each mitral cell listens to one receptor type, and a smell is read as the pattern of active glomeruli.` },
    { id: 'micro-nr-mit-lateral', name: 'Mitral cell: lateral dendrites', kind: `${R.MITRAL_SIDE[0]} stems · reach ${R.MITRAL_SIDE[2]} µm`, cls: 'organ', color: [0.15, 0.45, 0.55], ...G('mitral_basal_dendrites', -1, 0),
      clue: 'Long sparsely branched stems that run sideways within one layer of the bulb, where small inhibitory cells without axons link each output neuron to its neighbours.',
      description: `${R.MITRAL_SIDE[0]} dendrites leave the sides of the cell body and run sideways within one layer of the bulb for up to ${R.MITRAL_SIDE[2]} µm: ${R.MITRAL_SIDE[1]} mm in all. They make two-way synapses with granule cells, small inhibitory neurons (GABA) that have no axon: the mitral dendrite excites the granule cell, and the granule cell inhibits it and its neighbours in return. This lateral inhibition sharpens the contrast between glomeruli, as it does between neighbouring cells in the retina.` },
    { id: 'micro-nr-mit-axon', name: 'Mitral cell: axon', kind: `first ${R.MITRAL_SIDE[3]} µm of it`, cls: 'organ', color: [0.6, 0.2, 0.14], ...G('mitral_axon', 0.4, -1),
      clue: 'It leaves the deep side of this neuron of the bulb and joins the tract that runs straight to the cortex of smell, with no relay in the thalamus.',
      description: `The axon leaves the deep side of the cell body; only its first ${R.MITRAL_SIDE[3]} µm was traced. The axons of the mitral cells gather as the olfactory tract and run to the olfactory (piriform) cortex, the amygdala and the entorhinal cortex, without first relaying in the thalamus: smell is the only sense whose pathway reaches the cortex that way. The link to the amygdala and, through the entorhinal cortex, to the hippocampus is why smells call up emotion and memory so strongly.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size, and the same for all five, so their sizes can be compared. From the left: a pyramidal cell of human cerebral cortex, a human Purkinje cell (cerebellum), a motor neuron of a rat's spinal cord, a ganglion cell of a human retina and a mitral cell of a mouse's olfactory bulb. They are set in a row to be compared; they do not lie side by side in the body.`,
    'Real: each is a tracing of one cell that was filled with dye (the pyramidal, motor and mitral cells while alive; the retinal cell, and to judge by the donor\'s age most likely the Purkinje cell, in tissue preserved after death), then followed branch by branch under a light microscope, its path and width recorded (from the open database NeuroMorpho.Org). Every branch shown is one that was traced, in its recorded place.',
    `The change you can see: the branches are mostly thinner than a pixel of a phone (dendrites about 0.7 to 1.4 µm wide, the pyramidal cell's axon 0.3 µm), so every branch is drawn thicker on all sides, by ${R.THICKER[0]} µm for the pyramidal cell, ${R.THICKER[1]} for the Purkinje cell, ${R.THICKER[2]} for the motor neuron, ${R.THICKER[3]} for the ganglion cell and ${R.THICKER[4]} for the mitral cell. Branching is unchanged, and the lengths quoted are those of the full tracings. To fit a phone, wiggles finer than a micrometre or two were straightened (the drawn Purkinje branches are 14% shorter along their path than the tracing), and for the motor neuron and the ganglion cell the depth steps of the tracing and the stacked outlines of the cell body were lightly smoothed.`,
    'What a tracing leaves out: dendritic spines, synapses, myelin and the inside of the cell. Three cell bodies were recorded only as a centre and a width and are shown as balls. Axons stop where they left the piece of tissue or were not followed (the Purkinje and ganglion cells have none traced). The database rates the dendrites of the Purkinje, ganglion and mitral cells as only moderately complete, so some of their branches were probably lost and their lengths and tip counts are minimums. Whether shrinkage of the tissue was corrected is recorded only for the motor neuron (it was).',
    'What to compare: where the input arrives (dendrites) and where the output leaves (axon); the flat trees of the Purkinje and ganglion cells against the trees of the others that fill space; one axon per cell, however many dendrites.',
  ];
  return { parts, facts };
}

/**
 * From input to output in one neuron, as motion, on the five real cells. The shapes are real; nothing was recorded from
 * these cells. Colour is laid over whole parts in the textbook order: dendrites, cell body, axon. Labelled 'schematic'.
 */
const SIGNAL = {
  /** resting potential, threshold and peak of the action potential, mV, and how long the spike lasts, ms. measured: -70 mV "most commonly used"; the voltage-gated sodium channels open at -55 mV; the peak is +30 mV; depolarization and repolarization take place "within approximately 2 milliseconds" (OpenStax Anatomy and Physiology 2e, section 12.4 The Action Potential; https://openstax.org/books/anatomy-and-physiology-2e/pages/12-4-the-action-potential) */
  REST: -70, THRESHOLD: -55, PEAK: 30, SPIKE_MS: 2,
  /** how long one round plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 16,
};
function inToOut(): Motion {
  const input: Vec3 = [1, 0.85, 0.3], sum: Vec3 = [1, 0.6, 0.15], spike: Vec3 = [1, 0.3, 0.2];
  const dend = (part: string): Track => ({ kind: 'keys', part, glow: 0.35, keys: [{ at: 0.1, color: input, tint: 0 }, { at: 0.2, color: input, tint: 0.6 }, { at: 0.42, color: input, tint: 0.6 }, { at: 0.56, color: input, tint: 0 }] });
  const soma = (part: string): Track => ({ kind: 'keys', part, glow: 0.6, keys: [{ at: 0.3, color: sum, tint: 0 }, { at: 0.5, color: sum, tint: 0.9 }, { at: 0.6, color: sum, tint: 0.9 }, { at: 0.72, color: sum, tint: 0 }] });
  const axon = (part: string): Track => ({ kind: 'keys', part, glow: 0.9, keys: [{ at: 0.55, color: spike, tint: 0 }, { at: 0.58, color: spike, tint: 1 }, { at: 0.7, color: spike, tint: 1 }, { at: 0.8, color: spike, tint: 0 }] });
  return {
    kind: 'schematic', seconds: SIGNAL.SPIKE_MS / 1000, shown: SIGNAL.SHOWN_DRAWN, loop: true, span: 'The spike itself', uneven: true,
    note: 'The shapes are real: each cell was traced from a real neuron. The movement is drawn: nothing was recorded from these cells. Colour is laid over each whole part in the textbook order (input on the dendrites, adding up at the cell body, an impulse in the axon); it does not show where on a dendrite a synapse lies or how fast anything travels. The voltages and the length of the spike are textbook values (OpenStax).',
    scale: `Only the spike is timed from a source: about ${SIGNAL.SPIKE_MS} ms. The slower build-up on the dendrites before it is not to scale, and all five cells are shown firing together only so that they can be compared.`,
    phases: [
      { at: 0, name: 'At rest',
        text: `Each neuron sits at its resting potential, about ${SIGNAL.REST} mV, inside negative. Whatever its shape, it is read the same way: dendrites and cell body receive, the axon sends.` },
      { at: 0.1, name: 'Synapses excite the dendrites',
        text: 'Transmitter from other cells opens ion channels on the dendrites. Each excitatory synapse gives a small depolarisation (an EPSP), each inhibitory one a small hyperpolarisation (an IPSP). These are graded potentials: their size varies, and they fade as they spread. The shape of the tree decides whom the cell listens to: the flat fan of the Purkinje cell, the single tuft of the mitral cell.' },
      { at: 0.3, name: 'Adding up at the cell body',
        text: `The potentials from all over the tree add up where the axon leaves the cell body: many synapses at once (spatial summation), or one firing again and again (temporal summation). If the sum reaches threshold, about ${SIGNAL.THRESHOLD} mV, the cell fires; if not, nothing is sent.` },
      { at: 0.56, name: 'The axon fires',
        text: `At threshold the voltage-gated Na⁺ channels open and an action potential starts at the beginning of the axon: up to about +${SIGNAL.PEAK} mV and back within about ${SIGNAL.SPIKE_MS} ms. It is all-or-none, the same size every time, and it does not fade as it travels. A stronger input means more spikes a second, not bigger ones.` },
      { at: 0.78, name: 'Output, and ready again',
        text: 'At the axon\'s endings the impulse releases transmitter onto the next cells. Behind the impulse the Na⁺ channels are inactivated for a moment (the refractory period), so it runs one way only. For the Purkinje and ganglion cells no axon was traced, so none lights up; they have one.' },
    ],
    tracks: [
      dend('Pyramidal cell: apical dendrite'), dend('Pyramidal cell: basal dendrites'), soma('Pyramidal cell: cell body'), axon('Pyramidal cell: axon'),
      dend('Purkinje cell: dendritic fan'), soma('Purkinje cell: cell body'),
      dend('Motor neuron: dendrites'), soma('Motor neuron: cell body'), axon('Motor neuron: axon'),
      dend('Retinal ganglion cell: dendrites'), soma('Retinal ganglion cell: cell body'),
      dend('Mitral cell: primary dendrite and tuft'), soma('Mitral cell: cell body'), axon('Mitral cell: axon'),
    ],
  };
}

export const scene: MicroScene = {
  key: 'neurons', title: 'Real neurons: five traced cells', view: [0.15, 0.05, 1], organ: ['Brain'], study: ['nervous'], first: 'Pyramidal cell: basal dendrites', wide: 1.25, build: neurons, motion: inToOut(),
  names: ["Pyramidal cell: cell body", "Pyramidal cell: apical dendrite", "Pyramidal cell: basal dendrites", "Pyramidal cell: axon", "Purkinje cell: cell body", "Purkinje cell: dendritic fan", "Motor neuron: cell body", "Motor neuron: dendrites", "Motor neuron: axon", "Retinal ganglion cell: cell body", "Retinal ganglion cell: dendrites", "Mitral cell: cell body", "Mitral cell: primary dendrite and tuft", "Mitral cell: lateral dendrites", "Mitral cell: axon"],
  of: () => false,                 // real cells from five regions: offered on the routes (zoom.ts), not as what one structure is made of
  blurb: 'Five real nerve cells, traced branch by branch under the microscope and shown at one scale: a pyramidal cell, a Purkinje cell, a motor neuron, a retinal ganglion cell and a mitral cell.',
};
