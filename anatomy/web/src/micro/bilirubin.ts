import * as THREE from 'three';
import { blob, box, merge, V, rng, tube, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * Bilirubin and the bile acids: where the pigment comes from, how the liver makes it soluble and sends it out in bile,
 * what the gut does to it, and how the bile acids go round between the liver and the terminal ileum. A diagram of
 * stations: each cell is drawn at about its own size (in micrometres, then enlarged by one factor), but the stations are
 * set side by side, close together, where in the body they are centimetres to metres apart, and the ducts and vessels
 * between them are drawn short. The molecules are beads hundreds of times too large. "measured": checked against the
 * source named.
 */
const B = {
  /** metres of the scene per micrometre: 5000 times life size (the cells; the distances between the stations are not to scale) */
  U: 0.005,
  /** a red cell, across and thick. measured: 7.5 to 8.7 um across, about 2.5 um at the rim (Evans and Fung 1972, as in the blood scene) */
  RBC: [7.8, 2.5] as [number, number],
  /** a macrophage of the spleen, drawn across. A drawing choice (macrophages are commonly 15-25 um, but no source was opened in this pass) */
  MACROPHAGE_DRAWN: 20,
  /** a hepatocyte. measured: hepatocytes 20-30 um (Deng et al. 2019, Micromachines; https://pmc.ncbi.nlm.nih.gov/articles/PMC6843249/), as in the liver lobule scene */
  HEPATOCYTE: 25,
  /** a sinusoid, across. measured: hepatic sinusoids diameter ~5-10 um (Usta et al. 2015, Technology; https://pmc.ncbi.nlm.nih.gov/articles/PMC4494128/), as in the liver lobule scene */
  SINUSOID: 10,
  /** a bile canaliculus, across. measured: about 1 um (Godoy et al. 2013, Arch Toxicol; https://pmc.ncbi.nlm.nih.gov/articles/PMC3753504/), as in the liver lobule scene; drawn at 2 um so that it can be seen */
  CANALICULUS_DRAWN: 2,
  /** the ducts and vessels between the stations, drawn across. A drawing: the common bile duct and the portal vein are millimetres across and centimetres long */
  DUCT_DRAWN: 5,
  /** a bacterium of the colon, long. A drawing choice: rods of 1-3 um are typical; drawn 3 um */
  BACTERIUM_DRAWN: 3,
  /** a molecule (haem, bilirubin, albumin, a bile acid) drawn across. A drawing: they are about a nanometre to a few nanometres, so these beads are hundreds of times too large */
  BEAD_DRAWN: 1.2,
  /** a carrier in a membrane, drawn across. A drawing: about 150 times too large */
  PATCH_DRAWN: 1.5,
};

/** Numbers said in the text and the readout */
const F = {
  /** red cell lifespan, days. measured: "Erythrocytes live up to 120 days in the circulation" (OpenStax A&P 2e 18.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-3-erythrocytes) */
  RBC_DAYS: 120,
  /** bilirubin made a day, mg per kg of body weight; share from the haem of red cells, per cent. measured: "The human body produces about 4 mg per kg of bilirubin per day from the metabolism of heme"; "Approximately 80 percent of the heme moiety comes from catabolism of red blood cells" (Roche and Kobos 2004, Am Fam Physician 69:299; https://www.aafp.org/afp/2004/0115/p299.html); 80 % also in Sticova and Jirsa 2013 (World J Gastroenterol 19:6398; https://pmc.ncbi.nlm.nih.gov/articles/PMC3801310/) */
  MG_PER_KG_DAY: 4, FROM_RBC_PCT: 80,
  /** a body weight to turn the figure above into milligrams a day. A drawing choice */
  BODY_KG_DRAWN: 70,
  /** serum bilirubin at which jaundice is seen, mg/dL. measured: "The classic definition of jaundice is a serum bilirubin level greater than 2.5 to 3 mg per dL" (Roche and Kobos 2004); "Jaundice becomes visible when the bilirubin level is approximately 2 to 3 mg/dL (34 to 51 micromol/L)" (Merck Manual Professional, Jaundice; https://www.merckmanuals.com/professional/hepatic-and-biliary-disorders/approach-to-the-patient-with-liver-disease/jaundice) */
  JAUNDICE_MG_DL: [2.5, 3] as [number, number],
  /** median serum bilirubin of the general population, umol/L, and about the same in mg/dL (17.1 umol/L to 1 mg/dL). measured: "around 10 umol/l" (Vitek et al. 2023, Trends Mol Med 29:315; https://pmc.ncbi.nlm.nih.gov/articles/PMC10023336/) */
  MEDIAN_UMOL: 10, UMOL_PER_MG_DL: 17.1,
  /** Gilbert syndrome among Caucasians, per cent. measured: "approximately 9% in Caucasians" (Vitek et al. 2023) */
  GILBERT_PCT: 9,
  /** bile made a day, litres. measured: "Hepatocytes secrete about one liter of bile each day" (OpenStax A&P 2e 23.6; https://openstax.org/books/anatomy-and-physiology-2e/pages/23-6-accessory-organs-in-digestion-the-liver-pancreas-and-gallbladder) */
  BILE_L_DAY: 1,
  /** the bile-acid pool, g; how many times a day it goes round; share reabsorbed in the terminal ileum, per cent; lost in faeces and made anew from cholesterol, g a day. measured: "A bile acid pool of ~3 g", "recycled 4 to 12 times a day", "Most bile acids (95%) are reabsorbed in the brush border membrane of the terminal ileum", "Bile acids lost in the feces (~0.5 g/day) are replenished by de novo synthesis in the liver" (Chiang 2013, Compr Physiol 3:1191; https://pmc.ncbi.nlm.nih.gov/articles/PMC4422175/); "only about 5% of intestinal bile acids escaping reabsorption" (Dawson and Karpen 2015, J Lipid Res 56:1085; https://pmc.ncbi.nlm.nih.gov/articles/PMC4442867/) */
  POOL_G: 3, CYCLES_DAY: [4, 12] as [number, number], REABSORBED_PCT: 95, LOST_G_DAY: 0.5,
  /** jaundice of the newborn: share of term and preterm babies, per cent; red cell life in the newborn, days; peak day; gone by, days; phototherapy light, nm. measured: "approximately 60% of term and 80% preterm newborns within the first week of life"; red cell lifespan "~80 days vs. ~120 days in adults"; "peaks between days 3 and 5"; resolves within two weeks in term infants; "The gut is essentially sterile in neonates at birth", so beta-glucuronidase deconjugates bilirubin, which is reabsorbed; phototherapy uses "blue-green light (wavelength 460–490 nm)", turning bilirubin into isomers excreted in bile and urine without conjugation (Wikipedia, Neonatal jaundice, opened, CC BY-SA; https://en.wikipedia.org/wiki/Neonatal_jaundice). "Lumirubin is a structural isomer of bilirubin, which is formed during phototherapy" (Wikipedia, Lumirubin, opened) */
  NEWBORN_PCT: [60, 80] as [number, number], NEWBORN_RBC_DAYS: 80, PEAK_DAY: [3, 5] as [number, number], GONE_DAYS: 14, LIGHT_NM: [460, 490] as [number, number],
  /** UGT1A1 in the newborn. measured: "newborn UGT1A1 enzyme activity remains less than 1% of adult activity" and "does not reach adult activity until 3 months of age" (Memon, Weinberger, Hegyi and Aleksunes 2016, Pediatr Res 79:378, "Inherited disorders of bilirubin clearance", full text opened; https://pmc.ncbi.nlm.nih.gov/articles/PMC4821713/) */
  NEWBORN_UGT_PCT: 1, UGT_ADULT_MONTHS: 3,
  /** jaundice and feeding. measured: breastfeeding jaundice "is caused by insufficient breast milk intake", "Usually occurring in the first week of life", with "increased reabsorption of bilirubin from the intestines"; management: "increasing feeding frequency (at least 8–10 feeds per day)"; breast milk jaundice: jaundice "to appear after the first 5–7 days and possibly persist for several weeks to months", "in up to one third of healthy breastfed infants"; "The etiology of breast milk jaundice remains unclear"; "Breastfeeding should generally be continued" (Wikipedia, Neonatal jaundice, opened, as above) */
  FEEDS_DAY: [8, 10] as [number, number], MILK_ONSET_DAY: [5, 7] as [number, number], MILK_SHARE: 'up to a third',
  /** biliary atresia: "infants with biliary atresia develop progressive conjugated jaundice, pale white stools, dark urine"; incidence "one in 10,000–15,000 live births in the United States", "one in 5,000" in East Asia (Wikipedia, Biliary atresia, opened, CC BY-SA; https://en.wikipedia.org/wiki/Biliary_atresia); "presents several weeks to months after birth", "dark urine (containing conjugated bilirubin), acholic stools, and hepatosplenomegaly", "an elevation in both total and direct bilirubin"; the Kasai portojejunostomy "performed as early as possible, ideally before the age of 30 days", "if done ≥ 60 days after birth, the prognosis significantly worsens"; "After portojejunostomy, 30% of patients require a liver transplantation at a median age of 6 years" (Merck Manual Professional, Biliary Atresia, opened; https://www.merckmanuals.com/professional/pediatrics/congenital-gastrointestinal-anomalies/biliary-atresia) */
  ATRESIA_BIRTHS: [10000, 15000] as [number, number], KASAI_BEST_DAYS: 30, KASAI_WORSE_DAYS: 60, KASAI_TRANSPLANT_PCT: 30,
};

/** the stations, x and y in micrometres (z is depth) */
const S = {
  mac: V(-62, 18, 0), hep: V(0, 18, 0), gut: -26, ileum: 22, colon: 52, kidney: V(-50, -24, 0),
};

function bilirubin() {
  const { U } = B, rand = rng(29), HC = B.HEPATOCYTE / 2;
  const beads = (n: number, c: THREE.Vector3, spread: THREE.Vector3, r = B.BEAD_DRAWN / 2) => { const out: THREE.BufferGeometry[] = []; for (let k = 0; k < n; k++) out.push(blob(r, r, r, c.x + (rand() - 0.5) * spread.x, c.y + (rand() - 0.5) * spread.y, c.z + (rand() - 0.5) * spread.z, 7)); return merge(out); };
  const patches = (pts: THREE.Vector3[]) => merge(pts.map((p) => blob(B.PATCH_DRAWN / 2, B.PATCH_DRAWN / 2, B.PATCH_DRAWN / 2 * 0.7, p.x, p.y, p.z, 9)));
  // the spleen's macrophage, with an old red cell half taken in
  const mac = blob(B.MACROPHAGE_DRAWN / 2, B.MACROPHAGE_DRAWN / 2 * 0.8, B.MACROPHAGE_DRAWN / 2 * 0.7, S.mac.x, S.mac.y, S.mac.z, 20);
  const rbc = new THREE.CylinderGeometry(B.RBC[0] / 2, B.RBC[0] / 2, B.RBC[1], 20, 1).rotateX(Math.PI / 2).rotateY(0.5).translate(S.mac.x - 3, S.mac.y + 3, 6);
  const haem = beads(6, V(S.mac.x + 3, S.mac.y - 3, 6.5), V(6, 4, 1));
  // the blood from the spleen to the liver (the splenic and portal veins, then a sinusoid), drawn short
  const sinPts = [V(S.mac.x + 10, S.mac.y - 2, 0), V(-35, S.mac.y - 6, 0), V(-20, S.mac.y - 4, 0), V(S.hep.x - HC - B.SINUSOID / 2, S.hep.y, 0)];
  const sinus = tube(sinPts, B.SINUSOID / 2, 12, 5);
  const albumin = beads(8, V(-30, S.mac.y - 5, B.SINUSOID / 2 + 0.6), V(18, 2, 1));
  // the hepatocyte, opened at the front
  const h0 = S.hep.clone().sub(V(HC, HC, HC)), h1 = S.hep.clone().add(V(HC, HC, HC)), t = 0.4;
  const hep = merge([box(h0.x, h0.y, h0.z, h1.x, h1.y, h0.z + t), box(h0.x, h0.y, h0.z, h0.x + t, h1.y, h1.z), box(h1.x - t, h0.y, h0.z, h1.x, h1.y, h1.z), box(h0.x, h1.y - t, h0.z, h1.x, h1.y, h1.z), box(h0.x, h0.y, h0.z, h1.x, h0.y + t, h1.z)]);
  const oatp = patches([V(h0.x, S.hep.y + 5, 6), V(h0.x, S.hep.y - 2, 6)]);
  const ntcp = patches([V(h0.x, S.hep.y - 8, 7.5)]);
  const ser: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) { const y = S.hep.y - 6 + k * 3.6; ser.push(tube([V(-7, y, 2), V(-2, y + 1.2, 4), V(3, y - 0.8, 2.6), V(7, y + 0.6, 4)], 0.45, 6, 4)); }
  const canal = tube([V(h1.x + 0.4, S.hep.y + 6, 4), V(h1.x + 1.2, S.hep.y, 4), V(h1.x + 0.4, S.hep.y - 6, 4)], B.CANALICULUS_DRAWN / 2, 8, 4);
  const mrp2 = patches([V(h1.x, S.hep.y + 3, 5.5)]), bsep = patches([V(h1.x, S.hep.y - 3, 5.5)]);
  // the bile duct down to the gut, the gut (small intestine and colon), and the portal vein back
  const duct = tube([V(h1.x + 1.2, S.hep.y - 6, 4), V(20, 0, 3), V(14, S.gut + 6, 2), V(6, S.gut + B.DUCT_DRAWN * 0.9, 0)], B.DUCT_DRAWN / 2 * 0.6, 10, 5);
  const gut = new THREE.CylinderGeometry(B.DUCT_DRAWN * 0.9, B.DUCT_DRAWN * 0.9, S.colon + 22 - (-6), 18, 1, true).rotateZ(Math.PI / 2).translate((S.colon + 22 - 6) / 2, S.gut, 0);
  const asbt = patches([V(S.ileum - 2, S.gut + B.DUCT_DRAWN * 0.9, 1.5), V(S.ileum + 2.5, S.gut + B.DUCT_DRAWN * 0.9, 2.5)]);
  const bact: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) { const x = S.colon - 6 + rand() * 18, y = S.gut + (rand() - 0.5) * 4, z = B.DUCT_DRAWN * 0.95 + rand() * 1.2; bact.push(new THREE.CapsuleGeometry(0.45, B.BACTERIUM_DRAWN - 0.9, 4, 8).rotateZ(rand() * Math.PI).translate(x, y, z)); }
  const stool = beads(10, V(S.colon + 20, S.gut, B.DUCT_DRAWN + 0.5), V(6, 4, 1), 0.8);
  const portal = tube([V(S.ileum, S.gut + B.DUCT_DRAWN, -4), V(S.ileum - 6, -6, -6), V(-14, 0, -6), V(-20, S.mac.y - 4, -3)], B.DUCT_DRAWN / 2 * 0.7, 10, 5);
  const renal = tube([V(-14, 0, -6), V(-30, -10, -6), V(S.kidney.x + 6, S.kidney.y + 4, -3)], B.DUCT_DRAWN / 2 * 0.5, 8, 4);
  const kidney = blob(9, 12, 5, S.kidney.x, S.kidney.y, S.kidney.z, 18);
  const urine = beads(6, V(S.kidney.x, S.kidney.y - 15, 1), V(5, 3, 1), 0.7);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const dr = 'drawn far larger than life';
  const day = Math.round((F.MG_PER_KG_DAY * F.BODY_KG_DRAWN) / 10) * 10;
  const parts: MicroPart[] = [
    { id: 'micro-bil-mac', name: 'Macrophage (spleen)', kind: `drawn ${B.MACROPHAGE_DRAWN} µm · eats old red cells`, cls: 'organ', color: [0.55, 0.45, 0.5], geometry: fin(mac), label: at(V(S.mac.x - 6, S.mac.y + 8, 5)),
      clue: 'A large phagocyte of the red pulp that swallows worn-out red cells and opens their haem ring.',
      description: `A macrophage of the red pulp of the spleen (the liver's Kupffer cells and the marrow's macrophages do the same). It takes in red cells at the end of their life of about ${F.RBC_DAYS} days. Globin goes to amino acids; iron is kept and sent back to the marrow on transferrin (in the enterocyte scene, the same ferroportin lets it out); the haem ring is opened by haem oxygenase to green biliverdin, carbon monoxide and iron, and biliverdin reductase turns biliverdin into yellow bilirubin. About ${F.FROM_RBC_PCT} per cent of bilirubin comes from red-cell haem; the rest from other haem proteins and red cells that die in the marrow.` },
    { id: 'micro-bil-rbc', name: 'Old red cell', kind: `${B.RBC[0]} µm · about ${F.RBC_DAYS} days old`, cls: 'artery', color: [0.7, 0.15, 0.12], geometry: fin(rbc), label: at(V(S.mac.x - 3 - B.RBC[0] / 2, S.mac.y + 5, 7)),
      clue: 'A worn-out disc without a nucleus, being swallowed at the end of its four months in the blood.',
      description: `A red cell at the end of its life (up to ${F.RBC_DAYS} days; OpenStax). Stiffer and older, it is caught in the narrow passages of the splenic red pulp and eaten. When red cells are destroyed faster than normal (haemolysis: sickle cell disease, spherocytosis, G6PD deficiency, a mismatched transfusion, haemolytic disease of the newborn), more bilirubin is made than the liver can take up, and unconjugated bilirubin rises: pre-hepatic jaundice.` },
    { id: 'micro-bil-haem', name: 'Haem to biliverdin to bilirubin', kind: `haem oxygenase, biliverdin reductase · ${dr}`, cls: 'organ', color: [0.4, 0.7, 0.35], geometry: fin(haem), label: at(V(S.mac.x + 6, S.mac.y - 5, 7)),
      clue: 'The ring from the oxygen carrier is opened to a green pigment, then reduced to a yellow one: the first steps of the waste pathway.',
      description: 'Haem oxygenase, the rate-limiting enzyme, opens the haem ring, giving biliverdin (green), carbon monoxide and Fe\u00b2\u207A; biliverdin reductase then reduces biliverdin to bilirubin (yellow) (Vitek et al. 2023). The colours of a bruise follow the same steps: purple-red haem, then green, then yellow. Bilirubin made this way is "unconjugated": it does not dissolve in water.' },
    { id: 'micro-bil-albumin', name: 'Albumin carrying bilirubin', kind: `unconjugated ("indirect") · ${dr}`, cls: 'organ', color: [0.95, 0.8, 0.25], geometry: fin(albumin), label: at(V(-28, S.mac.y - 1, B.SINUSOID / 2 + 1.5)),
      clue: 'The commonest plasma protein, bearing the water-insoluble yellow pigment through the plasma to the liver.',
      description: `Unconjugated bilirubin is lipid-soluble and travels in the plasma bound to albumin (OpenStax; Sticova and Jirsa 2013). Bound to protein, it is not filtered by the glomerulus, so it never appears in the urine: a jaundice with dark urine is a conjugated one. The lab calls it "indirect" bilirubin. Free of albumin it can cross the blood-brain barrier, which is why very high levels in newborns (whose liver has little UGT1A1 yet) can cause kernicterus, and why drugs that push it off albumin are avoided in them. The median serum bilirubin is about ${F.MEDIAN_UMOL} µmol/L (about ${(F.MEDIAN_UMOL / F.UMOL_PER_MG_DL).toFixed(1)} mg/dL).` },
    { id: 'micro-bil-sinusoid', name: 'Sinusoid (blood to the liver)', kind: `${B.SINUSOID} µm across · drawn short`, cls: 'vein', color: [0.45, 0.2, 0.35], geometry: fin(sinus), open: true, label: at(V(-14, S.mac.y - 3, -B.SINUSOID / 2)),
      clue: 'The leaky capillary of the liver, where blood from the gut and spleen runs past the hepatocytes.',
      description: 'The blood from the spleen reaches the liver by the splenic and portal veins and runs through the sinusoids between plates of hepatocytes (see the liver lobule scene). Here the stretch from the spleen is drawn as one short tube.' },
    { id: 'micro-bil-hep', name: 'Hepatocyte', kind: `${B.HEPATOCYTE} µm · opened at the front`, cls: 'organ', color: [0.55, 0.38, 0.3], geometry: fin(hep), label: at(V(S.hep.x, h1.y - 1, -HC * 0.5)),
      clue: 'The main cell of the liver, which takes the yellow pigment up from the blood, makes it water-soluble and sends it out into bile.',
      description: `The liver cell, about ${B.HEPATOCYTE} µm across. It has two kinds of face: the sinusoidal (basolateral) face takes bilirubin and bile acids up from the blood, and the canalicular (apical) face secretes them into the bile canaliculus between neighbouring cells. Hepatocytes secrete about ${F.BILE_L_DAY} L of bile a day (OpenStax). When they are damaged (hepatitis, cirrhosis, paracetamol poisoning) both uptake and secretion fail, and both kinds of bilirubin rise: hepatic jaundice.` },
    { id: 'micro-bil-oatp', name: 'OATP uptake carriers', kind: `bilirubin in from the blood · ${dr}`, cls: 'organ', color: [0.95, 0.65, 0.25], geometry: fin(oatp), label: at(V(h0.x - 1.5, S.hep.y + 5, 7)),
      clue: 'Transport proteins in the blood-facing membrane of the liver cell that take the yellow pigment in once it is let go by its plasma protein.',
      description: 'Bilirubin leaves albumin at the sinusoidal membrane and enters the hepatocyte, helped by the organic anion transporting polypeptides OATP1B1 and OATP1B3, the same carriers that take up statins. Inside, it is held by binding proteins (ligandin) until it is conjugated. A failure of both OATPs (Rotor syndrome) gives a mild, harmless conjugated jaundice, because conjugated bilirubin that leaks back cannot be taken up again.' },
    { id: 'micro-bil-ugt', name: 'UGT1A1 (in the smooth ER)', kind: 'adds glucuronic acid: conjugation', cls: 'organ', color: [0.85, 0.75, 0.35], geometry: fin(merge(ser)), label: at(V(7, S.hep.y + 3, 4.5)),
      clue: 'An enzyme of the smooth endoplasmic reticulum that attaches two sugar acids to the pigment, so that it dissolves in water and can be excreted.',
      description: `UDP-glucuronosyltransferase 1A1, in the endoplasmic reticulum, joins glucuronic acid to bilirubin (to a mono- and then a diglucuronide). "Conjugated" ("direct") bilirubin dissolves in water, so it can go into bile and, if it backs up into the blood, through the glomerulus into the urine (Vitek et al. 2023; Sticova and Jirsa 2013). In the newborn its activity is under ${F.NEWBORN_UGT_PCT} per cent of the adult\u2019s, reaching adult levels only at about ${F.UGT_ADULT_MONTHS} months (Memon et al. 2016): one cause of the jaundice of the newborn. Too little of it: Gilbert syndrome (a promoter variant, about ${F.GILBERT_PCT} per cent of Caucasians; mild unconjugated jaundice with fasting or illness, harmless); Crigler-Najjar syndrome (type I, no activity: severe, kernicterus; type II, low activity, helped by phenobarbital).` },
    { id: 'micro-bil-mrp2', name: 'MRP2 (into bile)', kind: `conjugated bilirubin out · ${dr}`, cls: 'organ', color: [0.8, 0.85, 0.3], geometry: fin(mrp2), label: at(V(h1.x + 2, S.hep.y + 4, 6.5)),
      clue: 'An ATP-driven pump in the bile-facing membrane of the liver cell that sends the water-soluble pigment out into the smallest bile channel.',
      description: 'MRP2 (ABCC2), an ATP-binding cassette pump of the canalicular membrane, secretes conjugated bilirubin into bile, against a gradient; this is the slowest step of bilirubin\u2019s passage through the liver. When it is faulty (Dubin-Johnson syndrome) conjugated bilirubin backs up into the blood: a mild conjugated jaundice, with a characteristically black liver.' },
    { id: 'micro-bil-carriers', name: 'NTCP and BSEP (bile acid carriers)', kind: `bile acids in, and out to bile · ${dr}`, cls: 'organ', color: [0.4, 0.85, 0.45], geometry: fin(merge([ntcp, bsep])), label: at(V(h1.x + 2, S.hep.y - 4, 6.5)),
      clue: 'A sodium-driven carrier on the blood face and a pump on the bile face of the liver cell: the two doors the recycled detergents pass through.',
      description: 'NTCP (the Na\u207A-taurocholate cotransporting polypeptide) takes conjugated bile acids from the sinusoid into the hepatocyte with sodium, and BSEP (the bile salt export pump, ABCB11) pumps them into the canaliculus (Dawson and Karpen 2015). Bile acids are the main force that drives bile flow. Faults in BSEP cause a progressive cholestasis of childhood; some drugs that block it cause cholestatic liver injury.' },
    { id: 'micro-bil-canaliculus', name: 'Bile canaliculus', kind: `about 1 µm · drawn ${B.CANALICULUS_DRAWN} µm`, cls: 'organ', color: [0.55, 0.75, 0.3], geometry: fin(canal), label: at(V(h1.x + 2, S.hep.y + 7, 4)),
      clue: 'The finest channel of bile, a groove between two neighbouring liver cells sealed by their junctions.',
      description: 'The canaliculus: a channel about a micrometre wide between the apical faces of neighbouring hepatocytes, sealed by tight junctions. Bile flows in it away from the central vein, towards the portal tract, the opposite way to the blood, and on into the ducts (see the liver lobule scene).' },
    { id: 'micro-bil-duct', name: 'Bile ducts (drawn short)', kind: 'to the duodenum by the ampulla', cls: 'organ', color: [0.4, 0.65, 0.3], geometry: fin(duct), label: at(V(20, 2, 5)),
      clue: 'The tubes that carry bile from the liver, by way of the gallbladder, to the first part of the small intestine; a stone or a tumour can block them.',
      description: 'The intrahepatic ducts, the hepatic ducts and the common bile duct, with the gallbladder storing and concentrating bile between meals, empty into the duodenum at the ampulla. A block anywhere here (a gallstone in the common bile duct, a cancer of the head of the pancreas, a stricture) stops conjugated bilirubin from reaching the gut: post-hepatic (obstructive) jaundice, with dark urine, pale stools and itching. Drawn as one short tube.' },
    { id: 'micro-bil-gut', name: 'Gut lumen', kind: 'small intestine to colon · drawn short', cls: 'organ', color: [0.6, 0.45, 0.4], geometry: fin(gut), open: true, label: at(V(0, S.gut - B.DUCT_DRAWN, B.DUCT_DRAWN)),
      clue: 'The tube that bile pours into: the fat-digesting detergents work in its first part and are reclaimed in its last, and the pigment goes on to the large bowel.',
      description: 'The small intestine and the colon, drawn as one short tube. Conjugated bilirubin is not absorbed by the small intestine; it passes on to the colon. The bile acids work in the duodenum and jejunum, making micelles of fat (see the enterocyte scene), and are reclaimed in the terminal ileum.' },
    { id: 'micro-bil-asbt', name: 'Terminal ileum: ASBT', kind: `about ${F.REABSORBED_PCT}% of bile acids back · ${dr}`, cls: 'organ', color: [0.35, 0.8, 0.4], geometry: fin(asbt), label: at(V(S.ileum + 3, S.gut + B.DUCT_DRAWN + 2, 3)),
      clue: 'The sodium-driven carrier of the last stretch of the small intestine that reclaims nearly all the bile detergents for another round.',
      description: `The apical sodium-dependent bile acid transporter of the terminal ileum (see the enterocyte scene). About ${F.REABSORBED_PCT} per cent of the bile acids are reclaimed here each pass and return to the liver in the portal vein: the enterohepatic circulation. A pool of about ${F.POOL_G} g goes round ${F.CYCLES_DAY[0]} to ${F.CYCLES_DAY[1]} times a day, and the ~${F.LOST_G_DAY} g lost each day in the faeces is made anew from cholesterol by the liver (Chiang 2013).` },
    { id: 'micro-bil-bacteria', name: 'Colonic bacteria', kind: `make urobilinogen · ${dr}`, cls: 'organ', color: [0.55, 0.6, 0.4], geometry: fin(merge(bact)), label: at(V(S.colon + 6, S.gut + 4, B.DUCT_DRAWN + 2)),
      clue: 'Microbes of the large bowel that strip the sugar acids off the pigment and reduce it to a colourless product.',
      description: 'Bacteria of the colon remove the glucuronic acid and reduce bilirubin to urobilinogen (colourless), which is oxidised to stercobilin (brown, in the faeces) or, the part that is reabsorbed and reaches the kidney, to urobilin (yellow, in the urine) (OpenStax; Vitek et al. 2023). Newborns, who have few gut bacteria yet, and people on broad-spectrum antibiotics make less urobilinogen. Bacteria also turn primary bile acids into secondary ones (deoxycholic and lithocholic acid).' },
    { id: 'micro-bil-stool', name: 'Faeces: stercobilin', kind: 'the brown of stools', cls: 'organ', color: [0.42, 0.28, 0.15], geometry: fin(stool), label: at(V(S.colon + 22, S.gut + 3, B.DUCT_DRAWN + 1.5)),
      clue: 'The brown pigment that leaves the body by the bowel; without bile reaching the gut, it is missing.',
      description: 'Stercobilin gives stools their brown colour (OpenStax). If bile cannot reach the gut (post-hepatic, obstructive jaundice) there is no stercobilin: pale, clay-coloured ("acholic") stools, which are also fatty, because without bile salts fat is poorly absorbed.' },
    { id: 'micro-bil-portal', name: 'Portal vein (the way back)', kind: 'drawn short', cls: 'vein', color: [0.35, 0.25, 0.5], geometry: fin(portal), label: at(V(S.ileum - 8, -8, -3)),
      clue: 'The vein that carries blood from the gut to the liver, and with it the reclaimed detergents and a little of the reduced pigment.',
      description: 'The hepatic portal vein, carrying blood from the gut to the liver. In it go the bile acids reclaimed in the ileum, which the hepatocyte takes up again by NTCP, and the small part of urobilinogen that the gut reabsorbs; most of that is taken up by the liver and returned into bile, and a little passes on in the blood to the kidney.' },
    { id: 'micro-bil-renal', name: 'Blood to the kidney', kind: 'drawn short', cls: 'vein', color: [0.4, 0.28, 0.45], geometry: fin(renal), label: at(V(-30, -10, -4)),
      clue: 'The vessel by which water-soluble pigments that escape the liver reach the filter of the urine.',
      description: 'The small part of the reabsorbed urobilinogen that the liver does not take back, and any conjugated bilirubin that has backed up into the blood, are water-soluble and so are filtered by the glomeruli. Unconjugated bilirubin, held on albumin, is not.' },
    { id: 'micro-bil-kidney', name: 'Kidney: urobilin in urine', kind: 'drawn as a token', cls: 'organ', color: [0.55, 0.3, 0.25], geometry: fin(kidney), label: at(V(S.kidney.x + 7, S.kidney.y + 8, 4)),
      clue: 'The organ that passes a little of the recycled pigment out of the body, giving the fluid it makes its yellow colour.',
      description: 'Urobilinogen filtered here is oxidised to urobilin, the yellow of urine (OpenStax; Roche and Kobos 2004). Urine tests: in haemolysis, urine urobilinogen is high and urine bilirubin absent; in obstruction, urine bilirubin is present (the urine is dark, "like tea") and urobilinogen low or absent, since no bilirubin reaches the gut to be made into it. Drawn as a token, not a kidney.' },
    { id: 'micro-bil-urine', name: 'Urine: urobilin', kind: 'the yellow of urine', cls: 'organ', color: [0.95, 0.85, 0.3], geometry: fin(urine), label: at(V(S.kidney.x + 4, S.kidney.y - 15, 2)),
      clue: 'The yellow pigment in the fluid the kidney makes, formed from a product of bacteria that was absorbed from the gut.',
      description: 'Urobilin, the yellow of urine. Dark urine with jaundice means conjugated bilirubin in the urine, not more urobilin: a hepatic or post-hepatic jaundice.' },
  ];
  const facts = [
    `Scale: the cells are drawn at about their own size, ${Math.round(U * 1e6)} times life size (the red cell ${B.RBC[0]} µm, the hepatocyte ${B.HEPATOCYTE} µm); the spleen, liver, gut and kidney are stations set close together, and the veins and ducts between them are drawn short and far too thin. In the body they are centimetres to a metre apart.`,
    'Off scale: haem, bilirubin, albumin, the bile acids and the carriers are beads and patches hundreds of times too large; the canaliculus is drawn twice as wide as it is; the kidney is a token and the gut a plain tube.',
    'Drawn, not scanned. The hepatocyte is opened at the front so that its inside shows.',
    `The newborn: jaundice in about ${F.NEWBORN_PCT[0]} per cent of term and ${F.NEWBORN_PCT[1]} per cent of preterm babies in the first week, peaking on days ${F.PEAK_DAY[0]} to ${F.PEAK_DAY[1]} (Wikipedia, Neonatal jaundice); see the last step of the motion.`,
    `Bilirubin made a day: about ${F.MG_PER_KG_DAY} mg per kg (Roche and Kobos 2004), so about ${day} mg for a ${F.BODY_KG_DRAWN} kg adult (the weight is a choice); jaundice shows above about ${F.JAUNDICE_MG_DL[0]} to ${F.JAUNDICE_MG_DL[1]} mg/dL.`,
  ];
  return { parts, facts };
}

const SEQ = {
  /** how long the sequence stands for, days: a bilirubin molecule passes from a red cell to the faeces in about a day or two. A drawing choice: no single figure is claimed */
  DAYS_DRAWN: 2,
  /** how long it plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 42,
};
function pigmentRoute(): Motion {
  const { U } = B, HC = B.HEPATOCYTE / 2, hx0 = S.hep.x - HC, hx1 = S.hep.x + HC, y = S.hep.y, g = S.gut;
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.75, glow = 0.55): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const P = [0, 0.13, 0.26, 0.39, 0.53, 0.66, 0.78], NB = 0.85, NC = 0.94;
  // the same part lit a second time, in the newborn's step (more red cells broken, little UGT1A1, bilirubin free in the plasma)
  const again = (t: Track): Track => { if (t.kind === 'keys') { const c = t.keys[1].color!, a = t.keys[1].tint!; t.keys.push({ at: NB, color: c, tint: 0 }, { at: NB + 0.015, color: c, tint: a }, { at: NC - 0.01, color: c, tint: a }, { at: NC, color: c, tint: 0 }); } return t; };
  // and in the last step (a newborn's conjugated jaundice: the ducts blocked, pale stools, dark urine), lit once more in a colour of its own
  const late = (t: Track, c: Vec3, a = 0.8): Track => { if (t.kind === 'keys') t.keys.push({ at: NC, color: c, tint: 0 }, { at: NC + 0.015, color: c, tint: a }, { at: 0.99, color: c, tint: a }, { at: 1, color: c, tint: 0 }); return t; };
  // the route of the pigment: macrophage, blood, hepatocyte, canaliculus, duct, gut, colon, out
  const blood: Vec3[] = [[S.mac.x + 3, S.mac.y - 3, 6], [S.mac.x + 10, S.mac.y - 2, 2], [-35, S.mac.y - 6, 1.5], [-20, S.mac.y - 4, 1.5], [hx0 - 2, y + 2, 4]];
  const liverPath: Vec3[] = [[hx0 - 2, y + 2, 4], [hx0 + 1, y + 4, 6], [-2, y + 2, 5], [3, y, 4.5], [hx1 - 1, y + 2, 5.5], [hx1 + 1.2, y, 4]];
  const toGut: Vec3[] = [[hx1 + 1.2, y - 2, 4], [20, 0, 3], [14, g + 6, 2], [6, g + 2, 1], [S.colon, g, 2], [S.colon + 22, g, B.DUCT_DRAWN + 0.5]];
  const back: Vec3[] = [[S.colon - 2, g + 2, 0], [S.ileum, g + B.DUCT_DRAWN, -4], [S.ileum - 6, -6, -6], [-14, 0, -6], [-30, -10, -6], [S.kidney.x + 6, S.kidney.y + 4, -3], [S.kidney.x, S.kidney.y - 15, 1]];
  const bileAcids: Vec3[] = [[hx1 + 1.2, y - 4, 4], [20, 0, 3], [14, g + 6, 2], [6, g + 1, 1], [S.ileum, g + B.DUCT_DRAWN * 0.9, 1.5], [S.ileum - 6, -6, -6], [-14, 0, -6], [-20, S.mac.y - 4, -3], [hx0 - 1, y - 8, 7.5], [0, y - 7, 5], [hx1 - 1, y - 3, 5.5], [hx1 + 1.2, y - 4, 4]];
  const bead = 1.1 * U;
  const tracks: Track[] = [
    again(lit('Old red cell', [1, 0.3, 0.2], 0, 0.02, P[1] - 0.02, P[1] + 0.02)),
    lit('Haem to biliverdin to bilirubin', [0.5, 1, 0.4], 0.04, 0.07, P[1] - 0.01, P[1] + 0.02),
    again(lit('Albumin carrying bilirubin', [1, 0.85, 0.2], P[1] - 0.04, P[1], P[2] - 0.01, P[2] + 0.02)),
    lit('OATP uptake carriers', [1, 0.7, 0.3], P[2], P[2] + 0.02, P[2] + 0.07, P[2] + 0.1),
    again(lit('UGT1A1 (in the smooth ER)', [1, 0.95, 0.4], P[2] + 0.03, P[2] + 0.06, P[3] - 0.01, P[3] + 0.02)),
    lit('MRP2 (into bile)', [0.9, 1, 0.35], P[3], P[3] + 0.02, P[3] + 0.07, P[3] + 0.1),
    lit('Colonic bacteria', [0.75, 1, 0.5], P[3] + 0.07, P[3] + 0.1, P[4] - 0.01, P[4] + 0.02),
    late(lit('Faeces: stercobilin', [0.6, 0.38, 0.18], P[3] + 0.1, P[3] + 0.12, P[4] - 0.01, P[4] + 0.02, 0.6), [0.92, 0.9, 0.82], 0.85),
    lit('Kidney: urobilin in urine', [1, 0.85, 0.3], P[3] + 0.11, P[3] + 0.13, P[4] - 0.01, P[4] + 0.02, 0.5),
    late(lit('Urine: urobilin', [0.55, 0.3, 0.08], NC - 0.03, NC - 0.025, NC - 0.02, NC - 0.015, 0), [0.55, 0.3, 0.08], 0.75),
    lit('Terminal ileum: ASBT', [0.45, 1, 0.5], P[4], P[4] + 0.02, P[5] - 0.01, P[5] + 0.02),
    lit('NTCP and BSEP (bile acid carriers)', [0.45, 1, 0.5], P[4] + 0.03, P[4] + 0.05, P[5] - 0.01, P[5] + 0.02),
    // the three jaundices: the station at fault glows red
    lit('Macrophage (spleen)', [1, 0.35, 0.3], P[5], P[5] + 0.02, P[6] - 0.02, P[6]),
    lit('Hepatocyte', [1, 0.35, 0.3], P[6], P[6] + 0.015, P[6] + 0.06, P[6] + 0.07),
    late(lit('Bile ducts (drawn short)', [1, 0.25, 0.2], P[6] + 0.03, P[6] + 0.045, NB - 0.01, NB, 0.85), [1, 0.25, 0.2], 0.85),
    { kind: 'flow', name: 'Haem to bilirubin, on albumin (a marker)', paths: [blood], count: 10, radius: bead, colors: [[1, 0.2, 0.15], [0.45, 0.95, 0.35], [1, 0.8, 0.2], [1, 0.8, 0.2]], emit: [0.01, P[2] - 0.04], life: 0.1, brightness: 1.3 },
    { kind: 'flow', name: 'Bilirubin through the hepatocyte, conjugated (a marker)', paths: [liverPath], count: 8, radius: bead, colors: [[1, 0.8, 0.2], [1, 0.8, 0.2], [0.85, 1, 0.3]], emit: [P[2] + 0.01, P[3] - 0.02], life: 0.08, brightness: 1.3 },
    { kind: 'flow', name: 'Bilirubin to the gut, then stercobilin (a marker)', paths: [toGut], count: 10, radius: bead, colors: [[0.85, 1, 0.3], [0.85, 1, 0.3], [0.85, 0.85, 0.85], [0.55, 0.35, 0.15]], emit: [P[3] + 0.01, P[4] - 0.04], life: 0.08, brightness: 1.3 },
    { kind: 'flow', name: 'Urobilinogen reabsorbed, to urine as urobilin (a marker)', paths: [back], count: 5, radius: bead, colors: [[0.85, 0.85, 0.85], [0.85, 0.85, 0.85], [1, 0.9, 0.3]], emit: [P[3] + 0.06, P[4] - 0.02], life: 0.07, brightness: 1.3 },
    { kind: 'flow', name: 'Bile acids, round and round (a marker)', paths: [bileAcids], count: 24, radius: bead, colors: [[0.45, 1, 0.5]], emit: [P[4] + 0.005, P[5] - 0.01], life: 0.08, brightness: 1.3 },
    {
      kind: 'readout', note: `Steady values from the sources named in this scene; the milligrams a day are worked out from ${F.MG_PER_KG_DAY} mg/kg for a ${F.BODY_KG_DRAWN} kg adult (the weight is a choice).`,
      items: [
        { label: 'Bilirubin made', unit: 'mg/day', text: `about ${Math.round((F.MG_PER_KG_DAY * F.BODY_KG_DRAWN) / 10) * 10}` },
        { label: 'From red-cell haem', unit: '%', text: `about ${F.FROM_RBC_PCT}` },
        { label: 'Jaundice visible above', unit: 'mg/dL', text: `${F.JAUNDICE_MG_DL[0]}–${F.JAUNDICE_MG_DL[1]}` },
        { label: 'Bile-acid pool', unit: 'g', text: `about ${F.POOL_G}` },
        { label: 'Pool goes round', unit: 'times a day', text: `${F.CYCLES_DAY[0]}–${F.CYCLES_DAY[1]}` },
        { label: 'Bile acids reclaimed', unit: '%', text: `about ${F.REABSORBED_PCT}` },
      ],
    },
  ];
  return {
    kind: 'schematic', seconds: SEQ.DAYS_DRAWN * 86400, shown: SEQ.SHOWN_DRAWN, loop: false, span: 'From an old red cell to the faeces, and the bile acids going round', uneven: true,
    units: { per: U, origin: [0, 1.2, 0] },
    note: 'A diagram of the route of bilirubin and of the bile acids, drawn on the stations of this scene (OpenStax A&P 18.3 and 23.6; Vitek et al. 2023; Chiang 2013; Roche and Kobos 2004). The beads are markers, drawn, not counted, and far larger than molecules; the stations are not in their places. Nothing here is computed.',
    scale: `The pigment of one red cell takes a day or more to pass from the spleen to the faeces (about ${SEQ.DAYS_DRAWN} days are taken here: a drawing choice), while the bile-acid pool goes round ${F.CYCLES_DAY[0]} to ${F.CYCLES_DAY[1]} times a day. The captions take the steps one after another, each for the same time; no step is shown at its true speed.`,
    phases: [
      { at: P[0], name: 'Old red cells: haem to bilirubin', look: ['Macrophage (spleen)', 'Old red cell', 'Haem to biliverdin to bilirubin'], deeper: 'µ:spleen',
        text: `After about ${F.RBC_DAYS} days a red cell is eaten by a macrophage, in the spleen, liver or marrow (drawn here in the spleen). Iron and globin are recycled; haem oxygenase opens the haem ring to green biliverdin (and carbon monoxide), and biliverdin reductase turns it into yellow, unconjugated bilirubin. About ${F.FROM_RBC_PCT} per cent of bilirubin comes from red cells; an adult makes about ${F.MG_PER_KG_DAY} mg per kg a day.` },
      { at: P[1], name: 'Unconjugated bilirubin rides on albumin', look: ['Albumin carrying bilirubin', 'Sinusoid (blood to the liver)'],
        text: 'Unconjugated ("indirect") bilirubin does not dissolve in water, so it travels in the plasma bound to albumin, to the liver. Bound to protein it is not filtered by the kidney: it never appears in the urine. Free of albumin it can enter the brain, the danger in newborns (kernicterus).' },
      { at: P[2], name: 'The hepatocyte conjugates it', look: ['OATP uptake carriers', 'UGT1A1 (in the smooth ER)', 'Hepatocyte'], deeper: 'µ:liver',
        text: 'At the sinusoid, bilirubin leaves albumin and enters the hepatocyte by OATP carriers. In the smooth ER, UGT1A1 joins glucuronic acid to it: conjugated ("direct") bilirubin, which is water-soluble. Low UGT1A1 is Gilbert syndrome (mild, harmless), Crigler-Najjar syndrome (severe) and the jaundice of the newborn.' },
      { at: P[3], name: 'Into bile, then bacteria make urobilinogen', look: ['MRP2 (into bile)', 'Bile ducts (drawn short)', 'Colonic bacteria', 'Faeces: stercobilin'],
        text: 'MRP2 pumps conjugated bilirubin into the canaliculus, and the bile carries it to the duodenum. The small intestine does not absorb it. In the colon, bacteria reduce it to urobilinogen, most of which becomes stercobilin, the brown of faeces. A little urobilinogen is reabsorbed into the portal blood: most returns to bile, and some reaches the kidney and leaves as urobilin, the yellow of urine.' },
      { at: P[4], name: 'Bile acids go round: the enterohepatic circulation', look: ['Terminal ileum: ASBT', 'Portal vein (the way back)', 'NTCP and BSEP (bile acid carriers)'],
        text: `Bile acids, made from cholesterol, emulsify fat in the gut and are then reclaimed in the terminal ileum by ASBT, about ${F.REABSORBED_PCT} per cent each pass, and return in the portal vein to the hepatocyte (NTCP in, BSEP out into bile). A pool of about ${F.POOL_G} g goes round ${F.CYCLES_DAY[0]} to ${F.CYCLES_DAY[1]} times a day; the ~${F.LOST_G_DAY} g lost daily in the faeces is replaced from cholesterol.` },
      { at: P[5], name: 'Pre-hepatic jaundice: too much made', look: ['Macrophage (spleen)', 'Old red cell'],
        text: `Haemolysis (sickle cell disease, spherocytosis, G6PD deficiency, a transfusion reaction) makes more bilirubin than the liver can take up. Unconjugated bilirubin rises; there is no bilirubin in the urine (it is on albumin), but more urobilinogen is made, so urine urobilinogen is high and stools are dark. Jaundice shows above about ${F.JAUNDICE_MG_DL[0]} to ${F.JAUNDICE_MG_DL[1]} mg/dL.` },
      { at: P[6], name: 'Hepatic and post-hepatic jaundice', look: ['Hepatocyte', 'Bile ducts (drawn short)'],
        text: 'Hepatic: damaged hepatocytes (hepatitis, cirrhosis, drugs) take up, conjugate and secrete less, so both kinds of bilirubin rise and some bilirubin reaches the urine. Post-hepatic (obstructive): a gallstone in the common bile duct or a cancer of the head of the pancreas blocks bile; conjugated bilirubin backs up into the blood and the urine (dark urine), none reaches the gut (pale stools, little urobilinogen), and retained bile salts cause itching.' },
      { at: NB, name: 'The newborn: physiological jaundice and blue light', look: ['Old red cell', 'UGT1A1 (in the smooth ER)', 'Albumin carrying bilirubin'],
        text: `About ${F.NEWBORN_PCT[0]} per cent of term and ${F.NEWBORN_PCT[1]} per cent of preterm babies turn yellow in the first week. Unconjugated bilirubin rises for three reasons: more is made (a newborn has more red cells, and they live about ${F.NEWBORN_RBC_DAYS} days, not ${F.RBC_DAYS}); less is conjugated (UGT1A1 is under ${F.NEWBORN_UGT_PCT} per cent of the adult level, adult only at about ${F.UGT_ADULT_MONTHS} months); and more comes back from the gut (with few bacteria yet to turn it into urobilinogen, β-glucuronidase of the gut lining strips conjugated bilirubin, which is reabsorbed). It appears after the first day, peaks on days ${F.PEAK_DAY[0]} to ${F.PEAK_DAY[1]} and is gone within about two weeks; jaundice in the first 24 hours is not physiological (think of haemolysis). Feeding matters. Breastfeeding jaundice comes in the first week when too little milk is taken in: few stools, so more bilirubin is reabsorbed from the gut (fed more often, ${F.FEEDS_DAY[0]} to ${F.FEEDS_DAY[1]} times a day). Breast milk jaundice comes later, after the first ${F.MILK_ONSET_DAY[0]} to ${F.MILK_ONSET_DAY[1]} days, in ${F.MILK_SHARE} of healthy breastfed babies, and can last weeks to months; its cause is unclear, and breastfeeding generally goes on. Both are unconjugated. Phototherapy: blue-green light of ${F.LIGHT_NM[0]} to ${F.LIGHT_NM[1]} nm, absorbed in the skin, turns bilirubin into isomers (lumirubin among them) that are excreted in bile and urine without conjugation. Too high, and bilirubin free of albumin crosses the immature blood-brain barrier into the basal ganglia and brainstem nuclei: kernicterus, with a dyskinetic cerebral palsy and deafness.` },
      { at: NC, name: 'The newborn: a conjugated jaundice is never physiological', look: ['Bile ducts (drawn short)', 'Faeces: stercobilin', 'Urine: urobilin'],
        text: `Physiological and feeding jaundice are unconjugated. If the conjugated (direct) bilirubin is raised, the bile is not getting out: above all biliary atresia, about 1 in ${F.ATRESIA_BIRTHS[0].toLocaleString('en')} to ${F.ATRESIA_BIRTHS[1].toLocaleString('en')} births in the United States (about 1 in 5,000 in East Asia), where the bile ducts are blocked or missing (lit red). Conjugated bilirubin backs up into the blood and, being water-soluble, into the urine (dark urine, lit brown here: bilirubin itself, not the urobilin its label names; with no bile reaching the gut, no urobilinogen is made, so the urine has none), while none reaches the gut (pale, chalky stools with no stercobilin, lit pale here), from a few weeks after birth, with a large liver; so a jaundice that lasts beyond about two weeks needs the conjugated bilirubin measured. It is urgent: a Kasai operation, joining a loop of bowel to the liver so the bile drains, does best before ${F.KASAI_BEST_DAYS} days of age and much worse from ${F.KASAI_WORSE_DAYS}; about ${F.KASAI_TRANSPLANT_PCT} per cent need a liver transplant in childhood (at a median age of about 6), and more later: most eventually do, and biliary atresia is the commonest reason for a liver transplant in children.` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'bilirubin', title: 'Bilirubin and bile acids: the enterohepatic circulation', view: [0.1, 0.2, 1], organ: ['Liver', 'Bile ducts and ampulla'], study: ['digestive'], build: bilirubin, motion: pigmentRoute(), first: 'Hepatocyte', wide: 4.2,
  names: ["Macrophage (spleen)", "Old red cell", "Haem to biliverdin to bilirubin", "Albumin carrying bilirubin", "Sinusoid (blood to the liver)", "Hepatocyte", "OATP uptake carriers", "UGT1A1 (in the smooth ER)", "MRP2 (into bile)", "NTCP and BSEP (bile acid carriers)", "Bile canaliculus", "Bile ducts (drawn short)", "Gut lumen", "Terminal ileum: ASBT", "Colonic bacteria", "Faeces: stercobilin", "Portal vein (the way back)", "Blood to the kidney", "Kidney: urobilin in urine", "Urine: urobilin"],
  of: (o) => /bile duct|cystic duct|gallbladder|hepatic duct|ampulla/i.test(o.name),
  blurb: 'From an old red cell to the faeces: haem to biliverdin to bilirubin, albumin, UGT1A1 conjugation, MRP2 into bile, urobilinogen, stercobilin and urobilin; bile acids reclaimed in the terminal ileum; and the three kinds of jaundice.',
};
