import * as THREE from 'three';
import { type MicroPart, type MicroScene, type Motion, type Vec3 } from './kit.ts';

/**
 * A lymph node from real data: the lymph node of the HuBMAP Human Reference Atlas (v1.4, CC BY 4.0; Yao, Browne and
 * Schlehlein 2024), which its makers built from three-dimensional light microscopy of an optically cleared MOUSE lymph
 * node (Li, Germain and Gerner 2017, PNAS) and publish at the size of a human node. The meshes are thinned for a phone
 * by pipeline/scans/hra/build_lymphnode.py; nothing is reshaped. In millimetres, then enlarged by one factor.
 */
const N = {
  /** metres of the scene per millimetre: 22 times the size of the model */
  U: 0.022,
  /** the model shown: long, across, thick, as its makers publish it. measured: 19.6 by 11.6 by 9.3 mm (our measurement of the HuBMAP Human Reference Atlas lymph node, v1.4; https://doi.org/10.48539/HBM425.PTPB.732). The node that was imaged was a mouse's, about a tenth of this; the atlas enlarged it to the size of a human node */
  MODEL: [19.6, 11.6, 9.3] as [number, number, number],
  /** follicles in it, and the largest as a share of the node's length. measured: 14 follicles, the largest 17% of the node's length, the median 12% (our measurement of the same model) */
  FOLLICLES: [14, 0.17] as [number, number],
  /** share of the node's volume taken by the paracortex, the medulla, the follicles and the blood vessels. measured: 31%, 30%, 10% and 6% (our measurement of the same model) */
  SHARE: [0.31, 0.3, 0.1, 0.06] as [number, number, number, number],
};

function lymphnode(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the lymph node scene needs its file of real data');
  const { U } = N, lift = 1.2;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, y * U + lift, z * U);
  const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let b = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i; return at(p.getX(b), p.getY(b), p.getZ(b)); };
  /** the capsule, with the half toward the viewer taken away so that the inside can be seen */
  const open = (g: THREE.BufferGeometry) => { const p = g.attributes.position, ix = g.index!, keep: number[] = []; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); if (p.getZ(a) + p.getZ(b) + p.getZ(c) < 0) keep.push(a, b, c); } const o = g.clone(); o.setIndex(keep); return o; };
  const keys = ['capsule', 'follicles', 'paracortex', 'medulla', 'blood_vessels', 'afferent_lymphatics', 'efferent_lymphatic'] as const;
  const g = {} as Record<(typeof keys)[number], THREE.BufferGeometry>, lab = {} as Record<(typeof keys)[number], THREE.Vector3>;
  for (const k of keys) { const raw = k === 'capsule' ? open(scan.get(k)!) : scan.get(k)!.clone(); lab[k] = front(raw); g[k] = raw.scale(U, U, U).translate(0, lift, 0); }
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const parts: MicroPart[] = [
    { id: 'micro-ln-follicle', name: 'Lymphoid follicles (B cells)', kind: `${N.FOLLICLES[0]} in this node`, cls: 'organ', color: [0.25, 0.3, 0.6], geometry: g.follicles, label: lab.follicles,
      clue: 'Round clusters in the outer zone of the node: the home of the cells that will make antibodies.',
      description: 'Round clusters of B cells in the cortex. A follicle that has not met its antigen is uniform (primary). When B cells are activated, with the help of T cells, it develops a germinal centre and is called secondary. In an active follicle the pale middle is the germinal centre, where B cells divide rapidly, mutate their antibody genes (somatic hypermutation), are selected for the best fit (affinity maturation), switch the class of antibody they make, and leave as plasma cells or memory B cells: this is why nodes swell during an infection. The follicles shown are the ones in this model of the node (their smooth shapes look tidied by hand); germinal centres are not marked in the data.' },
    { id: 'micro-ln-para', name: 'Paracortex (T cells)', kind: `${pct(N.SHARE[0])} of the node`, cls: 'organ', color: [0.5, 0.26, 0.45], geometry: g.paracortex, label: lab.paracortex,
      clue: 'The zone deep to the follicles: the T-cell zone, where dendritic cells arriving from the tissues show antigen to them.',
      description: 'The deep cortex: the T-cell zone. Dendritic cells that have picked up antigen in the tissues arrive by the lymph and present it here on MHC molecules; the rare T cell whose receptor fits is activated and multiplies. Helper T cells (CD4, MHC II) then help B cells at the edge of the follicles; cytotoxic T cells (CD8, MHC I) leave to kill infected cells. Shown is the real T-cell zone of this node, in two lobes.' },
    { id: 'micro-ln-cords', name: 'Medulla (cords of plasma cells)', kind: `${pct(N.SHARE[1])} of the node`, cls: 'organ', color: [0.6, 0.45, 0.15], geometry: g.medulla, label: lab.medulla,
      clue: 'Strands of tissue in the core of the node, packed with the cells that pour out antibody into the lymph as it leaves.',
      description: 'Strands of lymphoid tissue in the medulla, rich in plasma cells: B cells that have become antibody factories. Their antibodies leave in the lymph and reach the blood. Between the cords run the medullary sinuses, lined with macrophages that filter the lymph: the last stretch of its path from the subcapsular sinus under the capsule, inward beside the follicles, to the hilum. Shown is the real medulla: a layer on the side of the hilum with cords running inward.' },
    { id: 'micro-ln-vessels', name: 'Blood vessels of the node', kind: 'in and out at the hilum', cls: 'organ', color: [0.58, 0.12, 0.1], geometry: g.blood_vessels, label: lab.blood_vessels,
      clue: 'The network that brings most lymphocytes to the node: they leave the circulation through small veins with unusually tall lining cells, in the T-cell zone.',
      description: 'The artery enters at the hilum and branches out to the cortex; the veins gather there again and leave. In the paracortex are the high endothelial venules: small veins with tall lining cells, through which most lymphocytes enter a node, from the blood, not by the lymph. They recirculate, blood → node → lymph → blood, passing through node after node until they meet their antigen. Shown is the whole real vessel tree of this node, about a metre and a half of it at this size; arteries and veins are not told apart in the data.' },
    { id: 'micro-ln-afferent', name: 'Afferent lymphatic vessels', kind: 'lymph in, through the capsule', cls: 'organ', color: [0.36, 0.5, 0.2], geometry: g.afferent_lymphatics, label: lab.afferent_lymphatics,
      clue: 'Several vessels that enter all over the rounded surface, bringing the fluid drained from the tissues, with whatever antigens and cells it has picked up.',
      description: 'Several vessels bring lymph in through the convex surface. Lymph is the fluid filtered out of the capillaries and not taken back (about 3 litres a day), with proteins, fats absorbed from the gut (as chylomicrons, through the lacteals), antigens and cells. Valves keep it moving one way. Two short lengths are in the data.' },
    { id: 'micro-ln-efferent', name: 'Efferent lymphatic vessel', kind: 'lymph out, at the hilum', cls: 'organ', color: [0.22, 0.45, 0.18], geometry: g.efferent_lymphatic, label: lab.efferent_lymphatic,
      clue: 'It leaves at the notch, and fewer leave than enter. It carries the filtered fluid, with antibodies and activated lymphocytes added, on towards the veins in the neck.',
      description: 'Lymph leaves by one or two vessels at the hilum, carrying antibodies and activated lymphocytes. It passes on through further nodes, then by the thoracic duct (or the right lymphatic duct) into the veins at the base of the neck.' },
    { id: 'micro-ln-capsule', name: 'Capsule', kind: 'the front half is taken away', cls: 'organ', color: [0.45, 0.38, 0.33], geometry: g.capsule, open: true, label: lab.capsule,
      clue: 'A coat of connective tissue that holds the soft tissue of the node in shape; the incoming fluid first spreads out in the space just under it.',
      description: 'A coat of dense connective tissue. Partitions (trabeculae) run inward from it between the follicles, and a fine mesh of reticular fibres fills the rest and holds the cells. Just under it is the subcapsular sinus, where the lymph arrives. Shown is the model\'s outer surface of the node (it looks tidied by hand); the half toward you is taken away so that the inside can be seen.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times the size of the model, which is ${N.MODEL.join(' by ')} mm: the size of a human node (in people the long axis averages about 15 mm), though not its follicles: a human follicle is usually well under 1 mm across, so the ${N.FOLLICLES[0]} here, mostly about 2 mm, are a mouse's follicles enlarged, and a human node of this size has many more, smaller ones.`,
    'Real, with a caveat: this is the lymph node of the HuBMAP Human Reference Atlas, built from three-dimensional microscopy of a cleared lymph node of a mouse and enlarged about ten times to human size; the plan of a node is the same in both. The blood vessels, medulla and paracortex have the look of surfaces traced from the images; the capsule, follicles and lymph vessels look tidied by hand, and the atlas does not say which is which. The file was put together in a 3D modelling program, so treat it as a model made from a scan, not as the scan itself.',
    'From outside in: capsule; cortex with its follicles (B cells); paracortex (T cells); medulla (cords of plasma cells, with sinuses between them). The blood vessels enter and leave at the hilum, and the efferent lymph vessel leaves there (the afferent lymph vessels come in through the rounded surface), on the far side: turn the node to see it.',
    'Not in the data, so not shown: germinal centres, the lymph sinuses (they are the spaces under the capsule and between the cords), the trabeculae, and which vessels are arteries, veins or high endothelial venules.',
  ];
  return { parts, facts };
}

/**
 * Lymph passing through the node, as motion, drawn on the real shapes. The shapes are data; the movement is not. The
 * ends of the vessels below were read off the atlas's own meshes, in millimetres.
 */
const LY = {
  /** fluid that leaves the blood capillaries each day and is not taken back by them, litres: this is what becomes lymph. reference: 20 L filtered, 17 L reabsorbed, the remaining 3 L drained by the lymphatic system (OpenStax Anatomy and Physiology 2e, section 21.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/21-1-anatomy-of-the-lymphatic-and-immune-systems) */
  PER_DAY: 3,
  /** how long the loop is said to stand for: a drawing choice (a steady flow has no beginning or end) */
  LOOP_S_DRAWN: 60,
  /** the two afferent vessels of the model (outer end, middle, inner end) and the efferent vessel (inner end, middle, outer end), from the meshes */
  AFFERENT: [[[1.01, -1.22, 6.12], [1.02, -1.12, 5.03], [0.1, -0.07, 4.13]], [[-4.98, 6.15, 3], [-3.91, 6.23, 2.8], [-2.61, 6.51, 3.04]]] as Vec3[][],
  EFFERENT: [[0.7, 0.24, -0.26], [1.77, -0.83, -3.02], [6.45, -3.93, -4.39]] as Vec3[],
};
function lymphFlow(): Motion {
  // inside the node the sinuses are not in the data: the dots are led under the capsule, through the cortex and the medulla, to the hilum, in a few drawn lines
  const inside: Vec3[][] = [[[0.6, -1.5, 3.2], [0.9, -1.2, 1.6]], [[-1.6, 0.4, 3.3], [-0.4, 0.2, 1.5]], [[-2.2, 4.2, 2.6], [-0.6, 2, 1.2]], [[-1.2, 5.6, 1.6], [0.4, 2.6, 0.6]]];
  const paths = inside.map((mid, k) => [...LY.AFFERENT[k < 2 ? 0 : 1], ...mid, ...LY.EFFERENT] as Vec3[]);
  return {
    kind: 'schematic', seconds: LY.LOOP_S_DRAWN, shown: 30, loop: true, span: 'A minute of steady flow', uneven: true,
    units: { per: N.U, origin: [0, 1.2, 0] },
    note: 'The shapes are real (a cleared lymph node of a mouse, at the size of a human node); the movement is drawn. The dots stand for lymph and the cells it carries, and are drawn far too large. They go in by the afferent vessels and out by the efferent one, which is the textbook direction; the sinuses they would run in are not in the data, so the lines through the node are drawn, and part of the way the dots are hidden inside the tissue.',
    scale: `The dots show the direction, not the speed: nothing here is timed. About ${LY.PER_DAY} litres of lymph a day pass through the body's nodes on the way back to the blood.`,
    phases: [
      { at: 0, name: 'Lymph arrives by the afferent vessels', look: ['Afferent lymphatic vessels', 'Capsule'],
        text: `Fluid that leaks from the blood capillaries and is not taken back, about ${LY.PER_DAY} litres a day, is collected by the lymph vessels. Several afferent vessels bring it through the capsule of a node. With it come anything that entered the tissue (bacteria, bits of virus) and dendritic cells that have picked up antigen there.` },
      { at: 0.25, name: 'Through the cortex: antigen meets lymphocytes', look: ['Lymphoid follicles (B cells)', 'Paracortex (T cells)'],
        text: 'The lymph seeps slowly through sinuses lined with macrophages, which filter it. In the paracortex, dendritic cells show antigen on MHC to T cells; in the follicles, B cells meet antigen directly. The rare lymphocyte whose receptor fits is selected and divides (clonal selection): that is why a node swells during an infection.' },
      { at: 0.5, name: 'Through the medulla: antibodies are added', look: ['Medulla (cords of plasma cells)'],
        text: 'Activated B cells become plasma cells, which settle in the cords of the medulla and pour antibody into the lymph passing by. Activated T cells leave with the lymph to go where the infection is.' },
      { at: 0.75, name: 'Out by the efferent vessel, back to the blood', look: ['Efferent lymphatic vessel', 'Blood vessels of the node'], from: [0.6, 0.1, -1],
        text: 'One efferent vessel leaves at the hilum, where the blood vessels enter. Valves keep the lymph moving one way, from node to node, to the thoracic duct or the right lymphatic duct and into the veins at the root of the neck. Fewer vessels lead out than in, which slows the lymph inside the node. Most lymphocytes enter a node not with the lymph but from its blood vessels.' },
    ],
    tracks: [
      { kind: 'flow', name: 'Lymph', paths, count: 220, radius: 0.26, spread: 0.35, colors: [[0.6, 1, 0.45], [0.6, 1, 0.45], [0.95, 1, 0.5]], laps: 2 },
    ],
  };
}

export const scene: MicroScene = {
  key: 'lymphnode', title: 'Lymph node', view: [0.2, 0.1, 1], study: ['lymphatic', 'immune'], build: lymphnode, motion: lymphFlow(),
  names: ["Lymphoid follicles (B cells)", "Paracortex (T cells)", "Medulla (cords of plasma cells)", "Blood vessels of the node", "Afferent lymphatic vessels", "Efferent lymphatic vessel", "Capsule"],
  of: (o) => o.system === 'lymphatic' && /node/i.test(o.name),
  blurb: 'A real lymph node, from three-dimensional microscopy of a cleared mouse node: its follicles of B cells, the T-cell zone, the medulla, its tree of blood vessels, and the lymph vessels in and out.',
};
