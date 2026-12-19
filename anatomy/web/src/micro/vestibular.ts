import * as THREE from 'three';
import { blob, box, merge, rng, stick, tube, V, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The vestibular end organs, side by side: a crista ampullaris (left), the sensor of a semicircular canal, with its
 * cupula; and a patch of a macula (right), the sensor of the utricle and saccule, with its otolithic membrane and
 * otoconia. In micrometres, then enlarged by one factor. A schematic: the cells are drawn to a plan, not from a scan.
 * "measured" values are cited; everything else is named _DRAWN.
 */
const G = {
  /** metres of the scene per micrometre: 2,500 times life size */
  U: 2.5e-3,
  /** the human utricular macula, its area in mm2 (only a patch of it is drawn; its width across, if it were round, is computed below). measured: "The mean area of 39 maculae from adults and children was 4.30 ± 0.30 (SD) mm2" (Tribukait and Rosenhall 2001, Audiol Neurootol 6:98, abstract; https://karger.com/aud/article/6/2/98/44594/) */
  MACULA_MM2: 4.3,
  /** a hair cell's bundle (stereocilia, with one kinocilium), and the otoconia across, um. measured: "40 to 70 stereocilia and one kinocilium"; otoconia "between 1 and 50" µm across, of calcium carbonate in a gelatinous matrix (Wikipedia, Otolith, CC BY-SA 4.0; https://en.wikipedia.org/wiki/Otolith). Drawn: 7 stereocilia a bundle, otoconia 4–12 µm */
  STEREO: [40, 70] as [number, number], OTOCONIA_UM: [1, 50] as [number, number],
  /** the width of the patch of each organ drawn, the hair cells' height, the bundle's tallest stereocilium and the kinocilium, the gel and crystal layers of the otolithic membrane, the height of the cupula drawn (cut short: it spans the whole ampulla), µm. Drawn */
  PATCH_DRAWN: 110, CELL_H_DRAWN: 30, STEREO_MAX_DRAWN: 8, KINO_DRAWN: 12, GEL_DRAWN: [10, 20] as [number, number], CRYSTAL_DRAWN: [20, 30] as [number, number], CUPULA_DRAWN: 85,
  /** the crista is a saddle-shaped ridge across the ampulla (Gray's Anatomy 42e, the internal ear, not opened here; the panel's report): the crest of the patch drawn stands this far above its slopes at the patch's edge, and the ridge rises this much towards the ampulla's wall along its length (the saddle), µm. Drawn */
  RIDGE_DRAWN: 28, SADDLE_DRAWN: 12,
};
const MACULA_ACROSS_MM = 2 * Math.sqrt(G.MACULA_MM2 / Math.PI);   // (computed: the diameter of a circle of that area)
const CRISTA_X = -80, MACULA_X = 80;

function vestibular() {
  const { U } = G, rand = rng(29), H = G.CELL_H_DRAWN, half = G.PATCH_DRAWN / 2;
  const t1: THREE.BufferGeometry[] = [], t2: THREE.BufferGeometry[] = [], sup: THREE.BufferGeometry[] = [];
  const bundC: THREE.BufferGeometry[] = [], bundM: THREE.BufferGeometry[] = [], nervC: THREE.BufferGeometry[] = [], nervM: THREE.BufferGeometry[] = [];
  /** one hair cell at x (its top at y 0), its type, its bundle with the kinocilium on the side `dir` (+1: +x), into `bund`, and its nerve ending into `nerv`; `M` stands it where it belongs (on the crista's ridge), its fibre still running down to the same place */
  const cell = (x: number, z: number, type: 1 | 2, dir: 1 | -1, bund: THREE.BufferGeometry[], nerv: THREE.BufferGeometry[], M?: THREE.Matrix4) => {
    const m = (g: THREE.BufferGeometry) => (M ? g.applyMatrix4(M) : g), pt = (v: THREE.Vector3) => (M ? v.applyMatrix4(M) : v);
    if (type === 1) {
      t1.push(m(merge([blob(4.5, H * 0.32, 4.5, x, -H * 0.62, z, 10), stick(V(x, -H * 0.3, z), V(x, -1, z), 2.2, 8, true, 2.8)])));   // a flask: round body, narrow neck
      nerv.push(merge([m(new THREE.SphereGeometry(6, 12, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65).translate(x, -H * 0.6, z)), tube([pt(V(x, -H * 0.98, z)), pt(V(x + dir * 2, -H - 14, z)), V(x * 0.98 + dir * 4, -H - 38, z * 0.5)], 1.1, 6, 4)]));   // a calyx round its body
    } else {
      t2.push(m(merge([blob(3.6, H * 0.45, 3.6, x, -H * 0.5, z, 10)])));   // a cylinder
      nerv.push(merge([m(blob(1.5, 1.2, 1.5, x + 3.2, -H * 0.82, z, 6)), tube([pt(V(x + 3.2, -H * 0.85, z)), pt(V(x + 3, -H - 12, z)), V(x * 0.98 + 2, -H - 38, z * 0.5)], 0.8, 6, 4)]));   // a bouton
    }
    for (let k = 0; k < 7; k++) {
      const off = (k - 3) * 0.9 * dir, h = 2.5 + ((k + 0.5) / 7) * (G.STEREO_MAX_DRAWN - 2.5);
      bund.push(m(stick(V(x + off, 0, z + (k % 2) * 0.5), V(x + off, h, z + (k % 2) * 0.5), 0.22, 4)));
    }
    bund.push(m(stick(V(x + dir * 3.8, 0, z), V(x + dir * 3.8, G.KINO_DRAWN, z), 0.3, 5)));
  };
  /** the crista's ridge across the patch: how high its surface stands above the patch's edge at dx from the crest, and the turn that stands a cell square to it there */
  const ridge = (dx: number) => G.RIDGE_DRAWN * (1 - (dx / (half + 6)) ** 2);
  const onRidge = (x: number, dx: number) => new THREE.Matrix4().makeTranslation(x, ridge(dx), 0).multiply(new THREE.Matrix4().makeRotationZ(Math.atan((-2 * G.RIDGE_DRAWN * dx) / (half + 6) ** 2))).multiply(new THREE.Matrix4().makeTranslation(-x, 0, 0));
  /** nine hair cells across a patch, with supporting cells between; `typeOf` the type of the k-th; on the crista each stands on the ridge */
  const cellsOf = (x0: number, bund: THREE.BufferGeometry[], nerv: THREE.BufferGeometry[], dirAt: (x: number) => 1 | -1, typeOf: (k: number) => 1 | 2, crest: boolean) => {
    for (let k = 0; k < 9; k++) {
      const x = x0 - half + 8 + k * ((G.PATCH_DRAWN - 16) / 8), z = (rand() - 0.5) * 6, xs = x + (G.PATCH_DRAWN - 16) / 16;
      cell(x, z, typeOf(k), dirAt(x - x0), bund, nerv, crest ? onRidge(x, x - x0) : undefined);
      if (k < 8) { const s = blob(2.6, H * 0.45, 2.6, xs, -H * 0.55, z + 4, 8); sup.push(crest ? s.applyMatrix4(onRidge(xs, xs - x0)) : s); }
    }
  };
  // a canal's crista: every kinocilium on the same side; type I cells at the crest, type II on the slopes
  cellsOf(CRISTA_X, bundC, nervC, () => 1, (k) => (Math.abs(k - 4) <= 1 ? 1 : 2), true);
  // a utricular macula, flat: kinocilia face the striola in the middle; the two types mixed
  cellsOf(MACULA_X, bundM, nervM, (dx) => (dx < 0 ? 1 : -1), (k) => (k % 2 ? 2 : 1), false);
  const nerveTrunk = (x: number) => tube([V(x, -H - 38, 0), V(x + 6, -H - 60, 0), V(x + 20, -H - 75, 0)], 3, 8, 4);
  nervC.push(nerveTrunk(CRISTA_X)); nervM.push(nerveTrunk(MACULA_X));
  // the cupula: a gel dome sitting on the crest of the crista (its base follows the ridge), cut short above
  const cupula = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(half - 2, G.CUPULA_DRAWN, 22).translate(CRISTA_X, -0.5, 0);
  { const q = cupula.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + ridge(q.getX(i) - CRISTA_X) * (1 - Math.max(0, q.getY(i)) / G.CUPULA_DRAWN)); cupula.computeVertexNormals(); }
  // the otolithic membrane: a gel layer, and crystals on it
  const gel = box(MACULA_X - half, G.GEL_DRAWN[0], -16, MACULA_X + half, G.GEL_DRAWN[1], 16);
  const crys: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 70; k++) {
    const s = 2 + rand() * 4, x = MACULA_X - half + 4 + rand() * (G.PATCH_DRAWN - 8), y = G.CRYSTAL_DRAWN[0] + rand() * (G.CRYSTAL_DRAWN[1] - G.CRYSTAL_DRAWN[0] - 4), z = (rand() - 0.5) * 28;
    crys.push(new THREE.OctahedronGeometry(1, 0).scale(s, s * 1.6, s).rotateZ(rand() * 3).rotateY(rand() * 3).translate(x, y, z));
  }
  const striola = box(MACULA_X - 0.6, -1, -18, MACULA_X + 0.6, G.GEL_DRAWN[0] - 0.5, 18);
  // under the crista, the connective tissue of the ridge, drawn behind the cells: arched across, and rising along its length towards the ampulla's wall (behind): a saddle
  const ridgeG = new THREE.BoxGeometry(G.PATCH_DRAWN + 12, 1, 30, 28, 1, 8), rq = ridgeG.attributes.position;
  for (let i = 0; i < rq.count; i++) { const x = rq.getX(i), z = rq.getZ(i) - 23, top = rq.getY(i) > 0; rq.setXYZ(i, x + CRISTA_X, top ? -H - 1 + ridge(x) + G.SADDLE_DRAWN * ((z + 8) / 30) ** 2 : -H - 40, z); }
  ridgeG.computeVertexNormals();
  const base = merge([ridgeG, box(MACULA_X - half - 6, -H - 40, -20, MACULA_X + half + 6, -H - 1, -12)]);

  const lift = 1.0, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const parts: MicroPart[] = [
    { id: 'micro-vs-cupula', name: 'Cupula', kind: 'gel over the crista · cut short', cls: 'organ', color: [0.7, 0.8, 0.9], geometry: fin(cupula), open: true, label: at(V(CRISTA_X - 20, 60, 10)),
      clue: 'A gel flap that fills the swelling at one end of a semicircular canal, the hair bundles embedded in its base. When the head turns, the fluid of the canal lags and bends it like a sail.',
      description: 'A gelatinous dome sitting on the crest of the crista ampullaris, the hair bundles embedded in its base, that spans the ampulla from wall to wall (drawn cut short). It has the same density as the endolymph, so gravity does not move it: only the endolymph pushing on it when the head turns (angular acceleration). Each canal senses turning in its own plane; the three lie at right angles.' },
    { id: 'micro-vs-crista-bundles', name: 'Crista: hair bundles', kind: `${G.STEREO[0]}–${G.STEREO[1]} stereocilia + 1 kinocilium each (7 drawn)`, cls: 'organ', color: [0.95, 0.85, 0.5], geometry: fin(merge(bundC)), label: at(V(CRISTA_X + 30, 10, 0)),
      clue: 'In this sensor of turning, every tuft has its tallest projection on the same side, so a bend one way excites every cell and a bend the other way silences them all.',
      description: 'Each hair cell carries a staircase of stereocilia with one true cilium, the kinocilium, beside the tallest. Bending the bundle towards the kinocilium opens mechanotransduction channels (tip links pull them open; K⁺ rushes in from the endolymph) and depolarises the cell; bending it away closes them. In a crista all kinocilia point one way (in the lateral canal, towards the utricle), so the whole crista is excited by turning one way and inhibited by turning the other: each canal works in a push-pull pair with its partner on the other side.' },
    { id: 'micro-vs-macula-bundles', name: 'Macula: hair bundles', kind: 'kinocilia face the striola', cls: 'organ', color: [0.95, 0.75, 0.45], geometry: fin(merge(bundM)), label: at(V(MACULA_X - 35, 6, 0)),
      clue: 'In this sensor of tilt and straight-line movement the tufts on the cells point in opposite directions on either side of a central curved line, so every direction of tilt excites some cells and silences others.',
      description: 'The bundles of the macula are polarised towards (in the utricle) or away from (in the saccule) a curved line near its middle, the striola, so they point in every direction across the macula and any direction of tilt or straight-line acceleration excites one set of cells and inhibits the opposite set. The utricle lies roughly horizontal (head tilts, forwards and sideways movement); the saccule vertical (up and down, as in a lift).' },
    { id: 'micro-vs-type1', name: 'Type I hair cells', kind: 'flask-shaped · calyx ending', cls: 'organ', color: [0.55, 0.45, 0.75], geometry: fin(merge(t1)), label: at(V(MACULA_X + 43, -H * 0.62, 6)),
      clue: 'Flask-shaped sensory cells, each held in a cup-shaped nerve ending that wraps almost its whole body; found only in the balance organs, and most of them near the centre of a sensor.',
      description: 'Flask-shaped hair cells enclosed by a calyx, a cup-shaped afferent ending, which carries their signal fast and with little delay. They are found in the vestibular organs of mammals, birds and reptiles, not in the cochlea, and are most numerous in the striola and at the top of the crista (here the three at the crest; the slopes have type II).' },
    { id: 'micro-vs-type2', name: 'Type II hair cells', kind: 'cylindrical · bouton endings', cls: 'organ', color: [0.4, 0.55, 0.75], geometry: fin(merge(t2)), label: at(V(CRISTA_X + 37, -H * 0.5, 4)),
      clue: 'Column-shaped sensory cells contacted by small button-like nerve endings, as in the cochlea.',
      description: 'Cylindrical hair cells contacted by small bouton endings, both afferent and efferent, like the hair cells of the cochlea. Both types release glutamate onto the vestibular nerve fibres.' },
    { id: 'micro-vs-support', name: 'Supporting cells', kind: 'between the hair cells', cls: 'organ', color: [0.45, 0.42, 0.38], geometry: fin(merge(sup)), label: at(V(MACULA_X - 50, -H * 0.55, 6)),
      description: 'Columnar cells between the hair cells, resting on the basement membrane; they secrete the gel of the cupula and the otolithic membrane, and in birds (not, to any useful degree, in mammals) they can replace lost hair cells.' },
    { id: 'micro-vs-gel', name: 'Otolithic membrane', kind: 'gel layer', cls: 'organ', color: [0.7, 0.78, 0.85], geometry: fin(gel), label: at(V(MACULA_X + 50, G.GEL_DRAWN[1], 16)),
      clue: 'A gel sheet over the hair bundles of the utricle and saccule, weighed down by crystals, so that it slides over the cells when the head tilts or speeds up.',
      description: 'A gelatinous sheet over the macula in which the hair bundles are embedded; it carries the otoconia. Because the crystals make it denser than the endolymph, it lags behind when the head accelerates in a straight line, and slides downhill when the head tilts, bending the bundles beneath it.' },
    { id: 'micro-vs-otoconia', name: 'Otoconia', kind: `calcium carbonate · ${G.OTOCONIA_UM[0]}–${G.OTOCONIA_UM[1]} µm (vertebrates)`, cls: 'organ', color: [0.92, 0.92, 0.88], geometry: fin(merge(crys)), label: at(V(MACULA_X + 20, G.CRYSTAL_DRAWN[1], 12)),
      clue: 'Tiny crystals of calcium carbonate on the gel of the utricle and saccule: their weight is what makes the sensor feel gravity. Loose in a canal, they cause brief spinning on turning over in bed.',
      description: 'Crystals of calcium carbonate in a protein matrix, a few micrometres across (1–50 µm in vertebrates; drawn 4–12 µm). Their mass turns gravity and straight-line acceleration into a shearing force on the hair bundles. Crystals that break loose from the utricle can fall into a semicircular canal, most often the posterior one, and make it respond to gravity: benign paroxysmal positional vertigo, brief spinning, usually under a minute, on lying down or turning over, treated by a sequence of head positions (the Epley manoeuvre) that rolls them back out.' },
    { id: 'micro-vs-striola', name: 'Striola (marked)', kind: 'the line where polarity reverses', cls: 'organ', color: [1, 0.5, 0.4], geometry: fin(striola), label: at(V(MACULA_X, -2, 18)),
      description: 'A narrow curved band near the middle of the macula, where the otoconia are smallest and the hair bundles change direction: the bundles face it in the utricle and face away from it in the saccule. Drawn as a straight mark across this patch.' },
    { id: 'micro-vs-crista-nerve', name: 'Crista: vestibular nerve fibres', kind: 'cranial nerve VIII', cls: 'organ', color: [0.8, 0.7, 0.2], geometry: fin(merge(nervC)), label: at(V(CRISTA_X + 20, -H - 75, 0)),
      clue: 'The fibres under the sensor of one semicircular canal: they fire steadily at rest, faster when the head turns one way and slower when it turns the other.',
      description: 'Afferent fibres of the vestibular part of the vestibulocochlear nerve (VIII), with their cell bodies in the vestibular (Scarpa) ganglion. They fire continuously at rest, so a turn can both raise and lower their rate. They end in the vestibular nuclei of the brainstem, which drive the eye muscles (the vestibulo-ocular reflex) and the vestibulospinal tracts that keep posture, and send to the cerebellum and, through the thalamus, to the cortex.' },
    { id: 'micro-vs-macula-nerve', name: 'Macula: vestibular nerve fibres', kind: 'cranial nerve VIII', cls: 'organ', color: [0.75, 0.68, 0.22], geometry: fin(merge(nervM)), label: at(V(MACULA_X + 20, -H - 75, 0)),
      clue: 'The fibres under the sensor of tilt: those on one side of its central line speed up while those on the other side slow down.',
      description: 'The utricular and saccular afferents of nerve VIII, a calyx round each type I cell and boutons on the type II cells. Fibres from the two sides of the striola answer a tilt in opposite ways.' },
    { id: 'micro-vs-base', name: 'Connective tissue', kind: 'under the epithelium', cls: 'organ', color: [0.5, 0.42, 0.4], geometry: fin(base), label: at(V(CRISTA_X - half, -H - 20, -12)),
      description: 'The connective tissue under each sensory epithelium, carrying the nerve fibres and the vessels. Below the crista it forms the ridge across the ampulla, saddle-shaped: arched across (the hair cells on its crest and slopes) and rising at both ends to meet the ampulla\'s wall (drawn behind the cells, its rise towards one end shown). At the ends of the crista lies a crescent of non-sensory epithelium (the planum semilunatum), and dark cells on the ampulla\'s wall help keep the endolymph\'s potassium high; neither is drawn.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. Two patches about ${G.PATCH_DRAWN} µm wide: a crista ampullaris (left) and a macula (right). A whole human utricular macula is about ${G.MACULA_MM2} mm² (about ${MACULA_ACROSS_MM.toFixed(1)} mm across if it were round, computed), with tens of thousands of hair cells.`,
    `Schematic: the cells are drawn to a plan, not from a scan. Nine hair cells are drawn in each patch, on the crista three type I cells at the crest and type II on the slopes, on the macula the two types alternately; each bundle has 7 stereocilia where a real one has 40 to 70. The crista is drawn as the top of its saddle-shaped ridge, the crest ${G.RIDGE_DRAWN} µm above the patch's edges (drawn); the real ridge stands far higher across the ampulla. The cupula is cut short: it spans the whole ampulla. The heights of cells and bundles and the thickness of the membrane are drawn.`,
    'Both organs share the hair cell of the cochlea, the same tip-link channels and the same K⁺-rich endolymph. What differs is what bends the bundles: fluid lagging in a canal (turning), or heavy crystals sliding on the macula (tilt and straight-line acceleration).',
  ];
  return { parts, facts };
}

/**
 * The two organs at work: a head turn (the cupula bends, the crista fires, then adapts; the stop bends it back), then a
 * tilt (the otolithic membrane slides, one side of the striola fires, the other falls silent). Schematic: the order
 * of events is right; the sizes of the bends are drawn enormously larger than life (real bundles move nanometres).
 */
const MOVE = {
  /** how far the bundles' tips and the cupula's top are drawn to lean, and the otolithic membrane to slide, µm. Drawn (life: tens to hundreds of nanometres) */
  LEAN_DRAWN: 4, CUPULA_LEAN_DRAWN: 14, SLIDE_DRAWN: 5,
  /** how long it plays for, seconds. Drawn */
  SHOWN_DRAWN: 30,
};
function balance(): Motion {
  const n = 160, H = G.CELL_H_DRAWN, half = G.PATCH_DRAWN / 2;
  const turnC = Array.from({ length: n }, (_, k) => { const t = k / (n - 1); return t < 0.14 ? 0 : t < 0.2 ? (t - 0.14) / 0.06 : t < 0.32 ? 1 - ((t - 0.2) / 0.12) * 0.9 : t < 0.4 ? 0.1 * (1 - (t - 0.32) / 0.08) : t < 0.44 ? -(t - 0.4) / 0.04 : t < 0.55 ? -1 + (t - 0.44) / 0.11 : 0; });
  const tilt = Array.from({ length: n }, (_, k) => { const t = k / (n - 1); return t < 0.6 ? 0 : t < 0.68 ? (t - 0.6) / 0.08 : t < 0.86 ? 1 : t < 0.94 ? 1 - (t - 0.86) / 0.08 : 0; });
  /** firing as a colour: a resting rate, more (bright) or less (dark blue) */
  const firing = (level: number[], sign: number): [number, number, number, number][] => level.map((v, k) => { const t = k / (n - 1), u = v * sign, beat = ((t * 90) % 1) < 0.45 + 0.35 * u ? 1 : 0; return u >= 0 ? [1, 0.85, 0.25, (0.3 + 0.6 * u) * beat] : [0.25, 0.45, 1, 0.75 * -u]; });
  const crista: [Vec3, Vec3] = [[CRISTA_X - half - 10, -H - 80, -25], [CRISTA_X + half + 10, G.CUPULA_DRAWN, 25]], macula: [Vec3, Vec3] = [[MACULA_X - half - 10, -H - 80, -25], [MACULA_X + half + 10, 40, 25]];
  const both: [Vec3, Vec3] = [[CRISTA_X - half - 10, -H - 80, -25], [MACULA_X + half + 10, G.CUPULA_DRAWN, 25]];
  const left: [Vec3, Vec3] = [[MACULA_X - half - 10, -H - 80, -30], [MACULA_X, 2, 30]], right: [Vec3, Vec3] = [[MACULA_X, -H - 80, -30], [MACULA_X + half + 10, 2, 30]];
  const tracks: Track[] = [
    { kind: 'deform', part: 'Cupula', mode: 'shift', origin: [CRISTA_X, 0, 0], axis: [0, 1, 0], length: G.CUPULA_DRAWN, grow: true, dir: [1, 0, 0], curve: turnC, amount: MOVE.CUPULA_LEAN_DRAWN },
    // (the bundles stand on the ridge, their bases from 0 to RIDGE_DRAWN high: the lean grows over that height and the kinocilium's, so the crest's bundles slide a little at their bases: drawn)
    { kind: 'deform', part: 'Crista: hair bundles', mode: 'shift', origin: [CRISTA_X, 0, 0], axis: [0, 1, 0], length: G.RIDGE_DRAWN + G.KINO_DRAWN, grow: true, dir: [1, 0, 0], curve: turnC, amount: MOVE.LEAN_DRAWN },
    { kind: 'deform', part: 'Macula: hair bundles', mode: 'shift', origin: [MACULA_X, 0, 0], axis: [0, 1, 0], length: G.KINO_DRAWN, grow: true, dir: [1, 0, 0], curve: tilt, amount: MOVE.LEAN_DRAWN },
    { kind: 'keys', part: 'Otolithic membrane', keys: [{ at: 0.6, pos: [0, 0, 0] }, { at: 0.68, pos: [MOVE.SLIDE_DRAWN, 0, 0] }, { at: 0.86, pos: [MOVE.SLIDE_DRAWN, 0, 0] }, { at: 0.94, pos: [0, 0, 0] }] },
    { kind: 'keys', part: 'Otoconia', keys: [{ at: 0.6, pos: [0, 0, 0] }, { at: 0.68, pos: [MOVE.SLIDE_DRAWN, 0, 0] }, { at: 0.86, pos: [MOVE.SLIDE_DRAWN, 0, 0] }, { at: 0.94, pos: [0, 0, 0] }] },
    { kind: 'deform', part: 'Crista: vestibular nerve fibres', mode: 'colour', origin: [CRISTA_X, -H - 75, 0], colors: firing(turnC, 1), glow: 0.8 },
    { kind: 'deform', part: 'Macula: vestibular nerve fibres', within: left, mode: 'colour', origin: [MACULA_X, -H - 75, 0], colors: firing(tilt, 1), glow: 0.8 },
    { kind: 'deform', part: 'Macula: vestibular nerve fibres', within: right, mode: 'colour', origin: [MACULA_X, -H - 75, 0], colors: firing(tilt, -1), glow: 0.8 },
  ];
  return {
    kind: 'schematic', seconds: 8, shown: MOVE.SHOWN_DRAWN, loop: true, span: 'A turn of the head to one side and its stop, then a tilt', uneven: true,
    units: { per: G.U, origin: [0, 1.0, 0] },
    note: 'Schematic, on this scene\'s drawn cells. The bends are drawn thousands of times larger than life: a hair bundle answers to deflections of nanometres. The firing is shown as flicker on the nerve fibres (bright: faster than at rest; blue: slower); no rates are given here. The real cupula fills the ampulla and is cut short here.',
    scale: 'Not to scale: about 8 s of turning and tilting shown in 30 s, the steps stretched or squeezed for reading. In life the cupula springs back over several seconds of steady turning, which is why a long spin stops being felt and a sudden stop feels like a turn the other way.',
    phases: [
      { at: 0, name: 'At rest: a steady firing', frame: both, text: 'With the head still, every hair cell lets a little transmitter go and every vestibular fibre fires steadily, so a movement can raise the rate or lower it. The two sides of the head balance each other.' },
      { at: 0.14, name: 'The head turns: the cupula bends', frame: crista, look: ['Cupula'], text: 'As the head starts to turn, the endolymph in the canal lags behind (inertia) and pushes the cupula over. The bundles bend towards their kinocilia: tip links open the channels, K⁺ flows in from the endolymph, the cells depolarise and the nerve fires faster (bright). The same turn bends the partner canal on the other side the other way.' },
      { at: 0.24, name: 'A steady turn: it springs back', frame: crista, text: 'If the turn goes on at a steady speed, the fluid catches up, the elastic cupula springs back and the firing returns to rest: the canals report how fast the head is turning during ordinary movements (the cupula, driven by angular acceleration, bends in proportion to the head\'s angular velocity), but a steady rotation that goes on for many seconds fades from the signal.' },
      { at: 0.4, name: 'The turn stops: the other way', frame: crista, text: 'When the head stops, the fluid runs on and bends the cupula the other way: the bundles lean away from their kinocilia, the channels close, the cells hyperpolarise and the firing falls (blue). That is the false sense of turning back after spinning, with nystagmus.' },
      { at: 0.6, name: 'A tilt: the otolithic membrane slides', frame: macula, look: ['Otolithic membrane', 'Otoconia'], text: 'Tilting the head (or speeding up in a straight line), the crystals make the membrane heavier than the fluid, so it slides and drags the bundles over. On one side of the striola the bundles bend towards their kinocilia and the fibres fire faster; on the other side, away, and they slow. The brain reads the direction from which fibres speed up and which slow.' },
      { at: 0.9, name: 'Upright again', frame: both, text: 'Back upright, the membrane slides back and the firing evens out. The utricle feels horizontal movement and head tilt, the saccule vertical movement; three canals on each side feel turning in three planes. Loose crystals in a canal give positional vertigo.' },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'vestibular', title: 'Balance: crista and macula', view: [0.1, 0.25, 1], study: ['nervous'], organ: ['Ear'], build: vestibular, motion: balance(), wide: 1,
  names: ["Cupula", "Crista: hair bundles", "Macula: hair bundles", "Type I hair cells", "Type II hair cells", "Supporting cells", "Otolithic membrane", "Otoconia", "Striola (marked)", "Crista: vestibular nerve fibres", "Macula: vestibular nerve fibres", "Connective tissue"],
  of: (o) => /semicircular|ampull|vestibule|utric|saccul/i.test(o.name) && o.system === 'nervous',
  blurb: 'The sensors of balance: a crista ampullaris with its cupula (turning) and a patch of macula with its otolithic membrane and crystals (tilt and straight-line movement), with type I and type II hair cells and the vestibular nerve.',
};
