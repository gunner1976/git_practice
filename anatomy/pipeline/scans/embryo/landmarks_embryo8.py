"""Label anchor points for micro-embryo8.glb. Each was picked BY EYE on the left-side view as a fraction of the node's
bounding box (x across, y up; see grid_embryo8.py) and is dropped onto the surface facing +z. Positions are good to
a few percent of the embryo's height; they are pointers for labels, not measurements.
Usage: landmarks_embryo8.py <glb> <out.json>"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, glbread
PICK = {
 'cs12': {'head': (0.33, 0.90), 'otic_pit': (0.81, 0.87), 'pharyngeal_arches': (0.55, 0.76), 'heart_bulge': (0.33, 0.63), 'somites': (0.85, 0.40),
          'cut_membranes_at_open_belly': (0.45, 0.42), 'tail_bud': (0.15, 0.17)},
 'cs14': {'head': (0.15, 0.80), 'pharyngeal_arches': (0.45, 0.74), 'heart_bulge': (0.52, 0.62), 'upper_limb_bud': (0.72, 0.52), 'lower_limb_bud': (0.35, 0.20),
          'somites': (0.80, 0.25), 'umbilical_cord_stump': (0.07, 0.56), 'tail': (0.17, 0.40)},
 'cs16': {'head': (0.25, 0.80), 'eye': (0.34, 0.64), 'hand_plate': (0.76, 0.45), 'foot_plate': (0.45, 0.14), 'tail': (0.22, 0.24),
          'umbilical_cord_stump': (0.18, 0.38), 'heart_and_liver_bulge': (0.55, 0.45)},
 'cs18': {'head': (0.50, 0.85), 'eye': (0.50, 0.57), 'ear': (0.70, 0.60), 'hand_with_finger_rays': (0.57, 0.43), 'foot_plate': (0.45, 0.10),
          'umbilical_cord_stump': (0.08, 0.27), 'heart_and_liver_bulge': (0.55, 0.33)},
 'cs20': {'head': (0.50, 0.85), 'eye': (0.43, 0.62), 'ear': (0.67, 0.65), 'hand': (0.36, 0.50), 'foot': (0.25, 0.07), 'umbilical_cord_stump': (0.10, 0.30)},
 'cs23': {'head': (0.50, 0.85), 'eye': (0.37, 0.64), 'ear': (0.64, 0.67), 'nose_and_mouth': (0.30, 0.60), 'hand': (0.33, 0.53), 'foot': (0.08, 0.06), 'umbilical_cord_stump': (0.28, 0.20)}}
M, _ = glbread.read(sys.argv[1]); out = {}
for n, picks in PICK.items():
    v, f = M[n]; lo, hi = v.min(0), v.max(0); r = 0.02 * (hi[1] - lo[1]); out[n] = {}
    for name, (fx, fy) in picks.items():
        x, y = lo[0] + fx * (hi[0] - lo[0]), lo[1] + fy * (hi[1] - lo[1])
        near = np.hypot(v[:, 0] - x, v[:, 1] - y) < r
        if not near.any(): near = np.hypot(v[:, 0] - x, v[:, 1] - y) < 3 * r
        out[n][name] = [round(float(x), 3), round(float(y), 3), round(float(v[near, 2].max()), 3)]
json.dump(out, open(sys.argv[2], 'w'), indent=1); print({n: len(p) for n, p in out.items()})
