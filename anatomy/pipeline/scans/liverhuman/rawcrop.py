"""Fetch a band of rows of one raw EM slice by HTTP range requests (the TIFFs have one LZW strip for each row), and
save a crop as an 8-bit PNG. Only for looking; no mesh is made from the raw images.
Usage: python3 -I rawcrop.py <dl> <out.png> <slice> <y0> <y1> <x0> <x1>"""
import sys, os, struct, subprocess, io
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
dl, out, sl, y0, y1, x0, x1 = sys.argv[1], sys.argv[2], int(sys.argv[3]), *map(int, sys.argv[4:8])
URL = f'https://ftp.ebi.ac.uk/empiar/world_availability/13356/data/humanliver_raw_images/humanliver_raw_{sl:03d}.tif'
def rng(a, b):
    r = subprocess.run(['curl', '-sS', '-m', '600', '--retry', '4', '--retry-all-errors', '-r', f'{a}-{b - 1}', URL], capture_output=True, check=True).stdout
    assert len(r) == b - a, (len(r), b - a); return r
head = rng(0, 8); assert head[:4] == b'II*\x00'
ifd = struct.unpack('<I', head[4:8])[0]
d = rng(ifd, ifd + 2 + 12 * 32 + 4)
n = struct.unpack('<H', d[:2])[0]; tags = {}
for i in range(n):
    tag, typ, cnt, val = struct.unpack('<HHII', d[2 + 12 * i:14 + 12 * i]); tags[tag] = (typ, cnt, val)
W, H = tags[256][2] & 0xffff, tags[257][2] & 0xffff
assert tags[259][2] & 0xffff == 5 and tags[278][2] & 0xffff == 1 and tags[258][2] & 0xffff == 16
offs = np.frombuffer(rng(tags[273][2] + 4 * y0, tags[273][2] + 4 * y1), '<u4')
cnts = np.frombuffer(rng(tags[279][2] + 4 * y0, tags[279][2] + 4 * y1), '<u4')
a, b = int(offs.min()), int((offs + cnts).max())
print('rows', y0, y1, 'bytes', b - a)
blob = rng(a, b)
m = y1 - y0
# a small TIFF of the same strips: header, strips, the two arrays, a directory
buf = io.BytesIO(); buf.write(b'II*\x00\x00\x00\x00\x00'); buf.write(blob)
po = buf.tell(); buf.write((offs - a + 8).astype('<u4').tobytes()); pc = buf.tell(); buf.write(cnts.astype('<u4').tobytes())
pi = buf.tell()
ent = [(256, 4, 1, W), (257, 4, 1, m), (258, 3, 1, 16), (259, 3, 1, 5), (262, 3, 1, 1), (273, 4, m, po), (277, 3, 1, 1), (278, 4, 1, 1), (279, 4, m, pc), (284, 3, 1, 1), (317, 3, 1, tags.get(317, (3, 1, 1))[2] & 0xffff), (339, 3, 1, 1)]
buf.write(struct.pack('<H', len(ent)))
for t in ent: buf.write(struct.pack('<HHII', *t))
buf.write(b'\x00\x00\x00\x00'); buf.seek(4); buf.write(struct.pack('<I', pi)); buf.seek(0)
im = np.asarray(Image.open(buf))[:, x0:x1]
print(im.shape, im.dtype, im.min(), im.max(), np.percentile(im, [1, 50, 99]))
lo, hi = np.percentile(im, [0.5, 99.5])
Image.fromarray((np.clip((im.astype(np.float32) - lo) / max(1, hi - lo), 0, 1) * 255).astype(np.uint8)).save(out)
np.save(out[:-4] + '.npy', im)
print('peak MB', lowmem.peak_mb())
