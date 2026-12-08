import * as THREE from 'three';
import { rng, merge, V, tube, stick, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Artery, capillaries and vein. In micrometres, then enlarged by one factor. "reference": the usual value of
 * histology texts (see the README for which were checked against a source).
 */
const W = {
  /** metres of the scene per micrometre: 200 times life size */
  U: 2e-4,
  /** a small muscular artery: lumen, and its wall. measured: muscular arteries typically range from 0.1 mm to 10 mm in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  ARTERY: [500, 130] as [number, number],
  /** the vein that runs with it: its lumen. measured: small veins are 0.1-1 mm across; seen in a search result only (StatPearls, Histology, Blood Vascular System) */
  VEIN: 700,
  /** the wall of that vein. measured: a tenth of the lumen in the standard table of vessels (a vein of 5 mm has a wall of 0.5 mm; a venule of 20 um, 2 um); no measurement of a vein of this size itself was found (table derived from Ganong's Review of Medical Physiology, in Bevelacqua 2015, PeerJ 3:e1143, Table 3; https://pmc.ncbi.nlm.nih.gov/articles/PMC4540027/) */
  VEIN_WALL: 70,
  /** arteriole, capillary, venule. measured: arteriole lumen averaging 30 um or less; capillary lumen 5-10 um; venule 8-100 um (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  ARTERIOLE: 30, CAP: 8, VENULE: 40,
};

function vessels() {
  const { U } = W, rand = rng(7), AR = W.ARTERY[0] / 2, AW = W.ARTERY[1], VR = W.VEIN / 2, VW = W.VEIN_WALL, L = 2200, X0 = -L / 2;
  const pipe = (r: number, x0: number, x1: number, z: number, y = 0, seg = 32) => new THREE.CylinderGeometry(r, r, x1 - x0, seg, 1, true).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z);
  // the artery, each coat cut back further than the one outside it
  const az = 420;
  const adventitia = pipe(AR + AW, X0, X0 + 700, az), media = pipe(AR + AW * 0.72, X0, X0 + 1150, az), elastic = pipe(AR + 12, X0, X0 + 1500, az), intima = pipe(AR, X0, X0 + 1850, az);
  const fibres: THREE.BufferGeometry[] = [];                               // the muscle of the media runs round the vessel
  for (let x = X0 + 720; x < X0 + 1150; x += 34) fibres.push(new THREE.TorusGeometry(AR + AW * 0.72 + 1, 5, 5, 32).rotateY(Math.PI / 2).translate(x, 0, az));
  // the vein: its far half, to show a valve inside
  const vz = -480;
  const vein = new THREE.CylinderGeometry(VR + VW, VR + VW, L, 36, 1, true, Math.PI * 0.5, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, vz);
  const veinIn = new THREE.CylinderGeometry(VR, VR, L, 36, 1, true, Math.PI * 0.5, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, vz);
  const cusps: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {                                              // two pockets, open towards the heart (to the left)
    const pts: THREE.Vector3[][] = [];
    for (let i = 0; i <= 10; i++) { const row: THREE.Vector3[] = [], t = i / 10; for (let j = 0; j <= 10; j++) { const a = (j / 10) * Math.PI, y = s * Math.sin(a) * VR * (1 - 0.92 * t), z = -Math.cos(a) * VR * (1 - 0.15 * t); row.push(V(200 - t * 330, y, vz + z)); } pts.push(row); }
    const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [];
    for (const row of pts) for (const p of row) pos.push(p.x, p.y, p.z);
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) { const a = i * 11 + j; idx.push(a, a + 1, a + 11, a + 1, a + 12, a + 11); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2)); g.setIndex(idx); g.computeVertexNormals();
    cusps.push(g);
  }
  // between them: an arteriole off the artery, a bed of capillaries, a venule into the vein
  const a0 = V(X0 + 1850, 0, az), arteriole = [tube([a0, V(X0 + 1960, 60, az - 80), V(X0 + 2000, 160, az - 240), V(X0 + 1900, 240, 120)], W.ARTERIOLE / 2, 8, 5)];
  const venule = [tube([V(X0 + 1500, 240, -120), V(X0 + 1420, 200, -260), V(X0 + 1400, 120, vz + VR * 0.6), V(X0 + 1380, 0, vz)], W.VENULE / 2, 8, 5)];
  const caps: THREE.BufferGeometry[] = [], sphinct: THREE.BufferGeometry[] = [];
  const from = V(X0 + 1900, 240, 120), to = V(X0 + 1500, 240, -120);
  const nodes: THREE.Vector3[] = [];
  for (let k = 0; k < 16; k++) nodes.push(from.clone().lerp(to, 0.12 + 0.76 * rand()).add(V((rand() - 0.5) * 260, (rand() - 0.5) * 200, (rand() - 0.5) * 120)));
  for (let i = 0; i < nodes.length; i++) { const near = nodes.map((p, j) => [p.distanceTo(nodes[i]), j] as [number, number]).sort((p, q) => p[0] - q[0]).slice(1, 3); for (const [, j] of near) if (j > i || near.length) caps.push(tube([nodes[i], nodes[i].clone().lerp(nodes[j], 0.5).add(V((rand() - 0.5) * 30, (rand() - 0.5) * 30, (rand() - 0.5) * 30)), nodes[j]], W.CAP / 2, 5, 3)); }
  const firsts = [...nodes].sort((p, q) => p.distanceTo(from) - q.distanceTo(from)).slice(0, 4), lasts = [...nodes].sort((p, q) => p.distanceTo(to) - q.distanceTo(to)).slice(0, 4);
  for (const p of firsts) { caps.push(stick(from, p, W.CAP / 2, 5)); const m = from.clone().lerp(p, 0.18); sphinct.push(new THREE.TorusGeometry(W.CAP / 2 + 3, 3, 5, 12).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), p.clone().sub(from).normalize())).translate(m.x, m.y, m.z)); }
  for (const p of lasts) caps.push(stick(p, to, W.CAP / 2, 5));

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`, on = (r: number, x: number) => V(x, r * 0.72, az + r * 0.7);
  const parts: MicroPart[] = [
    { id: 'micro-ve-adventitia', name: 'Artery: outer coat (tunica externa)', kind: 'connective tissue', cls: 'fascia', color: [0.55, 0.42, 0.3], geometry: fin(adventitia), open: true, label: at(on(AR + AW, X0 + 350)),
      clue: 'The coat farthest from the blood: collagen and elastic fibres that tie the vessel to its surroundings and stop it over-stretching.',
      description: 'The outer coat (adventitia): connective tissue that anchors the vessel and limits its stretch. In large vessels it carries small vessels of its own that feed the wall.' },
    { id: 'micro-ve-media', name: 'Artery: muscle coat (tunica media)', kind: `smooth muscle · wall ${um(AW)} in all`, cls: 'muscle', color: [0.6, 0.2, 0.2], geometry: fin(merge([media, ...fibres])), open: true, label: at(on(AR + AW * 0.72, X0 + 930)),
      clue: 'The thick middle layer: contractile cells wound round the vessel. By tightening or relaxing it sets the width of the vessel, and so the resistance and the pressure.',
      description: 'The middle coat: smooth muscle running round the vessel, with elastic fibres. It is thick in arteries, which must stand high pressure. In the largest arteries the elastic tissue stretches with each beat and recoils between beats, smoothing the flow; in small arteries and arterioles the muscle sets the vessel\'s width. Arterioles are where most of the resistance of the circulation lies and where blood pressure falls most. Sympathetic nerves constrict them.' },
    { id: 'micro-ve-elastic', name: 'Artery: internal elastic lamina', kind: 'elastic sheet', cls: 'ligament', color: [0.7, 0.58, 0.18], geometry: fin(elastic), open: true, label: at(on(AR + 12, X0 + 1320)),
      clue: 'A thin, stretchy sheet between the lining and the muscle. It is well developed in arteries and not in veins.',
      description: 'A sheet of elastin between the lining and the muscle coat, wavy in a relaxed artery. One of the features that tell an artery from a vein under the microscope.' },
    { id: 'micro-ve-intima', name: 'Artery: lining (endothelium)', kind: `lumen ${um(W.ARTERY[0])}`, cls: 'artery', color: [0.7, 0.14, 0.12], geometry: fin(intima), open: true, label: at(on(AR, X0 + 1690)),
      clue: 'One layer of flat cells in contact with the blood. It keeps blood from clotting on it and releases nitric oxide, which relaxes the muscle around it.',
      description: 'The inner coat (tunica intima): a single layer of flat endothelial cells on a little connective tissue. It gives a smooth, non-clotting surface and releases signals that control the muscle around it: nitric oxide relaxes it. Atherosclerosis begins as damage here.' },
    { id: 'micro-ve-arteriole', name: 'Arteriole', kind: `${um(W.ARTERIOLE)} across`, cls: 'artery', color: [0.8, 0.2, 0.15], geometry: fin(merge(arteriole)), label: at(V(X0 + 2000, 160, az - 240 + W.ARTERIOLE / 2)),
      clue: 'The smallest artery, with only a layer or two of muscle. Together these are the taps of the circulation: they decide how much blood each tissue gets.',
      description: 'The smallest arteries. Their muscle, tightening and relaxing, is the main control of blood pressure and of how blood is shared out between the tissues: local signs of hard work (low oxygen, CO2, acid, adenosine) relax it and bring more blood.' },
    { id: 'micro-ve-sphincter', name: 'Precapillary sphincters', kind: 'rings of smooth muscle', cls: 'muscle', color: [0.5, 0.12, 0.3], geometry: fin(merge(sphinct)), label: at(from.clone().lerp(firsts[0], 0.18).add(V(0, 6, 6))),
      clue: 'Rings of muscle at the entrance to the smallest vessels. They open and shut, so that only part of the bed is perfused at any moment.',
      description: 'Rings of smooth muscle where capillaries leave the arteriole. They open and close with local conditions, so at rest only a fraction of a tissue\'s capillaries carry blood.' },
    { id: 'micro-ve-capillary', name: 'Capillaries', kind: `${um(W.CAP)} across`, cls: 'artery', color: [0.65, 0.15, 0.35], geometry: fin(merge(caps)), label: at(nodes[3]),
      clue: 'The smallest vessels: a wall one cell thick, and so many of them that the blood flows slowest here. All exchange between blood and tissue happens across this wall.',
      description: 'The exchange vessels: a wall of one layer of endothelium, wide enough for red cells in single file. Their total cross-section is the largest in the circulation, so the blood moves slowest here, which gives time for exchange. At the arterial end blood pressure exceeds the osmotic pull of the plasma proteins and fluid is filtered out; at the venous end the pressure has fallen and most of it is drawn back (Starling forces). The rest returns by the lymph.' },
    { id: 'micro-ve-venule', name: 'Venule', kind: `${um(W.VENULE)} across`, cls: 'vein', color: [0.35, 0.3, 0.65], geometry: fin(merge(venule)), label: at(V(X0 + 1420, 200, -260 + W.VENULE / 2)),
      clue: 'The smallest vein, collecting from the capillaries. White cells leave the blood through the wall of these.',
      description: 'The smallest veins, collecting the blood from the capillary bed. White cells leave the blood here on their way to an infection.' },
    { id: 'micro-ve-vein', name: 'Vein', kind: `lumen ${um(W.VEIN)}, wall ${um(VW)}`, cls: 'vein', color: [0.3, 0.32, 0.62], geometry: fin(merge([vein, veinIn])), open: true, label: at(V(X0 + 500, VR * 0.75, vz - VR * 0.66)),
      clue: 'It has the same three coats but a thin wall and a wide, easily flattened lumen. The pressure in it is low, and at any moment it holds most of the blood.',
      description: 'A vein has the same three coats as an artery but a much thinner muscle coat and a wider lumen, and collapses when empty. The pressure in it is low (a few mm Hg). Veins hold about two thirds of the blood at any moment: they are the reservoir (capacitance vessels). Half of it is drawn, to show the valve.' },
    { id: 'micro-ve-valve', name: 'Venous valve', kind: 'two cusps', cls: 'ligament', color: [0.8, 0.72, 0.75], geometry: fin(merge(cusps)), open: true, label: at(V(40, VR * 0.3, vz)),
      clue: 'Two pocket-shaped flaps that let blood through towards the heart and fill and shut if it starts to fall back. Arteries have none.',
      description: 'Two pocket-shaped flaps of the lining that let blood flow only towards the heart (here to the left). With pressure so low, blood in the limbs is moved by the squeeze of the surrounding muscles (the skeletal muscle pump) and by breathing; the valves keep it from falling back. Failed valves give varicose veins. Arteries need no valves: the pressure drives the flow.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction. The artery's lumen is ${W.ARTERY[0]} µm and its wall ${AW} µm; the vein's lumen is ${W.VEIN} µm and its wall ${VW} µm; a capillary is ${W.CAP} µm.`,
    'Simplified: the coats are plain tubes, cut back one after another to show them; a real capillary bed between vessels this size is millimetres away and vastly denser.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'vessels', title: 'Artery, capillaries and vein', view: [0.3, 0.35, 1], study: ['circulatory'], build: vessels,
  names: ["Artery: outer coat (tunica externa)", "Artery: muscle coat (tunica media)", "Artery: internal elastic lamina", "Artery: lining (endothelium)", "Arteriole", "Precapillary sphincters", "Capillaries", "Venule", "Vein", "Venous valve"],
  of: (o) => o.system === 'cardiovascular' && (o.tissue === 'artery' || o.tissue === 'vein'),
  blurb: 'A small artery with its coats cut back one by one, the vein that runs with it opened at a valve, and a bed of capillaries between them.',
};
