"""Blood vessels of the column from the label volume `blood_vessels_segmented`: voxels -> centre lines with radii.

The release's own vessel meshes, at the level of detail a phone can draw, are flat shards, and a capillary net this
dense (hundreds of millimetres per cubic millimetre) cannot be thinned as a surface. So the vessel mask itself is
resampled into the scene frame at 1 um and reduced to centre lines:
  * the mask is blurred (Gaussian, 1.5 um) and cut at a quarter, which rounds off the flattened, collapsed
    cross-sections these vessels have in the fixed tissue, and its medial axis is taken (skimage skeletonize);
  * every voxel of the ORIGINAL mask is credited to its nearest centre-line node, which gives the cross-sectional area
    there; the node's radius is that of the circle of equal area. (The radius of the largest ball that fits, from
    the distance transform, is kept too: it measures how flat the vessel is.)
neurite.tubes() then sweeps the lines into round tubes. The same numbers give the diameters quoted in the report.
"""
import os
import numpy as np
import h01

MIP = 3            # 1.024 x 1.024 x 1.056 um voxels
TILE = 256


def fetch_mask(dl, margin=12.0):
    """Vessel labels (uint16 ids) on a 1 um grid in the scene frame covering the column box plus `margin`.
    Returns (grid, origin um, spacing um). Tiles of the label volume are cached in <dl>/labels/vessels/."""
    out = os.path.join(dl, 'labels', 'vessels')
    os.makedirs(out, exist_ok=True)
    f = os.path.join(out, 'column_grid_1um.npz')
    if os.path.exists(f):
        z = np.load(f)
        return z['grid'], z['origin'], float(z['spacing'])
    cv = h01.volume('vessels', mip=MIP, fill_missing=True)
    res = np.array(cv.resolution, dtype=np.float64) / 1000.0
    size = np.array(cv.shape[:3])
    half = np.array([h01.HALF_W + margin, (h01.U_MAX - h01.U_MIN) / 2 + margin, (h01.Z_MAX - h01.Z_MIN) / 2])
    sp = 1.0
    n = np.ceil(2 * half / sp).astype(int)
    origin = -half + sp / 2
    gx, gy, gz = [origin[k] + sp * np.arange(n[k]) for k in range(3)]
    grid = np.zeros(n, dtype=np.uint16)
    # scene -> dataset for every grid point of one z-column, tile by tile of the source
    X, Y = np.meshgrid(gx, gy, indexing='ij')
    u = Y + h01.ORIGIN[1]
    v = -X
    dx = h01.CENTRE[0] + u * h01.E_R[0] + v * h01.E_T[0]
    dy = h01.CENTRE[1] + u * h01.E_R[1] + v * h01.E_T[1]
    ix = np.floor(dx / res[0]).astype(int)
    iy = np.floor(dy / res[1]).astype(int)
    iz = np.clip(np.floor((h01.ORIGIN[2] - gz) / res[2]).astype(int), 0, size[2] - 1)   # scene z = -(z - mid)
    ok = (ix >= 0) & (ix < size[0]) & (iy >= 0) & (iy < size[1])
    tx, ty = ix // TILE, iy // TILE
    for a, b in sorted(set(zip(tx[ok].tolist(), ty[ok].tolist()))):
        tf = os.path.join(out, 'tile_mip%d_%d_%d.npy' % (MIP, a, b))
        if os.path.exists(tf):
            t = np.load(tf)
        else:
            x0, y0 = a * TILE, b * TILE
            x1, y1 = min(x0 + TILE, size[0]), min(y0 + TILE, size[1])
            t = np.asarray(cv[x0:x1, y0:y1, 0:size[2]])[..., 0].astype(np.uint16)
            np.save(tf, t)
            print('tile', a, b, t.shape, int((t > 0).sum()), flush=True)
        m = ok & (tx == a) & (ty == b)
        sub = t[ix[m] - a * TILE, iy[m] - b * TILE][:, iz]
        grid[m] = sub
    np.savez_compressed(f, grid=grid, origin=origin, spacing=sp)
    return grid, origin, sp


def centre_lines(mask, origin, sp, slab=480, overlap=48, speck=60, blur=1.5, cut=0.25):
    """Centre lines of a boolean mask -> (nodes um, edges, inscribed radii um, cleaned mask). Nodes are skeleton
    voxels, edges join 26-neighbours. Worked in overlapping slabs along y to keep memory small: each slab is
    skeletonised with `overlap` voxels of context on either side and only its own voxels are kept. Specks of the mask
    smaller than `speck` voxels that do not reach the edge of their slab are removed first (also from the returned
    mask)."""
    from scipy import ndimage
    from scipy.spatial import cKDTree
    from skimage.morphology import skeletonize
    ny = mask.shape[1]
    clean = np.zeros_like(mask)
    idx_all, r_all = [], []
    for y0 in range(0, ny, slab):
        y1 = min(y0 + slab, ny)
        a, b = max(y0 - overlap, 0), min(y1 + overlap, ny)
        m = mask[:, a:b, :].copy()
        lab, n = ndimage.label(m, structure=np.ones((3, 3, 3), dtype=bool))
        if n:
            cnt = np.bincount(lab.ravel())
            touch = np.zeros(n + 1, dtype=bool)
            touch[np.unique(lab[:, 0, :])] = True
            touch[np.unique(lab[:, -1, :])] = True
            small = (cnt < speck) & ~touch
            small[0] = False
            m &= ~small[lab]
        del lab
        round_ = ndimage.gaussian_filter(m.astype(np.float32), blur / sp) > cut
        sk = skeletonize(round_)
        edt = ndimage.distance_transform_edt(m).astype(np.float32) * sp
        core = slice(y0 - a, y1 - a)
        clean[:, y0:y1, :] = m[:, core, :]
        idx = np.argwhere(sk[:, core, :])
        # the distance transform measures to the centre of the nearest outside voxel; the wall lies half a voxel nearer
        r_all.append(np.maximum(edt[:, core, :][tuple(idx.T)] - 0.5 * sp, 0.0))
        idx[:, 1] += y0
        idx_all.append(idx)
        del sk, edt, m, round_
    idx = np.vstack(idx_all)
    r = np.concatenate(r_all).astype(np.float32)
    e = cKDTree(idx).query_pairs(1.8, output_type='ndarray').astype(np.int64)     # 26-neighbours: distance <= sqrt(3)
    nodes = origin + idx * sp
    return nodes, e, r, clean


def equal_area_radii(nodes, e, mask, origin, sp, length_factor=1.0):
    """Radius of the circle with the same area as the vessel's cross-section at each node: the voxels of the mask
    nearest to the node, divided by the length of centre line the node stands for (half of each edge it has, times
    length_factor, which corrects the stair-step length of a voxel path to its smoothed length)."""
    from scipy.spatial import cKDTree
    pts = origin + np.argwhere(mask) * sp
    _, near = cKDTree(nodes).query(pts)
    vol = np.bincount(near, minlength=len(nodes)) * sp ** 3
    el = np.linalg.norm(nodes[e[:, 0]] - nodes[e[:, 1]], axis=1)
    own = (np.bincount(e[:, 0], weights=el, minlength=len(nodes)) + np.bincount(e[:, 1], weights=el, minlength=len(nodes))) / 2
    own = np.maximum(own * length_factor, 0.5 * sp)
    # average the area over ~10 um of centre line (3 rounds of neighbour averaging) before taking the root
    area = vol / own
    deg = np.bincount(e.ravel(), minlength=len(nodes)).astype(np.float64)
    for _ in range(6):
        s = np.bincount(e[:, 0], weights=area[e[:, 1]], minlength=len(nodes)) + np.bincount(e[:, 1], weights=area[e[:, 0]], minlength=len(nodes))
        area = (area + s) / (1 + deg)
    return np.sqrt(area / np.pi).astype(np.float32), float(vol.sum())


def thin_cliques(nodes, e):
    """A 26-connected skeleton has small triangles of mutually adjacent voxels at every bend; keep a spanning forest
    plus nothing else, so that each bend is a simple path (loops of the real network longer than 3 voxels survive:
    an edge closing a cycle is kept when the two ends are more than 3 steps apart in the tree)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import minimum_spanning_tree, shortest_path
    n = len(nodes)
    w = np.linalg.norm(nodes[e[:, 0]] - nodes[e[:, 1]], axis=1)
    g = coo_matrix((w, (e[:, 0], e[:, 1])), shape=(n, n))
    t = minimum_spanning_tree(g).tocoo()
    tree = set(zip(t.row.tolist(), t.col.tolist()))
    adj = [[] for _ in range(n)]
    for i, j in tree:
        adj[i].append(j); adj[j].append(i)
    keep = [(i, j) for i, j in tree]
    for i, j in e.tolist():
        if (i, j) in tree or (j, i) in tree:
            continue
        # breadth-first search from i in the tree, 6 steps deep
        seen, frontier, found = {i}, [i], False
        for _ in range(6):
            nxt = []
            for a in frontier:
                for b in adj[a]:
                    if b not in seen:
                        seen.add(b); nxt.append(b)
            if j in seen:
                found = True
                break
            frontier = nxt
        if not found:
            keep.append((i, j))
            adj[i].append(j); adj[j].append(i)
    return np.array(keep, dtype=np.int64)
