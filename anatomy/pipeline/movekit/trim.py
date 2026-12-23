"""trim.py <movekit clone> <out.json>: the MoveKit exercise database (https://github.com/movekit-dev/exercise-database),
trimmed to the structured fields the app uses: each exercise's name, its main and helper muscle groups, its equipment,
its mechanic and its movement patterns.

Licence: the repository's data/ and schema/ are CC BY 4.0 ("Exercise data by MoveKit, CC BY 4.0"); its scripts are MIT.
Only data/exercises.json is read. Dropped on purpose (NOTICE section 3: not under CC BY 4.0): the `poster` and `preview`
media links, the movekit.com `url`, and any coaching text (the JSON has none); also dropped as unused: id, slug, aliases,
packs, duration, MET, difficulty, force type, implements, unilateral.
Kept to sort out what is not a strengthening exercise (web/src/bodymotion/movekit.ts): `mechanic` ("compound",
"isolation", or null, which MoveKit's README gives "for pure stretches, mobility drills, and cyclical cardio"), written
as 0, 1 or null; and `movementPattern` (e.g. Squat, Stretch, Mobility), as indices into `patterns`.
Run with `python3 -I` (the clone is untrusted input; this reads it as JSON only).
"""
import json, sys

src, out = sys.argv[1], sys.argv[2]
d = json.load(open(f"{src}/data/exercises.json", encoding="utf-8"))
ex = d["exercises"]
groups = sorted({g for r in ex for g in r.get("primaryMuscles", []) + r.get("secondaryMuscles", [])})
equip = sorted({e for r in ex for e in (r.get("equipment") or [])})
patterns = sorted({str(p) for r in ex for p in (r.get("movementPattern") or [])})
mech = ["compound", "isolation"]
gi, ei, pi = {g: i for i, g in enumerate(groups)}, {e: i for i, e in enumerate(equip)}, {p: i for i, p in enumerate(patterns)}
rows = []
for r in sorted(ex, key=lambda r: r["name"].lower()):
    name = str(r["name"]).strip()
    if not name: continue
    m = r.get("mechanic")
    rows.append([name, [gi[g] for g in r.get("primaryMuscles", [])], [gi[g] for g in r.get("secondaryMuscles", [])], [ei[e] for e in (r.get("equipment") or [])],
                 mech.index(m) if m in mech else None, [pi[str(p)] for p in (r.get("movementPattern") or [])]])
json.dump({"attribution": "Exercise data by MoveKit (https://movekit.com), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Trimmed: names, muscle groups, equipment, mechanic and movement pattern only.",
           "count": len(rows), "groups": groups, "equipment": equip, "mechanics": mech, "patterns": patterns, "exercises": rows},
          open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(rows), "exercises,", len(groups), "groups,", len(equip), "kinds of equipment,", len(patterns), "movement patterns")
