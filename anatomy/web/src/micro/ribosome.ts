import * as THREE from 'three';
import { merge, type MicroPart, type MicroScene, type Key, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The ribosome and translation, from real atomic structures in the Protein Data Bank (CC0): a human 80S ribosome with
 * tRNAs in its A, P and E sites and a short mRNA (9SPI, cryo-electron microscopy, 2.4 Å; Rozman et al. 2026, Nature),
 * shown whole and again with its two subunits moved apart; an Escherichia coli 70S ribosome (7K00, cryo-EM, 1.98 Å;
 * Watson et al. 2020, eLife); and a free tRNA, yeast phenylalanine tRNA (1EHZ, X-ray, 1.93 Å; Shi and Moore 2000, RNA).
 * The surfaces are computed from the atoms by pipeline/molecules/ribosome.py, which also measures the sizes marked
 * "our measurement" below and lists every entry, its chains and what was left out in pipeline/molecules/ribosome.json.
 * Nothing is drawn by hand; the only choices are where the pieces stand and how far the subunits are moved apart.
 * In nanometres, then enlarged by one factor.
 */
const R = {
  /** metres of the scene per nanometre: 12 million times life size */
  U: 0.012,
  /** the human ribosome between atom centres: along the line through the middles of its two subunits, along the row of its three tRNAs, and the third way; then the greatest distance between two of its atoms. measured: 30.6 x 23.0 x 25.6 nm; 31.4 nm (our measurement of the coordinates of PDB 9SPI; https://www.rcsb.org/structure/9SPI). Published as 25-30 nm in diameter for eukaryotic ribosomes and 20 nm for prokaryotic ones (Martin-Villanueva et al. 2024 Biomolecules 14:882; https://pmc.ncbi.nlm.nih.gov/articles/PMC11274626/) */
  HUMAN: [30.6, 23.0, 25.6, 31.4] as [number, number, number, number],
  /** the bacterial ribosome, measured the same way. measured: 25.6 x 22.2 x 22.4 nm; 27.9 nm (our measurement of the coordinates of PDB 7K00; https://www.rcsb.org/structure/7K00) */
  BACTERIAL: [25.6, 22.2, 22.4, 27.9] as [number, number, number, number],
  /** the four human rRNAs (18S, 28S, 5.8S, 5S): nucleotides in each, and how many of them have coordinates. measured: 1,869, 5,069, 156 and 120 in the sequences of the entry; 1,562, 3,413, 149 and 119 with coordinates (our count in PDB 9SPI; sequences as recorded at https://data.rcsb.org/rest/v1/core/entry/9SPI) */
  RRNA: [1869, 5069, 156, 120] as [number, number, number, number], RRNA_SEEN: [1562, 3413, 149, 119] as [number, number, number, number],
  /** proteins of the small and of the large subunit: in a human ribosome, and in the entry. measured: 33 and 47 ("the small r-subunit or 40S is composed of a single 18S rRNA and 33 different r-proteins; ... 60S contains three rRNAs ... and 46 (47 in humans) r-proteins", Martin-Villanueva et al. 2024 Biomolecules 14:882; https://pmc.ncbi.nlm.nih.gov/articles/PMC11274626/ ; the human names counted in Tables 1 and 2 of Ban et al. 2014 Curr Opin Struct Biol 24:165; https://pmc.ncbi.nlm.nih.gov/articles/PMC4358319/); 33 and 42 chains in the entry, which lacks uL1 (L10A), uL10 (P0), uL11 (L12), P1 and P2 (our count in PDB 9SPI) */
  PROTEINS: [33, 47] as [number, number], PROTEINS_SEEN: [33, 42] as [number, number],
  /** weights in kDa, from the full sequences of the chains: human rRNA, human proteins, the small and the large subunit. measured: 2,333 and 1,456; 1,231 and 2,558 (our sums of the formula weights of the entities of PDB 9SPI, read through https://data.rcsb.org/graphql ; three of the protein sequences include a ubiquitin-like part that the cell cuts off) */
  WEIGHT: [2333, 1456, 1231, 2558] as [number, number, number, number],
  /** share of rRNA in the weight of rRNA and protein together: human whole, human small subunit, human large subunit, bacterial whole. measured: 62%, 49%, 68% and 69% from the full sequences (our sums of the entity weights of PDB 9SPI and 7K00); 58%, 50%, 63% and 70% counting only the atoms that have coordinates (our measurement of the same entries, hydrogen not counted) */
  RNA_SHARE: [0.62, 0.49, 0.68, 0.69] as [number, number, number, number],
  /** the bacterial ribosome of the entry: rRNA and protein in kDa, and the proteins in its small and large subunit. measured: 1,481 and 660; 20 and 29 chains, of the 21 and 33 bacterial names in Tables 1 and 2 of Ban et al. 2014 (our sums and count for PDB 7K00; https://pmc.ncbi.nlm.nih.gov/articles/PMC4358319/) */
  BACTERIAL_WEIGHT: [1481, 660] as [number, number], BACTERIAL_PROTEINS: [20, 29, 21, 33] as [number, number, number, number],
  /** a tRNA from the middle of its anticodon to the end of its last nucleotide (the O3′ atom of A76): free, in the P site and in the A site. measured: 7.2 nm (our measurement of the coordinates of PDB 1EHZ; https://www.rcsb.org/structure/1EHZ); 8.1 and 8.5 nm (our measurement of PDB 9SPI) */
  TRNA_SPAN: [7.2, 8.1, 8.5] as [number, number, number],
  /** the free tRNA: nucleotides, modified ones among them, and its box between atom centres. measured: 76, 14, and 7.3 x 7.0 x 3.0 nm (our count and measurement of PDB 1EHZ) */
  TRNA: [76, 14, 7.3, 7.0, 3.0] as [number, number, number, number, number],
  /** the tRNAs on the ribosome: the 3′ ends of the A-site and P-site tRNAs apart, those of the P-site and E-site tRNAs apart, and the middles of neighbouring tRNAs apart. measured: 0.47 nm, 4.8 nm, and 3.1 and 3.6 nm (our measurement of the coordinates of PDB 9SPI) */
  ENDS: [0.47, 4.8, 3.1, 3.6] as [number, number, number, number],
  /** nucleotides with coordinates in the A-site, P-site and E-site tRNAs and in the mRNA. measured: 73, 72, 54 (of 75) and 7 (our count in PDB 9SPI; the E-site tRNA lacks nucleotides 34 to 40, its anticodon loop, among others) */
  SEEN: [73, 72, 54, 75, 7] as [number, number, number, number, number],
  /** the peptidyl transferase centre: nucleotides of 28S rRNA with an atom within 1 nm of the point midway between the 3′ ends of the A-site and P-site tRNAs; rRNA atoms and protein atoms within 1 nm of that point; and the nearest protein atom. measured: 14 nucleotides (298 atoms); 123 and 0; 1.37 nm, an arginine of protein uL16 (our measurement of the coordinates of PDB 9SPI) */
  PTC: [14, 123, 0, 1.4] as [number, number, number, number],
  /** hydrogen bonds between codon and anticodon, donor to acceptor. measured: 0.29 to 0.31 nm in the four ordinary pairs and in the inosine-cytosine pair of the A site; 0.35 and 0.36 nm in the inosine-uracil pair of the P site (our measurement of the coordinates of PDB 9SPI) */
  PAIR: [0.29, 0.36] as [number, number],
  /** nucleotides of mRNA that a ribosome shields. measured: ribosome-protected fragments 28 nucleotides long (Ingolia et al. 2009 Science 324:218, in yeast; https://pmc.ncbi.nlm.nih.gov/articles/PMC2746483/) */
  FOOTPRINT: 28,
  /** the exit tunnel, traced in the empty space of the structure from the point between the two 3′ ends: its length to where its wall stops, and the usual distance from its middle line to the nearest atom centre. measured: 9.8 nm and 0.64 nm; the path passes 28S rRNA, then proteins uL4 and uL22 from 2.6 to 6.2 nm along, then eL39 (our trace in PDB 9SPI, set out in ribosome.py). Published for 20 ribosomes by another method: length 8.88 +- 0.60 nm, mean radius 0.54 +- 0.04 nm (Dao Duc et al. 2019 Nucleic Acids Res 47:4198; https://pmc.ncbi.nlm.nih.gov/articles/PMC6486554/) */
  TUNNEL: [9.8, 0.64] as [number, number],
  /** how far outside the centres of the outermost atoms the smoothed surfaces lie, on average: the ribosomes, and the tRNAs and other small pieces. measured: 0.47 to 0.49 nm, and 0.28 to 0.34 nm (our measurement of the meshes against the atoms they were made from, in ribosome.py) */
  SKIN: [0.48, 0.3] as [number, number],
  /** how far each subunit of the opened copy is moved from its place, along the line through the middles of the two subunits (which are 11.6 nm apart in the structure). A drawing choice */
  APART_DRAWN: 9,
  /** where the rows stand: the whole ribosome above the opened copy, the bacterial ribosome and the free tRNA below it (y), and where those two stand along their row (x). A drawing choice */
  ROWS_DRAWN: [27, -27] as [number, number], BELOW_DRAWN: [-9, 13.5] as [number, number],
};

function ribosome(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the ribosome scene needs its file of real structures');
  const { U } = R, [yWhole, yBelow] = R.ROWS_DRAWN, [xBact, xFree] = R.BELOW_DRAWN, pull = R.APART_DRAWN;
  const get = (k: string) => { const g = scan.get(k); if (!g) throw new Error(`no mesh for ${k}`); return g.clone(); };
  /** a real structure set down without turning it: a rigid motion */
  const set = (k: string, x: number, y: number) => get(k).translate(x, y, 0);
  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, y * U + lift, z * U);
  /** the point of a piece nearest the viewer: for its label (before `fin`) */
  const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position; let b = 0; for (let i = 1; i < p.count; i++) if (p.getZ(i) > p.getZ(b)) b = i; return at(p.getX(b), p.getY(b), p.getZ(b)); };
  /** a piece of the human ribosome twice: where it is in the whole complex (above), and in the opened copy, moved by `dx` along the line between the subunits. Labelled on the opened copy */
  const twice = (k: string, dx: number) => { const opened = set(k, dx, 0); return { label: front(opened), geometry: fin(merge([set(k, 0, yWhole), opened])) }; };
  const small = (k: string) => twice(k, -pull), large = (k: string) => twice(k, pull), stays = (k: string) => twice(k, 0);
  // the two ends of a tRNA: on the free tRNA every atom is a ball; on the ribosome they are small surfaces
  const freeAnticodon = set('free_anticodon', xFree, yBelow), freeEnd = set('free_cca', xFree, yBelow), freeBody = set('free_trna', xFree, yBelow);
  const anticodons = { label: front(freeAnticodon), geometry: fin(merge([set('anticodons', 0, yWhole), get('anticodons'), freeAnticodon])) };
  const ends = { label: front(freeEnd), geometry: fin(merge([set('cca', 0, yWhole), get('cca'), freeEnd])) };
  const bSmall = set('b_small', xBact, yBelow), bLarge = set('b_large', xBact, yBelow);
  const n = (v: number) => v.toLocaleString('en-GB'), nm = (v: number) => `${v} nm`, pct = (v: number) => `${Math.round(v * 100)}%`;
  const [n18, n28, n58, n5] = R.RRNA, [s18, s28] = R.RRNA_SEEN;
  const parts: MicroPart[] = [
    { id: 'micro-rb-18s', name: 'Small subunit rRNA (18S)', kind: `human · ${n(n18)} nucleotides, one chain`, cls: 'organ', color: [0.6, 0.46, 0.14], ...small('ssu_rna'),
      clue: 'A single chain of RNA, about 1,900 nucleotides, that is half the weight of the 40S particle. The mRNA lies against it, and on it each codon is matched against the tRNA that arrives.',
      description: `The one RNA of the small (40S) subunit. Like 28S and 5.8S rRNA it is cut from a long precursor transcribed in the nucleolus by RNA polymerase I, and it is assembled with its proteins there. The mRNA threads through this subunit, and here, at the decoding centre, each codon is checked against the anticodon of the incoming tRNA. In bacteria the corresponding RNA is 16S, whose 3′ end pairs with the Shine-Dalgarno sequence just upstream of the start codon to set the ribosome in place. Shown: the real surface of human 18S rRNA; ${n(s18)} of its ${n(n18)} nucleotides are in the structure, the rest being too mobile to be seen. Turn the opened copy to look at the face that meets the large subunit: it is nearly all RNA.` },
    { id: 'micro-rb-40p', name: 'Small subunit proteins (40S)', kind: `human · ${R.PROTEINS[0]} different chains`, cls: 'organ', color: [0.22, 0.36, 0.6], ...small('ssu_protein'),
      clue: 'Thirty-three polypeptides that sit mostly on the outer side of the RNA of the 40S particle, away from the face where the tRNAs lie. They are made in the cytoplasm and carried into the nucleolus to be built in.',
      description: `The ${R.PROTEINS[0]} proteins of the small subunit, ${pct(1 - R.RNA_SHARE[1])} of its weight. Ribosomal proteins are themselves made on ribosomes in the cytoplasm and imported into the nucleus; the two subunits are assembled in the nucleolus, leave through the nuclear pores, and join only on an mRNA. To start, the 40S subunit, already carrying the initiator tRNA with methionine, binds the 5′ cap of the mRNA and scans along it to the first AUG in a good setting (the Kozak sequence); only then does the 60S subunit join. Bacteria have no cap and no scanning: their small subunit binds directly at the Shine-Dalgarno sequence. Shown: the real surface of all ${R.PROTEINS_SEEN[0]} human proteins of this subunit, taken together.` },
    { id: 'micro-rb-28s', name: 'Large subunit rRNA (28S)', kind: `human · ${n(n28)} nucleotides · the catalyst`, cls: 'organ', color: [0.56, 0.28, 0.16], ...large('lsu_rna'),
      clue: 'The long RNA chain at the core of the 60S particle. It, and not any protein, joins the amino acids together, and it makes most of the wall of the tunnel that the new chain leaves by.',
      description: `The main RNA of the large (60S) subunit. It forms the peptidyl transferase centre, where the peptide bond is made, and most of the wall of the exit tunnel through which the new chain leaves. In bacteria the corresponding RNA is 23S. Shown: the real surface of human 28S rRNA; ${n(s28)} of its ${n(n28)} nucleotides are in the structure. The missing third is mostly its long, flexible expansion segments on the outside, which bacteria lack and which are too mobile to be seen sharply. The exit tunnel is hidden inside this part and is not drawn: traced by computer through the empty space of this structure, it runs about ${Math.round(R.TUNNEL[0])} nm from the peptidyl transferase centre to the far side of the subunit, with about ${(2 * R.TUNNEL[1]).toFixed(1)} nm between the atom centres of opposite walls.` },
    { id: 'micro-rb-5s', name: '5.8S and 5S rRNA', kind: `human · ${n58} and ${n5} nucleotides`, cls: 'organ', color: [0.6, 0.58, 0.4], ...large('lsu_rna_small'),
      clue: 'Two short RNA chains of the 60S particle. One is cut from the same precursor as the two long chains; the other is the only one made outside the nucleolus, by RNA polymerase III.',
      description: `The two short RNAs of the large subunit. 5.8S rRNA (${n58} nucleotides) is cut from the same precursor as 18S and 28S and stays base-paired to 28S; 5S rRNA (${n5} nucleotides) is transcribed separately, outside the nucleolus, by RNA polymerase III, the enzyme that also makes the tRNAs. So a eukaryotic ribosome has four rRNAs (18S in the small subunit; 28S, 5.8S and 5S in the large one) and a bacterial ribosome three (16S; 23S and 5S). Shown: the real surfaces of human 5.8S and 5S rRNA, in their places in the large subunit.` },
    { id: 'micro-rb-60p', name: 'Large subunit proteins (60S)', kind: `human · ${R.PROTEINS_SEEN[1]} of its ${R.PROTEINS[1]} chains`, cls: 'organ', color: [0.16, 0.44, 0.48], ...large('lsu_protein'),
      clue: 'Polypeptides that brace the RNA of the 60S particle. None of them reaches the place where the peptide bond is made; two of them narrow the tunnel that the new chain leaves by.',
      description: `The proteins of the large subunit: ${R.PROTEINS[1]} in a human ribosome, ${pct(1 - R.RNA_SHARE[2])} of the weight of the chains in this structure (a little more once the five missing proteins are counted). They hold the RNA in shape, and some send long tails deep into it, but none comes near the catalytic site: in this structure the nearest protein atom is ${nm(R.PTC[3])} from it. Two of them (uL4 and uL22) narrow the exit tunnel. When the first stretch of a new chain is a signal sequence, the signal recognition particle binds it as it emerges from the tunnel and takes the whole ribosome to a channel in the ER membrane. Shown: the real surface of the ${R.PROTEINS_SEEN[1]} proteins that are in the structure. The five missing ones belong to the two mobile stalks at the sides of the subunit: one that helps the spent tRNA leave, and one that recruits the elongation factors.` },
    { id: 'micro-rb-ptc', name: 'Peptidyl transferase centre', kind: `${R.PTC[0]} nucleotides of 28S rRNA · no protein within 1 nm`, cls: 'organ', color: [0.62, 0.1, 0.12], ...stays('ptc'),
      clue: 'The catalytic site of the ribosome, where the growing chain is handed from one tRNA to the amino acid on the next. It is made of RNA alone: the ribosome is a ribozyme.',
      description: `Where the peptide bond is made. The amino group of the amino acid on the A-site tRNA attacks the bond that holds the growing chain to the P-site tRNA, so that the chain, one residue longer, ends up on the A-site tRNA; the energy comes from that bond, which was made with ATP when the tRNA was charged. So a protein grows from its amino (N) end to its carboxyl (C) end. The catalyst is rRNA, not protein: the ribosome is a ribozyme. Chloramphenicol blocks this step in bacterial ribosomes. Shown: the ${R.PTC[0]} nucleotides of human 28S rRNA that have an atom within 1 nm of the point where the 3′ ends of the A-site and P-site tRNAs meet; within 1 nm of that point there are ${R.PTC[1]} atoms of rRNA and no atom of protein. In the whole ribosome they are buried in the large subunit; in the opened copy they are left in place round the two tRNA ends while the rest of the subunit is moved away.` },
    { id: 'micro-rb-mrna', name: 'mRNA', kind: `${R.SEEN[4]} nucleotides seen · codons CGU and AUC`, cls: 'organ', color: [0.6, 0.6, 0.62], ...stays('mrna'),
      clue: 'The copy of a gene that is being read, three bases at a time, from its 5′ end toward its 3′ end. Each triplet in turn is matched by a tRNA.',
      description: `Messenger RNA, read 5′ to 3′ in codons of three bases. It threads through the small subunit, where the codons in the A and P sites face the tRNAs. Translation starts at an AUG (methionine), which in eukaryotes is found by scanning from the 5′ cap, and stops at UAA, UAG or UGA, which no tRNA reads: a protein release factor enters the A site instead, and the finished chain is cut from its tRNA. Many ribosomes read one mRNA at the same time (a polysome). Shown: the ${R.SEEN[4]} nucleotides of a synthetic mRNA that could be seen in this structure, 5′-CGUAUCC-3′: the codon CGU (arginine) in the P site and, next toward the 3′ end, AUC (isoleucine) in the A site. A ribosome shields about ${R.FOOTPRINT} nucleotides of its mRNA; the entry records only these seven, and the rest of the mRNA is not in the model.` },
    { id: 'micro-rb-a', name: 'tRNA in the A site', kind: `human isoleucine tRNA · ${nm(R.TRNA_SPAN[2])} from anticodon to 3′ end`, cls: 'organ', color: [0.2, 0.54, 0.26], ...stays('trna_a'),
      clue: 'The place where each new charged tRNA arrives, brought by an elongation factor that carries GTP, and is tested against the codon before its amino acid is used.',
      description: `The A (aminoacyl) site takes the incoming tRNA with its amino acid. It is delivered by an elongation factor carrying GTP (eEF1A in eukaryotes, EF-Tu in bacteria); if anticodon and codon match, the GTP is split, the factor leaves and the amino acid swings into the peptidyl transferase centre. After the peptide bond is made, a second factor with GTP (eEF2; EF-G in bacteria) moves the tRNAs and the mRNA on by one codon (translocation), which empties this site for the next tRNA. Tetracyclines keep tRNAs out of this site in bacteria; diphtheria toxin inactivates human eEF2. Shown: the real surface of a human isoleucine tRNA in the A site, its anticodon on the codon AUC. Neither its amino acid nor any factor is in the structure.` },
    { id: 'micro-rb-p', name: 'tRNA in the P site', kind: `human arginine tRNA · ${nm(R.TRNA_SPAN[1])} from anticodon to 3′ end`, cls: 'organ', color: [0.46, 0.22, 0.6], ...stays('trna_p'),
      clue: 'The middle place of the three: it holds the tRNA that carries the whole chain made so far. The initiator tRNA with methionine is the only one that starts here.',
      description: `The P (peptidyl) site holds the tRNA that carries the growing polypeptide. The very first tRNA, the initiator carrying methionine, binds here directly, on the start codon AUG; every later tRNA arrives at the A site and is moved here by translocation. Shown: the real surface of a human arginine tRNA in the P site, its anticodon on the codon CGU. Its 3′ end lies ${nm(R.ENDS[0])} from that of the A-site tRNA, in the peptidyl transferase centre, while the two anticodons sit side by side on neighbouring codons. The chain it would carry is not in the structure.` },
    { id: 'micro-rb-e', name: 'tRNA in the E site', kind: `human · ${R.SEEN[2]} of its ${R.SEEN[3]} nucleotides seen`, cls: 'organ', color: [0.6, 0.34, 0.48], ...stays('trna_e'),
      clue: 'The way out: a tRNA that has given up its chain rests here for one step, then leaves the ribosome to be loaded with its amino acid again.',
      description: `The E (exit) site holds the tRNA that has just given up the chain, until it leaves. Each round of elongation moves every tRNA one place, A to P to E, and the ribosome three bases along the mRNA. Adding one amino acid costs about four high-energy phosphate bonds: two when ATP is split to AMP to charge the tRNA, and one GTP each for delivery and for translocation. Shown: the real surface of the tRNA in the E site of this human ribosome. Only ${R.SEEN[2]} of its ${R.SEEN[3]} nucleotides could be modelled, and its anticodon loop is among the missing ones, so it looks thinner than its neighbours. Its 3′ end is ${nm(R.ENDS[1])} from that of the P-site tRNA.` },
    { id: 'micro-rb-anticodon', name: 'Anticodon', kind: 'three bases · pairs with the codon', cls: 'organ', color: [0.62, 0.58, 0.1], ...anticodons,
      clue: 'Three bases in the loop at one tip of a tRNA that pair with the three bases of a codon. The third pairing is less strict, so one tRNA can read several codons.',
      description: `Three nucleotides (numbers 34 to 36 of the tRNA) that pair, antiparallel, with a codon of the mRNA; this pairing is all that selects the amino acid. The first base of the anticodon meets the third base of the codon, and there the rules are relaxed (wobble): G can pair with U, and inosine, made from adenosine in some tRNAs, with U, C or A. That is why the 61 codons for amino acids need fewer than 61 tRNAs. Shown: on the free tRNA, every atom of its anticodon as a ball (G-A-A, the G methylated; it reads the phenylalanine codons UUC and UUU); on the ribosome, the surfaces of the anticodons of the A-site and P-site tRNAs where they touch the mRNA. Both of those begin with inosine: in the A site it pairs with C, in the P site with U (bonds of ${R.PAIR[0]} to ${R.PAIR[1]} nm in the structure). The anticodon of the E-site tRNA is not in the structure.` },
    { id: 'micro-rb-cca', name: 'Acceptor end of tRNA (3′ CCA)', kind: 'where the amino acid is attached', cls: 'organ', color: [0.12, 0.54, 0.62], ...ends,
      clue: 'The tip of a tRNA where its amino acid is carried. Every tRNA ends in the same three bases here, and an enzyme that spends ATP loads the right amino acid on to it.',
      description: `The 3′ end of every tRNA is the sequence CCA; the amino acid is joined by an ester bond to the ribose of the last A. The enzymes that do this, the aminoacyl-tRNA synthetases (one for each amino acid), split ATP to AMP and pyrophosphate: it is here that the right amino acid is matched to the right anticodon, and here that the energy for the peptide bond is stored. This end and the anticodon are at opposite tips of the L-shaped molecule, ${nm(R.TRNA_SPAN[0])} apart in the free tRNA and ${R.TRNA_SPAN[1]} to ${nm(R.TRNA_SPAN[2])} in the tRNAs on the ribosome: that is how a tRNA reaches from the mRNA on the small subunit to the catalytic site in the large one. Shown: on the free tRNA, every atom of its last three nucleotides (C, C, A) as a ball; on the ribosome, the surfaces of the same three nucleotides of the three tRNAs. No amino acid is attached in any of these structures.` },
    { id: 'micro-rb-trna', name: 'Free tRNA (yeast phenylalanine)', kind: `baker's yeast · ${R.TRNA[0]} nucleotides · ${R.TRNA[2]} × ${R.TRNA[3]} × ${nm(R.TRNA[4])}`, cls: 'organ', color: [0.4, 0.46, 0.3], geometry: fin(freeBody.clone()), label: front(freeBody),
      clue: 'The adaptor between the language of nucleic acids and that of proteins: a small RNA folded into an L, with a triplet that reads the codon at one tip and the matching amino acid carried at the other.',
      description: `Transfer RNA: about ${R.TRNA[0]} nucleotides, folded by base-pairing into a cloverleaf that folds again into an L. Many of its bases are chemically modified after transcription (${R.TRNA[1]} of the ${R.TRNA[0]} here). A cell has at least one tRNA for each of the 20 amino acids, and each tRNA is named for its amino acid. Shown: the real surface of the phenylalanine tRNA of baker's yeast, on its own: not on a ribosome, and with no amino acid attached. It is drawn at the same scale as the ribosomes: compare it with the three tRNAs in the opened ribosome above, which are human and reach from one subunit to the other.` },
    { id: 'micro-rb-30s', name: 'Bacterial small subunit (30S)', kind: `E. coli · 16S rRNA and ${R.BACTERIAL_PROTEINS[0]} proteins`, cls: 'organ', color: [0.52, 0.44, 0.3], geometry: fin(bSmall.clone()), label: front(bSmall),
      clue: 'The lesser half of the 70S ribosome of a bacterium: one 16S RNA and about twenty polypeptides. Aminoglycosides and tetracyclines bind to it and spare the ribosomes of our own cytoplasm.',
      description: `Bacterial ribosomes are smaller: a 30S and a 50S subunit make a 70S ribosome, against 40S, 60S and 80S in eukaryotes. S, the Svedberg unit, measures how fast a particle sediments in a centrifuge, which depends on its shape as well as its mass, so the values do not add. The 30S subunit has one rRNA (16S) and ${R.BACTERIAL_PROTEINS[2]} proteins. It differs enough from the human 40S subunit for drugs to tell them apart: aminoglycosides (streptomycin, gentamicin) bind it and cause the code to be misread, and tetracyclines keep tRNAs out. Mitochondria have their own circular DNA and their own ribosomes, of the bacterial kind (called 70S in review books; in mammals they in fact sediment at 55S). Shown: the real surface of the small subunit of an Escherichia coli ribosome (16S rRNA and ${R.BACTERIAL_PROTEINS[0]} of its ${R.BACTERIAL_PROTEINS[2]} proteins; the one called S1 is not in the structure), at the same scale and seen from the same side as the human ribosome. Also in this structure, but not drawn: an mRNA with its start codon AUG in the P site, two tRNAs, and a molecule of the aminoglycoside paromomycin beside the A-site codon.` },
    { id: 'micro-rb-50s', name: 'Bacterial large subunit (50S)', kind: `E. coli · 23S and 5S rRNA and ${R.BACTERIAL_PROTEINS[1]} proteins`, cls: 'organ', color: [0.46, 0.3, 0.26], geometry: fin(bLarge.clone()), label: front(bLarge),
      clue: 'The greater half of the 70S ribosome of a bacterium, with a 23S and a 5S RNA. Erythromycin and the other macrolides, clindamycin, chloramphenicol and linezolid bind to it.',
      description: `The 50S subunit: two rRNAs (23S and 5S) and ${R.BACTERIAL_PROTEINS[3]} proteins. As in the human ribosome, its RNA is the catalyst. Macrolides (erythromycin, azithromycin), clindamycin and chloramphenicol bind this subunit and stop the chain from growing, and linezolid interferes with the start of translation; all of them spare the human 60S subunit. Because a bacterium has no nucleus, its ribosomes begin to translate an mRNA while it is still being transcribed. Shown: the real surface of the large subunit of the same E. coli ribosome (23S and 5S rRNA and ${R.BACTERIAL_PROTEINS[1]} of its ${R.BACTERIAL_PROTEINS[3]} proteins; the four missing ones belong to its two mobile stalks). Measured the same way, this bacterial ribosome is ${nm(R.BACTERIAL[0])} across and the human one ${nm(R.HUMAN[0])}; counting only the chains in each structure, RNA is ${pct(R.RNA_SHARE[3])} of its weight, against ${pct(R.RNA_SHARE[0])} in the human one (a few points less in both once the missing proteins are counted).` },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size in every direction, so that one nanometre is ${Math.round(U * 1000)} mm. At the top a whole human ribosome, ${R.HUMAN[0]} by ${R.HUMAN[1]} by ${nm(R.HUMAN[2])} between atom centres; under it the same ribosome opened; at the bottom a bacterial ribosome (${R.BACTERIAL[0]} by ${R.BACTERIAL[1]} by ${nm(R.BACTERIAL[2])}) and a free tRNA.`,
    'Real, not drawn: every shape is computed from atomic structures in the Protein Data Bank. The human ribosome is one complex, solved by cryo-electron microscopy at 2.4 Å with tRNAs in its A, P and E sites and a short synthetic mRNA (entry 9SPI; every chain is recorded as human, the cell line is not recorded). It is shown as it was deposited: nothing from another structure has been fitted into it here. The bacterial ribosome is from Escherichia coli (entry 7K00, cryo-electron microscopy, 1.98 Å), and the free tRNA is the phenylalanine tRNA of yeast (entry 1EHZ, X-ray crystallography, 1.93 Å).',
    `Changed: in the opened copy each subunit has been moved ${nm(R.APART_DRAWN)} from its place, as a rigid body, along the line through the middles of the two subunits, while the tRNAs, the mRNA and the peptidyl transferase centre are left where they were; that, and where the pieces stand in rows, are drawing choices. The bacterial ribosome is turned to be seen from the same side as the human one. The surfaces are smooth skins about ${R.SKIN[0]} nm outside the centres of the outermost atoms (${R.SKIN[1]} nm for the tRNAs and other small pieces), thinned for a phone: every piece looks a little fatter than its atoms, and narrow gaps are closed. Single atoms are shown only at the two ends of the free tRNA.`,
    `A ribosome is mostly RNA: by weight ${pct(R.RNA_SHARE[0])} of this human ribosome is rRNA (${n(R.WEIGHT[0])} kDa of rRNA and ${n(R.WEIGHT[1])} kDa of protein, from the full sequences of its chains) and ${pct(R.RNA_SHARE[3])} of the bacterial one. The chains of the human small subunit add up to ${n(R.WEIGHT[2])} kDa and those of the large subunit to ${n(R.WEIGHT[3])} kDa, without the five proteins that are missing from it.`,
    `Not in the data: about a third of 28S rRNA and a sixth of 18S rRNA (mobile parts on the outside); five proteins of the large subunit; all but ${R.SEEN[4]} nucleotides of the mRNA; about a quarter of the E-site tRNA; the amino acids on the tRNAs and the growing chain; and every initiation, elongation and release factor. Left out on purpose: water, ions, and the antibiotics present in the samples (hygromycin B, an aminoglycoside that binds eukaryotic ribosomes as well as bacterial ones, on the human small subunit; paromomycin on the bacterial one). The exit tunnel is measured (about ${Math.round(R.TUNNEL[0])} nm long) but not drawn.`,
    'Translation in three stages. Initiation: the small subunit, with the initiator tRNA carrying methionine, finds the start codon AUG, and the large subunit joins. Elongation: a charged tRNA enters the A site, the chain is passed to it from the P-site tRNA, and the ribosome moves one codon toward the 3′ end of the mRNA. Termination: a stop codon (UAA, UAG or UGA) brings in a release factor, and the chain, made from its N end to its C end, is set free.',
    'Where ribosomes work: free and bound ribosomes are the same particles; a ribosome goes to the ER only when the protein it has begun carries a signal sequence. Those on the rough ER make proteins for export, for membranes and for lysosomes; free ones make the proteins of the cytosol and those sent to the nucleus, the mitochondria and the peroxisomes. The scenes "Cell" and "A real cell: a slice of a human cell" show them in place.',
    'What is automatic: the atomic models were built by the groups that solved the structures and checked by the Protein Data Bank. The surfaces, the measurements and the trace of the tunnel are made from them by our script without correction by hand; the chains were told apart by the names the entries give them.',
  ];
  return { parts, facts };
}

/**
 * One round of elongation, as motion. The shapes are the measured ones of this scene; the motion is a diagram. The
 * structure is one snapshot, with tRNAs in all three sites: here each tRNA is carried, as a rigid body, from the place it
 * was found in to the place its neighbour was found in. No structure of the states in between is shown (they exist:
 * hybrid states, the ratcheting of the small subunit, the factors), so it is labelled 'schematic'.
 */
const E = {
  /** how fast a ribosome adds amino acids, per second. measured: 5.6 in mouse embryonic stem cells, by following ribosomes after initiation was blocked (Ingolia, Lareau and Weissman 2011, Cell 147:789; https://pmc.ncbi.nlm.nih.gov/articles/PMC3225288/); 3.1 to 4.9 codons a second on single mRNAs in a human cell line, U2OS (Yan, Hoek, Vale and Tanenbaum 2016, Cell 165:976; https://pmc.ncbi.nlm.nih.gov/articles/PMC4889334/) */
  RATE: 5.6, RATE_HUMAN: [3.1, 4.9] as [number, number],
  /** one codon along the mRNA, nm: how far the mRNA is moved in translocation. measured: 1.67 nm between the middles of the two codons in the structure (CGU in the P site, AUC in the A site), and 1.41 to 1.74 nm from one phosphorus atom to the one three nucleotides on (our measurement of the coordinates of PDB 9SPI, chain Mr; https://www.rcsb.org/structure/9SPI). The mRNA is bent between the two codons, so their anticodons are further apart than that */
  CODON_STEP: 1.67,
  /** where an arriving tRNA is drawn coming from, and a leaving one going to, nm from its site: drawing choices */
  IN_DRAWN: [3, -9, 14] as Vec3, OUT_DRAWN: [3, 9, 14] as Vec3,
  /** seconds it plays in */
  SHOWN: 16,
};
function elongation(): Motion {
  const { U } = R, lift = 1.2, opened: [Vec3, Vec3] = [[-40, -13, -40], [40, 13, 40]];
  const tracks = (geometry: (part: string) => THREE.BufferGeometry | undefined): Track[] => {
    /** the vertices of a part that belong to the opened copy, in nanometres */
    const pts = (part: string) => { const p = geometry(part)!.attributes.position, out: THREE.Vector3[] = []; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i) / U, (p.getY(i) - lift) / U, p.getZ(i) / U); if (Math.abs(v.y) < 13 && Math.abs(v.x) < 40) out.push(v); } return out; };
    const mean = (l: THREE.Vector3[]) => l.reduce((a, v) => a.add(v), new THREE.Vector3()).multiplyScalar(1 / l.length);
    /** A tRNA's place and bearing from its three corners: the anticodon end (toward the small subunit, -x), the acceptor end (+x) and the elbow (toward the viewer, +z) */
    const fit = (part: string) => {
      const l = pts(part), n = Math.max(3, Math.round(l.length * 0.08));
      const a = mean([...l].sort((p, q) => p.x - q.x).slice(0, n)), b = mean([...l].sort((p, q) => q.x - p.x).slice(0, n)), c = mean([...l].sort((p, q) => q.z - p.z).slice(0, n));
      const o = a.clone().add(b).add(c).multiplyScalar(1 / 3), ex = b.clone().sub(a).normalize(), ey = c.clone().sub(a.clone().add(b).multiplyScalar(0.5)).cross(ex).normalize(), ez = ex.clone().cross(ey);
      return { o, a, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, ez)) };
    };
    const A = fit('tRNA in the A site'), P = fit('tRNA in the P site'), S = fit('tRNA in the E site');
    /** the rigid motion that sets one tRNA where another was found: a turn about its own middle, and a move */
    const carry = (from: typeof A, to: typeof A) => ({ quat: to.q.clone().multiply(from.q.clone().invert()).toArray() as [number, number, number, number], pos: to.o.clone().sub(from.o).toArray() as Vec3 });
    const AP = carry(A, P), PE = carry(P, S), v3 = (v: THREE.Vector3) => v.toArray() as Vec3, add = (p: Vec3, q: Vec3): Vec3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
    /** the pieces of a part that is several things in one mesh, told apart along the row of the tRNAs (y): each as a box */
    const pieces = (part: string) => { const l = pts(part).sort((p, q) => p.y - q.y); let cut = 1; for (let i = 2; i < l.length; i++) if (l[i].y - l[i - 1].y > l[cut].y - l[cut - 1].y) cut = i; return [l.slice(0, cut), l.slice(cut)].map((g) => { const b = new THREE.Box3().setFromPoints(g).expandByScalar(0.03); return [v3(b.min), v3(b.max)] as [Vec3, Vec3]; }); };
    const [antiA, antiP] = pieces('Anticodon'), [, ccaE] = pieces('Acceptor end of tRNA (3′ CCA)');
    // the mRNA moves one codon, the way from the anticodon in the A site to the one in the P site
    const middle = (b: [Vec3, Vec3]) => new THREE.Vector3(...b[0]).add(new THREE.Vector3(...b[1])).multiplyScalar(0.5), step = v3(middle(antiP).sub(middle(antiA)).setLength(E.CODON_STEP));
    const still: Key['quat'] = [0, 0, 0, 1], zero: Vec3 = [0, 0, 0];
    const arrives: Key[] = [{ at: 0, show: false, pos: E.IN_DRAWN, quat: still }, { at: 0.15, show: true, pos: E.IN_DRAWN }, { at: 0.36, pos: zero }, { at: 0.58, pos: zero, quat: still }, { at: 0.78, ...AP }];
    const moves: Key[] = [{ at: 0.58, pos: zero, quat: still }, { at: 0.78, ...PE }, { at: 0.84, ...PE }, { at: 0.97, pos: add(PE.pos, E.OUT_DRAWN), quat: PE.quat }, { at: 0.975, show: false }];
    const leaves: Key[] = [{ at: 0.16, pos: zero }, { at: 0.36, pos: E.OUT_DRAWN }, { at: 0.365, show: false }];
    return [
      { kind: 'keys', part: 'tRNA in the A site', within: opened, pivot: v3(A.o), keys: arrives },
      { kind: 'keys', part: 'Anticodon', within: antiA, pivot: v3(A.o), keys: arrives },
      { kind: 'keys', part: 'tRNA in the P site', within: opened, pivot: v3(P.o), keys: moves },
      { kind: 'keys', part: 'Anticodon', within: antiP, pivot: v3(P.o), keys: moves },
      { kind: 'keys', part: 'tRNA in the E site', within: opened, pivot: v3(S.o), keys: leaves },
      { kind: 'keys', part: 'Acceptor end of tRNA (3′ CCA)', within: ccaE, pivot: v3(S.o), keys: leaves },
      { kind: 'keys', part: 'mRNA', within: opened, keys: [{ at: 0.58, pos: zero }, { at: 0.78, pos: step }] },
      { kind: 'keys', part: 'Peptidyl transferase centre', glow: 1.2, keys: [{ at: 0.38, color: [1, 0.85, 0.2], tint: 0 }, { at: 0.44, color: [1, 0.85, 0.2], tint: 1 }, { at: 0.52, color: [1, 0.85, 0.2], tint: 1 }, { at: 0.58, color: [1, 0.85, 0.2], tint: 0 }] },
    ];
  };
  const here: [Vec3, Vec3] = [[-12, -11, -2], [8, 11, 12]];
  return {
    kind: 'schematic', seconds: 1 / E.RATE, shown: E.SHOWN, loop: false, span: 'Adding one amino acid', units: { per: U, origin: [0, lift, 0] }, tracks,
    note: 'The shapes are measured: the tRNAs, the mRNA and the catalytic centre of one human ribosome (PDB 9SPI), in its opened copy. The stepping is a diagram: each tRNA is carried as a rigid body from the site it was found in to the next, and no structure of the states in between is shown. The amino acids, the growing chain and the elongation factors are not in the data and are not drawn.',
    scale: `The rate is measured: ${E.RATE} amino acids a second in mouse embryonic stem cells, ${E.RATE_HUMAN[0]} to ${E.RATE_HUMAN[1]} in a human cell line. How that time is shared between the steps is not shown to scale.`,
    phases: [
      { at: 0, name: 'The A site is empty', frame: here,
        text: 'The ribosome stands with the growing chain on the tRNA in the P site, and the next codon of the mRNA exposed in the empty A site. The tRNA of the round before is still in the E site. (The opened copy below is the one that moves; the whole ribosome above stays as it was solved.)' },
      { at: 0.15, name: 'A charged tRNA arrives at the A site', frame: here,
        text: 'A tRNA carrying its amino acid is brought in by an elongation factor with GTP (eEF1A; EF-Tu in bacteria). Its anticodon is tried against the codon in the A site, on the small subunit. If they match, the GTP is split, the factor leaves, and the acceptor end swings into the large subunit. The spent tRNA leaves the E site.' },
      { at: 0.4, name: 'The peptide bond forms', frame: here,
        text: 'In the peptidyl transferase centre the amino group of the new amino acid attacks the bond that holds the chain to the P-site tRNA. The whole chain passes to the A-site tRNA, one residue longer. The catalyst is the rRNA of the large subunit, not a protein (a ribozyme), and the energy comes from the bond made with ATP when the tRNA was charged.' },
      { at: 0.58, name: 'Translocation', frame: here,
        text: `A second factor with GTP (eEF2; EF-G in bacteria) moves the ribosome one codon, three nucleotides, toward the 3′ end of the mRNA (about ${E.CODON_STEP.toFixed(1)} nm along the mRNA in this structure). The tRNA with the chain goes from the A site to the P site, the empty tRNA from the P site to the E site, and the mRNA moves with their anticodons.` },
      { at: 0.82, name: 'The E-site tRNA leaves', frame: here,
        text: 'The empty tRNA leaves from the E site, to be charged with its amino acid again by its aminoacyl-tRNA synthetase. The A site is empty over the next codon, and the round begins again. Each round costs about four high-energy phosphate bonds: two to charge the tRNA and one GTP each for delivery and translocation.' },
    ],
  };
}

export const scene: MicroScene = {
  key: 'ribosome', title: 'Ribosomes and translation', view: [0.2, 0.08, 1], build: ribosome, motion: elongation(),
  names: ["Small subunit rRNA (18S)", "Small subunit proteins (40S)", "Large subunit rRNA (28S)", "5.8S and 5S rRNA", "Large subunit proteins (60S)", "Peptidyl transferase centre", "mRNA", "tRNA in the A site", "tRNA in the P site", "tRNA in the E site", "Anticodon", "Acceptor end of tRNA (3′ CCA)", "Free tRNA (yeast phenylalanine)", "Bacterial small subunit (30S)", "Bacterial large subunit (50S)"],
  of: () => false,
  blurb: 'A real human ribosome from its atomic structure, whole and opened: the RNA and the proteins of its two subunits, the mRNA, tRNAs in the A, P and E sites and the RNA that joins the amino acids, with a bacterial ribosome and a free tRNA beside it at the same scale.',
};
