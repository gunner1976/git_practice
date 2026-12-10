"""Two scenes from real, openly licensed scan data: placental villi (micro-villi.glb) and the fetal heart
(micro-fetalheart.glb). Nothing in either file is modelled by hand: every surface is marching cubes of a label volume,
lightly smoothed, thinned, turned and centred. SOURCES.json holds the same account as data (URLs, licence sentences,
citations, doubts); measure-placenta.json and measure-fetalheart.json hold every number the scenes quote.

    sh fetch.sh <work dir>                 downloads (447 MB of placenta labels, 13 MB of heart atlas)
    python3 -I build.py <work dir>         both GLBs, both measure-*.json and both previews, into <work dir>
    then copy micro-villi.glb and micro-fetalheart.glb to web/public/assets/

Needs numpy, scipy, scikit-image, tifffile, fast_simplification, matplotlib and nibabel (MIT). Install nibabel as
"nibabel==5.3.3": nibabel 5.5 pulls numpy 2, which bpy 5.0.1 (used elsewhere in this pipeline) does not accept.
A full run takes about 15 minutes and under 4 GB of memory, nearly all of it the placenta.


A. micro-villi.glb (build_placenta.py). Unit: micrometres.

Data. BioImage Archive S-BIAD4303, "Human Placenta Data, Crops and Tissue Segmentation of Synchrotron micro-CT
images" (Rosalind Franklin Institute; released 2026-10-28; doi 10.6019/S-BIAD4303; licence field of the record:
"License: CC0"). Human placentas delivered by caesarean section; a punch biopsy of about 3 x 3 x 9 mm embedded in wax;
synchrotron X-ray micro-CT at Diamond Light Source beamline I13-2; 0.81 um isotropic voxels (stated in the record's
acquisition text and in the "Voxel Size" column of its file tables; the TIFF headers carry no pixel size). Of the
placentas that have a vessel mask, DAPHNE-61 is the only one recorded as "Normal pathology outcome and Normal
pathology"; it was perfused from both sides for 3 h, fixed, and a resin contrast agent was run into the fetal vessels.
Scan 167971 of it is used: a villous-tissue mask and a vessel mask, each 2010 x 1610 x 2010 voxels with values 0 and 1.
The masks were made by a U-Net (the Volume Segmantics package) trained on small hand-labelled cubes and then edited by
hand, in rounds: machine-made and hand-corrected, not a fully proofread tracing.

The block. Voxels z 400-1040, y 0-640, x 100-740: a cube 518.4 um on a side. Every 518 um block of the scan was scored
for a low share of tissue, a high share of thin villi and the presence of large and small vessels; this one holds a
stem villus with its vessels on one side and finger-like villi 40 to 80 um across on the other.

Nodes. villi (the surface between villous tissue and the space for the mother's blood, whole block) with
villi_block_faces (the flat faces where the sides of the block cut through tissue: a cut, not anatomy); villi_cut and
villi_cut_faces (the same with everything in front of the plane z = +40.5 um taken away, the mask being cut BEFORE
meshing so that the cut is closed); fetal_vessels (the hollow of the fetal vessels, whole block). 144,000 triangles.
The vessel mask has one value: arteries, veins and capillaries are not told apart, so there is one vessel node.

What the numbers say (measure-placenta.json): villous tissue is 54.8 % of the block (72.0 % of the whole scan), the
space between 45.2 %; villous surface 19.9 mm2 for each mm3 of placenta; local calibre of the villi, by volume, median
68 um, with 15.5 % under 40 um, 48.3 % from 40 to 80 um, 28.2 % from 80 to 150 um and 8.0 % over 150 um; vessel hollow
9.2 % of the villous volume, median calibre 40 um, widest 71 um.

Doubts. The capillary loops of the terminal villi are almost absent from the vessel mask: it fills 23.0 % of the thick
villi (80 um and over) and 1.3 % of the thinner ones, and only 6.5 % of its volume is under 10 um in calibre. Vessels
were filled under pressure and the tissue was fixed and embedded in wax, so calibres may differ from life. Villi that
touch are joined in the mask. Streaks and ragged edges of the mask survive as ridges on the surface. One block of one
placenta; neither the age at delivery nor the place in the placenta is recorded. The EMPIAR-13952 cubes of the same
kind of data were not used because their record gives no voxel size.

Not in the data: the layers of the villus wall (syncytiotrophoblast, cytotrophoblast), the mother's blood (the space
is empty: the specimen was perfused), the basal plate with its spiral arteries, the chorionic plate.


B. micro-fetalheart.glb (build_heart.py). Unit: millimetres; x = the fetus's left, y = toward the head, z = front.

Data. The KCL fetal heart MRI atlas (https://gin.g-node.org/kcl_cdb/fetal_heart_mri_atlases; README: "The fetal MRI
atlases (heart and body) are distributed under the terms of the Creative Commons CC0 1.0 Universal license"), described
by Uus et al., J Cardiovasc Magn Reson 24:71 (2022), doi 10.1186/s12968-022-00902-z. Human, before birth: black-blood
T2-weighted MRI at 1.5 T, corrected for the fetus's movement, and averaged over the healthy fetuses of the study (29 by
the README, 28 by the paper's abstract) of 29 to 34 weeks of gestation. The label map of the normal atlas is used:
166 x 178 x 182 voxels of 0.6 mm, 19 labels drawn by hand by one clinician; their names are read from the atlas's own
key file.

What the labels are. Blood (lumen), not wall: flowing blood is dark in these images and the labels lie on the dark
signal (checked here against the atlas image). Heart muscle, septa, valves and vessel walls are not labelled.

Nodes. One for each label (19; 74,086 triangles): marching cubes of the label at 0.5, Taubin smoothing (lambda 0.5,
mu -0.53, 20 passes; volumes change by +0.3 to +2.6 %), no thinning. No label reaches the edge of the atlas volume:
every vessel stops where the labelling stopped and is closed there by a rounded cap that is not anatomy.

What the numbers say (measure-fetalheart.json): pulmonary trunk 7.9 mm across, ascending aorta and arch 5.4 mm,
arterial duct 3.8 mm, descending aorta 5.8 mm, the aorta narrowing to about 3 mm (the isthmus) just before the duct
joins it; the branch pulmonary arteries 2.8 and 2.6 mm; blood in the right atrium 3.25 mL, right ventricle 2.80 mL,
left atrium 1.63 mL, left ventricle 2.38 mL; the two atrial pools of blood lie 1.5 mm apart at the nearest.

Doubts. An average of many fetuses over five weeks of age, not one heart. The images are not timed to the heartbeat,
so the chambers are a blur over the whole beat, and the paper itself says the chamber labels were added "primarily for
completeness". Small vessels are 3 to 5 voxels across (calibres to about 0.6 mm). Where one label hands over to the
next along a vessel is the labeller's choice.

Not in the data: the foramen ovale (there is no opening and no label; the wall between the atria is simply unlabelled),
the ductus venosus, the umbilical vessels, the placenta, the liver and the lungs.
"""
import os, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__))
w = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.getcwd()
os.makedirs(os.path.join(w, 'cache'), exist_ok=True)
run = lambda *a: subprocess.check_call([sys.executable, '-I', *a])
run(os.path.join(here, 'build_placenta.py'), os.path.join(w, 'dl', 'biad'), w, '--measure')
run(os.path.join(here, 'preview_placenta.py'), w)
run(os.path.join(here, 'build_heart.py'), os.path.join(w, 'dl', 'kcl'), w)
run(os.path.join(here, 'preview_heart.py'), w)
