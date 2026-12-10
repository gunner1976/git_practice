"""Download everything build.py and measure.py read, into <downloads dir> (they would also fetch it on demand).
Usage: python3 fetch.py <downloads dir>"""
import sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import h01, neurite, glia, vessels, somas, build

dl = sys.argv[1]
for segid, *_ in build.PYRAMIDAL + build.INTERNEURONS:            # proofread neurons: skeleton + coarsest surface mesh
    neurite.fetch_skeleton(dl, 'proofread', segid)
    h01.fetch_mesh(dl, 'proofread', segid, -1)
    print('proofread', segid, flush=True)
for segid, *_ in build.ASTROCYTES:                                # astrocytes: coarsest mesh (for the bounding box) + labels at 0.5 um
    v, f = h01.fetch_mesh(dl, 'c3', segid, -1)
    glia.fetch_labels(dl, 'c3', segid, v.min(0), v.max(0), 6)
    print('astrocyte', segid, flush=True)
for segid, *_ in build.OLIGODENDROCYTES + build.MICROGLIA:        # small glia: coarsest mesh
    h01.fetch_mesh(dl, 'c3', segid, -1)
    print('glia', segid, flush=True)
vessels.fetch_mask(dl)                                            # vessel labels at 1 um over the column
h01.layer_labels(dl)                                              # layer labels at 4 um
h01.tissue_mask(dl)                                               # where c3 has any label, at 4 um
somas.body_volumes(dl, build.BOX)                                 # cell-body masks at 1 um in the tiles the box touches -> volume per cell
d = json.load(open(os.path.join(dl, 'proofread_segprops.json')))['inline']      # skeletons of all proofread pyramidal cells (measure.py)
tags = d['properties'][0]['tags']
for sid, tv in zip(d['ids'], d['properties'][0]['values']):
    if 'pyramidal' in [tags[i] for i in tv]:
        neurite.fetch_skeleton(dl, 'proofread', int(sid))
print('done')
