import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The retina, beside the fovea (the parafovea). In micrometres, then enlarged by one factor. "reference": the usual value of
 * histology texts (see the README for which were checked against a source).
 */
const R = {
  /** metres of the scene per micrometre: 1600 times life size */
  U: 1.6e-3,
  /** pigment epithelium: height and width of a cell. measured: RPE cell row-to-row spacing 13.8 +/- 1.1 um at 3 deg and 13.7 +/- 0.7 um at 7 deg; histologic RPE thickness in macula 10.3 +/- 2.8 um (Liu, Kocaoglu et al. 2016 Invest Ophthalmol Vis Sci (PMC4970801); https://pmc.ncbi.nlm.nih.gov/articles/PMC4970801/) */
  RPE: [12, 14] as [number, number],
  /** rod outer segment: length and width. measured: human rod outer segment diameter 2 um, length 25 um (BioNumbers 109779 (Rodieck 1998, The First Steps in Seeing, p.545); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=109779) */
  ROD_OS: [25, 2] as [number, number],
  /** cone outer segment (shorter and tapered) and the width of its inner segment. measured: primate cone outer segment length 13 um, diameter 3 um at base tapering to 1 um at tip (Pflugers Arch 2007;454:805, Table 2 Physical dimensions of the outer segment (PMC2877390); https://pmc.ncbi.nlm.nih.gov/articles/PMC2877390/table/T2/). The inner-segment width of 6 um was NOT found directly: the nearest figure is a minimum cone-to-cone spacing of 6-8 um in peripheral human retina (snippet) */
  CONE: [13, 6] as [number, number],
  /** inner segments. measured: inner segment length = myoid + ellipsoid: rods 12 + 17 = 29 um; foveal cones 14 + 20 = 34 um; perifoveal cones 13 + 16 = 29 um (Spaide and Curcio 2011, Retina 31:1609 (PMC3619110), Table 1; https://pmc.ncbi.nlm.nih.gov/articles/PMC3619110/) */
  IS: 30,
  /** the layers above: outer nuclear, outer plexiform, inner nuclear, inner plexiform, ganglion cells, nerve fibres. measured: beside the fovea 71, 30, 40, 40, 49 and 23 um, the whole retina 335 um; further out 294 um (Beijing Eye Study, BMC Ophthalmol 2020;20:49, Table 2, 384 eyes by OCT; https://pmc.ncbi.nlm.nih.gov/articles/PMC7017623/) */
  ONL: 71, OPL: 30, INL: 40, IPL: 40, GCL: 49, NFL: 23,
  /** a ganglion cell body. measured: parasol retinal ganglion cell soma 16.5 um (BioNumbers 112285 (Dacey and Petersen 1992); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=112285). One cell type only; midget cell soma size not found */
  GANGLION: 16,
  /** rods to each cone, over the whole retina. measured: mean 92 million rods (77.9-107.3) and 4.6 million cones (4.08-5.29), ratio 20 to 1 (Curcio et al. 1990 J Comp Neurol 292:497 (PubMed 2324310); https://pubmed.ncbi.nlm.nih.gov/2324310/). Seen in search-result snippets of the abstract */
  RODS_PER_CONE: 20,
};

function retina() {
  const { U } = R, rand = rng(29);
  const yOS = R.RPE[0], yIS = yOS + R.ROD_OS[0], yONL = yIS + R.IS, yOPL = yONL + R.ONL, yINL = yOPL + R.OPL, yIPL = yINL + R.INL, yGCL = yIPL + R.IPL, yNFL = yGCL + R.GCL, top = yNFL + R.NFL;
  const rpe: THREE.BufferGeometry[] = [], chor: THREE.BufferGeometry[] = [];
  for (let i = -5; i <= 5; i++) for (let j = -1; j <= 1; j++) rpe.push(new THREE.CylinderGeometry(R.RPE[1] / 2 - 0.2, R.RPE[1] / 2 - 0.2, R.RPE[0], 6).translate(i * 12.1 + (j & 1 ? 6.05 : 0), R.RPE[0] / 2, j * 10.5));
  for (const z of [-12, 0, 12]) chor.push(tube([V(-64, -9, z), V(-20, -11, z + 3), V(20, -8, z - 3), V(64, -9, z)], 5, 8, 4));
  for (const x of [-40, 5, 45]) chor.push(stick(V(x, -9.5, -12), V(x, -9.5, 12), 4, 8));
  // rods and cones: about twenty rods to a cone
  const spots: THREE.Vector3[] = [], coneAt: THREE.Vector3[] = [];
  for (let i = 0; i < 32; i++) for (let j = 0; j < 9; j++) { const p = V(-56 + i * 3.6 + (j & 1 ? 1.8 : 0), 0, -14.4 + j * 3.6); if ((i * 7 + j * 5) % 23 === 0 && i > 0 && i < 31) coneAt.push(p); else spots.push(p); }
  const rods: THREE.BufferGeometry[] = [], cones: THREE.BufferGeometry[] = [];
  let rodAt = V(0, 0, -99), cnAt = V(0, 0, -99);
  for (const p of spots) {
    if (coneAt.some((c) => c.distanceTo(p) < 4.4)) continue;
    const soma = yONL + 9 + rand() * (R.ONL - 14);
    rods.push(new THREE.CylinderGeometry(R.ROD_OS[1] / 2, R.ROD_OS[1] / 2, yONL - yOS, 6).translate(p.x, (yOS + yONL) / 2, p.z), stick(V(p.x, yONL, p.z), V(p.x, yOPL + 4, p.z), 0.35, 4), blob(2.6, 2.9, 2.6, p.x, soma, p.z, 6), blob(1.1, 1.1, 1.1, p.x, yOPL + 4, p.z, 6));
    if (p.z > rodAt.z || (p.z === rodAt.z && Math.abs(p.x + 30) < Math.abs(rodAt.x + 30))) rodAt = p;
  }
  for (const p of coneAt) {
    cones.push(stick(V(p.x, yIS - R.CONE[0], p.z), V(p.x, yIS + 1, p.z), 0.6, 6, true, 1.7), blob(R.CONE[1] / 2, 14.5, R.CONE[1] / 2, p.x, yIS + 15, p.z, 10), blob(3.3, 3.6, 3.3, p.x, yONL + 4.5, p.z, 8), stick(V(p.x, yONL + 6, p.z), V(p.x, yOPL + 3, p.z), 0.6, 5), blob(3.2, 1.6, 3.2, p.x, yOPL + 4, p.z, 8));
    if (p.z > cnAt.z) cnAt = p;
  }
  // the cells they pass the signal to
  const bip: THREE.BufferGeometry[] = [], hor: THREE.BufferGeometry[] = [], ama: THREE.BufferGeometry[] = [], gan: THREE.BufferGeometry[] = [], fib: THREE.BufferGeometry[] = [], mul: THREE.BufferGeometry[] = [];
  let bipAt = V(0, 0, -99);
  for (let k = 0; k < 26; k++) {
    const x = -54 + (k % 13) * 9 + rand() * 4, z = (k < 13 ? 9 : -6) + (rand() - 0.5) * 8, y = yINL + 11 + rand() * 18, end = yIPL + 8 + rand() * 26;
    bip.push(blob(3.2, 3.8, 3.2, x, y, z, 8), stick(V(x, yOPL + 10, z), V(x, y, z), 0.5, 4), stick(V(x, yOPL + 10, z), V(x - 2.5, yOPL + 5, z + 1), 0.35, 4), stick(V(x, yOPL + 10, z), V(x + 2.5, yOPL + 5, z - 1), 0.35, 4), stick(V(x, y, z), V(x, end, z), 0.5, 4), blob(1.4, 1.4, 1.4, x, end, z, 6));
    if (z > bipAt.z) bipAt = V(x, y, z + 3);
  }
  for (let k = 0; k < 5; k++) {
    const x = -46 + k * 23, z = k % 2 ? -8 : 12, c = V(x, yINL + 5, z);
    hor.push(blob(4.2, 3.4, 4.2, c.x, c.y, c.z, 8));
    for (const [dx, dz] of [[-1, 0.2], [1, -0.2], [-0.6, -0.5], [0.6, 0.5]]) hor.push(tube([c, V(x + dx * 12, yOPL + 12, z + dz * 10), V(x + dx * 26, yOPL + 8, z + dz * 16)], 0.55, 4, 3));
  }
  for (let k = 0; k < 5; k++) {
    const x = -52 + k * 24, z = k % 2 ? 11 : -9, c = V(x, yIPL - 5, z);
    ama.push(blob(4.2, 3.6, 4.2, c.x, c.y, c.z, 8));
    for (const [dx, dz, h] of [[-1, 0.2, 14], [1, -0.2, 22], [-0.5, -0.6, 28], [0.5, 0.6, 10]]) ama.push(tube([c, V(x + dx * 10, yIPL + h * 0.7, z + dz * 8), V(x + dx * 24, yIPL + h, z + dz * 14)], 0.5, 4, 3));
  }
  for (let k = 0; k < 6; k++) {
    const x = -48 + k * 20, z = k % 2 ? -7 : 9, c = V(x, yGCL + 12 + (k % 2) * 24, z), lane = yNFL + 3 + (k % 4) * 5;
    gan.push(blob(R.GANGLION / 2, R.GANGLION / 2, R.GANGLION / 2, c.x, c.y, c.z, 12));
    for (const [dx, dz, h] of [[-1, 0.3, 14], [1, -0.3, 22], [0.1, 0.8, 30]]) gan.push(tube([c, V(x + dx * 7, yIPL + h + 8, z + dz * 6), V(x + dx * 17, yIPL + h, z + dz * 12)], 0.7, 5, 3));
    fib.push(tube([c, V(x - 5, lane - 1, z), V(x - 14, lane, z), V(-62, lane, z)], 0.8, 5, 4));
  }
  for (let k = 0; k < 12; k++) { const z = -15 + rand() * 30, y = yNFL + 2 + rand() * 19; fib.push(stick(V(-62, y, z), V(62, y, z), 0.7, 5)); }
  for (const [x, z] of [[-30, 15.5], [12, 15.5], [50, -3]]) mul.push(stick(V(x, yONL, z), V(x, top - 7, z), 1.1, 6), blob(2.6, 5, 2.6, x, yINL + 20, z, 8), stick(V(x, top - 7, z), V(x, top, z), 1.1, 8, true, 5), stick(V(x, yONL, z), V(x, yONL + 1, z), 3, 8, true, 3));

  const mid = top / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-re-rod', name: 'Rods', kind: `outer segment ${um(R.ROD_OS[0])} × ${um(R.ROD_OS[1])}`, cls: 'organ', color: [0.5, 0.3, 0.62], geometry: fin(merge(rods)), label: at(V(rodAt.x, (yOS + yIS) / 2, rodAt.z + 1)),
      clue: 'By far the more numerous light-sensing cell. So sensitive that it works in dim light, but it gives no colour and little detail; there are none at the very centre of gaze.',
      description: 'About 92 million in each eye on average (78 to 107 million), mostly away from the centre. The outer segment is a stack of membrane discs loaded with rhodopsin (opsin holding 11-cis retinal). In the dark the cell is depolarized: cGMP holds cation channels (Na⁺ and Ca²⁺) open, and it releases glutamate steadily. Light turns the retinal to all-trans; rhodopsin activates the G protein transducin, which activates a phosphodiesterase; cGMP falls, the channels close, the cell hyperpolarizes and releases less glutamate. One photon can be detected. Rods saturate in daylight; many converge on one ganglion cell, so they give sensitivity and not sharpness.' },
    { id: 'micro-re-cone', name: 'Cones', kind: `inner segment ${um(R.CONE[1])} across`, cls: 'organ', color: [0.25, 0.55, 0.4], geometry: fin(merge(cones)), label: at(V(cnAt.x, yIS + 14, cnAt.z + 3)),
      clue: 'The light-sensing cell of daylight, colour and fine detail. It comes in three kinds, and it is packed tightly at the centre of gaze, where there is nothing else.',
      description: 'About 4.6 million (4.1 to 5.3 million), spread over the whole retina but packed most densely in the fovea (the centre of the macula), whose central floor (the foveola) has only cones, each with nearly its own line to the brain: the sharpest vision. Three kinds, with opsins that absorb best at short, medium and long wavelengths (blue, green, red); colour is the comparison between them. They need more light than rods and respond faster. The transduction is the same as in a rod.' },
    { id: 'micro-re-rpe', name: 'Pigment epithelium', kind: `cells ${um(R.RPE[0])} tall`, cls: 'vein', color: [0.24, 0.14, 0.1], geometry: fin(merge(rpe)), label: at(V(-30, R.RPE[0] * 0.6, 17)),
      clue: 'A single layer of dark cells behind the light-sensing cells. It soaks up stray light, recycles the light-catching molecule, and eats the worn tips of the cells in front of it.',
      description: 'One layer of cells full of melanin, between the photoreceptors and the choroid. It absorbs light that was not caught (so it does not scatter), turns all-trans retinal back to 11-cis, eats the old discs shed from the tips of the outer segments, and forms the barrier between the blood of the choroid and the retina. A detached retina separates here.' },
    { id: 'micro-re-choroid', name: 'Choroid capillaries', kind: 'blood supply of the rods and cones', cls: 'artery', color: [0.7, 0.12, 0.1], geometry: fin(merge(chor)), label: at(V(30, -6, 15)),
      clue: 'A dense bed of wide, leaky vessels behind the retina. The light-sensing cells, among the most oxygen-hungry cells in the body, are fed from here by diffusion.',
      description: 'The choroid is the vascular coat between the retina and the sclera. Its inner bed of wide, leaky capillaries feeds the outer third of the retina (the rods and cones) by diffusion across the pigment epithelium; the inner layers are fed by the retinal vessels that enter with the optic nerve.' },
    { id: 'micro-re-bipolar', name: 'Bipolar cells', kind: 'rod or cone → ganglion cell', cls: 'organ', color: [0.75, 0.52, 0.18], geometry: fin(merge(bip)), label: at(bipAt),
      clue: 'The middle cell of the straight-through path: it takes the signal from the light-sensing cells and hands it to the cells whose axons leave the eye.',
      description: 'The second cell of the direct path: photoreceptor → bipolar cell → ganglion cell. Its body is in the inner nuclear layer. It does not fire action potentials: it answers with graded changes in voltage. Some are excited by glutamate and some inhibited by it, so some signal "light on" and others "light off".' },
    { id: 'micro-re-horizontal', name: 'Horizontal cells', kind: 'sideways links at the first synapse', cls: 'organ', color: [0.28, 0.48, 0.75], geometry: fin(merge(hor)), label: at(V(-46 + 23, yINL + 6, -8 + 4)),
      clue: 'It spreads sideways where the light-sensing cells meet the next cell, and lets each one hold down its neighbours. That sharpens edges and contrast.',
      description: 'Cells whose processes run sideways in the outer plexiform layer, linking photoreceptors with their neighbours. They give lateral inhibition: a lit photoreceptor suppresses the signal from those around it, which sharpens edges and contrast (the centre-surround receptive field).' },
    { id: 'micro-re-amacrine', name: 'Amacrine cells', kind: 'sideways links at the second synapse', cls: 'organ', color: [0.7, 0.33, 0.5], geometry: fin(merge(ama)), label: at(V(-52 + 24, yIPL - 4, 11 + 4)),
      clue: 'A cell with no axon, spreading sideways where the middle cells meet the output cells. It shapes the signal there, among other things for movement and changes in brightness.',
      description: 'Cells without an axon whose processes spread in the inner plexiform layer, between bipolar and ganglion cells. Like the horizontal cells they work sideways; they shape the timing of the signal and the detection of movement.' },
    { id: 'micro-re-ganglion', name: 'Ganglion cells', kind: `cell body ${um(R.GANGLION)}`, cls: 'nerve', color: [0.8, 0.68, 0.25], geometry: fin(merge(gan)), label: at(V(-48 + 40, yGCL + 13, 9 + 7)),
      clue: 'The output cell of the retina, and the one whose action potentials carry the signal out of the eye. About a million of them serve more than a hundred million light-sensing cells.',
      description: 'The output cells: about 1.2 million in each eye, and the neurons whose action potentials carry the signal out of the eye (the cells before them on the direct path use graded potentials; some amacrine cells also fire). Each gathers from many rods (convergence: sensitivity) or from very few cones (acuity). Their axons run across the inner face of the retina to the optic disc.' },
    { id: 'micro-re-fibres', name: 'Optic nerve fibres', kind: 'axons of the ganglion cells', cls: 'nerve', color: [0.62, 0.56, 0.3], geometry: fin(merge(fib)), label: at(V(34, yNFL + 9, 14)),
      clue: 'They run across the inner face of the retina and all leave at one spot, where there is no room for light-sensing cells: the blind spot.',
      description: 'The axons of the ganglion cells. They run over the surface of the retina, unmyelinated (myelin would block the light), to the optic disc, where they turn and leave as the optic nerve. The disc has no photoreceptors: the blind spot. At the optic chiasm the fibres from the nasal half of each retina cross; they relay in the lateral geniculate nucleus of the thalamus and reach the visual cortex of the occipital lobe.' },
    { id: 'micro-re-muller', name: 'Müller cells', kind: 'glia spanning the retina', cls: 'fascia', color: [0.4, 0.46, 0.5], geometry: fin(merge(mul)), label: at(V(-30, yIPL + 20, 16.6)),
      clue: 'Not a neuron: the supporting cell of the retina, reaching from its inner face to the feet of the light-sensing cells.',
      description: 'The glial cells of the retina. Each spans nearly its whole thickness, from the inner limiting membrane to the outer limiting membrane (the line of junctions at the base of the inner segments), supporting the neurons and clearing transmitter and potassium.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. The retina drawn is ${top} µm thick; a rod's outer segment is ${R.ROD_OS[0]} µm long and ${R.ROD_OS[1]} µm wide.`,
    'Light comes from above, and passes through all the other layers before it reaches the rods and cones at the bottom: the retina is "inside out". From the bottom: pigment epithelium; outer and inner segments; outer nuclear layer (bodies of rods and cones); outer plexiform layer (first synapse); inner nuclear layer (bipolar, horizontal, amacrine); inner plexiform layer (second synapse); ganglion cells; nerve fibres.',
    `About ${R.RODS_PER_CONE} rods are drawn to each cone, the ratio over the retina as a whole; here, just beside the fovea, where the layers were measured, cones are in fact more numerous than that. At the centre of the fovea (the foveola) there are only cones, and the layers above are swept aside.`,
    'Simplified: real cells are packed far more densely, and each kind has several types; the branching of the cells is schematic.',
    'A real one: the ganglion cells here are drawn. The traced dendrites of a real human ganglion cell are in the scene "Real neurons: five traced cells".',
  ];
  return { parts, facts };
}

/**
 * Seeing, as motion: a diagram of the order of events from light to the optic nerve. The order is the textbook one;
 * one time is from a source (how long a rod's answer to a dim flash takes to peak). Everything else about the timing
 * is a drawing choice, so the motion is labelled 'schematic'.
 */
const LIGHT = {
  /** how long a rod's response to a dim flash takes to reach its peak, ms. measured: "usually had a time to peak of 150-250 ms", from the membrane current of single rods of the macaque (Baylor, Nunn and Schnapf 1984, J Physiol 357:575; abstract read at Europe PMC; https://europepmc.org/article/MED/6512705) */
  ROD_PEAK_MS: [150, 250] as [number, number],
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 18,
};
function phototransduction(): Motion {
  const yOS = R.RPE[0], yIS = yOS + R.ROD_OS[0], yONL = yIS + R.IS, yOPL = yONL + R.ONL, yINL = yOPL + R.OPL, yIPL = yINL + R.INL, yGCL = yIPL + R.IPL, yNFL = yGCL + R.GCL, top = yNFL + R.NFL;
  const warm: Vec3 = [1, 0.62, 0.2], cool: Vec3 = [0.25, 0.5, 1];
  const rays: Vec3[][] = [], drip: Vec3[][] = [];
  for (const x of [-50, -30, -10, 10, 30, 50]) for (const z of [-9, 9]) rays.push([[x + z * 0.3, top + 26, z], [x + z * 0.3, yOS + 6, z]]);
  for (let k = 0; k < 13; k++) drip.push([[-54 + k * 9, yOPL + 1, 13], [-54 + k * 9, yOPL + 9, 13]]);
  // the ganglion cells' impulses: a few short bands that run along the fibres toward the optic disc (drawn to the left)
  const spikes = Array.from({ length: 128 }, (_, k) => { const t = k / 127, u = (t - 0.74) / 0.055, on = t > 0.74 && t < 0.97 && u - Math.floor(u) < 0.36; return [1, 0.85, 0.3, on ? 0.9 : 0] as [number, number, number, number]; });
  const [p0, p1] = LIGHT.ROD_PEAK_MS;
  return {
    kind: 'schematic', seconds: (p0 + p1) / 2000, shown: LIGHT.SHOWN_DRAWN, loop: false, span: 'A rod\'s answer to a dim flash, up to its peak', uneven: true,
    units: { per: R.U, origin: [0, 1.2 - (top / 2) * R.U, 0] },
    note: 'A diagram of the order of events from light to the optic nerve, drawn on this scene\'s cells. Colour stands for voltage: warm for a cell that is depolarised, blue for one that is hyperpolarised. The dots of light and of glutamate are drawn, not tracked, and far too large. All bipolar cells are coloured as the ON kind; the OFF kind does the opposite. The one time from a source is the rod\'s time to peak, measured in macaque rods (Baylor, Nunn and Schnapf 1984).',
    scale: `The only time here from a source: a rod's answer to a dim flash peaks ${p0} to ${p1} ms after the flash (macaque). The steps are shown at equal length, which they are not, and light crosses the retina in no time at all.`,
    phases: [
      { at: 0, name: 'In the dark: the dark current',
        text: 'In the dark a photoreceptor is not at rest. cGMP holds cation channels in its outer segment open, Na⁺ and Ca²⁺ flow in, and the cell sits depolarised, releasing its transmitter, glutamate, all the time. Rods and cones signal by releasing less, not more.' },
      { at: 0.16, name: 'Light is absorbed', look: ['Rods', 'Cones'],
        text: 'Light has to cross every other layer of the retina first. In the outer segment a photon is caught by retinal, the vitamin A part of rhodopsin, and flips it from 11-cis to all-trans. That change of shape is the only thing light does; the rest is chemistry.' },
      { at: 0.3, name: 'The cascade closes the channels', look: ['Rods', 'Cones'],
        text: `Activated rhodopsin switches on a G protein (transducin), which switches on phosphodiesterase, which breaks down cGMP. With less cGMP the cation channels close and the cell hyperpolarises. Each step multiplies the one before, so one photon closes many channels. A rod's answer to a dim flash peaks ${p0} to ${p1} ms after it (in monkey rods).` },
      { at: 0.44, name: 'Less glutamate is released', frame: [[-60, yONL + 40, -16], [60, yINL + 30, 16]],
        text: 'A hyperpolarised photoreceptor releases less glutamate at its synapse in the outer plexiform layer. The signal is graded: there are no action potentials yet, only more or less transmitter.' },
      { at: 0.58, name: 'Bipolar and horizontal cells answer', look: ['Bipolar cells', 'Horizontal cells'],
        text: 'Glutamate inhibits ON bipolar cells, so when it falls they depolarise: "light on". OFF bipolar cells are excited by glutamate and do the opposite. Horizontal cells spread sideways and damp the neighbours of a lit patch (lateral inhibition), which sharpens edges. All of these cells answer with graded potentials.' },
      { at: 0.74, name: 'Ganglion cells fire', look: ['Ganglion cells', 'Optic nerve fibres'],
        text: 'Bipolar cells excite ganglion cells, with amacrine cells shaping the message on the way. Ganglion cells are the first cells on the path to fire action potentials. Their axons run across the inner face of the retina to the optic disc, the blind spot, and leave as the optic nerve for the lateral geniculate nucleus of the thalamus.' },
    ],
    tracks: [
      { kind: 'flow', name: 'Light (drawn)', paths: rays, count: 48, radius: 1.5, colors: [[1, 1, 0.75]], emit: [0.15, 0.3], life: 0.07, brightness: 1.8 },
      { kind: 'flow', name: 'Glutamate (drawn large)', paths: drip, count: 90, radius: 0.9, colors: [[0.2, 0.95, 0.5]], emit: [0, 0.42], life: 0.05, spread: 1.5 },
      { kind: 'keys', part: 'Rods', keys: [{ at: 0, color: warm, tint: 0.4 }, { at: 0.3, color: warm, tint: 0.4 }, { at: 0.37, color: cool, tint: 0 }, { at: 0.44, color: cool, tint: 0.6 }] },
      { kind: 'keys', part: 'Cones', keys: [{ at: 0, color: warm, tint: 0.4 }, { at: 0.3, color: warm, tint: 0.4 }, { at: 0.37, color: cool, tint: 0 }, { at: 0.44, color: cool, tint: 0.6 }] },
      { kind: 'keys', part: 'Horizontal cells', keys: [{ at: 0, color: warm, tint: 0.35 }, { at: 0.58, color: warm, tint: 0.35 }, { at: 0.63, color: cool, tint: 0 }, { at: 0.68, color: cool, tint: 0.6 }] },
      { kind: 'keys', part: 'Bipolar cells', glow: 0.5, keys: [{ at: 0.58, color: warm, tint: 0 }, { at: 0.68, color: warm, tint: 0.75 }] },
      { kind: 'keys', part: 'Ganglion cells', glow: 0.7, keys: [{ at: 0.72, color: [1, 0.85, 0.3], tint: 0 }, { at: 0.78, color: [1, 0.85, 0.3], tint: 0.7 }] },
      { kind: 'deform', part: 'Optic nerve fibres', mode: 'colour', origin: [62, yNFL, 0], axis: [-1, 0, 0], length: 124, delay: 0.1, colors: spikes, glow: 0.8 },
    ],
  };
}

export const scene: MicroScene = {
  key: 'retina', title: 'Retina', view: [0.3, 0.15, 1], study: ['nervous'], organ: ['Eye'], build: retina, motion: phototransduction(),
  names: ["Rods", "Cones", "Pigment epithelium", "Choroid capillaries", "Bipolar cells", "Horizontal cells", "Amacrine cells", "Ganglion cells", "Optic nerve fibres", "Müller cells"],
  of: (o) => /^(retina|macula|fovea|optic disc)/i.test(o.name),
  blurb: 'A block of the retina: rods and cones against the pigment epithelium, and the cells that carry their signal up to the optic nerve fibres.',
};
