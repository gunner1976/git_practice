import * as THREE from 'three';
import { blob, rng, merge, V, tube, box, plate, type MicroPart, type MicroScene, type Motion, type Key, type Vec3 } from './kit.ts';

/**
 * The cornea and the lens, side by side at one enlargement: a full-thickness block of the central cornea (its five layers)
 * and a block of the lens's outer cortex cut across its fibres. In micrometres, then enlarged by one factor. Sources
 * opened: Sridhar 2018, Anatomy of cornea and ocular surface, Indian J Ophthalmol 66:190 (CC BY-NC-SA 3.0;
 * https://pmc.ncbi.nlm.nih.gov/articles/PMC5819093/); Costello et al. 2013, Ultrastructural analysis of the human lens fiber
 * cell remodeling zone, Exp Eye Res (human donor lenses; author manuscript, PMC3887450; facts only); Wikipedia, Cornea and
 * Lens (vertebrate anatomy) (last resort, for what the two papers do not give).
 */
const K = {
  /** metres of the scene per micrometre: 500 times life size */
  U: 5e-4,
  /** the whole cornea at its centre. measured: "central corneal thickness in normal eyes is found to range from 551 to 565" um (Sridhar 2018, PMC5819093) */
  CORNEA: 556,
  /** the epithelium. measured: about 50 um, "composed fairly uniformly of 5–7 layers of cells" at the centre (Sridhar 2018) */
  EPI: 50, EPI_LAYERS: 6,
  /** Bowman's layer. measured: "a 12 μ structure", which does not regenerate (Sridhar 2018) */
  BOWMAN: 12,
  /** Descemet's membrane. measured: "a 7 μ structure", up to about 10 um with age (Sridhar 2018) */
  DESCEMET: 7,
  /** the endothelium. measured: "a single layer, 5 μ thick structure"; 3500 cells/mm2 at birth, falling about 0.6 % a year in the centre (Sridhar 2018) */
  ENDO: 5, ENDO_DENSITY: 3500, ENDO_LOSS_PCT: 0.6,
  /** the stroma's lamellae. measured: "200–250 distinct lamellae", each up to 2 um thick; the stroma is about 80-85 % of the thickness (Sridhar 2018). Drawn: 24 lamellae, each standing for about ten */
  LAMELLAE: [200, 250] as [number, number], LAMELLAE_DRAWN: 24,
  /** the spacing of the stroma's collagen fibrils that keeps it clear. measured: under 200 nm (Wikipedia, Cornea, last resort, attributed there to Goldman and Benedek) */
  FIBRIL_SPACING_NM: 200,
  /** the cornea's refractive index, and the lens's. measured: cornea 1.376; lens about 1.406 in the centre to 1.386 in the less dense layers (Wikipedia, Cornea; Lens (vertebrate anatomy); last resort) */
  N_CORNEA: 1.376, N_LENS: [1.386, 1.406] as [number, number],
  /** the lens capsule. measured: 10 um thick where imaged near the equator (Costello et al. 2013); 2-28 um over the lens, thickest near the equator (Wikipedia, Lens) */
  CAPSULE: 10,
  /** a lens fibre in cross-section. measured: "classical flattened hexagonal cross-sections with dimensions about 2 µm × 10 µm" (Costello et al. 2013, human lenses) */
  FIBRE: [10, 2] as [number, number],
  /** crystallins, as a share of the lens's protein. measured: "over 90%" (Wikipedia, Lens, last resort) */
  CRYSTALLIN_PCT: 90,
  /** a cell of the lens epithelium, tall and wide (um). Drawn: a single cuboidal layer; no size was found in the sources opened */
  LENS_EPI_DRAWN: [12, 10] as [number, number],
  /** the blocks: widths and slice (um). Drawn; the lens block is the outer 150 um of a lens about 4 mm thick and 10 mm across (Wikipedia, Lens) */
  CORNEA_W_DRAWN: 300, LENS_W_DRAWN: 220, LENS_DEPTH_DRAWN: 150, SLICE_DRAWN: 60,
  /** how much the stroma is drawn swelling when the endothelial pump fails, as a share of its thickness. Drawn */
  OEDEMA_DRAWN: 0.15,
};

/** the layout (um): the cornea on the left, its back (endothelium) at y = 0, its front at y = CORNEA; the lens on the right */
const CX = -K.CORNEA_W_DRAWN / 2 - 30, LX = K.LENS_W_DRAWN / 2 + 30, Z = K.SLICE_DRAWN;
const Y_DES = K.ENDO, Y_STROMA = Y_DES + K.DESCEMET, Y_BOW = K.CORNEA - K.EPI - K.BOWMAN, Y_EPI = K.CORNEA - K.EPI;
const L_TOP = 470, L_EPI = L_TOP - K.CAPSULE, L_FIB = L_EPI - K.LENS_EPI_DRAWN[0], L_BOT = L_TOP - K.LENS_DEPTH_DRAWN, L_YOUNG = L_FIB - 50;
/** the endothelial cell, across its flats (um), computed from the density: a regular hexagon of area 1e6 / density um2 (about 18 um) */
const ENDO_W = Math.sqrt(3) * Math.sqrt((2 * 1e6) / K.ENDO_DENSITY / (3 * Math.sqrt(3)));

function cornea() {
  const { U } = K, rand = rng(733), W = K.CORNEA_W_DRAWN, x0 = CX - W / 2, x1 = CX + W / 2;
  // ---- the cornea, front to back
  const epi: THREE.BufferGeometry[] = [box(x0, Y_EPI, -Z, x1, K.CORNEA, -2)], rowH = K.EPI / K.EPI_LAYERS;
  for (let r = 0; r < K.EPI_LAYERS; r++) {
    const y = Y_EPI + rowH * (r + 0.5), flat = r / (K.EPI_LAYERS - 1), w = 9 + 22 * flat * flat, h = rowH * (r === 0 ? 0.62 : 0.5 - 0.15 * flat);
    for (let x = x0 + w / 2 + (r % 2) * w * 0.5; x < x1 - w / 2; x += w * 1.02) epi.push(blob(w / 2, h, 3, x, y, -1, 10));
  }
  const bow = box(x0, Y_BOW, -Z, x1, Y_EPI, 0);
  const lam: THREE.BufferGeometry[] = [], ker: THREE.BufferGeometry[] = [], lh = (Y_BOW - Y_STROMA) / K.LAMELLAE_DRAWN;
  for (let i = 0; i < K.LAMELLAE_DRAWN; i++) {
    const y0 = Y_STROMA + i * lh, y1 = y0 + lh - 1.2;
    lam.push(box(x0, y0, -Z, x1, y1, 0));
    // alternate lamellae run along the cut face (fine lines) or across it (fibril bundles cut end-on, as dots)
    if (i % 2) for (const f of [0.3, 0.7]) lam.push(tube([V(x0 + 1, y0 + (y1 - y0) * f, 0.4), V(x1 - 1, y0 + (y1 - y0) * f + (rand() - 0.5) * 2, 0.4)], 0.6, 4, 2));
    else for (let x = x0 + 4; x < x1 - 3; x += 7) lam.push(blob(1.6, 1.6, 0.6, x + (rand() - 0.5) * 2, (y0 + y1) / 2, 0.2, 5));
    if (i < K.LAMELLAE_DRAWN - 1) for (let k = 0; k < 3; k++) ker.push(blob(16 + rand() * 8, 1.4, 4, x0 + 40 + k * 100 + (rand() - 0.5) * 40, y1 + 0.6, 0.6, 10));
  }
  const des = box(x0, Y_DES, -Z, x1, Y_STROMA, 0);
  const endo: THREE.BufferGeometry[] = [box(x0, 0, -Z, x1, Y_DES, -1)];
  for (let x = x0 + ENDO_W / 2; x < x1; x += ENDO_W) endo.push(blob(ENDO_W / 2 - 0.6, K.ENDO / 2, 2.5, x, K.ENDO / 2, -0.6, 10), blob(4, 1.6, 1, x, K.ENDO / 2, 1.4, 8));
  // ---- the lens, cut across its fibres near the equator: capsule, epithelium, then the fibres in radial columns
  const lx0 = LX - K.LENS_W_DRAWN / 2, lx1 = LX + K.LENS_W_DRAWN / 2;
  const cap = box(lx0, L_EPI, -Z, lx1, L_TOP, 0), lepi: THREE.BufferGeometry[] = [], lepiN: THREE.BufferGeometry[] = [];
  for (let x = lx0 + K.LENS_EPI_DRAWN[1] / 2; x < lx1; x += K.LENS_EPI_DRAWN[1]) { lepi.push(box(x - K.LENS_EPI_DRAWN[1] / 2 + 0.4, L_FIB, -Z, x + K.LENS_EPI_DRAWN[1] / 2 - 0.4, L_EPI, 0)); lepiN.push(blob(3, 3.4, 1, x, (L_FIB + L_EPI) / 2, 0.6, 8)); }
  const [fw, fh] = K.FIBRE, hex = (x: number, y: number) => plate([[-fw / 2, 0], [-fw / 2 + fh / 2, fh / 2], [fw / 2 - fh / 2, fh / 2], [fw / 2, 0], [fw / 2 - fh / 2, -fh / 2], [-fw / 2 + fh / 2, -fh / 2]].map(([u, v]) => new THREE.Vector2(x + u * 0.96, y + v * 0.86)), -Z, 0);
  const young: THREE.BufferGeometry[] = [], mature: THREE.BufferGeometry[] = [], fibN: THREE.BufferGeometry[] = [];
  let row = 0;
  for (let y = L_FIB - fh / 2; y > L_BOT; y -= fh, row++) for (let x = lx0 + fw / 2 + (row % 2) * fw / 2; x < lx1 - fw / 2; x += fw) {
    if (y > L_YOUNG) { young.push(hex(x, y)); if (rand() < 0.05 * (y - L_YOUNG) / (L_FIB - L_YOUNG) + 0.01) fibN.push(blob(3.2, 0.8, 0.6, x, y, 0.3, 8)); } else mature.push(hex(x, y));
  }

  const lift = 1.2 - (K.CORNEA / 2) * U, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (x: number, y: number, z = 1) => new THREE.Vector3(x * U, y * U + lift, z * U);
  const parts: MicroPart[] = [
    { id: 'micro-co-epi', name: 'Corneal epithelium', kind: `${K.EPI} µm · ${K.EPI_LAYERS} layers of cells`, cls: 'organ', color: [0.66, 0.46, 0.46], geometry: fin(merge(epi)), label: at(x0 + 40, Y_EPI + K.EPI * 0.6),
      clue: 'The outermost layer of the clear window of the eye: a few layers of cells, renewed about every week (its cells live 7 to 10 days), very richly supplied with pain fibres.',
      description: `Non-keratinised stratified squamous epithelium, about ${K.EPI} µm and ${K.EPI_LAYERS - 1} to ${K.EPI_LAYERS + 1} cells thick at the centre (Sridhar 2018): columnar basal cells on a basement membrane, wing cells, then flat surface cells with microvilli that hold the tear film. It renews itself from stem cells at the limbus, the rim where cornea meets sclera, and heals a scratch within a day or two. It is the most densely innervated surface of the body (free endings of the ophthalmic nerve, V1): touching it starts the blink (corneal) reflex.` },
    { id: 'micro-co-bowman', name: "Bowman's layer", kind: `${K.BOWMAN} µm · acellular`, cls: 'organ', color: [0.66, 0.6, 0.46], geometry: fin(bow), label: at(x1 - 30, Y_BOW + K.BOWMAN / 2),
      clue: 'A thin layer without cells just under the outer covering: matted collagen that does not grow back, so a wound through it leaves a scar.',
      description: `A ${K.BOWMAN} µm layer without cells under the epithelium's basement membrane: randomly arranged collagen fibrils, the condensed front of the stroma. It does not regenerate (Sridhar 2018): an injury through it heals with a scar. Surface laser surgery (PRK) that reshapes the cornea removes it in the zone treated; in LASIK it is lifted with a flap and laid back.` },
    { id: 'micro-co-stroma', name: 'Stroma (collagen lamellae)', kind: `80–85 % of the thickness · ${K.LAMELLAE[0]}–${K.LAMELLAE[1]} lamellae, ${K.LAMELLAE_DRAWN} drawn`, cls: 'organ', color: [0.46, 0.47, 0.54], geometry: fin(merge(lam)), label: at(CX, Y_STROMA + (Y_BOW - Y_STROMA) * 0.45),
      clue: 'The thick middle of the clear window: hundreds of sheets of collagen, the fibres parallel within a sheet and crossing from sheet to sheet, spaced so evenly that light passes straight through.',
      description: `Most of the cornea's thickness: ${K.LAMELLAE[0]} to ${K.LAMELLAE[1]} lamellae (Sridhar 2018), each a sheet of parallel type I collagen fibrils of one uniform diameter, the sheets crossing at angles (here alternate ones run along the cut face, as lines, and across it, cut end-on, as dots). Why it is clear: the fibrils are thin, of one size, and spaced evenly at less than ${K.FIBRIL_SPACING_NM} nm, well under the wavelength of light, so the light they scatter cancels out; there are no blood vessels, and the water content is held low. Its curvature does most of the eye's focusing: the cornea gives about two thirds of the eye's optical power (refractive index ${K.N_CORNEA}; Wikipedia). Drawn: ${K.LAMELLAE_DRAWN} lamellae, each standing for about ten.` },
    { id: 'micro-co-kerat', name: 'Keratocytes', kind: 'flat cells between the lamellae', cls: 'organ', color: [0.32, 0.2, 0.42], geometry: fin(merge(ker)), label: at(x0 + 140, Y_STROMA + lh * 10),
      clue: 'Flattened cells lying between the collagen sheets, which make and maintain them; when wounded they turn into scar-forming cells.',
      description: 'The cells of the stroma, flattened between the lamellae and joined by long processes. They make and maintain the collagen and proteoglycans that keep the fibrils evenly spaced; their own cytoplasm is packed with proteins (crystallins of their own) that keep the cells themselves from scattering light. After a deep wound they become fibroblasts and myofibroblasts, and the scar they make is opaque.' },
    { id: 'micro-co-desc', name: "Descemet's membrane", kind: `${K.DESCEMET} µm · the endothelium's basement membrane`, cls: 'organ', color: [0.7, 0.58, 0.32], geometry: fin(des), label: at(x1 - 40, Y_DES + K.DESCEMET / 2),
      clue: 'A thin, tough basement membrane laid down by the single layer of cells on the back of the clear window; it thickens throughout life.',
      description: `The basement membrane made by the endothelium, about ${K.DESCEMET} µm in a young adult and up to about 10 µm later (Sridhar 2018): it keeps thickening because the endothelium keeps adding to it. Copper deposits here in Wilson disease make the Kayser–Fleischer ring at the rim of the cornea.` },
    { id: 'micro-co-endo', name: 'Corneal endothelium', kind: `${K.ENDO} µm · one layer · about ${Math.round(ENDO_W)} µm across (computed from ${K.ENDO_DENSITY} cells/mm²)`, cls: 'vein', color: [0.3, 0.45, 0.72], geometry: fin(merge(endo)), label: at(CX - 60, 0),
      clue: 'A single layer of flat cells on the back of the clear window, bathed by the fluid of the front chamber; their pumps keep the window from swelling with water.',
      description: `A single layer of flat, hexagonal cells, ${K.ENDO} µm thick (Sridhar 2018), on the back of the cornea, facing the aqueous humour. It is leaky to the aqueous, and it pumps: Na⁺/K⁺-ATPase and bicarbonate transport in its cells move ions, and water follows them, out of the stroma (the pump-leak balance). That keeps the stroma at the low water content that its transparency needs (Sridhar: "an endothelial pump which regulates water content"). There are about ${K.ENDO_DENSITY.toLocaleString()} cells per mm² at birth, falling about ${K.ENDO_LOSS_PCT} % a year (Sridhar): its cells hardly divide in an adult, so the layer is not renewed. The size drawn is worked out from that density.` },
    { id: 'micro-co-capsule', name: 'Lens capsule', kind: `${K.CAPSULE} µm here (2–28 µm over the lens)`, cls: 'organ', color: [0.5, 0.55, 0.68], geometry: fin(cap), label: at(lx1 - 30, L_EPI + K.CAPSULE / 2),
      clue: 'The thick, elastic, cell-free coat round the whole lens, to which the suspensory fibres are attached.',
      description: `The lens's basement membrane, the thickest in the body: ${K.CAPSULE} µm where Costello and others imaged it near the equator, 2 to 28 µm over the lens, thinnest at the back (Wikipedia). It is elastic: when the ciliary muscle contracts and the zonular fibres slacken, the capsule moulds the lens rounder for near vision (accommodation). In cataract surgery it is opened in front, the lens is removed, and a plastic lens is set inside the capsular bag that remains.` },
    { id: 'micro-co-lepi', name: 'Lens epithelium', kind: 'one layer, on the front of the lens only', cls: 'organ', color: [0.38, 0.45, 0.68], geometry: fin(merge([...lepi, ...lepiN])), label: at(lx0 + 40, (L_FIB + L_EPI) / 2),
      clue: 'A single layer of cube-shaped cells under the front of the lens coat; at the rim they divide and lengthen into the fibres.',
      description: 'A single layer of cuboidal cells under the capsule, on the front of the lens only (Wikipedia, Lens). Their Na⁺/K⁺ pumps keep the ionic balance and volume of the whole lens. At the equator they divide and turn into fibres, which are laid down over the older ones, so the lens grows all through life. The cell size here is drawn.' },
    { id: 'micro-co-young', name: 'Young lens fibres', kind: `${K.FIBRE[0]} × ${K.FIBRE[1]} µm hexagons · some still with nuclei`, cls: 'organ', color: [0.4, 0.48, 0.64], geometry: fin(merge([...young, ...fibN])), label: at(lx1 - 40, L_FIB - 20),
      clue: 'Long ribbon-like cells, flattened hexagons in cross-section, packed in rows under the epithelium; the newest still keep a nucleus.',
      description: `Each fibre is one long cell (up to about 12 mm, Wikipedia) running from the front of the lens to the back, flattened hexagonal in cross-section, about ${K.FIBRE[1]} by ${K.FIBRE[0]} µm (Costello and others 2013, human lenses), their broad faces parallel to the surface and packed in radial rows with almost no space between them. The newest, at the surface, still have nuclei and organelles; they are joined by many gap junctions, through which the deeper fibres are fed.` },
    { id: 'micro-co-mature', name: 'Mature lens fibres (no organelles)', kind: `full of crystallins (over ${K.CRYSTALLIN_PCT} % of the lens's protein)`, cls: 'organ', color: [0.34, 0.42, 0.6], geometry: fin(merge(mature)), label: at(LX, L_BOT + 30),
      clue: 'The deeper cells of the focusing body: they have broken down their nucleus and every organelle and are filled with soluble proteins packed so densely and evenly that they are clear.',
      description: `As a fibre matures it breaks down its nucleus, mitochondria and every other organelle, leaving an organelle-free zone in the middle of the lens (Costello and others 2013) that scatters no light. It is filled instead with crystallins (α, β and γ), over ${K.CRYSTALLIN_PCT} % of the lens's protein, packed densely and evenly enough to raise the refractive index to about ${K.N_LENS[0]}–${K.N_LENS[1]} (Wikipedia) while staying clear. Without organelles these cells live on glycolysis and cannot make new protein: the crystallins made in the embryo are kept for life. Damaged and clumped crystallins scatter light: that is a cataract.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. Left: the whole central cornea, ${K.CORNEA} µm (551–565 µm, Sridhar 2018), front at the top; right: the outer ${K.LENS_DEPTH_DRAWN} µm of the lens near its rim, cut across its fibres, capsule at the top. The two blocks are side by side for comparison; in the eye the lens lies a few millimetres behind the cornea, across the front chamber.`,
    `Drawn: ${K.LAMELLAE_DRAWN} lamellae for the ${K.LAMELLAE[0]}–${K.LAMELLAE[1]} of the stroma, so each is drawn about ten times too thick; the keratocytes' number; the epithelial cells' shapes; the size of a lens epithelial cell. The endothelial cell's width is worked out from its density (${K.ENDO_DENSITY} cells/mm²).`,
    'The sclera, the white of the eye, continues the stroma at the limbus. It is collagen too, but its fibrils are of mixed thickness and laid down haphazardly (Sridhar 2018), so it scatters light and is white. Neither the cornea nor the lens has blood vessels: the cornea is fed by the tears, the aqueous humour and the vessels at its rim, the lens by the aqueous humour alone.',
  ];
  return { parts, facts };
}

/** The pump, corneal oedema and cataract, as states on the blocks. Schematic */
const SEQ = {
  /** where each step begins, and how long it plays (s). Drawn */
  AT_DRAWN: { clear: 0.17, pump: 0.33, oedema: 0.5, lens: 0.67, cataract: 0.83 }, SHOWN_DRAWN: 30,
};
function states(): Motion {
  const A = SEQ.AT_DRAWN, s = K.OEDEMA_DRAWN, grow = ((Y_BOW - Y_STROMA) * s) / 2, mid = (Y_BOW + Y_STROMA) / 2, on = A.oedema + 0.05, off = A.lens - 0.02;
  const swell: Key[] = [{ at: 0, scale: 1 }, { at: A.oedema, scale: 1 }, { at: on, scale: [1, 1 + s, 1] }, { at: off, scale: [1, 1 + s, 1] }, { at: A.lens + 0.02, scale: 1 }];
  const shift = (d: number): Key[] => [{ at: 0, pos: [0, 0, 0] }, { at: A.oedema, pos: [0, 0, 0] }, { at: on, pos: [0, d, 0] }, { at: off, pos: [0, d, 0] }, { at: A.lens + 0.02, pos: [0, 0, 0] }], up = shift(grow), down = shift(-grow);
  // (the stroma swells about its middle: the layers in front move forwards, those behind move back)
  const haze = (c: Vec3, a: number): Key[] => [{ at: 0, color: c, tint: 0 }, { at: A.oedema, color: c, tint: 0 }, { at: on, color: c, tint: a }, { at: off, color: c, tint: a }, { at: A.lens + 0.02, color: c, tint: 0 }];
  const W = K.CORNEA_W_DRAWN, x0 = CX - W / 2;
  // water leaving the stroma through the endothelium into the aqueous, while the pump works
  const water: Vec3[][] = Array.from({ length: 10 }, (_, i) => { const x = x0 + 15 + i * (W - 30) / 9; return [[x, Y_STROMA + 60 + (i % 3) * 40, 2], [x + 4, Y_STROMA + 4, 2], [x, -40, 2]] as Vec3[]; });
  return {
    kind: 'schematic', seconds: 60, shown: SEQ.SHOWN_DRAWN, loop: true, uneven: true, span: 'The cornea and the lens: how they stay clear, and how they cloud',
    units: { per: K.U, origin: [0, 1.2 - (K.CORNEA / 2) * K.U, 0] },
    note: `A diagram, not a time course: the order of ideas is the textbook one; the water dots are drawn far too large, and the stroma is drawn swelling ${Math.round(s * 100)} % and clouding when the pump fails, and the deep lens fibres clouding in cataract: amounts and colours drawn.`,
    scale: 'Not to one time scale: each step is held a few seconds. Corneal oedema follows endothelial failure over hours to days; a cataract forms over years.',
    phases: [
      { at: 0, name: 'Five layers of the cornea', look: ['Corneal epithelium', 'Corneal endothelium'],
        text: `From front to back: epithelium (${K.EPI} µm, ${K.EPI_LAYERS - 1}–${K.EPI_LAYERS + 1} cell layers), Bowman's layer (${K.BOWMAN} µm, no cells), the stroma (most of the thickness: collagen lamellae with keratocytes), Descemet's membrane (${K.DESCEMET} µm) and the endothelium (one cell layer, ${K.ENDO} µm). ${K.CORNEA} µm in all at the centre. No blood vessels anywhere.` },
      { at: A.clear, name: 'Why the stroma is clear', look: ['Stroma (collagen lamellae)', 'Keratocytes'],
        text: `${K.LAMELLAE[0]}–${K.LAMELLAE[1]} sheets of collagen, the fibrils in each parallel and the sheets crossing: the fibrils are of one small diameter and evenly spaced at under ${K.FIBRIL_SPACING_NM} nm, much less than a wavelength of light, so the light each scatters is cancelled by its neighbours. Disorder of the spacing (a scar, or water forcing the fibrils apart) makes it scatter: the cornea goes white.` },
      { at: A.pump, name: 'The endothelial pump', look: ['Corneal endothelium', "Descemet's membrane"],
        text: 'The stroma\'s proteoglycans draw water in all the time, and the endothelium is leaky to the aqueous humour. Its cells pump ions out of the stroma (Na⁺/K⁺-ATPase, with bicarbonate transport) and water follows them back into the front chamber (blue dots): the pump-leak balance keeps the stroma at the water content that keeps it thin and clear.' },
      { at: A.oedema, name: 'Pump failure: corneal oedema', look: ['Stroma (collagen lamellae)', 'Corneal endothelium'],
        text: `Adult endothelial cells hardly divide, and their number falls about ${K.ENDO_LOSS_PCT} % a year (Sridhar 2018); too few (after surgery, injury, in Fuchs dystrophy) and the pump cannot keep up. Water enters the stroma, the fibrils are pushed apart and their spacing becomes irregular: the cornea thickens and turns hazy, and vision blurs, worst on waking. Drawn: the stroma ${Math.round(s * 100)} % thicker. Transplanting donor endothelium restores the pump.` },
      { at: A.lens, name: 'Lens fibres: no organelles, full of crystallins', look: ['Young lens fibres', 'Mature lens fibres (no organelles)'],
        text: `Lens fibres grow from the epithelium at the rim and are laid over the older ones; as each matures it destroys its nucleus and organelles, which would scatter light, and is filled with crystallins (over ${K.CRYSTALLIN_PCT} % of the lens's protein), packed densely and evenly enough to bend light strongly (refractive index about ${K.N_LENS[0]}–${K.N_LENS[1]}) and stay clear. These cells cannot make new protein: the crystallins must last a lifetime.` },
      { at: A.cataract, name: 'Cataract', look: ['Mature lens fibres (no organelles)'],
        text: 'Over decades crystallins are damaged (oxidation, glycation, ultraviolet light) and clump into aggregates large enough to scatter light: the lens clouds, in the centre (nuclear cataract), in the cortex, or just under the back of the capsule (posterior subcapsular cataract, typical of long steroid use). Age is the main cause; diabetes, smoking, steroids and ultraviolet light add to it. Vision dims and glares; the cloudy lens is removed and replaced by a plastic intraocular lens inside the capsule.' },
    ],
    tracks: [
      { kind: 'keys', part: 'Stroma (collagen lamellae)', pivot: [0, mid, 0], keys: [...swell.map((k, i) => ({ ...k, ...haze([0.85, 0.85, 0.85], 0.55)[i] }))] },
      { kind: 'keys', part: 'Keratocytes', pivot: [0, mid, 0], keys: swell },
      { kind: 'keys', part: "Descemet's membrane", keys: down },
      { kind: 'keys', part: "Bowman's layer", keys: up },
      { kind: 'keys', part: 'Corneal epithelium', keys: up },
      { kind: 'keys', part: 'Corneal endothelium', glow: 0.6, keys: [...down, { at: 0.001, color: [0.4, 0.7, 1], tint: 0 }, { at: A.pump, color: [0.4, 0.7, 1], tint: 0 }, { at: A.pump + 0.03, color: [0.4, 0.7, 1], tint: 0.7 }, { at: A.oedema - 0.001, color: [0.4, 0.7, 1], tint: 0.7 }, { at: A.oedema + 0.03, color: [0.45, 0.42, 0.42], tint: 0.6 }, { at: off + 0.001, color: [0.45, 0.42, 0.42], tint: 0.6 }, { at: A.lens + 0.021, color: [0.45, 0.42, 0.42], tint: 0 }].sort((a, b) => a.at - b.at) as Key[] },
      { kind: 'flow', name: 'Water pumped out of the stroma (drawn far too large)', paths: water, count: 60, radius: 4, colors: [[0.45, 0.75, 1]], emit: [A.pump + 0.01, A.oedema - 0.01], life: 0.06 },
      { kind: 'keys', part: 'Lens epithelium', glow: 0.4, keys: [{ at: 0, color: [0.5, 0.9, 1], tint: 0 }, { at: A.lens, color: [0.5, 0.9, 1], tint: 0 }, { at: A.lens + 0.03, color: [0.5, 0.9, 1], tint: 0.5 }, { at: A.cataract, color: [0.5, 0.9, 1], tint: 0.5 }, { at: A.cataract + 0.02, color: [0.5, 0.9, 1], tint: 0 }] },
      { kind: 'keys', part: 'Mature lens fibres (no organelles)', keys: [{ at: 0, color: [0.95, 0.92, 0.75], tint: 0 }, { at: A.cataract, color: [0.95, 0.92, 0.75], tint: 0 }, { at: A.cataract + 0.05, color: [0.86, 0.8, 0.5], tint: 0.9 }, { at: 0.98, color: [0.86, 0.8, 0.5], tint: 0.9 }, { at: 1, color: [0.95, 0.92, 0.75], tint: 0 }] },
      { kind: 'readout', items: [
        { label: 'Central cornea', unit: 'µm', text: '551–565' },
        { label: 'Epithelium · Bowman · Descemet · endothelium', unit: 'µm', text: `${K.EPI} · ${K.BOWMAN} · ${K.DESCEMET} · ${K.ENDO}` },
        { label: 'Endothelial cells at birth', unit: 'per mm²', text: K.ENDO_DENSITY.toLocaleString() },
        { label: 'Lens fibre, cross-section', unit: 'µm', text: `${K.FIBRE[1]} × ${K.FIBRE[0]}` },
        { label: 'Refractive index: cornea · lens', unit: '', text: `${K.N_CORNEA} · ${K.N_LENS[0]}–${K.N_LENS[1]}` },
      ], note: 'Steady values from Sridhar 2018 and Costello and others 2013; the refractive indices from Wikipedia (last resort). None is worked out.' },
    ],
  };
}

export const scene: MicroScene = {
  key: 'cornea', title: 'Cornea and lens', view: [0, 0.05, 1], study: ['nervous'], build: cornea, motion: states(),
  names: ["Corneal epithelium", "Bowman's layer", "Stroma (collagen lamellae)", "Keratocytes", "Descemet's membrane", "Corneal endothelium", "Lens capsule", "Lens epithelium", "Young lens fibres", "Mature lens fibres (no organelles)"],
  of: (o) => /^(cornea|lens)$/i.test(o.name),
  blurb: 'The cornea\'s five layers (epithelium, Bowman\'s layer, a stroma of crossed collagen lamellae, Descemet\'s membrane and the pumping endothelium) beside the lens: its capsule, epithelium and fibres that have lost their organelles and are packed with crystallins; corneal oedema and cataract.',
};
