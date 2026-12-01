#!/usr/bin/env python3
"""In-house organs: procedural replacements for meshes that cannot ship for licence reasons.

Z-Anatomy bundles a few third-party models whose licences are not open-source compatible (see LICENSES.md):
the kidneys (CC-BY-NC) and the inner ear (CC-BY-NC-SA). They are excluded from the build, which would leave the
body without them. This script builds simple replacements from nothing but published anatomical dimensions and
the positions of neighbouring structures that ARE in the build (the renal pelvis and calyces, the stapes):

  kidney            a bean fitted around the renal pelvis and calyces of each side
  vestibule         an ellipsoid just medial to the footplate of the stapes
  cochlea           a tapering spiral of 2.6 turns, anterior to the vestibule, apex pointing forwards and outwards
  semicircular      three arcs (anterior, posterior, lateral) in three roughly perpendicular planes
  canals
  white matter      the body of each cerebral hemisphere and of the cerebellum: the outer envelope of the cortex,
                    drawn in by the thickness of the cortex. The third-party "White matter" model bundled with
                    Z-Anatomy has no stated licence. The envelope is measured from the shipped cortical meshes by
                    web/scripts/brain-envelope.mjs (pipeline/brain_envelope.json).

The kidneys and the inner ear read no third-party geometry and are dedicated to the public domain (CC0-1.0).
The white matter is derived from the shipped cortex (Brain for Blender, CC BY-SA 3.0) and is CC BY-SA 4.0 like the
other derived assets.

    python3 pipeline/build_inhouse.py

Writes web/public/assets/inhouse.glb (plain glTF 2.0, metres, Y up, one node per organ with extras.zid) and
adds the organs to web/public/assets/manifest.json (idempotent: earlier in-house entries are replaced).
Pure standard library: no Blender, no numpy.
"""
import json
import math
import os
import struct

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.normpath(os.path.join(HERE, '..', 'web', 'public', 'assets'))
MANIFEST = os.path.join(ASSETS, 'manifest.json')
OUT = os.path.join(ASSETS, 'inhouse.glb')

# ------------------------------------------------------------------------------------------------ vector helpers
def add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def mul(a, k): return (a[0] * k, a[1] * k, a[2] * k)
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def norm(a):
    l = math.sqrt(dot(a, a))
    return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-12 else (0.0, 0.0, 1.0)
def comb(*terms):
    """Sum of (vector, weight) pairs."""
    out = (0.0, 0.0, 0.0)
    for v, k in terms:
        out = add(out, mul(v, k))
    return out


class Mesh:
    def __init__(self):
        self.v, self.t = [], []

    def extend(self, other):
        o = len(self.v)
        self.v += other.v
        self.t += [(a + o, b + o, c + o) for a, b, c in other.t]
        return self

    def mirrored_x(self):
        m = Mesh()
        m.v = [(-x, y, z) for x, y, z in self.v]
        m.t = [(a, c, b) for a, b, c in self.t]          # a reflection flips the winding
        return m

    def normals(self):
        n = [(0.0, 0.0, 0.0)] * len(self.v)
        for a, b, c in self.t:
            f = cross(sub(self.v[b], self.v[a]), sub(self.v[c], self.v[a]))      # area weighted
            for i in (a, b, c):
                n[i] = add(n[i], f)
        return [norm(x) for x in n]

    def bbox(self):
        lo = [min(p[i] for p in self.v) for i in range(3)]
        hi = [max(p[i] for p in self.v) for i in range(3)]
        return lo, hi


def lat_long(fn, nu=28, nv=44):
    """Closed surface from fn(u, v), u = latitude -pi/2..pi/2, v = longitude 0..2pi; outward winding."""
    m = Mesh()
    m.v.append(fn(-math.pi / 2, 0.0))
    for i in range(1, nu):
        u = -math.pi / 2 + math.pi * i / nu
        for j in range(nv):
            m.v.append(fn(u, 2 * math.pi * j / nv))
    m.v.append(fn(math.pi / 2, 0.0))
    top = len(m.v) - 1
    ring = lambda i, j: 1 + (i - 1) * nv + (j % nv)
    for j in range(nv):
        m.t.append((0, ring(1, j + 1), ring(1, j)))
        m.t.append((top, ring(nu - 1, j), ring(nu - 1, j + 1)))
    for i in range(1, nu - 1):
        for j in range(nv):
            a, b, c, d = ring(i, j), ring(i, j + 1), ring(i + 1, j + 1), ring(i + 1, j)
            m.t += [(a, b, c), (a, c, d)]
    return m


def tube(path, radius, sides=10):
    """Swept tube along a list of points with a radius per point, closed by a cone at each end."""
    m = Mesh()
    n = len(path)
    up = None
    for i, p in enumerate(path):
        tan = norm(sub(path[min(i + 1, n - 1)], path[max(i - 1, 0)]))
        if up is None:
            ref = (0.0, 0.0, 1.0) if abs(tan[2]) < 0.9 else (1.0, 0.0, 0.0)
            up = norm(cross(tan, ref))
        else:
            up = norm(sub(up, mul(tan, dot(up, tan))))               # parallel transport: no twist
        side = cross(tan, up)
        for k in range(sides):
            a = 2 * math.pi * k / sides
            m.v.append(add(p, comb((up, math.cos(a) * radius[i]), (side, math.sin(a) * radius[i]))))
    for i in range(n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            c, d = a + sides, b + sides
            m.t += [(a, b, d), (a, d, c)]
    s, e = len(m.v), len(m.v) + 1
    m.v += [path[0], path[-1]]
    for k in range(sides):
        m.t.append((s, (k + 1) % sides, k))
        m.t.append((e, (n - 1) * sides + k, (n - 1) * sides + (k + 1) % sides))
    return m


# ------------------------------------------------------------------------------------------------------ organs
# All coordinates are in the manifest's frame: x to the body's left, y to the back, z up, metres.
def kidney(pelvis_bbox, side):
    """A bean around the renal pelvis and calyces. `side` is +1 for the left kidney, -1 for the right."""
    lo, hi = pelvis_bbox['min'], pelvis_bbox['max']
    lat = (hi[0] if side > 0 else lo[0]) + side * 0.011            # lateral border: 11 mm of parenchyma beyond the calyces
    med = (lo[0] if side > 0 else hi[0]) + side * 0.004            # hilum: the pelvis leaves here
    box_lo = [min(lat, med), lo[1] - 0.009, lo[2] - 0.013]
    box_hi = [max(lat, med), hi[1] + 0.009, hi[2] + 0.015]

    def bean(u, v):
        x, y, z = math.cos(u) * math.cos(v), math.cos(u) * math.sin(v), math.sin(u)     # x: lateral, z: long axis
        x = x - 0.30 * z * z + 0.10                                 # poles lean medially: convex lateral border
        if x < 0.2:                                                 # the hilum, a dent in the medial border
            x += 0.42 * math.exp(-(z / 0.36) ** 2) * math.exp(-(y / 0.62) ** 2) * min(1.0, (0.2 - x) / 0.6)
        return (x, y * 0.92, z)

    m = lat_long(bean)
    blo, bhi = m.bbox()
    def fit(p):
        q = [box_lo[i] + (p[i] - blo[i]) / (bhi[i] - blo[i]) * (box_hi[i] - box_lo[i]) for i in range(3)]
        if side < 0:                                                # local +x is lateral: for the right kidney that is -x
            q[0] = box_lo[0] + box_hi[0] - q[0]
        return tuple(q)
    m.v = [fit(p) for p in m.v]
    if side < 0:
        m.t = [(a, c, b) for a, b, c in m.t]
    return m


def inner_ear_right(stapes_bbox):
    """Vestibule, cochlea and the three semicircular canals of the RIGHT ear (the left is its mirror image)."""
    lo, hi = stapes_bbox['min'], stapes_bbox['max']
    L, A, S = (-1.0, 0.0, 0.0), (0.0, -1.0, 0.0), (0.0, 0.0, 1.0)   # lateral, anterior, superior on the right side
    foot = (hi[0], (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2)        # footplate of the stapes: its medial end
    V = add(foot, mul(L, -0.0026))                                  # vestibule centre, 2.6 mm medial to the oval window
    P = mul(A, -1.0)

    ax = (0.0019, 0.0030, 0.0024)                                   # 3.8 x 6 x 4.8 mm
    vestibule = lat_long(lambda u, v: add(V, (ax[0] * math.cos(u) * math.cos(v), ax[1] * math.cos(u) * math.sin(v), ax[2] * math.sin(u))), 12, 18)

    # cochlea: base next to the vestibule, apex pointing anterolaterally and slightly down
    axis = norm(comb((A, 0.80), (L, 0.55), (S, -0.20)))
    e1 = norm(cross(axis, S))
    e2 = cross(axis, e1)
    base = comb((V, 1.0), (A, 0.0046), (L, -0.0010), (S, -0.0012))
    path, rad = [], []
    turns, steps = 2.6, 96
    for i in range(steps + 1):
        f = i / steps
        ang = 2 * math.pi * turns * f + math.pi * 0.9
        r = 0.0036 * (1 - f) ** 0.8 + 0.0008
        path.append(comb((base, 1.0), (axis, 0.0042 * f), (e1, r * math.cos(ang)), (e2, r * math.sin(ang))))
        rad.append(0.00105 * (1 - f) + 0.00045 * f)
    cochlea = tube(path, rad, 10)

    def canal(centre, a, b, R=0.0032, r=0.00055, gap=110):
        """An arc in the plane (a, b) around `centre`, open over `gap` degrees on the -a side (towards the vestibule)."""
        pts = []
        half = math.radians(180 - gap / 2)
        for i in range(41):
            t = -half + 2 * half * i / 40
            pts.append(comb((centre, 1.0), (a, R * math.cos(t)), (b, R * math.sin(t))))
        return tube(pts, [r * (1.5 if i < 4 else 1.0) for i in range(41)], 8)     # the first few rings: the ampulla

    d_ant = norm(comb((A, 0.7), (L, 0.7)))                          # the anterior canal's plane runs anterolaterally
    d_post = norm(comb((P, 0.7), (L, 0.7)))                         # the posterior canal's plane runs posterolaterally
    anterior = canal(comb((V, 1.0), (S, 0.0031), (P, 0.0006)), S, d_ant)
    posterior = canal(comb((V, 1.0), (d_post, 0.0027), (S, -0.0004), (P, 0.0012)), d_post, S)
    lateral = canal(comb((V, 1.0), (norm(comb((L, 0.8), (P, 0.6))), 0.0030), (S, 0.0004)), norm(comb((L, 0.8), (P, 0.6))), norm(comb((P, 0.8), (L, -0.6))))
    return {'vestibule': vestibule, 'cochlea': cochlea, 'anterior-semicircular-canal': anterior,
            'posterior-semicircular-canal': posterior, 'lateral-semicircular-canal': lateral}


DESCRIPTIONS = {
    'Kidney': 'The kidneys are two bean-shaped organs on either side of the spine, behind the peritoneum. Each is about '
              '11 cm long. They filter the blood, remove waste as urine and regulate water, salts and blood pressure. '
              'This mesh is an in-house model fitted around the renal pelvis and calyces.',
    'Vestibule': 'The vestibule is the central chamber of the bony labyrinth of the inner ear, medial to the oval window. '
                 'It houses the utricle and saccule, which sense linear acceleration and head tilt. In-house schematic model.',
    'Cochlea': 'The cochlea is the spiral cavity of the inner ear, about two and a half turns around the modiolus. '
               'It converts the vibrations delivered by the stapes into nerve impulses. In-house schematic model.',
    'Anterior semicircular canal': 'One of the three semicircular canals of the inner ear, each sensing rotation of the '
                                   'head in its own plane. The anterior canal lies in a vertical plane. In-house schematic model.',
    'Posterior semicircular canal': 'One of the three semicircular canals of the inner ear. The posterior canal lies in a '
                                    'vertical plane roughly perpendicular to the anterior canal. In-house schematic model.',
    'Lateral semicircular canal': 'One of the three semicircular canals of the inner ear. The lateral canal is nearly '
                                  'horizontal and senses turning of the head from side to side. In-house schematic model.',
    'White matter of telencephalon': 'The white matter of a cerebral hemisphere: the bundles of myelinated nerve fibres beneath '
                                     'the cortex that connect its regions with each other and with the rest of the nervous system. '
                                     'In-house body: the envelope of the cortex drawn in by the thickness of the cortex.',
    'White matter of cerebellum': 'The white matter core of the cerebellum (the arbor vitae), beneath its finely folded cortex. '
                                  'In-house body: the envelope of the cerebellar cortex drawn in by a few millimetres.',
}
def white_matter(env, shrink=0.004):
    """A closed body from a radial envelope (distance per latitude/longitude cell around a centre), drawn in by `shrink`."""
    c, nu, nv, r = env['centre'], env['nu'], env['nv'], env['radius']

    def radius(u, lon):
        fu = (u / math.pi + 0.5) * nu - 0.5                       # cell centres
        fv = (lon / (2 * math.pi) + 0.5) * nv - 0.5
        u0, v0 = math.floor(fu), math.floor(fv)
        tu, tv = fu - u0, fv - v0
        at = lambda i, j: r[max(0, min(nu - 1, i)) * nv + (j % nv)]
        return ((at(u0, v0) * (1 - tv) + at(u0, v0 + 1) * tv) * (1 - tu) + (at(u0 + 1, v0) * (1 - tv) + at(u0 + 1, v0 + 1) * tv) * tu)

    def fn(u, v):
        lon = v - math.pi
        d = max(0.003, radius(u, lon) - shrink)
        return (c[0] + d * math.cos(u) * math.cos(lon), c[1] + d * math.cos(u) * math.sin(lon), c[2] + d * math.sin(u))
    return lat_long(fn, 30, 48)


WHITE_MATTER_CLASS = {'color': [0.80, 0.76, 0.68], 'roughness': 0.5, 'sss': 0.5, 'sss_color': [0.9, 0.82, 0.7], 'specular': 0.4,
                      'sheen': 0.1, 'clearcoat': 0.15, 'coat_rough': 0.4, 'bump': 0.1, 'cavity': 0.2}
EYE_CLASSES = {
    'iris': {'color': [0.30, 0.14, 0.05], 'roughness': 0.45, 'sss': 0.1, 'sss_color': [0.5, 0.3, 0.15], 'specular': 0.5,
             'sheen': 0.0, 'clearcoat': 0.0, 'coat_rough': 0.3, 'bump': 0.3, 'cavity': 0.3},
    'cornea': {'color': [1.0, 1.0, 1.0], 'roughness': 0.03, 'sss': 0.0, 'sss_color': [1.0, 1.0, 1.0], 'specular': 1.0,
               'sheen': 0.0, 'clearcoat': 1.0, 'coat_rough': 0.03, 'bump': 0.0, 'cavity': 0.0, 'opacity': 0.03},
    'retina': {'color': [0.035, 0.008, 0.006], 'roughness': 0.6, 'sss': 0.1, 'sss_color': [0.4, 0.08, 0.05], 'specular': 0.2,
               'sheen': 0.0, 'clearcoat': 0.0, 'coat_rough': 0.5, 'bump': 0.1, 'cavity': 0.2},
}
EYE_PARTS = {'Iris': 'iris', 'Retina': 'retina', 'Cornea': 'cornea', 'Lens': 'cornea', 'Anterior chamber of eyeball': 'cornea',
             'Vitreous body': 'cornea', 'Posterior segment of eyeball': 'cornea', 'Anterior segment of eyeball': 'cornea'}
KIDNEY_CLASS = {'color': [0.21, 0.050, 0.038], 'roughness': 0.34, 'sss': 0.30, 'sss_color': [0.6, 0.14, 0.10], 'specular': 0.5,
                'sheen': 0.1, 'clearcoat': 0.45, 'coat_rough': 0.22, 'bump': 0.2, 'cavity': 0.4}


def write_glb(path, organs):
    """organs: list of (zid, tissue, Mesh in the manifest frame). Vertices are written Y-up: (x, z, -y)."""
    blob = bytearray()
    views, accessors, meshes, nodes, materials = [], [], [], [], {}

    def view(data, target):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': target})
        blob.extend(data)
        return len(views) - 1

    for zid, tissue, m in organs:
        pos = [(x, z, -y) for x, y, z in m.v]
        nor = [(x, z, -y) for x, y, z in m.normals()]
        vp = view(b''.join(struct.pack('<3f', *p) for p in pos), 34962)
        vn = view(b''.join(struct.pack('<3f', *p) for p in nor), 34962)
        vi = view(b''.join(struct.pack('<3I', *t) for t in m.t), 34963)
        a0 = len(accessors)
        accessors.append({'bufferView': vp, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3',
                          'min': [min(p[i] for p in pos) for i in range(3)], 'max': [max(p[i] for p in pos) for i in range(3)]})
        accessors.append({'bufferView': vn, 'componentType': 5126, 'count': len(nor), 'type': 'VEC3'})
        accessors.append({'bufferView': vi, 'componentType': 5125, 'count': len(m.t) * 3, 'type': 'SCALAR'})
        mat = materials.setdefault(tissue, len(materials))
        meshes.append({'name': zid, 'primitives': [{'attributes': {'POSITION': a0, 'NORMAL': a0 + 1}, 'indices': a0 + 2, 'material': mat}]})
        nodes.append({'name': zid, 'mesh': len(meshes) - 1, 'extras': {'zid': zid}})
    while len(blob) % 4:
        blob.append(0)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'anatomy/pipeline/build_inhouse.py', 'copyright': 'in-house models: CC0-1.0, except white matter (CC BY-SA 4.0, derived from the cortex)'},
        'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
        'materials': [{'name': 'tissue_' + t, 'pbrMetallicRoughness': {'metallicFactor': 0.0}} for t in materials],
        'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}],
    }
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js)
        f.write(struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob))


def main():
    raw = open(MANIFEST).read()
    man = json.loads(raw)
    org = man['organs']
    # drop what an earlier run added
    for zid in [z for z, o in org.items() if o.get('inhouse')]:
        o = org.pop(zid)
        man['systems'][o['system']]['meshes'] -= 1
        man['systems'][o['system']]['tris'] -= o['tris']

    built = []          # (zid, name, side, system, tissue, parents, mesh)
    for side, tag in ((1, 'l'), (-1, 'r')):
        built.append((f'kidney-{tag}', 'Kidney', tag, 'urinary', 'kidney', ['Urinary system.g'], kidney(org[f'renal-pelvis-{tag}']['bbox'], side)))
    right = inner_ear_right(org['stapes-r']['bbox'])
    # the left stapes mirrors the right one; mirror the model about the midline of the two
    mid = (org['stapes-l']['bbox']['min'][0] + org['stapes-r']['bbox']['max'][0]) / 2
    names = {'vestibule': 'Vestibule', 'cochlea': 'Cochlea', 'anterior-semicircular-canal': 'Anterior semicircular canal',
             'posterior-semicircular-canal': 'Posterior semicircular canal', 'lateral-semicircular-canal': 'Lateral semicircular canal'}
    for key, m in right.items():
        built.append((f'{key}-r', names[key], 'r', 'nervous', 'cartilage', ['Inner ear (in-house).g'], m))
        left = m.mirrored_x()
        left.v = [(x + 2 * mid, y, z) for x, y, z in left.v]
        built.append((f'{key}-l', names[key], 'l', 'nervous', 'cartilage', ['Inner ear (in-house).g'], left))

    env_path = os.path.join(HERE, 'brain_envelope.json')
    if os.path.exists(env_path):
        for env in json.load(open(env_path))['groups']:
            if env['id'].startswith('telencephalon-'):
                side = env['id'][-1]
                built.append((f'white-matter-of-telencephalon-{side}', 'White matter of telencephalon', side, 'nervous', 'white_matter', ['Telencephalon.g', 'Cerebrum.g', 'Brain.g'], white_matter(env)))
            elif env['id'] == 'cerebellum':
                built.append(('white-matter-of-cerebellum', 'White matter of cerebellum', None, 'nervous', 'white_matter', ['Cerebellum.g', 'Brain.g'], white_matter(env, 0.003)))

    for zid, name, side, system, tissue, parents, m in built:
        if zid in org:
            raise SystemExit(f'{zid} already exists in the manifest and is not an in-house organ: refusing to overwrite')
        lo, hi = m.bbox()
        org[zid] = {
            'id': zid, 'name': name, 'source_name': f'{name}.{side} (in-house)' if side else f'{name} (in-house)', 'side': side, 'role': 'organ', 'system': system,
            'parents': parents, 'tissue': tissue, 'tissues': [tissue], 'source_material': 'in-house', 'optional': False,
            'tris_source': len(m.t), 'description': DESCRIPTIONS[name],
            'bbox': {'min': [round(x, 4) for x in lo], 'max': [round(x, 4) for x in hi]}, 'tris': len(m.t), 'inhouse': True,
        }
        man['systems'][system]['meshes'] += 1
        man['systems'][system]['tris'] += len(m.t)
    man['tissue_classes']['kidney'] = KIDNEY_CLASS
    man['tissue_classes']['white_matter'] = WHITE_MATTER_CLASS
    # The source gives every part of the eye one material, which would draw the clear parts in front (cornea, lens)
    # as white shells over the iris. They get classes of their own: clear media, the iris, the dark back of the eye.
    man['tissue_classes'].update(EYE_CLASSES)
    for o in org.values():
        if o.get('tissue') in ('eye', *EYE_CLASSES) and o['name'] in EYE_PARTS:
            o['tissue'] = EYE_PARTS[o['name']]
            o['tissues'] = [o['tissue']]
    write_glb(OUT, [(zid, tissue, m) for zid, _, _, _, tissue, _, m in built])
    man['inhouse'] = {'file': os.path.basename(OUT), 'license': 'CC0-1.0 (kidneys, inner ear); CC BY-SA 4.0 (white matter, derived from the cortex)',
                      'organs': len(built), 'bytes': os.path.getsize(OUT),
                      'note': 'in-house replacements for meshes excluded for licence reasons (pipeline/build_inhouse.py)'}
    with open(MANIFEST, 'w') as f:
        f.write(json.dumps(man, indent=1) + ('\n' if raw.endswith('\n') else ''))
    print(f'{len(built)} in-house organs, {sum(len(b[6].t) for b in built)} triangles, {os.path.getsize(OUT)} bytes -> {OUT}')
    for zid, name, side, system, tissue, _, m in built:
        lo, hi = m.bbox()
        print(f'  {zid:32s} {system:8s} {tissue:9s} {len(m.t):5d} tris  size mm {[round((hi[i] - lo[i]) * 1000, 1) for i in range(3)]}')


if __name__ == '__main__':
    main()
