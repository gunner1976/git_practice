"""Fat cells and bone on the registered stained sections, by colour, texture and persistence from section to section.
OURS, automatic, not the authors'.

On these sections (brown stain on an unstained ground) a fat cell is an empty, even, neutral white disc; bone is pale
too, but faintly warm and faintly textured, in large pieces that stay in place from section to section (a trabecula
is thicker than the whole stack, a fat cell is not); blood-forming tissue is tan and grainy. Works on the 4 x 4
pixel blocks (1.12 um) of sections.py."""
import numpy as np
from scipy import ndimage


def disk(r):
    return np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r


def features(mean, spread):
    """One section -> brightness and warmth measured against the commonest white of that section (the empty ground
    differs by a few grey levels from section to section), and the spread of green inside each block."""
    mode = [int(np.bincount(mean[..., c].ravel(), minlength=256)[150:].argmax()) + 150 for c in range(3)]
    g = mean[..., 1].astype(np.float32) - mode[1]
    warm = mean[..., 0].astype(np.float32) - mean[..., 2].astype(np.float32) - (mode[0] - mode[2])
    return g, warm, spread.astype(np.float32) / 10


def classify_stack(mean, spread):
    """mean [n, h, w, 3] uint8, spread [n, h, w] uint8 -> fat, bone: bool [n, h, w]."""
    n = len(mean); fat = np.zeros(mean.shape[:3], bool); cand = np.zeros(mean.shape[:3], bool); pale = np.zeros(mean.shape[:3], bool)
    for k in range(n):
        g, warm, sp = features(mean[k], spread[k])
        fat[k] = ndimage.binary_fill_holes(ndimage.binary_opening((g > -5) & (ndimage.uniform_filter(sp, 3) < 1.2) & (warm < 5), disk(2)))
        gm = ndimage.uniform_filter(g, 7); wm = ndimage.uniform_filter(warm, 7); sm = ndimage.uniform_filter(sp, 7)
        pale[k] = (gm > -13) & (wm < 9.5) & (sm < 12)
        cand[k] = pale[k] & (wm > 1.0) & (sm > 1.5)
    # bone: pale, warm, textured in most of five neighbouring sections; then large and compact in each section
    bone = np.zeros_like(fat)
    for k in range(n):
        w = cand[max(0, k - 2):k + 3]
        b = ndimage.binary_opening(w.sum(0) * 2 > len(w), disk(9)); lab, m = ndimage.label(b)
        size = ndimage.sum(b, lab, np.arange(1, m + 1)); b = np.isin(lab, np.flatnonzero(size > 1500) + 1)
        bone[k] = ndimage.binary_fill_holes(ndimage.binary_closing(ndimage.binary_dilation(b, disk(7)) & pale[k], disk(5)))
    return fat & ~bone, bone
