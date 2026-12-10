"""Does the authors' mesh lie on the stain of the registered sections? Not part of the build: a check by eye.

Draws, on one registered section of region 4 (Zenodo 128996, R4.zip), the triangles of R4_diameter.ply (Zenodo
129037) that cross the plane of that section (z = 7 um x (section - 1)), as red dots. In our run (section 11) the dots
trace the outer edge of the brown vessel walls everywhere in the block, which also shows that fat and bone read from
the sections can be set beside the mesh without further registration.

usage: python3 -I check_overlay.py <dl dir> <section 1..21> <out.jpg>"""
import io, os, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
from PIL import Image, ImageDraw
import meshlib, build
Image.MAX_IMAGE_PIXELS = None

dl, sec, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
v, f, q = meshlib.load(os.path.join(dl, 'z129037', 'R4_diameter.ply')); z = build.SECTION * (sec - 1)
zz = v[:, 2][f]; c = v[f[(zz.min(1) <= z) & (zz.max(1) >= z)]].mean(1)
zf = zipfile.ZipFile(os.path.join(dl, 'z128996', 'R4.zip')); name = sorted(n for n in zf.namelist() if n.lower().endswith('.tiff'))[sec - 1]
im = Image.open(io.BytesIO(zf.read(name))).convert('RGB'); d = ImageDraw.Draw(im)
for x, y in zip(-c[:, 0] / build.PX, -c[:, 1] / build.PX): d.point((x, y), fill=(255, 0, 0))
box = [int(t / build.PX) for t in (build.CROP_U[0], build.CROP_W[0], build.CROP_U[1], build.CROP_W[1])]
im.crop(box).save(out, quality=88); print(name, 'triangles on the plane', len(c), 'peak MB', round(lowmem.peak_mb()))
