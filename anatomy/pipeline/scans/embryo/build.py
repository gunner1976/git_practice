"""Rebuild everything from the downloads: both GLBs, their measurements, the label anchor points and the previews.
Usage: python3 -I build.py <dl dir> <out dir>      (run fetch.sh <dl dir> first)
  micro-embryo8.glb      build_embryo8.py      six human embryos (NIH 3D, CC BY), millimetres
  micro-germlayers.glb   build_germlayers.py   three mouse embryos (eMouseAtlas, CC BY 4.0), micrometres
Helpers: list_stl.py (STL reader), nii.py (NIfTI reader), meshing.py (weld, decimate, label mask -> surface),
axis.py (notochord centreline), render.py / preview.py / glbread.py (pictures), landmarks_embryo8.py (label points),
check_ema.py (which label each STL of Surfaces.zip really is), entry_meta.py (what each NIH 3D entry page says)."""
import sys, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
dl, out = sys.argv[1], sys.argv[2]
def run(*a): print('>', ' '.join(a)); subprocess.check_call([sys.executable, '-I', *a])
run(f'{HERE}/build_embryo8.py', f'{dl}/nih', f'{out}/micro-embryo8.glb', f'{out}/measure-embryo8.json')
run(f'{HERE}/landmarks_embryo8.py', f'{out}/micro-embryo8.glb', f'{out}/landmarks-embryo8.json')
run(f'{HERE}/preview.py', f'{out}/micro-embryo8.glb', f'{out}/preview-embryo8.png', 'embryo8')
run(f'{HERE}/build_germlayers.py', f'{dl}/ema', f'{out}/micro-germlayers.glb', f'{out}/measure-germlayers.json')
run(f'{HERE}/preview.py', f'{out}/micro-germlayers.glb', f'{out}/preview-germlayers.png', 'germlayers')
