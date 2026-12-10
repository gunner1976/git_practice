"""preview.png from the GLB (a small software renderer, render.py). Usage: python3 -I preview.py <glb> <out.png> [<detail.png>]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, render as R
COL = dict(hepatocytes=(0.62, 0.45, 0.38), hepatocyte_a=(0.78, 0.52, 0.36), hepatocyte_b=(0.68, 0.58, 0.34), nuclei=(0.45, 0.4, 0.85), mitochondria=(0.85, 0.3, 0.2), er=(0.92, 0.8, 0.2),
           capillary=(0.8, 0.1, 0.1), endothelial_cells=(0.45, 0.62, 0.85), bile_duct_lumen=(0.35, 0.85, 0.2), cholangiocytes=(0.2, 0.5, 0.3), portal_vein=(0.5, 0.3, 0.75))
R.COLORS.update(COL)
scene = R.load_glb(sys.argv[1]); box = lambda c, h: (np.array(c, float) - h, np.array(c, float) + h); S = (1400, 1400)
allv = np.concatenate([v for v, f in scene.values()]); print('bounds', allv.min(0), allv.max(0), {k: len(f) for k, (v, f) in scene.items()})
a = scene['hepatocyte_a'][0]; b = scene['hepatocyte_b'][0]; ab = np.concatenate([a, b]); c = (ab.min(0) + ab.max(0)) / 2; h = (ab.max(0) - ab.min(0)) / 2 + 3
views = [('front (+Z): the plane of slice 400', R.render(scene, 0, 0, size=S)),
         ('oblique from the right and above', R.render(scene, 30, 30, size=S)),
         ('the two opened cells', R.render(scene, 0, 0, size=S, bounds=box([c[0], c[1], 0], np.array([h[0], h[0], 60])))),
         ('the same without mitochondria and ER', R.render(scene, 0, 0, size=S, bounds=box([c[0], c[1], 0], np.array([h[0], h[0], 60])), skip=['mitochondria', 'er'])),
         ('from behind (slice 0)', R.render(scene, 180, 0, size=S)),
         ('without hepatocytes: vessels, ductule, nuclei', R.render({n: scene[n] for n in scene if not n.startswith('hepatocyte') and n not in ('mitochondria', 'er')}, 25, 30, size=S))]
R.sheet([v for _, v in views], sys.argv[2], [t for t, _ in views], cols=2, legend=COL)
if len(sys.argv) > 3:
    e = scene['er'][0]; ec = (e.min(0) + e.max(0)) / 2
    views = [('ER window', R.render(scene, 0, 0, size=S, bounds=box([ec[0], ec[1], 0], np.array([4.5, 4.5, 60])))),
             ('ER alone, oblique', R.render({'er': scene['er']}, 20, 25, size=S)),
             ('oblique close-up of the opened cells', R.render(scene, 35, 25, size=S, bounds=box([c[0] * 0.8, c[1] * 0.8, 0], np.array([h[0] * 1.2, h[0] * 1.2, 80])))),
             ('ductule, capillary and endothelial cells from the front', R.render({n: scene[n] for n in ('bile_duct_lumen', 'cholangiocytes', 'capillary', 'endothelial_cells', 'portal_vein')}, 0, 0, size=S))]
    R.sheet([v for _, v in views], sys.argv[3], [t for t, _ in views], cols=2, legend=COL)
print('peak MB', lowmem.peak_mb())
