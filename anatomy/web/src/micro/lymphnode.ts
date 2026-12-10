import * as THREE from 'three';
import { type MicroPart, type MicroScene } from './kit.ts';

/**
 * A lymph node from real data: the lymph node of the HuBMAP Human Reference Atlas (v1.4, CC BY 4.0; Yao, Browne and
 * Schlehlein 2024), which its makers built from three-dimensional light microscopy of an optically cleared MOUSE lymph
 * node (Li, Germain and Gerner 2017, PNAS) and publish at the size of a human node. The meshes are thinned for a phone
 * by pipeline/scans/hra/build_lymphnode.py; nothing is reshaped. In millimetres, then enlarged by one factor.
 */
const N = {
  /** metres of the scene per millimetre: 22 times the size of the model */
  U: 0.022,
  /** a human node: long and short axis. measured: short axis greater than 10 mm usually considered abnormal; long axis 2-25 mm, average 15 mm (Spijkers et al. 2020, Pediatr Radiol (doi 10.1007/s00247-019-04595-y); Wikipedia: Lymph node (last resort, for long axis); https://link.springer.com/article/10.1007/s00247-019-04595-y). Both figures seen only in search-result snippets (pages not opened in full) */
  NODE: [10, 6.4] as [number, number],
  /** a human follicle, and the germinal centre in it. measured: primary lymphoid follicles average 1 mm in diameter; measured section areas: follicle median 0.045 mm2 (range up to 6.4 mm2), germinal centre median 0.020 mm2 (range up to 2.7 mm2) (Basicmedicalkey: The Normal Lymph Node (textbook chapter excerpt); Seidl et al. 2018, Sci Rep (PMC5871837); https://basicmedicalkey.com/the-normal-lymph-node/). Weak sourcing - textbook excerpt site plus derived diameters */
  FOLLICLE: 0.8, GERMINAL: 0.46,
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
      description: 'Round clusters of B cells in the cortex. A follicle that has not met its antigen is uniform (primary). When B cells are activated, with the help of T cells, it develops a germinal centre and is called secondary. In an active follicle the pale middle is the germinal centre, where B cells divide rapidly, mutate their antibody genes (somatic hypermutation), are selected for the best fit (affinity maturation), switch the class of antibody they make, and leave as plasma cells or memory B cells: this is why nodes swell during an infection. The follicles shown are the real ones of this node; germinal centres are not marked in the data.' },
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
      description: 'A coat of dense connective tissue. Partitions (trabeculae) run inward from it between the follicles, and a fine mesh of reticular fibres fills the rest and holds the cells. Just under it is the subcapsular sinus, where the lymph arrives. Shown is the outer surface of the real node; the half toward you is taken away so that the inside can be seen.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times the size of the model, which is ${N.MODEL.join(' by ')} mm: the size of a human node (in people the long axis averages about 15 mm and a follicle about ${N.FOLLICLE} mm).`,
    'Real, with a caveat: this is the lymph node of the HuBMAP Human Reference Atlas, built from three-dimensional microscopy of a cleared lymph node of a mouse and enlarged about ten times to human size; the plan of a node is the same in both. The blood vessels, medulla and paracortex have the look of surfaces traced from the images; the capsule, follicles and lymph vessels look tidied by hand, and the atlas does not say which is which.',
    'From outside in: capsule; cortex with its follicles (B cells); paracortex (T cells); medulla (cords of plasma cells, with sinuses between them). The vessels enter and leave at the hilum, on the far side: turn the node to see it.',
    'Not in the data, so not shown: germinal centres, the lymph sinuses (they are the spaces under the capsule and between the cords), the trabeculae, and which vessels are arteries, veins or high endothelial venules.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'lymphnode', title: 'Lymph node', view: [0.2, 0.1, 1], study: ['lymphatic', 'immune'], build: lymphnode,
  names: ["Lymphoid follicles (B cells)", "Paracortex (T cells)", "Medulla (cords of plasma cells)", "Blood vessels of the node", "Afferent lymphatic vessels", "Efferent lymphatic vessel", "Capsule"],
  of: (o) => o.system === 'lymphatic' && /node/i.test(o.name),
  blurb: 'A real lymph node, from three-dimensional microscopy of a cleared mouse node: its follicles of B cells, the T-cell zone, the medulla, every blood vessel, and the lymph vessels in and out.',
};
