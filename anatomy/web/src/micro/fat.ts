import * as THREE from 'three';
import { blob, merge, V, skeleton, arrow, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Burning fat: a triglyceride taken apart, and one fatty acid cut into two-carbon pieces (beta-oxidation), drawn as
 * carbon skeletons. In nanometres, then enlarged by one factor. The molecules are to scale; where they are set, and
 * the arrows, are a diagram.
 */
const B = {
  /** metres of the scene per nanometre: 60 million times life size */
  U: 0.06,
  /** a carbon-carbon single bond. measured: 154 pm (0.154 nm); ethane 153.5 pm (Wikipedia, Bond length; Wikipedia, Carbon–carbon bond; https://en.wikipedia.org/wiki/Bond_length) */
  BOND: 0.154,
  /** the angle between bonds at a carbon with four single bonds. measured: arccos(-1/3) = 109.4712...° ≈ 109.5° (Wikipedia, Tetrahedral molecular geometry; https://en.wikipedia.org/wiki/Tetrahedral_molecular_geometry) */
  ANGLE: 109.5,
  /** carbons in the fatty acid drawn (palmitate). measured: 16 (C16:0); most common saturated fatty acid in animals; 21-30% of human depot fat (Wikipedia, Palmitic acid; https://en.wikipedia.org/wiki/Palmitic_acid) */
  CARBONS: 16,
  /** the ball each carbon atom is drawn as (smaller than the atom, so that the bonds can be seen) */
  ATOM_DRAWN: 0.06,
  /** the lump coenzyme A, and carnitine, are drawn as: markers, not their shapes */
  COA_DRAWN: 0.17,
};

function fat() {
  const { U } = B, o = { bond: B.BOND, angle: B.ANGLE, r: B.ATOM_DRAWN }, N = B.CARBONS, rounds = N / 2 - 1;
  const chain = (n: number, x: number, y: number, rot = 0) => { const k = skeleton('C'.repeat(n), x, y, { ...o, start: true, rot }); return merge([...k.C, ...k.bonds]); };
  const lump = (x: number, y: number, r = B.COA_DRAWN) => blob(r, r, r, x, y, 0, 14);
  // a triglyceride: glycerol with a fatty acid on each of its three carbons
  const tx = -1.15, ty = 5.0, tri: THREE.BufferGeometry[] = [chain(3, tx, ty + B.BOND * 0.82, -Math.PI / 2 + 0.62)];
  [0.2, 0, -0.2].forEach((rot, i) => tri.push(chain(N, tx + 0.24, ty + (1 - i) * 0.19, rot)));
  // taken apart by lipase
  const gy = 3.75, glycerol = chain(3, -1.5, gy), acid = chain(N, -0.75, gy);
  // into the mitochondrion on carnitine
  const cy = 3.0, shuttle = merge([lump(-1.25, cy), chain(N, -1.0, cy), arrow([V(1.2, gy - 0.2), V(1.3, cy + 0.1), V(1.1, cy)]), arrow([V(-1.6, cy - 0.15), V(-1.7, cy - 0.5), V(-1.6, cy - 0.72)])]);
  // beta-oxidation: two carbons come off in each round
  const acyl: THREE.BufferGeometry[] = [], acetyl: THREE.BufferGeometry[] = [], car: THREE.BufferGeometry[] = [], track: THREE.BufferGeometry[] = [], y0 = 2.15, step = 0.31, ax = 1.55;
  for (let k = 0; k < rounds; k++) {
    const n = N - 2 * k, y = y0 - k * step, end = -1.0 + (n - 1) * B.BOND * Math.sin((B.ANGLE / 2) * Math.PI / 180);
    acyl.push(lump(-1.25, y, B.COA_DRAWN * 0.8), chain(n, -1.0, y));
    acetyl.push(lump(ax - 0.2, y - step / 2, B.COA_DRAWN * 0.6), chain(2, ax, y - step / 2));
    car.push(blob(0.07, 0.07, 0.07, ax + 0.55, y - step / 2, 0, 10), blob(0.07, 0.07, 0.07, ax + 0.85, y - step / 2, 0, 10), blob(0.07, 0.07, 0.07, ax + 0.97, y - step / 2, 0, 10));
    if (k < rounds - 1) track.push(arrow([V(Math.max(end, 0.1) + 0.12, y - step / 2), V(ax - 0.5, y - step / 2)], 0.012, 0.1));
  }
  const lastY = y0 - (rounds - 1) * step;
  acetyl.push(lump(-1.2, lastY - step, B.COA_DRAWN * 0.6), chain(2, -1.0, lastY - step));
  track.push(arrow([V(-1.75, y0), V(-1.75, lastY - step + 0.05)], 0.016, 0.14), arrow([V(-0.5, lastY - step / 2), V(ax - 0.5, lastY - step / 2)], 0.012, 0.1));
  // ketone bodies, made in the liver from acetyl-CoA when it piles up
  const ky = lastY - step - 0.85, ket = merge([chain(4, -1.3, ky), chain(4, -0.4, ky), chain(3, 0.5, ky), arrow([V(ax - 0.1, lastY - step / 2 - 0.2), V(1.3, ky + 0.5), V(0.9, ky + 0.12)])]);

  const lift = 1.2, mid = (ty + 0.5 + ky) / 2, fin = (g: THREE.BufferGeometry) => g.translate(-0.3, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, dz = B.ATOM_DRAWN) => new THREE.Vector3((x - 0.3) * U, (y - mid) * U + lift, dz * U);
  const parts: MicroPart[] = [
    { id: 'micro-fa-tri', name: 'Triglyceride', kind: `three chains of ${N} carbons on glycerol`, cls: 'organ', color: [0.6, 0.5, 0.15], geometry: fin(merge(tri)), label: at(tx + 1.2, ty + 0.4),
      clue: 'The storage form: three long chains hung on a three-carbon backbone, packed without water in fat cells. Gram for gram it holds more than twice the energy of sugar.',
      description: 'The storage form of fat: three fatty acids joined to glycerol by ester bonds, kept as droplets in fat cells. It is reduced and holds no water, so it stores about 9 kcal a gram against 4 for carbohydrate. During fasting or exercise, hormone-sensitive lipase (switched on by glucagon and adrenaline, off by insulin) releases the fatty acids, which travel in the blood bound to albumin.' },
    { id: 'micro-fa-glycerol', name: 'Glycerol', kind: 'three carbons', cls: 'organ', color: [0.3, 0.5, 0.55], geometry: fin(glycerol), label: at(-1.37, gy + 0.05),
      clue: 'The three-carbon backbone left when the chains are removed. It goes to the liver, and is the only part of a fat that can be made into glucose.',
      description: 'The three-carbon backbone. It goes to the liver, is phosphorylated and enters glycolysis or gluconeogenesis as a three-carbon sugar phosphate: the only part of a fat that can become glucose.' },
    { id: 'micro-fa-acid', name: 'Fatty acid (palmitate)', kind: `${N} carbons`, cls: 'organ', color: [0.55, 0.38, 0.2], geometry: fin(acid), label: at(0.2, gy + 0.05),
      clue: 'One freed chain: a long run of carbons with an acid group at one end. Before it can be burned it is joined to coenzyme A, at the cost of two ATP.',
      description: `A long hydrocarbon chain with a carboxyl group at one end: here palmitate, ${N} carbons, saturated (no double bonds). In the cytosol it is activated by being joined to coenzyme A, which costs the equivalent of two ATP (ATP is split to AMP). Most cells burn fatty acids; the brain cannot (they do not cross the blood-brain barrier), and red blood cells cannot (no mitochondria).` },
    { id: 'micro-fa-carnitine', name: 'Carnitine shuttle', kind: 'across the inner mitochondrial membrane', cls: 'organ', color: [0.3, 0.55, 0.35], geometry: fin(shuttle), label: at(-1.25, cy + B.COA_DRAWN * 0.6, B.COA_DRAWN * 0.75),
      clue: 'The gate into the organelle where fat is burned: a long chain cannot cross on coenzyme A, so it is handed to a small carrier for the crossing. This is the step that sets the rate, and it is blocked while fat is being made.',
      description: 'Long fatty acyl-CoA cannot cross the inner mitochondrial membrane. Carnitine acyltransferase I (CPT I) moves the chain on to carnitine, it crosses, and it is handed back to coenzyme A inside. CPT I is the rate-limiting step of fat burning and is inhibited by malonyl-CoA, the first intermediate of fatty acid synthesis, so the cell does not make and burn fat at once. Carnitine is drawn as a plain lump.' },
    { id: 'micro-fa-acyl', name: 'Fatty acyl-CoA', kind: `${N} carbons, then two fewer each round`, cls: 'organ', color: [0.5, 0.3, 0.5], geometry: fin(merge(acyl)), label: at(-0.4, y0 + 0.05),
      clue: 'The chain on its carrier, drawn again after each round, each time two carbons shorter.',
      description: `The chain joined to coenzyme A, shown after each round of beta-oxidation: ${Array.from({ length: rounds }, (_, k) => N - 2 * k).join(', ')} carbons. ${N} carbons take ${rounds} rounds, the last of which splits four carbons into two acetyl-CoA. Chains with an odd number of carbons leave a three-carbon piece (propionyl-CoA) that can be made into glucose.` },
    { id: 'micro-fa-acetyl', name: 'Acetyl-CoA', kind: `${N / 2} from one chain`, cls: 'organ', color: [0.55, 0.2, 0.2], geometry: fin(merge(acetyl)), label: at(ax + 0.06, y0 - step / 2 + 0.05),
      clue: 'The two-carbon piece cut off in every round, on its carrier: eight from this chain, each ready for the citric acid cycle.',
      description: `Two carbons on coenzyme A: ${N / 2} from one palmitate. Each enters the citric acid cycle and yields about 10 ATP. Because the step from pyruvate to acetyl-CoA cannot be reversed, these carbons cannot be made into glucose. When fat is being made, acetyl-CoA is the starting material (in the cytosol, using NADPH).` },
    { id: 'micro-fa-nadh', name: 'NADH and FADH2', kind: 'one of each in every round · single and double tokens', cls: 'organ', color: [0.2, 0.3, 0.62], geometry: fin(merge(car)), label: at(ax + 0.55, y0 - step / 2, 0.07),
      clue: 'The carriers loaded in each round, one of each kind, which take the electrons to the chain in the inner membrane.',
      description: `Each round makes one FADH2 and one NADH: ${rounds} of each from palmitate. With the ${N / 2} acetyl-CoA (about 10 ATP each), that is about ${(N / 2) * 10} + ${rounds * 2.5} + ${rounds * 1.5} = ${(N / 2) * 10 + rounds * 4} ATP, less 2 for activation: about ${(N / 2) * 10 + rounds * 4 - 2} ATP from one palmitate, against about 30 from one glucose.` },
    { id: 'micro-fa-beta', name: 'Beta-oxidation', kind: 'four steps a round, in the mitochondrial matrix', cls: 'organ', color: [0.45, 0.45, 0.5], geometry: fin(merge(track)), label: at(-1.75, y0 - 0.6, 0.016),
      clue: 'The repeated cycle of four reactions in the matrix that shortens the chain by two carbons each time, cutting between the second and third carbon.',
      description: 'A repeating set of four reactions in the mitochondrial matrix: oxidation (making FADH2), addition of water, a second oxidation (making NADH), and cleavage by coenzyme A (thiolysis), which removes two carbons as acetyl-CoA. The beta carbon is the one oxidized, hence the name; the cut is between the alpha and beta carbons. It needs oxygen, since the carriers must be re-oxidized by the electron transport chain. Glucagon and adrenaline favour it; insulin favours making fat instead.' },
    { id: 'micro-fa-ketone', name: 'Ketone bodies', kind: 'four, four and three carbons', cls: 'organ', color: [0.25, 0.45, 0.6], geometry: fin(ket), label: at(-0.2, ky + 0.05),
      clue: 'Small water-soluble fuels the liver makes from two-carbon pieces when they pile up, in fasting or untreated diabetes. The brain learns to burn them; one of them can be smelled on the breath.',
      description: 'Acetoacetate, beta-hydroxybutyrate and acetone. In prolonged fasting, or in untreated type 1 diabetes, the liver burns so much fat, and uses so much oxaloacetate for making glucose, that acetyl-CoA cannot all enter the citric acid cycle; the liver turns it into ketone bodies. They are water-soluble fuels for the heart, muscle and, after some days of fasting, the brain, which spares muscle protein. The liver cannot use them itself. Acetone is breathed out. In excess they acidify the blood: ketoacidosis.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size for each molecule: a carbon-carbon bond is ${B.BOND} nm, so a chain of ${N} carbons is about ${((N - 1) * B.BOND * Math.sin((B.ANGLE / 2) * Math.PI / 180)).toFixed(1)} nm long. Where the molecules are set, and the arrows, are a diagram, read from the top down.`,
    'Simplified: only the carbon atoms are drawn, not the oxygens and hydrogens; coenzyme A, carnitine and the electron carriers are plain tokens.',
    'Fat is burned only with oxygen and only in mitochondria; its carbons cannot be made into glucose (except glycerol, and the last three carbons of an odd-numbered chain). Making fat is not this run backwards: it happens in the cytosol, from acetyl-CoA, two carbons at a time, using NADPH.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'fat', title: 'Burning fat: beta-oxidation', view: [0, 0.05, 1], build: fat,
  names: ["Triglyceride", "Glycerol", "Fatty acid (palmitate)", "Carnitine shuttle", "Fatty acyl-CoA", "Acetyl-CoA", "NADH and FADH2", "Beta-oxidation", "Ketone bodies"],
  of: () => false,
  blurb: 'A triglyceride taken apart, and one sixteen-carbon chain cut into eight two-carbon pieces, to scale: where the energy of fat comes from, and where ketone bodies come from.',
};
