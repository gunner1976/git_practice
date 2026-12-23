# Anatomy Explorer

An interactive, photoreal human anatomy explorer for the web: mesh-based PBR
rendering of the Z-Anatomy atlas (CC-BY-SA 4.0), one glTF per organ system,
with per-organ selection, layering, peeling, section planes and lazy loading.

Everything is open source. See `LICENSES.md` for every asset and dependency.

## Layout

```
anatomy/
  LICENSES.md          every asset/dependency, license, compatibility verdict
  pipeline/
    config.json        systems, polygon budgets, exclusions, tissue rules, tissue material params
    build_assets.py    Blender (bpy) pipeline: source -> per-system .glb + manifest.json
    (see web/scripts/optimize.mjs for the glTF optimiser)
    skin/              the skin: MakeHuman's body posed, fitted to the atlas and cut into its regions; the female
    molecules/         real molecules: surfaces from Protein Data Bank entries and ball-and-stick models from the
                       Chemical Component Dictionary, one script per scene (sources.json, small-<scene>.json)
    scans/             real cells and tissues: conversion of open data sets to named meshes, with notes
                       (hra/ lymph node, neuromorpho/ traced neurons, embryo/ human and mouse embryos,
                       openorganelle/ a human cell, h01/ human cortex, placenta/ placental villi and the fetal heart, lung/ a block of lung, bone/ the osteocyte network, spleen/ the vessels of the spleen,
                       mitosis/ a living cell dividing, touch/ nerve endings of touch, cochlea/ a whole mouse cochlea,
                       liver/ a block of liver cells, glomerulus/ a piece of a glomerulus,
                       whitecells/ three white cells, marrow/ the vessels of bone marrow,
                       testis/ seminiferous tubules, fetus/ fetal trunk, brain and head, colon/ colon wall, heartcells/ heart muscle cells, pancreas/ islets in the pancreas,
                       kidney/ kidney cortex)
  web/                 Vite + TypeScript + three.js app
    src/main.ts        scene, lights, post chain, UI, selection, peel, section planes
    src/materials.ts   per-tissue MeshPhysicalMaterial (+ AO from COLOR_0, wrap SSS, clipping)
    src/sss.ts         screen-space separable subsurface scattering pass
    src/loader.ts      manifest + glTF loading, BVH raycasting
    src/micro/         the microscope scenes, one file each (kit.ts: shared shapes and the pathway diagram)
    src/study.ts       study content: layer names, MCAT system views, organs to open, the quiz bank
    src/motionspec.ts  what a scene says about what moves in it: the types, the helpers and the rules (see Motion)
    src/player.ts      the motion engine and the player in the sheet
    src/quiz.ts        the quiz: name it, match a function, find it and tap it; for a scene that moves, its phases
    src/zoom.ts        the zoom ladder: where each structure goes under the microscope, and which scene is finer than which
    src/zoomscales.ts  the enlargement of every scene (written by scripts/zoom-scales.mjs)
    src/sex.ts         male or female: the grid that carries the body to the female frame
    public/assets/     pipeline output (CC-BY-SA 4.0): manifest.json, tiles/, <system>.glb
```

## Phase 1: asset pipeline

Requirements: Python 3.11 with `pip install bpy==5.0.1 numpy` (Blender as a
module, GPL, build-time only), Node 22 for the optimiser. The Z-Anatomy
repository (FBX exports) or its `.blend` files as input.

```
cd pipeline
python3 build_assets.py                      # all systems -> ../web/public/assets
python3 build_assets.py --systems skeletal   # one system
python3 build_assets.py --tiles-only         # just bake the tissue texture tiles
cd ../web && npm install && npm run optimize # Meshopt-compressed *.opt.glb
node scripts/bake-tissue.mjs                 # 0 stale tissue slots? (--write fixes them: see round 13 below)
```

What the script does, per system (see the docstring for the full list):
import, keep names and the `.g` group hierarchy, drop helper objects and the
meshes whose upstream license is not open-source compatible, classify tissue
per material slot (Z-Anatomy meshes mix a red belly slot and a white tendon
slot, or bone with cartilage caps) from the slot's material name with the
anatomical name as fallback, decimate to the per-system budget (proportional
share with a per-mesh floor), box-project UVs at a physical scale, bake
per-organ ambient occlusion into `COLOR_0` with only that system present,
assign one baked PBR tissue material per class, export `.glb` with the organ id
in each node's extras, and write `manifest.json`.

Corrections to the classes (round 7). The source's materials are trusted over the
names, and three kinds of slip came through: a bone's cartilage-cap slot with
more faces than its bone slot (the scaphoid, lunate, capitate and trapezoid came
out as cartilage), muscle materials the rules did not list ("Internal rotator",
"Orbicular/Constrictor": eight muscles came out as the pale default "organ"), and
a wrong source material (the hypoglossal nerve is given "Bone-4"). `config.json`
now holds `tissue_overrides` (each with its reason: a nerve of the nervous system
is never bone, cartilage or tooth; the tarsal plates are dense fibrous tissue; the
falx and tentorium are dura; tensor fasciae latae is muscle; a muscle's origin or
insertion footprint is muscle) and `name_dominant` (a mesh named as a bone is bone
overall when any slot is bone; the slots keep their own classes). The manifest was
corrected without a re-export (Blender is not in this environment): the same rules
were replayed over the manifest's own record of each mesh, and only the entries
whose class changes were rewritten (257 meshes, plus the six parts of the heart's
conducting system, now heart muscle not nerve, and the ten in-house parts of the
bony labyrinth, now bone not cartilage). Until round 13 the models still carried the
old material on those slots and the loader swapped it at run time. Round 13 baked
the corrections into the shipped files without Blender (`web/scripts/bake-tissue.mjs`):
267 primitives in six files now point at the right `tissue_<class>` material
(skeletal 222: 220 muscle footprints "organ" to muscle, 2 fascia to muscle; muscular
22; heart 6, nerve to heart; nervous 5; endocrine 2, organ to gland; inhouse 10,
cartilage to bone). Only the JSON chunk changed (a primitive's material index, and
one new plain `tissue_bone` material in `inhouse.glb`); the binary chunk, with the
Meshopt geometry and the textures, is byte-for-byte the same, and the file sizes
are unchanged (`inhouse.glb` +64 bytes). Each slot took the class and the very
material the old override gave it, so nothing on screen changed (the material of
every one of the 5,100 male and 5,173 female meshes was compared before and after).
The loader now only warns in development (`npm run dev`) if a file and the manifest
disagree.

To redo it, after the manifest's classes change again without a re-export, or after
`npm run optimize` rebuilt `*.opt.glb` from older source exports:

```
cd web
node scripts/bake-tissue.mjs           # lists the stale slots per file; exits 1 if there are any
node scripts/bake-tissue.mjs --list    # ... and each slot (organ, old class -> new class)
node scripts/bake-tissue.mjs --write   # fixes them in web/public/assets in place, then checks 0 are left
```

It reads the files the loader reads for the body (`systems`, `files`, the female
parts and skin, `inhouse.glb`; not the micro-scene files, which are read as plain
geometry). A slot is stale when the organ has a `tissues` list, the slot's class
(its material name without `tissue_` and a `.001` suffix) is a manifest class, and
the list lacks it. It takes the organ's `tissue` class and the file's first material
of that class in scene order. If the file has none, the class's material is copied,
with its three tiles, from another shipped file (a file without tiles, as
`inhouse.glb`, gets the plain material `build_inhouse.py` writes). A mesh shared by
nodes that disagree is split, keeping the same accessors. A fresh Blender export
(`build_assets.py`, which applies `tissue_overrides` in `classify()`) or a fresh
`build_inhouse.py` writes the right classes itself; run the scan afterwards anyway.

Round 8: a fourth slip. Eighteen skeletal muscles (36 meshes: the semitendinosus, plantaris, palmaris longus,
tibialis posterior, the long and short digital flexors and extensor digitorum, fibularis tertius, abductor hallucis,
adductor magnus, two parts of trapezius and four small muscles of the face) have a white tendon slot with more faces
than the red belly, so the organ came out as `tendon`. `classify()` now keeps such a mesh a muscle when it is in the
muscular system and has a muscle slot, unless its name says it is itself a tendon or a band (tendon, tendinous,
aponeurosis, tract, ring, trochlea, sheath: the calcaneal tendon, the iliotibial tract and the common tendinous ring
stay tendon). The rule was replayed over the manifest in the same way: only those 36 `tissue` fields changed (the
slot classes, and so the models and the loader, are unchanged). The semitendinosus's description is replaced (in
`pipeline/data/description_overrides.json`, mirrored into its six manifest entries): the atlas's said the sciatic
nerve branches into the deep fibular and tibial nerves; it divides into the tibial and common fibular nerves.

Textures: the tissue materials are authored procedurally in Blender nodes
(fibres, cavities, colour variation, bump) and baked to tileable albedo /
normal / roughness maps per tissue class. Per-organ maps are the AO bake. Full
per-organ unwrapped 4-map bakes for all ~5,000 meshes are not done in this
environment (hours of CPU time) and are not needed for the acceptance test;
the pipeline structure supports adding them for hero organs.

## Phase 2: renderer

`cd web && npm run dev` (or `npm run build && npm run preview`).

- `MeshPhysicalMaterial` per tissue class with the baked tiles, sheen,
  clearcoat and specular per class; `COLOR_0` drives indirect and specular
  occlusion, not albedo.
- Subsurface: a second render target receives the tissue's transmission colour
  and strength; a depth-aware, per-channel (red widest) separable blur of the
  lit image is blended back where tissue scatters (Jimenez-style), plus a
  wrapped/back-scatter diffuse term in the material for thin tissue.
- Lighting: CC0 Poly Haven HDRI through PMREM, one shadowed key light, a rim.
- Post: GTAO, bloom, ACES (OutputPass), SMAA, outline for selection.

Z-Anatomy naming conventions handled: `.l/.r` sides, `.j/.i` label anchors
(exported as landmarks, not meshes), `.ol/.or/.el/.er` (and numbered `.o2l`)
muscle origin/insertion footprints (kept with a `role`, hidden by default),
`?`-named placeholders dropped. The whole-body fascial envelope in the
muscular file is split into its own `fascia` system so the muscles are visible
when the muscular system is shown alone.

The atlas's stomach has a window cut in its front wall: a flat, round opening 49 mm across, in the source file
itself (VisceralSystem100.fbx), presumably to show its lining: the stomach's child object "Mucosa of stomach" has
no geometry in that file. Every organ is drawn from the front of its faces only, so the window used to show straight
through the stomach (a black disc with whatever lay behind). The stomach is now drawn from both sides, its inside
lifted a little so the inner wall reads (`ATLAS_WINDOWS` in `loader.ts`, `INSIDE_LIGHT_DRAWN` in `materials.ts`),
and its card and the Digestive view say what the window is. The scanned shape is unchanged. A search of every
model file for open boundaries (loops of edges that have one triangle, less those met by a neighbouring part's)
found no other window on an organ: the remaining loops are the cut ends of vessels and tubes,
the skin's patches, sheets, and the seams of the scanned female bladder (checked on screen: closed).

## Phase 3: interaction

Raycast selection (three-mesh-bvh) with outline + callout, per-system
visibility/opacity, "peel" slider in anatomical order, sagittal / coronal /
transverse section planes, skeleton loads first and the rest lazily.
The controls are described under Study tool.

## Study tool

The controls are built for a phone first, and the body owns the screen. It opens standing, whole, on a dark ground,
in a see-through skin drawn as cool glass (bright at its outline, faint where it faces the eye) with the organs,
vessels and nerves inside, and nothing over it. Over the picture there is only a thin bar (the name; Male | Female;
search; help), a row of three pills under it (Systems, Tools, Labels), two lines of hint at the bottom left and the
view controls at the bottom right (zoom out, zoom in, reset the view). Everything else is on one card that comes
only when asked: compact when a part is tapped or a system is chosen (name, system, the start of its description,
and More), expanded by More (or a tap on it, or by dragging its handle up) into the full page, with the five modes
along its top: Explore, Dissect, Cut, Move, Quiz. Its × lets go one step at a time: the part, then the organ or
scene, then the system. On a phone the card sits at the bottom; on a wide screen it floats at the right. The same
page does both.

- **Systems.** The first pill opens a card of the systems: Whole body (the opening view) and one row for each MCAT
  system, each with a small picture rendered from this app's own models (`web/scripts/sysicons.mjs`, kept in
  `web/src/sysicons.ts`). Below them, the layers.
- **Tools.** The second pill opens Browse (the organs and the microscope scenes to open) and the modes of the card.
  While a mode other than Explore is on, the pill names it.
- **Help.** The ? in the bar: how to use the page, the Labels switch, the layer opacity and look (subsurface,
  ambient occlusion, bloom, muscle attachments, glass skin, environment), and the credits.

- **Search.** The magnifier in the bar opens a field across the top of the screen (or press /). Every named structure (1,814 names), the groups of the source hierarchy ("Frontal lobe", "Heart"),
  and the everyday or exam names the atlas does not use ("mitral valve", "pituitary gland", "collarbone":
  `ALIASES` in `study.ts`). Picking a result turns its layer on, outlines the structure and flies to it.
- **Layers.** One chip per system, on the Systems card under the systems. A chip is on, off, or part-on (a see-through layer, or one of which only some
  structures are shown); a tap on a part-on chip shows the layer in full. On a phone a layer is fetched when it is
  first shown, not in advance: the whole model is about 85 MB of meshes.
- **Study views.** One view per system of the MCAT content outline, opened by a plain `#name` in the address:
  `#nervous #endocrine #respiratory #circulatory #lymphatic #immune #digestive #excretory #reproductive #muscular
  #skeletal #skin`. A view shows the system inside a see-through skin, with the few structures of other systems
  that belong to it (the endocrine view has the hypothalamus, pancreas, testes and thymus), a short statement of
  what the exam expects, a list of the key structures, and what the model cannot show (`gap`). The address follows
  the view, so a copied link opens the same one. Letters only: a claude.ai page keeps only a plain `#name`.
- **Open an organ.** A structure's page lists the groups it belongs to; opening one shows that group alone with
  its parts listed by name. `ORGANS` in `study.ts` is the short list offered on the first page.
- **Labels.** The Labels pill pins names to the model with leader lines, for when a set
  of names seen together is what makes them stick. The set is targeted, not everything: in a study view, the
  structures that system's quiz asks for, by the exam's names; on the whole body as it opens, its large organs (brain, heart, lungs, liver, stomach, intestines, kidneys, bladder); on an opened organ, the same (a valve, not its
  three leaflets) and then its other parts, the large ones first; in a microscopic scene, every part. At most
  twelve at a time on a phone and twenty on a wide screen: moving in names the smaller parts. A label points at a
  point of its structure that is in sight (a ray is cast to several points on it and the first one seen is used);
  when none is, the structure lies behind what is drawn and it is not named until it comes into sight, so a label
  never appears to name the thing in front (with the body cut open, all are named). A see-through layer (the glass
  skin, a ghosted system) does not hide what is inside it. Moved in close, where a structure's own points are off
  screen, the piece of it that is in view is found by looking through the screen on a grid, and that piece is named.
  **Placement** (`updateLabels` in `main.ts`): each label is set beside its own point, on the side away from the middle
  of the picture so that the lines run outwards, as close as it can be without covering another label, another
  label's point, the bar, the zoom ladder, the view controls or the card (it stays inside the free part of the screen);
  failing that at the edge of the picture; failing that it is left out, the selected structure first, then in the
  order above, so a smaller part gives way to a larger one. A place that would make its line cross another costs
  more. The place a label had is preferred, so labels do not jump about as the view turns. A tap on a label selects
  the structure. No labels during a quiz.
- **The zoom ladder.** A double tap (a double click on a desk) on any part goes one rung down, and the rungs are
  listed at the top of the screen, each a step back (Body › Heart › Left ventricle › Heart muscle cells › Membrane
  potential of a ventricular cell › Making ATP …). On the body, the first rung is the organ the part belongs to (the
  smallest organ of the Browse list that holds it and spans less than 0.65 m, else the nearest organ-sized group of the
  atlas), shown alone, framed, with its parts labelled and the part tapped on the card. A double tap on one of its parts
  shows that part alone. From there, and from any scene, **Go deeper** (or a double tap again) goes down to the scale of
  tissue, cells, organelles and molecules: the microscopic scenes, chained coarse to fine by two tables in
  `web/src/zoom.ts`. `ENTRY` says which scene each structure of the body goes to first, by what it is made of (heart
  muscle → a real block of heart muscle cells; a renal pyramid → a real block of kidney cortex; a skeletal muscle → its
  fascicles, then one muscle fibre). `DEEPER` says, for each of the 129 scenes, which finer scenes show a part of it: a double tap on the
  mitochondrion of a heart muscle cell goes to the electron transport chain, on a myofibril to the sarcomere, on the
  nucleus to DNA. Go deeper lists them all, with the views "at about this scale" beside (the drawing beside the real
  data, the next step of development). Every rung has a true scale bar, worked out from the view: on the body and its
  organs from the atlas, which is life size; in a scene from its own enlargement (the constant `U` at the top of its
  file, gathered by `web/scripts/zoom-scales.mjs` into `web/src/zoomscales.ts`), with the scene's own words for it
  ("drawn 4000 times life size"). Two scenes are enlarged from a model, not from life (the lymph node, whose model
  the atlas made human-sized from a mouse node; the fetal heart, from an averaged MRI atlas), and say so. Going from
  the body to a scene, or between scenes, the view moves on in as it darkens and arrives moving the same way; back out,
  the other way. Back, the card's ×, a rung of the list or a double tap on empty space go back up; the body comes back
  exactly as it was. Two fingers on the screen (a pinch) never count as a tap, and the page does not zoom itself on a
  double tap. `node scripts/check-zoom.mjs` checks both tables: every scene named exists, every part pattern names a
  part of its scene, every scene has a scale and can be reached from the body. It also checks that about a hundred
  names that a loose pattern, a parent group or a tissue class once sent astray go first where they should (the
  vestibule of the vagina to the vaginal lining (non-keratinised), not the cochlea; the ossicles to bone; the trachea to the airway wall, not alveoli;
  the pleura and the heart valves not to tendon; a muscle with a long tendon, such as the semitendinosus, to its muscle
  fibres), and that the scene a structure is "made of" (the card's **Under the microscope** button: a scene's `of`) is
  always one of the scenes its row goes down to. An opened organ goes by its own row, whatever its first part is.
  Shared tests for "made of" (the cerebral cortex, the cerebellum, the spinal cord, the CSF spaces, thick skin) are in
  `web/src/micro/parts.ts`, so the scenes do not claim each other's structures.

  **What has no scene of its own**, and where it goes instead, with the reason said on the route. Since round 12 the
  serous membranes, the valve cusps, the salivary glands and the ependyma have scenes of their own: the **pleura**, the
  **serous pericardium** (with its sinuses), the **peritoneum** of the omenta, mesocolon, meso-appendix, broad ligament and
  mesovarium, and the **tunica vaginalis** go first to the serous membrane scene (with the alveoli, the fibrous pericardium,
  the fat and vessels of the folds, the ovary or the testis kept beside or after it); the four **heart valves** to the valve
  cusp (the vessel wall beside); the **salivary glands** and their ducts, the **lacrimal gland** (serous, like the parotid)
  and the **bulbourethral** and **greater vestibular glands** (mucous) to the salivary gland scene; the **ventricles**, the
  aqueduct and the **choroid plexus** to the ependyma and choroid plexus scene (the blood–brain barrier beside); the
  **gingiva** to the tooth, whose gum it is. No structure of the atlas now falls through to the generic cell (the last,
  catch-all row of `ENTRY` matches none; it stays for safety). What is still routed to the nearest scene rather than its own:
  the **hippocampus** (three-layered archicortex) and the brainstem and deep nuclei go to real traced neurons, with the
  six-layered neocortex only beside, to compare; brain white matter goes to the neuron (whose myelin is drawn from
  Schwann cells; in the brain it is made by oligodendrocytes, as the route says); the **tympanic membrane** to skin (its outer layer);
  the **cornea and lens** to their own scene (round 8), the sclera to dense connective tissue, the iris and ciliary body to smooth muscle, the choroid to vessels; the **vagina** and cervix to their own lining scene, and
  the **labia minora** to skin (thin, keratinised and hairless), with the vaginal lining beside for the vestibule inside Hart's line; the **infrapatellar fat pad** to fat (the fat-burning scene, with the fat cells of the skin's hypodermis beside), as adipose tissue has no scene of its own; the **soft palate and uvula** to skeletal muscle, with their two linings beside; the **anal canal** to its own scene (round 9); the **uterine tube** to the ciliated lining of the airway, its own ciliated and peg cells having no scene; the **seminal glands** and **prostate** to smooth muscle and a secretory cell, their glandular lining having none; the **gallbladder** and bile ducts to the bile they carry (bilirubin), their tall columnar lining having none; the renal **calyces and pelvis** to the urothelium of the bladder scene; the **lactiferous ducts** to a cell of the duct lining (the generic cell, by their own row), the breast's glands having no scene.
- **Under the microscope.** A hundred and twenty-nine scenes, from tissue at the scale of cells down to single molecules
  (`web/src/micro/`, one file each), each enlarged by one factor so every part is in true proportion to the others.
  They are of three kinds, and each says which it is in its notes. Most are **drawings**: built in the app from simple
  shapes to published sizes. Forty-five are made from **real data**: atomic structures from the Protein Data Bank,
  tracings of real neurons, an electron-microscope volume of a human cell, surfaces of real embryos, a lymph node
  from cleared-tissue microscopy (see Scenes on real data, below). One scene, the human kinome, is made of **predictions**: shapes computed by AlphaFold from protein sequences, not measured, asked for by name by the owner; it is labelled as predicted in its title, on every part and in its notes, and stands beside one measured structure for comparison. Where a part had to be drawn too large to be seen
  (the ions at the membrane, the cilia of the airway, the branches of a traced neuron) its page and the scene's
  notes say so and by how much. Each part's page gives its size and a description written for the exam; the
  scene's notes give its scale, what is real, what is drawn and what is simplified. A scene is offered from the
  first page, from search (the scene or any part of it), from the opened organ it belongs to, from any structure
  made of it, and from the study view of its system; Back returns to where it was opened. Its parts are structures
  like any other: tapped, labelled, listed, shown alone, taken away, and asked in the quiz. A scene is built when it
  is first opened (a few tenths of a second; a scene on real data first fetches its file, 0.1 to 1.2 MB). Only the four
  scenes used most recently are kept in memory (a phone has little to spare); an older one is built again when
  it is next opened. The list
  is under The whole body, system by system; every size, with its status, is in [MEASUREMENTS.md](MEASUREMENTS.md).
- **Dissect.** In the Dissect mode (Tools, Dissect) a tap takes a structure away. What was removed is listed in order; each can be
  put back, the last one undone, or all restored. The peel slider (whole layers, skin to bone) is on the same tab.
- **Quiz.** Seventy-two topics on the body (590 items: structures, each with the function the exam asks about, and
  stages of the body's motions) and one for each microscopic scene (1,581 parts). Ten questions a round, of three kinds: name the highlighted structure, pick
  the structure a function belongs to, or find a structure on the model and tap it. A structure inside another (a
  heart valve, the lens) is shown with what covers it taken away and is never asked as a tap. A study view lists
  the quizzes of its system, scenes included. The best score per topic is kept in the browser. A scene that moves
  (see Motion) asks three of its ten questions about the phases of its motion.

### Measurements under the microscope

The dimensions of cells and their parts are published facts, free to use; what is not always available under an
open licence is a ready-made 3D model. So the scenes are built from the numbers. Every size is a named constant
at the top of the scene's file in `web/src/micro/`, and `web/scripts/sizes.mjs` writes them all, with their
status, to [MEASUREMENTS.md](MEASUREMENTS.md). The cardiac scene is shown here as the example. "Measured" was checked against the source named when the scene was built;
"reference" is the usual value of histology texts and was not checked against a paper.

| Cardiac muscle | In the model | Published | Status |
|---|---|---|---|
| Cell length | 100-150 µm | 141-148 µm in healthy human ventricle; "120 x 20 x 10 µm" | measured ([PMC2833295](https://pmc.ncbi.nlm.nih.gov/articles/PMC2833295), [PMC4295200](https://pmc.ncbi.nlm.nih.gov/articles/PMC4295200)) |
| Cell width and thickness | 20 x 13 µm | 21 ± 2 µm wide | measured (same) |
| Sarcomere | 2.0 µm | 2.0-2.3 µm | measured ([PMC2833295](https://pmc.ncbi.nlm.nih.gov/articles/PMC2833295)) |
| Mitochondrion | 1.0 x 1.9 µm, in rows between the myofibrils, under the membrane and at the poles of the nucleus | 0.5-1 µm x 1-2 µm, in longitudinal rows | measured ([PMC4295200](https://pmc.ncbi.nlm.nih.gov/articles/PMC4295200)) |
| Mitochondria, share of cell volume | 23 % (computed from the model) | 22-37 % across species; 27.9 % in a human ventricular cell | measured ([PMC4295200](https://pmc.ncbi.nlm.nih.gov/articles/PMC4295200), Barth et al. 1992) |
| Myofibrils, share of cell volume | 48 % (computed from the model) | 48-60 % | measured ([PMC389218](https://pmc.ncbi.nlm.nih.gov/articles/PMC389218), Barth et al. 1992) |
| T tubule diameter | 0.32 µm, one set at every Z line | 317 ± 24 nm in human ventricle | measured ([PMC6251183](https://pmc.ncbi.nlm.nih.gov/articles/PMC6251183)) |
| Myofibril diameter | 1.2 µm | 1-2 µm | reference |
| Sarcoplasmic reticulum tubule | 0.05 µm | 0.02-0.06 µm | reference |
| Z line thickness | 0.12 µm | about 0.1 µm | reference |
| Nucleus | 14 x 5 µm | about 10-15 x 5 µm | reference |
| Capillary | 6 µm, eight for nine fibres | 5-8 µm, about one per muscle cell | reference |
| Gap junction plaque, desmosome | 0.6 µm, 0.36 µm | up to about 1 µm; 0.2-0.5 µm | reference |
| Purkinje fibre cell (below the bundle) | 40 µm across, 140 µm long; 14 myofibrils at its edge, glycogen round the nucleus, 44 gap-junction plaques on its end | human Purkinje cells 30-50 µm across, 120-200 µm long, myofibrils peripheral, T tubules sparse; larger, paler, fewer myofibrils, glycogen | measured ([Stuyvers 2025, Front Physiol](https://www.frontiersin.org/articles/10.3389/fphys.2025.1676701/full), Table 1; [Wikipedia, Purkinje fibers](https://en.wikipedia.org/wiki/Purkinje_fibers)); the counts are drawn |
| Purkinje conduction | about 4 m/s (stated, not drawn) | about 4 m/s; about 1-2.5 m/s in human fibres in a 2025 review | measured ([Klabunde, a003](https://cvphysiology.com/arrhythmias/a003); Stuyvers 2025, Table 2) |

Simplified, and said so in the app: the T tubules run straight; the membrane has no thickness; the sarcoplasmic
reticulum is drawn on one row of myofibrils (every myofibril has it); myofibrils are round rods and mitochondria
pills in regular rows, where the real ones are irregular; where the gap junctions and desmosomes sit on the
disc is not from data. Filaments, channels and anything else under about 0.02 µm are not drawn.

### Molecular scenes that are drawn, not structural

Most molecular scenes in this app are built from deposited coordinates (the DNA, ribosome, cell membrane, muscle
filament, immune, axoneme, kinome and pathway scenes; see [LICENSES.md](LICENSES.md)). Three are not, and say so on every
part, in their notes and in their blurb: **Hormone receptors: the main kinds** (`web/src/micro/receptors.ts`),
**Replication, transcription and splicing** (`web/src/micro/replication.ts`) and **Gene regulation: operons, enhancers,
chromatin and microRNA** (`web/src/micro/operon.ts`, whose DNA is drawn at its width but with its length compressed about thirtyfold). In all three, each protein is a simple shape
about the size of the real machine but not its shape, and each small messenger is a bead several times too large. They
were drawn because the content is needed and no structural build was possible in this pass, not because the structures
do not exist. These entries were checked against RCSB on 2026-12-19 and are CC0 like the rest of the archive, and
would serve: **7PFO** core human replisome (cryo-EM, 3.2 Å), **5FLM** transcribing mammalian RNA polymerase II (3.4 Å), **6FF4** human B-act spliceosome core (3.4 Å) and **5Z56** the same step at 5.1 Å, **4ZXB** human insulin
receptor ectodomain (X-ray, 3.3 Å), **3SN6** β2 adrenergic receptor with Gs (3.2 Å) and **1A28** the progesterone
receptor ligand-binding domain with hormone (1.8 Å). For the collecting-duct cell, **4NEF** human aquaporin-2 (2.75 Å),
**6BQN** ENaC (3.9 Å), **7UZE** human aquaporin-1 (from an erythrocyte complex) and **7WMV** human SGLT1 would serve the proximal tubule, not this cell. For gene regulation, **1LBG** the lac repressor on its operator (alpha
carbons only), **1CGP** CAP with cAMP on DNA and **1TRO** the trp repressor on its operator (titles checked on RCSB,
2026-12-19). The other new cell scenes of this round (the absorptive cell, bilirubin, the nephron cells and the steroid
pathway), and apoptosis after them, are drawn at cell scale: their carriers and molecules are patches and beads, and say so. Rebuilding these
scenes from such entries, by a script under `pipeline/molecules/` as the others were, is the clearest next improvement
to the molecular end of the ladder.

### Scenes whose motion is computed from a published model

Most microscopic motions are schematic: the order of the steps is right and the timing is not to scale. One is not.
The pacemaker cell of the SA node (`web/src/micro/sanode.ts`) carries the voltage and every current of a real
published model of the human sinus node cell, run here and sampled: Fabbri, Fantini, Wilders and Severi 2017
(*J Physiol* 595:2365), whose CellML file is in the Physiome Model Repository. How it was run is set out at the top of
that file and in [LICENSES.md](LICENSES.md): the file was read, two things that stopped a parser were repaired without
touching any equation or parameter (duplicate connections merged, the units namespace of numbers corrected), it was
exported to C, stepped forward by forward Euler at 1 µs for 46 s in each of three conditions (on its own, with 10
nmol/L acetylcholine, with 1 µmol/L isoprenaline), and the last complete cycle, maximum diastolic potential to maximum
diastolic potential, was sampled 81 times. The run reproduces the paper's own table: cycle length 813 ms against 814,
maximum diastolic potential −58.9 mV, overshoot +26.4 mV, diastolic depolarisation rate 48.0 mV/s against 48.1,
(dV/dt)max 7.5 V/s against 7.4; acetylcholine slows the rate by 20.3 % (the paper says 20.8 %) and isoprenaline raises
it by 27.2 % (27.9 %). The model's own rate, 73.8 a minute, agrees within 2 % with the 75 a minute the heartbeat
motion uses for the resting heart (OpenStax A&P 2e 19.4). No numbers in such a scene are drawn by hand, and the scene
says which are computed and which are drawn.

`npm run check:study` resolves every structure reference in `study.ts` against the manifest and fails on one that
names nothing; it also notes any clue that contains its own answer.

A see-through layer takes no part in the passes that read solid surfaces (ambient occlusion, the subsurface mask,
section caps) and casts no shadow, so the organs inside it are lit as if it were not there.

### Muscle, bone and skin: the tissue scenes between organ and cell

Five scenes fill the rungs the specialist panels found missing in the musculoskeletal system. Each follows the house
rules: every size a named constant with its source (all in [MEASUREMENTS.md](MEASUREMENTS.md)), everything chosen named
`_DRAWN`, and the scene's notes saying what is drawn.

| Scene (file) | What it shows | Motion | From sources | Drawn |
|---|---|---|---|---|
| Muscle fascicles and their sheaths (`fascicle.ts`) | three fascicles of 37 fibres in epimysium, perimysium and endomysium; a mosaic of slow and fast fibres; capillaries in the endomysium (one in each corner where three fibres meet, about two to a fibre); arteriole, venule and nerve branch in the perimysium; two motor axons with end plates | schematic: recruitment by the size principle, the small unit (slow fibres) before the large (fast); a drawn force trace | fibre 80 µm (type IIA median area 5,232 µm², Svensson et al. 2026, *Nutrients*); endomysium 0.2–1.0 µm (Purslow 2020, *Front Physiol*, CC BY); OpenStax 10.2 for the three sheaths | the sheaths' thickness (endomysium five times life), fibres to a fascicle, the share of slow fibres, the firing and the force |
| Growth plate (`growthplate.ts`) | bone of the epiphysis; resting, proliferative (stacked columns, one cell dividing), hypertrophic and calcified zones; capillary loops; osteoblasts on the primary spongiosa; osteoclasts | computed: two days of growth at 1.3 cm a year (the distal femur, Pritchett 1992), 36 µm a day; the length is shown added evenly through the proliferative and hypertrophic zones, and the plate is not shown keeping its thickness (the scene says so) | hypertrophic cell volume 5,900 µm³ (one human distal tibia, White et al. 2008); OpenStax 6.4 and 6.6 (zones, GH, sex hormones), 17.3 (IGFs); oestrogen closure (Smith et al. 1994, *N Engl J Med*); FGFR3 in achondroplasia (Kondrateva and Smirnikhina 2026); live imaging of chick growth plates (Li et al. 2015, *Nat Commun*), which tempers the textbook picture of columns built by division | the heights of the zones, the shapes of the cells |
| Bone remodelling unit (`remodel.ts`) | on a trabecula: osteocytes, osteoclast precursors, an osteoclast with its nuclei, ruffled border and sealing zone in a Howship's lacuna, reversal cells and the cement line, osteoblasts, the new packet; behind, a unit tunnelling through compact bone, cut along its length, with its cutting cone, reversal zone, closing cone and osteoid seam | schematic: one cycle at one spot, its phases in proportion to measured durations (resorption 24 days, reversal 8–9, formation 64–174, played at 90), with dots for RANKL, acid and OPG and a trace of the pit's depth (and, dashed and drawn, the shortfall after the menopause) | durations and the unit's speed, 20–40 µm a day, as gathered by Calvo-Gallego et al. 2023 (*Front Bioeng Biotechnol*); RANKL–RANK–OPG (Boyce and Xing 2008); OpenStax 6.3 and 6.6 (PTH, calcitonin); oestrogen and RANKL/OPG (Lin et al. 2026); the osteoclast's ruffled border, sealing zone, proton pump and cathepsin K (Wikipedia, last resort) | the pit's depth, the osteoid seam, the shapes; the unit in compact bone is drawn three times shorter along its length (said on the part) |
| Skeletal, cardiac and smooth muscle compared (`muscletypes.ts`) | a piece of each, opened: striations or none, nuclei at the edge or in the middle, intercalated discs, gap junctions, dense bodies | schematic, not to one time scale (said so): where the calcium comes from in each (the 20 % from outside in the heart, OpenStax 19.2), troponin C against calmodulin and MLCK, and the three contractions' lengths | the sizes of the scenes of each tissue; OpenStax 10.7, 10.8 | the gap junctions three times too large; the shortening |
| Thick skin (palm) and thin skin (`thickskin.ts`) | the five layers of thick skin with the stratum lucidum, friction ridges with a sweat pore on each crest, epidermal ridges and dermal papillae, Meissner corpuscles, Merkel cells, capillary loops; thin skin beside it at the same scale, with a hair follicle | none | stratum corneum 210 µm and viable epidermis 107 µm on the hand, ridge width 411 µm on the fingertip (Hall et al. 2026, *J Neurophysiol*, CC BY, by OCT in 27 people); OpenStax 5.1 | the thickness of the lucidum and granular layer, the ridges' relief |

Three more followed in the next round, with two corrections to the scenes above:

| Scene (file) | What it shows | Motion | From sources | Drawn |
|---|---|---|---|---|
| Intramembranous ossification (`intramembranous.ts`) | a slab of the skull vault forming: mesenchyme and its star-shaped cells, the centre of ossification, capillaries, osteoid, struts of woven bone radiating from the centre, osteoblasts lining them, osteocytes trapped in lacunae, the periosteum (fibrous and osteogenic layers), and the compact outer and inner tables | schematic, not to one time scale (said so): the four steps of OpenStax Figure 6.16 in order, from mesenchyme gathering to compact plates and red marrow, with the contrast to endochondral ossification | OpenStax 6.4 (the steps; ossification from week 6–7; osteoid calcifies within a few days; the skull and clavicles unfinished at birth); lacunae 20 × 9 µm and capillaries 8 µm as in the Bone and other scenes | the struts, osteoid seam, periosteum and plates; the cells' shapes |
| Fibrocartilage: the intervertebral disc (`fibrocartilage.ts`) | four lamellae of the annulus fibrosus, cut back in steps, their collagen bundles slanting one way then the other; fibroblast-like cells in the outer annulus and chondrocyte-like cells in lacunae in the inner, in rows between the bundles; the nucleus pulposus with its sparse cells; the top of the cartilage endplate | schematic (round 11): the disc under load, posture by posture: the pressure in the nucleus measured in one man's L4–L5 disc (lying 0.1, standing 0.5, sitting 0.46, bent forward 1.1, lifting 20 kg with a rounded back 2.3 MPa, and 0.1 rising to 0.24 MPa overnight; Wilke et al. 1999, abstract), the day's loss of stature up to almost 2 cm (Jentzsch et al. 2020); the block's squeeze (in proportion to the pressure, far more than life), the nucleus's tint and the timing drawn | 15–25 lamellae, 0.05–0.5 mm each, nucleus 40–50 % of the disc, endplate 0.62 mm (Hershkovitz et al. 2026, *Life*, CC BY); fibre angles 21–31° outer and 15–19° inner (Dittmar et al. 2016, abstract); 5,000 cells per mm³ in the nucleus, which sets how many are drawn (Conza et al. 2026, *Medicina*, CC BY); OpenStax 4.3, 7.3, 9.3; type I with type II collagen (Wikipedia, Fibrocartilage, last resort) | the outer cells' shape, the spacing of the bundles; only the top 90 µm of the endplate is drawn (said on the part); the menisci, labra and entheses are named in the notes, not drawn |
| Fracture healing (`fracture.ts`) | the shaft of a long bone broken across and cut along its length: cortex, marrow cavity, periosteum, dead bone at the ends, the fracture haematoma, granulation tissue, the internal (fibrocartilage) and external (cartilage and bone) calli, the hard callus of woven bone, and the remodelled bone | schematic, steps not to one time scale (said so): haematoma, inflammation and granulation tissue, soft callus, hard callus, remodelling, with the times in the captions and a readout | OpenStax 6.5 (haematoma by 6–8 h, calli from about 48 h, cartilage replaced over several weeks); Wikipedia, Bone healing, a last resort (inflammation peaks by 24 h and ends by 7 days, granulation tissue 7–14 days, remodelling from 3–4 weeks for up to 3–5 years) | the size of the shaft (22 mm, cortex 4 mm), the shapes of the clot and the calli |

One more followed in round 7, with a disease state on the joint and a text on rickets:

| Scene (file) | What it shows | Motion | From sources | Drawn |
|---|---|---|---|---|
| Elastic cartilage (`elastic.ts`) | a block of the cartilage of the auricle or epiglottis under its perichondrium: the matrix, a branching network of elastic fibres (drawn dark, as an elastin stain shows them), chondrocytes single near the surface and in small groups deeper in, each in its lacuna, and a capillary of the perichondrium | none | the description from OpenStax 4.3 (elastic fibres with collagen and proteoglycan; the external ear; the perichondrium); the chondrocyte (13–30 µm) and perichondrium (90–596 µm) sizes are those measured in hyaline cartilage, reused (no measurement of elastic cartilage itself was found) | the fibres' thickness (2 µm, drawn thicker than life), number and course; the block |
| Synovial joint (`joint.ts`): osteoarthritis and rheumatoid arthritis | the motion, after one bend, shows the same joint with osteoarthritis (worn, thinned cartilage with a bare patch, osteophytes, subchondral sclerosis) and then rheumatoid arthritis (thickened inflamed synovium, pannus over the cartilage, marginal erosions at the bare areas, a cloudy effusion); the captions give the distribution and the tests | schematic, not to one time scale (said so): a bend of about 2 s, then each disease as a still state | OpenStax 9.4; Chen et al. 2017 (osteophytes, subchondral thickening, fibrillation, joint space narrowing; OA in more than 25 % of adults); Guo et al. 2018 (hyperplastic synovium, pannus, bone loss, HLA-DR4, ACPA in about 67 % at over 97 % specificity, prevalence 0.5–1 %) | every shape and extent; the morning-stiffness, joint-pattern and lab contrasts (RF, ESR/CRP, joint fluid) are the usual textbook ones, not checked against an opened source |
| Growth plate (`growthplate.ts`): rickets | in words only (a fact under the scene and the hypertrophic zone's description): the uncalcified, tall, disorganised hypertrophic zone and wide plate of vitamin D deficiency in a child, against osteomalacia in an adult | none | OpenStax 6.6 (calcium is not absorbed without vitamin D) | the growth-plate picture of rickets is the textbook description, not checked against an opened source; it is not drawn |

The corrections: the growth plate is no longer offered from bones that have none (the skull vault and face, most of the
clavicle, the skull base (whose synchondroses are growth cartilages but not epiphyseal plates of a long bone), the ethmoid and the ossicles; the clavicle still offers it, for its sternal end), and the
osteoclast is one size in the Bone, Growth plate and Bone remodelling scenes (drawn 80 µm, up to 100 µm in life), from
one constant in `bone.ts`. Scrotal thermoregulation (the cremaster and dartos, the pampiniform plexus, the testes 2–4 °C
below the core, OpenStax 27.1) is told in the captions of the hot and cold states of the temperature motion.

NCBI pages showed a bot check and were not used; abstracts were read through Europe PMC, and full texts only where the
publisher serves them openly.

Round 8 added four drawn scenes, each with its quiz, and two steps to the adrenal scene's motion (above, under Immunity
in the gut):

| Scene (file) | What it shows | Motion | From sources | Drawn |
|---|---|---|---|---|
| Erectile tissue: corpus cavernosum (`cavernosum.ts`) | a section from the cavernous artery out to the surface: sinusoids lined by endothelium (smaller under the tunica, larger in the middle), trabecular smooth muscle, coiled helicine arteries opening into them, the subtunical venular plexus and an emissary vein, cavernous nerve endings with varicosities, and the tunica albuginea in its two layers (inner circular, outer longitudinal, cut end-on) | schematic, not to one time scale: flaccid (muscle contracted, sinusoids slits, venules open), NO from nerves (nNOS) and endothelium (eNOS), cGMP relaxes the muscle and the sinusoids fill, veno-occlusion (the venules flattened against the tunica, the emissary vein pinched), PDE5 and its inhibitors, detumescence; three drawn curves and the chain in words, as in the erection state on the body and the receptors scene | tunica 0.8–2.2 mm round the corpus, mostly its outer layer (Hsu et al. 1994, abstract); the layout from Boston University's anatomy page; the flaccid sinusoids "tonically constricted" (Schnabellehner et al. 2024, mouse); the chain from OpenStax 27.1 | every size but the tunica (drawn at its thinnest measured value); the sinusoids open in depth only |
| Gout and pseudogout: crystals in joint fluid (`crystals.ts`) | two drops of fluid from a flare among neutrophils: monosodium urate needles and calcium pyrophosphate rhomboids, each drawn lying left–right or up–down, and the compensator's axis | schematic: bright field, then the red compensator (urate yellow along the axis and blue across, CPP faintly the opposite), the compensator turned a quarter turn and the colours swapping, pseudogout, where urate comes from (xanthine oxidase), and the flare, tophi and drugs (NSAIDs, colchicine, steroids; allopurinol and febuxostat to a urate under 6 mg/dL) | shapes, 2–15 µm and the sign and strength of birefringence (MSD table); fluid 2,000–100,000 cells/µL, > 80 % neutrophils, urate > 6.8 mg/dL, the drugs and doses (Merck, Gout; Calcium Pyrophosphate Deposition Disease); yellow along the axis for urate (Wikipedia, Gout); neutrophil 12 µm (as the blood scene) | the crystals' widths and number; the colours are the textbook rule laid on simple shapes; that CPP is blue along the axis follows from its positive sign and was not found stated in a source opened |
| Cornea and lens (`cornea.ts`) | the whole central cornea, 556 µm: epithelium (50 µm, six cell layers), Bowman's layer (12 µm), a stroma of 24 drawn lamellae (for 200–250) with keratocytes between, Descemet's membrane (7 µm) and the endothelium (5 µm, its cells 18 µm across, worked out from 3,500 cells/mm²); beside it, the outer 150 µm of the lens: capsule (10 µm), epithelium, young fibres with nuclei and mature fibres without organelles, flattened hexagons 2 × 10 µm | schematic: the five layers, why the stroma is clear, the endothelial pump (water dots), pump failure and corneal oedema (the stroma drawn 15 % thicker and hazy), crystallins and the organelle-free fibres, cataract (the deep fibres clouding) | Sridhar 2018 (Indian J Ophthalmol, CC BY-NC-SA: every corneal thickness, the lamellae, the endothelial density and its fall of 0.6 % a year); Costello et al. 2013 (human lens fibres 2 × 10 µm, capsule 10 µm, organelle-free zone); Wikipedia, Cornea and Lens, last resort (fibril spacing under 200 nm, refractive indices, crystallins over 90 % of the lens's protein, capsule 2–28 µm) | the lamellae ten times too thick each, the keratocytes, the epithelial cell shapes, the lens epithelial cell, the amounts of swelling and clouding |
| Vaginal and cervical epithelium (`vagina.ts`) | non-keratinised stratified squamous epithelium (basal and parabasal cells; intermediate and superficial cells with glycogen; nuclei shrinking upwards), shed cells and lactobacilli in the lumen, the lamina propria with capillaries and no glands, the transformation zone with squamous metaplasia and a koilocyte, and the columnar epithelium of the endocervix | none | OpenStax 27.2 (stratified squamous on a lamina propria, Lactobacillus and a pH below 4.5, HPV and cervical cancer); Wikipedia, Vagina and Transformation zone, last resort (not keratinised; glycogen under oestrogen; pH 3.8–4.5; no glands; HPV 16 and 18 in 70 %; the transformation zone, metaplasia at puberty and pregnancy, where most cervical cancers start) | every size (none was found in the sources opened); lactobacilli about twice life size; the transformation zone drawn beside the vaginal lining though in the body it lies on the cervix. Clue cells, Gardnerella, the Schiller test and E6/E7 against p53 and Rb are usual textbook statements, not checked against an opened source |

The same round routes the cornea, lens and sclera to the cornea scene (they went to the retina), the corpora cavernosa and
spongiosum, the glans and the clitoral erectile bodies to the erectile tissue scene, the vagina, vaginal orifice and cervix
to the epithelium scene (the cervix went to the endometrium, the vagina to the generic cell), and the joint scene offers the
crystals beside it. The AV node now goes to the pacemaker cell with its conduction speed (about 0.05 m/s, held about 100 ms),
and the bundle of His, its branches and the Purkinje fibres to the cardiac cell with theirs (about 2 and 4 m/s; Klabunde, CV
Physiology; OpenStax 19.2). Two corrections: on the murmur tour and in the Murmurs state the opening snap of mitral stenosis
now falls where the left ventricle drops below the raised left atrium on the stenosis beat's own curves (worked out, not
drawn; since round 9 about 50 ms after A2, see the heartbeat section), and the rumble starts there; and the audiogram quiz stops its last ear inside the motion, not in
its rest (a quiz topic's motion may say where its last phase ends, `end`).

Round 9 added one drawn scene, three quizzes, a fluid table and some routes:

| Scene (file) | What it shows | Motion | From sources | Drawn |
|---|---|---|---|---|
| Anal canal: the pectinate line (`analcanal.ts`) | a slice along one side of the canal's wall: columnar lining with crypts above the pectinate line, the anal columns and valves, non-keratinised stratified squamous lining below it, then keratinised skin with hair; the internal (smooth) and external (skeletal) sphincters and, since round 10, the puborectalis sling cut across at the top of the canal (the anorectal angle and continence in its text and the facts); the internal and external venous plexuses (internal and external haemorrhoids) and the superior and inferior rectal veins; the two lymph drainages; visceral and somatic nerves; the arteries (superior rectal above, inferior rectal below, middle rectal to the lower rectum and upper canal) stated in the facts, not drawn; since round 11 a side view beside the slice, at half its scale (canal, rectum, the sling and a pubis marker), draws the anorectal angle | schematic (round 11): the side view's rectum turns to the measured angles at rest, squeezing and in defecation (100°, 70°, 120°; MRI of healthy women), and to a drawn 92° in dyssynergia, the sling and sphincters tinted | the canal 3.8–5 cm, anal columns and sinuses, the two sphincters, squamous mucosa meeting the skin, the colon's simple columnar lining (OpenStax 23.5); the comparison across the line: lining, arteries, veins to the portal system above, lymph to internal iliac and superficial inguinal nodes, hypogastric plexus and pudendal nerve, painless internal and painful external haemorrhoids, endoderm and ectoderm (Wikipedia, Pectinate line, last resort); the puborectalis sling from the pubis round the anorectal junction, opening the angle in defecation (Wikipedia, Puborectalis muscle); the anorectal angle, an average 92–114° at rest (range 70–140°), sharper on squeezing, wider in evacuation (videodefecography, Eur J Radiol Open 2014, PMC4750561) | every size but the canal's 40 mm; the line drawn halfway down; the systemic route of the inferior rectal vein, visceral against somatic sensation and the keratinised verge are usual textbook statements, not checked against a further source |

- **Quizzes:** "Adrenal disorders: which one is this?" on the adrenal scene (Cushing's syndrome, Addison's disease, secondary adrenal
  insufficiency and primary aldosteronism, told apart by ACTH, renin, potassium and pigmentation, with three questions on the scene's
  steps); "Vagina and cervix: lining, flora and HPV" on the vaginal scene (the squamous lining, glycogen, lactobacilli and the pH,
  bacterial vaginosis by Amsel's criteria and its treatment, from the CDC's 2021 guidelines; the transformation zone; the koilocyte,
  with E6 (with E6AP) destroying p53 and E7 freeing E2F from Rb, from Yeo-Teh, Ito and Jha 2018, Int J Mol Sci, PMC6032416; the
  endocervix); "Anal canal: above and below the pectinate line" on the new scene.
- **Joint fluid:** the crystals scene gains a last step, "Reading the fluid: five groups", and its readout a row for each: normal,
  non-inflammatory, inflammatory, septic and haemorrhagic, with appearance, white cells per µL and neutrophils from Merck's table
  "Classification of Synovial Effusions", and viscosity from Wikipedia's synovial fluid table (last resort). The two draw the
  bands differently, which the step says.
- **Trachea and iris:** the airway scene's cartilage and smooth muscle now name the trachea's 16 to 20 C-shaped hyaline rings and the
  trachealis, its only smooth muscle, across their open backs (OpenStax 22.1; Wikipedia, Trachealis muscle), with a last step on
  them; the trachea has its own route saying so, with smooth muscle and cartilage beside. The smooth muscle scene names the iris
  sphincter (parasympathetic, CN III, acetylcholine on M3) and dilator (myoepithelial; sympathetic, noradrenaline on alpha-1)
  (Wikipedia, Iris sphincter muscle and Iris dilator muscle).
- **Routes:** the anal canal goes to the new scene, then the colon crypts, with the vaginal scene (the squamous lining) and skin
  beside; the infrapatellar fat pad to fat, with fat cells and the joint beside; the soft palate and uvula to skeletal muscle,
  with their oral (squamous) and nasal (respiratory) linings beside; the tarsal plates' route names the meibomian glands, with
  the sebaceous gland of skin beside. The intermediate tendon of the digastric is now classed `tendon` (it joins two bellies;
  `pipeline/config.json` `tissue_overrides`, and the manifest edited to match), so it goes to tendon with the Golgi tendon organ
  beside. Each is pinned in `check-zoom.mjs`'s expected routes.
- **Heartbeat:** isovolumetric relaxation is now one exponential on every beat and the mitral valve opens where it meets the
  atrium (see the heartbeat section): the opening snap of mitral stenosis falls about 50 ms after A2, earlier than the normal
  opening (about 80 ms), as a raised left atrium should make it.

Round 10:

- **Heartbeat:** the right ventricle relaxes as the left does, and the tricuspid valve, the right atrium's v wave and its
  y descent follow it (see the heartbeat section; cardiopulm M9-1).
- **Female pelvis:** the lower end of the scanned vagina brought to the midline, the bulbs seated clear of it (see "The lower
  vagina brought to the midline"; mskext MX9-A).
- **Anal canal:** the puborectalis sling and the anorectal angle, the third part of continence, with a quiz item; the canal's
  arteries stated; the anus (the skin of the verge) goes to skin with the anal canal beside, and the atlas's pubo-analis
  (puborectalis) to skeletal muscle with the anal canal beside (viscell VC9-3, VC9-4).
- **Cardiac muscle:** a Purkinje fibre cell, opened, below the bundle of working cells: large and pale, a few myofibrils at its
  edge, glycogen round its nucleus, many gap junctions on its end, the fastest conduction in the heart; the Purkinje fibres'
  route says so, and its glycogen leads down to the glycogen scene.
- **Routes pinned** in `check-zoom.mjs`: the anus, the pubo-analis, the Purkinje fibres, the liver, the gallbladder and the renal pelvis.

Round 11:

- **Cardiac muscle, the Purkinje action potential:** a third line on the potential graph and its own colour on the Purkinje
  cell. Schematic, said so in the player: the O'Hara-Rudy model is of a working ventricular cell (no funny current, no
  Purkinje variant), so the line is drawn through the averages measured in human Purkinje cells at 60 a minute (Trovato et
  al. 2020, J Mol Cell Cardiol 142:24, Table 2: take-off −85 mV, amplitude 106 mV, APD10–90 33, 117, 210, 261, 294 ms, end
  of repolarization −86 mV; PMC7294239, CC BY 4.0), with the measured ~1 mV diastolic drift. Against the computed
  endocardial cell (APD90 258.5 ms) it has the lower plateau and the longer action potential the paper describes. A fourth
  graph, a Purkinje cell left alone, shows the slow phase-4 rise to the take-off of cells that fire on their own (about
  −70 mV, measured) and an escape beat every 2 s (drawn; measured cycles 1.3–3.0 s, the escape rhythm of 20–40 a minute).
  A new phase, "The Purkinje cell repolarizes last".
- **Anal canal, the anorectal angle drawn:** a side view beside the slice (canal, rectum, the puborectalis sling and a marker
  for the pubis, at half the slice's scale), built at 100°, and a schematic motion that turns the rectum to the angles measured on
  MRI in 113 healthy women (100 ± 1° at rest, 70 ± 2° squeezing, 120 ± 2° in defecation; Tirumanisetty et al. 2018,
  PMC6003834), with dyssynergic defecation drawn at 92° ("not changed or smaller", PMC4750561). The sling and sphincters
  are tinted as they contract or relax; the timing is not to scale.
- **Pelvic floor:** prolapse (cystocele, rectocele, uterine prolapse) and stress urinary incontinence (urethral support and
  hypermobility, the levator ani, the pudendal nerve stretched in childbirth, Kegel exercises): a new item in the female
  reproductive topic, a fact in the bladder scene and the levator ani's muscle card (Merck Manual Professional; OpenStax 11.4;
  Wikipedia, Pudendal nerve).
- **Joint:** the synovial fluid card gives normal fluid (clear, high viscosity, under 200 white cells/µL, under 25 %
  neutrophils), the same Merck values as the crystals scene's table.
- **Perineum:** the perineal length is compared with Lloyd et al. on their own landmarks (fourchette to anterior anal margin,
  31 mm against 31); the build log's 37 mm is on other landmarks (mskext MX9-B).
- **Fibrocartilage, the disc under load:** a schematic motion through lying, standing, sitting, bending forward, lifting and
  the night, with the intradiscal pressures measured in one healthy L4–L5 disc (Wilke et al. 1999, abstract read through
  PubMed) as a graph and readout, and the day's loss of stature (up to almost 2 cm, about 1 %; Jentzsch et al. 2020). The
  squeeze of the block (in proportion to the pressure, at most 12 %, larger than life) and the timing are drawn.

Round 12 added four drawn scenes, each with its quiz and motion, so that every structure of the atlas opens a scene of its
own tissue (before it, 15 structures fell through to the generic cell and 6 more were sent there by their own rows; after
it, none falls through, and only the lactiferous ducts, 2 entries, still go to the cell by their own row):

| Scene (file) | What it shows | Motion | From sources | Drawn |
|---|---|---|---|---|
| Serous membrane (`serosa.ts`), drawn as the pleura | both layers: flat mesothelial cells with microvilli on a basement membrane and loose connective tissue (collagen, two elastic laminae, fibroblasts, capillaries, a lymphatic opening by a stoma, extrapleural fat), and the film of fluid between; built in place and shown by the motion: an effusion, white cells and fibrin, adhesions, asbestos fibres and mesothelioma | schematic, not to one time scale (said so): the lung glides on the wall in one breath (the film shears), fluid is filtered from a capillary and drained through a stoma; then a transudate, an exudate with Light's criteria, adhesions, asbestos and mesothelioma | the 15 µm space and microvilli up to 6 µm (Wikipedia, Pulmonary pleurae, last resort); cells 15–30 µm (Shidham and Bedrossian 2021, PMC8813612); 10–20 mL of fluid under 1.5 g/dL protein, Light's criteria with 98 % / 77 %, transudate and exudate causes (Merck, Pleural Effusion); latency 30–50 years, up to 90 % pleural (Merck, Mesothelioma); stomata and adhesions (Wang et al. 2022, PMC9599397); OpenStax 4.1, 19.1, 22.2, 23.1 | the thickness of the cells, basement membrane and connective tissue; the microvilli shorter and thicker; the slide (70 µm), the effusion's width and every disease shape |
| Heart valve cusp (`valve.ts`), an aortic cusp | endothelium on both faces; the fibrosa (circumferential collagen bundles) on the aortic side, the spongiosa, the ventricularis (radial elastic fibres) on the ventricular side; interstitial cells; no vessels; built in place: calcific nodules and bone-forming interstitial cells, rheumatic thickening | schematic: one beat (shut and loaded, open with the elastic layer recoiling and blood rushing past, shut at S2), about 14 times slower than life; then calcific aortic stenosis, rheumatic heart disease and myxomatous degeneration (the spongiosa swelling) as still states | the layers, their fibres and sides, the interstitial cells and their phenotypes (Waqanivavalagi 2026, PMC13730599); the mitral order atrialis, spongiosa, fibrosa, ventricularis and no vessels (Opris et al. 2024, PMC11355775); belly 0.18–0.58 mm (Shar et al. 2025, PMC12660303); systole (S1 to S2) 315 ms and diastole 485 ms at 75 a minute, as in the heartbeat (Bombardini et al. 2008, PMC2365937); prevalences, causes and signs (Merck: Aortic Stenosis, Mitral Valve Prolapse, Rheumatic Fever, Mitral Stenosis; Abd Rani et al. 2026, PMC13513480) | the layer shares (45/30/25 %), the endothelium three times too thick, the stretch (14 %) and thinning (12 %) of the loaded cusp, every disease shape |
| Salivary gland: acini and ducts (`salivary.ts`), a mixed gland | serous acini with basal nuclei and apical zymogen granules, pale mucous acini capped by serous demilunes, myoepithelial cells, intercalated, striated (basal striations) and excretory ducts, a septum, capillaries and a beaded autonomic fibre | schematic, the steps not timed (said so): a parasympathetic signal, isotonic primary saliva, granules released, myoepithelial cells squeeze (by colour), the striated duct takes back Na+ and Cl− and adds K+ and HCO3− without water (hypotonic saliva), the sympathetic scant, thick saliva | OpenStax 4.2 and 23.3 (1–1.5 L a day, 99.4 % water, pH 6.35–6.85; the three glands; VII and IX; the dry mouth of stress); the duct cells, the myoepithelial cells, hypotonic saliva (Porcheri and Mitsiadis 2019, PMC6769486; Abd El-Aziz et al. 2026, PMC12939591); xerostomia's causes (Kim 2023, PMC10049126); the glands' shares (70/25/5 %) and the lacrimal gland's serous acini (Wikipedia, last resort) | every size in the scene (no human measurement was found), the ducts far shorter than life |
| Ependyma and choroid plexus (`ependyma.ts`) | the floor of a ventricle: columnar ependymal cells with cilia and microvilli over the brain and its astrocytes; two villi of the choroid plexus hanging from the tela choroidea: a looping fenestrated capillary in loose stroma under a cuboidal epithelium with a brush border and tight junctions | schematic, not timed (said so): plasma leaks from the fenestrated capillaries, the epithelium secretes CSF (ions, then water), its tight junctions glow as the blood–CSF barrier, the cilia sweep the fluid along (in unison, said so), then the circulation and hydrocephalus | OpenStax 12.2 and 13.3; the epithelium, its tight junctions, the fenestrated capillaries, the secretion of ions and water, 125–150 mL present, 500 mL a day (20 mL an hour), turnover 3–4 times a day, hydrocephalus and acetazolamide (Wikipedia: Choroid plexus, Cerebrospinal fluid, Ependyma; last resort) | the sizes of the cells, villi, cilia and microvilli; the fenestrations far too large |

- **Quizzes:** "Serous membranes: pleura, pericardium, peritoneum", "Heart valve cusp: its layers and their diseases",
  "Salivary glands: acini, ducts and saliva" and "Ependyma, choroid plexus and CSF", each on its scene with three questions
  on the steps of its motion.
- **Routes** (each pinned in `check-zoom.mjs`): the pleura, the pericardium and its sinuses, the omenta, mesocolon,
  meso-appendix, broad ligament, mesovarium and tunica vaginalis to the serous membrane (their old steps beside or after
  it; the suspensory ligament of the ovary still goes to its vessels, with the serosa beside); the four valves to the cusp
  (vessels and dense collagen beside); the parotid, accessory parotid, submandibular and sublingual glands, the parotid and
  submandibular ducts, the lacrimal gland, the bulbourethral and greater vestibular glands to the salivary scene; the
  ventricles, the aqueduct and the choroid plexus to the ependyma (the blood–brain barrier beside, and the barrier scene
  offers the ependyma beside in turn); the gingiva to the tooth. `check-zoom.mjs` now lets the catch-all row match nothing.

### Immunity in the gut, and hypersensitivity

Two drawn scenes added in round 6, by the same house rules:

| Scene (file) | What it shows | Motion | From sources | Drawn |
|---|---|---|---|---|
| Hypersensitivity: types I to IV (`hypersensitivity.ts`) | four stages side by side: a mast cell with IgE on its Fc receptors, an allergen cross-linking them and degranulation; a red cell with IgG and IgM, membrane attack complexes and a natural killer cell (ADCC); a small vessel with immune complexes and neutrophils; a dendritic cell, a memory TH1 cell, IFN-γ and an activated macrophage | 7 phases, schematic; readout of the onset of each type | OpenStax Microbiology 19.1 and A&P 2e 21.6: the mechanisms, the examples (anaphylaxis, transfusion reaction and haemolytic disease of the newborn, Arthus reaction, serum sickness and post-streptococcal glomerulonephritis, tuberculin test and contact dermatitis) and every time (minutes; usually within 1 h, up to 24 h; 3-10 h; 24-72 h) | the sizes of the mast cell, NK cell, macrophage and dendritic cell; every molecule (beads about a hundred times too large); the four stages set side by side |
| Peyer's patch and secretory IgA (`peyer.ts`) | the dome's follicle-associated epithelium with an M (microfold) cell and the lymphocytes in its pocket, dendritic cells, the top of a follicle and its germinal centre, the efferent lymph vessel; beside it a villus lining with IgA plasma cells, dimeric IgA with J chain, the polymeric Ig receptor, transcytotic vesicles and secretory IgA coating bacteria | 6 phases, schematic | Wikipedia (Peyer's patch, GALT, Immunoglobulin A, Polymeric immunoglobulin receptor) and OpenStax A&P 2e 21.5: M cells' folds and thin glycocalyx, about 100 patches, 3-5 g of IgA a day, J chain binding pIgR, cleavage to the secretory component, homing back through the thoracic duct | the follicle (only its top), the dome's height, the width of the lining cells, every molecule |

The M (microfold) cells here are not the Mo cells of the villus scene, which make motilin (renamed in round 5 for this
reason). The same round drew the stellate cells of the liver lobule with their processes round the sinusoid and their
vitamin A droplets, named the sodium-iodide symporter (2 Na⁺ per I⁻), its blockers perchlorate and thiocyanate,
pendrin and the thionamides in the thyroid's motion, added the jaundice of the newborn (UGT1A1 under 1 % of the adult
level, red cells of about 80 days, β-glucuronidase in a sterile gut, phototherapy at 460-490 nm, kernicterus) as the last
step of the bilirubin motion, and added a microRNA row (Drosha and DGCR8, Exportin-5, Dicer, RISC with Argonaute, a
target mRNA) to the gene regulation scene. Round 7 added to the newborn's step breastfeeding jaundice (too little milk,
first week) and breast milk jaundice (after day 5 to 7, for weeks; Wikipedia, Neonatal jaundice), and a last step,
conjugated jaundice in the newborn (biliary atresia: dark urine, pale stools, the Kasai operation best before 30 days;
Wikipedia, Biliary atresia; Merck, Biliary Atresia); a last step of the adrenal scene's motion on Cushing's syndrome
(steroid drugs, pituitary 70 % of the rest, ectopic ACTH, adrenal tumours, and the dexamethasone and ACTH tests;
Wikipedia and Merck), followed in round 8 by Addison's disease (the whole cortex greyed, ACTH high: about 90 % autoimmune,
hyponatraemia and hyperkalaemia, darkening from ACTH and its POMC siblings, primary against secondary, the 250 µg cosyntropin test
with its 18 µg/dL cut-off, the crisis and 100 mg of hydrocortisone) and Conn's syndrome (the glomerulosa lit, aldosterone
out: hypertension, hypokalaemia, metabolic alkalosis, renin low, an aldosterone to renin ratio over about 20) (Merck,
Addison Disease and Primary Aldosteronism); quizzes on the Hypersensitivity scene ("which type is this?", a topic's items may be named
something other than a structure with `itemWhat`) and on the Peyer's patch scene (a topic's motion may be a microscopic
scene's, its phases taken from the scene); and a smaller follicle (300 µm across, the section 80 µm deep, darker), a
lymph vessel running from the follicle under the lamina propria, and a view from higher, so that the opening view of
the Peyer's patch scene reads on a phone. PubMed Central and the NCBI Bookshelf showed a bot check to plain downloads and
were not used that way.

### Scenes on real data

A scene on real data reads a file of named meshes (`web/public/assets/micro-<scene>.opt.glb`, listed under `scans` in
the manifest) and gives its parts their teaching text; nothing in such a mesh is modelled by hand. The meshes are
made once, by scripts kept under `pipeline/` with notes on exactly what was done, and every source is in
[LICENSES.md](LICENSES.md). What each scene's notes must say: what the data is, of what species, what was done to it,
and what in the scene is ours (a thickening, a marker, a coloured patch).

| Scenes | Data | Made by |
|---|---|---|
| protein structure; ribosomes and translation; DNA and nucleosome; electron transport chain; cell membrane; thick and thin filaments; molecules of the synapse; molecules of immune recognition; the axoneme of cilia and the sperm tail | atomic structures from the Protein Data Bank (CC0): haemoglobin 2HHB, transthyretin 1F41, chromatosome 7K5X, respirasome 5XTH, complex II 8GS8, ATP synthase 8H9S, cytochrome c 3ZCF, Kv1.3 7SSX, sodium pump 7E20, a receptor with its G protein 9IJE, band 3 7UZ3, actin 9QEW, thick filament 8G4L, thin filament 6KN8, myosin on actin 7JH7; for the synapse the twelve entries listed in `synapsemol.json`. Human except where the scene says (complex IV is cattle; the G protein cattle and rat; the actin of the thin filament rabbit; the myosin heads on actin pig) | `pipeline/molecules/` (`protein.py`, `dna.py`, `atp.py`, `membrane.py`, `filaments.py`, `synapsemol.py`): a surface of each chain or complex from its atoms |
| the human kinome (predicted, not measured) | the kinase domains of 473 human protein kinases as AlphaFold predictions (AlphaFold DB v6, CC BY 4.0; list from UniProt, CC BY 4.0), with measured protein kinase A (PDB 1ATP) beside its prediction | `pipeline/molecules/kinome.py` |
| glycolysis and the citric acid cycle; burning fat; amino acids and the urea cycle; gluconeogenesis; glycogen; pentose phosphate pathway; fatty acid synthesis; cholesterol synthesis; amino acid synthesis; nucleotide synthesis; nucleotides | each molecule's measured coordinates from the wwPDB Chemical Component Dictionary (CC0); two base pairs cut whole from a crystal of DNA (1FQ2); a real branched piece of glycogen (3L2L); the surfaces of fatty acid synthase (2VZ8, pig) and HMG-CoA reductase (1HW9, human) | `pipeline/molecules/small.py` and one script per scene; the layout and the arrows are a diagram |
| a real cell | electron-microscope volume of a human HeLa cell with its organelles marked by trained software (OpenOrganelle `jrc_hela-2`, CC BY 4.0) | `pipeline/scans/openorganelle/` |
| cerebral cortex and glia | a column of human temporal cortex from the H01 electron-microscope reconstruction (CC BY 4.0): nine proofread neurons, eight machine-segmented glial cells, the vessels and the layer borders | `pipeline/scans/h01/` |
| real neurons | tracings of five dye-filled cells from NeuroMorpho.Org (CC BY 4.0): human pyramidal, Purkinje and retinal ganglion cells, a rat motor neuron, a mouse mitral cell | `pipeline/scans/neuromorpho/` |
| embryo from four to eight weeks | six surface models of Carnegie Collection embryos (NIH 3D, CC BY 4.0, with two cautions recorded in LICENSES.md) | `pipeline/scans/embryo/build_embryo8.py` |
| germ layers in real embryos | three mouse embryos painted tissue by tissue (eMouseAtlas, CC BY 4.0) | `pipeline/scans/embryo/build_germlayers.py` |
| placental villi, a real block | villous tissue and fetal vessels of one block of a human placenta from synchrotron micro-CT (BioImage Archive S-BIAD4303, CC0) | `pipeline/scans/placenta/build_placenta.py` |
| fetal heart and great vessels | the blood inside the heart and great vessels, with the arterial duct, from an MRI atlas of fetuses of 29 to 34 weeks (KCL, CC0) | `pipeline/scans/placenta/build_heart.py` |
| lung, a real block of alveoli | a 0.75 mm block of human lung from synchrotron tomography at 2.45 um (Human Organ Atlas, CC BY 4.0): walls, a duct, a vessel | `pipeline/scans/lung/` |
| osteocyte network | lacunae and canaliculi of sheep bone from a confocal stack of dye-filled bone (Kollmannsberger et al. 2017, CC BY 4.0) | `pipeline/scans/bone/` |
| spleen, real vessels | sinuses, capillaries with their open ends, sheaths, a follicle and its arteries, from the authors' 3D models of stained serial sections of a human spleen (Steiniger and Lobachev, Zenodo, CC BY 4.0) | `pipeline/scans/spleen/` |
| mitosis, a real cell dividing | chromatin and cell outline of one living HeLa cell at six moments of an hour, from the masks of a confocal time-lapse study (Walther et al. 2018, Image Data Resource idr0052, CC BY 4.0) | `pipeline/scans/mitosis/` |
| touch receptors, real nerve endings | a Meissner corpuscle, the endings round a hair and the axon of a Pacinian corpuscle, from proofread electron-microscope reconstructions of mouse end organs (Handler et al. 2023, OpenOrganelle, CC BY 4.0) | `pipeline/scans/touch/` |
| cochlea, whole | every inner hair cell along the spiral and the cell bodies of the spiral ganglion of one mouse cochlea, from the automatic labels of a cleared, light-sheet imaged specimen (CochleaNet, BioImage Archive S-BIAD4285, CC BY 4.0) | `pipeline/scans/cochlea/` |
| liver cells, a real block | hepatocytes with their nuclei, mitochondria and endoplasmic reticulum, sinusoids and bile canaliculi in a 72 µm block of mouse liver, from the label volumes of an electron-microscope data set (OpenOrganelle `jrc_mus-liver`, CC BY 4.0) | `pipeline/scans/liver/` |
| glomerulus, a real piece | podocytes with their foot processes round two capillaries in a 22 µm piece of a mouse glomerulus, from one threshold of an electron-microscope volume (OpenOrganelle `jrc_mus-kidney-glomerulus-2`, CC BY 4.0) | `pipeline/scans/glomerulus/` |
| white cells, three real cells | a human T lymphocyte and a human macrophage (cell lines) and a mouse killer T cell against a cancer cell, each whole, with nucleus and organelles, from the label volumes of electron-microscope data sets (OpenOrganelle, CC BY 4.0) | `pipeline/scans/whitecells/` |
| real retinal neurons | seven traced cells set in their layers: a horizontal cell, two midget bipolar cells and a midget ganglion cell of one block of macaque retina (electron microscopy), a human amacrine cell and two human ganglion cells (NeuroMorpho.Org, CC BY 4.0) | `pipeline/scans/neuromorpho/retina/` |
| bone marrow, a real block | the wide and narrow vessels of a block of human iliac crest marrow from the authors' 3D model of stained serial sections, with fat cells and bone outlined from the same sections (Steiniger et al. 2016, Zenodo, CC BY 4.0) | `pipeline/scans/marrow/` |
| testis, a real block of tubules | the coiled seminiferous tubules of a 1.3 mm block of human testis from synchrotron tomography at 2 µm, three of them followed along their length (Human Organ Atlas, CC BY 4.0) | `pipeline/scans/testis/` |
| colon wall, a real block | the crypts, mucosa, submucosa with vessels and the start of the muscle coat in a 1.2 mm block of human colon from synchrotron tomography (Human Organ Atlas, CC BY 4.0) | `pipeline/scans/colon/` |
| heart muscle cells, a real block | nine whole human ventricular muscle cells and their neighbours from proofread labels of a confocal stack (Greiner et al. 2026, Zenodo, CC BY-SA 4.0) | `pipeline/scans/heartcells/` |
| pancreas, a real block with its islets | two islets of Langerhans in the exocrine tissue of a 1 mm piece of human pancreas from synchrotron tomography (Hessel et al. 2026, BioImage Archive S-BIAD2917, CC BY 4.0) | `pipeline/scans/pancreas/` |
| kidney cortex, a real block | 31 renal corpuscles (tuft and capsule), tubule lumens and an artery in a 1.7 mm block of human kidney cortex from synchrotron tomography (Human Organ Atlas, CC BY 4.0) | `pipeline/scans/kidney/` |
| the fetus, 20 to 36 weeks | the trunk at five ages opened on its organs, the brain at three ages and one head with its face, from averaged in-utero MRI atlases (King's College London, GIN, CC0); no limbs: no open whole-body data exists | `pipeline/scans/fetus/` |
| lymph node | the lymph node of the HuBMAP Human Reference Atlas (CC BY 4.0), built by the atlas from microscopy of a cleared mouse node | `pipeline/scans/hra/` |

Where the real data lack something the exam asks about, the drawing is kept beside the real scene and each points
to the other: the textbook cell (peroxisomes, rough and smooth ER, actin) beside the real cell; the flat human germ
disc beside the cup-shaped mouse embryos; the drawn neuron, cerebellum, cord, retina and olfactory bulb
beside the traced cells. Searched for and not found under an open licence, so still drawn: most tissues at the
scale of cells (glands, gut lining, muscle, cartilage, the reproductive tissues), the fetus after eight weeks, and
meiosis. Data sets under non-commercial terms (the Allen Institute's cells, the 3D Atlas of Human Embryology, HDBR)
were left out.

## Motion

A microscopic scene can move. The app says plainly what is measured, what is predicted and what is drawn; motion is
one more kind of claim, so every motion carries one of three labels, shown in the player beside the name of the phase:

- **Recorded.** The motion itself is in the data: a time series of real shapes, shown in order.
- **Computed from measurements.** The shapes are real or built to measurements, and they move by published curves or
  speeds, each cited in a constant comment of the scene's file in the usual form (`/** what. measured: … (source; url) */`).
- **Schematic.** A diagram of a sequence. The order of events is right; the timing is not to scale.

The time scale is always stated, in a sentence the engine writes from the scene's numbers ("One action potential at the
trigger zone: 6 ms in life, shown in 18 s (slowed 3,000 times)"), followed by anything the scene has to add (a step that
is compressed, a speed that is not to scale).

**The player** appears in the sheet when a scene that moves is opened: play and pause, a scrubber, a step back and
forward between phases, the speed (1×, 0.5×, 0.25×), the label and the name of the phase, and under them the phase's
text (the teaching content), a graph if the motion has one, the time-scale sentence, a legend for the moving dots, the
list of phases to jump between, and the scene's note. It lives in the sheet and covers no more of the model than the
sheet does. Labels follow parts that move. A phase can say where to look; the view goes there when the phase begins,
until she moves the camera herself. The quiz of a scene that moves asks three of its ten questions about the phases:
"which phase is this" (the motion is stopped in the middle of one) and "what happens next".

**The engine** (`web/src/player.ts`; the types, helpers and rules are in `web/src/motionspec.ts`). Everything is a
function of one number, t, from 0 to 1 over the cycle or the sequence. Nothing is simulated and nothing is remembered
from one frame to the next, so the scrubber can go to any moment, forwards or backwards. Geometry is never rewritten,
so the cache of built scenes works as before: a whole part is moved by its mesh's own position, turn and scale, and a
piece of a part, and every deformation, is done in the vertex shader. The shader finds its vertices by two attributes
every mesh of the app already carries (the organ's hash and the middle of its box), so one set of uniforms serves the lit
material and the passes that draw everything with one material (subsurface mask, ambient occlusion, outline, shadows):
what moves, moves in all of them. Frames are drawn only while a motion plays; paused, or with the scene left, the loop
goes back to drawing on demand. If frames come slower than about 22 a second while playing, the finishing passes are
left off one step at a time (ambient occlusion, then anti-aliasing and bloom, then the subsurface pass, then the redrawing
of shadows) and return for the still picture when it is paused.

Three scenes move so far: **Neuron** (the action potential: the trace of the membrane potential in step with a coloured
band down the axon and the ions at the nodes), **Synapse** (arrival, calcium, fusion, the crossing of the cleft, the
postsynaptic potential, clearance, recycling) and **Ribosomes and translation** (one round of elongation, stepping the
real tRNAs between the sites they were found in). All three are labelled schematic, with their published numbers cited.

Four microscope motions are computed rather than drawn between landmarks (three from published models, the blood from a measured speed):
**Neuron**: the Hodgkin-Huxley equations (1952; the squid axon at 6.3 °C, said so in the scene) integrated in
`web/src/micro/hh.ts`, giving the membrane potential, gNa and gK, and, by stimulating the model again, its threshold and
its absolute and relative refractory periods; conduction at the Hursh speed. **Cardiac muscle**: the O'Hara-Rudy human
ventricular model (2011) integrated in `web/src/micro/ord.ts` for one beat at 75 a minute from its paced steady state,
endocardial and epicardial cells, with the currents and the cytosolic calcium. **Sarcomere**: the force-length relation
from the overlap of the scene's filaments (Gordon, Huxley and Julian 1966; human thin filaments 1.19 µm), traced by the
sarcomere itself, after a twitch with a measured contraction time. **Blood**: red cells in single file through a 6 µm
capillary at 1 mm/s. DNA has a drawn replication fork with a schematic motion at the measured fork speed.

### Motion: how to add it to a scene

A scene gets a `motion` on its `MicroScene`. The type (`Motion` in `web/src/motionspec.ts`, exported through `kit.ts`):

```ts
motion: {
  kind: 'recorded' | 'computed' | 'schematic',
  seconds: 0.8,          // how long one cycle (or the whole sequence) lasts in life
  shown: 4,              // how long it plays for at 1×
  loop: true,            // a cycle that repeats, or a sequence that plays once and stops
  note: 'One sentence: what moves, by what rule, from what source.',
  span: 'One heartbeat', // optional: what the stretch of time is, for the time-scale sentence
  scale: '…',            // optional: more that must be said about the time scale
  uneven: true,          // optional: the steps are not stretched alike, so no factor is printed; `scale` must then say how long each takes
  units: { per: U, origin: [0, lift, 0] },   // optional: the tracks are in the scene's own units (µm, nm); metres = units × per + origin
  phases: [{ at: 0, name: 'Atrial systole', text: 'What happens, at exam level.', look: ['Left atrium'] }, …],
  tracks: [ … ],         // or (geometry) => [ … ] where a track must be measured from the built parts
}
```

`phases` are the captions and the quiz: the first begins at 0, each lasts until the next, each needs a name and a text
of a sentence or three. `look` (part names) or `frame` (a box, two corners) moves the view when the phase begins, and
`from` (a direction) turns it to another side than the scene's own, where the action is hidden from there. Five
to eight phases suit a phone. Write the text so that it teaches the step, not so that it describes the picture.

There are five kinds of track for a scene (three more, `rigid`, `field` and `readout`, were added for the body and work in a scene too: see "Motion of the body" below). Positions and lengths are in the scene's units if `units` is given, otherwise in metres
as built. A curve is a plain array of samples, the first at t = 0 and the last at t = 1 (`sample(f, n)` makes one from a
function, `through(points)` from landmarks, `at(curve, x)` reads one); a curve of a motion that loops should end where
it began.

**keys**: a part, or a piece of one, moved, turned, resized, recoloured or hidden by keys. For things that step.

```ts
{ kind: 'keys', part: 'Vesicle fusing (exocytosis)', pivot: [150, -360, 40], keys: [
  { at: 0,    pos: [0, 16, 0], scale: [1, 1.43, 1] },          // only what a key gives is keyed
  { at: 0.34, pos: [0, 0, 0],  scale: 1, ease: 'smooth' },     // ease: how this key is arrived at (linear, smooth, in, out, step)
  { at: 0.5,  color: [1, 0.8, 0.2], tint: 1 },                 // a colour laid over the part's own, 0 to 1 (`glow` on the track makes it shine)
  { at: 0.88, show: false } ] }
```

`rot` is angles about x, y, z in radians, `quat` a computed turn; both turn about `pivot` (default: the middle of the
part). A part that is several things in one mesh (all the channels, both copies of a tRNA) can be keyed piece by piece:
`within: [corner, corner]` limits the track to the vertices inside a box. Such a piece is moved in the shader; a hidden
piece is drawn into a single point.

**deform**: a part bent out of shape in the vertex shader, driven by a sampled curve. Every point follows the same
curve in time, each a little later than the one before: at a fraction u along `axis` the value is
`amount × curve(t − delay(u))`. With no delay the whole part moves together; with a delay it is a travelling wave.

```ts
// a chamber or a vessel changing volume: radial, no delay (about: 'point' for a ball, the axis for a tube)
{ kind: 'deform', part: 'Arteriole', mode: 'radial', origin: [0, 0, 0], axis: [1, 0, 0], curve: pulse, amount: 0.12 }
// peristalsis, a pulse wave: the same, each point later along the axis (delay: a fraction of the cycle, far end against near end)
{ kind: 'deform', part: 'Oesophagus', mode: 'radial', origin: […], axis: […], length: 250, curve: squeeze, amount: -0.5, delay: 0.6 }
// an action potential's coloured band: colours over the cycle (red, green, blue, amount), drawn for each pixel
{ kind: 'deform', part: 'Axon', mode: 'colour', origin: […], axis: [0, -1, 0], length: 3190, colors: ramp(vm, stops), glow: 0.6, delay: arrivals }
// a travelling wave across a membrane: shift along `dir`; with grow: true, more the further along the axis (a shear)
{ kind: 'deform', part: 'Basilar membrane', mode: 'shift', origin: […], axis: […], length: 32, dir: [0, 1, 0], curve: wave, amount: 0.4, delay: 0.5 }
// a leaflet, a cilium, a hair bundle: bend about the hinge `dir` through `origin`; with grow: true, more toward the tip
{ kind: 'deform', part: 'Cilia', mode: 'bend', origin: […], dir: [0, 0, 1], axis: [0, 1, 0], length: 6, grow: true, curve: stroke, amount: 0.9 }
```

`delay` may be an array instead of a number: the lateness along the axis as samples, so a wave can dwell and jump (the
neuron's nodes of Ranvier). Displacement is worked out at each vertex, so a part that is to swell or bend along its
length needs vertices along its length (a cylinder of one segment will only stretch); colour is worked out at each pixel
and needs none. Normals are turned with a bend and with a keyed piece, and left as they are by `radial` and `shift`,
which reads well up to about a third of the radius. At most sixteen deform tracks, keyed pieces and fields in one motion
(`MAX_SLOTS` in `motionspec.ts`, which says what that costs in shader uniforms).

**flow**: small balls moving along paths (ions, blood cells, vesicles, molecules), one instanced mesh for the track.

```ts
// a steady stream: blood turning from blue to red along an alveolar capillary, faster in systole
{ kind: 'flow', name: 'Red cells', paths: [{ part: 'Capillary' }], count: 40, radius: 3.5, colors: [[0.3, 0.3, 0.9], [0.9, 0.1, 0.1]], laps: 2, speed: flowCurve }
// released only during one phase: each ball leaves between emit[0] and emit[1], takes `life` of the cycle to arrive, and may wait there until `hold`
{ kind: 'flow', name: 'Neurotransmitter', paths: [[pore, mid, receptor], …], count: 150, radius: 1.6, colors: [[0.15, 0.9, 0.45]], spread: 7, emit: [0.31, 0.43], life: 0.1, hold: 0.69 }
```

A path is points, or `{ part }` for the centre line of a long part (`centreLine` in `motionspec.ts`: good for a tube that
does not double back). `speed` is a relative speed over the cycle; the engine adds it up, so the place of a ball is still
a function of t alone. The balls are drawn in the lit pass only, are never tapped or labelled, and their `name` goes in
the legend: if they are drawn too large, the scene's `note` must say so.

**swap**: one of several parts drawn at a time, for a recorded time series.

```ts
{ kind: 'swap', parts: ['Metaphase (0 min)', 'Anaphase (4 min)', 'Telophase (9 min)'], at: [0, 0.3, 0.7] }   // at: optional, default evenly spaced
```

**trace**: a small graph in the player, with a dot that follows t.

```ts
{ kind: 'trace', title: 'Left ventricle', x: { label: 'Time', unit: 's', min: 0, max: 0.8 }, y: { label: 'pressure', unit: 'mmHg', min: 0, max: 130 },
  series: [{ name: 'Ventricle', color: '#e0a458', values: lvPressure }, { name: 'Aorta', color: '#7fc4ff', values: aortaPressure }],
  marks: [{ y: 80, label: 'aortic valve opens' }] }
// a loop instead of a time course: give each series `xs` as well (pressure against volume)
```

Up to four traces to a motion, one small graph each (`MAX_TRACES` in `motionspec.ts`: it was three until the heartbeat, whose Wiggers diagram is three graphs and its pressure-volume loop a fourth; nothing else changed in the engine for it). A trace's samples run evenly over the x axis, which is t. Optional:
`spans` (stretches of the y axis as labelled brackets beside the plot: the volumes of a spirogram), `times` (moments worth
a dashed line), `drawn: true` (the line is drawn as t goes, what is to come stays faint) and `height` in pixels.

**How to label.** `recorded` only if the frames themselves are data. `computed` if every shape is real or measured
and every curve and speed that drives it is cited; put each number in a named constant with a comment in the form
`/** what. measured: value, in what (authors year, journal; url) */`, as the sizes are, and name a constant that is a
drawing choice `…_DRAWN`. Anything else is `schematic`, and its `note` says what is from a source and what is drawn.
If one part of a motion is to scale and another is not, label it schematic and say which is which in `scale`. State the
scale of dots drawn too large. British spelling, plain sentences.

**How to cite a curve.** A published curve is entered as its landmarks (time and value), each from the source, and
`through` or a short function draws between them; say in the comment which points are published and that the shape
between them is drawn. Open the source: a number seen only in a search result is marked as such, as in the sizes.

**How to test.** `npm run check:study` builds every scene and checks its motion (it must name parts the scene has, carry
a kind and a note, and have phases in order from 0 with their text; curves and keys must be numbers; at most sixteen
shader tracks): it must end with 0 problems. Then look at it: `anatomy.openMicro(key)` in the console, and

```js
anatomy.motion.set(0.4)     // any moment, 0 to 1
anatomy.motion.step(2)      // the start of the third phase, and the view with it
anatomy.motion.play(); anatomy.motion.pause()
anatomy.motion.state()      // { key, t, playing, phase, kind, speed, frames }
anatomy.quiz.previewPhase('micro-<key>', 2)   // a phase as the quiz shows it, and the questions it would ask
```

Step through every phase on a phone-sized window with Labels on and off; check that nothing leaves the picture, that
each phase's text matches what is on screen, and that the scene looks as it did before at t = 0 and after Back.

**What the engine does not do.** It does not simulate: a motion that depends on what came before (a random walk, a
collision) has to be written as a function of t. A deformation is one of four simple shapes about one axis; a part
cannot follow a curved centre line, and normals are not recomputed for `radial`, `shift` or a `field`. Picking and the
labels' lines of sight use the part as built, so a tap on a piece that the shader has moved (a deform, a keyed piece, a
field, the soft tissue of a limb) lands where it was; a part moved whole (`keys` without `within`, `rigid`, the bones of
a `limbs` track) is tapped where it is. A cut (the Cut tab) does not follow a deformation. Flows are balls only. The
Movement page still poses the joints with the rig (`web/src/motion.ts`, see Movement), on the processor; a motion of
the body that moves the limbs (walking) uses the rig's way of weighing soft tissue, in the shader, with curves for the
angles. A motion of the body starts from the body at rest and puts a pose back to rest when it is taken up.

### Motion of the body: breathing

The first motion of the whole body is on the real model (the air itself: see "air in and out" below): open **Respiratory system** (`#respiratory`) or the organ
**Lungs and airway** and press play. Ribs, sternum, costal cartilages, diaphragm and lungs breathe, the skin follows (in
the study view the rib cage is drawn see-through and the pleura left out, so that the lungs themselves are seen
filling; see-through ribs are not tapped or labelled there, but they are in the quiz), and the sheet shows a row of numbered states, live numbers, a spirogram that is drawn as the breath goes, and
the captions that carry the teaching. It is labelled **Computed from measurements**, and that is all it is: the shapes
are the atlas's (and the female body's, carried from it); nothing here was recorded from a breathing person.

- **What drives it.** One curve: litres of air in the lungs over time, drawn from textbook volumes (tidal volume 0.5 L,
  inspiratory reserve 3.1 L, expiratory reserve 1.2 L, residual volume 1.2 L: OpenStax). From the volume above FRC
  come two things, each tied to a measurement at stated volumes: the turn of every rib (pump-handle and bucket-handle
  angles between FRC and total lung capacity, by computed tomography: Wilson et al. 1987) and the descent of the dome
  of the diaphragm (1.9 cm in a quiet breath, 6.6 cm from FRC to total lung capacity, by ultrasound: Boussuges et al.
  2021). Every number, with its source and what is drawn between the measured points, is a constant with a comment in
  `web/src/bodymotion/breathing.ts`.
- **What follows.** Each rib turns as a whole about an axis through its head, so it stays on its vertebra. The sternum
  rides where the true ribs carry the ends of their cartilages. Everything soft takes two displacement fields worked out
  once from the loaded body: the chest wall's motion carried into what lies against and between the ribs (cartilages,
  intercostal muscles, pleura, lung, skin), and the dome's descent carried into the lung above it and the organs under
  it. Both fall to nothing at the spine, the trachea and the main bronchi.
- **The seven states.** 01 quiet breath; 02 deep breath (to total lung capacity and out to residual volume); 03 forced
  expiration (FEV1, FVC, their ratio, with a flow-volume loop); 04 exercise; 05 obstructive pattern; 06 restrictive
  pattern; 07 ventilation and perfusion (the quiet breath again, read region by region: the gradients of ventilation and
  perfusion down the upright lung and their ratio, shunt against dead space, and the alveolar gas equation with the A-a
  difference worked out from this file's own air). The last two are the forced expiration again with other volumes and another ratio, the normal curve drawn
  grey behind them. Their volumes are examples, named `_DRAWN`; the direction of each change is from a source.
- **The numbers.** Volume above FRC, flow, alveolar and intrapleural pressure follow the curve (the two pressures between
  measured values: Lutfi 2017). Diaphragm descent and the chest's widening and deepening are this body's, by the cited
  movements. Gas pressures are steady textbook values (OpenStax): the small swing with each breath is not drawn.
- **What does not match, said in the player's note.** The atlas's lungs enclose 3.5 L. Moved by the cited excursions
  they gain about 0.5 L in the quiet breath, as the textbook says, but only about 2.1 L from FRC to total lung capacity
  where the textbook's average man gains 3.6 L. The spirogram and the numbers are the textbook's; the picture is this
  one body's. The belly wall moves out by a computed amount (see "Living motion" below). The lower edge of the lung does not slide as far into the gap between
  diaphragm and chest wall as it does in life.
- **Quiz.** Two topics in the respiratory view: "Breathing: the chest wall and a quiet breath" (which phase is this, what
  happens next, on the breathing model with its graphs) and "Breathing: volumes and patterns" (which of the six patterns
  is this, read from the model and its spirogram).
- **The air.** Every state now shows the air itself coming in and going out: see "air in and out" below.

### Motion of the body: the heartbeat

The second motion of the whole body is on the scanned heart: open **Circulatory system** (`#circulatory`) or the organ
**Heart** and press play (the first phase turns the view to the heart). The heart contracts, atria and then ventricles;
the impulse spreads over it as a colour; the valves are drawn green while they are open; and the sheet shows a Wiggers
diagram (aortic, left ventricular and left atrial pressure; left ventricular volume; the ECG; S1 and S2 marked where the
valves close), a pressure-volume loop, and live numbers. `web/src/bodymotion/heartbeat.ts`.

- **What drives it.** The left ventricle's volume over one beat, drawn between textbook landmarks: 75 a minute, atrial
  systole 100 ms beginning 25 ms into the P wave, ventricular systole (S1 to S2) 315 ms (Bombardini et al. 2008, at rest), the impulse 50 ms from the SA
  to the AV node, 100 ms in the AV node, 25 ms to the Purkinje fibres and 75 ms through the ventricular muscle (OpenStax
  A&P 2e, 19.2 to 19.4); EDV 120 mL, ESV 50 mL, LVEDP 8 to 12 mmHg (Klabunde, cvphysiology.com); 120/80 (OpenStax
  20.2); left atrial pressure inside the wedge pressure's 4 to 12 mmHg (StatPearls); PR, QRS and QT inside their normal
  limits (Utah ECG tutorial). Isovolumetric contraction is given a drawn 50 ms (the sources opened describe it without a
  number). Isovolumetric relaxation is worked out on every beat: the left ventricle's pressure falls from its value at S2 as
  one exponential, P(S2)·e^(−t/τ), with τ drawn at 37 ms (normal is under about 48 ms, zero-asymptote fit; Fukuta et al.
  2012, PMC3332169), and the mitral valve opens where that curve meets the left atrium's (Guyton and Hall, ch. 9). At rest
  that takes about 80 ms, the textbook figure; a higher atrial pressure is met sooner (mitral stenosis about 50 ms, the
  v wave of mitral regurgitation about 40 ms, heart failure about 45 ms, raised preload about 63 ms), a higher aortic
  pressure later (raised afterload about 88 ms). In exercise τ is drawn shorter in proportion to diastole. The right
  ventricle relaxes the same way (since round 10): from its own pressure at S2 (P2, drawn at the moment of A2) as the same
  exponential, the tricuspid valve opening where that curve meets the right atrium, and the right atrium's v wave peaking
  and its y descent starting there, not at the mitral opening. At rest that is about 47 ms after S2, about 32 ms before the
  mitral valve opens, because the right ventricle starts from a far lower pressure (worked out by the model: the sources
  opened, OpenStax 19.3 and Wikipedia's Cardiac cycle, describe the two AV valves opening together, and the app says so;
  a gap under 5 ms is called "about the same time"). On every state the right ventricle stays below the pulmonary artery
  after the pulmonary valve shuts and never rises above the right atrium while the tricuspid valve is open; the tricuspid
  valve is coloured open on its own timing. Every value is a constant with its source in the file; drawing choices end in `_DRAWN`.
- **How the heart moves.** One `field` for the ventricles: each has a frame from its apex to the middle of its inflow
  valve, and its cavity is measured slice by slice across that axis from the meshes themselves (the cubes inside the
  wall, septum and valves are found by counting crossings; each slice's enclosed free space gives an area and a middle).
  At the end of systole the base has come down towards the apex by the measured annular excursion (MAPSE 14.4 mm,
  TAPSE 20.7 mm, MRI: Andre et al. 2012; "the apex is relatively stationary": Wang et al. 2023), and each slice has
  lost the ejected fraction of its cavity while the wall keeps its volume (r'² = (r² − k)/s), so the wall thickens and
  the endocardium moves in further than the epicardium. Since round 14 the move is read from the cavity in slabs rather
  than single 1.5 mm slices (Gaussian weights along the axis, σ = `SLAB_SIGMA_DRAWN`, 4 mm: each slab's area the mean of
  its slices', its middle their area-weighted mean; the volumes measured are not changed): where the slices reach the
  tricuspid valve the middle of the right ventricle's crescent jumped about 20 mm within 4 mm of the axis, and a move
  turned about a middle that jumps folds space. The two ventricles' moves are blended by nearness; above the
  base the atria and the roots of the great vessels are pulled down with it, fading over 3 cm. Read between the
  lattice's points the move is a little blurred, so the build moves the meshes as the shader will, measures the cavities
  again, scales the loss across the axis to make up (twice since round 14, because the fold check below takes a little
  more off the first time; three times in round 15, four since round 16), and keeps the measured result for the note (on the male body the left ventricle then loses
  57 % at the end of a resting systole (58 % before round 15); the right ventricle loses 45 % (44.7 %; 46 % in round 15, 49 % in round 14, 44 % before
  it; normal by cardiac MRI 57 ± 8 % in men, 42 to 72 %, papillary muscles counted as cavity: Kawel-Boehm et al. 2020, table 10), and the ventricular walls' volumes change by 3.5 % or less (left
  −0.2, right −3.4, septum +2.0 %, measured on the exported meshes, the ventricles' field alone); the atria are stretched as the base pulls them
  down, as they are in life, and since round 15 their walls are drawn keeping their volume, nearly (see "The atria keep their walls' volume" below)). The right ventricle needs a large scale-up: asked the resting fraction, its crescent loses
  only about 22 % on the moved meshes (the septum moves with the left ventricle; the outflow tract and the part of the
  tricuspid ring near the sac's rims are held). A slice may lose at most `SLICE_LOSS_MAX_DRAWN` (92 %) of its area;
  where the scale-up asks more (it is bounded by `GAIN_DRAWN`, 0.7 to 3.5; 3.5, its bound, for the right ventricle here since round 16 (about 3.1 in round 15, 3.34 in round 14), about 1.6 for
  the left), the rest is taken as a larger inward move of the wall, never past the slice's middle; the base's descent is
  not enlarged (the tricuspid ring comes down 11.7 mm on average, at most 20.0 mm, against the 20.7 mm TAPSE), and
  nothing is moved further outwards (doing so carried the front of the heart up to 2 mm through the sac). Each field
  blends two chambers' moves by nearness; since round 13 the weights level off within `ATRIA_BLEND_DRAWN` (10 mm) of both
  atria and `VENT_BLEND_DRAWN` (6 mm) of both ventricles, because a blend by nearness alone switched from one chamber's move
  to the other's within one 3 mm lattice step and so folded space where the chambers lie back to back: at the atria's
  fullest the two septal walls passed through each other by about 9 mm (found by `pipeline/heart/landmarks.py`, which
  measures the map's Jacobian). **No folds (round 14).** Folds remained after that in both fields: least Jacobian −10.2
  over the tricuspid valve and −7.7 over the right ventricle's wall in exercise (the slice middle's jump above), −2.8 over
  the right atrium and −2.3 over the mitral valve where the atria's field, let go outside the heart or blended between the
  chambers, changes within a few millimetres, and −4.9, −0.56 and −0.51 over the landmarks inside the right heart. Besides
  the slabs, both fields now pass a fold check when they are built (`unfold()` in `heartbeat.ts`): every cell of the 3 mm
  lattice whose Jacobian determinant, read at its eight corners as the shader reads between the points, falls below
  `FOLD_MIN_DRAWN` (0.05) at any of six combinations of shares (the ventricles' field at the largest share any state uses,
  1.39 in exercise, alone and with the atria's field at its largest either way; half of it with the atria at their
  fullest; the atria's field alone either way) has its corners replaced by the mean of their six neighbours
  (`FOLD_STEP_DRAWN` 1), both fields alike, and the cells round them are checked again, until none is left (at most
  `FOLD_ROUNDS_DRAWN` 300 rounds, or `FOLD_STALL_DRAWN` 5 rounds without progress). On the male heart about 6,900 of
  145,600 cells are found folding or near it and smoothed, in about 26 rounds, and none is left (round 14: 10,100 in 80 rounds); points held still at the sac's rims stay still, the
  floor's hold is not put back (the pericardium check, under "The pericardium", still finds nothing crossing the sac). It adds about 1 s to the
  heartbeat's build (2.6 s against 1.5 s in a headless browser with software WebGL; once, when the circulatory view
  opens; with round 15's papillary muscles and atria 3.5 s against 2.8 s measured the same way on today's machine). Measured by `landmarks.py jacobian()`, now also over every scanned mesh of the heart and the stubs of its
  vessels, at all 1,306 moments of every state (finite differences of 0.5 mm at every vertex):

  | Least Jacobian determinant over all moments | before round 14 | round 14 |
  |---|---|---|
  | Trabeculae carneae of the right ventricle | −4.94 | 0.06 |
  | Crista supraventricularis | −0.56 | 0.12 |
  | Opening of the coronary sinus | −0.51 | 0.59 |
  | Septomarginal trabecula | 0.14 | 0.11 |
  | Trabeculae carneae of the left ventricle | 0.05 | 0.06 |
  | The other 9 landmarks | 0.28 to 0.87 | 0.38 to 0.91 |
  | Tricuspid valve | −10.15 | 0.06 |
  | Right ventricle | −7.67 | 0.05 |
  | Chordae of the tricuspid valve | −5.32 | 0.05 |
  | Coronary sinus; middle cardiac vein | −3.04; −2.29 | 0.28; 0.22 |
  | Right atrium; left atrium | −2.81; −2.18 | 0.29; 0.38 |
  | Mitral valve | −2.26 | 0.06 |
  | Pulmonary valve; right coronary artery | −1.33; −1.22 | 0.60; 0.07 |
  | Left ventricle; septum | −1.02; −0.79 | 0.08; 0.06 |
  | 8 more scanned meshes that folded (aortic valve, anterior papillary muscle of the right ventricle, left bundle branch, SA and AV nodal arteries, septal branches of the posterior interventricular artery, anterior interventricular artery, ascending aorta) | −0.76 to −0.04 | 0.05 to 0.53 |
  | All 43 scanned meshes and vessel stubs | −10.15 (20 fold) | 0.05 (none folds) |

  Round 15 (below) leaves the least value over all 43 meshes at 0.07 (the chordae of the tricuspid valve and the right
  ventricle's wall, in exercise) and over the 14 landmarks at 0.08 (the right ventricle's trabeculae); round 16 at 0.06
  (the right ventricle's wall) and 0.07 (the right ventricle's trabeculae); round 17 the same (the interatrial septum's
  own landmark at 0.17, 0.71 before: it is now drawn thinner as it is stretched).

  **The papillary muscles and chordae (round 15).** Before round 15 everything inside a slice's cavity was shrunk about
  the slice's middle by the slice's loss, the papillary muscles and chordae with the blood (they stand in the cavity,
  which counts them as space), so the left ventricle's papillary muscles kept about a fifth of their volume at the end
  of a resting systole and a twentieth in exercise. In life they are muscle and tendon, keep their volume (the papillary
  muscles shorten and thicken), and only the blood round them is ejected. Since round 15 each slab of the cavity is read
  along 64 rays from its middle (`rays` in `heartbeat.ts`): how much of each ray is blood (the measured free space less
  the papillary muscles and chordae, found on a 0.75 mm grid in the ventricle's frame), and `systole` shrinks only the
  blood along a ray, moving everything else on it keeping its area (r'² = (r² − blood lost so far)/s); a ray asked to
  lose more than its blood allows takes it from its own blood harder (up to `lossNear` 0.8 within 2 to 6 mm of them, so
  the cells beside them do not fold in exercise, and `lossFar` 0.97 farther off). Without them this is the old rule. It
  helps only partly. Measured on the exported meshes (enclosed volume over volume at rest, least over every moment of
  each state; `r15vol/py/vol.py`; † a mesh that is not closed, given as the mean Jacobian determinant over its vertices):

  | Part | rest: round 14 → round 15 | exercise | heart failure example | every state, least |
  |---|---|---|---|---|
  | Anterolateral papillary muscle (LV) | 20 % → 63 % | 6 % → 49 % | 50 % → 80 % | 6 % → 49 % |
  | Posteromedial papillary muscle (LV) | 19 % → 64 % | 6 % → 51 % | 49 % → 80 % | 6 % → 51 % |
  | Chordae of the mitral valve | 24 % → 56 % | 10 % → 42 % | 53 % → 75 % | 10 % → 42 % |
  | Anterior papillary muscle (RV) † | 20 % → 42 % | 7 % → 26 % | 49 % → 67 % | 7 % → 26 % |
  | Septal papillary muscle (RV) | 87 % → 81 % | 84 % → 72 % | 92 % → 91 % | 84 % → 72 % |
  | Chordae of the tricuspid valve | 69 % → 66 % | 58 % → 49 % | 83 % → 85 % | 58 % → 49 % |
  | Trabeculae carneae, LV (landmark) | 75 % → 68 % | 63 % → 57 % | 88 % → 83 % | 63 % → 57 % |
  | Trabeculae carneae, RV (landmark) | 74 % → 78 % | 63 % → 68 % | 87 % → 89 % | 63 % → 68 % |
  | Septomarginal trabecula (landmark) | 85 % → 83 % | 77 % → 75 % | 93 % → 92 % | 77 % → 75 % |
  | Mitral valve; tricuspid valve | 87 % → 93 %; 99 % → 92 % | 84 % → 89 %; 99 % → 89 % | 89 % → 95 %; 99 % → 95 % | 84 % → 89 %; 99 % → 89 % |
  | Walls: left ventricle; right; septum (largest) | 103 → 101; 100 → 100; 103 → 103 % | 103 → 101; 100 → 100; 103 → 103 % | | least 97; 92; 98 % |

  So the left ventricle's papillary muscles are drawn keeping about two thirds of their volume at rest and half in
  exercise, not the 90 % or more that was asked. Three things stand in the way, all found on this model. (1) The move is
  read along rays from each slab's middle, so blood can leave a ray only along it: behind a papillary muscle (they stand
  against the lateral and posterior walls) there is little blood, and a ray that keeps its papillary muscle whole keeps
  its wall where it was. Tried so (the blood within a few millimetres of them not shrunk, or the lattice fitted to them),
  they kept 85 to 99 %, but the lateral wall, sliding towards the apex along the tilted axis without coming in, passed
  through the pericardium by up to 1.5 mm, and the left ventricle lost only about 50 % at rest (about 60 % even in
  exercise); worked out at the exercise share instead, the exercise beat moved hardly further than the resting one. So
  the blood beside them is shrunk hard (`lossNear` 0.8, from 2 mm off them). (2) The field is a lattice of 3 mm, read
  between its points, so beside blood shrunk that hard their outer layers take in the blood's move. (3) The fold check
  smooths the lattice where the blood is shrunk hardest, next to them. Keeping them whole would need a move that carries
  the blood round them (across the slice, not along rays) or a finer lattice there. The right ventricle's septal
  papillary muscle and tricuspid chordae, and the left ventricle's trabeculae (which the rays count as blood: the 14
  landmarks are not among the meshes the heartbeat reads), are drawn a little smaller than in round 14.

  **The papillary muscles and chordae kept whole (round 16).** Read without a lattice, the move along the rays keeps
  the left ventricle's papillary muscles at 90 to 98 % (measured on the meshes moved by `systole` itself); read between
  the points of the 3 mm lattice it kept 63 %, and the fold check's smoothing took the rest. So the ventricles' field now
  has a second, finer lattice over a box round all the papillary muscles and chordae (`FINE_DRAWN`: its points half a
  coarse step apart, 1.5 mm, 59 × 47 × 59 of them on this heart), packed into the same 3D texture as the coarse one and
  read in its place inside that box: the shader tests the box and reads one texel either way, in the same slot, with
  the field slot's spare uniforms (no new slot, no new uniform, one texture fetch a vertex as before; the texture grows
  from 1.2 to 2.9 MB). Within 2 mm of the papillary muscles and chordae its points carry the move along the rays worked
  out at each of them, going over to the coarse lattice's by 5 mm and at the box's faces (where the two meet exactly);
  the fold check runs over it too. Then (`PAPILLARY_DRAWN`) each papillary muscle is given back the volume the field
  still takes from it, measured at the largest share any state uses (the volume its surface encloses, holes closed): a
  spread across its long axis about its middle as moved (it thickens as it shortens), whole within 1.5 mm of it and gone
  by 8 mm; each strand of chordae likewise about its own axis, gone by 4 mm; the fold check again round what moved; three
  times, aimed at 105 % (110 % for the strands) to make up for what the fold check takes back. Where the fine lattice's
  fold check still leaves a cell folding, the coarse lattice's move is put back round it (none on the exported meshes;
  1,695 of its 163,419 points in the app, whose meshes differ slightly). The blood beside them is shrunk a little less
  (`lossNear` 0.75, from 0.8: at 0.8 the blood beside them folded at the exercise share before the fold check), and the
  ventricles' scale-up is worked out four times (three before). Measured as above (`r16pap/py/vol.py`; ‡ holes closed,
  each loop of open edges fanned from its middle, `r16pap/py/cvol.py`, for the right ventricle's papillary muscles, whose
  meshes are open: round 15's † mean Jacobian put the anterior one at 42 % and 26 %):

  | Part | rest: round 15 → round 16 | exercise | heart failure example | every state, least |
  |---|---|---|---|---|
  | Anterolateral papillary muscle (LV) | 63 % → 100 % | 49 % → 100 % | 80 % → 100 % | 49 % → 99 % (largest 105 %) |
  | Posteromedial papillary muscle (LV) | 64 % → 99 % | 51 % → 96 % | 80 % → 100 % | 51 % → 96 % |
  | Chordae of the mitral valve | 56 % → 100 % | 42 % → 100 % | 75 % → 100 % | 42 % → 100 % (largest 106 %) |
  | Anterior papillary muscle (RV) ‡ | 49 % → 100 % | 34 % → 94 % | 71 % → 100 % | 34 % → 94 % |
  | Posterior papillary muscle (RV) ‡ | 100 % → 100 % (largest 121 %) | 100 % → 100 % | 100 % → 100 % | 100 % → 100 % (largest 121 → 121 %) |
  | Septal papillary muscle (RV) ‡ | 70 % → 100 % | 57 % → 100 % | 86 % → 100 % | 57 % → 100 % (largest 111 %) |
  | Chordae of the tricuspid valve | 66 % → 96 % | 49 % → 82 % | 85 % → 100 % | 49 % → 82 % |
  | Trabeculae carneae, LV (landmark) | 68 % → 64 % | 57 % → 52 % | 83 % → 80 % | 57 % → 52 % |
  | Trabeculae carneae, RV (landmark) | 78 % → 79 % | 68 % → 69 % | 89 % → 90 % | 68 % → 69 % |
  | Septomarginal trabecula (landmark) | 83 % → 89 % | 75 % → 81 % | 92 % → 96 % | 75 % → 81 % |
  | Mitral valve; tricuspid valve | 93 % → 93 %; 92 % → 94 % | 89 % → 90 %; 89 % → 92 % | 95 % → 96 %; 95 % → 95 % | 89 % → 90 %; 89 % → 92 % |
  | Walls: left ventricle; right; septum (least) | 99 → 99; 96 → 96; 100 → 100 % | 97 → 96; 92 → 92; 98 → 97 % | | 97 → 96; 92 → 92; 98 → 97 % |

  Read in the app itself (the engine's own reading of both fields at the vertices of the app's meshes, every tenth of the
  beat and its largest share), the papillary muscles keep 92 to 100 % in exercise and the tricuspid chordae 84 %. So every
  papillary muscle and the mitral chordae keep 90 % or more in every state; the tricuspid valve's chordae do at rest
  (96 %) and in heart failure but keep 82 % at the end of an exercise systole: they hang across the right ventricle's
  crescent, whose blood is shrunk hardest, and growing their strands more (a wider spread) swelled them to 150 % and
  folded the lattice. The left ventricle loses 57 % at the end of a resting systole (56.6 % on the exported meshes, as before; 56 % in the
  app, 57 before) and the right 45 % (44.8 %; 46 % before): the blood kept beside the papillary muscles and chordae is not ejected, and the right
  ventricle's scale-up is at its bound (`GAIN_DRAWN`). The pericardium check still finds none of the 43 structures
  crossing the sac (closest 0.06 mm inside, the left ventricle; 0.2 before), and the landmark check (below) is as before
  (the interatrial septum 0.89 mm past the left atrium's lining, 0.86 before: a misreading of the check, found in round 17;
  see "The interatrial septum keeps its volume" below). The left ventricle's trabeculae (a
  landmark, which the heartbeat does not read) lose a little more (52 % at worst, 57 before). Working the heartbeat out
  takes longer: about 8 s in node for `pipeline/heart/fields.ts` (4 s before), and 7.0 s against 5.0 s in a headless
  browser drawing in software.

  **The atria keep their walls' volume (round 15).** The atria's field drew each atrium larger and smaller about its
  middle, wall and all, and the ventricles' field, pulling the atria down above the base, stretched them along the axis
  without thinning them: at the end of a resting systole the left atrium's wall held 127 % of its volume and the right
  atrium's pectinate muscles 242 %. Now (`atriumShape`, `atriumMove`) only each atrium's cavity is drawn larger and
  smaller about its middle; what lies beyond it moves keeping its volume, direction by direction (r'³ = r³ + R³((1 − a)³ − 1),
  R the distance from the middle to the nearest point of the atrium's wall that way, read in 24 × 48 directions), exact
  at `ATRIUM_DRAWN.at` (0.6) of the largest share the atria are drawn larger by and nearly so at the others; and above
  the base the ventricles' field makes up its lengthening across the axis, as it makes up the shortening below it.
  Where the two atria lie back to back (within 8 to 20 mm of both, `SEPTUM_DRAWN`) the old move is kept: drawn keeping
  volume there, the two moves met head-on and pushed the interatrial septum's landmark up to 2.8 mm through the right
  atrium's lining. Measured as above (largest over every state, round 14 → round 15): left atrial wall 133 → 113 %;
  right atrium's pectinate muscles 262 → 104 %; crista terminalis 209 → 131 %; left auricle's pectinate muscles (least)
  64 → 100 % (largest 128 %); SA node 197 → 108 %; but the septum's landmarks still swell (interatrial septum
  174 → 144 %, limbus 200 → 156 %, fossa ovalis 143 → 137 %), against the ±10 % asked. The landmark check (below)
  finds 6 of the interatrial septum's 2,974 vertices up to 0.86 mm past the left atrium's lining at some moment (none
  before round 15); the crista supraventricularis now goes 0.04 mm past its wall (0.93 before) and the left auricle's
  pectinate muscles 0.00 mm (0.09). Round 16 tried drawing the septum thinner across as it is stretched (each point
  moved towards the middle of the wall, along the line between the atria's middles, by a share of its distance from
  it): at 1.2 times that distance per unit share the landmarks kept 104 to 108 % at the atria's fullest, but the
  interatrial septum's landmark then went 2.9 mm through the right atrium's lining and the limbus 3.0 mm through the
  left's; with the middle of the wall found from the distances to the two atria instead, 114 to 131 % and 2.8 mm. Neither
  was kept: the septum's landmarks still swell as above.

  **The interatrial septum keeps its volume (round 17).** The move drawn there (both atria about their middles together)
  is far from even: at the atria's fullest a small piece of the septum's landmark changes its volume by −24 % to +134 %
  (the local Jacobian determinant, 5th to 95th percentile over its vertices). So a single
  rule for thinning it (round 16's) could not fit it, and a plane through the septum's middle put points that lie far
  from that plane far out of place. Now (`SEPTUM_FINE_DRAWN`, `septum()` in `heartbeat.ts`) the atria's field has a
  finer lattice over the septum too (1.5 mm, 49 × 71 × 51 points here, packed into its texture as the ventricles' is:
  the same slot, its spare uniforms, no new uniform; that texture grows from 1.2 to 3.1 MB), whose points are drawn
  across the septum towards its own middle surface: where a point is as far from the left atrium's lining as from the
  right's, each lining found on the meshes (the vertices of each atrium's wall whose normals, as the meshes are wound,
  point into its own cavity), the distances along the nearest lining vertex's normal. The middle surface moves as before;
  each point's distance from it is made smaller, everywhere by as much as brings the volume of the space round it back
  to 97.5 % of what it was at three quarters of the atria's largest share (the change across worked out by turns from
  the lattice's own Jacobian determinant, d + t·n·adj(J)·n = aim, and smoothed). So both linings and what lies between
  them move together. It is whole between the linings and 2 mm beyond them (the limbus stands proud of the right
  atrium's lining), fades out 2 to 8 mm into each cavity, where the septum is thicker than 12 to 20 mm (its rim) and as
  the two linings stop facing each other; within 1 mm of a lining the distance from the middle changes more slowly, so
  the tissue against a lining moves nearly with it. The fold check runs over the finer lattice (7 cells; where it leaves
  one folding, the coarse lattice's move is put back round it: 216 of its points on the exported meshes, none in the
  app). Measured on the exported meshes as above (`r16pap/py/vol.py`, largest over every moment of each state; ‡ the walls'
  septal parts: the mean Jacobian determinant over each atrium's vertices within 6 mm of the other atrium):

  | Part | rest: round 16 → round 17 | exercise | heart failure example | read in the app, rest; exercise |
  |---|---|---|---|---|
  | Interatrial septum (landmark) | 144 % → 104 % | 142 % → 98 to 105 % | 143 % → 104 % | 143 → 104 %; 142 → 104 % |
  | Limbus of the fossa ovalis (landmark) | 156 % → 115 % | 155 % → 115 % | 154 % → 115 % | 155 → 113 %; 152 → 112 % |
  | Fossa ovalis (landmark) | 134 % → 109 % | 132 % → 107 % | 137 % → 111 % | 134 → 109 %; 131 → 107 % |
  | Left atrium's wall; right atrium's (open mesh) | 110 → 107 %; 107 → 104 % | 113 → 110 %; 109 → 107 % | 106 → 102 %; 103 → 101 % | 110 → 107 %; 113 → 109 % (left) |
  | The walls' septal parts ‡, left; right (every state) | 122 → 110 %; 144 → 116 % | | | |
  | Opening; valve of the coronary sinus (landmarks) | 145 → 130 %; 85 → 98 % (least) | 156 → 140 %; 92 → 99 % | 129 → 115 %; 78 → 90 % | |
  | Least Jacobian over the septum's landmark; fossa; limbus | 0.71; 0.83; 0.74 → 0.17; 0.67; 0.51 | | | |

  The coronary sinus itself (an open mesh, read by its signed volume) goes 126 → 130 % at rest; the AV node's largest
  153 → 143 % at rest (166 → 156 % in exercise). The landmark check (below, "The chambers' inner landmarks") found that the septal landmarks it reported past
  an atrial lining were past faces that are not lining at all: the outer face of each atrium's septal wall sees the other
  atrium's wall 4 to 15 mm away across the gap between them, more than `INNER_MIN_DRAWN` (4 mm), so it was counted as
  lining, and the interatrial septum's landmark, which spans that gap, lay "past" it from the start, unseen only while it
  was more than the check's 3 mm from it (the ray from such a face along its normal meets the other atrium's wall first;
  the face's normal points away from its own atrium). Round 15's 0.89 mm was such a reading, and drawing the septum
  thinner brings the landmarks within 3 mm of those faces: round 16's 2.9 mm and 3.0 mm were too, and the same check
  reads 2.9 mm (the septum's landmark, 316 vertices) and 3.0 mm (the limbus, 163) here. `landmarks.py` now leaves those
  faces out of an atrium's lining (`lining_faces`, `SEPT_GAP_DRAWN`: faces that meet the other atrium's wall first within
  15 mm, or face away from their own atrium's middle). So corrected, the check finds none of the three past either lining
  at any moment, before (−0.08, −0.03, −5.33 mm) or after round 17 (−0.03, −0.00, −1.89 mm: the fossa ovalis, which lies
  0.2 to 1.3 mm behind the left atrium's lining, comes to within 0.01 mm of it in exercise). Tested also without choosing faces at all, against the left atrium's wall
  as a closed mesh (in or out of it as moved, at every 16th moment of every state and those that reach furthest): of the
  2,019 vertices of the septum's landmark within 3 mm of that wall 11 change side at some moment (5 before), all across
  faces that are not its lining (the outer face of its septal wall, which the landmark straddles), by 0.13 mm at most
  (0.12 before); none of the fossa's 862 or the limbus's 30 changes side. The other eleven
  landmarks read as before (the membranous septum, against the corrected right atrial lining, 0.65 mm behind it at worst, 0.24 by
  the old reading). The least Jacobian over all 43 meshes and the 14 landmarks is 0.06 and 0.07 as in round 16;
  the pericardium check still finds none of the 43 crossing the sac (closest 0.06 mm inside, the left ventricle); the left
  ventricle loses 56.6 % as before (the right 44.7 %: see the chordae below). Working the heartbeat out takes 8.7 s against 7.5 s in node (`fields.ts`, three runs each, the two
  fields together); in a headless browser drawing in software 8.8 s against 7.1 s, one run each.

  **The tricuspid chordae (round 17).** Of the tricuspid valve's 172 strands of chordae some lost four fifths of their
  volume at the end of an exercise systole even after the spread of round 16, which is bounded (a strand found keeping
  less than 30 % is given back only that much in a round) and aimed at 110 %; across the right ventricle's crescent the
  fold check took most of it back. Their spread (`STRAND_RV_DRAWN`, `STRAND_RV_AIM_DRAWN`) now reaches 4.2 mm (4 mm), aims
  at 120 % and is bounded at 20 %; the mitral chordae's is unchanged. On the exported meshes they keep 100 to 108 % at
  rest (96 to 104 % before), 92 to 108 % in exercise (82 %) and 100 to 108 % in the heart failure example (100 to 104 %);
  read in the app (whose meshes differ a little, and whose fine lattice puts the coarse move back at 1,695 points), 100
  to 106 % at rest and 88 to 106 % in exercise (84 %). Wider or aimed higher, the spread swelled the mitral chordae to 112 to
  119 % through the fold check or cost the right ventricle more of its ejection: this setting costs 0.16 points of it
  (44.68 % against 44.84 %); the papillary muscles keep what they kept in round 16 (94 % or more).

The same field twists the ventricles (see "Living motion" below). A second `field` moves the atria through the measured phases of the left atrium (see below). The curve of the
  ventricles' field is the share of the end-diastolic volume ejected, over the resting fraction, so the picture moves
  further in exercise and less in heart failure.
- **Held by the pericardium.** The fibrous pericardium is fused to the central tendon of the diaphragm and to the great
  vessels, and does not move with the beat (StatPearls, Anatomy, Thorax, Pericardium). So both fields are worked out
  against the modelled sac (see "The pericardium" under "The heart"), read from the loaded `Pericardium` mesh: its floor
  (its lowest point over each column of the lattice) and its rims (where it is open round a vessel). No point of either
  field is moved below the floor, less 1.5 mm, at the largest share any state applies it with (exercise for the
  ventricles; the atria at their fullest and emptiest); the downward part of the move is taken away smoothly as a point
  nears the floor and the slide along it is kept, following the floor's slope where it lies within 6 mm of it, so the
  inferior wall slides on the diaphragm and the apex hardly moves, as in life; the two fields are at their largest
  together (the base down, the atria full) and share the height. Within 8 mm of a rim nothing moves, rising to the
  whole move 30 mm away. And within 10 mm of the pulmonary valve the right ventricle's move is drawn at half, rising to
  the whole of it by 30 mm: in the right ventricle's frame (apex to tricuspid valve) the outflow tract would otherwise
  come down as far as the tricuspid ring and leave its walls behind (drawn). All these distances are drawn
  (`PIN_NEAR_DRAWN`, `PIN_FAR_DRAWN`, `FLOOR_MARGIN_DRAWN`, `OUTFLOW_DRAWN`). When the sac is not loaded the fields are not
  held (and the beat is built again when it loads, since `Pericardium` is in what the heartbeat waits for).
- **The impulse and the valves.** `deform` tracks in colour mode: the SA node flashes; a front crosses both atria from
  it, at the speed that brings it to the AV node in 50 ms; the AV node glows for its delay; then the bundle of His, the
  bundle branches (from His to the apex), the Purkinje fibres, and the ventricles during the QRS as a front spreading
  outwards from the left side of the middle of the septum (where activation begins: Durrer et al. 1970), so the walls
  beside the septum go first, the apex and free walls next and the base (posterobasal) last, staying faintly tinted while depolarised and fading at the T wave. Each scanned valve is one mesh (ring and cusps
  together), so the leaflets cannot be moved: a valve is drawn green while open. Sixteen shader slots exactly: two
  fields, four chambers, four valves, six parts of the conducting system (the septum is its own mesh and is not
  coloured: no slot is left; the front in the two ventricles starts at its left face).
- **The states.** 01 at rest (75 a minute); 02 exercise (150 a minute and a stroke volume of 130 mL, OpenStax;
  systole and diastole share the beat as measured at peak exercise by Bombardini et al. 2008, so diastole shortens far
  more than systole; EDV, blood pressure and PR drawn); 03 aortic stenosis and 04 heart failure with reduced ejection
  fraction, both labelled **schematic**: examples whose thresholds are StatPearls' (severe stenosis a mean gradient of
  40 mmHg or more; HFrEF an ejection fraction of 40 % or less) and whose numbers are drawn, with the resting curves grey
  behind them, an ejection murmur and S4, or S3, marked; 05 raised preload and 06 raised afterload (below); 07 phase by
  phase, the resting beat with its five phases
  (atrial systole, isovolumetric contraction, ejection, isovolumetric relaxation, filling) stretched to 4 s each;
  08 right heart and JVP, the resting beat's right side: right ventricle 25/4, pulmonary artery 25/9 (mean 15) and the
  right atrium's mean of 3 mmHg (Merck's table of normal pressures, after Fowler 1980), the central venous pressure
  with its a, c, x, v and y named where they fall (LITFL; Stanford Medicine 25 for their timing and the bedside signs; the
  v wave and the y descent at the tricuspid valve's own opening, worked out as above),
  and the pulmonary vascular resistance computed from the curves; the wave heights are drawn. The right atrial mean is
  `RAP_REST_MMHG` in circulation.ts, which pressure.ts also uses for TPR = (MAP − RAP) / CO; 09 S2 splitting and
  10 murmurs (below); 11 and 12 blood round the body.
- **Preload, afterload and contractility on the loop.** The loop at rest, in exercise, in heart failure and in the two
  new states carries its ESPVR (a dashed line of slope 2.2 mmHg/mL, the end-systolic elastance measured by cardiac MRI in
  20 healthy volunteers: Zhankorazova et al. 2026, Sci Rep, PMC12932827; drawn through the resting loop's end-systolic
  corner, which puts its volume intercept V0 at about 4 mL) and its EDPVR (an exponential drawn through the resting
  loop's lowest diastolic pressure at its end-systolic volume and its end-diastolic point; its shape is drawn). In
  exercise and failure the state's own line from V0 through its end-systolic corner is drawn beside the resting one
  (about 5.0 and 0.65 mmHg/mL: contractility up and down). **05 raised preload**: the end-diastolic volume 30 mL higher
  (150 mL), its end-diastolic pressure read off the EDPVR (16.8 mmHg), aortic pressure, rate and contractility held, so
  the ventricle ejects to the same end-systolic volume and the stroke volume rises from 70 to 100 mL (Klabunde,
  cvphysiology.com cf025, the independent effect: the Frank–Starling mechanism); the left atrial pressures are drawn
  raised as much as the end-diastolic pressure. **06 raised afterload**: aortic pressure drawn at 150/100, filling and
  contractility held; the end-systolic volume is worked out where the ESPVR meets the new end-systolic pressure
  (128 mmHg: 62 mL), so the stroke volume falls to 58 mL and the ejection fraction to 48 %. Both are labelled
  **schematic**; the phases say what changes in the body afterwards (Klabunde cf007, cf008), and Laplace's wall stress.
- **Heart sounds.** **09 S2 splitting**: a drawn phonocardiogram (each row on its own labelled baseline, breathing out
  and breathing in) for normal physiological splitting, the wide split of right bundle branch block, the wide fixed
  split of an atrial septal defect and the paradoxical split of left bundle branch block (the patterns from Merck
  Manual Professional, Cardiac Auscultation, and StatPearls, Physiology, Heart Sounds; the A2–P2 intervals are drawn).
  **10 murmurs**: the same for the midsystolic crescendo–decrescendo of aortic stenosis (with a soft A2 and an S4), the
  holosystolic murmur of mitral regurgitation, the early diastolic decrescendo of aortic regurgitation, and the opening
  snap and mid-diastolic rumble with presystolic accentuation of mitral stenosis (loud S1), each placed where it falls
  in the resting beat (the snap, and the start of the rumble, where the left ventricle falls below the raised left
  atrium on the mitral-stenosis beat's own curves, worked out: about 50 ms after A2, against about 80 ms for the normal
  valve's opening, because the relaxing ventricle meets the raised atrium sooner) (StatPearls chapters on mitral regurgitation, aortic regurgitation and mitral stenosis; Merck); and
  a pressure graph with a large left atrial v wave of mitral regurgitation and the wide pulse pressure of aortic
  regurgitation (both drawn). The sounds are drawn, not recorded: bursts and bands of noise, their cycles at about the pitch of
  real heart sounds (some 30 to 250 Hz), played ten times slower with the beat, their loudness drawn. In both states the heart beats as at rest. A trace's
  `series` may now be `still` (a fixed dashed line with no moving dot: the ESPVR, the EDPVR).
- **What does not match, said in the player's note.** The scanned left ventricle holds about 79 mL by these slices,
  against the textbook's 120 mL: the picture ejects the textbook's fraction of its own volume, and the curves and numbers
  are the textbook's. The moment the heart was fixed in is unknown; it is taken as the end of filling. The right
  ventricle is asked the left's ejection fraction but, on the moved meshes, loses 45 % of its scanned cavity at the end of a resting systole (the left 57 %); its own volumes and curves are not modelled. The leaflets of the valves, the thickening of
  hypertrophy and the dilation of failure are not drawn (the last two are in the numbers and the loop only). The pericardium (see "The pericardium" under "The heart") stays still while the heart beats inside it. The colour
  fades at the T wave in the order of activation, which is not the order of repolarisation.
- **Quiz.** "Heartbeat: the cardiac cycle" in the circulatory view asks which of the five phases is on screen and what
  happens next, on the phase-by-phase state. Round 6 added four topics asked on the model, and a topic type that
  shows several cases one after another so that the quiz can ask "which one is this": three hidden states (not offered
  as chips), **Five loops** (rest, raised preload, raised afterload, raised contractility alone at the exercise state's
  ESPVR slope of 5.0 mmHg/mL, and heart failure), **Four splits** and **Five beats to listen to** (normal and the four
  murmurs, beside a normal row, with the left ventricular, aortic and left atrial pressures of each: round 7 gave each
  case its own beat, so that the gradient behind each murmur shows: aortic stenosis is the "Aortic stenosis" state's
  beat (a small, late aortic peak under a ventricle some 70 mmHg higher), mitral regurgitation its 35 mmHg v wave,
  aortic regurgitation its aortic pressure of 150/50 (a pulse pressure of 100 mmHg), and mitral stenosis an atrium lifted 15 mmHg (a mean of about 23)
  over a ventricle of normal filling pressure, the beat model holding the ventricle up to 12 mmHg below the atrium
  while the valve is open (a new `mitral` parameter; a normal valve holds 1 mmHg). Four numbers, worked out from each
  beat's curves, name the gradients: the ventricle's peak over the aorta in systole (3 normally, 71 in AS), the
  atrium's mean over the ventricle in diastole (about 1 normally, 11 in MS), the highest atrial pressure and the aortic
  pulse pressure (drawn values: Merck, Mitral Stenosis, for the direction and the bedside thresholds). The heart beats as at rest, once a case; only
  the graphs and the numbers change, and only the case playing is drawn (a trace series may now carry `during`, the
  stretch of the cycle it is drawn in). Contractility raised alone is worked out like afterload: the end-systolic volume
  is where the steeper line meets the resting end-systolic pressure (24 mL: a stroke volume of 96 mL, an ejection
  fraction of 80 %); it is labelled schematic. The topics: "Preload, afterload and contractility: the PV loop", "Heart
  sounds: the splitting of S2", "Heart murmurs and the bedside manoeuvres" (circulatory view), and "Red cells: sickle cell
  disease and anaemia" (asked on the Blood scene) and "Surfactant, compliance and NRDS" (respiratory view, on the Alveoli
  scene). A study topic may now name parts of a microscopic scene (`µ:scene:part`); `check-study` checks them against
  the scene's parts. The murmurs state's numbers are now the bedside manoeuvres, as Merck's table "Maneuvers That Aid in
  Diagnosis of Murmurs" gives them (Valsalva, its release, squatting, handgrip: which murmurs grow louder or softer; HOCM
  and mitral valve prolapse named, not drawn); read, not computed.
- **Blood round the body.** Two more states, 11 and 12: see "blood round the body" below.

- **Anaemia on the oxygen curve, and the thrombin feedback (round 6).** The haemoglobin scene's motion (micro/protein.ts)
  has a seventh phase, "Anaemia: less oxygen, the same saturation", and a second graph, oxygen content against PO₂,
  computed as 1.31 × Hb × saturation + 0.003 × PO₂ (the figures OpenAnesthesia puts in the content equation) for
  haemoglobin of 15 and 8 g/dL (drawn examples) and for the anaemic blood with 2,3-BPG raised by half (the rise reported
  in the anaemia of renal failure, Jaafar et al. 2025, Br J Nutr), its P50 worked out by Dash's equation already in the
  scene (28.5 mmHg). Arterial content falls from 19.4 to 10.5 mL/dL at an unchanged saturation of 97 %; the oxygen given
  up between 100 and 40 mmHg is 4.6, 2.5 and, with the BPG, 2.8 mL/dL. Oski et al. (1970) measured a steeper relation
  of P50 to 2,3-BPG (1 mmHg per 0.43 mmol/L), which would put P50 at 32.2: the readout shows both, because the size of
  the shift is uncertain and its direction is not. The Blood scene's sickle-cell and anaemia phases now lead down to the
  haemoglobin scene (`deeper: 'µ:protein'`), and the haemoglobin scene offers the Blood scene beside it. In the
  haemostasis scene, the cascade's phase now shows thrombin's positive feedback: pink dots (drawn) go from the
  tissue-factor side of the tear back onto the plug and the platelets coming in, and the plug's platelets glow pink as
  they arrive (Palta et al. 2014: thrombin activates V, VIII and platelets in the amplification phase; thrombin's activation of
  XI, which the caption also names, is from Gailani and Broze 1991, Science 253:909). The chamber landmarks (fossa ovalis, crista terminalis, pectinate
  muscles, moderator band and the rest) are modelled since round 13: see "The chambers' inner landmarks" under "The heart".

### Motion of the body: living motion (heartbeat, breathing, blood)

A pilot to make the three motions seen most often move and look like living tissue, each number still sourced
(`heartbeat.ts`, `breathing.ts`, `circulation.ts`, `airflow.ts`, `stream.ts`, `wetlook.ts`).

- **The ventricles twist.** The ventricles' field now also turns each slice of the left ventricle about the middle of
  its cavity: seen from the apex, the apex counterclockwise and the base clockwise, in proportion to height between them,
  by the peak rotations measured with tagged MRI in young adults (apex 8.3° at the endocardium and 5.5° at the
  epicardium, base −5.2° and −4.2°: the paper's peak twist 12.1° and 10.4°, while adding the two peaks, as drawn here, gives 13.5° and 9.7°; Tavakoli and Sahba 2014, Cardiovasc Diagn Ther; a 3D
  speckle-tracking study gives a twist of 11.7°: Nemes et al. 2021). Between the two layers the turn is drawn in
  proportion to the distance across the wall (the wall taken as 0.8 of the cavity's radius, drawn). It costs no slot: it
  is in the same lattice, so it follows the same curve as the volume; in life the untwisting runs a little ahead of the
  filling, beginning in isovolumetric relaxation.
- **The atria fill and empty out of phase.** The atria's field follows the left atrium's measured phases (cardiac MRI of
  healthy men, Maceira et al. 2016: total emptying fraction 58 %, passive 33 %, active 37 % of what is left; the right
  atrium's 54 %, 34 % and 30 %, drawn with the left's): largest at the end of ventricular systole (reservoir), emptying
  with the ventricle's rapid filling (conduit), steady in diastasis, and smallest after atrial systole (booster). The
  shape is taken as the end of filling, so its smallest. The left atrium's cavity is measured slice by slice (its wall,
  the mitral valve and the four pulmonary veins close the slices), as built and as the ventricles' field leaves it: the
  descent of the base alone fills it by a measured share, and the atria's own field adds what is missing. The old
  drawn 8 % is gone.
- **Diastolic blush.** Where the impulse's colour is not shown the ventricles are tinted a little darker red from the
  closing of the aortic valve to the next contraction, when the left coronary arteries fill (the muscle compresses its
  intramural vessels in systole: StatPearls, seen in a search result). Only the direction is sourced.
- **Blood in the heart.** States 01, 02 and 04 now carry the blood of "Around the body", kept within 8.5 cm (drawn) of the
  heart's middle and drawn denser and smaller: from the venae cavae and the pulmonary veins through the atria, the AV
  valves with the ventricle's filling (rapid filling, diastasis, atrial kick), the ventricles, and out of the aorta and
  the pulmonary trunk only while the semilunar valves are open (standing still in the isovolumetric phases). Speeds are
  circulation.ts's: flow over each vessel's measured section. Not in aortic stenosis (its jet through a narrowed valve
  would need the valve's area, not drawn) or the phase-by-phase state.
- **Red cells, not dots.** A `stream` track may set `cells: true`: each dot is a little larger or smaller (0.72 to 1.28)
  and lighter or darker (0.8 to 1.2) than the next, a fixed scatter, and shaded as a disc that is darker at its plump
  rim and paler in the middle (the central pallor of a biconcave red cell: OpenStax A&P 2e, 18.3). Blood is bright red
  when oxygen-rich and dark red when oxygen-poor (given a little blue, drawn, to show against the heart).
- **The belly wall.** The dome's field now also pushes the front of the belly forwards: what lies under the dome is taken
  as incompressible, so the volume the dome sweeps down (the lungs' gain from the dome, measured on this body) comes out
  at the belly wall, spread over its front between the xiphoid and the pubic symphysis by a drawn profile (in life the lower ribs and the flanks take part of it, so the front moves less than drawn here). The player's
  note gives the result for this body (millimetres at the most, in the quiet and the deep breath), and the share of the
  lungs' gain that comes from the dome, at their bases.
- **Air speed follows the total cross-section.** Along the airway each dot's place is laid out by volume, not length: each stretch's
  length times the total cross-section of all the airways of that generation, from Weibel's symmetric model (Weibel 1963, as
  tabulated in Zarei et al. 2013, J Non-Equilib Thermodyn 38:119: 2.54 cm² at the trachea, 1.97 cm² at generation 3; the
  main and lobar bronchi interpolated between, drawn). So the air goes as fast as the flow over that section, and, as in
  life, hardly slows down to the segmental bronchi; it slows sharply only in the small airways, which are not drawn. An
  earlier build used this body's mesh radii times the branch count (1, 2, 5, 18), which wrongly showed the air slowing
  several-fold by the segmental bronchi, because the meshes' small bronchi are narrow. The nose, pharynx and larynx are given
  the trachea's section (drawn).
- **A wet surface.** While the heart beats (or the lungs breathe) its tissue class is drawn wet (`Motion.wet`,
  `wetlook.ts`): a full, smooth clear coat (dim head-on, bright at grazing angles), a slightly smoother base and a
  little more light under the surface, standing for the serous film over the epicardium and the visceral pleura. Only
  numbers on the existing materials change (no shader is compiled again, no slot is used); they are put back when the
  motion is let go. The skin and glass skin are never touched. All drawn.
- **Still schematic.** The valves' leaflets (one scanned mesh each, ring and cusps) do not move: drawn green while open.
  The twist follows the volume's timing. The right ventricle and right atrium take the left's fractions. The blood dots
  are streams, far larger than cells. The tissue does not move with the blood dots (they ride fixed centre lines).

### Motion of the body: walking

The third motion of the whole body is a walk, in three dimensions: open **Muscular system** (`#muscular`) or **Skeletal system**
(`#skeletal`), or the organ **Knee joint**, and press play (the first phase turns the view to the side). The whole body
turns with the pelvis (rotation, drop and tilt), the hips flex, adduct and rotate, the knees, ankles and toes bend, the
trunk counter-rotates above the waist, the head is held nearly still, the arms swing with the forearm at mid-position
(palms towards the thighs) and the fingers relaxed; the muscles, skin and everything soft follow; the seven muscles whose
activity was recorded glow with it; an orange arrow from where each foot touches the floor shows the ground reaction
force under it, and a green dot the centre of mass. The sheet shows the joint angles, the force, the recorded EMG and the
turning of pelvis, thorax and arm as graphs with the gait events marked, the eight gait phases as captions, and live
numbers. `web/src/bodymotion/gait.ts`.

- **What drives it: recorded data**, the means of young adults walking, in `web/src/bodymotion/gaitdata.ts`, written by
  `pipeline/gait/build.py` from what `pipeline/gait/fetch.py` downloads (only the files needed are read out of the
  archives). From Fukuchi, Fukuchi and Duarte 2018 (PeerJ, CC BY 4.0; data on figshare, which lists no licence of its
  own), overground at comfortable and fast speed, **men (14) and women (10) averaged apart**, the male body given the men's
  means and the female body the women's: the pelvis in all three planes, the hip in all three (flexion, adduction,
  rotation), knee, ankle and foot angles, the ground reaction force under each foot (N/kg) and the gait events. From Van
  Criekinge et al. 2023 (Sci Data; data CC0), at preferred speed, one mean for both sexes (10 young adults, 7 women and 3
  men: too few men for a mean of their own): the thorax and head in the room, shoulder flexion and abduction, elbow
  flexion, where the centre of mass lies above the hips, and the EMG envelopes of tibialis anterior, gastrocnemius,
  vastus lateralis, rectus femoris, biceps femoris, semitendinosus and erector spinae (13). The phases are textbook gait
  analysis (Pirker and Katzenschlager 2017, open access).
- **The numbers it shows.** Men, comfortable: stride 1.07 s, 1.24 m/s, toe off at 62 %, double support 12 % + 12 %; the
  pelvis turns ±6°, drops ±4.4°; the vertical force peaks at about 1.1 body weights in loading response and at push-off
  and dips to about 0.8 in mid-stance. Women swing the pelvis more (obliquity ±7°, rotation ±7°) and adduct the hip more
  in stance (9° against 5°). Each is a mean over participants, from their own strides.
- **Worked out here (computed), not recorded on this body.** The centre of mass from the force: the sum of both feet's
  force less the weight is the mass times its acceleration, integrated twice over the stride (a cycle: each integral's
  mean taken as zero); it rises and falls about 33 mm in a stride (men, comfortable), lowest at heel strike and highest in
  mid-stance, and sways about 30 mm. The toes' bend at their joints with the metatarsals, from heel off to toe off, so
  that the toes stay flat on the floor while the heel rises (the windlass), easing back in early swing. The lift of the
  whole body so that the lower foot stays on the floor, and its sideways sway so that the foot carrying the weight (each
  foot by its share of the vertical force) does not slide sideways. Where the force acts: the middle of the points of the
  foot within 6 mm of the floor.
- **How the body moves** (the `limbs` track, below, with its `turn`, `sway` and `lift`). The whole body is turned about
  the middle of the hip centres by the pelvis's recorded tilt (less its mean), obliquity and rotation; each curve of the
  pelvis, thorax and head is made symmetric from the two sides' records (a rigid pelvis has its left side down when its
  right is up), which also cancels a fixed difference between the sides. Joint centres are measured on this body's bones
  (femoral and humeral heads by sphere fit, epicondyles, malleoli; the toes' hinge through the heads of the first and
  fifth metatarsals; the forearm's twist about the line from the head of the radius to the head of the ulna; the
  fingers' hinges through the heads of the second and fifth metacarpals and proximal phalanges; the trunk at two levels of
  the spine, between L2 and L3 and between T10 and T11, sharing its turn against the pelvis 35 to 65 (drawn); the head at
  the atlas). Bones turn whole, each carried by every hinge above it; the arms begin with the trunk's hinges. Shoulder and
  elbow angles are applied less this atlas's rest pose, measured on its bones. Everything soft is turned in the vertex
  shader by the movement rig's weights; the hip's rotation is applied less its mean over the stride. The toes' hinge
  carries what lies in front of the metatarsal heads and no higher than 20 mm above the ankle's centre (`Hinge.below`,
  the movement rig's own cap): without the cap the plane in front of the toes runs up the whole leg, and the skin of the
  front of the thigh, the groin and the genitals, which lie in front of it too, turned with the toes. In the push-up and
  the plank (toes bent back 93°) that swept a sheet of skin up behind the body.
- **The three states.** 01 normal walking and 02 fast walking, each one stride played four times slower than life,
  labelled **computed** (recorded means, applied to this body); 03 phase by phase, the comfortable stride with each of
  its eight phases stretched to 2.5 s.
- **What is still simplified or drawn, said in the player's note.** The knee is a fixed hinge with no femoral rollback
  (the tibia's screw-home turn is worked out from the recorded knee angle with Leszko's means, and the kneecap tilts
  two thirds as far as the knee and glides on the femur, as in a muscle's action: `bodymotion/patella.ts`; the elbow
  bends about its oblique axis) and the foot turns only at the ankle and the toes (no inversion or eversion); the trunk
  turns at two levels and its forward lean against the pelvis is not applied; the shoulder blade moves with the thorax;
  the forearm's mid-position (80° from the rest pose's full supination) and the fingers' curl (20° and 30°) are drawn,
  Plug-in Gait not measuring them; the shoulder's own rotation and the wrist are not applied; the left side copies the
  right half a stride later; the upper body and EMG come from another group (mostly women) at its own speed, fitted by the
  fraction of the stride; the body does not travel forwards (as on a treadmill). Gluteus medius and maximus, iliopsoas
  and soleus stay unlit: not recorded in these sets (the Moissenet 2019 set has them, but its figshare record states no
  licence, and the shader's sixteen colour slots are all in use), and only the longissimus of the erector spinae is lit
  for the same reason. Soft tissue is carried by weights, not simulated, and a shortening muscle is not thickened.
- **Used elsewhere.** `walker()` and `strideTracks()` (with `side()`, `leg()`, `arm()`, `trunkPart()`) are exported for
  other motions: the lymph's muscle pump walks with them.
- **Quiz.** "Walking: the gait cycle" in the muscular view asks which of the eight phases is on screen and what comes
  next, on the phase-by-phase state, and which muscle does what (gluteus medius and the Trendelenburg sign, tibialis
  anterior and foot drop, the quadriceps absorbing the load, the hamstrings braking the swing).

### Motion of the body: blood round the body

Two more states of the heartbeat (**07 Around the body**, **08 Around the body, exercise**, in the circulatory view):
the heart beats as before, and dots of blood ride the atlas's own vessels round the whole body, bright red while oxygen-rich and
dark red while oxygen-poor (deoxyhaemoglobin is a darker red: OpenStax A&P 2e, 18.3; they were blue until the living-motion pilot). `web/src/bodymotion/circulation.ts`, on the path engine below. It is a state of the heartbeat,
not a motion of its own, because the flow is driven by the beat (the arterial dots surge while the aortic valve is open,
timed by the same left ventricular volume curve that moves the heart) and because a view carries one motion of the body.

- **Routes.** Nine circuits, each a closed loop: left atrium, mitral valve, left ventricle, aortic valve, aorta; then to
  the brain (both carotids, internal carotid, a drawn capillary hop, sigmoid sinus, internal jugular, brachiocephalic vein,
  superior vena cava), the arms (subclavian, axillary, brachial, ulnar arteries; basilic, axillary, subclavian veins),
  the gut and liver (superior mesenteric artery, gut capillaries, superior mesenteric and hepatic portal veins, liver
  sinusoids, hepatic veins: two capillary beds in a row), the kidneys (renal artery and vein) and the legs (iliac,
  femoral, popliteal, posterior tibial arteries; posterior tibial, popliteal, femoral, iliac veins, inferior vena cava);
  right atrium, tricuspid, right ventricle, pulmonary valve and trunk, one of four routes through the lungs (pulmonary
  artery, alveolar capillaries, pulmonary veins), back to the left atrium.
- **Speeds, computed.** The flow in each vessel is the sum of the flows of the circuits that pass it (OpenStax A&P
  2e table 20.3; the split of muscle and skin flow between limbs and trunk is drawn). At rest each organ gets its share of
  the heartbeat's 5.25 L/min (the table's column sums to 5.8). In exercise the heartbeat's output, 150 × 130 mL = 19.5
  L/min, is 2.0 L/min above the table's maximal-exercise column (17.5): each organ gets the table's own mL/min (the brain
  its 750) and the 2.0 L/min the table does not place is drawn going to skeletal muscle,
  and its mean speed is that flow over the vessel's own cross-section measured on the mesh (v = Q / πr², kept between 2 and
  60 cm/s where a mesh is drawn too thin or thick). In the aortic root the speed follows the ejection, beat by beat
  (peak about 0.7 m/s and mean about 0.1 m/s through this body's 3 cm aorta: lower than the about 1 m/s peak measured at the aortic valve and the textbook mean of about 27 cm/s (OpenStax College Physics 2e, example 12.3, as in the vessels scene), which are taken at the narrower root); beyond the arch it keeps a drawn 45 % of
  that surge; veins are steady (drawn). Through the heart a dot stays EDV/SV beats (computed); a capillary hop takes 1 s
  (drawn) and the lungs' 0.75 s (Nunn 1993, via BioNumbers; 0.5 s in exercise, from a search result only). Real speed:
  two beats at rest (four in exercise) play in 1.6 s; 0.5× and 0.25× slow it.
- **Readout.** Live aortic speed; cardiac output; peak and mean aortic speed; capillary speed (1 to 2 mm/s, not drawn to
  scale); lung capillary transit; blood volume (5 L, OpenStax 18.1) and the mean circulation time it gives (volume ÷
  output, about a minute at rest); the drawn round trips via the brain and via a foot (about 12 s and 23 s: shorter than
  the mean because venules and small veins are not drawn); the share of the output to brain, heart, kidneys, gut,
  muscle, skin and others, at rest or in exercise. A graph of the flow out of the left ventricle.
- **Quiz.** "Circulation: blood round the body" (circulatory view): its phases, and the great vessels by what they carry.

### Motion of the body: air in and out

Every state of breathing now shows the air: dots come in at the nostrils (or the lips), through the nasal cavity, the
pharynx, the larynx, the trachea and nine segmental bronchi into the lungs, and out again, moved by the spirogram's own
volume curve. Cyan is fresh air (O₂ 20.9 %, CO₂ 0.04 %), amber air that has been in the alveoli (O₂ 13.7 %, CO₂ 5.2 %;
OpenStax A&P 2e tables 22.2 and 22.3). `web/src/bodymotion/airflow.ts`.

- **Nose or mouth.** 01 quiet breath: the nose; **02 quiet breath, mouth** (new): the same breath through the mouth; the
  deep breath: the nose; forced expiration and its two patterns: the mouth (spirometry is breathed through a mouthpiece
  with the nose clipped); exercise: nose and mouth (people switch at about 35 L/min, a figure seen in a search result
  only: Niinimaa et al.).
- **Schematic mapping.** Each dot is a parcel in a column of air moving as plug flow: its place is its place at the start
  plus the volume breathed in since (along the airway the volume is laid out by the total cross-section, so the air's speed follows the total cross-section, which in life widens only beyond the segmental bronchi: see "Living motion" below). The drawn airway, from the opening to the end of a segmental bronchus, holds the
  150 mL dead space (in life the conducting airways run on to the terminal bronchioles, some twelve generations more, which are not drawn: the drawn airway stands for all of them); a drawn 3.5 cm beyond each bronchus stands for 300 mL of alveolar air, and 5 cm outside the face
  for 300 mL of air about to come in; the column runs on past both ends, so a dot leaving one end is the next parcel at
  the other, and a big breath needs no more dots than a small one. So the stale air left in the airway at the end of a breath out is the first to go back in, and the last
  150 mL breathed in never reaches the alveoli and comes out fresh: the dead space, as the MCAT asks it. Every line
  carries the whole breath (real air divides among some 23 generations and mixes in the alveoli).
- **Lines.** Nasal cavity (each side), trachea and bronchi: centre lines of this body's meshes. The pharynx: drawn
  through landmarks of this body (the back of the nasal cavity, the epiglottis, the larynx), so that the line does not
  depend on whether the digestive system happens to be loaded. The mouth: drawn from between the front teeth over the
  tongue to the oropharynx.
- **Quiz.** "Airflow: nose and mouth to the alveoli" (respiratory view).

### Motion of the body: digestion

Chewing and swallowing now has the jaw's forward glide (drawn 2 mm) and its swing to the working side (9.49 mm chin range,
Pasinato 2017), alternating every two strokes; the larynx (thyroid, cricoid, arytenoids) rises with the hyoid; the
arytenoids swing in to show the vocal folds closing first; the epiglottis folds last; the tongue presses tip first, then
back; and breathing pauses for 0.78 s within an exhalation (Valenzano 2020), shown in a graph. Colonic transit is the
measured mean, 35 h (Metcalf 1987).

The fourth motion of the body follows a meal: open **Digestive system** (`#digestive`) and press play. The view now also
shows the mandible, the teeth and the hyoid (half see-through, so the pharynx shows behind them) and the epiglottis, which the swallow moves. `web/src/bodymotion/digestion.ts`,
its lines in `web/src/bodymotion/gutpath.ts`. Every state is labelled **schematic**; each note says what is measured.

- **01 Chewing and swallowing** (15 s of life, shown slowed twice). The mandible and lower teeth turn as a hinge (a `rigid`
  track) about the line through the two condyles, found on this mandible as the highest points of the back of each ramus,
  by the angle that lowers this chin 12.4 mm, at 1.29 cycles a second (the chin marker's vertical range and the rate of
  habitual chewing: Pasinato et al. 2017, CoDAS). A `field` worked out from the same turn carries what lies below the
  occlusal plane and in front of the ramus (tongue, floor of the mouth, lower gums, chin and skin). The parotid and
  submandibular glands glow while chewing. Four cycles are shown (people chew a median of 18 before the first swallow:
  Fuentes et al. 2018). Then the oral phase (the tongue pressed up and back), the pharyngeal phase (the soft palate and
  uvula turned up about their front edge to close the nasopharynx; the hyoid raised; the epiglottis turned down over the
  laryngeal inlet about its base, and raised with the larynx: all drawn whole-part moves, `keys`), and the oesophageal
  phase: a narrowing wave, the bolus widening the wall just ahead of it, runs down three straight pieces of the oesophagus
  (`deform`, radial, with a delay along each piece), timed by the measured latencies from the opening of the upper
  sphincter (6.0 s to the contractile deceleration point at about 0.71 of the length, 9.2 s to the closing of the lower
  sphincter: Roman et al. 2010) applied to this body's oesophagus. The bolus rides the line just ahead of the wave.
- **02 Stomach** (one wave, 20 s, shown in 10 s): a ring of narrowing runs along two straight pieces of the stomach (body,
  then the stronger antrum) to the pylorus; the chyme is pushed forward, about 3 mL squirts into the duodenum, the rest is
  thrown back. Readout: 3 waves a minute × 3 mL = 9 mL/min, which would empty a drawn 1 L meal in about 1.9 h, just short of the
  textbook's 2 to 4 h (OpenStax 23.4).
- **03 Small intestine** (15 s, real time): segmentation drawn as alternating bands of colour at 12 a minute on the
  duodenum and 8 a minute on the jejunum and on the ileum (both at the ileal rate: see the note) (OpenStax 23.5); the gallbladder contracts and glows, the pancreas
  glows; bile and pancreatic juice ride the centre lines of the bile duct and the pancreatic duct; the chyme sloshes to and
  fro. Its last phase sends her to the "Intestinal villi" scene under the microscope.
- **04 Large intestine** (about 35 h, the measured mean, shown in 30 s, uneven): haustral narrowing in alternate stretches of the ascending,
  transverse and descending colon, water taken out (the dots turn from amber to brown at the descending colon), a mass
  movement (the haustra flatten and a long stretch narrows), the rectum and the defecation reflex.
- **05 The meal, stage by stage** (nine stages of 4.5 s each; about 42 h of life): the whole journey for the quiz, with two
  drawn graphs (the hormones gastrin, secretin, CCK and GIP; what is being digested: carbohydrate, protein, fat) and two
  live numbers (the hours since the first bite and the pH where the meal is). The scale sentence states each stage's factor:
  chewing slowed about 1.5 times, the stomach sped up about 1,200 times, the large intestine about 14,000 times.
- **Lines** (`gutpath.ts`). Duodenum, colon (from the bottom of the caecum), rectum (both bodies: the male's is the atlas
  mesh it called the sigmoid colon, see "Gut and male pelvis: parts added"), bile duct and pancreatic duct: `tubeLine` centre lines. The oesophagus: the middles of its slices
  every 5 mm (`tubeLine` strayed where the mesh's rings have gaps). The stomach: drawn through the measured middles of its
  body, the bottom of its greater curvature and its antrum. The mouth and pharynx: drawn through landmarks (on the tongue,
  its back, the oropharynx and laryngopharynx, the top of the oesophagus). **The jejunum and ileum**: their coils are packed
  too tightly for a centre line, so a serpentine line is drawn inside the two together in rows 1.8 cm apart from the
  duodenojejunal flexure to the bottom of the caecum (about 1.6 m on the male body against 3.05 m in life).
- **Shader slots**: chewing and swallowing 8, stomach 2, small intestine 6 (segmentation on the jejunum and on the ileum), large intestine 3, the meal 15 (of 16).
- **What is simplified, said in the notes.** The jaw is a pure hinge (in life the condyles also glide forward). The tongue,
  palate, hyoid and epiglottis movements and every narrowing are drawn in size; their directions and order are the
  textbook's. The stomach's wave speed is drawn; its interval is measured. Segmentation cannot narrow a wall that is a
  solid mass, so it is colour. A whole-part key cannot colour one organ (materials are shared by tissue), so a gland that
  secretes glows by a colour `deform`, one slot an organ. The pH of the intestine is Fallingborg 1999, seen in a search
  result only. The hormone and digestion graphs are drawn.
- **Quiz.** "Digestion: a meal, mouth to rectum" (digestive view) asks which of the nine stages is on screen and what comes
  next, and about the glands and organs along the way.

### Motion of the body: things that flow along the body (how to add one)

Blood, air, food (digestion.ts) and nerve signals are built on two pieces meant to be used again:

1. **Lines** (`web/src/bodymotion/paths.ts`). `route(points, steps)` makes one line through the body from steps in
   order: `{ tube: 'Femoral artery@r' }` (the tube's centre line, between where the route enters and leaves it),
   `{ middle: 'Left ventricle' }` (a structure's middle), `{ at: [x, y, z] }` (a point), `{ hop: true }` (a drawn straight
   link, such as a capillary bed or a synapse). `tubeLine(P, from, to?)` finds a centre line in any tube's vertices:
   cubes of 5 mm, their middles joined, the shortest chain from end to end (so it may curve and double back, or follow
   one branch of a tree), each point then moved to the middle of the tube's slice there, which gives the radius too.
   Where two tubes meet the line passes their closest pair of points, so it leaves a trunk exactly at the origin of
   the branch it follows; a tube after a hop is entered at its far end. `pointsOf(ctx)` caches the body's points. With
   only box corners (the check script) every function still returns a valid line.
2. **Dots** (the `stream` track, `motionspec.ts`; played by `web/src/stream.ts`): one `THREE.Points` draw call per
   track, drawn through the tissue (`xray`, the default) with a dark rim so they show on a vessel of their own colour,
   and fewer of them as the frame-rate governor steps down (lite: all, all, 70 %, 50 %, 35 %). A track is lanes:
   - a **stream** (`times`: when a dot passes each point, seconds of life at the mean speed; `speed`: a relative
     speed over the cycle; `rate`: dots a second; `colors` along the lane). The engine fits the number of dots so that
     after one cycle every dot stands where a neighbour stood, and the loop has no jump (`loopCount` in paths.ts; a
     lane's time is changed by about 1 % at most, and `anatomy.motion.state().streams` reports the largest change).
   - a **tide** (`shift`: the share of the lane the column has moved by, over the cycle; `count`, `span`; `marks`: the
     share at each point where equal shares are not equal lengths; `turn` and `inside`: when a dot changes colour; `wrap`: the column runs on past both ends).

```ts
const pts = pointsOf(ctx);
const line = route(pts, [{ middle: 'Spinal cord' }, { tube: 'Sciatic nerve@r' }, { tube: 'Tibial nerve@r' }]);   // a nerve, cord to foot
const lane = { points: line.pts, times: line.pts.map((_, i) => i * 0.004 / 50), rate: 20, colors: [[1, 0.9, 0.3]] };   // 50 m/s
tracks.push({ kind: 'stream', name: 'Nerve impulses', colors: [[1, 0.9, 0.3]], radius: 0.003, lanes: [lane] });
```

A stream at 50 m/s crosses a metre in 20 ms: say the time scale, slow the state down (`shown`), or label it schematic.
A stream track uses no shader slot, so it can be added to any motion, the heartbeat's sixteen-slot states included.

### Motion of the body: a muscle's action, and a joint's range of motion

The fourth motion of the body is chosen, not carried by a view: tap a muscle (on any view) and press **Show action** on
its card, or, in the **Muscular** or **Skeletal** view, choose a joint under **Range of motion**. Console:
`anatomy.motion.action({ muscle: 'biceps', side: 'r' })`, `({ joint: 'hip', side: 'r' })`, `(null)` to stop.
`web/src/bodymotion/muscleaction.ts` builds it; `web/src/bodymotion/muscledata.ts` is the table.

- **A muscle's action.** The muscle is lit gold (a little even at rest, so it can be found); it contracts, glows and
  thickens as its joint moves through the movement's normal range; it holds at the end, and the joint comes back. How
  it comes back depends on gravity, standing in the anatomical position (`gravity` in the table): a limb raised against
  gravity, judged from the start position shown, standing (shoulder flexion, extension and abduction, elbow flexion,
  wrist flexion, extension and deviation with the hand hanging, hip flexion, extension, abduction and adduction, knee
  flexion, ankle dorsiflexion of the free foot, and ankle plantarflexion, which is shown standing as a heel raise) is *lowered by the same muscle lengthening*: the third step is "Lowering
  (eccentric)", the muscle stays gold at 0.6 of its lifting brightness (`ECCENTRIC_SHARE_DRAWN`: lengthening
  contractions need less activation and lower firing rates, Duchateau and Enoka 2016, J Exp Biol 219:197; the share is
  drawn) and only relaxes once the limb is back. A movement gravity makes by itself (shoulder adduction, elbow extension,
  knee extension with the thigh upright, the neck's flexion and side bend) says so, with an everyday example for that movement (`resist` in muscledata.ts: a pull-down, a push-up, rising from a chair, lifting the head from a pillow): the muscle works as shown only against a load, and the way
  back is made by the antagonists. Neck extension from upright is not classed either way: the head's centre of mass lies in front of the joints of the neck, so its extensors already hold it up and keep working over the first degrees (Neumann, ch. 10). Plantarflexion (`stance: 'heel-raise'`) is shown standing on both feet: both ankles turn to 35° (drawn) about the talocrural axis, the toes bend back at their bases so that they stay flat, and the whole body is lifted (the limbs track's `lift`) by as much as keeps the balls of the feet on the floor; both calves glow, concentric up and eccentric down, and the readout gives the rise and each calcaneal tendon's tension, the Move tab's statics, on its own points, for 70 kg held still at each angle (up to 1.0 times body weight in each tendon as the heel leaves the floor, falling to 0.4 at 35° as the ball of the foot comes back under the ankle; the body rises 55 mm). The range-of-motion state still shows the free foot's 50°. Otherwise the muscle relaxes and the antagonists bring the joint back. Every movement
  follows the minimum-jerk profile of voluntary movement, 10u³ − 15u⁴ + 6u⁵ (Flash and Hogan 1985, J Neurosci 5:1688):
  a bell-shaped speed, not the smoothstep used before. The other muscles that make the same movement glow green, the antagonists blue as they are stretched. The helpers named are up to six besides the other prime movers (`MAX_SYN`): the prime movers are taken out before the list is cut, so the heel raise names all six of its helpers (plantaris, tibialis posterior, fibularis longus and brevis, flexor hallucis longus and flexor digitorum longus). The
  card above the player names what it moves (each movement with its normal range), what else it does, the muscles with
  it and against it, its nerve and root levels, origin and insertion. The chips are each movement it makes, then the
  range of motion of each joint it moves. The readout: the joint's angle, how much the muscle's ends come together (mm),
  the normal range, the angles shown; a small graph of the angle. Labelled **schematic**: the tempo, the glow and the
  shape of the bulge are drawn.
- **A joint's range of motion.** Each movement of the joint from neutral to the end of its normal range and back, in
  turn (shoulder: flexion, extension, abduction, internal and external rotation; elbow; forearm; wrist: flexion,
  extension, radial and ulnar deviation; hip: flexion, extension, abduction, adduction, internal and external rotation;
  knee; ankle and foot: dorsiflexion, plantarflexion, inversion, eversion; neck: flexion, extension, side bend and turn
  each way), with every angle live and graphed. Labelled **computed**: the end angles are the published normal values;
  the way between them and the tempo are drawn.
- **Coverage.** 112 muscles (or groups) in the table. 73 of them can be shown moving a joint (shoulder, elbow, forearm, wrist, hip, knee,
  ankle and foot, neck; serratus anterior and trapezius as they turn the shoulder blade while the arm is raised); the
  others (fingers and thumb, toes, the trunk, the jaw; the diaphragm and intercostals, moved by the breathing motion;
  the muscles of the face, VII; the extraocular muscles, III, IV and VI; the tongue, XII; the pelvic floor and the
  external anal sphincter, S2 to S4) have their card, with their actions and nerves in words. Synergists and antagonists are worked out from the
  table (who makes the same movement, who makes the opposite one), not typed in per muscle.
- **Sources, said in the file.** Normal ranges: the AAOS values (1965, as goniometry texts reproduce them; the same as the
  movement rig's, which now uses the same AAOS values); not re-checked against an
  opened copy for this build, and a large measured sample (Soucie et al. 2011, abstract read) found real means differ
  from them with age and sex. Actions, origins and insertions: OpenStax A&P 2e (11.3, 11.5, 11.6) and the atlas's
  descriptions, in our words. Nerves and root levels: standard textbook values, cross-checked against the Wikipedia article on each
  muscle (which cite Moore, Gray's and the MRC Aids): every nerve agrees, every root range overlaps (roots differ by a
  level between textbooks).
- **How the body is moved.** The `limbs` track, with three additions to the engine: a hinge's axis may be any line
  through the joint (abduction about the front-to-back line, rotation about the bone's own line), several hinges may
  share one centre (a ball joint: up to six hinges to a limb now, rows of the curve texture, no shader slot); a limb
  may be a `part`, told by a plane, a width and two heights instead of a leg's groin or an arm's line (the neck and
  head, with its hair; its movement is shared between C6-C7 and the atlas, half each, a drawn split); and a field's
  move, made at rest, is now turned with the limb that carries it (`q = moW + moField` in the shader). Joint centres
  as walking measures them, the radius turning about the line from its head to the ulna's for pronation (the forearm's
  soft tissue twisted from none at the elbow to all of it near the wrist), the neck at the middle of the bodies of C6
  and C7 and at the atlas. A helper position is set first where the movement needs one, and the first caption says
  so: the elbow bent 90° to show the arm's rotation; the knee bending with the hip in hip flexion (as it is measured);
  the other leg moved aside for hip adduction; an extensor starting from the bent joint (the triceps from 150°, the
  quadriceps from 90°, as from sitting).
- **The thickening, computed roughly** (`thicken` in `muscleaction.ts`; the builds in `architecture.ts`). A muscle's ends
  are the two ends of its mesh along its long axis; the end beyond the joint is turned with the joint. Its fleshy belly is
  found on the mesh: the slices along that axis whose girth is above 45 % of the largest (the tendon, thin, is left out and
  does not bulge). The belly shortens for two reasons, added. (1) The muscle-tendon unit shortens as the joint turns; the
  tendon is taken as not stretching, so all of that is the belly's. (2) Working, its fibres shorten against the tendon and
  the aponeuroses that they stretch, even at a fixed joint angle: fascicles shortened by 20.1 % at 30 % and 28.1 % at 60 %
  of maximum EMG in the triceps surae, ankle fixed (Kelp, Tucker, Hug and Dick 2024, J Exp Biol, PMC11658685, full text
  opened), joined by a saturating curve (most of the change by 30 % of maximum, as Hodges et al. 2003 found for ultrasound
  measures; the curve's form drawn, its two constants fitted to Kelp's points). The belly shortens by the fibres'
  shortening times the cosine of their pennation times the share of the belly one fibre spans (Lf·cos θ / Lm, from Ward et
  al. 2009's lower-limb table, PMC2650051, opened; for the upper limb, the trunk and every fusiform muscle, the mean of
  Ward's pennate muscles, 0.27, since the shortening used was measured in pennate calf muscles and no opened source gives
  a fusiform muscle's at a fixed angle: a choice). Its volume kept, its cross-section grows by the inverse of its length (girth kept between 0.88 and 1.3).
  How the growth is split goes with its build: a pennate muscle with aponeuroses (gastrocnemius, soleus, the vasti, rectus
  femoris, the deltoid and the like: a fibre spanning less than half its belly in Ward's numbers, otherwise by their
  textbook build) puts 90 % of it, on a log scale, into its thickness away from the bone (drawn: "nearly all"; the
  aponeuroses are stiff across); a fusiform one (biceps, brachialis, brachioradialis, sartorius, gracilis) half
  (computed: a round belly swells evenly). Each slice of the belly swells by its own girth, so the bulge follows its shape,
  eased in over 6 % of the axis at each end of the fleshy part. Checked, not fitted: Ward's medial gastrocnemius thickens
  by about 1.5 % at 10 % activation and 6 % at full activation; measured were under 2 % at 10 % (MRI, Wakeling et al. 2020),
  9.5 % in a maximal twitch (Ryan et al. 2021), and at maximal voluntary contraction none in the medial head but 36–47 % in
  the lateral head and the soleus (Maganaris et al. 1998, abstract): the model is at the small end of what is measured,
  and real muscles differ more than it does. The level of work is the exercise's glow (% MVIC, measured or derived, as
  that section says); for a single muscle's action it is drawn (30 % of a maximal contraction lifting the limb, 60 % lifting
  the body in the heel raise). So a held muscle (the plank, the hold at the top of a curl or a heel raise) firms a little
  too. That girth is a `field` (one for the muscle chosen, one for the first two antagonists; in the exercises, one for the
  prime movers, one for the rest), which carries the skin with it. Shader slots: two fields and at most fourteen coloured
  structures (the chosen muscle first, then the antagonists, then the synergists).
- **Joints as they move, measured on this body** (`web/src/bodymotion/patella.ts`, shared with the movement rig, and
  exported for walking to adopt):
  - *Raising the arm* goes to the full 180°. Past 30° the shoulder blade turns upwards on the chest, 2° for every 3° at
    the shoulder joint (60° of blade and 120° of joint in all). Inman (1944) describes a variable "setting phase" (the
    first 30° of abduction or 60° of flexion) and then a roughly constant 2:1 of joint to blade; the app simplifies the
    setting phase to none of the blade in the first 30° for both movements. About the movement rig's axis; the arm's limb track turns the blade
    first and the shoulder joint then by the rest, so the arm's angle against the trunk is the one asked for. The
    region that rides with the blade (its muscles and the skin over it, behind a plane 35° forward of the frontal plane
    just in front of the blade, so the serratus on the ribs, the ribs and the lungs stay) is a new `girdle` region of
    an arm limb in the engine (`Limb.girdle`, carried by the first hinge only). The collar bone follows the acromion as
    a rigid track. Serratus anterior and trapezius, the blade's upward rotators, glow green with its turn.
    The armpit follows the movement rig's rule for the folds (in the engine, for every arm, walking's too): the hinges
    at the shoulder joint are taken together; tissue that belongs to the arm only in part turns by its share about its
    own anchor on the humerus (at its level, at most 100 mm down) and is carried by that anchor as far, instead of
    being twisted about the joint's centre; trunk tissue within 30 to 100 mm of the humerus's line (the tendons of
    pectoralis major, latissimus dorsi and teres major) is drawn after its anchor without turning, the serratus on the
    ribs staying. This removed the crumpled flap behind the shoulder at 150 to 180°.
    The structures of the armpit then each follow a rule of their own (`Limb.folds`, a list in the curve texture beside
    the arm's skin: no shader slot; `ARMPIT` in `bodymotion/gait.ts`, used by walking and a muscle's action):
    pectoralis major and latissimus dorsi are drawn after the humerus near their insertion, less the farther from it
    (to their own reach, 60 to 190 mm, as the movement rig's folds), and not turned; teres major the same, and turned
    with the shoulder blade; serratus anterior stays on the ribs; subscapularis, coracobrachialis and the short head of
    biceps turn with the blade and with the arm by where they lie; pectoralis minor with the blade alone; the axillary
    artery and vein, the posterior cord and the axillary nerve with the arm by how far down the humerus they lie.
    The dark-red shards that were left under a raised arm were not the inside faces of the sheets (muscle is drawn from
    its front side only): they were the occlusion baked into the vertex colours for the rest pose, dark deep in the
    armpit, carried into view. Where a limbs track has moved tissue, that occlusion is now let go as the movement rig
    lets it go while posed (0.7 of the way to none), in the vertex shader, so the uncovered muscle is lit as muscle; it
    returns exactly when the motion ends.
    *What follows the arm, and how far.* A probe that runs the engine's own CPU copy of the shader's weights
    (`MotionEngine.limbMove`) over every mesh, and counts edges made longer than four times their rest length, found the
    trunk carried with a raised arm: the lateral thoracic artery, the thoracodorsal nerve, the apex and basal bronchi of the
    lungs, the serratus and oblique slips, the intercostals, the axillary nodes (up to 58 times their length in the press;
    500 times in the female chin-up). Three causes: an organ counted as the arm's if its middle lay within 62 mm of the
    arm's line, and the chest wall lies 65 mm from it; trunk tissue within reach of the shoulder was drawn after the
    humerus however it was attached; and the blade's region had 15 mm edges. Now an organ is the arm's only if its middle
    lies within the arm's inner surface (45 mm, the movement rig's measure); the trunk, the thorax and what it holds, never
    follows the arm; only what `Limb.folds` lists does, each by its rule, with a new rule, 'girdle', for the muscles,
    vessels and nerve that ride on the blade's region without following the arm (trapezius, rhomboids, levator scapulae,
    omohyoid, the suprascapular and circumflex scapular vessels, the dorsal scapular nerve); the muscles' attachment sites
    drawn on the blade turn with it. The skin round the armpit, and what runs from the blade into the arm (the cuff, teres
    minor), share the shoulder's turn smoothly: all of it within 50 mm of the line of the upper arm and forearm, none from
    220 mm (muscles 150 mm), the skin also eased out between 60 and 260 mm down the
    humerus (`AXILLA_DRAWN` in `player.ts`). The blade's region is eased over 100 mm in front of its plane and 160 mm
    below, above and towards the midline, outwards of the part that rides whole (`BLADE_PLANE_DRAWN`). The attachment
    sites drawn on a bone of the trunk whose middles lie within the arm's reach (the lower ribs beside the female arm)
    stay, as the serratus does. The pectoral and back muscles drawn after the humerus take one reach for the whole
    muscle, its tendon's mesh with its belly's.
    *What follows a leg.* The skin of the thigh, knee, leg and foot (`LEG_SKIN`, `Limb.skin` of a leg) and the organs of
    the leg on its side belong to it right up to the midline and 30 mm past it, as the movement rig's `legShare` has it:
    the inner thigh had been given part of the turn at the midline and stretched up to 24 times. What is no one leg's (the
    perineum and its skin, the genitals, the anus) is shared out between the legs across the midline, eased from 60 mm on
    the other side to 90 mm on the leg's own (`LEG_MIDLINE_DRAWN`; the rig's -5 to 25 mm stretched it 10 to 16 times in the
    squat). The top level of the neck eases its turn over 20 mm either side of the atlas (`NECK_UP_EASE_DRAWN`; 8 mm
    sheared the lips in a turn of the head).
  - *The knee.* The kneecap is no longer welded to the shank: it tilts two thirds as far as the knee bends (Hamai et
    al. 2013, Int Orthop 37:1477, nine knees), and it stays on the femur, its back square to the femur's surface (read
    round the centre of a circle fitted to the groove, in the kneecap's strip, on this body's mesh), so it glides down
    the groove and round under the end of the femur; a limbs track's bone may now have its own `turn` and `shift`
    (`Limb.bones[].turn`). The patellar ligament (between its recorded footprints, 38 mm) is not held at its length:
    with no femoral rollback in a fixed hinge the two cannot both hold, and the rig reports how far it would stretch
    (`rig.kneecapAt`: 10 mm at 30°, 23 mm at 90°, 28 mm at 140° on this body; the kneecap's middle travels 11, 34 and
    53 mm). The ligament is not a mesh in the atlas, so nothing on screen stretches; the number says how far this
    fixed-hinge knee is from a real one. Solving for a ligament of fixed length instead was tried first: on this hinge it carried the
    kneecap round behind the groove, into the condyles. The tibia turns inwards
    about a vertical line through its medial condyle as the knee bends, 10° by 30° (drawn), then to 16.5° at 120° and
    23.7° at 146° in men and 29.4° at 152° in women, their net change from full extension to maximum flexion (Leszko et
    al. 2011, Clin Orthop 469:95, Table 3, 72 knees, weight-bearing; their 26.5° and 33.6° are the absolute range over the
    bend): read
    backwards, the screw-home mechanism that locks the straight knee.
  - *The elbow* bends about the line through the centres of the trochlea and the capitulum (spheres fitted to the
    lowest 30 mm of the humerus): oblique, so the forearm's angle out from the arm (the carrying angle) closes as it
    bends. On this body the straight forearm angles out only about 2° (radiographic normal 12.4 ± 1.3°, Shrestha et al.
    2025): the scan's own posture, not changed.
  - *The ankle and foot.* Dorsiflexion and plantarflexion turn about the talocrural axis, its lateral end 6.8° back and
    7.0° down; inversion and eversion about the subtalar axis, 37.4° up from the horizontal and 18.0° medial (van den
    Bogert et al. 1994, J Biomech 27:1477, 14 people), with the talus staying in the ankle.
- **What is simplified, said in the player's note.** One joint at a time; bones turn whole about fixed centres (the
  knee's condyles do not roll and slide; the shoulder blade follows one fixed axis, not the curve of the ribs); the
  midfoot's share of inversion is not separated from the subtalar joint's; tendons and
  muscles do not slide over each other, so at the ends of a range soft tissue may pass into its neighbour (the armpit,
  behind the bent knee); the muscle's length is a straight line between its ends, not its path round the bone; the
  female body is given the same angles.
- **Quiz.** "Muscle actions, nerves and ranges" in the muscular view: which muscle does this, with its nerve and the range
  it moves its joint through, in the clue and the explanation.

A lane can also carry **pulses** instead of a steady stream (nerve signals): `pulses: [[t0, t1], …]` sends one pulse
along the lane, leaving its start at t0 and reaching its end at t1 (shares of the cycle), with `train` dots behind the
head, each `trail` later; `times` then only place it along the way (a pulse stands still where two points share a place:
a synapse), so a lane may be timed in any units, the warped time of a phase-by-phase state included. A pulse is drawn
only between leaving and arriving, and always (the lite governor thins only steady streams).

### Motion of the body: muscles working together in exercises

Under the muscle-action player, in the **Muscular** view (**Exercises: muscles working together**), on a muscle's action
card, or on a muscle's card (**Shown on the body**): nine whole-body exercises, each one repetition on this body with
every muscle that takes part lit by its role and how hard it works. Console: `anatomy.motion.action({ exercise: 'squat',
side: 'r' })` (keys: `squat`, `hinge`, `heel`, `pushup`, `plank`, `chinup`, `curl`, `triext`, `press`).
`web/src/bodymotion/exercise.ts` builds it (as a state of the muscle-action motion); `exercisedata.ts` is the table;
`hill.ts` the muscle physics; `movekit.ts` the exercise lists on muscle cards.

- **The exercises, and what holds them.** Bodyweight squat, hip hinge (Romanian deadlift), heel raise, push-up and
  forearm plank (feet, hands or forearms on the floor) and chin-up (hands on a bar, drawn as a grey rod) are closed chains:
  what must stay put is solved for on this body's joint centres each moment. The squat and hinge: the trunk's pitch
  about the hips is what keeps the feet flat (lean = hip − knee + ankle), and the whole body is lowered and moved forwards
  (`lift`, and a new `surge` on the limbs track: engine change in `motionspec.ts` and `player.ts`) so that the ankles stay
  where they stand. The push-up: the body, straight, turns about the toes' joints; the shoulder angle and the body's
  angle are solved (two unknowns, Newton) so that the hands stay on the floor below the shoulders; the wrist bends back
  so the palm is flat and the toes bend back to lie on the floor. The plank: elbows under the shoulders on the floor,
  forearms flat. The chin-up: the shoulder angle keeps the hands over the bar and the body rises by what is left. The
  curl, overhead triceps extension and overhead press are open chains (only the arm moves; the press's bar between the
  hands). Arms raised past 30° turn the shoulder blade (the 2:1 rhythm, as a muscle's action).
- **Kinematics: published where a study gave them.** Squat: hip 97°, knee 85°, ankle 21°, 1.93 s a repetition (Erman et
  al. 2021, 20 men, open access); push-up: elbow 94.2° at the bottom, 1.5 s down and 1.5 s up (Su et al. 2026, open
  access); chin-up: the elbow through 100.6° (Youdas et al. 2010, abstract). The others' end angles and tempos are drawn
  and say so. The way between follows the minimum-jerk profile. Lunges and step-ups are left out: the scan stands with its
  feet together, and stepping needs the feet to travel, which the rig does not do honestly.
- **Activation.** What the glow means, as the card says: the surface EMG amplitude as a share of a maximal voluntary
  isometric contraction (% MVIC), how strongly the muscle is driven, not the force it makes. Each muscle's peak level has
  a `basis` in `exercisedata.ts`, and the activation graph's legend shows it:
  - *measured*: % MVIC from surface EMG (push-up: triceps 72.8, pectoralis major (clavicular head) 64.7, anterior
    deltoid 63.5, Su 2026, the triceps on its long head; chin-up: latissimus 117–130 shown as 100, biceps 78–96,
    infraspinatus 71–79, lower trapezius 45–56, pectoralis 44–57, erector spinae 39–41, external oblique 31–35, "Youdas
    2010 via human-muscle-rig", its P8). A measured level sets the peak of the glow (the smoothing is rescaled to it).
  - *derived*: the muscle's role in the human-muscle-rig table (`rig/usage.yaml`, © 2026 Robin Neubauer, CC BY 4.0,
    compiled from cited EMG papers P1–P32), turned into a level by its own convention from the EMG literature (drives
    0.8, assists 0.5, holds 0.3: the middle of the very high, high and moderate bands, Youdas 2016, Ekstrom 2007); the
    plank's scaled so that drives sits at the 45 % bound Ekstrom 2007 measured for the prone bridge (0.45, 0.28, 0.17).
    The squat, push-up, chin-up and plank, every muscle compared with that table; the ones it lists as drives or assists
    that we had left out added (squat: adductor longus and brevis, given no moment arm as theirs changes sign with the
    hip angle; push-up: pectoralis minor, coracobrachialis, anconeus; chin-up: posterior deltoid, and the grip,
    flexor digitorum superficialis (its larger head lit, to spare a shader slot; profundus lies under it and does not show), which it lists as holding; plank: the vasti and iliopsoas). Its trunk "holds" without a
    structure in our muscle table (transversus abdominis, the deep spinal muscles) are not shown.
  - *drawn*: the hinge, heel raise, curl, triceps extension and press have no entry in that table; their roles are this
    app's own reading, at the same bands, and say so.
  - *Held poses.* The chin-up's dead hang (`chin_up_hang`: the finger flexors drive, latissimus, teres major, the cuff
    and the upper trapezius hold; the table marks it inferred, no EMG of a hang) sets the roles of the hold at the
    start: the grip turns gold there. The squat's held bottom (`squat_bottom`) gives the same roles as the squat, so the
    bottom keeps the demand scaling below.
  The player's note counts which are measured, derived and drawn. Where we differ from the table: the push-up's three
  measured numbers (Su 2026, which it does not cite) are kept over its derived 0.8; the biceps stays the push-up's
  antagonist (the table does not list it); the chin-up's trapezius is lit whole with the lower part's number (one mesh). The time course is drawn: concentric at the level, eccentric at 0.6 of it, a hold at 0.2
  of it up to all of it as the external moment the load makes about the muscle's joints grows (`demandOf`: the body's
  weight above the knee, hip and ankle in the squat and hinge; the calcaneal tendon's tension in the heel raise; a vertical
  force through the wrist in the curl, triceps extension, press, chin-up and push-up, so the moment goes with the wrist's
  horizontal distance from the elbow and the shoulder, over the largest it could be: |sin| of the forearm's or the arm's
  angle from the vertical; in the push-up and the chin-up the shoulder's muscles are given the elbow's share, a drawn
  choice, since this side-on model cannot place the shoulder against the hands as the body's lean and the arm's plane do
  in life). So the press locked out overhead, bar stacked over straight
  elbows, glows faintly, and the chin-up held at the top glows nearly fully (the curl's top, forearm past the vertical, about half); stabilisers stay steady. Gold prime movers, green synergists, violet stabilisers, blue antagonists (drawn as
  they are stretched, not as activity). At most 14 structures are lit (two shader slots go to the bulges), by the
  highest role a muscle takes in the repetition and, within a role, the measured ones first; the rest are named as unlit.
- **Contraction type, computed.** Each muscle's length change comes from the joint angles through its moment arm at each
  joint it crosses (typical sizes, drawn), the quadriceps' from the kneecap's glide and the calf's from the calcaneal
  tendon's lever (both computed on this body), fibularis longus's and tibialis posterior's plantarflexion arms measured
  (12.8 and 8.0 mm, Klein, Mattys and Rooze 1996, in vitro, through a review of it; the paper not opened), so they shorten
  with the calves in the heel raise; shortening while working is concentric, lengthening eccentric, neither isometric, for
  the stabilisers too (the squat's tibialis anterior shortens, the hinge's latissimus lengthens as the shoulder flexes
  under the hanging bar); an antagonist lengthening is "stretched, quiet". The trapezius is an upward rotator of the
  shoulder blade in every exercise: in the chin-up, as the blade turns down, it lengthens while it works (eccentric),
  the rhomboids shorten. The phase captions list who does what.
- **Muscle physics** (`hill.ts`, written here). A Hill-type muscle: active force–length exp(−(l − 1)²/0.45), passive
  force–length rising from the optimal length, force–velocity Hill's hyperbola shortening (a = 0.25) and a plateau of
  1.5 F₀ lengthening, maximum speed 10 lengths a second: generic constants (Thelen 2003, Zajac 1989; not opened, named
  `_DRAWN`). The featured muscle's operating point moves along both curves as it plays; its fibres are taken as long as its
  belly, so the strain shown is smaller than a pennate muscle's real fibre strain. Muscle keeps
  its volume (Wakeling et al. 2020, Front Physiol, open access: nearly incompressible), so the bulge of each muscle that
  changes length or works is computed from that change and from its activation (the field of a muscle's action, above). The optimal
  length: the vastus lateralis's at 50° of knee flexion (Chen, Sanchez, Schnitzer and Delp 2016, J Biomech, open access:
  resting sarcomeres near optimal at 50°, longer at 110°), so standing it is on the short side and at the squat's bottom
  (85°) just past the plateau; the other featured muscles are taken as optimal at the start pose (drawn). The muscle
  physics follows the Flexodeal papers; Flexodeal itself (LGPL-2.1) is not shipped, linked or run.
- **Joint moments** (squat, hinge): quasi-static, 70 kg, from Winter's segment proportions (after Dempster; not opened)
  on this body's joint centres: the knee and hip extensor moments each side as the body goes down.
- **Teaching.** Agonist, antagonist, synergist, fixator (OpenStax A&P 2e 11.1); reciprocal inhibition (with a way down to
  the spinal cord scene); open and closed chains; length–tension and force–velocity (eccentric stronger and cheaper:
  Duchateau and Enoka 2016; Abbott et al. 1952); Henneman's size principle (OpenStax 10.4, and the fascicle scene); DOMS
  after eccentric work. Where a claim's source was not opened the file says so.
- **Exercises that work it** (`movekit.ts`): each muscle's card lists a few exercises from the MoveKit exercise database
  (711, CC BY 4.0: "Exercise data by MoveKit, CC BY 4.0"), as main group or helper, with equipment, trimmed to names,
  groups, equipment, mechanic and movement pattern by `pipeline/movekit/trim.py` (`web/src/bodymotion/movekit.json`, 37 kB,
  loaded only when a card asks). Only exercises that load the muscle are listed: MoveKit's `mechanic` is null for pure
  stretches, mobility drills and cyclical cardio, and those are left out, with rows it tags Stretch or Mobility, tests and
  range-of-motion checks (by name: the Thomas test is a length test of the hip flexors) and one row we read as mis-tagged
  (Ankle Eversion under Calves: eversion is the fibularis muscles'); the card counts what it left out. Its 16 groups are mapped onto this app's muscles (`GROUPS`); a broad group (Back, Core, Shoulders, Forearms) is
  said to be a group. MoveKit's media, pages and coaching text are not used (they are outside its open licence). Where
  its tags differ from EMG the curated exercises follow EMG: MoveKit tags the push-up's triceps as a helper, while Su 2026
  measured it the most active of the three prime movers.
- **Quiz.** "Muscles in exercises: who does what" in the muscular view: prime movers, antagonists, stabilisers and
  contraction types in the nine exercises.
- **Not done, said plainly.** No lunge or step-up (above). The spine is rigid (no lumbar flexion in the hinge, no
  thoracic movement in the press). Moment arms are typical sizes, not this body's. The EMG time course is drawn, not
  recorded; most levels are roles, not measurements. The female body is given the same angles.

### Motion of the body: nerve signals

The limbs now move after the signals (a `limbs` track, joint centres from gait.ts's `side`; the limb bones are fetched,
not drawn): the right arm reaches in touch-and-reach (drawn 60° at the elbow, minimum jerk); in the knee jerk the right leg
is posed as if seated (drawn) and its lines carried into that pose, and knee-extension force begins 62.6 ms after the tap and peaks
149.8 ms later (Dixon and Howe 2005), about 8° for a drawn 2 m/s tap (Tham 2013); in the withdrawal reflex the right leg
lifts at hip, knee and ankle (drawn angles). The electromechanical delay, about 45 ms, is worked out from two groups'
latencies. The knee jerk also sends the spindle's report up the posterior spinocerebellar tract to the right cerebellum,
ending in its anterior lobe (the anterior quadrangular lobule; the paramedian, biventral lobule is lit too), not the tonsil,
and the biceps' motor neurons sit at C5–C6. The knee jerk's synapse is now drawn at L4 (as the cord and spindle scenes
draw it; the reflex is L2–L4, chiefly L3–L4). A sixth state, **06 Upper against lower motor neuron lesions**, sends the same
command, tap and stroke of the sole four times: normal (one knee jerk; the big toe flexes, down-going); an upper motor
neuron lesion in the internal capsule in its first hours to days (shock: the command stops, the Ia volley arrives and no
motor neuron answers, the limb flaccid, the toe still); the same lesion days to months later (the reflex released and
repeating: hyperreflexia and a drawn clonus; the big toe goes up, the Babinski sign); and a lower motor neuron lesion, the
femoral nerve cut in the thigh (command and Ia volley both stop at the cut: no knee jerk; the plantar response stays
flexor). The big toe is turned at its metatarsophalangeal joint by a `part` limb whose region is the toe alone (its angle,
40° up or 10° down, and its timing are drawn); the readout shows its angle. Text: an anterior horn or root lesion at one
segment only weakens the knee jerk, since the quadriceps pool spans L2–L4. Sources opened: Gong et al. 2025 (spinal
shock resolving over days to months), Qu et al. 2020 (the Babinski sign in 33% of 351 people in the first week after
stroke, not always present in the first hours). Its quiz is "Upper and lower motor neuron lesions". A seventh state,
**07 Cord hemisection (Brown-Séquard)**, cuts the right half of the cord at a drawn height (about T10): a tuning fork on
both soles (the right leg's signal stops in the right gracile fasciculus, the left one's reaches the right cortex), a
pinprick on both soles (the right foot's crosses below the cut and is felt; the left foot's crosses into the right
spinothalamic tract and stops) and a command to each leg (the right one stops in the right lateral corticospinal tract),
then the legs' skin is coloured for what is lost (purple: vibration and position, right; red: pain and temperature,
left). Sources opened: Moskowitz and Schroeppel 2018, patient.info. Its quiz is "Cord hemisection (Brown-Séquard) and
the long tracts". The afferent fibre speeds now come from one shared table, `bodymotion/fibres.ts` (Henley Table 21.1:
group I 80–120 m/s, group II 35–75 m/s: the classical cat values), used by this motion and the muscle spindle scene alike. The spindle scene sets its Ia and Ib beside the human α motor speed, so it shows them with the human group I speeds instead (the fastest muscle afferents, 54.7 m/s in the tibial to 74.7 m/s in the median nerve: Macefield, Gandevia and Burke 1989, `HUMAN_GROUP_I` in the same file), naming the cat's 80–120 beside them and marking group II and gamma as cat values. Where one part is lit more than once in a state, its colours are now merged into one track
(one shader slot a part).

Open **Nervous system** (`#nervous`) and press play: signals travel as pulses along the atlas's own nerves and spinal
tracts, sensory (afferent, cyan) up to the brain and motor (efferent, orange) down from it, inhibitory (violet) inside
the cord, and the muscles they reach light up as walking lights its muscles (orange contracting, blue told to relax);
the thalamus and the sensory and motor cortex light as a signal arrives. The view now shows the target muscles faintly
(biceps and brachialis, quadriceps, hamstrings: `only` in study.ts), which loads the muscular file in this view.
`web/src/bodymotion/nerves.ts`, on the path engine above. Every state is labelled **schematic**.

- **The five states.** 01 touch and reach (right middle fingertip, median nerve, Aβ, dorsal column–medial lemniscus,
  crossing in the medulla, left thalamus and postcentral gyrus; then left precentral gyrus, corticospinal tract crossing
  at the pyramids, anterior horn at C5–C6, musculocutaneous nerve, biceps); 02 the knee jerk (Ia afferent up the femoral
  nerve, one synapse in the anterior horn at L4, back to the quadriceps; a collateral through an inhibitory interneuron to
  the hamstrings; the dorsal column to the cortex, which hears of it after the reflex has been sent); 03 the withdrawal
  reflex (a tack under the right sole: Aδ up the tibial and sciatic nerves, interneurons, right hamstrings contract and
  quadriceps relax, the left quadriceps contracts: crossed extensor; pain crosses in the cord and climbs the left
  spinothalamic tract); 04 touch and pain, fibre by fibre (one pinprick carried at once by Aβ, Aδ and C fibres: touch,
  first pain, second pain); 05 the knee jerk phase by phase (five phases, 3.5 s each; the quiz is asked on it).
- **The lines.** Centre lines (paths.ts) of the digital, median, musculocutaneous, femoral, sciatic, tibial and medial
  plantar nerves and of the trunks and roots of the brachial plexus; in the cord, of the atlas's cuneate and gracile
  fasciculi, lateral spinothalamic and lateral corticospinal tracts and its grey horns (each modelled as one mesh for
  both sides, so each side is taken from its own half). Drawn: everything inside the brainstem and brain (the atlas has
  the nuclei and gyri but not the medial lemniscus, internal capsule or decussations as tracts), the lumbar and sacral
  roots in the canal, the heights of segments L4 and S1 above the conus, the hand and leg areas of the gyri (by a stated
  rule), and the last link from a nerve into its muscle.
- **Speeds and times.** Fibre ranges from Henley, *Foundations of Neuroscience*, Table 21.1 (Aα/Ia 80–120, Aβ 35–75,
  Aδ 5–30, C 0.5–2 m/s); the value used inside each range is a named `_DRAWN` choice. Motor axons: measured motor
  conduction velocities (median 57.8, tibial 50.1 m/s: Alanazy et al. 2020), used for the musculocutaneous and for the
  femoral and sciatic nerves as stand-ins. The corticospinal speed is worked out from the central motor conduction time
  (7 ms to the arm, 14.5 ms to the leg: Jaiser et al. 2015) over this body's drawn path. Synaptic delay 0.5 ms at the Ia synapse and the neuromuscular junction, the textbook figure (a chemical synapse takes at least about 0.3 ms: Kandel, Principles of Neural Science, Table 8-1; the Synapse scenes give 0.15 ms for a fast cerebellar synapse at 37 °C, Sabatini and Regehr 1996). Speeds of second- and third-order neurons inside the cord and brain are drawn (30 m/s).
  Each time is a length measured on this body over a speed, plus the synapses; the readout lists them, and sets the
  computed knee-jerk latency beside the measured one (17.7 ± 3.7 ms in young adults: Khatun et al. 2025) and the
  computed withdrawal beside the measured RIII window (90–150 ms: Rhudy and France 2011).
  On the male body: fingertip to cord 1054 mm, touch in the cortex in 27 ms, sharp pain (Aδ) 79 ms, dull pain (C)
  about 1.06 s; knee jerk, tap to quadriceps 19.8 ms (Ia 581 mm, motor axon 578 mm); tack to hamstrings 92 ms, the pain
  felt at 102 ms. The female body's lines are shorter (fingertip to cord 938 mm).
- **Time scale.** Real signals are far too fast to see (an arm's length in about 15 ms), so every state is slowed by a
  stated factor: touch and reach about 200 times with each step held at least 2.2 s and the decision not to scale; the
  knee jerk 250 times; the withdrawal 100 times; fibre speeds 12 times (the C fibre still takes many seconds).
- **What is not shown.** The limbs move only after the signals have passed (see above): the kick is timed and sized from measurements, the reach and the withdrawal are drawn; the lines stay where they lie at rest. One pulse
  stands for a volley in many axons; the dots are drawn far larger than axons. The spinal interneuron circuits are drawn as one or two synapses.
  In the withdrawal the leg bends at the hip, knee and ankle, but only the hamstrings are lit as the flexors (the hip flexors and tibialis anterior also act). The speeds inside the brain are not from a source.
- **Quiz.** "Nerve signals: pathways and reflexes" (nervous view): the phases of the knee jerk, and the nerves, tracts and
  areas the signals use.

### Motion of the body: reproduction

Open **Reproductive system** (`#reproductive`) and press play. What it shows depends on the body: the female body has the
menstrual cycle, the male body the hormone axis and the path of sperm. The view now also shows the hypothalamus and the
pituitary, faint (below half opacity, so the view still frames the pelvis), which loads the nervous and endocrine files.
`web/src/bodymotion/reproduction.ts`, on the path engine above. Every state is labelled **schematic**.

- **Female: 01 Menstrual cycle, 28 days** (2 s a day). GnRH dots go from the hypothalamus to the anterior pituitary; FSH and
  LH dots from the pituitary to both ovaries; oestradiol and progesterone dots from the right ovary back to the hypothalamus
  and pituitary (the feedback) and to the uterus. The number of dots stands for the level. The hypothalamus, pituitary,
  ovaries, tube and uterus are lit by what they are doing (the uterus red while bleeding, then by the thickness of its
  lining; the right ovary pink with oestradiol, then yellow with the corpus luteum's progesterone). On day 14 the egg leaves
  the right ovary, is taken up by the fimbriae, is held about 72 h in the ampulla and reaches the uterus about 80 h after
  ovulation (Croxatto 1978), along the centre line of this body's uterine tube. Graphs: FSH, LH, oestradiol and progesterone
  (textbook shapes, each scaled to its own peak, placed on cited days: ovulation day 14, the LH peak 16.5 h before it (WHO
  1980), the corpus luteum's 10 to 12 days) and the functional layer of the lining (the endometrium scene's two thicknesses).
  Seven phases: menses; follicular phase (negative feedback, atresia); high oestradiol switches to positive feedback; the
  LH surge; ovulation; luteal phase; the corpus luteum fails.
- **Female: 02 If the egg is fertilised** (days 12 to 31, 2 s a day): sperm reach the tube (30 min to 2 h, live 3 to 5 days),
  fertilisation in the ampulla, cleavage on the way down (a morula in the uterus about 3 days after fertilisation), the
  blastocyst free in the uterus, attachment about 6 days after fertilisation (drawn, between Carnegie stage 4's 5 to 6
  days and the scenes' 6 to 7) with hCG rising from then, first in the urine 8 to 10 days after ovulation (Wilcox 1999,
  marked on the graph), which rescues the corpus luteum: progesterone stays up and there is no menses. In both female
  states the scanned ovaries (an older woman's) are enlarged to the measured mean at 20 (7.7 mL, Kelsey 2013), and the
  right one grows with its dominant follicle to about 16 mL at ovulation (worked out: ovary plus a 25 mm sphere).
- **Male: 01 Hormones: one LH pulse** (119 min, the mean interval in men sampled every 10 minutes: Spratt 1988; shown in
  24 s). GnRH, then LH to the Leydig cells (testosterone, peaking about 40 min after LH: Spratt) and FSH to the Sertoli cells
  (inhibin); testosterone and inhibin feed back on the hypothalamus and pituitary.
- **Male: 02 Sperm: made and carried** (uneven): the testis about 64 days (OpenStax) in 12 s, so about 76 days
  to the ejaculate (worked out; heavy-water labelling, Misell 2006, measures 64 ± 8 days from the last DNA synthesis before
  meiosis to the ejaculate, a shorter span), the epididymis 12 days in 8 s, emission and ejaculation (seconds, drawn) in 15 s. The line is the centre
  lines of this body's ductus deferens, ejaculatory ducts and urethra; seminal vesicle fluid (about 60 %) and prostatic
  fluid join it; the readout gives the shares (sperm 5 %, the rest by difference) and the WHO lower reference limits.
- **Male: 03 Erection and ejaculation (schematic)**: a diagram by colour only, not to time scale (30 s); the penis does
  not change shape. In order: sympathetic tone at rest (noradrenaline, α1, T11–L2); the parasympathetic signal (S2–S4,
  pelvic splanchnic and cavernous nerves, green dots on a drawn path beside the prostate: this atlas body has no such
  nerves) releasing nitric oxide; NO → soluble guanylyl cyclase → cGMP → protein kinase G, the smooth muscle relaxes, the
  deep arteries light and the corpora fill (red; the corpus spongiosum less); veno-occlusion, the venules pressed against
  the tunica albuginea (the deep dorsal vein dims; the ischiocavernosus squeezes the crura); PDE5 and its inhibitors (they
  need the nerve's NO; never with nitrates); emission (sympathetic, T11–L2: ductus, seminal vesicles, prostate, the
  bladder neck shut); ejaculation (pudendal, S2–S4: the bulbospongiosus pulsing about 0.8 s apart, as in the sperm
  state); detumescence (noradrenaline, PDE5). A plot gives three drawn shapes (NO and cGMP, blood held, venous outflow),
  and the readout the chain in words. Mechanism: OpenStax A&P 2e, 27.1 (quoted in `reproduction.ts`); segments: Fowler,
  Griffiths and de Groat 2008 (as `urinary.ts`); it agrees with the corpus cavernosum's description and the receptors
  scene's cGMP chain, which the "cGMP relaxes the smooth muscle" phase opens under the microscope. Ten glows (shader slots).
- **Under the microscope.** Some phases carry a button under their caption ("Under the microscope: Ovary – follicle and
  egg" and so on): it takes the first step down the zoom ladder from the structure the phase is about (`deeper` on a
  `MotionPhase`, a reference; the scene comes from `entryFor` in `zoom.ts`, or a scene named as `µ:key`), with the ladder's
  rungs and its Back, so the ovary goes to the follicle (whose own motion is ovulation), the uterus to the endometrium,
  the testis to the seminiferous tubules, the epididymis to the sperm cell, the conceptus to the embryo and the placenta.
  Any motion of the body can use it; `checkMotion` checks that the reference names something.
- **What is drawn.** The hormones' lines through the blood (straight, bowed forwards, gland to target: in life they go by
  the veins, the heart and the arteries, in about a minute) and their travel time on screen (1.3 s, not to the time scale);
  the shapes of every hormone curve; GnRH in a woman (not measurable); the path through the testis and epididymis; when
  the egg is taken up (minutes, not sourced); the ampullary–isthmic junction (62 % along the tube). The broad ligament and
  mesovarium are hidden while the female states play, so that the ovary and tube can be seen. The atlas's ovaries are
  small (an older woman's): while a female state plays they are enlarged (keys, put back after) to a young woman's size. The bulbourethral glands are modelled (see "Gut and male pelvis: parts added") but take no
  part in the motion. The lining is inside the uterus and cannot be
  seen: the uterus is coloured instead. The check script builds this motion for both bodies.
- **Quiz.** "Menstrual cycle: hormones, ovary and uterus" (female) and "Sperm: made, matured and carried" (male), each
  asking which phase is on screen and what comes next.

### Motion of the body: hormones

Open **Endocrine system** (`#endocrine`) and press play: a gland lights as it secretes, its hormone leaves as dots that
ride this body's own vessels (the routes of "blood round the body": out by the gland's nearest vein, through the right
heart, the lungs and the left heart, out by the artery nearest the target), the organ it acts on lights as it arrives,
and the signal that closes the loop travels back (violet for negative feedback). The view now also shows the liver,
the duodenum, the kidneys, the heart and the great vessels faintly (`only` in study.ts; the vessels and kidneys are
already loaded by the opening view), and the uterus on the female body. Skeletal muscle, fat and bone are not drawn in
this view: their places (the thigh, the belly, the femur) are marked by still grey dots. `web/src/bodymotion/endocrine.ts`.
Every state is labelled **schematic**.

- **The states.** 01 blood glucose after a meal (glucose absorbed by the portal vein; the incretins GIP and GLP-1 from
  the gut to the islets, their curve drawn, the incretin effect two to three times, Nauck and Meier 2018; insulin from the beta cells to
  the liver first, then muscle and fat; glucagon when fasting; with a link in the text to the islet under the
  microscope); 02 stress (the sympathetic nerve to the adrenal medulla and adrenaline to heart, liver and muscle; CRH by
  the portal vessels, ACTH, cortisol to liver, muscle and fat, cortisol's feedback on hypothalamus and pituitary);
  03 the thyroid axis (iodide trapped; TRH, TSH, T4 and T3 to liver, heart and muscle; feedback); 04 calcium (PTH to bone
  and kidneys, calcitriol from the kidney to the gut, feedback; calcitonin when calcium is high; and, in words only, a
  calcium that stays high: primary hyperparathyroidism with PTH high, or a cancer's PTH-related peptide with PTH
  suppressed, and bone metastases, from Merck, Hypercalcemia); 05 water (ADH carried
  down the stalk by neurosecretion, to the collecting ducts; a drink ends it); 06, female body only, oxytocin (positive
  feedback in labour; let-down).
- **The graphs.** Glucose passes through healthy people's measured fasting level, peak and time to peak (Freckmann et
  al. 2007, continuous monitors), with the normal range 70–100 mg/dL (OpenStax 17.9); insulin secretion starts at the
  measured basal 5.4 nmol/h and its drawn bump is scaled so that the 4 h after the meal secrete the measured 63 nmol
  (Polonsky et al. 1988). The cortisol peak is placed inside the 21–40 min window of a meta-analysis (Dickerson and
  Kemeny 2004). Calcium has the normal range 8.8–10.4 mg/dL; osmolality the ADH threshold 280 mOsm/kg and the normal
  285–295 (MSD Manual; Armstrong and Johnson 2018, from Robertson 1973). Everything else on the graphs is drawn and the
  axis says so; the thyroid, calcium and oxytocin states have a drawn time axis. Half-lives (adrenaline, TSH, ADH,
  oxytocin), the iodine intake and the oxytocin pulses are from opened sources (Goldstein 2010, Odell 1967, Fabian 1969, Baumann and Dingman 1976, MSD Manual, Uvnäs Moberg 2020).
- **Time scale.** The graphs are speeded up hundreds of times (the meal: 3.5 h in 42 s), but a hormone reaches any organ
  in about one circulation time (about a minute at rest), which at that speed would be instant: so each dot is drawn
  crossing the body in a few seconds at one drawn speed, and stands for hormone secreted over a stretch of the graph.
  Each state's note says this. The number of dots follows the graph (fewer while secretion is low).
- **What is drawn.** The hypophyseal portal vessels, the pituitary stalk and the nerves (sympathetic to the adrenal;
  from the cervix and the nipple) are drawn lines through landmarks; the last link from an artery into a target and from
  a gland into its vein is a straight drawn link. The colour of a lit organ follows its curve, drawn.
- **Quiz.** "Hormones: glands, targets and feedback" (endocrine view): the phases of the stress axis, and each gland and
  target by what it does.

### Motion of the body: blood pressure control

Open **Blood pressure control** from the list of organs (Explore) — or reach it from the Circulatory view's quiz topic
"Blood pressure: the baroreflex and RAAS" — and press play. `web/src/bodymotion/pressure.ts`. Three states, all labelled
**schematic**:

- **01 Standing up: the baroreflex** (30 s, real time). Blood pools in the legs, stroke volume falls, the pressure dips;
  the carotid sinus (by the glossopharyngeal nerve, cell bodies in the petrosal ganglion) and the aortic arch (by the
  vagus, nodose ganglion) fire less; the nucleus of the solitary tract lets go of its hold on the sympathetic drive and
  stops exciting the cardiac vagal neurons of the nucleus ambiguus; the SA node speeds up, the ventricle contracts
  harder and the arterioles narrow, and the pressure is back within the measured 15 s.
- **02 A rise in pressure** (30 s, real time): the same machinery the other way, ending with baroreflex resetting.
- **03 Low blood volume: renin, angiotensin, aldosterone, ADH** (3 h 20 min, speeded up about 250 times): the juxtaglomerular
  cells of the afferent arteriole, the macula densa, β₁ drive; angiotensinogen from the liver; ACE on the endothelium of
  the pulmonary circulation; angiotensin II's six actions; aldosterone from the zona glomerulosa (hours, through a
  nuclear receptor) and ADH from the posterior pituitary.

**Computed, not drawn:** mean arterial pressure (MAP = DP + ⅓(SP − DP)), cardiac output (rate × stroke volume) and total
peripheral resistance (MAP − RAP = CO × TPR, in mmHg per L/min, with the right atrial pressure RAP held at 3 mmHg;
before this was MAP / CO, about 3 % higher) are worked out live from the pressure, rate and stroke-volume
curves and shown in the readout. Those curves themselves are a drawn example, kept inside published limits: the dip on
standing stays inside the 20/10 mmHg that would make it orthostatic hypotension, the rate rises by 15 a minute, and
300–800 mL pools in the legs (StatPearls, Orthostatic Hypotension). Half-lives (renin 10–15 min, angiotensin II under a
minute) and the whole pathway are StatPearls (Physiology, Baroreceptors; Physiology, Renin Angiotensin System;
Physiology, Mean Arterial Pressure; Physiology, Systemic Vascular Resistance). **Drawn or marked, because the atlas has
them not:** the carotid sinus (drawn where the internal carotid leaves the common carotid), arterioles, the
juxtaglomerular apparatus, the macula densa, and ACE on the pulmonary capillary endothelium. Nerve signals are drawn
crossing the body in about a second; in life the loop closes within a beat.

### Motion of the body: acid–base and the control of breathing

Open **Acid–base and the control of breathing** from the list of organs — or the Respiratory view's quiz topic
"Acid–base: buffer, chemoreceptors, compensation" — and press play. `web/src/bodymotion/acidbase.ts`. Six states, every
one of them **one breath long and in real time**, with the air itself moving along the airway by the same stream the
breathing motion uses (`airflowTrack`, airflow.ts) at that state's own rate and depth:

- **01 The bicarbonate buffer:** CO₂ + H₂O ⇌ H₂CO₃ ⇌ H⁺ + HCO₃⁻, carbonic anhydrase in the red cell, the chloride shift,
  the Haldane and Bohr effects, and the shares carried each way (70 % bicarbonate, 20 % carbamino, 7–10 % dissolved:
  OpenStax 22.5).
- **02 The control of breathing:** the preBötzinger complex, the dorsal and ventral groups and the pontine groups, the
  phrenic nerve (C3–C5) to the diaphragm, central chemoreceptors reading the CSF pH, the carotid bodies (cranial nerve
  IX, about 15 % of the drive) and aortic bodies (cranial nerve X), oxygen's own drive below about 60 mmHg, and the
  Hering–Breuer inflation reflex up the vagus.
- **03–06 The four disorders:** respiratory acidosis (acute and chronic), respiratory alkalosis, metabolic acidosis with
  Kussmaul breathing, and metabolic alkalosis after vomiting.

**Computed, not typed in.** Every pH is Henderson–Hasselbalch, pH = 6.1 + log₁₀(HCO₃⁻ ÷ (0.03 × PaCO₂)), computed live
and drawn as a whole curve of pH against PaCO₂ with the state's own point marked. Each state's PaCO₂ follows from its own
breathing by the alveolar ventilation equation, PACO₂ = 713 × V̇CO₂ ÷ V̇A, with the body's CO₂ output fixed so that
breathing.ts's resting breath (15 a minute, 0.5 L, 150 mL dead space) gives exactly the 40 mmHg the rest of the app
shows; the rate of each state is the drawn choice and its **depth is then computed** from the PaCO₂ that disorder is
defined by. The bicarbonates come from published compensation rules: +1 mmol/L per 10 mmHg acutely and +4 chronically
(respiratory acidosis), Winter's formula 1.5 × HCO₃⁻ + 8 ± 2 (metabolic acidosis, with ketoacidosis as the example:
pH < 7.3, HCO₃⁻ < 18), and 0.7 × HCO₃⁻ + 20 ± 5 (metabolic alkalosis). Time scales are stated throughout: buffers in
seconds, the lungs in minutes to hours, the kidney in days. **Drawn or marked:** the carotid and aortic bodies, the
central chemoreceptors on the ventral medulla, the preBötzinger complex, the phrenic nerve, and the red cell.

### Motion of the body: urine

Open **Excretory system** (`#excretory`) and press play: blood into the kidneys, urine through the calyces and pelvis, a
peristaltic wave carrying each bolus down the ureter, the bladder filling, and the micturition reflex emptying it.
`web/src/bodymotion/urinary.ts`, on the path engine above. Every state is labelled **schematic**; each note says what is
measured. The view now also shows, faintly, the pelvic splanchnic, hypogastric and pudendal nerves, the inferior
hypogastric plexus, the cord's anterior horn and central canal, and the pons (`only` in study.ts), which loads the nervous file.

- **01 Kidneys at work** (real time: one cycle is the interval between ureteral waves, 60 / 4.7 s). Blood rides the renal
  arteries and their intrarenal branches in, and the intrarenal veins and renal veins out, at one kidney's flow over the
  cross-section measured on each mesh (19.0 % of the resting cardiac output of 5.25 L/min, 996 mL/min: OpenStax table 20.3's shares applied to the heartbeat's own output, the one number circulation.ts, urinary.ts and pressure.ts share; OpenStax 25.5's "21 percent" of 5 L/min gives 1,050, about 5 % more; kept between 2 and 60 cm/s). Urine trickles through
  the minor and major calyces and the pelvis (a drawn 6 mm/s), then a ring of narrowing (`deform`, radial, on three straight
  pieces of each ureter) runs down at 3.8 cm/s with a bolus (a pulse) just ahead of it into the bladder. Rate 4.7 a
  minute and peak 19.8 mmHg measured in people, speed measured in dogs (Kondo 1969); the wave's shape is drawn; the two
  ureters do not keep step (drawn). Readout: renal blood flow, GFR (125 mL/min male, 105 female, and their ranges), the
  daily filtrate (180 / 150 L), urine, its concentration, the share reabsorbed, the wave, the bolus (urine flow ÷ waves ÷ 2,
  worked out), this body's ureters, and the hours to the first urge.
- **02 Filling and emptying** (about 4.8 h of life in 42 s, uneven; the scale sentence gives each stage). The bladder grows
  from 50 to 350 mL and empties (its radius as the cube root of the volume over the volume measured on this mesh, kept
  between drawn limits); the detrusor is blue while relaxed and orange while it contracts; the internal and external
  sphincters are coloured patches on the urethra (orange shut, green open; the male's modelled external sphincter is not yet used). Nerve signals as pulses
  (one side only): stretch afferents in the pelvic splanchnic nerves into the sacral cord and up a drawn line in the
  central canal to the periaqueductal grey and the pons; the guarding reflex (sympathetic T11–L2 by the hypogastric
  nerve; somatic S2–S4 by the pudendal nerve); then the pontine micturition centre down the cord and the parasympathetic
  outflow (S2–S4) to the detrusor, while the pudendal and sympathetic signals stop. The pons glows when the centre fires.
  Volumes: first urge 150 mL, held to 300–400, capacity 500–600 (OpenStax 25.2); emptying 21 ± 13 s across mammals above
  3 kg (Yang 2014, animals). Pathways and transmitters: Fowler, Griffiths and de Groat 2008. A graph of the volume.
- **03 Plenty of water (low ADH)** and **04 Short of water (high ADH)**: state 01 at two flows. The day's solutes are taken
  as OpenStax's least volume at the highest concentration (0.5 L × 1200 mOsmol/L = 600 mOsmol); after a large drink the
  urine at 100 mOsmol/L (OpenStax: 50–100 at the dilute end) would carry them in 6 L a day (a rate, while it lasts); short
  of water, 0.5 L a day at 1200 mOsmol/L. The bolus and the time to the first urge follow (worked out); the wave rate is
  kept (in dogs it rises with flow, said in the constant's comment). The dots are pale with plenty of water and dark amber when short. Renin, angiotensin II and
  aldosterone are given in words and as "up" only: no number for them was opened.
- **05 Blood to urine, phase by phase** (ten phases of 4 s; the quiz is asked on it): renal artery; filtration (55 − (15 +
  30) = 10 mmHg); proximal tubule (67 %); loop of Henle (300 to 1200 mOsmol/kg); distal tubule; collecting duct and ADH;
  the ureter; filling and guarding; the pons; micturition. The kidney is lit gold in the cortex's phases and blue in the medulla's, since both lie under its capsule (the nephron itself
  is microscopic: its phases send her to "Glomerulus: a real piece", "Nephron" and "Bladder wall, empty and full"); a
  graph of the fluid still in the tubules, as litres a day (OpenStax's shares of the filtrate).
- **What is drawn, said in the notes.** The wave's shape; the trickle speed in the calyces; the bladder's growth is uniform
  (a real bladder changes shape) and it may touch its neighbours when full; where the sphincters sit (the external 3.5 cm
  below the bladder neck in the male, halfway along the female urethra); the nerve paths inside the cord and brainstem,
  the segment heights and the signal timing (every signal takes 1.6 s on screen); the pyramids cannot be lit (19 meshes,
  more than the shader's slots) and lie under the capsule, so the whole kidney is lit instead. The nephron times are from rats (Hayslett 1967).
- **Shader slots**: kidneys at work 6, filling and emptying 6 (the pons is two meshes), phase by phase 13.
- **Quiz.** "Urine: kidneys, ureters, bladder, reflex" (excretory view).

### Motion of the body: lymph

Open **Lymphatic system** (`#lymphatic`) and press play: lymph from the limbs, the head, the chest and the gut through
the atlas's node groups, up the thoracic duct to the left venous angle, and by the right lymphatic duct to the right.
`web/src/bodymotion/lymph.ts`. Every state is labelled **schematic**. The view now also shows, faintly, the internal
jugular, subclavian and brachiocephalic veins, the superior vena cava and the aorta (`only` in study.ts).

- **The lines are drawn.** The atlas has 164 lymphatic structures (node groups, tonsils, spleen, thymus) but no lymph
  vessels, no thoracic duct and no cisterna chyli. In the limbs the lymph runs beside the great saphenous and basilic
  veins (their centre lines, moved 6 mm forwards: the superficial collecting vessels accompany them), then from node group
  to node group in the textbook order (leg: superomedial superficial inguinal, proximal deep inguinal, medial external
  iliac, intermediate common iliac, lateral aortic; arm: cubital, lateral, central and apical axillary; head:
  submandibular, jugulodigastric, inferior deep lateral cervical; chest: tracheobronchial, paratracheal; gut:
  juxta-intestinal and central superior mesenteric, pre-aortic). The cisterna chyli is a drawn point behind and right of
  the top of the abdominal aorta; the thoracic duct is drawn halfway between the thoracic aorta and the azygos vein, then
  over to the left venous angle. The venous angles are where the atlas's internal jugular and subclavian veins meet.
- **Numbers.** 20 L of plasma leak out a day, 17 L are taken back, 3 L return as lymph (OpenStax 21.1; about 2 mL a
  minute, worked out); 500–600 nodes. Lymph speed 0.9 cm/s in the legs and 0.8 in the arms, packets 0.4 and 1.3 a minute
  (Rasmussen et al. 2010, near-infrared imaging of 24 healthy people lying still). In the trunks and duct the leg's speed
  is used (drawn), and each node group holds the lymph a drawn 8 s.
- **01 Lymph back to the blood** (a minute shown in 12 s: five times faster than life), **03 Chyle after a fatty meal**
  (the same, the gut's lymph milky white, the mesenteric nodes lit; the phases send her to "Intestinal villi"), **02
  Muscle pump and breathing** (real time: four strides of the young men's or women's comfortable stride, 1.07 or 1.03 s, Fukuchi 2018, and one breath, 14.0 (men) or 14.6 (women) a minute, inside
  OpenStax's 12–18, breathing in for a third: the leg lymph moves while the calf squeezes and the duct's while the chest
  breathes in. The body walks, as in walking (the limb bones are loaded faintly in the Lymphatic view, the joints being
  measured on them), the leg lymph is carried with the legs, and the calf's push follows its recorded EMG (gastrocnemius,
  Van Criekinge 2023); the size of the push and the breath's are drawn) and **04 Lymph, phase by phase** (eight phases of 3.5 s, one packet
  from the left foot to the left venous angle, the inguinal nodes and the veins lit in turn; the quiz is asked on it).
- **Quiz.** "Lymph: tissues back to the blood" (lymphatic view).

### Motion of the body: temperature

Open **Skin** (`#skin`) and press play: the hypothalamus as a thermostat, and what the skin, the sweat glands, the
skeletal muscles and the thyroid do when the core is too warm, too cold, or when a fever moves the set point.
`web/src/bodymotion/thermo.ts`, on the path engine above. Every state is labelled **schematic**; both bodies. (Walking,
which the Skin view used to carry, is under Muscular and Skeletal.)

- **01 Too hot (exercise)** (rest 5 min, exercise 55, recovery 30, all drawn: 90 min in 40 s). Warm-sensor signals
  (orange) climb from the skin of the forearm and thigh to the preoptic hypothalamus; sympathetic cholinergic signals
  (green) go to the sweat glands and the skin's vessels; sweat droplets leave the forehead, chest, belly and back and
  vanish (evaporation); the whole skin flushes. Graphs: the core against the set point and the normal range, and the sweat
  rate and skin blood flow. Readout includes the heat the sweat would carry off if it all evaporated (sweat rate × 2426 J/g,
  worked out).
- **02 Too cold** (45 min, then 3 weeks of the thyroid's part, uneven, both drawn). Cold-sensor signals; sympathetic
  noradrenergic signals (violet): the skin pales (vasoconstriction) and the arrector pili contract; motor signals down
  the cord and the femoral nerves (shivering, lime); brown fat in words only (the infant's, between the shoulder blades:
  an adult keeps little, and this adult body has none drawn); then TRH, TSH and T3/T4 (gold) for the long term. Graphs:
  core, skin blood flow, shivering (a drawn share of its peak).
- **03 Fever** (11 h drawn, in 44 s). Pyrogens (yellow) from a drawn site in the chest to the hypothalamus; PGE2 raises
  the set point to a drawn 39 °C; while the core is below it, pallor and shivering (the chills); the plateau; the crisis
  when the set point falls (flushing and sweating); back to normal. The graph is the set point against the core, with
  fever (38.3 °C) and danger (40 °C) marked. The quiz is asked on this state.
- **Numbers and sources.** Core 36.5–37.5 °C, 60 % of metabolic energy as heat, heat lost at rest by radiation 60 %,
  evaporation 20, convection 15, conduction 3, thermoneutral about 84 °F (OpenStax A&P 2e 24.6); insensible sweat 500 mL a
  day, 0.7–1.5 L/h when active, the digits and nose pale most (5.3); arrector pili and insulation (5.2); TRH, TSH, the
  calorigenic effect (17.4); NSAIDs and prostaglandins (21.2; in fever, Ricciotti and FitzGerald 2011); sympathetic fibres to sweat glands release ACh, the exception (15.1); pyrogens (LPS; IL-1, IL-6, IFN-γ, TNF), PGE2, pallor,
  shivering, the crisis, superantigen fevers above 42 °C (OpenStax Microbiology 17.5); 2–4 million eccrine glands, the
  preoptic area, acetylcholine from C fibres on M3 receptors, 2426 J per gram of sweat (Baker 2019); skin blood flow
  250 mL/min at rest (about 5 % of cardiac output), near zero in severe cold, 5–7 L/min in severe heating, reflex
  vasoconstriction 60 % by noradrenaline, active vasodilation by cholinergic co-transmission (Low et al. 2020); 37 °C
  normal, fever 38.3 °C or more, high mortality above 40 °C, cell death about 41 °C, the OVLT and the preoptic area
  (Walter et al. 2016); infant brown fat, UCP1 (Carpentier et al. 2018; Saito 2013).
- **What is drawn, said in the notes.** Every time course between the cited levels (how high the core goes and how fast,
  the sweat rate and skin blood flow reached in exercise, the fever's height and hours); the skin is tinted as one (all
  its regions share one material, so the hands and nose cannot pale more than the trunk); the nerve lines (through the
  atlas's hypothalamus, brainstem, central canal, lateral spinothalamic tract, sympathetic trunk and femoral nerves, with
  drawn links to the skin; the brainstem relay of temperature signals is not drawn; one side only); the pyrogens' line;
  the few dozen sweat places; every nerve dot takes 1.6 s on screen. Shivering is shown as motor signals, not as moving
  muscle (too fast and small at this scale, and the muscles lie under the skin).
- **Going deeper.** Phases offer the microscope: "Skin" (free nerve endings, sweat gland, arrector pili), "Artery,
  capillaries and vein", "Skeletal muscle fibre", "Making ATP" (heat from metabolism; UCP1 lets protons back without
  ATP), "White cells" (the cells that release pyrogens), "Pituitary and hypothalamus" and "Thyroid follicles".
- **Shader slots**: none. The skin's colour is keyed on whole meshes (`keys`, no `within`), and the rest is dots.
- **Quiz.** "Temperature: hot, cold and fever" (Skin view): the phases of a fever, and the hypothalamus, the lateral
  spinothalamic tract, the sympathetic trunk, the thigh muscles, the thyroid, the skin of the digits and the skin over
  an infant's brown fat by what they do.

### Motion of the body: immune response

Open **Immune system** (`#immune`) and press play: a cut in the skin of the left forearm, the innate response there, a
dendritic cell carrying antigen up the lymph to the cubital node, the adaptive response in that node, and what comes
back to the cut. `web/src/bodymotion/immune.ts`. Every state is labelled **schematic**. The view now also shows, faintly,
the veins lymph returns to, the aorta, and the left arm's basilic vein, brachial and ulnar arteries (`only` in study.ts).
On both bodies (the skin regions have the same names).

- **What is the atlas's and what is drawn.** The forearm's skin, the nodes, spleen, thymus, tonsils and the arm's vessels
  are the atlas's. The cut is a drawn place (the most forward point of the front of the left forearm, a third of the way
  up from the wrist), drawn as a short line of dark dots. The redness is a colour on that skin region that spreads out
  from the cut (a `colour` deform `about: 'point'`: its delay grows with the distance, so it reaches each distance
  later); the swelling is a drawn `field` that pushes the skin out by 4 mm at most, following the same course. Every
  cell is a dot drawn far larger than life. The lymph runs beside the basilic vein to the cubital node and on through
  the axillary nodes to the left venous angle (as lymph.ts draws it); the blood route back to the arm is a drawn straight
  link from the venous angle (standing for the heart and lungs), then the atlas's brachial and ulnar arteries; the small
  vessels at the cut are a drawn hop. Cells are drawn travelling for hours along lines that blood crosses in seconds and
  lymph in a minute or so.
- **Numbers.** Inflammation: Motwani et al. 2016 (J Pathol Clin Res 2:154; killed E. coli injected into the forearm skin
  of 24 healthy men, not a cut): red within 4 h, spreading until 24 h, faded by 72 h; blood flow up from 4 to 24 h;
  neutrophils peak at 4 h, over 90 % gone by 48 h; monocytes and macrophages peak at 8 h and rise again from 24 h;
  dendritic cells peak at 24 h and monocytes and macrophages raise CCR7 (the receptor that leads cells to the nodes) from 24 to 48 h; lymphocytes the main cells at
  48–72 h. Plasmablasts in the blood peak at day 6–7 (Fink 2012, Front Immunol 3:78; after rabies vaccine day 10 the first
  time, day 7 after a booster). Antibody: a lag of about 10 days, IgM peaks at about day 14, IgG at about three weeks; the
  second time a lag of a few days and mostly IgG (OpenStax Microbiology 18.4), tens to hundreds-fold more (OpenStax
  Biology 2e 42.2). 2 % of thymocytes leave the thymus as T cells (OpenStax A&P 2e 21.3). When each cell divides and
  leaves, the clone's size (16 T cells and 8 B cells drawn), the heights of the antibody curves (log scale; the second
  IgG peak drawn 30 times the first) and the day of the second exposure (60) are drawn (`_DRAWN`). Janeway's
  Immunobiology on the NCBI Bookshelf refused automated access and is not cited.
- **01 A cut: the first three days** (72 h in 36 s: inflammation, bacteria, histamine, neutrophils from the ulnar
  artery, monocytes becoming macrophages, a dendritic cell to the node; a graph of redness, neutrophils, macrophages and
  lymphocytes at the cut), **02 In the node: two weeks** (14 days in 42 s: the node lights and swells, helper T cells are
  activated and multiply, B cells become plasma cells in the medulla, effector T cells and antibody go out by efferent
  lymph to the blood and back to the cut, memory cells stay; a graph of the clone, plasmablasts and IgM), **03 First and
  second exposure** (100 days in 40 s: IgM and IgG on a log scale, antibody dots leaving the node as the level rises),
  **04 Where immune cells come from** (a tour: bone marrow, thymus, lymph nodes, spleen, tonsils, recirculation; the
  marrow is a drawn point, as it is inside the bones) and **05 The response, step by step** (nine phases of 3.6 s; the
  quiz is asked on it). Phases lead down to the microscope (`deeper: 'µ:…'`): skin, vessels, blood, white cells, lymph
  node, immune recognition, marrow, thymus, spleen.
- **Engine.** Three small additions in `player.ts` (and `motionspec.ts`): a `colour` deform `about: 'point'` measures u
  as the distance from its origin, so a delay that grows with u spreads the colour outwards; a colour may `fade` out
  between two distances, worked out for each pixel (the forearm's skin has triangles several centimetres long, so a box
  or a per-vertex edge comes out jagged); and on a see-through skin drawn as glass a laid colour now shows (glass
  otherwise keeps little of the skin's own colour). Other motions are unchanged (none uses `about: 'point'` on a colour
  or `fade`, and none colours a glass skin).
- **Quiz.** "Immune response: a cut, the node, memory" (immune view).

### Motion of the body: vision

**Eye movements** (opened organ *Eye movements*: both eyes with their six muscles, lids, nerves III, IV, V1, VI, VII
and the brainstem nuclei). Four states: (01) the H test by saccades, each lasting 23 + 2.7 ms per degree (the main
sequence by search coils, Collewijn et al. 1988, via Duchowski 2017; Baloh's 37 + 2.7 ms is shown beside it as the upper
end of the measured range), the torsion in oblique gaze computed by Listing's law, the yoke muscles lit with
a burst then a steady firing, the abducens–MLF–oculomotor pathway for horizontal gaze; (02) convergence for near, each eye
turned by the angle computed from this body's eyes for the measured near point (about 9.4° at 18 cm here; 63 mm between
the pupils), with the pupils narrowing (drawn share); (03) the vestibulo-ocular reflex, gain 1 (McGarvie 2015), on the
hearing state's drawn head turn; (04) the corneal reflex: V1 in, both facial nuclei, VII out (latency drawn at 42 ms, a
little longer than the 31–35 ms R2 of the electrical blink reflex, as a 1985 comparison found), both upper lids closing in
90 ms (inside the measured 75–100 ms, Willett 2023) and opening twice as slowly. Each globe is turned whole at its centre
by a `limbs` track of kind `part`; the muscles and nerves behind it are eased out over 20 mm, so they stretch (a drawn
rule; the muscles' front ends are laid on the scanned globe, see "The eyes", so they turn with it). The lids are a drawn turn
about a point found so the margin clears the cornea. The light reflexes now light only a drawn sphincter band at the
pupil's edge, and place the ciliary ganglion by one rule in every state. The sclera has drawn conjunctival vessels and an
uneven tone (materials.ts, `SCLERA_DRAWN`). The Eye has a state **Dark: the pupil widens (sympathetic)**: the light goes
off, the sphincter lets go and the dilator pulls (the whole iris lit orange, since the scanned iris has no separate
dilator; the older atlas has only a labelled point for it), the drawn long ciliary nerves carry the sympathetic signal,
and the pupil widens from 4.38 mm (Rattan 2024) to 5.63 mm, the dark-adapted mean at 19–40 years (Biçer et al. 2022,
PMC9789821), at the measured 1.13 mm/s; then the light returns. Its text covers Horner syndrome and the drugs of the pupil.
The three-neuron pathway itself is in the organ **Autonomic nervous system** (below). The H test is asked in the quiz
"Eye movements: muscles and nerves", and the twelve cranial nerves (function, foramen, lesion) in "Cranial nerves". The Eye
also has a state **Dark adaptation: cones, then rods**: about 45 minutes in the dark in 36 s, a trace of the threshold
with a cone branch and a rod branch (the rod–cone break at 7 min, inside the measured 5–8, and the floor, about
10⁻⁵ cd/m², at about 40 min: Kalloniatis and Luu, Webvision, opened; the curve's height in log units is drawn), the
rod-free centre of the fovea lit yellow while cones set the threshold (a soft disc 0.5 mm across, fading out by 0.9 mm,
inside the measured rod-free zone of 250–750 µm; it keeps a faint yellow afterwards) and the rest of the retina, the macula
round the fovea included, blue once rods take over (1.5 mm from the centre there are already about 100,000 rods per mm²:
Kolb, Facts and Figures Concerning the Human Retina, Webvision, opened), and a last phase on
colour vision: three cone opsins, OPN1LW and OPN1MW on the X chromosome, red–green deficiency in about 1 in 12 men and 1
in 200 women of Northern European ancestry (MedlinePlus Genetics, opened). Its quiz is "Vision: dark adaptation and
colour blindness". The Nervous view also has a quiz without motion, "Hypothalamus: what it controls" (Neuroscience
Online, UTHealth Houston, Section 4 ch. 1, opened).

Open the organ **Eye** (Browse, or a double tap on an eye) and press play; or open **Visual pathway** for the two eyes
with the stations of the brain they reach. Two motions, `vision` and `visualpath`, in `web/src/bodymotion/vision.ts`.
Every state is labelled **schematic**: the shapes are the scanned eye (see "The eyes"), some movements and curves are
measured, the light and the signals are drawn.

- **What moves on the atlas's meshes.** The lens, the iris and the ciliary ring are moved by displacement fields worked
  out from the eye's own meshes (its axis from the middle of the lens to the fovea, which lie on one line in this scan;
  the lens's half-thicknesses and radius, the pupil's edge, the iris's root and the ciliary ring's inner and outer edges
  are read off the vertices). For a near object (young eyes looking from 6 m to their near points at 14.5–20.9 cm, MRI:
  Kasthurirangan et al. 2011) the lens is 0.33 mm thicker, its front 0.31 mm further forwards (the anterior chamber
  shallower by that much), 0.32 mm narrower at its equator, and the ciliary ring 0.44 mm narrower; the per-dioptre
  values by ultrasound (Ramasubramanian and Glasser 2015: +0.076 mm/D thickness, −0.055 mm/D chamber depth) are of the same order and
  are shown beside them. The front and back halves of the lens are stretched evenly to those amounts and the fluid
  against them follows, fading out over about a millimetre; the zonular fibres follow the narrowing between the lens and
  the ring. The iris (one tissue class with the ciliary body in this atlas, so it has a field of its own) is stretched
  evenly between its edge, moved in, and its root, which stays; at near it rides forwards on the lens. The ciliary
  muscle is lit green while it contracts. The scanned pupil is 3.2 mm across.
- **The pupil's light reflex.** Its diameter over time is computed from measured means of 470 healthy eyes (Rattan et
  al. 2024): 4.38 mm at rest, latency 0.23 s, constriction at 2.74 mm/s to 2.87 mm, redilation at 1.13 mm/s. The light's
  timing and the start of redilation one latency after it goes off are drawn. Both pupils are drawn alike (the textbook:
  light in one eye constricts both, OpenStax A&P 2e 16.3).
- **Drawn.** The rays of light (straight segments bent at the cornea and the lens and aimed at the fovea: not traced
  through real optics); the near object, drawn 4.5 cm from the eye; how much the pupil narrows at near (the near
  response narrows it, Feil 2017, by an amount not taken from a source); the fibres over the retina; the paths through
  the chiasm; the optic radiation with Meyer's loop; the pretectal nucleus, the ciliary ganglion and the short ciliary
  nerves (the atlas has none of them); how each measured total time (0.23 s latency, the 100 ms P100 of the visual evoked
  potential: Sharma et al. 2015) is shared out between the steps.
- **The states.** Eye: **01 Focusing near and far** (far, a near object focused behind the retina, accommodation, near
  in focus with the pupil narrowed, far again; the sclera, choroid and retina are taken away in this state so that the
  lens can be seen from the side), **02 Pupillary light reflex** (this eye, with a graph of the diameter), **03 Light to
  signal: the retina** (phototransduction in six steps; phases lead down to the retina and the real retinal neurons
  under the microscope). Visual pathway: **01 Visual fields to the cortex** (an object on the left in blue, one on the
  right in orange: each lands on the opposite half of both retinas, the nasal fibres cross at the chiasm, each optic tract
  carries the opposite half-field to the lateral geniculate body and the calcarine cortex), **02 Light reflex, both
  pupils** (light in the right eye: optic nerve, both optic tracts, both pretectal nuclei, both Edinger–Westphal nuclei,
  both oculomotor nerves, ciliary ganglia, short ciliary nerves; both pupils narrow).
- **Shader slots.** At most 8 (focus: two fields, one colour; fields: retina spots, geniculate bodies and calcarine
  cortex; both pupils: two fields and five colours). The coats hidden in state 01 and every field are put back when the
  organ is left (checked: positions, turns, scales, colours, visibility of every mesh before and after).
- **Quiz.** "Vision: focusing near and far" and "Vision: the pathway to the cortex" (nervous view), asked on the phases
  of states 01 of each.
- **Short sight, long sight and their lenses** (Eye, the last state; quiz "Vision: short and long sight, presbyopia,
  astigmatism"). Seven cases held 4.5 s each: normal sight; myopia (far light meets in front of the retina); corrected by a
  −3.51 D lens; hyperopia (a book's light meets behind it); corrected by +3.24 D; presbyopia, then reading glasses; and
  astigmatism, one meridian focused in front, then a cylindrical lens. The examples and lens powers are OpenStax College
  Physics 2e 26.2 (a myope with a far point of 30 cm, a hyperope with a near point of 1.00 m, spectacles 1.5 cm from the
  eye); every focus distance (1.25 mm in front, 1.28 and 1.69 mm behind, 0.58 mm for the drawn 1.5 D astigmatism) and the
  +4.26 D reading lens are computed by the same thin-lens rule in the textbook's eye (2.00 cm lens to retina, 50 D), then
  drawn scaled to this eye's lens-to-fovea length. Accommodation by age is measured: 3.8 D at 30–39, 0.1 D over 50,
  objectively (Hammer et al. 2023); the amplitude falls below what reading needs at about 40 (Charman 2008). The scanned
  eye is not reshaped (a myopic eye is usually too long, and the text says so); the rays meet where the focus is computed,
  the spectacle lenses are drawn in section as dots. 6 shader slots (five cut-away pieces and the fovea's colour, red when
  the image there is a blur).
- **Aqueous humour and glaucoma** (Eye, state 07, `web/src/bodymotion/aqueous.ts`; quiz "Vision: aqueous humour and
  glaucoma"). Six **schematic** steps held 6 s, in a cutaway like the focusing state's (the vitreous body also taken
  away): made by the epithelium of the ciliary processes (lit; about 80 % by active secretion, Göbel et al. 2011; two
  cell layers, Jacob and Civan 1996); through the pupil into the anterior chamber; out at the angle by the trabecular
  meshwork and the canal of Schlemm to the episcleral veins, and by the uveoscleral route (up to 50 % under 30: Merck);
  open-angle glaucoma (the meshwork resists outflow, so the pressure rises until as much drains as is made; the optic disc lit red, peripheral field lost; round 7: the fluid is still made and crosses the pupil at the normal rate, measured flow in untreated open-angle glaucoma being normal (Levene et al. 1976), only the drain through the meshwork runs slow while the pressure climbs and at the full rate again once it has risen, and the meshwork ring is lit red); angle closure (pupillary block: the
  pupil widened to the measured dark pupil, the peripheral iris bowed forwards by a drawn 0.8 mm field, iris bombé, the
  angle shut; dilating drops and anticholinergics as triggers; iridotomy); the drugs by mechanism (less made: β-blockers,
  carbonic anhydrase inhibitors, α₂ agonists; more drained: prostaglandin analogues, rho kinase inhibitors, pilocarpine).
  Pressures: normal 10–21 mm Hg and acute closure 50–80 (Khazaeni et al., StatPearls), 15 ± 3 (Göbel); the example
  pressures 28 and 60 mm Hg are drawn. Sources opened: Merck Manual Professional (Overview of Glaucoma, Angle-Closure
  Glaucoma, the table of glaucoma drugs), OpenStax Pharmacology 38.4; StatPearls abstracts (Khazaeni et al., Tripathy and
  Zeppieri) through Europe PMC. Drawn: every route of the fluid, the meshwork and the canal (a ring of marks: the atlas
  has neither), the veins and the uveoscleral path, the iris's bow. 8 shader slots and one field.
- **Organs added** (`ORGANS` in study.ts): **Visual pathway** (both eyeballs, optic nerves, chiasm, optic tracts, lateral
  geniculate bodies, superior colliculi, oculomotor nerves and their accessory nuclei, calcarine sulcus, cuneus, lingual
  gyrus). It is opened from the list (Browse, search) only: `noLadder: true` keeps it from becoming the first rung of the
  zoom ladder for the structures it shares with Eye and Brain (a small check in `organOf`, main.ts).

### Motion of the body: hearing

The pitch state now places each tone by Greenwood's human function, F = 165.4 (10^(2.1x) − 0.88) with x from the apex
(via Sridhar et al. 2006): 8 kHz at 19 %, 1 kHz at 60 % and 125 Hz at 90 % of the length from the base. A fourth state
shows the acoustic (stapedius) reflex: the stapedius is drawn (the atlas has neither it nor the tensor tympani), its latency
and the cut in the ossicles' swing are drawn. The head-turn state's graph shows the eyes turning back as the head turns
(the VOR); the eyes themselves move in the *Eye movements* organ. A tap on a semicircular canal, an ampulla or the
vestibule now goes down to a microscope scene of its own, **Balance: crista and macula** (micro/vestibular.ts, schematic):
a crista ampullaris with its cupula, and a patch of utricular macula with its otolithic membrane, otoconia and striola,
type I (calyx) and type II (bouton) hair cells and the vestibular nerve; its motion bends the cupula with a head turn and
slides the membrane with a tilt (the bends drawn thousands of times larger than life). Sizes: the human utricular macula
4.30 mm² (Tribukait and Rosenhall 2001), 40–70 stereocilia a bundle and otoconia 1–50 µm (vertebrates; Wikipedia,
Otolith); the cell heights are drawn. The head-turn phase of the Ear offers the scene. The cochlea is still offered beside it. The
crista is now drawn as the top of its saddle-shaped ridge across the ampulla: the hair cells stand square to an arched
surface (crest 28 µm above the patch's edges, drawn), three type I cells at the crest and type II on the slopes, the
connective tissue arched across and rising towards the ampulla's wall along its length, and the cupula's base follows the
crest. Other new microscope content in the nervous system: the **cord** scene marks three long tracts on each side
(gracile fasciculus, lateral corticospinal, lateral spinothalamic; outlines drawn after Neuroscience Online, UTHealth
Houston, with a fact on hemisection); the **cerebellar cortex** has Golgi cells (soma 20 µm, measured 10–30; about one
to 1,200 granule cells in humans: D'Angelo et al. 2013, opened) lit as inhibitors in its motion, and a marker, not to
scale, for the deep cerebellar nuclei, which the Purkinje axons inhibit (fastigial, interposed, dentate: Neuroscience
Online); and a new scene, **Blood–brain barrier** (micro/bbb.ts, schematic, no motion; from the cortex scene's
capillaries): a brain capillary 5.0 µm across (the cortex scene's H01 median) with two endothelial cells sealed by tight
junctions, the basement membrane, a pericyte, astrocyte end-feet over about 99% of the surface and an astrocyte; beside
it the fenestrated capillary of a circumventricular organ (Kadry et al. 2020 for the endothelium, end-feet, the 400 Da
rule and the potassium gradient; Neuroscience Online for the circumventricular organs; both opened).

Open the organ **Ear** and press play; or **Auditory pathway** for both inner ears with the stations of the brainstem
and cortex. Two motions, `hearing` and `auditorypath`, in `web/src/bodymotion/hearing.ts`, labelled **schematic**.

- **What moves on the atlas's meshes.** The malleus and incus are turned whole (a `rigid` track, no shader slot) about
  the line through the malleus's anterior process and the incus's short process, both found on the meshes (the highest
  half of the malleus's most forward point, the incus's most backward point); the stapes is moved whole along its own
  axis (from the incus's long process, its nearest point, to the footplate) by what that turn gives the long process;
  the eardrum follows the malleus by a displacement field (each point moved as if fixed to the malleus, less towards the
  rim; only its tissue class). The two lever arms measured on these bones give 1.39 : 1 (the textbook says about 1.3 :
  1: Young and Ng, StatPearls; eardrum 69 mm², about 20 times the footplate, ≈ 26 dB). The umbo is drawn to move 0.45
  mm: real movements are nanometres (hair bundles respond to nanometre deflections, Fettiplace 2017), so every movement
  is magnified enormously.
- **Drawn.** The ear canal (straight out from the eardrum); the coil of the cochlea (2.5 turns inside the atlas's bony
  shell about its axis of least spread, from the end by the vestibule: the atlas models the shell, not the duct); the fluid ring in the lateral
  semicircular canal, how far it lags and the vestibular firing rates; the superior olives, trapezoid body, lateral
  lemnisci and acoustic radiation; how the 13 ms to the first cortical response (MEG, Parkkonen et al. 2009) is shared
  out between the steps. The latencies of the auditory brainstem response are not cited (Greenwood's constants are, through Sridhar et al. 2006): the
  full texts could not be read (Europe PMC's full-text service failed and the NCBI pages refused automated access).
- **The states.** Ear: **01 Sound into the inner ear** (four cycles of a 1 kHz tone, each cycle shown in 4 s:
  compressions down the canal, eardrum, malleus and incus as a lever, the stapes at the oval window, a wave up the coil,
  the cochlear nerve; phases lead to the cochlea and the organ of Corti under the microscope), **02 Pitch: place along
  the cochlea** (8 kHz near the base, 1 kHz about halfway, 125 Hz towards the apex), **03 Turning the head** (the picture
  turns with the head, so the ear stands still: the endolymph of the lateral canal lags, the cupula in the ampulla bends,
  green for a turn to the right, red back; a graph of the head's angle and velocity and the drawn firing). Auditory
  pathway: **01 Ear to auditory cortex** (right cochlea, nerve VIII, cochlear nuclei, both superior olives, lateral
  lemnisci, inferior colliculi, medial geniculate bodies, both transverse temporal gyri, more strongly the left).
- **Shader slots.** At most 8 (sound: one field and one colour; pitch: three colours; pathway: eight colours).
- **Quiz.** "Hearing: sound into the cochlea" and "Hearing: the auditory pathway" (nervous view), asked on the phases of
  their first states.
- **Organ added:** **Auditory pathway** (both ears' ossicles, eardrums and inner ears, the vestibulocochlear nerves, the
  cochlear nuclei, inferior colliculi, medial geniculate bodies and transverse temporal gyri), from the list only.
- **Hearing loss: Rinne and Weber tests** (Auditory pathway, state 02; quiz "Hearing loss: conductive or sensorineural").
  Seven steps held 6 s each, on both ears: air and bone conduction; Rinne and Weber in a normal ear; a conductive loss on
  the right (the stapes lit red as if fixed by otosclerosis, the air's dots stop at it: Rinne negative, Weber to the bad
  ear); a sensorineural loss on the right (its cochlea greyed: Rinne positive but faint, Weber to the good ear). The tests
  and their meaning: OpenStax A&P 2e 16.3 (opened). Thresholds: the Rinne turns at 13–40 dB of conductive loss and the
  Weber at 2.5–4 dB of asymmetry (Kelly et al. 2018, a review of 17 studies); half of 512 Hz Rinne tests are negative at
  a 13.9 dB gap, and it found otosclerosis with 97.3 % sensitivity (da Silva et al. 2026); in children with fluid behind
  the drum the tests were poor (Behn et al. 2007). Drawn: the fork, the mastoid and the top of the skull where it is
  held (the skull is not in this organ), the routes through the air and the bone, the losses of the examples (30 and 45
  dB) and the loudness each ear hears (the cochleae's glow and a small graph). 3 shader slots.
- **The audiogram: kinds of hearing loss** (Auditory pathway, state 03, `web/src/bodymotion/audiogram.ts`). Five example
  right ears held 7 s each, each drawn from 250 Hz to 8 kHz as t goes: normal, conductive (otosclerosis: an air–bone gap of
  about 20 to 45 dB, the stapes lit red, and bone dipping by Carhart's average around 2 kHz, the Carhart notch: 5, 10, 15
  and 5 dB at 0.5, 1, 2 and 4 kHz, Carhart 1971 as quoted by AudiologyOnline), sensorineural (air and bone down together, the cochlea greyed), noise (the notch at 4 kHz,
  better again at 8 kHz) and presbycusis (sloping down at the high pitches). Cited: a loss above 20 dB HL, normal 0 ± 10,
  bone conduction tested to 4 kHz, the 4 kHz notch and its recovery at 8 kHz, noise above 85 dB, presbycusis at the high
  pitches and significant once it reaches 2–4 kHz (Merck Manual Professional, Hearing Loss, opened); the air–bone gap
  (Salmon et al., Audiogram Interpretation) and presbycusis (Cheslock and De Jesus), StatPearls abstracts. Every
  threshold is drawn to those rules. The graph's y axis is drawn downwards as on a clinical audiogram, so the levels carry
  a minus sign (the trace engine wants its minimum below its maximum). Bone conduction stops at 4 kHz (round 7: a trace
  series may carry `gaps`, stretches of t where its line is not drawn; before, the 4 kHz value was held to 8 kHz and made
  false air–bone gaps). Quiz "Hearing loss: reading an audiogram" asks which of the five ears is on screen, each stopped
  at the end of its panel (a topic's motion may carry `within`, where in a phase the quiz stops). 2 shader slots.

### Motion of the body: the autonomic nervous system

Open the organ **Autonomic nervous system** (from the list) and press play. `web/src/bodymotion/autonomic.ts`, three
states, each a **schematic** sequence of steps held 4.2 s (the order is right; the timing is not to scale, and the scale
line gives the real fibre speeds: preganglionic group B 3–14 m/s, postganglionic C 0.5–2 m/s).

- **01 Fight or flight: sympathetic.** Hypothalamus and brainstem → the intermediolateral nucleus over T1–L2 (the atlas's
  mesh runs the whole cord, so only that stretch is lit) → ventral roots and white rami (drawn) → the chain (the atlas's
  trunk and ganglia; about 23 ganglia a side) → the superior cervical ganglion (drawn at the top of the trunk) and along
  the internal carotid artery to the eye; the cardiac nerves to the SA node and ventricle (β₁), the bronchi (β₂); the
  greater (T5–T9) and lesser (T10–T11) splanchnic nerves through the chain to the coeliac and superior mesenteric
  ganglia (drawn beside their arteries' roots): the stomach slowed, the liver making glucose; straight to the adrenal
  medulla, a modified ganglion, whose adrenaline (about 80 % of what it releases) reaches the organs by the blood; grey
  rami to a sweat gland (sympathetic but cholinergic, muscarinic) and the bladder (detrusor relaxed β₃, internal
  sphincter closed α₁). A readout lists the transmitter and receptor at each synapse.
- **02 Rest and digest: parasympathetic.** III (Edinger–Westphal → ciliary ganglion → sphincter and ciliary muscle), VII
  (superior salivatory → pterygopalatine and submandibular ganglia → lacrimal and submandibular glands), IX (inferior
  salivatory → otic ganglion → parotid), X (dorsal motor nucleus and nucleus ambiguus → heart M₂, airways M₃, stomach),
  S2–S4 (pelvic splanchnic nerves, the atlas's on the female pelvis, drawn on the male → bladder and rectum).
- **03 The pupil widens: three neurons (Horner).** Hypothalamus → ciliospinal centre at C8–T2 → up the chain to the
  superior cervical ganglion → on the internal carotid artery and V1 to the dilator; Horner syndrome and the drugs.
- **Drawn.** The central descending path, the rami, the splanchnic and cardiac nerves, the ganglia the atlas lacks, the
  salivatory nuclei, a sweat gland of the back (a mark), and the heights of the cord segments (`SEGMENT_AT_DRAWN`: the
  textbook offsets between segments and vertebrae, e.g. L1–L2 opposite T11–T12). Only the right side's pathways are drawn.
- **Sources.** OpenStax A&P 2e 15.1 (transmitters, receptors, chain, prevertebral ganglia, adrenal medulla, terminal
  ganglia); Wikipedia: Sympathetic nervous system (T1–L2, sweat glands), Greater splanchnic nerve, Adrenal medulla (85 %; 80 % used, the textbook figure of Guyton and Hall and of the adrenal scene),
  Horner's syndrome, Group B nerve fiber; Henley Table 21.1 (C fibres); Moore (S2–S4, segment offsets).
- **Shader slots.** At most 14 (13, 14 and 6). Leaving the organ puts every mesh back (checked: position, turn, scale,
  colour and visibility of all 3,333 meshes the same before and after).
- **Quiz.** "Autonomic nervous system: sympathetic and parasympathetic" (nervous view), asked on state 01's steps.

### Motion of the body: cerebrospinal fluid

Open the organ **Ventricles and CSF** (the ventricles, choroid plexuses, brainstem and venous sinuses, without the rest of
the brain) and press play: `web/src/bodymotion/csf.ts`, one **schematic** state in seven steps: made by the choroid
plexus of the lateral ventricles → the interventricular foramina (drawn where each lateral ventricle comes closest to
the third) → the third ventricle → the aqueduct → the fourth ventricle → the median and lateral apertures (drawn on its
mesh; a little goes down the central canal) → the subarachnoid space (a drawn bow: the atlas has no arachnoid) → the
arachnoid granulations (marks on the superior sagittal sinus) → the transverse and sigmoid sinuses → the internal
jugular vein. Numbers: about 500 mL made a day (OpenStax A&P 2e 13.3); 125–150 mL present, 67–80 % from the plexus, an
opening pressure of 10–18 cmH₂O (Wikipedia, Cerebrospinal fluid); turnover 3.3–4 times a day, computed. The text covers
communicating and non-communicating hydrocephalus and normal-pressure hydrocephalus. 8 shader slots.

**Lumbar puncture: reading the fluid** (the organ **Lumbar puncture**, from the list: T12 to L5, the L3–L4 and L4–L5 discs,
the cauda equina, the spinal dura and the lower cord; motion `lumbar` in the same file; quiz "Lumbar puncture: where, and
reading the CSF"). Seven steps held 6 s: where (the atlas's cord ends at a vertebra found on this body and marked; the
needle is drawn between the spinous processes of L3 and L4 into the middle of the cauda equina at that level, aimed a
little upwards); the opening pressure (the same 10–18 cmH₂O as the flow state, and 100–200 mm H₂O from the manual) and four
tubes; normal fluid (clear, 0–3 lymphocytes/µL, glucose 50–100 mg/dL or about 0.6 of the blood's, protein 20–45 mg/dL);
bacterial meningitis (cloudy, 100–10,000 neutrophils/µL, glucose low, protein over 100 mg/dL); viral (100–2,000
lymphocytes, glucose normal); blood (a subarachnoid haemorrhage, xanthochromia, against a traumatic tap that clears from
tube 1 to 4); Guillain–Barré (high protein, few cells) and the oligoclonal bands of MS. Sources: Merck Manual
Professional, Lumbar Puncture (opened); Spanos et al. 1989 (single findings that mark bacterial meningitis with 99 %
certainty: ratio < 0.23, protein > 2.2 g/L, > 2,000 cells/µL); Hwang et al. 2015 (the 60 % ratio measured); Hegen et al.
2016 (newer, higher protein limits, mentioned). The needle, the drops and their colours are drawn. 3 shader slots
(the cauda equina and L3 and L4, lit in the first step).

### Motion of the body: sleep

Open the organ **Sleep and the EEG** (the brainstem, thalamus, hypothalamus, pineal gland, optic chiasm and eyes, from the
list) and press play: `web/src/bodymotion/sleep.ts`, two **schematic** states; quiz "Sleep: stages, EEG waves and REM".

- **01 Sleep stages and their EEG.** Awake with the eyes open (beta), relaxed with them shut (alpha), N1 (theta), N2
  (spindles and a K-complex), N3 (delta), REM; each stage's 2 s of EEG drawn over 6 s, with a second graph of eye
  movements and chin muscle tone. The thalamus is lit in N2 (spindles come from a loop between its reticular nucleus and
  the cortex: Thankachan et al. 2019), the pons in REM (REM atonia from the sublaterodorsal nucleus of the dorsal pons:
  Ramaligam et al. 2013), and the eyes turn left and right in REM (a rigid track, no slot). Bands: beta 13–30, alpha 8–12,
  theta 4–7, delta below 3 Hz (OpenStax Psychology 2e 4.3), spindles 10–15 Hz (Thankachan), the K-complex over 0.5 s
  (Gandhi and Emmady, StatPearls). Drawn: every waveform (a sum of sines at a frequency inside the band; only the order of
  the amplitudes is from the source), the eye and muscle traces.
- **02 A night: the hypnogram.** A drawn night of about eight hours in 60 s: five cycles of about 90 minutes (4–6 cycles
  averaging 90 min: Patel et al., StatPearls), N3 in the first half and REM periods lengthening into the morning (Wagner
  and Born 2008). The minutes are drawn to those rules, not recorded.
- **N1's slow eye movements.** In N1 the eyes swing slowly (a drawn 0.5 Hz sine at half a rapid eye movement's size,
  on the EOG and turning the eyes): slow eye movements fill about 54 % of N1 (Pizza et al. 2011). REM's text adds the
  cholinergic REM-on neurons of the upper pons (Yeomans 2012), drawn in the organ Neurotransmitter systems.
- **03 Breathing in sleep: obstructive and central apnoea.** 120 s of life in 48 s: normal breathing; an obstructive
  apnoea (airflow stops for a drawn 20 s while the effort grows; the soft palate, uvula and oropharynx recoloured red by
  keys, the tongue lighter; then an arousal and big breaths); a central apnoea (effort and flow wax and wane and stop
  together, the medulla lit). A drawn trace of airflow and of chest and belly effort. Cited: apnoea ≥ 10 s, hypopnoea a
  ≥ 30 % fall for 10 s with a desaturation or an arousal, AHI 5/15/30, 7 times more common with obesity, CPAP (Merck Manual Professional, Obstructive
  Sleep Apnea, opened); collapse of the upper airway and its symptoms (Slowik et al., StatPearls); the pontomedullary
  rhythm generator, waxing and waning, Cheyne–Stokes, opioids (Rana and Sankari, StatPearls). The airway's collapse
  itself is not drawn. The organ now also holds the soft palate, uvula, nasopharynx, oropharynx and tongue. The readout
  "Apnoea now" says in words what the traces show (normal, obstructive, central) (a readout may carry `words`, picked by its value); quiz "Sleep apnoea:
  obstructive or central" is asked on the state's phases.
- **Shader slots.** 4 (the thalamus and pons, each side; the apnoea state: the medulla's two halves, the throat by keys).

### Motion of the body: neurotransmitter systems

Open the organ **Neurotransmitter systems** (the brainstem, thalamus, hypothalamus, pituitary, caudate, putamen, globus
pallidus, septal nuclei, hippocampus, amygdala, and the superior frontal, precentral and superior temporal gyri) and press
play: `web/src/bodymotion/modulators.ts`, one **schematic** state, five steps held 7 s; quiz "Neurotransmitter systems".
Dopamine (nigrostriatal to the putamen and caudate, mesolimbic to the nucleus accumbens, mesocortical to the prefrontal
cortex, tuberoinfundibular from the arcuate nucleus ending at the median eminence, a marker at the top of the pituitary's
stalk, with a separate pink lane for the dopamine carried down the stalk in the portal blood to the anterior pituitary,
lit; Guyton and Hall), serotonin (raphe nuclei to the forebrain and cord), noradrenaline (locus
coeruleus to the cortex, hippocampus, thalamus, cerebellum and cord), acetylcholine (nucleus basalis to the cortex, the
medial septum to the hippocampus; the pedunculopontine and laterodorsal tegmental nuclei, Ch5–6, to the thalamus, REM-on:
Yeomans 2012, Rahman and Tadi), then disease and drugs (Parkinson, schizophrenia and antipsychotics, SSRIs, Alzheimer).
The atlas has none of the source nuclei: they are drawn white markers placed by rule on its parts (the front of the
midbrain; the locus coeruleus 1.5 mm in front of the floor of the fourth ventricle, found on the atlas's ventricle at that
height; the pontine raphe on the midline a quarter of the way from that floor to the middle of the pons, in the
tegmentum rather than the basilar pons; the pedunculopontine and laterodorsal nuclei in front of the floor at the top of
the ventricle; below the globus pallidus), and so is the
nucleus accumbens; every projection is a drawn line. Sources (abstracts, read through Europe PMC): Mercuri et al. 1997,
Sonne et al. (StatPearls, substantia nigra), Vincent and Solt 2023, Plaisance et al. 2024, Lieberman 2004, Bamalan et al.
(StatPearls, serotonin), Khroud et al. (StatPearls, locus coeruleus), Cummings and Benson 1987, Schliebs and Arendt 2011.
11 shader slots (the caudate, putamen, superior frontal gyrus and hippocampus of each side, the hypothalamus, the
anterior pituitary and the septal nuclei).

### Motion of the body: language and the aphasias

Open the organ **Language areas** (the lateral gyri of the left hemisphere, from the list) and press play:
`web/src/bodymotion/language.ts`, one **schematic** state, seven steps held 7 s; quiz "Language: Broca, Wernicke and the
aphasias". A heard word: the transverse temporal gyri (primary auditory cortex) → Wernicke's area (a spot on the hindmost
35 % of the atlas's superior temporal gyrus, which is one mesh, and the temporal plane) → the arcuate fasciculus → Broca's
area (the opercular and triangular parts of the inferior frontal gyrus, Brodmann 44 and 45) → the face area (a spot on
the lowest 30 % of the precentral gyrus); a read word by the angular gyrus. Then Broca aphasia (non-fluent, understands,
cannot repeat), Wernicke (fluent and empty, does not understand, cannot repeat; the lower division of the left middle
cerebral artery), conduction (the supramarginal gyrus lit, the tract cut: cannot repeat; area Spt), global, and a step
that sorts them by fluency, comprehension and repetition, with the transcortical aphasias (repetition kept). Sources
(StatPearls abstracts read through Europe PMC): Le et al., Aphasia; Lui and Wroten, Wernicke Aphasia; Stinnett et al.,
Neuroanatomy, Broca Area; Acharya and Wroten, Broca Aphasia; Acharya et al., Conduction Aphasia; and OpenStax A&P 2e 16.2
(opened). Drawn: the arcuate fasciculus (a curve placed by rule and laid just outside the cortex so it can be seen; in
life it runs in the white matter), the signal's dots and every lesion (a colour on the gyri, not a scan). 8 shader
slots. The quiz can light only whole meshes, so its item for the gyrus is named "Superior temporal gyrus (its back end
is Wernicke's area)" and its fact says the back end, not the whole gyrus (round 7).

### Motion of the body: how to add one

A motion of the body is a file in `web/src/bodymotion/` exporting a `BodyMotion`, listed in `BODY_MOTIONS`
(`bodymotion/index.ts`). Breathing, the heartbeat, walking, digestion, nerve signals, reproduction, hormones, urine, lymph, temperature, the immune response, vision, hearing and a muscle's action are built this way, the circulation and the air as states of the heartbeat and of breathing.

```ts
export const heartbeat: BodyMotion = {
  key: 'heartbeat', title: 'Heartbeat',
  study: ['circulatory'],            // study views (their keys in study.ts) that carry it
  organs: ['Heart'],                 // opened organs (their labels in study.ts) that carry it
  needs: ['Heart.g'],                // references that must be loaded before it can be built: fetched if they are not
  build(ctx) { … return [{ key: 'rest', name: 'At rest', motion }, { key: 'exercise', name: 'Exercise', motion }]; },
};
```

A motion that shows what she chose (a muscle's action) carries no view (`study: [], organs: []`); `main.ts` takes it up
while something is chosen, and it adds `sig()` (what is chosen, so that it is built again when that changes),
`variants()` and `choose(v)` (so that the check script builds and checks it for every choice).

`build(ctx)` is given the body as it stands (`ctx.points(ref, max?)`: the vertices of the structures a reference names,
in the body's frame, metres, x to the body's left, y up, z forwards; `ctx.surfaces(ref)`: the same with triangles, for a
volume; `ctx.sex`). It returns the **states**: each has a name for its numbered chip and an ordinary `Motion` (as in "how
to add it to a scene": kind, seconds, shown, loop, note, phases, tracks). A state marked `hidden` gets no chip: it is
there for the quiz. Build from the geometry, not from numbers typed in for one body: it is called again for the female
body, and from the check script with only the corners of each structure's box. Return `null` if something essential is
missing. What it returns is kept until the body or what is loaded changes.

How the app attaches it (`syncBodyMotion` in `main.ts`): while the Explore page shows a study view or an opened organ
that carries the motion, the engine takes up the chosen state with every loaded mesh. A track names structures **by
reference**, as `study.ts` does (`Fifth rib@l`, `Sternum.g`, `Diaphragm`); a reference may name several organs, and an
organ may be several meshes. A track that names nothing loaded is left out, and the motion is taken up again when more
arrives. The other pages (Dissect, Cut, Move) let it go, because they work on the body as built; so does changing sex,
which rebuilds it. Leaving the view puts every mesh back exactly as it was and stops the frames.

On the body all the tracks' numbers are in the **body's frame**, whatever frame each mesh stores its vertices in (the
atlas's are stored small, with a scale on the mesh). All nine kinds of track work:

- `keys`, `deform`, `flow`, `swap`, `trace`: as in a scene. A `deform` on a chamber of the heart or a stretch of gut is
  the scene's `radial` with a delay, given in metres.
- **rigid**: whole parts turned about an axis through a pivot, and shifted, by one curve. No shader slot, any number of
  them, each for any number of parts: bones.

  ```ts
  { kind: 'rigid', parts: ['Fifth rib@l'], pivot: head, turn: [-0.16, -0.08, 0.14], curve: share }
  // turn: a rotation vector for curve = 1 (it points along the axis, its length is the angle in radians); shift: a move added to it
  ```

- **field**: a lattice of displacements over a box of space. Everything in the box moves by `amount × curve(t) ×
  field(where it was built)`, read between the lattice points, whatever organ it belongs to: one slot for all of it.
  Surfaces that touch stay together because they read the same field. Work the lattice out in `build`, by any rule
  (breathing blends the motions of the nearest ribs by distance, and carries the dome's descent up and down from a map
  of its heights). `except` or `only` choose tissue classes. A part that a `rigid` track moves is left alone by every
  field automatically, cartilage facets and all. At most two fields to a motion; the move is linear in the curve, so a
  field that copies a large turn is exact only at the curve values it was worked out for.

  ```ts
  { kind: 'field', box: [lo, hi], dims: [36, 46, 30], values: Float32Array /* 3 a point, x fastest */, curve: share, except: ['bone', 'tooth'] }
  ```

- **limbs**: limbs turned at their joints (walking). Each limb is a leg or an arm, a side, and a chain of up to three
  hinges from the trunk outwards, each a centre, an axis and its angle over the cycle (radians). Its bones are moved
  whole, by their meshes' places, every hinge above them composed (`bones: [{ parts, depth }]`: depth 1 is carried by the
  first hinge alone), so they are tapped where they are. Everything else is turned in the vertex shader by the movement
  rig's weights: how much a point belongs to the limb (a leg below the plane of its groin, on its own side; an arm within
  reach of the line of its bones), and, past the first hinge, how far past each joint it lies (`along`, `from`, `to`).
  The skin is weighed point by point; anything else (a sheet of fascia too) first belongs to the leg, the arm or the trunk
  where its middle lies, so a thigh muscle never follows the hand that hangs beside it. An arm also names its own skin (`skin`: the
  regions of the upper limb), because on the female body the hand and forearm lie against the hip and no distance tells
  the two skins apart: that skin goes with the arm and never the leg, and any other skin, or anything of the trunk,
  follows an arm only near the shoulder. Hair is left alone. `lift` raises or lowers the whole body, `sway` moves it
  sideways, and `turn` turns it about a centre by turns about fixed axes (walking: the pelvis); the host moves the body
  group, and the shader and the labels take that off before they weigh the limbs, so the limbs' numbers stay in the body
  as it stands (the skin's fine relief is laid in that frame too). A `part` may reach higher than its default 0.45 m
  (`reach`: walking's trunk reaches the top of the head), and what an arm of the same track carries is left to the arm:
  the arm's chain then begins with the part's hinges (`inherit` says how many), and the part is listed after the arms.
  A stream's dots are carried with the limbs (a lymph line in a walking leg).
  No shader slot: the numbers are rows of the curve texture. At most five limbs of ten hinges, one limbs track.
  A `vector` track draws arrows and dots that ride with the body (a force, a centre of mass): places and vectors over
  the cycle, a few meshes moved by their own place, drawn through the tissue (`web/src/vector.ts`); no shader slot.
  A hinge's axis may be any line through its centre, and several hinges may share a centre (flexion, abduction and
  rotation of one ball joint: give the later ones `along` the bone with `from: -1, to: -0.99`, so that they carry all
  the first does). A limb may also be a `part` (the neck and head: a muscle's action), told by `region`: what lies past
  a plane, within `half` of its point side to side below the height `above` and all of it above, and nothing below
  `below`; a part carries hair too. A field's move is turned with the limb that carries it.

  ```ts
  { kind: 'limbs', lift, limbs: [{ kind: 'leg', side: 'r', groin: { at: hip, dir: [-0.41, -0.91, 0], from: -0.035, to: 0.045 },
    hinges: [{ name: 'hip', centre: hip, axis: [-1, 0, 0], curve: thigh }, { name: 'knee', centre: knee, axis: [1, 0, 0], curve: knee, along: [0, -1, 0], from: -0.045, to: 0.045 }],
    bones: [{ parts: ['Femur@r'], depth: 1 }, { parts: ['Tibia@r', 'Fibula@r', 'Patella@r'], depth: 2 }] }] }
  ```

- **readout**: the live numbers. Each item follows a curve (`values`, with `digits` and `sign`) or is a steady value
  printed as given (`text`). Those that follow t sit under the controls; the steady ones after the graphs. `note`: one
  sentence saying which are worked out and which are a source's.

Honesty is the same as for a scene: `computed` only if every shape is real and every curve is cited in a constant
comment (`/** what. measured: … (source; url) */`) from a source that was opened; a drawing choice is named `…_DRAWN`
and says so; what the picture cannot do goes in the `note`, which the player shows.

**Quiz.** A topic in `study.ts` asks about a state's phases with `motion: { key: 'body:<motion>:<state>', loop, phases: [] }`:
the phases are filled in from the built state when the quiz starts. `ask` sets how many of the ten questions are about
them, `unordered: true` leaves out "what happens next" where the phases do not follow from one another, and `what`
names what a phase is in the question ("pattern"). During such a question the player's graphs and numbers are shown
above it, without its controls or captions.

**Check and look.** `npm run check:study` builds every body motion from the manifest's boxes and checks every state's
motion by the scene rules. In the console:

```js
anatomy.applyStudy(anatomy.STUDY.find((s) => s.key === 'respiratory'))
anatomy.motion.states()        // ['Quiet breath', 'Deep breath', …]
anatomy.motion.setState(1); anatomy.motion.set(0.3)
anatomy.motion.state()         // { key: 'body:breathing:deep', t, phase, state, slots, rigid, fields, … }
anatomy.quiz.previewPhase('breathing', 1)
```

Look from the front, the side, the back and below, with the skin on and off, on both bodies, at the extremes of the
curve: bones must stay on their joints, nothing may pass through its neighbour, and after leaving the view the body
must be as it was.

## The whole body, system by system

What there is for each system of the MCAT outline. "Scanned" is a surface from the Visible Human (HuBMAP reference
organs); the rest of the body is the Z-Anatomy atlas. Every microscopic scene has its own quiz; those marked
(real) are made from real data, the rest are in-house drawings.

| System | The body | Opened or cut | Under the microscope |
|---|---|---|---|
| Nervous | brain, spinal cord, nerves, scanned eyes, ear | brain by lobe, down the middle, deep nuclei; eye (three coats, lens, ciliary body, macula, fovea, optic disc); ear with the inner ear from a micro-CT scan | neuron; real neurons: five traced cells (real); synapse; molecules of the synapse (real); cerebral cortex and glia (real); cerebellar cortex; spinal cord and a reflex; retina; real retinal neurons: seven traced cells (real, macaque and human); organ of Corti; cochlea, whole: real hair cells and ganglion (real, mouse); taste bud; smell (nose lining and olfactory bulb); cornea and lens (the five layers, the endothelial pump and oedema; lens fibres without organelles, crystallins, cataract; drawn) |
| Endocrine | all the glands | by gland | pituitary and hypothalamus; pineal; adrenal cortex and medulla; adrenal cortex: making steroids, and congenital adrenal hyperplasia (21-, 11β- and 17α-hydroxylase; drawn); thyroid follicles (with C cells and the edge of a parathyroid; its motion names the sodium-iodide symporter and its blockers, pendrin, thyroid peroxidase and the thionamides); pancreatic islet |
| Respiratory | airway, lungs by lobe, diaphragm | lungs and airway | airway wall (cilia, goblet cells, pulmonary neuroendocrine cells, muscle, cartilage); alveoli (with Laplace's law and surfactant); lung, a real block of alveoli (real) |
| Circulatory | scanned heart; arteries and veins | chambers, valves, chordae, papillary muscles, conducting system | cardiac muscle; heart muscle cells: a real block (real); blood; white cells: three real cells (real, cell lines); artery, capillaries and vein; fetal circulation (the three shunts); fetal heart and great vessels (real, from MRI); red bone marrow; bone marrow: a real block with its vessels (real); blood groups (ABO and Rh antigens, transfusion, agglutination); haemostasis in a torn arteriole (spasm, platelet plug, the cascade, fibrin); in the blood scene, a sickled cell with its HbS fibres and an iron-deficient cell |
| Lymphatic, immune | spleen, thymus, tonsils, node groups, ducts | by organ | lymph node (real, from a mouse node); Peyer's patch and secretory IgA (M cells over the dome, the follicle's switch to IgA, plasma cells making dimeric IgA with its J chain, the polymeric Ig receptor and the secretory component; drawn); hypersensitivity, types I to IV (IgE on a mast cell; antibody, complement and ADCC on a red cell; immune complexes in a vessel wall; a memory TH1 cell and a macrophage; drawn); tonsil (MALT: crypt, M cells, follicles, no afferent lymph; drawn); spleen; spleen, real vessels of the red and white pulp (real); thymus; molecules of immune recognition (real: antibody, MHC, T cell receptor); red bone marrow; bone marrow: a real block with its vessels (real); blood (the white cells) |
| Digestive | canal, liver, gallbladder, pancreas, glands | by organ | tooth in its socket; stomach pits and glands; intestinal villi (with the enteroendocrine cells: secretin, CCK, GIP, motilin, GLP-1); the absorptive cell, carrier by carrier (SGLT1, GLUT5, GLUT2, PepT1, chylomicrons, iron under hepcidin, B12 and intrinsic factor; drawn); large intestine lining; liver lobule (zones 1 to 3 of the acinus, stellate cells in the space of Disse with their processes and vitamin A droplets); liver cells: a real block (real, mouse); bilirubin and bile acids: the enterohepatic circulation, the three jaundices and the jaundice of the newborn (drawn); Peyer's patch and secretory IgA (drawn); pancreatic islet and acini (with the incretins GIP and GLP-1 on the beta cell) |
| Excretory | scanned kidneys; ureters, bladder | cortex, pyramids, calyces, pelvis | nephron; nephron cells, segment by segment (SGLT2, NHE3, NKCC2, NCC in the early distal tubule, TRPV5 and the first ENaC in the late distal and connecting tubule, ENaC and aquaporin-2 in the collecting duct, the diuretics; drawn); collecting duct principal cell; glomerulus: a real piece (real, mouse); bladder wall, empty and full |
| Reproductive | male and female organs | by organ, each body | testis (seminiferous tubule); testis: a real block of seminiferous tubules (real); sperm cell; ovarian follicle and egg; uterus lining through the cycle; the first week (zygote to blastocyst); germ layers and the neural tube; germ layers in real embryos (real, mouse); the embryo from four to eight weeks (real: six embryos); the fetus, 20 to 36 weeks: trunk organs, brain and head (real, averaged MRI); placental villi; placental villi, a real block (real); erectile tissue, the corpus cavernosum, flaccid to erect (sinusoids, trabecular smooth muscle, helicine arteries, subtunical venules, the two-layered tunica albuginea, NO, cGMP and PDE5; drawn); vaginal and cervical epithelium (glycogen, lactobacilli, the transformation zone and HPV; drawn) |
| Muscular | every muscle, with its attachments; movement | by muscle | muscle fascicles and their sheaths (epimysium, perimysium, endomysium; slow and fast fibres; recruitment); skeletal muscle fibre; sarcomere; skeletal, cardiac and smooth muscle compared; thick and thin filaments (real); smooth muscle; cardiac muscle (with the heart) |
| Skeletal | every bone; joints | spine, knee | bone (osteons, spongy bone, cells); osteocyte network: lacunae and canaliculi (real, sheep); red bone marrow; bone marrow: a real block with its vessels (real); growth plate (its zones, and two days of growth); bone remodelling unit (osteoclast, ruffled border, sealing zone, RANKL–OPG, the cycle; cutting and closing cones); intramembranous ossification (the skull vault forming, step by step); fracture healing (haematoma, soft and hard callus, remodelling); fibrocartilage of the intervertebral disc (crossed lamellae, nucleus pulposus); synovial joint (cartilage, capsule, ligament, tendon; osteoarthritis and rheumatoid arthritis); gout and pseudogout: urate and CPP crystals in joint fluid under a red compensator, uric acid, the drugs (drawn); cartilage and tendon at the scale of their cells; elastic cartilage (the ear, the epiglottis) |
| Skin | the surface | | skin (layers, hair, glands, receptors); thick skin of the palm beside thin skin (stratum lucidum, friction ridges); touch receptors: real nerve endings (real, mouse) |
| Every cell | | | cell and its organelles; apoptosis: the extrinsic (Fas, caspase-8) and intrinsic (p53, Bax and Bak, Bcl-2, cytochrome c, the apoptosome, caspase-9) routes, the executioner caspases and the eat-me signal (drawn); a real cell: a slice of a human cell (real); cell membrane (real proteins); the human kinome (predicted by AlphaFold, not measured); the electron transport chain and ATP synthase (real); ten pathway scenes with real molecule shapes: glycolysis and the citric acid cycle; gluconeogenesis; glycogen; the pentose phosphate pathway; burning fat (beta-oxidation, ketone bodies); making fat; making cholesterol; amino acids and the urea cycle; making amino acids; making nucleotides; nucleotides (bases, base pairs from a DNA crystal, ATP and dATP; real molecule shapes); DNA and nucleosomes (real); gene regulation: the lac and trp operons, enhancers, Mediator and histone acetylation (drawn); protein structure (real: haemoglobin, transthyretin); ribosomes and translation (real: a human ribosome with its tRNAs); mitosis; mitosis in a real cell (real: one living cell at six moments); meiosis |

Chemistry: the fuel pathways (glucose to ATP by glycolysis, the link step, the citric acid cycle and the electron
transport chain; the burning of fat; the disposal of nitrogen as urea) and the synthesis pathways the MCAT lists
(gluconeogenesis, glycogen, the pentose phosphate pathway, fatty acids, cholesterol, amino acids, nucleotides).
In all of these every molecule has its real shape, from measured coordinates; the arrows and the layout
are a diagram. Individual protein molecules are shown at the synapse and in the sarcomere (drawn) and at the cell
membrane, in the mitochondrial membrane, in the filaments of muscle, and in the DNA and protein scenes (real).

How the teaching text was checked: every description, quiz clue and note of the scenes, and the quiz facts of
`study.ts`, were read by independent automated readers told to look for errors and to check doubtful statements
against sources they opened (OpenStax Anatomy & Physiology 2e and Biology 2e, PubMed, the data records
themselves). For the drawn scenes they reported 42 problems in about 900 passages; for the scenes on real data,
checked one by one as they were built, 598 more, all since corrected. The second kind of check found things the
first could not: that complex IV in the "human" supercomplex entry is the cattle enzyme, that a dictionary record
of carbon dioxide is bent because it was bonded to an enzyme, that a traced "living" cell was filled after death,
that the imaged block of the real cell holds parts of two neighbours. That is a second reading by software, not a
review by an anatomist or an MCAT teacher.

What the scenes are: most are drawings in three dimensions built from sizes, not scans of tissue; their shapes are
simple (cells are mostly balls, columns and tubes), and each scene's notes list what was simplified. Those made
from real data are listed under Scenes on real data, with what was done to each.

## Skin, and male or female

The atlas's own skin is a set of regional patches with one flat tile for a texture: it reads as a mannequin. The
skin shown now is MakeHuman's body (CC0): one continuous surface with a photographic texture, eyes, eyebrows,
eyelashes and hair. `pipeline/skin/` builds it in three stages.

1. **Pose** (`pose.py`). MakeHuman stands with the arms out and the palms down. Each limb segment of its skeleton is
   carried onto the atlas's joint centres (`rig_joints.json`, written out from the app's movement rig); the trunk
   and head by a smooth map through the hip, shoulder and crown levels. The mesh follows through MakeHuman's own
   vertex weights.
2. **Fit** (`wrap.py`). Thirty-six rounds: every vertex looks for the nearest point of the atlas's outer skin that
   faces the same way, and the mesh moves towards those points as a smooth field, stiff at first and then looser.
   The body ends within a tenth of a millimetre of the atlas's skin; the head is held stiffer and keeps MakeHuman's
   features at the atlas's size. Eyes, mouth and ears are not fitted but carried by the skin around them.
3. **Cut** (`build.py`). Each polygon takes the name of the atlas region under it, so the 236 named regions, their
   descriptions, dissection and the movement rig's handling of skin all work as before. Each patch gets an inner
   wall 2.8 mm down (none around the eyes, nose, mouth and ears, where the form is thinner than that).

`python3 build.py <work dir>` then `install.py <work dir>` then `npm run optimize integumentary integumentary.f`.
The work dir holds what is not in the repository: `atlas_skin.glb` and `manifest.before.json` (the skin and manifest
as `build_assets.py` writes them) and `assets/` (the texture and hair files named in LICENSES.md).

**Female** (`female.py`, `web/src/sex.ts`). The atlas is one male body, so the female is that body carried to a
female frame: stature 0.93 of the male's, shoulder joints 0.90 as far apart, hip joints 0.98 (common adult
proportions, not a measurement of anyone). MakeHuman's female flesh is put on that frame, and everything under the
skin follows by a smooth map of space, stored as a grid of displacements (`female.warp.bin`, 12 mm cells, 2 MB)
that the app applies to each mesh when Female is chosen. Where the female is slimmer the tissues are drawn in with
the skin; where she is fuller (breasts, hips, thighs) they stay, and the difference is the fat under the skin.
The switch is the first control in the row of layers.

What the female body is not:
- Its **pelvis is a real female pelvis**, and so is what is in it: the Visible Human Female, as published by the
  HuBMAP Human Reference Atlas (CC BY 4.0). `pipeline/skin/vhf.py` scales her to this body's stature, sets her sacrum
  on its spine, and hangs the legs from her hip sockets (197 mm apart, against 170 on the male), at the length that
  reaches the floor. The atlas's own pelvic bones are fitted onto hers vertex by vertex (median 1 mm), and those
  pairs go into the map of space with the skin, so the muscles, ligaments, vessels and nerves of the atlas's pelvis
  are carried to the real bone. From the scan: hip bones, sacrum, coccyx, bladder, rectum, uterus, cervix, vagina,
  ovaries, tubes and fimbriae, the broad, round, cardinal, uterosacral, ovarian and suspensory ligaments, the
  uterine arteries and veins, and the gland, ducts and ligaments of the breast.
- **Modelled on that pelvis** (`female_parts.py`), because no open scan-derived model of them was found: the
  clitoris with its crura, the bulbs of the vestibule, labia minora and vestibular glands, the urethra, the ovarian
  arteries and veins (down the scanned suspensory ligament), and the nerves to the organs (pelvic splanchnic and
  hypogastric nerves, the pelvic and uterovaginal plexuses, the dorsal nerves of the clitoris). Every description
  says whether a structure is scanned or modelled. The pudendal nerve, the internal iliac and pudendal vessels and
  the pelvic floor are the atlas's, carried.
- Above the pelvis the skeleton is still the male one reshaped.
- The head keeps the form it has on the male, at the female's size.
- Posing and the Move tab's rig are on the male body only (the joint rig is built on the atlas's own joint centres); a muscle's action is also played on the female body, with the same angles.

**What the skin is made of: photographed, drawn and computed.**
- **Photographed:** the skin's colour everywhere is MakeHuman's photograph (`young_lightskinned_male/female_diffuse`,
  CC0), only taken down a little (×0.80, 0.76, 0.74) because the shader adds the light that skin scatters. It is
  2048 pixels for the whole body (about 1 mm a pixel on the trunk): enough for colour, too coarse for the surface.
- **Drawn (`pipeline/skin/detail_map.py`, written into `web/src/skindetail.ts`):** the relief below a millimetre, one
  tileable map 20 mm a side: furrows that cut the surface into small plateaus, running mostly in three directions and
  deeper or fainter at random, finer lines inside the plateaus, and pores. Its sizes are from published measurements of
  skin's microrelief and pores (furrows 0.75 mm apart and up to 45 µm deep, pores 0.08 to 0.17 mm across); how they
  are arranged is drawn. It is laid on the body at that real size, projected along the three axes of the body's rest
  frame (so it does not slide when a motion moves the skin), fades out where a pixel covers more than about 0.6 mm,
  and is laid once more three times larger and faintly for arm's length, where it stands for the larger pores and
  fine wrinkles a face shows there (drawn, not measured). Per region (`loader.ts`, `SKIN_TRAITS_DRAWN`, blurred over a
  few centimetres so no border shows): oilier (smoother, shinier) on the forehead, nose and chin and the middle of
  the chest and back, drier on the limbs; deeper creases over the backs of the hands, the knees and the elbows; finer
  on the lips; thin at the ears, the fingers and the wings of the nose. Slow patches a centimetre or two wide make
  the skin a little redder or paler, oilier or drier (noise).
- **Computed in the shader (`materials.ts`, "soft light"):** light that enters skin comes out a few millimetres away,
  red farther than blue. Drawn per pixel: each colour's light wraps past the terminator by its own amount (red the
  most) and red is lit with the surface before the fine relief, so shadows on skin turn warm and soft instead of grey;
  the edge of a cast shadow is warmer than its middle; the thin parts let red light through from behind. These are an
  approximation with chosen strengths (`..._DRAWN`), not a simulation; the screen-space subsurface pass (`sss.ts`)
  still blurs the lit skin on top when it is on. Reflection is skin's (index 1.4), broad and low (roughness 0.62
  where dry to 0.47 where oily, rougher in the furrows), with a thin oily coat only where the skin is oily.
- **Looked for and not found usable:** an open-licensed scan of real skin relief or a sharper photograph to use instead
  of the drawn relief. MakeHuman's own skins (1.0, 1.1 and 1.2 asset mirrors) are 2048-pixel colour photographs only,
  with no normal or specular maps; its community skins with normal maps (CC0) are hand-sculpted muscle relief, not
  scans; ambientCG and Poly Haven (CC0) have no human skin; cgbookcase (CC0) has none; the USC "Digital Emily" scans
  are for research and illustration only (not an open licence); Wikimedia Commons refused the build machine's
  automated searches, and Sketchfab's downloads need an account, so neither was used. A real, open scan of skin
  microrelief could replace `skindetail.ts` without other changes.
- **On a phone:** the relief costs two to six texture reads per pixel of skin, only close up; the `lite` governor
  leaves it off while a motion plays slowly (with anti-aliasing and bloom); the soft light stays (it costs a few
  instructions) and follows the "subsurface" option. The see-through (glass) skin draws no relief.

Eyebrows and eyelashes are blended at their soft edges, not cut out. The head keeps MakeHuman's own face, moved almost
as one piece; only the nose is fitted to the atlas, over its cartilages.

**The perineum** (`perineum.py`). MakeHuman's body is smooth and closed between the legs, and no open model of the
vulva or the anus could be put on it, so they are modelled on this body (in-house, CC0), from real-body data. All of
the outer surface of the vulva and the anus is modelled, not scanned; what is scanned is the organs it opens into.
- Checked and not used: "Pelvic Organs from MRI" (audreybyrd, Sketchfab, CC BY 4.0), a 3D model made from a
  high-resolution MRI of a 25-year-old woman (2022). Downloaded, welded and fitted to this body's scanned bladder,
  rectum, uterus and vagina (one scale, 0.89 of its millimetres; 4 to 8 mm median off; `pipeline/skin/mri_check.py`),
  its "vulva" turned out to be a smooth convex pad (75 x 40 x 27 mm) with three round tunnels through it, for the
  urethra, the vagina and the anus: no labia majora or minora, no cleft, clitoris, prepuce or vestibule. Its surface
  is no better than the drawn one, so nothing of it is used. Its openings agree with ours (vaginal 11 x 14 mm there,
  11 x 13 mm here).
- The skin around the perineum is divided finer (each quad into 5 x 5, about 4 mm), its photograph divided with it,
  so the texture runs on without a seam; the coarse quads beside it take the new points.
- Female: the floor of her perineum is lifted (up to 3 cm) to where the Visible Human Female's own skin is, measured
  under her own scanned rectum and vagina. MakeHuman's female was lower there, which had left the rectum 7 cm above
  the skin. The lift is one smooth field over the ground plan, how far her skin lies above MakeHuman's floor (masked to
  the arch between the thighs, smoothed over 3 mm), applied to every point of the fine grid as a vertical shear, which
  cannot fold the skin; the grid is then smoothed where it lies (a thin-plate fit held at the coarse mesh: 0.5 mm moved
  at the median, 2 mm at the 95th percentile). The photograph is then spread evenly over the finer grid (a harmonic map
  held at its edges and seams): divided with the base quads, it had been drawn out into streaks along the lift.
- The anus is cut below the scanned rectum, and its margin turns in, in four rings, to a near-closed opening, with
  nine radial folds (corrugator cutis ani) as smooth waves that deepen towards the middle; an anal canal (in-house,
  40 mm, the published length in women; Nivatvongs et al. 1981) joins it to the rectum. On the back the skin's
  photograph is cut down the midline, its two halves at opposite edges of the image: every new polygon now takes its
  texture from one side (before, polygons across that cut smeared the whole image into spikes).
- The pudendal cleft runs 81 mm between the labia majora (labia majora 93 mm long on average, SD 13, range 70 to 120,
  in the 50 women measured by Lloyd et al. 2005), drawn a little parted (lips 13 mm apart). Each cross-section is one
  smooth curve: from the fold beside the thigh round the convex labium majus (as wide as the arch between this
  body's thighs allows, which is the Visible Human Female's measured skin) to its lip, up its medial face to the
  interlabial sulcus, then across the floor of the vestibule: skin as far as Hart's line at the base of the labia
  minora, moist mucosa inside it, recessed 2.5 mm in the middle. The vaginal orifice (joined to the scanned vagina)
  has the low rim of the hymen or its remnants; the external urethral orifice (joined to the in-house urethra) stands
  on a slight mound. The in-house labia minora (15 mm from base to free edge, inside the published range of 7 to 50 mm;
  Lloyd et al. 2005; their free edges hanging in towards each other) and the glans of the clitoris (Reproductive
  layer) stand in the cleft;
  the Skin view shows them with the skin on the female body. Mons pubis, labium majus, prepuce of the clitoris,
  vestibule and the two orifices are named, tappable parts, in the Skin view, the "Vulva and perineum, from outside"
  organ view and the quiz "External genitalia and perineum (female)"; each card says it is modelled.
- Male: the anus is cut under the centre of the atlas's external anal sphincter, with the same margin, and an anal
  canal (in-house, 44 mm, the published length in men) runs up through the sphincter to the rectum (the atlas's mesh
  it calls the sigmoid colon, which BodyParts3D calls the rectum; see "Gut and male pelvis: parts added"). It is in a file of its own (`perineum.glb`).
- In the app the skin of these regions is drawn smoother and less oily than the trunk's (`loader.ts`, skin traits: relief
  0.35, oil 0.1): at the grazing angles between the thighs the full relief had read as white streaks. The lining of
  the vestibule and the labia minora is a little redder than the gut's mucosa (`VESTIBULE_COLOUR_DRAWN`).
- What is drawn, not measured: how far the labia are parted and how deep the cleft is (15 mm at the vaginal
  opening), the width and roundness of the labia majora, the size of the labia minora, the width and recess of the vestibule, the hymenal rim and
  the urethral mound, the openings' sizes (the orifices and the anus are drawn a little open; in life they are
  closed), the folds round the anus.
- Measured against real bodies: anal canal 41 mm on the female (40 mm published), cleft 81 mm (labia majora 93 mm,
  range 70 to 120, Lloyd et al. 2005), clitoris to urethral opening 24 mm (28.5 mm, range 16 to 45), and the perineum
  on Lloyd's own landmarks, the posterior fourchette (taken as the back of the vestibule's floor) to the front of the anal
  margin (where the drawn margin, 6 mm from the anus's centre, turns in), 31 mm (31 mm, range 15 to 55; Lloyd et al. 2005,
  whose abstract defines it as "distance from the posterior fourchette to the anterior anal margin"). Measured in round 11 on
  the shipped `integumentary.f.opt.glb`, straight-line. The build log's figure, posterior commissure of the labia majora to
  the centre of the anus, 37 mm, is on other landmarks and is not comparable with Lloyd's. Both are set by the scanned vagina
  and rectum; the margin's 6 mm is drawn.
- The arch between the thighs is narrow (the Visible Human Female's thighs lie together; her skin there is followed),
  so the labia majora cannot be drawn wider than about 8 mm each from lip to the fold beside the thigh without
  reshaping the thighs (a wider cut no longer leaves one clean rim on that grid).
- No inner wall under the finer grid (as at the lips and eyelids): a section through the perineum shows the skin
  as a sheet.

Known faults of the new skin:
- With the skin and the skeleton both shown, the tip of the nasal cartilages shows at the nose: the two noses are
  not the same shape.
- The seam test finds gaps again in some poses (up to 9 mm at the gluteal fold with the hip flexed, 6 mm between
  the shoulder blades): the patch borders are not where the atlas's were. At rest there are none.
- Three small regions of the ear and lip have no patch of their own (`Apex of auricle`, `Auricular tubercle`,
  `Tubercle of upper lip`).

## Articulation

Z-Anatomy ships a joints file (capsules, ligaments, cartilage, menisci). The joint rig that moves the skeleton
within its anatomical ranges, with the soft tissue following, is described under Movement below.

## Section and dissection

The section plane has two modes (the "cut" selector under Section):

- **everything (slice)**: every tissue is cut at the plane and the cut is capped with a solid, tissue-specific surface
  (cortical and spongy bone, fascicled muscle, tendon, skin / fat lobules / connective tissue, vessel wall and lumen).
- **skin, fat and bone (dissection)**: skin, fat, fascia, bone and cartilage are cut; muscles, tendons, ligaments,
  vessels and nerves are left whole. A whole-kept organ whose centre lies in the removed half is taken away in one piece.

The caps are drawn in screen space by `web/src/section.ts` (inside/outside counts per tissue group, a cap-id pass, a
windowed distance transform and a procedural composite). Per-vertex attributes written by `web/src/loader.ts` carry
what every shader needs: fibre direction and baked AO (`color`), tissue class and organ hash (`organ`), organ centre
(`ocentre`). Fibrous tissue is shaded procedurally along origin-to-insertion fibre fields.

## What the cut can and cannot show

- Open sheets (retinacula, joint capsules, aponeuroses modelled as a single surface) are listed in
  `web/public/assets/sheets.json` by `web/scripts/annotate-open.mjs`. They are clipped by the section but never capped.
- Fascia (membranes, sacs, envelopes) is clipped but not capped: "inside a membrane" has no reliable meaning.
- The skin arrives as regional double-walled patches (outer wall, inner wall, a rim between them). The loader splits
  each patch into smooth sheets at its creases and lets every sheet vote on which wall it is, by counting the walls a
  ray crosses on its way out (`classifySkinWalls`); the source's own "Skin-in" marking, carried through the build as
  class `skin_in`, is one more weak vote. It then rebuilds the outer normals across patches, so borders do not show.
  The body interior is decided per pixel from the nearest outer-skin faces behind the plane, not by counting every
  skin face along the ray, so a mistake in one body part cannot leak into another.
- In a dissection, an organ that is left whole is still cut when the plane passes through its middle (the diaphragm,
  the heart and the aorta in a mid-sagittal cut), and removed in one piece when it lies mostly in the removed half.

## Movement

`web/src/motion.ts` is a joint rig over the rest pose (the Movement panel).

- **Joints and ranges.** Neck, trunk, and on each side shoulder, shoulder girdle, elbow, forearm, wrist, each finger,
  thumb, hip, knee, ankle and each toe, each with its anatomical degrees of freedom and range of motion in degrees
  (the AAOS normal values, the same as the muscle-action table; the trunk, the girdle, the fingers and toes after Kapandji). The four fingers and the five toes can also be moved as a set. A pose can only hold values inside the range: asking the knee
  for 400° gives 135°.
- **Shoulder girdle.** The shoulder's angles are those of the arm against the trunk. Past the first 30° of raising
  the arm, the shoulder blade supplies two fifths of the movement, up to 60° of the full 180° (over the whole movement the classic 2:1
  rhythm), and the shoulder joint itself the rest (120°). The blade turns upwards about a point on its spine, on an
  axis set 50° forward of the frontal plane (the chord of its curved path round the ribs), so its lower angle travels
  outwards and forwards to the side of the chest; the collar bone turns at the breastbone to keep its outer end on
  the acromion. The muscles on the blade and the ligaments of the joint travel with it. A shrug raises the collar
  bone at the breastbone while the blade, hanging from its end, stays upright: the shoulder and the arm are lifted,
  not tipped outwards.
- **Armpit.** The chest and back muscles that insert on the upper humerus (pectoralis major, latissimus dorsi, teres
  major) and the skin over them do not turn with the arm: they are drawn after their insertion, the more the nearer
  they lie to it, and never into the chest wall. The skin is told apart as arm or trunk by its named regions (the
  two meet at a seam round the armpit, whose vertices move as the arm's); a muscle of the trunk that is attached to
  neither the humerus nor the shoulder blade (the serratus under the armpit) stays on the ribs.
- **Hand and foot.** Each finger flexes at its knuckle, middle and end joint; the thumb abducts and opposes at its
  base (opposition turns it about the line of its metacarpal) and flexes at its two joints. Joint centres lie between
  consecutive bones in proportion to their lengths, and each finger is a sleeve round its own line of bones (a point
  belongs to the finger whose bones are nearest). Each toe turns at its metatarsophalangeal joint and owns the strip
  of the forefoot in front of it; the strips share out the whole forefoot, so the five together move it as one (the
  heel raise is unchanged).
- **Muscle girth.** A spindle-shaped muscle with recorded attachments keeps its volume: when it is shorter than at
  rest it is thicker by the square root of the shortening, most at the middle of its belly, and thinner when it is
  stretched (elbow bent to 130°: the long head of biceps 12 % thicker, the triceps 6 to 9 % thinner). The skin over
  it is carried out, or let in, with its surface. Flat sheets and fans are left as they are.
- **Raised shoulder.** The skin over the shoulder blade, down the back and round the side of the chest, goes with
  the blade whole, so that neither the blade nor its muscles come through when it swings out under a raised arm; on
  the front of the chest only the skin above the armpit does. What lies under the skin is drawn further back the
  higher the arm is raised.
- **Skin.** The skin comes as coarse patches; at load each triangle is split in four, up to twice, until its edges
  are under two centimetres, so a crease is a curve and not a few flat facets. New vertices on the rim of a patch
  stay on the straight line between the ends of their edge in every pose, so neighbouring patches still meet without
  a gap. The skin of the thigh, and everything else that belongs to a leg, goes with that leg right up to the
  midline, where the thighs meet; the perineum between them is shared out across the midline.
- **Seam test.** `anatomy.seamTest()` in the browser console reports, for the pose on screen, every pair of skin
  patches whose shared rim has come apart (vertices that coincide at rest and no longer do). Over sixteen poses
  covering every joint it finds none in fourteen; what it does find is under 2 mm (behind a knee bent to 135 degrees,
  in the perineum with a hip flexed or abducted, at the left forearm with the elbow fully bent).
- **Joint centres** are measured from the skeleton in the manifest (bone bounding boxes, the acetabulum landmark),
  not typed in: the centre of the humeral head, the axis through the femoral condyles, the dome of the talus, the
  metatarsal heads, and so on. Pronation turns the radius about the line from its head to the head of the ulna.
- **Tissue.** Every vertex follows a joint by a weight that depends only on where it lies in the rest pose; the
  joint's rotation is applied scaled by that weight, so tissue crossing a joint bends, and the spine's rotation is
  spread over its vertebrae. Bones are rigid (one weight per bone). The kneecap glides in the femoral groove on its
  ligament and the tibia turns inwards as the knee bends (the screw-home mechanism read backwards); the elbow bends
  about its oblique axis through the trochlea and the capitulum; the ankle bends about its oblique talocrural axis and
  the foot inverts and everts about the subtalar axis (a new degree of freedom of the ankle, −15° to 35°, AAOS), the
  talus staying in the ankle. These are measured on the bones' meshes the first time the body is posed, the same
  rules as a muscle's action (see *Joints as they move*, under the muscle's action above). All soft
  tissue uses the same weights, so the pose is one continuous warp of space.
- **Heel raise.** Ankle plantarflexion with equal toe extension; the body is moved so the forefoot stays planted, so
  the foot turns about the ball and the body rises. The panel reports the angle, how far the heel and the body rise,
  the lever arms of the ground force and of the calcaneal tendon about the ankle, the tension the tendon needs to
  hold the pose (ground force x its arm / the tendon's arm) and the compression at the ankle, for a 70 kg person on
  both feet.

- **Muscle lengths.** For a muscle with recorded attachments, the origin-to-insertion distance is followed through
  the pose, each footprint carried by the bone it sits on (a head that inserts through a common tendon uses that
  tendon's insertion; the quadriceps is measured to the kneecap at rest plus the way the kneecap glides down the
  femoral groove, its excursion). Select a muscle to see its length at rest and now: bending the knee to 90° shortens
  semimembranosus by about 62 mm and stretches rectus femoris by about 34 mm, the kneecap's glide down the femur on
  this body (45 mm before the kneecap was given its own path, as an arc round the knee).
- **Interactions.** Muscles that cross two joints limit one by the other: no pose may stretch the hamstrings, the
  rectus femoris or the gastrocnemius beyond the length they reach in a clinical reference posture (straight-leg
  raise to 85°, full knee flexion at a neutral hip, 10° of dorsiflexion with the knee straight). So hip flexion
  stops at 85° with a straight knee and reaches 120° with a bent one; knee flexion stops short of its 135° with the hip
  extended; dorsiflexion is 10° with a straight knee and 20° with a bent one. The slider says which muscle held it.

Limits of this rig: it is a kinematic warp, not a simulation of soft tissue, and the armpit is where that shows.

- **Armpit.** From the front and the back, raising the arm is clean up to about 120°. Seen from below it is not, from
  about 90°: the skin between the chest and the arm is a stretched, creased web, not a hollow between two folds,
  and a little muscle can show at its top. Beyond 120° the muscles round the armpit (pectoralis major, latissimus
  dorsi, teres major, the deltoid), each intact on its own, pass through one another: nothing in the rig makes one
  muscle slide over the next. Three ways of settling skin and muscle on what lies under them were tried (rays along
  the skin's normals, tying each skin vertex to the muscle beneath it, pushing every vertex out of the nearest
  deeper surface) and all made it worse: these meshes are thin sheets and open shells with no dependable inside.
- **Shoulder blade.** It follows one fixed axis, not the curved surface of the ribs, so under a fully raised arm the
  side of the chest stands out more than a real one, and the gap between the blade, the trapezius and the latissimus
  (the triangle of auscultation) opens wider than in life. A blade that glides on an ellipsoid fitted to the ribs (its lower
  angle held to the surface by a tilt solved at every angle) was built and is right for the bones alone, but the skin
  and the muscles round it cannot follow that tilt as one stiff piece without being pushed into the chest wall, and
  left on the simpler path they part from the blade at the shoulder; it was taken out again.
- **Muscle girth.** Flat muscles keep their thickness: a sheet a few millimetres thick would change by well under a
  millimetre.
- **Deep creases.** In a closed fist, a fully bent knee or a toe bent far up, tissue folds over itself; this is
  hidden by drawing what lies under the skin slightly farther back while posed. Occlusion baked for the rest pose is
  mostly let go while posed, so that tissue a pose uncovers is not left dark.

### Posing by dragging

**Move › Pose by dragging** (or `anatomy.dragPose.setOn(true)`) lets the body be posed by hand: hold a limb and drag
it. `web/src/dragpose.ts` does it, over the same rig as the sliders, so the skin, muscles, bones, vessels and nerves
follow exactly as they do for a slider (one continuous warp; the seam-free skin rules above apply).

- **What can be held.** A hand, forearm, upper arm, a finger or the thumb, a foot, lower leg, thigh, the toes, and the
  head. Bone, muscle, skin, a vessel: whatever is hit, the part held is told by the rig's own weights at the rest-pose
  position of the point hit (a bone by its centre), the weights that carry that tissue with the joints. The trunk is
  not held: one finger on the trunk or on empty space turns the view as before, and two fingers anywhere turn and zoom
  it (a second finger arriving during a drag puts the limb back where the drag found it and hands both fingers to the
  view). When the switch is off nothing changes: a drag turns the view, a tap names, a double tap zooms.
- **What a drag moves.** *Whole limb* (the default): a hand or a forearm moves the shoulder (flexion, abduction, and a
  little rotation) and the elbow; a foot or a lower leg the hip and the knee; an upper arm or a thigh the shoulder or
  the hip alone; a finger its three joints (the thumb its base, knuckle and end joint; its opposition is left to the
  slider); the toes all five together; the head the neck. *One joint*: only the joint just above the part held (the
  wrist for the hand, the elbow for the forearm, the ankle for the foot, the knee for the lower leg, the one finger
  joint). The chip at the top while posing switches between the two, resets the pose and ends posing.
- **How.** The grabbed point is pulled towards where the finger is on a plane through it facing the camera. The angles
  that put it there are found by damped least squares (a Jacobian measured by turning each angle of the chain by one
  degree, ten iterations a frame; the damping, the step limit, the 0.35 preference given to rotation and the 0.4 given
  to moving a dragged leg sideways are chosen by trying, named `..._DRAWN` in the file). Pulled beyond its reach, a limb should stop stretched towards the finger,
  not be twisted a fraction of a millimetre a frame to the ends of all its ranges: so the target is first brought back
  within the limb's length from its root joint (shoulder to elbow to the point held, straight; onto the sphere round the
  joint when one ball joint is moved alone), and a step is taken only if it brings the point at least half a millimetre
  nearer (else half of it, a quarter, or nothing). An end of range is still named while the finger pulls beyond it. A view from the front or the back
  leaves it open whether a lifted limb goes forwards or backwards; the target is set towards the body's front by about
  a third of the drag along the line of sight (`FORWARD_SHARE_DRAWN`), none in a view from the side. Every angle goes in
  through `Rig.set`, which clamps it to the joint's range of motion and to the stretch limits of the two-joint muscles:
  no pose outside them can be reached by dragging.
- **What is shown.** While dragging, a card names the part held and lists every angle of the chain, each with a bar of
  its normal range (the rest angle marked) and the range in words. When a joint stops at the end of its range while
  the drag still pulls on it, the row turns red and says *end of range* (or *held by the hamstrings*, the rectus
  femoris or the gastrocnemius, for the two-joint limits), and the readout is outlined in red. At the hinge being bent
  (elbow, knee, ankle, wrist, a finger joint, the toes) an arc is drawn over the body from one end of the range to the
  other, about the joint's axis as the pose has turned it, with the segment's line now (gold, red at an end) and at rest
  (dashed). The arc is exact for a joint's first degree of freedom, the only one drawn; the shoulder and hip get no arc
  (their angles are those of the arm or thigh against the trunk, with the shoulder blade's share, and an arc in one plane
  would mislead). Under the angles, the movement that changed most in the drag and the muscles that `muscledata.ts`
  names as its prime movers (*Elbow flexion is made by biceps brachii, brachialis, brachioradialis*). That is the table's
  concentric action: with gravity helping, lowering a limb is done by those muscles lengthening, which is not modelled.
  The muscles are named, not coloured on the body (colouring them would take a motion's shader slots).
- **What is measured and what is typical.** The angles are the rig's anatomical angles, computed from the pose: not
  measured on a person. The ranges they are held to are the typical healthy adult values of the rig (AAOS, Kapandji where AAOS gives none,
  the table under *Joints and ranges* above): real people differ with age, sex and training (Soucie et al. 2011). The
  shoulder's 180° of raising includes the shoulder blade's share (2:1 rhythm after the first 30°).
- **The pose stays.** While posing is on, no motion of the body is taken up (breathing, the heartbeat, walking, a
  muscle's action all start from rest and would put the body back), so the pose stays while systems and views are
  browsed; the Move page's sliders show the dragged angles. Turning posing off lets a view's motion of the body be taken
  up again, which starts it from rest, as before. Reset (on the chip or the Move page) puts the body back exactly. A quiz,
  a muscle's action and switching to the female body turn posing off; the rig, and so posing, is on the male body only.
- **Checked** in headless Chromium (390 x 844 touch, 1280 x 800 mouse) with synthetic pointer events
  (`anatomy.dragPose.screenOf(...)` gives where a joint is on the screen). The hand dragged far above the head: shoulder
  abduction 165°, flexion 20°, external rotation 67°, the elbow nearly straight (11°); with the hand pulled on past its
  reach, the straight elbow is named *end of range*. The forearm, one
  joint, dragged on from a view from the side: the elbow stops at 150° flexion, *end of range*, the arc red. The lower
  leg, one joint: the knee to 80°; dragged forwards instead, it stops at 5° of hyperextension, *end of range*. The foot,
  whole limb, from the side: hip flexion 64° with the knee straight (the hamstrings' limit; see below). The index finger
  close up: its three joints flex together. One finger on the left hand poses the arm (abduction 65°, elbow 52°); a
  second finger then puts it back to rest and the pinch zooms the view. Posing off, a drag on the hand turns the view and
  poses nothing. With posing on, the pose holds while Muscular, Skeletal and Respiratory are opened, and no breathing is
  taken up; after Done, Respiratory takes up its breathing again. After Reset and Done, every mesh of the body (4137, a
  vertex sample of each) is where it was before posing (largest difference 0.0001 mm), with the same visibility, colour
  and drawn side. The seam test in dragged poses: no gaps at rest, with the finger or the elbow bent; 2.5 to 3.7 mm
  between the shoulder blades with the arm raised, and 4 to 9 mm at the perineum and the gluteal fold with a hip flexed
  or abducted: the known gaps of the new skin (above), not made by dragging. One solve takes 2 to 5 ms; bringing every
  mesh into the pose (the same work as a slider) about 110 ms in software rendering.
- **Weak points.** A foot pulled up with the knee straight stops where the hamstrings stop hip flexion (85° at most,
  less with the hip turned in); the solve does not bend the knee by itself to go further, and pulled on past that it swings the
  leg inwards (adduction, in the tests 23° to its 30° end) to win height: bend the knee first (the lower leg in *One joint*). A limb drawn in front of the trunk from the camera's side is hit before the trunk, as it should
  be, but a press on skin that lies over the boundary of two segments (the elbow crease, the armpit) takes whichever
  the weights give more than half. Dragging along the camera's line of sight cannot move a limb towards or away from
  the camera: turn the view and drag again. Damped least squares chooses the smallest change of angles, which is not
  always the posture a person would choose (with the elbow straight, a hand pulled across the body may turn the arm
  more than bend it).

## The heart

The atlas's heart was four chambers of about two thousand triangles each, with atria little more than boxes. It is
replaced by the heart of the Visible Human Male as published in the HuBMAP Human Reference Atlas (3D reference
organs, CC BY 4.0): left and right ventricle and the septum between them as walls with their cavities, both atria
with their auricles and the stubs of the veins, the four valves, and five papillary muscles; 164,000 triangles.
`pipeline/heart/` does it in three steps.

- **`fit.py`** places the scanned heart where the atlas's is: one scale (1.004), a rotation and a shift from the
  middles of the four chambers and three valves, then a gentle flow of the ventricles towards the atlas's
  ventricles, never finer than 18 mm, so the scan keeps its own shape (walls change volume by under 10 %). A first
  version fitted the surface in detail; it forced the real atria into the atlas's boxes and roughened the surface,
  and was thrown away.
- **`build.py`** lays the atlas's coronary arteries and cardiac veins on the scanned surface (each point keeps its
  height over the heart; they end 0.9 mm from it on average, as on the atlas heart), and builds what no open scan
  has, to published sizes: the chordae tendineae and the conducting system.
- **Coronary dominance.** The atlas has no posterior interventricular (posterior descending) artery. It comes from
  BodyParts3D (DBCLS, CC BY 4.0; the model the atlas itself was made from: its pieces FJ2692-FJ2700 and the two septal
  branches FJ2735-FJ2736), moved onto the atlas's heart by the shift that lays BodyParts3D's right coronary trunk
  (FJ2723) on the atlas's (4.1 mm apart on average after it), then laid on the scanned heart like the atlas's own
  vessels. It runs from the crux, 0.3 mm from the end of the right coronary artery, beside the middle cardiac vein:
  a right-dominant heart, as in about 70 to 80 % of people (said on its card). The SA nodal artery (48 mm, from 12 mm
  along the right coronary artery up the right atrium to the SA node; from the RCA in about 60 %) and the AV nodal
  artery (35 mm, from the crux to the AV node; from the RCA in 80 to 90 %) are modelled, about 1 mm across
  (`NODAL_ARTERY_R_DRAWN`); their courses are approximate and their cards say so. Quiz items ask all three.
- **`install.py`** writes `heart.glb` and the manifest, and names what `scripts/remove-organs.mjs` then takes out of
  the atlas's vessel file. The atlas meshes the fit needs are kept in `pipeline/data/atlas_heart.json`.

### The pericardium

Neither the Z-Anatomy atlas nor BodyParts3D 4.0 has a pericardium, so it is modelled in-house:
`pipeline/heart/pericardium.py` writes `pericardium.glb` (three structures, 39,000 triangles) and the manifest.

- **What it is.** One closed sac, `Pericardium`: the fibrous pericardium and, lining it, the parietal layer of the
  serous pericardium, drawn as one surface (its card says so). The visceral layer is the epicardium, the scanned heart's
  own surface (its sheen is the wet look of the heart's material). Two marker parts: the transverse sinus as a tube along
  the passage behind the ascending aorta and pulmonary trunk and in front of the atria and superior vena cava (found as
  the widest way through the free space between this body's vessels and the scanned atria; 37 mm long, against a
  measured median of 52.8 mm), and the oblique sinus as the space behind the left atrium between the pulmonary veins and
  above the inferior vena cava (8.8 mL, measured median 8.4 mL; CT, Burysz et al. 2023, PMC10342817).
- **How it is made.** The scanned heart and the atlas's vessel stubs on a 1 mm grid, the chambers filled and grooves
  narrower than 12 mm bridged (in life they hold fat; the fibrous sac does not dip into them). The heartbeat moves the
  heart inside a still sac, so the sac is drawn round everything the beat sweeps through in every state of the heartbeat
  (read from the app's own fields once and kept as `pipeline/data/heart_sweep.npz`; exercise moves furthest, 33 mm at the
  base), smoothed by a 6 mm ball, then out by a layer of fluid: 50 mL (the upper normal, StatPearls) over the heart's
  419 cm2 is 1.2 mm, plus 0.8 mm drawn for the smoothing. The heartbeat in turn holds the heart inside this sac (see
  "Held by the pericardium" under the heartbeat), so the two are worked out in turn: the beat against the sac, the sac
  round the beat, until neither changes what the other needs (three rounds here, with the offline copy of the app's
  build described below). It stands 4 mm off the heart and vessels at the median and 9 mm at the 90th percentile:
  further than in life where the heart moves most (the atria swell by a third across in the reservoir phase, and the
  base comes down 20 to 30 mm in exercise); on an echocardiogram a space this wide would be read as an effusion, and
  its card says so.
- **Where it is fused.** On the ascending aorta and the pulmonary trunk at the plane of the sternal angle (the floor of
  the superior mediastinum, StatPearls), below the arch, the brachiocephalic trunk and the bifurcation; on the superior
  vena cava where the azygos vein joins it (StatPearls: the vena cava enters the fibrous pericardium there); 10 mm out
  along each pulmonary vein (drawn); and on the diaphragm (the central tendon) all along its base, where the inferior
  vena cava comes through. At each vessel the sac closes onto the wall and its edge lies just inside it. Where the heart
  at rest already dips 3 mm into the diaphragm (the atlas and the fitted scan overlap) the floor goes under it.
- **The beat, checked.** Every vertex of the heart and of the vessel stubs inside the sac, moved as the app moves it at
  each moment of every state of the heartbeat (about a thousand moments over its ten states with a moving heart; the
  two states of blood round the body repeat the resting and the exercise beat): none crosses the sac, in any state; the
  closest any comes is 0.5 mm inside it. The fields are made by `pipeline/heart/fields.ts`, which builds the app's own
  `heartbeat.ts` in node from the exported meshes (the same code the app runs; its lattices matched those
  `sweep_probe.js` took from the running app), and the check is `checks()` in `pericardium.py`. Round 14 (the fold
  check and the slabs, under the heartbeat) changed the beat but not the sac: `checks()` run on the round-14 fields
  against the installed sac's own field (all 1,306 moments) still finds 0 of 43 structures crossing it (the
  closest now the right atrium, 0.21 mm inside, against 0.5 mm before), so the sac and its sweep cache were not rebuilt. Before this round the same check, on the beat
  as it then was against the sac as it then was, found 23 of 43 structures crossing: the pulmonary trunk by 37 mm, the
  left atrium 25 mm, the right atrium and right superior pulmonary vein 15 mm, the inferior vena cava 13 mm, the right
  ventricle's underside 13 mm (through the floor and into the diaphragm, where the base's descent along the long axis
  carried it), and others. Most of that was because the sac had been built round an older beat in which the atria did
  not yet swell in the reservoir phase; the rest was the floor and the fused vessels. The heart at rest still dips up
  to 5.5 mm into the atlas's diaphragm (the atlas and the fitted scan overlap); there, and 8 mm round it, the floor goes
  under the heart (`FLOOR_SLIDE_DRAWN`).
- **How it is drawn.** In the class of enclosing membranes (`MEMBRANE` in `loader.ts`: clipped, never capped), at 12 %
  opacity (manifest `opacity`), casting no shadow. A tap in Explore goes through it to what is behind (tapped where
  nothing is behind, it is named); in Dissect it is the first thing a tap takes away. It does not move with the
  heartbeat and moves with breathing. Not drawn: the sternopericardial ligaments; the atlas has no phrenic nerves or
  pericardiacophrenic vessels to run on it.
- **Quiz.** Three items in "Heart: chambers and valves" (pericardium, transverse sinus, oblique sinus), asked by their
  clues only (the sac is tapped through).

### The chambers' inner landmarks

The scanned heart has walls, valves and papillary muscles but no mesh for the landmarks inside its chambers, so they
are modelled in-house inside it: `pipeline/heart/landmarks.py` writes `heart_landmarks.glb` (14 structures, about
34,000 triangles; `node scripts/optimize.mjs heart_landmarks` makes the `.opt.glb` the app loads) and their manifest
entries. Every size is a constant in the script with its source, or ends in `_DRAWN`; each card says what is drawn.

- **How they are fitted.** Each scanned chamber is a closed wall with an inner surface (the endocardium) and an outer
  one, told apart by rays from each face (an inner face sees across a cavity) and by the heart filled in on a 1 mm grid
  (an outer face looks out of it). Ridges (crista, pectinate muscles, trabeculae, crista supraventricularis, the body of
  the septomarginal trabecula, the limbus) run along shortest ways or straight walks over the inner surface, rise into the
  cavity and are sunk 0.4 mm into the wall (never more than a third of the wall behind them).
- **Interatrial septum, fossa ovalis, limbus.** Where the right and left atrial walls lie back to back (outer surfaces
  within 4 mm: 6.5 cm2 here), the tissue from one cavity to the other, its faces kept 0.3 mm inside the scanned walls: 8.0 mm
  thick at the median (each wall 2.8 and 3.2 mm, a 1.9 mm gap), against 6.0 to 7.4 mm by echocardiography. The fossa is a
  hole through it on the right down to a 1 mm floor on the left (drawn: "thin"), low on the septum (Gray's), with the
  measured shape (24.21 x 26.84 mm, range 12 to 26 x 14 to 28: Kishve and Motwani 2021, CC BY-NC) at the largest size whose
  rim fits on this septum: 12.9 x 14.3 mm, small against that series but within others it quotes (Kydd et al. 17 x 19.4 mm; Joshi et al. 14.5 x 12.6 mm), as its card says. The limbus is a ridge round
  it, missing below (Gray's). The card of the fossa explains the foramen ovale, its closure at birth and a patent foramen
  ovale (about 25 %: OpenStax 19.1; Sgarra et al. 2026, CC BY), and its way down the zoom ladder goes to the fetal circulation
  scene (and the real fetal heart beside it).
- **Right atrium.** Crista terminalis: 5.5 mm wide (the measured thickness; Racz et al. 2026, CC BY), from the SA node to the
  front of the inferior vena cava's opening along the lateral wall: 83 mm here, against 51 ± 9 mm measured, because this
  scanned atrium includes the first part of both venae cavae (its card says so). Twelve pectinate muscles run forwards from it,
  stopping 8 mm short of the tricuspid ring (the smooth vestibule); six small ones lie in the left auricle only. The opening of
  the coronary sinus is a 9.6 mm ring (Klimek-Piotrowska et al. 2016, PeerJ, CC BY: 110 hearts) where the atlas's coronary sinus
  meets the atrium, moved 6 mm along the wall to keep its rim off the tricuspid ring; the Thebesian valve (4.8 mm high, on the
  half of its rim towards the vena cava) and the Eustachian valve (4.9 mm high, on the front half of the inferior vena cava's
  opening) are crescentic folds at the same paper's sizes. The scanned wall itself has no opening at the coronary sinus.
- **Ventricles.** The membranous septum: a 1 mm plate (drawn) from the crest of the muscular septum above the bundle of His
  up to the aortic valve, 6.3 mm long (CT, Lemarchand et al. 2026, CC BY), 9 mm wide (drawn), moved out of the right atrium's
  cavity where it reached in. The septomarginal trabecula: the moderator band, 4.5 mm thick (González-Casal et al. 2024), laid
  along this model's right bundle branch where build.py takes it across the cavity to the anterior papillary muscle (17.5 mm
  free, against 16 ± 2, 11 to 25 measured; the branch runs inside it), and its body 30 mm up the septum. The crista
  supraventricularis: a ridge over the roof of the right ventricle along the line halfway between the tricuspid and pulmonary
  rings (at most 1.9 mm off halfway). Trabeculae carneae: 28 to 34 ridges per ventricle over the lower 62 % of each cavity,
  none within 22 mm of the semilunar valves (the conus and the smooth left ventricular outflow: Gray's).
- **With the beat.** They are heart, ligament or vein tissue, which the heartbeat's two fields move like the walls (no change
  to the shader). The script moves them and the walls with the app's own fields (`fields.ts`) at every one of the 1,306
  moments of every state and measures how far any vertex goes past the faces it must stay behind (the epicardium; for the
  septum and fossa, both atrial linings; for the right ventricle's parts, the septum's left face; for the left ventricle's,
  its right face), by nearest points 0.4 mm apart on the moved faces. Vertices drawn past a wall at rest are moved back
  behind it (at most 0.5 mm for the ridges; 3 mm where the septum slab's smoothed edge and the band's root met curved
  faces), and so are those the beat carried past it (the left auricle's ridges, by up to 1 mm). The result is in the build log:
  13 of the 14 parts stay behind their walls at every moment (the build log's second table, after the move-back; before it,
  18 of the 644 vertices of the left auricle's pectinate muscles went up to 0.48 mm past the left atrium's epicardium and 3 of
  the 2,974 of the interatrial septum up to 0.24 mm into the left atrial lining). One still crosses a little: 5 of the 868
  vertices of the septomarginal trabecula, at its root on the thin front edge of the septum, reach up to 2.7 mm past the
  septum's left face in exercise, where the ventricles' field itself nearly folds (least Jacobian over the band 0.14).
  **Round 14** took the folds out of the beat (see "How the heart moves": the least Jacobian over every part is now
  0.05 or more, over the right ventricle's trabeculae 0.06 against −4.9, the crista supraventricularis 0.12 against −0.56
  and the opening of the coronary sinus 0.59 against −0.51; the parts were not rebuilt). The same check on the shipped
  parts with that beat: 11 of the 14 stay behind their walls at every moment (round 15's beat: 10 of 14; the interatrial
  septum's landmark, behind its walls before, now has 6 of 2,974 vertices up to 0.86 mm past the left atrium's lining, where
  the atria meet: see "The atria keep their walls' volume" under "How the heart moves"; round 17 found these to be past
  faces wrongly taken for lining, the outer faces of the atria's septal walls, which `lining_faces` now leaves out: see "The
  interatrial septum keeps its volume" there); it reports the moderator band's root 2.6 mm
  past the septum's left face (5 vertices), 2 vertices of the crista supraventricularis 0.9 mm past the right ventricle's
  epicardium and 5 of the left auricle's ridges 0.09 mm past the left atrium's. The check measures along the normal of the
  nearest of a chosen set of faces, which near the edge of that set (the septum's thin front edge, the ridge's sunken
  base) can read a vertex beside a wall as past it. Tested against each wall as a closed mesh instead (in or out of the
  moved wall at all 1,306 moments): none of the band's 868 vertices ever changes side of the septum or of the left
  ventricle's wall (the reported root comes no nearer than 1.95 mm to the septum, and did not enter it with the old beat
  either), and the vertices of the crista supraventricularis and of the left auricle's ridges nearest the reported points
  never change side of the right ventricle's or the left atrium's wall (they come within 0.03 mm of its surface, on the
  side they were sunk to). A map that does not fold
  cannot carry one surface through another. Round 13 also softened the heartbeat's blends
  (see "How the heart moves"): before it the septal walls of the atria passed through each other by about 9 mm at the
  atria's fullest. The pericardium check (`pericardium.py`, run against the installed sac with the changed beat) still finds
  no structure crossing the sac in any state.
- **Study.** Twelve items in "Heart: chambers and valves", each shown with the right atrium or the right ventricle taken away;
  zoom routes: the fossa and limbus to the fetal circulation, the moderator band to heart muscle with the conducting cell
  beside it, the two valves to the valve cusp scene (as folds of endocardium), the membranous septum to dense collagen.

Structures in a file of their own carry `file` in the manifest; the loader fetches such a file with the system.

| Modelled on the heart | In the model | Published | Status |
|---|---|---|---|
| Chordae tendineae, length | 17 mm (mitral) and 19 mm (tricuspid) on average, 5-25 mm | 13-19 mm by cusp; 15-20 mm | measured ([J Cardiothorac Surg 2023](https://cardiothoracicsurgery.biomedcentral.com/articles/10.1186/s13019-023-02232-2), [PMC7077931](https://pmc.ncbi.nlm.nih.gov/articles/PMC7077931)) |
| Chordae, thickness | 0.5 mm, 0.36 mm after splitting | about 0.45 mm | measured, from a secondary citation ([PMC7077931](https://pmc.ncbi.nlm.nih.gov/articles/PMC7077931)) |
| Chordae, number | 11 from each large papillary muscle, each splitting in three | 9 on average from one papillary muscle head (3-18) | measured ([PMC4379635](https://pmc.ncbi.nlm.nih.gov/articles/PMC4379635)) |
| SA node | 15 x 3 x 1 mm, where the superior vena cava meets the right atrium | about 15 x 3 x 1 mm (10-30 mm long) | reference ([Wikipedia: Sinoatrial node](https://en.wikipedia.org/wiki/Sinoatrial_node)) |
| AV node | 6 x 3 mm, in the lower atrial septum (triangle of Koch), by the coronary sinus opening and the tricuspid ring | about 5 x 3 x 1 mm | reference; the sources found disagree |
| Bundle of His | 4 mm long, 2 mm thick | 1-2 mm for the part that pierces the fibrous ring; texts that count more of it give up to 20 mm | reference; the sources found disagree |
| Bundle branches, Purkinje fibres | 1 mm and 0.5 mm cords along the lining of the ventricles, routed by shortest path over the scanned wall | no sizes found | not measured: the routes follow the textbook description, and the real Purkinje net is far denser |

Where exactly the nodes and bundles lie is computed from landmarks of the scanned heart (the end of the superior
vena cava, the tricuspid ring, the mouth of the coronary sinus, the crest of the septum, the papillary muscles),
not taken from an image of this heart: their course is approximate, and each description in the app says so.
Individual valve leaflets are no longer separate structures: each scanned valve is one mesh. Trabeculae (before round 13) were only
what the scan's surface shows. The fit moved the scanned heart into another body: it is a real heart, not this
body's.

## The kidneys

The atlas's kidney mesh could not be used (CC-BY-NC), and an in-house bean stood in for it. Both kidneys are now the
Visible Human Male's, from the HuBMAP Human Reference Atlas (CC BY 4.0): fibrous capsule, outer cortex, renal
columns, nine and ten pyramids with their papillae, the fat of the renal sinus, and the collecting system that
drains them (minor calyces, major calyces, renal pelvis); 203,000 triangles. `pipeline/kidney/build.py` places each
one rigidly, by its long axis and hilum and then surface to surface on the kidney it replaces, with its collecting
system held to the atlas's renal pelvis; `install.py` writes `kidney.glb` and the manifest.

- **Size.** They are placed at nine tenths of their scanned size. The Visible Human's kidneys are 12.4 cm long, at
  the top of the normal range; at full size they press up to 5 mm into this body's spleen, adrenal glands, colon and
  duodenum, at nine tenths (11.1 cm, an average kidney) less: the overlap with the left adrenal falls by two thirds.
  Some overlap of a few millimetres remains, as it did with the in-house kidneys. A first version let the fit choose
  the size and shrank them by a quarter to match the in-house beans, which were only an estimate; it was thrown away.
- **Ureters.** The atlas's ureters are kept, their top six centimetres bent to leave the scanned renal pelvis
  (17 mm on the left, 33 mm on the right). The atlas's renal pelvis is replaced.
- **Vessels.** The atlas's renal arteries and veins and their branches inside the kidney are kept where they were.
  They enter at the hilum, but inside they follow the atlas's kidney, not this one: in a cut they do not keep to the
  columns between the pyramids as real interlobar vessels do.
- **The cut.** The pyramids are a tissue class of their own (`medulla`), so a section shows the scanned cortex and
  medulla, not a pattern: cortex granular and dotted with corpuscles, each pyramid striped along its own axis
  (manifest `axis`, from its middle to its papilla). The striping and the dots are drawn, at about the right
  scale; the outlines are the scan's.
- The retired in-house kidneys are still in `inhouse.glb` (5,000 triangles), unused.

### The nephron, under the microscope

One juxtamedullary nephron with its vessels, at 80 times life size in every direction, so its proportions are the
real ones: a tubule about 52 mm long and at most 0.06 mm thick, from the corpuscle in the cortex down to near the
papilla and back.

| Nephron | In the model | Published | Status |
|---|---|---|---|
| Afferent and efferent arterioles | 22 µm and 16 µm | 21.5 ± 1.2 µm and 15.9 ± 1.2 µm in human kidney | measured ([PMC6293306](https://pmc.ncbi.nlm.nih.gov/articles/PMC6293306)) |
| Renal corpuscle | 200 µm | about 200 µm | reference ([Lumen Learning, Gross Anatomy of the Kidney](https://courses.lumenlearning.com/atd-herkimer-biologyofaging/?p=3555)) |
| Proximal convoluted tubule | 14 mm long, 55 µm across | about 14 mm; 50-60 µm outer diameter. Model papers give 6 mm and lumens of 21-37 µm | reference; the sources found disagree ([PMC6405173](https://pmc.ncbi.nlm.nih.gov/articles/PMC6405173/table/pcbi.1006108.t001), [PMC3553339](https://pmc.ncbi.nlm.nih.gov/articles/PMC3553339/table/T3)) |
| Thin limbs, thick ascending limb | 15 µm, 30 µm | about 15 µm, about 30 µm | measured (Elsevier Complete Anatomy, after Kerr 2007) |
| Distal convoluted tubule | 5 mm long, 40 µm across | about 5 mm; 30-50 µm | reference |
| Collecting duct | 40 µm widening to 200 µm at the papilla | 40 µm to 200 µm | reference |
| Capillaries | 8 µm | 8-10 µm | reference |
| Depth of the medulla | 16 mm | the pyramids of the scanned kidneys here are 13-36 mm along their axes (median 23); an ultrasound review implies 8-10 mm ([PMC4808817](https://pmc.ncbi.nlm.nih.gov/articles/PMC4808817)). The two do not agree | measured, with that disagreement |

Simplified, and said so in the app: the convolutions are generated (a tube of the stated length wandering in a
ball, keeping clear of itself), not traced from a real tubule; the wall cells, the podocytes and the filtration
slits are too small for this scale and are not drawn (a scene of the filtration barrier would be the place for
them); one nephron and one set of vessels stand for a million packed side by side.

## The eyes

The atlas's eyeball was a coarse shell (a sclera of 782 triangles) with no choroid, ciliary body, macula, fovea or
optic disc. Both eyes are now the Visible Human Male's left eye, from the HuBMAP Human Reference Atlas (CC BY 4.0),
mirrored for the right: sclera, cornea, choroid, retina, macula lutea, fovea, optic disc, vitreous body, lens, iris,
ciliary body, ciliary muscle, ciliary processes, zonular fibres and aqueous humour; 161,000 triangles for the two
(of 488,000 as published).

- **`pipeline/eye/build.py`** places each eye rigidly at its scanned size (a globe of 23.5 mm; the atlas's was
  26.3 mm, large for an adult eye): turned so that its axis and the side of its optic disc match the atlas's eye,
  and shifted so that the front of the cornea is where the atlas's was, since the lids were shaped round that.
  Nothing is reshaped. The scan's vertices are welded before it is thinned (thinning it as published tears it).
- **Optic nerve.** The smaller globe leaves the atlas's optic nerve short of it, so the last 22 mm of the nerve
  are bent to meet the scanned optic disc (its end moves 6.8 mm).
- **The muscles.** The six muscles that move each eye are the atlas's (kept in `pipeline/data/atlas_eom.json`); they
  ended where the atlas's larger globe was, 1 to 1.6 mm off the scanned sclera on average and up to 5 mm. Each point
  within 3 mm of the old globe now keeps its height over the old sclera as height over the scanned one (fading out by
  8 mm, so the bellies in the orbit are unchanged); each rectus is then turned about the globe's centre so that its
  insertion lies at the published distance behind the limbus (medial 5.5, inferior 6.5, lateral 6.9, superior 7.7 mm:
  the classic spiral of Tillaux; Apt 1980 measured 5.3, 6.8, 6.9 and 7.9 mm), and the front 6 mm of every muscle is let down onto the sclera. Its face on the
  globe now lies 0.15 to 0.2 mm off it over those 6 mm. Because the insertions are on the globe, they turn with it in
  the eye-movement motion (`vision.ts`), which turns everything in front of a plane behind the globe. The muscles moved
  to `eye.glb`.
- **`install.py`** writes `eye.glb` and the manifest. Three atlas meshes that only marked out regions of the old
  globe (the anterior chamber and the anterior and posterior segments) are dropped.
- **The cut.** The shells are closed, so a section through the eye shows the three coats, the lens and the
  ciliary body; the clear media, the retina with the choroid, and the iris with the ciliary body each have their
  own cut surface.
- **Quiz.** The eye topic went from eight structures to fifteen.

## Gut and male pelvis: parts added

The atlas (Z-Anatomy) was made from BodyParts3D (Database Center for Life Science, Japan; CC BY 4.0 since its licence update of 2025/02/27; the data are Release 4.0, of 2013), and its meshes are BodyParts3D's, smoothed and a little moved. Where the atlas ran two organs into one
mesh, or named a mesh differently, BodyParts3D's own pieces say where one ends (`pipeline/gut/build.py`):

- **Caecum**: cut from the atlas's ascending colon (which includes it, as BodyParts3D's does) at the upper lip of the
  ileocaecal junction, 56 mm above its lowest point (published: about 6 cm long).
- **Jejunum and ileum**: the atlas's "Jejunum" is the whole small intestine after the duodenum. Each point goes with
  the nearer of BodyParts3D's 23 pieces of jejunum or 31 of ileum (laid on it 4 mm apart on average), so the mesh
  parts into jejunum and ileum (51 % of the surface; published: three fifths of the length). The boundary is
  approximate; in life there is no sharp one.
- **Terminal ileum**: BodyParts3D's piece "ileocecal junction" (FJ2599), which the atlas left out, moved onto the
  atlas's colon as BodyParts3D's ascending colon is (3.9 mm apart on average after the shift). Its free end lies
  7 mm from the atlas's ileum.
- **Rectum (male)**: the atlas's "Sigmoid colon" is BodyParts3D's "Rectum" (FJ2571, FMA14544) and is named so. The
  sigmoid loop, which BodyParts3D and the atlas keep at the end of the descending colon, is cut from it where the colon
  has turned 10 mm in from its most lateral course over the pelvic brim.
- **Bile ducts**: the atlas's "Bile duct" runs from the porta (96 mm); it is cut 30 mm down (`CHD_LENGTH_DRAWN`) into
  the common hepatic duct and the (common) bile duct.
- **Modelled** to published sizes (each card says so): the cystic duct (27 mm, 3 mm across; BodyParts3D's does not
  meet this gallbladder), the ileocaecal valve (two lips round the opening), the pyloric sphincter (4 mm thick, 8 mm
  long, round the narrow canal where the atlas's stomach meets its duodenum), the internal anal sphincters of both
  bodies (drawn 2.5 mm thick and 3 cm long; about 2 mm on endoanal ultrasound, Sultan et al. 1994, Clin Radiol 49:368), the hepatopancreatic ampulla (the two ducts run on 17 and
  4 mm into the duodenal wall and meet 3 mm inside the papilla) and the sphincter of Oddi (10 mm long).

The male pelvis (`pipeline/male/build.py`):

- **Testes**: the atlas's held 7.4 mL each, 30 mm long (a boy's). Each is enlarged about its upper pole (it hangs from
  the cord, so it grows downwards) to 18.6 mL, the mean adult volume quoted by Condorelli et al. 2013 (18.6 ± 4.8 mL) that the microscope
  scene of the tubules also uses, and 45 mm long (Gray's: 4 to 5 cm; 15 to 25 mL): now 45 x 29 x 27 mm. The left hangs
  10 mm lower (`LEFT_LOWER_DRAWN`; usually so in life, for no settled reason). The epididymis goes with its testis; the lower
  ends of the ductus deferens and testicular vessels, and the scrotal skin round each testis (the atlas's, in the
  skin's file, moved by `web/scripts/set-positions.mjs`), follow, fading out over 4 cm up the cord and 1.2 to 3 cm
  from the testis. The testes are 14 mm apart and 19 to 22 mm from the penis; each is 0.7 mm inside the inner face of
  the scrotal skin at the closest.
- **Modelled** (each card says so): the scrotum's dartos layer (just inside the skin), the tunica vaginalis, the
  pampiniform plexus (8 veins 1.6 mm across round the testicular artery, up to the superficial ring, where the atlas's
  testicular vein now begins), the cremaster (loops on the cord), the bulbospongiosus (over the back 28 mm of the corpus
  spongiosum), the ischiocavernosus (over each crus), the external urethral sphincter and the bulbourethral glands
  (pea-sized), the perineal body (drawn 15 mm high, filling the 17 mm the atlas leaves between the bulb, as moved, and the
  external anal sphincter: no measurement in men was found) and the superficial transverse perineal muscles (from each
  ischial tuberosity to it). The perineal body is filed with the muscles (the Muscles layer), as the atlas files the
  perineal muscles and as on the female body; it had been under the reproductive system by the build's default for a
  part that is not muscle (round 9).
- **The membranous urethra** (`lower_bulb`): in the atlas the urethra leaves the apex of the prostate 5 mm above the bulb
  of the penis and runs forwards over it, its middle line 0 to 5.4 mm off the bulb's surface (its wall touching it), for
  15.8 mm before it enters it: there was no room for the sphincter round it (the earlier log's "4.4 mm" was this gap at
  the apex). The bulb is now moved 8.4 mm down and back (6.9 mm down, 4.7 mm back; the direction drawn,
  `BULB_SHIFT_ANGLE_DRAWN`), fading out forwards along the corpus spongiosum between z 12 and 45 mm (`BULB_FADE_DRAWN`, the
  part between the crura; the root of the penis under the symphysis stays), by as much as makes the membranous urethra,
  measured from where its middle line leaves the prostate to where it enters the corpus spongiosum, 15.0 mm: the median on
  MRI of 95 men, 15 mm (IQR 13 to 16; Simonato et al. 2025, Cancers 17:3004, CC BY; Gray's: 1 to 2 cm). The spongy urethra
  moves with the bulb, and the membranous part is stretched between the two (the atlas's urethra keeps its place in the
  urinary file; only its points move, by `set-positions.mjs`). It now runs down and forwards (44° from straight down), up
  to 11.9 mm off the bulb (5.3 mm at its middle), and the sphincter, 3 mm thick, is drawn round it from 6 mm up the apex
  (`EUS_UP_DRAWN`) to the bulb, 20 mm in all; its middle is 25 mm down the urethra from the bladder neck, where the urine
  motion puts its patch (`EXT_SPHINCTER_M`). The bulb is still 14 mm from the hip bones and 17 mm in front of the anal
  sphincter, and the skin of the penis, smoothed against the corpora, follows it (up to 3 mm).
- **The skin over them** (`shape_skin`): after the testes are enlarged, the scrotal skin is pushed out wherever its inner
  face lies closer to a testis than the layers between need (the tunica vaginalis 1.2 mm, the spermatic fasciae and
  cremaster 1 mm, the dartos 0.6 mm; drawn), checked on a grid over each of its coarse faces, not only at its corners (up
  to 6.2 mm; no point of the tunica, testis or epididymis now lies outside the dartos, which a ray test reports). The
  skin of the penis has its distance from the corpora averaged over 6 mm (the atlas's mesh had a lump at mid-shaft). The
  two sides' patches did not share their points along the midline (up to 4 mm apart): each edge point and its nearest
  on the other side are made one point (44 pairs; one left over is laid on the other edge), so the app shares their
  normals. The wall that runs down that edge (each patch has a sheet 2.8 mm deep in the median plane, facing the other
  side) is filed in the atlas with the inner face, not in the short rim primitive that the first version folded flat, so
  it stayed: where one side's edge stood a fraction of a millimetre proud of the other's face, the top of the other
  side's wall showed edge-on, its normal across the view, and the Fresnel term at that grazing angle drew it white (the
  sliver at the tip and the specks down the shaft; found by an id render of the white pixels). It is now found by its
  shape (all its points within 1.5 mm of the median plane, facing across it) and folded onto its lower edge, so its
  triangles have no area (49 and 57 triangles). The testis is drawn bluish-white, as its capsule (the tunica albuginea)
  is, and so are the corpora cavernosa and the corpus spongiosum, whose surface is the same thick white coat (moved into
  `male.glb` unchanged in shape, drawn as fascia); the glans stays mucosa.
- **Its colour** (`web/src/loader.ts` `skinPigment`, `web/src/materials.ts` `SKIN_GENITAL_DRAWN`): the atlas's genital skin
  takes one tone of the body's photograph. Over the scrotum and penis it is now darker and redder-brown, the scrotum has
  rugae (ridges of a stretched noise running across, a few millimetres apart, as a bump), and a median raphe runs down the
  scrotum, under the penis and back over the perineum as a shallow, darker groove. The labia majora are tinted a little
  too. All drawn, to the textbook description (Gray's; Moore). The tint was raised (0.60, 0.46, 0.42 of the photograph's tone, from 0.74, 0.60, 0.56, which
  barely showed). The pale rim along the lower edge of the scrotum was the skin's thin oily coat (clearcoat) reflecting at
  grazing angles: the genital skin, drawn matt, now has little of it (`coatCut`).
- **Its folds** (`web/src/skinfolds.ts`): the skin's ambient occlusion is flat (its patches were baked one by one), so the
  walls of the cleft under the scrotum and between the labia, seen from below at a grazing angle, were lit by the
  environment as if open, and read as pale strips. At load, each point of the outer skin of the genital and anal regions
  sends 12 rays over its hemisphere against the skin around it; the share that meets no skin within 4 cm (drawn: the
  cleft is 1.5 to 2 cm wide) is its occlusion, fading out over 2 cm outside those regions so no edge shows on the thigh, which the shader already applies to the environment's light (diffuse and specular) and now also to the light
  that casts no shadow (the rim light). About 2,500 points on the male and 5,000 on the female, 0.2 to 0.35 s once
  (desktop, software rendering). The two pale strips that remained in the cleft behind the scrotum were not facets of the
  outer face (as this paragraph said before): a ray cast through those pixels hits first the urogenital region's
  inner-wall primitive (the source's "Skin-in" material, drawn pale and untextured), in front of the outer face by
  3 mm, its points classed as outer by `classifySkinWalls`. The source's marking of the inner wall is wrong in chunks, and
  there a stretch of the outer face and of the rim was drawn in the inner wall's colour. `outerOnInnerWall` (loader.ts)
  now moves every triangle of an inner-wall primitive that has a point on the outer face into a mesh of its own, drawn with
  the patch's skin material, each point taking the photograph's coordinate of the nearest point of the patch's outer face
  (so it is lit, pigmented and occluded as skin; each new mesh keeps only the points it uses). With only the triangles whose three points are outer, the long blades went but
  short stubs stayed; with any point outer, they go.
- **Matt skin over the whole region** (panel round 4, M4-A): the two white bands from the back of the vulva past the anus
  into the natal cleft and the folds of the groin were the environment's reflection at grazing angles off the cleft's
  walls. They stayed with the key and rim lights, shadows, clearcoat, sheen and the screen-space occlusion turned off in
  turn, and went when the skin's specular reflection was turned off. The clearcoat and sheen cuts were scaled by the
  genital pigment, which over the labia is faint and over the perineum and anus none. The skin's attribute `skinPig` now
  has a fourth channel: the region of the external genitalia, the perineum and the anus of either body (the boxes of those
  patches of skin, fading out over 2.5 cm, `SKIN_REGION_FADE_DRAWN`), over which the skin is drawn matt: the sheen and
  clearcoat cut as on the scrotum, and the specular reflection's grazing term (F90) cut by 0.85 and its colour by 0.5
  (`grazeCut`, `specCut`; drawn): matt, keratinised skin with no specular bands (Gray's). The bands are fainter, most
  round the anus. The pale streaks that remained along the folds of the groin (round 9) were the same reflection on the
  inner faces of the thighs, which face each other across the gap between the legs, below that region: those faces are
  now in the matt region too, by how far their normal faces the midline (from 0.3 to 0.6 of it), down to 12 cm below the
  region and within 7 cm of the midline, fading out over 2.5 cm (`SKIN_THIGH_GAP_DRAWN`); the rest of the thigh keeps
  its sheen. (Occlusion by the other thigh, tried first in `skinfolds.ts` with a 10 cm reach, cut them by a third at
  most: most directions over the hemisphere stay open.) The labia's pigment is now laid by an ellipsoid round the two labia
  majora, fading out smoothly over whatever patch it falls on, instead of over the labium majus patch alone.
- **The stair-steps along the sides of the labia majora and over the mons** (M4-A; rebuilt at the source in round 9,
  `pipeline/skin/perineum.py`). They were in the shape of the in-house patches: 12 % of the pairs of neighbouring outer
  triangles of each labium majus met at more than 20 degrees (1.5 % at more than 90, folded over), and a smoothing of the
  shipped mesh had not helped. The causes, found in the build: (1) the lift of the female's perineal floor took each
  point up to her scanned skin from its own height, so all the skin under hers at one point of the ground plan (the
  walls of the thighs and of the mons as well as the floor) was pressed onto one height, folding the grid in rows;
  (2) the cut for the cleft, at one width, meandered up and down the steep wall of skin beside it and left tongues of
  it, and the band of triangles joined to that rim folded over them; (3) the fold beside the thigh, where each
  labium's profile starts, was taken from the cut's grid steps station by station; (4) the profiles kept nearly full
  width to within a millimetre of each end of the cleft, so the labia ended in flat caps, a shelf across the cleft in
  front and behind. Now: the lift is a smooth shear of space (it cannot fold a surface), the grid is smoothed where it
  lies, the cut leans out above the fold so it crosses that wall once and its notches and pinches are taken out, the
  fold beside the thigh is smoothed along the cleft, the stations are spaced evenly with denser profiles (12, 14 and 4
  points across instead of 8, 9 and 3) whose turns are rounded, the sizes run out smoothly over the last 8 mm at each
  end (`taper`), and the whole skin of the vulva and round it is smoothed once more as one surface after everything is
  joined (`fair_vulva`: a thin-plate fit that keeps closely to the drawn medial faces of the labia and loosely to the
  band and the grid, the coarse mesh, the mucosa and the anus's drawn margin held). Measured on the built skin, outer
  triangles meeting at more than 20 degrees: labium majus 11.5 / 11.2 % (left / right) before, 5.5 / 5.5 % after;
  more than 90 degrees 1.6 / 1.5 % before, 0.2 / 0.2 % after; mons 4.5 to 2.3 %; the urogenital patches round them
  12.7 / 14.7 % to 2.6 / 3.3 %. Triangles of the perineum's skin turned against their own corners' normals: 171 before,
  30 after, all at the two ends of the cleft and under 0.5 mm square. The normals at points shared by two patches still
  agree (0 degrees at most; before, 177 degrees at most, where the ends of the profiles had collapsed onto one point).
  Kept: the cleft 81 mm long, the lips 13 mm apart, each labium majus 8 mm from lip to fold and 4 mm proud of its chord,
  the floor 24 mm wide, the vestibule 17 mm wide and 2.5 mm deep, 15 mm deep at the vaginal opening, the openings' sizes,
  perineum 37 mm (posterior commissure to the anus's centre: not Lloyd's landmarks; fourchette to the front of the anal
  margin, which are, measures 31 mm), lift up to 31 mm. The female's anal canal (`female.glb`) was moved with
  the opening, 0.6 mm at most, with `set-positions.mjs` (same triangles), so the two still meet. The male's skin is
  unchanged (its build is the same to the bit). What remains: a soft crease where the posterior commissure meets the
  perineum, and a shallow pocket at each interlabial sulcus (the medial face of the labium turns back into the floor
  there, as drawn), where 17 % of the pairs of that skin still meet at more than 20 degrees.

The female perineum (`pipeline/skin/perineal_muscles.py`): BodyParts3D, whose part lists were checked, has no perineal
muscles of either sex (only the external anal sphincter), and the atlas none for the female, so they are modelled on the
female body's own structures: the bulbospongiosus over each bulb of the vestibule and the greater vestibular gland
(`arc_sleeve` of the male build, open towards the vestibule), the ischiocavernosus over each crus of the clitoris, the
superficial and deep transverse perineal muscles from the ischial tuberosity and ramus of the scanned pelvis, the
perineal body between the vaginal opening and the anal canal, and the striated urethral sphincter in
three parts: the sphincter urethrae round 25 to 60 % of the urethra, the compressor urethrae and the urethrovaginal
sphincter nearer the opening (spans and thicknesses drawn). Their cards and muscle-table entries (shared with the male)
name episiotomy, obstetric anal sphincter injury and the pudendal block; the female perineum quiz topic asks the
perineal body, the bulbospongiosus, the greater vestibular gland and the external anal sphincter.
- **The crura of the clitoris** (`female_parts.py`, `crus_course`) run from the root of the body of the clitoris along the
  inferior (inferomedial) border of each scanned ischiopubic ramus towards the ischial tuberosity, 52.4 mm long (the pooled mean length of 21 studies), and at the root as wide as their pooled mean width,
  8.7 mm, tapering to 4 mm (Longhurst et al. 2023, Clin Anat, doi
  10.1002/ca.24113; abstract opened). The ramus's border is found in slices of the scanned hip bone; the crus's surface is
  drawn 1 mm off it (`CRUS_GAP_DRAWN`; measured on the export: 0.2 to 2.8 mm over its back four fifths) and at least 5.7 mm
  under the skin. Before, each crus was a straight chord 31 mm long standing 9 to 17 mm off the bone. The ischiocavernosus is
  rebuilt over it and now lies along the ramus (1.5 to 2.3 mm from the bone at the nearest), and the dorsal nerve of the
  clitoris runs above the crus on the medial face of the ramus. The shipped crura were replaced in `female.opt.glb` with
  `set-positions.mjs` (same triangles), from the same function the pipeline uses.
- **The perineal body** is a wedge, triangular in a sagittal section (blunted at the top, `PB_APEX_DRAWN`), 22.5 mm high
  (the mean on ultrasound of nulliparous women, Asfour et al. 2020, Int Urogynecol J 31:1197). Its back face is set
  0.5 mm into the front of the external anal sphincter (the atlas's, carried to the female body by the same warp as the
  app's; measured: 0.4 mm of overlap at most), whose anterior fibres insert into it; the bulbospongiosus runs on into its
  sides, and the superficial and deep transverse perinei end in it. Front to back it is 17.2 mm at its base, the room
  this body leaves between the sphincter and the greater vestibular glands, against Asfour's mean of 17.4 mm (± 2.7 mm, a
  95% confidence interval). (It was 21.6 mm while the bulbs were short and the glands sat 5 mm farther forward.)
- **The bulbs of the vestibule** (`female_parts.py`, `bulb_course`) are 52.0 mm long along their middle line (measured on
  the export, as the crus is) and 10.3 mm wide at the widest (out of the body; 7.0 mm side to side, drawn), the pooled
  means of Longhurst et al. 2023 (52.00 and 10.33 mm; abstract opened). Each runs from the bend of the body of the
  clitoris above the glans (where the two bulbs join it, the pars intermedia), back beside the urethra and the vaginal
  opening, where it is widest, to its back end 10.4 mm behind the middle of the vaginal opening, where the greater
  vestibular gland touches it. Before, each was laid straight from 8 mm behind the glans, 37 mm front to back
  (41.7 mm along its middle line) and 12.4 mm across: on this body the glans lies only 43 mm in front of the back of the
  vaginal opening, so a bulb of the published length has to climb at its front, as in life. The glands moved back 5 mm
  with them. Measured on the export: each bulb lies at least 2.7 mm under the skin and mucosa of the vulva and, since round 10, clear
  of the vagina by 2.1 mm on the left and 1.0 mm on the right (see "The lower vagina brought to the midline" below); its front end meets the body of the clitoris (1 point of 302 inside it) and passes 1.8 mm from the crus.
  The bulbospongiosus, rebuilt over them, is 66 mm long (54 before). The shipped bulbs and glands were replaced in
  `female.opt.glb` with `set-positions.mjs` (same triangles), from the same function the pipeline uses, the landmarks
  (glans, the urethral and vaginal openings) recovered from the shipped meshes to 0.003 mm.
- **The lower vagina brought to the midline** (round 10, `pipeline/skin/vagina_midline.py`, mskext MX9-A). The scanned
  vagina, registered with the Visible Human Female's pelvis, ended about 6.4 mm right of the midline (the centre of its
  lowest 4 mm), while the vestibule, its opening, the labia minora and the bulbs are built symmetric about it: so its lower
  end ran through the right bulb (113 of its points inside, 3.1 mm deep) and the base of the right labium minus (3 points),
  and the opening cut in the midline led sideways into it. In life it opens in the midline, behind the urethral opening,
  with a bulb on either side outside its wall. Now its lowest 10 mm are carried 6.4 mm to the left, whole, and the move
  falls smoothly to nothing over the next 15 mm (25 mm bent; x only, nothing scaled: each cross-section keeps its scanned
  shape and size); the funnel from the opening in the floor (perineum.py `orifice()`) moves with it, its rim held on the cut
  in the skin, so it now runs straight up. Centred, the canal (about 22 mm wide 9 mm above its end) is still wider than the
  17 mm the bulbs were drawn to leave between them; the bulbs are drawn and the scan is not, so each bulb and its
  bulbospongiosus are moved outwards by 3 mm beside the canal, fading out above, below, behind (6 mm) and in front (12 mm)
  and towards the midline (all `_DRAWN`). Measured after (points of the vagina inside each closed mesh; nearest distance):
  left bulb 0, 2.1 mm clear (before 0, 4.0 mm); right bulb 0, 1.0 mm clear (before 113, 3.1 mm into it); left labium minus 0,
  2.4 mm (before 7.3); right labium minus 0, 2.7 mm (before 3 points, 1.0 mm into it); urethra 3.9 mm (4.2); the urethrovaginal
  sphincter 3.4 mm (1.8); left bulbospongiosus 0.3 mm (2.9); right bulbospongiosus 2 points 0.2 mm into it (before 71 points,
  1.2 mm). The bulbs stay 2.7 mm and the bulbospongiosus 0.6 mm under the skin and mucosa; the bulbs' joined front ends at
  the clitoris and their back ends at the greater vestibular glands do not move. Done on the shipped files with
  `set-positions.mjs` (same triangles; normals turned with the move); the script's log lists every clearance before and
  after, and it sets the moved structures' boxes in the manifest.
- The view "Female perineum and its muscles" now shows the levator ani (the atlas's pubococcygeus, pubo-analis and
  iliococcygeus) and the coccygeus with the perineal muscles, so the pelvic floor is seen from below with them.
- New organ views: "Male pelvis and perineum", "Scrotum and spermatic cord", "Bile ducts and ampulla", "Caecum and
  ileocaecal valve". Quiz items for each of these structures are in the digestive and male reproductive topics.

## In-house organs

The kidneys and the inner ear in Z-Anatomy come from third-party models under non-commercial licences and are not
shipped (see `LICENSES.md`). `pipeline/build_inhouse.py` (standard-library Python, no Blender) builds replacements,
written to `web/public/assets/inhouse.glb` and added to the manifest with `inhouse: true`:

- **Kidneys:** retired. Scanned kidneys have replaced them (see The kidneys).
- **Inner ear:** the bony labyrinth (cochlea, vestibule, three semicircular canals) from a micro-CT scan of a human
  specimen (Wimmer et al. 2019, Zenodo doi:10.5281/zenodo.3355272, CC BY 4.0). `pipeline/import_labyrinth.py` (numpy)
  simplifies the scan, divides it into its parts and finds its anatomical frame from the planes of its canals (the
  anterior and posterior canals share a limb, which tells the lateral one apart; the frame is then checked against
  where the cochlea, the windows and the canals lie, and nothing is written if a check fails). The result,
  `pipeline/data/bony_labyrinth.json`, is in the repository, so the build does not need the 21 MB download. It is hung
  on the footplate of the stapes, which sits in the oval window; the left ear is the mirror image of the right. It is
  one person's ear in another person's head: true in shape and size, placed by one landmark.

The bundled "White matter" model has no stated licence and is not shipped either. In its place, each cerebral
hemisphere and the cerebellum get a white-matter body: the outer envelope of the shipped cortex
(`web/scripts/brain-envelope.mjs`), drawn in by the thickness of the cortex. When cut it fills the brain under the
grey ribbon wherever no deeper structure (basal ganglia, thalamus) claims the pixel.

The same script also sets the parts of the eye apart. The source gives the whole eye one material, which drew the
clear parts in front as white shells over the iris; the cornea, the lens and the chambers are now a clear medium, the
iris has its own colour, and the retina is the dark back of the eye that shows through the pupil.

## As a claude.ai artifact

The app also runs as an artifact, with no server. An artifact serves pages, scripts and data files but not model
files, so `deploy/pack-artifact.py <out>` writes the page and, beside it, every model as base64 text in pieces of at
most 9 MB; the manifest's `split` and `split_encoding` tell the loader to fetch the pieces and put them together.
About 127 MB in 26 files, published in three batches of at most 64 MB.
On claude.ai only a plain `#name` passes between a link and the page, which is why the study views are named
that way: `…/artifact/<id>#circulatory` opens the circulatory view.

## Rebuilding derived data

| After | Run |
|---|---|
| the Blender pipeline or `optimize.mjs` rewrote the system files | `node web/scripts/brain-envelope.mjs`, `python3 pipeline/build_inhouse.py`, then `node web/scripts/annotate-open.mjs` |
| the Blender pipeline, `optimize.mjs` or `build_inhouse.py` rewrote a model, or a manifest `tissue`/`tissues` class changed | `node scripts/bake-tissue.mjs` in `web/` (0 stale slots expected; `--write` bakes the manifest's classes into the files) |
| any change under `web/src` | `npm run build:site` in `web/` and commit `anatomy/site` |
| a size or its comment changed in `web/src/micro/` | `npm run sizes` in `web/` (rewrites `MEASUREMENTS.md`) |
| a scene's parts were added or renamed | `node scripts/check-study.mjs --fix` in `web/` (rewrites the scene's `names`) |
| a scene's file of real data was rebuilt (`web/public/assets/micro-<scene>.glb`) | `node scripts/optimize.mjs micro-<scene>` in `web/` (writes the `.opt.glb` the app loads), then `node scripts/check-study.mjs` |
| a new scene was written | `node scripts/try-scene.mjs <key>` checks it alone; then add it to `web/src/micro.ts` and, if it has a file of real data, to `scans` in `web/public/assets/manifest.json` |
