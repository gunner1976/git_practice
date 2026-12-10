"""Reads the 21 registered stained sections of one region (Zenodo 128996, R<n>.zip: RGB TIFFs of 3500 x 3500 pixels of
0.28 um) one at a time and keeps, for blocks of 4 x 4 pixels (1.12 um), the mean colour and the spread of the green
channel inside the block (times 10, capped at 255). -> [21, 875, 875, 3] uint8 and [21, 875, 875] uint8."""
import io, sys, zipfile
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None


def reduce_zip(path, f=4):
    z = zipfile.ZipFile(path); names = sorted(n for n in z.namelist() if n.lower().endswith(('.tif', '.tiff')))
    mean = None
    for k, n in enumerate(names):
        a = np.asarray(Image.open(io.BytesIO(z.read(n))).convert('RGB'))
        my, mx = a.shape[0] // f, a.shape[1] // f
        if mean is None: mean = np.zeros((len(names), my, mx, 3), np.uint8); spread = np.zeros((len(names), my, mx), np.uint8)
        b = a[:my * f, :mx * f].reshape(my, f, mx, f, 3)
        mean[k] = np.round(b.mean((1, 3), dtype=np.float32))
        spread[k] = np.minimum(np.round(b[..., 1].astype(np.float32).transpose(0, 2, 1, 3).reshape(my, mx, f * f).std(2) * 10), 255)
        del a, b
    return mean, spread, names


if __name__ == '__main__':
    import os
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import lowmem
    m, s, names = reduce_zip(sys.argv[1]); print(names[:2], names[-1], m.shape)
    np.savez_compressed(sys.argv[2], mean=m, spread=s); print('peak MB', round(lowmem.peak_mb()))
