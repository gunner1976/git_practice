"""Render a GLB of the pipeline to a PNG contact sheet. Usage: preview.py <glb> <out.png> <which: germlayers|embryo8> [extra views]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, glbread
from render import render, sheet
from PIL import Image, ImageDraw
glb, out, which = sys.argv[1:4]
M, doc = glbread.read(glb)
COL = {'ectoderm': (70, 120, 220), 'neural_tube': (70, 120, 220), 'mesoderm': (220, 70, 70), 'somites': (220, 70, 70), 'presomitic_mesoderm': (240, 160, 160), 'endoderm': (240, 200, 60), 'gut': (240, 200, 60),
       'streak': (150, 70, 200), 'primitive_streak': (150, 70, 200), 'extraembryonic': (190, 190, 180), 'ectoplacental_cone': (215, 170, 150), 'notochord': (40, 170, 90), 'heart': (170, 20, 50),
       'neural_crest': (255, 140, 0), 'body': (225, 205, 195)}
def col(n):
    for p in ('e7_', 'e85_'):
        if n.startswith(p): n = n[len(p):]
    return COL.get(n, (225, 170, 150))
def parts(names): return [(M[n][0], M[n][1], col(n)) for n in names]
names = list(M)
if which == 'germlayers':
    inner = [n for n in names if not n.endswith('body')]
    a = render(parts(inner), az=0, el=0, size=(1800, 900))[0]                      # from +z, bodies hidden
    b = render(parts(names), az=0, el=0, size=(1800, 900))[0]                      # with the body envelopes
    c = render(parts(inner), az=180, el=0, size=(1800, 900))[0]                    # from -z
    d = render(parts(inner), az=25, el=20, size=(1800, 900))[0]
    sh = sheet([a, b, c, d], ['from +z (intended view), body envelopes hidden. Left to right: E7.0 cut open, E8.5, E9.0 (mouse)', 'from +z with the body envelopes', 'from -z (back), envelopes hidden', 'oblique'], cols=2)
else:
    a = render(parts(names), az=0, el=0, size=(2400, 1000))[0]
    b = render(parts(names), az=35, el=10, size=(2400, 1000))[0]
    c = render(parts(names), az=180, el=0, size=(2400, 1000))[0]
    sh = sheet([a, b, c], ['from +z (intended view): CS12, 14, 16, 18, 20, 23, true relative size', 'oblique from front-left', 'from -z (right sides)'], cols=1)
sh.save(out); print(out, sh.size, {n: len(M[n][1]) for n in names})
