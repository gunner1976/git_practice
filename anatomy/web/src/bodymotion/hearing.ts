/**
 * Hearing and balance, on the atlas's own ear: two motions.
 *
 *  - `hearing`, carried by the opened organ **Ear** (the right ear: eardrum, ossicles, auditory tube, bony labyrinth,
 *    vestibulocochlear nerve): 01 sound into the inner ear (compressions down the ear canal, the eardrum and the three
 *    ossicles vibrating as one lever, the stapes pushing at the oval window, a wave up the cochlea, the nerve); 02 pitch:
 *    three tones, each peaking at its own place along the cochlea (tonotopy); 03 turning the head: the lateral
 *    semicircular canal turns, its fluid lags, the cupula bends and the vestibular nerve fires faster (the eyes' counter-turn is
 *    in its graph; the eyes themselves turn in vision.ts, Eye movements); 04 a loud sound: the acoustic (stapedius) reflex
 *    cuts the ossicles' swing (the stapedius is drawn: the atlas has none).
 *  - `auditorypath`, carried by the opened organ **Auditory pathway** (both inner ears and nerves, the cochlear nuclei,
 *    inferior colliculi, medial geniculate bodies and transverse temporal gyri): 04 from one ear to both auditory cortices;
 *    then hearing loss, conductive or sensorineural, told apart by the Rinne and Weber tuning-fork tests (the fork, the
 *    routes through air and bone and what each ear hears are drawn).
 *
 * What is the atlas's and what is drawn:
 *  - every shape is the atlas's; the malleus and incus are turned whole about the line through the malleus's anterior
 *    process and the incus's short process (both found on the meshes), the stapes is moved whole along its own axis by
 *    what the incus's long process gives it, and the eardrum follows the malleus by a displacement field;
 *  - drawn: the size of every movement (real ones are far too small to see), the ear canal, the coil of the cochlea
 *    inside its bony shell (the atlas has the shell, not the duct), where each pitch peaks along it (computed by Greenwood's function, along a drawn
 *    map between the ends of the hearing range), the superior olives and lateral lemnisci, the acoustic radiation, and
 *    every speed of a signal.
 * The guide is in the README ("Motion of the body: hearing").
 */
import type { DeformTrack, FieldTrack, MotionPhase, StreamLane, Track, TraceTrack, Vec3 } from '../motionspec.ts';
import { sample } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { audiogramState } from './audiogram.ts';
import { dist, farthest, middle, nearest, pointsOf, resample, route, STEP_DRAWN } from './paths.ts';

// ---------------------------------------------------------------- measured values
/** The middle ear's two levers: "The surface area of the tympanic membrane (69 mm²) is about 20 times larger than that of the stapes footplate ... approximately 26 dB"; the lever ratio of the manubrium to the long process of the incus "is estimated to be 1.3:1 ... a gain of approximately 2 dB" (Young and Ng, Ossiculoplasty, StatPearls 2024, read through Europe PMC; https://www.ncbi.nlm.nih.gov/books/NBK563287/) */
const TM_MM2 = 69, AREA_RATIO = 20, AREA_DB = 26, LEVER_RATIO = 1.3, LEVER_DB = 2;
/** Hearing range, and the length of the cochlea: "the human hearing range is fixed (20-20,000 Hz)", cochlear lengths 29.1-37.4 mm in 26 implant recipients (Skinner et al. 2002, J Assoc Res Otolaryngol 3:332, abstract; https://pmc.ncbi.nlm.nih.gov/articles/PMC3202410/) */
const F_LO = 20, F_HI = 20000, COCHLEA_MM = [29.1, 37.4] as const;
/** The frequency-position function of the human cochlea is "almost-exponential" (Greenwood 1990, J Acoust Soc Am 87:2592, abstract; https://doi.org/10.1121/1.399052); high pitches peak at the base, near the stapes, low ones towards the apex (Robles and Ruggero 2001, Physiol Rev 81:1305, abstract; https://pmc.ncbi.nlm.nih.gov/articles/PMC3590856/) */
const PLACE_SOURCE = 'Greenwood 1990; Robles and Ruggero 2001';
/** Hair bundles "respond within microseconds to nanometer displacements" (Fettiplace 2017, Compr Physiol 7:1197, abstract; https://pmc.ncbi.nlm.nih.gov/articles/PMC5658794/): every movement here is drawn enormously larger. At 0.5 and 1 kHz "the entire TM moved roughly in-phase" (Cheng et al. 2010, Hear Res 263:66, abstract; https://pmc.ncbi.nlm.nih.gov/articles/PMC2866839/), so the eardrum is moved as one */
const MOTION_SOURCE = 'Fettiplace 2017; Cheng et al. 2010';
/** "The earliest cortical responses were detectable at the latency of 13 ms" (magnetic auditory brainstem responses, sources from the auditory nerve to the inferior colliculus: Parkkonen, Fujiki and Mäkelä 2009, Hum Brain Mapp 30:1772, abstract; https://pmc.ncbi.nlm.nih.gov/articles/PMC6870971/) */
const CORTEX_MS = 13;
/** Facts of the ear and the pathway: OpenStax Anatomy and Physiology 2e, 14.1 Sensory Perception and 14.2 Central Processing (CC BY-NC-SA 4.0, cited for facts only: ossicles amplify; oval window, scala vestibuli and tympani, round window; "hair cells at the base of the cochlea are activated only by high frequencies, whereas those at the apex ... only by low frequencies"; the cupula is deflected "in the direction opposite to the head movement"; cochlear nuclei, both ears compared in the brainstem, inferior colliculus, medial geniculate nucleus, auditory cortex in the temporal lobe; https://openstax.org/books/anatomy-and-physiology-2e/pages/14-1-sensory-perception); the central stations, superior olivary nuclei and lateral lemniscus included (Peterson et al., Auditory Pathway, StatPearls 2025, abstract, read through Europe PMC; https://www.ncbi.nlm.nih.gov/books/NBK532311/) */
const SOURCES = 'OpenStax A&P 2e 14.1 and 14.2; Peterson et al. (StatPearls)';
/** The tuning-fork tests. Rinne: "A vibrating tuning fork is placed on the mastoid process and the patient indicates when the sound produced from this is no longer present. Then the fork is immediately moved to just next to the ear canal ... If the sound is not heard through the ear, meaning the sound is conducted better through the temporal bone than through the ossicles, a conductive hearing deficit is present." Weber: "the tuning fork is placed at the top of the skull ... In a healthy patient, the sound would appear equally loud in both ears. With unilateral conductive hearing loss, however, the tuning fork sounds louder in the ear with hearing loss" (background noise is blocked in that ear); "With unilateral sensorineural hearing loss, however, damage to the cochlea or associated nervous tissue means that the tuning fork sounds quieter in that ear" (OpenStax Anatomy and Physiology 2e, 16.3 The Cranial Nerve Exam, opened; https://openstax.org/books/anatomy-and-physiology-2e/pages/16-3-the-cranial-nerve-exam) */
const FORK_SOURCE = 'OpenStax A&P 2e 16.3';
/** How large a loss the tests find. measured: across 17 studies the Rinne test turns from normal to abnormal at 13 to 40 dB of conductive loss, the Weber at 2.5 to 4 dB of asymmetry between the ears (Kelly, Li and Adams 2018, Otolaryngol Head Neck Surg 159:220, systematic review, abstract read through Europe PMC; https://doi.org/10.1177/0194599818770405); with a 512 Hz fork, half of Rinne tests are negative from an air–bone gap of 13.9 dB, and the test found otosclerosis with 97.3 % sensitivity (da Silva et al. 2026, OTO Open 10:e70261, 121 patients, abstract; https://doi.org/10.1002/oto2.70261). Otitis media with effusion as a cause studied with these tests: Behn et al. 2007, J Otolaryngol 36:197, 58 children, abstract (https://doi.org/10.2310/7070.2007.0025): a larger air–bone gap made a negative Rinne more likely, but the Weber did not follow the gap, and "the overall accuracy ... is poor" */
const RINNE_DB = [13, 40] as const, WEBER_DB = [2.5, 4] as const, FORK_HZ = 512, RINNE_HALF_DB = 13.9, RINNE_SENS_OTOSCLEROSIS = 97.3;

// ---------------------------------------------------------------- drawn choices
/** The tuning-fork tests: where the fork is drawn (the atlas has no mastoid process in this view and no skull): the mastoid this far behind, below and out from the eardrum, the top of the skull this far above the cochleae, metres; the loudness heard in each ear and case (0 to 1), and the losses of the examples, dB. Drawn: a picture of what the patient reports, not measured */
const MASTOID_BACK_DRAWN = 0.02, MASTOID_DOWN_DRAWN = 0.014, MASTOID_OUT_DRAWN = 0.012, VERTEX_UP_DRAWN = 0.085;
const HEARD_DRAWN = { boneN: 0.5, airN: 0.9, weberN: 0.6, boneC: 0.7, airC: 0.15, weberCbad: 0.9, weberCgood: 0.45, boneS: 0.2, airS: 0.4, weberSbad: 0.2, weberSgood: 0.75 };
const LOSS_DB_DRAWN = { conductive: 30, sensorineural: 45 };
/** The tone of the first state, Hz, and how many of its cycles are shown. Drawn */
const TONE_HZ_DRAWN = 1000, CYCLES_DRAWN = 4;
/** How far the tip of the malleus's handle (the umbo) is drawn to move, metres. Drawn: the real movement is nanometres */
const UMBO_MOVE_DRAWN = 0.00045;
/** The ear canal, drawn: this long, straight out from the eardrum, with this many lanes this far apart, metres */
const CANAL_DRAWN = 0.024, CANAL_LANES_DRAWN = 3, CANAL_GAP_DRAWN = 0.0018;
/** The coil of the cochlea, drawn inside the atlas's bony shell: turns, and its radius at the base and the apex as shares of the shell's */
const TURNS_DRAWN = 2.5, COIL_BASE_DRAWN = 0.62, COIL_APEX_DRAWN = 0.16;
/** The three tones of the pitch state, Hz. Drawn */
const TONES_DRAWN = [8000, 1000, 125];
/** The head turn of the balance state: angle (radians), and the timeline in seconds of life: turn, hold, turn back, hold. Drawn */
export const TURN_RAD_DRAWN = 0.6, TURN_S_DRAWN = [0.3, 0.6, 1.1, 1.4, 2.2] as const;
/** The head's angle over the turn (radians about "up": negative is to the right), seconds of life: shared with the vestibulo-ocular reflex (vision.ts, Eye movements) */
export function headTurn(s: number): number {
  const [t0, t1, t2, t3] = TURN_S_DRAWN, sm = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
  return -TURN_RAD_DRAWN * (s < t0 ? 0 : s < t1 ? sm((s - t0) / (t1 - t0)) : s < t2 ? 1 : s < t3 ? 1 - sm((s - t2) / (t3 - t2)) : 0);
}
/** How far the fluid in the canal is drawn to lag behind the canal for a given head velocity (radians per rad/s), and the vestibular nerve's firing, at rest and its change per rad/s, spikes a second of the drawing (not measured). Drawn */
const LAG_GAIN_DRAWN = 0.22, FIRE_REST_DRAWN = 6, FIRE_GAIN_DRAWN = 3.2;
/** Where a superior olive is drawn: this far from the midline, above and in front of the anterior cochlear nucleus, metres. Drawn (the atlas has none) */
const OLIVE_SIDE_DRAWN = 0.006, OLIVE_UP_DRAWN = 0.003, OLIVE_FORWARD_DRAWN = 0.005;
/** Each step of a schematic state held on screen, seconds. Drawn */
const STEP_SHOWN_DRAWN = 3.2;
/** The acoustic reflex: its latency (s), how much it cuts the ossicles' swing (a share), the loud tone's length (s). Drawn: latencies of tens of milliseconds and thresholds of about 70–100 dB SPL are reported in search results whose primary sources were not opened; the atlas has neither the stapedius nor the tensor tympani */
const REFLEX_LAT_S_DRAWN = 0.025, REFLEX_CUT_DRAWN = 0.5, LOUD_S_DRAWN = 0.3;
/** Where the stapedius is drawn: its pyramidal eminence this far behind the head of the stapes, metres */
const PYRAMID_BACK_DRAWN = 0.0032;
/** The lattice spacing of the eardrum's field, metres. Drawn */
const LATTICE_DRAWN = 0.0004;

// ---------------------------------------------------------------- colours
const SOUND: Vec3 = [1, 0.93, 0.55], WAVE: Vec3 = [0.55, 0.85, 1], NERVE: Vec3 = [0.3, 0.85, 1], FLUID: Vec3 = [0.6, 1, 0.75];
const PITCH: Vec3[] = [[1, 0.45, 0.4], [1, 0.85, 0.35], [0.45, 0.6, 1]];
type Rgba = [number, number, number, number];
const N = 192;

// ---------------------------------------------------------------- helpers
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3, fb: Vec3 = [1, 0, 0]): Vec3 => { const l = len(a); return l > 1e-12 ? mul(a, 1 / l) : fb; };
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
const fmt = (v: number, d = 0) => v.toFixed(d);
const fin = (v: number, fb = 0) => (Number.isFinite(v) ? v : fb);
const pt = (Q: Float32Array, i: number): Vec3 => [Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]];

/** the axes of a cloud of points, largest spread first (power iteration on the covariance) */
function axes(Q: Float32Array): [Vec3, Vec3, Vec3] {
  const c = middle(Q), C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < Q.length / 3; i++) { const d = sub(pt(Q, i), c); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a * 3 + b] += d[a] * d[b]; }
  const mv = (v: Vec3): Vec3 => [C[0] * v[0] + C[1] * v[1] + C[2] * v[2], C[3] * v[0] + C[4] * v[1] + C[5] * v[2], C[6] * v[0] + C[7] * v[1] + C[8] * v[2]];
  const power = (seed: Vec3, not?: Vec3) => { let v = unit(seed); for (let k = 0; k < 60; k++) { let w = mv(v); if (not) w = sub(w, mul(not, dot(w, not))); v = unit(w, v); } return v; };
  const a = power([0.6, 0.7, 0.4]), b = power([-0.3, 0.5, 0.8], a);
  return [a, b, unit(cross(a, b), [0, 0, 1])];
}
const pulseLane = (pts: Vec3[], runs: [number, number][], train = 4, trail = 0.004): StreamLane | null => {
  if (pts.length < 2) return null;
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.max(1e-6, dist(pts[i], pts[i - 1])));
  const ok = runs.filter((r) => r[1] > r[0] && r[0] >= 0 && r[1] <= 1);
  return ok.length ? { points: pts, times: cum, pulses: ok, train, trail } : null;
};
const lanes = (l: (StreamLane | null)[]) => l.filter((x): x is StreamLane => !!x);
const litColours = (on: (t: number) => number, c: Vec3, a = 0.85): Rgba[] => Array.from({ length: N }, (_, k) => [c[0], c[1], c[2], a * clamp(on(k / (N - 1)))] as Rgba);
const window_ = (t0: number, t1: number, ramp = 0.02) => (t: number) => smooth((t - t0) / ramp) * (1 - smooth((t - t1) / ramp));
/** Greenwood's place–frequency function for the human cochlea: "F=A*(10^ax −k)", with A = 165.4, a = 2.1, k = 0.88 for x "expressed in proportion of the total basilar membrane length" from the apex (Greenwood 1990, as quoted by Sridhar, Stakhovskaya and Leake 2006, Audiol Neurootol 11 Suppl 1:16, https://pmc.ncbi.nlm.nih.gov/articles/PMC2432090/) */
const GW_A = 165.4, GW_a = 2.1, GW_k = 0.88;
/** the share of the cochlea's length from the base at which a pitch peaks: computed by Greenwood's function (x from the apex, so 1 − x from the base) */
const place = (hz: number) => clamp(1 - Math.log10(hz / GW_A + GW_k) / GW_a);
const box = (pts: Vec3[], pad: number): [Vec3, Vec3] => { const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - pad); hi[a] = Math.max(hi[a], p[a] + pad); } return [lo, hi]; };

// ---------------------------------------------------------------- one ear, measured from its meshes
interface Ear {
  side: 'l' | 'r'; lateral: Vec3;
  /** the ossicles: the turning axis (through the malleus's anterior process and the incus's short process), its pivot, the umbo, the tip of the incus's long process, the stapes's footplate and its axis */
  axis: Vec3; pivot: Vec3; umbo: Vec3; lent: Vec3; foot: Vec3; stapesAxis: Vec3;
  /** the turn that moves the umbo by UMBO_MOVE_DRAWN, the stapes's push for that turn, the two lever arms (metres) */
  turn: number; push: number; armUmbo: number; armLent: number;
  /** the eardrum's middle */
  tm: Vec3;
  /** the drawn coil of the cochlea, base to apex, and the axis of the modiolus */
  coil: Vec3[]; modiolus: (p: Vec3) => Vec3;
  /** the vestibulocochlear nerve, from the ear to the brainstem */
  nerve: Vec3[];
}
function measureEar(P: (ref: string) => Float32Array, side: 'l' | 'r'): Ear | null {
  const s = `@${side}`;
  const M = P(`Malleus${s}`), I = P(`Incus${s}`), S = P(`Stapes${s}`), T = P(`Tympanic membrane${s}`), C = P(`Cochlea${s}`), V = P(`Vestibule${s}`), VIII = P(`Vestibulocochlear nerve (VIII)${s}`);
  if ([M, I, S, T, C].some((q) => q.length < 6)) return null;
  const lateral: Vec3 = [side === 'l' ? 1 : -1, 0, 0];
  let y0 = Infinity, y1 = -Infinity; for (let i = 1; i < M.length; i += 3) { y0 = Math.min(y0, M[i]); y1 = Math.max(y1, M[i]); }
  let umbo = pt(M, 0), front = pt(M, 0), fz = -Infinity, uy = Infinity;
  for (let i = 0; i < M.length / 3; i++) { const p = pt(M, i); if (p[1] < uy) { uy = p[1]; umbo = p; } if (p[1] > y0 + 0.5 * (y1 - y0) && p[2] > fz) { fz = p[2]; front = p; } }
  let back = pt(I, 0); for (let i = 0; i < I.length / 3; i++) if (I[i * 3 + 2] < back[2]) back = pt(I, i);
  let axis = unit(sub(back, front), [0, 0, -1]);
  const pivot = front;
  const lent = nearest(I, middle(S)), foot = farthest(S, lent), stapesAxis = unit(sub(foot, lent), mul(lateral, -1));
  // turn the axis so that a positive turn pushes the umbo inwards (medially), as a compression of the air does
  if (dot(cross(axis, sub(umbo, pivot)), lateral) > 0) axis = mul(axis, -1);
  const arm = (p: Vec3) => { const d = sub(p, pivot); return len(sub(d, mul(axis, dot(d, axis)))); };
  const armUmbo = Math.max(1e-4, arm(umbo)), armLent = Math.max(1e-4, arm(lent));
  const turn = UMBO_MOVE_DRAWN / armUmbo;
  const push = fin(dot(cross(axis, sub(lent, pivot)), stapesAxis) * turn);
  // the coil: about the modiolus (the shell's axis of least spread), from the side towards the vestibule (the base) to the other end (the apex)
  const cc = middle(C), [, , k0] = axes(C), toVest = V.length >= 6 ? sub(middle(V), cc) : mul(lateral, -1);
  const k = dot(k0, toVest) > 0 ? mul(k0, -1) : k0;                 // (k points from the base to the apex)
  let hLo = Infinity, hHi = -Infinity, rMax = 0;
  for (let i = 0; i < C.length / 3; i++) { const d = sub(pt(C, i), cc), h = dot(d, k); hLo = Math.min(hLo, h); hHi = Math.max(hHi, h); rMax = Math.max(rMax, len(sub(d, mul(k, h)))); }
  const d0 = unit(sub(toVest, mul(k, dot(toVest, k))), unit(cross(k, [0, 1, 0]))), d1 = cross(k, d0);
  const coil: Vec3[] = [];
  for (let i = 0; i <= 160; i++) {
    const x = i / 160, ang = 2 * Math.PI * TURNS_DRAWN * x, r = rMax * (COIL_BASE_DRAWN + (COIL_APEX_DRAWN - COIL_BASE_DRAWN) * Math.sqrt(x)), h = hLo * 0.55 + (hHi * 0.7 - hLo * 0.55) * x;
    coil.push(add(cc, add(mul(k, h), add(mul(d0, r * Math.cos(ang)), mul(d1, r * Math.sin(ang))))));
  }
  const modiolus = (p: Vec3) => add(cc, mul(k, dot(sub(p, cc), k)));
  let nerve: Vec3[] = [];
  if (VIII.length >= 6) { const r = route(P, [{ at: nearest(VIII, cc) }, { tube: `Vestibulocochlear nerve (VIII)${s}` }]); nerve = r ? r.pts : [nearest(VIII, cc), farthest(VIII, cc)]; }
  else nerve = resample([cc, add(cc, mul(lateral, -0.02))], STEP_DRAWN);
  return { side, lateral, axis, pivot, umbo, lent, foot, stapesAxis, turn, push, armUmbo, armLent, tm: middle(T), coil, modiolus, nerve };
}

/** the eardrum carried by the malleus: each point moved as if fixed to it, less and less towards the rim (drawn rule) */
function drumField(P: (ref: string) => Float32Array, E: Ear, curve: number[]): FieldTrack {
  const T = P(`Tympanic membrane@${E.side}`), tc = middle(T);
  let rim = 0; for (let i = 0; i < T.length / 3; i++) rim = Math.max(rim, dist(pt(T, i), tc));
  const dU = Math.min(dist(E.umbo, tc), rim * 0.6), few: Vec3[] = []; for (let i = 0; i < T.length / 3; i += Math.max(1, Math.floor(T.length / 3 / 400))) few.push(pt(T, i));
  const [lo, hi] = box(few, 0.002);
  const size = sub(hi, lo), dims = size.map((s) => Math.max(4, Math.min(48, Math.round(s / LATTICE_DRAWN) + 1))) as [number, number, number];
  const values = new Float32Array(dims[0] * dims[1] * dims[2] * 3);
  let n = 0;
  for (let z = 0; z < dims[2]; z++) for (let y = 0; y < dims[1]; y++) for (let x = 0; x < dims[0]; x++) {
    const p: Vec3 = [lo[0] + (size[0] * x) / (dims[0] - 1), lo[1] + (size[1] * y) / (dims[1] - 1), lo[2] + (size[2] * z) / (dims[2] - 1)];
    let near = Infinity; for (const q of few) near = Math.min(near, dist(p, q));
    const dc = dist(p, tc), w = (dc <= dU ? 1 : 1 - smooth((dc - dU) / Math.max(1e-6, rim - dU))) * (1 - smooth((near - 0.0005) / 0.001));
    const v = mul(cross(E.axis, sub(p, E.pivot)), E.turn * w);
    values[n++] = fin(v[0]); values[n++] = fin(v[1]); values[n++] = fin(v[2]);
  }
  return { kind: 'field', box: [lo, hi], dims, values, curve, only: ['ligament'] };
}

// ================================================================ the ear on its own (organ: Ear)
function buildEar(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 6000);
  const E = measureEar(P, 'r');
  if (!E) return null;
  const states: BodyState[] = [];
  const ossicles = ['Malleus@r', 'Incus@r'];
  const coilAt = (x: number) => E.coil[Math.round(clamp(x) * (E.coil.length - 1))];
  const coilTo = (x: number) => E.coil.slice(0, Math.max(2, Math.round(clamp(x) * (E.coil.length - 1)) + 1));
  /** from a place on the coil to the modiolus and out along the nerve */
  const toNerve = (x: number) => { const p = coilAt(x), m = E.modiolus(p), n0 = E.nerve[0]; return resample([p, m, n0], STEP_DRAWN / 4).concat(E.nerve.slice(1)); };
  const middleEar = box([E.umbo, E.lent, E.foot, E.pivot, E.tm, add(E.tm, mul(E.lateral, 0.004))], 0.004);
  const inner = box([...E.coil, E.foot, E.nerve[0]], 0.003);
  const all = box([...E.coil, E.tm, add(E.tm, mul(E.lateral, CANAL_DRAWN * 0.6)), E.nerve[E.nerve.length - 1]], 0.003);
  const from: Vec3 = [-0.75, 0.35, 0.55];

  // ---------------------------------------------------------------- 01 sound into the inner ear
  {
    const n = CYCLES_DRAWN, rest = 0.05, body = 1 - rest;
    const ang = (t: number) => (t < body ? Math.sin(2 * Math.PI * n * (t / body)) : 0);
    const curve = sample(ang, N);
    const per = body / n, peak = (c: number) => c * per + per * 0.25;   // (the eardrum is pushed furthest in a quarter of the way through each cycle)
    const travel = per * 0.3;
    const canal: (StreamLane | null)[] = [];
    const up: Vec3 = [0, 1, 0], across = unit(cross(E.lateral, up));
    for (let j = 0; j < CANAL_LANES_DRAWN; j++) {
      const off = mul(add(mul(up, j - (CANAL_LANES_DRAWN - 1) / 2), mul(across, 0.4 * (j % 2 ? 1 : -1))), CANAL_GAP_DRAWN);
      const a = add(add(E.tm, mul(E.lateral, CANAL_DRAWN)), off), b = add(add(E.tm, mul(E.lateral, 0.0012)), mul(off, 0.6));
      canal.push(pulseLane(resample([a, b], STEP_DRAWN / 2), Array.from({ length: n }, (_, c) => [Math.max(0, peak(c) - travel), peak(c)] as [number, number]), 3, 0.006));
    }
    const x1k = place(TONE_HZ_DRAWN);
    const wave = pulseLane(coilTo(x1k), Array.from({ length: n }, (_, c) => [peak(c), Math.min(body, peak(c) + per * 0.7)] as [number, number]), 5, 0.006);
    const nerveRuns: [number, number][] = Array.from({ length: n }, (_, c) => [Math.min(body - 0.01, peak(c) + per * 0.6), Math.min(body, peak(c) + per * 0.6 + per * 0.55)] as [number, number]);
    const tracks: Track[] = [
      { kind: 'rigid', parts: ossicles, pivot: E.pivot, turn: mul(E.axis, E.turn), curve },
      { kind: 'rigid', parts: ['Stapes@r'], pivot: E.foot, turn: [0, 0, 0], shift: mul(E.stapesAxis, E.push), curve },
      drumField(P, E, curve),
      { kind: 'stream', name: 'Compressions of the air (sound)', colors: [SOUND], radius: 0.0005, minPx: 6, brightness: 1.5, lanes: lanes(canal) },
      { kind: 'stream', name: 'Pressure wave in the cochlea', colors: [WAVE], radius: 0.00035, minPx: 6, brightness: 1.4, lanes: lanes([wave]) },
      { kind: 'stream', name: 'Cochlear nerve signal', colors: [NERVE], radius: 0.0004, minPx: 7, brightness: 1.4, lanes: lanes([pulseLane(toNerve(x1k), nerveRuns, 4, 0.005)]) },
      { kind: 'deform', part: 'Cochlea@r', mode: 'colour', origin: coilAt(x1k), about: 'point', length: 0.004, fade: [0.0016, 0.0036], colors: litColours((t) => (t > per * 0.5 && t < body ? 0.5 + 0.5 * Math.abs(Math.sin(Math.PI * n * (t / body))) : 0), PITCH[1], 0.9), glow: 0.8 } as DeformTrack,
      { kind: 'readout', items: [
        { label: 'Eardrum (drawn)', unit: '', values: curve.map((v) => +v.toFixed(2)), digits: 2, sign: true },
        { label: 'Tone', unit: 'Hz', text: String(TONE_HZ_DRAWN) },
        { label: 'Eardrum area', unit: 'mm²', text: String(TM_MM2) },
        { label: 'Eardrum : footplate area', unit: '', text: `about ${AREA_RATIO} : 1 (≈ ${AREA_DB} dB)` },
        { label: 'Lever, textbook', unit: '', text: `${LEVER_RATIO} : 1 (≈ ${LEVER_DB} dB)` },
        { label: 'Lever, these bones', unit: '', text: `${fmt(E.armUmbo / E.armLent, 2)} : 1` },
      ], note: `Areas and levers: Young and Ng (StatPearls). "These bones": the arms from the turning axis to the umbo (${fmt(E.armUmbo * 1000, 1)} mm) and to the tip of the incus's long process (${fmt(E.armLent * 1000, 1)} mm), measured on this model. The eardrum's swing is a share of its drawn amplitude.` },
    ];
    const phases: MotionPhase[] = [
      { at: 0, name: 'Sound down the ear canal', text: 'A sound is a train of compressions and rarefactions of the air. The auricle funnels it into the ear canal (external acoustic meatus), at whose end it meets the eardrum.', frame: all, from },
      { at: per * 0.25, name: 'The eardrum vibrates', text: 'Each compression pushes the eardrum (tympanic membrane) in, each rarefaction lets it out, at the frequency of the sound. At low pitches the whole drum moves in phase.', frame: middleEar, from: [-1, 0.25, 0.2], look: ['Tympanic membrane@r'] },
      { at: per * 1.0, name: 'Malleus and incus swing as a lever', text: `The handle of the malleus is bound into the eardrum; the malleus and incus turn together about a line through the malleus's anterior process and the incus's short process. The incus's long process is shorter than the malleus's handle (about ${LEVER_RATIO} : 1 in the textbook, ${fmt(E.armUmbo / E.armLent, 1)} : 1 on these bones), so the force grows.`, frame: middleEar, from: [-1, 0.25, 0.2], look: ['Malleus@r', 'Incus@r'] },
      { at: per * 2.0, name: 'The stapes pushes on the oval window', text: `The stapes rocks in and out of the oval window. The eardrum (${TM_MM2} mm²) is about ${AREA_RATIO} times the area of the footplate, so the pressure grows about ${AREA_RATIO}-fold (≈ ${AREA_DB} dB): this matches air to the fluid of the inner ear, which would otherwise reflect most of the sound.`, frame: middleEar, from: [0.2, 0.35, 1], look: ['Stapes@r'] },
      { at: per * 2.6, name: 'A wave up the cochlea', text: 'The push moves the perilymph of the scala vestibuli; a travelling wave runs along the basilar membrane from the base, grows to a peak at the place tuned to the tone (here 1 kHz, a little past halfway up), and dies away. The round window bulges out to let the fluid move.', frame: inner, from: [0.3, 0.5, 1], deeper: 'µ:cochlea' },
      { at: per * 3.1, name: 'Hair cells fire the cochlear nerve', text: 'At the peak the hair bundles of the inner hair cells are bent; their channels open, the cells depolarise and release glutamate onto spiral ganglion neurons, whose axons carry the signal in the cochlear part of the vestibulocochlear nerve (VIII) to the brainstem.', frame: all, from, deeper: 'µ:corti' },
    ];
    states.push({ key: 'sound', name: 'Sound into the inner ear', motion: {
      kind: 'schematic', seconds: n / TONE_HZ_DRAWN / body, shown: n * 4 / body, loop: true, span: `${n} cycles of a ${TONE_HZ_DRAWN} Hz tone`,
      scale: `Each cycle of the tone (1 ms in life) is shown in 4 s. Every movement is drawn hugely larger than life: hair bundles respond to nanometre deflections (${MOTION_SOURCE}). The travel of the sound down the canal, of the wave along the cochlea and of the nerve signal are drawn, not timed.`,
      note: `Schematic. The eardrum, ossicles, labyrinth and nerve are the atlas's; the malleus and incus are turned whole about the axis found on them and the stapes is moved along its own axis by what the incus gives it, the eardrum follows the malleus by a drawn rule. The ear canal, and the coil inside the atlas's bony cochlea, are drawn. Sources: ${SOURCES}.`,
      phases, tracks,
    } });
  }

  // ---------------------------------------------------------------- 02 pitch: where along the cochlea each tone peaks
  {
    const NT = TONES_DRAWN.length, rest = 0.04, per = (1 - rest) / NT;
    const tracks: Track[] = [];
    const ossCurve = sample((t) => { const i = Math.floor(t / per); if (i >= NT) return 0; const f = TONES_DRAWN[i], cycles = f >= 4000 ? 12 : f >= 500 ? 6 : 3, u = (t - i * per) / per; return Math.sin(2 * Math.PI * cycles * u) * (u < 0.85 ? 1 : 0); }, 512);
    tracks.push({ kind: 'rigid', parts: ossicles, pivot: E.pivot, turn: mul(E.axis, E.turn * 0.6), curve: ossCurve });
    tracks.push({ kind: 'rigid', parts: ['Stapes@r'], pivot: E.foot, turn: [0, 0, 0], shift: mul(E.stapesAxis, E.push * 0.6), curve: ossCurve });
    const waves: (StreamLane | null)[] = [], nerves: (StreamLane | null)[] = [];
    TONES_DRAWN.forEach((f, i) => {
      const x = place(f), t0 = i * per;
      const runs = (a: number, b: number, every: number, life: number) => { const r: [number, number][] = []; for (let s = a; s + life <= b; s += every) r.push([s, s + life]); return r; };
      waves.push(pulseLane(coilTo(x), runs(t0 + 0.01, t0 + per * 0.75, per * 0.12, per * 0.2), 5, 0.004));
      nerves.push(pulseLane(toNerve(x), runs(t0 + per * 0.2, t0 + per * 0.9, per * 0.1, per * 0.25), 4, 0.004));
      tracks.push({ kind: 'deform', part: 'Cochlea@r', mode: 'colour', origin: coilAt(x), about: 'point', length: 0.004, fade: [0.0016, 0.0036], colors: litColours(window_(t0 + per * 0.15, t0 + per * 0.92), PITCH[i], 0.95), glow: 0.9 } as DeformTrack);
    });
    tracks.push({ kind: 'stream', name: 'Travelling wave from the base', colors: [WAVE], radius: 0.00035, minPx: 6, brightness: 1.4, lanes: lanes(waves) });
    tracks.push({ kind: 'stream', name: 'Cochlear nerve signal', colors: [NERVE], radius: 0.0004, minPx: 7, brightness: 1.4, lanes: lanes(nerves) });
    const Lmid = (COCHLEA_MM[0] + COCHLEA_MM[1]) / 2;
    tracks.push({ kind: 'readout', items: [
      { label: 'Tone', unit: 'Hz', values: sample((t) => TONES_DRAWN[Math.min(NT - 1, Math.floor(t / per))], N) },
      { label: 'Peaks from the base', unit: '% of length', values: sample((t) => place(TONES_DRAWN[Math.min(NT - 1, Math.floor(t / per))]) * 100, N) },
      { label: 'That is about', unit: 'mm', values: sample((t) => place(TONES_DRAWN[Math.min(NT - 1, Math.floor(t / per))]) * Lmid, N) },
      { label: 'Hearing range', unit: 'Hz', text: `${F_LO}–${F_HI.toLocaleString('en-GB')}` },
      { label: 'Cochlea length', unit: 'mm', text: `${COCHLEA_MM[0]}–${COCHLEA_MM[1]}` },
    ], note: `Where each tone peaks is computed by Greenwood's function for the human cochlea (F = ${GW_A} (10^(${GW_a} x) − ${GW_k}), x from the apex: Greenwood 1990, via Sridhar et al. 2006), which runs from about ${F_LO} Hz at the apex to ${F_HI.toLocaleString('en-GB')} Hz at the base; the length in mm uses the middle of the measured range (Skinner et al. 2002).` });
    states.push({ key: 'pitch', name: 'Pitch: place along the cochlea', motion: {
      kind: 'schematic', seconds: 3, shown: NT * 6 / (1 - rest), loop: true, uneven: true, span: 'Three tones, one after another',
      scale: 'Each tone is shown for 6 s; the vibrations are drawn far slower than the tones (8,000, 1,000 and 125 cycles a second), and the waves and nerve signals are not timed.',
      note: `Schematic: the place of each tone along the drawn coil follows Greenwood's measured function for the human cochlea (${PLACE_SOURCE}); the coil itself is drawn inside the atlas's bony cochlea, which models the shell, not the duct and the basilar membrane. Sources: ${SOURCES}.`,
      phases: TONES_DRAWN.map((f, i) => ({
        at: i * per, name: `${f.toLocaleString('en-GB')} Hz: ${i === 0 ? 'near the base' : i === 1 ? 'a little past halfway' : 'towards the apex'}`,
        text: i === 0 ? `A high tone (${f.toLocaleString('en-GB')} Hz) peaks near the base of the cochlea, by the oval window, where the basilar membrane is narrow and stiff. Only the hair cells there are bent enough to fire their nerve fibres.`
          : i === 1 ? `A middle tone (${f.toLocaleString('en-GB')} Hz) travels further before it peaks, a little past halfway (about ${Math.round(place(f) * 100)} % of the way from the base). Which fibres fire tells the brain the pitch: a place code (tonotopy), kept all the way to the auditory cortex.`
          : `A low tone (${f} Hz) peaks near the apex, where the membrane is wide and floppy. Loud sounds damage the base first, so high pitches are usually the first to be lost.`,
        frame: inner, from: [0.3, 0.5, 1], ...(i === 1 ? { deeper: 'µ:cochlea' } : {}),
      })),
      tracks,
    } });
  }

  // ---------------------------------------------------------------- 03 turning the head: the semicircular canals
  {
    const Q = P('Lateral semicircular canal@r');
    if (Q.length >= 6) {
      const lc = middle(Q), [, , n0] = axes(Q), up = dot(n0, [0, 1, 0]) < 0 ? mul(n0, -1) : n0;   // (the canal's axis, pointing up)
      const rs: number[] = []; for (let i = 0; i < Q.length / 3; i++) { const d = sub(pt(Q, i), lc); rs.push(len(sub(d, mul(up, dot(d, up))))); }
      rs.sort((a, b) => a - b);
      const R = Math.max(0.0012, rs[Math.floor(rs.length / 2)] ?? 0.0025);
      const e1 = unit(sub([1, 0, 0], mul(up, up[0])), [1, 0, 0]), e2 = cross(up, e1);
      const ring: Vec3[] = []; for (let i = 0; i <= 96; i++) { const a = (2 * Math.PI * i) / 96; ring.push(add(lc, add(mul(e1, R * Math.cos(a)), mul(e2, R * Math.sin(a))))); }
      const amp = V3(P, 'Vestibule@r', lc), ampulla = ring.reduce((b, p) => (dist(p, amp) < dist(b, amp) ? p : b), ring[0]);
      const [t0, t1, t2, t3, life] = TURN_S_DRAWN;
      // the head: turn to the right (a turn about "up" by −angle), hold, back
      const head = headTurn;
      const vel = (s: number) => (head(s + 0.005) - head(s - 0.005)) / 0.01;
      const lag = (s: number) => -LAG_GAIN_DRAWN * vel(s);           // (the fluid lags behind: opposite to the head's velocity)
      // the picture is held still with the head: the fluid is shown moving relative to the canal, by its lag
      const headCurve = sample((t) => head(t * life), N), fluid = sample((t) => lag(t * life) / (2 * Math.PI), N);
      // the right lateral canal: excited by a turn to the right (a negative angle about up), its firing rate drawn round a resting rate
      const rate = (s: number) => Math.max(0.5, FIRE_REST_DRAWN + FIRE_GAIN_DRAWN * -vel(s));
      const spikes: [number, number][] = []; let acc = 0;
      for (let k = 0; k < 2000; k++) { const s = (k / 2000) * life; acc += rate(s) * (life / 2000); if (acc >= 1) { acc -= 1; const tt = s / life; spikes.push([tt, Math.min(1, tt + 0.07)]); } }
      const toVestNerve = resample([ampulla, E.nerve[0]], STEP_DRAWN / 4).concat(E.nerve.slice(1));
      const tracks: Track[] = [
        { kind: 'stream', name: 'Endolymph in the lateral canal', colors: [FLUID], radius: 0.00022, minPx: 5, brightness: 1.3, lanes: [{ points: ring, shift: fluid, count: 28, span: [0, 1], wrap: true }] },
        { kind: 'stream', name: 'Vestibular nerve signal', colors: [NERVE], radius: 0.0004, minPx: 7, brightness: 1.4, lanes: lanes([pulseLane(toVestNerve, spikes.filter((s) => s[1] <= 1), 3, 0.004)]) },
        { kind: 'deform', part: 'Lateral semicircular canal@r', mode: 'colour', origin: ampulla, about: 'point', length: 0.002, fade: [0.0006, 0.0018], colors: Array.from({ length: N }, (_, k) => { const v = vel((k / (N - 1)) * life); return (v < 0 ? [0.45, 1, 0.55, clamp(-v * 0.5)] : [1, 0.45, 0.4, clamp(v * 0.5)]) as Rgba; }), glow: 0.8 } as DeformTrack,
        { kind: 'trace', title: 'Head turning, and the nerve of the right lateral canal', x: { label: 'Time', unit: 's', min: 0, max: life }, y: { label: 'relative', unit: '', min: -1.2, max: 1.2 }, height: 84, drawn: true,
          series: [{ name: 'Head angle (to the right)', color: '#c8d0dc', values: headCurve.map((v) => -v / TURN_RAD_DRAWN) }, { name: 'Eyes in the head (VOR: the other way)', color: '#7fe08a', values: headCurve.map((v) => v / TURN_RAD_DRAWN) }, { name: 'Head velocity', color: '#f5e08a', values: sample((t) => -vel(t * life) / 3.2, N) }, { name: 'Firing (drawn)', color: '#7fd8ff', values: sample((t) => (rate(t * life) - FIRE_REST_DRAWN) / (FIRE_GAIN_DRAWN * 3.2), N) }] } as TraceTrack,
        { kind: 'readout', items: [
          { label: 'Head turned right', unit: '°', values: headCurve.map((v) => (-v * 180) / Math.PI) },
          { label: 'Fluid, relative to the canal', unit: '°', values: sample((t) => (lag(t * life) * 180) / Math.PI, N), sign: true },
        ], note: 'Every number here is drawn: the size of the turn, how far the fluid lags and the firing rates are not measured values. Real endolymph moves by far less than shown.' },
      ];
      const canalBox = box(ring, 0.004), wide = box([...ring, ...E.coil, E.nerve[E.nerve.length - 1]], 0.004);
      const top: Vec3 = [-0.25, 1, 0.3];
      const T = (s: number) => s / life;
      states.push({ key: 'balance', name: 'Turning the head', motion: {
        kind: 'schematic', seconds: life, shown: life * 6, loop: true, span: 'A turn of the head to the right and back',
        scale: 'The turn is drawn at about the pace of a quick glance, shown 6 times slower; the fluid\'s lag and the nerve\'s firing are drawn, not measured.',
        note: `Schematic: the picture turns with the head, so the ear stands still and the fluid is shown moving relative to its canal; the head's turn is in the graph. The fluid ring in the canal, the ampulla's cupula (the coloured spot) and the firing rates are drawn. Fact: the fluid lags and bends the cupula opposite to the head's movement (${SOURCES}).`,
        phases: [
          { at: 0, name: 'Still: the canals at rest', text: 'The three semicircular canals lie at right angles to each other; the lateral canal is nearly horizontal. Each is filled with endolymph and has a swelling, the ampulla, where hair cells stand in a jelly flap, the cupula. Their nerve fibres fire steadily even at rest.', frame: canalBox, from: top },
          { at: T(t0), name: 'The head turns: the fluid lags', text: 'As the head starts to turn to the right, the canal turns with it but the endolymph, by its inertia, lags behind: relative to the canal (the picture turns with the head) it flows the opposite way. It pushes the cupula over and bends the hair bundles (green spot).', frame: canalBox, from: top , deeper: 'µ:vestibular' },
          { at: T((t0 + t1) / 2), name: 'Faster firing on the side turned towards', text: 'In the right lateral canal, a turn to the right bends the bundles towards the tallest stereocilium: the hair cells depolarise and the vestibular nerve fires faster. The left canal fires slower. The brain reads the difference as rotation, and the vestibulo-ocular reflex turns both eyes the other way, by as much as the head turns (its measured gain is about 1), so the gaze stays on its target (green line in the graph; open Eye movements to see the eyes turn).', frame: wide, from },
          { at: T(t1), name: 'Constant position: the cupula returns', text: 'Once the head stops, the fluid catches up and the cupula springs back: the canals signal turning (angular acceleration and velocity), not where the head is. The position of the head and straight-line movement are sensed by the utricle and saccule of the vestibule.', frame: canalBox, from: top },
          { at: T(t2), name: 'Turning back: the other way', text: 'Turning back to the left bends the cupula the other way (red spot): the right canal\'s firing falls below its resting rate while the left\'s rises.', frame: canalBox, from: top },
        ],
        tracks,
      } });
    }
  }
  // ---------------------------------------------------------------- 04 a loud sound: the acoustic (stapedius) reflex
  {
    const life = LOUD_S_DRAWN + 0.15, NS = 480, on = 0.02, off = on + LOUD_S_DRAWN, react = on + REFLEX_LAT_S_DRAWN;
    const cyc = 14;                                                        // (vibrations drawn on screen, far fewer than the tone's)
    const gain = (s: number) => (s < on || s > off ? 0 : 1 - REFLEX_CUT_DRAWN * smooth((s - react) / 0.03) * (1 - smooth((s - off) / 0.05)));
    const pull = (s: number) => smooth((s - react) / 0.03) * (1 - smooth((s - off - 0.03) / 0.06));
    const curve = sample((t) => Math.sin(2 * Math.PI * cyc * t) * gain(t * life), NS), pulled = sample((t) => pull(t * life), NS);
    const pyramid = add(E.lent, [0, 0.0006, -PYRAMID_BACK_DRAWN]), tendon = resample([pyramid, E.lent], STEP_DRAWN / 8);
    const VII = 'Facial nerve (VII)@r', Q = P(VII), nIn = E.nerve[E.nerve.length - 1];
    const seventh = Q.length >= 6 ? (() => { const a = nearest(Q, nIn), b = nearest(Q, pyramid), r = route(P, [{ at: a }, { tube: VII }, { at: b }, { at: pyramid }]); return r ? r.pts : resample([a, b, pyramid], STEP_DRAWN / 2); })() : resample([nIn, pyramid], STEP_DRAWN / 2);
    const T = (s: number) => s / life, runs: [number, number][] = []; for (let s = on; s < off; s += 0.03) runs.push([T(s), Math.min(1, T(s + 0.05))]);
    const motorRuns: [number, number][] = []; for (let s = react - 0.012; s < off; s += 0.03) motorRuns.push([T(s), Math.min(1, T(s + 0.05))]);
    const tracks: Track[] = [
      { kind: 'rigid', parts: ossicles, pivot: E.pivot, turn: mul(E.axis, E.turn), curve },
      { kind: 'rigid', parts: ['Stapes@r'], pivot: E.foot, turn: [0, 0, 0], shift: mul(E.stapesAxis, E.push), curve },
      drumField(P, E, curve),
      { kind: 'stream', name: 'Stapedius (drawn: not in the atlas)', colors: [[1, 0.4, 0.08]], radius: 0.00025, minPx: 5, brightness: 1.3, lanes: [{ points: tendon, shift: pulled.map((v) => -0.12 * v), count: 10, span: [0.02, 0.98], colors: [[0.85, 0.45, 0.35], [1, 0.4, 0.08]] }] },
      { kind: 'stream', name: 'Cochlear nerve: the loud sound', colors: [NERVE], radius: 0.0004, minPx: 7, brightness: 1.4, lanes: lanes([pulseLane(E.nerve, runs, 4, 0.006)]) },
      { kind: 'stream', name: 'Facial nerve (VII) to the stapedius', colors: [[1, 0.62, 0.15]], radius: 0.0004, minPx: 7, brightness: 1.4, lanes: lanes([pulseLane(seventh, motorRuns, 4, 0.006)]) },
      { kind: 'readout', items: [
        { label: 'Ossicles\' swing (drawn)', unit: '%', values: sample((t) => gain(t * life) * 100, NS), digits: 0 },
        { label: 'Stapedius', unit: '', values: pulled.map((v) => +(v > 0.5 ? 1 : 0)) },
        { label: 'Time', unit: 'ms', values: sample((t) => t * life * 1000, NS), digits: 0 },
      ], note: '"Stapedius" reads 1 while it is contracted. Every number here is drawn: the latency, the cut in the swing and the vibrations shown; the stapedius and the facial nerve\'s path to it are drawn (the atlas has no stapedius, and the facial nerve is not shown in this view).' },
    ];
    states.push({ key: 'loud', name: 'Loud sound: the acoustic reflex', motion: {
      kind: 'schematic', seconds: life, shown: 18, loop: true, uneven: true, span: `A loud sound of ${LOUD_S_DRAWN * 1000} ms, and the reflex that stiffens the ossicles`,
      scale: 'The tone\'s vibrations are drawn far slower and fewer than life; the times in the readout are drawn, not measured.',
      note: `Schematic. The ossicles move as in "Sound into the inner ear"; when the reflex starts their swing is cut (drawn share). The stapedius is drawn as a short band from the pyramidal eminence (drawn ${PYRAMID_BACK_DRAWN * 1000} mm behind the head of the stapes) to the stapes; the signal to it follows the facial nerve, which is not drawn in this view. Sources for the facts: ${SOURCES}.`,
      phases: [
        { at: 0, name: 'A loud sound arrives', text: 'A loud sound sets the eardrum and the ossicles swinging hard, and the cochlear nerve fires fast.', frame: middleEar, from: [-1, 0.25, 0.2] },
        { at: T(on + 0.01), name: 'The reflex arc, both sides', text: 'The cochlear nerve (VIII) reaches the cochlear nucleus; from the superior olivary complex the signal goes to the facial motor nuclei of both sides, so a loud sound in one ear contracts the stapedius in both ears (in humans this reflex is the stapedius\'s; the tensor tympani, supplied by the trigeminal nerve, V3, contracts mainly in a startle to very intense sound).', frame: inner, from: [0.3, 0.5, 1] },
        { at: T(react), name: 'Stapedius contracts (VII)', text: 'The facial nerve (VII) fires the stapedius, the smallest skeletal muscle in the body. It pulls the neck of the stapes backwards, tilting the footplate in the oval window and stiffening the chain: less sound reaches the cochlea, mainly at low pitches.', frame: middleEar, from: [-1, 0.25, 0.2], look: ['Stapes@r'] },
        { at: T(react + 0.06), name: 'Smaller swing: the inner ear protected', text: 'With the chain stiffened the ossicles swing less (drawn here as half). The reflex is too slow to guard against a sudden blast like a gunshot, but it damps long loud sounds, and one\'s own voice. A facial nerve palsy above the branch to the stapedius makes ordinary sounds painfully loud (hyperacusis).', frame: middleEar, from: [-1, 0.25, 0.2] },
        { at: T(off), name: 'The sound stops: the muscle relaxes', text: 'When the sound ends the stapedius relaxes and the ossicles are free again. Audiologists test the reflex (tympanometry with a loud tone) to check the cochlea, VIII, the brainstem and VII together.', frame: middleEar, from: [-1, 0.25, 0.2] },
      ],
      tracks,
    } });
  }
  return states;
}
/** the middle of a structure, or a fallback point */
function V3(P: (ref: string) => Float32Array, ref: string, fb: Vec3): Vec3 { const Q = P(ref); return Q.length >= 6 ? middle(Q) : fb; }

// ================================================================ both ears and the pathway (organ: Auditory pathway)
function buildPath(ctx: BodyCtx): BodyState[] | null {
  const P = pointsOf(ctx, 6000);
  const has = (ref: string) => P(ref).length >= 6;
  if (!['Cochlea@r', 'Vestibulocochlear nerve (VIII)@r', 'Anterior cochlear nucleus@r', 'Inferior colliculus@r', 'Inferior colliculus@l', 'Medial geniculate body@r', 'Medial geniculate body@l', 'Transverse temporal gyri@r', 'Transverse temporal gyri@l'].every(has)) return null;
  const mid = (ref: string) => middle(P(ref));
  const E = measureEar(P, 'r');
  const coch = mid('Cochlea@r'), cn = has('Posterior cochlear nucleus@r') ? middle(Float32Array.from([...P('Anterior cochlear nucleus@r'), ...P('Posterior cochlear nucleus@r')])) : mid('Anterior cochlear nucleus@r');
  const cx = (mid('Inferior colliculus@r')[0] + mid('Inferior colliculus@l')[0]) / 2;
  const olive = (s: 'l' | 'r'): Vec3 => { const a = mid('Anterior cochlear nucleus@r'); return [cx + (s === 'l' ? 1 : -1) * OLIVE_SIDE_DRAWN, a[1] + OLIVE_UP_DRAWN, a[2] + OLIVE_FORWARD_DRAWN]; };
  const ttg = (s: 'l' | 'r') => nearest(P(`Transverse temporal gyri@${s}`), mid(`Medial geniculate body@${s}`));
  const nerve = (() => { const Q = P('Vestibulocochlear nerve (VIII)@r'), a = nearest(Q, coch), b = farthest(Q, coch); const r = route(P, [{ at: coch }, { at: a }, { tube: 'Vestibulocochlear nerve (VIII)@r' }, { at: b }, { at: cn }]); return r ? r.pts : resample([coch, a, b, cn], STEP_DRAWN); })();
  const NP = 6, rest = 0.06, step = (1 - rest) / NP, tAt = (i: number) => i * step;
  // the six legs (nerve, cochlear nucleus, to the olives, lateral lemniscus, colliculus to geniculate, radiation) placed on the phases, each phase held alike
  const legT = [1, 1.7, 2, 3, 4, 5, 5.8].map(tAt);
  const lns: (StreamLane | null)[] = [];
  const leg = (pts: Vec3[], i: number, train = 4) => lns.push(pulseLane(pts, [[legT[i], legT[i + 1]]], train, 0.005));
  leg(nerve, 0);
  leg(resample([cn, cn], STEP_DRAWN), 1);
  for (const s of ['l', 'r'] as const) {
    const o = olive(s), ic = mid(`Inferior colliculus@${s}`), mg = mid(`Medial geniculate body@${s}`), sg = s === 'l' ? 1 : -1;
    leg(resample([cn, [cx, cn[1] + 0.001, cn[2] + OLIVE_FORWARD_DRAWN + 0.002] as Vec3, o].filter((p, i) => s === 'l' || i !== 1), STEP_DRAWN / 2), 2);   // (the trapezoid body crosses to the left)
    leg(resample([o, ic], STEP_DRAWN / 2), 3);
    leg(resample([ic, mg], STEP_DRAWN / 2), 4);
    const r = route(P, [{ at: mg }, { hop: true, bulge: [sg * 0.012, 0.006, 0] }, { at: ttg(s) }]);
    leg(r ? r.pts : [mg, ttg(s)], 5);
  }
  // the contralateral side carries more: a second, crossing route from the cochlear nucleus straight up the left lateral lemniscus
  lns.push(pulseLane(resample([cn, [cx, cn[1] + 0.002, cn[2] + 0.004] as Vec3, add(olive('l'), [0.001, 0.002, 0]), mid('Inferior colliculus@l')], STEP_DRAWN / 2), [[legT[2], legT[4]]], 4, 0.005));
  const tracks: Track[] = [
    { kind: 'stream', name: 'Auditory signal (from the right ear)', colors: [NERVE], radius: 0.0009, minPx: 7, brightness: 1.5, lanes: lanes(lns) },
    { kind: 'stream', name: 'Sound', colors: [SOUND], radius: 0.0008, minPx: 6, brightness: 1.4, lanes: lanes([pulseLane(resample([add(E ? E.tm : coch, [-CANAL_DRAWN, 0, 0]), E ? E.tm : coch], STEP_DRAWN), [[0, tAt(1)]], 3, 0.01)]) },
  ];
  const lit = (ref: string, t0: number, c: Vec3, a = 0.85) => { if (has(ref)) tracks.push({ kind: 'deform', part: ref, mode: 'colour', origin: mid(ref), colors: litColours(window_(t0, tAt(NP)), c, a), glow: 0.6 } as DeformTrack); };
  lit('Anterior cochlear nucleus@r', legT[1], NERVE); lit('Posterior cochlear nucleus@r', legT[1], NERVE);
  for (const s of ['l', 'r'] as const) { lit(`Inferior colliculus@${s}`, legT[4], NERVE, s === 'l' ? 0.9 : 0.6); lit(`Medial geniculate body@${s}`, legT[5], NERVE, s === 'l' ? 0.9 : 0.6); lit(`Transverse temporal gyri@${s}`, legT[6] - 0.01, NERVE, s === 'l' ? 0.9 : 0.6); }
  tracks.push({ kind: 'readout', items: [
    { label: 'First cortical response', unit: 'ms', text: `about ${CORTEX_MS}` },
    { label: 'Ear reaches', unit: '', text: 'both cortices, more the opposite one' },
    { label: 'Where the ears are compared', unit: '', text: 'superior olives' },
  ], note: `Time: the earliest cortical response measured with MEG (Parkkonen et al. 2009); how it is shared out between the steps is drawn. Stations: ${SOURCES}.` });
  const all = box([coch, mid('Transverse temporal gyri@r'), mid('Transverse temporal gyri@l'), mid('Medial geniculate body@r')], 0.012);
  const stem = box([cn, olive('l'), olive('r'), mid('Inferior colliculus@r'), mid('Inferior colliculus@l')], 0.01);
  const back: Vec3 = [0.1, 0.35, -1];
  const states: BodyState[] = [{ key: 'path', name: 'Ear to auditory cortex', motion: {
    kind: 'schematic', seconds: CORTEX_MS / 1000, shown: (NP * STEP_SHOWN_DRAWN) / (1 - rest), loop: true, uneven: true, span: 'A sound in the right ear, to both auditory cortices',
    scale: `Each step is held for ${STEP_SHOWN_DRAWN} s; in life the earliest response of the cortex comes about ${CORTEX_MS} ms after the sound. The split of that time between the steps is drawn.`,
    note: `Schematic: the inner ears, vestibulocochlear nerves, cochlear nuclei, inferior colliculi, medial geniculate bodies and transverse temporal gyri are the atlas's; the superior olives, the trapezoid body, the lateral lemnisci and the acoustic radiation are drawn (the atlas does not model them). Sources: ${SOURCES}.`,
    phases: [
      { at: 0, name: 'Sound at the right ear', text: 'A sound reaches the right ear; the cochlea turns it into nerve signals, coded by place (pitch) and by firing rate (loudness).', frame: all, from: [-1, 0.3, 0.3] },
      { at: tAt(1), name: 'Cochlear nerve to the cochlear nuclei', text: 'The axons of the spiral ganglion run in the cochlear part of the vestibulocochlear nerve (VIII) into the brainstem at the junction of the pons and medulla, and synapse in the cochlear nuclei of the same side. Up to here the pathway is one-sided: damage here deafens that ear alone.', frame: stem, from: back, look: ['Anterior cochlear nucleus@r'] },
      { at: tAt(2), name: 'Both superior olives: the ears compared', text: 'From the cochlear nuclei fibres go to the superior olivary nuclei of both sides, many crossing in the trapezoid body. Here the arrival time and loudness at the two ears are compared (interaural time and intensity differences): where the sound comes from.', frame: stem, from: back },
      { at: tAt(3), name: 'Lateral lemniscus to the inferior colliculus', text: 'The signal rises in the lateral lemniscus of each side to the inferior colliculus of the midbrain, mostly on the side opposite the ear. The colliculus also drives reflex turns of the head and eyes towards a sound (through the superior colliculus).', frame: stem, from: back, look: ['Inferior colliculus'] },
      { at: tAt(4), name: 'Medial geniculate body: the thalamic relay', text: 'From the inferior colliculus the signal goes to the medial geniculate body of the thalamus (the visual relay, the lateral geniculate body, lies just beside it).', frame: all, from: back, look: ['Medial geniculate body'] },
      { at: tAt(5), name: 'Primary auditory cortex, both sides', text: `The acoustic radiation carries it to the transverse temporal gyri (Heschl's gyri) of the superior temporal lobe, the primary auditory cortex, which keeps the place map of pitch. Each ear reaches both cortices (more strongly the opposite one), so a one-sided cortical lesion does not deafen either ear. The first cortical response comes about ${CORTEX_MS} ms after the sound.`, frame: all, from: [0.2, 0.8, -0.6] },
    ],
    tracks,
  } }];
  const tests = forkTests(P, cx);
  if (tests) states.push(tests);
  const audiogram = audiogramState(P);
  if (audiogram) states.push(audiogram);
  return states;
}

// ---------------------------------------------------------------- hearing loss: the Rinne and Weber tests, on both ears
function forkTests(P: (ref: string) => Float32Array, cx: number): BodyState | null {
  const R = measureEar(P, 'r'), L = measureEar(P, 'l');
  if (!R || !L) return null;
  const NPH = 7, rest = 0.04, per = (1 - rest) / NPH, ph = (i: number) => i * per, mid = (i: number) => ph(i) + per * 0.5;
  const base = (E: Ear) => E.coil[0];
  const canal = (E: Ear) => resample([add(E.tm, mul(E.lateral, CANAL_DRAWN)), add(E.tm, mul(E.lateral, 0.0012))], STEP_DRAWN / 2);
  const chain = (E: Ear, stop = false) => resample(stop ? [E.umbo, E.lent, E.foot] : [E.umbo, E.lent, E.foot, base(E)], STEP_DRAWN / 6);
  const mastoid = (E: Ear): Vec3 => add(E.tm, add(mul(E.lateral, MASTOID_OUT_DRAWN), [0, -MASTOID_DOWN_DRAWN, -MASTOID_BACK_DRAWN]));
  const cochR = middle(P('Cochlea@r')), cochL = middle(P('Cochlea@l'));
  const vertex: Vec3 = [cx, (cochR[1] + cochL[1]) / 2 + VERTEX_UP_DRAWN, (cochR[2] + cochL[2]) / 2];
  const bone = (from: Vec3, to: Vec3) => resample([from, to], STEP_DRAWN / 2);
  const every = per * 0.08, life = per * 0.22;
  const runs = (t0: number, t1: number): [number, number][] => { const r: [number, number][] = []; for (let x = t0 + 0.002; x + life <= t1 - 0.002; x += every) r.push([x, x + life]); return r; };
  /** a tuning fork drawn as dots (a stem and two tines), standing at a point, shown between two moments */
  const fork = (at: Vec3, on: [number, number]): StreamLane[] => {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 3; i++) pts.push(add(at, [0, 0.003 + i * 0.0025, 0]));
    for (const s of [-1, 1]) for (let i = 0; i <= 5; i++) pts.push(add(at, [s * 0.003, 0.011 + i * 0.003, 0]));
    pts.push(add(at, [-0.0015, 0.0105, 0]), add(at, [0.0015, 0.0105, 0]));
    return pts.map((p) => ({ points: [p, add(p, [0, 1e-5, 0])], times: [0, 1], pulses: [on], train: 1, trail: 0 }));
  };
  // what each ear hears, case by case (drawn levels, shown as the cochlea's glow and on the graph)
  const H = HEARD_DRAWN;
  const rightHeard = [[0, 0], [H.boneN, H.airN], [H.weberN, H.weberN], [H.boneC, H.airC], [H.weberCbad, H.weberCbad], [H.boneS, H.airS], [H.weberSbad, H.weberSbad]];
  const leftHeard = [[0, 0], [0, 0], [H.weberN, H.weberN], [0, 0], [H.weberCgood, H.weberCgood], [0, 0], [H.weberSgood, H.weberSgood]];
  const at2 = (v: number[][]) => (t: number) => { if (t >= 1 - rest) return 0; const i = Math.min(NPH - 1, Math.floor(t / per)); return v[i][t - ph(i) < per * 0.5 ? 0 : 1]; };
  const heardR = at2(rightHeard), heardL = at2(leftHeard);
  const tracks: Track[] = [
    { kind: 'stream', name: 'Sound in the air', colors: [SOUND], radius: 0.0007, minPx: 6, brightness: 1.4, lanes: lanes([
      pulseLane(canal(R), [...runs(ph(0), mid(0)), ...runs(mid(1), ph(2)), ...runs(mid(3), ph(4)), ...runs(mid(5), ph(6))], 3, 0.004),
      pulseLane(canal(L), runs(ph(0), mid(0)), 3, 0.004)]) },
    { kind: 'stream', name: 'Through the eardrum and ossicles (air conduction)', colors: [WAVE], radius: 0.0005, minPx: 6, brightness: 1.4, lanes: lanes([
      pulseLane(chain(R), [...runs(ph(0) + per * 0.05, mid(0)), ...runs(mid(1) + per * 0.05, ph(2)), ...runs(mid(5) + per * 0.05, ph(6))], 3, 0.004),
      pulseLane(chain(R, true), runs(mid(3) + per * 0.05, ph(4)), 2, 0.004),
      pulseLane(chain(L), runs(ph(0) + per * 0.05, mid(0)), 3, 0.004)]) },
    { kind: 'stream', name: 'Through the skull (bone conduction)', colors: [[1, 0.7, 0.35]], radius: 0.0007, minPx: 6, brightness: 1.4, lanes: lanes([
      pulseLane(bone(mastoid(R), base(R)), [...runs(mid(0), ph(1)), ...runs(ph(1), mid(1)), ...runs(ph(3), mid(3)), ...runs(ph(5), mid(5))], 3, 0.004),
      pulseLane(bone(vertex, base(R)), [...runs(ph(2), ph(3)), ...runs(ph(4), ph(5)), ...runs(ph(6), 1 - rest)], 3, 0.004),
      pulseLane(bone(vertex, base(L)), [...runs(ph(2), ph(3)), ...runs(ph(4), ph(5)), ...runs(ph(6), 1 - rest)], 3, 0.004)]) },
    { kind: 'stream', name: `Tuning fork (${FORK_HZ} Hz), drawn`, colors: [[0.85, 0.88, 0.95]], radius: 0.0006, minPx: 4, brightness: 1.1, lanes: [
      ...fork(mastoid(R), [mid(0), ph(1)]), ...fork(mastoid(R), [ph(1), mid(1)]), ...fork(mastoid(R), [ph(3), mid(3)]), ...fork(mastoid(R), [ph(5), mid(5)]),
      ...fork(add(R.tm, mul(R.lateral, CANAL_DRAWN + 0.004)), [mid(1), ph(2)]), ...fork(add(R.tm, mul(R.lateral, CANAL_DRAWN + 0.004)), [mid(3), ph(4)]), ...fork(add(R.tm, mul(R.lateral, CANAL_DRAWN + 0.004)), [mid(5), ph(6)]),
      ...fork(vertex, [ph(2), ph(3)]), ...fork(vertex, [ph(4), ph(5)]), ...fork(vertex, [ph(6), 1 - rest])] },
    // what each inner ear hears: the cochlea's glow; the right one turns grey where it is damaged (sensorineural)
    { kind: 'deform', part: 'Cochlea@r', mode: 'colour', origin: cochR, colors: Array.from({ length: N }, (_, k) => { const t = k / (N - 1), c = t >= ph(5) ? [0.5, 0.48, 0.55] : NERVE; return [c[0], c[1], c[2], t < per * 0.1 ? 0 : 0.95 * heardR(t)] as Rgba; }), glow: 0.9 } as DeformTrack,
    { kind: 'deform', part: 'Cochlea@l', mode: 'colour', origin: cochL, colors: litColours((t) => 0.95 * heardL(t), NERVE, 1), glow: 0.9 } as DeformTrack,
    // the conductive loss drawn as a stapes fixed in the oval window (otosclerosis): lit red, and the air's dots stop at it
    { kind: 'deform', part: 'Stapes@r', mode: 'colour', origin: R.foot, colors: litColours(window_(ph(3), ph(5)), [1, 0.3, 0.25], 0.9), glow: 0.6 } as DeformTrack,
    { kind: 'trace', title: 'What the patient hears (drawn)', x: { label: 'The seven steps', unit: '', min: 0, max: NPH }, y: { label: 'loudness', unit: '', min: 0, max: 1 }, height: 84, drawn: true,
      series: [{ name: 'Right ear', color: '#6fd0ff', values: sample(heardR, N) }, { name: 'Left ear', color: '#ffc46b', values: sample(heardL, N) }] } as TraceTrack,
    { kind: 'readout', items: [
      { label: 'Right ear: air–bone gap (example)', unit: 'dB', values: sample((t) => (t >= ph(3) && t < ph(5) ? LOSS_DB_DRAWN.conductive : 0), N) },
      { label: 'Right ear: loss (example)', unit: 'dB', values: sample((t) => (t >= ph(3) && t < ph(5) ? LOSS_DB_DRAWN.conductive : t >= ph(5) && t < 1 - rest ? LOSS_DB_DRAWN.sensorineural : 0), N) },
      { label: 'Fork', unit: 'Hz', text: String(FORK_HZ) },
      { label: 'Rinne turns negative at a gap of', unit: 'dB', text: `${RINNE_DB[0]}–${RINNE_DB[1]}` },
      { label: 'Half negative (512 Hz) at', unit: 'dB', text: String(RINNE_HALF_DB) },
      { label: 'Weber moves at a difference of', unit: 'dB', text: `${WEBER_DB[0]}–${WEBER_DB[1]}` },
    ], note: `The tests and what they mean: ${FORK_SOURCE}. Thresholds: Kelly et al. 2018 (a review of 17 studies) and da Silva et al. 2026 (otosclerosis, ${FORK_HZ} Hz fork). The losses of the examples and every loudness shown are drawn. The tests are a bedside screen, not a measurement: in children with fluid behind the eardrum the Weber did not follow the size of the loss (Behn et al. 2007); audiometry decides.` },
  ];
  const all = box([R.tm, L.tm, add(R.tm, mul(R.lateral, CANAL_DRAWN + 0.006)), add(L.tm, mul(L.lateral, CANAL_DRAWN)), vertex, add(vertex, [0, 0.03, 0]), mastoid(R)], 0.01);
  const rightEar = box([R.tm, base(R), R.foot, add(R.tm, mul(R.lateral, CANAL_DRAWN + 0.006)), mastoid(R), add(mastoid(R), [0, 0.03, 0])], 0.01);
  const front: Vec3 = [0, 0.25, 1], fromRight: Vec3 = [-1, 0.2, 0.35];
  return { key: 'tests', name: 'Hearing loss: Rinne and Weber tests', motion: {
    kind: 'schematic', seconds: 1, shown: NPH * 6 / (1 - rest), loop: true, uneven: true, span: 'Two tuning-fork tests, on normal hearing and on a right ear with each kind of loss',
    scale: 'Not a time course: each step is held 6 s. A real test takes seconds to a minute; the sound and the vibration are drawn as dots far slower than sound.',
    note: `Schematic. The ears, ossicles, cochleae and nerves are the atlas's; the ear canals, the fork, the mastoid process and the top of the skull where it is placed, and the paths of sound through the air and the bone are drawn. How loud each ear hears the fork is a drawn picture of what the patient reports. Sources: ${FORK_SOURCE}; Kelly et al. 2018; da Silva et al. 2026.`,
    phases: [
      { at: 0, name: 'Two ways to the cochlea', text: 'Sound normally reaches the cochlea through the air: down the ear canal, through the eardrum and the three ossicles to the oval window (air conduction). A vibrating object pressed on the skull also shakes the bony labyrinth directly and is heard without the middle ear (bone conduction). Hearing loss is conductive when the outer or middle ear fails to pass sound on, sensorineural when the cochlea, its hair cells or the nerve fail.', frame: all, from: front },
      { at: ph(1), name: 'Rinne, normal: air beats bone', text: `A ${FORK_HZ} Hz fork is struck and held on the mastoid process behind the ear until it is no longer heard, then moved beside the ear canal. A healthy ear hears it again: air conduction is better than bone conduction, because the eardrum and ossicles concentrate the sound (a positive Rinne).`, frame: rightEar, from: fromRight },
      { at: ph(2), name: 'Weber, normal: heard in the middle', text: 'The fork is set on the top of the skull. The vibration reaches both cochleae through the bone, equally: a healthy person hears it in the middle, or equally in both ears.', frame: all, from: front },
      { at: ph(3), name: 'Conductive loss: Rinne negative', text: `If the outer or middle ear does not pass sound (for example fluid behind the eardrum, otitis media with effusion, or a stapes fixed in the oval window by otosclerosis, drawn red here), the air's vibration stops before the cochlea, while bone conduction bypasses the block: the fork on the mastoid is heard longer than beside the ear (a negative Rinne). It takes a gap of roughly ${RINNE_DB[0]}–${RINNE_DB[1]} dB between air and bone to turn the test; with a ${FORK_HZ} Hz fork it found ${RINNE_SENS_OTOSCLEROSIS} % of ears with otosclerosis.`, frame: rightEar, from: fromRight, look: ['Stapes@r'] },
      { at: ph(4), name: 'Conductive loss: Weber goes to the bad ear', text: 'On the top of the skull the fork sounds louder in the ear with the conductive loss: the block keeps out the background noise that competes with the fork in the good ear, and less of the vibration leaks back out through the blocked ear (the occlusion effect, which you can hear by plugging one ear while humming).', frame: all, from: front },
      { at: ph(5), name: 'Sensorineural loss: Rinne positive, both quiet', text: 'If the cochlea or the cochlear nerve is damaged (the right cochlea greyed here), both routes end at the same failing receptor: air still beats bone, so the Rinne stays positive, but the fork is heard faintly and briefly both ways. (If the ear is dead, the fork on its mastoid is heard by the other cochlea through the skull and the Rinne reads falsely negative; the Weber going to the good ear, or masking the good ear, gives it away.)', frame: rightEar, from: fromRight, look: ['Cochlea@r'] },
      { at: ph(6), name: 'Sensorineural loss: Weber goes to the good ear', text: 'On the top of the skull the fork now sounds louder in the good (left) ear, because the damaged ear cannot turn the vibration into nerve signals. So: Weber to the bad side with a negative Rinne on that side means conductive; Weber to the good side with a positive Rinne means sensorineural.', frame: all, from: front, look: ['Cochlea@l'] },
    ],
    tracks,
  } };
}

export const hearing: BodyMotion = {
  key: 'hearing', title: 'Hearing and balance: the ear',
  study: [], organs: ['Ear'],
  needs: ['Malleus@r', 'Incus@r', 'Stapes@r', 'Tympanic membrane@r', 'Cochlea@r', 'Vestibulocochlear nerve (VIII)@r'],
  build: buildEar,
};
export const auditoryPath: BodyMotion = {
  key: 'auditorypath', title: 'Hearing: the pathway',
  study: [], organs: ['Auditory pathway'],
  needs: ['Cochlea', 'Vestibulocochlear nerve (VIII)', 'Anterior cochlear nucleus', 'Inferior colliculus', 'Medial geniculate body', 'Transverse temporal gyri'],
  build: buildPath,
};
