import * as THREE from 'three';
import { blob, merge, V, tube, stick, type MicroPart, type MicroScene, sample, type Key, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The organ of Corti: the hearing organ, on the basilar membrane of the cochlea. In micrometres, then enlarged by one
 * factor. "reference": the usual value of histology texts (see the README for which were checked against a source).
 */
const O = {
  /** metres of the scene per micrometre: 1000 times life size */
  U: 1e-3,
  /** basilar membrane: width and thickness. measured: 126 um wide at the base of the cochlea to 418 um at the apex; its fibrous layer is about 1 um thick, and with the layer of cells that covers it underneath 12-25 um, drawn here as one (Liu et al. 2015 Cell Tissue Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC4412841/) */
  BM: [300, 12] as [number, number],
  /** height of the organ, basilar membrane to the tops of the hair cells. measured: human inner pillar cell rod 43-62 um and outer pillar cell 46-99 um long, base to apex (Giese et al. 2024, J Anat (PMC11259753); https://pmc.ncbi.nlm.nih.gov/articles/PMC11259753/) */
  HEIGHT: 55,
  /** inner hair cell: length and width. measured: average inner hair cell length 34.0 um (SD 4.4, n = 31), no systematic change along the cochlea (PLoS One 2012;7:e49338, Structure and Mechanics of Supporting Cells in the Guinea Pig Organ of Corti (PMC3492263); https://pmc.ncbi.nlm.nih.gov/articles/PMC3492263/). Animal: guinea pig. Width 10 not found in any source. A physics review gives about 30 um for inner hair cells (snippet) */
  IHC: [34, 10] as [number, number],
  /** outer hair cell. measured: human outer hair cells 25 um at the base (20 kHz place) to 70 um at the apex; diameter constant at 7 um (Pujol et al., Journey into the World of Hearing (cochlea.eu): Outer hair cells; https://www.cochlea.eu/en/hair-cells/outer-hair-cells-ohcs) */
  OHC: [30, 7] as [number, number],
  /** tallest stereocilia. measured: longest row of stereocilia 4-7 um on inner hair cells, 3-6 um on outer hair cells (human) (Miyoshi et al. 2022, Hum Genet (PMC11351816), citing Wright 1984, Hear Res 13:89-98; https://pmc.ncbi.nlm.nih.gov/articles/PMC11351816/) */
  CILIA: 5,
  /** hair cells along the cochlea: one every. measured: 3000-3500 inner hair cells in a human cochlea; basilar membrane about 34-35 mm long (about one inner hair cell per 10 um) (Pujol et al., Journey into the World of Hearing (cochlea.eu): Inner hair cells; https://www.cochlea.eu/en/hair-cells/inner-hair-cells-ihcs). Cell count read on the page; membrane length from Britannica and Springer snippets */
  EVERY: 10,
};

function corti() {
  const { U } = O, H = O.HEIGHT, D = 70, zs = [-30, -20, -10, 0, 10, 20, 30];
  const slab = (pts: [number, number][]) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: D, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -D / 2);
  const bm = new THREE.BoxGeometry(O.BM[0], O.BM[1], D, 30, 1, 1).translate(-40 + O.BM[0] / 2, -O.BM[1] / 2, 0);
  const bone = [slab([[-200, 4], [-40, 4], [-36, 10], [-200, 10]]), slab([[-200, -14], [-36, -14], [-40, -8], [-200, -8]])];
  const limbus = slab([[-170, 10], [-42, 10], [-36, 28], [-56, 42], [-46, 60], [-52, 66], [-170, 66]]);
  const tect = slab([[-125, 66], [-50, 66], [-45, H + O.CILIA], [112, H + O.CILIA], [118, H + O.CILIA + 4], [60, 84], [-40, 90], [-125, 73]]);
  const ihc: THREE.BufferGeometry[] = [], ohc: THREE.BufferGeometry[] = [], cilia: THREE.BufferGeometry[] = [], pillar: THREE.BufferGeometry[] = [], sup: THREE.BufferGeometry[] = [], nerve: THREE.BufferGeometry[] = [];
  const bundle = (x: number, z: number, n: number) => { for (let r = 0; r < 3; r++) for (let j = -n; j <= n; j++) cilia.push(stick(V(x + r * 1.3 - 1.3, H, z + j * 1.2), V(x + r * 1.3 - 1.3 + 0.4, H + O.CILIA * (0.5 + 0.25 * r), z + j * 1.2), 0.42, 4, true)); };
  zs.forEach((z, k) => {
    const iTop = V(4, H, z), iBot = V(-6, H - O.IHC[0], z);
    ihc.push(blob(O.IHC[1] / 2, O.IHC[0] / 2, O.IHC[1] / 2, 0, 0, 0, 12).rotateZ(-0.29).translate((iTop.x + iBot.x) / 2, (iTop.y + iBot.y) / 2, z), stick(V(2.5, H - 6, z), iTop, 3.2, 10, true, 3.6));
    bundle(4, z, 2);
    pillar.push(stick(V(18, 0, z), V(38, H - 2, z), 2.4, 6, true), stick(V(62, 0, z), V(41, H - 2, z), 2.4, 6, true), new THREE.BoxGeometry(34, 2, 7).translate(46, H - 1, z), blob(5, 3.5, 3.5, 21, 3.5, z, 8), blob(5, 3.5, 3.5, 59, 3.5, z, 8));
    for (let r = 0; r < 3; r++) {
      const t = V(72 + 13 * r, H, z), b = V(78 + 13 * r, H - O.OHC[0], z);
      ohc.push(stick(b, t, O.OHC[1] / 2, 10, true), blob(O.OHC[1] / 2, O.OHC[1] / 2, O.OHC[1] / 2, b.x, b.y, b.z, 8));
      bundle(t.x, z, 2);
      sup.push(stick(V(80 + 13 * r, 0, z), V(b.x, b.y - 1, z), 2.2, 6, true, 4.2));
    }
    // the nerve: nearly all of it from the inner hair cells
    const g = V(-168 - (k % 3) * 9, (k % 2 ? 2 : -3), z);
    nerve.push(tube([iBot.clone().add(V(0, 1, 0)), V(-14, 12, z), V(-34, 2, z), V(-90, 0, z), g], 0.9, 5, 4), blob(8, 6.5, 7, g.x, g.y, g.z, 10), stick(g, V(-200, g.y, z), 1.1, 5));
    if (k % 3 === 1) nerve.push(tube([V(78, H - O.OHC[0] - 3, z + 3), V(50, 8, z + 3), V(30, 5, z + 3), V(-34, 1, z + 3), V(-150, -2, z + 3)], 0.45, 4, 4));
  });
  sup.push(blob(8, 22, D / 2, -17, 21, 0, 10), blob(14, 26, D / 2, 128, 25, 0, 12), blob(17, 18, D / 2, 153, 17, 0, 12), blob(22, 11, D / 2, 188, 10, 0, 12));

  const mid = 35, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(30, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3((v.x + 30) * U, (v.y - mid) * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, F = D / 2;
  const parts: MicroPart[] = [
    { id: 'micro-co-ihc', name: 'Inner hair cells', kind: `one row · ${um(O.IHC[0])} long`, cls: 'organ', color: [0.75, 0.4, 0.2], geometry: fin(merge(ihc)), label: at(V(-2, H - 16, 30 + O.IHC[1] / 2)),
      clue: 'The true sensory cells of hearing, in a single row of about 3,500. Nearly all the fibres of the nerve of hearing start from these.',
      description: 'A single row of about 3,500 flask-shaped cells: the real receptors of hearing. About 95% of the fibres of the cochlear nerve begin on them. When the hair bundle is bent towards its tallest row, channels at the tips open and potassium flows in from the endolymph (which is rich in it); the cell depolarizes, calcium enters at its base and it releases glutamate onto the nerve ending. They are not replaced if they die: loud noise and some drugs cause permanent loss.' },
    { id: 'micro-co-ohc', name: 'Outer hair cells', kind: `three rows · ${um(O.OHC[0])} long`, cls: 'organ', color: [0.3, 0.52, 0.72], geometry: fin(merge(ohc)), label: at(V(76 + 13, H - 14, 30 + O.OHC[1] / 2)),
      clue: 'Three rows of about 12,000 cells that are more amplifier than sensor: they shorten and lengthen with the sound, boosting the vibration for the single row beside them.',
      description: 'About 12,000 cylindrical cells in three rows, with the tips of their hair bundles fixed in the tectorial membrane. They change length as their voltage changes, in time with the sound, and so amplify the movement of the basilar membrane at the right place: this gives hearing its sensitivity and sharp tuning. They receive most of the fibres that come down from the brain.' },
    { id: 'micro-co-cilia', name: 'Stereocilia (hair bundles)', kind: `about ${um(O.CILIA)} tall`, cls: 'nerve', color: [0.85, 0.75, 0.3], geometry: fin(merge(cilia)), label: at(V(72, H + O.CILIA * 0.7, 30 + 2.4)),
      clue: 'Rows of stiff rods on top of each sensory cell, in steps of height and tied tip to tip. Bending them pulls ion channels open: sound becomes an electrical signal here.',
      description: 'Stiff, actin-filled projections in rows of rising height, joined by fine tip links. When the basilar membrane moves, it shears against the tectorial membrane and the bundle bends: towards the tallest row the tip links pull channels open (depolarization), the other way they close. Mechanical to electrical: transduction.' },
    { id: 'micro-co-tectorial', name: 'Tectorial membrane', kind: 'gel flap over the hair cells', cls: 'fascia', color: [0.45, 0.6, 0.62], geometry: fin(tect), label: at(V(20, 80, F)),
      clue: 'A flap of gel that hangs over the sensory cells. The floor moves with the sound and this does not, so the hairs between them are bent.',
      description: 'A flap of gel fixed at one edge to the spiral limbus and lying over the hair cells. The basilar membrane and this membrane pivot about different lines, so when sound moves the basilar membrane the two slide across each other and the hair bundles between them are bent.' },
    { id: 'micro-co-basilar', name: 'Basilar membrane', kind: `${um(O.BM[0])} wide here`, cls: 'ligament', color: [0.6, 0.5, 0.35], geometry: fin(bm), label: at(V(215, 0, F)),
      clue: 'The floor the hearing organ sits on. Narrow and stiff at one end of the cochlea, wide and slack at the other, so each pitch moves it most at its own place.',
      description: 'The fibrous floor on which the organ of Corti rests. Sound entering at the oval window sends a travelling wave along it. It is narrow and stiff at the base of the cochlea (near the oval window), where high pitches peak, and wide and floppy at the apex, where low pitches peak: place codes pitch (tonotopy), and that map is kept all the way to the auditory cortex in the temporal lobe. Loudness is coded by how fast the nerve fibres fire.' },
    { id: 'micro-co-pillar', name: 'Pillar cells (tunnel of Corti)', kind: 'stiff props', cls: 'bone', color: [0.55, 0.55, 0.45], geometry: fin(merge(pillar)), label: at(V(29, 28, 30 + 2.4)),
      clue: 'Two rows of stiff cells leaning together like rafters, leaving a triangular tunnel between the single row of sensory cells and the three rows.',
      description: 'Two rows of stiff supporting cells that lean together and enclose the triangular tunnel of Corti between the inner and outer hair cells. Their flat heads form part of the plate (the reticular lamina) that holds the tops of the hair cells and seals the endolymph above from the perilymph-like fluid around the cell bodies.' },
    { id: 'micro-co-support', name: 'Supporting cells', kind: 'Deiters, Hensen and border cells', cls: 'organ', color: [0.55, 0.42, 0.5], geometry: fin(merge(sup)), label: at(V(130, 44, F * 0.5)),
      clue: 'Not sensory: the cells that cup the bases of the sensory cells and fill in around them.',
      description: 'The non-sensory cells of the organ. Each outer hair cell sits in the cup of a Deiters cell that stands on the basilar membrane; taller cells bank up on the outer side and border cells on the inner side.' },
    { id: 'micro-co-nerve', name: 'Cochlear nerve fibres and spiral ganglion', kind: 'to the brainstem', cls: 'nerve', color: [0.8, 0.68, 0.25], geometry: fin(merge(nerve)), label: at(V(-168, 3, 30 + 7)),
      clue: 'The first neurons of the hearing pathway: bipolar cells whose bodies lie in the bony core of the cochlea, with one end on a sensory cell and the other in the brainstem.',
      description: 'The bipolar neurons of the spiral ganglion, whose cell bodies lie in the bony core of the cochlea. One process ends on a hair cell (ten or more fibres on each inner hair cell; a few thin fibres cross the tunnel to the outer hair cells); the other joins the cochlear part of the vestibulocochlear nerve (VIII) to the cochlear nuclei of the brainstem. From there: superior olive, inferior colliculus, medial geniculate nucleus of the thalamus, auditory cortex.' },
    { id: 'micro-co-bone', name: 'Bony spiral lamina', kind: 'two plates of bone', cls: 'bone', color: [0.6, 0.57, 0.48], geometry: fin(merge(bone)), label: at(V(-120, 10, F)),
      clue: 'A shelf of bone winding round the core of the cochlea like the thread of a screw. The floor of the hearing organ is fixed to its edge and the nerve fibres run inside it.',
      description: 'A shelf of bone that winds round the core of the cochlea (the modiolus). The basilar membrane is attached to its free edge, and the nerve fibres run between its two plates.' },
    { id: 'micro-co-limbus', name: 'Spiral limbus', kind: 'where the tectorial membrane is fixed', cls: 'fascia', color: [0.6, 0.45, 0.4], geometry: fin(limbus), label: at(V(-110, 40, F)),
      clue: 'A mound of connective tissue on the bony shelf: the gel flap that hangs over the sensory cells is anchored on top of it.',
      description: 'A thickening of tissue on the bony shelf. The tectorial membrane is anchored to its top.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. A slice ${D} µm long of a spiral about 35 mm long: seven hair cells of each row out of thousands. The basilar membrane is drawn ${O.BM[0]} µm wide, as about the middle of the cochlea.`,
    'Not drawn: the rest of the cochlear duct. Above the organ is the endolymph of the scala media (high in potassium, made by the stria vascularis on the outer wall), roofed by the thin vestibular membrane; above that the scala vestibuli and below the basilar membrane the scala tympani, both filled with perilymph.',
    'Simplified: the cells are plain rods and balls; the nerve endings and the plate over the tops of the cells are left out so that the cells can be seen.',
  ];
  return { parts, facts };
}

/**
 * One cycle of a tone, as motion: the basilar membrane rises and falls, and the hair bundles are bent one way and then
 * the other. A diagram: the sequence is the textbook one. From a source: how small the real movement is. Drawn: the
 * movement itself, hundreds of times too large, and the colours.
 */
const WAVE = {
  /** the tone, Hz: one cycle of it lasts a millisecond. A choice */
  HZ_CHOSEN: 1000,
  /** how far the basilar membrane really moves, nm. measured: responses "<10 nm for CF tones presented at 94 dB SPL"; at the threshold of the nerve 0.3 to 2 nm (guinea pig, chinchilla, cat) (Robles and Ruggero 2001, Physiol Rev 81:1305; https://pmc.ncbi.nlm.nih.gov/articles/PMC3590856/) */
  REAL_NM: 10,
  /** how far it is drawn moving at its middle, and how far the tip of a hair bundle is drawn pushed over, um. Drawn */
  RISE_DRAWN: 3, BEND_DRAWN: 1.4,
  /** the seconds one cycle plays in */
  SHOWN: 8,
};
function cycle(): Motion {
  const H = O.HEIGHT, x0 = -40, peak = 110, x1 = x0 + O.BM[0], A = WAVE.RISE_DRAWN, D = 40;
  const sine = sample((t) => Math.sin(2 * Math.PI * t), 128), up: Vec3 = [0, 1, 0];
  // the membrane is held at both edges and moves most between them: a tent, drawn as two shears that meet at its ridge
  const inner = { origin: [x0, 0, 0] as Vec3, axis: [1, 0, 0] as Vec3, length: peak - x0, grow: true, dir: up, curve: sine, amount: A };
  const outer = { origin: [x1, 0, 0] as Vec3, axis: [-1, 0, 0] as Vec3, length: x1 - peak, grow: true, dir: up, curve: sine, amount: A };
  const left: [Vec3, Vec3] = [[-250, -40, -D], [peak, 120, D]], right: [Vec3, Vec3] = [[peak + 0.01, -40, -D], [300, 120, D]];
  const ride = (part: string): Track => ({ kind: 'deform', part, mode: 'shift', ...inner });
  // depolarized (warm) while the bundles lean towards their tallest row, hyperpolarized (blue) while they lean the other way
  const volt = (most: number): Key[] => Array.from({ length: 17 }, (_, k) => { const v = Math.sin(2 * Math.PI * (k / 16)); return { at: k / 16, color: (v >= 0 ? [1, 0.6, 0.15] : [0.3, 0.5, 1]) as Vec3, tint: Math.abs(v) * most, ease: 'linear' as const }; });
  const fire: Vec3 = [1, 0.95, 0.5], close: [Vec3, Vec3] = [[-20, 30, -10], [115, 75, 36]];
  return {
    kind: 'schematic', seconds: 1 / WAVE.HZ_CHOSEN, shown: WAVE.SHOWN, loop: true, span: `One cycle of a tone of ${WAVE.HZ_CHOSEN.toLocaleString('en-GB')} Hz`,
    units: { per: O.U, origin: [30 * O.U, 1.2 - 35 * O.U, 0] },
    note: `A diagram of one cycle of a tone. The movement is drawn hundreds of times too large: the membrane is shown rising ${A} µm, whereas near the base of the cochlea even a loud tone (94 dB) moves it less than ${WAVE.REAL_NM} nm, and towards the apex, where low tones peak, the largest movements measured are a few tens of nanometres (all measured in animals). The membrane is drawn as a tent held at its two edges, the tectorial membrane as a flap turning about the limbus, and the bending of the bundles as a lean of ${WAVE.BEND_DRAWN} µm at their tips. Warm colour marks a hair cell that is depolarized, blue one that is hyperpolarized; the flash in the nerve marks impulses. The outer hair cells are not drawn changing length.`,
    phases: [
      { at: 0, name: 'The basilar membrane rises', look: ['Basilar membrane', 'Outer hair cells', 'Tectorial membrane'],
        text: 'Sound reaching the oval window sets the fluid of the cochlea moving, and a travelling wave runs along the basilar membrane. At the place tuned to the tone, the membrane swings up and down once for every cycle of the sound, carrying the organ of Corti with it.' },
      { at: 0.12, name: 'Shear bends the hair bundles', frame: close,
        text: 'The basilar membrane and the tectorial membrane are hinged along different lines, so as they rise the one slides across the other. The bundles of stereocilia, caught between them, are pushed over towards their tallest row. Fine links between the tips of neighbouring stereocilia are pulled tight and drag open the ion channels at the tips.' },
      { at: 0.25, name: 'The hair cell depolarizes and the nerve fires', frame: close,
        text: 'The fluid above the hair cells (endolymph) is rich in K⁺ and held at about +80 mV (the endocochlear potential, made by the stria vascularis), while the inside of the cell is negative: K⁺ is driven in through the open channels by that large voltage, not by its concentration, and depolarizes the cell (it leaves again at the base, into the K⁺-poor fluid round the cell bodies). Voltage-gated Ca²⁺ channels open at its base and it releases glutamate on to the endings of the cochlear nerve. A hair cell makes no action potential itself: the nerve fibre does.' },
      { at: 0.5, name: 'The membrane falls: the channels close',
        text: 'On the other half of the cycle the bundles are pushed towards their shortest row, the tip links slacken, the channels close and the cell hyperpolarizes; transmitter release falls below its resting trickle. For low pitches the nerve therefore fires in step with one half of each cycle (phase locking), which gives the brain a second clue to pitch besides the place along the cochlea.' },
      { at: 0.75, name: 'Inner cells signal, outer cells amplify',
        text: 'The single row of inner hair cells sends nearly all the signal to the brain. The three rows of outer hair cells do something else: they shorten and lengthen with their voltage, in time with the sound, and so boost the movement of the membrane at just that place. This amplifier is what makes hearing sensitive and sharply tuned, and it is the first thing lost to loud noise.' },
    ],
    tracks: [
      { kind: 'deform', part: 'Basilar membrane', mode: 'shift', within: left, ...inner },
      { kind: 'deform', part: 'Basilar membrane', mode: 'shift', within: right, ...outer },
      { kind: 'deform', part: 'Supporting cells', mode: 'shift', within: left, ...inner },
      { kind: 'deform', part: 'Supporting cells', mode: 'shift', within: right, ...outer },
      ride('Inner hair cells'), ride('Outer hair cells'), ride('Pillar cells (tunnel of Corti)'), ride('Stereocilia (hair bundles)'),
      { kind: 'deform', part: 'Stereocilia (hair bundles)', mode: 'shift', origin: [0, H, 0], axis: [0, 1, 0], length: O.CILIA, grow: true, dir: [1, 0, 0], curve: sine, amount: WAVE.BEND_DRAWN },
      { kind: 'deform', part: 'Tectorial membrane', mode: 'shift', origin: [-50, 0, 0], axis: [1, 0, 0], length: 168, grow: true, dir: up, curve: sine, amount: A },
      { kind: 'keys', part: 'Inner hair cells', glow: 0.5, keys: volt(0.75) },
      { kind: 'keys', part: 'Outer hair cells', glow: 0.5, keys: volt(0.75) },
      { kind: 'keys', part: 'Cochlear nerve fibres and spiral ganglion', glow: 1, keys: [{ at: 0, color: fire, tint: 0 }, { at: 0.16, color: fire, tint: 0 }, { at: 0.27, color: fire, tint: 0.9 }, { at: 0.4, color: fire, tint: 0.6 }, { at: 0.52, color: fire, tint: 0 }, { at: 1, color: fire, tint: 0 }] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'corti', title: 'Organ of Corti (hearing)', view: [0.25, 0.3, 1], study: ['nervous'], organ: ['Ear'], build: corti, first: 'Outer hair cells', wide: 7, motion: cycle(),
  names: ["Inner hair cells", "Outer hair cells", "Stereocilia (hair bundles)", "Tectorial membrane", "Basilar membrane", "Pillar cells (tunnel of Corti)", "Supporting cells", "Cochlear nerve fibres and spiral ganglion", "Bony spiral lamina", "Spiral limbus"],
  of: (o) => /cochlea/i.test(o.name) && !/nucle|nerve/i.test(o.name),
  blurb: 'A slice of the hearing organ in the cochlea: hair cells on the basilar membrane, under the tectorial membrane, and the nerve fibres that leave them.',
};
