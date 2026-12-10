"""Render micro-touch.glb for checking by eye: the whole scene and each organ. Usage: preview.py <file.glb> <out dir>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, render
COL = {'meissner_lamellar': (0.80, 0.62, 0.35), 'meissner_axon_trkb': (0.85, 0.15, 0.15), 'meissner_axon_ret': (0.15, 0.40, 0.85), 'meissner_axons_small': (0.15, 0.65, 0.3),
       'hair_lanceolate': (0.85, 0.15, 0.15), 'hair_lanceolate_small': (0.15, 0.65, 0.3), 'hair_tsc': (0.80, 0.62, 0.35), 'hair_field': (0.15, 0.40, 0.85),
       'hair_adelta': (0.60, 0.25, 0.75), 'hair_ctsc': (0.45, 0.70, 0.70), 'pacinian_axon': (0.85, 0.15, 0.15)}
if __name__ == '__main__':
    parts = render.load_glb(sys.argv[1]); out = sys.argv[2]
    ims = [render.view(parts, COL, az, el, (700, 1100)) for az, el in ((0, 0), (20, -12))]
    render.sheet(ims, os.path.join(out, 'preview.png'), ['the whole file, from the front', 'from the right and a little above'], cols=2, legend=COL)
    for organ in ('meissner', 'hair', 'pacinian'):
        sub = {n: p for n, p in parts.items() if n.startswith(organ)}
        views = ((0, 0), (25, -15), (0, -80), (180, -10)) if organ != 'pacinian' else ((0, 0), (90, 0))
        size = (900, 800) if organ != 'pacinian' else (500, 1600)
        ims = [render.view(sub, COL, az, el, size) for az, el in views]
        render.sheet(ims, os.path.join(out, 'preview_%s.png' % organ), ['front', 'from the right and a little above', 'from above', 'from behind'][:len(views)] if organ != 'pacinian' else ['front', 'from the side'], cols=2, legend={n: COL[n] for n in sub})
