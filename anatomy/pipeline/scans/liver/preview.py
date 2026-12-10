"""preview.png from the GLB (a small software renderer, render.py). Usage: python3 -I preview.py <glb> <out.png>"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, render as R
COL = dict(hepatocyte_a=(0.75, 0.5, 0.36), hepatocyte_b=(0.66, 0.56, 0.34), hepatocytes_whole=(0.62, 0.45, 0.42), nuclei=(0.45, 0.4, 0.85), mitochondria=(0.85, 0.3, 0.2), er=(0.92, 0.8, 0.2),
           sinusoid=(0.8, 0.1, 0.1), sinusoid_wall=(0.55, 0.68, 0.85), lining_nuclei=(0.25, 0.2, 0.55), canaliculi=(0.25, 0.75, 0.25))
R.COLORS.update(COL)
scene = R.load_glb(sys.argv[1]); box = lambda c, h: (np.array(c, float) - h, np.array(c, float) + h); S = (1500, 980)
views = [('front (+Z): the cut face', R.render(scene, 0, 0, size=S)),
         ('oblique from the right and above', R.render(scene, 35, 25, size=S)),
         ('front without mitochondria and ER', R.render(scene, 0, 0, size=S, skip=['mitochondria', 'er'])),
         ('from behind', R.render(scene, 180, 15, size=S)),
         ('close-up of cell A: nuclei, mitochondria, ER window', R.render(scene, 0, 0, size=S, bounds=box([-6, -4, 0], np.array([15.0, 9.8, 60])))),
         ('sinusoids, their wall, canaliculi and nuclei only', R.render({n: scene[n] for n in ('sinusoid', 'sinusoid_wall', 'canaliculi', 'nuclei', 'lining_nuclei')}, 20, 25, size=S))]
R.sheet([v for _, v in views], sys.argv[2], [t for t, _ in views], cols=2, legend=COL)
if len(sys.argv) > 3:
    views = [('ER window', R.render(scene, 0, 0, size=S, bounds=box([-6.5, -9.5, 0], np.array([4.6, 3.0, 60])))),
             ('canaliculi with the opened cells', R.render({n: scene[n] for n in ('canaliculi', 'hepatocyte_a', 'hepatocyte_b', 'nuclei')}, 25, 30, size=S)),
             ('cut face, sinusoid top: lumen, wall, lining nuclei', R.render(scene, 0, 0, size=S, bounds=box([0, 14, 0], np.array([20.0, 13.0, 60])), skip=['mitochondria'])),
             ('from above', R.render(scene, 0, 80, size=S))]
    R.sheet([v for _, v in views], sys.argv[3], [t for t, _ in views], cols=2, legend=COL)
