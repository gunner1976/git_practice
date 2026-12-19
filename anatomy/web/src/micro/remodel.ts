import * as THREE from 'three';
import { blob, rng, merge, V, tube, stick, box, type MicroPart, type MicroScene, type Key, type Motion, type Vec3 } from './kit.ts';
import { OSTEOCLAST_UM, OSTEOCLAST_SAYS } from './bone.ts';

/**
 * Bone remodelling: one remodelling site on the surface of a trabecula (front), where the motion plays the cycle, and a
 * basic multicellular unit tunnelling through compact bone (behind), cut along its length: cutting cone, reversal zone,
 * closing cone. In micrometres, then enlarged by one factor. "measured": checked against the source named; a constant
 * with neither word is a choice made for the drawing (named _DRAWN).
 */
const R = {
  /** metres of the scene per micrometre: 500 times life size */
  U: 5e-4,
  /** how long each phase of the cycle lasts, days: resorption, reversal, formation (a range), quiescence (a range). measured: literature values gathered for a model of trabecular remodelling: resorption 24 days (Hazelwood et al. 2001); reversal 8-9 days (Eriksen et al. 1984; Hazelwood et al. 2001); formation from 64 (Hazelwood et al. 2001) to 174 days (Eriksen et al. 1990); quiescence 560-600 days (Calvo-Gallego, Manchado-Morales, Pivonka and Martinez-Reina 2023, Front Bioeng Biotechnol 11:1060158, read on the publisher's page; https://www.frontiersin.org/journals/bioengineering-and-biotechnology/articles/10.3389/fbioe.2023.1060158/full) */
  RESORB: 24, REVERSAL: 8.5, FORMATION: [64, 174] as [number, number], QUIESCENCE: [560, 600] as [number, number],
  /** how fast a unit tunnels through compact bone, um a day. measured: a BMU progresses at between 20 um/day (Parfitt 2002) and 40 um/day (Martin et al. 2015), as quoted by Calvo-Gallego et al. 2023 (as above) */
  SPEED: [20, 40] as [number, number],
  /** an osteon and its canal, across. measured: as in the Bone scene (bone.ts): osteons 170-250 um across, canal 60-90 um (Shah et al. 2018; Repp et al. 2017) */
  OSTEON: 220, CANAL: 70,
  /** a trabecula, thick. measured: as in the Bone scene: 144.5 +/- 17.1 um (iliac crest; Hatano et al. 2020) */
  TRABECULA: 150,
  /** osteoclast, across: the one size shared by the bone scenes, drawn at 80 um (bone.ts). measured: up to 100 um, many nuclei (UNSW Embryology, as in the Bone scene); Wikipedia gives 150-200 um for human osteoclasts on bone and typically four nuclei in a section (last resort; https://en.wikipedia.org/wiki/Osteoclast) */
  OSTEOCLAST: OSTEOCLAST_UM,
  /** capillary. measured: capillary lumen 5-10 um (OpenStax Anatomy and Physiology 2e, 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels) */
  CAP: 8,
  /** the resorption pit on the trabecula: its depth and radius. Drawn, narrower than the osteoclast so that its sealing zone rings it: no depth was found in the sources opened */
  PIT_DRAWN: [26, 34] as [number, number],
  /** formation as played: a value inside the published range. Chosen */
  FORMATION_DRAWN: 90,
  /** the osteoid seam, thick; an osteoblast. Drawn */
  OSTEOID_DRAWN: 10, OSTEOBLAST_DRAWN: 12,
  /** the unit in compact bone is drawn this many times shorter along its length than in life (its width is to scale): at 30 um a day it would be several millimetres long */
  SQUEEZE_DRAWN: 3,
};

const ZF = 70;                                   // the front face of the trabecula (z)
/** the pit's floor at a distance r from its centre (micrometres): a smooth dish */
const floor = (r: number) => (Math.abs(r) >= R.PIT_DRAWN[1] ? 0 : -R.PIT_DRAWN[0] * 0.5 * (1 + Math.cos((Math.PI * r) / R.PIT_DRAWN[1])));
/** a half dish (the half behind the front face), from the surface (y = top) down to the floor, with its flat face on the front; `inset` shrinks it */
function dish(top: number, inset = 0, wave = 0, zFront = ZF + 0.4): THREE.BufferGeometry {
  const Rr = R.PIT_DRAWN[1] - inset, n = 24, pts: THREE.Vector2[] = [];
  for (let k = 0; k <= n; k++) { const r = (k / n) * Rr; pts.push(new THREE.Vector2(r, Math.min(top, floor(r) + inset + (wave ? Math.sin(k * 2.7) * wave : 0)))); }
  pts.push(new THREE.Vector2(Rr, top), new THREE.Vector2(0, top));
  const lathe = new THREE.LatheGeometry(pts, 32, Math.PI / 2, Math.PI);
  const s = new THREE.Shape(); s.moveTo(-Rr, top); for (let k = -n; k <= n; k++) { const r = (k / n) * Rr; s.lineTo(r, Math.min(top, floor(Math.abs(r)) + inset + (wave ? Math.sin(Math.abs(k) * 2.7) * wave : 0))); } s.lineTo(Rr, top); s.lineTo(-Rr, top);
  const cap = new THREE.ShapeGeometry(s);
  return merge([lathe.translate(0, 0, zFront), cap.translate(0, 0, zFront)]);
}

function remodel() {
  const { U } = R, rand = rng(47), T = R.TRABECULA, Rp = R.PIT_DRAWN[1];
  // ---- the remodelling site on a trabecula (front)
  const trab = box(-300, -T, -ZF, 300, 0, ZF);
  const cavity = dish(0.6, 0, 0, ZF + 0.8);                            // drawn dark: the space the osteoclast opens
  const newBone = dish(-0.4, 0, 0, ZF + 0.4);                         // the packet of new bone that refills it
  const ruffled = dish(0.2, -0.5, 1.6, ZF + 1.2);                     // the folded underside of the osteoclast, filling the pit as it deepens
  const cement: THREE.BufferGeometry[] = [];
  for (let k = -20; k < 20; k++) { const a = (k / 20) * Rp, b = ((k + 1) / 20) * Rp; cement.push(stick(V(a, floor(Math.abs(a)) - 0.8, ZF + 1.3), V(b, floor(Math.abs(b)) - 0.8, ZF + 1.3), 1.4, 5)); }
  // the osteoclast: a dome over the pit, cut on the front face, its nuclei showing on the cut
  const oc = R.OSTEOCLAST / 2, clast = merge([new THREE.SphereGeometry(1, 28, 14, Math.PI, Math.PI, 0, Math.PI / 2).scale(oc, 34, oc * 0.8).translate(0, 0.5, ZF + 0.3),
    new THREE.CircleGeometry(1, 28, 0, Math.PI).scale(oc, 34, 1).translate(0, 0.5, ZF + 0.3)]);
  const nuclei: THREE.BufferGeometry[] = [];
  for (const [x, y] of [[-22, 13], [-8, 21], [8, 20], [22, 12], [0, 8]] as [number, number][]) nuclei.push(blob(6, 4.5, 2, x, y, ZF + 1.2, 10));
  // the sealing zone: a ring where the osteoclast grips the bone round the pit
  const seal = new THREE.TorusGeometry(Rp + 3, 3.2, 6, 24, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI).translate(0, 1.5, ZF + 0.2);
  // precursors (monocytes) in the marrow above, near a capillary, before they fuse
  const pre: THREE.BufferGeometry[] = [];
  for (const [x, y] of [[-150, 70], [-120, 95], [-170, 110], [-95, 64]] as [number, number][]) pre.push(blob(7, 7, 7, x, y, ZF - 8, 10));
  const capF = tube([V(-300, 130, ZF - 20), V(-100, 120, ZF - 14), V(100, 135, ZF - 18), V(300, 125, ZF - 22)], R.CAP / 2, 10, 6);
  // reversal cells on the floor of the pit; osteoblasts along it, drawn at the floor and raised with the new bone
  const rev: THREE.BufferGeometry[] = [], blasts: THREE.BufferGeometry[] = [];
  for (let k = -5; k <= 5; k++) { const x = (k / 5.6) * Rp; rev.push(blob(8, 2.2, 6, x, floor(Math.abs(x)) + 2.4, ZF + 1, 8)); }
  for (let k = -5; k <= 5; k++) for (const zb of [ZF + 1, ZF - 18, ZF - 36]) { const x = (k / 5.6) * Rp * (zb < ZF ? 0.85 : 1); blasts.push(blob(R.OSTEOBLAST_DRAWN / 2 - 1, R.OSTEOBLAST_DRAWN / 2, R.OSTEOBLAST_DRAWN / 2 - 1, x, floor(Math.abs(x)) + R.OSTEOBLAST_DRAWN / 2, zb, 8)); }
  // osteocytes in the old bone (the sensors that call the unit), and new ones walled into the new packet
  const ocy: THREE.BufferGeometry[] = [], newOcy: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) { const x = -280 + rand() * 560, y = -12 - rand() * (T - 24); if (Math.hypot(x, y) < Rp + 8) continue; ocy.push(blob(9, 4, 3, x, y, ZF + 0.6, 8)); }
  for (const [x, y] of [[-30, -18], [22, -26], [0, -38]] as [number, number][]) newOcy.push(blob(8, 3.5, 2.5, x, y, ZF + 0.9, 8));

  // ---- a unit in compact bone (behind and below), cut along its length; it tunnels towards +x
  const q = R.SQUEEZE_DRAWN, v = (R.SPEED[0] + R.SPEED[1]) / 2, Lres = (v * R.RESORB) / q, Lrev = (v * R.REVERSAL) / q, Lform = (v * R.FORMATION_DRAWN) / q;
  const tip = 560, Rt = R.OSTEON / 2, Rc = R.CANAL / 2, Ro = Rt + 70, yA = -380, zA = -40;
  const xRevStart = tip - Lres, xFormStart = xRevStart - Lrev, xEnd = xFormStart - Lform;
  const rT = (x: number) => { if (x > tip) return 0; if (x > tip - 90) return Rt * Math.sqrt((tip - x) / 90); if (x > xFormStart) return Rt; if (x > xEnd) { const u = (xFormStart - x) / (xFormStart - xEnd); return Rt - (Rt - Rc) * (1 - (1 - u) ** 2); } return Rc; };
  const x0 = xEnd - 60, x1 = tip + 70, N = 90;
  const xs = Array.from({ length: N + 1 }, (_, k) => x0 + ((x1 - x0) * k) / N);
  // the bone round the tunnel: a lathe about the unit's axis, the near half taken away, with a flat face on the cut
  const prof: THREE.Vector2[] = [...xs.map((x) => new THREE.Vector2(Math.max(0.5, rT(x)), x)), new THREE.Vector2(Ro, x1), new THREE.Vector2(Ro, x0), new THREE.Vector2(Math.max(0.5, rT(x0)), x0)];
  const shell = new THREE.LatheGeometry(prof, 36, Math.PI / 2, Math.PI);
  const face = new THREE.Shape(); face.moveTo(Ro, x0); for (const x of xs) face.lineTo(Math.max(0.5, rT(x)), x); face.lineTo(Ro, x1); face.lineTo(Ro, x0);
  const face2 = new THREE.Shape(); face2.moveTo(-Ro, x0); for (const x of xs) face2.lineTo(-Math.max(0.5, rT(x)), x); face2.lineTo(-Ro, x1); face2.lineTo(-Ro, x0);
  const layAlong = (g: THREE.BufferGeometry) => g.rotateZ(-Math.PI / 2).translate(0, yA, zA);
  const compact = merge([layAlong(shell), layAlong(new THREE.ShapeGeometry(face)), layAlong(new THREE.ShapeGeometry(face2))]);
  // the osteoid seam lining the closing cone
  const seamPts = xs.filter((x) => x <= xFormStart && x >= xEnd), th = (x: number) => R.OSTEOID_DRAWN * (0.3 + 0.7 * (x - xEnd) / (xFormStart - xEnd));
  const seamProf = [...seamPts.map((x) => new THREE.Vector2(rT(x) - th(x), x)), ...seamPts.slice().reverse().map((x) => new THREE.Vector2(rT(x) + 0.3, x))];
  const seam = merge([layAlong(new THREE.LatheGeometry(seamProf, 36, Math.PI / 2, Math.PI)), layAlong(new THREE.ShapeGeometry(new THREE.Shape(seamProf)).translate(0, 0, 0.6)), layAlong(new THREE.ShapeGeometry(new THREE.Shape(seamProf.map((p) => new THREE.Vector2(-p.x, p.y)))).translate(0, 0, 0.6))]);
  // cells: osteoclasts at the tip, reversal cells behind them, osteoblasts lining the closing cone; drawn on the cut and round the far wall
  const coneClasts: THREE.BufferGeometry[] = [], bmuRev: THREE.BufferGeometry[] = [], bmuBlasts: THREE.BufferGeometry[] = [];
  const onWall = (x: number, a: number, inset: number) => { const r = Math.max(4, rT(x) - inset); return V(x, yA + Math.cos(a) * r, zA - Math.abs(Math.sin(a)) * r); };
  for (const a of [0.15, Math.PI - 0.15, Math.PI / 2]) for (let x = tip - 42; x > tip - 140; x -= 46) { const p = onWall(x, a, 14); coneClasts.push(blob(R.OSTEOCLAST / 2, 12, 16, p.x, p.y, p.z + (a === Math.PI / 2 ? 0 : 6), 10)); }
  for (const a of [0.15, Math.PI - 0.15, Math.PI / 2]) for (let x = xRevStart - 10; x > xFormStart; x -= 24) { const p = onWall(x, a, 3); bmuRev.push(blob(9, 2.5, 6, p.x, p.y, p.z + (a === Math.PI / 2 ? 0 : 3), 8)); }
  for (const a of [0.12, Math.PI - 0.12, Math.PI / 2]) for (let x = xFormStart - 8; x > xEnd + 20; x -= 16) { const p = onWall(x, a, th(x) + 6); bmuBlasts.push(blob(6, 6, 6, p.x, p.y, p.z + (a === Math.PI / 2 ? 0 : 4), 8)); }
  const capB = tube([V(x0, yA, zA), V(xEnd, yA + 3, zA), V(xFormStart, yA - 4, zA), V(xRevStart, yA + 4, zA), V(tip - 40, yA, zA)], R.CAP / 2, 10, 6);

  const lift = 1.3, cy = -200, fin = (g: THREE.BufferGeometry) => g.translate(0, -cy, 0).scale(U, U, U).translate(0, lift, 0), at = (p: THREE.Vector3) => new THREE.Vector3(p.x * U, (p.y - cy) * U + lift, p.z * U);
  const parts: MicroPart[] = [
    { id: 'micro-rm-trab', name: 'Trabecula (old bone)', kind: `${R.TRABECULA} µm thick`, cls: 'bone', color: [0.2, 0.165, 0.12], geometry: fin(trab), label: at(V(-230, -T / 2, ZF)),
      clue: 'A strut of spongy bone. Its surface is where the skeleton is remodelled fastest, which is why it is lost first when resorption outruns formation.',
      description: 'A strut of spongy bone, cut so that its front face shows the remodelling site in section. Spongy bone has a large surface for its volume, so it is remodelled faster than compact bone and is lost first in osteoporosis (spine, wrist, hip).' },
    { id: 'micro-rm-ocy', name: 'Osteocytes (sensors)', kind: 'walled into the old bone', cls: 'vein', color: [0.3, 0.25, 0.55], geometry: fin(merge(ocy)), label: at(V(-180, -70, ZF + 1)),
      clue: 'Cells buried in the hard matrix that sense strain and damage. When bone needs renewing they release the signal that calls bone-eating cells to the spot.',
      description: 'Osteocytes, the most numerous bone cells, sense load and microdamage through their canaliculi. Where bone is damaged or unloaded they release RANKL and so start a new remodelling cycle (activation); they also make sclerostin, which holds back the osteoblasts.' },
    { id: 'micro-rm-cap', name: 'Capillaries', kind: `${R.CAP} µm across`, cls: 'artery', color: [0.75, 0.12, 0.1], geometry: fin(merge([capF, capB])), label: at(V(100, 135, ZF - 18 + R.CAP / 2)),
      clue: 'The smallest vessels, in the marrow over the site and down the middle of the tunnel. They bring the blood cells that fuse into the bone-eating cell, and the builders.',
      description: 'A capillary in the marrow over the trabecular site, and one running up the middle of the tunnel of the unit in compact bone, close behind the osteoclasts. They bring the osteoclast precursors (from the blood monocytes) and osteoblast precursors, and they become the vessel of the new osteon\'s central canal.' },
    { id: 'micro-rm-pre', name: 'Osteoclast precursors', kind: 'monocyte-macrophage line', cls: 'gland', color: [0.62, 0.45, 0.75], geometry: fin(merge(pre)), label: at(V(-150, 70, ZF - 1)),
      clue: 'Blood cells of the white-cell family that gather where bone is to be removed and fuse into one giant cell. They need two signals from bone-forming cells to do it.',
      description: 'Cells of the monocyte and macrophage line. With M-CSF (on its receptor c-Fms) and RANKL (on its receptor RANK), both from osteoblast-lineage cells and osteocytes, they fuse into a multinucleated osteoclast. Osteoprotegerin (OPG), also made by osteoblasts, is a decoy that binds RANKL and stops it: the ratio of RANKL to OPG sets how much bone is resorbed.' },
    { id: 'micro-rm-clast', name: 'Osteoclast', kind: `${OSTEOCLAST_SAYS} · many nuclei`, cls: 'vein', color: [0.6, 0.38, 0.72], geometry: fin(clast), label: at(V(oc * 0.55, 30, ZF + 1)),
      clue: 'A giant cell with many nuclei that dissolves bone: acid takes away the mineral and an enzyme digests the collagen. Calcitonin quietens it.',
      description: 'A giant cell formed by fusion of precursors, with many nuclei (drawn on the cut face). It resorbs bone, freeing calcium and phosphate into the blood. Parathyroid hormone increases resorption indirectly: its receptors are on osteoblasts, which then make more RANKL. Calcitonin acts on the osteoclast itself and inhibits it. Oestrogen restrains osteoclasts (it keeps RANKL low against OPG); after the menopause resorption outruns formation. Bisphosphonates, taken up from the bone surface, and denosumab, an antibody against RANKL, are treatments that slow it.' },
    { id: 'micro-rm-nuclei', name: 'Osteoclast nuclei', kind: 'several in one cell', cls: 'vein', color: [0.28, 0.18, 0.5], geometry: fin(merge(nuclei)), label: at(V(-9, 22, ZF + 2)),
      description: 'Each osteoclast has several to many nuclei, because it forms by the fusion of several precursor cells. A section through one usually shows only some of them (the Bone scene gives five to ten in a section, up to 50 in a whole cell).' },
    { id: 'micro-rm-ruffled', name: 'Ruffled border', kind: 'folded membrane over the pit', cls: 'heart', color: [0.85, 0.5, 0.55], geometry: fin(ruffled), label: at(V(Rp * 0.45, floor(Rp * 0.45) * 0.5, ZF + 2)),
      clue: 'The deeply folded face of the bone-eating cell, facing the bone: a huge surface that pumps acid and pours enzymes into the space beneath.',
      description: 'The face of the osteoclast against the bone, folded into many projections. Through it a proton pump (a vacuolar H⁺-ATPase), fed by carbonic anhydrase, acidifies the sealed space and dissolves the hydroxyapatite; chloride follows the protons. Lysosomal enzymes, chiefly cathepsin K, then digest the exposed type I collagen. The products are taken up and passed out through the top of the cell.' },
    { id: 'micro-rm-seal', name: 'Sealing zone', kind: 'actin-rich ring', cls: 'tendon', color: [0.95, 0.85, 0.5], geometry: fin(seal), label: at(V(-Rp - 3, 2, ZF + 2)),
      clue: 'A ring where the cell grips the bone tightly all round, closing off the space under it so the acid stays where it is needed.',
      description: 'A ring of actin under the edge of the osteoclast, anchored to the bone by integrins (αvβ3). It seals the resorption space from the rest of the tissue fluid, so the acid and enzymes act only on the bone beneath. Inside the ring lies the ruffled border.' },
    { id: 'micro-rm-pit', name: 'Howship\'s lacuna (resorption pit)', kind: `drawn ${R.PIT_DRAWN[0]} µm deep`, cls: 'organ', color: [0.12, 0.1, 0.12], geometry: fin(cavity), label: at(V(-Rp * 0.5, floor(Rp * 0.5) * 0.7, ZF + 1)),
      clue: 'The shallow hollow an osteoclast eats into the bone surface, which it sits in while it works.',
      description: 'The hollow an osteoclast digs in the bone surface, named after the anatomist who described it; the cell lies in it while it works. On a trabecula it is a shallow trench; in compact bone a team of osteoclasts drives a tunnel instead (the cutting cone, behind). Its depth here is drawn.' },
    { id: 'micro-rm-rev', name: 'Reversal cells', kind: 'on the floor of the pit', cls: 'fascia', color: [0.82, 0.72, 0.6], geometry: fin(merge(rev)), label: at(V(Rp * 0.2, floor(Rp * 0.2) + 3, ZF + 2)),
      clue: 'Flat cells that move into the empty hollow after the bone-eater leaves: they clean the floor and prepare it for building.',
      description: 'After the osteoclast leaves, cells of the osteoblast lineage clean the resorbed surface and lay down a thin layer of matrix, the cement line, and pass on the signals that recruit osteoblasts: the coupling of formation to resorption.' },
    { id: 'micro-rm-cement', name: 'Cement line', kind: 'where old bone ends and new begins', cls: 'tendon', color: [0.25, 0.2, 0.18], geometry: fin(merge(cement)), label: at(V(-Rp * 0.7, floor(Rp * 0.7) - 1, ZF + 2)),
      clue: 'A thin, dark boundary at the bottom of the hollow, left when it changed from being eaten to being filled. It marks the edge of every new packet of bone.',
      description: 'The thin line laid down in the reversal phase. It marks the boundary between old bone and the new packet (on a trabecula, a hemiosteon; in compact bone, the outer edge of each osteon). The interstitial bone between osteons is old bone cut through by such lines.' },
    { id: 'micro-rm-blasts', name: 'Osteoblasts', kind: 'laying osteoid', cls: 'gland', color: [0.3, 0.66, 0.46], geometry: fin(merge(blasts)), label: at(V(-Rp * 0.35, floor(Rp * 0.35) + 8, ZF + 2)),
      clue: 'Builders that line the hollow and secrete fresh collagen, which hardens with mineral days later. Some get walled in; the rest flatten on the new surface and rest.',
      description: 'Osteoblasts line the cavity and secrete osteoid (type I collagen and other proteins), which mineralises with hydroxyapatite after a delay (the mineralisation lag). A few are buried in their own matrix and become osteocytes; the rest die or flatten into bone lining cells. Parathyroid hormone acts on their receptors (they then make more RANKL), and they make the decoy OPG. Paradoxically, PTH given in brief daily pulses (the drug teriparatide) stimulates these cells more than it drives resorption, and so builds bone; continuous excess, as in hyperparathyroidism, resorbs it.' },
    { id: 'micro-rm-new', name: 'New bone (osteoid, then mineral)', kind: 'refills the pit', cls: 'bone', color: [0.78, 0.7, 0.5], geometry: fin(newBone), label: at(V(Rp * 0.5, floor(Rp * 0.5) * 0.6, ZF + 1)),
      clue: 'The packet of fresh matrix that fills the hollow again, layer by layer, first as soft collagen and then hardened. In health it replaces exactly what was taken.',
      description: 'The new packet of lamellar bone that refills the resorption cavity, laid as osteoid and mineralised later. In young adults it replaces what was removed; with age, and in oestrogen deficiency, each packet falls a little short, so every cycle loses bone: osteoporosis.' },
    { id: 'micro-rm-newocy', name: 'New osteocytes', kind: 'osteoblasts walled in', cls: 'vein', color: [0.35, 0.3, 0.62], geometry: fin(merge(newOcy)), label: at(V(22, -26, ZF + 1.5)),
      description: 'Osteoblasts buried in the matrix they made, which become the osteocytes of the new packet, linked to their neighbours by canaliculi.' },
    { id: 'micro-rm-compact', name: 'Compact bone round a remodelling unit', kind: `drawn ${R.SQUEEZE_DRAWN} times shorter along its length`, cls: 'bone', color: [0.5, 0.43, 0.32], geometry: fin(compact), open: true, label: at(V(xEnd + 40, yA - Ro, zA)),
      description: 'Compact bone, cut along the tunnel of one basic multicellular unit, which travels through it towards the right and leaves a new osteon behind. Because the unit moves at a steady speed (20 to 40 µm a day), its length is a time line: the head resorbs, the middle reverses, the tail forms. Drawn three times shorter than life along its length; across it is to scale.' },
    { id: 'micro-rm-cutting', name: 'Cutting cone (osteoclasts)', kind: 'head of the tunnel', cls: 'vein', color: [0.6, 0.38, 0.72], geometry: fin(merge(coneClasts)), label: at(V(tip - 60, yA + Rt * 0.7, zA + 8)),
      clue: 'The head of a tunnel through compact bone, where a team of giant cells eats forward along the length of the bone at a few tens of micrometres a day.',
      description: `The head of the unit: osteoclasts that bore a tunnel about one osteon wide (${R.OSTEON} µm) along the bone, at ${R.SPEED[0]} to ${R.SPEED[1]} µm a day. Any one point is resorbed for about ${R.RESORB} days as the head passes.` },
    { id: 'micro-rm-bmurev', name: 'Reversal zone', kind: `about ${R.REVERSAL} days behind the head`, cls: 'fascia', color: [0.82, 0.72, 0.6], geometry: fin(merge(bmuRev)), label: at(V((xRevStart + xFormStart) / 2, yA + Rt - 4, zA + 4)),
      description: 'Behind the osteoclasts, reversal cells line the widened tunnel and lay the cement line that will be the edge of the new osteon. A point stays in this phase for about eight or nine days.' },
    { id: 'micro-rm-closing', name: 'Closing cone (osteoblasts)', kind: 'tail of the tunnel', cls: 'gland', color: [0.3, 0.66, 0.46], geometry: fin(merge(bmuBlasts)), label: at(V(xFormStart - Lform * 0.35, yA + rT(xFormStart - Lform * 0.35) - 6, zA + 6)),
      clue: 'The tail of the tunnel, where builder cells line the walls and fill it inward, ring by ring, until only a narrow canal round the vessel is left.',
      description: `The tail of the unit: osteoblasts lay concentric lamellae inward on the tunnel wall, narrowing it until only the central canal (${R.CANAL} µm) is left round the vessel: a new osteon. Formation at a point takes ${R.FORMATION[0]} to ${R.FORMATION[1]} days, far longer than resorption, so the tail is much the longest part of the unit.` },
    { id: 'micro-rm-seam', name: 'Osteoid seam', kind: `drawn ${R.OSTEOID_DRAWN} µm`, cls: 'organ', color: [0.92, 0.82, 0.55], geometry: fin(seam), open: true, label: at(V(xFormStart - Lform * 0.6, yA - rT(xFormStart - Lform * 0.6) - 4, zA + 2)),
      clue: 'A pale band of fresh, not yet hardened collagen between the builder cells and the older mineralised wall.',
      description: 'The layer of unmineralised matrix (osteoid) just laid by the osteoblasts; it mineralises after a lag of days to weeks. A widened seam means mineral is not being laid: osteomalacia (rickets in children), as in vitamin D deficiency.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size in every direction, except that the unit in compact bone (behind) is drawn ${R.SQUEEZE_DRAWN} times shorter along its length. Its parts are laid out by time: at ${v} µm a day, ${R.RESORB} days of resorption, ${R.REVERSAL} of reversal and ${R.FORMATION_DRAWN} of formation (a value within the measured ${R.FORMATION[0]}–${R.FORMATION[1]}).`,
    `Drawn: the depth (${R.PIT_DRAWN[0]} µm) and width of the pit on the trabecula, the thickness of the osteoid seam, the shapes of the cells.`,
    'Simplified: the site on the trabecula is shown with one osteoclast; in life a team works side by side. The resorption space under the cell is drawn as a dark hollow.',
  ];
  return { parts, facts };
}

/**
 * One remodelling cycle at the trabecular site, as motion. The lengths of the phases are in proportion to the measured
 * durations (formation at a value within its range); how the cells look and move is drawn.
 */
const CY = {
  /** activation: the days drawn for precursors to gather and fuse. Drawn */
  ACTIVATION_DRAWN: 4,
  /** the seconds it plays in. Chosen */
  SHOWN: 40,
  /** how far short the refill falls after the menopause, as a share of the pit, for the dashed line. Drawn, to show the idea of a negative balance */
  SHORTFALL_DRAWN: 0.12,
};
function cycle(): Motion {
  const A = CY.ACTIVATION_DRAWN, days = A + R.RESORB + R.REVERSAL + R.FORMATION_DRAWN, d = (v: number) => v / days;
  const tR = d(A), tV = d(A + R.RESORB), tF = d(A + R.RESORB + R.REVERSAL), depth = R.PIT_DRAWN[0];
  const deep = (t: number) => (t < tR ? 0 : t < tV ? (t - tR) / (tV - tR) : t < tF ? 1 : 1 - (t - tF) / (1 - tF));
  const cavityScale = (t: number) => Math.max(0.002, deep(t));
  const keysAlong = (f: (t: number) => number, extra: (t: number) => Partial<Key> = () => ({})): Key[] => [0, tR, (tR + tV) / 2, tV, tF, (tF + 1) / 2, 1].map((t) => ({ at: t, scale: [1, f(t), 1] as Vec3, ease: 'linear' as const, ...extra(t) }));
  const pivot: Vec3 = [0, 0, ZF];
  const shown = (from: number, to: number): Key[] => [{ at: 0, show: from <= 0 }, ...(from > 0 ? [{ at: from, show: true }] : []), ...(to < 1 ? [{ at: to, show: false }] : [])];
  const series = (short: number) => Array.from({ length: 200 }, (_, k) => { const t = k / 199; const v = deep(t); return t < tF ? -depth * v : -depth * (v + short * (1 - v)); });
  const signal: Vec3[][] = [[[-180, -70, ZF + 2], [-160, -10, ZF + 2], [-140, 60, ZF - 4]], [[120, -60, ZF + 2], [60, -5, ZF + 2], [-110, 80, ZF - 4]], [[-240, -100, ZF + 2], [-200, -10, ZF + 2], [-160, 95, ZF - 4]]];
  const opg: Vec3[][] = [[[-40, -30, ZF + 3], [-90, 40, ZF + 3], [-130, 90, ZF - 2]], [[40, -30, ZF + 3], [-20, 60, ZF + 3], [-115, 100, ZF - 2]]];
  const acid: Vec3[][] = Array.from({ length: 9 }, (_, k) => { const x = (k - 4) * 14; return [[x, 4, ZF + 1.5], [x, floor(Math.abs(x)) + 2, ZF + 1.5]] as Vec3[]; });
  return {
    kind: 'schematic', seconds: days * 86400, shown: CY.SHOWN, loop: false, span: 'One remodelling cycle at one spot',
    units: { per: R.U, origin: [0, 1.3 + 200 * R.U, 0] },
    note: `A diagram of one remodelling cycle on a trabecula. The phases follow one another in the textbook order and last in proportion to measured durations: resorption ${R.RESORB} days, reversal ${R.REVERSAL}, formation ${R.FORMATION_DRAWN} (measured ${R.FORMATION[0]} to ${R.FORMATION[1]}); activation (${A} days) is drawn. The pit's depth, the cells' looks and movements, and the dots (signals and acid, vastly too large) are drawn.`,
    scale: `After this the surface rests (quiescence) for ${R.QUIESCENCE[0]} to ${R.QUIESCENCE[1]} days before the spot is remodelled again; that is not played.`,
    phases: [
      { at: 0, name: 'Activation: RANKL calls the precursors', look: ['Osteocytes (sensors)', 'Osteoclast precursors'],
        text: 'Osteocytes sensing damage or disuse, and osteoblast-lineage cells, put out RANKL. On blood-borne precursors of the monocyte line it binds RANK and, with M-CSF, makes them fuse into an osteoclast. Parathyroid hormone works here, on osteoblasts, raising RANKL; oestrogen keeps RANKL low against its decoy, OPG.' },
      { at: tR, name: 'Resorption: acid and cathepsin K', look: ['Osteoclast', 'Ruffled border', 'Sealing zone'],
        text: `The osteoclast seals onto the surface with a ring of actin and integrins (the sealing zone) and pumps H⁺ through its ruffled border into the space it has closed off: the mineral dissolves, then cathepsin K digests the collagen. Calcium and phosphate pass to the blood. It digs a Howship\'s lacuna over about ${R.RESORB} days. Calcitonin acts directly on the osteoclast and halts it.` },
      { at: tV, name: 'Reversal: the cement line', look: ['Reversal cells', 'Cement line'],
        text: `The osteoclast detaches and moves on or dies by apoptosis. Reversal cells of the osteoblast line clean the floor and lay a thin cement line, the edge of the coming packet, and the signals that couple formation to resorption call the osteoblasts in. About ${R.REVERSAL} days.` },
      { at: tF, name: 'Formation: osteoid, then mineral', look: ['Osteoblasts', 'New bone (osteoid, then mineral)'],
        text: `Osteoblasts lay osteoid, which mineralises some days later, layer upon layer, refilling the pit; they also make OPG, which shields the new bone from resorption. This is the slow part: ${R.FORMATION[0]} to ${R.FORMATION[1]} days. A few osteoblasts are buried and become osteocytes.` },
      { at: d(A + R.RESORB + R.REVERSAL + R.FORMATION_DRAWN * 0.75), name: 'Balance, and what goes wrong', look: ['New bone (osteoid, then mineral)', 'Trabecula (old bone)'],
        text: 'The remaining osteoblasts flatten into lining cells and the spot rests. In a young adult the new packet replaces exactly what was removed. After the menopause, without oestrogen, more sites are activated and each refill falls a little short (the dashed line), so spongy bone thins: osteoporosis. Bisphosphonates and denosumab (an antibody against RANKL) slow resorption.' },
    ],
    tracks: [
      { kind: 'trace', title: `Depth of the pit (drawn)`, x: { label: 'Time', unit: 'days', min: 0, max: days }, y: { label: 'surface', unit: 'µm', min: -depth - 10, max: 5 },
        series: [{ name: 'Balanced', color: '#e0a458', values: series(0) }, { name: 'After the menopause (drawn)', color: '#7fc4ff', values: series(CY.SHORTFALL_DRAWN) }], marks: [{ y: 0, label: 'old surface' }], drawn: true },
      { kind: 'readout', items: [
        { label: 'Resorption', unit: 'days', text: String(R.RESORB) }, { label: 'Reversal', unit: 'days', text: `${Math.floor(R.REVERSAL)}–${Math.ceil(R.REVERSAL)}` },
        { label: 'Formation', unit: 'days', text: `${R.FORMATION[0]}–${R.FORMATION[1]}` }, { label: 'Unit travels', unit: 'µm/day', text: `${R.SPEED[0]}–${R.SPEED[1]}` },
      ], note: 'Measured values gathered by Calvo-Gallego et al. 2023 from Hazelwood 2001, Eriksen 1984 and 1990, Parfitt 2002 and Martin 2015.' },
      { kind: 'keys', part: 'Howship\'s lacuna (resorption pit)', pivot, keys: [...keysAlong(cavityScale), { at: 0, show: false }, { at: tR, show: true }, { at: 0.995, show: false }].sort((a, b) => a.at - b.at) },
      { kind: 'keys', part: 'Ruffled border', pivot, glow: 0.6, keys: [...keysAlong((t) => Math.max(0.002, t < tV ? deep(t) : 1), (t) => ({ color: [1, 0.4, 0.4] as Vec3, tint: t > tR && t < tV ? 0.5 : 0 })), ...shown(tR, tV)].sort((a, b) => a.at - b.at) },
      { kind: 'keys', part: 'Osteoclast', glow: 0.4, keys: [{ at: 0, show: false }, { at: tR * 0.8, show: true }, { at: tV, show: false }] },
      { kind: 'keys', part: 'Osteoclast nuclei', keys: [{ at: 0, show: false }, { at: tR * 0.8, show: true }, { at: tV, show: false }] },
      { kind: 'keys', part: 'Sealing zone', glow: 0.8, keys: [{ at: 0, show: false, color: [1, 1, 0.6], tint: 0 }, { at: tR, show: true, color: [1, 1, 0.6], tint: 0.8 }, { at: tV, show: false }] },
      { kind: 'keys', part: 'Osteoclast precursors', keys: [{ at: 0, show: true, pos: [0, 0, 0] }, { at: tR * 0.8, pos: [140, -40, 0] }, { at: tR * 0.85, show: false }] },
      { kind: 'keys', part: 'Reversal cells', keys: [{ at: 0, show: false }, { at: tV, show: true }, { at: tF + 0.02, show: false }] },
      { kind: 'keys', part: 'Cement line', glow: 0.5, keys: [{ at: 0, show: false }, { at: tV + (tF - tV) * 0.4, show: true, color: [1, 0.9, 0.5], tint: 0.7 }, { at: tF + 0.05, tint: 0 }] },
      { kind: 'keys', part: 'Osteoblasts', pivot, keys: [...keysAlong((t) => (t < tF ? 1 : Math.max(0.25, deep(t)))), ...shown(tF - 0.01, 2)].sort((a, b) => a.at - b.at) },
      { kind: 'keys', part: 'New bone (osteoid, then mineral)', keys: [{ at: 0, show: false, color: [1, 0.97, 0.85], tint: 0.8 }, { at: tF, show: true, color: [1, 0.97, 0.85], tint: 0.8 }, { at: 1, color: [1, 0.97, 0.85], tint: 0 }] },
      { kind: 'keys', part: 'New osteocytes', keys: [{ at: 0, show: false }, { at: d(A + R.RESORB + R.REVERSAL + R.FORMATION_DRAWN * 0.55), show: true }] },
      { kind: 'flow', name: 'RANKL from osteocytes and osteoblasts', paths: signal, count: 60, radius: 2.2, colors: [[1, 0.45, 0.3]], spread: 8, emit: [0, tR * 0.8], life: tR * 0.5 },
      { kind: 'flow', name: 'H⁺ (acid) through the ruffled border', paths: acid, count: 120, radius: 1.4, colors: [[1, 0.95, 0.4]], spread: 3, emit: [tR, tV - 0.01], life: 0.03 },
      { kind: 'flow', name: 'OPG (decoy for RANKL)', paths: opg, count: 50, radius: 2.2, colors: [[0.5, 0.85, 1]], spread: 8, emit: [tF, 0.9], life: 0.12 },
    ],
  };
}

export const scene: MicroScene = {
  key: 'remodel', title: 'Bone remodelling unit', view: [0.25, 0.5, 1], study: ['skeletal'], build: remodel, motion: cycle(), first: 'Osteoclast', wide: 3,
  names: ["Trabecula (old bone)", "Osteocytes (sensors)", "Capillaries", "Osteoclast precursors", "Osteoclast", "Osteoclast nuclei", "Ruffled border", "Sealing zone", "Howship's lacuna (resorption pit)", "Reversal cells", "Cement line", "Osteoblasts", "New bone (osteoid, then mineral)", "New osteocytes", "Compact bone round a remodelling unit", "Cutting cone (osteoclasts)", "Reversal zone", "Closing cone (osteoblasts)", "Osteoid seam"],
  of: (o) => o.tissue === 'bone',
  blurb: 'How bone is renewed: an osteoclast with its ruffled border and sealing zone digging a Howship\'s lacuna, osteoblasts refilling it, the RANKL–RANK–OPG signals, and a remodelling unit tunnelling through compact bone with its cutting and closing cones.',
};
