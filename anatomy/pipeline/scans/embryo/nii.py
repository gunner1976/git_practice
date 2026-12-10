"""Minimal NIfTI-1 reader (single .nii file, uncompressed): returns the array (x, y, z order) and the header fields used."""
import numpy as np, struct
DT = {2: 'u1', 4: 'i2', 8: 'i4', 16: 'f4', 64: 'f8', 256: 'i1', 512: 'u2', 768: 'u4'}
def read(path):
    b = open(path, 'rb').read()
    end = '<' if struct.unpack('<i', b[:4])[0] == 348 else '>'
    dim = struct.unpack(end + '8h', b[40:56]); datatype, bitpix = struct.unpack(end + '2h', b[70:74])
    pixdim = struct.unpack(end + '8f', b[76:108]); vox_offset = int(struct.unpack(end + 'f', b[108:112])[0])
    xyzt = b[123]; qform, sform = struct.unpack(end + '2h', b[252:256])
    srow = np.array(struct.unpack(end + '12f', b[280:328])).reshape(3, 4)
    quat = struct.unpack(end + '6f', b[256:280])
    n = dim[1] * dim[2] * dim[3]
    a = np.frombuffer(b, dtype=end + DT[datatype], count=n, offset=vox_offset).reshape(dim[1:4], order='F')
    return a, dict(dim=dim[1:4], pixdim=pixdim[1:4], datatype=datatype, xyzt_units=xyzt, qform=qform, sform=sform, srow=srow, quat=quat,
                   descrip=b[148:228].split(b'\0')[0].decode('latin1'), magic=b[344:348])
def labels(path):
    """ITK-SNAP label file -> {index: name}."""
    import re
    out = {}
    for line in open(path, encoding='utf8', errors='replace'):
        m = re.match(r'\s*(\d+)\s+\d+\s+\d+\s+\d+\s+\S+\s+\d\s+\d\s+"(.*)"', line)
        if m: out[int(m.group(1))] = m.group(2)
    return out
if __name__ == '__main__':
    import sys
    for p in sys.argv[1:]:
        a, h = read(p); print(p); print('  ', {k: (v.tolist() if hasattr(v, 'tolist') else v) for k, v in h.items()})
        u, c = np.unique(a, return_counts=True); print('   values', len(u), 'max', u.max())
