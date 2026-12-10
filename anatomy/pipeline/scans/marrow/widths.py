"""Two measures of how wide a vessel is, on a solid of voxels.

ball(solid, h): at every voxel, the diameter of the widest ball that fits inside the solid and covers the voxel
  (the usual 'local thickness').
coin(solid, h, T): the voxels covered by a flat disc of diameter T, in any direction, that fits inside the solid. A
  round vessel is covered where it is wider than T; so is a flat one wider than T in two directions, however thin it
  is (down to about the voxel). A narrow tube is not, whatever its length."""
import numpy as np
from scipy import ndimage
from scipy.signal import fftconvolve


def ball(solid, h, radii):
    edt = ndimage.distance_transform_edt(solid, sampling=h).astype(np.float32)
    out = np.zeros(solid.shape, np.float32)
    for r in sorted(radii):
        seeds = edt >= r
        if not seeds.any(): break
        near = ndimage.distance_transform_edt(~seeds, sampling=h) < r
        out[near & solid] = 2 * r
    return out, edt


def normals(n):
    """n directions spread evenly over half a ball."""
    k = np.arange(n) + 0.5; z = 1 - k / n; r = np.sqrt(1 - z * z); a = k * 2.399963229728653 * 2
    return np.stack([np.cos(a) * r, np.sin(a) * r, z], 1)


def disc(nrm, radius_vox, thick=0.55):
    R = int(np.ceil(radius_vox)); g = np.mgrid[-R:R + 1, -R:R + 1, -R:R + 1].reshape(3, -1).T.astype(np.float64)
    d = g @ nrm; inplane = np.linalg.norm(g - d[:, None] * nrm[None, :], axis=1)
    k = (np.abs(d) <= thick) & (inplane <= radius_vox)
    return k.reshape(2 * R + 1, 2 * R + 1, 2 * R + 1)


def coin(solid, h, T, n_dir=24):
    s = solid.astype(np.float32); out = np.zeros(solid.shape, bool)
    for nrm in normals(n_dir):
        K = disc(nrm, T / (2 * h) - 0.5).astype(np.float32); n = float(K.sum())
        er = fftconvolve(s, K, mode='same') > n - 0.5
        if not er.any(): continue
        out |= fftconvolve(er.astype(np.float32), K[::-1, ::-1, ::-1], mode='same') > 0.5
    return out & solid
