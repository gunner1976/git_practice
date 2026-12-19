import * as THREE from 'three';
import { blob, merge, V, tube, rng, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * A resting B lymphocyte beside the plasma cell it becomes, both cut open: the textbook example of what a cell looks
 * like when its whole trade is making protein for export. In micrometres, then enlarged by one factor, so the two
 * cells keep their true sizes relative to each other. The antibodies and receptors on the surface are drawn far larger
 * than life and are marked so. "measured": checked against the source named; "reference": the usual value of
 * histology texts, not checked against a paper in this pass.
 */
const B = {
  /** metres of the scene per micrometre: 5000 times life size */
  U: 5e-3,
  /** the resting B cell, across. measured: small lymphocytes 6-9 µm (Histology Guide, blood smear MH 033hr, the same source the blood and white cell scenes use; https://histologyguide.com/slideview/MH-033hr-blood-smear/07-slide-1.html) */
  BCELL: 8,
  /** its nucleus, across. reference: a small lymphocyte is nearly filled by its nucleus, which leaves only a thin rim of cytoplasm (as the blood scene says): drawn at seven eighths of the cell */
  BNUCLEUS: 7,
  /** the plasma cell, long and across. reference: plasma cells are oval, about 14 by 10 µm, larger than the lymphocyte they come from (Junqueira, Basic Histology; the range given in texts is about 10 to 20 µm) */
  PLASMA: [14, 10] as [number, number],
  /** its nucleus, across, and how far off centre it sits. reference: an eccentric nucleus with its heterochromatin in coarse blocks against the envelope, the "clock face" or "cartwheel" of the texts */
  PNUCLEUS: 5.5, OFFSET: 3.4,
  /** the pale area beside the nucleus (the Golgi), across. reference: the perinuclear "hof" of the texts: the Golgi and the centrioles, pale because they hold no ribosomes */
  HOF: 3.4,
  /** a cistern of rough endoplasmic reticulum: how far apart two of its membranes lie, and the ribosome on it, across. measured: the rough ER cisternal space is about 20 to 60 nm wide and a ribosome is about 25 nm across (the ribosome scene measures the human ribosome from PDB 9SPI). Drawn at 0.25 µm apart with ribosomes of 0.1 µm: both several times too large, so that they can be seen */
  CISTERN_DRAWN: 0.25, RIBOSOME_DRAWN: 0.1,
  /** how much of the plasma cell is rough ER. reference: texts describe the cytoplasm as filled by it; drawn as 18 cisterns in concentric sheets, which is a drawing */
  CISTERNS_DRAWN: 18,
  /** how many antibody molecules a plasma cell secretes each second. measured: "a single plasma cell can secrete more than 1000 antibody molecules per second" (Janeway's Immunobiology; the figure usually quoted is 2,000 a second) */
  PER_SECOND: 2000,
  /** how long a plasma cell lives. reference: most die in a few days; long-lived plasma cells in the marrow persist for years, which is why vaccines protect for years */
  LIFE_DAYS: [3, 5] as [number, number],
  /** an antibody drawn, across. measured: a whole IgG antibody is 14.9 by 15.0 by 6.7 nm (the molecules of immune recognition scene, from PDB 1HZH), so 0.45 µm here is about thirty times too large */
  IGG_DRAWN: 0.45,
};

function plasmacell() {
  const { U } = B, rand = rng(97);
  const BX = -9, PX = 5;                                    // the B cell on the left, the plasma cell on the right
  /** a cell cut open: a sphere or an ellipsoid with a quarter taken out towards the viewer */
  const shell = (rx: number, ry: number, rz: number, x: number) => {
    // the quarter taken out faces the viewer, so the inside is seen when the scene opens
    return new THREE.SphereGeometry(1, 24, 16, Math.PI * 0.75, Math.PI * 1.5).scale(rx, ry, rz).translate(x, 0, 0);
  };
  const bcell = shell(B.BCELL / 2, B.BCELL / 2, B.BCELL / 2, BX);
  const bnuc = blob(B.BNUCLEUS / 2, B.BNUCLEUS / 2, B.BNUCLEUS / 2, BX, 0, 0, 18);
  const pcell = shell(B.PLASMA[1] / 2, B.PLASMA[0] / 2, B.PLASMA[1] / 2, PX);
  const pnuc = blob(B.PNUCLEUS / 2, B.PNUCLEUS / 2, B.PNUCLEUS / 2, PX, B.OFFSET, 0, 18);
  // the clock-face chromatin: blocks round the inside of the nuclear envelope
  const clock: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) {
    const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(B.PNUCLEUS / 2 - 0.35);
    clock.push(blob(0.55, 0.42, 0.45, PX + d.x, B.OFFSET + d.y, d.z, 7));
  }
  // the rough endoplasmic reticulum: concentric cisterns filling the cytoplasm, each a pair of sheets with ribosomes
  const cist: THREE.BufferGeometry[] = [], ribo: THREE.BufferGeometry[] = [];
  for (let k = 0; k < B.CISTERNS_DRAWN; k++) {
    const r = 1.4 + k * 0.33, a0 = rand() * Math.PI * 2, span = Math.PI * (0.5 + rand() * 0.8), tilt = (rand() - 0.5) * 1.4;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = a0 + (i / 14) * span;
      pts.push(V(PX + Math.cos(a) * r * 0.78, -1.1 + Math.sin(a) * r * 0.95, Math.sin(a + tilt) * r * 0.4));
    }
    if (pts.some((p) => p.distanceTo(V(PX, B.OFFSET, 0)) < B.PNUCLEUS / 2 + 0.4)) continue;
    cist.push(tube(pts, B.CISTERN_DRAWN / 2, 5, 2));
    for (let i = 1; i < pts.length; i += 2) {
      const n = pts[i].clone().sub(V(PX, -1.1, 0)).normalize().multiplyScalar(B.CISTERN_DRAWN / 2 + B.RIBOSOME_DRAWN / 2);
      const q = B.RIBOSOME_DRAWN / 2;
      ribo.push(blob(q, q, q, pts[i].x + n.x, pts[i].y + n.y, pts[i].z + n.z, 5));
    }
  }
  // the Golgi beside the nucleus (the pale hof), and the vesicles leaving it
  const golgi: THREE.BufferGeometry[] = [], ves: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10 - 0.5; pts.push(V(PX - B.HOF * 0.45 + t * B.HOF * 0.9, -0.2 - k * 0.3 + Math.abs(t) * 0.5, (0.5 - Math.abs(t)) * 1.2)); }
    golgi.push(tube(pts, 0.11, 5, 2));
  }
  for (let k = 0; k < 10; k++) ves.push(blob(0.2, 0.2, 0.2, PX - B.HOF * 0.45 + rand() * B.HOF * 1.6, -1.8 - rand() * 2.4, (rand() - 0.5) * 2.4, 6));
  // mitochondria in both cells
  const mito: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) { const a = rand() * Math.PI * 2, r = B.BCELL / 2 - 0.55; mito.push(blob(0.45, 0.22, 0.22, BX + Math.cos(a) * r, Math.sin(a) * r, (rand() - 0.5) * 1.5, 6)); }
  for (let k = 0; k < 7; k++) { const a = rand() * Math.PI * 2, r = B.PLASMA[1] / 2 - 0.7; mito.push(blob(0.6, 0.26, 0.26, PX + Math.cos(a) * r, Math.sin(a) * r * 1.3, (rand() - 0.5) * 2, 6)); }
  /** an antibody drawn as a Y */
  const ab = (x: number, y: number, z: number, s: number, rot: number): THREE.BufferGeometry => {
    const d = B.IGG_DRAWN * s, c = V(x, y, z);
    const arm = (a: number) => tube([c, V(x + Math.cos(a + rot) * d * 0.7, y + Math.sin(a + rot) * d * 0.7, z)], d * 0.13, 4, 2);
    return merge([arm(Math.PI * 0.25), arm(Math.PI * 0.75), tube([c, V(x - Math.cos(rot) * 0, y - d * 0.75, z)], d * 0.15, 4, 2)]);
  };
  // the B cell's receptor: antibody of the same specificity, held in its membrane
  const bcr: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 10; k++) {
    const d = V(rand() - 0.5, rand() - 0.5, rand() * 0.6 + 0.2).normalize().multiplyScalar(B.BCELL / 2 + B.IGG_DRAWN * 0.4);
    bcr.push(ab(BX + d.x, d.y, d.z, 1, Math.atan2(d.y, d.x) - Math.PI / 2));
  }
  // the antibodies the plasma cell has secreted, drifting away
  const out: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 16; k++) {
    const a = rand() * Math.PI * 2, r = B.PLASMA[1] / 2 + 1.2 + rand() * 5;
    out.push(ab(PX + Math.cos(a) * r, Math.sin(a) * r * 1.2, (rand() - 0.5) * 4 + 2, 1, rand() * Math.PI * 2));
  }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-pc-bcell', name: 'B lymphocyte', kind: `${um(B.BCELL)} across · resting`, cls: 'organ', color: [0.384, 0.444, 0.64], geometry: fin(bcell), open: true, label: at(V(BX, B.BCELL / 2, 0)),
      clue: 'A small resting cell of adaptive immunity, nearly filled by its nucleus, with a thin rim of cytoplasm and almost no machinery for making protein. It carries its own antibody on its surface as its receptor.',
      description: `A resting B cell, ${um(B.BCELL)} across: made in the bone marrow, carrying on its surface many copies of one antibody, of one specificity, as its receptor. It holds few organelles and little endoplasmic reticulum, because it exports nothing yet. Meeting its antigen, and usually help from a T cell at the same time, sends it into a germinal centre to divide, mutate its antibody genes and change class, and from there it leaves as a memory cell or as the plasma cell beside it.` },
    { id: 'micro-pc-bnucleus', name: 'Nucleus of the B cell', kind: `${um(B.BNUCLEUS)} · central, nearly filling it`, cls: 'organ', color: [0.35, 0.33, 0.5], geometry: fin(bnuc), label: at(V(BX, B.BNUCLEUS / 2, B.BNUCLEUS / 4)),
      clue: 'Round, dark and central, it leaves only a thin rim of cytoplasm round it: the look of a resting small lymphocyte in a blood film.',
      description: 'The large, round, densely stained nucleus of a small lymphocyte, which takes up most of the cell. Its DNA is largely condensed because little is being transcribed: the cell is waiting.' },
    { id: 'micro-pc-bcr', name: 'B cell receptors', kind: `membrane antibody · drawn ${Math.round(B.IGG_DRAWN * 1000 / 15)} times too large`, cls: 'organ', color: [0.337, 0.539, 0.64], geometry: fin(merge(bcr)), label: at(V(BX, B.BCELL / 2 + B.IGG_DRAWN, B.BCELL / 3)),
      clue: 'The same molecule the cell will later secrete, but anchored in its membrane: this is how one cell recognises one antigen. Tens of thousands of identical copies stand on one cell.',
      description: 'The B cell receptor: a membrane-anchored antibody (IgM and IgD on a naive cell) with the signalling chains Ig-alpha and Ig-beta beside it. Every receptor on one cell binds the same antigen, which is what makes the response clonal: the antigen picks out the cells that already fit it and they divide (clonal selection). The drawn molecules are about thirty times too large; a real cell carries tens of thousands of them. Their true shape, measured from deposited coordinates, is in the molecules of immune recognition scene.' },
    { id: 'micro-pc-plasma', name: 'Plasma cell', kind: `${um(B.PLASMA[0])} × ${um(B.PLASMA[1])} · an antibody factory`, cls: 'organ', color: [0.6, 0.4, 0.55], geometry: fin(pcell), open: true, label: at(V(PX, B.PLASMA[0] / 2, 0)),
      clue: 'What the small cell becomes once it has met its antigen: larger, oval, with its nucleus pushed to one side and its cytoplasm packed with the machinery of export. It no longer recognises anything; it only secretes.',
      description: `The plasma cell, the end of the B cell's life: larger (${um(B.PLASMA[0])} by ${um(B.PLASMA[1])}), oval, with an eccentric nucleus and a cytoplasm filled with rough endoplasmic reticulum and a large Golgi. It secretes about ${B.PER_SECOND.toLocaleString('en-GB')} antibody molecules a second, all of one specificity. It no longer carries much receptor and no longer divides. Most die within ${B.LIFE_DAYS[0]} to ${B.LIFE_DAYS[1]} days; some return to the bone marrow and live for years, which is why immunity after an infection or a vaccine lasts. The tumour of a plasma cell is myeloma, which fills the marrow and floods the blood and urine with one antibody.` },
    { id: 'micro-pc-rer', name: 'Rough endoplasmic reticulum', kind: `${B.CISTERNS_DRAWN} cisterns drawn · fills the cell`, cls: 'organ', color: [0.64, 0.411, 0.274], geometry: fin(merge(cist)), label: at(V(PX - 2.4, -2.2, 2.2)),
      clue: 'Sheets of membrane filling almost the whole cytoplasm, stacked in whorls. This is the machinery of a cell whose whole trade is making protein for export, and it is why the cytoplasm stains deeply with basic dyes.',
      description: 'The rough endoplasmic reticulum, in concentric sheets through the cytoplasm. A protein destined for export is made by a ribosome on its outer face and fed into the cistern as it is made, where it is folded, checked and glycosylated. It is the MCAT example of structure following function: the cell that secretes most has the most of it. Its ribosomes make the cytoplasm basophilic (dark blue with haematoxylin), and the same is true of any secretory cell, such as the pancreatic acinar cell.' },
    { id: 'micro-pc-ribosomes', name: 'Ribosomes on the sheets', kind: `drawn about four times too large`, cls: 'organ', color: [0.64, 0.489, 0.264], geometry: fin(merge(ribo)), label: at(V(PX - 1.6, -3.4, 2.6)),
      clue: 'The beads studding the outer face of the cisterns, which give that membrane the adjective in its name. Each is making a chain that is threaded inside as it grows.',
      description: 'Ribosomes studding the cytosolic face of the cisterns. A chain bound for secretion begins on a free ribosome; its first residues (the signal peptide) are caught by the signal recognition particle, which brings the whole ribosome to the ER membrane, and the chain is threaded through as it is made. How a ribosome works, drawn from deposited coordinates, is in the ribosomes and translation scene.' },
    { id: 'micro-pc-golgi', name: 'Golgi apparatus (the pale hof)', kind: `${um(B.HOF)} beside the nucleus`, cls: 'organ', color: [0.503, 0.64, 0.457], geometry: fin(merge(golgi)), label: at(V(PX - B.HOF * 0.45, -0.2, 1.4)),
      clue: 'The stack of flattened sacs beside the nucleus. In a stained section it shows as a pale patch, because it carries no ribosomes, and it is where the finished antibody has its sugars trimmed and is packed for release.',
      description: 'The Golgi apparatus, with the centrioles, lying in the bay of the eccentric nucleus: the perinuclear "hof" of histology, pale because it has no ribosomes. Antibody arrives here from the ER in vesicles, its sugars are trimmed and added to, and it is packed into vesicles that fuse with the surface. A plasma cell secretes continuously rather than storing granules.' },
    { id: 'micro-pc-vesicles', name: 'Secretory vesicles', kind: 'carrying antibody to the surface', cls: 'organ', color: [0.4, 0.6, 0.64], geometry: fin(merge(ves)), label: at(V(PX + 1.4, -2.6, 2.2)),
      clue: 'Small bags budding from the stack and fusing with the cell surface, emptying what they carry outside by exocytosis.',
      description: 'Vesicles from the trans face of the Golgi, carrying antibody to the plasma membrane, where they fuse and release it outside (exocytosis). Because the cell secretes all the time, few vesicles are waiting at any moment: this is constitutive, not regulated, secretion.' },
    { id: 'micro-pc-pnucleus', name: 'Nucleus of the plasma cell', kind: `${um(B.PNUCLEUS)} · pushed to one side`, cls: 'organ', color: [0.4, 0.33, 0.5], geometry: fin(pnuc), label: at(V(PX, B.OFFSET + B.PNUCLEUS / 2, 0)),
      clue: 'Pushed to one end of the cell by the machinery that fills the rest of it. Its dense blocks of chromatin are arranged round the edge like the numbers on a clock face.',
      description: 'The eccentric nucleus of a plasma cell: pushed aside by the rough ER. Its heterochromatin lies in coarse blocks against the nuclear envelope, which histologists call a clock-face or cartwheel pattern, and which identifies the cell down a microscope.' },
    { id: 'micro-pc-clock', name: 'Clock-face chromatin', kind: 'blocks against the envelope', cls: 'organ', color: [0.3, 0.26, 0.42], geometry: fin(merge(clock)), label: at(V(PX + 1.2, B.OFFSET + 1.4, 1.4)),
      clue: 'Coarse blocks of the dense, unread form of DNA set round the inside of the nuclear envelope, which is what gives this cell its name in a stained section.',
      description: 'Heterochromatin: DNA wound tight and not being read, which stains darkly. In this cell it lies in blocks round the envelope while the genes in use (above all the antibody genes) lie in the pale euchromatin between. How DNA is wound onto histones is in the DNA scene.' },
    { id: 'micro-pc-mito', name: 'Mitochondria', kind: 'more in the secreting cell', cls: 'organ', color: [0.64, 0.44, 0.16], geometry: fin(merge(mito)), label: at(V(PX + B.PLASMA[1] / 2 - 0.7, 1.4, 1.2)),
      clue: 'They supply the ATP. The secreting cell holds more of them than the resting one, because making and exporting protein is expensive.',
      description: 'Mitochondria, round the edge of both cells. Making, folding and exporting thousands of protein molecules a second costs a great deal of ATP: four high-energy bonds for every peptide bond, besides the folding and the transport, so the secreting cell holds more mitochondria than the resting one.' },
    { id: 'micro-pc-antibody', name: 'Secreted antibody', kind: `${B.PER_SECOND.toLocaleString('en-GB')} molecules a second · drawn far too large`, cls: 'organ', color: [0.249, 0.604, 0.64], geometry: fin(merge(out)), label: at(V(PX + B.PLASMA[1] / 2 + 2.4, 2.6, 2)),
      clue: 'The product: Y-shaped molecules leaving the cell by the thousand every second, all of one specificity, drifting into the lymph and the blood.',
      description: `Antibody (immunoglobulin) leaving the cell, about ${B.PER_SECOND.toLocaleString('en-GB')} molecules a second. The first response is mostly IgM, a pentamer, which is good at fixing complement; after class switching the same binding site is carried on IgG (most of the antibody in blood, and the only class that crosses the placenta), IgA (a dimer in secretions and milk, with a secretory piece), or IgE (on mast cells, for allergy and worms). Switching changes the constant region only, so the specificity is kept; it is done by the enzyme AID cutting and rejoining the heavy-chain gene, under the direction of T cell cytokines, and it cannot be undone. The real shape of an antibody, measured from deposited coordinates, is in the molecules of immune recognition scene.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString('en-GB')} times life size in every direction. The two cells are to the same scale: the resting B cell ${um(B.BCELL)} across, the plasma cell ${um(B.PLASMA[0])} by ${um(B.PLASMA[1])}. Both are cut open, a quarter taken out towards the viewer.`,
    `Off scale: the antibodies, on the surface and outside, are drawn about thirty times too large (a real one is 15 nm across), the ribosomes about four times, and the cisterns of rough ER are drawn ${B.CISTERN_DRAWN} µm apart where a real cistern is 20 to 60 nm. A plasma cell holds far more cisterns than the ${B.CISTERNS_DRAWN} drawn.`,
    'Drawn, not scanned: both cells are built from simple shapes to the sizes above; where each organelle lies is a drawing choice. Real white cells, from electron microscopy, are in the white cell scene, and a real human cell in the real cell scene.',
    `Numbers: a plasma cell secretes about ${B.PER_SECOND.toLocaleString('en-GB')} antibody molecules a second and most live ${B.LIFE_DAYS[0]} to ${B.LIFE_DAYS[1]} days, though long-lived ones in the marrow persist for years.`,
  ];
  return { parts, facts };
}

/**
 * From a resting B cell to a secreting plasma cell, and the class switch: a diagram of the order of events. The order
 * is right; the timing is not to scale, so the motion is labelled schematic.
 */
const SWITCH = {
  /** how long the primary antibody response takes, days: the lag before antibody appears, and the peak. measured: "a lag period, or latent period, of approximately 10 days"; IgM peaks "around 14 days" and IgG "about three weeks" into a primary response; on a second exposure "the lag period is decreased to only a few days" (OpenStax Microbiology 18.4, as in bodymotion/immune.ts; https://openstax.org/books/microbiology/pages/18-4-b-lymphocytes-and-humoral-immunity) */
  PRIMARY_DAYS: [10, 14] as [number, number],
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 20,
};
function becomePlasma(): Motion {
  const { U } = B;
  const BX = -9, PX = 5;
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.7, glow = 0.5): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const outPath = (a: number): Vec3[] => [[PX + Math.cos(a) * (B.PLASMA[1] / 2), Math.sin(a) * (B.PLASMA[0] / 2) * 0.7, 1.5], [PX + Math.cos(a) * 7, Math.sin(a) * 8, 2.5], [PX + Math.cos(a) * 13, Math.sin(a) * 14, 3]];
  return {
    kind: 'schematic', seconds: SWITCH.PRIMARY_DAYS[1] * 86400, shown: SWITCH.SHOWN_DRAWN, loop: false, span: 'From meeting the antigen to the peak of the antibody response', uneven: true,
    units: { per: U, origin: [0, 1.2, 0] },
    note: 'A diagram of what a B cell becomes and what changes inside it, drawn on the two cells of this scene. The two cells are drawn side by side, which they are not in life: the one on the right is what the one on the left becomes. The beads leaving the right-hand cell are markers for antibody molecules, far larger than the real ones, and are not counted. Both cells are drawn throughout; what the motion changes is which part is lit as it is spoken about.',
    scale: `A first antibody response takes days: antibody appears about ${SWITCH.PRIMARY_DAYS[0]} days after the antigen; IgM peaks at about ${SWITCH.PRIMARY_DAYS[1]} days and IgG, after the class switch, at about three weeks. A second response to the same antigen is faster (a lag of only a few days), larger and mostly IgG, because memory cells are waiting. The steps here are not at their true shares of that time.`,
    phases: [
      { at: 0, name: 'A resting B cell meets its antigen', look: ['B lymphocyte', 'B cell receptors'],
        text: 'The cell is small and quiet, nearly filled by its nucleus, carrying tens of thousands of copies of one antibody in its membrane as its receptor. Among the body\u2019s millions of different B cells, the antigen binds the few that already fit it: it selects, it does not instruct.' },
      { at: 0.16, name: 'Help from a T cell', look: ['B cell receptors', 'Nucleus of the B cell'],
        text: 'The B cell swallows what its receptor caught, cuts it up and shows a piece on MHC class II. A helper T cell that recognises that piece binds, CD40 ligand touches CD40 on the B cell, and cytokines are released. Only with that second signal does a full response follow: without it the cell is silenced, which is one guard against attacking the self.' },
      { at: 0.34, name: 'The germinal centre: dividing and mutating', look: ['B lymphocyte'], deeper: 'µ:lymphnode',
        text: 'In the follicle of a lymph node the cell divides fast and mutates the variable region of its own antibody genes (somatic hypermutation, by the enzyme AID). Daughters that bind the antigen better are kept and the rest die, so the antibody of the response gets better as it goes on: affinity maturation.' },
      { at: 0.5, name: 'The class switch', look: ['Secreted antibody'],
        text: 'The same enzyme cuts the heavy-chain gene and joins the variable part to a different constant part: IgM becomes IgG, IgA or IgE. The binding site does not change, only what the molecule can do, and the DNA in between is lost for good. Which class is chosen is told by the T cell\u2019s cytokines: interleukin 4 towards IgE (and one IgG subclass, IgG4 in man, IgG1 in the mouse), transforming growth factor beta towards IgA.' },
      { at: 0.64, name: 'The cell is rebuilt for export', look: ['Plasma cell', 'Rough endoplasmic reticulum', 'Golgi apparatus (the pale hof)'],
        text: 'The cell grows, its nucleus is pushed to one side, and its cytoplasm fills with rough endoplasmic reticulum and a large Golgi. A transcription factor (BLIMP-1) switches off the programme of a B cell and switches on that of a factory; the receptor on the surface is swapped for a secreted form by a change in how the messenger RNA is cut. It stops dividing and can no longer present antigen.' },
      { at: 0.82, name: 'Antibody pours out', look: ['Secreted antibody', 'Secretory vesicles'],
        text: `Chains are made on the ribosomes of the rough ER, folded and joined inside its cisterns, finished in the Golgi and released without pause: about ${B.PER_SECOND.toLocaleString('en-GB')} molecules a second, all of one specificity. Most of these cells die in days; a few settle in the marrow and go on secreting for years, which is what makes a vaccine last.` },
    ],
    tracks: [
      lit('B cell receptors', [0.5, 0.9, 1], 0.02, 0.1, 0.3, 0.42),
      lit('B lymphocyte', [0.5, 0.7, 1], 0.3, 0.38, 0.5, 0.6, 0.5),
      lit('Rough endoplasmic reticulum', [1, 0.6, 0.35], 0.6, 0.68, 0.9, 1),
      lit('Golgi apparatus (the pale hof)', [0.6, 0.95, 0.5], 0.66, 0.72, 0.9, 1),
      lit('Secretory vesicles', [0.5, 0.9, 1], 0.74, 0.8, 0.95, 1),
      lit('Secreted antibody', [0.4, 1, 1], 0.78, 0.84, 0.97, 1, 0.8),
      { kind: 'keys', part: 'Plasma cell', glow: 0.35, keys: [{ at: 0.56, color: [0.64, 0.448, 0.32], tint: 0 }, { at: 0.64, color: [0.64, 0.448, 0.32], tint: 0.45 }, { at: 0.8, color: [0.64, 0.448, 0.32], tint: 0.1 }] },
      { kind: 'flow', name: 'Antibody leaving the cell (a marker)', paths: [outPath(0.4), outPath(2.1), outPath(3.9), outPath(5.3)], count: 18, radius: 0.22 * U, colors: [[0.4, 1, 1]], emit: [0.78, 0.99], life: 0.12, spread: 0.6 * U, brightness: 1.4 },
      {
        kind: 'readout', note: 'Steady values from the sources named in this scene; nothing here is computed.',
        items: [
          { label: 'Resting B cell', unit: 'µm', text: String(B.BCELL) },
          { label: 'Plasma cell', unit: 'µm', text: `${B.PLASMA[0]} × ${B.PLASMA[1]}` },
          { label: 'Antibody secreted', unit: 'a second', text: `about ${B.PER_SECOND.toLocaleString('en-GB')}` },
          { label: 'Antibody appears', unit: 'days', text: `about ${SWITCH.PRIMARY_DAYS[0]}` },
          { label: 'IgM · IgG peak', unit: 'day', text: `${SWITCH.PRIMARY_DAYS[1]} · 21` },
          { label: 'Most plasma cells live', unit: 'days', text: `${B.LIFE_DAYS[0]}\u2013${B.LIFE_DAYS[1]}` },
        ],
      },
    ],
  };
}

export const scene: MicroScene = {
  key: 'plasmacell', title: 'B cell and plasma cell', view: [0.1, 0.25, 1], study: ['immune', 'lymphatic'], build: plasmacell, motion: becomePlasma(), first: 'Plasma cell', wide: 1.7,
  names: ["B lymphocyte", "Nucleus of the B cell", "B cell receptors", "Plasma cell", "Rough endoplasmic reticulum", "Ribosomes on the sheets", "Golgi apparatus (the pale hof)", "Secretory vesicles", "Nucleus of the plasma cell", "Clock-face chromatin", "Mitochondria", "Secreted antibody"],
  of: (o) => /plasma cell/i.test(o.name),
  blurb: 'A resting B cell beside the plasma cell it becomes: the textbook cell of abundant rough endoplasmic reticulum, its clock-face nucleus and pale Golgi hof, and the antibody class switch.',
};
