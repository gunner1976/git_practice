"""Parts of the gut the atlas leaves out or runs together, on the atlas's own organs.

    python3 build.py <work dir>     <work>/bp3d/ holds BodyParts3D's OBJ files (FJ*.obj, listed below)
                                    writes <work>/gut.glb, gut_organs.json and pictures
    python3 install.py <work dir>   then:  cd ../../web && node scripts/remove-organs.mjs digestive $(cat <work>/gut_remove.txt)
                                           && node scripts/optimize.mjs gut

The atlas (Z-Anatomy) was made from BodyParts3D (Database Center for Life Science, Japan; CC BY 4.0 since 2025), and
its meshes are BodyParts3D's, smoothed and a little moved. Where the atlas has run two organs into one mesh, or named a
mesh differently, BodyParts3D's own pieces say where one ends and the next begins:

  - the atlas's "Ascending colon" is BodyParts3D's, which includes the caecum: it is cut at the ileocaecal junction
    (the upper lip of the valve) into the caecum and the ascending colon;
  - the atlas's "Jejunum" is the whole small intestine after the duodenum (BodyParts3D's 23 pieces of jejunum and 31 of
    ileum): each point goes with the nearer kind of piece, so the mesh splits into jejunum and ileum;
  - the terminal ileum, where the ileum opens into the caecum, is BodyParts3D's own piece ("Ileocecal junction",
    FJ2599), which the atlas left out;
  - the atlas's "Sigmoid colon" is BodyParts3D's "Rectum" (FJ2571, FMA14544): it is named the rectum here (male body),
    and the sigmoid loop, which BodyParts3D and the atlas keep at the end of the descending colon, is cut from it where
    the colon turns in towards the midline over the pelvic brim;
  - the atlas's "Bile duct" runs from the porta hepatis to the duodenum: it is cut where the cystic duct joins, into the
    common hepatic duct and the (common) bile duct.

Modelled here to published sizes, because no open model has them (each description says so; sizes below):
the cystic duct (BodyParts3D's does not meet this gallbladder: drawn instead), the ileocaecal valve, the pyloric
sphincter, the internal anal sphincters (both bodies), the hepatopancreatic ampulla and the sphincter of Oddi.
"""
import json, os, sys
import numpy as np
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'skin'))
from common import merge, preview
from wrap import vertex_normals
from glbwrite import Writer
from female_parts import tube, spline, join

unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
src = lambda p: [p[0], -p[2], p[1]]
BP = ' From BodyParts3D (DBCLS, CC BY 4.0), the model the atlas was made from.'
ATLAS = ' Atlas model (Z-Anatomy, from BodyParts3D).'
MODELLED = ' Modelled on the atlas\'s organs to published sizes; not from a scan, so its exact shape is approximate.'

# ---- BodyParts3D pieces (FJ file ids; names as in its part lists)
JEJUNUM = [f'FJ{i}' for i in range(2606, 2629)]                       # proximal, middle and distal parts of jejunum
ILEUM = [f'FJ{i}' for i in range(2574, 2599)] + [f'FJ{i}' for i in range(2600, 2606)]   # proximal, middle and distal parts of ileum
TERMINAL_ILEUM = 'FJ2599'                                             # "Ileocecal junction" (partof tree: cecum; wall of ileum)
ASC_COLON = 'FJ2566'

# ---- sizes (metres). Sources: Gray's Anatomy 42e (gut chapters) unless named; *_DRAWN is chosen, inside what is published
CYSTIC_DUCT_R = 0.0015          # the cystic duct: about 3 mm across, 2 to 4 cm long (Gray's)
CHD_LENGTH_DRAWN = 0.030        # the common hepatic duct, from the porta to the cystic duct: 3 cm (published about 2.5 to 4 cm)
PYLORUS_WALL_DRAWN = 0.004      # the thickened circular muscle of the pylorus, 4 mm deep (adult pyloric muscle is a few mm; in
                                # infants over 3 to 4 mm is pyloric stenosis, Hernanz-Schulman 2003, Radiology 227:319)
PYLORUS_WIDTH_DRAWN = 0.008     # and 8 mm along the gut
IAS_THICK = 0.0025              # internal anal sphincter: mean maximum thickness 1.8 (women) to 1.9 mm (men) on endoanal ultrasound (Sultan et al. 1994, Clin Radiol 49:368); drawn 2.5 mm (it thickens with age)
IAS_LENGTH = 0.030              # and about 3 cm long: the upper three quarters of the anal canal
OUTSIDE_DRAWN = 0.0004          # how far a sphincter's inner face is kept outside the wall it wraps
AMPULLA_R_DRAWN = 0.0025        # the common channel of the bile and pancreatic ducts, 5 mm across, dilated
ODDI_LENGTH_DRAWN = 0.010       # the sphincter of Oddi: about 6 to 10 mm long round the ends of the two ducts and the ampulla (Boyden 1957)
ODDI_THICK_DRAWN = 0.0015
VALVE_TUBE_DRAWN = 0.0028       # the lips of the ileocaecal valve: folds 5 to 6 mm thick
VALVE_SLIT_DRAWN = 0.45         # the opening a horizontal slit: its height this share of its width


def read_obj(path):
    v, f = [], []
    for line in open(path):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('f '): f.append([int(x.split('/')[0]) - 1 for x in line.split()[1:4]])
    return np.array(v), np.array(f)


to_app = lambda m: np.c_[m[:, 0], m[:, 2], -m[:, 1]] / 1000.0


def shift_onto(moving, fixed, rounds=40, limit=None):
    """the translation that lays the points `moving` on `fixed` (nearest points, repeated)"""
    t = cKDTree(fixed); off = fixed.mean(0) - moving.mean(0) if limit is None else np.zeros(3)
    for _ in range(rounds):
        step = (fixed[t.query(moving + off)[1]] - (moving + off)).mean(0); off += step
        if limit is not None and np.linalg.norm(off) > limit: off *= limit / np.linalg.norm(off)
    return off, t.query(moving + off)[0].mean()


def submesh(v, f, keep):
    """the faces `keep` (a mask) as a mesh of its own"""
    f = f[keep]; used = np.unique(f); remap = -np.ones(len(v), int); remap[used] = np.arange(len(used))
    return v[used], remap[f]


def face_adjacency(f):
    from collections import defaultdict
    edge = defaultdict(list)
    for i, t in enumerate(f):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): edge[(min(a, b), max(a, b))].append(i)
    nb = [[] for _ in range(len(f))]
    for faces in edge.values():
        for a in faces:
            for b in faces:
                if a != b: nb[a].append(b)
    return nb


def smooth_labels(lab, nb, rounds=4):
    lab = lab.copy()
    for _ in range(rounds):
        new = lab.copy()
        for i, n in enumerate(nb):
            if n:
                vals, cnt = np.unique(lab[n + [i]], return_counts=True); new[i] = vals[np.argmax(cnt)]
        lab = new
    return lab


def centreline(v, f, a, b, radius):
    """a line down the middle of a tube-shaped mesh from near a to near b: the shortest way over its surface, each point
    then moved to the middle of the mesh's points around it"""
    from scipy.sparse import csr_matrix
    from scipy.sparse.csgraph import dijkstra
    u, inv = np.unique(np.round(v, 6), axis=0, return_inverse=True); v, f = u, inv.reshape(-1)[f]   # (welded: the exported mesh may repeat its corners)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); w = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1)
    g = csr_matrix((w, (e[:, 0], e[:, 1])), shape=(len(v), len(v)))
    t = cKDTree(v); ia, ib = t.query(a)[1], t.query(b)[1]
    _, pred = dijkstra(g, directed=False, indices=ia, return_predecessors=True)
    chain = [ib]
    while chain[-1] != ia and pred[chain[-1]] >= 0: chain.append(pred[chain[-1]])
    p = v[chain[::-1]]
    keep = [p[0]]
    for q in p[1:]:
        if np.linalg.norm(q - keep[-1]) > radius * 0.6: keep.append(q)
    out = np.array([v[t.query_ball_point(q, radius * 1.6)].mean(0) for q in keep])
    for _ in range(3): out[1:-1] = (out[:-2] + 2 * out[1:-1] + out[2:]) / 4
    return out


def sleeve(path, r_in, r_out, sides=16):
    """a hollow cuff along a path: an inner and an outer wall joined at both ends (radii per point or one each)"""
    n = len(path); r_in = np.broadcast_to(np.asarray(r_in, float), (n,)); r_out = np.broadcast_to(np.asarray(r_out, float), (n,))
    vi, fi = tube(path, r_in, sides); vo, fo = tube(path, r_out, sides)
    vi, vo = vi[:n * sides], vo[:n * sides]                            # the tube's walls without their end caps
    walls = lambda: [[i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides] for i in range(n - 1) for k in range(sides)] + \
                    [[i * sides + k, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k] for i in range(n - 1) for k in range(sides)]
    W = np.array(walls()); fo2 = W; fi2 = W[:, ::-1] + n * sides
    ends = []
    for i in (0, n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            q = [[a, b + n * sides, b], [a, a + n * sides, b + n * sides]]
            ends += q if i == n - 1 else [t[::-1] for t in q]
    return tidy(np.vstack([vo, vi]), np.vstack([fo2, fi2, np.array(ends)]))


def tidy(v, f):
    """every face of a closed shape turned outwards"""
    import trimesh
    m = trimesh.Trimesh(v, f, process=False); m.fix_normals()
    return np.asarray(m.vertices), np.asarray(m.faces)


def torus(c, n, rx, ry, tube_r, xdir, seg=40, sides=10):
    """an elliptical ring round c in the plane across n (rx along xdir, ry across it)"""
    n = unit(n); x = unit(xdir - n * (xdir @ n)); y = np.cross(n, x)
    ang = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    ring = c + np.outer(np.cos(ang) * rx, x) + np.outer(np.sin(ang) * ry, y)
    path = np.vstack([ring, ring[:1]])
    v, f = tube(path, tube_r, sides, up=n)
    return v, f


def run_length(p): return np.linalg.norm(np.diff(p, axis=0), axis=1).sum()


def main(work, report=print):
    data = json.load(open(os.path.join(HERE, '..', 'data', 'atlas_gut.json')))
    A = {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3)) for k, o in data.items()}
    bp = lambda i: (lambda vf: (to_app(vf[0]), vf[1]))(read_obj(os.path.join(work, 'bp3d', i + '.obj')))
    old = json.load(open(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'manifest.json')))['organs']
    built = {}                                                         # id -> (name, parents, tissue, (v, f), description, extra)
    renamed = {}                                                       # atlas ids whose mesh changes or moves here
    pics = []

    # ---------------- the caecum and the terminal ileum
    av, af = A['ascending-colon']
    off, res = shift_onto(bp(ASC_COLON)[0], av)
    report(f'BodyParts3D ascending colon on the atlas\'s: {res * 1000:.1f} mm apart (mean) after a shift of {np.round(off * 1000, 1).tolist()} mm')
    ti_v, ti_f = bp(TERMINAL_ILEUM); ti_v = ti_v + off
    colon = cKDTree(av)
    inside = colon.query(ti_v)[0] < 0.004                               # the end of the terminal ileum that reaches the colon
    end_c = ti_v[inside].mean(0)
    far = ti_v[np.argmax(np.linalg.norm(ti_v - end_c, axis=1))]
    y_cut = float(ti_v[inside][:, 1].max())                             # the upper lip of the valve
    cent = av[af].mean(1)
    lowest = av[:, 1].min()
    caecum = cent[:, 1] < y_cut
    report(f'caecum: the ascending colon cut {(y_cut - lowest) * 1000:.0f} mm above its lowest point (published: about 6 cm long), {caecum.sum()} of {len(af)} faces')
    built['caecum'] = ('Caecum', ['Large intestine.g', 'Digestive canal.g', 'Digestive system.g'], 'mucosa', submesh(av, af, caecum),
                       'The blind pouch at the start of the large intestine, in the right iliac fossa, below the opening of the ileum. The vermiform appendix hangs from its back and inner side, where the three taeniae coli meet; chyme enters it through the ileocaecal valve and starts up the ascending colon. About 6 cm long and 7.5 cm wide.' + ATLAS + ' Cut from the atlas\'s ascending colon at the ileocaecal junction, as BodyParts3D marks it.', {})
    renamed['ascending-colon'] = submesh(av, af, ~caecum)

    # ---------------- jejunum and ileum
    jv, jf = A['jejunum']
    pieces = [(i, 'j') for i in JEJUNUM] + [(i, 'i') for i in ILEUM]
    P = {i: bp(i)[0] + off for i, _ in pieces}
    g_off, g_res = shift_onto(np.vstack(list(P.values())), jv)
    report(f'BodyParts3D jejunum and ileum on the atlas\'s "Jejunum": {g_res * 1000:.1f} mm apart (mean) after a further shift of {np.round(g_off * 1000, 1).tolist()} mm')
    pts, kind = [], []
    for i, k in pieces:
        p = P[i] + g_off; o2, _ = shift_onto(p, jv, rounds=15, limit=0.012); pts.append(p + o2); kind += [k] * len(p)
    pts = np.vstack(pts); kind = np.array(kind)
    lab_v = kind[cKDTree(pts).query(jv)[1]]
    lab_f = np.array([1 if (lab_v[t] == 'i').sum() >= 2 else 0 for t in jf])
    lab_f = smooth_labels(lab_f, face_adjacency(jf))
    il_area = lambda m: np.linalg.norm(np.cross(jv[jf[m][:, 1]] - jv[jf[m][:, 0]], jv[jf[m][:, 2]] - jv[jf[m][:, 0]]), axis=1).sum() / 2
    report(f'small intestine split: ileum {il_area(lab_f == 1) / il_area(lab_f >= 0) * 100:.0f} % of the atlas mesh\'s surface (published: about three fifths of the length)')
    renamed['jejunum'] = submesh(jv, jf, lab_f == 0)
    built['ileum'] = ('Ileum', ['Small intestine.g', 'Digestive canal.g', 'Digestive system.g'], 'mucosa', submesh(jv, jf, lab_f == 1),
                      'The last and longest part of the small intestine, about three fifths of the small intestine after the duodenum (about 3 m in life; 6 m or more measured after death), mostly low in the abdomen and in the pelvis. Compared with the jejunum its wall is thinner, its folds fewer, and it has Peyer\'s patches (lymphoid tissue). It absorbs what the jejunum leaves, and it alone takes up vitamin B12 (bound to intrinsic factor) and the bile salts, which return to the liver.' + ATLAS + ' The atlas runs the jejunum and ileum together as one mesh; they are parted here where BodyParts3D\'s pieces of each lie, so the boundary is approximate (in life there is no sharp one).', {})
    gap_ti = cKDTree(jv[np.unique(jf[lab_f == 1])]).query(far)[0]
    report(f'terminal ileum: {run_length(centreline(ti_v, ti_f, far, end_c, 0.01)) * 1000:.0f} mm long; its free end {gap_ti * 1000:.1f} mm from the atlas\'s ileum')
    built['terminal-ileum'] = ('Terminal ileum', ['Ileum', 'Small intestine.g', 'Digestive canal.g', 'Digestive system.g'], 'mucosa', (ti_v, ti_f),
                               'The last few centimetres of the ileum, rising out of the pelvis to open into the caecum through the ileocaecal valve. It is where Crohn\'s disease most often starts, and where vitamin B12 and bile salts are absorbed.' + BP + ' Its piece "ileocecal junction" (FJ2599), which the atlas left out; moved onto the atlas\'s colon as BodyParts3D\'s ascending colon is.', {})

    # ---------------- the ileocaecal valve
    ax = unit(end_c - ti_v[~inside].mean(0)) if (~inside).any() else unit(end_c - far)
    ring = ti_v[inside]
    rr = np.linalg.norm((ring - end_c) - np.outer((ring - end_c) @ ax, ax), axis=1).mean()
    cv = colon.query(end_c)[1]; wall = av[cv]
    valve_c = wall + ax * 0.002
    built['ileocaecal-valve'] = ('Ileocaecal valve', ['Caecum', 'Large intestine.g', 'Digestive canal.g', 'Digestive system.g'], 'mucosa',
                                 torus(valve_c, ax, max(rr, 0.008), max(rr, 0.008) * VALVE_SLIT_DRAWN, VALVE_TUBE_DRAWN, np.array([0.0, 0, 1])),
                                 'Two lips (upper and lower) where the terminal ileum opens into the caecum, round a slit-like opening. It is usually closed; it opens when a wave of peristalsis in the ileum arrives (more so after a meal: the gastroileal reflex, through gastrin) and lets chyme into the caecum, a few millilitres at a time, and it keeps the bacteria-rich contents of the colon from going back.' + MODELLED + f' Lips about {2 * VALVE_TUBE_DRAWN * 1000:.0f} mm thick round an opening as wide as the ileum.', {})
    report(f'ileocaecal valve: round an opening {2 * max(rr, 0.008) * 1000:.0f} mm wide, {np.linalg.norm(valve_c - end_c) * 1000:.1f} mm from where the ileum meets the colon wall')

    # ---------------- the pyloric sphincter
    sv, sf = A['stomach']; dv, df = A['duodenum']
    near = cKDTree(dv).query(sv)[0]
    ring = sv[near < np.percentile(near, 1.5)]
    c0 = ring.mean(0); _, _, vt = np.linalg.svd(ring - c0); n = vt[2]
    if (sv[np.linalg.norm(sv - c0, axis=1) < 0.05].mean(0) - c0) @ n > 0: n = -n           # n: from the stomach into the duodenum
    both = np.vstack([sv, dv]); m = (np.abs((both - c0) @ n) < 0.003) & (np.linalg.norm(both - c0, axis=1) < 0.018)
    rad = np.linalg.norm((both[m] - c0) - np.outer((both[m] - c0) @ n, n), axis=1)
    r_p = float(np.percentile(rad, 25))                                  # the narrow canal, not the antrum swelling beside it
    path = np.array([c0 - n * (PYLORUS_WIDTH_DRAWN * 1.1 - k * PYLORUS_WIDTH_DRAWN / 6) for k in range(7)])   # mostly on the stomach's side: the pylorus is the stomach's
    built['pyloric-sphincter'] = ('Pyloric sphincter', ['Stomach', 'Digestive canal.g', 'Digestive system.g'], 'muscle', sleeve(path, r_p + OUTSIDE_DRAWN, r_p + OUTSIDE_DRAWN + PYLORUS_WALL_DRAWN),
                                  'The thickened ring of circular smooth muscle at the outlet of the stomach (the pylorus), into the duodenum. It lets chyme through a few millilitres at a time, only once the antrum has ground it fine; fat and acid in the duodenum slow emptying through CCK, secretin and the enterogastric reflex. In infants its overgrowth (pyloric stenosis) causes projectile vomiting.' + MODELLED + f' A ring {PYLORUS_WALL_DRAWN * 1000:.0f} mm thick and {PYLORUS_WIDTH_DRAWN * 1000:.0f} mm long round the atlas\'s gut, where its stomach meets its duodenum.', {})
    report(f'pyloric sphincter: where the stomach meets the duodenum (they are {near.min() * 1000:.1f} mm apart at the closest), the gut there {2 * r_p * 1000:.0f} mm across')

    # ---------------- internal anal sphincters (the male canal is in-house: perineum.py; the female's from the Visible Human Female)
    for zid, canal, sex in (('internal-anal-sphincter', 'anal-canal', 'm'), ('internal-anal-sphincter-f', 'anal-canal-f', 'f')):
        if canal not in A: continue
        cv_, cf_ = A[canal]; c = cv_.mean(0); _, _, vt = np.linalg.svd(cv_ - c); a = vt[0] * (1 if vt[0][1] > 0 else -1)   # up the canal
        t = (cv_ - c) @ a; top = t.max(); lo_ = top - IAS_LENGTH
        ys = np.linspace(lo_, top, 9); path, radii = [], []
        for y in ys:
            m = np.abs(t - y) < 0.003
            q = cv_[m] if m.sum() > 6 else cv_
            cc = q.mean(0); path.append(cc); radii.append(np.percentile(np.linalg.norm((q - cc) - np.outer((q - cc) @ a, a), axis=1), 90))
        path, radii = np.array(path), np.array(radii)
        built[zid] = ('Internal anal sphincter', ['Anal canal', 'Large intestine.g', 'Digestive canal.g', 'Digestive system.g'], 'muscle',
                      sleeve(path, radii + OUTSIDE_DRAWN, radii + OUTSIDE_DRAWN + IAS_THICK),
                      'The thickened end of the circular smooth muscle of the gut, round the upper three quarters of the anal canal, inside the external sphincter. It is involuntary and keeps the canal closed at rest (most of the resting pressure). When faeces stretch the rectum it relaxes by reflex (the rectoanal inhibitory reflex), and the voluntary external sphincter then decides.' + MODELLED + f' Drawn {IAS_THICK * 1000:.1f} mm thick and {IAS_LENGTH * 100:.0f} cm long (on endoanal ultrasound it is about 2 mm thick in healthy adults, Sultan et al. 1994, and thickens with age).',
                      {'sex': sex, **({'frame': 'f'} if sex == 'f' else {})})
        report(f'{zid}: round the {canal}, {2 * radii.mean() * 1000:.0f} mm across on average')

    # ---------------- bile ducts: cystic duct (drawn), common hepatic and bile ducts (the atlas's, cut), ampulla, sphincter of Oddi
    bv, bf = A['bile-duct']; gv, gf = A['gallbladder']
    top, low = bv[bv[:, 1].argmax()], bv[bv[:, 1].argmin()]
    cl = centreline(bv, bf, top, low, 0.003)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(cl, axis=0), axis=1))])
    j = int(np.argmin(np.abs(s - CHD_LENGTH_DRAWN))); J = cl[j]
    report(f'bile duct: {s[-1] * 1000:.0f} mm from the porta to its end; the cystic duct joins {CHD_LENGTH_DRAWN * 1000:.0f} mm down')
    lab = np.array([np.argmin(np.linalg.norm(cl - p, axis=1)) <= j for p in bv[bf].mean(1)])
    built['common-hepatic-duct'] = ('Common hepatic duct', ['Extrahepatic bile ducts.g', 'Digestive system.g'], 'liver', submesh(bv, bf, lab),
                                    'Formed at the porta hepatis by the right and left hepatic ducts, it carries bile down from the liver for about 3 cm until the cystic duct joins it; from there on it is the (common) bile duct.' + ATLAS + ' Cut from the atlas\'s bile duct where the cystic duct is drawn to join.', {})
    renamed['bile-duct'] = submesh(bv, bf, ~lab)
    # the cystic duct: from the neck of the gallbladder (its point nearest the duct, high up) down beside the duct to J
    gtree = cKDTree(gv); dgb = gtree.query(cl[:j + 1])[0]; k = int(np.argmin(dgb))
    neck = gv[gtree.query(cl[k])[1]]
    gcen = gv.mean(0); start = neck + unit(neck - gcen) * 0.001
    side = unit(np.cross(cl[min(j + 1, len(cl) - 1)] - cl[max(j - 1, 0)], [0, 0, 1.0]))
    if side @ (neck - J) < 0: side = -side
    mid = (start + J) / 2 + side * 0.004
    cd = spline([start, mid, J + side * 0.0012], per=10)
    built['cystic-duct'] = ('Cystic duct', ['Extrahepatic bile ducts.g', 'Digestive system.g'], 'liver', tube(cd, CYSTIC_DUCT_R, 10),
                            'The duct of the gallbladder, from its neck to the common hepatic duct, about 3 cm long and 3 mm across, its lining folded in a spiral (the spiral valve). Bile runs both ways in it: up into the gallbladder to be stored and concentrated between meals, and down when CCK makes the gallbladder contract. A gallstone stuck in it causes biliary colic and cholecystitis.' + MODELLED + ' (BodyParts3D\'s cystic duct does not meet this gallbladder, so it is drawn between the two.)', {})
    report(f'cystic duct: {run_length(cd) * 1000:.0f} mm, from the gallbladder\'s neck ({dgb[k] * 1000:.1f} mm from the duct) to the junction')
    # the ampulla: the bile duct and the main pancreatic duct run on into the wall of the duodenum and meet in it
    pv, pf = A['pancreatic-duct']
    dtree = cKDTree(dv)
    pd_end = pv[np.argmin(dtree.query(pv)[0])]
    cbd_end = cl[-1]
    wallp = dv[dtree.query((pd_end + cbd_end) / 2)[1]]
    inward = unit(dv[np.linalg.norm(dv - wallp, axis=1) < 0.025].mean(0) - wallp)   # towards the middle of the duodenum there
    papilla = wallp + inward * 0.002                                    # the papilla stands into the lumen
    conf = wallp - inward * 0.001                                       # the ducts meet in the wall
    cbd_run = spline([cl[-3], cbd_end, conf], per=6); pd_run = spline([pd_end, (pd_end + conf) / 2, conf], per=6)
    common = np.array([conf + (papilla - conf) * t for t in np.linspace(0, 1, 6)])
    br = float(np.median(cKDTree(cl).query(bv)[0]))                    # the bile duct's radius
    report(f'bile duct radius {br * 1000:.1f} mm')
    amp = join([tube(cbd_run, br, 10), tube(pd_run, 0.0012, 8), tube(common, AMPULLA_R_DRAWN * np.sin(np.linspace(0.6, 2.6, 6)) + 0.0008, 12)])
    built['hepatopancreatic-ampulla'] = ('Hepatopancreatic ampulla (of Vater)', ['Duodenum', 'Extrahepatic bile ducts.g', 'Digestive system.g'], 'liver', amp,
                                         'Where the bile duct and the main pancreatic duct meet inside the wall of the descending duodenum, in a short widened common channel that opens on the major duodenal papilla, about 7 to 10 cm beyond the pylorus. A stone stuck here blocks both ducts and can cause pancreatitis; a tumour here causes painless jaundice. Drawn with the last part of each duct as it runs into the wall.' + MODELLED, {})
    report(f'ampulla: the bile duct\'s end {dtree.query(cbd_end)[0] * 1000:.1f} mm and the pancreatic duct\'s {dtree.query(pd_end)[0] * 1000:.1f} mm from the duodenum; run on {run_length(cbd_run) * 1000:.0f} and {run_length(pd_run) * 1000:.0f} mm to meet {np.linalg.norm(conf - papilla) * 1000:.0f} mm inside the papilla')
    ods = np.vstack([cbd_run, common[1:]]); ss = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ods, axis=0), axis=1))])
    ods = ods[ss >= ss[-1] - ODDI_LENGTH_DRAWN]
    rad_o = max(br, AMPULLA_R_DRAWN) + OUTSIDE_DRAWN
    built['sphincter-of-oddi'] = ('Sphincter of Oddi', ['Hepatopancreatic ampulla (of Vater)', 'Duodenum', 'Extrahepatic bile ducts.g', 'Digestive system.g'], 'muscle',
                                  sleeve(spline(ods, per=2), rad_o, rad_o + ODDI_THICK_DRAWN),
                                  'The sphincter of the hepatopancreatic ampulla: smooth muscle round the last centimetre of the bile duct, the pancreatic duct and the ampulla. Between meals it is closed, so bile backs up into the gallbladder; CCK (fat and protein in the duodenum) relaxes it as the gallbladder contracts, and bile and pancreatic juice flow into the duodenum.' + MODELLED + f' About {ODDI_LENGTH_DRAWN * 1000:.0f} mm long (Boyden 1957).', {})

    # ---------------- the rectum (male) and the sigmoid colon
    rv, rf = A['sigmoid-colon']
    built['rectum'] = ('Rectum', ['Large intestine.g', 'Digestive canal.g', 'Digestive system.g'], 'mucosa', (rv, rf),
                       'The last part of the large intestine, about 12 cm long, from the end of the sigmoid colon (in front of the third piece of the sacrum) down along the curve of the sacrum and coccyx to the anal canal. It has no taeniae and no mesentery. Faeces entering it stretch its wall and start the defecation reflex; the bladder, seminal glands and prostate lie in front of it, which is why the prostate can be felt through it.' + ATLAS + ' The atlas calls this mesh the sigmoid colon; BodyParts3D, which it is made from, calls it the rectum (FJ2571, FMA14544), as named here.',
                       {'sex': 'm'})
    dv2, df2 = A['descending-colon']
    cen = dv2[df2].mean(1)
    # going down the colon: where it leaves the left side of the abdomen and turns in towards the midline (over the pelvic brim)
    ys = np.linspace(cen[:, 1].min(), cen[:, 1].max(), 60); xs = []
    for y in ys:
        m = np.abs(cen[:, 1] - y) < 0.006; xs.append(cen[m, 0].mean() if m.any() else np.nan)
    xs = np.array(xs); lat = np.nanmax(xs)
    upper = ys > ys[np.nanargmax(xs)] - 1e-9
    turn = ys[np.nanargmax(xs)]
    below = ys < turn
    y_s = float(ys[below][np.nanargmin(np.abs(xs[below] - (lat - 0.010)))]) if below.any() else turn
    sig = cen[:, 1] < y_s
    report(f'sigmoid colon: the descending colon cut {(y_s - cen[:, 1].min()) * 1000:.0f} mm above its lowest point, where it has turned 10 mm in from its most lateral course; {sig.sum()} of {len(df2)} faces')
    renamed['descending-colon'] = submesh(dv2, df2, ~sig)
    renamed['sigmoid-colon'] = submesh(dv2, df2, sig)
    built['_sigmoid_text'] = ('The S-shaped loop of colon in the pelvis, from the pelvic brim to the rectum in front of the third piece of the sacrum, on its own mesentery (the sigmoid mesocolon). Faeces wait here and in the rectum; it is where diverticula and volvulus are commonest.' + ATLAS + ' The atlas keeps the sigmoid loop at the end of its descending colon (as BodyParts3D does); it is cut from it here where the colon turns in towards the midline, so that boundary is approximate.',)

    # ---------------- write
    w = Writer(); organs, moved = {}, {}
    bbox = lambda v: (lambda lo, hi: {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]})(src(v.min(0)), src(v.max(0)))
    sig_text = built.pop('_sigmoid_text')[0]
    for zid, (name, parents, tissue, (v, f), desc, extra) in built.items():
        v, f = np.asarray(v, float), np.asarray(f)
        w.node(zid, [(w.material('tissue_' + tissue), v, vertex_normals(v, f), None, f)])
        organs[zid] = {'id': zid, 'name': name, 'source_name': name, 'side': None, 'role': 'organ', 'system': 'digestive', 'parents': parents, 'tissue': tissue, 'tissues': [tissue],
                       'source_material': 'gut', 'optional': False, 'tris_source': int(len(f)), 'tris': int(len(f)), 'description': desc, 'file': 'gut.glb', **extra, 'bbox': bbox(v)}
    for zid, (v, f) in renamed.items():
        w.node(zid, [(w.material('tissue_' + old[zid]['tissue']), v, vertex_normals(v, f), None, f)])
        moved[zid] = {'file': 'gut.glb', 'tris': int(len(f)), 'bbox': bbox(v)}
    moved['sigmoid-colon']['description'] = sig_text
    moved['ascending-colon']['description'] = (old['ascending-colon']['description'] or '').split(' Atlas model')[0] + ATLAS + ' The caecum, below the ileocaecal valve, is cut off as its own part.'
    moved['jejunum']['description'] = 'The middle part of the small intestine, about two fifths of the small intestine after the duodenum (about 3 m in life; 6 m or more measured after death), mostly high on the left. Its wall is thick, with tall circular folds and long villi: most nutrients are absorbed here. It runs on into the ileum without a sharp boundary.' + ATLAS + ' The atlas\'s one mesh for the whole small intestine after the duodenum is parted here into jejunum and ileum where BodyParts3D\'s pieces of each lie.'
    moved['bile-duct']['description'] = 'The (common) bile duct: from where the cystic duct joins the common hepatic duct, behind the first part of the duodenum and through the head of the pancreas, to the descending duodenum, where it meets the pancreatic duct in the hepatopancreatic ampulla. About 7 cm long and up to 6 mm across. When CCK makes the gallbladder contract and the sphincter of Oddi relax, bile flows down it into the duodenum. A stone in it causes jaundice.' + ATLAS + ' Cut from the atlas\'s duct where the cystic duct is drawn to join.'
    moved['sigmoid-colon']['name'] = 'Sigmoid colon'
    w.save(os.path.join(work, 'gut.glb'))
    json.dump({'organs': organs, 'moved': moved}, open(os.path.join(work, 'gut_organs.json'), 'w'))
    report(f'gut: {len(organs)} new structures, {len(moved)} atlas meshes cut or renamed, {os.path.getsize(os.path.join(work, "gut.glb")) / 1e6:.1f} MB')

    col = lambda z: {'caecum': (0.2, 0.5, 1), 'terminal-ileum': (1, 0.5, 0.1), 'ileum': (0.9, 0.7, 0.5), 'ileocaecal-valve': (1, 1, 0.2), 'rectum': (0.9, 0.3, 0.6)}.get(z, (0.9, 0.2, 0.2))
    get = lambda z: built[z][3] if z in built else renamed[z]
    box = lambda zs, m=0.012: (np.vstack([np.asarray(get(z)[0]) for z in zs]).min(0) - m, np.vstack([np.asarray(get(z)[0]) for z in zs]).max(0) + m)
    preview(os.path.join(work, 'caecum.png'), [(*get(z), c) for z, c in (('ascending-colon', (0.6, 0.5, 0.4)), ('caecum', (0.2, 0.5, 1)), ('terminal-ileum', (1, 0.5, 0.1)), ('ileocaecal-valve', (1, 1, 0.2)), ('ileum', (0.9, 0.7, 0.5)))] + [(*A['vermiform-appendix'], (0.3, 0.9, 0.3))],
            views=('front', 'side', 'left'), box=box(['caecum', 'terminal-ileum'], 0.03), height=500)
    preview(os.path.join(work, 'smallgut.png'), [(*get('jejunum'), (0.9, 0.5, 0.5)), (*get('ileum'), (0.5, 0.7, 0.9)), (*get('terminal-ileum'), (1, 0.5, 0.1)), (*get('caecum'), (0.2, 0.5, 1))], views=('front', 'side'), height=600, box=box(['jejunum', 'ileum'], 0.01))
    preview(os.path.join(work, 'bile.png'), [(*A['gallbladder'], (0.3, 0.8, 0.3)), (*get('common-hepatic-duct'), (0.9, 0.9, 0.2)), (*get('bile-duct'), (0.9, 0.6, 0.1)), (*get('cystic-duct'), (1, 0.2, 0.2)), (*get('hepatopancreatic-ampulla'), (1, 0.4, 1)), (*get('sphincter-of-oddi'), (0.4, 1, 1)), (*A['duodenum'], (0.9, 0.7, 0.7)), (*A['pancreatic-duct'], (0.6, 0.6, 1))],
            views=('front', 'side', 'back'), box=box(['common-hepatic-duct', 'bile-duct', 'hepatopancreatic-ampulla']), height=600)
    preview(os.path.join(work, 'pylorus.png'), [(*A['stomach'], (0.7, 0.55, 0.5)), (*A['duodenum'], (0.9, 0.7, 0.7)), (*get('pyloric-sphincter'), (1, 0.2, 0.2))], views=('front', 'side', 'top'), box=box(['pyloric-sphincter'], 0.03), height=500)
    preview(os.path.join(work, 'anal.png'), [(*A['anal-canal'], (0.9, 0.6, 0.6)), (*get('internal-anal-sphincter'), (1, 0.2, 0.2)), (*A['external-anal-sphincter-l'], (0.6, 0.2, 0.2)), (*get('rectum'), (0.9, 0.3, 0.6))], views=('front', 'side'), box=box(['internal-anal-sphincter'], 0.03), height=500)
    preview(os.path.join(work, 'colon.png'), [(*get('descending-colon'), (0.6, 0.5, 0.4)), (*get('sigmoid-colon'), (0.3, 0.7, 0.3)), (*get('rectum'), (0.9, 0.3, 0.6))], views=('front', 'left'), height=600)


if __name__ == '__main__':
    main(sys.argv[1])
