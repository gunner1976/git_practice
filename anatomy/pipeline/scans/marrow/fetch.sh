#!/bin/sh
# Downloads for micro-marrowreal.glb.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/...)
# Source: the Zenodo records of Steiniger, Stachniss, Wilhelmi, Seiler, Lampp, Neff, Guthe, Lobachev 2016 (PLoS ONE
# 11:e0168173), human iliac crest bone marrow; every record is CC BY 4.0 ("Creative Commons Attribution 4.0
# International" in the Rights box of each record page; "license": {"id": "cc-by-4.0"} in each record's API).
# Downloads are untrusted data: they stay in dl/, and the scripts read them with python3 -I.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
W="${1:-.}"; mkdir -p "$W/dl/z129037" "$W/dl/z128996" "$W/dl/z128884" "$W/dl/meta"
for id in 128884 129037 128996 127180 129038 128861 141383 163967; do      # licence, description, file list of each record
  [ -s "$W/dl/meta/rec_$id.json" ] || curl -sS -o "$W/dl/meta/rec_$id.json" "https://zenodo.org/api/records/$id"
done
get() {  # record  file  local path under dl/
  [ -s "$W/dl/$3" ] || curl -sS --retry 3 -o "$W/dl/$3" "https://zenodo.org/api/records/$1/files/$2/content"
}
# the authors' finished surface meshes (10.5281/zenodo.129037). build.py uses R4_diameter.ply; the other three
# diameter meshes are only measured (vessel share of each region).
for n in 1 2 3 4; do get 129037 "R${n}_diameter.ply" "z129037/R${n}_diameter.ply"; done      # 172 MB
# the 21 registered stained sections of region 4 (10.5281/zenodo.128996): fat cells and bone are read from them
get 128996 R4.zip z128996/R4.zip                                                              # 359 MB
( cd "$W/dl" && md5sum -c "$HERE/files.md5" )
# optional, only for check_volume.py (does the mesh lie on the authors' filtered volume?): 10.5281/zenodo.128884
# get 128884 R4_final.nrrd z128884/R4_final.nrrd                                              # 233 MB
# the paper (open access, CC BY), read for the specimen, the stains, the method and the authors' own statements:
# curl -sS -o "$W/dl/meta/PMC5172587.xml" https://www.ebi.ac.uk/europepmc/webservices/rest/PMC5172587/fullTextXML
# then:  python3 -I "$HERE/build.py" "$W/dl" <out dir>   and   python3 -I "$HERE/preview.py" <out dir>/micro-marrowreal.glb <out dir>/preview.png
