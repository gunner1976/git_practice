"""Reading the block (with a margin) from the cached N5 chunks, and the voxel->nanometre bookkeeping."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, n5
from scipy import ndimage as ndi
from blockdef import *


class Block:
    """The block at pyramid level `s`, read with `margin` extra voxels on the x and z sides so that smoothing sees past the cut."""
    def __init__(self, dl, s, margin=3, lo_nm=BLOCK_LO_NM, hi_nm=BLOCK_HI_NM):
        self.dl, self.s = dl, s; self.sc, self.of = scale_nm(s), offset_nm(s)
        self.lo_nm, self.hi_nm = np.asarray(lo_nm, float), np.asarray(hi_nm, float)
        lo, hi = vox_range(s, lo_nm, hi_nm); self.ilo, self.ihi = lo, hi
        dims = np.array(n5.attrs(dl, 'labels/mito_seg', f's{s}')['dimensions'])
        m = np.array([margin, 0, margin]); self.rlo = np.maximum(lo - m, 0); self.rhi = np.minimum(hi + m, dims)
        self.inner = tuple(slice(a - r, b - r) for a, b, r in zip(lo, hi, self.rlo))       # the block inside the read array
        self.origin = lo * self.sc + self.of                                               # nm of voxel 0 of the inner block
        self.shape = tuple(hi - lo); self.vox_um3 = self.sc.prod() / 1e9

    def read(self, name):
        return n5.read(self.dl, 'labels/' + name, f's{self.s}', self.rlo, self.rhi)

    def smooth(self, mask, sigma_nm):
        """Gaussian-blur a mask (isotropic in nm, computed with the margin) and crop to the block."""
        f = mask.astype(np.float32)
        if sigma_nm > 0: f = ndi.gaussian_filter(f, sigma_nm / self.sc, mode='nearest')
        return f[self.inner]

    def clamp(self, v):
        """Pull vertices that the capping left just outside the block back onto its faces (flat, exact cuts)."""
        return np.clip(v, self.lo_nm, self.hi_nm).astype(np.float32)
