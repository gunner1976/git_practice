#!/bin/sh
# Downloads for micro-cochlea.glb.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/; about 95 MB)
# Source: CochleaNet, BioImage Archive study S-BIAD4285 (https://doi.org/10.6019/S-BIAD4285), licence "CC BY 4.0"
# (the record's own License field). Only the two label volumes of the mouse cochlea M_02R are fetched; the image
# volumes (M_PV, M_Vglut3, M_CTBP2: 43 to 63 GB each) and the gerbil files are not needed.
# The EBI server often cuts long transfers through a proxy: each file is retried and resumed (-C -) as <name>.part.
set -e
W="${1:-.}"; mkdir -p "$W/dl/record" "$W/dl/paper"
get() { [ -s "$2" ] && return 0; for i in 1 2 3 4 5 6 7 8; do curl -sS --fail -m 1500 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep 6; done; echo "FAILED $1" >&2; return 1; }

# the record: licence, species, age, staining, clearing, voxel size, how the labels were made; and its table of files
get https://www.ebi.ac.uk/biostudies/api/v1/studies/S-BIAD4285      "$W/dl/record/study.json"
get https://www.ebi.ac.uk/biostudies/api/v1/studies/S-BIAD4285/info "$W/dl/record/info.json"
get "https://www.ebi.ac.uk/biostudies/api/v1/files/S-BIAD4285?start=0&length=100" "$W/dl/record/files.json"

# the two label volumes (OME-Zarr 0.4 in a zip; zarr v2, uint64, zlib chunks of 64 voxels, 7 levels; 0.38 um at s0)
B=https://ftp.ebi.ac.uk/pub/databases/biostudies/S-BIAD/285/S-BIAD4285/Files
get $B/M_IHC.ome.zarr.zip "$W/dl/M_IHC.ome.zarr.zip"      # 10,186,559 bytes; sha256 b45715a44b0fd38f986760e5e0cd156336d9d1708f62f41a3c53546b67ab718d
get $B/M_SGN.ome.zarr.zip "$W/dl/M_SGN.ome.zarr.zip"      # 84,454,548 bytes; sha256 cfc37e03e9ee439890b681bcf3f44653e2497b3786879d1252ae399e6b387806
( cd "$W/dl" && sha256sum M_IHC.ome.zarr.zip M_SGN.ome.zarr.zip )

# the paper, as far as a script may read it: the abstract and the record of the journal version. The full text could
# not be opened by a script (bioRxiv, Cell Press, ScienceDirect and the Goettingen repository answer 403; Europe PMC's
# full-text service answered 500 for PPR1120449 on 2026-12-10).
get "https://api.biorxiv.org/details/biorxiv/10.1101/2025.11.16.688700" "$W/dl/paper/biorxiv_api.json"
get "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=42920300&retmode=xml" "$W/dl/paper/pubmed.xml"

# the authors' code (MIT licence), read only, never run: the settings they record for this cochlea
# (reproducibility/processing/M_LR_000227_R_IHC.json and _SGN.json; M_02R is M_LR_000227_R), their test results
# (reproducibility/model_accuracy/IHC_3D.json, SGN_3D.json) and the place-to-pitch functions
# (flamingo_tools/postprocessing/cochlea_mapping.py). Read at commit a89f590e3efb4acf2a4889810287be6f4d779c83.
#   git clone --depth 1 https://github.com/computational-cell-analytics/cochlea-net "$W/dl/cochlea-net"

# then:  python3 -I build.py "$W/dl" "$W/micro-cochlea.glb" "$W/measurements.json" "$W/cache"
#        python3 -I preview.py "$W/cache" "$W/preview.png"
