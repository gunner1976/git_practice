#!/bin/sh
# Downloads for micro-spleenreal.glb.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/<record>_<file>/mesh.ply)
# Source: Zenodo records 6599487 and 4059595 (Steiniger, Lobachev and colleagues, human spleen; both CC BY 4.0).
# Each zip is about 1 GB, of which over 95 % are the registered section images (TIFF) and a Windows VR viewer. Only the
# 3D model mesh.ply (16-110 MB unpacked) is needed, so it is pulled out of the remote zip with HTTP Range requests
# (remote_zip.py; about 290 MB of transfer in all). Without Range support the equivalent is: download the whole zip,
# unzip <zip> '*/mesh.ply', delete the zip.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
W="${1:-.}"; mkdir -p "$W/dl" "$W/meta"
for id in 6599487 4059595 1229434; do
  [ -s "$W/meta/rec_$id.json" ] || curl -sS -o "$W/meta/rec_$id.json" "https://zenodo.org/api/records/$id"   # licence, description, file list
done
get() {  # record  zip  member-suffix  local path under dl/
  if [ -s "$W/dl/$4" ]; then echo "have $W/dl/$4"; return 0; fi
  python3 -I "$HERE/remote_zip.py" get "https://zenodo.org/api/records/$1/files/$2/content" "$3" "$W/dl/$4"
}
# 2022, Sci Rep 12:16487 (CD141 + CD34 + CD271; 21 sections; regions of 1 x 1 x 0.14 mm)
get 6599487 file_s5.zip mesh.ply z6599487_s5/mesh.ply   # ROI 3: sinuses, capillaries, open ends   -> red-pulp piece
get 6599487 file_s3.zip mesh.ply z6599487_s3/mesh.ply   # ROI 3: capillaries, sheaths, open ends   -> its sheaths; capillary widths
get 6599487 file_s7.zip mesh.ply z6599487_s7/mesh.ply   # ROI 2: follicle, artery, capillary net   -> white-pulp piece
get 6599487 file_s1.zip mesh.ply z6599487_s1/mesh.ply   # ROI 1  (only counted: painted open ends)
get 6599487 file_s2.zip mesh.ply z6599487_s2/mesh.ply   # ROI 2  (only counted)   [file_s6.zip holds the same mesh.ply]
get 6599487 file_s4.zip mesh.ply z6599487_s4/mesh.ply   # ROI 4  (only counted)
# 2021, Histochem Cell Biol 155:341 (SMA + CD34 + CD271 or CD20; 83-93 sections; blocks of 1 x 1 x 0.58 mm)
get 4059595 suppl_file_08_r2_bcell_sel.zip mesh.ply z4059595_s08/mesh.ply   # arterioles, sheaths, B cells -> arteriole piece
get 4059595 suppl_file_03_r2_art.zip       mesh.ply z4059595_s03/mesh.ply   # (only measured: sheath sizes, follicles)
get 4059595 suppl_file_05_r3.zip           mesh.ply z4059595_s05/mesh.ply   # (only measured: follicles)
( cd "$W/dl" && md5sum -c "$HERE/mesh.md5" )
# optional (58 MB): one registered section of ROI 2, used once to check by eye which CD34 piece is the central artery
# get 6599487 file_s7.zip _0011.tiff z6599487_s7_img/section_0011.tiff
# the papers (open access, CC BY 4.0), read for stains, resolution and the authors' own statements:
# curl -sS -o "$W/meta/PMC9526706.xml" https://www.ebi.ac.uk/europepmc/webservices/rest/PMC9526706/fullTextXML
# curl -sS -o "$W/meta/PMC8021519.xml" https://www.ebi.ac.uk/europepmc/webservices/rest/PMC8021519/fullTextXML
# then:  python3 -I build.py "$W/dl" <out dir>   and   python3 -I preview.py <out dir>/micro-spleenreal.glb <out dir>/preview.png
