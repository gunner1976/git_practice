import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, box, type MicroPart, type MicroScene, type Motion, type Vec3, type Track } from './kit.ts';

/**
 * The spleen: white pulp and red pulp. In micrometres, then enlarged by one factor. "reference": the usual value of
 * histology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const S = {
  /** metres of the scene per micrometre: 250 times life size */
  U: 2.5e-4,
  /** follicle and its germinal centre, across. measured: mean follicle diameter 214-224 +/- 45 um (Milicevic et al. 2010, Pathol Oncol Res); the germinal centre is drawn in proportion */
  FOLLICLE: 220, GERMINAL: 115,
  /** the sheath of T cells round the central arteriole, across. reference: 100-300 um; no measurement found in any species (and one study reports that in humans the sheath is not continuous) */
  SHEATH: 280,
  /** the central arteriole. measured: 54 um in the golden hamster; 80-100 um in the rat; no human figure found (Hasan et al. 2023, Open Vet J; https://pmc.ncbi.nlm.nih.gov/articles/PMC10072836/) */
  ARTERIOLE: 50,
  /** marginal zone, thickness. measured: 10-50 um in humans by scanning electron microscopy of dried tissue (so if anything an underestimate); 55 um in the rat; 132 um in the macaque (Yamamoto et al. 1979, Scan Electron Microsc; https://pubmed.ncbi.nlm.nih.gov/524043/) */
  MARGINAL: 50,
  /** venous sinusoid, across. measured: 12-20 um in humans, from scanning electron microscopy of dried tissue, so if anything an underestimate (Dao, MacDonald and Asaro 2021, Biomech Model Mechanobiol, from Fujita 1974; https://pmc.ncbi.nlm.nih.gov/articles/PMC8609975/) */
  SINUS: 20,
  /** macrophage. measured: human alveolar macrophages 21.2 +/- 0.3 um in diameter (n=10) (BioNumbers 103565, from Krombach et al. 1997; https://bionumbers.hms.harvard.edu/bionumber.aspx?id=103565) */
  MACROPHAGE: 20,
  /** capsule. measured: mean capsular thickness 107.71 +/- 8.70, 125.71 +/- 31.29 and 136.39 +/- 6.49 um in three age groups (cadaver study of the human splenic capsule indexed at BVS (sea-167456); https://pesquisa.bvsalud.org/gim/resource/en/sea-167456). Human cadavers; a second study in the same snippet gave 84.6, 117.9 and 132.2 um */
  CAPSULE: 110,
};

function spleen() {
  const { U } = S, rand = rng(97), X = 1000, Y = 650, Z = 160;
  const capsule = [box(-X, Y, -Z, X, Y + S.CAPSULE, Z), box(620, -Y, -Z, 700, Y, Z * 0.4)];
  const ax = [V(-X, -60, 0), V(-500, -30, 0), V(-100, -70, 0), V(300, -40, 0), V(560, -90, 0)], art = tube(ax, S.ARTERIOLE / 2, 10, 6);
  const sheath = new THREE.CylinderGeometry(S.SHEATH / 2, S.SHEATH / 2, 1300, 28, 1, true, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).translate(-250, -55, 0);
  const fc = V(-200, 190, 0), fol = new THREE.SphereGeometry(S.FOLLICLE / 2, 28, 20, Math.PI * 0.8, Math.PI * 1.4).translate(fc.x, fc.y, fc.z), germ = blob(S.GERMINAL / 2, S.GERMINAL / 2, S.GERMINAL / 2, fc.x, fc.y + 10, fc.z, 16);
  const marg = merge([new THREE.SphereGeometry(S.FOLLICLE / 2 + S.MARGINAL, 28, 20, Math.PI, Math.PI).translate(fc.x, fc.y, fc.z), new THREE.CylinderGeometry(S.SHEATH / 2 + S.MARGINAL, S.SHEATH / 2 + S.MARGINAL, 1300, 28, 1, true, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).translate(-250, -55, -1)]);
  const white = (p: THREE.Vector3) => p.distanceTo(fc) < S.FOLLICLE / 2 + S.MARGINAL + 30 || (p.x < 430 && Math.hypot(p.y + 55, p.z) < S.SHEATH / 2 + S.MARGINAL + 30);
  const sinus: THREE.BufferGeometry[] = [], sp: THREE.Vector3[] = [];
  for (const [x0, y0, x1, y1] of [[-950, 560, -300, 520], [-300, 520, 300, 560], [300, 560, 600, 420], [-950, -330, -400, -420], [-400, -420, 150, -360], [150, -360, 600, -470], [-700, -600, 0, -560], [0, -560, 580, -610], [200, 300, 560, 180], [-900, 300, -560, 380], [-560, 380, -480, 520], [150, -360, 200, -200], [560, 180, 600, 420], [600, -470, 640, -200]]) {
    const a = V(x0, y0, (rand() - 0.5) * 120), b = V(x1, y1, (rand() - 0.5) * 120), m = a.clone().lerp(b, 0.5).add(V(0, (rand() - 0.5) * 60, 0)); sinus.push(tube([a, m, b], S.SINUS / 2, 8, 4)); sp.push(a, m, b);
  }
  const vein = tube([V(600, 420, 0), V(660, 200, -20), V(660, -200, -20), V(640, -200, 0), V(660, -Y, -20)], 34, 8, 5);
  const pen: THREE.BufferGeometry[] = [], ends = [V(-620, -300, 40), V(-150, -300, 50), V(380, -250, 30), V(420, 200, 40), V(-640, 240, 40)], from = [ax[1], ax[2], ax[3], ax[3], ax[1]];
  ends.forEach((e, i) => pen.push(tube([from[i], from[i].clone().lerp(e, 0.5).add(V(20, 0, 30)), e], 9, 6, 4), stick(e, e.clone().add(V(-30, -34, 0)), 6, 5), stick(e, e.clone().add(V(30, -30, 10)), 6, 5), stick(e, e.clone().add(V(0, -44, -10)), 6, 5)));
  const mac: THREE.BufferGeometry[] = [], mesh: THREE.BufferGeometry[] = [], nodes: THREE.Vector3[] = []; let macAt = V(0, 0, -99);
  for (let k = 0; k < 3000 && nodes.length < 110; k++) { const p = V(-X + 30 + rand() * (1560), -Y + 30 + rand() * (2 * Y - 60), -Z + 20 + rand() * (2 * Z - 40)); if (white(p) || sp.some((q) => q.distanceTo(p) < S.SINUS / 2 + 16)) continue; nodes.push(p); if (nodes.length % 2) { mac.push(blob(S.MACROPHAGE / 2, S.MACROPHAGE / 2, S.MACROPHAGE / 2, p.x, p.y, p.z, 8)); if (p.z > macAt.z) macAt = p; } }
  nodes.forEach((p, i) => { const near = nodes.map((q, j) => [q.distanceTo(p), j] as [number, number]).sort((a, b) => a[0] - b[0]).slice(1, 3); for (const [d, j] of near) if (j > i && d < 260) mesh.push(stick(p, nodes[j], 2.5, 4)); });

  pulp = { sp, ends, from, nodes };                                       // kept for the motion: the red pulp is placed by chance
  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(150, -40, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3((v.x + 150) * U, (v.y - 40) * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-sp-art', name: 'Central arteriole', kind: `${um(S.ARTERIOLE)} across`, cls: 'artery', color: [0.8, 0.12, 0.1], geometry: fin(art), label: at(V(300, -40, S.ARTERIOLE / 2)),
      clue: 'The small artery that runs through the middle of each strand of white pulp, wrapped in a sleeve of lymphocytes.',
      description: 'A branch of the splenic artery, after it has left the trabecula. It runs through the white pulp wrapped in lymphocytes, giving off small branches, and ends in the red pulp.' },
    { id: 'micro-sp-pals', name: 'T-cell sheath (PALS)', kind: `${um(S.SHEATH)} across`, cls: 'organ', color: [0.6, 0.35, 0.55], geometry: fin(sheath), open: true, label: at(V(-700, -55 + S.SHEATH * 0.3, -S.SHEATH * 0.38)),
      clue: 'A sleeve of T lymphocytes wrapped round the small artery: the T-cell zone of the spleen, the counterpart of the deep cortex of a lymph node.',
      description: 'The periarteriolar lymphoid sheath: T cells wrapped round the central arteriole. It corresponds to the paracortex of a lymph node. Half of it is drawn, so that the arteriole can be seen.' },
    { id: 'micro-sp-fol', name: 'Follicle (B cells)', kind: `${um(S.FOLLICLE)} across`, cls: 'organ', color: [0.35, 0.4, 0.7], geometry: fin(fol), open: true, label: at(fc.clone().add(V(-S.FOLLICLE * 0.36, S.FOLLICLE * 0.3, S.FOLLICLE * 0.2))),
      clue: 'A ball of B lymphocytes budding from the side of the sleeve round the artery.',
      description: 'A nodule of B cells on the side of the sheath, like the follicles of a lymph node. With the sheath it makes up the white pulp, about a fifth of the spleen. Cut open here.' },
    { id: 'micro-sp-germ', name: 'Germinal centre', kind: `${um(S.GERMINAL)} · dividing B cells`, cls: 'organ', color: [0.75, 0.55, 0.25], geometry: fin(germ), label: at(fc.clone().add(V(0, 10, S.GERMINAL / 2))),
      clue: 'The pale middle of an active follicle, where B cells that have met their antigen multiply and improve their antibody.',
      description: 'The centre of an active follicle, where stimulated B cells divide, mutate their antibody genes and are selected, as in a lymph node. The spleen responds to antigens in the blood, as lymph nodes do to antigens in the lymph.' },
    { id: 'micro-sp-marg', name: 'Marginal zone', kind: `${um(S.MARGINAL)} thick`, cls: 'organ', color: [0.45, 0.6, 0.5], geometry: fin(marg), open: true, label: at(fc.clone().add(V(S.FOLLICLE * 0.45, S.FOLLICLE * 0.5, -S.FOLLICLE * 0.3))),
      clue: 'The border between white pulp and red pulp, where blood first leaves the small arteries. Macrophages and B cells here catch bacteria carried in the blood.',
      description: 'The rim of the white pulp, where much of the incoming blood is first released. Its macrophages and B cells trap blood-borne antigens, above all bacteria with a sugar capsule: a person without a spleen is at risk from exactly those (pneumococcus, meningococcus). Half is drawn.' },
    { id: 'micro-sp-pen', name: 'Penicillar arterioles', kind: 'end open in the red pulp', cls: 'artery', color: [0.8, 0.3, 0.25], geometry: fin(merge(pen)), label: at(ends[2], 8),
      clue: 'Fine straight branches that end, not in capillaries joined to veins, but open, spilling the blood into the tissue.',
      description: 'The last branches of the arteriole, which fan out like a brush. Most end open in the cords of the red pulp, so the blood leaves the vessels altogether: an open circulation, found only here.' },
    { id: 'micro-sp-cord', name: 'Cords of the red pulp', kind: 'a mesh, with macrophages', cls: 'organ', color: [0.6, 0.25, 0.25], geometry: fin(merge(mesh)), label: at(nodes[4], 4),
      clue: 'A sponge of fibres between the wide veins, into which the blood is poured. Red cells must work their way through it and squeeze back into a vein.',
      description: 'A mesh of reticular fibres and cells between the sinusoids (the cords of Billroth), full of blood. To return to the circulation a red cell must squeeze through a slit in the wall of a sinusoid narrower than itself. Old, stiff or misshapen cells cannot, and are destroyed: the spleen filters the blood.' },
    { id: 'micro-sp-mac', name: 'Macrophages', kind: `${um(S.MACROPHAGE)}`, cls: 'organ', color: [0.4, 0.5, 0.75], geometry: fin(merge(mac)), label: at(macAt, S.MACROPHAGE / 2),
      clue: 'The phagocytes of the red pulp. They eat the red cells that fail to get back into the veins, and recycle their iron.',
      description: 'The macrophages of the cords engulf worn-out red cells (after about 120 days) and platelets. The haemoglobin is broken down: the iron is kept and returned to the marrow, and the haem becomes bilirubin, which the liver excretes in bile.' },
    { id: 'micro-sp-sinus', name: 'Venous sinusoids', kind: `${um(S.SINUS)} across`, cls: 'vein', color: [0.35, 0.3, 0.65], geometry: fin(merge([...sinus, vein])), label: at(sp[4], S.SINUS / 2),
      clue: 'Wide veins whose walls are like a barrel of staves with slits between. Blood re-enters the circulation by squeezing through the slits.',
      description: 'Wide, thin-walled veins of the red pulp, lined by long cells with slits between them. They drain to the trabecular veins and the splenic vein, which joins the superior mesenteric vein to form the hepatic portal vein, to the liver. The red pulp also holds a reserve of blood and of platelets.' },
    { id: 'micro-sp-capsule', name: 'Capsule and trabecula', kind: `${um(S.CAPSULE)} thick`, cls: 'organ', color: [0.5, 0.42, 0.4], geometry: fin(merge(capsule)), label: at(V(-400, Y + S.CAPSULE, Z)),
      clue: 'The coat of the organ and the partitions that run in from it carrying the larger vessels. It is thin, which is why the organ ruptures easily in an injury.',
      description: 'A coat of connective tissue with partitions (trabeculae) running inward, carrying the arteries and veins. It is thin, and the organ is soft and full of blood: a blow to the left side can rupture it.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. A block ${(2 * X / 1000).toFixed(0)} mm wide just under the capsule; the follicle is ${S.FOLLICLE} µm across, a sinusoid ${S.SINUS} µm.`,
    'White pulp (the lymphocytes round the arterioles) is the immune part; red pulp (cords and sinusoids, four fifths of the organ) filters the blood. Unlike a lymph node, the spleen has no lymph flowing in: it filters blood.',
    'Simplified: the zones are plain shapes with sharp edges; the cords are drawn as a sparse mesh, and the blood that fills them is not drawn.',
  ];
  return { parts, facts };
}

/** the red pulp as it was built (placed by chance), for the motion: the sinusoids (three points each), the ends of the penicillar arterioles and where they leave the central arteriole, and the knots of the cords */
let pulp: { sp: THREE.Vector3[]; ends: THREE.Vector3[]; from: THREE.Vector3[]; nodes: THREE.Vector3[] } | undefined;

/**
 * The spleen filtering blood, as motion: a diagram of the open circulation of the red pulp. Nothing is timed.
 */
const SPL = {
  /** how long a red cell lives, days. reference: "erythrocytes live up to 120 days in the circulation", after which macrophages of the spleen, liver and marrow remove them (OpenStax Anatomy and Physiology 2e, section 18.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-3-erythrocytes) */
  RBC_DAYS: 120,
  /** how long the loop is said to stand for: a drawing choice (a steady flow has no beginning or end) */
  LOOP_S_DRAWN: 60,
};
function filtering(): Motion {
  const X = 1000, Y = 650;
  return {
    kind: 'schematic', seconds: SPL.LOOP_S_DRAWN, shown: 30, loop: true, span: 'A minute of steady flow', uneven: true,
    units: { per: S.U, origin: [150 * S.U, 1.2 - 40 * S.U, 0] },
    note: 'A diagram of how blood passes through the spleen, drawn on this scene\'s parts: out of the open ends of the arterioles into the cords, and back into the sinusoids through their walls, which is the textbook account of the human spleen. Nothing is tracked or timed. The dots are red cells, drawn about three times too large; the ones on the central arteriole ride on its wall so that they can be seen.',
    scale: `The dots show the route, not the speed: nothing here is timed. A red cell makes this passage again and again over a life of about ${SPL.RBC_DAYS} days, and fails it at the end.`,
    phases: [
      { at: 0, name: 'Blood arrives: the white pulp samples it', look: ['Central arteriole', 'T-cell sheath (PALS)', 'Follicle (B cells)'],
        text: 'Blood enters by branches of the splenic artery. Each central arteriole is wrapped in lymphocytes, the white pulp: a sleeve of T cells with follicles of B cells on it. Antigens carried in the blood are caught at the marginal zone and shown to these cells, so the spleen answers infections of the blood as a lymph node answers those of the lymph.' },
      { at: 0.25, name: 'Open circulation: out into the cords', look: ['Penicillar arterioles', 'Cords of the red pulp'],
        text: 'The arteriole ends in a brush of fine branches that simply stop, open, in the red pulp. The blood pours out of the vessels into the cords, a mesh of fibres crowded with macrophages. Nearly everywhere else in the body blood stays inside vessels; here it does not.' },
      { at: 0.5, name: 'The test: squeezing back into a sinusoid', look: ['Macrophages', 'Venous sinusoids'],
        text: `To get back into the circulation a red cell must squeeze through narrow slits in the wall of a venous sinusoid. A young, supple cell folds and passes. A cell near the end of its ${SPL.RBC_DAYS} days is stiff, sticks in the cords and is eaten by a macrophage: its iron is kept and reused, and its haem becomes bilirubin, which the liver puts into bile.` },
      { at: 0.75, name: 'Out by the vein, to the liver', look: ['Venous sinusoids', 'Capsule and trabecula'],
        text: 'The sinusoids join into veins that run in the trabeculae and leave as the splenic vein, which joins the superior mesenteric vein to form the hepatic portal vein. So the blood the spleen has filtered, and the bilirubin it has made, go to the liver next. The red pulp also holds a reserve of platelets.' },
    ],
    tracks: () => {
      if (!pulp) spleen();
      const { sp, ends, from, nodes } = pulp!, v = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z], red: Vec3 = [1, 0.12, 0.08], dark: Vec3 = [0.5, 0.12, 0.4], blue: Vec3 = [0.4, 0.3, 0.95];
      const sin: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = []; for (let k = 0; k < sp.length; k += 3) sin.push([sp[k], sp[k + 1], sp[k + 2]]);
      const twigs = [V(-30, -34, 0), V(30, -30, 10), V(0, -44, -10)];
      const nearest = <T extends THREE.Vector3>(p: THREE.Vector3, l: T[], skip: T[] = []) => l.filter((q) => !skip.includes(q)).reduce((a, q) => (q.distanceTo(p) < a.distanceTo(p) ? q : a));
      const passing: Vec3[][] = [], failing: Vec3[][] = [];
      ends.forEach((e, i) => twigs.forEach((tw, j) => {
        const out = e.clone().add(tw), feed = [from[i], from[i].clone().lerp(e, 0.5).add(V(20, 0, 30)), e, out];
        // through the cords: two knots of the mesh, then into the middle of the nearest sinusoid and along it
        const n1 = nearest(out, nodes), n2 = nearest(n1, nodes, [n1]), s = sin.reduce((a, q) => (q[1].distanceTo(n2) < a[1].distanceTo(n2) ? q : a));
        passing.push([...feed, n1, n2, s[1], s[2]].map(v));
        // a worn-out cell: to a macrophage (they sit on every other knot), and no further
        const macs = nodes.filter((_, k) => k % 2 === 0), mc = nearest(n1, macs, j === 0 ? [] : [nearest(n1, macs)]);
        if (j < 2) failing.push([...feed, n1, mc].map(v));
      }));
      const tracks: Track[] = [
        { kind: 'flow', name: 'Red cells', paths: [[[-X, -60, 0], [-500, -30, 0], [-100, -70, 0], [300, -40, 0], [560, -90, 0]]], count: 110, radius: 7, spread: S.ARTERIOLE / 2 + 4, colors: [red], laps: 2 },
        { kind: 'flow', name: 'Red cells', paths: passing, count: 150, radius: 13, spread: 3, colors: [red, red, [0.85, 0.12, 0.3], blue], laps: 2 },
        { kind: 'flow', name: 'Worn-out red cells', paths: failing, count: 36, radius: 13, spread: 3, colors: [red, dark, dark, [0.3, 0.1, 0.25]], laps: 2 },
        { kind: 'flow', name: 'Red cells', paths: sin.map((s) => s.map(v)), count: 110, radius: 14, colors: [blue], laps: 3 },
        { kind: 'flow', name: 'Red cells', paths: [[[600, 420, 0], [660, 200, -20], [660, -200, -20], [660, -Y, -20]]], count: 60, radius: 8, spread: 38, colors: [blue], laps: 2 },
        { kind: 'keys', part: 'Macrophages', glow: 0.7, keys: [{ at: 0.46, color: [0.7, 0.8, 1], tint: 0 }, { at: 0.52, color: [0.7, 0.8, 1], tint: 0.9 }, { at: 0.72, color: [0.7, 0.8, 1], tint: 0.9 }, { at: 0.78, color: [0.7, 0.8, 1], tint: 0 }] },
      ];
      return tracks;
    },
  };
}

export const scene: MicroScene = {
  key: 'spleen', title: 'Spleen: white and red pulp', view: [0.2, 0.2, 1], study: ['lymphatic', 'immune'], build: spleen, motion: filtering(),
  names: ["Central arteriole", "T-cell sheath (PALS)", "Follicle (B cells)", "Germinal centre", "Marginal zone", "Penicillar arterioles", "Cords of the red pulp", "Macrophages", "Venous sinusoids", "Capsule and trabecula"],
  of: (o) => /^spleen/i.test(o.name),
  blurb: 'A block of spleen: a central arteriole in its sleeve of T cells with a follicle of B cells, and the red pulp of cords and sinusoids that filters the blood.',
};
