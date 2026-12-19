import * as THREE from 'three';
import { blob, box, merge, V, rng, tube, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The wall of a cortical collecting duct, cell by cell: two principal cells and a type A intercalated cell between the
 * urine above and the blood below, with the carriers and channels that decide how much water and salt are kept. In
 * micrometres, then enlarged by one factor. The channels, receptors and the molecules of the signal are drawn as
 * patches and beads hundreds of times too large, and are marked so. "measured": checked against the source named;
 * "reference": the usual value of texts, not checked against a paper in this pass.
 */
const D = {
  /** metres of the scene per micrometre: 6000 times life size */
  U: 0.006,
  /** a principal cell: tall, and wide. reference: the cuboidal cells of a cortical collecting duct stand about 10 to 15 µm tall and about as wide (Junqueira, Basic Histology). The duct itself is 40 µm across in the cortex and up to 200 µm at the papilla (as in the nephron scene) */
  CELL: [12, 13] as [number, number],
  /** share of the cells of the cortical collecting duct that are principal cells. reference: about two thirds principal, one third intercalated, the intercalated cells growing fewer towards the papilla */
  SHARE: [0.66, 0.34] as [number, number],
  /** the nucleus, across. measured: a cell nucleus is about 6 µm across (as in the generic cell scene) */
  NUCLEUS: 6,
  /** a vesicle carrying water channels, across. reference: transport vesicles are about 50 to 100 nm; drawn at 0.4 µm so that they can be seen, which is four times too large */
  VESICLE_DRAWN: 0.4,
  /** a patch of channels or carriers drawn in a membrane, across. A drawing: a real channel is about 10 nm, so these are about ninety times too large */
  PATCH_DRAWN: 0.9,
  /** the concentration of the fluid, mOsmol/kg: plasma, the most dilute urine, the most concentrated. reference: about 300 in plasma; urine from about 50 to about 1200, the deepest medulla about 1200 (the same figures as the nephron scene, OpenStax A&P 2e 25.5) */
  OSM: [300, 50, 1200] as [number, number, number],
  /** the peritubular capillary, across. measured: capillary lumen 5-10 µm (OpenStax A&P 2e 20.1), 8 µm as in the nephron scene */
  CAPILLARY: 8,
  /** the primary cilium of a principal cell, long. measured: primary cilia of 2 to 3 µm on the cells of the collecting duct (the usual figure of reviews of flow sensing); drawn at 3 µm */
  CILIUM: 3,
};

function ductcell() {
  const { U } = D, rand = rng(71), H = D.CELL[0], W = D.CELL[1], HALF = W / 2;
  const xs = [-W, 0, W];                                   // two principal cells and, in the middle, one intercalated
  const bodies: THREE.BufferGeometry[] = [], inter: THREE.BufferGeometry[] = [], nuclei: THREE.BufferGeometry[] = [];
  const cellAt = (x: number, shrink = 1) => box(x - HALF * 0.94 * shrink, 0, -HALF * 0.94, x + HALF * 0.94 * shrink, H, HALF * 0.94);
  for (const x of [xs[0], xs[2]]) { bodies.push(cellAt(x)); nuclei.push(blob(D.NUCLEUS / 2, D.NUCLEUS / 2 * 0.8, D.NUCLEUS / 2, x, H * 0.38, 0, 12)); }
  inter.push(cellAt(xs[1], 0.82)); nuclei.push(blob(D.NUCLEUS / 2, D.NUCLEUS / 2 * 0.8, D.NUCLEUS / 2, xs[1], H * 0.34, 0, 12));
  /** a patch in a membrane: `n` of them along the top (apical) or the bottom (basolateral) face of the named cells */
  const patch = (n: number, where: 'apical' | 'basal' | 'side', cells: number[], seed: number, dz = 0): { g: THREE.BufferGeometry; at: THREE.Vector3 } => {
    const r2 = rng(seed), out: THREE.BufferGeometry[] = [], p = D.PATCH_DRAWN / 2;
    let best = V(0, 0, 0);
    for (const x of cells) for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n, cx = x - HALF * 0.7 + u * W * 1.4 * 0.7, z = dz + (r2() - 0.5) * W * 0.5;
      const y = where === 'apical' ? H : where === 'basal' ? 0 : H * (0.3 + r2() * 0.4);
      const c = V(cx, y, z);
      out.push(blob(p, p * 0.75, p, c.x, c.y, c.z, 8));
      if (c.z > best.z) best = c.clone();
    }
    return { g: merge(out), at: best };
  };
  const aqp2 = patch(4, 'apical', [xs[0], xs[2]], 3), enac = patch(3, 'apical', [xs[0], xs[2]], 7, 2.5), romk = patch(3, 'apical', [xs[0], xs[2]], 13, -2.8);
  const aqp34 = patch(4, 'basal', [xs[0], xs[2]], 17), pump = patch(3, 'basal', [xs[0], xs[2]], 23, 2.6), v2 = patch(2, 'basal', [xs[0], xs[2]], 29, -3.0);
  const hpump = patch(4, 'apical', [xs[1]], 31), ae1 = patch(3, 'basal', [xs[1]], 37);
  // the water channels still inside the cell, on their vesicles
  const vesicles: THREE.BufferGeometry[] = [];
  for (const x of [xs[0], xs[2]]) for (let k = 0; k < 16; k++) {
    const r = D.VESICLE_DRAWN / 2;
    vesicles.push(blob(r, r, r, x + (rand() - 0.5) * W * 0.7, H * (0.62 + rand() * 0.3), (rand() - 0.5) * W * 0.7, 7));
  }
  // the signal inside the cell: cAMP beads and a kinase, drawn
  const signal: THREE.BufferGeometry[] = [];
  for (const x of [xs[0], xs[2]]) for (let k = 0; k < 10; k++) signal.push(blob(0.22, 0.22, 0.22, x + (rand() - 0.5) * W * 0.6, H * (0.18 + rand() * 0.35), (rand() - 0.5) * W * 0.6, 6));
  // tight junctions: a band round the top of every cell
  const tj: THREE.BufferGeometry[] = [];
  for (const x of xs) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as [number, number][]) tj.push(box(x + a * HALF * 0.94 - 0.2, H - 1.1, b * HALF * 0.94 - 0.2, x + a * HALF * 0.94 + 0.2, H - 0.2, b * HALF * 0.94 + 0.2));
  const cilium = tube([V(xs[0], H, 0), V(xs[0] + 0.6, H + D.CILIUM * 0.6, 0.4), V(xs[0] + 1.6, H + D.CILIUM, 0.8)], 0.11, 6, 4);
  const basement = box(-W * 2, -0.7, -HALF * 1.1, W * 2, 0, HALF * 1.1);
  const cap = new THREE.CylinderGeometry(D.CAPILLARY / 2, D.CAPILLARY / 2, W * 4, 14, 1).rotateZ(Math.PI / 2).translate(0, -0.7 - D.CAPILLARY / 2, 0);
  const lumen = box(-W * 2, H + 2.4, -HALF * 1.1, W * 2, H + 3.6, -HALF * 0.15);   // a thin slab of fluid over the back half only, lifted clear of the apical face so the channels in it can be seen

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, dr = 'drawn far larger than life';
  const parts: MicroPart[] = [
    { id: 'micro-cd-principal', name: 'Principal cells', kind: `${um(D.CELL[0])} tall · ${Math.round(D.SHARE[0] * 100)}% of the cells here`, cls: 'organ', color: [0.62, 0.55, 0.35], geometry: fin(merge(bodies)), label: at(V(xs[0], H * 0.8, HALF)),
      clue: 'The commoner cell of the collecting duct: pale, with few organelles and one cilium. It decides how much water and sodium are kept, under two hormones.',
      description: `The principal cell: about ${Math.round(D.SHARE[0] * 100)} per cent of the cells of the cortical collecting duct, pale and poor in organelles, with a single primary cilium. It answers to two hormones. Antidiuretic hormone (ADH, vasopressin) makes it put water channels in its upper face, so water leaves the urine. Aldosterone makes it take back sodium and secrete potassium. Both hormones arrive from the blood below, not from the urine above: their receptors are on the basolateral side.` },
    { id: 'micro-cd-aqp2', name: 'Aquaporin-2 in the apical membrane', kind: `the water door ADH opens · ${dr}`, cls: 'organ', color: [0.202, 0.438, 0.64], geometry: fin(aqp2.g), label: at(aqp2.at.clone().add(V(0, D.PATCH_DRAWN, 0))),
      clue: 'Water channels in the face that meets the urine. They are the only ones the body can put there and take away again at will, and so they set how concentrated the urine will be.',
      description: `Aquaporin-2: the water channel of the apical (urine-facing) membrane, and the only step in the whole water pathway that is regulated. With ADH it is inserted and water leaves the urine by osmosis into the salty interstitium, so the urine can be concentrated to about ${D.OSM[2]} mOsmol/kg; without ADH the membrane is watertight and the urine stays as dilute as about ${D.OSM[1]}. When the gene is faulty, or lithium damages the response, nephrogenic diabetes insipidus follows: litres of dilute urine that ADH cannot correct. Too much ADH does the opposite (SIADH): the urine is concentrated and the blood sodium falls.` },
    { id: 'micro-cd-vesicles', name: 'Aquaporin-2 vesicles', kind: `the store inside the cell · ${dr}`, cls: 'organ', color: [0.284, 0.533, 0.64], geometry: fin(merge(vesicles)), label: at(V(xs[2], H * 0.78, HALF * 0.6)),
      clue: 'Small bags under the top of the cell, each already carrying the water channels. The hormone does not make new ones: it brings these to the surface.',
      description: 'Vesicles just under the apical membrane, loaded with aquaporin-2. Protein kinase A phosphorylates the channel (at serine 256), the vesicles fuse with the membrane, and the surface becomes permeable within minutes; when ADH falls, the channels are taken back in by endocytosis. Nothing is made or destroyed in the short term, which is why the kidney can change its water handling so quickly. Drawn larger than life so that they can be seen.' },
    { id: 'micro-cd-v2', name: 'V2 receptors', kind: `where ADH binds, on the blood side · ${dr}`, cls: 'organ', color: [0.64, 0.356, 0.533], geometry: fin(v2.g), label: at(v2.at.clone().add(V(0, -D.PATCH_DRAWN, 0))),
      clue: 'The receptor for the water hormone. It faces the blood, not the urine, and works through a G protein that raises cyclic AMP.',
      description: 'The V2 receptor: a G protein-coupled receptor on the basolateral membrane. ADH binds, G\u209b activates adenylate cyclase, cAMP rises and protein kinase A is set free. The V1 receptors of blood vessels are a different receptor working through Gq and IP₃, which is why the same hormone can both keep water and squeeze arterioles. Tolvaptan and the other "vaptans" block V2 and are used in SIADH and in polycystic kidney disease; desmopressin is a V2 agonist and treats central diabetes insipidus.' },
    { id: 'micro-cd-camp', name: 'Cyclic AMP and protein kinase A', kind: `the second messenger · ${dr}`, cls: 'organ', color: [0.64, 0.512, 0.224], geometry: fin(merge(signal)), label: at(V(xs[2], H * 0.3, HALF * 0.6)),
      clue: 'The small molecule the receptor makes inside the cell, and the enzyme it wakes. The same pair carries the message of glucagon and adrenaline elsewhere in the body.',
      description: 'cAMP, made from ATP by adenylate cyclase, and protein kinase A, which it frees. PKA phosphorylates aquaporin-2 and drives the vesicles to the surface; it also turns on the gene for aquaporin-2 through CREB, so a long thirst raises the number of channels as well as their place. The same Gs-cAMP-PKA chain carries glucagon in the liver and adrenaline in muscle: a second messenger lets one hormone do different work in different cells.' },
    { id: 'micro-cd-aqp34', name: 'Aquaporins 3 and 4', kind: `the way out, on the blood side · ${dr}`, cls: 'organ', color: [0.188, 0.376, 0.64], geometry: fin(aqp34.g), label: at(aqp34.at.clone().add(V(0, -D.PATCH_DRAWN, 0))),
      clue: 'Water channels in the lower face, always there. Without them water could enter the cell and not leave it.',
      description: 'Aquaporin-3 (and aquaporin-4 deeper in the medulla) sit permanently in the basolateral membrane, so water that enters through aquaporin-2 can pass on into the interstitium and the blood. Only the apical step is controlled: the exit is always open. Water then leaves in the vasa recta, which run beside the tubules and carry it off without washing out the salt gradient.' },
    { id: 'micro-cd-enac', name: 'Sodium channels (ENaC)', kind: `aldosterone\u2019s channel · ${dr}`, cls: 'organ', color: [0.64, 0.438, 0.202], geometry: fin(enac.g), label: at(enac.at.clone().add(V(0, D.PATCH_DRAWN, 0))),
      clue: 'The channel through which the last of the filtered salt is taken back. A steroid from the adrenal cortex makes more of them, and amiloride blocks them.',
      description: 'The epithelial sodium channel. Sodium enters the cell down the gradient the basolateral pump keeps, which takes back the last 2 to 3 per cent of the filtered sodium and leaves the lumen negative. Aldosterone raises its number and its open time. Amiloride and triamterene block it directly ("potassium-sparing"), and spironolactone and eplerenone block the receptor for aldosterone upstream; Liddle syndrome is a channel that will not switch off, with high blood pressure and low potassium.' },
    { id: 'micro-cd-romk', name: 'Potassium channels (ROMK)', kind: `where potassium is secreted · ${dr}`, cls: 'organ', color: [0.414, 0.64, 0.339], geometry: fin(romk.g), label: at(romk.at.clone().add(V(0, D.PATCH_DRAWN, 0))),
      clue: 'The channel by which the main ion inside cells leaves into the urine. The more salt is taken back here, the more of it is lost, which is why most diuretics lower it in the blood.',
      description: 'ROMK (Kir1.1) lets potassium leave the cell into the urine. The two movements are coupled: taking sodium in through ENaC leaves the lumen negative and drives potassium out, so whatever raises sodium delivery or aldosterone raises potassium loss. That is why loop and thiazide diuretics lower potassium while amiloride and spironolactone raise it, and why aldosterone excess gives hypokalaemia. A second channel, BK, carries the extra loss when flow is high.' },
    { id: 'micro-cd-pump', name: 'Sodium-potassium pumps', kind: `three out, two in · ${dr}`, cls: 'organ', color: [0.64, 0.32, 0.249], geometry: fin(pump.g), label: at(pump.at.clone().add(V(0, -D.PATCH_DRAWN, 0))),
      clue: 'The pump in the lower face that drives everything else here: it keeps one ion low inside the cell, so that ion will flow in from the urine of its own accord.',
      description: 'The Na\u207A/K\u207A-ATPase of the basolateral membrane: three sodium out, two potassium in, for one ATP. It keeps sodium low inside the cell, which is the gradient every apical sodium carrier along the nephron uses, and it loads the cell with the potassium that ROMK then secretes. Aldosterone raises the number of pumps as well as of channels.' },
    { id: 'micro-cd-mr', name: 'Aldosterone and its receptor', kind: 'a steroid: it works in the nucleus', cls: 'organ', color: [0.64, 0.527, 0.339], geometry: fin(merge(nuclei)), label: at(V(xs[0], H * 0.38 + D.NUCLEUS / 2, 0)),
      clue: 'A steroid from the adrenal cortex crosses the membrane, is caught inside the cell, and the pair acts on the DNA. The answer takes hours, not seconds.',
      description: 'The nucleus, where the mineralocorticoid receptor acts. Aldosterone, being a steroid, crosses the membrane, binds its receptor in the cytoplasm, and the pair enters the nucleus and turns on genes: more ENaC, more ROMK, more Na\u207A/K\u207A-ATPase, and the kinase SGK1 that keeps the channels in the membrane. The answer is slow (an hour or more), unlike the minutes of ADH. The enzyme 11\u03b2-hydroxysteroid dehydrogenase 2 in these cells destroys cortisol, which would otherwise bind the same receptor; liquorice blocks that enzyme and raises blood pressure.' },
    { id: 'micro-cd-intercalated', name: 'Type A intercalated cell', kind: `${Math.round(D.SHARE[1] * 100)}% of the cells · acid out`, cls: 'organ', color: [0.5, 0.35, 0.45], geometry: fin(merge(inter)), label: at(V(xs[1], H * 0.72, HALF * 0.82)),
      clue: 'The darker, mitochondria-rich cell between the others. It does not handle water: it pumps acid into the urine and sends bicarbonate back to the blood.',
      description: 'The other cell of the collecting duct, dark and full of mitochondria. The type A cell secretes H\u207A into the urine with a proton pump (V-ATPase) and returns HCO\u2083\u207B to the blood by the exchanger AE1: it makes new bicarbonate, which is how the body finally rids itself of the acid of metabolism, buffered in the urine on phosphate and ammonia. The type B cell does the reverse when the blood is alkaline. Aldosterone also drives the proton pump, which is why aldosterone excess gives a metabolic alkalosis, and faults here give a distal (type 1) renal tubular acidosis.' },
    { id: 'micro-cd-hpump', name: 'Proton pumps', kind: `V-ATPase and the exchanger · ${dr}`, cls: 'organ', color: [0.64, 0.269, 0.337], geometry: fin(merge([hpump.g, ae1.g])), label: at(hpump.at.clone().add(V(0, D.PATCH_DRAWN, 0))),
      clue: 'In the dark cell: one carrier drives acid into the urine from its upper face, the other trades bicarbonate back into the blood below.',
      description: 'The V-ATPase in the apical membrane of the type A intercalated cell, which drives H\u207A into the urine against a gradient of up to a thousandfold (urine pH can fall to about 4.5), and the chloride-bicarbonate exchanger (AE1, band 3, the same protein as in the red cell membrane) in the basolateral membrane, which passes the bicarbonate made inside the cell back to the blood. Carbonic anhydrase inside the cell supplies both from CO\u2082 and water.' },
    { id: 'micro-cd-tj', name: 'Tight junctions', kind: 'the seal round the top of every cell', cls: 'organ', color: [0.64, 0.624, 0.48], geometry: fin(merge(tj)), label: at(V(xs[1], H - 0.6, HALF * 0.94)),
      clue: 'A belt that seals neighbouring cells together near the urine side, so that what crosses the wall must pass through the cells and not between them.',
      description: 'A belt of junction proteins (claudins and occludin) round the apical border of every cell, sealing the sheet so that water and ions must cross through the cells, where they can be controlled. The collecting duct is a "tight" epithelium, unlike the leaky proximal tubule, which is what allows a steep gradient to be held between urine and blood.' },
    { id: 'micro-cd-cilium', name: 'Primary cilium', kind: `${um(D.CILIUM)} · one to a cell`, cls: 'organ', color: [0.565, 0.602, 0.64], geometry: fin(cilium), label: at(V(xs[0] + 1.6, H + D.CILIUM, 0.8)),
      clue: 'A single, non-beating hair standing in the urine. It bends with the flow and is the cell\u2019s way of sensing it; when its proteins fail, cysts grow.',
      description: 'A single non-motile cilium, bent by the flow of urine, carrying polycystin-1 and polycystin-2; bending it raises calcium in the cell. Faults in these proteins cause polycystic kidney disease, in which the tubules balloon into cysts. Its internal skeleton is the axoneme shown in the cilium scene, but without the central pair and the dynein arms that make a cilium beat.' },
    { id: 'micro-cd-lumen', name: 'Urine in the lumen', kind: `${D.OSM[1]} to ${D.OSM[2]} mOsmol/kg`, cls: 'vein', color: [0.35, 0.42, 0.5], geometry: fin(lumen), open: true, label: at(V(0, H + 3.6, -HALF * 0.6)),
      clue: 'The fluid above the cells. How concentrated it finally becomes is decided here, by one hormone.',
      description: `The tubular fluid. It arrives from the distal tubule dilute (about 100 mOsmol/kg) and leaves as urine anywhere between about ${D.OSM[1]} and ${D.OSM[2]} mOsmol/kg, depending on ADH and on the salt gradient of the medulla that the loop of Henle built. Of about 180 L filtered a day, 1 to 2 L leave as urine.` },
    { id: 'micro-cd-basement', name: 'Basement membrane', kind: 'what the sheet stands on', cls: 'organ', color: [0.64, 0.594, 0.457], geometry: fin(basement), label: at(V(W, -0.35, HALF)),
      clue: 'The thin mat of collagen and laminin under the sheet of cells, between them and the tissue fluid.',
      description: 'The basal lamina the epithelium stands on: collagen IV, laminin and proteoglycans. Hormones from the blood cross it to reach the basolateral membrane, and water and salt taken back cross it on their way to the capillary.' },
    { id: 'micro-cd-capillary', name: 'Peritubular capillary', kind: `${um(D.CAPILLARY)} across · the blood below`, cls: 'artery', color: [0.64, 0.128, 0.102], geometry: fin(cap), label: at(V(-W, -0.7 - D.CAPILLARY / 2, D.CAPILLARY / 2)),
      clue: 'The vessel running under the sheet. Hormones arrive in it, and everything taken back from the urine leaves in it.',
      description: 'A peritubular capillary (in the medulla, a vas rectum). ADH and aldosterone arrive here and act on the lower face of the cells; the water and sodium taken back pass into it and so return to the body. The interstitium around it in the medulla is salty, up to about ' + D.OSM[2] + ' mOsmol/kg, which is the force that draws water out of the duct once aquaporin-2 is in place.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The cells are ${um(D.CELL[0])} tall and ${um(D.CELL[1])} wide, as in a cortical collecting duct ${40} µm across.`,
    `Off scale: every channel, pump and receptor is drawn as a patch about ${um(D.PATCH_DRAWN)} across, roughly ninety times too large; the vesicles are about four times too large; cAMP and the kinase are drawn as beads, not as molecules (the cell membrane scene has their real shapes). A real cell holds thousands of each, and they are spread over the whole face, not gathered in a few spots.`,
    'Drawn, not scanned: the cells are built as blocks to the sizes above. Which patch sits where on a face is a drawing choice.',
    `Where the diuretics act, along the nephron: carbonic anhydrase inhibitors (acetazolamide) and SGLT2 inhibitors in the proximal tubule; loop diuretics (furosemide) on the Na-K-2Cl carrier of the thick ascending limb; thiazides on the Na-Cl carrier of the distal tubule; amiloride on the sodium channel here, and spironolactone on the receptor for aldosterone in the same cell; vaptans on the V2 receptor. The loop and thiazide sites are also named in the nephron scene.`,
  ];
  return { parts, facts };
}

/**
 * What ADH does, and what aldosterone does, as motion: a diagram of the order of events on the parts of this scene.
 * The order is right; the steps are not shown at their true shares of the time, so the motion is labelled schematic.
 */
const ADH = {
  /** how long the sequence stands for, minutes. measured: the signalling steps inside the cell are seen within 5 min of vasopressin, and aquaporin-2 in the membrane is measured after a 30 min exposure (Jung and Kwon 2016, Am J Physiol Renal Physiol 311:F1318; https://pmc.ncbi.nlm.nih.gov/articles/PMC5243240/). 15 minutes lies inside that window: a choice */
  MINUTES_DRAWN: 15,
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 20,
};
function waterSaving(): Motion {
  const { U } = D, H = D.CELL[0], W = D.CELL[1];
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.7, glow = 0.5): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const waterPath = (x: number): Vec3[] => [[x, H + 3.2, 0.5], [x, H + 0.4, 0.4], [x, H * 0.6, 0.2], [x, 0.4, 0], [x, -1.2, 0], [x, -0.7 - D.CAPILLARY / 2, 0]];
  const sodiumPath = (x: number): Vec3[] => [[x, H + 3.0, -2.5], [x, H + 0.3, -2.5], [x, H * 0.5, -2], [x, 0.3, -1.5], [x, -1.4, -1], [x, -0.7 - D.CAPILLARY / 2, -0.5]];
  const potassiumPath = (x: number): Vec3[] => [[x, H * 0.5, 2.8], [x, H + 0.3, 2.8], [x, H + 3.2, 3]];
  const hormonePath: Vec3[] = [[-W * 1.9, -0.7 - D.CAPILLARY / 2, 0], [-W * 0.6, -1.6, -1], [-W, -0.2, -3]];
  return {
    kind: 'schematic', seconds: ADH.MINUTES_DRAWN * 60, shown: ADH.SHOWN_DRAWN, loop: false, span: 'From the arrival of the hormone to concentrated urine', uneven: true,
    units: { per: U, origin: [0, 1.2, 0] },
    note: 'A diagram of the order of events when ADH, and then aldosterone, act on a principal cell, drawn on the parts of this scene. The beads of hormone, water, sodium and potassium are markers: they are drawn, not counted, and are far larger than molecules. Nothing here is computed.',
    scale: `The cell\u2019s answer to ADH takes minutes: its signalling steps are seen within 5 minutes and the channels are in the membrane within half an hour, so the sequence is drawn over ${ADH.MINUTES_DRAWN} minutes. The steps are not shown at their true shares of that time, and aldosterone\u2019s answer, shown last, takes an hour or more because it works through the nucleus.`,
    phases: [
      { at: 0, name: 'The blood grows concentrated', look: ['Peritubular capillary', 'Urine in the lumen'],
        text: 'After a long thirst the blood is a little concentrated and a little short of volume. The hypothalamus senses it, and the posterior pituitary releases ADH (vasopressin) into the blood, which reaches the kidney in the peritubular capillaries.' },
      { at: 0.12, name: 'ADH binds the V2 receptor', look: ['V2 receptors'], deeper: 'µ:membrane',
        text: 'The hormone binds the V2 receptor on the lower (basolateral) face of the principal cell, the side that faces the blood, not the urine. A peptide hormone cannot cross the membrane, so it must act through a receptor in it.' },
      { at: 0.26, name: 'Gs, cAMP, protein kinase A', look: ['Cyclic AMP and protein kinase A'],
        text: 'The receptor turns on G\u209b, which turns on adenylate cyclase; cAMP rises inside the cell and frees protein kinase A. One hormone molecule leads to many cAMP molecules and many phosphorylations: the signal is amplified at every step.' },
      { at: 0.4, name: 'Aquaporin-2 goes to the surface', look: ['Aquaporin-2 vesicles', 'Aquaporin-2 in the apical membrane'],
        text: 'PKA phosphorylates aquaporin-2 on the waiting vesicles; they are carried to the apical membrane and fuse with it. The face that meets the urine, watertight a moment ago, becomes permeable to water.' },
      { at: 0.56, name: 'Water leaves the urine', look: ['Aquaporin-2 in the apical membrane', 'Aquaporins 3 and 4', 'Peritubular capillary'],
        text: `Water follows the osmotic pull of the salty interstitium: in through aquaporin-2, out through aquaporin-3 and 4, and away in the capillary. The urine is concentrated, up to about ${D.OSM[2]} mOsmol/kg where the medulla is saltiest. Without ADH the channels are taken back in and the urine stays dilute, about ${D.OSM[1]}.` },
      { at: 0.72, name: 'Aldosterone: sodium in, potassium out', look: ['Aldosterone and its receptor', 'Sodium channels (ENaC)', 'Potassium channels (ROMK)'],
        text: 'Aldosterone, from the adrenal cortex, crosses the membrane, binds its receptor and acts on the DNA: more sodium channels, more potassium channels, more pumps. Sodium is taken back through ENaC, and because that leaves the lumen negative, potassium leaves through ROMK. The answer takes an hour or more, not minutes.' },
      { at: 0.88, name: 'Where the diuretics act', look: ['Sodium channels (ENaC)', 'Sodium-potassium pumps'],
        text: 'Each class of diuretic blocks one step of this handling, in a different part of the nephron: acetazolamide and the SGLT2 inhibitors in the proximal tubule, furosemide on the Na-K-2Cl carrier of the thick ascending limb, thiazides on the Na-Cl carrier of the distal tubule, amiloride on the sodium channel here and spironolactone on the receptor above it, and the vaptans on the V2 receptor. Loop and thiazide diuretics lower potassium because they deliver more sodium to this cell; amiloride and spironolactone spare it.' },
    ],
    tracks: [
      lit('V2 receptors', [1, 0.6, 0.9], 0.08, 0.14, 0.32, 0.44),
      lit('Cyclic AMP and protein kinase A', [1, 0.85, 0.4], 0.22, 0.3, 0.52, 0.64),
      lit('Aquaporin-2 vesicles', [0.45, 0.85, 1], 0.36, 0.44, 0.56, 0.66),
      lit('Aquaporin-2 in the apical membrane', [0.4, 0.8, 1], 0.44, 0.52, 0.72, 0.84, 0.85),
      lit('Aquaporins 3 and 4', [0.35, 0.6, 1], 0.54, 0.6, 0.72, 0.82),
      lit('Aldosterone and its receptor', [1, 0.8, 0.5], 0.7, 0.76, 0.9, 0.98),
      lit('Sodium channels (ENaC)', [1, 0.7, 0.35], 0.74, 0.8, 0.95, 1),
      lit('Potassium channels (ROMK)', [0.6, 1, 0.5], 0.78, 0.84, 0.97, 1),
      { kind: 'flow', name: 'ADH arriving in the blood (a marker)', paths: [hormonePath], count: 4, radius: 0.6 * U, colors: [[1, 0.5, 0.85]], emit: [0.02, 0.12], life: 0.12, brightness: 1.5 },
      { kind: 'flow', name: 'Water leaving the urine (a marker)', paths: [waterPath(-W), waterPath(W)], count: 26, radius: 0.5 * U, colors: [[0.4, 0.8, 1]], emit: [0.54, 0.98], life: 0.12, spread: 0.6 * U, brightness: 1.3 },
      { kind: 'flow', name: 'Sodium taken back (a marker)', paths: [sodiumPath(-W), sodiumPath(W)], count: 10, radius: 0.5 * U, colors: [[1, 0.72, 0.3]], emit: [0.76, 0.99], life: 0.14, brightness: 1.3 },
      { kind: 'flow', name: 'Potassium secreted (a marker)', paths: [potassiumPath(-W), potassiumPath(W)], count: 8, radius: 0.5 * U, colors: [[0.55, 1, 0.45]], emit: [0.8, 0.99], life: 0.14, brightness: 1.3 },
      {
        kind: 'readout', note: 'Steady values from the sources named in this scene; nothing here is computed.',
        items: [
          { label: 'Urine, most dilute', unit: 'mOsmol/kg', text: `about ${D.OSM[1]}` },
          { label: 'Urine, most concentrated', unit: 'mOsmol/kg', text: `about ${D.OSM[2]}` },
          { label: 'Plasma', unit: 'mOsmol/kg', text: `about ${D.OSM[0]}` },
          { label: 'Principal cells here', unit: 'per cent', text: `about ${Math.round(D.SHARE[0] * 100)}` },
          { label: 'ADH answer', unit: '', text: 'minutes' },
          { label: 'Aldosterone answer', unit: '', text: 'an hour or more' },
        ],
      },
    ],
  };
}

export const scene: MicroScene = {
  key: 'ductcell', title: 'Collecting duct: principal cell', view: [0.2, 0.3, 1], study: ['excretory', 'endocrine'], organ: ['Kidney', 'Kidneys and bladder'], build: ductcell, motion: waterSaving(), first: 'Principal cells', wide: 2.2,
  names: ["Principal cells", "Aquaporin-2 in the apical membrane", "Aquaporin-2 vesicles", "V2 receptors", "Cyclic AMP and protein kinase A", "Aquaporins 3 and 4", "Sodium channels (ENaC)", "Potassium channels (ROMK)", "Sodium-potassium pumps", "Aldosterone and its receptor", "Type A intercalated cell", "Proton pumps", "Tight junctions", "Primary cilium", "Urine in the lumen", "Basement membrane", "Peritubular capillary"],
  of: (o) => /collecting duct|papillary duct/i.test(o.name),
  blurb: 'The cell that decides how much water and salt the body keeps: ADH through the V2 receptor, cAMP and aquaporin-2, aldosterone through ENaC and ROMK, the acid-handling cell beside it, and where each class of diuretic acts.',
};
