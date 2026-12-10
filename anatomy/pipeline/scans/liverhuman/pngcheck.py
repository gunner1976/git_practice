"""Delete PNG files that are not complete (no IEND trailer). Usage: python3 -I pngcheck.py <dl>/masks"""
import sys, os
bad = 0
for d, _, fs in os.walk(sys.argv[1]):
    for f in fs:
        p = os.path.join(d, f)
        with open(p, 'rb') as h:
            h.seek(0, 2); n = h.tell(); ok = n > 20
            if ok: h.seek(n - 12); ok = h.read(12)[4:8] == b'IEND'
        if not ok: os.remove(p); bad += 1
print('removed', bad)
