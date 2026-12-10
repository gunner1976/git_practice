#!/bin/sh
# Downloads for micro-villi.glb (first delivered as micro-placenta.glb) and micro-fetalheart.glb.  usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/)
# The EBI server often resets connections through a proxy: each file is retried and resumed (-C -).
set -e
W="${1:-.}"; mkdir -p "$W/dl/biad" "$W/dl/kcl" "$W/dl/empiar" "$W/dl/paper"
get() { for i in 1 2 3 4 5 6 7 8; do curl -sS -m 1500 -C - -o "$2" "$1" && return 0; sleep 6; done; echo "FAILED $1" >&2; return 1; }

# --- placenta: BioImage Archive S-BIAD4303 (CC0), scan DAPHNE-61_167971, two label volumes (321 MB + 126 MB)
B=https://ftp.ebi.ac.uk/pub/databases/biostudies/S-BIAD/303/S-BIAD4303/Files
get $B/VILLI_SEGMENTATION/DAPHNE-61_167971-CROP_VILLI.tif             "$W/dl/biad/DAPHNE-61_167971-CROP_VILLI.tif"
get $B/VASCULATURE_SEGMENTATION/DAPHNE-61_167971-CROP_VASCULATURE.tif "$W/dl/biad/DAPHNE-61_167971-CROP_VASCULATURE.tif"
# metadata: the study record (licence, protocols) and the file tables (voxel size, crop offsets)
get https://www.ebi.ac.uk/biostudies/api/v1/studies/S-BIAD4303 "$W/dl/biad/study.json"
for f in VASCULATURE_SEGMENTATION.tsv VILLI_SEGMENTATION.tsv HUMAN_PLACENTAL_TISSUE.tsv; do get $B/$f "$W/dl/biad/$f"; done

# --- looked at but not used in the GLB: EMPIAR-13952 256-cube labels (CC0; no voxel size on the record)
E=https://ftp.ebi.ac.uk/empiar/world_availability/13952
get $E/data/WINSdata_256CUBE-Villi_Labels.tif  "$W/dl/empiar/WINSdata_256CUBE-Villi_Labels.tif"
get $E/data/WINSdata_256CUBE-Vessel_Labels.tif "$W/dl/empiar/WINSdata_256CUBE-Vessel_Labels.tif"
get $E/13952.xml "$W/dl/empiar/13952.xml"

# --- fetal heart: KCL fetal heart MRI atlas (CC0 1.0)
K=https://gin.g-node.org/kcl_cdb/fetal_heart_mri_atlases/raw/master
get $K/t2w_black_blood/t2w-heart-labels-normal-06.nii.gz "$W/dl/kcl/t2w-heart-labels-normal-06.nii.gz"
get $K/t2w_black_blood/Label-descriptions-normal.txt     "$W/dl/kcl/Label-descriptions-normal.txt"
get $K/README.md "$W/dl/kcl/README.md"
get $K/LICENSE   "$W/dl/kcl/LICENSE"
# optional (13 MB): the atlas image itself, used only to check that the labels sit on the dark (blood) signal
get $K/t2w_black_blood/t2w-atlas-normal-06.nii.gz "$W/dl/kcl/t2w-atlas-normal-06.nii.gz"
# the atlas paper (open access, CC BY 4.0), for the gestational age
get "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC9753334/fullTextXML" "$W/dl/paper/PMC9753334.xml"

# python packages beyond the preinstalled ones: tifffile (BSD-3) was already present; nibabel (MIT) is needed.
# NOTE: plain "pip install nibabel" pulls nibabel 5.5 and with it numpy 2.x, which breaks bpy 5.0.1 (needs numpy < 2).
# python3 -m pip install "nibabel==5.3.3" "numpy==1.26.4"
