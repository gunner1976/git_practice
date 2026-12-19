import * as THREE from 'three';
import { blob, box, merge, V, rng, stick, tube, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * Hypersensitivity, types I to IV: four small stages side by side, each the cells and molecules of one type. Type I, a
 * mast cell whose IgE is cross-linked by an allergen, degranulating; type II, antibody on a red cell, with complement
 * punching it and a natural killer cell (ADCC); type III, immune complexes lodged in the wall of a small vessel, with
 * neutrophils; type IV, a memory T helper cell and a macrophage, a day or more later. In micrometres, then enlarged by
 * one factor; the cells are at about their own size, the antibodies and other molecules are beads and sticks far larger
 * than life, and say so. "measured": checked against the source named.
 *
 * Sources opened: OpenStax Microbiology 19.1, Hypersensitivities (CC BY 4.0;
 * https://openstax.org/books/microbiology/pages/19-1-hypersensitivities); OpenStax Anatomy and Physiology 2e 21.6
 * (CC BY 4.0; https://openstax.org/books/anatomy-and-physiology-2e/pages/21-6-diseases-associated-with-depressed-or-overactive-immune-responses).
 */
const S = {
  /** metres of the scene per micrometre: 3000 times life size */
  U: 3e-3,
  /** a red blood cell: across, and thick at the rim. measured: 7.5 to 8.7 um across (Evans and Fung 1972), as in the blood scene */
  RBC: [7.8, 2.5] as [number, number],
  /** white cells, across. measured: neutrophils 12-15 um, small lymphocytes 6-9 um, monocytes 12-20 um (Histology Guide (Sorenson and Brelje), blood smear MH 033hr; https://histologyguide.com/slideview/MH-033hr-blood-smear/07-slide-1.html), as in the blood scene */
  NEUTROPHIL: 12, LYMPHOCYTE: 8,
  /** a mast cell, a natural killer cell, a macrophage and a dendritic cell's body, across. A drawing choice: no size of these was opened in this pass (the basophil, the mast cell's cousin in the blood, is 10-12 um in the same source) */
  MAST_DRAWN: 14, NK_DRAWN: 10, MACROPHAGE_DRAWN: 18, DENDRITIC_DRAWN: 9,
  /** the small vessel of type III: its lumen across, and the wall (endothelium and basement membrane). A drawing choice within a venule's 8-100 um (OpenStax A&P 2e 20.1, as in the blood scene) */
  VESSEL_DRAWN: 26, WALL_DRAWN: 1.6,
  /** an antibody drawn tall, and a bead (allergen, complement, histamine, a cytokine) across. A drawing: an antibody is about 10 nm across, so these are about a hundred times too large; the small molecules far more */
  ANTIBODY_DRAWN: 1.8, BEAD_DRAWN: 0.5,
  /** a mast cell granule drawn across. A drawing choice */
  GRANULE_DRAWN: 0.9,
  /** how far apart the four stages are set, centre to centre, side to side and up and down (two rows of two). A drawing choice: in the body the four never meet */
  STAGE_DRAWN: 46, ROW_DRAWN: 40,
};

/** Numbers said in the text and the readout */
const F = {
  /** type I. measured: "Within minutes, this cross-linking of IgE activates the mast cells and triggers degranulation"; "Late-phase reactions in type I hypersensitivities may develop 4–12 hours after the early phase" (OpenStax Microbiology 19.1); type I "usually rapid and occur within just a few minutes"; anaphylaxis can be fatal within 20 to 30 minutes if untreated; a skin test's wheal and flare within 30 minutes (OpenStax A&P 2e 21.6) */
  LATE_H: [4, 12] as [number, number], ANAPHYLAXIS_MIN: [20, 30] as [number, number], SKIN_TEST_MIN: 30,
  /** type II. measured: "An acute phase usually develops within 1 hour of initiation of transfusion" (Merck Manual Professional, Complications of Transfusion); AHTRs "occur within 24 hours of the transfusion" (Wikipedia, Acute hemolytic transfusion reaction). OpenStax Microbiology 19.1 says "Within 1 to 24 hours", which reads as a lower bound of an hour and is not used; Rho(D) immune globulin at about the 28th week and within 72 hours of delivery (same section) */
  TRANSFUSION_H: [1, 24] as [number, number], RHOGAM_WEEK: 28, RHOGAM_H: 72,
  /** type III. measured: the Arthus reaction "developed within 3 to10 hours after injection" (OpenStax Microbiology 19.1) */
  ARTHUS_H: [3, 10] as [number, number],
  /** type IV. measured: "the 24- to 72-hour delay in development" (OpenStax A&P 2e 21.6); the tuberculin test is read "One to 3 days later" (OpenStax Microbiology 19.1) */
  DELAY_H: [24, 72] as [number, number],
};

/** the four stages, in two rows of two: types I and II above, III and IV below; each stage's floor and the height of its cells */
const X = [-0.5, 0.5, -0.5, 0.5].map((k) => k * S.STAGE_DRAWN), YB = [1, 1, 0, 0].map((k) => k * S.ROW_DRAWN), Y = YB.map((y) => y + 13);
/** where things are, shared by the build and the motion (um) */
const MAST = V(X[0], Y[0], 0), RBC_AT = V(X[1] - 4, Y[1] + 3, 0), NK_AT = V(X[1] + 6, Y[1] - 5, 1), VES = V(X[2], Y[2], -2), TH1 = V(X[3] - 6, Y[3] + 5, 2), MAC = V(X[3] + 6, Y[3] - 1, 0), DC = V(X[3] - 9, Y[3] - 7, 0);

/** an antibody: a Y with its stem at `base`, pointing along `dir`, `h` tall */
function antibody(base: THREE.Vector3, dir: THREE.Vector3, h: number, r = 0.14): THREE.BufferGeometry[] {
  const d = dir.clone().normalize(), side = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), s = side.clone().sub(d.clone().multiplyScalar(side.dot(d))).normalize();
  const fork = base.clone().addScaledVector(d, h * 0.45);
  const arm = (k: number) => fork.clone().addScaledVector(d, h * 0.45).addScaledVector(s, k * h * 0.4);
  return [stick(base, fork, r, 5), stick(fork, arm(1), r, 5), stick(fork, arm(-1), r, 5)];
}

function hypersensitivity() {
  const { U } = S, rand = rng(41), b = S.BEAD_DRAWN / 2, A = S.ANTIBODY_DRAWN;
  // ---- the four floors, one under each stage
  const floor = (k: number) => box(X[k] - S.STAGE_DRAWN * 0.46, YB[k] - 1, -12, X[k] + S.STAGE_DRAWN * 0.46, YB[k], 12);
  // ---- type I: a mast cell, a quarter open; IgE on its receptors; allergen bridging pairs; granules inside and out
  const MR = S.MAST_DRAWN / 2;
  const mast = new THREE.SphereGeometry(MR, 40, 26, Math.PI * 0.75, Math.PI * 1.5).translate(MAST.x, MAST.y, MAST.z);
  const ige: THREE.BufferGeometry[] = [], fcr: THREE.BufferGeometry[] = [], allergen: THREE.BufferGeometry[] = [], granIn: THREE.BufferGeometry[] = [], granOut: THREE.BufferGeometry[] = [], histamine: THREE.BufferGeometry[] = [];
  const top = [[-0.55, 0.75], [-0.2, 0.95], [0.2, 0.95], [0.55, 0.75], [-0.75, 0.35], [0.8, 0.3]];
  top.forEach(([cx, cy], k) => {
    const n = V(cx, cy, -0.25 + (k % 2) * 0.2).normalize(), foot = MAST.clone().addScaledVector(n, MR);
    fcr.push(stick(MAST.clone().addScaledVector(n, MR - 0.6), foot.clone().addScaledVector(n, 0.25), 0.22, 6, true));
    ige.push(...antibody(foot.clone().addScaledVector(n, 0.2), n, A));
  });
  // allergen: a bead held between the arms of neighbouring IgE (the first four pairs cross-linked)
  for (let k = 0; k < 3; k++) {
    const n1 = V(top[k][0], top[k][1], -0.25 + (k % 2) * 0.2).normalize(), n2 = V(top[k + 1][0], top[k + 1][1], -0.25 + ((k + 1) % 2) * 0.2).normalize();
    const p = MAST.clone().addScaledVector(n1.clone().add(n2).normalize(), MR + A * 1.05);
    allergen.push(blob(b * 1.6, b * 1.3, b * 1.4, p.x, p.y, p.z, 9));
  }
  for (let k = 0; k < 60 && granIn.length < 34; k++) { const d = V(rand() - 0.5, rand() - 0.5, rand() - 0.5); const p = MAST.clone().addScaledVector(d.normalize(), MR * (0.25 + rand() * 0.6)); if (p.z > MAST.z + 1 && p.x > MAST.x - 1) continue; const g = S.GRANULE_DRAWN / 2; granIn.push(blob(g, g, g, p.x, p.y, p.z, 7)); }
  for (let k = 0; k < 9; k++) { const p = MAST.clone().add(V(MR + 1.2 + rand() * 4, -2 + rand() * 6, 1 + rand() * 3)); const g = S.GRANULE_DRAWN / 2; granOut.push(blob(g, g, g, p.x, p.y, p.z, 7)); }
  for (let k = 0; k < 16; k++) { const p = MAST.clone().add(V(MR + 2 + rand() * 8, -4 + rand() * 9, 1 + rand() * 4)); histamine.push(blob(b * 0.6, b * 0.6, b * 0.6, p.x, p.y, p.z, 6)); }
  // ---- type II: a red cell facing us, IgG on its antigens, membrane attack complexes, a natural killer cell below
  const disc = new THREE.CylinderGeometry(S.RBC[0] / 2, S.RBC[0] / 2, S.RBC[1] * 0.75, 32, 1).rotateX(Math.PI / 2);
  const rim = new THREE.TorusGeometry(S.RBC[0] / 2 - S.RBC[1] / 2 + 0.2, S.RBC[1] / 2, 10, 32);
  const rbc = merge([disc, rim]).translate(RBC_AT.x, RBC_AT.y, RBC_AT.z);
  const igg: THREE.BufferGeometry[] = [], antigen: THREE.BufferGeometry[] = [], mac: THREE.BufferGeometry[] = [];
  const face = (a: number, rr: number) => V(RBC_AT.x + Math.cos(a) * rr, RBC_AT.y + Math.sin(a) * rr, RBC_AT.z + S.RBC[1] / 2);
  for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2 + 0.3, p = face(a, 1.2 + (k % 3) * 0.9); antigen.push(blob(b * 0.8, b * 0.8, b * 0.6, p.x, p.y, p.z, 7)); igg.push(...antibody(p.clone().add(V(0, 0, 0.2)), V(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 1), A * 0.9)); }
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 1.2, p = face(a, 2.6); mac.push(new THREE.TorusGeometry(0.45, 0.16, 6, 14).translate(p.x, p.y, p.z + 0.1)); }
  const nk = blob(S.NK_DRAWN / 2, S.NK_DRAWN / 2 * 0.9, S.NK_DRAWN / 2 * 0.85, NK_AT.x, NK_AT.y, NK_AT.z, 22);
  // ---- type III: a small vessel standing up, cut open towards us; complexes on the wall; neutrophils at it
  const VR = S.VESSEL_DRAWN / 2, VH = 26;
  const wall = new THREE.CylinderGeometry(VR + S.WALL_DRAWN, VR + S.WALL_DRAWN, VH, 36, 1, true, Math.PI * 0.5, Math.PI).translate(VES.x, VES.y, VES.z);
  const lining = new THREE.CylinderGeometry(VR, VR, VH, 36, 1, true, Math.PI * 0.5, Math.PI).translate(VES.x, VES.y, VES.z);
  const complexes: THREE.BufferGeometry[] = [];
  const onWall = (a: number, y: number, inset = 0.8) => V(VES.x + Math.sin(a) * (VR - inset), y, VES.z + Math.cos(a) * (VR - inset));
  for (let k = 0; k < 9; k++) {
    const a = Math.PI * (0.62 + (k % 3) * 0.38) + (rand() - 0.5) * 0.3, y = VES.y - 8 + Math.floor(k / 3) * 7 + rand() * 2, c = onWall(a, y);
    for (let j = 0; j < 4; j++) complexes.push(blob(b * 1.1, b * 1.1, b * 1.1, c.x + (rand() - 0.5) * 1.2, c.y + (rand() - 0.5) * 1.2, c.z + (rand() - 0.5) * 0.8, 7));
    complexes.push(...antibody(c.clone().add(V(-0.6, -0.4, 0)), V(1, 1, 0.3), A * 0.7, 0.11), ...antibody(c.clone().add(V(0.6, 0.3, 0)), V(-1, 0.6, 0.3), A * 0.7, 0.11));
  }
  const neut: THREE.BufferGeometry[] = [];
  const NN = S.NEUTROPHIL / 2;
  for (const [a, y] of [[Math.PI * 0.95, VES.y + 5], [Math.PI * 1.3, VES.y - 6]] as [number, number][]) { const c = onWall(a, y, NN * 0.8); neut.push(blob(NN, NN * 0.85, NN * 0.8, c.x, c.y, c.z, 18)); }
  const enzymes: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) { const c = onWall(Math.PI * (0.9 + rand() * 0.5), VES.y - 8 + rand() * 16, 0.3); enzymes.push(blob(b * 0.55, b * 0.55, b * 0.55, c.x, c.y, c.z, 6)); }
  // ---- type IV: a dendritic cell presenting the antigen, a memory TH1 cell, an activated macrophage, IFN-gamma between
  const dcBody = blob(S.DENDRITIC_DRAWN / 2, S.DENDRITIC_DRAWN / 2 * 0.8, S.DENDRITIC_DRAWN / 2 * 0.8, DC.x, DC.y, DC.z, 18);
  const dcArms: THREE.BufferGeometry[] = [dcBody];
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.4, e = DC.clone().add(V(Math.cos(a) * 9, Math.sin(a) * 5, (k % 2) * 2 - 1)); dcArms.push(tube([DC, DC.clone().lerp(e, 0.55).add(V(0, 0.8, 0)), e], 0.55, 6, 3)); }
  const mhc: THREE.BufferGeometry[] = [];
  const toT = TH1.clone().sub(DC).normalize();
  for (let k = 0; k < 4; k++) { const p = DC.clone().addScaledVector(toT, S.DENDRITIC_DRAWN / 2 * 0.85).add(V((k - 1.5) * 0.9, (k % 2) * 0.6, 0.4)); mhc.push(stick(p, p.clone().addScaledVector(toT, 0.8), 0.18, 5, true), blob(b * 0.7, b * 0.7, b * 0.7, p.x + toT.x * 0.95, p.y + toT.y * 0.95, p.z + toT.z * 0.95, 6)); }
  const th1 = blob(S.LYMPHOCYTE / 2, S.LYMPHOCYTE / 2, S.LYMPHOCYTE / 2, TH1.x, TH1.y, TH1.z, 22);
  const MacR = S.MACROPHAGE_DRAWN / 2;
  const macro: THREE.BufferGeometry[] = [blob(MacR, MacR * 0.75, MacR * 0.7, MAC.x, MAC.y, MAC.z, 26)];
  for (let k = 0; k < 4; k++) { const a = -0.8 + k * 0.7; macro.push(blob(1.8, 1.2, 1.2, MAC.x + Math.cos(a) * MacR, MAC.y + Math.sin(a) * MacR * 0.75, MAC.z, 10)); }
  const ifng: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 10; k++) { const p = TH1.clone().lerp(MAC, 0.25 + rand() * 0.45).add(V((rand() - 0.5) * 3, (rand() - 0.5) * 3, (rand() - 0.5) * 3 + 1)); ifng.push(blob(b * 0.7, b * 0.7, b * 0.7, p.x, p.y, p.z, 6)); }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const dr = 'drawn about a hundred times too large', c = (x: number, y: number, z: number) => at(V(x, y, z));
  const parts: MicroPart[] = [
    // the four stages
    { id: 'micro-hs-floor1', name: 'Type I stage: immediate (IgE)', kind: 'minutes', cls: 'tendon', color: [0.36, 0.3, 0.42], geometry: fin(floor(0)), label: c(X[0] - 14, YB[0] + 0.5, 11),
      clue: 'The kind of over-reaction that comes within minutes of meeting a harmless substance a second time: hay fever, hives, asthma, anaphylaxis.',
      description: `Type I hypersensitivity, immediate: "immunoglobulin E (IgE) antibody against soluble antigen, triggering mast cell degranulation" (OpenStax Microbiology 19.1). It needs a first exposure (sensitisation), and it comes "within just a few minutes" of the next (OpenStax A&P 2e 21.6), with a late phase ${F.LATE_H[0]} to ${F.LATE_H[1]} hours later. Examples: hay fever, food and insect-sting allergy, allergic asthma, hives, anaphylaxis.` },
    { id: 'micro-hs-floor2', name: 'Type II stage: antibody against a cell', kind: 'hours', cls: 'tendon', color: [0.42, 0.3, 0.3], geometry: fin(floor(1)), label: c(X[1] - 14, YB[1] + 0.5, 11),
      clue: 'The kind of over-reaction in which antibodies bind antigens fixed on the body\u2019s own cells or matrix: a mismatched transfusion, the newborn whose red cells are attacked by its mother\u2019s antibodies.',
      description: `Type II hypersensitivity, cytotoxic: "mediated by IgG and IgM antibodies binding to cell-surface antigens or matrix-associated antigens on basement membranes" (OpenStax Microbiology 19.1). Examples: a mismatched (ABO) transfusion, with fever, chills, flank pain and falling blood pressure, usually within the first hour of the transfusion and by definition within ${F.TRANSFUSION_H[1]} hours (Merck Manual); haemolytic disease of the newborn (Rh), prevented by Rho(D) immune globulin at about week ${F.RHOGAM_WEEK} and within ${F.RHOGAM_H} hours of delivery; autoimmune haemolytic anaemia. Antibodies against a receptor (in Graves\u2019 disease they stimulate the TSH receptor; in myasthenia gravis they block the acetylcholine receptor; OpenStax A&P 2e 21.6) are often put in this type too (some schemes call them type V), without killing the cell.` },
    { id: 'micro-hs-floor3', name: 'Type III stage: immune complexes', kind: 'hours', cls: 'tendon', color: [0.3, 0.36, 0.42], geometry: fin(floor(2)), label: c(X[2] - 14, YB[2] + 0.5, 11),
      clue: 'The kind of over-reaction in which clumps of antibody and soluble antigen lodge in small vessels, the kidney\u2019s filters and the joints, and inflammation follows.',
      description: `Type III hypersensitivity: soluble antigen and antibody "precipitate along blood vessel linings" and "often lodge in the kidneys, joints, and other organs" (OpenStax A&P 2e 21.6). Local: the Arthus reaction, ${F.ARTHUS_H[0]} to ${F.ARTHUS_H[1]} hours after an injection. Systemic: serum sickness (after foreign serum or some drugs) and post-streptococcal glomerulonephritis (OpenStax Microbiology 19.1).` },
    { id: 'micro-hs-floor4', name: 'Type IV stage: delayed, T cells', kind: `${F.DELAY_H[0]}-${F.DELAY_H[1]} hours`, cls: 'tendon', color: [0.3, 0.42, 0.34], geometry: fin(floor(3)), label: c(X[3] - 14, YB[3] + 0.5, 11),
      clue: 'The only kind of over-reaction made by cells, not antibodies, and the slowest: the skin test for tuberculosis, the rash of poison ivy or a nickel buckle.',
      description: `Type IV hypersensitivity, delayed-type: "not mediated by antibodies like the other three types" (OpenStax Microbiology 19.1). Memory T helper 1 cells that meet their antigen again release cytokines that call in and activate macrophages; cytotoxic T cells may kill cells that show the antigen. It takes ${F.DELAY_H[0]} to ${F.DELAY_H[1]} hours (OpenStax A&P 2e 21.6). Examples: the tuberculin (Mantoux) skin test, read one to three days later; contact dermatitis from poison ivy or nickel; and the damage in type 1 diabetes and multiple sclerosis (rheumatoid arthritis mixes types III and IV).` },
    // type I
    { id: 'micro-hs-mast', name: 'Mast cell', kind: `drawn ${S.MAST_DRAWN} µm · a quarter cut away`, cls: 'organ', color: [0.6, 0.42, 0.62], geometry: fin(mast), open: true, label: c(MAST.x - MR * 0.6, MAST.y - MR - 1.2, 4),
      clue: 'A tissue cell of the skin, airways and gut lining, packed with granules and coated with one class of antibody that it did not make, waiting for the antigen.',
      description: 'A mast cell, in connective tissue near vessels and under the linings of the skin, airways and gut (its cousin in the blood is the basophil). Its receptors hold IgE made by B cells at the first exposure; when an allergen bridges two of them the cell degranulates within minutes. Its granules hold histamine, serotonin and heparin; it then makes leukotrienes and prostaglandins from arachidonic acid (OpenStax Microbiology 19.1).' },
    { id: 'micro-hs-ige', name: 'IgE on its Fc receptors', kind: dr, cls: 'organ', color: [0.95, 0.7, 0.3], geometry: fin(merge([...ige, ...fcr])), label: c(MAST.x - 6, MAST.y + MR + A + 1.5, 1),
      clue: 'Antibodies of the allergy class, held by their tails on the surface of a granular tissue cell, their arms free to catch the allergen.',
      description: 'IgE, the antibody of allergy and of defence against worms, made after a first exposure: T helper 2 cells release IL-4 and IL-13, which switch B cells specific to the allergen to IgE (OpenStax Microbiology 19.1). "The fragment crystallizable (Fc) regions of the IgE antibodies bind to specific receptors on the surface of mast cells" (same section): the cell is then sensitised.' },
    { id: 'micro-hs-allergen', name: 'Allergen (cross-linking IgE)', kind: `pollen, dust mite, peanut, venom proteins · ${dr}`, cls: 'organ', color: [0.4, 0.95, 0.45], geometry: fin(merge(allergen)), label: c(MAST.x + 4, MAST.y + MR + A + 2.6, 0),
      clue: 'A harmless protein met a second time, binding two neighbouring antibodies at once on a sensitised cell: the trigger of an immediate reaction.',
      description: '"On subsequent exposure, allergens bind to multiple IgE molecules on mast cells, cross-linking the IgE molecules" (OpenStax Microbiology 19.1). One allergen bound to one IgE does nothing; it is the bridging of two receptors that signals the cell.' },
    { id: 'micro-hs-granules', name: 'Mast cell granules', kind: `drawn ${S.GRANULE_DRAWN} µm`, cls: 'organ', color: [0.45, 0.2, 0.5], geometry: fin(merge(granIn)), label: c(MAST.x - 2, MAST.y - 2, MR * 0.9),
      clue: 'Stores of ready-made chemicals packed inside an allergy cell, emptied in a single burst within minutes of the trigger.',
      description: 'Granules of preformed mediators: histamine, serotonin, heparin and proteases (OpenStax Microbiology 19.1). Because they are ready-made, a type I reaction starts within minutes.' },
    { id: 'micro-hs-degran', name: 'Degranulation: histamine released', kind: `granules emptied outside · ${dr}`, cls: 'organ', color: [1, 0.85, 0.3], geometry: fin(merge([...granOut, ...histamine])), label: c(MAST.x + MR + 5, MAST.y + 5, 4),
      clue: 'The burst release of stored mediators from a sensitised cell: vessels widen and leak, smooth muscle of the airways tightens, nerves itch.',
      description: `"Within minutes, this cross-linking of IgE activates the mast cells and triggers degranulation" (OpenStax Microbiology 19.1). Histamine widens and opens small vessels (redness, swelling, a wheal and flare in a skin test, within ${F.SKIN_TEST_MIN} minutes), tightens bronchial smooth muscle and makes mucus and tears; leukotrienes and prostaglandins follow. Throughout the body this is anaphylaxis: blood pressure falls and the airways close, and it can be fatal within ${F.ANAPHYLAXIS_MIN[0]} to ${F.ANAPHYLAXIS_MIN[1]} minutes untreated (OpenStax A&P 2e 21.6). Epinephrine is given first; antihistamines block the H1 receptor.` },
    // type II
    { id: 'micro-hs-rbc', name: 'Red cell carrying a foreign antigen', kind: `${S.RBC[0]} µm`, cls: 'artery', color: [0.75, 0.15, 0.12], geometry: fin(rbc), label: c(RBC_AT.x - 5, RBC_AT.y + 4.5, 1),
      clue: 'The target of an antibody-mediated, cell-killing reaction: a disc without a nucleus whose surface marker the recipient\u2019s antibodies recognise.',
      description: 'A red cell with an antigen on its surface that the antibodies recognise: an A or B antigen given to someone with anti-A or anti-B, or Rh D on a fetal red cell met by the mother\u2019s anti-D (IgG, the only class that crosses the placenta; OpenStax Microbiology 19.1). The antigen is part of the cell, which is why type II reactions destroy cells.' },
    { id: 'micro-hs-igg', name: 'IgG and IgM on the cell surface', kind: dr, cls: 'organ', color: [0.4, 0.7, 1], geometry: fin(merge([...igg, ...antigen])), label: c(RBC_AT.x + 1, RBC_AT.y + 6.5, 3),
      clue: 'Antibodies of the two main classes in the blood, bound to an antigen fixed in a cell\u2019s membrane, marking it for destruction.',
      description: 'IgG and IgM bound to an antigen on the cell. Bound antibody kills the cell in two ways: it activates complement, and it is a handle (by its Fc) for killer cells and phagocytes. In the spleen, macrophages eat red cells coated with IgG; in a mismatched transfusion IgM agglutinates and complement bursts them in the vessels (see the blood groups scene).' },
    { id: 'micro-hs-mac', name: 'Complement: membrane attack complex', kind: `pores in the membrane · ${dr}`, cls: 'organ', color: [1, 0.9, 0.5], geometry: fin(merge(mac)), label: c(RBC_AT.x - 4.5, RBC_AT.y - 4, 3),
      clue: 'Rings of plasma proteins assembled on an antibody-coated cell that punch holes in its membrane.',
      description: 'Complement: antibody bound to the cell starts the classical pathway, and the last components (C5b to C9) assemble into membrane attack complexes, pores through which water rushes in and the cell bursts. These antibodies "can either activate complement, resulting in an inflammatory response and lysis of the targeted cells" (OpenStax Microbiology 19.1). C3b on the cell also tags it for phagocytes.' },
    { id: 'micro-hs-nk', name: 'Natural killer cell (ADCC)', kind: `drawn ${S.NK_DRAWN} µm`, cls: 'organ', color: [0.45, 0.6, 0.85], geometry: fin(nk), label: c(NK_AT.x + 3, NK_AT.y - S.NK_DRAWN / 2 - 1, 3),
      clue: 'A granular lymphocyte that grips the tails of antibodies on a target and kills it: cell-mediated cytotoxicity directed by antibody.',
      description: 'Antibody-dependent cell-mediated cytotoxicity (ADCC): IgG directs this killing by natural killer cells (by their Fc receptor CD16), macrophages and neutrophils (OpenStax Microbiology 19.1, which also names cytotoxic T cells; they carry few Fc receptors and usually kill by their T-cell receptor). A natural killer cell binds the Fc of the IgG on the target and releases perforin and granzymes, which start apoptosis.' },
    // type III
    { id: 'micro-hs-vessel', name: 'Small vessel wall', kind: `drawn ${S.VESSEL_DRAWN} µm across · cut open`, cls: 'vein', color: [0.55, 0.32, 0.38], geometry: fin(merge([wall, lining])), open: true, label: c(VES.x + VR - 2, VES.y + 13.5, -2),
      clue: 'The thin wall of a tiny blood channel where clumps of antibody and soluble antigen get stuck, as in the filters of the kidney and the linings of joints.',
      description: 'A small vessel, its endothelium and basement membrane. Immune complexes deposit "on the surface of the epithelial cells lining the inner lumen of small blood vessels" (OpenStax Microbiology 19.1), above all where blood is filtered under pressure (the glomeruli, the synovium of joints) and in the small vessels of the skin. Inflammation of the vessel wall is vasculitis.' },
    { id: 'micro-hs-complex', name: 'Immune complexes (antigen and antibody)', kind: `lodged in the wall · ${dr}`, cls: 'organ', color: [0.95, 0.55, 0.85], geometry: fin(merge(complexes)), label: c(VES.x - 7, VES.y + 9, -2),
      clue: 'Lattices of antibody bound to a soluble antigen, too small to be cleared quickly, that settle in vessel walls and switch on complement.',
      description: '"An Arthus reaction occurs when soluble antigens bind with IgG in a ratio that results in the accumulation of antigen-antibody aggregates" (OpenStax Microbiology 19.1). Complexes formed with a little more antigen than antibody stay small and soluble, escape the phagocytes, and lodge in vessel walls; there they fix complement, whose fragments (C3a, C5a) call in neutrophils. The antigen is not on the damaged cells: the harm is done to the bystander tissue.' },
    { id: 'micro-hs-neut', name: 'Neutrophils at the deposits', kind: `${S.NEUTROPHIL} µm`, cls: 'organ', color: [0.82, 0.78, 0.62], geometry: fin(merge(neut)), label: c(VES.x - 4, VES.y - 12.5, 4),
      clue: 'The commonest white cells of the blood, called by complement to the clumps in the vessel wall, where their enzymes damage the wall itself.',
      description: '"neutrophil degranulation results in the release of lysosomal enzymes that cause extracellular destruction of the immune complex" (OpenStax Microbiology 19.1), and with it the vessel wall: the damage of type III, seen as vasculitis, glomerulonephritis (blood and protein in the urine) and arthritis.' },
    { id: 'micro-hs-enzymes', name: 'Neutrophil enzymes and complement fragments', kind: `on the wall · ${dr}`, cls: 'organ', color: [1, 0.45, 0.3], geometry: fin(merge(enzymes)), label: c(VES.x + 5, VES.y - 6, -6),
      clue: 'The products of frustrated phagocytes and of the plasma cascade, released onto a vessel wall: they digest the tissue around the deposits.',
      description: 'Lysosomal enzymes and oxygen radicals released by neutrophils that cannot swallow the deposits, and the complement fragments C3a and C5a that drew them in. Drawn as beads on the wall.' },
    // type IV
    { id: 'micro-hs-dc', name: 'Antigen-presenting cell (MHC II with antigen)', kind: `drawn ${S.DENDRITIC_DRAWN} µm body`, cls: 'organ', color: [0.55, 0.75, 0.6], geometry: fin(merge([...dcArms, ...mhc])), label: c(DC.x - 4, DC.y - 6.5, 2),
      clue: 'A branched cell of the skin or tissue that shows a fragment of the foreign protein on its class II molecules to a memory helper cell; in contact dermatitis the trigger is a small chemical bound to the skin\u2019s own proteins.',
      description: 'A dendritic cell (in the skin a Langerhans cell) or a macrophage, showing peptide on MHC class II. In the tuberculin test the antigen is purified protein of Mycobacterium tuberculosis injected into the skin; in contact dermatitis it is a hapten (poison ivy\u2019s oil, nickel) bound to skin proteins (OpenStax Microbiology 19.1; A&P 2e 21.6).' },
    { id: 'micro-hs-th1', name: 'Memory T helper 1 cell', kind: `${S.LYMPHOCYTE} µm`, cls: 'organ', color: [0.4, 0.55, 0.95], geometry: fin(th1), label: c(TH1.x - 2, TH1.y + S.LYMPHOCYTE / 2 + 1.5, 2),
      clue: 'A lymphocyte that remembers an earlier meeting with the antigen; recognising it again, it gives the orders that bring the reaction a day or more later.',
      description: '"these sensitized memory TH1 cells release cytokines that activate macrophages" (OpenStax Microbiology 19.1). Because T cells must gather, be activated and call in macrophages, the reaction peaks one to three days after the exposure. Cytotoxic T cells may also kill cells showing the antigen on MHC class I, by granzyme-mediated apoptosis.' },
    { id: 'micro-hs-macro', name: 'Activated macrophage', kind: `drawn ${S.MACROPHAGE_DRAWN} µm`, cls: 'organ', color: [0.62, 0.5, 0.78], geometry: fin(merge(macro)), label: c(MAC.x + 2, MAC.y + MacR * 0.75 + 1.5, 2),
      clue: 'A large phagocyte, roused by a helper cell\u2019s signal, that does most of the tissue damage of the delayed reaction: the hard, raised red patch of a positive skin test.',
      description: 'Macrophages activated by IFN-γ gather, release inflammatory cytokines and enzymes and harden the site: "A couple of days later, a positive test is indicated by a raised red area that is hard to the touch" (OpenStax A&P 2e 21.6). Where the antigen cannot be cleared (tuberculosis) they fuse and wall it off in a granuloma.' },
    { id: 'micro-hs-ifng', name: 'Cytokines (IFN-γ)', kind: `from the T cell to the macrophage · ${dr}`, cls: 'organ', color: [0.4, 0.95, 0.9], geometry: fin(merge(ifng)), label: c((TH1.x + MAC.x) / 2, TH1.y + 4.5, 5),
      clue: 'Signals released by a remembering helper cell that rouse the big phagocytes of a tissue.',
      description: 'Interferon-γ and the other cytokines of T helper 1 cells, which activate macrophages and call more cells to the site. Drawn as beads between the two cells.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size. The cells are drawn at about their own size: the red cell ${S.RBC[0]} µm, a neutrophil ${S.NEUTROPHIL} µm and a lymphocyte ${S.LYMPHOCYTE} µm (as in the blood scene); the mast cell ${S.MAST_DRAWN}, the natural killer cell ${S.NK_DRAWN}, the macrophage ${S.MACROPHAGE_DRAWN} and the dendritic cell ${S.DENDRITIC_DRAWN} µm are drawing choices.`,
    `Off scale: the antibodies are drawn ${S.ANTIBODY_DRAWN} µm tall, about a hundred times too large, and the allergen, complement, histamine and cytokines are beads far larger still; a mast cell carries tens of thousands of IgE, and its granules hold far more histamine than that.`,
    `Four stages set in two rows of two, ${S.STAGE_DRAWN} µm apart side to side and ${S.ROW_DRAWN} µm up and down: in the body they happen in different places and on different clocks (minutes for type I, hours for II and III, ${F.DELAY_H[0]} to ${F.DELAY_H[1]} hours for IV). Each shows one example; the vessel of type III is cut open, and only the cells that matter are drawn.`,
  ];
  return { parts, facts };
}

/** how long the motion plays, seconds. A drawing choice */
const SEQ = { SHOWN_DRAWN: 48 };
function fourTypes(): Motion {
  const lit = (part: string, col: Vec3, a: number, b: number, c2: number, d: number, amount = 0.8, glow = 0.6): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: col, tint: 0 }, { at: b, color: col, tint: amount }, { at: c2, color: col, tint: amount }, { at: d, color: col, tint: 0 }] });
  const show = (part: string, from: number): Track => ({ kind: 'keys', part, keys: [{ at: 0, show: false }, { at: from, show: false }, { at: from + 0.01, show: true, scale: 0.4 }, { at: from + 0.04, show: true, scale: 1 }, { at: 1, show: true, scale: 1 }] });
  const P = [0, 0.1, 0.24, 0.38, 0.52, 0.66, 0.82];
  const MR = S.MAST_DRAWN / 2;
  const allergenIn: Vec3[][] = [[[MAST.x - 6, MAST.y + 20, 2], [MAST.x - 3, MAST.y + 14, 1], [MAST.x - 1, MAST.y + MR + 2.4, 0]], [[MAST.x + 7, MAST.y + 20, -1], [MAST.x + 4, MAST.y + 14, 0], [MAST.x + 2.5, MAST.y + MR + 2.2, 0]]];
  const histOut: Vec3[][] = [0, 1, 2].map((k) => [[MAST.x + MR * 0.6, MAST.y + 1 - k * 2, 3], [MAST.x + MR + 4, MAST.y + 2 - k * 3, 4], [MAST.x + MR + 11, MAST.y + 4 - k * 4, 5]]);
  const toRbc: Vec3[][] = [0, 1, 2].map((k) => [[RBC_AT.x - 10 + k * 4, RBC_AT.y + 12, 4], [RBC_AT.x - 3 + k * 2, RBC_AT.y + 4, 2.5], [RBC_AT.x - 1 + k, RBC_AT.y + 1 - k, 1.6]]);
  const toWall: Vec3[][] = [0, 1, 2].map((k) => [[VES.x - 3 + k * 3, VES.y + 13, VES.z + 4], [VES.x - 2 + k * 2, VES.y + 4 - k * 4, VES.z - 2], [VES.x - 6 + k * 6, VES.y - 2 - k * 3, VES.z - S.VESSEL_DRAWN / 2 + 1.2]]);
  const ifn: Vec3[] = [[TH1.x + 3, TH1.y, TH1.z], [(TH1.x + MAC.x) / 2, TH1.y + 1, TH1.z + 2], [MAC.x - S.MACROPHAGE_DRAWN / 2 + 1, MAC.y + 1, MAC.z + 1]];
  const tracks: Track[] = [
    lit('Type I stage: immediate (IgE)', [0.75, 0.55, 1], P[1], P[1] + 0.02, P[3] - 0.01, P[3], 0.5, 0.2),
    lit('IgE on its Fc receptors', [1, 0.8, 0.35], P[1], P[1] + 0.02, P[2] - 0.01, P[2] + 0.02),
    show('Allergen (cross-linking IgE)', P[1] + 0.04),
    lit('Mast cell', [0.85, 0.55, 0.9], P[2], P[2] + 0.02, P[3] - 0.01, P[3], 0.5, 0.4),
    { kind: 'keys', part: 'Mast cell granules', keys: [{ at: P[2], scale: 1 }, { at: P[2] + 0.06, scale: 0.75 }, { at: 1, scale: 0.75 }] },
    show('Degranulation: histamine released', P[2] + 0.02),
    lit('Type II stage: antibody against a cell', [1, 0.55, 0.5], P[3], P[3] + 0.02, P[5] - 0.01, P[5], 0.5, 0.2),
    lit('IgG and IgM on the cell surface', [0.45, 0.8, 1], P[3], P[3] + 0.02, P[4] - 0.01, P[4] + 0.02),
    show('Complement: membrane attack complex', P[3] + 0.05),
    lit('Natural killer cell (ADCC)', [0.5, 0.7, 1], P[4], P[4] + 0.02, P[5] - 0.01, P[5]),
    { kind: 'keys', part: 'Red cell carrying a foreign antigen', glow: 0.3, keys: [{ at: P[3] + 0.06, color: [0.4, 0.1, 0.1], tint: 0, scale: 1 }, { at: P[5] - 0.02, color: [0.4, 0.1, 0.1], tint: 0.7, scale: 0.92 }, { at: 1, color: [0.4, 0.1, 0.1], tint: 0.7, scale: 0.92 }] },
    lit('Type III stage: immune complexes', [0.55, 0.75, 1], P[5], P[5] + 0.02, P[6] - 0.01, P[6], 0.5, 0.2),
    show('Immune complexes (antigen and antibody)', P[5] + 0.02),
    lit('Neutrophils at the deposits', [1, 0.95, 0.6], P[5] + 0.06, P[5] + 0.08, P[6] - 0.01, P[6]),
    show('Neutrophil enzymes and complement fragments', P[5] + 0.08),
    lit('Type IV stage: delayed, T cells', [0.55, 1, 0.65], P[6], P[6] + 0.02, 0.99, 1, 0.5, 0.2),
    lit('Antigen-presenting cell (MHC II with antigen)', [0.6, 1, 0.7], P[6], P[6] + 0.02, P[6] + 0.06, P[6] + 0.08),
    lit('Memory T helper 1 cell', [0.5, 0.65, 1], P[6] + 0.03, P[6] + 0.05, 0.99, 1),
    show('Cytokines (IFN-γ)', P[6] + 0.06),
    { kind: 'keys', part: 'Activated macrophage', glow: 0.4, keys: [{ at: P[6] + 0.08, color: [0.85, 0.6, 1], tint: 0, scale: 1 }, { at: P[6] + 0.13, color: [0.85, 0.6, 1], tint: 0.6, scale: 1.12 }, { at: 1, color: [0.85, 0.6, 1], tint: 0.6, scale: 1.12 }] },
    { kind: 'flow', name: 'Allergen arriving (a marker)', paths: allergenIn, count: 6, radius: 0.35, colors: [[0.4, 1, 0.45]], emit: [P[1] + 0.01, P[2] - 0.02], life: 0.06, brightness: 1.4 },
    { kind: 'flow', name: 'Histamine and other mediators (a marker)', paths: histOut, count: 18, radius: 0.28, spread: 0.6, colors: [[1, 0.85, 0.3]], emit: [P[2] + 0.02, P[3] - 0.01], life: 0.06, brightness: 1.4 },
    { kind: 'flow', name: 'Complement proteins (a marker)', paths: toRbc, count: 10, radius: 0.28, colors: [[1, 0.9, 0.5]], emit: [P[3] + 0.02, P[4] - 0.02], life: 0.06, brightness: 1.4 },
    { kind: 'flow', name: 'Immune complexes settling (a marker)', paths: toWall, count: 12, radius: 0.4, colors: [[0.95, 0.55, 0.85]], emit: [P[5] + 0.005, P[6] - 0.03], life: 0.06, brightness: 1.4 },
    { kind: 'flow', name: 'IFN-γ (a marker)', paths: [ifn], count: 8, radius: 0.32, spread: 0.8, colors: [[0.4, 1, 0.9]], emit: [P[6] + 0.06, 0.97], life: 0.06, brightness: 1.4 },
    {
      kind: 'readout', note: 'Steady values from OpenStax Microbiology 19.1 and Anatomy and Physiology 2e 21.6; nothing here is computed.',
      items: [
        { label: 'Type I: degranulation', unit: '', text: 'within minutes' },
        { label: 'Type I: late phase', unit: 'h later', text: `${F.LATE_H[0]}–${F.LATE_H[1]}` },
        { label: 'Type II: transfusion reaction', unit: 'h', text: `usually < ${F.TRANSFUSION_H[0]}; up to ${F.TRANSFUSION_H[1]}` },
        { label: 'Type III: Arthus reaction', unit: 'h', text: `${F.ARTHUS_H[0]}–${F.ARTHUS_H[1]}` },
        { label: 'Type IV: delayed', unit: 'h', text: `${F.DELAY_H[0]}–${F.DELAY_H[1]}` },
      ],
    },
  ];
  return {
    kind: 'schematic', seconds: F.DELAY_H[1] * 3600, shown: SEQ.SHOWN_DRAWN, loop: false, uneven: true, span: 'Four kinds of over-reaction, one after another',
    units: { per: S.U, origin: [0, 1.2, 0] },
    note: 'A diagram of what happens in each of the four types, drawn on the parts of this scene, in the order of the textbook account (OpenStax Microbiology 19.1; OpenStax Anatomy and Physiology 2e 21.6). The beads are markers, drawn, not counted, and far larger than molecules. The four types are shown one after another, though each runs on its own clock.',
    scale: `Not timed: type I takes minutes, types II and III hours, type IV ${F.DELAY_H[0]} to ${F.DELAY_H[1]} hours (the readout gives the figures). The ${F.DELAY_H[1]} hours the whole is said to stand for is the longest of them; each step is shown for about the same time, which it is not.`,
    phases: [
      { at: P[0], name: 'Four ways an immune response does harm', look: ['Type I stage: immediate (IgE)', 'Type II stage: antibody against a cell', 'Type III stage: immune complexes', 'Type IV stage: delayed, T cells'],
        text: 'Hypersensitivity is an immune response that damages the body: to a harmless antigen (an allergy), to the body\u2019s own cells (autoimmunity) or out of all proportion to a microbe. Types I to III are made by antibodies, type IV by T cells. Type I: IgE on mast cells (immediate). Type II: IgG or IgM against an antigen on a cell or basement membrane. Type III: complexes of antibody with a soluble antigen, lodged in vessels. Type IV: memory T cells and macrophages (delayed).' },
      { at: P[1], name: 'Type I: sensitised, then the allergen returns', look: ['IgE on its Fc receptors', 'Allergen (cross-linking IgE)', 'Mast cell'],
        text: 'At the first exposure nothing is felt: T helper 2 cells release IL-4 and IL-13, B cells specific to the allergen switch to IgE, and IgE binds by its Fc to receptors on mast cells (and basophils), which are now sensitised. At the next exposure "allergens bind to multiple IgE molecules on mast cells, cross-linking the IgE molecules" (OpenStax Microbiology 19.1).' },
      { at: P[2], name: 'Type I: degranulation within minutes', look: ['Mast cell', 'Degranulation: histamine released', 'Mast cell granules'],
        text: `Cross-linking signals the mast cell, and "Within minutes" it degranulates: histamine, serotonin and heparin pour out, and leukotrienes and prostaglandins follow. Vessels widen and leak (redness, swelling, hives), bronchial muscle tightens (asthma), mucus and tears flow (hay fever). Throughout the body it is anaphylaxis, which can be fatal within ${F.ANAPHYLAXIS_MIN[0]} to ${F.ANAPHYLAXIS_MIN[1]} minutes untreated: epinephrine first. A late phase follows ${F.LATE_H[0]} to ${F.LATE_H[1]} hours later.` },
      { at: P[3], name: 'Type II: antibody on a cell, complement bursts it', look: ['IgG and IgM on the cell surface', 'Complement: membrane attack complex', 'Red cell carrying a foreign antigen'],
        text: `IgG or IgM binds an antigen that is part of a cell or of a basement membrane. Complement is activated on the cell, and the membrane attack complex punches pores in it: the cell bursts. A mismatched ABO transfusion does this in the vessels, usually within the first hour of the transfusion (fever, chills, back pain, falling blood pressure), and by definition within ${F.TRANSFUSION_H[1]} hours; in haemolytic disease of the newborn the mother\u2019s anti-D IgG crosses the placenta to the Rh-positive baby\u2019s red cells (prevented by Rho(D) immune globulin).` },
      { at: P[4], name: 'Type II: killer cells and phagocytes take the coated cell', look: ['Natural killer cell (ADCC)', 'IgG and IgM on the cell surface'],
        text: 'The antibody\u2019s tail is also a handle: natural killer cells, macrophages and neutrophils bind it by their Fc receptors and kill the cell (antibody-dependent cell-mediated cytotoxicity, ADCC), and macrophages of the spleen eat coated red cells. When the antibody targets a receptor instead, the cell is not killed but its work is changed: it is stimulated in Graves\u2019 disease (TSH receptor), blocked in myasthenia gravis (acetylcholine receptor).' },
      { at: P[5], name: 'Type III: immune complexes lodge in vessel walls', look: ['Immune complexes (antigen and antibody)', 'Neutrophils at the deposits', 'Small vessel wall'],
        text: `Antibody and a soluble antigen form complexes; the small ones escape clearance and settle in the walls of small vessels, the glomeruli and the joints. There they fix complement, whose fragments call in neutrophils, and the neutrophils\u2019 enzymes damage the wall: vasculitis, glomerulonephritis, arthritis. Local: the Arthus reaction, ${F.ARTHUS_H[0]} to ${F.ARTHUS_H[1]} hours after an injection. Systemic: serum sickness and post-streptococcal glomerulonephritis.` },
      { at: P[6], name: 'Type IV: delayed, made by T cells', look: ['Memory T helper 1 cell', 'Activated macrophage', 'Antigen-presenting cell (MHC II with antigen)', 'Cytokines (IFN-γ)'],
        text: `No antibody: a memory T helper 1 cell meets its antigen again on an antigen-presenting cell and releases cytokines (IFN-γ) that call in and activate macrophages; cytotoxic T cells may kill cells that show the antigen. Gathering the cells takes ${F.DELAY_H[0]} to ${F.DELAY_H[1]} hours. The tuberculin (Mantoux) test, read one to three days later as a hard red bump; contact dermatitis from poison ivy or nickel; type 1 diabetes and multiple sclerosis (OpenStax A&P 2e 21.6).` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'hypersensitivity', title: 'Hypersensitivity: types I to IV', view: [0.12, 0.3, 1], build: hypersensitivity, motion: fourTypes(), study: ['immune'],
  names: ["Type I stage: immediate (IgE)", "Type II stage: antibody against a cell", "Type III stage: immune complexes", "Type IV stage: delayed, T cells", "Mast cell", "IgE on its Fc receptors", "Allergen (cross-linking IgE)", "Mast cell granules", "Degranulation: histamine released", "Red cell carrying a foreign antigen", "IgG and IgM on the cell surface", "Complement: membrane attack complex", "Natural killer cell (ADCC)", "Small vessel wall", "Immune complexes (antigen and antibody)", "Neutrophils at the deposits", "Neutrophil enzymes and complement fragments", "Antigen-presenting cell (MHC II with antigen)", "Memory T helper 1 cell", "Activated macrophage", "Cytokines (IFN-γ)"],
  of: () => false,
  blurb: 'Four kinds of harmful immune response side by side: IgE cross-linked on a mast cell (type I); antibody, complement and a killer cell on a red cell (type II); immune complexes in a vessel wall with neutrophils (type III); and a memory T cell rousing a macrophage, a day or more later (type IV).',
};
