"""What is read from the three OpenOrganelle data sets and how each end organ is set in the scene.

Every mesh layer of the bucket is a folder <data set>/neuroglancer/mesh/<label>/ with one multi-resolution draco mesh
for each traced cell or axon (segment ids 1..n). The labels, as the paper names them (Handler et al. 2023, Neuron
111:3211, doi:10.1016/j.neuron.2023.08.023):
  Ab_RA_TrkB    the A-beta rapidly adapting low-threshold mechanoreceptor (LTMR) of a Meissner corpuscle, presumed TrkB+
  Ab_Ret        the second A-beta LTMR of the doubly innervated Meissner corpuscle, presumed Ret+
  Lamellar      lamellar cells (the non-myelinating Schwann cells of a corpuscle)
  Unmyelinated  a subset of the unmyelinated axons associated with the Meissner corpuscle
  Ab_RA         A-beta RA-LTMR: the lanceolate endings of the guard hair; the single axon of the Pacinian corpuscle
  Small_lan     unmyelinated small-calibre axons that also form lanceolate endings at the guard hair
  lTSC          terminal Schwann cells of the lanceolate endings
  Ab_field      A-beta field-LTMR: circumferential endings round the hair follicle
  Ad_circ       A-delta circumferential high-threshold mechanoreceptor (CGRP+ "circ-HTMR") endings
  cTSC          terminal Schwann cells of the circumferential endings (a subset)
  CSC           circumferential support cells (a subset; a cell type first described in the paper)
"""
import numpy as np

M2 = 'jrc_mus-meissner-corpuscle-2'
PC = 'jrc_mus-pacinian-corpuscle'
HF = 'jrc_mus-guard-hair-follicle'

LAYERS = {M2: ['Lamellar', 'Ab_RA_TrkB', 'Ab_Ret', 'Unmyelinated'], PC: ['Ab_RA'],
          HF: ['Ab_RA', 'Ab_field', 'Ad_circ', 'CSC', 'Small_lan', 'cTSC', 'lTSC']}
N_SEGMENTS = {(M2, 'Lamellar'): 4, (M2, 'Ab_RA_TrkB'): 1, (M2, 'Ab_Ret'): 1, (M2, 'Unmyelinated'): 8, (PC, 'Ab_RA'): 1,
              (HF, 'Ab_RA'): 6, (HF, 'Ab_field'): 2, (HF, 'Ad_circ'): 2, (HF, 'CSC'): 4, (HF, 'Small_lan'): 4, (HF, 'cTSC'): 7, (HF, 'lTSC'): 17}

# --- the frame of each organ: scene = R (data - centre) + move, all in micrometres; R is a rotation (no mirroring) ---
_c, _s = np.cos(np.radians(25.0)), np.sin(np.radians(25.0))
FRAMES = {
    # Meissner corpuscle: the axons arrive from +y of the data; they are made to enter from below. The long axis of the
    # corpuscle (data z) runs left to right, and data x comes toward the viewer.
    'meissner': dict(centre=np.array([41.0, 14.2, 29.5]), R=np.array([[0.0, 0, 1], [0, -1, 0], [1, 0, 0]]), move=np.array([-33.0, 73.0, 0.0])),
    # Guard hair: the hair shaft is the z axis of the data (the authors turned the volume so). The lanceolate endings
    # point toward -z, which is put upward; the centre is on the axis of the follicle at mid height.
    'hair': dict(centre=np.array([53.3, 47.0, 36.0]), R=np.array([[1.0, 0, 0], [0, 0, -1], [0, 1, 0]]), move=np.array([-33.0, -58.0, 0.0])),
    # Pacinian axon: its length (data z) is put upright, the entering end below; it is turned about its length so that
    # the flat side of the ribbon-shaped ending faces the viewer (its wide axis lies 25 degrees from data x).
    'pacinian': dict(centre=np.array([26.8, 25.9, 143.3]), R=np.array([[_c, _s, 0], [0, 0, 1], [_s, -_c, 0]]), move=np.array([52.0, 0.0, 0.0])),
}
for _f in FRAMES.values(): assert abs(np.linalg.det(_f['R']) - 1) < 1e-9


def to_scene(organ, p):
    fr = FRAMES[organ]; return (np.asarray(p, np.float64) - fr['centre']) @ fr['R'].T + fr['move']


# the lamellar cells are shown only behind this plane (data x <= CUT_X): the half toward the viewer is taken away
LAMELLAR_CUT_X = 41.0
# terminal Schwann cells shown: those round the far half of the follicle (whole cells, none cut)
LTSC_SHOWN = [3, 9, 10, 11, 12, 13, 14, 15, 17]
CTSC_SHOWN = [1, 5, 7]

# node name, organ, data set, label, segment ids, level of detail read, how it is made, triangles aimed at (surfaces) or tube sides
PARTS = [
    ('meissner_lamellar', 'meissner', M2, 'Lamellar', [1, 2, 3, 4], 5, 'surface', 29000),
    ('meissner_axon_trkb', 'meissner', M2, 'Ab_RA_TrkB', [1], 4, 'surface', 9000),
    ('meissner_axon_ret', 'meissner', M2, 'Ab_Ret', [1], 4, 'surface', 7000),
    ('meissner_axons_small', 'meissner', M2, 'Unmyelinated', list(range(1, 9)), 3, 'surface', 6000),
    ('hair_lanceolate', 'hair', HF, 'Ab_RA', list(range(1, 7)), 4, 'surface', 30000),
    ('hair_lanceolate_small', 'hair', HF, 'Small_lan', [1, 2, 3, 4], 3, 'surface', 6000),
    ('hair_tsc', 'hair', HF, 'lTSC', LTSC_SHOWN, 5, 'surface', 16000),
    ('hair_field', 'hair', HF, 'Ab_field', [1, 2], 3, 'tube', 5),
    ('hair_adelta', 'hair', HF, 'Ad_circ', [1, 2], 3, 'tube', 3),
    ('hair_ctsc', 'hair', HF, 'cTSC', CTSC_SHOWN, 5, 'surface', 7000),
    ('pacinian_axon', 'pacinian', PC, 'Ab_RA', [1], 3, 'remesh', 25000),
]
# the level of every segment of every layer that measure.py reads. A fourth data set, jrc_mus-meissner-corpuscle-1 (a
# singly innervated corpuscle, axon only), is not read: its record was not looked up.
MEASURE_LOD = 3
