"""Stage 2 of the skin build: shape the posed MakeHuman surface onto the atlas's skin.

Each round, every vertex looks for the nearest point of the atlas's outer skin that faces the same way, and the
mesh moves towards those points as a smooth field: stiff at first (whole regions shift), then looser (the surface
settles into the atlas's form). Where a vertex has no trustworthy partner (the ears, the groin, between the
fingers) it has no pull of its own and goes with its neighbours. The head stays stiff throughout, so the face
keeps MakeHuman's features and only takes the atlas's size and place.
"""
import numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import spsolve
import trimesh


def vertex_normals(v, tris):
    n = np.zeros_like(v); fn = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    for k in range(3): np.add.at(n, tris[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def laplacian(n, edges):
    i, j = edges[:, 0], edges[:, 1]; w = np.ones(len(edges))
    A = sp.coo_matrix((np.concatenate([w, w]), (np.concatenate([i, j]), np.concatenate([j, i]))), shape=(n, n)).tocsr()
    A.data[:] = 1.0
    return sp.diags(np.asarray(A.sum(1)).ravel()) - A


def wrap(v, tris, edges, body, target, banned_faces, stiff, rounds=36, report=print):
    """v: all vertices (only `body` move here); target: trimesh of the atlas's outer skin; banned_faces: target faces
    that must not pull (the male genitalia); stiff: per-vertex factor, larger = follows its neighbours more."""
    v = v.copy(); idx = -np.ones(len(v), int); idx[body] = np.arange(len(body))
    L = laplacian(len(body), idx[edges]); L2 = (L @ L).tocsr()
    tn = target.face_normals; banned = np.zeros(len(target.faces), bool); banned[banned_faces] = True
    for r in range(rounds):
        t = r / (rounds - 1)
        lam = 60.0 * (0.012 / 60.0) ** t                                 # 60 -> 0.012, geometric
        n = vertex_normals(v, tris)[body]
        p, dist, face = trimesh.proximity.closest_point(target, v[body])
        agree = np.einsum('ij,ij->i', tn[face], n)
        reach = 0.07 - 0.045 * t                                         # trust far partners only early on
        ok = (agree > 0.35) & (dist < reach) & ~banned[face]
        w = ok.astype(float) / stiff[body]
        d = (p - v[body]) * ok[:, None]
        A = (sp.diags(w) + lam * L + lam * 4.0 * L2 * sp.diags(stiff[body] ** 0)).tocsc()
        x = np.stack([spsolve(A, w * d[:, k]) for k in range(3)], axis=1)
        v[body] += x
        if r % 6 == 5 or r == rounds - 1: report(f'  round {r + 1}: stiffness {lam:.3f}, {ok.mean() * 100:.0f}% paired, mean gap of the paired {dist[ok].mean() * 1000:.1f} mm, largest step {np.abs(x).max() * 1000:.1f} mm')
    return v


def signed_gap(v, tris, body, target):
    """how far each body vertex stands outside (+) or inside (-) the atlas's skin, along the atlas's normal"""
    p, dist, face = trimesh.proximity.closest_point(target, v[body])
    return np.einsum('ij,ij->i', v[body] - p, target.face_normals[face]), face
