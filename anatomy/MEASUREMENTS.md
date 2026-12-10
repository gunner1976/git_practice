# Measurements under the microscope

Written by `web/scripts/sizes.mjs` from the comments on the constants at the top of each scene in `web/src/micro/`. Do not edit by hand.

The scenes are built from published numbers, not from models or images. Every size is a named constant. Its status is one of:

- **measured**: a source was found that gives this value, or a range it lies in; the row names it (618 sizes). Where the source is an animal, was seen only in a search-result snippet, or covers only some of the numbers on the row, the row says so. The look-ups were done by automated searches, each size once and those hard to find up to three times; two of them (the retinal layers and the spinal roots) were re-read independently. They have not been reviewed by an anatomist
- **reference**: the usual value of textbooks; no source was found for it in up to three searches (4 sizes)
- **choice**: not a fact about the body: the scale, how much is drawn, or by how much a part is drawn too large, which the app also says (161)

Units are micrometres unless the scene says otherwise (the synapse, sarcomere, cell membrane, DNA, protein, electron transport chain and chemistry scenes are in nanometres; the lymph node, spinal cord, uterus lining, the embryo at four to eight weeks and the fetus in millimetres).

## Cell

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 6000 times life size | `U: 6e-3` |  | choice |
| the cell, across | `CELL: 20` | HeLa about 20 um diameter when confluent (about 40 um when spread thin); volume 500-4000 um3 (Milo and Phillips, Cell Biology by the Numbers: How big is a human cell; https://book.bionumbers.org/how-big-is-a-human-cell/) | measured |
| nucleus, nucleolus, a nuclear pore | `NUCLEUS: 6, NUCLEOLUS: 1.5, PORE: 0.12` | nucleus 7.5 um, range 5-10 um; nucleoli 0.5-5.0 um; nuclear pore complex outer diameter about 120 nm (BioNumbers 100440 (nucleus, Roskams and Rodgers LabRef); BioNumbers 107498 (nucleoli); Hoelz, Glavy and Beck 2016 Nat Struct Mol Biol (PMC5156573); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=100440). Nucleolus range seen only in a search-result snippet of BioNumbers 107498 (generic eukaryote, wide range) | measured |
| mitochondrion: width and length | `MITO: [0.6, 2.0]` | length roughly 2 um, diameter roughly 1 um (textbook depiction); other texts 0.5-1 um wide, 1-5 um long (Milo and Phillips, Cell Biology by the Numbers: How big are mitochondria; https://book.bionumbers.org/how-big-are-mitochondria/). Width 0.6 is below the 1 um in this source but inside the 0.5-1 um width given by Open University OpenLearn and a PMC review (those two seen as search snippets only) | measured |
| lysosome and peroxisome | `LYSOSOME: 0.5, PEROXISOME: 0.3` | lysosome about 0.5 um; peroxisome 0.5 um (histology text), most peroxisomes 0.1-0.2 um (review) (Jennings and Premanandan, Veterinary Histology 1.7 Degradation Organelles (LibreTexts); BioNumbers 113108 (Michels et al.); https://med.libretexts.org/Bookshelves/Veterinary_Medicine/Veterinary_Histology_(Jennings_and_Premanandan)/01%3A_The_Cell/1.07%3A_Degradation_Organelles). NIGMS gives lysosomes 50-3000 nm (snippet) | measured |
| Golgi: a stack of about five cisternae about 1 um across | `GOLGI: 1.2` | 4-8 cisternae per stack in mammalian cells; tomogram of about 1 x 1 x 4 um holds two stacks of seven cisternae (Ladinsky et al. 1999 J Cell Biol (PMC2150572); cisternae count from NCBI Bookshelf NBK6268 (snippet); https://pmc.ncbi.nlm.nih.gov/articles/PMC2150572/). Animal: rat (NRK kidney cell line) | measured |
| ribosome | `RIBOSOME: 0.03` | eukaryotic ribosomes 25-30 nm in diameter (prokaryotic 20 nm) (Martin-Villanueva et al. 2024 Biomolecules (PMC11274626); https://pmc.ncbi.nlm.nih.gov/articles/PMC11274626/). StatPearls NBK563126 gives the same 25-30 nm (snippet) | measured |
| centriole: width and length | `CENTRIOLE: [0.2, 0.5]` | diameter about 200-220 nm; length 150 nm (fly embryo) to 500 nm (human somatic cells) (J Cell Biol 2018;217:823, Building the right centriole for each cell type; https://rupress.org/jcb/article/217/3/823/39074/Building-the-right-centriole-for-each-cell-type). Figures seen in the search-result snippet of this page, page itself not opened | measured |
| microtubule and actin filament, across | `MT: 0.025, ACTIN: 0.007` | microtubules 20-25 nm; actin microfilaments 5-7 nm (SynapseWeb (Harris lab, Univ. Texas): Relative sizes of cellular ultrastructural elements; https://synapseweb.clm.utexas.edu/8-how-small-it) | measured |

## A real cell: a slice of a human cell

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 60,000 times life size | `U: 0.06` |  | choice |
| the slab: long, thick; the height of the cell at its nuclear end and at its far end | `SLAB: [12, 2.1, 5.6, 1.7] as number[]` | 12.0 and 2.1 um; 5.6 and 1.7 um (our measurement of the OpenOrganelle data set jrc_hela-2; https://doi.org/10.25378/janelia.13108343) | measured |
| the whole nucleus: long, wide, high; and the field that was imaged | `NUCLEUS: [21.7, 13.7, 4.8, 48, 33] as number[]` | 21.7 by 13.7 by 4.8 um; 48 by 33 um, which the cell overlaps on three sides; two corners hold parts of neighbouring cells (our measurement of the same data set, at 64 nm) | measured |
| nuclear pores: on the whole nucleus, for each square micrometre of envelope, in the slab; one across | `PORES: [2749, 4.9, 157, 0.12] as number[]` | 2,749; 4.9; 157; about 0.11 to 0.16 um as labelled (our measurement of the same data set; the textbook figure for a pore complex is about 0.12 um) | measured |
| nucleoli: large ones in this nucleus, and their share of its volume; dense chromatin's share | `NUCLEOLI: [3, 0.09, 0.18] as number[]` | 3 (of 27, 19 and 13 cubic um), 9%; 18% (our measurement of the same data set) | measured |
| endoplasmic reticulum in the slab: share of the cytoplasm's volume, and its membrane area | `ER: [0.088, 235, 52] as number[]` | 8.8%; 235 square um in 52 cubic um of cytoplasm (our measurement of the same data set, at 16 nm) | measured |
| Golgi apparatus: its volume in the slab, in the whole cell, and how far it is spread | `GOLGI: [2.0, 7.1, 14] as number[]` | 2.0 and 7.1 cubic um; over 14 um, beneath and beside the nucleus (our measurement of the same data set) | measured |
| mitochondria: in the slab, in the whole field, their width, their share of the slab's cytoplasm | `MITO: [16, 421, 0.35, 0.052] as number[]` | 16 (8 of them cut by the faces of the slab); 421; 0.32 to 0.38 um; 5.2% (our measurement of the same data set) | measured |
| number in the slab and usual width (the ball of equal volume) of endosomes, lysosomes, lipid droplets and vesicles | `BAGS: [273, 155, 96, 171, 12, 178, 3677, 52] as number[]` | 273 at 155 nm; 96 at 171 nm; 12 at 178 nm; 3,677 at 52 nm (our measurement of the same data set) | measured |
| microtubules: their total length in the slab and their width | `MT: [139, 23] as number[]` | 139 um in 195 labelled pieces; 23 nm across (our measurement of the same data set, at 8 nm; the textbook figure is 25 nm) | measured |
| added to the radius of every microtubule so that it can be seen (um). A drawing choice | `MT_THICKER: 0.012` |  | choice |
| a centriole as labelled: long and across; the two centres apart | `CENTRIOLE: [0.59, 0.4, 0.5] as number[]` | 0.59 by about 0.4 um; 0.5 um (our measurement of the same data set) | measured |
| ribosomes: in the whole slab, for each cubic micrometre of cytoplasm; in the small window where they are drawn: free, bound; the ball the data set draws for each | `RIBO: [111777, 2100, 355, 378, 23.5] as number[]` | 111,777; about 2,100; 355 and 378 (231 on the endoplasmic reticulum, 147 on the nuclear envelope); 23.5 nm (our measurement of the same data set, at 4 nm) | measured |
| how far the overview of the whole nucleus is lifted above the slab (um). A drawing choice | `LIFT: 8` |  | choice |

## Cell membrane

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 12 million times life size | `U: 0.012` |  | choice |
| thickness of the bilayer, head to head | `THICK: 4.2` | phosphate-to-phosphate 42.5 A apical plasma membrane, 35.6 A basolateral, 37.5 A ER; pure POPC head-to-head 3.70 nm; textbook about 4 nm with 3 nm hydrophobic (Mitra et al. 2004 PNAS 101:4083 (PMC384699); Grote and Lyubartsev 2020 J Phys Chem B Table 4 (PMC7584372); Cell Biology by the Numbers; https://pmc.ncbi.nlm.nih.gov/articles/PMC384699). Borderline, at the top of the range. Animal: rat hepatocyte membranes (Mitra, snippet only) | measured |
| area of membrane taken by one lipid | `AREA: 0.65` | area per lipid POPC 0.643 nm2 at 303 K, DPPC 0.631 nm2 at 323 K, DMPC 0.599 nm2 (experiment) (Grote and Lyubartsev 2020 J Phys Chem B (PMC7584372), experimental column after Kucerka et al; https://pmc.ncbi.nlm.nih.gov/articles/PMC7584372/) | measured |
| share of the lipid molecules that are cholesterol | `CHOLESTEROL: 0.33` | about 30-40% of the lipids of a plasma membrane (BioNumbers 113404, after Lange et al. 1989, cultured human fibroblasts; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=113404) | measured |
| concentrations in mmol per litre: outside and inside | `NA: [145, 12], K: [4, 140]` | Na+ 145 mM outside, 12 mM inside; K+ 4 mM outside, 155 mM inside (OpenStax Biology 2e, Table 35.1 Ion Concentration Inside and Outside Neurons; https://openstax.org/books/biology-2e/pages/35-2-how-neurons-communicate). K inside is 155 in OpenStax against 140 in the model (10% apart; 140 is the figure in other texts, seen as snippets) | measured |
| ionic radii | `ION: [0.1, 0.14]` | K+ 1.33 A, Na+ 0.95 A (Pauling-type radii); alternatively K+ 138 pm, Na+ 102 pm (Stony Brook Neurotext: Ion Channel Permeation and Selectivity; MIT OCW 5.111 lecture notes; https://neurotext.library.stonybrook.edu/C4/C4_3/C4_3.html). Seen in search-result snippets, pages not opened | measured |
| how many times too large the ions are drawn | `ION_DRAWN: 2.5` |  | choice |
| depth of fluid drawn on each side | `FLUID: 6` |  | choice |
| where each real protein stands in the patch (x, z): a choice | `PLACE_DRAWN: { channel: [-15, -6], glyco: [-7, 7], pump: [5, -7], receptor: [15, 6] } as Record<string, [number, number]>` |  | choice |
| where each protein crosses the membrane: circles (x, z, radius) from its own middle that are left free of lipid | `HOLES: { channel: [[1.95, 1.11, 3.05], [1.15, -1.97, 3.03], [-1.93, -1.18, 3.03], [-1.13, 1.91, 3.04]], glyco: [[-5.89, 0.31, 0.91], [-2.7, 0.18, 2.59], [5.89, -0.3, 0.9], [2.7, -0.18, 2.59]], pump: [[0.51, -0.05, 2.28], [1.19, 2.35, 2.18], [1.49, -2.27, 0.59]], receptor: [[-0.35, -0.08, 1.82]] } as Record<string, [number, number, number][]>` | from the atoms within 1.6 nm of the mid-plane (our measurement of the coordinates of PDB 7SSX, 7UZ3, 7E20 and 9IJE) | measured |
| how far each protein reaches above and below the middle of the membrane, and how wide it is there | `REACH: { channel: [2.6, -7.8, 3.2, 5.0], glyco: [3.8, -3.4, 5.6, 6.3], pump: [6.7, -9.9, 3.5, 5.1], receptor: [2.9, -8.2, 1.7, 5.3] } as Record<string, [number, number, number, number]>` | (our measurement of the coordinates of PDB 7SSX, 7UZ3, 7E20 and 9IJE) | measured |
| the actin filament: rise from one subunit to the next, turn between them (degrees), and width | `ACTIN_HELIX: [2.75, 166.6, 7.8]` | 2.75 nm, 166.6 degrees and 7.8 nm across its atoms in human beta-actin (our measurement of the coordinates of PDB 9QEW; https://www.rcsb.org/structure/9QEW) | measured |
| a cholesterol molecule, end to end | `CHOLESTEROL_LONG: 1.6` | 1.6 nm, as bound to band 3 in a human red cell membrane (our measurement of the coordinates of PDB 7UZ3; https://www.rcsb.org/structure/7UZ3) | measured |

## Glycolysis and the citric acid cycle

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 55 million times life size | `U: 0.055` |  | choice |
| a carbon-carbon single bond as it is in these molecules | `BOND: 0.152` | mean 0.152 nm over the twelve molecules that have one, 0.144 to 0.156 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| glucose, across its ring and its side group | `GLUCOSE: [0.63, 0.44]` | 0.63 by 0.44 nm between atom centres (alpha-D-glucopyranose, the reducing-end glucose unit of the maltose in PDB entry 1ANF; our measurement) | measured |
| acetyl-CoA, its length and its width as it is folded here | `ACETYL_COA: [1.92, 1.04]` | 1.92 by 1.04 nm between atom centres (as found bound to citrate synthase in PDB entry 4CSC; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| carbon to oxygen in carbon dioxide, as it is in the structure the molecule is taken from | `CO: 0.122` | 0.122 nm for both bonds, and 180 degrees between them (the carbon dioxide in the active site of human carbonic anhydrase II, PDB entry 3D92, X-ray, 1.1 Å; our measurement; https://www.rcsb.org/structure/3D92). The value for the free gas is 116.3 pm (Wikipedia, Carbon dioxide; https://en.wikipedia.org/wiki/Carbon_dioxide) | measured |

## Making ATP: the electron transport chain

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 6 million times life size | `U: 0.006` |  | choice |
| the membrane, between the head groups of its two layers | `MEMBRANE: 3.6` | 3.6 +/- 0.07 nm head group to head group in the inner membrane (cryo-electron tomography, mouse cells); with its proteins the membrane is 6-8 nm thick by electron microscopy, and protein is 60-70% of its mass (Medina et al. 2026 J Cell Biol, Surface Morphometrics (PMC12755900); Iovine et al. 2021 Trends Biochem Sci (PMC11008732); https://pmc.ncbi.nlm.nih.gov/articles/PMC12755900/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC11008732/) | measured |
| complex I: length of its arm in the membrane, and how far its other arm reaches into the matrix from the middle of the membrane | `CI: [19.4, 15.7]` | 19.4 nm and 15.7 nm in human complex I (our measurement of the coordinates of PDB 5XTH; https://www.rcsb.org/structure/5XTH); published as 18-22 nm and about 15 nm | measured |
| complex II: height | `CII: 12.2` | 12.2 nm in human complex II (our measurement of the coordinates of PDB 8GS8; https://www.rcsb.org/structure/8GS8); pig heart 12.5 nm | measured |
| complex III (a pair): height | `CIII: 16.9` | 16.9 nm in the human pair (our measurement of the coordinates of PDB 5XTH); published as 15.1 nm for the crystal structures | measured |
| complex IV: height | `CIV: 12.5` | 12.5 nm in complex IV as it is modelled in the human supercomplex, with bovine chains (our measurement of the coordinates of PDB 5XTH, whose entities 45 to 57 are Bos taurus); bovine crystal structures 11-12 nm | measured |
| cytochrome c | `CYTC: 3.5` | 3.8 by 3.1 by 3.5 nm, human, 104 amino acids (our measurement of the coordinates of PDB 3ZCF; https://www.rcsb.org/structure/3ZCF) | measured |
| ATP synthase: its head across, and its whole height | `SYNTHASE: [11.9, 23.5]` | 11.9 nm and 23.5 nm in human ATP synthase (our measurement of the coordinates of PDB 8H9S; https://www.rcsb.org/structure/8H9S) | measured |
| subunits in the ring that the protons turn | `RING: 8` | 8 in human ATP synthase (PDB 8H9S, chains 1 to 8) | measured |
| protein chains in the structures of complex I, each half of complex III, complex IV and ATP synthase | `COUNT: [45, 11, 13, 28]` | 45, 11, 13 and 28 (PDB 5XTH and 8H9S; complex IV has 14 in other structures) | measured |
| protons drawn. At pH 7 this volume would hold less than one free proton: they are drawn to show the direction of flow | `PROTONS_DRAWN: 70` |  | choice |
| the strip of membrane drawn: from, to along it, and from, to across it (set by where the structures stand) | `STRIP_DRAWN: [-29, 36.5, -11.5, 13.5]` |  | choice |

## Making glucose: gluconeogenesis

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 55 million times life size | `U: 0.055` |  | choice |
| a carbon-carbon single bond as it is in these molecules | `BOND: 0.152` | mean 0.152 nm over the twelve molecules, 0.144 to 0.156 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| glucose, across its ring and its side group | `GLUCOSE: [0.63, 0.44]` | 0.63 by 0.44 nm between atom centres (alpha-D-glucopyranose as found in PDB entry 1ANF; our measurement) | measured |

## Glycogen: storing and releasing glucose

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 55 million times life size | `U: 0.055` |  | choice |
| a carbon-carbon single bond as it is in these molecules | `BOND: 0.153` | mean 0.153 nm over the six small molecules that have one, 0.150 to 0.158 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| glucose, across its ring and its side group | `GLUCOSE: [0.63, 0.44]` | 0.63 by 0.44 nm between atom centres (alpha-D-glucopyranose as found in PDB entry 1ANF; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| the piece of glycogen shown: its glucoses, how many are joined alpha-1,4 in a row, and how many alpha-1,6 branch points it has | `PIECE: { glucoses: 6, row: 5, branches: 1 }` | 6 glucoses (67 atoms without hydrogens); residues 1 to 5 joined C1 to O4, residue 6 joined C1 to O6 of residue 3; every link alpha, 0.143 to 0.145 nm (our measurement of the coordinates of PDB 3L2L, chain C, agreeing with the entry's own record of its branched entity 3; https://www.rcsb.org/structure/3L2L) | measured |
| the piece, between atom centres, and what each glucose adds to the length of a chain (from one linking oxygen to the next along the row of five) | `PIECE_SIZE: [1.85, 1.21], STEP: 0.45` | 1.85 by 1.21 nm; 0.45 nm a glucose, 0.42 to 0.47 (our measurement of the coordinates of PDB 3L2L; https://www.rcsb.org/structure/3L2L) | measured |

## The pentose phosphate pathway: NADPH and ribose

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 55 million times life size | `U: 0.055` |  | choice |
| a carbon-carbon single bond as it is in these molecules | `BOND: 0.152` | mean 0.152 nm over the eleven molecules that have one, 0.145 to 0.156 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| glucose 6-phosphate, along its length and across its ring | `G6P: [0.9, 0.43]` | 0.90 by 0.43 nm between atom centres (6-O-phosphono-alpha-D-glucopyranose as found in PDB entry 2HO7; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| NADPH, as folded when bound to its protein | `NADPH: [1.29, 1.0]` | 1.29 by 1.00 nm between atom centres (as found in PDB entry 1DGF; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |

## Burning fat: beta-oxidation

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 55 million times life size | `U: 0.055` |  | choice |
| a carbon-carbon single bond as it is in these molecules | `BOND: 0.152` | mean 0.152 nm over the 217 such bonds of the sixteen molecules, 0.149 to 0.154 by molecule (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| palmitate, bent as it lies in the protein it was crystallized with | `PALMITATE: [1.44, 0.56]` | 1.44 by 0.56 nm between atom centres (palmitic acid as found in PDB entry 1LIE; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| carbons in the fatty acid shown (palmitate) | `CARBONS: 16` | 16 (C16:0); most common saturated fatty acid in animals; 21-30% of human depot fat (Wikipedia, Palmitic acid; https://en.wikipedia.org/wiki/Palmitic_acid) | measured |

## Making fat: fatty acid synthesis

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 55 million times life size | `U: 0.055` |  | choice |
| a carbon-carbon single bond as it is in these molecules | `BOND: 0.152` | mean 0.152 nm over the 145 such bonds of the eleven molecules, 0.149 to 0.154 by molecule (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| palmitate, bent as it lies in the protein it was crystallized with | `PALMITATE: [1.44, 0.56]` | 1.44 by 0.56 nm between atom centres (palmitic acid as found in PDB entry 1LIE; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| fatty acid synthase, the dimer: across, tall, thick | `FAS: [20.0, 17.0, 8.5]` | 20.0 by 17.0 by 8.5 nm between atom centres, along its three principal directions (our measurement of the coordinates of PDB 2VZ8; https://www.rcsb.org/structure/2VZ8) | measured |
| residues of each chain that the crystal shows, of 2512 | `FAS_SEEN: [1962, 2004], FAS_CHAIN: 2512` | 1962 and 2004 alpha carbons (our count in PDB 2VZ8) | measured |
| where the enzyme is set, in the nanometres of the diagram: to the right of the molecules, level with the chain building | `FAS_AT: [13.9, 0.6]` |  | choice |

## Making cholesterol: the mevalonate pathway

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 55 million times life size | `U: 0.055` |  | choice |
| a carbon-carbon single bond as it is in these molecules | `BOND: 0.154` | mean 0.154 nm over 196 bonds in eleven molecules, 0.147 to 0.155 by molecule (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| cholesterol, along its rings and tail, and across | `CHOLESTEROL: [1.74, 0.44]` | 1.74 by 0.44 nm between atom centres (cholesterol as found in PDB entry 1LRI; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| the catalytic part of HMG-CoA reductase, four chains together | `REDUCTASE: [11.5, 8.2, 7.3]` | 11.5 by 8.2 by 7.3 nm between atom centres, along its three principal directions (our measurement of the coordinates of PDB 1HW9; https://www.rcsb.org/structure/1HW9) | measured |
| where the enzyme is set, in the nanometres of the diagram: to the right of the molecules, level with the step it carries out | `REDUCTASE_AT: [9.45, -1.9]` |  | choice |

## Amino acids and the urea cycle

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 65 million times life size | `U: 0.065` |  | choice |
| a carbon-carbon single bond as it is in these molecules | `BOND: 0.152` | mean 0.152 nm over the 36 such bonds of the ten molecules that have one; the means of the molecules run from 0.144 to 0.153 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| urea, across its two nitrogens and along the line of its carbon and oxygen | `UREA: [0.23, 0.2]` | 0.23 by 0.20 nm between atom centres (urea as found in PDB entry 1BV3; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| argininosuccinate, the largest molecule here, along its longest direction and across | `ARGININOSUCCINATE: [1.29, 0.38]` | 1.29 by 0.38 nm between atom centres (argininosuccinate as found in PDB entry 9GGJ; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |

## Making amino acids

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 65 million times life size | `U: 0.065` |  | choice |
| a carbon-carbon single bond as it is in these molecules | `BOND: 0.15` | mean 0.150 nm over the 42 such bonds of the thirteen molecules; the means of the molecules run from 0.144 to 0.154 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| glycine, the smallest amino acid, along its longest direction and across | `GLYCINE: [0.33, 0.2]` | 0.33 by 0.20 nm between atom centres (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| tyrosine, the longest molecule here, along its longest direction and across | `TYROSINE: [0.88, 0.29]` | 0.88 by 0.29 nm between atom centres (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |

## Nucleotides: the bases and ATP

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 80 million times life size | `U: 0.08` |  | choice |
| the two hydrogen bonds of the adenine-thymine pair, each from the heavy atom that gives the hydrogen to the one that accepts it: N6 of adenine to O4 of thymine, then N3 of thymine to N1 of adenine | `HBOND_AT: [0.314, 0.282]` | 0.314 and 0.282 nm (thymine 8 of strand A with adenine 5 of strand B of the B-DNA dodecamer of PDB entry 1FQ2, X-ray, 1.2 Å; our measurement of the entry's coordinates; https://www.rcsb.org/structure/1FQ2) | measured |
| the three hydrogen bonds of the guanine-cytosine pair, | `HBOND_GC: [0.295, 0.296, 0.3]` | the same way: N4 of cytosine to O6 of guanine, N1 of guanine to N3 of cytosine, N2 of guanine to O2 of cytosine. measured: 0.295, 0.296 and 0.300 nm (cytosine 9 of strand A with guanine 4 of strand B of PDB entry 1FQ2, X-ray, 1.2 Å; our measurement of the entry's coordinates; https://www.rcsb.org/structure/1FQ2) | measured |
| across a base pair, from carbon 1′ of one sugar to carbon 1′ of the other: the A-T pair, then the G-C pair | `C1_C1: [1.063, 1.083]` | 1.063 and 1.083 nm (the same two pairs of PDB entry 1FQ2; our measurement of the entry's coordinates; https://www.rcsb.org/structure/1FQ2) | measured |
| the angle between the planes of the two bases of a pair (a real pair is not flat: its bases are twisted like a propeller and folded a little like a book, and this angle is both together): the A-T pair, then the G-C pair | `PROPELLER: [13.5, 14.2]` | 13.5 and 14.2 degrees (the same two pairs of PDB entry 1FQ2; our measurement of the entry's coordinates; https://www.rcsb.org/structure/1FQ2) | measured |
| a bond in the ring of a base | `RING: 0.138` | mean 0.138 nm over the 32 ring bonds of the four bases of the two pairs (PDB entry 1FQ2; our measurement of the entry's coordinates, in which bond lengths were held near standard values during refinement; https://www.rcsb.org/structure/1FQ2) | measured |
| a bond in the sugar ring | `SUGAR: 0.149` | mean 0.149 nm over the 20 ring bonds of the four deoxyriboses of the two pairs, three C-C and two C-O in each (PDB entry 1FQ2; our measurement of the entry's coordinates, in which bond lengths were held near standard values during refinement; https://www.rcsb.org/structure/1FQ2) | measured |
| ATP, along its longest direction and across, in the shape it has here | `ATP: [1.3, 0.73]` | 1.30 by 0.73 nm between atom centres (ATP as found bound to a protein in PDB entry 1B0U; our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |

## Making nucleotides: purines, pyrimidines and salvage

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 60 million times life size | `U: 0.06` |  | choice |
| a carbon-carbon single bond as it is in these molecules | `BOND: 0.15` | mean 0.150 nm over the 46 such bonds of the twelve molecules that have one; the means of the molecules run from 0.141 to 0.153 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| PRPP, from end to end and across | `PRPP: [1.17, 0.5]` | 1.17 by 0.50 nm between atom centres, as found in PDB entry 1TC2 (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |
| hypoxanthine, a purine base alone (two rings and one oxygen), along its longest direction and across | `PURINE: [0.44, 0.39]` | 0.44 by 0.39 nm between atom centres, as found in PDB entry 1A9T (our measurement of the dictionary's experimental coordinates; https://www.wwpdb.org/data/ccd) | measured |

## DNA and nucleosomes

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 25 million times life size | `U: 0.025` |  | choice |
| the double helix: width, rise for each base pair, base pairs in one turn | `WIDTH: 2, RISE: 0.34, PER_TURN: 10.5` | diameter 2 nm; 0.34 nm between base pairs; 10 bp per turn (OpenStax); 10.4 +/- 0.1 bp per turn in solution (Wang 1979) (OpenStax Biology 2e sec. 14.2; Wang JC, PNAS 1979;76:200 (abstract); https://openstax.org/books/biology-2e/pages/14-2-dna-structure-and-sequencing ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=284332&rettype=abstract&retmode=text) | measured |
| a nucleosome: across and thick; base pairs wound on it, and turns | `NUCLEOSOME: [11, 5.5], WOUND: 147, TURNS: 1.65` | disc about 5.5 nm in height and 11 nm in diameter, 147 bp, about 1 3/4 left-handed turns (Cutter and Hayes); 147 bp in 1.65 turns (Zhu 2018) (Cutter AR, Hayes JJ, FEBS Lett 2015 (PMC4598263); Zhu F et al., Nature 2018 (PMC6173309); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=4598263&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6173309&rettype=xml) | measured |
| linker DNA between nucleosomes | `LINKER: 40` | linker section of variable length (20-80 bp); human HeLa repeat 183-188 bp, i.e. linkers of 36-41 bp (Kinner A et al., Nucleic Acids Res 2008 (PMC2553572); Bass MV et al., J Biol Chem 2019 (PMC6422092); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=2553572&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6422092&rettype=xml). The 36- and 41-bp linkers are in the fetched Bass abstract; their attribution to HeLa repeat lengths was seen in a search snippet only | measured |
| share of base pairs that are G-C | `GC: 0.41` | genomic GC content 40.9% (40.87-40.91% by sex) (Piovesan A et al., BMC Res Notes 2019;12:106 (PMC6391780); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6391780&rettype=xml) | measured |
| base pairs in the piece of DNA shown, and the rise for each pair | `SHOWN: 197, RISE_HERE: 0.338` | in it. measured: 197 base pairs; 0.338 nm a pair along its straight ends; 2.1 nm between phosphorus atoms across the helix (our measurement of the coordinates of PDB 7K5X; https://www.rcsb.org/structure/7K5X) | measured |
| the wound part as it is in the structure, between atom centres: across and thick | `DISC_HERE: [11.0, 5.1]` | 11.0 nm (10.4 to 11.5, by the direction it is measured in) and 5.1 nm (our measurement of the coordinates of PDB 7K5X) | measured |
| share of G-C pairs in the piece shown, a laboratory sequence that holds a nucleosome firmly | `GC_HERE: 0.59` | 59% (PDB 7K5X, chain I) | measured |

## Protein structure: haemoglobin

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 30 million times life size | `U: 0.03` |  | choice |
| distance from one amino acid to the next along a stretched chain | `RESIDUE: 0.38` | mean distance between consecutive alpha carbons 3.80 A, standard deviation 0.05 A (trans peptides; cis about 2.9 A) (Huang et al. 2011 J Struct Funct Genomics, "Statistical Measures on Residue-Level Protein Structural Properties" (PMC3134574); https://pmc.ncbi.nlm.nih.gov/articles/PMC3134574/) | measured |
| alpha helix: residues in a turn, rise for each residue, radius to the alpha carbons | `HELIX: [3.65, 0.151, 0.229]` | 3.65, 0.151 nm and 0.229 nm in helix E of the beta chain of human haemoglobin (our measurement of the coordinates of PDB 2HHB; https://www.rcsb.org/structure/2HHB); the textbook values are 3.6, 0.15 and 0.23 | measured |
| beta sheet: rise for each residue, and distance between neighbouring strands | `SHEET: [0.331, 0.48]` | 0.331 nm and 0.48 nm in a four-stranded sheet of human transthyretin (our measurement of the coordinates of PDB 1F41; https://www.rcsb.org/structure/1F41) | measured |
| a hydrogen bond of the backbone, from oxygen to nitrogen | `HBOND: 0.29` | mean 0.298 nm in the helix (15 bonds) and 0.288 nm between the strands (20 bonds) (our measurement of the coordinates of PDB 2HHB and 1F41) | measured |
| one globin chain, folded | `GLOBIN: [4.8, 4.3, 2.8]` | 4.8 by 4.3 by 2.8 nm between atom centres, the beta chain of human haemoglobin (our measurement of the coordinates of PDB 2HHB); myoglobin is given as 4.5 by 3.5 by 2.5 | measured |
| residues and helices in that chain | `FOLD: [146, 8]` | 146 and 8 (PDB 2HHB, chain B; https://www.rcsb.org/structure/2HHB) | measured |
| haemoglobin, four chains | `HB: [6.6, 5.6, 5.4]` | 6.6 by 5.6 by 5.4 nm between atom centres (our measurement of the coordinates of PDB 2HHB); published as 6.4 by 5.5 by 5.0 | measured |
| a haem group, across its ring (between opposite bridging carbons) | `HAEM: 0.7` | 0.69 nm; 1.6 nm with its side chains (our measurement of the coordinates of PDB 2HHB) | measured |

## Ribosomes and translation

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 12 million times life size | `U: 0.012` |  | choice |
| the human ribosome between atom centres: along the line through the middles of its two subunits, along the row of its three tRNAs, and the third way; then the greatest distance between two of its atoms | `HUMAN: [30.6, 23.0, 25.6, 31.4]` | 30.6 x 23.0 x 25.6 nm; 31.4 nm (our measurement of the coordinates of PDB 9SPI; https://www.rcsb.org/structure/9SPI). Published as 25-30 nm in diameter for eukaryotic ribosomes and 20 nm for prokaryotic ones (Martin-Villanueva et al. 2024 Biomolecules 14:882; https://pmc.ncbi.nlm.nih.gov/articles/PMC11274626/) | measured |
| the bacterial ribosome, | `BACTERIAL: [25.6, 22.2, 22.4, 27.9]` | the same way. measured: 25.6 x 22.2 x 22.4 nm; 27.9 nm (our measurement of the coordinates of PDB 7K00; https://www.rcsb.org/structure/7K00) | measured |
| the four human rRNAs (18S, 28S, 5.8S, 5S): nucleotides in each, and how many of them have coordinates | `RRNA: [1869, 5069, 156, 120], RRNA_SEEN: [1562, 3413, 149, 119]` | 1,869, 5,069, 156 and 120 in the sequences of the entry; 1,562, 3,413, 149 and 119 with coordinates (our count in PDB 9SPI; sequences as recorded at https://data.rcsb.org/rest/v1/core/entry/9SPI) | measured |
| proteins of the small and of the large subunit: in a human ribosome, and in the entry | `PROTEINS: [33, 47], PROTEINS_SEEN: [33, 42]` | 33 and 47 ("the small r-subunit or 40S is composed of a single 18S rRNA and 33 different r-proteins; ... 60S contains three rRNAs ... and 46 (47 in humans) r-proteins", Martin-Villanueva et al. 2024 Biomolecules 14:882; https://pmc.ncbi.nlm.nih.gov/articles/PMC11274626/ ; the human names counted in Tables 1 and 2 of Ban et al. 2014 Curr Opin Struct Biol 24:165; https://pmc.ncbi.nlm.nih.gov/articles/PMC4358319/); 33 and 42 chains in the entry, which lacks uL1 (L10A), uL10 (P0), uL11 (L12), P1 and P2 (our count in PDB 9SPI) | measured |
| weights in kDa, from the full sequences of the chains: human rRNA, human proteins, the small and the large subunit | `WEIGHT: [2333, 1456, 1231, 2558]` | 2,333 and 1,456; 1,231 and 2,558 (our sums of the formula weights of the entities of PDB 9SPI, read through https://data.rcsb.org/graphql ; three of the protein sequences include a ubiquitin-like part that the cell cuts off) | measured |
| share of rRNA in the weight of rRNA and protein together: human whole, human small subunit, human large subunit, bacterial whole | `RNA_SHARE: [0.62, 0.49, 0.68, 0.69]` | 62%, 49%, 68% and 69% from the full sequences (our sums of the entity weights of PDB 9SPI and 7K00); 58%, 50%, 63% and 70% counting only the atoms that have coordinates (our measurement of the same entries, hydrogen not counted) | measured |
| the bacterial ribosome of the entry: rRNA and protein in kDa, and the proteins in its small and large subunit | `BACTERIAL_WEIGHT: [1481, 660], BACTERIAL_PROTEINS: [20, 29, 21, 33]` | 1,481 and 660; 20 and 29 chains, of the 21 and 33 bacterial names in Tables 1 and 2 of Ban et al. 2014 (our sums and count for PDB 7K00; https://pmc.ncbi.nlm.nih.gov/articles/PMC4358319/) | measured |
| a tRNA from the middle of its anticodon to the end of its last nucleotide (the O3′ atom of A76): free, in the P site and in the A site | `TRNA_SPAN: [7.2, 8.1, 8.5]` | 7.2 nm (our measurement of the coordinates of PDB 1EHZ; https://www.rcsb.org/structure/1EHZ); 8.1 and 8.5 nm (our measurement of PDB 9SPI) | measured |
| the free tRNA: nucleotides, modified ones among them, and its box between atom centres | `TRNA: [76, 14, 7.3, 7.0, 3.0]` | 76, 14, and 7.3 x 7.0 x 3.0 nm (our count and measurement of PDB 1EHZ) | measured |
| the tRNAs on the ribosome: the 3′ ends of the A-site and P-site tRNAs apart, those of the P-site and E-site tRNAs apart, and the middles of neighbouring tRNAs apart | `ENDS: [0.47, 4.8, 3.1, 3.6]` | 0.47 nm, 4.8 nm, and 3.1 and 3.6 nm (our measurement of the coordinates of PDB 9SPI) | measured |
| nucleotides with coordinates in the A-site, P-site and E-site tRNAs and in the mRNA | `SEEN: [73, 72, 54, 75, 7]` | 73, 72, 54 (of 75) and 7 (our count in PDB 9SPI; the E-site tRNA lacks nucleotides 34 to 40, its anticodon loop, among others) | measured |
| the peptidyl transferase centre: nucleotides of 28S rRNA with an atom within 1 nm of the point midway between the 3′ ends of the A-site and P-site tRNAs; rRNA atoms and protein atoms within 1 nm of that point; and the nearest protein atom | `PTC: [14, 123, 0, 1.4]` | 14 nucleotides (298 atoms); 123 and 0; 1.37 nm, an arginine of protein uL16 (our measurement of the coordinates of PDB 9SPI) | measured |
| hydrogen bonds between codon and anticodon, donor to acceptor | `PAIR: [0.29, 0.36]` | 0.29 to 0.31 nm in the four ordinary pairs and in the inosine-cytosine pair of the A site; 0.35 and 0.36 nm in the inosine-uracil pair of the P site (our measurement of the coordinates of PDB 9SPI) | measured |
| nucleotides of mRNA that a ribosome shields | `FOOTPRINT: 28` | ribosome-protected fragments 28 nucleotides long (Ingolia et al. 2009 Science 324:218, in yeast; https://pmc.ncbi.nlm.nih.gov/articles/PMC2746483/) | measured |
| the exit tunnel, traced in the empty space of the structure from the point between the two 3′ ends: its length to where its wall stops, and the usual distance from its middle line to the nearest atom centre | `TUNNEL: [9.8, 0.64]` | 9.8 nm and 0.64 nm; the path passes 28S rRNA, then proteins uL4 and uL22 from 2.6 to 6.2 nm along, then eL39 (our trace in PDB 9SPI, set out in ribosome.py). Published for 20 ribosomes by another method: length 8.88 +- 0.60 nm, mean radius 0.54 +- 0.04 nm (Dao Duc et al. 2019 Nucleic Acids Res 47:4198; https://pmc.ncbi.nlm.nih.gov/articles/PMC6486554/) | measured |
| how far outside the centres of the outermost atoms the smoothed surfaces lie, on average: the ribosomes, and the tRNAs and other small pieces | `SKIN: [0.48, 0.3]` | 0.47 to 0.49 nm, and 0.28 to 0.34 nm (our measurement of the meshes against the atoms they were made from, in ribosome.py) | measured |
| how far each subunit of the opened copy is moved from its place, along the line through the middles of the two subunits (which are 11.6 nm apart in the structure). A drawing choice | `APART_DRAWN: 9` |  | choice |
| where the rows stand: the whole ribosome above the opened copy, the bacterial ribosome and the free tRNA below it (y), and where those two stand along their row (x). A drawing choice | `ROWS_DRAWN: [27, -27], BELOW_DRAWN: [-9, 13.5]` |  | choice |

## Mitosis

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 5000 times life size | `U: 5e-3` |  | choice |
| the cell, across | `CELL: 20` | HeLa: confluent cells compact to a diameter of about 20 um; volume about 2000 um3, range 500-4000 um3 (sphere of 15-20 um) (Milo & Phillips, Cell Biology by the Numbers, How big is a human cell (BNID 100434, 103718, 105877, 105878); http://book.bionumbers.org/how-big-is-a-human-cell/) | measured |
| the nucleus in interphase | `NUCLEUS: 9` | Nuclear diameters typically range between 2 and 10 microns; human fibroblast nucleus roughly 10 micron (Milo & Phillips, Cell Biology by the Numbers, How big are nuclei; http://book.bionumbers.org/how-big-are-nuclei/) | measured |
| a metaphase chromosome: length, and width of one chromatid | `CHROMOSOME: [4, 0.7]` | Largest human metaphase chromatid: cylinder of about 0.6 um diameter and about 7 um length; chromatid diameter 0.6 um. OpenStax figure: condensed chromosome about 1400 nm wide (two chromatids) (Daban 2015, Sci Rep 5:14891 (PMC4597206); OpenStax Biology 2e sec 10.1; https://pmc.ncbi.nlm.nih.gov/articles/PMC4597206) | measured |
| chromosomes drawn; a human cell has 46 | `DRAWN: 8` |  | choice |
| how many times too thick the spindle fibres are drawn (a microtubule is 25 nm) | `FIBRE_DRAWN: 5` |  | choice |
| centrosome | `CENTROSOME: 1` | Centriole pair of two approx 200 by 400 nm barrels; pericentriolar material extends outwards to a diameter of about 1 micron (Fry, Sampson, Shak & Shackleton 2017, F1000Research 6:1622 (PMC5583744); https://pmc.ncbi.nlm.nih.gov/articles/PMC5583744). Search snippet of Schatten 2008 (PMC2386528) also says approximately 1 um in size | measured |

## Mitosis: a real cell dividing

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 7,000 times life size | `U: 0.007` |  | choice |
| how far each moment is moved along its row from the one before (um); the one turn given to the whole series about the microscope's axis so that the division axis is upright (degrees); how far the second row of three is set below the first (um; the file holds the six in one row, and the scene moves the last three down and back so that they fit a tall screen). A drawing choice | `ROW: [26, 15, 54]` |  | choice |
| a voxel in the plane and in depth (um); seconds between stacks; stacks; slices in a stack; the field and the depth covered (um) | `VOXEL: [0.25, 0.75, 90, 40, 31, 64.4, 23.25] as number[]` | 0.2516 by 0.2516 by 0.75 um; 90 s; 40; 31; 64.4 um and 23.25 um (the header of every file, which agrees with the study's own description; Image Data Resource idr0052, Walther et al. 2018; https://doi.org/10.17867/10000123) | measured |
| minutes from the first stack of the six moments shown (stacks 1, 6, 14, 20, 24 and 40) | `TIMES: [0, 7.5, 19.5, 28.5, 34.5, 58.5] as number[]` | 0, 7.5, 19.5, 28.5, 34.5 and 58.5 min (our measurement of Image Data Resource idr0052, cell0004_R0018 of experiment 160515_SMC4gfpz82z68_MitoSys1; https://doi.org/10.17867/10000123) | measured |
| height above the glass (um) at which each of the six cells is cut open: the level of the middle of its chromatin. A drawing choice | `CUT: [7.7, 9.1, 8.8, 9.7, 8.5, 6.1] as number[]` |  | choice |
| the cell seen from above: long, across and high (um) at the start, at 7.5 min, on average while the plate stood, and at the end | `CELL: [37.7, 18.4, 14.3, 22.7, 20.5, 17.3, 21.5, 20.9, 19.0, 46.4, 20.5, 12.8] as number[]` | 37.7 by 18.4 by 14.3; 22.7 by 20.5 by 17.3; 21.5 by 20.9 by at least 19.0 (the mark ends flat at its top); 46.4 by 20.5 by 12.8 (our measurement of the same cell) | measured |
| the cell's volume through the hour (cubic um): mean, least, most; and the ball of that volume across (um) | `VOLUME: [4836, 4576, 5069, 21.0] as number[]` | 4,836; 4,576 to 5,069; 21.0 (our measurement of the same cell, 40 stacks) | measured |
| the marked chromatin region (cubic um): at the start, at 1.5 min, at 7.5 min, on average while the plate stood, at its least after the sets parted (at 31.5 min), at the end | `CHROMATIN: [1425, 1675, 893, 735, 633, 1457] as number[]` | 1,425; 1,675; 893; 735; 633; 1,457 (our measurement of the same cell) | measured |
| the nucleus at the start, and the lump at 7.5 min: the extent holding 95% of the marked voxels along its three main axes (um) | `LUMP: [15.0, 11.8, 8.6, 12.6, 11.5, 9.2] as number[]` | 15.0 by 11.8 by 8.6; 12.6 by 11.5 by 9.2 (our measurement of the same cell) | measured |
| the plate: in the stack shown, wide, high and thick (um); over the six stacks in which it stood, the range of its width and of its thickness; the minutes of the first and last of them | `PLATE: [14.1, 12.7, 4.6, 13.3, 14.3, 4.6, 5.3, 18.0, 25.5] as number[]` | 14.1 by 12.7 by 4.6; 13.3 to 14.3 and 4.6 to 5.3; 18.0 and 25.5 min (our measurement of the same cell; "a plate" is a single mass whose spread along its thin axis is within 15% of the least of the series) | measured |
| the angle, in the plane of the glass, between the line square to the plate at 19.5 min and the mean line along which the two sets part from 28.5 to 34.5 min (degrees) | `SKEW: 11` | 11 (63.8 against 75.2 degrees in the stack; our measurement of the same cell) | measured |
| the two chromatin masses, centre to centre (um), at 28.5, 30.0, 31.5, 34.5 and 58.5 min; the volume of each at 28.5 and at 34.5 min (cubic um) | `APART: [12.1, 14.2, 15.5, 16.8, 22.6, 448, 431, 353, 336] as number[]` | 12.1, 14.2, 15.5, 16.8 and 22.6; 448 and 431; 353 and 336 (our measurement of the same cell) | measured |
| how fast the two masses part (um a minute): from the last plate (25.5 min) to the first stack with two masses (28.5 min); in each of the next three steps of 1.5 min | `SPEED: [4.0, 1.4, 0.9, 0.5] as number[]` | 4.0; 1.4, 0.9 and 0.5 (our measurement of the same cell; the full extent of the chromatin along the division axis grows by 4.0 and then 3.0 um a minute over the same three minutes) | measured |
| minutes: when the single mass was first thick again (the sets parting); the first stack with two marked masses; the furrow first clear; the furrow deep | `WHEN: [27.0, 28.5, 33.0, 34.5] as number[]` | 27.0; 28.5; 33.0; 34.5, each known only to the 1.5 min between stacks (our measurement of the same cell) | measured |
| the waist: the least cross-section of the cell between the two masses as a share of the cross-sections on either side, at 31.5, 33.0 and 34.5 min; its area then and at the end (square um) and the circle of that area across (um) | `WAIST: [0.97, 0.73, 0.38, 88, 101, 10.6, 11.3] as number[]` | 0.97, 0.73 and 0.38; 88 and 101 square um; 10.6 and 11.3 um (our measurement of the same cell, in slabs 0.5 um thick across the division axis) | measured |
| at the end: the two nuclei (cubic um); the two halves of the outline, divided at the waist (cubic um) | `DAUGHTERS: [726, 732, 2395, 2627] as number[]` | 726 and 732; 2,395 and 2,627 (our measurement of the same cell) | measured |
| the blur given to the marks before a surface is made, in the plane for the chromatin and for the cell, and in depth (um); the most it changes a volume. A drawing choice | `BLUR: [0.3, 0.5, 0.75, 0.04] as number[]` |  | choice |
| copies of most chromosomes in a HeLa cell, where a normal human cell has two (46 chromosomes) | `COPIES: 3` | by read depth most loci are present in three copies; chromosome painting of 12 metaphase spreads of HeLa Kyoto found a hypotriploid karyotype (Landry et al. 2013, G3 3:1213; https://doi.org/10.1534/g3.113.005777) | measured |

## Meiosis

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 5000 times life size | `U: 5e-3` |  | choice |
| the cell at the start (a primary spermatocyte) | `CELL: 16` | freshly isolated human pachytene (primary) spermatocytes: diameter 14 to 16 um (Liu Y et al., Sci Rep 2015;5:8084 (PMC5155379); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=5155379&rettype=xml) | measured |
| chromosomes drawn: a long pair and a short pair | `CHROMOSOME: [5, 3, 0.7]` | single chromatid width 0.68 +/- 0.04 um, paired chromosome 1.23 um, 66 Mb per um of length (so about 0.7-4 um long) by volume EM; largest human chromatid about 0.6 um by about 7 um (Daban) (Cisneros-Soberanis F et al., J Cell Biol 2024 (PMC11346515); Daban JR, Sci Rep 2015 (PMC4597206); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=11346515&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=4597206&rettype=xml). Lengths of 5 and 3 um fall inside the published span (about 0.7 to 7 um for mitotic metaphase chromosomes); the upper end of the assumed 2-10 um was not confirmed (10 um is seen only in spread preparations, not checked) | measured |
| how many times too thick the spindle fibres are drawn (a microtubule is 25 nm) | `FIBRE_DRAWN: 5` |  | choice |

## Neuron

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 400 times life size | `U: 4e-4` |  | choice |
| cell body, across | `SOMA: 55` | large (alpha) motoneuron cell bodies 33-59 um, intermediate 24-33 um, human L5 (Kawamura, O'Brien, Okazaki and Dyck 1977 J Neuropathol Exp Neurol 36:861; https://mayoclinic.elsevierpure.com/en/publications/lumbar-motoneurons-of-man-ii-the-number-and-diameter-distribution) | measured |
| nucleus | `NUCLEUS: 15` | motor cell bodies 67-135 um with a nucleus of 11-18 um (classic description) (Ferrucci et al. 2018 Histol Histopathol 33:1021 (review, quoting an older description); https://air.unimi.it/retrieve/ac8ba2d2-f917-47af-9b47-46b2ac2127af/Ferrucci-33-1021-1046-2018_compressed.pdf). Weak support: figure seen only in a search-result snippet, the PDF could not be read as text, and the species of the quoted description was not confirmed. Pale nucleus with a single prominent nucleolus is confirmed by several university histology pages (snippets) | measured |
| axon, and the outside of its myelin | `AXON: 6, FIBRE: 10` | optimal g-ratio (axon/fibre) 0.6, matches some peripheral fibres; large human ventral-root motor axons are over 7 um (Chomiak and Hu 2009 PLoS One (PMC2771903), after Rushton 1951; https://pmc.ncbi.nlm.nih.gov/articles/PMC2771903/). Absolute sizes only loosely checked: a human post-mortem study classes ventral-root fibres over 7 um as motor (snippet); the human alpha-fibre peak diameter (Kawamura 1977 part I) could not be read | measured |
| internode: the stretch of myelin made by one Schwann cell | `INTERNODE: 1000` | about 100 times the outer diameter of the fibre (Nat Commun 2015, 10.1038/ncomms9073) | measured |
| node of Ranvier, the bare gap | `NODE: 1.2` | 1-1.5 um (eLife 2017;6:e23329, in rat) | measured |
| a dendrite where it leaves the cell body | `DENDRITE: 8` | 8 um in a spinal alpha-motoneuron (SynapseWeb table after Fiala and Harris 1999; https://synapseweb.clm.utexas.edu/tutorials/morphology-dendrites/some-typical-dimensions-dendrites-few-types-neurons). Animal: cat; no human figure found | measured |
| how far the dendrites are drawn. They are cut short: in the same cell they extend about 1,100 um | `REACH: 380` |  | choice |
| axon terminal (bouton) | `BOUTON: 2` | cortical boutons average major diameter 1.1 um; C-boutons on alpha-motoneurons 3-6 um in human (3-8 um cat) (Bunce et al. 2011 Neuroimage (PMC3500621, snippet); Deardorff et al. 2014 Front Neural Circuits (PMC4167003); https://pmc.ncbi.nlm.nih.gov/articles/PMC4167003/). 2 um lies between ordinary boutons (about 1 um, rhesus monkey cortex, snippet only) and the large C-boutons on human motoneurons (3-6 um, full text read, citing Pullen 1992) | measured |

## Real neurons: five traced cells

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 400 times life size | `U: 0.0004` |  | choice |
| added to the radius of every branch of each cell (pyramidal, Purkinje, motor, ganglion, mitral), so that branches thinner than a pixel can be seen. A drawing choice; the cell bodies are not changed | `THICKER: [1.1, 0.35, 1.4, 0.6, 1.2] as number[]` |  | choice |
| where each cell body stands along the row. Printed by pipeline/scans/neuromorpho/install.py, which leaves 150 um between one cell's box and the next: a drawing choice | `AT: [486.6, 1637.1, 2451.5, 3333.1, 4522.0] as number[]` |  | choice |
| pyramidal cell: cell body across; length of all dendrites (mm); of the apical dendrite and its branches (mm); how far it rises above the cell body | `PYR: [18.7, 16.2, 4.5, 373] as number[]` | 18.7 um; 16.2 mm; 4.5 mm; 373 um (our measurement of NeuroMorpho.Org cell NMO_107146, a layer 2-3 pyramidal cell of human neocortex; Molnár et al. 2016, eLife; https://neuromorpho.org/neuron_info.jsp?neuron_name=Fig1b_140312-1rm6_pyr) | measured |
| pyramidal cell: basal dendrites leaving the cell body, and the ends of all dendrites | `PYR_TREE: [6, 95] as number[]` | 6 and 95 (our measurement of the same tracing) | measured |
| pyramidal cell: length of all the axon traced (mm); its branch points; side branches of the main stem; how far below the cell body it was followed; its usual width | `PYR_AXON: [23.9, 155, 13, 793, 0.29] as number[]` | 23.9 mm; 155; 13; 793 um; 0.29 um (our measurement of the same tracing) | measured |
| Purkinje cell: cell body across; length of all dendrites (mm); branch points; the fan wide and high; its thickness (the middle 90% of its points) | `PURK: [29.2, 51.7, 925, 444, 436, 24] as number[]` | 29.2 um; 51.7 mm; 925; 444 by 436 um; 24 um (our measurement of NeuroMorpho.Org cell NMO_307495, a human Purkinje cell; Masoli et al. 2024, Commun Biol; https://neuromorpho.org/neuron_info.jsp?neuron_name=Human_PC) | measured |
| motor neuron: cell body across; dendrites leaving it; length of all dendrites (mm); their ends; furthest reach in a straight line | `MOTOR: [40, 7, 54.3, 135, 959] as number[]` | 40 um; 7; 54.3 mm; 135; 959 um (our measurement of NeuroMorpho.Org cell NMO_32021, a motor neuron of the calf muscle in the lumbar cord of a RAT; Rotterman et al. 2014, J Neurosci; https://neuromorpho.org/neuron_info.jsp?neuron_name=Alvarez-Control-Cell-1) | measured |
| motor neuron: length of the main axon traced (mm); its width near the cell body and further out; its side branches | `MOTOR_AXON: [1.4, 2.6, 9, 3] as number[]` | 1.4 mm; 2.6 um over the first 30 um, 8 to 11 um beyond 0.8 mm; 3 (our measurement of the same tracing) | measured |
| ganglion cell: cell body across and high; length of all dendrites (mm); their ends; the tree across (the circle of equal area); its thickness (the middle 90% of its points) | `GANGLION: [37.5, 23.5, 9.6, 131, 520, 12] as number[]` | 37.5 by 23.5 um; 9.6 mm; 131; 520 um; 12 um (our measurement of NeuroMorpho.Org cell NMO_110412, a ganglion cell of a human retina; Kántor et al. 2018, Front Cell Neurosci; https://neuromorpho.org/neuron_info.jsp?neuron_name=160107_B6_1) | measured |
| mitral cell: cell body across; length of everything the file marks as apical (mm): the primary dendrite with its tuft is 1.05 mm of it, the rest (0.79 mm) is one side branch that leaves the stem 56 um of path from the centre of the cell body and does not go to the tuft; the tuft's ends; the tuft across | `MITRAL: [25.2, 1.85, 24, 90] as number[]` | 25.2 um; 1.85 mm; 24 of the 26 ends lie in a tuft 86 by 91 by 64 um (our measurement of NeuroMorpho.Org cell NMO_35112, a mitral cell of the olfactory bulb of a MOUSE; Fukunaga et al. 2012, Neuron; https://neuromorpho.org/neuron_info.jsp?neuron_name=IF04208) | measured |
| mitral cell: lateral dendrites leaving the cell body; their length (mm); their furthest reach; length of axon traced | `MITRAL_SIDE: [4, 12.1, 841, 258] as number[]` | 4; 12.1 mm; 841 um; 258 um (our measurement of the same tracing) | measured |

## Synapse

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 100,000 times life size | `U: 1e-4` |  | choice |
| the cleft | `CLEFT: 22` | median 21.2 nm by electron microscopy of synapses of cultured rat neurons (Glebov et al. 2016, Sci Rep 6:22703; https://pmc.ncbi.nlm.nih.gov/articles/PMC4782104/), and about 26 nm from membrane centre to membrane centre, so about 22 nm face to face, by cryo-electron tomography (Tao et al. 2018, J Neurosci 38:1493); 20 nm is the usual figure | measured |
| synaptic vesicle | `VESICLE: 40` | 25-60 nm in mammalian central synapses, most near 40 (same review) | measured |
| postsynaptic density: thickness, and across | `PSD: [35, 230]` | 20-50 nm thick; about 0.04 um2 in area, so about 230 nm across (hippocampal reconstructions) | measured |
| the terminal (bouton) and the dendritic spine it meets | `BOUTON: 1000, SPINE: 600` | bouton average major diameter 1.1 um; spine head width mean 0.46 um, median 0.40 um, range 0.84 um; spine length mean 1.50 um (Swanger et al. 2011 Mol Brain Table 2, pooled EM studies (PMC3213078); Bunce et al. 2011 Neuroimage (PMC3500621); https://pmc.ncbi.nlm.nih.gov/articles/PMC3213078/). Animals: rat hippocampus (spines), rhesus monkey cortex (boutons, snippet only) | measured |
| channels, receptors and transporters, across | `PROTEIN: 10` | nicotinic acetylcholine receptor: whole pentamer about 160 A long and up to about 80 A in diameter (Unwin group, MRC Laboratory of Molecular Biology: acetylcholine receptor page; https://www2.mrc-lmb.cam.ac.uk/groups/nu/ach-receptor2.php). Animal: Torpedo (electric ray), 55-80% identical to the human muscle receptor | measured |
| mitochondrion: width and length | `MITO: [250, 500]` | mitochondria 100-500 nm across; presynaptic mitochondria volume 0.043-0.056 um3 (mean), small and short (SynapseWeb size table; Delgado et al. 2019 Biol Open (PMC6737966); https://pmc.ncbi.nlm.nih.gov/articles/PMC6737966). Animal: mouse (hippocampus CA1, accumbens, cortex) | measured |

## Molecules of the synapse

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 6 million times life size | `U: 0.006` |  | choice |
| the cleft, from the face of one membrane to the face of the other | `CLEFT: 22` | about 26 nm from the middle of the presynaptic membrane to the middle of the postsynaptic one, in excitatory and in inhibitory synapses, by cryo-electron tomography; less one membrane's thickness that is 22 nm (Tao et al. 2018 J Neurosci 38:1493; https://pmc.ncbi.nlm.nih.gov/articles/PMC5815350/). In fixed and stained sections: median 21.2 nm, and "20 nm" as the usual figure (Glebov et al. 2016 Sci Rep 6:22703; https://pmc.ncbi.nlm.nih.gov/articles/PMC4782104/). Animal: rat, cultured hippocampal neurons (both) | measured |
| thickness of a membrane | `THICK: 4` | bilayer thickness 37.5, 39.5, 35.6 and 42.5 A for the membranes of the endoplasmic reticulum, the Golgi, and the basolateral and apical cell surface, by X-ray scattering (Mitra et al. 2004 PNAS 101:4083; https://pmc.ncbi.nlm.nih.gov/articles/PMC384699/). Animal: rat liver cells; no figure for a synaptic membrane was looked up | measured |
| a synaptic vesicle, across | `VESICLE: 40` | 40.9 +- 5.0 nm (16,476 vesicles of excitatory synapses) and 41.3 +- 6.6 nm (inhibitory) by cryo-electron tomography (Tao et al. 2018 J Neurosci 38:1493; https://pmc.ncbi.nlm.nih.gov/articles/PMC5815350/); "an average diameter of approximately 40 nm" (Wang et al. 2024 Nature 631:899). Animal: rat, cultured hippocampal neurons | measured |
| proton pumps on one vesicle | `PUMPS: 1` | 71.3% of the vesicles with a pump had only one whole pump, 21.9% two (Wang et al. 2024 Nature 631:899; https://pmc.ncbi.nlm.nih.gov/articles/PMC11269182/). Animal: mouse brain | measured |
| each membrane protein in its own frame (y across the membrane, the side away from the cytosol up, the mid-plane at 0): how far it reaches up and down, and the half-widths (along and across the strip) of the hole it needs in the membrane | `REACH: { cav: [11.5, -11.1, 4.6, 4.77], snare: [1.9, -13.9, 1.54, 0.81], sert: [4.2, -3.9, 2.69, 2.55], vatp: [6.9, -21.6, 8.44, 5.05], vglut: [2.9, -3.5, 2.95, 1.84], ampa: [14.8, -2.7, 2.68, 2.7], nachr: [7.9, -3.1, 3.28, 3.13], gabaa: [8.6, -3.9, 3.34, 3.31], m2: [2.6, -3.9, 1.87, 2.2] } as Record<string, [number, number, number, number]>` | (our measurement of the coordinates of PDB 7MIY, 3HD7, 5I6X, 9BRA, 8SBE, 3KG2, 9GU3, 6HUO and 7T8X; the hole is the ellipse that covers 97 in 100 of the atoms within 1.6 nm of the mid-plane) | measured |
| how far our membrane lies from the one the OPM database computes for the same entry: degrees between the two directions across the membrane | `AGAINST_OPM: { cav: 1.4, snare: 2.7, sert: 2.7, vglut: 9.9, ampa: 0.2, gabaa: 3.3, m2: 4.9 } as Record<string, number>` | (our comparison of the frames of synapsemol.py with opm.phar.lsa.umich.edu; 9GU3 and 9BRA are not in that database) | measured |
| the calcium channel: across | `CAV_ACROSS: 13.1` | 13.1 nm; its alpha-2/delta subunit reaches 11.5 nm from the mid-plane on the cleft side, its beta subunit 11.1 nm on the cytosol side (our measurement of the coordinates of PDB 7MIY; https://www.rcsb.org/structure/7MIY) | measured |
| the SNARE complex: the length of the rod, anchors included, and the width of the cylinder about the line through its anchors that holds the tilted bundle (the bundle of four helices itself is about 2.6 nm across) | `SNARE: [15.8, 3.6]` | 15.8 nm and 3.6 nm (our measurement of the coordinates of PDB 3HD7; https://www.rcsb.org/structure/3HD7) | measured |
| synaptotagmin's two C2 domains: length, and how well the SNARE helices of its own crystal fit the SNARE complex drawn | `SYT: [8.5, 0.15]` | 8.5 nm; 0.15 nm root-mean-square over 212 alpha carbons (our measurement and fit of PDB 5W5C on PDB 3HD7) | measured |
| the proton pump: length, chains, the head across, the ring of c subunits across, and the copies of subunit c in it | `PUMP: [28.5, 33, 12.1, 8.1, 9]` | 28.5 nm, 33 chains, 12.1 nm, 8.1 nm and 9 (our measurement of the coordinates of PDB 9BRA; https://www.rcsb.org/structure/9BRA) | measured |
| paroxetine in the serotonin transporter: its height from the mid-plane of the membrane | `PAROXETINE: -0.5` | 0.5 nm toward the cytosol, 24 atoms (our measurement of the coordinates of PDB 5I6X; https://www.rcsb.org/structure/5I6X) | measured |
| acetylcholinesterase, the pair of subunits: long, wide, deep | `ACHE: [13.5, 7.2, 6.2]` | 13.5 x 7.2 x 6.2 nm; one subunit 7.5 x 7.1 x 5.1 nm (our measurement of the coordinates of PDB 4EY7; https://www.rcsb.org/structure/4EY7) | measured |
| the AMPA receptor: tall, and across its outer domains | `AMPA: [17.5, 15.2]` | 17.5 nm and 15.2 nm (our measurement of the coordinates of PDB 3KG2; https://www.rcsb.org/structure/3KG2) | measured |
| the two receptors of five subunits: tall, across | `FIVE: { nachr: [11.0, 9.4], gabaa: [12.5, 8.6] } as Record<string, [number, number]>` | nicotinic receptor 11.0 and 9.4 nm, with 104 to 132 residues of each subunit's loop in the cytosol missing; GABA-A receptor 12.5 and 8.6 nm (our measurement of the coordinates of PDB 9GU3 and 6HUO) | measured |
| where the ligands sit, from the mid-plane of the membrane | `LIGAND: { nachr: 4.8, m2: 0.5, gaba: 5.2, alprazolam: 4.8 } as Record<string, number>` | acetylcholine 4.8 nm out in the nicotinic receptor and 0.5 nm out in the M2 receptor; GABA 5.2 nm and alprazolam 4.8 nm out in the GABA-A receptor, the alprazolam touching one alpha-1 and the gamma-2 subunit (our measurement of the coordinates of PDB 9GU3, 7T8X and 6HUO) | measured |
| the G protein under its receptor: long, wide, deep, and how far below the mid-plane it reaches | `GPROTEIN: [8.7, 7.1, 6.6, 8.9]` | 8.7 x 7.1 x 6.6 nm, to 8.9 nm (our measurement of the coordinates of PDB 7T8X; https://www.rcsb.org/structure/7T8X) | measured |
| CaMKII: across two ways, thick, its ring of hub domains across, and subunits | `CAMKII: [15.1, 15.6, 11.5, 10.5, 12]` | 15.1 x 15.6 x 11.5 nm, 10.5 nm, 12 (our measurement of the coordinates of PDB 3SOA, the whole enzyme as built by the crystal's symmetry; https://www.rcsb.org/structure/3SOA) | measured |
| the transmitters, end to end between atom centres | `LONG: { glutamate: 0.66, gaba: 0.51, glycine: 0.33, acetylcholine: 0.7, dopamine: 0.66, noradrenaline: 0.77, serotonin: 0.76 } as Record<string, number>` | glutamate 0.66, GABA 0.51, glycine 0.33, acetylcholine 0.70, dopamine 0.66, noradrenaline 0.77, serotonin 0.76 nm (our measurement of the coordinates of the Chemical Component Dictionary records GLU, ABU, GLY, ACH, LDP, LNR, SRO) | measured |
| how like the human protein the rat and mouse proteins drawn are: residues identical | `LIKE_HUMAN: { snare: 98.6, syt: 98.1, ampa: 99.5, vglut: 97.8 } as Record<string, number>` | synaptobrevin-2 99.1%, syntaxin-1A 98.6%, SNAP-25 100%, synaptotagmin-1 98.1%, GluA2 99.5%, VGLUT2 97.8% (rat); V-ATPase subunit A 98.1%, synaptophysin 95.2% (mouse) (our alignment of the UniProt sequences; the other 15 kinds of subunit of the pump were not compared) | measured |
| half the width of the strip of synapse drawn, and how far the membranes run back from the plane they are cut along: a choice | `STRIP_DRAWN: [46, 9]` |  | choice |
| where each protein stands along the strip (x): a choice | `PLACE_DRAWN: { sert: -33, snare: 19, cav: 34, nachr: -35, m2: -19, ampa: 5, gabaa: 29 } as Record<string, number>` |  | choice |
| the vesicle: its middle (x), the gap left between it and the membrane, and where on it the pump and the transporter sit (degrees from its top): a choice | `VESICLE_DRAWN: [-8, 6, -50, 55]` |  | choice |
| the gap left between a membrane and a protein that is not in it, and round a protein in its hole: a choice | `GAP_DRAWN: [3, 0.3]` |  | choice |

## Cerebral cortex and glia

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 600 times life size | `U: 6e-4` |  | choice |
| the block shown: across, tall (from above the surface to 40 um of white matter), and thick (the whole thickness of the sample) | `BOX: [640, 2300, 175] as number[]` | 640 by 2,300 by 175 um (our cut of the H01 data set; https://h01-release.storage.googleapis.com/landing.html) | measured |
| thickness of the six layers, I to VI, and of the whole cortex here | `LAYERS: [370, 344, 481, 218, 497, 319] as number[]` | 370, 344, 481, 218, 497 and 319 um, together 2.23 mm (2.19 to 2.27 across the block): our measurement of the authors' layer annotation (2024 revision) along five lines up the column; the top is where the reconstruction ends, taken as the surface | measured |
| height of the tissue surface in the file's frame (um) | `SURFACE: 1134` | 1,115 at the middle of the block, 1,093 to 1,134 across it (our measurement of the same data) | measured |
| cell bodies, the ball of equal volume, median of about 120 cells of each kind: pyramidal, interneuron, astrocyte, oligodendrocyte, microglia or precursor cell | `SOMA: [17.7, 12.9, 12.3, 7.5, 6.9] as number[]` | 17.7, 12.9, 12.3, 7.5 and 6.9 um (our measurement of the data set's cell-body masks) | measured |
| the large layer V pyramidal cell shown: its cell body, and how far its apical dendrite rises | `BIG: [24.4, 1135] as number[]` | 24.4 um; 1,135 um, to the top of layer II, where it leaves the sample (our measurement of proofread cell 4157825456) | measured |
| dendrite and axon inside the block for one pyramidal cell; their usual width | `CABLE: [4.8, 15, 0.55] as number[]` | 4.8 to 15.0 mm for each of the six cells; 0.5 to 0.6 um across (our measurement of the proofread skeletons; the width is that of the largest ball that fits inside) | measured |
| added to the radius of every branch of the nine neurons so that they can be seen (their cell bodies grow by the same). A drawing choice | `THICKER: 1.5` |  | choice |
| astrocytes shown: across | `ASTRO: [68, 122] as number[]` | 68 to 122 um (our measurement of three machine-segmented cells) | measured |
| blood vessels of the block: usual width, length in each cubic millimetre, share of the volume | `VESSEL: [5.0, 257, 0.0072] as number[]` | median 5.0 um (3.7 to 7.2 for the middle 80%), 257 mm per cubic mm, 0.72% (our measurement of the data set's vessel mask in this block) | measured |
| cells in the whole sample by the data set's own table: all, neurons, glia; glia for each neuron; share that are oligodendrocytes | `CELLS: [49379, 16087, 32315, 2.0, 0.41] as number[]` | 49,379; 16,087; 32,315; 2.0; 41% (our count of the data set's table of cell bodies) | measured |
| cell bodies with their centre in the block: all, neurons, glia; glial cells for each neuron in layers I to VI | `IN_BLOCK: [14177, 5857, 8140, 1.4] as number[]` | 14,177; 5,857; 8,140; 1.4 (our count of the data set's table of cell bodies inside the block; 180 more are blood-vessel cells or unclassed) | measured |
| neurons in each cubic millimetre of layers I to VI, to the nearest thousand | `DENSITY: [6, 47, 20, 43, 19, 15] as number[]` | 6,300; 46,900; 20,200; 42,600; 19,200; 15,100 (our count of cell bodies by layer in the block, over the volume of each layer between the authors' borders; on the data set's 8 nm grid, which the paper says is compressed 28% in the cutting direction (corrected pixel 5.55 by 4 nm), so densities with the authors' correction are 1.3875 times lower; our own checks of the squeeze at larger scales are in pipeline/scans/h01/compression_check.json; shrinkage from fixing unknown) | measured |

## Cerebellar cortex

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 500 times life size | `U: 5e-4` |  | choice |
| the layers: molecular and granular | `MOLECULAR: 340, GRANULAR: 300` | molecular layer 322 +/- 32 um, granular layer 319 +/- 20 um (5 human cerebella, ex vivo) (Liu et al. 2021, Neuroimage (PMC8603939); https://pmc.ncbi.nlm.nih.gov/articles/PMC8603939/) | measured |
| Purkinje cell body: across and tall | `PURKINJE: [32, 38]` | human cell bodies 25-35 um across (Busch and Hansel 2025; https://pmc.ncbi.nlm.nih.gov/articles/PMC11999696/); no source was found for a height above about 40 um | measured |
| granule cell | `GRANULE: 6` | cerebellar granule cell soma diameter 7 um (cat) (Fiala and Harris 1999 table, SynapseWeb, Univ. of Texas; https://synapseweb.clm.utexas.edu/tutorials/morphology-dendrites/some-typical-dimensions-dendrites-few-types-neurons) | measured |
| basket or stellate cell | `BASKET: 10` | human basket cells soma radius Q1/median/Q3 4.6/5.2/5.4 um (diameter about 10.4 um, n=11); rodent 5.9 um (diameter 11.8) (Aird-Rossiter et al. 2025, Decoding Gray Matter, arXiv 2501.02100 (Table 2, NeuroMorpho reconstructions); https://arxiv.org/html/2501.02100v4) | measured |
| how many times too thick the fibres are drawn | `FIBRE_DRAWN: 3` |  | choice |

## Spinal cord and a reflex

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 12 times life size | `U: 0.012` |  | choice |
| the cord, side to side and front to back | `CORD: [13, 8]` | C5: transverse 13.3 +/- 2.2 mm, anteroposterior 7.4 +/- 1.6 mm; T8: 8.3 by 6.3 mm; MRI at C4 14 by 8.7 mm (Frostell et al. 2016 Front Neurol (PMC5179522); Sherman et al. 1990 AJNR; https://pmc.ncbi.nlm.nih.gov/articles/PMC5179522/). Front to back 9 is at the upper edge: pooled estimate 7.4 mm (+/- 2 SD 1.6), single MRI series 8.7 mm (snippet) | measured |
| dorsal root ganglion: long and across | `DRG: [10, 5]` | the C7 ganglion is 10.4 +/- 0.8 by 4.8 +/- 0.9 mm in the cadaver, 9.9 by 4.9 mm on MRI (Zhao et al. 2024; https://pmc.ncbi.nlm.nih.gov/articles/PMC11226549/). C7 and C8 are the largest in the neck | measured |
| the roots, across: dorsal and ventral | `DROOT: 4.6, VROOT: 2.5` | dorsal root 4.61 +/- 0.87 mm at C7, ventral root 2.50 +/- 0.55 mm at C5 (Liu et al. 2015 J Spinal Cord Med 38:532; https://pmc.ncbi.nlm.nih.gov/articles/PMC4612209/) | measured |
| the spinal nerve they form | `NERVE: 3.5` | cervical nerve roots 2.4-3.5 mm across by ultrasound in 100 healthy adults (Kido et al. 2019 Data Brief; https://pmc.ncbi.nlm.nih.gov/articles/PMC6864130/) | measured |
| length of cord drawn | `LEN: 8` |  | choice |

## Retina

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1600 times life size | `U: 1.6e-3` |  | choice |
| pigment epithelium: height and width of a cell | `RPE: [12, 14]` | RPE cell row-to-row spacing 13.8 +/- 1.1 um at 3 deg and 13.7 +/- 0.7 um at 7 deg; histologic RPE thickness in macula 10.3 +/- 2.8 um (Liu, Kocaoglu et al. 2016 Invest Ophthalmol Vis Sci (PMC4970801); https://pmc.ncbi.nlm.nih.gov/articles/PMC4970801/) | measured |
| rod outer segment: length and width | `ROD_OS: [25, 2]` | human rod outer segment diameter 2 um, length 25 um (BioNumbers 109779 (Rodieck 1998, The First Steps in Seeing, p.545); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=109779) | measured |
| cone outer segment (shorter and tapered) and the width of its inner segment | `CONE: [13, 6]` | primate cone outer segment length 13 um, diameter 3 um at base tapering to 1 um at tip (Pflugers Arch 2007;454:805, Table 2 Physical dimensions of the outer segment (PMC2877390); https://pmc.ncbi.nlm.nih.gov/articles/PMC2877390/table/T2/). The inner-segment width of 6 um was NOT found directly: the nearest figure is a minimum cone-to-cone spacing of 6-8 um in peripheral human retina (snippet) | measured |
| inner segments | `IS: 30` | inner segment length = myoid + ellipsoid: rods 12 + 17 = 29 um; foveal cones 14 + 20 = 34 um; perifoveal cones 13 + 16 = 29 um (Spaide and Curcio 2011, Retina 31:1609 (PMC3619110), Table 1; https://pmc.ncbi.nlm.nih.gov/articles/PMC3619110/) | measured |
| the layers above: outer nuclear, outer plexiform, inner nuclear, inner plexiform, ganglion cells, nerve fibres | `ONL: 71, OPL: 30, INL: 40, IPL: 40, GCL: 49, NFL: 23` | beside the fovea 71, 30, 40, 40, 49 and 23 um, the whole retina 335 um; further out 294 um (Beijing Eye Study, BMC Ophthalmol 2020;20:49, Table 2, 384 eyes by OCT; https://pmc.ncbi.nlm.nih.gov/articles/PMC7017623/) | measured |
| a ganglion cell body | `GANGLION: 16` | parasol retinal ganglion cell soma 16.5 um (BioNumbers 112285 (Dacey and Petersen 1992); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=112285). One cell type only; midget cell soma size not found | measured |
| rods to each cone, over the whole retina | `RODS_PER_CONE: 20` | mean 92 million rods (77.9-107.3) and 4.6 million cones (4.08-5.29), ratio 20 to 1 (Curcio et al. 1990 J Comp Neurol 292:497 (PubMed 2324310); https://pubmed.ncbi.nlm.nih.gov/2324310/). Seen in search-result snippets of the abstract | measured |

## Real retinal neurons: seven traced cells

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 2,000 times life size | `U: 0.002` |  | choice |
| added to the radius of every branch of the four macaque cells, of the amacrine cell and of the two human ganglion cells (µm), so that branches thinner than a pixel can be seen. A drawing choice; the cell bodies are not changed | `THICKER: [0.2, 0.3, 0.4] as number[]` |  | choice |
| the layers drawn as frames: outer plexiform, inner nuclear, inner plexiform, ganglion cells | `OPL: 30, INL: 40, IPL: 40, GCL: 49` | beside the fovea (parafovea) 30.2, 39.6, 40.2 and 49.4 um; further out (perifovea) 27.4, 32.4, 29.4 and 36.3 um (Wang et al. 2020, BMC Ophthalmol 20:49, the Beijing Eye Study, Table 2, 384 eyes by OCT; https://pmc.ncbi.nlm.nih.gov/articles/PMC7017623/). The same figures as the scene "Retina" | measured |
| how far the frames stand out beyond the row of cells on every side, and half the width of their bars (µm). A drawing choice | `MARGIN: 12, BAR: 0.6` |  | choice |
| the row of cells as built: long, and deep from front to back | `ROW: [453.4, 213.3] as number[]` | 453 by 213 um (our measurement of the file made by pipeline/scans/neuromorpho/retina/build.py; its measurements.json) | measured |
| the space left between one cell's box and the next along the row (µm), set in build.py. A drawing choice | `GAP: 25` |  | choice |
| how far into the drawn outer plexiform layer the lowest dendrite tips of the macaque cells (those at the feet of the cones) are set (µm), set in build.py: with it the centre of the midget ganglion cell's body falls 2 um inside the drawn ganglion cell layer. A drawing choice | `TIPS: 2` |  | choice |
| macaque midget ganglion cell: cell body across (its widest section); the stalk from the body to the first fork; the bush of dendrites across (the circle of equal area) and deep; length of all dendrite; forks, and forks not counting end twigs under 1 um | `MIDGET: [10.8, 13, 10, 16, 220, 26, 19] as number[]` | 10.8 um; 12.7 um; 10.4 um and 15.9 um; 220 um; 26 and 19 (our measurement of NeuroMorpho.Org cell NMO_194130, an OFF midget ganglion cell of a pig-tailed macaque, file as deposited; Patterson et al. 2019, Sci Rep 9:11913; https://neuromorpho.org/neuron_info.jsp?neuron_name=c1441_Scone) | measured |
| macaque OFF midget bipolar cell: cell body across; the cell tall, and how far its axon ending lies to the side of its tuft of dendrites; the tuft across; length of all its processes; forks not counting end twigs under 1 um (47 with them); how many of its 968 traced points lie within 0.3 um of the midget ganglion cell's dendrites | `OFF: [7.3, 55, 33, 7, 271, 25, 338] as number[]` | 7.3 um; 54.8 and 33.2 um; 6.8 um; 271 um; 25; 338 (our measurement of NeuroMorpho.Org cell NMO_194142, file as deposited; Patterson et al. 2019, Sci Rep 9:11913; https://neuromorpho.org/neuron_info.jsp?neuron_name=c1411_Scone) | measured |
| macaque ON midget bipolar cell: cell body across; the cell tall, and how far its axon ending lies to the side of its tuft of dendrites; the tuft across; length of all its processes; forks not counting end twigs under 1 um (51 with them); how many of its 1,237 traced points lie within 0.3 um of the horizontal cell's dendrites; how much nearer the ganglion cells its axon ends than the OFF cell's | `ON: [7.5, 70, 28, 9, 309, 39, 141, 11] as number[]` | 7.5 um; 69.9 and 28.4 um; 8.6 um; 309 um; 39; 141; 10.7 um (our measurement of NeuroMorpho.Org cell NMO_194141, file as deposited; Patterson et al. 2019, Sci Rep 9:11913; https://neuromorpho.org/neuron_info.jsp?neuron_name=c1403) | measured |
| macaque horizontal cell: cell body across; its tree of dendrites across (the circle of equal area, leaving out the one long process) and deep; length of all its processes (mm); forks not counting end twigs under 1 um (156 with them: 111 of its ends are such twigs); the long process: its length within the block and its width | `HORIZONTAL: [9.0, 28, 9, 0.59, 62, 119, 0.54] as number[]` | 9.0 um; 28.0 um and 9.4 um; 0.59 mm; 62; 119 um and 0.54 um (our measurement of NeuroMorpho.Org cell NMO_194129, an H1 horizontal cell, file as deposited; Patterson et al. 2019, Sci Rep 9:11913; https://neuromorpho.org/neuron_info.jsp?neuron_name=c619) | measured |
| human AII amacrine cell: cell body across and high as recorded; tree across (the circle of equal area) and deep as recorded; length of all its processes (mm); forks; ends | `AII: [9.5, 4.3, 39, 10, 0.33, 35, 39] as number[]` | 9.5 by 4.25 um; 38.8 um and 9.8 um; 0.33 mm; 35; 39 (our measurement of NeuroMorpho.Org cell NMO_53281, an AII amacrine cell of a human retina; Kántor et al. 2016, Cell Tissue Res 365:29; https://neuromorpho.org/neuron_info.jsp?neuron_name=humret_CR_AII_63x_5) | measured |
| human narrow-field ganglion cell: cell body across and high as recorded; tree across (the circle of equal area) and deep as recorded; length of all dendrite (mm); forks; ends; stems | `NARROW: [20.9, 6, 45, 2.5, 0.34, 15, 16, 1] as number[]` | 20.9 by 6.0 um; 45.4 um and 2.5 um; 0.34 mm; 15; 16; 1 (our measurement of NeuroMorpho.Org cell NMO_110397, a ganglion cell of a human retina; Kántor et al. 2018, Front Cell Neurosci 12:409; https://neuromorpho.org/neuron_info.jsp?neuron_name=151109_B15_1) | measured |
| human wide-field ganglion cell: cell body across and high as recorded; tree across (the circle of equal area) and deep as recorded; length of all dendrite (mm); forks; ends; stems | `WIDE: [23.9, 15.5, 200, 8, 2.2, 58, 61, 3] as number[]` | 23.9 by 15.5 um; 200.5 um and 8.0 um; 2.2 mm; 58; 61; 3 (our measurement of NeuroMorpho.Org cell NMO_110421, a ganglion cell of a human retina; Kántor et al. 2018, Front Cell Neurosci 12:409; https://neuromorpho.org/neuron_info.jsp?neuron_name=151109_B13_2) | measured |
| how many times wider a parasol cell's tree is than a midget cell's in the human retina: in the periphery, and 3 degrees from the centre | `PARASOL: [3, 10] as number[]` | about 3 to 1, and about 10 to 1 (Dacey and Petersen 1992, Proc Natl Acad Sci USA 89:9666, abstract; https://pubmed.ncbi.nlm.nih.gov/1409680/) | measured |

## Organ of Corti (hearing)

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1000 times life size | `U: 1e-3` |  | choice |
| basilar membrane: width and thickness | `BM: [300, 12]` | 126 um wide at the base of the cochlea to 418 um at the apex; its fibrous layer is about 1 um thick, and with the layer of cells that covers it underneath 12-25 um, drawn here as one (Liu et al. 2015 Cell Tissue Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC4412841/) | measured |
| height of the organ, basilar membrane to the tops of the hair cells | `HEIGHT: 55` | human inner pillar cell rod 43-62 um and outer pillar cell 46-99 um long, base to apex (Giese et al. 2024, J Anat (PMC11259753); https://pmc.ncbi.nlm.nih.gov/articles/PMC11259753/) | measured |
| inner hair cell: length and width | `IHC: [34, 10]` | average inner hair cell length 34.0 um (SD 4.4, n = 31), no systematic change along the cochlea (PLoS One 2012;7:e49338, Structure and Mechanics of Supporting Cells in the Guinea Pig Organ of Corti (PMC3492263); https://pmc.ncbi.nlm.nih.gov/articles/PMC3492263/). Animal: guinea pig. Width 10 not found in any source. A physics review gives about 30 um for inner hair cells (snippet) | measured |
| outer hair cell | `OHC: [30, 7]` | human outer hair cells 25 um at the base (20 kHz place) to 70 um at the apex; diameter constant at 7 um (Pujol et al., Journey into the World of Hearing (cochlea.eu): Outer hair cells; https://www.cochlea.eu/en/hair-cells/outer-hair-cells-ohcs) | measured |
| tallest stereocilia | `CILIA: 5` | longest row of stereocilia 4-7 um on inner hair cells, 3-6 um on outer hair cells (human) (Miyoshi et al. 2022, Hum Genet (PMC11351816), citing Wright 1984, Hear Res 13:89-98; https://pmc.ncbi.nlm.nih.gov/articles/PMC11351816/) | measured |
| hair cells along the cochlea: one every | `EVERY: 10` | 3000-3500 inner hair cells in a human cochlea; basilar membrane about 34-35 mm long (about one inner hair cell per 10 um) (Pujol et al., Journey into the World of Hearing (cochlea.eu): Inner hair cells; https://www.cochlea.eu/en/hair-cells/inner-hair-cells-ihcs). Cell count read on the page; membrane length from Britannica and Springer snippets | measured |

## Cochlea, whole: real hair cells and ganglion (mouse)

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 800 times life size | `U: 0.0008` |  | choice |
| the animal's age in days; the size of a voxel (um) | `SPECIMEN: [52, 0.38]` | 52 days, a wild-type mouse, right cochlea, sex not recorded; 0.38 um in all three axes (the record of BioImage Archive S-BIAD4285, CochleaNet; https://doi.org/10.6019/S-BIAD4285) | measured |
| inner hair cells: marks in the file; marks of at least 5,000 voxels; cells in the row; cells in its basal, middle and apical thirds | `IHC: [682, 649, 635, 213, 222, 200] as number[]` | 682; 649; 635; 213, 222 and 200 (our measurement of BioImage Archive S-BIAD4285, file M_IHC.ome.zarr.zip; https://doi.org/10.6019/S-BIAD4285) | measured |
| the row of inner hair cells: length along its centre line (um); turns about its axis; distance from the axis at the apical end and where it is greatest (um); rise along the axis (um) | `ROW: [5241, 1.77, 236, 561, 1081] as number[]` | 5,241 (5,165 to 5,276 with other settings of the smoothing); 1.77; 236 and 561; 1,081 (our measurement of the same data set) | measured |
| spacing along the row: its length over the number of gaps (um); the median distance between the centres of neighbours (um); cells for each millimetre | `SPACING: [8.3, 9.1, 121] as number[]` | 8.3; 9.1; 121 (our measurement of the same data set) | measured |
| an inner hair cell as marked: long, and across its narrow and its wide way (um, medians of the extent of the marked voxels); marks more than 1.6 times the median volume, probably two cells joined | `CELL: [29.4, 11.5, 13.8, 10] as number[]` | 29.4; 11.5 and 13.8; 10 (our measurement of the same data set) | measured |
| triangles each inner hair cell is thinned to, and the share of its volume the thinned surface keeps. A drawing choice (60) | `THIN: [60, 0.9]` | 90% (our measurement of the same data set) | measured |
| nerve cell bodies: marks in the file; in the spiral ganglion; in the second cluster; scattered and left out | `SGN: [13868, 11820, 1869, 179] as number[]` | 13,868; 11,820; 1,869; 179 (our measurement of BioImage Archive S-BIAD4285, file M_SGN.ome.zarr.zip; https://doi.org/10.6019/S-BIAD4285) | measured |
| the spiral ganglion: length of its centre line (um); turns about the row's axis; usual distance from the axis (um); from an inner hair cell to the nearest nerve cell body (um, median) | `CANAL: [2114, 1.56, 219, 211] as number[]` | 2,114 (1,988 to 2,249 with other settings); 1.56; 219; 211 (our measurement of the same data set) | measured |
| a nerve cell body of the spiral ganglion as marked: the ball of equal volume across (um); its extent along its own three axes (um); nerve cell bodies for each inner hair cell; the share of its volume inside the eight-faced solid drawn for it | `NEURON: [11.4, 9.5, 11.0, 14.4, 18.6, 0.33] as number[]` | 11.4; 9.5, 11.0 and 14.4; 18.6; 33% (our measurement of the same data set) | measured |
| the second cluster: the ball of equal volume of one of its cells across (um); the cluster long, wide and thick (um, a box with the same spread); the gap to the nearest cell of the spiral ganglion (um) | `OTHER: [13.3, 427, 297, 116, 97] as number[]` | 13.3; 427, 297 and 116; 97 (our measurement of the same data set) | measured |
| the axis: where it crosses the scene (X and Z, um), from the fit to the row; the heights it is drawn between (um) and the radius of the rod (um) | `AXIS: [6.0, 10.7, -660, 690, 5] as number[]` | 6.0 and 10.7 (our measurement of the same data set); the rest A drawing choice | measured |
| how well the software found cells in the authors' tests against cell centres marked by three people in twelve whole image sections of other cochleae and of this one: for hair cells, the share of its marks that were cells and the share of cells it found; the same for nerve cell bodies | `TEST: [0.933, 0.822, 0.887, 0.88] as number[]` | 0.933 and 0.822; 0.887 and 0.880 (Roos et al., the test records reproducibility/model_accuracy/IHC_3D.json and SGN_3D.json of the CochleaNet code; https://github.com/computational-cell-analytics/cochlea-net) | measured |
| pitch along a mouse's cochlea, not | `PITCH: [4.8, 12, 31, 79] as number[]` | in this animal: kHz at the apical end, a third, two thirds and the basal end of the length. measured: 4.8, 12, 31 and 79, from d = 82.5 log10(f) - 56.5, d the distance from the apex in per cent; the map was measured only from 7.2 to 61.8 kHz (10% to 90% of the length), so 4.8 and 79 are the line carried beyond it (Mueller et al. 2005, Hear Res 202:63, as given by Muniak et al. 2013, J Comp Neurol; https://pmc.ncbi.nlm.nih.gov/articles/PMC3992438/) | measured |
| the same four places by the function in the code of the data set's authors (kHz) | `PITCH2: [1.5, 5.7, 22, 86] as number[]` | 1.5, 5.7, 22 and 86, from f = 1.46 x 10^(1.77 x), x the share of the length from the apex (Roos et al., flamingo_tools/postprocessing/cochlea_mapping.py; https://github.com/computational-cell-analytics/cochlea-net) | measured |
| what is heard: a mouse, lowest and highest (kHz); a person, lowest (Hz) and highest (kHz) | `HEARD: [1, 100, 20, 20] as number[]` | "from 1 to about 100 kHz"; "between 20 Hz and 20 kHz" (Reynolds et al. 2010, J Am Assoc Lab Anim Sci; https://pmc.ncbi.nlm.nih.gov/articles/PMC2949429/) | measured |
| a human cochlea, for comparison: turns, the mean and the range of 15; inner hair cells, from and to; length of the row (mm) | `HUMAN: [2.63, 2.4, 2.9, 3000, 3500, 35] as number[]` | 2.63 turns, 876 to 1,051 degrees (Danielian et al. 2020, Hear Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC7100312/); 3,000 to 3,500 (Pujol, Journey into the World of Hearing: Inner hair cells; https://www.cochlea.eu/en/hair-cells/inner-hair-cells-ihcs); about 35 mm, as in the scene "Organ of Corti (hearing)" | measured |
| the row of inner hair cells of other mice, long (mm) | `MICE: [5.23, 0.24, 23]` | 5.23, standard deviation 0.24, n = 23, CBA/J strain (Muniak et al. 2013, J Comp Neurol; https://pmc.ncbi.nlm.nih.gov/articles/PMC3992438/) | measured |

## Taste bud

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 2000 times life size | `U: 2e-3` |  | choice |
| the bud: across and tall | `BUD: [34, 68]` | human buds of the fungiform papillae are 32 +/- 9 um wide and 68 +/- 17 um tall (High et al. 2024, preprint; https://pmc.ncbi.nlm.nih.gov/articles/PMC11275760/) | measured |
| taste pore | `PORE: 5` | taste pore 4-6 um in diameter (rat) (rat taste bud study, Univ. of Michigan Deep Blue PDF (search snippet); https://deepblue.lib.umich.edu/bitstream/handle/2027.42/29449/0000531.pdf;sequence=1). A second snippet from a histology text gave a 6 um pore, but that page could not be opened | measured |
| a taste cell, across at its widest | `CELL: 7` | taste cell nuclear profile width 6.32 +/- 0.99 um (human fungiform, n=15); 5.52 +/- 0.87 um (mouse) (High et al. 2024, preprint (PMC11275760), Table 3; https://pmc.ncbi.nlm.nih.gov/articles/PMC11275760/). The basal cells are drawn at this width too: no measurement of their own was found | measured |
| thickness of the epithelium the bud is set in | `EPI: 90` | 73-90 um on the vallate papilla of the cat; 108-141 um on fungiform papillae of cattle; no human figure found (Vet Res Commun 2025 49:198; https://pmc.ncbi.nlm.nih.gov/articles/PMC12081509/) | measured |

## Smell: nose lining and olfactory bulb

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 600 times life size | `U: 6e-4` |  | choice |
| thickness of the olfactory epithelium | `EPI: 55` | mean epithelial height 53.2 (age 30-39), 43.5 (40-49), 27.2 (50-59), 20.4 (60 and over) in men, similar in women; Gray (Standring 2005) cited as up to 100 um (Jafari 2006, PhD thesis, Univ. of Health Sciences Lahore (human olfactory mucosa); https://www.uhs.edu.pk/downloads/dr_fahim_thesis.pdf) | measured |
| receptor neuron: cell body, and the length of its cilia | `NEURON: 6, CILIA: 40` | human receptor cell bodies about 4 to 6 um, 10 to 20 cilia each; mouse cilia generally 10-25 um, occasionally 40-45 um (Review in J Neurol Surg B Skull Base 2014 (PMC4176544); BioNumbers 112193 (mouse, snippet); https://pmc.ncbi.nlm.nih.gov/articles/PMC4176544/). CILIA 40 um: no human length found; the mouse figure (BioNumbers snippet, page timed out when opened) puts 40 at the long end; Wikipedia says up to 100 um without naming a species | measured |
| layers above: connective tissue, and the bone (cribriform plate) | `LAMINA: 140, BONE: 150` | lamina propria 140-143 um in adults (Jafari 2006, thesis); the plate measured from 9 to 522 um | measured |
| glomerulus, across | `GLOM: 110` | in mammals glomeruli typically range between 50 and 120 um in diameter (Wikipedia, Glomerulus (olfaction), citing Pinching and Powell 1971 and Kosaka 1998 (last resort); https://en.wikipedia.org/wiki/Glomerulus_(olfaction)). 2008 (PMC2440537) measured human glomeruli but gives the diameters only in a supplement; one search snippet of a comparative table suggested about 60 um for humans but the table was garbled and the page blocked. Mouse median 77.5 um (snippet) | measured |
| mitral cell body | `MITRAL: 26` | mitral cells have large cell bodies (over 20 um) (Nagayama, Homma and Imamura 2014, Front Neural Circuits (PMC4153298); https://pmc.ncbi.nlm.nih.gov/articles/PMC4153298/) | measured |
| how many times too thick the axons and cilia are drawn | `FIBRE_DRAWN: 3` |  | choice |

## Skeletal muscle fibre

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 3000 times life size | `U: 3e-3` |  | choice |
| fibre diameter | `FIBRE: 24` | skeletal muscle fibres up to 100 um in diameter and up to 30 cm long (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle) | measured |
| myofibril diameter | `FIBRIL: 1.2` | myofibrils approximately 1.2 um in diameter (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle) | measured |
| sarcomere at rest, and its A band (the length of the thick filaments) | `SL: 2.5, A: 1.65` | thick filaments 1.65 um (PMC5034364); sarcomere 2.0-2.5 um is the usual range | measured |
| T tubule, across; in skeletal muscle they lie where A and I bands meet, two to a sarcomere | `TT: 0.09` | mean 86 nm (rat), 91 nm (toad), 96 nm (zebrafish) (Hall et al. 2020 Nat Commun; https://pmc.ncbi.nlm.nih.gov/articles/PMC7381618/). Animals: no human figure found | measured |
| tubes of the sarcoplasmic reticulum | `SR: 0.06` | 0.03 um (frog sartorius, longitudinal tubules); 30-60 nm (tubular SR/ER, review); 98% of free-SR tubule profiles 70 nm or less (mouse EDL) (Peachey 1965, J Cell Biol 25:209 (PMC2106683); Al-Qusairi and Laporte 2011, Skelet Muscle (PMC3156648); Boncompagni et al. 2010, Aging Cell (PMC2980556), Table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC2106683/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC3156648/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC2980556/) | measured |
| nucleus: length and width | `NUCLEUS: [10, 3]` | myonuclear length 11-25 um, elongated, lying just under the sarcolemma; over 100 myonuclei per mm of human fibre (Van der Meer et al., review Is the myonuclear domain size fixed (MMU e-space); https://e-space.mmu.ac.uk/595925/2/nucleardomainreview.pdf). Weak: seen in a search-result snippet; species of the 11-25 um range not stated (the review's own measurements are rat). Width 3 was not found | measured |
| mitochondrion | `MITO: [1.0, 0.5]` | intermyofibrillar mitochondria cross-sectional size 0.27 +/- 0.20 um2; mainly in the I band on each side of the Z line (J Appl Physiol 2013, Mitochondrial morphology, topology and membrane interactions in skeletal muscle (PMC3544498); https://pmc.ncbi.nlm.nih.gov/articles/PMC3544498/). Animal: mouse soleus. Paired position beside the Z line is confirmed by human and mouse EM figure legends (snippets) | measured |
| capillary | `CAP: 6` | capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, 20.1 Structure and Function of Blood Vessels; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Sarcomere

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 200,000 times life size | `U: 2e-4` |  | choice |
| sarcomere at rest | `SL: 2400` | each sarcomere approximately 2 um; human vastus lateralis in vivo 2.84 +/- 0.16 um at rest (knee 50 deg); human optimal length about 2.64 um (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; Chen et al. 2016 J Biomech (snippet); https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle). 2400 nm lies between the textbook 2 um (20% lower, page read) and direct in-vivo human measurements of 2.6-2.85 um (snippets) | measured |
| thick filament: length, diameter | `THICK: [1650, 15]` | 1.65 um long, the same in every vertebrate muscle (PMC5034364); reference: 15 nm thick | measured |
| thin filament: length, diameter | `THIN: [1100, 8]` | variable, about 1.0-1.3 um in human muscle (same review); reference: 7-8 nm thick | measured |
| thick filaments stand in a hexagonal array | `LATTICE: 42` | the arrangement (NBK28204); reference: about 42 nm apart | measured |
| myosin heads: one crown of three pairs every 14.3 nm, none in the middle 160 nm | `CROWN: 14.3, BARE: 160` | crowns of heads separated by 14.3 nm, repeat 42.9 nm, three myosin molecules per crown; bare zone about 160 nm wide (Luther and Squire 2014 Biology (PMC4280514); Taylor et al. 2015 PNAS 112:E3806 (PMC4517226); https://pmc.ncbi.nlm.nih.gov/articles/PMC4280514/) | measured |
| tropomyosin spans seven actins, with one troponin: every 38.5 nm along the thin filament | `TROPONIN: 38.5` | 38.5 nm long tropomyosin coiled coil spanning seven successive actins; one troponin for every seven actins (Tobacman 2021, Biophys J (PMC7820733); https://pmc.ncbi.nlm.nih.gov/articles/PMC7820733/) | measured |

## Muscle filaments: actin, myosin, troponin

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 8 million times life size | `U: 0.008` |  | choice |
| the thick filament here: its shaft (the packed tails) across, and across with the folded heads | `THICK: [14.2, 33.7]` | 14.2 nm and 33.7 nm in the human cardiac thick filament; the lengths of tail that lift off the shaft to carry the heads (S2, residues 844 to about 1200) reach 22.5 nm (our measurement of the coordinates of PDB 8G4L; https://www.rcsb.org/structure/8G4L) | measured |
| from one crown of heads to the next along the thick filament | `CROWN: 14.3` | 14.0 and 14.9 nm between the three crowns of the structure (our measurement of the coordinates of PDB 8G4L); published as 14.3 nm, with a repeat of 42.9 nm | measured |
| myosin molecules, strands of titin and molecules of myosin-binding protein C in the stretch shown | `COUNT: [39, 6, 3]` | 39, 6 and 3 (PDB 8G4L) | measured |
| the thin filament: across, and the rise from one actin to the next | `THIN: [8.4, 2.74]` | 8.4 nm and 2.74 nm (our measurement of the coordinates of PDB 6KN8; https://www.rcsb.org/structure/6KN8) | measured |
| tropomyosin: its repeat along the filament, one molecule for seven actins of a strand | `TROPOMYOSIN: 38.4` | 14 x 2.74 = 38.4 nm; one chain as modelled (274 of its 284 residues) is 36.4 nm end to end, and 39.2 nm is the span of the molecules of both strands taken together (our measurement of the coordinates of PDB 6KN8) | measured |
| how well the actins under the bound heads fit the actins of the thin filament they are set on | `FIT: 0.12` | 0.12 nm root-mean-square over the alpha carbons of five actins (our fit of PDB 7JH7 on PDB 6KN8) | measured |
| from the axis of a thick filament to the axis of a thin filament beside it | `APART: 24.2` | thick filaments stand about 42 nm apart in a hexagonal array with a thin filament at the centre of each triangle, which is 42 / 1.73 = 24 nm from each | reference |

## Cardiac muscle

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 4000 times life size | `U: 0.004` |  | choice |
| sarcomere, Z line to Z line | `SL: 2.0` | 2.0-2.3 um in human ventricular cells (PMC2833295) | measured |
| half-width and half-thickness of a cell | `A: 10, B: 6.5` | human ventricular cells are about 20 um wide (21 +- 2, PMC2833295); "120 x 20 x 10 um" in a review (PMC4295200) | measured |
| cell length | `LEN: [100, 150]` | 141-148 um in healthy human ventricle, commonly given as 100-150 | measured |
| myofibril diameter | `FIBRIL: 1.2` | myofibrils 1-2 um in diameter (vertebrate striated muscle, skeletal or cardiac) (Al-Khayat 2013, Glob Cardiol Sci Pract (PMC3963759); https://pmc.ncbi.nlm.nih.gov/articles/PMC3963759/) | measured |
| mitochondrion: width and length | `MITO: [1.0, 1.9]` | 0.5-1 um by 1-2 um, in rows between the myofibrils (PMC4295200) | measured |
| T tubule diameter | `TT: 0.32` | 317 +- 24 nm in human ventricle (PMC6251183) | measured |
| tubule of the sarcoplasmic reticulum | `SR: 0.05` | SR tubules about 40 nm in diameter (rat ventricle); lumen of connecting SR tubules about 30 nm (rabbit ventricle) (Kong et al. 2013, PLoS Comput Biol (PMC3585382), citing Ogata and Yamasaki 1990, Anat Rec 228:277; Brochet et al. 2005, PNAS (PMC548797); https://pmc.ncbi.nlm.nih.gov/articles/PMC3585382/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC548797/). Animal data only (rat, rabbit); no human value found | measured |
| Z line thickness | `Z: 0.12` | slow and cardiac muscle Z-discs ~100-140 nm wide (fast muscle ~30-50 nm) (Luther 2009, J Muscle Res Cell Motil (PMC2799012); https://pmc.ncbi.nlm.nih.gov/articles/PMC2799012/) | measured |
| nucleus, length and width | `NUCLEUS: [14, 5]` | nuclei of human cardiac myocytes: average length 15-16 um, width approximately 4-5 um (Zach et al. 2016, PLoS One (PMC4978441); https://pmc.ncbi.nlm.nih.gov/articles/PMC4978441/) | measured |
| capillary, outer diameter | `CAP: 6` | blood capillary diameter 6.2 +/- 1.9 (newborn), 6.2 +/- 1.6 (children), 6.5 +/- 1.5 um (adults), human atrial myocardium (Popescu et al. 2015, J Cell Mol Med (PMC4288347), Table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC4288347/). The usual-value remark about one capillary per myocyte was not checked | measured |
| gap junction plaque and desmosome, across | `GAP: 0.6, DESMO: 0.36` | gap junction length by TEM 0.51 +/- 0.034 um (IQR 0.26-0.63) in interplicate region, 0.21 +/- 0.022 um in plicate region; desmosomes typically 0.2-0.5 um in diameter (Moise et al. 2021, J Gen Physiol (PMC8287520), Table 1; Yeruva and Waschke 2023, J Anat (PMC9773171); https://pmc.ncbi.nlm.nih.gov/articles/PMC8287520/) | measured |

## Smooth muscle

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 3000 times life size | `U: 3e-3` |  | choice |
| a cell: length, and width at the middle | `CELL: [130, 7]` | Length: fibers range from about 30 to 200 um (OpenStax). Diameter: 5 to 10 um, length 50 to 250 um (Britannica) (OpenStax Anatomy & Physiology 2e sec 10.8; Britannica, Muscle: structure and organization; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-8-smooth-muscle). Width 7 um: Britannica figure seen in a search-result snippet only (page itself returned 403: https://www.britannica.com/science/muscle/Structure-and-organization); SIU histology page (read) says only a few microns in diameter. The 500 um pregnant-uterus figure was not checked | measured |
| nucleus: length and width | `NUCLEUS: [15, 3]` | Smooth muscle nuclei cut across appear as round dots about 3-4 um; nucleus elongated, cigar-shaped (no length given) (SIU School of Medicine histology, Smooth muscle; https://histology.siu.edu/ssb/smoothm.htm) | measured |
| dense body | `DENSE: 0.7` | Dense bodies are elongated, sometimes appearing as chains up to 1.5 microns in length; continuous across the cell for 200 to 300 nm (Bond & Somlyo 1982, J Cell Biol 95:403 (PMC2112980); https://pmc.ncbi.nlm.nih.gov/articles/PMC2112980). Animal: RABBIT vas deferens and portal vein, not human | measured |
| gap junction plaque | `GAP: 0.8` | Nexuses range in area from less than 0.1 to approximately 1.5 um2 (a disc 0.8 um across is 0.5 um2) (Gabella & Blundell 1979, J Cell Biol 82:239; https://rupress.org/jcb/article/82/1/239/59159/Nexuses-between-the-smooth-muscle-cells-of-the). Animal: GUINEA-PIG ileum circular muscle, not human | measured |
| a swelling (varicosity) of the nerve fibre | `VARICOSITY: 1.6` | Varicosities 0.5-2.0 um in diameter and 1 to 3 um in length (Goyal & Chaudhury 2013, Auton Neurosci 176:11 (PMC3677731); https://pmc.ncbi.nlm.nih.gov/articles/PMC3677731/) | measured |
| how many times too thick the filaments are drawn | `FILAMENT_DRAWN: 6` |  | choice |

## Airway wall: cilia and mucus

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 900 times life size | `U: 9e-4` |  | choice |
| height of the lining, and width of one of its cells | `EPI: 50, CELL: 8.4` | human trachea surface epithelium height 50-100 um (human distal airways 15 um) (Meyerholz and Reznikov 2022, Vet Pathol (PMC11441722), Table 1; https://pmc.ncbi.nlm.nih.gov/articles/PMC11441722/). CELL 8.4 (cell width) not covered by any source found: unchecked | measured |
| cilia: length and width | `CILIA: [6, 0.25]` | ~200 to 300 cilia per cell, each 0.2 to 0.3 um in diameter, 6 to 7 um long in the upper airways (about 4 um in smaller airways) (Tilley et al. 2015, Annu Rev Physiol (PMC4465242); https://pmc.ncbi.nlm.nih.gov/articles/PMC4465242) | measured |
| how many times too thick the cilia are drawn | `CILIA_DRAWN: 2` |  | choice |
| one goblet cell among this many cells | `GOBLET_IN: 6` | goblet cells 9% of surface epithelium in human trachea (0-2% in distal airways); adult airways up to 25% goblet cells, 50-70% ciliated (Meyerholz and Reznikov 2022, Vet Pathol (PMC11441722), Table 1; Schamberger et al. 2015, Sci Rep (PMC4313097); https://pmc.ncbi.nlm.nih.gov/articles/PMC11441722/) | measured |
| from the surface of the lining down to the cartilage | `TO_CART: 400` | 364-454 um in the main bronchi of living people, by optical coherence tomography (Front Cell Infect Microbiol 2023, Table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC10720589/) | measured |
| how much of that depth the glands are given in the drawing; the loose tissue takes what the lining, muscle and glands leave | `GLANDS_DRAWN: 110` |  | choice |
| how much of the cartilage plate is drawn: only its top. In the main bronchi of living people a plate is 0.9-1.25 mm thick by optical coherence tomography (Front Cell Infect Microbiol 2023, PMC10720589, Table 2) | `CART_DRAWN: 260` |  | choice |
| the smooth muscle layer | `MUSCLE: 40` | median 36 um (24-42) in 69 people without asthma, airways of all sizes together (James et al. 2009, Eur Respir J; https://pubmed.ncbi.nlm.nih.gov/19282340/) | measured |
| capillary, and an acinus of the gland | `CAP: 8, ACINUS: 40` | capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Alveoli

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 300 times life size | `U: 3e-4` |  | choice |
| an alveolus, across | `ALVEOLUS: 200` | an alveolus is approximately 200 um in diameter; alveolar sacs 250 um (OpenStax Anatomy and Physiology 2e, section 22.1; Hsia, Hyde and Weibel 2016, Compr Physiol (PMC5026132); https://openstax.org/books/anatomy-and-physiology-2e/pages/22-1-organs-and-structures-of-the-respiratory-system) | measured |
| respiratory bronchiole, across | `BRONCHIOLE: 400` | inner diameter of human acinar airways decreases from ~500 um (transitional bronchiole) to 270 um (generation 10) (Hsia, Hyde and Weibel 2016, Compr Physiol (PMC5026132); https://pmc.ncbi.nlm.nih.gov/articles/PMC5026132/) | measured |
| capillary | `CAP: 8` | capillary lumen 5-10 um; human erythrocytes are of a similar size as the diameter of alveolar capillaries (OpenStax Anatomy and Physiology 2e, section 20.1; Hsia, Hyde and Weibel 2016 (PMC5026132); https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |
| type II cell, and a macrophage | `TYPE2: 10, MACROPHAGE: 20` | alveolar macrophage diameter 21.2 +/- 0.3 um (human); type 2 alveolar cell edge length 9.34 um, macrophage radius 10.6 um (human parameter table) (BioNumbers BNID 103565 (Krombach et al. 1997, Environ Health Perspect); Blickensdorf et al. 2019, Front Immunol (PMC6370618), Table 1; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=103565) | measured |
| arteriole and venule beside the bronchiole | `VESSEL: 90` | venule generally 8-100 um in diameter; arteriole lumen averaging 30 um or less (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |
| the barrier between air and blood (not drawn: thinner than a line at this scale) | `BARRIER: 0.5` | air-blood tissue barrier harmonic mean thickness 0.62 +/- 0.04 um (arithmetic mean 2.2 um); respiratory membrane approximately 0.5 um thick (Hsia, Hyde and Weibel 2016, Compr Physiol (PMC5026132), Table 1; OpenStax Anatomy and Physiology 2e, section 22.1; https://pmc.ncbi.nlm.nih.gov/articles/PMC5026132/) | measured |

## Lung: a real block of alveoli

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1,000 times life size | `U: 0.001` |  | choice |
| the block shown: its side (um), the size of a voxel (um), its volume (cubic mm); the side (mm) and the volume (cubic mm) of the larger cube round it in which the measurements were made | `BLOCK: [749.7, 2.45, 0.421, 1.254, 1.974] as number[]` | 306 voxels of 2.45 um, so 749.7 um; 0.421 cubic mm; 1.254 mm and 1.974 cubic mm (our measurement of the Human Organ Atlas data set "Zoom at 2.45um in the lower basal lobe of the left lung from the body donor LADAF-2020-27"; https://doi.org/10.15151/ESRF-DC-572194514) | measured |
| the donor's age in years | `AGE: 94` | 94, female, donor LADAF-2020-27 (the record of the same data set; https://human-organ-atlas.esrf.fr) | measured |
| share of the volume that is air space and that is tissue, in the larger cube; the air space's share of the block shown | `AIR: [0.872, 0.128, 0.847] as number[]` | 87.2% and 12.8%; 84.7% (our measurement of the same data set) | measured |
| surface of the walls: for each cubic mm (square mm); in the whole block shown (square mm); the six faces of that block, for comparison (square mm) | `SURFACE: [17.0, 7.25, 3.37] as number[]` | 17.0; 7.25; 3.37 (our measurement of the same data set, at full detail, the faces of the cube left out) | measured |
| thickness of the walls (um): the median; the values that 5% and 95% of the wall lie under; twice the tissue volume over the surface, with the vessel's tissue counted in | `WALL: [12.6, 5.7, 19.0, 15.0] as number[]` | 12.6; 5.7 and 19.0; 15.0 (our measurement of the same data set: twice the distance from the middle of the wall to the air, the vessel left out) | measured |
| the thinnest wall the scan can show (um): about two voxels; a thinner wall falls below the threshold. Our estimate, not a measurement | `LIMIT: 5` |  | choice |
| compartments of the air space in the larger cube: their number; for each cubic mm; their number with a finer and a coarser setting of the rule; across, as the widest ball that fits (um): the median and the quartiles | `SPACES: [77, 39, 122, 58, 197, 132, 290] as number[]` | 77; 39; 122 and 58; 197, 132 and 290 (our measurement of the same data set) | measured |
| mouths between compartments in the larger cube: their number; across, as the circle of equal area (um): the median and the quartiles | `MOUTHS: [74, 100, 62, 202] as number[]` | 74; 100, 62 and 202 (our measurement of the same data set; areas counted in faces of 4.9 um, so approximate) | measured |
| the mean straight path through air from wall to wall (um): four times the air volume over the surface | `CHORD: 205` | 205 (our measurement of the same data set) | measured |
| the duct: long (um); the widest ball that fits (um); its usual cross-section, as the circle of equal area (um); its volume (cubic mm); with the finer setting of the rule, its chambers: their number, the narrowest and the widest (um), and the openings between them, the narrowest and the widest (um) | `DUCT: [875, 316, 398, 0.108, 4, 248, 316, 312, 388] as number[]` | 875; 316; 398; 0.108; 4 chambers of 248 to 316; openings of 312 to 388 (our measurement of the same data set) | measured |
| the mouths through which the duct runs on into two further compartments, across (um) | `NEXT: [316, 268] as number[]` | 316 and 268 (our measurement of the same data set) | measured |
| compartments that open into the duct by a narrow mouth: their number; their mouths, the narrowest and the widest (um); the compartments across, the narrowest and the widest (um); of the two that are shown, the mouths (um) and the widths (um) | `SIDE: [4, 49, 88, 249, 417, 88, 68, 249, 311] as number[]` | 4; 49 to 88; 249 to 417; 88 and 68; 249 and 311 (our measurement of the same data set) | measured |
| the vessel: across (um), the median along its length, the values a tenth and nine tenths of its length lie under, and its widest place; from end to end inside the block (um); its share of the tissue of the block | `VESSEL: [83, 54, 120, 140, 950, 0.28] as number[]` | 83; 54 and 120; 140; 950; 28% (our measurement of the same data set: tissue at least 50 um thick in one connected piece) | measured |
| share of the cut plane that passes through tissue | `CUT: 0.11` | 11% (our measurement of the same data set) | measured |
| figures the scan cannot give, as the drawn scene "Alveoli" states them, with its sources: alveoli in the two lungs (millions); their surface (square metres); an alveolus across (um); the barrier between air and blood (um); a capillary across (um); the anatomical dead space (mL). Not | `TEXT: [480, 70, 200, 0.5, 8, 150] as number[]` | here | measured |

## Blood

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 5000 times life size | `U: 5e-3` |  | choice |
| red blood cell: across, and thick at the rim (thinner in the middle) | `RBC: [7.8, 2.5]` | 7.5 to 8.7 um in diameter and 1.7 to 2.2 um in thickness (Diez-Silva et al. 2010, MRS Bull (PMC2998922); https://pmc.ncbi.nlm.nih.gov/articles/PMC2998922/) | measured |
| white cells, across | `NEUTROPHIL: 12, EOSINOPHIL: 13, BASOPHIL: 11, LYMPHOCYTE: 8, MONOCYTE: 17` | neutrophils 12-15 um, eosinophils 12-15 um, basophils 10-12 um, small lymphocytes 6-9 um, monocytes 12-20 um (Histology Guide (Sorenson and Brelje, Univ. of Minnesota), blood smear MH 033hr; https://histologyguide.com/slideview/MH-033hr-blood-smear/07-slide-1.html) | measured |
| platelet | `PLATELET: 2.5` | platelets 2-4 um in diameter (OpenStax Anatomy and Physiology 2e, section 18.4; same range in Histology Guide blood smear page; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-4-leukocytes-and-platelets) | measured |
| the venule they are in | `VESSEL: 44` | a venule is generally 8-100 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## White cells: three real cells

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 20,000 times life size | `U: 0.02` |  | choice |
| the membrane is drawn as a shell this thick (um), and is about this thick in life (um); it and the ER are kept only below this share of each cell's height above the coverslip. A drawing choice (the real thickness is the 5 nm of the scene "A real cell: a slice of a human cell") | `SHELL: [0.2, 0.005, 1 / 3]` |  | choice |
| endosomes, lysosomes and lipid droplets are counted when the ball of equal volume is at least the first width (um) and drawn when it is at least the second. A drawing choice | `FLOOR: [0.15, 0.25]` |  | choice |
| a resting lymphocyte and a monocyte of the blood, across (um) | `BLOOD: [6, 9, 12, 20] as number[]` | small lymphocytes 6-9 um, monocytes 12-20 um (Histology Guide (Sorenson and Brelje, Univ. of Minnesota), blood smear MH 033hr; https://histologyguide.com/slideview/MH-033hr-blood-smear/07-slide-1.html) | measured |
| the T lymphocyte (Jurkat): volume (cubic um); the ball of that volume, across; long, wide and high with its tail; the body alone, long, wide and high (um); its surface (square um) | `T: [609, 10.5, 22.8, 12.3, 7.0, 15.7, 10.8, 6.7, 510] as number[]` | 609; 10.5; 22.8 by 12.3 by 7.0; 15.7 by 10.8 by 6.7; 510 (our measurement of the OpenOrganelle data set jrc_jurkat-1; https://doi.org/10.25378/janelia.13117697) | measured |
| its nucleus: volume (cubic um), share of the cell, long, wide, high (um), share of its convex hull that it fills; the cytoplasm left (cubic um) | `T_NUCLEUS: [290, 0.476, 11.5, 9.1, 5.7, 0.94, 319] as number[]` | 290; 47.6%; 11.5 by 9.1 by 5.7; 94%; 319 (our measurement of the same data set) | measured |
| its mitochondria: pieces, share of the cell, share of the cytoplasm, mean thickness (um); its ER outside the nuclear envelope and its Golgi apparatus, as shares of the cytoplasm and (Golgi) in cubic um | `T_INSIDE: [120, 0.053, 0.1, 0.51, 0.069, 0.014, 4.4] as number[]` | 120; 5.3%; 10.0%; 0.51; 6.9%; 1.4% and 4.4 (our measurement of the same data set, volumes at 16 nm) | measured |
| its endosomes counted and drawn; its lipid droplets counted, drawn, and their volume (cubic um); lysosomes marked | `T_BAGS: [543, 127, 180, 79, 2.8, 0] as number[]` | 543 and 127; 180, 79 and 2.8; 3 specks of 0.04 cubic um together, none of them drawn (our measurement of the same data set) | measured |
| the macrophage (THP-1): volume (cubic um); the ball of that volume, across; long, wide, high (um); its footprint and its surface (square um) | `M: [1697, 14.8, 33.3, 26.9, 6.3, 719, 1716] as number[]` | 1,697; 14.8; 33.3 by 26.9 by 6.3; 719; 1,716 (our measurement of the OpenOrganelle data set jrc_macrophage-2; https://doi.org/10.25378/janelia.13117745) | measured |
| its nucleus: volume (cubic um), share of the cell, long, wide, high (um), share of its convex hull that it fills; the cytoplasm left (cubic um) | `M_NUCLEUS: [391, 0.231, 17.3, 12.8, 4.2, 0.82, 1306] as number[]` | 391; 23.1%; 17.3 by 12.8 by 4.2; 82%; 1,306 (our measurement of the same data set) | measured |
| its mitochondria: pieces, share of the cell, share of the cytoplasm, mean thickness (um); its ER outside the nuclear envelope and its Golgi apparatus, as shares of the cytoplasm and (Golgi) in cubic um | `M_INSIDE: [526, 0.032, 0.042, 0.29, 0.129, 0.009, 12.3] as number[]` | 526; 3.2%; 4.2%; 0.29; 12.9%; 0.9% and 12.3 (our measurement of the same data set, volumes at 16 nm) | measured |
| its lysosomes: counted, drawn, volume (cubic um), share of the cytoplasm, the largest across (um); its endosomes counted and drawn; its lipid droplets counted, drawn and their volume (cubic um) | `M_BAGS: [1636, 346, 17.1, 0.013, 1.3, 1670, 540, 242, 116, 2.5] as number[]` | 1,636, 346, 17.1, 1.3%, 1.3; 1,670 and 540; 242, 116 and 2.5 (our measurement of the same data set) | measured |
| the killer T cell: volume (cubic um); the ball of that volume, across; long, wide, high (um); its surface, and the part of it within 0.15 um of the cancer cell (square um, and as a share) | `K: [603, 10.5, 20.4, 14.4, 8.5, 685, 194, 0.28] as number[]` | 603; 10.5; 20.4 by 14.4 by 8.5; 685; 194, 28% (our measurement of the OpenOrganelle data set jrc_ctl-id8-2; https://doi.org/10.6084/m9.figshare.19196318) | measured |
| its nucleus: volume (cubic um), share of the cell, long, wide, high (um) | `K_NUCLEUS: [146, 0.24, 9.7, 6.4, 5.0] as number[]` | 146; 24%; 9.7 by 6.4 by 5.0, for the space enclosed by the envelope label, which has holes that our own rule bridges (our measurement of the same data set) | measured |
| distance from the middle of the contact to the centre of the nucleus, of the Golgi apparatus and of the centrosome (um) | `K_TURNED: [4.7, 3.6, 2.7] as number[]` | 4.7, 3.6 and 2.7 (our measurement of the same data set) | measured |
| its lytic granules (the "lysosome" label): connected pieces, volume (cubic um), share of the cell, the smallest and the largest across (um, as balls of equal volume) | `K_GRANULES: [17, 27.1, 0.045, 0.3, 2.5] as number[]` | 17; 27.1; 4.5%; 0.3 and 2.5 (our measurement of the same data set) | measured |
| its mitochondria: pieces and share of the cell; its ER as a share of the cytoplasm; its Golgi apparatus (cubic um) | `K_INSIDE: [30, 0.024, 0.016, 1.7] as number[]` | 30 and 2.4%; 1.6%; 1.7 (our measurement of the same data set, volumes at 16 nm) | measured |
| the cancer cell: the volume of it inside the imaged block (cubic um), which it leaves on three sides; how far from the T cell it is drawn (um) | `TARGET: [4879, 3] as number[]` | 4,879, in a block 50 by 9 by 62.9 um; 3 (our measurement of the same data set; the last is a drawing choice) | measured |
| share of the ER that lies below the cut and is therefore drawn, in the T lymphocyte and in the macrophage; how far its thinned surface was pushed out again to hold the labelled volume (um) | `ER_DRAWN: [0.54, 0.64, 0.04, 0.08] as number[]` | 54% and 64%; 0.04 and 0.08 (our measurement of jrc_jurkat-1 and jrc_macrophage-2) | measured |
| the most any thinned surface was pushed out along its normals so that it encloses its labelled volume again (um) | `PUSHED: 0.08` | 0.083, the macrophage's ER; small organelles at most 0.06, mitochondria at most 0.04 (our measurement, pipeline/scans/whitecells/measurements.json) | measured |
| the lysosomes drawn in the macrophage: shortest axis over longest (of the spread of each one's voxels), at the median; the same for its endosomes and droplets | `LYSO_SHAPE: [0.16, 0.6, 0.64] as number[]` | 0.16; 0.60 and 0.64 (our measurement of jrc_macrophage-2) | measured |

## Artery, capillaries and vein

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 200 times life size | `U: 2e-4` |  | choice |
| a small muscular artery: lumen, and its wall | `ARTERY: [500, 130]` | muscular arteries typically range from 0.1 mm to 10 mm in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |
| the vein that runs with it: its lumen | `VEIN: 700` | small veins are 0.1-1 mm across; seen in a search result only (StatPearls, Histology, Blood Vascular System) | measured |
| the wall of that vein | `VEIN_WALL: 70` | a tenth of the lumen in the standard table of vessels (a vein of 5 mm has a wall of 0.5 mm; a venule of 20 um, 2 um); no measurement of a vein of this size itself was found (table derived from Ganong's Review of Medical Physiology, in Bevelacqua 2015, PeerJ 3:e1143, Table 3; https://pmc.ncbi.nlm.nih.gov/articles/PMC4540027/) | measured |
| arteriole, capillary, venule | `ARTERIOLE: 30, CAP: 8, VENULE: 40` | arteriole lumen averaging 30 um or less; capillary lumen 5-10 um; venule 8-100 um (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Fetal circulation

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 1.6 times life size | `U: 1.6e-3` |  | choice |
| the heart, across | `HEART: 40` | heart width (cm) = 0.12 x gestational age (weeks) - 0.76, i.e. 40 mm at 40 weeks, 38 mm at 38 weeks (Lussier EC et al., PLoS One 2020;15:e0233179 (PMC7316227), Table 1; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=7316227&rettype=xml) | measured |
| vessels, across: umbilical vein, an umbilical artery, ductus venosus, ductus arteriosus, aorta, pulmonary trunk, venae cavae | `UV: 8, UA: 4, DV: 2, DA: 5, AORTA: 7, PT: 8, CAVA: 6` | UV area 52.1 mm2 (= 8.1 mm across) and each UA area 15.2-15.5 mm2 (= 4.4 mm) after 30 weeks; DV 1.81 mm after 30 weeks; DA 3.6 mm (Lussier, 38 wk) to 6.3 mm (Garcia-Canadilla, 40 wk); aorta 6.3 mm annulus (38 wk), 8.7 mm ascending and 6.6 mm descending (40 wk); pulmonary 7.5 mm annulus (38 wk), 9.2 mm main artery (40 wk); SVC median 5.2 mm at 40 wk (2.5th-97.5th: 3.7-6.8); IVC 4.3 mm in third-trimester controls (Rostamzadeh S et al., Iran J Radiol 2015 (PMC4623771); Pokharel P, Ansari MA, JNMA 2017 (PMID 28598448, abstract); Lussier EC et al., PLoS One 2020 (PMC7316227); Garcia-Canadilla P et al., PLoS Comput Biol 2014 (PMC4055406), Table 1; Stefopoulou M et al., Front Pediatr 2021 (PMC8289903), Table 2; Ayas Ozkan M et al., J Clin Med 2026 (PMC12898270); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=4623771&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=28598448&rettype=abstract&retmode=text ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=7316227&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=4055406&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=8289903&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=12898270&rettype=xml) | measured |
| foramen ovale | `FO: 6` | mean foramen ovale width increased from 3 mm at 18 weeks to 6 mm at term (Kiserud T, Rasmussen S, Ultrasound Obstet Gynecol 2001;17:119 (PMID 11251919, abstract); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=11251919&rettype=abstract&retmode=text) | measured |
| the placenta: across and thick | `PLACENTA: [200, 25]` | normal placenta about 22 cm in diameter, 2 to 2.5 cm thick (Rathbun KM, Hildebrand JP, Placenta Abnormalities, StatPearls 2022 (PMID 29083591, abstract); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=29083591&rettype=abstract&retmode=text). Another StatPearls page (20 cm by 3 cm) was seen only in a search snippet | measured |
| length of umbilical cord drawn; in life it is about 500-600 mm and coiled | `CORD_DRAWN: 150` |  | choice |

## Fetal heart and great vessels (real)

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 14 times the size of the atlas | `U: 0.014` |  | choice |
| the fetuses that were averaged: their age in weeks of gestation, from and to, and how many | `AGE: [29, 34], FETUSES: [28, 29]` | "third-trimester singleton pregnancies (gestational age 29 to 34 weeks)"; 29 fetuses without reported anomalies by the atlas's README, 28 healthy controls by the paper's abstract (Uus et al. 2022, J Cardiovasc Magn Reson 24:71; https://doi.org/10.1186/s12968-022-00902-z) | measured |
| everything labelled: across, high, front to back (mm); and the size of a voxel | `ALL: [36.0, 65.4, 48.6], VOXEL: 0.6` | 36.0 by 65.4 by 48.6 mm; 0.6 mm (our measurement of the KCL fetal heart MRI atlas, normal heart; https://gin.g-node.org/kcl_cdb/fetal_heart_mri_atlases) | measured |
| the blood of the four chambers together: across, high, front to back (mm) and its volume (mL) | `HEART: [34.8, 26.4, 38.4, 10.1] as number[]` | 34.8 by 26.4 by 38.4 mm; 10.1 mL (our measurement of the same atlas) | measured |
| blood in the right atrium, right ventricle, left atrium and left ventricle (mL) | `BLOOD: [3.25, 2.8, 1.63, 2.38] as number[]` | 3.25, 2.80, 1.63 and 2.38 mL, a blur over the whole heartbeat (our measurement of the same atlas) | measured |
| least distance between the blood of the two atria, and of the two ventricles (mm) | `GAP: [1.5, 2.8]` | 1.5 and 2.8 mm, with nothing labelled between (our measurement of the same atlas) | measured |
| pulmonary trunk: across and long (mm) | `TRUNK: [7.9, 9.5]` | 7.9 mm (6.8 to 8.3), 9.5 mm from the ventricle to where it divides (our measurement of the same atlas: the circle of equal area on sections across the vessel) | measured |
| the aorta, across (mm): ascending part and arch; its narrowest place, the isthmus, and the length that is under 4 mm; descending part | `AORTA: [5.4, 3.0, 5, 5.8] as number[]` | 5.4 (4.9 to 6.1); 3.0 and 5 mm; 5.8 (5.6 to 6.0) (our measurement of the same atlas) | measured |
| arterial duct (ductus arteriosus): across, and the length of its label (mm) | `DUCT: [3.8, 15.5]` | 3.8 mm (3.6 to 4.7); 15.5 mm (our measurement of the same atlas) | measured |
| right and left pulmonary artery, across (mm) | `LUNG_ARTERIES: [2.6, 2.8]` | 2.6 and 2.8 mm (our measurement of the same atlas) | measured |
| pulmonary veins: separate pieces labelled, and the blood in them (mL) | `LUNG_VEINS: [4, 0.13]` | 4 pieces, two on each side (82 to 217 voxels each), and a fifth piece that is one stray voxel; 0.13 mL (our measurement of the same atlas) | measured |
| brachiocephalic, left common carotid and left subclavian artery, across (mm) | `ARCH_BRANCHES: [2.8, 2.2, 2.3] as number[]` | 2.8, 2.2 and 2.3 mm; at 3 to 5 voxels across these are good to about 0.6 mm (our measurement of the same atlas) | measured |
| superior vena cava, across; inferior vena cava, across, at its widest, and the length labelled (mm) | `SVC: 5.0, IVC: [3.4, 5.3, 22] as number[]` | 5.0; 3.4, 5.3 and about 22 (our measurement of the same atlas) | measured |
| left brachiocephalic (innominate) vein, arch of the azygos vein, and trachea, across (mm) | `OTHERS: [3.1, 2.3, 3.5] as number[]` | 3.1, 2.3 and 3.5 mm (our measurement of the same atlas) | measured |
| length of descending aorta labelled (mm) | `DESCENDING: 46` | 46 mm along the middle of the label (its height alone is 45.6 mm; the 39 mm of length_mm is the path through its skeleton, which stops short of both ends) (our measurement of the same atlas) | measured |

## Lymph node

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 22 times the size of the model | `U: 0.022` |  | choice |
| the model shown: long, across, thick, as its makers publish it | `MODEL: [19.6, 11.6, 9.3]` | 19.6 by 11.6 by 9.3 mm (our measurement of the HuBMAP Human Reference Atlas lymph node, v1.4; https://doi.org/10.48539/HBM425.PTPB.732). The node that was imaged was a mouse's, about a tenth of this; the atlas enlarged it to the size of a human node | measured |
| follicles in it, and the largest as a share of the node's length | `FOLLICLES: [14, 0.17]` | 14 follicles, the largest 17% of the node's length, the median 12% (our measurement of the same model) | measured |
| share of the node's volume taken by the paracortex, the medulla, the follicles and the blood vessels | `SHARE: [0.31, 0.3, 0.1, 0.06]` | 31%, 30%, 10% and 6% (our measurement of the same model) | measured |

## Spleen: white and red pulp

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 250 times life size | `U: 2.5e-4` |  | choice |
| follicle and its germinal centre, across | `FOLLICLE: 220, GERMINAL: 115` | mean follicle diameter 214-224 +/- 45 um (Milicevic et al. 2010, Pathol Oncol Res); the germinal centre is drawn in proportion | measured |
| the sheath of T cells round the central arteriole, across | `SHEATH: 280` | 100-300 um; no measurement found in any species (and one study reports that in humans the sheath is not continuous) | reference |
| the central arteriole | `ARTERIOLE: 50` | 54 um in the golden hamster; 80-100 um in the rat; no human figure found (Hasan et al. 2023, Open Vet J; https://pmc.ncbi.nlm.nih.gov/articles/PMC10072836/) | measured |
| marginal zone, thickness | `MARGINAL: 50` | 10-50 um in humans by scanning electron microscopy of dried tissue (so if anything an underestimate); 55 um in the rat; 132 um in the macaque (Yamamoto et al. 1979, Scan Electron Microsc; https://pubmed.ncbi.nlm.nih.gov/524043/) | measured |
| venous sinusoid, across | `SINUS: 20` | 12-20 um in humans, from scanning electron microscopy of dried tissue, so if anything an underestimate (Dao, MacDonald and Asaro 2021, Biomech Model Mechanobiol, from Fujita 1974; https://pmc.ncbi.nlm.nih.gov/articles/PMC8609975/) | measured |
| macrophage | `MACROPHAGE: 20` | human alveolar macrophages 21.2 +/- 0.3 um in diameter (n=10) (BioNumbers 103565, from Krombach et al. 1997; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=103565) | measured |
| capsule | `CAPSULE: 110` | mean capsular thickness 107.71 +/- 8.70, 125.71 +/- 31.29 and 136.39 +/- 6.49 um in three age groups (cadaver study of the human splenic capsule indexed at BVS (sea-167456); https://pesquisa.bvsalud.org/gim/resource/en/sea-167456). Human cadavers; a second study in the same snippet gave 84.6, 117.9 and 132.2 um | measured |

## Spleen: real vessels of the red and white pulp

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 750 times life size | `U: 7.5e-4` |  | choice |
| the three pieces: where the middle of each stands in the file (um) and how large it is | `WHITE: [-424.6, 0, 0, 1000, 1000, 140] as number[], ARTERIOLES: [550, 198.1, 0, 749, 604, 584] as number[], RED: [550, -318.8, 0, 270, 270, 138] as number[]` | a slab 1000 by 1000 by 140 um, a block 749 by 604 by 584 um, a crop 270 by 270 by 138 um (our measurement of Zenodo 6599487 and 4059595; https://doi.org/10.5281/zenodo.6599487). Where they stand beside each other is a drawing choice made in pipeline/scans/spleen/build.py: each piece is moved as a whole, and the three share one half turn about the upright axis | measured |
| half the width of the bars of the drawn frames (um): of the two large pieces, of the small one. A drawing choice | `BAR: [3, 1.2]` |  | choice |
| the sections: their thickness (um); how many made the slab and the crop, and the size of a pixel there (um); how many made the deep block, and its pixel | `SECTIONS: [7, 21, 0.22, 83, 0.5] as number[]` | 7 um; 21 sections at 0.22 um; 83 sections at 0.5 um (Steiniger et al. 2022, Sci Rep 12:16487, and 2021, Histochem Cell Biol 155:341; https://doi.org/10.1038/s41598-022-19885-z) | measured |
| the venous sinuses, in the whole part the authors outlined (361 by 412 by 140 um): their share of the red pulp; their width as four times volume over surface; as the widest ball that fits along their middle lines: median and the middle half (um) | `SINUS: [0.42, 21.9, 13.6, 9.0, 18.7] as number[]` | 42%; 21.9 um; 13.6 um, 9.0 to 18.7 um (our measurement of Zenodo 6599487, file_s5; https://doi.org/10.5281/zenodo.6599487). Wall included | measured |
| the capillaries of the red pulp: width as four times volume over surface; as the widest ball that fits: median and the middle half (um); their share of the tissue | `CAPILLARY: [7.8, 5.3, 3.7, 6.5, 0.032] as number[]` | 7.8 um; 5.3 um, 3.7 to 6.5 um; 3.2% (our measurement of Zenodo 6599487, file_s3). The stained wall after the authors' filtering, not the hollow | measured |
| capillary sheaths in the deep block of 0.58 cubic mm: how many, and for each cubic mm | `SHEATHS: [186, 320]` | 186, of which 105 complete; about 320 (Steiniger et al. 2021, Histochem Cell Biol 155:341, table 1; https://doi.org/10.1007/s00418-020-01924-3). Our count of separate pieces of the same surface is 187 | measured |
| a complete sheath of that block: its length, straight from end to end: median, the middle half, the longest (um); its thickness as four times volume over surface (um), of which the authors' filtering adds about 4 on every side, so up to about 8 in all | `SHEATH: [98, 78, 164, 302, 16.6] as number[]` | 98 um, 78 to 164 um, 302 um; 16.6 um (our measurement of Zenodo 4059595, suppl_file_03, 135 sheaths that do not touch a face of the block; https://doi.org/10.5281/zenodo.4059595). Along the vessel the authors report more than 300 um | measured |
| sheaths in the pieces shown: those fed by the arterioles of the block, and those the red-pulp crop cuts through | `SHEATHS_SHOWN: [37, 8]` | 37 and 8 (our count of separate pieces of the sheath surface in Zenodo 4059595, suppl_file_08, and in the crop of Zenodo 6599487, file_s3) | measured |
| the follicle's mesh of dendritic cells in the plane of the section: long, across (um); the ring of capillaries round the white pulp: wide, high (um) | `FOLLICLE: [386, 240], RING: [872, 891]` | 386 by 240 um; 872 by 891 um (our measurement of Zenodo 6599487, file_s7). Its depth is cut by the slab; no complete follicle is in the data | measured |
| the central artery on one section: across with its wall, and its collapsed hollow (um) | `ARTERY: [75, 120, 30, 85] as number[]` | about 75 by 120 um; about 30 by 85 um (our reading, by eye against a 50 um grid, of section 11 of 21 of Zenodo 6599487, file_s7; not computed) | measured |
| patches the authors marked as open capillary ends: the fewest and the most in a region of 0.14 cubic mm, and the same for each cubic mm; in the red-pulp crop; at the white pulp: those on the ring of capillaries, of all in that slab | `ENDS: [212, 346, 1500, 2500] as number[], ENDS_SHOWN: [55, 80, 211]` | 212 and 346; 1,500 and 2,500; 55; 80 of 211 (our count of Zenodo 6599487, file_s1 to file_s4 and file_s7). The authors counted none and expect the marked ends to be at most half of the true number | measured |
| the B cells: the grid on which we resampled their surface, and the spacing of the sections that carry the stain (um) | `BCELLS: [6, 14]` | 6 um; 14 um (pipeline/scans/spleen/build.py; Steiniger et al. 2021) | measured |

## Thymus

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 280 times life size | `U: 2.8e-4` |  | choice |
| the lobule: across and tall | `LOBULE: [1700, 1400]` | lobule area about 3.0-3.2 x 10^6 um2 (group means; individual cases about 1.2-4.3 x 10^6), i.e. about 2.0 mm across as a circle (1.2-2.3 mm); medullary region about 1.05-1.3 mm across (human infants) (Moreira-Filho et al. 2018, Sci Rep 8:13169 (PMC6120939), Supplementary Figure S4 c and b; https://pmc.ncbi.nlm.nih.gov/articles/PMC6120939/ ; https://static-content.springer.com/esm/art%3A10.1038%2Fs41598-018-31583-3/MediaObjects/41598_2018_31583_MOESM1_ESM.pdf) | measured |
| depth of the cortex | `CORTEX: 330` | mean cortical thickness about 300-350 um in each of four groups; individual cases about 140-430 um (human infants) (Moreira-Filho et al. 2018, Sci Rep 8:13169 (PMC6120939), Supplementary Figure S4 a; https://pmc.ncbi.nlm.nih.gov/articles/PMC6120939/ ; https://static-content.springer.com/esm/art%3A10.1038%2Fs41598-018-31583-3/MediaObjects/41598_2018_31583_MOESM1_ESM.pdf) | measured |
| thymic (Hassall's) corpuscle | `HASSALL: 90` | Hassall corpuscles vary in size from 25 to 200 um in diameter (Bergman, Afifi and Heidger, Atlas of Microscopic Anatomy, Plate 9.169 (anatomyatlases.org); https://anatomyatlases.org/MicroscopicAnatomy/Section09/Plate09169.shtml) | measured |
| thymocyte; epithelial reticular cell; macrophage | `THYMOCYTE: 8, EPITHELIAL: 18, MACROPHAGE: 18` | largest cortical lymphocytes about 9 um; human alveolar macrophages 21.2 +/- 0.3 um (Bergman, Afifi and Heidger, Atlas of Microscopic Anatomy, Plate 9.169; BioNumbers 103565 (Krombach 1997); https://anatomyatlases.org/MicroscopicAnatomy/Section09/Plate09169.shtml). MACROPHAGE 18 um is at the edge of 15% below the 21.2 um alveolar macrophage figure (snippet only, not thymic). EPITHELIAL 18 um not covered: no size for epithelial reticular cells found | measured |
| how many times too large the cells are drawn | `CELL_DRAWN: 2` |  | choice |
| thickness of the slice drawn | `SLICE: 200` |  | choice |

## Molecules of immune recognition

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 14 million times life size | `U: 0.014` |  | choice |
| thickness of a membrane | `THICK: 4` | bilayer thickness 37.5, 39.5, 35.6 and 42.5 A for the membranes of the endoplasmic reticulum, the Golgi, and the basolateral and apical cell surface, by X-ray scattering (Mitra et al. 2004 PNAS 101:4083; https://pmc.ncbi.nlm.nih.gov/articles/PMC384699/). Animal: rat liver cells; no figure for the membrane of a lymphocyte was looked up | measured |
| area of membrane taken by one lipid | `AREA: 0.65` | area per lipid POPC 0.643 nm2 at 303 K, DPPC 0.631 nm2 at 323 K, DMPC 0.599 nm2 (experiment) (Grote and Lyubartsev 2020 J Phys Chem B (PMC7584372), experimental column after Kucerka et al; https://pmc.ncbi.nlm.nih.gov/articles/PMC7584372/) | measured |
| the gap between a T cell and a presenting cell where T cell receptors hold MHC, membrane to membrane: by electron microscopy, and by fluorescence | `GAP_PUBLISHED: [13, 15]` | "a cell-cell separation of ~15 nm, which agrees well with the 13 nm cell-to-cell distance between T cells and conjugated APCs measured by EM" (James and Vale 2012 Nature 487:64; https://pmc.ncbi.nlm.nih.gov/articles/PMC3393772/). Human cell lines carrying a T cell receptor and its MHC | measured |
| the gap drawn, from the face of the T cell's membrane to the face of the presenting cell's: a choice, the least that clears the highest atom of the three complexes by half a nanometre | `GAP_DRAWN: 14.5` | the highest atom stands 14.0 nm above the face of the T cell's membrane (in 3T0E; 13.8 in 8ES8, 13.7 in 1AKJ) (our measurement of the coordinates of PDB 8ES8, 1AKJ and 3T0E in the frame of the membrane of 8ES8) | measured |
| the antibody: wide, tall, deep; one arm (Fab) long; the stem (Fc) long | `IGG: [14.9, 15.0, 6.7, 8.0, 7.7] as number[]` | 14.9 x 15.0 x 6.7 nm; arms 7.9 and 8.2 nm; stem 7.7 nm (our measurement of the coordinates of PDB 1HZH; https://www.rcsb.org/structure/1HZH) | measured |
| its two binding sites: from the middle of one to the middle of the other, between their furthest atoms, and the angle between the two arms (degrees) | `SITES: [13.6, 17.1, 145]` | 13.6 nm, 17.1 nm, 145.2 degrees (our measurement of the coordinates of PDB 1HZH) | measured |
| its chains: residues in a heavy and in a light chain as made, and the residues of the two heavy chains that have coordinates | `CHAINS: [457, 215, 457, 444] as number[]` | 457 and 215; 457 and 444 (PDB 1HZH, entities 1 and 2 and chains H, K; https://www.rcsb.org/structure/1HZH) | measured |
| the hypervariable loops by Kabat's rules: residues in H1, H2, H3, L1, L2, L3 of this antibody, and one binding site across (nm) | `LOOPS: [5, 17, 18, 12, 7, 9, 3.9, 3.3] as number[]` | 5, 17, 18, 12, 7, 9; 3.9 x 3.3 nm (our measurement of the coordinates of PDB 1HZH; the loops found by their sequence) | measured |
| the hinge (the 15 residues EPKSCDKTHTCPPCP): residues with coordinates in each heavy chain, and its length in the first (nm) | `HINGE: [15, 12, 2.7]` | 15 and 12; 2.7 nm (our measurement of the coordinates of PDB 1HZH) | measured |
| its disulphide bridges (sulphur atoms under 0.25 nm apart): inside one chain, heavy chain to light chain, heavy chain to heavy chain; and how far apart the sulphur atoms of the second pair of hinge cysteines lie (nm) | `BRIDGES: [12, 2, 1, 1.86] as number[]` | 12, 2 and 1; 1.86 nm (our measurement of the coordinates of PDB 1HZH) | measured |
| sugar residues with coordinates on each heavy chain, on the asparagine of the sequence N-S-T in the second constant domain (Asn297 in the usual numbering; 314 in the entry's) | `SUGAR: [9, 9]` | 9 and 9: N-acetylglucosamine 4 and 4, mannose 3 and 3, galactose 2 and 1, fucose 0 and 1; 98% of their atoms lie between the middles of the two second constant domains, which are 3.6 nm apart (our count and measurement in PDB 1HZH) | measured |
| the antigen, the core of gp120: residues and sugar residues with coordinates; long, wide, deep (nm); residues changed and residues cut out, by the entry's own record | `ANTIGEN: [290, 13, 6.7, 5.8, 3.9, 9] as number[]` | 290 and 13; 6.7 x 5.8 x 3.9 nm; nine changed (M95W, W96C, I109C, T257S, V275C, S334A, S375W, Q428C, A433M), residues 121-203 and 300-328 absent (our measurement of the coordinates of PDB 2NY7, chain G, and its record; https://www.rcsb.org/structure/2NY7) | measured |
| how well the variable domains of the arm that holds gp120 in its own crystal fit those of the arm of the whole antibody it is set on: root-mean-square distance (nm), alpha carbons | `ANTIGEN_FIT: [0.03, 235]` | 0.03 nm over 235 (our fit of PDB 2NY7 on PDB 1HZH) | measured |
| the epitope in that crystal (atoms within 0.4 nm): residues of gp120 touching the antibody, residues of the heavy chain touching gp120, residues of the light chain touching it, and the surface of gp120 hidden (nm2) | `EPITOPE: [23, 15, 0, 9.4] as number[]` | 23, 15, 0 and 9.4 (our measurement of the coordinates of PDB 2NY7) | measured |
| the whole receptor in its membrane, heights above the outer face of the T cell's membrane (nm): the top of the receptor, the top of CD3, the last residue seen of the HLA heavy chain (275), the highest atom; membrane-spanning helices; alpha carbons below the inner face | `STANDS: [8.7, 4.7, 12.8, 13.8, 8, 12] as number[]` | 8.7, 4.7, 12.8, 13.8; 8; 12 (our measurement of the coordinates of PDB 8ES8; https://www.rcsb.org/structure/8ES8). The same 12.8 nm comes out of PDB 7PHR, a second such structure by another laboratory | measured |
| how far the membrane found for 8ES8 lies from the one the OPM database computes for the same entry: degrees between the two directions across it, and nm between the two mid-planes | `AGAINST_OPM: [1.7, 0.16]` | 1.7 degrees and 0.16 nm (our comparison of the frame of immunemol.py with opm.phar.lsa.umich.edu). For 7PHR the two differ by 12.7 degrees | measured |
| the groove of HLA-A2: from the axis of one of its two helices to the axis of the other at its middle (nm), in 8ES8 and in 1AKJ; residues of the heavy chain with coordinates, and how many more lie outside the cell before the membrane | `GROOVE1: [1.83, 1.82, 275, 9] as number[]` | 1.83 and 1.82 nm; 275, and 9 more (residues 276-284; the membrane-spanning stretch is 285-308) (our measurement of the coordinates of PDB 8ES8 and 1AKJ; UniProt P04439; https://rest.uniprot.org/uniprotkb/P04439.txt) | measured |
| the peptide of ten residues in HLA-A2 under the receptor: residues; first to last alpha carbon, along the backbone, and how far its middle rises above its ends (nm); share of its surface hidden by the MHC protein, and of its first and its last residue | `PEPTIDE10: [10, 2.3, 3.42, 0.77, 0.7, 0.99, 0.98] as number[]` | 10; 2.30, 3.42 and 0.77 nm; 70%, 99% and 98% (our measurement of the coordinates of PDB 8ES8, chain P: GVYDGREHTV) | measured |
| the peptide of nine residues in HLA-A2 with CD8: the same | `PEPTIDE9: [9, 2.19, 2.94, 0.66, 0.76, 0.92, 0.97] as number[]` | 9; 2.19, 2.94 and 0.66 nm; 76%, 92% and 97% (our measurement of the coordinates of PDB 1AKJ, chain C: ILKEPVHGV) | measured |
| the peptide in HLA-DR4: the same, and the groove from helix axis to helix axis (nm) | `PEPTIDE13: [13, 3.86, 4.57, 0.16, 0.62, 0.38, 0.62, 1.97] as number[]` | 13; 3.86, 4.57 and 0.16 nm; 62%, 38% and 62%; 1.97 nm (our measurement of the coordinates of PDB 3T0E, chain B residues 1-13: FSWGAEGQRPGFG) | measured |
| how long the peptides are that the two classes hold: class I from, to; class II from, to | `USUAL: [8, 10, 13, 25] as number[]` | "a size restriction of the bound peptides to usually 8-10 residues" in class I, whose groove "is closed at both ends by conserved tyrosine residues"; "MHC class II proteins usually accommodate peptides of 13-25 residues in length in their open binding groove" (Wieczorek et al. 2017 Front Immunol 8:292; https://pmc.ncbi.nlm.nih.gov/articles/PMC5355494/) | measured |
| the tails inside the T cell: residues of the receptor's alpha and beta chains in the cytosol, and ITAM motifs on the six CD3 chains together | `TAILS: [2, 6, 10]` | 2 and 6 residues; zeta 3, epsilon 1, delta 1, gamma 1, so 2 x 3 + 2 x 1 + 1 + 1 = 10 (UniProt P01848, P01850, P20963, P07766, P04234, P09693; https://rest.uniprot.org/uniprotkb/P20963.txt) | measured |
| the receptor on HLA-A2 (atoms within 0.4 nm): residues of the peptide touched, residues of the MHC protein touched; surface of MHC protein and peptide hidden by the receptor (nm2), the share of it that is peptide, and the surface hidden on both sides together; the patch touched, along and across the groove (nm); the docking angle (degrees) | `ON_CLASS1: [3, 14, 6.75, 0.29, 14.0, 2.6, 1.8, 45] as number[]` | 3 and 14; 6.75 nm2, 29%, 14.0 nm2; 2.6 x 1.8 nm; 45.0 degrees (our measurement of the coordinates of PDB 8ES8). The authors give 45 degrees (Saotome et al. 2023 Nat Commun 14:2401; https://pmc.ncbi.nlm.nih.gov/articles/PMC10132440/). Measured the same way, two other receptors on HLA-A2 touch 7 of 9 residues (PDB 7PHR and 1AO7), and for 7PHR our hidden surface is 21.3 nm2 where its authors give 21.5 | measured |
| the receptor on HLA-DR4: the same | `ON_CLASS2: [8, 18, 10.7, 0.27, 21.9, 3.4, 2.7, 37.5] as number[]` | 8 and 18; 10.7 nm2, 27%, 21.9 nm2; 3.4 x 2.7 nm; 37.5 degrees (our measurement of the coordinates of PDB 3T0E; at 4.0 A, so the counts are approximate) | measured |
| CD8: the pair of domains long, wide, deep (nm); residues of the HLA heavy chain that it touches, how many of them are in the third domain, and residues of beta-2 microglobulin touched; residues of each chain with coordinates, and the residues of stalk that follow before the membrane | `CD8: [5.2, 4.4, 3.7, 17, 14, 2, 114, 47] as number[]` | 5.2 x 4.4 x 3.7 nm; 17, 14 and 2; 114, then 47 (residues 115-161) (our measurement of the coordinates of PDB 1AKJ; UniProt P01732; https://rest.uniprot.org/uniprotkb/P01732.txt) | measured |
| CD8 stood as its HLA-A2 would stand under the receptor of 8ES8: the fit (nm, alpha carbons); how high its two last residues stand above the face of the T cell's membrane (nm); how far it would be from that receptor and its CD3 on the same HLA-A2 (nm) | `CD8_STOOD: [0.13, 275, 6.8, 8.7, 2.2] as number[]` | 0.13 nm over 275; 6.8 and 8.7 nm; 2.2 nm (our fit of PDB 1AKJ on PDB 8ES8) | measured |
| CD4: long (nm); its lean from upright (degrees); residues of DR alpha and of DR beta that it touches, and its own residues touching, all in its first domain; nearest approach to the receptor of its own crystal (nm); residues with coordinates, and how many more lie outside the cell before the membrane | `CD4: [13.0, 23, 6, 10, 13, 3.2, 365, 6] as number[]` | 13.0 nm; 23 degrees (67 to the membrane; the authors say about 65); 6, 10 and 13; 3.2 nm; 365 and 6 more (our measurement of the coordinates of PDB 3T0E; Yin et al. 2012 PNAS 109:5405; UniProt P01730) | measured |
| the complex of 3T0E stood by fitting the constant domains of its receptor on those of 8ES8: the fit (nm, alpha carbons); the foot of CD4 above the face of the T cell's membrane (nm), and its distance from the foot of the receptor (nm); how far CD4 would be from the CD3 chains of 8ES8 (nm); the last residues seen of DR alpha and DR beta above the face of the T cell's membrane (nm), and the residues missing after each before the membrane | `CD4_STOOD: [0.12, 212, 0.2, 10.4, 1.5, 12.3, 13.2, 10, 9] as number[]` | 0.12 nm over 212; 0.2 and 10.4 nm; 1.5 nm; 12.3 and 13.2 nm, 10 and 9 residues (our fit of PDB 3T0E on PDB 8ES8; UniProt P01903 and P01911) | measured |
| the last residue seen of the HLA heavy chain of 1AKJ above the face of the T cell's membrane, stood as above | `CD8_HLA_END: 12.5` | 12.5 nm (our fit of PDB 1AKJ on PDB 8ES8) | measured |
| where the membrane-spanning helices of the receptor and CD3 cross the T cell's membrane: circles (x, z, radius) left free of lipid | `HOLES: [[-1.35, 0.35, 0.6], [-2.09, 0.89, 0.9], [-0.58, 1.09, 0.65], [0.06, 0.18, 0.66], [-3.1, 1.11, 0.79], [-2.89, -0.05, 0.67], [-1.73, -0.83, 0.66], [-0.95, -1.18, 0.79]][]` | from the atoms within 1.6 nm of the mid-plane (our measurement of the coordinates of PDB 8ES8) | measured |
| where the last residue seen of each chain stands in its group (x, y above the mid-plane of the T cell's membrane, z): the drawn rods start here | `ENDS: { tcr: { mhc: [[3.4, 14.8, -0.6]], t: [] }, cd8: { mhc: [[0.6, 14.47, -2.13]], t: [[1.73, 8.79, -0.01], [3.26, 10.73, 2.05]] }, cd4: { mhc: [[0, 14.33, -1.02], [-0.62, 15.22, 1]], t: [[5.37, 4.9, 1.72], [4.82, 3.38, 0.63]] } } as Record<string, { mhc: number[][]; t: number[][] }>` | (our measurement of the coordinates of PDB 8ES8, 1AKJ and 3T0E, each in the frame its meshes are in) | measured |
| the groove of the HLA-A2 of 1AKJ and of the HLA-DR4 of 3T0E, each in the frame of its group: the middle of the peptide, the direction of the groove from the peptide's first residue to its last, and the direction the groove faces | `FACING: { cd8: [[-2.11, 10.07, 0.08], [0.55, -0.54, 0.64], [-0.71, -0.7, 0.03]], cd4: [[1.15, 9.69, 0.24], [-0.46, -0.68, -0.57], [0.79, -0.61, 0.09]] } as Record<string, number[][]>` | (our measurement of the coordinates of PDB 1AKJ and 3T0E; the long axis is the line that best fits the alpha carbons of the two helices) | measured |
| the ball drawn on every atom of a peptide, and the radius of a carbon atom (nm) | `BALL: [0.2, 0.17]` | C 1.70, N 1.55, O 1.52 A (Bondi's van der Waals radii, as tabulated by Mantina et al. 2009 J Phys Chem A 113:5806; https://pmc.ncbi.nlm.nih.gov/articles/PMC3658832/). The ball is a drawing choice, made in immunemol.py | measured |
| triangles in the file of real structures | `TRIANGLES: 116520` | 116,520 in 20 meshes (pipeline/molecules/immunemol.json) | measured |
| where each group stands: x along the strip and, for those not in a membrane, the height of its middle: a choice | `PLACE_DRAWN: { igg: [-33.5, 9.25], cd4: [-14.2, 0], tcr: [0, 0], cd8: [11.5, 0], face1: [24.5, 14], face2: [24.5, 4.6] } as Record<string, [number, number]>` |  | choice |
| the strip of membrane drawn: from, to (x), and how far it runs back from the plane it is cut along: a choice | `STRIP_DRAWN: [-23, 17.6, 5]` |  | choice |
| a lipid as drawn (as in the scene "Cell membrane"): radius of its head, of a tail, and of a rod that stands for a missing stretch of chain (nm): a choice | `LIPID_DRAWN: [0.38, 0.1, 0.16]` |  | choice |

## Tooth in its socket

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 20 times life size | `U: 0.02` |  | choice |
| a lower premolar: crown height, root length, crown width | `CROWN: 8, ROOT: 14, WIDTH: 7.2` | mandibular first premolar mesiodistal width 7.03-7.17 mm; mean tooth length 22.48 +/- 1.74 mm (Rakhshan et al. 2022, Biomed Res Int (PMC8853791), Table 2; Alhadainy 2012, J Adv Res (PMC4195450); https://pmc.ncbi.nlm.nih.gov/articles/PMC8853791/). The split into crown and root was not verified from a measured source: only a lecture-slide snippet gave root length 14 mm, and the Wheeler table (8.5 and 14 mm) could not be opened | measured |
| enamel at the cusp | `ENAMEL: 2` | buccal cusp enamel thickness 2.1 mm, internal cusp slope 1.8 mm (mandibular second molar) (dental materials study (search snippet; result list included PMC2100299 and PMC3698988); https://pmc.ncbi.nlm.nih.gov/articles/PMC2100299/figure/fig09). Note that micro-CT work on molars (Suwa and Kono 2005, snippet) describes enamel right at the cusp tip as thin, with the thickest enamel on the cusp slopes | measured |
| cementum near the tip of the root; periodontal ligament | `CEMENTUM: 0.15, PDL: 0.2` | cementum thickness 50-150 um, thicker in the apical third; normal periodontal ligament width 0.15-0.21 mm (Raju et al. 2016, J Forensic Dent Sci (PMC5210111); Mortazavi and Baharvand 2016, Imaging Sci Dent (PMC5192020); https://pmc.ncbi.nlm.nih.gov/articles/PMC5192020/). CEMENTUM 0.15 mm fits (https://pmc.ncbi.nlm.nih.gov/articles/PMC5210111/, range cited in the paper; snippets of other reviews give 50-200 um apically). PDL 0.25 mm is slightly above the peer-reviewed 0.15-0.21 mm; the wider 0.15-0.38 mm range was found only on Wikipedia (Periodontal fiber, snippet) | measured |
| bone crest below the neck of the tooth | `CREST: 1.6` | radiographic CEJ-to-crest distance 0.4-1.9 mm (95% limits) at sites with no attachment loss (Hausmann et al. 1991, J Periodontol 62:570 (PMID 1941497); https://pubmed.ncbi.nlm.nih.gov/1941497/) | measured |

## Stomach lining: pits and glands

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 500 times life size | `U: 5e-4` |  | choice |
| thickness of the mucosa, and the depth of a pit | `MUCOSA: 950, PIT: 200` | corpus (non-atrophic): total mucosal thickness 0.95 mm (IQR 0.80-1.12), foveolar length 0.29 mm (0.21-0.39); gastric pits extend about 0.2 mm into the mucosa (Lin et al. 2022, Medicine (Baltimore) (PMC10082242), Table 1; BioNumbers BNID 111122 (Helander and Fandriks 2014, Scand J Gastroenterol); https://pmc.ncbi.nlm.nih.gov/articles/PMC10082242/) | measured |
| one gland every | `EVERY: 90` | approximately 90 to 100 gastric pits per mm2 with 3-7 glands opening into each; alternatively ~60 pits per mm2, each ~70 um wide (Encyclopaedia Britannica: Gastric mucosa (search snippet only, page returned 403); BioNumbers BNID 111122 (Helander and Fandriks 2014); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=111122) | measured |
| cells, across: parietal, chief, mucous, enteroendocrine | `PARIETAL: 22, CHIEF: 13, MUCOUS: 12, ENDO: 9` | mammalian parietal cells: large oval or pyramidal cells measuring up to 25 um in diameter (Ogata 1997, Histol Histopathol 12:739-754 (invited review, citing Ito 1987); https://www.um.es/hh/pdf/Vol_12/12_3/Gastric%20oxyntic%20cell%20structure%20as%20related%20to%20secretory%20activity.pdf) | measured |
| capillary; muscle layer under the glands (muscularis mucosae) | `CAP: 8, MUSCLE: 80` | muscularis mucosae 0.08 mm (0.05-0.12) in the body of the stomach (Lin et al. 2022, Medicine; https://pmc.ncbi.nlm.nih.gov/articles/PMC10082242/); capillary lumen 5-10 um (OpenStax Anatomy and Physiology 2e, 20.1) | measured |

## Intestinal villi

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 250 times life size | `U: 2.5e-4` |  | choice |
| villus: height and width | `VILLUS: [800, 120]` | villi 0.5-1 mm long; duodenal controls villus height 900 um (IQR 667-1112); jejunal villus 350-600 um high, 110-135 um in diameter (OpenStax Anatomy and Physiology 2e, section 23.5; Rostami et al. 2022, Nutrients (PMC9230100); Encyclopaedia Britannica: Absorption (snippet only); https://openstax.org/books/anatomy-and-physiology-2e/pages/23-5-the-small-and-large-intestines). Width 120 rests on a Britannica search snippet (110-135 um, page returned 403 when opened) | measured |
| crypt: depth and width | `CRYPT: [320, 50]` | duodenal controls: crypt depth 222 um (IQR 158-294); another series 255 +/- 124 um (range 108-865) (Rostami et al. 2022, Nutrients (PMC9230100); Das et al. 2019, Intest Res (PMC6667359); https://pmc.ncbi.nlm.nih.gov/articles/PMC9230100/) | measured |
| the cells of the lining: tall columnar cells, and goblet cells across | `ENTEROCYTE: 33, GOBLET: 10` | surface epithelium 35 +/- 1.9 um high in normal duodenal biopsies (Das et al. 2019, Intest Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC6667359/). The goblet cell, about 10 um, was not found in a source | measured |
| lacteal, capillaries | `LACTEAL: 30, CAP: 8` | lacteals: lymphatic capillaries may reach 100 um in diameter; blood capillary lumen 5-10 um (Histology Guide (Sorenson and Brelje), EM 357 Lacteals; OpenStax A&P 2e section 20.1; https://histologyguide.com/EM-view/EM-357-lacteals/14-photo-1.html) | measured |
| microvilli (not drawn: a hundredth of the width of a line at this scale) | `MICROVILLUS: 1` | microvilli are much smaller (1 um) than villi; ~100 nm diameter by ~1-3 um length depending on region; up to 3000 per cell (OpenStax Anatomy and Physiology 2e, section 23.5; BioNumbers BNID 111734 citing Wheater's Functional Histology (snippet only); https://openstax.org/books/anatomy-and-physiology-2e/pages/23-5-the-small-and-large-intestines). The 0.1 um width and 3000-per-cell figures were seen only in search snippets (BioNumbers page timed out) | measured |

## Large intestine lining

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 800 times life size | `U: 8e-4` |  | choice |
| a crypt: depth, how far apart they stand, and width | `CRYPT: [460, 95, 74]` | colon: crypt depth 433 um, crypt diameter 74 um (Dutton et al. 2018, Trends Biotechnol, Table 1 Characteristics of the normal human intestinal epithelium (PMC6571163); https://pmc.ncbi.nlm.nih.gov/articles/PMC6571163/) | measured |
| cells of a crypt: in a column from mouth to base, and round its circumference; the width of a cell follows from these | `COUNT: [82, 41]` | 82 cells in height and 41 in circumference, about 2000 cells in all (Potten et al. 1992, Gut 33:71, abstract; https://pubmed.ncbi.nlm.nih.gov/1740282/) | measured |
| how far a cell reaches from the outside of the crypt towards its lumen | `TALL: 15` | 15.1 um (arXiv 1405.1386, quoting Halm and Halm) | measured |
| goblet cell, across | `GOBLET: 13` | 13 um wide (and 25 long), in cells grown from human colon stem cells (Villegas-Novoa et al. 2026, ACS Biomater Sci Eng; https://pmc.ncbi.nlm.nih.gov/articles/PMC13169368/) | measured |
| capillary; muscle layer under the crypts | `CAP: 8, MUSCLE: 40` | mean vessel diameter in normal colorectal mucosa 8.5 +/- 0.9 um (confocal endomicroscopy); 7.6 +/- 1.5 um by CD34 immunohistochemistry (cited) (Cartana et al. 2012, PLoS One (PMC3532115); https://pmc.ncbi.nlm.nih.gov/articles/PMC3532115/). MUSCLE (40): no human muscularis mucosae thickness found; a search snippet gave rabbit values only (about 7.5 um in caecum to 115 um in rectum, PMC6656812) | measured |
| the inner layer of mucus, which bacteria do not enter | `MUCUS: 200` | 200-300 um thick in the human colon; about 50 um in the mouse (Pelaseyed et al. 2014, Immunol Rev; https://pmc.ncbi.nlm.nih.gov/articles/PMC4281373/) | measured |
| a bacterium: length | `BACTERIUM: 2` | E. coli: diameter of about 1 um, length of about 2 um (Milo & Phillips, Cell Biology by the Numbers: How big is an E. coli cell; https://book.bionumbers.org/how-big-is-an-e-coli-cell-and-what-is-its-mass/). BioNumbers database itself was unreachable; search snippets from it gave 1.78 +/- 0.54 um (SEM) and 2.85 +/- 0.66 um (phase contrast) for length | measured |
| how many times too large the bacteria are drawn | `BACTERIA_DRAWN: 2` |  | choice |
| the lymphoid nodule as drawn: far too small. Real ones in the human colon average 0.7-0.8 mm across, range 0.5-2 mm (Nascimbeni et al. 2005, Mod Pathol 18:681), wider than this whole block | `NODULE_DRAWN: 150` |  | choice |

## Liver lobule

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 250 times life size | `U: 2.5e-4` |  | choice |
| the lobule: across (flat to flat) | `LOBULE: 1000` | liver lobule approximately 1.1 mm in diameter and 1.7 mm in length; elsewhere 1 to 1.3 mm (Deng et al. 2019, Micromachines (PMC6843249); Otumala et al. 2023, Lab Chip (PMC13062817); https://pmc.ncbi.nlm.nih.gov/articles/PMC6843249/) | measured |
| hepatocyte | `CELL: 25` | hepatocytes 20-30 um; also reported 30 um and 30-40 um (Deng et al. 2019, Micromachines (PMC6843249); Hall et al. 2017, Sci Rep (PMC5247698); https://pmc.ncbi.nlm.nih.gov/articles/PMC6843249/) | measured |
| central vein; sinusoid | `CENTRAL: 80, SINUSOID: 10` | hepatic sinusoids diameter ~5-10 um, length ~250-300 um (Usta et al. 2015, Technology (PMC4494128); https://pmc.ncbi.nlm.nih.gov/articles/PMC4494128/) | measured |
| at each corner: portal venule, hepatic arteriole, bile ductule | `PORTAL: [35, 12, 12]` | in the smallest portal tracts of biopsies the portal vein averages 35 um and the artery and bile duct about 12 um each (Otumala et al. 2023, Lab Chip, citing biopsy studies; https://pmc.ncbi.nlm.nih.gov/articles/PMC13062817/) | measured |
| bile canaliculus | `CANALICULUS: 1` | bile canaliculi with a diameter of about 1 um (average approximately 1-2 um); canaliculi about 1.4 um wide (Godoy et al. 2013, Arch Toxicol (PMC3753504); Donoghue et al. 2021, Micromachines (PMC7911320); https://pmc.ncbi.nlm.nih.gov/articles/PMC3753504/) | measured |

## Liver cells: a real block

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 14,000 times life size | `U: 0.014` |  | choice |
| the block shown: wide, high, deep; the volume that was imaged; the size of a voxel (nm) | `BLOCK: [71.7, 46.1, 44, 102, 101.8, 71.5, 8] as number[]` | 71.7 by 46.1 by 44.0 um, cut from 102.0 by 101.8 by 71.5 um at 8 nm (the block is our measurement; the imaged volume and the voxel size are as stated in the record, our survey at 256 nm reads 101.9 by 101.6 by 71.4 um; OpenOrganelle data set jrc_mus-liver; https://doi.org/10.25378/janelia.16913047) | measured |
| the opened hepatocyte with two nuclei: volume (cubic um), the ball of that volume (um), its mitochondria, their share of its volume, the part kept behind the cut (cubic um) | `A: [6625, 23.3, 1148, 0.199, 2795] as number[]` | 6,625; 23.3; 1,148; 19.9%; 2,795 (our measurement of the same data set, cells found by a watershed at 256 and 128 nm) | measured |
| the opened hepatocyte with one nucleus: the same | `B: [6213, 22.8, 1029, 0.204, 3717] as number[]` | 6,213; 22.8; 1,029; 20.4%; 3,717 (our measurement of the same data set) | measured |
| the two closed hepatocytes behind: volume and mitochondria of each | `CD: [6635, 911, 6102, 933] as number[]` | 6,635 cubic um with 911; 6,102 cubic um with 933 (our measurement of the same data set) | measured |
| the whole hepatocytes found in the imaged volume: how many; volume least, mean, most (cubic um); the ball of the mean volume (um); mean length, width, thickness (um) | `CELLS: [20, 4250, 6229, 7321, 22.8, 32, 25, 18] as number[]` | 20; 4,250, 6,229 and 7,321; 22.8; 31.6 by 24.6 by 17.6 (our measurement of the same data set, at 256 nm) | measured |
| nuclei: volume of each of the two of cell A, and of the one of cell B (cubic um); across, as balls (um); whole cells with two nuclei and with one; hepatocyte nuclei of the volume by size class (about 220, 415 and 850 cubic um) | `NUCLEI: [210, 213, 424, 7.4, 9.3, 17, 3, 89, 28, 2] as number[]` | 210 and 213; 424; 7.4 and 9.3; 17 and 3; 89, 28 and 2 (our measurement of the same data set; a long piece of double volume is counted as two nuclei that touch) | measured |
| mitochondria: shown, of which in cell A and in cell B; for each whole hepatocyte least, mean, most; share of the cell's volume least, mean, most; usual volume (cubic um) and the ball of that volume (um) | `MITO: [1251, 533, 718, 641, 1052, 1218, 0.176, 0.204, 0.23, 1, 1.2] as number[]` | 1,251 (533 and 718); 641, 1,052 and 1,218; 17.6%, 20.4% and 23.0%; 0.99 and 1.2 (our measurement of the same data set, one mitochondrion for each id of its mito_seg label at 128 nm) | measured |
| endoplasmic reticulum: the window shown, wide, high, deep (um); share of the window that is marked ER; its surface for each cubic um of the window (square um); share of the cell marked ER in 24 sample cubes at 16 nm; the same cubes read at 128 nm | `ER: [6, 5, 1, 0.156, 5.6, 0.191, 0.148] as number[]` | 6.0 by 5.0 by 1.0; 15.6%; 5.6; 19.1%; 14.8% (our measurement of the same data set: thin sheets vanish from the coarse levels, so only the 16 nm figure is quoted) | measured |
| sinusoids: share of the imaged volume that is their lumen; width at the middle and its 10th and 90th percentile (um); lumen's share of this block | `SINUSOID: [0.122, 5.2, 2.3, 8.1, 0.15] as number[]` | 12.2%; 5.2, 2.3 and 8.1; 15.0% (our measurement of the same data set: lumen = the extracellular label opened by 0.5 um; width = the widest ball that fits) | measured |
| how far a point of a whole hepatocyte lies from the nearest lumen (um): the median, the 95th percentile, the furthest | `REACH: [4.4, 8.2, 14.9] as number[]` | 4.4, 8.2 and 14.9 (our measurement of the same data set, over the 20 whole cells) | measured |
| the wall between lumen and hepatocyte body: thickness median, 10th and 90th percentile (um); share of it marked as extracellular space; depth of the block in which it is shown (um); gap left between it and the hepatocytes in the drawing (um) | `WALL: [0.86, 0.33, 1.95, 0.37, 4.1, 0.13] as number[]` | 0.86, 0.33 and 1.95; 37%; 4.1; 0.13 (our measurement of the same data set, at 128 nm) | measured |
| the small nuclei at the sinusoids: in the block, in the imaged volume; usual volume (cubic um); usual length, width, thickness (um) | `LINING: [21, 92, 118, 9, 7, 4] as number[]` | 21; 92; 118; 9.3 by 7.1 by 3.9 (our measurement of the same data set) | measured |
| bile canaliculi as marked: pieces shown; width of the open channel, median and 90th percentile, as the widest ball that fits (um); the longest piece (um) | `CANAL: [104, 0.38, 0.68, 21, 1] as number[]` | 104; 0.38 and 0.68; 21 (our measurement of the same data set, at 64 nm). The canaliculus itself is about 1 um across (Godoy et al. 2013, Arch Toxicol; https://pmc.ncbi.nlm.nih.gov/articles/PMC3753504/, as in liver.ts) | measured |
| added to the radius of every piece of canaliculus so that it can be seen (um). A drawing choice | `CANAL_THICKER: 0.1` |  | choice |

## Pancreatic islet

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 800 times life size | `U: 8e-4` |  | choice |
| islet, across | `ISLET: 120` | mean islet diameter 113.83 +/- 7.05 um (perimeter method) or 104.02 +/- 5.67 um (area method), whole healthy human pancreas; islets binned 50-300 um (Ionescu-Tirgoviste et al. 2015, Sci Rep (PMC4586491); Bosco et al. 2010, Diabetes (PMC2857900); https://pmc.ncbi.nlm.nih.gov/articles/PMC4586491/) | measured |
| an islet cell | `CELL: 10` | average islet cell volume 805 +/- 9 um3 (range 632-895); beta cell in native pancreas about 1000 um3 (Pisania et al. 2010, Lab Invest (PMC2966538); https://pmc.ncbi.nlm.nih.gov/articles/PMC2966538/) | measured |
| shares of the islet's cells | `SHARE: [0.6, 0.3, 0.1]` | human islets: ~60% beta cells, ~30% alpha cells, remainder delta cells (<10%), PP cells (<5%) and epsilon cells (Ionescu-Tirgoviste et al. 2015, Sci Rep (PMC4586491), summarising detailed human studies; https://pmc.ncbi.nlm.nih.gov/articles/PMC4586491/) | measured |
| acinus, across, and its cells | `ACINUS: 40` | acinus 33.5-41.2 um across, acinar cell height 13.4-15.7 um (buffalo fetus); mouse acinar unit 1194 um2 (about 39 um across), acinar cell 208 um2 (about 16 um) (Gupta, Uppal et al. 2016, Vet Med Int (buffalo fetal pancreas); J Cachexia Sarcopenia Muscle, PMC12512902 (mouse controls); https://pmc.ncbi.nlm.nih.gov/articles/PMC4770157/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC12512902/). Animal data only (no normal human morphometry found) | measured |
| capillary | `CAP: 8` | capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Pituitary and hypothalamus

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 26 times life size | `U: 0.026` |  | choice |
| the gland: front to back, and tall | `GLAND: [11.8, 6.5]` | height 6.45 +/- 1.7 mm (men), 6.46 +/- 1.57 mm (women); depth (front to back) 10.59 +/- 1.71 and 10.49 +/- 1.57 mm; width 9.08 +/- 2.59 and 9.21 +/- 1.86 mm (Ibinaiye et al. 2015, J Clin Imaging Sci, MRI of 100+ normal subjects (PMC4485185); https://pmc.ncbi.nlm.nih.gov/articles/PMC4485185/) | measured |
| the stalk: length and width | `STALK: [5.5, 2]` | stalk length 5.91 +/- 1.24 mm; diameter at the pituitary insertion 2.32 +/- 0.39 (AP) and 2.16 +/- 0.37 mm (transverse); 3.25-3.35 mm at the optic chiasm (Satogami et al. 2010, AJNR Am J Neuroradiol, 3T MRI (PMC7964128); https://pmc.ncbi.nlm.nih.gov/articles/PMC7964128/) | measured |
| thickness of the slice drawn | `SLICE: 1` |  | choice |
| how wide the neurons' cell bodies and axons are drawn: far larger than life | `NEURON_DRAWN: [0.5, 0.07]` |  | choice |

## Pineal gland

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1500 times life size | `U: 1.5e-3` |  | choice |
| pinealocyte, and a glial cell | `CELL: 9, GLIA: 7` | light pinealocytes: mean diameter 7 to 11 um, average 9 um (n=80); dark pinealocytes 7 to 11.2 um, average 9.4 um (n=50); nuclei 5.8-6.4 um (Al-Hussain 2006, Folia Morphol 65(3):181-187; https://journals.viamedica.pl/folia_morphologica/article/download/16080/12718) | measured |
| capillary | `CAP: 8` | the diameter of a capillary lumen ranges from 5-10 micrometers (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |
| a grain of "brain sand" | `SAND: 70` | non-aggregated acervuli 47 +/- 28 um (mean +/- SD); most below 200 um; aggregates up to about 900 um (Kim et al. 2012, Sci Rep, synchrotron X-ray imaging of a whole human pineal (PMC3523289); https://pmc.ncbi.nlm.nih.gov/articles/PMC3523289/) | measured |
| how many times too thick the cell processes and nerve fibres are drawn | `FIBRE_DRAWN: 2` |  | choice |

## Adrenal gland: cortex and medulla

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 260 times life size | `U: 2.6e-4` |  | choice |
| thickness of each layer | `CAPSULE: 100, GLOM: 150, FASC: 800, RETIC: 200, MEDULLA: 600` | cortex 1 mm (0.7-1.3 mm); zones about 15% glomerulosa, 75% fasciculata, 10% reticularis (monkey) (WebPathology adrenal histology (cortex, human, search snippet); UNSW Embryology: Adrenal histology 002 (zones, monkey); https://embryology.med.unsw.edu.au/embryology/index.php/File:Adrenal_histology_002.jpg). Cortex thickness figure is human but seen only in a search snippet of https://webpathology.com/images/endocrine/adrenal/adrenal-histology/41608 (page returned 403); another snippet (Springer atlas) gave about 2 mm. Zone percentages on the page I opened are for monkey; a human autopsy study (Bangladesh, IMSEAR, snippet only, host unreachable) gave 14% / 78% / 7.5%, while another snippet put the reticularis at 27-37% of cortical width in men. CAPSULE 100 and MEDULLA 600 were not covered by any source | measured |
| a cell of the fasciculata; a cord is drawn two cells wide | `FASC_CELL: 18` | 18 um across in the rat (isolated cells) and 17 um in the dolphin; no human figure found (Roskelley and Auersperg 1990, In Vitro Cell Dev Biol 26:493; https://pubmed.ncbi.nlm.nih.gov/2161828/) | measured |
| a sinusoid between cords | `SINUS: 6` | 5.5 um (sd 1.8) in the fasciculata of the rat, from casts of the vessels; no human figure found (Nakamura and Masuda 1981, Tohoku J Exp Med 134:203; https://www.jstage.jst.go.jp/article/tjem1920/134/2/134_2_203/_pdf) | measured |
| a vein of the medulla, on its way to the central vein | `VEIN: 90` | no measurement found; the central vein itself is 1.7 mm across where it leaves the gland (Matsuura et al., CT; https://www.ctisus.com/learning/journalclub/233137), too wide for this view | reference |

## Thyroid follicles

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 700 times life size | `U: 7e-4` |  | choice |
| follicles, across: smallest and largest drawn | `FOLLICLE: [140, 250]` | 0.05 to 0.5 mm in diameter (Anatomy Atlases, Atlas of Microscopic Anatomy, Plate 15.285 Thyroid Gland (human, H and E); https://www.anatomyatlases.org/MicroscopicAnatomy/Section15/Plate15285.shtml). Pathology Outlines gives the same 50-500 microns (snippet); a Charles University text gives a narrower 50-200 um | measured |
| a follicular cell | `CELL: 7` | height 6.4 um (sd 1.1) in normal human thyroid, 9.6 um in the overactive gland of Graves' disease; one textbook overview gives about 15 um (Takamatsu et al. 1992, J Clin Endocrinol Metab 75:1145, abstract; https://pubmed.ncbi.nlm.nih.gov/1400885/) | measured |
| a parafollicular (C) cell | `C_CELL: 18` | described as two or three times larger than the follicular cells, and up to 40 um; a statement of relative size, no mean was found (Borda et al., The C-cells: current concepts, Rom J Morphol Embryol 45:53; https://rjme.ro/RJME/resources/files/53_61_BordaAngela%20C%20cells.pdf) | measured |
| capillary | `CAP: 8` | capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Nephron

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 80 times life size | `U: 8e-5` |  | choice |
| renal corpuscle, across | `CORPUSCLE: 200` | average diameter of 200 um; glomeruli 110-276 um, mean 201 +/- 28 um (Histology Guide, slide MH-141b kidney; President et al. 2026, Phys Med Biol (PMC13794312) citing Samuel et al. 2007; https://www.histologyguide.com/slideview/MH-141b-kidney/16-slide-1.html?page=4). 2021, snippet) reported a lower mean of about 131 um in sections | measured |
| arterioles | `AFFERENT: 22, EFFERENT: 16` | afferent 21.5 um, efferent 15.9 um in human kidney (PMC6293306) | measured |
| glomerular and peritubular capillaries | `CAPILLARY: 8` | capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels). No measurement specific to human glomerular or peritubular capillaries was found; a human glomerulus study (PMC6293306, snippet) gives first-order efferent vessels of 9.9 +/- 0.4 um | measured |
| proximal tubule: length of its convoluted part, and diameter | `PCT: [14000, 55]` | approximately 14 mm in length and 60 um in diameter (Elsevier Complete Anatomy: Proximal Convoluted Tubule (citing Martini, Nath and Bartholomew 2017); https://www.elsevier.com/resources/anatomy/kidney-lobe/nephron/proximal-convoluted-tubule/15329) | measured |
| thin limbs of the loop, and the thick ascending limb | `THIN: 15, THICK: 30` | thin limb approximately 15 um in diameter; thick ascending limb approximately 30 um (Elsevier Complete Anatomy: Ascending Limb of Nephron Loop (citing Kerr 2007, Atlas of Functional Histology); https://www.elsevier.com/resources/anatomy/kidney-lobe/nephron/ascending-limb-of-nephron-loop/15817) | measured |
| distal convoluted tubule: length and diameter | `DCT: [5000, 40]` | diameter approximately 30-50 um; length approximately 5 mm (Elsevier Complete Anatomy: Distal Convoluted Tubule (citing Kerr 2007) for diameter; SAJAA refresher course article for length (search snippet); https://www.elsevier.com/resources/anatomy/kidney-lobe/nephron/distal-convoluted-tubule/15791). Length (The DCT is approximately 5 mm long) was seen only in a search snippet of https://www.sajaa.co.za/index.php/sajaa/article/view/2559/2856 ; the page itself did not open to the article | measured |
| collecting duct: where it starts in the cortex, and at the papilla | `DUCT: [40, 200]` | ducts in the papillary collecting system vary from 40 to 200 um in diameter (Histology lecture slides hosted on Scribd (K2 HISTO), search snippet only: weak source; https://www.scribd.com/presentation/376556616/K2-HISTO). Weak, last-resort source: lecture slides, seen only in a search snippet, not opened | measured |
| from this corpuscle (of a nephron beside the medulla) down to the medulla, and the depth of the medulla to the papilla | `TO_MEDULLA: 1000, MEDULLA: 16000` | the pyramids of the scanned kidneys in this model (Visible Human Male) are 13-36 mm along their axes, median 23 mm; an ultrasound review gives a parenchyma of 15-20 mm with a cortex of 7-10 mm, which would leave 8-10 mm (Hansen et al. 2015; https://pmc.ncbi.nlm.nih.gov/articles/PMC4808817). The two do not agree; 16 mm lies between | measured |

## Glomerulus: a real piece

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 45,000 times life size | `U: 0.045` |  | choice |
| the block shown: long, and the side of the square field that was imaged; the box it leans through, high and deep | `BLOCK: [21.8, 14.8, 18.6, 23.2] as number[]` | 21.8 um long (of the 26.5 um imaged), field 14.8 um square, box 18.6 by 23.2 um (our measurement of the OpenOrganelle data set jrc_mus-kidney-glomerulus-2; https://doi.org/10.25378/janelia.24164004) | measured |
| the specimen | `AGE_MONTHS: 3, VOXEL_NM: 4` | kidney glomerulus of a wild-type C57BL/6 mouse, 3 months old; perfusion fixation, reduced osmium, Epon; voxels of 4 x 4 x 4 nm (CellMap Project Team et al. 2024, the data set's own record at Janelia's figshare; https://doi.org/10.25378/janelia.24164004) | measured |
| shares of the block shown: tissue, urinary space, spaces on the blood side | `SHARE: [0.381, 0.293, 0.326] as number[]` | 38.1%, 29.3%, 32.6% of 4,663 cubic um (our measurement of the same data set, at 32 nm) | measured |
| the lumen of the large capillary where it is cut across whole (55 sections over 7.4 um of its length): short and long axis, and the circle of equal area; and its volume in the block | `LUMEN: [7.0, 8.8, 7.8, 1092] as number[]` | 7.0 by 8.8 um, 7.8 um; 1,092 cubic um (our measurement of the same data set) | measured |
| the second capillary, cut by the side of the block: the widest ball that fits in its lumen | `SECOND: 4.4` | 4.4 um (our measurement of the same data set) | measured |
| share of the capillary lining that has urinary space within 1 um of it (the filtering wall) | `FILTERING: 0.73` | 73% (our measurement of the same data set, on a 64 nm grid) | measured |
| the shortest way from the capillary lumen to the urinary space, in a box 3.2 by 4.1 by 3.1 um of the window at 8 nm: 1st percentile, quartiles | `WALL_NM: [400, 490, 560, 660] as number[]` | 400 nm; 490, 560 and 660 nm (our measurement of the same data set) | measured |
| foot processes in the same box: the commonest width of a profile cut across and separated from both neighbours (the fullest 100 nm class of 578 profiles); the gaps between processes at that height, quartiles | `FOOT_NM: [200, 300], GAP_NM: [50, 80, 140] as number[]` | 200 to 300 nm; 50, 80 and 140 nm (our measurement of the same data set, at 8 nm; over half of the profiles were wider than 500 nm: thick arms, neighbours not separated by the threshold, or the line running inside the wall; which, we cannot tell) | measured |
| the window of full detail: along the capillary, high; the podocyte surface inside it | `WINDOW: [5.1, 5.7, 148] as number[]` | 5.1 by 5.7 um; 148 square um (our measurement of the same data set, at 16 nm) | measured |
| the nucleus that annotators outlined, whole: its box and volume; the part on this side of the cut | `NUCLEUS: [6.4, 7.3, 5.3, 95, 46] as number[]` | 6.4 by 7.3 by 5.3 um, 95 cubic um; 46 cubic um (our measurement of the label of ground-truth crop 421 of the same data set) | measured |
| length of a triangle of the thinned surfaces: the podocytes, the window | `TRIANGLE: [0.3, 0.08]` | about 0.3 um and 0.08 um (square root of twice the mean triangle area, our meshes) | measured |
| the widest clear place in the urinary space that is seen from the front: its centre in the file's axes, and the radius of the ball that fits | `CLEAR: [7.96, -6.39, 1.32, 2.63] as number[]` | (7.96, -6.39, 1.32) um, 2.63 um (our measurement of the same data set) | measured |
| the drawn scale bar: its length, and half its thickness (um). A drawing choice | `BAR: 5, BAR_R: 0.07` |  | choice |
| a renal corpuscle across, in a person | `CORPUSCLE: 200` | average diameter of 200 um (Histology Guide, slide MH-141b kidney; https://www.histologyguide.com/slideview/MH-141b-kidney/16-slide-1.html?page=4), as in the scene "Nephron" | measured |
| the lumen of a capillary, the usual figure | `CAPILLARY: [5, 10]` | capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels), as in the scene "Nephron" | measured |

## Bladder wall, empty and full

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 900 times life size | `U: 9e-4` |  | choice |
| thickness of the lining when the bladder is empty | `LINING_EMPTY: 85` | 82 um (sd 10) by histology of human bladder (Wang, Xu and Boppart 2017, J Biomed Opt; https://pmc.ncbi.nlm.nih.gov/articles/PMC5741100/); 85 um on textbook pictures (PLoS One, PMC12180641) | measured |
| thickness of the lining when the bladder is full | `LINING_FULL: 32` | 2-3 layers of cells, about 30 um, the textbook account; pig and mouse linings of 31-43 um have been measured without the filling being stated, and the one measurement in living people (by optical coherence tomography, the bladder filled for cystoscopy) gave 89 um, no thinner than empty (Wang, Xu and Boppart 2017, J Biomed Opt, PMC5741100) | reference |
| an umbrella cell: across and tall, relaxed | `UMBRELLA: [42, 22]` | Umbrella cells between 25 and 250 um in diameter; up to about 150 um diameter in distended bladders (Khandelwal, Abraham & Apodaca 2009, Am J Physiol Renal 297:F1477 (PMC2801337); Dalghi et al. 2020, Physiol Rev (PMC7717127); https://pmc.ncbi.nlm.nih.gov/articles/PMC2801337/) | measured |
| intermediate and basal cells | `MIDDLE: 15, BASAL: 10` | Intermediate cells about 10-15 um diameter (Khandelwal) or about 20 um (Dalghi); basal cells about 10 um diameter; up to five intermediate strata in humans (Khandelwal, Abraham & Apodaca 2009, Am J Physiol Renal (PMC2801337); Dalghi et al. 2020, Physiol Rev (PMC7717127); https://pmc.ncbi.nlm.nih.gov/articles/PMC2801337/) | measured |
| connective tissue under the lining | `LAMINA: 400` | typically about 400 um, with a lining of 50 um and a muscle coat of 1.6 mm (Lurie et al. 2014, J Biomed Opt, typical values; https://pmc.ncbi.nlm.nih.gov/articles/PMC3951584/) | measured |
| a bundle of the muscle coat as drawn: far too thin. Real fascicles of the human detrusor are about 300 um across, gathered into bundles up to a few millimetres (Miftahof and Cyron, The Brain-Bladder Axis in Tissue Growth and Remodelling, ch. 1; DeLancey and Gosling, ICS anatomy chapter), wider than this whole block | `BUNDLE_DRAWN: 44` |  | choice |
| capillary | `CAP: 8` | The diameter of a capillary lumen ranges from 5-10 micrometers (OpenStax Anatomy & Physiology 2e sec 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Testis: where sperm are made

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1600 times life size | `U: 1.6e-3` |  | choice |
| the tubule, across | `TUBULE: 200` | mean diameter of a seminiferous tubule about 180 um (Holstein, Schulze and Davidoff 2003, Reprod Biol Endocrinol 1:107 (PMC293421); https://pmc.ncbi.nlm.nih.gov/articles/PMC293421/) | measured |
| cells, across: spermatogonium, primary spermatocyte, round spermatid, Leydig cell | `GONIUM: 12, CYTE: 16, TID: 8, LEYDIG: 20` | isolated human spermatogonia 9-12 um, primary (pachytene) spermatocytes 14-16 um, round spermatids 6-8 um (Yao et al. 2017, Mol Ther Nucleic Acids; https://pmc.ncbi.nlm.nih.gov/articles/PMC5645173/); Leydig cells 20-30 um (Histology Guide, a teaching atlas; https://histologyguide.com/slideview/MH-178a-testis/19-slide-1.html) | measured |
| sperm: head and tail | `SPERM: [5, 50]` | head 4-5 um; spermatozoon 60 um long; tail = middle piece about 5 + principal piece about 45 + end piece 5 um (Holstein et al. 2003 (PMC293421); UNSW Embryology BGDA Practical, Male Reproductive Tract Histology; https://embryology.med.unsw.edu.au/embryology/index.php/BGDA_Practical_-_Male_Reproductive_Tract_Histology) | measured |
| capillary | `CAP: 9` | capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Testis: a real block of seminiferous tubules

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 600 times life size | `U: 0.0006` |  | choice |
| the block shown: its side (um) and volume (cubic mm); the voxel of the data set, the voxel that was read and the grid of the surfaces (um); the side (mm) and the volume (cubic mm) of the larger cube round it in which the tubules were followed and | `BLOCK: [1293, 2.16, 2.02, 4.04, 8.08, 1.81, 5.93] as number[]` | . measured: 160 cells of 8.08 um, so 1292.8 um; 2.16 cubic mm; 2.02, 4.04 and 8.08 um; 1.81 mm and 5.93 cubic mm (our measurement of the Human Organ Atlas data set "Zoom (VOI-01) at 2.02um of the testis of donor LADAF-2021-17, scanned at ESRF on beamline BM18."; https://doi.org/10.15151/ESRF-DC-2222688418) | measured |
| the donor's age in years | `AGE: 63` | 63, male, 178 cm, 60 kg, "Died from pancreatic cancer", donor LADAF-2021-17 (the record of the same data set; https://human-organ-atlas.esrf.fr) | measured |
| share of the volume of the larger cube that is tubule (its grainy contents), that lies between the tubules, and that is found vessel; the tubules' share if a rim of 8 um is added all round for their wall; the tubules' share of the cut plane | `SHARE: [0.441, 0.557, 0.0025, 0.542, 0.427] as number[]` | 44.1%, 55.7% and 0.25%; 54.2%; 42.7% (our measurement of the same data set) | measured |
| a tubule across, from the cross-sections taken square to its axis every 8 um along the followed tubules: their number; the circle of equal area (um): the median and the quartiles; the short and the long width of the cross-section (um, medians) | `ACROSS: [11522, 144, 121, 165, 122, 177] as number[]` | 11,522; 144, 121 and 165; 122 and 177 (our measurement of the same data set; the outline is the edge of the grainy contents, so the thin wall lies outside it) | measured |
| length of tubule in each cubic millimetre (mm): the tubules' share of the volume divided by their mean cross-section; the same by thinning the tubules to centre lines (it counts false bridges, so an upper figure); the length actually followed, as a lower bound; the length followed in all (mm) and the number of pieces it is in | `LENGTH: [25.9, 26.6, 23.4, 138, 201] as number[]` | 25.9; 26.6; 23.4; 138 mm in 201 pieces (our measurement of the same data set) | measured |
| what that would come to in a whole testis (metres): for a testis of 18.6 mL if it were all like this block; the same if every length in the specimen had shrunk by a tenth | `WHOLE: [18.6, 481, 390] as number[]` | 481; 390 (our measurement of the same data set, multiplied by the mean adult testis volume of 18.6 cubic cm of Condorelli, Calogero and La Vignera 2013, Int J Endocrinol 2013:145792; https://pmc.ncbi.nlm.nih.gov/articles/PMC3780703/) | measured |
| how tightly the tubules bend: the radius of curvature of their centre lines (um): the median and the quartiles; the shares of the length that bend tighter than a radius of 150 and of 300 um; the median radius as a multiple of the tubule's own radius; over half a millimetre of tubule, the straight distance between the ends as a share of the path (median) | `BEND: [178, 112, 306, 0.41, 0.74, 2.5, 0.8] as number[]` | 178, 112 and 306; 41% and 74%; 2.5 times; 0.8 (our measurement of the same data set: centre lines smoothed over 60 um) | measured |
| the three followed tubules, each: the length followed (um), across as the circle of equal area (um, median), the median radius of its bends (um), the straight distance between its two ends (um) | `A: [2956, 202, 146, 793] as number[], B: [2863, 129, 153, 331] as number[], C: [2602, 158, 218, 1025] as number[]` | 2,956, 202, 146 and 793; 2,863, 129, 153 and 331; 2,602, 158, 218 and 1,025 (our measurement of the same data set) | measured |
| pieces followed for at least a millimetre, and how many of those closed on themselves (the follower had stepped across where two loops touch) | `PIECES: [45, 7] as number[]` | 45 and 7 (our measurement of the same data set) | measured |
| the vessels found: the lumen of the largest as the circle of equal area and as the widest ball that fits (um); its length inside the larger cube (um); pieces of vessel in the block; the narrowest lumen the rule can find (um); the rim added round each lumen for the wall (um) | `VESSEL: [84, 58, 510, 3, 30, 16] as number[]` | 84 and 58; 510; 3; about 30; 16 (our measurement of the same data set; the rim is a setting of the rule, not a measured wall) | measured |
| where the tissue between the tubules is shown: below this height in the block (um from its middle). A drawing choice | `FLOOR: -194` |  | choice |
| the detail really resolved by scans of this kind with voxels of 2.5 um (um) | `RESOLVED: 10` | 10.4 by Fourier shell correlation, in a lung on an earlier beamline (Walsh et al. 2021, Nature Methods 18:1532; https://pmc.ncbi.nlm.nih.gov/articles/PMC8648561/); no figure is published for this scan | measured |
| textbook figures for the tubule (um): across, the height of its epithelium, the thickness of its wall; lobules in a testis | `BOOK: [180, 80, 8, 370] as number[]` | mean diameter about 180, germinal epithelium 80, peritubular tissue about 8; about 370 lobules (Holstein, Schulze and Davidoff 2003, Reprod Biol Endocrinol 1:107; https://pmc.ncbi.nlm.nih.gov/articles/PMC293421/) | measured |
| textbook figures for the whole testis: tubules in one testis, the length of one (cm, from and to), lobules, tubules in a lobule (from and to) | `TESTIS: [500, 70, 80, 250, 1, 4] as number[]` | an average of 500 tubules, about 70 to 80 cm long; an estimated 250 lobules of 1 to 4 tubules (Lim et al. 2012, PLoS One 7:e42382; https://pmc.ncbi.nlm.nih.gov/articles/PMC3412839/) | measured |
| the combined length of the seminiferous tubules (metres) with its range, and their share of the testis | `SUM: [540, 299, 981, 0.8] as number[]` | about 540 (299 to 981); about 80% (Nistal and Paniagua 2008, "Non-neoplastic diseases of the testis", in Urologic Surgical Pathology, 2nd ed.; https://pmc.ncbi.nlm.nih.gov/articles/PMC7339753/). The chapter does not say whether the length is for one testis or for both | measured |
| sizes of cells and of a capillary, as the drawn scene "Testis: where sperm are made" states them with its sources (um): germ cells from and to (round spermatid 6 to 8, primary spermatocyte 14 to 16); Leydig cell from and to; capillary lumen from and to. Not | `CELLS: [6, 16, 20, 30, 5, 10] as number[]` | here | measured |
| Leydig cells grow fewer with age: the two ages (years) between which their number halves | `LEYDIG: [60, 20] as number[]` | the testes of 60-year-old men contain about half as many as those of 20-year-old men (Nistal and Paniagua 2008, the same chapter; https://pmc.ncbi.nlm.nih.gov/articles/PMC7339753/) | measured |
| ducts that leave the testis from the rete testis | `DUCTULES: [15, 20, 300, 400] as number[]` | 15 to 20 efferent ductules; 300 to 400 lobules (OpenStax Anatomy and Physiology 2e, section 27.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/27-1-anatomy-and-physiology-of-the-testicular-reproductive-system) | measured |

## Sperm cell

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 10,000 times life size | `U: 1e-2` |  | choice |
| head: length, width, thickness | `HEAD: [5, 3, 1.5]` | head flattened, about 5 um long and 3 um wide; normal heads 4.0-4.5 um long, mean width 2.98 um; thickness 1.5 um (UNSW Embryology BGDA Practical; Asian J Androl sperm morphology review (PMC3739393); thickness from a Taylor and Francis book chapter abstract (search snippet); https://embryology.med.unsw.edu.au/embryology/index.php/BGDA_Practical_-_Male_Reproductive_Tract_Histology). Thickness 1.5 um was seen only in a search snippet (4.5 x 2.5 x 1.5 um, https://www.taylorfrancis.com/books/9780429257094/chapters/10.4324/9781482274103-20) and not corroborated elsewhere | measured |
| share of the head under the acrosome | `ACROSOME: 0.6` | acrosome comprising about 40-70% of the sperm head (Asian J Androl sperm morphology review (PMC3739393), quoting Menkveld 1990 strict criteria; https://pmc.ncbi.nlm.nih.gov/articles/PMC3739393) | measured |
| midpiece: length and width | `MID: [4.5, 0.8]` | middle piece about the same length as the head (head about 4.6 um), diameter about 0.8 um; middle piece about 5 um long (Williams 1950, Cytology of the human spermatozoon, Fertil Steril 1:199 (UNSW Embryology reprint); UNSW BGDA Practical; https://embryology.med.unsw.edu.au/embryology/index.php/Paper_-_Cytology_of_the_human_spermatozoon) | measured |
| turns of the mitochondrial sheath | `GYRES: 12` | an estimated 10-12 gyres in humans (Gu, Zhao, Wang and Sun 2019, Reprod Biol Endocrinol 17:66 (PMC6696699); https://pmc.ncbi.nlm.nih.gov/articles/PMC6696699) | measured |
| the rest of the tail: length, and width where it starts and ends | `TAIL: [48, 0.5, 0.2]` | principal piece about 45 um long plus end piece 5 um; tail about 45 um (UNSW Embryology BGDA Practical, Male Reproductive Tract Histology; Asian J Androl sperm morphology review (PMC3739393); https://embryology.med.unsw.edu.au/embryology/index.php/BGDA_Practical_-_Male_Reproductive_Tract_Histology) | measured |

## Ovary: follicle and egg

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 700 times life size | `U: 7e-4` |  | choice |
| the antral follicle drawn, across its granulosa | `FOLLICLE: 400` | early antral follicle about 250-400 um; antrum begins at about 0.4 mm; dominant follicle at ovulation about 25 mm (NICHD Ovarian Nomenclature Workshop 2021 table; GLOWM: Follicle Growth and Development (Erickson); https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021) | measured |
| fully grown oocyte, its nucleus, and the zona pellucida round it | `OOCYTE: 110, NUCLEUS: 40, ZONA: 15` | oocyte 100-120 um in multilayer and early antral follicles; zona pellucida mean 17.5 um (range 10-31 um) (NICHD Ovarian Nomenclature Workshop 2021 table (oocyte); Bertrand et al. 1995, Hum Reprod, PubMed 7657763 (zona, search snippet); https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021). ZONA 15 is 14% below the published mean and inside the range, but that figure was seen only in a search snippet of https://pubmed.ncbi.nlm.nih.gov/7657763/ . NUCLEUS 40 (germinal vesicle) was not found in any source | measured |
| a granulosa cell | `GRANULOSA: 11` | human granulosa cell volume 1140 um3 (equivalent sphere about 13 um across) (Dhar et al. 1996 as cited in arXiv 1311.3248 (search snippet only); https://arxiv.org/pdf/1311.3248). Weak and borderline. The figure was seen only in a search snippet | measured |
| theca interna and externa, each | `THECA: 22` | rat antral follicle: whole theca 42.6 +/- 4.9 um (so about 21 um per layer if equal); rat theca interna 28.2 +/- 9.8 um; koala interna 41.9, externa 42.6 um; cow dominant follicle interna about 75 um (PMC13542292 (rat polycystic-ovary study, control group); meeting abstract PMC12047099 (rat); Pagliarani et al. 2023, Biology (koala); Iber & De Geyter 2013, BMC Syst Biol (cow, citing earlier work); https://pmc.ncbi.nlm.nih.gov/articles/PMC13542292/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC12047099/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC10669549/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC3726369/). Animal data only; no human measurement found | measured |
| primordial follicle: oocyte, and whole | `PRIMORDIAL: [28, 40]` | primordial follicle about 40-44 um, oocyte about 29-35 um (NICHD Ovarian Nomenclature Workshop 2021 table; https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021) | measured |
| primary follicle: oocyte, and whole | `PRIMARY: [38, 86]` | oocyte about 29-40 um, follicle about 41-100 um (NICHD Ovarian Nomenclature Workshop 2021; https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021) | measured |

## Uterus lining through the cycle

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 45 times life size | `U: 0.045` |  | choice |
| the functional layer: late in the first half of the cycle, and late in the second | `FUNCTIONAL: [3, 5.5]` | Functional layer occupies the upper two thirds of the entire thickness; ultrasound (both walls) 9.2 mm late follicular, 10.4 +/- 0.3 mm at ovulation; 7 to 14 mm favourable range later (GLOWM, The Endometrial Cycle; Baerwald & Pierson 2004, Ultrasound Obstet Gynecol 24:453 (PMC2891966); https://www.glowm.com/section-view/heading/The-Endometrial-Cycle/item/292). Secretory 7-14 mm (Wikipedia Endometrium, last-resort source; Radiopaedia snippet 7-16 mm) gives 2.3-5.3 mm (model 5.5, at the top end) | measured |
| the basal layer, which is not shed | `BASAL: 1` | 0.5 mm; 0.5-1 mm; 1 mm; 1-2 mm (different authors) (Cousins et al. 2021, Front Cell Dev Biol (0.5 mm, citing McLennan & Rydell 1965); Vet Med Sci, PMC9297784 (0.5-1 mm); J Clin Med 2022, PMC9316454 (1 mm, Setoguchi 1979); review PMC7364758 (1-2 mm); https://pmc.ncbi.nlm.nih.gov/articles/PMC8063057/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC9297784/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC9316454/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC7364758/) | measured |
| a gland, across: straight and narrow, then wide and coiled | `GLAND: [0.06, 0.13]` | Diameter of glands 126.5 +/- 17.6 um in control cycles, biopsy on day 6 after ovulation (Sirayapiwat et al. 2007, J Assist Reprod Genet 24:579 (PMC3455003); https://pmc.ncbi.nlm.nih.gov/articles/PMC3455003/) | measured |
| a spiral artery | `ARTERY: 0.025` | mean 0.023 mm in the late secretory phase, in three women, the only direct measurement found; the 0.2 mm often quoted is for pregnancy (Huang, Chen and Chen 1996, Zhonghua Fu Chan Ke Za Zhi 31:523, abstract; https://pubmed.ncbi.nlm.nih.gov/9275437/) | measured |
| depth of muscle drawn; the muscle coat is 12-15 mm thick in all | `MUSCLE: 2.2` |  | choice |

## The first week: egg to blastocyst

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 900 times life size | `U: 9e-4` |  | choice |
| the fertilized egg, across; its zona pellucida | `ZYGOTE: 112, ZONA: 16` | ooplasm about 100 um, 110-120 um without the zona (Zamboni); zona 16 to 18 um thick (Allen 1930), 17.5 um (Dickmann 1965) (ORahilly & Muller, Developmental Stages in Human Embryos, stage 1 (Endowment for Human Development copy); https://www.ehd.org/developmental-stages/stage1.php) | measured |
| a pronucleus; a polar body | `PRONUCLEUS: 24, POLAR: 12` | pronuclear area: sperm-derived 435 to 556 um2, oocyte-derived 399 to 514 um2 (time-lapse); classic electron microscopy: each pronucleus about 30 um (Orevich et al. 2022, J Assist Reprod Genet (PMC8866592, abstract); ORahilly & Muller stage 1 citing Zamboni 1966; https://pmc.ncbi.nlm.nih.gov/articles/PMC8866592/) | measured |
| the blastocyst, across, once expanded; its zona, stretched thin | `BLASTOCYST: 190, THIN: 5` | expanded blastocyst defined as inner diameter of 170 um or more; mean width of transferred blastocysts 183 um (pregnant) vs 144 um (not pregnant) (Kobayashi et al. 2020, Reprod Med Biol (PMC7542021); Singh et al. 2026, J Hum Reprod Sci (PMC13432211); https://pmc.ncbi.nlm.nih.gov/articles/PMC7542021/). THIN (5): no human figure opened; search snippets only (a patent text saying 3 to 20 um or more at the blastocyst stage, and a mouse value of 5.4 um at E5) | measured |
| cells in the blastocyst drawn: trophoblast and inner cell mass | `CELLS: [38, 20]` | on day 5, 58 cells: 38 trophoblast and 20 inner cell mass; on day 7, 126: 81 and 46 (Hardy, Handyside and Winston 1989, Development 107:597; https://pubmed.ncbi.nlm.nih.gov/2612378/) | measured |

## Germ layers and the neural tube

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 500 times life size | `U: 5e-4` |  | choice |
| width of the embryonic disc drawn | `WIDTH: 760` | Carnegie stage 8 (week 3, days 17-19) embryonic discs: 0.58 x 0.78 mm, 1.13 x 0.77 mm, 0.98 x 0.7 mm, 0.67 x 0.5 mm, 1.25 x 0.68 mm; widths about 0.4-1.4 mm (UNSW Embryology, Carnegie stage 8 (specimen list after O'Rahilly & Muller 1987); https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_stage_8) | measured |
| the neural tube, across | `TUBE: 130` | mouse: about 100 um dorsoventrally at E8.5, 250-350 um at E9.5 (Cohen et al. 2015, Nat Commun 6:6709; PLoS Comput Biol, PMC11501038; Development, PMC7929933; https://pmc.ncbi.nlm.nih.gov/articles/PMC4396374/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC11501038/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC7929933/) | measured |
| the notochord | `NOTOCHORD: 46` | 40-60 um wide (mouse embryo) (Koyama et al. 2022, Front Cell Dev Biol 10:864135; https://pmc.ncbi.nlm.nih.gov/articles/PMC9001851/) | measured |
| a somite | `SOMITE: 80` | 80 um long on average when the first somites form (O'Rahilly and Muller 1987, Developmental Stages in Human Embryos, stage 10; https://embryology.med.unsw.edu.au/embryology/index.php/1987_Developmental_Stages_In_Human_Embryos_-_Stage_10) | measured |
| thickness of each layer of cells as drawn | `LAYER: 26` | 16-30 um (epiblast / embryonic ectoderm, 1-2 cells thick; cattle) (van Leeuwen et al. 2015, PLoS One (cattle embryos, hatched blastocyst to early gastrulation); https://pmc.ncbi.nlm.nih.gov/articles/PMC4468082/) | measured |
| thickness of each slice drawn | `SLICE: 70` |  | choice |

## Germ layers in real embryos (mouse)

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 400 times life size | `U: 0.0004` |  | choice |
| the 7-day embryo (an "egg cylinder"): its length without the cone on top, its width, and the height of the part that becomes the embryo | `CUP: [696, 267, 335] as number[]` | 696, 267 and 335 um (our measurement of the eMouseAtlas model EMA10, Theiler stage 10, E7.0; https://doi.org/10.7488/ds/2141) | measured |
| thickness of the three layers at 7 days: ectoderm, mesoderm, endoderm | `LAYERS: [31, 15, 8] as number[]` | about 31, 15 and 8 um (our measurement of the same model: twice the volume over the area of each painted layer gives 30.7, 14.5 and 8.0, and the distance across the sheet in voxels gives 32.3, 16.7 and 8.8; the mesoderm figure is the middle of its two estimates) | measured |
| the primitive streak at 7 days: its length | `STREAK: 308` | 308 um (our measurement of the same model) | measured |
| greatest length of the 8.5-day and the 9-day embryo | `LONG: [1.74, 2.08] as number[]` | 1.74 and 2.08 mm (our measurement of the eMouseAtlas models EMA24, Theiler stage 13, E8.5, and EMA27, Theiler stage 14, E9.0; https://doi.org/10.7488/ds/2149 ; https://doi.org/10.7488/ds/2182) | measured |
| pairs of somites at 8.5 and at 9 days | `SOMITES: [12, 17] as number[]` | about 12, and 17 (give or take one), counted after splitting the painted somite region into blocks by computer (the atlas paints the somites as one region, not block by block) and halving the number of blocks (our measurement of the same two models) | measured |
| one somite across at 8.5 and at 9 days (the ball of the same volume) | `SOMITE: [96, 111] as number[]` | 96 and 111 um (our measurement of the same two models) | measured |
| the neural tube at 9 days, top to bottom and side to side, and the notochord across | `TUBE: [170, 109, 17] as number[]` | 170 by 109 um, and about 17 um (our measurement of the model EMA27, median of 30 cross-sections at the level of the somites) | measured |

## Embryo from four to eight weeks

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 20 times life size | `U: 0.02` |  | choice |
| greatest length (crown to rump) of the six embryos, stages 12, 14, 16, 18, 20 and 23 | `CRL: [3.9, 6.7, 10.5, 14, 20, 31] as number[]` | 3.9, 6.7, 10.5, 14.0, 20 and 31 mm: the lengths given for Carnegie embryos no. 8943, 6502, 6517, 4430, 462 and 9226 on the Virtual Human Embryo pages that the six NIH 3D entries link to (https://www.ehd.org/virtual-human-embryo/ ; https://3d.nih.gov/entries/3DPX-016950). The model files are in unlike units, so each was scaled to its specimen's stated length: the sizes shown rest on these six figures, the shapes on the files | measured |
| days after fertilization for each of the six stages | `DAYS: [[26, 30], [31, 35], [37, 42], [44, 48], [51, 53], [56, 60]] as number[][]` | stage 12: 26-30 days (3-5 mm); 14: 31-35 (5-7 mm); 16: 37-42 (8-11 mm); 18: 44-48 (13-17 mm); 20: 51-53 (18-22 mm); 23: 56-60 (27-31 mm) (UNSW Embryology (M. Hill), Carnegie Stages table; https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_Stages) | measured |
| pairs of somites at stage 12 | `SOMITES: [21, 29] as number[]` | stage 12: 21-29 somite pairs; stage 13: 30; on average 44 pairs eventually form (UNSW Embryology (M. Hill), Carnegie Stages table and Somitogenesis page; https://embryology.med.unsw.edu.au/embryology/index.php/Somitogenesis) | measured |
| the yolk sac at four weeks (not in the data, so not shown) | `YOLK: 3.6` | median 3.6 mm (3.0-4.5) by ultrasound 28 days after fertilization in pregnancies dated by IVF (Ouyang et al. 2020, BMC Pregnancy Childbirth; https://pmc.ncbi.nlm.nih.gov/articles/PMC7488996/) | measured |
| radius of each coloured patch, as a share of its embryo's length: arches, heart, somites, limbs, eye, ear, tail, cord. A drawing choice: the patches only point; their edges mean nothing | `PATCH: { arch: 0.075, heart: 0.12, somite: 0.085, limb: 0.07, eye: 0.034, ear: 0.04, tail: 0.055, cord: 0.075 }` |  | choice |
| points picked by eye on each surface (pipeline/scans/embryo/landmarks-embryo8.json), in the file's millimetres: stage, feature, x, y, z. A drawing choice: where each patch is centred | `MARK: [` |  | choice |
| the top of each head, for the labels of the six embryos (same file) | `HEAD: [[-34.306, -12.057, 0.078], [-29.107, -10.345, 0.765], [-19.568, -7.173, 1.17], [-5.038, -3.829, 1.975], [9.904, 1.415, 3.876], [27.357, 10.888, 6.067]] as number[][]` |  | choice |

## The fetus: 12 weeks to term

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: two fifths of life size | `U: 4e-4` |  | choice |
| weeks after fertilization of the four drawn (add two for the age counted from the last period) | `WEEKS: [12, 20, 28, 38] as number[]` |  | choice |
| crown to rump at those ages | `CRL: [87, 190, 270, 360] as number[]` | 87, 186, 265 and 362 mm (Streeter 1920, Table 1, read from the tables on UNSW Embryology; ages there are from the last period, two weeks more; https://embryology.med.unsw.edu.au/embryology/index.php/Fetal_Development) | measured |
| weight at those ages, in grams (not drawn; given in the text) | `WEIGHT: [45, 460, 1300, 3400] as number[]` | 45, 460, 1323 and 3405 g (Streeter 1920); 43, 430, 1319 and 3462 g in the UNSW Embryology table by age from fertilization (https://embryology.med.unsw.edu.au/embryology/index.php/Fetal_Development) | measured |
| height of the head as a share of the crown-rump length, as drawn | `HEAD: [0.42, 0.38, 0.36, 0.34] as number[]` | the two ends are published (about half at 9 weeks; at birth a quarter of the 51 cm from crown to heel, which is 0.35 of crown to rump; UNSW Embryology and OpenStax Anatomy and Physiology 2e, 28.3); the values between are drawn to run from one to the other and are not published as such | measured |
| the umbilical cord at term: thickness | `CORD: 15` | 1-2 cm in diameter and 30-90 cm long (UNSW Embryology glossary; https://embryology.med.unsw.edu.au/embryology/index.php/Umbilical_Cord); about 2 cm and 50 cm in Wikipedia | measured |
| how much of each cord is drawn: a short length only | `CORD_DRAWN: 0.5` |  | choice |

## Placenta: the villi

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 900 times life size | `U: 9e-4` |  | choice |
| terminal villus and the stem it branches from, across | `VILLUS: 64, STEM: 110` | terminal villi diameter 30-80 um; stem villi diameter 100-3000 um (Hermans et al. 2023, Int J Mol Sci (PMC9959375); https://pmc.ncbi.nlm.nih.gov/articles/PMC9959375/) | measured |
| syncytiotrophoblast, thickness | `SYN: 5` | mean thickness of syncytiotrophoblast at term: alpha zones (over capillaries, no nuclei) 1.81 +/- 0.10 um, beta zones (nucleated) 4.59 +/- 0.15 um (Durst-Zivkovic & Grbesa 1991, Int J Dev Biol 35:269-273; https://ijdb.ehu.eus/article/pdf/1814409) | measured |
| cytotrophoblast cell | `CYTO: 10` | isolated mononuclear trophoblasts averaged 10 um in diameter, with occasional cells measuring up to 20-30 um (Kliman et al. 1986, Endocrinology 118:1567 (PMID 3512258); https://pubmed.ncbi.nlm.nih.gov/3512258/) | measured |
| fetal capillary | `CAP: 13` | mean vessel diameter of the terminal villi 12.3 um (vessel casts) or 14.5 um (semithin sections); sinusoidal dilations up to 50 um (Kaufmann et al. 1985, Anat Embryol 173:203-214 (PMID 4083522); https://pubmed.ncbi.nlm.nih.gov/4083522/) | measured |
| red blood cell | `RBC: 7.8` | human red cells approximately 7.5 to 8.7 um in diameter and 1.7 to 2.2 um in thickness (Diez-Silva et al. 2010, MRS Bull (PMC2998922); https://pmc.ncbi.nlm.nih.gov/articles/PMC2998922/) | measured |
| the mouth of a spiral artery as drawn. In life it is far wider than this whole view: about 2.5 mm at its mouth at term, 0.4-0.5 mm upstream (Burton et al. 2009, Placenta; https://pmc.ncbi.nlm.nih.gov/articles/PMC2697319/) | `SPIRAL_DRAWN: 120` |  | choice |

## Placental villi: a real block

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1,700 times life size | `U: 0.0017` |  | choice |
| the block: its side (um), the size of a voxel (um), its volume (cubic mm) | `BLOCK: [518.4, 0.81, 0.139]` | 640 voxels of 0.81 um, so 518.4 um; 0.139 cubic mm (our measurement of BioImage Archive S-BIAD4303, scan DAPHNE-61_167971; https://doi.org/10.6019/S-BIAD4303) | measured |
| the plane, in micrometres in front of the middle of the block, beyond which the villi are left out so that the inside can be seen. A drawing choice | `CUT: 40.5` |  | choice |
| half the width of the bars of the drawn frame (um). A drawing choice | `BAR: 1.5` |  | choice |
| share of the block that is villous tissue (its vessels included) and that is the space between; share of tissue in the whole scan of 1.63 by 1.30 by 1.63 mm | `TISSUE: [0.548, 0.452, 0.72]` | 54.8% and 45.2%; 72.0% (our measurement of the same scan) | measured |
| surface of the villi: in the block (square mm), for each cubic mm of placenta, for each cubic mm of villous tissue | `SURFACE: [2.78, 19.9, 36.4]` | 2.78; 19.9; 36.4 (our measurement of the same scan) | measured |
| how thick the villi are, as the widest ball that fits at each place, by volume: the median and the thickest place (um); the shares under 40, from 40 to 80, from 80 to 150 and over 150 um | `THICK: [68, 208], SHARES: [0.155, 0.483, 0.282, 0.08] as number[]` | 68 and 208 um; 15.5%, 48.3%, 28.2% and 8.0% (our measurement of the same scan) | measured |
| the hollow of the vessels: its share of the volume of the villi; its width, as the widest ball that fits, by volume: median and widest (um); the share of it under 10 um wide; the separate pieces it is in | `VESSELS: [0.092, 40, 71, 0.065, 90] as number[]` | 9.2%; 40 and 71 um; 6.5%; 90 pieces, the largest holding 72% (our measurement of the same scan) | measured |
| how much of the thick villi (80 um and over) and of the thinner ones the vessel mark fills | `FILLED: [0.23, 0.013]` | 23.0% and 1.3% (our measurement of the same scan) | measured |

## Skin

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 80 times life size | `U: 8e-5` |  | choice |
| epidermis of thin skin, and its layers from the surface down: corneum, granulosum, spinosum, basale | `STRATA: [20, 10, 55, 15]` | stratum corneum 18.3 um (forearm), 11.0 um (shoulder), 14.9 um (buttock); cellular epidermis 56.6, 70.3 and 81.5 um; basal layer 15 um in an epidermis of 72 um (Sandby-Moller et al. 2003, Acta Derm Venereol, PubMed 14690333 (search snippet); Burgher et al. 2011, human skin explants (PMC3116716); https://pmc.ncbi.nlm.nih.gov/articles/PMC3116716/). Burgher table read in full text; Sandby-Moller figures seen in a search snippet of https://pubmed.ncbi.nlm.nih.gov/14690333/ | measured |
| dermis; the fat under it (as much of it as is drawn) | `DERMIS: 1500, FAT: 1300` | dermis 1.68-2.09 mm in adults (thigh, abdomen); subcutis 9.3-22.0 mm (Derraik et al. 2014, PLoS One (PMC3897752), ultrasound in adults with diabetes; https://pmc.ncbi.nlm.nih.gov/articles/PMC3897752). A SEER training page (snippet) gives dermis 1.5-4 mm | measured |
| hair shaft and follicle | `HAIR: 70, FOLLICLE: 200` | scalp hair diameter 72.02 um (men) and 71.15 um (women) (Kalmoni et al. 2019, Int J Trichology (PMC6385518), Ghanaian subjects; https://pmc.ncbi.nlm.nih.gov/articles/PMC6385518). Only HAIR was properly checked; BioNumbers 114258 gives 60-80 um (snippet). FOLLICLE 200 is not confirmed: the one figure found is 294 +/- 33 um for normal scalp follicles in a small multiphoton study (4 subjects; PMC6428213 table 1, search snippet only), which would make 200 about 30% low. Bulb depth of 3-4 mm was not found | measured |
| eccrine sweat gland: its coil, the secretory tubule the coil is wound from, and the length of that tubule | `SWEAT: [550, 40, 3500]` | tubule about 40 um across and 3.5 mm long (Taylor and Machado-Moreira 2013, Extrem Physiol Med; https://pmc.ncbi.nlm.nih.gov/articles/PMC3710196/); the coil 500-700 um across is from Wikipedia only (an uncited table) | measured |
| the duct from the coil to the pore | `SWEAT_DUCT: 50` | 50-80 um outside, lumen 10-20 um; the same table gives the secretory tubule as 60-120 um outside, wider than the 40 um used above from another source (Sonner et al. 2015, Biomicrofluidics 9:031301, Table I; https://pmc.ncbi.nlm.nih.gov/articles/PMC4433483/) | measured |
| Meissner corpuscle; Pacinian corpuscle | `MEISSNER: [100, 50], PACINIAN: [1000, 600]` | Meissner 80-150 um long and 20-40 um in diameter; finger corpuscles 108 +/- 24 by 64 +/- 9 um, toes 87 by 34 um; Pacinian about 1 mm, reaching up to 3-4 mm in adult hands (StatPearls: Meissner corpuscle (NBK518980, search snippet); Transl Res Anat 2023 finger and toe study (snippet); BioNumbers 112606 citing Zimmerman et al. 2014, Science; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=112606). Only the BioNumbers page was opened; NCBI Bookshelf, DOAJ and Radiopaedia were blocked, so the Meissner figures and the 1 mm Pacinian length (Radiopaedia) come from search snippets. Pacinian length 1000 is supported; its width of 600 was not found for humans (macaque hand: 88-1240 um wide, PMC1259863 snippet) | measured |
| a fat cell | `ADIPOCYTE: 100` | adipocyte diameter from 20 um to several hundred um; mean 75-80 um in lean people, about 120 um in severe obesity (Li, Spalding et al. 2022, The regulation of adipocyte growth in white adipose tissue, Front Cell Dev Biol (PMC9723158); https://pmc.ncbi.nlm.nih.gov/articles/PMC9723158) | measured |

## Touch receptors: real nerve endings

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 4,000 times life size | `U: 0.004` |  | choice |
| where each organ stands, moved as a whole from its own centre (um, x and y): Meissner corpuscle, hair collar, Pacinian axon. A drawing choice | `MOVE: [[-33, 73], [-33, -58], [52, 0]][]` |  | choice |
| the Meissner corpuscle as its lamellar cells: long, wide, high (um); the cells; sheets of lamellar cell that a line through the stack crosses (usual, most); thickness of a sheet (um) | `MEISSNER: [32, 15, 20, 4, 18, 36, 0.15] as number[]` | 31.8 by 14.7 by 19.7 um; 4 cells of 407, 473, 499 and 127 cubic um; 18 sheets (8 to 26 for the middle 80% of lines, 36 at most); 0.15 um (our measurement of the OpenOrganelle data set jrc_mus-meissner-corpuscle-2; https://doi.org/10.25378/janelia.23969109) | measured |
| the more sensitive A-beta axon of the corpuscle: its thickness on the way in (the circle of equal cross-section) and the length of that stretch (um); the plate it flattens into inside: long, wide, thick (um) | `TRKB: [1.5, 24, 27, 11, 0.6] as number[]` | 1.48 um over 24 um; 26.8 by 10.9 um in plan (146 square um), 0.6 um thick at the median (our measurement of the same data set) | measured |
| the second A-beta axon: the same, and the area of its plate | `RET: [1.0, 44, 175, 0.5] as number[]` | 0.96 um over 44 um; 175 square um in plan, 0.5 um thick (our measurement of the same data set) | measured |
| protrusions on the two axons; the stretch the second runs without myelin before it enters (um); share of the corpuscles of the forepaw digits that receive a fibre of the first kind | `M_PAPER: [396, 162, 27.4, 80] as number[]` | 396 and 162; 27.4 um; at least 80% (Handler et al. 2023, Neuron; https://doi.org/10.1016/j.neuron.2023.08.023) | measured |
| the small unmyelinated axons at the corpuscle: number traced; thinnest and thickest (circle of equal cross-section, um); their length together (um) | `M_SMALL: [8, 0.3, 0.9, 530] as number[]` | 8; 0.28 to 0.92 um, median 0.39; 533 um (our measurement of the same data set) | measured |
| the lanceolate endings of the guard hair: tips counted; most profiles in one plane across the hair; free length of an ending from its tip to where it joins another branch: median, least, most (um); height of the whole palisade (um); a blade in section, wide and thick (um) | `LANCE: [45, 46, 17, 5, 41, 37, 2.4, 0.8] as number[]` | 45 tips; 46 profiles; 17.2, 5.3 and 41.0 um; 37 um; 2.44 by 0.79 um (our measurement of the OpenOrganelle data set jrc_mus-guard-hair-follicle; https://doi.org/10.25378/janelia.23969061) | measured |
| what the authors count at this follicle: lanceolate endings of A-beta axons; further endings from small axons, and those axons; terminal Schwann cells; circumferential support cells in all | `H_PAPER: [47, 6, 4, 17, 17] as number[]` | 47; 6 from 4; 17; about 17 (Handler et al. 2023, Neuron; https://doi.org/10.1016/j.neuron.2023.08.023) | measured |
| the parent A-beta axons where they come in at the base: number traced, usual thickness (um); the width of the space inside the palisade, where the follicle is, at the tips and at the base (um) | `COLLAR: [6, 2.2, 28, 38] as number[]` | 6; 2.2 um (profiles in planes across the hair, median of 51); 28 and 38 um (our measurement of the same data set) | measured |
| terminal Schwann cells of the lanceolate endings: shown, traced; usual volume (cubic um) and share of the ring one covers (degrees) | `TSC: [9, 17, 246, 42] as number[]` | 9 of 17; 246 cubic um; 42 degrees (our measurement of the same data set) | measured |
| the A-beta field axons: number; thickness (circle of equal cross-section, um); length together (mm); turns round the hair, summed over their branches; usual distance from the axis of the hair (um) | `FIELD: [2, 0.9, 2.0, 10, 25] as number[]` | 2; 0.94 um; 2.05 mm (575 and 1,474 um); 10.4 turns; 25 to 26 um (our measurement of the same data set) | measured |
| the A-delta circumferential axons: the same | `ADELTA: [2, 0.3, 2.6, 13] as number[]` | 2; 0.30 and 0.31 um; 2.59 mm; 12.7 turns (our measurement of the same data set) | measured |
| added to the radius of the A-delta axons so that they can be seen (um). A drawing choice | `ADELTA_THICKER: 0.1` |  | choice |
| the small axons with lanceolate endings: number; thinnest and thickest (um); length together (mm) | `H_SMALL: [4, 0.4, 0.6, 0.9] as number[]` | 4; 0.38 to 0.58 um; 0.90 mm (our measurement of the same data set) | measured |
| terminal Schwann cells of the circumferential endings: shown, traced | `CTSC: [3, 7] as number[]` | 3 of 7; each reaches a third of the way round (123 degrees at the median) (our measurement of the same data set) | measured |
| the drawn marker for the hair: its radius, and how far it runs above and below the centre of the collar (um). A drawing choice | `HAIR: [4, 36, 38] as number[]` |  | choice |
| the Pacinian axon: length in the volume (um); the entering stretch, long and thick (um); the terminal region, its length and its ribbon in section, wide and thick (um); the ultraterminal region, its length, its share of the axon's volume, and its largest swelling, long and across (um) | `PACINIAN: [256, 29, 1.6, 172, 6.0, 1.9, 52, 0.47, 13.5, 6.5] as number[]` | 256 um; 29 um at 1.6 um; 172 um, 6.0 by 1.9 um with the stumps of the protrusions; 52 um, 47%, 13.5 by 6.5 um (our measurement of the OpenOrganelle data set jrc_mus-pacinian-corpuscle; https://doi.org/10.25378/janelia.23969115) | measured |
| what the authors give for the mouse's Pacinian corpuscle: long (from, to) and across (um); the axon in the terminal region, thick and wide (um); lamellar cells of the inner core; protrusions in the terminal and the ultraterminal region (estimates) | `P_PAPER: [200, 300, 40, 1.5, 4.5, 73, 3124, 4470] as number[]` | 200 to 300 um by about 40 um; 1.5 by 4.5 um; about 73; about 3,124 and 4,470 (Handler et al. 2023, Neuron; https://doi.org/10.1016/j.neuron.2023.08.023) | measured |

## Bone

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 300 times life size | `U: 3e-4` |  | choice |
| osteon, across; its central canal | `OSTEON: 220, CANAL: 70` | osteons 170-250 um in diameter; Haversian canal 60-90 um in diameter; human femur: osteon radius 116 +/- 36 um, canal radius 40 +/- 22 um (Shah, Thomsen and Palmquist 2018, J Dent Res (PMC6055115); Repp et al. 2017, Bone Reports (PMC5369863); https://pmc.ncbi.nlm.nih.gov/articles/PMC6055115/) | measured |
| a lamella | `LAMELLAE: 6` | 4 to 20 lamellae, each 3 to 7 um thick (Elsevier Complete Anatomy: Osteon (citing Dorland 2011; Gray 2016 gives 5-20 rings); https://www.elsevier.com/resources/anatomy/skeletal-system/bone/osteon/15958). 2012, Anat Rec, snippet) measured a thicker mean of 9.0 +/- 2.13 um in human cortical bone | measured |
| lacuna with its osteocyte | `LACUNA: [20, 9]` | lacunae about 15 um in their largest dimension; human lacunae about 14-25 um long and 5-10 um wide (Repp et al. 2017, Bone Reports (PMC5369863); Sci Rep 2020, doi 10.1038/s41598-020-61269-8 (search snippet); https://pmc.ncbi.nlm.nih.gov/articles/PMC5369863). The 15 um figure was read in the full text; the length and width ranges come from a search snippet of the Scientific Reports paper (publisher page redirected to a login) | measured |
| canaliculus | `CANALICULUS: 0.3` | canaliculi of about 300 nm in diameter (reported values 100-500 nm); 100-400 nm (Repp et al. 2017, Bone Reports (PMC5369863); Shah et al. 2018, J Dent Res (PMC6055115); https://pmc.ncbi.nlm.nih.gov/articles/PMC5369863) | measured |
| a trabecula of spongy bone | `TRABECULA: 150` | normal reference trabecular thickness 144.5 +/- 17.1 um (iliac crest) (Hatano et al. 2020, Arch Osteoporos (PMC7661412), reference value in a bone biopsy case report; https://pmc.ncbi.nlm.nih.gov/articles/PMC7661412/). Other human iliac crest series seen in search snippets: 131.3 +/- 28.1 um and 105 +/- 15 um (range 71-162 um) | measured |
| osteoclast | `OSTEOCLAST: 80` | very large (up to 100 um), multinucleated: about 5-10 nuclei visible in a section, up to 50 in the cell (UNSW Embryology: Osteoclast histology image page; https://embryology.med.unsw.edu.au/embryology/index.php/File:Osteoclast.jpg). Wikipedia (snippet) gives a larger 150-200 um for human osteoclasts on bone | measured |

## Osteocyte network: lacunae and canaliculi (real)

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 13,000 times life size | `U: 0.013` |  | choice |
| the block shown: across, high, deep (um); the side of the whole image (um); a voxel across and in depth (um) | `BLOCK: [62.5, 50, 10.2], IMAGE: 100, VOXEL: [0.195, 0.2]` | 62.5 by 50.0 by 10.2 um of a stack 100 um square and 10.2 um deep (51 sections); voxels of 0.195 and 0.2 um (our measurement of Zenodo record 291852, stack ovine_cs/3; https://doi.org/10.5281/zenodo.291852) | measured |
| half the width of the bars of the drawn frame (um). A drawing choice | `BAR: 0.2` |  | choice |
| canaliculi: their length in each cubic micrometre of the stack (um); the length traced in the whole stack and in the block (mm) | `LENGTH: [0.19, 19.1, 6.1]` | 0.19 um (0.187; the makers of the data report 0.19 +/- 0.01 for this kind of bone); 19.1 and 6.1 mm (our measurement of the same stack) | measured |
| how thick the canaliculi look in the images, as the widest ball that fits at each point of the centreline: the median, and the range that holds nine-tenths of them (um) | `LOOKS: [0.59, 0.2, 1.04]` | 0.59; 0.2 to 1.04 (our measurement of the same stack) | measured |
| a canaliculus in life: across, and the range reported (um) | `LIFE: [0.3, 0.1, 0.5]` | canaliculi of about 300 nm in diameter (reported values 100-500 nm); 100-400 nm (Repp et al. 2017, Bone Reports (PMC5369863); Shah et al. 2018, J Dent Res (PMC6055115); https://pmc.ncbi.nlm.nih.gov/articles/PMC5369863) | measured |
| the matrix: the share of it within 1 um and within 2 um of a lacuna or canaliculus; the median and the greatest distance (um) | `NEAR: [0.69, 0.96, 0.73, 4.9] as number[]` | 69% and 96%; 0.73 and 4.9 um (our measurement of the same stack; the makers of the data report 93% and 96% within 2 um for their two groups of this kind of bone) | measured |
| lacunae: how many in the block and in the whole stack; in the block the shortest and the longest, the narrowest and the widest (um) | `LACUNAE: [5, 14], SIZE: [10, 18, 9, 10] as number[]` | 5 and 14; 10 to 18 um long, 9 to 10 um wide, taking the part of each that is at least 2.4 um thick (our measurement of the same stack) | measured |
| canaliculi that leave one lacuna inside the slab: the fewest and the most among the five of the block | `LEAVING: [14, 31]` | 14 to 31, counted 0.4 um outside each lacuna (our measurement of the same stack) | measured |
| share of the stack marked as space: all of it, and the canaliculi alone; share of the marked network that is one connected piece; the void fraction its makers found with their own, stricter threshold | `SPACE: [0.16, 0.12, 0.86, 0.05] as number[]` | 16% and 12%; 86%; 0.05 +/- 0.01 (our measurement of the same stack; the last from Kollmannsberger et al. 2017, New J Phys 19:073019, https://doi.org/10.1088/1367-2630/aa764b) | measured |
| the large space along the top edge: the width of the strip of it that is in the image; its length in the block and in the image (um) | `CANAL: [2.7, 60, 87]` | 2.7 um (14 pixels); 60 and 87 um; it runs through the whole depth of the slab (our measurement of the same stack) | measured |
| an osteon of human compact bone, across (um) | `OSTEON: 220` | osteons 170-250 um in diameter (Shah, Thomsen and Palmquist 2018, J Dent Res (PMC6055115); https://pmc.ncbi.nlm.nih.gov/articles/PMC6055115/) | measured |

## Red bone marrow

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1500 times life size | `U: 1.5e-3` |  | choice |
| megakaryocyte, across | `MEGA: 55` | megakaryocytes are large, typically 50-100 um in diameter (OpenStax Anatomy and Physiology 2e, section 18.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-4-leukocytes-and-platelets) | measured |
| fat cell | `FAT: 60` | iliac crest marrow adipocytes: about 50 um mean diameter at 15% fat fraction, about 65 um at 50%; rib marrow 49, 64 and 75 um at 20, 50 and 70% fat (Shah et al. 2003, J Nucl Med 44:774-783 (citing Rozman 1989 and Allen 1995); https://jnm.snmjournals.org/content/44/5/774) | measured |
| late red cell precursor (normoblast), and the macrophage it clusters round | `ERYTHRO: 9, MACROPHAGE: 20` | orthochromatic normoblast 8-12 um; human alveolar macrophage 21.2 +/- 0.3 um (LibreTexts Clinical Hematology Atlas (Taylor & Doty), Cells Series; Krombach et al. 1997, Environ Health Perspect (PMID 9400735); https://med.libretexts.org/Courses/Oregon_Institute_of_Technology/Clinical_Hematology_Atlas%3A_A_Pictorial_Guide_for_the_Hematology_Laboratory_(Taylor_and_Doty)/Cells_Series) | measured |
| a granulocyte precursor (myelocyte) | `MYELO: 14` | myelocyte cell size 10-18 um (LibreTexts Clinical Hematology Atlas (Taylor & Doty), Cells Series; https://med.libretexts.org/Courses/Oregon_Institute_of_Technology/Clinical_Hematology_Atlas%3A_A_Pictorial_Guide_for_the_Hematology_Laboratory_(Taylor_and_Doty)/Cells_Series) | measured |
| blood stem cell | `STEM: 8` | CD34+ cell size fractions with mean sizes of 8.5, 9.3 and 13.5 um; the smallest fraction is the primitive, quiescent one (Wagner et al. 1995, Blood 86:512 (PMID 7541665); https://pubmed.ncbi.nlm.nih.gov/7541665/) | measured |
| sinusoid and arteriole, across | `SINUS: 38, ARTERIOLE: 14` | mouse marrow sinusoidal capillaries of variable diameter 10-50 um (21 +/- 11 um mean); arterial vessels under 10 um; arteriole lumen in general averaging 30 um or less (Bixel et al. 2017, Cell Rep, intravital imaging (PMC5318670); OpenStax Anatomy and Physiology 2e, section 20.1; https://pmc.ncbi.nlm.nih.gov/articles/PMC5318670/) | measured |
| platelet | `PLATELET: 2.5` | platelets are relatively small, 2-4 um in diameter (OpenStax Anatomy and Physiology 2e, section 18.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-4-leukocytes-and-platelets) | measured |

## Bone marrow: a real block with its vessels

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1,800 times life size | `U: 1.8e-3` |  | choice |
| the block: wide, high, deep (um); the side of the region it is cut from (um) | `BLOCK: [500, 500, 140, 980] as number[]` | 500 by 500 by 140 um, of a region of 980 um (our crop of Zenodo 129037, region R4: 3,500 pixels of 0.28 um, and 20 steps of 7 um between 21 sections; https://doi.org/10.5281/zenodo.129037) | measured |
| half the width of the bars of the drawn frame (um). A drawing choice | `BAR: 1.5` |  | choice |
| the donor's age (years); the sections: how many, the thickness the authors take for each and the range they give (um), the size of a pixel (um); the site: centimetres behind the anterior superior iliac spine | `AGE: 53, SECTIONS: [21, 7, 5, 10, 0.28] as number[], SITE: [5, 10]` | 53; 21 sections, 7 um (5 to 10 um), 0.28 um; 5 to 10 cm (Steiniger et al. 2016, PLoS ONE 11:e0168173; https://doi.org/10.1371/journal.pone.0168173) | measured |
| the authors' colour scale for vessel diameter: red below, green above, the middle of the gradient (um); the size under which they removed unconnected pieces (um) | `SCALE: [12, 30, 16.5, 70] as number[]` | 12, 30, 16.5; 70 um (Steiniger et al. 2016, PLoS ONE 11:e0168173; https://doi.org/10.1371/journal.pone.0168173) | measured |
| where we part wide from narrow: the flat disc that must fit inside a wide vessel (um), and its height where it stands across the sections (um). A drawing choice, made in pipeline/scans/marrow/build.py to lie at the middle of the authors' scale | `LIMIT: [16, 30]` |  | choice |
| shares of the block's volume: all vessels, the wide part, the narrow part, wall and hollow together | `VESSELS: [0.089, 0.065, 0.024]` | 8.9%, 6.5% and 2.4% (our measurement of Zenodo 129037, R4_diameter.ply; https://doi.org/10.5281/zenodo.129037) | measured |
| a wide vessel where a section cuts it: the narrow side of its profile, median and middle half; its long side, median and middle half; the circle of equal area, median (um) | `SINUS: [12, 8, 18, 27, 15, 47, 17] as number[]` | 12 um, 8 to 18 um; 27 um, 15 to 47 um; 17 um (our measurement of Zenodo 129037, R4_diameter.ply: 813 profiles on sections 2 to 20 of the block; https://doi.org/10.5281/zenodo.129037) | measured |
| a narrow vessel where a section cuts it: the narrow side of its profile, median and middle half; the circle of equal area, median (um) | `CAPILLARY: [7, 5, 10, 10] as number[]` | 7 um, 5 to 10 um; 10 um (our measurement of Zenodo 129037, R4_diameter.ply: 976 profiles on sections 2 to 20 of the block; https://doi.org/10.5281/zenodo.129037) | measured |
| the authors' own shape diameter, stored at every point of their surface: its median over our narrow part and over our wide part (um) | `AUTHORS: [9, 14]` | 9 and 14 um (the values in R4_diameter.ply of Zenodo 129037, weighted by area, in the block; https://doi.org/10.5281/zenodo.129037) | measured |
| how much of the vessel volume of the whole region would count as wide with the limit at 12, at 16 and at 20 um | `SENSITIVE: [0.92, 0.71, 0.48]` | 92%, 71% and 48% (our measurement of Zenodo 129037, R4_diameter.ply; https://doi.org/10.5281/zenodo.129037) | measured |
| the narrow stretches in the block, and those of them that open into a wide vessel inside it | `JOINS: [111, 72]` | 111 and 72 (our count on the surface as shown, of Zenodo 129037, R4_diameter.ply; https://doi.org/10.5281/zenodo.129037) | measured |
| what the block is made of, by area on its sections: fat, bone, vessels, and the rest | `TISSUE: [0.39, 0.05, 0.09, 0.47] as number[]` | 39%, 5%, 9% and 47% (our reading of the registered sections of Zenodo 128996, R4.zip, sections 2 to 20; https://doi.org/10.5281/zenodo.128996) | measured |
| from a point of the tissue that is neither vessel, fat nor bone, the straight distance to the nearest wide vessel: median, and the distance that nine points in ten are within; to the nearest vessel of any width: the same two (um) | `FAR: [13, 31, 8.5, 19] as number[]` | 13 and 31 um; 8.5 and 19 um (our measurement of Zenodo 129037 and 128996, sections 6 to 16 of the block; https://doi.org/10.5281/zenodo.128996) | measured |
| a fat cell: its largest profile on a section, as a circle of equal area, median and middle half (um); the cells shown | `FAT: [36.5, 33, 40, 130] as number[]` | 36.5 um, 33 to 40 um (207 cells); 130 (our reading of the registered sections of Zenodo 128996, R4.zip; https://doi.org/10.5281/zenodo.128996) | measured |
| the size usually given for fat cells of iliac crest marrow (um) | `FAT_USUAL: [50, 65]` | about 50 um mean diameter at 15% fat, about 65 um at 50% (Shah et al. 2003, J Nucl Med 44:774-783, as checked for the drawn scene in marrow.ts; https://jnm.snmjournals.org/content/44/5/774) | measured |
| fat cells are shown when their middle lies further back than this many micrometres behind the middle of the block. A drawing choice, made in pipeline/scans/marrow/build.py | `FAT_BACK: 18` |  | choice |

## Synovial joint

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 8 times life size | `U: 0.008` |  | choice |
| width of the bone ends drawn: a generic hinge joint, smaller than a knee (the lower end of the femur is 67 mm wide in women and 77 mm in men: Lonner et al. 2008, Clin Orthop Relat Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC2565021) | `WIDTH: 50` |  | choice |
| articular cartilage | `CARTILAGE: 2.5` | Articular cartilage is hyaline cartilage and is 2 to 4 mm thick (Sophia Fox, Bedi & Rodeo 2009, Sports Health 1:461 (PMC3445147); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=3445147&rettype=xml). The 1-2 mm figure for smaller joints was not checked | measured |
| fibrous capsule; ligament; tendon | `CAPSULE: 2, LIGAMENT: 2.4, TENDON: 3.6` | Patellar tendon (ultrasound, no tendinopathy): midpoint 3.6 +/- 0.7 mm, proximal 5.1 +/- 1.0 mm. Normal MCL attachment thickness: tibial 2.3 mm (1.3-3.2), femoral 4.3 mm (3.3-5.6). Hip capsule 4.4 +/- 0.4 mm (Nishida et al. 2021, J Clin Med (PMC8471213); Meyer et al. 2021, Arch Orthop Trauma Surg (PMC9596543) citing Lee 1996; Tsutsumi et al. 2020, J Anat 236:946 (PMC7163583); https://pmc.ncbi.nlm.nih.gov/articles/PMC8471213/) | measured |
| how thick the synovial membrane is drawn: about ten times thicker than life (it is under 0.1 mm) | `MEMBRANE_DRAWN: 0.8` |  | choice |
| thickness of the slice drawn | `SLICE: 6` |  | choice |

## Cartilage and tendon

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 800 times life size | `U: 8e-4` |  | choice |
| a cartilage cell | `CHONDROCYTE: 15` | chondrocytes 10 to 30 um in diameter (Scholten); mean cell diameter 13 um in adult human articular cartilage (Hunziker) (Scholten PM et al., J Biomed Mater Res A 2011 (PMC3139701); Hunziker EB et al., Osteoarthritis Cartilage 2002;10:564 (PMID 12127837, abstract); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=3139701&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=12127837&rettype=abstract&retmode=text). The larger-deeper-in gradient was not checked | measured |
| the perichondrium | `PERICHONDRIUM: 100` | 186 +/- 146 um, range 90-596 um, on human nasal cartilage (Karacalar et al. 2005, Aesthetic Plast Surg; https://pubmed.ncbi.nlm.nih.gov/16044238/); no measurement on airway or rib cartilage was found | measured |
| a collagen fibre of tendon, across | `FIBRE: 12` | type I collagen fibers: length about mm and diameter about 10 um (Salvatore); fiber diameters consistently between 10 and 50 um in rat tendons, said to be conserved in larger species (Lee); fascicles 50-300 um (Wikipedia) (Salvatore L et al., Front Bioeng Biotechnol 2021 (PMC8112590); Lee AH, Elliott DM, J Anat 2019 (PMC6326909, abstract); Wikipedia, Tendon (last resort, for fascicles only); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=8112590&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6326909&rettype=xml ; https://en.wikipedia.org/wiki/Tendon) | measured |
| a tendon cell: length and width | `TENOCYTE: [60, 6]` | length: 20-70 um (tenoblasts), 80-300 um (mature tenocytes); mouse cell body 60 um (embryo) falling to 27 um (6 weeks); rat 15-25 um. Width: 4-7 um (rat), 8-20 um (tenoblasts) (Franchi et al. 2007, ScientificWorldJournal 7:404-20; Kalson et al. 2015, eLife 4:e05958 (mouse tail tendon, serial block-face EM); J Vet Med Sci 2017;79(12), PMC5745172 (quoting rat tail tendon data); https://cris.unibo.it/retrieve/handle/11585/47275/e1dcb334-d8c5-7715-e053-1705fe0a6cc9/132725.pdf ; https://pmc.ncbi.nlm.nih.gov/articles/PMC4438642/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC5745172/) | measured |
| capillary | `CAP: 8` | diameter of a capillary lumen ranges from 5-10 micrometers (OpenStax Anatomy and Physiology 2e sec. 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |
