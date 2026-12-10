"""Setting one protein domain on another as a rigid body, from their alpha carbons alone. No outside program is used.

How, for a domain A (moved) and a reference B (kept):
  1. first guesses at which residue of A goes with which of B: an alignment of the two sequences (Needleman-Wunsch;
     identical residues +5, different -1, a gap -4 to open and -1 for each further residue; end gaps free), and the
     two unbroken slides of one chain along the other that fit best;
  2. from each guess: the pairs are superposed (Kabsch), the pairs are then chosen again by dynamic programming on the
     distances between the alpha carbons as they now lie (the score of a pair is 1 / (1 + (d / 0.4 nm)^2), a gap costs
     0.6), and this is repeated until the pairs stop changing (at most 12 rounds);
  3. the guess whose final pairs score highest is kept; then the final fit: the pairs are superposed, pairs further
     apart than 0.3 nm are discarded and the rest superposed again, until none is discarded.
Reported: the root-mean-square distance of the pairs kept in the final fit, how many they are, and how many pairs the
alignment had before any was discarded. The motion is a rotation and a shift: nothing is reshaped.
"""
import numpy as np

CUT = 0.3          # nm: pairs further apart than this are left out of the final fit
D0 = 0.4           # nm: the distance at which a pair scores a half
GAP = 0.6


def kabsch(A, B):
    """The rotation R and shift t that carry points A on to B (B ~ A @ R.T + t), and the rms distance left."""
    ca, cb = A.mean(0), B.mean(0); U, S, Vt = np.linalg.svd((A - ca).T @ (B - cb)); d = np.sign(np.linalg.det(Vt.T @ U.T)); R = Vt.T @ np.diag([1, 1, d]) @ U.T
    t = cb - R @ ca; return R, t, float(np.sqrt((((A @ R.T + t) - B) ** 2).sum(1).mean()))


def dp(S, gap):
    """The best set of pairs (i, j), in order along both chains, for a score matrix S and a cost for each skipped
    residue (skipped residues at either end of either chain cost nothing)."""
    n, m = S.shape; H = np.zeros((n + 1, m + 1)); j = np.arange(m + 1); up = np.full(m, float(gap)); up[-1] = 0.0   # skipping the rest of A is free
    for i in range(1, n + 1):
        T = np.empty(m + 1); T[0] = 0.0; T[1:] = np.maximum(H[i - 1, :-1] + S[i - 1], H[i - 1, 1:] - up)
        g = gap if i < n else 0.0                    # the last row: skipping the rest of B is free
        H[i] = np.maximum.accumulate(T + g * j) - g * j
    pairs = []; i, k = n, m
    while i > 0 and k > 0:
        h = H[i, k]
        if abs(h - (H[i - 1, k - 1] + S[i - 1, k - 1])) < 1e-9: pairs.append((i - 1, k - 1)); i -= 1; k -= 1
        elif abs(h - (H[i, k - 1] - (gap if i < n else 0.0))) < 1e-9: k -= 1
        else: i -= 1
    return np.array(pairs[::-1], int).reshape(-1, 2)


def by_sequence(sa, sb):
    """Pairs from an alignment of the two sequences (affine gaps, by Gotoh's method)."""
    a = np.frombuffer(sa.encode(), np.uint8); b = np.frombuffer(sb.encode(), np.uint8); n, m = len(a), len(b)
    S = np.where(a[:, None] == b[None, :], 5.0, -1.0); go, ge, NEG = 4.0, 1.0, -1e9
    M = np.full((n + 1, m + 1), NEG); X = np.full((n + 1, m + 1), NEG); Y = np.full((n + 1, m + 1), NEG); M[0, :] = 0; M[:, 0] = 0; j = np.arange(m + 1)
    for i in range(1, n + 1):
        best_prev = np.maximum(np.maximum(M[i - 1], X[i - 1]), Y[i - 1])
        X[i] = np.maximum(best_prev - go, X[i - 1] - ge)                       # a residue of A against a gap
        M[i, 1:] = best_prev[:-1] + S[i - 1]
        base = np.maximum(M[i], X[i]) - go                                     # a gap opened in this row after column k
        T = np.empty(m + 1); T[0] = NEG; T[1:] = base[:-1] + ge * j[:-1]
        Y[i] = np.maximum.accumulate(T) - ge * (j - 1); Y[i, 0] = NEG
    # free end gaps: start from the best cell of the last row or column
    last = np.maximum(np.maximum(M, X), Y); i = n; k = int(np.argmax(last[n])); k2 = int(np.argmax(last[:, m]))
    if last[k2, m] > last[n, k]: i, k = k2, m
    pairs = []; state = int(np.argmax([M[i, k], X[i, k], Y[i, k]]))
    while i > 0 and k > 0:
        if state == 0:
            pairs.append((i - 1, k - 1)); i -= 1; k -= 1; state = int(np.argmax([M[i, k], X[i, k], Y[i, k]]))
        elif state == 1:
            state = 1 if X[i - 1, k] - ge > max(M[i - 1, k], Y[i - 1, k]) - go else int(np.argmax([M[i - 1, k], NEG, Y[i - 1, k]])); i -= 1
        else:
            state = 2 if Y[i, k - 1] - ge > max(M[i, k - 1], X[i, k - 1]) - go else int(np.argmax([M[i, k - 1], X[i, k - 1], NEG])); k -= 1
    return np.array(pairs[::-1], int).reshape(-1, 2)


def score(A, B, pairs, R, t):
    d = np.linalg.norm(A[pairs[:, 0]] @ R.T + t - B[pairs[:, 1]], axis=1); return float((1 / (1 + (d / D0) ** 2)).sum())


def refine(A, B, pairs, rounds=12):
    """Superpose, choose the pairs again from the distances, and so on."""
    if len(pairs) < 4: return pairs, -1.0, None
    seen = None
    for _ in range(rounds):
        R, t, _ = fit_cut(A[pairs[:, 0]], B[pairs[:, 1]], 0.5)
        D = np.linalg.norm((A @ R.T + t)[:, None, :] - B[None, :, :], axis=2)
        new = dp(1 / (1 + (D / D0) ** 2), GAP)
        if len(new) < 4: break
        key = new.tobytes()
        pairs = new
        if key == seen: break
        seen = key
    R, t, _ = fit_cut(A[pairs[:, 0]], B[pairs[:, 1]], 0.5)
    return pairs, score(A, B, pairs, R, t), (R, t)


def fit_cut(P, Q, cut):
    """Kabsch, discarding pairs further apart than `cut` and fitting again until none is discarded. Returns R, t, kept."""
    keep = np.ones(len(P), bool)
    for _ in range(50):
        R, t, _ = kabsch(P[keep], Q[keep]); d = np.linalg.norm(P @ R.T + t - Q, axis=1); new = d < cut
        if new.sum() < 4: break
        if (new == keep).all(): break
        keep = new
    return R, t, keep


def superpose(A, sa, B, sb):
    """Set A on B. Returns R, t and a record of the fit."""
    guesses = [('sequence alignment', by_sequence(sa, sb))]
    # unbroken slides: the two offsets with the most alpha carbons close after a fit of every overlapping pair
    n, m = len(A), len(B); slides = []
    for off in range(-(n - 40), m - 40, 4):
        i0, j0 = max(0, -off), max(0, off); L = min(n - i0, m - j0)
        if L < 40: continue
        p = np.stack([np.arange(i0, i0 + L), np.arange(j0, j0 + L)], 1); R, t, _ = kabsch(A[p[:, 0]], B[p[:, 1]]); slides.append((score(A, B, p, R, t), off, p))
    for s, off, p in sorted(slides, key=lambda x: -x[0])[:2]: guesses.append((f'slide by {off}', p))
    best = None
    for name, p in guesses:
        pairs, sc, Rt = refine(A, B, p)
        if Rt is not None and (best is None or sc > best[1]): best = (pairs, sc, name)
    pairs, sc, name = best
    R, t, keep = fit_cut(A[pairs[:, 0]], B[pairs[:, 1]], CUT)
    d = np.linalg.norm(A[pairs[:, 0]] @ R.T + t - B[pairs[:, 1]], axis=1)
    same = int(sum(sa[i] == sb[j] for i, j in pairs))
    return R, t, {'pairs': pairs, 'kept': keep, 'rmsd_nm': float(np.sqrt((d[keep] ** 2).mean())), 'pairs_kept': int(keep.sum()), 'pairs_aligned': int(len(pairs)),
                  'identical_residues': same, 'started_from': name, 'score': sc}
