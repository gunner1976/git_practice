# Measurements under the microscope

Written by `web/scripts/sizes.mjs` from the comments on the constants at the top of each scene in `web/src/micro/`. Do not edit by hand.

The scenes are built from published numbers, not from models or images. Every size is a named constant. Its status is one of:

- **measured**: checked against the source named (52 sizes)
- **reference**: the usual value of textbooks, not checked against a source (94 sizes)
- **choice**: not a fact about the body: the scale, how much is drawn, or by how much a part is drawn too large, which the app also says (32)

Units are micrometres unless the scene says otherwise (the synapse, sarcomere and cell membrane are in nanometres; the lymph node and spinal cord in millimetres).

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

## Cell membrane

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 12 million times life size | `U: 0.012` |  | choice |
| thickness of the bilayer, head to head | `THICK: 4.6` | phosphate-to-phosphate 42.5 A apical plasma membrane, 35.6 A basolateral, 37.5 A ER; pure POPC head-to-head 3.70 nm; textbook about 4 nm with 3 nm hydrophobic (Mitra et al. 2004 PNAS 101:4083 (PMC384699); Grote and Lyubartsev 2020 J Phys Chem B Table 4 (PMC7584372); Cell Biology by the Numbers; https://pmc.ncbi.nlm.nih.gov/articles/PMC384699). Borderline, at the top of the range. Animal: rat hepatocyte membranes (Mitra, snippet only) | measured |
| area of membrane taken by one lipid | `AREA: 0.65` | area per lipid POPC 0.643 nm2 at 303 K, DPPC 0.631 nm2 at 323 K, DMPC 0.599 nm2 (experiment) (Grote and Lyubartsev 2020 J Phys Chem B (PMC7584372), experimental column after Kucerka et al; https://pmc.ncbi.nlm.nih.gov/articles/PMC7584372/) | measured |
| share of the lipid molecules that are cholesterol | `CHOLESTEROL: 0.25` | 20-50% in a plasma membrane | reference |
| concentrations in mmol per litre: outside and inside | `NA: [145, 12], K: [4, 140]` | Na+ 145 mM outside, 12 mM inside; K+ 4 mM outside, 155 mM inside (OpenStax Biology 2e, Table 35.1 Ion Concentration Inside and Outside Neurons; https://openstax.org/books/biology-2e/pages/35-2-how-neurons-communicate). K inside is 155 in OpenStax against 140 in the model (10% apart; 140 is the figure in other texts, seen as snippets) | measured |
| ionic radii | `ION: [0.1, 0.14]` | K+ 1.33 A, Na+ 0.95 A (Pauling-type radii); alternatively K+ 138 pm, Na+ 102 pm (Stony Brook Neurotext: Ion Channel Permeation and Selectivity; MIT OCW 5.111 lecture notes; https://neurotext.library.stonybrook.edu/C4/C4_3/C4_3.html). Seen in search-result snippets, pages not opened | measured |
| how many times too large the ions are drawn | `ION_DRAWN: 2.5` |  | choice |
| an actin filament, across | `ACTIN: 7` | actin microfilaments 5-7 nm (SynapseWeb (Harris lab, Univ. Texas): Relative sizes of cellular ultrastructural elements; https://synapseweb.clm.utexas.edu/8-how-small-it) | measured |
| depth of fluid drawn on each side | `FLUID: 6` |  | choice |

## Neuron

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 400 times life size | `U: 4e-4` |  | choice |
| cell body, across | `SOMA: 55` | large (alpha) motoneuron cell bodies 33-59 um, intermediate 24-33 um, human L5 (Kawamura, O'Brien, Okazaki and Dyck 1977 J Neuropathol Exp Neurol 36:861; https://mayoclinic.elsevierpure.com/en/publications/lumbar-motoneurons-of-man-ii-the-number-and-diameter-distribution) | measured |
| nucleus | `NUCLEUS: 15` | motor cell bodies 67-135 um with a nucleus of 11-18 um (classic description) (Ferrucci et al. 2018 Histol Histopathol 33:1021 (review, quoting an older description); https://air.unimi.it/retrieve/ac8ba2d2-f917-47af-9b47-46b2ac2127af/Ferrucci-33-1021-1046-2018_compressed.pdf). Weak support: figure seen only in a search-result snippet, the PDF could not be read as text, and the species of the quoted description was not confirmed. Pale nucleus with a single prominent nucleolus is confirmed by several university histology pages (snippets) | measured |
| axon, and the outside of its myelin | `AXON: 6, FIBRE: 10` | optimal g-ratio (axon/fibre) 0.6, matches some peripheral fibres; large human ventral-root motor axons are over 7 um (Chomiak and Hu 2009 PLoS One (PMC2771903), after Rushton 1951; https://pmc.ncbi.nlm.nih.gov/articles/PMC2771903/). Absolute sizes only loosely checked: a human post-mortem study classes ventral-root fibres over 7 um as motor (snippet); the human alpha-fibre peak diameter (Kawamura 1977 part I) could not be read | measured |
| internode: the stretch of myelin made by one Schwann cell | `INTERNODE: 1000` | about 100 times the outer diameter of the fibre (Nat Commun 2015, 10.1038/ncomms9073) | measured |
| node of Ranvier, the bare gap | `NODE: 1.2` | 1-1.5 um (eLife 2017;6:e23329, in rat) | measured |
| a dendrite where it leaves the cell body, and how far the dendrites reach | `DENDRITE: 5, REACH: 380` | about 5 um; a few hundred um | reference |
| axon terminal (bouton) | `BOUTON: 2` | cortical boutons average major diameter 1.1 um; C-boutons on alpha-motoneurons 3-6 um in human (3-8 um cat) (Bunce et al. 2011 Neuroimage (PMC3500621, snippet); Deardorff et al. 2014 Front Neural Circuits (PMC4167003); https://pmc.ncbi.nlm.nih.gov/articles/PMC4167003/). 2 um lies between ordinary boutons (about 1 um, rhesus monkey cortex, snippet only) and the large C-boutons on human motoneurons (3-6 um, full text read, citing Pullen 1992) | measured |

## Synapse

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 100,000 times life size | `U: 1e-4` |  | choice |
| the cleft | `CLEFT: 22` | 22.0 +- 0.5 nm by cryo-electron tomography of mouse cortical synapses (PMC4782104); 20 nm is the usual figure | measured |
| synaptic vesicle | `VESICLE: 40` | 25-60 nm in mammalian central synapses, most near 40 (same review) | measured |
| postsynaptic density: thickness, and across | `PSD: [35, 230]` | 20-50 nm thick; about 0.04 um2 in area, so about 230 nm across (hippocampal reconstructions) | measured |
| the terminal (bouton) and the dendritic spine it meets | `BOUTON: 1000, SPINE: 600` | bouton average major diameter 1.1 um; spine head width mean 0.46 um, median 0.40 um, range 0.84 um; spine length mean 1.50 um (Swanger et al. 2011 Mol Brain Table 2, pooled EM studies (PMC3213078); Bunce et al. 2011 Neuroimage (PMC3500621); https://pmc.ncbi.nlm.nih.gov/articles/PMC3213078/). Animals: rat hippocampus (spines), rhesus monkey cortex (boutons, snippet only) | measured |
| channels, receptors and transporters, across | `PROTEIN: 10` | nicotinic acetylcholine receptor: whole pentamer about 160 A long and up to about 80 A in diameter (Unwin group, MRC Laboratory of Molecular Biology: acetylcholine receptor page; https://www2.mrc-lmb.cam.ac.uk/groups/nu/ach-receptor2.php). Animal: Torpedo (electric ray), 55-80% identical to the human muscle receptor | measured |
| mitochondrion: width and length | `MITO: [250, 500]` | mitochondria 100-500 nm across; presynaptic mitochondria volume 0.043-0.056 um3 (mean), small and short (SynapseWeb size table; Delgado et al. 2019 Biol Open (PMC6737966); https://pmc.ncbi.nlm.nih.gov/articles/PMC6737966). Animal: mouse (hippocampus CA1, accumbens, cortex) | measured |

## Spinal cord and a reflex

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 15 times life size | `U: 0.015` |  | choice |
| the cord, side to side and front to back | `CORD: [13, 9]` | C5: transverse 13.3 +/- 2.2 mm, anteroposterior 7.4 +/- 1.6 mm; T8: 8.3 by 6.3 mm; MRI at C4 14 by 8.7 mm (Frostell et al. 2016 Front Neurol (PMC5179522); Sherman et al. 1990 AJNR; https://pmc.ncbi.nlm.nih.gov/articles/PMC5179522/). Front to back 9 is at the upper edge: pooled estimate 7.4 mm (+/- 2 SD 1.6), single MRI series 8.7 mm (snippet) | measured |
| dorsal root ganglion: long and across | `DRG: [4.5, 3]` | L1 ganglion 4.35 +/- 0.89 mm long, 3.38 +/- 0.77 mm wide; L5 11.58 by 6.40 mm (AJNR Am J Neuroradiol 2006;27:2098, Table 2 Dimensions of DRGs (PMC7977207); https://pmc.ncbi.nlm.nih.gov/articles/PMC7977207/table/T2/) | measured |
| roots, and the spinal nerve they form | `ROOT: 1.1, NERVE: 2` | 1-2 mm and 2-3 mm | reference |
| length of cord drawn | `LEN: 8` |  | choice |

## Retina

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 2000 times life size | `U: 2e-3` |  | choice |
| pigment epithelium: height and width of a cell | `RPE: [12, 14]` | RPE cell row-to-row spacing 13.8 +/- 1.1 um at 3 deg and 13.7 +/- 0.7 um at 7 deg; histologic RPE thickness in macula 10.3 +/- 2.8 um (Liu, Kocaoglu et al. 2016 Invest Ophthalmol Vis Sci (PMC4970801); https://pmc.ncbi.nlm.nih.gov/articles/PMC4970801/) | measured |
| rod outer segment: length and width | `ROD_OS: [25, 2]` | human rod outer segment diameter 2 um, length 25 um (BioNumbers 109779 (Rodieck 1998, The First Steps in Seeing, p.545); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=109779) | measured |
| cone outer segment (shorter and tapered) and the width of its inner segment | `CONE: [13, 6]` | primate cone outer segment length 13 um, diameter 3 um at base tapering to 1 um at tip (Pflugers Arch 2007;454:805, Table 2 Physical dimensions of the outer segment (PMC2877390); https://pmc.ncbi.nlm.nih.gov/articles/PMC2877390/table/T2/). The inner-segment width of 6 um was NOT found directly: the nearest figure is a minimum cone-to-cone spacing of 6-8 um in peripheral human retina (snippet) | measured |
| inner segments; then the layers above: outer nuclear, outer plexiform, inner nuclear, inner plexiform,  ganglion cells, nerve fibres | `IS: 30, ONL: 45, OPL: 20, INL: 40, IPL: 40, GCL: 25, NFL: 15` | about 250 um in all near the macula, thinner at the edge | reference |
| a ganglion cell body | `GANGLION: 16` | parasol retinal ganglion cell soma 16.5 um (BioNumbers 112285 (Dacey and Petersen 1992); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=112285). One cell type only; midget cell soma size not found | measured |
| rods to each cone, over the whole retina | `RODS_PER_CONE: 20` | mean 92 million rods (77.9-107.3) and 4.6 million cones (4.08-5.29), ratio 20 to 1 (Curcio et al. 1990 J Comp Neurol 292:497 (PubMed 2324310); https://pubmed.ncbi.nlm.nih.gov/2324310/). Seen in search-result snippets of the abstract | measured |

## Organ of Corti (hearing)

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1000 times life size | `U: 1e-3` |  | choice |
| basilar membrane: width and thickness | `BM: [300, 5]` | about 100 um wide at the base of the cochlea to 500 um at the apex | reference |
| height of the organ, basilar membrane to the tops of the hair cells | `HEIGHT: 55` |  | reference |
| inner hair cell: length and width | `IHC: [34, 10]` | average inner hair cell length 34.0 um (SD 4.4, n = 31), no systematic change along the cochlea (PLoS One 2012;7:e49338, Structure and Mechanics of Supporting Cells in the Guinea Pig Organ of Corti (PMC3492263); https://pmc.ncbi.nlm.nih.gov/articles/PMC3492263/). Animal: guinea pig. Width 10 not found in any source. A physics review gives about 30 um for inner hair cells (snippet) | measured |
| outer hair cell | `OHC: [30, 7]` | human outer hair cells 25 um at the base (20 kHz place) to 70 um at the apex; diameter constant at 7 um (Pujol et al., Journey into the World of Hearing (cochlea.eu): Outer hair cells; https://www.cochlea.eu/en/hair-cells/outer-hair-cells-ohcs) | measured |
| tallest stereocilia | `CILIA: 6` | 2-6 um | reference |
| hair cells along the cochlea: one every | `EVERY: 10` | 3000-3500 inner hair cells in a human cochlea; basilar membrane about 34-35 mm long (about one inner hair cell per 10 um) (Pujol et al., Journey into the World of Hearing (cochlea.eu): Inner hair cells; https://www.cochlea.eu/en/hair-cells/inner-hair-cells-ihcs). Cell count read on the page; membrane length from Britannica and Springer snippets | measured |

## Skeletal muscle fibre

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 3000 times life size | `U: 3e-3` |  | choice |
| fibre diameter | `FIBRE: 24` | skeletal muscle fibres up to 100 um in diameter and up to 30 cm long (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle) | measured |
| myofibril diameter | `FIBRIL: 1.2` | myofibrils approximately 1.2 um in diameter (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle) | measured |
| sarcomere at rest, and its A band (the length of the thick filaments) | `SL: 2.5, A: 1.65` | thick filaments 1.65 um (PMC5034364); sarcomere 2.0-2.5 um is the usual range | measured |
| T tubule and the tubes of the sarcoplasmic reticulum | `TT: 0.12, SR: 0.06` | about 0.1 um and 0.05 um; in skeletal muscle the T tubules lie where A and I bands meet, two to a sarcomere | reference |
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
| tropomyosin spans seven actins, with one troponin: every 38.5 nm along the thin filament | `TROPONIN: 38.5` |  | reference |

## Cardiac muscle

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 4000 times life size | `U: 0.004` |  | choice |
| sarcomere, Z line to Z line | `SL: 2.0` | 2.0-2.3 um in human ventricular cells (PMC2833295) | measured |
| half-width and half-thickness of a cell | `A: 10, B: 6.5` | human ventricular cells are about 20 um wide (21 +- 2, PMC2833295); "120 x 20 x 10 um" in a review (PMC4295200) | measured |
| cell length | `LEN: [100, 150]` | 141-148 um in healthy human ventricle, commonly given as 100-150 | measured |
| myofibril diameter | `FIBRIL: 1.2` | 1-2 um | reference |
| mitochondrion: width and length | `MITO: [1.0, 1.9]` | 0.5-1 um by 1-2 um, in rows between the myofibrils (PMC4295200) | measured |
| T tubule diameter | `TT: 0.32` | 317 +- 24 nm in human ventricle (PMC6251183) | measured |
| tubule of the sarcoplasmic reticulum | `SR: 0.05` | 0.02-0.06 um | reference |
| Z line thickness | `Z: 0.12` | about 0.1 um in cardiac muscle | reference |
| nucleus, length and width | `NUCLEUS: [14, 5]` | about 10-15 by 5 um | reference |
| capillary, outer diameter | `CAP: 6` | 5-8 um, about one beside every muscle cell | reference |
| gap junction plaque and desmosome, across | `GAP: 0.6, DESMO: 0.36` | up to about 1 um, and about 0.2-0.5 um | reference |

## Airway wall: cilia and mucus

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 900 times life size | `U: 9e-4` |  | choice |
| height of the lining, and width of one of its cells | `EPI: 50, CELL: 8.4` | 50-60 um, 6-10 um | reference |
| cilia: length and width | `CILIA: [6, 0.25]` | 5-7 um by 0.25 um; 200-300 on a cell | reference |
| how many times too thick the cilia are drawn | `CILIA_DRAWN: 2` |  | choice |
| one goblet cell among this many cells | `GOBLET_IN: 6` | about one in five to ten | reference |
| layers under the lining: loose tissue, smooth muscle, cartilage plate | `LAMINA: 60, MUSCLE: 60, CART: 260` |  | reference |
| capillary, and an acinus of the gland | `CAP: 8, ACINUS: 40` |  | reference |

## Alveoli

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 300 times life size | `U: 3e-4` |  | choice |
| an alveolus, across | `ALVEOLUS: 200` | about 200 um | reference |
| respiratory bronchiole, across | `BRONCHIOLE: 400` | 0.3-0.5 mm | reference |
| capillary | `CAP: 8` | 5-8 um, hardly wider than a red blood cell | reference |
| type II cell, and a macrophage | `TYPE2: 10, MACROPHAGE: 20` | about 10 um and 20 um | reference |
| arteriole and venule beside the bronchiole | `VESSEL: 90` | about 100 um | reference |
| the barrier between air and blood (not drawn: thinner than a line at this scale) | `BARRIER: 0.5` | about 0.5 um | reference |

## Blood

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 5000 times life size | `U: 5e-3` |  | choice |
| red blood cell: across, and thick at the rim (thinner in the middle) | `RBC: [7.8, 2.5]` | 7.5-8 um by 2.5 um | reference |
| white cells, across | `NEUTROPHIL: 12, EOSINOPHIL: 13, BASOPHIL: 11, LYMPHOCYTE: 8, MONOCYTE: 17` | neutrophil 10-12 um, eosinophil 12-15, basophil 10-12, lymphocyte 7-9, monocyte 15-20 | reference |
| platelet | `PLATELET: 2.5` | 2-3 um | reference |
| the venule they are in | `VESSEL: 44` | venules are 10-100 um | reference |

## Artery, capillaries and vein

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 200 times life size | `U: 2e-4` |  | choice |
| a small muscular artery: lumen, and its wall | `ARTERY: [500, 130]` | wall about a quarter of the lumen | reference |
| the vein that runs with it: wider, with a thin wall | `VEIN: [700, 55]` |  | reference |
| arteriole, capillary, venule | `ARTERIOLE: 30, CAP: 8, VENULE: 40` | about 30 um, 8 um, 40 um | reference |

## Lymph node

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 40 times life size | `U: 0.04` |  | choice |
| the node: long and short axis | `NODE: [10, 6.4]` | a normal node is up to about 10 mm in its short axis; many are smaller | reference |
| a follicle, and the germinal centre in it | `FOLLICLE: 0.8, GERMINAL: 0.46` | 0.2-1 mm | reference |
| thickness of the slice drawn | `SLICE: 0.5` |  | choice |

## Stomach lining: pits and glands

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 500 times life size | `U: 5e-4` |  | choice |
| thickness of the mucosa, and the depth of a pit | `MUCOSA: 950, PIT: 200` | about 1 mm; the pit is the top fifth to quarter | reference |
| one gland every | `EVERY: 90` |  | reference |
| cells, across: parietal, chief, mucous, enteroendocrine | `PARIETAL: 22, CHIEF: 13, MUCOUS: 12, ENDO: 9` | 20-25, 12-15, 10-12, 8-10 um | reference |
| capillary; muscle layer under the glands (muscularis mucosae) | `CAP: 8, MUSCLE: 40` |  | reference |

## Intestinal villi

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 250 times life size | `U: 2.5e-4` |  | choice |
| villus: height and width | `VILLUS: [800, 120]` | 0.5-1 mm tall, about 0.1 mm wide | reference |
| crypt: depth and width | `CRYPT: [320, 50]` | 0.3-0.5 mm deep | reference |
| the cells of the lining: tall columnar cells about 25 um high; goblet cells about 10 um across | `ENTEROCYTE: 25, GOBLET: 10` |  | reference |
| lacteal, capillaries | `LACTEAL: 30, CAP: 8` | about 30 um; 8 um | reference |
| microvilli (not drawn: a hundredth of the width of a line at this scale) | `MICROVILLUS: 1` | 1 um tall, 0.1 um across, some 3000 to a cell | reference |

## Liver lobule

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 250 times life size | `U: 2.5e-4` |  | choice |
| the lobule: across (flat to flat) | `LOBULE: 1000` | about 1 mm | reference |
| hepatocyte | `CELL: 25` | 20-30 um | reference |
| central vein; sinusoid | `CENTRAL: 80, SINUSOID: 10` | about 80 um; 10 um | reference |
| at each corner: portal venule, hepatic arteriole, bile ductule | `PORTAL: [60, 20, 25]` | about 60, 20 and 25 um | reference |
| bile canaliculus | `CANALICULUS: 1` | about 1 um (drawn 3 um: see the part) | reference |

## Pancreatic islet

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 800 times life size | `U: 8e-4` |  | choice |
| islet, across | `ISLET: 120` | 50-250 um; about 120 um is typical | reference |
| an islet cell | `CELL: 10` | about 10 um | reference |
| shares of the islet's cells | `SHARE: [0.6, 0.3, 0.1]` | beta about 60 %, alpha about 30 %, delta under 10 % (in man they are intermingled) | reference |
| acinus, across, and its cells | `ACINUS: 40` | about 40 um; cells about 15 um | reference |
| capillary | `CAP: 8` | 8 um | reference |

## Adrenal gland: cortex and medulla

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 260 times life size | `U: 2.6e-4` |  | choice |
| thickness of each layer | `CAPSULE: 100, GLOM: 150, FASC: 800, RETIC: 200, MEDULLA: 600` | the cortex is 1-2 mm, of which the glomerulosa is about 15%, the fasciculata 75-80%, the reticularis 5-10% | reference |
| a cord of the fasciculata (one or two cells), and a sinusoid between cords | `CORD: 34, SINUS: 10` |  | reference |
| the central vein | `VEIN: 90` |  | reference |

## Thyroid follicles

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 700 times life size | `U: 7e-4` |  | choice |
| follicles, across: smallest and largest drawn | `FOLLICLE: [140, 250]` | 50-500 um | reference |
| a follicular cell, and a parafollicular (C) cell | `CELL: 13, C_CELL: 18` | 10-15 um; C cells are larger and paler | reference |
| capillary | `CAP: 8` |  | reference |

## Nephron

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 80 times life size | `U: 8e-5` |  | choice |
| renal corpuscle, across | `CORPUSCLE: 200` | about 200 um | reference |
| arterioles | `AFFERENT: 22, EFFERENT: 16` | afferent 21.5 um, efferent 15.9 um in human kidney (PMC6293306) | measured |
| glomerular and peritubular capillaries | `CAPILLARY: 8` | 8-10 um | reference |
| proximal tubule: length of its convoluted part, and diameter | `PCT: [14000, 55]` | about 14 mm and 50-60 um | reference |
| thin limbs of the loop, and the thick ascending limb | `THIN: 18, THICK: 30` | 12-20 um and about 30 um | reference |
| distal convoluted tubule: length and diameter | `DCT: [5000, 40]` | about 5 mm and 30-50 um | reference |
| collecting duct: where it starts in the cortex, and at the papilla | `DUCT: [40, 200]` | 40 um widening to 200 um | reference |
| from this corpuscle (of a nephron beside the medulla) down to the medulla, and the depth of the medulla to the papilla | `TO_MEDULLA: 1000, MEDULLA: 16000` | a medulla 15-20 mm deep | reference |

## Testis: where sperm are made

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1600 times life size | `U: 1.6e-3` |  | choice |
| the tubule, across | `TUBULE: 200` | 150-250 um | reference |
| cells, across: spermatogonium, primary spermatocyte, round spermatid, Leydig cell | `GONIUM: 12, CYTE: 16, TID: 8, LEYDIG: 16` | 12, 16, 8, 15-20 um | reference |
| sperm: head and tail | `SPERM: [5, 50]` | head about 5 um, whole cell 55-60 um | reference |
| capillary | `CAP: 9` |  | reference |

## Sperm cell

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 10,000 times life size | `U: 1e-2` |  | choice |
| head: length, width, thickness | `HEAD: [5, 3, 1.5]` | 4-5 um by 2.5-3.5 um, flattened | reference |
| share of the head under the acrosome | `ACROSOME: 0.6` | 40-70% | reference |
| midpiece: length and width | `MID: [4.5, 0.8]` | about as long as the head, under 1 um wide | reference |
| turns of the mitochondrial sheath | `GYRES: 12` | 10-15 | reference |
| the rest of the tail: length, and width where it starts and ends | `TAIL: [48, 0.5, 0.2]` | about 45-50 um, 0.5 um tapering | reference |

## Ovary: follicle and egg

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 700 times life size | `U: 7e-4` |  | choice |
| the antral follicle drawn, across its granulosa | `FOLLICLE: 400` | the antrum appears at 200-400 um; a follicle ready to ovulate is about 20 mm | reference |
| fully grown oocyte, its nucleus, and the zona pellucida round it | `OOCYTE: 110, NUCLEUS: 40, ZONA: 15` | 110-120 um, about 40 um, 15 um | reference |
| a granulosa cell | `GRANULOSA: 11` | about 10 um | reference |
| theca interna and externa, each | `THECA: 22` |  | reference |
| primordial follicle: oocyte, and whole | `PRIMORDIAL: [28, 40]` | about 30 um and 40 um | reference |
| primary follicle: oocyte, and whole | `PRIMARY: [60, 86]` | 60 um and 85 um | reference |

## Skin

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 80 times life size | `U: 8e-5` |  | choice |
| epidermis of thin skin, and its layers from the surface down: corneum, granulosum, spinosum, basale | `STRATA: [20, 10, 55, 15]` | about 0.1 mm in all | reference |
| dermis; the fat under it (as much of it as is drawn) | `DERMIS: 1500, FAT: 1300` | 1-2 mm; from a millimetre to centimetres | reference |
| hair shaft and follicle | `HAIR: 70, FOLLICLE: 200` | hair about 70 um; follicle 0.2 mm wide, its bulb 3-4 mm down | reference |
| eccrine sweat gland: coil across, and its duct | `SWEAT: [400, 40]` | coil 0.4 mm, duct 40 um | reference |
| Meissner corpuscle; Pacinian corpuscle | `MEISSNER: [100, 50], PACINIAN: [1000, 600]` | about 100 by 50 um; about 1 mm long | reference |
| a fat cell | `ADIPOCYTE: 100` | 50-150 um | reference |

## Bone

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 300 times life size | `U: 3e-4` |  | choice |
| osteon, across; its central canal | `OSTEON: 220, CANAL: 50` | about 0.2 mm; 50 um | reference |
| a lamella | `LAMELLAE: 6` | 3-7 um thick; four to twenty to an osteon (fewer, thicker ones are drawn) | reference |
| lacuna with its osteocyte | `LACUNA: [20, 9]` | about 20 by 10 um | reference |
| canaliculus | `CANALICULUS: 0.3` | 0.2-0.5 um (drawn 1.5 um: see the part) | reference |
| a trabecula of spongy bone | `TRABECULA: 150` | 0.1-0.2 mm thick | reference |
| osteoclast | `OSTEOCLAST: 80` | 50-100 um, with many nuclei | reference |
