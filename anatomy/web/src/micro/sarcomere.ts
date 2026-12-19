import * as THREE from 'three';
import { rod, blob, merge, V, stick, through, sample, at, type MicroPart, type MicroScene, type Motion, type Vec3, type Key, type Track } from './kit.ts';

/**
 * One sarcomere: the filaments. In nanometres, then enlarged by one factor. "measured": checked against the source
 * named; "reference": the usual value of texts.
 */
const F = {
  /** metres of the scene per nanometre: 200,000 times life size */
  U: 2e-4,
  /** sarcomere at rest. measured: each sarcomere approximately 2 um; human vastus lateralis in vivo 2.84 +/- 0.16 um at rest (knee 50 deg) (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; Chen et al. 2016 J Biomech, seen in a snippet only; https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle). 2400 nm is taken, the same as the muscle fibre scene: between the textbook figure and the in-vivo one, and on the plateau of these filaments (2.38-2.54 um, computed below) */
  SL: 2400,
  /** thick filament: length, diameter. measured: 1.65 um long, the same in every vertebrate muscle (PMC5034364); reference: 15 nm thick */
  THICK: [1650, 15] as [number, number],
  /** thin filament: length, diameter. measured: 1.19 +/- 0.08 to 1.37 +/- 0.04 um in human deltoid and pectoralis major biopsies, by tropomodulin's place from the Z line (Gokhin et al. 2012, Am J Physiol Cell Physiol 302:C555, abstract read; PMC3287155); the shortest of those means, 1.19 um, is taken, the one with which a 2.4 um resting sarcomere lies on the plateau. reference: 7-8 nm thick */
  THIN: [1190, 8] as [number, number],
  /** thick filaments stand in a hexagonal array. measured: the arrangement (NBK28204); reference: about 42 nm apart */
  LATTICE: 42,
  /** myosin heads: one crown of three pairs every 14.3 nm, none in the middle 160 nm. measured: crowns of heads separated by 14.3 nm, repeat 42.9 nm, three myosin molecules per crown; bare zone about 160 nm wide (Luther and Squire 2014 Biology (PMC4280514); Taylor et al. 2015 PNAS 112:E3806 (PMC4517226); https://pmc.ncbi.nlm.nih.gov/articles/PMC4280514/) */
  CROWN: 14.3, BARE: 160,
  /** tropomyosin spans seven actins, with one troponin: every 38.5 nm along the thin filament. measured: 38.5 nm long tropomyosin coiled coil spanning seven successive actins; one troponin for every seven actins (Tobacman 2021, Biophys J (PMC7820733); https://pmc.ncbi.nlm.nih.gov/articles/PMC7820733/) */
  TROPONIN: 38.5,
};

function sarcomere() {
  const { U } = F, half = F.SL / 2, a = F.LATTICE;
  // thick filaments on a triangular array (two rings round one), thin filaments at the middle of each triangle
  const thickAt: [number, number][] = [], thinAt: [number, number][] = [];
  for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) if (Math.abs(q + r) <= 2) thickAt.push([a * (q + r / 2), a * r * 0.866]);
  const seen = new Set<string>();
  for (const [y, z] of thickAt) for (let k = 0; k < 6; k++) {
    const t = Math.PI / 6 + k * Math.PI / 3, p: [number, number] = [y + Math.cos(t) * a / Math.sqrt(3), z + Math.sin(t) * a / Math.sqrt(3)], key = `${Math.round(p[0])}|${Math.round(p[1])}`;
    if (!seen.has(key)) { seen.add(key); thinAt.push(p); }
  }
  const thick: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = [], thin: THREE.BufferGeometry[] = [], tn: THREE.BufferGeometry[] = [], titin: THREE.BufferGeometry[] = [];
  const TL = F.THICK[0], TR = F.THICK[1] / 2;
  for (const [y, z] of thickAt) {
    // tapered at its ends
    thick.push(rod(TR, TL - 80, 0, y, z, 8), stick(V(-TL / 2, y, z), V(-TL / 2 + 40, y, z), TR, 8, false, TR * 0.4), stick(V(TL / 2, y, z), V(TL / 2 - 40, y, z), TR, 8, false, TR * 0.4));
    // the heads: crowns of three, each turned 40 degrees from the last, pointing away from the middle
    for (const sgn of [-1, 1]) for (let k = 0, x = F.BARE / 2; x < TL / 2 - 20; x += F.CROWN, k++) for (let j = 0; j < 3; j++) {
      const t = k * 0.698 + j * 2.094, c = Math.cos(t), s = Math.sin(t);
      heads.push(stick(V(sgn * x, y + c * TR, z + s * TR), V(sgn * (x + 5), y + c * (TR + 11), z + s * (TR + 11)), 2.2, 4, true, 3.2));
    }
    // titin: a spring from the Z disc to the end of the thick filament
    for (const sgn of [-1, 1]) { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 10; k++) { const x = sgn * (TL / 2 + (half - TL / 2) * (k / 10)); pts.push(V(x, y + (k % 2 ? 3 : -3) * (k > 0 && k < 10 ? 1 : 0), z)); } for (let k = 0; k < 10; k++) titin.push(stick(pts[k], pts[k + 1], 0.9, 4)); }
  }
  const NL = F.THIN[0], NR = F.THIN[1] / 2, bead = blob(3.6, 3.6, 3.6, 0, 0, 0, 6);
  for (const [y, z] of thinAt) for (const sgn of [-1, 1]) {
    thin.push(stick(V(sgn * half, y, z), V(sgn * (half - NL), y, z), NR, 6));
    for (let x = 30, k = 0; x < NL - 10; x += F.TROPONIN, k++) { const t = k * 2.2; tn.push(bead.clone().translate(sgn * (half - x), y + Math.cos(t) * (NR + 1.5), z + Math.sin(t) * (NR + 1.5))); }
  }
  const W = a * 2.6;
  const zdisc = [-1, 1].map((sgn) => new THREE.CylinderGeometry(W, W, 30, 6, 1).rotateZ(Math.PI / 2).translate(sgn * (half + 15), 0, 0));
  const mline = thickAt.flatMap(([y, z], i) => thickAt.slice(i + 1).filter(([y2, z2]) => Math.abs(Math.hypot(y2 - y, z2 - z) - a) < 1).map(([y2, z2]) => stick(V(0, y, z), V(0, y2, z2), 2, 4)));
  // the bands, marked above the bundle by brackets
  const bracket = (x0: number, x1: number, h: number) => merge([stick(V(x0, h, 0), V(x1, h, 0), 3, 5), stick(V(x0, h - 16, 0), V(x0, h + 16, 0), 3, 5), stick(V(x1, h - 16, 0), V(x1, h + 16, 0), 3, 5)]);
  const top = W + 40;
  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const nm = (v: number) => `${v} nm`, out = thickAt[thickAt.length - 1], outThin = [...thinAt].sort((p, q) => q[1] - p[1])[0];
  const parts: MicroPart[] = [
    { id: 'micro-sm-thick', name: 'Thick filament (myosin)', kind: `${TL / 1000} µm long, ${nm(F.THICK[1])} thick`, cls: 'muscle', color: [0.5, 0.12, 0.12], geometry: fin(merge(thick)), label: at(V(-TL * 0.3, out[0], out[1] + TR)),
      clue: 'A bundle of about three hundred molecules of the motor protein, tails together and heads sticking out. It stays in the middle of the unit and does not change length.',
      description: 'A bundle of about three hundred myosin molecules, their tails packed into the shaft and their heads projecting from it, pointing away from the middle on each side. It is 1.65 µm long in every vertebrate muscle, and its length is the A band. It does not shorten: the filaments slide.' },
    { id: 'micro-sm-head', name: 'Myosin heads (cross-bridges)', kind: 'motors', cls: 'artery', color: [0.85, 0.3, 0.25], geometry: fin(merge(heads)), label: at(V(TL * 0.25, out[0] + TR + 10, out[1] + TR + 8)),
      clue: 'The motors. Each binds the thin filament, swings, lets go and re-cocks, using one ATP each time. Without ATP they cannot let go.',
      description: 'The motor of contraction. The cycle: with ADP and phosphate bound, a head attaches to actin (a cross-bridge); releasing the phosphate, it swings and pulls the thin filament towards the middle (the power stroke); ADP leaves; a new ATP binds and the head lets go; splitting that ATP re-cocks it. So ATP is needed to detach: with none, the heads stay locked on, which is rigor mortis.' },
    { id: 'micro-sm-thin', name: 'Thin filament (actin)', kind: `${NL / 1000} µm long, ${nm(F.THIN[1])} thick`, cls: 'muscle', color: [0.8, 0.55, 0.3], geometry: fin(merge(thin)), label: at(V(-half + NL * 0.3, outThin[0], outThin[1] + NR)),
      clue: 'Two strands of small globular protein twisted together, anchored at the end of the unit and reaching in towards the middle. The motors pull on it.',
      description: 'Two strands of actin twisted together, anchored in the Z disc and reaching in between the thick filaments. Each thick filament is surrounded by six of them. In contraction they are pulled towards the middle of the sarcomere; nothing shortens but the overlap grows.' },
    { id: 'micro-sm-tn', name: 'Troponin and tropomyosin', kind: `one every ${nm(F.TROPONIN)}`, cls: 'nerve', color: [0.9, 0.75, 0.1], geometry: fin(merge(tn)), label: at(V(half - NL * 0.5, outThin[0] + NR + 4, outThin[1] + NR + 4)),
      clue: 'The switch. At rest a long strand of one covers the binding sites; when calcium binds the other, the strand shifts and the sites are uncovered.',
      description: 'The calcium switch of striated muscle. Tropomyosin, a long strand lying along the thin filament, covers the sites where myosin binds. Troponin (marked by the beads) holds it there. When calcium from the sarcoplasmic reticulum binds troponin, tropomyosin is moved aside, the heads can attach, and the cycle runs for as long as calcium stays. (Smooth muscle has no troponin: there calcium works through calmodulin and a kinase that phosphorylates myosin.)' },
    { id: 'micro-sm-z', name: 'Z disc', kind: 'the end of the sarcomere', cls: 'tendon', color: [0.2, 0.08, 0.1], geometry: fin(merge(zdisc)), label: at(V(half + 15, W * 0.6, W * 0.6)),
      clue: 'The plate at each end of the unit, to which the thin filaments are fixed. Two of these mark out one unit.',
      description: 'The plate at each end of a sarcomere, where the thin filaments of this sarcomere and the next are anchored (by alpha-actinin). Only a patch of it is drawn: a real one spans the whole myofibril, a micrometre across.' },
    { id: 'micro-sm-m', name: 'M line', kind: 'the middle of the sarcomere', cls: 'tendon', color: [0.35, 0.2, 0.4], geometry: fin(merge(mline)), label: at(V(0, out[0] - a / 2, out[1])),
      clue: 'Links that tie the thick filaments to each other at their middles and keep them in their array.',
      description: 'Proteins that cross-link the thick filaments at their middles, in the centre of the H zone, and hold them in their hexagonal array.' },
    { id: 'micro-sm-titin', name: 'Titin', kind: 'elastic protein', cls: 'ligament', color: [0.3, 0.6, 0.7], geometry: fin(merge(titin)), label: at(V(-(TL / 2 + (half - TL / 2) * 0.5), out[0], out[1] + 4)),
      clue: 'A giant springy protein from the end plate of the unit to the thick filament. It keeps the thick filament centred and pulls a stretched muscle back.',
      description: 'The largest protein known: a spring from the Z disc to the thick filament and on to the M line. It keeps the thick filaments centred and gives resting muscle its elasticity.' },
    { id: 'micro-sm-aband', name: 'A band', kind: `${TL / 1000} µm`, cls: 'tendon', color: [0.75, 0.3, 0.3], geometry: fin(bracket(-TL / 2, TL / 2, top)), label: at(V(-TL * 0.2, top, 0)),
      clue: 'The stretch covered by the thick filaments, end to end. Its length does not change in contraction.',
      description: 'The length of the thick filaments: the dark band of the striation. It does not change in contraction.' },
    { id: 'micro-sm-hzone', name: 'H zone', kind: `${F.SL - 2 * NL} nm at this length`, cls: 'tendon', color: [0.4, 0.45, 0.8], geometry: fin(bracket(-(half - NL), half - NL, top + 50)), label: at(V(0, top + 50, 0)),
      clue: 'The middle stretch where there are thick filaments only, with no overlap. It narrows as the muscle contracts and can vanish.',
      description: 'The middle of the A band, where the thin filaments do not reach: thick filaments only. It narrows as the thin filaments are pulled in, and disappears in full contraction.' },
    { id: 'micro-sm-iband', name: 'I band (half)', kind: `${half - TL / 2} nm each side`, cls: 'tendon', color: [0.85, 0.7, 0.3], geometry: fin(merge([bracket(-half, -TL / 2, top + 100), bracket(TL / 2, half, top + 100)])), label: at(V(half - (half - TL / 2) / 2, top + 100, 0)),
      clue: 'The stretch at each end where there are thin filaments only. With the same stretch of the next unit it makes the pale band, which narrows in contraction.',
      description: 'The stretch from the end of the thick filaments to the Z disc: thin filaments only. With the matching stretch of the next sarcomere it makes the pale I band, with the Z disc in its middle. It shortens in contraction. (To remember which bands change: H and I shorten, A does not.)' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e9).toLocaleString()} times life size in every direction. The sarcomere is ${F.SL / 1000} µm long; the thick filaments are ${TL / 1000} µm and ${F.THICK[1]} nm thick, ${F.LATTICE} nm apart, each among six thin filaments.`,
    `Only a patch is drawn: ${thickAt.length} thick filaments and ${thinAt.length} thin, of the ${Math.round((Math.PI * 600 ** 2) / (0.866 * F.LATTICE ** 2) / 10) * 10} or so thick filaments across one myofibril 1.2 µm wide (textbooks give about 1,500 for a wider one).`,
    'Simplified: the filaments are plain rods (actin is a double helix of beads, the myosin shaft a bundle of tails); the heads are fixed in one pose, not at their different stages of the cycle; nebulin, myosin-binding protein C and the detail of the Z disc are left out.',
    'This scene is a drawing of the whole arrangement. The filaments themselves, from their real atomic structures, are in the scene Muscle filaments: actin, myosin, troponin.',
  ];
  return { parts, facts };
}

/**
 * The sliding of the filaments, as motion, in two parts. First a twitch in real time: the filaments keep their lengths
 * and slide, so the Z discs, the I bands and the H zone follow the sarcomere's length exactly (geometry); its time course
 * is a published curve for a twitch with the measured contraction time of a human calf muscle; how far it shortens is
 * drawn. Then the force-length relation of Gordon, Huxley and Julian (1966): the same sarcomere taken through a range of
 * lengths, each to be thought of as held while the fibre is tetanized, with the force each can make computed from the
 * overlap of this scene's own filaments.
 */
const S = {
  /** the time for a twitch to reach its peak, ms. measured: mean contraction time 100.0 +/- 10.8 ms in the human lateral gastrocnemius and 156.5 +/- 14.7 ms in the soleus, by stimulating the muscle belly (Vandervoort and McComas 1983, Eur J Appl Physiol 51:435; https://pubmed.ncbi.nlm.nih.gov/6685041/). Abstract read */
  TO_PEAK: 100,
  /** the shape of a twitch: f(t) = (t/T)·e^(1 - t/T), T the contraction time. measured: "the impulse response of a second-order critically damped system" (Fuglevand, Winter and Patla 1993, as restated in Nagamori, Laine, Loeb and Valero-Cuevas 2021, PLoS Comput Biol 17:e1008707, CC BY; https://doi.org/10.1371/journal.pcbi.1008707) */
  TWITCH: (t: number, T: number) => (t <= 0 ? 0 : (t / T) * Math.exp(1 - t / T)),
  /** how far one stroke of a myosin head moves a thin filament. measured: steps averaging 11 nm at low load, and 3-4 pN of force, for single molecules of rabbit skeletal muscle myosin in a laser trap (Finer, Simmons and Spudich 1994, Nature 368:113; https://pubmed.ncbi.nlm.nih.gov/8139653/). Abstract read */
  STROKE: 11,
  /** how far each half of the sarcomere shortens at the peak of the twitch, nm. Drawn: it brings the sarcomere from 2.40 to 2.20 µm, a shortening of 8%, onto the shallow ascending limb */
  SHORTEN_DRAWN: 100,
  /** the twitch part: its length in life, ms, and when the stimulus comes. Drawn: long enough for the twitch to be over */
  TWITCH_MS_DRAWN: 500, STIMULUS_DRAWN: 20,
  /** the force-length part: the longest and the shortest lengths it is taken to, nm. Chosen: just past where overlap ends, and just above the length of the thick filament (shorter, the drawing's filaments would pass through the Z discs) */
  LONGEST_DRAWN: 4300, SHORTEST_DRAWN: 1700,
  /** the ascending limb, which overlap alone does not explain (thin filaments overlap each other, then the thick filaments press on the Z discs): the force left where the thick filaments reach the Z discs, as a share of the maximum, and how much shorter the force reaches zero, nm. Drawn after the shape of Gordon, Huxley and Julian's frog curve (about 80% at 1.67 um, zero near 1.27 um), not computed */
  ASCENT_DRAWN: 0.8, STEEP_DRAWN: 400,
  /** the human thin filaments measured shortest and longest, nm (the range of F.THIN) */
  THIN_RANGE: [1190, 1370] as [number, number],
};
/** The force a sarcomere of length `sl` (nm) can make in a tetanus, as a share of the most, from the overlap of thin
 *  filaments of length `nl` with the part of the thick filament that carries heads (Gordon, Huxley and Julian 1966). */
export function forceAt(sl: number, nl = F.THIN[0]): number {
  const TL = F.THICK[0], tip = sl / 2 - nl, bare = F.BARE / 2, reach = TL / 2 - bare;
  if (tip >= TL / 2) return 0;                                         // the thin filaments have left the thick: no overlap
  if (tip >= bare) return (TL / 2 - tip) / reach;                      // descending limb: overlap with the heads, shrinking
  if (tip >= 0) return 1;                                              // plateau: every head is overlapped
  if (sl >= TL) return 1 - (1 - S.ASCENT_DRAWN) * ((2 * nl - sl) / (2 * nl - TL));   // ascending limb, shallow (drawn)
  return Math.max(0, S.ASCENT_DRAWN * (1 - (TL - sl) / S.STEEP_DRAWN));               // and steep (drawn)
}
function sliding(): Motion {
  const half = F.SL / 2, TL = F.THICK[0], NL = F.THIN[0], big = 500, hz = half - NL, band = half - TL / 2;
  const hot: Vec3 = [1, 0.95, 0.35], red: Vec3 = [1, 0.35, 0.2];
  /** the cycle: the twitch over the first half, the force-length sweep over the second */
  const SPLIT = 0.4, P1 = S.TWITCH_MS_DRAWN, twitchAt = (t: number) => S.TWITCH(Math.min(t, SPLIT) / SPLIT * P1 - S.STIMULUS_DRAWN, S.TO_PEAK);
  const end1 = F.SL - 2 * S.SHORTEN_DRAWN * twitchAt(SPLIT);
  const mid = F.THIN[0] * 2 + F.BARE / 2;                                       // the middle of the plateau
  const sweep = through([[0, end1], [0.22, S.LONGEST_DRAWN], [0.34, S.LONGEST_DRAWN], [0.52, mid], [0.62, mid], [0.8, S.SHORTEST_DRAWN], [0.86, S.SHORTEST_DRAWN], [1, F.SL]], 400);
  const u2 = (t: number) => (t - SPLIT) / (1 - SPLIT), t2 = (u: number) => SPLIT + u * (1 - SPLIT);
  /** the sarcomere's length (nm) over the cycle */
  const slAt = (t: number) => (t < SPLIT ? F.SL - 2 * S.SHORTEN_DRAWN * twitchAt(t) : at(sweep, u2(t)));
  const N = 160, ts = Array.from({ length: N + 1 }, (_, k) => k / N), ms1 = (v: number) => (v / P1) * SPLIT;
  /** keys that follow the length: each half moves in by d = (SL0 - SL)/2 */
  const follow = (f: (d: number) => Key): Key[] => ts.map((t) => ({ ...f((F.SL - slAt(t)) / 2), at: t, ease: 'linear' as const }));
  const tracks: Track[] = [];
  for (const sgn of [-1, 1]) {
    const box: [Vec3, Vec3] = [[sgn < 0 ? -half - 60 : 20, -big, -big], [sgn < 0 ? -20 : half + 60, big, big]];
    const move = follow((d) => ({ at: 0, pos: [-sgn * d, 0, 0] }));
    const squeeze = follow((d) => ({ at: 0, scale: [Math.max(0.02, (band - d) / band), 1, 1] }));
    tracks.push({ kind: 'keys', part: 'Thin filament (actin)', within: box, keys: move }, { kind: 'keys', part: 'Z disc', within: box, keys: move });
    // troponin rides the thin filament, and is lit while calcium is on it: through the twitch, and through every tetanus of the second part
    const lit = (t: number) => (t < SPLIT ? Math.min(1, Math.max(0, twitchAt(t) * 1.6 - 0.05)) * 0.8 : 0.8 * Math.min(1, u2(t) / 0.04, (1 - u2(t)) / 0.04));
    tracks.push({ kind: 'keys', part: 'Troponin and tropomyosin', within: box, glow: 0.7, keys: follow((d) => ({ at: 0, pos: [-sgn * d, 0, 0] })).map((k) => ({ ...k, color: hot, tint: lit(k.at) })) });
    // titin and the bracket of the I band are squeezed toward (or stretched away from) the end of the thick filament
    tracks.push({ kind: 'keys', part: 'Titin', within: box, pivot: [sgn * TL / 2, 0, 0], keys: squeeze }, { kind: 'keys', part: 'I band (half)', within: box, pivot: [sgn * TL / 2, 0, 0], keys: squeeze });
  }
  tracks.push({ kind: 'keys', part: 'H zone', pivot: [0, 0, 0], keys: follow((d) => ({ at: 0, scale: [Math.max(0.02, (hz - d) / hz), 1, 1] })) });
  // the heads are lit while they cycle: with the twitch, and through the second part where they overlap at all
  tracks.push({ kind: 'keys', part: 'Myosin heads (cross-bridges)', glow: 0.5, keys: ts.map((t) => ({ at: t, color: red, tint: t < SPLIT ? Math.min(0.7, twitchAt(t) * 1.2) : 0.7 * forceAt(slAt(t)) * Math.min(1, u2(t) / 0.04, (1 - u2(t)) / 0.04), ease: 'linear' as const })) });
  // the force-length relation, traced by the sarcomere itself: its length and the force it could make there
  const SLs = sample((t) => slAt(t) / 1000, 400), Fs = sample((t) => forceAt(slAt(t)) * 100, 400);
  const p0 = 2 * NL, p1 = 2 * NL + F.BARE, zero = TL + 2 * NL;
  tracks.push({ kind: 'trace', title: 'Force-length relation (computed from filament overlap)', x: { label: 'Sarcomere length', unit: 'µm', min: 1.4, max: 4.8 }, y: { label: 'tetanic force', unit: '% of maximum', min: 0, max: 110 },
    series: [{ name: 'This sarcomere', color: '#e0a458', values: Fs, xs: SLs }],
    times: [{ x: +(TL / 1000).toFixed(2), label: (TL / 1000).toFixed(2) }, { x: +(p0 / 1000).toFixed(2), label: 'plateau' }, { x: +(p1 / 1000).toFixed(2), label: '' + (p1 / 1000).toFixed(2) }, { x: +(zero / 1000).toFixed(2), label: 'no overlap' }] });
  tracks.push({ kind: 'readout', items: [
    { label: 'Sarcomere', unit: 'µm', values: SLs, digits: 2 }, { label: 'A band', unit: 'µm', text: (TL / 1000).toFixed(2) },
    { label: 'I band', unit: 'µm', values: sample((t) => Math.max(0, slAt(t) - TL) / 1000, 400), digits: 2 }, { label: 'H zone', unit: 'µm', values: sample((t) => Math.max(0, slAt(t) - 2 * NL) / 1000, 400), digits: 2 },
    { label: 'Force it could make', unit: '%', values: Fs, digits: 0 }],
    note: 'The lengths follow from the filaments, which keep their lengths; the force is computed from how much the thin filaments overlap the heads of the thick, as a share of the most.' });
  const whole: [Vec3, Vec3] = [[-half - 40, -130, -120], [half + 40, 270, 120]], wide: [Vec3, Vec3] = [[-S.LONGEST_DRAWN / 2 - 60, -130, -120], [S.LONGEST_DRAWN / 2 + 60, 270, 120]];
  /** one half, from the M line to the Z disc, seen from the side: the sliding is small beside the whole sarcomere */
  const side: [Vec3, Vec3] = [[-120, -130, -120], [half + 60, 270, 120]], flat: Vec3 = [0.1, 0.22, 1];
  const um = (v: number) => (v / 1000).toFixed(2), pct = (v: number) => Math.round(v * 100);
  const peak = F.SL - 2 * S.SHORTEN_DRAWN, slow = [S.THIN_RANGE[0], S.THIN_RANGE[1]].map((n) => `${um(2 * n)}–${um(2 * n + F.BARE)}`);
  return {
    kind: 'computed', seconds: (P1 / 1000) * 2, shown: 30, loop: true, span: 'A twitch, then the force-length relation', uneven: true,
    units: { per: F.U, origin: [0, 1.2, 0] },
    note: `Computed from this scene's filaments, which keep their lengths (thick ${um(TL)} µm with a bare zone of ${F.BARE} nm, thin ${um(NL)} µm, the shortest of the means measured in human muscle): as they slide, the Z discs, the I bands and the H zone follow by geometry, and the force the sarcomere could make at each length is the overlap of thin filaments with myosin heads (Gordon, Huxley and Julian 1966). Its plateau comes out at ${um(p0)}–${um(p1)} µm and overlap ends at ${um(zero)} µm; the ascending limb below ${um(p0)} µm is drawn after their curve, not computed. The twitch follows a published curve with the measured contraction time; how far it shortens (to ${um(peak)} µm) is drawn. The heads are lit while they cycle.`,
    scale: `First half: one twitch in real time, ${P1} ms in life (its peak ${S.TO_PEAK} ms after the stimulus, as in the human lateral gastrocnemius). Second half: not a time course but a series of lengths, as in the experiment: each would be held while the fibre is tetanized and its force measured; it is shown in about the same time. One stroke of one head moves a thin filament about ${S.STROKE} nm, so the ${S.SHORTEN_DRAWN} nm of each half's shortening takes many strokes of every head.`,
    phases: [
      { at: 0, name: 'At rest', frame: whole,
        text: `No calcium in the cytoplasm: tropomyosin lies over the myosin-binding sites of actin, and the heads cannot attach. At rest the sarcomere is ${um(F.SL)} µm, on the plateau of its force-length curve: the thin filaments reach almost to the middle, leaving only a narrow H zone with thick filaments alone.` },
      { at: ms1(S.STIMULUS_DRAWN), name: 'Calcium binds troponin', frame: whole,
        text: 'An action potential runs down the T tubules and the sarcoplasmic reticulum releases Ca²⁺. Calcium binds troponin C; troponin shifts tropomyosin off the binding sites along the thin filament.' },
      { at: ms1(S.STIMULUS_DRAWN + 15), name: 'Cross-bridges pull the thin filaments inward', frame: side, from: flat,
        text: 'Myosin heads bind actin, swing, let go and bind again further along, each stroke spending one ATP. The heads on the two halves of a thick filament point opposite ways, so both sets of thin filaments are pulled toward the M line, and the Z discs with them.' },
      { at: ms1(S.STIMULUS_DRAWN + 55), name: 'The bands: I and H narrow, A stays', frame: side, from: flat,
        text: `No filament changes length. The sarcomere shortens because the overlap grows: the I band (thin filaments alone) and the H zone (thick filaments alone) both narrow, while the A band, the length of the thick filaments, stays ${um(TL)} µm. At the peak of the twitch, ${S.TO_PEAK} ms after the stimulus, the sarcomere is ${um(peak)} µm: the H zone has gone and the thin filaments from the two ends have begun to overlap each other, just onto the ascending limb of the curve.` },
      { at: ms1(S.STIMULUS_DRAWN + S.TO_PEAK + 30), name: 'Relaxation', frame: whole,
        text: 'The calcium pump of the sarcoplasmic reticulum (SERCA) takes the Ca²⁺ back, using ATP. Troponin lets tropomyosin cover the binding sites again, the heads let go, and the sarcomere is drawn back out by the load, by the opposing muscle and by the recoil of titin. Muscles only pull; they never push. Without ATP the heads could not let go: rigor mortis.' },
      { at: t2(0.02), name: 'Force-length: the descending limb', frame: wide,
        text: `Now the same sarcomere at other lengths, each held while the fibre is tetanized (the experiment of Gordon, Huxley and Julian). Stretched beyond ${um(p1)} µm, the thin filaments are pulled out and overlap fewer heads, so the force falls in a straight line with the overlap.` },
      { at: t2(0.2), name: 'No overlap, no force', frame: wide,
        text: `At ${um(zero)} µm (the thick filament plus two thin filaments) the thin filaments no longer reach the heads at all: no cross-bridges, no active force. Titin, stretched, holds the thick filament in the middle and resists the stretch (passive tension).` },
      { at: t2(0.5), name: 'The plateau: the optimal length', frame: whole,
        text: `Between ${um(p0)} and ${um(p1)} µm the thin filaments overlap every head of the thick and their tips lie in the bare zone in the middle, which has no heads: the force is the greatest it can be. These lengths follow from the human filaments; with the shortest and the longest thin filaments measured in human muscle the plateau would lie at ${slow[0]} or ${slow[1]} µm.` },
      { at: t2(0.68), name: 'The ascending limb', frame: whole,
        text: `Shorter than ${um(p0)} µm the thin filaments from the two ends meet and overlap each other, and below ${um(TL)} µm the thick filaments press on the Z discs: force falls, slowly and then steeply. This part of the curve is drawn after the measured one; overlap alone does not explain it.` },
      { at: t2(0.88), name: 'Back to the resting length', frame: whole,
        text: `Back to ${um(F.SL)} µm. Muscles work over a short stretch of this curve, near the plateau: so a muscle that is overstretched, or shortened far past it, is weak.` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'sarcomere', title: 'Sarcomere', view: [0.5, 0.35, 1], study: ['muscular'], build: sarcomere, motion: sliding(),
  names: ["Thick filament (myosin)", "Myosin heads (cross-bridges)", "Thin filament (actin)", "Troponin and tropomyosin", "Z disc", "M line", "Titin", "A band", "H zone", "I band (half)"],
  of: () => false,
  blurb: 'One sarcomere, down to its filaments: thick filaments with their heads, thin filaments with the calcium switch, between two Z discs.',
};
