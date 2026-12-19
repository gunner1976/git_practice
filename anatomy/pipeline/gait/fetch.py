"""Downloads for the walking motion (web/src/bodymotion/gait.ts), read 2026-12-18. Run from a work directory with
`python3 -I <this folder>/fetch.py`; the files go to its dl/ subfolder (downloaded files are data, never run). Only the
members needed are read out of each archive, by HTTP range requests against figshare's file links.

1. Fukuchi, Fukuchi and Duarte 2018, "A public dataset of overground and treadmill walking kinematics and kinetics in
   healthy individuals", PeerJ 6:e4640 (CC BY 4.0; https://doi.org/10.7717/peerj.4640); data at figshare,
   https://doi.org/10.6084/m9.figshare.5722711 (the paper: "All data are available at Figshare").
   - WBDSascii.zip: the processed angles, *walkO[CF]ang.txt, and kinetics, *walkO[CF]knt.txt (overground, comfortable
     and fast: each participant's ensemble average over the gait cycle, 101 points; the kinetics hold the ground
     reaction force of each foot, N/kg);
   - WBDSc3dWithGaitEvents.zip: the first three overground trials at each speed, for their gait events;
   - WBDSinfo.csv: age group, sex, speed of each trial.
2. Van Criekinge, Saeys, Truijen, Vereeck, Sloot and Hallemans 2023, "A full-body motion capture gait dataset of 138
   able-bodied adults across the life span and 50 stroke survivors", Sci Data 10:852 (CC BY 4.0;
   https://doi.org/10.1038/s41597-023-02767-y); data at figshare, collection https://doi.org/10.6084/m9.figshare.c.6503791,
   each item CC0 1.0 (the workbook asks that the paper be cited).
   - 138_HealthyPiG.zip: the first walking trial (1) of each participant, for the pelvis, thorax, head, shoulder and
     elbow angles of the full-body model and its centre of mass;
   - MAT_normalizedData_AbleBodiedAdults_v06-03-23.xlsx: stride-normalised sagittal angles and EMG envelopes.
Licences read again 2026-12-18 from the figshare API: items 24192480 (the c3d files) and 24192489 (the workbook) CC0;
article 5722711 (Fukuchi) lists none of its own (the paper says all data are there; read as the paper's CC BY 4.0).
"""
import io, os, re, struct, sys, urllib.request, zipfile, zlib

def head(url):
    r = urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=60)
    return r.geturl(), int(r.headers['Content-Length'])

def ranged(u, a, b):
    return urllib.request.urlopen(urllib.request.Request(u, headers={'Range': f'bytes={a}-{b}'}), timeout=300).read()

def members(url, out, *patterns):
    """the members of a remote zip whose names match, each read with one range request (the link is renewed when it expires)"""
    os.makedirs(out, exist_ok=True)
    u, size = head(url)
    tail = ranged(u, max(0, size - (1 << 22)), size - 1)
    class Tail(io.RawIOBase):
        pos = 0
        def seekable(s): return True
        def readable(s): return True
        def tell(s): return s.pos
        def seek(s, o, w=0): s.pos = o if w == 0 else s.pos + o if w == 1 else size + o; return s.pos
        def read(s, n=-1):
            base = size - len(tail); n = size - s.pos if n < 0 else n
            d = tail[s.pos - base: s.pos - base + n]; s.pos += len(d); return d
    pats = [re.compile(p) for p in patterns]
    for i in zipfile.ZipFile(Tail()).infolist():
        if not any(p.search(i.filename) for p in pats): continue
        dst = os.path.join(out, os.path.basename(i.filename))
        if os.path.exists(dst) and os.path.getsize(dst) == i.file_size: continue
        for attempt in range(3):
            try: h = ranged(u, i.header_offset, i.header_offset + 30 + 1024 + i.compress_size); break
            except Exception:
                if attempt == 2: raise
                u, size = head(url)
        nl, xl = struct.unpack('<HH', h[26:30]); data = h[30 + nl + xl: 30 + nl + xl + i.compress_size]
        if i.compress_type == 8: data = zlib.decompressobj(-15).decompress(data)
        open(dst, 'wb').write(data)

def file(url, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if not os.path.exists(dst): open(dst, 'wb').write(urllib.request.urlopen(url, timeout=600).read())

if __name__ == '__main__':
    F = 'https://ndownloader.figshare.com/files/'
    members(F + '68194516', 'dl/wbds', r'walkO[CF]ang\.txt$')            # WBDSascii.zip
    members(F + '68194516', 'dl/wbdsknt', r'walkO[CF]knt\.txt$')         # (the same archive: kinetics)
    members(F + '12403928', 'dl/wbdsev', r'walkO0[123][CF]\.c3d$')       # WBDSc3dWithGaitEvents.zip
    file(F + '68504641', 'dl/wbds/WBDSinfo.csv')
    members(F + '42450060', 'dl/vc', r'SUBJ[0-9]+ \(1\)\.c3d$')           # 138_HealthyPiG.zip
    file(F + '42450072', 'dl/vc/VC_normalized.xlsx')
    print('done')
