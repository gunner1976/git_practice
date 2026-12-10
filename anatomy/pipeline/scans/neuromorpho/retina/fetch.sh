#!/bin/bash
# Downloads for the scene "Real retinal neurons" (key retinacells), from NeuroMorpho.Org (release 8.8, read 2026-12-10).
# Run from the work directory (downloads go to its dl/ subfolder):  bash <this folder>/fetch.sh
#
# NeuroMorpho.Org's terms of use (https://neuromorpho.org/useterm.jsp) allow scripts to use ONLY the API and the direct
# URLs of the data files, and ask that the program name itself in its user agent. The terms page itself is a .jsp page:
# open it in a browser, do not script it. (The copy read on 2026-12-08 for pipeline/scans/neuromorpho is quoted in SOURCES.json.)
#
# Standardised tracing:  https://neuromorpho.org/dableFiles/<archive, lower case>/CNG version/<neuron_name>.CNG.swc
# File as deposited:     https://neuromorpho.org/dableFiles/<archive, lower case>/Source-Version/<neuron_name>.<original extension>
set -eu
UA='anatomy-explorer-data-fetch/1.0 (curl)'
get() { mkdir -p "$(dirname "$2")"; [ -s "$2" ] || { curl -sS --fail -m 120 -A "$UA" -o "$2" "$1"; sleep 0.5; }; }

# 1. three human cells traced in flat-mounted retina: the standardised (CNG) tracings
get "https://neuromorpho.org/dableFiles/kantor_szarka/CNG%20version/151109_B15_1.CNG.swc"   dl/swc/kantor_szarka/151109_B15_1.CNG.swc
get "https://neuromorpho.org/dableFiles/kantor_szarka/CNG%20version/151109_B13_2.CNG.swc"   dl/swc/kantor_szarka/151109_B13_2.CNG.swc
get "https://neuromorpho.org/dableFiles/kantor/CNG%20version/humret_CR_AII_63x_5.CNG.swc"   dl/swc/kantor/humret_CR_AII_63x_5.CNG.swc

# 2. four macaque cells traced in one block imaged by serial electron microscopy: the files as deposited, which keep the
#    block's own coordinates (the CNG files move each cell to the origin and turn it), and the CNG files for comparison
for n in c619 c1403 c1411_Scone c1441_Scone; do
  get "https://neuromorpho.org/dableFiles/patterson_neitz/Source-Version/$n.swc"       dl/src/patterson_neitz/$n.swc
  get "https://neuromorpho.org/dableFiles/patterson_neitz/CNG%20version/$n.CNG.swc"    dl/swc/patterson_neitz/$n.CNG.swc
done

# 3. each cell's own record and NeuroMorpho's own measurements (L-Measure), by name and by NeuroMorpho ID
for n in 151109_B15_1 151109_B13_2 humret_CR_AII_63x_5 c619 c1403 c1411_Scone c1441_Scone; do
  get "https://neuromorpho.org/api/neuron/name/$n" dl/meta/neuron_$n.json
done
for id in 110397 110421 53281 194129 194141 194142 194130; do
  get "https://neuromorpho.org/api/morphometry/id/$id" dl/meta/morphometry_$id.json
done

# 4. the papers: PubMed summaries and abstracts; and the full text of the open-access ones that were read (Europe PMC)
get "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=30524239,26899253,31417169,1409680,32050936&retmode=json" dl/meta/pubmed.json
get "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=1409680,26899253,28070649,30524239,31417169&rettype=abstract&retmode=text" dl/papers/abstracts.txt
get "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC6262005/fullTextXML" dl/papers/PMC6262005.xml   # Kantor et al. 2018, Front Cell Neurosci (CC BY)
get "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC6695390/fullTextXML" dl/papers/PMC6695390.xml   # Patterson et al. 2019, Sci Rep (CC BY 4.0)
get "https://www.ebi.ac.uk/europepmc/webservices/rest/PMC7017623/fullTextXML" dl/papers/PMC7017623.xml   # Beijing Eye Study layer thicknesses (CC BY 4.0)

# How the seven were chosen (not needed to rebuild): every retinal cell of the database was listed through the API
#   https://neuromorpho.org/api/neuron/select?q=brain_region:retina&size=500&page=0..17   (8,775 cells; 84 human; no photoreceptor)
# then the SWC files of the 84 human cells and of the 53 macaque cells of the Patterson_Neitz archive were downloaded by
# their direct URLs, measured and looked at. Those scripts stayed in the work directory.
