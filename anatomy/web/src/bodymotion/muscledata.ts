/**
 * What each muscle does at the joints, for the muscle-action motion (./muscleaction.ts): the movements of each joint with
 * their normal ranges, and a table of muscles with the movements they make, their nerve and its root levels, their origin
 * and insertion.
 *
 * Sources.
 *   RANGES     the normal ranges of motion of the American Academy of Orthopaedic Surgeons (AAOS, "Joint motion: method of
 *              measuring and recording", 1965), as they are reproduced in clinical goniometry texts. Not opened for this
 *              build: they are the values every such table repeats, and those the app's movement rig already uses
 *              (../motion.ts) except where noted. Measured ranges vary with age and sex, and the means of a large sample of
 *              healthy people differ from these "most commonly used normative values" (Soucie et al. 2011, Haemophilia
 *              17:500, abstract opened; https://doi.org/10.1111/j.1365-2516.2010.02399.x).
 *   ACTIONS    what each muscle does, its origin and insertion: OpenStax Anatomy and Physiology 2e, sections 11.3, 11.5 and
 *              11.6 (CC BY 4.0; https://openstax.org/books/anatomy-and-physiology-2e/pages/11-5-muscles-of-the-pectoral-girdle-and-upper-limbs),
 *              and the atlas's own descriptions of the muscles (Z-Anatomy, from Wikipedia, CC BY-SA 4.0), written here in our words.
 *   NERVES     the nerve to each muscle and its root levels as the standard anatomy textbooks give them, written from their
 *              usual values and not checked against an opened source for this build (the atlas's own description, shown on
 *              the muscle's card, names the nerve for most of them). Root levels differ by a level between textbooks; the MCAT asks the nerve, rarely the roots.
 *
 * A movement is one direction of one degree of freedom of a joint (elbow flexion). `prime` are the movements a muscle is a
 * prime mover of, `assist` those it helps with. The synergists and antagonists the player names are worked out from this
 * table: the other muscles that make the same movement, and those that make the opposite one.
 */

export type JointKey = 'shoulder' | 'elbow' | 'forearm' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'neck';
/** a degree of freedom of a joint, as the hinge that turns it is built (./muscleaction.ts) */
export type DofKey = 'sh.flex' | 'sh.abd' | 'sh.rot' | 'el.flex' | 'fa.pro' | 'wr.flex' | 'wr.dev' | 'hip.flex' | 'hip.abd' | 'hip.rot' | 'kn.flex' | 'an.df' | 'an.inv' | 'nk.flex' | 'nk.lat' | 'nk.rot';

export interface Move {
  key: string;
  joint: JointKey;
  /** in plain words: "Elbow flexion" */
  name: string;
  dof: DofKey;
  /** the normal range, degrees from the neutral position (AAOS; see RANGES above): the dof's angle goes from 0 to `sign × range` */
  range: number;
  sign: 1 | -1;
  /** where the movement is shown from and to, in the dof's degrees (default 0 to sign × range): a movement that begins away from
   *  rest (an extensor starting from a bent joint) or that is shown short of its range */
  from?: number; to?: number;
  /** why it is shown from or to there */
  why?: string;
  /** the opposite movement (its antagonists' movement) */
  opp: string;
  /** neck only: the movement is towards one side, the muscle's own (lat, rotSame) or the other (rotOpp) */
  toward?: 'same' | 'other';
  /** a helper: another joint placed first, so that the movement can be seen (the elbow bent to show the arm's rotation) */
  helper?: { dof: DofKey; deg: number; why: string; /** follows the movement's own angle by this share instead of being set first */ follow?: boolean; /** the other limb */ other?: boolean };
}

/** The shoulder joint gives about 120° of the 180° of raising the arm; the shoulder blade, turning on the chest, the rest
 *  (2:1 after the first 30°, the classic rhythm, as the movement rig has it: ../motion.ts). Only the shoulder joint is
 *  turned here, so raising is shown to 120° */
export const GLENOHUMERAL_SHARE = 120;
const GH_WHY = `shown to ${GLENOHUMERAL_SHARE}°: the last 60° of the normal 180° come from the shoulder blade turning on the chest, which is not drawn`;

export const MOVES: Move[] = [
  // shoulder (glenohumeral joint)
  { key: 'sh.flex', joint: 'shoulder', name: 'Shoulder flexion', dof: 'sh.flex', range: 180, sign: 1, to: GLENOHUMERAL_SHARE, why: GH_WHY, opp: 'sh.ext' },
  { key: 'sh.ext', joint: 'shoulder', name: 'Shoulder extension', dof: 'sh.flex', range: 60, sign: -1, opp: 'sh.flex' },
  { key: 'sh.abd', joint: 'shoulder', name: 'Shoulder abduction', dof: 'sh.abd', range: 180, sign: 1, to: GLENOHUMERAL_SHARE, why: GH_WHY, opp: 'sh.add' },
  { key: 'sh.add', joint: 'shoulder', name: 'Shoulder adduction', dof: 'sh.abd', range: 0, sign: -1, from: 90, to: 0, why: 'shown from 90° of abduction back to the side: from the side, the trunk is in the way (across the front of the body it goes on, horizontal adduction, not drawn)', opp: 'sh.abd' },
  { key: 'sh.ir', joint: 'shoulder', name: 'Shoulder internal (medial) rotation', dof: 'sh.rot', range: 70, sign: 1, opp: 'sh.er', helper: { dof: 'el.flex', deg: 90, why: 'the elbow is bent to 90° first, so that the turn of the arm swings the forearm like a pointer' } },
  { key: 'sh.er', joint: 'shoulder', name: 'Shoulder external (lateral) rotation', dof: 'sh.rot', range: 90, sign: -1, opp: 'sh.ir', helper: { dof: 'el.flex', deg: 90, why: 'the elbow is bent to 90° first, so that the turn of the arm swings the forearm like a pointer' } },
  // elbow
  { key: 'el.flex', joint: 'elbow', name: 'Elbow flexion', dof: 'el.flex', range: 150, sign: 1, opp: 'el.ext' },
  { key: 'el.ext', joint: 'elbow', name: 'Elbow extension', dof: 'el.flex', range: 0, sign: -1, from: 150, to: 0, why: 'shown from full flexion (150°) to straight: the elbow is straight at rest', opp: 'el.flex' },
  // forearm (radio-ulnar joints): the rest pose is the anatomical position, fully supinated
  { key: 'fa.pro', joint: 'forearm', name: 'Forearm pronation', dof: 'fa.pro', range: 80, sign: 1, from: 0, to: 160, why: 'normal range 80° each way from the mid position (thumb up); shown from the rest pose, which is full supination (palm forwards), to full pronation: 160° in all', opp: 'fa.sup' },
  { key: 'fa.sup', joint: 'forearm', name: 'Forearm supination', dof: 'fa.pro', range: 80, sign: -1, from: 160, to: 0, why: 'normal range 80° each way from the mid position; shown from full pronation back to the rest pose, full supination: 160° in all', opp: 'fa.pro' },
  // wrist
  { key: 'wr.flex', joint: 'wrist', name: 'Wrist flexion', dof: 'wr.flex', range: 80, sign: 1, opp: 'wr.ext' },
  { key: 'wr.ext', joint: 'wrist', name: 'Wrist extension', dof: 'wr.flex', range: 70, sign: -1, opp: 'wr.flex' },
  { key: 'wr.rad', joint: 'wrist', name: 'Wrist radial deviation (abduction)', dof: 'wr.dev', range: 20, sign: 1, opp: 'wr.uln' },
  { key: 'wr.uln', joint: 'wrist', name: 'Wrist ulnar deviation (adduction)', dof: 'wr.dev', range: 30, sign: -1, opp: 'wr.rad' },
  // hip
  { key: 'hip.flex', joint: 'hip', name: 'Hip flexion', dof: 'hip.flex', range: 120, sign: 1, opp: 'hip.ext', helper: { dof: 'kn.flex', deg: 0.75, follow: true, why: 'the knee bends with it (to 90°), as the range is measured: with the knee straight the hamstrings stop the hip near 85°' } },
  { key: 'hip.ext', joint: 'hip', name: 'Hip extension', dof: 'hip.flex', range: 30, sign: -1, opp: 'hip.flex' },
  { key: 'hip.abd', joint: 'hip', name: 'Hip abduction', dof: 'hip.abd', range: 45, sign: 1, opp: 'hip.add' },
  { key: 'hip.add', joint: 'hip', name: 'Hip adduction', dof: 'hip.abd', range: 30, sign: -1, opp: 'hip.abd', helper: { dof: 'hip.abd', deg: 30, other: true, why: 'the other leg is moved aside (abducted 30°) first, as the range is measured, so that this one can cross the midline' } },
  { key: 'hip.ir', joint: 'hip', name: 'Hip internal (medial) rotation', dof: 'hip.rot', range: 45, sign: 1, opp: 'hip.er' },
  { key: 'hip.er', joint: 'hip', name: 'Hip external (lateral) rotation', dof: 'hip.rot', range: 45, sign: -1, opp: 'hip.ir' },
  // knee
  { key: 'kn.flex', joint: 'knee', name: 'Knee flexion', dof: 'kn.flex', range: 135, sign: 1, opp: 'kn.ext' },
  { key: 'kn.ext', joint: 'knee', name: 'Knee extension', dof: 'kn.flex', range: 0, sign: -1, from: 90, to: 0, why: 'shown from 90° of flexion (as from sitting) to straight: the knee is straight at rest', opp: 'kn.flex' },
  // ankle (talocrural; inversion and eversion, at the subtalar and midfoot joints, drawn about the same centre)
  { key: 'an.df', joint: 'ankle', name: 'Ankle dorsiflexion', dof: 'an.df', range: 20, sign: 1, opp: 'an.pf' },
  { key: 'an.pf', joint: 'ankle', name: 'Ankle plantarflexion', dof: 'an.df', range: 50, sign: -1, opp: 'an.df' },
  { key: 'an.inv', joint: 'ankle', name: 'Foot inversion', dof: 'an.inv', range: 35, sign: 1, opp: 'an.ev' },
  { key: 'an.ev', joint: 'ankle', name: 'Foot eversion', dof: 'an.inv', range: 15, sign: -1, opp: 'an.inv' },
  // neck (cervical spine; AAOS cervical values: the movement rig allows more rotation, 80°, after Kapandji)
  { key: 'nk.flex', joint: 'neck', name: 'Neck flexion', dof: 'nk.flex', range: 45, sign: 1, opp: 'nk.ext' },
  { key: 'nk.ext', joint: 'neck', name: 'Neck extension', dof: 'nk.flex', range: 45, sign: -1, opp: 'nk.flex' },
  { key: 'nk.lat', joint: 'neck', name: 'Neck lateral flexion', dof: 'nk.lat', range: 45, sign: 1, toward: 'same', opp: 'nk.lat' },
  { key: 'nk.rotSame', joint: 'neck', name: 'Neck rotation to the same side', dof: 'nk.rot', range: 60, sign: 1, toward: 'same', opp: 'nk.rotSame' },
  { key: 'nk.rotOpp', joint: 'neck', name: 'Neck rotation to the opposite side', dof: 'nk.rot', range: 60, sign: 1, toward: 'other', opp: 'nk.rotOpp' },
];
export const moveOf = (k: string) => MOVES.find((m) => m.key === k);

/** each joint's movements for its range-of-motion state, in the order shown; and how the joint is named */
export const JOINT_ROM: { joint: JointKey; label: string; moves: string[] }[] = [
  { joint: 'shoulder', label: 'Shoulder', moves: ['sh.flex', 'sh.ext', 'sh.abd', 'sh.ir', 'sh.er'] },
  { joint: 'elbow', label: 'Elbow', moves: ['el.flex'] },
  { joint: 'forearm', label: 'Forearm', moves: ['fa.pro'] },
  { joint: 'wrist', label: 'Wrist', moves: ['wr.flex', 'wr.ext', 'wr.rad', 'wr.uln'] },
  { joint: 'hip', label: 'Hip', moves: ['hip.flex', 'hip.ext', 'hip.abd', 'hip.add', 'hip.ir', 'hip.er'] },
  { joint: 'knee', label: 'Knee', moves: ['kn.flex'] },
  { joint: 'ankle', label: 'Ankle and foot', moves: ['an.df', 'an.pf', 'an.inv', 'an.ev'] },
  { joint: 'neck', label: 'Neck', moves: ['nk.flex', 'nk.ext', 'nk.lat', 'nk.rotSame'] },
];

export interface MuscleEntry {
  key: string;
  /** as the MCAT names it */
  name: string;
  /** the atlas's structures (references, without a side) that make it up */
  parts: string[];
  /** movements it is a prime mover of, and those it helps with (keys of MOVES) */
  prime: string[];
  assist?: string[];
  /** what else it does, in words: what cannot be moved here (fingers, toes, the shoulder blade, the trunk, the jaw) */
  other?: string;
  nerve: string;
  roots: string;
  origin: string;
  insertion: string;
  /** moves both sides together for these movements (the neck's flexors) */
  both?: string[];
}

export const MUSCLES: MuscleEntry[] = [
  // ---------------------------------------------------------------- shoulder
  { key: 'deltoid-front', name: 'Deltoid, front (clavicular) part', parts: ['Clavicular part of deltoid muscle'], prime: ['sh.flex'], assist: ['sh.ir', 'sh.abd'], nerve: 'Axillary nerve', roots: 'C5–C6', origin: 'Lateral third of the clavicle', insertion: 'Deltoid tuberosity of the humerus' },
  { key: 'deltoid-middle', name: 'Deltoid, middle (acromial) part', parts: ['Acromial part of deltoid muscle'], prime: ['sh.abd'], other: 'The main abductor from about 15° on; the supraspinatus starts the movement.', nerve: 'Axillary nerve', roots: 'C5–C6', origin: 'Acromion of the scapula', insertion: 'Deltoid tuberosity of the humerus' },
  { key: 'deltoid-back', name: 'Deltoid, back (spinal) part', parts: ['Scapular spinal part of deltoid muscle'], prime: ['sh.ext'], assist: ['sh.er'], nerve: 'Axillary nerve', roots: 'C5–C6', origin: 'Spine of the scapula', insertion: 'Deltoid tuberosity of the humerus' },
  { key: 'supraspinatus', name: 'Supraspinatus (rotator cuff)', parts: ['Supraspinatus muscle'], prime: [], assist: ['sh.abd'], other: 'Starts abduction (the first 15° or so) and, with the other cuff muscles, holds the head of the humerus in its shallow socket. The cuff tendon most often torn or impinged.', nerve: 'Suprascapular nerve', roots: 'C5–C6', origin: 'Supraspinous fossa of the scapula', insertion: 'Greater tubercle of the humerus (top facet)' },
  { key: 'infraspinatus', name: 'Infraspinatus (rotator cuff)', parts: ['Infraspinatus muscle'], prime: ['sh.er'], nerve: 'Suprascapular nerve', roots: 'C5–C6', origin: 'Infraspinous fossa of the scapula', insertion: 'Greater tubercle of the humerus (middle facet)' },
  { key: 'teres-minor', name: 'Teres minor (rotator cuff)', parts: ['Teres minor muscle'], prime: ['sh.er'], nerve: 'Axillary nerve', roots: 'C5–C6', origin: 'Lateral border of the scapula', insertion: 'Greater tubercle of the humerus (lowest facet)' },
  { key: 'subscapularis', name: 'Subscapularis (rotator cuff)', parts: ['Subscapularis muscle'], prime: ['sh.ir'], nerve: 'Upper and lower subscapular nerves', roots: 'C5–C6', origin: 'Subscapular fossa (front of the scapula)', insertion: 'Lesser tubercle of the humerus' },
  { key: 'teres-major', name: 'Teres major', parts: ['Teres major muscle'], prime: [], assist: ['sh.ext', 'sh.add', 'sh.ir'], nerve: 'Lower subscapular nerve', roots: 'C5–C7', origin: 'Inferior angle of the scapula', insertion: 'Medial lip of the intertubercular groove of the humerus' },
  { key: 'pec-major-clav', name: 'Pectoralis major, clavicular head', parts: ['Clavicular head of pectoralis major muscle'], prime: ['sh.flex'], assist: ['sh.add', 'sh.ir'], nerve: 'Lateral and medial pectoral nerves', roots: 'C5–C7', origin: 'Medial half of the clavicle', insertion: 'Lateral lip of the intertubercular groove of the humerus' },
  { key: 'pec-major-stern', name: 'Pectoralis major, sternocostal head', parts: ['Sternocostal head of pectoralis major muscle', 'Abdominal part of pectoralis major muscle'], prime: ['sh.add', 'sh.ir'], other: 'Pulls a raised arm down and back (extension from flexion), as in climbing.', nerve: 'Lateral and medial pectoral nerves', roots: 'C6–T1', origin: 'Sternum, upper six costal cartilages, aponeurosis of the external oblique', insertion: 'Lateral lip of the intertubercular groove of the humerus' },
  { key: 'latissimus', name: 'Latissimus dorsi', parts: ['Latissimus dorsi muscle'], prime: ['sh.ext', 'sh.add'], assist: ['sh.ir'], other: 'Pulls the body up to the arms (a pull-up) and helps in a forced expiration.', nerve: 'Thoracodorsal nerve', roots: 'C6–C8', origin: 'Spinous processes T7 to L5 (through the thoracolumbar fascia), sacrum, iliac crest, lower ribs', insertion: 'Floor of the intertubercular groove of the humerus' },
  { key: 'coracobrachialis', name: 'Coracobrachialis', parts: ['Coracobrachialis muscle'], prime: [], assist: ['sh.flex', 'sh.add'], nerve: 'Musculocutaneous nerve', roots: 'C5–C7', origin: 'Coracoid process of the scapula', insertion: 'Middle of the medial side of the humerus' },
  // ---------------------------------------------------------------- elbow and forearm
  { key: 'biceps', name: 'Biceps brachii', parts: ['Biceps brachii muscle.g'], prime: ['el.flex', 'fa.sup'], assist: ['sh.flex'], other: 'The strongest supinator when the elbow is bent: turning a screwdriver or a corkscrew clockwise with the right hand.', nerve: 'Musculocutaneous nerve', roots: 'C5–C6', origin: 'Short head: coracoid process; long head: supraglenoid tubercle of the scapula', insertion: 'Radial tuberosity, and the forearm fascia through the bicipital aponeurosis' },
  { key: 'brachialis', name: 'Brachialis', parts: ['Brachialis muscle'], prime: ['el.flex'], other: 'Flexes the elbow whatever the turn of the forearm: the workhorse of flexion.', nerve: 'Musculocutaneous nerve (often a small branch of the radial nerve too)', roots: 'C5–C6', origin: 'Lower half of the front of the humerus', insertion: 'Coronoid process and tuberosity of the ulna' },
  { key: 'brachioradialis', name: 'Brachioradialis', parts: ['Brachioradialis muscle'], prime: [], assist: ['el.flex'], other: 'Flexes the elbow best with the forearm half turned (thumb up). Unusually for a flexor, its nerve is the radial nerve.', nerve: 'Radial nerve', roots: 'C5–C6', origin: 'Lateral supracondylar ridge of the humerus', insertion: 'Styloid process of the radius' },
  { key: 'triceps', name: 'Triceps brachii', parts: ['Triceps brachii muscle.g'], prime: ['el.ext'], assist: ['sh.ext'], other: 'The long head also crosses the shoulder and helps extend and adduct the arm.', nerve: 'Radial nerve', roots: 'C6–C8', origin: 'Long head: infraglenoid tubercle of the scapula; lateral and medial heads: back of the humerus, above and below the radial groove', insertion: 'Olecranon of the ulna' },
  { key: 'anconeus', name: 'Anconeus', parts: ['Anconeus muscle'], prime: [], assist: ['el.ext'], nerve: 'Radial nerve', roots: 'C7–C8', origin: 'Lateral epicondyle of the humerus', insertion: 'Lateral side of the olecranon and upper ulna' },
  { key: 'pronator-teres', name: 'Pronator teres', parts: ['Superficial head of pronator teres', 'Deep head of pronator teres'], prime: ['fa.pro'], assist: ['el.flex'], nerve: 'Median nerve', roots: 'C6–C7', origin: 'Medial epicondyle of the humerus and coronoid process of the ulna', insertion: 'Middle of the lateral side of the radius' },
  { key: 'pronator-quadratus', name: 'Pronator quadratus', parts: ['Pronator quadratus'], prime: ['fa.pro'], nerve: 'Anterior interosseous nerve (of the median)', roots: 'C8–T1', origin: 'Front of the lower quarter of the ulna', insertion: 'Front of the lower quarter of the radius' },
  { key: 'supinator', name: 'Supinator', parts: ['Supinator'], prime: ['fa.sup'], other: 'Supinates with the elbow straight; with it bent, the biceps does more.', nerve: 'Deep branch of the radial nerve (posterior interosseous)', roots: 'C5–C6', origin: 'Lateral epicondyle of the humerus, supinator crest of the ulna, ligaments of the elbow', insertion: 'Upper third of the radius' },
  // ---------------------------------------------------------------- wrist and hand
  { key: 'fcr', name: 'Flexor carpi radialis', parts: ['Flexor carpi radialis'], prime: ['wr.flex', 'wr.rad'], nerve: 'Median nerve', roots: 'C6–C7', origin: 'Medial epicondyle of the humerus (common flexor origin)', insertion: 'Base of the second metacarpal' },
  { key: 'fcu', name: 'Flexor carpi ulnaris', parts: ['Humeral head of flexor carpi ulnaris', 'Ulnar head of flexor carpi ulnaris'], prime: ['wr.flex', 'wr.uln'], other: 'The one flexor of the wrist that the ulnar nerve supplies.', nerve: 'Ulnar nerve', roots: 'C7–T1', origin: 'Medial epicondyle of the humerus; olecranon and back of the ulna', insertion: 'Pisiform, hook of the hamate, base of the fifth metacarpal' },
  { key: 'palmaris', name: 'Palmaris longus', parts: ['Palmaris longus muscle'], prime: [], assist: ['wr.flex'], other: 'Absent in about one person in seven; its tendon is used for grafts.', nerve: 'Median nerve', roots: 'C7–C8', origin: 'Medial epicondyle of the humerus', insertion: 'Flexor retinaculum and palmar aponeurosis' },
  { key: 'ecrl', name: 'Extensor carpi radialis longus', parts: ['Extensor carpi radialis longus'], prime: ['wr.ext', 'wr.rad'], nerve: 'Radial nerve', roots: 'C6–C7', origin: 'Lateral supracondylar ridge of the humerus', insertion: 'Base of the second metacarpal' },
  { key: 'ecrb', name: 'Extensor carpi radialis brevis', parts: ['Extensor carpi radialis brevis'], prime: ['wr.ext'], assist: ['wr.rad'], other: 'Its origin at the lateral epicondyle is the usual site of tennis elbow.', nerve: 'Deep branch of the radial nerve', roots: 'C7–C8', origin: 'Lateral epicondyle of the humerus (common extensor origin)', insertion: 'Base of the third metacarpal' },
  { key: 'ecu', name: 'Extensor carpi ulnaris', parts: ['Humeral head of extensor carpi ulnaris', 'Ulnar head of extensor carpi ulnaris'], prime: ['wr.ext', 'wr.uln'], nerve: 'Posterior interosseous nerve (deep radial)', roots: 'C7–C8', origin: 'Lateral epicondyle of the humerus and back of the ulna', insertion: 'Base of the fifth metacarpal' },
  { key: 'fds', name: 'Flexor digitorum superficialis', parts: ['Humero-ulnar head of flexor digitorum superficialis', 'Radial head of flexor digitorum superficialis'], prime: [], assist: ['wr.flex'], other: 'Flexes the middle joints (PIP) of the four fingers, and then their knuckles. The fingers cannot be moved here yet.', nerve: 'Median nerve', roots: 'C7–T1', origin: 'Medial epicondyle, coronoid process of the ulna, front of the radius', insertion: 'Sides of the middle phalanges of fingers 2 to 5' },
  { key: 'fdp', name: 'Flexor digitorum profundus', parts: ['Flexor digitorum profundus'], prime: [], assist: ['wr.flex'], other: 'The only muscle that bends the end joints (DIP) of the four fingers. The fingers cannot be moved here yet.', nerve: 'Median (anterior interosseous) for the index and middle fingers, ulnar for the ring and little fingers', roots: 'C8–T1', origin: 'Front and medial side of the ulna, interosseous membrane', insertion: 'Bases of the distal phalanges of fingers 2 to 5' },
  { key: 'ext-digitorum', name: 'Extensor digitorum', parts: ['Extensor digitorum'], prime: [], assist: ['wr.ext'], other: 'Straightens the four fingers. The fingers cannot be moved here yet.', nerve: 'Posterior interosseous nerve (deep radial)', roots: 'C7–C8', origin: 'Lateral epicondyle of the humerus', insertion: 'Extensor expansions of fingers 2 to 5' },
  { key: 'fpl', name: 'Flexor pollicis longus', parts: ['Flexor pollicis longus'], prime: [], other: 'Bends the end joint of the thumb. The thumb cannot be moved here yet.', nerve: 'Anterior interosseous nerve (of the median)', roots: 'C7–C8', origin: 'Front of the radius and interosseous membrane', insertion: 'Base of the distal phalanx of the thumb' },
  { key: 'epl', name: 'Extensor pollicis longus', parts: ['Extensor pollicis longus'], prime: [], other: 'Straightens the thumb and pulls it back; its tendon is the ulnar edge of the anatomical snuffbox. The thumb cannot be moved here yet.', nerve: 'Posterior interosseous nerve (deep radial)', roots: 'C7–C8', origin: 'Back of the ulna and interosseous membrane', insertion: 'Base of the distal phalanx of the thumb' },
  { key: 'apl', name: 'Abductor pollicis longus', parts: ['Abductor pollicis longus'], prime: [], assist: ['wr.rad'], other: 'Moves the thumb away from the palm at its base. The thumb cannot be moved here yet.', nerve: 'Posterior interosseous nerve (deep radial)', roots: 'C7–C8', origin: 'Back of the radius and ulna, interosseous membrane', insertion: 'Base of the first metacarpal' },
  { key: 'opponens-pollicis', name: 'Opponens pollicis', parts: ['Opponens pollicis muscle'], prime: [], other: 'Opposition: turns the pad of the thumb to meet the fingers. The thumb cannot be moved here yet.', nerve: 'Recurrent (thenar) branch of the median nerve', roots: 'C8–T1', origin: 'Flexor retinaculum and trapezium', insertion: 'Lateral side of the first metacarpal' },
  { key: 'apb', name: 'Abductor pollicis brevis', parts: ['Abductor pollicis brevis'], prime: [], other: 'Moves the thumb forwards out of the plane of the palm (palmar abduction). Wasted in severe carpal tunnel syndrome. The thumb cannot be moved here yet.', nerve: 'Recurrent (thenar) branch of the median nerve', roots: 'C8–T1', origin: 'Flexor retinaculum, scaphoid and trapezium', insertion: 'Lateral side of the base of the proximal phalanx of the thumb' },
  { key: 'dorsal-interossei-hand', name: 'Dorsal interossei of the hand', parts: ['Dorsal interossei muscles of hand'], prime: [], other: 'Spread the fingers apart (abduction: "DAB"), and flex the knuckles while straightening the finger joints. The fingers cannot be moved here yet.', nerve: 'Deep branch of the ulnar nerve', roots: 'C8–T1', origin: 'Facing sides of the metacarpals', insertion: 'Proximal phalanges and extensor expansions of fingers 2 to 4' },
  { key: 'palmar-interossei', name: 'Palmar interossei', parts: ['Palmar interossei muscles'], prime: [], other: 'Bring the fingers together (adduction: "PAD"). The fingers cannot be moved here yet.', nerve: 'Deep branch of the ulnar nerve', roots: 'C8–T1', origin: 'Sides of the metacarpals that face the middle finger', insertion: 'Extensor expansions of fingers 2, 4 and 5' },
  { key: 'lumbricals-hand', name: 'Lumbricals of the hand', parts: ['Lumbrical muscles of hand'], prime: [], other: 'Flex the knuckles while straightening the finger joints. The fingers cannot be moved here yet.', nerve: 'Median nerve (first and second), ulnar nerve (third and fourth)', roots: 'C8–T1', origin: 'Tendons of flexor digitorum profundus', insertion: 'Extensor expansions of fingers 2 to 5' },
  // ---------------------------------------------------------------- hip
  { key: 'iliopsoas', name: 'Iliopsoas (iliacus and psoas major)', parts: ['Iliopsoas muscle.g'], prime: ['hip.flex'], other: 'Also flexes the trunk on the thigh, as in a sit-up from lying.', nerve: 'Femoral nerve (iliacus); branches of the lumbar plexus (psoas major)', roots: 'L1–L3', origin: 'Iliac fossa (iliacus); bodies and transverse processes of T12 to L5 (psoas major)', insertion: 'Lesser trochanter of the femur' },
  { key: 'rectus-femoris', name: 'Rectus femoris (quadriceps)', parts: ['Rectus femoris muscle'], prime: ['kn.ext'], assist: ['hip.flex'], other: 'The one part of the quadriceps that crosses the hip: it flexes the hip as well as extending the knee (kicking a ball).', nerve: 'Femoral nerve', roots: 'L2–L4', origin: 'Anterior inferior iliac spine and the ilium above the acetabulum', insertion: 'Tibial tuberosity, through the patella and the patellar ligament' },
  { key: 'sartorius', name: 'Sartorius', parts: ['Sartorius muscle'], prime: [], assist: ['hip.flex', 'hip.abd', 'hip.er', 'kn.flex'], other: 'Together these give the cross-legged "tailor\'s" position.', nerve: 'Femoral nerve', roots: 'L2–L3', origin: 'Anterior superior iliac spine', insertion: 'Upper medial tibia (pes anserinus)' },
  { key: 'tfl', name: 'Tensor fasciae latae', parts: ['Tensor fasciae latae'], prime: [], assist: ['hip.abd', 'hip.flex', 'hip.ir'], other: 'Tightens the iliotibial tract, steadying the knee.', nerve: 'Superior gluteal nerve', roots: 'L4–S1', origin: 'Anterior superior iliac spine and the front of the iliac crest', insertion: 'Iliotibial tract, to the lateral condyle of the tibia' },
  { key: 'gluteus-maximus', name: 'Gluteus maximus', parts: ['Gluteus maximus muscle'], prime: ['hip.ext'], assist: ['hip.er'], other: 'Works hardest in climbing, running and rising from a chair; quiet in walking on the flat.', nerve: 'Inferior gluteal nerve', roots: 'L5–S2', origin: 'Back of the ilium, sacrum, coccyx, sacrotuberous ligament', insertion: 'Iliotibial tract and gluteal tuberosity of the femur' },
  { key: 'gluteus-medius', name: 'Gluteus medius', parts: ['Gluteus medius muscle'], prime: ['hip.abd'], assist: ['hip.ir'], other: 'Holds the pelvis level while the other leg swings; weak, the pelvis drops on the swinging side (Trendelenburg sign).', nerve: 'Superior gluteal nerve', roots: 'L4–S1', origin: 'Outer surface of the ilium', insertion: 'Lateral side of the greater trochanter' },
  { key: 'gluteus-minimus', name: 'Gluteus minimus', parts: ['Gluteus minimus muscle'], prime: ['hip.abd'], assist: ['hip.ir'], nerve: 'Superior gluteal nerve', roots: 'L4–S1', origin: 'Outer surface of the ilium, below the medius', insertion: 'Front of the greater trochanter' },
  { key: 'adductor-longus', name: 'Adductor longus', parts: ['Adductor longus'], prime: ['hip.add'], assist: ['hip.flex'], nerve: 'Obturator nerve', roots: 'L2–L4', origin: 'Body of the pubis', insertion: 'Middle third of the linea aspera of the femur' },
  { key: 'adductor-brevis', name: 'Adductor brevis', parts: ['Adductor brevis'], prime: ['hip.add'], nerve: 'Obturator nerve', roots: 'L2–L4', origin: 'Body and inferior ramus of the pubis', insertion: 'Upper linea aspera of the femur' },
  { key: 'adductor-magnus', name: 'Adductor magnus', parts: ['Adductor magnus', 'Adductor minimus'], prime: ['hip.add'], assist: ['hip.ext'], other: 'Two muscles in one: its adductor part has the obturator nerve, its hamstring part (to the adductor tubercle) the tibial part of the sciatic nerve.', nerve: 'Obturator nerve and tibial part of the sciatic nerve', roots: 'L2–L4', origin: 'Inferior ramus of the pubis, ramus and tuberosity of the ischium', insertion: 'Linea aspera and adductor tubercle of the femur' },
  { key: 'gracilis', name: 'Gracilis', parts: ['Gracilis muscle'], prime: [], assist: ['hip.add', 'kn.flex'], nerve: 'Obturator nerve', roots: 'L2–L3', origin: 'Body and inferior ramus of the pubis', insertion: 'Upper medial tibia (pes anserinus)' },
  { key: 'pectineus', name: 'Pectineus', parts: ['Pectineus muscle'], prime: [], assist: ['hip.add', 'hip.flex'], nerve: 'Femoral nerve (sometimes the obturator as well)', roots: 'L2–L3', origin: 'Pectineal line of the pubis', insertion: 'Pectineal line of the femur, below the lesser trochanter' },
  { key: 'piriformis', name: 'Piriformis', parts: ['Piriformis muscle'], prime: ['hip.er'], other: 'The sciatic nerve leaves the pelvis just below it (sometimes through it).', nerve: 'Nerve to piriformis', roots: 'S1–S2', origin: 'Front of the sacrum', insertion: 'Top of the greater trochanter' },
  { key: 'obturator-internus', name: 'Obturator internus and the gemelli', parts: ['Obturator internus', 'Superior gemellus muscle', 'Inferior gemellus muscle'], prime: ['hip.er'], nerve: 'Nerve to obturator internus (and superior gemellus); nerve to quadratus femoris (inferior gemellus)', roots: 'L4–S2', origin: 'Inner surface of the obturator membrane and its margin; ischial spine and tuberosity (gemelli)', insertion: 'Medial side of the greater trochanter' },
  { key: 'quadratus-femoris', name: 'Quadratus femoris', parts: ['Quadratus femoris muscle'], prime: ['hip.er'], nerve: 'Nerve to quadratus femoris', roots: 'L4–S1', origin: 'Ischial tuberosity', insertion: 'Quadrate tubercle of the femur' },
  { key: 'obturator-externus', name: 'Obturator externus', parts: ['Obturator externus'], prime: [], assist: ['hip.er'], nerve: 'Obturator nerve', roots: 'L3–L4', origin: 'Outer surface of the obturator membrane and its margin', insertion: 'Trochanteric fossa of the femur' },
  // ---------------------------------------------------------------- hamstrings and quadriceps
  { key: 'biceps-femoris-long', name: 'Biceps femoris, long head (hamstrings)', parts: ['Long head of biceps femoris'], prime: ['kn.flex', 'hip.ext'], assist: ['hip.er'], other: 'With the knee bent it also turns the leg outwards.', nerve: 'Tibial part of the sciatic nerve', roots: 'L5–S2', origin: 'Ischial tuberosity', insertion: 'Head of the fibula' },
  { key: 'biceps-femoris-short', name: 'Biceps femoris, short head', parts: ['Short head of biceps femoris'], prime: ['kn.flex'], other: 'The one part of the hamstrings that does not cross the hip, and the one supplied by the common fibular part of the sciatic nerve.', nerve: 'Common fibular part of the sciatic nerve', roots: 'L5–S2', origin: 'Linea aspera of the femur', insertion: 'Head of the fibula' },
  { key: 'semitendinosus', name: 'Semitendinosus (hamstrings)', parts: ['Semitendinosus muscle'], prime: ['kn.flex', 'hip.ext'], nerve: 'Tibial part of the sciatic nerve', roots: 'L5–S2', origin: 'Ischial tuberosity', insertion: 'Upper medial tibia (pes anserinus)' },
  { key: 'semimembranosus', name: 'Semimembranosus (hamstrings)', parts: ['Semimembranosus muscle'], prime: ['kn.flex', 'hip.ext'], nerve: 'Tibial part of the sciatic nerve', roots: 'L5–S2', origin: 'Ischial tuberosity', insertion: 'Back of the medial condyle of the tibia' },
  { key: 'vastus-lateralis', name: 'Vastus lateralis (quadriceps)', parts: ['Vastus lateralis muscle'], prime: ['kn.ext'], nerve: 'Femoral nerve', roots: 'L2–L4', origin: 'Greater trochanter and lateral lip of the linea aspera', insertion: 'Tibial tuberosity, through the patella and the patellar ligament' },
  { key: 'vastus-medialis', name: 'Vastus medialis (quadriceps)', parts: ['Vastus medialis muscle'], prime: ['kn.ext'], other: 'Its lowest fibres hold the patella from sliding outwards.', nerve: 'Femoral nerve', roots: 'L2–L4', origin: 'Intertrochanteric line and medial lip of the linea aspera', insertion: 'Tibial tuberosity, through the patella and the patellar ligament' },
  { key: 'vastus-intermedius', name: 'Vastus intermedius (quadriceps)', parts: ['Vastus intermedius muscle'], prime: ['kn.ext'], nerve: 'Femoral nerve', roots: 'L2–L4', origin: 'Front and lateral side of the shaft of the femur', insertion: 'Tibial tuberosity, through the patella and the patellar ligament' },
  // ---------------------------------------------------------------- leg and foot
  { key: 'gastrocnemius', name: 'Gastrocnemius', parts: ['Medial head of gastrocnemius', 'Lateral head of gastrocnemius'], prime: ['an.pf'], assist: ['kn.flex'], other: 'Crosses the knee as well as the ankle: strongest at the ankle with the knee straight.', nerve: 'Tibial nerve', roots: 'S1–S2', origin: 'Medial and lateral condyles of the femur', insertion: 'Calcaneus, through the calcaneal (Achilles) tendon' },
  { key: 'soleus', name: 'Soleus', parts: ['Soleus muscle'], prime: ['an.pf'], other: 'Works with the knee bent as well as straight; keeps the body from falling forwards while standing. The ankle jerk reflex (S1) is its and the gastrocnemius\'s.', nerve: 'Tibial nerve', roots: 'S1–S2', origin: 'Head and upper back of the fibula, soleal line of the tibia', insertion: 'Calcaneus, through the calcaneal (Achilles) tendon' },
  { key: 'plantaris', name: 'Plantaris', parts: ['Plantaris muscle'], prime: [], assist: ['an.pf', 'kn.flex'], nerve: 'Tibial nerve', roots: 'S1–S2', origin: 'Lateral supracondylar line of the femur', insertion: 'Calcaneus' },
  { key: 'popliteus', name: 'Popliteus', parts: ['Popliteus muscle'], prime: [], assist: ['kn.flex'], other: 'Unlocks the straight knee: it turns the femur outwards on the planted tibia (or the tibia inwards with the foot free) at the start of flexion. That turn is not drawn here.', nerve: 'Tibial nerve', roots: 'L4–S1', origin: 'Lateral condyle of the femur', insertion: 'Back of the tibia above the soleal line' },
  { key: 'tibialis-anterior', name: 'Tibialis anterior', parts: ['Tibialis anterior muscle'], prime: ['an.df', 'an.inv'], other: 'Weak or paralysed (a common fibular nerve injury), the foot drops and slaps: steppage gait.', nerve: 'Deep fibular (peroneal) nerve', roots: 'L4–L5', origin: 'Lateral condyle and upper lateral surface of the tibia, interosseous membrane', insertion: 'Medial cuneiform and base of the first metatarsal' },
  { key: 'edl', name: 'Extensor digitorum longus', parts: ['Extensor digitorum longus'], prime: [], assist: ['an.df', 'an.ev'], other: 'Straightens toes 2 to 5. The toes cannot be moved here yet.', nerve: 'Deep fibular (peroneal) nerve', roots: 'L5–S1', origin: 'Lateral condyle of the tibia, front of the fibula', insertion: 'Middle and distal phalanges of toes 2 to 5' },
  { key: 'ehl', name: 'Extensor hallucis longus', parts: ['Extensor hallucis longus'], prime: [], assist: ['an.df'], other: 'Straightens the big toe; its strength tests the L5 root. The toes cannot be moved here yet.', nerve: 'Deep fibular (peroneal) nerve', roots: 'L5–S1', origin: 'Middle of the front of the fibula, interosseous membrane', insertion: 'Base of the distal phalanx of the big toe' },
  { key: 'fibularis-tertius', name: 'Fibularis (peroneus) tertius', parts: ['Fibularis tertius muscle'], prime: [], assist: ['an.df', 'an.ev'], nerve: 'Deep fibular (peroneal) nerve', roots: 'L5–S1', origin: 'Lower front of the fibula', insertion: 'Base of the fifth metatarsal' },
  { key: 'tibialis-posterior', name: 'Tibialis posterior', parts: ['Tibialis posterior muscle'], prime: ['an.inv'], assist: ['an.pf'], other: 'Holds up the medial arch of the foot.', nerve: 'Tibial nerve', roots: 'L4–L5', origin: 'Interosseous membrane and the backs of the tibia and fibula', insertion: 'Tuberosity of the navicular, and most bones of the sole' },
  { key: 'fibularis-longus', name: 'Fibularis (peroneus) longus', parts: ['Fibularis longus muscle'], prime: ['an.ev'], assist: ['an.pf'], other: 'Its tendon crosses under the sole: with tibialis anterior a stirrup under the arch.', nerve: 'Superficial fibular (peroneal) nerve', roots: 'L5–S1', origin: 'Head and upper lateral side of the fibula', insertion: 'Base of the first metatarsal and medial cuneiform' },
  { key: 'fibularis-brevis', name: 'Fibularis (peroneus) brevis', parts: ['Fibularis brevis muscle'], prime: ['an.ev'], assist: ['an.pf'], nerve: 'Superficial fibular (peroneal) nerve', roots: 'L5–S1', origin: 'Lower lateral side of the fibula', insertion: 'Tuberosity of the fifth metatarsal' },
  { key: 'fhl', name: 'Flexor hallucis longus', parts: ['Flexor hallucis longus'], prime: [], assist: ['an.pf', 'an.inv'], other: 'Bends the big toe: the last push of the foot as it leaves the ground. The toes cannot be moved here yet.', nerve: 'Tibial nerve', roots: 'S1–S2', origin: 'Lower two thirds of the back of the fibula', insertion: 'Base of the distal phalanx of the big toe' },
  { key: 'fdl', name: 'Flexor digitorum longus', parts: ['Flexor digitorum longus'], prime: [], assist: ['an.pf', 'an.inv'], other: 'Bends toes 2 to 5. The toes cannot be moved here yet.', nerve: 'Tibial nerve', roots: 'S1–S2', origin: 'Back of the tibia, below the soleal line', insertion: 'Bases of the distal phalanges of toes 2 to 5' },
  // ---------------------------------------------------------------- neck
  { key: 'scm', name: 'Sternocleidomastoid', parts: ['Sternocleidomastoid muscle'], prime: ['nk.rotOpp', 'nk.lat', 'nk.flex'], both: ['nk.flex'], other: 'One side turns the face to the opposite side and tilts the head to its own; both together flex the neck. Short on one side from birth: torticollis.', nerve: 'Accessory nerve (cranial nerve XI); C2–C3 carry its sensation', roots: 'CN XI (spinal root, C1–C5)', origin: 'Manubrium of the sternum and medial third of the clavicle', insertion: 'Mastoid process and the superior nuchal line' },
  { key: 'splenius-capitis', name: 'Splenius capitis', parts: ['Splenius capitis muscle'], prime: ['nk.rotSame', 'nk.ext'], assist: ['nk.lat'], both: ['nk.ext'], nerve: 'Dorsal rami of the middle cervical nerves', roots: 'C3–C4', origin: 'Lower half of the nuchal ligament, spinous processes C7 to T3', insertion: 'Mastoid process and the lateral superior nuchal line' },
  { key: 'scalenes', name: 'Scalene muscles', parts: ['Scalenus anterior muscle', 'Scalenus medius muscle', 'Scalenus posterior muscle'], prime: [], assist: ['nk.lat'], other: 'Raise the first two ribs in a deep breath (accessory muscles of inspiration). The brachial plexus and the subclavian artery pass between the anterior and middle scalenes.', nerve: 'Ventral rami of the cervical nerves', roots: 'C3–C8', origin: 'Transverse processes of C2 to C7', insertion: 'First and second ribs' },
  { key: 'longus', name: 'Longus colli and longus capitis', parts: ['Longus colli muscle', 'Longus capitis muscle'], prime: ['nk.flex'], both: ['nk.flex'], nerve: 'Ventral rami of the cervical nerves', roots: 'C1–C6', origin: 'Bodies and transverse processes of the cervical and upper thoracic vertebrae', insertion: 'Bodies of the upper cervical vertebrae, atlas, base of the occipital bone' },
  { key: 'trapezius', name: 'Trapezius', parts: ['Trapezius muscle.g'], prime: [], assist: ['nk.ext', 'nk.lat'], other: 'Moves the shoulder blade, which cannot be moved here yet: the upper (descending) fibres raise it (a shrug), the middle pull it back, the lower pull it down; upper and lower together turn it so the arm can be raised overhead. Weak after injury to the accessory nerve in the posterior triangle of the neck.', nerve: 'Accessory nerve (cranial nerve XI); C3–C4 carry its sensation', roots: 'CN XI (spinal root, C1–C5)', origin: 'External occipital protuberance, nuchal ligament, spinous processes C7 to T12', insertion: 'Lateral third of the clavicle, acromion and spine of the scapula' },
  { key: 'levator-scapulae', name: 'Levator scapulae', parts: ['Levator scapulae'], prime: [], assist: ['nk.lat'], other: 'Raises the shoulder blade and tips its socket down. The shoulder blade cannot be moved here yet.', nerve: 'Dorsal scapular nerve and the cervical nerves C3–C4', roots: 'C3–C5', origin: 'Transverse processes of C1 to C4', insertion: 'Superior angle and upper medial border of the scapula' },
  // ---------------------------------------------------------------- shoulder blade (not moved here)
  { key: 'serratus-anterior', name: 'Serratus anterior', parts: ['Serratus anterior muscle'], prime: [], other: 'Pulls the shoulder blade forwards round the chest (protraction, a punch) and turns it upwards so that the arm can be raised overhead. Its nerve, running down the side of the chest, can be cut in surgery of the armpit: the blade then lifts off the chest ("winging"). The shoulder blade cannot be moved here yet.', nerve: 'Long thoracic nerve', roots: 'C5–C7', origin: 'Outer surfaces of ribs 1 to 8 or 9', insertion: 'Front of the medial border of the scapula' },
  { key: 'rhomboids', name: 'Rhomboid major and minor', parts: ['Rhomboid major muscle', 'Rhomboid minor muscle'], prime: [], other: 'Pull the shoulder blades together (retraction) and turn them down. The shoulder blade cannot be moved here yet.', nerve: 'Dorsal scapular nerve', roots: 'C4–C5', origin: 'Spinous processes C7 to T5', insertion: 'Medial border of the scapula' },
  { key: 'pec-minor', name: 'Pectoralis minor', parts: ['Pectoralis minor muscle'], prime: [], other: 'Pulls the shoulder blade forwards and down; lifts the ribs in a forced breath. The shoulder blade cannot be moved here yet.', nerve: 'Medial pectoral nerve', roots: 'C8–T1', origin: 'Ribs 3 to 5', insertion: 'Coracoid process of the scapula' },
  // ---------------------------------------------------------------- trunk (not moved here)
  { key: 'rectus-abdominis', name: 'Rectus abdominis', parts: ['Rectus abdominis muscle'], prime: [], other: 'Bends the trunk forwards (flexion of the lumbar spine), and squeezes the belly in a forced expiration. The trunk cannot be moved here yet.', nerve: 'Thoraco-abdominal (lower intercostal) and subcostal nerves', roots: 'T7–T12', origin: 'Pubic crest and symphysis', insertion: 'Xiphoid process and costal cartilages 5 to 7' },
  { key: 'external-oblique', name: 'External oblique', parts: ['External abdominal oblique muscle'], prime: [], other: 'One side turns the trunk to the opposite side and bends it to its own; both bend it forwards and squeeze the belly. The trunk cannot be moved here yet.', nerve: 'Thoraco-abdominal and subcostal nerves', roots: 'T7–T12', origin: 'Outer surfaces of ribs 5 to 12', insertion: 'Linea alba, pubic tubercle, front half of the iliac crest' },
  { key: 'internal-oblique', name: 'Internal oblique', parts: ['Internal abdominal oblique muscle'], prime: [], other: 'One side turns the trunk to its own side; both bend it forwards and squeeze the belly. The trunk cannot be moved here yet.', nerve: 'Thoraco-abdominal, subcostal, iliohypogastric and ilio-inguinal nerves', roots: 'T7–L1', origin: 'Thoracolumbar fascia, iliac crest, lateral inguinal ligament', insertion: 'Lower ribs, linea alba, pubis' },
  { key: 'erector-spinae', name: 'Erector spinae', parts: ['Erector spinae.g'], prime: [], other: 'Straightens and holds up the back (extension of the spine), and controls bending forwards. The trunk cannot be moved here yet.', nerve: 'Dorsal rami of the spinal nerves', roots: 'C1–S3 (segment by segment)', origin: 'Sacrum, iliac crest, spinous and transverse processes, ribs', insertion: 'Ribs, transverse and spinous processes above, mastoid process' },
  { key: 'quadratus-lumborum', name: 'Quadratus lumborum', parts: ['Quadratus lumborum muscle'], prime: [], other: 'Bends the trunk to its own side, hitches the pelvis up, and holds the twelfth rib in breathing. The trunk cannot be moved here yet.', nerve: 'Ventral rami of T12 to L4', roots: 'T12–L4', origin: 'Iliac crest and iliolumbar ligament', insertion: 'Twelfth rib and transverse processes of L1 to L4' },
  // ---------------------------------------------------------------- jaw (not moved here)
  { key: 'masseter', name: 'Masseter', parts: ['Superficial part of masseter', 'Deep part of masseter'], prime: [], other: 'Closes the jaw (elevates the mandible): the strongest muscle of chewing for its size. The jaw cannot be moved here yet.', nerve: 'Masseteric nerve, of the mandibular division of the trigeminal (V3)', roots: 'CN V3', origin: 'Zygomatic arch', insertion: 'Ramus and angle of the mandible (outer side)' },
  { key: 'temporalis', name: 'Temporalis', parts: ['Temporalis muscle'], prime: [], other: 'Closes the jaw; its back fibres pull it back (retraction). The jaw cannot be moved here yet.', nerve: 'Deep temporal nerves, of the mandibular division of the trigeminal (V3)', roots: 'CN V3', origin: 'Temporal fossa', insertion: 'Coronoid process and front of the ramus of the mandible' },
  { key: 'medial-pterygoid', name: 'Medial pterygoid', parts: ['Medial pterygoid muscle'], prime: [], other: 'Closes the jaw and, with the lateral pterygoid, moves it from side to side in grinding. The jaw cannot be moved here yet.', nerve: 'Nerve to medial pterygoid, of the mandibular division of the trigeminal (V3)', roots: 'CN V3', origin: 'Medial surface of the lateral pterygoid plate; maxillary tuberosity', insertion: 'Inner surface of the ramus and angle of the mandible' },
  { key: 'lateral-pterygoid', name: 'Lateral pterygoid', parts: ['Superior head of lateral pterygoid muscle', 'Inferior head of lateral pterygoid muscle'], prime: [], other: 'Pulls the condyle of the mandible forwards: thrusts the jaw out and helps to open it; one side swings the jaw to the other in grinding. The jaw cannot be moved here yet.', nerve: 'Nerve to lateral pterygoid, of the mandibular division of the trigeminal (V3)', roots: 'CN V3', origin: 'Greater wing of the sphenoid; lateral surface of the lateral pterygoid plate', insertion: 'Neck of the mandible, and the disc of the jaw joint' },
  { key: 'digastric', name: 'Digastric', parts: ['Digastric muscle.g'], prime: [], other: 'Opens the jaw (with the hyoid held) or lifts the hyoid in swallowing. Two bellies, two nerves: the front belly from the first arch (V3), the back belly from the second (VII). The jaw cannot be moved here yet.', nerve: 'Nerve to mylohyoid (V3) for the anterior belly; facial nerve (VII) for the posterior belly', roots: 'CN V3 and CN VII', origin: 'Mastoid notch of the temporal bone (posterior belly)', insertion: 'Digastric fossa of the mandible (anterior belly); the bellies joined by a tendon slung on the hyoid' },
];

/** the entry for a structure of the atlas (by its name and the groups it is filed under), if there is one */
export function muscleFor(name: string, parents: string[] = []): MuscleEntry | undefined {
  return MUSCLES.find((m) => m.parts.some((p) => p === name || parents.includes(p)));
}
/** the movements an entry makes that can be shown on the body (its prime movements first) */
export const movesOf = (m: MuscleEntry) => [...m.prime, ...(m.assist ?? [])].filter((k) => moveOf(k));
