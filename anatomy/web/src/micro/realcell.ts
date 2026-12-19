import * as THREE from 'three';
import { box, merge, type MicroPart, type MicroScene } from './kit.ts';

/**
 * A slice of a real human cell: the interphase HeLa cell "jrc_hela-2" of OpenOrganelle (HHMI Janelia, COSEM / CellMap
 * project; CC BY 4.0), imaged almost whole by focused-ion-beam scanning electron microscopy at 4 nm and divided into its
 * organelles by trained networks (Xu et al. 2021 and Heinrich et al. 2021, Nature). pipeline/scans/openorganelle cuts
 * a slab 12 um long and 2.1 um thick from the middle of the nucleus outward and makes a surface of each organelle
 * class in it. In micrometres, then enlarged by one factor.
 */
const C = {
  /** metres of the scene per micrometre: 60,000 times life size */
  U: 0.06,
  /** the slab: long, thick; the height of the cell at its nuclear end and at its far end. measured: 12.0 and 2.1 um; 5.6 and 1.7 um (our measurement of the OpenOrganelle data set jrc_hela-2; https://doi.org/10.25378/janelia.13108343) */
  SLAB: [12, 2.1, 5.6, 1.7] as number[],
  /** the whole nucleus: long, wide, high; and the field that was imaged. measured: 21.7 by 13.7 by 4.8 um; 48 by 33 um, which the cell overlaps on three sides; two corners hold parts of neighbouring cells (our measurement of the same data set, at 64 nm) */
  NUCLEUS: [21.7, 13.7, 4.8, 48, 33] as number[],
  /** nuclear pores: on the whole nucleus, for each square micrometre of envelope, in the slab; one across. measured: 2,749; 4.9; 157; about 0.11 to 0.16 um as labelled (our measurement of the same data set; the textbook figure for a pore complex is about 0.12 um) */
  PORES: [2749, 4.9, 157, 0.12] as number[],
  /** nucleoli: large ones in this nucleus, and their share of its volume; dense chromatin's share. measured: 3 (of 27, 19 and 13 cubic um), 9%; 18% (our measurement of the same data set) */
  NUCLEOLI: [3, 0.09, 0.18] as number[],
  /** endoplasmic reticulum in the slab: share of the cytoplasm's volume, and its membrane area. measured: 8.8%; 235 square um in 52 cubic um of cytoplasm (our measurement of the same data set, at 16 nm) */
  ER: [0.088, 235, 52] as number[],
  /** Golgi apparatus: its volume in the slab, in the whole cell, and how far it is spread. measured: 2.0 and 7.1 cubic um; over 14 um, beneath and beside the nucleus (our measurement of the same data set) */
  GOLGI: [2.0, 7.1, 14] as number[],
  /** mitochondria: in the slab, in the whole field, their width, their share of the slab's cytoplasm. measured: 16 (8 of them cut by the faces of the slab); 421; 0.32 to 0.38 um; 5.2% (our measurement of the same data set) */
  MITO: [16, 421, 0.35, 0.052] as number[],
  /** number in the slab and usual width (the ball of equal volume) of endosomes, lysosomes, lipid droplets and vesicles. measured: 273 at 155 nm; 96 at 171 nm; 12 at 178 nm; 3,677 at 52 nm (our measurement of the same data set) */
  BAGS: [273, 155, 96, 171, 12, 178, 3677, 52] as number[],
  /** microtubules: their total length in the slab and their width. measured: 139 um in 195 labelled pieces; 23 nm across (our measurement of the same data set, at 8 nm; the textbook figure is 25 nm) */
  MT: [139, 23] as number[],
  /** added to the radius of every microtubule so that it can be seen (um). A drawing choice */
  MT_THICKER: 0.012,
  /** a centriole as labelled: long and across; the two centres apart. measured: 0.59 by about 0.4 um; 0.5 um (our measurement of the same data set) */
  CENTRIOLE: [0.59, 0.4, 0.5] as number[],
  /** ribosomes: in the whole slab, for each cubic micrometre of cytoplasm; in the small window where they are drawn: free, bound; the ball the data set draws for each. measured: 111,777; about 2,100; 355 and 378 (231 on the endoplasmic reticulum, 147 on the nuclear envelope); 23.5 nm (our measurement of the same data set, at 4 nm) */
  RIBO: [111777, 2100, 355, 378, 23.5] as number[],
  /** how far the overview of the whole nucleus is lifted above the slab (um). A drawing choice */
  LIFT: 8,
};

function realcell(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of a real cell needs its file of real data');
  const { U } = C, lift = 1.2;
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 1) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  const G = (name: string, dx: number, dy: number, dz?: number) => { const geometry = fin(scan.get(name)!.clone()); return { geometry, label: far(geometry, dx, dy, dz) }; };
  // microtubules: thinner than a pixel at their true width, so each is drawn a little thicker
  const mt = scan.get('microtubules')!.clone();
  { const p = mt.attributes.position, n = mt.attributes.normal, t = C.MT_THICKER; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t); }
  const mtG = fin(mt);
  // the overview: the whole nucleus and the larger mitochondria round it, lifted above the slab
  const up = (name: string) => fin(scan.get(name)!.clone().translate(0, C.LIFT, 0));
  const over = { nucleus: up('context_nucleus'), mito: up('context_mitochondria') };
  // where the slab was cut from, marked on the overview: the twelve edges of its box (drawn)
  const [a, b, c, r] = [C.SLAB[0] / 2, 3, C.SLAB[1] / 2, 0.06], edges: THREE.BufferGeometry[] = [];
  for (const y of [-b, b]) for (const z of [-c, c]) edges.push(box(-a, y - r, z - r, a, y + r, z + r));
  for (const x of [-a, a]) for (const z of [-c, c]) edges.push(box(x - r, -b, z - r, x + r, b, z + r));
  for (const x of [-a, a]) for (const y of [-b, b]) edges.push(box(x - r, y - r, -c, x + r, y + r, c));
  const frame = fin(merge(edges).translate(0, C.LIFT, 0));
  const nm = (v: number) => `${v} nm`, pct = (v: number) => `${Math.round(v * 1000) / 10}%`, k = (v: number) => v.toLocaleString('en');
  const parts: MicroPart[] = [
    { id: 'micro-rc-membrane', name: 'Plasma membrane', kind: `the cell is ${C.SLAB[2]} µm high here, ${C.SLAB[3]} µm at the far end of the slab`, cls: 'organ', color: [0.5, 0.4, 0.32], ...G('plasma_membrane', 0.6, 1, 0), open: true,
      clue: 'A double layer of phospholipid with proteins floating in it. It decides what enters and leaves, and carries the cell\'s receptors.',
      description: `A bilayer of phospholipids, about 4 to 5 nm thick (4.2 nm in the scene "Cell membrane"), with cholesterol and proteins: the fluid mosaic. Small nonpolar molecules (oxygen, carbon dioxide, steroids) cross it by simple diffusion; ions and larger polar molecules such as glucose need channels or carriers (facilitated diffusion, down a gradient) or pumps (active transport, against one, using ATP or another gradient). The sodium-potassium pump (3 Na out, 2 K in) sets up the gradients behind the resting potential. Shown: the real top and bottom of the cell along the slice. The underside is flat because the cell grew on a flat coverslip; the top carries ruffles and fingers. The slab is open at its four cut sides.` },
    { id: 'micro-rc-nucleus', name: 'Nucleus (nuclear envelope)', kind: `whole: ${C.NUCLEUS[0]} × ${C.NUCLEUS[1]} × ${C.NUCLEUS[2]} µm`, cls: 'organ', color: [0.34, 0.3, 0.6], ...G('nucleus', -0.3, 1, 0.4), open: true,
      clue: 'A double membrane that keeps the DNA apart from the cytoplasm, so that transcription happens inside and translation outside.',
      description: `Holds the cell's DNA, wrapped in a double membrane (the nuclear envelope) that is continuous with the rough ER. DNA is replicated and transcribed here; the RNA is processed (capped, tailed, spliced) before it leaves. Translation happens outside, in the cytoplasm. Prokaryotes have no nucleus, so in them the two are not separated. Shown: the real envelope where the slab cuts through the nucleus, open at the cut so that you can look in. The whole nucleus of this flat cell is a lens ${C.NUCLEUS[0]} by ${C.NUCLEUS[1]} µm across and only ${C.NUCLEUS[2]} µm high (see the overview above).` },
    { id: 'micro-rc-pore', name: 'Nuclear pores', kind: `${C.PORES[2]} here · ${k(C.PORES[0])} on the nucleus`, cls: 'organ', color: [0.6, 0.2, 0.5], ...G('nuclear_pores', 1, 0.2, 0.3),
      clue: 'Gateways through the double membrane: mRNA and ribosomal subunits go out through them, and proteins with the right signal come in.',
      description: `Large protein channels through the nuclear envelope. Small molecules pass freely; mRNA and ribosomal subunits are exported and proteins carrying a nuclear localization signal (histones, polymerases, transcription factors) are imported, with energy. Counted in this cell: ${k(C.PORES[0])} on the whole nucleus, about ${C.PORES[1]} for every square micrometre of envelope, each label about 0.11 to 0.16 µm across (the textbook pore complex is about ${C.PORES[3]} µm).` },
    { id: 'micro-rc-nucleolus', name: 'Nucleolus', kind: `${C.NUCLEOLI[0]} large ones · ${pct(C.NUCLEOLI[1])} of the nucleus`, cls: 'organ', color: [0.22, 0.14, 0.4], ...G('nucleolus', 0, 0.2, 1),
      clue: 'A dense region inside the nucleus, with no membrane of its own, where ribosomal RNA is made and the ribosome\'s subunits are assembled.',
      description: `A dense body inside the nucleus with no membrane. Ribosomal RNA is transcribed here and assembled with proteins into the two subunits of the ribosome, which leave through the pores. This nucleus has ${C.NUCLEOLI[0]} large nucleoli; all its nucleolar material together is ${pct(C.NUCLEOLI[1])} of its volume; the slab cuts through one of them. Cells that make a great deal of protein, and cancer cells such as this one, have large or several nucleoli.` },
    { id: 'micro-rc-chromatin', name: 'Chromatin (the dense part)', kind: `${pct(C.NUCLEOLI[2])} of the nucleus`, cls: 'organ', color: [0.36, 0.42, 0.62], ...G('chromatin', -1, -0.4, 0.6),
      clue: 'The DNA with the proteins it is wound on. Loosely packed stretches are being read; tightly packed ones are silent.',
      description: `DNA wound round histone proteins (nucleosomes, like beads on a string) and folded further. Loosely packed euchromatin is active; tightly packed heterochromatin is silent. Acetylating histones loosens it, methylating DNA silences it. It condenses into visible chromosomes only for division. Shown: only the dense, dark chromatin (${pct(C.NUCLEOLI[2])} of the nucleus), which lies as a layer just under the envelope and as a sponge through the interior; the pale, loosely packed rest seems to be mostly left out, although the label is meant for all chromatin. Its surface is drawn coarsely.` },
    { id: 'micro-rc-er', name: 'Endoplasmic reticulum', kind: `${pct(C.ER[0])} of the cytoplasm`, cls: 'organ', color: [0.6, 0.5, 0.14], ...G('er', 1, 0.3, 0.2),
      clue: 'One continuous maze of membrane sheets and tubes reaching from the envelope of the nucleus to the edge of the cell: where secreted and membrane proteins are made and folded, lipids are made, and calcium is stored.',
      description: `A single network of membrane continuous with the nuclear envelope. Where it is studded with ribosomes (rough ER) proteins that carry a signal sequence are threaded into it as they are made: those to be secreted, those of the membranes, those of lysosomes; inside they are folded, given disulfide bonds and their first sugars, and passed on to the Golgi. Where it has none (smooth ER) it makes phospholipids and steroids, breaks down drugs, and stores calcium (in muscle it is the sarcoplasmic reticulum). Shown: all the ER of the slab. It reaches every corner of the cytoplasm: ${C.ER[1]} µm² of membrane in ${C.ER[2]} µm³ of cytoplasm, though only ${pct(C.ER[0])} of the volume. The data do not tell rough from smooth; at this number of triangles its fine tubes, 60 to 100 nm wide, come out as ribbons.` },
    { id: 'micro-rc-ribo-bound', name: 'Ribosomes on membrane', kind: `${C.RIBO[3]} in one small window`, cls: 'organ', color: [0.6, 0.14, 0.16], ...G('ribosomes_bound', -1, 1, 1),
      clue: 'The machines of translation that sit on the outside of the membrane maze and of the nuclear envelope, feeding the chains they make straight through the membrane.',
      description: `Ribosomes attached to the ER and to the outer nuclear membrane: they make the proteins for export, for membranes and for lysosomes, pushing each chain into the ER as it grows. Each ribosome is RNA and protein in two subunits (40S and 60S, together 80S, in eukaryotes; 30S and 50S, 70S, in bacteria, a difference many antibiotics use). Shown: the ${C.RIBO[3]} found in one small window at the cut face, each as a small solid ${C.RIBO[4]} nm across at the place the data give (the data set marks each ribosome as a ball, not its shape). The whole slab holds about ${k(C.RIBO[0])} ribosomes: do not read the empty rest as free of them.` },
    { id: 'micro-rc-ribo-free', name: 'Free ribosomes', kind: `${C.RIBO[2]} in the same window`, cls: 'organ', color: [0.3, 0.3, 0.34], ...G('ribosomes_free', 1, -1, 1),
      clue: 'The same machines of translation loose in the cytosol: they make the proteins that stay in the cytoplasm or go to the nucleus and the mitochondria.',
      description: `Ribosomes not attached to a membrane. They make the proteins of the cytosol, the nucleus, the mitochondria and the peroxisomes. Free and bound ribosomes are the same particles: a ribosome goes to the ER only when the protein it has begun carries a signal sequence. Shown: the ${C.RIBO[2]} of one small window; free and bound together there are about ${k(C.RIBO[1])} ribosomes in every cubic micrometre of this cytoplasm.` },
    { id: 'micro-rc-golgi', name: 'Golgi apparatus', kind: `${C.GOLGI[1]} µm³ in the whole cell`, cls: 'organ', color: [0.18, 0.5, 0.22], ...G('golgi', 0.2, -1, 0.5),
      clue: 'A stack of flattened sacs that receives proteins from the ER, finishes their sugars, sorts them and ships them in vesicles.',
      description: `A stack of flattened sacs. Proteins and lipids arrive from the ER at one face (cis), are modified as they cross (sugars trimmed and added, phosphate tags put on) and are sorted at the other (trans) into vesicles: for secretion, for the plasma membrane, or for lysosomes. Shown: the real Golgi of the slab, ${C.GOLGI[0]} µm³ of it. In this cell it is not one neat stack but a ribbon of stacks spread over ${C.GOLGI[2]} µm, mostly in the hollow under the nucleus round the centrosome. Its separate sacs merge into lumps at this number of triangles.` },
    { id: 'micro-rc-vesicle', name: 'Transport vesicles', kind: `${k(C.BAGS[6])} here · ${nm(C.BAGS[7])} across`, cls: 'organ', color: [0.16, 0.18, 0.2], ...G('vesicles', -0.4, -1, 1),
      clue: 'Tiny membrane bubbles that bud from one compartment and fuse with the next, carrying cargo between the ER, the Golgi, the surface and the lysosomes.',
      description: `Small membrane spheres that carry proteins and lipids from one compartment to another: ER to Golgi, Golgi to the plasma membrane (secretion, exocytosis) or to lysosomes, and inward from the surface (endocytosis). Coat proteins shape them (clathrin at the surface and the far side of the Golgi) and matching SNARE proteins make each fuse with the right target. Shown: all ${k(C.BAGS[6])} of the slab, typically ${nm(C.BAGS[7])} across; they crowd round the Golgi.` },
    { id: 'micro-rc-mito', name: 'Mitochondria', kind: `${C.MITO[0]} here · about ${C.MITO[2]} µm wide`, cls: 'organ', color: [0.62, 0.22, 0.12], ...G('mitochondria', 1, 0.6, 0.5),
      clue: 'Two membranes, the inner one folded. The citric acid cycle runs inside and the electron transport chain in the inner membrane: most of the cell\'s ATP is made here.',
      description: `The site of aerobic respiration. The citric acid cycle and fatty acid oxidation run in the matrix; the electron transport chain in the folded inner membrane (cristae) pumps protons into the space between the membranes, and ATP synthase makes ATP as they flow back (chemiosmosis). Mitochondria have their own circular DNA and their own ribosomes, of the bacterial kind (called 70S in review books; in mammals they in fact sediment at 55S), and divide on their own: evidence that they began as engulfed bacteria. They are inherited from the mother. They also start apoptosis by releasing cytochrome c. Shown: the ${C.MITO[0]} of the slab (half of them cut by its faces), ${pct(C.MITO[3])} of its cytoplasm. Real ones are long, branching tubes only about ${C.MITO[2]} µm wide; the overview above shows the larger ones of the ${C.MITO[1]} labelled in the imaged block, most of them ringing the nucleus. Only the outer shape is in the data, not the cristae.` },
    { id: 'micro-rc-endosome', name: 'Endosomes', kind: `${C.BAGS[0]} here · ${nm(C.BAGS[1])} across`, cls: 'organ', color: [0.12, 0.48, 0.55], ...G('endosomes', 1, -0.5, 0.6),
      clue: 'Sorting stations for what the cell has swallowed: bags formed from the surface membrane, where receptors are sent back and cargo is sent on to be digested.',
      description: `Membrane compartments that receive what the cell takes in by endocytosis. In the early endosome the falling pH makes many receptors let go of their cargo: the receptors return to the surface (as the LDL receptor does) and the cargo passes to late endosomes and on to lysosomes. Shown: the ${C.BAGS[0]} of the slab, typically with the volume of a ball ${nm(C.BAGS[1])} across: more numerous than the lysosomes. Telling an endosome from a lysosome is a judgement the network makes from its look; treat the border between the two as uncertain.` },
    { id: 'micro-rc-lysosome', name: 'Lysosomes', kind: `${C.BAGS[2]} here · ${nm(C.BAGS[3])} across`, cls: 'organ', color: [0.5, 0.3, 0.12], ...G('lysosomes', -0.2, -1, 0.8),
      clue: 'Bags of digestive enzymes that work only in acid. They break down what the cell has engulfed and its own worn-out parts.',
      description: `Membrane bags of hydrolytic enzymes that work at about pH 5, kept acid by a proton pump. They digest material taken in by endocytosis and phagocytosis, and the cell's own worn-out organelles (autophagy). A missing enzyme lets its substrate pile up: the lysosomal storage diseases (Tay-Sachs). Shown: the ${C.BAGS[2]} of the slab, typically with the volume of a ball ${nm(C.BAGS[3])} across (the largest about 450 nm).` },
    { id: 'micro-rc-droplet', name: 'Lipid droplets', kind: `${C.BAGS[4]} here · ${nm(C.BAGS[5])} across`, cls: 'organ', color: [0.62, 0.42, 0.5], ...G('lipid_droplets', 0.3, 0.3, 1),
      clue: 'Stores of fat inside the cell: a core of triglyceride and cholesterol ester wrapped in a single layer of phospholipid, not a double one.',
      description: `Drops of stored fat (triglycerides and cholesterol esters) that bud from the ER, coated by a single layer of phospholipid, since the fat inside is not water: the only organelle bounded by a monolayer. Most cells have a few; a fat cell is nearly all one droplet. Shown: the ${C.BAGS[4]} of the slab, typically ${nm(C.BAGS[5])} across.` },
    { id: 'micro-rc-mt', name: 'Microtubules', kind: `${C.MT[0]} µm of them here · ${nm(C.MT[1])} across`, cls: 'organ', color: [0.62, 0.36, 0.08], geometry: mtG, label: far(mtG, 1, 0.2, 0.3),
      clue: 'Hollow rods of tubulin growing out from the centrosome. Motor proteins carry cargo along them, they form the spindle, and they are the core of cilia and flagella.',
      description: `Hollow tubes of tubulin that grow out from the centrosome. Kinesin carries cargo along them towards their far (plus) ends and dynein back towards the centre; they form the mitotic spindle; nine doublets round two singles are the core of the motile cilia and flagella of eukaryotes (a bacterial flagellum is built differently). Drugs that stop them growing or shrinking (colchicine, vinblastine, taxol) stop cell division. Shown: the real courses of the microtubules of the slab, ${C.MT[0]} µm in all, running mostly outward from the centre of the cell. They measure ${nm(C.MT[1])} across in the data and are drawn ${Math.round(C.MT_THICKER * 2000)} nm wider so that they can be seen. The network breaks them into pieces, so their ends here are not all real ends.` },
    { id: 'micro-rc-centrosome', name: 'Centrosome (centrioles)', kind: `each ${C.CENTRIOLE[0]} by about ${C.CENTRIOLE[1]} µm as labelled`, cls: 'organ', color: [0.2, 0.55, 0.2], ...G('centrosome', -0.3, 1, 1),
      clue: 'Two short cylinders at right angles: the organizing centre from which the microtubules grow. It doubles before division and its halves become the poles of the spindle.',
      description: `A pair of centrioles, each a cylinder of nine triplets of microtubules, at right angles to each other: the cell's microtubule organizing centre. It is copied in S phase; in mitosis the two centrosomes move apart and the spindle forms between them. Shown: the two real centrioles of this cell, ${C.CENTRIOLE[2]} µm apart, lying under the nucleus in the middle of the Golgi; the nine triplets are too fine for the surface made here.` },
    { id: 'micro-rc-whole-nucleus', name: 'Overview: the whole nucleus', kind: `lifted ${C.LIFT} µm above the slab`, cls: 'organ', color: [0.3, 0.28, 0.52], geometry: over.nucleus, label: far(over.nucleus, -0.5, 1, 0.5),
      description: `The whole nucleus of the same cell at coarse detail, lifted straight up out of the way: a flattened lens ${C.NUCLEUS[0]} by ${C.NUCLEUS[1]} by ${C.NUCLEUS[2]} µm, slightly hollowed underneath where the Golgi and centrosome sit. Turn the scene to see it from above. The frame shows where the slab below was cut from: from the middle of the nucleus outward.` },
    { id: 'micro-rc-whole-mito', name: 'Overview: mitochondria of the imaged block', kind: `${C.MITO[1]} in the imaged field`, cls: 'organ', color: [0.55, 0.2, 0.14], geometry: over.mito, label: far(over.mito, 1, 0.5, 0.5),
      description: `The larger mitochondria of the whole imaged field (the small pieces are left out), lifted with the nucleus. They form a ring of long, branching tubes round the nucleus and thin out toward the edge of the cell; the largest is a network tens of micrometres long. The field imaged was ${C.NUCLEUS[3]} by ${C.NUCLEUS[4]} µm and the cell, spread flat on its coverslip, reaches the border of the block on at least three sides as a sheet about 1 µm thick; two corners of the block hold parts of two neighbouring cells, and some of the mitochondria shown here are theirs.` },
    { id: 'micro-rc-frame', name: 'Where the slab was cut (marker)', kind: 'drawn', cls: 'organ', color: [0.6, 0.6, 0.6], geometry: frame, label: far(frame, 1, 1, 1),
      description: `A drawn frame, not data: the outline of the slab below, ${C.SLAB[0]} µm long and ${C.SLAB[1]} µm thick, in its place in the overview.` },
  ];
  const facts = [
    `Scale: ${k(Math.round(U * 1e6))} times life size. Below: a slab ${C.SLAB[0]} µm long and ${C.SLAB[1]} µm thick, cut from the middle of the nucleus (left) out to where the cell thins (right), with most of what the data mark in it. Above: the whole nucleus and the mitochondria round it, lifted ${C.LIFT} µm, with a frame where the slab was.`,
    'Real: one human cell, frozen, embedded and imaged almost whole by an electron microscope that mills away a few nanometres at a time (4 nm detail), from the open atlas OpenOrganelle. Every surface here was made from the regions marked in those images; nothing is modelled by hand except the frame.',
    'With these caveats: the regions were marked by trained software, not drawn by people, and it makes mistakes (some endosomes and lysosomes are surely swapped; microtubules are broken into pieces). To be drawn on a phone the surfaces are thinned, so fine tubes of ER and the sacs of the Golgi lose their shape. Ribosomes are shown in one small window only, and microtubules are drawn thicker.',
    'It is a HeLa cell: a human cancer cell line, here grown on a flat sapphire coverslip. So it is flat and wide (under 6 µm high and about as wide as the 48 µm that were imaged) where a cell in tissue is rounder, and it has a large nucleus with several nucleoli. The textbook picture of a round cell is in the scene "Cell".',
    'Not in the data, so not shown: peroxisomes, actin and intermediate filaments, the cristae inside the mitochondria, which ER is rough and which smooth, and the loosely packed chromatin.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'realcell', title: 'A real cell: a slice of a human cell', view: [0.12, 0.12, 1], first: 'Endoplasmic reticulum', wide: 1.05, build: realcell,
  names: ["Plasma membrane", "Nucleus (nuclear envelope)", "Nuclear pores", "Nucleolus", "Chromatin (the dense part)", "Endoplasmic reticulum", "Ribosomes on membrane", "Free ribosomes", "Golgi apparatus", "Transport vesicles", "Mitochondria", "Endosomes", "Lysosomes", "Lipid droplets", "Microtubules", "Centrosome (centrioles)", "Overview: the whole nucleus", "Overview: mitochondria of the imaged block", "Where the slab was cut (marker)"],
  of: () => false,
  blurb: 'A slab cut from a real human cell imaged by electron microscopy: nucleus, pores, nucleolus, the maze of the ER, Golgi, mitochondria, endosomes, lysosomes, vesicles, microtubules and centrioles where they really lie.',
};
