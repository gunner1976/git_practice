/**
 * One table of the primary afferent fibre groups, shared by the whole-body nerve signals (bodymotion/nerves.ts) and the
 * muscle spindle scene (micro/spindle.ts), so that the same Ia fibre is never shown with two ranges.
 *
 * Conduction speed, m/s, and diameter, µm. measured: Group I / Aα "80-120 (Fastest)", 13-20 µm; Group II / Aβ "35-75",
 * 6-12 µm; Group III / Aδ "5-30", 1-5 µm; Group IV / C "0.5-2 (Slowest)", 0.2-1.5 µm (Henley, Foundations of
 * Neuroscience, Michigan State University Libraries, CC BY-NC-SA 4.0, 4.4 Somatosensory Systems, Table 21.1 "Diameter
 * and conduction speed of primary afferent axons"; https://med.libretexts.org/Bookshelves/Neuroscience/Foundations_of_Neuroscience_(Henley)/04%3A_Sensory_Systems/4.04%3A_Somatosensory_Systems,
 * opened). Group I covers both Ia (spindle primary endings) and Ib (tendon organs). These are the classical values,
 * measured in the cat (Lloyd's and Erlanger and Gasser's groups); Kandel's table (Principles of Neural Science, not
 * opened here) gives Ia 72-120 and II 36-72 m/s, the same classes with slightly different edges.
 */
export const FIBRE = {
  Aa: { v: [80, 120], d: [13, 20] },
  Ab: { v: [35, 75], d: [6, 12] },
  Ad: { v: [5, 30], d: [1, 5] },
  C: { v: [0.5, 2], d: [0.2, 1.5] },
} as const;
/** the same groups by their muscle-afferent names */
export const GROUP = { I: FIBRE.Aa, II: FIBRE.Ab, III: FIBRE.Ad, IV: FIBRE.C } as const;
