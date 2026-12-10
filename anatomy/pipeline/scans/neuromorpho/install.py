"""Put the five traced neurons (build.py) into one file for the scene "Real neurons", side by side at one scale.

    python3 install.py <work dir>      work dir holds micro-neuron.glb, micro-purkinje.glb, micro-motoneuron.glb,
                                       micro-ganglion.glb, micro-mitral.glb (written by build.py)
                                       writes ../../../web/public/assets/micro-neurons.glb

Each cell keeps its size and shape (micrometres); it is only moved along x to its place in the row, and its nodes are
renamed <cell>_<compartment>. Where each stands is printed, for the scene.
"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
import importlib.util


def load(name, *path):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, '..', '..', *path)); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m


read_glb = load('skin_common', 'skin', 'common.py').read_glb; mol = load('mol_common', 'molecules', 'common.py')

work = sys.argv[1]; GAP = 150.0
CELLS = [('pyramidal', 'micro-neuron.glb'), ('purkinje', 'micro-purkinje.glb'), ('motor', 'micro-motoneuron.glb'), ('ganglion', 'micro-ganglion.glb'), ('mitral', 'micro-mitral.glb')]
out, x = {}, 0.0
for name, file in CELLS:
    _, parts = read_glb(os.path.join(work, file)); allv = np.vstack([p['v'] for p in parts])
    lo, hi = allv.min(0), allv.max(0); shift = np.array([x - lo[0], 0.0, 0.0])
    for p in parts: out[f"{name}_{p['name']}"] = ((p['v'] + shift).astype(np.float32), p['f'].astype(np.uint32))
    print(f'{name:10s} soma at x = {shift[0]:8.1f}   box x {x:8.1f} .. {x + hi[0] - lo[0]:8.1f}   y {lo[1]:8.1f} .. {hi[1]:8.1f}   z {lo[2]:7.1f} .. {hi[2]:7.1f}')
    x += hi[0] - lo[0] + GAP
mol.save(os.path.join(HERE, '..', '..', '..', 'web', 'public', 'assets', 'micro-neurons.glb'), out)
