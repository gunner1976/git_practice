"""Draws micro-marrowreal.glb (read back from the file itself) so that the meshes can be looked at: everything from
the front (+z) and obliquely, the vessels alone, the fat and bone alone, and the block from behind. Uses splat.py.

usage: python3 -I preview.py <micro-marrowreal.glb> <out.png>"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
import trimesh
import splat
from PIL import Image, ImageDraw

COL = {'sinuses_wide': (90, 80, 170), 'capillaries_narrow': (200, 60, 50), 'fat_cells_back': (215, 190, 110), 'bone_trabecula': (150, 150, 140)}


def main():
    scene = trimesh.load(sys.argv[1], process=False); meshes = {}
    for node in scene.graph.nodes_geometry:
        T, g = scene.graph[node]; m = scene.geometry[g]
        meshes[node] = (np.asarray(trimesh.transform_points(m.vertices, T), np.float32), np.asarray(m.faces))
    print({k: len(f) for k, (v, f) in meshes.items()}, 'total', sum(len(f) for v, f in meshes.values()))
    allv = np.concatenate([v for v, f in meshes.values()]); print('box', allv.min(0).round(1), allv.max(0).round(1))
    rng = np.random.default_rng(1); S = 1000
    pts = {k: splat.sample(v, f, 14.0, rng, col=COL.get(k, (120, 120, 120))) for k, (v, f) in meshes.items()}
    lo = np.array([-290, -290]); hi = np.array([290, 290])
    def panel(names, yaw, pitch, title):
        img, span = splat.render([pts[n] for n in names], size=S, yaw=yaw, pitch=pitch, lo=lo, hi=hi, fog=0.25)
        im = Image.fromarray(img); ImageDraw.Draw(im).text((10, 8), f'{title}  (frame {span:.0f} um)', fill=(0, 0, 0)); return np.asarray(im)
    ves = ['sinuses_wide', 'capillaries_narrow']; rest = ['fat_cells_back', 'bone_trabecula']; al = list(meshes)
    rows = [[panel(al, 0, 0, 'all, front (+z)'), panel(al, 35, 20, 'all, oblique'), panel(al, 180, 0, 'all, from behind')],
            [panel(ves, 0, 0, 'vessels, front'), panel(ves, 35, 20, 'vessels, oblique'), panel(rest, 35, 20, 'fat (back) and bone, oblique')]]
    Image.fromarray(np.concatenate([np.concatenate(r, 1) for r in rows], 0)).save(sys.argv[2]); print('peak MB', round(lowmem.peak_mb()))


main()
