"""List every STL in a directory: triangles, bounding box (min, size), enclosed volume. Binary STL read by hand (no trust in headers)."""
import sys, os, numpy as np
def read_stl(path):
    b = open(path, 'rb').read()
    n = int(np.frombuffer(b[80:84], '<u4')[0])
    if 84 + 50 * n != len(b):                      # ASCII STL
        import re
        v = np.array(re.findall(rb'vertex\s+(\S+)\s+(\S+)\s+(\S+)', b), dtype=np.float64).astype(np.float32)
        return v.reshape(-1, 3, 3)
    rec = np.frombuffer(b, dtype=np.dtype([('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')]), count=n, offset=84)
    return rec['v'].copy()
if __name__ == '__main__':
    for d in sys.argv[1:]:
        names = sorted(os.listdir(d)) if os.path.isdir(d) else [d]
        print('==', d)
        for nm in names:
            p = os.path.join(d, nm) if os.path.isdir(d) else nm
            if not p.lower().endswith('.stl'): print('   (not stl)', nm, os.path.getsize(p)); continue
            t = read_stl(p); lo = t.reshape(-1, 3).min(0); hi = t.reshape(-1, 3).max(0)
            vol = np.abs(np.einsum('ij,ij->i', t[:, 0], np.cross(t[:, 1], t[:, 2])).sum() / 6)
            print('  %-58s %7d tris  min %s  size %s  vol %.4g' % (os.path.basename(p), len(t), np.round(lo, 1), np.round(hi - lo, 1), vol))
