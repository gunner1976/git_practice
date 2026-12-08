import * as THREE from 'three';
import { rng, merge, V, tube, box, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The lining of the uterus, before and after ovulation. In millimetres, then enlarged by one factor. "reference":
 * the usual value of histology and ultrasound texts (see MEASUREMENTS.md for which were checked against a source).
 */
const D = {
  /** metres of the scene per millimetre: 45 times life size */
  U: 0.045,
  /** the functional layer: late in the first half of the cycle, and late in the second. measured: Functional layer occupies the upper two thirds of the entire thickness; ultrasound (both walls) 9.2 mm late follicular, 10.4 +/- 0.3 mm at ovulation; 7 to 14 mm favourable range later (GLOWM, The Endometrial Cycle; Baerwald & Pierson 2004, Ultrasound Obstet Gynecol 24:453 (PMC2891966); https://www.glowm.com/section-view/heading/The-Endometrial-Cycle/item/292). Secretory 7-14 mm (Wikipedia Endometrium, last-resort source; Radiopaedia snippet 7-16 mm) gives 2.3-5.3 mm (model 5.5, at the top end) */
  FUNCTIONAL: [3, 5.5] as [number, number],
  /** the basal layer, which is not shed. measured: 0.5 mm; 0.5-1 mm; 1 mm; 1-2 mm (different authors) (Cousins et al. 2021, Front Cell Dev Biol (0.5 mm, citing McLennan & Rydell 1965); Vet Med Sci, PMC9297784 (0.5-1 mm); J Clin Med 2022, PMC9316454 (1 mm, Setoguchi 1979); review PMC7364758 (1-2 mm); https://pmc.ncbi.nlm.nih.gov/articles/PMC8063057/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC9297784/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC9316454/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC7364758/) */
  BASAL: 1,
  /** a gland, across: straight and narrow, then wide and coiled. measured: Diameter of glands 126.5 +/- 17.6 um in control cycles, biopsy on day 6 after ovulation (Sirayapiwat et al. 2007, J Assist Reprod Genet 24:579 (PMC3455003); https://pmc.ncbi.nlm.nih.gov/articles/PMC3455003/) */
  GLAND: [0.06, 0.13] as [number, number],
  /** a spiral artery. measured: mean 0.023 mm in the late secretory phase, in three women, the only direct measurement found; the 0.2 mm often quoted is for pregnancy (Huang, Chen and Chen 1996, Zhonghua Fu Chan Ke Za Zhi 31:523, abstract; https://pubmed.ncbi.nlm.nih.gov/9275437/) */
  ARTERY: 0.025,
  /** depth of muscle drawn; the muscle coat is 12-15 mm thick in all */
  MUSCLE: 2.2,
};

function endometrium() {
  const { U } = D, rand = rng(113), Z = 1.1, W = 3.6;
  const func: THREE.BufferGeometry[] = [], basal: THREE.BufferGeometry[] = [], myo: THREE.BufferGeometry[] = [], glands: THREE.BufferGeometry[] = [], art: THREE.BufferGeometry[] = [], surf: THREE.BufferGeometry[] = [];
  const pts: Record<string, THREE.Vector3> = {};
  const block = (x0: number, phase: 0 | 1) => {
    const f = D.FUNCTIONAL[phase], top = D.BASAL + f, zf = Z + 0.02;
    func.push(box(x0, D.BASAL, -Z, x0 + W, top, Z)); basal.push(box(x0, 0, -Z, x0 + W, D.BASAL, Z)); surf.push(box(x0, top, -Z, x0 + W, top + 0.05, Z));
    for (let k = 0; k < 9; k++) myo.push(new THREE.CylinderGeometry(0.16, 0.16, W, 8).rotateZ(Math.PI / 2).translate(x0 + W / 2, -0.2 - (k % 3) * 0.7 - 0.2 * (k % 2), -Z + 0.25 + Math.floor(k / 3) * 0.8 + (k % 3) * 0.1));
    for (let k = 0; k < 6; k++) myo.push(new THREE.CylinderGeometry(0.16, 0.16, 2 * Z, 8).rotateX(Math.PI / 2).translate(x0 + 0.3 + k * 0.6, -0.55 - (k % 2) * 0.7, 0));
    for (let i = 0; i < 4; i++) {                                           // glands on the cut face: straight, then coiled and wide
      const x = x0 + 0.5 + i * 0.85, p: THREE.Vector3[] = [], n = phase ? 40 : 10;
      for (let j = 0; j <= n; j++) { const t = j / n, y = 0.25 + t * (top - 0.25); p.push(V(x + (phase ? Math.sin(t * 26) * 0.2 * Math.min(1, t * 3) : Math.sin(t * 3 + i) * 0.04), y, zf + (phase ? Math.cos(t * 26) * 0.06 : 0))); }
      glands.push(tube(p, D.GLAND[phase] / 2, 6, phase ? 2 : 4)); if (i === 1) pts['gland' + phase] = p[Math.floor(n * 0.6)].clone().add(V(0, 0, D.GLAND[phase] / 2));
    }
    for (let i = 0; i < 3; i++) {                                           // spiral arteries: short, then long and tightly coiled
      const x = x0 + 0.92 + i * 0.85, reach = phase ? top - 0.4 : D.BASAL + f * 0.45, p: THREE.Vector3[] = [], n = phase ? 60 : 24;
      for (let j = 0; j <= n; j++) { const t = j / n, y = -0.3 + t * (reach + 0.3), c = y > D.BASAL * 0.8 ? 1 : 0.15; p.push(V(x + Math.sin(t * (phase ? 60 : 22)) * 0.1 * c, y, zf + 0.12 + Math.cos(t * (phase ? 60 : 22)) * 0.07 * c)); }
      art.push(tube(p, D.ARTERY / 2, 5, 2)); if (i === 1) pts['art' + phase] = p[Math.floor(n * 0.7)].clone().add(V(0, 0, D.ARTERY / 2));
    }
    pts['func' + phase] = V(x0 + 0.15, D.BASAL + f * 0.75, Z); pts['basal' + phase] = V(x0 + 0.15, D.BASAL * 0.5, Z); pts['myo' + phase] = V(x0 + W * 0.5, -0.4, Z - 0.5); pts['surf' + phase] = V(x0 + W * 0.7, top + 0.05, Z);
    void rand;
  };
  block(-W - 0.4, 0); block(0.4, 1);

  const mid = (D.BASAL + D.FUNCTIONAL[1] - D.MUSCLE) / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, v.z * U);
  const mm = (v: number) => `${v} mm`;
  const parts: MicroPart[] = [
    { id: 'micro-en-func', name: 'Functional layer', kind: `${mm(D.FUNCTIONAL[0])}, then ${mm(D.FUNCTIONAL[1])}`, cls: 'organ', color: [0.72, 0.4, 0.4], geometry: fin(merge(func)), label: at(pts.func1),
      clue: 'The upper, thicker part of the lining of the uterus. It is built up afresh in each cycle, made ready for an embryo, and shed as the menstrual flow if none arrives.',
      description: 'The part of the endometrium that changes through the cycle. After a period, estrogen from the growing follicle rebuilds it (the proliferative phase: left). After ovulation, progesterone from the corpus luteum makes it thick, soft and secretory, ready for implantation (the secretory phase: right). If no embryo implants, the corpus luteum fails, progesterone falls, the spiral arteries clamp shut and the layer dies and is shed: menstruation. If one does, hCG keeps the corpus luteum, and the lining becomes the decidua.' },
    { id: 'micro-en-basal', name: 'Basal layer', kind: `${mm(D.BASAL)} · not shed`, cls: 'organ', color: [0.55, 0.3, 0.35], geometry: fin(merge(basal)), label: at(pts.basal0),
      clue: 'The deep part of the lining, against the muscle. It stays behind at each period, and the next lining grows back from it.',
      description: 'The deep layer, which is kept at menstruation. It has its own straight arteries, which do not respond to the hormones, and holds the bases of the glands, from which the functional layer is regrown.' },
    { id: 'micro-en-gland', name: 'Uterine glands', kind: `${mm(D.GLAND[0])} straight, then ${mm(D.GLAND[1])} coiled`, cls: 'organ', color: [0.8, 0.65, 0.3], geometry: fin(merge(glands)), label: at(pts.gland1),
      clue: 'Tubes running from the surface to the base of the lining. Straight and narrow while estrogen acts alone; wide, coiled and full of glycogen-rich secretion under progesterone.',
      description: 'Simple tubular glands. In the proliferative phase they are straight and narrow; in the secretory phase they widen, coil like a corkscrew and secrete a glycogen-rich fluid that would feed an embryo before it implants.' },
    { id: 'micro-en-artery', name: 'Spiral arteries', kind: `${mm(D.ARTERY)} across`, cls: 'artery', color: [0.8, 0.12, 0.1], geometry: fin(merge(art)), label: at(pts.art1),
      clue: 'Coiled vessels that grow up through the lining as it thickens. When progesterone is withdrawn they go into spasm, and the tissue they fed dies and is shed.',
      description: 'The arteries of the functional layer, which lengthen and coil as it grows. When progesterone falls at the end of a cycle without pregnancy, they constrict: the layer is starved, breaks down and bleeds. In pregnancy they are the arteries that are opened out to supply the placenta.' },
    { id: 'micro-en-surface', name: 'Surface epithelium', kind: 'one layer of cells', cls: 'organ', color: [0.45, 0.55, 0.65], geometry: fin(merge(surf)), label: at(pts.surf1),
      clue: 'The single layer of cells facing the cavity of the uterus. A blastocyst must attach to it and pass through it to implant.',
      description: 'A simple columnar epithelium lining the cavity, continuous with the glands. The blastocyst attaches to it about six to seven days after fertilization, during the few days in the secretory phase when it is receptive.' },
    { id: 'micro-en-myo', name: 'Myometrium', kind: `smooth muscle · ${mm(D.MUSCLE)} of it drawn`, cls: 'muscle', color: [0.6, 0.22, 0.2], geometry: fin(merge(myo)), label: at(pts.myo1),
      clue: 'The thick smooth muscle of the wall of the uterus. Oxytocin makes it contract in labour, in a loop that feeds on itself.',
      description: 'The muscle coat of the uterus: interwoven bundles of smooth muscle, 12 to 15 mm thick. In pregnancy its cells enlarge enormously and progesterone keeps them quiet. In labour, stretch of the cervix releases oxytocin, which makes the muscle contract, which stretches the cervix further: positive feedback. Prostaglandins act on it too (and cause menstrual cramps).' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size in every direction. Left: late in the proliferative phase (about day 12), functional layer ${D.FUNCTIONAL[0]} mm. Right: late in the secretory phase (about day 24), ${D.FUNCTIONAL[1]} mm. The cavity of the uterus is at the top.`,
    'The cycle: menstruation (days 1 to 5), proliferative phase (estrogen; the follicular phase of the ovary), ovulation (about day 14, after the LH surge), secretory phase (progesterone; the luteal phase).',
    'Simplified: the glands and arteries are drawn on the cut face; the connective tissue (stroma) is a plain block, and only the inner part of the muscle is drawn.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'endometrium', title: 'Uterus lining through the cycle', view: [0.2, 0.15, 1], study: ['reproductive'], organ: ['Uterus and ovaries'], build: endometrium,
  names: ["Functional layer", "Basal layer", "Uterine glands", "Spiral arteries", "Surface epithelium", "Myometrium"],
  of: (o) => /^uterus|endometri|myometri/i.test(o.name),
  blurb: 'The lining of the uterus twice over: rebuilt under estrogen before ovulation, and thick and secretory under progesterone after it, with its glands and spiral arteries.',
};
