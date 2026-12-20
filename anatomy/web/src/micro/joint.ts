import * as THREE from 'three';
import { blob, merge, V, tube, loop, plate, type MicroPart, type MicroScene, through, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * A synovial joint, as a slice. In millimetres, then enlarged by one factor. "reference": the usual value of anatomy
 * texts (see MEASUREMENTS.md for which were checked against a source).
 */
const J = {
  /** metres of the scene per millimetre: 8 times life size */
  U: 0.008,
  /** width of the bone ends drawn: a generic hinge joint, smaller than a knee (the lower end of the femur is 67 mm wide in women and 77 mm in men: Lonner et al. 2008, Clin Orthop Relat Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC2565021) */
  WIDTH: 50,
  /** articular cartilage. measured: Articular cartilage is hyaline cartilage and is 2 to 4 mm thick (Sophia Fox, Bedi & Rodeo 2009, Sports Health 1:461 (PMC3445147); https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=3445147&rettype=xml). The 1-2 mm figure for smaller joints was not checked */
  CARTILAGE: 2.5,
  /** fibrous capsule; ligament; tendon. measured: Patellar tendon (ultrasound, no tendinopathy): midpoint 3.6 +/- 0.7 mm, proximal 5.1 +/- 1.0 mm. Normal MCL attachment thickness: tibial 2.3 mm (1.3-3.2), femoral 4.3 mm (3.3-5.6). Hip capsule 4.4 +/- 0.4 mm (Nishida et al. 2021, J Clin Med (PMC8471213); Meyer et al. 2021, Arch Orthop Trauma Surg (PMC9596543) citing Lee 1996; Tsutsumi et al. 2020, J Anat 236:946 (PMC7163583); https://pmc.ncbi.nlm.nih.gov/articles/PMC8471213/) */
  CAPSULE: 2, LIGAMENT: 2.4, TENDON: 3.6,
  /** how thick the synovial membrane is drawn: about ten times thicker than life (it is under 0.1 mm) */
  MEMBRANE_DRAWN: 0.8,
  /** thickness of the slice drawn */
  SLICE: 6,
  /** normal synovial fluid: its look, white cells per µL and share of neutrophils. measured: the Merck Manual Professional table
   *  "Classification of Synovial Effusions", Normal column: "Clear", "<200/mcL", "< 25" % (opened;
   *  https://www.merckmanuals.com/professional/multimedia/table/classification-of-synovial-effusions); viscosity high
   *  (Wikipedia, Template:Synovial fluid analysis, as in crystals.ts). The same values as the fluid table of the crystals scene */
  FLUID_NORMAL: { look: 'clear', viscosity: 'high', wbcBelow: 200, pmnBelow: 25 },
};

/**
 * Osteoarthritis and rheumatoid arthritis, drawn on the same joint as states of the motion. The shapes are drawn; the facts
 * in the captions come from the sources named here.
 *   OpenStax A&P 2e 9.4 (https://openstax.org/books/anatomy-and-physiology-2e/pages/9-4-synovial-joints): "The most common
 *   type of arthritis is osteoarthritis, which is associated with aging"; "The bone tissue underlying the damaged articular
 *   cartilage also responds by thickening"; "The joint responds by increasing production of the lubricating synovial fluid";
 *   "In rheumatoid arthritis, the joint capsule and synovial membrane become inflamed"; "the articular cartilage is severely
 *   damaged or destroyed"; "The most commonly involved joints are the hands, feet, and cervical spine, with corresponding
 *   joints on both sides of the body usually affected"; RA "is also associated with lung fibrosis, vasculitis".
 *   Chen et al. 2017, Osteoarthritis: toward a comprehensive understanding of pathological mechanism, Bone Res 5:16044
 *   (PMC5240031): "progressive loss and destruction of articular cartilage, thickening of the subchondral bone, formation of
 *   osteophytes, variable degrees of inflammation of the synovium"; "radiographic joint space narrowing"; "fibrillation of
 *   the cartilage surface".
 *   Guo et al. 2018, Rheumatoid arthritis: pathological mechanisms and modern pharmacologic therapies, Bone Res 6:15
 *   (PMC5920070): "In RA, the dysfunction of FLS leads to hyperplastic synovium"; "The hyperplastic synovium causes major
 *   damage to the cartilage in RA through directed adhesion and invasion"; "Bone loss is a pathological hallmark of RA";
 *   "IL-6 can stimulate pannus formation"; HLA-DR4 among the "shared epitopes"; "symmetrical joint involvement".
 */
const ARTH = {
  /** the share of people with rheumatoid arthritis who carry anti-citrullinated protein antibodies, and how specific they are. measured: "ACPAs can be detected in approximately 67% of RA patients", "its high specificity (>97%)" (Guo et al. 2018, above) */
  ACPA_SENSITIVITY_PCT: 67, ACPA_SPECIFICITY_PCT: 97,
  /** prevalence of rheumatoid arthritis. measured: "ranged from 0.5% to 1% of the population" (Guo et al. 2018, above; figure reported in 2002) */
  RA_PREVALENCE_PCT: [0.5, 1] as [number, number],
  /** prevalence of osteoarthritis. measured: "affecting more than 25% of the population over 18 years-old" (Chen et al. 2017, above) */
  OA_PREVALENCE_PCT: 25,
  /** how much of the articular cartilage is drawn left in osteoarthritis, and the width of the bare, bone-on-bone patch at the middle (mm). Drawn */
  OA_CART_LEFT_DRAWN: 0.35, OA_BARE_HALF_DRAWN: 7,
  /** how far the inflamed synovium is drawn reaching into the cavity, and the pannus over the cartilage (mm). Drawn */
  SYNOVITIS_DRAWN: 2.4, PANNUS_DRAWN: 0.8,
};

function joint() {
  const { U } = J, h = J.SLICE / 2;
  type P = [number, number];
  const poly = (p: P[], z0 = -h, z1 = h) => plate(p.map(([x, y]) => new THREE.Vector2(x, y)), z0, z1), mir = (p: P[]) => p.map(([x, y]) => [-x, y] as P).reverse();
  const upper: P[] = [[-12, 60], [12, 60], [14, 35], [24, 18], [25, 6], [18, -2], [0, -5], [-18, -2], [-25, 6], [-24, 18], [-14, 35]];
  const lower: P[] = [[-26, -11], [-10, -12.5], [0, -11], [10, -12.5], [26, -11], [25, -25], [15, -45], [12, -70], [-12, -70], [-15, -45], [-25, -25]];
  const c = J.CARTILAGE, cartU: P[] = [[25.6, 6.4], [19.4, -2 - c * 0.9], [0, -5 - c], [-19.4, -2 - c * 0.9], [-25.6, 6.4], [-25, 6], [-18, -2], [0, -5], [18, -2], [25, 6]];
  const cartL: P[] = [[-26, -11 + c], [-10, -12.5 + c], [0, -11 + c], [10, -12.5 + c], [26, -11 + c], [26, -11], [10, -12.5], [0, -11], [-10, -12.5], [-26, -11]];
  const fluid: P[] = [[-27, 8], [-25.6, 6.4], [-19.4, -2 - c * 0.9], [0, -5 - c], [19.4, -2 - c * 0.9], [25.6, 6.4], [27, 8], [28.5, 0], [27.5, -8], [26, -11 + c], [10, -12.5 + c], [0, -11 + c], [-10, -12.5 + c], [-26, -11 + c], [-27.5, -8], [-28.5, 0]];
  const m = J.MEMBRANE_DRAWN, memL: P[] = [[-27, 8], [-28.5, 0], [-27.5, -8], [-26, -11 + c], [-26.4, -11.4 + c - m], [-27.5 - m, -8.3], [-28.5 - m, 0], [-27 - m * 0.6, 8.6]];
  const k = J.CAPSULE, capL: P[] = [[-25, 17], [-27 - m * 0.6, 8.6], [-28.5 - m, 0], [-27.5 - m, -8.3], [-26, -18], [-26 - k, -18.5], [-27.5 - m - k, -8.5], [-28.5 - m - k, 0], [-27 - m - k, 9], [-25 - k * 0.8, 18]];
  const g = J.LIGAMENT, lig: P[] = [[25.3, 26], [28.5 + m + k, 10], [29.6 + m + k, 0], [28.6 + m + k, -10], [26.4, -32], [26.4 + g, -32.6], [28.6 + m + k + g, -10], [29.6 + m + k + g, 0], [28.5 + m + k + g, 10], [25.3 + g, 27]];
  const bone = merge([poly(upper), poly(lower)]), line = poly([[-23.4, 20.6], [23.4, 20.6], [23.6, 19.6], [-23.6, 19.6]], h, h + 0.15);
  const tendon = tube([V(-23, 46, 0), V(-30, 28, 0), V(-36, 8, 0), V(-36.5, -8, 0), V(-32, -22, 0), V(-24.5, -34, 0)], J.TENDON / 2, 10, 6), muscle = blob(8, 17, 4.5, -20, 60, 0, 16);

  const mid = -5, lift = 1.2, fin = (gm: THREE.BufferGeometry) => gm.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = h) => new THREE.Vector3(x * U, (y - mid) * U + lift, z * U);
  const mm = (v: number) => `${v} mm`;
  const parts: MicroPart[] = [
    { id: 'micro-jt-bone', name: 'Bone ends', kind: `${mm(J.WIDTH)} across`, cls: 'bone', color: [0.6, 0.57, 0.48], geometry: fin(bone), label: at(6, 40),
      clue: 'The two parts that meet at the joint: each widens at its end to spread the load.',
      description: 'The ends (epiphyses) of the two bones. Each is spongy bone under a thin shell of compact bone, widened to spread the load. A long bone grows in length at its growth plates and in width under its periosteum.' },
    { id: 'micro-jt-cart', name: 'Articular cartilage', kind: `${mm(c)} thick`, cls: 'organ', color: [0.4, 0.52, 0.62], geometry: fin(merge([poly(cartU), poly(cartL)])), label: at(12, -4.2 - c * 0.5),
      clue: 'A smooth, glassy layer capping each bone end where it meets the other. It has no blood vessels or nerves, so it is fed by the joint fluid and heals poorly when worn.',
      description: 'Hyaline cartilage covering each bone end: a smooth, slippery, shock-absorbing surface. Its matrix is type II collagen and proteoglycans that hold water; its cells (chondrocytes) are few. It has no blood vessels, nerves or lymphatics, is fed by diffusion from the synovial fluid, and repairs poorly. Wearing it away is osteoarthritis.' },
    { id: 'micro-jt-fluid', name: 'Synovial fluid', kind: `fills the joint cavity · normal: ${J.FLUID_NORMAL.look}, ${J.FLUID_NORMAL.viscosity} viscosity, < ${J.FLUID_NORMAL.wbcBelow} white cells/µL`, cls: 'organ', color: [0.75, 0.65, 0.25], geometry: fin(poly(fluid, -h * 0.7, h * 0.7)), label: at(-27.6, 0, h * 0.7),
      clue: 'A slippery film, like raw egg white, in the cavity of the joint: it lubricates the moving surfaces and feeds the cartilage.',
      description: `A small amount of viscous fluid (a filtrate of plasma with hyaluronic acid added) filling the joint cavity. It lubricates the cartilage and carries its nutrients and wastes. A cavity with this fluid is what defines a synovial joint, the freely movable kind (as against fibrous joints, such as the sutures of the skull, and cartilaginous ones, such as the discs of the spine). Normal fluid drawn with a needle is ${J.FLUID_NORMAL.look} and of ${J.FLUID_NORMAL.viscosity} viscosity (stringy, from its hyaluronan), with fewer than ${J.FLUID_NORMAL.wbcBelow} white cells per µL, under ${J.FLUID_NORMAL.pmnBelow} % of them neutrophils (Merck); inflamed, infected or bloody fluid differs, as the table of the crystals scene shows.` },
    { id: 'micro-jt-membrane', name: 'Synovial membrane', kind: 'drawn ten times too thick', cls: 'organ', color: [0.75, 0.35, 0.35], geometry: fin(merge([poly(memL), poly(mir(memL))])), label: at(28.9, 3),
      clue: 'The thin lining of the inside of the capsule, everywhere except over the cartilage. It makes the joint fluid.',
      description: 'The inner lining of the capsule: it covers every surface inside the joint except the cartilage, and secretes the synovial fluid. It is thin (under a tenth of a millimetre) and rich in blood vessels. Its inflammation is the heart of rheumatoid arthritis, an autoimmune disease.' },
    { id: 'micro-jt-capsule', name: 'Fibrous capsule', kind: `${mm(k)} thick`, cls: 'organ', color: [0.55, 0.45, 0.4], geometry: fin(merge([poly(capL), poly(mir(capL))])), label: at(-30.2, 6),
      clue: 'A sleeve of dense connective tissue enclosing the joint, attached to both bones and continuous with their periosteum.',
      description: 'A sleeve of dense connective tissue joined to the periosteum of both bones. It holds the joint together and has nerve endings that sense position and pain.' },
    { id: 'micro-jt-ligament', name: 'Ligament', kind: `bone to bone · ${mm(g)}`, cls: 'ligament', color: [0.7, 0.62, 0.45], geometry: fin(poly(lig)), label: at(32.8, -6),
      clue: 'A band of dense, parallel collagen fibres joining bone to bone. It limits how far the joint can move; over-stretching it is a sprain.',
      description: 'A band of dense regular connective tissue (mostly type I collagen) joining bone to bone. Ligaments guide and limit movement. They have little blood supply and heal slowly; a stretched or torn one is a sprain.' },
    { id: 'micro-jt-tendon', name: 'Tendon', kind: `muscle to bone · ${mm(J.TENDON)}`, cls: 'tendon', color: [0.75, 0.7, 0.55], geometry: fin(tendon), label: at(-36.5, -4, J.TENDON / 2),
      clue: 'A cord of dense, parallel collagen fibres joining muscle to bone. It crosses the joint, so that when the muscle shortens the far bone moves.',
      description: 'A cord of dense regular connective tissue joining a muscle to a bone. The muscle\'s origin is on the bone that stays still and its insertion on the one that moves; the tendon crosses the joint and the bones act as levers. Injury to a muscle or tendon is a strain.' },
    { id: 'micro-jt-muscle', name: 'Muscle', kind: 'moves the joint', cls: 'muscle', color: [0.6, 0.2, 0.18], geometry: fin(muscle), label: at(-18, 64, 4.5),
      clue: 'It can only pull. A joint is therefore worked by opposing pairs: one bends it while the other relaxes.',
      description: 'Skeletal muscle can only pull, so joints are moved by antagonistic pairs: flexor and extensor (biceps and triceps at the elbow). Muscles that help the prime mover are synergists.' },
    { id: 'micro-jt-line', name: 'Epiphyseal line', kind: 'where the growth plate was', cls: 'organ', color: [0.35, 0.3, 0.28], geometry: fin(line), label: at(-14, 20.1, h + 0.15),
      clue: 'A thin line across the bone near its end: the trace of the plate of cartilage where the bone grew in length, which turned to bone when growth stopped.',
      description: 'In a growing bone there is a plate of hyaline cartilage here: the growth (epiphyseal) plate. Its cartilage cells divide, enlarge and are replaced by bone (endochondral ossification), lengthening the shaft. Growth hormone drives it; sex hormones at puberty first speed it, then close it. What remains is this line.' },
  ];
  // ---- osteoarthritis and rheumatoid arthritis: built in place, shown by the motion (hidden at rest)
  const t = c * ARTH.OA_CART_LEFT_DRAWN, b = ARTH.OA_BARE_HALF_DRAWN;
  const wornU: P[] = [[25.6, 6.4], [25, 6], [18, -2], [b, -4.4], [b, -4.4 - t], [18, -2 - t * 0.9], [25.4, 6.2 - t * 0.6]];
  const wornL: P[] = [[26, -11], [26, -11 + t], [10, -12.5 + t], [b, -12.2 + t], [b, -12.2], [10, -12.5]];
  const spurU: P[] = [[24.2, 16], [25, 6], [25.6, 6.4], [28.2, 3.4], [27.4, 7.8], [25.8, 13]];
  const spurL: P[] = [[26, -11], [28.6, -8.6], [27.8, -12.8], [25.6, -22]];
  const sclU: P[] = [[18, -2], [b, -4.4], [-b, -4.4], [-18, -2], [-18.6, 0.8], [0, -2.2], [18.6, 0.8]];
  const sclL: P[] = [[10, -12.5], [0, -11], [-10, -12.5], [-10.4, -15.5], [0, -14], [10.4, -15.5]];
  const s2 = ARTH.SYNOVITIS_DRAWN, synov: P[] = [[-27, 8], [-28.5, 0], [-27.5, -8], [-26, -11 + c], [-26 + s2 * 0.4, -9.4], [-27.5 + s2, -6], [-28.4 + s2 * 0.7, -3], [-27.6 + s2, 0], [-28.4 + s2 * 0.7, 3], [-27.4 + s2 * 0.9, 5.6]];
  const pn = ARTH.PANNUS_DRAWN, pannusU: P[] = [[-26.4, 7.4], [-25.6, 6.4], [-22.5, 2.2], [-19.4, -2 - c * 0.9], [-19.8, -2 - c * 0.9 - pn], [-23, 1.4 - pn * 0.6], [-26, 5.8 - pn]];
  const pannusL: P[] = [[-26.8, -9.2], [-26, -11 + c], [-18, -11.75 + c], [-18, -11.75 + c + pn], [-25.8, -11 + c + pn]];
  const eroU: P[] = [[-25.3, 7.6], [-22.8, 8.6], [-22.4, 11], [-24.9, 12.6]], eroL: P[] = [[-26.2, -13.2], [-23.2, -14], [-23, -16.6], [-25.8, -17.4]];
  const face = (p: P[]) => poly(p, h, h + 0.2), both = (p: P[], f = (q: P[]) => poly(q)) => merge([f(p), f(mir(p))]);
  const oa: MicroPart[] = [
    { id: 'micro-jt-oa-cart', name: 'Worn cartilage (osteoarthritis)', kind: 'thinned and fibrillated; bare bone in the middle', cls: 'organ', color: [0.62, 0.6, 0.48], geometry: fin(merge([both(wornU), both(wornL)])), label: at(15, -3.5 - t),
      clue: 'In the commonest joint disease, linked to age and wear, this smooth cap frays, thins and is lost where the load is greatest, until bone meets bone.',
      description: 'Osteoarthritis begins in the articular cartilage: its surface frays (fibrillation), then it thins and is lost, first where the load is greatest, until bone rubs on bone. On an X-ray the cartilage does not show, so its loss is seen as the joint space narrowing. Cartilage has no blood supply and few cells, so it does not regrow. Drawn: how much is left and the bare patch in the middle.' },
    { id: 'micro-jt-oa-spur', name: 'Osteophytes', kind: 'bony spurs at the joint margins', cls: 'bone', color: [0.66, 0.6, 0.48], geometry: fin(merge([both(spurU), both(spurL)])), label: at(27.8, 5),
      clue: 'New bone grown out as lips and spurs at the edges of a worn joint: on the finger end joints they can be felt as hard knobs.',
      description: 'Bony outgrowths at the margins of the joint, where cartilage at the edge turns to bone: a hallmark of osteoarthritis on an X-ray, with joint space narrowing and subchondral sclerosis. They limit movement and can press on nearby nerves (in the spine). Their shapes here are drawn.' },
    { id: 'micro-jt-oa-scl', name: 'Subchondral sclerosis', kind: 'thickened bone under the cartilage', cls: 'bone', color: [0.85, 0.74, 0.45], geometry: fin(merge([face(sclU), face(sclL)])), label: at(-9, -3.4, h + 0.2),
      clue: 'Where the cartilage above it is lost, the bone just beneath responds by growing denser and thicker, and shows whiter on an X-ray.',
      description: 'As the cartilage thins, the bone underlying it responds by thickening (OpenStax 9.4): the subchondral bone grows dense and white on an X-ray (sclerosis), and small cysts can form in it. Drawn on the cut face, as a band, in a deeper ivory than the rest of the bone so that it shows (on an X-ray it is whiter).' },
  ];
  const ra: MicroPart[] = [
    { id: 'micro-jt-ra-syn', name: 'Inflamed synovium (synovitis)', kind: 'thickened, folded and full of immune cells', cls: 'organ', color: [0.82, 0.22, 0.22], geometry: fin(merge([poly(synov, -h, h + 0.2), poly(mir(synov), -h, h + 0.2)])), label: at(-26.8, -2, h + 0.2),
      clue: 'In an autoimmune joint disease this thin lining swells into thick, folded, inflamed tissue, crowded with lymphocytes and new vessels: the joint is warm, swollen and stiff.',
      description: 'Rheumatoid arthritis starts in the synovial membrane: an autoimmune inflammation in which T cells, B cells (making rheumatoid factor and anti-citrullinated protein antibodies), macrophages and the lining cells themselves (fibroblast-like synoviocytes) multiply, so the thin lining becomes thick, folded and full of new vessels (hyperplastic synovium). It makes more, and inflamed, joint fluid: the joint is swollen, warm and stiff. Its thickness here is drawn.' },
    { id: 'micro-jt-ra-pannus', name: 'Pannus', kind: 'inflamed synovium growing over the cartilage', cls: 'organ', color: [0.7, 0.16, 0.2], geometry: fin(merge([both(pannusU, (q) => poly(q, -h, h + 0.25)), both(pannusL, (q) => poly(q, -h, h + 0.25))])), label: at(-21.5, 0.8, h + 0.25),
      clue: 'A sheet of inflamed lining tissue that creeps from the edge of the joint over the cartilage, digesting it as it goes.',
      description: 'The inflamed synovium grows as a sheet of granulation-like tissue (pannus) from the margins over the articular cartilage, which it invades and digests with enzymes (matrix metalloproteinases) and inflammatory signals (TNF-alpha, IL-1, IL-6), so that the cartilage is destroyed from its edges and surface. Its extent here is drawn.' },
    { id: 'micro-jt-ra-ero', name: 'Marginal erosions', kind: 'bone eaten away at the bare areas', cls: 'organ', color: [0.3, 0.1, 0.12], geometry: fin(merge([both(eroU, face), both(eroL, face)])), label: at(-23.6, 10.4, h + 0.2),
      clue: 'Pits eaten into the bone at the edge of the joint, inside the capsule where no cartilage covers it: a sign on X-ray of the autoimmune kind of arthritis.',
      description: 'Erosions of the bone at the bare areas: the strip of bone inside the capsule but not covered by cartilage, where the pannus meets bone directly. Osteoclasts, called up by RANKL from the inflamed synovium, resorb it. Bone loss is a hallmark of RA: these local erosions, thinning of the bone round the joint, and loss through the whole skeleton. Drawn on the cut face.' },
  ];
  parts.push(...oa, ...ra);
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size in every direction, except the synovial membrane. A slice ${J.SLICE} mm thick through a hinge joint ${J.WIDTH} mm across, with cartilage ${c} mm thick.`,
    'Not to scale: the synovial membrane is drawn about ten times too thick; in life it is thinner than a sheet of paper.',
    'Simplified: a generic joint, not a particular one; the menisci, fat pads and bursae that some joints have are not drawn.',
    'Osteoarthritis and rheumatoid arthritis are built in place on the same joint and shown by the motion in turn: the shapes and extent of the worn cartilage, osteophytes, sclerosis, synovitis, pannus and erosions are drawn, and the bones are not drawn moving closer as the cartilage is lost.',
  ];
  return { parts, facts };
}

/**
 * One bend and straightening, as motion. A diagram: the order of events is right; the movement is drawn as a plain
 * hinge, its size and its timing are chosen. In millimetres, as the scene is.
 */
const BEND = {
  /** how far the lower bone is drawn turning, radians (about 17 degrees), and the point it turns about (mm). Drawn: a real joint of this kind rolls and glides as well as turning */
  ANGLE_DRAWN: 0.3, HINGE_DRAWN: [0, 8] as [number, number],
  /** how much the muscle is drawn shortening. Drawn */
  SHORTENING_DRAWN: 0.08,
  /** how long the movement is taken to last, s, and the seconds the whole sequence (the bend, then the two diseases) plays in. A choice */
  SECONDS_CHOSEN: 2, SHOWN: 34,
  /** the share of the sequence the bend takes; the two diseases share the rest. Chosen */
  BEND_SHARE: 0.36,
  /** where each disease is shown from (share of the sequence). Chosen */
  OA_AT: 0.4, RA_AT: 0.68,
  /** the stretch of life the whole sequence is said to stand for: years, as each disease develops over years. Chosen for the statement of time scale (as fracture.ts does), not a measured course */
  YEARS_DRAWN: 10,
};
/** One bend and straightening; then the same joint with osteoarthritis, then with rheumatoid arthritis. */
function bending(): Motion {
  const h = J.SLICE / 2, [px, py] = BEND.HINGE_DRAWN, a = -BEND.ANGLE_DRAWN, s = BEND.SHORTENING_DRAWN, f = BEND.BEND_SHARE / 0.94, oa = BEND.OA_AT, ra = BEND.RA_AT;
  const T = (x: number) => x * f;   // the bend's own times, squeezed into its share
  // how far it is bent, 0 to 1, over the cycle: at rest, bending, held, straightening; then still
  const bent = through([[0, 0], [T(0.14), 0], [T(0.5), 1], [T(0.66), 1], [T(0.94), 0], [1, 0]], 256);
  const turn = (part: string, y0: number, y1: number): Track => ({ kind: 'keys', part, within: [[-45, y0, -h - 2], [45, y1, h + 2]], pivot: [px, py, 0], keys: [{ at: 0, rot: [0, 0, 0] }, { at: T(0.14), rot: [0, 0, 0] }, { at: T(0.5), rot: [0, 0, a] }, { at: T(0.66), rot: [0, 0, a] }, { at: T(0.94), rot: [0, 0, 0] }, { at: 1, rot: [0, 0, 0] }] });
  // what crosses the joint is bent: nothing above the hinge moves, everything below the joint line turns with the lower bone
  const bend = (part: string): Track => ({ kind: 'deform', part, mode: 'bend', origin: [px, py, 0], dir: [0, 0, 1], axis: [0, -1, 0], length: 16.5, grow: true, curve: bent, amount: a });
  const c: Vec3 = [1, 0.45, 0.25];
  // a part of one of the diseases: hidden, then shown from `from` until `to` (to the end of the sequence when `to` is 1)
  const on = (part: string, from: number, to: number): Track => ({ kind: 'keys', part, keys: [{ at: 0, show: false, ease: 'step' }, { at: from, show: true, ease: 'step' }, ...(to < 1 ? [{ at: to, show: false, ease: 'step' as const }] : [])] });
  const A = ARTH;
  return {
    kind: 'schematic', seconds: BEND.YEARS_DRAWN * 365.25 * 86400, shown: BEND.SHOWN, loop: true, uneven: true, span: 'One bend, then the same joint with osteoarthritis and with rheumatoid arthritis',
    scale: `Not to one time scale: the bend is a chosen movement of about ${BEND.SECONDS_CHOSEN} s, slowed down; each disease develops over months to years and is shown as a still state, not as it grows.`,
    units: { per: J.U, origin: [0, 1.2 + 5 * J.U, 0] },
    note: `A diagram of a joint being bent: a muscle shortens, its tendon pulls, and the lower bone turns ${Math.round((BEND.ANGLE_DRAWN * 180) / Math.PI)}° while the capsule, the ligament and the fluid follow. The movement is drawn as a plain hinge about one fixed point; a real joint of this shape rolls and glides as it turns. The angle, the timing and how far the muscle shortens (${Math.round(s * 100)}%) are chosen, not measured, and the muscle that straightens the joint again is not drawn. Then the same joint is shown with osteoarthritis and with rheumatoid arthritis: what each changes is from OpenStax 9.4 and two reviews (Chen et al. 2017; Guo et al. 2018); the shapes are drawn.`,
    phases: [
      { at: 0, name: 'At rest',
        text: 'The two bone ends do not touch: each is capped with smooth articular cartilage, and between the caps is a film of synovial fluid, made by the synovial membrane that lines the capsule. The cartilage has no blood vessels and is fed by this fluid.' },
      { at: T(0.14), name: 'The muscle contracts and its tendon pulls', look: ['Muscle', 'Tendon'],
        text: 'A muscle can only pull. As it shortens, its tendon (dense collagen, muscle to bone) carries the pull across the joint to the bone beyond, where it is attached. The bone is a lever and the joint its fulcrum.' },
      { at: T(0.3), name: 'The bone turns on a film of fluid', look: ['Articular cartilage', 'Synovial fluid'],
        text: 'The lower bone swings round. Cartilage slides on cartilage with almost no friction, because the fluid between them, thick with hyaluronic acid and lubricin, keeps the surfaces apart, and the cartilage itself, mostly water held in a mesh of collagen and proteoglycan, spreads the load.' },
      { at: T(0.5), name: 'Ligament and capsule check the movement', look: ['Ligament', 'Fibrous capsule'],
        text: 'On the side that opens, the ligament (dense collagen, bone to bone) and the fibrous capsule are pulled taut and stop the joint going further or in the wrong direction. Stretch receptors in them and in the muscle and tendon report the position of the joint to the nervous system (proprioception).' },
      { at: T(0.66), name: 'Straightening',
        text: 'The muscle relaxes. A muscle cannot push the bone back: the opposing muscle on the other side of the joint (its antagonist, not drawn) pulls it straight again. Muscles work across joints in such opposing pairs.' },
      { at: oa, name: 'Osteoarthritis: the cartilage wears away', look: ['Worn cartilage (osteoarthritis)'],
        text: `The commonest arthritis, linked to age (more than ${A.OA_PREVALENCE_PCT} % of adults by one review), to load and to old injury. It starts in the cartilage, not the lining: the surface frays (fibrillation), thins and is lost where the load is greatest, until bone meets bone. On an X-ray this is joint space narrowing. It is "wear and tear" with some inflammation, not an autoimmune disease.` },
      { at: oa + 0.13, name: 'Osteoarthritis: the bone responds', look: ['Osteophytes', 'Subchondral sclerosis'],
        text: 'The bone under the lost cartilage thickens and grows dense (subchondral sclerosis), small cysts can form in it, and new bone grows out at the margins as spurs (osteophytes). The joint makes more fluid. Typically the weight-bearing hips and knees, the spine, the finger end joints (Heberden\'s nodes) and middle joints (Bouchard\'s nodes) and the base of the thumb, often one side more than the other; the pain is worse with use and eases with rest, and stiffness after rest is brief. No blood test marks it: the inflammatory markers are normal and the joint fluid is not inflammatory.' },
      { at: ra, name: 'Rheumatoid arthritis: the synovium inflames', look: ['Inflamed synovium (synovitis)', 'Synovial fluid'],
        text: `An autoimmune disease, in ${A.RA_PREVALENCE_PCT[0]}–${A.RA_PREVALENCE_PCT[1]} % of people, more often women, linked to HLA-DR4 (the "shared epitope"). It starts in the synovial membrane, not the cartilage: T cells, B cells and macrophages fill it, its lining cells multiply, and it swells into thick, folded tissue that pours out inflamed fluid. The joints are swollen, warm and stiff, worst in the morning and for long; the patient may feel unwell, with fatigue.` },
      { at: ra + 0.12, name: 'Rheumatoid arthritis: pannus and erosions', look: ['Pannus', 'Marginal erosions'],
        text: 'The inflamed synovium grows over the cartilage as pannus and digests it from the edges, and osteoclasts eat into the bone at the bare areas inside the capsule: marginal erosions, with thinning of the bone round the joint. Typically the small joints of the hands (the knuckles and the middle finger joints, sparing the end joints), the wrists, the feet and the cervical spine, the same joints on both sides. Untreated it deforms the joints; it can also scar the lungs and inflame vessels.' },
      { at: ra + 0.22, name: 'Telling them apart: the tests', look: ['Inflamed synovium (synovitis)', 'Marginal erosions'],
        text: `In rheumatoid arthritis the blood shows inflammation (a raised ESR and CRP) and autoantibodies: rheumatoid factor, an IgM against the patient's own IgG, and anti-citrullinated protein antibodies (anti-CCP), found in about ${A.ACPA_SENSITIVITY_PCT} % of patients and, at over ${A.ACPA_SPECIFICITY_PCT} % specificity, rarely in anyone else. The X-ray shows marginal erosions, thinning of the bone round the joint, and uniform (not uneven) narrowing. It is treated early with disease-modifying drugs (methotrexate, then biologics against TNF-alpha or IL-6, or JAK inhibitors) to stop the damage. In osteoarthritis the blood is normal, the X-ray shows uneven narrowing, sclerosis and osteophytes, and treatment is exercise, weight loss, pain relief and in the end a joint replacement.` },
    ],
    tracks: [
      turn('Bone ends', -80, -9), turn('Articular cartilage', -20, -8),
      bend('Synovial fluid'), bend('Synovial membrane'), bend('Fibrous capsule'), bend('Ligament'), bend('Tendon'),
      { kind: 'keys', part: 'Muscle', pivot: [-20, 77, 0], keys: [{ at: 0, scale: 1, color: c, tint: 0 }, { at: T(0.14), scale: 1, color: c, tint: 0 }, { at: T(0.3), color: c, tint: 0.6 }, { at: T(0.5), scale: [1 / Math.sqrt(1 - s), 1 - s, 1 / Math.sqrt(1 - s)] }, { at: T(0.66), scale: [1 / Math.sqrt(1 - s), 1 - s, 1 / Math.sqrt(1 - s)], color: c, tint: 0.6 }, { at: T(0.8), color: c, tint: 0 }, { at: T(0.94), scale: 1 }, { at: 1, scale: 1, color: c, tint: 0 }] },
      // the normal cartilage gives way to the worn cartilage while osteoarthritis is shown
      { kind: 'keys', part: 'Articular cartilage', keys: [{ at: oa, show: true, ease: 'step' }, { at: oa + 0.02, show: false, ease: 'step' }, { at: ra, show: false, ease: 'step' }, { at: ra + 0.02, show: true, ease: 'step' }] },
      // the fluid turns cloudy with inflammation in rheumatoid arthritis
      { kind: 'keys', part: 'Synovial fluid', keys: [{ at: 0, color: [0.92, 0.86, 0.7], tint: 0 }, { at: ra, tint: 0 }, { at: ra + 0.04, tint: 0.7 }, { at: 0.98, tint: 0.7 }, { at: 1, tint: 0 }] },
      on('Worn cartilage (osteoarthritis)', oa, ra), on('Osteophytes', oa + 0.1, ra), on('Subchondral sclerosis', oa + 0.1, ra),
      on('Inflamed synovium (synovitis)', ra, 1), on('Pannus', ra + 0.1, 1), on('Marginal erosions', ra + 0.1, 1),
    ],
  };
}

export const scene: MicroScene = {
  key: 'joint', title: 'Synovial joint', view: [0.15, 0.1, 1], study: ['skeletal', 'muscular'], organ: ['Knee joint'], build: joint, motion: bending(),
  names: ["Bone ends", "Articular cartilage", "Synovial fluid", "Synovial membrane", "Fibrous capsule", "Ligament", "Tendon", "Muscle", "Epiphyseal line", "Worn cartilage (osteoarthritis)", "Osteophytes", "Subchondral sclerosis", "Inflamed synovium (synovitis)", "Pannus", "Marginal erosions"],
  of: (o) => /meniscotibial|cruciate|collateral ligament|articular/i.test(o.name) && !/articular disc|articularis/i.test(o.name),
  blurb: 'A slice through a movable joint: bone ends capped with cartilage, the fluid-filled cavity and its lining, the capsule, a ligament, and a tendon crossing from its muscle. Its motion bends it, then shows the same joint with osteoarthritis (worn cartilage, osteophytes, subchondral sclerosis) and with rheumatoid arthritis (synovitis, pannus, marginal erosions).',
};
