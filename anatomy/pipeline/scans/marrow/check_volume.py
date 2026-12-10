"""Does the authors' mesh lie on their filtered volume? Not part of the build: a check that was run once.

Reads R4_final.nrrd of Zenodo 128884 a section at a time (nrrd.py; averaged to 1.12 x 1.12 x 1 um), makes the mesh
R4_diameter.ply of Zenodo 129037 solid on a grid of 2 um, and prints how well the two overlap for several grey levels
and for the possible flips. Result of our run: the mesh sits on the volume with x = -column * 0.28, y = -row * 0.28,
z = slice (overlap / union 0.65 at grey level 100, under 0.08 for every flip); the mesh is fuller than the volume
because its hollows are filled and its inner contours removed, and it lacks the unconnected pieces under 70 um.

usage: python3 -I check_volume.py <dl dir>"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
import meshlib, nrrd

dl = sys.argv[1]
v, f, q = meshlib.load(os.path.join(dl, 'z129037', 'R4_diameter.ply'))
solid = meshlib.voxelise(v, f, np.array([-980.0, -980.0, 0.0]), (490, 490, 70), 2.0)
vol, hdr = nrrd.reduced(os.path.join(dl, 'z128884', 'R4_final.nrrd'), 4, 1); print({k: hdr[k] for k in hdr if k != '_offset'})
zz = vol.reshape(70, 2, 875, 875).mean(1); idx = np.clip(((np.arange(490) + 0.5) * 2.0 / 1.12).astype(int), 0, 874)
vm = np.transpose(zz[:, idx][:, :, idx], (2, 1, 0))[::-1, ::-1, :]                # [x, y, z] with x = -column, y = -row
print('mesh solid share', round(float(solid.mean()), 4))
for t in (40, 70, 100, 128, 150):
    b = vm >= t; print('grey level', t, 'share', round(float(b.mean()), 4), 'overlap / union', round(float((b & solid).sum() / (b | solid).sum()), 3))
b = vm >= 100
for name, c in (('x flipped', b[::-1]), ('y flipped', b[:, ::-1]), ('z flipped', b[:, :, ::-1])):
    print(name, round(float((c & solid).sum() / (c | solid).sum()), 3))
print('peak MB', round(lowmem.peak_mb()))
