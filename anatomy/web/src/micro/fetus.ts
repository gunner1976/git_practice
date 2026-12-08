import * as THREE from 'three';
import { blob, merge, V, tube, type MicroPart, type MicroScene } from './kit.ts';

/**
 * The fetus at 12, 20, 28 and 38 weeks after fertilization. In millimetres, then reduced by one factor. "reference":
 * the usual value of embryology texts (see MEASUREMENTS.md for which were checked against a source).
 */
const F = {
  /** metres of the scene per millimetre: two fifths of life size */
  U: 4e-4,
  /** weeks after fertilization of the four drawn (add two for the age counted from the last period) */
  WEEKS: [12, 20, 28, 38] as number[],
  /** crown to rump at those ages. measured: 87, 186, 265 and 362 mm (Streeter 1920, Table 1, read from the tables on UNSW Embryology; ages there are from the last period, two weeks more; https://embryology.med.unsw.edu.au/embryology/index.php/Fetal_Development) */
  CRL: [87, 190, 270, 360] as number[],
  /** weight at those ages, in grams (not drawn; given in the text). measured: 45, 460, 1323 and 3405 g (Streeter 1920); 43, 430, 1319 and 3462 g in the UNSW Embryology table by age from fertilization (https://embryology.med.unsw.edu.au/embryology/index.php/Fetal_Development) */
  WEIGHT: [45, 460, 1300, 3400] as number[],
  /** height of the head as a share of the crown-rump length, as drawn. measured: the two ends are published (about half at 9 weeks; at birth a quarter of the 51 cm from crown to heel, which is 0.35 of crown to rump; UNSW Embryology and OpenStax Anatomy and Physiology 2e, 28.3); the values between are drawn to run from one to the other and are not published as such */
  HEAD: [0.42, 0.38, 0.36, 0.34] as number[],
  /** the umbilical cord at term: thickness. measured: 1-2 cm in diameter and 30-90 cm long (UNSW Embryology glossary; https://embryology.med.unsw.edu.au/embryology/index.php/Umbilical_Cord); about 2 cm and 50 cm in Wikipedia */
  CORD: 15,
  /** how much of each cord is drawn: a short length only */
  CORD_DRAWN: 0.5,
};

function fetus() {
  const { U } = F, xs = [-430, -270, -40, 250], plump = [0.82, 0.9, 1.0, 1.14];
  const heads: THREE.BufferGeometry[] = [], cords: THREE.BufferGeometry[] = [], bodies: THREE.BufferGeometry[][] = [[], [], [], []], top: THREE.Vector3[] = [], belly: THREE.Vector3[] = [];
  F.CRL.forEach((s, i) => {
    const hf = F.HEAD[i], p = plump[i], c = V(xs[i], s / 2, 0), hy = (hf * s) / 2, b = bodies[i];
    const P = (x: number, y: number, z = 0) => V(c.x + x * s, c.y + y * s, z * s);
    // the head, bent forward on the chest
    heads.push(blob(hy * 1.12, hy, hy * 0.88, c.x + 0.06 * s, c.y + s / 2 - hy, 0, 18), blob(0.035 * s, 0.03 * s, 0.03 * s, c.x + 0.06 * s + hy * 1.1, c.y + s / 2 - hy * 1.25, 0, 8));
    top.push(V(c.x + 0.02 * s, c.y + s / 2 - hy * 0.15, hy * 0.8));
    // the trunk, curled
    const th = (1 - hf) * s + 0.08 * s;
    b.push(blob(0.2 * s * p, th / 2, 0.17 * s * p, c.x - 0.02 * s, c.y - s / 2 + th / 2, 0, 18));
    for (const z of [-1, 1]) {
      const sh = 0.5 - hf - 0.06;
      b.push(tube([P(0.0, sh, z * 0.17 * p), P(0.13, sh - 0.15, z * 0.2 * p), P(0.24, sh - 0.04, z * 0.15 * p)], 0.036 * s * p, 8, 4), blob(0.045 * s, 0.035 * s, 0.03 * s, c.x + 0.26 * s, c.y + (sh - 0.03) * s, z * 0.15 * p * s, 8));
      b.push(tube([P(-0.02, -0.4, z * 0.1 * p), P(0.2, -0.26, z * 0.14 * p), P(0.22, -0.46, z * 0.12 * p)], 0.048 * s * p, 8, 4), blob(0.06 * s, 0.03 * s, 0.035 * s, c.x + 0.26 * s, c.y - 0.48 * s, z * 0.12 * p * s, 8));
    }
    const bl = P(0.17 * p, -0.14), cr = (F.CORD / 2) * Math.pow(s / F.CRL[3], 0.7), len = F.CORD_DRAWN * s;
    cords.push(tube([bl, bl.clone().add(V(len * 0.35, -len * 0.12, 0)), bl.clone().add(V(len * 0.6, len * 0.1, 0)), bl.clone().add(V(len * 0.85, -len * 0.05, 0))], cr, 8, 5));
    belly.push(bl.clone().add(V(len * 0.6, len * 0.1, cr)));
  });

  const lift = 1.2, mid = F.CRL[3] / 2, fin = (g: THREE.BufferGeometry) => g.translate(60, -mid, 0).scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3, dz = 0) => new THREE.Vector3((v.x + 60) * U, (v.y - mid) * U + lift, (v.z + dz) * U);
  const kind = (i: number) => `${F.CRL[i]} mm crown to rump · about ${F.WEIGHT[i] >= 1000 ? (F.WEIGHT[i] / 1000).toFixed(1) + ' kg' : F.WEIGHT[i] + ' g'}`;
  const where = (i: number) => at(V(xs[i] - 0.02 * F.CRL[i], F.CRL[i] * (1 - F.HEAD[i]) * 0.55, 0.17 * F.CRL[i] * plump[i]));
  const body = [0.5, 0.34, 0.3] as [number, number, number];
  const parts: MicroPart[] = [
    { id: 'micro-ft-12', name: 'Fetus at 12 weeks', kind: kind(0), cls: 'organ', color: body, geometry: fin(merge(bodies[0])), label: where(0),
      clue: 'The end of the first third of pregnancy: small enough to lie in a palm, yet with every organ in place, the sex visible from outside, and kidneys already making urine.',
      description: 'The end of the first trimester. Every organ was laid down by week eight; from now on they grow and mature. The external genitalia can be told apart, most bones have begun to ossify, the gut has returned from the umbilical cord into the abdomen, and the kidneys make urine, which becomes much of the amniotic fluid that the fetus swallows. Blood is made mainly in the liver.' },
    { id: 'micro-ft-20', name: 'Fetus at 20 weeks', kind: kind(1), cls: 'organ', color: body, geometry: fin(merge(bodies[1])), label: where(1),
      clue: 'About half way: the mother has begun to feel it move, its skin is coated in a greasy white layer and fine hair, and in a female the ovaries already hold every egg she will ever have.',
      description: 'About half way. The mother feels the movements (quickening). The skin is covered by a greasy protective layer (vernix caseosa) held by fine hair (lanugo). Brown fat forms, which will make heat after birth. In a female the ovaries now hold their greatest number of oocytes, several million, all arrested in prophase of the first meiotic division; no more are ever made.' },
    { id: 'micro-ft-28', name: 'Fetus at 28 weeks', kind: kind(2), cls: 'organ', color: body, geometry: fin(merge(bodies[2])), label: where(2),
      clue: 'Born now it would usually live, with help: the lungs have enough surfactant to stay open, the eyes have reopened, and the bone marrow has taken over the making of blood.',
      description: 'Early in the third trimester. The type II cells of the lungs, which began to make surfactant some weeks earlier, now make enough for the air sacs to stay open, and the brain can control breathing and body temperature: a baby born now usually survives with intensive care. Before about 22 weeks the lungs cannot exchange gas. The eyelids, fused since week ten, have reopened, and the bone marrow is becoming the main site of blood formation.' },
    { id: 'micro-ft-38', name: 'Fetus at 38 weeks (term)', kind: kind(3), cls: 'organ', color: body, geometry: fin(merge(bodies[3])), label: where(3),
      clue: 'Ready to be born: plump with white fat laid down towards the end, about half a metre from crown to heel, and about 266 days from fertilization.',
      description: 'Full term: 38 weeks after fertilization, 40 weeks counted from the last period. About 50 cm from crown to heel. In the last weeks the fetus lays down white fat (about a sixth of its weight at birth) and gains some 30 g a day, about 14 g of it fat. Antibodies (IgG) cross the placenta from the mother and protect the baby for its first months. With the first breath the lungs open and the three fetal shunts close (see the fetal circulation).' },
    { id: 'micro-ft-head', name: 'Head', kind: 'from half the length to a third', cls: 'organ', color: [0.52, 0.36, 0.33], geometry: fin(merge(heads)), label: at(top[3]),
      clue: 'The part that is largest in proportion at first and grows more slowly than the rest afterwards. Its bones are still separate at birth, joined by soft seams.',
      description: 'The brain grows early, so the head is half the crown-rump length at nine weeks and still about a third at birth (a quarter of the length from crown to heel; in an adult, an eighth). The bones of the skull vault are not yet fused: the sutures and the soft spots (fontanelles) let the head mould during birth and the brain go on growing.' },
    { id: 'micro-ft-cord', name: 'Umbilical cord', kind: `${F.CORD / 10} cm thick at term · cut short`, cls: 'organ', color: [0.42, 0.2, 0.3], geometry: fin(merge(cords)), label: at(belly[3]),
      clue: 'The lifeline to the placenta: two arteries and one vein in a soft jelly, about as long at term as the baby itself.',
      description: 'Two umbilical arteries carry blood from the fetus to the placenta and one umbilical vein carries oxygenated blood back, cushioned in a jelly (Wharton\'s jelly) that keeps them from kinking. At term the cord is 50 to 60 cm long and 1 to 2 cm thick; only a short length is drawn.' },
  ];
  const facts = [
    `Scale: ${F.U * 1000 === 0.4 ? 'two fifths of' : F.U * 1000 + ' times'} life size in every direction. Four fetuses at one scale, ${F.WEEKS.join(', ')} weeks after fertilization: ${F.CRL.join(', ')} mm from crown to rump. (Counted from the last period, as doctors do, each is two weeks more.)`,
    'Simplified: rounded shapes with no face, fingers or toes; the cords are cut short and the placenta and membranes are left out.',
    'The embryonic period (to week eight) makes the organs; the fetal period grows them. Weight rises about 75 times between the first and the last fetus here; length four times.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'fetus', title: 'The fetus: 12 weeks to term', view: [0.2, 0.08, 1], study: ['reproductive'], build: fetus,
  names: ["Fetus at 12 weeks", "Fetus at 20 weeks", "Fetus at 28 weeks", "Fetus at 38 weeks (term)", "Head", "Umbilical cord"],
  of: () => false,
  blurb: 'Four fetuses at one scale, from the end of the first trimester to term: how the body grows and the head falls from nearly half its length to a third.',
};
