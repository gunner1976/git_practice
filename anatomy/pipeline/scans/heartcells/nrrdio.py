"""Reads a gzip NRRD volume (as written by ITK) one z-section at a time, so that nothing larger than a section and the
array being filled sits in memory."""
import gzip
import numpy as np

TYPES = {'unsigned int': '<u4', 'unsigned short': '<u2', 'unsigned char': 'u1', 'uint32': '<u4', 'uint16': '<u2', 'uint8': 'u1'}


def header(fh):
    h, n = {}, 0
    while True:
        line = fh.readline(); n += len(line)
        if line in (b'\n', b'\r\n', b''): break
        s = line.decode('latin-1').strip()
        if ':' in s and not s.startswith('#'): k, v = s.split(':', 1); h[k.strip()] = v.strip().lstrip('=')
    h['_offset'] = n
    return h


def sections(fh):
    """fh: a binary file object at the start of the NRRD. Yields (header, k, section [y, x])."""
    h = header(fh)
    if h.get('encoding') != 'gzip' or h.get('endian', 'little') != 'little' or h.get('dimension') != '3': raise ValueError(repr(h))
    dt = np.dtype(TYPES[h['type']]); nx, ny, nz = (int(v) for v in h['sizes'].split())
    with gzip.GzipFile(fileobj=fh) as gz:
        for k in range(nz):
            buf = gz.read(nx * ny * dt.itemsize)
            if len(buf) != nx * ny * dt.itemsize: raise ValueError('short read at section %d' % k)
            yield h, k, np.frombuffer(buf, dt).reshape(ny, nx)
