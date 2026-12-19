/**
 * The zoom ladder: from the body to an organ, to a part of it, and down through the microscopic scenes to cells,
 * organelles and molecules. One table says where each structure of the body goes first (ENTRY); one says, for each
 * scene, which finer scenes show a part of it (DEEPER). Both are data: `node scripts/check-zoom.mjs` checks that every
 * scene named exists, that every part pattern names a part of its scene, and that every scene can be reached.
 *
 * "Finer" means a smaller piece of the same thing, seen closer: a muscle → one fibre → one sarcomere → its filaments.
 * "Beside" means another view at about the same scale (a drawing beside the real data, or the next step of development):
 * offered, but not as going deeper. The true size at each level comes from the scene's own scale (zoomscales.ts).
 */
import { SCENE_SCALE } from './zoomscales.ts';

/** what a structure of the body is, as the manifest has it */
export interface Structure { name: string; system: string; tissue: string; parents: string[] }
/** one step down: to a scene; `part`, only from a part of the scene whose name matches; `why`, in a few words */
export interface Step { to: string; part?: RegExp; why: string }
interface Row {
  /** any of these opened organs (their labels in study.ts) */
  organ?: string[];
  /** or a structure that matches all of these */
  name?: RegExp; system?: string[]; tissue?: RegExp;
  to: Step[];
  beside?: Step[];
}

/** Where a structure of the body goes first, at the scale of tissue. The first row that matches is used; the first step is
 *  the one "Go deeper" takes, the others are offered beside it. */
export const ENTRY: Row[] = [
  // circulatory
  { name: /sinoatrial|sinuatrial/i, to: [{ to: 'sanode', why: 'one pacemaker cell, and the pacemaker potential' }], beside: [{ to: 'cardiac', why: 'a working heart muscle cell, opened' }] },
  { organ: ['Heart'], system: ['cardiovascular'], tissue: /^heart$/, to: [{ to: 'myocytes', why: 'heart muscle: a real block of its cells' }, { to: 'cardiac', why: 'one heart muscle cell, opened' }, { to: 'sanode', why: 'the pacemaker cell that sets the rate' }], beside: [{ to: 'fetal', why: 'the heart before birth: fetal circulation' }] },
  { system: ['cardiovascular'], tissue: /^(artery|vein)$/, to: [{ to: 'vessels', why: 'the wall of an artery, capillaries and a vein' }, { to: 'blood', why: 'what flows in it: the cells of blood' }] },
  // nervous
  { name: /cerebell|vermis|flocculus|tonsil of cerebellum/i, system: ['nervous'], to: [{ to: 'cerebellum', why: 'the cerebellar cortex and its Purkinje cells' }, { to: 'neurons', why: 'a real Purkinje cell, traced' }] },
  { organ: ['Brain'], system: ['nervous'], tissue: /^(brain|white_matter)$/, to: [{ to: 'cortex', why: 'a real column of cerebral cortex with its glia' }, { to: 'neurons', why: 'five real neurons, traced' }, { to: 'neuron', why: 'one neuron and its parts' }] },
  { organ: ['Spine'], name: /spinal cord|cauda equina|conus medullaris|horn|funiculus/i, system: ['nervous'], to: [{ to: 'cord', why: 'the spinal cord in section, and a reflex' }] },
  { name: /retina|macula|fovea|optic disc/i, to: [{ to: 'retina', why: 'the layers of the retina' }, { to: 'retinacells', why: 'real retinal neurons, traced' }] },
  { organ: ['Eye'], name: /eye|cornea|lens|sclera|iris|choroid|ciliary|vitreous|optic nerve/i, system: ['nervous', 'integumentary'], to: [{ to: 'retina', why: 'the retina, where light is caught' }] },
  { name: /cochlea|organ of corti|spiral (ganglion|lamina|organ)/i, to: [{ to: 'cochlea', why: 'a whole cochlea: its real hair cells and ganglion' }, { to: 'corti', why: 'the organ of Corti' }] },
  { name: /semicircular|ampull|^vestibule$|utric|saccul/i, system: ['nervous'], to: [{ to: 'vestibular', why: 'the sensors of balance: crista and macula' }], beside: [{ to: 'corti', why: 'the same hair cells, in the cochlea' }] },
  { organ: ['Ear'], name: /\bear\b|labyrinth|semicircular|vestibul|ossicle|malleus|incus|stapes|tympanic|auditory/i, to: [{ to: 'cochlea', why: 'the cochlea: hair cells along the spiral' }, { to: 'corti', why: 'the organ of Corti' }] },
  { name: /olfactory|nasal (cavity|mucosa)|nose/i, to: [{ to: 'airway', why: 'most of the nasal lining: respiratory epithelium, cilia and mucus' }, { to: 'olfactory', why: 'the smell lining in the roof of the nose, and the olfactory bulb' }] },
  { name: /tongue|lingual papill/i, system: ['digestive', 'muscular', 'nervous'], to: [{ to: 'tastebud', why: 'a taste bud' }, { to: 'muscle', why: 'one skeletal muscle fibre' }] },
  { system: ['nervous'], tissue: /^(nerve|organ)$/, to: [{ to: 'neuron', why: 'one neuron: its axon, myelin and terminals' }, { to: 'neurons', why: 'real neurons, traced' }] },
  // endocrine
  { name: /hypophysis|pituitary|hypothalamus|infundibulum/i, to: [{ to: 'pituitary', why: 'the pituitary and the hypothalamus' }] },
  { name: /pineal/i, to: [{ to: 'pineal', why: 'pinealocytes, which make melatonin' }] },
  { name: /suprarenal|adrenal/i, to: [{ to: 'adrenal', why: 'the cortex and medulla of the adrenal' }, { to: 'steroidogenesis', why: 'making steroids in the cortex, and CAH' }] },
  { name: /thyroid gland|parathyroid/i, to: [{ to: 'thyroid', why: 'thyroid follicles' }] },
  { name: /thymus/i, to: [{ to: 'thymus', why: 'the thymus, where T cells mature and are selected' }] },
  // lymphatic
  { name: /spleen/i, to: [{ to: 'spleen', why: 'white and red pulp' }, { to: 'spleenreal', why: 'the real vessels of the spleen' }] },
  { name: /tonsil|lymphoid ring|adenoid/i, system: ['lymphatic'], to: [{ to: 'tonsil', why: 'a tonsil: crypts, M cells and follicles; no lymph flows in' }], beside: [{ to: 'lymphnode', why: 'a lymph node, to compare: lymph flows in' }] },
  { system: ['lymphatic'], to: [{ to: 'lymphnode', why: 'a lymph node: follicles and cortex' }, { to: 'whitecells', why: 'real white cells' }] },
  // respiratory
  { organ: ['Lungs and airway'], system: ['respiratory'], tissue: /^lung$/, to: [{ to: 'lungblock', why: 'a real block of lung, 0.75 mm across' }, { to: 'alveolus', why: 'alveoli and their capillaries' }] },
  { name: /epiglottis/i, system: ['respiratory', 'skeletal', 'joints'], to: [{ to: 'cartilage', why: 'cartilage: the epiglottis is elastic cartilage (this scene draws hyaline cartilage and tendon, and names elastic cartilage)' }] },
  { name: /trachea|bronch|larynx|laryngeal/i, system: ['respiratory', 'skeletal', 'joints'], to: [{ to: 'airway', why: 'the airway wall: cilia and mucus' }] },
  // digestive
  { name: /tooth|teeth|incisor|canine|molar|premolar/i, to: [{ to: 'tooth', why: 'a tooth in its socket' }] },
  { name: /stomach|pylor|fundus|cardia/i, system: ['digestive'], to: [{ to: 'gastric', why: 'the stomach lining: pits and glands' }] },
  { name: /duodenum|jejunum|ileum|small intestine/i, to: [{ to: 'villus', why: 'the villi that absorb food' }, { to: 'enterocyte', why: 'the absorptive cell, carrier by carrier' }] },
  { name: /colon|caecum|cecum|rectum|append|large intestine|anal canal|sigmoid/i, to: [{ to: 'crypts', why: 'a real block of colon wall' }, { to: 'colon', why: 'the cells of the colon lining' }] },
  { organ: ['Liver'], name: /liver|hepat|gallbladder|bile duct/i, to: [{ to: 'liver', why: 'a liver lobule' }, { to: 'liverreal', why: 'real liver cells' }, { to: 'bilirubin', why: 'bilirubin, bile acids and jaundice' }] },
  { name: /pancrea/i, to: [{ to: 'isletreal', why: 'a real block of pancreas with its islets' }, { to: 'islet', why: 'an islet: beta, alpha and delta cells' }] },
  { name: /oesophag|esophag|pharynx/i, system: ['digestive'], to: [{ to: 'smooth', why: 'smooth muscle of the gut wall' }, { to: 'cell', why: 'a cell of its lining' }] },
  // urinary
  { organ: ['Kidney', 'Kidneys and bladder'], name: /kidney|renal|calyx|calyces|nephron/i, system: ['urinary', 'cardiovascular'], to: [{ to: 'cortexkidney', why: 'a real block of kidney cortex' }, { to: 'nephron', why: 'one nephron, start to end' }, { to: 'ductcell', why: 'the collecting duct cell: ADH, aquaporin-2, ENaC' }, { to: 'tubulecells', why: 'the tubule cells, segment by segment, and the diuretics' }] },
  { name: /bladder|ureter|urethra/i, to: [{ to: 'bladder', why: 'the bladder wall, empty and full' }] },
  // reproductive
  { name: /^testis|testes|seminiferous/i, to: [{ to: 'tubules', why: 'a real block of seminiferous tubules' }, { to: 'testis', why: 'where sperm are made' }] },
  { name: /epididym|ductus deferens|vas deferens|seminal|ejaculat|prostat/i, to: [{ to: 'sperm', why: 'a sperm cell' }] },
  { name: /ovary|ovaries/i, to: [{ to: 'follicle', why: 'a follicle and its egg' }] },
  { organ: ['Uterus and ovaries'], name: /uter|endometri|myometri|cervix|fallopian|tube/i, system: ['reproductive'], to: [{ to: 'endometrium', why: 'the lining of the uterus' }], beside: [{ to: 'embryo', why: 'the first week: egg to blastocyst' }, { to: 'placenta', why: 'the placenta' }] },
  { name: /breast|mammary/i, to: [{ to: 'fat', why: 'the fat it is mostly made of: burning fat' }, { to: 'cell', why: 'a cell' }] },
  // musculoskeletal and skin
  // fibrocartilage: the intervertebral discs, the interpubic disc, the menisci, the labra and the articular discs
  { name: /intervertebral disc|nucleus pulposus|interpubic disc|^(medial|lateral) meniscus$|labrum|articular disc/i, tissue: /^(cartilage|ligament)$/, to: [{ to: 'fibrocartilage', why: 'fibrocartilage: collagen in crossed layers, and the cells between them' }, { to: 'cartilage', why: 'hyaline cartilage and tendon, to compare' }], beside: [{ to: 'joint', why: 'a synovial joint' }] },
  { organ: ['Knee joint'], name: /meniscus|articular|synovial|joint capsule/i, to: [{ to: 'joint', why: 'a synovial joint' }, { to: 'cartilage', why: 'cartilage and tendon' }] },
  { system: ['muscular'], tissue: /^muscle$/, to: [{ to: 'fascicle', why: 'its fibres in bundles, in their three sheaths' }, { to: 'muscle', why: 'one skeletal muscle fibre' }, { to: 'sarcomere', why: 'one sarcomere' }], beside: [{ to: 'spindle', why: 'the stretch and force receptors in it: spindle and tendon organ' }, { to: 'muscletypes', why: 'skeletal, cardiac and smooth muscle compared' }] },
  { tissue: /^(tendon|ligament)$/, to: [{ to: 'cartilage', why: 'tendon: collagen fibres and tenocytes' }], beside: [{ to: 'spindle', why: 'the force sensor where muscle meets tendon: the Golgi tendon organ' }] },
  { tissue: /^cartilage$/, to: [{ to: 'cartilage', why: 'cartilage: chondrocytes in their matrix' }] },
  // bone. Only bones that grow from a cartilage model offer the growth plate (M5-B). The bones of the skull vault and face
  // and most of the clavicle form by intramembranous ossification, with no cartilage model and no epiphyseal plate
  // (OpenStax A&P 2e 6.4: "The flat bones of the face, most of the cranial bones, and the clavicles")
  { name: /^(parietal|frontal|nasal|lacrimal|zygomatic|palatine) bone$|^sinus of frontal bone$|^maxilla$|^vomer$|^mandible$/i, tissue: /^bone$/, to: [{ to: 'bone', why: 'compact and spongy bone, with marrow' }, { to: 'osteocytes', why: 'the real osteocyte network' }], beside: [{ to: 'intramembranous', why: 'how this bone formed: straight from mesenchyme, with no cartilage model' }, { to: 'remodel', why: 'how bone is renewed: osteoclasts and osteoblasts' }, { to: 'fracture', why: 'how a broken bone heals' }] },
  { name: /^clavicle$/i, tissue: /^bone$/, to: [{ to: 'bone', why: 'compact and spongy bone, with marrow' }, { to: 'osteocytes', why: 'the real osteocyte network' }], beside: [{ to: 'intramembranous', why: 'how most of the clavicle formed: straight from mesenchyme, with no cartilage model' }, { to: 'growthplate', why: 'only its sternal end grows from a small growth plate' }, { to: 'remodel', why: 'how bone is renewed: osteoclasts and osteoblasts' }, { to: 'fracture', why: 'how a broken bone heals' }] },
  // partly intramembranous (the squama of the occipital and temporal bones, parts of the sphenoid's wings), partly from cartilage (the skull base): no long-bone plate
  { name: /^(occipital|temporal|sphenoid) bone$|^sinus of sphenoid bone$/i, tissue: /^bone$/, to: [{ to: 'bone', why: 'compact and spongy bone, with marrow' }, { to: 'osteocytes', why: 'the real osteocyte network' }], beside: [{ to: 'intramembranous', why: 'how its flat part formed: straight from mesenchyme' }, { to: 'remodel', why: 'how bone is renewed: osteoclasts and osteoblasts' }] },
  // from cartilage, but with no epiphyseal plate
  { name: /ethmoid|inferior nasal concha|^(malleus|incus|stapes)$/i, tissue: /^bone$/, to: [{ to: 'bone', why: 'compact and spongy bone, with marrow' }, { to: 'osteocytes', why: 'the real osteocyte network' }], beside: [{ to: 'remodel', why: 'how bone is renewed: osteoclasts and osteoblasts' }] },
  { tissue: /^bone$/, to: [{ to: 'bone', why: 'compact and spongy bone, with marrow' }, { to: 'osteocytes', why: 'the real osteocyte network' }], beside: [{ to: 'remodel', why: 'how bone is renewed: osteoclasts and osteoblasts' }, { to: 'growthplate', why: 'how a long bone grows in length from a cartilage plate' }, { to: 'fracture', why: 'how a broken bone heals' }] },
  { system: ['integumentary'], to: [{ to: 'skin', why: 'the layers of the skin' }, { to: 'touch', why: 'real nerve endings of touch' }], beside: [{ to: 'thickskin', why: 'thick skin of the palm and sole, with the stratum lucidum' }] },
  { tissue: /^fascia$/, to: [{ to: 'cartilage', why: 'dense connective tissue: collagen and its cells' }] },
  // anything else is made of cells
  { to: [{ to: 'cell', why: 'a cell, with its organelles' }, { to: 'realcell', why: 'a real human cell' }] },
];

// parts found in many scenes: the organelle scenes below them
const MITO: Step = { to: 'atp', part: /mitochond/i, why: 'inside a mitochondrion: making ATP' };
const NUC: Step = { to: 'dna', part: /^nucle(us|i)\b|chromatin|chromosom/i, why: 'inside the nucleus: DNA and nucleosomes' };
const MEM: Step = { to: 'membrane', part: /membrane|sarcolemma/i, why: 'the cell membrane, molecule by molecule' };
const CAP: Step = { to: 'blood', part: /capillar|sinusoid|blood/i, why: 'the blood inside: its cells' };

/** For each scene, the finer scenes that show a part of it, the most usual first; `beside`: another view at about the same
 *  scale. A step with a `part` is taken when that part is tapped twice; "Go deeper" offers them all. */
export const DEEPER: Record<string, { to: Step[]; beside?: Step[] }> = {
  // the cell and its molecules
  cell: { to: [{ to: 'membrane', part: /plasma membrane/i, why: 'the plasma membrane' }, { to: 'atp', part: /mitochond/i, why: 'a mitochondrion: making ATP' }, { to: 'dna', part: /nucle|chromatin/i, why: 'the nucleus: DNA and nucleosomes' }, { to: 'ribosome', part: /ribosom|rough endoplasmic/i, why: 'a ribosome making protein' }, { to: 'cholesterol', part: /smooth endoplasmic/i, why: 'what smooth ER makes: lipids and steroids' }, { to: 'filaments', part: /cytoskeleton|actin|microfilament/i, why: 'actin filaments' }], beside: [{ to: 'realcell', why: 'a real human cell' }, { to: 'mitosis', why: 'a cell dividing' }, { to: 'apoptosis', why: 'a cell killing itself: apoptosis' }] },
  realcell: { to: [{ to: 'membrane', part: /plasma membrane/i, why: 'the plasma membrane' }, { to: 'atp', part: /mitochond/i, why: 'a mitochondrion: making ATP' }, { to: 'dna', part: /nucle|chromatin/i, why: 'the nucleus: DNA and nucleosomes' }, { to: 'ribosome', part: /ribosom|endoplasmic/i, why: 'a ribosome making protein' }], beside: [{ to: 'cell', why: 'the textbook cell, every organelle named' }, { to: 'mitosisreal', why: 'a real cell dividing' }] },
  membrane: { to: [{ to: 'protein', part: /channel|pump|glycoprotein/i, why: 'how a protein chain folds' }], beside: [{ to: 'kinome', part: /G protein|receptor/i, why: 'the kinases that carry a signal on' }, { to: 'receptors', part: /receptor|G protein/i, why: 'the main ways a hormone speaks to a cell' }, { to: 'synapsemol', why: 'the molecules of a synapse' }] },
  kinome: { to: [{ to: 'nucleotide', part: /ATP/i, why: 'ATP, which every kinase uses' }] },
  dna: { to: [{ to: 'nucleotide', part: /pairs|backbone/i, why: 'the bases and the sugar–phosphate' }, { to: 'protein', part: /histone/i, why: 'how a protein chain folds' }], beside: [{ to: 'replication', why: 'what reads and copies it: the fork, RNA polymerase II and the spliceosome' }, { to: 'operon', why: 'how genes are switched on and off' }] },
  replication: { to: [{ to: 'nucleotide', part: /DNA|strand|RNA|mRNA|primer/i, why: 'the bases, the sugar\u2013phosphate backbone and ATP' }, { to: 'dna', part: /parent|gene/i, why: 'the real structure of DNA on a nucleosome' }, { to: 'ribosome', part: /mature mRNA|pre-mRNA/i, why: 'what reads the message: a real ribosome' }], beside: [{ to: 'protein', why: 'how the chain it codes for folds' }] },
  protein: { to: [], beside: [{ to: 'blood', why: 'the red cells it fills: a sickled cell, an iron-deficient one' }] },
  ribosome: { to: [{ to: 'protein', part: /peptid|tRNA|subunit proteins/i, why: 'the chain it makes, folded' }, { to: 'nucleotide', part: /mRNA|rRNA|anticodon/i, why: 'the bases of RNA' }], beside: [{ to: 'replication', why: 'where the message came from: transcription and splicing' }] },
  mitosis: { to: [{ to: 'dna', part: /chromosom/i, why: 'the DNA a chromosome is packed from' }], beside: [{ to: 'mitosisreal', why: 'a real cell dividing' }, { to: 'meiosis', why: 'meiosis' }] },
  mitosisreal: { to: [{ to: 'dna', part: /chromatin|chromosom|nuclei/i, why: 'the DNA a chromosome is packed from' }], beside: [{ to: 'mitosis', why: 'the drawing, every part named' }] },
  meiosis: { to: [{ to: 'dna', part: /chromosom|chiasma/i, why: 'the DNA a chromosome is packed from' }], beside: [{ to: 'mitosis', why: 'mitosis' }] },
  apoptosis: { to: [{ to: 'atp', part: /mitochond|cytochrome/i, why: 'inside a mitochondrion: where cytochrome c works' }, { to: 'dna', part: /chromatin|nucleus|p53/i, why: 'the DNA that is cut: nucleosomes' }, { to: 'membrane', part: /membrane|receptor|phosphatidyl/i, why: 'the membrane, molecule by molecule' }, { to: 'whitecells', part: /killer|macrophage/i, why: 'real white cells' }], beside: [{ to: 'cell', why: 'a living cell, every organelle named' }, { to: 'immunemol', part: /killer|fas/i, why: 'the molecules of immune recognition' }] },
  // metabolism: single molecules
  metabolism: { to: [], beside: [{ to: 'atp', part: /NADH|acetyl|citrate|succinate|malate|oxaloacetate|ketoglutarate/i, why: 'where NADH goes: the electron transport chain' }, { to: 'gluconeogenesis', why: 'the way back: making glucose' }, { to: 'glycogen', why: 'storing glucose' }, { to: 'pentose', why: 'the pentose phosphate pathway' }] },
  atp: { to: [{ to: 'nucleotide', part: /ATP synthase|protons/i, why: 'ATP itself, a nucleotide' }], beside: [{ to: 'metabolism', why: 'glycolysis and the citric acid cycle' }] },
  gluconeogenesis: { to: [], beside: [{ to: 'metabolism', why: 'glycolysis, the other way' }, { to: 'glycogen', why: 'glycogen' }] },
  glycogen: { to: [], beside: [{ to: 'metabolism', why: 'glycolysis' }, { to: 'gluconeogenesis', why: 'gluconeogenesis' }] },
  pentose: { to: [], beside: [{ to: 'nucleotidesynthesis', why: 'what its ribose becomes' }, { to: 'lipogenesis', why: 'where its NADPH goes' }] },
  fat: { to: [], beside: [{ to: 'atp', part: /NADH|acetyl/i, why: 'where NADH goes: the electron transport chain' }, { to: 'lipogenesis', why: 'making fat' }, { to: 'cholesterol', why: 'making cholesterol' }] },
  lipogenesis: { to: [], beside: [{ to: 'fat', why: 'burning fat' }, { to: 'cholesterol', why: 'making cholesterol' }] },
  cholesterol: { to: [], beside: [{ to: 'lipogenesis', why: 'making fat' }, { to: 'membrane', why: 'cholesterol in the membrane' }] },
  nitrogen: { to: [], beside: [{ to: 'aminoacids', why: 'making amino acids' }] },
  aminoacids: { to: [], beside: [{ to: 'nitrogen', why: 'the urea cycle' }, { to: 'protein', why: 'amino acids in a protein' }] },
  nucleotide: { to: [], beside: [{ to: 'nucleotidesynthesis', why: 'making nucleotides' }] },
  nucleotidesynthesis: { to: [], beside: [{ to: 'nucleotide', why: 'the bases and ATP' }] },
  // nervous
  cortex: { to: [{ to: 'neurons', part: /pyramidal|interneuron|cell bodies/i, why: 'real neurons, traced whole' }, { to: 'cell', part: /astrocyte|oligodendro|microglia/i, why: 'a glial cell, its organelles' }, { to: 'bbb', part: /capillar|vessel|astrocyte/i, why: 'the blood–brain barrier: a capillary and its wall' }, { to: 'vessels', part: /capillar|vessel/i, why: 'capillaries and small vessels' }], beside: [{ to: 'cerebellum', why: 'the cerebellar cortex' }] },
  bbb: { to: [{ to: 'cell', part: /endothelial|astrocyte|pericyte/i, why: 'a cell, its organelles' }, { to: 'membrane', part: /tight junction/i, why: 'the membrane and its proteins' }], beside: [{ to: 'cortex', why: 'real capillaries and astrocytes of human cortex' }, { to: 'vessels', why: 'capillaries elsewhere in the body' }] },
  neurons: { to: [{ to: 'neuron', why: 'one neuron: soma, axon, myelin, terminals' }, { to: 'synapse', part: /axon|dendrite/i, why: 'where an axon meets a dendrite: a synapse' }] },
  neuron: { to: [{ to: 'synapse', part: /terminal|synapse/i, why: 'a synapse' }, { to: 'membrane', part: /node of ranvier|myelin|schwann|axon hillock|^axon$/i, why: 'the membrane and its ion channels' }, { to: 'muscle', part: /muscle fibre/i, why: 'the muscle fibre it drives' }, NUC], beside: [{ to: 'neurons', why: 'real neurons, traced' }] },
  synapse: { to: [{ to: 'synapsemol', part: /vesicle|calcium|cleft|neurotransmitter|receptor|density|reuptake|terminal|spine/i, why: 'the molecules of the synapse' }, MITO] },
  synapsemol: { to: [{ to: 'membrane', part: /membrane/i, why: 'the membrane, molecule by molecule' }] },
  cerebellum: { to: [{ to: 'neurons', part: /purkinje|granule/i, why: 'a real Purkinje cell, traced' }, { to: 'synapse', part: /fibre|basket|stellate/i, why: 'a synapse' }], beside: [{ to: 'cortex', why: 'the cerebral cortex' }] },
  cord: { to: [{ to: 'neuron', part: /motor neuron|ventral|sensory|interneuron|dorsal root|spinal nerve/i, why: 'one neuron and its parts' }, { to: 'synapse', part: /horn|grey/i, why: 'a synapse' }] },
  retina: { to: [{ to: 'retinacells', part: /bipolar|horizontal|amacrine|ganglion/i, why: 'real retinal neurons, traced' }, { to: 'membrane', part: /rods|cones/i, why: 'the receptor in the membrane: a G protein-coupled receptor' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }] },
  retinacells: { to: [{ to: 'synapse', part: /plexiform|bipolar|ganglion|amacrine|horizontal/i, why: 'a synapse' }], beside: [{ to: 'retina', why: 'the layers, drawn' }] },
  cochlea: { to: [{ to: 'corti', part: /hair cells|ganglion/i, why: 'the organ of Corti, cell by cell' }] },
  vestibular: { to: [{ to: 'filaments', part: /hair bundles/i, why: 'actin, the core of a stereocilium' }, { to: 'synapse', part: /hair cells|nerve/i, why: 'the synapse of a hair cell' }], beside: [{ to: 'corti', why: 'the same hair cells, in the cochlea' }] },
  corti: { to: [{ to: 'filaments', part: /stereocilia/i, why: 'actin, the core of a stereocilium' }, { to: 'synapse', part: /hair cells|nerve/i, why: 'the synapse of a hair cell' }], beside: [{ to: 'cochlea', why: 'the whole cochlea (mouse)' }] },
  tastebud: { to: [{ to: 'membrane', part: /receptor cells|hairs|microvilli/i, why: 'the receptors in the membrane' }, { to: 'synapse', part: /nerve/i, why: 'a synapse' }] },
  olfactory: { to: [{ to: 'membrane', part: /receptor|cilia/i, why: 'odour receptors: G protein-coupled' }, { to: 'synapse', part: /glomeruli|mitral/i, why: 'a synapse' }] },
  touch: { to: [{ to: 'membrane', part: /lamellar|ending|fibre/i, why: 'the membrane and its channels' }], beside: [{ to: 'neuron', part: /fibre|axon|ending/i, why: 'a whole neuron: axon and myelin' }] },
  // muscle
  fascicle: { to: [{ to: 'muscle', part: /fibres/i, why: 'one fibre, opened: myofibrils, T tubules, the end plate' }, { to: 'sarcomere', part: /fibres/i, why: 'one sarcomere' }, { to: 'synapse', part: /axon/i, why: 'the neuromuscular junction: a synapse' }, { to: 'neuron', part: /axon|nerve/i, why: 'a whole motor neuron' }, { to: 'blood', part: /capillar|arteriole|venule/i, why: 'the blood inside' }, { to: 'vessels', part: /arteriole|venule/i, why: 'small vessel walls' }, { to: 'cartilage', part: /mysium/i, why: 'collagen fibres and the cells that make them' }, NUC], beside: [{ to: 'spindle', why: 'the spindle and tendon organ among these fibres' }, { to: 'muscletypes', why: 'skeletal, cardiac and smooth muscle compared' }] },
  muscle: { to: [{ to: 'spindle', part: /muscle fibre|fibre$/i, why: 'the spindle and tendon organ that sense this muscle' }, { to: 'sarcomere', part: /myofibril|z line|a band|fibre/i, why: 'one sarcomere' }, { to: 'synapse', part: /end plate|motor axon/i, why: 'the neuromuscular junction: a synapse' }, { to: 'membrane', part: /t tubule|sarcoplasmic|sarcolemma/i, why: 'the membrane and its channels' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }, NUC, MITO], beside: [{ to: 'cardiac', why: 'heart muscle' }, { to: 'smooth', why: 'smooth muscle' }, { to: 'muscletypes', why: 'the three kinds of muscle compared' }, { to: 'fascicle', why: 'fibres in their bundles and sheaths' }] },
  spindle: { to: [{ to: 'muscle', part: /working muscle fibres/i, why: 'one working muscle fibre, from the outside in' }, { to: 'neuron', part: /ending|motor/i, why: 'the whole neuron an ending belongs to' }, { to: 'synapse', part: /alpha motor/i, why: 'the neuromuscular junction: a synapse' }, { to: 'cartilage', part: /collagen|tendon/i, why: 'tendon: collagen fibres and their cells' }], beside: [{ to: 'cord', why: 'the cord segment the reflex runs through' }] },
  sarcomere: { to: [{ to: 'filaments', part: /thick|thin|myosin|actin|troponin|titin|z disc|m line|band|zone/i, why: 'the filaments: actin, myosin, troponin' }] },
  filaments: { to: [{ to: 'nucleotide', part: /myosin heads|cross-bridge/i, why: 'ATP, which each head splits' }] },
  cardiac: { to: [{ to: 'filaments', part: /myofibril|z line|myocyte/i, why: 'the filaments, from real structures: human cardiac thick filament (PDB 8G4L) and a thin filament with human cardiac tropomyosin and troponin on rabbit skeletal actin (6KN8)' }, { to: 'membrane', part: /intercalated|gap junction|desmosome|sarcolemma|t tubule|sarcoplasmic/i, why: 'the membrane and its channels' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }, NUC, MITO], beside: [{ to: 'myocytes', why: 'real heart muscle cells' }, { to: 'sanode', why: 'the pacemaker cell of the SA node' }, { to: 'muscle', why: 'skeletal muscle' }] },
  myocytes: { to: [{ to: 'cardiac', why: 'one heart muscle cell, opened' }], beside: [{ to: 'sanode', why: 'the pacemaker cell, which sets their rate' }] },
  sanode: { to: [{ to: 'membrane', part: /channel|receptor|exchanger|cell$/i, why: 'the membrane and its channels, molecule by molecule' }, NUC, MITO, { to: 'filaments', part: /myofibril/i, why: 'the filaments a myofibril is made of' }], beside: [{ to: 'cardiac', why: 'a working heart muscle cell, opened' }, { to: 'myocytes', why: 'real human heart muscle cells' }] },
  muscletypes: { to: [{ to: 'muscle', part: /skeletal/i, why: 'a skeletal fibre, opened' }, { to: 'cardiac', part: /cardiac|intercalated/i, why: 'a cardiac cell, opened, and its beat' }, { to: 'smooth', part: /smooth|dense/i, why: 'smooth muscle cells and their contraction' }, { to: 'sarcomere', part: /striation/i, why: 'one sarcomere' }, { to: 'membrane', part: /gap junction/i, why: 'the membrane and its channels' }, NUC] },
  smooth: { to: [{ to: 'filaments', part: /actin|myosin|dense bod|smooth muscle cells/i, why: 'actin and myosin' }, { to: 'membrane', part: /gap junction/i, why: 'the membrane: gap junctions' }, { to: 'synapse', part: /nerve/i, why: 'where a nerve releases its transmitter' }, NUC], beside: [{ to: 'muscle', why: 'skeletal muscle' }] },
  // respiratory and circulatory
  airway: { to: [{ to: 'axoneme', part: /cilia/i, why: 'inside a cilium: the axoneme' }, { to: 'cell', part: /ciliated|goblet|basal|mucus|mucous gland/i, why: 'a cell, its organelles' }, { to: 'cartilage', part: /cartilage|chondrocyte/i, why: 'cartilage' }, { to: 'smooth', part: /smooth muscle/i, why: 'smooth muscle' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }] },
  lungblock: { to: [{ to: 'alveolus', why: 'alveoli and their capillaries, every cell named' }, { to: 'vessels', part: /vessel/i, why: 'a vessel wall' }] },
  alveolus: { to: [{ to: 'blood', part: /capillar|arteriole|venule/i, why: 'the red cells that take up oxygen' }, { to: 'whitecells', part: /macrophage/i, why: 'a real macrophage' }, { to: 'cell', part: /type ii/i, why: 'a type II cell, its organelles' }, { to: 'smooth', part: /smooth muscle/i, why: 'smooth muscle' }], beside: [{ to: 'lungblock', why: 'a real block of lung' }] },
  vessels: { to: [{ to: 'haemostasis', part: /lining|endothelium/i, why: 'what happens where the lining is torn: the platelet plug and fibrin' }, { to: 'blood', part: /capillar|vein|venule|arteriole|lining/i, why: 'the blood inside' }, { to: 'smooth', part: /muscle coat|sphincter/i, why: 'smooth muscle of the wall' }, { to: 'cell', part: /endothelium/i, why: 'an endothelial cell' }] },
  blood: { to: [{ to: 'protein', part: /red blood|sickled|HbS|iron-deficient/i, why: 'haemoglobin, the protein a red cell is full of (in sickle cell disease, its sixth β-chain residue changed)' }, { to: 'bloodgroups', part: /red blood|endothelium/i, why: 'what is on the red cell surface: the ABO and Rh antigens, and transfusion' }, { to: 'haemostasis', part: /platelet/i, why: 'what platelets do when a vessel is torn: the plug, the cascade and fibrin' }, { to: 'whitecells', part: /neutrophil|lymphocyte|monocyte|eosinophil|basophil|nuclei/i, why: 'three real white cells' }, { to: 'cell', part: /endothelium|platelet/i, why: 'a cell, its organelles' }] },
  haemostasis: { to: [{ to: 'blood', part: /red cells caught|platelets \(resting/i, why: 'the cells of blood, at the same kind of enlargement' }, { to: 'cell', part: /endothelium|activated platelets/i, why: 'a cell, its organelles' }, { to: 'smooth', part: /smooth muscle/i, why: 'smooth muscle, cell by cell' }, { to: 'cartilage', part: /collagen/i, why: 'collagen fibres and the cells that lay them down' }], beside: [{ to: 'vessels', why: 'the whole wall of an artery, a capillary and a vein' }] },
  bloodgroups: { to: [{ to: 'membrane', part: /Rh D antigen/i, why: 'the membrane the antigens sit in, molecule by molecule' }, { to: 'immunemol', part: /IgM|IgG|Anti-/i, why: 'the real shape of a whole antibody' }], beside: [{ to: 'blood', why: 'the cells of blood, at the same enlargement' }, { to: 'marrow', why: 'where red cells are made' }] },
  whitecells: { to: [{ to: 'immunemol', part: /lymphocyte|killer|macrophage|cancer/i, why: 'the molecules of immune recognition' }, NUC, MITO, { to: 'ribosome', part: /endoplasmic/i, why: 'a ribosome making protein' }] },
  fetal: { to: [{ to: 'fetalheart', part: /foramen|atri|ventric|ductus arteriosus|trunk|aorta|vena cava/i, why: 'the real fetal heart and great vessels' }], beside: [{ to: 'fetusreal', why: 'the fetus, 20 to 36 weeks' }] },
  fetalheart: { to: [{ to: 'cardiac', part: /atrium|ventricle/i, why: 'heart muscle (drawn from adult cells)' }], beside: [{ to: 'fetal', why: 'the route of fetal blood' }] },
  // lymphatic and immune
  plasmacell: { to: [{ to: 'ribosome', part: /ribosome|reticulum/i, why: 'a ribosome making protein, from real coordinates' }, { to: 'immunemol', part: /antibody|receptor/i, why: 'the real shape of an antibody and of the receptors it works with' }, { to: 'dna', part: /nucleus|chromatin/i, why: 'the DNA its antibody genes are cut and rejoined in' }, MITO], beside: [{ to: 'lymphnode', why: 'the germinal centre it was made in' }, { to: 'whitecells', why: 'real white cells, from electron microscopy' }] },
  tonsil: { to: [{ to: 'plasmacell', part: /follicle|germinal/i, why: 'the B cell and the plasma cell it becomes' }, { to: 'whitecells', part: /T-cell|venule|efferent/i, why: 'real lymphocytes and a macrophage' }, { to: 'cell', part: /M cells|epithelium|crypt/i, why: 'an epithelial cell, its organelles' }, { to: 'vessels', part: /venule/i, why: 'small vessels' }, { to: 'muscle', part: /muscle/i, why: 'one muscle fibre' }], beside: [{ to: 'lymphnode', why: 'a lymph node, which lymph flows into' }] },
  lymphnode: { to: [{ to: 'plasmacell', part: /follicle|germinal|medulla/i, why: 'the B cell and the plasma cell it becomes' }, { to: 'whitecells', part: /follicle|paracortex|medulla/i, why: 'real lymphocytes and a macrophage' }, { to: 'vessels', part: /vessel/i, why: 'vessel walls' }] },
  spleen: { to: [{ to: 'spleenreal', part: /arteriol|sheath|follicle|marginal|sinusoid|cords/i, why: 'the real vessels of the spleen' }, { to: 'whitecells', part: /macrophage|germinal|T-cell/i, why: 'real white cells' }, { to: 'blood', part: /sinusoid|cords/i, why: 'the red cells it filters' }], beside: [{ to: 'bilirubin', part: /macrophage|cords/i, why: 'what happens to the haem: bilirubin' }] },
  spleenreal: { to: [{ to: 'blood', part: /capillar|ends|sheath|penicillar/i, why: 'the red cells it filters' }, { to: 'whitecells', part: /lymphocyte|follicle/i, why: 'real white cells' }], beside: [{ to: 'spleen', why: 'white and red pulp, drawn' }] },
  thymus: { to: [{ to: 'whitecells', part: /thymocyte|cortex|medulla|macrophage/i, why: 'a real T lymphocyte' }, { to: 'immunemol', part: /epithelial reticular/i, why: 'MHC and the T-cell receptor' }] },
  immunemol: { to: [], beside: [{ to: 'plasmacell', why: 'the cell that makes the antibody' }] },
  // digestive
  tooth: { to: [{ to: 'bone', part: /alveolar bone|cementum/i, why: 'bone at the scale of cells' }, { to: 'neuron', part: /nerve/i, why: 'a nerve fibre' }, { to: 'vessels', part: /vessel/i, why: 'small vessels' }, { to: 'cartilage', part: /ligament/i, why: 'collagen fibres and their cells' }] },
  gastric: { to: [{ to: 'mitosis', part: /isthmus|stem/i, why: 'a stem cell dividing: mitosis' }, { to: 'cell', part: /parietal|chief|mucous|enteroendocrine|isthmus/i, why: 'a gland cell, its organelles' }, { to: 'smooth', part: /muscularis/i, why: 'smooth muscle' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }] },
  villus: { to: [{ to: 'enterocyte', part: /villus \(absorptive/i, why: 'the absorptive cell: its carriers for sugars, peptides, fat, iron and B12' }, { to: 'cell', part: /villus|goblet|stem|paneth|crypt/i, why: 'an absorptive cell, its organelles' }, { to: 'blood', part: /capillar|vessels/i, why: 'the blood inside' }, { to: 'smooth', part: /smooth muscle|muscularis/i, why: 'smooth muscle' }], beside: [{ to: 'islet', part: /enteroendocrine/i, why: 'the beta cells the incretins GIP and GLP-1 act on' }] },
  crypts: { to: [{ to: 'colon', part: /crypt|mucosa/i, why: 'the cells of the lining' }, { to: 'smooth', part: /muscle|muscularis/i, why: 'smooth muscle' }, { to: 'vessels', part: /vessel/i, why: 'vessel walls' }] },
  colon: { to: [{ to: 'cell', part: /absorptive|goblet|stem/i, why: 'a cell, its organelles' }, { to: 'whitecells', part: /lymphoid/i, why: 'real white cells' }, { to: 'smooth', part: /muscularis/i, why: 'smooth muscle' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }], beside: [{ to: 'crypts', why: 'a real block of colon wall' }] },
  liver: { to: [{ to: 'bilirubin', part: /bile/i, why: 'what bile carries: bilirubin and bile acids' }, { to: 'liverreal', part: /hepatocyte|canalicul|edge|stellate/i, why: 'real liver cells' }, { to: 'whitecells', part: /kupffer/i, why: 'a real macrophage' }, { to: 'blood', part: /sinusoid|vein|venule|arteriole/i, why: 'the blood inside' }, { to: 'cholesterol', part: /bile/i, why: 'bile acids, made from cholesterol' }] },
  liverreal: { to: [{ to: 'atp', part: /mitochond/i, why: 'a mitochondrion: making ATP' }, { to: 'dna', part: /nuclei/i, why: 'the nucleus: DNA' }, { to: 'ribosome', part: /endoplasmic/i, why: 'a ribosome making protein' }, { to: 'glycogen', part: /hepatocyte/i, why: 'glycogen, which a liver cell stores' }, { to: 'blood', part: /sinusoid/i, why: 'the blood inside' }], beside: [{ to: 'liver', why: 'the lobule, drawn' }, { to: 'gluconeogenesis', why: 'making glucose' }, { to: 'nitrogen', why: 'the urea cycle' }] },
  islet: { to: [{ to: 'cell', part: /beta|alpha|delta/i, why: 'an endocrine cell, its organelles' }, { to: 'ribosome', part: /acinar/i, why: 'ribosomes making digestive enzymes' }, { to: 'blood', part: /capillar/i, why: 'the blood that carries its hormones' }] },
  isletreal: { to: [{ to: 'islet', part: /islet/i, why: 'an islet, every cell named' }, { to: 'ribosome', part: /exocrine|acini/i, why: 'ribosomes making digestive enzymes' }, { to: 'fat', part: /fat/i, why: 'burning fat' }] },
  // endocrine
  receptors: { to: [{ to: 'membrane', part: /membrane|receptor|G/i, why: 'the real shapes of a receptor, a channel and a pump in the membrane' }, { to: 'kinome', part: /kinase|IRS|JAK/i, why: 'the kinases of the body, every one' }, { to: 'dna', part: /nucleus|thyroid|steroid/i, why: 'the DNA they act on, and the nucleosome' }], beside: [{ to: 'pituitary', why: 'where many of these hormones are made' }] },
  pituitary: { to: [{ to: 'neuron', part: /neurons|posterior|infundibulum|hypothalamus/i, why: 'a neuron' }, { to: 'cell', part: /anterior/i, why: 'a gland cell, its organelles' }, { to: 'vessels', part: /capillary|portal|arteries|veins/i, why: 'small vessels' }], beside: [{ to: 'receptors', why: 'how a hormone gives its message to a cell: the main kinds of receptor' }] },
  pineal: { to: [{ to: 'cell', part: /pinealocyte|glial/i, why: 'a cell, its organelles' }, { to: 'synapse', part: /nerve/i, why: 'a synapse' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }] },
  adrenal: { to: [{ to: 'steroidogenesis', part: /zona/i, why: 'how the zones make their steroids, and CAH' }, { to: 'cholesterol', part: /zona/i, why: 'cholesterol, from which steroid hormones are made' }, { to: 'synapse', part: /medulla|nerve/i, why: 'release by exocytosis, as at a synapse' }, { to: 'blood', part: /sinusoid|vein/i, why: 'the blood inside' }] },
  thyroid: { to: [{ to: 'cell', part: /follicular|parafollicular/i, why: 'a gland cell, its organelles' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }] },
  // urinary
  cortexkidney: { to: [{ to: 'glomerulus', part: /glomerul|bowman|solid bodies/i, why: 'a real piece of a glomerulus: the filter' }], beside: [{ to: 'nephron', part: /tubule|lumen/i, why: 'one whole nephron, start to end (longer than this block)' }] },
  // erythropoietin: "EPO is produced by peritubular interstitial fibroblasts and not by renal tubular epithelial cells", mostly in the cortex (Haase 2013, Blood Rev 27:41, PMC3731139)
  nephron: { to: [{ to: 'tubulecells', part: /proximal|ascending|distal/i, why: 'the cell of this segment: its carriers, and the diuretic that blocks it' }, { to: 'marrow', part: /peritubular/i, why: 'erythropoietin, made beside these capillaries, drives the marrow' }, { to: 'ductcell', part: /collecting duct|duct$/i, why: 'the principal cell of the collecting duct: ADH, aquaporin-2, ENaC' }, { to: 'glomerulus', part: /glomerulus|bowman/i, why: 'a real piece of the filter' }, { to: 'membrane', part: /tubule|loop|duct|juxtaglomerular/i, why: 'the pump that drives reabsorption' }, { to: 'vessels', part: /arteriole|capillar|vasa/i, why: 'small vessels' }], beside: [{ to: 'cortexkidney', why: 'a real block of kidney cortex' }] },
  enterocyte: { to: [{ to: 'membrane', part: /SGLT1|GLUT|ATPase|PepT1|DMT1|Ferroportin|carriers|ASBT|cubam/i, why: 'the membrane and its proteins, molecule by molecule' }, { to: 'dna', part: /nuclei/i, why: 'the nucleus: DNA' }, { to: 'blood', part: /capillary/i, why: 'the blood below' }], beside: [{ to: 'villus', why: 'the villi these cells line' }, { to: 'bilirubin', part: /ASBT|micelles/i, why: 'bile acids going round: the enterohepatic circulation' }] },
  bilirubin: { to: [{ to: 'liverreal', part: /hepatocyte/i, why: 'real liver cells' }, { to: 'blood', part: /red cell|albumin|sinusoid/i, why: 'the blood: red cells and plasma' }, { to: 'cholesterol', part: /NTCP|ASBT|bile/i, why: 'bile acids are made from cholesterol' }], beside: [{ to: 'liver', why: 'the lobule: blood in, bile out' }, { to: 'enterocyte', why: 'the absorptive cell, with the ileal bile acid carrier' }, { to: 'spleen', why: 'the spleen, where old red cells are eaten' }] },
  operon: { to: [{ to: 'dna', part: /nucleosomes|DNA/i, why: 'the real structure of DNA on a nucleosome' }, { to: 'ribosome', part: /ribosome/i, why: 'a ribosome making protein, from real coordinates' }], beside: [{ to: 'replication', why: 'transcription and splicing' }] },
  tubulecells: { to: [{ to: 'membrane', part: /SGLT2|NHE3|NKCC2|NCC|ENaC|Aquaporin|ATPase|ROMK|TRPV5|NCX1|GLUT2/i, why: 'the membrane and its proteins, molecule by molecule' }, { to: 'ductcell', part: /principal|intercalated/i, why: 'the collecting duct cell, step by step' }, { to: 'dna', part: /nuclei/i, why: 'the DNA aldosterone acts on' }], beside: [{ to: 'nephron', why: 'the whole nephron these cells line' }] },
  steroidogenesis: { to: [{ to: 'cholesterol', part: /cholesterol|lipid droplets|LDL/i, why: 'making cholesterol' }, { to: 'atp', part: /mitochondria/i, why: 'a mitochondrion' }, { to: 'dna', part: /nucleus/i, why: 'the nucleus: DNA' }], beside: [{ to: 'adrenal', why: 'the zones of the cortex and the medulla' }, { to: 'receptors', why: 'how a steroid acts: the nuclear receptor' }] },
  ductcell: { to: [{ to: 'membrane', part: /aquaporin|channel|pump|receptor/i, why: 'the membrane and its proteins, molecule by molecule' }, { to: 'dna', part: /aldosterone/i, why: 'the DNA a steroid receptor acts on' }, { to: 'blood', part: /capillar/i, why: 'the blood below' }, { to: 'axoneme', part: /cilium/i, why: 'inside a cilium: the axoneme' }], beside: [{ to: 'nephron', why: 'the whole nephron this duct ends' }, { to: 'tubulecells', why: 'the other tubule cells, segment by segment' }, { to: 'cortexkidney', why: 'a real block of kidney cortex' }] },
  glomerulus: { to: [{ to: 'blood', part: /capillar|barrier/i, why: 'what the filter holds back: the cells of blood' }, { to: 'dna', part: /nucleus/i, why: 'the nucleus: DNA' }, { to: 'cell', part: /podocyte|foot/i, why: 'a cell, its organelles' }] },
  bladder: { to: [{ to: 'smooth', part: /detrusor/i, why: 'smooth muscle' }, { to: 'cell', part: /umbrella|intermediate|basal/i, why: 'a cell, its organelles' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }] },
  // reproductive and development
  tubules: { to: [{ to: 'testis', part: /tubule/i, why: 'inside a tubule: where sperm are made' }, { to: 'vessels', part: /vessel/i, why: 'small vessels' }, { to: 'cholesterol', part: /interstitium/i, why: 'testosterone is made from cholesterol here' }] },
  testis: { to: [{ to: 'sperm', part: /sperm|spermatid/i, why: 'a sperm cell' }, { to: 'meiosis', part: /spermatocyte/i, why: 'meiosis' }, { to: 'mitosis', part: /spermatogoni/i, why: 'mitosis' }, { to: 'steroidogenesis', part: /leydig/i, why: 'how a steroid cell makes its hormones: StAR, side-chain cleavage, CYP17' }, { to: 'cholesterol', part: /leydig/i, why: 'testosterone is made from cholesterol' }, { to: 'cell', part: /sertoli|wall/i, why: 'a cell, its organelles' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }], beside: [{ to: 'tubules', why: 'a real block of tubules' }] },
  sperm: { to: [{ to: 'axoneme', part: /tail|flagell|centriole/i, why: 'inside the tail: the axoneme' }, { to: 'atp', part: /mitochond/i, why: 'a mitochondrion: making ATP' }, { to: 'dna', part: /nucleus/i, why: 'the DNA it carries' }] },
  axoneme: { to: [{ to: 'nucleotide', part: /dynein/i, why: 'ATP, which dynein splits' }] },
  follicle: { to: [{ to: 'meiosis', part: /oocyte/i, why: 'meiosis' }, { to: 'steroidogenesis', part: /theca interna|granulosa/i, why: 'how a steroid cell makes its hormones: StAR, side-chain cleavage, CYP17' }, { to: 'cholesterol', part: /granulosa|theca interna/i, why: 'oestrogen is made from cholesterol' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }, { to: 'cell', part: /follicles|epithelium|theca externa/i, why: 'a cell, its organelles' }], beside: [{ to: 'embryo', why: 'after fertilization: the first week' }] },
  endometrium: { to: [{ to: 'vessels', part: /arter/i, why: 'small vessels' }, { to: 'cell', part: /gland|epithelium|functional|basal/i, why: 'a cell, its organelles' }, { to: 'smooth', part: /myometrium/i, why: 'smooth muscle' }], beside: [{ to: 'embryo', why: 'the embryo that implants in it' }, { to: 'placenta', why: 'the placenta' }] },
  embryo: { to: [{ to: 'mitosis', part: /cleavage|morula|zygote/i, why: 'mitosis: each division' }, { to: 'dna', part: /pronuclei/i, why: 'the DNA of each parent' }, { to: 'cell', part: /trophoblast|inner cell mass/i, why: 'a cell, its organelles' }], beside: [{ to: 'germlayers', why: 'the third week: germ layers' }] },
  germlayers: { to: [{ to: 'cell', part: /cells entering|crest|ectoderm|mesoderm|endoderm/i, why: 'a cell, its organelles' }], beside: [{ to: 'mouseembryo', why: 'germ layers in real embryos (mouse)' }, { to: 'embryo8', why: 'weeks four to eight' }] },
  mouseembryo: { to: [{ to: 'cell', part: /ectoderm|mesoderm|endoderm|crest/i, why: 'a cell, its organelles' }], beside: [{ to: 'germlayers', why: 'the human germ disc, drawn' }] },
  embryo8: { to: [], beside: [{ to: 'germlayers', why: 'how the germ layers formed' }, { to: 'fetusreal', why: 'the fetus, 20 to 36 weeks' }] },
  fetusreal: { to: [], beside: [{ to: 'embryo8', why: 'the embryo, weeks four to eight' }, { to: 'fetal', why: 'fetal circulation' }] },
  placenta: { to: [{ to: 'blood', part: /maternal blood|fetal vessels|spiral|vein/i, why: 'the blood on each side' }, { to: 'cell', part: /trophoblast/i, why: 'a cell, its organelles' }], beside: [{ to: 'villi', why: 'a real block of placental villi' }] },
  villi: { to: [{ to: 'placenta', part: /villi|vessels|maternal/i, why: 'a villus, every layer named' }] },
  // skin, bone, joints
  thickskin: { to: [{ to: 'touch', part: /meissner|merkel/i, why: 'real nerve endings of touch' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }, { to: 'cell', part: /stratum|living/i, why: 'a cell, its organelles' }], beside: [{ to: 'skin', why: 'thin skin with its hair, glands and receptors' }] },
  skin: { to: [{ to: 'touch', part: /nerve|meissner|pacini/i, why: 'real nerve endings of touch' }, { to: 'fat', part: /fat cells|hypodermis/i, why: 'the fat stored in it, and burned' }, { to: 'smooth', part: /arrector/i, why: 'smooth muscle' }, { to: 'vessels', part: /blood vessels/i, why: 'small vessels' }, { to: 'cell', part: /stratum|melanocyte|gland|follicle/i, why: 'a cell, its organelles' }], beside: [{ to: 'thickskin', why: 'thick skin of the palm, with the stratum lucidum' }] },
  growthplate: { to: [{ to: 'cartilage', part: /chondrocyte|matrix/i, why: 'hyaline cartilage at the scale of its cells' }, { to: 'mitosis', part: /dividing/i, why: 'a cell dividing: mitosis' }, { to: 'remodel', part: /osteoclast|osteoblast|spongiosa/i, why: 'how bone is resorbed and rebuilt' }, { to: 'bone', part: /bone|spongiosa/i, why: 'compact and spongy bone' }, { to: 'blood', part: /capillar|marrow/i, why: 'the blood inside' }], beside: [{ to: 'joint', why: 'the joint at the end of the bone, with the line the plate leaves' }, { to: 'intramembranous', why: 'the other way bones form: straight from mesenchyme, as in the skull vault' }] },
  remodel: { to: [{ to: 'osteocytes', part: /osteocyte|trabecula|compact/i, why: 'the real osteocyte network' }, { to: 'cell', part: /osteoblast|reversal|precursor|closing/i, why: 'a bone cell, its organelles' }, { to: 'membrane', part: /ruffled|sealing/i, why: 'the membrane and its pumps' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }, { to: 'whitecells', part: /precursor/i, why: 'a real macrophage, of the same family' }], beside: [{ to: 'bone', why: 'compact and spongy bone' }, { to: 'growthplate', why: 'how a long bone grows in length' }, { to: 'fracture', why: 'how a broken bone heals, and is remodelled' }] },
  bone: { to: [{ to: 'osteocytes', part: /osteocyte|canalicul|osteon|lamellae|interstitial/i, why: 'the real osteocyte network' }, { to: 'marrowreal', part: /marrow|trabecul/i, why: 'a real block of bone marrow' }, { to: 'cell', part: /osteoblast|osteoclast/i, why: 'a bone cell, its organelles' }, { to: 'vessels', part: /canal|periosteum/i, why: 'small vessels' }, { to: 'remodel', part: /osteoclast|osteoblast|interstitial/i, why: 'how bone is resorbed and rebuilt' }], beside: [{ to: 'growthplate', why: 'how a long bone grows in length' }, { to: 'intramembranous', why: 'how the flat bones of the skull form, with no cartilage' }, { to: 'fracture', why: 'how a broken bone heals' }] },
  osteocytes: { to: [{ to: 'cell', part: /lacunae/i, why: 'a cell, its organelles' }], beside: [{ to: 'bone', why: 'bone, drawn' }] },
  marrowreal: { to: [{ to: 'marrow', part: /tissue|sinus|capillar/i, why: 'the blood-forming cells, every kind named' }, { to: 'fat', part: /fat/i, why: 'burning fat' }] },
  marrow: { to: [{ to: 'blood', part: /red cell|platelet|megakaryocyte|sinusoid|granulocyte/i, why: 'the blood it makes, with the granulocytes these precursors become' }, { to: 'whitecells', part: /macrophage/i, why: 'a real macrophage' }, { to: 'mitosis', part: /stem/i, why: 'a stem cell dividing: mitosis' }, { to: 'dna', part: /nucleus/i, why: 'the nucleus: DNA' }], beside: [{ to: 'marrowreal', why: 'a real block of marrow' }, { to: 'plasmacell', why: 'the B cell made here, and the plasma cell it becomes' }] },
  joint: { to: [{ to: 'cartilage', part: /cartilage|ligament|tendon|capsule/i, why: 'cartilage and tendon' }, { to: 'growthplate', part: /epiphyseal/i, why: 'the growth plate this line replaced' }, { to: 'bone', part: /bone|epiphyseal/i, why: 'bone' }, { to: 'muscle', part: /muscle/i, why: 'one muscle fibre' }, { to: 'cell', part: /synovial/i, why: 'a cell, its organelles' }], beside: [{ to: 'fibrocartilage', why: 'fibrocartilage, as in the menisci and the intervertebral disc' }] },
  cartilage: { to: [{ to: 'cell', part: /chondrocyte|tenocyte|perichondrium/i, why: 'a cell, its organelles' }, { to: 'protein', part: /collagen|matrix/i, why: 'how a protein chain folds' }, { to: 'blood', part: /capillar|sheath/i, why: 'the blood inside' }], beside: [{ to: 'fibrocartilage', why: 'fibrocartilage: the intervertebral disc' }] },
  intramembranous: { to: [{ to: 'bone', part: /woven|compact|periosteum/i, why: 'the mature bone it becomes: osteons and spongy bone' }, { to: 'osteocytes', part: /osteocyte/i, why: 'the real osteocyte network' }, { to: 'cell', part: /mesenchym|osteoblast|osteoprogenitor/i, why: 'a cell, its organelles' }, { to: 'blood', part: /capillar/i, why: 'the blood inside' }], beside: [{ to: 'growthplate', why: 'the other way: bone replacing a cartilage model (endochondral)' }, { to: 'remodel', why: 'how the woven bone is later remodelled' }] },
  fibrocartilage: { to: [{ to: 'cell', part: /cells|chondrocyte/i, why: 'a cell, its organelles' }, { to: 'protein', part: /collagen|lamella/i, why: 'how a protein chain folds' }, { to: 'cartilage', part: /endplate/i, why: 'hyaline cartilage, cell by cell' }], beside: [{ to: 'cartilage', why: 'hyaline cartilage and tendon' }, { to: 'joint', why: 'a synovial joint, with its menisci' }] },
  fracture: { to: [{ to: 'remodel', part: /remodelled|hard callus|compact/i, why: 'remodelling, cell by cell: osteoclasts and osteoblasts' }, { to: 'growthplate', part: /external callus|hard callus/i, why: 'cartilage turned into bone, as in a growth plate (endochondral)' }, { to: 'fibrocartilage', part: /internal callus/i, why: 'fibrocartilage at the scale of its cells' }, { to: 'haemostasis', part: /haematoma/i, why: 'how the blood clots' }, { to: 'bone', part: /cortex|compact|periosteum/i, why: 'compact bone: osteons' }, { to: 'marrowreal', part: /marrow/i, why: 'a real block of bone marrow' }], beside: [{ to: 'remodel', why: 'one remodelling unit' }] },
};

/** the first row of ENTRY that a structure (or the opened organ it is in) matches */
export function entryFor(o: Structure | null, organ?: string): Row {
  for (const r of ENTRY) {
    if (organ && r.organ?.includes(organ)) return r;
    if (!o) continue;
    const any = r.name || r.system || r.tissue;
    if (any && (!r.name || r.name.test(o.name) || o.parents.some((p) => r.name!.test(p))) && (!r.system || r.system.includes(o.system)) && (!r.tissue || r.tissue.test(o.tissue))) return r;
    if (!any && !r.organ) return r;
  }
  return ENTRY[ENTRY.length - 1];
}
/** The ways down from a scene: those for the part named first (if one is), then the rest; and the views beside it. A part
 *  with a view beside it of its own (and none closer) goes there on a double tap. */
export function deeperFrom(scene: string, part?: string): { to: Step[]; beside: Step[]; forPart: Step | null } {
  const d = DEEPER[scene] ?? { to: [] }, hit = part ? d.to.find((s) => s.part?.test(part)) ?? d.beside?.find((s) => s.part?.test(part)) ?? null : null;
  const seen = new Set<string>(), to: Step[] = [];
  for (const s of [...(hit && d.to.includes(hit) ? [hit] : []), ...d.to]) if (!seen.has(s.to)) { seen.add(s.to); to.push(s); }
  return { to, beside: (d.beside ?? []).filter((s) => !seen.has(s.to)), forPart: hit };
}
/** a length in metres, said in the unit that suits it */
export function sayLength(m: number): string {
  const units: [number, string][] = [[1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm'], [1e-10, 'Å']];
  for (const [u, n] of units) if (m >= u * 0.999) { const v = m / u; return `${v >= 10 ? Math.round(v) : +v.toPrecision(2)} ${n}`; }
  return `${(m / 1e-10).toPrecision(2)} Å`;
}
/** A scale bar: the longest 1, 2 or 5 × 10ⁿ metres that fits in `maxPx` CSS pixels, given the real metres per pixel. */
export function scaleBar(realPerPx: number, maxPx = 96): { px: number; label: string } {
  if (!(realPerPx > 0) || !isFinite(realPerPx)) return { px: 0, label: '' };
  const target = realPerPx * maxPx, p = Math.pow(10, Math.floor(Math.log10(target)));
  const len = [5, 2, 1].map((k) => k * p).find((l) => l <= target) ?? p;
  return { px: len / realPerPx, label: sayLength(len) };
}
/** How a scene's lengths relate to life: metres of the scene per real metre, and its own words for it. */
export function sceneScale(key: string): { perMetre: number; says: string } | null {
  const s = SCENE_SCALE[key];
  return s ? { perMetre: s.u / s.unit, says: s.says } : null;
}
