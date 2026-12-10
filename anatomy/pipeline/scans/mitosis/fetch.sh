#!/bin/sh
# Downloads for micro-mitosisreal.glb.   usage: sh fetch.sh <work dir>     (files go to <work dir>/dl/)
# IDR study idr0052 (Walther et al. 2018, J Cell Biol), CC BY 4.0, data DOI https://doi.org/10.17867/10000123
# The original files are served without a login over https by EMBL-EBI (an FTP tree with an https listing).
# How this cell was chosen: the last mask (T0040) of ten cells drawn at random from the 141 of experiment A was looked
# at (SOURCES.json lists them); this one divides almost exactly in the image plane. One cell is fetched: the 40 mask stacks
# (one every 90 s; 4.08 MB each, 163 MB in all) of cell0004_R0018 of experiment 160515_SMC4gfpz82z68_MitoSys1.
set -e
W="${1:-.}"; D="$W/dl"; mkdir -p "$D/meta" "$D/mask" "$D/raw"
B=https://ftp.ebi.ac.uk/pub/databases/IDR/idr0052-walther-condensinmap/20181113-ftp
C=MitoSys/160515_SMC4gfpz82z68_MitoSys1/cell0004_R0018
get() { [ -s "$2" ] && return 0; for i in 1 2 3 4 5 6; do curl -sS -m 600 -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep 5; done; echo "FAILED $1" >&2; return 1; }
# the study's own record: licence, data DOI, protocols (the same file is in the IDR's public metadata repository)
get https://raw.githubusercontent.com/IDR/idr0052-walther-condensinmap/master/idr0052-study.txt "$D/meta/idr0052-study.txt"
get $B/study.txt               "$D/meta/ftp-study.txt"
# the study's record at the IDR (the landing page of the data DOI is project 751): its annotations, with the licence
get "https://idr.openmicroscopy.org/webclient/api/annotations/?type=map&project=751" "$D/meta/idr-project-751-annotations.json"
get $B/MitoSys_assay_file.txt  "$D/meta/MitoSys_assay_file.txt"
get $B/SHASUMS                 "$D/meta/SHASUMS"
# the masks: channel 0 "NUC" (chromatin), channel 1 "CELL" (cell outline); voxel size and time step are in each header
for t in $(seq -w 1 40); do get $B/$C/masktif/TR1_2_W0001_P0011_T00$t.tif "$D/mask/T00$t.tif"; done
# optional (not used for the meshes): the fluorescence stacks of seven time points (12.2 MB each), to check the masks against the images
for t in 01 12 16 19 20 24 40; do get $B/$C/rawtif/TR1_2_W0001_P0011_T00$t.tif "$D/raw/T00$t.tif" || true; done
# the paper (open access, CC BY 4.0), for the protocol; and Landry et al. 2013 (the genome of HeLa Kyoto), for the chromosome copies
get "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC6028534/fullTextXML" "$D/meta/PMC6028534.xml" || true
get "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC3737162/fullTextXML" "$D/meta/PMC3737162.xml" || true
( cd "$D/mask" && for t in $(seq -w 1 40); do echo "$(grep "/$C/masktif/TR1_2_W0001_P0011_T00$t.tif" ../meta/SHASUMS | cut -d' ' -f1)  T00$t.tif"; done | sha1sum -c --quiet ) && echo "checksums of the 40 masks agree with SHASUMS"
# python packages beyond numpy, scipy, scikit-image, trimesh, fast_simplification: tifffile (BSD-3), matplotlib (for the previews)
