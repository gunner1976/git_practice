import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, through, type MicroPart, type MicroScene, type Key, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * A piece of skeletal muscle: fascicles of fibres in their three wrappings of connective tissue (epimysium, perimysium,
 * endomysium), with the vessels and the motor nerve that serve them. The rung between a whole muscle and one fibre.
 * In micrometres, then enlarged by one factor. "measured": checked against the source named; a constant with neither
 * word is a choice made for the drawing (named _DRAWN).
 */
const F = {
  /** metres of the scene per micrometre: 200 times life size */
  U: 2e-4,
  /** a muscle fibre, across. measured: fibres "with diameters up to 100 μm" (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle); median cross-sectional area of type IIA fibres in the vastus lateralis of young men 5232 um2 (10th-90th percentile 2917-7286), a circle 82 um across (Svensson et al. 2026, Nutrients 18:2307, results read on the publisher's page; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle ; https://www.mdpi.com/2072-6643/18/14/2307). Type I fibres are drawn the same size */
  FIBRE: 80,
  /** the endomysium round each fibre. measured: the endomysial network 0.2-1.0 um thick (Schmalbruch 1974, as quoted by Purslow 2020, Front Physiol 11:495, CC BY; https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2020.00495/full). Drawn 3 um thick (ENDO_DRAWN) so that it can be seen */
  ENDO: 0.6,
  /** capillary. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 6,
  /** myonucleus, length and width. measured: myonuclear length 11-25 um, elongated, just under the sarcolemma (as in the Skeletal muscle fibre scene, muscle.ts, which gives the source and its weakness) */
  NUCLEUS: [12, 4] as [number, number],
  /** how thick the endomysium is drawn (five times life, so that it shows) */
  ENDO_DRAWN: 3,
  /** perimysium and epimysium as drawn. No measurement of either was found in the sources opened (Purslow 2020 says only that the perimysium varies greatly between muscles); chosen so that the layers read as thin, thicker, thickest */
  PERI_DRAWN: 12, EPI_DRAWN: 30,
  /** fibres to a fascicle as drawn: 37 (three rings round one). Real fascicles hold many more; no count for a human muscle was found in the sources opened */
  RINGS_DRAWN: 3,
  /** the length of muscle drawn, and the share of slow (type I) fibres in the mosaic. Chosen; in the human vastus lateralis about half the fibres are type I (a usual textbook value, not checked here) */
  LENGTH_DRAWN: 1300, SLOW_SHARE_DRAWN: 0.5,
  /** arteriole and venule in the perimysium, across. Chosen (a terminal arteriole is a few tens of micrometres) */
  ARTERIOLE_DRAWN: 24, VENULE_DRAWN: 34,
  /** the nerve branch in the perimysium, and one motor axon, across. Chosen */
  NERVE_DRAWN: 40, AXON_DRAWN: 5,
};

/** where things are, shared by the scene and its motion (micrometres) */
function layout() {
  const rand = rng(211), r = F.FIBRE / 2, pitch = F.FIBRE + 2 * F.ENDO_DRAWN + 4, L = F.LENGTH_DRAWN;
  const local: [number, number][] = [];
  for (let q = -F.RINGS_DRAWN; q <= F.RINGS_DRAWN; q++) for (let s = -F.RINGS_DRAWN; s <= F.RINGS_DRAWN; s++) if (Math.abs(q + s) <= F.RINGS_DRAWN) local.push([pitch * (q + s / 2), pitch * s * 0.8660254]);
  const RF = F.RINGS_DRAWN * pitch + r + F.ENDO_DRAWN + 6;            // the radius inside a fascicle's perimysium
  const gap = F.PERI_DRAWN * 2 + 40;
  // three fascicles: two side by side in front, one behind them (y up, z towards the viewer; the fibres run along x)
  const fas: [number, number][] = [[-(RF + gap / 2), 0], [RF + gap / 2, 0], [0, -(2 * RF + gap) * 0.87]].map(([y, z]) => [y, z + RF * 0.55] as [number, number]);
  const fibres = fas.flatMap(([cy, cz], f) => local.map(([y, z]) => ({ f, y: cy + y, z: cz + z, slow: rand() < F.SLOW_SHARE_DRAWN })));
  // the gaps between three fibres: one capillary in each, which gives about two capillaries to a fibre
  const caps: [number, number][] = [];
  for (const [cy, cz] of fas) for (const [y, z] of local) for (const [dy, dz] of [[pitch / 2, pitch * 0.2886751], [0, pitch * 0.5773503]]) {
    const p: [number, number] = [y + dy, z + dz];
    const near = local.filter(([a, b]) => Math.hypot(a - p[0], b - p[1]) < pitch * 0.6).length;
    if (near === 3) caps.push([cy + p[0], cz + p[1]]);
  }
  const R0 = 2 * RF + gap + RF * 0.4;                                  // the epimysium's radius round all three
  const C0: [number, number] = [0, -RF * 0.3];
  return { r, pitch, L, RF, gap, fas, fibres, caps, R0, C0, rand };
}

function fascicle() {
  const { U } = F, { r, L, RF, fas, fibres, caps, R0, C0, rand, gap } = layout();
  // telescoped at the near end (x = L): the epimysium stops first, then the perimysium, then the endomysium, and the fibres stand out last
  const xEpi = L * 0.24, xPeri = L * 0.4, xEndo = L * 0.56;
  const cyl = (rad: number, x0: number, x1: number, y: number, z: number, seg = 18, open = false, a0 = 0, a1 = Math.PI * 2) => new THREE.CylinderGeometry(rad, rad, x1 - x0, seg, 1, open, a0, a1).rotateZ(-Math.PI / 2).translate((x0 + x1) / 2, y, z);
  const slow: THREE.BufferGeometry[] = [], fast: THREE.BufferGeometry[] = [], endo: THREE.BufferGeometry[] = [], nuc: THREE.BufferGeometry[] = [];
  for (const b of fibres) {
    (b.slow ? slow : fast).push(cyl(r, 0, L, b.y, b.z, 20));
    endo.push(cyl(r + F.ENDO_DRAWN, 0, xEndo, b.y, b.z, 20, true));
    // myonuclei: flattened under the membrane, seen on the cut end
    for (let k = 0; k < 3; k++) { const t = rand() * Math.PI * 2; nuc.push(blob(1.2, F.NUCLEUS[1] / 2, F.NUCLEUS[0] / 2, L + 0.6, b.y + Math.cos(t) * (r - 4), b.z + Math.sin(t) * (r - 4), 8).rotateX(0)); }
    // and a few along the side, where the opened wrappings show them
    for (let k = 0; k < 2; k++) { const t = rand() * Math.PI * 2, x = xEndo + 10 + rand() * (L - xEndo - 30); nuc.push(blob(F.NUCLEUS[0] / 2, 2, 2, x, b.y + Math.cos(t) * (r + 0.6), b.z + Math.sin(t) * (r + 0.6), 8)); }
  }
  // perimysium: a sleeve round each fascicle, opened along its near side so that the fibres show
  const peri: THREE.BufferGeometry[] = [];
  for (const [y, z] of fas) { peri.push(cyl(RF + F.PERI_DRAWN, 0, xPeri, y, z, 48, true, Math.PI * 0.22, Math.PI * 1.56)); peri.push(new THREE.RingGeometry(RF, RF + F.PERI_DRAWN, 48, 1, Math.PI * 1.22, Math.PI * 1.56).rotateY(Math.PI / 2).translate(xPeri, y, z)); }
  // epimysium: a sleeve round the whole muscle, opened on the near side (z > 0) so that the fascicles can be seen
  const epi = merge([cyl(R0, 0, xEpi, C0[0], C0[1], 64, true, Math.PI * 0.3, Math.PI * 1.4), cyl(R0 + F.EPI_DRAWN, 0, xEpi, C0[0], C0[1], 64, true, Math.PI * 0.3, Math.PI * 1.4)]);
  // capillaries in the endomysium, between the fibres, with a few cross-links
  const cap: THREE.BufferGeometry[] = [];
  for (const [y, z] of caps) { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 6; k++) pts.push(V((k / 6) * xEndo, y + Math.sin(k * 1.7 + y) * 1.5, z + Math.cos(k * 1.3 + z) * 1.5)); cap.push(tube(pts, F.CAP / 2, 6, 2)); }
  // the arteriole and venule run in the perimysium between the fascicles and send branches in
  const ay = 0, az = fas[0][1] - RF * 0.15, vz = az - 70;
  const art = [tube([V(0, ay - 20, az), V(L * 0.4, ay - 14, az + 6), V(xPeri, ay - 18, az)], F.ARTERIOLE_DRAWN / 2, 12, 6)];
  const ven = [tube([V(0, ay + 22, vz), V(L * 0.4, ay + 28, vz - 8), V(xPeri, ay + 20, vz)], F.VENULE_DRAWN / 2, 12, 6)];
  for (const x of [200, 520, 840]) for (const s of [-1, 1]) { art.push(stick(V(x, ay - 20, az), V(x + 40, ay + s * (gap / 2 + F.PERI_DRAWN + 10), az + 20), F.ARTERIOLE_DRAWN / 4, 6)); ven.push(stick(V(x + 70, ay + 22, vz), V(x + 110, ay + s * (gap / 2 + F.PERI_DRAWN + 10), vz + 30), F.VENULE_DRAWN / 4, 6)); }
  // the motor nerve: a branch in the perimysium carrying two axons; each axon divides to end plates on fibres of one type only
  const ny = 0, nz = az + 60, nerve = tube([V(-40, ny + 60, nz + 40), V(180, ny + 10, nz + 10), V(L * 0.42, ny, nz)], F.NERVE_DRAWN / 2, 12, 6);
  const plateX = L * 0.58;
  // end plates on the near-facing fibres (largest z) of the two front fascicles, so that they can be seen
  const front = fibres.filter((b) => b.f < 2).sort((a, b) => b.z - a.z);
  const ofType = (s: boolean) => front.filter((b) => b.slow === s).slice(0, 6);
  const axonOf = (s: boolean, dz: number) => {
    const out: THREE.BufferGeometry[] = [], hub = V(L * 0.42, ny + (s ? 6 : -6), nz + dz);
    out.push(tube([V(-40, ny + 60 + (s ? 6 : -6), nz + 40 + dz), V(180, ny + 10 + (s ? 6 : -6), nz + 10 + dz), hub], F.AXON_DRAWN / 2, 6, 6));
    for (const b of ofType(s)) {
      const top = V(plateX + (rand() - 0.5) * 60, b.y, b.z + r + 1.5), mid = hub.clone().lerp(top, 0.5).add(V(0, 0, 40));
      out.push(tube([hub, mid, top], F.AXON_DRAWN / 2.5, 5, 5));
      out.push(blob(14, 9, 2.5, top.x, top.y, top.z, 10));                // the end plate: about 30 um across, flat on the fibre (drawn)
    }
    return out;
  };
  const axSlow = axonOf(true, 4), axFast = axonOf(false, -4);

  const lift = 1.25, fin = (g: THREE.BufferGeometry) => g.translate(-L / 2, 0, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3((v.x - L / 2) * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const fs = fibres.find((b) => b.slow && b.f === 0)!, ff = fibres.find((b) => !b.slow && b.f === 1)!;
  const parts: MicroPart[] = [
    { id: 'micro-fa-epi', name: 'Epimysium', kind: 'round the whole muscle · drawn opened', cls: 'fascia', color: [0.66, 0.62, 0.55], geometry: fin(epi), open: true, label: at(V(xEpi * 0.4, C0[0] - Math.sin(Math.PI * 1.6) * (R0 + F.EPI_DRAWN), C0[1] + Math.cos(Math.PI * 1.6) * (R0 + F.EPI_DRAWN))),
      clue: 'The outermost sheath of dense, irregular connective tissue, wrapped round a whole muscle and separating it from its neighbours so that it can slide. At the ends it runs on into the tendon.',
      description: 'A sheath of dense irregular connective tissue round the whole muscle. It separates the muscle from the tissues around it so that the muscle can move on its own, and at each end its collagen, with the perimysium and endomysium, runs on into the tendon. Drawn cut away at the front and short of the fascicles, so that what it wraps can be seen.' },
    { id: 'micro-fa-peri', name: 'Perimysium', kind: 'round each fascicle', cls: 'fascia', color: [0.78, 0.7, 0.5], geometry: fin(merge(peri)), open: true, label: at(V(xPeri, fas[1][0] + RF * 0.7, fas[1][1] + RF * 0.72)),
      clue: 'The middle wrapping: it gathers the cells into bundles and carries the larger vessels and nerve branches between them.',
      description: 'The middle layer of connective tissue: it divides the muscle into bundles of fibres, the fascicles (three are drawn, each of 37 fibres; real ones hold many more). The arterioles, venules and nerve branches run in it. The fibres of one motor unit are scattered through several fascicles, so the fascicles are mechanical rather than nerve units; and in the limbs they slide on each other as the muscle changes shape.' },
    { id: 'micro-fa-endo', name: 'Endomysium', kind: `round each fibre · ${F.ENDO} µm thick in life, drawn ${F.ENDO_DRAWN} µm`, cls: 'tendon', color: [0.62, 0.55, 0.42], geometry: fin(merge(endo)), open: true, label: at(V(xEndo - 30, front[2].y, front[2].z + r + F.ENDO_DRAWN)),
      clue: 'The innermost, finest wrapping, a mesh of collagen and reticular fibres round every single cell. The capillaries run in it, and the fluid in it feeds the cell.',
      description: 'A thin mesh of collagen and reticular fibres round each muscle fibre, outside its basement membrane. It holds the extracellular fluid that feeds the fibre and carries the capillaries. It is one continuous network through the fascicle, linking neighbouring fibres, and passes their pull on towards the tendon. Drawn five times too thick to be seen.' },
    { id: 'micro-fa-slow', name: 'Slow fibres (type I)', kind: `${um(F.FIBRE)} across · red, oxidative`, cls: 'muscle', color: [0.55, 0.1, 0.1], geometry: fin(merge(slow)), label: at(V(L - 10, fs.y, fs.z + r * 0.6)),
      clue: 'Cells that contract slowly and tire little: rich in mitochondria, myoglobin and capillaries, and driven by small motor neurons that are recruited first.',
      description: 'Slow oxidative fibres: slow myosin ATPase, many mitochondria, much myoglobin (hence red) and a dense capillary supply. They make ATP aerobically and resist fatigue, for posture and endurance. They belong to small motor units, whose small motor neurons reach threshold first: they are recruited first and carry most everyday work. Fibres of the two types lie mixed in a mosaic; every fibre of one motor unit is of one type.' },
    { id: 'micro-fa-fast', name: 'Fast fibres (type II)', kind: `${um(F.FIBRE)} across · paler, glycolytic`, cls: 'muscle', color: [0.78, 0.45, 0.4], geometry: fin(merge(fast)), label: at(V(L - 10, ff.y, ff.z + r * 0.6)),
      clue: 'Cells that contract fast and strongly but tire quickly: fewer mitochondria, little myoglobin, much glycogen. Their larger motor neurons are recruited after the slow units, as more force is needed; the most glycolytic only for the greatest efforts.',
      description: 'Fast fibres: fast myosin ATPase, more glycogen and glycolytic enzymes, less myoglobin (paler). Type IIx relies on glycolysis and tires within minutes; type IIa is fast but oxidative too and resists fatigue better. They belong to large motor units, recruited after the small ones as more force is needed (the size principle). Strength training enlarges fibres (hypertrophy), mostly by adding myofibrils; whether it also adds fibres in people is disputed.' },
    { id: 'micro-fa-nuclei', name: 'Nuclei (at the edge of each fibre)', kind: `about ${F.NUCLEUS[0]} by ${um(F.NUCLEUS[1])}`, cls: 'vein', color: [0.3, 0.24, 0.6], geometry: fin(merge(nuc)), label: at(V(L + 1, ff.y + (r - 4), ff.z)),
      clue: 'Seen on the cut ends, they lie at the rim of each cell, just under its membrane, and each cell has many: it was formed by the fusion of many cells.',
      description: 'Each skeletal muscle fibre has many nuclei, pressed to its edge under the sarcolemma: a fibre forms by the fusion of many myoblasts. Peripheral nuclei are how skeletal muscle is told from cardiac muscle (one or two central nuclei) on a slide. Central nuclei in skeletal fibres are a sign of regeneration after injury, or of some myopathies.' },
    { id: 'micro-fa-cap', name: 'Capillaries', kind: `${um(F.CAP)} across · about two to a fibre (drawn)`, cls: 'artery', color: [0.75, 0.12, 0.1], geometry: fin(merge(cap)), label: at(V(xEndo * 0.97, caps[Math.floor(caps.length * 0.3)][0], caps[Math.floor(caps.length * 0.3)][1])),
      clue: 'The smallest vessels, running alongside the cells in the finest wrapping, one in most of the gaps where three cells meet.',
      description: 'Capillaries run along the fibres in the endomysium, in the corners where fibres meet. Drawn one in each such corner, which gives about two to a fibre. The number round a fibre rises with the fibre\'s size and with endurance training; oxygen, glucose and fatty acids diffuse a few tens of micrometres into the fibre, and myoglobin helps carry the oxygen inward.' },
    { id: 'micro-fa-arteriole', name: 'Arteriole', kind: 'in the perimysium', cls: 'artery', color: [0.8, 0.15, 0.12], geometry: fin(merge(art)), label: at(V(L * 0.4, ay - 14, az + 6 + F.ARTERIOLE_DRAWN / 2)),
      clue: 'The small artery running between the bundles, with branches into them. Its smooth muscle opens it wide when the muscle works, so that blood flow can rise many times.',
      description: 'Arterioles run in the perimysium between fascicles and branch into the capillary beds of the endomysium. In exercise their smooth muscle relaxes (local metabolites, lower oxygen, nitric oxide) and blood flow to the working muscle rises many-fold. Drawn without its smooth muscle coat.' },
    { id: 'micro-fa-venule', name: 'Venule', kind: 'in the perimysium', cls: 'vein', color: [0.25, 0.2, 0.6], geometry: fin(merge(ven)), label: at(V(L * 0.4, ay + 28, vz - 8 + F.VENULE_DRAWN / 2)),
      clue: 'It collects blood from the capillary beds between the bundles. Squeezed by the contracting muscle, the veins it drains into pump blood back towards the heart.',
      description: 'Venules collect from the capillaries and join veins in the perimysium and epimysium. Contracting muscle squeezes its veins, and their valves let blood go only towards the heart: the skeletal muscle pump.' },
    { id: 'micro-fa-nerve', name: 'Motor nerve branch', kind: 'in the perimysium', cls: 'nerve', color: [0.9, 0.82, 0.3], geometry: fin(nerve), label: at(V(180, ny + 10, nz + 10 + F.NERVE_DRAWN / 2)),
      clue: 'A cable running in the bundles\' wrapping, carrying the fibres of many movement-driving cells of the spinal cord. Each fibre in it divides to reach a set of muscle cells.',
      description: 'A branch of the motor nerve, running in the perimysium. It holds the axons of many motor neurons (and sensory fibres from spindles and tendon organs). Each motor axon divides and ends on several to many muscle fibres, scattered through the muscle, one end plate to a fibre.' },
    { id: 'micro-fa-axslow', name: 'Axon of a small motor neuron', kind: 'to slow fibres only', cls: 'nerve', color: [0.95, 0.7, 0.2], geometry: fin(merge(axSlow)), label: at(V(L * 0.42 + 40, ny + 6, nz + 50)),
      clue: 'A thin fibre whose branches end on slow cells only. The spinal cell it comes from is little, so it reaches threshold with weak input and is called on first.',
      description: 'One motor neuron and all the muscle fibres it drives are a motor unit. A small neuron (high input resistance) fires with little synaptic input, so its unit is recruited first; its fibres are slow and resistant to fatigue. Drawn: its branches end on the slow fibres facing you, each with a motor end plate.' },
    { id: 'micro-fa-axfast', name: 'Axon of a large motor neuron', kind: 'to fast fibres only', cls: 'nerve', color: [0.95, 0.55, 0.15], geometry: fin(merge(axFast)), label: at(V(L * 0.42 + 40, ny - 6, nz - 30)),
      clue: 'A thicker fibre whose branches end on fast cells only. The spinal cell it comes from needs strong input to fire, so it joins in only when a big force is needed.',
      description: 'A large motor neuron drives a large unit of fast fibres. It needs more synaptic input to reach threshold, so it is recruited after the small units, when more force is needed: the size principle (Henneman). Force is graded by recruiting more units and by firing each faster. Drawn: its branches end on the fast fibres facing you.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. A fibre is ${F.FIBRE} µm across (a typical adult thigh fibre), a capillary ${F.CAP} µm; ${L / 1000} mm of the muscle's length is drawn.`,
    `Not to scale: the endomysium is drawn ${F.ENDO_DRAWN} µm thick (in life about ${F.ENDO} µm); the thickness of the perimysium and epimysium is chosen. Three small fascicles of 37 fibres are drawn; real fascicles hold far more.`,
    'Simplified: the fibres are straight, round and all one size; the slow and fast fibres are each driven by one axon here, where in life each type belongs to many motor units scattered through the muscle; the wrappings are telescoped at the near end (epimysium shortest, fibres longest) so that each can be seen.',
  ];
  return { parts, facts };
}

/**
 * Recruitment, as motion. A diagram: the order (small motor units before large ones) is the size principle; the firing
 * pattern, the force curve and how far the fibres shorten are drawn.
 */
const RC = {
  /** contraction time of a twitch, ms. measured: about 100 ms in human lateral gastrocnemius (Vandervoort and McComas 1983, as in the Skeletal muscle fibre scene, muscle.ts) */
  TWITCH: 100,
  /** the window, ms, and the seconds it plays in. Chosen */
  WINDOW_DRAWN: 1600, SHOWN: 20,
  /** how far the fibres are drawn shortening. Drawn */
  SHORTENING_DRAWN: 0.06,
  /** force from the slow unit, and from both, as a share of the most drawn. Drawn: a small unit gives a small force */
  SLOW_FORCE_DRAWN: 0.3,
};
function recruit(): Motion {
  const W = RC.WINDOW_DRAWN, ms = (v: number) => v / W, { L, fas, RF } = layout(), s = RC.SHORTENING_DRAWN, fat = 1 / Math.sqrt(1 - s);
  const tSlow = 150, tFast = 650, tOff = 1150, tEnd = 1450;
  // tension: the slow unit's force rises over about one contraction time, the fast unit adds the rest, then both relax
  const rise = (t: number, t0: number) => (t <= t0 ? 0 : 1 - Math.exp(-(t - t0) / RC.TWITCH));
  const fall = (t: number) => (t <= tOff ? 1 : Math.exp(-(t - tOff) / RC.TWITCH));
  const force = (t: number) => 100 * (RC.SLOW_FORCE_DRAWN * rise(t, tSlow) + (1 - RC.SLOW_FORCE_DRAWN) * rise(t, tFast)) * fall(t);
  const curve = Array.from({ length: 200 }, (_, k) => force((k / 199) * W));
  const sq = (a: number, b: number): Key[] => [{ at: 0, scale: 1 }, { at: ms(a), scale: 1 }, { at: ms(b), scale: [1 - s, fat, fat] }, { at: ms(tOff), scale: [1 - s, fat, fat] }, { at: ms(tEnd), scale: 1 }, { at: 1, scale: 1 }];
  const tint = (from: number, to: number, c: Vec3, most = 0.6): Key[] => [{ at: 0, color: c, tint: 0 }, { at: ms(from), color: c, tint: 0 }, { at: ms(from + 60), color: c, tint: most }, { at: ms(to), color: c, tint: most }, { at: ms(to + 200), color: c, tint: 0 }];
  const mixed = (a: Key[], b: Key[]): Key[] => [...a, ...b].sort((x, y) => x.at - y.at);
  // pulses down each axon: a train of spikes, faster for the large unit (rates drawn)
  const train = (t0: number, t1: number, every: number) => { const out: [number, number][] = []; for (let t = t0; t + 40 < t1; t += every) out.push([ms(t - 40), ms(t)]); return out; };
  const nz = fas[0][1] - RF * 0.15 + 60;
  const lane = (dy: number, dz: number): Vec3[] => [[-40, 60 + dy, nz + 40 + dz], [180, 10 + dy, nz + 10 + dz], [L * 0.42, dy, nz + dz]];
  const shift: Vec3 = [-L / 2, 0, 0];
  const mv = (p: Vec3[]): Vec3[] => p.map(([x, y, z]) => [x + shift[0], y, z]);
  const piv: Vec3 = [-L / 2, 0, 0];
  const all = ['Epimysium', 'Perimysium', 'Endomysium', 'Nuclei (at the edge of each fibre)', 'Capillaries', 'Arteriole', 'Venule', 'Motor nerve branch'];
  return {
    kind: 'schematic', seconds: W / 1000, shown: RC.SHOWN, loop: false, span: 'A contraction that grows from weak to strong',
    units: { per: F.U, origin: [0, 1.25, 0] },
    note: `A diagram of recruitment by the size principle: the small motor neuron fires first and its slow fibres contract; as more force is needed the large neuron joins in and its fast fibres add theirs. The order is the textbook one; the firing rates, the force curve (each unit's force rising over about one contraction time, ${RC.TWITCH} ms, as in a human calf muscle) and how far the fibres shorten (${Math.round(s * 100)}%) are drawn. Here every slow fibre lights with one axon and every fast fibre with the other; in life each type belongs to many units.`,
    phases: [
      { at: 0, name: 'At rest', look: ['Perimysium', 'Endomysium'],
        text: 'A muscle is fibres in bundles (fascicles), each fibre in its endomysium, each bundle in its perimysium, the whole in the epimysium. All three sheaths run together into the tendon, so the pull of every fibre reaches the bone.' },
      { at: ms(tSlow - 120), name: 'A small motor neuron fires', look: ['Axon of a small motor neuron', 'Slow fibres (type I)'],
        text: 'A weak effort excites only the smallest motor neurons: with their high input resistance a little synaptic current brings them to threshold. Each spike releases acetylcholine at every end plate of the unit, and all its fibres, scattered through the bundle, contract together: all or none for the unit.' },
      { at: ms(tSlow + 80), name: 'Slow fibres hold a small force',
        text: 'The slow (type I) fibres of the small unit give a small, steady force that resists fatigue, fuelled by oxidative metabolism from the capillaries round them. Firing them faster adds force by summation.' },
      { at: ms(tFast - 80), name: 'A large motor neuron is recruited', look: ['Axon of a large motor neuron', 'Fast fibres (type II)'],
        text: 'As the effort grows, larger motor neurons reach threshold too and their units join in: the size principle. Their fast (type II) fibres are many and strong but tire quickly. Recruiting more units, and firing each faster, is how force is graded from a pinch to a lift.' },
      { at: ms(tOff), name: 'Relaxation',
        text: 'The neurons stop firing, calcium is pumped back into the sarcoplasmic reticulum of every fibre, and the force falls. The connective tissue sheaths, stretched by the bulging fibres, help return the muscle to its resting length.' },
    ],
    tracks: [
      { kind: 'trace', title: `Force of the muscle (drawn)`, x: { label: 'Time', unit: 'ms', min: 0, max: W }, y: { label: 'force', unit: '% of the most here', min: 0, max: 110 },
        series: [{ name: 'Force', color: '#e0a458', values: curve }], times: [{ x: tSlow, label: 'small unit' }, { x: tFast, label: 'large unit' }] },
      { kind: 'stream', name: 'Spikes in the motor axons', colors: [[1, 0.95, 0.5]], radius: 4, xray: false, lanes: [
        { points: mv(lane(6, 4)), times: [0, 1, 2], pulses: train(tSlow - 40, tOff, 110), train: 3, trail: 0.004 },
        { points: mv(lane(-6, -4)), times: [0, 1, 2], pulses: train(tFast - 40, tOff, 45), train: 3, trail: 0.004 },
      ] },
      { kind: 'keys', part: 'Slow fibres (type I)', glow: 0.5, pivot: piv, keys: mixed(sq(tSlow, tSlow + 3 * RC.TWITCH), tint(tSlow, tOff, [1, 0.55, 0.2])) },
      { kind: 'keys', part: 'Fast fibres (type II)', glow: 0.5, pivot: piv, keys: mixed(sq(tSlow, tSlow + 3 * RC.TWITCH), tint(tFast, tOff, [1, 0.8, 0.35])) },
      { kind: 'keys', part: 'Axon of a small motor neuron', glow: 0.9, pivot: piv, keys: mixed(sq(tSlow, tSlow + 3 * RC.TWITCH), tint(tSlow - 40, tOff, [1, 0.95, 0.5], 0.8)) },
      { kind: 'keys', part: 'Axon of a large motor neuron', glow: 0.9, pivot: piv, keys: mixed(sq(tSlow, tSlow + 3 * RC.TWITCH), tint(tFast - 40, tOff, [1, 0.95, 0.5], 0.8)) },
      ...all.map((part): Track => ({ kind: 'keys', part, pivot: piv, keys: sq(tSlow, tSlow + 3 * RC.TWITCH) })),
    ],
  };
}

export const scene: MicroScene = {
  key: 'fascicle', title: 'Muscle fascicles and their sheaths', view: [0.75, 0.35, 1], study: ['muscular'], build: fascicle, motion: recruit(),
  names: ["Epimysium", "Perimysium", "Endomysium", "Slow fibres (type I)", "Fast fibres (type II)", "Nuclei (at the edge of each fibre)", "Capillaries", "Arteriole", "Venule", "Motor nerve branch", "Axon of a small motor neuron", "Axon of a large motor neuron"],
  of: (o) => o.system === 'muscular' && o.tissue === 'muscle',
  blurb: 'A piece of skeletal muscle cut across: fascicles of fibres in their three sheaths (epimysium, perimysium, endomysium), a mosaic of slow and fast fibres, their capillaries, and the motor nerve whose axons drive them.',
};
