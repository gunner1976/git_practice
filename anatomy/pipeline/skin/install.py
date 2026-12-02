"""Put the built skin into the app's assets: copy the files and bring the manifest's skin entries up to date.

    python3 install.py <work dir>      then: cd ../../web && npm run optimize integumentary integumentary.f
"""
import json, os, shutil, sys

S = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', '..', 'web', 'public', 'assets')
built = json.load(open(os.path.join(S, 'skin_organs.json')))
path = os.path.join(ASSETS, 'manifest.json')
man = json.load(open(path))
src = lambda p: [p[0], -p[2], p[1]]                                   # app space (y up) -> the manifest's (z up)
gone = []
for zid, o in list(man['organs'].items()):
    if o['system'] != 'integumentary': continue
    if zid not in built['male'] or zid in built.get('extra', {}): gone.append(o['name']); del man['organs'][zid]; continue
    b = built['male'][zid]; a, c = src(b['min']), src(b['max'])
    o['bbox'] = {'min': [round(min(a[k], c[k]), 4) for k in range(3)], 'max': [round(max(a[k], c[k]), 4) for k in range(3)]}
    o['tris'] = b['tris']
    o.pop('tissues', None)
for zid, o in built.get('extra', {}).items(): man['organs'][zid] = o
skin = [o for o in man['organs'].values() if o['system'] == 'integumentary']
sysm = man['systems']['integumentary']
sysm['meshes'], sysm['tris'] = len(skin), sum(o['tris'] for o in skin)
sysm['source'] = 'MakeHuman base mesh (CC0), fitted to the atlas skin'
for name in ('integumentary.glb', 'integumentary.f.glb'):
    shutil.copy(os.path.join(S, name), os.path.join(ASSETS, name))
sysm['bytes'] = os.path.getsize(os.path.join(ASSETS, 'integumentary.glb'))
if os.path.exists(os.path.join(S, 'female.warp.bin')):
    shutil.copy(os.path.join(S, 'female.warp.bin'), os.path.join(ASSETS, 'female.warp.bin'))
    man['female'] = dict(json.load(open(os.path.join(S, 'female.warp.json'))), warp='female.warp.bin', skin='integumentary.f.glb')
open(path, 'w').write(json.dumps(man, indent=1))
print(f'{len(skin)} skin entries; removed {len(gone)}: {sorted(set(gone))}')
