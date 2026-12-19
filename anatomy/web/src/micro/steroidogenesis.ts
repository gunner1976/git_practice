import * as THREE from 'three';
import { blob, box, merge, V, rng, tube, arrow, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * Making steroid hormones in the adrenal cortex, and what goes wrong in congenital adrenal hyperplasia. On the left, a
 * cell of the zona fasciculata (in micrometres, at about its size) with its lipid droplets, mitochondria and smooth ER;
 * on the right, the pathway as a chart, each steroid a bead and each enzyme a set of arrows, coloured by where the step
 * happens (orange: in the mitochondrion; blue: in the smooth ER). The chart is a diagram floated beside the cell: its
 * beads stand for kinds of molecule, not single molecules, and are thousands of times too large. "measured": checked
 * against the source named.
 */
const C = {
  /** metres of the scene per micrometre: 5000 times life size (the cell; the chart beside it is a diagram) */
  U: 0.005,
  /** a cell of the zona fasciculata, across. measured: 18 um across in the rat (isolated cells); no human figure found (Roskelley and Auersperg 1990, as in the adrenal scene; https://pubmed.ncbi.nlm.nih.gov/2161828/) */
  CELL: 18,
  /** the nucleus, across. measured: a cell nucleus is about 6 um across (as in the generic cell scene) */
  NUCLEUS: 6,
  /** a lipid droplet (cholesteryl esters), drawn across. A drawing choice: the cells of the fasciculata are crowded with droplets of about this size ("spongiocytes"), but no measurement was opened in this pass */
  DROPLET_DRAWN: 1.6,
  /** a mitochondrion, drawn across. A drawing choice: the round mitochondria with tubular cristae of steroid cells are about a micrometre; drawn 1.8 so the step on it can be marked */
  MITO_DRAWN: 1.8,
  /** a bead of the chart, across: a drawing (a steroid is about 1-2 nm long) */
  BEAD_DRAWN: 2.4,
  /** the spacing of the chart, across and down. A drawing choice */
  CHART_DRAWN: [11, 6.5] as [number, number],
};

/** Numbers said in the text */
const F = {
  /** share of the cortex in each zone: glomerulosa, fasciculata, reticularis, per cent. measured: about 15, 75, 10 (monkey), as in the adrenal scene */
  ZONES: [15, 75, 10] as [number, number, number],
  /** steroid made without StAR, per cent of the rate with it. measured: "about 14% of the StAR-induced rate" (Miller and Auchus 2011, Endocr Rev 32:81; https://pmc.ncbi.nlm.nih.gov/articles/PMC3365799/) */
  NO_STAR_PCT: 14,
  /** share of congenital adrenal hyperplasia due to 21-hydroxylase deficiency, per cent; share of classic cases that waste salt, per cent; births affected by the classic form. measured: "this enzyme deficiency accounts for approximately 95% of CAH"; "About 75% of classic CAH cases suffer aldosterone deficiency with salt wasting"; "The incidence ranges from 1:10,000 to 1:20,000 births" (Speiser et al. 2010, Endocrine Society guideline, J Clin Endocrinol Metab 95:4133; https://pmc.ncbi.nlm.nih.gov/articles/PMC2936060/) */
  CAH21_PCT: 95, SALT_WASTING_PCT: 75, BIRTHS: [10000, 20000] as [number, number],
  /** share of CAH due to 11-beta-hydroxylase deficiency, per cent; share of classic cases with high blood pressure. measured: "accounting for approximately 5% of CAH cases in some series"; hypertension in "approximately two-thirds of individuals with the classic form" (He, Modi and Else 2020, Gland Surg 9:150; https://pmc.ncbi.nlm.nih.gov/articles/PMC7082269/) */
  CAH11_PCT: 5, CAH11_HTN: '2/3',
};

/** where each steroid stands on the chart: column (0 the salt column, 1 the sugar column, 2 the sex-steroid column), row */
const MOL: { key: string; name: string; col: number; row: number; kind: string; clue: string; description: string }[] = [
  { key: 'chol', name: 'Cholesterol', col: 0, row: -1, kind: 'C27 · the starting point',
    clue: 'The 27-carbon sterol every steroid hormone is made from, brought in by LDL or taken from stored droplets.',
    description: 'Cholesterol, with 27 carbons. The adrenal takes most of it from LDL in the blood, by LDL receptors, and stores it as esters in lipid droplets; it can also make its own (see the cholesterol scene). Every steroid hormone, and vitamin D and the bile acids, is made from it. Steroids are not stored: they are made when the cell is told to, and diffuse out at once.' },
  { key: 'preg', name: 'Pregnenolone', col: 0, row: 0, kind: 'C21 · the first steroid',
    clue: 'The first steroid of every pathway: what is left of the 27-carbon sterol after its side chain is cut off in the mitochondrion.',
    description: 'Pregnenolone (21 carbons), made from cholesterol in the mitochondrion by cutting off its side chain. It is the common start of every steroid hormone: mineralocorticoids, glucocorticoids, androgens, and in the gonads oestrogens and progesterone.' },
  { key: 'prog', name: 'Progesterone', col: 0, row: 1, kind: 'C21',
    clue: 'A 21-carbon steroid made by the 3-beta step; in the adrenal it is a step on the way, in the corpus luteum and placenta a hormone in itself.',
    description: 'Progesterone, made from pregnenolone by 3\u03b2-hydroxysteroid dehydrogenase. In the adrenal it is an intermediate on the way to aldosterone and (after 17\u03b1-hydroxylation) cortisol; the corpus luteum and the placenta secrete it as a hormone.' },
  { key: 'doc', name: '11-Deoxycorticosterone (DOC)', col: 0, row: 2, kind: 'a mineralocorticoid itself',
    clue: 'The 21-hydroxylated product on the salt side; a weak salt-retaining hormone in its own right, which in excess raises blood pressure.',
    description: '11-Deoxycorticosterone, made from progesterone by 21-hydroxylase. It is itself a mineralocorticoid: in 11\u03b2-hydroxylase and 17\u03b1-hydroxylase deficiency it piles up and causes salt retention, high blood pressure and low potassium, with renin and aldosterone suppressed (He, Modi and Else 2020; Miller and Auchus 2011).' },
  { key: 'cortico', name: 'Corticosterone', col: 0, row: 3, kind: 'a weak glucocorticoid',
    clue: 'The 11-beta-hydroxylated product on the salt side, the last step before the hormone of the outer zone.',
    description: 'Corticosterone, made from DOC by 11\u03b2-hydroxylation (in the outer zone by aldosterone synthase itself). A weak glucocorticoid in humans; in 17\u03b1-hydroxylase deficiency so much is made that it prevents adrenal crisis despite the lack of cortisol.' },
  { key: 'aldo', name: 'Aldosterone', col: 0, row: 4, kind: 'the main mineralocorticoid · zona glomerulosa',
    clue: 'The salt-keeping hormone of the outer zone of the cortex, made only where the final enzyme is, under angiotensin II and potassium.',
    description: `Aldosterone, made from corticosterone by aldosterone synthase (CYP11B2) only in the zona glomerulosa (about ${F.ZONES[0]} per cent of the cortex), which has no 17\u03b1-hydroxylase and so cannot make cortisol (Miller and Auchus 2011). Angiotensin II and a high potassium drive it; ACTH only a little. It acts on the principal cells of the collecting duct: sodium kept, potassium and H\u207A lost (see the collecting duct and nephron cell scenes).` },
  { key: 'ohpreg', name: '17-OH-pregnenolone', col: 1, row: 0, kind: '17α-hydroxylated',
    clue: 'The first steroid with a hydroxyl added at carbon 17 by an enzyme of the smooth ER: the turn towards cortisol and the androgens.',
    description: '17\u03b1-Hydroxypregnenolone, made by the 17\u03b1-hydroxylase activity of CYP17A1, in the smooth ER of the fasciculata and reticularis. The glomerulosa lacks this enzyme.' },
  { key: 'ohp', name: '17-OH-progesterone', col: 1, row: 1, kind: 'piles up in 21-hydroxylase deficiency',
    clue: 'The 17-hydroxylated 21-carbon steroid just before the 21-hydroxylase step on the sugar side; measured in newborn screening.',
    description: '17-Hydroxyprogesterone. 21-Hydroxylase turns it into 11-deoxycortisol; when that enzyme is missing it piles up, and its level in a heel-prick blood spot is the newborn screening test for congenital adrenal hyperplasia (Speiser et al. 2010). The excess spills over the 17,20-lyase into androgens.' },
  { key: 'deoxycortisol', name: '11-Deoxycortisol', col: 1, row: 2, kind: 'piles up in 11β-hydroxylase deficiency',
    clue: 'The 21-hydroxylated steroid on the sugar side, one mitochondrial step short of the stress hormone.',
    description: '11-Deoxycortisol, made from 17-OH-progesterone by 21-hydroxylase in the smooth ER; 11\u03b2-hydroxylase in the mitochondrion turns it into cortisol. It rises in 11\u03b2-hydroxylase deficiency, and after metyrapone, a drug that blocks that enzyme and is used to test the axis.' },
  { key: 'cortisol', name: 'Cortisol', col: 1, row: 3, kind: 'the main glucocorticoid · zona fasciculata',
    clue: 'The stress hormone of the middle zone, made under the pituitary\u2019s signal and shutting that signal off.',
    description: `Cortisol, made by 11\u03b2-hydroxylase (CYP11B1) in the mitochondria of the zona fasciculata (about ${F.ZONES[1]} per cent of the cortex) under ACTH. It raises blood glucose by gluconeogenesis, breaks down protein and fat, damps inflammation and immunity, and holds back CRH and ACTH: negative feedback. When it cannot be made, ACTH rises unchecked and the cortex grows: congenital adrenal hyperplasia.` },
  { key: 'dhea', name: 'DHEA', col: 2, row: 0, kind: 'C19 · an adrenal androgen',
    clue: 'A 19-carbon weak androgen of the inner zone, made when the same enzyme that adds the 17-hydroxyl also cuts off two carbons.',
    description: `Dehydroepiandrosterone (19 carbons), made from 17-OH-pregnenolone by the 17,20-lyase activity of CYP17A1, mostly in the zona reticularis (about ${F.ZONES[2]} per cent of the cortex) and secreted largely as DHEA sulfate. Its rise in late childhood is adrenarche (pubic and axillary hair). A weak androgen, it is turned into testosterone and oestrogens in other tissues.` },
  { key: 'andro', name: 'Androstenedione', col: 2, row: 1, kind: 'C19',
    clue: 'A 19-carbon androgen made from DHEA by the 3-beta step, or from the 17-hydroxylated progesterone by the lyase.',
    description: 'Androstenedione, made from DHEA by 3\u03b2-HSD, or from 17-OH-progesterone by the 17,20-lyase. Aromatase turns it into oestrone, in fat and in the ovary. In 21-hydroxylase deficiency it rises with 17-OH-progesterone and virilises.' },
  { key: 'testo', name: 'Testosterone', col: 2, row: 2, kind: 'made mainly in the testis',
    clue: 'The strong androgen, made from the 19-carbon precursor by 17-beta-hydroxysteroid dehydrogenase, mostly in the testis.',
    description: 'Testosterone, made from androstenedione by 17\u03b2-hydroxysteroid dehydrogenase, mainly in the Leydig cells of the testis; the adrenal makes little directly, but its androgens are converted in other tissues, which is why adrenal androgen excess virilises girls and women. 5\u03b1-reductase makes the stronger dihydrotestosterone in target tissues.' },
];
/** the enzymes, each a set of arrows between steroids (by key), and where the step happens */
const ENZ: { key: string; name: string; where: 'mito' | 'er'; steps: [string, string][]; kind: string; clue: string; description: string }[] = [
  { key: 'scc', name: 'StAR and CYP11A1 (side-chain cleavage)', where: 'mito', steps: [['chol', 'preg']], kind: 'the rate-limiting step · mitochondrion',
    clue: 'The first and slowest step of every steroid pathway: a transport protein carries the sterol into the mitochondrion, where an enzyme cuts off its side chain.',
    description: `StAR (the steroidogenic acute regulatory protein) moves cholesterol from the outer to the inner mitochondrial membrane, where the side-chain cleavage enzyme (P450scc, CYP11A1) turns it into pregnenolone: "the first and rate-limiting step in steroidogenesis" (Miller and Auchus 2011). ACTH acts within minutes mainly by driving StAR through cAMP and protein kinase A; without StAR steroid is still made, but at only about ${F.NO_STAR_PCT} per cent of the rate. Faults in StAR cause lipoid congenital adrenal hyperplasia, the most severe: almost no steroids, and the cells fill with cholesterol.` },
  { key: 'hsd3b', name: '3β-HSD', where: 'er', steps: [['preg', 'prog'], ['ohpreg', 'ohp'], ['dhea', 'andro']], kind: 'smooth ER',
    clue: 'An enzyme of the smooth ER that works on all three columns at the same level, turning the first steroids into their 3-keto, 4-ene forms.',
    description: '3\u03b2-Hydroxysteroid dehydrogenase (type 2 in the adrenal and gonads), a microsomal enzyme that turns pregnenolone to progesterone, 17-OH-pregnenolone to 17-OH-progesterone and DHEA to androstenedione (Miller and Auchus 2011). Its deficiency is a rare CAH with salt wasting and ambiguous genitalia in both sexes.' },
  { key: 'c17h', name: '17α-hydroxylase (CYP17A1)', where: 'er', steps: [['preg', 'ohpreg'], ['prog', 'ohp']], kind: 'smooth ER · absent from the glomerulosa',
    clue: 'The smooth-ER enzyme that turns the pathway from the salt column towards cortisol; the outer zone lacks it.',
    description: 'The 17\u03b1-hydroxylase activity of CYP17A1, in the smooth ER of the fasciculata and reticularis. "Neither activity of P450c17 is present in the adrenal zona glomerulosa" (Miller and Auchus 2011), which is why the outer zone makes aldosterone and no cortisol. Ketoconazole and abiraterone block it.' },
  { key: 'lyase', name: '17,20-lyase (CYP17A1)', where: 'er', steps: [['ohpreg', 'dhea'], ['ohp', 'andro']], kind: 'smooth ER · the androgen branch',
    clue: 'A second activity of the same smooth-ER enzyme, cutting off two carbons to make the 19-carbon androgens.',
    description: 'The 17,20-lyase activity of the same enzyme, CYP17A1, which cuts the bond between carbons 17 and 20 to make the 19-carbon androgens DHEA and androstenedione; it is strongest in the zona reticularis. Abiraterone, used in prostate cancer, blocks it.' },
  { key: 'c21', name: '21-hydroxylase (CYP21A2)', where: 'er', steps: [['prog', 'doc'], ['ohp', 'deoxycortisol']], kind: 'smooth ER · missing in most CAH',
    clue: 'The smooth-ER enzyme needed for both the salt hormone and the stress hormone; its absence is the commonest cause of congenital adrenal hyperplasia.',
    description: `21-Hydroxylase (P450c21, CYP21A2), in the smooth ER, makes DOC from progesterone and 11-deoxycortisol from 17-OH-progesterone: needed for both aldosterone and cortisol (Miller and Auchus 2011). Its deficiency causes about ${F.CAH21_PCT} per cent of congenital adrenal hyperplasia, in 1 in ${F.BIRTHS[0].toLocaleString('en-GB')} to 1 in ${F.BIRTHS[1].toLocaleString('en-GB')} births (Speiser et al. 2010).` },
  { key: 'c11b1', name: '11β-hydroxylase (CYP11B1)', where: 'mito', steps: [['doc', 'cortico'], ['deoxycortisol', 'cortisol']], kind: 'back in the mitochondrion',
    clue: 'The last step to the stress hormone, made back in the mitochondrion; missing, it leaves a salt-retaining precursor in excess.',
    description: `11\u03b2-Hydroxylase (P450c11\u03b2, CYP11B1), a mitochondrial enzyme of the fasciculata: 11-deoxycortisol to cortisol, and DOC to corticosterone. So the pathway goes from the mitochondrion to the ER and back again. Its deficiency is about ${F.CAH11_PCT} per cent of CAH (He, Modi and Else 2020). Metyrapone blocks it.` },
  { key: 'c11b2', name: 'Aldosterone synthase (CYP11B2)', where: 'mito', steps: [['cortico', 'aldo']], kind: 'mitochondrion · zona glomerulosa only',
    clue: 'The mitochondrial enzyme found only in the outer zone of the cortex that finishes the salt-keeping hormone, driven by angiotensin II.',
    description: 'Aldosterone synthase (P450c11AS, CYP11B2), the other mitochondrial P450c11 isozyme (Miller and Auchus 2011), expressed in the zona glomerulosa and switched on by angiotensin II and potassium. It does three steps: 11\u03b2-hydroxylation, 18-hydroxylation and 18-oxidation, from DOC through corticosterone to aldosterone. A fusion gene that puts it under ACTH control causes a form of familial hyperaldosteronism treatable with glucocorticoids.' },
  { key: 'hsd17', name: '17β-HSD', where: 'er', steps: [['andro', 'testo']], kind: 'mostly in the testis',
    clue: 'The enzyme that turns the 19-carbon precursor into the strong androgen, mostly in the testis and other tissues rather than the adrenal.',
    description: '17\u03b2-Hydroxysteroid dehydrogenase (type 3 in the testis) turns androstenedione into testosterone. The adrenal has little of it; most testosterone in men comes from the testis, and in women much of it comes from conversion of adrenal and ovarian androstenedione in other tissues.' },
];

const CHART_X = 16, CHART_Y = 14;
const pos = (col: number, row: number) => V(CHART_X + col * C.CHART_DRAWN[0], CHART_Y - row * C.CHART_DRAWN[1], 0);

function steroidogenesis() {
  const { U } = C, rand = rng(23), R = C.CELL / 2;
  // the cell, opened at the front, with droplets, mitochondria, smooth ER and nucleus
  const cx = -16, cy = 0, t = 0.3;
  const cell = merge([box(cx - R, cy - R, -R, cx + R, cy + R, -R + t), box(cx - R, cy - R, -R, cx - R + t, cy + R, R * 0.6), box(cx + R - t, cy - R, -R, cx + R, cy + R, R * 0.6), box(cx - R, cy + R - t, -R, cx + R, cy + R, R * 0.6), box(cx - R, cy - R, -R, cx + R, cy - R + t, R * 0.6)]);
  const droplets: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 16; k++) { const r = C.DROPLET_DRAWN / 2 * (0.7 + rand() * 0.6); droplets.push(blob(r, r, r, cx - R * 0.75 + rand() * R * 1.5, cy + R * 0.1 + rand() * R * 0.75, -R * 0.6 + rand() * R * 0.9, 10)); }
  const mitos: THREE.BufferGeometry[] = [];
  const mitoAt: THREE.Vector3[] = [];
  for (let k = 0; k < 9; k++) { const p = V(cx - R * 0.75 + (k % 5) * R * 0.35 + rand() * 0.6, cy - R * 0.25 - Math.floor(k / 5) * R * 0.35 + rand() * 0.6, -1 + rand() * 2); mitoAt.push(p); const r = C.MITO_DRAWN / 2; mitos.push(blob(r, r * 0.85, r, p.x, p.y, p.z, 12)); }
  const star = merge(mitoAt.slice(0, 5).map((p) => blob(0.35, 0.35, 0.35, p.x, p.y + C.MITO_DRAWN / 2, p.z + 0.4, 6)));
  const ser: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) { const y = cy + R * 0.15 + k * 1.4 - 4.5; ser.push(tube([V(cx + R * 0.05, y, 0), V(cx + R * 0.3, y + 0.7, 1), V(cx + R * 0.55, y - 0.4, 0.4), V(cx + R * 0.85, y + 0.5, 1.2)], 0.28, 6, 4)); }
  const ldlr = merge([[-R * 0.5, R], [R * 0.2, R], [R, R * 0.4]].map(([dx, dy]) => blob(0.7, 0.5, 0.7, cx + dx, cy + dy, R * 0.3, 8)));
  const nucleus = blob(C.NUCLEUS / 2, C.NUCLEUS / 2, C.NUCLEUS / 2, cx + R * 0.45, cy - R * 0.5, -R * 0.4, 14);
  // the chart
  const beadR = C.BEAD_DRAWN / 2, at = (k: string) => { const m = MOL.find((x) => x.key === k)!; return pos(m.col, m.row); };
  const arrowsOf = (steps: [string, string][]) => merge(steps.map(([a, b]) => { const p = at(a), q = at(b), d = q.clone().sub(p).normalize(); return arrow([p.clone().addScaledVector(d, beadR * 1.15), q.clone().addScaledVector(d, -beadR * 1.8)], 0.22, 0.9); }));

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), L = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const dr = 'drawn far larger than life';
  const parts: MicroPart[] = [
    { id: 'micro-st-cell', name: 'Zona fasciculata cell', kind: `${C.CELL} µm · opened at the front`, cls: 'organ', color: [0.55, 0.45, 0.3], geometry: fin(cell), label: L(V(cx - R * 0.6, cy + R, -R * 0.5)),
      clue: 'A pale, lipid-laden cell of the middle zone of the cortex, whose organelles pass a sterol back and forth to make the stress hormone.',
      description: `A cell of the zona fasciculata, the middle zone and about ${F.ZONES[1]} per cent of the cortex, about ${C.CELL} µm across. Full of lipid droplets (it looks foamy in sections), with round mitochondria with tubular cristae and abundant smooth ER: the look of every steroid-making cell, in the adrenal, the testis (Leydig cells) and the ovary (theca and granulosa).` },
    { id: 'micro-st-droplets', name: 'Lipid droplets (cholesteryl esters)', kind: `drawn ${C.DROPLET_DRAWN} µm`, cls: 'organ', color: [0.95, 0.88, 0.55], geometry: fin(merge(droplets)), label: L(V(cx - R * 0.2, cy + R * 0.85, 1)),
      clue: 'Stores of the starting sterol inside the cell, ready to be freed when the pituitary signal arrives.',
      description: 'Droplets of cholesteryl esters, freed by hormone-sensitive lipase when ACTH raises cAMP. Most of this cholesterol came from LDL in the blood.' },
    { id: 'micro-st-ldlr', name: 'LDL receptors', kind: `cholesterol in from the blood · ${dr}`, cls: 'organ', color: [0.9, 0.7, 0.3], geometry: fin(ldlr), label: L(V(cx + R, cy + R * 0.4 + 1, R * 0.3)),
      clue: 'Surface proteins that take in the lipoprotein carrying the starting sterol from the blood.',
      description: 'Receptors for low-density lipoprotein, by which the adrenal takes up most of its cholesterol from the blood (by endocytosis); ACTH raises their number. The cell can also make cholesterol itself (the cholesterol scene).' },
    { id: 'micro-st-mito', name: 'Mitochondria', kind: `steps in orange · drawn ${C.MITO_DRAWN} µm`, cls: 'organ', color: [0.9, 0.5, 0.25], geometry: fin(merge(mitos)), label: L(V(cx - R * 0.8, cy - R * 0.25 - 2, 2)),
      clue: 'Organelles where the first step (the side chain cut off) and the last steps (11-beta and aldosterone synthase) happen.',
      description: 'The mitochondria of a steroid cell, with tubular cristae. The first step (cholesterol to pregnenolone) and the last ones (11\u03b2-hydroxylation to cortisol, and in the glomerulosa aldosterone synthase) happen here; the steps between happen in the smooth ER. So the intermediates go out and back again: the steps marked orange on the chart are mitochondrial.' },
    { id: 'micro-st-star', name: 'StAR on the mitochondria', kind: `moves cholesterol in · ${dr}`, cls: 'organ', color: [1, 0.75, 0.3], geometry: fin(star), label: L(V(mitoAt[2].x, mitoAt[2].y + C.MITO_DRAWN, 2)),
      clue: 'The protein on the outer membrane of the energy organelles that moves the starting sterol inward to the enzyme that cuts it; it is the step the pituitary signal speeds within minutes.',
      description: 'The steroidogenic acute regulatory protein on the outer mitochondrial membrane, which moves cholesterol to the inner membrane where CYP11A1 sits (Miller and Auchus 2011). This delivery, not the enzyme, sets the pace in the short term; ACTH raises it within minutes through cAMP and protein kinase A.' },
    { id: 'micro-st-ser', name: 'Smooth ER', kind: 'steps in blue', cls: 'organ', color: [0.45, 0.65, 0.9], geometry: fin(merge(ser)), label: L(V(cx + R * 0.85, cy + R * 0.15 - 1, 2)),
      clue: 'The tubular membranes where the middle steps happen: the 3-beta, 17-alpha, lyase and 21-hydroxylase steps.',
      description: 'The smooth endoplasmic reticulum, abundant in every steroid cell. 3\u03b2-HSD, CYP17A1 (17\u03b1-hydroxylase and 17,20-lyase) and CYP21A2 (21-hydroxylase) sit in its membrane: the steps marked blue on the chart.' },
    { id: 'micro-st-nucleus', name: 'Nucleus', kind: `about ${C.NUCLEUS} µm`, cls: 'organ', color: [0.45, 0.38, 0.55], geometry: fin(nucleus), label: L(V(cx + R * 0.45, cy - R * 0.5 + C.NUCLEUS / 2, -R * 0.2)),
      clue: 'The control centre, where the pituitary signal, through a kinase, turns up the genes for the steroid enzymes over hours.',
      description: 'The nucleus. Over hours to days ACTH (through cAMP, PKA and the factor SF-1) turns up the genes for the steroid enzymes, so the gland\u2019s capacity grows; in CAH the constant high ACTH makes the whole cortex grow (hyperplasia).' },
    ...MOL.map((m): MicroPart => ({ id: `micro-st-${m.key}`, name: m.name, kind: `${m.kind} · a bead, ${dr}`, cls: 'organ', color: m.col === 0 ? [0.95, 0.75, 0.35] : m.col === 1 ? [0.85, 0.85, 0.5] : [0.75, 0.55, 0.85], geometry: fin(blob(beadR, beadR, beadR, pos(m.col, m.row).x, pos(m.col, m.row).y, 0, 16)), label: L(pos(m.col, m.row).add(V(0, beadR + 0.6, beadR))), clue: m.clue, description: m.description })),
    ...ENZ.map((e): MicroPart => ({ id: `micro-st-${e.key}`, name: e.name, kind: e.kind, cls: 'organ', color: e.where === 'mito' ? [0.95, 0.5, 0.2] : [0.35, 0.6, 0.95], geometry: fin(arrowsOf(e.steps)), label: L(at(e.steps[0][0]).lerp(at(e.steps[0][1]), 0.5).add(V(0.8, 0.4, 0.6))), clue: e.clue, description: e.description })),
  ];
  const facts = [
    `Scale: the cell is drawn ${Math.round(U * 1e6)} times life size, ${C.CELL} µm across (measured in the rat); the chart beside it is a diagram, not part of the cell: its beads stand for kinds of molecule and are thousands of times too large.`,
    'The chart: three columns, from left to right the mineralocorticoid (salt), glucocorticoid (sugar) and androgen (sex) branches, which the three zones of the cortex favour from outside in; rows are the same step in each column. Orange arrows are steps in the mitochondrion, blue arrows steps in the smooth ER.',
    'Simplified: one cell stands for all three zones (in life the glomerulosa lacks 17\u03b1-hydroxylase and the fasciculata lacks aldosterone synthase); the mitochondria and droplets are drawn larger and fewer than in life; DHEA sulfate, oestrogens and dihydrotestosterone are left off the chart (oestrogens are made from these androgens by aromatase, CYP19: in the ovary the theca interna makes androstenedione under LH and the granulosa cells aromatise it under FSH, the two-cell model of the follicle scene; in the human ovary CYP17 lies in the theca and aromatase in the granulosa, Tamura et al. 1992).',
  ];
  return { parts, facts };
}

const SEQ = {
  /** how long the sequence stands for, minutes: cortisol rises within minutes of ACTH (the adrenal scene shows a 20-minute stress test). A drawing choice */
  MINUTES_DRAWN: 30,
  /** how long it plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 42,
};
function synthesis(): Motion {
  const { U } = C;
  const P = [0, 0.14, 0.28, 0.42, 0.56, 0.71, 0.86];
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.75, glow = 0.55): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  /** one part lit (or darkened) over several spans of the cycle, each [from, to, colour, how much] */
  const spans = (part: string, list: [number, number, Vec3, number][]): Track => ({ kind: 'keys', part, glow: 0.55, keys: list.flatMap(([a, b, c, k]) => [{ at: a, color: c, tint: 0 }, { at: Math.min(b, a + 0.015), color: c, tint: k }, { at: Math.max(a + 0.016, b - 0.012), color: c, tint: k }, { at: b, color: c, tint: 0 }]) });
  const name = (k: string) => (MOL.find((m) => m.key === k) ?? ENZ.find((e) => e.key === k))!.name;
  const ON: Vec3 = [1, 0.95, 0.5], OFF: Vec3 = [0.12, 0.12, 0.14], HIGH: Vec3 = [1, 0.25, 0.2];
  // each steroid: lit while its branch is being made, and in the three deficiencies dark (not made) or red (piling up)
  const state: Record<string, { on: [number, number][]; cah: ('off' | 'high' | null)[] }> = {
    chol: { on: [[P[0], P[1]]], cah: [null, null, null] },
    preg: { on: [[P[1], P[2]]], cah: [null, null, 'high'] },
    prog: { on: [[P[2], P[3]]], cah: ['high', null, 'high'] },
    doc: { on: [[P[2], P[3]]], cah: ['off', 'high', 'high'] },
    cortico: { on: [[P[2], P[3]]], cah: ['off', 'off', 'high'] },
    aldo: { on: [[P[2], P[3]]], cah: ['off', 'off', 'off'] },
    ohpreg: { on: [[P[3], P[4]]], cah: [null, null, 'off'] },
    ohp: { on: [[P[3], P[4]]], cah: ['high', null, 'off'] },
    deoxycortisol: { on: [[P[3], P[4]]], cah: ['off', 'high', 'off'] },
    cortisol: { on: [[P[3], P[4]]], cah: ['off', 'off', 'off'] },
    dhea: { on: [[P[4], P[5]]], cah: ['high', 'high', 'off'] },
    andro: { on: [[P[4], P[5]]], cah: ['high', 'high', 'off'] },
    testo: { on: [[P[4], P[5]]], cah: ['high', 'high', 'off'] },
  };
  const cahAt: [number, number][] = [[P[5], P[6]], [P[6], P[6] + 0.07], [P[6] + 0.07, 1]];
  const tracks: Track[] = [];
  for (const [k, s] of Object.entries(state)) {
    const keys: { at: number; color: Vec3; tint: number }[] = [{ at: 0, color: ON, tint: 0 }];
    const push = (a: number, b: number, c: Vec3, amount: number) => { keys.push({ at: Math.max(keys[keys.length - 1].at, a), color: c, tint: 0 }, { at: Math.min(b, a + 0.015), color: c, tint: amount }, { at: Math.max(a + 0.016, b - 0.012), color: c, tint: amount }, { at: b, color: c, tint: 0 }); };
    for (const [a, b] of s.on) push(a, b, ON, 0.8);
    s.cah.forEach((v, i) => { if (v) push(cahAt[i][0], cahAt[i][1], v === 'high' ? HIGH : OFF, v === 'high' ? 0.85 : 0.85); });
    tracks.push({ kind: 'keys', part: name(k), glow: 0.6, keys: keys.filter((x, i, l) => !i || x.at >= l[i - 1].at) });
  }
  tracks.push(
    lit('StAR on the mitochondria', [1, 0.8, 0.3], P[0], P[0] + 0.02, P[2] - 0.01, P[2] + 0.01),
    lit('StAR and CYP11A1 (side-chain cleavage)', [1, 0.6, 0.25], P[1], P[1] + 0.02, P[2] - 0.01, P[2] + 0.01),
    lit('Lipid droplets (cholesteryl esters)', [1, 0.95, 0.6], P[0], P[0] + 0.02, P[1] - 0.01, P[1] + 0.02, 0.5),
    lit('3β-HSD', [0.45, 0.75, 1], P[2], P[2] + 0.02, P[5] - 0.01, P[5] + 0.01),
    lit('Aldosterone synthase (CYP11B2)', [1, 0.6, 0.25], P[2] + 0.06, P[2] + 0.08, P[3] - 0.01, P[3] + 0.01),
    lit('17,20-lyase (CYP17A1)', [0.45, 0.75, 1], P[4], P[4] + 0.02, P[5] - 0.01, P[5] + 0.01),
    // the enzymes that are lit while they work and go dark when they are missing
    spans('21-hydroxylase (CYP21A2)', [[P[2] + 0.03, P[4] + 0.01, [0.45, 0.75, 1], 0.75], [P[5], P[6], OFF, 0.9]]),
    spans('17α-hydroxylase (CYP17A1)', [[P[3], P[4] + 0.01, [0.45, 0.75, 1], 0.75], [P[6] + 0.07, 1, OFF, 0.9]]),
    spans('11β-hydroxylase (CYP11B1)', [[P[3] + 0.06, P[4] + 0.01, [1, 0.6, 0.25], 0.75], [P[6] - 0.005, P[6] + 0.07, OFF, 0.9]]),
  );
  const path = (ks: string[]): Vec3[] => ks.map((k) => { const m = MOL.find((x) => x.key === k)!; const p = pos(m.col, m.row); return [p.x, p.y, C.BEAD_DRAWN * 0.7]; });
  const dot = 0.6 * U;
  tracks.push(
    { kind: 'flow', name: 'Cholesterol into the mitochondrion (a marker)', paths: [[[-16, 8, 1], [-18, 2, 1.5], [-19.5, -2.5, 1.5]]], count: 6, radius: dot, colors: [[1, 0.9, 0.5]], emit: [0.01, P[1] - 0.02], life: 0.06, brightness: 1.3 },
    { kind: 'flow', name: 'The salt branch (a marker)', paths: [path(['preg', 'prog', 'doc', 'cortico', 'aldo'])], count: 6, radius: dot, colors: [[1, 0.8, 0.35]], emit: [P[2], P[3] - 0.03], life: 0.08, brightness: 1.3 },
    { kind: 'flow', name: 'The sugar branch (a marker)', paths: [path(['preg', 'ohpreg', 'ohp', 'deoxycortisol', 'cortisol'])], count: 6, radius: dot, colors: [[1, 1, 0.6]], emit: [P[3], P[4] - 0.03], life: 0.08, brightness: 1.3 },
    { kind: 'flow', name: 'The androgen branch (a marker)', paths: [path(['ohpreg', 'dhea', 'andro', 'testo'])], count: 5, radius: dot, colors: [[0.85, 0.6, 1]], emit: [P[4], P[5] - 0.03], life: 0.07, brightness: 1.3 },
    {
      kind: 'readout', note: 'Steady values from the sources named in this scene; nothing here is computed.',
      items: [
        { label: 'Zones: glomerulosa · fasciculata · reticularis', unit: '% of cortex', text: F.ZONES.join(' · ') },
        { label: 'CAH from 21-hydroxylase', unit: '%', text: `about ${F.CAH21_PCT}` },
        { label: 'Classic 21-OH CAH that wastes salt', unit: '%', text: `about ${F.SALT_WASTING_PCT}` },
        { label: 'Classic CAH, births', unit: '', text: `1 in ${F.BIRTHS[0].toLocaleString('en-GB')}–${F.BIRTHS[1].toLocaleString('en-GB')}` },
        { label: 'CAH from 11β-hydroxylase', unit: '%', text: `about ${F.CAH11_PCT}` },
        { label: 'Steroid made without StAR', unit: '% of normal', text: `about ${F.NO_STAR_PCT}` },
      ],
    },
  );
  return {
    kind: 'schematic', seconds: SEQ.MINUTES_DRAWN * 60, shown: SEQ.SHOWN_DRAWN, loop: false, span: 'From cholesterol to the three hormones, and three faulty enzymes', uneven: true,
    units: { per: U, origin: [0, 1.2, 0] },
    note: 'A diagram of the steroid pathway of the adrenal cortex and of congenital adrenal hyperplasia, drawn on the chart and the cell of this scene (Miller and Auchus 2011; Speiser et al. 2010; He, Modi and Else 2020). Lit beads are being made; in the deficiencies, dark beads are not made and red ones pile up. Nothing here is computed.',
    scale: `Cortisol rises within minutes of ACTH; about ${SEQ.MINUTES_DRAWN} minutes are taken here (a drawing choice). The branches run at once in the three zones; the captions take them in turn, and the three deficiencies are shown last, one after another. No step is shown at its true speed.`,
    phases: [
      { at: P[0], name: 'Cholesterol into the mitochondrion: StAR', look: ['Lipid droplets (cholesteryl esters)', 'StAR on the mitochondria', 'Mitochondria'], deeper: 'µ:cholesterol',
        text: `Cholesterol comes from LDL in the blood and from the cell\u2019s lipid droplets. ACTH, through cAMP and protein kinase A, frees it and drives StAR, which carries it from the outer to the inner mitochondrial membrane: the step that sets the pace within minutes. Without StAR steroids are made at only about ${F.NO_STAR_PCT} per cent of the rate (lipoid CAH).` },
      { at: P[1], name: 'Side-chain cleavage: pregnenolone', look: ['StAR and CYP11A1 (side-chain cleavage)', 'Cholesterol', 'Pregnenolone'],
        text: 'In the inner mitochondrial membrane, the side-chain cleavage enzyme (CYP11A1) cuts six carbons off cholesterol\u2019s side chain: pregnenolone, 21 carbons, the first steroid of every pathway and the rate-limiting step. Pregnenolone moves to the smooth ER.' },
      { at: P[2], name: 'Zona glomerulosa: aldosterone', look: ['Progesterone', '11-Deoxycorticosterone (DOC)', 'Corticosterone', 'Aldosterone'],
        text: 'In the outer zone, which has no 17\u03b1-hydroxylase: 3\u03b2-HSD makes progesterone, 21-hydroxylase makes DOC (both in the ER), and aldosterone synthase (CYP11B2), back in the mitochondrion and found only in this zone, makes corticosterone and then aldosterone. Driven by angiotensin II and high potassium, not mainly by ACTH.' },
      { at: P[3], name: 'Zona fasciculata: cortisol', look: ['17-OH-pregnenolone', '17-OH-progesterone', '11-Deoxycortisol', 'Cortisol'],
        text: 'In the middle zone, 17\u03b1-hydroxylase (CYP17A1, in the ER) turns the pathway: 17-OH-progesterone, then 21-hydroxylase makes 11-deoxycortisol, and 11\u03b2-hydroxylase (CYP11B1) in the mitochondrion makes cortisol. Driven by ACTH; cortisol in turn holds back CRH and ACTH.' },
      { at: P[4], name: 'Zona reticularis: androgens', look: ['DHEA', 'Androstenedione', '17,20-lyase (CYP17A1)'],
        text: 'In the inner zone, the 17,20-lyase activity of the same CYP17A1 cuts off two more carbons: DHEA (secreted mostly as DHEA sulfate) and androstenedione, weak androgens that other tissues turn into testosterone and oestrogens. Salt, sugar, sex: the zones from outside in.' },
      { at: P[5], name: '21-hydroxylase deficiency', look: ['21-hydroxylase (CYP21A2)', '17-OH-progesterone', 'Cortisol', 'Aldosterone'],
        text: `About ${F.CAH21_PCT} per cent of CAH. Neither cortisol nor aldosterone can be made; ACTH rises without check and the cortex grows. 17-OH-progesterone piles up (the newborn screening test) and spills into androgens: girls are born with ambiguous genitalia, and both sexes virilise early. In about ${F.SALT_WASTING_PCT} per cent of classic cases aldosterone is so low that salt is wasted: low sodium, high potassium, dehydration and shock in the first weeks. Treated with hydrocortisone and fludrocortisone.` },
      { at: P[6], name: '11β- and 17α-hydroxylase deficiency', look: ['11-Deoxycorticosterone (DOC)', '11β-hydroxylase (CYP11B1)', '17α-hydroxylase (CYP17A1)'],
        text: `11\u03b2-hydroxylase deficiency (about ${F.CAH11_PCT} per cent of CAH): no cortisol, androgen excess as above, but DOC piles up and keeps salt, so blood pressure is high (in about ${F.CAH11_HTN} of classic cases) with low potassium and renin. 17\u03b1-hydroxylase deficiency (rare): no cortisol and no sex steroids at all, so no puberty and, in XY babies, female genitalia; DOC again causes high blood pressure and low potassium.` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'steroidogenesis', title: 'Adrenal cortex: making steroids, and CAH', view: [0.05, 0.1, 1], study: ['endocrine'], build: steroidogenesis, motion: synthesis(), first: '17-OH-progesterone', wide: 26,
  names: ["Zona fasciculata cell", "Lipid droplets (cholesteryl esters)", "LDL receptors", "Mitochondria", "StAR on the mitochondria", "Smooth ER", "Nucleus", "Cholesterol", "Pregnenolone", "Progesterone", "11-Deoxycorticosterone (DOC)", "Corticosterone", "Aldosterone", "17-OH-pregnenolone", "17-OH-progesterone", "11-Deoxycortisol", "Cortisol", "DHEA", "Androstenedione", "Testosterone", "StAR and CYP11A1 (side-chain cleavage)", "3β-HSD", "17α-hydroxylase (CYP17A1)", "17,20-lyase (CYP17A1)", "21-hydroxylase (CYP21A2)", "11β-hydroxylase (CYP11B1)", "Aldosterone synthase (CYP11B2)", "17β-HSD"],
  of: () => false,
  blurb: 'Cholesterol to pregnenolone (StAR, side-chain cleavage), then aldosterone, cortisol and androgens zone by zone, each step marked as mitochondrial or smooth ER; and congenital adrenal hyperplasia from 21-, 11β- and 17α-hydroxylase deficiency.',
};
