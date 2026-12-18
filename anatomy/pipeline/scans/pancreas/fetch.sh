#!/bin/bash
# Downloads for the scene "isletreal": part of one tissue core of BioImage Archive study S-BIAD2917 (CC BY 4.0),
# https://doi.org/10.6019/S-BIAD2917 : donor core P_6_10_2 (cohort P_6, organ donor without diabetes), 0.65 um voxels.
#   fetch.sh <dl-dir>
# Also looked at, to choose the slices and not used for any mesh: the authors' coarse copy of the same core on their
# WEBKNOSSOS server, which the record links to (wk_survey.py 16 and 8; wk_candidates.py), 94 MB.
# Everything else read is listed here; downloads are untrusted data and stay in <dl-dir>. About 1.1 GB in all.
set -u
D="$1"; mkdir -p "$D/record" "$D/raw" "$D/labscan" "$D/labels" "$D/histology" "$D/paper"
S=https://ftp.ebi.ac.uk/biostudies/fire/S-BIAD/917/S-BIAD2917/Files
P=$S/P_6/P_6_10/P_6_10_2
get() { # get <url> <file> [min bytes]: skips what is there; the server resets some connections, so it retries
  [ -s "$2" ] && [ $(stat -c %s "$2") -ge ${3:-1} ] && return 0
  for t in 1 2 3 4 5 6 7 8; do curl -sS -m 300 -o "$2.part" "$1" 2>/dev/null && [ $(stat -c %s "$2.part") -ge ${3:-1} ] && mv "$2.part" "$2" && return 0; sleep $t; done
  echo "FAILED $1"; return 1; }
export -f get
# 1. the record (licence, donors, method), the clinical table, and the paper (ethics statement, how the labels were made)
get https://www.ebi.ac.uk/biostudies/api/v1/studies/S-BIAD2917 "$D/record/study.json"
get $S/medical_data_P6.csv "$D/record/medical_data_P6.csv"
get $S/P_6_file_list_v2.json "$D/record/P6.json"
[ -s "$D/paper/paper.html" ] || curl -sSL -A "Mozilla/5.0 (research-client)" -o "$D/paper/paper.html" https://doi.org/10.1038/s41597-026-08613-1
# 2. the tomogram: every 4th slice of slices 2720 to 3516 (200 files of about 4.5 MB, 16-bit LZW TIFF, 1942 x 1900)
seq 2720 4 3516 | xargs -P 6 -I{} bash -c 'get "$0/raw_data/X-Ray_tomography/slice_$2.tiff" "$1/raw/slice_$2.tiff" 1000000' "$P" "$D" {}
# 3. the authors' annotation stack is one uncompressed 8-bit TIFF per slice (3.7 MB), nearly all of them empty: read 16
#    rows of each slice of the same range with one multi-range request (25 kB) to find the slices that hold labels ...
R=$(python3 -I -c "print(','.join('%d-%d'%(325+y*1900+330,325+y*1900+1839) for y in range(260,1760,96)))")
scan() { f="$1/labscan/$2.bin"; [ -s "$f" ] && [ $(stat -c %s "$f") -gt 25000 ] && return 0
  for t in 1 2 3 4 5 6 7 8; do curl -sS -m 90 -o "$f.part" -r "$3" "$4/processed_data/deep_learning/annotation/slice_$2.tif" 2>/dev/null && [ $(stat -c %s "$f.part") -gt 25000 ] && mv "$f.part" "$f" && return 0; sleep $t; done; echo "FAILED scan $2"; }
export -f scan
seq 2720 3519 | xargs -P 6 -I{} bash -c 'scan "$0" "$1" "$2" "$3"' "$D" {} "$R" "$P"
# 4. ... and fetch those slices whole, with the raw slice of the same number (found: 2746 3038 3332 3454)
python3 -I "$(dirname "$0")/labscan.py" "$D/labscan" "$D/labels/list.txt"
if [ -s "$D/labels/list.txt" ]; then
  for k in $(cat "$D/labels/list.txt"); do get "$P/processed_data/deep_learning/annotation/slice_$k.tif" "$D/labels/slice_$k.tif" 3690125; get "$P/raw_data/X-Ray_tomography/slice_$k.tiff" "$D/raw/slice_$k.tiff" 1000000; done
fi
# 5. the insulin-stained section of the same core that the authors matched to slice 3036 (88 MB)
get "$P/raw_data/histology/Insulin_1.tif" "$D/histology/Insulin_1.tif" 80000000
