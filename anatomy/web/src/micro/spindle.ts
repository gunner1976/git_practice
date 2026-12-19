import * as THREE from 'three';
import { blob, merge, V, tube, rng, type MicroPart, type MicroScene, type Motion, type Track, type Vec3 } from './kit.ts';
import { GROUP, HUMAN_GROUP_I } from '../bodymotion/fibres.ts';

/**
 * The two sense organs of muscle, side by side: a muscle spindle lying among the working fibres (in parallel with
 * them) and a Golgi tendon organ at the muscle-tendon junction (in series with them). Lengths are in micrometres and
 * are then enlarged by one factor, so the organs keep their proportions to each other and to a working fibre.
 * "measured": checked against the source named; "reference": the usual value of texts, not checked against a paper in
 * this pass.
 */
const S = {
  /** metres of the scene per micrometre: 60 times life size */
  U: 6e-5,
  /** the spindle, with its capsule: long, and across at the equator. reference: 4 to 10 mm long and about 80 to 200 µm across in limb muscles (Kandel, Principles of Neural Science, ch. 31). A measured human figure for one muscle: the encapsulated part of platysma spindles ran from 1.3 to 5.4 mm (median 2.5 mm, 66 spindles; Journal of Anatomy 2018, 232:146; https://pmc.ncbi.nlm.nih.gov/articles/PMC5735052/) */
  SPINDLE: [6000, 180] as [number, number],
  /** the intrafusal fibres: nuclear bag across, nuclear chain across. reference: bag fibres about 20 to 25 µm, chain fibres about 10 to 12 µm at the equator (Kandel ch. 31) */
  BAG: 24, CHAIN: 11,
  /** how many intrafusal fibres one human spindle holds. measured: 434 intrafusal fibres in 54 sectioned spindles of human biceps brachii, which is 8.0 a spindle, and 2,455 in 241 sectioned spindles of masseter, 10.2 a spindle (Österlund's counts, as given by Thornell and others 2015, J Anat 227:136; https://pmc.ncbi.nlm.nih.gov/articles/PMC4523317/). Texts give four to eight, two or three of them bag fibres */
  FIBRES: [8.0, 10.2] as [number, number],
  /** how much thicker across than life everything is drawn. A choice: a spindle is 33 times longer than it is wide and a muscle fibre a thousand times, so at true proportions the whole scene is a few hairs on a phone. Lengths along the muscle are true (and so is the scale bar, which measures across the screen); every thickness across the muscle is drawn four times too thick, and the scene says so */
  THICK_DRAWN: 4,
  /** a working (extrafusal) muscle fibre, across. measured: human muscle fibres are commonly 40 to 80 µm across (as in the skeletal muscle fibre scene) */
  EXTRA: 55,
  /** the Golgi tendon organ: long, and across. reference: about 1 mm long and about 100 to 120 µm across (Kandel ch. 31) */
  GTO: [1000, 120] as [number, number],
  /** how many working fibres end in one tendon organ. measured: the collagen bundle of a tendon organ is joined to a fascicle of about 5 to 25 muscle fibres, from several motor units, and one organ can signal the twitch of one of the 10 to 15 motor units that feed it (Jami 1988, Arch Int Physiol Biochim; https://pubmed.ncbi.nlm.nih.gov/2463816/; read as its abstract) */
  GTO_FIBRES: [5, 25] as [number, number],
  /** the nerve fibres, across (µm), and how fast they conduct (m/s): Ia, II, Ib, gamma, alpha. The afferent speeds are the shared table (../bodymotion/fibres.ts: Henley, Foundations of Neuroscience, Table 21.1, opened: group I 80-120 m/s at 13-20 µm, group II 35-75 m/s at 6-12 µm; the classical cat values), the same the Nerve signals motion shows; the diameters drawn (15 and 9 µm, 16 for Ib) lie inside those ranges. reference: gamma motor 2-8 µm at 12-48 m/s (the classical table of fibre groups, Kandel ch. 31, not opened here; measured in the cat). The alpha speed shown is the human one: healthy motor conduction velocities 50.1 (tibial) to 60.6 (ulnar) m/s (Alanazy et al. 2020, Table 2, the figures the Nerve signals motion uses; https://pmc.ncbi.nlm.nih.gov/articles/PMC8015621/).
   *  So that the speeds beside that human α value are human too, Ia and Ib are shown with the human group I speeds (HUMAN_GROUP_I in ../bodymotion/fibres.ts: Macefield et al. 1989, the fastest muscle afferents of the tibial to the median nerve); the cat's classical 80–120 m/s is named beside them. Group II and gamma have no human figure here and stay the cat's, labelled so */
  IA: [15, ...HUMAN_GROUP_I.v] as number[], II: [9, ...GROUP.II.v] as number[], IB: [16, ...HUMAN_GROUP_I.v] as number[], GAMMA: [5, 12, 48] as number[], ALPHA: [14, 50, 61] as number[],
  /** the classical (cat) group I speeds, named beside the human ones */
  IA_CAT: [...GROUP.I.v] as number[],
};

function spindle() {
  const { U } = S, rand = rng(53), L = S.SPINDLE[0], W = S.SPINDLE[1], half = L / 2;
  /** a fusiform shell about the x axis: widest in the middle */
  const fusiform = (len: number, wide: number, power: number, seg = 26, open = false) => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= seg; i++) { const t = i / seg; pts.push(new THREE.Vector2(Math.max(1e-4, (wide / 2) * Math.sin(Math.PI * t) ** power), -len / 2 + t * len)); }
    return new THREE.LatheGeometry(pts, open ? 20 : 16, 0, open ? Math.PI * 1.35 : Math.PI * 2).rotateZ(-Math.PI / 2);
  };
  const capsule = fusiform(L, W, 0.42, 26, true).rotateX(-0.5);
  // the intrafusal fibres: two nuclear bag fibres (their nuclei heaped at the equator) and five nuclear chain fibres
  const bags: THREE.BufferGeometry[] = [], chains: THREE.BufferGeometry[] = [], nuclei: THREE.BufferGeometry[] = [];
  const bagAt: [number, number][] = [[0, 26], [0, -26]], chainAt: [number, number][] = [[34, 10], [-34, 10], [30, -16], [-30, -16], [0, 0]];
  for (const [z, y] of bagAt) {
    const g: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 24; i++) { const t = i / 23, x = -half + t * L, r = (S.BAG / 2) * (0.55 + 0.45 * Math.sin(Math.PI * t) ** 0.3) * (Math.abs(x) < 420 ? 1.45 : 1); g.push(blob(L / 46, r, r, x, y, z, 7)); }
    bags.push(merge(g));
    for (let i = 0; i < 26; i++) nuclei.push(blob(22, 7, 7, (rand() - 0.5) * 620, y + (rand() - 0.5) * S.BAG * 0.5, z + (rand() - 0.5) * S.BAG * 0.5, 6));
  }
  for (const [z, y] of chainAt) {
    const len = L * 0.52, g: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 18; i++) { const t = i / 17, x = -len / 2 + t * len, r = (S.CHAIN / 2) * (0.7 + 0.3 * Math.sin(Math.PI * t) ** 0.3); g.push(blob(len / 34, r, r, x, y, z, 6)); }
    chains.push(merge(g));
    for (let i = 0; i < 9; i++) nuclei.push(blob(16, 5, 5, -300 + (i / 8) * 600, y, z, 6));
  }
  // the primary (Ia) ending: a spiral round the equator of every intrafusal fibre, from one axon
  const ia: THREE.BufferGeometry[] = [], iaR = S.IA[0] / 2;
  ia.push(tube([V(-half - 3600, 1500, 900), V(-half - 1500, 900, 520), V(-half - 300, 260, 160), V(-220, 60, 40)], iaR, 7, 4));
  for (const [z, y] of [...bagAt, ...chainAt]) {
    const r = ((z === 0 && y === 0 ? S.CHAIN : bagAt.some(([bz, by]) => bz === z && by === y) ? S.BAG : S.CHAIN) / 2) * 1.5 + iaR;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 54; i++) { const a = (i / 54) * Math.PI * 5.5, x = -260 + (i / 54) * 520; pts.push(V(x, y + Math.cos(a) * r, z + Math.sin(a) * r)); }
    ia.push(tube(pts, iaR * 0.8, 5, 3), tube([V(-220, 60, 40), V(-250, y * 0.6, z * 0.6), pts[0]], iaR * 0.7, 5, 3));
  }
  // the secondary (II) endings: sprays just beside the equator, on the chain fibres mostly
  const ii: THREE.BufferGeometry[] = [], iiR = S.II[0] / 2;
  ii.push(tube([V(-half - 3600, 1180, -1000), V(-half - 1200, 680, -560), V(-700, 300, -220), V(700, 150, -60)], iiR, 6, 4));
  for (const [z, y] of chainAt.slice(0, 4)) for (const sx of [-1, 1]) {
    const x0 = sx * 760, pts = [V(700, 150, -60), V(x0 * 0.9, y * 0.7 + 60, z * 0.7 - 30), V(x0, y, z)];
    ii.push(tube(pts, iiR * 0.7, 5, 3));
    for (let k = 0; k < 3; k++) ii.push(tube([V(x0, y, z), V(x0 + (k - 1) * 90, y * 1.25 + (k - 1) * 20, z * 1.25)], iiR * 0.5, 4, 2));
  }
  // the gamma motor endings: on the striated poles of the intrafusal fibres
  const gam: THREE.BufferGeometry[] = [], gR = S.GAMMA[0] / 2;
  gam.push(tube([V(-half - 3600, -1500, 700), V(-half - 1400, -1000, 420), V(-half - 200, -420, 180), V(-half + 600, -120, 60)], gR, 6, 4));
  for (const sx of [-1, 1]) for (const [z, y] of [...bagAt, chainAt[0], chainAt[1]]) {
    const x = sx * half * 0.72, p0 = V(-half + 600, -120, 60);
    gam.push(tube([p0, V(x * 0.6, y * 0.5 - 120, z * 0.5), V(x, y, z)], gR * 0.8, 5, 3), blob(90, 14, 14, x, y, z, 6));
  }
  // the working fibres round about, running on into the tendon, with a tendon organ in series with some of them
  const X0 = -half - 4200, XT = half + 3400, extra: THREE.BufferGeometry[] = [];
  const ring: [number, number][] = [[150, 150], [-150, 160], [170, -150], [-165, -145], [0, 215], [0, -210], [230, 0], [-235, 10]];
  for (const [z, y] of ring) extra.push(new THREE.CylinderGeometry(S.EXTRA / 2, S.EXTRA / 2, XT - X0, 10, 1).rotateZ(Math.PI / 2).translate((X0 + XT) / 2, y, z));
  const GX = XT + S.GTO[0] / 2 + 150, gto = fusiform(S.GTO[0], S.GTO[1], 0.5, 20, true).rotateX(-0.6).translate(GX, 0, 0);
  // inside it: braided collagen bundles, with the Ib fibre's flattened endings between them
  const coll: THREE.BufferGeometry[] = [], ib: THREE.BufferGeometry[] = [], ibR = S.IB[0] / 2;
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2, r = 26 + (k % 3) * 9, pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12, x = GX - S.GTO[0] / 2 + t * S.GTO[0], tw = a + t * 1.5, rr = r * (0.35 + 0.65 * Math.sin(Math.PI * t) ** 0.4); pts.push(V(x, Math.cos(tw) * rr, Math.sin(tw) * rr)); }
    coll.push(tube(pts, 9, 5, 3));
  }
  ib.push(tube([V(-half - 3600, -1180, -900), V(GX - S.GTO[0], -700, -420), V(GX - S.GTO[0] / 2 - 120, -220, -120), V(GX - 300, -40, -20)], ibR, 7, 4));
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2, x = GX - 200 + (k % 3) * 160, r = 30 + (k % 2) * 10;
    ib.push(tube([V(GX - 300, -40, -20), V(x - 90, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5), V(x, Math.cos(a) * r, Math.sin(a) * r)], ibR * 0.45, 5, 3));
    for (let j = 0; j < 2; j++) ib.push(blob(55, 16, 5, x + j * 70, Math.cos(a + 0.3 * j) * r, Math.sin(a + 0.3 * j) * r, 6));
  }
  const tendon: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, r = 70 + (k % 3) * 55; tendon.push(tube([V(GX + S.GTO[0] / 2 - 60, Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6), V(GX + S.GTO[0], Math.cos(a) * r, Math.sin(a) * r), V(GX + S.GTO[0] * 2.1, Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8)], 22, 5, 3)); }
  const alpha = merge([tube([V(X0 - 1800, -1900, 1300), V(X0 + 400, -900, 700), V(-half - 1200, -330, 330), V(-half + 200, -215, 200)], S.ALPHA[0] / 2, 7, 4),
    ...ring.slice(0, 5).map(([z, y]) => tube([V(-half + 200, -215, 200), V(-half + 900, y * 0.8, z * 0.8), V(-half + 1400, y, z)], S.ALPHA[0] / 2 * 0.7, 5, 3)),
    ...ring.slice(0, 5).map(([z, y]) => blob(70, 26, 26, -half + 1400, y, z, 7))]);

  const lift = 1.2, K = S.THICK_DRAWN;
  // lengths along the muscle (x) are at the scene's own scale; thicknesses across it (y, z) are drawn K times too thick,
  // so that organs 33 and 1,000 times longer than they are wide can be read. The motion stretches its own y and z likewise
  const fin = (g: THREE.BufferGeometry) => g.scale(U, U * K, U * K).translate(0, lift, 0), at = (v: THREE.Vector3) => new THREE.Vector3(v.x * U, v.y * U * K + lift, v.z * U * K);
  const mm = (v: number) => `${+(v / 1000).toPrecision(2)} mm`, um = (v: number) => `${v} µm`;
  const speed = (f: number[]) => `${um(f[0])} · ${f[1]}\u2013${f[2]} m/s`;
  const parts: MicroPart[] = [
    { id: 'micro-sp-extra', name: 'Working muscle fibres', kind: `extrafusal · ${um(S.EXTRA)} across`, cls: 'muscle', color: [0.64, 0.282, 0.254], geometry: fin(merge(extra)), label: at(V(-half * 0.2, 215, 0)),
      clue: 'The fibres that do the pulling. The spindle lies alongside them, so it is stretched when they are stretched and slackens when they shorten.',
      description: 'The ordinary (extrafusal) fibres of the muscle, driven by alpha motor neurons. The spindle lies in parallel with them: stretching the muscle stretches the spindle, and shortening the muscle unloads it. The tendon organ lies in series with them, at their far end, so it is loaded by whatever force they make, whether the muscle shortens or not. That difference in geometry is the whole difference between the two senses: length against tension.' },
    { id: 'micro-sp-capsule', name: 'Spindle capsule', kind: `${mm(S.SPINDLE[0])} long, ${um(S.SPINDLE[1])} across`, cls: 'organ', color: [0.55, 0.52, 0.42], geometry: fin(capsule), open: true, label: at(V(-half * 0.45, W / 2, 0)),
      clue: 'A sleeve of connective tissue shaped like a weaver\u2019s bobbin, fluid inside, lying among the working fibres. It is named for that shape, and what it holds is a stretch receptor.',
      description: `A fluid-filled sleeve of connective tissue, ${mm(S.SPINDLE[0])} long here and ${um(S.SPINDLE[1])} across at the middle, cut open in this drawing. Inside it are the intrafusal fibres, the sensory endings coiled on them and the gamma motor endings on their ends. Human spindles hold about ${S.FIBRES[0]} intrafusal fibres each (biceps brachii, counted) to ${S.FIBRES[1]} (masseter): muscles for fine or postural control hold more spindles than the big movers.` },
    { id: 'micro-sp-bag', name: 'Nuclear bag fibres', kind: `${um(S.BAG)} across · nuclei heaped at the middle`, cls: 'muscle', color: [0.64, 0.4, 0.36], geometry: fin(merge(bags)), label: at(V(0, 26 + S.BAG, 26)),
      clue: 'The fatter of the two kinds of fibre inside the capsule. Their nuclei are crowded into a swelling at the middle, which has no contractile filaments, so that middle stretches easily.',
      description: 'Intrafusal fibres whose nuclei are heaped in a bag-like swelling at the equator. There are usually two: a dynamic bag (bag1), which reports how fast the muscle is being stretched, and a static bag (bag2), which reports how far. The equator has no contractile filaments, so when the poles are made to contract the middle is pulled out, which is how the gamma system sets the sensitivity of the receptor. Both kinds of fibre are far thinner and shorter than a working fibre and add nothing to the force of the muscle.' },
    { id: 'micro-sp-chain', name: 'Nuclear chain fibres', kind: `${um(S.CHAIN)} across · nuclei in single file`, cls: 'muscle', color: [0.64, 0.492, 0.41], geometry: fin(merge(chains)), label: at(V(0, 10 + S.CHAIN, 34)),
      clue: 'The thinner, shorter fibres inside the capsule, with their nuclei in a single row along the middle. They report length rather than the speed of stretch.',
      description: 'The thinner intrafusal fibres, with their nuclei in a single row along the equator; about five or six to a spindle in man. They are static: their endings report how long the muscle is, not how fast it is changing. They are shorter than the bag fibres and often attached to them rather than to the capsule ends.' },
    { id: 'micro-sp-nuclei', name: 'Intrafusal nuclei', kind: 'what gives the two fibres their names', cls: 'organ', color: [0.4, 0.35, 0.55], geometry: fin(merge(nuclei)), label: at(V(300, 26, 0)),
      clue: 'Heaped into a swelling in one kind of fibre and strung out in a line in the other. That is the only reason for the two names.',
      description: 'The nuclei of the intrafusal fibres: crowded into the equatorial swelling of the bag fibres (up to about a hundred in one), and in single file along the chain fibres. They mark the stretch-sensitive middle, where the sensory endings coil and where there are no contractile filaments.' },
    { id: 'micro-sp-ia', name: 'Primary (Ia) ending', kind: `annulospiral · ${speed(S.IA)} (human)`, cls: 'nerve', color: [0.16, 0.352, 0.64], geometry: fin(merge(ia)), label: at(V(-220, 60 + S.BAG, 40)),
      clue: 'One large, fast nerve fibre that winds like a spring round the middle of every fibre inside the capsule. It fires hardest while the muscle is being stretched, and it is the afferent limb of the knee jerk.',
      description: `One large myelinated axon (group Ia, ${speed(S.IA)} in human limb nerves; ${S.IA_CAT[0]}\u2013${S.IA_CAT[1]} m/s in the classical cat table) that enters the capsule and winds in spirals round the equator of every intrafusal fibre: the annulospiral ending. It answers both to how far the muscle is stretched and, strongly, to how fast (its dynamic answer comes from the dynamic bag fibre). In the cord it ends directly on the alpha motor neurons of its own muscle: the one synapse of the monosynaptic stretch reflex, which the tendon hammer tests. It also excites synergists, and through an inhibitory interneuron it silences the antagonist (reciprocal inhibition).` },
    { id: 'micro-sp-ii', name: 'Secondary (II) endings', kind: `flower-spray · ${speed(S.II)} (cat)`, cls: 'nerve', color: [0.236, 0.539, 0.64], geometry: fin(merge(ii)), label: at(V(760, 10 + S.CHAIN * 1.6, 34)),
      clue: 'Smaller, slower nerve branches that spray out just to either side of the middle, mostly on the thinner fibres. They report how long the muscle is, and hardly answer to the speed of stretch.',
      description: `Group II axons (${speed(S.II)}, the classical cat values) that end in sprays just to either side of the equator, chiefly on the chain fibres. They are static: their firing follows muscle length and changes little with the speed of stretch. In the cord they act mostly through interneurons, and have a part in the tone of posture.` },
    { id: 'micro-sp-gamma', name: 'Gamma motor endings', kind: `to the poles · ${speed(S.GAMMA)} (cat)`, cls: 'nerve', color: [0.64, 0.438, 0.135], geometry: fin(merge(gam)), label: at(V(-half * 0.72, -120 - 60, 60)),
      clue: 'Small nerve fibres from the front horn that end on the striated ends of the fibres inside the capsule, not on the working muscle. Their job is to keep the receptor taut while the muscle shortens.',
      description: `Gamma (fusimotor) motor neurons, small cells of the ventral horn whose thin axons (${speed(S.GAMMA)}, measured in the cat) end only on the contractile poles of the intrafusal fibres. Contracting the poles pulls out the sensory middle and so sets the sensitivity of the spindle. In almost every voluntary movement the brain drives alpha and gamma motor neurons together (alpha-gamma coactivation): without it the spindle would fall slack as the muscle shortened and would stop reporting. Dynamic gamma axons go to the dynamic bag fibre, static ones to the static bag and the chains. About a third of the motor fibres of a muscle nerve are gamma.` },
    { id: 'micro-sp-alpha', name: 'Alpha motor endings', kind: `to the working fibres · ${speed(S.ALPHA)} (human)`, cls: 'nerve', color: [0.64, 0.236, 0.168], geometry: fin(alpha), label: at(V(-half + 1400, -215, 215)),
      clue: 'The large nerve fibres that make the muscle pull, ending in neuromuscular junctions on the working fibres. One of them with all the fibres it drives is a single unit of contraction.',
      description: 'Alpha motor neurons: large ventral horn cells whose axons end at neuromuscular junctions on the working fibres. One alpha motor neuron with all the fibres it supplies is a motor unit (a few fibres in an eye muscle, a thousand in a calf). The Ia fibre of the spindle excites these cells directly; the Ib fibre of the tendon organ inhibits them through an interneuron.' },
    { id: 'micro-sp-gto', name: 'Golgi tendon organ', kind: `${mm(S.GTO[0])} long, ${um(S.GTO[1])} across · in series`, cls: 'organ', color: [0.6, 0.58, 0.45], geometry: fin(gto), open: true, label: at(V(GX, S.GTO[1] / 2, 0)),
      clue: 'A small capsule strung between the muscle and the cord that attaches it to bone, in series with the fibres, which reports force rather than length. Through the cord it usually damps its own muscle.',
      description: `A spindle-shaped capsule, about ${mm(S.GTO[0])} long, at the muscle-tendon junction, cut open here. The ends of about ${S.GTO_FIBRES[0]} to ${S.GTO_FIBRES[1]} working fibres, from several motor units, attach to the braided collagen inside it, and the tendon takes it on from the other side: the organ lies in series with the muscle. It is loaded by force, not by length, and it is sensitive: one organ can report the twitch of a single motor unit of its fascicle.` },
    { id: 'micro-sp-collagen', name: 'Collagen bundles', kind: 'braided inside the organ', cls: 'tendon', color: [0.64, 0.602, 0.467], geometry: fin(merge(coll)), label: at(V(GX, 44, 20)),
      clue: 'Inside the capsule the strands are braided together. When the muscle pulls they are drawn straight and squeeze what lies between them: that squeeze is the stimulus.',
      description: 'Collagen fibre bundles that braid together inside the capsule. When the muscle pulls, the braid is drawn straight and pinches the nerve endings woven between its strands: the mechanical step that makes the receptor fire. A receptor that works by squeezing, not by stretching along its own length, which is why it reports tension.' },
    { id: 'micro-sp-ib', name: 'Ib ending', kind: `between the strands · ${speed(S.IB)} (human, group I)`, cls: 'nerve', color: [0.371, 0.236, 0.64], geometry: fin(merge(ib)), label: at(V(GX - 300, -40 - 70, -20)),
      clue: 'The nerve fibre of the tendon organ. It loses its myelin inside the capsule and ends as flat leaves between the collagen strands, and in the cord it acts through an inhibitory interneuron on its own muscle.',
      description: `One large axon (group Ib, ${speed(S.IB)}: the human group I range, which includes Ib) enters the capsule, loses its myelin, branches and ends as flattened leaves between the collagen strands. Its firing follows the active force of the fibres attached to it, and above all how fast that force changes. In the cord it excites an inhibitory interneuron that holds down the alpha motor neurons of the same muscle (autogenic inhibition, the inverse myotatic reflex) while exciting the antagonist: the opposite wiring to the Ia fibre of the spindle. It signals active force continuously and sensitively (one motor unit's twitch can excite it), and in the cord its effect depends on the task: at rest it inhibits its own muscle, but during walking it can excite it. The old view of a high-threshold reflex that protects the tendon is no longer held, and the clasp-knife of a spastic limb is now put down mainly to other muscle afferents (groups II to IV).` },
    { id: 'micro-sp-tendon', name: 'Tendon', kind: 'collagen in parallel bundles', cls: 'tendon', color: [0.64, 0.618, 0.524], geometry: fin(merge(tendon)), label: at(V(GX + S.GTO[0] * 1.3, 125, 0)),
      clue: 'The cord of collagen that carries the muscle\u2019s pull to the bone. The force sensor sits where it meets the muscle.',
      description: 'The tendon: parallel bundles of type I collagen, carrying the muscle\'s force to the bone. Tendon organs sit where muscle fibres end in it. Tendon itself is shown cell by cell in the cartilage and tendon scene.' },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6)} times life size along the muscle, which is the direction the scale bar measures. The spindle is ${mm(S.SPINDLE[0])} long and ${um(S.SPINDLE[1])} across, the tendon organ ${mm(S.GTO[0])} long and ${um(S.GTO[1])} across, and a working fibre ${um(S.EXTRA)} across: those are the measured sizes. Across the muscle everything is drawn ${S.THICK_DRAWN} times too thick, because a spindle is 33 times longer than it is wide and a muscle fibre a thousand times, and at true proportions the whole scene would be a few hairs on a phone. Lengths are true; thicknesses are ${S.THICK_DRAWN} times over.`,
    'Drawn, not scanned: every shape here is built to the sizes in the table above. The number of each kind of fibre is the usual one (two bag, five chain here), and where each lies within the capsule is a drawing choice.',
    'Off scale: the nerve fibres are drawn at their true thickness, but their myelin is not drawn; a real spindle is supplied by one Ia axon and one or two group II axons, which is what is drawn, and by several gamma axons, of which four are drawn. One muscle holds tens to hundreds of spindles.',
    'Simplified: the capsule is cut away to show the inside; its fluid, the inner capsule round the equator, the blood vessels, and the attachment of the chain fibres to the bag fibres are not drawn.',
  ];
  return { parts, facts };
}

/**
 * The stretch reflex, the gamma system and autogenic inhibition, as motion: a diagram of the order of events on the
 * parts of this scene. The time from the tap to the muscle's answer is from a source (the same figure the spinal cord
 * scene uses); how it is shared between the steps, and the later steps, are shown at lengths chosen for reading, so
 * the motion is labelled schematic.
 */
const REFLEX = {
  /** from the tap on the patellar tendon to the start of the answer in the thigh muscle, ms. measured: 17.68 +/- 3.708 ms in the younger group (mean age 23.8) and 20.92 +/- 3.013 ms in the older, 40 healthy people (Khatun et al. 2025, Front Neurol 15:1522121; https://pmc.ncbi.nlm.nih.gov/articles/PMC11822941/). The spinal cord scene uses the same figure */
  LATENCY_MS: 18,
  /** how long the sequence plays for, seconds. A drawing choice */
  SHOWN_DRAWN: 18,
};
function stretchReflex(): Motion {
  const { U } = S, half = S.SPINDLE[0] / 2, GX = half + 3400 + S.GTO[0] / 2 + 150, K = S.THICK_DRAWN;
  // the scene draws everything K times too thick across the muscle (see the facts); the motion's own y and z follow it
  const MP = (p: Vec3[]): Vec3[] => p.map(([x, y, z]) => [x, y * K, z * K]);
  const lit = (part: string, c: Vec3, a: number, b: number, c2: number, d: number, amount = 0.75, glow = 0.6): Track => ({ kind: 'keys', part, glow, keys: [{ at: a, color: c, tint: 0 }, { at: b, color: c, tint: amount }, { at: c2, color: c, tint: amount }, { at: d, color: c, tint: 0 }] });
  /** the way out of the picture, along which each afferent and efferent runs to and from the cord */
  const away: Vec3 = [-half - 3600, 1500, 900], awayII: Vec3 = [-half - 3600, 1180, -1000], awayIb: Vec3 = [-half - 3600, -1180, -900], awayG: Vec3 = [-half - 3600, -1500, 700], awayA: Vec3 = [-half - 4200 - 1800, -1900, 1300];
  const iaPath: Vec3[] = MP([[-220, 60, 40], [-half - 300, 260, 160], [-half - 1500, 900, 520], away]);
  const iiPath: Vec3[] = MP([[700, 150, -60], [-700, 300, -220], [-half - 1200, 680, -560], awayII]);
  const ibPath: Vec3[] = MP([[GX - 300, -40, -20], [GX - S.GTO[0] / 2 - 120, -220, -120], [GX - S.GTO[0], -700, -420], awayIb]);
  const gPath: Vec3[] = MP([awayG, [-half - 200, -420, 180], [-half + 600, -120, 60], [-half * 0.72, -120, 60]]);
  const aPath: Vec3[] = MP([awayA, [-half - 4200 + 400, -900, 700], [-half - 1200, -330, 330], [-half + 1400, -215, 200]]);
  // the whole muscle is pulled longer, then shortens as it contracts: a shift along its own length
  const stretch = [0, 0.1, 1, 1, 0.9, 0.2, -0.6, -0.6, -0.2, 0, 0, 0];
  const ms = REFLEX.LATENCY_MS;
  return {
    kind: 'schematic', seconds: ms / 1000, shown: REFLEX.SHOWN_DRAWN, loop: true, span: 'From the stretch to the muscle\u2019s answer, and what follows', uneven: true,
    units: { per: U, origin: [0, 1.2, 0] },
    note: `A diagram of the order of events in the stretch reflex, the gamma system and autogenic inhibition, drawn on the parts of this scene. The dots are markers for where a nerve impulse has got to: they are drawn, not tracked, and are far larger than an axon. The cord itself is outside the picture; the one time from a source is the whole delay from the tap on the tendon to the first electrical answer of the muscle (Khatun and others 2025), the same figure the spinal cord scene uses.`,
    scale: `From a tap on the tendon to the muscle's answer takes about ${ms} ms in healthy young adults. The steps here are not shown at their true shares of that time, and the last two phases (the spindle unloading, and the tendon organ at high force) happen over the following tenths of a second, not within the ${ms} ms.`,
    phases: [
      { at: 0, name: 'The muscle is stretched', look: ['Working muscle fibres', 'Spindle capsule'],
        text: 'A tap on the tendon, or a load dropped into the hand, stretches the muscle. Because the spindle lies in parallel with the working fibres, it is stretched with them, and its equator, which has no contractile filaments, is pulled out.' },
      { at: 0.1, name: 'The primary ending fires', look: ['Primary (Ia) ending', 'Intrafusal nuclei'],
        text: 'Stretching the equator opens mechanically gated channels in the spiral ending wound round it. The Ia fibre fires a burst whose rate follows both how far and, strongly, how fast the muscle is being stretched. The slower group II endings beside it report length alone.' },
      { at: 0.26, name: 'Into the cord: one synapse', look: ['Primary (Ia) ending', 'Alpha motor endings'], deeper: 'µ:cord',
        text: 'The Ia axon runs to the cord, at about 55 to 75 m/s in human limb nerves (only a little faster than the alpha motor axon; the classical cat figure is 80 to 120), and ends directly on the alpha motor neurons of its own muscle. One synapse, two neurons: the monosynaptic stretch reflex. It also excites the synergists, and through an inhibitory interneuron it silences the antagonist.' },
      { at: 0.42, name: 'The muscle contracts', look: ['Alpha motor endings', 'Working muscle fibres'],
        text: `The alpha motor neurons fire, acetylcholine is released at the junctions, and the muscle shortens: it resists the stretch that caused it. The first electrical answer comes about ${ms} ms after the tap. This loop holds posture and muscle tone without the brain; its loss makes a limb floppy, and loss of the descending control that damps it makes the reflexes brisk (hyperreflexia).` },
      { at: 0.58, name: 'The spindle falls slack', look: ['Spindle capsule', 'Nuclear bag fibres'],
        text: 'As the muscle shortens the spindle, lying in parallel, is unloaded: its equator slackens and the Ia fibre falls silent. On its own the receptor would be blind for as long as the muscle was short.' },
      { at: 0.7, name: 'Alpha-gamma coactivation', look: ['Gamma motor endings', 'Nuclear bag fibres'],
        text: 'The cord does not drive alpha motor neurons alone. Gamma motor neurons fire with them and make the poles of the intrafusal fibres contract, which pulls the sensory middle taut again. The spindle keeps reporting throughout the movement. An older idea, that the brain drives gamma first and lets the reflex move the muscle (the follow-up servo), was not borne out: in human recordings alpha and gamma fire together.' },
      { at: 0.84, name: 'The tendon organ and autogenic inhibition', look: ['Golgi tendon organ', 'Ib ending', 'Collagen bundles'],
        text: 'Whatever the length, the force passes down the tendon through the Golgi tendon organ, which lies in series with the fibres. The braided collagen is pulled straight and pinches the Ib endings; the Ib fibre fires in step with the force. In the cord it excites an inhibitory interneuron onto the motor neurons of its own muscle: the inverse myotatic reflex. It reports force continuously; how the cord uses that signal depends on the task, and it is no longer thought of mainly as a safety reflex that makes the muscle let go.' },
    ],
    tracks: [
      { kind: 'deform', part: 'Working muscle fibres', mode: 'shift', origin: [0, 0, 0], axis: [1, 0, 0], length: 2 * half + 7600, dir: [1, 0, 0], grow: true, curve: stretch, amount: 900 },
      { kind: 'deform', part: 'Spindle capsule', mode: 'shift', origin: [-half, 0, 0], axis: [1, 0, 0], length: 2 * half, dir: [1, 0, 0], grow: true, curve: stretch, amount: 620 },
      { kind: 'deform', part: 'Nuclear bag fibres', mode: 'shift', origin: [-half, 0, 0], axis: [1, 0, 0], length: 2 * half, dir: [1, 0, 0], grow: true, curve: [0, 0.1, 1, 1, 0.9, 0.2, -0.6, -0.6, 0.1, 0.5, 0.5, 0.2], amount: 620 },
      lit('Primary (Ia) ending', [0.5, 0.85, 1], 0.06, 0.12, 0.3, 0.44),
      lit('Secondary (II) endings', [0.5, 0.95, 1], 0.1, 0.16, 0.3, 0.44, 0.5),
      lit('Alpha motor endings', [1, 0.5, 0.3], 0.3, 0.38, 0.62, 0.72),
      lit('Working muscle fibres', [1, 0.6, 0.35], 0.38, 0.46, 0.6, 0.74, 0.45),
      lit('Gamma motor endings', [1, 0.8, 0.3], 0.66, 0.72, 0.9, 0.98),
      lit('Ib ending', [0.75, 0.5, 1], 0.8, 0.86, 0.97, 1),
      lit('Collagen bundles', [1, 0.95, 0.7], 0.8, 0.86, 0.97, 1, 0.5),
      { kind: 'flow', name: 'Impulse in the Ia fibre (a marker)', paths: [iaPath], count: 3, radius: 70 * U, colors: [[0.4, 0.8, 1]], emit: [0.11, 0.14], life: 0.12, brightness: 1.5 },
      { kind: 'flow', name: 'Impulse in the group II fibres (a marker)', paths: [iiPath], count: 2, radius: 55 * U, colors: [[0.5, 0.95, 1]], emit: [0.15, 0.19], life: 0.12, brightness: 1.3 },
      { kind: 'flow', name: 'Impulse out along the alpha motor axon (a marker)', paths: [aPath], count: 3, radius: 70 * U, colors: [[1, 0.55, 0.3]], emit: [0.31, 0.35], life: 0.1, brightness: 1.5 },
      { kind: 'flow', name: 'Impulse out along the gamma motor axons (a marker)', paths: [gPath], count: 3, radius: 55 * U, colors: [[1, 0.85, 0.35]], emit: [0.67, 0.72], life: 0.12, brightness: 1.4 },
      { kind: 'flow', name: 'Impulse in the Ib fibre (a marker)', paths: [ibPath], count: 3, radius: 70 * U, colors: [[0.7, 0.5, 1]], emit: [0.82, 0.88], life: 0.12, brightness: 1.5 },
      {
        kind: 'readout', note: `Speeds: the Ia, Ib and alpha speeds are human (fastest muscle afferents ${HUMAN_GROUP_I.nerves}, Macefield et al. 1989; alpha motor conduction, Alanazy et al. 2020); group II and gamma, and the Ia figure marked cat, are the classical cat values (Henley; Kandel). The diameters are drawn inside the classical ranges; the delay is measured in healthy young adults. Nothing here is computed from a model.`,
        items: [
          { label: 'Ia fibre, human', unit: 'µm · m/s', text: `${S.IA[0]} · ${S.IA[1]}\u2013${S.IA[2]}` },
          { label: 'Alpha motor, human', unit: 'µm · m/s', text: `${S.ALPHA[0]} · ${S.ALPHA[1]}\u2013${S.ALPHA[2]}` },
          { label: 'Ia, classical (cat)', unit: 'm/s', text: `${S.IA_CAT[0]}\u2013${S.IA_CAT[1]}` },
          { label: 'Group II (cat)', unit: 'µm · m/s', text: `${S.II[0]} · ${S.II[1]}\u2013${S.II[2]}` },
          { label: 'Ib fibre, human group I', unit: 'µm · m/s', text: `${S.IB[0]} · ${S.IB[1]}\u2013${S.IB[2]}` },
          { label: 'Gamma motor (cat)', unit: 'µm · m/s', text: `${S.GAMMA[0]} · ${S.GAMMA[1]}\u2013${S.GAMMA[2]}` },
          { label: 'Tap to muscle answer', unit: 'ms', text: `about ${REFLEX.LATENCY_MS}` },
          { label: 'Intrafusal fibres a spindle', unit: 'counted', text: `${S.FIBRES[0]} (biceps) to ${S.FIBRES[1]} (masseter)` },
        ],
      },
    ],
  };
}

export const scene: MicroScene = {
  key: 'spindle', title: 'Muscle spindle and Golgi tendon organ', view: [0.15, 0.4, 1], study: ['muscular', 'nervous'], build: spindle, motion: stretchReflex(), first: 'Spindle capsule', wide: 1.3,
  names: ["Working muscle fibres", "Spindle capsule", "Nuclear bag fibres", "Nuclear chain fibres", "Intrafusal nuclei", "Primary (Ia) ending", "Secondary (II) endings", "Gamma motor endings", "Alpha motor endings", "Golgi tendon organ", "Collagen bundles", "Ib ending", "Tendon"],
  of: (o) => /muscle spindle|tendon organ/i.test(o.name),
  blurb: 'The two senses of muscle to the same scale: a spindle lying in parallel with the working fibres, which reports length and the speed of stretch, and a Golgi tendon organ in series with them, which reports force.',
};
