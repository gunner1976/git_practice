import * as THREE from 'three';
import { blob, rng, merge, stick, tube, V, type MicroPart, type MicroScene, type Motion, type Vec3, type Track } from './kit.ts';

/**
 * Haemostasis: how a hole in a small vessel is stopped. A cut-away of an arteriole, torn in the middle, with the
 * platelets that stick to the exposed collagen, the plug they make, and the fibrin that holds it. In micrometres, then
 * enlarged by one factor. The cells and the vessel are built to measured sizes; the molecules named in the captions
 * (von Willebrand factor, fibrinogen, fibrin, the clotting factors) are far smaller than the cells and are drawn as
 * strands and bridges hugely too thick, which the facts say plainly.
 */
const H = {
  /** metres of the scene per micrometre: 3000 times life size */
  U: 3e-3,
  /** the vessel: an arteriole, its lumen across. measured: "With a lumen averaging 30 micrometers or less in diameter, arterioles are critical in slowing down—or resisting—blood flow"; "The tunica media is restricted to one or two smooth muscle cell layers in thickness" (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels). An arteriole, not a venule, because vascular spasm is the response of a muscular vessel and von Willebrand factor is needed where the flow is fast, above about 1,000 per second (Bryckaert et al. 2015, as the vWF part says). The Blood scene's vessel is a 44 um venule */
  VESSEL: 30,
  /** the arteriole's wall. measured: endothelial cells "have an overall thickness of 0.2 to 0.5 µm, except at the area of the cell nucleus"; "Smooth muscle in feeding arterioles is arranged in 1 to 2 layers, which appear to wrap around the vascular circumference"; the adventitia holds fibroblasts and longitudinal collagen, with nerve endings about 5 µm out from the smooth muscle (Rahman, Siddik and Christensen, Anatomy, Arterioles, StatPearls, NBK555921). Drawn: the lining 0.5 um, each layer of muscle 2 um thick, the adventitia 1.5 um (no thickness for these was found in the sources opened) */
  LINING: 0.5, MUSCLE_LAYERS: 2, MUSCLE_LAYER_DRAWN: 2, ADVENTITIA_DRAWN: 1.5,
  /** platelet: across. measured: platelets are 2-4 um in diameter (OpenStax Anatomy and Physiology 2e, section 18.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-4-leukocytes-and-platelets) */
  PLATELET: 2.5,
  /** how many platelets in a microlitre of blood, and how long one lives. measured: "about 150,000 to 450,000 per microlitre" (OpenStax 18.4, as above); "their average lifespan in humans is about 10 days" (Paez Espinosa et al. 2012, Thrombosis 2012:173124; https://pmc.ncbi.nlm.nih.gov/articles/PMC3236360/) */
  PER_UL: [150000, 450000] as [number, number], LIFE_DAYS: 10,
  /** red blood cell: across, and thick at the rim, for the cells caught in the clot. measured: 7.5 to 8.7 um across, about 2.6 um at the rim (Diez-Silva et al. 2010, MRS Bull; https://pmc.ncbi.nlm.nih.gov/articles/PMC2998922/), as in the Blood scene */
  RBC: [7.8, 2.5] as [number, number],
  /** how long the vessel stays in spasm. measured: "This phenomenon typically lasts for up to 30 minutes, although it can last for hours" (OpenStax Anatomy and Physiology 2e, section 18.5; https://openstax.org/books/anatomy-and-physiology-2e/pages/18-5-hemostasis) */
  SPASM_MIN: 30,
  /** how long each arm of the cascade takes. measured: "The events in the extrinsic pathway are completed in a matter of seconds"; "The events in the intrinsic pathway are completed in a few minutes" (OpenStax 18.5, as above) */
  EXTRINSIC: 'seconds', INTRINSIC: 'a few minutes',
  /** the clotting test of each arm: the normal range of the activated partial thromboplastin time, seconds, and of the international normalized ratio of the prothrombin time. measured: "The normal range is between 25 s and 35 s" for the aPTT; "PT is commonly reported in seconds and expressed as the INR (normal value 0.9-1.2)"; the aPTT tests "the classic intrinsic and common pathways" and the PT "the integrity of the extrinsic and common coagulation pathways" (Thiruvenkatarajan et al. 2014, Indian J Anaesth 58:565; https://pmc.ncbi.nlm.nih.gov/articles/PMC4260302/) */
  APTT_S: [25, 35] as [number, number], INR: [0.9, 1.2] as [number, number],
  /** aspirin: how it works and how long for. measured: it "irreversibly inhibits COX-1 by acetylating serine 529", platelets cannot make new enzyme so "platelets lose their ability to aggregate until new platelets are formed, which is within 8 to 11 days in humans"; low dose is 75-81 mg (Paez Espinosa et al. 2012, as above) */
  ASPIRIN_DAYS: [8, 11] as [number, number], ASPIRIN_MG: [75, 81] as [number, number],
  /** how much of the vessel is drawn, and how thick the strands of von Willebrand factor and of fibrin are drawn, um. Drawn: a fibrin fibre is of the order of a hundred nanometres thick and a single von Willebrand factor multimer thinner still, so both are drawn far too thick to be seen at all */
  STRAND_DRAWN: 0.35, FIBRIN_DRAWN: 0.3,
  /** how many platelets are drawn in the plug, how many float free, and how many red cells are caught. Drawn: in life a plug of this size holds many more */
  PLUG_DRAWN: 6, FREE_DRAWN: 4, CAUGHT_DRAWN: 3,
};

/** the tear: the stretch of wall that is missing, in micrometres along the vessel */
const TEAR: [number, number] = [-9, 9];
/** THROMBIN_DRAWN: when, in the cascade's phase (0.56 to 0.72 of the motion), the first thrombin is shown going back onto the platelets, and the colour it is drawn in (and laid over the plug's platelets as they glow). The feedback is the caption's. measured, in part: in the amplification phase "numerous positive feedback loops are present that bind thrombin with platelets", and "Thrombin that is generated in the initiation phase further activates factor V and factor VIII" (Palta, Saroa and Palta 2014, Overview of the coagulation system, Indian J Anaesth 58:515, re-opened for this cue; https://pmc.ncbi.nlm.nih.gov/articles/PMC4260295/). That paper does not say thrombin activates factor XI; that is from Gailani and Broze 1991, Factor XI activation in a revised model of blood coagulation, Science 253:909. Only the platelets are drawn being reached: V, VIII and XI are molecules the scene does not draw. Its timing and colour are drawn */
const TB = { from: 0.6, to: 0.7, color: [1, 0.25, 0.7] as Vec3, tint: 0.9 };
const LEN = 84;

function haemostasis() {
  const { U } = H, rand = rng(29), VR = H.VESSEL / 2, pr = H.PLATELET / 2;
  // the far half of the vessel, in two pieces with the tear between them: the lining, then the media's smooth muscle cells
  // wrapped round it side by side in two continuous layers, then the adventitia outside
  const wallPiece = (x0: number, x1: number, r: number) => new THREE.CylinderGeometry(r, r, x1 - x0, 32, 2, true, Math.PI * 0.5, Math.PI).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, 0, 0);
  const media = H.MUSCLE_LAYERS * H.MUSCLE_LAYER_DRAWN, outer = VR + H.LINING + media + H.ADVENTITIA_DRAWN;
  const wall = merge([wallPiece(-LEN / 2, TEAR[0], outer), wallPiece(TEAR[1], LEN / 2, outer)]);
  const lining = merge([wallPiece(-LEN / 2, TEAR[0], VR), wallPiece(TEAR[1], LEN / 2, VR)]);
  const rings: THREE.BufferGeometry[] = [], mr = H.MUSCLE_LAYER_DRAWN / 2;
  for (let layer = 0; layer < H.MUSCLE_LAYERS; layer++) for (let x = -LEN / 2 + mr; x < LEN / 2 - mr / 2; x += 2 * mr) {
    if (x > TEAR[0] - mr && x < TEAR[1] + mr) continue;
    rings.push(new THREE.TorusGeometry(VR + H.LINING + mr * (1 + 2 * layer), mr * 0.98, 5, 20, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2).translate(x + layer * mr, 0, 0));
  }
  // the collagen under the lining, laid bare in the tear: wavy fibres across the gap, a little outside the lumen
  const collagen: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (1.08 + 0.12 * k), pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) { const x = TEAR[0] - 4 + ((TEAR[1] - TEAR[0] + 8) * i) / 8, w = Math.sin(i * 1.7 + k) * 0.8; pts.push(V(x, (VR + 0.9 + w) * Math.cos(a), (VR + 0.9 + w) * Math.sin(a))); }
    collagen.push(tube(pts, 0.55, 6, 3));
  }
  // tissue factor: on the cells outside the torn wall
  const tf: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) { const a = Math.PI * (1 + rand()), r = outer + 0.6 + rand() * 2, x = TEAR[0] - 6 + rand() * (TEAR[1] - TEAR[0] + 12); tf.push(blob(0.5, 0.5, 0.5, x, r * Math.cos(a), r * Math.sin(a), 8)); }
  // von Willebrand factor: long strands unrolled from the collagen into the lumen
  const vwf: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const a = Math.PI * (1.12 + 0.16 * k), pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6, x = TEAR[0] - 1 + 14 * t + Math.sin(i * 2 + k) * 1.2, rad = (VR + 0.6) * (1 - 0.55 * t); pts.push(V(x, rad * Math.cos(a) + Math.sin(i + k) * 0.8, rad * Math.sin(a))); }
    vwf.push(tube(pts, H.STRAND_DRAWN, 5, 3));
  }
  // the platelets: discs floating free in the lumen, and spread, spiky ones stuck over the tear
  const discs: THREE.BufferGeometry[] = [], spread: THREE.BufferGeometry[] = [], bridges: THREE.BufferGeometry[] = [], plugAt: THREE.Vector3[] = [];
  for (let k = 0; k < H.FREE_DRAWN; k++) {
    const p = V(-LEN / 2 + 6 + k * 9, (rand() - 0.5) * VR, -VR * (0.2 + 0.5 * rand()));
    discs.push(blob(pr, H.PLATELET * 0.18, pr, 0, 0, 0, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize())).translate(p.x, p.y, p.z));
  }
  for (let k = 0; k < H.PLUG_DRAWN; k++) {
    const a = Math.PI * (1.05 + 0.18 * (k % 3)), ring = k < 3 ? VR - 0.6 : VR - 3.4, x = TEAR[0] + 2 + (k % 3) * 6 + (k < 3 ? 0 : 3);
    const c = V(x, ring * Math.cos(a), ring * Math.sin(a));
    plugAt.push(c);
    spread.push(blob(pr * 1.25, pr * 0.5, pr * 1.25, c.x, c.y, c.z, 10));
    for (let j = 0; j < 7; j++) { const b = (j / 7) * 2 * Math.PI, tip = c.clone().add(V(Math.cos(b) * pr * 2.1, 0.2, Math.sin(b) * pr * 2.1)); spread.push(stick(c, tip, 0.18, 5)); }
  }
  for (let i = 0; i < plugAt.length; i++) for (let j = i + 1; j < plugAt.length; j++) { const d = plugAt[i].distanceTo(plugAt[j]); if (d < pr * 6) bridges.push(stick(plugAt[i], plugAt[j], 0.22, 5)); }
  // the fibrin mesh over the plug, and red cells caught in it
  const mesh: THREE.BufferGeometry[] = [], knots: THREE.Vector3[] = [];
  for (let k = 0; k < 16; k++) { const a = Math.PI * (1 + rand()), r = VR * (0.35 + 0.6 * rand()); knots.push(V(TEAR[0] - 2 + rand() * (TEAR[1] - TEAR[0] + 4), r * Math.cos(a), r * Math.sin(a))); }
  for (let i = 0; i < knots.length; i++) { const near = knots.map((p, j) => [p.distanceTo(knots[i]), j] as [number, number]).sort((p, q) => p[0] - q[0]).slice(1, 4); for (const [, j] of near) if (j > i) mesh.push(stick(knots[i], knots[j], H.FIBRIN_DRAWN, 5)); }
  const rr = H.RBC[0] / 2, prof: THREE.Vector2[] = [];
  for (let k = 0; k <= 10; k++) { const x = (k / 10) * rr, t = x / rr, h = (H.RBC[1] / 2) * (0.42 + 0.58 * Math.sin(Math.min(1, t * 1.25) * Math.PI / 2) ** 2) * Math.sqrt(Math.max(0, 1 - t ** 6)); prof.push(new THREE.Vector2(Math.max(1e-3, x), h)); }
  for (let k = 10; k >= 0; k--) prof.push(new THREE.Vector2(prof[k].x, -prof[k].y));
  const rbc = new THREE.LatheGeometry(prof, 14), caught: THREE.BufferGeometry[] = [];
  for (let k = 0; k < H.CAUGHT_DRAWN; k++) { const a = Math.PI * (1.2 + 0.25 * k), r = VR * 0.45; caught.push(rbc.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize())).translate(TEAR[0] + 3 + k * 5, r * Math.cos(a), r * Math.sin(a))); }

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const um = (v: number) => `${v} µm`;
  const parts: MicroPart[] = [
    { id: 'micro-hs-wall', name: 'Vessel wall', kind: `an arteriole, lumen ${um(H.VESSEL)} across, torn`, cls: 'artery', color: [0.62, 0.3, 0.3], geometry: fin(wall), open: true, label: at(V(-LEN * 0.35, VR * 0.7, -VR * 0.8)),
      clue: 'The tube that has been torn: a small artery that leads on to capillaries, its wall mostly muscle. Half of it is drawn, cut away lengthwise, with a gap in the middle where it is open to the tissue.',
      description: `An arteriole, its lumen ${H.VESSEL} µm across (arterioles average 30 µm or less: OpenStax 20.1), with a stretch of its wall missing: the injury. Its wall has the three coats of every artery, thinned: the endothelium (${H.LINING} µm or less), a media of ${H.MUSCLE_LAYERS} layers of smooth muscle cells wrapped round the lumen, and an adventitia of collagen and fibroblasts, drawn here as the outer skin. Half the vessel is drawn so that the inside can be seen. An arteriole is drawn because two steps of haemostasis show best in it: the muscle's spasm, and platelets caught by von Willebrand factor in fast flow. Everything that follows happens at the edge of this hole, where blood meets what normally lies under the lining.` },
    { id: 'micro-hs-muscle', name: 'Smooth muscle (tunica media)', kind: `${H.MUSCLE_LAYERS} layers · spasm lasts up to ${H.SPASM_MIN} minutes`, cls: 'muscle', color: [0.55, 0.2, 0.25], geometry: fin(merge(rings)), label: at(V(-LEN * 0.25, VR + 3.4, -1)),
      clue: 'One or two layers of contractile cells wrapped round the lumen. Their sudden, hard contraction is the first answer to an injury: it narrows the vessel and cuts the flow at once.',
      description: `The media of the arteriole: ${H.MUSCLE_LAYERS} layers of smooth muscle cells wrapped round its circumference (Rahman et al., StatPearls), drawn as rings side by side, each layer ${H.MUSCLE_LAYER_DRAWN} µm thick (drawn). Arterioles are where the body's vascular resistance is set, by this muscle's tone. Vascular spasm is the first of the three steps of haemostasis: the muscle contracts hard, narrowing the vessel and slowing the loss of blood. It is set off by endothelins released by the damaged lining, by pain endings, and by thromboxane A₂ from the platelets themselves, and lasts up to about ${H.SPASM_MIN} minutes, sometimes hours (OpenStax 18.5; Palta et al. 2014, Indian J Anaesth 58:515). The wall of a venule has only "a thin middle layer with a few muscle cells" (OpenStax 20.1), which is why the spasm is drawn on an arteriole.` },
    { id: 'micro-hs-lining', name: 'Endothelium (the lining)', kind: `one layer of flat cells, ${H.LINING} µm or thinner`, cls: 'artery', color: [0.5, 0.33, 0.5], geometry: fin(lining), open: true, label: at(V(LEN * 0.3, VR * 0.5, -VR * 0.7)),
      clue: 'While it is whole, nothing clots on it: it releases nitric oxide and prostacyclin, carries heparin-like sugars, and hides what lies beneath. The clotting story begins where it is broken.',
      description: 'The single layer of flat cells that lines every vessel. An intact endothelium is actively anti-thrombotic: it releases prostacyclin and nitric oxide (which keep platelets apart and vessels open), carries heparan sulphate that switches on antithrombin, and separates the blood from the collagen and tissue factor beneath. Haemostasis starts because that barrier is broken, which is also why a clot inside an intact vessel (thrombosis) needs some other trigger: stasis, damage to the lining, or a tendency of the blood to clot (Virchow\'s triad).' },
    { id: 'micro-hs-collagen', name: 'Exposed collagen (subendothelium)', kind: 'what platelets stick to', cls: 'fascia', color: [0.72, 0.6, 0.38], geometry: fin(merge(collagen)), label: at(V(TEAR[0] - 2, -(VR + 2), 1)),
      clue: 'The fibres under the lining. Blood never meets them while the vessel is whole; when it does, platelets stick to them and are switched on.',
      description: 'Collagen of the subendothelial connective tissue. Platelets bind it both directly (through glycoprotein VI and integrin α2β1) and through von Willebrand factor, and binding activates them. Its exposure is the signal that a vessel is open.' },
    { id: 'micro-hs-vwf', name: 'Von Willebrand factor', kind: 'the bridge to glycoprotein Ib', cls: 'nerve', color: [0.85, 0.78, 0.45], geometry: fin(merge(vwf)), label: at(V(TEAR[0] + 6, -(VR * 0.8), 2)),
      clue: 'A long plasma protein that unrolls in fast flow and ties the platelet\'s receptor to the bared collagen. Without it platelets cannot hold on where the blood runs quickly.',
      description: 'Von Willebrand factor, a very large multimeric plasma glycoprotein made by endothelial cells and platelets. Where blood flows fast (shear above about 1,000 per second, in arterioles and arteries) it is indispensable: it unrolls on the exposed collagen and acts as a bridge: collagen at one end, the platelet receptor glycoprotein Ib at the other, so the platelet is caught and held (Palta et al. 2014). It also carries factor VIII in the plasma and protects it from breakdown, which is why von Willebrand disease — the commonest inherited bleeding disorder — can also lower factor VIII. Lack of glycoprotein Ib itself is Bernard-Soulier syndrome. The strands are drawn hugely too thick.' },
    { id: 'micro-hs-resting', name: 'Platelets (resting discs)', kind: `${um(H.PLATELET)} across · ${(H.PER_UL[0] / 1000).toFixed(0)}–${(H.PER_UL[1] / 1000).toFixed(0)} thousand per µL`, cls: 'organ', color: [0.85, 0.78, 0.55], geometry: fin(merge(discs)), label: at(V(-LEN / 2 + 6, 2, -VR * 0.6)),
      clue: 'Flat, smooth, nucleus-free fragments of a giant marrow cell. They circulate for about ten days and touch nothing while the lining is whole.',
      description: `Platelets: fragments pinched off megakaryocytes in the marrow, without a nucleus, ${H.PLATELET} µm across and ${H.PER_UL[0].toLocaleString()} to ${H.PER_UL[1].toLocaleString()} per microlitre, living about ${H.LIFE_DAYS} days. Because they have no nucleus they cannot replace a protein that is destroyed — the reason aspirin's effect lasts the platelet's whole life. At rest they are smooth discs and do not stick.` },
    { id: 'micro-hs-plug', name: 'Activated platelets (the plug)', kind: 'spread, spiky, sticky', cls: 'organ', color: [0.9, 0.6, 0.35], geometry: fin(merge(spread)), label: at(V(TEAR[0] + 2, -(VR - 0.6) * 0.9, VR * 0.4)),
      clue: 'The same fragments after they have stuck: they throw out spikes, spread over the gap, empty their granules and pull their neighbours in. Together they are the temporary seal.',
      description: 'Activated platelets. Adhesion changes their shape (pseudopods, spreading), empties their granules (ADP, serotonin, calcium, fibrinogen, von Willebrand factor, growth factors) and makes them produce thromboxane A₂ from arachidonate by cyclooxygenase-1. ADP (on P2Y₁₂) and thromboxane A₂ recruit and activate more platelets: a positive feedback that builds the plug. They also flip phosphatidylserine to the outer face of the membrane, which gives the clotting factors a negatively charged surface to assemble on with calcium — this is where the cascade actually runs in life (Paez Espinosa et al. 2012; Palta et al. 2014).' },
    { id: 'micro-hs-bridges', name: 'Fibrinogen bridges (GPIIb/IIIa)', kind: 'platelet to platelet', cls: 'ligament', color: [0.95, 0.85, 0.6], geometry: fin(merge(bridges)), label: at(plugAt[0].clone().lerp(plugAt[1], 0.5).add(V(0, 1.4, 0))),
      clue: 'Activation turns a receptor on the platelet surface into a gripping form; a plasma protein with two ends then links one platelet to the next. Blocking this receptor blocks all aggregation, whatever set it off.',
      description: 'Aggregation: ADP and thrombin change the shape of integrin αIIbβ3 (glycoprotein IIb/IIIa), the platelet\'s commonest surface receptor, so that it binds fibrinogen. Fibrinogen has binding sites at both ends and so ties platelet to platelet. Every pathway of activation ends here, which is why GPIIb/IIIa blockers (abciximab, tirofiban) stop aggregation completely, and why the inherited lack of the receptor — Glanzmann thrombasthenia — causes bleeding although the platelet count is normal (Palta et al. 2014).' },
    { id: 'micro-hs-fibrin', name: 'Fibrin mesh', kind: 'cross-linked by factor XIIIa', cls: 'fascia', color: [0.82, 0.8, 0.86], geometry: fin(merge(mesh)), label: at(V(TEAR[1] - 2, VR * 0.6, VR * 0.4)),
      clue: 'The net that turns a temporary plug into a clot: thrombin cuts a soluble plasma protein, the pieces polymerize into threads, and one more factor welds the threads together.',
      description: 'Fibrin. Thrombin (factor IIa) clips fibrinopeptides off fibrinogen (factor I), and the monomers polymerize into a mesh that traps platelets and blood cells: the clot. Thrombin also activates factor XIII, which covalently cross-links the strands to each other, so the clot resists both pulling and plasmin. Platelet actin and myosin then contract and pull the edges of the wound together (clot retraction), squeezing out serum — plasma without its clotting factors (OpenStax 18.5; Palta et al. 2014). The fibres are drawn far too thick.' },
    { id: 'micro-hs-tf', name: 'Tissue factor (factor III)', kind: 'starts the extrinsic arm', cls: 'endocrine', color: [0.4, 0.75, 0.65], geometry: fin(merge(tf)), label: at(V(TEAR[1] + 3, -(VR + 4), 1)),
      clue: 'A protein on the cells outside the vessel, never normally in contact with blood. The moment plasma reaches it, clotting begins — in seconds.',
      description: `Tissue factor (thromboplastin, factor III): a membrane protein of the cells around the vessel and of damaged cells, which binds factor VII and turns it into VIIa. That complex, with calcium, activates factor X — and also factor IX, which is why the two classical arms are not really separate. The extrinsic (tissue factor) arm is the quick one, finished in ${H.EXTRINSIC}; the intrinsic (contact) arm, XII → XI → IX, with VIII as cofactor, takes ${H.INTRINSIC} and mainly amplifies what tissue factor started (OpenStax 18.5; Thiruvenkatarajan et al. 2014).` },
    { id: 'micro-hs-trapped', name: 'Red cells caught in the clot', kind: `${um(H.RBC[0])} across`, cls: 'artery', color: [0.68, 0.1, 0.08], geometry: fin(merge(caught)), label: at(V(TEAR[0] + 3, VR * 0.45 + 2, 2)),
      clue: 'They take no active part: the net simply catches them, which is what makes the clot red.',
      description: 'Red cells caught in the fibrin. They play no part in making the clot, but in a clot formed in still blood they are most of its bulk and all of its colour (such a clot, as in a vein, is red; one formed in fast arterial flow, as here, is mostly platelets and fibrin, and looks pale: few red cells are drawn in it).' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString()} times life size in every direction. The vessel is an arteriole with a lumen ${H.VESSEL} µm across (OpenStax: 30 µm or less on average), a platelet ${H.PLATELET} µm, a red cell ${H.RBC[0]} µm. The lining's thickness and the number of muscle layers are sourced (StatPearls, Anatomy, Arterioles); the thickness of each muscle layer and of the adventitia is drawn.`,
    `Off scale, said plainly: von Willebrand factor, fibrinogen and fibrin are molecules, tens of nanometres long, far thinner than anything that can be drawn beside a cell. The strands here are ${H.STRAND_DRAWN} and ${H.FIBRIN_DRAWN} µm thick — hundreds of times too thick — and how many there are, and where each runs, is drawn. The clotting factors themselves are not drawn at all: they are named in the captions.`,
    `Not in proportion: ${H.PLUG_DRAWN} platelets are drawn in the plug and ${H.FREE_DRAWN} floating free, where a plug over a hole this size holds many more; the spikes of an activated platelet are drawn as plain rods.`,
    `Half the vessel is drawn, cut away lengthwise, and the missing stretch of wall (${TEAR[1] - TEAR[0]} µm) is the injury.`,
  ];
  return { parts, facts };
}

/**
 * The three steps of haemostasis and what follows them, as a sequence: spasm, the platelet plug, the cascade and
 * fibrin, cross-linking, then fibrinolysis. A diagram: the steps run over times from seconds to days, so the order and
 * what causes what are right and the timing is not to scale.
 */
function clotting(): Motion {
  const VR = H.VESSEL / 2;
  const plug = [[TEAR[0] - 6, -VR - 6, -6], [TEAR[1] + 6, VR + 6, VR + 6]] as [Vec3, Vec3];
  const tracks = (): Track[] => {
    const narrow = [1, 0.55, 0.3, 0.3, 0.3, 0.3, 0.35, 0.5, 0.6, 0.65].map((v) => v - 1);
    const out: Track[] = [
      // the spasm: the wall and its muscle draw in, then slowly let go
      { kind: 'deform', part: 'Vessel wall', mode: 'radial', about: 'axis', origin: [-LEN / 2, 0, 0], axis: [1, 0, 0], length: LEN, curve: narrow, amount: 0.16 },
      { kind: 'deform', part: 'Smooth muscle (tunica media)', mode: 'radial', about: 'axis', origin: [-LEN / 2, 0, 0], axis: [1, 0, 0], length: LEN, curve: narrow, amount: 0.16 },
      // what appears, in order: the bridge, the plug, the bridges between platelets, the fibrin
      { kind: 'keys', part: 'Von Willebrand factor', keys: [{ at: 0, show: false }, { at: 0.14, show: true, ease: 'step' }] },
      // thrombin's positive feedback, in the cascade's phase: the plug's platelets glow as the first thrombin reaches them (THROMBIN_DRAWN)
      { kind: 'keys', part: 'Activated platelets (the plug)', glow: 1, keys: [{ at: 0, show: false }, { at: 0.2, show: true, ease: 'step' }, { at: TB.from, color: TB.color, tint: 0 }, { at: TB.from + 0.03, color: TB.color, tint: TB.tint }, { at: TB.to, color: TB.color, tint: TB.tint }, { at: TB.to + 0.03, color: TB.color, tint: 0 }] },
      { kind: 'keys', part: 'Fibrinogen bridges (GPIIb/IIIa)', keys: [{ at: 0, show: false }, { at: 0.42, show: true, ease: 'step' }] },
      { kind: 'keys', part: 'Red cells caught in the clot', keys: [{ at: 0, show: false }, { at: 0.56, show: true, ease: 'step' }] },
      // the fibrin: laid down, then pulled tighter as the platelets contract, then broken up by plasmin
      { kind: 'keys', part: 'Fibrin mesh', pivot: [0, 0, VR * 0.5], keys: [{ at: 0, show: false }, { at: 0.56, show: true, scale: 1, ease: 'step' }, { at: 0.72, scale: 1 }, { at: 0.82, scale: 0.86 }, { at: 0.88, scale: 0.86, tint: 0 }, { at: 1, scale: 0.8, color: [0.5, 0.5, 0.6], tint: 0.9 }] },
      // the free platelets are drawn being recruited towards the plug
      { kind: 'keys', part: 'Platelets (resting discs)', keys: [{ at: 0, pos: [0, 0, 0] }, { at: 0.26, pos: [0, 0, 0] }, { at: 0.46, pos: [18, 0, 6] }, { at: 1, pos: [22, 0, 8] }] },
      // ADP and thromboxane going out from the plug, and plasmin coming in at the end
      { kind: 'flow', name: 'ADP and thromboxane A₂ from the granules', paths: [[[TEAR[0] + 4, -VR * 0.6, 2], [TEAR[0] - 6, -VR * 0.2, 6], [-24, 0, 8]], [[TEAR[1] - 2, -VR * 0.6, 2], [TEAR[1] + 8, 0, 6], [26, 4, 8]]], count: 26, radius: 0.5, colors: [[1, 0.75, 0.3]], emit: [0.26, 0.5], life: 0.12, spread: 1.6 },
      // thrombin going back from where it is made (the tissue-factor side of the tear) onto the plug and the platelets coming in
      { kind: 'flow', name: 'Thrombin, fed back (positive feedback)', paths: [
        [[TEAR[0] + 1, -VR - 3, 1], [TEAR[0] + 2, -VR * 0.75, 3], [TEAR[0] - 8, -VR * 0.35, 6], [-22, -1, 8]],
        [[TEAR[1] - 1, -VR - 3, 1], [TEAR[1] - 2, -VR * 0.75, 3], [TEAR[1] + 8, -VR * 0.35, 6], [24, 2, 8]],
        [[0, -VR - 3, 1], [0, -VR * 0.8, 2.5], [2, -VR * 0.6, VR * 0.4]],
      ], count: 30, radius: 0.8, colors: [TB.color], emit: [TB.from, TB.to - 0.04], life: 0.05, spread: 1.4 },
      { kind: 'flow', name: 'Plasmin', paths: [[[-30, VR * 0.5, 10], [-10, VR * 0.4, 6], [TEAR[0] + 6, VR * 0.3, 3]]], count: 10, radius: 0.55, colors: [[0.55, 0.85, 0.95]], emit: [0.86, 0.98], life: 0.12, spread: 2 },
      { kind: 'readout', items: [
        { label: 'Platelets', unit: 'thousand/µL', text: `${H.PER_UL[0] / 1000}–${H.PER_UL[1] / 1000}` },
        { label: 'aPTT (intrinsic and common)', unit: 's', text: `${H.APTT_S[0]}–${H.APTT_S[1]}` },
        { label: 'PT as INR (extrinsic and common)', unit: '', text: `${H.INR[0]}–${H.INR[1]}` },
        { label: 'Vessel spasm', unit: 'min', text: `up to ${H.SPASM_MIN}` },
        { label: 'Aspirin: platelets affected for', unit: 'days', text: `${H.ASPIRIN_DAYS[0]}–${H.ASPIRIN_DAYS[1]}` },
      ], note: 'Published values, not computed here: the platelet count from OpenStax 18.4; the aPTT range and the INR from Thiruvenkatarajan et al. 2014; the spasm from OpenStax 18.5; the length of aspirin\'s effect from Paez Espinosa et al. 2012.' },
    ];
    return out;
  };
  return {
    kind: 'schematic', seconds: 7 * 86400, shown: 40, loop: false, span: 'From the tear to the clot being cleared away', uneven: true,
    units: { per: H.U, origin: [0, 1.2, 0] },
    note: 'A diagram of the sequence, drawn on a vessel and cells built to measured sizes. Nothing here is filmed or computed: the spasm, the movement of the platelets, the strands and the mesh are drawn, and the molecules named in the captions are far too small to show beside the cells. Every time and every range shown is a published one (OpenStax 18.5; Palta et al. 2014; Thiruvenkatarajan et al. 2014; Paez Espinosa et al. 2012).',
    scale: `The steps are shown at equal length and are nothing like equal in life: spasm begins at once and lasts up to ${H.SPASM_MIN} minutes; platelets stick and the plug forms within seconds to minutes; the extrinsic arm of the cascade is finished in ${H.EXTRINSIC} and the intrinsic arm in ${H.INTRINSIC}; cross-linking and retraction take minutes to hours; and the clot is dissolved over days as the vessel heals.`,
    phases: [
      { at: 0, name: 'Vessel spasm', look: ['Smooth muscle (tunica media)', 'Vessel wall'], frame: [[-LEN / 2, -VR - 8, -VR - 8], [LEN / 2, VR + 8, VR + 8]],
        text: `The torn arteriole's smooth muscle contracts hard and narrows it, which slows the bleeding at once: the first of the three steps, and one that only a vessel with a muscular wall can make. Endothelins from the damaged lining, signals from pain endings and thromboxane A₂ from the platelets keep it going for up to about ${H.SPASM_MIN} minutes.` },
      { at: 0.14, name: 'Platelet adhesion: von Willebrand factor and GPIb', look: ['Exposed collagen (subendothelium)', 'Von Willebrand factor'], frame: plug,
        text: 'Blood now touches the collagen under the lining. Von Willebrand factor unrolls on it in the fast flow and holds platelets by their glycoprotein Ib receptor, while the platelets also grip the collagen directly. This is adhesion: the platelets stop and stick, and that is enough to switch them on.' },
      { at: 0.26, name: 'Activation: shape change and the granules', look: ['Activated platelets (the plug)', 'Platelets (resting discs)'], frame: plug,
        text: 'A stuck platelet spreads, throws out spikes and empties its granules: ADP, serotonin, calcium and more von Willebrand factor and fibrinogen. It makes thromboxane A₂ from arachidonate by cyclooxygenase-1. ADP and thromboxane A₂ bring in and activate the platelets flowing past — the step aspirin and clopidogrel block — and phosphatidylserine flips to the outer face of the membrane, giving the clotting factors a surface to work on.' },
      { at: 0.42, name: 'Aggregation: GPIIb/IIIa and fibrinogen', look: ['Fibrinogen bridges (GPIIb/IIIa)', 'Activated platelets (the plug)'], frame: plug,
        text: 'Activation makes the receptor GPIIb/IIIa (integrin αIIbβ3) able to bind fibrinogen, and fibrinogen, with a site at each end, ties platelet to platelet. The platelets pile into a plug that seals a small hole within minutes. Every route to aggregation passes through this receptor, so blocking it stops them all.' },
      { at: 0.56, name: 'The cascade: tissue factor to thrombin to fibrin', look: ['Tissue factor (factor III)', 'Fibrin mesh'], frame: plug,
        text: `Meanwhile the cascade runs. Tissue factor outside the vessel binds factor VII: VIIa with calcium activates factor X — the extrinsic arm, finished in ${H.EXTRINSIC} — and also factor IX, so the arms are joined from the start. The intrinsic arm (XII → XI → IX, with VIII as cofactor) takes ${H.INTRINSIC} and amplifies it. In the body it is set going less by XII (people who lack factor XII do not bleed, though their aPTT is long) than by the first traces of thrombin, which activate XI, the cofactors V and VIII, and more platelets: a positive feedback that multiplies the thrombin made (the pink dots, drawn: thrombin going back onto the plug, whose platelets glow as it reaches them). Both reach factor X; Xa with V, calcium and the platelet surface makes prothrombin (II) into thrombin, and thrombin cuts fibrinogen (I) into fibrin. Factors II, VII, IX and X need vitamin K: the liver puts an extra carboxyl group on their glutamates so they can bind calcium. The arms are what the two laboratory tests measure: the PT (as INR) the extrinsic and common arms, the aPTT (${H.APTT_S[0]}–${H.APTT_S[1]} s) the intrinsic and common ones.` },
      { at: 0.72, name: 'Cross-linking and retraction', look: ['Fibrin mesh', 'Red cells caught in the clot'], frame: plug,
        text: 'Thrombin also activates factor XIII, which welds the fibrin strands to one another: a clot that is stable, resists plasmin better and can take a pull. Actin and myosin in the trapped platelets then contract, drawing the edges of the wound together and squeezing out serum — plasma with its clotting factors used up. Thrombin at the same time limits itself: bound to thrombomodulin on healthy endothelium it switches on protein C, which with protein S destroys factors Va and VIIIa.' },
      { at: 0.86, name: 'Fibrinolysis, and the drugs', look: ['Fibrin mesh'], frame: plug,
        text: `As the wall heals the clot is taken away: tissue plasminogen activator from the endothelium turns plasminogen, caught in the mesh as it formed, into plasmin, which cuts fibrin into fragments (fibrin degradation products, which a laboratory can measure). Antithrombin inactivates thrombin and factor Xa all along, and heparin works by accelerating it; warfarin blocks vitamin K epoxide reductase, so factors II, VII, IX and X, and the anticoagulant proteins C and S, are made without working calcium-binding sites; it is followed by the prothrombin time, reported as the INR; aspirin acetylates cyclooxygenase-1 irreversibly, and because a platelet has no nucleus it cannot make new enzyme — one dose of ${H.ASPIRIN_MG[0]} to ${H.ASPIRIN_MG[1]} mg quiets its platelets for ${H.ASPIRIN_DAYS[0]} to ${H.ASPIRIN_DAYS[1]} days, until new ones are made.` },
    ],
    tracks,
  };
}

export const scene: MicroScene = {
  key: 'haemostasis', title: 'Haemostasis: stopping a bleed', view: [0.15, 0.45, 1], study: ['circulatory'], build: haemostasis, motion: clotting(),
  names: ["Vessel wall", "Smooth muscle (tunica media)", "Endothelium (the lining)", "Exposed collagen (subendothelium)", "Von Willebrand factor", "Platelets (resting discs)", "Activated platelets (the plug)", "Fibrinogen bridges (GPIIb/IIIa)", "Fibrin mesh", "Tissue factor (factor III)", "Red cells caught in the clot"],
  of: () => false,
  blurb: 'A torn arteriole and the three steps that stop it: spasm, platelets sticking to the bared collagen through von Willebrand factor and piling into a plug, and the cascade that lays a cross-linked fibrin mesh over it — with the tests and the drugs that act at each step.',
};
