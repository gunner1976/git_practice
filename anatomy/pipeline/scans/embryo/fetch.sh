#!/bin/bash
# Exact downloads for the two scenes. Usage: fetch.sh <dl-dir>
# A. NIH 3D "Carnegie Human Embryo Stage NN" (CC-BY), entry pages + the STL output file of each entry.
# B. eMouseAtlas EMA10 / EMA24 / EMA27 on Edinburgh DataShare (CC BY 4.0): item record, texts, Surfaces.zip, label volume.
set -u
DL="${1:?dl dir}"; mkdir -p "$DL/nih" "$DL/ema"
get() { [ -s "$2" ] || curl -sS -m 600 --retry 3 -L -o "$2" -w "%{http_code} %{size_download} $2\n" "$1"; }

# --- A. NIH 3D ---------------------------------------------------------------------------------------------
get https://3d.nih.gov/faqs  "$DL/nih/faqs.html"
get https://3d.nih.gov/terms "$DL/nih/terms.html"
# stage  entry   STL file id (name on the entry page)
while read st entry fid; do
  get "https://3d.nih.gov/entries/3DPX-$entry" "$DL/nih/entry_$entry.html"
  get "https://3d.nih.gov/api/files/$fid"      "$DL/nih/cs$st.stl"
done <<'LIST'
12 016955 2470090
14 016954 2470145
16 016953 2470125
18 016952 2470105
20 016951 2470115
23 016950 2470135
LIST

# --- B. eMouseAtlas on Edinburgh DataShare (DSpace 7) ------------------------------------------------------
S=https://datashare.ed.ac.uk
bs() { get "$S/bitstreams/$1/download" "$2"; }
# EMA10  https://doi.org/10.7488/ds/2141  (item 4c2415c3-c486-4485-901e-301496a9707e)
get "$S/server/api/core/items/4c2415c3-c486-4485-901e-301496a9707e" "$DL/ema/ema10_item.json"
bs f63eb8f9-b85a-4978-bf11-cd21aade10f0 "$DL/ema/ema10_Surfaces.zip"
bs ff533a00-5758-4eae-aef2-67879f9db737 "$DL/ema/ema10_anatomy.nii"
bs 4ca70b69-17ab-42d2-82f3-9a4681fce422 "$DL/ema/ema10_anatomy.txt"
bs a53d317b-d1b9-4471-a6ff-11c48966f2b1 "$DL/ema/ema10_citation.txt"
bs a91c8f10-d014-4e56-804f-853c33beb8d9 "$DL/ema/ema10_model_info.txt"
bs d59d31f9-d7b2-492f-9ec0-74806cd73f70 "$DL/ema/ema10_README.txt"
bs 39fdc0bf-1754-40fa-a439-93da2d605ce5 "$DL/ema/ema10_embryo_notes.pdf.txt"
bs 12957b83-215a-4119-ad02-361374d5fac0 "$DL/ema/ema10_cc_license_text"
bs 6b50142f-83a5-49df-a6cc-88f24b89eef4 "$DL/ema/ema10_deposit_license.txt"
# EMA24  https://doi.org/10.7488/ds/2149  (item 3c7cb681-16a7-465b-9e01-57db147a5c2c)
get "$S/server/api/core/items/3c7cb681-16a7-465b-9e01-57db147a5c2c" "$DL/ema/ema24_item.json"
bs ae626943-2c9e-4796-960a-8ea0ed39ddc8 "$DL/ema/ema24_Surfaces.zip"
bs a4047b0b-a84d-49f1-b559-49f94d150f7a "$DL/ema/ema24_anatomy.nii"
bs bcef28e4-de73-4694-8954-15bf1d77bd53 "$DL/ema/ema24_anatomy.txt"
bs 6085b23b-c0e0-4acb-adc0-149d787c422f "$DL/ema/ema24_citation.txt"
bs 08bf634c-d36e-4175-98c0-3ac083967ce5 "$DL/ema/ema24_model_info.txt"
bs e33a173e-516a-43cb-a2ec-cd2d6a0bda50 "$DL/ema/ema24_embryo_notes.pdf.txt"
bs 16462156-626d-461b-9576-e26e1030ca57 "$DL/ema/ema24_cc_license_text"
# EMA27  https://doi.org/10.7488/ds/2182  (item 562f16dd-4b8b-4b41-9b94-155ffb8cf99e)
get "$S/server/api/core/items/562f16dd-4b8b-4b41-9b94-155ffb8cf99e" "$DL/ema/ema27_item.json"
bs 2ef0f3a4-93bc-4b2f-8a46-a95f09efde70 "$DL/ema/ema27_Surfaces.zip"
bs db9ddb30-7018-4aa4-ba66-ef5b04f04b06 "$DL/ema/ema27_anatomy.nii"
bs 484e9e0e-3eb2-4e84-b2be-9c0a22c009b0 "$DL/ema/ema27_anatomy.txt"
bs 8dde9277-7451-4af6-a548-139372462573 "$DL/ema/ema27_citation.txt"
bs b309de75-1a58-4b14-923d-f4d76c2c2184 "$DL/ema/ema27_model_info.txt"
bs aadbf3bf-ecf7-4520-85bb-bdc3ecc973ff "$DL/ema/ema27_embryo_notes.pdf.txt"
bs d26f3269-64ab-4db0-935b-1dfd7bf83caa "$DL/ema/ema27_cc_license_text"
# unzip each Surfaces.zip into its own directory (no paths trusted: -j flattens)
for e in ema10 ema24 ema27; do mkdir -p "$DL/ema/${e}_surfaces"; unzip -n -j -q "$DL/ema/${e}_Surfaces.zip" -d "$DL/ema/${e}_surfaces"; done

# --- facts quoted in the report (not used for geometry) ---------------------------------------------------
# The Virtual Human Embryo pages that the NIH 3D entries link to (specimen number and greatest length of each stage),
# and the UNSW Embryology Carnegie stage table (ages and size ranges).
mkdir -p "$DL/ehd" "$DL/unsw"
for st in 12 14 16 18 20 23; do
  get "https://www.ehd.org/virtual-human-embryo/stage.php?stage=$st" "$DL/ehd/stage$st.html"
  get "https://www.ehd.org/virtual-human-embryo/intro.php?stage=$st" "$DL/ehd/intro$st.html"
done
get "https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_stage_table" "$DL/unsw/carnegie_stage_table.html"
