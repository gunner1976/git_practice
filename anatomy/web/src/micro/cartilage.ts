import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Hyaline cartilage and tendon, side by side. In micrometres, then enlarged by one factor. "reference": the usual
 * value of histology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const H = {
  /** metres of the scene per micrometre: 800 times life size */
  U: 8e-4,
  /** a cartilage cell. measured: chondrocytes 10 to 30 um in diameter (Scholten); mean cell diameter 13 um in adult human articular cartilage (Hunziker) (Scholten PM et al., J Biomed Mater Res A 2011 (PMC3139701); Hunziker EB et al., Osteoarthritis Cartilage 2002;10:564 (PMID 12127837, abstract); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=3139701&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=12127837&rettype=abstract&retmode=text). The larger-deeper-in gradient was not checked */
  CHONDROCYTE: 15,
  /** the perichondrium. measured: 186 +/- 146 um, range 90-596 um, on human nasal cartilage (Karacalar et al. 2005, Aesthetic Plast Surg; https://pubmed.ncbi.nlm.nih.gov/16044238/); no measurement on airway or rib cartilage was found */
  PERICHONDRIUM: 100,
  /** a collagen fibre of tendon, across. measured: type I collagen fibers: length about mm and diameter about 10 um (Salvatore); fiber diameters consistently between 10 and 50 um in rat tendons, said to be conserved in larger species (Lee); fascicles 50-300 um (Wikipedia) (Salvatore L et al., Front Bioeng Biotechnol 2021 (PMC8112590); Lee AH, Elliott DM, J Anat 2019 (PMC6326909, abstract); Wikipedia, Tendon (last resort, for fascicles only); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=8112590&rettype=xml ; https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=6326909&rettype=xml ; https://en.wikipedia.org/wiki/Tendon) */
  FIBRE: 12,
  /** a tendon cell: length and width. measured: length: 20-70 um (tenoblasts), 80-300 um (mature tenocytes); mouse cell body 60 um (embryo) falling to 27 um (6 weeks); rat 15-25 um. Width: 4-7 um (rat), 8-20 um (tenoblasts) (Franchi et al. 2007, ScientificWorldJournal 7:404-20; Kalson et al. 2015, eLife 4:e05958 (mouse tail tendon, serial block-face EM); J Vet Med Sci 2017;79(12), PMC5745172 (quoting rat tail tendon data); https://cris.unibo.it/retrieve/handle/11585/47275/e1dcb334-d8c5-7715-e053-1705fe0a6cc9/132725.pdf ; https://pmc.ncbi.nlm.nih.gov/articles/PMC4438642/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC5745172/) */
  TENOCYTE: [60, 6] as [number, number],
  /** capillary. measured: diameter of a capillary lumen ranges from 5-10 micrometers (OpenStax Anatomy and Physiology 2e sec. 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
};

function cartilage() {
  const { U } = H, rand = rng(149), W = 280, T = 420, D = 60, gap = 70;
  const x0 = -W - gap / 2, x1 = gap / 2;
  // cartilage: cells alone and flat under the perichondrium, in pairs and fours deeper down
  const matrix = box(x0, 0, -D, x0 + W, T - H.PERICHONDRIUM, D), peri = box(x0, T - H.PERICHONDRIUM, -D, x0 + W, T, D);
  const cells: THREE.BufferGeometry[] = [], blasts: THREE.BufferGeometry[] = []; let cAt = V(0, 0, 0);
  for (let i = 0; i < 26; i++) {
    const y = 30 + rand() * (T - H.PERICHONDRIUM - 70), deep = 1 - y / T, c = V(x0 + 26 + rand() * (W - 52), y, D + 1), n = deep > 0.6 ? 4 : deep > 0.3 ? 2 : 1, r = (H.CHONDROCYTE / 2) * (0.7 + 0.5 * deep);
    for (let k = 0; k < n; k++) cells.push(blob(r, n === 1 ? r * 0.55 : r * 0.9, 4, c.x + (k % 2) * r * 2.1, c.y + Math.floor(k / 2) * r * 2, c.z, 10));
    if (i === 3) cAt = c;
  }
  for (let i = 0; i < 9; i++) blasts.push(blob(11, 3, 4, x0 + 24 + i * 29, T - H.PERICHONDRIUM * (0.3 + 0.5 * (i % 2)), D + 1, 8));
  // tendon: parallel fibres, with rows of flat cells between them
  const fibres: THREE.BufferGeometry[] = [], teno: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 20; i++) for (let k = 0; k < 8; k++) { const x = x1 + 8 + i * (H.FIBRE + 1.6), z = -D + 8 + k * (H.FIBRE + 2.6) + (i % 2) * 6, p: THREE.Vector3[] = []; for (let j = 0; j <= 14; j++) p.push(V(x + Math.sin(j * 0.9) * 1.6, (j / 14) * T, z)); fibres.push(tube(p, H.FIBRE / 2, 6, 1)); }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) teno.push(blob(H.TENOCYTE[1] / 2 - 0.6, H.TENOCYTE[0] / 2, 3, x1 + 8 + (i * 2 + 1.5) * (H.FIBRE + 1.6) - (H.FIBRE + 1.6) / 2 + 6.5, 40 + j * 82 + (i % 2) * 36, D - 5, 8));
  const tw = 20 * (H.FIBRE + 1.6) + 16, sheath = merge([box(x1, 0, -D - 4, x1 + 4, T, D), box(x1 + tw, 0, -D - 4, x1 + tw + 4, T, D)]);
  const cap = tube([V(x1 + tw + 8, 0, 10), V(x1 + tw + 10, T * 0.4, 14), V(x1 + tw + 7, T, 8)], H.CAP / 2, 6, 4);

  const lift = 1.2, cxm = (x0 + x1 + tw) / 2, fin = (g: THREE.BufferGeometry) => g.translate(-cxm, -T / 2, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3((v.x - cxm) * U, (v.y - T / 2) * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-ct-matrix', name: 'Cartilage matrix', kind: 'type II collagen and proteoglycan', cls: 'organ', color: [0.4, 0.52, 0.62], geometry: fin(matrix), label: at(V(x0 + 30, T * 0.25, D)),
      clue: 'A firm, glassy gel made by the cells scattered in it: fine collagen holding water-binding molecules. It has no blood vessels, so everything reaches the cells by diffusion.',
      description: 'The substance of hyaline cartilage: a gel of proteoglycans, which hold water and resist compression, in a mesh of fine type II collagen, which resists tension. It has no blood vessels, nerves or lymphatics; nutrients diffuse through it, which limits how thick it can be and how well it heals. Hyaline cartilage covers joint surfaces, forms the rib ends, the larynx and the airway rings, and is the model on which most bones form. Elastic cartilage (ear, epiglottis) adds elastic fibres; fibrocartilage (spinal discs, menisci, pubic symphysis) adds thick type I collagen.' },
    { id: 'micro-ct-cell', name: 'Chondrocytes', kind: `${um(H.CHONDROCYTE)} · in lacunae`, cls: 'organ', color: [0.75, 0.55, 0.3], geometry: fin(merge(cells)), label: at(cAt),
      clue: 'The only cells of the tissue, each shut in a small cavity of the gel it made. Deeper in they sit in twos and fours, the offspring of one cell that could not move apart.',
      description: 'The cells of cartilage, each in a space (lacuna) in the matrix it secreted. In the depths they lie in small groups: the daughters of one cell, which divided but were held together by the matrix (growth from within: interstitial growth). They live on little oxygen.' },
    { id: 'micro-ct-peri', name: 'Perichondrium', kind: `${um(H.PERICHONDRIUM)}`, cls: 'organ', color: [0.6, 0.42, 0.4], geometry: fin(merge([peri, ...blasts])), label: at(V(x0 + 60, T - 6, D)),
      clue: 'A sheath of dense connective tissue round the cartilage, with the blood vessels the tissue itself lacks. Cells on its inner face add new cartilage to the surface.',
      description: 'A layer of dense connective tissue round most cartilage. It carries the blood vessels that feed the cartilage by diffusion, and its inner cells (chondroblasts) lay down new matrix on the surface (appositional growth). Joint cartilage has none, and is fed by the synovial fluid.' },
    { id: 'micro-ct-fibre', name: 'Collagen fibres of tendon', kind: `${um(H.FIBRE)} across · type I`, cls: 'tendon', color: [0.75, 0.7, 0.55], geometry: fin(merge(fibres)), label: at(V(x1 + 40, T * 0.7, D - 2)),
      clue: 'Thick, wavy fibres all running the same way, along the line of pull. Their protein is the most abundant in the body: three chains wound together, needing vitamin C to be made.',
      description: 'Dense regular connective tissue: thick fibres of type I collagen packed in parallel along the direction of pull, which gives great tensile strength in that one direction. Collagen is a triple helix, rich in glycine and proline; making it needs vitamin C (lacking it: scurvy). The slight wave of the fibres straightens under load. Ligaments are built the same way, with a little more elastin.' },
    { id: 'micro-ct-teno', name: 'Tendon cells (tenocytes)', kind: `${um(H.TENOCYTE[0])} long`, cls: 'organ', color: [0.35, 0.3, 0.5], geometry: fin(merge(teno)), label: at(V(x1 + 8 + 1.5 * (H.FIBRE + 1.6) + 0.5, 40 + 2 * 82, D - 2)),
      clue: 'Long, flat cells in single file, squeezed between the fibres they made and maintain. They are few, which is one reason the tissue mends slowly.',
      description: 'Fibroblasts of the tendon: flattened cells in rows between the fibres, which make and renew the collagen. They are sparse, and the tissue has little blood supply, so tendons and ligaments heal slowly.' },
    { id: 'micro-ct-sheath', name: 'Sheath and its capillary', kind: 'round each bundle of fibres', cls: 'organ', color: [0.7, 0.3, 0.3], geometry: fin(merge([sheath, cap])), label: at(V(x1 + tw + 8, T * 0.4, 16)),
      description: 'Loose connective tissue wraps each bundle (fascicle) of fibres and carries the few vessels and nerves. A tendon joins muscle to bone; where it enters the bone its fibres pass through fibrocartilage into the bone itself.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. Left: hyaline cartilage, ${T} µm of it from the perichondrium inward. Right: tendon, cut along its fibres.`,
    'The four families of tissue: epithelial, connective, muscle and nervous. Cartilage, tendon, bone, fat and blood are all connective tissue. In most of them a few cells lie in a great deal of matrix that the cells make; fat is the exception (mostly cells, little matrix), and the fluid matrix of blood, the plasma, is not made by the blood cells.',
    'Simplified: the cartilage cells are drawn on the cut face; the matrix and fibres are plain shapes.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'cartilage', title: 'Cartilage and tendon', view: [0.25, 0.2, 1], study: ['skeletal', 'muscular'], build: cartilage,
  names: ["Cartilage matrix", "Chondrocytes", "Perichondrium", "Collagen fibres of tendon", "Tendon cells (tenocytes)", "Sheath and its capillary"],
  of: (o) => /cartilage|tendon/i.test(o.name) && !/corniculate|cuneiform cartilage|tendon sheath/i.test(o.name),
  blurb: 'Two connective tissues side by side: hyaline cartilage with its cells in lacunae under the perichondrium, and tendon with its parallel collagen fibres and rows of flat cells.',
};
