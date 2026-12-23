/**
 * Motion: how a scene says what moves. A scene's `motion` is data, not code: a few tracks, every one a function of a
 * single number t that runs from 0 to 1 over the cycle (or the sequence). Nothing is simulated and nothing is
 * remembered from one frame to the next, so the scrubber can be set to any moment, forwards or backwards. The engine
 * that plays it is player.ts; the guide for authors is in the README ("Motion: how to add it to a scene").
 *
 * Motion is a claim like any other in this app, so it carries one of three labels, shown in the player:
 *   'recorded'   the motion itself is in the data (a time series of real shapes);
 *   'computed'   the shapes are real or built to measurements, and the motion follows published curves or speeds,
 *                each cited in a constant comment of the form `/** what. measured: … (source; url) *\/`;
 *   'schematic'  a diagram of a sequence: the order is right, the timing is not to scale.
 */
import type * as THREE from 'three';

export type Vec3 = [number, number, number];
/** samples of a quantity, evenly spaced: over t from 0 to 1 (a time course) or along a length. Any number of them (two or more) */
export type Curve = number[];
export type Ease = 'linear' | 'smooth' | 'in' | 'out' | 'step';

export interface MotionPhase {
  /** where it begins, 0 to 1; the first is 0, and each lasts until the next begins */
  at: number;
  name: string;
  /** what happens, in a sentence or three: the teaching content. Shown under the scrubber, and asked in the quiz */
  text: string;
  /** parts the view moves to when this phase begins (unless she has moved the camera herself) */
  look?: string[];
  /** or a box to move to (two opposite corners, in the motion's units), where no part marks the place */
  frame?: [Vec3, Vec3];
  /** the side it is looked at from (a direction from the subject to the eye), where the scene's own view does not show it */
  from?: Vec3;
  /** a way down the zoom ladder from this phase (a motion of the body): a structure by reference, whose first step down
   *  (zoom.ts, ENTRY) is offered under the caption; or `µ:<scene>` for a scene named directly */
  deeper?: string;
}

/** One moment of a keyed part. Only what is given is keyed; each quantity runs between the keys that give it. */
export interface Key {
  at: number;
  /** moved by this much from where it was built */
  pos?: Vec3;
  /** turned about `pivot`: angles about x, y and z, radians */
  rot?: Vec3;
  /** the same as a quaternion (x, y, z, w), for a turn that was computed; used instead of `rot` */
  quat?: [number, number, number, number];
  /** grown or shrunk about `pivot`: one factor, or one for each axis */
  scale?: number | Vec3;
  /** a colour (linear red, green, blue), and how much of it is laid over the part's own colour (0 to 1; 1 if left out) */
  color?: Vec3; tint?: number;
  /** drawn or not, from this key on */
  show?: boolean;
  /** how this key is arrived at from the one before (default 'smooth') */
  ease?: Ease;
}
/** A part, or a piece of one, moved, turned, resized, recoloured or hidden by keys: for things that step. */
export interface KeysTrack {
  kind: 'keys';
  /** a part, by its name or its id */
  part: string;
  /** only the piece of it inside this box (two opposite corners), where the part is several things in one mesh */
  within?: [Vec3, Vec3];
  /** the point it turns and scales about (default: the middle of the part, or of the box) */
  pivot?: Vec3;
  /** how strongly a keyed colour also glows (0: not at all) */
  glow?: number;
  keys: Key[];
}
/**
 * A part bent out of shape in the vertex shader; its geometry is never touched. Every point of it follows the same
 * `curve` in time, each a little later than the one before: at a point a fraction u of the way along `axis` the value is
 * amount × curve(t − delay(u)). With no delay the whole part moves together (a chamber changing volume); with a delay
 * that grows along the axis it is a travelling wave (peristalsis, a pulse wave, an action potential).
 */
export interface DeformTrack {
  kind: 'deform';
  part: string;
  within?: [Vec3, Vec3];
  /** 'radial': swell and shrink about the axis (about the point `origin` alone if `about` is 'point').
   *  'colour' with `about` 'point': u is the distance from `origin` over `length` instead of the way along the axis, so
   *  a delay that grows with u makes a spot that spreads outwards (and a delay of a whole cycle keeps it from the rest).
   *  'shift': move along `dir` (with `grow`, by more the further along the axis: a shear).
   *  'bend': turn about the hinge through `origin` along `dir` (with `grow`, by more the further along the axis: a bend).
   *  'colour': lay `colors` over it (drawn for each pixel, so the band is sharp however coarse the mesh) */
  mode: 'radial' | 'shift' | 'bend' | 'colour';
  /** where the axis starts, the way it runs, and how long it is: u goes from 0 at `origin` to 1 at `length` along it */
  origin: Vec3; axis?: Vec3; length?: number;
  /** 'shift': the way it moves. 'bend': the hinge */
  dir?: Vec3;
  about?: 'axis' | 'point';
  grow?: boolean;
  /** the value over one cycle (0 to 1). 'radial': a fraction of the radius; 'shift': a length; 'bend': radians */
  curve?: Curve;
  amount?: number;
  /** 'colour': the colour over one cycle, as red, green, blue and how much of it (0: the part's own colour) */
  colors?: [number, number, number, number][];
  /** 'colour': it fades out between these two distances along u (from `origin`; with `about` 'point', in any direction), in
   *  the motion's units: a spot with a soft edge, worked out for each pixel however long the part's triangles are */
  fade?: [number, number];
  glow?: number;
  /** how much later the far end follows than the near end, as a fraction of the cycle; or the lateness along the
   *  axis as samples (so a wave may dwell and jump: saltatory conduction) */
  delay?: number | Curve;
}
/** Small balls moving along paths: ions, blood cells, vesicles, molecules. One instanced mesh for the whole track. */
export interface FlowTrack {
  kind: 'flow';
  /** what the balls are, for the legend in the player */
  name: string;
  /** one or more paths as points, or the centre line of a part (see `centreLine`) */
  paths: (Vec3[] | { part: string; axis?: 'x' | 'y' | 'z'; n?: number })[];
  count: number;
  radius: number;
  /** the colour along the path, from its start to its end (blood turning from blue to red); one colour for no change */
  colors: Vec3[];
  /** with no `emit`, a steady stream: how many times each ball runs the path in one cycle (default 1) */
  laps?: number;
  /** how fast the stream goes over the cycle, relative (it is added up, so t can still be set to any moment) */
  speed?: Curve;
  /** the balls leave the start of the path only between these two moments of t, spread evenly … */
  emit?: [number, number];
  /** … and each takes this fraction of the cycle to reach the end, where it vanishes (default 0.2) */
  life?: number;
  /** how far to either side of the path the balls are scattered */
  spread?: number;
  /** balls that have arrived stay at the end of the path instead of vanishing, until this moment of t */
  hold?: number;
  brightness?: number;
}
/** One of several parts drawn at a time: a recorded time series (the six, or forty, time points of a dividing cell). */
export interface SwapTrack {
  kind: 'swap';
  parts: string[];
  /** when each begins to be shown, 0 to 1 (default: evenly spaced) */
  at?: number[];
}
/** A small graph in the player, with a dot that moves in step with t. */
export interface TraceTrack {
  kind: 'trace';
  title: string;
  x: { label: string; unit: string; min: number; max: number };
  y: { label: string; unit: string; min: number; max: number };
  /** each line: its values over t, evenly spaced; with `xs` it is a loop of points instead (pressure against volume) */
  /** `still`: a fixed line drawn dashed, with no dot moving along it (a relationship drawn beside a loop: the ESPVR) */
  /** `during`: drawn only while t lies in [from, to) (several cases shown one after another on one plot, so that only the one playing is seen) */
  /** `gaps`: stretches of t where a time course has no value and its line is broken (bone conduction, not tested above 4 kHz) */
  series: { name: string; color: string; values: Curve; xs?: Curve; still?: boolean; during?: [number, number]; gaps?: [number, number][] }[];
  /** levels worth a dashed line and a word (threshold, resting potential) */
  marks?: { y: number; label: string }[];
  /** stretches of the y axis worth a bracket and a word (the volumes of a spirogram), drawn to the right of the plot in
   *  columns: `col` 0 is the nearest */
  spans?: { from: number; to: number; label: string; col?: number }[];
  /** moments of the x axis worth a dashed line and a word (the first second of a forced breath) */
  times?: { x: number; label: string }[];
  /** the line is drawn as t goes: what is still to come is faint (a time course only: not with `xs`) */
  drawn?: boolean;
  /** how tall the plot is, in pixels (default 104) */
  height?: number;
}
/**
 * Whole parts moved rigidly by one curve: turned about an axis through `pivot`, and shifted. No shader slot is used (the
 * meshes' own places are moved), so one track drives any number of parts and a motion may have any number of these:
 * the ribs of a breathing chest, the bones of a joint.
 */
export interface RigidTrack {
  kind: 'rigid';
  /** the parts moved together: names or ids; on the body, references (`Fifth rib@l`, `Sternum.g`) */
  parts: string[];
  pivot: Vec3;
  /** the turn when the curve reads 1, as a rotation vector: it points along the axis, and its length is the angle in radians */
  turn: Vec3;
  /** a move added to the turn, when the curve reads 1 */
  shift?: Vec3;
  /** how much of the turn and the move over the cycle (it may go below 0 and above 1) */
  curve: Curve;
  amount?: number;
}
/**
 * A displacement field: a lattice of moves over a box of space, laid over everything in the box whatever part it
 * belongs to. Each point is moved by amount × curve(t) × field(where it was built), read between the lattice's points.
 * For a deformation that no one axis describes and that several structures must share, so that their surfaces stay
 * together: lungs against the chest wall and the diaphragm, skin over ribs. The author works the lattice out once, in
 * ordinary code, from whatever rule the motion follows. One shader slot serves every part in the box.
 */
export interface FieldTrack {
  kind: 'field';
  /** the box the lattice spans: two opposite corners */
  box: [Vec3, Vec3];
  /** how many lattice points along x, y and z (2 or more each) */
  dims: [number, number, number];
  /** the move of each lattice point when the curve reads 1: three numbers a point, x running fastest, then y, then z.
   *  It should fall to nothing at the faces of the box */
  values: Float32Array | number[];
  /** a finer lattice over part of the box, read there in place of the other (for parts that the coarse one would blur):
   *  its box, inside the other's, its points and moves as above. It should agree with the other on its faces */
  fine?: { box: [Vec3, Vec3]; dims: [number, number, number]; values: Float32Array | number[] };
  curve: Curve;
  amount?: number;
  /** tissue classes it leaves alone (bone that a rigid track moves), or the only ones it moves */
  except?: string[];
  only?: string[];
}
/** Live numbers in the player, several at once: each follows a curve over t, or is a steady value given as text. */
export interface Readout {
  label: string;
  unit: string;
  /** its value over t … */
  values?: Curve;
  /** … or what to print, where it does not change (a textbook's steady value) */
  text?: string;
  /** decimal places (default 0), and whether a plus sign is printed */
  digits?: number; sign?: boolean;
  /** a line of words rather than a number (a bedside manoeuvre and what it does): given the whole row, and wrapped */
  wide?: boolean;
  /** words in place of the number: the value (rounded) picks one, counting from 0 (what is happening now: "normal", "obstructive") */
  words?: string[];
}
export interface ReadoutTrack {
  kind: 'readout';
  items: Readout[];
  /** one sentence under the numbers: which are worked out and which are steady values from a source */
  note?: string;
}
/**
 * Limbs turned at their joints (a motion of the body: walking). Each limb is a chain of hinges from the trunk outwards,
 * each hinge turning by its own curve. Its bones are moved whole, by their meshes' own places (every hinge above a bone
 * composed, so a shank turns with the thigh and at the knee), and so are tapped where they are. Everything soft that
 * belongs to the limb (muscle, skin, ligament, vessel, nerve) is turned in the vertex shader, each point by weights that
 * depend only on where it lies at rest, as the movement rig weighs it (motion.ts): how much it belongs to the limb, and
 * how far past each joint it lies. No shader slot. At most five limbs of ten hinges each.
 *
 * A `part` (the head and neck, the lower jaw: a muscle's action) is told by a plane alone: what lies past it, within a
 * width of the midline (`region`); its hair goes with it. Several hinges may share one centre, each with its own axis
 * (flexion, abduction and rotation of one joint), or follow one another up a column (the neck, its turn shared out).
 */
export interface Hinge {
  name: string;
  /** the joint's centre, and the axis it turns about (a turn by +angle about it follows the right-hand rule), in the body's frame */
  centre: Vec3; axis: Vec3;
  /** its angle over the cycle, radians */
  curve: Curve;
  /** what it carries, beyond the first hinge of a limb (which carries all that belongs to the limb): the points past the
   *  plane through `centre` across `along`, eased in from `from` to `to` metres along it */
  along?: Vec3; from?: number; to?: number;
  /** and nothing above this height (the body's frame as it stands): for a hinge whose plane stands upright, so that the
   *  half of the limb past it is not only the part it turns. The toes': the plane across the foot at the metatarsal heads
   *  runs up the whole leg, and the front of the thigh and the groin lie past it too (the movement rig caps its toes the
   *  same way: ../motion.ts, toesW) */
  below?: number;
}
export interface Limb {
  /** how what belongs to it is told: a leg is what lies below the line of the groin on its own side of the midline; an
   *  arm is what lies within reach of the line of its bones */
  kind: 'leg' | 'arm' | 'part';
  side: 'l' | 'r';
  hinges: Hinge[];
  /** a leg: the plane of the groin (a point on it, the way across it into the leg, and where the leg eases in, in metres along that way) */
  groin?: { at: Vec3; dir: Vec3; from: number; to: number };
  /** an arm: its line at rest (shoulder, elbow, wrist, fingertip); how far inwards of the line it reaches at the upper arm,
   *  the forearm and the hand; how far outwards; and how far forwards or backwards */
  line?: [Vec3, Vec3, Vec3, Vec3]; inner?: [number, number, number]; outer?: number; depth?: number;
  /** an arm: its own skin, by the names of its regions (references). Where the hand lies against the hip no distance tells
   *  the two apart: this skin goes with the arm and never the leg, and other skin follows the arm only near the shoulder.
   *  A leg: its own skin (the thigh, knee, leg and foot): it belongs to the leg right up to the midline, where the two thighs
   *  meet, instead of being shared out across it as everything else there is (the movement rig's `legShare`, ../motion.ts) */
  skin?: string[];
  /** a part: what belongs to it lies past the plane through `at` across `dir` (eased in from `from` to `to` metres along
   *  it), within `half` metres of the plane's point side to side (eased over `band`) up to the height `above`, all of its
   *  width above that, and nothing below the height `below` (eased over `band`); heights in the body's frame, metres */
  region?: { at: Vec3; dir: Vec3; from: number; to: number; half: number; band: number; above?: number; below?: number };
  /** a part: how far above its plane's point it may reach (metres; default 0.45), so that a whole trunk can be one part.
   *  What belongs to an arm of the same track is left to the arm (the arm's own chain should then begin with the part's hinges) */
  reach?: number;
  /** the bones moved whole, each set with how many hinges of the chain carry it (1: the first alone); a set may also turn
   *  by its own `turn` before the chain carries it (the kneecap gliding round the femoral groove: bodymotion/patella.ts) */
  bones: { parts: string[]; depth: number; turn?: { centre: Vec3; axis: Vec3; curve: Curve; /** and a move after the turn, x, y and z over the cycle (metres) */ shift?: [Curve, Curve, Curve] } }[];
  /** an arm: the region that rides with the shoulder blade (soft tissue and skin over and on it, behind a plane square to
   *  `dir` through `at`, eased in from `from` to `to` metres along it; outwards of `inner` metres from the midline, eased over
   *  `band`; between the heights `below` and `above`, eased over `band`). It is carried by the first hinge only (the blade's
   *  upward turn), as the arm itself is */
  girdle?: { at: Vec3; dir: Vec3; from: number; to: number; inner: number; band: number; below: number; above: number };
  /** an arm: how the structures round the armpit follow it, each set by references (no shader slot: a list in the curve
   *  texture). 'insertion': drawn after the humerus near where it inserts, less the farther from it (pectoralis major,
   *  latissimus dorsi, teres major; `blade`: and turned with the shoulder blade, teres major); 'ribs': stays on the chest
   *  wall (serratus anterior); 'blade+arm': with the shoulder blade, and with the arm by where it lies (subscapularis,
   *  coracobrachialis, short head of biceps); 'blade': with the shoulder blade alone (pectoralis minor); 'cord': with the
   *  arm by how far down it lies along the humerus (the axillary vessels, the cords and nerves of the brachial plexus);
   *  'girdle': with the shoulder blade's region (`girdle`) and never the arm (trapezius, rhomboids, levator scapulae, the
   *  suprascapular vessels and nerve). Anything else whose middle lies on the trunk does not follow the arm at all (the
   *  thorax and what it holds, the chest wall's muscles, the vessels and nerves on it) */
  folds?: { parts: string[]; mode: 'insertion' | 'ribs' | 'blade+arm' | 'blade' | 'cord' | 'girdle'; blade?: boolean }[];
  /** an arm: how many of its first hinges are the trunk's (a `part` of the same track, listed after it), so that what
   *  lies on the trunk near the shoulder is carried by those and the shoulder's first hinge only. (Not with `girdle`,
   *  whose region rides the chain's first hinge) */
  inherit?: number;
}
export interface LimbsTrack {
  kind: 'limbs';
  limbs: Limb[];
  /** the whole body raised (+) or lowered over the cycle, metres (so that a foot stays on the floor) */
  lift?: Curve;
  /** the whole body moved to its left (+x) or right over the cycle, metres (the sway of walking) */
  sway?: Curve;
  /** the whole body moved forwards (+z) or backwards over the cycle, metres (a squat: the feet kept where they stand) */
  surge?: Curve;
  /** the whole body turned about `centre` (walking: the pelvis, about the middle of the hip centres), by turns about
   *  axes fixed in the body as it stands, the first outermost (p' = R1 R2 … p); each angle over the cycle in radians.
   *  The limbs' numbers stay in the body as it stands: the turn is laid over everything, as the lift is */
  turn?: { centre: Vec3; axes: { axis: Vec3; curve: Curve }[] };
}
/**
 * Arrows and dots that ride with the body (forces, a centre of mass): each a place over the cycle (three curves, in
 * the motion's units and the body's frame as it stands) and, for an arrow, a vector over the cycle (three curves; an
 * arrow shorter than `least` is not drawn). Drawn through the tissue in front (x-ray) unless `xray` is false. No shader slot.
 */
export interface VectorTrack {
  kind: 'vector';
  /** for the legend */
  name: string;
  color: Vec3;
  items: { at: [Curve, Curve, Curve]; vec?: [Curve, Curve, Curve] }[];
  /** the shaft's radius (an arrow) or the dot's (motion units); the head is drawn in proportion */
  radius: number;
  least?: number;
  xray?: boolean;
}
/**
 * Dots flowing along lines through the whole body (blood round the circulation, air in and out of the airway; nerve
 * signals and food are meant to follow): one draw call for the whole track, drawn through the tissue (x-ray) so that
 * what flows inside an organ is seen from outside. A track is lanes; each lane is a line (built with bodymotion/paths.ts)
 * and one of two ways of moving:
 *  - a stream (`times`): dots evenly spaced in time ride the lane over and over, each taking `times`' last value
 *    (seconds of life) to run it at the mean speed, faster or slower over the cycle by `speed`; `times` places the dots
 *    along it (slow where the times crowd: a capillary bed). The engine fits the number of dots so the cycle repeats
 *    without a jump, changing the lane's time by under about 1 %.
 *  - a tide (`shift`): `count` dots fixed in a column of fluid, spread over `span` of the lane at t = 0, carried to and
 *    fro by `shift(t)` (a share of the lane); a dot off either end is not drawn. A dot that has passed `turn` since the
 *    cycle began takes the last colour (air that has been in the alveoli), as does one that began beyond 0.
 *  - pulses (`times` and `pulses`): a nerve signal. Each pulse runs the lane once, from t0 to t1, with a short train of
 *    dots behind its head; it is not drawn before it leaves or after it arrives. Pulses are always drawn (lite or not).
 * Fewer dots are drawn when the frame rate governor steps down (lite).
 */
export interface StreamLane {
  /** the line, in the motion's units (on the body: metres, the body's frame) */
  points: Vec3[];
  /** a stream: the time (seconds of life, at the mean speed) at which a dot passes each point: 0 first, rising */
  times?: number[];
  /** a stream: about how many dots a second pass a point (default 4) */
  rate?: number;
  /** a stream: its relative speed over the cycle (its mean is taken as 1) */
  speed?: Curve;
  /** a tide: the share of the lane the column has moved by, over the cycle (+ along the lane) */
  shift?: Curve;
  /** a tide: how many dots, and over what share of the lane they lie at t = 0 (may begin below 0: outside the body) */
  count?: number; span?: [number, number];
  /** a tide: past this share of the lane a dot has done its exchange, and keeps the last colour for the rest of the cycle */
  turn?: number;
  /** a tide: a dot that begins beyond this share of the lane begins in the last colour (air already in the body); default 0 */
  inside?: number;
  /** a tide: the column goes on beyond both ends of the lane, so a dot leaving one end is the next parcel coming in at the other (as many dots as fill the lane, whatever the size of the breath) */
  wrap?: boolean;
  /** a tide: the share of the lane at each point, rising from 0 to 1 (default: by length), where equal shares are not equal lengths (a volume of air outside the body, in the airway, in the alveoli) */
  marks?: number[];
  /** colours along the lane, start to end (a stream), or before and after the turn (a tide); default the track's */
  colors?: Vec3[];
  /** how far to either side of the line the dots are scattered (motion units) */
  spread?: number;
  /** pulses instead of a steady stream (a nerve signal): each [t0, t1] sends one pulse along the lane, leaving the start
   *  at t0 and reaching the end at t1 (shares of the cycle); `times` then only place it along the way (any units: a pulse
   *  stands still where two points share a place, a synapse). Not drawn before t0 or after it has arrived */
  pulses?: [number, number][];
  /** a pulse: how many dots follow its head, each `trail` (a share of the cycle) behind the one before, smaller and dimmer */
  train?: number; trail?: number;
}
export interface StreamTrack {
  kind: 'stream';
  /** what the dots are, for the legend */
  name: string;
  /** for the legend (and any lane that has none) */
  colors: Vec3[];
  /** the dots' radius (motion units), and the least size they are drawn at on screen (CSS pixels across, default 3) */
  radius: number; minPx?: number;
  lanes: StreamLane[];
  /** drawn through the tissue in front (default true), or hidden behind it */
  xray?: boolean;
  brightness?: number;
  /** drawn as blood cells: each dot a little larger or smaller and lighter or darker than the next (a fixed scatter), shaded as a disc with a paler middle (a red cell's central pallor). Drawing only: the dots still stand for a stream, not for single cells */
  cells?: boolean;
}
export type Track = KeysTrack | DeformTrack | FlowTrack | SwapTrack | TraceTrack | RigidTrack | FieldTrack | ReadoutTrack | LimbsTrack | StreamTrack | VectorTrack;
/** What the engine plays: a microscopic scene, or one state of a motion of the body (bodymotion/). */
export interface Moving { key: string; motion?: Motion; view?: [number, number, number] }

export interface Motion {
  kind: 'recorded' | 'computed' | 'schematic';
  /** tissue classes drawn with a wet, living surface while this motion is on screen (wetlook.ts): a glossy film with its fresnel, a little more light under the surface. Put back when it is let go */
  wet?: string[];
  /** how long one cycle (or the whole sequence) lasts in life, in seconds */
  seconds: number;
  /** how long it plays for at 1× */
  shown: number;
  loop: boolean;
  /** one sentence: what moves, by what rule, from what source */
  note: string;
  /** what the stretch of time is, for the sentence that states the time scale ("One heartbeat"). Default: "One cycle" or "The sequence" */
  span?: string;
  /** anything more that must be said about the time scale (a step that is compressed) */
  scale?: string;
  /** the steps are not all stretched alike, so no single factor is stated: `scale` must then say which step takes how long in life */
  uneven?: boolean;
  /** the captions that follow the scrubber */
  phases: MotionPhase[];
  /** positions and lengths in the tracks are in the scene's own units: metres = units × per, then moved by `origin` */
  units?: { per: number; origin: Vec3 };
  /** the tracks; or a function of the built geometry, where a track must be measured from it */
  tracks: Track[] | ((geometry: (part: string) => THREE.BufferGeometry | undefined) => Track[]);
}

// ---------------------------------------------------------------- helpers for authors
/** n samples of a function of t (0 to 1) */
export const sample = (f: (t: number) => number, n = 64): Curve => Array.from({ length: n }, (_, k) => f(k / (n - 1)));
/** a curve read at x (0 to 1), between its samples. Its first sample is at 0 and its last at 1; with `loop`, x wraps round (so a curve that repeats should end where it began) */
export function at(c: Curve, x: number, loop = false): number {
  const n = c.length;
  if (n === 1) return c[0];
  if (loop) x -= Math.floor(x);
  const f = Math.min(1, Math.max(0, x)) * (n - 1), i = Math.min(n - 2, Math.floor(f));
  return c[i] + (c[i + 1] - c[i]) * (f - i);
}
/** a curve through points (x, y), x rising from 0 to 1, with a smooth step between each pair: for a time course known by its landmarks */
export function through(points: [number, number][], n = 128): Curve {
  return sample((t) => {
    let k = 0; while (k < points.length - 2 && t > points[k + 1][0]) k++;
    const [x0, y0] = points[k], [x1, y1] = points[k + 1], u = Math.min(1, Math.max(0, (t - x0) / Math.max(1e-9, x1 - x0))), e = u * u * (3 - 2 * u);
    return y0 + (y1 - y0) * e;
  }, n);
}
/** colours for a curve: each sample of `values` is given the colour of the stops it lies between (stops: value, red, green, blue, amount) */
export function ramp(values: Curve, stops: [number, number, number, number, number][]): [number, number, number, number][] {
  return values.map((v) => {
    let k = 0; while (k < stops.length - 2 && v > stops[k + 1][0]) k++;
    const a = stops[k], b = stops[k + 1], u = Math.min(1, Math.max(0, (v - a[0]) / Math.max(1e-9, b[0] - a[0])));
    return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u, a[4] + (b[4] - a[4]) * u];
  });
}
/** The centre line of a long part: its vertices gathered into `n` slices along an axis (its longest side if none is
 *  given), and the middle of each slice. Good for a tube that does not double back on itself. */
export function centreLine(g: THREE.BufferGeometry, axis?: 'x' | 'y' | 'z', n = 24): Vec3[] {
  const p = g.attributes.position, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const get = (i: number, a: number) => (a === 0 ? p.getX(i) : a === 1 ? p.getY(i) : p.getZ(i));
  for (let i = 0; i < p.count; i++) for (let a = 0; a < 3; a++) { const v = get(i, a); if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
  const size = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], ax = axis ? 'xyz'.indexOf(axis) : size.indexOf(Math.max(...size));
  const sum = Array.from({ length: n }, () => [0, 0, 0, 0]);
  for (let i = 0; i < p.count; i++) { const k = Math.min(n - 1, Math.floor(((get(i, ax) - lo[ax]) / Math.max(1e-12, size[ax])) * n)); sum[k][0] += p.getX(i); sum[k][1] += p.getY(i); sum[k][2] += p.getZ(i); sum[k][3]++; }
  return sum.filter((s) => s[3] > 0).map((s) => [s[0] / s[3], s[1] / s[3], s[2] / s[3]] as Vec3);
}
/** the tracks of a motion, measured from the built geometry where they have to be */
export const tracksOf = (m: Motion, geometry: (part: string) => THREE.BufferGeometry | undefined): Track[] => (typeof m.tracks === 'function' ? m.tracks(geometry) : m.tracks);
/** the phase that t falls in */
export function phaseAt(m: Motion, t: number): number { let k = 0; for (let i = 0; i < m.phases.length; i++) if (t >= m.phases[i].at - 1e-9) k = i; return k; }
/** the sentence that states the time scale */
export function timeScale(m: Motion): string {
  const n = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en-GB') : v >= 10 ? v.toFixed(0) : String(+v.toPrecision(2)));
  const life = m.seconds >= 86400 * 365.25 * 2 ? `${n(m.seconds / (86400 * 365.25))} years` : m.seconds >= 3600 * 48 ? `${n(m.seconds / 86400)} days` : m.seconds >= 7200 ? `${n(m.seconds / 3600)} hours` : m.seconds >= 120 ? `${n(m.seconds / 60)} minutes` : m.seconds >= 0.1 ? `${n(m.seconds)} s` : m.seconds >= 1e-3 ? `${n(m.seconds * 1e3)} ms` : `${n(m.seconds * 1e6)} µs`;
  const f = m.shown / m.seconds, rate = Math.abs(f - 1) < 0.02 ? 'at its real speed' : f > 1 ? `slowed ${n(f)} times` : `speeded up ${n(1 / f)} times`;
  return `${m.span ?? (m.loop ? 'One cycle' : 'The sequence')}: ${m.uneven ? 'about ' : ''}${life} in life, shown in ${n(m.shown)} s${m.uneven ? '' : ` (${rate})`}.${m.scale ? ` ${m.scale}` : ''}`;
}
export const KIND_LABEL: Record<Motion['kind'], string> = { recorded: 'Recorded', computed: 'Computed from measurements', schematic: 'Schematic' };
export const KIND_MEANS: Record<Motion['kind'], string> = {
  recorded: 'The motion itself is in the data.',
  computed: 'The shapes are real or built to measurements; the motion follows published curves and speeds.',
  schematic: 'A diagram of a sequence: the order is right, the timing is not to scale.',
};

/** What is wrong with a scene's motion, if anything: used by scripts/check-study.mjs and, in the app, before it is played. */
export function checkMotion(m: Motion, parts: { id: string; name: string; geometry: THREE.BufferGeometry }[], /** on the body: does this reference name anything? (instead of the list of parts) */ resolves?: (ref: string) => boolean): string[] {
  const bad: string[] = [], has = (p: string) => (resolves ? resolves(p) : parts.some((x) => x.name === p || x.id === p));
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v), vec = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(num);
  if (!['recorded', 'computed', 'schematic'].includes(m.kind)) bad.push(`its kind is ${JSON.stringify(m.kind)}: recorded, computed or schematic`);
  if (!m.note || m.note.trim().length < 20) bad.push('no note saying what moves, by what rule, from what source');
  if (!(m.seconds > 0) || !(m.shown > 0)) bad.push('seconds and shown must be above zero');
  if (m.uneven && !m.scale) bad.push('its steps are not stretched alike (uneven), so `scale` must say how long each takes in life');
  if (m.shown < 1 || m.shown > 120) bad.push(`it plays for ${m.shown} s: between 1 and 120`);
  if (!Array.isArray(m.phases) || m.phases.length < 2) bad.push('fewer than two phases');
  else {
    if (m.phases[0].at !== 0) bad.push('the first phase must begin at 0');
    m.phases.forEach((p, i) => {
      if (!num(p.at) || p.at < 0 || p.at >= 1) bad.push(`phase ${i + 1} begins at ${p.at}: from 0 to below 1`);
      if (i && !(p.at > m.phases[i - 1].at)) bad.push(`phase ${i + 1} (${p.name}) does not begin after the one before`);
      if (!p.name?.trim()) bad.push(`phase ${i + 1} has no name`);
      if (!p.text || p.text.trim().length < 20) bad.push(`phase ${i + 1} (${p.name}) has no text`);
      for (const l of p.look ?? []) if (!has(l)) bad.push(`phase ${i + 1} looks at ${JSON.stringify(l)}, which the scene does not have`);
      if (p.frame && !(vec(p.frame[0]) && vec(p.frame[1]))) bad.push(`phase ${i + 1}: frame is two corners`);
      if (p.from && !vec(p.from)) bad.push(`phase ${i + 1}: from is a direction`);
      if (p.deeper && !p.deeper.startsWith('µ:') && !has(p.deeper)) bad.push(`phase ${i + 1} goes deeper from ${JSON.stringify(p.deeper)}, which is not there`);
    });
    if (new Set(m.phases.map((p) => p.name)).size !== m.phases.length) bad.push('two phases with one name');
  }
  if (m.units && (!num(m.units.per) || !vec(m.units.origin))) bad.push('units: a number per unit and an origin');
  let tracks: Track[];
  try { tracks = tracksOf(m, (p) => parts.find((x) => x.name === p || x.id === p)?.geometry); } catch (e) { bad.push(`its tracks could not be made: ${(e as Error).message}`); return bad; }
  if (!Array.isArray(tracks) || !tracks.length) { bad.push('no tracks'); return bad; }
  let slots = 0, traces = 0, fields = 0, readouts = 0, limbs = 0;
  tracks.forEach((tr, i) => {
    const w = `track ${i + 1} (${tr.kind})`;
    const part = (p: string) => { if (!has(p)) bad.push(`${w}: no part named ${JSON.stringify(p)}`); };
    const box = (b?: [Vec3, Vec3]) => { if (b && !(vec(b[0]) && vec(b[1]))) bad.push(`${w}: within is two corners`); };
    if (tr.kind === 'keys') {
      part(tr.part); box(tr.within); if (tr.within) slots++;
      if (!tr.keys?.length) bad.push(`${w}: no keys`);
      tr.keys?.forEach((k, j) => {
        if (!num(k.at) || k.at < 0 || k.at > 1) bad.push(`${w}: key ${j + 1} is at ${k.at}`);
        if (j && k.at < tr.keys[j - 1].at) bad.push(`${w}: key ${j + 1} comes before the one before it`);
        if ((k.pos && !vec(k.pos)) || (k.rot && !vec(k.rot)) || (k.color && !vec(k.color)) || (k.quat && !(k.quat.length === 4 && k.quat.every(num))) || (k.scale !== undefined && !num(k.scale) && !vec(k.scale))) bad.push(`${w}: key ${j + 1} has a value that is not a number`);
      });
    } else if (tr.kind === 'deform') {
      part(tr.part); box(tr.within); slots++;
      if (!['radial', 'shift', 'bend', 'colour'].includes(tr.mode)) bad.push(`${w}: mode ${JSON.stringify(tr.mode)}`);
      if (!vec(tr.origin)) bad.push(`${w}: no origin`);
      if (tr.mode === 'colour') { if (!tr.colors || tr.colors.length < 2 || !tr.colors.every((c) => c.length === 4 && c.every(num))) bad.push(`${w}: colours are needed, each red, green, blue and amount`); }
      else if (!tr.curve || tr.curve.length < 2 || !tr.curve.every(num)) bad.push(`${w}: a curve of two or more numbers is needed`);
      if (tr.fade && !(tr.mode === 'colour' && tr.fade.length === 2 && tr.fade.every(num) && tr.fade[1] > tr.fade[0] && (tr.length ?? 0) > 0)) bad.push(`${w}: a fade is two rising distances, on a colour with a length`);
      if ((tr.mode === 'shift' || tr.mode === 'bend') && !vec(tr.dir)) bad.push(`${w}: ${tr.mode} needs dir`);
      if ((tr.delay !== undefined || tr.grow) && !(vec(tr.axis) && (tr.length ?? 0) > 0)) bad.push(`${w}: a delay or grow needs an axis and a length`);
      if (Array.isArray(tr.delay) && !tr.delay.every(num)) bad.push(`${w}: the delay has a value that is not a number`);
    } else if (tr.kind === 'flow') {
      if (!tr.name?.trim()) bad.push(`${w}: no name for the legend`);
      if (!tr.paths?.length) bad.push(`${w}: no path`);
      for (const p of tr.paths ?? []) { if (Array.isArray(p)) { if (p.length < 2 || !p.every(vec)) bad.push(`${w}: a path is two or more points`); } else part(p.part); }
      if (!(tr.count >= 1 && tr.count <= 4000)) bad.push(`${w}: ${tr.count} balls: from 1 to 4,000`);
      if (!(tr.radius > 0)) bad.push(`${w}: no radius`);
      if (!tr.colors?.length || !tr.colors.every(vec)) bad.push(`${w}: no colours`);
      if (tr.emit && !(tr.emit[0] >= 0 && tr.emit[1] <= 1 && tr.emit[1] >= tr.emit[0])) bad.push(`${w}: emit is two moments, 0 to 1, in order`);
    } else if (tr.kind === 'swap') {
      for (const p of tr.parts ?? []) part(p);
      if ((tr.parts?.length ?? 0) < 2) bad.push(`${w}: fewer than two parts`);
      if (tr.at && (tr.at.length !== tr.parts.length || tr.at[0] !== 0 || tr.at.some((v, j) => j > 0 && v <= tr.at![j - 1]))) bad.push(`${w}: at is one rising moment for each part, the first 0`);
    } else if (tr.kind === 'trace') {
      traces++;
      if (!tr.title?.trim() || !tr.x?.label || !tr.y?.label || tr.x.unit === undefined || tr.y.unit === undefined) bad.push(`${w}: a title, and a label and unit for each axis`);
      if (!(tr.x?.max > tr.x?.min) || !(tr.y?.max > tr.y?.min)) bad.push(`${w}: each axis needs a minimum below its maximum`);
      if (!tr.series?.length) bad.push(`${w}: no series`);
      for (const s of tr.series ?? []) { if (!s.values || s.values.length < 2 || !s.values.every(num)) bad.push(`${w}: series ${s.name} needs two or more numbers`); if (s.xs && s.xs.length !== s.values.length) bad.push(`${w}: series ${s.name} has xs of another length`); if (s.gaps && (s.xs || !s.gaps.every((g) => Array.isArray(g) && g.length === 2 && num(g[0]) && num(g[1]) && g[0] < g[1]))) bad.push(`${w}: series ${s.name}: gaps are stretches of t, on a time course only`); }
      for (const sp of tr.spans ?? []) if (!num(sp.from) || !num(sp.to) || !sp.label) bad.push(`${w}: a span is two levels and a word`);
      for (const tm of tr.times ?? []) if (!num(tm.x) || !tm.label) bad.push(`${w}: a time is a moment and a word`);
      if (tr.drawn && tr.series?.some((s) => s.xs)) bad.push(`${w}: only a time course can be drawn as it goes`);
    } else if (tr.kind === 'rigid') {
      if (!tr.parts?.length) bad.push(`${w}: no parts`);
      for (const p of tr.parts ?? []) part(p);
      if (!vec(tr.pivot) || !vec(tr.turn) || (tr.shift && !vec(tr.shift))) bad.push(`${w}: a pivot and a turn (and a shift, if any), three numbers each`);
      if (!tr.curve || tr.curve.length < 2 || !tr.curve.every(num)) bad.push(`${w}: a curve of two or more numbers is needed`);
    } else if (tr.kind === 'field') {
      slots++; fields++;
      if (!tr.box || !(vec(tr.box[0]) && vec(tr.box[1]))) bad.push(`${w}: box is two corners`);
      const d = tr.dims;
      if (!Array.isArray(d) || d.length !== 3 || !d.every((n) => Number.isInteger(n) && n >= 2 && n <= 96)) bad.push(`${w}: dims are three whole numbers from 2 to 96`);
      else if (!tr.values || tr.values.length !== d[0] * d[1] * d[2] * 3) bad.push(`${w}: ${d[0] * d[1] * d[2] * 3} values are needed (three for each lattice point), not ${tr.values?.length}`);
      else { let ok = true; for (let k = 0; k < tr.values.length; k++) if (!Number.isFinite(tr.values[k])) { ok = false; break; } if (!ok) bad.push(`${w}: a value that is not a number`); }
      if (tr.fine) {
        const f = tr.fine, fd = f.dims, inBox = (p: Vec3) => [0, 1, 2].every((a) => p[a] >= Math.min(tr.box[0][a], tr.box[1][a]) - 1e-9 && p[a] <= Math.max(tr.box[0][a], tr.box[1][a]) + 1e-9);
        if (!f.box || !(vec(f.box[0]) && vec(f.box[1])) || !inBox(f.box[0]) || !inBox(f.box[1])) bad.push(`${w}: the fine lattice's box is two corners inside the field's box`);
        if (!Array.isArray(fd) || fd.length !== 3 || !fd.every((n) => Number.isInteger(n) && n >= 2 && n <= 96)) bad.push(`${w}: the fine lattice's dims are three whole numbers from 2 to 96`);
        else if (!f.values || f.values.length !== fd[0] * fd[1] * fd[2] * 3) bad.push(`${w}: the fine lattice needs ${fd[0] * fd[1] * fd[2] * 3} values, not ${f.values?.length}`);
        else { let ok = true; for (let k = 0; k < f.values.length; k++) if (!Number.isFinite(f.values[k])) { ok = false; break; } if (!ok) bad.push(`${w}: a value of the fine lattice that is not a number`); }
      }
      if (!tr.curve || tr.curve.length < 2 || !tr.curve.every(num)) bad.push(`${w}: a curve of two or more numbers is needed`);
      if (tr.except && tr.only) bad.push(`${w}: except or only, not both`);
    } else if (tr.kind === 'limbs') {
      limbs++;
      if (!tr.limbs?.length || tr.limbs.length > MAX_LIMBS) bad.push(`${w}: from 1 to ${MAX_LIMBS} limbs`);
      if (tr.lift && (tr.lift.length < 2 || !tr.lift.every(num))) bad.push(`${w}: lift is a curve of numbers`);
      if (tr.sway && (tr.sway.length < 2 || !tr.sway.every(num))) bad.push(`${w}: sway is a curve of numbers`);
      if (tr.surge && (tr.surge.length < 2 || !tr.surge.every(num))) bad.push(`${w}: surge is a curve of numbers`);
      if (tr.turn && !(vec(tr.turn.centre) && tr.turn.axes?.length && tr.turn.axes.every((a) => vec(a.axis) && a.curve?.length >= 2 && a.curve.every(num)))) bad.push(`${w}: a turn is a centre and axes, each with a curve`);
      tr.limbs?.forEach((l, j) => {
        const lw = `${w}, limb ${j + 1}`;
        if (l.kind !== 'leg' && l.kind !== 'arm' && l.kind !== 'part') bad.push(`${lw}: a leg, an arm or a part`);
        if (l.side !== 'l' && l.side !== 'r') bad.push(`${lw}: side l or r`);
        if (!l.hinges?.length || l.hinges.length > MAX_HINGES) bad.push(`${lw}: from 1 to ${MAX_HINGES} hinges`);
        l.hinges?.forEach((h, k) => {
          if (!vec(h.centre) || !vec(h.axis)) bad.push(`${lw}, hinge ${k + 1}: a centre and an axis`);
          if (!h.curve || h.curve.length < 2 || !h.curve.every(num)) bad.push(`${lw}, hinge ${k + 1}: a curve of two or more numbers`);
          if (k && !(vec(h.along) && num(h.from) && num(h.to))) bad.push(`${lw}, hinge ${k + 1}: along, from and to say what it carries`);
        });
        if (l.kind === 'leg' && !(l.groin && vec(l.groin.at) && vec(l.groin.dir) && num(l.groin.from) && num(l.groin.to))) bad.push(`${lw}: a leg needs the plane of its groin`);
        if (l.kind === 'part' && !(l.region && vec(l.region.at) && vec(l.region.dir) && [l.region.from, l.region.to, l.region.half, l.region.band].every(num))) bad.push(`${lw}: a part needs its region`);
        if (l.inherit !== undefined && !(Number.isInteger(l.inherit) && l.inherit >= 0 && l.inherit < (l.hinges?.length ?? 0))) bad.push(`${lw}: inherit is a count of its first hinges`);
        if (l.reach !== undefined && !(num(l.reach) && l.reach > 0)) bad.push(`${lw}: reach is a length`);
        if (l.kind === 'arm' && !(l.line?.length === 4 && l.line.every(vec) && l.inner?.length === 3 && l.inner.every(num) && num(l.outer) && num(l.depth))) bad.push(`${lw}: an arm needs its line and its reach`);
        for (const p of l.skin ?? []) part(p);
        for (const b of l.bones ?? []) { for (const p of b.parts) part(p); if (!(Number.isInteger(b.depth) && b.depth >= 1 && b.depth <= (l.hinges?.length ?? 0))) bad.push(`${lw}: bones carried by ${b.depth} hinges`); }
      });
    } else if (tr.kind === 'stream') {
      if (!tr.name?.trim()) bad.push(`${w}: no name for the legend`);
      if (!tr.colors?.length || !tr.colors.every(vec)) bad.push(`${w}: no colours`);
      if (!(tr.radius > 0)) bad.push(`${w}: no radius`);
      if (!tr.lanes?.length) bad.push(`${w}: no lanes`);
      tr.lanes?.forEach((l, j) => {
        const lw = `${w}, lane ${j + 1}`;
        if (!(l.points?.length >= 2) || !l.points.every(vec)) bad.push(`${lw}: a lane is two or more points`);
        if (!!l.times === !!l.shift) bad.push(`${lw}: times (a stream) or shift (a tide), one of them`);
        if (l.pulses && (!l.times || !l.pulses.length || l.pulses.some((q) => !(q?.length === 2 && num(q[0]) && num(q[1]) && q[0] >= 0 && q[0] < q[1] && q[1] <= 1)))) bad.push(`${lw}: pulses need times, and each is [t0, t1] with 0 ≤ t0 < t1 ≤ 1`);
        if (l.train !== undefined && !(Number.isInteger(l.train) && l.train >= 1 && l.train <= 12 && num(l.trail) && l.trail! >= 0)) bad.push(`${lw}: a train is 1 to 12 dots, with a trail`);
        if (l.times && (l.times.length !== l.points?.length || l.times[0] !== 0 || l.times.some((v, k) => !num(v) || (k > 0 && v < l.times![k - 1])) || !(l.times[l.times.length - 1] > 0))) bad.push(`${lw}: times are one rising number for each point, from 0`);
        if (l.shift && (l.shift.length < 2 || !l.shift.every(num))) bad.push(`${lw}: shift is a curve of numbers`);
        if (l.shift && !(Number.isInteger(l.count) && l.count! >= 1 && l.count! <= 2000)) bad.push(`${lw}: a tide needs a count of dots`);
        if (l.speed && (l.speed.length < 2 || !l.speed.every(num))) bad.push(`${lw}: speed is a curve of numbers`);
        if (l.colors && !l.colors.every(vec)) bad.push(`${lw}: colours are three numbers each`);
        if (l.marks && (l.marks.length !== l.points?.length || l.marks[0] !== 0 || Math.abs(l.marks[l.marks.length - 1] - 1) > 1e-6 || l.marks.some((v, k) => !num(v) || (k > 0 && v < l.marks![k - 1])))) bad.push(`${lw}: marks are one rising share for each point, 0 to 1`);
      });
    } else if (tr.kind === 'vector') {
      if (!tr.name?.trim()) bad.push(`${w}: no name for the legend`);
      if (!vec(tr.color) || !(tr.radius > 0)) bad.push(`${w}: a colour and a radius`);
      if (!tr.items?.length || tr.items.length > MAX_VECTORS) bad.push(`${w}: from 1 to ${MAX_VECTORS} items`);
      const c3 = (c?: [Curve, Curve, Curve]) => Array.isArray(c) && c.length === 3 && c.every((x) => x?.length >= 2 && x.every(num));
      tr.items?.forEach((it, j) => { if (!c3(it.at) || (it.vec && !c3(it.vec))) bad.push(`${w}, item ${j + 1}: a place (and a vector), three curves each`); });
    } else if (tr.kind === 'readout') {
      readouts++;
      if (!tr.items?.length) bad.push(`${w}: no numbers`);
      for (const it of tr.items ?? []) { if (!it.label?.trim() || it.unit === undefined) bad.push(`${w}: a number needs a label and a unit`); if (it.values ? it.values.length < 2 || !it.values.every(num) : !it.text) bad.push(`${w}: ${it.label} needs values over t, or a text`); if (it.words && (!it.values || !it.values.every((v) => Number.isInteger(Math.round(v)) && Math.round(v) >= 0 && Math.round(v) < it.words!.length && !!it.words![Math.round(v)]))) bad.push(`${w}: ${it.label}: each value must pick one of its words`); }
    } else bad.push(`track ${i + 1}: unknown kind ${JSON.stringify((tr as { kind: string }).kind)}`);
  });
  if (slots > MAX_SLOTS) bad.push(`${slots} tracks that work in the shader (deform, and keys with within): at most ${MAX_SLOTS}`);
  if (traces > MAX_TRACES) bad.push(`${traces} traces: at most ${MAX_TRACES}`);
  if (fields > MAX_FIELDS) bad.push(`${fields} fields: at most ${MAX_FIELDS}`);
  if (readouts > 1) bad.push('more than one readout track: put the numbers in one');
  if (limbs > 1) bad.push('more than one limbs track: put the limbs in one');
  return bad;
}
/** How many deform tracks, keyed pieces and fields one motion may have. Each costs nine uniform vectors in every vertex
 *  shader: 147 with the rest of the motion's uniforms, and 216 in all in the lit material's vertex shader as counted
 *  from the linked programs (active uniforms named in the vertex source). WebGL 2 promises 256 on any device, an iPhone
 *  included, so sixteen fits and more would not be safe. A field is one slot however many parts lie in it, and a rigid
 *  track costs none. */
export const MAX_SLOTS = 16;
/** graphs in the player, and displacement fields, to one motion (four graphs: the heartbeat's Wiggers diagram is three and its pressure-volume loop the fourth) */
export const MAX_TRACES = 4, MAX_FIELDS = 2;
/** limbs to one limbs track, and hinges to a limb (their numbers and curves are rows of the curve texture, not uniforms) */
export const MAX_LIMBS = 5, MAX_HINGES = 10;
/** arrows and dots to one vector track */
export const MAX_VECTORS = 8;
