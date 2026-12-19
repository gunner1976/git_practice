"""The recorded walking data that web/src/bodymotion/gait.ts plays, averaged here from the files fetch.py downloads, and
written to web/src/bodymotion/gaitdata.ts. Run from the same work directory: `python3 -I <this folder>/build.py <repo>/anatomy`.

Young adults only, men and women averaged apart where the group is large enough.

From Fukuchi et al. 2018 (overground, comfortable and fast speed; 14 young men, 10 young women): each participant's own
ensemble average of the pelvis angles in all three planes (tilt, obliquity, rotation), the hip in all three (flexion,
adduction, internal rotation), the sagittal knee, ankle and foot angles, and the ground reaction force under the foot
(fore-aft, vertical, side to side; N/kg) — the left and right sides averaged, each from its own heel strike — then the
mean over participants of one sex; the gait events Visual3D wrote into the c3d files, stride by stride (a stride is used
where it holds exactly one toe off of its own foot and one toe off and one heel strike of the other, in that order),
averaged per participant and then over participants of that sex.

From Van Criekinge et al. 2023 (preferred speed): in each young participant's first walking trial, stride by stride from
the foot strike of the same side (both sides together), the Plug-in Gait full-body model's pelvis, thorax and head angles
in the room (all three planes each), shoulder flexion and abduction and elbow flexion; averaged per participant and
then over the participants who have all of them (too few men for a mean of their own: one mean for both sexes); the
model's centre of mass over the stride (its rise and fall, and its sway towards the side of the stride, each less its
straight-line trend over the stride and its mean), and where it lies at the mean of a stride (its height, and its place
above and ahead of the model's pelvis origin, each as a share of the height of that origin above the floor); and the EMG linear
envelopes of the workbook (each muscle normalised to its maximum over that participant's strides, the two sides
averaged), the mean over participants. A participant counts as young in the second set if born in 1983 or later (the
year of birth is the start of the subject name in the c3d files; the letter after it is m for a man and v, vrouw, for a
woman); one name that appears twice is counted once.
"""
import csv, glob, json, os, re, statistics as st, struct, sys, zipfile
import xml.etree.ElementTree as ET

# ---------------------------------------------------------------- C3D: parameters and point data (Intel byte order)
def c3d_params(b):
    start = (b[0] - 1) * 512
    if b[start + 3] != 84: raise ValueError('not an Intel c3d')
    i = start + 4; groups = {}; ps = {}
    while i < len(b):
        nlen, gid = struct.unpack('bb', b[i:i + 2])
        if nlen == 0: break
        nlen = abs(nlen); name = b[i + 2:i + 2 + nlen].decode('latin1'); j = i + 2 + nlen
        off = struct.unpack('<h', b[j:j + 2])[0]; nxt = j + off if off else len(b); j += 2
        if gid < 0: groups[-gid] = name
        else:
            el = struct.unpack('b', b[j:j + 1])[0]; nd = b[j + 1]; dims = list(b[j + 2:j + 2 + nd]); j += 2 + nd
            n = 1
            for d in dims: n *= d
            raw = b[j:j + n * abs(el)]
            if el == -1: val = [raw[k * (dims[0] or 1):(k + 1) * (dims[0] or 1)].decode('latin1').strip() for k in range(n // (dims[0] or 1))] if nd >= 2 else raw.decode('latin1').strip()
            elif el == 1: val = list(raw)
            elif el == 2: val = list(struct.unpack(f'<{n}h', raw))
            else: val = list(struct.unpack(f'<{n}f', raw))
            ps[(gid, name)] = val
        if off == 0: break
        i = nxt
    return {f'{groups.get(g, g)}:{n}': v for (g, n), v in ps.items()}

def c3d_points(b, p, label):
    """the three coordinates of a point over the trial (for an angle channel: sagittal, frontal, transverse), or None.
    A frame the c3d marks invalid (its fourth word, the residual, below zero: the file then holds zeros there) is NaN,
    so that a stride that runs into a gap is left out rather than averaged with zeros"""
    n = p['POINT:USED'][0]; scale = p['POINT:SCALE'][0]; start = (p['POINT:DATA_START'][0] - 1) * 512
    labels = [l.strip() for l in list(p.get('POINT:LABELS', [])) + list(p.get('POINT:LABELS2', []))][:n]
    frames = p['POINT:FRAMES'][0] % 65536; na = p.get('ANALOG:USED', [0])[0]
    per = int(round(p.get('ANALOG:RATE', p['POINT:RATE'])[0] / p['POINT:RATE'][0])) if na else 0
    fl = scale < 0; sz = 4 if fl else 2; fb = (n * 4 + na * per) * sz
    if label not in labels: return None
    i = labels.index(label)
    out = [[], [], []]
    for k in range(frames):
        o = start + k * fb + i * 4 * sz
        if fl: x, y, z, r = struct.unpack('<4f', b[o:o + 16]); v = (x, y, z)
        else: q = struct.unpack('<4h', b[o:o + 8]); v = [w * abs(scale) for w in q[:3]]; r = q[3]
        if r < 0: v = (float('nan'),) * 3
        for c in range(3): out[c].append(v[c])
    return out

def c3d_point(b, p, label):
    """the first coordinate (the sagittal angle, for an angle channel) of a point over the trial"""
    v = c3d_points(b, p, label)
    return v[0] if v else None

def events(p):
    L = p.get('EVENT:LABELS', []); T = p.get('EVENT:TIMES', []); C = p.get('EVENT:CONTEXTS', [''] * len(L))
    return [(c, l, T[2 * j] * 60 + T[2 * j + 1]) for j, (c, l) in enumerate(zip(C, L))]

# ---------------------------------------------------------------- xlsx (the workbook of Van Criekinge et al.)
NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
def xlsx_sheets(path):
    z = zipfile.ZipFile(path); ss = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS): ss.append(''.join(t.text or '' for t in si.iter('{%s}t' % NS['m'])))
    rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    sheets = {s.get('name'): 'xl/' + rels[s.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')].replace('xl/', '').lstrip('/') for s in ET.fromstring(z.read('xl/workbook.xml')).find('m:sheets', NS)}
    def rows(name):
        out = []
        for r in ET.fromstring(z.read(sheets[name])).find('m:sheetData', NS).findall('m:row', NS):
            row = {}
            for c in r.findall('m:c', NS):
                v = c.find('m:v', NS); col = 0
                for ch in re.match(r'[A-Z]+', c.get('r')).group(0): col = col * 26 + ord(ch) - 64
                row[col - 1] = '' if v is None else ss[int(v.text)] if c.get('t') == 's' else v.text
            out.append([row.get(k, '') for k in range(max(row) + 1)] if row else [])
        return out
    return sheets, rows

def mean_curves(curves): return [st.mean(c[k] for c in curves) for k in range(len(curves[0]))]
def resample(v, a, b, n=101):
    out = []
    for j in range(n):
        x = a + (b - a) * j / (n - 1); i0 = int(x); e = x - i0; i1 = min(len(v) - 1, i0 + 1)
        out.append(v[i0] * (1 - e) + v[i1] * e)
    return out
def detrend(v):
    """less the straight line from its first to its last value, and then less its mean (a stride's excursion)"""
    n = len(v) - 1; d = [x - (v[0] + (v[-1] - v[0]) * k / n) for k, x in enumerate(v)]; m = st.mean(d)
    return [x - m for x in d]

# ---------------------------------------------------------------- 1. Fukuchi et al.: angles, ground reaction force and events
WBDS_ANGLES = {   # our name: (file column without the side letter)
    'pelvis': 'PelvisAngleZ', 'pelvisObl': 'PelvisAngleX', 'pelvisRot': 'PelvisAngleY',
    'hip': 'HipAngleZ', 'hipAdd': 'HipAngleX', 'hipRot': 'HipAngleY',
    'knee': 'KneeAngleZ', 'ankle': 'AnkleAngleZ', 'foot': 'FootAngleZ'}
WBDS_GRF = {'grfAP': 'GRFX', 'grfV': 'GRFY', 'grfML': 'GRFZ'}
def table(f):
    lines = [l.split('\t') for l in open(f).read().strip().split('\n')]
    head = [h.strip() for h in lines[0]]; rows = [[float(x) for x in l] for l in lines[1:]]
    return lambda h: [r[head.index(h)] for r in rows]

def fukuchi(cond, sex):
    info = list(csv.DictReader(open('dl/wbds/WBDSinfo.csv')))
    young = {int(r['Subject']) for r in info if r['AgeGroup'] == 'Young' and r['Gender'] == sex}
    speed = {r['FileName'][:-4]: float(r['GaitSpeed(m/s)']) for r in info if r['GaitSpeed(m/s)'] not in ('--', '')}
    per = []
    for f in sorted(glob.glob(f'dl/wbds/WBDS*walkO{cond}ang.txt')):
        subj = int(os.path.basename(f)[4:6])
        if subj not in young: continue
        col = table(f); c = {}
        both = lambda name: [(a + b) / 2 for a, b in zip(col('R' + name), col('L' + name))]
        for k, h in WBDS_ANGLES.items(): c[k] = both(h)
        kf = f.replace('/wbds/', '/wbdsknt/').replace('ang.txt', 'knt.txt')
        if os.path.exists(kf):
            kc = table(kf)
            for k, h in WBDS_GRF.items(): c[k] = [(a + b) / 2 for a, b in zip(kc('R' + h), kc('L' + h))]
        per.append({k: v for k, v in c.items() if all(x == x for x in v)})          # (a curve with a gap in it is left out of that mean)
    keys = list(WBDS_ANGLES) + list(WBDS_GRF)
    curves = {k: mean_curves([p[k] for p in per if k in p]) for k in keys}
    counts = {k: sum(1 for p in per if k in p) for k in keys}
    strides = {}
    for f in sorted(glob.glob(f'dl/wbdsev/WBDS*walkO0[123]{cond}.c3d')):
        subj = int(os.path.basename(f)[4:6])
        if subj not in young: continue
        e = {}
        for _, l, s in events(c3d_params(open(f, 'rb').read())): e.setdefault(l, []).append(s)
        for k in e: e[k].sort()
        for side, opp in (('L', 'R'), ('R', 'L')):
            hs = e.get(side + 'HS', [])
            for a, b in zip(hs, hs[1:]):
                to = [x for x in e.get(side + 'TO', []) if a < x < b]; oto = [x for x in e.get(opp + 'TO', []) if a < x < b]; ohs = [x for x in e.get(opp + 'HS', []) if a < x < b]
                if len(to) == 1 and len(oto) == 1 and len(ohs) == 1 and oto[0] < ohs[0] < to[0]:
                    T = b - a
                    strides.setdefault(subj, []).append({'T': T, 'toeOff': (to[0] - a) / T, 'oppToeOff': (oto[0] - a) / T, 'oppHeelStrike': (ohs[0] - a) / T, 'speed': speed.get(os.path.basename(f)[:-4])})
    def avg(k):
        subj = [st.mean(x[k] for x in v if x[k] is not None) for v in strides.values()]
        return round(st.mean(subj), 4), round(st.stdev(subj), 4)
    ev = {k: avg(k) for k in ('T', 'toeOff', 'oppToeOff', 'oppHeelStrike', 'speed')}
    body = [r for r in info if r['AgeGroup'] == 'Young' and r['Gender'] == sex and int(r['Subject']) in young]
    hm = {}
    for r in body: hm[int(r['Subject'])] = (float(r['Height']), float(r['Mass']))
    return {'n': len(per), 'counts': counts, 'nEvents': len(strides), 'strides': sum(len(v) for v in strides.values()), 'curves': curves, 'events': ev,
            'height': round(st.mean(h for h, _ in hm.values()), 1), 'mass': round(st.mean(m for _, m in hm.values()), 1)}

# ---------------------------------------------------------------- 2. Van Criekinge et al.: trunk, head, arms, centre of mass, EMG
VC_CHANNELS = {   # our name: (c3d label without the side letter, coordinate: 0 sagittal, 1 frontal, 2 transverse)
    'pelvisTilt': ('PelvisAngles', 0), 'pelvisObl': ('PelvisAngles', 1), 'pelvisRot': ('PelvisAngles', 2),
    'thoraxTilt': ('ThoraxAngles', 0), 'thoraxObl': ('ThoraxAngles', 1), 'thoraxRot': ('ThoraxAngles', 2),
    'headTilt': ('HeadAngles', 0), 'headObl': ('HeadAngles', 1), 'headRot': ('HeadAngles', 2),
    'shoulder': ('ShoulderAngles', 0), 'shoulderAbd': ('ShoulderAngles', 1), 'elbow': ('ElbowAngles', 0)}
def ok(v):
    """a stretch of samples with no gap (no invalid frame) and nothing absurd in it"""
    return all(x == x and abs(x) < 1e5 for x in v)

def vancriekinge():
    names = {}; upper = {}; com = {}; place = []
    for f in sorted(glob.glob('dl/vc/SUBJ* (1).c3d'), key=lambda f: int(re.search(r'SUBJ(\d+)', f).group(1))):
        b = open(f, 'rb').read(); p = c3d_params(b); name = p.get('SUBJECTS:NAMES', ['?'])[0]
        m = re.findall(r'(\d{8})([mv])', name)
        if not m or int(m[-1][0][:4]) < 1983 or name in names.values(): continue
        names[int(re.search(r'SUBJ(\d+)', f).group(1))] = name
        rate = p['POINT:RATE'][0]; first = p['TRIAL:ACTUAL_START_FIELD']; first = first[0] + first[1] * 65536
        curves = {k: [] for k in VC_CHANNELS}; cl, cv = [], []
        C = c3d_points(b, p, 'CentreOfMass'); O = c3d_points(b, p, 'PELO')
        for side, ctx in (('L', 'Left'), ('R', 'Right')):
            fs = sorted(t for c, l, t in events(p) if c == ctx and l == 'Foot Strike')
            pts = {lab: c3d_points(b, p, side + lab) for lab in {v[0] for v in VC_CHANNELS.values()}}
            for a, c in zip(fs, fs[1:]):
                ia, ic = a * rate - first, c * rate - first
                if ia < 0 or ic > p['POINT:FRAMES'][0] % 65536 - 1: continue
                for k, (lab, j) in VC_CHANNELS.items():
                    v = pts[lab]
                    if v and ok(v[j][int(ia):int(ic) + 2]): curves[k].append(resample(v[j], ia, ic))
                if C and all(ok(q[int(ia):int(ic) + 2]) for q in C):
                    x, y, z = (resample(C[j], ia, ic) for j in range(3))
                    fwd = 1 if x[-1] > x[0] else -1                     # walking along +x or -x (z is up: then +y is to the left for +x)
                    toward = -1 if side == 'R' else 1                    # towards this stride's own side: the right is -left
                    cl.append([v * fwd * toward for v in detrend(y)]); cv.append(detrend(z))
                    if O and all(ok(q[int(ia):int(ic) + 2]) for q in O):
                        ox, _, oz = (resample(O[j], ia, ic) for j in (0, 1, 2)); height = st.mean(oz)   # (the height of the hip centres over the stride)
                        place.append({'name': name, 'height': st.mean(z) / height, 'above': st.mean(a - o for a, o in zip(z, oz)) / height, 'ahead': st.mean((a - o) * fwd for a, o in zip(x, ox)) / height})
        if all(curves[k] for k in VC_CHANNELS): upper[name] = {k: mean_curves(v) for k, v in curves.items()}
        if cl: com[name] = {'lat': mean_curves(cl), 'vert': mean_curves(cv)}
    up = {k: mean_curves([u[k] for u in upper.values()]) for k in VC_CHANNELS}
    sexes = [re.findall(r'(\d{8})([mv])', n)[-1][1] for n in upper]
    per = {}
    for q in place: per.setdefault(q['name'], []).append(q)
    pl = {k: st.mean(st.mean(x[k] for x in v) for v in per.values()) for k in ('height', 'above', 'ahead')}
    sheets, rows = xlsx_sheets('dl/vc/VC_normalized.xlsx')
    emg = {}
    cols = ['TAnorm', 'GASnorm', 'VLnorm', 'RFnorm', 'BFnorm', 'STnorm', 'ERSnorm']
    for s in names:
        R = rows(f'Sub{s:02d}'); head = R[0]; data = [r for r in R[1:] if r and r[0] != '']
        for c in cols:
            i = head.index(c); v = [data[k * 10][i] if i < len(data[k * 10]) else '' for k in range(101)]
            if all(x not in ('', 'NaN', 'nan') for x in v): emg.setdefault(c, []).append([float(x) for x in v])
    return {'young': len(names), 'nUpper': len(upper), 'women': sexes.count('v'), 'men': sexes.count('m'), 'upper': up,
            'nCom': len(com), 'comLat': mean_curves([c['lat'] for c in com.values()]), 'comVert': mean_curves([c['vert'] for c in com.values()]), 'nPlace': len(per), 'place': pl,
            'nEmg': {c: len(v) for c, v in emg.items()}, 'emg': {c[:-4]: mean_curves(v) for c, v in emg.items()}}

if __name__ == '__main__':
    out = os.path.join(sys.argv[1], 'web/src/bodymotion/gaitdata.ts')
    F = {sx: {cond: fukuchi(cond, sx) for cond in 'CF'} for sx in 'MF'}
    V = vancriekinge()
    r1 = lambda v: '[' + ', '.join(f'{x:.1f}' for x in v) + ']'
    r2 = lambda v: '[' + ', '.join(f'{x:.2f}' for x in v) + ']'
    def speed(d, key):
        a = d['curves']; e = d['events']
        gaps = ', '.join(f'{k} {d["n"] - v}' for k, v in d['counts'].items() if v < d['n'])
        return (f"    {key}: {{\n      /** participants averaged for the curves, and for the events (strides){f'; left out of a curve for a gap in it: {gaps}' if gaps else ''}; their mean height (cm) and mass (kg) */\n      n: {d['n']}, nEvents: {d['nEvents']}, strides: {d['strides']}, height: {d['height']}, mass: {d['mass']},\n"
                f"      /** stride time (s) and walking speed (m/s): mean and SD over participants */\n      stride: {list(e['T'])}, speed: {list(e['speed'])},\n"
                f"      /** toe off of the same foot, toe off and heel strike of the other foot: fractions of the stride from heel strike, mean and SD */\n      toeOff: {list(e['toeOff'])}, oppToeOff: {list(e['oppToeOff'])}, oppHeelStrike: {list(e['oppHeelStrike'])},\n"
                f"      /** angles over the stride from this foot's heel strike, degrees, 101 points, each side from its own heel strike (Visual3D, as published): pelvis in the room: tilt (anterior +), obliquity (this side up +), rotation (this side forwards +); hip, thigh against pelvis: flexion +, adduction +, internal rotation +; knee flexion +; ankle dorsiflexion +; foot against the floor (toe up +) */\n"
                + ''.join(f"      {k}: {r1(a[k])},\n" for k in WBDS_ANGLES)
                + f"      /** ground reaction force under this foot, N per kg of body mass, 101 points: fore-aft (forwards +), vertical (up +), side to side (towards the midline +) */\n"
                + ''.join(f"      {k}: {r2(a[k])},\n" for k in WBDS_GRF) + '    },\n')
    def sex(sx, key, word):
        return f"  /** young {word} */\n  {key}: {{\n" + speed(F[sx]['C'], 'comfortable') + speed(F[sx]['F'], 'fast') + '  },\n'
    text = ('/**\n * Recorded walking data, averaged by pipeline/gait/build.py from the files pipeline/gait/fetch.py downloads (see there\n'
            ' * for what is averaged how). Do not edit by hand: run the two scripts again.\n *\n'
            ' * FUKUCHI: Fukuchi, Fukuchi and Duarte 2018, PeerJ 6:e4640 (CC BY 4.0; https://doi.org/10.7717/peerj.4640); data\n'
            ' *   https://doi.org/10.6084/m9.figshare.5722711. Young adults walking overground at their comfortable and their fast speed,\n'
            ' *   men (m) and women (f) averaged apart.\n'
            ' * VAN_CRIEKINGE: Van Criekinge et al. 2023, Sci Data 10:852 (CC BY 4.0; https://doi.org/10.1038/s41597-023-02767-y); data\n'
            ' *   https://doi.org/10.6084/m9.figshare.c.6503791 (CC0 1.0). Young adults, barefoot, at their preferred speed; one mean for both sexes.\n */\n'
            'export const FUKUCHI = {\n' + sex('M', 'm', 'men') + sex('F', 'f', 'women') + '};\n'
            'export const VAN_CRIEKINGE = {\n'
            f"  /** participants born in 1983 or later in the files read (aged 21 to 36 at recording) */\n  young: {V['young']},\n"
            f"  /** participants with every one of the angles below ({V['women']} women, {V['men']} men) */\n  nUpper: {V['nUpper']}, women: {V['women']}, men: {V['men']},\n"
            f"  /** Plug-in Gait angles over the stride from the foot strike of the same side, degrees, 101 points: pelvis, thorax and head in the room (tilt, obliquity: this side up +, rotation: this side forwards +); shoulder flexion (+, arm forwards of the trunk) and abduction (+), against the thorax; elbow flexion (+) */\n"
            + ''.join(f"  {k}: {r1(V['upper'][k])},\n" for k in VC_CHANNELS)
            + f"  /** the model's centre of mass over the stride, mm, each less its trend over the stride and its mean: sway towards this side (+) and rise (+); strides that run into a gap in the recording (frames the c3d marks invalid) are left out; not used by the app (the centre of mass shown is worked out from the force; this one is the model's, kept for comparison); participants */\n  nCom: {V['nCom']},\n  comLat: {r1(V['comLat'])},\n  comVert: {r1(V['comVert'])},\n"
            + f"  /** where the centre of mass lies, the mean over a stride, as shares of the height above the floor of the model's pelvis origin (midway between the hip centres): its height, and how far it lies above and ahead of that origin; participants */\n  nPlace: {V['nPlace']}, comHeight: {V['place']['height']:.4f}, comAbovePelvis: {V['place']['above']:.4f}, comAheadOfPelvis: {V['place']['ahead']:.4f},\n"
            + f"  /** participants averaged for each muscle, and the EMG linear envelopes over the stride from heel strike (each normalised to its own maximum over that participant's strides, both sides averaged), 101 points. ERS: erector spinae */\n  nEmg: {json.dumps({k[:-4]: v for k, v in V['nEmg'].items()})},\n"
            + ''.join(f"  {k}: {r2(v)},\n" for k, v in V['emg'].items()) + '};\n')
    open(out, 'w').write(text)
    for sx in 'MF':
        for c in 'CF': print(sx, c, F[sx][c]['n'], F[sx][c]['counts'], F[sx][c]['nEvents'], F[sx][c]['strides'], F[sx][c]['events'], F[sx][c]['height'], F[sx][c]['mass'])
    print('VC', V['young'], V['nUpper'], V['women'], V['men'], V['nCom'], V['nPlace'], V['place'], V['nEmg'])
