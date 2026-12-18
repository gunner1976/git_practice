"""preview.png from the GLB (render.py, a small software renderer). preview.py <glb> <out.png>"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, render as R
COL = dict(islet_a=(0.85, 0.65, 0.15), islet_b=(0.85, 0.45, 0.1), islets_small_marked=(0.9, 0.8, 0.4), exocrine_cut=(0.7, 0.45, 0.5), clefts_cut=(0.55, 0.6, 0.7), fat_cells=(0.95, 0.9, 0.6))
R.COLORS.update(COL); scene = R.load_glb(sys.argv[1]); S = (1300, 800)
views = [('front (+Z): the cut face', R.render(scene, 0, 0, size=S)), ('oblique from the right and above', R.render(scene, 35, 25, size=S)),
         ('from the left and above', R.render(scene, -40, 30, size=S)), ('without the tissue', R.render(scene, 20, 20, size=S, skip=['exocrine_cut'])),
         ('islets and fat cells only', R.render(scene, 0, 0, size=S, skip=['exocrine_cut', 'clefts_cut'])), ('from behind', R.render(scene, 180, 15, size=S))]
R.sheet([v for _, v in views], sys.argv[2], [t for t, _ in views], cols=2, legend=COL)
