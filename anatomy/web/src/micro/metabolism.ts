import * as THREE from 'three';
import { blob, merge, V, tube, stick, box, type MicroPart, type MicroScene } from './kit.ts';

/**
 * Glycolysis and the citric acid cycle, drawn as the carbon skeletons of their main intermediates. In nanometres,
 * then enlarged by one factor. "reference": the usual value of chemistry texts (see MEASUREMENTS.md for which were
 * checked against a source). The molecules are to scale; where they are set, and the tracks between them, are a diagram.
 */
const G = {
  /** metres of the scene per nanometre: 60 million times life size */
  U: 0.06,
  /** a carbon-carbon single bond. measured: 154 pm (0.154 nm); ethane 153.5 pm (Wikipedia, Bond length; Wikipedia, Carbon–carbon bond; https://en.wikipedia.org/wiki/Bond_length) */
  BOND: 0.154,
  /** the angle between bonds at a carbon with four single bonds. measured: arccos(-1/3) = 109.4712...° ≈ 109.5° (Wikipedia, Tetrahedral molecular geometry; https://en.wikipedia.org/wiki/Tetrahedral_molecular_geometry) */
  ANGLE: 109.5,
  /** carbon to oxygen in carbon dioxide. measured: 116.3 pm (0.1163 nm) (Wikipedia, Carbon dioxide; https://en.wikipedia.org/wiki/Carbon_dioxide) */
  CO: 0.116,
  /** the ball each carbon atom is drawn as (smaller than the atom, so that the bonds can be seen) */
  ATOM_DRAWN: 0.06,
  /** the ball each phosphate group (one phosphorus and four oxygens) is drawn as */
  PHOSPHATE_DRAWN: 0.11,
  /** the lump coenzyme A is drawn as: a marker, not its shape */
  COA_DRAWN: 0.2,
  /** the radius of the ring the cycle is laid out on: a diagram, not a distance in the cell */
  RING_DRAWN: 1.0,
};

function metabolism() {
  const { U } = G, half = (G.ANGLE / 2) * Math.PI / 180, dx = G.BOND * Math.sin(half), dy = G.BOND * Math.cos(half), r = G.ATOM_DRAWN;
  const phos: THREE.BufferGeometry[] = [];
  /** a chain of n carbons centred on (x, y), with an optional branch on carbon `b`, and phosphates on the ends named */
  const chain = (n: number, x: number, y: number, o: { branch?: number; p?: ('a' | 'b')[] } = {}) => {
    const pts: THREE.Vector3[] = [], g: THREE.BufferGeometry[] = [], x0 = x - ((n - 1) * dx) / 2;
    for (let k = 0; k < n; k++) pts.push(V(x0 + k * dx, y + (k % 2 ? dy / 2 : -dy / 2), 0));
    if (o.branch !== undefined) { const c = pts[o.branch], q = V(c.x, c.y + (o.branch % 2 ? 1 : -1) * G.BOND, 0); g.push(stick(c, q, 0.02, 6), blob(r, r, r, q.x, q.y, q.z, 10)); }
    for (let k = 0; k < n; k++) { g.push(blob(r, r, r, pts[k].x, pts[k].y, 0, 10)); if (k) g.push(stick(pts[k - 1], pts[k], 0.02, 6)); }
    for (const e of o.p ?? []) { const c = e === 'a' ? pts[0] : pts[n - 1], q = V(c.x + (e === 'a' ? -1 : 1) * 0.24, c.y, 0); phos.push(blob(G.PHOSPHATE_DRAWN, G.PHOSPHATE_DRAWN, G.PHOSPHATE_DRAWN, q.x, q.y, 0, 12), stick(c, q, 0.02, 6)); }
    return merge(g);
  };
  const arrow = (pts: THREE.Vector3[]) => { const a = pts[pts.length - 2], b = pts[pts.length - 1], d = b.clone().sub(a).normalize(); return merge([tube(pts, 0.016, 6, 6), stick(b, b.clone().add(d.multiplyScalar(0.14)), 0.05, 8, true, 0.001)]); };
  // glycolysis, down from the top: one six-carbon sugar becomes two three-carbon acids
  const gx = 0, yG = 3.3, yF = 2.72, y3 = 2.1, yP = 1.45, glucose = chain(6, gx, yG), fbp = chain(6, gx, yF, { p: ['a', 'b'] });
  const g3p = merge([chain(3, gx - 0.5, y3, { p: ['a'] }), chain(3, gx + 0.5, y3, { p: ['b'] })]);
  const pyr = merge([chain(3, gx - 0.5, yP), chain(3, gx + 0.5, yP)]);
  const glyTrack = merge([arrow([V(gx, yG - 0.16), V(gx, yF + 0.26)]), arrow([V(gx - 0.2, yF - 0.16), V(gx - 0.42, y3 + 0.24)]), arrow([V(gx + 0.2, yF - 0.16), V(gx + 0.42, y3 + 0.24)]), arrow([V(gx - 0.5, y3 - 0.16), V(gx - 0.5, yP + 0.26)]), arrow([V(gx + 0.5, y3 - 0.16), V(gx + 0.5, yP + 0.26)])]);
  // the link: pyruvate loses a carbon and is joined to coenzyme A
  const C = V(0, -1.1, 0), R = G.RING_DRAWN, on = (deg: number, rad = R) => V(C.x + Math.cos(deg * Math.PI / 180) * rad, C.y + Math.sin(deg * Math.PI / 180) * rad, 0);
  const acAt = V(0.12, 0.72, 0), acetyl = merge([chain(2, acAt.x, acAt.y), blob(G.COA_DRAWN, G.COA_DRAWN, G.COA_DRAWN, acAt.x - 0.34, acAt.y, 0, 14)]);
  const linkTrack = merge([arrow([V(gx - 0.5, yP - 0.16), V(-0.46, 1.08), V(-0.36, 0.95)]), arrow([V(gx + 0.5, yP - 0.16), V(0.44, 1.08), V(0.3, 0.92)]), arrow([V(0, 0.46), V(0, C.y + R * 0.7 + 0.2)])]);
  // the cycle, clockwise from oxaloacetate; the two carbons come in at the top
  const at = { oaa: 150, cit: 30, akg: -30, suc: -90, mal: -150 };
  const oaa = chain(4, on(at.oaa).x, on(at.oaa).y), cit = chain(5, on(at.cit).x, on(at.cit).y, { branch: 2 }), akg = chain(5, on(at.akg).x, on(at.akg).y), suc = chain(4, on(at.suc).x, on(at.suc).y), mal = chain(4, on(at.mal).x, on(at.mal).y);
  const arc = (a0: number, a1: number) => { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 8; k++) pts.push(on(a0 + ((a1 - a0) * k) / 8, R * 0.7)); return arrow(pts); };
  const cycTrack = merge([arc(138, 44), arc(18, -18), arc(-42, -78), arc(-102, -138), arc(-162, -198)]);
  // what comes off: carbon dioxide, the electron carriers, and ATP made directly
  const co2s: THREE.BufferGeometry[] = [], co2At: THREE.Vector3[] = [V(-0.85, 1.05, 0), V(0.85, 1.05, 0), on(0, R * 1.42), on(-60, R * 1.42)];
  for (const p of co2At) co2s.push(blob(r, r, r, p.x, p.y, 0, 10), blob(r * 1.1, r * 1.1, r * 1.1, p.x - G.CO, p.y, 0, 10), blob(r * 1.1, r * 1.1, r * 1.1, p.x + G.CO, p.y, 0, 10));
  const car: THREE.BufferGeometry[] = [], nadhAt = [V(gx - 1.1, (y3 + yP) / 2, 0), V(gx + 1.1, (y3 + yP) / 2, 0), V(-0.8, 0.72, 0), V(0.8, 0.72, 0), on(0, R * 0.4), on(-60, R * 0.4), on(180, R * 0.4)], fadAt = on(-120, R * 0.4);
  for (const p of nadhAt) car.push(blob(0.09, 0.09, 0.09, p.x, p.y, 0, 12));
  car.push(blob(0.09, 0.09, 0.09, fadAt.x - 0.07, fadAt.y, 0, 12), blob(0.09, 0.09, 0.09, fadAt.x + 0.07, fadAt.y, 0, 12));
  const atpAt = [V(gx - 1.0, yP + 0.1, 0), V(gx - 1.0, yP - 0.12, 0), V(gx + 1.0, yP + 0.1, 0), V(gx + 1.0, yP - 0.12, 0), on(-88, R * 0.12)], atps = atpAt.map((p) => box(p.x - 0.075, p.y - 0.075, -0.075, p.x + 0.075, p.y + 0.075, 0.075));

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.translate(0, -0.55, 0).scale(U, U, U).translate(0, lift, 0), lab = (v: THREE.Vector3, dz = r) => new THREE.Vector3(v.x * U, (v.y - 0.55) * U + lift, (v.z + dz) * U);
  const col = { sugar: [0.3, 0.42, 0.6], acid: [0.55, 0.35, 0.2] } as Record<string, [number, number, number]>;
  const parts: MicroPart[] = [
    { id: 'micro-mb-glucose', name: 'Glucose', kind: 'six carbons', cls: 'organ', color: col.sugar, geometry: fin(glucose), label: lab(V(gx + dx / 2, yG + dy / 2, 0)),
      clue: 'The six-carbon sugar the pathway starts from. It is phosphorylated the moment it enters the cell, which traps it there and costs the first ATP.',
      description: 'A six-carbon sugar, the starting point. It enters the cell through a GLUT transporter and is at once phosphorylated by hexokinase (glucokinase in the liver), which traps it inside: the first ATP spent. It is drawn here as an open chain to show its six carbons; in water it is nearly all in the form of a ring.' },
    { id: 'micro-mb-fbp', name: 'Fructose 1,6-bisphosphate', kind: 'six carbons, two phosphates', cls: 'organ', color: [0.25, 0.5, 0.5], geometry: fin(fbp), label: lab(V(gx + dx / 2, yF + dy / 2, 0)),
      clue: 'The product of the committed, rate-limiting step, which spends the second ATP. The enzyme that makes it is switched off by ATP and citrate and on by AMP. It is then split into two halves.',
      description: 'Phosphofructokinase-1 adds a second phosphate, spending the second ATP. This is the committed and rate-limiting step of glycolysis: the enzyme is inhibited by ATP and citrate (signs that the cell has energy) and activated by AMP and by fructose 2,6-bisphosphate (which insulin raises). Aldolase then splits the six carbons into two three-carbon pieces.' },
    { id: 'micro-mb-p', name: 'Phosphate groups', kind: 'drawn as one ball each', cls: 'organ', color: [0.62, 0.42, 0.1], geometry: fin(merge(phos)), label: lab(V(gx - 2.5 * dx - 0.24, yF - dy / 2, 0), G.PHOSPHATE_DRAWN),
      clue: 'Two are put on the sugar at the cost of two ATP; later each three-carbon piece carries two, and hands both to ADP. Their charge also keeps the intermediates inside the cell.',
      description: 'The two on fructose 1,6-bisphosphate come from ATP (the investment phase). Each three-carbon piece then picks up a second, inorganic phosphate, and hands both to ADP (the payoff phase): four ATP made for two spent, a net gain of two. Making ATP in this way, by passing a phosphate straight from a substrate to ADP, is substrate-level phosphorylation.' },
    { id: 'micro-mb-g3p', name: 'Glyceraldehyde 3-phosphate', kind: 'three carbons · two of them', cls: 'organ', color: [0.3, 0.55, 0.35], geometry: fin(g3p), label: lab(V(gx - 0.5, y3 + dy / 2, 0)),
      clue: 'One of the two three-carbon halves of the split sugar. Its oxidation is the only step of the cytosolic pathway that reduces NAD+.',
      description: 'The three-carbon sugar phosphate that both halves of the split sugar become, so everything after this happens twice for each glucose. Glyceraldehyde 3-phosphate dehydrogenase oxidizes it and reduces NAD+ to NADH. The cell has little NAD+, so that NADH must be turned back: by the electron transport chain when there is oxygen, by fermentation when there is not.' },
    { id: 'micro-mb-pyr', name: 'Pyruvate', kind: 'three carbons · two of them', cls: 'organ', color: col.acid, geometry: fin(pyr), label: lab(V(gx + 0.5, yP + dy / 2, 0)),
      clue: 'The three-carbon end product of the cytosolic pathway, two for each sugar. With oxygen it goes into the mitochondrion; without, it is reduced to lactate so that NAD+ is regenerated.',
      description: 'The end of glycolysis: two for each glucose, with a net gain of 2 ATP and 2 NADH, made in the cytosol without oxygen. With oxygen, pyruvate enters the mitochondrion. Without it, lactate dehydrogenase reduces pyruvate to lactate, regenerating the NAD+ that glycolysis needs (yeast make ethanol and CO2 instead): fermentation, which adds no ATP.' },
    { id: 'micro-mb-acetyl', name: 'Acetyl-CoA', kind: 'two carbons on coenzyme A', cls: 'organ', color: [0.5, 0.25, 0.5], geometry: fin(acetyl), label: lab(V(acAt.x - 0.34, acAt.y + G.COA_DRAWN * 0.7, 0), G.COA_DRAWN * 0.7),
      clue: 'Two carbons on a carrier: what is left of a three-carbon acid after one carbon has gone as CO2. Fats and some amino acids are also broken down to it, and it cannot be turned back into sugar.',
      description: 'In the mitochondrial matrix the pyruvate dehydrogenase complex removes one carbon as CO2, reduces NAD+ to NADH, and joins the remaining two carbons to coenzyme A. The step is irreversible, which is why fatty acids, which are broken down to acetyl-CoA (beta-oxidation), cannot be made into glucose. The complex needs thiamine (vitamin B1) among its cofactors and is inhibited by its products, acetyl-CoA and NADH. Coenzyme A is drawn as a plain lump.' },
    { id: 'micro-mb-oaa', name: 'Oxaloacetate', kind: 'four carbons', cls: 'organ', color: [0.55, 0.3, 0.3], geometry: fin(oaa), label: lab(V(on(at.oaa).x, on(at.oaa).y + dy / 2, 0)),
      clue: 'The four-carbon acceptor that takes on the two incoming carbons and is made again at the end of every turn: the reason the pathway is a cycle.',
      description: 'A four-carbon acid that accepts the two carbons of acetyl-CoA and is regenerated at the end of each turn, so a little of it serves again and again. It is also where gluconeogenesis starts (pyruvate carboxylase makes it from pyruvate).' },
    { id: 'micro-mb-cit', name: 'Citrate', kind: 'six carbons', cls: 'organ', color: [0.6, 0.5, 0.15], geometry: fin(cit), label: lab(V(on(at.cit).x, on(at.cit).y + dy / 2, 0)),
      clue: 'Four carbons plus two make six: the first product of the cycle, which gives the cycle one of its names. When it builds up it slows the breakdown of sugar and is sent out to make fat.',
      description: 'Citrate synthase joins acetyl-CoA to oxaloacetate: 2 + 4 = 6 carbons. Citrate is rearranged to isocitrate. When energy is plentiful citrate builds up, leaves the mitochondrion, inhibits phosphofructokinase-1 and supplies the acetyl-CoA for making fatty acids.' },
    { id: 'micro-mb-akg', name: 'Alpha-ketoglutarate', kind: 'five carbons', cls: 'organ', color: [0.3, 0.5, 0.6], geometry: fin(akg), label: lab(V(on(at.akg).x, on(at.akg).y + dy / 2, 0)),
      clue: 'Five carbons: what is left after the first carbon is lost as CO2 at the rate-limiting step of the cycle. It is also where amino groups are taken on and given up.',
      description: 'Isocitrate dehydrogenase, the rate-limiting enzyme of the cycle, removes the first CO2 and makes the first NADH, leaving five carbons. Alpha-ketoglutarate dehydrogenase (a complex like pyruvate dehydrogenase) then removes the second CO2 and makes the second NADH. Alpha-ketoglutarate also accepts amino groups to become glutamate (transamination).' },
    { id: 'micro-mb-suc', name: 'Succinate', kind: 'four carbons', cls: 'organ', color: [0.3, 0.55, 0.3], geometry: fin(suc), label: lab(V(on(at.suc).x, on(at.suc).y - dy / 2 - 0.02, 0)),
      clue: 'Four carbons, formed in the one step of the cycle that makes GTP directly. The enzyme that oxidizes it sits in the inner membrane and is itself complex II of the electron transport chain.',
      description: 'Succinyl-CoA is converted to succinate, making one GTP (equivalent to ATP) by substrate-level phosphorylation. Succinate dehydrogenase, which is complex II of the electron transport chain and sits in the inner membrane, then oxidizes succinate to fumarate and makes FADH2.' },
    { id: 'micro-mb-mal', name: 'Malate', kind: 'four carbons', cls: 'organ', color: [0.5, 0.4, 0.55], geometry: fin(mal), label: lab(V(on(at.mal).x, on(at.mal).y + dy / 2, 0)),
      clue: 'Four carbons, made by adding water to fumarate. Its oxidation gives the last NADH of the turn and restores the acceptor. It also shuttles the electrons of cytosolic NADH into the mitochondrion.',
      description: 'Fumarate takes on water to become malate; malate dehydrogenase oxidizes malate to oxaloacetate, making the third NADH of the turn and closing the cycle. The malate-aspartate shuttle uses the same reaction to carry the electrons of cytosolic NADH into the mitochondrion.' },
    { id: 'micro-mb-co2', name: 'Carbon dioxide', kind: 'six for each glucose', cls: 'organ', color: [0.35, 0.35, 0.4], geometry: fin(merge(co2s)), label: lab(V(on(0, R * 1.42).x, on(0, R * 1.42).y, 0)),
      clue: 'A single atom of the fuel\'s skeleton joined to two oxygens, given off once on the way into the cycle and twice in each turn. It is the waste gas of the lungs, and all six atoms of the sugar\'s skeleton end as it.',
      description: 'One is released when pyruvate becomes acetyl-CoA and two in each turn of the cycle: three for each pyruvate, six for each glucose. All six carbons of glucose leave as the CO2 we breathe out. The oxygen we breathe in is not used here: it is used at the end of the electron transport chain, to make water.' },
    { id: 'micro-mb-nadh', name: 'NADH and FADH2', kind: 'drawn as tokens: single for NADH, double for FADH2', cls: 'organ', color: [0.2, 0.3, 0.62], geometry: fin(merge(car)), label: lab(on(0, R * 0.4), 0.09),
      clue: 'The carriers that take the electrons removed from the fuel to the chain in the inner membrane. Ten of one kind and two of the other are made from each sugar.',
      description: 'The electrons stripped from the fuel are carried as NADH and FADH2 to the electron transport chain. For each glucose: 10 NADH (2 in glycolysis, 2 on the way into the cycle, 6 in the cycle) and 2 FADH2. Each NADH yields about 2.5 ATP and each FADH2 about 1.5. The cycle is drawn once here but turns twice for each glucose. High NADH slows the cycle.' },
    { id: 'micro-mb-atp', name: 'ATP made directly', kind: 'drawn as cubes · four for each glucose', cls: 'organ', color: [0.62, 0.2, 0.18], geometry: fin(merge(atps)), label: lab(V(gx + 1.0, yP + 0.1, 0), 0.075),
      clue: 'Made by passing a phosphate straight from a substrate to ADP, with no membrane and no oxygen: a net two in the cytosol and two in the cycle for each sugar.',
      description: 'Substrate-level phosphorylation: for each glucose a net 2 ATP in glycolysis (4 made, 2 spent) and 2 GTP in the cycle. The other 26 to 28 of the roughly 30 to 32 come from the NADH and FADH2 by oxidative phosphorylation. Red blood cells, which have no mitochondria, live on the two from glycolysis.' },
    { id: 'micro-mb-gly', name: 'Glycolysis', kind: 'ten steps in the cytosol', cls: 'organ', color: [0.45, 0.45, 0.5], geometry: fin(glyTrack), label: lab(V(gx, yG - 0.3, 0), 0.016),
      clue: 'The first stage: ten steps in the cytosol of every cell, needing no oxygen and no organelle, that split one sugar into two three-carbon acids.',
      description: 'Ten enzyme steps in the cytosol of every cell, needing no oxygen: glucose + 2 NAD+ + 2 ADP + 2 phosphate → 2 pyruvate + 2 NADH + 2 ATP. Three steps are irreversible and regulated (hexokinase, phosphofructokinase-1, pyruvate kinase); gluconeogenesis, in the liver, goes round them with different enzymes. Insulin speeds glycolysis; glucagon slows it in the liver. Only the main intermediates are drawn.' },
    { id: 'micro-mb-link', name: 'Pyruvate oxidation (the link step)', kind: 'into the mitochondrial matrix', cls: 'organ', color: [0.5, 0.4, 0.45], geometry: fin(linkTrack), label: lab(V(0, 0.2, 0), 0.016),
      clue: 'The step between the two pathways, where the fuel crosses into the organelle and is cut from three carbons to two.',
      description: 'Pyruvate is carried across the inner mitochondrial membrane and oxidized by the pyruvate dehydrogenase complex: pyruvate + NAD+ + CoA → acetyl-CoA + NADH + CO2, twice for each glucose. This step joins glycolysis to the cycle and commits the carbons to being burned or made into fat.' },
    { id: 'micro-mb-cycle', name: 'Citric acid cycle', kind: 'eight steps in the matrix · twice for each glucose', cls: 'organ', color: [0.5, 0.45, 0.4], geometry: fin(cycTrack), label: lab(on(100, R * 0.7), 0.016),
      clue: 'Eight steps in the matrix that take in two carbons, give off two as CO2, and return to where they began, having loaded three NADH, one FADH2 and one GTP.',
      description: 'Also called the Krebs or tricarboxylic acid (TCA) cycle: eight steps in the mitochondrial matrix. Each turn takes in one acetyl-CoA and gives 3 NADH, 1 FADH2, 1 GTP and 2 CO2. It uses no oxygen itself but stops without it, because the NADH and FADH2 can then not be re-oxidized by the chain. It is slowed by ATP and NADH and speeded by ADP and calcium. It is the common end of the breakdown of sugars, fats and amino acids.' },
  ];
  const facts = [
    `Scale: ${(U * 1e9 / 1e6).toFixed(0)} million times life size for each molecule: a carbon-carbon bond is ${G.BOND} nm. Where the molecules are set, and the arrows, are a diagram: glycolysis runs down from the top (in the cytosol), the link step leads into the cycle below (in the mitochondrial matrix), which runs clockwise.`,
    'Simplified: only carbon atoms and phosphate groups are drawn, not the oxygens and hydrogens (except the oxygens of CO2); glucose is drawn as an open chain; only the main intermediates are shown; coenzyme A, the electron carriers and ATP are plain tokens.',
    'Count the carbons: 6 → 6 → 3 + 3 → 3 + 3 → 2 + 2 (and 2 CO2); then in each turn 4 + 2 = 6 → 5 → 4 → 4 → 4. For one glucose in all: 6 CO2, 10 NADH, 2 FADH2, 4 ATP made directly.',
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'metabolism', title: 'Glycolysis and the citric acid cycle', view: [0, 0.05, 1], build: metabolism,
  names: ["Glucose", "Fructose 1,6-bisphosphate", "Phosphate groups", "Glyceraldehyde 3-phosphate", "Pyruvate", "Acetyl-CoA", "Oxaloacetate", "Citrate", "Alpha-ketoglutarate", "Succinate", "Malate", "Carbon dioxide", "NADH and FADH2", "ATP made directly", "Glycolysis", "Pyruvate oxidation (the link step)", "Citric acid cycle"],
  of: () => false,
  blurb: 'The carbon skeletons of the main intermediates, to scale: one six-carbon sugar split into two pyruvates in the cytosol, then burned two carbons at a time in the cycle, loading the carriers that feed the electron transport chain.',
};
