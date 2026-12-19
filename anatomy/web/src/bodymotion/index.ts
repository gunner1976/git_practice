/**
 * Motions of the body itself: breathing (with the air in and out, airflow.ts), the heartbeat (with blood round the
 * body, circulation.ts), walking, digestion (digestion.ts, its lines in gutpath.ts), nerve signals (nerves.ts), hormones (endocrine.ts), blood-pressure control (pressure.ts), acid–base balance and the control of breathing (acidbase.ts), urine (urinary.ts), lymph (lymph.ts), temperature (thermo.ts), the immune response (immune.ts), the autonomic nervous system (autonomic.ts), cerebrospinal fluid (csf.ts),
 * reproduction (reproduction.ts: the menstrual cycle, or the male axis and the path of sperm), vision and hearing (vision.ts,
 * hearing.ts: on the opened eye and ear, and on their pathways) and a muscle's action (or a joint's range of motion). Things that flow along lines through the body use paths.ts and the
 * `stream` track. A body motion is carried by study views and opened organs (not by a microscopic scene), is
 * built from the body as it is loaded (so it fits the male and the female alike), and is one or more states: each state
 * an ordinary `Motion` (../motionspec.ts) played by the same engine and the same player (../player.ts).
 *
 * What differs from a scene's motion:
 *  - A track names structures by reference, as study.ts does (`Fifth rib@l`, `Sternum.g`, `Diaphragm`).
 *  - Its numbers are in the body's frame, in metres: x to the body's left, y up, z forwards.
 *  - Whole bones are turned by `rigid` tracks (no shader slot, any number of them), or limb by limb at their joints by a
 *    `limbs` track (bones whole, soft tissue by the movement rig's weights, in the shader); soft tissue follows `field` tracks,
 *    a lattice of displacements over a box of space that moves whatever lies in it, so that surfaces which touch stay
 *    together; `keys`, `deform`, `flow`, `swap`, `trace` and `readout` work as in a scene.
 *  - A track that names something not loaded is left out; the motion is taken up again when more has loaded.
 * The guide is in the README ("Motion of the body: how to add one").
 */
import type { Motion } from '../motionspec.ts';
import { breathing } from './breathing.ts';
import { heartbeat } from './heartbeat.ts';
import { gait } from './gait.ts';
import { muscleAction } from './muscleaction.ts';
import { digestion } from './digestion.ts';
import { nerves } from './nerves.ts';
import { reproduction } from './reproduction.ts';
import { endocrine } from './endocrine.ts';
import { urinary } from './urinary.ts';
import { lymph } from './lymph.ts';
import { thermo } from './thermo.ts';
import { immune } from './immune.ts';
import { eyeMoves, vision, visualPath } from './vision.ts';
import { pressure } from './pressure.ts';
import { acidbase } from './acidbase.ts';
import { hearing, auditoryPath } from './hearing.ts';
import { autonomic } from './autonomic.ts';
import { csf, lumbar } from './csf.ts';
import { sleep } from './sleep.ts';
import { modulators } from './modulators.ts';
import { language } from './language.ts';

/** What a body motion is built from: the body as it stands at this moment. */
export interface BodyCtx {
  /** The vertices of the structures a reference names, in the body's frame, metres (three numbers each); at most
   *  about `max` of them, evenly taken, if `max` is given. Empty if nothing by that name is loaded. In the check
   *  script (scripts/check-study.mjs) the corners of their boxes stand in for them. */
  points(ref: string, max?: number): Float32Array;
  /** The same structures as surfaces, for measuring a volume: every mesh's vertices and triangles. Absent in the check script. */
  surfaces?(ref: string): { positions: Float32Array; index: ArrayLike<number> }[];
  sex: 'm' | 'f';
}
export interface BodyState {
  key: string;
  /** on its chip, after its number */
  name: string;
  motion: Motion;
  /** not offered as a chip: made for the quiz (the states one after another) */
  hidden?: boolean;
}
export interface BodyMotion {
  key: string;
  title: string;
  /** the study views (their keys in study.ts) and the opened organs (their labels there) that carry it */
  study: string[];
  organs: string[];
  /** what must be loaded before it can be built: references */
  needs: string[];
  /** its states, built from the body as loaded; null while something it cannot do without is missing */
  build(ctx: BodyCtx): BodyState[] | null;
  /** a motion that shows what has been chosen (a muscle's action): what is chosen now, so that it is built again when that changes */
  sig?(): string;
  /** every choice it can be built for, and the way to choose one (for the check script) */
  variants?(): string[];
  choose?(v: string | null): void;
}

export const BODY_MOTIONS: BodyMotion[] = [breathing, heartbeat, gait, digestion, nerves, reproduction, endocrine, urinary, lymph, muscleAction, thermo, immune, vision, visualPath, eyeMoves, hearing, auditoryPath, pressure, acidbase, autonomic, csf, lumbar, sleep, modulators, language];
