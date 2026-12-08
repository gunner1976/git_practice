#!/usr/bin/env python3
"""Pack the built app for a host that serves pages, scripts and data files but not model files (a claude.ai artifact).

    cd web && npm run build && python3 ../deploy/pack-artifact.py <output directory>

Writes <out>/anatomy-explorer.html (the page: title, styles, markup, one module script) and <out>/assets/ with the
app's scripts, the manifest and every model file as base64 text in pieces of at most 9 MB
(`<file>.<n>.txt`; the manifest's `split` and `split_encoding` tell the loader). The page is published with the
files in assets/ beside it, in batches of at most 64 MB.
"""
import base64, json, os, re, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, '..', 'web')
ASSETS = os.path.join(WEB, 'public', 'assets')
DIST = os.path.join(WEB, 'dist')
PIECE = 9_000_000


def main(out):
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(os.path.join(out, 'assets'))
    built = os.listdir(os.path.join(DIST, 'assets'))
    for f in built:
        if f.endswith('.js'):
            shutil.copy(os.path.join(DIST, 'assets', f), os.path.join(out, 'assets', f))
    css = next(f for f in built if f.endswith('.css'))
    js = next(f for f in built if f.startswith('index-') and f.endswith('.js'))
    html = open(os.path.join(DIST, 'index.html')).read()
    body = re.search(r'<body>(.*)</body>', html, re.S).group(1)
    body = re.sub(r'\s*<script type="module"[^>]*></script>', '', body)
    with open(os.path.join(out, 'anatomy-explorer.html'), 'w') as f:
        f.write(f'<title>Anatomy Explorer</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n<style>\n{open(os.path.join(DIST, "assets", css)).read()}\n:root {{ color-scheme: dark; }}\n</style>\n'
                f'{body.strip()}\n<script type="module" src="assets/{js}"></script>\n')
    man = json.load(open(os.path.join(ASSETS, 'manifest.json')))
    names, split = [], {}
    for system in man['systems'].values():
        opt = system['file'] if system['file'].endswith('.opt.glb') else system['file'].replace('.glb', '.opt.glb')
        if not os.path.exists(os.path.join(ASSETS, opt)):
            raise SystemExit(f'{opt} is missing: run npm run optimize first')
        system['file'] = opt
        names.append(opt)
    names.append(man['inhouse']['file'])
    if man.get('female'):                                   # the female skin and the grid that carries the rest of the body
        man['female']['skin'] = man['female']['skin'].replace('.glb', '.opt.glb')
        names += [man['female']['skin'], man['female']['warp']]
        if man['female'].get('parts'):
            man['female']['parts'] = man['female']['parts'].replace('.glb', '.opt.glb'); names.append(man['female']['parts'])
    for o in man['organs'].values():                        # structures kept in a file of their own (the scanned heart)
        if o.get('file'):
            o['file'] = o['file'] if o['file'].endswith('.opt.glb') else o['file'].replace('.glb', '.opt.glb')
            if o['file'] not in names: names.append(o['file'])
    for key, file in (man.get('scans') or {}).items():      # microscopic scenes made from real data
        opt = file if file.endswith('.opt.glb') else file.replace('.glb', '.opt.glb')
        if not os.path.exists(os.path.join(ASSETS, opt)):
            raise SystemExit(f'{opt} is missing: run npm run optimize first')
        man['scans'][key] = opt
        names.append(opt)
    for name in names:
        data = open(os.path.join(ASSETS, name), 'rb').read()
        n = -(-len(data) // PIECE)
        step = -(-len(data) // n)
        for i in range(n):
            with open(os.path.join(out, 'assets', f'{name}.{i}.txt'), 'w') as f:
                f.write(base64.b64encode(data[i * step:(i + 1) * step]).decode())
        split[name] = n
    man['split'], man['split_encoding'] = split, 'base64'
    with open(os.path.join(out, 'assets', 'manifest.json'), 'w') as f:
        f.write(json.dumps(man, separators=(',', ':')))
    shutil.copy(os.path.join(ASSETS, 'sheets.json'), os.path.join(out, 'assets', 'sheets.json'))
    files = sorted(os.listdir(os.path.join(out, 'assets')))
    total = sum(os.path.getsize(os.path.join(out, 'assets', f)) for f in files)
    print(f'{len(files)} files, {total / 1e6:.1f} MB, largest {max(os.path.getsize(os.path.join(out, "assets", f)) for f in files) / 1e6:.1f} MB -> {out}')


if __name__ == '__main__':
    main(sys.argv[1])
