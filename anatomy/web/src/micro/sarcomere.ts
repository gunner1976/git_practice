import * as THREE from 'three';
import { rod, blob, merge, V, stick, type MicroPart, type MicroScene } from './kit.ts';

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

export const scene: MicroScene = {
  key: 'sarcomere', title: 'Sarcomere', view: [0.5, 0.35, 1], study: ['muscular'], build: sarcomere,
  names: ["Thick filament (myosin)", "Myosin heads (cross-bridges)", "Thin filament (actin)", "Troponin and tropomyosin", "Z disc", "M line", "Titin", "A band", "H zone", "I band (half)"],
  of: () => false,
  blurb: 'One sarcomere, down to its filaments: thick filaments with their heads, thin filaments with the calcium switch, between two Z discs.',
};
