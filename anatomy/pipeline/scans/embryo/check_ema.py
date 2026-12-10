"""Which painted structure is each STL of Surfaces.zip really? For every STL: triangle count, and the label found just
inside its surface in the label volume of the same item (majority over all triangles). Writes a markdown table.
STL coordinate conventions found (and confirmed by the majority fractions):
  EMA10: voxel index + (141, 100, 0), unit = 2 um voxel        EMA24: x, y in 4 um voxels + (105, 50), z = slice * 7/4
  EMA27: micrometres, x + 240, y + 204."""
import sys, os, re; sys.path.insert(0, '/tmp/claude-0/-home-user-git-practice/dbad85e5-b8e8-571a-8a48-531bbb2b7f3f/scratchpad/scan_embryo/code')
import numpy as np, nii
from list_stl import read_stl
dl, out = sys.argv[1], sys.argv[2]
conv = {'ema10': lambda p: p - [141, 100, 0], 'ema24': lambda p: (p - [105, 50, 0]) * [1, 1, 4 / 7], 'ema27': lambda p: (p - [240, 204, 0]) / [4, 4, 7]}
unit = {'ema10': 'voxels of 2 um', 'ema24': 'units of 4 um (z resampled from 7 um sections)', 'ema27': 'um'}
um = {'ema10': 2.0, 'ema24': 4.0, 'ema27': 1.0}
o = open(out, 'w')
for e in ('ema10', 'ema24', 'ema27'):
    a, h = nii.read(f'{dl}/{e}_anatomy.nii'); lab = nii.labels(f'{dl}/{e}_anatomy.txt'); pd = np.array(h['pixdim'])
    code2idx = {re.match(r'EMAPA:(\d+)', v).group(1): k for k, v in lab.items() if k}
    counts = np.bincount(a.ravel(), minlength=max(lab) + 1)
    o.write(f'\n### {e.upper()} Surfaces.zip (STL coordinates in {unit[e]})\n\n| STL file | triangles | size in um (x, y, z) | label found inside the surface (share of triangles) | name agrees? |\n|---|---|---|---|---|\n')
    seen = set(); bad = []
    for fn in sorted(os.listdir(f'{dl}/{e}_surfaces')):
        t = read_stl(f'{dl}/{e}_surfaces/{fn}'); c = t.mean(1)
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        size = (t.reshape(-1, 3).max(0) - t.reshape(-1, 3).min(0)) * um[e]
        best = None
        for sign in (-1, 1):                                    # inward is -normal if the STL is outward-facing; try both
            q = conv[e](c + sign * n * (1.2 if e != 'ema27' else 5.0))
            i = np.clip(np.round(q).astype(int), 0, np.array(a.shape) - 1); l = a[i[:, 0], i[:, 1], i[:, 2]]
            bc = np.bincount(l[l > 0], minlength=max(lab) + 1)
            if bc.sum() and (best is None or bc.max() / len(l) > best[1]): best = (int(bc.argmax()), bc.max() / len(l))
        m = re.match(r'EMAPA(\d+)_', fn); mine = code2idx.get(m.group(1)) if m else None
        if fn == 'reference.stl': verdict = 'whole specimen (grey-level reference), not a label'
        elif mine is None: verdict = 'no such label in the label file'
        elif best and best[0] == mine: verdict = 'yes'; seen.add(mine)
        else: verdict = '**NO**'; bad.append(fn)
        o.write('| %s | %d | %d x %d x %d | %s (%.0f%%) | %s |\n' % (fn, len(t), size[0], size[1], size[2], lab[best[0]] if best else '-', 100 * best[1] if best else 0, verdict))
    missing = [lab[k] for k in sorted(lab) if k and k not in seen and counts[k] > 0]
    o.write(f'\nLabels of the volume with no correctly named STL: ' + '; '.join(missing) + '\n')
    print(e, 'STLs', len(os.listdir(f'{dl}/{e}_surfaces')), 'misnamed', bad, '| labels without a matching STL', len(missing))
