"""micro-embryo8.glb: six real human embryos, Carnegie stages 12, 14, 16, 18, 20 and 23, side by side.

Data: NIH 3D entries 3DPX-016955 / 016954 / 016953 / 016952 / 016951 / 016950, "Carnegie Human Embryo Stage NN"
(created by NIH 3D user kbrowne, 2022; "Licensing: CC-BY" on each entry page). Each is one closed surface, the outside
of the embryo, "generated based on segmentation of the stage NN embryo from the Carnegie Collection of Embryology".
The STL output file of each entry is used (fetch.sh has the ids).

What is done:
  * weld (round to 1e-4 file units and unique), rotate rigidly so the head is up (+y), the embryo faces -x and its left
    side faces +z (never mirrored);
  * SCALE. The files are not in a common real unit (stages 12, 14, 16 are all about 259 units tall, stage 20 is 183,
    stages 18 and 23 are 11.5 and 25.4), so each mesh is scaled uniformly until its greatest length, measured on the
    mesh in the midsagittal profile without limbs or cord, equals the greatest length after fixation that the Virtual
    Human Embryo page linked from the NIH 3D entry gives for the specimen of that stage (GL_MM below);
  * quadric decimation to the triangle budget; placed in a row along x, youngest at -x, feet on a common baseline,
    3 mm apart, the row centred on the origin. Unit: millimetres.
Usage: build_embryo8.py <dl/nih dir> <out.glb> <measurements.json> [debug.png]
"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules')
import numpy as np
from scipy.spatial import ConvexHull
from list_stl import read_stl
from meshing import weld, decimate

A = np.array([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], float)        # files with the profile towards z: half turn about y
B = np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0]], float)         # files facing +z: quarter turn about y
#        stage: (rotation, greatest length of the specimen in mm (VHE page), Carnegie no. (VHE page), triangles)
STAGES = {12: (A, 3.9, 8943, 30000), 14: (A, 6.7, 6502, 26000), 16: (A, 10.5, 6517, 22000),
          18: (B, 14.0, 4430, 22000), 20: (B, 20.0, 462, 24000), 23: (B, 31.0, 9226, 24000)}
GAP_MM = 3.0

def _low_ventral(fy, fx):
    """Mask of the lower `fy` of the height that lies in the ventral `fx` of the depth (legs, feet and cord stump of the
    older embryos, which reach the midline strip and must not end the crown-rump line)."""
    def m(v):
        lo, size = v.min(0), np.ptp(v, axis=0)
        return (v[:, 1] < lo[1] + fy * size[1]) & (v[:, 0] < lo[0] + fx * size[0])
    return m
EXCLUDE = {20: _low_ventral(0.30, 0.45), 23: _low_ventral(0.30, 0.38)}

def greatest_length(v, exclude=None):
    """Longest straight line between two points of the midline strip of the surface (|z| under 6 % of the height, so
    the limbs, which lie to the sides, do not count). `exclude(v)` masks out the cord stump or limbs that reach the
    midline. Returns the length and its two end points."""
    h = np.ptp(v[:, 1]); m = np.abs(v[:, 2] - np.median(v[:, 2])) < 0.06 * h
    if exclude is not None: m &= ~exclude(v)
    p = v[m]; hull = p[ConvexHull(p[:, :2]).vertices]
    d = np.linalg.norm(hull[:, None, :2] - hull[None, :, :2], axis=2); i, j = np.unravel_index(d.argmax(), d.shape)
    a, b = (hull[i], hull[j]) if hull[i][1] > hull[j][1] else (hull[j], hull[i])
    return float(d[i, j]), a, b

def load(path, R):
    v, f = weld(read_stl(path)); v = v @ R.T
    c = (v.min(0) + v.max(0)) / 2; return v - c, f

def main(dl, out_glb, out_json, debug=None, exclude=None):
    exclude = exclude or EXCLUDE
    M = {'stages': {}}; meshes = {}; x = 0.0; dbg = []
    for st, (R, gl_mm, cno, tris) in STAGES.items():
        v, f = load(f'{dl}/cs{st}.stl', R); raw_tris = len(f); raw_size = np.ptp(v, axis=0)
        gl, pa, pb = greatest_length(v, exclude.get(st)); s = gl_mm / gl
        v2, f2 = decimate(v * s, f, tris); v2 = v2.astype(np.float64)
        import trimesh
        tm = trimesh.Trimesh(v * s, f, process=False)
        lo, hi = v2.min(0), v2.max(0); shift = np.array([x - lo[0], -lo[1], -(lo[2] + hi[2]) / 2])
        meshes[f'cs{st}'] = (v2 + shift, f2); x += hi[0] - lo[0] + GAP_MM
        M['stages'][f'cs{st}'] = dict(file=f'cs{st}.stl', file_triangles=raw_tris, file_size_units_xyz_after_rotation=[float(t) for t in raw_size],
            greatest_length_in_file_units=gl, specimen_greatest_length_mm=gl_mm, carnegie_no_on_linked_VHE_page=cno, scale_applied=s,
            size_mm_x_y_z=[float(t) for t in (hi - lo)], height_mm=float(hi[1] - lo[1]), max_caliper_any_direction_mm=float(max_caliper(v * s)),
            volume_mm3=float(tm.volume), surface_mm2=float(tm.area), watertight=bool(tm.is_watertight),
            gl_endpoints_local_mm=[(pa * s).round(3).tolist(), (pb * s).round(3).tolist()], triangles=int(len(f2)))
        dbg.append((v * s, f, pa * s, pb * s, st))
    total = x - GAP_MM; H = max(v[:, 1].max() for v, f in meshes.values())
    for n in meshes:
        v, f = meshes[n]; v = v - [total / 2, H / 2, 0]; meshes[n] = (v.astype(np.float32), f.astype(np.uint32))
        M['stages'][n]['node_min_mm'] = v.min(0).round(3).tolist(); M['stages'][n]['node_max_mm'] = v.max(0).round(3).tolist()
    M['total_triangles'] = int(sum(len(f) for v, f in meshes.values())); M['row_size_mm'] = [float(total), float(H)]
    from common import save
    save(out_glb, meshes); json.dump(M, open(out_json, 'w'), indent=1)
    if debug:
        from render import render, sheet
        from PIL import ImageDraw
        ims = []
        for v, f, pa, pb, st in dbg:
            im, (lo, sc) = render([(v, f, (225, 170, 150))], az=0, el=0, size=(700, 800)); d = ImageDraw.Draw(im)
            W_, H_ = im.size; hi = v.max(0); lo2 = v.min(0); ox = (W_ - sc * (hi[0] - lo2[0])) / 2; oy = (H_ - sc * (hi[1] - lo2[1])) / 2
            P = lambda p: ((p[0] - lo2[0]) * sc + ox, H_ - 1 - ((p[1] - lo2[1]) * sc + oy))
            d.line([P(pa), P(pb)], fill=(0, 90, 255), width=3); d.text((8, 8), 'CS%d' % st, fill=(0, 0, 0)); ims.append(im)
        sheet(ims, cols=6).save(debug)
    return M

def max_caliper(v):
    h = v[ConvexHull(v).vertices]; return np.linalg.norm(h[:, None] - h[None], axis=2).max()

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else None)
