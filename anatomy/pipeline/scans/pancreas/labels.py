"""The authors' annotation against our rule. Their stack is empty except for a frame on a few slices (in slices 2720
to 3519: 2746, 3038, 3332, 3454), in which every pixel is 64 (masked background), 128 (paraffin-filled space),
192 (exocrine tissue) or 255 (islet of Langerhans). Each frame is binned to our grid (a cell is islet if at least
half of its 16 pixels are) and compared with the nearest slice of our label volume (at most 2 slices, 1.3 um, away).
  labels.py <labels-dir> <seg.npz> <first-slice> <step> [out.json]"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, scipy.ndimage as ndi
from PIL import Image
def cells(a, n=4):
    h, w = a.shape[0] // n * n, a.shape[1] // n * n
    return a[:h, :w].reshape(h // n, n, w // n, n).transpose(0, 2, 1, 3).reshape(h // n, w // n, n * n)
def compare(ldir, L, first, step):
    res = []
    for k in sorted(int(f[6:10]) for f in os.listdir(ldir) if f.startswith('slice_')):
        b = np.asarray(Image.open(os.path.join(ldir, 'slice_%04d.tif' % k))); z = int(round((k - first) / step))
        if not 0 <= z < L.shape[0]: continue
        frame = (cells(b) > 0).mean(2) >= 0.5; r = {'slice': k, 'our_slice': first + step * z, 'frame_cells': int(frame.sum())}
        for name, val, ours in (('islet', 255, 3), ('paraffin', 128, 2)):
            a = ((cells(b) == val).mean(2) >= 0.5) & frame; o = (L[z] == ours) & frame; inter = int((a & o).sum())
            r[name] = {'authors_um2': round(float(a.sum()) * 2.6 ** 2), 'ours_um2': round(float(o.sum()) * 2.6 ** 2),
                       'dice': round(2 * inter / max(1, a.sum() + o.sum()), 3), 'iou': round(inter / max(1, (a | o).sum()), 3)}
            if name == 'islet':
                la, na = ndi.label(a); lo, no = ndi.label(o)
                r['islet_profiles_authors'] = int(na); r['islet_profiles_ours'] = int(no)
                r['authors_profiles_found'] = int(sum(1 for i in range(1, na + 1) if (o & (la == i)).sum() > 0.5 * (la == i).sum()))
                r['our_profiles_not_in_authors'] = int(sum(1 for i in range(1, no + 1) if (a & (lo == i)).sum() == 0))
                r['authors_profile_diam_um'] = [round(float(np.sqrt(4 * (la == i).sum() * 2.6 ** 2 / np.pi))) for i in range(1, na + 1)]
        res.append(r)
    return res
if __name__ == '__main__':
    L = np.load(sys.argv[2])['label']; res = compare(sys.argv[1], L, int(sys.argv[3]), int(sys.argv[4]))
    for r in res: print(r)
    if len(sys.argv) > 5: json.dump(res, open(sys.argv[5], 'w'), indent=1)
