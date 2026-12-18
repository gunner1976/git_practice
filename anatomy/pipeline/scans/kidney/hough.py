"""Finding spheres: every voxel with a strong grey-level gradient votes for the points that lie r voxels away along its
gradient, both ways, for a range of r. A sphere's whole surface votes for its centre; tubules (much smaller) do not."""
import numpy as np, scipy.ndimage as ndi


def votes(g, radii, share=0.2, step=32, down=2, log=None):
    """g: smoothed volume float32 [x,y,z]. Returns two accumulators at 1/down resolution: votes cast up the gradient
    (the sphere is brighter inside its edge) and down it (darker inside)."""
    n = g.shape; m = tuple((v + down - 1) // down for v in n); N = m[0] * m[1] * m[2]
    acc = [np.zeros(N, np.float32), np.zeros(N, np.float32)]
    # the threshold of gradient strength, from a sample
    gs = np.gradient(g[n[0] // 2 - 16:n[0] // 2 + 16]); mag = np.sqrt(gs[0] ** 2 + gs[1] ** 2 + gs[2] ** 2)[8:-8]
    thr = np.quantile(mag[::2, ::2, ::2], 1 - share); del gs, mag
    for a in range(0, n[0], step):
        lo, hi = max(0, a - 1), min(n[0], a + step + 1)
        gx, gy, gz = np.gradient(g[lo:hi]); s = slice(a - lo, a - lo + min(step, n[0] - a))
        gx, gy, gz = gx[s], gy[s], gz[s]; mag = np.sqrt(gx * gx + gy * gy + gz * gz)
        w = np.nonzero(mag > thr); mg = mag[w]; ux, uy, uz = gx[w] / mg, gy[w] / mg, gz[w] / mg; del gx, gy, gz, mag
        px, py, pz = w[0] + a, w[1], w[2]
        for r in radii:
            for k, sg in enumerate((1.0, -1.0)):
                qx = np.rint((px + sg * r * ux) / down).astype(np.int32); qy = np.rint((py + sg * r * uy) / down).astype(np.int32); qz = np.rint((pz + sg * r * uz) / down).astype(np.int32)
                ok = (qx >= 0) & (qx < m[0]) & (qy >= 0) & (qy < m[1]) & (qz >= 0) & (qz < m[2])
                idx = (qx[ok].astype(np.int64) * m[1] + qy[ok]) * m[2] + qz[ok]
                acc[k] += np.bincount(idx, minlength=N).astype(np.float32) / (r * r)       # a sphere of radius r has r^2 times as many voters
        if log: log(f'hough slab {a}')
    return acc[0].reshape(m), acc[1].reshape(m), thr
