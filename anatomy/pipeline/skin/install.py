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
# a region that had no patch in an earlier build, and so lost its entry, gets it back from the atlas's manifest
before = json.load(open(os.path.join(S, 'manifest.before.json')))['organs']
back = [z for z in built['male'] if z not in man['organs'] and z in before and z not in built.get('extra', {})]
for z in back: man['organs'][z] = dict(before[z])
if back: print('restored', sorted(before[z]['name'] for z in back))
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
# the female body's own parts (pipeline/skin/female_parts.py), and the atlas's that they stand in for
fo = os.path.join(S, 'female_organs.json')
if os.path.exists(fo):
    for zid in [z for z, o in man['organs'].items() if o.get('source_material') == 'female']:
        o = man['organs'].pop(zid); man['systems'][o['system']]['meshes'] -= 1; man['systems'][o['system']]['tris'] -= o['tris']
    for zid, o in json.load(open(fo)).items():
        man['organs'][zid] = o; man['systems'][o['system']]['meshes'] += 1; man['systems'][o['system']]['tris'] += o['tris']
    for zid in ('hip-bone-l', 'hip-bone-r', 'sacrum', 'coccyx', 'urinary-bladder'): man['organs'][zid]['sex'] = 'm'
    shutil.copy(os.path.join(S, 'female.glb'), os.path.join(ASSETS, 'female.glb'))
    man['female']['parts'] = 'female.glb'
# the male's anal canal, modelled in-house (pipeline/skin/perineum.py): a file of its own
po = os.path.join(S, 'perineum_organs.json')
if os.path.exists(po):
    for zid, o in json.load(open(po)).items():
        if zid in man['organs']: old = man['organs'][zid]; man['systems'][old['system']]['meshes'] -= 1; man['systems'][old['system']]['tris'] -= old['tris']
        man['organs'][zid] = o; man['systems'][o['system']]['meshes'] += 1; man['systems'][o['system']]['tris'] += o['tris']
    shutil.copy(os.path.join(S, 'perineum.glb'), os.path.join(ASSETS, 'perineum.glb'))
    if 'perineum.glb' not in man.setdefault('files', []): man['files'].append('perineum.glb')
open(path, 'w').write(json.dumps(man, indent=1))
print(f'{len(skin)} skin entries; removed {len(gone)}: {sorted(set(gone))}')
