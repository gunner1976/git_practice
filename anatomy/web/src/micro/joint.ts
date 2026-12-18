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
    { id: 'micro-jt-fluid', name: 'Synovial fluid', kind: 'fills the joint cavity', cls: 'organ', color: [0.75, 0.65, 0.25], geometry: fin(poly(fluid, -h * 0.7, h * 0.7)), label: at(-27.6, 0, h * 0.7),
      clue: 'A slippery film, like raw egg white, in the cavity of the joint: it lubricates the moving surfaces and feeds the cartilage.',
      description: 'A small amount of viscous fluid (a filtrate of plasma with hyaluronic acid added) filling the joint cavity. It lubricates the cartilage and carries its nutrients and wastes. A cavity with this fluid is what defines a synovial joint, the freely movable kind (as against fibrous joints, such as the sutures of the skull, and cartilaginous ones, such as the discs of the spine).' },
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
  const facts = [
    `Scale: ${Math.round(U * 1000)} times life size in every direction, except the synovial membrane. A slice ${J.SLICE} mm thick through a hinge joint ${J.WIDTH} mm across, with cartilage ${c} mm thick.`,
    'Not to scale: the synovial membrane is drawn about ten times too thick; in life it is thinner than a sheet of paper.',
    'Simplified: a generic joint, not a particular one; the menisci, fat pads and bursae that some joints have are not drawn.',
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
  /** how long the movement is taken to last, s, and the seconds it plays in. A choice */
  SECONDS_CHOSEN: 2, SHOWN: 10,
};
function bending(): Motion {
  const h = J.SLICE / 2, [px, py] = BEND.HINGE_DRAWN, a = -BEND.ANGLE_DRAWN, s = BEND.SHORTENING_DRAWN;
  // how far it is bent, 0 to 1, over the cycle: at rest, bending, held, straightening
  const bent = through([[0, 0], [0.14, 0], [0.5, 1], [0.66, 1], [0.94, 0], [1, 0]], 128);
  const turn = (part: string, y0: number, y1: number): Track => ({ kind: 'keys', part, within: [[-45, y0, -h - 2], [45, y1, h + 2]], pivot: [px, py, 0], keys: [{ at: 0, rot: [0, 0, 0] }, { at: 0.14, rot: [0, 0, 0] }, { at: 0.5, rot: [0, 0, a] }, { at: 0.66, rot: [0, 0, a] }, { at: 0.94, rot: [0, 0, 0] }, { at: 1, rot: [0, 0, 0] }] });
  // what crosses the joint is bent: nothing above the hinge moves, everything below the joint line turns with the lower bone
  const bend = (part: string): Track => ({ kind: 'deform', part, mode: 'bend', origin: [px, py, 0], dir: [0, 0, 1], axis: [0, -1, 0], length: 16.5, grow: true, curve: bent, amount: a });
  const c: Vec3 = [1, 0.45, 0.25];
  return {
    kind: 'schematic', seconds: BEND.SECONDS_CHOSEN, shown: BEND.SHOWN, loop: true, span: 'One bend and straightening (a chosen, slow movement)',
    units: { per: J.U, origin: [0, 1.2 + 5 * J.U, 0] },
    note: `A diagram of a joint being bent: a muscle shortens, its tendon pulls, and the lower bone turns ${Math.round((BEND.ANGLE_DRAWN * 180) / Math.PI)}° while the capsule, the ligament and the fluid follow. The movement is drawn as a plain hinge about one fixed point; a real joint of this shape rolls and glides as it turns. The angle, the timing and how far the muscle shortens (${Math.round(s * 100)}%) are chosen, not measured, and the muscle that straightens the joint again is not drawn.`,
    phases: [
      { at: 0, name: 'At rest',
        text: 'The two bone ends do not touch: each is capped with smooth articular cartilage, and between the caps is a film of synovial fluid, made by the synovial membrane that lines the capsule. The cartilage has no blood vessels and is fed by this fluid.' },
      { at: 0.14, name: 'The muscle contracts and its tendon pulls', look: ['Muscle', 'Tendon'],
        text: 'A muscle can only pull. As it shortens, its tendon (dense collagen, muscle to bone) carries the pull across the joint to the bone beyond, where it is attached. The bone is a lever and the joint its fulcrum.' },
      { at: 0.3, name: 'The bone turns on a film of fluid', look: ['Articular cartilage', 'Synovial fluid'],
        text: 'The lower bone swings round. Cartilage slides on cartilage with almost no friction, because the fluid between them, thick with hyaluronic acid and lubricin, keeps the surfaces apart, and the cartilage itself, mostly water held in a mesh of collagen and proteoglycan, spreads the load.' },
      { at: 0.5, name: 'Ligament and capsule check the movement', look: ['Ligament', 'Fibrous capsule'],
        text: 'On the side that opens, the ligament (dense collagen, bone to bone) and the fibrous capsule are pulled taut and stop the joint going further or in the wrong direction. Stretch receptors in them and in the muscle and tendon report the position of the joint to the nervous system (proprioception).' },
      { at: 0.66, name: 'Straightening',
        text: 'The muscle relaxes. A muscle cannot push the bone back: the opposing muscle on the other side of the joint (its antagonist, not drawn) pulls it straight again. Muscles work across joints in such opposing pairs.' },
    ],
    tracks: [
      turn('Bone ends', -80, -9), turn('Articular cartilage', -20, -8),
      bend('Synovial fluid'), bend('Synovial membrane'), bend('Fibrous capsule'), bend('Ligament'), bend('Tendon'),
      { kind: 'keys', part: 'Muscle', pivot: [-20, 77, 0], keys: [{ at: 0, scale: 1, color: c, tint: 0 }, { at: 0.14, scale: 1, color: c, tint: 0 }, { at: 0.3, color: c, tint: 0.6 }, { at: 0.5, scale: [1 / Math.sqrt(1 - s), 1 - s, 1 / Math.sqrt(1 - s)] }, { at: 0.66, scale: [1 / Math.sqrt(1 - s), 1 - s, 1 / Math.sqrt(1 - s)], color: c, tint: 0.6 }, { at: 0.8, color: c, tint: 0 }, { at: 0.94, scale: 1 }, { at: 1, scale: 1, color: c, tint: 0 }] },
    ],
  };
}

export const scene: MicroScene = {
  key: 'joint', title: 'Synovial joint', view: [0.15, 0.1, 1], study: ['skeletal', 'muscular'], organ: ['Knee joint'], build: joint, motion: bending(),
  names: ["Bone ends", "Articular cartilage", "Synovial fluid", "Synovial membrane", "Fibrous capsule", "Ligament", "Tendon", "Muscle", "Epiphyseal line"],
  of: (o) => /meniscus|cruciate|collateral ligament|articular/i.test(o.name),
  blurb: 'A slice through a movable joint: bone ends capped with cartilage, the fluid-filled cavity and its lining, the capsule, a ligament, and a tendon crossing from its muscle.',
};
