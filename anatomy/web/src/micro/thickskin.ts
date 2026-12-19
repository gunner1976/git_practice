import * as THREE from 'three';
import { blob, merge, V, tube, stick, plate, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Thick skin (palm, sole) beside thin skin, at one scale. In micrometres, then enlarged by one factor. The layers are drawn
 * in the back half of each block (their cut face shows them as a section does); what lies in them stands in the front
 * half. "measured": checked against the source named; a constant with neither word is a choice made for the drawing.
 */
const K = {
  /** metres of the scene per micrometre: 300 times life size */
  U: 3e-4,
  /** thick skin of the hand: stratum corneum, and the living (viable) epidermis under it. measured: by optical coherence tomography in 27 people, the stratum corneum of the hand averaged 210 um at every site tested (thicker on the heel and sole); the viable epidermis was about 107 um at every site of hand and foot (Hall, Gonzalez Salas Duhne, Wallis, Howarth and Saal 2026, J Neurophysiol 136:1640, CC BY 4.0, read in the deposited PDF; https://eprints.whiterose.ac.uk/id/eprint/245953/) */
  CORNEUM: 210, VIABLE: 107,
  /** the width of a friction ridge (a fingerprint ridge), from one furrow to the next. measured: 411 um on the fingertip, rising to 560 um on the thumb pad (same study) */
  RIDGE: 411,
  /** thin skin, as in the Skin scene: corneum, granulosum, spinosum, basale. measured: stratum corneum 11-18 um, cellular epidermis 57-82 um, basal layer 15 um (forearm, shoulder, buttock; Sandby-Moller et al. 2003; Burgher et al. 2011, as in skin.ts) */
  THIN: [20, 10, 55, 15] as [number, number, number, number],
  /** Meissner corpuscle, length and width. measured: 80-150 by 20-40 um; finger corpuscles 108 +/- 24 by 64 +/- 9 um (as in the Skin scene, skin.ts, which gives the sources and their weakness) */
  MEISSNER: [100, 50] as [number, number],
  /** the sweat duct, across. measured: 50-80 um outside (Sonner et al. 2015, as in skin.ts) */
  DUCT: 50,
  /** capillary. measured: capillary lumen 5-10 um (OpenStax Anatomy and Physiology 2e, 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
  /** the stratum lucidum, the granular and basal layers of thick skin as drawn. No thickness of the lucidum was found in the sources opened; the granular layer is drawn a little thicker than in thin skin, and the basal layer is one cell, as in thin skin */
  LUCIDUM_DRAWN: 14, GRANULOSUM_DRAWN: 15, BASALE_DRAWN: 15,
  /** how high the surface ridges stand, and how deep the epidermal (rete) ridge under each runs. Drawn */
  RELIEF_DRAWN: 30, RETE_DRAWN: 45,
  /** a Merkel cell as drawn; the depth of dermis drawn; the hair follicle of thin skin as drawn. Drawn */
  MERKEL_DRAWN: 10, DERMIS_DRAWN: 520, FOLLICLE_DRAWN: 120,
};

function thickskin() {
  const { U } = K, P = K.RIDGE, n = 3, W = n * P, D = 260, x0 = -W / 2, k = (2 * Math.PI) / P;
  // the profiles, from left to right: the surface ridges, and each boundary below them
  const S = (x: number) => K.RELIEF_DRAWN * 0.5 * Math.cos(k * (x - x0 - P / 2));
  const C = (x: number) => S(x) - K.CORNEUM, Lu = (x: number) => C(x) - K.LUCIDUM_DRAWN, Gr = (x: number) => Lu(x) - K.GRANULOSUM_DRAWN;
  const peg = (x: number) => (0.5 + 0.5 * Math.cos(k * (x - x0 - P / 2))) ** 4;
  const J = (x: number) => Lu(x) - K.VIABLE - K.RETE_DRAWN * peg(x), Ba = (x: number) => J(x) + K.BASALE_DRAWN;
  const base = -K.CORNEUM - K.LUCIDUM_DRAWN - K.VIABLE - K.RETE_DRAWN - K.DERMIS_DRAWN;
  const N = 120, xs = Array.from({ length: N + 1 }, (_, i) => x0 + (W * i) / N);
  const slab = (top: (x: number) => number, bot: (x: number) => number) => plate([...xs.map((x) => new THREE.Vector2(x, top(x))), ...xs.slice().reverse().map((x) => new THREE.Vector2(x, bot(x)))], -D, 0);
  const corneum = slab(S, C), lucidum = slab(C, Lu), gran = slab(Lu, Gr), spin = slab(Gr, Ba), basale = slab(Ba, J), dermis = slab(J, () => base);
  // in the front half: a sweat duct up through the epidermal ridge under each friction ridge to a pore on its crest, corkscrewing through the dead layers
  const ducts: THREE.BufferGeometry[] = [], meiss: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [], merkel: THREE.BufferGeometry[] = [];
  const crest = (i: number) => x0 + P / 2 + i * P, zf = D * 0.35;
  for (let i = 0; i < n; i++) {
    const cx = crest(i), pts: THREE.Vector3[] = [];
    for (let t = 0; t <= 1.0001; t += 0.025) { const y = base + 60 + t * (S(cx) - base - 60), inSC = y > C(cx) - 10, r = inSC ? 22 : 2; pts.push(V(cx + Math.cos(t * 40) * r, y, zf + Math.sin(t * 40) * r)); }
    ducts.push(tube(pts, K.DUCT / 2 - 6, 7, 2));
    // a Meissner corpuscle in each dermal papilla, between the ridges, close under the epidermis; a capillary loop beside it
    const px = cx + P / 2; if (px < x0 + W - 20) {
      const top = J(px) - 6, c = V(px, top - K.MEISSNER[0] / 2, zf - 30);
      meiss.push(blob(K.MEISSNER[1] / 2, K.MEISSNER[0] / 2, K.MEISSNER[1] / 2, c.x, c.y, c.z, 12), stick(V(px - 60, base + 40, zf - 60), c.clone().add(V(0, -K.MEISSNER[0] / 2, 0)), 4, 5));
      caps.push(tube([V(px - 40, top - 160, zf + 40), V(px - 30, top - 30, zf + 40), V(px - 10, top - 8, zf + 40), V(px + 10, top - 30, zf + 40), V(px + 20, top - 160, zf + 40)], K.CAP / 2, 6, 5));
    }
    // Merkel cells: on the basal layer at the bottom of the epidermal ridge, seen on the cut face
    for (const dx of [-24, -8, 8, 24]) merkel.push(blob(K.MERKEL_DRAWN / 2, K.MERKEL_DRAWN / 2.6, K.MERKEL_DRAWN / 3, cx + dx, J(cx + dx) + K.BASALE_DRAWN * 0.5, 1.2, 8));
  }
  // the superficial plexus the loops rise from
  { // it ends inside the block: the open front half stands proud of the slabs, so a vessel run edge to edge was seen to poke out of both sides (the left end is drawn further in: the view is from the right, so what stands in front shifts left)
    const yP = J(crest(0) + P / 2) - 165, e = 0.22 * P; caps.push(tube([V(x0 + 2 * e, yP - 5, zf + 40), V(x0 + W * 0.35, yP, zf + 40), V(x0 + W * 0.7, yP + 4, zf + 40), V(x0 + W - e, yP - 8, zf + 40)], K.CAP / 2 + 2, 6, 6)); }
  // thin skin beside it, to the right, at the same scale: flat layers, and a hair follicle
  const tx0 = x0 + W + 160, tw = 520, [t1, t2, t3, t4] = K.THIN, flat = (top: number, bot: number) => plate([new THREE.Vector2(tx0, top), new THREE.Vector2(tx0 + tw, top), new THREE.Vector2(tx0 + tw, bot), new THREE.Vector2(tx0, bot)], -D, 0);
  const thinC = flat(0, -t1), thinLive = flat(-t1, -t1 - t2 - t3 - t4), thinDerm = flat(-t1 - t2 - t3 - t4, base);
  const fx = tx0 + tw * 0.55, follicle = merge([stick(V(fx - 120, base + 120, zf - 40), V(fx, 0, zf - 40), K.FOLLICLE_DRAWN / 2 * 0.6, 12), stick(V(fx - 100, base + 150, zf - 40), V(fx + 60, 260, zf - 40), 35, 8, true)]);

  const lift = 1.3, mid = base / 2, cx0 = (x0 + tx0 + tw) / 2, fin = (g: THREE.BufferGeometry) => g.translate(-cx0, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3((v.x - cx0) * U, (v.y - mid) * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, edge = x0 + 40, mx = (f: (x: number) => number, g: (x: number) => number, x = edge) => (f(x) + g(x)) / 2;
  const parts: MicroPart[] = [
    { id: 'micro-ts-corneum', name: 'Stratum corneum (thick skin)', kind: `${um(K.CORNEUM)} on the hand`, cls: 'skin', color: [0.72, 0.56, 0.42], geometry: fin(corneum), label: at(V(edge, mx(S, C), 0.5)),
      clue: 'The dead, keratin-filled surface layer of the palm and sole, ten times thicker than on most of the body and raised into the ridges that make fingerprints.',
      description: 'The surface layer of thick skin: many more layers of dead, flattened, keratin-filled cells than in thin skin (about 210 µm on the hand against about 20 µm on the forearm), so the epidermis as a whole is several times thicker. It is raised into friction ridges (fingerprints), set by the pattern of the dermis beneath, which improve grip; sweat pores open along their crests. Under constant friction it thickens further into a callus.' },
    { id: 'micro-ts-lucidum', name: 'Stratum lucidum', kind: 'thick skin only · thickness drawn', cls: 'skin', color: [0.96, 0.96, 0.98], geometry: fin(lucidum), label: at(V(edge + 60, mx(C, Lu, edge + 60), 0.5)),
      clue: 'A thin, clear band just under the dead surface layer, found only in the skin of palms, soles and fingers. Its flattened dead cells are packed with a clear protein.',
      description: 'A thin, glassy layer found only in thick skin (palms, soles, digits), between the granular layer and the stratum corneum. Its keratinocytes are dead and flattened and packed with eleidin, a clear protein derived from keratohyalin, which gives the layer its clear look and adds a barrier to water. Thin skin has four layers; thick skin has this fifth.' },
    { id: 'micro-ts-granulosum', name: 'Stratum granulosum (thick skin)', kind: 'drawn 15 µm', cls: 'skin', color: [0.42, 0.24, 0.4], geometry: fin(gran), label: at(V(edge + 120, mx(Lu, Gr, edge + 120), 0.5)),
      clue: 'A few rows of cells dying as they fill with granules that bundle keratin and release the lipid that waterproofs the skin.',
      description: 'A few layers of flattening keratinocytes filled with keratohyalin granules (which bundle keratin) and lamellar bodies (whose lipids are released between the cells to waterproof the skin). The cells die as they pass up out of it.' },
    { id: 'micro-ts-spinosum', name: 'Stratum spinosum (thick skin)', kind: `living epidermis, ${um(K.VIABLE)} in all`, cls: 'skin', color: [0.66, 0.38, 0.4], geometry: fin(spin), label: at(V(crest(0) + 120, mx(Gr, Ba, crest(0) + 120), 0.5)),
      clue: 'The thick living layer of cells riveted together by desmosomes, deepest where it dips down as a ridge under each fingerprint ridge.',
      description: 'Living keratinocytes joined by many desmosomes, with Langerhans cells among them. Measured with the granular and basal layers, the living epidermis is about 107 µm thick on hand and foot alike: the extra thickness of the palm and sole is mostly in the dead stratum corneum (the living layers are only somewhat thicker than the 57 to 82 µm of thin skin). Under each friction ridge it dips into the dermis as an epidermal (rete) ridge.' },
    { id: 'micro-ts-basale', name: 'Stratum basale (thick skin)', kind: 'one layer of dividing cells', cls: 'skin', color: [0.5, 0.3, 0.26], geometry: fin(basale), label: at(V(crest(1) + P / 2, mx(Ba, J, crest(1) + P / 2), 0.5)),
      clue: 'The single row of stem cells on the wavy boundary with the dermis; every cell above came from here.',
      description: 'A single layer of dividing stem cells on the basement membrane, following the waves of the dermal papillae. Melanocytes and Merkel cells lie among them.' },
    { id: 'micro-ts-dermis', name: 'Dermis and its papillae', kind: 'papillary and reticular layers', cls: 'fascia', color: [0.88, 0.66, 0.62], geometry: fin(dermis), label: at(V(x0 + 80, base + 150, 0.5)),
      clue: 'The connective tissue under the surface layers, pushed up into finger-like projections that lock the two together and set the pattern of the fingerprints.',
      description: 'The dermis rises into dermal papillae between the epidermal ridges: they increase the area of contact and so the strength of the junction, carry capillary loops and touch receptors close to the surface, and their pattern, fixed before birth, makes the friction ridges and fingerprints. Below is the dense reticular dermis. Thick skin has eccrine sweat glands in great numbers but no hair follicles, no sebaceous glands and no arrector pili.' },
    { id: 'micro-ts-duct', name: 'Sweat ducts and pores', kind: `${um(K.DUCT)} across · one pore on each ridge crest`, cls: 'gland', color: [0.4, 0.6, 0.78], geometry: fin(merge(ducts)), label: at(V(crest(1) + 22, C(crest(1)) + 100, zf)),
      clue: 'Tubes that climb straight up through the epidermal ridge and corkscrew through the dead surface to open in a row along the crests of the ridges, carrying a watery, salty secretion.',
      description: 'The ducts of eccrine sweat glands rise through the epidermal ridges and spiral through the stratum corneum to open as pores in a row along each friction ridge. Palm and sole sweat responds mainly to emotion, and little to heat (sympathetic nerves, using acetylcholine): the basis of the skin conductance test. A little moisture also improves grip.' },
    { id: 'micro-ts-meissner', name: 'Meissner corpuscles', kind: `${K.MEISSNER[0]} by ${um(K.MEISSNER[1])} · in the papillae`, cls: 'nerve', color: [0.85, 0.55, 0.2], geometry: fin(merge(meiss)), label: at(V(crest(0) + P / 2, J(crest(0) + P / 2) - K.MEISSNER[0] / 2 - 6, zf - 30 + K.MEISSNER[1] / 2)),
      clue: 'Small capsules in the projections of the dermis, densest in fingertips and lips, for light touch and slow vibration; they adapt fast.',
      description: 'Encapsulated touch receptors in the dermal papillae of hairless skin, most dense in the fingertips: fast-adapting receptors for light touch, slip and low-frequency vibration (flutter). Fine spatial detail, as in reading Braille, is carried mainly by the slowly adapting Merkel endings, with the Meissner corpuscles signalling the movement of the dots across the skin.' },
    { id: 'micro-ts-merkel', name: 'Merkel cells', kind: `drawn ${um(K.MERKEL_DRAWN)}`, cls: 'nerve', color: [0.95, 0.85, 0.3], geometry: fin(merge(merkel)), label: at(V(crest(2) + 24, J(crest(2) + 24) + 8, 2)),
      clue: 'Receptor cells in the deepest row of the surface layer, at the bottom of the ridges, each touched by a nerve ending: slow-adapting, for steady pressure, edges and shape.',
      description: 'Merkel cells lie in the stratum basale, clustered at the bottom of the epidermal ridges and especially abundant on the hands and feet. Each is contacted by a sensory nerve ending (a Merkel disc): a slowly adapting receptor for sustained pressure, edges and texture.' },
    { id: 'micro-ts-caps', name: 'Capillary loops', kind: `${um(K.CAP)} across`, cls: 'artery', color: [0.75, 0.12, 0.1], geometry: fin(merge(caps)), label: at(V(crest(1) + P / 2 - 10, J(crest(1) + P / 2) - 8, zf + 44)),
      clue: 'Hairpin vessels rising into each projection of the dermis, the nearest blood to the surface. The epidermis above them has none.',
      description: 'A capillary loop rises into each dermal papilla from the superficial plexus. The epidermis has no vessels and is fed by diffusion from these, which is one reason the dermal papillae press so close to the surface.' },
    { id: 'micro-ts-thincorneum', name: 'Thin skin: stratum corneum', kind: `${um(K.THIN[0])} (forearm)`, cls: 'skin', color: [0.72, 0.56, 0.42], geometry: fin(thinC), label: at(V(tx0 + 40, -K.THIN[0] / 2, 0.5)),
      clue: 'On most of the body the dead surface layer is only a few cells thick, ten times thinner than on the palm.',
      description: 'Thin skin covers most of the body. Its stratum corneum is about 20 µm, against about 210 µm on the palm; its living epidermis is a little thinner (57 to 82 µm). It has four layers: no stratum lucidum.' },
    { id: 'micro-ts-thinlive', name: 'Thin skin: living layers', kind: 'granulosum, spinosum, basale', cls: 'skin', color: [0.68, 0.44, 0.4], geometry: fin(thinLive), label: at(V(tx0 + 40, -K.THIN[0] - (K.THIN[1] + K.THIN[2] + K.THIN[3]) / 2, 0.5)),
      clue: 'The cells still alive under the thin dead surface of most of the body, on an almost flat boundary with the dermis.',
      description: 'The granular, spinous and basal layers of thin skin, on a junction with the dermis that is much less deeply folded than in thick skin. (See the Skin scene for thin skin with its hair, glands and receptors.)' },
    { id: 'micro-ts-thindermis', name: 'Thin skin: dermis', kind: 'with hair follicles', cls: 'fascia', color: [0.88, 0.66, 0.62], geometry: fin(thinDerm), label: at(V(tx0 + tw - 60, base + 150, 0.5)),
      description: 'The dermis of thin skin: like that of thick skin, but with hair follicles, their sebaceous glands and arrector pili muscles.' },
    { id: 'micro-ts-hair', name: 'Hair follicle (thin skin only)', kind: 'none in palms and soles', cls: 'skin', color: [0.35, 0.22, 0.15], geometry: fin(follicle), label: at(V(fx - 60, base / 2, zf - 40 + 40)),
      clue: 'Found in the thin skin but never in the palm or sole, which is why those surfaces are hairless.',
      description: 'Hair follicles, with their sebaceous glands and arrector pili, are found in thin skin only. The palms and soles (glabrous skin) have none.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. Left: thick skin of the palm, three friction ridges each ${P} µm wide (fingertip), stratum corneum ${K.CORNEUM} µm, living epidermis about ${K.VIABLE} µm. Right: thin skin at the same scale.`,
    'Drawn, not measured: the thickness of the stratum lucidum and of the granular layer, the height of the surface ridges and the depth of the epidermal ridges.',
    'Simplified: the layers are plain slabs (their cells are not drawn), in the back half of each block; the sweat glands\' coils, deeper in the dermis, are not drawn; one Meissner corpuscle stands in each papilla between the ridges.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'thickskin', title: 'Thick skin (palm) and thin skin', view: [0.3, 0.2, 1], study: ['skin'], build: thickskin,
  names: ["Stratum corneum (thick skin)", "Stratum lucidum", "Stratum granulosum (thick skin)", "Stratum spinosum (thick skin)", "Stratum basale (thick skin)", "Dermis and its papillae", "Sweat ducts and pores", "Meissner corpuscles", "Merkel cells", "Capillary loops", "Thin skin: stratum corneum", "Thin skin: living layers", "Thin skin: dermis", "Hair follicle (thin skin only)"],
  of: (o) => o.system === 'integumentary' && /^(palm|sole|heel region|palmar surfaces of digits of hand|plantar surfaces of digits of foot)$/i.test(o.name),
  blurb: 'The skin of the palm beside thin skin at the same scale: the thick stratum corneum and the stratum lucidum found only in thick skin, friction ridges with their sweat pores, dermal papillae with Meissner corpuscles, and Merkel cells.',
};
