"""The lower end of the scanned vagina brought to the midline, and the bulbs of the vestibule (with the bulbospongiosus
over them) seated clear of it. A pass over the shipped female files: only vertex positions (and normals) change, the
triangles are kept (set-positions.mjs).

    cd ../../web
    node scripts/export-meshes.mjs female <work>/f_parts.json --normals vagina-f bulb-of-vestibule-l bulb-of-vestibule-r \
        greater-vestibular-gland-l greater-vestibular-gland-r labium-minus-l labium-minus-r female-urethra \
        crus-of-clitoris-l crus-of-clitoris-r body-of-clitoris glans-of-clitoris
    node scripts/export-meshes.mjs perineal_f <work>/f_muscles.json --normals bulbospongiosus-muscle-l-f \
        bulbospongiosus-muscle-r-f ischiocavernosus-muscle-l-f ischiocavernosus-muscle-r-f perineal-body-f \
        urethrovaginal-sphincter-f compressor-urethrae-f external-urethral-sphincter-f deep-transverse-perineal-muscle-l-f \
        deep-transverse-perineal-muscle-r-f superficial-transverse-perineal-muscle-l-f superficial-transverse-perineal-muscle-r-f
    node scripts/export-meshes.mjs integumentary.f <work>/f_skin.json --normals vaginal-orifice vestibule-of-vagina \
        labium-majus-l labium-majus-r urogenital-region-l urogenital-region-r external-urethral-orifice prepuce-of-clitoris
    python3 vagina_midline.py <work>              writes <work>/{female,perineal_f,integumentary.f}_pos.json and the report
    node scripts/set-positions.mjs female <work>/female_pos.json      (and perineal_f, integumentary.f)
    python3 vagina_midline.py <work> --manifest   then sets the moved structures' boxes in the manifest

Why. The Visible Human Female's vagina, registered with her pelvis (vhf.py), ends about 6.4 mm right of the midline
(the centre of its lowest 4 mm, x = -6.4 mm), while everything built round its opening is symmetric about x = 0: the
vestibule, its opening, the labia minora and the bulbs (female_parts.py, perineum.py). So its lower end ran through the
right bulb (113 of its points inside) and the base of the right labium minus, and the opening cut in the midline led
sideways into it (mskext MX9-A). In life the vagina opens in the midline of the vestibule, behind the urethral opening, and
the bulbs lie on either side of its opening, outside its wall (Gray's Anatomy and Moore's Clinically Oriented Anatomy,
female perineum, as the reviewing panel cited them).

What is done.
- The vagina: every point is moved sideways (x only) by VAG_SHIFT at and below VAG_HOLD above its lowest point, falling
  smoothly (a smoothstep) to nothing VAG_FALL higher; above that the scan is untouched. Nothing is scaled: each
  cross-section keeps its scanned shape and size, it is only carried to the midline.
- The funnel from the opening in the floor of the vestibule (perineum.py, orifice()) to the canal: its points are moved
  by the same field, except its rim, which is the cut in the skin and stays where it is (found as the points it shares
  with the vestibule's floor), so the opening and the skin still meet and the funnel now runs straight up.
- Centred, the canal is still wider (about 22 mm, 9 mm above its end) than the room the bulbs were drawn to leave
  between them (about 17 mm there). The bulbs are drawn, not scanned, so they give way, not the scan: each bulb and its
  bulbospongiosus are moved outwards by BULB_OUT where they lie beside the canal, fading out over BULB_FADE in height and
  front to back, and towards the midline (so the bulbs' joined front ends at the clitoris, their back ends at the greater
  vestibular glands and the muscle's ends in the perineal body do not move).
Every size is _DRAWN. The clearances before and after are measured on the meshes and reported.
"""
import json, os, sys
import numpy as np

# ---- the vagina (metres)
VAG_SHIFT_DRAWN = 0.0064      # the measured offset of its lowest 4 mm (x = -6.4 mm, mskext MX9-A), undone: +6.4 mm to the body's left
VAG_HOLD_DRAWN = 0.010        # the lowest 10 mm carried whole ...
VAG_FALL_DRAWN = 0.015        # ... then the move falls to nothing over 15 mm: 25 mm of the canal bent in all
# ---- the bulbs and the bulbospongiosus
BULB_OUT_DRAWN = 0.003        # outwards (away from the midline) beside the canal
BULB_Y_DRAWN = (0.7300, 0.7500)  # the heights moved whole (from 1.6 mm above the canal's lowest point to 21.6 mm above it) ...
BULB_Z_DRAWN = (-0.004, 0.013)   # ... and front to back (the canal's depth, z -2 to 10.5 mm, with a margin)
BULB_FADE_DRAWN = 0.006       # the move fades to nothing over this, above, below and behind ...
BULB_FADE_FRONT_DRAWN = 0.012  # ... and over this in front, where the bulb runs on forwards to the clitoris (so it bends gently)
BULB_MID_DRAWN = (0.002, 0.005)  # and from nothing at this far from the midline to all of it at this far
MOVE_BULBS = ('bulb-of-vestibule-l', 'bulb-of-vestibule-r', 'bulbospongiosus-muscle-l-f', 'bulbospongiosus-muscle-r-f')


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def vag_field(y_low):
    """the vagina's move: x only, a function of height"""
    def f(p):
        d = np.zeros_like(p)
        d[:, 0] = VAG_SHIFT_DRAWN * (1 - smooth(y_low + VAG_HOLD_DRAWN, y_low + VAG_HOLD_DRAWN + VAG_FALL_DRAWN, p[:, 1]))
        return d
    return f


def bulb_field(p):
    """the bulbs' and bulbospongiosus' move: outwards beside the canal"""
    (y0, y1), (z0, z1), F = BULB_Y_DRAWN, BULB_Z_DRAWN, BULB_FADE_DRAWN
    w = smooth(y0 - F, y0, p[:, 1]) * (1 - smooth(y1, y1 + F, p[:, 1])) * smooth(z0 - F, z0, p[:, 2]) * (1 - smooth(z1, z1 + BULB_FADE_FRONT_DRAWN, p[:, 2]))
    w = w * smooth(*BULB_MID_DRAWN, np.abs(p[:, 0]))
    d = np.zeros_like(p)
    d[:, 0] = np.sign(p[:, 0]) * BULB_OUT_DRAWN * w
    return d


def move(v, n, field, keep=None):
    """v moved by the field; n turned by the inverse transpose of its Jacobian (by differences); keep: points not moved"""
    d = field(v)
    if keep is not None: d[keep] = 0
    h = 1e-5
    J = np.repeat(np.eye(3)[None], len(v), 0)
    for k in range(3):
        e = np.zeros(3); e[k] = h
        dk = (field(v + e) - field(v - e)) / (2 * h)
        if keep is not None: dk[keep] = 0
        J[:, :, k] += dk
    n2 = None
    if n is not None:
        n2 = np.einsum('nji,nj->ni', np.linalg.inv(J), n)       # (J^-T n)
        n2 /= np.maximum(np.linalg.norm(n2, axis=1, keepdims=True), 1e-12)
    return v + d, n2


def clearances(M, report, tag):
    """the vagina against the structures round its lower end: points of it inside each closed one, and the nearest distance
    (negative: how deep the deepest point lies inside)"""
    import trimesh
    from trimesh.proximity import signed_distance
    vag = M['vagina-f']; low = vag[0][:, 1] < vag[0][:, 1].min() + 0.04
    out = []
    for k in ('bulb-of-vestibule-l', 'bulb-of-vestibule-r', 'bulbospongiosus-muscle-l-f', 'bulbospongiosus-muscle-r-f', 'labium-minus-l', 'labium-minus-r', 'female-urethra', 'urethrovaginal-sphincter-f', 'deep-transverse-perineal-muscle-l-f', 'deep-transverse-perineal-muscle-r-f', 'perineal-body-f'):
        m = trimesh.Trimesh(M[k][0] * 1000, M[k][1], process=False)
        s = signed_distance(m, vag[0][low] * 1000)             # > 0 inside
        vm = trimesh.Trimesh(vag[0] * 1000, vag[1], process=False)
        _, dd, _ = trimesh.proximity.closest_point(vm, m.vertices)
        clear = -s.max() if s.max() > 0 else min(-s.max(), dd.min())
        out.append((k, int((s > 0).sum()), clear))
        report(f'  {tag}: vagina against {k}: {int((s > 0).sum())} of its points inside, {"clear by" if clear > 0 else "into it by"} {abs(clear):.1f} mm')
    return out


def skin_gap(M, S, report, tag):
    """how far the moved drawn parts lie from the skin and mucosa of the vulva, and from their neighbours"""
    from scipy.spatial import cKDTree
    skin = np.concatenate([S[k][0] for k in ('vestibule-of-vagina', 'labium-majus-l', 'labium-majus-r', 'urogenital-region-l', 'urogenital-region-r', 'prepuce-of-clitoris')])
    t = cKDTree(skin)
    for k in MOVE_BULBS:
        report(f'  {tag}: {k} nearest the skin or mucosa {t.query(M[k][0])[0].min() * 1000:.1f} mm')
    import trimesh
    for a, b in (('bulb-of-vestibule-l', 'greater-vestibular-gland-l'), ('bulb-of-vestibule-r', 'greater-vestibular-gland-r'), ('bulb-of-vestibule-l', 'body-of-clitoris'), ('bulb-of-vestibule-l', 'crus-of-clitoris-l'), ('bulb-of-vestibule-r', 'crus-of-clitoris-r'), ('bulbospongiosus-muscle-l-f', 'ischiocavernosus-muscle-l-f'), ('bulbospongiosus-muscle-r-f', 'ischiocavernosus-muscle-r-f'), ('bulbospongiosus-muscle-l-f', 'bulb-of-vestibule-l'), ('bulbospongiosus-muscle-r-f', 'bulb-of-vestibule-r')):
        d = cKDTree(M[b][0]).query(M[a][0])[0].min()
        inside = trimesh.Trimesh(M[b][0], M[b][1], process=False).contains(M[a][0]).sum()
        report(f'  {tag}: {a} to {b}: nearest {d * 1000:.1f} mm, {inside} of its points inside it')


def main(work, manifest=False):
    load = lambda f: json.load(open(os.path.join(work, f)))
    P, Mu, S = load('f_parts.json'), load('f_muscles.json'), load('f_skin.json')
    arr = lambda r: (np.array(r['v'], float).reshape(-1, 3), np.array(r['t'], int).reshape(-1, 3), np.array(r['n'], float).reshape(-1, 3) if 'n' in r else None)
    M = {k: arr(r) for k, r in {**P, **Mu}.items()}
    SK = {k: arr(r) for k, r in S.items()}
    lines = []
    report = lambda s: (print(s), lines.append(s))
    vag = M['vagina-f'][0]; y_low = vag[:, 1].min()
    end = vag[vag[:, 1] < y_low + 0.004]
    report(f'vagina: lowest point y = {y_low * 1000:.1f} mm; its lowest 4 mm centred at x = {end[:, 0].mean() * 1000:.1f} mm (midline 0)')
    if manifest:
        return set_boxes(work, report)
    before = clearances(M, report, 'before')
    skin_gap(M, SK, report, 'before')
    vf = vag_field(y_low)
    out = {'female': {}, 'perineal_f': {}, 'integumentary.f': {}}
    v, n = move(*[M['vagina-f'][i] for i in (0, 2)], vf)
    M['vagina-f'] = (v, M['vagina-f'][1], n); out['female']['vagina-f'] = (v, n)
    end = v[v[:, 1] < y_low + 0.004]
    report(f'vagina moved: its lowest 4 mm now centred at x = {end[:, 0].mean() * 1000:.1f} mm; points moved {np.count_nonzero(np.abs(v - vag).sum(1) > 1e-7)} of {len(v)}')
    for k in MOVE_BULBS:
        v0, f0, n0 = M[k]; v, n = move(v0, n0, bulb_field)
        M[k] = (v, f0, n); out['female' if k.startswith('bulb-of') else 'perineal_f'][k] = (v, n)
        report(f'{k}: moved outwards by up to {np.abs(v - v0).max() * 1000:.1f} mm ({np.count_nonzero(np.abs(v - v0).sum(1) > 1e-7)} of {len(v)} points)')
    # the funnel of the vaginal opening: all but its rim (the points it shares with the floor of the vestibule)
    from scipy.spatial import cKDTree
    ov, of, on = SK['vaginal-orifice']
    rim = cKDTree(SK['vestibule-of-vagina'][0]).query(ov)[0] < 2e-5
    v, n = move(ov, on, vf, keep=rim)
    out['integumentary.f']['vaginal-orifice'] = (v, n); SK['vaginal-orifice'] = (v, of, n)
    report(f'vaginal opening: {rim.sum()} rim points kept on the cut in the skin, {np.count_nonzero(np.abs(v - ov).sum(1) > 1e-7)} of the funnel\'s {len(v)} points moved')
    rimc = ov[rim].mean(0); deep = v[~rim]; top = deep[deep[:, 1] > deep[:, 1].max() - 0.002].mean(0)
    report(f'  the funnel from the opening (centre x {rimc[0] * 1000:.1f} mm) to its deep end (centre x {top[0] * 1000:.1f} mm, {(top[1] - rimc[1]) * 1000:.1f} mm higher)')
    after = clearances(M, report, 'after')
    skin_gap(M, SK, report, 'after')
    for f, d in out.items():
        json.dump({k: {'v': [round(float(x), 6) for x in v.ravel()], 'n': [round(float(x), 5) for x in n.ravel()]} for k, (v, n) in d.items()}, open(os.path.join(work, f'{f}_pos.json'), 'w'))
    open(os.path.join(work, 'vagina_midline.log'), 'w').write('\n'.join(lines) + '\n')
    return before, after


def set_boxes(work, report):
    """the manifest's boxes of the moved structures, from the files as they now are (export-meshes again into
    <work>/now_*.json); kept in the manifest's own frame (x, -z, y), to 0.1 mm, as the pipeline writes them"""
    man = os.path.join(HERE_WEB, 'public', 'assets', 'manifest.json')
    m = json.load(open(man))
    for f in ('now_parts.json', 'now_muscles.json', 'now_skin.json'):
        for k, r in json.load(open(os.path.join(work, f))).items():
            v = np.array(r['v']).reshape(-1, 3); lo, hi = v.min(0), v.max(0)
            box = {'min': [round(float(lo[0]), 4), round(float(-hi[2]), 4), round(float(lo[1]), 4)], 'max': [round(float(hi[0]), 4), round(float(-lo[2]), 4), round(float(hi[1]), 4)]}
            old = m['organs'][k].get('bbox')
            if old != box: report(f'manifest {k}: bbox {old} -> {box}')
            m['organs'][k]['bbox'] = box
    s = json.dumps(m, indent=1)
    assert json.loads(s) == m
    open(man, 'w').write(s)


HERE_WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web')

if __name__ == '__main__':
    main(sys.argv[1], '--manifest' in sys.argv)
