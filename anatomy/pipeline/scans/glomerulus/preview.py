"""Render the parts of micro-glomerulus.glb from several sides. Usage: preview.py <glb> <out.png> [detail.png]"""
import sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render as rd
parts = rd.load_glb(sys.argv[1])
rd.COLORS.update(podocytes=(0.80, 0.66, 0.36), foot_processes=(0.93, 0.82, 0.50), capillary_lining=(0.80, 0.22, 0.18), cut_faces=(0.46, 0.36, 0.38), nucleus=(0.38, 0.40, 0.78))
views = [('front (the urinary space faces you)', 0, -12), ('from the front left: the large capillary cut across', -55, -15), ('from the front right: the cut through the nucleus', 55, -15), ('from above', 0, -65), ('back: the limit of the imaged block', 180, -12), ('right end, square on: the cut through the nucleus', 90, 0)]
ims = [rd.render(parts, az, el, size=(1000, 900)) for _, az, el in views]
rd.sheet(ims, sys.argv[2], [v[0] for v in views], cols=3, legend={k: rd.COLORS[k] for k in parts})
if len(sys.argv) > 3:
    v, t = parts['foot_processes']; lo, hi = v.min(0) - 1.0, v.max(0) + 1.0
    sel = {k: (pv, pt[((pv[pt].mean(1) > lo) & (pv[pt].mean(1) < hi)).all(1)]) for k, (pv, pt) in parts.items()}
    sel = {k: (pv[np.unique(pt)], np.searchsorted(np.unique(pt), pt)) for k, (pv, pt) in sel.items() if len(pt)}
    ims = [rd.render(sel, az, el, size=(1100, 1000)) for az, el in ((0, 0), (30, -25))]
    rd.sheet(ims, sys.argv[3], ['the window of full detail, with 1 um of its surroundings: front', 'oblique'], cols=2)
