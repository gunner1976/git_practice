"""preview.png from the GLB (render.py, the small software renderer of pipeline/scans/liver).  usage: preview.py <glb> <out.png>"""
import os, sys, colorsys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, render as R
scene = R.load_glb(sys.argv[1]); cellnames = [n for n in scene if n.startswith('cell_')]
COL = {n: colorsys.hsv_to_rgb(i / len(cellnames), 0.6, 0.85) for i, n in enumerate(cellnames)}
COL.update(contacts_end=(0.1, 0.1, 0.1), contacts_side=(0.95, 0.95, 0.6), rest_cut=(0.62, 0.45, 0.42)); R.COLORS.update(COL)
S = (1300, 1300); cells = {n: scene[n] for n in cellnames}
views = [('front (+z: from the side where the stack begins)', R.render(scene, 0, 0, size=S)), ('oblique', R.render(scene, 35, 25, size=S)),
         ('the cells and their contact plates, without the rest', R.render({k: v for k, v in scene.items() if k != 'rest_cut'}, 0, 0, size=S)), ('from behind (the far face of the block)', R.render(scene, 180, 0, size=S)),
         ('contact plates alone', R.render({k: scene[k] for k in ('contacts_end', 'contacts_side')}, 0, 0, size=S)), ('cells from behind, without the rest', R.render({k: v for k, v in scene.items() if k != 'rest_cut'}, 180, 0, size=S)),
         ('the rest alone: the cut face at 34 um', R.render({'rest_cut': scene['rest_cut']}, 0, 0, size=S)), ('from below and the left', R.render(scene, -50, -35, size=S))]
R.sheet([v for _, v in views], sys.argv[2], [t for t, _ in views], cols=2, legend=COL)
