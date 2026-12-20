import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, stick, plate, through, type MicroPart, type MicroScene, type Motion, type Vec3 } from './kit.ts';

/**
 * The wall of a ventricle of the brain and a choroid plexus in it: the ependyma (ciliated cells lining the ventricle, over
 * the brain tissue), and two villi of the choroid plexus hanging from the roof, each a fenestrated capillary in loose
 * connective tissue under a cuboidal epithelium with a brush border and tight junctions: the blood–CSF barrier, which makes
 * the cerebrospinal fluid. In micrometres, then enlarged by one factor. Sources opened:
 *   OpenStax A&P 2e 12.2 (https://openstax.org/books/anatomy-and-physiology-2e/pages/12-2-nervous-tissue): "Ependymal cells line
 *   each ventricle"; "They also have cilia on their apical surface to help move the CSF through the ventricular space"; "The
 *   choroid plexus is a specialized structure in the ventricles where ependymal cells come in contact with blood vessels".
 *   OpenStax 13.3 (pages/13-3-circulation-and-the-central-nervous-system): "The choroid plexus in the four ventricles produce
 *   CSF"; CSF "is continuous with the interstitial fluid"; it leaves the fourth ventricle by "the median and lateral
 *   apertures" into the subarachnoid space and is "reabsorbed into the blood at the arachnoid granulations".
 *   Wikipedia (last resort): Choroid plexus: "a layer of cuboidal epithelial cells surrounding a core of capillaries and loose
 *   connective tissue"; "Unlike the ventricular ependyma, the choroid plexus epithelial layer has tight junctions between the
 *   cells on the side facing the ventricle"; the capillaries "are fenestrated"; "a brush border of microvilli"; its cells
 *   "actively transport sodium ions into the ventricles and water follows". Cerebrospinal fluid: "about 125–150 mL of CSF at any
 *   one time", "roughly 500 mL ... per day at a rate of about 20 mL an hour", "CSF turns over at a rate of three to four times a
 *   day"; carbonic anhydrase in the epithelial cells; "Sodium, chloride, bicarbonate and potassium are then actively secreted
 *   into the ventricular lumen", water following "facilitated by aquaporins"; hydrocephalus from obstruction, treated with a
 *   shunt, or acetazolamide, "a carbonic anhydrase inhibitor". Ependyma: "simple columnar ciliated epithelium"; "The apical side
 *   is covered in cilia and microvilli"; basal processes "that attach to astrocytes".
 */
const E = {
  /** metres of the scene per micrometre: 1500 times life size */
  U: 1.5e-3,
  /** an ependymal cell, and a choroid epithelial cell (width, height), µm. Drawn: no measurement was taken from a source */
  EPENDYMAL_DRAWN: [10, 14] as [number, number], CHOROID_DRAWN: [11, 11] as [number, number],
  /** a cilium of the ependyma, long; a microvillus. Drawn: cilia drawn 8 µm long and 0.5 µm thick, microvilli 1.5 µm long */
  CILIUM_DRAWN: [8, 0.5] as [number, number], MICROVILLUS_DRAWN: 1.5,
  /** a fenestrated capillary, µm. measured: capillary lumen 5-10 µm (OpenStax A&P 2e 20.1, as in vessels.ts); 9 is drawn, the wide end of the range */
  CAP: 9,
  /** CSF: how much there is, how much is made a day and an hour, and how often it turns over. measured: 125-150 mL; about 500 mL a day, about 20 mL an hour; three to four times a day (Wikipedia, Cerebrospinal fluid; last resort) */
  CSF_ML: [125, 150] as [number, number], DAILY_ML: 500, HOURLY_ML: 20, TURNOVER: [3, 4] as [number, number],
  /** the slice, µm: its width and thickness. Drawn */
  BLOCK_DRAWN: [280, 50] as [number, number],
};

/** levels, µm: the brain below, the ependyma on it, the ventricle above with the choroid plexus hanging from its roof */
const FLOOR = -70, EP_TOP = FLOOR + E.EPENDYMAL_DRAWN[1], ROOF = 120;
const VILLI: [number, number][] = [[-70, 26], [55, 36]];              // each villus: its middle (x) and how far down it hangs (y of its tip)
const VR = 26;                                                       // a villus's half-width, µm. Drawn

function ependyma() {
  const { U } = E, rand = rng(9091), [W, D2] = E.BLOCK_DRAWN, D = D2 / 2, x0 = -W / 2;
  // the brain under the ependyma: neuropil, with astrocyte processes reaching up to the base of the ependymal cells
  const brain = box(x0, FLOOR - 60, -D, x0 + W, FLOOR, D - 8);   // cut back, so the astrocytes show in front
  const astro: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) { const x = x0 + 18 + i * 30 + rand() * 8, b = V(x, FLOOR - 40, D - 4); astro.push(blob(5, 5, 5, b.x, b.y, b.z, 8)); for (const dx of [-8, 0, 9]) astro.push(tube([b, V(x + dx * 0.5, FLOOR - 18, D - 3), V(x + dx, FLOOR - 1, D - 3)], 0.8, 4, 3)); }
  // the ependyma: a row of columnar cells, cilia and microvilli on their free face
  const [ew, eh] = E.EPENDYMAL_DRAWN, epCells: THREE.BufferGeometry[] = [], cilia: THREE.BufferGeometry[] = [];
  for (let x = x0 + ew / 2; x < x0 + W; x += ew) for (let z = -D + ew / 2; z < D; z += ew) {
    epCells.push(box(x - ew / 2 + 0.3, FLOOR, z - ew / 2 + 0.3, x + ew / 2 - 0.3, EP_TOP, z + ew / 2 - 0.3), blob(3, 4, 3, x, FLOOR + eh * 0.4, z, 8));
    for (let k = 0; k < 6; k++) { const p = V(x + (rand() - 0.5) * (ew - 2), EP_TOP, z + (rand() - 0.5) * (ew - 2)); epCells.push(stick(p, p.clone().add(V(0, E.MICROVILLUS_DRAWN, 0)), 0.25, 3)); }
    for (let k = 0; k < 4; k++) { const p = V(x + (rand() - 0.5) * (ew - 3), EP_TOP, z + (rand() - 0.5) * (ew - 3)); cilia.push(tube([p, p.clone().add(V(0.6, E.CILIUM_DRAWN[0] * 0.5, 0)), p.clone().add(V(2, E.CILIUM_DRAWN[0], 0))], E.CILIUM_DRAWN[1] / 2, 3, 2)); }
  }
  // the roof: the tela choroidea (pia mater) from which the villi hang
  const tela = box(x0, ROOF, -D, x0 + W, ROOF + 14, D);
  // each villus: a loose stroma round a looping fenestrated capillary, under a single layer of cuboidal cells with a brush
  // border; the tight junctions are bands near the apex of each cell's sides
  const stroma: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], fen: THREE.BufferGeometry[] = [], epi: THREE.BufferGeometry[] = [], brush: THREE.BufferGeometry[] = [], tj: THREE.BufferGeometry[] = [];
  const [cw, ch] = E.CHOROID_DRAWN, r = E.CAP / 2;
  for (const [cx, tip] of VILLI) {
    const inner = VR - ch;
    // the stroma, cut through the middle of the villus (the front half taken away, so its capillary shows)
    const rim: THREE.Vector2[] = [new THREE.Vector2(cx - inner, ROOF)];
    for (let a = 0; a <= 12; a++) { const t = Math.PI + (a / 12) * Math.PI; rim.push(new THREE.Vector2(cx + Math.cos(t) * inner, tip + VR + Math.sin(t) * inner)); }
    rim.push(new THREE.Vector2(cx + inner, ROOF));
    stroma.push(plate(rim, -D, 0));
    const loop = [V(cx - inner * 0.45, ROOF, 0), V(cx - inner * 0.5, tip + inner + 6, 0), V(cx, tip + inner * 0.45, 0), V(cx + inner * 0.5, tip + inner + 6, 0), V(cx + inner * 0.45, ROOF, 0)];
    caps.push(tube(loop, r, 10, 5));
    const curve = new THREE.CatmullRomCurve3(loop);
    for (let i = 1; i < 26; i++) { const p = curve.getPointAt(i / 26); fen.push(new THREE.TorusGeometry(0.9, 0.3, 4, 8).translate(p.x, p.y, r + 0.1)); }
    // the epithelium: cells set round the villus's outline (in the plane of the slice) and repeated through its depth
    const outline: THREE.Vector3[] = [];
    for (let y = ROOF - cw / 2; y > tip + VR; y -= cw) { outline.push(V(cx - VR + ch / 2, y, 0)); outline.push(V(cx + VR - ch / 2, y, 0)); }
    for (let a = 0; a <= 6; a++) { const t = Math.PI + (a / 6) * Math.PI; outline.push(V(cx + Math.cos(t) * (VR - ch / 2), tip + VR + Math.sin(t) * (VR - ch / 2), 0)); }
    for (const p of outline) {
      const out = V(p.x - cx, p.y > tip + VR ? 0 : p.y - (tip + VR), 0).normalize();
      for (let z = -D + cw / 2; z < 0; z += cw) {
        const g = new THREE.BoxGeometry(cw - 0.6, ch, cw - 0.6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), out)).translate(p.x, p.y, z);
        epi.push(g, blob(2.8, 2.8, 2.8, p.x - out.x * ch * 0.15, p.y - out.y * ch * 0.15, z, 8));
        const apex = V(p.x, p.y, z).addScaledVector(out, ch / 2);
        for (let k = 0; k < 5; k++) { const q = apex.clone().add(V((rand() - 0.5) * (cw - 2) * Math.abs(out.y), (rand() - 0.5) * (cw - 2) * Math.abs(out.x), (rand() - 0.5) * (cw - 2))); brush.push(stick(q, q.clone().addScaledVector(out, E.MICROVILLUS_DRAWN), 0.3, 3)); }
        // a tight junction: a thin belt just below the apex
        const belt = new THREE.TorusGeometry(cw * 0.52, 0.45, 4, 4, Math.PI * 2).rotateZ(Math.PI / 4).rotateX(Math.PI / 2).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), out)).translate(apex.x - out.x * 1.6, apex.y - out.y * 1.6, z);
        tj.push(belt);
      }
    }
  }

  const lift = 1.2, mid = (FLOOR + ROOF) / 2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = D) => new THREE.Vector3(x * U, (y - mid) * U + lift, z * U);
  const [c0] = VILLI;
  const parts: MicroPart[] = [
    { id: 'micro-ep-cells', name: 'Ependymal cells', kind: `columnar, lining the ventricle · drawn ${ew} × ${eh} µm`, cls: 'organ', color: [0.55, 0.45, 0.6], geometry: fin(merge(epCells)), label: at(100, FLOOR + eh / 2),
      clue: 'The single layer of ciliated glial cells lining the cavities of the brain and the central canal of the spinal cord.',
      description: 'The ependyma: a single layer of cuboidal to columnar glial cells lining the ventricles of the brain and the central canal of the spinal cord, with cilia and microvilli on their free surface and processes at their base that reach the astrocytes beneath. They are not sealed together by tight junctions as the choroid plexus epithelium is, so the cerebrospinal fluid and the interstitial fluid of the brain are continuous across them. Where they cover the blood vessels of the ventricle they become the choroid plexus epithelium.' },
    { id: 'micro-ep-cilia', name: 'Cilia', kind: `motile · drawn ${E.CILIUM_DRAWN[0]} µm`, cls: 'organ', color: [0.66, 0.6, 0.35], geometry: fin(merge(cilia)), label: at(-120, EP_TOP + E.CILIUM_DRAWN[0]),
      clue: 'Many beating hairs on the cells lining the brain\'s cavities, which help to keep the fluid in those cavities moving.',
      description: 'Motile cilia, many on each ependymal cell, each with the 9 + 2 axoneme of microtubules that dynein bends (the airway\'s cilia are the same). Their beating helps move the cerebrospinal fluid along the walls of the ventricles. Their length and number are drawn.' },
    { id: 'micro-ep-brain', name: 'Brain tissue under the ependyma', kind: 'neuropil and astrocyte processes', cls: 'organ', color: [0.42, 0.36, 0.36], geometry: fin(brain), label: at(-60, FLOOR - 50),
      description: 'The brain beneath the ependyma: neuropil (axons, dendrites, synapses and glia). The fluid of the ventricle and the brain\'s interstitial fluid mix across the ependyma; wastes leave the brain this way, to be carried off in the CSF and returned to the blood.' },
    { id: 'micro-ep-astro', name: 'Astrocytes', kind: 'their processes reach the ependyma', cls: 'organ', color: [0.4, 0.5, 0.62], geometry: fin(merge(astro)), label: at(x0 + 50, FLOOR - 40),
      description: 'Astrocytes of the brain beneath, whose processes meet the bases of the ependymal cells (and, elsewhere, wrap the capillaries of the blood–brain barrier with their end-feet).' },
    { id: 'micro-ep-tela', name: 'Tela choroidea (pia mater)', kind: 'the roof the villi hang from', cls: 'fascia', color: [0.5, 0.36, 0.34], geometry: fin(tela), label: at(120, ROOF + 7),
      description: 'A fold of the pia mater with its blood vessels, pushed into the ventricle under a layer of ependyma: it carries the vessels of the choroid plexus. Drawn as a band.' },
    { id: 'micro-ep-stroma', name: 'Stroma of the villi', kind: 'loose connective tissue', cls: 'fascia', color: [0.66, 0.55, 0.48], geometry: fin(merge(stroma)), label: at(c0[0] - VR * 0.3, ROOF - 30, 0),
      description: 'Loose connective tissue in the core of each villus, from the pia mater: the fluid filtered from the capillaries collects in it before the epithelium takes it up. It has no barrier of its own.' },
    { id: 'micro-ep-cap', name: 'Fenestrated capillaries', kind: `${E.CAP} µm · with pores in their walls`, cls: 'artery', color: [0.62, 0.14, 0.14], geometry: fin(merge(caps)), label: at(c0[0], c0[1] + VR + 4, r),
      clue: 'Small blood vessels in the core of the fluid-making folds of the brain\'s cavities; unlike most of the brain\'s, their walls have pores, so plasma leaks out freely.',
      description: 'The capillaries of the choroid plexus are fenestrated: their endothelium has pores, so water and small solutes of the plasma leave them freely into the stroma. Here the barrier is not the endothelium (as it is in the blood–brain barrier, where capillaries are continuous and sealed), but the epithelium outside it.' },
    { id: 'micro-ep-fen', name: 'Fenestrations', kind: 'pores in the capillary wall · drawn', cls: 'organ', color: [0.66, 0.5, 0.45], geometry: fin(merge(fen)), label: at(c0[0] - 8, c0[1] + VR + 20, r),
      description: 'Pores through the thin endothelium of the capillary, closed by a thin diaphragm; they let plasma (but not cells or most protein) out into the stroma. Drawn as rings, larger than life.' },
    { id: 'micro-ep-epi', name: 'Choroid plexus epithelium', kind: `cuboidal · drawn ${cw} µm`, cls: 'organ', color: [0.6, 0.4, 0.32], geometry: fin(merge(epi)), label: at(c0[0] + VR, ROOF - 40),
      clue: 'A single layer of cube-shaped cells covering folds that hang into the brain\'s cavities: they secrete the clear fluid that fills those cavities and bathes the brain.',
      description: `Modified ependymal cells, cuboidal, covering the villi of the choroid plexus, found in all four ventricles. They make the cerebrospinal fluid: carbonic anhydrase inside them makes bicarbonate and hydrogen ions from CO2 and water; they take up sodium and chloride from the stroma, and secrete sodium (with the Na+/K+-ATPase), chloride and bicarbonate into the ventricle (potassium is mostly taken back out of the CSF), and water follows through aquaporins. Of the about ${E.DAILY_ML} mL of CSF made a day (${E.HOURLY_ML} mL an hour) they make most, about two-thirds to 80 %; the rest comes from the brain's interstitial fluid.` },
    { id: 'micro-ep-brush', name: 'Brush border', kind: `microvilli · drawn ${E.MICROVILLUS_DRAWN} µm`, cls: 'organ', color: [0.66, 0.55, 0.42], geometry: fin(merge(brush)), label: at(VILLI[1][0] + VR + 2, ROOF - 60),
      description: 'Microvilli on the free (ventricular) surface of the choroid epithelium, which with the folding of the villi greatly enlarge the surface across which CSF is secreted. Drawn sparse and short.' },
    { id: 'micro-ep-tj', name: 'Tight junctions (blood–CSF barrier)', kind: 'belts near the apex of each cell · drawn', cls: 'organ', color: [0.15, 0.55, 0.45], geometry: fin(merge(tj)), label: at(VILLI[1][0] - VR + 1, ROOF - 50),
      clue: 'Seals between the cells of the fluid-making lining, near their free surface, which stop blood substances slipping between the cells into the brain\'s fluid: a barrier between blood and that fluid.',
      description: 'Tight junctions joining the choroid epithelial cells near their apex, on the side facing the ventricle. Since the capillaries beneath are leaky, these seals are the blood–CSF barrier: substances must pass through the cells, which choose what enters the CSF. Compare the blood–brain barrier, where the seal is between the endothelial cells of continuous capillaries. Drawn as belts round each cell.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size, but the cell sizes, the villi, the cilia and the microvilli are drawn (no measurement was taken from a source) and the fenestrations far larger than life. A slice ${D2} µm thick across the floor of a ventricle (ependyma over brain) and two villi of the choroid plexus hanging from its roof.`,
    `CSF: about ${E.CSF_ML[0]} to ${E.CSF_ML[1]} mL at any time, about ${E.DAILY_ML} mL made a day, so it turns over ${E.TURNOVER[0]} to ${E.TURNOVER[1]} times a day. It flows from the lateral ventricles to the third, through the cerebral aqueduct to the fourth, out through the median and lateral apertures into the subarachnoid space, and back to the blood through the arachnoid granulations into the dural venous sinuses.`,
    'Simplified: the villi are drawn as smooth fingers (in life they are folded and branched); one capillary loop in each; the gap between ventricle floor and choroid plexus is shortened.',
  ];
  return { parts, facts };
}

/** CSF made and moved. A diagram: the order is right; the timing is not to scale. */
const CSF = {
  /** the seconds it plays in. Chosen */
  SHOWN: 30,
  /** where each step begins (share of the sequence). Chosen */
  FILTER_AT: 0.12, SECRETE_AT: 0.3, CILIA_AT: 0.5, AWAY_AT: 0.66, HYDRO_AT: 0.82,
  /** how far the tips of the cilia are drawn sweeping, µm. Drawn */
  SWEEP_DRAWN: 4,
};
function making(): Motion {
  const F = CSF, [, D2] = E.BLOCK_DRAWN, D = D2 / 2, r = E.CAP / 2, inner = VR - E.CHOROID_DRAWN[1];
  // plasma out of each capillary loop into the stroma; then through the epithelium into the ventricle
  const out: Vec3[][] = [], csf: Vec3[][] = [];
  for (const [cx, tip] of VILLI) for (const s of [-1, 1]) for (const f of [0.35, 0.6]) {
    const y = ROOF - (ROOF - tip) * f;
    out.push([[cx + s * inner * 0.48, y, r], [cx + s * inner * 0.75, y - 3, r + 2]]);
    csf.push([[cx + s * inner * 0.8, y, D * 0.3], [cx + s * (VR - 2), y - 2, D * 0.3], [cx + s * (VR + 10), y - 6, D * 0.3], [cx + s * (VR + 30), y - 26, D * 0.3]]);
  }
  // CSF carried along the floor of the ventricle, over the cilia
  const along: Vec3[][] = [0, 1, 2].map((k) => [[-140, EP_TOP + 6 + k * 6, D - 6 - k * 10], [0, EP_TOP + 8 + k * 6, D - 6 - k * 10], [140, EP_TOP + 6 + k * 6, D - 6 - k * 10]]);
  // the cilia sweep: fast forward, slow back (drawn in unison; in life in waves)
  const beat = through([[0, 0], [F.CILIA_AT, 0], ...Array.from({ length: 6 }, (_, i) => { const t0 = F.CILIA_AT + (i * (F.AWAY_AT + 0.12 - F.CILIA_AT)) / 6, p = (F.AWAY_AT + 0.12 - F.CILIA_AT) / 6; return [[t0 + p * 0.25, 1], [t0 + p, 0]] as [number, number][]; }).flat(), [1, 0]], 512);
  const glow = (part: string, from: number, to: number, c: Vec3) => ({ kind: 'keys' as const, part, glow: 0.4, keys: [{ at: 0, color: c, tint: 0 }, { at: from, tint: 0 }, { at: from + 0.03, tint: 0.8 }, { at: to, tint: 0.8 }, { at: to + 0.03, tint: 0 }] });
  return {
    kind: 'schematic', seconds: 60, shown: F.SHOWN, loop: true, uneven: true, span: 'CSF made and moved on',
    scale: `Not to time: the steps are shown in order. In life about ${E.HOURLY_ML} mL of CSF is made an hour, most of it by the choroid plexuses, steadily, and the cilia beat many times a second.`,
    units: { per: E.U, origin: [0, 1.2 - ((FLOOR + ROOF) / 2) * E.U, 0] },
    note: 'A diagram of cerebrospinal fluid being made and moved: plasma leaks from the fenestrated capillaries into the stroma of the villi; the choroid epithelium secretes ions into the ventricle and water follows, its tight junctions keeping blood out from between the cells; the cilia of the ependyma sweep the fluid along (drawn in unison, in life in waves). From OpenStax 12.2 and 13.3 and Wikipedia (Choroid plexus, Cerebrospinal fluid); the dots are markers, and the numbers and speeds are drawn.',
    phases: [
      { at: 0, name: 'The wall of a ventricle', look: ['Ependymal cells', 'Choroid plexus epithelium'],
        text: 'Below, the floor of a ventricle: ciliated ependymal cells over the brain. Above, the choroid plexus hanging from the roof: villi of loose tissue round fenestrated capillaries, under a single layer of cuboidal epithelium with a brush border. Choroid plexuses lie in all four ventricles.' },
      { at: F.FILTER_AT, name: 'Plasma leaks into the stroma', look: ['Fenestrated capillaries'],
        text: 'The capillaries of the choroid plexus are fenestrated: water and small solutes of the plasma leave them freely into the stroma. So far there is no barrier.' },
      { at: F.SECRETE_AT, name: 'The epithelium secretes CSF', look: ['Choroid plexus epithelium', 'Tight junctions (blood–CSF barrier)'],
        text: 'The epithelial cells make the fluid. Carbonic anhydrase inside them makes bicarbonate and H+ from CO2; they take up Na+ and Cl− on the blood side and secrete Na+ (by the Na+/K+-ATPase), Cl− and HCO3− into the ventricle (K+, by contrast, is mostly taken back out of the CSF, keeping it lower than in plasma), and water follows through aquaporins. Their tight junctions are the blood–CSF barrier: nothing slips between the cells. The result is a clear fluid with very little protein and few cells.' },
      { at: F.CILIA_AT, name: 'Cilia sweep it along', look: ['Cilia'],
        text: 'The cilia of the ependymal cells beat, helping to move the CSF along the walls of the ventricles. Across the ependyma, which has no tight seal, CSF and the brain\'s interstitial fluid mix, and wastes of the brain are carried away.' },
      { at: F.AWAY_AT, name: 'Round and back to the blood', look: ['Ependymal cells'],
        text: `From the lateral ventricles to the third, through the cerebral aqueduct to the fourth, out through the median and lateral apertures into the subarachnoid space round the brain and cord; back into the blood through the arachnoid granulations into the dural venous sinuses. About ${E.CSF_ML[0]} to ${E.CSF_ML[1]} mL at a time, ${E.DAILY_ML} mL made a day: turned over ${E.TURNOVER[0]} to ${E.TURNOVER[1]} times a day. It cushions the brain and makes it float.` },
      { at: F.HYDRO_AT, name: 'Hydrocephalus', look: ['Choroid plexus epithelium'],
        text: 'If the flow is blocked within the ventricles (by a mass, or a narrow aqueduct from birth: non-communicating hydrocephalus), or the arachnoid granulations fail to absorb it (scarred after meningitis or a bleed: communicating hydrocephalus), CSF builds up in the ventricles and they swell. In an infant, whose skull bones have not fused, the head enlarges. It is treated with a shunt that drains the CSF to the abdomen (ventriculo-peritoneal), and production can be cut with acetazolamide, which blocks carbonic anhydrase in the choroid epithelium.' },
    ],
    tracks: [
      { kind: 'flow', name: 'Plasma filtered from the capillaries (markers)', paths: out, count: 60, radius: 1.6, colors: [[0.85, 0.3, 0.3], [0.9, 0.75, 0.6]], emit: [F.FILTER_AT, 0.97], life: 0.04 },
      { kind: 'flow', name: 'CSF secreted into the ventricle (markers)', paths: csf, count: 90, radius: 1.8, colors: [[0.9, 0.75, 0.6], [0.6, 0.85, 1]], emit: [F.SECRETE_AT, 0.97], life: 0.07 },
      { kind: 'flow', name: 'CSF carried along the ventricle (markers)', paths: along, count: 60, radius: 1.8, colors: [[0.6, 0.85, 1]], spread: 3, emit: [F.CILIA_AT, 0.97], life: 0.12 },
      { kind: 'deform', part: 'Cilia', mode: 'shift', origin: [0, EP_TOP, 0], axis: [0, 1, 0], length: E.CILIUM_DRAWN[0], dir: [1, 0, 0], grow: true, curve: beat, amount: F.SWEEP_DRAWN },
      glow('Tight junctions (blood–CSF barrier)', F.SECRETE_AT, F.CILIA_AT, [0.3, 1, 0.7]),
      glow('Choroid plexus epithelium', F.HYDRO_AT, 0.96, [0.9, 0.6, 0.3]),
    ],
  };
}

export const scene: MicroScene = {
  key: 'ependyma', title: 'Ependyma and choroid plexus', view: [0.15, 0.05, 1], study: ['nervous'], organ: ['Brain'], build: ependyma, motion: making(),
  names: ["Ependymal cells", "Cilia", "Brain tissue under the ependyma", "Astrocytes", "Tela choroidea (pia mater)", "Stroma of the villi", "Fenestrated capillaries", "Fenestrations", "Choroid plexus epithelium", "Brush border", "Tight junctions (blood–CSF barrier)"],
  of: (o) => /^(lateral|third|fourth) ventricle$|^aqueduct of midbrain$|choroid plexus/i.test(o.name),
  blurb: 'The wall of a ventricle of the brain: ciliated ependymal cells over the brain, and villi of the choroid plexus, each a fenestrated capillary under a cuboidal epithelium sealed by tight junctions, the blood–CSF barrier. Its motion makes CSF (about 500 mL a day) and sweeps it along.',
};
