"""The geometry of the scene: where the block lies in jrc_mus-liver and how data coordinates become scene coordinates.

Data coordinates are micrometres along the data set's own x, y, z (voxel i of a level with spacing s nm and offset o nm
has its centre at (o + s * i) / 1000). The scene frame is turned so that the CUT PLANE is the plane Z = 0: the plane
through the centres of three nuclei, the two of hepatocyte A (two nuclei) and the one of its neighbour B (one nucleus).
Everything with Z > 0 (towards the viewer) is cut away, except the nuclei, which are left whole.
"""
import numpy as np

# centres (um) of the two nuclei of cell A and of the nucleus of cell B, measured on the 256 nm survey
NUCLEI = np.array([[60.1, 19.7, 34.5], [63.8, 20.1, 26.8], [83.0, 28.7, 31.7]])
_n = np.cross(NUCLEI[1] - NUCLEI[0], NUCLEI[2] - NUCLEI[0]); _n /= np.linalg.norm(_n)
N = -_n if _n[1] > 0 else _n                    # towards the viewer (scene +Z); mostly the data's -y
U = np.cross([0.0, 0.0, 1.0], N); U /= np.linalg.norm(U)     # scene +X; mostly the data's +x
V = np.cross(N, U)                              # scene +Y; mostly the data's +z
ROT = np.stack([U, V, N])                       # rows: scene axes in data coordinates (a proper rotation, det +1)
CENTRE = NUCLEI.mean(0)                         # the point of the cut plane that becomes X = Y = 0
# the block, in the turned frame (um): X, Y, and Z from the back to the cut plane; FRONT is how far in front of the cut
# plane the grid still runs (only whole nuclei reach there)
# (all multiples of 0.256 um, so that the 256 nm and 128 nm grids share their faces)
X0, X1, Y0, Y1, Z0, FRONT = -35.84, 35.84, -22.016, 24.064, -44.032, 5.888
SLAB = -14.08                                   # the front slab (from here to the cut plane) is worked at 128 nm: it holds the two opened cells
ZSHIFT = -Z0 / 2                                # added to Z so that the block is centred on the origin of the scene
DATA_UM = np.array([12747, 12728, 8932]) * 0.008   # the imaged volume: 102.0 x 101.8 x 71.5 um


def to_frame(p_um):  return (np.asarray(p_um, float) - CENTRE) @ ROT.T          # data um -> (X, Y, Z)
def to_data(q):      return np.asarray(q, float) @ ROT + CENTRE                 # (X, Y, Z) -> data um
def to_scene(q):     q = np.asarray(q, np.float64); return np.stack([q[:, 0], q[:, 1], q[:, 2] + ZSHIFT], 1).astype(np.float32)


class Grid:
    """A regular grid in the turned frame with spacing h (um); sample (i, j, k) is at X0 + (i + .5) h, Y0 + (j + .5) h,
    z0 + (k + .5) h, so that surfaces closed at the faces of the array land exactly on the faces of the box."""
    def __init__(self, h, x=(X0, X1), y=(Y0, Y1), z=(Z0, FRONT)):
        self.h = h; self.lo = np.array([x[0], y[0], z[0]], float)
        self.shape = tuple(int(round((b - a) / h)) for a, b in (x, y, z)); self.hi = self.lo + np.array(self.shape) * h
        self.kcut = int(round((0.0 - z[0]) / h))                # samples k < kcut lie behind the cut plane

    def points(self, sl=None):
        """Data coordinates (um) of the samples, as an array [3, nx, ny, nz] (or of the slab i in sl)."""
        ax = [self.lo[d] + (np.arange(self.shape[d]) + 0.5) * self.h for d in range(3)]
        if sl is not None: ax[0] = ax[0][sl]
        g = np.stack(np.meshgrid(*ax, indexing='ij'), 0).reshape(3, -1)
        return (ROT.T @ g + CENTRE[:, None]).reshape((3,) + tuple(len(a) for a in ax))

    def sample(self, arr, origin_nm, spacing_nm, order=1, slab=32, out_dtype=None):
        """Resample a data-frame array (voxel 0 centred at origin_nm, isotropic spacing) onto the grid: order 1 for
        occupancies, order 0 for ids. Outside the array: 0. Worked in slabs to stay small."""
        from scipy import ndimage as ndi
        if arr.dtype == bool: arr = arr.view(np.uint8)
        out = np.zeros(self.shape, out_dtype or (np.float32 if order else arr.dtype)); o = np.asarray(origin_nm, np.float64).reshape(3, 1, 1, 1)
        for a in range(0, self.shape[0], slab):
            idx = (self.points(slice(a, a + slab)) * 1000.0 - o) / spacing_nm
            out[a:a + slab] = ndi.map_coordinates(arr, idx, order=order, mode='constant', cval=0, output=out.dtype, prefilter=False); del idx
        return out

    def data_box_nm(self, margin_um=1.0):
        """Bounding box (nm, clipped to the imaged volume) of the grid in data coordinates."""
        c = np.array([[x, y, z] for x in (self.lo[0], self.hi[0]) for y in (self.lo[1], self.hi[1]) for z in (self.lo[2], self.hi[2])])
        d = to_data(c); lo = np.clip(d.min(0) - margin_um, 0, DATA_UM); hi = np.clip(d.max(0) + margin_um, 0, DATA_UM)
        return lo * 1000, hi * 1000

    def verts(self, v_index):
        """Marching-cubes vertices in index units -> (X, Y, Z)."""
        return self.lo + (np.asarray(v_index, np.float64) + 0.5) * self.h


# pyramid bookkeeping of jrc_mus-liver.n5/labels: two families of label sets
def level_nm(name, s):
    """(voxel size, centre of voxel 0) in nm at pyramid level s. pm, ecs, er and mito-mem start at 4 nm; nucleus and mito at 16 nm."""
    base = 16.0 if name in ('nucleus_seg', 'mito_seg') else 4.0
    return base * 2 ** s, base * (2 ** s - 1) / 2
