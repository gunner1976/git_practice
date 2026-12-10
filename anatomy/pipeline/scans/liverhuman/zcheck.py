"""Two checks of the slice spacing, which the EMPIAR record does not give.
(1) The authors' annotation skeletons (Zenodo 10.5281/zenodo.17360859, SWC, micrometres, nodes every 0.05 um in z): which
    offset between their z and the slice number of the deposited masks puts most 'hepatocyte' nodes inside the hepatocyte
    mask; and whether x, y in um / 0.008 are pixel coordinates.
(2) Nuclei of hepatocytes are close to round: the height of each whole nucleus in slices against its width in pixels."""
import sys, os, json, zipfile, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
from scipy import ndimage as ndi
dl, red = sys.argv[1], sys.argv[2]
hep = np.load(f'{red}/hepatocyte_f16.npy', mmap_mode='r'); zs = np.array(json.load(open(f'{red}/hepatocyte_f16.json'))['slices'])
z = zipfile.ZipFile(f'{dl}/rec/annotated.zip'); pts = []
for i in z.infolist():
    n = i.filename.split('/')[-1].lower()
    if not n.startswith('hepatocyte'): continue
    for line in z.read(i).decode('utf8', 'replace').splitlines():
        if line.startswith('#') or not line.strip(): continue
        p = line.split(); pts.append([float(p[2]), float(p[3]), float(p[4])])
pts = np.array(pts); print('hepatocyte nodes', len(pts), pts.min(0), pts.max(0))
best = []
for swap in (False, True):
    x, y = (pts[:, 1], pts[:, 0]) if swap else (pts[:, 0], pts[:, 1])
    ix = np.clip(np.round(x / 0.128).astype(int), 0, 1249); iy = np.clip(np.round(y / 0.128).astype(int), 0, 1249)
    for dz in (0.05, 0.055):
        for off in range(-200, 201, 2):
            s = np.round(pts[:, 2] / dz).astype(int) - off
            ok = (s >= 0) & (s <= 596)
            k = np.clip(s // 2, 0, len(zs) - 1)
            hit = (hep[k[ok], iy[ok], ix[ok]] > 127).mean() if ok.sum() > 100 else 0
            best.append((hit, int(ok.sum()), swap, dz, off))
best.sort(reverse=True)
for b in best[:8]: print('share of nodes in mask %.3f  nodes in range %d  swap_xy %s  dz %.3f  offset %d' % b)
# (2) nuclei
nuc = np.load(f'{red}/nucleus_f16.npy', mmap_mode='r')
small = (np.asarray(nuc[:, ::2, ::2]) > 127)            # 256 nm in x, y; 100 nm between slices read
lab, n = ndi.label(small); obj = ndi.find_objects(lab); rows = []
for i, sl in enumerate(obj):
    m = lab[sl] == i + 1; vox = int(m.sum())
    if sl[0].start == 0 or sl[0].stop == small.shape[0]: continue
    hz = (sl[0].stop - sl[0].start) * 2               # slices
    area = m.sum(0); wxy = 2 * np.sqrt(area.sum() and (m.any(0).sum()) / np.pi) * 0.256   # um, width of the projected outline
    vol = vox * 0.256 * 0.256 * 0.1
    if vol < 150: continue
    rows.append((vol, hz, wxy, wxy / hz * 1000))
rows = np.array(rows); print('whole nuclei over 150 um3 (at 50 nm):', len(rows))
print('nm of slice spacing that would make each nucleus as high as wide: median %.1f, quartiles %.1f %.1f' % (np.median(rows[:, 3]), *np.percentile(rows[:, 3], [25, 75])))
print('peak MB', lowmem.peak_mb())
