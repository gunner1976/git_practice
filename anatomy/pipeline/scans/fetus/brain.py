"""The brain of one age of the KCL 0.55T brain atlas, from its label map (the repository has label maps for 21 to 32
weeks only). The brain is every label except the fluid outside it (labels 1 and 2): cortex, white matter, deep grey
matter, cerebellum and brainstem, with the ventricles inside counted in."""
from scipy import ndimage as ndi

# label numbers as given in the header row of centiles/fetal-brain-MRI-tissue-centiles-055t.xlsx of the repository
KEY = {'external CSF': (1, 2), 'cortical grey matter': (3, 4), 'fetal white matter': (5, 6), 'lateral ventricles': (7, 8), 'cavum': (9,),
       'brainstem': (10,), 'cerebellum': (11, 12, 13), 'deep grey matter': (14, 15, 16, 17), 'third and fourth ventricles': (18, 19)}

def from_labels(lab): return ndi.binary_fill_holes(lab >= 3)
