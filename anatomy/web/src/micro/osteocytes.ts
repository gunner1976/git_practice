import * as THREE from 'three';
import { box, merge, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The osteocyte network of real bone: one confocal image stack ("ovine_cs/3") of Zenodo record 291852 (Kollmannsberger,
 * Kerschnitzki, Repp, Wagermaier and Fratzl; CC BY 4.0), the data of Kollmannsberger et al. 2017, New Journal of
 * Physics 19, 073019. Fibrolamellar bone of the mid-shaft of the femur of a five-year-old SHEEP, cut across, its pore
 * spaces filled with the fluorescent dye rhodamine-6G and imaged at 0.2 um, 100 by 100 by 10 um.
 * pipeline/scans/bone/build_lcn.py marks the bright network, makes a surface of its thick parts (the lacunae and one
 * large space) and sweeps the traced centreline of the rest (the canaliculi) into tubes of the thickness measured at
 * each point; nothing is modelled except the frame. In micrometres, then enlarged by one factor.
 */
const O = {
  /** metres of the scene per micrometre: 13,000 times life size */
  U: 0.013,
  /** the block shown: across, high, deep (um); the side of the whole image (um); a voxel across and in depth (um). measured: 62.5 by 50.0 by 10.2 um of a stack 100 um square and 10.2 um deep (51 sections); voxels of 0.195 and 0.2 um (our measurement of Zenodo record 291852, stack ovine_cs/3; https://doi.org/10.5281/zenodo.291852) */
  BLOCK: [62.5, 50, 10.2] as [number, number, number], IMAGE: 100, VOXEL: [0.195, 0.2] as [number, number],
  /** half the width of the bars of the drawn frame (um). A drawing choice */
  BAR: 0.2,
  /** canaliculi: their length in each cubic micrometre of the stack (um); the length traced in the whole stack and in the block (mm). measured: 0.19 um (0.187; the makers of the data report 0.19 +/- 0.01 for this kind of bone); 19.1 and 6.1 mm (our measurement of the same stack) */
  LENGTH: [0.19, 19.1, 6.1] as [number, number, number],
  /** how thick the canaliculi look in the images, as the widest ball that fits at each point of the centreline: the median, and the range that holds nine-tenths of them (um). measured: 0.59; 0.2 to 1.04 (our measurement of the same stack) */
  LOOKS: [0.59, 0.2, 1.04] as [number, number, number],
  /** a canaliculus in life: across, and the range reported (um). measured: canaliculi of about 300 nm in diameter (reported values 100-500 nm); 100-400 nm (Repp et al. 2017, Bone Reports (PMC5369863); Shah et al. 2018, J Dent Res (PMC6055115); https://pmc.ncbi.nlm.nih.gov/articles/PMC5369863) */
  LIFE: [0.3, 0.1, 0.5] as [number, number, number],
  /** the matrix: the share of it within 1 um and within 2 um of a lacuna or canaliculus; the median and the greatest distance (um). measured: 69% and 96%; 0.73 and 4.9 um (our measurement of the same stack; the makers of the data report 93% and 96% within 2 um for their two groups of this kind of bone) */
  NEAR: [0.69, 0.96, 0.73, 4.9] as number[],
  /** lacunae: how many in the block and in the whole stack; in the block the shortest and the longest, the narrowest and the widest (um). measured: 5 and 14; 10 to 18 um long, 9 to 10 um wide, taking the part of each that is at least 2.4 um thick (our measurement of the same stack) */
  LACUNAE: [5, 14] as [number, number], SIZE: [10, 18, 9, 10] as number[],
  /** canaliculi that leave one lacuna inside the slab: the fewest and the most among the five of the block. measured: 14 to 31, counted 0.4 um outside each lacuna (our measurement of the same stack) */
  LEAVING: [14, 31] as [number, number],
  /** share of the stack marked as space: all of it, and the canaliculi alone; share of the marked network that is one connected piece; the void fraction its makers found with their own, stricter threshold. measured: 16% and 12%; 86%; 0.05 +/- 0.01 (our measurement of the same stack; the last from Kollmannsberger et al. 2017, New J Phys 19:073019, https://doi.org/10.1088/1367-2630/aa764b) */
  SPACE: [0.16, 0.12, 0.86, 0.05] as number[],
  /** the large space along the top edge: the width of the strip of it that is in the image; its length in the block and in the image (um). measured: 2.7 um (14 pixels); 60 and 87 um; it runs through the whole depth of the slab (our measurement of the same stack) */
  CANAL: [2.7, 60, 87] as [number, number, number],
  /** an osteon of human compact bone, across (um). measured: osteons 170-250 um in diameter (Shah, Thomsen and Palmquist 2018, J Dent Res (PMC6055115); https://pmc.ncbi.nlm.nih.gov/articles/PMC6055115/) */
  OSTEON: 220,
};

function osteocytes(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of the real osteocyte network needs its file of real data');
  const { U } = O, lift = 1.2;
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 1) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  const G = (name: string, dx: number, dy: number, dz?: number) => { const geometry = fin(scan.get(name)!.clone()); return { geometry, label: far(geometry, dx, dy, dz) }; };
  // the edges of the block, drawn: everything inside them that is not a marked space is bone matrix
  const a = O.BLOCK[0] / 2, b = O.BLOCK[1] / 2, c = O.BLOCK[2] / 2, r = O.BAR, bars: THREE.BufferGeometry[] = [];
  for (const y of [-b, b]) for (const z of [-c, c]) bars.push(box(-a, y - r, z - r, a, y + r, z + r));
  for (const x of [-a, a]) for (const z of [-c, c]) bars.push(box(x - r, -b, z - r, x + r, b, z + r));
  for (const x of [-a, a]) for (const y of [-b, b]) bars.push(box(x - r, y - r, -c, x + r, y + r, c));
  const frame = fin(merge(bars));
  const pct = (v: number) => `${Math.round(v * 100)}%`, um = (v: number) => `${v} µm`, drawn = 'the scene "Bone"';
  const parts: MicroPart[] = [
    { id: 'micro-oc-lacunae', name: 'Lacunae (osteocyte spaces)', kind: `${O.LACUNAE[0]} in the block · ${O.SIZE[0]} to ${um(O.SIZE[1])} long`, cls: 'organ', color: [0.3, 0.25, 0.55], ...G('lcn_lacunae', -0.3, -1, 0.6),
      clue: 'The small chambers in which the mature bone cells lie, one in each, walled into the hard matrix. From every one of them dozens of fine channels set out towards the neighbours and the blood supply.',
      description: `A lacuna is the small chamber in which one osteocyte lies. Osteocytes are mature bone cells: osteoblasts that have walled themselves in. They maintain the matrix and sense mechanical load, signalling where bone should be added or removed. They do this with signal proteins: sclerostin, which holds back the osteoblasts and is made less where bone is loaded, and RANKL, which calls up osteoclasts. Under parathyroid hormone they may also free some calcium from the walls of their own lacunae; this is shown in nursing mice and still argued for humans, and the resorption that parathyroid hormone is known for is the work of osteoclasts. Shown: the real lacunae of a block of sheep bone, as the dye filled them: the spaces, not the cells, which are not seen. There are ${O.LACUNAE[0]} here, flattened and lying in rows along the layers of the bone, ${O.SIZE[0]} to ${um(O.SIZE[1])} long and ${O.SIZE[2]} to ${um(O.SIZE[3])} wide. The slab that was imaged is only ${um(O.BLOCK[2])} thick, so every one of them is cut by its front or back face (the flat sides), and none is whole. The osteoblasts, the osteoclasts and the rings of lamellae are drawn in ${drawn}.` },
    { id: 'micro-oc-canaliculi', name: 'Canaliculi', kind: `${O.LENGTH[0]} µm of channel in each µm³ of bone`, cls: 'organ', color: [0.62, 0.5, 0.24], ...G('lcn_canaliculi', 1, -0.4, 0.8),
      clue: 'Hair-fine channels through the hard matrix, linking the cell chambers to each other and to the nearest blood supply: the only way nutrients can reach a walled-in cell.',
      description: `Fine channels through the matrix that carry the processes of the osteocytes, joined to each other by gap junctions. Nothing diffuses through mineralized matrix, so these are how the cells are fed from the nearest canal that holds blood vessels (in human compact bone, the central canal of the osteon). Small molecules pass from cell to cell through the gap junctions, and fluid moves in the thin gap between each process and the wall of its channel. When the bone is loaded that fluid is pushed along the channels, and the cells are thought to sense the flow: this is how bone feels strain. Cartilage has neither vessels nor such a network, and its cells are fed only by slow diffusion through the matrix, which is one reason why cartilage heals poorly where bone heals well. Shown: the real canaliculi of the block, ${O.LENGTH[2]} mm of them. Their course was traced through the images and each is drawn as a round tube as thick as it looks there, which is about twice too thick: ${um(O.LOOKS[0])} in the middle of the range, where a canaliculus in life is about ${um(O.LIFE[0])} across (${O.LIFE[1]} to ${O.LIFE[2]}); a light microscope blurs anything finer. Most run across the layers of the bone, from lacuna to lacuna and up to the large space at the top; ${O.LEAVING[0]} to ${O.LEAVING[1]} leave each lacuna within this thin slab. They are so closely set that ${pct(O.NEAR[1])} of the matrix lies within 2 µm of a space.` },
    { id: 'micro-oc-canal', name: 'Edge of a vessel canal (probable)', kind: `a strip ${um(O.CANAL[0])} wide of a large space`, cls: 'organ', color: [0.6, 0.12, 0.2], ...G('canal', -0.6, 1, 0.6),
      clue: 'Where the fine channels lead: the nearest blood supply. Everything a walled-in bone cell needs comes from here and is handed on from cell to cell.',
      description: `Bone is a living, well-supplied tissue, which is why it bleeds and heals. Its blood vessels run in canals through the matrix: in human compact bone the central (Haversian) canals of the osteons and the perforating canals that join them. The canaliculi of the nearest osteocytes open into such a canal; oxygen and nutrients are handed outward from there, cell to cell, and wastes come back the same way. The hand-over works only over a short distance, which is why an osteon is only about ${um(O.OSTEON)} across. Shown: the edge of a large space filled with dye, along the top of the image: a strip ${um(O.CANAL[0])} wide and ${um(O.CANAL[1])} long that runs through the whole depth of the slab; the rest of it lies outside the image. It is far larger than any lacuna, its wall is smooth, it lies parallel to the rows of lacunae, and the canaliculi run straight up to it, so it is most probably the wall of a canal for blood vessels. Too little of it was imaged to be sure: it could also be a free surface of the piece of bone. The vessels themselves are not in the data; canals and their vessels are drawn in ${drawn}.` },
    { id: 'micro-oc-matrix', name: 'Bone matrix (frame drawn)', kind: 'not stained, so not seen', cls: 'organ', color: [0.55, 0.55, 0.55], geometry: frame, label: far(frame, 1, -1, 1),
      clue: 'The hard material that fills everything between the chambers and the channels: collagen, which resists tension, hardened with crystals of calcium phosphate, which resist compression. It is too dense for nutrients to pass through, so the cells inside it depend on their channels.',
      description: `The matrix is collagen, which resists tension, hardened with crystals of calcium phosphate (hydroxyapatite), which resist compression. Osteoblasts lay it down, and those that end up surrounded by it become the osteocytes. It is also the body's store of calcium and phosphate, drawn on when parathyroid hormone has bone resorbed. Shown: none of it. The dye fills only the spaces, so the matrix is the dark part of the images: everything inside the drawn frame that is not lacuna, canaliculus or the large space. The frame marks the block, ${O.BLOCK[0]} by ${O.BLOCK[1]} µm of an image ${um(O.IMAGE)} square, and the whole ${um(O.BLOCK[2])} depth of the slab. As marked here the spaces take ${pct(O.SPACE[0])} of the volume, and the makers of the data, with a stricter threshold, found ${pct(O.SPACE[3])} on average in sheep bone of this kind (they give no figure for this stack alone); ours is swollen by the blur of the microscope, which widens every canaliculus. The lamellae of the matrix are not in the data: they are drawn in ${drawn}.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString('en')} times life size. The block is ${O.BLOCK[0]} µm across, ${O.BLOCK[1]} µm high and ${O.BLOCK[2]} µm deep: about a twentieth of a millimetre of bone, in a slab a hundredth of a millimetre thick.`,
    `Real, but sheep, not human: fibrolamellar bone from the middle of the thigh bone of a five-year-old sheep, cut across (Kollmannsberger and others 2017, open data, Zenodo record 291852). No open human data of this kind was found. The plan is the same in human bone: osteocytes in lacunae, joined to each other and to the blood supply by canaliculi. What differs is the arrangement: this bone is laid down in flat layers, human compact bone mostly in the rings of osteons (see ${drawn}). The network is also denser here than in human osteons, where the same kind of measurement gives about 0.07 µm of canaliculus in each µm³ (Repp and others 2017).`,
    `How it was imaged: the wet bone was stained with a fluorescent dye (rhodamine) that fills its pore spaces, and a confocal microscope recorded the glow in ${O.VOXEL[1]} µm steps. So what is shown is the space in which the cells and their processes lie, not the cells themselves.`,
    `With these caveats: the slab is only ${um(O.BLOCK[2])} thick, so every lacuna is cut and every canaliculus that leaves the slab is lost. The canaliculi look about twice too thick (${um(O.LOOKS[0])} here; a few tenths of a micrometre in life) because of optical blur, and they are drawn as round tubes along their traced course. The spaces were marked by a threshold, not traced by people; loose specks of under 20 µm³ are left out.`,
    `Measured in the whole image stack (${O.IMAGE} by ${O.IMAGE} by ${O.BLOCK[2]} µm): ${O.LENGTH[0]} µm of canaliculus in every cubic micrometre of bone, which is about 190 metres in a cubic millimetre; ${pct(O.NEAR[0])} of the matrix within 1 µm of a lacuna or canaliculus, ${pct(O.NEAR[1])} within 2 µm and none further than ${um(O.NEAR[3])}; ${O.LACUNAE[1]} lacunae, those of the block ${O.SIZE[0]} to ${um(O.SIZE[1])} long and ${O.SIZE[2]} to ${um(O.SIZE[3])} wide; ${pct(O.SPACE[2])} of the marked network is one connected piece even in so thin a slab.`,
    `Not in the data, so not shown: the osteocytes and their processes, their gap junctions, the blood vessels, and the layers of the matrix. Osteons, lamellae, the central and perforating canals, osteoblasts and osteoclasts are drawn in ${drawn}. The frame is drawn.`,
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'osteocytes', title: 'Osteocyte network: lacunae and canaliculi (real)', view: [0.2, 0.15, 1], study: ['skeletal'], build: osteocytes,
  names: ["Lacunae (osteocyte spaces)", "Canaliculi", "Edge of a vessel canal (probable)", "Bone matrix (frame drawn)"],
  of: () => false,
  blurb: 'A twentieth of a millimetre of real bone (sheep), from confocal microscopy of its dye-filled spaces: the lacunae in which the osteocytes lie and the web of canaliculi that joins them to each other and to the blood supply.',
};
