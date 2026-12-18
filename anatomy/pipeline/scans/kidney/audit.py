"""Sheets of the candidates that pass the rule of build.py, three sections each with the outline (yellow) and the tuft
(cyan), to be looked at: audit_G_*.png (corpuscles) and audit_S_*.png (small solid bodies). Those marked x are in
build.py's REJECT list.   python3 -I audit.py <work dir>   (after the outlining stage of build.py)"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import build
W = sys.argv[1]; C = os.path.join(W, 'cache'); res = json.load(open(os.path.join(C, 'cands2.json'))); T = np.load(os.path.join(C, 'tiles2.npy'), mmap_mode='r')
def cls(r):
    tf = r['tuft'] / max(1, r['inside']); c = np.array(r['c'])
    if np.any(c < build.MARGIN) or np.any(c >= build.N1 - build.MARGIN): return 'o'
    if r['D'] >= 140 and r['ratio'] <= 2.2 and tf >= 0.35 and r['support'] >= 0.6: return 'G'
    if r['D'] < 140 and tf >= 0.9 and r['core'] >= 145: return 'S'
    return 'j'
groups = {}
for k, r in enumerate(res): groups.setdefault(cls(r), []).append((k, r))
print({k: len(v) for k, v in groups.items()})
for g in 'GS':
    v = groups.get(g, [])
    for s in range(0, len(v), 12):
        vv = v[s:s + 12]; rows = []
        for i in range(0, len(vv), 2):
            row = [np.array(T[k]) for k, r in vv[i:i + 2]]
            if len(row) < 2: row.append(np.zeros_like(row[0]))
            rows.append(np.hstack(row))
        im = Image.fromarray(np.vstack(rows)); d = ImageDraw.Draw(im)
        for i, (k, r) in enumerate(vv): d.text(((i % 2) * 459 + 3, (i // 2) * 153 + 1), f"#{r['n']}{' x' if r['start'] in build.REJECT else ''}  D{r['D']:.0f}", fill=(255, 60, 60), font=ImageFont.load_default(size=20))
        im.save(os.path.join(W, f'audit_{g}_{s // 12}.png'))
