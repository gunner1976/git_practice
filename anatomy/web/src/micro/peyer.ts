import * as THREE from 'three';
import { blob, box, merge, V, rng, stick, tube, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';
import { MICROVILLUS_UM } from './enterocyte.ts';

/**
 * A Peyer's patch and secretory IgA, in the lining of the ileum. At the left, the dome over one lymphoid follicle: its
 * follicle-associated epithelium with an M (microfold) cell, the lymphocytes in the M cell's pocket, the dendritic cells
 * of the dome, the top of the follicle with its germinal centre, and the lymph vessel that leaves it. At the right, the
 * lining of a villus beside it: plasma cells under it making dimeric IgA, the polymeric Ig receptor carrying it across
 * the cell, and secretory IgA released into the lumen, where it coats bacteria. In micrometres, then enlarged by one
 * factor; the molecules are beads hundreds of times too large, and the follicle is far larger than the piece of it drawn.
 *
 * Not to be confused with the Mo cells of the villus scene, the enteroendocrine cells that make motilin.
 * "measured": checked against the source named.
 */
const K = {
  /** metres of the scene per micrometre: 2000 times life size */
  U: 2e-3,
  /** the lining cells, tall. measured: surface epithelium 35 +/- 1.9 um high in normal duodenal biopsies (Das et al. 2019, Intest Res; https://pmc.ncbi.nlm.nih.gov/articles/PMC6667359/), 33 um as in the villus scene */
  CELL_H: 33,
  /** a lining cell drawn wide. A drawing choice: real enterocytes are narrower columns */
  CELL_W_DRAWN: 9,
  /** a lymphocyte, across. measured: small lymphocytes 6-9 um (Histology Guide (Sorenson and Brelje), blood smear MH 033hr; https://histologyguide.com/slideview/MH-033hr-blood-smear/07-slide-1.html), as in the blood scene */
  LYMPHOCYTE: 8,
  /** a plasma cell, long and across. reference: about 14 by 10 um (Junqueira, Basic Histology), as in the plasma cell scene */
  PLASMA: [14, 10] as [number, number],
  /** a dendritic cell's body, across. A drawing choice, as in the hypersensitivity scene */
  DENDRITIC_DRAWN: 9,
  /** the follicle under the dome: its radius, how far below the lining its top lies, and how deep the section of it is drawn. A drawing choice: a follicle is hundreds of micrometres across (the tonsil scene draws 500 um); this one is drawn 300 um across, and only the top of a section through it, deep enough to reach the top of its germinal centre, so that it does not swamp the cells above it */
  FOLLICLE_R_DRAWN: 150, FOLLICLE_TOP_DRAWN: 22, SECTION_DEPTH_DRAWN: 80,
  /** the germinal centre's share of the follicle's width. A drawing choice, as in the tonsil scene (0.6) */
  GC_SHARE_DRAWN: 0.6,
  /** how high the dome rises over its span. A drawing choice */
  DOME_DRAWN: 5,
  /** a bacterium of the gut, long and across. A drawing choice: rods of 1-3 um are typical (as in the bilirubin scene) */
  BACTERIUM_DRAWN: [2.6, 0.9] as [number, number],
  /** an antibody or receptor drawn across. A drawing: an antibody is about 10 nm, so these are about a hundred times too large */
  BEAD_DRAWN: 1.0,
  /** the lymph vessel leaving the patch, across. A drawing choice */
  LYMPH_DRAWN: 14,
};

/** Numbers said in the text */
const F = {
  /** IgA secreted into the gut a day, g. measured: "between three and five grams are secreted into the intestinal lumen each day"; "The amount of IgA produced in association with mucosal membranes is greater than all other types of antibody combined"; dimers "covalently linked to one molecule of the J chain"; "The secretory component of sIgA protects the immunoglobulin from being degraded by proteolytic enzymes" (Wikipedia, Immunoglobulin A, opened, CC BY-SA; https://en.wikipedia.org/wiki/Immunoglobulin_A) */
  IGA_G_DAY: [3, 5] as [number, number],
  /** Peyer's patches in man. measured: "About 100 are found in humans", in "the lowest portion of the small intestine, mainly in the distal jejunum and the ileum"; "At least 46% of Peyer's patches are concentrated in the distal 25 cm of ileum" (Van Kruiningen et al. 2002, as cited); the number "peaks at age 15–25 and then declines"; activated lymphocytes "return through the thoracic duct and blood to the gut"; TGF-β drives class switching from IgM to IgA (Wikipedia, Peyer's patch, opened, CC BY-SA; https://en.wikipedia.org/wiki/Peyer%27s_patch) */
  PATCHES: 100, DISTAL_PCT: 46, DISTAL_CM: 25,
  /** M cells and the gut's plasma cells. measured: M cells "present a folded luminal surface instead of the microvilli" and "lack a thick surface of glycocalix"; the gut's plasma cells "exceeds the number of plasma cells in spleen, lymph nodes and bone marrow combined"; secretory IgA coats bacteria, "This is called immune exclusion" (Wikipedia, Gut-associated lymphoid tissue, opened, CC BY-SA; https://en.wikipedia.org/wiki/Gut-associated_lymphoid_tissue). M cells "take up particulate antigens"; dendritic cells "take the antigen to the regional lymph nodes" (OpenStax A&P 2e 21.5, CC BY; https://openstax.org/books/anatomy-and-physiology-2e/pages/21-5-the-immune-response-against-pathogens) */
  GALT: 'Wikipedia, Gut-associated lymphoid tissue',
  /** the polymeric Ig receptor. measured: it carries IgA and IgM from the basolateral to the apical side; "The ligand's J-chain is responsible for the binding of pIgR to its ligand"; its five Ig-like domains; at the apical face "proteolytic cleavage generates either a free secretory component or a secretory component–pIg complex" (Wikipedia, Polymeric immunoglobulin receptor, opened, CC BY-SA; https://en.wikipedia.org/wiki/Polymeric_immunoglobulin_receptor) */
  PIGR_DOMAINS: 5,
};

const H = K.CELL_H, W = K.CELL_W_DRAWN;
/** the dome: its cells from x = DOME_X0 to DOME_X1; the M cell at MX; the villus lining from VX0 */
const DOME_X0 = -80, DOME_X1 = -8, MX = -44, VX0 = 6, NV = 6;
const domeY = (x: number) => K.DOME_DRAWN * (1 - ((x - MX) / ((DOME_X1 - DOME_X0) / 2)) ** 2);
/** the lymph vessel: drawn running from the follicle's flank under the lamina propria, away towards the mesentery (from LYMPH_A to LYMPH_B) */
const PLASMA_AT = [V(VX0 + W * 1.6, -14, 2), V(VX0 + W * 4.2, -17, -2)], LYMPH_A = V(DOME_X1 + 4, -44, -6), LYMPH_B = V(VX0 + NV * W + 4, -44, -6);

function peyer() {
  const { U } = K, rand = rng(73), b = K.BEAD_DRAWN / 2;
  // a lining cell: a box standing on y0, tilted to follow the dome, with its brush border
  // (on the dome the cells fan out, so each is drawn a little wider at its top than at its base, closing the gaps between them)
  const FLARE = 1 + (H * 2 * K.DOME_DRAWN) / ((DOME_X1 - DOME_X0) / 2) ** 2;
  const cellBox = (x: number, y0: number, w: number, tilt: number, flare = 1, depth = 14, zc = 0) => { const g = new THREE.BoxGeometry(w * 0.94, H, depth, 1, 1, 1).translate(0, H / 2, zc), pos = g.attributes.position; for (let i = 0; i < pos.count; i++) if (pos.getY(i) > H / 2) pos.setX(i, pos.getX(i) * flare); g.computeVertexNormals(); return g.rotateZ(tilt).translate(x, y0, 0); };
  const brush = (x: number, y0: number, w: number, tilt: number, n = 6) => merge(Array.from({ length: n * 3 }, (_, k) => { const lx = -w * 0.4 + ((k % n) / (n - 1)) * w * 0.8, lz = (Math.floor(k / n) - 1) * 3.5; return stick(V(lx, H, lz), V(lx, H + MICROVILLUS_UM, lz), 0.22, 4, true).rotateZ(tilt).translate(x, y0, 0); }));
  // ---- the dome: follicle-associated epithelium with one M cell
  const fae: THREE.BufferGeometry[] = [];
  const slope = (x: number) => -Math.atan((2 * K.DOME_DRAWN * (x - MX)) / ((DOME_X1 - DOME_X0) / 2) ** 2);
  for (let x = DOME_X0 + W / 2; x < DOME_X1; x += W) { if (Math.abs(x - MX) < W * 0.6) continue; fae.push(cellBox(x, domeY(x), W, slope(x), FLARE), brush(x, domeY(x), W, slope(x))); }
  // the M cell: thin over a pocket, its top folded (microfolds, no brush border)
  const my = domeY(MX), pocketY = my + 8;
  const mcell = merge([
    box(MX - W / 2 + 0.3, pocketY + 13, -7, MX + W / 2 - 0.3, my + H, 7),
    box(MX - W / 2 + 0.3, my, -7, MX - W / 2 + 1.8, pocketY + 13, 7), box(MX + W / 2 - 1.8, my, -7, MX + W / 2 - 0.3, pocketY + 13, 7),
    ...[-2.5, 0, 2.5].map((dx) => blob(1.1, 0.6, 6, MX + dx, my + H + 0.3, 0, 8)),
  ]);
  const pocket = merge([blob(K.LYMPHOCYTE / 2 * 0.85, K.LYMPHOCYTE / 2, K.LYMPHOCYTE / 2 * 0.85, MX - 0.3, pocketY + 6, 2, 16), blob(K.LYMPHOCYTE / 2 * 0.7, K.LYMPHOCYTE / 2 * 0.8, K.LYMPHOCYTE / 2 * 0.7, MX + 1.2, pocketY - 1, -2.5, 14)]);
  // dendritic cells of the subepithelial dome, one reaching up under the M cell
  const dcs: THREE.BufferGeometry[] = [];
  for (const [x, y, z] of [[MX - 14, -6, 1], [MX + 13, -8, -1], [MX - 1, -2, 3]] as Vec3[]) {
    const c = V(x, y, z), r = K.DENDRITIC_DRAWN / 2;
    dcs.push(blob(r, r * 0.75, r * 0.8, x, y, z, 14));
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.5, e = c.clone().add(V(Math.cos(a) * 8, Math.sin(a) * 4.5, (k % 2) * 2 - 1)); dcs.push(tube([c, c.clone().lerp(e, 0.5).add(V(0, 0.6, 0)), e], 0.45, 5, 3)); }
  }
  // the top of the follicle (its near quarter cut away) and of its germinal centre
  const FR = K.FOLLICLE_R_DRAWN, fc = V(MX, -K.FOLLICLE_TOP_DRAWN - FR, 0);
  // drawn as a section, a slab behind the cells, as on a slide: the circle of the follicle (and of its germinal centre)
  // cut off at the sides of the dome and at the bottom of the view
  const SX0 = DOME_X0 - 12, SX1 = DOME_X1 + 10, SY0 = -K.FOLLICLE_TOP_DRAWN - K.SECTION_DEPTH_DRAWN;
  const section = (r: number, z: number, depth: number) => {
    const pts: THREE.Vector2[] = [], n = 48;
    for (let k = 0; k <= n; k++) { const x = SX0 + (k / n) * (SX1 - SX0), dy = r * r - (x - fc.x) ** 2; pts.push(new THREE.Vector2(x, dy > 0 ? Math.max(SY0, fc.y + Math.sqrt(dy)) : SY0)); }
    pts.push(new THREE.Vector2(SX1, SY0), new THREE.Vector2(SX0, SY0));
    return new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, z);
  };
  // the follicle's face is studded with the small lymphocytes it is packed with (B cells; drawn as low bumps, a few of
  // its many), so that it reads as a mass of cells rather than a plain slab
  const packed: THREE.BufferGeometry[] = [], rp = rng(91);
  for (let k = 0; k < 400 && packed.length < 44; k++) {
    const x = SX0 + 4 + rp() * (SX1 - SX0 - 8), y = SY0 + 4 + rp() * (K.SECTION_DEPTH_DRAWN - 4);
    if ((x - fc.x) ** 2 + (y - fc.y) ** 2 > (FR - 4) ** 2) continue;
    const r = (K.LYMPHOCYTE / 2) * 0.8; packed.push(blob(r, r, r * 0.35, x, y, -9, 8).toNonIndexed());
  }
  const follicle = merge([section(FR, -12, 3), ...packed]), gc = section(FR * K.GC_SHARE_DRAWN, -9.5, 0.6);
  // lymphocytes scattered in the dome, between follicle and lining (B cells, T cells)
  const lymphs: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 40 && lymphs.length < 14; k++) { const x = DOME_X0 + 6 + rand() * (DOME_X1 - DOME_X0 - 12), y = -K.FOLLICLE_TOP_DRAWN + 4 + rand() * 14, z = -5 + rand() * 9; if (Math.abs(x - MX) < 9 && y > -6) continue; const r = K.LYMPHOCYTE / 2 * 0.8; lymphs.push(blob(r, r, r, x, y, z, 10)); }
  // the lymph vessel leaving the patch, running back into the depth
  const lymph = new THREE.CylinderGeometry(K.LYMPH_DRAWN / 2, K.LYMPH_DRAWN / 2, LYMPH_B.x - LYMPH_A.x, 18, 1, true).rotateZ(Math.PI / 2).translate((LYMPH_A.x + LYMPH_B.x) / 2, LYMPH_A.y, LYMPH_A.z);
  // ---- the villus lining at the right: cells, plasma cells below, dIgA, pIgR, vesicles, sIgA
  const vil: THREE.BufferGeometry[] = [], pigr: THREE.BufferGeometry[] = [], vesic: THREE.BufferGeometry[] = [], diga: THREE.BufferGeometry[] = [], siga: THREE.BufferGeometry[] = [];
  const dimer = (p: THREE.Vector3, s = 1) => { const out = [blob(b * s, b * 0.7 * s, b * 0.7 * s, p.x - b * 0.9 * s, p.y, p.z, 7), blob(b * s, b * 0.7 * s, b * 0.7 * s, p.x + b * 0.9 * s, p.y, p.z, 7), blob(b * 0.35 * s, b * 0.35 * s, b * 0.35 * s, p.x, p.y - b * 0.6 * s, p.z, 6)]; return out; };
  for (let k = 0; k < NV; k++) {
    const x = VX0 + W / 2 + k * W;
    vil.push(cellBox(x, 0, W, 0, 1, 9, -2.5), brush(x, 0, W, 0));   // (cut open at the front, so what crosses them shows)
    // pIgR on the basolateral face, vesicles on the way up, released sIgA on top
    for (let j = 0; j < 2; j++) { const px = x - W * 0.25 + j * W * 0.5; pigr.push(stick(V(px, -0.2, 3), V(px, 1.6, 3), 0.28, 5, true), blob(b * 0.6, b * 0.6, b * 0.6, px, 1.9, 3, 6)); }
    for (let j = 0; j < 2; j++) { const p = V(x + (j ? 1.6 : -1.8), 9 + j * 10 + rand() * 4, 3.2); vesic.push(blob(1.3, 1.3, 1.3, p.x, p.y, p.z, 10)); diga.push(...dimer(p, 0.7)); }
    for (let j = 0; j < 2; j++) { const p = V(x + (j ? 2 : -2), H + 2.6 + rand() * 2.5, 2 + rand() * 3); siga.push(...dimer(p), blob(b * 1.4, b * 0.3, b * 0.5, p.x, p.y + b * 0.7, p.z, 6)); }
  }
  // dimeric IgA between the plasma cells and the lining
  for (let k = 0; k < 10; k++) { const p = V(VX0 + 4 + rand() * (NV * W - 8), -8 + rand() * 6, -1 + rand() * 6); diga.push(...dimer(p)); }
  const lp = box(VX0 - 4, -34, -12, VX0 + NV * W + 6, 0, -9);
  const plasma = merge(PLASMA_AT.map((p) => merge([blob(K.PLASMA[0] / 2, K.PLASMA[1] / 2, K.PLASMA[1] / 2, p.x, p.y, p.z, 20)])));
  const plasmaNuc = merge(PLASMA_AT.map((p) => blob(2.6, 2.6, 2.6, p.x - 3.5, p.y, p.z + 2.4, 12)));
  // bacteria in the lumen; those over the villus coated with sIgA, one over the M cell being taken in
  const bact: THREE.BufferGeometry[] = [];
  const rod = (p: THREE.Vector3, a: number) => new THREE.CapsuleGeometry(K.BACTERIUM_DRAWN[1] / 2, K.BACTERIUM_DRAWN[0] - K.BACTERIUM_DRAWN[1], 4, 8).rotateZ(a).translate(p.x, p.y, p.z);
  for (const [x, y, a] of [[VX0 + 10, H + 9, 0.6], [VX0 + 26, H + 11, -0.4], [VX0 + 42, H + 8, 1.2], [MX + 1, domeY(MX) + H + 3.5, 1.5], [MX - 20, domeY(MX - 20) + H + 8, 0.3]] as Vec3[]) bact.push(rod(V(x, y, 3), a));
  for (const [x, y] of [[VX0 + 10, H + 9], [VX0 + 26, H + 11], [VX0 + 42, H + 8]]) for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; siga.push(...dimer(V(x + Math.cos(a) * 2.2, y + Math.sin(a) * 1.4, 3.6), 0.8)); }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const dr = 'drawn about a hundred times too large', c = (x: number, y: number, z: number) => at(V(x, y, z));
  const parts: MicroPart[] = [
    { id: 'micro-pp-fae', name: 'Follicle-associated epithelium (the dome)', kind: `${H} µm tall · few goblet cells`, cls: 'organ', color: [0.55, 0.42, 0.36], geometry: fin(merge(fae)), label: c(DOME_X0 + 6, domeY(DOME_X0 + 6) + H + 5, 4),
      clue: 'The lining that bulges over a ball of B cells in the ileum: thin on mucus, tightly sealed, and studded with cells that sample the lumen.',
      description: `The epithelium over the dome of a Peyer\u2019s patch. It has few goblet cells, so the mucus over it is thin, and the paths between its cells are tightly closed (Wikipedia, Peyer\u2019s patch). Among its enterocytes are the M cells. The patches lie in the distal jejunum and above all the ileum, about ${F.PATCHES} of them in man, at least ${F.DISTAL_PCT} per cent in the last ${F.DISTAL_CM} cm of the ileum; their number peaks between 15 and 25 years of age.` },
    { id: 'micro-pp-mcell', name: 'M cell (microfold cell)', kind: 'over the dome · folds, not microvilli', cls: 'organ', color: [0.85, 0.6, 0.4], geometry: fin(mcell), label: c(MX + 3, my + H + 6, 5),
      clue: 'A lining cell with folds instead of a brush border and no thick sugar coat, hollowed below into a pocket of lymphocytes; it ferries particles from the lumen to the immune cells under it.',
      description: `The microfold (M) cell. "Unlike enterocytes, these M cells present a folded luminal surface instead of the microvilli", and they "lack a thick surface of glycocalix" (${F.GALT}), so particles and microbes reach their surface. They "take up particulate antigens" (OpenStax A&P 2e 21.5) by transcytosis and deliver them into a pocket on their basal side, to lymphocytes and dendritic cells. Some pathogens use the same door: Salmonella typhi and poliovirus target this part of the gut (Wikipedia, Peyer\u2019s patch). Not the Mo cell of the villus scene, which makes motilin.` },
    { id: 'micro-pp-pocket', name: 'Lymphocytes in the M-cell pocket', kind: `${K.LYMPHOCYTE} µm`, cls: 'organ', color: [0.45, 0.55, 0.9], geometry: fin(pocket), label: c(MX - 9, pocketY + 6, 6),
      clue: 'Small round immune cells tucked into a hollow under a sampling cell of the lining, the first to meet what it brings in.',
      description: 'B and T lymphocytes (and dendritic cells) sit in a pocket on the basolateral side of the M cell, so what it carries across has only a short way to go to an antigen-presenting cell (Wikipedia, Peyer\u2019s patch).' },
    { id: 'micro-pp-dc', name: 'Dendritic cells of the dome', kind: `drawn ${K.DENDRITIC_DRAWN} µm bodies`, cls: 'organ', color: [0.5, 0.75, 0.55], geometry: fin(merge(dcs)), label: c(MX - 20, -2, 6),
      clue: 'Branched antigen-presenting cells under the dome that take what the sampling cells bring in and show it to T cells; their signals push B cells towards the antibody class of the linings.',
      description: 'Dendritic cells of the subepithelial dome take up the antigen the M cells deliver (some reach their processes through pores in the M cells into the lumen) and present it to T cells; they "take the antigen to the regional lymph nodes, where an immune response is mounted" (OpenStax A&P 2e 21.5). Their retinoic acid, IL-6 and nitric oxide promote the switch to IgA and give the new B cells their gut-homing molecules (Wikipedia, Peyer\u2019s patch; GALT).' },
    { id: 'micro-pp-lymphs', name: 'B and T cells of the dome', kind: `${K.LYMPHOCYTE} µm`, cls: 'organ', color: [0.55, 0.6, 0.9], geometry: fin(merge(lymphs)), label: c(DOME_X1 - 12, -K.FOLLICLE_TOP_DRAWN + 18, 6),
      clue: 'Small round cells crowding between the lining and the follicle below: those that meet their antigen here start the gut\u2019s antibody response.',
      description: 'Lymphocytes of the dome and of the T-cell zones between follicles. Activated B cells move to the subepithelial dome to meet dendritic cells, then into the follicle (Wikipedia, Peyer\u2019s patch).' },
    { id: 'micro-pp-follicle', name: 'Lymphoid follicle (its top)', kind: 'hundreds of µm across · the top of a section', cls: 'organ', color: [0.09, 0.09, 0.24], geometry: fin(follicle), label: c(DOME_X0 + 2, -K.FOLLICLE_TOP_DRAWN - 30, -8),
      clue: 'A ball of B cells in the wall of the last part of the small intestine, under a bulge of the lining: the inductive site of the gut\u2019s own antibody.',
      description: 'A B-cell follicle of the Peyer\u2019s patch, in the mucosa and extending into the submucosa. Peyer\u2019s patches are "primary inductive sites for antibody production in the gut, specifically IgA" (Wikipedia). Unlike a lymph node, a patch has no afferent lymph vessels: antigen comes in from the lumen, through the M cells, as in the tonsil. Only the top of a section through one follicle is drawn, as on a slide: it is hundreds of micrometres across, and its germinal centre lies deep in it.' },
    { id: 'micro-pp-gc', name: 'Germinal centre (switch to IgA)', kind: `drawn ${K.GC_SHARE_DRAWN} of the follicle's width · its top`, cls: 'organ', color: [0.46, 0.34, 0.66], geometry: fin(gc), label: c(MX + 6, fc.y + FR * K.GC_SHARE_DRAWN + 8, -8),
      clue: 'The core of the follicle where activated B cells multiply, sharpen their antibody and change its class to the one secreted onto linings.',
      description: 'In the germinal centre activated B cells, with T helper cells, multiply and refine their antibody, and switch class from IgM to IgA under TGF-β (Wikipedia, Peyer\u2019s patch). In adults B cells dominate the germinal centres.' },
    { id: 'micro-pp-lymph', name: 'Efferent lymph vessel (to the mesenteric nodes)', kind: `drawn ${K.LYMPH_DRAWN} µm`, cls: 'vein', color: [0.22, 0.23, 0.17], geometry: fin(lymph), open: true, label: c((LYMPH_A.x + LYMPH_B.x) / 2 + 10, LYMPH_A.y - K.LYMPH_DRAWN / 2 - 2, 8),
      clue: 'The channel by which newly switched B cells leave the patch: through the nodes of the mesentery, the thoracic duct and the blood, they come back to the lining of the gut.',
      description: 'Lymph leaves the patch to the mesenteric lymph nodes, where the response is amplified; the activated lymphocytes "return through the thoracic duct and blood to the gut" (Wikipedia, Peyer\u2019s patch) and settle in the lamina propria of the whole gut as IgA plasma cells. Drawn as a short piece.' },
    { id: 'micro-pp-villus', name: 'Villus lining (makes the receptor)', kind: `${H} µm tall · drawn ${W} µm wide`, cls: 'organ', color: [0.5, 0.42, 0.32], geometry: fin(merge(vil)), label: c(VX0 + NV * W - 4, H + 5, 7),
      clue: 'The absorptive cells beside the patch, which carry the gut\u2019s antibody from the tissue below out to the lumen.',
      description: 'Enterocytes of a villus (and of the crypts) beside the patch. Besides absorbing food (see the absorptive cell scene), they make the polymeric Ig receptor and carry dimeric IgA across themselves, base to top: transcytosis. Drawn cut open at the front, so that the receptor and its vesicles show.' },
    { id: 'micro-pp-lp', name: 'Lamina propria', kind: 'connective tissue under the lining · drawn as a backdrop', cls: 'organ', color: [0.42, 0.3, 0.32], geometry: fin(lp), label: c(VX0 + NV * W + 4, -30, -8),
      clue: 'The loose connective tissue just under the gut\u2019s lining, where the antibody-secreting cells of the gut live, and from where the antibody is carried out.',
      description: 'The loose connective tissue of the mucosa under the epithelium, with capillaries, lacteals and many immune cells: most of the gut\u2019s IgA plasma cells live here, all along the intestine. Drawn as a flat backdrop behind the cells.' },
    { id: 'micro-pp-plasma', name: 'IgA plasma cells (lamina propria)', kind: `${K.PLASMA[0]} × ${K.PLASMA[1]} µm`, cls: 'organ', color: [0.4, 0.55, 0.85], geometry: fin(merge([plasma, plasmaNuc])), label: c(PLASMA_AT[0].x - 6, PLASMA_AT[0].y - 7, 6),
      clue: 'Antibody factories under the lining of the gut, more of them than in the spleen, lymph nodes and marrow together, secreting pairs of antibody joined by a small chain.',
      description: `Plasma cells of the lamina propria, descended from B cells switched to IgA in the patches. There are more of them in the gut than "in spleen, lymph nodes and bone marrow combined" (${F.GALT}), and they make more antibody than is made of any other class (IgG is still the commonest antibody in the blood): "The amount of IgA produced in association with mucosal membranes is greater than all other types of antibody combined" (Wikipedia, Immunoglobulin A). The nucleus is drawn off-centre, as it is.` },
    { id: 'micro-pp-diga', name: 'Dimeric IgA with J chain', kind: `two IgA joined by the J chain · ${dr}`, cls: 'organ', color: [0.95, 0.7, 0.3], geometry: fin(merge(diga)), label: c(VX0 + NV * W + 3, -6, 6),
      clue: 'Two antibodies of the lining class joined tail to tail by a small linking peptide, secreted into the tissue under the lining.',
      description: 'The plasma cell joins two IgA monomers by their tails with one J chain before it secretes them: IgA dimers are "covalently linked to one molecule of the J chain" (Wikipedia, Immunoglobulin A). The J chain is what the receptor on the lining recognises: "The ligand\u2019s J-chain is responsible for the binding of pIgR to its ligand" (Wikipedia, Polymeric immunoglobulin receptor). IgM pentamers, which also have a J chain, are carried the same way.' },
    { id: 'micro-pp-pigr', name: 'Polymeric Ig receptor (pIgR)', kind: `on the basolateral face · ${dr}`, cls: 'organ', color: [0.4, 0.85, 0.5], geometry: fin(merge(pigr)), label: c(VX0 + 2, -5, 4),
      clue: 'A membrane protein on the underside of the gut\u2019s absorptive cells that catches antibody dimers by their linking chain and carries them across the cell.',
      description: `The polymeric immunoglobulin receptor, with ${F.PIGR_DOMAINS} Ig-like domains outside the cell, on the basolateral membrane of the lining cells. It binds dimeric IgA (and IgM) by the J chain, is taken in by clathrin-coated pits, and is carried in vesicles to the apical face (Wikipedia, Polymeric immunoglobulin receptor).` },
    { id: 'micro-pp-vesicles', name: 'Transcytotic vesicles', kind: 'carrying IgA across the cell', cls: 'organ', color: [0.8, 0.85, 0.95], geometry: fin(merge(vesic)), label: c(VX0 + W * 2.5 + 3, 24, 6),
      clue: 'Small membrane bubbles carrying antibody bound to its receptor from the base of a lining cell to its top, without ever opening into the cell.',
      description: 'Transcytosis: the receptor with its IgA travels inside vesicles from the basolateral to the apical membrane. The antibody never enters the cytosol.' },
    { id: 'micro-pp-siga', name: 'Secretory IgA (with secretory component)', kind: `in the mucus and lumen · ${dr}`, cls: 'organ', color: [1, 0.85, 0.4], geometry: fin(merge(siga)), label: c(VX0 + 34, H + 15, 5),
      clue: 'The antibody of the gut lumen: a pair joined by a small chain and wrapped in a piece of the receptor that carried it out, which shields it from digestion.',
      description: `At the apical membrane the receptor is cut: "proteolytic cleavage generates either a free secretory component or a secretory component–pIg complex" (Wikipedia, pIgR). The piece of receptor left on the IgA is the secretory component, which "protects the immunoglobulin from being degraded by proteolytic enzymes" (Wikipedia, Immunoglobulin A). ${F.IGA_G_DAY[0]} to ${F.IGA_G_DAY[1]} g are secreted into the gut each day. It coats bacteria and toxins in the mucus and keeps them off the lining: "immune exclusion" (${F.GALT}). The same IgA is in tears, saliva and breast milk, which protects the infant\u2019s gut.` },
    { id: 'micro-pp-bacteria', name: 'Bacteria in the lumen', kind: `drawn ${K.BACTERIUM_DRAWN[0]} µm rods`, cls: 'organ', color: [0.55, 0.65, 0.4], geometry: fin(merge(bact)), label: c(VX0 + 48, H + 12, 4),
      clue: 'Microbes of the gut: most are harmless; those over the dome are sampled, those over the villi are coated with antibody and held off the lining.',
      description: 'Bacteria of the gut lumen. Over the dome, an M cell takes one in for the immune cells below; over the villi, those coated with secretory IgA are held in the mucus and cleared.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size. The lining cells are ${H} µm tall, as in the villus scene, but drawn ${W} µm wide, wider than life, so that each can be seen; a lymphocyte is ${K.LYMPHOCYTE} µm and a plasma cell ${K.PLASMA[0]} × ${K.PLASMA[1]} µm.`,
    `Off scale: the antibodies and receptors are beads about ${K.BEAD_DRAWN} µm across, about a hundred times too large; the follicle is drawn as the top of a section, a flat slab behind the cells studded with a few of its lymphocytes, and the dome is lower and the lining flatter than in life. The villus beside the dome stands for the villi round a patch; its height is not drawn. The microvilli are ${MICROVILLUS_UM} µm long, as in the absorptive cell scene, but drawn about four times too thick and far fewer.`,
    'Simplified: one M cell, a few dendritic cells and lymphocytes stand for many; the T-cell zones between follicles, the high endothelial venules and the mucus layer are not drawn.',
  ];
  return { parts, facts };
}

/** how long the sequence stands for, days, and how long it plays. A drawing choice: no single time course was opened */
const SEQ = { DAYS_DRAWN: 7, SHOWN_DRAWN: 40 };
function induction(): Motion {
  const lit = (part: string, col: Vec3, a: number, b: number, c2: number, d: number, amount = 0.8, glow = 0.6): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: col, tint: 0 }, { at: b, color: col, tint: amount }, { at: c2, color: col, tint: amount }, { at: d, color: col, tint: 0 }] });
  const P = [0, 0.14, 0.3, 0.46, 0.62, 0.8];
  const my = domeY(MX), pocketY = my + 8;
  const throughM: Vec3 = [MX + 1, my + H + 3.5, 3];
  const antigen: Vec3[] = [throughM, [MX, my + H - 2, 3], [MX - 0.5, pocketY + 10, 3], [MX - 1, pocketY + 2, 3], [MX - 1, -2, 3]];
  const gcTop = -K.FOLLICLE_TOP_DRAWN - K.FOLLICLE_R_DRAWN * (1 - K.GC_SHARE_DRAWN);
  const toFollicle: Vec3[][] = [[[MX - 1, -2, 3], [MX - 8, -14, 3], [MX - 4, -K.FOLLICLE_TOP_DRAWN - 30, -6], [MX + 2, gcTop - 6, -8]]];
  const leave: Vec3[] = [[MX + 2, gcTop - 6, -8], [MX + 24, gcTop + 8, -6], [LYMPH_A.x, LYMPH_A.y, LYMPH_A.z], [LYMPH_B.x, LYMPH_B.y, LYMPH_B.z]];
  const secrete: Vec3[][] = PLASMA_AT.map((p, k) => [[p.x + 3, p.y + 4, p.z], [p.x + 2 + k * 6, -5, 3], [VX0 + W * (1.5 + k * 2.5), -0.5, 3]]);
  const across: Vec3[][] = [0, 1, 2, 3].map((k) => { const x = VX0 + W / 2 + (k + 1) * W - W * 0.25; return [[x, 1, 3], [x - 0.5, 12, 3.2], [x + 0.5, 24, 3.2], [x, H + 0.5, 3]]; });
  const coat: Vec3[][] = [0, 1, 2].map((k) => [[VX0 + W * (1 + k * 2), H + 1, 3], [VX0 + 6 + k * 16, H + 5, 3.4], [VX0 + 10 + k * 16, H + 8.6, 3.6]]);
  const tracks: Track[] = [
    lit('Bacteria in the lumen', [0.75, 1, 0.45], 0, 0.01, P[1] - 0.02, P[1]),
    lit('M cell (microfold cell)', [1, 0.7, 0.4], 0.01, 0.03, P[1] + 0.06, P[1] + 0.08),
    lit('Lymphocytes in the M-cell pocket', [0.55, 0.7, 1], P[1] - 0.04, P[1] - 0.02, P[2] - 0.02, P[2]),
    lit('Dendritic cells of the dome', [0.6, 1, 0.6], P[1], P[1] + 0.02, P[2] - 0.01, P[2] + 0.02),
    lit('B and T cells of the dome', [0.65, 0.75, 1], P[1] + 0.04, P[1] + 0.06, P[2] - 0.01, P[2] + 0.02, 0.6),
    lit('Germinal centre (switch to IgA)', [0.8, 0.6, 1], P[2], P[2] + 0.02, P[3] - 0.01, P[3] + 0.02, 0.7, 0.4),
    lit('Efferent lymph vessel (to the mesenteric nodes)', [1, 1, 0.7], P[2] + 0.06, P[2] + 0.08, P[3] - 0.01, P[3] + 0.02, 0.6),
    lit('IgA plasma cells (lamina propria)', [0.5, 0.7, 1], P[3], P[3] + 0.02, P[4] - 0.01, P[4] + 0.02),
    lit('Dimeric IgA with J chain', [1, 0.75, 0.3], P[3] + 0.04, P[3] + 0.06, P[4] + 0.06, P[4] + 0.08),
    lit('Polymeric Ig receptor (pIgR)', [0.45, 1, 0.55], P[4], P[4] + 0.02, P[5] - 0.01, P[5] + 0.02),
    lit('Transcytotic vesicles', [0.9, 0.95, 1], P[4] + 0.04, P[4] + 0.06, P[5] - 0.01, P[5] + 0.02, 0.6),
    lit('Secretory IgA (with secretory component)', [1, 0.9, 0.4], P[5], P[5] + 0.02, 0.99, 1),
    { kind: 'flow', name: 'Antigen taken in by the M cell (a marker)', paths: [antigen], count: 6, radius: 0.6, colors: [[0.6, 1, 0.4]], emit: [0.01, P[1] + 0.06], life: 0.07, brightness: 1.4 },
    { kind: 'flow', name: 'Antigen to the follicle (a marker)', paths: toFollicle, count: 6, radius: 0.6, colors: [[0.6, 1, 0.4]], emit: [P[1] + 0.02, P[2] - 0.02], life: 0.06, brightness: 1.4 },
    { kind: 'flow', name: 'IgA B cells leaving by lymph (a marker)', paths: [leave], count: 6, radius: 1.2, colors: [[0.6, 0.65, 1]], emit: [P[2] + 0.05, P[3] - 0.01], life: 0.06, brightness: 1.3 },
    { kind: 'flow', name: 'Dimeric IgA secreted (a marker)', paths: secrete, count: 12, radius: 0.55, colors: [[1, 0.75, 0.3]], emit: [P[3] + 0.04, P[4] - 0.01], life: 0.06, brightness: 1.4 },
    { kind: 'flow', name: 'IgA carried across on pIgR (a marker)', paths: across, count: 12, radius: 0.55, colors: [[1, 0.75, 0.3], [0.5, 1, 0.55], [1, 0.9, 0.45]], emit: [P[4] + 0.02, P[5] - 0.01], life: 0.07, brightness: 1.4 },
    { kind: 'flow', name: 'Secretory IgA onto bacteria (a marker)', paths: coat, count: 9, radius: 0.55, colors: [[1, 0.9, 0.4]], emit: [P[5] + 0.01, 0.97], life: 0.07, brightness: 1.4 },
    {
      kind: 'readout', note: 'Steady values from Wikipedia (Immunoglobulin A; Peyer\u2019s patch); nothing here is computed.',
      items: [
        { label: 'IgA secreted into the gut', unit: 'g a day', text: `${F.IGA_G_DAY[0]}–${F.IGA_G_DAY[1]}` },
        { label: "Peyer's patches in man", unit: '', text: `about ${F.PATCHES}` },
        { label: `In the last ${F.DISTAL_CM} cm of ileum`, unit: '%', text: `at least ${F.DISTAL_PCT}` },
      ],
    },
  ];
  return {
    kind: 'schematic', seconds: SEQ.DAYS_DRAWN * 86400, shown: SEQ.SHOWN_DRAWN, loop: false, uneven: true, span: 'From a microbe sampled to IgA in the lumen',
    units: { per: K.U, origin: [0, 1.2, 0] },
    note: 'A diagram of the order of events, drawn on the parts of this scene (OpenStax A&P 2e 21.5; Wikipedia: Peyer\u2019s patch, Gut-associated lymphoid tissue, Immunoglobulin A, Polymeric immunoglobulin receptor). The beads are markers, drawn, not counted, and far larger than molecules. The plasma cells at the right are not the offspring of the B cells shown leaving: those take days and travel through the body.',
    scale: `Not timed: the first steps take minutes to hours, the switch and the return of the new plasma cells days (about ${SEQ.DAYS_DRAWN} days are said here, a drawing choice), while transcytosis takes minutes. Each step is shown for about the same time, which it is not.`,
    phases: [
      { at: P[0], name: 'An M cell samples the lumen', look: ['M cell (microfold cell)', 'Bacteria in the lumen', 'Follicle-associated epithelium (the dome)'],
        text: 'Over the follicles of a Peyer\u2019s patch the lining is thin on mucus and dotted with M (microfold) cells, which have folds instead of a brush border and no thick sugar coat. An M cell takes in particles and microbes from the lumen and carries them across itself, by transcytosis, to the pocket on its far side (OpenStax A&P 2e 21.5).' },
      { at: P[1], name: 'Dendritic cells take it and show it to T cells', look: ['Lymphocytes in the M-cell pocket', 'Dendritic cells of the dome', 'B and T cells of the dome'],
        text: 'Lymphocytes and dendritic cells wait in the M cell\u2019s pocket and in the dome beneath. Dendritic cells take up the antigen and present it to T helper cells; B cells that recognise it are activated with the T cells\u2019 help.' },
      { at: P[2], name: 'In the germinal centre, B cells switch to IgA', look: ['Germinal centre (switch to IgA)', 'Lymphoid follicle (its top)', 'Efferent lymph vessel (to the mesenteric nodes)'],
        text: 'Activated B cells enter the follicle\u2019s germinal centre, multiply and switch class from IgM to IgA under TGF-β, helped by the dendritic cells\u2019 retinoic acid and IL-6, which also give them gut-homing molecules (Wikipedia, Peyer\u2019s patch; GALT). They leave by the lymph to the mesenteric nodes, then "return through the thoracic duct and blood to the gut".' },
      { at: P[3], name: 'Plasma cells make dimeric IgA', look: ['IgA plasma cells (lamina propria)', 'Dimeric IgA with J chain'],
        text: 'Back in the lamina propria, all along the gut, they become plasma cells, more than in the spleen, nodes and marrow together. Each secretes IgA as dimers, two monomers joined tail to tail by one J chain, into the tissue under the lining.' },
      { at: P[4], name: 'pIgR carries it across the lining', look: ['Polymeric Ig receptor (pIgR)', 'Transcytotic vesicles', 'Villus lining (makes the receptor)'],
        text: 'The polymeric Ig receptor on the basolateral face of the lining cells binds the dimer by its J chain. The pair is taken in and carried in vesicles to the apical face: transcytosis, the reverse direction from the M cell\u2019s.' },
      { at: P[5], name: 'Cut free: secretory IgA in the lumen', look: ['Secretory IgA (with secretory component)', 'Bacteria in the lumen'],
        text: `At the apical membrane the receptor is cut, and the piece that stays on the IgA, the secretory component, shields it from the gut\u2019s proteases. Secretory IgA (${F.IGA_G_DAY[0]} to ${F.IGA_G_DAY[1]} g a day) coats bacteria and toxins in the mucus and keeps them off the lining, without inflammation: immune exclusion. It is also in tears, saliva and breast milk.` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'peyer', title: 'Peyer\'s patch and secretory IgA', view: [0.15, 0.45, 1], build: peyer, motion: induction(), study: ['immune', 'digestive'],
  names: ["Follicle-associated epithelium (the dome)", "M cell (microfold cell)", "Lymphocytes in the M-cell pocket", "Dendritic cells of the dome", "B and T cells of the dome", "Lymphoid follicle (its top)", "Germinal centre (switch to IgA)", "Efferent lymph vessel (to the mesenteric nodes)", "Villus lining (makes the receptor)", "Lamina propria", "IgA plasma cells (lamina propria)", "Dimeric IgA with J chain", "Polymeric Ig receptor (pIgR)", "Transcytotic vesicles", "Secretory IgA (with secretory component)", "Bacteria in the lumen"],
  of: () => false,
  blurb: "A Peyer's patch of the ileum: the dome with its M (microfold) cell, the dendritic cells and the follicle where B cells switch to IgA; and beside it plasma cells making dimeric IgA with its J chain, the polymeric Ig receptor carrying it across the lining, and secretory IgA coating bacteria in the lumen.",
};
