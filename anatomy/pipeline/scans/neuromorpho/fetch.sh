#!/bin/bash
# Downloads for the five neurons, from NeuroMorpho.Org (release 8.8). Run from the work directory:  bash code/fetch.sh
#
# NeuroMorpho.Org's terms of use (https://neuromorpho.org/useterm.jsp) allow scripts to use ONLY the API and the direct
# URLs of the data files, and ask that the program name itself in its user agent. The terms page itself is a .jsp page:
# open it in a browser, do not script it. (A copy read once on 2026-12-08 is kept as dl/useterm.html.)
#
# SWC URL pattern: https://neuromorpho.org/dableFiles/<archive, lower case>/CNG version/<neuron_name>.CNG.swc
set -eu
UA='anatomy-explorer-data-fetch/1.0 (curl)'
get() { mkdir -p "$(dirname "$2")"; [ -s "$2" ] || { curl -sS --fail -m 120 -A "$UA" -o "$2" "$1"; sleep 0.5; }; }

# 1. the five tracings (archive directory on disk has letters, digits and underscores only)
get "https://neuromorpho.org/dableFiles/tamas/CNG%20version/Fig1b_140312-1rm6_pyr.CNG.swc"        dl/swc/tamas/Fig1b_140312-1rm6_pyr.CNG.swc
get "https://neuromorpho.org/dableFiles/d%27angelo/CNG%20version/Human_PC.CNG.swc"                 dl/swc/d_angelo/Human_PC.CNG.swc
get "https://neuromorpho.org/dableFiles/alvarez/CNG%20version/Alvarez-Control-Cell-1.CNG.swc"      dl/swc/alvarez/Alvarez-Control-Cell-1.CNG.swc
get "https://neuromorpho.org/dableFiles/kantor_szarka/CNG%20version/160107_B6_1.CNG.swc"           dl/swc/kantor_szarka/160107_B6_1.CNG.swc
get "https://neuromorpho.org/dableFiles/fukunaga/CNG%20version/IF04208.CNG.swc"                    dl/swc/fukunaga/IF04208.CNG.swc

# 2. their metadata and NeuroMorpho's own measurements (L-Measure), by NeuroMorpho ID
for id in 107146 307495 32021 110412 35112; do
  get "https://neuromorpho.org/api/neuron/id/$id"      dl/meta/neuron_$id.json
  get "https://neuromorpho.org/api/morphometry/id/$id" dl/meta/morphometry_$id.json
done

# 3. the reference papers (PubMed summaries)
get "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=27536876,38168772,24599449,30524239,22841316&retmode=json" dl/meta/pubmed.json

# How the five were chosen (not needed to rebuild): the candidate lists came from the API,
#   code/query.sh human_pyr    'species:human' 'cell_type:pyramidal'
#   code/query.sh purkinje     'cell_type:Purkinje'
#   code/query.sh moto         'cell_type:Motoneuron'
#   code/query.sh human_retina 'species:human' 'brain_region:retina'
#   code/query.sh mitral       'cell_type:mitral'
# then  python3 -I code/list_candidates.py > dl/candidates.tsv ; code/get_swc.sh dl/candidates.tsv   (157 tracings),
# measured with code/stats.py and looked at with code/plot2d.py.
