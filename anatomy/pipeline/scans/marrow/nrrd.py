"""Reads the authors' filtered volumes (NRRD, gzip, unsigned char, 3500 x 3500 x 140 voxels of 0.28 x 0.28 x 1 um)
one section at a time, so that the 1.7 GB of a volume never sits in memory: each section is averaged over blocks of
fx by fx pixels, and fz sections are averaged into one."""
import gzip
import numpy as np


def header(path):
    h = {}
    with open(path, 'rb') as fh:
        n = 0
        while True:
            line = fh.readline(); n += len(line)
            if line in (b'\n', b'\r\n', b''): break
            s = line.decode('latin-1').strip()
            if ':' in s and not s.startswith('#'): k, v = s.split(':', 1); h[k.strip()] = v.strip()
    h['_offset'] = n
    return h


def slices(path):
    """Yields the sections in file order, each a uint8 array [y, x]."""
    h = header(path)
    if h.get('type') not in ('unsigned char', 'uchar', 'uint8') or h.get('encoding') != 'gzip': raise ValueError(repr(h))
    nx, ny, nz = (int(v) for v in h['sizes'].split())
    with open(path, 'rb') as fh:
        fh.seek(h['_offset'])
        with gzip.GzipFile(fileobj=fh) as gz:
            for k in range(nz):
                buf = gz.read(nx * ny)
                if len(buf) != nx * ny: raise ValueError('short read at section %d' % k)
                yield np.frombuffer(buf, np.uint8).reshape(ny, nx)


def reduced(path, fx=4, fz=1):
    """The volume averaged over fx x fx x fz voxels -> uint8 [z, y, x]."""
    h = header(path); nx, ny, nz = (int(v) for v in h['sizes'].split())
    mx, my, mz = nx // fx, ny // fx, nz // fz
    out = np.zeros((mz, my, mx), np.uint8); acc = np.zeros((my, mx), np.float32)
    for k, s in enumerate(slices(path)):
        acc += s[:my * fx, :mx * fx].reshape(my, fx, mx, fx).mean((1, 3), dtype=np.float32)
        if k % fz == fz - 1:
            if k // fz < mz: out[k // fz] = np.round(acc / fz)
            acc[:] = 0
    return out, h
