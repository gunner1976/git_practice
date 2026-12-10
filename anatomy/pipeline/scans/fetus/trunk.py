"""The trunk of one age of the KCL 0.55T body atlas, from the T2w volume itself (the atlas has no body mask).

In the averaged image the trunk is a dark body wall (muscle, ribs) wrapped in a bright layer (the fat under the skin
together with the amniotic fluid just outside it); beyond that the average fades into a blur. A watershed of the
smoothed image is flooded from two seeds: the labelled organs with, in each cross-section, the convex outline
round them (inside) and the empty border of the atlas (outside).
The two floods meet on the crest of the bright layer. Returns the inside as a mask in RAS voxel order."""
import numpy as np
from scipy import ndimage as ndi
from skimage.segmentation import watershed
from skimage.morphology import convex_hull_image

def load_ras(nib, path, dtype=np.float32):
    im = nib.as_closest_canonical(nib.load(path)); return np.asarray(im.dataobj).astype(dtype), im.affine, tuple(float(z) for z in im.header.get_zooms()[:3])

def trunk_mask(t2, lab, sigma=0.0085, margin=0.04):
    """margin: how far beyond the labelled organs (as a share of their head-to-tail extent) the trunk is kept at each
    end. Beyond that the atlas fades and the dark muscles of the back lead the outside flood in, so the volume is
    closed there: the trunk ends in two flat cuts. Returns the mask and the two cut levels (voxel index along S)."""
    z = np.nonzero((lab > 0).any((0, 1)))[0]; L = z[-1] - z[0] + 1
    z0, z1 = int(round(z[0] - margin * L)), int(round(z[-1] + margin * L)) + 1
    I = ndi.gaussian_filter(t2, sigma * L)             # the blur grows with the fetus: 1.0 voxel at 22 weeks, 1.5 at 30
    dom = np.zeros(t2.shape, bool); dom[:, :, z0:z1] = True
    mk = np.zeros(t2.shape, np.int32)
    seed = ndi.binary_dilation(lab > 0, iterations=2)
    for k in z:                                        # in every cross-section, the convex outline of the organs
        if seed[:, :, k].sum() > 3: seed[:, :, k] |= convex_hull_image(seed[:, :, k])
    mk[seed] = 1
    mk[ndi.binary_erosion(t2 == 0, iterations=2, border_value=1)] = 2
    mk[~dom] = 0
    m = watershed(I, mk, mask=dom) == 1
    m = ndi.binary_opening(m, iterations=max(2, int(round(0.03 * L))))      # takes off knobs narrower than about 6 % of the organs' extent
    l, n = ndi.label(m)
    if n > 1: m = l == (np.argmax(ndi.sum(m, l, range(1, n + 1))) + 1)
    for k in range(z0, z1): m[:, :, k] = ndi.binary_fill_holes(m[:, :, k])
    return m, z0, z1
