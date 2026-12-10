"""The block cut out of jrc_hela-2 for the scene, in the dataset's own frame (nanometres; x, y, z as stored)."""
import numpy as np
S0 = np.array([4.0, 4.0, 5.24])                      # nm per voxel at s0 (x, y, z)
BLOCK_LO_NM = np.array([23500.0, 0.0, 13500.0])      # a slab: 2.1 um in x, the full 6.4 um height in y, 12 um in z
BLOCK_HI_NM = np.array([25600.0, 6400.0, 25500.0])


def scale_nm(s):  return S0 * 2 ** s                  # voxel size at pyramid level s
def offset_nm(s): return S0 * (2 ** s - 1) / 2        # centre of voxel 0 at level s (the pyramid averages 2x2x2)


def vox_range(s, lo=BLOCK_LO_NM, hi=BLOCK_HI_NM):
    """Index range at level s covering lo..hi nm."""
    sc, of = scale_nm(s), offset_nm(s)
    a = np.floor((np.asarray(lo) - of) / sc + 0.5).astype(int); b = np.floor((np.asarray(hi) - of) / sc + 0.5).astype(int)
    return np.maximum(a, 0), b
CENTRE_NM = np.array([24550.0, 3200.0, 19500.0])      # becomes the origin of the scene


def to_scene(v_nm):
    """Dataset nanometres -> scene micrometres: x_scene = z_data, y_scene = y_data (up, away from the coverslip),
    z_scene = -x_data, i.e. a quarter turn about the vertical so that the cut face at data x = 23.5 um faces +z."""
    v = np.asarray(v_nm, np.float64) - CENTRE_NM
    return (np.stack([v[:, 2], v[:, 1], -v[:, 0]], 1) / 1000.0).astype(np.float32)
