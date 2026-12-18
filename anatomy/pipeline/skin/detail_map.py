#!/usr/bin/env python3
"""The skin's fine relief, as one tileable map: drawn here from numbers, not photographed.

    python3 detail_map.py            (writes web/src/skindetail.ts)

Why it is drawn: MakeHuman's photograph of the skin is 2048 pixels for the whole body (about 1 mm a pixel on the
trunk), and no open-licensed scan of real skin relief at pore scale could be found and used (see README, "Skin, and
male or female": what was looked for). So the relief below a millimetre is built here from the published shape of the
skin's surface, and every size is a named constant: those taken from the literature say where from; those chosen by
eye end in _DRAWN.

What is in it (heights in micrometres, sizes in millimetres; the shader scales it, see materials.ts):
  - the primary lines of the skin's microrelief: furrows that cut the surface into polygonal plateaus
  - finer secondary lines inside each plateau
  - pores (openings of hair follicles and sweat ducts), set where furrows cross, as they mostly are on real skin
  - a gentle undulation a few millimetres across, and a slight dome on each plateau

The map is RGB: R, G = the slope of the surface along the tile's two axes (0.5 = flat; +-SLOPE_MAX at 0 and 1), and
B = the height (0.5 = the mean surface; +-HEIGHT_MAX_UM at 0 and 1), used for the darker, rougher bottoms of the
furrows and pores. It tiles: every step is periodic (distances wrap round the tile; the undulation is made in
Fourier space). It is stored as lossless WebP inside a small script module that the app loads only with the skin.
"""
import base64, io, os
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'web', 'src', 'skindetail.ts')

N = 512                                   # pixels a side
TILE_MM = 20.0                            # mm a side; must match SKIN_DETAIL_TILE_M in materials.ts (0.02 m)
PX_MM = TILE_MM / N                       # 0.039 mm a pixel

# Primary lines: on most body skin the surface is cut by furrows running mostly in two or three directions that cross
# into triangles and rhombs about 0.5 to 2 mm across, a few tens of micrometres deep (skin microrelief by
# profilometry and fringe projection: Lagarde, Rouvrais & Black 2005, Skin Res Technol 11:110; Piérard et al. 2004, J Cosmet Dermatol 2:21).
# Drawn as the borders of irregular cells, each border as deep as it runs close to one of the main directions, and
# deeper or shallower at random, so that some furrows run on across several cells and others fade out.
PRIMARY_SPACING_MM = 0.75                 # mean distance between cell centres
PRIMARY_DEPTH_UM = 45.0                   # the deepest
PRIMARY_HALF_WIDTH_MM_DRAWN = 0.045       # the furrow's half-width at 1/e of its depth
DIRECTIONS_DEG_DRAWN = (20.0, 80.0, 140.0)   # the main directions of the furrows
EXTRA_CELLS_DRAWN = 0.35                  # share of cells added at random, so they are of uneven size
DIRECTION_SHARPNESS_DRAWN = 6.0           # how strongly a border off those directions is made shallower
# Secondary lines: shallower and finer, inside the plateaus (same sources: about a third of the primary spacing)
SECONDARY_SPACING_MM = 0.4
SECONDARY_DEPTH_UM = 10.0
SECONDARY_HALF_WIDTH_MM_DRAWN = 0.02
# Pores: follicle openings 0.04 to 0.08 mm across (sweat-duct openings far smaller); the pores visible on the face are
# 0.25 to 0.5 mm (Flament et al. 2015, Clin Cosmet Investig Dermatol 8:85, cheek pores); here 0.08 to 0.17 mm across (drawn between the two).
PORE_RADIUS_MM = (0.04, 0.085)
PORE_SPACING_MM_DRAWN = 0.85              # (a density of about 140 a square centimetre: drawn; Flament et al. 2015 count 10 to 90 visible (>0.25 mm) pores a square centimetre on the cheek, finer openings are not counted there)
PORE_DEPTH_UM_DRAWN = 75.0
# The rest, by eye
UNDULATION_WAVELENGTH_MM_DRAWN = (2.0, 6.0)
UNDULATION_UM_DRAWN = 10.0
DOME_UM_DRAWN = 5.0

SLOPE_MAX = 1.5                           # encoded slope range (rise over run)
HEIGHT_MAX_UM = 100.0                     # encoded height range
SEED = 20261218

rng = np.random.default_rng(SEED)
yy, xx = np.meshgrid((np.arange(N) + 0.5) * PX_MM, (np.arange(N) + 0.5) * PX_MM, indexing='ij')
P = np.stack([xx.ravel(), yy.ravel()], 1)


def jittered(spacing):
    """points about `spacing` apart, filling the tile (a jittered grid, so no two are much closer than half the spacing)"""
    k = max(2, int(round(TILE_MM / spacing)))
    g = (np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1).reshape(-1, 2) + 0.5 + rng.uniform(-0.42, 0.42, (k * k, 2))) * (TILE_MM / k)
    return g % TILE_MM


def tiled(pts):
    """the points and their copies in the eight neighbouring tiles"""
    return np.concatenate([pts + np.array([dx, dy]) * TILE_MM for dx in (-1, 0, 1) for dy in (-1, 0, 1)])


def edge_distance(pts, stretch):
    """distance (mm) from every pixel to the nearest border between cells, (F2 - F1) / 2, measured in a stretched frame"""
    s = np.array([stretch, 1.0 / stretch])
    tree = cKDTree(tiled(pts) * s)
    d, _ = tree.query(P * s, k=2)
    return ((d[:, 1] - d[:, 0]) * 0.5).reshape(N, N), (d[:, 0] / np.maximum(d[:, 1], 1e-9)).reshape(N, N)


f = np.fft.fftfreq(N, d=PX_MM)
fx, fy = np.meshgrid(f, f)
fr = np.hypot(fx, fy)


def smooth_noise(wavelength_mm):
    """periodic noise with features about `wavelength_mm` across, scaled to -1..1 (made in Fourier space, so it tiles)"""
    band = np.exp(-(fr * wavelength_mm) ** 2 * 2.0) * (fr > 0)
    v = np.real(np.fft.ifft2((rng.normal(size=(N, N)) + 1j * rng.normal(size=(N, N))) * band))
    return v / (np.abs(v).max() + 1e-9)


h = np.zeros((N, N))
primary = jittered(PRIMARY_SPACING_MM)
primary = np.concatenate([primary, rng.uniform(0, TILE_MM, (int(len(primary) * EXTRA_CELLS_DRAWN), 2))])   # cells of uneven size
T = tiled(primary)
d, i = cKDTree(T).query(P, k=2)
edge = (d[:, 1] - d[:, 0]) * 0.5                                    # mm to the border between the two nearest cells
along = T[i[:, 1]] - T[i[:, 0]]
along = np.stack([-along[:, 1], along[:, 0]], 1) / np.linalg.norm(along, axis=1, keepdims=True)   # the border's direction
lo, hi = np.minimum(i[:, 0] % len(primary), i[:, 1] % len(primary)), np.maximum(i[:, 0] % len(primary), i[:, 1] % len(primary))
pair = ((lo * 73856093) ^ (hi * 19349663)) % 1000 / 1000.0          # one random number for each border
dirs = np.array([[np.cos(np.radians(t)), np.sin(np.radians(t))] for t in DIRECTIONS_DEG_DRAWN])
align = np.max(np.abs(along @ dirs.T), axis=1) ** DIRECTION_SHARPNESS_DRAWN
depth = PRIMARY_DEPTH_UM * (0.1 + 0.9 * align) * (0.15 + 0.85 * pair ** 2)   # many borders faint, a few deep
h -= (depth * np.exp(-(edge / PRIMARY_HALF_WIDTH_MM_DRAWN) ** 2)).reshape(N, N)
h += DOME_UM_DRAWN * smooth_noise(0.8)
secondary = jittered(SECONDARY_SPACING_MM)
e2, _ = edge_distance(secondary, 1.0)
h -= SECONDARY_DEPTH_UM * np.exp(-(e2 / SECONDARY_HALF_WIDTH_MM_DRAWN) ** 2) * (0.5 + 0.5 * smooth_noise(1.5))

# pores, scattered over the tile
pores = jittered(PORE_SPACING_MM_DRAWN)
radius = rng.uniform(*PORE_RADIUS_MM, len(pores))
tree = cKDTree(tiled(pores))
d, i = tree.query(P, k=1)
r = np.tile(radius, 9)[i]
h -= (PORE_DEPTH_UM_DRAWN * np.exp(-(d / r) ** 2) * (r / PORE_RADIUS_MM[1])).reshape(N, N)

# undulation: band-limited noise, periodic because it is made in Fourier space
band = (fr > 1 / UNDULATION_WAVELENGTH_MM_DRAWN[1]) & (fr < 1 / UNDULATION_WAVELENGTH_MM_DRAWN[0])
spec = (rng.normal(size=(N, N)) + 1j * rng.normal(size=(N, N))) * band
u = np.real(np.fft.ifft2(spec))
h += UNDULATION_UM_DRAWN * u / (np.abs(u).max() + 1e-9)

h -= h.mean()
# slope: periodic central differences, rise (um) over run (um)
run = 2 * PX_MM * 1000.0
sx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / run
sy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / run
enc = lambda v, m: np.clip(np.round((0.5 + 0.5 * v / m) * 255), 0, 255).astype(np.uint8)
img = np.stack([enc(sx, SLOPE_MAX), enc(sy, SLOPE_MAX), enc(h, HEIGHT_MAX_UM)], -1)

buf = io.BytesIO()
Image.fromarray(img, 'RGB').save(buf, 'WEBP', lossless=True, quality=100, method=6)
data = base64.b64encode(buf.getvalue()).decode()
with open(OUT, 'w') as fo:
    fo.write('/** The skin\'s fine relief: one tileable map (RGB: slope along u, slope along v, height), drawn by\n'
             ' *  pipeline/skin/detail_map.py from published sizes of the skin\'s furrows and pores. Generated: do not edit by hand.\n'
             f' *  {N} px for {TILE_MM:g} mm; slope +-{SLOPE_MAX} and height +-{HEIGHT_MAX_UM:g} um at the ends of the range. */\n'
             f'export const SKIN_DETAIL = {{ px: {N}, tileMm: {TILE_MM}, slopeMax: {SLOPE_MAX}, heightMaxUm: {HEIGHT_MAX_UM}, url: \'data:image/webp;base64,{data}\' }};\n')
print(f'{len(pores)} pores; slope p99 {np.percentile(np.hypot(sx, sy), 99):.2f}; '
      f'height {h.min():.0f}..{h.max():.0f} um; {len(buf.getvalue()) / 1024:.0f} KB -> {OUT}')
