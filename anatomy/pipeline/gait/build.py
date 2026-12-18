"""The recorded walking data that web/src/bodymotion/gait.ts plays, averaged here from the files fetch.py downloads, and
written to web/src/bodymotion/gaitdata.ts. Run from the same work directory: `python3 -I <this folder>/build.py <repo>/anatomy`.

Young adults only. From Fukuchi et al. 2018 (overground, comfortable and fast speed): each participant's own ensemble
average of the sagittal pelvis, hip, knee, ankle and foot angles (the left and right sides averaged, each from its own
heel strike), then the mean over participants; the gait events Visual3D wrote into the c3d files, stride by stride
(a stride is used where it holds exactly one toe off of its own foot and one toe off and one heel strike of the other,
in that order), averaged per participant and then over participants. From Van Criekinge et al. 2023 (preferred speed):
the shoulder and elbow flexion of the Plug-in Gait full-body model in each participant's first walking trial, stride by
stride from the foot strike of the same side (both sides together), averaged per participant and then over
participants; and the EMG linear envelopes of the workbook (each muscle normalised to its maximum over that
participant's strides, the two sides averaged), the mean over participants. A participant counts as young in the
second set if born in 1983 or later (the year of birth is the start of the subject name in the c3d files); one name
that appears twice is counted once.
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

def c3d_point(b, p, label):
    """the first coordinate (the sagittal angle, for an angle channel) of a point over the trial"""
    n = p['POINT:USED'][0]; scale = p['POINT:SCALE'][0]; start = (p['POINT:DATA_START'][0] - 1) * 512
    labels = [l.strip() for l in list(p.get('POINT:LABELS', [])) + list(p.get('POINT:LABELS2', []))][:n]
    frames = p['POINT:FRAMES'][0] % 65536; na = p.get('ANALOG:USED', [0])[0]
    per = int(round(p.get('ANALOG:RATE', p['POINT:RATE'])[0] / p['POINT:RATE'][0])) if na else 0
    fl = scale < 0; sz = 4 if fl else 2; fb = (n * 4 + na * per) * sz
    if label not in labels: return None
    i = labels.index(label)
    out = []
    for k in range(frames):
        o = start + k * fb + i * 4 * sz
        out.append(struct.unpack('<f', b[o:o + 4])[0] if fl else struct.unpack('<h', b[o:o + 2])[0] * abs(scale))
    return out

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

# ---------------------------------------------------------------- 1. Fukuchi et al.: angles and events
def fukuchi(cond):
    info = list(csv.DictReader(open('dl/wbds/WBDSinfo.csv')))
    young = {int(r['Subject']) for r in info if r['AgeGroup'] == 'Young'}
    speed = {r['FileName'][:-4]: float(r['GaitSpeed(m/s)']) for r in info if r['GaitSpeed(m/s)'] not in ('--', '')}
    per = []
    for f in sorted(glob.glob(f'dl/wbds/WBDS*walkO{cond}ang.txt')):
        if int(os.path.basename(f)[4:6]) not in young: continue
        lines = [l.split('\t') for l in open(f).read().strip().split('\n')]
        head = [h.strip() for h in lines[0]]; rows = [[float(x) for x in l] for l in lines[1:]]
        col = lambda h: [r[head.index(h)] for r in rows]
        both = lambda name: [(a + b) / 2 for a, b in zip(col('R' + name), col('L' + name))]
        c = {k: both(k + 'AngleZ') for k in ('Pelvis', 'Hip', 'Knee', 'Ankle', 'Foot')}
        per.append({k: v for k, v in c.items() if all(x == x for x in v)})          # (a curve with a gap in it is left out of that mean)
    angles = {k: mean_curves([p[k] for p in per if k in p]) for k in ('Pelvis', 'Hip', 'Knee', 'Ankle', 'Foot')}
    missing = {k: sum(1 for p in per if k not in p) for k in angles}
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
    return {'n': len(per) - max(missing.values()), 'missing': missing, 'nEvents': len(strides), 'strides': sum(len(v) for v in strides.values()), 'angles': angles, 'events': ev}

# ---------------------------------------------------------------- 2. Van Criekinge et al.: arms and EMG
def vancriekinge():
    names = {}; arms = {}
    for f in sorted(glob.glob('dl/vc/SUBJ* (1).c3d'), key=lambda f: int(re.search(r'SUBJ(\d+)', f).group(1))):
        b = open(f, 'rb').read(); p = c3d_params(b); name = p.get('SUBJECTS:NAMES', ['?'])[0]
        m = re.findall(r'(\d{8})[mv]', name)
        if not m or int(m[-1][:4]) < 1983 or name in names.values(): continue
        names[int(re.search(r'SUBJ(\d+)', f).group(1))] = name
        rate = p['POINT:RATE'][0]; first = p['TRIAL:ACTUAL_START_FIELD']; first = first[0] + first[1] * 65536
        curves = {'Shoulder': [], 'Elbow': []}
        for side, ctx in (('L', 'Left'), ('R', 'Right')):
            fs = sorted(t for c, l, t in events(p) if c == ctx and l == 'Foot Strike')
            for joint in curves:
                v = c3d_point(b, p, f'{side}{joint}Angles')
                if not v: continue
                for a, c in zip(fs, fs[1:]):
                    ia, ic = a * rate - first, c * rate - first
                    if ia >= 0 and ic <= len(v) - 1: curves[joint].append(resample(v, ia, ic))
        if curves['Shoulder'] and curves['Elbow']: arms[name] = {k: mean_curves(c) for k, c in curves.items()}
    arm = {k: mean_curves([a[k] for a in arms.values()]) for k in ('Shoulder', 'Elbow')}
    sheets, rows = xlsx_sheets('dl/vc/VC_normalized.xlsx')
    emg, ang = {}, {}
    cols = ['TAnorm', 'GASnorm', 'VLnorm', 'RFnorm', 'BFnorm', 'STnorm']
    for s in names:
        R = rows(f'Sub{s:02d}'); head = R[0]; data = [r for r in R[1:] if r and r[0] != '']
        for c in cols:
            i = head.index(c); v = [data[k * 10][i] if i < len(data[k * 10]) else '' for k in range(101)]
            if all(x not in ('', 'NaN', 'nan') for x in v): emg.setdefault(c, []).append([float(x) for x in v])
    return {'nArms': len(arms), 'arms': arm, 'nEmg': {c: len(v) for c, v in emg.items()}, 'emg': {c[:-4]: mean_curves(v) for c, v in emg.items()}, 'young': len(names)}

if __name__ == '__main__':
    out = os.path.join(sys.argv[1], 'web/src/bodymotion/gaitdata.ts')
    C, F, V = fukuchi('C'), fukuchi('F'), vancriekinge()
    r1 = lambda v: '[' + ', '.join(f'{x:.1f}' for x in v) + ']'
    r2 = lambda v: '[' + ', '.join(f'{x:.2f}' for x in v) + ']'
    def speed(d, key):
        a = d['angles']; e = d['events']
        gaps = ', '.join(f'{k.lower()} {v}' for k, v in d['missing'].items() if v)
        return (f"  {key}: {{\n    /** participants averaged for the angles, and for the events (strides){f'; left out of one curve for a gap in it: {gaps}' if gaps else ''} */\n    n: {d['n']}, nEvents: {d['nEvents']}, strides: {d['strides']},\n"
                f"    /** stride time (s) and walking speed (m/s): mean and SD over participants */\n    stride: {list(e['T'])}, speed: {list(e['speed'])},\n"
                f"    /** toe off of the same foot, toe off and heel strike of the other foot: fractions of the stride from heel strike, mean and SD */\n    toeOff: {list(e['toeOff'])}, oppToeOff: {list(e['oppToeOff'])}, oppHeelStrike: {list(e['oppHeelStrike'])},\n"
                f"    /** sagittal angles over the stride from heel strike, degrees, 101 points: pelvis (anterior tilt +, in the room), hip (flexion +, thigh against pelvis), knee (flexion +), ankle (dorsiflexion +), foot (toe up +, against the floor) */\n"
                + ''.join(f"    {k.lower()}: {r1(a[k])},\n" for k in ('Pelvis', 'Hip', 'Knee', 'Ankle', 'Foot')) + '  },\n')
    text = ('/**\n * Recorded walking data, averaged by pipeline/gait/build.py from the files pipeline/gait/fetch.py downloads (see there\n'
            ' * for what is averaged how). Do not edit by hand: run the two scripts again.\n *\n'
            ' * FUKUCHI: Fukuchi, Fukuchi and Duarte 2018, PeerJ 6:e4640 (CC BY 4.0; https://doi.org/10.7717/peerj.4640); data\n'
            ' *   https://doi.org/10.6084/m9.figshare.5722711. Young adults walking overground at their comfortable and their fast speed.\n'
            ' * VAN_CRIEKINGE: Van Criekinge et al. 2023, Sci Data 10:852 (CC BY 4.0; https://doi.org/10.1038/s41597-023-02767-y); data\n'
            ' *   https://doi.org/10.6084/m9.figshare.c.6503791 (CC0 1.0). Young adults, barefoot, at their preferred speed.\n */\n'
            'export const FUKUCHI = {\n' + speed(C, 'comfortable') + speed(F, 'fast') + '};\n'
            'export const VAN_CRIEKINGE = {\n'
            f"  /** participants born in 1983 or later in the files read (aged 21 to 36 at recording) */\n  young: {V['young']},\n"
            f"  /** participants averaged for the arms; shoulder flexion (+, arm forwards of the trunk) and elbow flexion (+), degrees, over the stride from the foot strike of the same side, 101 points (Plug-in Gait) */\n  nArms: {V['nArms']},\n"
            f"  shoulder: {r1(V['arms']['Shoulder'])},\n  elbow: {r1(V['arms']['Elbow'])},\n"
            f"  /** participants averaged for each muscle, and the EMG linear envelopes over the stride from heel strike (each normalised to its own maximum over that participant's strides, both sides averaged), 101 points */\n  nEmg: {json.dumps({k[:-4]: v for k, v in V['nEmg'].items()})},\n"
            + ''.join(f"  {k}: {r2(v)},\n" for k, v in V['emg'].items()) + '};\n')
    open(out, 'w').write(text)
    print(out, C['n'], C['missing'], C['nEvents'], F['n'], F['missing'], F['nEvents'], V['nArms'], V['nEmg'])
