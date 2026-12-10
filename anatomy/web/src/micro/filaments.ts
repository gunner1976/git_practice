import * as THREE from 'three';
import { type MicroPart, type MicroScene } from './kit.ts';

/**
 * The filaments of muscle up close, from real structures in the Protein Data Bank (CC0): a stretch of human cardiac
 * thick filament (8G4L), a stretch of thin filament with human cardiac tropomyosin and troponin (6KN8), and myosin
 * heads bound to actin (7JH7). The surfaces are computed from their atoms by pipeline/molecules/filaments.py, which
 * also measures the sizes marked "our measurement" below. In nanometres, then enlarged by one factor.
 */
const A = {
  /** metres of the scene per nanometre: 8 million times life size */
  U: 0.008,
  /** the thick filament here: its shaft (the packed tails) across, and across with the folded heads. measured: 14.2 nm and 33.7 nm in the human cardiac thick filament; the lengths of tail that lift off the shaft to carry the heads (S2, residues 844 to about 1200) reach 22.5 nm (our measurement of the coordinates of PDB 8G4L; https://www.rcsb.org/structure/8G4L) */
  THICK: [14.2, 33.7] as [number, number],
  /** from one crown of heads to the next along the thick filament. measured: 14.0 and 14.9 nm between the three crowns of the structure (our measurement of the coordinates of PDB 8G4L); published as 14.3 nm, with a repeat of 42.9 nm */
  CROWN: 14.3,
  /** myosin molecules, strands of titin and molecules of myosin-binding protein C in the stretch shown. measured: 39, 6 and 3 (PDB 8G4L) */
  COUNT: [39, 6, 3] as [number, number, number],
  /** the thin filament: across, and the rise from one actin to the next. measured: 8.4 nm and 2.74 nm (our measurement of the coordinates of PDB 6KN8; https://www.rcsb.org/structure/6KN8) */
  THIN: [8.4, 2.74] as [number, number],
  /** tropomyosin: its repeat along the filament, one molecule for seven actins of a strand. measured: 14 x 2.74 = 38.4 nm; one chain as modelled (274 of its 284 residues) is 36.4 nm end to end, and 39.2 nm is the span of the molecules of both strands taken together (our measurement of the coordinates of PDB 6KN8) */
  TROPOMYOSIN: 38.4,
  /** how well the actins under the bound heads fit the actins of the thin filament they are set on. measured: 0.12 nm root-mean-square over the alpha carbons of five actins (our fit of PDB 7JH7 on PDB 6KN8) */
  FIT: 0.12,
  /** from the axis of a thick filament to the axis of a thin filament beside it. reference: thick filaments stand about 42 nm apart in a hexagonal array with a thin filament at the centre of each triangle, which is 42 / 1.73 = 24 nm from each */
  APART: 24.2,
};

function filaments(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the filaments scene needs its file of real structures');
  const { U } = A, lift = 1.2, cx = -1.2, cy = -7.6;
  const at = (x: number, y: number, z: number) => new THREE.Vector3((x - cx) * U, (y - cy) * U + lift, z * U);
  /** the point of a part nearest the viewer: for its label */
  const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let b = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i; return at(p.getX(b), p.getY(b), p.getZ(b)); };
  const keys = ['actin', 'tropomyosin', 'troponin_c', 'troponin_i', 'troponin_t', 'heads_bound', 'heads_rest', 'light_chains', 'tails', 'titin', 'mybpc'] as const;
  const g = {} as Record<(typeof keys)[number], THREE.BufferGeometry>, lab = {} as Record<(typeof keys)[number], THREE.Vector3>;
  for (const k of keys) { const raw = scan.get(k)!.clone(); lab[k] = front(raw); g[k] = raw.translate(-cx, -cy, 0).scale(U, U, U).translate(0, lift, 0); }
  const nm = (v: number) => `${v} nm`;
  const parts: MicroPart[] = [
    { id: 'micro-fi-actin', name: 'Actin (thin filament)', kind: `${nm(A.THIN[0])} across · a subunit every ${nm(A.THIN[1])}`, cls: 'organ', color: [0.55, 0.22, 0.2], geometry: g.actin, label: lab.actin,
      clue: 'Two strands of round subunits twisted about each other: the track that the motors pull on. Every subunit has a place where a motor head can take hold.',
      description: 'The thin filament is a double helix of actin subunits, each with a binding site for a myosin head. Thin filaments are anchored in the Z disc and reach toward the middle of the sarcomere; when the heads pull them inward the sarcomere shortens, while the filaments themselves keep their length (the sliding filament model). Shown: fifteen real actin subunits (rabbit muscle actin, which is identical to the human protein).' },
    { id: 'micro-fi-tm', name: 'Tropomyosin', kind: `one for each seven actins · ${nm(A.TROPOMYOSIN)}`, cls: 'organ', color: [0.6, 0.5, 0.12], geometry: g.tropomyosin, label: lab.tropomyosin,
      clue: 'A long thin rod lying along each strand of the track, covering seven subunits. In resting muscle it lies over the places where the motors would take hold.',
      description: 'A rod of two alpha helices coiled round each other, lying end to end along each strand of the thin filament; each molecule covers seven actins. In relaxed muscle it blocks the sites on actin where myosin binds. When calcium binds troponin, tropomyosin is moved aside and the sites are uncovered. Shown: real human cardiac tropomyosin, in the calcium-bound (switched-on) state.' },
    { id: 'micro-fi-tnc', name: 'Troponin C', kind: 'binds calcium', cls: 'organ', color: [0.2, 0.5, 0.3], geometry: g.troponin_c, label: lab.troponin_c,
      clue: 'The sensor of the switch: the part that binds the calcium released from the sarcoplasmic reticulum, and so starts the contraction.',
      description: 'The calcium sensor (C for calcium). When an action potential releases Ca2+ from the sarcoplasmic reticulum, calcium binds troponin C; its change of shape is passed through the other two troponins to tropomyosin. When calcium is pumped back into the reticulum (by an ATP-driven pump), it lets go and the muscle relaxes. It is a relative of calmodulin, which does the same job in smooth muscle.' },
    { id: 'micro-fi-tni', name: 'Troponin I', kind: 'holds the switch off', cls: 'organ', color: [0.25, 0.35, 0.62], geometry: g.troponin_i, label: lab.troponin_i,
      clue: 'The inhibitory part of the switch: at rest it grips the track and keeps the blocking rod in place. The heart\'s own version of it, found in the blood, is the test for a heart attack.',
      description: 'The inhibitory subunit (I for inhibition): at rest it binds actin and holds tropomyosin over the myosin-binding sites; when troponin C takes up calcium, troponin I lets go of actin. Cardiac troponin I and T differ from the skeletal forms, so finding them in the blood shows that heart muscle cells have died: the standard test for myocardial infarction. Shown: real human cardiac troponin I.' },
    { id: 'micro-fi-tnt', name: 'Troponin T', kind: 'ties the switch to tropomyosin', cls: 'organ', color: [0.5, 0.28, 0.5], geometry: g.troponin_t, label: lab.troponin_t,
      clue: 'The part of the switch with a long tail that lies along the blocking rod and fastens the other two parts to it.',
      description: 'The subunit that binds tropomyosin (T for tropomyosin): its long tail lies along the rod and anchors the whole troponin complex, one complex for every seven actins. Shown: real human cardiac troponin T, as far as it could be seen in the structure.' },
    { id: 'micro-fi-bound', name: 'Myosin heads on actin (cross-bridges)', kind: 'gripping, at the end of the stroke', cls: 'organ', color: [0.62, 0.36, 0.1], geometry: g.heads_bound, label: lab.heads_bound,
      clue: 'Motors caught holding on to the track at the end of their stroke, with no ATP in them: the state in which a muscle stiffens after death.',
      description: 'A myosin head binds actin, then tilts (the power stroke) as it releases phosphate and ADP, pulling the thin filament toward the middle of the sarcomere. A new ATP makes it let go; splitting that ATP re-cocks it. One ATP is used for each stroke of each head. With no ATP the heads stay locked on actin: rigor, as in rigor mortis. Shown: three real heads in rigor on actin, set on this filament by matching the actins of their own structure to the actins here.' },
    { id: 'micro-fi-rest', name: 'Myosin heads at rest (folded back)', kind: `in crowns ${nm(A.CROWN)} apart`, cls: 'organ', color: [0.55, 0.3, 0.14], geometry: g.heads_rest, label: lab.heads_rest,
      clue: 'The same motors when the muscle is relaxed: paired, bent back and resting against the shaft they grow from, in rings spaced evenly along it.',
      description: 'In relaxed muscle the two heads of each myosin fold back against the shaft, switched off and using almost no ATP. They stand in rings (crowns) of three pairs, 14.3 nm apart along the filament. Activation and stretch free them to reach the thin filament. Shown: the real folded heads of the human cardiac thick filament.' },
    { id: 'micro-fi-lc', name: 'Myosin light chains', kind: 'two on the neck of each head', cls: 'organ', color: [0.2, 0.45, 0.5], geometry: g.light_chains, label: lab.light_chains,
      clue: 'Small proteins wrapped round the neck of each motor head, stiffening it into a lever. In smooth muscle, phosphorylating one of them is what switches contraction on.',
      description: 'Each myosin head carries two small light chains (an essential and a regulatory one) wrapped round its neck, which stiffen the neck so that it works as a lever arm. In smooth muscle, which has no troponin, contraction is switched on by calcium-calmodulin activating myosin light chain kinase, which phosphorylates the regulatory light chain.' },
    { id: 'micro-fi-tail', name: 'Myosin tails (shaft of the thick filament)', kind: `${nm(A.THICK[0])} across · ${A.COUNT[0]} molecules in this stretch`, cls: 'organ', color: [0.4, 0.2, 0.2], geometry: g.tails, label: lab.tails,
      clue: 'The long rod-like ends of the motor molecules, packed side by side by the hundred to make the backbone of the thicker filament.',
      description: `Each myosin molecule has two heavy chains whose long tails coil round each other; about three hundred molecules pack tail to tail to make one thick filament, with the heads pointing away from its middle at both ends (so the two halves of the sarcomere pull toward each other). The bare middle, with no heads, is where the M line holds the filaments in register. Shown: the real tails in a stretch of human cardiac thick filament. The packed tails make a shaft ${nm(A.THICK[0])} across; the lengths that stand out from it are the parts of the tails that lift off to carry the heads.` },
    { id: 'micro-fi-titin', name: 'Titin', kind: `${A.COUNT[1]} strands along the thick filament`, cls: 'organ', color: [0.25, 0.3, 0.6], geometry: g.titin, label: lab.titin,
      clue: 'The largest protein known: a single chain reaching from the Z disc to the M line. Here it runs along the thick filament; beyond its end it is a spring that pulls a stretched muscle back.',
      description: 'A giant protein, a single chain of about 34,000 amino acids running half the length of the sarcomere. The part shown lies along the thick filament and is thought to set its length; the part beyond, in the I band, is a spring that centres the thick filaments and gives resting muscle its elasticity. Shown: the real strands of titin on the human cardiac thick filament.' },
    { id: 'micro-fi-mybpc', name: 'Myosin-binding protein C', kind: 'a brake on the heads', cls: 'organ', color: [0.3, 0.5, 0.25], geometry: g.mybpc, label: lab.mybpc,
      clue: 'A brake bound at intervals along part of the thick filament that reaches across to the thin one and restrains the motors. Mutations in the heart\'s version are a common cause of inherited thickening of the heart muscle.',
      description: 'Bound to the thick filament in one zone of each half, it also touches the thin filament and helps hold the heads in their resting state; phosphorylating it (under adrenaline) releases the brake. Mutations in cardiac myosin-binding protein C and in beta-myosin are the commonest causes of hypertrophic cardiomyopathy.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction. Above, ${Math.round(55.5)} nm of thick filament; below, ${Math.round(47.1)} nm of thin filament, their axes ${A.APART} nm apart as in the muscle.`,
    'Real, not drawn: every surface is made from atoms of structures solved by cryo-electron microscopy: the human cardiac thick filament (Protein Data Bank entry 8G4L), a cardiac thin filament with human tropomyosin and troponin on rabbit actin (6KN8), and pig heart myosin heads on pig heart actin (7JH7).',
    'What is a choice: the two filaments come from separate structures and are laid side by side at their spacing in muscle; which way each is turned about its axis, and which way it points, is not from data. The bound heads sit on actin exactly as in their own structure, but they are not joined to the thick filament shown.',
    'The cycle: calcium binds troponin C, tropomyosin moves aside, heads bind actin and pull, ATP releases them. No calcium: the sites are covered and the muscle relaxes.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'filaments', title: 'Muscle filaments: actin, myosin, troponin', view: [0.15, 0.1, 1], study: ['muscular'], build: filaments,
  names: ["Actin (thin filament)", "Tropomyosin", "Troponin C", "Troponin I", "Troponin T", "Myosin heads on actin (cross-bridges)", "Myosin heads at rest (folded back)", "Myosin light chains", "Myosin tails (shaft of the thick filament)", "Titin", "Myosin-binding protein C"],
  of: () => false,
  blurb: 'The machinery of contraction from its real atomic structures: a stretch of thick filament with its heads folded at rest, a stretch of thin filament with tropomyosin and the three troponins, and myosin heads gripping actin.',
};
