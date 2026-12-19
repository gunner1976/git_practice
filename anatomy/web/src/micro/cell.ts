import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, coil as coilIn, type MicroPart, type MicroScene, type Motion, type Vec3, type Key } from './kit.ts';

/**
 * A cell and its organelles. In micrometres, then enlarged by one factor. "reference": the usual value of cell
 * biology texts (see the README for which were checked against a source).
 */
const E = {
  /** metres of the scene per micrometre: 6000 times life size */
  U: 6e-3,
  /** the cell, across. measured: HeLa about 20 um diameter when confluent (about 40 um when spread thin); volume 500-4000 um3 (Milo and Phillips, Cell Biology by the Numbers: How big is a human cell; https://book.bionumbers.org/how-big-is-a-human-cell/) */
  CELL: 20,
  /** nucleus, nucleolus, a nuclear pore. measured: nucleus 7.5 um, range 5-10 um; nucleoli 0.5-5.0 um; nuclear pore complex outer diameter about 120 nm (BioNumbers 100440 (nucleus, Roskams and Rodgers LabRef); BioNumbers 107498 (nucleoli); Hoelz, Glavy and Beck 2016 Nat Struct Mol Biol (PMC5156573); https://bionumbers.hms.harvard.edu/bionumber.aspx?id=100440). Nucleolus range seen only in a search-result snippet of BioNumbers 107498 (generic eukaryote, wide range) */
  NUCLEUS: 6, NUCLEOLUS: 1.5, PORE: 0.12,
  /** mitochondrion: width and length. measured: length roughly 2 um, diameter roughly 1 um (textbook depiction); other texts 0.5-1 um wide, 1-5 um long (Milo and Phillips, Cell Biology by the Numbers: How big are mitochondria; https://book.bionumbers.org/how-big-are-mitochondria/). Width 0.6 is below the 1 um in this source but inside the 0.5-1 um width given by Open University OpenLearn and a PMC review (those two seen as search snippets only) */
  MITO: [0.6, 2.0] as [number, number],
  /** lysosome and peroxisome. measured: lysosome about 0.5 um; peroxisome 0.5 um (histology text), most peroxisomes 0.1-0.2 um (review) (Jennings and Premanandan, Veterinary Histology 1.7 Degradation Organelles (LibreTexts); BioNumbers 113108 (Michels et al.); https://med.libretexts.org/Bookshelves/Veterinary_Medicine/Veterinary_Histology_(Jennings_and_Premanandan)/01%3A_The_Cell/1.07%3A_Degradation_Organelles). NIGMS gives lysosomes 50-3000 nm (snippet) */
  LYSOSOME: 0.5, PEROXISOME: 0.3,
  /** Golgi: a stack of about five cisternae about 1 um across. measured: 4-8 cisternae per stack in mammalian cells; tomogram of about 1 x 1 x 4 um holds two stacks of seven cisternae (Ladinsky et al. 1999 J Cell Biol (PMC2150572); cisternae count from NCBI Bookshelf NBK6268 (snippet); https://pmc.ncbi.nlm.nih.gov/articles/PMC2150572/). Animal: rat (NRK kidney cell line) */
  GOLGI: 1.2,
  /** ribosome. measured: eukaryotic ribosomes 25-30 nm in diameter (prokaryotic 20 nm) (Martin-Villanueva et al. 2024 Biomolecules (PMC11274626); https://pmc.ncbi.nlm.nih.gov/articles/PMC11274626/). StatPearls NBK563126 gives the same 25-30 nm (snippet) */
  RIBOSOME: 0.03,
  /** centriole: width and length. measured: diameter about 200-220 nm; length 150 nm (fly embryo) to 500 nm (human somatic cells) (J Cell Biol 2018;217:823, Building the right centriole for each cell type; https://rupress.org/jcb/article/217/3/823/39074/Building-the-right-centriole-for-each-cell-type). Figures seen in the search-result snippet of this page, page itself not opened */
  CENTRIOLE: [0.2, 0.5] as [number, number],
  /** microtubule and actin filament, across. measured: microtubules 20-25 nm; actin microfilaments 5-7 nm (SynapseWeb (Harris lab, Univ. Texas): Relative sizes of cellular ultrastructural elements; https://synapseweb.clm.utexas.edu/8-how-small-it) */
  MT: 0.025, ACTIN: 0.007,
};

function cell() {
  const { U } = E, rand = rng(77), R = E.CELL / 2, NR = E.NUCLEUS / 2;
  const coil = (start: THREE.Vector3, dir: THREE.Vector3, centre: THREE.Vector3, radius: number, length: number, exit: THREE.Vector3, sep: number, avoid: [THREE.Vector3, number][], step: number) => coilIn(rand, start, dir, centre, radius, length, exit, sep, avoid, step);
  const N = V(-1.2, 0.4, -0.5);                                           // the nucleus, a little off centre
  // membrane and nuclear envelope: each with the quarter towards the viewer left out
  const membrane = new THREE.SphereGeometry(R, 48, 32, Math.PI * 0.75, Math.PI * 1.5);
  const envelope = new THREE.SphereGeometry(NR, 32, 22, Math.PI * 0.75, Math.PI * 1.5).translate(N.x, N.y, N.z);
  const hidden = (p: THREE.Vector3, c: THREE.Vector3) => { const a = Math.atan2(p.z - c.z, -(p.x - c.x)); const t = (a + Math.PI * 2) % (Math.PI * 2); return !(t > Math.PI * 0.25 && t < Math.PI * 0.75); };   // behind a wall that is drawn
  const pores: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 160; k++) { const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), p = N.clone().addScaledVector(d, NR); if (hidden(p, N)) pores.push(blob(E.PORE / 2, E.PORE / 2, E.PORE / 2, p.x, p.y, p.z, 6)); }
  const nucleolus = blob(E.NUCLEOLUS / 2, E.NUCLEOLUS / 2, E.NUCLEOLUS / 2, N.x + 0.5, N.y - 0.3, N.z + 0.4, 14);
  const chromatin: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) { const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), s = N.clone().addScaledVector(d, NR * 0.75); chromatin.push(tube(coil(s, d.clone().negate(), N, NR * 0.86, 9, N.clone().addScaledVector(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), NR * 0.7), 0.25, [[V(N.x + 0.5, N.y - 0.3, N.z + 0.4), 0.9]], 0.22), 0.045, 4, 1)); }
  // rough ER: curved sheets round the far side of the nucleus, studded with ribosomes
  const rer: THREE.BufferGeometry[] = [], ribo: THREE.BufferGeometry[] = [], dot = blob(E.RIBOSOME * 0.8, E.RIBOSOME * 0.8, E.RIBOSOME * 0.8, 0, 0, 0, 4);
  for (let k = 0; k < 5; k++) {
    const r = NR + 0.35 + k * 0.32;
    rer.push(new THREE.SphereGeometry(r, 28, 12, Math.PI * (1.1 + 0.04 * k), Math.PI * (0.95 - 0.05 * k), 0.75 + 0.05 * k, 1.6 - 0.1 * k).translate(N.x, N.y, N.z));
    for (let j = 0; j < 360; j++) { const ph = Math.PI * (1.1 + 0.04 * k) + rand() * Math.PI * (0.95 - 0.05 * k), th = 0.75 + 0.05 * k + rand() * (1.6 - 0.1 * k), s = rand() < 0.5 ? 1 : -1; const d = V(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)); ribo.push(dot.clone().translate(N.x + d.x * (r + s * 0.03), N.y + d.y * (r + s * 0.03), N.z + d.z * (r + s * 0.03))); }
  }
  // smooth ER: a tangle of tubes
  const serC = V(3.6, -4.2, -2.6), ser = tube(coil(serC.clone().add(V(-1.4, 0.6, 0)), V(1, 0.2, 0.3), serC, 2.1, 46, serC.clone().add(V(1.2, -1, 0.4)), 0.42, [], 0.3), 0.07, 5, 1);
  // Golgi: five curved cisternae, vesicles budding from its far face
  const G = V(2.9, 2.4, -1.6), golgi: THREE.BufferGeometry[] = [], vesicles: THREE.BufferGeometry[] = [], gq = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0.75, 0.6, 0.25).normalize());
  for (let k = 0; k < 5; k++) { const w = E.GOLGI / 2 * (1 - 0.06 * Math.abs(k - 2)), pts: THREE.Vector2[] = []; for (let j = 0; j <= 10; j++) { const x = (j / 10) * w; pts.push(new THREE.Vector2(Math.max(1e-3, x), 0.35 * x * x + 0.03)); } for (let j = 10; j >= 0; j--) { const x = (j / 10) * w; pts.push(new THREE.Vector2(Math.max(1e-3, x), 0.35 * x * x - 0.03)); } golgi.push(new THREE.LatheGeometry(pts, 20).translate(0, (k - 2) * 0.13, 0).applyQuaternion(gq).translate(G.x, G.y, G.z)); }
  for (let k = 0; k < 14; k++) { const d = V(0.75, 0.6, 0.25).normalize().multiplyScalar(0.5 + rand() * 1.6).add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(1.0)); vesicles.push(blob(0.05, 0.05, 0.05, G.x + d.x, G.y + d.y, G.z + d.z, 6)); }
  // mitochondria, lysosomes, peroxisomes: scattered through the cytoplasm, clear of the nucleus
  const free = (rad: number) => { for (;;) { const p = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(2 * R); if (p.length() < R - rad - 0.4 && p.distanceTo(N) > NR + 1.9 + rad && p.distanceTo(G) > 1.3 && p.distanceTo(serC) > 2.4) return p; } };
  const mito: THREE.BufferGeometry[] = [], lyso: THREE.BufferGeometry[] = [], pero: THREE.BufferGeometry[] = [];
  let mitoAt = V(0, 0, 0), lysoAt = V(0, 0, 0), peroAt = V(0, 0, 0);
  for (let k = 0; k < 26; k++) { const p = free(1), len = E.MITO[1] * (0.7 + rand() * 0.8); mito.push(new THREE.CapsuleGeometry(E.MITO[0] / 2, len - E.MITO[0], 3, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize())).translate(p.x, p.y, p.z)); if (p.z > mitoAt.z && !hidden(p, V(0, 0, 0))) mitoAt = p; }
  for (let k = 0; k < 18; k++) { const p = free(0.3); lyso.push(blob(E.LYSOSOME / 2, E.LYSOSOME / 2, E.LYSOSOME / 2, p.x, p.y, p.z, 8)); if (p.z > lysoAt.z && !hidden(p, V(0, 0, 0))) lysoAt = p; }
  for (let k = 0; k < 14; k++) { const p = free(0.2); pero.push(blob(E.PEROXISOME / 2, E.PEROXISOME / 2, E.PEROXISOME / 2, p.x, p.y, p.z, 8)); if (p.z > peroAt.z && !hidden(p, V(0, 0, 0))) peroAt = p; }
  // the centrosome: two centrioles at right angles, microtubules radiating from it; actin under the membrane
  const Cn = V(1.5, 1.0, 2.2), cw = E.CENTRIOLE[0] / 2, cl = E.CENTRIOLE[1];
  const centro = [new THREE.CylinderGeometry(cw, cw, cl, 9, 1, true).translate(Cn.x, Cn.y, Cn.z), new THREE.CylinderGeometry(cw, cw, cl, 9, 1, true).rotateZ(Math.PI / 2).translate(Cn.x + 0.35, Cn.y - 0.1, Cn.z)];
  const mts: THREE.BufferGeometry[] = [], actin: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 46; k++) { const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(); let len = 0.5; while (Cn.clone().addScaledVector(d, len + 0.2).length() < R - 0.15 && len < 2 * R) len += 0.2; const e = Cn.clone().addScaledVector(d, len); if (e.clone().sub(N).length() > NR + 0.2 || d.dot(N.clone().sub(Cn).normalize()) < 0.8) mts.push(stick(Cn, e, E.MT / 2, 4)); }
  for (let k = 0; k < 150; k++) { const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), t = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(d).normalize(), p = d.clone().multiplyScalar(R - 0.12); if (hidden(p, V(0, 0, 0))) actin.push(stick(p.clone().addScaledVector(t, -0.9), p.clone().addScaledVector(t, 0.9), 0.012, 3)); }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-cell-membrane', name: 'Plasma membrane', kind: `the cell is ${um(E.CELL)} across`, cls: 'organ', color: [0.55, 0.4, 0.3], geometry: fin(membrane), open: true, label: at(V(-R * 0.72, R * 0.5, R * 0.45)),
      clue: 'A double layer of phospholipid with proteins floating in it. It decides what enters and leaves, and carries the cell\'s receptors.',
      description: 'A bilayer of phospholipids, about 4 to 5 nm thick (4.2 nm in the scene "Cell membrane"), with cholesterol and proteins: the fluid mosaic. Small nonpolar molecules (oxygen, carbon dioxide, steroids) cross it by simple diffusion; ions and larger polar molecules such as glucose need channels or carriers (facilitated diffusion, down a gradient) or pumps (active transport, against one, using ATP or another gradient). The sodium-potassium pump (3 Na out, 2 K in) sets up the gradients behind the resting potential. Drawn with a quarter cut away.' },
    { id: 'micro-cell-nucleus', name: 'Nucleus (nuclear envelope)', kind: `${um(E.NUCLEUS)} across`, cls: 'organ', color: [0.32, 0.26, 0.58], geometry: fin(envelope), open: true, label: at(N.clone().add(V(-NR * 0.7, NR * 0.5, NR * 0.45))),
      clue: 'A double membrane that keeps the DNA apart from the cytoplasm, so that transcription happens inside and translation outside.',
      description: 'Holds the cell\'s DNA, wrapped in a double membrane (the nuclear envelope) that is continuous with the rough ER. DNA is replicated and transcribed here; the RNA is processed (capped, tailed, spliced) before it leaves. Translation happens outside, in the cytoplasm. Prokaryotes have no nucleus, so in them the two are not separated.' },
    { id: 'micro-cell-pore', name: 'Nuclear pores', kind: `${E.PORE * 1000} nm across`, cls: 'tendon', color: [0.15, 0.1, 0.3], geometry: fin(merge(pores)), label: at(N.clone().add(V(-NR * 0.3, NR * 0.9, -NR * 0.3))),
      clue: 'Gateways through the double membrane: mRNA and ribosomal subunits go out through them, and proteins with the right signal come in.',
      description: 'Large protein channels through the nuclear envelope, a few thousand per nucleus. Small molecules pass freely; mRNA and ribosomal subunits are exported and proteins carrying a nuclear localization signal (histones, polymerases, transcription factors) are imported, with energy.' },
    { id: 'micro-cell-nucleolus', name: 'Nucleolus', kind: `${um(E.NUCLEOLUS)} across`, cls: 'organ', color: [0.2, 0.12, 0.35], geometry: fin(nucleolus), label: at(V(N.x + 0.5, N.y - 0.3, N.z + 0.4 + E.NUCLEOLUS / 2)),
      clue: 'A dense region inside the nucleus, with no membrane of its own, where ribosomal RNA is made and the ribosome\'s subunits are assembled.',
      description: 'A dense body inside the nucleus with no membrane. Ribosomal RNA is transcribed here and assembled with proteins into the two subunits of the ribosome, which leave through the pores.' },
    { id: 'micro-cell-chromatin', name: 'Chromatin', kind: 'DNA and histones', cls: 'vein', color: [0.4, 0.45, 0.8], geometry: fin(merge(chromatin)), label: at(N.clone().add(V(-0.6, 0.9, 1.2))),
      clue: 'The DNA with the proteins it is wound on. Loosely packed stretches are being read; tightly packed ones are silent.',
      description: 'DNA wound round histone proteins (nucleosomes, like beads on a string) and folded further. Loosely packed euchromatin is active; tightly packed heterochromatin is silent. Acetylating histones loosens it, methylating DNA silences it. It condenses into visible chromosomes only for division. (A few strands are drawn; two metres of DNA are in there.)' },
    { id: 'micro-cell-rer', name: 'Rough endoplasmic reticulum', kind: 'sheets of membrane', cls: 'organ', color: [0.25, 0.45, 0.6], geometry: fin(merge(rer)), open: true, label: at(N.clone().add(V(-(NR + 1.3) * 0.5, (NR + 1.3) * 0.2, -(NR + 1.3) * 0.84))),
      clue: 'Flattened sacs of membrane studded with ribosomes. Proteins bound for secretion, for membranes or for lysosomes are made into it and folded there.',
      description: 'Sheets of membrane continuous with the nuclear envelope, studded with ribosomes. Proteins that carry a signal sequence are threaded into it as they are made: those to be secreted, those of the membranes, those of lysosomes. Inside they are folded, given disulfide bonds and their first sugars, and passed on to the Golgi. Abundant in cells that secrete protein (plasma cells, pancreatic acinar cells).' },
    { id: 'micro-cell-ribosome', name: 'Ribosomes', kind: `${E.RIBOSOME * 1000} nm`, cls: 'tendon', color: [0.75, 0.2, 0.2], geometry: fin(merge(ribo)), label: at(N.clone().add(V(-(NR + 0.4) * 0.72, (NR + 0.4) * 0.1, -(NR + 0.4) * 0.68))),
      clue: 'The machines of translation: RNA and protein, in a large and a small subunit, reading mRNA and joining amino acids. They have no membrane.',
      description: 'Where proteins are made: mRNA is read three bases at a time and tRNAs bring the amino acids. Each is made of rRNA and protein in two subunits (40S and 60S, together 80S, in eukaryotes; 30S and 50S, 70S, in bacteria, a difference many antibiotics use). Those on the rough ER make proteins for export, for membranes and for lysosomes; free ones in the cytoplasm make the proteins of the cytoplasm itself and those sent on to the nucleus, the mitochondria and the peroxisomes.' },
    { id: 'micro-cell-ser', name: 'Smooth endoplasmic reticulum', kind: 'tubes of membrane', cls: 'organ', color: [0.2, 0.6, 0.55], geometry: fin(ser), label: at(serC.clone().add(V(0, 0.4, 2.0))),
      clue: 'A network of membrane tubes with no ribosomes. It makes lipids and steroids, detoxifies drugs, and in muscle stores calcium.',
      description: 'A network of membrane tubes without ribosomes. It makes phospholipids and steroids, breaks down drugs and poisons (abundant in liver cells, and it grows with use), and stores calcium (in muscle it is the sarcoplasmic reticulum).' },
    { id: 'micro-cell-golgi', name: 'Golgi apparatus', kind: `stack about ${um(E.GOLGI)} across`, cls: 'organ', color: [0.8, 0.55, 0.15], geometry: fin(merge([...golgi, ...vesicles])), label: at(G.clone().add(V(0, 0.4, 0.6))),
      clue: 'A stack of flattened sacs that receives proteins from the ER, finishes their sugars, sorts them and ships them in vesicles.',
      description: 'A stack of flattened sacs. Proteins and lipids arrive from the ER at one face (cis), are modified as they cross (sugars trimmed and added, phosphate tags put on) and are sorted at the other (trans) into vesicles: for secretion, for the plasma membrane, or for lysosomes.' },
    { id: 'micro-cell-mito', name: 'Mitochondria', kind: `${um(E.MITO[0])} by about ${um(E.MITO[1])}`, cls: 'organ', color: [0.75, 0.3, 0.1], geometry: fin(merge(mito)), label: at(mitoAt),
      clue: 'Two membranes, the inner one folded. The citric acid cycle runs inside and the electron transport chain in the inner membrane: most of the cell\'s ATP is made here.',
      description: 'The site of aerobic respiration. The citric acid cycle and fatty acid oxidation run in the matrix; the electron transport chain in the folded inner membrane (cristae) pumps protons into the space between the membranes, and ATP synthase makes ATP as they flow back (chemiosmosis). Mitochondria have their own circular DNA and their own ribosomes, of the bacterial kind (called 70S in review books; in mammals they in fact sediment at 55S), and divide on their own: evidence that they began as engulfed bacteria. They are inherited from the mother. They also start apoptosis by releasing cytochrome c.' },
    { id: 'micro-cell-lysosome', name: 'Lysosomes', kind: `${um(E.LYSOSOME)}`, cls: 'organ', color: [0.55, 0.2, 0.55], geometry: fin(merge(lyso)), label: at(lysoAt),
      clue: 'Bags of digestive enzymes that work only in acid. They break down what the cell has engulfed and its own worn-out parts.',
      description: 'Membrane bags of hydrolytic enzymes that work at about pH 5, kept acid by a proton pump. They digest material taken in by endocytosis and phagocytosis, and the cell\'s own worn-out organelles (autophagy). A missing enzyme lets its substrate pile up: the lysosomal storage diseases (Tay-Sachs).' },
    { id: 'micro-cell-peroxisome', name: 'Peroxisomes', kind: `${um(E.PEROXISOME)}`, cls: 'organ', color: [0.3, 0.6, 0.25], geometry: fin(merge(pero)), label: at(peroAt),
      clue: 'Small bags that break down very long fatty acids and make hydrogen peroxide as they do, which their own catalase then destroys.',
      description: 'Small organelles that oxidize very long chain fatty acids and some toxins. The reactions make hydrogen peroxide, which the catalase they contain breaks down to water and oxygen.' },
    { id: 'micro-cell-centrosome', name: 'Centrosome (centrioles)', kind: `each ${um(E.CENTRIOLE[0])} by ${um(E.CENTRIOLE[1])}`, cls: 'tendon', color: [0.85, 0.75, 0.2], geometry: fin(merge(centro)), label: at(Cn.clone().add(V(0, cl / 2, 0))),
      clue: 'Two short cylinders at right angles: the organizing centre from which the microtubules grow. It doubles before division and its halves become the poles of the spindle.',
      description: 'A pair of centrioles, each a cylinder of nine triplets of microtubules, at right angles to each other: the cell\'s microtubule organizing centre. It is copied in S phase; in mitosis the two centrosomes move apart and the spindle forms between them.' },
    { id: 'micro-cell-mt', name: 'Microtubules', kind: `${E.MT * 1000} nm across`, cls: 'ligament', color: [0.3, 0.7, 0.75], geometry: fin(merge(mts)), label: at(Cn.clone().add(V(1.6, 1.4, 1.2))),
      clue: 'Hollow rods of tubulin growing out from the centrosome. Motor proteins carry cargo along them, they form the spindle, and they are the core of cilia and flagella.',
      description: 'Hollow tubes of tubulin that grow out from the centrosome. Kinesin carries cargo along them towards their far (plus) ends and dynein back towards the centre; they form the mitotic spindle; nine doublets round two singles are the core of the motile cilia and flagella of eukaryotes (a bacterial flagellum is built differently). Drugs that stop them growing or shrinking (colchicine, vinblastine, taxol) stop cell division.' },
    { id: 'micro-cell-actin', name: 'Actin filaments', kind: `${E.ACTIN * 1000} nm across`, cls: 'ligament', color: [0.8, 0.35, 0.3], geometry: fin(merge(actin)), label: at(V(R * 0.45, -R * 0.78, -R * 0.4)),
      clue: 'The thinnest fibres of the cytoskeleton, mostly just under the membrane. They give the cell its shape, let it crawl, and pinch it in two at division.',
      description: 'Microfilaments: the thinnest of the three kinds of cytoskeletal fibre (the third, intermediate filaments such as keratin, is not drawn). Concentrated under the plasma membrane, they shape the cell and its microvilli, drive crawling and phagocytosis, and with myosin form the ring that pinches a dividing cell in two (cytokinesis).' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. The cell is ${E.CELL} µm across, its nucleus ${E.NUCLEUS} µm, a mitochondrion ${E.MITO[0]} by ${E.MITO[1]} µm, a ribosome ${E.RIBOSOME * 1000} nm.`,
    'A generic animal cell: no real cell has every organelle in these proportions. Numbers are thinned out so that each kind can be seen: a liver cell has a thousand or more mitochondria and millions of ribosomes.',
    'Simplified: membranes have no thickness; the inside of the mitochondria (cristae) is not drawn; intermediate filaments and free ribosomes are left out.',
  ];
  return { parts, facts };
}

/**
 * The secretory pathway, as motion: a diagram of the route of a protein that the cell exports, drawn on this scene's
 * organelles. The route and its order are the textbook's; the times are measured ones, given below.
 */
const J = {
  /** the share of a cargo protein that leaves the ER for the Golgi, and the Golgi for the plasma membrane, in each minute. measured: rate constants of 2.8% a minute and 3.0% a minute for a viral membrane protein tagged with GFP (VSVG-GFP), followed in single living COS cells; the carriers from the Golgi lived 3.8 minutes on average and moved along microtubules (Hirschberg, Miller, Ellenberg, Presley, Siggia, Phair and Lippincott-Schwartz 1998, J Cell Biol 143:1485; https://pmc.ncbi.nlm.nih.gov/articles/PMC2132993/). Abstract read. Animal: monkey kidney cells in culture */
  RATE: [0.028, 0.03] as [number, number], CARRIER_MIN: 3.8,
  /** the mean time a molecule waits in each compartment, minutes: our arithmetic, one over the rate constant */
  get WAIT() { return this.RATE.map((r) => 1 / r) as [number, number]; },
  /** the speed of kinesin-1 on a microtubule, micrometres a second. measured: 0.814 for single molecules in the laboratory (BioNumbers 105241, after Schnitzer, Visscher and Block 2000, Nat Cell Biol 2:718; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=105241). Seen in a search-result snippet, page not opened */
  KINESIN: 0.8,
  /** the moving vesicles are drawn as balls of this radius, micrometres; a transport vesicle is about 0.05 to 0.1 across, so they are several times too large */
  BALL_DRAWN: 0.3,
};
function secretion(): Motion {
  const N: Vec3 = [-1.2, 0.4, -0.5], G: Vec3 = [2.9, 2.4, -1.6], d: Vec3 = [0.741, 0.593, 0.247];
  const along = (s: number, lift = 0): Vec3 => [G[0] + d[0] * s, G[1] + d[1] * s + lift, G[2] + d[2] * s];
  /** the rough ER where it comes round the side of the nucleus toward the Golgi; where the line from the Golgi meets the membrane (our arithmetic from this scene's sizes) */
  const er: Vec3 = [2.6, 0.5, -1.7], out = 6.5;
  const hot: Vec3 = [1, 0.9, 0.3], glow = (part: string, a: number, b: number): { kind: 'keys'; part: string; glow: number; keys: Key[] } => ({ kind: 'keys', part, glow: 0.6, keys: [{ at: Math.max(0, a - 0.04), color: hot, tint: 0 }, { at: a + 0.02, color: hot, tint: 0.45 }, { at: b - 0.02, color: hot, tint: 0.45 }, { at: Math.min(1, b + 0.04), color: hot, tint: 0 }] });
  const near: [Vec3, Vec3] = [[0.8, -0.6, -3.5], [9, 7.6, 1.5]];
  /** the way to the membrane lies behind the wall that is left standing: it is seen through the opening from the other side */
  const way: [Vec3, Vec3] = [[1.5, 1, -3], [9.6, 8.6, 2]], through: Vec3 = [-1, 0.3, 1];
  const [w1, w2] = J.WAIT, total = Math.round(w1 + w2);
  return {
    kind: 'schematic', seconds: (w1 + w2) * 60, shown: 24, loop: true, span: 'From the rough ER to the outside of the cell', uneven: true,
    units: { per: E.U, origin: [0, 1.2, 0] },
    note: `A diagram of the secretory pathway, drawn on this scene's organelles: the order of the stations is the textbook's, and the paths between them are drawn, not tracked. The vesicles are balls about ${Math.round(J.BALL_DRAWN / 0.04)} times too large. The times are from one protein followed in living monkey kidney cells (Hirschberg and others 1998).`,
    scale: `The steps are shown at equal length, which they are not. One cargo protein (a viral membrane protein released from a block in the ER, at 32 °C) waited about ${Math.round(w1)} minutes on average in the ER and about ${Math.round(w2)} in the Golgi (${(J.RATE[0] * 100).toFixed(1)}% and ${(J.RATE[1] * 100).toFixed(1)}% leave each minute), about ${total} minutes in all; the journey from the Golgi to the membrane takes only a few minutes (carriers lived ${J.CARRIER_MIN} minutes), and a motor on a microtubule covers the ${out} µm drawn here in under ten seconds at ${J.KINESIN} µm a second.`,
    phases: [
      { at: 0, name: 'mRNA leaves the nucleus', look: ['Nucleus (nuclear envelope)', 'Rough endoplasmic reticulum'],
        text: 'A gene is transcribed in the nucleus and its mRNA, once processed, leaves through a nuclear pore. In the cytoplasm a ribosome begins to translate it.' },
      { at: 0.16, name: 'The protein is made into the rough ER', frame: near,
        text: 'A protein that is to be secreted, or to sit in a membrane or a lysosome, starts with a signal sequence. This brings the ribosome to the rough ER, and the growing chain is threaded into its lumen. There it folds, forms disulphide bonds and receives its first sugars.' },
      { at: 0.34, name: 'Vesicles carry it to the Golgi', frame: near,
        text: 'Correctly folded protein is packed into vesicles that bud from the ER and fuse with the near (cis) face of the Golgi apparatus. Misfolded protein is kept back and destroyed.' },
      { at: 0.52, name: 'Through the Golgi: modified and sorted', frame: near,
        text: 'Passing from the cis face to the trans face, the protein has its sugars trimmed and rebuilt, and is sorted by its tags: mannose 6-phosphate sends an enzyme to the lysosomes; others go to the plasma membrane or into secretory vesicles.' },
      { at: 0.68, name: 'Carried along microtubules', frame: way, from: through,
        text: 'Vesicles leave the trans face and are carried toward the edge of the cell by kinesin, a motor protein that walks along microtubules toward their plus ends, using ATP. Dynein carries cargo the other way, toward the centrosome.' },
      { at: 0.86, name: 'Exocytosis', frame: way, from: through,
        text: 'The vesicle fuses with the plasma membrane. Its contents are released outside the cell, and its own membrane, with any proteins set in it, becomes part of the plasma membrane. Some cells secrete all the time; others store vesicles and release them on a signal, such as calcium.' },
    ],
    tracks: [
      { kind: 'flow', name: 'mRNA', count: 3, radius: 0.22, colors: [[0.5, 0.75, 1]], emit: [0.02, 0.08], life: 0.1, spread: 0.12, paths: [[[N[0] + 0.5, N[1] - 0.3, N[2] + 0.4], [N[0] + 2.2, N[1], N[2]], [N[0] + 3.3, N[1], N[2] - 0.6], er]] },
      glow('Ribosomes', 0.12, 0.34), glow('Rough endoplasmic reticulum', 0.16, 0.36),
      { kind: 'flow', name: 'Transport vesicles', count: 5, radius: J.BALL_DRAWN, colors: [[1, 0.8, 0.25]], emit: [0.35, 0.44], life: 0.09, spread: 0.2, paths: [[er, [2.9, 1.3, -1.9], along(-0.45)]] },
      glow('Golgi apparatus', 0.5, 0.7),
      glow('Microtubules', 0.68, 0.86),
      { kind: 'flow', name: 'Transport vesicles', count: 5, radius: J.BALL_DRAWN, colors: [[1, 0.8, 0.25]], emit: [0.68, 0.78], life: 0.11, spread: 0.15, hold: 0.9, paths: [[along(0.5), along(3.5, 0.2), along(out - 0.3)]] },
      { kind: 'flow', name: 'Secreted protein', count: 30, radius: 0.13, colors: [[0.45, 1, 0.6]], emit: [0.88, 0.94], life: 0.06, spread: 0.5, paths: [[along(out - 0.2), along(out + 1), along(out + 2.4, 0.3)]] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'cell', title: 'Cell', view: [0.3, 0.25, 1], build: cell, motion: secretion(),
  names: ["Plasma membrane", "Nucleus (nuclear envelope)", "Nuclear pores", "Nucleolus", "Chromatin", "Rough endoplasmic reticulum", "Ribosomes", "Smooth endoplasmic reticulum", "Golgi apparatus", "Mitochondria", "Lysosomes", "Peroxisomes", "Centrosome (centrioles)", "Microtubules", "Actin filaments"],
  of: () => false,
  blurb: 'An animal cell with a quarter cut away: nucleus, endoplasmic reticulum, Golgi, mitochondria and the rest, each at its true size.',
};
