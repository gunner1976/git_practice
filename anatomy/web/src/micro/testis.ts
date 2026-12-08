import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * A seminiferous tubule of the testis, cut across. In micrometres, then enlarged by one factor. "reference": the
 * usual value of histology texts (see the README for which were checked against a source).
 */
const T = {
  /** metres of the scene per micrometre: 1600 times life size */
  U: 1.6e-3,
  /** the tubule, across. measured: mean diameter of a seminiferous tubule about 180 um (Holstein, Schulze and Davidoff 2003, Reprod Biol Endocrinol 1:107 (PMC293421); https://pmc.ncbi.nlm.nih.gov/articles/PMC293421/) */
  TUBULE: 200,
  /** cells, across: spermatogonium, primary spermatocyte, round spermatid, Leydig cell. measured: isolated human spermatogonia 9-12 um, primary (pachytene) spermatocytes 14-16 um, round spermatids 6-8 um (Yao et al. 2017, Mol Ther Nucleic Acids; https://pmc.ncbi.nlm.nih.gov/articles/PMC5645173/); Leydig cells 20-30 um (Histology Guide, a teaching atlas; https://histologyguide.com/slideview/MH-178a-testis/19-slide-1.html) */
  GONIUM: 12, CYTE: 16, TID: 8, LEYDIG: 20,
  /** sperm: head and tail. measured: head 4-5 um; spermatozoon 60 um long; tail = middle piece about 5 + principal piece about 45 + end piece 5 um (Holstein et al. 2003 (PMC293421); UNSW Embryology BGDA Practical, Male Reproductive Tract Histology; https://embryology.med.unsw.edu.au/embryology/index.php/BGDA_Practical_-_Male_Reproductive_Tract_Histology) */
  SPERM: [5, 50] as [number, number],
  /** capillary. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 9,
};

function testis() {
  const { U } = T, rand = rng(61), R = T.TUBULE / 2, L = 72, zs = [-30, -18, -6, 6, 18, 30], N = 12;
  const pol = (r: number, a: number, z: number) => V(r * Math.cos(a), r * Math.sin(a), z);
  const clear = (r: number, a: number, gap: number) => { const d = Math.abs(((a / (2 * Math.PI)) * N + 0.5) % 1 - 0.5) * (2 * Math.PI / N) * r; return d > gap; };
  const ringOf = (r: number, size: number, gap: number, out: THREE.BufferGeometry[], seg = 8) => {
    let best = V(0, 0, -99);
    for (const z of zs) { const n = Math.floor((2 * Math.PI * r) / (size * 1.12)); for (let k = 0; k < n; k++) { const a = ((k + (z / 12) * 0.37) / n) * 2 * Math.PI; if (!clear(r, a, gap)) continue; const p = pol(r + (rand() - 0.5) * 1.5, a, z + (rand() - 0.5) * 2); out.push(blob(size / 2, size / 2, size / 2, p.x, p.y, p.z, seg)); if (z === 30 && p.x < 0 && p.y > best.y) best = p; } }
    return best;
  };
  const gonia: THREE.BufferGeometry[] = [], cytes: THREE.BufferGeometry[] = [], tids: THREE.BufferGeometry[] = [], sperm: THREE.BufferGeometry[] = [], sert: THREE.BufferGeometry[] = [], leydig: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [];
  const gAt = ringOf(R - 8, T.GONIUM, 9, gonia), cAt = ringOf(R - 24, T.CYTE, 10, cytes, 10), tAt = ringOf(R - 39, T.TID, 6, tids, 6); ringOf(R - 48, T.TID, 5, tids, 6);
  for (const z of [-24, 0, 24]) for (let k = 0; k < N; k++) { const a = (k / N) * 2 * Math.PI; sert.push(stick(pol(R - 3, a, z), pol(R - 62, a, z), 6, 8, true, 2.4), blob(7, 7, 5, 0, 0, 0, 8).rotateZ(a).translate(pol(R - 11, a, z).x, pol(R - 11, a, z).y, z)); }
  let sAt = V(0, 0, -99);
  for (const z of zs) for (let k = 0; k < N; k++) for (const off of [-0.2, 0.2]) {
    const a = ((k + 0.5 + off) / N) * 2 * Math.PI, h = pol(R - 59, a, z), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), pol(1, a, 0));
    const tail = [pol(R - 61.5, a, z), pol(R - 72, a + 0.05, z + 1), pol(R - 84, a + 0.12, z + 6), pol(R - 90, a + 0.2, z + 16), pol(R - 92, a + 0.25, z + 30)];
    sperm.push(blob(1.5, T.SPERM[0] / 2, 1, 0, 0, 0, 6).applyQuaternion(q).translate(h.x, h.y, h.z), tube(tail, 0.3, 4, 2));
    if (z === 30 && h.x < 0 && h.y > sAt.y) sAt = h;
  }
  const wall = new THREE.CylinderGeometry(R + 1, R + 1, L, 48, 1, true).rotateX(Math.PI / 2);
  for (const [deg, r] of [[52, R + 27], [176, R + 26], [292, R + 28]]) {
    const a = (deg * Math.PI) / 180, c = pol(r, a, 0);
    for (let k = 0; k < 7; k++) { const p = c.clone().add(V((rand() - 0.5) * 22, (rand() - 0.5) * 22, (rand() - 0.5) * 50)); if (Math.hypot(p.x, p.y) < R + 10) p.multiplyScalar((R + 11) / Math.hypot(p.x, p.y)).setZ(p.z); leydig.push(blob(T.LEYDIG / 2, T.LEYDIG / 2, T.LEYDIG / 2, p.x, p.y, p.z, 8)); }
    const o = pol(r + 17, a + 0.08, 0); caps.push(tube([V(o.x, o.y, -L / 2), V(o.x + 3, o.y - 2, -10), V(o.x - 2, o.y + 2, 12), V(o.x, o.y, L / 2)], T.CAP / 2, 8, 4));
  }
  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, v.y * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`, ld = pol(R + 27, (52 * Math.PI) / 180, 0);
  const parts: MicroPart[] = [
    { id: 'micro-te-gonia', name: 'Spermatogonia', kind: `stem cells · ${um(T.GONIUM)}`, cls: 'organ', color: [0.3, 0.45, 0.7], geometry: fin(merge(gonia)), label: at(gAt, T.GONIUM / 2),
      clue: 'The stem cells of sperm-making, against the outer wall of the tubule. They divide by mitosis from puberty on: one daughter stays a stem cell, the other goes on to meiosis.',
      description: 'The diploid stem cells, resting on the basement membrane. From puberty they divide by mitosis for life: some daughters remain stem cells and others grow into primary spermatocytes. (A woman, by contrast, is born with all her oocytes.)' },
    { id: 'micro-te-cyte', name: 'Primary spermatocytes', kind: `in meiosis I · ${um(T.CYTE)}`, cls: 'organ', color: [0.62, 0.32, 0.6], geometry: fin(merge(cytes)), label: at(cAt, T.CYTE / 2),
      clue: 'The largest cells in the wall of the tubule: diploid cells that have copied their DNA and are in the long first division of meiosis, where crossing over happens.',
      description: 'The largest germ cells: diploid, with their DNA replicated (2n, 4 copies), in the long prophase of meiosis I, when homologous chromosomes pair and cross over. Meiosis I gives two haploid secondary spermatocytes, which are short-lived and divide again at once (meiosis II) to give four spermatids. To get here the cell has passed between the Sertoli cells, through the blood–testis barrier.' },
    { id: 'micro-te-tid', name: 'Spermatids', kind: `haploid · ${um(T.TID)}`, cls: 'organ', color: [0.75, 0.5, 0.25], geometry: fin(merge(tids)), label: at(tAt, T.TID / 2),
      clue: 'Small round haploid cells near the middle of the tubule: the four products of meiosis. They do not divide again; they are reshaped into sperm.',
      description: 'The haploid products of meiosis: four from each primary spermatocyte. They no longer divide. In spermiogenesis each is remodelled into a sperm: the nucleus condenses, the Golgi makes the acrosome, a flagellum grows from a centriole, mitochondria gather round its base and most of the cytoplasm is shed.' },
    { id: 'micro-te-sperm', name: 'Sperm (spermatozoa)', kind: `head ${um(T.SPERM[0])}, tail ${um(T.SPERM[1])}`, cls: 'nerve', color: [0.85, 0.8, 0.5], geometry: fin(merge(sperm)), label: at(sAt, 1),
      clue: 'The finished cells, heads held in the tips of the nurse cells and tails in the lumen. When released here they cannot yet swim.',
      description: 'Finished sperm, their heads still held in the tips of the Sertoli cells and their tails in the lumen. From stem cell to this takes about ten weeks. Released into the lumen, they cannot yet swim: they are carried to the epididymis, where they mature and are stored. The path out: seminiferous tubules, epididymis, vas deferens, ejaculatory duct, urethra, penis ("SEVE(N) UP").' },
    { id: 'micro-te-sertoli', name: 'Sertoli cells', kind: 'nurse cells, wall to lumen', cls: 'fascia', color: [0.4, 0.55, 0.5], geometry: fin(merge(sert)), label: at(pol(R - 30, Math.PI * 0.5, 24), 4),
      clue: 'Tall cells that reach from the wall of the tubule to its lumen and hold the developing sperm. They answer to FSH, feed the germ cells, and seal them off from the blood.',
      description: 'Tall cells spanning the wall from the basement membrane to the lumen, with the germ cells held in pockets of their sides. They nourish and support the germ cells, and are the target of FSH. Tight junctions between neighbours form the blood–testis barrier, which hides the haploid cells (new to the immune system) from it. They secrete inhibin (negative feedback on FSH), androgen-binding protein and, in the fetus, anti-Müllerian hormone.' },
    { id: 'micro-te-leydig', name: 'Leydig cells', kind: `between the tubules · ${um(T.LEYDIG)}`, cls: 'organ', color: [0.75, 0.62, 0.2], geometry: fin(merge(leydig)), label: at(ld, 26),
      clue: 'Cells in the spaces between the tubules, beside the capillaries. Under LH they make testosterone.',
      description: 'The interstitial cells, in clusters between the tubules next to the capillaries. Stimulated by LH they make testosterone from cholesterol; it acts on the Sertoli cells next door (sperm production needs a high local level), gives the male secondary sex characteristics, and feeds back on the hypothalamus and pituitary.' },
    { id: 'micro-te-cap', name: 'Capillaries', kind: `${um(T.CAP)} across`, cls: 'artery', color: [0.7, 0.14, 0.12], geometry: fin(merge(caps)), label: at(pol(R + 45, (292 * Math.PI) / 180 + 0.08, L / 2 - 4)),
      clue: 'They run only in the spaces between the tubules and never enter one: everything the developing sperm receive has to pass through the nurse cells.',
      description: 'Blood vessels run only between the tubules. Nothing reaches the developing sperm except through the Sertoli cells. The testosterone of the Leydig cells leaves by these.' },
    { id: 'micro-te-wall', name: 'Wall of the tubule', kind: `${um(T.TUBULE)} across`, cls: 'ligament', color: [0.6, 0.45, 0.4], geometry: fin(wall), open: true, label: at(pol(R + 1, Math.PI * 0.82, L / 2)),
      clue: 'A basement membrane wrapped in flat, muscle-like cells whose squeezing moves the still-motionless sperm along.',
      description: 'A basement membrane with a few layers of flat contractile (myoid) cells. Their contractions help move the sperm, which cannot yet swim, along the tubule. Each testis holds several hundred tubules, about 250 metres in all, making on the order of a hundred million sperm a day; they work best about 2 °C below body temperature, which is why the testes lie in the scrotum.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. A slice ${L} µm long of a tubule ${T.TUBULE} µm across.`,
    'From the wall inwards the cells are older: spermatogonia (2n) → primary spermatocytes (2n, meiosis I) → secondary spermatocytes (n, not drawn: they last only hours) → spermatids (n) → sperm.',
    'Simplified: the cells are balls set in rings, where in life the stages lie in patches along the tubule; a Sertoli cell is drawn as a tapering column, and its many side pockets are left out.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'testis', title: 'Testis: where sperm are made', view: [0.25, 0.25, 1], study: ['reproductive'], build: testis,
  names: ["Spermatogonia", "Primary spermatocytes", "Spermatids", "Sperm (spermatozoa)", "Sertoli cells", "Leydig cells", "Capillaries", "Wall of the tubule"],
  of: (o) => /^testis|seminiferous/i.test(o.name),
  blurb: 'A seminiferous tubule cut across: stem cells at the wall, meiosis on the way in, sperm at the lumen, and the hormone cells between the tubules.',
};
