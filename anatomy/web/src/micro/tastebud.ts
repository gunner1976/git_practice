import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, box, type MicroPart, type MicroScene } from './kit.ts';

/**
 * A taste bud in the wall of a papilla of the tongue. In micrometres, then enlarged by one factor. "reference": the
 * usual value of histology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const G = {
  /** metres of the scene per micrometre: 2000 times life size */
  U: 2e-3,
  /** the bud: across and tall. measured: human buds of the fungiform papillae are 32 +/- 9 um wide and 68 +/- 17 um tall (High et al. 2024, preprint; https://pmc.ncbi.nlm.nih.gov/articles/PMC11275760/) */
  BUD: [34, 68] as [number, number],
  /** taste pore. measured: taste pore 4-6 um in diameter (rat) (rat taste bud study, Univ. of Michigan Deep Blue PDF (search snippet); https://deepblue.lib.umich.edu/bitstream/handle/2027.42/29449/0000531.pdf;sequence=1). A second snippet from a histology text gave a 6 um pore, but that page could not be opened */
  PORE: 5,
  /** a taste cell, across at its widest. measured: taste cell nuclear profile width 6.32 +/- 0.99 um (human fungiform, n=15); 5.52 +/- 0.87 um (mouse) (High et al. 2024, preprint (PMC11275760), Table 3; https://pmc.ncbi.nlm.nih.gov/articles/PMC11275760/). The basal cells are drawn at this width too: no measurement of their own was found */
  CELL: 7,
  /** thickness of the epithelium the bud is set in. measured: 73-90 um on the vallate papilla of the cat; 108-141 um on fungiform papillae of cattle; no human figure found (Vet Res Commun 2025 49:198; https://pmc.ncbi.nlm.nih.gov/articles/PMC12081509/) */
  EPI: 90,
};

function tastebud() {
  const { U } = G, rand = rng(13), R = G.BUD[0] / 2, H = G.BUD[1], top = -5, bot = top - H;
  const rec: THREE.BufferGeometry[] = [], sup: THREE.BufferGeometry[] = [], hair: THREE.BufferGeometry[] = [], basal: THREE.BufferGeometry[] = [], nerve: THREE.BufferGeometry[] = [];
  const cellAt = (a: number, rr: number) => {                             // a spindle from the base to the pore, bowed outwards
    const m = V(Math.cos(a) * rr, (top + bot) / 2, Math.sin(a) * rr), lean = Math.atan2(rr * 0.75, H / 2);
    const g = blob(G.CELL / 2, H / 2 - 2, G.CELL / 2, 0, 0, 0, 10);
    return { g: g.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(V(-Math.sin(a), 0, Math.cos(a)), 0)).translate(m.x, m.y, m.z), m, tip: V(Math.cos(a) * rr * 0.22, top - 1, Math.sin(a) * rr * 0.22), foot: V(Math.cos(a) * rr * 0.6, bot + 4, Math.sin(a) * rr * 0.6), lean };
  };
  let recAt = V(0, 0, -99), supAt = V(0, 0, -99);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * 2 * Math.PI + 0.1; if (Math.sin(a) > 0.55) continue;                         // the near side is left open
    const cc = cellAt(a, R - G.CELL / 2 - 1);
    if (k % 2) { rec.push(cc.g); for (let j = 0; j < 3; j++) hair.push(stick(cc.tip.clone().add(V((j - 1) * 0.5, 0, 0)), cc.tip.clone().add(V((j - 1) * 0.6, 4.5, (rand() - 0.5))), 0.25, 4)); nerve.push(tube([V(cc.foot.x * 0.3, bot - 40, cc.foot.z * 0.3 + 2), V(cc.foot.x * 0.7, bot - 8, cc.foot.z * 0.7), cc.foot, cc.m.clone().multiplyScalar(0.55).setY(cc.m.y - 10)], 0.6, 5, 4)); if (cc.m.z > recAt.z) recAt = cc.m; }
    else { sup.push(cc.g); if (cc.m.z > supAt.z) supAt = cc.m; }
  }
  for (let k = 0; k < 4; k++) { const a = (k / 4) * 2 * Math.PI, cc = cellAt(a, 4.2); (k % 2 ? rec : sup).push(cc.g); if (k % 2) for (let j = 0; j < 3; j++) hair.push(stick(cc.tip.clone().add(V((j - 1) * 0.5, 0, 0)), cc.tip.clone().add(V((j - 1) * 0.6, 4.5, 0)), 0.25, 4)); }
  for (let k = 0; k < 5; k++) { const a = (k / 5) * 2 * Math.PI + 0.3; basal.push(blob(G.CELL / 2, G.CELL / 2 - 1, G.CELL / 2, Math.cos(a) * (R - 5), bot + 3, Math.sin(a) * (R - 5), 8)); }
  nerve.push(tube([V(-40, bot - 62, 6), V(-10, bot - 52, 4), V(0, bot - 40, 2)], 1.6, 6, 4));
  const pore = new THREE.TorusGeometry(G.PORE / 2 + 1.2, 1.1, 6, 20).rotateX(Math.PI / 2).translate(0, -1, 0);
  const W = 130, D = 45, epi = [box(-W, -G.EPI, -D, -R - 2, 0, 10), box(R + 2, -G.EPI, -D, W, 0, 10), box(-R - 2, -G.EPI, -D, R + 2, 0, -R - 2)];
  const under = box(-W, -G.EPI - 70, -D, W, -G.EPI - 2, -8);

  const mid = -(G.EPI + 70) / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-tb-receptor', name: 'Taste receptor cells', kind: `bud ${um(G.BUD[0])} × ${um(G.BUD[1])}`, cls: 'organ', color: [0.75, 0.45, 0.25], geometry: fin(merge(rec)), label: at(recAt, G.CELL / 2),
      clue: 'Slender cells running from the base of the bud to its pore. They are not neurons: when a tastant binds, they release transmitter onto the nerve fibre that touches them.',
      description: 'Modified epithelial cells, not neurons, each living about ten days. Sweet, bitter and umami bind G protein-coupled receptors (a second messenger then opens channels); salty is sodium entering through channels; sour is hydrogen ions. Either way the cell depolarizes and releases transmitter onto a sensory nerve fibre. Each cell answers to one taste; every taste is sensed all over the tongue (the "tongue map" is a myth).' },
    { id: 'micro-tb-support', name: 'Supporting cells', kind: 'wrap the receptor cells', cls: 'organ', color: [0.5, 0.4, 0.6], geometry: fin(merge(sup)), label: at(supAt, G.CELL / 2),
      clue: 'The cells between the receptor cells, shaped like them but making no synapse: they insulate them from one another, as glia do for neurons.',
      description: 'Cells that lie between the receptor cells and wrap them, somewhat as glia do. They also take part in sensing salt.' },
    { id: 'micro-tb-hair', name: 'Taste hairs (microvilli)', kind: 'in the pore', cls: 'organ', color: [0.85, 0.75, 0.3], geometry: fin(merge(hair)), label: at(V(0.6, top + 3, 4.2 * 0.22)),
      clue: 'Fine projections from the tips of the receptor cells into the opening of the bud: the receptor proteins are on these, bathed in saliva.',
      description: 'Microvilli on the tips of the taste cells, reaching into the pore. The receptor proteins are on them. A substance can be tasted only if it dissolves in saliva and reaches them.' },
    { id: 'micro-tb-pore', name: 'Taste pore', kind: `${um(G.PORE)} opening`, cls: 'organ', color: [0.35, 0.3, 0.3], geometry: fin(pore), label: at(V(G.PORE / 2 + 1.2, -1, 0)),
      clue: 'The small opening at the surface through which dissolved substances reach the tips of the cells below.',
      description: 'The opening of the bud at the surface of the epithelium. Saliva carries dissolved substances into it.' },
    { id: 'micro-tb-basal', name: 'Basal cells', kind: 'stem cells · drawn at the width of the other cells', cls: 'organ', color: [0.35, 0.55, 0.45], geometry: fin(merge(basal)), label: at(V(Math.cos(0.3 + Math.PI * 0.86) * (R - 5), bot + 3, 4)),
      clue: 'Small cells at the bottom of the bud that divide to replace the others, which last only about ten days.',
      description: 'Stem cells at the base of the bud. They replace the taste cells, which are worn out in about ten days: that is why a burnt tongue recovers its taste.' },
    { id: 'micro-tb-nerve', name: 'Sensory nerve fibres', kind: 'cranial nerves VII, IX, X', cls: 'organ', color: [0.8, 0.7, 0.15], geometry: fin(merge(nerve)), label: at(V(-10, bot - 52, 4), 2),
      clue: 'They enter the bud from below and end on the receptor cells. Three of the twelve cranial pairs share the job: one for the front of the tongue, one for the back, one for the throat.',
      description: 'The first true neurons of the taste pathway. The front two thirds of the tongue are served by the facial nerve (VII), the back third by the glossopharyngeal (IX), the throat by the vagus (X). They end in the nucleus of the solitary tract in the medulla; from there the pathway runs to the thalamus and the taste cortex (in the insula). Most of what is called flavour is smell.' },
    { id: 'micro-tb-epi', name: 'Epithelium of the tongue', kind: `${um(G.EPI)} thick`, cls: 'organ', color: [0.7, 0.42, 0.42], geometry: fin(merge(epi)), open: true, label: at(V(-80, -30, 10)),
      clue: 'The many-layered lining in which the bud is set. Most buds are in the walls of the papillae: the bumps that roughen the surface.',
      description: 'Stratified squamous epithelium. The buds are set in it, mostly in the walls of papillae: the mushroom-shaped (fungiform) ones scattered over the front of the tongue, the large walled (circumvallate) ones in a row at the back, and the leaf-like (foliate) ones at the sides. The numerous thread-like (filiform) papillae have none. A person has a few thousand buds.' },
    { id: 'micro-tb-under', name: 'Connective tissue', kind: 'under the epithelium', cls: 'organ', color: [0.55, 0.45, 0.4], geometry: fin(under), label: at(V(70, -G.EPI - 30, -8)),
      description: 'The connective tissue under the epithelium, carrying the nerve fibres and blood vessels. Glands here wash the pores clean, ready for the next taste.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. The bud is ${G.BUD[0]} µm across and ${G.BUD[1]} µm tall; the pore is ${G.PORE} µm.`,
    'Simplified: about a dozen cells are drawn where a bud has fifty to a hundred, and the near side of the bud and of the epithelium is left open.',
    'Five tastes: sweet, umami and bitter (G protein-coupled receptors), salty and sour (ion channels).',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'tastebud', title: 'Taste bud', view: [0.25, 0.3, 1], study: ['nervous', 'digestive'], build: tastebud,
  names: ["Taste receptor cells", "Supporting cells", "Taste hairs (microvilli)", "Taste pore", "Basal cells", "Sensory nerve fibres", "Epithelium of the tongue", "Connective tissue"],
  of: (o) => /^tongue/i.test(o.name),
  blurb: 'One taste bud opened in the epithelium of the tongue: receptor and supporting cells, the taste hairs in the pore, and the nerve fibres that leave it.',
};
