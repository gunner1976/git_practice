"""One mask class -> small occupancy volumes, several at once so that each PNG is decoded only once.
Every downloaded slice (20000 x 20000 pixels, 0 or 255) is averaged over f x f pixel blocks (0..255 = share of the block
that is marked), over the whole slice or inside a crop.
Usage: python3 -I reduce2.py <dl> <out dir> <class> <spec> [<spec> ...]      spec = f  or  f:y0:y1:x0:x1  (full-resolution pixels)
Writes <out dir>/<class>_f<f>[_y0_y1_x0_x1].npy (z, y, x; uint8) and .json (slice numbers, crop)."""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
dl, out, cls = sys.argv[1], sys.argv[2], sys.argv[3]
files = sorted(p for p in os.listdir(f'{dl}/masks/{cls}') if p.endswith('.png')); zs = [int(p[:3]) for p in files]
specs = []
for s in sys.argv[4:]:
    q = list(map(int, s.split(':'))); f = q[0]; crop = q[1:] if len(q) == 5 else [0, 20000, 0, 20000]
    y0, y1, x0, x1 = crop; assert (y1 - y0) % f == 0 and (x1 - x0) % f == 0
    name = f'{out}/{cls}_f{f}' + ('' if len(q) == 1 else '_' + '_'.join(map(str, crop)))
    specs.append((f, crop, name, np.lib.format.open_memmap(name + '.npy', 'w+', np.uint8, (len(files), (y1 - y0) // f, (x1 - x0) // f))))
for k, p in enumerate(files):
    a = np.asarray(Image.open(f'{dl}/masks/{cls}/{p}')); assert a.shape == (20000, 20000) and a.dtype == np.uint8
    for f, (y0, y1, x0, x1), name, vol in specs:
        band = max(f, (1600 // f) * f); nx = (x1 - x0) // f
        for r in range(y0, y1, band):
            b = (a[r:min(r + band, y1), x0:x1] > 127).view(np.uint8)
            s = b.reshape(b.shape[0] // f, f, nx, f).sum(axis=(1, 3), dtype=np.uint32)
            vol[k, (r - y0) // f:(r - y0) // f + s.shape[0]] = np.minimum(255, (s * 255 + f * f // 2) // (f * f)).astype(np.uint8)
    del a
    if k % 50 == 0: print(cls, k, len(files), 'peak MB %.0f' % lowmem.peak_mb(), flush=True)
for f, crop, name, vol in specs:
    vol.flush(); json.dump({'class': cls, 'f': f, 'slices': zs, 'crop_yx': crop, 'pixel_nm': 8, 'slice_nm': 50}, open(name + '.json', 'w'))
print(cls, 'done', 'peak MB %.0f' % lowmem.peak_mb())
