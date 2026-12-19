import * as THREE from 'three';
import { blob, box, merge, V, tube, rng, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';

/**
 * The main ways a hormone gives its message to a cell, side by side in one patch of membrane and one nucleus: a
 * receptor tyrosine kinase (insulin), Gs to cAMP (glucagon and adrenaline on a beta receptor), Gi, the brake on the
 * same cyclase (noradrenaline on alpha-2, acetylcholine on M2), Gq to IP3, DAG and calcium (TRH, GnRH, alpha-1 and
 * angiotensin II), JAK-STAT (growth hormone and prolactin), guanylyl cyclase to cGMP (ANP on its receptor, nitric oxide
 * inside the cell), and the receptors inside the cell that steroid and thyroid hormones use.
 *
 * DRAWN, NOT STRUCTURAL. Unlike the cell membrane, synapse, immune and kinome scenes, nothing here is computed from
 * deposited coordinates: every receptor and messenger is a simple shape standing for a molecule, at a size chosen so
 * that the seven chains can be read side by side. The real shapes of a G protein-coupled receptor with its G protein,
 * of a channel and of a pump are in the cell membrane scene, and of a kinase domain in the kinome scene; the real
 * nucleosome is in the DNA scene. Lengths are in nanometres, then enlarged by one factor.
 */
const R = {
  /** metres of the scene per nanometre: 3 million times life size */
  U: 0.003,
  /** thickness of the membrane. measured: bilayer thickness 3.56 to 4.25 nm by X-ray scattering of cell membranes (Mitra et al. 2004 PNAS 101:4083, as used by the synapse and immune scenes; https://pmc.ncbi.nlm.nih.gov/articles/PMC384699/) */
  THICK: 4,
  /** the width of the patch drawn, and how far the nucleus lies below it. A drawing: the seven chains are set side by side to be read */
  WIDE_DRAWN: 160, DEEP_DRAWN: 34,
  /** a receptor drawn: how far it reaches above the membrane and below it, and how wide. A drawing, in the proportions real receptors have: the insulin receptor ectodomain stands about 12 nm above the membrane and a G protein-coupled receptor only 2 to 3 nm (the membrane scene measures 2.9 nm for the beta-3 adrenergic receptor from PDB 9IJE) */
  RTK_DRAWN: [12, 7, 5] as number[], GPCR_DRAWN: [3, 8, 4] as number[], CYTOKINE_DRAWN: [9, 10, 4] as number[],
  /** the nucleus drawn: how thick its envelope is, and the pore across. measured: the nuclear envelope is two membranes about 40 to 50 nm apart, and a nuclear pore complex is about 120 nm across (standard cell-biology figures, as in the generic cell scene) */
  ENVELOPE: 45, PORE: 120,
  /** a small messenger drawn as a bead, across. A drawing: cAMP is about 1 nm across, Ca2+ 0.2 nm, so the beads are a few times too large and all of one size */
  BEAD_DRAWN: 1.6,
  /** how long aldosterone lasts in the blood, minutes. reference: "circulating aldosterone has a plasma half-life of less than 20 minutes" (Fountain and Lappin, Physiology, Renin Angiotensin System, StatPearls, NCBI Bookshelf NBK470410; https://www.ncbi.nlm.nih.gov/books/NBK470410/): it binds plasma proteins only weakly. Cortisol about an hour and thyroxine about a week are the usual textbook figures (T4's 8 days is cited in bodymotion/endocrine.ts) */
  ALDO_HALF_MIN: 20,
};
/** where each chain stands along the patch, left to right (a drawing). Gi stands just right of Gs, sharing its adenylate cyclase */
const XS = (W: number) => { const gs = -W * 0.3; return { rtk: -W * 0.44, gs, gi: gs + 21, gq: W * 0.04, jak: W * 0.2, gc: W * 0.325, nuc: W * 0.47 }; };

function receptors() {
  const { U } = R, rand = rng(83), W = R.WIDE_DRAWN, T = R.THICK, D = R.DEEP_DRAWN;
  /** the chains, left to right: where each stands along the patch */
  const X = XS(W);
  const lipid: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 2; i++) for (let k = -68; k <= 68; k++) {
    const x = (k / 68) * (W / 2), z = (rand() - 0.5) * 16, y = i ? T / 2 - 0.55 : -T / 2 + 0.55;
    if ([X.rtk, X.gs, X.gi, X.gq, X.jak, X.gc - 2.2, X.gc + 2.2].some((c) => Math.abs(x - c) < 3)) continue;
    lipid.push(blob(0.55, 0.55, 0.55, x, y, z, 6), tube([V(x, y, z), V(x + 0.2, i ? -T / 2 + 0.3 : T / 2 - 0.3, z)], 0.16, 4, 2));
  }
  /** a receptor crossing the membrane: a pair of stalks with a head above and a tail below */
  const receptor = (x: number, up: number, down: number, wide: number, two: boolean): THREE.BufferGeometry => {
    const g: THREE.BufferGeometry[] = [];
    for (const s of two ? [-1, 1] : [0]) {
      const dx = x + s * wide * 0.55;
      g.push(new THREE.CylinderGeometry(wide * 0.26, wide * 0.26, T + 1.4, 10).translate(dx, 0, 0));
      g.push(blob(wide * 0.42, up * 0.5, wide * 0.42, dx, T / 2 + up * 0.5, 0, 10));
      g.push(new THREE.CylinderGeometry(wide * 0.2, wide * 0.2, down, 8).translate(dx, -T / 2 - down / 2, 0));
    }
    return merge(g);
  };
  const rtk = receptor(X.rtk, R.RTK_DRAWN[0], R.RTK_DRAWN[1], R.RTK_DRAWN[2], true);
  const gsR = receptor(X.gs, R.GPCR_DRAWN[0], 1.5, R.GPCR_DRAWN[2], false);
  const gqR = receptor(X.gq, R.GPCR_DRAWN[0], 1.5, R.GPCR_DRAWN[2], false);
  const jakR = receptor(X.jak, R.CYTOKINE_DRAWN[0], R.CYTOKINE_DRAWN[1], R.CYTOKINE_DRAWN[2], true);
  const giR = receptor(X.gi, R.GPCR_DRAWN[0], 1.5, R.GPCR_DRAWN[2], false);
  /** the natriuretic peptide receptor (NPR-A): a pair of single-pass chains whose inner ends are the guanylyl cyclase itself */
  const gcR = merge([receptor(X.gc, 6, 1.5, 4, true), blob(2.4, 2.0, 2.4, X.gc - 2.2, -T / 2 - 4.2, 0.5, 9), blob(2.4, 2.0, 2.4, X.gc + 2.2, -T / 2 - 4.2, -0.5, 9)]);
  /** a hormone: a small body above its receptor */
  const horm = (x: number, y: number, r: number) => blob(r, r * 0.8, r, x, y, 0, 10);
  const insulin = horm(X.rtk, T / 2 + R.RTK_DRAWN[0] + 2.6, 2.4);
  const amine = horm(X.gs, T / 2 + R.GPCR_DRAWN[0] + 1.8, 1.4);
  const peptide = horm(X.gq, T / 2 + R.GPCR_DRAWN[0] + 1.8, 1.6);
  const gh = horm(X.jak, T / 2 + R.CYTOKINE_DRAWN[0] + 2.4, 2.2);
  const giH = horm(X.gi, T / 2 + R.GPCR_DRAWN[0] + 1.8, 1.4);
  const anp = horm(X.gc, T / 2 + 6 + 2.0, 1.8);
  // the G proteins, under their receptors: three subunits each
  const gprot: THREE.BufferGeometry[] = [];
  const giProt: THREE.BufferGeometry[] = [];
  for (const [x, s, into] of [[X.gs, 1, gprot], [X.gq, -1, gprot], [X.gi, -1, giProt]] as [number, number, THREE.BufferGeometry[]][]) {
    into.push(blob(2.2, 1.8, 2.2, x + s * 2.4, -T / 2 - 3.4, 1.2, 9), blob(1.7, 1.5, 1.7, x + s * 5.2, -T / 2 - 3.0, -0.4, 8), blob(1.1, 1.0, 1.1, x + s * 7.2, -T / 2 - 3.2, 1.0, 7));
  }
  // the enzymes under the membrane: adenylate cyclase (Gs) and phospholipase C (Gq)
  const cyclase = merge([blob(2.6, 2.2, 2.6, X.gs + 9.5, -T / 2 - 3.6, -2.0, 10), new THREE.CylinderGeometry(1.1, 1.1, T + 1.2, 8).translate(X.gs + 9.5, 0, -2.0)]);
  const plc = merge([blob(2.6, 2.2, 2.6, X.gq - 9.5, -T / 2 - 3.6, -2.0, 10)]);
  // the messengers: cAMP beads, IP3 beads going to the store, DAG left in the membrane, calcium out of the store
  const camp: THREE.BufferGeometry[] = [], ip3: THREE.BufferGeometry[] = [], dag: THREE.BufferGeometry[] = [], ca: THREE.BufferGeometry[] = [];
  const b = R.BEAD_DRAWN / 2;
  for (let k = 0; k < 14; k++) camp.push(blob(b, b, b, X.gs + 4 + rand() * 16, -T / 2 - 8 - rand() * 14, (rand() - 0.5) * 14, 6));
  for (let k = 0; k < 10; k++) ip3.push(blob(b, b, b, X.gq - 14 + rand() * 12, -T / 2 - 10 - rand() * 12, (rand() - 0.5) * 12, 6));
  for (let k = 0; k < 6; k++) dag.push(blob(b * 1.2, b * 1.2, b * 1.2, X.gq - 6 - rand() * 8, 0, (rand() - 0.5) * 10, 6));
  const store = new THREE.CylinderGeometry(3.2, 3.2, 26, 12, 1, true).rotateZ(Math.PI / 2).translate(X.gq - 16, -T / 2 - 26, 0);
  for (let k = 0; k < 12; k++) ca.push(blob(b * 0.8, b * 0.8, b * 0.8, X.gq - 26 + rand() * 20, -T / 2 - 22 + rand() * 10, (rand() - 0.5) * 10, 6));
  // the kinases: PKA by the cyclase, PKC at the membrane, IRS/PI3K/Akt under the insulin receptor, JAK and STAT
  const pka = merge([blob(2.4, 2.0, 2.4, X.gs + 14, -T / 2 - 24, 2.0, 10), blob(1.8, 1.6, 1.8, X.gs + 18.5, -T / 2 - 27, -1.0, 9)]);
  const pkc = blob(2.2, 1.9, 2.2, X.gq - 5, -T / 2 - 7.5, 4.0, 10);
  const irs = merge([blob(2.0, 1.7, 2.0, X.rtk + 4.5, -T / 2 - 9, 1.0, 9), blob(2.4, 2.0, 2.4, X.rtk - 1.0, -T / 2 - 15, -1.5, 10), blob(2.0, 1.7, 2.0, X.rtk + 3.0, -T / 2 - 21, 2.0, 9)]);
  const glut = merge([new THREE.CylinderGeometry(2.0, 2.0, T + 1.4, 10).translate(X.rtk - 16, 0, 6), blob(3.0, 2.4, 3.0, X.rtk - 11, -T / 2 - 11, 8, 9)]);
  const jak = merge([blob(1.9, 1.6, 1.9, X.jak - 3.4, -T / 2 - R.CYTOKINE_DRAWN[1] - 1.4, 1.2, 9), blob(1.9, 1.6, 1.9, X.jak + 3.4, -T / 2 - R.CYTOKINE_DRAWN[1] - 1.4, -1.2, 9)]);
  const stat = merge([blob(2.1, 1.8, 2.1, X.jak + 7.5, -T / 2 - 20, 2.0, 9), blob(2.1, 1.8, 2.1, X.jak + 11.5, -T / 2 - 23, -1.0, 9)]);
  // the nucleus: its envelope with a pore, the DNA inside, and the receptors that work there
  const envelope = merge([box(-W / 2 - 2, -D - R.ENVELOPE / 10 - 16, -22, W / 2 + 2, -D - 16 + 2.2, 22), box(-W / 2 - 2, -D - 16 - 7, -22, W / 2 + 2, -D - 16 - 4.8, 22)]);
  const dna: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const y = -D - 24 - k * 5.5, pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(V(-W / 2 + t * W, y + Math.sin(t * 9 + k) * 1.6, Math.cos(t * 7 + k) * 5)); }
    dna.push(tube(pts, 0.9, 6, 3));
  }
  const steroid = merge([horm(X.nuc + 6, T / 2 + 7, 1.3), horm(X.nuc + 2, -T / 2 - 12, 1.3), blob(2.6, 2.2, 2.6, X.nuc, -T / 2 - 20, 0, 10), blob(2.6, 2.2, 2.6, X.nuc - 4, -D - 26, 1.5, 10)]);
  // the cGMP chain: cGMP beads and protein kinase G under the NPR-A, and the soluble guanylyl cyclase that nitric oxide (crossing the membrane) switches on
  const cgmp: THREE.BufferGeometry[] = [], no: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 10; k++) cgmp.push(blob(b, b, b, X.gc - 4 + rand() * 12, -T / 2 - 9 - rand() * 12, (rand() - 0.5) * 12, 6));
  const pkg = merge([blob(2.3, 1.9, 2.3, X.gc + 2, -T / 2 - 24, 1.5, 10), blob(1.7, 1.5, 1.7, X.gc + 6, -T / 2 - 26, -1.0, 9)]);
  const sgc = blob(2.6, 2.2, 2.6, X.gc + 8.5, -T / 2 - 13, -4, 10);
  for (const [dx, dy] of [[9.5, T / 2 + 5], [8.5, T / 2 + 1.5], [8, -T / 2 - 4], [9, -T / 2 - 8.5]] as [number, number][]) no.push(blob(b * 0.7, b * 0.7, b * 0.7, X.gc + dx, dy, -4, 6));
  const thyroid = merge([horm(X.nuc - 16, T / 2 + 7, 1.1), blob(2.4, 2.0, 2.4, X.nuc - 20, -D - 31, -1.5, 10)]);

  const lift = 1.2, fin = (g: THREE.BufferGeometry) => g.scale(U, U, U).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U + lift, v.z * U);
  const drawn = 'drawn, not a measured shape';
  const parts: MicroPart[] = [
    { id: 'micro-rc-membrane', name: 'Cell membrane', kind: `${R.THICK} nm · the lipid bilayer`, cls: 'organ', color: [0.55, 0.5, 0.42], geometry: fin(merge(lipid)), label: at(V(-W * 0.48, T / 2, 8)),
      clue: 'The double sheet of fat that every one of these receptors sits in, and that only the fat-soluble hormones can cross.',
      description: `The lipid bilayer, ${R.THICK} nm thick. It is the dividing line of this whole scene: a peptide or amine hormone cannot cross it, so it must speak to a receptor in it and have the message carried on inside (a second messenger); a steroid or thyroid hormone crosses it and finds its receptor in the cytoplasm or the nucleus. Its real molecules are drawn from deposited coordinates in the cell membrane scene; here they are beads and tails.` },
    { id: 'micro-rc-insulin', name: 'Insulin', kind: 'a peptide hormone', cls: 'gland', color: [0.213, 0.569, 0.64], geometry: fin(insulin), label: at(V(X.rtk, T / 2 + R.RTK_DRAWN[0] + 5, 0)),
      clue: 'The hormone of the fed state. It is a small protein, so it cannot enter the cell; its receptor is an enzyme that switches itself on.',
      description: 'Insulin, from the beta cells of the pancreas: a 51-residue protein of two chains. It binds the outer part of its receptor and brings the two halves together; being a protein it never enters the cell. Its real shape, folding and the islet that makes it are in other scenes.' },
    { id: 'micro-rc-rtk', name: 'Receptor tyrosine kinase (insulin receptor)', kind: `the receptor is the enzyme · ${drawn}`, cls: 'organ', color: [0.226, 0.414, 0.64], geometry: fin(rtk), label: at(V(X.rtk - R.RTK_DRAWN[2] * 0.55, T / 2 + R.RTK_DRAWN[0] * 0.8, 0)),
      clue: 'A receptor whose inner end is itself an enzyme. The hormone brings two halves together and each adds phosphate to the other, which starts the signal.',
      description: 'The first class: a receptor that is its own enzyme. Insulin binding brings the two halves of the receptor together; each kinase domain phosphorylates tyrosines on the other (autophosphorylation), and those phosphotyrosines become docking sites for the next proteins. The insulin receptor is unusual in being a dimer already, held by disulphide bonds; most of this class (EGF, PDGF, FGF receptors) are brought together by the hormone itself. Growth factor receptors of this class, stuck on, are a common cause of cancer, which is why so many cancer drugs are kinase inhibitors.' },
    { id: 'micro-rc-irs', name: 'IRS, PI3K and Akt', kind: `the chain inside · ${drawn}`, cls: 'organ', color: [0.269, 0.472, 0.64], geometry: fin(irs), label: at(V(X.rtk + 4.5, -T / 2 - 7, 1)),
      clue: 'The relay under the insulin receptor: a docking protein, a lipid kinase and the kinase that carries the message on to glucose uptake and to the enzymes of storage.',
      description: 'Insulin receptor substrate (IRS-1) docks on the phosphorylated receptor; PI3 kinase makes the lipid messenger PIP3 in the membrane; Akt (protein kinase B) is recruited and switched on. Akt moves GLUT4 to the membrane, switches on glycogen synthase (by shutting off GSK3) and holds back gluconeogenesis. A second branch (Grb2, Ras, MAP kinase) carries the growth message instead. The kinases of this chain, and the whole family they belong to, are shown as predicted structures in the kinome scene.' },
    { id: 'micro-rc-glut4', name: 'GLUT4 carriers', kind: `brought to the surface · ${drawn}`, cls: 'organ', color: [0.4, 0.64, 0.48], geometry: fin(glut), label: at(V(X.rtk - 16, T / 2 + 2, 6)),
      clue: 'The glucose carrier of muscle and fat. It waits inside the cell on vesicles, and only insulin brings it to the surface: that is how the hormone lowers blood glucose.',
      description: 'GLUT4, the insulin-dependent glucose carrier of skeletal muscle and fat. It sits on vesicles inside the cell until Akt drives them to the membrane; then glucose enters down its gradient by facilitated diffusion. Brain, liver and red cells use GLUT1, GLUT2 or GLUT3 and need no insulin for uptake, which is why the brain is fed in diabetes while muscle starves. Exercise moves GLUT4 by a second route (AMP kinase), without insulin.' },
    { id: 'micro-rc-amine', name: 'Adrenaline (on a beta receptor)', kind: 'an amine hormone', cls: 'gland', color: [0.64, 0.371, 0.202], geometry: fin(amine), label: at(V(X.gs, T / 2 + R.GPCR_DRAWN[0] + 4, 0)),
      clue: 'A small water-soluble messenger of the adrenal medulla. On one family of receptors it raises the cell\u2019s cyclic second messenger; glucagon speaks to the liver the same way.',
      description: 'Adrenaline, standing here for every hormone that works through Gs: glucagon on the liver, adrenaline and noradrenaline on beta receptors, ADH on V2 in the kidney, TSH, LH, FSH, ACTH and PTH. All of them raise cAMP in their target cell.' },
    { id: 'micro-rc-gs', name: 'Gs and adenylate cyclase', kind: `the G protein and its enzyme · ${drawn}`, cls: 'organ', color: [0.64, 0.427, 0.178], geometry: fin(merge([gsR, cyclase])), label: at(V(X.gs + 9.5, -T / 2 - 6, -2)),
      clue: 'A receptor that crosses the membrane seven times, the three-part switch beneath it, and the enzyme that switch turns on to make the cell\u2019s cyclic messenger.',
      description: 'The second class: a G protein-coupled receptor. The hormone binds; the receptor acts as a guanine nucleotide exchange factor, so the alpha subunit swaps GDP for GTP and leaves the beta-gamma pair; alpha-GTP switches on adenylate cyclase, which makes cAMP from ATP. The alpha subunit then hydrolyses its own GTP and the switch resets. Cholera toxin locks Gs on in the gut (watery diarrhoea); pertussis toxin locks Gi off. The real shape of such a receptor with its G protein is in the cell membrane scene.' },
    { id: 'micro-rc-camp', name: 'cAMP and protein kinase A', kind: `the second messenger · ${drawn}`, cls: 'organ', color: [0.64, 0.512, 0.224], geometry: fin(merge([...camp, pka])), label: at(V(X.gs + 12, -T / 2 - 20, 2)),
      clue: 'The small ring-shaped molecule the enzyme makes, and the kinase it frees. One hormone molecule makes many of them: the signal is amplified.',
      description: 'Cyclic AMP, made from ATP, binds the regulatory subunits of protein kinase A and frees its catalytic subunits, which phosphorylate enzymes (phosphorylase kinase in the liver, hormone-sensitive lipase in fat) and, in the nucleus, the transcription factor CREB. Phosphodiesterase destroys cAMP and ends the signal: caffeine blocks it, and so do the drugs used for heart failure and for erectile dysfunction (which act on the cGMP form). The amplification is large: one bound hormone molecule leads to thousands of phosphorylations, which is why hormones work at nanomolar concentrations.' },
    { id: 'micro-rc-gihorm', name: 'A Gi hormone (noradrenaline on alpha-2, ACh on M2)', kind: 'an amine or transmitter', cls: 'gland', color: [0.3, 0.55, 0.64], geometry: fin(giH), label: at(V(X.gi, T / 2 + R.GPCR_DRAWN[0] + 4, 0)),
      clue: 'Messengers that work on receptors coupled to the inhibitory G protein: they turn the cyclic messenger down instead of up.',
      description: 'A hormone or transmitter on a Gi-coupled receptor: noradrenaline on alpha-2 receptors (on the nerve ending itself, cutting its own release; clonidine works here), acetylcholine on M2 receptors of the heart, dopamine on D2 receptors of the pituitary lactotrophs (the dopamine brake on prolactin), somatostatin, and opioids. All lower cAMP in their target.' },
    { id: 'micro-rc-gi', name: 'Gi: the brake on adenylate cyclase', kind: `the inhibitory G protein · ${drawn}`, cls: 'organ', color: [0.3, 0.5, 0.64], geometry: fin(merge([giR, ...giProt])), label: at(V(X.gi - 5, -T / 2 - 6, 0)),
      clue: 'The same kind of seven-pass receptor and three-part switch, but its active subunit holds the cAMP-making enzyme back, so the cell makes less of its cyclic messenger.',
      description: 'The Gi chain. The receptor makes the alpha-i subunit swap GDP for GTP, as with Gs, but alpha-i inhibits adenylate cyclase, so cAMP falls and protein kinase A goes quiet. Its beta-gamma pair has work of its own: in the sinoatrial node, acetylcholine on M2 frees beta-gamma to open GIRK potassium channels, which slows the pacemaker (the vagal brake on the heart). Pertussis toxin locks Gi off (it ADP-ribosylates alpha-i), so the brake fails and cAMP rises. Gs and Gi act on the same enzyme from opposite sides; a cell weighs the two.' },
    { id: 'micro-rc-peptide', name: 'A Gq hormone (TRH, GnRH, angiotensin II)', kind: 'a peptide hormone', cls: 'gland', color: [0.64, 0.339, 0.64], geometry: fin(peptide), label: at(V(X.gq, T / 2 + R.GPCR_DRAWN[0] + 4, 0)),
      clue: 'Hormones that use the other main G protein: the hypothalamic releasing hormones, angiotensin II, and noradrenaline on alpha-1 receptors.',
      description: 'A hormone of the Gq family: TRH and GnRH from the hypothalamus, angiotensin II on the adrenal and the arteriole, noradrenaline on alpha-1, oxytocin on the uterus, ADH on V1. All raise calcium inside their target cell.' },
    { id: 'micro-rc-gq', name: 'Gq and phospholipase C', kind: `the other G protein · ${drawn}`, cls: 'organ', color: [0.64, 0.28, 0.64], geometry: fin(merge([gqR, plc])), label: at(V(X.gq - 9.5, -T / 2 - 6, -2)),
      clue: 'The same kind of receptor and switch, but the enzyme it turns on cuts a membrane lipid in two and so makes two messengers at once.',
      description: 'The Gq chain. The alpha subunit switches on phospholipase C, which cuts the membrane lipid PIP2 into two messengers: IP3, which leaves into the cytoplasm, and DAG, which stays in the membrane. One receptor family, two messengers, and a different answer in the cell from the cAMP route.' },
    { id: 'micro-rc-ip3', name: 'IP\u2083, calcium and the store', kind: `the calcium branch · ${drawn}`, cls: 'organ', color: [0.288, 0.512, 0.64], geometry: fin(merge([...ip3, store, ...ca])), label: at(V(X.gq - 16, -T / 2 - 22, 3.2)),
      clue: 'One of the two messengers travels inward and opens the cell\u2019s internal reservoir, so the ion that triggers secretion and contraction floods the cytoplasm.',
      description: 'IP\u2083 diffuses to the endoplasmic reticulum and opens the IP\u2083 receptor, a calcium channel; stored calcium floods out and binds calmodulin and troponin-like proteins. This is how Gq hormones make smooth muscle contract, glands secrete and the adrenal cortex make aldosterone. Calcium is pumped back by SERCA, and the signal is often a train of spikes rather than a steady level.' },
    { id: 'micro-rc-dag', name: 'DAG and protein kinase C', kind: `the branch that stays in the membrane · ${drawn}`, cls: 'organ', color: [0.64, 0.438, 0.337], geometry: fin(merge([...dag, pkc])), label: at(V(X.gq - 6, T / 2 + 2, 6)),
      clue: 'The other half of the cut lipid stays in the membrane and, with calcium, pulls an enzyme of the phosphorylating kind to the surface and switches it on. Phorbol esters imitate it.',
      description: 'Diacylglycerol stays in the membrane; with the calcium released by IP\u2083 it recruits protein kinase C to the membrane and activates it, and PKC then phosphorylates its own set of targets. The phorbol esters of tumour promotion imitate DAG, which is how this branch was found.' },
    { id: 'micro-rc-gh', name: 'Growth hormone (or prolactin)', kind: 'a peptide hormone', cls: 'gland', color: [0.414, 0.64, 0.301], geometry: fin(gh), label: at(V(X.jak, T / 2 + R.CYTOKINE_DRAWN[0] + 5, 0)),
      clue: 'A messenger from the front of the pituitary whose receptor has no enzyme of its own: it borrows one that sits on the receptor\u2019s tail.',
      description: 'Growth hormone, standing here for prolactin, erythropoietin, leptin and the interferons and interleukins: hormones whose receptors carry no kinase of their own.' },
    { id: 'micro-rc-jak', name: 'JAK and STAT', kind: `a borrowed kinase · ${drawn}`, cls: 'organ', color: [0.341, 0.64, 0.299], geometry: fin(merge([jakR, jak, stat])), label: at(V(X.jak + 7.5, -T / 2 - 18, 2)),
      clue: 'The third way: the receptor has no enzyme, so a kinase bound to its tail does the phosphorylating, and the protein it phosphorylates goes straight to the DNA.',
      description: 'The JAK-STAT chain. The hormone brings two receptor chains together; the Janus kinases already bound to their tails phosphorylate each other and the receptor; STAT proteins dock on those sites, are phosphorylated in turn, pair up and travel to the nucleus, where they act directly as transcription factors. It is the shortest route from the surface to the gene. Growth hormone acting this way makes the liver release IGF-1, which does most of the growing; erythropoietin uses the same chain in the marrow. JAK inhibitors are used in rheumatoid arthritis and in myeloproliferative disease, where a JAK2 mutation drives the marrow.' },
    { id: 'micro-rc-anp', name: 'ANP (atrial natriuretic peptide)', kind: 'a peptide hormone of the heart', cls: 'gland', color: [0.64, 0.25, 0.3], geometry: fin(anp), label: at(V(X.gc, T / 2 + 10.5, 0)),
      clue: 'A hormone made by the stretched atria of the heart: it tells the kidney to lose salt and water and the arterioles to relax.',
      description: 'Atrial natriuretic peptide, released by atrial muscle cells when they are stretched by too much blood volume (BNP, from the ventricles, acts the same way and is measured in heart failure). It makes the kidney excrete sodium and water, relaxes arterioles and holds back renin, aldosterone and ADH: the counterweight of the renin-angiotensin-aldosterone system.' },
    { id: 'micro-rc-gc', name: 'Guanylyl cyclase receptor (NPR-A)', kind: `the receptor is the enzyme · ${drawn}`, cls: 'organ', color: [0.64, 0.3, 0.36], geometry: fin(gcR), label: at(V(X.gc - 4, -T / 2 - 4, 2)),
      clue: 'A single-pass binding site for a heart hormone whose inner end is itself the enzyme that makes the other cyclic messenger, the one made from GTP instead of ATP.',
      description: 'The natriuretic peptide receptor A: a pair of single-pass chains whose inner ends are a guanylyl cyclase. ANP binding switches the cyclase on and it makes cGMP from GTP. Like the insulin receptor, the receptor is its own enzyme, but the enzyme makes a second messenger instead of phosphorylating. (The guanylin receptor of the gut, which heat-stable E. coli toxin switches on, is another of this kind.)' },
    { id: 'micro-rc-no', name: 'Nitric oxide and soluble guanylyl cyclase', kind: `the enzyme inside the cell · ${drawn}`, cls: 'organ', color: [0.5, 0.36, 0.64], geometry: fin(merge([sgc, ...no])), label: at(V(X.gc + 8.5, -T / 2 - 13, -1.4)),
      clue: 'A gas made by the lining of the vessel crosses straight into the muscle cell and switches on an enzyme floating in its cytoplasm that makes a cyclic messenger.',
      description: 'Nitric oxide, made from arginine by endothelial NO synthase when shear stress or acetylcholine acts on the vessel lining, is a gas: it diffuses across the membrane of the smooth muscle cell beneath and binds the haem of soluble guanylyl cyclase, which makes cGMP. Nitroglycerin and the other nitrates release NO, which is why they relax veins and coronary arteries. (NO is not a hormone in the usual sense: it acts within micrometres and lasts seconds.)' },
    { id: 'micro-rc-cgmp', name: 'cGMP and protein kinase G', kind: `the other cyclic messenger · ${drawn}`, cls: 'organ', color: [0.64, 0.45, 0.5], geometry: fin(merge([...cgmp, pkg])), label: at(V(X.gc + 3, -T / 2 - 22, 2)),
      clue: 'The cyclic messenger made from GTP; the enzyme it switches on relaxes smooth muscle. A family of drugs for impotence and for pulmonary hypertension keeps it from being broken down.',
      description: 'Cyclic GMP switches on protein kinase G, which lowers calcium in smooth muscle and activates myosin light-chain phosphatase, so the muscle relaxes: vasodilation, and in the kidney less sodium taken back. Phosphodiesterase 5 breaks cGMP down; sildenafil blocks PDE5, keeping cGMP high in the corpus cavernosum and the pulmonary arteries. The chain ends at enzymes, so it acts in seconds to minutes.' },
    { id: 'micro-rc-steroid', name: 'Steroid hormone and its receptor', kind: `it crosses the membrane · ${drawn}`, cls: 'organ', color: [0.64, 0.533, 0.284], geometry: fin(steroid), label: at(V(X.nuc, -T / 2 - 20, 3)),
      clue: 'A fat-soluble messenger from the adrenal cortex or the gonads goes straight through the membrane, is caught by a partner waiting in the cytoplasm, and the pair acts on the DNA itself.',
      description: `The last way. Cortisol, aldosterone, oestrogen, progesterone, testosterone and vitamin D are made from cholesterol (or, for vitamin D, from it in the skin) and cross the membrane freely. The receptors for cortisol, aldosterone and testosterone wait in the cytoplasm held by chaperone proteins; the hormone frees the receptor, two of them pair up, enter the nucleus and bind a hormone response element in the DNA, turning genes on or off. Because the answer is new protein, it takes hours and lasts, unlike the seconds of cAMP. Being fat-soluble, most travel on carrier proteins in the blood, which lengthens their half-lives (cortisol about an hour; thyroxine about a week); but this is not a rule for the class: aldosterone, only loosely bound, has a half-life under ${R.ALDO_HALF_MIN} minutes, close to that of small peptides such as insulin (about 5 minutes). What is slow about a steroid is its action (new protein), not its stay in the blood. The oestrogen and progesterone receptors sit mostly in the nucleus already, and the vitamin D receptor pairs with RXR as the thyroid receptor does; some steroids also act in seconds through membrane receptors.` },
    { id: 'micro-rc-thyroid', name: 'Thyroid hormone receptor', kind: `already on the DNA · ${drawn}`, cls: 'organ', color: [0.64, 0.376, 0.264], geometry: fin(thyroid), label: at(V(X.nuc - 20, -D - 31 - 2.4, 0)),
      clue: 'T3 is not a steroid, but it works the same way: it crosses into the nucleus and binds a partner sitting on the gene already, which was holding that gene off.',
      description: 'T3 is an iodinated amino acid, not a steroid, but it joins the same family. Its receptor sits on the DNA with a partner (RXR) even without hormone, holding the gene down; T3 arriving swaps the repressor for a coactivator and the gene is read. This is why thyroid hormone acts slowly and broadly (metabolic rate, growth, brain development in the fetus), and why thyroxine takes weeks to change the blood tests. T4 is the main hormone released and is turned into T3 in the tissues by deiodinases.' },
    { id: 'micro-rc-nucleus', name: 'Nucleus and its DNA', kind: `envelope ${R.ENVELOPE} nm across · pore ${R.PORE} nm`, cls: 'organ', color: [0.45, 0.38, 0.55], geometry: fin(merge([envelope, ...dna])), label: at(V(-W * 0.3, -D - 16, 12)),
      clue: 'Where the slow hormones end. Two of these routes bring a protein here to switch genes on; the others stop at enzymes in the cytoplasm, which is why they act in seconds.',
      description: 'The nuclear envelope and the DNA inside it, drawn as smooth strands. The difference between fast and slow hormones is where their chain ends: phosphorylating an enzyme that is already there takes seconds (cAMP, calcium), while making new protein takes hours (steroid and thyroid receptors, STATs, CREB). The real nucleosome, and how DNA is wound on it, are in the DNA scene.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e9).toLocaleString('en-GB')} times life size in every direction. The membrane is ${R.THICK} nm thick, which is measured; the patch drawn is about ${R.WIDE_DRAWN} nm wide.`,
    'DRAWN, NOT STRUCTURAL: every molecule here is a simple shape standing for a protein, not a surface computed from deposited coordinates. Their relative heights follow real ones (an insulin receptor stands far above the membrane, a G protein-coupled receptor barely at all), but no shape here should be taken as the shape of the molecule. The real shapes are in the cell membrane scene (a receptor with its G protein, a channel, a pump), the kinome scene (kinase domains) and the DNA scene.',
    'Off scale: the small messengers are beads about 1.6 nm across, a few times larger than cAMP and ten times larger than a calcium ion, and all are drawn the same size. A cell holds thousands of each protein and millions of the messengers; a handful of each is drawn.',
    'A diagram, not a cell: no one cell carries all seven chains at once, and the nucleus is drawn far closer to the membrane than it lies. The seven are set side by side so that they can be compared.',
  ];
  return { parts, facts };
}

/** The seven chains in turn, as motion: the order of the steps within each is right, the timing is not to scale. */
const SIG = {
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 24,
  /** how long the answers take in life: the fast ones in seconds, the slow in hours. reference: cAMP and calcium answers within seconds; new protein from a steroid or thyroid receptor in hours (every endocrine text; the collecting-duct scene cites minutes for the ADH answer and an hour or more for aldosterone) */
  FAST_S: 10, SLOW_H: 2,
};
function signalling(): Motion {
  const { U } = R, T = R.THICK, W = R.WIDE_DRAWN, D = R.DEEP_DRAWN;
  const X = XS(W);
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.75, glow = 0.55): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  const down = (x: number, from: number, to: number, z = 0): Vec3[] => [[x, from, z], [x, (from + to) / 2, z * 1.4], [x, to, z]];
  return {
    kind: 'schematic', seconds: SIG.SLOW_H * 3600, shown: SIG.SHOWN_DRAWN, loop: false, span: 'The seven chains in turn', uneven: true,
    units: { per: U, origin: [0, 1.2, 0] },
    note: 'A diagram of the main ways a hormone (and nitric oxide) gives its message to a cell, drawn on the shapes of this scene. Nothing is computed and no shape is measured: the beads that move are markers for hormone and messenger molecules, far larger than the real ones. The order of the steps within each chain is right; the seven are shown one after another, which in life they are not.',
    scale: `The answers differ by orders of magnitude: cAMP and calcium change the cell within seconds (about ${SIG.FAST_S} s), while a steroid or thyroid receptor, or a STAT, must have new protein made, which takes hours (about ${SIG.SLOW_H} h). The sequence is stretched over the slower of the two and the steps are not at their true shares of it.`,
    phases: [
      { at: 0, name: 'Which side of the membrane?', look: ['Cell membrane', 'Steroid hormone and its receptor'],
        text: 'One question decides everything: can the hormone cross the membrane? Peptides (insulin, growth hormone, ADH, ANP, the releasing hormones) and amines on their usual receptors cannot, so they must act on a receptor in the membrane and send a second messenger inward. Steroids can, and thyroid hormone is carried in by membrane transporters (such as MCT8), so both act on receptors inside and work on the DNA. (Nitric oxide, a gas, crosses too, but acts on an enzyme, not on the DNA.)' },
      { at: 0.1, name: 'A receptor that is its own enzyme', look: ['Insulin', 'Receptor tyrosine kinase (insulin receptor)', 'IRS, PI3K and Akt'], deeper: 'µ:kinome',
        text: 'Insulin binds the two halves of its receptor together; each kinase domain phosphorylates the other on tyrosines. IRS docks there, PI3 kinase makes PIP3, Akt is switched on, and GLUT4 goes to the surface: glucose enters muscle and fat. The growth factor receptors of cancer belong to this class.' },
      { at: 0.22, name: 'Gs: the cyclic messenger', look: ['Adrenaline (on a beta receptor)', 'Gs and adenylate cyclase', 'cAMP and protein kinase A'], deeper: 'µ:membrane',
        text: 'A seven-pass receptor makes its G protein swap GDP for GTP; the alpha subunit switches on adenylate cyclase; cAMP frees protein kinase A, which phosphorylates enzymes that are already in the cell. Glucagon, adrenaline on beta receptors, ADH on V2, TSH, LH, FSH, ACTH and PTH all work this way, and the answer comes in seconds.' },
      { at: 0.34, name: 'Gi: the brake on the same enzyme', look: ['A Gi hormone (noradrenaline on alpha-2, ACh on M2)', 'Gi: the brake on adenylate cyclase', 'Gs and adenylate cyclase'],
        text: 'The same kind of receptor on the inhibitory G protein: alpha-i holds adenylate cyclase back and cAMP falls. Noradrenaline on alpha-2 (cutting its own release), acetylcholine on M2 in the heart (whose beta-gamma also opens potassium channels and slows the pacemaker), dopamine on D2 (holding prolactin down), somatostatin and opioids use it. Pertussis toxin locks Gi off.' },
      { at: 0.46, name: 'Gq: two messengers at once', look: ['A Gq hormone (TRH, GnRH, angiotensin II)', 'Gq and phospholipase C', 'IP\u2083, calcium and the store', 'DAG and protein kinase C'],
        text: 'The same kind of receptor on a different G protein switches on phospholipase C, which cuts a membrane lipid into IP\u2083 and DAG. IP\u2083 opens the calcium store; DAG stays in the membrane and, with that calcium, switches on protein kinase C. This is how TRH, GnRH, angiotensin II, oxytocin and alpha-1 receptors act.' },
      { at: 0.58, name: 'JAK-STAT: the shortest way to the gene', look: ['Growth hormone (or prolactin)', 'JAK and STAT'],
        text: 'The receptor has no kinase of its own: Janus kinases bound to its tails do the work, and the STAT proteins they phosphorylate go straight to the nucleus and act as transcription factors. Growth hormone, prolactin, erythropoietin, leptin and the interleukins use it.' },
      { at: 0.7, name: 'Guanylyl cyclase: cGMP', look: ['ANP (atrial natriuretic peptide)', 'Guanylyl cyclase receptor (NPR-A)', 'Nitric oxide and soluble guanylyl cyclase', 'cGMP and protein kinase G'],
        text: 'ANP from the stretched atria binds a receptor whose inner end is itself a guanylyl cyclase; nitric oxide from the vessel lining crosses the membrane and switches on a soluble guanylyl cyclase inside. Both make cGMP, which switches on protein kinase G: smooth muscle relaxes and the kidney loses salt. Nitrates give NO; sildenafil keeps cGMP from being broken down (PDE5).' },
      { at: 0.83, name: 'Receptors inside the cell', look: ['Steroid hormone and its receptor', 'Thyroid hormone receptor', 'Nucleus and its DNA'], deeper: 'µ:dna',
        text: `A steroid crosses the membrane, frees its receptor from the chaperones that hold it, and the pair enters the nucleus and binds its response element. Thyroid hormone\u2019s receptor is on the DNA already, holding the gene off until the hormone arrives. Both make new protein, so they act over hours and their effects outlast the hormone, even when, like aldosterone (half-life under ${R.ALDO_HALF_MIN} minutes), the hormone itself is soon gone from the blood.` },
    ],
    tracks: [
      lit('Receptor tyrosine kinase (insulin receptor)', [0.4, 0.8, 1], 0.07, 0.12, 0.18, 0.23),
      lit('IRS, PI3K and Akt', [0.45, 0.85, 1], 0.12, 0.15, 0.2, 0.24),
      lit('GLUT4 carriers', [0.5, 1, 0.7], 0.15, 0.18, 0.21, 0.25),
      lit('Gs and adenylate cyclase', [1, 0.7, 0.3], 0.2, 0.24, 0.31, 0.35),
      lit('cAMP and protein kinase A', [1, 0.85, 0.4], 0.24, 0.27, 0.33, 0.36),
      lit('Gi: the brake on adenylate cyclase', [0.45, 0.75, 1], 0.32, 0.36, 0.43, 0.47),
      lit('Gq and phospholipase C', [1, 0.45, 1], 0.44, 0.48, 0.55, 0.59),
      lit('IP\u2083, calcium and the store', [0.5, 0.85, 1], 0.47, 0.5, 0.56, 0.6),
      lit('DAG and protein kinase C', [1, 0.7, 0.55], 0.48, 0.51, 0.56, 0.6),
      lit('JAK and STAT', [0.5, 1, 0.45], 0.56, 0.6, 0.68, 0.72),
      lit('Guanylyl cyclase receptor (NPR-A)', [1, 0.5, 0.55], 0.68, 0.72, 0.8, 0.84),
      lit('Nitric oxide and soluble guanylyl cyclase', [0.75, 0.55, 1], 0.7, 0.74, 0.8, 0.84),
      lit('cGMP and protein kinase G', [1, 0.7, 0.75], 0.72, 0.75, 0.81, 0.85),
      lit('Steroid hormone and its receptor', [1, 0.85, 0.45], 0.81, 0.86, 0.97, 1),
      lit('Thyroid hormone receptor', [1, 0.6, 0.4], 0.85, 0.89, 0.97, 1),
      lit('Nucleus and its DNA', [0.7, 0.6, 1], 0.87, 0.9, 0.97, 1, 0.5),
      { kind: 'flow', name: 'Insulin arriving (a marker)', paths: [down(X.rtk, T / 2 + R.RTK_DRAWN[0] + 14, T / 2 + R.RTK_DRAWN[0] + 3)], count: 2, radius: 1.6 * U, colors: [[0.35, 0.9, 1]], emit: [0.07, 0.1], life: 0.05, brightness: 1.4 },
      { kind: 'flow', name: 'cAMP spreading through the cell (a marker)', paths: [down(X.gs + 9.5, -T / 2 - 6, -T / 2 - 26, 2)], count: 8, radius: 1 * U, colors: [[1, 0.85, 0.35]], emit: [0.24, 0.32], life: 0.08, spread: 4 * U, brightness: 1.4 },
      { kind: 'flow', name: 'IP\u2083 going to the store (a marker)', paths: [[[X.gq - 9.5, -T / 2 - 6, -2], [X.gq - 13, -T / 2 - 16, 0], [X.gq - 16, -T / 2 - 24, 0]]], count: 6, radius: 1 * U, colors: [[0.5, 0.85, 1]], emit: [0.48, 0.56], life: 0.08, brightness: 1.4 },
      { kind: 'flow', name: 'Calcium leaving the store (a marker)', paths: [[[X.gq - 16, -T / 2 - 24, 0], [X.gq - 10, -T / 2 - 16, 4], [X.gq - 5, -T / 2 - 8, 4]]], count: 8, radius: 0.8 * U, colors: [[0.6, 0.95, 1]], emit: [0.5, 0.58], life: 0.08, spread: 3 * U, brightness: 1.5 },
      { kind: 'flow', name: 'Nitric oxide crossing the membrane (a marker)', paths: [[[X.gc + 9.5, T / 2 + 9, -4], [X.gc + 8.5, 0, -4], [X.gc + 8.5, -T / 2 - 11, -4]]], count: 6, radius: 0.8 * U, colors: [[0.8, 0.6, 1]], emit: [0.7, 0.78], life: 0.07, brightness: 1.5 },
      { kind: 'flow', name: 'cGMP spreading (a marker)', paths: [down(X.gc, -T / 2 - 6, -T / 2 - 24, 2)], count: 8, radius: 1 * U, colors: [[1, 0.6, 0.65]], emit: [0.72, 0.8], life: 0.08, spread: 4 * U, brightness: 1.4 },
      { kind: 'flow', name: 'STAT going to the nucleus (a marker)', paths: [[[X.jak + 9, -T / 2 - 22, 1], [X.jak + 4, -D - 10, 3], [X.jak, -D - 26, 2]]], count: 3, radius: 1.8 * U, colors: [[0.5, 1, 0.45]], emit: [0.6, 0.7], life: 0.1, brightness: 1.4 },
      { kind: 'flow', name: 'A steroid crossing to the nucleus (a marker)', paths: [[[X.nuc + 6, T / 2 + 12, 0], [X.nuc + 2, -T / 2 - 12, 0], [X.nuc, -T / 2 - 20, 0], [X.nuc - 4, -D - 26, 1.5]]], count: 3, radius: 1.3 * U, colors: [[1, 0.85, 0.45]], emit: [0.83, 0.95], life: 0.12, brightness: 1.4 },
      {
        kind: 'readout', note: 'Steady values from endocrine texts; nothing here is computed, and no shape in this scene is measured.',
        items: [
          { label: 'Chains shown', unit: '', text: 'seven' },
          { label: 'Aldosterone half-life', unit: 'min', text: `under ${R.ALDO_HALF_MIN}` },
          { label: 'cAMP or calcium answer', unit: 's', text: `about ${SIG.FAST_S}` },
          { label: 'New-protein answer', unit: 'h', text: `about ${SIG.SLOW_H}` },
          { label: 'Membrane', unit: 'nm', text: String(R.THICK) },
          { label: 'Which hormones cross it', unit: '', text: 'steroid, thyroid, vitamin D (and NO)' },
        ],
      },
    ],
  };
}

export const scene: MicroScene = {
  key: 'receptors', title: 'Hormone receptors: the main kinds', view: [0.05, 0.25, 1], study: ['endocrine'], build: receptors, motion: signalling(), first: 'Cell membrane', wide: 1.1,
  names: ["Cell membrane", "Insulin", "Receptor tyrosine kinase (insulin receptor)", "IRS, PI3K and Akt", "GLUT4 carriers", "Adrenaline (on a beta receptor)", "Gs and adenylate cyclase", "cAMP and protein kinase A", "A Gi hormone (noradrenaline on alpha-2, ACh on M2)", "Gi: the brake on adenylate cyclase", "A Gq hormone (TRH, GnRH, angiotensin II)", "Gq and phospholipase C", "IP\u2083, calcium and the store", "DAG and protein kinase C", "Growth hormone (or prolactin)", "JAK and STAT", "ANP (atrial natriuretic peptide)", "Guanylyl cyclase receptor (NPR-A)", "Nitric oxide and soluble guanylyl cyclase", "cGMP and protein kinase G", "Steroid hormone and its receptor", "Thyroid hormone receptor", "Nucleus and its DNA"],
  of: () => false,
  blurb: 'Why one hormone acts in seconds and another in hours: the receptor tyrosine kinase of insulin, Gs to cAMP and Gi against it, Gq to IP\u2083, DAG and calcium, JAK-STAT, guanylyl cyclase to cGMP (ANP, nitric oxide), and the steroid and thyroid receptors that work on the DNA. Drawn as a diagram, not from measured structures.',
};
