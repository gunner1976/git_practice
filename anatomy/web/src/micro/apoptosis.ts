import * as THREE from 'three';
import { blob, merge, V, rng, stick, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * Apoptosis, programmed cell death: one cell with both ways in drawn at once. From outside, a killer T cell's Fas ligand
 * on the cell's death receptors (the extrinsic pathway, caspase-8); from inside, damage sensed by p53, Bax and Bak
 * opening the mitochondria against Bcl-2, cytochrome c and the apoptosome (the intrinsic pathway, caspase-9); then the
 * executioner caspases, the cut DNA, the blebs and the eat-me signal a macrophage answers. In micrometres, then enlarged
 * by one factor; the molecules are beads hundreds of times too large, and say so. "measured": checked against the
 * source named.
 */
const A = {
  /** metres of the scene per micrometre: 6000 times life size */
  U: 6e-3,
  /** the cell, across. measured: HeLa about 20 um diameter when confluent (Milo and Phillips, Cell Biology by the Numbers: How big is a human cell; https://book.bionumbers.org/how-big-is-a-human-cell/), as in the cell scene */
  CELL: 20,
  /** the nucleus, across. measured: nucleus 7.5 um, range 5-10 um (BioNumbers 100440), drawn 6 um as in the cell scene */
  NUCLEUS: 6,
  /** a mitochondrion: width and length. measured: 0.5-1 um wide, 1-5 um long (Milo and Phillips, Cell Biology by the Numbers: How big are mitochondria; https://book.bionumbers.org/how-big-are-mitochondria/), as in the cell scene */
  MITO: [0.6, 2.0] as [number, number],
  /** an apoptotic body, across. A drawing choice: no measurement was opened in this pass */
  BODY_DRAWN: [1.6, 2.6] as [number, number],
  /** a molecule (a receptor, a caspase, cytochrome c, p53), drawn across. A drawing: real ones are a few nanometres to tens of nanometres, so these beads are tens to hundreds of times too large */
  BEAD_DRAWN: 0.35,
  /** the apoptosome wheel, drawn across. A drawing: far larger than life */
  WHEEL_DRAWN: 1.8,
};

/** Numbers said in the text and the readout */
const F = {
  /** cells lost to apoptosis each day. measured: "The average adult human loses 50 to 70 billion cells each day to apoptosis"; "For the average human child between 8 and 14 years old, each day the approximate loss is 20 to 30 billion cells" (Wikipedia, Apoptosis, opened, CC BY-SA; https://en.wikipedia.org/wiki/Apoptosis) */
  PER_DAY_BN: [50, 70] as [number, number], CHILD_BN: [20, 30] as [number, number],
  /** the apoptosome. measured: cytochrome c binds Apaf-1 "in the presence of ATP. The resulting wheel-like heptamer of seven molecules Apaf-1 and seven molecules cytochrome c binds and activates the initiator caspase-9, which in turn ignites the downstream caspase cascade" (Reubold and Eschenburg 2012, Cell Signal 24:1420, abstract opened; PMID 22446004) */
  SPOKES: 7,
  /** the caspases. measured: "cysteine-dependent aspartate-specific proteases"; "initiator caspases (caspases 2, 8, 9, 10, 11, and 12) and effector caspases (caspases 3, 6, and 7)" (Wikipedia, Apoptosis, as above) */
  INITIATORS: '2, 8, 9, 10', EFFECTORS: '3, 6, 7',
  /** what goes wrong. measured: "Inappropriate apoptosis (either too little or too much) is a factor in many human conditions including neurodegenerative diseases, ischemic damage, autoimmune disorders and many types of cancer" (Elmore 2007, Toxicol Pathol 35:495, abstract opened; PMID 17562483) */
  DISEASE: 'Elmore 2007',
};

const R = A.CELL / 2, NUC = V(3.4, 2.4, -2.6), NR = A.NUCLEUS / 2;
/** the mitochondria: centre, and the way each lies */
const MITOS: [THREE.Vector3, THREE.Vector3][] = [[V(-2.6, -2.2, 1.4), V(1, 0.3, 0.2)], [V(-4.5, 2.6, -1.2), V(0.4, 1, 0.2)], [V(0.4, -5.6, -1.6), V(1, -0.2, 0.4)], [V(-1.2, 5.6, 1.6), V(1, 0.5, -0.3)], [V(4.2, -3.8, 2.6), V(0.3, 1, 0)], [V(-6, -1.2, 3.6), V(0.2, 1, 0.5)]];
const M0 = MITOS[0][0], WHEEL = V(1.5, -3.2, 3.2), FAS_Y = [-2.6, -1, 0.6, 2.2, 3.8], FAS_Z = [1.8, -0.8, 2.4, 0.2, 3.2];
const BODIES: [number, number, number, number][] = [[R + 1.2, -3.2, 2.2, A.BODY_DRAWN[1] / 2], [R + 0.6, 0.4, 3.6, A.BODY_DRAWN[0] / 2], [R + 1.6, 3, 1, A.BODY_DRAWN[1] / 2], [R - 0.4, -6.2, 3.6, A.BODY_DRAWN[0] / 2]];

function apoptosis() {
  const { U } = A, rand = rng(29), b = A.BEAD_DRAWN / 2;
  // the cell and its nucleus, a quarter towards the viewer left out (as in the cell scene)
  const membrane = new THREE.SphereGeometry(R, 48, 32, Math.PI * 0.75, Math.PI * 1.5);
  const envelope = new THREE.SphereGeometry(NR, 32, 22, Math.PI * 0.75, Math.PI * 1.5).translate(NUC.x, NUC.y, NUC.z);
  // chromatin: clumped against the envelope, as it condenses
  const chromatin: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 22; k++) { const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(); if (d.z > 0.2 && d.x < 0.3) continue; const p = NUC.clone().addScaledVector(d, NR * (0.62 + rand() * 0.22)); chromatin.push(blob(0.55 + rand() * 0.4, 0.45 + rand() * 0.3, 0.5 + rand() * 0.35, p.x, p.y, p.z, 9)); }
  const p53 = merge(Array.from({ length: 6 }, (_, k) => { const a = k * 1.05; return blob(b, b, b, NUC.x - 1.2 + Math.cos(a) * 1.1, NUC.y - 0.6 + Math.sin(a) * 1.1, NUC.z + 1.4, 8); }));
  // the killer T cell at the left, its Fas ligand on the face that touches; the death receptors and their DISC just inside
  const tcell = blob(3.2, 7.5, 7, -R - 3.4, 0.8, 1.2, 24);
  const fasl: THREE.BufferGeometry[] = [], receptor: THREE.BufferGeometry[] = [], disc: THREE.BufferGeometry[] = [];
  FAS_Y.forEach((y, k) => { const z = FAS_Z[k], x = -Math.sqrt(Math.max(1, R * R - y * y - z * z));
    for (let j = 0; j < 3; j++) fasl.push(blob(b, b, b, x - 0.75, y + (j - 1) * 0.36, z + (j % 2) * 0.3, 8));
    for (let j = 0; j < 3; j++) receptor.push(stick(V(x - 0.4, y + (j - 1) * 0.36, z), V(x + 0.6, y + (j - 1) * 0.3, z), 0.1, 6, true));
    for (let j = 0; j < 3; j++) disc.push(blob(b * 1.1, b * 1.1, b * 1.1, x + 1.1 + (j % 2) * 0.4, y + (j - 1) * 0.42, z + 0.2, 8)); });
  // the mitochondria, Bcl-2 on each, Bax and Bak in a ring on the first (the one that opens), cytochrome c leaving it
  const mito: THREE.BufferGeometry[] = [], bcl2: THREE.BufferGeometry[] = [], bax: THREE.BufferGeometry[] = [], cytc: THREE.BufferGeometry[] = [];
  for (const [c, d] of MITOS) { const n = d.clone().normalize(); mito.push(new THREE.CapsuleGeometry(A.MITO[0] / 2, A.MITO[1] - A.MITO[0], 4, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n)).translate(c.x, c.y, c.z));
    const s = V(-n.y, n.x, 0).normalize().multiplyScalar(A.MITO[0] / 2 + 0.05); for (const t of [-0.45, 0.45]) { const p = c.clone().addScaledVector(n, t).add(s); bcl2.push(blob(b * 0.8, b * 0.8, b * 0.8, p.x, p.y, p.z + 0.15, 7)); } }
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, p = M0.clone().add(V(Math.cos(a) * 0.32, 0.45, Math.sin(a) * 0.32)); bax.push(blob(b * 0.7, b * 0.7, b * 0.7, p.x, p.y, p.z, 7)); }
  for (let k = 0; k < 18; k++) { const t = rand(), p = M0.clone().lerp(WHEEL, t * 0.85).add(V((rand() - 0.5) * 1.4, 0.6 + (rand() - 0.5) * 1.2, (rand() - 0.5) * 1.2)); cytc.push(blob(b * 0.55, b * 0.55, b * 0.55, p.x, p.y, p.z, 6)); }
  // the apoptosome: a wheel of seven spokes round a hub, caspase-9 on the hub
  const wheel: THREE.BufferGeometry[] = [blob(0.32, 0.32, 0.32, WHEEL.x, WHEEL.y, WHEEL.z, 10)];
  for (let k = 0; k < F.SPOKES; k++) { const a = (k / F.SPOKES) * Math.PI * 2, e = WHEEL.clone().add(V(Math.cos(a) * A.WHEEL_DRAWN / 2, Math.sin(a) * A.WHEEL_DRAWN / 2, 0)); wheel.push(stick(WHEEL, e, 0.09, 5), blob(0.2, 0.2, 0.2, e.x, e.y, e.z, 8)); }
  // the executioner caspases, scattered through the cytoplasm
  const casp: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 40 && casp.length < 26; k++) { const p = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(2 * R * 0.78); if (p.length() > R * 0.82 || p.distanceTo(NUC) < NR + 0.6 || (p.z > 0 && p.x > 0 && p.y > -R * 0.2)) continue; casp.push(blob(b, b * 0.8, b, p.x, p.y, p.z, 7)); }
  // the apoptotic bodies budding off at the right, phosphatidylserine on their outside, and the macrophage reaching for them
  const bodies = BODIES.map(([x, y, z, r]) => blob(r, r, r, x, y, z, 16));
  const ps: THREE.BufferGeometry[] = [];
  for (const [x, y, z, r] of BODIES) for (let k = 0; k < 6; k++) { const d = V(rand() - 0.5, rand() - 0.5, rand() * 0.6 + 0.2).normalize(); ps.push(blob(0.16, 0.16, 0.16, x + d.x * r, y + d.y * r, z + d.z * r, 6)); }
  const macro = blob(3.4, 8, 7, R + 7.2, -1, 0.6, 24);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const dr = 'drawn far larger than life', c = (x: number, y: number, z: number) => at(V(x, y, z));
  const fy = FAS_Y[3], fz = FAS_Z[3], fx = -Math.sqrt(R * R - fy * fy - fz * fz);
  const parts: MicroPart[] = [
    { id: 'micro-ap-membrane', name: 'Plasma membrane', kind: `a cell ${A.CELL} µm across, a quarter cut away`, cls: 'organ', color: [0.55, 0.62, 0.7], geometry: fin(membrane), open: true, label: c(-3, R * 0.95, -3),
      clue: 'The outer skin of the dying cell, which stays sealed to the end, so that nothing spills: it shrinks, bubbles and breaks into wrapped pieces.',
      description: 'The plasma membrane stays intact through apoptosis: the cell shrinks, the membrane bubbles (blebbing), and the cell breaks into membrane-wrapped apoptotic bodies, so nothing leaks out to inflame the tissue. In necrosis, the death of injury, the cell swells and the membrane bursts.' },
    { id: 'micro-ap-nucleus', name: 'Nucleus', kind: `${A.NUCLEUS} µm across`, cls: 'organ', color: [0.4, 0.36, 0.62], geometry: fin(envelope), open: true, label: c(NUC.x + 1, NUC.y + NR, NUC.z),
      clue: 'The compartment of the genes, where damage is first sensed and where, at the end, the genome is chopped up and the compartment itself breaks into pieces.',
      description: 'The nucleus. In apoptosis its chromatin condenses against the envelope (pyknosis), then the envelope breaks up and the nucleus falls into pieces (karyorrhexis), each carried off in an apoptotic body.' },
    { id: 'micro-ap-chromatin', name: 'Chromatin (condensing, cut between nucleosomes)', kind: `clumped against the envelope · ${dr}`, cls: 'organ', color: [0.3, 0.22, 0.5], geometry: fin(merge(chromatin)), label: c(NUC.x - 1.5, NUC.y + 1.6, NUC.z + 1.2),
      clue: 'The packed DNA, clumping against the nuclear envelope as the cell dies; an enzyme freed by the executioners cuts it between its spools into pieces of regular size.',
      description: 'An endonuclease freed by the executioner caspases cuts the DNA in the linker between nucleosomes, so the pieces are multiples of one nucleosome\u2019s length: run on a gel they make the "ladder" that tells apoptosis from death by injury (Wikipedia: "Tests for DNA laddering differentiate apoptosis from ischemic or toxic cell death").' },
    { id: 'micro-ap-p53', name: 'p53 (senses DNA damage)', kind: `a transcription factor · ${dr}`, cls: 'organ', color: [0.95, 0.85, 0.3], geometry: fin(p53), label: c(NUC.x - 1.2, NUC.y - 1.9, NUC.z + 1.6),
      clue: 'The guardian of the genome: it builds up when DNA is damaged, stops the cell cycle for repair, and, if the damage cannot be mended, switches on the genes that kill the cell.',
      description: 'p53, a transcription factor. OpenStax: "If damaged DNA is detected, p53 halts the cell cycle and then recruits specific enzymes to repair the DNA. If the DNA cannot be repaired, p53 can trigger apoptosis" (Biology 2e 10.3); it does so by switching on genes for pro-apoptotic members of the Bcl-2 family, which push the mitochondria to open. A cancer cell that has lost p53 survives damage that should have killed it.' },
    { id: 'micro-ap-tcell', name: 'Killer T cell (with Fas ligand)', kind: 'part of a cytotoxic T cell, touching', cls: 'organ', color: [0.45, 0.65, 0.85], geometry: fin(tcell), label: c(-R - 4, 5.5, 4),
      clue: 'An immune cell pressed against the target, presenting a ligand that tells it to kill itself.',
      description: 'A cytotoxic (CD8) T cell that has recognised the target, for example a virus-infected cell. Besides perforin and granzymes, it carries Fas ligand on its surface, which engages the target\u2019s Fas: the extrinsic pathway. The same route deletes T cells that have been activated too long (activation-induced cell death); TNF from macrophages acts through its own death receptor, TNFR1.' },
    { id: 'micro-ap-fasl', name: 'Fas ligand', kind: `a trimer on the T cell · ${dr}`, cls: 'organ', color: [0.3, 0.8, 0.95], geometry: fin(merge(fasl)), label: c(fx - 0.9, fy + 0.5, fz),
      clue: 'The signal on the killer cell\u2019s surface that binds the target\u2019s death receptor.',
      description: 'Fas ligand (FasL, CD95L), a member of the TNF family, on the T cell. Binding gathers the target\u2019s Fas receptors into clusters, which is what starts the signal.' },
    { id: 'micro-ap-receptor', name: 'Death receptors (Fas, TNF receptor 1)', kind: `in the membrane · ${dr}`, cls: 'organ', color: [0.9, 0.45, 0.25], geometry: fin(merge(receptor)), label: c(fx + 0.2, fy - 0.9, fz + 0.4),
      clue: 'Receptors of the cell surface that, when bound, start the cell\u2019s own suicide from the outside.',
      description: 'Fas (CD95, Apo-1) and TNFR1, receptors of the TNF receptor family with a "death domain" inside the cell. Wikipedia: "The interaction between Fas and FasL results in the formation of the death-inducing signaling complex (DISC), which contains the FADD, caspase-8 and caspase-10."' },
    { id: 'micro-ap-disc', name: 'DISC: FADD and caspase-8', kind: `under the receptors · ${dr}`, cls: 'organ', color: [0.95, 0.3, 0.45], geometry: fin(merge(disc)), label: c(fx + 1.6, fy + 0.6, fz + 0.4),
      clue: 'The complex that gathers under the bound death receptors and activates the first protease of the outside route.',
      description: `The death-inducing signalling complex: the adaptor FADD binds the receptors\u2019 death domains and brings pro-caspase-8 molecules together, which cut and activate one another. Caspase-8 is an initiator caspase (initiators: ${F.INITIATORS}). In some cells it activates the executioners directly; in others it cuts Bid, which carries the signal to the mitochondria and joins the two pathways. FLIP can block it.` },
    { id: 'micro-ap-mito', name: 'Mitochondria', kind: `${A.MITO[0]} × ${A.MITO[1]} µm`, cls: 'organ', color: [0.75, 0.45, 0.2], geometry: fin(merge(mito)), label: c(MITOS[1][0].x, MITOS[1][0].y + 1.3, MITOS[1][0].z),
      clue: 'The organelles that make most of the cell\u2019s ATP, and that also hold the protein that, once released, commits the cell to die.',
      description: 'The mitochondria are the switch of the intrinsic pathway. Cytochrome c, a carrier of the electron transport chain, sits between their two membranes; when the outer membrane is made leaky (mitochondrial outer membrane permeabilisation), it escapes into the cytosol, with SMAC, which disarms the inhibitors of apoptosis (IAPs).' },
    { id: 'micro-ap-bcl2', name: 'Bcl-2 (keeps the door shut)', kind: `on the outer membrane · ${dr}`, cls: 'organ', color: [0.35, 0.85, 0.45], geometry: fin(merge(bcl2)), label: c(MITOS[3][0].x + 0.6, MITOS[3][0].y + 0.8, MITOS[3][0].z + 0.4),
      clue: 'A protein of the mitochondrial surface that holds back the pore-formers and so keeps the cell alive; cancers that make too much of it resist dying.',
      description: 'Bcl-2 and Bcl-xL, the anti-apoptotic members of the Bcl-2 family, bind and hold back Bax and Bak. Whether a cell lives or dies is the balance between them and the pro-apoptotic members (Bax, Bak, Bid, Bad: Wikipedia). Too much Bcl-2 lets a cell outlive its time, one way a cancer escapes.' },
    { id: 'micro-ap-bax', name: 'Bax and Bak (open the outer membrane)', kind: `a ring of them · ${dr}`, cls: 'organ', color: [0.95, 0.2, 0.25], geometry: fin(merge(bax)), label: c(M0.x - 0.4, M0.y + 1.1, M0.z + 0.4),
      clue: 'The pro-death members of a protein family that gather in the mitochondrial outer membrane and make it leaky.',
      description: 'Bax and Bak, set off by BH3-only proteins such as Bid when the cell is damaged or loses its survival signals, gather into oligomers in the outer membrane and let cytochrome c out. Wikipedia: "cytochrome c is released from mitochondria through the actions of the proteins Bax and Bak."' },
    { id: 'micro-ap-cytc', name: 'Cytochrome c (released)', kind: `leaving the mitochondrion · ${dr}`, cls: 'organ', color: [0.95, 0.4, 0.75], geometry: fin(merge(cytc)), label: c((M0.x + WHEEL.x) / 2 - 0.8, (M0.y + WHEEL.y) / 2 + 1, (M0.z + WHEEL.z) / 2 + 0.5),
      clue: 'A small electron carrier that normally works between the mitochondrial membranes; out in the cytosol it becomes the signal to die.',
      description: `Cytochrome c, the carrier between complexes III and IV of the electron transport chain. Out in the cytosol it binds Apaf-1 with ATP, and ${F.SPOKES} of each assemble into the apoptosome (Reubold and Eschenburg 2012).` },
    { id: 'micro-ap-wheel', name: 'Apoptosome (Apaf-1, cytochrome c, caspase-9)', kind: `a wheel of ${F.SPOKES} · ${dr}`, cls: 'organ', color: [0.85, 0.75, 0.95], geometry: fin(merge(wheel)), label: c(WHEEL.x + 1.2, WHEEL.y + 0.9, WHEEL.z + 0.2),
      clue: 'A seven-spoked wheel built in the cytosol once the mitochondria have leaked; at its hub the initiator of the inside route is switched on.',
      description: `The apoptosome: "a wheel-like heptamer of seven molecules Apaf-1 and seven molecules cytochrome c", which "binds and activates the initiator caspase-9, which in turn ignites the downstream caspase cascade" (Reubold and Eschenburg 2012).` },
    { id: 'micro-ap-casp', name: 'Executioner caspases (3, 6, 7)', kind: `through the cytoplasm · ${dr}`, cls: 'organ', color: [0.95, 0.25, 0.15], geometry: fin(merge(casp)), label: c(-5, -4.5, 3.5),
      clue: 'Protein-cutting enzymes, made inactive and switched on at the end of either route, that take the cell apart from inside.',
      description: `The effector caspases (${F.EFFECTORS}): "cysteine-dependent aspartate-specific proteases" (Wikipedia), made as inactive pro-caspases and cut into their active form by caspase-8 or caspase-9 (caspase-6 mostly by caspase-3). They cut hundreds of the cell\u2019s proteins: the lamins of the nuclear envelope, the cytoskeleton, and the inhibitor of the DNase that then cuts the DNA. Once they are active the cell cannot turn back.` },
    { id: 'micro-ap-bodies', name: 'Apoptotic bodies', kind: `drawn ${A.BODY_DRAWN[0]}-${A.BODY_DRAWN[1]} µm`, cls: 'organ', color: [0.62, 0.66, 0.74], geometry: fin(merge(bodies)), label: c(BODIES[2][0] + 0.8, BODIES[2][1] + 1.6, BODIES[2][2]),
      clue: 'Sealed pieces into which the dying cell breaks, each wrapped in membrane, so that its contents never leak out.',
      description: 'The cell breaks into membrane-wrapped fragments, some holding pieces of the nucleus. Wikipedia: "apoptosis produces cell fragments called apoptotic bodies that phagocytes are able to engulf and remove before the contents of the cell can spill out onto surrounding cells and cause damage to them."' },
    { id: 'micro-ap-ps', name: 'Phosphatidylserine (eat-me signal)', kind: `flipped to the outside · ${dr}`, cls: 'organ', color: [1, 0.9, 0.2], geometry: fin(merge(ps)), label: c(BODIES[0][0] + 0.6, BODIES[0][1] - 1.8, BODIES[0][2] + 1),
      clue: 'A lipid kept on the inner face of the membrane in a living cell; on the outer face it tells phagocytes to eat.',
      description: 'Phosphatidylserine "is normally found on the inner leaflet surface of the plasma membrane, but is redistributed during apoptosis to the extracellular surface by a protein known as scramblase" (Wikipedia); macrophages have receptors for it.' },
    { id: 'micro-ap-macro', name: 'Macrophage (eats the bodies)', kind: 'part of one, reaching in', cls: 'organ', color: [0.55, 0.5, 0.8], geometry: fin(macro), label: c(R + 7, 6.5, 4),
      clue: 'A phagocyte that clears the sealed pieces quietly, without the inflammation that follows death by injury.',
      description: 'A macrophage engulfs the apoptotic bodies (efferocytosis). Wikipedia: "The removal of dying cells by phagocytes occurs in an orderly manner without eliciting an inflammatory response." After necrosis, by contrast, the spilled contents call in inflammation.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size. The cell is ${A.CELL} µm across, its nucleus ${A.NUCLEUS} µm and a mitochondrion ${A.MITO[0]} × ${A.MITO[1]} µm, as in the cell scene.`,
    `Off scale: every molecule (Fas ligand, the receptors, FADD and the caspases, Bcl-2, Bax, cytochrome c, p53, phosphatidylserine) is a bead about ${A.BEAD_DRAWN} µm across, tens to hundreds of times too large, and there are thousands of each; the apoptosome wheel is drawn ${A.WHEEL_DRAWN} µm across. The apoptotic bodies are drawn ${A.BODY_DRAWN[0]} to ${A.BODY_DRAWN[1]} µm, a choice.`,
    'Simplified: both pathways are drawn in one cell at one time; in life a cell is usually sent down one of them, and the blebs and bodies come at the end, after the cell has shrunk. The T cell and the macrophage are shown only in part.',
  ];
  return { parts, facts };
}

/** How long the motion stands for, and how long it plays. A drawing choice: no single time course was opened, so nothing is timed */
const SEQ = { HOURS_DRAWN: 2, SHOWN_DRAWN: 40 };
function steps(): Motion {
  const lit = (part: string, col: Vec3, a: number, b: number, c2: number, d: number, amount = 0.8, glow = 0.6): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: col, tint: 0 }, { at: b, color: col, tint: amount }, { at: c2, color: col, tint: amount }, { at: d, color: col, tint: 0 }] });
  const P = [0, 0.11, 0.24, 0.36, 0.48, 0.6, 0.72, 0.86];
  const fy = FAS_Y[3], fz = FAS_Z[3], fx = -Math.sqrt(R * R - fy * fy - fz * fz);
  const toWheel: Vec3[] = [[M0.x, M0.y + 0.5, M0.z], [M0.x + 0.6, M0.y + 1.2, M0.z + 1], [WHEEL.x - 0.6, WHEEL.y + 0.3, WHEEL.z], [WHEEL.x, WHEEL.y, WHEEL.z]];
  const toNucleus: Vec3[][] = [[[WHEEL.x, WHEEL.y, WHEEL.z], [2.6, -1, 2], [NUC.x - 1, NUC.y - 1.5, NUC.z + 2]], [[fx + 1.2, fy, fz], [-4, 1, 1.5], [NUC.x - 2.4, NUC.y, NUC.z + 1.2]], [[-5, -4.5, 3.5], [-1, -1.5, 3], [NUC.x - 1.6, NUC.y - 2, NUC.z + 1.5]]];
  const toMito: Vec3[] = [[fx + 1.2, fy, fz], [-6, 0.5, 2], [M0.x - 0.4, M0.y + 0.5, M0.z]];
  const fromNucleus: Vec3[] = [[NUC.x - 1.2, NUC.y - 0.6, NUC.z + 1.4], [0, 0, 2.2], [M0.x + 0.3, M0.y + 0.6, M0.z]];
  const bodyKeys = (part: string): Track => ({ kind: 'keys', part, keys: [{ at: 0, show: false }, { at: P[7] + 0.02, show: false }, { at: P[7] + 0.03, show: true, scale: 0.3 }, { at: P[7] + 0.09, show: true, scale: 1 }, { at: 1, show: true, scale: 1 }] });
  const tracks: Track[] = [
    lit('Bcl-2 (keeps the door shut)', [0.4, 1, 0.5], P[0], P[0] + 0.02, P[1] - 0.01, P[1] + 0.01),
    lit('Killer T cell (with Fas ligand)', [0.5, 0.75, 1], P[1], P[1] + 0.02, P[2] - 0.01, P[2] + 0.02, 0.5, 0.3),
    lit('Fas ligand', [0.3, 0.95, 1], P[1], P[1] + 0.02, P[2] - 0.01, P[2] + 0.02),
    lit('Death receptors (Fas, TNF receptor 1)', [1, 0.55, 0.3], P[1] + 0.03, P[1] + 0.05, P[2] - 0.01, P[2] + 0.02),
    lit('DISC: FADD and caspase-8', [1, 0.3, 0.5], P[2], P[2] + 0.02, P[3] - 0.01, P[3] + 0.02, 0.9),
    lit('p53 (senses DNA damage)', [1, 0.95, 0.35], P[3], P[3] + 0.02, P[4] - 0.01, P[4] + 0.02, 0.9),
    lit('Bax and Bak (open the outer membrane)', [1, 0.25, 0.25], P[4], P[4] + 0.02, P[5] - 0.01, P[5] + 0.02, 0.9),
    lit('Mitochondria', [1, 0.55, 0.25], P[4], P[4] + 0.02, P[5] - 0.01, P[5] + 0.02, 0.4, 0.3),
    lit('Cytochrome c (released)', [1, 0.5, 0.85], P[4] + 0.04, P[4] + 0.06, P[6] - 0.01, P[6] + 0.02, 0.9),
    lit('Apoptosome (Apaf-1, cytochrome c, caspase-9)', [0.9, 0.8, 1], P[5], P[5] + 0.02, P[6] - 0.01, P[6] + 0.02, 0.9),
    lit('Executioner caspases (3, 6, 7)', [1, 0.3, 0.15], P[6], P[6] + 0.02, 0.98, 1, 0.9),
    { kind: 'keys', part: 'Chromatin (condensing, cut between nucleosomes)', glow: 0.3, keys: [{ at: P[6] + 0.02, color: [0.15, 0.08, 0.3], tint: 0, scale: 1 }, { at: P[7], color: [0.15, 0.08, 0.3], tint: 0.8, scale: 0.85 }, { at: 1, color: [0.15, 0.08, 0.3], tint: 0.8, scale: 0.85 }] },
    { kind: 'keys', part: 'Plasma membrane', keys: [{ at: P[7], scale: 1 }, { at: P[7] + 0.08, scale: 0.9 }, { at: 1, scale: 0.9 }] },
    bodyKeys('Apoptotic bodies'), bodyKeys('Phosphatidylserine (eat-me signal)'),
    lit('Macrophage (eats the bodies)', [0.7, 0.6, 1], P[7] + 0.06, P[7] + 0.08, 0.98, 1, 0.5, 0.3),
    { kind: 'flow', name: 'The death signal (a marker)', paths: [toMito], count: 6, radius: 0.22, colors: [[1, 0.35, 0.5]], emit: [P[2] + 0.02, P[3] - 0.02], life: 0.08, brightness: 1.4 },
    { kind: 'flow', name: 'p53\u2019s message to the mitochondria (a marker)', paths: [fromNucleus], count: 6, radius: 0.22, colors: [[1, 0.95, 0.35]], emit: [P[3] + 0.02, P[4] - 0.01], life: 0.08, brightness: 1.4 },
    { kind: 'flow', name: 'Cytochrome c (a marker)', paths: [toWheel], count: 14, radius: 0.18, spread: 0.5, colors: [[1, 0.5, 0.85]], emit: [P[4] + 0.04, P[5] + 0.04], life: 0.08, brightness: 1.4 },
    { kind: 'flow', name: 'Executioner caspases at work (a marker)', paths: toNucleus, count: 16, radius: 0.2, spread: 0.4, colors: [[1, 0.3, 0.15]], emit: [P[6] + 0.01, P[7] - 0.02], life: 0.08, brightness: 1.4 },
    {
      kind: 'readout', note: 'Wikipedia (Apoptosis) and Reubold and Eschenburg 2012; nothing here is computed or timed.',
      items: [
        { label: 'Cells lost to apoptosis a day, adult', unit: 'billion', text: `${F.PER_DAY_BN[0]}–${F.PER_DAY_BN[1]}` },
        { label: 'Child of 8 to 14', unit: 'billion', text: `${F.CHILD_BN[0]}–${F.CHILD_BN[1]}` },
        { label: 'Apoptosome: Apaf-1 + cytochrome c', unit: '', text: `${F.SPOKES} of each` },
        { label: 'Initiator caspases (main human ones)', unit: '', text: F.INITIATORS },
        { label: 'Executioner caspases', unit: '', text: F.EFFECTORS },
      ],
    },
  ];
  return {
    kind: 'schematic', seconds: SEQ.HOURS_DRAWN * 3600, shown: SEQ.SHOWN_DRAWN, loop: false, uneven: true, span: 'A cell sent to die, by either route',
    units: { per: A.U, origin: [0, 1.2, 0] },
    note: 'A diagram of the order of events, drawn on the parts of this scene: which proteins act and in what order is the textbook account (Wikipedia, Apoptosis; OpenStax Biology 2e 9.3 and 10.3; Reubold and Eschenburg 2012). The beads are markers, drawn, not counted, and far larger than molecules. Both routes are shown one after the other in one cell.',
    scale: `Not timed: no time course for one cell was opened. The ${SEQ.HOURS_DRAWN} hours the sequence is said to stand for are a drawing choice, and the steps are shown at equal length, which they are not.`,
    phases: [
      { at: P[0], name: 'A living cell: the brakes are on', look: ['Bcl-2 (keeps the door shut)', 'Mitochondria'],
        text: 'Every cell carries what it needs to kill itself, held in check. The caspases are made as inactive pro-caspases; Bcl-2 on the mitochondria holds back Bax and Bak; inhibitor proteins (IAPs) mop up any caspase that switches on by chance. Apoptosis is how the body removes cells it no longer needs or that have gone wrong: the webs between the fingers of the embryo, T cells that react to self, cells with damaged DNA (OpenStax Biology 2e 9.3).' },
      { at: P[1], name: 'From outside: a killer cell gives the order', look: ['Killer T cell (with Fas ligand)', 'Fas ligand', 'Death receptors (Fas, TNF receptor 1)'],
        text: 'The extrinsic pathway. A cytotoxic T cell presses Fas ligand onto the target\u2019s Fas receptors (TNF from macrophages does the same through TNFR1). Binding gathers the receptors into clusters, and their death domains, inside the cell, recruit the adaptor FADD.' },
      { at: P[2], name: 'The DISC switches on caspase-8', look: ['DISC: FADD and caspase-8', 'Death receptors (Fas, TNF receptor 1)'],
        text: 'FADD brings pro-caspase-8 molecules together in the death-inducing signalling complex (DISC), and they cut and activate one another. In some cells caspase-8 goes straight on to the executioners; in others it also cuts Bid, which travels to the mitochondria (the marker) and pulls in the intrinsic pathway to amplify the signal.' },
      { at: P[3], name: 'From inside: p53 and the damage sensors', look: ['p53 (senses DNA damage)', 'Nucleus'],
        text: 'The intrinsic pathway starts inside the cell: DNA damage that cannot be repaired, loss of growth factors or of contact with the matrix, misfolded protein in the ER. p53 builds up when DNA is damaged; it first halts the cycle for repair, and "If the DNA cannot be repaired, p53 can trigger apoptosis" (OpenStax Biology 2e 10.3), by switching on pro-apoptotic members of the Bcl-2 family.' },
      { at: P[4], name: 'Bax and Bak open the mitochondria', look: ['Bax and Bak (open the outer membrane)', 'Bcl-2 (keeps the door shut)', 'Cytochrome c (released)'],
        text: 'The BH3-only proteins overwhelm Bcl-2 and set off Bax and Bak, which gather in the outer mitochondrial membrane and make it leaky. This is the point of no return: cytochrome c and SMAC pour out of the space between the membranes. The balance between the guards (Bcl-2, Bcl-xL) and the pore-formers decides whether a cell lives.' },
      { at: P[5], name: 'The apoptosome switches on caspase-9', look: ['Apoptosome (Apaf-1, cytochrome c, caspase-9)', 'Cytochrome c (released)'],
        text: `In the cytosol cytochrome c binds Apaf-1 with ATP, and ${F.SPOKES} of each assemble into a wheel, the apoptosome, which binds and activates caspase-9, "which in turn ignites the downstream caspase cascade" (Reubold and Eschenburg 2012). SMAC disarms the IAPs, so nothing now holds the caspases back.` },
      { at: P[6], name: 'The executioners: caspase-3, -6 and -7', look: ['Executioner caspases (3, 6, 7)', 'Chromatin (condensing, cut between nucleosomes)'],
        text: `Caspase-8 or caspase-9 cuts caspase-3 and caspase-7 into their active form, and caspase-3 in turn activates caspase-6 (Slee et al. 1999): these are the executioners, caspases ${F.EFFECTORS}. These cysteine proteases, which cut after aspartate, take the cell apart: the nuclear lamins, the cytoskeleton, and the inhibitor of a DNase, which then cuts the DNA between the nucleosomes, giving the "ladder" of fragments. The chromatin condenses (pyknosis) and the nucleus breaks up (karyorrhexis).` },
      { at: P[7], name: 'Blebs, bodies and the eat-me signal', look: ['Apoptotic bodies', 'Phosphatidylserine (eat-me signal)', 'Macrophage (eats the bodies)'],
        text: `The cell shrinks, its membrane bubbles, and it breaks into sealed apoptotic bodies. Scramblase flips phosphatidylserine to the outer face: an eat-me signal that macrophages answer, clearing the pieces without inflammation. Necrosis, the death of injury, is the opposite: the cell swells, bursts and inflames the tissue. An adult loses ${F.PER_DAY_BN[0]} to ${F.PER_DAY_BN[1]} billion cells a day this way (Wikipedia). Too little or too much apoptosis is "a factor in many human conditions including neurodegenerative diseases, ischemic damage, autoimmune disorders and many types of cancer" (Elmore 2007).` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'apoptosis', title: 'Apoptosis', view: [0.3, 0.2, 1], build: apoptosis, motion: steps(),
  names: ["Plasma membrane", "Nucleus", "Chromatin (condensing, cut between nucleosomes)", "p53 (senses DNA damage)", "Killer T cell (with Fas ligand)", "Fas ligand", "Death receptors (Fas, TNF receptor 1)", "DISC: FADD and caspase-8", "Mitochondria", "Bcl-2 (keeps the door shut)", "Bax and Bak (open the outer membrane)", "Cytochrome c (released)", "Apoptosome (Apaf-1, cytochrome c, caspase-9)", "Executioner caspases (3, 6, 7)", "Apoptotic bodies", "Phosphatidylserine (eat-me signal)", "Macrophage (eats the bodies)"],
  of: () => false,
  blurb: 'One cell sent to die by both routes: Fas ligand on its death receptors and caspase-8; p53, Bax and Bak against Bcl-2, cytochrome c and the apoptosome; then the executioner caspases, the cut DNA, the blebs and the eat-me signal.',
};
