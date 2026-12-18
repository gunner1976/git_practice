"""Which slices of the authors' annotation stack hold labels: reads the 16 rows of each slice that fetch.sh took
(one HTTP multi-range answer per slice) and writes the slice numbers that hold any value but 0.
  labscan.py <labscan-dir> <list.txt>"""
import sys, os, re, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
hits = []
for f in sorted(glob.glob(os.path.join(sys.argv[1], '*.bin'))):
    b = open(f, 'rb').read(); m = re.match(rb'\r?\n?--(\S+)', b)
    if not m: continue
    if any(np.frombuffer(p.split(b'\r\n\r\n', 1)[1][:1510], np.uint8).any() for p in b.split(b'--' + m.group(1))[1:-1]): hits.append(os.path.basename(f)[:4])
open(sys.argv[2], 'w').write('\n'.join(hits) + '\n'); print(len(hits), 'slices with labels:', ' '.join(hits))
