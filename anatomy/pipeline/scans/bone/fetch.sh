#!/bin/sh
# Download for micro-osteocytes.glb: the confocal stacks of the osteocyte network of Kollmannsberger et al. 2017
# (Zenodo record 291852, CC BY 4.0), one file of 438 MB.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/lcn/)
# Nothing in the download is run: build_lcn.py reads the TIFF images straight out of the zip.
set -eu
W="${1:-.}"; mkdir -p "$W/dl/lcn"
get() { [ -s "$2" ] || curl -sS -L --fail --retry 3 -o "$2" "$1"; }
get https://zenodo.org/api/records/291852/files/Data.zip/content "$W/dl/lcn/Data.zip"
echo "819584e6fb82501efe9c6197cf375d6f  $W/dl/lcn/Data.zip" | md5sum -c -          # the checksum on the record
# the record (licence, authors, description) and the paper's metadata (journal reference)
get https://zenodo.org/api/records/291852 "$W/dl/lcn/zenodo_291852.json"
curl -sS -L -H "Accept: application/vnd.citationstyles.csl+json" -o "$W/dl/lcn/paper_csl.json" https://doi.org/10.1088/1367-2630/aa764b || true
# the paper itself (methods: animal, bone, dye, microscope): https://arxiv.org/abs/1702.04117
# Then:   python3 build_lcn.py "$W/dl/lcn/Data.zip" <output dir>     (about half a minute; writes micro-osteocytes.glb and measurements_lcn.json)
