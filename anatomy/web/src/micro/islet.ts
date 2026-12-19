import * as THREE from 'three';
import { blob, rng, merge, V, tube, coil as coilIn, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The pancreas: an islet of Langerhans among the acini. In micrometres, then enlarged by one factor. "reference":
 * the usual value of histology texts (see the README for which were checked against a source).
 */
const P = {
  /** metres of the scene per micrometre: 800 times life size */
  U: 8e-4,
  /** islet, across. measured: mean islet diameter 113.83 +/- 7.05 um (perimeter method) or 104.02 +/- 5.67 um (area method), whole healthy human pancreas; islets binned 50-300 um (Ionescu-Tirgoviste et al. 2015, Sci Rep (PMC4586491); Bosco et al. 2010, Diabetes (PMC2857900); https://pmc.ncbi.nlm.nih.gov/articles/PMC4586491/) */
  ISLET: 120,
  /** an islet cell. measured: average islet cell volume 805 +/- 9 um3 (range 632-895); beta cell in native pancreas about 1000 um3 (Pisania et al. 2010, Lab Invest (PMC2966538); https://pmc.ncbi.nlm.nih.gov/articles/PMC2966538/) */
  CELL: 10,
  /** shares of the islet's cells. measured: human islets: ~60% beta cells, ~30% alpha cells, remainder delta cells (<10%), PP cells (<5%) and epsilon cells (Ionescu-Tirgoviste et al. 2015, Sci Rep (PMC4586491), summarising detailed human studies; https://pmc.ncbi.nlm.nih.gov/articles/PMC4586491/) */
  SHARE: [0.6, 0.3, 0.1] as [number, number, number],
  /** acinus, across, and its cells. measured: acinus 33.5-41.2 um across, acinar cell height 13.4-15.7 um (buffalo fetus); mouse acinar unit 1194 um2 (about 39 um across), acinar cell 208 um2 (about 16 um) (Gupta, Uppal et al. 2016, Vet Med Int (buffalo fetal pancreas); J Cachexia Sarcopenia Muscle, PMC12512902 (mouse controls); https://pmc.ncbi.nlm.nih.gov/articles/PMC4770157/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC12512902/). Animal data only (no normal human morphometry found) */
  ACINUS: 40,
  /** capillary. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
};

function islet() {
  const { U } = P, rand = rng(61), R = P.ISLET / 2, r = P.CELL / 2;
  const coil = (start: THREE.Vector3, dir: THREE.Vector3, centre: THREE.Vector3, radius: number, length: number, exit: THREE.Vector3, sep: number) => coilIn(rand, start, dir, centre, radius, length, exit, sep, [], 6);
  // capillaries winding through the islet
  const capPaths: THREE.Vector3[][] = [];
  for (let k = 0; k < 4; k++) { const a = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(R + 14), b = a.clone().negate().add(V(rand() * 30 - 15, rand() * 30 - 15, rand() * 30 - 15)); capPaths.push(coil(a, a.clone().negate(), V(0, 0, 0), R * 0.9, 260, b, 22)); }
  const nearCap = (p: THREE.Vector3) => capPaths.some((path) => path.some((q) => q.distanceTo(p) < r + P.CAP / 2 + 0.5));
  // the cells: packed at random, a quarter of the ball left out towards the viewer
  const cellsAt: THREE.Vector3[] = [], grid = new Map<string, THREE.Vector3[]>(), key = (p: THREE.Vector3) => `${Math.floor(p.x / 10)}|${Math.floor(p.y / 10)}|${Math.floor(p.z / 10)}`;
  for (let k = 0; k < 60000 && cellsAt.length < 1400; k++) {
    const p = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(2 * R);
    if (p.length() > R - r * 0.6 || (p.x > 0 && p.z > 0 && p.y > -R * 0.2) || nearCap(p)) continue;
    let ok = true;
    for (let dx = -1; dx <= 1 && ok; dx++) for (let dy = -1; dy <= 1 && ok; dy++) for (let dz = -1; dz <= 1 && ok; dz++) for (const q of grid.get(`${Math.floor(p.x / 10) + dx}|${Math.floor(p.y / 10) + dy}|${Math.floor(p.z / 10) + dz}`) ?? []) if (q.distanceTo(p) < P.CELL * 0.93) { ok = false; break; }
    if (!ok) continue;
    cellsAt.push(p); const l = grid.get(key(p)); if (l) l.push(p); else grid.set(key(p), [p]);
  }
  const kinds: THREE.BufferGeometry[][] = [[], [], []], seen: THREE.Vector3[] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  const ball = blob(r, r, r, 0, 0, 0, 7);
  for (const p of cellsAt) { const t = rand(), k = t < P.SHARE[0] ? 0 : t < P.SHARE[0] + P.SHARE[1] ? 1 : 2; kinds[k].push(ball.clone().translate(p.x, p.y, p.z)); if (p.z + p.x * 0.3 > seen[k].z + seen[k].x * 0.3 && p.x < 0) seen[k] = p; }
  // the acini round about: each a cluster of wedge-shaped cells round a small lumen, with a ductule leaving it
  const acini: THREE.BufferGeometry[] = [], ducts: THREE.BufferGeometry[] = [], AR = P.ACINUS / 2, main = [V(-R - 95, -R - 60, -40), V(-20, -R - 78, -20), V(R + 80, -R - 55, 10)];
  let acAt = V(0, 0, 0), duAt = V(0, 0, 0);
  for (let k = 0; k < 14; k++) {
    const d = V(rand() - 0.5, rand() * 0.9 - 0.75, rand() - 0.6).normalize(), c = d.clone().multiplyScalar(R + AR + 10 + rand() * 22);
    for (let j = 0; j < 9; j++) { const e = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(); acini.push(blob(7.5, 7.5, 7.5, c.x + e.x * (AR - 8), c.y + e.y * (AR - 8), c.z + e.z * (AR - 8), 7)); }
    const t = Math.min(1, Math.max(0, (c.x + R + 95) / (2 * R + 175))), on = main[0].clone().lerp(main[1], Math.min(1, t * 2)).lerp(main[2], Math.max(0, t * 2 - 1));
    ducts.push(tube([c, c.clone().lerp(on, 0.5).add(V(0, -6, 0)), on], 2.2, 5, 4));
    if (c.z > acAt.z) { acAt = c.clone().add(V(0, 0, AR)); duAt = c.clone().lerp(on, 0.5).add(V(0, -6, 2.5)); }
  }
  ducts.push(tube(main, 6, 8, 6));
  const caps = capPaths.map((p) => tube(p, P.CAP / 2, 6, 2));
  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, pct = (k: number) => Math.round((kinds[k].length / cellsAt.length) * 100);
  const parts: MicroPart[] = [
    { id: 'micro-is-beta', name: 'Beta cells', kind: `${um(P.CELL)} · ${pct(0)}% of the islet here`, cls: 'gland', color: [0.75, 0.55, 0.15], geometry: fin(merge(kinds[0])), label: at(seen[0].clone().add(V(0, 0, r))),
      clue: 'The most numerous cells of the islet. They release their hormone when blood glucose rises, and it makes muscle, fat and liver take glucose up and store it.',
      description: 'The majority of the islet. They secrete insulin when blood glucose rises: glucose enters, ATP rises, potassium channels close, the cell depolarizes, calcium enters and insulin is released. Insulin makes muscle and fat take up glucose (by putting GLUT4 carriers in their membranes) and makes the liver store it as glycogen; it promotes the building of fat and protein. Hormones from the gut, the incretins GIP and GLP-1, act on Gs-coupled receptors here and amplify the release while glucose is high. Type 1 diabetes is the autoimmune destruction of these cells; in type 2 the tissues respond poorly to insulin.' },
    { id: 'micro-is-alpha', name: 'Alpha cells', kind: `${um(P.CELL)} · ${pct(1)}%`, cls: 'gland', color: [0.75, 0.25, 0.3], geometry: fin(merge(kinds[1])), label: at(seen[1].clone().add(V(0, 0, r))),
      clue: 'They release their hormone when blood glucose falls, and it makes the liver break down glycogen and make new glucose.',
      description: 'They secrete glucagon when blood glucose falls. Glucagon acts on the liver: glycogen is broken down and new glucose is made (gluconeogenesis), and blood glucose rises. Insulin and glucagon are antagonists; each is controlled by negative feedback through the glucose level itself. GLP-1 from the gut also holds glucagon down after a meal.' },
    { id: 'micro-is-delta', name: 'Delta cells', kind: `${um(P.CELL)} · ${pct(2)}%`, cls: 'gland', color: [0.3, 0.55, 0.75], geometry: fin(merge(kinds[2])), label: at(seen[2].clone().add(V(0, 0, r))),
      clue: 'The fewest. Their hormone is a brake: it holds back the release of both of the other two, and slows the gut.',
      description: 'They secrete somatostatin, which inhibits the release of both insulin and glucagon and slows digestion and absorption.' },
    { id: 'micro-is-capillary', name: 'Capillaries', kind: `${um(P.CAP)} across`, cls: 'artery', color: [0.75, 0.12, 0.1], geometry: fin(merge(caps)), label: at(capPaths[0][0]),
      clue: 'The hormones are released straight into these: an endocrine gland has no duct. Their walls are full of pores to let the hormones through.',
      description: 'An islet is richly supplied with capillaries whose walls are full of pores (fenestrated). Its cells release their hormones into the blood, not into a duct: that is what endocrine means. The blood leaves by the portal vein, so the liver receives the hormones first and at the highest concentration.' },
    { id: 'micro-is-acinus', name: 'Acinar cells', kind: `acinus ${um(P.ACINUS)} across`, cls: 'organ', color: [0.6, 0.3, 0.4], geometry: fin(merge(acini)), label: at(acAt),
      clue: 'The other, far larger part of the organ: clusters of cells that make digestive enzymes and release them into ducts, most of them as inactive precursors.',
      description: 'The exocrine pancreas, about 98 per cent of the organ: clusters (acini) of cells that make digestive enzymes and release them into ducts. Amylase and lipase are made active; the proteases are made as inactive zymogens (trypsinogen, chymotrypsinogen), so they do not digest the pancreas itself. Enteropeptidase in the duodenum turns trypsinogen into trypsin, which activates the rest. CCK from the duodenum triggers the release.' },
    { id: 'micro-is-duct', name: 'Pancreatic ducts', kind: 'ductules and a duct', cls: 'gland', color: [0.4, 0.62, 0.3], geometry: fin(merge(ducts)), label: at(duAt),
      clue: 'They carry the enzymes to the duodenum, and their own cells add bicarbonate to neutralize the acid arriving from the stomach.',
      description: 'The ductules that drain the acini, joining into ducts that lead to the main pancreatic duct and the duodenum. The duct cells add a bicarbonate-rich fluid, when secretin signals that acid has arrived, which neutralizes the stomach\'s acid so the enzymes can work.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The islet is ${P.ISLET} µm across with ${cellsAt.length} cells of ${P.CELL} µm drawn (a quarter is cut away); textbooks give the pancreas about a million islets (measured estimates run from about 3 to 15 million).`,
    'Simplified: the cells are balls; which cell is of which kind is assigned at random in the stated proportions (in man the kinds are intermingled; in rodents the beta cells form the core).',
  ];
  return { parts, facts };
}

/**
 * The islet answering a meal, as motion: a diagram of the order of events in the beta cells when glucose rises, then, when it
 * has fallen again, in the alpha cells. Two times are from sources (the first burst of insulin in man; glucose back down
 * after a meal); the rest is a drawing choice.
 */
const RELEASE = {
  /** when the first spike of insulin release comes after glucose is raised, minutes, in man. measured: "A first spike of insulin release (107 +/- 12 mU/min) occurred in all the subjects at 2.2 +/- 0.2 min", followed in 16 of 17 by a second spike at 11.3 +/- 0.9 min, "the initial, oscillatory phase" lasting "from 0 to 25 min, on average" (17 healthy volunteers, an intravenous glucose bolus, insulin delivery reconstructed from plasma insulin; Ferrannini and Pilo 1979, J Clin Invest 64:243, abstract; https://www.jci.org/articles/view/109445). (In mice the first burst peaks at about 1 min: Henquin et al. 2006, Diabetes 55:441) */
  FIRST_PEAK_MIN: 2.2,
  /** how long the first phase lasts, minutes. reference: "Within 10 min of a rapid elevation in plasma glucose levels, beta cells start first-phase insulin secretion followed by a sustained second phase"; the first phase is "a switch from a rapid increase to a rapid decrease in the insulin secretion rate during the first 10-20 min following a hyperglycemic stimulus"; a clear first phase is seen only with a rapid intravenous rise, not after a meal; "In most individuals with impaired glucose tolerance (IGT) or overt diabetes we observe a reduction in the early insulin" response (Di Giuseppe et al. 2023, Trends Endocrinol Metab 34(4), review; https://doi.org/10.1016/j.tem.2023.02.001) */
  FIRST_PHASE_MIN: 10,
  /** when glucose is back down after a meal, minutes. measured: after the fast-absorbed meals "a rapid decline after 2 hours", fasting glucose about 80 mg/dL (healthy people on continuous monitors; Freckmann et al. 2007, as cited in bodymotion/endocrine.ts) */
  FALL_MIN: 120,
  /** how much more insulin glucose by mouth releases than the same glucose into a vein: the incretin effect. measured: GIP (K cells, upper gut) and GLP-1 (L cells, lower gut) "are responsible for the incretin effect: a two- to three-fold higher insulin secretory response to oral as compared to intravenous glucose administration"; incretins "stimulate insulin secretion together with hyperglycaemia"; in type 2 diabetes the effect is "diminished or no longer present" because GIP works poorly, while "the insulinotropic and glucagonostatic effects of GLP-1 are preserved" (Nauck and Meier 2018, Diabetes Obes Metab 20 Suppl 1:5, abstract opened; PMID 29364588) */
  INCRETIN_FOLD: 'two to three',
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 32,
};
/** the centre lines of tubes that were made ring by ring and merged into one part (each ring has `ring` vertices): one path for each tube, in metres as built */
function tubeLines(g: THREE.BufferGeometry | undefined, ring: number): Vec3[][] {
  if (!g) return [];
  const p = g.attributes.position, mids: THREE.Vector3[] = [];
  for (let i = 0; i + ring <= p.count; i += ring) { const c = new THREE.Vector3(); for (let j = 0; j < ring; j++) c.add(new THREE.Vector3(p.getX(i + j), p.getY(i + j), p.getZ(i + j))); mids.push(c.multiplyScalar(1 / ring)); }
  const step = mids.slice(1).map((m, i) => m.distanceTo(mids[i])).sort((a, b) => a - b), usual = step[Math.floor(step.length / 2)] || 1;
  const out: Vec3[][] = [[]];
  mids.forEach((m, i) => { if (i && m.distanceTo(mids[i - 1]) > usual * 5) out.push([]); out[out.length - 1].push([m.x, m.y, m.z]); });
  return out.filter((l) => l.length > 3);
}
function insulinRelease(): Motion {
  const U = P.U, lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.7, glow = 0.5): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  /** where each part of the story begins: the insulin branch takes the first 0.6 of the playing time, the glucagon branch the rest */
  const G = 0.62;
  return {
    kind: 'schematic', seconds: (RELEASE.FALL_MIN + 30) * 60, shown: RELEASE.SHOWN_DRAWN, loop: false, uneven: true, span: 'A meal: glucose rises and insulin is released; by two to three hours glucose is back to fasting and glucagon back to its basal level; as the fast lengthens, glucagon rises (the steps compressed)',
    note: `A diagram of the order of events when glucose makes the beta cells release insulin, and when falling glucose makes the alpha cells release glucagon, drawn on this scene's parts. The dots are glucose, insulin and glucagon in the islet's own capillaries, drawn thousands of times too large (wider than the capillary itself, so that they show through its wall) and not tracked; the changes inside a cell (ATP, channels, calcium) cannot be drawn at this size and are shown as colour over all the cells of a kind (the beta cells darkened while the alpha cells, lit red-orange, are at work). Times from sources: the first spike of insulin in man (${RELEASE.FIRST_PEAK_MIN} min after an intravenous glucose bolus, Ferrannini and Pilo 1979) and glucose falling about ${RELEASE.FALL_MIN / 60} h after a meal (Freckmann et al. 2007).`,
    scale: `Not one time scale. The insulin branch covers minutes: in man the first spike of insulin release comes about ${RELEASE.FIRST_PEAK_MIN} min after glucose is raised quickly (into a vein), and the first phase is over within about ${RELEASE.FIRST_PHASE_MIN} min; a slower second phase then lasts as long as glucose stays high. After a meal glucose rises more slowly and the two phases blur. The glucagon branch begins about ${RELEASE.FALL_MIN / 60} h later, when glucose has come back down; the steps within each branch are shown at equal length, which they are not.`,
    phases: [
      { at: 0, name: 'Blood glucose rises', look: ['Capillaries', 'Beta cells'],
        text: 'After a meal glucose from the gut arrives in the blood. An islet has a rich supply of leaky capillaries, so its cells sample the blood directly: the beta cell is its own glucose sensor.' },
      { at: 0.09, name: 'Glucose enters the beta cell', look: ['Beta cells', 'Capillaries'],
        text: 'Glucose enters through a GLUT transporter by facilitated diffusion, which needs no insulin (GLUT1 and GLUT3 in human beta cells, GLUT2 in rodents), and is phosphorylated by glucokinase. Both keep pace with the blood level, so the more glucose outside, the more is burnt inside (glycolysis, then the mitochondria) and the more ATP the cell holds.' },
      { at: 0.18, name: 'ATP closes K⁺ channels', look: ['Beta cells'],
        text: 'The beta cell has K⁺ channels that ATP closes. With ATP up, they shut, K⁺ stops leaking out and the cell depolarises. Sulfonylurea drugs close the same channel, which is how they release insulin.' },
      { at: 0.25, name: 'Calcium enters', look: ['Beta cells'],
        text: 'Depolarisation opens voltage-gated Ca²⁺ channels and Ca²⁺ flows in: the same signal that releases transmitter at a synapse.' },
      { at: 0.32, name: 'Insulin granules fuse: two phases', look: ['Beta cells', 'Capillaries'],
        text: `Ca²⁺ makes the stored granules fuse with the membrane and release insulin, together with the C-peptide cut from it when it was made. Granules already docked give a first burst: in man its first spike comes about ${RELEASE.FIRST_PEAK_MIN} minutes after a quick rise in glucose and the first phase is over within about ${RELEASE.FIRST_PHASE_MIN}. A slower second phase follows for as long as glucose stays high. Loss of the first phase is one of the earliest signs of type 2 diabetes.` },
      { at: 0.4, name: 'The gut\'s push: incretins (GIP and GLP-1)', look: ['Beta cells', 'Alpha cells'],
        text: `After a meal glucose does not come alone: the same food has made K cells of the upper small intestine release GIP and L cells further down release GLP-1 (open "Intestinal villi" to see them). On the beta cell each binds its own Gs-coupled receptor, adenylate cyclase makes cAMP, and protein kinase A makes the calcium signal release more granules. They amplify but do not trigger: they work only while glucose is up. That is why glucose by mouth gives ${RELEASE.INCRETIN_FOLD} times the insulin of the same glucose into a vein (the incretin effect, Nauck and Meier 2018). GLP-1 also holds back the alpha cells. In type 2 diabetes GIP has lost most of its effect but GLP-1 still works: the basis of GLP-1 receptor agonists (semaglutide, liraglutide) and of DPP-4 inhibitors, which block the enzyme that destroys GLP-1 almost as soon as it is released (Holst 2007).` },
      { at: 0.48, name: 'Insulin leaves; glucagon is held down', look: ['Capillaries', 'Alpha cells'],
        text: 'Insulin goes by the portal vein to the liver first, then to muscle and fat, which take up glucose and store it (glycogen, fat). As blood glucose falls, so does release: negative feedback. Inside the islet insulin (with the zinc released beside it) holds back the alpha cells, so glucagon falls as insulin rises; delta cells (somatostatin) damp both.' },
      { at: G, name: 'Hours later: glucose falls, alpha cells wake', look: ['Alpha cells', 'Capillaries'],
        text: `About ${RELEASE.FALL_MIN / 60} hours after the meal glucose is back near its fasting level. The beta cells go quiet, and with their insulin and zinc gone, and less somatostatin from the delta cells, the brake on the alpha cells is lifted and glucagon returns to its basal level by two to three hours, rising above it only as the fast lengthens (the post-absorptive state, overnight); low glucose also acts on the alpha cells directly (how is still debated). Protein in the meal (amino acids) and the sympathetic nerves and adrenaline also drive glucagon release; that is why glucagon can rise after a meal rich in protein.` },
      { at: 0.76, name: 'Glucagon to the liver', look: ['Capillaries', 'Alpha cells'],
        text: 'Glucagon leaves by the same capillaries and the portal vein, so the liver gets it first and strongest. On the hepatocyte it binds a Gs-coupled receptor: cAMP and protein kinase A switch glycogen breakdown on and glycogen synthesis off, start gluconeogenesis (from amino acids, lactate and glycerol) and, in a long fast, ketone bodies. Glucose released by the liver brings blood glucose back up: the other half of the feedback loop. Glucagon has little direct effect on muscle, which lacks its receptor.' },
      { at: 0.9, name: 'Balance: the ratio counts', look: ['Alpha cells', 'Beta cells', 'Delta cells'],
        text: 'Blood glucose is held between the two: the liver answers the ratio of insulin to glucagon in the portal blood more than either alone. In type 1 diabetes the beta cells are gone, the brake on the alpha cells goes with them, and too much glucagon adds to the high glucose and the ketones.' },
    ],
    tracks: (geometry) => {
      const lines = tubeLines(geometry('Capillaries'), 7), late = lines.map((l) => l.slice(Math.floor(l.length * 0.45)));
      const flows: Track[] = lines.length ? [
        { kind: 'flow', name: 'Glucose (drawn far too large)', paths: lines, count: 70, radius: (P.CAP / 2 + 1.6) * U, colors: [[0.55, 1, 0.35]], spread: 1.2 * U, emit: [0.01, 0.2], life: 0.18 },
        { kind: 'flow', name: 'Insulin (drawn far too large)', paths: late, count: 80, radius: (P.CAP / 2 + 1.6) * U, colors: [[0.3, 0.95, 1]], spread: 1.2 * U, emit: [0.36, 0.56], life: 0.09, brightness: 1.6 },
        { kind: 'flow', name: 'Glucagon (drawn far too large)', paths: late, count: 60, radius: (P.CAP / 2 + 1.6) * U, colors: [[1, 0.35, 0.1]], spread: 1.2 * U, emit: [0.7, 0.94], life: 0.09, brightness: 1.6 },
      ] : [];
      return [
        ...flows,
        lit('Capillaries', [1, 0.95, 0.8], 0, 0.04, 0.22, 0.3, 0.15, 0.2),
        { kind: 'keys', part: 'Beta cells', glow: 0.5, keys: [{ at: 0.1, color: [1, 0.85, 0.4], tint: 0 }, { at: 0.18, color: [1, 0.85, 0.4], tint: 0.3 }, { at: 0.24, color: [1, 0.6, 0.2], tint: 0.6 }, { at: 0.32, color: [1, 0.45, 0.25], tint: 0.8 }, { at: 0.5, color: [1, 0.45, 0.25], tint: 0.8 }, { at: 0.58, color: [1, 0.6, 0.2], tint: 0.25 }, { at: G, color: [0.3, 0.25, 0.15], tint: 0.45 }, { at: 0.97, color: [0.3, 0.25, 0.15], tint: 0.45 }, { at: 1, color: [0.3, 0.25, 0.15], tint: 0.2 }] },
        { kind: 'keys', part: 'Alpha cells', glow: 0.5, keys: [{ at: 0.47, color: [0.2, 0.25, 0.4], tint: 0 }, { at: 0.54, color: [0.2, 0.25, 0.4], tint: 0.55 }, { at: G - 0.01, color: [0.2, 0.25, 0.4], tint: 0.55 }, { at: G + 0.05, color: [1, 0.3, 0.08], tint: 0.9 }, { at: 0.95, color: [1, 0.3, 0.08], tint: 0.9 }, { at: 1, color: [1, 0.3, 0.08], tint: 0.4 }] },
        lit('Delta cells', [0.55, 0.8, 1], 0.47, 0.52, 0.58, G, 0.5, 0.3),
      ];
    },
  };
}

export const scene: MicroScene = {
  key: 'islet', title: 'Pancreatic islet', view: [0.3, 0.2, 1], organ: ['Digestive canal'], study: ['endocrine', 'digestive'], build: islet, motion: insulinRelease(),
  names: ["Beta cells", "Alpha cells", "Delta cells", "Capillaries", "Acinar cells", "Pancreatic ducts"],
  of: (o) => /pancreas/i.test(o.name),
  blurb: 'An islet of Langerhans, cut open, among the enzyme-making acini of the pancreas.',
};
