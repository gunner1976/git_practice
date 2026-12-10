"""Download everything build.py reads from s3://janelia-cosem-datasets/jrc_hela-2/jrc_hela-2.n5 (anonymous HTTPS) into <dl>/n5.

Only the chunks that are needed: the slab at pyramid level s2 for 16 classes, the slab at s1 for microtubules, centrosome,
nuclear pores and ribosomes, a 0.6 x 0.8 x 1.0 um window at s0 for ribosomes, the nucleus' bounding box at s2 for the pore
count, and the whole field at s4 (eleven classes) and s3 (plasma membrane). About 0.9 GB. Usage: python3 fetch.py <dl dir>"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, n5
from blockdef import *
from volumes import Block
from sparse import sparse_points
from build_parts import RIBO_LO_NM, RIBO_HI_NM
from build import S2_CLASSES, pore_box

dl = sys.argv[1]
B = Block(dl, 2, margin=4)
for c in S2_CLASSES: print('s2 slab', c, B.read(c).shape, flush=True)
for c in ('mt-out_seg', 'cent_seg', 'np_seg', 'ribo_seg'): print('s1 slab', c, len(sparse_points(dl, c, 1)[0]), 'labelled voxels', flush=True)
a, b = vox_range(0, RIBO_LO_NM, RIBO_HI_NM)
for c in ('ribo_seg', 'ribo_classified'): print('s0 window', c, n5.read(dl, 'labels/' + c, 's0', a - 16, b + 16).shape, flush=True)
for c in ('nucleus_seg', 'nucleolus_seg', 'chrom_seg', 'nhchrom_seg', 'np_seg', 'mito_seg', 'er_seg', 'golgi_seg', 'endo_seg', 'lyso_seg', 'ld_seg'):
    v = n5.read(dl, 'labels/' + c, 's4'); print('s4 whole field', c, v.shape, flush=True)
    if c == 'nucleus_seg':
        p = np.argwhere(v == 1); sc, of = scale_nm(4), offset_nm(4); lo, hi = p.min(0) * sc + of - sc / 2, p.max(0) * sc + of + sc / 2
print('s3 whole field pm_seg', n5.read(dl, 'labels/pm_seg', 's3').shape)
lo, hi = pore_box([float(x) for x in lo / 1e3], [float(x) for x in hi / 1e3])
print('s2 nucleus box np_seg', len(sparse_points(dl, 'np_seg', 2, lo, hi)[0]), 'labelled voxels')
