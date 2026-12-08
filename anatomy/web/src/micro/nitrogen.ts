import * as THREE from 'three';
import { blob, merge, V, skeleton, arrow, type MicroPart, type MicroScene } from './kit.ts';

/**
 * What becomes of an amino acid's nitrogen: transamination, deamination and the urea cycle, drawn as skeletons of
 * carbon and nitrogen. In nanometres, then enlarged by one factor. The molecules are to scale; where they are set,
 * and the arrows, are a diagram.
 */
const A = {
  /** metres of the scene per nanometre: 60 million times life size */
  U: 0.06,
  /** a carbon-carbon single bond; carbon-nitrogen bonds are drawn at the same length. measured: 154 pm (0.154 nm); ethane 153.5 pm (Wikipedia, Bond length; Wikipedia, Carbon–carbon bond; https://en.wikipedia.org/wiki/Bond_length) */
  BOND: 0.154,
  /** the angle between bonds at a carbon with four single bonds. measured: arccos(-1/3) = 109.4712...° ≈ 109.5° (Wikipedia, Tetrahedral molecular geometry; https://en.wikipedia.org/wiki/Tetrahedral_molecular_geometry) */
  ANGLE: 109.5,
  /** the ball each atom is drawn as (smaller than the atom, so that the bonds can be seen) */
  ATOM_DRAWN: 0.06,
  /** the lump a side chain (R), and a phosphate group, are drawn as */
  GROUP_DRAWN: 0.12,
  /** the radius of the ring the cycle is laid out on: a diagram, not a distance in the cell */
  RING_DRAWN: 1.3,
};

function nitrogen() {
  const { U } = A, o = { bond: A.BOND, angle: A.ANGLE, r: A.ATOM_DRAWN }, nit: THREE.BufferGeometry[] = [];
  /** a molecule: its carbons and bonds are returned; its nitrogens go to the part of all nitrogens */
  const mol = (seq: string, x: number, y: number, branch: [number, string, number, number][] = [], extra: THREE.BufferGeometry[] = []) => { const k = skeleton(seq, x, y, { ...o, branch }); nit.push(...k.N); return { g: merge([...k.C, ...k.O, ...k.bonds, ...extra]), at: k.at, ends: k.ends }; };
  const lump = (x: number, y: number) => blob(A.GROUP_DRAWN, A.GROUP_DRAWN, A.GROUP_DRAWN, x, y, 0, 12), up: [number, number] = [0, 1], dn: [number, number] = [0, -1];
  // transamination: the amino group goes to alpha-ketoglutarate, leaving the carbon skeleton
  const y1 = 4.3, y2 = 3.5, xl = -1.0, xr = 0.9;
  const amino = mol('CC', xl, y1, [[1, 'N', ...up]], [lump(xl + 0.32, y1)]), akg = mol('CCCCC', xr, y1);
  const keto = mol('CC', xl, y2, [], [lump(xl + 0.32, y2)]), glu = mol('CCCCC', xr, y2, [[1, 'N', ...up]]);
  const trans = merge([arrow([V(xl, y1 - 0.18), V(xl, y2 + 0.22)]), arrow([V(xr, y1 - 0.18), V(xr, y2 + 0.3)]), arrow([V(xl + 0.25, y1 - 0.25), V(-0.1, (y1 + y2) / 2), V(xr - 0.45, y2 + 0.25)], 0.012, 0.1), arrow([V(xr + 0.2, y2 - 0.2), V(xr + 0.25, 2.75)])]);
  // deamination: free ammonium
  const amm = V(xr + 0.25, 2.5, 0), ammonium = blob(0.09, 0.09, 0.09, amm.x, amm.y, 0, 12);
  // the urea cycle, clockwise from ornithine
  const C = V(0, -0.2, 0), R = A.RING_DRAWN, on = (deg: number, rad = R) => V(C.x + Math.cos(deg * Math.PI / 180) * rad, C.y + Math.sin(deg * Math.PI / 180) * rad, 0);
  const cpAt = V(0.25, 1.75, 0), cp = mol('NC', cpAt.x, cpAt.y, [], [lump(cpAt.x + 0.3, cpAt.y)]);
  const orn = mol('CCCCCN', on(150).x, on(150).y, [[1, 'N', ...up]]);
  const cit = mol('CCCCCNC', on(30).x, on(30).y, [[1, 'N', ...up], [6, 'N', 1, -1]]);
  const asp = mol('CCCC', 1.8, C.y - 0.25, [[1, 'N', ...up]]);
  const asu = mol('CCCCCNCNCCC', on(-52).x, on(-52).y, [[1, 'N', ...up], [6, 'N', ...up], [8, 'C', ...dn]]);
  const fum = mol('CCCC', 0.9, C.y - 2.25);
  const arg = mol('CCCCCNC', on(-135).x, on(-135).y, [[1, 'N', ...up], [6, 'N', 1, 1], [6, 'N', 1, -1]]);
  const ureaAt = V(-1.8, C.y - 0.3, 0), urea = mol('NCN', ureaAt.x, ureaAt.y, [[1, 'O', ...up]]);
  const arc = (a0: number, a1: number) => { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 8; k++) pts.push(on(a0 + ((a1 - a0) * k) / 8, R * 0.62)); return arrow(pts); };
  const cycle = merge([arc(140, 42), arc(18, -38), arc(-66, -122), arc(-148, -212),
    arrow([V(amm.x - 0.1, amm.y - 0.15), V(cpAt.x + 0.1, cpAt.y + 0.22)], 0.012, 0.1), arrow([V(cpAt.x - 0.1, cpAt.y - 0.2), V(0, C.y + R * 0.62 + 0.25)], 0.012, 0.1),
    arrow([V(1.5, C.y - 0.3), on(-10, R * 0.72)], 0.012, 0.1), arrow([on(-88, R * 0.75), V(0.6, C.y - 2.0)], 0.012, 0.1), arrow([on(185, R * 0.72), V(-1.5, C.y - 0.3)], 0.012, 0.1)]);

  const lift = 1.2, mid = (y1 + 0.3 + C.y - 2.4) / 2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = A.ATOM_DRAWN) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, dz * U);
  const col = (r: number, g: number, b: number) => [r, g, b] as [number, number, number];
  const parts: MicroPart[] = [
    { id: 'micro-ni-amino', name: 'Amino acid', kind: 'amino group, carboxyl group, side chain', cls: 'organ', color: col(0.55, 0.4, 0.2), geometry: fin(amino.g), label: at(amino.at[1]),
      clue: 'The starting fuel here: a central carbon carrying an acid group, a side chain, and the nitrogen that has to be removed before the rest can be burned.',
      description: 'A central (alpha) carbon carrying an amino group, a carboxyl group and a side chain, drawn as a lump. Twenty kinds make proteins; nine are essential (they must be eaten). The body has no store of amino acids: those not needed for protein are broken down, and the first step is to remove the nitrogen.' },
    { id: 'micro-ni-keto', name: 'Alpha-keto acid (carbon skeleton)', kind: 'what is left without the nitrogen', cls: 'organ', color: col(0.5, 0.3, 0.2), geometry: fin(keto.g), label: at(keto.at[1]),
      clue: 'What remains once the nitrogen has gone: the rest of the molecule, which is burned in the citric acid cycle, or made into glucose, or into ketone bodies.',
      description: 'The carbon skeleton left after the amino group is removed. Depending on the amino acid it becomes pyruvate or an intermediate of the citric acid cycle (glucogenic: it can be made into glucose) or acetyl-CoA (ketogenic). Leucine and lysine are purely ketogenic. In starvation, muscle protein supplies skeletons for making glucose.' },
    { id: 'micro-ni-akg', name: 'Alpha-ketoglutarate', kind: 'five carbons · takes the amino group', cls: 'organ', color: col(0.3, 0.5, 0.6), geometry: fin(akg.g), label: at(akg.at[2]),
      clue: 'The five-carbon acid from the citric acid cycle that accepts the amino group from almost any amino acid.',
      description: 'An intermediate of the citric acid cycle that accepts amino groups: the usual partner in transamination. The enzymes (aminotransferases, such as ALT and AST, which leak into the blood when the liver is damaged) need pyridoxal phosphate, made from vitamin B6.' },
    { id: 'micro-ni-glu', name: 'Glutamate', kind: 'five carbons and the amino group', cls: 'organ', color: col(0.3, 0.55, 0.35), geometry: fin(glu.g), label: at(glu.at[3]),
      clue: 'The amino acid that collects the nitrogen of all the others, then gives it up as ammonium in the liver.',
      description: 'Alpha-ketoglutarate with the amino group added. Glutamate collects nitrogen from the other amino acids, and in liver mitochondria glutamate dehydrogenase removes it as ammonium (oxidative deamination), giving back alpha-ketoglutarate. From other tissues nitrogen travels to the liver as glutamine, and from muscle as alanine.' },
    { id: 'micro-ni-trans', name: 'Transamination and deamination', kind: 'moving the amino group, then freeing it', cls: 'organ', color: col(0.45, 0.45, 0.5), geometry: fin(trans), label: at(V(-0.1, (y1 + y2) / 2, 0), 0.012),
      clue: 'Two steps: an amino group is swapped from one carbon skeleton to another, with no free ammonia, and then released from the collector as ammonium.',
      description: 'Transamination moves an amino group from an amino acid to a keto acid without ever freeing ammonia; it is reversible, and is also how the non-essential amino acids are made. Deamination then releases the nitrogen from glutamate as ammonium.' },
    { id: 'micro-ni-ammonium', name: 'Ammonium', kind: 'free nitrogen · toxic', cls: 'organ', color: col(0.6, 0.2, 0.2), geometry: fin(ammonium), label: at(amm, 0.09),
      clue: 'Free nitrogen, poisonous to the brain, which the liver must turn into something harmless at once. It rises in the blood when the liver fails.',
      description: 'Free ammonia (NH3; at body pH nearly all NH4+). It is toxic, above all to the brain, so the liver converts it to urea at once. When the liver fails, or an enzyme of the cycle is missing, ammonia rises in the blood and causes confusion and coma.' },
    { id: 'micro-ni-cp', name: 'Carbamoyl phosphate', kind: 'one carbon, one nitrogen, a phosphate', cls: 'organ', color: col(0.6, 0.45, 0.12), geometry: fin(cp.g), label: at(V(cpAt.x + 0.3, cpAt.y + 0.08, 0), A.GROUP_DRAWN),
      clue: 'Ammonium joined to carbon dioxide at the cost of two ATP, in the mitochondrion: the committed, rate-limiting step that brings the first nitrogen into the cycle.',
      description: 'Made in liver mitochondria from ammonium and CO2 (as bicarbonate), using two ATP, by carbamoyl phosphate synthetase I: the rate-limiting step of the urea cycle, switched on by N-acetylglutamate. It brings in the first of urea\'s two nitrogens, and its carbon. The phosphate is drawn as a lump.' },
    { id: 'micro-ni-orn', name: 'Ornithine', kind: 'five carbons, two nitrogens', cls: 'organ', color: col(0.5, 0.3, 0.5), geometry: fin(orn.g), label: at(orn.at[2]),
      clue: 'The carrier of the cycle: an amino acid not used in proteins, which takes on the incoming carbon and nitrogen and is made again at the end of every turn.',
      description: 'An amino acid that is not used in proteins. It is the carrier of the cycle, as oxaloacetate is for the citric acid cycle: it accepts the carbamoyl group and is regenerated when urea is split off.' },
    { id: 'micro-ni-cit', name: 'Citrulline', kind: 'six carbons, three nitrogens', cls: 'organ', color: col(0.25, 0.45, 0.6), geometry: fin(cit.g), label: at(cit.at[3]),
      clue: 'The carrier with one carbon and one nitrogen added, made in the mitochondrion and then sent out to the cytosol for the rest of the cycle.',
      description: 'Ornithine plus the carbamoyl group, made in the mitochondrial matrix by ornithine transcarbamylase (the commonest inherited defect of the cycle, X-linked). Citrulline leaves for the cytosol, where the rest of the cycle runs.' },
    { id: 'micro-ni-asp', name: 'Aspartate', kind: 'four carbons · brings the second nitrogen', cls: 'organ', color: col(0.55, 0.3, 0.3), geometry: fin(asp.g), label: at(asp.at[2]),
      clue: 'A four-carbon amino acid that comes in from the side, hands over its nitrogen, and leaves as a different four-carbon acid.',
      description: 'Brings urea\'s second nitrogen. It joins citrulline in a step that uses ATP (split to AMP: two more high-energy bonds), and its four carbons then leave as fumarate. Aspartate is itself made from oxaloacetate by transamination.' },
    { id: 'micro-ni-asu', name: 'Argininosuccinate', kind: 'ten carbons, four nitrogens', cls: 'organ', color: col(0.3, 0.5, 0.45), geometry: fin(asu.g), label: at(asu.at[4]),
      clue: 'The largest molecule of the cycle: the carrier and the incoming four-carbon amino acid joined, just before the four carbons are cut away again.',
      description: 'Citrulline joined to aspartate. It is then split: the four carbons that came with aspartate leave as fumarate, and the nitrogen stays behind on arginine.' },
    { id: 'micro-ni-fum', name: 'Fumarate', kind: 'four carbons · back to the citric acid cycle', cls: 'organ', color: col(0.5, 0.4, 0.55), geometry: fin(fum.g), label: at(fum.at[1]),
      clue: 'The four carbons that came in with the second nitrogen, leaving without it. They return to the citric acid cycle, which links the two cycles.',
      description: 'The carbon skeleton of aspartate, released when argininosuccinate is split. It is an intermediate of the citric acid cycle, and by way of malate and oxaloacetate it can become aspartate again: the link between the two cycles.' },
    { id: 'micro-ni-arg', name: 'Arginine', kind: 'six carbons, four nitrogens', cls: 'organ', color: col(0.55, 0.42, 0.2), geometry: fin(arg.g), label: at(arg.at[2]),
      clue: 'The amino acid from whose end urea is cut. It carries both waste nitrogens on a single carbon.',
      description: 'An ordinary amino acid of proteins, and the last intermediate: arginase cuts urea from its end and leaves ornithine. Arginine is also the source of nitric oxide.' },
    { id: 'micro-ni-urea', name: 'Urea', kind: 'one carbon, two nitrogens, one oxygen', cls: 'organ', color: col(0.4, 0.4, 0.45), geometry: fin(urea.g), label: at(urea.ends[0]),
      clue: 'The end product: small, uncharged and harmless, carrying two nitrogens on one carbon. It goes from the liver to the kidneys and makes up most of the nitrogen of urine.',
      description: 'The harmless, water-soluble form in which nitrogen leaves the body: one carbon, one oxygen and two nitrogens, one from ammonium and one from aspartate. It is made only in the liver, carried in the blood (the blood urea nitrogen measured in tests) and excreted by the kidneys; it also helps the kidney concentrate urine. Making one urea costs four high-energy phosphate bonds.' },
    { id: 'micro-ni-n', name: 'Nitrogen atoms', kind: 'follow them to urea', cls: 'organ', color: col(0.2, 0.3, 0.65), geometry: fin(merge(nit)), label: at(orn.ends[0]),
      clue: 'The element that makes amino acids different from sugar and fat as a fuel: it cannot be burned or stored, so every one of these must be passed along until it leaves in urine.',
      description: 'Every nitrogen bound in a molecule, in one colour (free ammonium has its own), so that they can be followed: from the amino acid to glutamate, to ammonium or aspartate, into the cycle and out as urea. Sugars and fats contain no nitrogen; proteins are about a sixth nitrogen by weight. Nitrogen balance compares what is eaten with what is lost: positive in growth and pregnancy, negative in starvation and illness.' },
    { id: 'micro-ni-cycle', name: 'Urea cycle', kind: 'in the liver · mitochondrion, then cytosol', cls: 'organ', color: col(0.5, 0.45, 0.4), geometry: fin(cycle), label: at(on(100, R * 0.62), 0.016),
      clue: 'The ring of reactions, in the liver only, that takes in two nitrogens and one carbon and returns to its starting carrier, having released them as one harmless molecule.',
      description: 'A cycle in the liver, begun in the mitochondria (carbamoyl phosphate, citrulline) and finished in the cytosol. In one turn: ammonium + CO2 + aspartate + 3 ATP → urea + fumarate. It was the first metabolic cycle discovered (Krebs and Henseleit, 1932). A high-protein diet or starvation raises the amounts of its enzymes.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size for each molecule. Where the molecules are set, and the arrows, are a diagram: transamination at the top, then free ammonium, then the cycle, which runs clockwise.`,
    'Simplified: only carbon and nitrogen atoms (and the oxygen of urea) are drawn; all bonds are drawn at the carbon-carbon length; side chains and phosphate are lumps.',
    'Count the nitrogens: ornithine 2, citrulline 3, argininosuccinate 4, arginine 4, then urea takes 2 and ornithine is left with 2.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'nitrogen', title: 'Amino acids and the urea cycle', view: [0, 0.05, 1], build: nitrogen,
  names: ["Amino acid", "Alpha-keto acid (carbon skeleton)", "Alpha-ketoglutarate", "Glutamate", "Transamination and deamination", "Ammonium", "Carbamoyl phosphate", "Ornithine", "Citrulline", "Aspartate", "Argininosuccinate", "Fumarate", "Arginine", "Urea", "Nitrogen atoms", "Urea cycle"],
  of: () => false,
  blurb: 'Where the nitrogen of an amino acid goes: passed to glutamate, freed as ammonium, and built into urea in the liver, with the nitrogen atoms drawn in one colour so that they can be followed.',
};
