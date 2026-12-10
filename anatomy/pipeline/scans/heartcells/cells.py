"""Step 3. The shape of every cell, and the direction of the cells at each depth.

For each cell (read at 0.4 um, every second voxel; its volume from the full 0.2 um count):
  axes     the principal axes of its voxels (PCA); the first is taken as the cell's long axis
  length   its extent along the long axis; width and thickness: its extents along the second and third axes, as the
           full box and as the average over slabs 2 um thick along the long axis (the authors' measures are an
           oriented bounding box: length its largest side, width and height the AVERAGE extents along the other two)
  ends     the cell is cut into slabs 2 um thick across its long axis; the connected pieces of each slab are the nodes
           of a graph, joined where pieces of neighbouring slabs touch. An arm is a chain of nodes from a free end to
           the first fork. Arms shorter than ARM um are removed (the short steps of a stepped end are not counted),
           and what is left is counted: ends = free ends of the pruned graph, branches = ends - 2.
usage: cells.py work 160130_2"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
from scipy import ndimage as ndi

VOX, STEP, SLAB, ARM = 0.2, 2, 2.0, 8.0
S26 = np.ones((3, 3, 3), int)


def arms(mask, t, h, ARM=ARM):
    """mask [z,y,x] bool at spacing h; t the coordinate along the long axis (um) of every voxel of the box."""
    sl = np.floor((t - t[mask].min()) / SLAB).astype(np.int32); sl[~mask] = -1
    node = np.zeros(mask.shape, np.int32); nn = 0; slab_of = [0]; size = [0]
    for k in range(int(sl.max()) + 1):
        lab, m = ndi.label(sl == k, S26)
        if not m: continue
        c = np.bincount(lab.ravel())[1:]
        node[lab > 0] = lab[lab > 0] + nn; nn += m; slab_of += [k] * m; size += c.tolist()
    edges = set()
    for dz in (0, 1):
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if (dz, dy, dx) <= (0, 0, 0): continue
                a = node[:node.shape[0] - dz, max(0, -dy):node.shape[1] - max(0, dy), max(0, -dx):node.shape[2] - max(0, dx)]
                b = node[dz:, max(0, dy):node.shape[1] + min(0, dy), max(0, dx):node.shape[2] + min(0, dx)]
                m = (a != b) & (a > 0) & (b > 0)
                if m.any():
                    p = np.unique(np.stack([np.minimum(a[m], b[m]), np.maximum(a[m], b[m])], 1), axis=0)
                    edges.update(map(tuple, p.tolist()))
    adj = {i: set() for i in range(1, nn + 1)}
    for a, b in edges: adj[a].add(b); adj[b].add(a)
    # stray specks of a label are not part of the cell's graph: keep its largest connected piece
    seen = {}; best = []
    for i in adj:
        if i in seen: continue
        comp = [i]; seen[i] = 1
        for j in comp:
            for q in adj[j]:
                if q not in seen: seen[q] = 1; comp.append(q)
        if sum(size[j] for j in comp) > sum(size[j] for j in best): best = comp
    best = set(best); adj = {i: adj[i] for i in best}
    raw_leaves = sum(1 for i in adj if len(adj[i]) <= 1)
    vol = float(mask.sum())
    # prune short arms, shortest first, until none is left
    removed = []
    while True:
        best = None
        for i in adj:
            if len(adj[i]) != 1: continue
            chain = [i]; prev = None; cur = i
            while True:
                nxt = [j for j in adj[cur] if j != prev]
                if len(adj[cur]) > 2 or (cur != i and len(adj[cur]) == 1) or not nxt: break
                prev, cur = cur, nxt[0]
                if len(adj[cur]) > 2: break
                chain.append(cur)
            if len(adj[cur]) <= 2: continue                      # the chain is the whole cell: not an arm
            ln = len(chain) * SLAB
            if ln < ARM and (best is None or ln < best[0]): best = (ln, chain)
        if best is None: break
        for j in best[1]:
            for q in adj[j]: adj[q].discard(j)
            del adj[j]
        removed.append(best[0])
    leaves = [i for i in adj if len(adj[i]) <= 1]
    forks = [i for i in adj if len(adj[i]) > 2]
    # the arms that are left: length and share of the volume
    kept = []
    for i in leaves:
        chain = [i]; prev = None; cur = i
        while len(adj[cur]) <= 2:
            nxt = [j for j in adj[cur] if j != prev]
            if not nxt: break
            prev, cur = cur, nxt[0]
            if len(adj[cur]) > 2: break
            chain.append(cur)
        kept.append({'um': len(chain) * SLAB, 'share': round(sum(size[j] for j in chain) / vol, 3), 'to_fork': len(adj[cur]) > 2})
    loops = len({(a, b) for a, b in edges if a in adj and b in adj}) - len(adj) + 1
    return {'ends': len(leaves), 'forks': len(forks), 'loops': int(loops), 'arms': kept, 'raw_free_ends': raw_leaves, 'pruned': len(removed)}


def main():
    out, stack = sys.argv[1:3]
    vol = np.load(os.path.join(out, stack + '_labels.npy'), mmap_mode='r'); nz, ny, nx = vol.shape
    sv = json.load(open(os.path.join(out, stack + '_survey.json'))); h = VOX * STEP; res = []
    for c in sv['cells']:
        lo, hi = c['lo_zyx'], c['hi_zyx']
        box = np.asarray(vol[lo[0]:hi[0] + 1:STEP, lo[1]:hi[1] + 1:STEP, lo[2]:hi[2] + 1:STEP]) == c['id']
        r = {'id': c['id'], 'faces': c['faces'], 'volume_um3': round(c['voxels'] * VOX ** 3, 1), 'lo_zyx': lo, 'hi_zyx': hi}
        if box.sum() < 200: r['fragment'] = True; res.append(r); continue
        zz, yy, xx = np.nonzero(box)
        p = np.stack([xx * h + lo[2] * VOX, yy * h + lo[1] * VOX, zz * h + lo[0] * VOX], 1).astype(np.float64)   # um, x y z of the stack
        cen = p.mean(0); q = p - cen; w, v = np.linalg.eigh(q.T @ q / len(q)); v = v[:, ::-1]
        if v[np.argmax(np.abs(v[:, 0])), 0] < 0: v[:, 0] *= -1
        t = q @ v; ext = t.max(0) - t.min(0) + h
        k = np.floor((t[:, 0] - t[:, 0].min()) / SLAB).astype(int); nk = k.max() + 1
        mn = np.full((nk, 2), 1e9); mx = np.full((nk, 2), -1e9)
        for a in (0, 1): np.minimum.at(mn[:, a], k, t[:, 1 + a]); np.maximum.at(mx[:, a], k, t[:, 1 + a])
        avg = (mx - mn + h).mean(0)
        r.update(centre_xyz=[round(float(a), 2) for a in cen], axis_xyz=[round(float(a), 4) for a in v[:, 0]], axis2_xyz=[round(float(a), 4) for a in v[:, 1]], axis3_xyz=[round(float(a), 4) for a in v[:, 2]],
                 length_um=round(float(ext[0]), 1), box_width_um=round(float(ext[1]), 1), box_thickness_um=round(float(ext[2]), 1), mean_width_um=round(float(avg[0]), 1), mean_thickness_um=round(float(avg[1]), 1),
                 mean_section_um2=round(c['voxels'] * VOX ** 3 / float(ext[0]), 1),
                 azimuth_deg=round(float(np.degrees(np.arctan2(v[1, 0], v[0, 0])) % 180), 1), tilt_out_of_plane_deg=round(float(np.degrees(np.arcsin(abs(v[2, 0])))), 1))
        tt = np.zeros(box.shape, np.float32); tt[zz, yy, xx] = t[:, 0]
        r.update(arms(box, tt, h))
        r['ends_if_arms_from_4um'] = arms(box, tt, h, 4.0)['ends']
        res.append(r)
    # direction of the cells at each depth: second moments of each cell's outline in the section, summed with the area as weight
    depth = []
    n = len(sv['cells']) + 1; Y, X = np.mgrid[0:ny, 0:nx].astype(np.float64)
    for k in range(0, nz, 5):
        s = np.asarray(vol[k]).ravel(); a = np.bincount(s, minlength=n).astype(float); ok = a > 400; ok[0] = False
        mx_ = np.bincount(s, X.ravel(), n); my_ = np.bincount(s, Y.ravel(), n)
        sxx = np.bincount(s, (X * X).ravel(), n); syy = np.bincount(s, (Y * Y).ravel(), n); sxy = np.bincount(s, (X * Y).ravel(), n)
        with np.errstate(all='ignore'):
            cxx = sxx / a - (mx_ / a) ** 2; cyy = syy / a - (my_ / a) ** 2; cxy = sxy / a - mx_ * my_ / a ** 2
        th = 0.5 * np.arctan2(2 * cxy, cxx - cyy); el = np.sqrt((cxx - cyy) ** 2 + 4 * cxy ** 2) / (cxx + cyy)
        wgt = a[ok] * el[ok]; c2 = (wgt * np.cos(2 * th[ok])).sum(); s2 = (wgt * np.sin(2 * th[ok])).sum()
        depth.append({'z_um': round(k * VOX, 1), 'azimuth_deg': round(float(np.degrees(0.5 * np.arctan2(s2, c2)) % 180), 1), 'agreement': round(float(np.hypot(c2, s2) / wgt.sum()), 3), 'myocyte_share': round(float(a[1:].sum() / a.sum()), 3), 'outlines': int(ok.sum())})
    json.dump({'stack': stack, 'voxel_um': VOX, 'read_at_um': h, 'slab_um': SLAB, 'least_arm_um': ARM, 'cells': res, 'by_depth': depth}, open(os.path.join(out, stack + '_cells.json'), 'w'))
    print('peak MB %.0f' % lowmem.peak_mb())
    for d in depth[::3]: print(d)
    wh = [r for r in res if not r['faces'] and r['volume_um3'] > 3000]
    print('whole cells over 3000 um3:', len(wh))
    for r in sorted(wh, key=lambda r: -r['volume_um3']):
        print(r['id'], r['volume_um3'], 'L', r['length_um'], 'W', r['mean_width_um'], r['box_width_um'], 'T', r['mean_thickness_um'], r['box_thickness_um'], 'az', r['azimuth_deg'], 'tilt', r['tilt_out_of_plane_deg'], 'z', r['centre_xyz'][2], 'ends', r['ends'], r['ends_if_arms_from_4um'], 'forks', r['forks'], 'loops', r['loops'], 'raw', r['raw_free_ends'], [(a['um'], a['share']) for a in r['arms']])

main()
