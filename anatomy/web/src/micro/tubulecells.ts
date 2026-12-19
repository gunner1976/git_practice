import * as THREE from 'three';
import { blob, box, merge, V, rng, stick, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The cells of the nephron, segment by segment: a proximal tubule cell, a thick ascending limb cell, an early distal
 * tubule cell (DCT1), a late distal and connecting tubule cell (DCT2 and CNT), and the principal and type A intercalated
 * cells of the collecting duct, side by side between the tubular
 * fluid above and the blood below, each with the carriers that make its segment what it is and the drug that blocks it.
 * In micrometres, then enlarged by one factor. The carriers are drawn as patches about 150 times too large, and say so.
 * The shares of the filtered load each segment takes back are those of the nephron and urine scenes (OpenStax).
 */
const T = {
  /** metres of the scene per micrometre: 5000 times life size */
  U: 0.005,
  /** the cells, tall: proximal tubule, thick ascending limb, early distal tubule, late distal and connecting tubule, collecting duct. A drawing choice in its proportions (the proximal cell tallest, the limb and distal cells lower, as in histology texts), not measured in this pass; the collecting duct cell is 12 um as in the collecting duct scene */
  HEIGHT_DRAWN: [15, 9, 10, 10, 12] as [number, number, number, number, number],
  /** a cell, wide. A drawing choice, wide enough to show its carriers */
  CELL_W_DRAWN: 12,
  /** the brush border of the proximal tubule, tall. A drawing choice: drawn 2.5 um; no measurement was opened in this pass */
  BRUSH_DRAWN: 2.5,
  /** a microvillus drawn across. A drawing: real ones are about 0.1 um (as in the enterocyte scene), drawn three times too thick */
  MICROVILLUS_DRAWN: 0.3,
  /** a patch of carriers, across. A drawing: a real carrier is about 10 nm, so these are about 150 times too large */
  PATCH_DRAWN: 1.5,
  /** a mitochondrion drawn: long and wide. A drawing choice */
  MITO_DRAWN: [3, 0.9] as [number, number],
  /** the peritubular capillary. measured: capillary lumen 5-10 um (OpenStax A&P 2e 20.1), 8 um as in the nephron and collecting duct scenes */
  CAPILLARY: 8,
  /** the gap drawn between the segments, which in the kidney are millimetres apart along one tubule */
  GAP_DRAWN: 2.5,
};

/** Shares of the filtered load, and the other numbers said in the text */
const F = {
  /** per cent of the filtered sodium taken back: proximal tubule, thick ascending limb, distal tubule, collecting duct. measured: 65, 25, 5, 5 (OpenStax A&P 2e 25.6, table of reabsorption; https://openstax.org/books/anatomy-and-physiology-2e/pages/25-6-tubular-reabsorption); the same as the nephron scene */
  NA: [65, 25, 5, 5] as [number, number, number, number],
  /** per cent of the filtered water taken back in the proximal tubule; recovered by the start of the distal tubule; taken back after the diluting segment, and only with ADH. measured: "About 67 percent of the water, Na+, and K+ entering the nephron is reabsorbed in the PCT"; "Approximately 80 percent of filtered water has been recovered by the time the dilute forming urine enters the DCT"; "8 percent reabsorbed if ADH" in the table (same section). The urine scene words it as 10-15 % beyond the diluting segment with ADH */
  WATER_PCT: 67, BY_DCT_PCT: 80, LATE_WATER_PCT: [10, 15] as [number, number],
  /** bicarbonate taken back in the proximal tubule, per cent. measured: "80-90 percent symport reabsorption with Na+" (same table) */
  HCO3_PCT: [80, 90] as [number, number],
  /** potassium taken back: proximal tubule, thick ascending limb, per cent. measured: 65 and 20 (same table) */
  K_PCT: [65, 20] as [number, number],
  /** the plasma glucose above which glucose spills into the urine, mg/dL. measured: "This recovery rate translates to an arterial concentration of about 200 mg/dL" (same section) */
  GLUCOSE_THRESHOLD: 200,
  /** share of filtered glucose taken back by SGLT2 and by SGLT1, per cent; sodium with each glucose. measured: SGLT2 "reabsorbs 95% or more of the filtered glucose in euglycemia", SGLT1 about 3 %; SGLT2 works "with a 1:1 stoichiometry", SGLT1 2:1 (Song et al. 2016, Expert Opin Ther Targets 20:1109; https://pmc.ncbi.nlm.nih.gov/articles/PMC5045806/) */
  SGLT2_PCT: 95, SGLT1_PCT: 3, SGLT2_NA: 1,
  /** where the distal carriers lie, in the mouse: "The thiazide-sensitive Na(+)-Cl(-) cotransporter (NCC) characterized the distal convoluted tubule (DCT). The amiloride-sensitive epithelial Na(+) channel (ENaC) colocalized with NCC in late DCT (DCT2) and extended to the downstream connecting tubule (CNT) and collecting duct (CD)"; NCX, PMCA and calbindin-D28K "prevailed in DCT2 and CNT, where we located the apical epithelial Ca(2+) channel (ECaC1)" (ECaC1 is TRPV5), and were found "at very low levels" in early DCT (DCT1) (Loffing et al. 2001, Am J Physiol Renal Physiol 281:F1021, abstract opened; PMID 11704552). Mouse; no number is taken from it, only where each carrier is drawn */
  DISTAL_SITES: 'mouse, Loffing et al. 2001',
  /** the fluid leaving the thick ascending limb, mOsmol/L; the most concentrated urine. measured: "approximately 50-100 mOsmol/L" (same section); about 1200 (the nephron and urine scenes) */
  DILUTE: [50, 100] as [number, number], MAX_OSM: 1200,
};

const W = T.CELL_W_DRAWN, HALF = W / 2;
const S = W + T.GAP_DRAWN;
const X = { pt: -2.5 * S, tal: -1.5 * S, dct: -0.5 * S, cnt: 0.5 * S, pc: 1.5 * S, ic: 2.5 * S - 1.5 };
const H = { pt: T.HEIGHT_DRAWN[0], tal: T.HEIGHT_DRAWN[1], dct: T.HEIGHT_DRAWN[2], cnt: T.HEIGHT_DRAWN[3], pc: T.HEIGHT_DRAWN[4], ic: T.HEIGHT_DRAWN[4] };
const FRONT = 3.2, CAP_Y = -0.7 - T.CAPILLARY / 2 - 0.5, CAP_Z = 2;

function tubulecells() {
  const { U } = T, rand = rng(41);
  /** a cell opened at the front: back, sides, top and bottom as thin walls */
  const cell = (x: number, h: number, w = W) => { const a = x - w / 2 * 0.95, b = x + w / 2 * 0.95, z0 = -HALF * 0.95, z1 = HALF * 0.95, t = 0.3; return merge([box(a, 0, z0, b, h, z0 + t), box(a, 0, z0, a + t, h, z1), box(b - t, 0, z0, b, h, z1), box(a, h - t, z0, b, h, z1), box(a, 0, z0, b, t, z1)]); };
  const patch = (x: number, y: number, dz = 0) => { const p = T.PATCH_DRAWN / 2; return { g: merge([blob(p, p * 0.8, p, x, y, FRONT + dz, 9), blob(p, p * 0.8, p, x + 0.4, y, FRONT - 2.4 + dz, 9)]), at: V(x, y, FRONT + dz) }; };
  const mitos = (x: number, h: number, n: number) => Array.from({ length: n }, (_, k) => { const g = new THREE.CapsuleGeometry(T.MITO_DRAWN[1] / 2, T.MITO_DRAWN[0] - T.MITO_DRAWN[1], 4, 8); return g.translate(x - W * 0.35 + (k % 5) * W * 0.17 + (rand() - 0.5) * 0.6, h * (0.15 + rand() * 0.35), -2 + rand() * 3); });
  // proximal tubule: brush border, SGLT2, NHE3, carbonic anhydrase; GLUT2 and the pump below
  const brush: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) { const x = X.pt - HALF * 0.85 + (i + 0.5) * (W * 0.85 / 10), z = -HALF * 0.85 + (j + 0.5) * (W * 0.85 / 5); brush.push(stick(V(x, H.pt, z), V(x, H.pt + T.BRUSH_DRAWN, z), T.MICROVILLUS_DRAWN / 2, 5, true)); }
  const sglt2 = patch(X.pt - 3.5, H.pt), nhe3 = patch(X.pt + 1.5, H.pt), glut2 = patch(X.pt - 3, 0);
  const ca = merge([0, 1, 2, 3, 4].map((k) => blob(0.45, 0.45, 0.45, X.pt + 2.5 + (k % 3) * 1.1, H.pt * (0.45 + 0.1 * k), 1 + (k % 2), 7)));
  // thick ascending limb: NKCC2 and ROMK above, many mitochondria, the paracellular route for Ca and Mg
  const nkcc2 = patch(X.tal - 2.5, H.tal), romkT = patch(X.tal + 2.5, H.tal);
  const para = merge([X.tal - W / 2, X.tal + W / 2].map((x) => box(x - 0.35, H.tal - 1.6, -HALF * 0.95, x + 0.35, H.tal - 0.2, HALF * 0.95)));
  // early distal tubule (DCT1): NCC alone. Late distal and connecting tubule (DCT2, CNT): ENaC begins, TRPV5 for calcium, and the calcium exits below
  const ncc = patch(X.dct, H.dct), enacD = patch(X.cnt - 2.5, H.cnt), trpv5 = patch(X.cnt + 2.5, H.cnt), ncx = patch(X.cnt + 2.5, 0);
  // collecting duct: principal cell (ENaC and ROMK, aquaporin-2) and a type A intercalated cell (H+-ATPase)
  const enac = patch(X.pc - 3, H.pc), aqp2 = patch(X.pc + 2.5, H.pc), hpump = patch(X.ic, H.ic);
  const pump = merge([X.pt + 2.5, X.tal, X.dct, X.cnt - 2, X.pc - 1, X.ic].map((x) => patch(x, 0, -0.2).g));
  const nuclei = merge([[X.pt, H.pt * 0.35], [X.tal, H.tal * 0.5], [X.dct, H.dct * 0.55], [X.cnt, H.cnt * 0.5], [X.pc, H.pc * 0.4], [X.ic, H.ic * 0.45]].map(([x, y]) => blob(2.2, 1.8, 2.2, x - 1, y, -2.2, 12)));
  const tj = merge([X.pt, X.tal, X.dct, X.cnt, X.pc, X.ic].flatMap((x, k) => { const h = [H.pt, H.tal, H.dct, H.cnt, H.pc, H.ic][k], w = k === 5 ? W - 3 : W; return [-1, 1].map((s) => box(x + s * w / 2 * 0.95 - 0.25, h - 1.2, -HALF * 0.95, x + s * w / 2 * 0.95 + 0.25, h - 0.3, -HALF * 0.95 + 0.6)); }));
  const xL = X.pt - HALF - 1, xR = X.ic + HALF;
  const fluid = box(xL, Math.max(H.pt + T.BRUSH_DRAWN, H.pc) + 3, -HALF * 1.05, xR, Math.max(H.pt + T.BRUSH_DRAWN, H.pc) + 4.2, -HALF * 0.2);
  const basement = box(xL, -0.7, -HALF * 1.05, xR, 0, HALF * 1.05);
  const cap = new THREE.CylinderGeometry(T.CAPILLARY / 2, T.CAPILLARY / 2, xR - xL, 16, 1, true).rotateZ(Math.PI / 2).translate((xL + xR) / 2, CAP_Y, CAP_Z);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const up = (v: THREE.Vector3) => at(v.clone().add(V(0, T.PATCH_DRAWN, 0))), down = (v: THREE.Vector3) => at(v.clone().add(V(0, -T.PATCH_DRAWN, 0)));
  const dr = 'drawn far larger than life';
  const parts: MicroPart[] = [
    { id: 'micro-tc-pt', name: 'Proximal tubule cell', kind: `${F.NA[0]}% of the sodium, ${F.WATER_PCT}% of the water`, cls: 'organ', color: [0.45, 0.32, 0.3], geometry: fin(cell(X.pt, H.pt)), label: at(V(X.pt - HALF * 0.6, H.pt * 0.8, -HALF * 0.6)),
      clue: 'The tall, mitochondria-rich cell of the first and leakiest stretch after the filter, which takes back most of what was filtered.',
      description: `The proximal tubule cell: tall, packed with mitochondria, with a brush border. It takes back about ${F.WATER_PCT} per cent of the filtered water and ${F.NA[0]} per cent of the sodium (and ${F.K_PCT[0]} per cent of the potassium), ${F.HCO3_PCT[0]} to ${F.HCO3_PCT[1]} per cent of the bicarbonate, and almost all the glucose and amino acids (OpenStax A&P 25.6). Water follows the solutes through aquaporin-1 and between the leaky cells, so the fluid leaves still at the concentration of plasma (isosmotic). It also secretes organic acids and drugs (penicillin, many diuretics) and makes ammonia. Its failure, Fanconi syndrome, spills glucose, amino acids, phosphate and bicarbonate into the urine.` },
    { id: 'micro-tc-brush', name: 'Brush border (proximal tubule)', kind: `drawn ${T.BRUSH_DRAWN} µm tall`, cls: 'organ', color: [0.6, 0.5, 0.45], geometry: fin(merge(brush)), label: at(V(X.pt - HALF * 0.7, H.pt + T.BRUSH_DRAWN, HALF * 0.8)),
      clue: 'A dense lawn of microvilli on the cells of the first part of the tubule: a huge surface for taking back most of the filtrate.',
      description: 'The microvilli of the proximal tubule, which give it a vast surface for its carriers, as the brush border of the gut does. Only the proximal tubule has one; the later segments are smooth.' },
    { id: 'micro-tc-sglt2', name: 'SGLT2 (glucose with Na⁺)', kind: `${F.SGLT2_NA} Na⁺ with each glucose · ${dr}`, cls: 'organ', color: [0.95, 0.75, 0.25], geometry: fin(sglt2.g), label: up(sglt2.at),
      clue: 'The high-capacity sodium-sugar carrier of the early tubule, which takes back nearly all filtered glucose; drugs that block it treat diabetes and heart failure.',
      description: `SGLT2 (SLC5A2), in the early proximal tubule: one Na\u207A with each glucose; it takes back ${F.SGLT2_PCT} per cent or more of the filtered glucose, and SGLT1 further along (two Na\u207A for each glucose, as in the gut) about ${F.SGLT1_PCT} per cent (Song et al. 2016). Glucose leaves the base by GLUT2. The carriers saturate: above a plasma glucose of about ${F.GLUCOSE_THRESHOLD} mg/dL (OpenStax) glucose spills into the urine and draws water with it (the polyuria of diabetes). The gliflozins (empagliflozin, dapagliflozin) block SGLT2 on purpose, so glucose and some sodium are lost in the urine.` },
    { id: 'micro-tc-nhe3', name: 'NHE3 (Na⁺ in, H⁺ out)', kind: `the main sodium entry · ${dr}`, cls: 'organ', color: [0.5, 0.75, 0.95], geometry: fin(nhe3.g), label: up(nhe3.at),
      clue: 'An apical exchanger of the first stretch of the tubule that swaps the main outside cation for a proton, which is how most of the filtered bicarbonate is reclaimed.',
      description: 'The Na\u207A/H\u207A exchanger NHE3 (OpenStax: "a Na\u207A/H\u207A antiporter excretes H\u207A into the lumen, while it recovers Na\u207A"). The H\u207A it secretes combines with filtered HCO\u2083\u207B to make CO\u2082 and water (carbonic anhydrase on the brush border); CO\u2082 enters the cell, is made back into H\u207A and HCO\u2083\u207B, and the HCO\u2083\u207B goes to the blood. So bicarbonate is reclaimed without crossing the apical membrane itself. Angiotensin II stimulates NHE3.' },
    { id: 'micro-tc-ca', name: 'Carbonic anhydrase', kind: `in the cell and on the brush border · ${dr}`, cls: 'organ', color: [0.4, 0.85, 0.75], geometry: fin(ca), label: at(V(X.pt + 4.5, H.pt * 0.75, 3)),
      clue: 'The enzyme that makes and breaks the acid of dissolved CO\u2082 in an instant, on which the reclaiming of the main blood buffer depends; a diuretic for mountain sickness blocks it.',
      description: 'Carbonic anhydrase (CA II inside the cell, CA IV on the brush border) speeds CO\u2082 + H\u2082O \u21cc H\u2082CO\u2083 \u21cc H\u207A + HCO\u2083\u207B (OpenStax: "An important enzyme is used to catalyze this mechanism"). Acetazolamide blocks it: bicarbonate (and with it sodium and water) is lost in the urine, giving a mild diuresis and a metabolic acidosis, which is why it is used for altitude sickness rather than for oedema (in glaucoma it works by cutting aqueous humour made by the eye).' },
    { id: 'micro-tc-glut2', name: 'GLUT2 (glucose to the blood)', kind: `basolateral · ${dr}`, cls: 'organ', color: [0.95, 0.6, 0.4], geometry: fin(glut2.g), label: down(glut2.at),
      clue: 'The carrier in the lower face of the first tubule cell through which reclaimed sugar leaves for the blood, down its gradient.',
      description: 'GLUT2 in the basolateral membrane of the proximal tubule cell: glucose taken in by SGLT2 leaves by facilitated diffusion into the interstitium and the peritubular capillary, as in the enterocyte.' },
    { id: 'micro-tc-tal', name: 'Thick ascending limb cell', kind: `${F.NA[1]}% of the sodium, no water`, cls: 'organ', color: [0.38, 0.3, 0.36], geometry: fin(cell(X.tal, H.tal)), label: at(V(X.tal, H.tal * 0.85, -HALF * 0.6)),
      clue: 'The cell of the watertight stretch of the loop that pumps salt out without water, making the medulla salty and the fluid dilute.',
      description: `The cell of the thick ascending limb of the loop of Henle: no brush border, many mitochondria, and no aquaporins, so it is "completely impermeable to water" (OpenStax). It takes back about ${F.NA[1]} per cent of the filtered sodium and ${F.K_PCT[1]} per cent of the potassium; salt leaves and water cannot follow, so the fluid leaves it dilute (${F.DILUTE[0]} to ${F.DILUTE[1]} mOsmol/L) and the salt builds the gradient of the medulla (the countercurrent multiplier of the nephron scene). Its cells also make uromodulin (Tamm-Horsfall protein), the matrix of urinary casts.` },
    { id: 'micro-tc-nkcc2', name: 'NKCC2 (Na⁺, K⁺, 2Cl⁻)', kind: `furosemide's target · ${dr}`, cls: 'organ', color: [0.95, 0.55, 0.3], geometry: fin(nkcc2.g), label: up(nkcc2.at),
      clue: 'The apical carrier of the watertight limb that takes in one sodium, one potassium and two chlorides together; the strongest diuretics block it.',
      description: 'The Na\u207A-K\u207A-2Cl\u207B cotransporter NKCC2, driven by the low sodium the basolateral pump keeps. Loop diuretics (furosemide, bumetanide) block it: the strongest diuretics, because so much sodium is taken back here and the medullary gradient collapses. They waste potassium (more sodium reaches the collecting duct), and calcium and magnesium (the voltage that drives them between the cells is lost), so they treat hypercalcaemia; they can damage hearing (a close relative, NKCC1, makes the fluid of the inner ear). Faults in NKCC2 or ROMK cause Bartter syndrome, which looks like taking a loop diuretic.' },
    { id: 'micro-tc-romkt', name: 'ROMK of the thick limb', kind: `K⁺ back to the lumen · ${dr}`, cls: 'organ', color: [0.45, 0.85, 0.4], geometry: fin(romkT.g), label: up(romkT.at),
      clue: 'A channel that lets the potassium the cotransporter brought in leak back into the tubule, so the cotransporter never runs short and the lumen turns positive.',
      description: 'ROMK, a potassium channel in the apical membrane. Most of the K\u207A that enters on NKCC2 leaks back into the lumen through it (OpenStax: "Most of the K\u207A that enters the cell via symporters returns to the lumen"), so NKCC2 is never short of potassium, and the lumen becomes positive. That positive voltage pushes Ca\u00b2\u207A and Mg\u00b2\u207A out between the cells.' },
    { id: 'micro-tc-para', name: 'Paracellular Ca²⁺ and Mg²⁺', kind: 'between the cells, pushed by the lumen-positive voltage', cls: 'organ', color: [0.9, 0.85, 0.5], geometry: fin(para), label: at(V(X.tal + W / 2, H.tal + 0.6, HALF)),
      clue: 'The route between neighbouring cells of the watertight limb by which two divalent cations are taken back, driven by the electrical charge of the fluid.',
      description: 'Junctions between the thick-limb cells that let calcium and magnesium through (claudin-16 and claudin-19), driven by the lumen-positive voltage that ROMK and the chloride exit set up. This is where most filtered magnesium is reclaimed. Loop diuretics remove the voltage, so calcium and magnesium are lost: the opposite of thiazides for calcium.' },
    { id: 'micro-tc-dct', name: 'Early distal tubule cell', kind: `DCT1 · most of the distal ${F.NA[2]}% of the sodium · watertight`, cls: 'organ', color: [0.36, 0.34, 0.3], geometry: fin(cell(X.dct, H.dct)), label: at(V(X.dct, H.dct * 0.85, -HALF * 0.6)),
      clue: 'The cell of the short stretch just after the macula densa that goes on taking back salt, but not water, by the carrier the commonest diuretic for high blood pressure blocks.',
      description: `The early distal convoluted tubule (DCT1), the diluting segment: it takes back salt by NCC alone (most of the distal tubule's ${F.NA[2]} per cent of the filtered sodium) and is almost watertight, so the fluid gets more dilute still. By its start about ${F.BY_DCT_PCT} per cent of the filtered water has been recovered (OpenStax); a further ${F.LATE_WATER_PCT[0]} to ${F.LATE_WATER_PCT[1]} per cent is taken back in the late distal tubule, connecting tubule and cortical collecting duct, and most of the last tenth in the medullary collecting duct. All of this happens only when ADH is present, so that with ADH more than 99 per cent of the filtered water is reclaimed (as in the urine and nephron scenes). Calcium is taken back just beyond it, in the next cell: in the mouse the calcium carriers are scarce here and plentiful in the late distal and connecting tubule (${F.DISTAL_SITES}).` },
    { id: 'micro-tc-ncc', name: 'NCC (Na⁺-Cl⁻)', kind: `thiazides' target · ${dr}`, cls: 'organ', color: [0.95, 0.7, 0.4], geometry: fin(ncc.g), label: up(ncc.at),
      clue: 'The apical sodium-chloride carrier of the early distal tubule, blocked by the commonest diuretics for high blood pressure.',
      description: 'The Na\u207A-Cl\u207B cotransporter NCC (SLC12A3). Thiazides (hydrochlorothiazide, chlortalidone) block it: a moderate diuresis, used for hypertension. They waste potassium and cause a metabolic alkalosis (more sodium reaches the collecting duct), raise uric acid and glucose, can lower blood sodium, and, unlike loop diuretics, lower the calcium in the urine (useful against calcium kidney stones). A faulty NCC is Gitelman syndrome, which looks like taking a thiazide.' },
    { id: 'micro-tc-cnt', name: 'Late distal and connecting tubule cell', kind: 'DCT2 and CNT · calcium under PTH; ENaC begins', cls: 'organ', color: [0.4, 0.36, 0.3], geometry: fin(cell(X.cnt, H.cnt)), label: at(V(X.cnt, H.cnt * 0.85, -HALF * 0.6)),
      clue: 'The cell of the end of the distal tubule and the short link to the collecting duct, where calcium is taken back under parathyroid hormone and the aldosterone-sensitive sodium channel first appears.',
      description: `The late distal convoluted tubule (DCT2) and the connecting tubule (CNT) that joins it to the collecting duct. Here the carriers change over: NCC fades, and the amiloride-sensitive sodium channel ENaC begins, so aldosterone already acts here as it does in the collecting duct; this is where most transcellular calcium is taken back, through TRPV5, carried across the cell on calbindin and pushed out below by NCX1 and the calcium pump (all found together in DCT2 and CNT, in the mouse: ${F.DISTAL_SITES}). OpenStax: PTH receptors here "induce the insertion of calcium channels on their luminal surface", and calcitriol "induces the production of calcium-binding proteins". Water is taken back here only with ADH.` },
    { id: 'micro-tc-enacd', name: 'ENaC begins (late distal tubule)', kind: `aldosterone's sodium channel, from DCT2 on · ${dr}`, cls: 'organ', color: [0.95, 0.6, 0.3], geometry: fin(enacD.g), label: up(enacD.at),
      clue: 'The amiloride-sensitive sodium channel, first appearing at the end of the distal tubule beside the thiazide-sensitive carrier, and running on down the collecting duct.',
      description: 'The epithelial sodium channel appears in the late distal tubule, side by side with NCC at first, and runs on through the connecting tubule into the collecting duct. So aldosterone\u2019s share of the sodium (the last few per cent) is taken back from here down, not only in the collecting duct; amiloride blocks it here too. The sodium it lets in makes the lumen negative, which drives potassium out, as in the principal cell.' },
    { id: 'micro-tc-trpv5', name: 'TRPV5 (Ca²⁺, raised by PTH)', kind: `calcium channel · ${dr}`, cls: 'organ', color: [0.85, 0.85, 0.95], geometry: fin(trpv5.g), label: up(trpv5.at),
      clue: 'A channel at the end of the distal tubule through which calcium is taken back, put in the membrane in greater numbers when the parathyroid glands sense low calcium.',
      description: 'TRPV5, the apical calcium channel of the late distal tubule and the connecting tubule; calcium crosses the cell on calbindin and leaves the base by a Na\u207A/Ca\u00b2\u207A exchanger and a Ca\u00b2\u207A pump. Parathyroid hormone acts on receptors here to raise calcium reabsorption (OpenStax: "The channels enhance Ca\u207A\u207A recovery from the forming urine"). With thiazides the sodium in the cells of the distal tubule falls and more calcium is reclaimed, so the urine holds less calcium.' },
    { id: 'micro-tc-ncx', name: 'NCX1 and the Ca²⁺ pump (calcium out)', kind: `basolateral · ${dr}`, cls: 'organ', color: [0.7, 0.75, 0.95], geometry: fin(ncx.g), label: down(ncx.at),
      clue: 'Two carriers in the lower face of the late distal cell that push reclaimed calcium out into the blood, one swapping it for sodium, one spending ATP.',
      description: `The sodium-calcium exchanger NCX1 (sodium in, calcium out, driven by the low sodium the Na\u207A/K\u207A-ATPase keeps) and the plasma-membrane Ca\u00b2\u207A-ATPase (PMCA), on the blood side of the late distal and connecting tubule cell. OpenStax: "as Na\u207A is pumped out of the cell, the resulting electrochemical gradient attracts Ca\u207A\u207A into the cell". In the mouse they are plentiful here and scarce in the early distal tubule (${F.DISTAL_SITES}).` },
    { id: 'micro-tc-pc', name: 'Principal cell', kind: `${F.NA[3]}% of the sodium · water with ADH`, cls: 'organ', color: [0.42, 0.38, 0.27], geometry: fin(cell(X.pc, H.pc)), label: at(V(X.pc, H.pc * 0.85, -HALF * 0.6)),
      clue: 'The commoner cell of the collecting duct, under two hormones: one that keeps sodium and loses potassium, and one that keeps water.',
      description: `The principal cell of the collecting duct (opened in full in the collecting duct scene). Under aldosterone it takes back the last ${F.NA[3]} per cent or so of the filtered sodium by ENaC and secretes potassium by ROMK; under ADH it puts aquaporin-2 in its apical membrane and water leaves for the salty medulla, so the urine ends anywhere from ${F.DILUTE[0]} to about ${F.MAX_OSM} mOsmol/L.` },
    { id: 'micro-tc-enac', name: 'ENaC and ROMK (principal cell)', kind: `aldosterone's channels · ${dr}`, cls: 'organ', color: [0.95, 0.55, 0.25], geometry: fin(enac.g), label: up(enac.at),
      clue: 'A sodium channel and a potassium channel side by side at the top of the duct cell; sodium in makes the lumen negative and drives potassium out.',
      description: 'The epithelial sodium channel and the potassium channel ROMK. Aldosterone, through its receptor in the nucleus, makes more of both and more Na\u207A/K\u207A-ATPase: sodium is kept and potassium lost. Amiloride and triamterene block ENaC, and spironolactone and eplerenone block the aldosterone receptor: the potassium-sparing diuretics, weak on their own, and dangerous with high potassium. This is why every diuretic that acts upstream (acetazolamide, loops, thiazides) wastes potassium: it delivers more sodium here.' },
    { id: 'micro-tc-aqp2', name: 'Aquaporin-2 (with ADH)', kind: `the regulated water door · ${dr}`, cls: 'organ', color: [0.3, 0.55, 0.95], geometry: fin(aqp2.g), label: up(aqp2.at),
      clue: 'The only water channel the body can put into the tubule wall and take out again, under the hormone of the posterior pituitary.',
      description: 'Aquaporin-2, inserted into the apical membrane of the principal cell when ADH acts through V2 receptors, cAMP and protein kinase A (shown step by step in the collecting duct scene). Without ADH the duct is watertight and the urine stays dilute (diabetes insipidus if ADH is missing or ignored); with too much (SIADH) the urine is concentrated and the blood sodium falls.' },
    { id: 'micro-tc-ic', name: 'Type A intercalated cell', kind: 'acid out, bicarbonate back', cls: 'organ', color: [0.42, 0.3, 0.38], geometry: fin(cell(X.ic, H.ic, W - 3)), label: at(V(X.ic, H.ic * 0.85, -HALF * 0.6)),
      clue: 'The dark cell of the collecting duct that pumps acid into the urine and returns bicarbonate to the blood.',
      description: 'The type A intercalated cell secretes H\u207A into the urine with an H\u207A-ATPase (and an H\u207A/K\u207A-ATPase, which also reclaims potassium), and returns new bicarbonate to the blood by the Cl\u207B/HCO\u2083\u207B exchanger AE1; the acid leaves buffered on phosphate and ammonia. OpenStax: "Intercalated cells reabsorb K\u207A and HCO\u2083\u207B while secreting H\u207A." Type B cells do the reverse (pendrin), in alkalosis. A fault here is distal (type 1) renal tubular acidosis, with urine that cannot be made acid.' },
    { id: 'micro-tc-hpump', name: 'H⁺-ATPase (acid out)', kind: `apical proton pump · ${dr}`, cls: 'organ', color: [0.9, 0.3, 0.4], geometry: fin(hpump.g), label: up(hpump.at),
      clue: 'An ATP-driven proton pump at the top of the dark duct cell, which can make the urine a thousand times more acid than blood.',
      description: 'The vacuolar H\u207A-ATPase in the apical membrane of the type A intercalated cell, which can lower urine pH to about 4.5. Aldosterone stimulates it, which is one reason aldosterone excess gives a metabolic alkalosis.' },
    { id: 'micro-tc-pump', name: 'Na⁺/K⁺-ATPase (every cell)', kind: `3 Na⁺ out, 2 K⁺ in · ${dr}`, cls: 'organ', color: [0.9, 0.35, 0.3], geometry: fin(pump), label: down(V(X.tal, 0, FRONT - 0.2)),
      clue: 'The pump in the lower face of every tubule cell, which keeps sodium low inside so that sodium will flow in from the tubular fluid by whatever carrier the segment has.',
      description: 'The sodium-potassium pump of the basolateral membrane, in every segment. It is the only step that uses ATP directly for most of the sodium reclaimed; each segment differs only in the apical door it lets sodium in by: SGLT2 and NHE3, NKCC2, NCC, ENaC. That is why each diuretic is defined by the apical carrier it blocks.' },
    { id: 'micro-tc-nuclei', name: 'Nuclei', kind: 'one to a cell', cls: 'organ', color: [0.45, 0.38, 0.55], geometry: fin(nuclei), label: at(V(X.cnt - 1, H.cnt * 0.5 + 2, -2)),
      clue: 'The control centre of each cell, where the steroid that saves sodium acts on the genes in the duct cell.',
      description: 'The nuclei. In the principal cell, aldosterone with its mineralocorticoid receptor acts here, turning on the genes for ENaC, ROMK and the pump, which is why aldosterone acts over hours.' },
    { id: 'micro-tc-tj', name: 'Tight junctions', kind: 'leaky early, tight late', cls: 'organ', color: [0.64, 0.62, 0.48], geometry: fin(tj), label: at(V(X.dct + W / 2, H.dct - 0.8, -HALF * 0.6)),
      clue: 'Seals between neighbouring cells: leaky in the first stretch after the filter, so water passes between cells, and sealed further on, so steep gradients can be held.',
      description: 'The tight junctions: leaky in the proximal tubule, where water and some salt pass between the cells; selective for calcium and magnesium in the thick ascending limb; tight in the distal tubule and collecting duct, which can hold urine far more dilute or concentrated than the blood.' },
    { id: 'micro-tc-fluid', name: 'Tubular fluid', kind: `from isosmotic to ${F.DILUTE[0]}-${F.MAX_OSM} mOsmol/L`, cls: 'vein', color: [0.35, 0.42, 0.5], geometry: fin(fluid), open: true, label: at(V(X.dct, Math.max(H.pt + T.BRUSH_DRAWN, H.pc) + 4.2, -HALF * 0.6)),
      clue: 'The filtrate above the cells, changing from segment to segment: isosmotic, then dilute, then set by one hormone.',
      description: `The filtrate, drawn as one strip over all six cells although in the kidney they lie millimetres apart along one tubule. It leaves the proximal tubule isosmotic, the thick ascending limb dilute (${F.DILUTE[0]} to ${F.DILUTE[1]} mOsmol/L), and the collecting duct anywhere up to about ${F.MAX_OSM} mOsmol/L.` },
    { id: 'micro-tc-basement', name: 'Basement membrane', kind: 'what the cells stand on', cls: 'organ', color: [0.64, 0.594, 0.457], geometry: fin(basement), label: at(V(X.ic + HALF, -0.35, HALF)),
      clue: 'The thin mat of collagen and laminin under the tubule cells.',
      description: 'The tubular basement membrane, of collagen IV and laminin. Everything reclaimed crosses it on its way to the peritubular capillary.' },
    { id: 'micro-tc-capillary', name: 'Peritubular capillary', kind: `${T.CAPILLARY} µm across`, cls: 'artery', color: [0.64, 0.13, 0.1], geometry: fin(cap), open: true, label: at(V(X.pt, CAP_Y, CAP_Z + T.CAPILLARY / 2)),
      clue: 'The vessel under the tubule into which everything reclaimed goes, and from which hormones and drugs arrive.',
      description: 'The peritubular capillary (in the medulla, the vasa recta). Its blood has just left the glomerulus, so its protein is concentrated and its pressure low, which helps it take up what the proximal tubule reclaims. Hormones (aldosterone, ADH, PTH, angiotensin II) arrive here and act on the basolateral side; most diuretics are secreted into the tubule from it by the proximal tubule and act from the lumen.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size. The cells are drawn ${T.HEIGHT_DRAWN.join(', ')} µm tall (proximal tubule, thick limb, early distal tubule, late distal and connecting tubule, collecting duct) and ${T.CELL_W_DRAWN} µm wide: the proportions of histology drawings, not measurements; the collecting duct cell is as in the collecting duct scene.`,
    'Six cells from one tubule, side by side: in the kidney they lie millimetres apart, the proximal tubule, distal tubule and connecting tubule in the cortex, the thick limb in the outer medulla and cortex, the collecting duct running down to the papilla. Each is opened at the front so that its inside shows.',
    `Off scale: every carrier is a patch about ${T.PATCH_DRAWN} µm across, about 150 times too large; a real cell has thousands of each spread over the face. The brush border is drawn ${T.BRUSH_DRAWN} µm tall, a choice. Not drawn: aquaporin-1 of the proximal tubule, the organic acid secretors, the macula densa, the magnesium channel of the early distal tubule and the type B intercalated cell. Where each distal carrier is drawn (NCC in the early distal cell; ENaC, TRPV5, NCX1 and the calcium pump in the late distal and connecting tubule cell) follows a study of the mouse (${F.DISTAL_SITES}); the boundary is gradual, not a step.`,
    `The shares of the filtered sodium (${F.NA.join(', ')} per cent) and water are OpenStax's table, as in the nephron and urine scenes.`,
  ];
  return { parts, facts };
}

const SEQ = {
  /** how long the sequence stands for, minutes: a drop of filtrate takes a few minutes from the glomerulus to the papilla (the nephron scene times the first stretch, about a minute, in rats). A drawing choice */
  MINUTES_DRAWN: 5,
  /** how long it plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 36,
};
function segments(): Motion {
  const { U } = T;
  const P = [0, 0.15, 0.3, 0.43, 0.57, 0.71, 0.86];
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.75, glow = 0.55): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const top = Math.max(H.pt + T.BRUSH_DRAWN, H.pc) + 3.6, capIn = CAP_Y + 1, capFront = CAP_Z + T.CAPILLARY / 2 - 1;
  const across = (x: number, h: number, xOut = x): Vec3[] => [[x, top, FRONT], [x, h + 0.2, FRONT], [x, h * 0.55, FRONT - 0.5], [xOut, 0.3, FRONT - 0.2], [xOut, -1.5, capFront], [xOut + 1, capIn, CAP_Z + 1]];
  const back = (x: number, h: number): Vec3[] => [[x, h * 0.6, FRONT - 0.8], [x, h + 0.2, FRONT], [x, top, FRONT]];
  const between = (x: number, h: number): Vec3[] => [[x, top, HALF * 0.6], [x, h - 0.6, HALF * 0.8], [x, 0.3, HALF * 0.8], [x, -1.5, capFront], [x + 1, capIn, CAP_Z + 1]];
  const dot = 0.75 * U;
  const tracks: Track[] = [
    lit('Proximal tubule cell', [1, 0.55, 0.4], 0, 0.02, P[1] - 0.01, P[1] + 0.02, 0.35, 0.2),
    lit('SGLT2 (glucose with Na⁺)', [1, 0.85, 0.3], 0, 0.02, P[1] - 0.01, P[1] + 0.02),
    lit('NHE3 (Na⁺ in, H⁺ out)', [0.55, 0.85, 1], 0.03, 0.05, P[1] - 0.01, P[1] + 0.02),
    lit('Carbonic anhydrase', [0.45, 1, 0.85], 0.05, 0.07, P[1] - 0.01, P[1] + 0.02),
    lit('Thick ascending limb cell', [1, 0.55, 0.4], P[1], P[1] + 0.02, P[2] - 0.01, P[2] + 0.02, 0.35, 0.2),
    lit('NKCC2 (Na⁺, K⁺, 2Cl⁻)', [1, 0.6, 0.3], P[1], P[1] + 0.02, P[2] - 0.01, P[2] + 0.02),
    lit('ROMK of the thick limb', [0.5, 1, 0.45], P[1] + 0.03, P[1] + 0.05, P[2] - 0.01, P[2] + 0.02),
    lit('Paracellular Ca²⁺ and Mg²⁺', [1, 0.95, 0.55], P[1] + 0.06, P[1] + 0.08, P[2] - 0.01, P[2] + 0.02, 0.85),
    lit('Early distal tubule cell', [1, 0.55, 0.4], P[2], P[2] + 0.02, P[3] - 0.01, P[3] + 0.02, 0.35, 0.2),
    lit('NCC (Na⁺-Cl⁻)', [1, 0.75, 0.4], P[2], P[2] + 0.02, P[3] - 0.01, P[3] + 0.02),
    lit('Late distal and connecting tubule cell', [1, 0.55, 0.4], P[3], P[3] + 0.02, P[4] - 0.01, P[4] + 0.02, 0.35, 0.2),
    lit('TRPV5 (Ca²⁺, raised by PTH)', [0.9, 0.9, 1], P[3], P[3] + 0.02, P[4] - 0.01, P[4] + 0.02),
    lit('NCX1 and the Ca²⁺ pump (calcium out)', [0.8, 0.85, 1], P[3] + 0.03, P[3] + 0.05, P[4] - 0.01, P[4] + 0.02),
    lit('ENaC begins (late distal tubule)', [1, 0.6, 0.3], P[3] + 0.05, P[3] + 0.07, P[4] - 0.01, P[4] + 0.02),
    lit('Principal cell', [1, 0.55, 0.4], P[4], P[4] + 0.02, P[6] - 0.01, P[6] + 0.02, 0.3, 0.2),
    lit('ENaC and ROMK (principal cell)', [1, 0.6, 0.3], P[4], P[4] + 0.02, P[5] - 0.01, P[5] + 0.02),
    lit('Aquaporin-2 (with ADH)', [0.35, 0.65, 1], P[5], P[5] + 0.02, P[6] - 0.01, P[6] + 0.02, 0.85),
    lit('Type A intercalated cell', [1, 0.55, 0.5], P[6], P[6] + 0.02, 0.98, 1, 0.35, 0.2),
    lit('H⁺-ATPase (acid out)', [1, 0.35, 0.45], P[6], P[6] + 0.02, 0.98, 1),
    { kind: 'flow', name: 'Na⁺ taken back (a marker)', paths: [across(X.pt - 3.5, H.pt, X.pt - 2), across(X.pt + 1.5, H.pt, X.pt + 2.5)], count: 16, radius: dot, colors: [[1, 0.7, 0.25]], emit: [0.01, P[1] - 0.03], life: 0.06, brightness: 1.3 },
    { kind: 'flow', name: 'Glucose (a marker)', paths: [across(X.pt - 3.5, H.pt, X.pt - 3)], count: 6, radius: dot * 1.2, colors: [[1, 1, 0.95]], emit: [0.01, P[1] - 0.03], life: 0.06, brightness: 1.4 },
    { kind: 'flow', name: 'H⁺ secreted (a marker)', paths: [back(X.pt + 2, H.pt), back(X.ic, H.ic)], count: 12, radius: dot * 0.8, colors: [[1, 0.35, 0.45]], emit: [0.02, 0.99], life: 0.05, brightness: 1.3 },
    { kind: 'flow', name: 'Na⁺, K⁺, 2Cl⁻ in by NKCC2 (a marker)', paths: [across(X.tal - 2.5, H.tal, X.tal)], count: 14, radius: dot, colors: [[1, 0.7, 0.25], [1, 1, 1]], emit: [P[1] + 0.01, P[2] - 0.02], life: 0.06, spread: 0.5 * U, brightness: 1.3 },
    { kind: 'flow', name: 'K⁺ back by ROMK (a marker)', paths: [back(X.tal + 2.5, H.tal)], count: 6, radius: dot, colors: [[0.55, 1, 0.45]], emit: [P[1] + 0.03, P[2] - 0.02], life: 0.05, brightness: 1.3 },
    { kind: 'flow', name: 'Ca²⁺ and Mg²⁺ between the cells (a marker)', paths: [between(X.tal + W / 2, H.tal)], count: 6, radius: dot, colors: [[0.95, 0.95, 1]], emit: [P[1] + 0.06, P[2] - 0.02], life: 0.06, brightness: 1.3 },
    { kind: 'flow', name: 'Na⁺ and Cl⁻ by NCC (a marker)', paths: [across(X.dct, H.dct, X.dct + 1)], count: 10, radius: dot, colors: [[1, 0.7, 0.25], [1, 1, 1]], emit: [P[2] + 0.01, P[3] - 0.02], life: 0.06, brightness: 1.3 },
    { kind: 'flow', name: 'Ca²⁺ through TRPV5, out by NCX1 (a marker)', paths: [across(X.cnt + 2.5, H.cnt, X.cnt + 2.5)], count: 8, radius: dot, colors: [[0.95, 0.95, 1]], emit: [P[3] + 0.01, P[4] - 0.02], life: 0.06, brightness: 1.3 },
    { kind: 'flow', name: 'Na⁺ in by ENaC (a marker)', paths: [across(X.cnt - 2.5, H.cnt, X.cnt - 2), across(X.pc - 3, H.pc, X.pc - 1)], count: 12, radius: dot, colors: [[1, 0.7, 0.25]], emit: [P[3] + 0.05, P[5] - 0.02], life: 0.06, brightness: 1.3 },
    { kind: 'flow', name: 'K⁺ out by ROMK (a marker)', paths: [back(X.pc - 2.5, H.pc)], count: 6, radius: dot, colors: [[0.55, 1, 0.45]], emit: [P[4] + 0.03, P[5] - 0.02], life: 0.05, brightness: 1.3 },
    { kind: 'flow', name: 'Water with ADH (a marker)', paths: [across(X.pc + 2.5, H.pc, X.pc + 2)], count: 14, radius: dot, colors: [[0.4, 0.75, 1]], emit: [P[5] + 0.01, P[6] - 0.02], life: 0.06, spread: 0.6 * U, brightness: 1.3 },
    {
      kind: 'readout', note: 'Steady values: OpenStax A&P 25.6 and Song et al. 2016, as in the nephron and urine scenes. Nothing here is computed.',
      items: [
        { label: 'Na⁺ taken back: PT · TAL · DCT · CD', unit: '%', text: F.NA.join(' · ') },
        { label: 'Water taken back in the PT', unit: '%', text: `${F.WATER_PCT}` },
        { label: 'Glucose by SGLT2', unit: '%', text: `${F.SGLT2_PCT} or more` },
        { label: 'Glucose spills above', unit: 'mg/dL', text: `about ${F.GLUCOSE_THRESHOLD}` },
        { label: 'Fluid leaving the thick limb', unit: 'mOsmol/L', text: `${F.DILUTE[0]}–${F.DILUTE[1]}` },
        { label: 'Bicarbonate taken back in the PT', unit: '%', text: `${F.HCO3_PCT[0]}–${F.HCO3_PCT[1]}` },
      ],
    },
  ];
  return {
    kind: 'schematic', seconds: SEQ.MINUTES_DRAWN * 60, shown: SEQ.SHOWN_DRAWN, loop: false, span: 'Down the tubule, segment by segment', uneven: true,
    units: { per: U, origin: [0, 1.2, 0] },
    note: 'A diagram of what each kind of tubule cell does, drawn on the parts of this scene; the shares of the filtered load are OpenStax\u2019s table, as in the nephron and urine scenes. The beads are markers, drawn, not counted, and far larger than ions. Nothing here is computed.',
    scale: `In life all the segments work at once, and a drop of filtrate takes minutes to pass them all (about ${SEQ.MINUTES_DRAWN} are taken here: a drawing choice). The captions take the cells one after another, each for the same time; no step is shown at its true speed.`,
    phases: [
      { at: P[0], name: 'Proximal tubule: the bulk', look: ['Proximal tubule cell', 'SGLT2 (glucose with Na⁺)', 'NHE3 (Na⁺ in, H⁺ out)'], deeper: 'µ:nephron',
        text: `The proximal tubule takes back about ${F.WATER_PCT} per cent of the filtered water and ${F.NA[0]} per cent of the sodium, ${F.HCO3_PCT[0]} to ${F.HCO3_PCT[1]} per cent of the bicarbonate and nearly all the glucose and amino acids. Sodium enters by SGLT2 (with glucose; SGLT2 inhibitors block it) and NHE3 (for H\u207A, which with carbonic anhydrase reclaims bicarbonate; acetazolamide blocks the enzyme). Water follows, so the fluid stays isosmotic. Glucose spills into the urine above about ${F.GLUCOSE_THRESHOLD} mg/dL.` },
      { at: P[1], name: 'Thick ascending limb: salt without water', look: ['Thick ascending limb cell', 'NKCC2 (Na⁺, K⁺, 2Cl⁻)', 'ROMK of the thick limb', 'Paracellular Ca²⁺ and Mg²⁺'],
        text: `NKCC2 takes in Na\u207A, K\u207A and 2 Cl\u207B together; ROMK lets the K\u207A leak back, which makes the lumen positive and pushes Ca\u00b2\u207A and Mg\u00b2\u207A out between the cells. About ${F.NA[1]} per cent of the filtered sodium is taken back, but no water: the fluid leaves dilute (${F.DILUTE[0]} to ${F.DILUTE[1]} mOsmol/L) and the medulla is made salty. Loop diuretics (furosemide) block NKCC2: a large diuresis, with loss of potassium, calcium and magnesium.` },
      { at: P[2], name: 'Early distal tubule: NCC', look: ['Early distal tubule cell', 'NCC (Na⁺-Cl⁻)'],
        text: `The diluting segment (DCT1) goes on taking back salt by NCC, most of the distal tubule's ${F.NA[2]} per cent of the filtered sodium, and is almost watertight; water is taken back only beyond it, and only with ADH. Thiazides block NCC: a moderate diuresis, potassium lost, and less calcium in the urine (the opposite of loop diuretics).` },
      { at: P[3], name: 'Late distal and connecting tubule: calcium, and ENaC begins', look: ['Late distal and connecting tubule cell', 'TRPV5 (Ca²⁺, raised by PTH)', 'NCX1 and the Ca²⁺ pump (calcium out)', 'ENaC begins (late distal tubule)'],
        text: 'At the end of the distal tubule (DCT2) and in the connecting tubule the carriers change over. Calcium enters by TRPV5, more of them under PTH, crosses the cell on calbindin (made under calcitriol) and leaves by NCX1 and the calcium pump. NCC fades and ENaC begins, so aldosterone, and amiloride, act from here on (in the mouse, where these sites were mapped).' },
      { at: P[4], name: 'Collecting duct: aldosterone', look: ['Principal cell', 'ENaC and ROMK (principal cell)'], deeper: 'µ:ductcell',
        text: `Aldosterone makes the principal cell (and, before it, the late distal and connecting tubule) take back the last ${F.NA[3]} per cent or so of the sodium by ENaC; the lumen turns negative and potassium leaves by ROMK. Amiloride (on ENaC) and spironolactone (on the receptor) spare potassium. Every diuretic further up wastes potassium because it delivers more sodium here.` },
      { at: P[5], name: 'Collecting duct: ADH and water', look: ['Aquaporin-2 (with ADH)', 'Principal cell'],
        text: `With ADH, aquaporin-2 is put into the apical membrane and water leaves for the salty medulla; the urine can reach about ${F.MAX_OSM} mOsmol/L. Without ADH the duct stays watertight and the urine stays as dilute as the thick limb and distal tubule left it, down to about ${F.DILUTE[0]}.` },
      { at: P[6], name: 'Intercalated cells: acid out', look: ['Type A intercalated cell', 'H⁺-ATPase (acid out)'],
        text: 'The type A intercalated cell pumps H\u207A into the urine with its H\u207A-ATPase (and H\u207A/K\u207A-ATPase) and returns new bicarbonate to the blood by AE1; the acid leaves on phosphate and ammonia. Type B cells do the reverse in alkalosis. Aldosterone drives the proton pump too, so aldosterone excess gives hypokalaemia and a metabolic alkalosis.' },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'tubulecells', title: 'Nephron cells, segment by segment', view: [0.1, 0.25, 1], organ: ['Kidney', 'Kidneys and bladder'], study: ['excretory'], build: tubulecells, motion: segments(), first: 'Late distal and connecting tubule cell', wide: 6.5,
  names: ["Proximal tubule cell", "Brush border (proximal tubule)", "SGLT2 (glucose with Na⁺)", "NHE3 (Na⁺ in, H⁺ out)", "Carbonic anhydrase", "GLUT2 (glucose to the blood)", "Thick ascending limb cell", "NKCC2 (Na⁺, K⁺, 2Cl⁻)", "ROMK of the thick limb", "Paracellular Ca²⁺ and Mg²⁺", "Early distal tubule cell", "NCC (Na⁺-Cl⁻)", "Late distal and connecting tubule cell", "ENaC begins (late distal tubule)", "TRPV5 (Ca²⁺, raised by PTH)", "NCX1 and the Ca²⁺ pump (calcium out)", "Principal cell", "ENaC and ROMK (principal cell)", "Aquaporin-2 (with ADH)", "Type A intercalated cell", "H⁺-ATPase (acid out)", "Na⁺/K⁺-ATPase (every cell)", "Nuclei", "Tight junctions", "Tubular fluid", "Basement membrane", "Peritubular capillary"],
  of: () => false,
  blurb: 'Six tubule cells side by side, each with its door for sodium: SGLT2 and NHE3 in the proximal tubule, NKCC2 and ROMK in the thick ascending limb, NCC in the early distal tubule, calcium by TRPV5 and the first ENaC in the late distal and connecting tubule, ENaC, ROMK and aquaporin-2 in the principal cell, the proton pump of the intercalated cell, and the diuretic that blocks each.',
};
