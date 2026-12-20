"""The pericardium, modelled in-house: neither the Z-Anatomy atlas nor BodyParts3D has one. A closed sac round the
scanned heart (build.py) and the roots of the great vessels, fused to the vessels where its serous layer reflects and
to the diaphragm below; and the two pericardial sinuses as small marker parts.

    cd ../../web
    node scripts/export-meshes.mjs heart      <work>/heart.json   <every structure in heart.glb>
    node scripts/export-meshes.mjs cardiovascular <work>/vessels.json ascending-aorta aortic-arch brachiocephalic-trunk \
         pulmonary-trunk bifurcation-of-pulmonary-trunk superior-vena-cava inferior-vena-cava-thoracic-part \
         right-superior-pulmonary-vein right-inferior-pulmonary-vein left-superior-pulmonary-vein left-inferior-pulmonary-vein
    node scripts/export-meshes.mjs cardiovascular <work>/azygos.json azygos-vein
    node scripts/export-meshes.mjs muscular   <work>/dia.json diaphragm
    node scripts/export-meshes.mjs skeletal   <work>/sternum.json body-of-sternum manubrium-of-sternum xiphoid-process
    cd ../pipeline/heart && python3 pericardium.py <work> [--install]

(`node scripts/export-meshes.mjs heart` reads the shipped heart.opt.glb: the sac is built round the heart as it ships.)

How the sac is made (all in the app's frame, metres; every number is a constant below, with its source or `_DRAWN`):
  1. The heart and the vessel stubs on a 1 mm grid: the scanned walls as a shell, the atlas's vessel tubes filled
     (generalised winding number, which tolerates their open ends), the chambers filled (the deep inside of the
     heart's convex hull), and grooves narrower than HULL_ROLL_DRAWN bridged by rolling a ball over it: the fibrous
     pericardium is a smooth bag that does not dip into the grooves, which in life are filled with fat.
  2. The heartbeat (web/src/bodymotion/heartbeat.ts) moves the heart and the roots of the great vessels and leaves the
     sac where it is (the fibrous pericardium is anchored). So the sac is drawn round everything the beating heart
     sweeps through, at every moment of every state of the heartbeat (exercise moves furthest), read from the
     heartbeat's own fields (pipeline/data/heart_sweep.npz, made once from the app: see `sweep()`). The heartbeat in
     turn reads this sac (its floor and its rims) and holds the heart inside it, so the two are worked out in turn
     until the beat no longer crosses the sac (README, "The pericardium").
  3. Out from that by the layer of fluid (FLUID_ML over the heart's surface), smoothed.
  4. Cut where it is fused: the ascending aorta and the pulmonary trunk at the plane of the sternal angle (the floor
     of the superior mediastinum), the superior vena cava where the azygos vein joins it, the pulmonary veins a little
     way out from the atrium, the inferior vena cava and the whole base at the top of the diaphragm (the central
     tendon). Near each cut the sac closes onto the vessel, and what would lie inside the vessel is removed, so that the
     sac's edge lies in the vessel's wall.
  5. The transverse sinus as a tube along the passage behind the aorta and pulmonary trunk and in front of the atria
     and the superior vena cava, at its widest; the oblique sinus as the space behind the left atrium between the
     pulmonary veins, above the inferior vena cava.
"""
import json, os, sys, time
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree, ConvexHull, Delaunay
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'skin'))
from common import merge, preview
from wrap import vertex_normals
from glbwrite import Writer

# ---------------------------------------------------------------- sizes
#: Normal pericardial fluid. measured: "a potential space that normally holds 15 to 50 mL of serous fluid" (Dababneh,
#: Sharma and Siddique, Pericarditis, StatPearls 2026, NBK431080; opened); "usually 20 to 25 mL" (Volpe, Makaryus and
#: Saxton, Anatomy, Thorax, Heart and Pericardial Cavity, StatPearls 2023, NBK482452; opened)
FLUID_ML = (15, 50)
#: Thickness of the pericardium on CT. measured: "usually ranges from 1 to 2 mm", under 4 mm normal (Aluja-Jaramillo
#: et al. 2025, Radiological Insights Into the Pericardium, J Med Imaging Radiat Oncol, PMC12175212; opened). The sac
#: is drawn as one surface: the thickness is in its card, not in the mesh
THICK_MM = (1, 2)
#: The grid the sac is worked out on, and the ball rolled over the heart to bridge its grooves: metres. Drawn
GRID_DRAWN, HULL_ROLL_DRAWN = 0.001, 0.006
#: How deep inside the heart's convex hull a point must be to count as heart whatever the scanned walls say (the
#: chambers are open at the vein stubs, so they cannot be filled from the walls alone): metres. Drawn
DEEP_DRAWN = 0.008
#: How far out along a pulmonary vein the sac reaches before it closes onto it, from the atrium: metres. Drawn
PV_SLEEVE_DRAWN = 0.010
#: Over how much of each vessel below its cut the sac closes from its gap onto the vessel, and how far inside the
#: vessel's wall its edge is drawn (so that the edge never shows as a seam): metres. Drawn
TAPER_DRAWN, EDGE_IN_DRAWN = 0.010, 0.0006
#: The ball rolled over everything the beating heart sweeps through, to make the bag smooth (it bridges hollows
#: narrower than twice this): metres. Drawn
SAC_ROLL_DRAWN = 0.006
#: How much the surface is smoothed (a Gaussian of this width on the distance field), and how many triangles it keeps. Drawn
SMOOTH_DRAWN, SAC_TRIS_DRAWN = 0.002, 24000
#: Clearance kept between the sac and everything the beating heart sweeps through, on top of the fluid layer. Drawn
CLEAR_DRAWN = 0.0008
#: Transverse sinus: the radius of the tube drawn along it at most, and how far from the walls it keeps. Drawn
TS_RADIUS_DRAWN, TS_CLEAR_DRAWN = 0.003, 0.0008
#: Where the transverse sinus is looked for: within the first of these behind the arteries (preferred) and the second
#: (allowed), with the atria or the superior vena cava behind within the second; above TS_LOW, the height of the roofs
#: of the atria less a little. Drawn
TS_REACH_DRAWN, TS_LOW = (0.007, 0.015), 1.325
#: In the check of the beating heart against the sac: how close above the top of the diaphragm a crossing counts as
#: through the floor (the base descent carries the heart's underside into the diaphragm itself). Drawn
FLOOR_BAND_DRAWN = 0.004
#: How far the heart's underside slides along the floor over the beat, at most (heartbeat.ts holds it off the floor and
#: lets it slide): where the heart at rest dips into the diaphragm, the floor is taken down under it this far round. Drawn
FLOOR_SLIDE_DRAWN = 0.008
#: Measured volumes of the sinuses, for the cards: transverse 14.8 mL (median; IQR 6.5), length 52.8 mm; oblique
#: 8.4 mL, entrance 33.0 mm, depth 38.2 mm; CT of 121 patients with atrial fibrillation (Burysz et al. 2023, J Clin Med
#: 12:4320, PMC10342817; opened)
TS_ML, TS_LEN_MM, OS_ML, OS_DEPTH_MM = 14.8, 52.8, 8.4, 38.2

#: Clinical numbers in the cards, each read in its source: pulsus paradoxus "a decrease in systolic blood pressure
#: exceeding 10 mm Hg during inspiration" (Gopal, Sokup Ivanov and Adler, Cardiac Tamponade, StatPearls 2026,
#: NBK431090; opened; the same in Van Dam, Hashmi and Fitzgerald, Pulsus Paradoxus, NBK482292); the phrenic nerve "from
#: the anterior rami of C3 through C5" (Oliver, Ashurst and Bains, Anatomy, Thorax, Phrenic Nerves, StatPearls 2023,
#: NBK513325; opened)
PULSUS_MMHG, PHRENIC_ROOTS = 10, 'C3 to C5'
#: How see-through the sac is drawn (1: opaque), and the colour of the two sinus markers (the pale blue of fluid). Drawn
SAC_OPACITY_DRAWN, SINUS_COLOR_DRAWN = 0.12, [0.45, 0.68, 0.86]

# The cards. Sources, all opened: Omole, Nassereddin and Launico, Anatomy, Thorax, Pericardium (StatPearls 2026,
# NBK482256): layers, reflections, sinuses, sternopericardial ligaments, base fused with the central tendon, phrenic
# supply, visceral layer insensitive, the subxiphoid needle "directed toward the left shoulder", the transverse sinus
# admitting a finger behind the aorta and pulmonary trunk; Dababneh, Sharma and Siddique, Pericarditis (NBK431080):
# pain pleuritic and "improves with sitting up and leaning forward", radiating "to the trapezius ridges" when the
# phrenic nerve is irritated, triphasic friction rub, "diffuse concave ST-segment elevation and PR-segment depression";
# Gopal et al., Cardiac Tamponade (NBK431090): Beck triad, pulsus paradoxus, electrical alternans, subxiphoid
# pericardiocentesis; Yadav, Tivakaran and Siddique, Constrictive Pericarditis (StatPearls, NBK459314): Kussmaul sign,
# "an accentuated heart sound heard earlier than the third heart sound, called a pericardial knock" (the StatPearls
# anatomy chapter puts the knock just after S1, which is wrong: it is early diastolic, after S2); Willner, Shams and
# Grossman, Pericardiocentesis (NBK470347): the subxiphoid route is "the most common technique"; Savini et al. 2025, J
# Cardiovasc Dev Dis 12:501 (PMC12734116): cross-clamping with a clamp "advanced into the transverse sinus".
PERICARDIUM_TEXT = (
    'The sac round the heart and the roots of the great vessels. Two layers make up its wall: the tough outer fibrous '
    'pericardium and, lining it, the parietal layer of the serous pericardium, a smooth sheet of mesothelium; both are '
    'this one part. Round the roots of the great vessels the serous layer turns back on itself and covers the heart as '
    'the visceral layer, which is the epicardium: the heart\'s own glistening surface, not a separate part here. Between '
    'the two serous layers lies the pericardial cavity, a slit that normally holds ' + f'{FLUID_ML[0]} to {FLUID_ML[1]}' + ' mL of serous '
    'fluid, so the heart can slide as it beats. The pericardium is ' + f'{THICK_MM[0]} to {THICK_MM[1]}' + ' mm thick on CT.\n\n'
    'Attachments. Above, it is fused with the outer coat (adventitia) of the great vessels: here it ends on the ascending '
    'aorta and the pulmonary trunk at the level of the sternal angle, before the trunk divides and below the arch with '
    'its brachiocephalic trunk; on the superior vena cava where the azygos vein joins it; and on the four pulmonary veins '
    'and the inferior vena cava close to the heart. Its broad base is fused with the central tendon of the diaphragm. '
    'Weak sternopericardial ligaments tie its front to the back of the sternum (not drawn). It keeps the heart in place '
    'and stops it from overfilling.\n\n'
    'Nerves. The fibrous and parietal layers are supplied by the phrenic nerves (' + PHRENIC_ROOTS + '), which run down its sides '
    'to the diaphragm; so pain from them can be felt at the top of the shoulder (the trapezius ridge), the skin of the '
    'same spinal segments. The visceral layer, the epicardium, is insensitive to pain.\n\n'
    'Clinical. Pericarditis: sharp chest pain that is worse on breathing in and lying flat and eased by sitting up and '
    'leaning forward; a scratchy friction rub, often in three parts, at the left sternal edge; on the ECG, diffuse '
    'concave ST elevation with PR depression. Effusion and tamponade: fluid that gathers faster than the fibrous sac '
    'can stretch squeezes the heart so that it cannot fill. Beck\'s triad (low blood pressure, distended neck veins, '
    'muffled heart sounds), pulsus paradoxus (systolic pressure falling by more than ' + f'{PULSUS_MMHG}' + ' mmHg on breathing in) '
    'and electrical alternans (QRS complexes alternating in size); it is drained by pericardiocentesis, most often by a '
    'needle under the xiphoid process aimed at the left shoulder. Constrictive pericarditis: a thick, scarred, often '
    'calcified sac stops the ventricles filling late in diastole; Kussmaul\'s sign (the neck veins rise instead of fall '
    'on breathing in) and a pericardial knock, an early diastolic sound, earlier than a third heart sound would be.\n\n'
    'In this model the sac is one see-through surface drawn round everything the beating heart passes through, a layer '
    'of fluid out from it: {gap}. So it stands further from the heart than in life where the heart moves most: on an '
    'echocardiogram a space this wide would be read as an effusion, where normally the two layers are separated only by a '
    'film of fluid. It does not move with the heartbeat (the real fibrous pericardium is anchored) and moves with '
    'breathing; the beating heart is held inside it (never below its floor, still where it is fused to the vessels). The '
    'atlas has no phrenic nerves or pericardiacophrenic vessels, so they are not shown on it.')
TRANSVERSE_TEXT = (
    'A passage through the pericardial cavity, open at both ends, behind the ascending aorta and the pulmonary trunk '
    'and in front of the superior vena cava and the atria. The serous pericardium wraps the two great arteries in one '
    'sleeve and the great veins in another; the transverse sinus is the gap between the two sleeves. A finger passed '
    'into it from the right, behind the aorta, comes out on the left of the pulmonary trunk beside the left auricle. '
    'Surgeons use it to get round the great arteries: a clamp or a tape passed through it can encircle the aorta and the '
    'pulmonary trunk together, and in heart surgery the aortic cross-clamp is placed across the ascending aorta with its '
    'jaw in the sinus. On CT it holds about {ml:.0f} mL and is about {mm:.0f} mm long (medians, adults with atrial '
    'fibrillation). Drawn here as a marker: a tube along the widest way through the passage between this body\'s vessels '
    'and the scanned atria, {here:.0f} mm long; the space itself is the thin film of fluid round it.')
OBLIQUE_TEXT = (
    'A blind recess of the pericardial cavity behind the left atrium, open only downwards: the serous pericardium '
    'reflects round the four pulmonary veins and the inferior vena cava in one continuous line, and the pocket inside '
    'that line, between the right and left pulmonary veins and above the inferior vena cava, is the oblique sinus. Its '
    'front wall is the back of the left atrium; behind it lie the fibrous pericardium and then the oesophagus. It gives '
    'the left atrium room to swell. On CT it holds about {ml:.0f} mL and is about {mm:.0f} mm deep (medians, adults '
    'with atrial fibrillation). Drawn here as the space between the scanned left atrium and the sac, between the '
    'pulmonary veins and above the inferior vena cava: {here:.0f} mL in this model.')

VESSELS = ['ascending-aorta', 'pulmonary-trunk', 'superior-vena-cava', 'inferior-vena-cava-thoracic-part', 'right-superior-pulmonary-vein',
           'right-inferior-pulmonary-vein', 'left-superior-pulmonary-vein', 'left-inferior-pulmonary-vein', 'aortic-arch', 'bifurcation-of-pulmonary-trunk']
PULMONARY_VEINS = [v for v in VESSELS if 'pulmonary-vein' in v]
CHAMBERS = ['right-atrium', 'left-atrium', 'left-ventricle', 'right-ventricle']
unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
src = lambda p: [p[0], -p[2], p[1]]                                    # app space (y up) -> the manifest's (z up)


def load(work, name):
    return {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3)) for k, o in json.load(open(os.path.join(work, name))).items()}


class Grid:
    def __init__(self, lo, hi, h):
        self.lo, self.h = np.asarray(lo, float), h
        self.dims = np.ceil((np.asarray(hi) - lo) / h).astype(int) + 1
        self.ijk = np.indices(self.dims).reshape(3, -1).T
        self.X = self.lo + self.ijk * h

    def mark(self, p):
        g = np.zeros(self.dims, bool); i = np.round((p - self.lo) / self.h).astype(int)
        i = i[np.all((i >= 0) & (i < self.dims), axis=1)]; g[i[:, 0], i[:, 1], i[:, 2]] = True; return g

    def at(self, field, p):
        """a field read at points, trilinearly"""
        return ndimage.map_coordinates(field if field.dtype.kind == 'f' else field.astype(np.float32), ((p - self.lo) / self.h).T, order=1, mode='nearest')

    def sdf(self, solid):
        """signed distance to a solid's surface: negative inside, metres"""
        return (ndimage.distance_transform_edt(~solid) - ndimage.distance_transform_edt(solid)) * self.h

    def box(self, b0, b1):
        return np.where(np.all((self.X >= b0) & (self.X <= b1), axis=1))[0]


def sample(v, f, spacing):
    """points over a triangle mesh, about `spacing` apart"""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    n = np.maximum(1, np.ceil(area / spacing ** 2 * 2).astype(int))
    idx = np.repeat(np.arange(len(f)), n)
    r = np.random.default_rng(0).random((len(idx), 2)); flip = r.sum(1) > 1; r[flip] = 1 - r[flip]
    return a[idx] + (b - a)[idx] * r[:, :1] + (c - a)[idx] * r[:, 1:]


def winding(v, f, pts):
    """the generalised winding number of a triangle mesh at points (near 1 inside an open tube, away from its ends)"""
    out = np.zeros(len(pts)); T = v[f]
    for at in range(0, len(pts), 4000):
        P = pts[at:at + 4000][:, None, :]
        a, b, c = T[None, :, 0] - P, T[None, :, 1] - P, T[None, :, 2] - P
        la, lb, lc = (np.linalg.norm(x, axis=2) for x in (a, b, c))
        dot = lambda x, y: np.einsum('ijk,ijk->ij', x, y)
        det = dot(a, np.cross(b, c))
        out[at:at + 4000] = np.arctan2(det, la * lb * lc + dot(a, b) * lc + dot(b, c) * la + dot(c, a) * lb).sum(1) / (2 * np.pi)
    return np.abs(out)


def roll(G, shell, R):
    """everything a ball of radius R rolled over the shell from outside cannot reach: the shell with its grooves and
    openings narrower than 2R bridged"""
    allowed = ndimage.distance_transform_edt(~shell) * G.h > R
    lab, _ = ndimage.label(allowed)
    edge = np.unique(np.concatenate([x.ravel() for x in (lab[0], lab[-1], lab[:, 0], lab[:, -1], lab[:, :, 0], lab[:, :, -1])]))
    reach = np.isin(lab, edge[edge > 0])
    return ~(ndimage.distance_transform_edt(~reach) * G.h <= R)


def solid_of(G, p, close=1):
    """the solid a dense set of surface points bounds"""
    return ndimage.binary_fill_holes(ndimage.binary_closing(G.mark(p), iterations=close))


def dome(G, dia):
    """the height of the top of the diaphragm over each column of the grid (rays straight down)"""
    import trimesh
    tm = trimesh.Trimesh(*dia, process=False)
    i, k = np.meshgrid(np.arange(G.dims[0]), np.arange(G.dims[2]), indexing='ij')
    x, z = G.lo[0] + i.ravel() * G.h, G.lo[2] + k.ravel() * G.h
    o = np.stack([x, np.full_like(x, G.lo[1] + G.dims[1] * G.h + 0.05), z], 1)
    top = np.full(len(o), -np.inf)
    for at in range(0, len(o), 4000):
        loc, ray, _ = tm.ray.intersects_location(o[at:at + 4000], np.tile([0, -1, 0], (len(o[at:at + 4000]), 1)), multiple_hits=False)
        top[at + ray] = loc[:, 1]
    return top.reshape(G.dims[0], G.dims[2])


class Beat:
    """The heartbeat as the app moves the heart: its two fields (a lattice of moves each, read between its points, and
    where a field has one, a finer lattice over part of its box, read in place of the other there) and
    the factor each is applied with at every moment of every state. `fields`: what the app's motion engine holds, saved
    once from the app on #circulatory with pipeline/heart/sweep_probe.js."""
    def __init__(self, fields):
        import base64
        self.runs, self.pairs = [], set()
        for st in fields.values():
            if not self.runs:
                lat = lambda f: (np.array(f['lo']), np.array(f['size']), np.array(f['dims']), np.frombuffer(base64.b64decode(f['values']), np.float32).reshape(f['dims'][2], f['dims'][1], f['dims'][0], 3))
                for f in st['f']:
                    self.runs.append(lat(f) + ((lat(f['fine']),) if 'fine' in f else (None,)))
            for k in range(len(st['fac'][0])): self.pairs.add(tuple(round(x[k], 3) for x in st['fac']))
        self.pairs = sorted(self.pairs)

    def read(self, P):
        """each field's move at points (outside a lattice: none; inside a field's finer lattice, read from that)"""
        def one(lo, size, dims, vals, P):
            at = np.stack([(P[:, a] - lo[a]) / size[a] * (dims[a] - 1) for a in range(3)], 1)
            return np.stack([ndimage.map_coordinates(vals[..., c], at[:, ::-1].T, order=1, mode='constant', cval=0) for c in range(3)], 1)
        out = []
        for lo, size, dims, vals, fine in self.runs:
            d = one(lo, size, dims, vals, P)
            if fine is not None:
                inside = np.all((P >= fine[0]) & (P <= fine[0] + fine[1]), 1)
                if inside.any(): d[inside] = one(*fine, P[inside])
            out.append(d)
        return out


def sweep(G, body, beat, report=print):
    """Everything the heart and the stubs of the vessels pass through over a beat: the surface of `body` moved by the
    heartbeat at every 4th moment of every state, filled, joined."""
    surf = body & ~ndimage.binary_erosion(body)
    P = G.lo + np.argwhere(surf) * G.h
    moves = beat.read(P)
    out = body.copy(); most = 0
    K = np.array(beat.pairs); corners = {tuple(K[i]) for i in ConvexHull(K).vertices}   # the moments that reach furthest, and every 4th
    pick = sorted(corners | set(beat.pairs[::4]))
    for pr in pick:
        d = sum(k * m for k, m in zip(pr, moves)); most = max(most, np.linalg.norm(d, axis=1).max())
        out |= solid_of(G, P + d, close=2)
    report(f'sweep: {len(pick)} of the {len(beat.pairs)} moments of the beat; the surface moved up to {most * 1000:.1f} mm; swept volume {(out.sum() - body.sum()) * G.h ** 3 * 1e6:.0f} mL beyond the heart at rest')
    return out


def build_sac(work, report=print, cache=None):
    H, V, D = load(work, 'heart.json'), load(work, 'vessels.json'), load(work, 'dia.json')
    S, AZ = load(work, 'sternum.json'), load(work, 'azygos.json')['azygos-vein'][0]
    G = Grid([-0.075, 1.19, -0.065], [0.115, 1.40, 0.11], GRID_DRAWN)
    if cache and os.path.exists(cache) and os.path.getmtime(cache) > max(os.path.getmtime(os.path.join(work, n)) for n in ('heart.json', 'vessels.json')):
        c = np.load(cache)
        return G, H, V, D, S, AZ, c['body'], c['heart'], {k: c['tube|' + k] for k in VESSELS}
    t0 = time.time()
    # 1. the heart and the stubs
    shell = G.mark(np.concatenate([sample(v, f, 0.0003) for v, f in H.values()]))
    shell = ndimage.binary_closing(shell, iterations=2)
    heart_shell = shell.copy()
    tubes = {}
    for k in VESSELS:
        v, f = V[k]; sel = G.box(v.min(0) - 0.002, v.max(0) + 0.002)
        q = G.ijk[sel[winding(v, f, G.X[sel]) > 0.4]]
        t = np.zeros(G.dims, bool); t[q[:, 0], q[:, 1], q[:, 2]] = True; t |= G.mark(sample(v, f, 0.0005)); tubes[k] = t
        shell |= t
    allv = np.concatenate([H[k][0] for k in CHAMBERS]); ch = ConvexHull(allv); dl = Delaunay(allv[ch.vertices])
    sel = G.box(allv.min(0), allv.max(0)); q = G.ijk[sel[dl.find_simplex(G.X[sel]) >= 0]]
    hull = np.zeros(G.dims, bool); hull[q[:, 0], q[:, 1], q[:, 2]] = True
    deep = ndimage.distance_transform_edt(hull) * G.h >= DEEP_DRAWN
    body = roll(G, shell | deep, HULL_ROLL_DRAWN)
    heart = roll(G, heart_shell | deep, HULL_ROLL_DRAWN)
    report(f'body: heart {heart.sum() * G.h ** 3 * 1e6:.0f} mL, with the vessel stubs {body.sum() * G.h ** 3 * 1e6:.0f} mL ({time.time() - t0:.0f} s)')
    if cache: np.savez_compressed(cache, body=body, heart=heart, shell=heart_shell, **{'tube|' + k: t for k, t in tubes.items()})
    return G, H, V, D, S, AZ, body, heart, tubes


def surface(G, field, level=0.0):
    """the level surface of a field on the grid, as a mesh with its triangles facing out (towards larger values)"""
    from skimage import measure
    v, f, _, _ = measure.marching_cubes(field, level, spacing=(G.h,) * 3)
    v = v + G.lo
    vol = np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum() / 6
    return v, (f if vol > 0 else f[:, ::-1]).copy()


def area(v, f): return np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1).sum() / 2


def sac_field(G, H, V, D, S, AZ, body, heart, tubes, swept, report=print):
    """the sac as a field: negative inside, its surface at 0"""
    hv, hf = surface(G, ndimage.gaussian_filter(heart.astype(float), 1.0), 0.5)
    A = area(hv, hf)
    layer = FLUID_ML[1] * 1e-6 / A
    report(f"the heart's outer surface (grooves bridged): {A * 1e4:.0f} cm2; {FLUID_ML[0]} to {FLUID_ML[1]} mL of fluid spread over it is a layer {FLUID_ML[0] * 1e-6 / A * 1000:.2f} to {layer * 1000:.2f} mm deep")
    gap = layer + CLEAR_DRAWN
    # the reflections
    m, b = S['manubrium-of-sternum'][0], S['body-of-sternum'][0]
    d, _ = cKDTree(b).query(m); y_sa = m[d < 0.004][:, 1].mean()
    d, _ = cKDTree(V['superior-vena-cava'][0]).query(AZ); y_az = AZ[np.argsort(d)[:20]][:, 1].mean()
    report(f'cuts: sternal angle (manubriosternal joint) at height {y_sa:.4f} m, the azygos vein joins the superior vena cava at {y_az:.4f} m')
    near = {'heart': ndimage.distance_transform_edt(~heart) * G.h}
    for k, t in tubes.items(): near[k] = ndimage.distance_transform_edt(~t) * G.h
    names = list(near); which = np.argmin(np.stack([near[k] for k in names]), axis=0)
    y = G.lo[1] + np.arange(G.dims[1])[None, :, None] * G.h
    s = np.full(G.dims, np.inf); taper = np.full(G.dims, TAPER_DRAWN)
    for i, k in enumerate(names):
        here = which == i
        if k in ('ascending-aorta', 'pulmonary-trunk'): s[here] = (y_sa - np.broadcast_to(y, G.dims))[here]
        elif k == 'superior-vena-cava': s[here] = (y_az - np.broadcast_to(y, G.dims))[here]
        elif k in PULMONARY_VEINS: s[here] = (PV_SLEEVE_DRAWN - near['heart'])[here]; taper[here] = PV_SLEEVE_DRAWN * 0.6
        elif k in ('aortic-arch', 'bifurcation-of-pulmonary-trunk'): s[here & (near['heart'] > gap + 0.002)] = -0.003   # (never across the heart itself)
    s = np.minimum(s, y_sa + (y_az - y_sa) * (which == names.index('superior-vena-cava')) - np.broadcast_to(y, G.dims))   # nothing above the roof
    k = np.clip(s / taper, 0, 1)
    bag = roll(G, swept, SAC_ROLL_DRAWN)                             # the bag: smooth over the swept heart
    phi = (1 - k) * G.sdf(body) + k * G.sdf(bag) - (-EDGE_IN_DRAWN + (gap + EDGE_IN_DRAWN) * k)
    phi[s < 0] = np.maximum(phi[s < 0], np.minimum(-s[s < 0], 0.003))
    # the base: on the top of the diaphragm
    top = dome(G, D['diaphragm'])
    ok = np.isfinite(top)                                            # (the caval opening and beyond the dome: the nearest height)
    idx = ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True)
    top = top[idx[0], idx[1]]
    top = ndimage.grey_closing(top, size=(31, 31))                    # pits narrower than 3 cm (the caval opening) closed over
    # where the heart at rest already dips into the diaphragm (the atlas and the fitted scan overlap by a few mm) the
    # floor goes down under it, inside the diaphragm, so the heart at rest is inside the sac everywhere
    # (and as far round it as the beat slides its underside along the floor, FLOOR_SLIDE_DRAWN)
    has = heart.any(1); low = np.where(has, G.lo[1] + heart.argmax(1) * G.h, np.inf) - gap
    low = ndimage.minimum_filter(low, size=2 * int(round(FLOOR_SLIDE_DRAWN / G.h)) + 1)
    floor = np.minimum(top + EDGE_IN_DRAWN, low)[:, None, :]
    phi = np.maximum(phi, floor - y)
    phi = ndimage.gaussian_filter(phi, SMOOTH_DRAWN / G.h)
    return phi, dict(y_sa=y_sa, y_az=y_az, layer=layer, gap=gap, area=A, top=top)


def clean(G, v, f, tubes, report=print):
    """the sac's mesh: open where it lies inside a vessel (its edge in the vessel's wall), one piece, smoothed, thinned"""
    import trimesh, fast_simplification
    inside = np.zeros(len(f), bool); c = v[f].mean(1)
    i = np.clip(np.round((c - G.lo) / G.h).astype(int), 0, G.dims - 1)
    for k, t in tubes.items(): inside |= t[i[:, 0], i[:, 1], i[:, 2]]
    tm = trimesh.Trimesh(v, f[~inside], process=True)
    parts = tm.split(only_watertight=False); tm = max(parts, key=lambda m: len(m.faces))
    trimesh.smoothing.filter_taubin(tm, lamb=0.5, nu=-0.53, iterations=12)
    v2, f2 = fast_simplification.simplify(tm.vertices.astype(np.float32), tm.faces.astype(np.int64), target_reduction=1 - SAC_TRIS_DRAWN / len(tm.faces))
    tm = trimesh.Trimesh(np.asarray(v2, float), np.asarray(f2), process=True)
    report(f'sac mesh: {inside.sum()} triangles inside the vessels removed (the openings), {len(parts)} pieces -> 1, {len(tm.faces)} triangles, {len(tm.outline().entities) if not tm.is_watertight else 0} openings')
    return np.asarray(tm.vertices), np.asarray(tm.faces)


def transverse_sinus(G, phi, shell, tubes, y_roof, report=print):
    """The passage behind the aorta and pulmonary trunk and in front of the atria and the superior vena cava, above the
    atria: the way from its right end to its left that keeps furthest from the walls (a shortest path through the free
    space, each step costing more the narrower the space), preferring to hug the back of the two arteries."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    art = tubes['ascending-aorta'] | tubes['pulmonary-trunk']
    wall = shell | art | tubes['superior-vena-cava'] | tubes['aortic-arch'] | tubes['bifurcation-of-pulmonary-trunk']
    clear = ndimage.distance_transform_edt(~wall) * G.h
    ven = shell | tubes['superior-vena-cava']
    near_art, far_art, back = (np.zeros(G.dims, bool) for _ in range(3))
    for d in range(1, int(TS_REACH_DRAWN[1] / G.h)):                    # (z is forwards: the arteries in front, the atria behind)
        back[:, :, d:] |= ven[:, :, :-d]; far_art[:, :, :-d] |= art[:, :, d:]
        if d < TS_REACH_DRAWN[0] / G.h: near_art[:, :, :-d] |= art[:, :, d:]
    Y = G.lo[1] + np.arange(G.dims[1])[None, :, None] * G.h
    free = far_art & back & (phi < -0.001) & (clear > TS_CLEAR_DRAWN) & ~wall & (Y > TS_LOW) & (Y < y_roof)
    I = np.argwhere(free); idx = -np.ones(G.dims, int); idx[tuple(I.T)] = np.arange(len(I))
    pen = np.where(near_art[tuple(I.T)], 1.0, 6.0); cl = clear[tuple(I.T)]
    rows, cols, w = [], [], []
    for d in np.argwhere(np.ones((3, 3, 3))) - 1:
        if not d.any(): continue
        J = I + d; good = np.all((J >= 0) & (J < G.dims), 1); t = idx[tuple(J[good].T)]; m = t >= 0
        a_, b_ = np.arange(len(I))[good][m], t[m]
        rows.append(a_); cols.append(b_); w.append(np.linalg.norm(d) * G.h * (pen[a_] + pen[b_]) / (0.5 * (cl[a_] + cl[b_]) + 0.0005) ** 2)
    M = coo_matrix((np.concatenate(w), (np.concatenate(rows), np.concatenate(cols))), shape=(len(I),) * 2).tocsr()
    lab, _ = ndimage.label(free, structure=np.ones((3, 3, 3)))
    big = np.bincount(lab[tuple(I.T)])[1:].argmax() + 1; inb = lab[tuple(I.T)] == big
    xs = np.where(inb, I[:, 0], np.nan)
    s0 = np.where(xs <= np.nanmin(xs) + 2)[0]; s0 = s0[np.argmax(cl[s0])]
    e0 = np.where(xs >= np.nanmax(xs) - 2)[0]; e0 = e0[np.argmax(cl[e0])]
    _, pred = dijkstra(M, indices=s0, return_predecessors=True)
    ch = [e0]
    while ch[-1] != s0: ch.append(pred[ch[-1]])
    P = G.lo + I[ch[::-1]] * G.h; r = cl[ch[::-1]]
    keep = [0]
    for i in range(1, len(P)):
        if np.linalg.norm(P[i] - P[keep[-1]]) > 0.002: keep.append(i)
    P, r = P[keep], r[keep]
    for _ in range(4): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
    report(f'transverse sinus: a passage {L * 1000:.0f} mm long (measured median {TS_LEN_MM} mm), {r.min() * 1000:.1f} to {r.max() * 1000:.1f} mm from the walls, from x {P[0, 0] * 1000:.0f} to {P[-1, 0] * 1000:.0f} mm, height {P[:, 1].min():.3f} to {P[:, 1].max():.3f}')
    return P, np.clip(r - TS_CLEAR_DRAWN, 0.0008, TS_RADIUS_DRAWN), L


def oblique_sinus(G, phi, shell, tubes, V, report=print):
    """the space behind the left atrium, between the right and left pulmonary veins, above the inferior vena cava"""
    rx = max(V[k][0][:, 0].max() for k in PULMONARY_VEINS if k.startswith('right'))
    lx = min(V[k][0][:, 0].min() for k in PULMONARY_VEINS if k.startswith('left'))
    ivc = V['inferior-vena-cava-thoracic-part'][0]; y0 = ivc[:, 1].max() - 0.004
    y1 = max(V[k][0][:, 1].mean() for k in PULMONARY_VEINS if 'superior' in k)
    wall = shell.copy()
    for t in tubes.values(): wall |= t
    behind, hidden = np.zeros(G.dims, bool), np.zeros(G.dims, bool)
    for d in range(1, int(0.012 / G.h)): behind[:, :, :-d] |= shell[:, :, d:]   # the atrium within 12 mm in front
    for d in range(1, int(0.04 / G.h)): hidden[:, :, d:] |= shell[:, :, :-d]    # heart wall behind it too: inside the heart, not behind it
    X = G.lo[0] + np.arange(G.dims[0])[:, None, None] * G.h; Y = G.lo[1] + np.arange(G.dims[1])[None, :, None] * G.h
    space = (phi < -0.0005) & ~ndimage.binary_dilation(wall) & behind & ~hidden & (X > rx) & (X < lx) & (Y > y0) & (Y < y1)
    lab, n = ndimage.label(space); space = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
    vol = space.sum() * G.h ** 3 * 1e6
    v, f = surface(G, ndimage.gaussian_filter(space.astype(float), 0.8), 0.5)
    report(f'oblique sinus: {vol:.1f} mL of the space behind the left atrium between the pulmonary veins (x {rx * 1000:.0f} to {lx * 1000:.0f} mm, height {y0:.3f} to {y1:.3f}); measured median {OS_ML} mL')
    return v, f, vol


def checks(G, phi, beat, H, V, D, info, report=print):
    """does the beating heart stay inside the sac? Every vertex of the heart and of the vessel stubs inside the sac,
    moved as the app moves it, at every moment of every state; and where the heart at rest meets the diaphragm"""
    out = {}
    pts = {k: v for k, (v, f) in H.items()}
    for k in ('ascending-aorta', 'pulmonary-trunk', 'superior-vena-cava', 'inferior-vena-cava-thoracic-part') + tuple(PULMONARY_VEINS):
        v = V[k][0]; pts[k] = v[G.at(phi, v) < -0.0005]                  # the part of the vessel that is inside at rest
    rest = {k: G.at(phi, p).max() for k, p in pts.items() if len(p)}
    report('at rest (end of filling): furthest any vertex lies outside the sac: ' + ', '.join(f'{k} {d * 1000:+.1f}' for k, d in sorted(rest.items(), key=lambda x: -x[1])[:4]) + ' mm (negative: inside)')
    if beat:
        report_side = True
        keys = [k for k, p in pts.items() if len(p)]; P = np.concatenate([pts[k] for k in keys])
        owner = np.repeat(np.arange(len(keys)), [len(pts[k]) for k in keys])
        m = beat.read(P); w = np.full(len(P), -1.0); w2 = np.full(len(P), -1.0)
        top = info['top']
        for pr in beat.pairs:
            Q = P + sum(a * b for a, b in zip(pr, m)); d = G.at(phi, Q)
            i = np.clip(np.round((Q[:, [0, 2]] - G.lo[[0, 2]]) / G.h).astype(int), 0, [G.dims[0] - 1, G.dims[2] - 1])
            low = Q[:, 1] < top[i[:, 0], i[:, 1]] + FLOOR_BAND_DRAWN          # at the floor: where the heart also goes into the diaphragm
            w = np.maximum(w, d); w2 = np.maximum(w2, np.where(low, -1, d))
        worst = {k: float(w[owner == i].max()) for i, k in enumerate(keys)}
        side = {k: float(w2[owner == i].max()) for i, k in enumerate(keys)}
        bad2 = {k: x for k, x in side.items() if x > 0}
        at = {k: P[owner == i][np.argmax(w2[owner == i])] for i, k in enumerate(keys)}
        report(f'  of which away from the floor (more than {FLOOR_BAND_DRAWN * 1000:.0f} mm above the top of the diaphragm): ' + (', '.join(f'{k} {x * 1000:.1f} mm (at rest at {np.round(at[k] * 1000).astype(int).tolist()} mm)' for k, x in sorted(bad2.items(), key=lambda x: -x[1])) or 'none'))
        out['side'] = side
        bad = {k: w for k, w in worst.items() if w > 0}
        report(f'over the beat ({len(beat.pairs)} moments, all states): {len(bad)} of {len(worst)} structures cross the sac at some moment: ' + (', '.join(f'{k} {w * 1000:.1f} mm' for k, w in sorted(bad.items(), key=lambda x: -x[1])) or 'none'))
        out['beat'] = worst
    hv = np.concatenate([v for v, f in H.values()])
    top = info['top']; i = np.clip(np.round((hv[:, [0, 2]] - G.lo[[0, 2]]) / G.h).astype(int), 0, [G.dims[0] - 1, G.dims[2] - 1])
    under = top[i[:, 0], i[:, 1]] - hv[:, 1]
    report(f'the heart at rest and the top of the diaphragm: {(under > 0).sum()} of {len(hv)} heart vertices below it, by up to {under.max() * 1000:.1f} mm')
    out['rest'] = rest; out['dia'] = float(under.max())
    return out


def main(work, install=False):
    G, H, V, D, S, AZ, body, heart, tubes = build_sac(work, cache=os.path.join(work, 'body.npz'))
    cache = os.environ.get('HEART_SWEEP') or os.path.join(HERE, '..', 'data', 'heart_sweep.npz')   # (another file, to try a changed beat)
    fields = os.path.join(work, 'fields.json')
    beat = Beat(json.load(open(fields))) if os.path.exists(fields) else None
    if beat and not os.path.exists(cache):
        swept = sweep(G, body, beat)
        np.savez_compressed(cache, lo=G.lo, h=G.h, dims=G.dims, bits=np.packbits(swept.ravel()))
    else:
        c = np.load(cache); assert np.allclose(c['lo'], G.lo) and (c['dims'] == G.dims).all()
        swept = np.unpackbits(c['bits'])[:G.dims.prod()].reshape(G.dims).astype(bool)
    phi, info = sac_field(G, H, V, D, S, AZ, body, heart, tubes, swept | body)
    v, f = surface(G, phi, 0.0)
    print(f'sac: {len(f)} triangles before cleaning')
    np.savez_compressed(os.path.join(work, 'sac_raw.npz'), v=v, f=f, phi=phi.astype(np.float32))
    sv, sf = clean(G, v, f, tubes)
    shell = np.load(os.path.join(work, 'body.npz'))['shell']
    ts, tr, tl = transverse_sinus(G, phi, shell, tubes, info['y_sa'])
    ov, of, ovol = oblique_sinus(G, phi, shell, tubes, V)
    res = checks(G, phi, beat, H, V, D, info)
    np.savez_compressed(os.path.join(work, 'sac.npz'), v=sv, f=sf, ts=ts, tr=tr, ov=ov, of=of)
    gaps = G.at(G.sdf(body).astype(np.float32), sv)
    lowest = sv[:, 1] < np.percentile(sv[:, 1], 3)
    report_gap = f'{np.median(gaps) * 1000:.0f} mm from the heart and vessels at rest at the median, {np.percentile(gaps, 90) * 1000:.0f} mm at the 90th percentile'
    print('sac to the heart at rest:', report_gap)
    write(work, G, sv, sf, ts, tr, tl, ov, of, ovol, info, report_gap, res, install)


def write(work, G, sv, sf, ts, tr, tl, ov, of, ovol, info, report_gap, res, install):
    from female_parts import tube, spline
    path = spline(ts, per=3)
    rad = np.interp(np.linspace(0, 1, len(path)), np.linspace(0, 1, len(tr)), tr)
    rad = rad * (0.35 + 0.65 * np.sin(np.pi * np.linspace(0.03, 0.97, len(path))) ** 0.5)   # rounded ends
    tv, tf = tube(path, rad, 12)
    MODEL = ' Modelled in-house round the scanned heart and the atlas\'s vessels and diaphragm (pipeline/heart/pericardium.py); no open scan has a pericardium.'
    E = [
        ('pericardium', 'Pericardium', ['Pericardium.g', 'Heart.g'], 'fascia', (sv, sf), PERICARDIUM_TEXT.format(gap=report_gap) + MODEL, {'opacity': SAC_OPACITY_DRAWN}),
        ('transverse-pericardial-sinus', 'Transverse pericardial sinus', ['Pericardial sinuses.g', 'Pericardium.g', 'Heart.g'], 'fascia', (tv, tf),
         TRANSVERSE_TEXT.format(ml=TS_ML, mm=TS_LEN_MM, here=tl * 1000) + MODEL, {'color': SINUS_COLOR_DRAWN}),
        ('oblique-pericardial-sinus', 'Oblique pericardial sinus', ['Pericardial sinuses.g', 'Pericardium.g', 'Heart.g'], 'fascia', (ov, of),
         OBLIQUE_TEXT.format(ml=OS_ML, mm=OS_DEPTH_MM, here=ovol) + MODEL, {'color': SINUS_COLOR_DRAWN}),
    ]
    w = Writer(); organs = {}
    for zid, name, parents, tissue, (v, f), desc, extra in E:
        v, f = np.asarray(v, float), np.asarray(f)
        w.node(zid, [(w.material('tissue_' + tissue), v, vertex_normals(v, f), None, f)])
        lo, hi = src(v.min(0)), src(v.max(0))
        organs[zid] = {'id': zid, 'name': name, 'source_name': name, 'side': None, 'role': 'organ', 'system': 'cardiovascular', 'parents': parents, 'tissue': tissue, 'tissues': [tissue],
                       'source_material': 'inhouse', 'optional': False, 'tris_source': int(len(f)), 'tris': int(len(f)), 'description': desc, 'file': 'pericardium.glb', **extra,
                       'bbox': {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]}}
    out = os.path.join(work, 'pericardium.glb'); w.save(out)
    json.dump(organs, open(os.path.join(work, 'pericardium_organs.json'), 'w'), indent=1)
    print(f'pericardium.glb: {len(organs)} structures, {sum(o["tris"] for o in organs.values()):,} triangles, {os.path.getsize(out) / 1e6:.2f} MB')
    if install:
        assets = os.path.join(HERE, '..', '..', 'web', 'public', 'assets'); mpath = os.path.join(assets, 'manifest.json')
        man = json.load(open(mpath)); sysm = man['systems']['cardiovascular']
        for zid, o in organs.items():
            if zid in man['organs']: sysm['meshes'] -= 1; sysm['tris'] -= man['organs'][zid]['tris']
            man['organs'][zid] = o; sysm['meshes'] += 1; sysm['tris'] += o['tris']
        man['files'] = sorted({o['file'] for o in man['organs'].values() if o.get('file')})
        import shutil; shutil.copy(out, os.path.join(assets, 'pericardium.glb'))
        open(mpath, 'w').write(json.dumps(man, indent=1))
        print('installed: then  cd ../../web && node scripts/optimize.mjs pericardium && rm public/assets/pericardium.glb')


if __name__ == '__main__':
    main(sys.argv[1], '--install' in sys.argv)
