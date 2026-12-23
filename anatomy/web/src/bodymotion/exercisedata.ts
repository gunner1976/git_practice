/**
 * The exercises shown on the whole body (./exercise.ts): for each, its joint angles and tempo, and who works in it, with
 * how hard (surface EMG, % of a maximum voluntary isometric contraction, %MVIC) and from which study.
 *
 * How the numbers are taken.
 *  - `level` is the share of MVIC drawn as the muscle's brightness at the hardest moment of the repetition (its peak).
 *    %MVIC is the amplitude of the surface EMG over that of a maximal voluntary isometric contraction: how strongly the
 *    muscle is driven, not the force it makes (the human-muscle-rig table says so too). `basis` says how it was got:
 *     `measured`  a %MVIC a study gives (the middle of its range, at most 1), named in `src` with the study. Where
 *                 human-muscle-rig's rig/usage.yaml (© 2026 Robin Neubauer, CC BY 4.0) gives the number, `src` says
 *                 "via human-muscle-rig" and its source key (P8 = Youdas 2010).
 *     `derived`   the muscle's role in that table ("drives", "assists", "holds") turned into a level by the table's own
 *                 convention from the EMG literature (very high above 61 % MVIC, high 41–60, moderate 21–40; Youdas
 *                 2016, Ekstrom 2007, as it cites them): the middle of the band, 0.8, 0.5 and 0.3 (`ROLE_LEVEL`); in
 *                 an entry with a `bound` scaled so that drives sits at it. Not a measurement.
 *     `drawn`     no entry in that table (the hinge, heel raise, curl, triceps extension and press): this app's own
 *                 reading of the role, at the same bands. Not a measurement.
 *  - Held states: where the table has a held pose of the exercise (the chin-up's dead hang, `chin_up_hang`; the squat's
 *    bottom, `squat_bottom`), the hold at that end of the repetition takes that pose's roles (`ExSpec.holds`).
 *  - Roles: `prime` (prime mover, agonist: "drives"), `syn` (synergist: "assists"), `stab` (stabiliser or fixator:
 *    "holds": a steady activation, its contraction type computed from its length change like everyone else's), `ant` (antagonist: lengthened while the prime movers shorten, and quiet).
 *  - A muscle's length change comes from the joint angles through its moment arm at each joint it crosses (`arms`:
 *    metres, + where it moves that joint in the + direction: flexion, dorsiflexion). Those sizes are typical adult
 *    values chosen for this model (`_DRAWN` in sum: not measured on this body, not from one study), except the
 *    quadriceps (the kneecap's glide, computed on this body: ./patella.ts) and the calf (the calcaneal tendon's lever,
 *    computed on this body as the heel raise computes it: ./muscleaction.ts) and the plantarflexion arms of fibularis
 *    longus and tibialis posterior (measured in vitro, Klein 1996: ARMS_KLEIN). The whole change goes to the belly (the
 *    tendon taken as stiff) and the fibres are taken as long as the belly (parallel-fibred): both simplifications.
 *
 * Sources opened for this build (each where it is used below):
 *  ERMAN    Erman et al. 2021, Int J Environ Res Public Health 18 (8), "Assessments of ground reaction force and range
 *           of motion in terms of fatigue during the body weight squat", CC BY, PMC8069109 (full text opened): 20
 *           recreationally active men, 73 ± 27 bodyweight squats in 140.7 ± 62.3 s; the first third of the set:
 *           ROM of the hip 97°, knee 85°, ankle 21°.
 *  SU       Su et al. 2026, Front Physiol, "Neuromuscular coordination and biomechanical characteristics of push-up
 *           performance in elite and non-elite gymnasts", CC BY, PMC13881591 (full text opened): 40 male gymnasts,
 *           1.5 s down and 1.5 s up to a metronome; non-elite: elbow 94.2 ± 7.1° at the bottom, pectoralis major
 *           (clavicular) 64.7 ± 9.4 % MVIC, anterior deltoid 63.5 ± 8.6, triceps brachii (long head only) 72.8 ± 10.2 (50 ms RMS window; the paper does not say over which part of the push-up it is averaged).
 *  YOUDAS   Youdas et al. 2010, J Strength Cond Res 24:3404, pull-up, chin-up and rotational pull-up (abstract opened,
 *           PMID 21068680): 21 men and 4 women; mean %MVIC over the three exercises: latissimus dorsi 117–130,
 *           biceps brachii 78–96, infraspinatus 71–79, lower trapezius 45–56, pectoralis major 44–57, erector spinae
 *           39–41, external oblique 31–35; the elbow moved through 100.6 ± 14.5° in the chin-up.
 *  CORATELLA Coratella et al. 2023, Sports (Basel), biceps curl with three grips, CC BY, PMC10054060 (full text opened):
 *           10 bodybuilders, 8-RM; biceps, brachioradialis and anterior deltoid "regardless of the handgrip, the
 *           ascending excited all three muscles more than the descending phase" (their numbers are in figures only).
 *  EKSTROM  Ekstrom et al. 2007, J Orthop Sports Phys Ther 37:754 (abstract opened, PMID 18560185): the prone bridge
 *           on elbows and toes, like every exercise there but the lateral step-up, lunge, side bridge and quadruped arm/leg lift, kept the muscles
 *           measured below 45 % MVIC (19 men, 11 women).
 *  CONTRERAS Contreras et al. 2015, J Appl Biomech (abstract opened, PMID 26214739): a loaded back squat
 *           (10-RM, 13 trained women): mean vastus lateralis 110 % MVIC, upper gluteus maximus 29.4, lower 45.4,
 *           biceps femoris 14.9. Loaded, not bodyweight: given in the text, not used as a level.
 */

export type Role = 'prime' | 'syn' | 'stab' | 'ant';
/** a joint of the exercise model: hip flexion, knee flexion, ankle dorsiflexion, shoulder flexion (all of it, the blade's share included), elbow flexion, and the shoulder blade's upward turn */
export type J = 'hip' | 'knee' | 'ankle' | 'sh' | 'el' | 'blade';
export interface ExMuscle {
  key: string; role: Role;
  /** share of MVIC at the hardest moment */
  level: number;
  /** where the level comes from: a measured number (the study and the value it gives) or the role, in words */
  src: string; measured?: boolean;
  /** how the level was got (see the head of this file) */
  basis: 'measured' | 'derived' | 'drawn';
  /** moment arms, metres, + where it moves the joint the + way. 'quad' and 'calf': computed on this body */
  arms?: Partial<Record<J, number>>; quad?: boolean; calf?: boolean;
  /** the joint angles (degrees) at which its fibres are at their optimal length, and the source; left out, the start pose is taken as optimal (drawn) */
  optAt?: Partial<Record<J, number>>; optSrc?: string;
  /** light only these of its parts (to save the shader's slots); left out, all */
  lightParts?: string[];
}
/** typical moment arms (metres), drawn: each a round adult size, not measured on this body */
export const ARMS_DRAWN = {
  gmaxHip: -0.07, hamHip: -0.06, hamKnee: 0.03, addMagHip: -0.05, rfHip: 0.04, gastKnee: 0.02, taAnkle: 0.04,
  bicEl: 0.035, bicSh: 0.015, brachEl: 0.02, brEl: 0.05, triEl: -0.02, triSh: -0.02, deltSh: 0.025, pecSh: 0.02, latSh: -0.03, teresSh: -0.03, bladeRot: 0.06,
  deltBackSh: -0.02, coracoSh: 0.015, ancEl: -0.01,
};
const A = ARMS_DRAWN;
/** plantarflexion moment arms at the ankle (talocrural joint), metres, measured: fibularis longus 12.8 mm, tibialis posterior
 *  8.0 mm, mean over the movement (Klein, Mattys and Rooze 1996, J Biomech 29:21, in vitro, 10 legs; the triceps surae
 *  52.8 mm there). Taken from the Brookbush Institute's review of that paper (opened); the paper itself not opened. Negative:
 *  they move the ankle the − way (plantarflexion) */
export const ARMS_KLEIN = { flAnkle: -0.0128, tpAnkle: -0.008 };
/** vastus lateralis: its resting sarcomeres "near optimal length" at 50° of knee flexion, longer than optimal at 110°
 *  (Chen, Sanchez, Schnitzer and Delp 2016, J Biomech 49:2989, PMC5507365, opened; microendoscopy, in vivo) */
export const VL_OPT_KNEE = 50;
/** the role's level by the convention of human-muscle-rig's usage.yaml (`derived: {drives: 0.8, assists: 0.5, holds: 0.3}`; derived, not measured) */
export const ROLE_LEVEL = { prime: 0.8, syn: 0.5, stab: 0.3, ant: 0 } as const;
/** the role words of usage.yaml */
const YAML_ROLE = { prime: 'drives', syn: 'assists', stab: 'holds', ant: 'not listed' } as const;
/** this app's own role, no entry in usage.yaml (drawn) */
const role = (key: string, r: Role, extra: Partial<ExMuscle> = {}, from = 'drawn: this app\'s role (no entry in human-muscle-rig), at its bands'): ExMuscle => ({ key, role: r, level: ROLE_LEVEL[r], src: from, basis: 'drawn', ...extra });
/** the role from usage.yaml's entry `entry`, its level from the band (derived); `bound` scales the bands so that drives sits at it */
const der = (key: string, r: Role, entry: string, extra: Partial<ExMuscle> = {}, note = '', bound?: number): ExMuscle => ({ key, role: r,
  level: bound ? (ROLE_LEVEL[r] * bound) / ROLE_LEVEL.prime : ROLE_LEVEL[r],
  src: `derived: usage.yaml ${entry}: ${YAML_ROLE[r]}${note ? `, ${note}` : ''}${bound ? `; the band scaled so that drives sits at the ${Math.round(bound * 100)} % MVIC bound` : ''}`, basis: 'derived', ...extra });
/** a %MVIC a study gives */
const meas = (key: string, r: Role, level: number, src: string, extra: Partial<ExMuscle> = {}): ExMuscle => ({ key, role: r, level, src, measured: true, basis: 'measured', ...extra });
/** the plank's bound: P19 (Ekstrom 2007) measured the prone bridge below 45 % MVIC; usage.yaml plank `bound: 0.45` */
export const PLANK_BOUND = 0.45;

/** a held pose from usage.yaml used for one hold of the repetition: each listed muscle's role there (others keep the exercise's own, with its demand scaling) */
export interface HoldState {
  /** usage.yaml's key, and what it says of its confidence */
  pose: string; src: string;
  roles: Record<string, Role>;
  /** words for the phase card */
  text: string;
}

const VL_EXTRA: Partial<ExMuscle> = { quad: true, optAt: { knee: VL_OPT_KNEE }, optSrc: 'optimal at 50° of knee flexion, Chen 2016' };
const QUADS = (r: Role, entry?: string): ExMuscle[] => entry
  ? [der('vastus-lateralis', r, entry, VL_EXTRA, 'quads'), der('vastus-medialis', r, entry, { quad: true }, 'quads'), der('vastus-intermedius', r, entry, { quad: true }, 'quads'), der('rectus-femoris', r, entry, { quad: true, arms: { hip: A.rfHip } }, 'quads')]
  : [role('vastus-lateralis', r, VL_EXTRA), role('vastus-medialis', r, { quad: true }), role('vastus-intermedius', r, { quad: true }), role('rectus-femoris', r, { quad: true, arms: { hip: A.rfHip } })];
const HAM_KEYS = ['biceps-femoris-long', 'semitendinosus', 'semimembranosus'], HAM_ARMS = { hip: A.hamHip, knee: A.hamKnee };
const HAMS = (r: Role, entry?: string): ExMuscle[] => HAM_KEYS.map((k) => (entry ? der(k, r, entry, { arms: HAM_ARMS }, 'hamstrings') : role(k, r, { arms: HAM_ARMS })));

/** how a repetition is laid out: the start pose (p = 0) and the end pose (p = 1), and what the two movements are called */
export interface ExSpec {
  key: string; name: string;
  /** what holds the body: feet on the floor, hands on the floor, hands on a bar, or the limb moving freely */
  chain: 'closed' | 'open';
  chainWhy: string;
  kind: 'squat' | 'hinge' | 'heel' | 'pushup' | 'plank' | 'chinup' | 'curl' | 'triext' | 'press';
  /** end angles, degrees (p = 1), where they are set rather than solved */
  to: Partial<Record<J, number>>;
  from?: Partial<Record<J, number>>;
  /** seconds of life: the first movement, the second; and how long each end is held (drawn unless said) */
  tempo: { a: number; b: number; holdEnd: number; holdStart: number };
  tempoSrc: string;
  /** words for the two movements, and the end */
  aName: string; bName: string; endName: string;
  /** the kinematics: what is published, what computed, what drawn */
  kinSrc: string;
  /** the muscle whose force–length and force–velocity point is shown */
  featured: string;
  muscles: ExMuscle[];
  /** teaching lines for the phases: start, first movement, the end, second movement, after */
  teach: [string, string, string, string, string];
  /** held poses from usage.yaml for the hold at the start (p = 0) and at the end (p = 1) */
  holds?: { start?: HoldState; end?: HoldState };
  /** MoveKit's own tag for the nearest exercise in its database, and what EMG says, where they differ */
  movekit?: { name: string; note: string };
}

/** Squat: tempo. measured: 73 repetitions in 140.7 s, 1.93 s each (ERMAN); split evenly down and up, and the turns, drawn */
const SQUAT_REP = 140.72 / 73;
export const EXERCISES: ExSpec[] = [
  {
    key: 'squat', name: 'Bodyweight squat', chain: 'closed', kind: 'squat',
    chainWhy: 'Closed chain: the feet stay on the floor, so the hip, knee and ankle must all bend together, and the trunk leans to keep the weight over the feet.',
    to: { hip: 97, knee: 85, ankle: 21 },
    tempo: { holdStart: 0.1 * SQUAT_REP, a: 0.4 * SQUAT_REP, holdEnd: 0.1 * SQUAT_REP, b: 0.4 * SQUAT_REP },
    tempoSrc: 'One repetition takes 1.93 s in life (73 in 140.7 s, Erman 2021); the split between down, up and the turns is drawn.',
    aName: 'Down: quadriceps and gluteus maximus lengthen (eccentric)', bName: 'Up: the same muscles shorten (concentric)', endName: 'The bottom: the turn',
    kinSrc: 'Joint angles at the bottom from Erman et al. 2021 (20 men, the first third of a set: hip 97°, knee 85°, ankle 21° of movement from standing); the way between follows the minimum-jerk profile (drawn); the trunk\'s lean is computed so that the feet stay flat, and the body is lowered and moved so that they stay where they stand.',
    featured: 'vastus-lateralis',
    muscles: [
      ...QUADS('prime', 'squat'),
      der('gluteus-maximus', 'prime', 'squat', { arms: { hip: A.gmaxHip } }),
      der('adductor-magnus', 'prime', 'squat', { arms: { hip: A.addMagHip } }),
      ...HAMS('syn', 'squat'),
      der('soleus', 'syn', 'squat', { calf: true }),
      der('gastrocnemius', 'syn', 'squat', { calf: true, arms: { knee: A.gastKnee } }, 'both heads'),
      der('gluteus-medius', 'syn', 'squat'),
      // (adductor longus and brevis: in usage.yaml's squat, not in ours before. Their hip moment arm turns from flexor to extensor as the hip bends (it crosses over near 60–70°: textbook kinesiology, not opened), so over the squat their length changes little: no arm given, drawn as holding their length)
      der('adductor-longus', 'syn', 'squat', {}, 'no moment arm given (its sign changes with the hip angle)'),
      der('adductor-brevis', 'syn', 'squat', {}, 'no moment arm given (as adductor longus)'),
      der('erector-spinae', 'stab', 'squat'),
      der('rectus-abdominis', 'stab', 'squat'),
      der('deltoid-front', 'stab', 'squat', { arms: { sh: A.deltSh } }, 'the arms held level'),
      der('tibialis-anterior', 'stab', 'squat', { arms: { ankle: A.taAnkle } }),
    ],
    holds: { end: { pose: 'squat_bottom', src: 'usage.yaml squat_bottom (the bottom held; the same roles as its squat)', roles: {}, text: 'Held at the bottom, the table of human-muscle-rig (squat_bottom) gives the same roles as for the moving squat: the same muscles carry the body.' } },
    teach: [
      'Prime movers (agonists) make the movement; synergists help; stabilisers (fixators) hold a joint still so that the force goes where it should; antagonists oppose (OpenStax A&P 2e, 11.1). Here the knee and hip extensors are the prime movers, and the trunk muscles and the arms\' front deltoids hold.',
      'Going down is not the extensors switching off: they stay active while gravity lengthens them, lowering the body under control. That is an eccentric contraction. For the same load it needs less activation (Duchateau and Enoka 2016) and less energy (Abbott, Bigland and Ritchie 1952, J Physiol 117:380; not opened), and it is where the soreness of the next days (delayed-onset muscle soreness, DOMS) comes from (Cheung, Hume and Maxwell 2003, Sports Med 33:145; not opened).',
      'At the bottom the knee extensor moment the quadriceps must supply is largest (the readout: the weight above the knees acts farther behind them); the two-joint muscles change length less than the one-joint ones, as they shorten at one joint while they lengthen at the other: rectus femoris hardly at all, the hamstrings a few centimetres longer (their lever at the hip is the longer).',
      'Coming up, the same muscles shorten: concentric. At a steady speed the force is about the same as going down, but a shortening muscle gives less force for the same activation than a lengthening one (force–velocity), so more motor units must be recruited, small ones first and large ones after (the size principle, Henneman; OpenStax A&P 2e, 10.4).',
      'With a heavy bar the vastus lateralis can reach about 110 % MVIC and the lower gluteus maximus about 45 % (Contreras 2015, a loaded back squat); a bodyweight squat asks much less of them. The glow here is derived from the role (human-muscle-rig), not a measurement.',
    ],
    movekit: { name: 'Bodyweight Squat', note: 'MoveKit tags its Bodyweight Squat with Glutes and Quadriceps both as main groups and no helpers; EMG of the loaded squat (Contreras 2015) shows the vastus lateralis working far harder than the gluteus maximus.' },
  },
  {
    key: 'hinge', name: 'Hip hinge (Romanian deadlift, bar held)', chain: 'closed', kind: 'hinge',
    chainWhy: 'Closed chain: the feet stay planted; the trunk pitches forwards about the hips with the back held straight, the knees only softly bent.',
    to: { hip: 85, knee: 20, ankle: 5 },
    tempo: { holdStart: 0.4, a: 2, holdEnd: 0.4, b: 2 },
    tempoSrc: 'Two seconds down and two up, drawn.',
    aName: 'Hinging forwards: hamstrings and gluteus maximus lengthen (eccentric)', bName: 'Standing up: hip extensors shorten (concentric)', endName: 'The bottom: hamstrings at their longest',
    kinSrc: 'Joint angles drawn (no open measurement found for this build): hip 85°, knee 20°, ankle 5°; the trunk\'s lean is computed so that the feet stay flat, the spine held rigid (as it should be), the arms hanging straight down holding a bar (not drawn).',
    featured: 'biceps-femoris-long',
    muscles: [
      ...HAMS('prime'),
      role('gluteus-maximus', 'prime', { arms: { hip: A.gmaxHip } }),
      role('adductor-magnus', 'syn', { arms: { hip: A.addMagHip } }),
      role('erector-spinae', 'stab', { level: 0.5 }, 'drawn: this app\'s role (holds the spine straight against the trunk\'s weight), its level 0.5 drawn'),
      role('latissimus', 'stab', { arms: { sh: A.latSh } }, 'drawn: this app\'s role (keeps the bar close)'),
      role('trapezius', 'stab', {}, 'drawn: this app\'s role (holds the shoulder blades)'),
      role('rectus-abdominis', 'stab'),
      role('external-oblique', 'stab'),
      role('gastrocnemius', 'stab', { calf: true, arms: { knee: A.gastKnee } }),
    ],
    teach: [
      'The hinge moves the hip, not the back: the spine is held straight by the erector spinae and the abdominal wall (stabilisers, isometric), while the hip extensors control the trunk.',
      'As the trunk tips forwards the hamstrings lengthen across the hip (the slightly bent knee shortens them only a little): they work eccentrically, braking the fall of the trunk.',
      'At the bottom the hamstrings are near their longest: on the force–length curve (below) the point moves past the top, where the overlap of actin and myosin is best, towards the side where active force falls and passive tension (titin and connective tissue) begins to take load (how far on this model, the line below says). This is length–tension (OpenStax A&P 2e, 10.4).',
      'Standing up, the gluteus maximus and the hamstrings shorten together (concentric); the hip extensor moment is largest at the bottom, where the trunk\'s weight acts farthest in front of the hips (readout).',
      'Eccentric work with the muscle long is what most often makes the hamstrings sore the next days (DOMS).',
    ],
    movekit: { name: 'Barbell Romanian Deadlift', note: 'MoveKit tags the Barbell Romanian Deadlift with the hamstrings and glutes both as main groups; in this build no open EMG study was used to rank them, so both are shown as prime movers.' },
  },
  {
    key: 'heel', name: 'Standing heel raise', chain: 'closed', kind: 'heel',
    chainWhy: 'Closed chain: the balls of both feet stay on the floor and the whole body is lifted (the same motion as a muscle\'s action, plantarflexion).',
    to: { ankle: -35 }, tempo: { holdStart: 0.3, a: 1.2, holdEnd: 0.6, b: 1.5 }, tempoSrc: 'Drawn: about 1.2 s up, a short hold, 1.5 s down.',
    aName: 'Rising: the calf shortens (concentric)', bName: 'Lowering: the calf lengthens under the body\'s weight (eccentric)', endName: 'Holding at the top (isometric)',
    kinSrc: 'The ankle turned to 35° of plantarflexion (drawn), the toes kept flat, the body lifted so that the balls of the feet stay on the floor (computed on this body, as the muscle-action heel raise).',
    featured: 'soleus',
    muscles: [
      role('soleus', 'prime', { calf: true }), role('gastrocnemius', 'prime', { calf: true, arms: { knee: A.gastKnee } }),
      role('fibularis-longus', 'syn', { arms: { ankle: ARMS_KLEIN.flAnkle } }), role('tibialis-posterior', 'syn', { arms: { ankle: ARMS_KLEIN.tpAnkle } }),
      role('tibialis-anterior', 'ant', { arms: { ankle: A.taAnkle } }),
      role('rectus-abdominis', 'stab'), role('erector-spinae', 'stab'),
    ],
    teach: [
      'The triceps surae (gastrocnemius and soleus) are the prime movers of plantarflexion; tibialis anterior is their antagonist.',
      'The calves shorten and lift the whole body: concentric. Tibialis anterior is lengthened and quiet: reciprocal inhibition in the spinal cord damps the antagonist as the prime mover fires.',
      'Held at the top the calves work without changing length: isometric.',
      'Lowering slowly the calves keep working while they lengthen: eccentric, braking the body\'s descent.',
      'Soleus, with mostly slow fibres, is a postural muscle; gastrocnemius, crossing the knee too, adds more in fast work.',
    ],
  },
  {
    key: 'pushup', name: 'Push-up', chain: 'closed', kind: 'pushup',
    chainWhy: 'Closed chain: the hands and the toes stay on the floor; the body, held straight as a plank, turns about the toes as the elbows bend.',
    to: { el: 94.2 }, tempo: { holdStart: 0.3, a: 1.5, holdEnd: 0.2, b: 1.5 },
    tempoSrc: '1.5 s down and 1.5 s up, to a metronome (Su 2026); the holds are drawn.',
    aName: 'Down: triceps, chest and front deltoid lengthen (eccentric)', bName: 'Up: they shorten (concentric)', endName: 'The bottom',
    kinSrc: 'The elbow bends to 94.2° at the bottom (Su 2026, non-elite gymnasts); the shoulder, the body\'s angle and the wrist are computed so that the hands stay on the floor below the shoulders at the top and the body stays straight; the toes bend back to lie on the floor.',
    featured: 'triceps',
    muscles: [
      // (usage.yaml push_up gives roles only (drives for these three); Su 2026's numbers are kept as their peaks)
      meas('triceps', 'prime', 0.728, 'measured: 72.8 % MVIC, long head (Su 2026); usage.yaml push_up: drives', { arms: { el: A.triEl, sh: A.triSh } }),
      meas('pec-major-clav', 'prime', 0.647, 'measured: 64.7 % MVIC (Su 2026); usage.yaml push_up: drives', { arms: { sh: A.pecSh } }),
      meas('deltoid-front', 'prime', 0.635, 'measured: 63.5 % MVIC (Su 2026); usage.yaml push_up: drives', { arms: { sh: A.deltSh } }),
      der('pec-major-stern', 'prime', 'push_up', { arms: { sh: A.pecSh } }, 'sternocostal head'),
      der('serratus-anterior', 'syn', 'push_up', { arms: { blade: A.bladeRot } }),
      der('pec-minor', 'syn', 'push_up'),
      der('coracobrachialis', 'syn', 'push_up', { arms: { sh: A.coracoSh } }),
      der('anconeus', 'syn', 'push_up', { arms: { el: A.ancEl } }),
      der('rectus-abdominis', 'stab', 'push_up'),
      der('external-oblique', 'stab', 'push_up'),
      der('erector-spinae', 'stab', 'push_up'),
      der('gluteus-maximus', 'stab', 'push_up'),
      der('latissimus', 'stab', 'push_up'),
      der('infraspinatus', 'stab', 'push_up', {}, 'the rotator cuff'),
      role('biceps', 'ant', { arms: { el: A.bicEl, sh: A.bicSh } }, 'antagonist (not in usage.yaml push_up: this app\'s role)'),
    ],
    teach: [
      'Triceps, pectoralis major and the front of the deltoid are the prime movers (all above 60 % MVIC in Su 2026); serratus anterior holds the shoulder blades on the ribs, with pectoralis minor, coracobrachialis and anconeus assisting; the abdominal wall, the back and the glutes hold the body straight as a plank (stabilisers, isometric).',
      'Lowering, the prime movers lengthen while they work (eccentric). In Marcolin 2015 (J Athl Train 50:1126) the lowering phase showed the least EMG of all.',
      'At the bottom the chest is near the floor; biceps, the antagonist of the elbow, is shortened and quiet.',
      'Pushing up, the prime movers shorten (concentric). The body is a closed chain: the floor pushes back on the hands with most of the body\'s weight.',
      'Non-elite gymnasts in Su 2026 used more co-activation of the antagonists (26 % against 19 %) than elite ones: skill is partly learning to switch the antagonist off (reciprocal inhibition).',
    ],
    movekit: { name: 'Push Up', note: 'MoveKit tags the push-up with Chest as the main group, Triceps and Shoulders as helpers; in Su 2026 the triceps showed the highest %MVIC of the three.' },
  },
  {
    key: 'plank', name: 'Forearm plank (a hold)', chain: 'closed', kind: 'plank',
    chainWhy: 'Closed chain, and isometric: the forearms and toes on the floor, and nothing moves. The muscles work without changing length.',
    to: {}, tempo: { holdStart: 0, a: 4, holdEnd: 0, b: 4 }, tempoSrc: 'Eight seconds of a longer hold, shown in real time (drawn).',
    aName: 'Holding (isometric)', bName: 'Still holding', endName: 'Holding',
    kinSrc: 'The pose is computed: elbows under the shoulders, forearms flat, the body straight from the heels to the head and turned about the toes until the elbows reach the floor.',
    featured: 'rectus-abdominis',
    muscles: [
      // (usage.yaml plank, bound 0.45 from P19, Ekstrom 2007: drives at 0.45, assists 0.28, holds 0.17)
      ...(['rectus-abdominis', 'external-oblique', 'internal-oblique'].map((k) => der(k, 'prime', 'plank', {}, '', PLANK_BOUND))),
      der('gluteus-maximus', 'syn', 'plank', {}, '', PLANK_BOUND),
      ...(['rectus-femoris', 'vastus-lateralis', 'vastus-medialis', 'vastus-intermedius'].map((k) => der(k, 'syn', 'plank', {}, 'quads', PLANK_BOUND))),
      der('iliopsoas', 'syn', 'plank', {}, 'iliacus and psoas major', PLANK_BOUND),
      ...(['erector-spinae', 'serratus-anterior', 'deltoid-front', 'pec-major-stern', 'pec-major-clav', 'triceps'].map((k) => der(k, 'stab', 'plank', {}, '', PLANK_BOUND))),
    ],
    teach: [
      'An isometric contraction: force without movement. Gravity tries to sag the middle of the body; the abdominal wall (rectus abdominis and the obliques) resists, helped by the glutes, the quadriceps (keeping the knees straight) and the hip flexors; the back muscles and the shoulder girdle hold (stabilisers).',
      'Nothing changes length, yet the working muscles firm and thicken a little: inside each, the fibres shorten as they stretch the tendon and the sheets of tendon (aponeuroses) they pull on, and the belly, keeping its volume, grows in cross-section. Drawn here from ultrasound of muscles held at a fixed joint angle (their fibres shorten by about a fifth at 30 % of maximum); the change is small, a few per cent of the belly\'s thickness.',
      'Held long, small slow motor units tire and larger ones are recruited to keep the force (the size principle); the shaking near the end is that recruitment and fatigue.',
      'In Ekstrom 2007 the prone bridge kept every muscle measured below 45 % MVIC: an endurance exercise rather than a strength one.',
      'Breathing goes on: the diaphragm works while the abdominal wall is braced.',
    ],
  },
  {
    key: 'chinup', name: 'Chin-up (palms towards you)', chain: 'closed', kind: 'chinup',
    chainWhy: 'Closed chain: the hands hold the bar and the body is pulled up to them; the arms move relative to the trunk as in a pull-down, but it is the body that travels.',
    from: { sh: 175, el: 5 }, to: { el: 105.6 }, tempo: { holdStart: 0.4, a: 1.5, holdEnd: 0.4, b: 2 },
    tempoSrc: 'Drawn: 1.5 s up, 2 s down.',
    aName: 'Pulling up: latissimus and the elbow flexors shorten (concentric)', bName: 'Lowering: they lengthen (eccentric)', endName: 'At the top (isometric)',
    kinSrc: 'From a dead hang (shoulder 175°, elbow 5°, drawn) the elbow bends through 100.6° (Youdas 2010, chin-up); the shoulder angle and the body\'s rise are computed so that the hands stay on the bar (the bar is drawn as a grey rod).',
    featured: 'biceps',
    muscles: [
      // (the measured ones: Youdas 2010, which usage.yaml cites as P8 and gives as the same numbers over 100)
      meas('latissimus', 'prime', 1.0, 'measured: Youdas 2010, 117–130 % MVIC, via human-muscle-rig (P8; above 1 shown as 1)', { arms: { sh: A.latSh } }),
      meas('biceps', 'prime', 0.87, 'measured: Youdas 2010, 78–96 % MVIC, via human-muscle-rig (P8)', { arms: { el: A.bicEl, sh: A.bicSh } }),
      der('brachialis', 'prime', 'chin_up', { arms: { el: A.brachEl } }),
      der('brachioradialis', 'prime', 'chin_up', { arms: { el: A.brEl } }),
      der('teres-major', 'syn', 'chin_up', { arms: { sh: A.teresSh } }),
      meas('pec-major-stern', 'syn', 0.5, 'measured: Youdas 2010, 44–57 % MVIC (pectoralis major), via human-muscle-rig (P8)', { arms: { sh: -0.02 } }),
      meas('infraspinatus', 'syn', 0.75, 'measured: Youdas 2010, 71–79 % MVIC, via human-muscle-rig (P8)'),
      meas('trapezius', 'syn', 0.5, 'measured: Youdas 2010, lower trapezius 45–56 % MVIC, via human-muscle-rig (P8); the whole trapezius lit (one mesh)', { arms: { blade: A.bladeRot } }),   // (an upward rotator, as in the press: as the blade turns down it lengthens while it works)
      der('rhomboids', 'syn', 'chin_up', { arms: { blade: -A.bladeRot } }),
      der('deltoid-back', 'syn', 'chin_up', { arms: { sh: A.deltBackSh } }, 'deltoid_posterior'),
      meas('erector-spinae', 'stab', 0.4, 'measured: Youdas 2010, 39–41 % MVIC, via human-muscle-rig (P8)'),
      meas('external-oblique', 'stab', 0.33, 'measured: Youdas 2010, 31–35 % MVIC, via human-muscle-rig (P8)'),
      der('triceps', 'stab', 'chin_up', { arms: { el: A.triEl, sh: A.triSh } }, 'triceps_long'),
      // (the grip: usage.yaml chin_up holds forearm_flexors; in its dead hang, chin_up_hang, the finger flexors drive)
      // (flexor digitorum superficialis rather than profundus, which lies under it and does not show; only its larger head lit, to save a shader slot)
      der('fds', 'stab', 'chin_up', { lightParts: ['Humero-ulnar head of flexor digitorum superficialis'] }, 'forearm_flexors, the grip; its humero-ulnar head lit'),
    ],
    teach: [
      'Latissimus dorsi (the prime mover of shoulder extension and adduction) and the elbow flexors pull; the lower trapezius pulls the shoulder blades down (depression) and the rhomboids turn them down (downward rotation) and back; the cuff (infraspinatus) holds the head of the humerus in its socket. Youdas 2010 measured latissimus above 100 % MVIC: harder than the test contraction itself.',
      'Pulling up, latissimus and biceps shorten: concentric. In Youdas 2010 the pull-ups and chin-ups began with the lower trapezius and pectoralis major and were completed with the biceps and latissimus dorsi.',
      'The top here is where the published elbow range (100.6°) ends; many people pull further, chin over the bar. At the top the elbow flexors are short: on the force–length curve their point moves towards the short side, where filaments overlap more and active force begins to fall. The top is the hardest place to hold.',
      'Lowering is the same muscles lengthening (eccentric): slower and less activated for the same load, and the part that makes the arms sore the next day.',
      'The palms face you (supinated): with the forearm supinated the biceps is at its strongest as an elbow flexor; Youdas found the biceps and pectoralis more active in the chin-up than in the pull-up.',
    ],
    holds: { start: { pose: 'chin_up_hang', src: 'usage.yaml chin_up_hang (a dead hang; confidence low to medium: joint actions, no EMG of a hang)', roles: { fds: 'prime', latissimus: 'stab', 'teres-major': 'stab', infraspinatus: 'stab', trapezius: 'stab' },
      text: 'In the dead hang the grip carries the body: the finger flexors drive (human-muscle-rig chin_up_hang, inferred from joint actions: no EMG of a hang), latissimus, teres major, the cuff and the upper trapezius hold, and the shoulder girdle is otherwise passive.' } },
    movekit: { name: 'Chin Ups', note: 'MoveKit tags the chin-up with Back as the main group and Biceps as helpers, as EMG (latissimus above biceps) agrees.' },
  },
  {
    key: 'curl', name: 'Biceps curl (dumbbells)', chain: 'open', kind: 'curl',
    chainWhy: 'Open chain: the hand (with the weight) moves freely; only the elbow turns.',
    to: { el: 140 }, tempo: { holdStart: 0.3, a: 1.5, holdEnd: 0.3, b: 2 }, tempoSrc: 'Drawn: 1.5 s up, 2 s down.',
    aName: 'Lifting: the elbow flexors shorten (concentric)', bName: 'Lowering: they lengthen under the weight (eccentric)', endName: 'At the top',
    kinSrc: 'The elbow from straight to 140° (drawn, short of the normal 150°); the shoulder still.',
    featured: 'biceps',
    muscles: [
      role('biceps', 'prime', { arms: { el: A.bicEl, sh: A.bicSh } }, 'drawn: this app\'s role; ascending above descending measured (Coratella 2023)'),
      role('brachialis', 'prime', { arms: { el: A.brachEl } }),
      role('brachioradialis', 'prime', { arms: { el: A.brEl } }, 'drawn: this app\'s role; ascending above descending measured (Coratella 2023)'),
      role('deltoid-front', 'stab', {}, 'drawn: this app\'s role; ascending above descending measured (Coratella 2023)'),
      role('trapezius', 'stab'),
      role('triceps', 'ant', { arms: { el: A.triEl, sh: A.triSh } }, 'drawn: antagonist'),
    ],
    teach: [
      'Biceps, brachialis and brachioradialis are the elbow flexors (prime movers); the front deltoid and the trapezius hold the shoulder still (stabilisers); triceps is the antagonist.',
      'Lifting, the flexors shorten (concentric). Triceps lengthens but is not active: it is stretched, quiet, held down by reciprocal inhibition in the spinal cord.',
      'At the top the biceps is short and thick: it keeps its volume, so as it shortens it bulges (computed here at constant volume).',
      'Lowering, the weight pulls the forearm down and the flexors keep working while they lengthen (eccentric): this is not the triceps working. Coratella 2023 measured all three muscles more active lifting than lowering.',
      'A heavier dumbbell recruits more and larger motor units (Henneman\'s size principle) and fires them faster.',
    ],
  },
  {
    key: 'triext', name: 'Overhead triceps extension', chain: 'open', kind: 'triext',
    chainWhy: 'Open chain: the arms are held overhead and only the elbows move the weight behind the head.',
    from: { sh: 175, el: 0 }, to: { el: 140 }, tempo: { holdStart: 0.3, a: 2, holdEnd: 0.3, b: 1.5 }, tempoSrc: 'Drawn: 2 s down, 1.5 s up.',
    aName: 'Lowering behind the head: triceps lengthens (eccentric)', bName: 'Straightening: triceps shortens (concentric)', endName: 'The bottom, behind the head',
    kinSrc: 'The arms raised to 175° (drawn) with the shoulder blades turned upwards (the 2:1 rhythm), the elbows bending to 140° (drawn).',
    featured: 'triceps',
    muscles: [
      role('triceps', 'prime', { arms: { el: A.triEl, sh: A.triSh } }),
      role('anconeus', 'syn', { arms: { el: -0.01 } }),
      role('deltoid-front', 'stab'), role('serratus-anterior', 'stab'), role('trapezius', 'stab'), role('rectus-abdominis', 'stab'),
      role('biceps', 'ant', { arms: { el: A.bicEl, sh: A.bicSh } }, 'drawn: antagonist'), role('brachialis', 'ant', { arms: { el: A.brachEl } }, 'drawn: antagonist'),
    ],
    teach: [
      'Triceps brachii is the only prime mover of elbow extension; with the arm overhead its long head, which also crosses the shoulder, is stretched over both joints.',
      'Lowering the weight the triceps lengthens under load (eccentric); biceps and brachialis, the antagonists, shorten passively and stay quiet.',
      'At the bottom the triceps\' long head is near its longest: its force–length point moves past the plateau towards the long side, where passive tension begins.',
      'Straightening, triceps shortens (concentric).',
      'Serratus anterior and trapezius hold the shoulder blades turned up so that the arm can stay overhead (stabilisers).',
    ],
  },
  {
    key: 'press', name: 'Overhead press (standing)', chain: 'open', kind: 'press',
    chainWhy: 'Open chain: the hands, with the bar, move up and away from the body, which stands still.',
    from: { sh: 70, el: 140 }, to: { sh: 175, el: 0 }, tempo: { holdStart: 0.3, a: 1.5, holdEnd: 0.3, b: 2 }, tempoSrc: 'Drawn: 1.5 s up, 2 s down.',
    aName: 'Pressing up: deltoid and triceps shorten (concentric)', bName: 'Lowering: they lengthen (eccentric)', endName: 'Arms locked out overhead',
    kinSrc: 'From the bar at the shoulders (shoulder 70°, elbow 140°, drawn) to overhead (shoulder 175°, elbow straight, drawn), each joint along the minimum-jerk profile; past 30° the shoulder blade turns upwards (the 2:1 rhythm). The bar is a grey rod between the hands.',
    featured: 'deltoid-front',
    muscles: [
      role('deltoid-front', 'prime', { arms: { sh: A.deltSh } }), role('triceps', 'prime', { arms: { el: A.triEl, sh: A.triSh } }),
      role('deltoid-middle', 'syn', { arms: { sh: 0.01 } }), role('pec-major-clav', 'syn', { arms: { sh: A.pecSh } }),
      role('serratus-anterior', 'syn', { arms: { blade: A.bladeRot } }), role('trapezius', 'syn', { arms: { blade: A.bladeRot } }),
      role('supraspinatus', 'stab'), role('rectus-abdominis', 'stab'), role('erector-spinae', 'stab'),
      role('latissimus', 'ant', { arms: { sh: A.latSh } }, 'drawn: antagonist'),
    ],
    teach: [
      'The front deltoid flexes the shoulder and triceps straightens the elbow (prime movers); serratus anterior and the trapezius turn the shoulder blade upwards so that the arm can go overhead (synergists: the scapulohumeral rhythm); the trunk muscles hold the body upright.',
      'Pressing, the deltoid and triceps shorten (concentric); latissimus dorsi, the antagonist of shoulder flexion, is stretched and quiet.',
      'Overhead, the bar is stacked over the shoulders and the elbows are straight: less muscle force is needed to hold it there than half way.',
      'Lowering, the same muscles lengthen (eccentric) to control the bar.',
      'Pressing from the front or behind the neck changes which part of the deltoid works most (Padovan 2026, J Hum Kinet; not opened).',
    ],
  },
];
