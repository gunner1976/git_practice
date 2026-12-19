import * as THREE from 'three';
import { blob, rng, merge, stick, V, type MicroPart, type MicroScene, type Motion, type Vec3, type Track } from './kit.ts';

/**
 * Blood groups: the ABO antigens on the red cell surface, Rh(D), and what happens when blood is given that does not
 * match. In micrometres, then enlarged by one factor. The cells are built to the measured size of a red cell; the
 * antigens and the antibodies are molecules, hundreds of times smaller than the cell, and are drawn far too large so
 * that they can be seen at all (the scene says by how much).
 */
const G = {
  /** metres of the scene per micrometre: 5000 times life size */
  U: 5e-3,
  /** red blood cell: across, and thick at the rim (thinner in the middle). measured: 7.5 to 8.7 um in diameter and 1.7 to 2.2 um in thickness; at the rim up to about 2.6 um and about 0.8 um at the centre (Evans and Fung 1972, Microvasc Res 4:335, the standard reference, not opened here; the 2.5 um drawn is the rim, as in Diez-Silva et al. 2010, MRS Bull (PMC2998922); https://pmc.ncbi.nlm.nih.gov/articles/PMC2998922/) */
  RBC: [7.8, 2.5] as [number, number],
  /** a whole antibody, across, nanometres: how small a molecule of this kind is beside a cell. measured: 14.9 x 15.0 x 6.7 nm for a human IgG1 (our own measurement of the coordinates of PDB 1HZH, as used by the immune-molecules scene; https://www.rcsb.org/structure/1HZH) */
  IGG_NM: 15,
  /** how wide an antigen's tuft and an antibody are drawn here, um. Drawn: both are made large enough to see; the scale line says how many times too large that is */
  ANTIGEN_DRAWN: 0.7, ANTIBODY_DRAWN: 2.2,
  /** people who carry the D antigen, per cent. measured: "Those who have the Rh D antigen present on their erythrocytes - about 85 percent of Americans - are described as Rh positive" (OpenStax Anatomy and Physiology 2e, section 18.6; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-6-blood-typing) */
  RH_POS_PCT: 85,
  /** how often an Rh-negative mother is exposed to her Rh-positive baby's cells at birth, and how often haemolytic disease of the newborn followed before and after anti-D was introduced, per cent. measured: exposure "in about 13-14 percent of such pregnancies"; "the incidence of HDN in an Rh+ subsequent pregnancy to an Rh- person is about 13-14 percent without preventive treatment. Since the introduction of RhoGAM in 1968, the incidence has dropped to about 0.1 percent in the United States" (OpenStax 18.6, as above) */
  HDN_PCT: [13, 14] as [number, number], HDN_AFTER_PCT: 0.1,
  /** when anti-D is given. measured: "RhoGAM is normally administered to Rh- pregnant people during weeks 26-28 of pregnancy and within 72 hours following birth" (OpenStax 18.6); a network meta-analysis of the schedules found 300 ug at 28 (and 34) weeks the most effective, and anti-D antibody in the mother's serum falling from 12-13 % to about 1.2 % (Xie et al. 2020, PLoS One 15:e0230073; https://pmc.ncbi.nlm.nih.gov/articles/PMC7067404/) */
  ANTI_D_WEEKS: [26, 28] as [number, number], ANTI_D_HOURS: 72, ANTI_D_UG: 300,
  /** the four ABO groups in one row of OpenStax's table of the United States (white non-Hispanic), per cent, Rh positive and negative added together: O, A, B, AB. measured: O+ 37.2 and O- 8.0; A+ 33.0 and A- 6.8; B+ 9.1 and B- 1.8; AB+ 3.4 and AB- 0.7 (OpenStax 18.6, Table 18.2, as above). The groups differ a great deal between populations: in the same table's Asian row B+ is 25.0 and O+ 39.0 */
  US_WHITE_PCT: [45.2, 39.8, 10.9, 4.1] as [number, number, number, number],
  /** how much less A antigen the A2 subgroup carries than A1. measured: "The A2 subgroup expresses 4- to 5-fold less A antigen than A1" (Jajosky et al. 2023, iScience 26:105798; https://pmc.ncbi.nlm.nih.gov/articles/PMC9860303/) */
  A2_LESS: [4, 5] as [number, number],
  /** how many antigen tufts are drawn on each cell. Drawn: a real cell carries far more, too many and too small to draw */
  TUFTS_DRAWN: 20,
  /** how long the whole sequence is taken to cover, days: a full-term pregnancy, the span of its slowest step. Drawn: its steps belong to times from a fraction of a second to months, so no one factor describes the playback (the scale line says which step takes how long) */
  SPAN_DAYS_DRAWN: 280,
};

/** where the four typed cells stand (the middle of each), and the cells of the mismatched transfusion below them */
const ROW_Y = 9, CLUMP_Y = -9;
const GROUPS: { key: string; label: string; x: number; a: boolean; b: boolean; rh: boolean }[] = [
  { key: 'o', label: 'O', x: -17.5, a: false, b: false, rh: false },
  { key: 'a', label: 'A', x: -5.9, a: true, b: false, rh: true },
  { key: 'b', label: 'B', x: 5.9, a: false, b: true, rh: false },
  { key: 'ab', label: 'AB', x: 17.5, a: true, b: true, rh: false },
];
/** the donor cells of the mismatched transfusion: group A cells given to a group B (or O) patient */
const CLUMP: Vec3[] = [[-9, CLUMP_Y, 1.5], [0.5, CLUMP_Y, -3], [9.5, CLUMP_Y, 2]];

const ROW_BOX: [Vec3, Vec3] = [[-24, 3, -9], [24, 15, 9]];
const RH_BOX: [Vec3, Vec3] = [[-13, 2, -9], [27, 15, 9]];
/** a box around one or two of the four cells of the typing row, for a phase that is about them */
const cellBox = (x0: number, x1: number): [Vec3, Vec3] => [[x0 - 7, 3, -9], [x1 + 7, 15, 9]];

function discProfile(): THREE.Vector2[] {
  const rr = G.RBC[0] / 2, prof: THREE.Vector2[] = [];
  for (let k = 0; k <= 12; k++) { const x = (k / 12) * rr, t = x / rr, h = (G.RBC[1] / 2) * (0.42 + 0.58 * Math.sin(Math.min(1, t * 1.25) * Math.PI / 2) ** 2) * Math.sqrt(Math.max(0, 1 - t ** 6)); prof.push(new THREE.Vector2(Math.max(1e-3, x), h)); }
  for (let k = 12; k >= 0; k--) prof.push(new THREE.Vector2(prof[k].x, -prof[k].y));
  return prof;
}
/** the height of the disc's upper face at a distance r from its middle */
const faceAt = (r: number) => { const rr = G.RBC[0] / 2, t = Math.min(1, r / rr); return (G.RBC[1] / 2) * (0.42 + 0.58 * Math.sin(Math.min(1, t * 1.25) * Math.PI / 2) ** 2) * Math.sqrt(Math.max(0, 1 - t ** 6)); };

/** one antigen tuft: the stalk and the terminal fucose of the H antigen, and where a further sugar would sit */
function tuft(c: THREE.Vector3, up: number) {
  const s = G.ANTIGEN_DRAWN, foot = c.clone(), head = c.clone().add(V(0, up * s * 0.9, 0));
  return { stalk: stick(foot, head, s * 0.14, 6), fucose: blob(s * 0.32, s * 0.32, s * 0.32, head.x, head.y, head.z, 8), tip: head.clone().add(V(s * 0.34, up * s * 0.3, 0)) };
}
/** an antibody: a Y (IgG) or five of them joined at the stem (IgM), lying in the plane of the screen */
function antibody(at: THREE.Vector3, arms: number, turn: number) {
  const s = G.ANTIBODY_DRAWN, out: THREE.BufferGeometry[] = [], r = s * 0.1;
  for (let k = 0; k < arms; k++) {
    const a = turn + (k * 2 * Math.PI) / arms, dir = V(Math.cos(a), Math.sin(a), 0);
    const hub = at.clone().addScaledVector(dir, s * 0.12), knee = at.clone().addScaledVector(dir, s * 0.3);
    out.push(stick(hub, knee, r, 6));
    for (const t of [0.5, -0.5]) {
      const side = V(-Math.sin(a), Math.cos(a), 0).multiplyScalar(t * s * 0.26), tip = knee.clone().addScaledVector(dir, s * 0.2).add(side);
      out.push(stick(knee, tip, r * 0.85, 6));
      out.push(blob(r * 1.5, r * 1.5, r * 1.5, tip.x, tip.y, tip.z, 6));
    }
  }
  out.push(blob(s * 0.13, s * 0.13, s * 0.13, at.x, at.y, at.z, 8));
  return merge(out);
}

function bloodgroups() {
  const { U } = G, rand = rng(41), rr = G.RBC[0] / 2, disc = new THREE.LatheGeometry(discProfile(), 20);
  const cells: Record<string, THREE.BufferGeometry> = {}, stalks: THREE.BufferGeometry[] = [], aSugar: THREE.BufferGeometry[] = [], bSugar: THREE.BufferGeometry[] = [], fucose: THREE.BufferGeometry[] = [];
  const antigenOn = (centre: THREE.Vector3, a: boolean, b: boolean) => {
    for (let k = 0; k < G.TUFTS_DRAWN; k++) {
      const ang = rand() * 2 * Math.PI, rad = Math.sqrt(rand()) * rr * 0.88, up = k % 2 ? 1 : -1;
      const p = centre.clone().add(V(Math.cos(ang) * rad, up * faceAt(rad), Math.sin(ang) * rad));
      const t = tuft(p, up);
      stalks.push(t.stalk); fucose.push(t.fucose);
      if (a && k % 2 === 0) aSugar.push(blob(G.ANTIGEN_DRAWN * 0.34, G.ANTIGEN_DRAWN * 0.34, G.ANTIGEN_DRAWN * 0.34, t.tip.x, t.tip.y, t.tip.z, 8));
      if (b && k % 2 === 1) bSugar.push(blob(G.ANTIGEN_DRAWN * 0.34, G.ANTIGEN_DRAWN * 0.34, G.ANTIGEN_DRAWN * 0.34, t.tip.x, t.tip.y, t.tip.z, 8));
    }
  };
  for (const g of GROUPS) {
    const centre = V(g.x, ROW_Y, 0);
    cells[g.key] = disc.clone().translate(centre.x, centre.y, centre.z);
    antigenOn(centre, g.a, g.b);
  }
  // the D antigen: a protein crossing the membrane of the Rh-positive cell, drawn as a barrel (in life it crosses many times)
  const rhCell = GROUPS.find((g) => g.rh)!, rhProtein: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) {
    const ang = (k / 7) * 2 * Math.PI, rad = Math.sqrt((k + 0.5) / 7) * rr * 0.8;
    const p = V(rhCell.x + Math.cos(ang) * rad, ROW_Y, Math.sin(ang) * rad);
    rhProtein.push(new THREE.CylinderGeometry(G.ANTIGEN_DRAWN * 0.3, G.ANTIGEN_DRAWN * 0.3, G.RBC[1] * 0.95, 10, 1, true).translate(p.x, p.y, p.z));
  }
  // the mismatched transfusion: donor cells of group A, and the recipient's anti-A between them
  const donors: THREE.BufferGeometry[] = [], bridges: THREE.BufferGeometry[] = [];
  CLUMP.forEach((c, k) => {
    const centre = V(c[0], c[1], c[2]);
    donors.push(disc.clone().translate(centre.x, centre.y, centre.z));
    antigenOn(centre, true, false);
    if (k) bridges.push(antibody(V((CLUMP[k - 1][0] + c[0]) / 2, CLUMP_Y + 0.6, (CLUMP[k - 1][2] + c[2]) / 2), 5, 0.2 + k));
  });
  // the antibodies of the plasma: anti-A and anti-B as five-armed IgM, anti-D as a single Y
  const igm = [antibody(V(-20, 0, 2), 5, 0.4), antibody(V(-11, -0.5, -2), 5, 1.1), antibody(V(13, 0.4, 2.5), 5, 2.0), ...bridges];
  const igg = [antibody(V(21, 0.2, 0), 2, Math.PI / 2), antibody(V(3.5, 0.6, 3), 2, Math.PI / 2 + 0.5)];

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const small = Math.round((G.RBC[0] * 1000) / G.IGG_NM), tooBig = Math.round(G.ANTIBODY_DRAWN / (G.IGG_NM / 1000));
  const cell = (g: typeof GROUPS[number], clue: string, description: string): MicroPart => ({
    id: `micro-bg-cell-${g.key}`, name: `Group ${g.label} red cell`, kind: `${G.RBC[0]} µm across`, cls: 'artery', color: [0.7, 0.1, 0.09],
    geometry: fin(cells[g.key]), label: at(V(g.x - rr * 0.6, ROW_Y + G.RBC[1] * 0.6, rr * 0.5)), clue, description,
  });
  const parts: MicroPart[] = [
    cell(GROUPS[0], 'Its surface carries only the base chain the other groups are built on, so neither of the two natural antibodies can bind it. Its red cells, washed of plasma, can be given to anyone.',
      `Group O: the ABO enzyme makes neither sugar, so only the H antigen (the base chain) is on the surface. The plasma holds both anti-A and anti-B, so a person of this group can receive only group O. Because the cells carry neither A nor B, O negative red cells are the universal donor red cells — the cells, not the plasma. In OpenStax's table for the white non-Hispanic group of the United States this is the commonest group, ${G.US_WHITE_PCT[0]} % (O positive and negative together); the proportions differ greatly between populations.`),
    cell(GROUPS[1], 'One extra sugar on every base chain, put there by one of the two working forms of the enzyme; its plasma carries the antibody against the other sugar. This cell is also the one drawn carrying the D antigen.',
      `Group A: the A enzyme (an α1,3-N-acetylgalactosaminyltransferase) adds N-acetylgalactosamine to the H antigen. The plasma holds anti-B from early life. ${G.US_WHITE_PCT[1]} % in that one table. The A2 subgroup carries ${G.A2_LESS[0]} to ${G.A2_LESS[1]} times less A antigen than A1 (Jajosky et al. 2023), which is why some A people type weakly. This is the cell drawn with the D antigen as well: A positive.`),
    cell(GROUPS[2], 'The other sugar, put on by the other working form of the same enzyme; its plasma carries the antibody against the first.',
      `Group B: the B enzyme (an α1,3-galactosyltransferase) adds galactose to the same H antigen. The plasma holds anti-A. ${G.US_WHITE_PCT[2]} % in that table of the United States, and 25 % (B positive) in its Asian row: the ABO groups vary widely between populations.`),
    cell(GROUPS[3], 'Both sugars, because both working forms of the enzyme are inherited: so neither natural antibody is made, and its plasma can be given to anyone.',
      `Group AB: both enzymes, both antigens, and therefore neither anti-A nor anti-B in the plasma. Such a person can receive red cells of any ABO group (the universal recipient of red cells), and because the plasma holds neither antibody, AB plasma is the universal donor plasma. ${G.US_WHITE_PCT[3]} % in that table.`),
    { id: 'micro-bg-h', name: 'H antigen (the base chain)', kind: `on every cell · drawn ${tooBig}× too large`, cls: 'organ', color: [0.85, 0.8, 0.45], geometry: fin(merge([...stalks, ...fucose])), label: at(V(GROUPS[0].x, ROW_Y + G.RBC[1] * 0.5 + G.ANTIGEN_DRAWN, 0)),
      clue: 'A short sugar chain on glycoproteins and glycolipids of the red cell surface, finished with a fucose. It is what the two group sugars are added to; without it neither can be made.',
      description: 'The H antigen: a sugar chain ending in a fucose, put there by fucosyltransferase 1 (FUT1). It is the base on which the A and B sugars are built, so a person who makes no H antigen at all (the rare Bombay phenotype) has no A or B antigen either, whatever the ABO genes say, and can be given only Bombay blood (Jajosky et al. 2023, iScience 26:105798). Group O is sometimes written O(H) because the H antigen is all it has. The antigens are carbohydrates on glycoproteins and glycolipids, not proteins: the ABO gene encodes the enzyme that builds them, not the antigen itself.' },
    { id: 'micro-bg-a', name: 'A antigen (N-acetylgalactosamine)', kind: 'one sugar added to the H antigen', cls: 'nerve', color: [0.95, 0.65, 0.25], geometry: fin(merge(aSugar)), label: at(V(GROUPS[1].x + rr * 0.5, ROW_Y + G.RBC[1] * 0.5 + G.ANTIGEN_DRAWN, 0)),
      clue: 'The sugar that makes one of the two groups: an amino sugar added to the end of the base chain by one form of the inherited enzyme.',
      description: 'N-acetylgalactosamine (GalNAc), added in an α(1,3) linkage to the terminal galactose of the H antigen by the A glycosyltransferase. The A and B alleles differ in a few amino acids of the same enzyme, which decide which sugar it transfers; the O allele makes no working enzyme at all, so the H antigen is left bare. Drawn as a single ball on every second tuft, far too large.' },
    { id: 'micro-bg-b', name: 'B antigen (galactose)', kind: 'the other sugar on the H antigen', cls: 'vein', color: [0.4, 0.55, 0.9], geometry: fin(merge(bSugar)), label: at(V(GROUPS[2].x + rr * 0.5, ROW_Y + G.RBC[1] * 0.5 + G.ANTIGEN_DRAWN, 0)),
      clue: 'The sugar of the other group: a galactose put on the end of the same base chain by the other working form of the enzyme.',
      description: 'Galactose, added in an α(1,3) linkage to the H antigen by the B glycosyltransferase. A cell with both sugars is group AB; a cell with neither is group O. Because these sugars are also made by bacteria and plants, the immune system meets them early in life and makes antibodies against whichever it does not carry, with no transfusion needed.' },
    { id: 'micro-bg-igm', name: 'Anti-A and anti-B (IgM)', kind: `ten binding sites · drawn ${tooBig}× too large`, cls: 'lymph', color: [0.55, 0.75, 0.6], geometry: fin(merge(igm)), label: at(V(-20, 1.2 + G.ANTIBODY_DRAWN * 0.4, 2)),
      clue: 'Present in the plasma from early life without any transfusion, because the same sugars occur on food and on gut bacteria. Each one is five Y units joined at the stem, so it can bridge many cells at once and clump them.',
      description: 'The natural ABO antibodies are IgM: five Y units joined into a star with ten binding sites. That is why a mismatched transfusion agglutinates at once — one molecule can hold several cells together — and why these antibodies fix complement strongly and cause rapid haemolysis in the vessels. IgM does not cross the placenta: the placenta carries antibody across only by its Fc receptor (FcRn), which binds IgG alone, so ABO incompatibility harms the fetus much less than Rh does. The antibodies are made against whichever antigen the person lacks, because A- and B-like sugars are common in food and in the bacteria of the gut (OpenStax 18.6).' },
    { id: 'micro-bg-rh', name: 'Rh D antigen (a membrane protein)', kind: `${G.RH_POS_PCT} % of people carry it`, cls: 'muscle', color: [0.75, 0.35, 0.55], geometry: fin(merge(rhProtein)), label: at(V(rhCell.x + rr * 0.3, ROW_Y + G.RBC[1] * 0.6, -rr * 0.5)),
      clue: 'Not a sugar but a protein that crosses the membrane. There is no natural antibody against it: one is made only after the blood of someone who carries it gets in.',
      description: `The D antigen of the Rh system: a protein of the red cell membrane (drawn here as a barrel; in life it crosses the membrane many times). About ${G.RH_POS_PCT} % of people in the United States carry it and are called Rh positive; the rest are Rh negative, and the Rh group is written after the ABO group (A+, AB−). Unlike anti-A and anti-B, anti-D is not present naturally: an Rh-negative person makes it only after being exposed to Rh-positive cells, by transfusion or at the birth of an Rh-positive baby. Dozens of Rh antigens are known; only D matters this much (OpenStax 18.6).` },
    { id: 'micro-bg-igg', name: 'Anti-D (IgG)', kind: 'made only after exposure', cls: 'organ', color: [0.6, 0.6, 0.8], geometry: fin(merge(igg)), label: at(V(21, 1.2 + G.ANTIBODY_DRAWN * 0.4, 0)),
      clue: 'A single Y whose stem the placenta\'s Fc receptor (FcRn) binds and carries across to the fetus: that is what makes the second Rh-positive pregnancy dangerous and not the first.',
      description: `Anti-D is IgG, not IgM. Two consequences follow. It is a weaker agglutinin, so an Rh-mismatched transfusion gives a slower, extravascular haemolysis rather than an immediate one. And IgG is the one class that is actively carried across the placenta, so a mother who has been sensitized destroys the red cells of her next Rh-positive fetus: haemolytic disease of the newborn. Giving anti-D (anti-D immune globulin) at weeks ${G.ANTI_D_WEEKS[0]} to ${G.ANTI_D_WEEKS[1]} and within ${G.ANTI_D_HOURS} hours of birth removes the baby's cells before the mother's own B cells can answer them, and has brought the disease down from about ${G.HDN_PCT[0]} to ${G.HDN_PCT[1]} % of such pregnancies to about ${G.HDN_AFTER_PCT} % (OpenStax 18.6).` },
    { id: 'micro-bg-clump', name: 'Agglutinated donor cells', kind: `group A cells given to a group B patient`, cls: 'artery', color: [0.52, 0.08, 0.1], geometry: fin(merge(donors)), label: at(V(CLUMP[0][0] - rr * 0.6, CLUMP_Y + G.RBC[1] * 0.7, CLUMP[0][2] + rr * 0.5)),
      clue: 'Cells carrying a sugar the patient\'s plasma already has an antibody against: the antibody bridges them into clumps that block small vessels, and then they burst.',
      description: 'A mismatched transfusion: the recipient\'s own IgM binds the donor cells\' antigen and, having ten sites, bridges cell to cell. The clumps block small vessels, complement punches the cells open (haemolysis), and the freed haemoglobin is filtered by the kidney in amounts that can overwhelm it: acute kidney failure (OpenStax 18.6). The same binding on a glass tile is how blood is typed: a drop of anti-A and a drop of anti-B, and the wells that clump name the group.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction, the same as the Blood scene. Each cell is ${G.RBC[0]} µm across.`,
    `Off scale, said plainly: the antigens and the antibodies are molecules. A whole IgG antibody measures about ${G.IGG_NM} nm across (measured on PDB 1HZH), which is about ${small} times smaller than a red cell, and the sugars of an antigen are smaller still. Drawn to scale they would be invisible, so the antibodies here are drawn about ${tooBig} times too large and the antigen tufts in proportion. Their shapes are diagrams: a real IgM is a pentamer of Y units, drawn here as a five-armed star.`,
    `Not in proportion: ${G.TUFTS_DRAWN} antigen tufts are drawn on each cell, where a real red cell's surface carries very many more. Which tufts carry a sugar is drawn, not meaningful: in life every H chain of an A cell carries the A sugar.`,
    `Groups in one population: of the white non-Hispanic group in OpenStax's table of the United States, O ${G.US_WHITE_PCT[0]} %, A ${G.US_WHITE_PCT[1]} %, B ${G.US_WHITE_PCT[2]} %, AB ${G.US_WHITE_PCT[3]} % (Rh positive and negative together), and ${G.RH_POS_PCT} % of Americans are Rh positive. Other populations differ widely.`,
  ];
  return { parts, facts };
}

/**
 * How a group is built and what a mismatch does, as a sequence: the base chain, the two sugars, the natural antibodies,
 * agglutination on a mismatched transfusion, then Rh and haemolytic disease of the newborn. A diagram: the steps happen
 * over very different times in life (an enzyme adds a sugar in milliseconds; sensitization to D takes weeks), so the
 * order is right and the timing is not.
 */
function groups(): Motion {
  const look = (g: number) => [`Group ${GROUPS[g].label} red cell`];
  const tracks = (): Track[] => {
    const out: Track[] = [];
    // the sugars appear on the H antigen; the A sugar, then the B
    out.push({ kind: 'keys', part: 'A antigen (N-acetylgalactosamine)', keys: [{ at: 0, show: false }, { at: 0.16, show: true, ease: 'step' }] });
    out.push({ kind: 'keys', part: 'B antigen (galactose)', keys: [{ at: 0, show: false }, { at: 0.24, show: true, ease: 'step' }] });
    out.push({ kind: 'keys', part: 'Anti-A and anti-B (IgM)', keys: [{ at: 0, show: false }, { at: 0.34, show: true, ease: 'step' }] });
    out.push({ kind: 'keys', part: 'Rh D antigen (a membrane protein)', keys: [{ at: 0, show: false }, { at: 0.66, show: true, ease: 'step' }] });
    out.push({ kind: 'keys', part: 'Anti-D (IgG)', keys: [{ at: 0, show: false }, { at: 0.78, show: true, ease: 'step' }] });
    // the mismatch: the donor cells are drawn apart, then drawn together into a clump and darken as they are broken open
    const mid = [(CLUMP[0][0] + CLUMP[2][0]) / 2, CLUMP_Y, (CLUMP[0][2] + CLUMP[2][2]) / 2];
    CLUMP.forEach((c) => {
      const pull: Vec3 = [(mid[0] - c[0]) * 0.42, 0, (mid[2] - c[2]) * 0.42];
      out.push({
        kind: 'keys', part: 'Agglutinated donor cells', within: [[c[0] - 4.5, CLUMP_Y - 3, c[2] - 4.5], [c[0] + 4.5, CLUMP_Y + 3, c[2] + 4.5]],
        keys: [{ at: 0, pos: [0, 0, 0] }, { at: 0.44, pos: [0, 0, 0] }, { at: 0.56, pos: pull }, { at: 0.62, pos: pull, color: [0.3, 0.05, 0.08], tint: 0.8 }, { at: 1, pos: pull, color: [0.3, 0.05, 0.08], tint: 0.8 }],
      });
    });
    out.push({ kind: 'readout', items: [
      { label: 'Rh positive (United States)', unit: '%', text: String(G.RH_POS_PCT) },
      { label: 'Binding sites, IgM', unit: '', text: '10' },
      { label: 'Binding sites, IgG', unit: '', text: '2' },
      { label: 'Haemolytic disease of the newborn, before anti-D', unit: '%', text: `${G.HDN_PCT[0]}–${G.HDN_PCT[1]}` },
      { label: 'and after', unit: '%', text: String(G.HDN_AFTER_PCT) },
    ], note: 'All five are measured values from OpenStax 18.6 and the structure of the two antibody classes; nothing here is computed.' });
    return out;
  };
  return {
    kind: 'schematic', seconds: G.SPAN_DAYS_DRAWN * 86400, shown: 34, loop: false, span: 'From the building of the antigen to the next pregnancy', uneven: true,
    units: { per: G.U, origin: [0, 1.2, 0] },
    note: 'A diagram of how a blood group is built and what a mismatch does, drawn on cells built to the measured size of a red cell. The antigens and antibodies are drawn hundreds of times too large (see the facts), their shapes are diagrams, and the clumping is drawn: no agglutination was filmed. Every percentage shown is a published one (OpenStax 18.6).',
    scale: 'The steps are shown at equal length and belong to very different times: an enzyme adds a sugar in a fraction of a second, the natural anti-A and anti-B appear over the first months of life, agglutination in a mismatched transfusion begins within seconds to minutes, and sensitization to the D antigen takes weeks, which is why it is the next pregnancy and not this one that is at risk.',
    phases: [
      { at: 0, name: 'The base: the H antigen', look: ['H antigen (the base chain)'], frame: ROW_BOX,
        text: 'Every red cell starts with the same sugar chain on its surface glycoproteins and glycolipids, finished with a fucose: the H antigen. Group O has nothing but this. The ABO gene does not encode the antigen; it encodes an enzyme that may add one more sugar to this chain.' },
      { at: 0.16, name: 'The A sugar', look: [...look(1), 'A antigen (N-acetylgalactosamine)'], frame: cellBox(GROUPS[1].x, GROUPS[1].x),
        text: 'One form of the enzyme adds N-acetylgalactosamine to the end of the H chain: that cell is group A. The sugar, not the enzyme, is what an antibody sees.' },
      { at: 0.24, name: 'The B sugar, and both or neither', look: [...look(2), 'B antigen (galactose)'], frame: cellBox(GROUPS[2].x, GROUPS[3].x),
        text: 'The other form of the same enzyme adds galactose instead: group B. Inherit both alleles and both sugars are made (AB, codominant); inherit two non-working copies and the H chain is left bare (O, recessive). So the groups follow simple Mendelian rules on one gene with three common alleles.' },
      { at: 0.34, name: 'Antibodies without a transfusion', look: ['Anti-A and anti-B (IgM)'], frame: ROW_BOX,
        text: 'A- and B-like sugars are everywhere in food and on gut bacteria, so the immune system meets them in the first months of life and makes IgM against whichever it does not carry: group A has anti-B, group B has anti-A, group O has both, group AB neither. These are present before any transfusion, which is why even the first ABO-mismatched transfusion is dangerous.' },
      { at: 0.44, name: 'A mismatched transfusion: agglutination', look: ['Agglutinated donor cells', 'Anti-A and anti-B (IgM)'], frame: [[-18, -16, -12], [18, -1, 12]],
        text: 'Give group A cells to a group B patient and the patient\'s anti-A, with ten binding sites, bridges cell to cell: the cells clump (agglutinate), the clumps block small vessels, complement opens the cells, and free haemoglobin floods the plasma and the kidney. This is why red cells of group O negative, which carry neither sugar nor D, are the universal donor cells, and why AB plasma, which carries neither antibody, is the universal donor plasma. The cells go one way and the plasma the other.' },
      { at: 0.66, name: 'Rh(D): a protein, and no natural antibody', look: ['Rh D antigen (a membrane protein)'], frame: cellBox(GROUPS[1].x, GROUPS[1].x),
        text: `The Rh system is separate and the D antigen is a protein, not a sugar. About ${G.RH_POS_PCT} % of people carry it. No one makes anti-D naturally: an Rh-negative person makes it only after Rh-positive cells get into their blood, and the first such exposure usually causes nothing worse than that sensitization.` },
      { at: 0.78, name: 'Haemolytic disease of the newborn, and anti-D', look: ['Anti-D (IgG)', 'Rh D antigen (a membrane protein)'], frame: RH_BOX,
        text: `At the birth of an Rh-positive baby the mother's blood meets the baby's cells in about ${G.HDN_PCT[0]} to ${G.HDN_PCT[1]} % of such pregnancies and she makes anti-D — IgG, and so carried across the placenta. The first baby is usually unharmed; a later Rh-positive fetus has its red cells destroyed: anaemia, jaundice, hydrops. Anti-D given at weeks ${G.ANTI_D_WEEKS[0]} to ${G.ANTI_D_WEEKS[1]} and within ${G.ANTI_D_HOURS} hours of birth (${G.ANTI_D_UG} µg in the schedule found most effective) clears the baby's cells before she can answer them, and has cut the disease to about ${G.HDN_AFTER_PCT} %. ABO incompatibility between mother and fetus is commoner but far milder, because anti-A and anti-B are mostly IgM, which does not cross the placenta, and fetal A and B antigens are weak. Group O mothers also make some IgG anti-A and anti-B, which is why ABO disease can occur even in a first pregnancy.` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'bloodgroups', title: 'Blood groups: ABO and Rh', view: [0.1, 0.5, 1], study: ['circulatory', 'immune'], build: bloodgroups, motion: groups(),
  names: ["Group O red cell", "Group A red cell", "Group B red cell", "Group AB red cell", "H antigen (the base chain)", "A antigen (N-acetylgalactosamine)", "B antigen (galactose)", "Anti-A and anti-B (IgM)", "Rh D antigen (a membrane protein)", "Anti-D (IgG)", "Agglutinated donor cells"],
  of: () => false,
  blurb: 'The four ABO groups as the sugars on the red cell surface, the D antigen of the Rh system, the natural anti-A and anti-B of the plasma, and what a mismatched transfusion does: agglutination, haemolysis, and haemolytic disease of the newborn.',
};
