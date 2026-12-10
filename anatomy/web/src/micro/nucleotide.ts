import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { type MicroPart, type MicroScene } from './kit.ts';

/**
 * Nucleotides: the five bases, the two base pairs, and ATP above dATP, with the real shapes of the molecules. The two
 * base pairs are taken, each as one rigid piece, from a crystal structure of B-DNA in the Protein Data Bank (entry
 * 1FQ2, CC0); uracil, ATP and dATP are placed from the experimental coordinates of the wwPDB Chemical Component
 * Dictionary (CC0). pipeline/molecules/nucleotide.py does both, says which atoms were taken and why that entry, and
 * only turns each piece as a rigid body; what it measured is in pipeline/molecules/small-nucleotide.json. In
 * nanometres, then enlarged by one factor. Where the five molecules stand, and the dashes of the hydrogen bonds, are a
 * drawing. It took the place of an earlier drawn scene and keeps that scene's parts, their ids and their text.
 *
 * This is not a pathway, so the parts are not made by `pathway()` of kit.ts (which makes one part for each molecule and
 * one for each element): here a part is a base, a sugar, the phosphate groups or one hydroxyl group, wherever it occurs.
 * The scene's file holds one mesh for each such group of each molecule (`<molecule>__<group>`), and the parts are put
 * together from them below in the way `pathway()` does it.
 */
const D = {
  /** metres of the scene per nanometre: 80 million times life size */
  U: 0.08,
  /** the two hydrogen bonds of the adenine-thymine pair, each from the heavy atom that gives the hydrogen to the one that accepts it: N6 of adenine to O4 of thymine, then N3 of thymine to N1 of adenine. measured: 0.314 and 0.282 nm (thymine 8 of strand A with adenine 5 of strand B of the B-DNA dodecamer of PDB entry 1FQ2, X-ray, 1.2 Å; our measurement of the entry's coordinates; https://www.rcsb.org/structure/1FQ2) */
  HBOND_AT: [0.314, 0.282] as [number, number],
  /** the three hydrogen bonds of the guanine-cytosine pair, measured the same way: N4 of cytosine to O6 of guanine, N1 of guanine to N3 of cytosine, N2 of guanine to O2 of cytosine. measured: 0.295, 0.296 and 0.300 nm (cytosine 9 of strand A with guanine 4 of strand B of PDB entry 1FQ2, X-ray, 1.2 Å; our measurement of the entry's coordinates; https://www.rcsb.org/structure/1FQ2) */
  HBOND_GC: [0.295, 0.296, 0.3] as [number, number, number],
  /** across a base pair, from carbon 1′ of one sugar to carbon 1′ of the other: the A-T pair, then the G-C pair. measured: 1.063 and 1.083 nm (the same two pairs of PDB entry 1FQ2; our measurement of the entry's coordinates; https://www.rcsb.org/structure/1FQ2) */
  C1_C1: [1.063, 1.083] as [number, number],
  /** the angle between the planes of the two bases of a pair (a real pair is not flat: its bases are twisted like a propeller and folded a little like a book, and this angle is both together): the A-T pair, then the G-C pair. measured: 13.5 and 14.2 degrees (the same two pairs of PDB entry 1FQ2; our measurement of the entry's coordinates; https://www.rcsb.org/structure/1FQ2) */
  PROPELLER: [13.5, 14.2] as [number, number],
  /** a bond in the ring of a base. measured: mean 0.138 nm over the 32 ring bonds of the four bases of the two pairs (PDB entry 1FQ2; our measurement of the entry's coordinates, in which bond lengths were held near standard values during refinement; https://www.rcsb.org/structure/1FQ2) */
  RING: 0.138,
  /** a bond in the sugar ring. measured: mean 0.149 nm over the 20 ring bonds of the four deoxyriboses of the two pairs, three C-C and two C-O in each (PDB entry 1FQ2; our measurement of the entry's coordinates, in which bond lengths were held near standard values during refinement; https://www.rcsb.org/structure/1FQ2) */
  SUGAR: 0.149,
  /** ATP, along its longest direction and across, in the shape it has here. measured: 1.30 by 0.73 nm between atom centres (ATP as found bound to a protein in PDB entry 1B0U; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) */
  ATP: [1.3, 0.73] as [number, number],
};

/** where each of the five molecules stands (nanometres; for a pair, the middle of the line between its two sugars): a diagram */
const AT: Record<string, [number, number]> = { at: [0, 2.5], gc: [0, 1.35], ura: [-0.36, 0.4], atp: [0, -0.6], datp: [0, -1.75] };

/** A part: the meshes of the scene's file it is put together from, and its text. Its label points at the first of them: at the point of it nearest the viewer, or furthest in the direction `toward`. */
interface Part { id: string; name: string; kind: string; color: [number, number, number]; meshes: string[]; toward?: [number, number, number]; clue: string; description: string }
const hb = [...D.HBOND_AT, ...D.HBOND_GC];
const PARTS: Part[] = [
  { id: 'a', name: 'Adenine', kind: 'purine · pairs with thymine or uracil', color: [0.3, 0.5, 0.3], meshes: ['at__a', 'atp__a', 'datp__a'], toward: [1, 0, 0.5],
    clue: 'A two-ringed base with a single amino group and no oxygen. It makes two hydrogen bonds with its partner, and is also the base of the cell\'s energy currency.',
    description: 'A purine: two fused rings (six atoms and five), with an amino group. It pairs with thymine in DNA, and with uracil in RNA, by two hydrogen bonds. It is also the base of ATP, NAD+, FAD and coenzyme A, and of the signal cyclic AMP. Shown three times here: in the pair above, and in ATP and dATP below.' },
  { id: 't', name: 'Thymine', kind: 'pyrimidine · in DNA only', color: [0.6, 0.45, 0.15], meshes: ['at__t'], toward: [-1, 0.4, 0.5],
    clue: 'A one-ringed base with two oxygens and a methyl group. It is found in DNA but not in RNA.',
    description: 'A pyrimidine: one ring, with two carbonyl oxygens and a methyl group. It pairs with adenine by two hydrogen bonds and is found only in DNA. Ultraviolet light can join two neighbouring thymines (a thymine dimer), a kind of DNA damage that excision repair removes.' },
  { id: 'g', name: 'Guanine', kind: 'purine · pairs with cytosine', color: [0.5, 0.3, 0.5], meshes: ['gc__g'], toward: [1, 0, 0.5],
    clue: 'A two-ringed base with one oxygen and one amino group on its ring. It makes three hydrogen bonds with its partner, so DNA rich in this pair is harder to pull apart.',
    description: 'A purine with a carbonyl oxygen and an amino group. It pairs with cytosine by three hydrogen bonds, so DNA rich in G-C pairs melts at a higher temperature. It is the base of GTP, which drives protein synthesis and G proteins. Purines are broken down to uric acid, which causes gout when it crystallizes.' },
  { id: 'c', name: 'Cytosine', kind: 'pyrimidine · pairs with guanine', color: [0.25, 0.45, 0.6], meshes: ['gc__c'], toward: [-1, 0.4, 0.5],
    clue: 'A one-ringed base with one oxygen and one amino group. If it loses that amino group it turns into the base that belongs only in RNA.',
    description: 'A pyrimidine with one carbonyl oxygen and one amino group. It pairs with guanine by three hydrogen bonds. Losing the amino group (deamination) turns it into uracil, which DNA repair recognizes as an error; methylating it (at CpG sites) silences genes.' },
  { id: 'u', name: 'Uracil', kind: 'pyrimidine · in RNA only', color: [0.55, 0.3, 0.25], meshes: ['ura__u'], toward: [-1, 0.4, 0.5],
    clue: 'A one-ringed base with two oxygens and nothing else: its DNA counterpart with the methyl group missing. It is used in RNA.',
    description: 'Thymine without the methyl group. RNA uses uracil where DNA uses thymine, and it pairs with adenine in the same way. Having thymine in DNA lets the cell tell a proper base from a cytosine that has lost its amino group. The one shown is the free base, as it lies in the pocket of uracil-DNA glycosylase, the repair enzyme that cuts uracil out of DNA; it is turned the same way round as the thymine above it.' },
  { id: 'n', name: 'Nitrogen atoms', kind: 'in the rings and the amino groups', color: [0.2, 0.3, 0.65], meshes: ['gc__n', 'at__n', 'ura__n', 'atp__n', 'datp__n'],
    clue: 'The element that makes these rings bases: four in each double ring, two in each single ring, with more hanging outside as amino groups. They give and accept the hydrogen bonds.',
    description: 'The bases are rings of carbon and nitrogen: four nitrogens in a purine\'s rings, two in a pyrimidine\'s. Every hydrogen bond between paired bases is given by a nitrogen (a ring N-H or an amino group) and accepted by a ring nitrogen or a carbonyl oxygen. The nitrogens come from amino acids (glutamine, aspartate, glycine) when the bases are made.' },
  { id: 'o', name: 'Oxygen atoms', kind: 'carbonyl groups of the bases; the sugar ring and the oxygen on carbon 3′', color: [0.6, 0.2, 0.2], meshes: ['gc__o', 'at__o', 'ura__o', 'atp__o', 'datp__o'],
    clue: 'On the bases these stand outside the ring, double-bonded to it, and accept hydrogen bonds; one more closes the sugar ring.',
    description: 'On the bases, carbonyl oxygens accept hydrogen bonds from the partner base. In the sugar, one oxygen closes the ring, and the oxygen on the 3′ carbon is where the next nucleotide is joined: a chain grows only at its 3′ end, so DNA and RNA are made 5′ to 3′. In ATP and dATP that oxygen is a free hydroxyl. In the four nucleotides of the base pairs it is not: in the helix it is bonded to the phosphate of the next nucleotide of its strand, and that bond is not drawn. The oxygens of the phosphate groups, and the one of the 2′ hydroxyl group, are shown with those parts.' },
  { id: 'h', name: 'Hydrogen bonds', kind: `${Math.min(...hb).toFixed(2)} to ${Math.max(...hb).toFixed(2)} nm · two for A-T, three for G-C`, color: [0.6, 0.55, 0.15], meshes: ['gc__h', 'at__h'],
    clue: 'Weak links between a base and its partner on the other strand: two in one kind of pair, three in the other. Heat breaks them and the strands part.',
    description: `Each base pairs with one partner: a purine with a pyrimidine, so every pair is the same width. A-T pairs have two hydrogen bonds and G-C pairs three (and because A always pairs with T and G with C, double-stranded DNA holds as much A as T and as much G as C: Chargaff's rules). They are weak, so the strands can be separated by helicase, or by heat, and rejoin on cooling. Much of the helix's stability comes from the stacking of the flat bases on one another. Each is drawn as a row of dashes between the two atoms that share the hydrogen (the hydrogen itself is not shown), at the distances measured in a crystal of DNA; the two pairs here are ${D.C1_C1[0].toFixed(2)} and ${D.C1_C1[1].toFixed(2)} nm wide, from the first carbon of one sugar to that of the other.` },
  { id: 'sugar', name: 'Ribose', kind: 'five-carbon sugar · a ring of four carbons and an oxygen', color: [0.45, 0.45, 0.5], meshes: ['atp__sugar'], toward: [-1, 0.6, 0.5],
    clue: 'The five-carbon sugar in the middle of every nucleotide of RNA, and of ATP: the base hangs on its first carbon and the phosphates on its fifth. Its second and third carbons each carry a hydroxyl group.',
    description: 'A five-carbon sugar in a ring of four carbons and one oxygen. The base is joined to carbon 1′ (a glycosidic bond), the phosphates to carbon 5′. Base plus sugar is a nucleoside; with phosphate, a nucleotide. In a chain, the phosphate links the 3′ carbon of one sugar to the 5′ carbon of the next (a phosphodiester bond). Ribose is made by the pentose phosphate pathway. The one shown is the ribose of ATP; the sugar of the dATP below it, and of the four nucleotides of the base pairs, is deoxyribose.' },
  { id: 'deoxy', name: 'Deoxyribose', kind: 'the sugar of DNA · no oxygen on carbon 2′', color: [0.58, 0.55, 0.48], meshes: ['datp__sugar', 'at__sugar', 'gc__sugar'],
    clue: 'The sugar of DNA: the same five-carbon ring as in RNA, but its second carbon carries only hydrogen. Five are here: one on each of the four paired bases, and one in the building block at the bottom.',
    description: 'Ribose without the oxygen on carbon 2′ (2′-deoxyribose): the sugar of every nucleotide of DNA. Here it is the sugar of the four nucleotides of the two base pairs, and of dATP, one of the four building blocks of DNA: compare dATP with the ATP above it, which differs from it only at carbon 2′. The cell makes deoxyribonucleotides from ribonucleotides: ribonucleotide reductase removes that oxygen from the diphosphates (ADP becomes dADP), and the cancer drug hydroxyurea blocks the enzyme. In a base pair the two sugars hang from the same edge of the pair, the edge that faces the minor groove of the helix.' },
  { id: 'oh', name: '2′ hydroxyl group', kind: 'present in RNA, missing in DNA', color: [0.62, 0.28, 0.52], meshes: ['atp__oh'], toward: [0.3, -1, 0.5],
    clue: 'One oxygen on the sugar that RNA has and DNA lacks. It makes RNA easier to break, which is one reason the permanent copy of the genes is kept in the other.',
    description: 'The hydroxyl on the second carbon of the sugar. RNA has it (ribose); DNA does not (deoxyribose). It can attack the neighbouring phosphodiester bond, so RNA is cut by alkali and is short-lived, while DNA is stable. It is the one oxygen on the ribose of ATP that the dATP below it lacks: the same carbon there is bare.' },
  { id: 'p', name: 'Phosphate groups', kind: 'three in ATP · each a phosphorus atom with four oxygens round it', color: [0.62, 0.42, 0.1], meshes: ['atp__p', 'datp__p', 'at__p', 'gc__p'],
    clue: 'Three in a row on the sugar, each strongly negative. Splitting off the last releases the energy cells run on; one of them stays behind in every link of a DNA chain.',
    description: 'ATP carries three, joined by two phosphoanhydride bonds. Their negative charges repel, and the products of hydrolysis are more stable, so splitting ATP to ADP and phosphate releases about 30.5 kJ per mole (7.3 kcal per mole; a standard free energy change of −30.5 kJ per mole) under standard conditions. A nucleic acid is built from the triphosphates: two phosphates are released as each nucleotide is added, and one stays in the backbone, giving DNA and RNA their negative charge. Each group is a phosphorus atom (the larger ball) with four oxygens round it; neighbours in a row share one oxygen. The single groups on the four nucleotides of the base pairs are the ones that stayed in the backbone.' },
];

function nucleotide(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the nucleotide scene needs its file of real molecules');
  const { U } = D, lift = 1.2, used = PARTS.flatMap((p) => p.meshes);
  for (const k of scan.keys()) if (!used.includes(k)) throw new Error(`the mesh ${k} is in no part`);
  if (new Set(used).size !== used.length) throw new Error('a mesh is in two parts');
  const plain = (g: THREE.BufferGeometry) => { const o = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(o.attributes)) if (k !== 'position') o.deleteAttribute(k); return o; };
  const join = (l: THREE.BufferGeometry[]) => { const g = mergeVertices(mergeGeometries(l)!); g.computeVertexNormals(); return g; };
  /** a mesh of the file, set where its molecule stands */
  const placed = (name: string) => { const src = scan.get(name), where = AT[name.split('__')[0]]; if (!src || !where) throw new Error(`no mesh ${name}`); return plain(src).translate(where[0], where[1], 0); };
  const made = PARTS.map((p) => ({ p, gs: p.meshes.map(placed) })), box = new THREE.Box3();
  for (const m of made) for (const g of m.gs) { g.computeBoundingBox(); box.union(g.boundingBox!); }
  const cx = (box.min.x + box.max.x) / 2, cy = (box.min.y + box.max.y) / 2;
  const fin = (g: THREE.BufferGeometry) => g.translate(-cx, -cy, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3((x - cx) * U, (y - cy) * U + lift, z * U);
  const front = (g: THREE.BufferGeometry, [dx, dy, dz]: [number, number, number] = [0, 0, 1]) => { const q = g.attributes.position, far = (i: number) => q.getX(i) * dx + q.getY(i) * dy + q.getZ(i) * dz; let b = 0; for (let i = 1; i < q.count; i++) if (far(i) > far(b)) b = i; return at(q.getX(b), q.getY(b), q.getZ(b)); };
  const parts: MicroPart[] = made.map(({ p, gs }) => ({ id: `micro-nu-${p.id}`, name: p.name, kind: p.kind, cls: 'organ', color: p.color, label: front(gs[0], p.toward), geometry: fin(join(gs)), clue: p.clue, description: p.description }));
  const nm = (l: number[]) => l.map((v) => v.toFixed(3)).join(l.length > 2 ? ', ' : ' and ').replace(/, ([^,]*)$/, ' and $1');
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size. Top: thymine paired with adenine, then cytosine with guanine, then uracil; below them ATP, and dATP at the bottom. The ring bonds of a base are ${D.RING} nm long on average and those of a sugar ${D.SUGAR} nm; the hydrogen bonds are ${Math.min(...hb).toFixed(2)} to ${Math.max(...hb).toFixed(2)} nm; ATP, in the shape it has here, is ${D.ATP.map((v) => v.toFixed(2)).join(' by ')} nm.`,
    `Real, not drawn: the two base pairs are taken, each as one rigid piece, from a crystal of DNA in its usual form, the B form: the twelve-pair double helix of Protein Data Bank entry 1FQ2 (the Dickerson-Drew dodecamer; X-ray, 1.2 Å), thymine 8 of one strand with adenine 5 of the other, and next to it cytosine 9 with guanine 4. Each of the four nucleotides is shown whole (base, deoxyribose, phosphate); the rest of the helix is left out. Measured in those coordinates, from the atom that gives the hydrogen to the atom that accepts it, the hydrogen bonds are ${nm(D.HBOND_AT)} nm in the A-T pair and ${nm(D.HBOND_GC)} nm in the G-C pair, and the pairs are ${nm(D.C1_C1)} nm wide between the first carbons of their sugars. These lengths differ a little from pair to pair and from crystal to crystal.`,
    `A real pair is not flat: the planes of its two bases are tilted against each other, partly by a twist like that of the blades of a propeller and partly by a fold across the middle of the pair, like a book partly closed: by ${D.PROPELLER[0]} degrees in all in this A-T pair and ${D.PROPELLER[1]} in this G-C pair, and the sugars stand nearly on edge to the bases. The pairs are turned so that the bases face you, with the pyrimidine on the left and the edge that lies in the major groove on top; the sugars hang from the edge that lies in the minor groove.`,
    'Uracil, ATP and dATP are placed from experimental coordinates in the Protein Data Bank\'s dictionary of chemical components, each in the one shape it had when bound to a protein in a crystal: the uracil in uracil-DNA glycosylase of E. coli, a variant with one amino acid of its pocket changed (entry 5EUG), the ATP in a bacterial transport protein (1B0U), the dATP in the helicase of bacteriophage T7 (1CR2). Each has only been turned as a rigid body: uracil to lie as the thymine above it, ATP with its phosphates to the left and its ribose seen at a slant, dATP with its sugar the same way round as that of ATP, so that the two can be compared carbon by carbon. A molecule fitted to a crystal is only as exact as the fit: in this ATP the bond from carbon 5′ to its oxygen is 0.125 nm long where about 0.143 is usual, a flaw of that entry too small to see here.',
    'A drawing: the dashes of the hydrogen bonds (they join the real positions of the two atoms, but nothing is there to see), and where the five molecules stand. Hydrogens are not shown: the crystal structures do not locate them. A double bond is drawn as a single rod, like any other bond. A base\'s part is its carbon atoms and the bonds within it; a sugar\'s part is its carbons and its bonds; the nitrogens, the oxygens, the 2′ hydroxyl group and the phosphate groups are parts of their own. The fourth oxygen of each phosphate in the base pairs belongs to the sugar of the nucleotide before it in its strand, and that sugar is not drawn joined to it.',
    'Purines (A, G) have two rings; pyrimidines (C, T, U) have one. DNA: A, T, G, C on deoxyribose. RNA: A, U, G, C on ribose.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'nucleotide', title: 'Nucleotides: the bases and ATP', view: [0, 0.05, 1], build: nucleotide,
  names: ["Adenine", "Thymine", "Guanine", "Cytosine", "Uracil", "Nitrogen atoms", "Oxygen atoms", "Hydrogen bonds", "Ribose", "Deoxyribose", "2′ hydroxyl group", "Phosphate groups"],
  of: () => false,
  blurb: 'The five bases as rings of carbon and nitrogen, the two base pairs with their hydrogen bonds as they lie in a crystal of DNA, and ATP with dATP under it: base, sugar and three phosphates, in their real shapes.',
};
