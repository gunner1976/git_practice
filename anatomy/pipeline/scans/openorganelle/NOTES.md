# micro-realcell.glb: a slab of a real human cell (OpenOrganelle jrc_hela-2)

Condensed from the report of the conversion run. Numbers are in `measurements.json`.

## The data set
- `jrc_hela-2`, "Interphase HeLa cell" (OpenOrganelle, HHMI Janelia Research Campus, COSEM / CellMap project).
  Human; one wild-type interphase HeLa cell (a cervical carcinoma cell line) grown on a coverslip.
- High-pressure frozen, freeze-substituted, resin-embedded; imaged by enhanced focused-ion-beam scanning electron
  microscopy. Voxels 4.0 x 4.0 x 5.24 nm as stored (the text of the segmentation record says 4 x 4 x 4 nm; the files
  were followed). Imaged volume 48.0 x 6.4 x 33.4 um; the cell reaches its border on three sides as a thin sheet, and two corners hold parts of two neighbouring cells (found by an independent check of the 64 nm labels).
- 35 organelle classes predicted by 3D U-Nets and refined automatically. Not proofread by hand.
- Public bucket `s3://janelia-cosem-datasets/jrc_hela-2/` (no credentials); `fetch.sh` lists exactly what is read
  (about 0.9 GB of N5 label chunks).
- Images: https://doi.org/10.25378/janelia.13114211 . Segmentations: https://doi.org/10.25378/janelia.13108343 .

## Licence
CC BY 4.0 on both records, read from figshare's API for the two DOIs (`"license": {"name": "CC BY 4.0", ...}`), from
DataCite (`"rights": "Creative Commons Attribution 4.0 International"`) and from the AWS Open Data registry entry of
the bucket (`License: CC-BY-4.0`). The figshare landing pages and the OpenOrganelle page itself could not be rendered
by a script; the licence rests on those three records, which agree.

Cite: Xu C. S. et al., An open-access volume electron microscopy atlas of whole cells and tissues, Nature 599,
147-151 (2021), doi:10.1038/s41586-021-03992-4; Heinrich L. et al., Whole-cell organelle segmentation in volume
electron microscopy, Nature 599, 141-146 (2021), doi:10.1038/s41586-021-03977-3; and the two data records above.

## What is built
A slab 12.0 um long, 2.1 um thick and the full height of the cell, from the middle of the nucleus outward (data set
x 23.5-25.6, y 0-6.4, z 13.5-25.5 um). Scene x = data z, scene y = data y, scene z = minus data x; micrometres;
origin at the centre of the slab. Labels are read at a reduced pyramid level, blurred by 8-24 nm, meshed by marching
cubes, closed flat on the cut faces, welded and thinned (small objects one at a time so none disappears). Microtubules
are centre lines of the labelled wall swept at the measured radius. Ribosomes are drawn only in a 0.6 x 0.8 x 1.0 um
window, each as an octahedron in the 23.5 nm ball the data set gives. Three `context_` nodes hold the whole imaged
field at coarse detail. Nothing is modelled by hand. 19 nodes, 148,228 triangles.

## Limits
Automatic segmentation with visible errors (gaps in the plasma-membrane label; endosome versus lysosome uncertain;
microtubules broken into pieces). At this triangle count ER tubules become ribbons and Golgi sacs merge. The chromatin
class is the dense 18% only. Not in the data: rough versus smooth ER, cristae, peroxisomes, actin, intermediate
filaments. A cancer cell line on glass: flat and wide, large nucleus, several nucleoli.
