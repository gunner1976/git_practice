#!/bin/sh
# Exact downloads for micro-liverhuman.glb, and the build.
# Usage:  sh fetch.sh <work dir outside the repository>     (downloads go to <work dir>/dl, results to <work dir>)
# Source: EMPIAR-13356 (https://www.ebi.ac.uk/empiar/EMPIAR-13356/, doi:10.6019/EMPIAR-13356), licence CC0.
# Each mask is 597 PNG slices of 20000 x 20000 pixels (0 or 255), one folder for each class. Only the slices listed below
# are fetched: 2,010 files, 1.09 GB. The 497 GB of raw images are not fetched; rawcrop.py reads bands of rows of single
# slices by range request, only to look at (five bands were read, 321 MB; none is needed for the build).
set -e
HERE=$(cd "$(dirname "$0")" && pwd); WORK=${1:?usage: sh fetch.sh <work dir outside the repository>}; DL="$WORK/dl"; RED="$WORK/red"; mkdir -p "$DL/rec" "$DL/masks" "$RED"
B=https://ftp.ebi.ac.uk/empiar/world_availability/13356
# 1. the record, the licence statement, and what else says something about the data
curl -sS -o "$DL/rec/entry.json" https://www.ebi.ac.uk/empiar/api/entry/13356/
curl -sS -o "$DL/rec/entry.html" https://www.ebi.ac.uk/empiar/EMPIAR-13356/
curl -sS -o "$DL/rec/13356.xml" $B/13356.xml
curl -sS -o "$DL/rec/faq.html" https://www.ebi.ac.uk/empiar/faq
curl -sS -o "$DL/rec/biorxiv_api.json" "https://api.biorxiv.org/details/biorxiv/10.64898/2026.04.22.719970"
curl -sS -o "$DL/rec/zenodo.json" https://zenodo.org/api/records/17360859
#    the authors' annotation skeletons (Zenodo, CC BY-SA 4.0): read only to learn the slice spacing (zcheck*.py); no mesh uses them
curl -sS -L -o "$DL/rec/annotated.zip" "https://zenodo.org/api/records/17360859/files/human_liver_annotated_structures.zip/content"
curl -sS -o "$DL/rec/must_readme.md" https://raw.githubusercontent.com/BaderLab/MuST-EM/main/README.md
# 2. the masks: class, first slice, last slice, step. The server resets connections when asked for more than three at once.
get() { c=$1; mkdir -p "$DL/masks/$c"; i=$2; while [ $i -le $3 ]; do n=$(printf %03d $i); f="$DL/masks/$c/$n.png"
  [ -s "$f" ] || echo "$B/data/humanliver_${c}_mask/humanliver_${c}_mask_$n.png -o $f"; i=$((i+$4)); done; }
for pass in 1 2 3; do
  { get hepatocyte 0 596 2; get nucleus 0 596 2; get mito 0 596 2; get sinusoid 0 596 2; get endothelial 0 596 2
    get portalvein 0 596 4; get bileduct 0 596 4; get cholangiocyte 0 596 4
    get er 0 580 20; get er 364 400 1; } | xargs -r -P 3 -n 3 curl -sS -f --retry 5 --retry-all-errors -m 600 || true
  python3 -I "$HERE/pngcheck.py" "$DL/masks"            # deletes files that are not complete, so that the next pass fetches them again
done
# 3. each class averaged over blocks of pixels (every stage is capped at 3 GB of memory by lowmem.py; about 2.3 s for each slice)
for c in hepatocyte nucleus sinusoid endothelial portalvein bileduct cholangiocyte; do python3 -I "$HERE/reduce2.py" "$DL" "$RED" $c 16; done
python3 -I "$HERE/reduce2.py" "$DL" "$RED" mito 16 8:448:7104:1408:18816 4:4000:8000:9000:13000
# 4. the checks of the slice spacing, the survey of the whole stack, the block, the pictures
python3 -I "$HERE/zcheck.py" "$DL" "$RED"; python3 -I "$HERE/zcheck3.py" "$DL" "$RED"; python3 -I "$HERE/zcheck4.py" "$RED"
python3 -I "$HERE/field.py" "$RED" "$WORK"        # cells, nuclei, capillary, ductule, vein of the whole stack at 256 nm -> field.json, field_256.npz
python3 -I "$HERE/build.py" "$DL" "$RED" "$WORK"  # the block -> micro-liverhuman.glb, measurements.json
python3 -I "$HERE/preview.py" "$WORK/micro-liverhuman.glb" "$WORK/preview.png" "$WORK/preview_detail.png"
