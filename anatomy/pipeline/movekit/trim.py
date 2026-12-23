"""trim.py <movekit clone> <out.json>: the MoveKit exercise database (https://github.com/movekit-dev/exercise-database),
trimmed to the structured fields the app uses: each exercise's name, its main and helper muscle groups, its equipment.

Licence: the repository's data/ and schema/ are CC BY 4.0 ("Exercise data by MoveKit, CC BY 4.0"); its scripts are MIT.
Only data/exercises.json is read. Dropped on purpose (NOTICE section 3: not under CC BY 4.0): the `poster` and `preview`
media links, the movekit.com `url`, and any coaching text (the JSON has none); also dropped as unused: id, slug, aliases,
packs, duration, MET, movement pattern, difficulty, mechanic, force type, implements, unilateral.
Run with `python3 -I` (the clone is untrusted input; this reads it as JSON only).
"""
import json, sys

src, out = sys.argv[1], sys.argv[2]
d = json.load(open(f"{src}/data/exercises.json", encoding="utf-8"))
ex = d["exercises"]
groups = sorted({g for r in ex for g in r.get("primaryMuscles", []) + r.get("secondaryMuscles", [])})
equip = sorted({e for r in ex for e in (r.get("equipment") or [])})
gi, ei = {g: i for i, g in enumerate(groups)}, {e: i for i, e in enumerate(equip)}
rows = []
for r in sorted(ex, key=lambda r: r["name"].lower()):
    name = str(r["name"]).strip()
    if not name: continue
    rows.append([name, [gi[g] for g in r.get("primaryMuscles", [])], [gi[g] for g in r.get("secondaryMuscles", [])], [ei[e] for e in (r.get("equipment") or [])]])
json.dump({"attribution": "Exercise data by MoveKit (https://movekit.com), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Trimmed: names, muscle groups and equipment only.",
           "count": len(rows), "groups": groups, "equipment": equip, "exercises": rows},
          open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(rows), "exercises,", len(groups), "groups,", len(equip), "kinds of equipment")
