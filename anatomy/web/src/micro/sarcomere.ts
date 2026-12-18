import * as THREE from 'three';
import { rod, blob, merge, V, stick, through, type MicroPart, type MicroScene, type Motion, type Vec3, type Key, type Track } from './kit.ts';

/**
 * One sarcomere: the filaments. In nanometres, then enlarged by one factor. "measured": checked against the source
 * named; "reference": the usual value of texts.
 */
const F = {
  /** metres of the scene per nanometre: 200,000 times life size */
  U: 2e-4,
  /** sarcomere at rest. measured: each sarcomere approximately 2 um; human vastus lateralis in vivo 2.84 +/- 0.16 um at rest (knee 50 deg); human optimal length about 2.64 um (OpenStax Anatomy and Physiology 2e, 10.2 Skeletal Muscle; Chen et al. 2016 J Biomech (snippet); https://openstax.org/books/anatomy-and-physiology-2e/pages/10-2-skeletal-muscle). 2400 nm lies between the textbook 2 um (20% lower, page read) and direct in-vivo human measurements of 2.6-2.85 um (snippets) */
  SL: 2400,
  /** thick filament: length, diameter. measured: 1.65 um long, the same in every vertebrate muscle (PMC5034364); reference: 15 nm thick */
  THICK: [1650, 15] as [number, number],
  /** thin filament: length, diameter. measured: variable, about 1.0-1.3 um in human muscle (same review); reference: 7-8 nm thick */
  THIN: [1100, 8] as [number, number],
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
    `Only a patch is drawn: ${thickAt.length} thick filaments and ${thinAt.length} thin, of the fifteen hundred or so thick filaments across one myofibril.`,
    'Simplified: the filaments are plain rods (actin is a double helix of beads, the myosin shaft a bundle of tails); the heads are fixed in one pose, not at their different stages of the cycle; nebulin, myosin-binding protein C and the detail of the Z disc are left out.',
    'This scene is a drawing of the whole arrangement. The filaments themselves, from their real atomic structures, are in the scene Muscle filaments: actin, myosin, troponin.',
  ];
  return { parts, facts };
}

/**
 * The sliding of the filaments, as motion: a diagram. The lengths of the filaments are this scene's own and do not
 * change; how far the sarcomere shortens here is a choice, and so is the shape of the curve.
 */
const S = {
  /** the time for a twitch to reach its peak, seconds. measured: mean contraction time 100.0 +/- 10.8 ms in the human lateral gastrocnemius and 156.5 +/- 14.7 ms in the soleus, by stimulating the muscle belly (Vandervoort and McComas 1983, Eur J Appl Physiol 51:435; https://pubmed.ncbi.nlm.nih.gov/6685041/). Abstract read */
  TO_PEAK_S: 0.1,
  /** how far one stroke of a myosin head moves a thin filament. measured: steps averaging 11 nm at low load, and 3-4 pN of force, for single molecules of rabbit skeletal muscle myosin in a laser trap (Finer, Simmons and Spudich 1994, Nature 368:113; https://pubmed.ncbi.nlm.nih.gov/8139653/). Abstract read */
  STROKE: 11,
  /** how far each half of the sarcomere is drawn to shorten, nm: a choice (the thin filaments of this scene would meet in the middle at 100) */
  SHORTEN_DRAWN: 90,
};
function sliding(): Motion {
  const half = F.SL / 2, TL = F.THICK[0], NL = F.THIN[0], D = S.SHORTEN_DRAWN, big = 500, hz = half - NL, band = half - TL / 2;
  const sl = (d: number) => (F.SL - 2 * d) / 1000, um = (v: number) => v.toFixed(2);
  const hot: Vec3 = [1, 0.95, 0.35], red: Vec3 = [1, 0.35, 0.2];
  /** when the filaments slide: in from 0.27 to 0.62, held, out again from 0.76 */
  const T0 = 0.27, T1 = 0.62, T2 = 0.76;
  const course = through([[0, 0], [T0, 0], [T1, 1], [T2, 1], [1, 0]]);
  const tracks: Track[] = [];
  for (const sgn of [-1, 1]) {
    const box: [Vec3, Vec3] = [[sgn < 0 ? -half - 60 : 20, -big, -big], [sgn < 0 ? -20 : half + 60, big, big]];
    const move: Key[] = [{ at: T0, pos: [0, 0, 0] }, { at: T1, pos: [-sgn * D, 0, 0] }, { at: T2, pos: [-sgn * D, 0, 0] }, { at: 1, pos: [0, 0, 0] }];
    const squeeze: Key[] = [{ at: T0, scale: [1, 1, 1] }, { at: T1, scale: [(band - D) / band, 1, 1] }, { at: T2, scale: [(band - D) / band, 1, 1] }, { at: 1, scale: [1, 1, 1] }];
    tracks.push({ kind: 'keys', part: 'Thin filament (actin)', within: box, keys: move }, { kind: 'keys', part: 'Z disc', within: box, keys: move });
    // troponin rides the thin filament, and is lit while calcium is on it
    tracks.push({ kind: 'keys', part: 'Troponin and tropomyosin', within: box, glow: 0.7, keys: [{ at: 0.1, color: hot, tint: 0 }, { at: 0.17, color: hot, tint: 0.8 }, { at: T0, pos: [0, 0, 0] }, { at: T1, pos: [-sgn * D, 0, 0] }, { at: 0.74, color: hot, tint: 0.8 }, { at: T2, pos: [-sgn * D, 0, 0] }, { at: 0.84, color: hot, tint: 0 }, { at: 1, pos: [0, 0, 0] }] });
    // titin and the bracket of the I band are squeezed toward the end of the thick filament
    tracks.push({ kind: 'keys', part: 'Titin', within: box, pivot: [sgn * TL / 2, 0, 0], keys: squeeze }, { kind: 'keys', part: 'I band (half)', within: box, pivot: [sgn * TL / 2, 0, 0], keys: squeeze });
  }
  tracks.push({ kind: 'keys', part: 'H zone', pivot: [0, 0, 0], keys: [{ at: T0, scale: [1, 1, 1] }, { at: T1, scale: [(hz - D) / hz, 1, 1] }, { at: T2, scale: [(hz - D) / hz, 1, 1] }, { at: 1, scale: [1, 1, 1] }] });
  tracks.push({ kind: 'keys', part: 'Myosin heads (cross-bridges)', glow: 0.5, keys: [{ at: 0.22, color: red, tint: 0 }, { at: 0.3, color: red, tint: 0.7 }, { at: 0.74, color: red, tint: 0.7 }, { at: 0.84, color: red, tint: 0 }] });
  tracks.push({ kind: 'trace', title: 'Lengths in the sarcomere', x: { label: 'Time (not to scale)', unit: '', min: 0, max: 1 }, y: { label: 'length', unit: 'µm', min: 0, max: 2.6 }, drawn: true,
    series: [{ name: 'Sarcomere', color: '#e0a458', values: course.map((c) => sl(D * c)) }, { name: 'A band', color: '#e06a5a', values: course.map(() => TL / 1000) },
      { name: 'I band (both halves)', color: '#e8cf6a', values: course.map((c) => sl(D * c) - TL / 1000) }, { name: 'H zone', color: '#7f8fe8', values: course.map((c) => sl(D * c) - (2 * NL) / 1000) }] });
  const whole: [Vec3, Vec3] = [[-half - 40, -130, -120], [half + 40, 270, 120]];
  /** one half, from the M line to the Z disc, seen from the side: the sliding is small beside the whole sarcomere */
  const side: [Vec3, Vec3] = [[-120, -130, -120], [half + 60, 270, 120]], flat: Vec3 = [0.1, 0.22, 1];
  return {
    kind: 'schematic', seconds: S.TO_PEAK_S, shown: 20, loop: true, span: 'The rise of one twitch', uneven: true,
    units: { per: F.U, origin: [0, 1.2, 0] },
    note: `A diagram of the sliding filament model on this scene's drawn sarcomere. The filaments keep their lengths (thick ${TL / 1000} µm, thin ${NL / 1000} µm) and only overlap more: that is the model, and it is what is known. How far the sarcomere shortens here (from ${um(sl(0))} to ${um(sl(D))} µm), the shape of the curve and the timing are drawn, not measured. The heads are lit while they are cycling; single strokes are far too small and too many to show here (they are in the scene Muscle filaments).`,
    scale: `A twitch of a human calf muscle reaches its peak in about ${Math.round(S.TO_PEAK_S * 1000)} ms (lateral gastrocnemius; about 157 ms in the slower soleus), and then relaxes. The steps before and after the shortening are stretched out here so that they can be read. One stroke of one head moves a thin filament about ${S.STROKE} nm, so the ${D} nm drawn for each half takes several strokes of every head.`,
    phases: [
      { at: 0, name: 'At rest', frame: whole,
        text: 'No calcium in the cytoplasm: tropomyosin lies over the myosin-binding sites of actin, and the heads cannot attach. The thin filaments reach in from the Z discs and overlap the thick filaments only partly, leaving the H zone in the middle with thick filaments alone.' },
      { at: 0.1, name: 'Calcium binds troponin', frame: whole,
        text: 'An action potential runs down the T tubules and the sarcoplasmic reticulum releases Ca²⁺. Calcium binds troponin C; troponin shifts tropomyosin off the binding sites along the thin filament.' },
      { at: 0.22, name: 'Cross-bridges pull the thin filaments inward', frame: side, from: flat,
        text: 'Myosin heads bind actin, swing, let go and bind again further along, each stroke spending one ATP. The heads on the two halves of a thick filament point opposite ways, so both sets of thin filaments are pulled toward the M line, and the Z discs with them.' },
      { at: 0.42, name: 'The bands: I and H narrow, A stays', frame: side, from: flat,
        text: 'No filament changes length. The sarcomere shortens because the overlap grows: the I band (thin filaments alone) and the H zone (thick filaments alone) both narrow, while the A band, the length of the thick filaments, stays the same. Titin, the spring from the Z disc to the thick filament, is squeezed.' },
      { at: 0.62, name: 'Shortened', frame: side, from: flat,
        text: 'The cross-bridges keep cycling for as long as calcium and ATP are present, holding the tension. Without ATP the heads cannot let go of actin: that is rigor mortis.' },
      { at: 0.76, name: 'Relaxation', frame: side, from: flat,
        text: 'The calcium pump of the sarcoplasmic reticulum (SERCA) takes the Ca²⁺ back, using ATP. Troponin lets tropomyosin cover the binding sites again, the heads stay off, and the sarcomere is drawn back out by the load, by the opposing muscle and by the recoil of titin. Muscles only pull; they never push.' },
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
