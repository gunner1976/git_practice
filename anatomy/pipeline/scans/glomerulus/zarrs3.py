"""Minimal reader for one zarr (version 2) array of the public bucket s3://janelia-cosem-datasets (anonymous HTTPS).

A zarr v2 array is a folder holding `.zarray` (shape, chunk shape, dtype, compressor) and one object per chunk,
`<iz>/<iy>/<ix>` here (dimension_separator "/", C order, axes z, y, x). The chunks of this data set are zstd-compressed
raw uint8. Every object fetched is kept under <dl>/zarr/<key> so that a rebuild needs no network. Chunks that do not
exist in the bucket are the fill value.
"""
import os, json, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import zstandard

B = 'https://janelia-cosem-datasets.s3.amazonaws.com'


def _get(key, path, tries=5):
    if os.path.exists(path): return True
    if os.path.exists(path + '.absent'): return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for _ in range(tries):
        try:
            data = urllib.request.urlopen(B + '/' + key, timeout=120).read()
            with open(path + '.part', 'wb') as f: f.write(data)
            os.replace(path + '.part', path); return True
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                open(path + '.absent', 'w').close(); return False
        except Exception:
            pass
    raise IOError('failed ' + key)


def meta(dl, key):
    """.zarray of the array at bucket key `key` (e.g. '<dataset>.zarr/recon-1/em/fibsem-uint8/s3')."""
    p = os.path.join(dl, 'zarr', key, '.zarray')
    if not _get(key + '/.zarray', p): raise IOError('no array at ' + key)
    return json.load(open(p))


def read(dl, key, lo=None, hi=None, threads=16):
    """The box [lo, hi) (z, y, x, in voxels of this level; default the whole array) as a numpy array [z, y, x]."""
    m = meta(dl, key); shape, ch = m['shape'], m['chunks']
    assert m['compressor']['id'] == 'zstd' and m['order'] == 'C' and m.get('dimension_separator') == '/', m
    dt = np.dtype(m['dtype'])
    lo = [0, 0, 0] if lo is None else [max(0, int(v)) for v in lo]
    hi = list(shape) if hi is None else [min(int(v), s) for v, s in zip(hi, shape)]
    out = np.full([h - l for l, h in zip(lo, hi)], m['fill_value'] or 0, dt)
    idx = [(i, j, k) for i in range(lo[0] // ch[0], (hi[0] - 1) // ch[0] + 1) for j in range(lo[1] // ch[1], (hi[1] - 1) // ch[1] + 1) for k in range(lo[2] // ch[2], (hi[2] - 1) // ch[2] + 1)]

    def one(c):
        p = os.path.join(dl, 'zarr', key, *map(str, c))
        if not _get(f'{key}/{c[0]}/{c[1]}/{c[2]}', p): return c, None
        a = np.frombuffer(zstandard.ZstdDecompressor().decompress(open(p, 'rb').read(), max_output_size=int(np.prod(ch)) * dt.itemsize), dt).reshape(ch)
        return c, a
    with ThreadPoolExecutor(threads) as ex:
        for c, a in ex.map(one, idx):
            if a is None: continue
            s = [c[d] * ch[d] for d in range(3)]
            a0 = [max(lo[d], s[d]) for d in range(3)]; a1 = [min(hi[d], s[d] + ch[d]) for d in range(3)]
            out[a0[0] - lo[0]:a1[0] - lo[0], a0[1] - lo[1]:a1[1] - lo[1], a0[2] - lo[2]:a1[2] - lo[2]] = a[a0[0] - s[0]:a1[0] - s[0], a0[1] - s[1]:a1[1] - s[1], a0[2] - s[2]:a1[2] - s[2]]
    return out
