import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The adrenal gland, from its capsule to its core. In micrometres, then enlarged by one factor. "reference": the
 * usual value of histology texts (see the README for which were checked against a source).
 */
const D = {
  /** metres of the scene per micrometre: 260 times life size */
  U: 2.6e-4,
  /** thickness of each layer. measured: cortex 1 mm (0.7-1.3 mm); zones about 15% glomerulosa, 75% fasciculata, 10% reticularis (monkey) (WebPathology adrenal histology (cortex, human, search snippet); UNSW Embryology: Adrenal histology 002 (zones, monkey); https://embryology.med.unsw.edu.au/embryology/index.php/File:Adrenal_histology_002.jpg). Cortex thickness figure is human but seen only in a search snippet of https://webpathology.com/images/endocrine/adrenal/adrenal-histology/41608 (page returned 403); another snippet (Springer atlas) gave about 2 mm. Zone percentages on the page I opened are for monkey; a human autopsy study (Bangladesh, IMSEAR, snippet only, host unreachable) gave 14% / 78% / 7.5%, while another snippet put the reticularis at 27-37% of cortical width in men. CAPSULE 100 and MEDULLA 600 were not covered by any source */
  CAPSULE: 100, GLOM: 150, FASC: 800, RETIC: 200, MEDULLA: 600,
  /** a cell of the fasciculata; a cord is drawn two cells wide. measured: 18 um across in the rat (isolated cells) and 17 um in the dolphin; no human figure found (Roskelley and Auersperg 1990, In Vitro Cell Dev Biol 26:493; https://pubmed.ncbi.nlm.nih.gov/2161828/) */
  FASC_CELL: 18,
  /** a sinusoid between cords. measured: 5.5 um (sd 1.8) in the fasciculata of the rat, from casts of the vessels; no human figure found (Nakamura and Masuda 1981, Tohoku J Exp Med 134:203; https://www.jstage.jst.go.jp/article/tjem1920/134/2/134_2_203/_pdf) */
  SINUS: 6,
  /** a vein of the medulla, on its way to the central vein. reference: no measurement found; the central vein itself is 1.7 mm across where it leaves the gland (Matsuura et al., CT; https://www.ctisus.com/learning/journalclub/233137), too wide for this view */
  VEIN: 90,
};

function adrenal() {
  const rand = rng(71), { U } = D, X = 380, zb = -180;
  const y1 = -D.CAPSULE, y2 = y1 - D.GLOM, y3 = y2 - D.FASC, y4 = y3 - D.RETIC, y5 = y4 - D.MEDULLA;
  const zf = [-80, -20, 60, 120, 180];                                    // each layer is cut back further than the one below
  const capsule = new THREE.BoxGeometry(2 * X, D.CAPSULE, zf[0] - zb).translate(0, y1 / 2, (zf[0] + zb) / 2);
  const glom: THREE.BufferGeometry[] = [], fasc: THREE.BufferGeometry[] = [], sinus: THREE.BufferGeometry[] = [], retic: THREE.BufferGeometry[] = [], med: THREE.BufferGeometry[] = [], nerve: THREE.BufferGeometry[] = [];
  for (let x = -X + 30; x < X; x += 60) for (let z = zb + 30; z < zf[1]; z += 58) glom.push(blob(27, D.GLOM / 2 - 4, 27, x + (rand() - 0.5) * 8, (y1 + y2) / 2, z, 10));
  for (let x = -X + 22; x < X; x += 44) for (let z = zb + 20; z < zf[2]; z += 44) {
    fasc.push(new THREE.CylinderGeometry((2 * D.FASC_CELL) / 2, (2 * D.FASC_CELL) / 2, D.FASC, 8).translate(x, (y2 + y3) / 2, z));
    if (x + 22 < X) sinus.push(new THREE.CylinderGeometry(D.SINUS / 2, D.SINUS / 2, y1 - y4, 5, 1, true).translate(x + 22, (y1 + y4) / 2, z + 22));
  }
  const nodes: THREE.Vector3[][][] = [];
  for (let i = 0; i < 16; i++) { nodes.push([]); for (let j = 0; j < 6; j++) { nodes[i].push([]); for (let k = 0; k < 4; k++) nodes[i][j].push(V(-X + 24 + i * 49 + (rand() - 0.5) * 22, y3 - 8 - k * 61 + (rand() - 0.5) * 16, zb + 24 + j * 54 + (rand() - 0.5) * 20)); } }
  for (let i = 0; i < 16; i++) for (let j = 0; j < 6; j++) for (let k = 0; k < 4; k++) { const p = nodes[i][j][k]; if (k < 3) retic.push(stick(p, nodes[i][j][k + 1], 13, 6, true)); if (i < 15 && (i + j + k) % 2) retic.push(stick(p, nodes[i + 1][j][Math.min(3, k + (k % 2))], 12, 6, true)); if (j < 5 && (i + k) % 3 === 0) retic.push(stick(p, nodes[i][j + 1][k], 12, 6, true)); }
  for (let x = -X + 55; x < X; x += 108) for (let z = zb + 50; z < zf[4]; z += 104) for (const y of [y4 - 70, y4 - 200, y4 - 440, y4 - 545]) med.push(blob(48 + rand() * 12, 50 + rand() * 10, 48 + rand() * 12, x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 20, z + (rand() - 0.5) * 30, 10));
  const vy = y4 - 320, vein = [tube([V(-X - 20, vy, 60), V(-150, vy + 15, 80), V(100, vy - 10, 70), V(X + 60, vy, 90)], D.VEIN / 2, 12, 5), tube([V(-200, vy + 150, -40), V(-170, vy + 60, 30), V(-150, vy + 15, 80)], 24, 8, 4), tube([V(180, vy - 170, -30), V(150, vy - 80, 30), V(100, vy - 10, 70)], 24, 8, 4)];
  for (const x of [-242, -66, 110, 286]) nerve.push(tube([V(x - 30, 90, zf[0] + 6), V(x, 20, zf[0] + 5), V(x, y1 + 5, zf[0] + 5), V(x, y1 - 10, zf[1] + 12), V(x, y2 + 5, zf[1] + 12), V(x, y2 - 12, zf[2] + 2), V(x, y3 + 5, zf[2] + 2), V(x, y3 - 14, zf[3]), V(x, y4 + 5, zf[3]), V(x + 10, y4 - 30, zf[4] - 14), V(x + 20, y4 - 70, zf[4] - 6)], 4.5, 6, 4));

  const mid = y5 / 2, lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z: number) => new THREE.Vector3(x * U, (y - mid) * U + lift, z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-ad-capsule', name: 'Capsule', kind: `${um(D.CAPSULE)} thick`, cls: 'organ', color: [0.5, 0.42, 0.4], geometry: fin(capsule), label: at(-250, y1 / 2, zf[0]),
      clue: 'The coat of connective tissue round the gland. Its arteries break up into the capillaries that run inward through all the layers.',
      description: 'A coat of connective tissue. Arteries enter through it all round the gland and feed sinusoids that run inward, through the cortex to the medulla.' },
    { id: 'micro-ad-glom', name: 'Zona glomerulosa', kind: `${um(D.GLOM)} · aldosterone`, cls: 'organ', color: [0.75, 0.5, 0.2], geometry: fin(merge(glom)), label: at(-210, (y1 + y2) / 2, zf[1] + 6),
      clue: 'The thin outermost layer of the cortex, its cells in rounded clusters. It makes the hormone that makes the kidney keep sodium, and it answers to angiotensin II and to potassium.',
      description: 'The outer zone of the cortex: cells in rounded clusters. It makes aldosterone, the main mineralocorticoid, which acts on the distal tubule and collecting duct to reabsorb sodium (and water with it) and secrete potassium and H+: it raises blood volume and pressure. It is driven by angiotensin II (the renin–angiotensin system) and by high plasma potassium, and little by ACTH. "Salt."' },
    { id: 'micro-ad-fasc', name: 'Zona fasciculata', kind: `${um(D.FASC)} · cortisol`, cls: 'organ', color: [0.8, 0.68, 0.25], geometry: fin(merge(fasc)), label: at(-200, (y2 + y3) / 2, zf[2] + (2 * D.FASC_CELL) / 2),
      clue: 'The thick middle layer of the cortex: long straight cords of pale, fat-filled cells. It makes the stress hormone that raises blood glucose and damps the immune system, under ACTH.',
      description: 'The wide middle zone: straight cords of cells, pale with droplets of cholesterol. It makes cortisol, the main glucocorticoid: it raises blood glucose (gluconeogenesis, protein breakdown), and suppresses inflammation and immunity. Driven by ACTH from the anterior pituitary (which is driven by CRH from the hypothalamus); cortisol feeds back on both. "Sugar."' },
    { id: 'micro-ad-retic', name: 'Zona reticularis', kind: `${um(D.RETIC)} · androgens`, cls: 'organ', color: [0.6, 0.3, 0.25], geometry: fin(merge(retic)), label: at(-190, (y3 + y4) / 2, zf[3] + 6),
      clue: 'The innermost layer of the cortex, a network of branching cords. It makes weak male sex hormones, in both sexes.',
      description: 'The inner zone: a network of branching cords. It makes androgens (DHEA and androstenedione), weak ones that are converted elsewhere to testosterone and estrogens; in women they supply about half of the androgen (the ovary the rest), much of it after conversion in other tissues, and nearly all the DHEA sulfate. "Sex." All the hormones of the cortex are steroids, made from cholesterol: they cross the cell membrane and act on receptors inside the cell that change gene transcription.' },
    { id: 'micro-ad-medulla', name: 'Medulla (chromaffin cells)', kind: `${um(D.MEDULLA)} · epinephrine`, cls: 'organ', color: [0.5, 0.3, 0.55], geometry: fin(merge(med)), label: at(-180, y4 - 200, zf[4] - 4),
      clue: 'The core of the gland: in effect a sympathetic ganglion whose cells have no axons, and release their transmitter into the blood as a hormone.',
      description: 'The core: clusters of chromaffin cells. They are modified postganglionic sympathetic neurons (from the neural crest) without axons: when the preganglionic fibres fire, they release epinephrine (about 80%) and norepinephrine into the blood. These are catecholamines, made from tyrosine; they act on receptors at the cell surface, fast and briefly: fight or flight.' },
    { id: 'micro-ad-sinus', name: 'Sinusoids', kind: 'capillaries, cortex to medulla', cls: 'artery', color: [0.7, 0.14, 0.12], geometry: fin(merge(sinus)), label: at(-X + 44, y2 - 250, zf[2] + 6),
      clue: 'They run straight inward between the cords, so the blood that reaches the core has already passed all the outer layers and is rich in cortisol.',
      description: 'Wide capillaries that run inward between the cords. The blood reaching the medulla has passed through the cortex and is rich in cortisol, which the chromaffin cells need to turn norepinephrine into epinephrine (it induces the enzyme, PNMT).' },
    { id: 'micro-ad-vein', name: 'Medullary veins', kind: `${um(D.VEIN)} across · to the central vein`, cls: 'vein', color: [0.28, 0.32, 0.65], geometry: fin(merge(vein)), label: at(X + 40, vy, 90 + D.VEIN / 2),
      clue: 'They gather the blood that has run inward through every layer and join into the single vein by which the gland drains: all its hormones leave this way.',
      description: 'The sinusoids empty into veins in the medulla, which join into one central vein, about 1.7 mm across where it leaves the gland and too large to draw at this scale. It carries the hormones of both cortex and medulla. The right adrenal vein enters the inferior vena cava, the left the renal vein.' },
    { id: 'micro-ad-nerve', name: 'Sympathetic nerve fibres', kind: 'preganglionic, to the medulla', cls: 'organ', color: [0.75, 0.65, 0.1], geometry: fin(merge(nerve)), label: at(-242, y2 - 300, zf[2] + 8),
      clue: 'They pass straight through the outer layers without stopping and end on the cells of the core, releasing acetylcholine.',
      description: 'Preganglionic sympathetic fibres from the spinal cord (by the splanchnic nerves). They pass through the cortex without synapsing and end directly on the chromaffin cells, releasing acetylcholine (nicotinic receptors): the only organ supplied by preganglionic fibres directly.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. From the capsule to the middle of the medulla: ${-y5} µm, of which the cortex is ${D.GLOM + D.FASC + D.RETIC} µm.`,
    'The layers are cut back like steps so that the top of each can be seen. From outside in, the cortex makes "salt, sugar, sex" (aldosterone, cortisol, androgens): the deeper, the sweeter. The medulla makes epinephrine.',
    'Simplified: the cords and clusters are drawn as solid shapes, not cell by cell; the nerve fibres are drawn on the cut face.',
  ];
  return { parts, facts };
}

/**
 * The two answers of the adrenal gland to stress, as motion: a diagram of the order of events. One measurement is from
 * a source (how far a 20-minute stress raises cortisol); the timing of the steps is a drawing choice. 'schematic'.
 */
const STRESS = {
  /** a standard stress in the laboratory (minutes: getting ready, then the task) and what it does to cortisol in saliva. measured: an anticipation period of 10 min and a test period of 10 min (a speech and mental arithmetic before an audience) "reliably led to 2- to 4-fold elevations above baseline" (Kirschbaum, Pirke and Hellhammer 1993, Neuropsychobiology 28:76; abstract read at Europe PMC; https://europepmc.org/article/MED/8255414) */
  TEST_MIN: 20, CORTISOL_FOLD: [2, 4] as [number, number],
  /** epinephrine to norepinephrine as the medulla releases them. quoted: "approximately a 4 to 1 ratio with norepinephrine"; and "Blood flows to each adrenal gland at the adrenal cortex and then drains into the adrenal medulla" (OpenStax Anatomy and Physiology 2e, section 17.6; https://openstax.org/books/anatomy-and-physiology-2e/pages/17-6-the-adrenal-glands) */
  EPI_TO_NOR: 4,
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 32,
  /** Cushing's syndrome (too much cortisol). measured: "The most common cause of Cushing's syndrome is the use of prescribed glucocorticoids"; a pituitary adenoma (Cushing's disease) "is responsible for 70% of endogenous Cushing's syndrome" (Wikipedia, Cushing's syndrome, opened, CC BY-SA; https://en.wikipedia.org/wiki/Cushing%27s_syndrome). ACTH-dependent: "Hypersecretion of ACTH by the pituitary gland (Cushing disease)", "Secretion of ACTH by a nonpituitary tumor, such as small cell carcinoma of the lung"; ACTH-independent: "Therapeutic administration of glucocorticoids", "Adrenal adenomas or carcinomas"; features: "moon face", "Truncal obesity with prominent supraclavicular and dorsal cervical fat pads (buffalo hump)", "Striae", glucose intolerance, hypertension; overnight dexamethasone 1 mg: "Patients with Cushing syndrome virtually always have a higher level"; ACTH: "Undetectable levels suggest a primary adrenal cause", "High levels suggest a pituitary cause or an ectopic source"; high-dose dexamethasone: "Suppression of cortisol on high-dose testing suggests Cushing disease", "lack of suppression suggests an adrenal gland tumor or ectopic ACTH secretion" (Merck Manual Professional, Cushing Syndrome, opened; https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/adrenal-disorders/cushing-syndrome) */
  CUSHING_PITUITARY_PCT: 70, DEX_LOW_MG: 1,
  /** Addison's disease (primary adrenal insufficiency). measured: "Approximately 90% of cases of primary adrenal insufficiency in the United States and Europe are due to autoimmune disease", the rest from granulomas such as tuberculosis and histoplasmosis; low cortisol raises pituitary ACTH and beta-lipotropin, which "has melanocyte-stimulating activity and, together with ACTH, causes the hyperpigmentation"; mineralocorticoid deficiency gives a low serum sodium and a high potassium; pituitary (secondary) insufficiency "does not cause hyperpigmentation" and its electrolytes "are often normal or only mildly deranged"; test: "cosyntropin (synthetic ACTH) 250 mcg IV or IM", and "If peak cortisol levels are < 18 mcg/dL (500 nmol/L) at 30 or 60 minutes, adrenal insufficiency is likely"; crisis (weakness, abdominal, back or leg pain, vascular collapse, renal shutdown; shock and fever): "Hydrocortisone 100 mg is injected IV over 30 seconds and repeated every 6 to 8 hours for the first 24 hours", with "1 L of a 5% dextrose in 0.9% saline solution over 1 to 2 hours" (Merck Manual Professional, Addison Disease, opened; https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/adrenal-disorders/addison-disease). ACTH and the melanocyte-stimulating hormones are cut from one precursor, proopiomelanocortin (POMC), so that in primary adrenal insufficiency "this overproduction can result in hyperpigmentation" (Wikipedia, Proopiomelanocortin, opened, last resort; https://en.wikipedia.org/wiki/Proopiomelanocortin) */
  ADDISON_AUTOIMMUNE_PCT: 90, COSYNTROPIN_UG: 250, CORTISOL_CUT_UG_DL: 18, CORTISOL_CUT_NMOL: 500, HYDROCORTISONE_MG: 100,
  /** Conn's syndrome (primary aldosteronism). measured: caused by an "Adrenal adenoma, usually unilateral, of the glomerulosa or fasciculata cells of the adrenal cortex", less often hyperplasia or carcinoma; "Diastolic hypertension and hypokalemic nephropathy with polyuria and polydipsia are common"; "Hypernatremia, hypervolemia, and a hypokalemic alkalosis may occur"; in many, hypertension is the only sign; plasma aldosterone typically "> 15 ng/dL" with low plasma renin activity; screening: "a ratio of plasma aldosterone (in ng/dL) to plasma renin activity (in ng/mL/hour) > 20", the cut-off depending on the assay; an adenoma is removed laparoscopically; hyperplasia is treated with spironolactone or eplerenone (Merck Manual Professional, Primary Aldosteronism, opened; https://www.merckmanuals.com/professional/endocrine-and-metabolic-disorders/adrenal-disorders/primary-aldosteronism) */
  ALDO_NG_DL: 15, ARR_CUT: 20,
};
function stress(): Motion {
  const y1 = -D.CAPSULE, y2 = y1 - D.GLOM, y3 = y2 - D.FASC, y4 = y3 - D.RETIC, y5 = y4 - D.MEDULLA, zf = [-80, -20, 60, 120, 180], vy = y4 - 320, o = 9;
  const nerve: Vec3[][] = [-242, -66, 110, 286].map((x) => [[x - 30, 90, zf[0] + 6 + o], [x, 20, zf[0] + 5 + o], [x, y1 + 5, zf[0] + 5 + o], [x, y1 - 10, zf[1] + 12 + o], [x, y2 + 5, zf[1] + 12 + o], [x, y2 - 12, zf[2] + 2 + o], [x, y3 + 5, zf[2] + 2 + o], [x, y3 - 14, zf[3] + o], [x, y4 + 5, zf[3] + o], [x + 10, y4 - 30, zf[4] - 14 + o], [x + 20, y4 - 70, zf[4] - 6 + o]] as Vec3[]);
  const vein: Vec3[] = [[-150, vy + 15, 155], [100, vy - 10, 155], [400, vy, 150]];
  const epi: Vec3[][] = [[[-260, vy + 170, 185], ...vein], [[-60, vy - 190, 185], ...vein.slice(1)], [[200, vy + 180, 185], [250, vy, 136], vein[2]], [[-320, vy - 150, 185], ...vein]];
  // the sinusoids of the front row, as they are built: straight down from the capsule to the medulla
  const sx = [-292, -160, -28, 104, 236], zs = 38 + 5;
  const acth: Vec3[][] = sx.map((x) => [[x, y1, zs], [x, y2 - 200, zs + 24]] as Vec3[]);
  const cortisol: Vec3[][] = sx.map((x) => [[x, y2 - 200, zs + 24], [x, y3, zs + 24], [x, y4, zs + 84], [x + 20, vy + 40, 150], [400, vy, 140]] as Vec3[]);
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.7, glow = 0.5): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  // the stress steps take the first 64 % of the sequence (their places as drawn before, times K); then three disease states, a step each
  const [f0, f1] = STRESS.CORTISOL_FOLD, K = 0.72, T = (x: number) => +(x * K).toFixed(4), CUSHING_AT = 0.64, ADDISON_AT = 0.76, CONN_AT = 0.88;
  const glom = (y1 + y2) / 2, aldo: Vec3[][] = sx.map((x) => [[x, glom, zs + 24], [x, y3, zs + 24], [x, y4, zs + 84], [x + 20, vy + 40, 150], [400, vy, 140]] as Vec3[]);
  return {
    kind: 'schematic', seconds: STRESS.TEST_MIN * 60, shown: STRESS.SHOWN_DRAWN, loop: false, span: 'A 20-minute stress, then three disorders', uneven: true,
    units: { per: D.U, origin: [0, 1.2 - (y5 / 2) * D.U, 0] },
    note: 'A diagram of the adrenal gland\'s two answers to stress, drawn on this scene\'s parts: the fast one by nerve to the medulla, the slow one by ACTH in the blood to the cortex. The dots are a marker for the nerve impulse and molecules of hormone, drawn far too large and not tracked. The measurement is of cortisol in the saliva of people given a standard 20-minute stress (Kirschbaum and others 1993).',
    scale: `The two answers are not on one clock, and the steps are shown at equal length. The medulla is driven by nerve impulses and answers almost at once; the cortex is driven by a hormone carried in the blood and answers over minutes: a ${STRESS.TEST_MIN}-minute stress test raises cortisol in saliva ${f0}- to ${f1}-fold. The last three steps (Cushing's syndrome, Addison's disease, Conn's syndrome) are states that last months or years, not part of the 20 minutes.`,
    phases: [
      { at: 0, name: 'Alarm: sympathetic nerves fire', look: ['Sympathetic nerve fibres', 'Capsule'],
        text: 'In sudden stress the hypothalamus drives the sympathetic nervous system. Preganglionic fibres from the thoracic spinal cord run straight through the cortex to the medulla, without the usual relay in a ganglion, and release acetylcholine there.' },
      { at: T(0.2), name: 'The medulla releases epinephrine', look: ['Medulla (chromaffin cells)', 'Medullary veins'],
        text: `The chromaffin cells of the medulla are, in effect, sympathetic postganglionic neurons without axons: they release their transmitter into the blood, where it acts as a hormone. About ${STRESS.EPI_TO_NOR} parts epinephrine to 1 of norepinephrine leave by the medullary veins: heart rate, blood pressure and blood glucose rise. Fast on, fast off.` },
      { at: T(0.46), name: 'ACTH arrives by the blood', look: ['Sinusoids', 'Zona fasciculata'],
        text: 'The slower arm is hormonal: the hypothalamus releases CRH, the anterior pituitary answers with ACTH, and ACTH reaches the cortex in the blood of the sinusoids. This is the hypothalamic-pituitary-adrenal axis.' },
      { at: T(0.6), name: 'The zona fasciculata makes cortisol', look: ['Zona fasciculata', 'Sinusoids'], deeper: 'µ:steroidogenesis',
        text: `ACTH makes the cells of the middle zone turn cholesterol into cortisol. A steroid is not stored: it is made when called for, which is one reason this arm is slow. In a standard ${STRESS.TEST_MIN}-minute stress test cortisol in saliva rises ${f0}- to ${f1}-fold. The outer zone makes aldosterone (driven by angiotensin II and K⁺, not ACTH), the inner zone androgens: salt, sugar, sex, from outside in.` },
      { at: T(0.78), name: 'Cortisol flows through the medulla', look: ['Sinusoids', 'Medulla (chromaffin cells)', 'Medullary veins'],
        text: 'Blood runs from the cortex inward, so the medulla is bathed in cortisol before the blood leaves by the veins. Cortisol raises blood glucose (gluconeogenesis), breaks down protein and damps inflammation and immunity; it also keeps up the enzyme that turns norepinephrine into epinephrine. It shuts off its own drive by holding back CRH and ACTH.' },
      { at: CUSHING_AT, name: 'Too much cortisol: Cushing\'s syndrome', look: ['Zona fasciculata', 'Sinusoids'],
        text: `Not drawn as a time course: cortisol that stays high, whatever its source, gives Cushing's syndrome: a round "moon" face, fat on the trunk and the back of the neck (buffalo hump), stretch marks (striae), high blood glucose and high blood pressure. The commonest cause is steroid drugs (prednisone); by the same feedback they switch the body's own CRH and ACTH off. Of the rest, about ${STRESS.CUSHING_PITUITARY_PCT} % is a pituitary adenoma making ACTH (Cushing's disease); others are an ACTH-making tumour elsewhere (ectopic: small cell lung cancer) or an adrenal tumour making cortisol itself (ACTH low). Testing follows the feedback: ${STRESS.DEX_LOW_MG} mg of dexamethasone at night fails to suppress the morning cortisol; then ACTH low points to the adrenal, ACTH high to the pituitary or an ectopic source, and a high dose of dexamethasone still suppresses a pituitary adenoma (it keeps some feedback) but not an ectopic tumour.` },
      { at: ADDISON_AT, name: 'Too little: Addison\'s disease', look: ['Zona glomerulosa', 'Zona fasciculata', 'Zona reticularis'],
        text: `Not drawn as a time course: when the cortex itself is destroyed (primary adrenal insufficiency; about ${STRESS.ADDISON_AUTOIMMUNE_PCT} % autoimmune in Europe and North America, otherwise mainly tuberculosis and other infections, with haemorrhage, cancer, genetic causes and drugs) all three zones fail. Without cortisol: weakness, weight loss, low blood pressure, low blood glucose. Without aldosterone the kidney loses sodium and keeps potassium: hyponatraemia and hyperkalaemia, and a shrinking blood volume. With no cortisol to hold it back the pituitary makes much more ACTH (blue), cut from the same precursor (POMC) as the melanocyte-stimulating hormones: the skin darkens, in creases, gums and scars. In secondary insufficiency (pituitary failure, or stopping long-term steroids) ACTH is low, so there is no darkening, and aldosterone, run by renin and angiotensin, is kept, so potassium stays near normal. Test: ${STRESS.COSYNTROPIN_UG} µg of synthetic ACTH (cosyntropin); a peak cortisol under about ${STRESS.CORTISOL_CUT_UG_DL} µg/dL (${STRESS.CORTISOL_CUT_NMOL} nmol/L) at 30 or 60 minutes means insufficiency, and a high ACTH says primary. An adrenal crisis (shock, abdominal pain, fever), often set off by an infection or surgery, is treated at once with ${STRESS.HYDROCORTISONE_MG} mg of hydrocortisone into a vein and saline with glucose.` },
      { at: CONN_AT, name: 'Too much aldosterone: primary aldosteronism (Conn\'s)', look: ['Zona glomerulosa', 'Sinusoids'],
        text: `Not drawn as a time course: in primary aldosteronism an adenoma of the cortex (usually on one side; Conn's syndrome), or (more often, now that it is screened for) hyperplasia of both glands, makes aldosterone (green) without being asked by renin. The kidney keeps sodium and water and loses potassium and hydrogen ions: high blood pressure (often the only sign), hypokalaemia (weakness, cramps, passing much urine) and a metabolic alkalosis; the sodium is normal or a little high. The extra volume switches renin off, which is the clue: aldosterone high (over about ${STRESS.ALDO_NG_DL} ng/dL) with renin low, an aldosterone to renin ratio above about ${STRESS.ARR_CUT} (in ng/dL per ng/mL/h; the cut-off depends on the assay). In secondary aldosteronism (renal artery stenosis, heart failure) renin is high too. An adenoma is removed; hyperplasia is treated with the aldosterone blockers spironolactone or eplerenone.` },
    ],
    tracks: [
      { kind: 'flow', name: 'Nerve impulse (a marker, drawn large)', paths: nerve, count: 8, radius: 9, colors: [[1, 0.9, 0.3]], emit: [T(0.03), T(0.06)], life: T(0.16), brightness: 1.6 },
      lit('Sympathetic nerve fibres', [1, 0.85, 0.3], 0, T(0.04), T(0.2), T(0.28), 0.8, 0.7),
      lit('Medulla (chromaffin cells)', [1, 0.5, 0.25], T(0.18), T(0.24), T(0.4), T(0.5), 0.5, 0.4),
      { kind: 'flow', name: 'Epinephrine (drawn far too large)', paths: epi, count: 60, radius: 8, colors: [[1, 0.4, 0.2]], spread: 18, emit: [T(0.22), T(0.4)], life: T(0.14) },
      { kind: 'flow', name: 'ACTH (drawn far too large)', paths: acth, count: 40, radius: 7, colors: [[0.45, 0.7, 1]], spread: 6, emit: [T(0.46), T(0.6)], life: T(0.12) },
      { kind: 'keys', part: 'Zona fasciculata', glow: 0.35, keys: [{ at: T(0.56), color: [1, 0.85, 0.35], tint: 0 }, { at: T(0.64), color: [1, 0.85, 0.35], tint: 0.5 }, { at: CUSHING_AT - 0.02, color: [1, 0.85, 0.35], tint: 0.5 }, { at: CUSHING_AT + 0.02, color: [1, 0.4, 0.3], tint: 0.6 }, { at: ADDISON_AT - 0.02, color: [1, 0.4, 0.3], tint: 0.6 }, { at: ADDISON_AT + 0.02, color: [0.45, 0.42, 0.4], tint: 0.75 }, { at: CONN_AT - 0.02, color: [0.45, 0.42, 0.4], tint: 0.75 }, { at: CONN_AT + 0.02, color: [0.45, 0.42, 0.4], tint: 0 }] },
      // Addison's: the whole cortex greyed (destroyed); Conn's: the glomerulosa lit (an adenoma making aldosterone)
      { kind: 'keys', part: 'Zona glomerulosa', glow: 0.5, keys: [{ at: ADDISON_AT - 0.02, color: [0.45, 0.42, 0.4], tint: 0 }, { at: ADDISON_AT + 0.02, color: [0.45, 0.42, 0.4], tint: 0.75 }, { at: CONN_AT - 0.02, color: [0.45, 0.42, 0.4], tint: 0.75 }, { at: CONN_AT + 0.02, color: [0.45, 1, 0.5], tint: 0.65 }, { at: 0.99, color: [0.45, 1, 0.5], tint: 0.65 }, { at: 1, color: [0.45, 1, 0.5], tint: 0 }] },
      { kind: 'keys', part: 'Zona reticularis', keys: [{ at: ADDISON_AT - 0.02, color: [0.45, 0.42, 0.4], tint: 0 }, { at: ADDISON_AT + 0.02, color: [0.45, 0.42, 0.4], tint: 0.75 }, { at: CONN_AT - 0.02, color: [0.45, 0.42, 0.4], tint: 0.75 }, { at: CONN_AT + 0.02, color: [0.45, 0.42, 0.4], tint: 0 }] },
      { kind: 'flow', name: 'Cortisol (drawn far too large)', paths: cortisol, count: 60, radius: 7, colors: [[1, 0.9, 0.35]], spread: 6, emit: [T(0.64), T(0.86)], life: T(0.14) },
      { kind: 'flow', name: 'ACTH, high in primary insufficiency (drawn far too large)', paths: acth, count: 70, radius: 7, colors: [[0.45, 0.7, 1]], spread: 10, emit: [ADDISON_AT + 0.01, CONN_AT - 0.03], life: 0.08 },
      { kind: 'flow', name: 'Aldosterone (drawn far too large)', paths: aldo, count: 60, radius: 7, colors: [[0.45, 1, 0.5]], spread: 6, emit: [CONN_AT + 0.01, 0.98], life: 0.08 },
    ],
  };
}

export const scene: MicroScene = {
  key: 'adrenal', title: 'Adrenal gland: cortex and medulla', view: [0.3, 0.25, 1], study: ['endocrine'], build: adrenal, motion: stress(),
  names: ["Capsule", "Zona glomerulosa", "Zona fasciculata", "Zona reticularis", "Medulla (chromaffin cells)", "Sinusoids", "Medullary veins", "Sympathetic nerve fibres"],
  of: (o) => /suprarenal|adrenal/i.test(o.name),
  blurb: 'A block of adrenal gland from capsule to core: the three zones of the cortex, the medulla, and the blood that flows from one to the other.',
};
