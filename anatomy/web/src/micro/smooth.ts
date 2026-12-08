import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Smooth muscle. In micrometres, then enlarged by one factor. "reference": the usual value of histology texts (see
 * MEASUREMENTS.md for which were checked against a source).
 */
const M = {
  /** metres of the scene per micrometre: 3000 times life size */
  U: 3e-3,
  /** a cell: length, and width at the middle. measured: Length: fibers range from about 30 to 200 um (OpenStax). Diameter: 5 to 10 um, length 50 to 250 um (Britannica) (OpenStax Anatomy & Physiology 2e sec 10.8; Britannica, Muscle: structure and organization; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-8-smooth-muscle). Width 7 um: Britannica figure seen in a search-result snippet only (page itself returned 403: https://www.britannica.com/science/muscle/Structure-and-organization); SIU histology page (read) says only a few microns in diameter. The 500 um pregnant-uterus figure was not checked */
  CELL: [130, 7] as [number, number],
  /** nucleus: length and width. measured: Smooth muscle nuclei cut across appear as round dots about 3-4 um; nucleus elongated, cigar-shaped (no length given) (SIU School of Medicine histology, Smooth muscle; https://histology.siu.edu/ssb/smoothm.htm) */
  NUCLEUS: [15, 3] as [number, number],
  /** dense body. measured: Dense bodies are elongated, sometimes appearing as chains up to 1.5 microns in length; continuous across the cell for 200 to 300 nm (Bond & Somlyo 1982, J Cell Biol 95:403 (PMC2112980); https://pmc.ncbi.nlm.nih.gov/articles/PMC2112980). Animal: RABBIT vas deferens and portal vein, not human */
  DENSE: 0.7,
  /** gap junction plaque. measured: Nexuses range in area from less than 0.1 to approximately 1.5 um2 (a disc 0.8 um across is 0.5 um2) (Gabella & Blundell 1979, J Cell Biol 82:239; https://rupress.org/jcb/article/82/1/239/59159/Nexuses-between-the-smooth-muscle-cells-of-the). Animal: GUINEA-PIG ileum circular muscle, not human */
  GAP: 0.8,
  /** a swelling (varicosity) of the nerve fibre. measured: Varicosities 0.5-2.0 um in diameter and 1 to 3 um in length (Goyal & Chaudhury 2013, Auton Neurosci 176:11 (PMC3677731); https://pmc.ncbi.nlm.nih.gov/articles/PMC3677731/) */
  VARICOSITY: 1.6,
  /** how many times too thick the filaments are drawn */
  FILAMENT_DRAWN: 6,
};

function smooth() {
  const { U } = M, rand = rng(79), L = M.CELL[0], W = M.CELL[1], f = M.FILAMENT_DRAWN;
  const prof = (n: number) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return new THREE.Vector2(Math.max(0.05, (W / 2) * Math.sin(Math.PI * t) ** 0.75), (t - 0.5) * L); });
  const spindle = (x: number, y: number, z: number, open = false) => new THREE.LatheGeometry(prof(20), 12, open ? Math.PI * 0.5 : 0, open ? Math.PI : Math.PI * 2).rotateZ(-Math.PI / 2).translate(x, y, z);
  const cells: THREE.BufferGeometry[] = [], nuc: THREE.BufferGeometry[] = [], dense: THREE.BufferGeometry[] = [], fil: THREE.BufferGeometry[] = [], gap: THREE.BufferGeometry[] = [];
  const at0: [number, number, number][] = [];
  for (let j = 0; j < 11; j++) for (let k = 0; k < 4; k++) for (const sx of [-0.5, 0.5]) { const y = (j - 5) * W * 0.82 + (k % 2) * W * 0.41, z = (k - 1.5) * W * 0.72 - 6, x = sx * L * 0.56 + ((j + k) % 2 ? L * 0.28 : 0) - L * 0.14 + (rand() - 0.5) * 8; if (j === 5 && k === 3) continue; at0.push([x, y, z]); cells.push(spindle(x, y, z)); }
  // one cell in front, opened to show what is inside
  const c = V(0, 0, 1.5 * W * 0.72 - 6 + W * 0.4); cells.push(spindle(c.x, c.y, c.z, true));
  nuc.push(blob(M.NUCLEUS[0] / 2, M.NUCLEUS[1] / 2, M.NUCLEUS[1] / 2, c.x, c.y, c.z - 0.4, 12));
  const r = (x: number) => (W / 2) * Math.sin(Math.PI * (x / L + 0.5)) ** 0.75, db: THREE.Vector3[] = [];
  for (let k = 0; k < 46; k++) { const x = -L * 0.44 + (k / 45) * L * 0.88, onWall = k % 2 === 0, a = rand() * Math.PI * 2, rr = onWall ? r(x) * 0.93 : r(x) * 0.45 * rand(); const p = V(c.x + x, c.y + Math.sin(a) * rr, c.z - Math.abs(Math.cos(a)) * rr); if (Math.abs(x) < M.NUCLEUS[0] / 2 + 2 && !onWall) continue; db.push(p); dense.push(blob(M.DENSE / 2, M.DENSE / 3, M.DENSE / 3, p.x, p.y, p.z, 6)); }
  for (let k = 0; k < db.length; k++) for (let j = k + 1; j < db.length; j++) { const d = db[k].distanceTo(db[j]); if (d > 6 && d < 15 && Math.abs(db[k].x - db[j].x) > 5 && rand() < 0.5) fil.push(stick(db[k], db[j], 0.007 * f, 3)); }
  for (const [x, y, z] of at0.slice(0, 30)) gap.push(blob(M.GAP / 2, 0.15, M.GAP / 2, x + (rand() - 0.5) * 30, y + W * 0.4, z + (rand() - 0.5) * 2, 6));
  const np: THREE.Vector3[] = [], zf = c.z + W * 0.2; for (let k = 0; k <= 14; k++) np.push(V(-70 + k * 10, 14 - k * 2.1 + Math.sin(k * 1.3) * 1.5, zf + 2.5));
  const nerve = [tube(np, 0.25, 5, 2), ...np.filter((_, i) => i % 2 === 1).map((p) => blob(M.VARICOSITY / 2, M.VARICOSITY / 2, M.VARICOSITY / 2, p.x, p.y, p.z, 8))];

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, v.y * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-sm-cell', name: 'Smooth muscle cells', kind: `${um(L)} × ${um(W)}`, cls: 'muscle', color: [0.62, 0.26, 0.26], geometry: fin(merge(cells)), open: true, label: at(V(L * 0.2, 4 * W * 0.82 + W * 0.41, (3 - 1.5) * W * 0.72 - 6), W / 2),
      clue: 'Spindle-shaped cells with one nucleus and no stripes, in the walls of the gut, vessels, airways, bladder and uterus. They contract slowly, can hold for hours, and are not under conscious control.',
      description: 'Small, spindle-shaped cells with a single central nucleus, packed with their thick middles beside their neighbours\' tapered ends. No striations, because the filaments are not lined up in sarcomeres, and no T tubules. Involuntary: driven by autonomic nerves, hormones, stretch and local chemicals. Contraction is slow, strong for its cost in ATP, and can be held for long periods. One cell in front is cut open.' },
    { id: 'micro-sm-nucleus', name: 'Nucleus', kind: `${um(M.NUCLEUS[0])} × ${um(M.NUCLEUS[1])}`, cls: 'vein', color: [0.35, 0.2, 0.55], geometry: fin(merge(nuc)), label: at(c, M.NUCLEUS[1] / 2),
      clue: 'One to a cell, long and in the middle: skeletal muscle fibres have many at the edge, cardiac cells one or two in the middle.',
      description: 'A single elongated nucleus in the middle of the cell (it twists like a corkscrew when the cell shortens). Compare: a skeletal muscle fibre has many nuclei at its edge; a cardiac cell one or two at its centre. Smooth muscle cells can still divide.' },
    { id: 'micro-sm-dense', name: 'Dense bodies', kind: `${um(M.DENSE)}`, cls: 'organ', color: [0.2, 0.2, 0.3], geometry: fin(merge(dense)), label: at(db[8], 0.4),
      clue: 'Small anchoring points scattered through the cell and on its membrane, to which the thin filaments are fixed: they do the job that the Z line does in striped muscle.',
      description: 'Anchor points for the actin filaments, scattered in the cytoplasm and fixed to the cell membrane, linked by intermediate filaments into a net. They play the part of the Z lines of striated muscle. When the filaments slide, the net is drawn in and the cell shortens and bulges.' },
    { id: 'micro-sm-filament', name: 'Actin and myosin filaments', kind: `drawn ${f}× too thick`, cls: 'organ', color: [0.8, 0.65, 0.3], geometry: fin(merge(fil)), label: at(db[8].clone().lerp(db[10], 0.5), 0.2),
      clue: 'The same sliding proteins as in other muscle, but running obliquely in a criss-cross net and with no troponin: here calcium acts through calmodulin and an enzyme that phosphorylates the thick-filament protein.',
      description: 'Actin and myosin, as in all muscle, but in a criss-cross lattice between dense bodies, not in sarcomeres. There is no troponin. Calcium (mostly entering from outside the cell) binds calmodulin; the pair activates myosin light-chain kinase, which phosphorylates myosin so that it can bind actin. Relaxation needs a phosphatase to undo this. The filaments are 7 and 15 nm thick: drawn much too thick to be seen.' },
    { id: 'micro-sm-gap', name: 'Gap junctions', kind: `${um(M.GAP)}`, cls: 'organ', color: [0.3, 0.6, 0.45], geometry: fin(merge(gap)), label: at(V(at0[2][0], at0[2][1] + W * 0.4, at0[2][2]), 1),
      clue: 'Channels between neighbouring cells that let the electrical signal pass from one to the next, so that a whole sheet contracts as one.',
      description: 'Channels joining the cytoplasm of neighbouring cells. In single-unit (visceral) smooth muscle, as in the gut, uterus and bladder, they pass the depolarization from cell to cell, so the sheet contracts together, often set off by pacemaker cells or by stretch: this drives peristalsis. Multi-unit smooth muscle (the iris, the muscles that raise hairs) has few, and each cell is driven by its own nerve ending.' },
    { id: 'micro-sm-nerve', name: 'Autonomic nerve fibre', kind: `swellings ${um(M.VARICOSITY)}`, cls: 'organ', color: [0.85, 0.75, 0.15], geometry: fin(merge(nerve)), label: at(np[5], 1),
      clue: 'It makes no precise junction with any one cell: it runs across the muscle and releases transmitter from a string of swellings, bathing many cells at once.',
      description: 'An autonomic axon. In place of a neuromuscular junction it has a string of swellings (varicosities) that release transmitter over many cells: norepinephrine from sympathetic fibres, acetylcholine from parasympathetic ones. Whether the muscle contracts or relaxes depends on the receptor: the same epinephrine constricts the vessels of the skin and gut (alpha-1 receptors) and relaxes the airways and the vessels of skeletal muscle (beta-2 receptors).' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction, except the filaments. A cell is ${L} µm long and ${W} µm wide at the middle.`,
    `Not to scale: the filaments are drawn ${f} times too thick, and far fewer than there are.`,
    'The three kinds of muscle: skeletal (striated, voluntary, many nuclei), cardiac (striated, involuntary, branched, intercalated discs), smooth (not striated, involuntary, one nucleus).',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'smooth', title: 'Smooth muscle', view: [0.2, 0.3, 1], study: ['muscular'], build: smooth, first: 'Nucleus', wide: 9,
  names: ["Smooth muscle cells", "Nucleus", "Dense bodies", "Actin and myosin filaments", "Gap junctions", "Autonomic nerve fibre"],
  of: () => false,
  blurb: 'A sheet of smooth muscle cells, one opened: a single nucleus, dense bodies with a criss-cross of filaments between them, gap junctions, and a nerve fibre with its string of swellings.',
};
