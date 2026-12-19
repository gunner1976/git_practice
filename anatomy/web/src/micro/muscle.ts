import * as THREE from 'three';
import { along, rod, blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene, sample, through, type Key, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * A skeletal muscle fibre. In micrometres, then enlarged by one factor. "measured": checked against the source named;
 * "reference": the usual value of histology texts.
 */
const M = {
  /** metres of the scene per micrometre: 3000 times life size */
  U: 3e-3,
  /** fibre diameter. measured: skeletal muscle fibres up to 100 um in diameter and up to 30 cm long (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle) */
  FIBRE: 24,
  /** myofibril diameter. measured: myofibrils approximately 1.2 um in diameter (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle) */
  FIBRIL: 1.2,
  /** sarcomere at rest, and its A band (the length of the thick filaments). measured: thick filaments 1.65 um (PMC5034364); sarcomere 2.0-2.5 um is the usual range; drawn 2.4 um, the length the Sarcomere scene uses (the cardiac scene's is 2.0 um) */
  SL: 2.4, A: 1.65,
  /** T tubule, across; in skeletal muscle they lie where A and I bands meet, two to a sarcomere. measured: mean 86 nm (rat), 91 nm (toad), 96 nm (zebrafish) (Hall et al. 2020 Nat Commun; https://pmc.ncbi.nlm.nih.gov/articles/PMC7381618/). Animals: no human figure found */
  TT: 0.09,
  /** tubes of the sarcoplasmic reticulum. measured: 0.03 um (frog sartorius, longitudinal tubules); 30-60 nm (tubular SR/ER, review); 98% of free-SR tubule profiles 70 nm or less (mouse EDL) (Peachey 1965, J Cell Biol 25:209 (PMC2106683); Al-Qusairi and Laporte 2011, Skelet Muscle (PMC3156648); Boncompagni et al. 2010, Aging Cell (PMC2980556), Table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC2106683/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC3156648/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC2980556/) */
  SR: 0.06,
  /** nucleus: length and width. measured: myonuclear length 11-25 um, elongated, lying just under the sarcolemma; over 100 myonuclei per mm of human fibre (Van der Meer et al., review Is the myonuclear domain size fixed (MMU e-space); https://e-space.mmu.ac.uk/595925/2/nucleardomainreview.pdf). Weak: seen in a search-result snippet; species of the 11-25 um range not stated (the review's own measurements are rat). Width 3 was not found */
  NUCLEUS: [10, 3] as [number, number],
  /** mitochondrion. measured: intermyofibrillar mitochondria cross-sectional size 0.27 +/- 0.20 um2; mainly in the I band on each side of the Z line (J Appl Physiol 2013, Mitochondrial morphology, topology and membrane interactions in skeletal muscle (PMC3544498); https://pmc.ncbi.nlm.nih.gov/articles/PMC3544498/). Animal: mouse soleus. Paired position beside the Z line is confirmed by human and mouse EM figure legends (snippets) */
  MITO: [1.0, 0.5] as [number, number],
  /** capillary. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, 20.1 Structure and Function of Blood Vessels; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 6,
};

function muscle() {
  const { U, SL } = M, rand = rng(13), R = M.FIBRE / 2, L = 20 * SL, X0 = -L / 2;
  const P = M.FIBRIL, RF = P / 2 - 0.04;
  // the fibre's membrane, on the far side, underneath and on top: the near side is opened
  const shell = along(new THREE.CylinderGeometry(R, R, L, 40, 12, true, Math.PI * 0.36, Math.PI * 1.14), 0, 0, 0);
  // the myofibrils, close-packed; in the middle third of the length the near half of them is taken out
  const W0 = -L / 6, W1 = L / 6, sites: { y: number; z: number }[] = [];
  for (let r = -12; r <= 12; r++) for (let i = -12; i <= 12; i++) { const y = (i + 0.5 * (r & 1)) * P, z = r * P * 0.866; if (Math.hypot(y, z) <= R - 0.9) sites.push({ y, z }); }
  const zAt: number[] = []; for (let x = X0 + SL / 2; x < X0 + L - 0.1; x += SL) zAt.push(x);
  const fibrils: THREE.BufferGeometry[] = [], zl: THREE.BufferGeometry[] = [], ab: THREE.BufferGeometry[] = [];
  const ring = rod(RF + 0.035, 0.1, 0, 0, 0, 6, true), band = rod(RF + 0.02, M.A, 0, 0, 0, 6, true);
  const cut = (s: { y: number; z: number }) => s.z > -0.3;
  for (const s of sites) {
    const spans: [number, number][] = cut(s) ? [[X0, W0], [W1, X0 + L]] : [[X0, X0 + L]];
    for (const [a, b] of spans) fibrils.push(rod(RF, b - a, (a + b) / 2, s.y, s.z, 6));
    for (const x of zAt) {
      if (spans.some(([a, b]) => x - 0.1 > a && x + 0.1 < b)) zl.push(ring.clone().translate(x, s.y, s.z));
      const m = x + SL / 2;
      if (m < X0 + L && spans.some(([a, b]) => m - M.A / 2 > a && m + M.A / 2 < b)) ab.push(band.clone().translate(m, s.y, s.z));
    }
  }
  // triads on the fibrils at the face of the cut: a T tubule at each junction of A and I band, the sarcoplasmic reticulum between
  const tt: THREE.BufferGeometry[] = [], sr: THREE.BufferGeometry[] = [], face = sites.filter((s) => !cut(s) && s.z > -0.3 - P * 0.95);
  const loopT = new THREE.TorusGeometry(RF + 0.1, M.TT / 2, 5, 14).rotateY(Math.PI / 2), loopS = new THREE.TorusGeometry(RF + 0.1, M.SR * 1.4, 5, 14).rotateY(Math.PI / 2);
  const ttAt = V(0, 0, 0), srAt = V(0, 0, 0);
  for (const s of face) for (const x of zAt) {
    const m = x + SL / 2; if (m - SL / 2 < W0 || m + SL / 2 > W1) continue;
    for (const sgn of [-1, 1]) {
      const j = m + sgn * M.A / 2;                                       // where the A band ends
      tt.push(loopT.clone().translate(j, s.y, s.z));
      sr.push(loopS.clone().translate(j - sgn * 0.16, s.y, s.z), loopS.clone().translate(j + sgn * 0.16, s.y, s.z));   // terminal cisternae either side: a triad
      if (Math.abs(s.y - 2.4) < P * 0.6 && !ttAt.lengthSq()) { ttAt.set(j, s.y, s.z + RF + 0.1); srAt.set(m, s.y, s.z + RF + 0.1); }
    }
    for (let k = 0; k < 6; k++) { const t = k * Math.PI / 3 + 0.3; sr.push(rod(M.SR / 2, M.A - 0.5, m, s.y + Math.cos(t) * (RF + 0.1), s.z + Math.sin(t) * (RF + 0.1), 4, true)); }
  }
  // tubules from the membrane to the triads, on top, where the opening shows them
  for (const x of zAt) for (const sgn of [-1, 1]) { const j = x + SL / 2 + sgn * M.A / 2; if (j > W0 && j < W1) tt.push(stick(V(j, R * 0.99, 0.3), V(j, R * 0.45, 0.3), M.TT / 2, 5)); }
  // nuclei under the membrane, mitochondria beside the Z lines
  const nuclei = [[-L * 0.3, 2.2], [L * 0.05, 3.6], [L * 0.33, 2.9], [-L * 0.05, 4.9]].map(([x, t]) => blob(M.NUCLEUS[0] / 2, M.NUCLEUS[1] / 2, M.NUCLEUS[1] * 0.75, x, Math.cos(t) * (R - 1.4), Math.sin(t) * (R - 1.4), 14).rotateX(0));
  const mito: THREE.BufferGeometry[] = [], pill = along(new THREE.CapsuleGeometry(M.MITO[1] / 2, M.MITO[0] - M.MITO[1], 1, 5), 0, 0, 0).rotateZ(Math.PI / 2);
  for (const s of face) for (const x of zAt) if (x > W0 && x < W1 && rand() < 0.8) for (const sgn of [-1, 1]) mito.push(pill.clone().translate(x + sgn * 0.32, s.y + (rand() - 0.5) * 0.3, s.z + RF + 0.3));
  for (let k = 0; k < 60; k++) { const t = rand() * Math.PI * 2, x = X0 + 1 + rand() * (L - 2); if (Math.sin(t) > -0.3 * 0 && Math.cos(t) < 0.8) mito.push(pill.clone().rotateX(rand() * 3).translate(x, Math.cos(t) * (R - 0.45), Math.sin(t) * (R - 0.45))); }
  // the motor end plate: an axon's end, in a shallow trough on top of the fibre towards one end
  const ex = L * 0.3, plate: THREE.BufferGeometry[] = [], axon = tube([V(ex - 14, R + 22, -10), V(ex - 6, R + 10, -5), V(ex, R + 2.5, -2)], 1.6, 10, 5);
  for (let k = 0; k < 5; k++) { const a = -0.9 + k * 0.45; plate.push(tube([V(ex, R + 2.2, -2), V(ex + Math.cos(a) * 4, R * Math.cos(0.12 + 0.05 * k) + 0.9, -2 + Math.sin(a) * 4 - 1), V(ex + Math.cos(a) * 8, Math.sqrt(R * R - (Math.sin(a) * 7 - 3) ** 2) + 0.7, Math.sin(a) * 7 - 3)], 0.9, 7, 4), blob(1.5, 0.8, 1.5, ex + Math.cos(a) * 8, Math.sqrt(R * R - (Math.sin(a) * 7 - 3) ** 2) + 0.5, Math.sin(a) * 7 - 3, 8)); }
  const myelin = tube([V(ex - 30, R + 46, -20), V(ex - 14, R + 22, -10)], 2.6, 10, 3);
  // a capillary alongside
  const cap = tube([V(X0, -R - 1.6 - M.CAP / 2, 4), V(X0 + L * 0.3, -R - 1.2 - M.CAP / 2, 5.5), V(X0 + L * 0.7, -R - 1.8 - M.CAP / 2, 4.5), V(X0 + L, -R - 1.4 - M.CAP / 2, 6)], M.CAP / 2, 12, 6);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const front = sites.filter((s) => cut(s)).sort((a, b) => b.z - a.z || b.y - a.y)[0];
  const parts: MicroPart[] = [
    { id: 'micro-sk-fibre', name: 'Muscle fibre (sarcolemma)', kind: `one cell · ${um(M.FIBRE)} across here, 10–100 µm in life`, cls: 'muscle', color: [0.5, 0.2, 0.18], geometry: fin(shell), open: true, label: at(V(X0 + L * 0.12, R * 0.82, -R * 0.55)),
      clue: 'One very long cell, up to many centimetres, with many nuclei. Its membrane carries the action potential that the nerve starts at the end plate.',
      description: 'A skeletal muscle fibre is one cell: formed by the fusion of many, it has many nuclei and can be centimetres long (a short piece is drawn, opened). Its membrane, the sarcolemma, carries an action potential from the motor end plate along the fibre and down the T tubules. Skeletal muscle is striated and voluntary, and each fibre contracts only when its motor neuron fires.' },
    { id: 'micro-sk-fibril', name: 'Myofibril', kind: `${um(M.FIBRIL)} across`, cls: 'muscle', color: [0.6, 0.2, 0.17], geometry: fin(merge(fibrils)), label: at(V(X0 + L * 0.1, front.y, front.z + RF)),
      clue: 'A rod of contractile protein running the whole length of the cell, a chain of identical units end to end. The cell is packed with hundreds of these.',
      description: 'A rod of contractile proteins as long as the fibre: a chain of sarcomeres end to end. This fibre holds about three hundred; a thick one holds thousands. Because the sarcomeres of neighbouring myofibrils are in register, the whole fibre is striped. See the Sarcomere scene for the filaments inside one.' },
    { id: 'micro-sk-z', name: 'Z line', kind: `every ${um(SL)}`, cls: 'tendon', color: [0.16, 0.05, 0.06], geometry: fin(merge(zl)), label: at(V(zAt[2], front.y, front.z + RF + 0.04)),
      clue: 'The boundary between one contractile unit and the next. The thin filaments are anchored to it, and these boundaries move closer together when the muscle shortens.',
      description: 'The boundary of a sarcomere, in the middle of the pale I band; the thin filaments are anchored to it. A sarcomere runs from one Z line to the next. In contraction the Z lines are pulled closer together.' },
    { id: 'micro-sk-a', name: 'A band', kind: `${um(M.A)} long`, cls: 'muscle', color: [0.32, 0.07, 0.07], geometry: fin(merge(ab)), label: at(V(zAt[4] + SL / 2, front.y, front.z + RF + 0.03)),
      clue: 'The dark band: the full length of the thick filaments. It is the one band that does not change length when the muscle contracts.',
      description: 'The dark band of the striation: the stretch that holds the thick (myosin) filaments, overlapped at each end by thin filaments. It keeps its length in contraction, because the filaments slide and do not shorten. The pale stretch between two A bands is the I band (thin filaments only), which shortens, as does the H zone in the middle of the A band.' },
    { id: 'micro-sk-tt', name: 'T tubules', kind: `${um(M.TT)} across`, cls: 'heart', color: [0.9, 0.62, 0.45], geometry: fin(merge(tt)), label: at(ttAt),
      clue: 'Tubes of the surface membrane that run into the cell, two to each contractile unit, so that the impulse reaches every part of the cell at once.',
      description: 'Tubes of the sarcolemma running in across the fibre, carrying the action potential deep inside. In skeletal muscle there are two to each sarcomere, where the A band meets the I band. Each runs between two swollen ends of the sarcoplasmic reticulum: the three together are a triad. A voltage sensor in the T tubule (the DHP receptor) is mechanically linked to the calcium release channel (the ryanodine receptor) of the reticulum: depolarization opens it directly.' },
    { id: 'micro-sk-sr', name: 'Sarcoplasmic reticulum', kind: `tubes ${um(M.SR)} across`, cls: 'organ', color: [0.3, 0.5, 0.8], geometry: fin(merge(sr)), label: at(srAt),
      clue: 'A sleeve of membrane round each myofibril that stores calcium, lets it out when the impulse arrives, and pumps it back to end the contraction.',
      description: 'A network of membrane tubes around each myofibril (drawn on one row), swollen where it meets the T tubules. It stores calcium. Released calcium binds troponin and contraction begins; an ATP-driven pump (SERCA) takes it back and the muscle relaxes. Relaxation as well as contraction therefore needs ATP.' },
    { id: 'micro-sk-nucleus', name: 'Nuclei', kind: `about ${M.NUCLEUS[0]} by ${um(M.NUCLEUS[1])}`, cls: 'vein', color: [0.34, 0.26, 0.6], geometry: fin(merge(nuclei)), label: at(V(L * 0.05, Math.cos(3.6) * (R - 1.4), Math.sin(3.6) * (R - 1.4) + M.NUCLEUS[1] * 0.7)),
      clue: 'There are many of these in the one cell, and they lie at its edge, just under the membrane, out of the way of the contractile rods.',
      description: 'A skeletal muscle fibre has many nuclei, flattened against the inside of its membrane. (Cardiac muscle cells have one or two, in the middle; smooth muscle cells one.) The fibre cannot divide; it is repaired and enlarged by satellite cells that lie on its surface and fuse with it.' },
    { id: 'micro-sk-mito', name: 'Mitochondria', kind: `about ${M.MITO[0]} by ${um(M.MITO[1])}`, cls: 'liver', color: [0.8, 0.45, 0.16], geometry: fin(merge(mito)), label: at(V(zAt[9] + 0.32, face[Math.floor(face.length / 2)].y, face[Math.floor(face.length / 2)].z + RF + 0.5)),
      clue: 'They make ATP with oxygen. Fibres built for endurance have many, with much myoglobin, and are red; fibres built for brief power have few and are pale.',
      description: 'In pairs beside the Z lines and in a layer under the membrane. Slow, oxidative (type I, red) fibres have many, with much myoglobin and a rich blood supply, and resist fatigue; fast, glycolytic (type IIx, white) fibres have few, rely on glycolysis and tire quickly. Between them, fast oxidative-glycolytic (type IIa) fibres contract fast yet have many mitochondria and resist fatigue fairly well. All the fibres of one motor unit are of one type.' },
    { id: 'micro-sk-endplate', name: 'Motor end plate', kind: 'neuromuscular junction', cls: 'artery', color: [0.75, 0.3, 0.5], geometry: fin(merge(plate)), label: at(V(ex + 6, R + 1.6, -1)),
      clue: 'Where the nerve meets the muscle cell. Acetylcholine released here opens channels in the cell\'s membrane, and every impulse in the nerve gives one in the muscle.',
      description: 'The synapse between a motor neuron and the fibre: the neuromuscular junction. The terminal releases acetylcholine, which opens nicotinic receptors (ligand-gated cation channels) in the membrane beneath; the end plate depolarizes far past threshold, so one nerve impulse always gives one muscle impulse. Acetylcholinesterase in the cleft ends it. Curare blocks the receptors; in myasthenia gravis antibodies destroy them.' },
    { id: 'micro-sk-axon', name: 'Motor axon', kind: 'nerve fibre', cls: 'fascia', color: [0.62, 0.6, 0.5], geometry: fin(merge([axon, myelin])), label: at(V(ex - 14, R + 22, -10 + 2.6)),
      clue: 'The fibre of the nerve cell that drives this muscle cell. It loses its wrapping just before it ends.',
      description: 'A branch of the axon of a motor neuron, myelinated until just before it ends. One motor neuron and all the muscle fibres its branches reach are a motor unit; they contract together. Force is graded by recruiting more units and by firing them faster (summation, up to tetanus).' },
    { id: 'micro-sk-cap', name: 'Capillary', kind: `${um(M.CAP)} across`, cls: 'artery', color: [0.7, 0.1, 0.08], geometry: fin(cap), label: at(V(X0 + L * 0.3, -R - 1.2, 5.5 + M.CAP / 2)),
      clue: 'The smallest blood vessel, running alongside. Oxygen and glucose leave it here; carbon dioxide, lactate and heat are carried away.',
      description: 'Capillaries run alongside every fibre, in the thin connective tissue between fibres (endomysium). A red blood cell, 7 to 8 micrometres across, just fits.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. The fibre drawn is a slender one, ${M.FIBRE} µm across, so that all of its ${sites.length} myofibrils can be drawn; a thick fibre is four times as wide and holds thousands. A sarcomere is ${SL} µm, its A band ${M.A} µm.`,
    'Simplified: the reticulum and triads are drawn on one row of myofibrils (every myofibril has them); T tubules run straight; the end plate has no junctional folds; myofibrils are round rods in a regular array.',
  ];
  return { parts, facts };
}

/**
 * From nerve impulse to twitch (excitation-contraction coupling), as motion. A diagram of the sequence: the order is
 * the textbook one. From a source: how long a twitch lasts. Drawn: the shape of the tension curve, the latent period,
 * the paths, the colours, how fast the impulse is shown spreading, and how far the fibre shortens.
 */
const TW = {
  /** contraction time (from the start of tension to its peak), ms. measured: about 100 ms in human lateral gastrocnemius, about 157 ms in soleus (Vandervoort & McComas 1983, abstract read); the same 100 ms the sarcomere scene uses. The curve's shape is Fuglevand's twitch, f(t) = (t/T)·e^(1−t/T) with T this contraction time (Fuglevand, Winter and Patla 1993, J Neurophysiol 70:2470, as restated in Nagamori et al. 2021, PLoS Comput Biol 17:e1008707, PMC7971898), so tension is still falling when the window ends: a slow twitch outlasts 100 ms. OpenStax's "a few milliseconds or 100 milliseconds, depending on the muscle type" (10.4) is the range across muscles */
  TWITCH: 100,
  /** how long an action potential lasts, ms. measured: depolarization and repolarization "within approximately 2 milliseconds", said of a neuron (OpenStax Anatomy and Physiology 2e, 12.4 The Action Potential; https://openstax.org/books/anatomy-and-physiology-2e/pages/12-4-the-action-potential) */
  SPIKE: 2,
  /** tension at the peak of summation (what the source calls incomplete tetanus) against one twitch. measured: "about three to four times greater than the tension of a single twitch" (OpenStax 10.4, as above) */
  TETANUS: [3, 4] as [number, number],
  /** the latent period, ms after the impulse reaches the end plate before tension begins. Drawn, not measured */
  LATENT_DRAWN: 8,
  /** when the nerve impulse reaches the end plate, ms into the window; the window, ms; the seconds it plays in */
  START: 10, WINDOW: 420, SHOWN: 24,
  /** how long the impulse is drawn taking to run from the end plate to the far end of the piece of fibre, ms. Drawn, not to scale */
  SPREAD_DRAWN: 6,
  /** how much the fibre is drawn shortening. Drawn, not measured */
  SHORTENING_DRAWN: 0.1,
};
function coupling(): Motion {
  const W = TW.WINDOW, ms = (v: number) => v / W, T0 = TW.START, R = M.FIBRE / 2, L = 20 * M.SL, X0 = -L / 2, ex = L * 0.3, s = TW.SHORTENING_DRAWN, fat = 1 / Math.sqrt(1 - s);
  const TL = T0 + TW.LATENT_DRAWN, TP = TL + TW.TWITCH, TE = TL + 4 * TW.TWITCH;
  // Fuglevand's twitch: zero before the latent period, peak 100% at one contraction time, about 20% left at four
  const twitchAt = (t: number) => (t <= TL ? 0 : ((t - TL) / TW.TWITCH) * Math.exp(1 - (t - TL) / TW.TWITCH));
  const tension = sample((u) => 100 * twitchAt(u * W), 240);
  const pulse = (start: number, c: [number, number, number], a: number, len = 5) => Array.from({ length: 256 }, (_, k) => { const t = (k / 255) * W - start, u = t < 0 ? 0 : t < 1 ? t : t < len ? 1 - (t - 1) / (len - 1) : 0; return [c[0], c[1], c[2], a * u] as [number, number, number, number]; });
  // down the axon to the end plate, then along the fibre both ways from the end plate
  const a0: Vec3 = [ex - 30, R + 46, -20], a1: Vec3 = [ex, R + 2.5, -2], al = Math.hypot(a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]);
  const away = sample((u) => (Math.abs(X0 + u * L - ex) / (ex - X0)) * ms(TW.SPREAD_DRAWN), 64), fibre = { origin: [X0, 0, 0] as Vec3, axis: [1, 0, 0] as Vec3, length: L, delay: away };
  const squeeze = (extra: Key[] = []): Key[] => ([...extra, { at: 0, scale: 1 }, { at: ms(TL), scale: 1 }, { at: ms(TP), scale: [1 - s, fat, fat] }, { at: ms(TE), scale: 1 }] as Key[]).sort((a, b) => a.at - b.at);
  const tint = (from: number, to: number, c: Vec3, fade = 8): Key[] => [{ at: 0, color: c, tint: 0 }, { at: ms(from), color: c, tint: 0 }, { at: ms(from + 2), color: c, tint: 1 }, { at: ms(to), color: c, tint: 1 }, { at: ms(to + fade), color: c, tint: 0 }];
  const still = ['Myofibril', 'Z line', 'A band', 'Nuclei', 'Mitochondria', 'Capillary'];
  // acetylcholine from the five endings on to the membrane under them; calcium from the reticulum of the opened stretch on to the myofibrils
  const ach: Vec3[][] = Array.from({ length: 5 }, (_, k) => { const a = -0.9 + k * 0.45, z = Math.sin(a) * 7 - 3, x = ex + Math.cos(a) * 8, y = Math.sqrt(R * R - z * z); return [[x, y + 0.9, z], [x, y - 0.5, z]] as Vec3[]; });
  const ca: Vec3[][] = []; for (let x = -L / 6 + M.SL / 2; x < L / 6; x += M.SL / 2) for (const y of [-7.2, -4.8, -2.4, 0, 2.4, 4.8, 7.2]) ca.push([[x, y, -0.3], [x + 0.5, y + 0.4, -1.5]]);
  const plate: [Vec3, Vec3] = [[ex - 12, R - 8, -12], [ex + 14, R + 14, 10]], triads: [Vec3, Vec3] = [[-L / 6 - 1, -R, -R * 0.6], [L / 6 + 1, R, R]];
  return {
    kind: 'schematic', seconds: W / 1000, shown: TW.SHOWN, loop: false, span: 'The window of the trace, with one twitch',
    units: { per: M.U, origin: [0, 1.2, 0] },
    note: `A diagram of the sequence: the order of the steps is the textbook one. The twitch is that of a human calf muscle: tension peaks ${TW.TWITCH} ms after it starts (lateral gastrocnemius; Vandervoort & McComas 1983) and falls off more slowly, on Fuglevand's curve; its latent period (${TW.LATENT_DRAWN} ms) is drawn. The bands of colour mark the action potential passing; the dots are acetylcholine and calcium ions, drawn thousands of times too large, on paths that are drawn. How far the fibre shortens (${Math.round(s * 100)}%) is drawn: a fibre held at both ends would build tension without shortening.`,
    scale: `The spread of the impulse along the fibre is drawn slowly enough to be seen (${TW.SPREAD_DRAWN} ms for this short piece) and is not to scale; the action potential of the muscle fibre itself lasts only a few milliseconds (about 2 to 5 ms), so it is over before the tension has risen far.`,
    phases: [
      { at: 0, name: 'The motor neuron fires', look: ['Motor axon', 'Motor end plate'],
        text: 'An action potential comes down the motor axon. One motor neuron and all the fibres its branches reach are a motor unit: they fire together, all or none. Small units, with few fibres, are recruited first and give fine control; more force means recruiting larger units and firing them faster.' },
      { at: ms(T0), name: 'Acetylcholine at the end plate', frame: plate,
        text: 'At the terminal, voltage-gated Ca²⁺ channels open and vesicles release acetylcholine into the cleft. It binds nicotinic receptors on the motor end plate: ligand-gated channels that let Na⁺ in (and some K⁺ out). The end plate depolarizes well past threshold, so every nerve impulse gives one muscle impulse. Acetylcholinesterase in the cleft then destroys the transmitter.' },
      { at: ms(T0 + 3), name: 'Action potential along the sarcolemma and down the T tubules', look: ['Muscle fibre (sarcolemma)'],
        text: 'Voltage-gated Na⁺ channels around the end plate open, and an action potential runs along the sarcolemma in both directions. At each T tubule it turns inward, so that the middle of the fibre is reached almost as soon as its surface. This begins the latent period, which lasts until calcium has been released from the sarcoplasmic reticulum (the next step): the membrane has fired, but no tension has appeared yet.' },
      { at: ms(TL), name: 'Calcium released from the sarcoplasmic reticulum', frame: triads,
        text: 'At the triads the voltage sensor in the T tubule (the dihydropyridine receptor) is linked mechanically to the release channel (the ryanodine receptor) of the sarcoplasmic reticulum. It pulls the channel open and Ca²⁺ floods out of the store. Skeletal muscle needs no calcium from outside the cell for this, unlike cardiac muscle.' },
      { at: ms(TL + 10), name: 'Cross-bridges cycle: the contraction phase',
        text: 'Ca²⁺ binds troponin C, which shifts tropomyosin off the myosin-binding sites on actin. Myosin heads attach, pull (the power stroke), release when a new ATP binds, and re-cock as it is split. The thin filaments slide inward: the Z lines come closer, the I band and H zone narrow, and the A band keeps its length.' },
      { at: ms(TP), name: 'Relaxation',
        text: `The Ca²⁺ pump of the sarcoplasmic reticulum (SERCA) takes the calcium back, using ATP; troponin lets go, tropomyosin covers the sites, and tension falls. A second impulse before this is over adds to the first (wave summation); as the rate rises the tension climbs to about ${TW.TETANUS[0]} to ${TW.TETANUS[1]} times that of one twitch (incomplete tetanus), and at a still higher rate the relaxation phase disappears and the twitches fuse completely (complete tetanus).` },
    ],
    tracks: [
      { kind: 'trace', title: 'Tension of one twitch (shape drawn)', x: { label: 'Time', unit: 'ms', min: 0, max: W }, y: { label: 'tension', unit: '% of peak', min: 0, max: 110 },
        series: [{ name: 'Tension', color: '#e0a458', values: tension }], times: [{ x: T0 + 3, label: 'action potential' }] },
      { kind: 'deform', part: 'Motor axon', mode: 'colour', origin: a0, axis: [(a1[0] - a0[0]) / al, (a1[1] - a0[1]) / al, (a1[2] - a0[2]) / al], length: al, delay: ms(6), colors: pulse(T0 - 7, [1, 0.8, 0.2], 1), glow: 0.8 },
      { kind: 'deform', part: 'Muscle fibre (sarcolemma)', mode: 'colour', ...fibre, colors: pulse(T0 + 3, [1, 0.3, 0.08], 1, 8), glow: 0.7 },
      { kind: 'deform', part: 'T tubules', mode: 'colour', ...fibre, colors: pulse(T0 + 4, [1, 0.45, 0.1], 1, 8), glow: 1 },
      { kind: 'keys', part: 'Muscle fibre (sarcolemma)', pivot: [0, 0, 0], keys: squeeze() },
      { kind: 'keys', part: 'T tubules', pivot: [0, 0, 0], keys: squeeze() },
      { kind: 'keys', part: 'Motor axon', pivot: [0, 0, 0], keys: squeeze() },
      ...still.map((part): Track => ({ kind: 'keys', part, pivot: [0, 0, 0], keys: squeeze() })),
      { kind: 'keys', part: 'Motor end plate', glow: 1, pivot: [0, 0, 0], keys: squeeze(tint(T0 - 1, T0 + 5, [0.4, 1, 0.55], 5)) },
      { kind: 'keys', part: 'Sarcoplasmic reticulum', glow: 0.9, pivot: [0, 0, 0], keys: squeeze(tint(TL - 1, TP - 6, [0.65, 0.9, 1], 30)) },
      { kind: 'flow', name: 'Acetylcholine', paths: ach, count: 60, radius: 0.22, colors: [[0.3, 0.95, 0.5]], spread: 1.1, emit: [ms(T0), ms(T0 + 3)], life: ms(3) },
      { kind: 'flow', name: 'Calcium ions (Ca²⁺) from the sarcoplasmic reticulum', paths: ca, count: 220, radius: 0.13, colors: [[0.75, 0.95, 1]], spread: 0.45, emit: [ms(TL), ms(TL + 10)], life: ms(8), hold: ms(TP + 15) },
    ],
  };
}

export const scene: MicroScene = {
  key: 'muscle', title: 'Skeletal muscle fibre', view: [0.6, 0.5, 1], study: ['muscular'], first: 'Muscle fibre (sarcolemma)', build: muscle, motion: coupling(),
  names: ["Muscle fibre (sarcolemma)", "Myofibril", "Z line", "A band", "T tubules", "Sarcoplasmic reticulum", "Nuclei", "Mitochondria", "Motor end plate", "Motor axon", "Capillary"],
  of: (o) => o.system === 'muscular' && o.tissue === 'muscle',
  blurb: 'A short piece of one skeletal muscle fibre, opened: its myofibrils with their bands, the triads, its nuclei at the edge, and the nerve ending that drives it.',
};
