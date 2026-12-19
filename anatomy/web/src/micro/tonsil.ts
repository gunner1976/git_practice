import * as THREE from 'three';
import { blob, box, rng, merge, V, tube, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The palatine tonsil: lymphoid tissue of a lining (MALT), not a lymph node. A block from the surface down one crypt. In
 * micrometres, then enlarged by one factor. What it shows that a lymph node does not: the antigen arrives from the lumen,
 * through the epithelium of a crypt (with its M cells), not in afferent lymph; there are no afferent lymph vessels at all,
 * and the capsule is on the deep side only.
 *
 * DRAWN. The plan (surface epithelium, branching crypts lined partly by reticulated epithelium, follicles with germinal
 * centres, the extrafollicular T-cell zone with high endothelial venules, efferent lymph vessels only, a capsule on the deep
 * side) is the textbook one (Arambula, Brown and Neff 2021, World J Otorhinolaryngol Head Neck Surg 7:155, review, full
 * text; https://pmc.ncbi.nlm.nih.gov/articles/PMC8356106/ ; OpenStax Anatomy and Physiology 2e, 21.1). Most sizes are
 * drawn: no measurement of them in man was opened.
 */
const T = {
  /** metres of the scene per micrometre: 250 times life size */
  U: 2.5e-4,
  /** crypts in one palatine tonsil. measured: "the branching crypts, totaling approximately 10-30 per tonsil" (Arambula et al. 2021, as above). One is drawn */
  CRYPTS: [10, 30] as [number, number],
  /** the follicle, across, and its germinal centre. Drawn: 500 um (no human tonsil figure opened; splenic follicles measure about 220 um, see spleen.ts). The germinal centre is drawn at 0.6 of the follicle's width: the mantle "may account for up to 65.5% of the mean total follicle size in reactive lymph nodes and tonsils" (Crocker, Jones and Curran 1983, J Clin Pathol 36:1055, abstract; https://pmc.ncbi.nlm.nih.gov/articles/PMC498469/), so the centre is at least 34.5 % of the area, at least 0.59 of the width */
  FOLLICLE_DRAWN: 500, GC_SHARE: 0.6,
  /** the surface epithelium (non-keratinised stratified squamous), the reticulated epithelium of the crypt, the crypt's lumen and depth, the capsule. All drawn */
  SURFACE_DRAWN: 150, RETIC_DRAWN: 60, LUMEN_DRAWN: 90, DEPTH_DRAWN: 1250, CAPSULE_DRAWN: 50,
  /** an M cell, and a high endothelial venule, across. Drawn */
  MCELL_DRAWN: 14, HEV_DRAWN: 30,
};

function tonsil() {
  const { U } = T, rand = rng(311), X = 1150, Z = 400, Y0 = -T.DEPTH_DRAWN - 120;
  const R = T.LUMEN_DRAWN / 2, F = T.FOLLICLE_DRAWN / 2, G = F * T.GC_SHARE;
  // the surface: stratified squamous epithelium, with the mouth of the crypt open in the middle
  const surf: THREE.BufferGeometry[] = [];
  for (const [x0, x1] of [[-X, -R - T.SURFACE_DRAWN * 0.6], [R + T.SURFACE_DRAWN * 0.6, X]]) surf.push(box(x0, -T.SURFACE_DRAWN, -Z, x1, 0, Z));
  surf.push(box(-R - T.SURFACE_DRAWN * 0.6, -T.SURFACE_DRAWN, -Z, R + T.SURFACE_DRAWN * 0.6, 0, -R - 20));
  // the crypt: a tube down from the surface, cut open towards the viewer; its upper part lined by stratified epithelium, its lower part reticulated
  const cryptPath = [V(0, 0, 0), V(10, -300, 0), V(-20, -650, 0), V(15, -950, 0), V(0, -T.DEPTH_DRAWN, 0)];
  // (the far half only, phi from pi/2 to 3pi/2: z <= 0)
  const lathe = (prof: [number, number][]) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 24, Math.PI * 0.5, Math.PI);
  const upper = lathe([[R + T.SURFACE_DRAWN * 0.6, -2], [R + 20, -T.SURFACE_DRAWN], [R, -380]]);
  const retic = merge([lathe([[R, -380], [R, -T.DEPTH_DRAWN + R]]), new THREE.SphereGeometry(R, 20, 10, Math.PI, Math.PI, Math.PI / 2, Math.PI / 2).translate(0, -T.DEPTH_DRAWN + R, 0)]);
  // M cells: in the reticulated epithelium of the crypt, on its far (standing) wall
  const mcells: THREE.BufferGeometry[] = [], mAt: THREE.Vector3[] = [];
  for (let k = 0; k < 16; k++) { const y = -430 - rand() * (T.DEPTH_DRAWN - 520), a = Math.PI * (0.62 + 0.76 * rand()), p = V(Math.sin(a) * (R - 4), y, Math.cos(a) * (R - 4)); mcells.push(blob(T.MCELL_DRAWN / 2, T.MCELL_DRAWN * 0.7, T.MCELL_DRAWN / 2, p.x, p.y, p.z, 8)); mAt.push(p); }
  // follicles, on both sides of the crypt and behind it, each with its germinal centre; the near half of each follicle is cut away
  const centres = [V(-440, -520, -40), V(460, -560, -60), V(-470, -1020, -30), V(450, -1000, -50), V(0, -800, -120)];
  const fol: THREE.BufferGeometry[] = [], gc: THREE.BufferGeometry[] = [];
  for (const c of centres) { fol.push(new THREE.SphereGeometry(F, 26, 16, Math.PI, Math.PI).translate(c.x, c.y, c.z)); gc.push(blob(G, G, G, c.x, c.y + F * 0.12, c.z, 16)); }
  // the extrafollicular T-cell zone: the tissue between the follicles, drawn as a wall behind them, and its high endothelial venules
  // (the lymphoid tissue fills the block: drawn as a back wall behind the follicles)
  const tzone: THREE.BufferGeometry[] = [box(-X, Y0, -Z, X, -T.SURFACE_DRAWN, -Z + 50)];
  const hev: THREE.BufferGeometry[] = [], hevPaths: THREE.Vector3[][] = [];
  for (const [x0, y0, x1, y1] of [[-900, Y0 + 60, -700, -420], [900, Y0 + 60, 720, -480], [-60, Y0 + 60, -200, -620]]) { const pts = [V(x0, y0, -Z + 140), V((x0 + x1) / 2 + 40, (y0 + y1) / 2, -Z + 190), V(x1, y1, -Z + 200)]; hev.push(tube(pts, T.HEV_DRAWN / 2, 10, 6)); hevPaths.push(pts); }
  // efferent lymph vessels: from round the follicles down to the capsule and out; there are none coming in
  const eff: THREE.BufferGeometry[] = [], effPaths: THREE.Vector3[][] = [];
  for (const c of [centres[2], centres[3], centres[4]]) { const pts = [c.clone().add(V(0, -F - 10, 0)), c.clone().add(V(c.x > 0 ? 60 : -60, -F - 120, 40)), V(c.x * 0.6, Y0 + 20, 60), V(c.x * 0.6, Y0 - 160, 80)]; eff.push(tube(pts, 22, 10, 6)); effPaths.push(pts); }
  const capsule = box(-X, Y0 - T.CAPSULE_DRAWN, -Z, X, Y0, Z);
  // the muscle of the tonsillar bed below the capsule (the superior constrictor): a few bundles
  const bed: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) bed.push(new THREE.CylinderGeometry(26, 26, 2 * X, 8).rotateZ(Math.PI / 2).translate(0, Y0 - T.CAPSULE_DRAWN - 40 - (k % 2) * 46, -Z + 50 + k * 85));
  pathsBuilt = { cryptPath: cryptPath.map((p) => p.clone()), mAt, centres, hevPaths, effPaths, F };

  const lift = 1.2, mid = Y0 / 2, fin = (g: THREE.BufferGeometry) => g.translate(0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, (v.y - mid) * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-to-surface', name: 'Surface epithelium', kind: `stratified squamous · ${um(T.SURFACE_DRAWN)} drawn`, cls: 'mucosa', color: [0.78, 0.55, 0.5], geometry: fin(merge(surf)), label: at(V(-X * 0.7, 0, Z)),
      clue: 'The many-layered, non-keratinised covering that faces the throat, the same kind as lines the mouth; it dips down into deep pits.',
      description: 'The free surface of the tonsil, facing the oropharynx, is covered by non-keratinised stratified squamous epithelium, continuous with that of the mouth and pharynx. It dips down into the tonsil as crypts, which multiply the surface that meets what is swallowed and breathed.' },
    { id: 'micro-to-crypt', name: 'Tonsillar crypt', kind: `one of ${T.CRYPTS[0]}–${T.CRYPTS[1]} in a tonsil · cut open`, cls: 'mucosa', color: [0.7, 0.5, 0.5], geometry: fin(upper), open: true, label: at(V(-R - 40, -250, 0)),
      clue: 'A deep, branching pit from the surface into the tonsil: food particles, microbes and shed cells collect in it, which is the point.',
      description: `A pit running from the surface deep into the tonsil, branching as it goes; a palatine tonsil has about ${T.CRYPTS[0]} to ${T.CRYPTS[1]} (measured). It traps material from the throat and holds it against the lymphoid tissue: the tonsil invites antigens in rather than keeping them out. Debris that collects in the crypts can harden into tonsil stones, and bacteria trapped there cause tonsillitis. Drawn cut open, one branch only.` },
    { id: 'micro-to-retic', name: 'Reticulated crypt epithelium', kind: 'thin, full of lymphocytes', cls: 'mucosa', color: [0.62, 0.5, 0.62], geometry: fin(retic), open: true, label: at(V(R + 10, -760, -30)),
      clue: 'Deep in the pit the lining thins and loosens into a sponge, invaded by lymphocytes and antigen-presenting cells; the barrier is deliberately leaky here.',
      description: 'Deeper in the crypt the stratified epithelium becomes reticulated: thin, discontinuous, a sponge of epithelial cells with lymphocytes, dendritic cells and macrophages in pockets among them, and with M cells. Antigens cross it easily and meet immune cells within micrometres. This is the "lymphoepithelium" special to MALT; a lymph node has nothing like it.' },
    { id: 'micro-to-mcell', name: 'M cells', kind: `in the crypt epithelium · ${um(T.MCELL_DRAWN)} drawn`, cls: 'gland', color: [0.95, 0.8, 0.3], geometry: fin(merge(mcells)), label: at(mAt[3], T.MCELL_DRAWN / 2),
      clue: 'Epithelial cells with few microvilli that take particles from the lumen and pass them, intact, across to the immune cells waiting under them.',
      description: 'Microfold (M) cells: specialised epithelial cells of the lining, with few microvilli and little mucus over them, that take up particles, bacteria and viruses from the lumen by endocytosis and release them on their other side, into a pocket full of lymphocytes and dendritic cells (transcytosis). They are the gateway of MALT: found over the Peyer\'s patches of the ileum and in the crypts of the tonsils and the adenoid. Some pathogens (Salmonella, Shigella, prions, poliovirus) use them to get in. Drawn as spots on the far wall of the crypt; their number is not measured here.' },
    { id: 'micro-to-follicle', name: 'Lymphoid follicles (B cells)', kind: `${um(T.FOLLICLE_DRAWN)} drawn · mantle of small B cells`, cls: 'organ', color: [0.3, 0.35, 0.65], geometry: fin(merge(fol)), open: true, label: at(centres[0].clone().add(V(-F * 0.7, F * 0.5, 0))),
      clue: 'Balls of B lymphocytes packed along the crypts; most of them in an adult tonsil are active, with a pale centre.',
      description: 'Secondary follicles, crowded along the crypts: a mantle of small resting B cells round a germinal centre. In the tonsil almost all follicles are secondary, because antigen arrives all the time. Their B cells make IgA and IgG, which reach the crypt surface, and memory B cells and plasma cells that leave to seed other mucosal sites. Drawn cut in half.' },
    { id: 'micro-to-gc', name: 'Germinal centres', kind: `about ${Math.round(T.GC_SHARE * 100)} % of the follicle's width`, cls: 'organ', color: [0.8, 0.62, 0.3], geometry: fin(merge(gc)), label: at(centres[1].clone().add(V(0, F * 0.12, G))),
      clue: 'The pale middle of an active follicle, where B cells that have met their antigen multiply fast and sharpen their antibody.',
      description: 'The centre of a secondary follicle: B cells that have met their antigen and had T-cell help divide rapidly, mutate their antibody genes (somatic hypermutation), are tested against antigen held by follicular dendritic cells, and switch class (to IgA or IgG). The survivors become plasma cells and memory B cells. Its width against the follicle\'s is drawn from a measured share of area.' },
    { id: 'micro-to-tzone', name: 'T-cell zone (between the follicles)', kind: 'extrafollicular', cls: 'organ', color: [0.55, 0.3, 0.5], geometry: fin(merge(tzone)), label: at(V(-780, -780, -Z + 50)),
      clue: 'The tissue between the follicles, rich in T cells, where dendritic cells carrying antigen from the crypt show it to them.',
      description: 'The extrafollicular (interfollicular) region: T cells, mostly CD4 helpers, with interdigitating dendritic cells that have brought antigen from the crypt epithelium and present it on MHC class II. Activated helper T cells then help the B cells at the edge of the follicles. It is the counterpart of the paracortex of a lymph node. Drawn as a back wall behind the follicles; in life the whole block between epithelium and capsule is packed with lymphocytes.' },
    { id: 'micro-to-hev', name: 'High endothelial venules', kind: `${um(T.HEV_DRAWN)} drawn · in the T-cell zone`, cls: 'vein', color: [0.45, 0.3, 0.7], geometry: fin(merge(hev)), label: at(hevPaths[0][2], T.HEV_DRAWN / 2),
      clue: 'Small veins with unusually tall lining cells: the way lymphocytes come into the tonsil, from the blood, since no lymph flows in.',
      description: 'Post-capillary venules lined by tall (cuboidal) endothelium. Naive lymphocytes in the blood stick to them (L-selectin and integrins), squeeze through and enter the T-cell zone. In a lymph node they come in by this route and in afferent lymph; in the tonsil, which has no afferent lymph vessels, this is the only way in.' },
    { id: 'micro-to-efferent', name: 'Efferent lymph vessels', kind: 'out only: no afferent vessels', cls: 'nerve', color: [0.55, 0.75, 0.35], geometry: fin(merge(eff)), label: at(effPaths[1][2], 22),
      clue: 'Vessels that only carry lymph away from the tonsil, through its deep capsule, to the nodes of the neck; none bring lymph to it.',
      description: 'Lymph vessels that begin round the follicles and leave through the capsule, carrying lymphocytes, and antibody-making cells, to the deep cervical nodes (the jugulodigastric node, the "tonsillar node" felt below the angle of the jaw in tonsillitis). The tonsil has no afferent lymph vessels: its antigen comes from the lumen, through the crypt epithelium. That, and the missing full capsule, is what makes it MALT and not a lymph node.' },
    { id: 'micro-to-capsule', name: 'Capsule (deep side only)', kind: `${um(T.CAPSULE_DRAWN)} drawn`, cls: 'organ', color: [0.55, 0.47, 0.42], geometry: fin(capsule), label: at(V(X * 0.7, Y0 - T.CAPSULE_DRAWN, Z)),
      clue: 'A sheet of connective tissue on the deep face only, separating the tonsil from the muscle of its bed; the surface facing the throat has none.',
      description: 'A layer of dense connective tissue on the deep side of the palatine tonsil only, from which septa run up between the crypts. The free surface is covered by epithelium, not capsule: tonsils "do not contain a complete capsule" (OpenStax). In a tonsillectomy the surgeon strips the tonsil off its bed in the plane outside this capsule.' },
    { id: 'micro-to-bed', name: 'Muscle of the tonsillar bed', kind: 'superior constrictor, drawn', cls: 'muscle', color: [0.6, 0.22, 0.2], geometry: fin(merge(bed)), label: at(V(-X * 0.6, Y0 - T.CAPSULE_DRAWN - 40, Z - 50), 26),
      clue: 'The muscular wall of the throat on which the tonsil sits, with loose tissue and the tonsil\'s vessels between.',
      description: 'The tonsil sits in the tonsillar fossa between the palatoglossal and palatopharyngeal arches, on the superior constrictor muscle of the pharynx. Its arteries come mainly from the tonsillar branch of the facial artery; the external palatine (paratonsillar) vein, which bleeds after tonsillectomy, runs beside the capsule. Drawn as a few bundles.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. A block about ${(2 * X / 1000).toFixed(1)} mm wide and ${((T.DEPTH_DRAWN + 170) / 1000).toFixed(1)} mm deep round one crypt; a palatine tonsil has ${T.CRYPTS[0]} to ${T.CRYPTS[1]} crypts (measured). The follicles (${T.FOLLICLE_DRAWN} µm) and the other sizes are drawn.`,
    'Compare the lymph node scene: a lymph node is fully encapsulated and receives antigen in afferent lymph; a tonsil (like the Peyer\'s patches of the ileum and the lymphoid tissue of the appendix, all mucosa-associated lymphoid tissue, MALT) has no afferent lymph vessels and samples the lumen directly through its epithelium. A Peyer\'s patch has a dome of follicle-associated epithelium with M cells instead of crypts.',
    'Simplified: one unbranched crypt; the reticulated epithelium is a smooth shell; the lymphoid tissue between the follicles (the T-cell zone) is drawn as a back wall, so that the follicles can be seen; the septa, the dendritic cells and the plasma cells are not drawn.',
  ];
  return { parts, facts };
}

/** the lines of the scene as built, kept for the motion */
let pathsBuilt: { cryptPath: THREE.Vector3[]; mAt: THREE.Vector3[]; centres: THREE.Vector3[]; hevPaths: THREE.Vector3[][]; effPaths: THREE.Vector3[][]; F: number } | undefined;

/** Antigen sampling, as motion: a diagram of the order of events in a tonsil. Nothing is timed. */
const SAMPLE = {
  /** how long the loop is said to stand for: a drawing choice (the response it stands for takes days) */
  LOOP_S_DRAWN: 60,
};
function sampling(): Motion {
  const Y0 = -T.DEPTH_DRAWN - 120, mid = Y0 / 2;
  return {
    kind: 'schematic', seconds: SAMPLE.LOOP_S_DRAWN, shown: 28, loop: true, uneven: true, span: 'Antigen from the throat, and the answer to it (days, compressed)',
    units: { per: T.U, origin: [0, 1.2 - mid * T.U, 0] },
    note: 'A diagram of how a tonsil samples the throat and answers, drawn on this scene\'s parts: the order is the textbook account (Arambula et al. 2021; OpenStax 21.1). Nothing is tracked or timed. The dots stand for antigen, lymphocytes and antibody, drawn thousands of times too large, on drawn paths.',
    scale: 'Not to time: the steps from antigen entering the crypt to plasma cells and memory cells take days (a primary response about a week or more, as in the immune motion of the body); they are shown in under half a minute, one after another.',
    phases: [
      { at: 0, name: 'Antigen collects in the crypt', look: ['Tonsillar crypt', 'Reticulated crypt epithelium'],
        text: 'Swallowed and inhaled material (food particles, bacteria, viruses) is trapped in the deep, branching crypts. Unlike most linings, the tonsil invites it in.' },
      { at: 0.2, name: 'M cells carry it across', look: ['M cells', 'Reticulated crypt epithelium'],
        text: 'In the reticulated epithelium deep in the crypt, M cells take particles up from the lumen and release them, intact, on their inner side (transcytosis), into pockets crowded with lymphocytes and dendritic cells. Dendritic cells also reach between the epithelial cells to sample the lumen.' },
      { at: 0.4, name: 'Presented to T cells; lymphocytes arrive from the blood', look: ['T-cell zone (between the follicles)', 'High endothelial venules'],
        text: 'Dendritic cells carry the antigen to the T-cell zone between the follicles and present it on MHC class II. New lymphocytes keep arriving from the blood through the high endothelial venules: with no afferent lymph, that is the only way in.' },
      { at: 0.6, name: 'Germinal centres: B cells answer', look: ['Germinal centres', 'Lymphoid follicles (B cells)'],
        text: 'Helper T cells activate B cells that bind the same antigen; these form germinal centres, multiply, mutate their antibody genes, are selected and switch class, mostly to IgA and IgG.' },
      { at: 0.8, name: 'Antibody to the surface; cells out by efferent lymph', look: ['Efferent lymph vessels', 'Tonsillar crypt'],
        text: 'Antibody passes between the epithelial cells to the crypt surface. Memory B cells and plasma-cell precursors leave by efferent lymph vessels to the deep cervical nodes and the blood, and home to other mucosal sites (such as the nose), where they make IgA.' },
    ],
    tracks: () => {
      if (!pathsBuilt) tonsil();
      const { cryptPath, mAt, centres, hevPaths, effPaths, F } = pathsBuilt!, v = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z];
      const down: Vec3[] = [[0, 300, 30], ...cryptPath.map(v)];
      const across = mAt.slice(0, 8).map((m, i) => { const c = centres[i % 4], out = m.clone().multiplyScalar(1); out.x *= 1.6; out.z = m.z * 1.6 - 60; return [v(m), v(out), [c.x * 0.6, c.y + F * 0.9, -150] as Vec3]; });
      const tracks: Track[] = [
        { kind: 'flow', name: 'Antigen (bacteria, food particles)', paths: [down], count: 60, radius: 12, spread: 28, colors: [[1, 0.85, 0.3]], emit: [0, 0.3], life: 0.22, brightness: 1.5 },
        { kind: 'flow', name: 'Antigen carried across by M cells', paths: across, count: 40, radius: 10, colors: [[1, 0.85, 0.3], [1, 0.6, 0.3]], emit: [0.2, 0.46], life: 0.12, brightness: 1.5 },
        { kind: 'flow', name: 'Lymphocytes from the blood', paths: hevPaths.map((l) => l.map(v)), count: 50, radius: 12, colors: [[0.6, 0.5, 1]], emit: [0.4, 0.62], life: 0.14, brightness: 1.4 },
        { kind: 'flow', name: 'Lymphocytes and antibody-making cells leaving', paths: effPaths.map((l) => l.map(v)), count: 50, radius: 12, colors: [[0.6, 1, 0.5]], emit: [0.8, 0.98], life: 0.14, brightness: 1.4 },
        { kind: 'keys', part: 'M cells', glow: 0.8, keys: [{ at: 0.18, color: [1, 0.9, 0.4], tint: 0 }, { at: 0.22, color: [1, 0.9, 0.4], tint: 0.9 }, { at: 0.4, color: [1, 0.9, 0.4], tint: 0.9 }, { at: 0.44, color: [1, 0.9, 0.4], tint: 0 }] },
        { kind: 'keys', part: 'T-cell zone (between the follicles)', glow: 0.4, keys: [{ at: 0.38, color: [0.85, 0.5, 1], tint: 0 }, { at: 0.42, color: [0.85, 0.5, 1], tint: 0.6 }, { at: 0.6, color: [0.85, 0.5, 1], tint: 0.6 }, { at: 0.64, color: [0.85, 0.5, 1], tint: 0 }] },
        { kind: 'keys', part: 'Germinal centres', glow: 0.6, keys: [{ at: 0.58, color: [1, 0.85, 0.4], tint: 0 }, { at: 0.63, color: [1, 0.85, 0.4], tint: 0.8 }, { at: 0.8, color: [1, 0.85, 0.4], tint: 0.8 }, { at: 0.85, color: [1, 0.85, 0.4], tint: 0 }] },
        { kind: 'keys', part: 'Efferent lymph vessels', glow: 0.5, keys: [{ at: 0.78, color: [0.7, 1, 0.5], tint: 0 }, { at: 0.82, color: [0.7, 1, 0.5], tint: 0.7 }, { at: 0.97, color: [0.7, 1, 0.5], tint: 0.7 }, { at: 1, color: [0.7, 1, 0.5], tint: 0 }] },
      ];
      return tracks;
    },
  };
}

export const scene: MicroScene = {
  key: 'tonsil', title: 'Tonsil: lymphoid tissue of a lining', view: [0.25, 0.15, 1], study: ['lymphatic', 'immune'], build: tonsil, motion: sampling(),
  names: ["Surface epithelium", "Tonsillar crypt", "Reticulated crypt epithelium", "M cells", "Lymphoid follicles (B cells)", "Germinal centres", "T-cell zone (between the follicles)", "High endothelial venules", "Efferent lymph vessels", "Capsule (deep side only)", "Muscle of the tonsillar bed"],
  of: (o) => o.system === 'lymphatic' && /tonsil|lymphoid ring|adenoid/i.test(o.name),
  blurb: 'A block of palatine tonsil round one crypt: the epithelium that dips into it, the M cells that pass antigen across, follicles with germinal centres, the T-cell zone with its high endothelial venules, and efferent lymph vessels only (no lymph flows in).',
};
