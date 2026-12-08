import * as THREE from 'three';
import { merge, V, tube, plate, type MicroPart, type MicroScene } from './kit.ts';

/**
 * A tooth in its socket, cut in half. In millimetres, then enlarged by one factor. "reference": the usual value of
 * dental anatomy texts (see MEASUREMENTS.md for which were checked against a source).
 */
const T = {
  /** metres of the scene per millimetre: 20 times life size */
  U: 0.02,
  /** a lower premolar: crown height, root length, crown width. measured: mandibular first premolar mesiodistal width 7.03-7.17 mm; mean tooth length 22.48 +/- 1.74 mm (Rakhshan et al. 2022, Biomed Res Int (PMC8853791), Table 2; Alhadainy 2012, J Adv Res (PMC4195450); https://pmc.ncbi.nlm.nih.gov/articles/PMC8853791/). The split into crown and root was not verified from a measured source: only a lecture-slide snippet gave root length 14 mm, and the Wheeler table (8.5 and 14 mm) could not be opened */
  CROWN: 8, ROOT: 14, WIDTH: 7.2,
  /** enamel at the cusp. measured: buccal cusp enamel thickness 2.1 mm, internal cusp slope 1.8 mm (mandibular second molar) (dental materials study (search snippet; result list included PMC2100299 and PMC3698988); https://pmc.ncbi.nlm.nih.gov/articles/PMC2100299/figure/fig09). Note that micro-CT work on molars (Suwa and Kono 2005, snippet) describes enamel right at the cusp tip as thin, with the thickest enamel on the cusp slopes */
  ENAMEL: 2,
  /** cementum near the tip of the root; periodontal ligament. measured: cementum thickness 50-150 um, thicker in the apical third; normal periodontal ligament width 0.15-0.21 mm (Raju et al. 2016, J Forensic Dent Sci (PMC5210111); Mortazavi and Baharvand 2016, Imaging Sci Dent (PMC5192020); https://pmc.ncbi.nlm.nih.gov/articles/PMC5192020/). CEMENTUM 0.15 mm fits (https://pmc.ncbi.nlm.nih.gov/articles/PMC5210111/, range cited in the paper; snippets of other reviews give 50-200 um apically). PDL 0.25 mm is slightly above the peer-reviewed 0.15-0.21 mm; the wider 0.15-0.38 mm range was found only on Wikipedia (Periodontal fiber, snippet) */
  CEMENTUM: 0.15, PDL: 0.2,
  /** bone crest below the neck of the tooth. measured: radiographic CEJ-to-crest distance 0.4-1.9 mm (95% limits) at sites with no attachment loss (Hausmann et al. 1991, J Periodontol 62:570 (PMID 1941497); https://pubmed.ncbi.nlm.nih.gov/1941497/) */
  CREST: 1.6,
};

function tooth() {
  const { U } = T, w = T.WIDTH / 2, c = T.CROWN, r = T.ROOT, e = T.ENAMEL, ce = T.CEMENTUM, pd = T.PDL;
  type P = [number, number];
  // outlines in (radius, height); the neck of the tooth is at height 0
  const crownOut: P[] = [[0, c], [w * 0.55, c - 0.2], [w * 0.92, c - 1.5], [w, c - 4], [w * 0.92, c - 6.5], [w * 0.84, 0]];
  const dej: P[] = [[w * 0.84, 0], [w * 0.8, 1.5], [w * 0.72, 4], [w * 0.55, c - e + 0.4], [w * 0.28, c - e], [0, c - e]];
  const rootOut: P[] = [[w * 0.84, 0], [w * 0.75, -r * 0.21], [w * 0.61, -r * 0.5], [w * 0.42, -r * 0.79], [w * 0.2, -r * 0.98], [0.07, -r]];
  const pulp: P[] = [[0.06, -r + 0.2], [0.13, -r * 0.71], [0.2, -r * 0.36], [0.28, -r * 0.07], [0.36, 2], [0.33, 3.6], [0.14, c - e - 1.6], [0, c - e - 1.6]];
  const off = (l: P[], d: number): P[] => l.map(([x, y], i) => [x + d * (i === l.length - 1 ? 0.6 : 1), y - (i === l.length - 1 ? d : 0)] as P);
  const cemOut = off(rootOut, ce), pdlOut = off(rootOut, ce + pd), crest = -T.CREST, deep = -r - 4, wide = w + 3;
  const solid = (outline: P[]) => {
    const pts = outline.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), lathe = new THREE.LatheGeometry([...pts, pts[0]], 28, Math.PI / 2, Math.PI);
    const right = outline.map(([x, y]) => new THREE.Vector2(x, y)), left = outline.map(([x, y]) => new THREE.Vector2(-x, y)).reverse();
    return merge([lathe, plate(right, -0.02, 0), plate(left, -0.02, 0)]);
  };
  const enamel = solid([...crownOut, ...dej.slice(1)]);
  const dentin = solid([...dej.slice().reverse(), ...rootOut.slice(1), ...pulp]);
  const pulpG = solid([[0, -r + 0.2], ...pulp]);
  const cementum = solid([...rootOut, ...cemOut.slice().reverse()]);
  const cut = (l: P[], y: number) => l.filter(([, h]) => h <= y);
  const pdl = solid([[w * 0.84 + ce - 0.01, crest], ...cut(cemOut, crest), ...cut(pdlOut, crest).reverse(), [w * 0.84 + ce + pd, crest]]);
  const bone = solid([[w * 0.84 + ce + pd, crest], ...cut(pdlOut, crest), [0, -r - ce - pd - 0.1], [0, deep], [wide, deep], [wide, crest]]);
  const gum = solid([[w * 0.845, 0.02], [w * 0.9, 1.0], [w * 1.08, 0.7], [w * 1.5, -0.6], [wide, crest + 0.3], [wide, crest], [w * 0.84 + ce, crest], [w * 0.84 + ce * 0.3, -0.4]]);
  const z = 0.12, vessel = [tube([V(0.9, deep, z), V(0.3, -r - 1.2, z), V(0.03, -r + 0.3, z), V(0.08, -r * 0.5, z), V(0.12, 0, z), V(0.18, 3, z), V(0.05, 4.2, z)], 0.035, 5, 6), tube([V(0.12, 0, z), V(-0.12, 2.6, z), V(-0.2, 3.6, z)], 0.03, 5, 4)];
  const nerve = [tube([V(-1.0, deep, z), V(-0.35, -r - 1.2, z), V(-0.03, -r + 0.3, z), V(-0.08, -r * 0.5, z), V(-0.13, 0, z), V(-0.1, 2.4, z), V(0.12, 3.9, z)], 0.035, 5, 6), tube([V(-0.1, 2.4, z), V(-0.26, 3.2, z)], 0.028, 5, 3)];

  const mid = (c + deep) / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, zz = 0.05) => new THREE.Vector3(x * U, (y - mid) * U + lift, zz * U);
  const mm = (v: number) => `${v} mm`;
  const parts: MicroPart[] = [
    { id: 'micro-to-enamel', name: 'Enamel', kind: `up to ${mm(e)} thick`, cls: 'organ', color: [0.62, 0.62, 0.55], geometry: fin(enamel), open: true, label: at(w * 0.7, c - 1.2),
      clue: 'The hardest substance in the body, covering the crown: almost pure mineral, with no cells in it, so once lost it cannot be replaced.',
      description: 'The cap over the crown: 96% mineral (crystals of hydroxyapatite, a calcium phosphate), the hardest tissue in the body. The cells that made it (ameloblasts) are lost when the tooth erupts, so enamel has no cells and cannot repair itself. Acid made by bacteria from sugar dissolves it: decay. Fluoride makes the crystal more resistant.' },
    { id: 'micro-to-dentin', name: 'Dentin', kind: 'the bulk of the tooth', cls: 'organ', color: [0.7, 0.6, 0.35], geometry: fin(dentin), open: true, label: at(w * 0.45, 2.5),
      clue: 'The living, bone-like bulk of the tooth under the crown\'s cap and the root\'s coat, run through with fine tubules that carry sensation inward.',
      description: 'The bulk of the tooth: about 70% mineral, harder than bone and softer than enamel. It is made throughout life by odontoblasts, whose bodies line the pulp and whose long processes lie in fine tubules running through the dentin. Fluid moving in those tubules is felt as pain when dentin is exposed.' },
    { id: 'micro-to-pulp', name: 'Pulp', kind: 'chamber and root canal', cls: 'organ', color: [0.7, 0.3, 0.3], geometry: fin(pulpG), open: true, label: at(0.25, 2.8, 0.05),
      clue: 'The soft core of the tooth, with its blood vessels and nerves, which enter through a hole at the tip of the root.',
      description: 'Soft connective tissue in the chamber of the crown and the canal of the root, with blood vessels, nerves and the odontoblasts that make dentin. Its nerves signal only pain. If infection reaches it the tooth needs a root canal treatment or extraction.' },
    { id: 'micro-to-cementum', name: 'Cementum', kind: `${mm(ce)} · covers the root`, cls: 'organ', color: [0.55, 0.45, 0.3], geometry: fin(cementum), open: true, label: at(w * 0.61 + ce / 2, -r * 0.5),
      clue: 'A thin, bone-like coat over the root. The fibres that hold the tooth in its socket are anchored in it.',
      description: 'A thin layer of bone-like tissue over the root, about half mineral. The fibres of the periodontal ligament are embedded in it.' },
    { id: 'micro-to-pdl', name: 'Periodontal ligament', kind: `${mm(pd)} wide`, cls: 'organ', color: [0.75, 0.4, 0.45], geometry: fin(pdl), open: true, label: at(w * 0.42 + ce + pd / 2, -r * 0.79),
      clue: 'Collagen fibres slinging the root in its socket. They let the tooth give slightly under a bite, and their nerve endings tell how hard the bite is.',
      description: 'Bundles of collagen fibres running from the cementum to the bone of the socket: the tooth is slung in its socket, not fused to it (a joint called a gomphosis). The ligament cushions the forces of chewing, senses pressure, and lets a tooth be moved slowly, which is how braces work.' },
    { id: 'micro-to-bone', name: 'Alveolar bone', kind: 'the socket', cls: 'bone', color: [0.6, 0.57, 0.48], geometry: fin(bone), open: true, label: at(w + 1.8, -r * 0.6),
      clue: 'The part of the jaw that forms the sockets. It exists for the teeth: where a tooth is lost, it slowly melts away.',
      description: 'The ridge of the jaw (mandible or maxilla) that holds the sockets. It is remodelled constantly in response to the forces on the tooth, and is resorbed where a tooth is lost.' },
    { id: 'micro-to-gum', name: 'Gum (gingiva)', kind: 'seals the neck of the tooth', cls: 'organ', color: [0.75, 0.42, 0.42], geometry: fin(gum), open: true, label: at(w * 1.25, 0.2),
      clue: 'The mucosa that covers the bone and hugs the neck of the tooth, sealing the way down to the root.',
      description: 'The mucosa over the alveolar bone, attached round the neck of the tooth. It seals the ligament and bone from the mouth; plaque left at its edge inflames it (gingivitis) and, in time, destroys the ligament and bone below (periodontitis).' },
    { id: 'micro-to-vessel', name: 'Pulp vessels', kind: 'through the tip of the root', cls: 'artery', color: [0.8, 0.12, 0.1], geometry: fin(merge(vessel)), label: at(0.08, -r * 0.5, z + 0.04),
      clue: 'They reach the core of the tooth through one small hole at the tip of the root, which is why a swollen pulp, with nowhere to expand, strangles itself.',
      description: 'An artery and vein enter by the apical foramen at the tip of the root. Because the pulp is shut in a rigid chamber, swelling inside it compresses its own blood supply.' },
    { id: 'micro-to-nerve', name: 'Pulp nerve', kind: 'a branch of the trigeminal nerve', cls: 'organ', color: [0.85, 0.75, 0.2], geometry: fin(merge(nerve)), label: at(-0.08, -r * 0.5, z + 0.04),
      clue: 'It enters with the vessels at the tip of the root and reports one sensation only, whatever the stimulus: pain.',
      description: 'Sensory fibres of the trigeminal nerve (V): the inferior alveolar nerve for the lower teeth, the superior alveolar nerves for the upper. Whatever the stimulus (cold, heat, sweetness, drilling) the pulp reports pain.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size in every direction. A single-rooted tooth (a lower premolar): crown ${c} mm, root ${r} mm, ${T.WIDTH} mm across; the front half is cut away.`,
    'An adult has 32 teeth: in each half jaw two incisors (cutting), one canine (tearing), two premolars and three molars (grinding). Chewing is mechanical digestion; salivary amylase begins the chemical digestion of starch.',
    'Simplified: the tooth is drawn as a solid of revolution (the same all the way round); the vessels and nerve are drawn in front of the cut, thicker than their finest branches.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'tooth', title: 'Tooth in its socket', view: [0.2, 0.1, 1], study: ['digestive'], build: tooth,
  names: ["Enamel", "Dentin", "Pulp", "Cementum", "Periodontal ligament", "Alveolar bone", "Gum (gingiva)", "Pulp vessels", "Pulp nerve"],
  of: (o) => /tooth|teeth|incisor|canine|premolar|molar/i.test(o.name),
  blurb: 'A tooth cut in half in its socket: enamel, dentin and pulp, the cementum and ligament that hold the root, the bone and the gum.',
};
