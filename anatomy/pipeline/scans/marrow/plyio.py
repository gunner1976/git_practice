"""Minimal reader for the binary little-endian PLY files written by VCGLIB/MeshLab in the Steiniger/Lobachev
spleen records: vertices x,y,z float32 (+ optional nx,ny,nz) + RGBA uchar, faces as uchar-count int32 lists."""
import numpy as np

_T = {'float': '<f4', 'float32': '<f4', 'double': '<f8', 'uchar': 'u1', 'uint8': 'u1', 'char': 'i1',
      'int': '<i4', 'int32': '<i4', 'uint': '<u4', 'short': '<i2', 'ushort': '<u2'}


def read_ply(path):
    with open(path, 'rb') as fh:
        header = b''
        while not header.endswith(b'end_header\n'):
            line = fh.readline()
            if not line:
                raise ValueError('no end_header')
            header += line
        lines = header.decode('latin-1').splitlines()
        if 'binary_little_endian' not in lines[1]:
            raise ValueError('only binary_little_endian handled: ' + lines[1])
        elements, cur = [], None
        for ln in lines:
            p = ln.split()
            if not p:
                continue
            if p[0] == 'element':
                cur = {'name': p[1], 'n': int(p[2]), 'props': []}
                elements.append(cur)
            elif p[0] == 'property':
                cur['props'].append(p[1:])
        out = {'header': lines}
        for el in elements:
            if el['name'] == 'vertex':
                dt = np.dtype([(p[-1], _T[p[0]]) for p in el['props']])
                out['vertex'] = np.fromfile(fh, dtype=dt, count=el['n'])
            elif el['name'] == 'face':
                props = el['props']
                lists = [p for p in props if p[0] == 'list']
                if len(lists) != 1:
                    raise ValueError('face props ' + repr(props))
                fields = []
                for p in props:
                    if p[0] == 'list':
                        fields.append(('n', _T[p[1]]))
                        fields.append(('idx', _T[p[2]], (3,)))
                    else:
                        fields.append((p[-1], _T[p[0]]))
                dt = np.dtype(fields)
                raw = np.fromfile(fh, dtype=dt, count=el['n'])
                if not (raw['n'] == 3).all():
                    raise ValueError('non-triangle faces present')
                out['face'] = raw['idx'].astype(np.int64)
                out['face_raw'] = raw
            else:
                raise ValueError('unhandled element ' + el['name'])
    return out
