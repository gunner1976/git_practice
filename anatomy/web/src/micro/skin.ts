import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, coil as coilIn, type MicroPart, type MicroScene } from './kit.ts';

/**
 * A block of skin. In micrometres, then enlarged by one factor. "reference": the usual value of histology texts
 * (see the README for which were checked against a source).
 */
const K = {
  /** metres of the scene per micrometre: 80 times life size */
  U: 8e-5,
  /** epidermis of thin skin, and its layers from the surface down: corneum, granulosum, spinosum, basale. measured: stratum corneum 18.3 um (forearm), 11.0 um (shoulder), 14.9 um (buttock); cellular epidermis 56.6, 70.3 and 81.5 um; basal layer 15 um in an epidermis of 72 um (Sandby-Moller et al. 2003, Acta Derm Venereol, PubMed 14690333 (search snippet); Burgher et al. 2011, human skin explants (PMC3116716); https://pmc.ncbi.nlm.nih.gov/articles/PMC3116716/). Burgher table read in full text; Sandby-Moller figures seen in a search snippet of https://pubmed.ncbi.nlm.nih.gov/14690333/  */
  STRATA: [20, 10, 55, 15] as [number, number, number, number],
  /** dermis; the fat under it (as much of it as is drawn). measured: dermis 1.68-2.09 mm in adults (thigh, abdomen); subcutis 9.3-22.0 mm (Derraik et al. 2014, PLoS One (PMC3897752), ultrasound in adults with diabetes; https://pmc.ncbi.nlm.nih.gov/articles/PMC3897752). A SEER training page (snippet) gives dermis 1.5-4 mm */
  DERMIS: 1500, FAT: 1300,
  /** hair shaft and follicle. measured: scalp hair diameter 72.02 um (men) and 71.15 um (women) (Kalmoni et al. 2019, Int J Trichology (PMC6385518), Ghanaian subjects; https://pmc.ncbi.nlm.nih.gov/articles/PMC6385518). Only HAIR was properly checked; BioNumbers 114258 gives 60-80 um (snippet). FOLLICLE 200 is not confirmed: the one figure found is 294 +/- 33 um for normal scalp follicles in a small multiphoton study (4 subjects; PMC6428213 table 1, search snippet only), which would make 200 about 30% low. Bulb depth of 3-4 mm was not found */
  HAIR: 70, FOLLICLE: 200,
  /** eccrine sweat gland: its coil, the secretory tubule the coil is wound from, and the length of that tubule. measured: tubule about 40 um across and 3.5 mm long (Taylor and Machado-Moreira 2013, Extrem Physiol Med; https://pmc.ncbi.nlm.nih.gov/articles/PMC3710196/); the coil 500-700 um across is from Wikipedia only (an uncited table) */
  SWEAT: [550, 40, 3500] as [number, number, number],
  /** the duct from the coil to the pore. measured: 50-80 um outside, lumen 10-20 um; the same table gives the secretory tubule as 60-120 um outside, wider than the 40 um used above from another source (Sonner et al. 2015, Biomicrofluidics 9:031301, Table I; https://pmc.ncbi.nlm.nih.gov/articles/PMC4433483/) */
  SWEAT_DUCT: 50,
  /** Meissner corpuscle; Pacinian corpuscle. measured: Meissner 80-150 um long and 20-40 um in diameter; finger corpuscles 108 +/- 24 by 64 +/- 9 um, toes 87 by 34 um; Pacinian about 1 mm, reaching up to 3-4 mm in adult hands (StatPearls: Meissner corpuscle (NBK518980, search snippet); Transl Res Anat 2023 finger and toe study (snippet); BioNumbers 112606 citing Zimmerman et al. 2014, Science; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=112606). Only the BioNumbers page was opened; NCBI Bookshelf, DOAJ and Radiopaedia were blocked, so the Meissner figures and the 1 mm Pacinian length (Radiopaedia) come from search snippets. Pacinian length 1000 is supported; its width of 600 was not found for humans (macaque hand: 88-1240 um wide, PMC1259863 snippet) */
  MEISSNER: [100, 50] as [number, number], PACINIAN: [1000, 600] as [number, number],
  /** a fat cell. measured: adipocyte diameter from 20 um to several hundred um; mean 75-80 um in lean people, about 120 um in severe obesity (Li, Spalding et al. 2022, The regulation of adipocyte growth in white adipose tissue, Front Cell Dev Biol (PMC9723158); https://pmc.ncbi.nlm.nih.gov/articles/PMC9723158) */
  ADIPOCYTE: 100,
};

function skin() {
  const { U } = K, rand = rng(97), Wd = 3000, Dp = 2000;                 // the block: 3 mm wide, 2 mm front to back
  const [c1, c2, c3, c4] = K.STRATA, epi = c1 + c2 + c3 + c4, yD = -epi, yF = yD - K.DERMIS, yB = yF - K.FAT;
  // the layers are drawn as the back half of the block; what lies in them stands free in the front half
  const slab = (top: number, bot: number) => new THREE.BoxGeometry(Wd, top - bot, Dp / 2).translate(0, (top + bot) / 2, -Dp / 4);
  const full = (top: number, bot: number) => new THREE.BoxGeometry(Wd, top - bot, Dp).translate(0, (top + bot) / 2, 0);
  const coil = (start: THREE.Vector3, centre: THREE.Vector3, radius: number, length: number, exit: THREE.Vector3, sep: number, step: number) => coilIn(rand, start, V(0, -1, 0), centre, radius, length, exit, sep, [], step);
  // hair and follicle: slanted, the bulb in the fat
  const fx = -700, base = V(fx - 500, yF - 250, 420), mouth = V(fx, 0, 420), dir = mouth.clone().sub(base).normalize();
  const hair = stick(base.clone().addScaledVector(dir, 120), mouth.clone().addScaledVector(dir, 1500), K.HAIR / 2, 10, true);
  const follicle = merge([stick(base.clone().addScaledVector(dir, 150), mouth, K.FOLLICLE / 2 * 0.62, 14), blob(K.FOLLICLE * 0.62, K.FOLLICLE * 0.8, K.FOLLICLE * 0.62, base.x + dir.x * 60, base.y + dir.y * 60, base.z, 14)]);
  const papilla = blob(55, 80, 55, base.x + dir.x * 20, base.y + dir.y * 20, base.z, 10);
  const at40 = base.clone().lerp(mouth, 0.72), seb: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) seb.push(blob(85, 95, 80, at40.x + 150 + (rand() - 0.5) * 150, at40.y - 60 + (rand() - 0.5) * 160, at40.z + (rand() - 0.5) * 120, 9));
  const arrector = stick(base.clone().lerp(mouth, 0.42).add(V(-70, 0, 0)), V(fx - 1050, yD - 120, 420), 22, 8, true, 55);
  // an eccrine sweat gland: a coil at the bottom of the dermis and a duct winding up to a pore
  const sx = 520, coilC = V(sx, yF + 120, 380), cr = K.SWEAT[0] / 2 - K.SWEAT[1] / 2, cpts = coil(coilC.clone().add(V(0, cr * 0.8, 0)), coilC, cr, K.SWEAT[2], coilC.clone().add(V(0, cr + 5, 0)), 60, 30);
  const duct: THREE.Vector3[] = []; for (let k = 0; k <= 40; k++) { const t = k / 40, y = coilC.y + cr + 5 + t * (0 - coilC.y - cr - 5), wig = y > yD ? 16 : 26; duct.push(V(sx + Math.sin(t * 34) * wig, y, 380 + Math.cos(t * 34) * wig)); }
  const sweat = merge([tube(cpts, K.SWEAT[1] / 2, 6, 1), tube(duct, K.SWEAT_DUCT / 2, 6, 2)]);
  // blood: a deep and a superficial plexus, joined, with loops up into the top of the dermis
  const ves: THREE.BufferGeometry[] = [];
  for (const [y, r, z] of [[yF + 40, 26, 250], [yD - 230, 14, 300]] as [number, number, number][]) { ves.push(tube([V(-Wd / 2, y, z), V(-600, y + 20, z + 40), V(300, y - 20, z - 30), V(Wd / 2, y, z)], r, 8, 6), tube([V(-Wd / 2, y - 40, z + 420), V(-200, y - 30, z + 380), V(700, y - 50, z + 440), V(Wd / 2, y - 40, z + 400)], r * 1.2, 8, 6)); }
  for (let x = -1300; x < 1400; x += 420) ves.push(stick(V(x, yF + 40, 250), V(x + 60, yD - 230, 300), 10, 6));
  const loops: THREE.BufferGeometry[] = [];
  for (let x = -1350; x < 1400; x += 180) loops.push(tube([V(x, yD - 230, 300), V(x + 10, yD - 60, 310), V(x + 30, yD - 22, 320), V(x + 50, yD - 60, 330), V(x + 60, yD - 240, 340)], 5, 5, 4));
  // nerves and receptors
  const trunk = tube([V(-Wd / 2, yF - 80, 700), V(-300, yF - 30, 660), V(600, yF - 60, 700), V(Wd / 2, yF - 40, 680)], 30, 8, 6);
  const free: THREE.BufferGeometry[] = [], meiss: THREE.BufferGeometry[] = [], mAt: THREE.Vector3[] = [];
  for (let x = -1100; x < 1300; x += 600) { const top = V(x + 80, -c1 - c2 - 10, 640); free.push(tube([V(x, yF - 40, 680), V(x + 30, yD - 600, 660), V(x + 60, yD - 60, 650), top], 4, 5, 5)); for (const s of [-1, 1]) free.push(stick(V(x + 60, yD - 20, 650), V(x + 60 + s * 45, -c1 - c2 - 5, 650 + s * 20), 2.5, 4)); }
  for (const x of [-250, 950]) { const c = V(x, yD - K.MEISSNER[0] / 2 - 12, 560); meiss.push(blob(K.MEISSNER[1] / 2, K.MEISSNER[0] / 2, K.MEISSNER[1] / 2, c.x, c.y, c.z, 10), stick(V(x - 40, yF - 50, 690), c.clone().add(V(0, -K.MEISSNER[0] / 2, 0)), 4, 5)); mAt.push(c); }
  const pc = V(1050, yF - 420, 520), pacini: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) pacini.push(new THREE.SphereGeometry(1, 20, 14, Math.PI * 0.5, Math.PI * (k === 3 ? 2 : 1.25)).scale(K.PACINIAN[0] / 2 * (1 - k * 0.2), K.PACINIAN[1] / 2 * (1 - k * 0.2), K.PACINIAN[1] / 2 * (1 - k * 0.2)).translate(pc.x, pc.y, pc.z));
  pacini.push(stick(pc.clone().add(V(-K.PACINIAN[0] / 2 - 300, 120, 100)), pc, 9, 6));
  // melanocytes in the basal layer along the cut edge; fat cells in the front half of the bottom layer
  const melano: THREE.BufferGeometry[] = [], fat: THREE.BufferGeometry[] = [];
  for (let x = -1400; x < 1450; x += 150) melano.push(blob(11, 8, 9, x + rand() * 40, yD + c4 / 2, 6, 7));
  for (let k = 0; k < 420; k++) { const p = V((rand() - 0.5) * (Wd - 120), yF - 70 - rand() * (K.FAT - 140), 60 + rand() * (Dp / 2 - 130)); if (p.distanceTo(pc) < 620 || p.distanceTo(base) < 280) continue; const r = K.ADIPOCYTE / 2 * (0.75 + rand() * 0.5); fat.push(blob(r, r, r, p.x, p.y, p.z, 7)); }

  const lift = 1.35, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, edge = (y: number) => V(-Wd / 2 + 260, y, 2);
  const parts: MicroPart[] = [
    { id: 'micro-sk-corneum', name: 'Stratum corneum', kind: `epidermis · ${um(c1)}`, cls: 'skin', color: [0.75, 0.6, 0.48], geometry: fin(full(0, -c1)), label: at(V(-Wd / 2 + 260, 0, Dp / 2 - 200)),
      clue: 'The surface: twenty or so layers of dead, flattened cells filled with keratin and sealed with lipid. It keeps water in and microbes out, and it is shed all the time.',
      description: 'The outermost layer: dead, flattened cells with no nucleus, filled with keratin and sealed together by lipids. It is the barrier against water loss, abrasion and infection, and is shed and replaced continuously. Much thicker on the palms and soles. The epidermis has no blood vessels: it is fed by diffusion from the dermis.' },
    { id: 'micro-sk-granulosum', name: 'Stratum granulosum', kind: `epidermis · ${um(c2)}`, cls: 'skin', color: [0.62, 0.42, 0.4], geometry: fin(slab(-c1, -c1 - c2)), label: at(edge(-c1 - c2 / 2)),
      clue: 'A few layers of cells that are dying as they make the waterproofing: granules of protein that bundle keratin, and lipid released between the cells.',
      description: 'Three to five layers of flattening cells that are dying. Their granules hold the proteins that bundle keratin and the lipids that are released between the cells to waterproof the skin.' },
    { id: 'micro-sk-spinosum', name: 'Stratum spinosum', kind: `epidermis · ${um(c3)}`, cls: 'skin', color: [0.72, 0.46, 0.42], geometry: fin(slab(-c1 - c2, -c1 - c2 - c3)), label: at(edge(-c1 - c2 - c3 / 2)),
      clue: 'The thickest living layer. Its cells are riveted to each other by desmosomes, which is what gives skin its strength; immune sentinel cells patrol it.',
      description: 'Several layers of living keratinocytes, joined to each other by many desmosomes (the "spines" seen when the cells shrink in preparation). This is where the skin gets its resistance to tearing. Langerhans cells, the skin\'s antigen-presenting cells, live here.' },
    { id: 'micro-sk-basale', name: 'Stratum basale', kind: `epidermis · one layer of cells, ${um(c4)}`, cls: 'skin', color: [0.5, 0.3, 0.26], geometry: fin(slab(-c1 - c2 - c3, -epi)), label: at(edge(-c1 - c2 - c3 - c4 / 2)),
      clue: 'The deepest layer: a single row of dividing stem cells sitting on the basement membrane. Every cell above was born here and takes about a month to reach the surface.',
      description: 'A single layer of dividing stem cells on the basement membrane. Their daughters are pushed up through the layers above, making keratin and dying as they go: about four weeks from here to the surface. From deep to surface: basale, spinosum, granulosum, (lucidum, in thick skin only), corneum.' },
    { id: 'micro-sk-melanocyte', name: 'Melanocytes', kind: 'in the basal layer', cls: 'tendon', color: [0.12, 0.07, 0.05], geometry: fin(merge(melano)), label: at(V(-200, yD + c4 / 2, 16)),
      clue: 'Cells of the deepest layer that make pigment and hand it to their neighbours, where it sits over the nucleus and shields the DNA from ultraviolet light.',
      description: 'Pigment cells among the basal cells, derived from the neural crest. They make melanin and pass it to the keratinocytes, where it caps the nucleus and absorbs ultraviolet light. People differ in how much melanin is made and of which kind, not in the number of melanocytes. UV raises production (tanning).' },
    { id: 'micro-sk-dermis', name: 'Dermis', kind: `${K.DERMIS / 1000} mm`, cls: 'fascia', color: [0.8, 0.55, 0.5], geometry: fin(slab(yD, yF)), label: at(edge(yD - 500)),
      clue: 'The thick layer of dense connective tissue under the surface layer: collagen for strength, elastin for stretch. The vessels, nerves, glands and hair roots are in it.',
      description: 'Dense connective tissue: collagen for strength and elastic fibres for recoil, made by fibroblasts. It carries the blood vessels, lymph vessels, nerves, glands and hair follicles. Its upper, papillary layer pushes ridges up into the epidermis (the fingerprints); its deeper, reticular layer is the bulk. Derived from mesoderm; the epidermis is from ectoderm.' },
    { id: 'micro-sk-hypodermis', name: 'Hypodermis', kind: 'subcutaneous layer', cls: 'fascia', color: [0.88, 0.75, 0.4], geometry: fin(slab(yF, yB)), label: at(edge(yF - 500)),
      clue: 'Not strictly part of the skin: the loose, fatty layer beneath it that insulates, cushions and stores energy, and ties the skin to the muscle below.',
      description: 'The subcutaneous layer: loose connective tissue and fat that anchors the skin to what lies beneath, insulates, cushions and stores energy.' },
    { id: 'micro-sk-fat', name: 'Fat cells (adipocytes)', kind: `${um(K.ADIPOCYTE)} across`, cls: 'nerve', color: [0.92, 0.8, 0.3], geometry: fin(merge(fat)), label: at(V(-300, yF - 500, Dp / 2 - 120)),
      clue: 'Large round cells almost filled by one drop of stored triglyceride. They also release hormones, leptin among them.',
      description: 'Each is almost filled by one droplet of triglyceride, which pushes the nucleus to the edge. Insulin makes them store fat; epinephrine and glucagon make them release fatty acids. They also secrete leptin, which signals satiety.' },
    { id: 'micro-sk-hair', name: 'Hair', kind: `${um(K.HAIR)} across`, cls: 'tendon', color: [0.2, 0.13, 0.08], geometry: fin(hair), label: at(mouth.clone().addScaledVector(dir, 700).add(V(0, 0, K.HAIR / 2))),
      clue: 'A column of dead, keratin-filled cells pushed out of a pit in the skin. It traps a layer of still air when it stands up.',
      description: 'A shaft of dead keratinized cells, growing from the bulb at the bottom of the follicle. In furred animals raised hairs trap air and insulate; in people the effect is only goose bumps.' },
    { id: 'micro-sk-follicle', name: 'Hair follicle', kind: `${K.FOLLICLE / 1000} mm wide, bulb ${Math.round(-(base.y) / 100) / 10} mm down`, cls: 'skin', color: [0.6, 0.38, 0.36], geometry: fin(merge([follicle, papilla])), label: at(base.clone().lerp(mouth, 0.3).add(V(0, 0, K.FOLLICLE * 0.32))),
      clue: 'A tube of the surface layer pushed down deep into the skin. Cells dividing in the bulb at its bottom make the shaft.',
      description: 'A sleeve of epidermis that dips down through the dermis. At its bottom the bulb encloses a papilla of dermis with capillaries; the cells over it divide and build the hair. Follicles are also a reserve of stem cells from which burned or grazed skin regrows.' },
    { id: 'micro-sk-sebaceous', name: 'Sebaceous gland', kind: 'oil gland', cls: 'gland', color: [0.85, 0.7, 0.25], geometry: fin(merge(seb)), label: at(at40.clone().add(V(170, -60, 80))),
      clue: 'It opens into the hair\'s pit and secretes an oil that keeps skin and hair supple. Its cells burst to release it.',
      description: 'Opens into the follicle and secretes sebum, an oily mixture that keeps hair and skin supple and slows the growth of some bacteria. Its cells fill with lipid and burst (holocrine secretion). Androgens stimulate it: blocked, infected glands are acne.' },
    { id: 'micro-sk-arrector', name: 'Arrector pili muscle', kind: 'smooth muscle', cls: 'muscle', color: [0.55, 0.18, 0.18], geometry: fin(arrector), label: at(base.clone().lerp(mouth, 0.42).add(V(-400, 300, 30))),
      clue: 'A small band from the root of the hair up to the underside of the surface layer. Sympathetic nerves make it contract: the hair stands up and the skin dimples.',
      description: 'A bundle of smooth muscle from the follicle to the top of the dermis. When sympathetic nerves fire (cold, fear) it pulls the hair upright and dimples the skin: goose bumps.' },
    { id: 'micro-sk-sweat', name: 'Sweat gland', kind: `coil ${K.SWEAT[0] / 1000} mm, tubule ${um(K.SWEAT[1])}`, cls: 'gland', color: [0.4, 0.6, 0.75], geometry: fin(sweat), label: at(coilC.clone().add(V(0, 0, 200))),
      clue: 'A coiled tube deep in the skin with a duct to a pore at the surface. What it secretes cools the body as it evaporates.',
      description: 'An eccrine gland: a coiled tube in the deep dermis whose duct opens at a pore. Sweat is water with salt; its evaporation takes heat from the skin, the body\'s main way of losing heat when it is hot or working. Sympathetic nerves drive it, unusually with acetylcholine. (Apocrine glands, in the armpit and groin, open into hair follicles instead.)' },
    { id: 'micro-sk-vessels', name: 'Blood vessels', kind: 'two plexuses and capillary loops', cls: 'artery', color: [0.75, 0.12, 0.1], geometry: fin(merge([...ves, ...loops])), label: at(V(300, yD - 250, 270 + 14)),
      clue: 'Two nets of vessels, one deep and one just under the surface layer. Opening the upper one flushes the skin and sheds heat; closing it conserves heat.',
      description: 'A deep and a superficial plexus in the dermis, with capillary loops up into the papillae. The skin\'s blood flow is a thermostat: arterioles dilate to bring warm blood to the surface and lose heat (flushing), and constrict to keep it in (pallor in the cold). Sympathetic nerves control it.' },
    { id: 'micro-sk-nerve', name: 'Free nerve endings', kind: 'pain and temperature', cls: 'nerve', color: [0.9, 0.78, 0.15], geometry: fin(merge([trunk, ...free])), label: at(V(-1020, -c1 - c2 - 10, 640)),
      clue: 'Bare branches of sensory fibres that reach up between the cells of the surface layer. They report pain and temperature.',
      description: 'The bare ends of sensory fibres, which reach up between the cells of the epidermis (the only other nerve endings there are the touch endings on the Merkel cells of the basal layer). They are the receptors for pain (nociceptors) and temperature (thermoreceptors), and for itch.' },
    { id: 'micro-sk-meissner', name: 'Meissner corpuscle', kind: `${K.MEISSNER[0]} by ${um(K.MEISSNER[1])}`, cls: 'nerve', color: [0.85, 0.55, 0.2], geometry: fin(merge(meiss)), label: at(mAt[0].clone().add(V(0, 0, K.MEISSNER[1] / 2))),
      clue: 'A small capsule just under the surface layer, most numerous in the fingertips and lips. It responds to light touch and adapts quickly.',
      description: 'An encapsulated nerve ending in the papillae of the dermis, densest in fingertips and lips. A mechanoreceptor for light touch and slow vibration; it adapts fast, so it reports change, not steady pressure. In life it lies in hairless skin (palms, soles, lips): it is drawn here in the same block as a hair for convenience.' },
    { id: 'micro-sk-pacinian', name: 'Pacinian corpuscle', kind: `about ${K.PACINIAN[0] / 1000} mm long`, cls: 'nerve', color: [0.8, 0.7, 0.45], geometry: fin(merge(pacini)), open: true, label: at(pc.clone().add(V(-K.PACINIAN[0] * 0.3, K.PACINIAN[1] * 0.3, K.PACINIAN[1] * 0.3))),
      clue: 'A large capsule deep in the skin, built in layers like an onion round one nerve ending. It responds to deep pressure and fast vibration.',
      description: 'A large mechanoreceptor deep in the dermis and hypodermis: one nerve ending wrapped in concentric layers, drawn cut open. It responds to deep pressure and rapid vibration, and adapts very quickly.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The block is ${Wd / 1000} mm wide; the epidermis is ${epi / 1000} mm thick (thin skin), the dermis ${K.DERMIS / 1000} mm.`,
    'The layers are drawn in the back half of the block only, so that what lies in them can be seen in the front half; the stratum corneum covers all of it.',
    'Simplified: the boundary between epidermis and dermis is drawn flat (in life it is ridged); the layers of the epidermis are plain slabs, their cells not drawn.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'skin', title: 'Skin', view: [0.35, 0.2, 1], study: ['skin'], build: skin,
  names: ["Stratum corneum", "Stratum granulosum", "Stratum spinosum", "Stratum basale", "Melanocytes", "Dermis", "Hypodermis", "Fat cells (adipocytes)", "Hair", "Hair follicle", "Sebaceous gland", "Arrector pili muscle", "Sweat gland", "Blood vessels", "Free nerve endings", "Meissner corpuscle", "Pacinian corpuscle"],
  of: (o) => o.system === 'integumentary' && (o.tissue === 'skin' || o.tissue === 'hair') && !/^(palm|sole|heel region|palmar surfaces of digits of hand|plantar surfaces of digits of foot)$/i.test(o.name),
  blurb: 'A block of thin skin three millimetres wide: the layers of the epidermis, the dermis and the fat under it, with a hair, glands, vessels and receptors.',
};
