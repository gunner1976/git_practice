import * as THREE from 'three';
import { blob, merge, V, tube, box, through, type MicroPart, type MicroScene, type Motion, type Track, type Key, type Vec3 } from './kit.ts';

/**
 * The anal canal and its pectinate line, as a schematic slice through one side of its wall: above the line the columnar
 * lining of the gut, below it stratified squamous epithelium and then skin, and the two drainages, two nerve supplies and two
 * kinds of haemorrhoid that the line divides. In millimetres, then enlarged by one factor. Sources opened:
 *   OpenStax A&P 2e 23.5 (https://openstax.org/books/anatomy-and-physiology-2e/pages/23-5-the-small-and-large-intestines):
 *   the canal is "3.8–5 cm (1.5–2 in) long" and "opens to the exterior of the body at the anus"; "The anal canal's mucous
 *   membrane is organized into longitudinal folds, each called an anal column"; "Depressions between the anal columns, each
 *   called an anal sinus, secrete mucus"; "The internal anal sphincter is made of smooth muscle, and its contractions are
 *   involuntary"; "The external anal sphincter is made of skeletal muscle, which is under voluntary control"; "The
 *   stratified squamous epithelial mucosa of the anal canal connects to the skin on the outside of the anus"; the colon's
 *   mucosa is "simple columnar epithelium".
 *   Wikipedia, Pectinate line (last resort, for the comparison): above it "columnar epithelium", below "stratified squamous
 *   epithelium, non-keratinized"; arteries superior rectal above, middle and inferior rectal below; veins: the superior
 *   rectal "draining into the inferior mesenteric vein and subsequently the hepatic portal system" above, the middle and
 *   inferior rectal veins below; lymph to the "internal iliac" nodes above, the "superficial inguinal lymph nodes" below;
 *   nerves the "inferior hypogastric plexus" above, the "pudendal nerves" below; "internal hemorrhoids (not painful)"
 *   above, "external hemorrhoids (painful)" below; endoderm above, ectoderm below
 *   (https://en.wikipedia.org/wiki/Pectinate_line).
 *   Wikipedia, Puborectalis muscle (https://en.wikipedia.org/wiki/Puborectalis_muscle): "The fibers that form a sling
 *   looping around the rectum are named puborectalis (puboanalis)"; the levator ani arises "from the posterior surface of the
 *   superior pubic ramus lateral to the symphysis" and these fibres "meet with the corresponding fibers of the opposite side
 *   around the lower part of the rectum"; "Relaxation increases the angle between rectum and anus, allowing defecation in
 *   conjunction with relaxation of the internal and external anal sphincters"; supplied from S3, S4 (the nerve to levator ani)
 *   and the pudendal nerve.
 *   The anorectal angle on videodefecography: "In resting conditions, its average value is 92°–114° (physiological range,
 *   70°–140°)"; "during muscle contraction, the angle becomes more acute"; it "increases during evacuation"; it "is an
 *   indirect indicator of the puborectal muscle activity" (Conventional videodefecography: pathologic findings according to
 *   gender and age, Eur J Radiol Open 2014; https://pmc.ncbi.nlm.nih.gov/articles/PMC4750561). In dyskinetic puborectalis
 *   syndrome "the ARA was not changed in comparison with the angle at rest or rather became smaller" during attempted
 *   defecation (same paper).
 *   The angle in 113 healthy women on dynamic MRI: "100 ± 1° (Mean ± SEM) at rest, 70 ± 2° at squeeze, and 120 ± 2° during
 *   defecation", measured "between the central axis of the anal canal, and the tangent to the posterior wall of the rectum"
 *   (Tirumanisetty et al. 2018, Normal values for assessment of anal sphincter morphology, anorectal motion, and pelvic organ
 *   prolapse with MRI in healthy women, Neurogastroenterol Motil 30:e13314; https://pmc.ncbi.nlm.nih.gov/articles/PMC6003834/,
 *   opened through NCBI's E-utilities).
 * That the middle and inferior rectal veins drain to the internal iliac and so to the inferior vena cava (systemic), that
 * the hypogastric plexus is autonomic (visceral: stretch, poorly placed) and the pudendal nerve somatic (sharp, well placed
 * pain), and that the anal verge carries keratinised, hair-bearing skin, are the usual textbook statements, not checked
 * against a further source. Every size here but the canal's length is drawn.
 */
const A = {
  /** metres of the scene per millimetre: 20 times life size */
  U: 0.02,
  /** the canal's length, mm. measured: 3.8–5 cm (OpenStax 23.5); drawn at 40, within it and as the atlas's own description gives (4.4 cm in men, 4.0 in women) */
  CANAL: 40,
  /** how far above the anal verge the pectinate line is drawn, mm. Drawn: about the middle of the canal, as usually taught; it was not found measured in the sources opened */
  PECTINATE_DRAWN: 20,
  /** how much of the rectum above the canal is drawn, mm. Drawn */
  RECTUM_DRAWN: 10,
  /** thicknesses drawn (mm): the lining, the submucosa with its venous cushions, the internal sphincter, the external sphincter. Drawn, the lining several times too thick so that it shows */
  LINING_DRAWN: 0.8, SUBMUCOSA_DRAWN: 2.4, INTERNAL_DRAWN: 3, EXTERNAL_DRAWN: 5,
  /** the slice's depth, mm. Drawn */
  SLICE_DRAWN: 8,
  /** the puborectalis: how thick it is drawn, and how far above the external sphincter's top it reaches (mm). Drawn: the sling sits at the anorectal junction, at the top of the canal, outside the deep part of the external sphincter, with which it blends */
  PUBORECTALIS_DRAWN: 6, PR_ABOVE_DRAWN: 4,
  /** the anorectal angle, degrees. measured: an average of 92–114° at rest (physiological range 70–140°) on videodefecography (Eur J Radiol Open 2014, PMC4750561). The slice is straight: the angle is drawn in the side view below it */
  ARA_REST: [92, 114] as [number, number], ARA_RANGE: [70, 140] as [number, number],
  /** the angle at rest, on squeezing and during defecation in healthy women, degrees (mean; SEM 1, 2 and 2). measured: dynamic MRI of 113 women (Tirumanisetty et al. 2018, PMC6003834). The side view is built at the first and turned to the others */
  ARA_MRI: { rest: 100, squeeze: 70, defecation: 120 },
  /** in dyssynergic defecation the angle stays as at rest or narrows (PMC4750561): how much narrower it is drawn, degrees. Drawn */
  ARA_DYSSYNERGIA_DRAWN: 92,
  /** the side view (a sagittal profile beside the slice, drawn at half the slice's scale): where the anorectal junction is drawn (mm, in the slice's frame: to the right of the slice), the side view's scale against the slice's, how far down from the vertical the canal's axis is drawn running backwards, how much of the rectum is drawn above the junction, and the radii of the two tubes, mm. Drawn */
  SIDE_AT_DRAWN: [40, 8] as [number, number], SIDE_SCALE_DRAWN: 0.5, CANAL_TILT_DRAWN: 20, SIDE_RECTUM_DRAWN: 30, SIDE_RECTUM_R_DRAWN: 6, SIDE_CANAL_R_DRAWN: 3.5,
  /** the life length of the cycle the motion plays, s: nominal, the steps are not timed. Drawn */
  CYCLE_DRAWN: 60,
};

function analcanal() {
  const { U } = A, Z = A.SLICE_DRAWN / 2, L = A.LINING_DRAWN, S = A.SUBMUCOSA_DRAWN, I = A.INTERNAL_DRAWN, E = A.EXTERNAL_DRAWN;
  // y: 0 at the anal verge, the pectinate line at PL, the top of the canal at TOP; x: 0 at the lumen's surface, the wall going right
  const PL = A.PECTINATE_DRAWN, TOP = A.CANAL, HI = TOP + A.RECTUM_DRAWN, GAP = 0.25;
  // the lining: columnar above the line, squamous (thicker) below it, then keratinised skin turning outwards at the verge
  const columnar = box(0, PL + GAP, -Z, L, HI, Z);
  const crypts: THREE.BufferGeometry[] = [];
  for (let y = PL + 3; y < HI - 1; y += 2.2) crypts.push(box(L * 0.15, y, -Z, L * 0.85, y + 0.6, Z * 0.9));
  const squamous = box(0, 0.5, -Z, L * 1.6, PL - GAP, Z);
  // (the skin runs from the verge outwards, away from the opening, under the sphincters: to the right here)
  const OUT = L + S + I + 0.6 + E + 5;
  const skin = merge([box(0, -6, -Z, L * 2, 0.5, Z), box(0, -6, -Z, OUT, -6 + L * 2, Z)]);
  const hairs: THREE.BufferGeometry[] = [];
  for (const x of [4, 7.5, 11, 14.5]) hairs.push(tube([V(x, -6, 0), V(x + 0.6, -7.6, 0.4), V(x + 1.4, -9.2, 0.6)], 0.12, 5, 3));
  // the anal columns (folds of mucosa) ending at the anal valves, which together make the pectinate line
  const columns: THREE.BufferGeometry[] = [];
  for (const z of [-2.6, 0, 2.6]) columns.push(blob(0.7, 4.2, 0.9, -0.5, PL + 4.2, z, 12));
  const line = merge([-2.6, 0, 2.6].map((z) => tube([V(-0.6, PL + 0.5, z - 1.3), V(-1.1, PL - 0.2, z), V(-0.6, PL + 0.5, z + 1.3)], 0.22, 6, 4)));
  // the muscle: the internal sphincter, the thickened circular smooth muscle, ending a little above the verge; the external
  // sphincter, skeletal, outside it and wrapping below its end
  const internal = box(L + S, 4, -Z, L + S + I, HI, Z);
  const external = merge([box(L + S + I + 0.6, -3, -Z, L + S + I + 0.6 + E, PL + 8, Z), box(L * 2, -3, -Z, L + S + I + 0.6, 0, Z)]);
  // the puborectalis: the sling of the levator ani, cut across, behind the top of the canal (the anorectal junction), outside
  // the internal sphincter and on top of the external one, with which its lower fibres blend
  const PR = A.PUBORECTALIS_DRAWN, prX = L + S + I + 0.6 + PR / 2, prLo = PL + 7, prHi = TOP + A.PR_ABOVE_DRAWN;
  const puborectalis = blob(PR / 2, (prHi - prLo) / 2, Z * 0.98, prX, (prLo + prHi) / 2, 0, 16);
  // the veins: the internal plexus (cushions) in the submucosa above the line, draining up to the superior rectal vein;
  // the external plexus under the squamous lining and the skin below it, draining out to the inferior rectal vein
  const xs = L + S / 2;
  const intPlex = merge([blob(S * 0.42, 2.2, Z * 0.7, xs, PL + 3, -1.2, 12), blob(S * 0.42, 1.8, Z * 0.6, xs, PL + 7.5, 1.4, 12), blob(S * 0.35, 1.5, Z * 0.5, xs, PL + 11.5, -0.6, 10)]);
  const supVein = tube([V(xs, PL + 12, 0), V(xs + 0.2, TOP, 0.5), V(xs + 0.6, HI - 0.4, 0.8)], 0.7, 8, 4);
  const extPlex = merge([blob(S * 0.42, 1.6, Z * 0.6, xs, 3, 1.0, 10), blob(S * 0.36, 1.3, Z * 0.5, xs, 6.5, -1.3, 10), blob(0.9, 1, Z * 0.4, L * 1.5, -1.6, 0.4, 8)]);
  const infVein = tube([V(xs, 2.4, -0.5), V(xs + 3, 1.2, -1), V(OUT, 0.6, -1.5)], 0.55, 8, 4);
  // the lymph vessels: up with the superior rectal vessels above, out to the groin below
  const lymphUp = tube([V(xs - 0.5, PL + 5.5, Z * 0.8), V(xs - 0.2, TOP + 2, Z * 0.8), V(xs, HI - 0.4, Z * 0.8)], 0.3, 6, 4);
  const lymphOut = tube([V(xs - 0.3, 4.5, Z * 0.8), V(xs + 4, 2.6, Z * 0.8), V(OUT, 2.4, Z * 0.8)], 0.3, 6, 4);
  // the nerves: autonomic fibres reaching the lining above the line; the inferior rectal branch of the pudendal nerve below
  const visceral = tube([V(L + S + I + 2.5, HI - 0.4, -Z * 0.8), V(L + S + I + 0.4, PL + 12, -Z * 0.8), V(L + 0.6, PL + 4, -Z * 0.8)], 0.22, 6, 4);
  const somatic = tube([V(OUT, -1.8, -Z * 0.8), V(L + S + I + 2, 1.5, -Z * 0.8), V(L + 0.8, PL - 4, -Z * 0.8)], 0.3, 6, 4);

  // ---- the side view: the rectum meeting the canal at the anorectal angle, and the puborectalis sling behind the junction
  // pulling it towards the pubis. A sagittal profile, anterior (the pubis) to the right; the canal stays put and, in the
  // motion, the rectum turns about the junction. Built at the resting angle
  const [jx, jy] = A.SIDE_AT_DRAWN, deg = Math.PI / 180, canalDir = (270 - A.CANAL_TILT_DRAWN) * deg, rectDir = canalDir - A.ARA_MRI.rest * deg;
  const ray = (a: number, d: number, z = 0) => V(jx + Math.cos(a) * d, jy + Math.sin(a) * d, z);
  const sideCanal = merge([tube([ray(canalDir, 0), ray(canalDir, A.CANAL * 0.5), ray(canalDir, A.CANAL)], A.SIDE_CANAL_R_DRAWN, 12, 3), blob(A.SIDE_RECTUM_R_DRAWN, A.SIDE_RECTUM_R_DRAWN, A.SIDE_RECTUM_R_DRAWN, jx, jy, 0, 16)]);   // (the ball at the junction, as wide as the rectum, so that the rectum turns inside it)
  const sideRectum = merge([tube([ray(rectDir, 0), ray(rectDir, A.SIDE_RECTUM_DRAWN * 0.5), ray(rectDir, A.SIDE_RECTUM_DRAWN)], A.SIDE_RECTUM_R_DRAWN, 14, 3),
    blob(A.SIDE_RECTUM_R_DRAWN, A.SIDE_RECTUM_R_DRAWN, A.SIDE_RECTUM_R_DRAWN, ray(rectDir, A.SIDE_RECTUM_DRAWN).x, ray(rectDir, A.SIDE_RECTUM_DRAWN).y, 0, 14)]);
  const pubis = blob(3, 9, 4, jx + 24, jy + 8, 0, 12);
  // (the sling: a band from the back of the pubis along the side of the junction, and round behind it, cut across in the crook of the angle)
  // the cut section of the sling sits in the crook, at the bisector of the tightest (squeeze) angle and just clear of both tubes
  // there, so it stays outside the rectum at every angle the motion turns it to (it lies a little off the wall at rest and
  // further in defecation, when the sling relaxes): distance (tube radius + section radius) / sin(half the squeeze angle)
  const crook = canalDir - (A.ARA_MRI.squeeze / 2) * deg, behind = ray(crook, (A.SIDE_RECTUM_R_DRAWN + 2.4) / Math.sin((A.ARA_MRI.squeeze / 2) * deg));
  const sideSling = merge([tube([V(jx + 22, jy + 4, 3), V(jx + 12, jy - 1, A.SIDE_RECTUM_R_DRAWN + 1), V(jx, jy - 3, A.SIDE_RECTUM_R_DRAWN + 1), V(behind.x, behind.y, 2.5)], 1.6, 8, 4),
    blob(2.4, 2.4, A.SIDE_RECTUM_R_DRAWN, behind.x, behind.y, 0, 12)]);
  // (built in millimetres about the junction, then drawn at the side view's scale about it)
  const k = A.SIDE_SCALE_DRAWN, half = (g: THREE.BufferGeometry) => g.translate(-jx, -jy, 0).scale(k, k, k).translate(jx, jy, 0);
  const sp = (v: THREE.Vector3) => V(jx + k * (v.x - jx), jy + k * (v.y - jy), k * v.z);
  [sideCanal, sideRectum, pubis, sideSling].forEach(half);
  const lift = 1.2, mid = (HI - 6) / 2 - 6, fin = (g: THREE.BufferGeometry) => g.translate(-4, -mid - 6, 0).scale(U, U, U).translate(0, lift, 0);
  const at = (x: number, y: number, z = Z) => new THREE.Vector3((x - 4) * U, (y - mid - 6) * U + lift, z * U);
  const parts: MicroPart[] = [
    { id: 'micro-an-col', name: 'Columnar lining (above the pectinate line)', kind: 'simple columnar, with crypts · lining drawn thick', cls: 'organ', color: [0.78, 0.45, 0.5], geometry: fin(merge([columnar, ...crypts])), label: at(-0.6, TOP),
      clue: 'The surface of the upper canal: one row of tall cells with mucus-filled crypts, the same as the colon above it, from the gut\'s endoderm.',
      description: 'Above the pectinate line the canal is lined like the rectum and colon: simple columnar epithelium with goblet cells in crypts (OpenStax 23.5). It comes from the endoderm of the hindgut. Just above the line, for a few millimetres, is the anal transitional zone, where the columnar lining changes into the squamous one (not drawn). A cancer of the columnar lining higher up is an adenocarcinoma, as in the colon, but most cancers of the anal canal are squamous cell carcinomas that start near that junction (Pathology Outlines, Anus; Wikipedia, Anal cancer).' },
    { id: 'micro-an-columns', name: 'Anal columns and valves (pectinate line)', kind: 'the line where the two linings meet · drawn', cls: 'organ', color: [0.9, 0.6, 0.55], geometry: fin(merge([...columns, line])), label: at(-1.4, PL - 1.2),
      clue: 'A wavy ring in the middle of the canal, where the lower ends of the long folds are joined by little pockets: the boundary between gut and skin, which divides the canal\'s blood, lymph and nerve supplies.',
      description: 'The anal columns are longitudinal folds of the mucosa (OpenStax 23.5), with the anal sinuses between them, whose glands secrete mucus; at their lower ends small folds, the anal valves, join them in a wavy ring: the pectinate (dentate) line. It marks where the gut tube from endoderm met the anal pit from ectoderm, and almost everything changes across it: the lining, the arteries, the veins, the lymph and the nerves (Wikipedia, Pectinate line).' },
    { id: 'micro-an-squam', name: 'Non-keratinised squamous lining (below the line)', kind: 'stratified squamous · drawn thick', cls: 'organ', color: [0.85, 0.66, 0.66], geometry: fin(squamous), label: at(-0.8, PL * 0.4),
      clue: 'The smooth surface of the lower canal: many layers of flat cells with no horny layer, richly supplied by sensory nerves of the body wall.',
      description: 'Below the pectinate line the canal is lined by non-keratinised stratified squamous epithelium (the anoderm), from the ectoderm. It is supplied by the somatic inferior rectal nerve, so a tear here (an anal fissure) is sharply painful. A cancer here is a squamous cell carcinoma, often from HPV, as in the cervix.' },
    { id: 'micro-an-skin', name: 'Perianal skin (keratinised, with hair)', kind: 'from the anal verge outwards', cls: 'skin', color: [0.82, 0.62, 0.5], geometry: fin(merge([skin, ...hairs])), label: at(9, -8),
      clue: 'Where the canal opens, its lining becomes ordinary skin with a horny layer, hair, sweat and sebaceous glands.',
      description: 'At the anal verge the squamous lining becomes skin: keratinised, with hair follicles, sebaceous and apocrine sweat glands (OpenStax 23.5: the squamous mucosa "connects to the skin on the outside of the anus").' },
    { id: 'micro-an-int', name: 'Internal anal sphincter', kind: `smooth muscle · drawn ${I} mm thick`, cls: 'muscle', color: [0.72, 0.4, 0.35], geometry: fin(internal), label: at(L + S + I / 2, PL + 15),
      clue: 'The thickened inner ring of the gut\'s own involuntary muscle, closed at rest and relaxed by reflex when the rectum fills.',
      description: 'The circular smooth muscle of the gut wall, thickened round the upper three quarters or so of the canal: involuntary (OpenStax 23.5). It keeps the canal closed at rest and relaxes by reflex when the rectum is stretched (the rectoanal inhibitory reflex).' },
    { id: 'micro-an-ext', name: 'External anal sphincter', kind: `skeletal muscle · drawn ${E} mm thick`, cls: 'muscle', color: [0.6, 0.18, 0.16], geometry: fin(external), label: at(L + S + I + 0.6 + E / 2, PL + 4),
      clue: 'The outer ring of voluntary muscle round the lower canal: it holds on until a convenient moment.',
      description: 'Skeletal muscle under voluntary control (OpenStax 23.5), supplied by the inferior rectal branch of the pudendal nerve (S2 to S4). It is tightened to defer defecation and relaxed to allow it; it is the sphincter torn in a third-degree perineal tear.' },
    { id: 'micro-an-pr', name: 'Puborectalis (sling, drawn)', kind: `skeletal muscle of the levator ani · cut across, drawn ${PR} mm thick`, cls: 'muscle', color: [0.68, 0.24, 0.2], geometry: fin(puborectalis), label: at(prX + PR / 2 + 0.5, (prLo + prHi) / 2),
      clue: 'A loop of voluntary muscle from the back of the pubic bones round behind the top of the canal: it pulls the junction of rectum and canal forwards into a bend.',
      description: `The puborectalis is the part of the levator ani whose fibres arise from the back of the pubic bone on each side and meet their fellows behind the lower rectum, a U-shaped sling round the anorectal junction (Wikipedia, Puborectalis muscle); cut across here, it lies outside the top of the canal, where the deep part of the external sphincter blends with it. Its resting pull holds the rectum at an angle to the canal, the anorectal angle: on average ${A.ARA_REST[0]}–${A.ARA_REST[1]}° at rest on videodefecography (physiological range ${A.ARA_RANGE[0]}–${A.ARA_RANGE[1]}°; Eur J Radiol Open 2014), sharper when it contracts, and opened up when it relaxes to let stool pass (Wikipedia). With the two sphincters it is the third part of continence: the internal sphincter gives most of the closure at rest, the external sphincter and the puborectalis hold a steady tone and are squeezed harder to hold on. Like the external sphincter it is skeletal and voluntary (S3 and S4, with the pudendal nerve). It contracts instead of relaxing in dyssynergic defecation, a cause of constipation.` },
    { id: 'micro-an-intplex', name: 'Internal venous plexus (internal haemorrhoids)', kind: 'cushions above the line', cls: 'vein', color: [0.35, 0.3, 0.7], geometry: fin(intPlex), label: at(xs + 1.5, PL + 7.5),
      clue: 'Cushions of veins under the upper lining. When they swell and slip they bleed bright red but do not hurt, because the lining over them has only visceral nerves.',
      description: 'Cushions of veins in the submucosa above the pectinate line that help seal the canal. Enlarged and sliding down they are internal haemorrhoids: they bleed bright red blood and are painless, being covered by columnar lining with visceral (autonomic) nerves only (Wikipedia, Pectinate line: "not painful"). They drain upwards into the superior rectal vein.' },
    { id: 'micro-an-supvein', name: 'Superior rectal vein (to the portal system)', kind: 'via the inferior mesenteric vein', cls: 'vein', color: [0.3, 0.35, 0.8], geometry: fin(supVein), label: at(xs + 0.8, HI - 3),
      clue: 'The vein that carries blood from the upper canal into the circulation through the liver.',
      description: 'Blood from above the pectinate line goes up the superior rectal vein to the inferior mesenteric vein and on to the hepatic portal vein (Wikipedia, Pectinate line). Here, where it meets the middle and inferior rectal veins of the systemic circulation, is a portosystemic anastomosis: in portal hypertension (cirrhosis) blood is pushed across it and the rectal veins dilate into rectal varices, which are not haemorrhoids (haemorrhoids are no commoner in portal hypertension). Drugs absorbed from a suppository high in the rectum pass through the liver first; low in the rectum, much bypasses it.' },
    { id: 'micro-an-extplex', name: 'External venous plexus (external haemorrhoids)', kind: 'under the lining below the line, and the skin', cls: 'vein', color: [0.45, 0.25, 0.55], geometry: fin(extPlex), label: at(xs + 1.5, 3.5),
      clue: 'Veins under the lower lining and the skin round the opening. Swollen or clotted, they hurt, because the skin over them is supplied by somatic nerves.',
      description: 'Veins under the squamous lining below the pectinate line and under the perianal skin. Swollen they are external haemorrhoids; a clot in one (a thrombosed external haemorrhoid) is a tense, very painful, bluish lump, because this area has somatic nerves (Wikipedia, Pectinate line: "painful"). They drain to the inferior rectal vein.' },
    { id: 'micro-an-infvein', name: 'Inferior rectal vein (to the systemic veins)', kind: 'via the internal pudendal and internal iliac veins', cls: 'vein', color: [0.5, 0.3, 0.6], geometry: fin(infVein), label: at(OUT - 1, 0.6),
      clue: 'The vein that carries blood from the lower canal straight back to the heart by the vena cava, not through the liver.',
      description: 'Blood from below the pectinate line drains by the inferior rectal vein through the internal pudendal vein to the internal iliac vein (the middle rectal vein, from the lower rectum, joins the internal iliac directly; Wikipedia, Pectinate line), and on to the inferior vena cava: the systemic circulation.' },
    { id: 'micro-an-lymph', name: 'Lymph vessels (internal iliac above, superficial inguinal below)', kind: 'two drainages', cls: 'lymph', color: [0.85, 0.85, 0.4], geometry: fin(merge([lymphUp, lymphOut])), label: at(xs + 3.5, 0.6, Z * 0.8),
      clue: 'Above the line they follow the vessels deep into the pelvis; below it they run out to the nodes of the groin, where a lump may be the first sign of a low cancer.',
      description: 'Lymph from above the pectinate line runs to the internal iliac (and inferior mesenteric) nodes, deep in the pelvis; from below it, to the superficial inguinal nodes of the groin (Wikipedia, Pectinate line), which can be felt. So a cancer of the lower canal spreads first to the groin.' },
    { id: 'micro-an-nerves', name: 'Nerves: visceral above, somatic below', kind: 'autonomic plexus · inferior rectal (pudendal) nerve', cls: 'nerve', color: [0.95, 0.8, 0.2], geometry: fin(merge([visceral, somatic])), label: at(L + S + I + 2.2, PL - 1, -Z * 0.8),
      clue: 'Over the upper canal, fibres that sense only stretch, poorly placed; over the lower canal, fibres of the body wall that feel touch, heat and sharp, well-placed pain.',
      description: 'Above the pectinate line the lining is supplied by autonomic (visceral) fibres from the inferior hypogastric plexus, which sense stretch and give dull, poorly placed discomfort; below it, by the inferior rectal branches of the pudendal nerve (somatic; Wikipedia, Pectinate line), which give sharp, well-placed pain, touch and temperature. Hence painless internal and painful external haemorrhoids, and painful fissures below the line.' },
    // the side view
    { id: 'micro-an-side-canal', name: 'Anal canal (side view)', kind: `side view · drawn ${Math.round(A.U * 1000 * A.SIDE_SCALE_DRAWN)} times life size (half the slice's scale), ${A.CANAL} mm long`, cls: 'organ', color: [0.8, 0.5, 0.5], geometry: fin(sideCanal), label: (() => { const q = sp(ray(canalDir, A.CANAL * 0.7)); return at(q.x - k * A.SIDE_CANAL_R_DRAWN, q.y, 0); })(),
      clue: 'In the small side view beside the slice: the last few centimetres of the gut, running down and back from the bend to the opening.',
      description: `The same canal seen from the side (front to the right), drawn as a plain tube at half the slice's scale. It runs downwards and backwards from the anorectal junction to the anus; the rectum above meets it at an angle, the anorectal angle, held by the puborectalis. On MRI of ${113} healthy women the angle was on average ${A.ARA_MRI.rest}° at rest, ${A.ARA_MRI.squeeze}° when squeezing and ${A.ARA_MRI.defecation}° during defecation (Tirumanisetty et al. 2018); on videodefecography the resting average is ${A.ARA_REST[0]}–${A.ARA_REST[1]}° (range ${A.ARA_RANGE[0]}–${A.ARA_RANGE[1]}°; Eur J Radiol Open 2014). The side view is drawn at the resting ${A.ARA_MRI.rest}°; the motion turns the rectum to the others.` },
    { id: 'micro-an-side-rectum', name: 'Rectum (side view)', kind: `side view · drawn ${Math.round(A.U * 1000 * A.SIDE_SCALE_DRAWN)} times life size, ${A.SIDE_RECTUM_DRAWN} mm of it`, cls: 'organ', color: [0.72, 0.42, 0.45], geometry: fin(sideRectum), label: (() => { const q = sp(ray(rectDir, A.SIDE_RECTUM_DRAWN * 0.6)); return at(q.x, q.y + k * A.SIDE_RECTUM_R_DRAWN, 0); })(),
      clue: 'In the side view: the wide tube of bowel above the bend, rising up and back towards the sacrum.',
      description: `The lower rectum, drawn as a tube rising backwards from the anorectal junction (in life it follows the curve of the sacrum). The angle between the canal's axis and the back wall of the rectum is the anorectal angle (${A.ARA_MRI.rest}° here, as at rest). A sharper bend helps hold stool in; straightening it is part of letting stool out.` },
    { id: 'micro-an-side-sling', name: 'Puborectalis sling (side view)', kind: `skeletal muscle · side view, drawn ${Math.round(A.U * 1000 * A.SIDE_SCALE_DRAWN)} times life size`, cls: 'muscle', color: [0.68, 0.24, 0.2], geometry: fin(sideSling), label: (() => { const q = sp(V(jx + 12, jy - 1, A.SIDE_RECTUM_R_DRAWN + 2.6)); return at(q.x, q.y, q.z); })(),
      clue: 'In the side view: the band of muscle from the back of the pubis round behind the junction, pulling it forwards.',
      description: 'The puborectalis seen from the side: from the back of the pubic bone it runs back beside the rectum and loops round behind the anorectal junction, meeting its partner of the other side (Wikipedia, Puborectalis muscle). Cut across behind the junction, in the crook of the bend. Its pull draws the junction forwards towards the pubis and so keeps the angle; contracting harder it sharpens it, relaxing it lets it open. Skeletal and voluntary (S3, S4 and the pudendal nerve).' },
    { id: 'micro-an-side-pubis', name: 'Pubic symphysis (marker)', kind: 'where the sling is anchored · a marker, not a bone model', cls: 'bone', color: [0.85, 0.82, 0.72], geometry: fin(pubis), label: (() => { const q = sp(V(jx + 27, jy + 8, 0)); return at(q.x, q.y, 0); })(),
      clue: 'In the side view: the front of the pelvis, the fixed point the sling pulls towards.',
      description: 'A marker for the pubic symphysis, at the front of the pelvis, from whose back the puborectalis arises on each side. Its place relative to the junction is drawn.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size along the canal, which is drawn ${A.CANAL} mm long (OpenStax: 3.8–5 cm). The linings are drawn several times too thick and the veins, lymph vessels and nerves far simpler than they are; every size but the canal's length is drawn.`,
    `Schematic: one side of the wall, cut along the canal, the lumen on the left and the skin running off to the right below the sphincters. The pectinate line is drawn ${A.PECTINATE_DRAWN} mm above the anal verge, about the middle of the canal, as usually taught.`,
    `Three muscles keep continence: the internal sphincter (smooth, involuntary) gives most of the closing pressure at rest; the external sphincter and the puborectalis (skeletal, voluntary) keep a steady tone at rest and are squeezed harder to hold on (rectal sensation, the anal cushions and the stool also count). The puborectalis's sling holds the rectum at an angle to the canal, the anorectal angle (an average of ${A.ARA_REST[0]}–${A.ARA_REST[1]}° at rest; sharper on squeezing, opened in defecation). The slice is drawn straight, so the angle is drawn in a side view to its right (the canal, the rectum, the sling and a marker for the pubis, at half the slice's scale), built at ${A.ARA_MRI.rest}°, the average at rest on MRI of healthy women (${A.ARA_MRI.squeeze}° squeezing, ${A.ARA_MRI.defecation}° in defecation; Tirumanisetty et al. 2018). Play the motion to see it change.`,
    'Arteries: above the line the superior rectal artery (the last branch of the inferior mesenteric artery); below it the inferior rectal artery (from the internal pudendal), with the middle rectal (from the internal iliac) to the lower rectum and upper canal (Wikipedia, Pectinate line). Not drawn.',
    'Above the line (endoderm): columnar lining; superior rectal artery, and superior rectal vein to the portal system; lymph to the internal iliac nodes; visceral nerves; internal haemorrhoids, painless. Below it (ectoderm): stratified squamous lining, then skin; inferior rectal artery, inferior rectal vein to the systemic veins; lymph to the superficial inguinal nodes; somatic nerves; external haemorrhoids, painful.',
  ];
  return { parts, facts };
}

/**
 * The anorectal angle at rest, squeezing, in defecation and in dyssynergic defecation, as motion. Schematic: the angles are
 * measured (MRI of healthy women; the dyssynergic one drawn within the stated "not changed or smaller"), the shapes and the
 * timing are drawn. The rectum of the side view turns about the junction; the sling and the sphincters are tinted as they
 * contract or relax.
 */
function continence(): Motion {
  const { rest, squeeze, defecation } = A.ARA_MRI, dys = A.ARA_DYSSYNERGIA_DRAWN, span = rest - squeeze;
  // when each step begins, as shares of the cycle; the angle at each
  const T = { squeeze: 0.18, defecate: 0.4, dys: 0.66, back: 0.86 };
  const angle = through([[0, rest], [T.squeeze, rest], [T.squeeze + 0.08, squeeze], [T.defecate - 0.04, squeeze], [T.defecate + 0.1, defecation], [T.dys - 0.04, defecation], [T.dys + 0.04, rest], [T.dys + 0.1, dys], [T.back, dys], [T.back + 0.08, rest], [1, rest]], 240);
  const [jx, jy] = A.SIDE_AT_DRAWN, Z = A.SLICE_DRAWN / 2, deg = Math.PI / 180;
  const red: Vec3 = [1, 0.35, 0.2], pale: Vec3 = [0.55, 0.7, 1];
  /** a muscle's tint: contracting on squeezing (and, for the voluntary ones, paradoxically in dyssynergia), relaxed in defecation */
  const tint = (dysToo: boolean, relaxes: boolean): Key[] => [{ at: 0, color: red, tint: 0 }, { at: T.squeeze, color: red, tint: 0 }, { at: T.squeeze + 0.06, color: red, tint: 0.75 }, { at: T.defecate - 0.04, color: red, tint: 0.75 },
    { at: T.defecate + 0.06, color: relaxes ? pale : red, tint: relaxes ? 0.6 : 0 }, { at: T.dys - 0.04, color: relaxes ? pale : red, tint: relaxes ? 0.6 : 0 },
    { at: T.dys + 0.04, color: dysToo ? red : pale, tint: dysToo ? 0.75 : 0.6 }, { at: T.back, color: dysToo ? red : pale, tint: dysToo ? 0.75 : 0.6 }, { at: T.back + 0.08, color: red, tint: 0 }, { at: 1, color: red, tint: 0 }];
  const U = A.U, lift = 1.2, mid = (A.CANAL + A.RECTUM_DRAWN - 6) / 2 - 6, k = A.SIDE_SCALE_DRAWN, side: [Vec3, Vec3] = [[jx - 32 * k, jy - 42 * k, -Z], [jx + 32 * k, jy + 26 * k, Z]];
  return {
    kind: 'schematic', seconds: A.CYCLE_DRAWN, shown: 24, loop: true, uneven: true, span: 'Rest, squeeze, defecation, dyssynergia',
    units: { per: U, origin: [-4 * U, (-mid - 6) * U + lift, 0] },
    note: `In the side view beside the slice the rectum turns about its junction with the canal to the anorectal angles measured on MRI in healthy women (${rest}° at rest, ${squeeze}° squeezing, ${defecation}° in defecation; Tirumanisetty et al. 2018); in dyssynergic defecation it is drawn at ${dys}°, within "not changed or smaller" (Eur J Radiol Open 2014). The shapes, the timing and the tints (red: contracting; blue: relaxed) are drawn. The side view is drawn at half the slice's scale (${Math.round(A.U * 1000 * A.SIDE_SCALE_DRAWN)} times life size): the scale bar at the top is the slice's.`,
    scale: 'The steps are not timed: a squeeze is held for seconds and an evacuation takes longer. Only the angles are measured; the cycle of about a minute is nominal.',
    phases: [
      { at: 0, name: 'At rest: the angle holds', frame: side,
        text: `The puborectalis sling keeps a steady tone and pulls the junction of rectum and canal forwards towards the pubis, so the rectum meets the canal at an angle: about ${rest}° on MRI of healthy women (${A.ARA_REST[0]}–${A.ARA_REST[1]}° on average on videodefecography). The internal sphincter (smooth, involuntary) gives most of the closing pressure at rest; the external sphincter keeps a steady tone too.` },
      { at: T.squeeze, name: 'Squeeze: holding on', frame: side,
        text: `To hold on, the voluntary muscles contract harder (somatic: the pudendal nerve and the nerve to levator ani, S2–S4): the external sphincter closes the canal and the puborectalis pulls the junction further forwards, so the angle sharpens to about ${squeeze}° (measured). This is the muscle a Kegel exercise trains.` },
      { at: T.defecate, name: 'Defecation: the angle opens', frame: side,
        text: `When the rectum fills, the internal sphincter relaxes by reflex (the rectoanal inhibitory reflex) and the urge is felt. If it is a convenient moment, the external sphincter and the puborectalis relax, the angle opens to about ${defecation}° (measured), the pelvic floor descends, and abdominal pressure (straining against a closed glottis, the Valsalva manoeuvre) with the rectum's own contraction pushes stool out. Squatting opens the angle further.` },
      { at: T.dys, name: 'Dyssynergic defecation', frame: side,
        text: `In dyssynergia the puborectalis and the external sphincter contract instead of relaxing while the person strains, so the angle does not open: it stays as at rest or narrows (drawn here at ${dys}°; Eur J Radiol Open 2014). Stool passes with difficulty or incompletely, a common cause of chronic constipation; it is treated by biofeedback, retraining the muscles to relax.` },
      { at: T.back, name: 'Back to rest', frame: side,
        text: `The voluntary muscles return to their resting tone and the angle to about ${rest}°. The three together (the internal sphincter, the external sphincter and the puborectalis), with rectal sensation, keep continence; damage to them or to the pudendal nerve, often in childbirth, can cause faecal incontinence.` },
    ],
    tracks: [
      { kind: 'rigid', parts: ['Rectum (side view)'], pivot: [jx, jy, 0], turn: [0, 0, span * deg], curve: angle.map((a) => (rest - a) / span) },
      { kind: 'keys', part: 'Puborectalis sling (side view)', glow: 0.4, keys: tint(true, true) },
      { kind: 'keys', part: 'Puborectalis (sling, drawn)', glow: 0.4, keys: tint(true, true) },
      { kind: 'keys', part: 'External anal sphincter', glow: 0.3, keys: tint(true, true) },
      { kind: 'keys', part: 'Internal anal sphincter', keys: [{ at: 0, color: [0.55, 0.7, 1], tint: 0 }, { at: T.defecate - 0.02, color: [0.55, 0.7, 1], tint: 0 }, { at: T.defecate + 0.05, color: [0.55, 0.7, 1], tint: 0.6 }, { at: T.back, color: [0.55, 0.7, 1], tint: 0.6 }, { at: T.back + 0.08, color: [0.55, 0.7, 1], tint: 0 }, { at: 1, color: [0.55, 0.7, 1], tint: 0 }] },
      { kind: 'readout', items: [{ label: 'Anorectal angle', unit: '°', values: angle, digits: 0 }],
        note: `Measured on MRI in ${113} healthy women: ${rest} ± 1° at rest, ${squeeze} ± 2° squeezing, ${defecation} ± 2° in defecation (mean ± SEM; Tirumanisetty et al. 2018). The dyssynergic value is drawn. Between the steps the angle is drawn changing smoothly.` },
    ] as Track[],
  };
}

export const scene: MicroScene = {
  key: 'analcanal', title: 'Anal canal: the pectinate line', view: [0.2, 0.05, 1], study: ['digestive'], build: analcanal, motion: continence(),
  names: ["Columnar lining (above the pectinate line)", "Anal columns and valves (pectinate line)", "Non-keratinised squamous lining (below the line)", "Perianal skin (keratinised, with hair)", "Internal anal sphincter", "External anal sphincter", "Puborectalis (sling, drawn)", "Internal venous plexus (internal haemorrhoids)", "Superior rectal vein (to the portal system)", "External venous plexus (external haemorrhoids)", "Inferior rectal vein (to the systemic veins)", "Lymph vessels (internal iliac above, superficial inguinal below)", "Nerves: visceral above, somatic below", "Anal canal (side view)", "Rectum (side view)", "Puborectalis sling (side view)", "Pubic symphysis (marker)"],
  of: (o) => o.system === 'digestive' && /^anal canal$/i.test(o.name),
  blurb: 'A schematic slice through the wall of the anal canal: columnar lining above the pectinate line and stratified squamous lining, then skin, below it; the internal (smooth) and external (skeletal) sphincters and the puborectalis sling (with the anorectal angle, the third part of continence); the two venous plexuses of internal and external haemorrhoids, draining to the portal and the systemic veins; lymph to the internal iliac and superficial inguinal nodes; visceral and somatic nerves.',
};
