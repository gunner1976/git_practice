"""preview.py <micro-fetusreal.glb> <out.png> [close.png]: renderings of the GLB for eyeballing (front, oblique, side, back)."""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import lowmem, render, glbread   # noqa: E402
COL = {'trunk': (205, 160, 140), 'lungs': (230, 160, 175), 'liver': (150, 75, 45), 'stomach': (215, 190, 90), 'spleen': (120, 60, 110), 'kidneys': (170, 80, 70), 'bladder': (235, 215, 110),
       'thymus': (150, 170, 215), 'gallbladder': (90, 140, 80), 'brain': (215, 195, 185), 'head': (200, 165, 150)}
nodes, _ = glbread.read(sys.argv[1])
parts = [(v, f, COL[n.rsplit('_', 1)[0]]) for n, (v, f) in nodes.items()]
ims = [render.render(parts, az=a, el=e, size=(1500, 1050))[0] for a, e in [(0, 0), (30, 15), (90, 0), (180, 0)]]
render.sheet(ims, ['front (from +z)', 'az 30 el 15', 'from the fetus\'s left (+x)', 'back'], cols=2).save(sys.argv[2])
if len(sys.argv) > 3:
    ims = []
    for age in ('22', '30', '38'):
        sub = [(v, f, COL[n.rsplit('_', 1)[0]]) for n, (v, f) in nodes.items() if n.endswith('_' + age)]
        ims += [render.render(sub, az=a, el=e, size=(700, 1000), density=10)[0] for a, e in [(0, 0), (-35, 10), (180, 0)]]
    render.sheet(ims, None, cols=3).save(sys.argv[3])
print('peak MB', lowmem.peak_mb())
