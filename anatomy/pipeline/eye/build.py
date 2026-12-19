"""The eye of the Visible Human Male (HuBMAP Human Reference Atlas, 3D reference organs, CC BY 4.0), put where this
body's eyes are. It brings what the atlas's eye does not have: the choroid, the ciliary body with its muscle and
processes, the macula and fovea, and the optic disc.

    python3 build.py <work dir>     work dir holds the reference organ (3d-vh-m-eye-l.glb)
                                    writes <work>/eye.glb, eye_organs.json and a picture

One eye was modelled (the left); the right is its mirror image. Each is placed rigidly at its scanned size: turned
so that its axis (centre of the globe to the middle of the cornea) and the side its optic disc lies on match the
atlas's eye, and shifted so that the front of its cornea is where the atlas's was (the lids were made round that).
Nothing is reshaped. The scanned globe is a little smaller than the atlas's, so the front end of the atlas's optic
nerve is moved up to the scanned optic disc, and the six muscles that move the eye (the atlas's, kept in
pipeline/data/atlas_eom.json) are laid on the scanned sclera: each point near the globe keeps its height over the
atlas's sclera as height over the scanned one, and each rectus is then turned about the globe's centre so that its
insertion lies at the published distance behind the limbus (the spiral of Tillaux).
"""
import json, os, sys
import numpy as np
import fast_simplification
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'skin'))
from common import read_glb, merge, sample_surface, preview
from wrap import vertex_normals
from glbwrite import Writer

SCAN = ' From a scan: the eye of the Visible Human Male (HuBMAP Human Reference Atlas, CC BY 4.0), placed in this body.'
unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
src = lambda p: [p[0], -p[2], p[1]]
E = ['Eyeball.g', 'Eye.g', 'Sense organs.g']
# id, name, the part of the reference organ, tissue class, colour, triangles kept, description
PARTS = [
    ('sclera', 'Sclera', 'sclera', 'eye', None, 13000, 'The tough white outer coat of the eyeball: dense collagen that keeps its shape and takes the pull of the six muscles that move it. At the front it is continuous with the clear cornea.'),
    ('cornea', 'Cornea', 'cornea', 'cornea', None, 5000, 'The clear window at the front of the eye. Its curved surface does about two thirds of the bending of light; the lens does the fine adjustment. It has no blood vessels, and is fed by the tears and the aqueous humour.'),
    ('choroid', 'Choroid', 'optic_choroid', 'retina', [0.1, 0.04, 0.03], 13000, 'The dark, vascular coat between the sclera and the retina. Its blood vessels feed the outer retina (the rods and cones), and its pigment absorbs stray light so that it is not scattered inside the eye. With the ciliary body and the iris it makes up the middle coat (the uvea).'),
    ('retina', 'Retina', 'retina', 'retina', None, 11000, 'The light-sensitive inner coat. Rods (dim light, no colour) and cones (colour and detail) pass their signal through bipolar cells to ganglion cells, whose axons leave as the optic nerve. Open it under the microscope for its layers.'),
    ('macula-lutea', 'Macula lutea', 'macula_lutea', 'retina', [0.78, 0.6, 0.22], 2300, 'The yellowish spot at the centre of the retina, on the line of sight, about 5 mm across: the part used for detailed, central vision. Its centre, the fovea, holds the eye\'s densest cones; across the macula as a whole rods still outnumber them.'),
    ('fovea-centralis', 'Fovea centralis', 'fovea', 'retina', [0.5, 0.24, 0.12], 226, 'The pit in the middle of the macula: cones packed as tightly as they go, with no rods at all in its central floor (the foveola), with the other layers of the retina swept aside. Vision is sharpest here. Each cone has nearly its own line to the brain.'),
    ('optic-disc', 'Optic disc', 'optic_disc', 'retina', [0.9, 0.8, 0.62], 1500, 'Where the axons of the ganglion cells gather and leave the eye as the optic nerve, to the nasal side of the macula, and where the retinal vessels enter. It has no rods or cones: the blind spot.'),
    ('vitreous-body', 'Vitreous body', 'vitreous_humor', 'cornea', None, 6000, 'The clear gel that fills the eye behind the lens. It holds the retina against the wall and keeps the globe in shape. Unlike the aqueous humour it is not renewed.'),
    ('lens', 'Lens', 'lens', 'cornea', None, 1684, 'A clear, elastic lens hung behind the iris. Left alone it rounds up. For distance the ciliary muscle is relaxed, the zonular fibres are taut and pull it flat; for near vision the muscle contracts, the fibres slacken and it rounds up (accommodation). It stiffens with age (presbyopia) and can cloud (cataract).'),
    ('iris', 'Iris', 'iris', 'iris', None, 6000, 'The coloured diaphragm in front of the lens; the hole in it is the pupil. A ring of muscle narrows the pupil (parasympathetic: bright light, near vision) and radial muscle widens it (sympathetic: dim light, alarm).'),
    ('ciliary-body', 'Ciliary body', 'ciliary_body', 'iris', [0.36, 0.2, 0.17], 5000, 'The ring of tissue behind the iris, between it and the choroid. It holds the ciliary muscle, which focuses the lens, and its processes make the aqueous humour.'),
    ('ciliary-muscle', 'Ciliary muscle', 'ciliary_muscle', 'iris', [0.58, 0.22, 0.2], 5000, 'A ring of smooth muscle inside the ciliary body. When it contracts (parasympathetic fibres of the oculomotor nerve) the ring narrows, the zonular fibres slacken and the lens rounds up, to focus on something near. Relaxed, the lens is pulled flat for distance.'),
    ('ciliary-processes', 'Ciliary processes', 'ciliary_processes', 'iris', [0.3, 0.15, 0.14], 5000, 'About seventy folds on the inner face of the ciliary body. They secrete the aqueous humour, and the zonular fibres are anchored between them.'),
    ('zonular-fibres', 'Zonular fibres', 'suspensory_ligament_of_lens', 'eye', None, 5000, 'Fine fibres that sling the lens from the ciliary body (the suspensory ligament of the lens). Taut when the ciliary muscle is relaxed, they pull the lens flat; they go slack when it contracts.'),
    ('aqueous-humour', 'Aqueous humour', 'aqueous_humor', 'cornea', None, 2500, 'The watery fluid in front of the lens. It is made by the ciliary processes, flows through the pupil, and drains at the angle between the iris and the cornea; it feeds the lens and cornea and sets the pressure in the eye. If it cannot drain the pressure rises: glaucoma.'),
]


# Insertion of the recti, from the limbus to the front edge of the tendon, mm: the classic spiral of Tillaux figures (as in
# Gray's Anatomy and AAO EyeWiki): medial 5.5, inferior 6.5, lateral 6.9, superior 7.7. (Apt L 1980, Trans Am Ophthalmol Soc
# 78:365, 100 autopsy eyes, found 5.3, 6.8, 6.9 and 7.9.) The obliques insert behind the equator and are only laid on the globe.
TILLAUX_MM = {'medial-rectus-muscle': 5.5, 'inferior-rectus-muscle': 6.5, 'lateral-rectus-muscle': 6.9, 'superior-rectus-muscle': 7.7}
EOM = ['lateral-rectus-muscle', 'medial-rectus-muscle', 'superior-rectus-muscle', 'inferior-rectus-muscle', 'superior-oblique-muscle', 'inferior-oblique-muscle']
# a muscle's point this close over the old globe is laid on the new one in full, and from here out not at all, metres. Drawn
# (wide enough to take the whole arc of contact of the recti, narrow enough to leave their bellies in the orbit as they are)
LAY_NEAR_DRAWN, LAY_FAR_DRAWN = 0.003, 0.008
# the tendons are kept this far out of the sclera at least, metres. Drawn
CLEAR_DRAWN = 0.00015
# the front of each muscle (its tendon and the arc where it wraps the globe) is let down onto the sclera in full over
# this length from the insertion, and not at all from the second figure back, metres along the globe. Drawn
SNAP_DRAWN = (0.006, 0.010)
EOM_NOTE = ' Atlas model (Z-Anatomy), with its front end laid on the scanned eyeball'


def radius_along(tm, c, u):
    """how far from c along each unit direction u the surface tm lies (the farthest hit: the outer face)"""
    out = np.full(len(u), np.nan)
    loc, ray, _ = tm.ray.intersects_location(np.repeat(c[None], len(u), 0), u, multiple_hits=True)
    if len(ray):
        d = np.linalg.norm(loc - c, axis=1)
        for k in np.unique(ray): out[k] = d[ray == k].max()
    return out


def lay_muscles(eom, side, old_sclera, sclera, cornea, report=print):
    """The atlas's six muscles of the eye laid on the scanned globe (see the docstring). -> {id: (v, f)}, and a line per muscle"""
    import trimesh
    c, r = sphere(sample_surface(*sclera, 8000)[0]); a = unit(cornea[0].mean(0) - c)
    cu = (cornea[0] - c) / np.linalg.norm(cornea[0] - c, axis=1)[:, None]; theta_l = float(np.degrees(np.arccos(np.clip(cu @ a, -1, 1))).max())   # the limbus: the rim of the cornea, as an angle from the axis
    old_tm, new_tm = trimesh.Trimesh(*old_sclera, process=False), trimesh.Trimesh(*sclera, process=False)
    out = {}
    for m in EOM:
        v, f = eom[f'{m}-{side}']; v = v.copy()
        d = np.linalg.norm(v - c, axis=1); u = (v - c) / d[:, None]
        ra, rs = radius_along(old_tm, c, u), radius_along(new_tm, c, u)
        ok = np.isfinite(ra) & np.isfinite(rs)
        h = d - np.where(ok, ra, d)
        w = np.where(ok, np.clip((LAY_FAR_DRAWN - h) / (LAY_FAR_DRAWN - LAY_NEAR_DRAWN), 0, 1), 0); w = w * w * (3 - 2 * w)
        gap0 = d - np.where(np.isfinite(rs), rs, d)
        near = w > 0.99
        d2 = d - np.where(ok, ra - rs, 0) * w
        d2 = np.where(w > 0, np.maximum(d2, np.where(np.isfinite(rs), rs + CLEAR_DRAWN, d2)), d2)
        v = c + u * d2[:, None]
        line = f'{m}-{side}: within {LAY_NEAR_DRAWN * 1000:.0f} mm of the old globe {near.sum()} points, {gap0[near].mean() * 1000:+.2f} mm off the scanned sclera before (mean; {np.abs(gap0[near]).max() * 1000:.2f} at most)'
        if m in TILLAUX_MM:
            ang = np.degrees(np.arccos(np.clip(((v - c) / np.linalg.norm(v - c, axis=1)[:, None]) @ a, -1, 1)))
            front = near & (ang < np.percentile(ang[near], 8))
            ins = float(ang[near].min()); arc = np.radians(ins - theta_l) * r * 1000
            turn = np.radians(ins - (theta_l + np.degrees(TILLAUX_MM[m] / 1000 / r)))      # + : turn it forwards
            k = unit(np.cross(unit(v[front].mean(0) - c), a))
            K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
            for i in np.nonzero(w > 0)[0]:
                t = turn * w[i]; R = np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
                v[i] = c + R @ (v[i] - c)
            ang2 = np.degrees(np.arccos(np.clip(((v - c) / np.linalg.norm(v - c, axis=1)[:, None]) @ a, -1, 1)))
            line += f'; insertion {arc:.1f} mm behind the limbus, now {np.radians(ang2[near].min() - theta_l) * r * 1000:.1f} (published {TILLAUX_MM[m]})'
        dd = np.linalg.norm(v - c, axis=1); uu = (v - c) / dd[:, None]; rs2 = radius_along(new_tm, c, uu)
        lift = (w > 0) & np.isfinite(rs2) & (dd < rs2 + CLEAR_DRAWN)
        v[lift] = c + uu[lift] * (rs2[lift] + CLEAR_DRAWN)[:, None]                 # (the turn can take a point a little into the sclera)
        gap = np.linalg.norm(v - c, axis=1) - rs2
        # the tendon and the arc of contact: each patch of 1.5 mm across the muscle let down radially until its lowest point
        # touches the sclera, in full over the front SNAP_DRAWN[0] of the muscle, fading out by SNAP_DRAWN[1]
        ang3 = np.degrees(np.arccos(np.clip(uu @ a, -1, 1))); arc_from = np.radians(ang3 - ang3[near].min()) * r
        key = [tuple(k) for k in np.floor(uu * r / 0.0015).astype(int)]; low = {}
        for i in np.nonzero(near)[0]: low[key[i]] = min(low.get(key[i], 9), gap[i])
        ws = np.clip((SNAP_DRAWN[1] - arc_from) / (SNAP_DRAWN[1] - SNAP_DRAWN[0]), 0, 1) * (w > 0)
        drop = np.array([max(0.0, low.get(key[i], CLEAR_DRAWN) - CLEAR_DRAWN) for i in range(len(v))]) * ws
        dd = np.linalg.norm(v - c, axis=1) - drop; v = c + uu * dd[:, None]; gap = dd - rs2
        # the face of the muscle towards the globe: the lowest point of each patch of 1.5 mm across it
        front6 = near & (arc_from < SNAP_DRAWN[0]); cell = np.floor(uu[front6] * r / 0.0015).astype(int); inner = {}
        for key, g in zip(map(tuple, cell), gap[front6]): inner[key] = min(inner.get(key, 9), g)
        inner = np.array(list(inner.values()))
        line += f'; after: its face on the globe over the front {SNAP_DRAWN[0] * 1000:.0f} mm {np.mean(inner) * 1000:.2f} mm off the sclera (mean of {len(inner)} patches; {np.percentile(inner, 95) * 1000:.2f} at the 95th percentile)'
        out[f'{m}-{side}'] = (v, f); report(line)
    return out


KIND = {'sclera': 'outer coat', 'cornea': 'clear window', 'choroid': 'vascular coat', 'retina': 'light-sensitive coat', 'macula-lutea': 'centre of the retina', 'fovea-centralis': 'cones only',
        'optic-disc': 'blind spot', 'vitreous-body': 'clear gel', 'lens': 'lens', 'iris': 'muscular diaphragm', 'ciliary-body': 'vascular coat', 'ciliary-muscle': 'smooth muscle',
        'ciliary-processes': 'make the aqueous humour', 'zonular-fibres': 'fibres', 'aqueous-humour': 'clear fluid'}


def weld(v, f):
    u, inv = np.unique(v.round(7), axis=0, return_inverse=True); f = inv.reshape(-1)[f]
    return u, f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]


def sphere(p):
    A = np.c_[2 * p, np.ones(len(p))]; x = np.linalg.lstsq(A, (p ** 2).sum(1), rcond=None)[0]
    return x[:3], float(np.sqrt(x[3] + x[:3] @ x[:3]))


def frame(sclera, cornea, nasal):
    """centre and radius of the globe, its axes (out through the cornea; towards the optic disc), and how far in front of the centre the cornea reaches"""
    c, r = sphere(sclera); a = unit(cornea.mean(0) - c); n = nasal - c; n = unit(n - a * (n @ a))
    return c, r, np.stack([a, n, np.cross(a, n)]), float(((cornea - c) @ a).max())


def main(work):
    _, prims = read_glb(os.path.join(work, '3d-vh-m-eye-l.glb'))
    by = {}
    for p in prims: by.setdefault(p['name'], []).append((p['v'], p['f']))
    vh = {n[len('VH_M_'):-2]: merge(l) for n, l in by.items()}
    data = json.load(open(os.path.join(HERE, '..', 'data', 'atlas_eye.json')))
    atlas = {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3)) for k, o in data.items()}
    old = json.load(open(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'manifest.json')))['organs']
    small = {}
    for zid, _, key, _, _, keep, _ in PARTS:
        v, f = weld(*vh[key])                                           # the scan's vertices are not shared between triangles: thinning it as it comes tears it
        if len(f) > keep * 1.2: v, f = fast_simplification.simplify(v.astype(np.float64), f.astype(np.int64), target_count=keep, agg=5)
        small[key] = (np.asarray(v, float), np.asarray(f))
    eom_data = json.load(open(os.path.join(HERE, '..', 'data', 'atlas_eom.json')))
    eom = {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3)) for k, o in eom_data.items()}
    w = Writer(); organs, changed, pics = {}, {}, []
    for side in 'lr':
        flip = np.array([1.0, 1, 1]) if side == 'l' else np.array([-1.0, 1, 1])
        part = {k: (v * flip, f if side == 'l' else f[:, ::-1]) for k, (v, f) in small.items()}
        cs, rs, Fs, fs = frame(sample_surface(*part['sclera'], 8000)[0], part['cornea'][0], part['optic_disc'][0].mean(0))
        tv = atlas[f'sclera-{side}'][0]; ct0, _ = sphere(tv)
        nerve_v, nerve_f = atlas[f'optic-nerve-ii-{side}']
        d = np.linalg.norm(nerve_v - ct0, axis=1); end = nerve_v[np.argsort(d)[:12]].mean(0)
        ct, rt, Ft, ft = frame(tv, atlas[f'cornea-{side}'][0], end)
        R = Ft.T @ Fs; t = ct + Ft[0] * (ft - fs)                        # the front of the cornea where the atlas's was
        put = lambda v: (v - cs) @ R.T + t
        placed = {k: (put(v), f) for k, (v, f) in part.items()}
        if side == 'l': placed_l = placed
        gap = cKDTree(sample_surface(*atlas[f'sclera-{side}'], 6000)[0]).query(sample_surface(*placed['sclera'], 6000)[0])[0]
        disc = placed['optic_disc'][0].mean(0); target = disc + unit(disc - t) * 0.0006
        fall = np.clip(1 - np.linalg.norm(nerve_v - end, axis=1) / 0.022, 0, 1); fall = fall * fall * (3 - 2 * fall)
        nv = nerve_v + (target - end) * fall[:, None]
        print(f'{side}: globe {2 * rs * 1000:.1f} mm as scanned (the atlas eye it replaces: {2 * rt * 1000:.1f} mm); its surface lies {gap.mean() * 1000:.2f} mm (mean) inside the old one, {np.percentile(gap, 95) * 1000:.2f} at most (95%); '
              f'the globe\'s centre is {np.linalg.norm(t - ct) * 1000:.2f} mm in front of the old centre; optic nerve end moved {np.linalg.norm(target - end) * 1000:.2f} mm to the disc')
        for zid, name, key, tissue, colour, _, desc in PARTS:
            v, f = placed[key]; z = f'{zid}-{side}'
            w.node(z, [(w.material('tissue_' + tissue), v, vertex_normals(v, f), None, f)])
            lo, hi = src(v.min(0)), src(v.max(0))
            organs[z] = {'id': z, 'name': name, 'source_name': name, 'side': side, 'role': 'organ', 'system': 'nervous', 'parents': E, 'tissue': tissue, 'tissues': [tissue], 'source_material': 'eye-scan',
                         'optional': False, 'tris_source': int(len(vh[key][1])), 'tris': int(len(f)), 'description': desc + SCAN, 'kind': KIND[zid], 'file': 'eye.glb', **({'color': colour} if colour else {}),
                         'bbox': {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]}}
        for z, (mv, mf) in lay_muscles(eom, side, atlas[f'sclera-{side}'], placed['sclera'], placed['cornea']).items():
            w.node(z, [(w.material('tissue_' + old[z]['tissue']), mv, vertex_normals(mv, mf), None, mf)])
            lo, hi = src(mv.min(0)), src(mv.max(0))
            desc = old[z]['description'].split(EOM_NOTE)[0].rstrip()
            ins = f' {TILLAUX_MM[z[:-2]]} mm behind the edge of the cornea (the classic spiral of Tillaux figures; Apt 1980, measuring 100 eyes, found 5.3, 6.8, 6.9 and 7.9 mm for the medial, inferior, lateral and superior recti)' if z[:-2] in TILLAUX_MM else ''
            changed[z] = {'file': 'eye.glb', 'description': desc + EOM_NOTE + (f', its tendon inserting{ins}' if ins else '') + '.',
                          'bbox': {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]}}
            if side == 'l': pics.append((mv, mf, (0.85, 0.3, 0.3)))
        z = f'optic-nerve-ii-{side}'
        w.node(z, [(w.material('tissue_' + old[z]['tissue']), nv, vertex_normals(nv, nerve_f), None, nerve_f)])
        lo, hi = src(nv.min(0)), src(nv.max(0))
        changed[z] = {'file': 'eye.glb', 'bbox': {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]}}
        if side == 'l':
            cut = lambda m: (m[0], m[1][(m[0][m[1]].mean(1) - t) @ Ft[2] < 0])    # the half behind a plane through the axis and the disc
            cols = {'sclera': (0.9, 0.9, 0.85), 'optic_choroid': (0.35, 0.15, 0.1), 'retina': (0.85, 0.55, 0.45), 'lens': (0.7, 0.85, 0.95), 'iris': (0.3, 0.45, 0.6), 'ciliary_muscle': (0.7, 0.25, 0.2), 'cornea': (0.6, 0.8, 0.9), 'optic_disc': (1, 0.9, 0.6), 'macula_lutea': (0.9, 0.7, 0.2), 'suspensory_ligament_of_lens': (0.8, 0.8, 0.7)}
            pics = pics + [(*cut(placed[k]), c) for k, c in cols.items()] + [(nv, nerve_f, (0.9, 0.8, 0.3)), (*cut(atlas[f'sclera-{side}']), (0.3, 0.5, 0.9))]
    w.save(os.path.join(work, 'eye.glb'))
    json.dump({'organs': organs, 'moved': changed}, open(os.path.join(work, 'eye_organs.json'), 'w'))
    print(f'eyes: {len(organs)} structures, {sum(o["tris"] for o in organs.values()):,} triangles (of {sum(o["tris_source"] for o in organs.values()):,} scanned); {len(changed)} optic nerves moved to them; {os.path.getsize(os.path.join(work, "eye.glb")) / 1e6:.1f} MB')
    allv = np.vstack([m[0] for m in pics[6:9]]); lo, hi = allv.min(0) - 0.004, allv.max(0) + 0.004
    preview(os.path.join(work, 'placed.png'), pics[6:], views=('top', 'front', 'left'), box=(lo, hi), height=700)
    scv = placed_l['sclera']
    lo, hi = scv[0].min(0) - 0.006, scv[0].max(0) + np.array([0.006, 0.006, 0.002])
    preview(os.path.join(work, 'muscles.png'), [(*scv, (0.92, 0.9, 0.85))] + pics[:6], views=('top', 'front', 'left', 'side'), box=(lo, hi), height=700)


if __name__ == '__main__':
    main(sys.argv[1])
