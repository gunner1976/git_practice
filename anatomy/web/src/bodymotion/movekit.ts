/**
 * "Exercises that work it", on a muscle's card: from the MoveKit exercise database (data CC BY 4.0, "Exercise data by
 * MoveKit, CC BY 4.0"; https://github.com/movekit-dev/exercise-database, release v1.0.20261222), trimmed by
 * pipeline/movekit/trim.py to names, muscle groups, equipment, mechanic and movement pattern (./movekit.json, loaded only
 * when a card asks). No MoveKit
 * media, pages or coaching text are used or linked.
 *
 * MoveKit tags each exercise with coarse groups (16: Chest, Back, Core, Quadriceps ...), each as a main ("primary") or
 * a helping ("secondary") group. GROUPS maps each group onto the muscles of this app's table (./muscledata.ts): a group
 * that covers many muscles (Back, Core, Shoulders, Forearms) is shown as the group, and the card says so. The tags are
 * MoveKit's, not EMG: where the curated exercises (./exercisedata.ts) disagree, those follow EMG.
 *
 * Only exercises that load the muscle are listed (`works`): MoveKit's `mechanic` is null "for pure stretches, mobility
 * drills, and cyclical cardio" (its README), so those are left out, and so are the rows it tags with the Stretch or
 * Mobility pattern, and tests and range-of-motion checks by their names (e.g. the Thomas test, a length test of the hip
 * flexors); and a row whose group tag we read as wrong (MISTAGGED). The card counts what was left out.
 */
export const MOVEKIT_CREDIT = 'Exercise data by MoveKit, CC BY 4.0';
/** each MoveKit group, and the muscles of ./muscledata.ts it is taken to cover (our reading of the group's name) */
export const GROUPS: Record<string, string[]> = {
  Quadriceps: ['vastus-lateralis', 'vastus-medialis', 'vastus-intermedius', 'rectus-femoris'],
  Hamstrings: ['biceps-femoris-long', 'biceps-femoris-short', 'semitendinosus', 'semimembranosus'],
  Glutes: ['gluteus-maximus', 'gluteus-medius', 'gluteus-minimus'],
  Adductors: ['adductor-longus', 'adductor-brevis', 'adductor-magnus', 'gracilis', 'pectineus'],
  Calves: ['gastrocnemius', 'soleus', 'plantaris'],
  Tibialis: ['tibialis-anterior'],
  Chest: ['pec-major-clav', 'pec-major-stern', 'pec-minor'],
  Back: ['latissimus', 'rhomboids', 'teres-major'],
  'Lower Back': ['erector-spinae', 'quadratus-lumborum'],
  Trapezius: ['trapezius'],
  Shoulders: ['deltoid-front', 'deltoid-middle', 'deltoid-back'],
  Biceps: ['biceps', 'brachialis'],
  Triceps: ['triceps', 'anconeus'],
  Forearms: ['brachioradialis', 'fcr', 'fcu', 'palmaris', 'ecrl', 'ecrb', 'ecu', 'fds', 'fdp', 'ext-digitorum', 'pronator-teres', 'supinator'],
  Core: ['rectus-abdominis', 'external-oblique', 'internal-oblique'],
  Neck: ['scm', 'splenius-capitis', 'scalenes', 'levator-scapulae'],
};
/** a group that stands for many muscles: shown as the group, not as this muscle */
const BROAD = new Set(['Back', 'Core', 'Shoulders', 'Forearms', 'Neck', 'Lower Back']);
interface DB { attribution: string; groups: string[]; equipment: string[]; mechanics: string[]; patterns: string[]; exercises: [string, number[], number[], number[], number | null, number[]][] }
/** movement patterns that mark a stretch or a mobility drill rather than an exercise that loads the muscle (MoveKit's own tags) */
const NOT_LOADING = ['Stretch', 'Mobility'];
/** names that mark an assessment rather than an exercise (ours, read from MoveKit's names) */
const TEST_NAME = /\btest\b|range of motion/i;
/** rows whose group tag we read as wrong, and the group left out for them (ours): ankle eversion is the fibularis muscles'
 *  action (Moore, Clinically Oriented Anatomy 8e; ./muscledata.ts), not the calf's, though MoveKit tags it Calves */
const MISTAGGED: Record<string, string> = { 'Ankle Eversion': 'Calves' };
let db: Promise<DB> | null = null;
const load = () => (db ??= import('./movekit.json').then((m) => (m.default ?? m) as unknown as DB));
export interface ExRow { name: string; equipment: string }
export interface ForMuscle { groups: string[]; broad: boolean; main: ExRow[]; help: ExRow[]; mainCount: number; helpCount: number; leftOut: number }
/** a few exercises whose main or helping group covers this muscle: those tagged with the fewest groups first (the most specific to it), then bodyweight and free weights before machines, then by name */
export async function exercisesFor(key: string, most = 6): Promise<ForMuscle | null> {
  const groups = Object.entries(GROUPS).filter(([, ks]) => ks.includes(key)).map(([g]) => g);
  if (!groups.length) return null;
  const d = await load(), gi = groups.map((g) => d.groups.indexOf(g)).filter((i) => i >= 0);
  const rank = (eq: number[]) => { const n = eq.map((i) => d.equipment[i]); return n.includes('Bodyweight') && n.length === 1 ? 0 : n.some((x) => x === 'Dumbbell' || x === 'Barbell') ? 1 : 2; };
  const works = (r: DB['exercises'][number]) => r[4] !== null && !r[5].some((i) => NOT_LOADING.includes(d.patterns[i])) && !TEST_NAME.test(r[0]) && !groups.includes(MISTAGGED[r[0]]);
  const tagged = d.exercises.filter((r) => [...r[1], ...r[2]].some((i) => gi.includes(i)));
  const pick = (which: 1 | 2) => tagged.filter((r) => works(r) && r[which].some((i) => gi.includes(i)))
    .sort((a, b) => a[1].length + a[2].length - b[1].length - b[2].length || rank(a[3]) - rank(b[3]) || a[0].localeCompare(b[0]));
  const row = (r: DB['exercises'][number]): ExRow => ({ name: r[0], equipment: r[3].map((i) => d.equipment[i]).join(', ') || 'none listed' });
  const main = pick(1), help = pick(2).filter((r) => !main.includes(r));
  return { groups, broad: groups.some((g) => BROAD.has(g)), main: main.slice(0, most).map(row), help: help.slice(0, Math.ceil(most / 2)).map(row), mainCount: main.length, helpCount: help.length, leftOut: tagged.filter((r) => !works(r)).length };
}
