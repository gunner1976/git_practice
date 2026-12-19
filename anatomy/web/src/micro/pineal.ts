import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The pineal gland. In micrometres, then enlarged by one factor. "reference": the usual value of histology texts
 * (see MEASUREMENTS.md for which were checked against a source).
 */
const N = {
  /** metres of the scene per micrometre: 1500 times life size */
  U: 1.5e-3,
  /** pinealocyte, and a glial cell. measured: light pinealocytes: mean diameter 7 to 11 um, average 9 um (n=80); dark pinealocytes 7 to 11.2 um, average 9.4 um (n=50); nuclei 5.8-6.4 um (Al-Hussain 2006, Folia Morphol 65(3):181-187; https://journals.viamedica.pl/folia_morphologica/article/download/16080/12718) */
  CELL: 9, GLIA: 7,
  /** capillary. measured: the diameter of a capillary lumen ranges from 5-10 micrometers (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
  /** a grain of "brain sand". measured: non-aggregated acervuli 47 +/- 28 um (mean +/- SD); most below 200 um; aggregates up to about 900 um (Kim et al. 2012, Sci Rep, synchrotron X-ray imaging of a whole human pineal (PMC3523289); https://pmc.ncbi.nlm.nih.gov/articles/PMC3523289/) */
  SAND: 70,
  /** how many times too thick the cell processes and nerve fibres are drawn */
  FIBRE_DRAWN: 2,
};

function pineal() {
  const { U } = N, rand = rng(89), X = 150, Y = 120, Z = 45, f = N.FIBRE_DRAWN;
  const caps = [tube([V(-X, 40, 0), V(-70, 55, 10), V(10, 30, -5), V(80, 60, 5), V(X, 45, 0)], N.CAP / 2, 8, 5), tube([V(-X, -70, 5), V(-60, -50, -8), V(30, -75, 6), V(X, -55, 0)], N.CAP / 2, 8, 5), tube([V(10, 30, -5), V(22, -20, 0), V(30, -75, 6)], N.CAP / 2, 8, 4)];
  const capPts = [V(-70, 55, 10), V(10, 30, -5), V(80, 60, 5), V(-60, -50, -8), V(30, -75, 6), V(22, -20, 0), V(-110, 47, 5), V(120, 52, 2), V(-110, -62, 0), V(100, -62, 3)];
  const sandAt = V(-78, -5, 6), sand: THREE.BufferGeometry[] = []; for (let k = 4; k >= 1; k--) sand.push(new THREE.SphereGeometry((N.SAND / 2) * (k / 4), 20, 14, Math.PI * 0.75, Math.PI * 1.5).translate(sandAt.x, sandAt.y, sandAt.z));
  const pin: THREE.BufferGeometry[] = [], glia: THREE.BufferGeometry[] = [], taken: [THREE.Vector3, number][] = [[sandAt, N.SAND / 2]]; let pAt = V(0, 0, -99), gAt = V(0, 0, -99);
  for (let k = 0, n = 0; k < 6000 && n < 150; k++) {
    const p = V(-X + 8 + rand() * (2 * X - 16), -Y + 8 + rand() * (2 * Y - 16), -Z + 8 + rand() * (2 * Z - 16)), isG = n % 6 === 5, r = (isG ? N.GLIA : N.CELL) / 2;
    if (taken.some(([q, s]) => q.distanceTo(p) < r + s + 1.5) || capPts.some((q) => q.distanceTo(p) < r + N.CAP / 2 + 4)) continue;
    taken.push([p, r]); n++;
    if (isG) { glia.push(blob(r, r * 1.3, r, p.x, p.y, p.z, 8)); for (let j = 0; j < 4; j++) glia.push(stick(p, p.clone().add(V((rand() - 0.5) * 50, (rand() - 0.5) * 50, (rand() - 0.5) * 30)), 0.3 * f, 3)); if (p.z > gAt.z) gAt = p; }
    else { pin.push(blob(r, r, r, p.x, p.y, p.z, 10)); const c = capPts.reduce((a, b) => (b.distanceTo(p) < a.distanceTo(p) ? b : a)); if (c.distanceTo(p) < 70) { const e = p.clone().lerp(c, 1 - (N.CAP / 2 + 1.5) / c.distanceTo(p)); pin.push(stick(p, e, 0.5 * f, 4, false, 0.3 * f), blob(1.8, 1.8, 1.8, e.x, e.y, e.z, 6)); } if (p.z > pAt.z) pAt = p; }
  }
  const nerve = [tube([V(-X, 96, 20), V(-60, 80, 18), V(20, 70, 22), V(90, 84, 16), V(X, 76, 20)], 0.6 * f, 5, 5), tube([V(-60, 80, 18), V(-50, 40, 14), V(-30, 10, 12)], 0.4 * f, 4, 4), tube([V(20, 70, 22), V(40, 20, 16), V(60, -30, 12)], 0.4 * f, 4, 4), tube([V(90, 84, 16), V(110, 30, 10)], 0.4 * f, 4, 3)];
  const septa = [new THREE.BoxGeometry(3, 2 * Y, 2 * Z).translate(X - 1, 0, 0), new THREE.BoxGeometry(2 * X, 3, 2 * Z).translate(0, -Y + 1, 0)];

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3(v.x * U, v.y * U + lift, (v.z + dz) * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-pn-cell', name: 'Pinealocytes', kind: `${um(N.CELL)} · melatonin`, cls: 'organ', color: [0.65, 0.42, 0.6], geometry: fin(merge(pin)), label: at(pAt, N.CELL / 2),
      clue: 'The main cells of a small gland in the middle of the brain. Each sends a process to end beside a capillary, where it releases the hormone of darkness.',
      description: 'The secretory cells of the gland, modified neurons related to the photoreceptors of the retina. They make melatonin from serotonin (itself made from the amino acid tryptophan) and release it into the capillaries at night. Melatonin tells the body it is dark: it sets the daily (circadian) rhythm and the timing of sleep.' },
    { id: 'micro-pn-glia', name: 'Glial cells', kind: `${um(N.GLIA)}`, cls: 'organ', color: [0.35, 0.5, 0.45], geometry: fin(merge(glia)), label: at(gAt, N.GLIA / 2),
      clue: 'The smaller, darker supporting cells among the secretory ones, like the star-shaped glia of the rest of the brain.',
      description: 'Supporting cells like the astrocytes of the brain, lying between the pinealocytes.' },
    { id: 'micro-pn-cap', name: 'Capillaries', kind: `${um(N.CAP)} · leaky`, cls: 'artery', color: [0.75, 0.14, 0.12], geometry: fin(merge(caps)), label: at(V(80, 60, 5 + N.CAP / 2)),
      clue: 'Unlike those of nearly all the rest of the brain, these have pores: the gland lies outside the blood–brain barrier, so its hormone passes straight into the blood.',
      description: 'A rich bed of fenestrated capillaries. The pineal is one of the few parts of the brain outside the blood–brain barrier, as an endocrine gland must be.' },
    { id: 'micro-pn-nerve', name: 'Sympathetic nerve fibres', kind: 'the signal of darkness', cls: 'organ', color: [0.8, 0.7, 0.15], geometry: fin(merge(nerve)), label: at(V(20, 70, 22), 2),
      clue: 'The gland cannot see. News of light and dark reaches it by a long route: retina, the clock in the hypothalamus, the spinal cord, a ganglion in the neck, and these fibres.',
      description: 'The gland learns of light by a roundabout path: retina → suprachiasmatic nucleus of the hypothalamus (the body\'s clock) → paraventricular nucleus → spinal cord (intermediolateral column) → superior cervical ganglion → these postganglionic sympathetic fibres. In darkness they release norepinephrine, which switches melatonin synthesis on; light on the retina shuts it off.' },
    { id: 'micro-pn-sand', name: 'Brain sand', kind: `${um(N.SAND)} · calcified`, cls: 'bone', color: [0.6, 0.57, 0.45], geometry: fin(merge(sand)), open: true, label: at(sandAt.clone().add(V(-N.SAND * 0.3, N.SAND * 0.25, N.SAND * 0.3))),
      clue: 'Layered grains of calcium salts that build up in the gland with age. They show on an X-ray, marking the midline of the head.',
      description: 'Concretions of calcium phosphate and carbonate, laid down in layers, which accumulate with age (corpora arenacea). They are harmless, and because they show on X-rays and CT they mark the midline. Cut open here to show the layers.' },
    { id: 'micro-pn-septa', name: 'Connective tissue septa', kind: 'from the pia mater', cls: 'organ', color: [0.5, 0.42, 0.4], geometry: fin(merge(septa)), label: at(V(X, 60, Z)),
      description: 'Partitions of connective tissue that run in from the pia mater covering the gland, carrying its vessels and nerves and dividing it into lobules.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction, except the thickness of the fibres. A pinealocyte is ${N.CELL} µm; the gland itself is 5 to 8 mm long.`,
    `Not to scale: cell processes and nerve fibres are drawn ${f} times too thick. The cells are thinned out so that they can be told apart.`,
    'The pineal gland lies in the midline at the back of the third ventricle.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'pineal', title: 'Pineal gland', view: [0.25, 0.2, 1], study: ['endocrine'], build: pineal,
  names: ["Pinealocytes", "Glial cells", "Capillaries", "Sympathetic nerve fibres", "Brain sand", "Connective tissue septa"],
  of: (o) => /pineal/i.test(o.name),
  blurb: 'Tissue of the pineal gland: pinealocytes reaching to leaky capillaries, the sympathetic fibres that tell them it is dark, and a grain of brain sand.',
};
