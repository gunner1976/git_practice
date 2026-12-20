import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, stick, through, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * A serous membrane, as a slice through both of its layers and the film of fluid between them: drawn as the pleura (the
 * parietal layer on the chest wall above, the visceral layer on the lung below); the pericardium, the peritoneum and the
 * tunica vaginalis are built the same way. In micrometres, then enlarged by one factor. Sources opened:
 *   Wikipedia, Mesothelium (last resort): mesothelial cells release "factors to promote the disposition and clearance of fibrin (such as
 *   plasminogen)".
 *   OpenStax A&P 2e 4.1 (https://openstax.org/books/anatomy-and-physiology-2e/pages/4-1-types-of-tissues): "A serous membrane
 *   is an epithelial membrane composed of mesodermally derived epithelium called the mesothelium that is supported by connective
 *   tissue"; "Serous fluid secreted by the cells of the thin squamous mesothelium lubricates the membrane and reduces abrasion
 *   and friction between organs"; the two pleura and the pericardium in the thorax, the peritoneum in the abdomen, which
 *   "forms double sheets of mesenteries". 4.2: "The mesothelium is a simple squamous epithelium".
 *   OpenStax 22.2 (pages/22-2-the-lungs): visceral and parietal pleura, the pleural cavity between them; "Pleural fluid is
 *   secreted by mesothelial cells from both pleural layers"; it "creates surface tension that helps maintain the position of
 *   the lungs against the thoracic wall". 19.1 (pages/19-1-heart-anatomy): the serous pericardium, its parietal and visceral
 *   (epicardium) layers, mesothelium "reinforced with loose, irregular, or areolar connective tissue"; cardiac tamponade.
 *   23.1 (pages/23-1-overview-of-the-digestive-system): parietal and visceral peritoneum; "A few milliliters of watery fluid";
 *   peritonitis; the folds carry "blood vessels, lymphatic vessels, and nerves".
 *   Wang et al. 2022, Mechanisms of Peritoneal Mesothelial Cells in Peritoneal Adhesion, Biomolecules 12:1498 (PMC9599397): under the mesothelial cells "the basement membrane and interstitial
 *   ... tissue, including collagen fibers, blood vessels, and fibroblasts"; "apical microvilli"; "The junction of two or more
 *   PMCs forms stomata ... which lead to the submesothelial lymphatic system"; the glycocalyx on the microvilli "creates a
 *   lubricating environment"; adhesions need "damage to PMCs and the exposure of the basement membrane".
 *   Wikipedia, Pulmonary pleurae (last resort, for sizes): "a space of about 15 μm"; mesothelial cells "with microvilli up to
 *   6 μm"; "two poorly defined layers of elastin-rich laminae" beneath; adipocytes in the costal parietal subserosa. (It also
 *   says the mesothelium has no basement membrane; the two reviews above, and Wikipedia, Mesothelium, say it rests on a thin
 *   one, and that is drawn.)
 *   Merck Manual Professional, Pleural Effusion (https://www.merckmanuals.com/professional/pulmonary-disorders/mediastinal-and-
 *   pleural-disorders/pleural-effusion): "Normally, 10 to 20 mL of pleural fluid"; transudates from "increased hydrostatic
 *   pressure and decreased plasma oncotic pressure", heart failure the commonest; exudates from "increased capillary
 *   permeability"; Light's criteria, any one of three. Merck, Mesothelioma (.../environmental-and-occupational-pulmonary-
 *   diseases/mesothelioma): "almost always caused by asbestos exposure"; "a long latency of 30 to 50 years"; "Up to 90% ...
 *   arise in the pleura", most others in the peritoneum, uncommonly the pericardium and tunica vaginalis.
 */
const S = {
  /** metres of the scene per micrometre: 2000 times life size */
  U: 2e-3,
  /** the space between the two layers, µm. measured: "a space of about 15 μm" (Wikipedia, Pulmonary pleurae, citing a review; last resort) */
  GAP: 15,
  /** a mesothelial cell across, µm. measured: reactive mesothelial cells "range from 15 to 30 µm (but may be up to 50 µm)" in diameter, in cytology (Shidham and Bedrossian 2021, CytoJournal 18:31 (PMC8813612)); flattened in the lining they are wider than they are tall. 25 is drawn, inside the range */
  CELL: 25,
  /** how long the microvilli are, µm. measured: "up to 6 μm" (Wikipedia, Pulmonary pleurae). Drawn shorter, 3 µm, so that those of the two layers do not meet across the 15 µm space */
  MICROVILLI_MAX: 6, MICROVILLI_DRAWN: 3,
  /** a microvillus across, µm. Drawn: about 0.1 µm in life (as on other cells), drawn four times thicker so that they show */
  MICROVILLUS_DRAWN: 0.4,
  /** how thick a flat mesothelial cell is, and its nucleus, µm. Drawn: no measurement was found in the sources opened */
  CELL_THICK_DRAWN: 1.6, NUCLEUS_DRAWN: [10, 3, 7] as [number, number, number],
  /** the basement membrane, µm. Drawn: thin (well under 1 µm), drawn 0.6 */
  BASEMENT_DRAWN: 0.6,
  /** the submesothelial connective tissue drawn under each layer, µm. Drawn: no thickness was taken from a source */
  CT_DRAWN: 45,
  /** a capillary and a lymphatic in it, µm across. measured: capillary lumen 5-10 µm (OpenStax A&P 2e 20.1, as in vessels.ts). The lymphatic is drawn */
  CAP: 8, LYMPH_DRAWN: 22,
  /** normal pleural fluid, mL in each pleural space, and its protein (g/dL). measured: "Normally, 10 to 20 mL of pleural fluid, similar in composition to plasma but lower in protein (< 1.5 g/dL" (Merck, Pleural Effusion) */
  FLUID_ML: [10, 20] as [number, number], FLUID_PROTEIN_BELOW: 1.5,
  /** Light's criteria, exudate if any one: fluid:serum protein ≥ 0.5, fluid:serum LDH ≥ 0.6, fluid LDH ≥ two thirds of the upper limit of normal for serum; together 98 % sensitive and 77 % specific for an exudate. measured: Merck, Pleural Effusion, table "Criteria for Identifying Exudative Pleural Effusions" (data from Light 2002, N Engl J Med 346:1971) */
  LIGHT_PROTEIN: 0.5, LIGHT_LDH: 0.6, LIGHT_LDH_ULN: '2/3', LIGHT_SENS: 98, LIGHT_SPEC: 77,
  /** mesothelioma: latency after asbestos, years, and the share arising in the pleura. measured: "a long latency of 30 to 50 years"; "Up to 90% of malignant mesotheliomas arise in the pleura" (Merck, Mesothelioma) */
  LATENCY: [30, 50] as [number, number], PLEURAL_PCT: 90,
  /** the block: width, and thickness of the slice (µm). Drawn */
  BLOCK_DRAWN: [240, 60] as [number, number],
};

/** the layout, in µm from the middle of the fluid film: the parietal layer above, the visceral below */
const G = S.GAP / 2, MV = S.MICROVILLI_DRAWN, CT = S.CT_DRAWN, CTH = S.CELL_THICK_DRAWN, BM = S.BASEMENT_DRAWN;
const TOP = G + CTH + BM + CT, WALL = 14;            // the parietal side ends at TOP; the body wall (drawn as a band) above it
/** where the visceral side is moved to while an effusion holds the layers apart (µm). Drawn */
const APART_DRAWN = 60;

function serosa() {
  const { U } = S, rand = rng(4021), [W, D2] = S.BLOCK_DRAWN, D = D2 / 2, x0 = -W / 2;
  /** one layer of mesothelium: flat cells in a pavement, their nuclei bulging towards the space, and the microvilli on their free face. `s` is +1 for the parietal layer (facing down), -1 for the visceral (facing up) */
  const layer = (s: number) => {
    const cells: THREE.BufferGeometry[] = [], villi: THREE.BufferGeometry[] = [], face = s * G, mid = s * (G + CTH / 2);
    for (let i = 0; i * S.CELL < W; i++) for (let k = 0; k * S.CELL < D2; k++) {
      const cx = x0 + (i + 0.5) * S.CELL + (rand() - 0.5) * 3, cz = -D + (k + 0.5) * S.CELL + (rand() - 0.5) * 3;
      cells.push(blob(S.CELL / 2 - 0.4, CTH / 2, S.CELL / 2 - 0.4, cx, mid, cz, 14));
      const [nx, ny, nz] = S.NUCLEUS_DRAWN;
      cells.push(blob(nx / 2, ny / 2, nz / 2, cx + (rand() - 0.5) * 4, s * (G + ny * 0.25), cz, 12));
    }
    for (let n = 0; n < 520; n++) {
      const x = x0 + 1 + rand() * (W - 2), z = -D + 1 + rand() * (D2 - 2), l = MV * (0.6 + 0.4 * rand());
      villi.push(stick(V(x, face, z), V(x + (rand() - 0.5) * 0.6, face - s * l, z + (rand() - 0.5) * 0.6), S.MICROVILLUS_DRAWN / 2, 4, false));
    }
    return { cells: merge(cells), villi: merge(villi) };
  };
  const par = layer(1), vis = layer(-1);
  const bm = (s: number) => box(x0, s > 0 ? G + CTH : -G - CTH - BM, -D, x0 + W, s > 0 ? G + CTH + BM : -G - CTH, D);
  // the submesothelial connective tissue of each layer: ground substance with collagen fibres, two elastic laminae, fibroblasts
  const ct = (s: number) => {
    const y0 = s * (G + CTH + BM), y1 = s * (G + CTH + BM + CT), lo = Math.min(y0, y1), hi = Math.max(y0, y1);
    const ground = box(x0, lo, -D, x0 + W, hi, D - 10), coll: THREE.BufferGeometry[] = [], elast: THREE.BufferGeometry[] = [], fib: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 26; i++) {
      const y = lo + 3 + rand() * (hi - lo - 6), z = D - 1.5 - rand() * 7, pts: THREE.Vector3[] = [];
      for (let x = x0; x <= x0 + W; x += 20) pts.push(V(x, y + Math.sin(x * 0.05 + i) * 2.5, z));
      coll.push(tube(pts, 0.9 + rand() * 0.6, 5, 2));
    }
    for (const f of [0.3, 0.62]) {                                     // the two elastic laminae: thin wavy sheets of fibres
      const y = y0 + (y1 - y0) * f;
      for (let j = 0; j < 5; j++) { const z = D - 1 - j * 1.2, pts: THREE.Vector3[] = []; for (let x = x0; x <= x0 + W; x += 12) pts.push(V(x, y + Math.sin(x * 0.11 + j) * 1.2, z)); elast.push(tube(pts, 0.45, 4, 2)); }
    }
    for (let i = 0; i < 6; i++) fib.push(blob(9, 1.4, 3, x0 + 20 + i * 38 + rand() * 10, lo + 6 + rand() * (hi - lo - 12), D + 0.5, 8));
    return { ground, coll: merge([...coll, ...fib]), elast: merge(elast) };
  };
  const pct = ct(1), vct = ct(-1);
  // vessels: a capillary in each layer (they make the fluid and take some back), and a lymphatic, in the parietal layer opening by a stoma
  const capP = tube([V(x0, TOP - 30, D - 6), V(-60, TOP - 25, D - 6), V(-40, TOP - 18, D - 5), V(40, TOP - 12, D - 6), V(x0 + W, TOP - 16, D - 6)], S.CAP / 2, 8, 4);
  const capV = tube([V(x0, -TOP + 16, D - 6), V(-30, -TOP + 12, D - 5), V(50, -TOP + 18, D - 6), V(x0 + W, -TOP + 14, D - 6)], S.CAP / 2, 8, 4);
  const lx = 70, ly = G + CTH + BM + 18, lr = S.LYMPH_DRAWN / 2;
  const lymphP = new THREE.TorusGeometry(lr, 1.1, 6, 28).translate(lx, ly, D - lr - 1);
  const lymphPwall = new THREE.CylinderGeometry(lr, lr, 2 * lr, 24, 1, true).rotateX(Math.PI / 2).translate(lx, ly, D - lr - 1);
  const stoma = new THREE.CylinderGeometry(2.4, 2.4, ly - lr - G + 1, 10, 1, true).translate(lx, (G - 1 + ly - lr) / 2, D - 4);
  const lymphV = new THREE.TorusGeometry(lr * 0.8, 1, 6, 24).translate(-80, -(G + CTH + BM + 24), D - lr - 1);
  const lymphVwall = new THREE.CylinderGeometry(lr * 0.8, lr * 0.8, 2 * lr, 20, 1, true).rotateX(Math.PI / 2).translate(-80, -(G + CTH + BM + 24), D - lr - 1);
  // fat cells in the parietal layer's outer part (the costal pleura), and the bands beyond each layer
  const fat = merge([blob(14, 9, 13, -88, TOP - 11, 0, 14), blob(11, 8, 11, -108, TOP - 9, -6, 14)]);
  const wall = box(x0, TOP, -D, x0 + W, TOP + WALL, D), organ = box(x0, -TOP - WALL, -D, x0 + W, -TOP, D);
  const fluid = box(x0, -G, -D, x0 + W, G, D - 0.2);

  // ---- disease, built in place and shown by the motion (hidden at rest). The visceral side is moved down by APART_DRAWN during an effusion
  const effusion = box(x0, -G - APART_DRAWN, -D, x0 + W, G, D - 14);
  const cellsEx: THREE.BufferGeometry[] = [], fibrin: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) cellsEx.push(blob(5, 5, 5, x0 + 10 + rand() * (W - 20), -G - APART_DRAWN + 8 + rand() * (APART_DRAWN + S.GAP - 16), D - 4 - rand() * 10, 10));
  for (let i = 0; i < 16; i++) { const a = V(x0 + rand() * W, -G - APART_DRAWN + rand() * (APART_DRAWN + S.GAP), D - 2 - rand() * 8); fibrin.push(tube([a, a.clone().add(V(14 + rand() * 18, (rand() - 0.5) * 20, 0)), a.clone().add(V(28 + rand() * 24, (rand() - 0.5) * 24, 0))], 0.6, 4, 3)); }
  const bands: THREE.BufferGeometry[] = [];
  for (const bx of [-75, 10, 85]) for (let j = 0; j < 8; j++) bands.push(stick(V(bx + (j - 3.5) * 3, G + CTH + 0.5, D + 0.4 - (j % 2) * 1.6), V(bx + (j - 3.5) * 3 + 4, -G - CTH - 0.5, D + 0.4 - (j % 2) * 1.6), 1.8, 6));   // on the cut face, in front of the film
  const asb: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) { const a = V(x0 + 20 + rand() * (W - 40), G + CTH + BM + 4 + rand() * (CT - 10), D - 1 - rand() * 6), d = V(rand() - 0.5, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.3).normalize(); asb.push(stick(a, a.clone().addScaledVector(d, 18 + rand() * 22), 0.9, 5)); }
  const tumour: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 40; i++) { const x = -110 + rand() * 150, r = 4 + rand() * 4; tumour.push(blob(r, r * (0.8 + rand() * 0.5), r, x, G + CTH - 2 - rand() * 9 - (x > -40 ? 0 : 4), D - 3 - rand() * 10, 10)); }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = D) => new THREE.Vector3(x * U, y * U + lift, z * U);
  const parts: MicroPart[] = [
    { id: 'micro-se-par', name: 'Parietal mesothelium', kind: `one layer of flat cells, about ${S.CELL} µm across`, cls: 'organ', color: [0.6, 0.36, 0.34], geometry: fin(par.cells), label: at(-30, G + 1),
      clue: 'A single layer of flat cells lining the inside of the body wall, facing a sealed cavity; it makes the slippery fluid there.',
      description: `The mesothelium of the parietal layer: one layer of flat (squamous) cells, about ${S.CELL} µm across here (15 to 30 µm in smears of reactive cells), joined edge to edge by tight junctions and resting on a thin basement membrane. It is a simple squamous epithelium of mesodermal origin, lining the body wall of a closed cavity: the parietal pleura on the ribs, diaphragm and mediastinum; the parietal pericardium, fused to the fibrous pericardium; the parietal peritoneum on the abdominal wall.` },
    { id: 'micro-se-vis', name: 'Visceral mesothelium', kind: 'the same flat cells, on the organ', cls: 'organ', color: [0.58, 0.34, 0.36], geometry: fin(vis.cells), label: at(30, -G - 1),
      clue: 'The same single layer of flat cells, but stuck to the surface of the organ itself and moving with it.',
      description: 'The mesothelium of the visceral layer, the same flat cells on the surface of the organ: the visceral pleura on the lung, dipping into its fissures; the visceral pericardium, which is the epicardium of the heart wall; the visceral peritoneum, the serosa of the gut, continuous with the folds (mesenteries and omenta) that carry vessels and nerves to it. The two layers are one continuous sheet, folded back on itself where vessels and airways enter (the hilum of the lung, the roots of the great vessels, the root of a mesentery).' },
    { id: 'micro-se-mv', name: 'Microvilli', kind: `up to ${S.MICROVILLI_MAX} µm long · drawn ${MV} µm`, cls: 'organ', color: [0.66, 0.5, 0.36], geometry: fin(merge([par.villi, vis.villi.clone()])), label: at(-90, G - MV * 0.6),
      clue: 'Fine finger-like projections from the free face of the lining cells, trapping a slippery film of fluid and sugary molecules so that the two surfaces slide.',
      description: `Short, finger-like projections of the apical surface of the mesothelial cells, up to ${S.MICROVILLI_MAX} µm long (drawn ${MV} µm, and thicker than life, so that those of the two layers do not meet across the space). They hold a glycocalyx of glycosaminoglycans, phospholipids and proteins, and the serous fluid trapped among them makes the surfaces slippery. They are drawn on both layers; this label is on those of the parietal layer.` },
    { id: 'micro-se-fluid', name: 'Serous fluid', kind: `a film about ${S.GAP} µm thick · ${S.FLUID_ML[0]} to ${S.FLUID_ML[1]} mL in a pleural space`, cls: 'organ', color: [0.36, 0.5, 0.66], geometry: fin(fluid), label: at(-60, 0),
      clue: 'A thin film of watery liquid between the two layers of the lining, so that the lung (or heart, or gut) glides on the wall without friction.',
      description: `A thin film of watery fluid in the cavity between the two layers: in each pleural space normally only ${S.FLUID_ML[0]} to ${S.FLUID_ML[1]} mL, similar in composition to plasma but lower in protein (below ${S.FLUID_PROTEIN_BELOW} g/dL), and about ${S.GAP} µm thick. It lets the layers glide on each other with almost no friction and, in the chest, its surface tension holds the lung to the chest wall, so that the lung expands when the chest wall and diaphragm move. It is filtered from the capillaries of the layers and drained through stomata into lymphatics. The cavity is a potential space: normally collapsed to this film.` },
    { id: 'micro-se-bm', name: 'Basement membrane', kind: `thin; drawn ${BM} µm`, cls: 'organ', color: [0.62, 0.55, 0.2], geometry: fin(merge([bm(1), bm(-1)])), label: at(-115, G + CTH + BM / 2),
      clue: 'A thin sheet of matrix the lining cells sit on; where the cells are scraped away it is laid bare, and fibrin can stick the two surfaces together.',
      description: 'A thin layer of matrix (type IV collagen and laminin) under the mesothelium, made by it. If the mesothelial cells are injured (by surgery, infection or blood in the cavity), the basement membrane is laid bare and fibrin sticks to it: the first step of an adhesion. One source opened says the pleural mesothelium has none; the reviews opened describe a thin one, as drawn.' },
    { id: 'micro-se-ctp', name: 'Submesothelial connective tissue', kind: `loose: collagen, elastic fibres, fibroblasts · drawn ${CT} µm`, cls: 'fascia', color: [0.44, 0.36, 0.32], geometry: fin(merge([pct.ground, vct.ground])), label: at(-20, G + CTH + BM + CT * 0.5),
      clue: 'The thin layer of loose fibrous tissue under each lining, carrying its blood vessels, lymphatics and nerves.',
      description: 'Loose (areolar) connective tissue under the mesothelium of each layer: ground substance with collagen fibres, elastic fibres and fibroblasts, and the blood capillaries, lymphatics and nerves of the membrane. In the visceral pleura its elastic fibres join those of the lung and share in its recoil. Its thickness here is drawn.' },
    { id: 'micro-se-coll', name: 'Collagen fibres and fibroblasts', kind: 'in the connective tissue', cls: 'fascia', color: [0.66, 0.58, 0.46], geometry: fin(merge([pct.coll, vct.coll])), label: at(60, G + CTH + BM + CT * 0.75),
      description: 'Bundles of type I collagen running along the membrane, made by the fibroblasts (the flat, dark cells among them). After an injury fibroblasts lay down collagen in the fibrin between the layers, turning a sticky fibrin bridge into a permanent fibrous adhesion.' },
    { id: 'micro-se-el', name: 'Elastic laminae', kind: 'two thin sheets of elastic fibres in each layer', cls: 'organ', color: [0.3, 0.12, 0.3], geometry: fin(merge([pct.elast, vct.elast])), label: at(-100, G + CTH + BM + CT * 0.3),
      description: 'Two poorly defined sheets of elastic fibres in the connective tissue of the pleura. In the visceral pleura they are continuous with the elastic fibres of the lung, whose inward recoil, opposed by the chest wall, keeps the pressure in the pleural space below that of the air outside. Drawn dark, as an elastin stain shows them.' },
    { id: 'micro-se-cap', name: 'Capillaries', kind: `${S.CAP} µm`, cls: 'artery', color: [0.62, 0.12, 0.1], geometry: fin(merge([capP, capV])), label: at(-40, TOP - 18),
      clue: 'The small blood vessels under each lining, from which the watery fluid in the cavity is filtered out of the plasma.',
      description: 'Blood capillaries in the connective tissue of each layer. The serous fluid is filtered from them, driven by the balance of hydrostatic and oncotic pressures (Starling forces), mostly on the parietal side. In the chest both the parietal pleura (intercostal and other arteries) and most of the visceral pleura (bronchial arteries) are supplied from the systemic circulation. A rise in capillary pressure (heart failure) or a fall in plasma protein (cirrhosis, the nephrotic syndrome) pushes more fluid out: a transudate.' },
    { id: 'micro-se-lymph', name: 'Lymphatics and stoma', kind: `drawn ${S.LYMPH_DRAWN} µm`, cls: 'organ', color: [0.3, 0.6, 0.3], geometry: fin(merge([lymphP, lymphPwall, stoma, lymphV, lymphVwall])), label: at(lx + lr, ly),
      clue: 'Thin-walled channels under the lining that drain the cavity: fluid, protein and cells leave through small openings between the lining cells.',
      description: 'Lymphatic vessels in the connective tissue. In the parietal layer (most in the diaphragmatic and lower costal pleura, and the peritoneum under the diaphragm) the cavity opens to them through stomata, gaps where two or more mesothelial cells meet, so that fluid, protein and cells are drained out; this is how the fluid turns over and how particles and tumour cells leave the cavity. If they are blocked (by tumour, scarring or a high venous pressure) fluid builds up.' },
    { id: 'micro-se-fat', name: 'Fat cells', kind: 'in the outer part of the parietal pleura on the ribs', cls: 'organ', color: [0.66, 0.56, 0.2], geometry: fin(fat), label: at(-95, TOP - 8),
      description: 'Adipocytes in the outer connective tissue of the parietal pleura on the ribs (the extrapleural fat), between it and the endothoracic fascia. In the peritoneum the folds of the omenta and mesenteries hold much more fat, around their vessels.' },
    { id: 'micro-se-wall', name: 'Body wall (fascia)', kind: 'drawn as a band', cls: 'fascia', color: [0.42, 0.32, 0.3], geometry: fin(wall), label: at(0, TOP + WALL / 2),
      description: 'What the parietal layer lies on: in the chest the endothoracic fascia, then the intercostal muscles and ribs; in the abdomen the transversalis fascia and the muscles of the wall; round the heart the fibrous pericardium. Drawn as a plain band.' },
    { id: 'micro-se-organ', name: 'The organ (lung)', kind: 'drawn as a band', cls: 'organ', color: [0.55, 0.3, 0.34], geometry: fin(organ), label: at(0, -TOP - WALL / 2),
      description: 'What the visceral layer covers, drawn as a plain band: here the lung, just under the visceral pleura (its alveoli are another scene). Round the heart it is the myocardium under the epicardium; in the abdomen the muscular wall of the gut under its serosa.' },
    // disease, hidden at rest
    { id: 'micro-se-eff', name: 'Pleural effusion', kind: 'fluid gathered between the layers · thickness drawn', cls: 'organ', color: [0.4, 0.5, 0.62], geometry: fin(effusion), label: at(-70, -APART_DRAWN / 2),
      clue: 'Too much fluid in the closed space between the two layers of the lining, pushing them apart; it is tapped with a needle and tested to find its cause.',
      description: `Too much fluid in the cavity: a pleural effusion (in the pericardium a pericardial effusion, which can compress the heart, cardiac tamponade; in the peritoneum, ascites). It is told apart by tapping it (thoracentesis) and comparing it with the blood. A transudate (low in protein and LDH) leaks through intact membranes when hydrostatic pressure rises or oncotic pressure falls: heart failure most often, then cirrhosis and the nephrotic syndrome. An exudate (high in protein and LDH, often with cells) comes from inflamed, leaky capillaries or blocked lymphatics: pneumonia (a parapneumonic effusion; frank pus is an empyema), tuberculosis, cancer, pulmonary embolism. Light's criteria call it an exudate if any one holds: fluid:serum protein ≥ ${S.LIGHT_PROTEIN}, fluid:serum LDH ≥ ${S.LIGHT_LDH}, or fluid LDH ≥ ${S.LIGHT_LDH_ULN} of the upper limit of normal for serum (${S.LIGHT_SENS} % sensitive, ${S.LIGHT_SPEC} % specific). How far apart the layers are drawn is a choice.` },
    { id: 'micro-se-ex', name: 'White cells and fibrin (exudate)', kind: 'neutrophils and fibrin strands · drawn', cls: 'organ', color: [0.66, 0.6, 0.2], geometry: fin(merge([merge(cellsEx), merge(fibrin)])), label: at(30, -APART_DRAWN * 0.4),
      clue: 'In an effusion from inflammation, the fluid is rich in protein and full of cells and clotting strands: what makes it cloudy, and what can later glue the layers together.',
      description: 'An exudate: capillaries made leaky by inflammation let out protein (fibrinogen among it) and white cells, so the fluid is cloudy, rich in protein and LDH, and fibrin strands form in it. With bacterial infection (a parapneumonic effusion, then empyema) neutrophils crowd it; in tuberculosis lymphocytes. The fibrin can organise into adhesions. Numbers and places drawn.' },
    { id: 'micro-se-adh', name: 'Fibrous adhesions', kind: 'bands of fibrin, then collagen, between the layers · drawn', cls: 'fascia', color: [0.66, 0.62, 0.5], geometry: fin(merge(bands)), label: at(10, 0),
      clue: 'Bands of scar tissue bridging the two layers of a serous lining after injury or inflammation, so that they no longer slide.',
      description: 'Where the mesothelium has been injured and the basement membrane laid bare, fibrin sticks the layers together; if the fibrin is not cleared (mesothelial cells normally release factors, such as tissue plasminogen activator, that clear it), fibroblasts and vessels grow into it and it becomes a band of collagen: an adhesion. In the peritoneum adhesions follow surgery or peritonitis and can kink the bowel; in the pleura they are made on purpose to stop effusions recurring (talc pleurodesis).' },
    { id: 'micro-se-asb', name: 'Asbestos fibres', kind: 'long, thin mineral fibres · drawn', cls: 'organ', color: [0.15, 0.4, 0.5], geometry: fin(merge(asb)), label: at(-10, G + CTH + BM + CT * 0.45),
      clue: 'Long, thin mineral fibres, once used in insulation, brakes and shipbuilding, that are breathed in, lodge in the lining of the chest and decades later can cause its cancer.',
      description: `Asbestos is a family of fibrous silicates (serpentine: chrysotile; amphibole: crocidolite, amosite and others, the more potent). Inhaled fibres reach the pleura, where they cause benign effusions, pleural plaques and, after a latency of ${S.LATENCY[0]} to ${S.LATENCY[1]} years, mesothelioma. The risk rises with the dose and does not depend on smoking (unlike the lung cancer asbestos also causes, which smoking multiplies). Their number, length and places here are drawn.` },
    { id: 'micro-se-meso', name: 'Malignant mesothelioma', kind: 'a cancer of the mesothelial cells · drawn', cls: 'organ', color: [0.62, 0.3, 0.42], geometry: fin(merge(tumour)), label: at(-60, G - 6),
      clue: 'A rare cancer of the cells lining the chest (and less often the abdomen), almost always after exposure to a fibrous mineral decades earlier.',
      description: `A malignant tumour of the mesothelial cells, almost always caused by asbestos. Up to ${S.PLEURAL_PCT} % arise in the pleura, most of the rest in the peritoneum, a few in the pericardium or the tunica vaginalis. It spreads over the pleural surface as a rind round the lung, with a recurrent exudative effusion, chest pain, breathlessness and weight loss; the commonest type is epithelioid. It is diagnosed by biopsy and is almost always fatal. Its cells and their spread are drawn.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except the microvilli (drawn shorter and thicker than life), the basement membrane and the thickness of the connective tissue (drawn). A slice ${D2} µm thick, ${W} µm across, through both layers of the pleura and the film of fluid, ${S.GAP} µm, between them.`,
    'The same structure is every serous membrane: the pleura round each lung, the serous pericardium round the heart, the peritoneum of the abdomen (with the mesenteries, omenta and the broad ligament, its double folds) and the tunica vaginalis round the testis. Each is a sac: a parietal layer on the wall, a visceral layer on the organ, one continuous sheet folded back at the root. All are closed except the peritoneal cavity in women, which opens to the outside through the uterine tubes, the uterus and the vagina: the egg is released into it at ovulation, and an infection of the tubes can spread into it.',
    'Simplified: the cells are drawn as a regular pavement; the nerves of the membrane are not drawn; the layers beyond (body wall, lung) are plain bands. The effusion, exudate, adhesions, asbestos and mesothelioma are built in place and shown by the motion in turn: their shapes, numbers and extent are drawn.',
  ];
  return { parts, facts };
}

/**
 * The two layers gliding in one breath, then the fluid made and drained, then disease. A diagram: the order is right; the
 * glide distance is chosen and the disease states are still pictures, not their real course.
 */
const GLIDE = {
  /** one breath at rest, s. measured: the adult respiratory rate is "12 to 18 breaths per minute" (OpenStax A&P 2e 22.3, https://openstax.org/books/anatomy-and-physiology-2e/pages/22-3-the-process-of-breathing); 15 a minute is taken */
  BREATH_S: 4,
  /** how far the visceral layer is drawn sliding on the parietal in that breath, µm. Drawn: in life the lung slides by millimetres to centimetres near its base, far more than this block is wide */
  SLIDE_DRAWN: 70,
  /** the seconds the sequence plays in, and the share of it the breath takes. Chosen */
  SHOWN: 40, BREATH_SHARE: 0.2,
  /** where each step begins (share of the sequence). Chosen */
  FLUID_AT: 0.22, TRANS_AT: 0.36, EXUD_AT: 0.48, ADH_AT: 0.64, MESO_AT: 0.8,
};
function gliding(): Motion {
  const g = GLIDE, b = g.BREATH_SHARE, x = g.SLIDE_DRAWN, A = -APART_DRAWN;
  const [W, D2] = S.BLOCK_DRAWN, D = D2 / 2, x0 = -W / 2;
  // the visceral side: what lies below the middle of the film
  const below: [Vec3, Vec3] = [[x0 - 30, -TOP - 2, -D - 4], [x0 + W + 30, -0.01, D + 4]];
  // where the visceral side is, over the sequence: slides in with the breath and back; held apart by the effusion; stuck by adhesions
  const keys = (): { at: number; pos: Vec3; ease?: 'smooth' | 'linear' }[] => [
    { at: 0, pos: [0, 0, 0] }, { at: b * 0.12, pos: [0, 0, 0] }, { at: b * 0.5, pos: [x, 0, 0] }, { at: b * 0.62, pos: [x, 0, 0] }, { at: b, pos: [0, 0, 0] },
    { at: g.TRANS_AT, pos: [0, 0, 0] }, { at: g.TRANS_AT + 0.05, pos: [0, A, 0] }, { at: g.ADH_AT - 0.02, pos: [0, A, 0] }, { at: g.ADH_AT + 0.02, pos: [0, 0, 0] }, { at: 1, pos: [0, 0, 0] }];
  const ride = (part: string, within?: [Vec3, Vec3]): Track => ({ kind: 'keys', part, ...(within ? { within } : {}), keys: keys() });
  const on = (part: string, from: number, to: number): Track => ({ kind: 'keys', part, keys: [{ at: 0, show: false, ease: 'step' }, { at: from, show: true, ease: 'step' }, ...(to < 1 ? [{ at: to, show: false, ease: 'step' as const }] : [])] });
  // the film shears: the half on the visceral side follows it, the parietal half stays
  const slide = through([[0, 0], [b * 0.12, 0], [b * 0.5, 1], [b * 0.62, 1], [b, 0], [1, 0]], 256);
  const capTop = TOP - 16, lx = 70, ly = G + CTH + BM + 18;
  const made: Vec3[][] = [[[-60, capTop, D - 6], [-56, G + 2, D - 3], [-20, 0, D - 3], [30, 0, D - 3], [lx - 2, G, D - 4], [lx, ly - S.LYMPH_DRAWN / 2, D - 4], [lx, ly, D - 6]],
    [[0, capTop + 2, D - 6], [4, G + 2, D - 2], [40, -1, D - 2], [lx + 1, G, D - 4], [lx + 1, ly - S.LYMPH_DRAWN / 2, D - 4]]];
  const P = g.FLUID_AT, tint: Vec3 = [0.95, 0.85, 0.45];
  return {
    kind: 'schematic', seconds: 40 * 365.25 * 86400, shown: g.SHOWN, loop: true, uneven: true, span: 'One breath, the fluid made and drained, then disease',
    scale: `Not to one time scale: the glide is one breath of about ${g.BREATH_S} s (${Math.round(60 / g.BREATH_S)} a minute), played over about ${Math.round(b * g.SHOWN)} s; an effusion gathers over hours to weeks, adhesions over weeks, and mesothelioma follows asbestos by ${S.LATENCY[0]} to ${S.LATENCY[1]} years. Each disease is shown as a still state, not as it grows.`,
    units: { per: S.U, origin: [0, 1.2, 0] },
    note: `A diagram of a serous membrane at work: the visceral layer (on the lung) slides on the parietal layer (on the chest wall) in one breath, on the film of fluid between them, which is drawn shearing; then fluid is filtered from a capillary and drained through a stoma into a lymphatic. The slide is drawn ${x} µm; in life the lung slides by millimetres or more. Then the same membrane with an effusion (transudate, then exudate), adhesions, and asbestos with mesothelioma: what each changes is from OpenStax, Merck and a review (Wang et al. 2022); the shapes are drawn.`,
    phases: [
      { at: 0, name: 'Two layers and a film of fluid', look: ['Serous fluid'],
        text: `A serous membrane is a sac (closed, except the peritoneum in women, open through the uterine tubes): a parietal layer on the wall and a visceral layer on the organ, each one layer of flat mesothelial cells on thin connective tissue, with a film of fluid about ${S.GAP} µm thick between them (${S.FLUID_ML[0]} to ${S.FLUID_ML[1]} mL in each pleural space). Here, the pleura: the chest wall above, the lung below.` },
      { at: b * 0.12, name: 'The lung glides on the wall', look: ['Microvilli', 'Visceral mesothelium'],
        text: 'As the diaphragm and ribs move, the lung slides along the chest wall. The two mesothelial surfaces, slippery with fluid trapped among their microvilli, glide on the film without rubbing; the film shears, the half by each layer moving with it. Its surface tension also holds the lung to the wall, so that the lung follows the chest as it expands. The pericardium does the same for the beating heart, the peritoneum for the moving gut.' },
      { at: P, name: 'The fluid is made and drained', look: ['Capillaries', 'Lymphatics and stoma'],
        text: 'The fluid is a filtrate of plasma, made mostly from the capillaries of the parietal layer by the balance of hydrostatic and oncotic pressures, and taken away through stomata, gaps between the mesothelial cells of the parietal layer, into lymphatics. Made and drained at about the same rate, it stays a thin film.' },
      { at: g.TRANS_AT, name: 'Effusion: a transudate', look: ['Pleural effusion'],
        text: `When filtration outruns drainage, fluid gathers and pushes the layers apart: an effusion. A transudate is clear and low in protein and LDH; it leaks through healthy membranes because the capillary pressure is high or the plasma protein low: heart failure above all, then cirrhosis and the nephrotic syndrome. Treat the cause.` },
      { at: g.EXUD_AT, name: 'Effusion: an exudate (Light\'s criteria)', look: ['White cells and fibrin (exudate)'],
        text: `An exudate comes from inflamed, leaky capillaries or blocked lymphatics: pneumonia, tuberculosis, cancer, pulmonary embolism. It is cloudy, rich in protein and LDH, with white cells and fibrin. Light's criteria: an exudate if fluid:serum protein ≥ ${S.LIGHT_PROTEIN}, fluid:serum LDH ≥ ${S.LIGHT_LDH}, or fluid LDH ≥ ${S.LIGHT_LDH_ULN} of the serum's upper limit of normal (any one; ${S.LIGHT_SENS} % sensitive, ${S.LIGHT_SPEC} % specific).` },
      { at: g.ADH_AT, name: 'Adhesions: the layers stuck together', look: ['Fibrous adhesions'],
        text: 'Where the mesothelium is injured (surgery, infection, blood) the basement membrane is bared and fibrin glues the layers; if it is not dissolved, fibroblasts turn it into collagen bands: adhesions. The layers no longer glide. In the abdomen they follow surgery or peritonitis and can kink the bowel; in the chest they are made on purpose with talc (pleurodesis) to stop effusions recurring.' },
      { at: g.MESO_AT, name: 'Asbestos and mesothelioma', look: ['Asbestos fibres', 'Malignant mesothelioma'],
        text: `Inhaled asbestos fibres lodge in the pleura. After ${S.LATENCY[0]} to ${S.LATENCY[1]} years they can cause malignant mesothelioma, a cancer of the mesothelial cells (up to ${S.PLEURAL_PCT} % in the pleura, most others in the peritoneum), whatever the smoking history. It encases the lung with a recurrent bloody or exudative effusion, chest pain and weight loss, and is almost always fatal.` },
    ],
    tracks: [
      // the visceral side moves; the parietal side stays
      ride('Visceral mesothelium'), ride('The organ (lung)'),
      ride('Microvilli', below), ride('Basement membrane', below), ride('Submesothelial connective tissue', below), ride('Collagen fibres and fibroblasts', below), ride('Elastic laminae', below), ride('Capillaries', below), ride('Lymphatics and stoma', below),
      { kind: 'deform', part: 'Serous fluid', mode: 'shift', origin: [0, G, 0], axis: [0, -1, 0], length: S.GAP, dir: [1, 0, 0], grow: true, curve: slide, amount: x },
      { kind: 'keys', part: 'Serous fluid', keys: [{ at: 0, show: true, ease: 'step' }, { at: g.TRANS_AT + 0.04, show: false, ease: 'step' }, { at: g.ADH_AT + 0.02, show: true, ease: 'step' }] },
      { kind: 'flow', name: 'Fluid filtered from a capillary and drained to a lymphatic (drawn)', paths: made, count: 40, radius: 2.4, colors: [[0.75, 0.2, 0.2], [0.75, 0.85, 1], [0.5, 0.85, 0.5]], emit: [P + 0.01, g.TRANS_AT - 0.03], life: 0.05 },
      // one keys track a part: shown with the effusion, and clouding as it turns to an exudate
      { kind: 'keys', part: 'Pleural effusion', keys: [{ at: 0, show: false, ease: 'step', color: tint, tint: 0 }, { at: g.TRANS_AT + 0.04, show: true, ease: 'step' }, { at: g.EXUD_AT, tint: 0 }, { at: g.EXUD_AT + 0.03, tint: 0.65 }, { at: g.ADH_AT + 0.01, show: false, ease: 'step', tint: 0.65 }, { at: 1, tint: 0 }] },
      on('White cells and fibrin (exudate)', g.EXUD_AT + 0.02, g.ADH_AT + 0.01),
      on('Fibrous adhesions', g.ADH_AT + 0.02, g.MESO_AT),
      on('Asbestos fibres', g.MESO_AT, 1), on('Malignant mesothelioma', g.MESO_AT + 0.05, 1),
    ],
  };
}

/** what is a serous membrane, or a fold or space of one, in the atlas */
export const SEROUS = /^pleura$|^pericardium$|pericardial sinus|omentum|^mesocolon$|^meso-appendix$|^mesentery$|^broad ligament of uterus$|^mesovarium$|^tunica vaginalis$/i;

export const scene: MicroScene = {
  key: 'serosa', title: 'Serous membrane (pleura, pericardium, peritoneum)', view: [0.15, 0.1, 1], study: ['respiratory', 'circulatory', 'digestive'], build: serosa, motion: gliding(),
  names: ["Parietal mesothelium", "Visceral mesothelium", "Microvilli", "Serous fluid", "Basement membrane", "Submesothelial connective tissue", "Collagen fibres and fibroblasts", "Elastic laminae", "Capillaries", "Lymphatics and stoma", "Fat cells", "Body wall (fascia)", "The organ (lung)", "Pleural effusion", "White cells and fibrin (exudate)", "Fibrous adhesions", "Asbestos fibres", "Malignant mesothelioma"],
  of: (o) => SEROUS.test(o.name),
  blurb: 'A serous membrane, as the pleura: two layers of flat mesothelial cells with microvilli, on thin connective tissue with capillaries and lymphatics, and the film of fluid between them. Its motion glides the lung on the chest wall, makes and drains the fluid, then shows an effusion (transudate and exudate, Light\'s criteria), adhesions, and asbestos with mesothelioma.',
};
