"""Fetch what build.py and measure.py read: for each mesh layer its info files and manifests, and the byte ranges of
the levels of detail used (organs.PARTS for the build; level organs.MEASURE_LOD of every segment for the measurements).
Everything is cached under <dl>/meshes/. Usage: fetch.py <dl>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ngmesh, organs
if __name__ == '__main__':
    dl = sys.argv[1]; want = set()
    for name, organ, ds, label, ids, lod, how, arg in organs.PARTS:
        for s in ids: want.add((ds, label, s, lod))
    for (ds, label), n in organs.N_SEGMENTS.items():
        for s in range(1, n + 1): want.add((ds, label, s, organs.MEASURE_LOD))
    total = 0
    for ds, label, s, lod in sorted(want):
        L = ngmesh.Layer(dl, ds, label); v, f, used = L.mesh(s, lod); total += L.lod_bytes(s)[used]
        print('%s %s %d level %d: %d triangles' % (ds, label, s, used, len(f)), flush=True)
    print('mesh data read: %.1f MB' % (total / 1e6))
