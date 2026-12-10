"""Pictures of micro-whitecells.glb to check it by eye. Usage: python3 -I preview.py <glb> <out.png> [<detail.png>]
Uses the small software renderer of pipeline/scans/openorganelle (render.py, copied beside this file)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, render as R

COL = dict(membrane=(0.80, 0.72, 0.60), nucleus=(0.42, 0.45, 0.85), mito=(0.88, 0.22, 0.18), er=(0.95, 0.78, 0.20), golgi=(0.15, 0.65, 0.25), endosomes=(0.10, 0.75, 0.80),
           lysosomes=(0.55, 0.33, 0.10), lipid_droplets=(1.0, 0.60, 0.75), granules=(0.35, 0.15, 0.05), cell=(0.62, 0.66, 0.72))


def box(parts, key, pad=0.5):
    v = np.concatenate([p[0] for n, p in parts.items() if n.startswith(key) or (key == 'ctl' and n == 'target_cell')]); return v.min(0) - pad, v.max(0) + pad


if __name__ == '__main__':
    parts = R.load_glb(sys.argv[1])
    for n in parts: R.COLORS[n] = COL[n.split('_', 1)[1]]
    lo, hi = np.concatenate([v for v, f in parts.values()]).min(0), np.concatenate([v for v, f in parts.values()]).max(0)
    mem = [n for n in parts if n.endswith('membrane')]; er = [n for n in parts if n.endswith('_er')]
    ims = [R.render(parts, 0, 0, size=(1500, 1000)), R.render(parts, 0, 0, size=(1500, 1000), skip=er),
           R.render(parts, 20, 25, size=(1500, 1000)), R.render(parts, 0, 0, size=(1500, 1000), skip=er + mem + ['target_cell']),
           R.render(parts, 180, 0, size=(1500, 1000)), R.render(parts, 0, 80, size=(1500, 500))]
    R.sheet(ims, sys.argv[2], ['from +z (above the coverslip): everything', 'the same without the endoplasmic reticulum', 'oblique', 'without membranes, ER and the cancer cell',
                               'from behind (-z): the undersides', 'from the side (edge on)'], cols=2, legend={k: c for k, c in COL.items()})
    if len(sys.argv) > 3:
        ims, tt = [], []
        for key in ('jurkat', 'macrophage', 'ctl'):
            a, b = box(parts, key); sub = {n: p for n, p in parts.items() if n.startswith(key) or (key == 'ctl' and n == 'target_cell')}
            ims.append(R.render(sub, 0, 0, size=(1300, 1000), bounds=(a, b))); tt.append(key + ': from above')
            ims.append(R.render(sub, 0, 0, size=(1300, 1000), bounds=(a, b), skip=[n for n in sub if n.endswith('_er')])); tt.append(key + ': without the ER')
        R.sheet(ims, sys.argv[3], tt, cols=2, legend={k: c for k, c in COL.items()})
