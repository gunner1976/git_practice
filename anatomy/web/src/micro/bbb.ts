import * as THREE from 'three';
import { blob, merge, stick, tube, V, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The blood–brain barrier: a capillary of the brain with the cells of its wall (the neurovascular unit), and beside
 * it a leaky capillary of a circumventricular organ, where the barrier is open. In micrometres, then enlarged by one
 * factor. A schematic: drawn to a plan from measured sizes, not from a scan; the front of each vessel is cut away.
 * "measured" values are cited; everything else is named _DRAWN.
 */
const B = {
  /** metres of the scene per micrometre: 8,000 times life size */
  U: 8e-3,
  /** a brain capillary, across. measured: median 5.0 µm (3.7 to 7.2 for the middle 80%) for the vessels of a block of human temporal cortex (our measurement of the H01 data set's vessel mask: the cortex scene, `VESSEL`) */
  CAP: 5.0,
  /** the endothelial cell's thickness between blood and brain. measured: "Brain capillary endothelial cells are very thin, with the luminal and abluminal membranes being only separated by ~ 500 nm (5000 Å) or less" (Kadry, Noorani and Cucullo 2020, Fluids Barriers CNS 17:69, "A blood–brain barrier overview on structure, function, impairment, and biomarkers of integrity", opened at Europe PMC; https://europepmc.org/article/PMC/PMC7672931) */
  ENDO: 0.5,
  /** the share of the capillary's outer surface covered by astrocyte end-feet. measured: "the astrocytic foot processes (which invest close to 99% of the abluminal surface area of the brain capillary)" (Kadry et al. 2020, as above) */
  ENDFEET_SHARE: 0.99,
  /** what crosses by diffusion. measured: "small lipophilic molecules, with a molecular weight (MW) < 400 Da forming < 8 hydrogen bonds, can cross the BBB"; "> 98% of all small molecules do not cross the BBB" (Kadry et al. 2020) */
  LIPO_DA: 400, HBONDS: 8, SMALL_BLOCKED: 0.98,
  /** potassium, mM: brain interstitial fluid and CSF, and plasma. measured: "~ 2.5–2.9 mM. In comparison, plasma concentration is approximately 4.5 mM" (Kadry et al. 2020) */
  K_BRAIN: [2.5, 2.9] as [number, number], K_PLASMA: 4.5,
  /** the length of vessel drawn, the basement membrane's thickness, the end-feet's thickness and the gaps between them, the pericyte's body, the fenestrae (drawn far larger than life, tens of nanometres), µm. Drawn */
  LEN_DRAWN: 30, BM_DRAWN: 0.15, FOOT_DRAWN: 0.5, FOOT_GAP_DRAWN: 0.12, PERICYTE_DRAWN: [6, 2.2] as [number, number], FENESTRA_DRAWN: 0.35,
};

/** the two vessels lie along x, the brain's above the leaky one; the front (towards +z) of each is cut away over this arc */
const Y_BRAIN = 5.5, Y_CVO = -6.5, WINDOW = Math.PI / 3;

function bbb() {
  const { U } = B, L = B.LEN_DRAWN, r0 = B.CAP / 2, r1 = r0 + B.ENDO, r2 = r1 + B.BM_DRAWN, r3 = r2 + 0.02, r4 = r3 + B.FOOT_DRAWN;
  /** a shell round the x axis from radius a to b (its two walls; drawn from both sides), over the arc from t0 to t1 (0: the front, +z; a quarter turn: underneath), between x0 and x1, centred at height y */
  const shell = (a: number, b: number, t0: number, t1: number, x0: number, x1: number, y: number) => {
    const g = (r: number, open: boolean) => new THREE.CylinderGeometry(r, r, x1 - x0, 40, 1, open, t0, t1 - t0);
    return merge([g(b, true), g(a, true)]).rotateZ(-Math.PI / 2).translate((x0 + x1) / 2, y, 0);
  };
  const w0 = WINDOW / 2, w1 = 2 * Math.PI - WINDOW / 2, back = Math.PI;
  // the brain capillary: two endothelial cells meeting along the back, sealed there by tight junctions
  const endo = merge([shell(r0, r1, w0, back - 0.01, -L / 2, L / 2, Y_BRAIN), shell(r0, r1, back + 0.01, w1, -L / 2, L / 2, Y_BRAIN)]);
  const strands: THREE.BufferGeometry[] = [];
  for (const dz of [-0.12, 0, 0.12]) {
    const pts: THREE.Vector3[] = []; for (let k = 0; k <= 30; k++) { const x = -L / 2 + (k / 30) * L; pts.push(V(x, Y_BRAIN + dz + 0.06 * Math.sin(k * 1.3 + dz * 20), -(r0 + B.ENDO / 2))); }
    strands.push(tube(pts, 0.07, 5, 3));
  }
  const bm = shell(r1, r2, w0, w1, -L / 2, L / 2, Y_BRAIN);
  // a pericyte inside the basement membrane, on the back of the vessel, its processes wrapping round it
  const per: THREE.BufferGeometry[] = [blob(B.PERICYTE_DRAWN[0] / 2, B.PERICYTE_DRAWN[1] / 2, 1.1, -3, Y_BRAIN + r2 * 0.72, -r2 * 0.72, 12).rotateX(0)];
  for (const x of [-9, -6, 0, 3]) per.push(new THREE.TorusGeometry(r2 + 0.25, 0.22, 5, 24, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2).translate(x, Y_BRAIN, 0));   // (half rings over the top, the back and the underside)
  per.push(stick(V(-9, Y_BRAIN + r2 * 0.6, -r2 * 0.8), V(3, Y_BRAIN + r2 * 0.6, -r2 * 0.8), 0.25, 5));
  // astrocyte end-feet tiled over the outside, with narrow gaps; an astrocyte above, its processes reaching three of them
  const feet: THREE.BufferGeometry[] = [], tiles = 4, arcs = [[w0, Math.PI * 0.85], [Math.PI * 0.85 + 0.04, Math.PI * 1.45], [Math.PI * 1.45 + 0.04, w1]];
  for (let k = 0; k < tiles; k++) { const x0 = -L / 2 + (k * L) / tiles + B.FOOT_GAP_DRAWN / 2, x1 = -L / 2 + ((k + 1) * L) / tiles - B.FOOT_GAP_DRAWN / 2; for (const [a, b] of arcs) feet.push(shell(r3, r4, a + (k % 2) * 0.15, b + (k % 2) * 0.15 > w1 ? w1 : b + (k % 2) * 0.15, x0, x1, Y_BRAIN)); }
  const astroAt = V(-2, Y_BRAIN + 13, -3), astro = [blob(3, 2.6, 2.6, astroAt.x, astroAt.y, astroAt.z, 14)];
  for (const [x, z] of [[-10, -1.5], [-1, -2.5], [8, -1]] as [number, number][]) astro.push(tube([astroAt, V((astroAt.x + x) / 2, Y_BRAIN + 8, z), V(x, Y_BRAIN + r4 - 0.1, z)], 0.45, 6, 4));
  for (const d of [V(6, 5, 1), V(-7, 4, -2), V(1, 6, -4), V(8, 1, -5)]) astro.push(stick(astroAt, astroAt.clone().add(d), 0.3, 4));
  // the leaky capillary of a circumventricular organ (the area postrema, say): a thin, fenestrated lining, no tight seal and no sheath of end-feet
  const cvoR0 = r0, cvoR1 = r0 + 0.25;
  const cvo = merge([shell(cvoR0, cvoR1, w0, w1, -L / 2, L / 2, Y_CVO)]);
  const fen: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const x = -L / 2 + 2 + i * ((L - 4) / 8) + (j % 2) * 1.2, t = w0 + 0.3 + j * ((w1 - w0 - 0.6) / 6); fen.push(new THREE.CylinderGeometry(B.FENESTRA_DRAWN, B.FENESTRA_DRAWN, 0.05, 10).rotateX(Math.PI / 2).rotateX(t).translate(x, Y_CVO - Math.sin(t) * (cvoR1 + 0.03), Math.cos(t) * (cvoR1 + 0.03))); }

  const lift = 1.1, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-bb-endo', name: 'Endothelial cells (brain capillary)', kind: `${um(B.CAP)} across · wall ${um(B.ENDO)} or less`, cls: 'artery', color: [0.75, 0.25, 0.25], geometry: fin(endo), open: true, label: at(V(-12, Y_BRAIN + r1, 0.8)),
      clue: 'The cells lining the brain\'s capillaries: sealed edge to edge, with no pores and very little vesicle traffic, so most substances can reach the brain only if a carrier takes them through.',
      description: `The barrier itself. Unlike the endothelium of most capillaries, brain endothelial cells are joined by continuous tight junctions, have no fenestrations and carry few vesicles across (little transcytosis); what the brain needs comes through carriers (GLUT1 for glucose, carriers for amino acids) and receptors (transferrin, insulin), and efflux pumps (P-glycoprotein) throw many drugs back out. Small lipid-soluble molecules (under about ${B.LIPO_DA} daltons, fewer than ${B.HBONDS} hydrogen bonds) diffuse through: oxygen, CO2, ethanol, anaesthetics; more than ${Math.round(B.SMALL_BLOCKED * 100)}% of small-molecule drugs do not cross. The cells are very thin, about ${B.ENDO * 1000} nm or less from blood to brain. It also keeps the brain's own chemistry: potassium is held at ${B.K_BRAIN[0]}–${B.K_BRAIN[1]} mM in the brain's fluid against about ${B.K_PLASMA} mM in plasma. Two cells are drawn meeting along the back; the front is cut away.` },
    { id: 'micro-bb-tj', name: 'Tight junctions', kind: 'claudin-5, occludin, JAMs · strands drawn thick', cls: 'organ', color: [1, 0.85, 0.3], geometry: fin(merge(strands)), label: at(V(10, Y_BRAIN + 0.3, -r0)),
      clue: 'The seal where two lining cells of a brain capillary meet: strands of membrane proteins that close the gap between the cells to water-soluble molecules.',
      description: 'Strands of transmembrane proteins, chiefly claudin-5 and occludin with junctional adhesion molecules, binding the membranes of neighbouring endothelial cells together; ZO-1, ZO-2 and ZO-3 tie them to the actin skeleton inside. They close the paracellular path, so polar molecules cannot slip between the cells. Mice without claudin-5 have a leaky barrier. They loosen in inflammation (meningitis, multiple sclerosis) and around brain tumours. Drawn as three strands along the seam, far thicker than life.' },
    { id: 'micro-bb-bm', name: 'Basement membrane', kind: 'drawn thin', cls: 'ligament', color: [0.75, 0.7, 0.55], geometry: fin(bm), open: true, label: at(V(13, Y_BRAIN - r2, 0.8)),
      description: 'A sheet of extracellular matrix (collagen IV, laminin) round the endothelium, shared with the pericytes, which lie inside it, and met on its outer face by the astrocyte end-feet. Its thickness here is drawn.' },
    { id: 'micro-bb-pericyte', name: 'Pericyte', kind: 'inside the basement membrane', cls: 'muscle', color: [0.5, 0.3, 0.6], geometry: fin(merge(per)), label: at(V(-3, Y_BRAIN + r2 + 1, -r2)),
      clue: 'A cell with long arms wrapped round a capillary, inside its basement membrane: it helps build and keep the barrier and can narrow the vessel.',
      description: 'Contractile cells embedded in the basement membrane, their processes wrapped round the capillary. They are needed to form and keep the barrier and the vessel wall (mice without them, lacking PDGF-B, develop leaky vessels and microaneurysms), and they respond to vasoactive signals, taking part in the local control of blood flow. Their loss is reported in Alzheimer\'s disease and after stroke. Its size and its four processes are drawn.' },
    { id: 'micro-bb-endfeet', name: 'Astrocyte end-feet', kind: `about ${Math.round(B.ENDFEET_SHARE * 100)}% of the outer surface`, cls: 'organ', color: [0.3, 0.6, 0.35], geometry: fin(merge(feet)), open: true, label: at(V(10, Y_BRAIN + r4, -1)),
      clue: 'Flattened endings of star-shaped glia that cover almost the whole outer surface of every brain capillary.',
      description: `The expanded ends of astrocyte processes, tiled over close to ${Math.round(B.ENDFEET_SHARE * 100)}% of the capillary's outer surface. They do not themselves seal it (the seal is the tight junctions), but they induce and keep the endothelium's barrier properties, carry water channels (aquaporin-4) and potassium channels for the brain's water and K+ balance, and pass signals from active neurons to the vessels. Drawn as tiles with narrow gaps, thickness drawn.` },
    { id: 'micro-bb-astro', name: 'Astrocyte', kind: 'its body and processes', cls: 'organ', color: [0.35, 0.65, 0.4], geometry: fin(merge(astro)), label: at(V(astroAt.x, astroAt.y + 3, astroAt.z)),
      description: 'A star-shaped glial cell whose processes end on the capillary as end-feet, while others wrap synapses: it links neurons to blood vessels (the neurovascular unit). Real human astrocytes are in the scene "Cerebral cortex and glia". Drawn.' },
    { id: 'micro-bb-cvo', name: 'Leaky capillary (circumventricular organ)', kind: 'fenestrated · no tight seal', cls: 'artery', color: [0.7, 0.4, 0.3], geometry: fin(cvo), open: true, label: at(V(-12, Y_CVO + r0 + 0.5, 0.8)),
      clue: 'A capillary of the few small brain regions round the ventricles where the barrier is deliberately open, so that neurons there can sample the blood or release hormones into it.',
      description: 'The circumventricular organs are the brain\'s windows: the median eminence (hypothalamic hormones enter the portal vessels to the pituitary), the posterior pituitary (ADH and oxytocin into the blood), the organum vasculosum of the lamina terminalis (cytokines such as interleukin-1 and TNF act here to set the fever set-point), the area postrema (the chemoreceptor trigger zone for vomiting caused by toxins and drugs), the subfornical organ and the pineal gland. Their capillaries are fenestrated and leaky, without the tight seal (Neuroscience Online, UTHealth Houston, Section 4 ch. 1, opened). Drawn beside the brain capillary at the same size.' },
    { id: 'micro-bb-fenestrae', name: 'Fenestrae', kind: 'pores · drawn far larger than life', cls: 'organ', color: [0.2, 0.2, 0.25], geometry: fin(merge(fen)), label: at(V(8, Y_CVO + r0, 1.5)),
      description: `Pores through the thin lining of the leaky capillary, letting hormones and other molecules pass between blood and brain tissue. In life they are tens of nanometres across; drawn ${um(B.FENESTRA_DRAWN * 2)} across so that they can be seen. The brain's own capillaries have none.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size. Above, ${B.LEN_DRAWN} µm of a brain capillary ${B.CAP} µm across, its front cut away; below, a leaky capillary of a circumventricular organ for comparison.`,
    `Schematic: the capillary's width (the median measured in human cortex) and the endothelium's thickness (${B.ENDO * 1000} nm or less) are measured; the basement membrane, the end-feet, the pericyte and the astrocyte are drawn to a plan, and so are the fenestrae, enlarged hundreds of times.`,
    `The barrier is the endothelium: tight junctions, no fenestrae, little transcytosis, carriers and efflux pumps. Pericytes and astrocyte end-feet (covering about ${Math.round(B.ENDFEET_SHARE * 100)}% of the surface) induce and keep it. Small fat-soluble molecules under about ${B.LIPO_DA} Da cross by diffusion; glucose needs GLUT1; most drugs and proteins are kept out (Kadry et al. 2020). Dopamine itself does not cross, which is why its precursor L-DOPA is given in Parkinson's disease (Neuroscience Online, UTHealth Houston, Section 3 ch. 6, opened).`,
    'Related: the blood–CSF barrier is a different one, at the choroid plexus, whose capillaries are leaky and whose epithelial cells carry the tight junctions (see the CSF motion).',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'bbb', title: 'Blood–brain barrier', view: [0.25, 0.25, 1], study: ['nervous'], organ: ['Brain'], build: bbb, wide: 1,
  names: ["Endothelial cells (brain capillary)", "Tight junctions", "Basement membrane", "Pericyte", "Astrocyte end-feet", "Astrocyte", "Leaky capillary (circumventricular organ)", "Fenestrae"],
  of: () => false,
  blurb: 'A brain capillary and the cells of its wall: endothelium sealed by tight junctions, the basement membrane with a pericyte, and astrocyte end-feet; beside it, the leaky, fenestrated capillary of a circumventricular organ.',
};
