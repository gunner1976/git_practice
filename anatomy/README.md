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
  web/                 Vite + TypeScript + three.js app
    src/main.ts        scene, lights, post chain, UI, selection, peel, section planes
    src/materials.ts   per-tissue MeshPhysicalMaterial (+ AO from COLOR_0, wrap SSS, clipping)
    src/sss.ts         screen-space separable subsurface scattering pass
    src/loader.ts      manifest + glTF loading, BVH raycasting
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

## Phase 3: interaction

Raycast selection (three-mesh-bvh) with outline + callout, per-system
visibility/opacity, "peel" slider in anatomical order, sagittal / coronal /
transverse section planes, skeleton loads first and the rest lazily.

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
  (typical healthy adult values, AAOS / Kapandji). The four fingers and the five toes can also be moved as a set. A pose can only hold values inside the range: asking the knee
  for 400° gives 140°.
- **Shoulder girdle.** The shoulder's angles are those of the arm against the trunk. Past the first 30° of raising
  the arm, the girdle supplies two fifths of the movement, up to 60° of the full 180° (the classic 2:1 rhythm): half
  of it as the collar bone rising at the breastbone, half as the shoulder blade turning on the end of the collar
  bone, both about a front-to-back axis; the shoulder joint itself supplies the rest (120°). The muscles on the
  shoulder blade and the ligaments of the joint travel with it; the girdle can also be raised on its own (a shrug).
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
  stretched (elbow bent to 130°: the long head of biceps 12 % thicker, the triceps 6 to 9 % thinner). Flat sheets
  and fans are left as they are.
- **Raised shoulder.** Above about 130° of raising the arm the shoulder blade and its muscles would come through the
  skin; there every vertex of trunk skin round the shoulder is pushed out along its normal until it clears them, and
  what lies under the skin is drawn further back.
- **Joint centres** are measured from the skeleton in the manifest (bone bounding boxes, the acetabulum landmark),
  not typed in: the centre of the humeral head, the axis through the femoral condyles, the dome of the talus, the
  metatarsal heads, and so on. Pronation turns the radius about the line from its head to the head of the ulna.
- **Tissue.** Every vertex follows a joint by a weight that depends only on where it lies in the rest pose; the
  joint's rotation is applied scaled by that weight, so tissue crossing a joint bends, and the spine's rotation is
  spread over its vertebrae. Bones are rigid (one weight per bone; the kneecap rides with the shank). All soft
  tissue uses the same weights, so the pose is one continuous warp of space.
- **Heel raise.** Ankle plantarflexion with equal toe extension; the body is moved so the forefoot stays planted, so
  the foot turns about the ball and the body rises. The panel reports the angle, how far the heel and the body rise,
  the lever arms of the ground force and of the calcaneal tendon about the ankle, the tension the tendon needs to
  hold the pose (ground force x its arm / the tendon's arm) and the compression at the ankle, for a 70 kg person on
  both feet.

- **Muscle lengths.** For a muscle with recorded attachments, the origin-to-insertion distance is followed through
  the pose, each footprint carried by the bone it sits on (a head that inserts through a common tendon uses that
  tendon's insertion; the quadriceps is measured over the kneecap with the arc it wraps round the femur). Select a
  muscle to see its length at rest and now: bending the knee to 90° shortens semimembranosus by about 60 mm and
  stretches rectus femoris by about 45 mm.
- **Interactions.** Muscles that cross two joints limit one by the other: no pose may stretch the hamstrings, the
  rectus femoris or the gastrocnemius beyond the length they reach in a clinical reference posture (straight-leg
  raise to 85°, full knee flexion at a neutral hip, 10° of dorsiflexion with the knee straight). So hip flexion
  stops at 85° with a straight knee and reaches 120° with a bent one; knee flexion stops near 130° with the hip
  extended; dorsiflexion is 10° with a straight knee and 20° with a bent one. The slider says which muscle held it.

Limits of this rig: raising the arm is clean up to about 120°; from there to 180° the skin stays closed over the
shoulder but is crumpled round the armpit, with a few spikes, and a little muscle can show at its edge. The shoulder
blade turns in one plane instead of gliding round the ribs, and the skin there is coarse (a few dozen vertices per
region), so the raised armpit is a flat fold, not a hollow. Only spindle-shaped muscles change girth, and the skin
over them does not follow. In a deep crease (a closed fist, a fully bent knee, a toe bent far up) the warp folds or
stretches tissue, which is hidden by drawing what lies under the skin slightly farther back while posed.

## In-house organs

The kidneys and the inner ear in Z-Anatomy come from third-party models under non-commercial licences and are not
shipped (see `LICENSES.md`). `pipeline/build_inhouse.py` (standard-library Python, no Blender) builds replacements:
bean-shaped kidneys fitted around the renal pelvis and calyces, and a schematic vestibule, cochlea and three
semicircular canals placed medial to the stapes. They are written to `web/public/assets/inhouse.glb` and added to the
manifest with `inhouse: true`. The inner ear is schematic: correct in size, position and arrangement, not a scan.

The bundled "White matter" model has no stated licence and is not shipped either. In its place, each cerebral
hemisphere and the cerebellum get a white-matter body: the outer envelope of the shipped cortex
(`web/scripts/brain-envelope.mjs`), drawn in by the thickness of the cortex. When cut it fills the brain under the
grey ribbon wherever no deeper structure (basal ganglia, thalamus) claims the pixel.

The same script also sets the parts of the eye apart. The source gives the whole eye one material, which drew the
clear parts in front as white shells over the iris; the cornea, the lens and the chambers are now a clear medium, the
iris has its own colour, and the retina is the dark back of the eye that shows through the pupil.

## Rebuilding derived data

| After | Run |
|---|---|
| the Blender pipeline or `optimize.mjs` rewrote the system files | `node web/scripts/brain-envelope.mjs`, `python3 pipeline/build_inhouse.py`, then `node web/scripts/annotate-open.mjs` |
| any change under `web/src` | `npm run build:site` in `web/` and commit `anatomy/site` |
