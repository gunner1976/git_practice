#!/bin/sh
# Downloads for micro-fetusreal.glb.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/)
# then:  python3 -I build.py <work dir>/dl <out dir>  &&  python3 -I preview.py <out dir>/micro-fetusreal.glb preview.png
# Python beyond the preinstalled numpy/scipy/scikit-image/fast_simplification: nibabel 5.3.3 (MIT). (Do not let pip pull numpy 2.)
set -e
W="${1:-.}"; D="$W/dl"; mkdir -p "$D/kcl_055/t2w-body" "$D/kcl_055/body-labels" "$D/kcl_055/brain-labels" "$D/kcl_055/centiles" "$D/kcl_cranio" "$D/kcl_body" "$D/paper" "$D/nih"
get() { [ -s "$2" ] || curl -sS -m 600 --retry 3 -o "$2" "$1"; }

# --- A. KCL 0.55T 4D atlases of the fetal body and brain (CC0 1.0): https://gin.g-node.org/kcl_cdb/055t_fetal_mri_atlases
A=https://gin.g-node.org/kcl_cdb/055t_fetal_mri_atlases/raw/master
get $A/README.md "$D/kcl_055/README.md"; get $A/LICENSE "$D/kcl_055/LICENSE"
for a in 22 26 30 34 38; do
  get $A/t2w-body/t2w-$a.nii.gz                      "$D/kcl_055/t2w-body/t2w-$a.nii.gz"
  get $A/body-organ-labels/labels/label-t2w-$a.nii.gz "$D/kcl_055/body-labels/label-t2w-$a.nii.gz"
done
for a in 22 26 30; do get $A/brain-tissue-labels/labels/label-t2w-$a.nii.gz "$D/kcl_055/brain-labels/label-t2w-$a.nii.gz"; done   # brain labels exist for 21..32 only
get $A/centiles/body-organ-MRI-centiles-055t.xlsx         "$D/kcl_055/centiles/body-organ-MRI-centiles-055t.xlsx"      # also the only label key
get $A/centiles/fetal-brain-MRI-tissue-centiles-055t.xlsx "$D/kcl_055/centiles/fetal-brain-MRI-tissue-centiles-055t.xlsx"

# --- B. KCL craniofacial atlas, 29-31 weeks, 1.5T (CC0 1.0): https://gin.g-node.org/kcl_cdb/craniofacial_fetal_mri_atlas
C=https://gin.g-node.org/kcl_cdb/craniofacial_fetal_mri_atlas/raw/master
get $C/README.md "$D/kcl_cranio/README.md"; get $C/LICENSE "$D/kcl_cranio/LICENSE"
get $C/fetal-t2w-head-label.nii.gz "$D/kcl_cranio/fetal-t2w-head-label.nii.gz"
get $C/craniofacial_labels.txt     "$D/kcl_cranio/craniofacial_labels.txt"

# --- read for facts, not used for geometry
B=https://gin.g-node.org/kcl_cdb/fetal_body_mri_atlas/raw/master
get $B/README.md "$D/kcl_body/README.md"
get $B/structural_3t_t2w/ITK-SNAP-colourmap-body-organs-10.txt "$D/kcl_body/ITK-SNAP-colourmap-body-organs-10.txt"   # the 3T atlas's label key (same order, plus 10 adrenals)
P=https://www.ebi.ac.uk/europepmc/webservices/rest
get $P/PMC10950851/fullTextXML "$D/paper/PMC10950851.xml"   # Uus et al. 2024, Sci Rep 14:6637 (organ protocol, 3T body atlas)
get $P/PMC10905839/fullTextXML "$D/paper/PMC10905839.xml"   # Matthew et al. 2024, BMC Med Imaging 24:52 (head atlas)
get $P/PMC5261648/fullTextXML  "$D/paper/PMC5261648.xml"    # Kiserud et al. 2017, PLoS Med: WHO fetal growth charts
# looked at and not used: an "11 week fetal ultrasound" on NIH 3D (CC BY-SA; "Not to scale"; a one-sided relief)
get https://3d.nih.gov/entries/3DPX-003412 "$D/nih/entry_003412.html"
get https://3d.nih.gov/api/files/968384    "$D/nih/11w_fetus.stl"
