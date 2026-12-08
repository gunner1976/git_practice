# Measurements under the microscope

Written by `web/scripts/sizes.mjs` from the comments on the constants at the top of each scene in `web/src/micro/`. Do not edit by hand.

The scenes are built from published numbers, not from models or images. Every size is a named constant. Its status is one of:

- **measured**: a source was found that gives this value, or a range it lies in; the row names it (133 sizes). Where the source is an animal, was seen only in a search-result snippet, or covers only some of the numbers on the row, the row says so. The look-ups were done in one pass by automated searches; two of them (the retinal layers and the spinal roots) were re-read independently. They have not been reviewed by an anatomist
- **reference**: the usual value of textbooks, not checked against a source (104 sizes)
- **choice**: not a fact about the body: the scale, how much is drawn, or by how much a part is drawn too large, which the app also says (68)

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
| thickness of the bilayer, head to head | `THICK: 4.2` | phosphate-to-phosphate 42.5 A apical plasma membrane, 35.6 A basolateral, 37.5 A ER; pure POPC head-to-head 3.70 nm; textbook about 4 nm with 3 nm hydrophobic (Mitra et al. 2004 PNAS 101:4083 (PMC384699); Grote and Lyubartsev 2020 J Phys Chem B Table 4 (PMC7584372); Cell Biology by the Numbers; https://pmc.ncbi.nlm.nih.gov/articles/PMC384699). Borderline, at the top of the range. Animal: rat hepatocyte membranes (Mitra, snippet only) | measured |
| area of membrane taken by one lipid | `AREA: 0.65` | area per lipid POPC 0.643 nm2 at 303 K, DPPC 0.631 nm2 at 323 K, DMPC 0.599 nm2 (experiment) (Grote and Lyubartsev 2020 J Phys Chem B (PMC7584372), experimental column after Kucerka et al; https://pmc.ncbi.nlm.nih.gov/articles/PMC7584372/) | measured |
| share of the lipid molecules that are cholesterol | `CHOLESTEROL: 0.33` | about 30-40% of the lipids of a plasma membrane (BioNumbers 113404, after Lange et al. 1989, cultured human fibroblasts; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=113404) | measured |
| concentrations in mmol per litre: outside and inside | `NA: [145, 12], K: [4, 140]` | Na+ 145 mM outside, 12 mM inside; K+ 4 mM outside, 155 mM inside (OpenStax Biology 2e, Table 35.1 Ion Concentration Inside and Outside Neurons; https://openstax.org/books/biology-2e/pages/35-2-how-neurons-communicate). K inside is 155 in OpenStax against 140 in the model (10% apart; 140 is the figure in other texts, seen as snippets) | measured |
| ionic radii | `ION: [0.1, 0.14]` | K+ 1.33 A, Na+ 0.95 A (Pauling-type radii); alternatively K+ 138 pm, Na+ 102 pm (Stony Brook Neurotext: Ion Channel Permeation and Selectivity; MIT OCW 5.111 lecture notes; https://neurotext.library.stonybrook.edu/C4/C4_3/C4_3.html). Seen in search-result snippets, pages not opened | measured |
| how many times too large the ions are drawn | `ION_DRAWN: 2.5` |  | choice |
| an actin filament, across | `ACTIN: 7` | actin microfilaments 5-7 nm (SynapseWeb (Harris lab, Univ. Texas): Relative sizes of cellular ultrastructural elements; https://synapseweb.clm.utexas.edu/8-how-small-it) | measured |
| depth of fluid drawn on each side | `FLUID: 6` |  | choice |

## Mitosis

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 5000 times life size | `U: 5e-3` |  | choice |
| the cell, across | `CELL: 20` | 15-25 um for a rounded dividing cell in culture | reference |
| the nucleus in interphase | `NUCLEUS: 9` | 6-10 um | reference |
| a metaphase chromosome: length, and width of one chromatid | `CHROMOSOME: [4, 0.7]` | 2-10 um long, about 0.7 um per chromatid | reference |
| chromosomes drawn; a human cell has 46 | `DRAWN: 8` |  | choice |
| how many times too thick the spindle fibres are drawn (a microtubule is 25 nm) | `FIBRE_DRAWN: 5` |  | choice |
| centrosome | `CENTROSOME: 1` | about 1 um | reference |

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

## Cerebral cortex and glia

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 200 times life size | `U: 2e-4` |  | choice |
| thickness of the six layers, I to VI | `LAYERS: [250, 200, 600, 300, 500, 650] as number[]` | 2-4 mm in all; proportions as in association cortex | reference |
| pyramidal cell bodies: layer III and layer V | `PYR: [20, 40]` | 15-25 um, and 30-50 um (the giant cells of the motor cortex reach 100) | reference |
| stellate (granule) cell | `STELLATE: 9` | under 10 um | reference |
| astrocyte body and the reach of its processes; oligodendrocyte; microglial cell | `ASTRO: [10, 50], OLIGO: 8, MICRO: 6` | 10 um and 50 um; 8 um; 6 um | reference |
| capillary | `CAP: 7` | 5-8 um | reference |
| how many times too thick the dendrites and axons are drawn | `FIBRE_DRAWN: 5` |  | choice |

## Cerebellar cortex

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 500 times life size | `U: 5e-4` |  | choice |
| the layers: molecular and granular | `MOLECULAR: 340, GRANULAR: 300` | 300-400 um and 100-500 um | reference |
| Purkinje cell body: across and tall | `PURKINJE: [35, 55]` | 30-40 um by 50-70 um | reference |
| granule cell | `GRANULE: 6` | 5-8 um, among the smallest neurons | reference |
| basket or stellate cell | `BASKET: 10` | about 10 um | reference |
| how many times too thick the fibres are drawn | `FIBRE_DRAWN: 3` |  | choice |

## Spinal cord and a reflex

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 12 times life size | `U: 0.012` |  | choice |
| the cord, side to side and front to back | `CORD: [13, 8]` | C5: transverse 13.3 +/- 2.2 mm, anteroposterior 7.4 +/- 1.6 mm; T8: 8.3 by 6.3 mm; MRI at C4 14 by 8.7 mm (Frostell et al. 2016 Front Neurol (PMC5179522); Sherman et al. 1990 AJNR; https://pmc.ncbi.nlm.nih.gov/articles/PMC5179522/). Front to back 9 is at the upper edge: pooled estimate 7.4 mm (+/- 2 SD 1.6), single MRI series 8.7 mm (snippet) | measured |
| dorsal root ganglion: long and across | `DRG: [7, 5.5]` | no measurement in the neck was found; in the lower back they grow from 4.4 by 3.4 mm (L1) to 11.6 by 6.4 mm (L5) (AJNR Am J Neuroradiol 2006;27:2098; https://pmc.ncbi.nlm.nih.gov/articles/PMC7977208/) | reference |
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
| inner segments | `IS: 30` | about 30 um | reference |
| the layers above: outer nuclear, outer plexiform, inner nuclear, inner plexiform, ganglion cells, nerve fibres | `ONL: 71, OPL: 30, INL: 40, IPL: 40, GCL: 49, NFL: 23` | beside the fovea 71, 30, 40, 40, 49 and 23 um, the whole retina 335 um; further out 294 um (Beijing Eye Study, BMC Ophthalmol 2020;20:49, Table 2, 384 eyes by OCT; https://pmc.ncbi.nlm.nih.gov/articles/PMC7017623/) | measured |
| a ganglion cell body | `GANGLION: 16` | parasol retinal ganglion cell soma 16.5 um (BioNumbers 112285 (Dacey and Petersen 1992); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=112285). One cell type only; midget cell soma size not found | measured |
| rods to each cone, over the whole retina | `RODS_PER_CONE: 20` | mean 92 million rods (77.9-107.3) and 4.6 million cones (4.08-5.29), ratio 20 to 1 (Curcio et al. 1990 J Comp Neurol 292:497 (PubMed 2324310); https://pubmed.ncbi.nlm.nih.gov/2324310/). Seen in search-result snippets of the abstract | measured |

## Organ of Corti (hearing)

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1000 times life size | `U: 1e-3` |  | choice |
| basilar membrane: width and thickness | `BM: [300, 12]` | 126 um wide at the base of the cochlea to 418 um at the apex; its fibrous layer is about 1 um thick, and with the layer of cells that covers it underneath 12-25 um, drawn here as one (Liu et al. 2015 Cell Tissue Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC4412841/) | measured |
| height of the organ, basilar membrane to the tops of the hair cells | `HEIGHT: 55` | no human figure found; in the guinea pig the pillar cells that span it are 55-75 um | reference |
| inner hair cell: length and width | `IHC: [34, 10]` | average inner hair cell length 34.0 um (SD 4.4, n = 31), no systematic change along the cochlea (PLoS One 2012;7:e49338, Structure and Mechanics of Supporting Cells in the Guinea Pig Organ of Corti (PMC3492263); https://pmc.ncbi.nlm.nih.gov/articles/PMC3492263/). Animal: guinea pig. Width 10 not found in any source. A physics review gives about 30 um for inner hair cells (snippet) | measured |
| outer hair cell | `OHC: [30, 7]` | human outer hair cells 25 um at the base (20 kHz place) to 70 um at the apex; diameter constant at 7 um (Pujol et al., Journey into the World of Hearing (cochlea.eu): Outer hair cells; https://www.cochlea.eu/en/hair-cells/outer-hair-cells-ohcs) | measured |
| tallest stereocilia | `CILIA: 5` | about 3-5 um, taller towards the apex of the cochlea | reference |
| hair cells along the cochlea: one every | `EVERY: 10` | 3000-3500 inner hair cells in a human cochlea; basilar membrane about 34-35 mm long (about one inner hair cell per 10 um) (Pujol et al., Journey into the World of Hearing (cochlea.eu): Inner hair cells; https://www.cochlea.eu/en/hair-cells/inner-hair-cells-ihcs). Cell count read on the page; membrane length from Britannica and Springer snippets | measured |

## Taste bud

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 2000 times life size | `U: 2e-3` |  | choice |
| the bud: across and tall | `BUD: [56, 76]` | 50-60 um by 70-80 um, 50-100 cells | reference |
| taste pore | `PORE: 5` | about 5 um | reference |
| a taste cell, across at its widest | `CELL: 9` | about 10 um | reference |
| a basal cell | `BASAL: 8` |  | reference |
| thickness of the epithelium the bud is set in | `EPI: 90` |  | reference |

## Smell: nose lining and olfactory bulb

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 600 times life size | `U: 6e-4` |  | choice |
| thickness of the olfactory epithelium | `EPI: 70` | about 60-70 um | reference |
| receptor neuron: cell body, and the length of its cilia | `NEURON: 7, CILIA: 40` | 5-8 um; cilia 30-200 um, lying in the mucus | reference |
| layers above: connective tissue, and the bone (cribriform plate) | `LAMINA: 110, BONE: 150` | the plate is thin, 0.1-1 mm | reference |
| glomerulus, across | `GLOM: 110` | 50-200 um | reference |
| mitral cell body | `MITRAL: 26` | 20-30 um | reference |
| how many times too thick the axons and cilia are drawn | `FIBRE_DRAWN: 3` |  | choice |

## Skeletal muscle fibre

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 3000 times life size | `U: 3e-3` |  | choice |
| fibre diameter | `FIBRE: 24` | skeletal muscle fibres up to 100 um in diameter and up to 30 cm long (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle) | measured |
| myofibril diameter | `FIBRIL: 1.2` | myofibrils approximately 1.2 um in diameter (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle) | measured |
| sarcomere at rest, and its A band (the length of the thick filaments) | `SL: 2.5, A: 1.65` | thick filaments 1.65 um (PMC5034364); sarcomere 2.0-2.5 um is the usual range | measured |
| T tubule, across; in skeletal muscle they lie where A and I bands meet, two to a sarcomere | `TT: 0.09` | mean 86 nm (rat), 91 nm (toad), 96 nm (zebrafish) (Hall et al. 2020 Nat Commun; https://pmc.ncbi.nlm.nih.gov/articles/PMC7381618/). Animals: no human figure found | measured |
| tubes of the sarcoplasmic reticulum | `SR: 0.06` | about 0.05 um | reference |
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
| tubule of the sarcoplasmic reticulum | `SR: 0.05` | 0.02-0.06 um | reference |
| Z line thickness | `Z: 0.12` | slow and cardiac muscle Z-discs ~100-140 nm wide (fast muscle ~30-50 nm) (Luther 2009, J Muscle Res Cell Motil (PMC2799012); https://pmc.ncbi.nlm.nih.gov/articles/PMC2799012/) | measured |
| nucleus, length and width | `NUCLEUS: [14, 5]` | nuclei of human cardiac myocytes: average length 15-16 um, width approximately 4-5 um (Zach et al. 2016, PLoS One (PMC4978441); https://pmc.ncbi.nlm.nih.gov/articles/PMC4978441/) | measured |
| capillary, outer diameter | `CAP: 6` | blood capillary diameter 6.2 +/- 1.9 (newborn), 6.2 +/- 1.6 (children), 6.5 +/- 1.5 um (adults), human atrial myocardium (Popescu et al. 2015, J Cell Mol Med (PMC4288347), Table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC4288347/). The usual-value remark about one capillary per myocyte was not checked | measured |
| gap junction plaque and desmosome, across | `GAP: 0.6, DESMO: 0.36` | gap junction length by TEM 0.51 +/- 0.034 um (IQR 0.26-0.63) in interplicate region, 0.21 +/- 0.022 um in plicate region; desmosomes typically 0.2-0.5 um in diameter (Moise et al. 2021, J Gen Physiol (PMC8287520), Table 1; Yeruva and Waschke 2023, J Anat (PMC9773171); https://pmc.ncbi.nlm.nih.gov/articles/PMC8287520/) | measured |

## Smooth muscle

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 3000 times life size | `U: 3e-3` |  | choice |
| a cell: length, and width at the middle | `CELL: [130, 7]` | 20-200 um (500 in the pregnant uterus) by 3-10 um | reference |
| nucleus: length and width | `NUCLEUS: [15, 3]` | about 15 by 3 um, single and central | reference |
| dense body | `DENSE: 0.7` | about 0.3-1 um long | reference |
| gap junction plaque | `GAP: 0.8` | under 1 um | reference |
| a swelling (varicosity) of the nerve fibre | `VARICOSITY: 1.6` | 1-2 um | reference |
| how many times too thick the filaments are drawn | `FILAMENT_DRAWN: 6` |  | choice |

## Airway wall: cilia and mucus

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 900 times life size | `U: 9e-4` |  | choice |
| height of the lining, and width of one of its cells | `EPI: 50, CELL: 8.4` | human trachea surface epithelium height 50-100 um (human distal airways 15 um) (Meyerholz and Reznikov 2022, Vet Pathol (PMC11441722), Table 1; https://pmc.ncbi.nlm.nih.gov/articles/PMC11441722/). CELL 8.4 (cell width) not covered by any source found: unchecked | measured |
| cilia: length and width | `CILIA: [6, 0.25]` | ~200 to 300 cilia per cell, each 0.2 to 0.3 um in diameter, 6 to 7 um long in the upper airways (about 4 um in smaller airways) (Tilley et al. 2015, Annu Rev Physiol (PMC4465242); https://pmc.ncbi.nlm.nih.gov/articles/PMC4465242) | measured |
| how many times too thick the cilia are drawn | `CILIA_DRAWN: 2` |  | choice |
| one goblet cell among this many cells | `GOBLET_IN: 6` | goblet cells 9% of surface epithelium in human trachea (0-2% in distal airways); adult airways up to 25% goblet cells, 50-70% ciliated (Meyerholz and Reznikov 2022, Vet Pathol (PMC11441722), Table 1; Schamberger et al. 2015, Sci Rep (PMC4313097); https://pmc.ncbi.nlm.nih.gov/articles/PMC11441722/) | measured |
| layers under the lining: loose tissue, smooth muscle, cartilage plate | `LAMINA: 60, MUSCLE: 60, CART: 260` |  | reference |
| capillary, and an acinus of the gland | `CAP: 8, ACINUS: 40` | capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Alveoli

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 300 times life size | `U: 3e-4` |  | choice |
| an alveolus, across | `ALVEOLUS: 200` | an alveolus is approximately 200 um in diameter; alveolar sacs 250 um (OpenStax Anatomy and Physiology 2e, section 22.1; Hsia, Hyde and Weibel 2016, Compr Physiol (PMC5026132); https://openstax.org/books/anatomy-and-physiology-2e/pages/22-1-organs-and-structures-of-the-respiratory-system) | measured |
| respiratory bronchiole, across | `BRONCHIOLE: 400` | inner diameter of human acinar airways decreases from ~500 um (transitional bronchiole) to 270 um (generation 10) (Hsia, Hyde and Weibel 2016, Compr Physiol (PMC5026132); https://pmc.ncbi.nlm.nih.gov/articles/PMC5026132/) | measured |
| capillary | `CAP: 8` | capillary lumen 5-10 um; human erythrocytes are of a similar size as the diameter of alveolar capillaries (OpenStax Anatomy and Physiology 2e, section 20.1; Hsia, Hyde and Weibel 2016 (PMC5026132); https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |
| type II cell, and a macrophage | `TYPE2: 10, MACROPHAGE: 20` | alveolar macrophage diameter 21.2 +/- 0.3 um (human); type 2 alveolar cell edge length 9.34 um, macrophage radius 10.6 um (human parameter table) (BioNumbers BNID 103565 (Krombach et al. 1997, Environ Health Perspect); Blickensdorf et al. 2019, Front Immunol (PMC6370618), Table 1; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=103565) | measured |
| arteriole and venule beside the bronchiole | `VESSEL: 90` | about 100 um | reference |
| the barrier between air and blood (not drawn: thinner than a line at this scale) | `BARRIER: 0.5` | air-blood tissue barrier harmonic mean thickness 0.62 +/- 0.04 um (arithmetic mean 2.2 um); respiratory membrane approximately 0.5 um thick (Hsia, Hyde and Weibel 2016, Compr Physiol (PMC5026132), Table 1; OpenStax Anatomy and Physiology 2e, section 22.1; https://pmc.ncbi.nlm.nih.gov/articles/PMC5026132/) | measured |

## Blood

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 5000 times life size | `U: 5e-3` |  | choice |
| red blood cell: across, and thick at the rim (thinner in the middle) | `RBC: [7.8, 2.5]` | 7.5 to 8.7 um in diameter and 1.7 to 2.2 um in thickness (Diez-Silva et al. 2010, MRS Bull (PMC2998922); https://pmc.ncbi.nlm.nih.gov/articles/PMC2998922/) | measured |
| white cells, across | `NEUTROPHIL: 12, EOSINOPHIL: 13, BASOPHIL: 11, LYMPHOCYTE: 8, MONOCYTE: 17` | neutrophils 12-15 um, eosinophils 12-15 um, basophils 10-12 um, small lymphocytes 6-9 um, monocytes 12-20 um (Histology Guide (Sorenson and Brelje, Univ. of Minnesota), blood smear MH 033hr; https://histologyguide.com/slideview/MH-033hr-blood-smear/07-slide-1.html) | measured |
| platelet | `PLATELET: 2.5` | platelets 2-4 um in diameter (OpenStax Anatomy and Physiology 2e, section 18.4; same range in Histology Guide blood smear page; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-4-leukocytes-and-platelets) | measured |
| the venule they are in | `VESSEL: 44` | a venule is generally 8-100 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Artery, capillaries and vein

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 200 times life size | `U: 2e-4` |  | choice |
| a small muscular artery: lumen, and its wall | `ARTERY: [500, 130]` | muscular arteries typically range from 0.1 mm to 10 mm in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |
| the vein that runs with it: wider, with a thin wall | `VEIN: [700, 55]` |  | reference |
| arteriole, capillary, venule | `ARTERIOLE: 30, CAP: 8, VENULE: 40` | arteriole lumen averaging 30 um or less; capillary lumen 5-10 um; venule 8-100 um (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Lymph node

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 40 times life size | `U: 0.04` |  | choice |
| the node: long and short axis | `NODE: [10, 6.4]` | short axis greater than 10 mm usually considered abnormal; long axis 2-25 mm, average 15 mm (Spijkers et al. 2020, Pediatr Radiol (doi 10.1007/s00247-019-04595-y); Wikipedia: Lymph node (last resort, for long axis); https://link.springer.com/article/10.1007/s00247-019-04595-y). Both figures seen only in search-result snippets (pages not opened in full) | measured |
| a follicle, and the germinal centre in it | `FOLLICLE: 0.8, GERMINAL: 0.46` | primary lymphoid follicles average 1 mm in diameter; measured section areas: follicle median 0.045 mm2 (range up to 6.4 mm2), germinal centre median 0.020 mm2 (range up to 2.7 mm2) (Basicmedicalkey: The Normal Lymph Node (textbook chapter excerpt); Seidl et al. 2018, Sci Rep (PMC5871837); https://basicmedicalkey.com/the-normal-lymph-node/). Weak sourcing - textbook excerpt site plus derived diameters | measured |
| thickness of the slice drawn | `SLICE: 0.5` |  | choice |

## Spleen: white and red pulp

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 250 times life size | `U: 2.5e-4` |  | choice |
| follicle and its germinal centre, across | `FOLLICLE: 460, GERMINAL: 240` | 0.25-1 mm | reference |
| the sheath of T cells round the central arteriole, across; the arteriole | `SHEATH: 280, ARTERIOLE: 50` | 100-300 um; 30-60 um | reference |
| marginal zone, thickness | `MARGINAL: 80` | about 100 um | reference |
| venous sinusoid, across | `SINUS: 40` | 20-40 um (to 100) | reference |
| macrophage | `MACROPHAGE: 20` | 15-25 um | reference |
| capsule | `CAPSULE: 110` | about 0.1 mm in man, with few muscle cells | reference |

## Thymus

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 280 times life size | `U: 2.8e-4` |  | choice |
| the lobule: across and tall | `LOBULE: [1700, 1400]` | 0.5-2 mm | reference |
| depth of the cortex | `CORTEX: 330` |  | reference |
| thymic (Hassall's) corpuscle | `HASSALL: 90` | 20-100 um, to 200 | reference |
| thymocyte; epithelial reticular cell; macrophage | `THYMOCYTE: 8, EPITHELIAL: 18, MACROPHAGE: 18` | 6-9 um; 15-20 um; 15-20 um | reference |
| how many times too large the cells are drawn | `CELL_DRAWN: 2` |  | choice |
| thickness of the slice drawn | `SLICE: 200` |  | choice |

## Tooth in its socket

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 20 times life size | `U: 0.02` |  | choice |
| a lower premolar: crown height, root length, crown width | `CROWN: 8, ROOT: 14, WIDTH: 7.2` | about 8, 14 and 7 mm | reference |
| enamel at the cusp | `ENAMEL: 2` | up to 2-2.5 mm, thinning to nothing at the neck | reference |
| cementum near the tip of the root; periodontal ligament | `CEMENTUM: 0.15, PDL: 0.25` | 0.05-0.2 mm; 0.15-0.4 mm | reference |
| bone crest below the neck of the tooth | `CREST: 1.6` | 1.5-2 mm | reference |

## Stomach lining: pits and glands

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 500 times life size | `U: 5e-4` |  | choice |
| thickness of the mucosa, and the depth of a pit | `MUCOSA: 950, PIT: 200` | corpus (non-atrophic): total mucosal thickness 0.95 mm (IQR 0.80-1.12), foveolar length 0.29 mm (0.21-0.39); gastric pits extend about 0.2 mm into the mucosa (Lin et al. 2022, Medicine (Baltimore) (PMC10082242), Table 1; BioNumbers BNID 111122 (Helander and Fandriks 2014, Scand J Gastroenterol); https://pmc.ncbi.nlm.nih.gov/articles/PMC10082242/) | measured |
| one gland every | `EVERY: 90` | approximately 90 to 100 gastric pits per mm2 with 3-7 glands opening into each; alternatively ~60 pits per mm2, each ~70 um wide (Encyclopaedia Britannica: Gastric mucosa (search snippet only, page returned 403); BioNumbers BNID 111122 (Helander and Fandriks 2014); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=111122) | measured |
| cells, across: parietal, chief, mucous, enteroendocrine | `PARIETAL: 22, CHIEF: 13, MUCOUS: 12, ENDO: 9` | 20-25, 12-15, 10-12, 8-10 um | reference |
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
| a crypt: depth, and one every | `CRYPT: [460, 95]` | 400-600 um deep, about 100 um apart; no villi | reference |
| cells, across: absorptive cell, goblet cell, stem cell | `CELL: 10, GOBLET: 13, STEM: 9` | about 10, 12 and 9 um | reference |
| capillary; muscle layer under the crypts | `CAP: 8, MUSCLE: 40` | 5-10 um; about 40 um | reference |
| the inner layer of mucus, which bacteria do not enter | `MUCUS: 60` | about 50-100 um | reference |
| a bacterium: length | `BACTERIUM: 2` | 1-3 um | reference |
| how many times too large the bacteria are drawn | `BACTERIA_DRAWN: 2` |  | choice |
| lymphoid nodule | `NODULE: 150` |  | reference |

## Liver lobule

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 250 times life size | `U: 2.5e-4` |  | choice |
| the lobule: across (flat to flat) | `LOBULE: 1000` | liver lobule approximately 1.1 mm in diameter and 1.7 mm in length; elsewhere 1 to 1.3 mm (Deng et al. 2019, Micromachines (PMC6843249); Otumala et al. 2023, Lab Chip (PMC13062817); https://pmc.ncbi.nlm.nih.gov/articles/PMC6843249/) | measured |
| hepatocyte | `CELL: 25` | hepatocytes 20-30 um; also reported 30 um and 30-40 um (Deng et al. 2019, Micromachines (PMC6843249); Hall et al. 2017, Sci Rep (PMC5247698); https://pmc.ncbi.nlm.nih.gov/articles/PMC6843249/) | measured |
| central vein; sinusoid | `CENTRAL: 80, SINUSOID: 10` | hepatic sinusoids diameter ~5-10 um, length ~250-300 um (Usta et al. 2015, Technology (PMC4494128); https://pmc.ncbi.nlm.nih.gov/articles/PMC4494128/) | measured |
| at each corner: portal venule, hepatic arteriole, bile ductule | `PORTAL: [35, 12, 12]` | in the smallest portal tracts of biopsies the portal vein averages 35 um and the artery and bile duct about 12 um each (Otumala et al. 2023, Lab Chip, citing biopsy studies; https://pmc.ncbi.nlm.nih.gov/articles/PMC13062817/) | measured |
| bile canaliculus | `CANALICULUS: 1` | bile canaliculi with a diameter of about 1 um (average approximately 1-2 um); canaliculi about 1.4 um wide (Godoy et al. 2013, Arch Toxicol (PMC3753504); Donoghue et al. 2021, Micromachines (PMC7911320); https://pmc.ncbi.nlm.nih.gov/articles/PMC3753504/) | measured |

## Pancreatic islet

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 800 times life size | `U: 8e-4` |  | choice |
| islet, across | `ISLET: 120` | mean islet diameter 113.83 +/- 7.05 um (perimeter method) or 104.02 +/- 5.67 um (area method), whole healthy human pancreas; islets binned 50-300 um (Ionescu-Tirgoviste et al. 2015, Sci Rep (PMC4586491); Bosco et al. 2010, Diabetes (PMC2857900); https://pmc.ncbi.nlm.nih.gov/articles/PMC4586491/) | measured |
| an islet cell | `CELL: 10` | average islet cell volume 805 +/- 9 um3 (range 632-895); beta cell in native pancreas about 1000 um3 (Pisania et al. 2010, Lab Invest (PMC2966538); https://pmc.ncbi.nlm.nih.gov/articles/PMC2966538/) | measured |
| shares of the islet's cells | `SHARE: [0.6, 0.3, 0.1]` | human islets: ~60% beta cells, ~30% alpha cells, remainder delta cells (<10%), PP cells (<5%) and epsilon cells (Ionescu-Tirgoviste et al. 2015, Sci Rep (PMC4586491), summarising detailed human studies; https://pmc.ncbi.nlm.nih.gov/articles/PMC4586491/) | measured |
| acinus, across, and its cells | `ACINUS: 40` | about 40 um; cells about 15 um | reference |
| capillary | `CAP: 8` | capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

## Pituitary and hypothalamus

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 26 times life size | `U: 0.026` |  | choice |
| the gland: front to back, and tall | `GLAND: [11.8, 6.5]` | about 12 mm side to side, 8-10 mm front to back, 5-8 mm tall | reference |
| the stalk: length and width | `STALK: [5.5, 2]` | about 6 mm by 2-3 mm | reference |
| thickness of the slice drawn | `SLICE: 1` |  | choice |
| how wide the neurons' cell bodies and axons are drawn: far larger than life | `NEURON_DRAWN: [0.5, 0.07]` |  | choice |

## Pineal gland

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1500 times life size | `U: 1.5e-3` |  | choice |
| pinealocyte, and a glial cell | `CELL: 11, GLIA: 7` | about 10-12 um; smaller, darker | reference |
| capillary | `CAP: 8` | 5-10 um | reference |
| a grain of "brain sand" | `SAND: 70` | from a few um to more than 1 mm, larger with age | reference |
| how many times too thick the cell processes and nerve fibres are drawn | `FIBRE_DRAWN: 2` |  | choice |

## Adrenal gland: cortex and medulla

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 260 times life size | `U: 2.6e-4` |  | choice |
| thickness of each layer | `CAPSULE: 100, GLOM: 150, FASC: 800, RETIC: 200, MEDULLA: 600` | cortex 1 mm (0.7-1.3 mm); zones about 15% glomerulosa, 75% fasciculata, 10% reticularis (monkey) (WebPathology adrenal histology (cortex, human, search snippet); UNSW Embryology: Adrenal histology 002 (zones, monkey); https://embryology.med.unsw.edu.au/embryology/index.php/File:Adrenal_histology_002.jpg). Cortex thickness figure is human but seen only in a search snippet of https://webpathology.com/images/endocrine/adrenal/adrenal-histology/41608 (page returned 403); another snippet (Springer atlas) gave about 2 mm. Zone percentages on the page I opened are for monkey; a human autopsy study (Bangladesh, IMSEAR, snippet only, host unreachable) gave 14% / 78% / 7.5%, while another snippet put the reticularis at 27-37% of cortical width in men. CAPSULE 100 and MEDULLA 600 were not covered by any source | measured |
| a cord of the fasciculata (one or two cells), and a sinusoid between cords | `CORD: 34, SINUS: 10` |  | reference |
| a vein of the medulla, on its way to the central vein | `VEIN: 90` | no measurement found; the central vein itself is 1.7 mm across where it leaves the gland (Matsuura et al., CT; https://www.ctisus.com/learning/journalclub/233137), too wide for this view | reference |

## Thyroid follicles

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 700 times life size | `U: 7e-4` |  | choice |
| follicles, across: smallest and largest drawn | `FOLLICLE: [140, 250]` | 0.05 to 0.5 mm in diameter (Anatomy Atlases, Atlas of Microscopic Anatomy, Plate 15.285 Thyroid Gland (human, H and E); https://www.anatomyatlases.org/MicroscopicAnatomy/Section15/Plate15285.shtml). Pathology Outlines gives the same 50-500 microns (snippet); a Charles University text gives a narrower 50-200 um | measured |
| a follicular cell, and a parafollicular (C) cell | `CELL: 13, C_CELL: 18` | 10-15 um; C cells are larger and paler | reference |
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

## Bladder wall, empty and full

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 900 times life size | `U: 9e-4` |  | choice |
| thickness of the lining when the bladder is empty, and when it is full | `LINING: [100, 32]` | 5-7 layers of cells, about 100 um; 2-3 layers, about 30 um | reference |
| an umbrella cell: across and tall, relaxed | `UMBRELLA: [42, 22]` | 25-70 um across; one covers several cells beneath | reference |
| intermediate and basal cells | `MIDDLE: 15, BASAL: 10` | 10-20 um; about 10 um | reference |
| connective tissue under the lining; a bundle of the muscle coat | `LAMINA: 70, BUNDLE: 44` |  | reference |
| capillary | `CAP: 8` | 5-10 um | reference |

## Testis: where sperm are made

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1600 times life size | `U: 1.6e-3` |  | choice |
| the tubule, across | `TUBULE: 200` | mean diameter of a seminiferous tubule about 180 um (Holstein, Schulze and Davidoff 2003, Reprod Biol Endocrinol 1:107 (PMC293421); https://pmc.ncbi.nlm.nih.gov/articles/PMC293421/) | measured |
| cells, across: spermatogonium, primary spermatocyte, round spermatid, Leydig cell | `GONIUM: 12, CYTE: 16, TID: 10, LEYDIG: 16` | about 12, 16 and 15-20 um, for which no measurement was found; round spermatids are about 10 um (UNSW Embryology; https://embryology.med.unsw.edu.au/embryology/index.php/BGDA_Practical_-_Male_Reproductive_Tract_Histology) | reference |
| sperm: head and tail | `SPERM: [5, 50]` | head 4-5 um; spermatozoon 60 um long; tail = middle piece about 5 + principal piece about 45 + end piece 5 um (Holstein et al. 2003 (PMC293421); UNSW Embryology BGDA Practical, Male Reproductive Tract Histology; https://embryology.med.unsw.edu.au/embryology/index.php/BGDA_Practical_-_Male_Reproductive_Tract_Histology) | measured |
| capillary | `CAP: 9` | capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) | measured |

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
| theca interna and externa, each | `THECA: 22` |  | reference |
| primordial follicle: oocyte, and whole | `PRIMORDIAL: [28, 40]` | primordial follicle about 40-44 um, oocyte about 29-35 um (NICHD Ovarian Nomenclature Workshop 2021 table; https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021) | measured |
| primary follicle: oocyte, and whole | `PRIMARY: [38, 86]` | oocyte about 29-40 um, follicle about 41-100 um (NICHD Ovarian Nomenclature Workshop 2021; https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021) | measured |

## Uterus lining through the cycle

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 45 times life size | `U: 0.045` |  | choice |
| the functional layer: late in the first half of the cycle, and late in the second | `FUNCTIONAL: [3, 5.5]` | the whole lining is 4-8 mm in the proliferative phase and 7-14 mm in the secretory phase, counting both walls on ultrasound | reference |
| the basal layer, which is not shed | `BASAL: 1` | about 1 mm | reference |
| a gland, across: straight and narrow, then wide and coiled | `GLAND: [0.06, 0.16]` | about 0.05 mm, then 0.1-0.2 mm | reference |
| a spiral artery | `ARTERY: 0.07` | about 0.05-0.1 mm | reference |
| depth of muscle drawn; the muscle coat is 12-15 mm thick in all | `MUSCLE: 2.2` |  | choice |

## The first week: egg to blastocyst

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 900 times life size | `U: 9e-4` |  | choice |
| the fertilized egg, across; its zona pellucida | `ZYGOTE: 112, ZONA: 16` | 110-120 um; 15-20 um thick | reference |
| a pronucleus; a polar body | `PRONUCLEUS: 22, POLAR: 12` | about 20-25 um; 10-15 um | reference |
| the blastocyst, across, once expanded; its zona, stretched thin | `BLASTOCYST: 190, THIN: 5` | 150-250 um; a few um | reference |
| cells in the blastocyst drawn: trophoblast and inner cell mass | `CELLS: [80, 20]` | about 60-120 cells at day 5, a quarter of them in the inner mass | reference |

## Germ layers and the neural tube

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 500 times life size | `U: 5e-4` |  | choice |
| width of the embryonic disc drawn | `WIDTH: 760` | about 0.5-1 mm across in the third week | reference |
| the neural tube, across | `TUBE: 130` | about 100-150 um when it closes | reference |
| the notochord | `NOTOCHORD: 46` | about 40-60 um | reference |
| a somite | `SOMITE: 130` | about 100-200 um | reference |
| thickness of each layer of cells as drawn | `LAYER: 26` | one cell to a few cells thick, 15-40 um | reference |
| thickness of each slice drawn | `SLICE: 70` |  | choice |

## Placenta: the villi

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 900 times life size | `U: 9e-4` |  | choice |
| terminal villus and the stem it branches from, across | `VILLUS: 64, STEM: 110` | 30-80 um; stems 100 um to over 1 mm | reference |
| syncytiotrophoblast, thickness | `SYN: 5` | 2-10 um, thinnest over the capillaries | reference |
| cytotrophoblast cell | `CYTO: 12` | about 12 um, few at term | reference |
| fetal capillary | `CAP: 13` | 10-15 um, wider at term | reference |
| red blood cell | `RBC: 7.8` | 7.5-8 um | reference |
| spiral artery where it opens | `SPIRAL: 120` | about 200 um, widened in pregnancy | reference |

## Skin

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 80 times life size | `U: 8e-5` |  | choice |
| epidermis of thin skin, and its layers from the surface down: corneum, granulosum, spinosum, basale | `STRATA: [20, 10, 55, 15]` | stratum corneum 18.3 um (forearm), 11.0 um (shoulder), 14.9 um (buttock); cellular epidermis 56.6, 70.3 and 81.5 um; basal layer 15 um in an epidermis of 72 um (Sandby-Moller et al. 2003, Acta Derm Venereol, PubMed 14690333 (search snippet); Burgher et al. 2011, human skin explants (PMC3116716); https://pmc.ncbi.nlm.nih.gov/articles/PMC3116716/). Burgher table read in full text; Sandby-Moller figures seen in a search snippet of https://pubmed.ncbi.nlm.nih.gov/14690333/ | measured |
| dermis; the fat under it (as much of it as is drawn) | `DERMIS: 1500, FAT: 1300` | dermis 1.68-2.09 mm in adults (thigh, abdomen); subcutis 9.3-22.0 mm (Derraik et al. 2014, PLoS One (PMC3897752), ultrasound in adults with diabetes; https://pmc.ncbi.nlm.nih.gov/articles/PMC3897752). A SEER training page (snippet) gives dermis 1.5-4 mm | measured |
| hair shaft and follicle | `HAIR: 70, FOLLICLE: 200` | scalp hair diameter 72.02 um (men) and 71.15 um (women) (Kalmoni et al. 2019, Int J Trichology (PMC6385518), Ghanaian subjects; https://pmc.ncbi.nlm.nih.gov/articles/PMC6385518). Only HAIR was properly checked; BioNumbers 114258 gives 60-80 um (snippet). FOLLICLE 200 is not confirmed: the one figure found is 294 +/- 33 um for normal scalp follicles in a small multiphoton study (4 subjects; PMC6428213 table 1, search snippet only), which would make 200 about 30% low. Bulb depth of 3-4 mm was not found | measured |
| eccrine sweat gland: its coil, the secretory tubule the coil is wound from, and the length of that tubule | `SWEAT: [550, 40, 3500]` | tubule about 40 um across and 3.5 mm long (Taylor and Machado-Moreira 2013, Extrem Physiol Med; https://pmc.ncbi.nlm.nih.gov/articles/PMC3710196/); the coil 500-700 um across is from Wikipedia only (an uncited table) | measured |
| the duct from the coil to the pore | `SWEAT_DUCT: 25` | narrower than the secretory tubule; no measurement found | reference |
| Meissner corpuscle; Pacinian corpuscle | `MEISSNER: [100, 50], PACINIAN: [1000, 600]` | Meissner 80-150 um long and 20-40 um in diameter; finger corpuscles 108 +/- 24 by 64 +/- 9 um, toes 87 by 34 um; Pacinian about 1 mm, reaching up to 3-4 mm in adult hands (StatPearls: Meissner corpuscle (NBK518980, search snippet); Transl Res Anat 2023 finger and toe study (snippet); BioNumbers 112606 citing Zimmerman et al. 2014, Science; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=112606). Only the BioNumbers page was opened; NCBI Bookshelf, DOAJ and Radiopaedia were blocked, so the Meissner figures and the 1 mm Pacinian length (Radiopaedia) come from search snippets. Pacinian length 1000 is supported; its width of 600 was not found for humans (macaque hand: 88-1240 um wide, PMC1259863 snippet) | measured |
| a fat cell | `ADIPOCYTE: 100` | adipocyte diameter from 20 um to several hundred um; mean 75-80 um in lean people, about 120 um in severe obesity (Li, Spalding et al. 2022, The regulation of adipocyte growth in white adipose tissue, Front Cell Dev Biol (PMC9723158); https://pmc.ncbi.nlm.nih.gov/articles/PMC9723158) | measured |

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

## Red bone marrow

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1500 times life size | `U: 1.5e-3` |  | choice |
| megakaryocyte, across | `MEGA: 55` | 50-100 um, the largest cell of the marrow | reference |
| fat cell | `FAT: 60` | 50-100 um | reference |
| late red cell precursor (normoblast), and the macrophage it clusters round | `ERYTHRO: 9, MACROPHAGE: 20` | 8-12 um; 20 um | reference |
| a granulocyte precursor (myelocyte) | `MYELO: 14` | 12-18 um | reference |
| blood stem cell | `STEM: 8` | about 8-10 um, looking like a small lymphocyte | reference |
| sinusoid and arteriole, across | `SINUS: 38, ARTERIOLE: 14` | sinusoids 30-60 um; arteriole about 15 um | reference |
| platelet | `PLATELET: 2.5` | 2-3 um | reference |

## Synovial joint

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 8 times life size | `U: 0.008` |  | choice |
| width of the bone ends: a joint the size of a knee | `WIDTH: 50` | 70-90 mm at the knee; drawn smaller, as a generic joint | reference |
| articular cartilage | `CARTILAGE: 2.5` | 2-4 mm in the knee, 1-2 mm in smaller joints | reference |
| fibrous capsule; ligament; tendon | `CAPSULE: 2, LIGAMENT: 2.4, TENDON: 3.6` | 1-3 mm; 2-3 mm; 3-5 mm | reference |
| how thick the synovial membrane is drawn: about ten times thicker than life (it is under 0.1 mm) | `MEMBRANE_DRAWN: 0.8` |  | choice |
| thickness of the slice drawn | `SLICE: 6` |  | choice |
