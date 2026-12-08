# Measurements under the microscope

Written by `web/scripts/sizes.mjs` from the comments on the constants at the top of each scene in `web/src/micro/`. Do not edit by hand.

The scenes are built from published numbers, not from models or images. Every size is a named constant. Its status is one of:

- **measured**: checked against the source named (15 sizes)
- **reference**: the usual value of textbooks, not checked against a source (131 sizes)
- **choice**: not a fact about the body: the scale, how much is drawn, or by how much a part is drawn too large, which the app also says (32)

Units are micrometres unless the scene says otherwise (the synapse, sarcomere and cell membrane are in nanometres; the lymph node and spinal cord in millimetres).

## Cell

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 6000 times life size | `U: 6e-3` |  | choice |
| the cell, across | `CELL: 20` | 10-30 um for most animal cells | reference |
| nucleus, nucleolus, a nuclear pore | `NUCLEUS: 6, NUCLEOLUS: 1.5, PORE: 0.12` | about 6 um, 1.5 um, 0.12 um | reference |
| mitochondrion: width and length | `MITO: [0.6, 2.0]` | 0.5-1 by 1-4 um | reference |
| lysosome and peroxisome | `LYSOSOME: 0.5, PEROXISOME: 0.3` | 0.2-0.8 um and 0.2-0.5 um | reference |
| Golgi: a stack of about five cisternae about 1 um across | `GOLGI: 1.2` |  | reference |
| ribosome | `RIBOSOME: 0.03` | 25-30 nm | reference |
| centriole: width and length | `CENTRIOLE: [0.2, 0.5]` | 0.2 by 0.5 um | reference |
| microtubule and actin filament, across | `MT: 0.025, ACTIN: 0.007` | 25 nm and 7 nm | reference |

## Cell membrane

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 12 million times life size | `U: 0.012` |  | choice |
| thickness of the bilayer, head to head | `THICK: 4.6` | about 5 nm, of which the oily core is 3 | reference |
| area of membrane taken by one lipid | `AREA: 0.65` | 0.6-0.7 square nm | reference |
| share of the lipid molecules that are cholesterol | `CHOLESTEROL: 0.25` | 20-50% in a plasma membrane | reference |
| concentrations in mmol per litre: outside and inside | `NA: [145, 12], K: [4, 140]` | Na 145 and 12, K 4 and 140 | reference |
| ionic radii | `ION: [0.1, 0.14]` | Na+ 0.10 nm, K+ 0.14 nm | reference |
| how many times too large the ions are drawn | `ION_DRAWN: 2.5` |  | choice |
| an actin filament, across | `ACTIN: 7` | 7 nm | reference |
| depth of fluid drawn on each side | `FLUID: 6` |  | choice |

## Neuron

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 400 times life size | `U: 4e-4` |  | choice |
| cell body, across | `SOMA: 55` | 50-80 um for a motor neuron of the spinal cord | reference |
| nucleus | `NUCLEUS: 15` | about 15 um, pale, with one dark nucleolus | reference |
| axon, and the outside of its myelin | `AXON: 6, FIBRE: 10` | axon 6 um, myelin taking the fibre to 10 um (the axon about 0.6 of the whole) | reference |
| internode: the stretch of myelin made by one Schwann cell | `INTERNODE: 1000` | about 100 times the outer diameter of the fibre (Nat Commun 2015, 10.1038/ncomms9073) | measured |
| node of Ranvier, the bare gap | `NODE: 1.2` | 1-1.5 um (eLife 2017;6:e23329, in rat) | measured |
| a dendrite where it leaves the cell body, and how far the dendrites reach | `DENDRITE: 5, REACH: 380` | about 5 um; a few hundred um | reference |
| axon terminal (bouton) | `BOUTON: 2` | 1-2 um | reference |

## Synapse

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 100,000 times life size | `U: 1e-4` |  | choice |
| the cleft | `CLEFT: 22` | 22.0 +- 0.5 nm by cryo-electron tomography of mouse cortical synapses (PMC4782104); 20 nm is the usual figure | measured |
| synaptic vesicle | `VESICLE: 40` | 25-60 nm in mammalian central synapses, most near 40 (same review) | measured |
| postsynaptic density: thickness, and across | `PSD: [35, 230]` | 20-50 nm thick; about 0.04 um2 in area, so about 230 nm across (hippocampal reconstructions) | measured |
| the terminal (bouton) and the dendritic spine it meets | `BOUTON: 1000, SPINE: 600` | about 1 um and 0.6 um | reference |
| channels, receptors and transporters, across | `PROTEIN: 10` | about 10 nm | reference |
| mitochondrion: width and length | `MITO: [250, 500]` | 250 by 500 nm in a terminal | reference |

## Spinal cord and a reflex

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per millimetre: 15 times life size | `U: 0.015` |  | choice |
| the cord, side to side and front to back | `CORD: [13, 9]` | about 13 by 9 mm at the cervical enlargement, 10 by 8 in the chest | reference |
| dorsal root ganglion: long and across | `DRG: [4.5, 3]` | about 5 by 3 mm | reference |
| roots, and the spinal nerve they form | `ROOT: 1.1, NERVE: 2` | 1-2 mm and 2-3 mm | reference |
| length of cord drawn | `LEN: 8` |  | choice |

## Retina

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 2000 times life size | `U: 2e-3` |  | choice |
| pigment epithelium: height and width of a cell | `RPE: [12, 14]` | 10-14 um | reference |
| rod outer segment: length and width | `ROD_OS: [25, 2]` | about 25 um by 2 um | reference |
| cone outer segment (shorter and tapered) and the width of its inner segment | `CONE: [13, 6]` |  | reference |
| inner segments; then the layers above: outer nuclear, outer plexiform, inner nuclear, inner plexiform,  ganglion cells, nerve fibres | `IS: 30, ONL: 45, OPL: 20, INL: 40, IPL: 40, GCL: 25, NFL: 15` | about 250 um in all near the macula, thinner at the edge | reference |
| a ganglion cell body | `GANGLION: 16` | 10-30 um | reference |
| rods to each cone, over the whole retina | `RODS_PER_CONE: 20` | about 120 million to 6 million | reference |

## Organ of Corti (hearing)

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 1000 times life size | `U: 1e-3` |  | choice |
| basilar membrane: width and thickness | `BM: [300, 5]` | about 100 um wide at the base of the cochlea to 500 um at the apex | reference |
| height of the organ, basilar membrane to the tops of the hair cells | `HEIGHT: 55` |  | reference |
| inner hair cell: length and width | `IHC: [34, 10]` | about 35 um by 10 um | reference |
| outer hair cell | `OHC: [30, 7]` | 25-45 um (longer towards the apex) by 7 um | reference |
| tallest stereocilia | `CILIA: 6` | 2-6 um | reference |
| hair cells along the cochlea: one every | `EVERY: 10` | about 10 um | reference |

## Skeletal muscle fibre

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per micrometre: 3000 times life size | `U: 3e-3` |  | choice |
| fibre diameter | `FIBRE: 24` | 10-100 um; a slender one is drawn so that every myofibril in it can be | reference |
| myofibril diameter | `FIBRIL: 1.2` | 1-2 um | reference |
| sarcomere at rest, and its A band (the length of the thick filaments) | `SL: 2.5, A: 1.65` | thick filaments 1.65 um (PMC5034364); sarcomere 2.0-2.5 um is the usual range | measured |
| T tubule and the tubes of the sarcoplasmic reticulum | `TT: 0.12, SR: 0.06` | about 0.1 um and 0.05 um; in skeletal muscle the T tubules lie where A and I bands meet, two to a sarcomere | reference |
| nucleus: length and width | `NUCLEUS: [10, 3]` | about 10 by 3 um, many to a fibre, under the membrane | reference |
| mitochondrion | `MITO: [1.0, 0.5]` | about 1 by 0.5 um, in pairs beside the Z lines | reference |
| capillary | `CAP: 6` | 5-8 um | reference |

## Sarcomere

| Size | In the model | Published | Status |
|---|---|---|---|
| metres of the scene per nanometre: 200,000 times life size | `U: 2e-4` |  | choice |
| sarcomere at rest | `SL: 2400` | 2.0-2.5 um | reference |
| thick filament: length, diameter | `THICK: [1650, 15]` | 1.65 um long, the same in every vertebrate muscle (PMC5034364); reference: 15 nm thick | measured |
| thin filament: length, diameter | `THIN: [1100, 8]` | variable, about 1.0-1.3 um in human muscle (same review); reference: 7-8 nm thick | measured |
| thick filaments stand in a hexagonal array | `LATTICE: 42` | the arrangement (NBK28204); reference: about 42 nm apart | measured |
| myosin heads: one crown of three pairs every 14.3 nm, none in the middle 160 nm | `CROWN: 14.3, BARE: 160` |  | reference |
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
