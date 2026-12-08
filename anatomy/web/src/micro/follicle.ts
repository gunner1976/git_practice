import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { blob, rng, merge, V, tube, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Follicles of the ovary. In micrometres, then enlarged by one factor. "reference": the usual value of histology
 * texts (see the README for which were checked against a source).
 */
const G = {
  /** metres of the scene per micrometre: 700 times life size */
  U: 7e-4,
  /** the antral follicle drawn, across its granulosa. measured: early antral follicle about 250-400 um; antrum begins at about 0.4 mm; dominant follicle at ovulation about 25 mm (NICHD Ovarian Nomenclature Workshop 2021 table; GLOWM: Follicle Growth and Development (Erickson); https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021) */
  FOLLICLE: 400,
  /** fully grown oocyte, its nucleus, and the zona pellucida round it. measured: oocyte 100-120 um in multilayer and early antral follicles; zona pellucida mean 17.5 um (range 10-31 um) (NICHD Ovarian Nomenclature Workshop 2021 table (oocyte); Bertrand et al. 1995, Hum Reprod, PubMed 7657763 (zona, search snippet); https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021). ZONA 15 is 14% below the published mean and inside the range, but that figure was seen only in a search snippet of https://pubmed.ncbi.nlm.nih.gov/7657763/ . NUCLEUS 40 (germinal vesicle) was not found in any source */
  OOCYTE: 110, NUCLEUS: 40, ZONA: 15,
  /** a granulosa cell. measured: human granulosa cell volume 1140 um3 (equivalent sphere about 13 um across) (Dhar et al. 1996 as cited in arXiv 1311.3248 (search snippet only); https://arxiv.org/pdf/1311.3248). Weak and borderline. The figure was seen only in a search snippet */
  GRANULOSA: 11,
  /** theca interna and externa, each. measured: rat antral follicle: whole theca 42.6 +/- 4.9 um (so about 21 um per layer if equal); rat theca interna 28.2 +/- 9.8 um; koala interna 41.9, externa 42.6 um; cow dominant follicle interna about 75 um (PMC13542292 (rat polycystic-ovary study, control group); meeting abstract PMC12047099 (rat); Pagliarani et al. 2023, Biology (koala); Iber & De Geyter 2013, BMC Syst Biol (cow, citing earlier work); https://pmc.ncbi.nlm.nih.gov/articles/PMC13542292/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC12047099/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC10669549/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC3726369/). Animal data only; no human measurement found */
  THECA: 22,
  /** primordial follicle: oocyte, and whole. measured: primordial follicle about 40-44 um, oocyte about 29-35 um (NICHD Ovarian Nomenclature Workshop 2021 table; https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021) */
  PRIMORDIAL: [28, 40] as [number, number],
  /** primary follicle: oocyte, and whole. measured: oocyte about 29-40 um, follicle about 41-100 um (NICHD Ovarian Nomenclature Workshop 2021; https://www.nichd.nih.gov/research/atNICHD/Investigators/gomez-lobo/research/nomenclature-workshop-2021) */
  PRIMARY: [38, 86] as [number, number],
};

function follicle() {
  const { U } = G, rand = rng(47), Rf = G.FOLLICLE / 2, C = V(40, -45, 0);
  const TAU = 2 * Math.PI, phiOf = (d: THREE.Vector3) => (Math.atan2(d.z, -d.x) + TAU) % TAU;
  /** an opened ball: the wedge from phi a to b (in turns of pi) is left out, towards the viewer */
  const shell = (r: number, a: number, b: number, c = C) => new THREE.SphereGeometry(r, 48, 32, b * Math.PI, (2 - (b - a)) * Math.PI).translate(c.x, c.y, c.z);
  const inWedge = (d: THREE.Vector3, a: number, b: number) => { const p = phiOf(d) / Math.PI; return (p > a && p < b) || (p - 2 > a && p - 2 < b); };
  const cell = new THREE.IcosahedronGeometry(G.GRANULOSA / 2, 0); cell.deleteAttribute('normal'); cell.deleteAttribute('uv');
  const fib = (n: number, k: number) => { const y = 1 - (2 * (k + 0.5)) / n, r = Math.sqrt(1 - y * y), a = k * 2.399963; return V(Math.cos(a) * r, y, Math.sin(a) * r); };
  const gran: THREE.BufferGeometry[] = [];
  const Oc = C.clone().add(V(-72, -50, -92)), Ro = G.OOCYTE / 2, eye = V(0.3, 0.2, 1).normalize();
  for (const r of [Rf - 6, Rf - 17, Rf - 28]) { const n = Math.round((4 * Math.PI * r * r) / (G.GRANULOSA * G.GRANULOSA * 0.95)); for (let k = 0; k < n; k++) { const d = fib(n, k); if (inWedge(d, 0.2, 0.9)) continue; gran.push(cell.clone().translate(C.x + d.x * r, C.y + d.y * r, C.z + d.z * r)); } }
  for (const r of [Ro + G.ZONA + 6, Ro + G.ZONA + 17, Ro + G.ZONA + 28]) { const n = Math.round((4 * Math.PI * r * r) / (G.GRANULOSA * G.GRANULOSA * 0.95)); for (let k = 0; k < n; k++) { const d = fib(n, k); if (d.dot(eye) > 0.15) continue; const p = Oc.clone().addScaledVector(d, r); if (p.distanceTo(C) > Rf - 30) continue; gran.push(cell.clone().translate(p.x, p.y, p.z)); } }
  const granulosa = mergeVertices(merge(gran)); granulosa.computeVertexNormals();
  const oocyte = shell(Ro, 0.25, 0.75, Oc), zona = shell(Ro + G.ZONA, 0.2, 0.8, Oc);
  const nuc = merge([blob(G.NUCLEUS / 2, G.NUCLEUS / 2, G.NUCLEUS / 2, Oc.x + 8, Oc.y + 4, Oc.z + 6, 16), blob(5, 5, 5, Oc.x + 16, Oc.y + 10, Oc.z + 22, 8)]);
  const interna = shell(Rf + G.THECA * 0.5, 0.05, 1.05), externa = shell(Rf + G.THECA * 1.5, -0.2, 1.3);
  const caps: THREE.BufferGeometry[] = [], rc = Rf + G.THECA * 0.5 + 5;
  const onS = (p: number, th: number) => V(C.x - rc * Math.cos(p * Math.PI) * Math.sin(th), C.y + rc * Math.cos(th), C.z + rc * Math.sin(p * Math.PI) * Math.sin(th));
  for (const p of [1.1, 1.2, 1.28, -0.02, -0.1, -0.17]) { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 12; k++) pts.push(onS(p + Math.sin(k * 1.3 + p * 9) * 0.02, 0.35 + (k / 12) * 2.4)); caps.push(tube(pts, 4.5, 6, 3)); }
  // the resting store, and one that has started to grow
  const prim: THREE.BufferGeometry[] = [], primAt: THREE.Vector3[] = [];
  for (let k = 0; k < 8; k++) {
    const c = V(-310 + k * 88 + rand() * 20, 258 + rand() * 30, -50 + rand() * 110); primAt.push(c);
    prim.push(blob(G.PRIMORDIAL[0] / 2, G.PRIMORDIAL[0] / 2, G.PRIMORDIAL[0] / 2, c.x, c.y, c.z, 12));
    for (let j = 0; j < 14; j++) { const d = fib(14, j), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), r = G.PRIMORDIAL[0] / 2 + 2.2; prim.push(blob(6.5, 2.4, 6.5, 0, 0, 0, 6).applyQuaternion(q).translate(c.x + d.x * r, c.y + d.y * r, c.z + d.z * r)); }
  }
  const pc = V(-285, 120, 40), primary: THREE.BufferGeometry[] = [shell(G.PRIMARY[0] / 2, 0.25, 0.75, pc), blob(8, 8, 8, pc.x + 2, pc.y + 1, pc.z, 10)];
  for (let j = 0; j < 60; j++) { const d = fib(60, j); if (d.dot(eye) > 0.45) continue; const r = (G.PRIMARY[0] + G.PRIMARY[1]) / 4 + 1; primary.push(blob(6, 6, 6, pc.x + d.x * r, pc.y + d.y * r, pc.z + d.z * r, 6)); }
  const surface: THREE.BufferGeometry[] = [];
  for (let i = -17; i <= 17; i++) for (let j = -5; j <= 5; j++) surface.push(new THREE.BoxGeometry(19, 10, 19).translate(i * 20, 318, j * 20));

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -30, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, (v.y - 30) * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, front = primAt.reduce((a, b) => (b.z > a.z ? b : a));
  const parts: MicroPart[] = [
    { id: 'micro-fo-oocyte', name: 'Oocyte', kind: `${um(G.OOCYTE)} across`, cls: 'organ', color: [0.8, 0.62, 0.3], geometry: fin(oocyte), open: true, label: at(Oc.clone().add(V(-Ro * 0.6, Ro * 0.5, Ro * 0.55))),
      clue: 'The largest cell in the body, and one that has been paused in the first division of meiosis since before birth.',
      description: 'The egg cell: a primary oocyte, the largest cell in the body. It began meiosis before birth and stopped in prophase I; it stays there, for up to fifty years, until the LH surge of the cycle in which it is ovulated. Then it finishes meiosis I, casting off half its chromosomes in a tiny polar body, and stops again at metaphase II as a secondary oocyte. It finishes meiosis II only if a sperm enters. A quarter is cut away here to show the nucleus.' },
    { id: 'micro-fo-nucleus', name: 'Nucleus of the oocyte', kind: `${um(G.NUCLEUS)} · held in prophase I`, cls: 'vein', color: [0.4, 0.22, 0.55], geometry: fin(nuc), label: at(Oc.clone().add(V(8, 4, 6 + G.NUCLEUS / 2))),
      clue: 'Large and pale, with its chromosomes already copied and paired but not yet separated: it is diploid, and holds four copies of each gene.',
      description: 'The large nucleus of the primary oocyte (the germinal vesicle), with a prominent nucleolus. The chromosomes are replicated and paired but not separated: 2n, with four copies of the DNA. Its breakdown is the first sign that meiosis has resumed.' },
    { id: 'micro-fo-zona', name: 'Zona pellucida', kind: `${um(G.ZONA)} thick`, cls: 'fascia', color: [0.45, 0.62, 0.68], geometry: fin(zona), open: true, label: at(Oc.clone().add(V(-(Ro + G.ZONA) * 0.72, (Ro + G.ZONA) * 0.62, (Ro + G.ZONA) * 0.3))),
      clue: 'A clear coat of glycoprotein round the egg. Sperm must bind it and digest through it; once one gets in, it hardens and shuts out the rest.',
      description: 'A coat of glycoproteins secreted round the oocyte. Sperm bind to it, which sets off their acrosome reaction, and digest a way through. When the first sperm fuses with the egg, the egg releases its cortical granules, which alter the zona so that no more can bind: the block to polyspermy. The embryo hatches from it before implanting.' },
    { id: 'micro-fo-granulosa', name: 'Granulosa cells', kind: `cells ${um(G.GRANULOSA)} · follicle ${um(G.FOLLICLE)}`, cls: 'organ', color: [0.62, 0.36, 0.55], geometry: fin(granulosa), label: at(C.clone().add(V(-Rf * 0.78, Rf * 0.5, Rf * 0.25))),
      clue: 'The cells lining the follicle and heaped round the egg, with no blood vessels of their own. Under FSH they turn the androgen made by the layer outside them into estrogen.',
      description: 'The cells that line the follicle and surround the oocyte (the ones against it are the corona radiata; the mound they make is the cumulus). They have no blood supply of their own. They answer to FSH: they multiply, secrete the fluid of the antrum, and with the enzyme aromatase turn androgens from the theca into estradiol. They also secrete inhibin. After ovulation they become the main part of the corpus luteum and make progesterone.' },
    { id: 'micro-fo-interna', name: 'Theca interna', kind: 'hormone-making layer', cls: 'organ', color: [0.72, 0.55, 0.22], geometry: fin(interna), open: true, label: at(C.clone().add(V(Rf * 0.25, -Rf * 0.4, -Rf))),
      clue: 'The layer of cells just outside the follicle\'s basement membrane, rich in capillaries. Under LH it makes androgens, which the cells inside turn into estrogen.',
      description: 'The inner layer of the sheath round the follicle, outside the basement membrane and well supplied with blood. Its cells answer to LH and make androgens from cholesterol; the androgens cross to the granulosa cells, which turn them into estradiol (the two-cell, two-hormone arrangement).' },
    { id: 'micro-fo-externa', name: 'Theca externa', kind: 'outer sheath', cls: 'ligament', color: [0.55, 0.42, 0.38], geometry: fin(externa), open: true, label: at(C.clone().add(V(-Rf * 1.1, -Rf * 0.4, -Rf * 0.2))),
      clue: 'The outer sheath of the follicle: connective tissue and smooth muscle, making no hormone.',
      description: 'The outer layer of the sheath: connective tissue with some smooth muscle, merging with the stroma of the ovary.' },
    { id: 'micro-fo-cap', name: 'Capillaries of the theca', kind: 'none cross into the follicle', cls: 'artery', color: [0.7, 0.14, 0.12], geometry: fin(merge(caps)), label: at(onS(1.2, 1.3)),
      clue: 'They stop at the basement membrane of the follicle: the egg and the cells round it are fed by diffusion until after ovulation.',
      description: 'Blood vessels reach the theca and stop at the basement membrane: the granulosa and the oocyte are fed by diffusion. After ovulation the vessels grow in, and the follicle becomes the corpus luteum.' },
    { id: 'micro-fo-primordial', name: 'Primordial follicles', kind: `${um(G.PRIMORDIAL[1])} across`, cls: 'organ', color: [0.3, 0.5, 0.7], geometry: fin(merge(prim)), label: at(front.clone().add(V(0, 0, G.PRIMORDIAL[1] / 2))),
      clue: 'The resting store, just under the surface of the ovary: each a small egg cell in one layer of flat cells. All of them were made before birth, and no more are made.',
      description: 'The resting store: a primary oocyte in a single layer of flat cells. All are formed before birth (about a million at birth, a few hundred thousand at puberty) and no new ones are made. A few start growing each day; about 400 are ever ovulated, and the rest die (atresia). When the store runs out: menopause.' },
    { id: 'micro-fo-primary', name: 'Primary follicle', kind: `${um(G.PRIMARY[1])} across`, cls: 'organ', color: [0.35, 0.6, 0.5], geometry: fin(merge(primary)), open: true, label: at(pc.clone().add(V(-G.PRIMARY[1] * 0.35, G.PRIMARY[1] * 0.3, G.PRIMARY[1] * 0.3))),
      clue: 'One that has left the resting store: the egg cell is growing, and the cells round it have become one layer of cube-shaped cells.',
      description: 'A follicle that has begun to grow: the oocyte enlarges and lays down its zona pellucida, and the flat cells become a layer of cuboidal granulosa cells. More layers follow (secondary follicle), then fluid gathers in a space, the antrum (antral follicle, as the large one here). Each month one dominant follicle swells to about 20 mm (the Graafian follicle) and ovulates.' },
    { id: 'micro-fo-surface', name: 'Surface epithelium of the ovary', kind: 'one layer of cells', cls: 'organ', color: [0.5, 0.36, 0.34], geometry: fin(merge(surface)), label: at(V(150, 324, 100)),
      clue: 'A single layer of cells covering the whole organ. At ovulation the follicle bursts through it, and the egg is released into the abdominal cavity beside the open end of the tube.',
      description: 'A single layer of cuboidal cells covering the ovary. At ovulation the follicle bursts through it: the egg is released into the peritoneal cavity and swept into the uterine tube by the fimbriae. Fertilization normally happens in the ampulla of the tube.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The large follicle is ${G.FOLLICLE} µm across its granulosa, with an oocyte of ${G.OOCYTE} µm; the primordial follicles are ${G.PRIMORDIAL[1]} µm.`,
    'The space inside the large follicle is the antrum, full of fluid. This follicle is an early antral one. Not drawn, because they would not fit at this scale: the follicle about to ovulate (20 mm: fifty times as wide) and the corpus luteum that it becomes, which makes progesterone (and estrogen) until it fades after about two weeks, or is kept going by hCG from an embryo.',
    'Simplified: the follicle and the oocyte are opened to show the inside; the stroma of the ovary that fills the space between the follicles is not drawn.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'follicle', title: 'Ovary: follicle and egg', view: [0.3, 0.2, 1], study: ['reproductive'], organ: ['Uterus and ovaries'], build: follicle,
  names: ["Oocyte", "Nucleus of the oocyte", "Zona pellucida", "Granulosa cells", "Theca interna", "Theca externa", "Capillaries of the theca", "Primordial follicles", "Primary follicle", "Surface epithelium of the ovary"],
  of: (o) => /^ovary/i.test(o.name),
  blurb: 'A growing follicle of the ovary opened up: the egg in its zona pellucida, the granulosa and theca that make its hormones, and the resting follicles under the surface.',
};
