import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The lining of the vagina and of the cervix where it meets the canal: non-keratinised stratified squamous epithelium
 * full of glycogen, with lactobacilli at its surface, giving way across the transformation zone to the simple columnar
 * epithelium of the endocervix. In micrometres, then enlarged by one factor. Sources opened: OpenStax A&P 2e 27.2 ("an
 * inner layer of stratified squamous epithelium that rests on a lamina propria"; "the most predominant type of vaginal
 * bacteria is from the genus Lactobacillus", which "secretes lactic acid, and thus protects the vagina by maintaining an
 * acidic pH (below 4.5)"; "cervical cancer is most often caused by a sexually transmitted infection with human
 * papillomavirus (HPV)"; https://openstax.org/books/anatomy-and-physiology-2e/pages/27-2-anatomy-and-physiology-of-the-ovarian-reproductive-system);
 * Wikipedia, Vagina (last resort: "stratified squamous epithelium that is not keratinized"; "Estrogen induces the
 * intermediate and superficial cells to fill with glycogen"; "Lactobacilli metabolize the sugar into glucose and lactic
 * acid"; pH "normally ranging between 3.8 and 4.5"; "The vaginal mucosa is absent of glands"; HPV 16 and 18 cause 70 % of
 * cervical cancers; https://en.wikipedia.org/wiki/Vagina); Wikipedia, Transformation zone (last resort: "the zone of
 * unstable epithelium between the two junctions"; columnar epithelium exposed to the acid vagina "can undergo physiological
 * metaplasia" to squamous epithelium, at puberty and in pregnancy; "the most common area for cervical cancer to start";
 * https://en.wikipedia.org/wiki/Transformation_zone). Every size here is drawn: none was found in the sources opened.
 */
const Q = {
  /** metres of the scene per micrometre: 1000 times life size */
  U: 1e-3,
  /** the squamous epithelium's thickness (um). Drawn: no measurement was found in the sources opened; it thickens and fills with glycogen under oestrogen and thins after the menopause */
  SQUAMOUS_DRAWN: 180,
  /** a basal cell, and a superficial cell, across (um). Drawn */
  BASAL_DRAWN: 10, SUPERFICIAL_DRAWN: 40,
  /** a columnar cell of the endocervix, tall and wide (um). Drawn */
  COLUMNAR_DRAWN: [32, 8] as [number, number],
  /** a lactobacillus, long and wide (um). Drawn: an ordinary length for the genus (about 0.5–1 µm wide, 1–10 µm long), drawn a little wide so that it shows */
  LACTO_DRAWN: [5, 1.4] as [number, number],
  /** vaginal pH in the reproductive years. measured: below 4.5 (OpenStax 27.2); "normally ranging between 3.8 and 4.5" (Wikipedia, Vagina) */
  PH: [3.8, 4.5] as [number, number],
  /** cervical cancers caused by HPV types 16 and 18, %. measured: 70 (Wikipedia, Vagina, last resort) */
  HPV1618_PCT: 70,
  /** the block: width, depth of lamina propria shown, slice (um). Drawn */
  WIDTH_DRAWN: 520, LP_DRAWN: 90, SLICE_DRAWN: 40,
};

function vagina() {
  const { U } = Q, rand = rng(907), X = Q.WIDTH_DRAWN / 2, Z = Q.SLICE_DRAWN, H = Q.SQUAMOUS_DRAWN;
  // the squamous lining fills x < TZ0; the transformation zone runs TZ0..TZ1; the columnar endocervix x > TZ1
  const TZ0 = 40, TZ1 = 150, thick = (x: number) => (x < TZ0 ? H : x > TZ1 ? Q.COLUMNAR_DRAWN[0] : H + (Q.COLUMNAR_DRAWN[0] * 1.6 - H) * ((x - TZ0) / (TZ1 - TZ0)));
  const basal: THREE.BufferGeometry[] = [], upper: THREE.BufferGeometry[] = [], gly: THREE.BufferGeometry[] = [], nuc: THREE.BufferGeometry[] = [], meta: THREE.BufferGeometry[] = [];
  // squamous: basal and parabasal cells near the basement membrane, then intermediate and superficial cells flattening upwards
  for (let x = -X + 5; x < TZ0; x += Q.BASAL_DRAWN) { basal.push(blob(Q.BASAL_DRAWN / 2 - 0.4, 6, 4, x, 6, 0, 8)); nuc.push(blob(3, 3.6, 1, x, 6, 3.4, 6)); }
  for (let y = 18; y < 40; y += 11) for (let x = -X + 7 + (y % 2) * 5; x < TZ0 - 4; x += 12) { basal.push(blob(5.6, 5.2, 4, x, y, 0, 8)); nuc.push(blob(2.6, 2.6, 1, x, y, 3.2, 6)); }
  for (let y = 46; y < H - 3; ) {
    const f = (y - 46) / (H - 46), w = 18 + (Q.SUPERFICIAL_DRAWN - 18) * f, h = 10 - 6.5 * f;
    for (let x = -X + w / 2 + rand() * 6; x < TZ0 - w / 2; x += w + 0.8) {
      upper.push(blob(w / 2, h / 2, 4, x, y, 0, 10));
      gly.push(blob(w * 0.32, h * 0.3, 1, x - w * 0.08, y, 3.6, 8));
      nuc.push(blob(1.8 - f * 0.8, 1.8 - f * 0.8, 1, x + w * 0.22, y, 4.2, 6));
    }
    y += h + 0.8;
  }
  // shed superficial cells and lactobacilli in the lumen
  const shed: THREE.BufferGeometry[] = [], lacto: THREE.BufferGeometry[] = [], [ll, lw] = Q.LACTO_DRAWN;
  for (let i = 0; i < 5; i++) shed.push(blob(Q.SUPERFICIAL_DRAWN / 2, 2, 4, -X + 40 + i * 70 + rand() * 20, H + 10 + rand() * 20, 0, 10).rotateZ(0));
  for (let i = 0; i < 90; i++) { const x = -X + 8 + rand() * (TZ0 + X - 10), y = H + 3 + rand() * 42, a = rand() * Math.PI; lacto.push(stick(V(x - (Math.cos(a) * ll) / 2, y - (Math.sin(a) * ll) / 2, 2), V(x + (Math.cos(a) * ll) / 2, y + (Math.sin(a) * ll) / 2, 2), lw / 2, 5, true)); }
  // the transformation zone: smaller, less ordered squamous cells (metaplasia) thinning towards the columnar edge, with an HPV-infected cell
  for (let x = TZ0 + 4; x < TZ1; x += 9) { const t = thick(x); for (let y = 5; y < t - 3; y += 8.5) meta.push(blob(4.4, 4, 4, x + (rand() - 0.5) * 2, y, 0, 8)); nuc.push(blob(2.4, 2.4, 1, x, 5, 3.2, 6)); }
  const kx = TZ0 + 30, ky = thick(TZ0 + 30) - 14, koil = merge([new THREE.TorusGeometry(6.4, 1.4, 6, 20).scale(1.3, 1, 0.6).translate(kx, ky, 2.6), blob(3.8, 3.2, 1.2, kx, ky, 3.4, 8)]);
  // the endocervix: one row of tall mucus-secreting columnar cells
  const col: THREE.BufferGeometry[] = [], [ch, cw] = Q.COLUMNAR_DRAWN;
  for (let x = TZ1 + cw / 2; x < X; x += cw) { col.push(box(x - cw / 2 + 0.4, 0, -Z, x + cw / 2 - 0.4, ch, 0)); nuc.push(blob(2.2, 3, 1, x, 6, 0.8, 6)); }
  // the lamina propria and its capillaries (the vagina has no glands)
  const lp = box(-X, -Q.LP_DRAWN, -Z, X, 0, -1), caps: THREE.BufferGeometry[] = [];
  for (const [x, y] of [[-200, -20], [-120, -45], [-40, -22], [30, -50], [110, -24], [200, -40]]) caps.push(tube([V(x - 18, y, -2), V(x, y + 8, 1), V(x + 18, y, -2)], 3.5, 8, 4));
  const wall = box(-X, 0, -Z, X, 1, -6);

  const lift = 1.2 - (H / 2) * U * 0.6, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = 4) => new THREE.Vector3(x * U, y * U + lift, z * U);
  const parts: MicroPart[] = [
    { id: 'micro-va-basal', name: 'Basal and parabasal cells', kind: `${Q.BASAL_DRAWN} µm drawn · the dividing layer`, cls: 'organ', color: [0.42, 0.3, 0.55], geometry: fin(merge(basal)), label: at(-X + 60, 18),
      clue: 'The small, crowded cells on the basement membrane at the bottom of the lining, which divide to replace the cells shed from its surface.',
      description: 'The basal layer, on the basement membrane, and the parabasal cells just above it: small cells with large nuclei that divide and push their daughters upwards. The lining renews itself from here every few days, the superficial cells being shed into the lumen. After the menopause, with little oestrogen, the lining is mostly these cells: thin, pale and easily injured (vaginal atrophy).' },
    { id: 'micro-va-upper', name: 'Intermediate and superficial cells', kind: `flattening to ${Q.SUPERFICIAL_DRAWN} µm drawn · not keratinised`, cls: 'organ', color: [0.82, 0.55, 0.6], geometry: fin(merge(upper)), label: at(-X + 120, H * 0.7),
      clue: 'The broad, flattened cells of the upper lining: they keep their nuclei to the surface and carry no tough horny layer, unlike skin.',
      description: 'Non-keratinised stratified squamous epithelium (OpenStax 27.2; Wikipedia, Vagina): the cells flatten as they rise but keep their nuclei, which shrink to dark dots in the superficial cells, and there is no dead keratin layer as on the skin. It is a wet, wear-resistant lining with no glands (the moisture comes from the cervix and from fluid crossing the wall). The ectocervix is covered by the same epithelium, continuous with the vagina\'s; a Pap smear scrapes these cells from the cervix.' },
    { id: 'micro-va-gly', name: 'Glycogen', kind: 'pale stores in the cytoplasm · under oestrogen', cls: 'organ', color: [0.95, 0.9, 0.78], geometry: fin(merge(gly)), label: at(-X + 200, H * 0.55),
      clue: 'The pale store of sugar filling the upper cells of the lining when oestrogen is high; bacteria feed on it once the cells are shed.',
      description: 'Oestrogen makes the intermediate and superficial cells fill with glycogen (Wikipedia, Vagina): their cytoplasm looks pale and empty in an ordinary section and stains with iodine (the basis of the Schiller test on the cervix). Shed into the lumen, the cells release it; α-amylase in the vaginal fluid cuts it into maltose and other short sugars, which the lactobacilli ferment. With less oestrogen (before puberty, after the menopause) there is little glycogen, fewer lactobacilli and a higher pH.' },
    { id: 'micro-va-nuc', name: 'Nuclei', kind: 'shrinking upwards in the squamous lining', cls: 'vein', color: [0.25, 0.15, 0.4], geometry: fin(merge(nuc)), label: at(-X + 30, 6, 5),
      description: 'The nuclei of the lining: large in the dividing basal cells, smaller and darker (pyknotic) in the superficial cells, which keep them because the lining does not keratinise. In the endocervix they sit at the base of the columnar cells.' },
    { id: 'micro-va-shed', name: 'Shed superficial cells', kind: 'in the lumen', cls: 'organ', color: [0.85, 0.62, 0.66], geometry: fin(merge(shed)), label: at(-X + 110, H + 18),
      clue: 'Flat cells come off the surface of the lining into the space it lines; their glycogen feeds the bacteria there.',
      description: 'Superficial cells shed from the surface, their glycogen set free in the vaginal fluid. Under the microscope (a wet mount, a Pap smear) they are the large flat cells with small nuclei; covered by bacteria they are the "clue cells" of bacterial vaginosis.' },
    { id: 'micro-va-lacto', name: 'Lactobacilli', kind: `rods · drawn ${Q.LACTO_DRAWN[0]} × ${Q.LACTO_DRAWN[1]} µm (real ones about 0.5–1 µm wide, 1–10 µm long)`, cls: 'organ', color: [0.3, 0.55, 0.8], geometry: fin(merge(lacto)), label: at(-X + 220, H + 30),
      clue: 'The rod-shaped bacteria that dominate a healthy lumen: they turn the sugar of shed cells into an acid that keeps other microbes out.',
      description: `Lactobacillus, the main genus of the healthy vagina in the reproductive years (OpenStax 27.2): rod-shaped, Gram-positive bacteria that ferment the sugars cut from the glycogen of shed cells (mostly by the host's α-amylase in the vaginal fluid: most vaginal lactobacilli cannot break glycogen down themselves) into lactic acid, holding the pH at about ${Q.PH[0]} to ${Q.PH[1]} (OpenStax: below 4.5; Wikipedia). The acid, with hydrogen peroxide and other products, keeps other organisms from growing. Antibiotics, a high pH or low oestrogen lose them: bacterial vaginosis (Gardnerella; a pH above 4.5, a fishy odour, clue cells) or a Candida infection.` },
    { id: 'micro-va-lp', name: 'Lamina propria', kind: 'connective tissue, rich in vessels · no glands', cls: 'organ', color: [0.78, 0.6, 0.6], geometry: fin(merge([lp, wall])), label: at(-X + 60, -Q.LP_DRAWN * 0.6),
      clue: 'The loose connective tissue just under the lining, rich in small vessels but without any glands.',
      description: 'A thin layer of connective tissue under the epithelium, rich in blood vessels and lymphatics, with no glands (Wikipedia, Vagina). Under it (not drawn) lies the smooth muscle layer and then the outer connective tissue. In arousal fluid crosses from its vessels through the epithelium (transudation) and lubricates the lumen.' },
    { id: 'micro-va-cap', name: 'Capillaries', kind: '7 µm drawn', cls: 'artery', color: [0.75, 0.2, 0.2], geometry: fin(merge(caps)), label: at(-40, -22),
      description: 'Capillaries of the lamina propria. The epithelium has none: its cells are fed by diffusion from these, which is one reason a thick squamous lining is pale.' },
    { id: 'micro-va-meta', name: 'Squamous metaplasia (transformation zone)', kind: `${TZ1 - TZ0} µm wide here · drawn`, cls: 'organ', color: [0.7, 0.5, 0.65], geometry: fin(merge(meta)), label: at((TZ0 + TZ1) / 2, thick((TZ0 + TZ1) / 2) * 0.5),
      clue: 'A band on the cervix where glandular lining exposed to the acid of the canal below has been replaced by young, less orderly flat-cell lining: the place where cervical cancer most often begins.',
      description: 'The transformation zone of the cervix: the unstable band between the original junction of squamous and columnar epithelium and the new one (Wikipedia, Transformation zone). At puberty and in pregnancy, under oestrogen, the columnar epithelium of the canal turns outwards onto the ectocervix, where the acid of the vagina makes it change into squamous epithelium (metaplasia). These immature, dividing cells are the easiest for human papillomavirus to infect, and it is where most cervical cancers begin, so a Pap smear or HPV test must sample it.' },
    { id: 'micro-va-koil', name: 'Koilocyte (HPV-infected cell)', kind: 'a clear halo round a wrinkled nucleus', cls: 'organ', color: [0.98, 0.96, 0.92], geometry: fin(koil), label: at(kx + 8, ky + 4),
      clue: 'A cell of the lining with a clear halo round a dark, wrinkled nucleus: the mark of the virus that causes most cervical cancer.',
      description: `A koilocyte: a squamous cell infected by human papillomavirus, its nucleus enlarged, dark and wrinkled, with a clear halo of cytoplasm round it, seen on a Pap smear. HPV causes most cervical cancers (OpenStax 27.2); types 16 and 18 cause about ${Q.HPV1618_PCT} % (Wikipedia, Vagina). Their proteins E6 and E7 inactivate the tumour suppressors p53 and Rb respectively, so infected cells keep dividing with damaged DNA; most infections clear, a persistent one can progress through dysplasia (CIN) to cancer over years. Vaccination before exposure, and screening of the transformation zone, prevent most of it.` },
    { id: 'micro-va-col', name: 'Columnar epithelium of the endocervix', kind: `one row · ${Q.COLUMNAR_DRAWN[0]} µm tall drawn`, cls: 'organ', color: [0.6, 0.45, 0.7], geometry: fin(merge(col)), label: at(TZ1 + 60, Q.COLUMNAR_DRAWN[0] - 6),
      clue: 'A single row of tall mucus-making cells lining the canal of the cervix, above the junction with the flat-cell lining.',
      description: 'The cervical canal is lined by a single layer of tall columnar cells that secrete mucus, into deep clefts (the cervical "glands"). The mucus changes through the cycle: thin and stretchy at ovulation under oestrogen, letting sperm through; thick under progesterone. Where this lining meets the squamous lining is the squamocolumnar junction; columnar epithelium seen on the ectocervix (an ectropion) is red and fragile, and it is where metaplasia happens.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size, the lactobacilli drawn a little wider than real ones. Every size here is drawn: no thickness of the human vaginal or cervical epithelium was found in the sources opened. The squamous lining is drawn ${H} µm thick.`,
    'From left to right: the squamous lining of the vagina and ectocervix, the transformation zone, and the columnar lining of the cervical canal. In the body the transformation zone lies on the cervix, round its opening (the external os), not on the vaginal wall: they are drawn side by side to compare.',
    `The vaginal pH in the reproductive years: ${Q.PH[0]} to ${Q.PH[1]} (OpenStax 27.2; Wikipedia). Higher before puberty and after the menopause, when oestrogen, glycogen and lactobacilli are low.`,
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'vagina', title: 'Vaginal and cervical epithelium', view: [0, 0.05, 1], study: ['reproductive'], build: vagina,
  names: ["Basal and parabasal cells", "Intermediate and superficial cells", "Glycogen", "Nuclei", "Shed superficial cells", "Lactobacilli", "Lamina propria", "Capillaries", "Squamous metaplasia (transformation zone)", "Koilocyte (HPV-infected cell)", "Columnar epithelium of the endocervix"],
  of: (o) => /^vagina$|^vaginal orifice$|^cervix of uterus$|^vestibule of vagina$/i.test(o.name),
  blurb: 'The non-keratinised stratified squamous lining of the vagina and ectocervix, its upper cells full of glycogen under oestrogen and lactobacilli at its surface holding the pH near 4, then the transformation zone of the cervix, where HPV acts, and the columnar lining of the cervical canal.',
};
