# Real data for the scenes `embryo8` and `germlayers`

Built 2026-12-10 in `scan_embryo/`. Nothing in the repository was changed. No Python packages were installed
(used: numpy, scipy, scikit-image, trimesh, fast_simplification, Pillow, all already present).

| File | What |
|---|---|
| `micro-embryo8.glb` | six HUMAN embryos, Carnegie stages 12, 14, 16, 18, 20, 23; 6 nodes, 148,000 triangles, 3.56 MB; unit mm |
| `micro-germlayers.glb` | three MOUSE embryos, E7.0 (cut open), E8.5, E9.0; 23 nodes, 147,496 triangles, 3.54 MB; unit µm |
| `preview-embryo8.png`, `preview-germlayers.png` | renderings of the two files |
| `measure-embryo8.json`, `measure-germlayers.json` | every number quoted below, as computed |
| `landmarks-embryo8.json` | label anchor points on the six embryo surfaces (picked by eye, see A.6) |
| `code/fetch.sh` | exact download commands |
| `code/build.py` | rebuilds everything: `python3 -I code/build.py dl .` (calls `build_embryo8.py`, `build_germlayers.py`, `landmarks_embryo8.py`, `preview.py`) |
| `code/check_ema.py`, `code/entry_meta.py` | the checks behind B.3 and A.2 |

Both files: y up, the intended view is from +z, centred on the origin, written with `molecules/common.py: save()`.

---

# A. `embryo8` → `micro-embryo8.glb` (human)

## A.1 Dataset

NIH 3D (https://3d.nih.gov), six entries titled "Carnegie Human Embryo Stage NN", created by NIH 3D user **kbrowne**
on 18 March 2022. Species on the record: `"taxonomy":"Homo-sapiens"`. Each entry is ONE closed surface: the outside of
one embryo. No organs, no labels. No imaging method, section thickness, voxel size or unit is stated on the entry pages.

| Stage | Entry page | Version | File used (STL output) | Triangles in file |
|---|---|---|---|---|
| 12 | https://3d.nih.gov/entries/3DPX-016955 | 3.01 | `stage_12-nih3d.stl`, https://3d.nih.gov/api/files/2470090 | 162,962 |
| 14 | https://3d.nih.gov/entries/3DPX-016954 | 3.02 | `stage_14-repaired-nih3d.stl`, …/files/2470145 | 112,970 |
| 16 | https://3d.nih.gov/entries/3DPX-016953 | 3.02 | `stage_16-repaired-nih3d.stl`, …/files/2470125 | 91,096 |
| 18 | https://3d.nih.gov/entries/3DPX-016952 | 3.03 | `stage18-repaired-nih3d.stl`, …/files/2470105 | 47,982 |
| 20 | https://3d.nih.gov/entries/3DPX-016951 | 3.02 | `stage20-repaired-nih3d.stl`, …/files/2470115 | 103,500 |
| 23 | https://3d.nih.gov/entries/3DPX-016950 | 3.02 | `stage23-repaired-nih3d.stl`, …/files/2470135 | 30,698 |

All six downloaded without login. All six are watertight single bodies.

## A.2 Licence and provenance, exactly as each entry page states it

I opened all six pages (saved in `dl/nih/entry_0169xx.html`; `code/entry_meta.py` prints the fields).

**Licence line (identical on all six pages):** the page shows the text "Licensing:" followed by the image
`/images/licenses/cc-by.png` (alt text "CC-BY") that links to https://creativecommons.org/licenses/by/4.0/ . The
record embedded in the page has `"license":"CC-BY"`. That is CC BY 4.0.

**Description (stage 23; the others differ only in the stage number and punctuation):**
> "This 3D model was generated based on segmentation of the stage 23 embryo from the Carnegie Collection of Embryology,
> Archives of the Human Developmental Anatomy Center, National Museum of Health and Medicine, Silver Spring, MD."
> "Details about this embryo, images, and further information can be found here: Virtual Human Embryo Stage 23"
> (link to https://www.ehd.org/virtual-human-embryo/stage.php?stage=23)

On the pages for stages 12, 14, 16, 18 and 20 the words "Virtual Human Embryo Stage" link to `stage.php?stage=23`
(a copy-paste slip) and only the number links to the right stage.

**Attribution Instructions (the citation the entry asks for):**
> "Carnegie Collection of Embryology, Archives of the Human Developmental Anatomy Center, National Museum of Health and
> Medicine, Silver Spring, MD"

(stage 18 only: "Archives of the Human Developmental Anatomy Center, National Museum of Health and Medicine, Silver Spring, MD").

**Other fields on the record:** "Created by kbrowne"; `"cadSoftware":"Zbrush"`; `"meshRepairModel":true` (five of six
file names say "repaired"; the stage 23 picture caption reads "stage 23 embryo. Repaired for 3D printing by NIH 3D.");
`externalDerivativeSource`: empty; `sourceRemix`: empty; `contributors`: empty; `citationPubmedId`: empty; `doi`: null.

**What the pages do NOT say:** the Carnegie Collection number of the embryo; who made the segmentation or with what;
whether the Virtual Human Embryo project's section images were the source; any permission from, or credit to, the
Virtual Human Embryo / DREM project, the Endowment for Human Development or LSUHSC beyond the "details can be found
here" link; the scale or unit of the file. I am not adding to that.

**Citation to use** (NIH 3D FAQ, https://3d.nih.gov/faqs: "please refer to the 'Attribution Instructions' … In addition
… you should include the author/username, version number, year, URL, and DOI (if applicable)"):

> kbrowne. Carnegie Human Embryo Stage 23 (Version 3.02) [3D model]. NIH 3D, 2022. https://3d.nih.gov/entries/3DPX-016950.
> Licensed CC BY 4.0. Source specimen: Carnegie Collection of Embryology, Archives of the Human Developmental Anatomy
> Center, National Museum of Health and Medicine, Silver Spring, MD. (and likewise for the other five entries)

**Two things the owner should know before relying on this licence:**
1. NIH 3D terms, section 4.3 (https://3d.nih.gov/terms): "Users are responsible for selecting and applying the
   appropriate license to their content. NIH 3D does not enforce license terms on behalf of contributors." The CC BY
   mark is the uploader's own statement. The uploader's NIH 3D profile says "I'm a contractor with the Bioinformatics and Computational
   Biosciences Branch (BCBB) at NIAID" (the branch that runs NIH 3D), which is in its favour, but it is not an
   institutional warranty.
2. The page that every entry links to for "details about this embryo" carries the footer "COPYRIGHT © 2001-2026 THE
   ENDOWMENT FOR HUMAN DEVELOPMENT, INC. ALL RIGHTS RESERVED. UNAUTHORIZED USE PROHIBITED." The NIH 3D pages do not say
   how the meshes relate to that project's material. The licence I can vouch for is the one on the NIH 3D entries.

## A.3 The files are NOT at real size (the survey was wrong on this)

Measured on the files (after welding):

| Stage | Bounding box in file units | Greatest length in file units | Specimen length per the linked page | Scale I applied |
|---|---|---|---|---|
| 12 | 141.3 × 259.0 × 84.5 | 260.00 | 3.9 mm | × 0.01500 |
| 14 | 205.5 × 257.8 × 93.9 | 265.34 | 6.7 mm | × 0.02525 |
| 16 | 211.2 × 259.6 × 103.4 | 260.26 | 10.5 mm | × 0.04034 |
| 18 | 4.8 × 11.5 × 8.6 | 11.67 | 14.0 mm | × 1.1995 |
| 20 | 77.7 × 183.2 × 124.9 | 183.52 | 20 mm | × 0.10898 |
| 23 | 9.9 × 25.4 × 12.5 | 25.31 | 31 mm | × 1.2249 |

Stages 12, 14 and 16 are all about 259 units tall (normalised to one height), stage 20 is 183 units. Only stages 18
and 23 are in a millimetre-like range, and even those are 0.83 and 0.82 of their specimens' stated length and fall
below the published range for their stage. So the true relative size CANNOT be read from the files.

What I did instead: each mesh is scaled uniformly so that its greatest length equals the greatest length after
fixation of the specimen that the Virtual Human Embryo page linked from the entry describes for that stage. Those pages
(https://www.ehd.org/virtual-human-embryo/intro.php?stage=NN, read for the facts only; nothing was copied from them) say:

| Stage | "The stage is represented by Carnegie embryo" | Greatest length (after fixation) | Sectioned | Age given |
|---|---|---|---|---|
| 12 | #8943 | 3.9 mm | transverse, 8 µm | 29 days |
| 14 | #6502 | "estimated" 6.7 mm | transverse, 10 µm | stage: 33 days |
| 16 | #6517 | 10.5 mm | transverse, 8 µm | stage: 39 days |
| 18 | #4430 | 14.0 mm | transverse, 15 µm | stage: about 44 days |
| 20 | #462 | 20 mm | transverse, 40 µm | stage: about 49 days |
| 23 | #9226 | 31 mm | transverse, 12 µm | 56 days |

That the NIH 3D mesh of stage NN is this specimen is an inference from the entry's sentence "Details about this embryo
… can be found here" plus the link; the NIH 3D page itself names no specimen. The relative sizes in the GLB therefore
rest on these six published lengths, not on the meshes. The SHAPE of each embryo is the file's.

"Greatest length in file units" = the longest straight line between two points of the midline strip of the surface
(within 6 % of the height from the median plane, so the limbs do not count); for stages 20 and 23 the legs, feet and
cord stump, which reach the midline, were masked out so the line runs crown to rump (`look/gl_debug.png` shows the six lines).

## A.4 Meshes

Operations on every mesh: weld (round to 1e-4 file units, unique); rigid rotation (stages 12, 14, 16: half turn about
y; stages 18, 20, 23: quarter turn about y; never mirrored); uniform scale (A.3); quadric decimation
(`fast_simplification`); translation. No smoothing, no cropping.

Layout: head up (+y), every embryo faces −x, its LEFT side towards +z. Youngest at −x. All stand on one baseline
(y = −15.554 mm); 3 mm between neighbours; row 69.9 mm wide, 31.1 mm tall, centred on the origin.

| Node | What it is | How derived | Triangles | Position in the file, mm (x range; top y) |
|---|---|---|---|---|
| `cs12` | human embryo, Carnegie stage 12, about 4 weeks | provided mesh 3DPX-016955 | 30,000 (of 162,962) | −35.01 … −32.89; top −11.67 |
| `cs14` | stage 14, about 5 weeks | provided mesh 3DPX-016954 | 26,000 (of 112,970) | −29.89 … −24.70; top −9.04 |
| `cs16` | stage 16, about 6 weeks | provided mesh 3DPX-016953 | 22,000 (of 91,096) | −21.70 … −13.18; top −5.08 |
| `cs18` | stage 18, about 6.5 weeks | provided mesh 3DPX-016952 | 22,000 (of 47,982) | −10.18 … 0.10; top −1.76 |
| `cs20` | stage 20, about 7 to 7.5 weeks | provided mesh 3DPX-016951 | 24,000 (of 103,500) | 3.10 … 16.71; top 4.41 |
| `cs23` | stage 23, 8 weeks | provided mesh 3DPX-016950 | 24,000 (of 30,698) | 19.71 … 35.01; top 15.55 |

Total 148,000 triangles. There is no stage 13 or 17 model: for "4, 6 and 8 weeks" use `cs12` (or `cs14` for 5 weeks),
`cs16` and `cs23`, and label them with their true stage.

## A.5 Measurements

Size after scaling (so the first column is the published specimen length by construction; the others follow from the shape):

| Node | Greatest length (crown to rump), mm | Bounding box front-back × height × width, mm | Volume enclosed, mm³ | Surface, mm² |
|---|---|---|---|---|
| cs12 | 3.9 | 2.12 × 3.89 × 1.27 | 2.8 (includes the cut membranes) | 25.5 |
| cs14 | 6.7 | 5.19 × 6.51 × 2.37 | 32.5 | 85.6 |
| cs16 | 10.5 | 8.52 × 10.48 × 4.17 | 121.5 | 196.6 |
| cs18 | 14.0 | 10.28 × 13.79 × 5.76 | 269.5 | 311.5 |
| cs20 | 20.0 | 13.61 × 19.96 × 8.47 | 1,014 | 716.6 |
| cs23 | 31.0 | 15.30 × 31.11 × 12.14 | 2,222 | 1,264 |

The front-back box of stages 14 to 23 includes the cord stump. Volumes include the stump and scale with the cube of
the assumed length: treat them as rough (the embryo grows about 800-fold in volume from stage 12 to 23).

Against the UNSW Embryology Carnegie stage table (https://embryology.med.unsw.edu.au/embryology/index.php/Carnegie_stage_table, read 2026-12-08):

| Stage | UNSW days after fertilization | UNSW size, mm | UNSW event | This specimen, mm | Within range? |
|---|---|---|---|---|---|
| 12 | 26 - 30 | 3 - 5 | "Somite Number 21 - 29 caudal neuropore closes" | 3.9 | yes |
| 14 | 31 - 35 | 5 - 7 | "lens pit, optic cup" | 6.7 | yes, upper end |
| 16 | 37 - 42 (week 6) | 8 - 11 | "nasal pits moved ventrally, auricular hillocks, foot plate" | 10.5 | yes, upper end |
| 18 | 44 - 48 (week 7) | 13 - 17 | "ossification commences" | 14.0 | yes |
| 20 | 51 - 53 (week 8) | 18 - 22 | "upper limbs longer and bent at elbow" | 20 | yes |
| 23 | 56 - 60 | 27 - 31 | "rounded head, body and limbs" | 31 | yes, top of range |

(UNSW counts "week 6" as days 36 to 42 and so on; the app's "about 6 weeks" for stage 16 and "8 weeks" for stage 23 agree.)
Unscaled, the two millimetre-like files would give 11.7 mm (stage 18) and 25.3 mm (stage 23): both BELOW the range.

## A.6 What is visible on each surface (checked on renderings of the delivered meshes)

| Node | Visible | Not visible |
|---|---|---|
| cs12 | C-shaped body; forebrain bent forward; otic pit (a small hole behind the head); two to three pharyngeal arch ridges; heart bulge under them; somite ridges along the back; curled tail end; the belly is OPEN with thin cut sheets of membrane round the opening (amnion / yolk stalk cut away) | limb buds (none modelled); eye; yolk sac |
| cs14 | large head with the brain flexures; pharyngeal arches as grooved ridges behind the jaw region; big heart bulge; upper limb bud (a paddle) and lower limb bud (a rounded flap); a clear row of somites along the back and tail; tail; cord stump cut flat | eye is at most a faint dimple (do not point at it) |
| cs16 | eye as a round bump; hand plate on the upper limb; lower limb with a foot plate; pointed tail; heart-and-liver bulge; cord stump | somites are no longer marked on the surface |
| cs18 | eye with a rim; external ear forming on the neck; hand plate with scalloped edge (finger rays); foot plate; large head; cord stump (long); belly bulge | tail is only a small point |
| cs20 | fingers; eyelid fold over the eye; ear; arm bent at the elbow; toes beginning; cord stump | tail |
| cs23 | face with nose, mouth, eyelids; ear; separate fingers and toes; hands meeting in front of the chest; knees and elbows; cord stump; rounded head about half the length | tail (gone) |

`landmarks-embryo8.json` gives a point on the +z-facing surface for each of these, in the GLB's coordinates, e.g.
`cs14.upper_limb_bud`, `cs16.eye`, `cs18.hand_with_finger_rays`, `cs23.umbilical_cord_stump`. They were picked by eye
on the left-side view and dropped onto the surface (`look/landmarks.png` shows them); good to a few percent of the
embryo's height.

## A.7 Coverage of the scene's parts

The data is one skin per embryo, so no part can be a separate mesh. What it supports as labelled POINTS on a real surface:

| Scene part | Covered? |
|---|---|
| Head and brain | head shape yes (all stages); the brain itself is inside and is not in the data |
| Heart bulge | yes: cs12, cs14 clearly; a combined heart-and-liver bulge at cs16, cs18 |
| Somites | yes as surface ridges on cs12 and cs14 only. Not counted (the ridges are softened) |
| Pharyngeal arches | yes on cs12 and cs14 |
| Limb buds, then limbs | yes: none (cs12), buds (cs14), hand and foot plates (cs16), finger rays (cs18), fingers (cs20), fingers and toes (cs23) |
| Eye | cs16 onward |
| Tail | cs12 (tail end), cs14, cs16; gone by cs23 |
| Trunk | yes |
| Umbilical cord | stump only (cs14 to cs23), cut flat |
| Yolk sac | NO. Stays drawn |

Worth adding because the data shows it: the external ear (cs18 on), the hand's progress from plate to rays to fingers,
the otic pit and the open belly at cs12, and all six stages as a growth series.

## A.8 Doubts

- Scale: see A.3. Relative sizes come from six published specimen lengths.
- Provenance and licence: see A.2.
- `cadSoftware: Zbrush` and "repaired for 3D printing": the surfaces have been cleaned and smoothed by hand to an
  unknown degree. They are reconstructions of sectioned, fixed specimens (shrunken, slightly distorted), not scans of
  living embryos. Fine relief (somites, digits) may be touched up.
- Left and right cannot be checked from the outside; I did not mirror anything.
- cs12 keeps thin, torn-looking membrane sheets round the open belly; they are in the source.
- The stage 12 file name is not "repaired" and its surface is the roughest.

---

# B. `germlayers` → `micro-germlayers.glb` (MOUSE, not human)

## B.1 Dataset

eMouseAtlas (EMAP, Edinburgh Mouse Atlas Project) 3D embryo models on Edinburgh DataShare. Each is ONE real mouse
embryo (strain C57BL6 × CBA, F2), reconstructed from serial histological sections and painted by hand with EMAPA
anatomy terms ("Anatomical Delineation: Full 3D").

| | EMA10 | EMA24 | EMA27 |
|---|---|---|---|
| Title | "3D mouse embryo model: EMA10, Stage TS10, Age E7.0" | "… EMA24, Stage TS13, Age E8.5" | "… EMA27, Stage TS14, Age E9.0" |
| DOI | https://doi.org/10.7488/ds/2141 | https://doi.org/10.7488/ds/2149 | https://doi.org/10.7488/ds/2182 |
| Item page | https://datashare.ed.ac.uk/items/4c2415c3-c486-4485-901e-301496a9707e (handle 10283/2828) | …/items/3c7cb681-16a7-465b-9e01-57db147a5c2c (10283/2836) | …/items/562f16dd-4b8b-4b41-9b94-155ffb8cf99e (10283/2869) |
| Sections (model_info.txt) | 2 µm, epoxy resin, 1% toluidine blue, glutaraldehyde | 7 µm, wax, haematoxylin and eosin, Bouin's | 7 µm, wax, haematoxylin and eosin, Bouin's |
| Voxel size | 2 × 2 × 2 µm | 4 × 4 × 7 µm | 4 × 4 × 7 µm |
| Label volume | 173 × 183 × 400, 14 labels | 159 × 343 × 244, 55 labels | 321 × 173 × 306, 75 labels (2 empty) |
| Notes | "Ts10 E7.0" | "embryo PT.H as featured on plate 14a,b The Atlas of Mouse Development M.H. Kaufman" | "embryo NT.1 as featured on plate 18a,b The Atlas of Mouse Development M.H. Kaufman" |
| Files used | `TS10_EMA10_anatomy.nii` + `.txt` | `TS13_EMA24_anatomy.nii` + `.txt` | `TS14_EMA27_anatomy.nii` + `.txt` |

## B.2 Licence and citation (verified on each of the three items)

**Rights statement** (item metadata field `dc.rights`, shown on each item page, identical for all three):
> "Creative Commons Attribution 4.0 International Public License"

The licence file attached to each item (bundle CC-LICENSE, `license_text`) begins:
> "Creative Commons License: Attribution 4.0 International http://creativecommons.org/licenses/by/4.0/legalcode"

Creators on the record: Graham, Elizabeth; Moss, Julie; Richardson, Lorna; Brune, Renske; Armit, Chris; Burton, Nick;
Hill, Bill; Davidson, Duncan; Baldock, Richard. Publisher: University of Edinburgh, College of Medicine and Veterinary
Medicine. Funder: MRC.

**Citation requested by the item** (`dc.identifier.citation`, EMA10; the others change the model name and DOI):
> "Graham, Elizabeth; Moss, Julie; Richardson, Lorna; Brune, Renske; Armit, Chris; Burton, Nick; Hill, Bill; Davidson,
> Duncan; Baldock, Richard. (2017). 3D mouse embryo model: EMA10, Stage TS10, Age E7.0, [3D image data]. University of
> Edinburgh. College of Medicine and Veterinary Medicine. https://doi.org/10.7488/ds/2141."

**citation.txt** (the same file in all three items):
> "When citing the EMAP project, or the resources developed as part of EMAP, please use the following text:
> EMAP eMouse Atlas Project (http://www.emouseatlas.org). and refer to this publication: Richardson L, Venkataraman S,
> Stevenson P, Yang Y, Moss J, Graham L, Burton N, Hill B, Rao J, Baldock RA, Armit C. (2014) , EMAGE mouse embryo
> spatial gene expression database: (2014 update) Nucleic Acids Res. 42(1):D835-44. doi: 10.1093/nar/gkt1155
> When acknowledging the use of data located in the EMAP online resources, please refer to its ID where possible (e.g
> expressed as EMA:#, …) and the date (month/year) when the data was retrieved.
> When citing the EMA27 (TS14) 3D model please refer to: R M Brune, J B L Bard, C Dubreuil, E Guest, W Hill, M Kaufman,
> M Stark, D Davidson, and R A Baldock, A Three-Dimensional Model of the Mouse at Embryonic Day 9, Developmental
> Biology 216(2) (1999) pp457-68."

Suggested credit line: "Mouse embryo models EMA:10, EMA:24, EMA:27, EMAP eMouse Atlas Project (emouseatlas.org),
University of Edinburgh; retrieved 12/2026 from Edinburgh DataShare (doi 10.7488/ds/2141, /2149, /2182), CC BY 4.0.
Richardson et al. 2014; Brune et al. 1999. Surfaces re-meshed and decimated."

## B.3 The STLs in Surfaces.zip: units differ and several are misnamed, so I did not use them

I listed all 144 STLs (appendix) and, for each, looked up which label of the same item's label volume lies just inside
its surface (`code/check_ema.py`).

- Units differ between the three zips: EMA10 STLs are in 2 µm voxels (index + 141, 100, 0); EMA24 in units of 4 µm
  (z resampled from the 7 µm sections); EMA27 in micrometres (x + 240, y + 204). Sizes check out against the known
  size of the embryos: E7.0 egg cylinder 0.70 mm long without the cone (expected about 0.5 to 0.7 mm), E9.0 embryo 2.1 mm (expected 2 to 3 mm).
- **EMA10 (the germ layers): `EMAPA35985_ectoderm.stl` is really the EXTRA-embryonic ectoderm and
  `EMAPA35987_mesoderm.stl` is really the extra-embryonic mesoderm; `…proamniotic_cavity_extraembryonic_part.stl` is the
  amniotic fold ectoderm. There is no STL at all of the embryonic ectoderm or the embryonic mesoderm.** The label
  volume and its text file are self-consistent (embryonic layers at the distal end, round the embryonic part of the
  cavity), so the STL names are what is wrong. The Zenodo "shortcut" in the survey is converted from the same STLs and
  should be distrusted for the same reason.
- EMA24: `EMAPA16342_common_atrial_chamber.stl` is the outflow tract endocardial tube. EMA27:
  `EMAPA16351_primitive_ventricle_cardiac_jelly.stl` is a copy of the otic pit mesenchyme; the two "umbilical vein"
  STLs are copies of the umbilical arteries; left and right dorsal aorta appear swapped. (For thin vessels my test is
  weaker; the solid organs are certain.)
- 125 of the 144 names agree with the volume.

So every node is made from the LABEL VOLUME: binary mask of the label(s) → Gaussian blur of 0.6 voxel (0.8 to 1.0 for
the E7.0 layers, 2.5 for the ragged ectoplacental cone, 0.8 for the body envelopes) → marching cubes at level 0.5 with
the true voxel size → Taubin smoothing (20 to 40 passes; it does not shrink) to take off the voxel and section
staircase → pieces under 30 triangles dropped → quadric decimation → rigid rotation (no mirroring, no scaling).

## B.4 Nodes

Three groups in a row along x at true relative size, 250 µm apart, each centred on y = 0. Unit µm.
E7.0 at x −1575 … −1222; E8.5 at −972 … 113; E9.0 at 363 … 1575.

**Group 1: E7.0 gastrula (EMA10), cut open.** Shown the way mouse egg cylinders are drawn: ectoplacental cone up, the
embryo proper at the bottom (distal), the primitive streak (posterior) on the right.
**The cut:** ALL labels are cut by ONE plane. It contains the proximal-distal axis of the cylinder (fitted through the
embryonic part; tilted 9° in the block) and is turned 20° about that axis away from the midsagittal plane (the plane
through the axis and the centre of the streak). The half towards +z is removed; the cut face lies exactly on z = 0.
A plane 20° off the midline was chosen because the true midsagittal plane shows NO mesoderm on the anterior side at
this stage (it has not got there yet); 20° off, the face shows ectoderm | mesoderm | endoderm on the left and
ectoderm | streak | endoderm on the right.

| Node | What it is | Labels merged (index: EMAPA term) | Triangles |
|---|---|---|---|
| `e7_ectoderm` | embryonic ectoderm (epiblast), a thick cup round the cavity | 11: EMAPA:35985 ectoderm | 7,000 |
| `e7_mesoderm` | embryonic mesoderm, a thin wing between the other two | 13: EMAPA:35987 mesoderm | 6,000 |
| `e7_endoderm` | embryonic endoderm, the thin outer layer | 12: EMAPA:35986 endoderm | 6,000 |
| `e7_streak` | primitive streak | 14: EMAPA:16072 primitive streak | 3,000 |
| `e7_extraembryonic` | the extra-embryonic half of the cylinder | 6 extraembryonic ectoderm, 7 visceral extraembryonic endoderm, 8 extraembryonic mesoderm, 3 amniotic fold, 2 amniotic fold ectoderm, 10 amniotic fold mesoderm | 9,000 |
| `e7_ectoplacental_cone` | ectoplacental cone (extra node) | 9: EMAPA:16048 polar trophectoderm | 5,000 |

Cavities (1 and 4 proamniotic cavity, 5 exocoelomic cavity) are left empty, so they show as hollows in the cut.

**Group 2: E9.0 embryo (EMA27), whole, not cut.** Head up, ventral side towards −x, viewed from the side. Names as the brief asked.

| Node | What it is | Labels merged | Triangles |
|---|---|---|---|
| `neural_tube` | wall of the brain and spinal cord (hollow where a lumen is painted) | 75 future brain, 73 future spinal cord, 12 optic vesicle | 16,000 |
| `notochord` | notochord | 47 notochord | 2,500 |
| `somites` | all somites, both sides | 51 somite, 56 head somite | 11,000 |
| `presomitic_mesoderm` | unsegmented paraxial mesoderm at the tail (extra) | 50 trunk paraxial mesenchyme | 2,500 |
| `heart` | heart tube, outer surface | 23, 24 sinus venosus horns; 25 to 27 primitive ventricle; 28 to 30 outflow tract; 31 dorsal mesocardium; 32 to 34 common atrial chamber; 35 bulbus cordis; plus the blood (36) they enclose | 7,998 |
| `gut` | gut tube with its lumen filled, pharynx to hindgut | 2 gut, 4 gut lumen, 3 thyroid primordium, 5 biliary bud, 8, 62, 64, 66, 68, 69 pharyngeal endoderm and pouches | 8,000 |
| `neural_crest` | cranial neural crest, two clumps each side (extra; the scene has this part) | 57 trigeminal neural crest, 58 facio-acoustic neural crest | 3,000 |
| `primitive_streak` | what is left of the streak in the tail bud (extra) | 46 primitive streak | 1,500 |
| `body` | outer envelope of the whole embryo = the outside of the surface ectoderm | every label except 1 (extraembryonic component), holes filled, largest piece | 12,000 |

**Group 3: E8.5 embryo (EMA24), whole, not cut (extra group, prefix `e85_`).** Before turning: the embryo is a U,
shown with the opening up, head arm on the left, tail arm on the right.

| Node | What it is | Labels merged | Triangles |
|---|---|---|---|
| `e85_neural_tube` | neural tube and brain folds | 34 neural tube, 36 future brain, 51 eye neural ectoderm | 12,000 |
| `e85_notochord` | notochord | 25 | 2,000 |
| `e85_somites` | somites | 53 somite, 32 head somite | 6,000 |
| `e85_presomitic_mesoderm` | unsegmented paraxial mesoderm | 52 paraxial mesenchyme | 2,500 |
| `e85_heart` | heart tube | 8, 54, 9, 10, 55, 11, 47, 48, 12, 13, 14, 15 plus enclosed blood (16) | 6,000 |
| `e85_gut` | gut endoderm with lumen; the midgut is still an open sheet | 50 gut endoderm, 49 gut lumen, 21, 45 | 6,998 |
| `e85_primitive_streak` | primitive streak at the tail end | 24 | 1,500 |
| `e85_body` | outer envelope | every label except 1, holes filled, largest piece | 10,000 |

Total 147,496 triangles. Special handling: `heart`: the wall labels plus blood voxels inside a morphological closing
(5 voxels) of the wall, so the heart is one solid outer surface. `e85_gut`: surface taken at level 0.3 instead of 0.5
(about a third of a voxel fatter) because the endoderm sheet is one to two voxels thick and tears otherwise.

## B.5 Measurements (all from the label volumes, mouse)

**E7.0 (EMA10)**
- Whole specimen in the block: 0.82 mm long (the ectoplacental cone is cut off by the end of the block).
- Egg cylinder without the cone: 696 µm long, 267 µm at its widest.
- Embryonic part (ectoderm, mesoderm, endoderm, streak, cavity): 335 µm tall, 244 × 260 µm across.
- Primitive streak: 308 µm long, from the embryonic/extra-embryonic border almost to the distal tip.
- Layer thickness (mean of a sheet by two estimates: from voxel distances / 2 × volume ÷ surface; then the thickest spot):

| Layer | Mean thickness, µm | Thickest, µm | Volume, 10⁶ µm³ |
|---|---|---|---|
| ectoderm (epiblast) | 32 / 31 | 48 | 3.60 |
| mesoderm | 17 / 15 | 36 | 1.95 |
| endoderm (embryonic) | 9 / 8 | 23 | 1.72 |
| primitive streak | 32 / 27 | 57 | 1.21 |
| visceral extra-embryonic endoderm | 13 / 14 | 21 | 3.53 |
| extra-embryonic ectoderm | 16 / 16 | 52 | 2.80 |

  So the ectoderm is about four times as thick as the endoderm, and the mesoderm is a thin wing in between.

**E8.5 (EMA24)** and **E9.0 (EMA27)**

| | E8.5 | E9.0 |
|---|---|---|
| Embryo bounding box (x × y × z in the GLB), µm | 1,084 × 1,694 × 544 | 1,208 × 2,065 × 648 |
| Greatest straight length, mm | 1.74 (U-shaped, unturned) | 2.08 (curled) |
| Notochord length along its curve, µm | 2,470 | 3,190 |
| Notochord diameter, µm (median of cross-sections at somite levels; 10th to 90th percentile) | 18 (12 to 23) | 17 (15 to 21) |
| Notochord diameter from volume ÷ length, µm | 21 | 21 |
| Neural tube, dorsoventral height at somite levels, µm | 168 (140 to 195) | 170 (127 to 215) |
| Neural tube, width, µm | 114 (96 to 128) | 109 (96 to 116) |
| Neural lumen, width × height, µm | 15 × 58 (absent where the tube is open) | 21 × 119 (a slit) |
| Gap between notochord and neural tube | none: they touch | none: they touch |
| Somite blocks counted, label "somite" | 17 (9 + 8) | 27 (14 + 13) |
| Somite blocks counted, label "head somite" | 7 | 8 (4 + 4) |
| **Somite pairs** | **about 12** | **17** (13 trunk + 4 occipital; one side gives 14 from a doubtful split) |
| Size of one somite (diameter of a ball of the same volume), µm | 96 | 111 |

- Theiler stage 13 is defined by 8 to 12 somite pairs and stage 14 by 13 to 20, so both counts fit their stage. The
  item's notes say: "The first four visible somites are considered to be the occipital somites."
- Somite pairs were counted automatically (watershed of the painted somite mask into blocks) and checked on a
  picture with each block in its own colour (`look/som27_ws.png`, `look/som24_ws.png`). The painted label does not
  separate the somites itself, so ± 1 pair.
- Cross-sections: planes perpendicular to the notochord every 40 µm over the middle 80 % of the somite region (27 and 30 planes).
- Seen on the meshes: at BOTH stages the tail end of the neural tube is still two separate folds (the posterior
  neuropore is open). Whether the head folds are still open at E8.5 I could not settle: the brain is painted solid.

## B.6 Coverage of the scene's parts

| Scene part | Covered? |
|---|---|
| Ectoderm | yes: `e7_ectoderm` (mouse epiblast cup); later `neural_tube` and the `body` envelope are its derivatives |
| Neural plate, then neural tube | tube yes (`neural_tube`, `e85_neural_tube`, with the open tail-end folds). A flat neural PLATE before folding is not in these three models: stays drawn |
| Neural crest cells | partly: `neural_crest` is two real clumps of cranial crest per side at E9.0 (trigeminal, facio-acoustic). Crest streaming from the top of the trunk tube is not painted: stays drawn |
| Mesoderm | yes: `e7_mesoderm`; later `somites`, `presomitic_mesoderm`, `heart`, `notochord` |
| Notochord | yes, both later stages |
| Endoderm | yes: `e7_endoderm`; later `gut` |
| Cells entering at the primitive streak | the streak as a block of tissue yes (`e7_streak`); individual moving cells no: stay drawn |

In the data and worth adding: somites as countable blocks; the heart tube; the gut tube; the ectoplacental cone and the
extra-embryonic half of the conceptus; the amniotic fold inside `e7_extraembryonic`; unsegmented presomitic mesoderm
behind the last somite; the open posterior neuropore.

## B.7 Doubts

- **Mouse, everywhere.** And the mouse gastrula is a CUP (egg cylinder) with the ectoderm on the inside and the
  endoderm on the outside, not the flat three-layered disc of the human embryo that textbooks draw. The layer order is
  the same; the shape is not. The E8.5 embryo is also bent backwards in a U before it turns, which the human embryo is not.
  E9.0 looks much like a human embryo of week 4.
- Hand-painted anatomy with stated arbitrary boundaries (embryo_notes.pdf). In EMA10: "If no different organisation of
  cells between epiblast and embryonic mesoderm can be distinguished, the area was defined as primitive streak", and
  the borders between embryonic and extra-embryonic ectoderm, mesoderm and endoderm are "based on extent of epiblast":
  that is why the embryonic layers end on a flat plane where they meet `e7_extraembryonic`.
- Section artefacts: fixed, embedded tissue (shrunken); 7 µm sections with slight slice-to-slice misregistration,
  visible as fine horizontal ribbing on the E8.5 and E9.0 surfaces even after smoothing. The notes mention spaces
  "that may result from shrinkage during fixation".
- Resolution: the notochord is only 4 to 5 voxels across and the E8.5 gut endoderm 1 to 2 voxels; their surfaces are
  approximate. Layer thickness at E7.0 is measured on 2 µm voxels and is sound.
- `body` and `e85_body` coincide with the inner parts wherever tissue lies at the surface (neural folds, somites under
  thin ectoderm): draw the envelope translucent or it will flicker against them.
- The E7.0 cut face is flat by construction (vertices within 1.5 µm of the plane were snapped onto it).
- The ectoplacental cone is truncated by the end of the tissue block and is loose, ragged tissue; it was blurred more
  than the rest and is only a rough shape.
- citation.txt is the same file in all three items and names only the EMA27 paper.

---

# Appendix: every STL in the three Surfaces.zip files

"Label found inside" = the label of the item's own label volume just inside the STL's surface, by majority over its
triangles. A low share on thin structures (vessels, membranes) means the test is weak there, not necessarily that the name is wrong.

### EMA10 Surfaces.zip (STL coordinates in voxels of 2 um)

| STL file | triangles | size in um (x, y, z) | label found inside the surface (share of triangles) | name agrees? |
|---|---|---|---|---|
| EMAPA16048_polar_trophectoderm.stl | 19529 | 317 x 361 x 301 | EMAPA:16048 polar trophectoderm (64%) | yes |
| EMAPA16058_visceral_extraembryonic_endoderm.stl | 19974 | 248 x 262 x 421 | EMAPA:16058 visceral extraembryonic endoderm (89%) | yes |
| EMAPA16061_proamniotic_cavity_embryonic_part.stl | 19987 | 116 x 136 x 249 | EMAPA:16061 proamniotic cavity embryonic part (96%) | yes |
| EMAPA16064_proamniotic_cavity_extraembryonic_part.stl | 5182 | 79 x 82 x 36 | EMAPA:16077 amniotic fold ectoderm (99%) | **NO** |
| EMAPA16072_primitive_streak.stl | 19986 | 118 x 125 x 301 | EMAPA:16072 primitive streak (94%) | yes |
| EMAPA16076_amniotic_fold.stl | 19988 | 162 x 170 x 175 | EMAPA:16076 amniotic fold (93%) | yes |
| EMAPA16081_exocoelomic_cavity.stl | 20000 | 167 x 182 x 166 | EMAPA:16081 exocoelomic cavity (60%) | yes |
| EMAPA35985_ectoderm.stl | 20000 | 215 x 228 x 427 | EMAPA:16065 extraembryonic ectoderm (59%) | **NO** |
| EMAPA35986_endoderm.stl | 20000 | 244 x 258 x 322 | EMAPA:35986 endoderm (60%) | yes |
| EMAPA35987_mesoderm.stl | 19987 | 215 x 231 x 198 | EMAPA:31862 extraembryonic mesoderm (86%) | **NO** |
| reference.stl | 19956 | 328 x 370 x 807 | EMAPA:16048 polar trophectoderm (8%) | whole specimen (grey-level reference), not a label |

Labels of the volume with no correctly named STL: EMAPA:16077 amniotic fold ectoderm; EMAPA:16064 proamniotic cavity extraembryonic part; EMAPA:16065 extraembryonic ectoderm; EMAPA:31862 extraembryonic mesoderm; EMAPA:16078 amniotic fold mesoderm; EMAPA:35985 ectoderm; EMAPA:35987 mesoderm

### EMA24 Surfaces.zip (STL coordinates in units of 4 um (z resampled from 7 um sections))

| STL file | triangles | size in um (x, y, z) | label found inside the surface (share of triangles) | name agrees? |
|---|---|---|---|---|
| EMAPA16042_extraembryonic_component.stl | 19526 | 562 x 1367 x 1716 | EMAPA:16042 extraembryonic component (57%) | yes |
| EMAPA16072_primitive_streak.stl | 16063 | 154 x 223 x 408 | EMAPA:16072 primitive streak (93%) | yes |
| EMAPA16089_future_brain.stl | 19979 | 408 x 617 x 1337 | EMAPA:16089 future brain (97%) | yes |
| EMAPA16096_surface_ectoderm.stl | 19935 | 541 x 1064 x 1599 | EMAPA:16096 surface ectoderm (77%) | yes |
| EMAPA16098_head_mesenchyme.stl | 19890 | 511 x 642 x 1369 | EMAPA:16098 head mesenchyme (74%) | yes |
| EMAPA16122_1st_branchial_membrane_ectoderm.stl | 2284 | 237 x 260 x 135 | EMAPA:16122 1st branchial membrane ectoderm (94%) | yes |
| EMAPA16123_1st_branchial_membrane_endoderm.stl | 2360 | 224 x 247 x 135 | EMAPA:16123 1st branchial membrane endoderm (94%) | yes |
| EMAPA16126_1st_branchial_arch_ectoderm.stl | 19972 | 373 x 451 x 391 | EMAPA:16126 1st branchial arch ectoderm (92%) | yes |
| EMAPA16128_1st_branchial_arch_mesenchyme.stl | 19994 | 360 x 426 x 372 | EMAPA:16128 1st branchial arch mesenchyme (91%) | yes |
| EMAPA16132_pericardial_cavity.stl | 19921 | 359 x 392 x 406 | EMAPA:16132 pericardial cavity (84%) | yes |
| EMAPA16133_pericardium.stl | 19964 | 379 x 419 x 448 | EMAPA:16133 pericardium (82%) | yes |
| EMAPA16138_peritoneal_cavity.stl | 19964 | 343 x 739 x 1332 | EMAPA:16138 peritoneal cavity (83%) | yes |
| EMAPA16139_peritoneum.stl | 19893 | 377 x 885 x 1412 | EMAPA:16139 peritoneum (83%) | yes |
| EMAPA16164_neural_tube.stl | 19978 | 316 x 619 x 1228 | EMAPA:16164 neural tube (90%) | yes |
| EMAPA16167_neural_lumen.stl | 19998 | 289 x 568 x 1143 | EMAPA:16167 neural lumen (89%) | yes |
| EMAPA16172_head_somite.stl | 19796 | 249 x 220 x 434 | EMAPA:16172 head somite (93%) | yes |
| EMAPA16177_trunk_mesenchyme.stl | 19971 | 277 x 597 x 456 | EMAPA:16177 trunk mesenchyme (82%) | yes |
| EMAPA16178_intermediate_mesenchyme.stl | 17553 | 251 x 541 x 700 | EMAPA:16178 intermediate mesenchyme (92%) | yes |
| EMAPA16180_somatopleure.stl | 19925 | 355 x 721 x 1338 | EMAPA:16180 somatopleure (78%) | yes |
| EMAPA16181_splanchnopleure.stl | 19804 | 313 x 741 x 1354 | EMAPA:16181 splanchnopleure (65%) | yes |
| EMAPA16191_notochord.stl | 16188 | 175 x 581 x 1241 | EMAPA:16191 notochord (94%) | yes |
| EMAPA16195_otic_placode.stl | 7600 | 255 x 234 x 212 | EMAPA:16195 otic placode (95%) | yes |
| EMAPA16205_left_dorsal_aorta.stl | 19855 | 247 x 759 x 1249 | EMAPA:16205 left dorsal aorta (71%) | yes |
| EMAPA16206_right_dorsal_aorta.stl | 19823 | 296 x 569 x 1187 | EMAPA:16206 right dorsal aorta (70%) | yes |
| EMAPA16207_vitelline_artery.stl | 11461 | 129 x 106 x 509 | EMAPA:16207 vitelline artery (81%) | yes |
| EMAPA16238_sinus_venosus_left_horn.stl | 4636 | 101 x 174 x 135 | EMAPA:16238 sinus venosus left horn (96%) | yes |
| EMAPA16239_sinus_venosus_right_horn.stl | 4654 | 125 x 150 x 128 | EMAPA:16239 sinus venosus right horn (95%) | yes |
| EMAPA16241_anterior_cardinal_vein.stl | 19980 | 249 x 320 x 797 | EMAPA:16241 anterior cardinal vein (78%) | yes |
| EMAPA16242_primary_head_vein.stl | 19988 | 392 x 546 x 328 | EMAPA:16242 primary head vein (73%) | yes |
| EMAPA16244_vitelline_vein_embryonic_part.stl | 4359 | 293 x 124 x 249 | EMAPA:16244 vitelline vein embryonic part (76%) | yes |
| EMAPA16260_buccopharyngeal_membrane_ectoderm.stl | 332 | 35 x 39 x 44 | EMAPA:16260 buccopharyngeal membrane ectoderm (92%) | yes |
| EMAPA16261_buccopharyngeal_membrane_endoderm.stl | 337 | 35 x 41 x 44 | EMAPA:16261 buccopharyngeal membrane endoderm (93%) | yes |
| EMAPA16283_pericardio_peritoneal_canal_cavity.stl | 7257 | 303 x 281 x 121 | EMAPA:16283 pericardio-peritoneal canal cavity (92%) | yes |
| EMAPA16284_pericardio_peritoneal_canal_mesothelium.stl | 19993 | 337 x 354 x 121 | EMAPA:16284 pericardio-peritoneal canal mesothelium (93%) | yes |
| EMAPA16318_septum_transversum.stl | 15652 | 300 x 512 x 301 | EMAPA:16318 septum transversum (89%) | yes |
| EMAPA16328_internal_carotid_artery.stl | 9677 | 149 x 221 x 293 | EMAPA:16328 internal carotid artery (77%) | yes |
| EMAPA16332_blood.stl | 19971 | 465 x 963 x 1503 | EMAPA:16332 blood (85%) | yes |
| EMAPA16333_bulbus_cordis.stl | 11058 | 212 x 179 x 272 | EMAPA:16333 bulbus cordis (91%) | yes |
| EMAPA16342_common_atrial_chamber.stl | 11667 | 196 x 201 x 286 | EMAPA:16348 outflow tract endocardial tube (87%) | **NO** |
| EMAPA16343_common_atrial_chamber_cardiac_jelly.stl | 18428 | 231 x 255 x 313 | EMAPA:16343 common atrial chamber cardiac jelly (81%) | yes |
| EMAPA16345_common_atrial_chamber_cardiac_muscle.stl | 19983 | 275 x 297 x 419 | EMAPA:16345 common atrial chamber cardiac muscle (92%) | yes |
| EMAPA16347_outflow_tract_cardiac_jelly.stl | 12660 | 231 x 195 x 150 | EMAPA:16347 outflow tract cardiac jelly (88%) | yes |
| EMAPA16349_outflow_tract_mesenchyme.stl | 15558 | 249 x 213 x 233 | EMAPA:16349 outflow tract mesenchyme (91%) | yes |
| EMAPA16351_primitive_ventricle_cardiac_jelly.stl | 19966 | 197 x 252 x 298 | EMAPA:16351 primitive ventricle cardiac jelly (88%) | yes |
| EMAPA16353_primitive_ventricle_cardiac_muscle.stl | 19967 | 233 x 276 x 328 | EMAPA:16353 primitive ventricle cardiac muscle (89%) | yes |
| EMAPA16356_common_cardinal_vein.stl | 5231 | 318 x 205 x 110 | EMAPA:16356 common cardinal vein (76%) | yes |
| EMAPA16358_left_umbilical_vein_embryonic_part.stl | 2763 | 127 x 432 x 823 | EMAPA:16358 left umbilical vein embryonic part (73%) | yes |
| EMAPA16359_right_umbilical_vein_embryonic_part.stl | 1126 | 64 x 68 x 200 | EMAPA:16359 right umbilical vein embryonic part (78%) | yes |
| EMAPA31169_somite.stl | 19958 | 260 x 513 x 669 | EMAPA:31169 somite (90%) | yes |
| EMAPA32685_endocardial_tube.stl | 8928 | 168 x 177 x 180 | EMAPA:16239 sinus venosus right horn (80%) | no such label in the label file |
| EMAPA32757_paraxial_mesenchyme.stl | 19990 | 237 x 405 x 910 | EMAPA:32757 paraxial mesenchyme (88%) | yes |
| EMAPA32908_gut_lumen.stl | 19952 | 277 x 810 x 1212 | EMAPA:32908 gut lumen (88%) | yes |
| EMAPA32930_gut_endoderm.stl | 19943 | 318 x 844 x 1348 | EMAPA:32930 gut endoderm (85%) | yes |
| EMAPA35989_eye_neural_ectoderm.stl | 19746 | 247 x 341 x 303 | EMAPA:35989 eye neural ectoderm (93%) | yes |
| reference.stl | 19806 | 628 x 1379 x 1733 | EMAPA:16042 extraembryonic component (6%) | whole specimen (grey-level reference), not a label |
| vessels_connecting_internal_carotid_arteries_and_primary_head_veins.stl | 3244 | 226 x 263 x 159 | EMAPA:16098 head mesenchyme (52%) | no such label in the label file |

Labels of the volume with no correctly named STL: EMAPA:16352 primitive ventricle endocardial tube; EMAPA:16342 common atrial chamber; EMAPA:16348 outflow tract endocardial tube

### EMA27 Surfaces.zip (STL coordinates in um)

| STL file | triangles | size in um (x, y, z) | label found inside the surface (share of triangles) | name agrees? |
|---|---|---|---|---|
| EMAPA16042_extraembryonic_component.stl | 19980 | 1266 x 692 x 2165 | EMAPA:16042 extraembryonic component (40%) | yes |
| EMAPA16072_primitive_streak.stl | 14769 | 245 x 245 x 247 | EMAPA:16072 primitive streak (93%) | yes |
| EMAPA16088_intraembryonic_coelom.stl | 19925 | 768 x 585 x 1670 | EMAPA:16088 intraembryonic coelom (92%) | yes |
| EMAPA16089_future_brain.stl | 19985 | 851 x 369 x 1913 | EMAPA:16089 future brain (91%) | yes |
| EMAPA16092_future_spinal_cord.stl | 19995 | 956 x 429 x 1995 | EMAPA:16092 future spinal cord (85%) | yes |
| EMAPA16096_surface_ectoderm.stl | 19466 | 1213 x 625 x 2075 | EMAPA:16096 surface ectoderm (55%) | yes |
| EMAPA16098_head_mesenchyme.stl | 19704 | 815 x 423 x 1858 | EMAPA:16098 head mesenchyme (68%) | yes |
| EMAPA16122_1st_branchial_membrane_ectoderm.stl | 2518 | 168 x 317 x 215 | EMAPA:16122 1st branchial membrane ectoderm (92%) | yes |
| EMAPA16123_1st_branchial_membrane_endoderm.stl | 2812 | 163 x 305 x 217 | EMAPA:16123 1st branchial membrane endoderm (94%) | yes |
| EMAPA16124_1st_branchial_pouch.stl | 5092 | 121 x 290 x 177 | EMAPA:16124 1st branchial pouch (95%) | yes |
| EMAPA16126_1st_branchial_arch_ectoderm.stl | 19942 | 390 x 493 x 476 | EMAPA:16126 1st branchial arch ectoderm (88%) | yes |
| EMAPA16127_1st_branchial_arch_endoderm.stl | 4999 | 128 x 275 x 268 | EMAPA:16278 2nd branchial arch endoderm (94%) | **NO** |
| EMAPA16128_1st_branchial_arch_mesenchyme.stl | 19985 | 391 x 484 x 462 | EMAPA:16128 1st branchial arch mesenchyme (90%) | yes |
| EMAPA16167_neural_lumen.stl | 19992 | 941 x 369 x 1917 | EMAPA:16167 neural lumen (92%) | yes |
| EMAPA16170_trigeminal_neural_crest.stl | 20000 | 315 x 368 x 239 | EMAPA:16098 head mesenchyme (65%) | **NO** |
| EMAPA16172_head_somite.stl | 19985 | 291 x 290 x 576 | EMAPA:16172 head somite (93%) | yes |
| EMAPA16177_trunk_mesenchyme.stl | 19851 | 793 x 400 x 438 | EMAPA:16177 trunk mesenchyme (68%) | yes |
| EMAPA16178_intermediate_mesenchyme.stl | 19968 | 692 x 497 x 780 | EMAPA:16178 intermediate mesenchyme (91%) | yes |
| EMAPA16183_trunk_paraxial_mesenchyme.stl | 19985 | 539 x 323 x 891 | EMAPA:16183 trunk paraxial mesenchyme (85%) | yes |
| EMAPA16191_notochord.stl | 18551 | 817 x 316 x 1549 | EMAPA:16191 notochord (96%) | yes |
| EMAPA16205_left_dorsal_aorta.stl | 19845 | 910 x 377 x 1762 | EMAPA:16206 right dorsal aorta (66%) | **NO** |
| EMAPA16206_right_dorsal_aorta.stl | 19861 | 862 x 369 x 1613 | EMAPA:16205 left dorsal aorta (66%) | **NO** |
| EMAPA16207_vitelline_artery.stl | 19997 | 238 x 281 x 1057 | EMAPA:16207 vitelline artery (79%) | yes |
| EMAPA16213_dorsal_mesocardium.stl | 1872 | 108 x 136 x 419 | EMAPA:16213 dorsal mesocardium (95%) | yes |
| EMAPA16238_sinus_venosus_left_horn.stl | 13046 | 176 x 178 x 310 | EMAPA:16238 sinus venosus left horn (38%) | yes |
| EMAPA16239_sinus_venosus_right_horn.stl | 9509 | 157 x 156 x 167 | EMAPA:16239 sinus venosus right horn (78%) | yes |
| EMAPA16241_anterior_cardinal_vein.stl | 19849 | 311 x 344 x 948 | EMAPA:16241 anterior cardinal vein (64%) | yes |
| EMAPA16242_primary_head_vein.stl | 19998 | 627 x 352 x 268 | EMAPA:16098 head mesenchyme (82%) | **NO** |
| EMAPA16244_vitelline_vein_embryonic_part.stl | 5751 | 161 x 203 x 125 | EMAPA:16244 vitelline vein embryonic part (75%) | yes |
| EMAPA16247_gut.stl | 19986 | 801 x 466 x 1602 | EMAPA:16247 gut (89%) | yes |
| EMAPA16260_buccopharyngeal_membrane_ectoderm.stl | 817 | 23 x 82 x 93 | EMAPA:16260 buccopharyngeal membrane ectoderm (89%) | yes |
| EMAPA16261_buccopharyngeal_membrane_endoderm.stl | 706 | 21 x 79 x 96 | EMAPA:16261 buccopharyngeal membrane endoderm (90%) | yes |
| EMAPA16275_2nd_branchial_pouch.stl | 2276 | 81 x 258 x 177 | EMAPA:16275 2nd branchial pouch (52%) | yes |
| EMAPA16277_2nd_branchial_arch_ectoderm.stl | 11934 | 224 x 392 x 268 | EMAPA:16277 2nd branchial arch ectoderm (92%) | yes |
| EMAPA16278_2nd_branchial_arch_endoderm.stl | 7286 | 133 x 282 x 282 | EMAPA:16278 2nd branchial arch endoderm (47%) | yes |
| EMAPA16279_2nd_branchial_arch_mesenchyme.stl | 17612 | 240 x 379 x 323 | EMAPA:16279 2nd branchial arch mesenchyme (93%) | yes |
| EMAPA16312_facio_acoustic_neural_crest.stl | 43841 | 203 x 331 x 177 | EMAPA:16312 facio-acoustic neural crest (73%) | yes |
| EMAPA16318_septum_transversum.stl | 19995 | 313 x 288 x 287 | EMAPA:16318 septum transversum (89%) | yes |
| EMAPA16324_optic_eminence_mesenchyme.stl | 16366 | 242 x 445 x 245 | EMAPA:16324 optic eminence mesenchyme (44%) | yes |
| EMAPA16329_left_internal_carotid_artery.stl | 8464 | 389 x 100 x 362 | EMAPA:16329 left internal carotid artery (67%) | yes |
| EMAPA16330_right_internal_carotid_artery.stl | 8088 | 366 x 125 x 353 | EMAPA:16330 right internal carotid artery (67%) | yes |
| EMAPA16332_blood.stl | 19947 | 1048 x 546 x 1750 | EMAPA:16332 blood (85%) | yes |
| EMAPA16333_bulbus_cordis.stl | 19999 | 268 x 169 x 359 | EMAPA:16333 bulbus cordis (93%) | yes |
| EMAPA16343_common_atrial_chamber_cardiac_jelly.stl | 19994 | 234 x 249 x 449 | EMAPA:16343 common atrial chamber cardiac jelly (82%) | yes |
| EMAPA16344_common_atrial_chamber_endocardial_tube.stl | 19966 | 216 x 308 x 384 | EMAPA:16344 common atrial chamber endocardial tube (83%) | yes |
| EMAPA16345_common_atrial_chamber_cardiac_muscle.stl | 19982 | 263 x 364 x 532 | EMAPA:16345 common atrial chamber cardiac muscle (89%) | yes |
| EMAPA16347_outflow_tract_cardiac_jelly.stl | 19966 | 386 x 268 x 404 | EMAPA:16347 outflow tract cardiac jelly (87%) | yes |
| EMAPA16348_outflow_tract_endocardial_tube.stl | 19999 | 369 x 211 x 395 | EMAPA:16348 outflow tract endocardial tube (87%) | yes |
| EMAPA16349_outflow_tract_mesenchyme.stl | 20000 | 344 x 293 x 287 | EMAPA:16349 outflow tract mesenchyme (91%) | yes |
| EMAPA16351_primitive_ventricle_cardiac_jelly.stl | 20000 | 177 x 367 x 352 | EMAPA:16537 otic pit mesenchyme (39%) | **NO** |
| EMAPA16352_primitive_ventricle_endocardial_tube.stl | 19951 | 252 x 223 x 322 | EMAPA:16352 primitive ventricle endocardial tube (84%) | yes |
| EMAPA16353_primitive_ventricle_cardiac_muscle.stl | 19965 | 309 x 270 x 417 | EMAPA:16353 primitive ventricle cardiac muscle (85%) | yes |
| EMAPA16356_common_cardinal_vein.stl | 4557 | 161 x 333 x 185 | EMAPA:16356 common cardinal vein (74%) | yes |
| EMAPA16357_posterior_cardinal_vein.stl | 6727 | 197 x 324 x 339 | EMAPA:16357 posterior cardinal vein (69%) | yes |
| EMAPA16361_thyroid_primordium.stl | 3770 | 103 x 94 x 195 | EMAPA:16361 thyroid primordium (94%) | yes |
| EMAPA16368_nephric_cord.stl | 6968 | 149 x 204 x 408 | EMAPA:16368 nephric cord (94%) | yes |
| EMAPA16410_mesenchyme_derived_from_somatopleure.stl | 19874 | 766 x 588 x 1719 | EMAPA:16410 mesenchyme derived from somatopleure (74%) | yes |
| EMAPA16411_mesenchyme_derived_from_splanchnopleure.stl | 19925 | 699 x 515 x 1582 | EMAPA:16411 mesenchyme derived from splanchnopleure (77%) | yes |
| EMAPA16537_otic_pit_mesenchyme.stl | 20000 | 178 x 367 x 352 | EMAPA:16537 otic pit mesenchyme (39%) | yes |
| EMAPA16538_otic_pit_epithelium.stl | 17232 | 167 x 368 x 324 | EMAPA:16538 otic pit epithelium (95%) | yes |
| EMAPA16539_optic_eminence_surface_ectoderm.stl | 14214 | 250 x 449 x 233 | EMAPA:16539 optic eminence surface ectoderm (88%) | yes |
| EMAPA16540_optic_vesicle.stl | 19957 | 256 x 419 x 364 | EMAPA:16540 optic vesicle (91%) | yes |
| EMAPA16544_left_umbilical_artery.stl | 19998 | 568 x 337 x 1273 | EMAPA:16544 left umbilical artery (73%) | yes |
| EMAPA16545_right_umbilical_artery.stl | 18468 | 334 x 220 x 895 | EMAPA:16545 right umbilical artery (74%) | yes |
| EMAPA16547_vessels_connecting_internal_carotid_artery_to_primary_head_veins.stl | 19997 | 424 x 388 x 294 | EMAPA:16547 vessels connecting internal carotid artery to primary head veins (65%) | yes |
| EMAPA16561_biliary_bud.stl | 427 | 55 x 39 x 70 | EMAPA:16561 biliary bud (95%) | yes |
| EMAPA16577_nephric_duct.stl | 5975 | 184 x 242 x 408 | EMAPA:16577 nephric duct (94%) | yes |
| EMAPA16685_1st_arch_artery.stl | 14179 | 136 x 228 x 405 | EMAPA:16685 1st arch artery (77%) | yes |
| EMAPA16686_2nd_arch_artery.stl | 4565 | 118 x 207 x 169 | EMAPA:16686 2nd arch artery (75%) | yes |
| EMAPA16725_Rathke_s_pouch.stl | 4120 | 97 x 215 x 98 | EMAPA:16725 Rathke's pouch (33%) | yes |
| EMAPA18446_otic_pit_lumen.stl | 6840 | 119 x 346 x 239 | EMAPA:16538 otic pit epithelium (64%) | **NO** |
| EMAPA31169_somite.stl | 19954 | 929 x 490 x 1174 | EMAPA:31169 somite (86%) | yes |
| EMAPA32856_intraembryonic_coelom_mesothelial_lining.stl | 19696 | 814 x 608 x 1717 | EMAPA:16088 intraembryonic coelom (79%) | no such label in the label file |
| EMAPA32908_gut_lumen.stl | 19989 | 806 x 453 x 1554 | EMAPA:32908 gut lumen (93%) | yes |
| EMAPA36019_left_umbilical_vein.stl | 19998 | 568 x 337 x 1273 | EMAPA:16544 left umbilical artery (73%) | **NO** |
| EMAPA36020_right_umbilical_vein.stl | 18468 | 334 x 220 x 895 | EMAPA:16545 right umbilical artery (74%) | **NO** |
| reference.stl | 19999 | 1224 x 667 x 2105 | EMAPA:16042 extraembryonic component (12%) | whole specimen (grey-level reference), not a label |

Labels of the volume with no correctly named STL: EMAPA:18446 otic pit lumen; EMAPA:16351 primitive ventricle cardiac jelly; EMAPA:16205 left dorsal aorta; EMAPA:16206 right dorsal aorta; EMAPA:16170 trigeminal neural crest; EMAPA:16127 1st branchial arch endoderm; EMAPA:16242 primary head vein
