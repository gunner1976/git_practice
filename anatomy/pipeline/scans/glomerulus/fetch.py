"""Download exactly what build.py reads (chunks are kept under <dl>/zarr/<bucket key>). Usage: fetch.py <dl>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import zarrs3
from build import DS, EM, ZCUT, WIN, BOX8
dl = sys.argv[1]
a = zarrs3.read(dl, EM + 's3'); print('32 nm, whole volume', a.shape)                                   # 455 chunks, 106 MB
m = 12; a = zarrs3.read(dl, EM + 's2', (WIN[:, 0] - m).clip(0) * 2, (WIN[:, 1] + m) * 2); print('16 nm, window', a.shape)
a = zarrs3.read(dl, EM + 's1', BOX8[:, 0] * 4, BOX8[:, 1] * 4); print('8 nm, box', a.shape)
a = zarrs3.read(dl, DS + 'labels/groundtruth/crop421/nuc/s0'); print('nuclei drawn by annotators, 16 nm', a.shape)
