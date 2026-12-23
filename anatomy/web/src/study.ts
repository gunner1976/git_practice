/**
 * Study content: the layer names shown on the chips, the MCAT system views (opened by a `#name` in the address),
 * the organs that can be opened into their parts, and the quiz bank.
 *
 * A structure is named by a reference:
 *   `Left ventricle`      every mesh with exactly that name
 *   `Liver+`              that name and everything filed under it
 *   `Heart.g`             everything filed under that group of the source hierarchy
 *   `sys:skeletal`        a whole system
 *   any of them with `@r` or `@l` keeps one side only (`@m` keeps what has no side: the midline)
 * `npm run check:study` resolves every reference against the manifest.
 */

/** from the structure towards the camera; x is the body's left, y up, z forwards */
export type View = [number, number, number];
export const FRONT: View = [0, 0.08, 1], BACK: View = [0, 0.08, -1], LEFT: View = [1, 0.08, 0.1], RIGHT: View = [-1, 0.08, 0.1], TOP: View = [0, 1, 0.12];

export const LAYERS: { system: string; label: string }[] = [
  { system: 'integumentary', label: 'Skin' },
  { system: 'muscular', label: 'Muscles' },
  { system: 'skeletal', label: 'Skeleton' },
  { system: 'cardiovascular', label: 'Vessels' },
  { system: 'nervous', label: 'Nerves' },
  { system: 'respiratory', label: 'Lungs' },
  { system: 'digestive', label: 'Digestive' },
  { system: 'urinary', label: 'Urinary' },
  { system: 'endocrine', label: 'Glands' },
  { system: 'reproductive', label: 'Reproductive' },
  { system: 'lymphatic', label: 'Lymph' },
  { system: 'joints', label: 'Ligaments' },
  { system: 'fascia', label: 'Fascia' },
];
export const layerLabel = (system: string) => (system === 'micro' ? 'Under the microscope' : LAYERS.find((l) => l.system === system)?.label ?? system);

/** opacity of the see-through skin that shows where the organs of a system sit in the body */
export const GHOST = 0.14;
/** the muscles the nerve signals reach (biceps and brachialis, quadriceps, hamstrings), and how faintly they are drawn in the Nervous view. Drawn */
const NERVE_TARGETS = ['Biceps brachii muscle.g', 'Brachialis muscle', 'Rectus femoris muscle', 'Vastus lateralis muscle', 'Vastus medialis muscle', 'Vastus intermedius muscle', 'Long head of biceps femoris', 'Short head of biceps femoris', 'Semitendinosus muscle', 'Semimembranosus muscle'];
const NERVE_TARGETS_OPACITY = 0.2;
/** how faintly the hypothalamus and the pituitary are drawn in the Reproductive view (below half, so the view still frames the pelvis). Drawn */
const HPG_OPACITY = 0.45;
/** the heart and great vessels that the hormones of the Endocrine view travel through, and how faintly they, the kidneys and the liver, pancreas and duodenum are drawn there (see-through, so that the adrenals behind the liver show). Drawn */
const ENDO_VESSELS = ['Heart.g', 'Ascending aorta', 'Aortic arch', 'Thoracic aorta', 'Abdominal aorta', 'Superior vena cava', 'Inferior vena cava (thoracic part)', 'Inferior vena cava (abdominal part)', 'Hepatic portal vein', 'Internal jugular vein', 'Right common carotid artery', 'Left common carotid artery'];
const ENDO_VESSELS_OPACITY = 0.15, ENDO_TARGETS_OPACITY = 0.4, ENDO_GUT_OPACITY = 0.55;
/** the nerves of the bladder's reflex (bodymotion/urinary.ts), shown faintly in the Excretory view, and how faintly. Drawn */
const BLADDER_NERVES = ['Pelvic splanchnic nerves', 'Pudendal nerve', 'Hypogastric nerve', 'Inferior hypogastric plexus', 'Pons', 'Anterior horn of spinal cord', 'Central canal'];
const BLADDER_NERVES_OPACITY = 0.35;
/** the veins lymph returns to and the aorta the thoracic duct lies beside (bodymotion/lymph.ts), shown faintly in the Lymphatic view, and how faintly. Drawn */
const LYMPH_VEINS = ['Internal jugular vein', 'Left subclavian vein', 'Right subclavian vein', 'Left brachiocephalic vein', 'Right brachiocephalic vein', 'Superior vena cava', 'Thoracic aorta', 'Abdominal aorta'];
const LYMPH_VEINS_OPACITY = 0.3;
/** the same, with the arm's vessels and skin the immune response runs along (bodymotion/immune.ts), shown faintly in the Immune view. Drawn */
const IMMUNE_VESSELS = [...LYMPH_VEINS, 'Basilic vein@l', 'Brachial artery@l', 'Ulnar artery@l'];

/** the parts of the vulva that are not skin, shown with the skin (in-house, female.glb) */
const VULVA_IN_SKIN = ['Labium minus', 'Glans of clitoris'];
/** the external genitalia and perineum on the skin, from below and in front (pipeline/skin/perineum.py) */
const VULVA_SURFACE = ['Mons pubis', 'Labium majus', 'Prepuce of clitoris', 'Vestibule of vagina', 'External urethral orifice', 'Vaginal orifice', 'Anus', ...VULVA_IN_SKIN];
const FROM_BELOW: View = [0, -1, 0.45];
/** where the audiogram state's last ear ends: it rests through the last 3 % of its loop (`rest = 0.03` in bodymotion/audiogram.ts), so the last ear is stopped inside 0 to 0.97 */
const AUDIOGRAM_END = 0.97;
/** the skin of the vulva and perineum, taken away to show what lies under it */
const PERINEUM_SKIN = ['Mons pubis', 'Labium majus', 'Labium minus', 'Prepuce of clitoris', 'Vestibule of vagina', 'Urogenital region', 'Anal region', 'Anus', 'Glans of clitoris'];

export interface StudySystem {
  /** the name after `#` in the address: letters only */
  key: string;
  label: string;
  /** AAMC content category */
  aamc: string;
  blurb: string;
  /** systems shown, with their opacity */
  layers: Record<string, number>;
  /** systems of which only these structures are shown */
  only?: Record<string, string[]>;
  /** what the camera frames (default: everything shown at full opacity) */
  frame?: string[];
  topics: string[];
  /** said once, plainly, where the model cannot show what the MCAT asks */
  gap?: string;
  /** the same, for the female body, where it differs */
  gapFemale?: string;
}

export const STUDY: StudySystem[] = [
  {
    key: 'nervous', label: 'Nervous system', aamc: '3A',
    blurb: 'Central nervous system (brain, spinal cord) and peripheral nerves. Know what each brain region does, the sympathetic and parasympathetic divisions, and how the eye and ear turn a stimulus into a signal.',
    // the muscles that the nerve signals (bodymotion/nerves.ts) end in are shown faintly, so they can be seen to contract
    layers: { nervous: 1, integumentary: GHOST, muscular: NERVE_TARGETS_OPACITY }, only: { muscular: NERVE_TARGETS }, topics: ['lobes', 'midline', 'deep', 'eye', 'ear', 'cranialnerves', 'nervesignals', 'motorlesions', 'hemisection', 'autonomic', 'hypothalamus', 'vision', 'darkadapt', 'refraction', 'glaucoma', 'visualpath', 'eyemoves', 'hearing', 'auditorypath', 'hearingloss', 'lumbarpuncture', 'sleep', 'neurotransmitters', 'language'],
  },
  {
    key: 'endocrine', label: 'Endocrine system', aamc: '3A',
    blurb: 'Glands that signal through the blood. Know each gland, its hormones, what they act on, and the feedback loops through the hypothalamus and pituitary.',
    // (the organs hormones act on, and the great vessels and the heart they travel through, see-through: bodymotion/endocrine.ts)
    layers: { endocrine: 1, integumentary: GHOST, cardiovascular: ENDO_VESSELS_OPACITY, urinary: ENDO_TARGETS_OPACITY, digestive: ENDO_GUT_OPACITY },
    only: { nervous: ['Hypothalamus'], digestive: ['Pancreas+', 'Liver+', 'Duodenum'], reproductive: ['Testis', 'Ovary', 'Uterus'], lymphatic: ['Thymus.g'], cardiovascular: ENDO_VESSELS, urinary: ['Kidney'] },
    topics: ['endocrine', 'hormones'],
    gap: 'Press play to see hormones at work: a gland lights as it secretes, its hormone rides this body\'s own vessels to the organs it acts on, which light as it arrives, and the feedback travels back. Five states: blood glucose after a meal, stress (CRH, ACTH, cortisol, adrenaline), the thyroid axis, calcium, and water (ADH); a sixth, oxytocin in labour and let-down, is on the female body. Every state is schematic: the graphs pass through published values where there are some and are drawn between them, and the dots are drawn far slower than blood moves. The ovaries are on the female body: switch to Female to see them.',
    gapFemale: 'Press play to see hormones at work: a gland lights as it secretes, its hormone rides this body\'s own vessels to the organs it acts on, and the feedback travels back. Six states, the last oxytocin in labour and let-down. Every state is schematic: the graphs pass through published values where there are some and are drawn between them, and the dots are drawn far slower than blood moves. The testes are on the male body: switch to Male to see them.',
  },
  {
    key: 'respiratory', label: 'Respiratory system', aamc: '3B',
    blurb: 'Airway, lungs and the muscles of breathing. Know the path of air, negative-pressure breathing, gas exchange by diffusion at the alveoli, and how breathing controls blood pH.',
    // (the rib cage see-through, and the lungs without the pleura that wraps them in white: so that the lungs themselves are seen filling)
    layers: { integumentary: GHOST, skeletal: 0.34 }, only: { respiratory: ['Respiratory system.g'], muscular: ['Diaphragm'], skeletal: ['Ribs.g', 'Sternum.g', 'Costal cartilages.g', 'Thoracic vertebrae.g'] }, topics: ['airway', 'airflow', 'breathing', 'breathpatterns', 'vqmatch', 'surfactant', 'acidbase'],
    gap: 'Press play to see it breathe: the motion is computed from published volumes, rib angles and diaphragm excursions, not recorded, and the belly wall is pushed out by a computed amount as the diaphragm descends. Dots of air come in by the nose (or the mouth) and go out again, timed by the same volume curve; their mapping onto the airway is schematic. The lungs are shown as lobes. How breathing sets blood pH (CO₂ + H₂O ⇌ H₂CO₃ ⇌ H⁺ + HCO₃⁻) has a motion of its own: open "Acid–base and the control of breathing" under Explore for the bicarbonate buffer, the chemoreceptors and the medullary centres, and the four acid–base disorders with their blood gases computed live. The alveoli and the lining of the airways are microscopic: open them under the microscope, below.',
  },
  {
    key: 'circulatory', label: 'Circulatory system', aamc: '3B',
    blurb: 'Heart, arteries, veins. Know the path of blood through the four chambers and valves, the pulmonary and systemic circuits, and how pressure and resistance change along the vessels.',
    layers: { cardiovascular: 1, integumentary: GHOST }, topics: ['heart', 'conduction', 'heartbeat', 'rightheart', 'pvloop', 'splitting', 'murmurs', 'redcells', 'circulation', 'vessels', 'pressure'],
    gap: 'Press play to see the heart beat: the motion is worked out from published volumes and timings, with the curves between them drawn, and the measured descent of the base of the heart; it is not recorded. The valves are shown green while open, not moved, and the impulse is drawn as a colour at its published times. Seven states: at rest, exercise, aortic stenosis, heart failure, one beat phase by phase, and blood round the whole body at rest and in exercise (dots along this body\'s own vessels at their computed speeds; the capillary beds are drawn as short hops). How the pressure itself is held is a motion of its own: open "Blood pressure control" under Explore for the baroreceptor reflex, MAP = CO × TPR live, and renin, angiotensin, aldosterone and ADH.',
  },
  {
    key: 'lymphatic', label: 'Lymphatic system', aamc: '3B',
    blurb: 'Lymph vessels, nodes, spleen and thymus. Know that lymph returns leaked fluid to the blood, carries absorbed fats from the gut, and passes through nodes where immune cells meet antigen.',
    // the veins the lymph returns to, and the aorta the thoracic duct runs beside, drawn faintly (bodymotion/lymph.ts)
    // (and the limb bones, faintly: the muscle-pump state walks, and its joints are measured on them)
    layers: { lymphatic: 1, integumentary: GHOST, cardiovascular: LYMPH_VEINS_OPACITY, skeletal: GHOST }, only: { cardiovascular: LYMPH_VEINS, skeletal: ['Bones of free part of lower limb.g', 'Bones of free part of upper limb.g'] }, topics: ['immune', 'lymphflow'],
    gap: 'Press play to see lymph return to the blood: up the limbs, through the nodes, up the thoracic duct to the left venous angle and by the right lymphatic duct to the right. The atlas has the nodes and veins but no lymph vessels, so every lymph line is drawn (beside the veins the vessels accompany, and between the node groups); the volumes and the speed in the limbs are published values. Four states: the whole body, the muscle pump and breathing, chyle after a fatty meal, and one packet phase by phase.',
  },
  {
    key: 'immune', label: 'Immune system', aamc: '3B',
    blurb: 'Innate and adaptive immunity. Know where B and T cells are made and mature (bone marrow, thymus) and where they are activated (lymph nodes, spleen).',
    // the veins lymph returns to, and the arm's vessels the immune response uses, drawn faintly (bodymotion/immune.ts)
    layers: { lymphatic: 1, integumentary: GHOST, cardiovascular: LYMPH_VEINS_OPACITY }, only: { cardiovascular: IMMUNE_VESSELS }, topics: ['immune', 'immuneresponse'],
    gap: 'Press play to see the immune response to a cut in the left forearm: inflammation and the innate cells in the first three days, a dendritic cell carrying antigen up the lymph to the cubital node, the adaptive response there over two weeks, and what comes back to the cut by efferent lymph and the blood; then antibody levels after a first and a second exposure, and a tour of the immune organs. The cut, the redness and every cell are drawn; the times of the landmarks are published values (those of the first three days measured after killed bacteria were injected into forearm skin, not after a cut). Bone marrow is inside the bones: open Red bone marrow under the microscope, below.',
  },
  {
    key: 'digestive', label: 'Digestive system', aamc: '3B',
    blurb: 'The canal from mouth to anus and the organs that empty into it. Know what is digested and absorbed where, the enzymes and hormones involved, and the roles of the liver, gallbladder and pancreas.',
    // (without the peritoneal sheets, which hang in front of the intestines like a curtain)
    // (the jaw, the teeth, the hyoid and the laryngeal cartilages, see-through so that the pharynx shows behind them, and the epiglottis: the digestion motion chews and swallows with them)
    layers: { integumentary: GHOST, skeletal: 0.5 }, only: { digestive: ['Digestive canal.g', 'Liver+', 'Gallbladder', 'Pancreas+', 'Extrahepatic bile ducts.g', 'Mouth.g', 'Pharynx.g'], skeletal: ['Mandible', 'Teeth.g', 'Hyoid bone', 'Thyroid cartilage', 'Cricoid cartilage', 'Arytenoid cartilage'], respiratory: ['Epiglottis'] }, topics: ['digestive', 'digestion'],
    gap: 'Press play to follow a meal: chewing and swallowing, the stomach churning, the small intestine mixing with bile and pancreatic juice, the large intestine, and the whole journey stage by stage. It is schematic: the chewing rate and gape, the oesophageal wave, three gastric waves a minute, the segmentation rates and the transit times are published values; the shapes of the movements are drawn, and the swallow is slowed, the small intestine runs in real time, and the other stages are sped up (each state says by how much). The coils of the jejunum and ileum are too tightly packed for a centre line, so the line through them is drawn. The round opening in the front of the stomach is a window the atlas cut to look inside it (tap the stomach). The villi are microscopic: open Intestinal villi under the microscope, below.',
  },
  {
    key: 'excretory', label: 'Excretory system', aamc: '3B',
    blurb: 'Kidneys, ureters, bladder, urethra. Know filtration, reabsorption and secretion along the nephron, and how the kidney controls blood pressure, osmolarity and pH.',
    // the nerves of the bladder, the cord and the pons, drawn faintly: the micturition reflex runs along them (bodymotion/urinary.ts)
    layers: { urinary: 1, integumentary: GHOST, nervous: BLADDER_NERVES_OPACITY },
    only: { cardiovascular: ['Left renal artery', 'Right renal artery', 'Left renal vein', 'Right renal vein', 'Abdominal aorta', 'Inferior vena cava (abdominal part)'], endocrine: ['Suprarenal gland'], nervous: BLADDER_NERVES },
    topics: ['excretory', 'urination'],
    gap: 'Press play to see the kidneys at work: blood in, urine through the calyces, a peristaltic wave carrying each bolus down the ureter, the bladder filling and the micturition reflex emptying it, with plenty and short of water (ADH). It is schematic: the flows, the wave\'s rate and speed and the bladder volumes are published values; the shapes of the movements are drawn, and the nerve signals are drawn far slower than life. The kidney can be cut or taken apart: cortex, pyramids, calyces, pelvis. The nephron is microscopic: open Nephron under the microscope.',
  },
  {
    key: 'reproductive', label: 'Reproductive system', aamc: '3B',
    blurb: 'Gonads, ducts and glands. Know the path of sperm and what each gland adds to semen; the path of the egg from ovary to uterus; and the hormonal control of both (GnRH, FSH, LH, and the menstrual cycle).',
    // (the hypothalamus and the anterior pituitary, faint, so that the reproduction motion can light them: bodymotion/reproduction.ts. Below half opacity they are not framed)
    layers: { reproductive: 1, integumentary: GHOST, nervous: HPG_OPACITY, endocrine: HPG_OPACITY }, only: { urinary: ['Urinary bladder', 'Urethra', 'Female urethra'], nervous: ['Hypothalamus'], endocrine: ['Adenohypophysis', 'Neurohypophysis'] }, topics: ['reproductive', 'reproductivef', 'perineum', 'spermpath', 'menstrualcycle'],
    gap: 'This is the male body. Switch to Female for the ovaries, uterine tubes, uterus and vagina. Press play to see the hormones of the hypothalamus, pituitary and testes over one LH pulse, and sperm made, matured and carried out (schematic: the days and the pulse interval are published values, the shapes of the curves and the hormones\' lines through the blood are drawn).',
    gapFemale: 'The pelvis, uterus, ovaries, tubes, ligaments, uterine vessels and breast are from the Visible Human Female. The external genitalia, the urethra, the ovarian vessels and the nerves to the organs are modelled on that pelvis: each description says which. Press play to follow the menstrual cycle (28 days, 2 s a day: hormones, ovulation, the egg in the tube, the lining of the uterus) or a cycle in which the egg is fertilised; schematic, with cited days and textbook-shaped hormone curves. Switch to Male for the male organs.',
  },
  {
    key: 'muscular', label: 'Muscular system', aamc: '3B',
    blurb: 'Skeletal muscle on the skeleton. Know the three muscle types, the sarcomere and sliding filaments, and that muscles work in antagonistic pairs because they can only pull.',
    layers: { muscular: 1, skeletal: 1 }, topics: ['muscles', 'gait', 'muscleactions', 'exercises'],
    gap: 'Press play to see it walk in three dimensions: the joint angles (pelvis, hips, knees, ankles, trunk, head, arms), the gait events, the ground reaction force and the muscle activity are the means of young adults recorded in gait laboratories, applied to this body\'s skeleton at joint centres measured on its bones; the toes\' bend, the centre of mass and the body\'s lift and sway are worked out from them; the body does not travel (as on a treadmill). Three states: a stride at comfortable speed, a fast stride, and one stride phase by phase. Tap a muscle and choose Show action to see it move its joint through its range, or choose a joint under Range of motion.',
  },
  {
    key: 'skeletal', label: 'Skeletal system', aamc: '3B',
    blurb: 'Bone and cartilage. Know the axial and appendicular skeleton, bone as a calcium store, red and yellow marrow, and the difference between ligaments and tendons.',
    layers: { skeletal: 1 }, topics: ['skeleton'],
    gap: 'Press play to see the skeleton walk: recorded joint angles of young adults at the pelvis, hip, knee, ankle, trunk, head, shoulder and elbow, turned about joint centres measured on these bones, with the force under each foot and the centre of mass. Open Muscular system to see which muscles work in each phase.',
  },
  {
    key: 'skin', label: 'Skin', aamc: '3B',
    blurb: 'The largest organ. Know its layers (epidermis, dermis, hypodermis), and its part in temperature control, water balance and defence.',
    // (on the female, the labia minora and the glans of the clitoris, which are in the Reproductive layer, stand in the cleft of the vulva: shown with the skin)
    layers: { integumentary: 1, reproductive: 1 }, only: { reproductive: VULVA_IN_SKIN }, frame: ['sys:integumentary'], topics: ['thermo', 'perineum'],
    gap: 'On the body the skin is a surface. Its layers, glands and receptors are under the microscope, below. Press play to see the skin regulate temperature: too hot (sweating and flushing), too cold (pallor, goose bumps, shivering) and a fever (a raised set point, chills, the crisis). It is schematic: the levels on the graphs are published values, the curves between them are drawn, the whole skin is tinted as one, and the nerve signals and sweat are drawn as dots far slower than life. Walking is under Muscular system.',
  },
];

/** organs worth opening on their own, for the Explore page */
export const ORGANS: { label: string; refs: string[]; view?: View; sex?: 'm' | 'f'; /** opened from the list only: never the first rung of the zoom ladder (a pathway that spans several organs) */ noLadder?: boolean }[] = [
  { label: 'Uterus and ovaries', refs: ['Female internal genitalia.g'], view: FRONT, sex: 'f' },
  { label: 'Female pelvis', refs: ['Hip bone', 'Sacrum', 'Coccyx', 'Female internal genitalia.g', 'Female external genitalia.g', 'Urinary bladder', 'Rectum', 'Female urethra', 'Pelvic autonomic nerves.g', 'Uterine artery', 'Uterine vein', 'Ovarian artery', 'Ovarian vein'], view: [0.25, 0.3, 1], sex: 'f' },
  { label: 'Vulva and clitoris', refs: ['Female external genitalia.g', 'Female urethra', 'Dorsal nerve of clitoris'], view: [0.3, -0.6, 1], sex: 'f' },
  { label: 'Vulva and perineum, from outside', refs: VULVA_SURFACE, view: FROM_BELOW, sex: 'f' },
  // the female perineal muscles and perineal body (pipeline/skin/perineal_muscles.py), on the scanned pelvis
  { label: 'Female perineum and its muscles', refs: ['Hip bone', 'Perineal muscles.g', 'Levator ani.g', 'Coccygeus muscle', 'Female external genitalia.g', 'Female urethra', 'Vagina', 'Anal canal', 'Internal anal sphincter'], view: [0, -1, 0.35], sex: 'f' },
  { label: 'Anus and anal canal', refs: ['Anus', 'Anal canal', 'External anal sphincter', 'Internal anal sphincter'], view: [0, -0.7, -1] },
  // the male pelvis and perineum: the atlas's organs and bones with the parts modelled on them (pipeline/male)
  { label: 'Male pelvis and perineum', refs: ['Hip bone', 'Sacrum', 'Coccyx', 'Male internal genitalia.g', 'Male external genitalia.g', 'Urinary bladder', 'Urethra', 'Rectum', 'Anal canal', 'Internal anal sphincter', 'External anal sphincter', 'Perineal muscles.g'], view: [0.3, -0.5, 1], sex: 'm' },
  { label: 'Scrotum and spermatic cord', refs: ['Scrotum', 'Testis', 'Epididymis', 'Ductus deferens', 'Pampiniform plexus', 'Cremaster muscle'], view: [0.3, 0, 1], sex: 'm' },
  { label: 'Breast', refs: ['Breast.g'], view: [0.5, 0.1, 1], sex: 'f' },
  { label: 'Heart', refs: ['Heart.g', 'Arteries of heart.g', 'Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Superior vena cava', 'Coronary sinus'], view: FRONT },
  { label: 'Brain', refs: ['Brain.g'], view: LEFT },
  { label: 'Lungs and airway', refs: ['Respiratory system.g'], view: FRONT },
  { label: 'Liver', refs: ['Liver+', 'Gallbladder', 'Extrahepatic bile ducts.g'], view: FRONT },
  { label: 'Bile ducts and ampulla', refs: ['Gallbladder', 'Extrahepatic bile ducts.g', 'Duodenum', 'Pancreatic duct'], view: [-0.3, -0.2, 1] },
  { label: 'Caecum and ileocaecal valve', refs: ['Caecum', 'Ileocaecal valve', 'Terminal ileum', 'Vermiform appendix', 'Ascending colon'], view: [-0.6, -0.1, 1] },
  { label: 'Digestive canal', refs: ['Digestive canal.g', 'Liver+', 'Gallbladder', 'Pancreas+'], view: FRONT },
  { label: 'Kidneys and bladder', refs: ['Urinary system.g'], view: FRONT },
  { label: 'Kidney', refs: ['Kidney+@l', 'Ureter@l', 'Left renal artery', 'Left renal vein', 'Intrarenal arteries of left kidney', 'Intrarenal veins of left kidney'], view: FRONT },
  { label: 'Eye', refs: ['Eye.g@r', 'Optic nerve (II)@r'], view: [-0.6, 0.2, 1] },
  { label: 'Ear', refs: ['Auditory ossicles.g@r', 'Ear.g@r', 'Inner ear.g@r', 'Vestibulocochlear nerve (VIII)@r'], view: [-1, 0.15, 0.6] },
  // the two senses' pathways, for their motions (bodymotion/vision.ts, hearing.ts): the eyes or ears with the stations of the brain they reach
  { label: 'Visual pathway', refs: ['Eyeball.g', 'Optic nerve (II)', 'Optic chiasm', 'Optic tract', 'Lateral geniculate body', 'Superior colliculus', 'Accessory nucleus of oculomotor nerve', 'Oculomotor nerve (III)', 'Calcarine sulcus', 'Cuneus', 'Lingual gyrus'], view: [0.1, 1, 0.35], noLadder: true },
  // the eyes with their six muscles, lids, nerves and brainstem nuclei, for the motions that move them (bodymotion/vision.ts, eyeMoves)
  { label: 'Eye movements', refs: ['Eyeball.g', 'Extra-ocular muscles.g', 'Palpebral part of orbicularis oculi', 'Optic nerve (II)', 'Oculomotor nerve (III)', 'Trochlear nerve (IV)', 'Abducens nerve (VI)', 'Ophthalmic nerve', 'Nucleus of oculomotor nerve', 'Accessory nucleus of oculomotor nerve', 'Nucleus of trochlear nerve', 'Nucleus of abducens nerve', 'Vestibular nuclei', 'Motor nucleus of facial nerve', 'Lateral semicircular canal', 'Vestibulocochlear nerve (VIII)'], view: [0, 0.35, 1], noLadder: true },
  { label: 'Auditory pathway', refs: ['Auditory ossicles.g', 'Tympanic membrane', 'Inner ear.g', 'Vestibulocochlear nerve (VIII)', 'Anterior cochlear nucleus', 'Posterior cochlear nucleus', 'Inferior colliculus', 'Medial geniculate body', 'Transverse temporal gyri'], view: [0.15, 0.45, -1], noLadder: true },
  // the two control systems, for their motions (bodymotion/pressure.ts, acidbase.ts): the sensors, the medulla, the nerves
  // and the organs that answer, shown together, since neither lives in one organ
  { label: 'Blood pressure control', refs: ['Heart.g', 'Ascending aorta', 'Aortic arch', 'Thoracic aorta', 'Abdominal aorta', 'Brachiocephalic trunk', 'Right common carotid artery', 'Left common carotid artery', 'Internal carotid artery', 'Glossopharyngeal nerve (IX)', 'Vagus nerve (X)', 'Medulla oblongata', 'Pons', 'Spinal cord.g', 'Sympathetic trunk', 'Kidney', 'Liver', 'Suprarenal gland', 'Lungs.g', 'Neurohypophysis', 'Hypothalamus', 'Left renal artery', 'Right renal artery', 'Common iliac artery', 'External iliac artery', 'Femoral artery'], view: FRONT, noLadder: true },
  { label: 'Acid–base and the control of breathing', refs: ['Respiratory system.g', 'Diaphragm', 'Medulla oblongata', 'Pons', 'Fourth ventricle', 'Spinal cord.g', 'Vagus nerve (X)', 'Glossopharyngeal nerve (IX)', 'Internal carotid artery', 'Right common carotid artery', 'Left common carotid artery', 'Aortic arch', 'Kidney', 'Stomach', 'Liver'], view: FRONT, noLadder: true },
  // the autonomic nervous system, for its motion (bodymotion/autonomic.ts): the centres, the chains, the cranial and sacral outflow, and the organs they reach
  { label: 'Autonomic nervous system', refs: ['Hypothalamus', 'Midbrain', 'Pons', 'Medulla oblongata', 'Spinal cord.g', 'Autonomic division of peripheral nervous system.g', 'Pelvic autonomic nerves.g', 'Oculomotor nerve (III)', 'Facial nerve (VII)', 'Glossopharyngeal nerve (IX)', 'Vagus nerve (X)', 'Ophthalmic nerve', 'Eyeball.g', 'Lacrimal gland', 'Parotid gland', 'Submandibular gland', 'Internal carotid artery', 'Heart.g', 'Trachea', 'Right main bronchus', 'Left main bronchus', 'Stomach', 'Suprarenal gland', 'Urinary bladder', 'Rectum', 'Abdominal aorta', 'Coeliac trunk', 'Superior mesenteric artery', 'Cervical vertebrae.g', 'Thoracic vertebrae.g', 'Lumbar vertebrae.g'], view: [0.55, 0.12, 1], noLadder: true },
  // the ventricles and the venous sinuses, for the flow of cerebrospinal fluid (bodymotion/csf.ts): the brain itself is left out so that its cavities can be seen
  { label: 'Ventricles and CSF', refs: ['Lateral ventricle', 'Third ventricle', 'Aqueduct of midbrain', 'Fourth ventricle', 'Choroid plexus', "Central canal'", 'Septum pellucidum', 'Thalamus', 'Midbrain', 'Pons', 'Medulla oblongata', 'Superior sagittal sinus', 'Straight sinus', 'Transverse sinus', 'Sigmoid sinus', 'Internal jugular vein'], view: [0.8, 0.35, 0.6], noLadder: true },
  // the brainstem, thalamus, pineal and eyes, for sleep and the EEG (bodymotion/sleep.ts)
  { label: 'Sleep and the EEG', refs: ['Thalamus', 'Hypothalamus', 'Pineal gland', 'Brainstem.g', 'Optic chiasm', 'Eyeball.g', 'Corpus callosum', 'Soft palate', 'Uvula of palate', 'Oropharynx', 'Nasopharynx', 'Tongue'], view: [1, 0.25, 0.45], noLadder: true },
  // the brainstem, basal ganglia, septum, hippocampus and cortex, for the neurotransmitter systems (bodymotion/modulators.ts)
  { label: 'Neurotransmitter systems', refs: ['Brainstem.g', 'Thalamus', 'Hypothalamus', 'Hypophysis.g', 'Caudate nucleus', 'Putamen', 'Globus pallidus', 'Septal nuclei', 'Hippocampus', 'Amygdaloid body', 'Superior frontal gyrus', 'Precentral gyrus', 'Superior temporal gyrus (Lateral part)'], view: [0.85, 0.3, 0.6], noLadder: true },
  // the left hemisphere's lateral gyri, for language and the aphasias (bodymotion/language.ts)
  { label: 'Language areas', refs: ['Opercular part of inferior frontal gyrus@l', 'Triangular part of inferior frontal gyrus@l', 'Orbital part of  inferior frontal gyrus@l', 'Middle frontal gyrus@l', 'Superior frontal gyrus@l', 'Precentral gyrus@l', 'Postcentral gyrus@l', 'Supramarginal gyrus@l', 'Angular gyrus@l', 'Superior parietal lobule@l', 'Superior temporal gyrus (Lateral part)@l', 'Temporal plane@l', 'Transverse temporal gyri@l', 'Middle temporal gyrus@l', 'Inferior temporal gyrus@l', 'Temporal pole@l', 'Lateral occipital gyrus (Middle occipital gyrus*)@l', 'Insula (Subcentral gyrus and ant. and post. sulci*)@l'], view: [1, 0.15, 0.05], noLadder: true },
  // the lumbar spine with the end of the cord and the cauda equina, for a lumbar puncture (bodymotion/csf.ts, lumbar)
  { label: 'Lumbar puncture', refs: ['Vertebra T12', 'Vertebra L1', 'Vertebra L2', 'Vertebra L3', 'Vertebra L4', 'Vertebra L5', 'Intervertebral disc L3-L4', 'Intervertebral disc L4-L5', 'Cauda equina', 'Spinal dura', 'Central canal', 'Anterior horn of spinal cord', 'Posterior horn of spinal cord'], view: [1, 0.15, -0.35], noLadder: true },
  { label: 'Spine', refs: ['Vertebral column.g', 'Intervertebral symphysis.g'], view: [-1, 0.05, 0.25] },
  { label: 'Knee joint', refs: ['Femur@r', 'Tibia@r', 'Fibula@r', 'Patella@r', 'Anterior cruciate ligament@r', 'Posterior cruciate ligament@r', 'Medial meniscus@r', 'Lateral meniscus@r', 'Fibular collateral ligament@r', 'Superficial part of tibial collateral ligament@r'], view: FRONT },
];

export interface QuizItem {
  /** the name she is expected to know (the MCAT's, where it differs from the model's) */
  label: string;
  refs: string[];
  /** what it does, written without naming it: used as the clue and as the explanation */
  fact: string;
  /** structures taken away so that this one can be seen */
  hide?: string[];
  view?: View;
  /** its `fact` names it, or is not a clue: never asked as "which structure does this" */
  noClue?: boolean;
  /** cannot be reached by a tap in the whole scene: never asked as "tap it" */
  inside?: boolean;
  /** on one body only */
  sex?: 'm' | 'f';
}
export interface QuizTopic {
  key: string;
  label: string;
  /** a heading it is listed under, after the topics that have none */
  group?: string;
  /** a topic of one body only */
  sex?: 'm' | 'f';
  /** what is on screen for the whole topic, besides the items themselves */
  scene: string[];
  /** systems drawn see-through for bearings */
  ghost?: string[];
  view: View;
  items: QuizItem[];
  /** a scene that moves: the phases of its motion, asked as "which phase is this" and "what happens next" (`key`: the scene's).
   *  A motion of the body: `key` is `body:<motion>:<state>` (bodymotion/), and its phases are filled in when the body is loaded.
   *  `ask`: how many of the ten questions are about it (default three). `unordered`: its phases do not follow from one
   *  another, so "what happens next" is not asked. `what`: what a phase is called in the question (default "phase").
   *  A microscopic scene's motion: `key` is the scene's key, and its phases are filled in from the scene in the same way.
   *  `within`: where in a phase the picture is stopped, as a share of it (default a half: a graph drawn as it goes is
   *  stopped at its end to show the whole case). `end`: where the last phase ends (default 1), for a motion that rests
   *  after its last phase, so that the last phase is stopped inside it and not in the rest */
  motion?: { key: string; loop: boolean; phases: { at: number; name: string; text: string }[]; ask?: number; unordered?: boolean; what?: string; within?: number; end?: number };
  /** what an item is called in the questions (default "structure"): a topic whose items are kinds of a thing ("type") */
  itemWhat?: string;
}

/** a wall taken away to show the chambers' inner landmarks: the right atrium (with what lies in front of it) and the right ventricle */
const RA_OPEN = ['Pericardium.g', 'Right atrium', 'Superior vena cava', 'Inferior vena cava (thoracic part)', 'Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Arteries of heart.g', 'Cardiac veins.g', 'Sinoatrial (SA) node', 'Sinoatrial nodal artery'];
const RV_OPEN = ['Pericardium.g', 'Right ventricle', 'Pulmonary trunk', 'Pulmonary valve', 'Arteries of heart.g', 'Cardiac veins.g', 'Purkinje fibres', 'Right atrium', 'Right atrium+'];
/** from the right and a little in front: onto the right face of the atrial septum (it faces right and forwards in this heart) */
const SEPTUM_RIGHT: View = [-0.8, 0.1, 0.55];
const ATRIA_OFF = ['Pericardium.g', 'Left atrium', 'Right atrium', 'Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Superior vena cava', 'Arteries of heart.g', 'Left pulmonary artery', 'Right pulmonary artery', 'Left superior pulmonary vein', 'Left inferior pulmonary vein', 'Right superior pulmonary vein', 'Right inferior pulmonary vein', 'Coronary sinus', 'Inferior vena cava (thoracic part)'];
const VALVES: View = [0.15, 1, -0.45];
const HALF_OFF = ['Brain.g@l'];

/** the solid parts of the kidney, taken away to show its collecting system */
const KIDNEY_OFF = ['Kidney', 'Renal cortex', 'Renal columns', 'Renal pyramid', 'Renal papillae', 'Renal sinus'];
export const TOPICS: QuizTopic[] = [
  {
    key: 'heart', label: 'Heart: chambers and valves', view: FRONT,
    scene: ['Heart.g', 'Arteries of heart.g', 'Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Superior vena cava', 'Inferior vena cava (thoracic part)', 'Left pulmonary artery', 'Right pulmonary artery', 'Left superior pulmonary vein', 'Left inferior pulmonary vein', 'Right superior pulmonary vein', 'Right inferior pulmonary vein'],
    items: [
      { label: 'Right atrium', refs: ['Right atrium'], fact: 'Receives oxygen-poor blood returning from the body through the two venae cavae, and from the heart muscle itself through the coronary sinus. The SA node, the pacemaker, sits in its wall.', view: [-0.8, 0.1, 0.7] },
      { label: 'Right ventricle', refs: ['Right ventricle'], fact: 'Pumps oxygen-poor blood through the pulmonary valve to the lungs. Its wall is thin because the pulmonary circuit is low pressure.' },
      { label: 'Left atrium', refs: ['Left atrium'], fact: 'Receives oxygen-rich blood returning from the lungs through the pulmonary veins.', view: [0.3, 0.2, -1] },
      { label: 'Left ventricle', refs: ['Left ventricle'], fact: 'Pumps oxygen-rich blood through the aortic valve to the whole body. It has the thickest wall of the four chambers because it works against systemic pressure.', view: [0.9, 0, 0.5] },
      { label: 'Tricuspid valve', refs: ['Tricuspid valve'], fact: 'The atrioventricular valve on the right side, with three cusps. It shuts when the ventricle contracts, so blood cannot go back into the atrium.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Mitral (bicuspid) valve', refs: ['Mitral valve'], fact: 'The atrioventricular valve on the left side, with two cusps. Its closing, together with its partner on the right, is the first heart sound ("lub").', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Aortic valve', refs: ['Aortic valve'], fact: 'The semilunar valve at the exit of the left ventricle. It shuts when the ventricle relaxes; that closing, with its partner on the right, is the second heart sound ("dub").', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Pulmonary valve', refs: ['Pulmonary valve'], fact: 'The semilunar valve at the exit of the right ventricle, on the way to the lungs.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Aorta', refs: ['Ascending aorta', 'Aortic arch'], fact: 'The largest artery. It carries oxygen-rich blood out of the left ventricle; the coronary arteries are its first branches.' },
      { label: 'Pulmonary trunk', refs: ['Pulmonary trunk'], fact: 'Carries oxygen-poor blood away from the right ventricle towards the lungs. It is an artery because it leaves the heart, whatever the oxygen content of its blood.' },
      { label: 'Superior vena cava', refs: ['Superior vena cava'], fact: 'Returns oxygen-poor blood from the head, arms and upper body to the right atrium.', view: [-0.7, 0.2, 0.7] },
      { label: 'Inferior vena cava', refs: ['Inferior vena cava (thoracic part)'], fact: 'Returns oxygen-poor blood from the abdomen and legs to the right atrium.', view: [-0.5, -0.5, -0.8] },
      { label: 'Pulmonary veins', refs: ['Left superior pulmonary vein', 'Left inferior pulmonary vein', 'Right superior pulmonary vein', 'Right inferior pulmonary vein'], fact: 'Carry oxygen-rich blood from the lungs to the left atrium: in the adult, the only veins whose blood is rich in oxygen.', view: [0.2, 0.25, -1] },
      { label: 'Coronary arteries', refs: ['Left coronary artery', 'Right coronary artery', 'Anterior interventricular artery', 'Circumflex artery of heart'], fact: 'Supply the heart muscle itself. They branch from the root of the aorta; the left coronary artery fills mostly while the heart relaxes (diastole), because the contracting left ventricle squeezes its vessels shut in systole (the right fills more evenly through the beat).' },
      { label: 'Posterior descending (posterior interventricular) artery', refs: ['Posterior interventricular artery (posterior descending artery)'], fact: 'Runs down the groove between the ventricles on the underside of the heart and feeds the back third of the septum and the inferior wall. Whichever artery gives it off makes the heart "dominant": in about 70 to 80 % of people it is the right coronary artery (as in this model), so a blocked right coronary artery causes an inferior heart attack.', view: [0.2, -0.9, -0.4] },
      { label: 'Papillary muscles', refs: ['Papillary muscles.g'], fact: 'Pull on the chordae tendineae when the ventricles contract, so the cusps of the atrioventricular valves are not pushed back into the atria.', hide: [...ATRIA_OFF, 'Left ventricle', 'Right ventricle'], view: [0.2, 0.3, 1], inside: true },
      { label: 'Chordae tendineae', refs: ['Chordae tendineae.g'], fact: 'Thin cords of collagen from the papillary muscles to the cusps of the mitral and tricuspid valves: the "heart strings". They stop the cusps from being turned inside out into the atria when the ventricles contract.', hide: [...ATRIA_OFF, 'Left ventricle', 'Right ventricle'], view: [0.2, 0.3, 1], inside: true },
      { label: 'Interventricular septum', refs: ['Interventricular septum'], fact: 'The muscular wall between the two lower chambers. A hole in it lets blood pass from the left side of the heart to the right.', hide: [...ATRIA_OFF, 'Left ventricle', 'Right ventricle'], view: [0.2, 0.3, 1], inside: true },
      // the pericardium (modelled in-house, see-through: a tap goes through it, so it is asked by its clue only)
      { label: 'Pericardium', refs: ['Pericardium'], fact: 'The double-walled sac round the heart: a tough fibrous layer outside, lined by a serous layer that turns back over the heart as its outer surface (the epicardium). Its sensory nerve is the phrenic (C3 to C5), so its pain can be felt at the top of the shoulder (the trapezius ridge); fluid that gathers in it quickly squeezes the heart (tamponade: low blood pressure, distended neck veins, muffled heart sounds).', inside: true },
      { label: 'Transverse pericardial sinus', refs: ['Transverse pericardial sinus'], fact: 'A passage inside the sac behind the ascending aorta and pulmonary trunk and in front of the superior vena cava and atria. A surgeon passes a finger, tape or clamp through it to get round both great arteries at once.', hide: ['Pericardium'], inside: true },
      { label: 'Oblique pericardial sinus', refs: ['Oblique pericardial sinus'], fact: 'A blind pocket of the cavity round the heart, behind the left atrium, walled in by the reflections round the four pulmonary veins and the inferior vena cava.', hide: ['Pericardium'], view: [0.2, 0.25, -1], inside: true },
      // the chambers' inner landmarks (modelled in-house inside the scanned walls: pipeline/heart/landmarks.py), seen with a wall taken away
      { label: 'Fossa ovalis', refs: ['Fossa ovalis'], fact: 'An oval hollow low on the septal wall of the right atrium: the closed foramen ovale. Before birth, the richer part of the blood from the inferior vena cava crossed here into the left atrium, by-passing the lungs; at birth left atrial pressure rises and presses the flap (septum primum) shut. In about a quarter of adults it never seals: a patent foramen ovale, which can let a venous clot reach the brain.', hide: RA_OPEN, view: SEPTUM_RIGHT, inside: true },
      { label: 'Limbus of the fossa ovalis', refs: ['Limbus of fossa ovalis'], fact: 'The raised rim round the oval hollow on the right side of the wall between the atria (the edge of the septum secundum), distinct above and at the sides, missing below; a patent foramen ovale is a slit under its upper edge.', hide: RA_OPEN, view: SEPTUM_RIGHT, inside: true },
      { label: 'Interatrial septum', refs: ['Interatrial septum'], fact: 'The wall between the two atria. A hole in it (an atrial septal defect, most often at the fossa ovalis) sends blood from left to right and gives a wide, fixed split of the second heart sound.', hide: [...RA_OPEN, 'Fossa ovalis', 'Limbus of fossa ovalis'], view: SEPTUM_RIGHT, inside: true },
      { label: 'Crista terminalis', refs: ['Crista terminalis'], fact: 'A smooth muscular ridge down the inside of the right atrium from the superior to the inferior vena cava: smooth wall (sinus venarum) behind it, comb-like muscle in front. The SA node sits at its upper end.', hide: RA_OPEN, view: [-0.75, 0.15, 0.65], inside: true },
      { label: 'Pectinate muscles', refs: ['Pectinate muscles of right atrium', 'Pectinate muscles of left auricle'], fact: 'Parallel ridges of muscle, like the teeth of a comb, on the inside of the right atrium in front of the crista terminalis and in both auricles; the left atrium has them only in its auricle, where clots form in atrial fibrillation.', hide: RA_OPEN, view: [-0.75, 0.15, 0.65], inside: true },
      { label: 'Opening of the coronary sinus', refs: ['Opening of coronary sinus'], fact: 'Where the heart\'s own venous blood enters the right atrium, between the inferior vena cava and the tricuspid valve; with the tricuspid valve it bounds the triangle of Koch, where the AV node lies.', hide: RA_OPEN, view: [-0.6, -0.35, 0.7], inside: true },
      { label: 'Valve of the inferior vena cava (Eustachian valve)', refs: ['Valve of inferior vena cava (Eustachian valve)'], fact: 'A crescentic fold on the front rim of the inferior vena cava\'s opening. In the fetus it steers oxygen-rich blood from the placenta across the right atrium to the foramen ovale; in the adult it is small or absent.', hide: RA_OPEN, view: [-0.6, -0.35, 0.7], inside: true },
      { label: 'Valve of the coronary sinus (Thebesian valve)', refs: ['Valve of coronary sinus (Thebesian valve)'], fact: 'A thin semicircular fold on the rim of the opening by which the heart\'s own veins drain into the right atrium; rarely large enough to block a catheter passed in for a pacing lead.', hide: RA_OPEN, view: [-0.6, -0.35, 0.7], inside: true },
      { label: 'Moderator band (septomarginal trabecula)', refs: ['Septomarginal trabecula (moderator band)'], fact: 'A muscular band across the right ventricle from the septum to the base of the anterior papillary muscle. It carries the right bundle branch, so that muscle is excited early and tenses its chordae before the ventricle contracts.', hide: RV_OPEN, view: [0.1, 0.2, 1], inside: true },
      { label: 'Crista supraventricularis', refs: ['Crista supraventricularis'], fact: 'A muscular ridge over the roof of the right ventricle between the tricuspid and pulmonary valves: it separates the rough inflow from the smooth outflow (the conus arteriosus or infundibulum), which is narrowed in tetralogy of Fallot.', hide: RV_OPEN, view: [0.1, 0.45, 1], inside: true },
      { label: 'Trabeculae carneae', refs: ['Trabeculae carneae of right ventricle', 'Trabeculae carneae of left ventricle'], fact: 'Ridges and columns of muscle over the inner walls of both ventricles, coarser in the right; the outflow parts below the semilunar valves are smooth.', hide: [...RV_OPEN, 'Left ventricle', 'Interventricular septum'], view: [0.1, 0.2, 1], inside: true },
      { label: 'Membranous part of the interventricular septum', refs: ['Membranous part of interventricular septum'], fact: 'The small, thin, fibrous top of the wall between the ventricles, just under the aortic valve. Most holes between the ventricles are here (perimembranous defects), and the bundle of His runs along its lower edge.', hide: [...RA_OPEN, ...RV_OPEN, 'Tricuspid valve', 'Chordae tendineae.g'], view: [-0.5, 0.2, 0.85], inside: true },
    ],
  },
  {
    key: 'conduction', label: 'Heart: conducting system', view: [-0.35, 0.25, 1],
    scene: ['Conducting system of heart.g', 'Interventricular septum', 'Valvular complex of heart.g', 'Papillary muscles.g', 'Chordae tendineae.g', 'Right atrium', 'Superior vena cava', 'Right coronary artery', 'Sinoatrial nodal artery', 'Atrioventricular nodal artery', 'Posterior interventricular artery (posterior descending artery)'],
    items: [
      { label: 'Sinoatrial (SA) node', refs: ['Sinoatrial (SA) node'], fact: 'The pacemaker: its cells depolarize on their own, 60 to 100 times a minute at rest, and so set the heart rate. The impulse spreads from here through both atria. Sympathetic nerves speed it up; the vagus nerve slows it.', view: [-0.9, 0.3, 0.6] },
      { label: 'Atrioventricular (AV) node', refs: ['Atrioventricular (AV) node'], fact: 'The only electrical way from the atria to the ventricles. It conducts slowly, a delay of about a tenth of a second, so the ventricles finish filling before they contract.', hide: ['Right atrium', 'Superior vena cava'], view: [-0.6, 0.5, -0.6], inside: true },
      { label: 'SA nodal artery', refs: ['Sinoatrial nodal artery'], fact: 'The small artery to the pacemaker. It comes from the right coronary artery in about 60 to 70 % of hearts (mostly the circumflex in the rest), so a blocked right coronary artery can bring on a slow sinus rhythm or sinus arrest.', view: [-0.9, 0.3, 0.6] },
      { label: 'AV nodal artery', refs: ['Atrioventricular nodal artery'], fact: 'The small artery to the node that delays the impulse between atria and ventricles. It comes from the artery crossing the back of the heart, the right coronary artery in about 80 to 90 % of people, which is why an inferior heart attack often causes heart block.', view: [-0.3, -0.6, -0.8], inside: true },
      { label: 'Bundle of His', refs: ['Bundle of His (atrioventricular bundle)'], fact: 'Carries the impulse on from the delay point through the fibrous ring that insulates the upper chambers from the lower ones, into the top of the wall between the ventricles, where it divides in two.', hide: ['Right atrium', 'Superior vena cava'], view: [-0.6, 0.5, -0.6], inside: true },
      { label: 'Bundle branches', refs: ['Left bundle branch', 'Right bundle branch'], fact: 'Two paths, one down each face of the wall between the ventricles, that carry the impulse towards the apex.', view: [-0.5, 0.1, 1] },
      { label: 'Purkinje fibres', refs: ['Purkinje fibres'], fact: 'Large, fast-conducting cells in a net under the inner lining of the ventricles. They deliver the impulse to the working muscle: after the septum, the apex and the free walls from the inside out, so the ventricles squeeze from the bottom upward towards the valves.', view: [0.3, -0.2, 1] },
    ],
  },
  {
    key: 'vessels', label: 'Great vessels', view: FRONT, ghost: ['integumentary'],
    scene: ['Heart.g', 'Aorta.g', 'Ascending aorta', 'Aortic arch', 'Thoracic aorta', 'Abdominal aorta', 'Superior vena cava', 'Inferior vena cava (thoracic part)', 'Inferior vena cava (abdominal part)', 'Pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery', 'Hepatic portal vein', 'Tributaries of hepatic portal vein.g', 'Internal jugular vein', 'Left common carotid artery', 'Right common carotid artery', 'Left renal artery', 'Right renal artery', 'Left renal vein', 'Right renal vein', 'Femoral artery', 'Femoral vein', 'Common iliac artery', 'Common iliac vein', 'Left subclavian artery', 'Right subclavian artery', 'Brachiocephalic trunk'],
    items: [
      { label: 'Abdominal aorta', refs: ['Abdominal aorta'], fact: 'The main artery below the diaphragm. Its branches feed the gut, kidneys and legs; pressure here is high and pulsing.' },
      { label: 'Inferior vena cava', refs: ['Inferior vena cava (abdominal part)', 'Inferior vena cava (thoracic part)'], fact: 'The largest vein. Blood here is at the lowest pressure of the systemic circuit, and is moved along by breathing and by valves and muscle in the limbs below it.' },
      { label: 'Hepatic portal vein', refs: ['Hepatic portal vein'], fact: 'Carries nutrient-rich blood from the capillaries of the gut to the capillaries of the liver: two capillary beds in a row, before the blood returns to the heart.', inside: true },
      { label: 'Common carotid arteries', refs: ['Left common carotid artery', 'Right common carotid artery'], fact: 'Carry blood up the neck to the head and brain. Pressure sensors (baroreceptors) at their fork report blood pressure to the brainstem.' },
      { label: 'Internal jugular veins', refs: ['Internal jugular vein'], fact: 'Drain blood from the brain and face down the neck towards the superior vena cava.' },
      { label: 'Renal arteries', refs: ['Left renal artery', 'Right renal artery'], fact: 'Branch straight off the aorta to the kidneys, which take about a fifth of the cardiac output for filtering.', inside: true },
      { label: 'Pulmonary arteries', refs: ['Left pulmonary artery', 'Right pulmonary artery', 'Pulmonary trunk'], fact: 'Carry oxygen-poor blood to the lungs. They belong to the low-pressure pulmonary circuit.', inside: true },
      { label: 'Femoral artery', refs: ['Femoral artery'], fact: 'The main artery of the thigh, continuing from the external iliac artery; its pulse can be felt at the groin.' },
      { label: 'Subclavian arteries', refs: ['Left subclavian artery', 'Right subclavian artery'], fact: 'Run under the collarbones to supply the arms.' },
    ],
  },
  {
    // the phases of one beat are asked on the model as it beats (bodymotion/heartbeat.ts, the state that stretches each phase alike)
    key: 'heartbeat', label: 'Heartbeat: the cardiac cycle', view: FRONT,
    scene: ['Heart.g', 'Arteries of heart.g', 'Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Superior vena cava', 'Inferior vena cava (thoracic part)', 'Left pulmonary artery', 'Right pulmonary artery', 'Left superior pulmonary vein', 'Left inferior pulmonary vein', 'Right superior pulmonary vein', 'Right inferior pulmonary vein'],
    items: [
      { label: 'Sinoatrial (SA) node', refs: ['Sinoatrial (SA) node'], fact: 'Fires first in every beat and so starts the P wave. How often it fires is the heart rate: sympathetic nerves raise it, the vagus nerve lowers it.', view: [-0.9, 0.3, 0.6] },
      { label: 'Atrioventricular (AV) node', refs: ['Atrioventricular (AV) node'], fact: 'Holds the impulse for about a tenth of a second, most of the PR interval, so that the atria finish contracting before the ventricles start. Sympathetic drive shortens the hold.', hide: ['Right atrium', 'Superior vena cava'], view: [-0.6, 0.5, -0.6], inside: true },
      { label: 'Mitral (bicuspid) valve', refs: ['Mitral valve'], fact: 'Shuts as isovolumetric contraction begins (the louder part of S1), and opens when the pressure in the left ventricle falls below the pressure in the left atrium, which starts rapid filling.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Aortic valve', refs: ['Aortic valve'], fact: 'Opens when left ventricular pressure passes the diastolic blood pressure (about 80 mmHg), starting ejection. Its closing is the first part of S2 (A2, before the pulmonary valve\'s P2) and the notch (incisura) in the arterial pressure trace. Narrowed, it makes a systolic ejection murmur.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Left ventricle', refs: ['Left ventricle'], fact: 'Holds about 120 mL at the end of filling and ejects about 70 mL a beat (an ejection fraction near 58 %), at a peak pressure of about 120 mmHg. Plotted as pressure against volume, one beat is a loop.', view: [0.9, 0, 0.5] },
      { label: 'Left atrium', refs: ['Left atrium'], fact: 'Its pressure shows an a wave when it contracts; it then fills while the valve below it is shut, rising to the v wave, and empties fast when that valve opens (the y descent).', view: [0.3, 0.2, -1] },
    ],
    motion: { key: 'body:heartbeat:walk', loop: true, phases: [] },
  },
  {
    // the right side of the same beat and the neck veins: asked on the "Right heart and JVP" state (bodymotion/heartbeat.ts,
    // whose numbers these facts quote: right ventricle 25/4, pulmonary artery 25/9 with a mean of 15, right atrium a mean of 3)
    key: 'rightheart', label: 'Right heart, pulmonary circuit and the JVP', view: [-0.65, 0.15, 0.75],
    scene: ['Heart.g', 'Pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery', 'Superior vena cava', 'Inferior vena cava (thoracic part)', 'Internal jugular vein', 'Left brachiocephalic vein', 'Right brachiocephalic vein', 'Ascending aorta', 'Aortic arch', 'Left superior pulmonary vein', 'Right superior pulmonary vein'],
    items: [
      { label: 'Right atrium', refs: ['Right atrium'], fact: 'Its pressure is the central venous pressure: a mean of about 3 mmHg, with an a wave of about 6 when it contracts and a v wave of about 5 as it fills against a shut valve. Because no valve guards the great veins of the neck, that pressure is what is read in the neck.', view: [-0.8, 0.1, 0.7] },
      { label: 'Right ventricle', refs: ['Right ventricle'], fact: 'Ejects the same stroke volume as its partner, about 70 mL, at a fifth of the pressure: about 25 mmHg at its peak against 120, with an end-diastolic pressure near 4. Its wall is thin and crescent-shaped for that reason, and it fails first when the lungs\' vessels are diseased (cor pulmonale).' },
      { label: 'Pulmonary trunk', refs: ['Pulmonary trunk'], fact: 'Carries the whole output of the right side. Its pressure is about 25/9 mmHg with a mean near 15; a resting mean above 20 mmHg, measured by catheter, defines pulmonary hypertension.', inside: true },
      { label: 'Pulmonary arteries', refs: ['Left pulmonary artery', 'Right pulmonary artery'], fact: 'The only arteries of the adult that carry oxygen-poor blood, and the only ones that narrow rather than widen when the oxygen around them falls: that response sends blood away from badly ventilated lung, and in a lung that is badly ventilated throughout it raises the pressure the right heart must work against.', inside: true },
      { label: 'Internal jugular vein', refs: ['Internal jugular vein'], fact: 'The vein whose pulsation is read at the neck with the patient at 45 degrees: a wave before the first heart sound, v wave at the end of systole, and a fall with inspiration. A rise with inspiration instead (Kussmaul\'s sign) means the right heart cannot take more filling; giant waves appear in tricuspid regurgitation and complete heart block.', view: [0.6, 0.25, 0.75] },
      { label: 'Tricuspid valve', refs: ['Tricuspid valve'], fact: 'Shutting, it bulges back into the atrium and makes the small c wave; opening, it lets the atrium empty and makes the y descent. Leaking, it sends a giant wave up the neck veins in systole and makes the liver pulsate.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Superior vena cava', refs: ['Superior vena cava'], fact: 'Brings blood from head, neck and arms at a pressure of a few mmHg, and carries the atrial pressure waves back up towards the neck. Blocked by a tumour, the face and arms swell and the neck veins fill without pulsating.', inside: true },
      { label: 'Pulmonary veins', refs: ['Left superior pulmonary vein', 'Right superior pulmonary vein'], fact: 'Where the pressure downstream of the lungs is read from: the difference between the mean pressure before the lungs and the mean here, divided by the cardiac output, is the resistance of the pulmonary circuit, about a twelfth of the systemic one.', view: [0.2, 0.25, -1], inside: true },
    ],
    motion: { key: 'body:heartbeat:right', loop: true, phases: [] },
  },
  {
    // preload, afterload and contractility: asked on the five loops one after another (bodymotion/heartbeat.ts, the hidden
    // "Five loops" state), whose numbers these facts quote: rest 120/50 mL and 120/80 mmHg, preload 150 mL filled (end-diastolic
    // pressure 16.8 mmHg), afterload 150/100 (end-systolic 128 mmHg and 62 mL), ESPVR 2.2 mmHg/mL at rest and 5.0 in exercise
    key: 'pvloop', label: 'Preload, afterload and contractility: the PV loop', view: FRONT,
    scene: ['Heart.g', 'Arteries of heart.g', 'Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Superior vena cava', 'Inferior vena cava (thoracic part)', 'Left pulmonary artery', 'Right pulmonary artery', 'Left superior pulmonary vein', 'Left inferior pulmonary vein', 'Right superior pulmonary vein', 'Right inferior pulmonary vein'],
    items: [
      { label: 'Left ventricle', refs: ['Left ventricle'], fact: 'Stretched further before it contracts, it contracts harder (Frank–Starling): filled to 150 mL instead of 120, with the pressure it ejects against and its contractility held, it still empties to 50 mL, so it ejects 100 mL instead of 70 and its ejection fraction rises from 58 to 67 %.', view: [0.9, 0, 0.5] },
      { label: 'Aortic valve', refs: ['Aortic valve'], fact: 'Opens only once the pressure below it passes the diastolic pressure above it. Raise that pressure to 150/100 mmHg, with filling and contractility held, and the corner of the loop where it shuts slides up the same end-systolic line, to about 128 mmHg and 62 mL left behind: a stroke volume of 58 mL and an ejection fraction of 48 %.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Ascending aorta', refs: ['Ascending aorta'], fact: 'The pressure in it is the afterload the ventricle pushes against. Held high for years (hypertension), the wall stress, which grows with the chamber\'s radius and falls with its wall thickness (Laplace), is brought back down by concentric hypertrophy.', inside: true },
      { label: 'Mitral valve', refs: ['Mitral valve'], fact: 'While it is open the relaxed ventricle fills along its end-diastolic pressure–volume line; the steeper that line, the stiffer (less compliant) the chamber. Filled 30 mL further, the pressure at the end of filling climbs that line from 10 to about 17 mmHg.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Left atrium', refs: ['Left atrium'], fact: 'Its pressure, read through a catheter wedged in a branch of the pulmonary artery, follows the ventricle\'s filling pressure: it rises when the ventricle is filled further, and is high in heart failure with a reduced ejection fraction (30 % in the example: 200 mL filled, 140 left), backing fluid up into the lungs.', view: [0.3, 0.2, -1] },
      { label: 'Sympathetic trunk', refs: ['Sympathetic trunk'], fact: 'Noradrenaline from its fibres on β₁ receptors of the ventricular muscle raises contractility: the end-systolic pressure–volume line steepens (from 2.2 to about 5 mmHg/mL), so at the same filling and pressure the ventricle empties further and the stroke volume rises; the loop widens to the left.', view: BACK, inside: true },
    ],
    motion: { key: 'body:heartbeat:pvtour', loop: true, phases: [], ask: 4, unordered: true, what: 'condition' },
  },
  {
    // the splitting of S2: asked on the four patterns one after another (bodymotion/heartbeat.ts, the hidden "Four splits"
    // state; the patterns are Merck's, Cardiac Auscultation)
    key: 'splitting', label: 'Heart sounds: the splitting of S2', view: FRONT,
    scene: ['Heart.g', 'Arteries of heart.g', 'Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Superior vena cava', 'Inferior vena cava (thoracic part)', 'Left pulmonary artery', 'Right pulmonary artery', 'Left superior pulmonary vein', 'Left inferior pulmonary vein', 'Right superior pulmonary vein', 'Right inferior pulmonary vein'],
    items: [
      { label: 'Aortic valve', refs: ['Aortic valve'], fact: 'Closes first at the second heart sound and is the louder part of it, because the pressure it shuts against is the higher. When the left ventricle is late (block of the left branch of the conduction system, severe narrowing of this valve) it closes after its partner, and the split goes the wrong way with breathing.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Pulmonary valve', refs: ['Pulmonary valve'], fact: 'Closes second, as P2. Breathing in lowers the pressure in the chest, draws more blood into the right ventricle and delays its closing, so the second sound is heard as two on inspiration and as one on expiration.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Right bundle branch', refs: ['Right bundle branch'], fact: 'Blocked, it delays the right ventricle on every beat: the second sound is split even breathing out, and wider breathing in. The split is wide but still varies with breathing.', view: [-0.5, 0.1, 1], inside: true },
      { label: 'Left bundle branch', refs: ['Left bundle branch'], fact: 'Blocked, it makes the left ventricle late, so its outflow valve shuts after the pulmonary one: the second sound is split breathing out and single breathing in, a paradoxical split.', view: [0.5, 0.1, 1], inside: true },
      { label: 'Right atrium', refs: ['Right atrium'], fact: 'Through a secundum defect in the wall it shares with its partner, blood crosses into it from the left, and the right ventricle carries a large volume whatever the breath: the second sound is widely split and the split does not change with breathing.', view: [-0.8, 0.1, 0.7] },
      { label: 'Mitral valve', refs: ['Mitral valve'], fact: 'Closes at the start of ventricular systole and makes the louder part of the first heart sound; the second sound, not this one, is the sound whose split is listened for.', hide: ATRIA_OFF, view: VALVES, inside: true },
    ],
    motion: { key: 'body:heartbeat:splittour', loop: true, phases: [], ask: 4, unordered: true, what: 'pattern' },
  },
  {
    // murmurs: asked on the five drawn beats one after another (bodymotion/heartbeat.ts, the hidden "Five beats to listen
    // to" state); the bedside manoeuvres are Merck's (Cardiac Auscultation; Hypertrophic Cardiomyopathy)
    key: 'murmurs', label: 'Heart murmurs and the bedside manoeuvres', view: FRONT,
    scene: ['Heart.g', 'Arteries of heart.g', 'Ascending aorta', 'Aortic arch', 'Pulmonary trunk', 'Superior vena cava', 'Inferior vena cava (thoracic part)', 'Left pulmonary artery', 'Right pulmonary artery', 'Left superior pulmonary vein', 'Left inferior pulmonary vein', 'Right superior pulmonary vein', 'Right inferior pulmonary vein'],
    items: [
      { label: 'Aortic valve', refs: ['Aortic valve'], fact: 'Narrowed, it makes a harsh midsystolic crescendo–decrescendo murmur that starts just after S1 and spreads to the neck, with a soft second sound; squatting makes it louder, straining (Valsalva) and handgrip softer. Leaking, it makes an early diastolic decrescendo murmur right after S2, with a wide pulse pressure.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Mitral valve', refs: ['Mitral valve'], fact: 'Leaking, it makes a holosystolic murmur at the apex that spreads to the axilla; narrowed, an opening snap after S2 and a low mid-diastolic rumble, with a loud S1. Handgrip makes both louder.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Tricuspid valve', refs: ['Tricuspid valve'], fact: 'Leaking, it makes a holosystolic murmur at the lower left sternal border that grows louder on breathing in, when more blood returns to the right heart, and giant v waves in the neck veins.', hide: ATRIA_OFF, view: VALVES, inside: true },
      { label: 'Interventricular septum', refs: ['Interventricular septum'], fact: 'Thickened at its base (the commonest pattern of hypertrophic cardiomyopathy), it narrows the outflow of the left ventricle in systole: a late-peaking systolic murmur that, unlike that of a narrowed outflow valve, grows louder on straining (Valsalva) or squat-to-stand, which fill the heart less, and softer on squatting or handgrip.', hide: ['Right ventricle', 'Right atrium', 'Pulmonary trunk'], view: [-0.6, 0.1, 0.8], inside: true },
      { label: 'Left atrium', refs: ['Left atrium'], fact: 'Behind a leaking valve its pressure rises to a tall v wave in systole (35 mmHg in the drawn example); behind a narrowed one it stays high through diastole and forces blood across with a low rumble, swelling just before S1 as it contracts (lost in atrial fibrillation).', view: [0.3, 0.2, -1] },
      { label: 'Chordae tendineae (mitral)', refs: ['Chordae tendineae of mitral valve'], fact: 'Tether the leaflets so that they do not turn back into the atrium in systole. Where the leaflets are myxomatous and bulge back (prolapse), a mid-systolic click is heard, which moves towards S1 when the ventricle fills less (standing, Valsalva); torn, the leaflet flails and leaks.', hide: ATRIA_OFF, view: VALVES, inside: true },
    ],
    motion: { key: 'body:heartbeat:murmurtour', loop: true, phases: [], ask: 4, unordered: true, what: 'murmur' },
  },
  {
    // "which type is this?": the four kinds of hypersensitivity, asked on the Hypersensitivity scene (micro/hypersensitivity.ts,
    // whose facts these quote: OpenStax A&P 2e 21 and Microbiology 19; Merck for the transfusion reaction's onset), and on its steps
    key: 'hypersensitivity', label: 'Hypersensitivity: which type is this?', view: [0.15, 0.2, 1], itemWhat: 'type',
    scene: ['µ:hypersensitivity'],
    items: [
      { label: 'Type I: immediate (IgE, mast cells)', refs: ['µ:hypersensitivity:Mast cell', 'µ:hypersensitivity:IgE on its Fc receptors'], fact: 'A bee sting or a peanut, met before: within minutes hives, wheeze and a falling blood pressure (anaphylaxis, treated with adrenaline). Antibody made at the first meeting waits on tissue cells, and the returning allergen cross-links it so that they release histamine from their granules. Hay fever and allergic asthma work the same way.' },
      { label: 'Type II: antibody against a cell', refs: ['µ:hypersensitivity:IgG and IgM on the cell surface', 'µ:hypersensitivity:Red cell carrying a foreign antigen'], fact: 'Blood of the wrong ABO group: fever, chills and red urine, usually within the first hour, as antibody binds the donor red cells and complement bursts them. Haemolytic disease of the newborn is the same, and so, with antibody against a receptor, are Graves disease and myasthenia gravis.' },
      { label: 'Type III: immune complexes', refs: ['µ:hypersensitivity:Immune complexes (antigen and antibody)', 'µ:hypersensitivity:Small vessel wall'], fact: 'A week or two after foreign serum or some drugs: fever, rash and aching joints (serum sickness); or a kidney inflamed after a streptococcal throat. Antigen and antibody form small clumps in the blood that lodge in vessel walls and glomeruli and draw in complement and neutrophils.' },
      { label: 'Type IV: delayed (T cells)', refs: ['µ:hypersensitivity:Memory T helper 1 cell', 'µ:hypersensitivity:Activated macrophage'], fact: 'A tuberculin skin test read one to three days later as a hard red bump, or the rash of poison ivy or a nickel buckle: no antibody at all, but memory T cells that release cytokines and call in macrophages. Granulomas are made this way.' },
    ],
    motion: { key: 'hypersensitivity', loop: false, phases: [], ask: 3, what: 'step', unordered: true },
  },
  {
    // "which disorder is this?": the adrenal cortex too active or failing, told by its discriminators (ACTH, renin, potassium,
    // pigmentation), asked on the Adrenal scene (micro/adrenal.ts, whose numbers and sources these quote: Merck, Addison
    // Disease, Primary Aldosteronism, Cushing Syndrome; StatPearls) and on its steps
    key: 'adrenaldisorders', label: 'Adrenal disorders: which one is this?', view: [0.15, 0.3, 1], itemWhat: 'disorder',
    scene: ['µ:adrenal'],
    items: [
      { label: "Cushing's syndrome", refs: ['µ:adrenal:Zona fasciculata'], fact: 'A round face, fat over the trunk and the back of the neck, purple stretch marks, high blood glucose and blood pressure: too much of the middle zone\'s hormone, most often from steroid drugs. A night-time dose of dexamethasone fails to lower the morning level; then ACTH high points to the pituitary (about 70 % of the rest) or a tumour elsewhere, ACTH low to the gland itself.' },
      { label: "Addison's disease (primary insufficiency)", refs: ['µ:adrenal:Zona glomerulosa', 'µ:adrenal:Zona fasciculata', 'µ:adrenal:Zona reticularis'], fact: 'Tired, thin, low blood pressure, low sodium and HIGH potassium, and the skin darkening in creases, gums and scars: all three zones of the cortex destroyed, about 90 % autoimmune in Europe and North America. ACTH is very high, and the POMC it is cut from also gives the melanocyte-stimulating hormones; cosyntropin fails to raise cortisol.' },
      { label: 'Secondary adrenal insufficiency', refs: ['µ:adrenal:Sinusoids'], fact: 'Weak, with low blood pressure and low glucose after stopping long-term prednisone, or with a pituitary tumour: ACTH is LOW, so there is no darkening of the skin, and the outer zone, run by renin and angiotensin II rather than ACTH, still makes its salt hormone, so potassium stays near normal.' },
      { label: "Primary aldosteronism (Conn's)", refs: ['µ:adrenal:Zona glomerulosa'], fact: 'High blood pressure in a young adult with LOW potassium (cramps, weakness), a metabolic alkalosis and a normal or slightly high sodium; renin is suppressed and the aldosterone to renin ratio is high (above about 20). An adenoma on one side, or hyperplasia of both; spironolactone or eplerenone block it.' },
    ],
    motion: { key: 'adrenal', loop: false, phases: [], ask: 3, what: 'step', unordered: true },
  },
  {
    // the anal canal and its pectinate line, asked on its scene (micro/analcanal.ts, whose facts these quote: OpenStax A&P 2e
    // 23.5; Wikipedia, Pectinate line, last resort)
    key: 'analcanal', label: 'Anal canal: above and below the pectinate line', view: [0.2, 0.05, 1],
    scene: ['µ:analcanal'],
    items: [
      { label: 'Pectinate line', refs: ['µ:analcanal:Anal columns and valves (pectinate line)'], fact: 'The wavy ring halfway down the canal where gut (endoderm) met skin (ectoderm): the lining, veins, lymph and nerve supply all change across it.' },
      { label: 'Internal haemorrhoids', refs: ['µ:analcanal:Internal venous plexus (internal haemorrhoids)'], fact: 'Swollen venous cushions under the columnar lining of the upper canal: they bleed bright red but are painless, because that lining has only visceral nerves.' },
      { label: 'External haemorrhoids', refs: ['µ:analcanal:External venous plexus (external haemorrhoids)'], fact: 'Swollen veins under the squamous lining and skin of the lower canal: clotted, a tense, bluish and very painful lump, because the area has somatic nerves from the pudendal nerve.' },
      { label: 'Superior rectal vein (portal)', refs: ['µ:analcanal:Superior rectal vein (to the portal system)'], fact: 'Drains the upper canal through the inferior mesenteric vein to the liver; where it meets the systemic veins below is a portosystemic anastomosis that dilates in portal hypertension into rectal varices, which are not haemorrhoids.' },
      { label: 'Inferior rectal vein (systemic)', refs: ['µ:analcanal:Inferior rectal vein (to the systemic veins)'], fact: 'Drains the lower canal through the internal pudendal and internal iliac veins to the vena cava, bypassing the liver.' },
      { label: 'Lymph: internal iliac above, superficial inguinal below', refs: ['µ:analcanal:Lymph vessels (internal iliac above, superficial inguinal below)'], fact: 'Why a cancer of the lower canal may first show as a lump in the groin, while one of the upper canal spreads deep into the pelvis.' },
      { label: 'Stratified squamous lining (below the line)', refs: ['µ:analcanal:Non-keratinised squamous lining (below the line)'], fact: 'Many layers of flat cells with no horny layer, from the ectoderm; a tear in it (a fissure) is sharply painful, and its cancer, often from HPV, is of the same flat-cell kind as the cervix\'s.' },
      { label: 'Puborectalis and the anorectal angle', refs: ['µ:analcanal:Puborectalis (sling, drawn)'], fact: 'A sling of the levator ani from the pubic bones round behind the top of the canal: it holds the rectum at an angle to the canal (on average about 92–114° at rest), sharper when squeezed, opened in defecation; with the two sphincters, the third part of continence.' },
      { label: 'Columnar lining (above the line)', refs: ['µ:analcanal:Columnar lining (above the pectinate line)'], fact: 'One row of tall cells with mucus-filled crypts, as in the colon, from the hindgut\'s endoderm; a cancer of it is an adenocarcinoma, as in the colon, though most cancers of the anal canal are squamous and start near the line.' },
    ],
  },
  {
    // the vaginal and cervical lining, its flora and HPV, asked on its scene (micro/vagina.ts, whose facts these quote:
    // OpenStax A&P 2e 27.2; Spear et al. 2014 for glycogen cut by host amylase; CDC STI Treatment Guidelines 2021, Bacterial
    // Vaginosis (Amsel criteria, three of four; metronidazole); Yeo-Teh, Ito and Jha 2018, Int J Mol Sci 19:1706, PMC6032416
    // (E6 with E6AP degrades p53; E7 binds Rb and frees E2F; HPV 16 and 18 the commonest in invasive cervical cancer))
    key: 'vaginacervix', label: 'Vagina and cervix: lining, flora and HPV', view: [0.15, 0.3, 1], sex: 'f',
    scene: ['µ:vagina'],
    items: [
      { label: 'Non-keratinised stratified squamous epithelium', refs: ['µ:vagina:Intermediate and superficial cells'], fact: 'Many layers of flat cells that keep their nuclei to the surface and have no horny layer: a wet lining that resists friction, like the lining of the cheeks and the oesophagus. It has no glands; it is moistened by fluid seeping from the vessels beneath and by cervical mucus.' },
      { label: 'Glycogen (under oestrogen)', refs: ['µ:vagina:Glycogen'], fact: 'Stored in the upper cells when oestrogen is high, so they stain dark brown with iodine (the Schiller test: an unstained patch is suspect). Shed into the fluid, it is cut into sugars by the host\'s amylase and fermented by the resident bacteria; low before puberty and after the menopause.' },
      { label: 'Lactobacilli (acid pH)', refs: ['µ:vagina:Lactobacilli'], fact: 'Gram-positive rods that ferment sugars to lactic acid, holding the pH at about 3.8 to 4.5 and keeping other microbes out. Antibiotics or a rising pH lose them.' },
      { label: 'Bacterial vaginosis (clue cells)', refs: ['µ:vagina:Shed superficial cells'], fact: 'The protective rods replaced by anaerobes such as Gardnerella: a thin grey discharge, a pH above 4.5, a fishy odour with KOH (whiff test) and shed squamous cells studded with bacteria; three of these four (Amsel) make the diagnosis. Treated with metronidazole (500 mg twice a day for 7 days); partners are not routinely treated.' },
      { label: 'Transformation zone', refs: ['µ:vagina:Squamous metaplasia (transformation zone)'], fact: 'The band on the cervix between the original and the new squamocolumnar junction, where glandular lining turned out by puberty or pregnancy meets the acid of the vagina and is replaced by flat cells (squamous metaplasia). Its young, dividing cells are where HPV gets in and where most cervical cancers start: the place a smear must sample.' },
      { label: 'Koilocyte (HPV)', refs: ['µ:vagina:Koilocyte (HPV-infected cell)'], fact: 'A cell with a clear halo round a dark, wrinkled nucleus: the mark of infection by the virus that causes most cervical cancer (types 16 and 18 in about 70 %). Its E6 protein, with the cell\'s E6AP, has p53 destroyed; its E7 binds Rb and frees E2F, so the cell keeps dividing without the brake or the apoptosis that would stop it. Vaccination against the high-risk types (16 and 18 among them) prevents most such infections.' },
      { label: 'Endocervical columnar epithelium', refs: ['µ:vagina:Columnar epithelium of the endocervix'], fact: 'One row of tall mucus-secreting cells lining the canal of the cervix in clefts: thin, stretchy mucus under oestrogen at ovulation lets sperm through, thick mucus under progesterone (and the progestin pill) keeps them out.' },
    ],
  },
  {
    // the serous membranes, asked on their scene (micro/serosa.ts, whose facts these quote: OpenStax A&P 2e 4.1, 19.1, 22.2, 23.1;
    // Merck, Pleural Effusion (Light's criteria) and Mesothelioma; Wang et al. 2022, PMC9599397)
    key: 'serosa', label: 'Serous membranes: pleura, pericardium, peritoneum', view: [0.15, 0.1, 1],
    scene: ['µ:serosa'],
    items: [
      { label: 'Parietal layer', refs: ['µ:serosa:Parietal mesothelium'], fact: 'A single sheet of flat mesothelial cells on the body wall (ribs and diaphragm, the fibrous sac round the heart, the abdominal wall), facing a closed cavity.' },
      { label: 'Visceral layer', refs: ['µ:serosa:Visceral mesothelium'], fact: 'The same flat cells on the organ itself; round the heart it is the epicardium, on the gut the serosa. It is continuous with the lining of the wall, folded back at the root.' },
      { label: 'Serous fluid', refs: ['µ:serosa:Serous fluid'], fact: 'A film about 15 µm thick (10 to 20 mL in each pleural space), low in protein: the layers glide on it, and in the chest its surface tension holds the lung to the wall.' },
      { label: 'Stomata and lymphatics', refs: ['µ:serosa:Lymphatics and stoma'], fact: 'Gaps between the lining cells of the wall layer open into lymph channels, which drain the fluid, protein and cells; when they are blocked fluid builds up.' },
      { label: 'Transudate', refs: ['µ:serosa:Pleural effusion'], fact: 'Clear fluid, low in protein and LDH, pushed through healthy membranes by a high capillary pressure or a low plasma protein: heart failure most often, then cirrhosis and the nephrotic syndrome.' },
      { label: "Exudate (Light's criteria)", refs: ['µ:serosa:White cells and fibrin (exudate)'], fact: 'Cloudy fluid from leaky, inflamed capillaries (pneumonia, tuberculosis, cancer): fluid:serum protein at least 0.5, or fluid:serum LDH at least 0.6, or fluid LDH at least two thirds of the upper limit of normal.' },
      { label: 'Adhesions', refs: ['µ:serosa:Fibrous adhesions'], fact: 'Where the lining is injured, fibrin glues the two layers and is turned into collagen bands; the layers no longer slide. Made on purpose with talc to stop an effusion coming back.' },
      { label: 'Mesothelioma', refs: ['µ:serosa:Malignant mesothelioma'], fact: 'A cancer of the lining cells, almost always 30 to 50 years after asbestos exposure, up to 90 % in the pleura; it does not depend on smoking.' },
    ],
    motion: { key: 'serosa', loop: true, phases: [], ask: 3, what: 'step' },
  },
  {
    // a heart valve cusp and its diseases, asked on its scene (micro/valve.ts, whose facts these quote: Waqanivavalagi 2026,
    // PMC13730599; Opris et al. 2024, PMC11355775; Merck, Aortic Stenosis, Mitral Valve Prolapse, Rheumatic Fever, Mitral Stenosis)
    key: 'valvecusp', label: 'Heart valve cusp: its layers and their diseases', view: [0.3, 0.25, 1],
    scene: ['µ:valve'],
    items: [
      { label: 'Fibrosa', refs: ['µ:valve:Fibrosa'], fact: 'The strong layer: collagen bundles running round the valve, on the side that takes the back-pressure when it is shut (the arterial side of a semilunar valve, the ventricular side of the mitral and tricuspid).' },
      { label: 'Spongiosa', refs: ['µ:valve:Spongiosa'], fact: 'The soft middle layer of proteoglycans, which cushions and lets the outer layers slide; it swells with mucoid material in a floppy, prolapsing valve.' },
      { label: 'Ventricularis (atrialis in the AV valves)', refs: ['µ:valve:Ventricularis'], fact: 'The elastic layer on the inflow side: its radial elastic fibres stretch when the shut valve is loaded and recoil when it opens.' },
      { label: 'Valvular interstitial cells', refs: ['µ:valve:Valvular interstitial cells'], fact: 'Fibroblast-like cells that keep up the matrix over about 3 billion beats; activated they remodel it, and turned osteoblast-like they lay down calcium.' },
      { label: 'No blood vessels', refs: ['µ:valve:Endothelium (ventricular face)', 'µ:valve:Endothelium (aortic face)'], fact: 'A normal cusp is thin and fed by diffusion from what flows past both faces, under a lining of endothelium continuous with the endocardium.' },
      { label: 'Calcific aortic stenosis', refs: ['µ:valve:Calcific nodules (aortic stenosis)'], fact: 'Calcium nodules in the fibrosa from the arterial side, with age (sclerosis in 25 to 45 % over 65) or on a bicuspid valve (the commonest cause under 70): angina, syncope and breathlessness, a crescendo-decrescendo murmur.' },
      { label: 'Rheumatic heart disease', refs: ['µ:valve:Rheumatic thickening'], fact: 'After untreated group A streptococcal pharyngitis: thickened, scarred cusps fused at the commissures, above all the mitral (mitral stenosis, an opening snap).' },
      { label: 'Myxomatous degeneration (prolapse)', refs: ['µ:valve:Spongiosa'], fact: 'Mucoid material floods the middle layer and the collagen layer thins: a floppy mitral leaflet that balloons into the atrium in systole, with a mid-systolic click (about 2.4 % of people).' },
    ],
    motion: { key: 'valve', loop: true, phases: [], ask: 3, what: 'step' },
  },
  {
    // the salivary glands, asked on their scene (micro/salivary.ts, whose facts these quote: OpenStax A&P 2e 4.2, 23.3; Porcheri
    // and Mitsiadis 2019, PMC6769486; Abd El-Aziz et al. 2026, PMC12939591)
    key: 'salivary', label: 'Salivary glands: acini, ducts and saliva', view: [0.1, 0.1, 1],
    scene: ['µ:salivary'],
    items: [
      { label: 'Serous acini (the parotid)', refs: ['µ:salivary:Serous acinar cells'], fact: 'Wedge-shaped cells round a tiny lumen, with apical zymogen granules: a watery, enzyme-rich secretion (salivary amylase). The parotid and the lacrimal gland are built of them.' },
      { label: 'Mucous acini (the sublingual)', refs: ['µ:salivary:Mucous acinar cells'], fact: 'Pale, foamy cells with flattened basal nuclei that make mucin: the thick, slippery part of saliva. The sublingual gland is mostly made of them, the submandibular mixed.' },
      { label: 'Serous demilunes', refs: ['µ:salivary:Serous demilunes'], fact: 'A crescent of enzyme-making cells capping a mucin-making cluster in the mixed glands; they make much of the lysozyme.' },
      { label: 'Myoepithelial cells', refs: ['µ:salivary:Myoepithelial cells'], fact: 'Contractile epithelial cells inside the basement membrane, wrapping the acini and intercalated ducts: they squeeze the secretion out.' },
      { label: 'Striated duct: saliva made hypotonic', refs: ['µ:salivary:Striated duct'], fact: 'Columnar cells with basal folds full of mitochondria take back Na+ and Cl− and secrete K+ and HCO3−, but let little water through: the fluid leaves more dilute than plasma.' },
      { label: 'Zymogen granules (amylase)', refs: ['µ:salivary:Zymogen granules'], fact: 'Stored enzyme at the apex of serous cells, released by exocytosis, most strongly through beta-adrenergic cyclic AMP; amylase begins starch digestion in the mouth.' },
      { label: 'Parasympathetic and sympathetic control', refs: ['µ:salivary:Autonomic nerve fibres'], fact: 'One division (VII and IX; acetylcholine on M3) gives a copious watery flow; the other (noradrenaline) a scant, protein- and mucin-rich one: the dry mouth of fear.' },
    ],
    motion: { key: 'salivary', loop: true, phases: [], ask: 3, what: 'step' },
  },
  {
    // the ependyma and choroid plexus, asked on their scene (micro/ependyma.ts, whose facts these quote: OpenStax A&P 2e 12.2,
    // 13.3; Wikipedia, Choroid plexus, Cerebrospinal fluid, Ependyma, last resort)
    key: 'ependyma', label: 'Ependyma, choroid plexus and CSF', view: [0.15, 0.05, 1],
    scene: ['µ:ependyma'],
    items: [
      { label: 'Ependymal cells', refs: ['µ:ependyma:Ependymal cells'], fact: 'A single layer of ciliated glial cells lining the ventricles and the central canal; not sealed by tight junctions, so CSF and the brain\'s interstitial fluid mix across them.' },
      { label: 'Motile cilia', refs: ['µ:ependyma:Cilia'], fact: 'Beating hairs on the ependymal cells that help move the CSF along the ventricles.' },
      { label: 'Choroid plexus epithelium', refs: ['µ:ependyma:Choroid plexus epithelium'], fact: 'Cuboidal cells over the villi that secrete CSF: Na+ (by the Na+/K+-ATPase), Cl− and HCO3− into the ventricle, water following: most of the about 500 mL of CSF made a day.' },
      { label: 'Blood–CSF barrier (tight junctions)', refs: ['µ:ependyma:Tight junctions (blood–CSF barrier)'], fact: 'Seals between the choroid epithelial cells on the ventricle side: here the seal is in the epithelium, not in the wall of the vessel as it is in the brain itself.' },
      { label: 'Fenestrated capillaries', refs: ['µ:ependyma:Fenestrated capillaries'], fact: 'The small vessels of the choroid plexus have pores, so plasma leaks freely into the stroma before the epithelium makes CSF from it.' },
      { label: 'Carbonic anhydrase (acetazolamide)', refs: ['µ:ependyma:Choroid plexus epithelium'], fact: 'The enzyme in the choroid epithelium that makes bicarbonate for CSF; blocking it with acetazolamide cuts CSF production.' },
    ],
    motion: { key: 'ependyma', loop: true, phases: [], ask: 3, what: 'step' },
  },
  {
    // Peyer's patch and secretory IgA, asked on its scene (micro/peyer.ts, whose facts these quote: OpenStax A&P 2e 21.5;
    // Wikipedia, Peyer's patch, Gut-associated lymphoid tissue, Immunoglobulin A, Polymeric immunoglobulin receptor) and its steps
    key: 'peyer', label: 'Mucosal immunity: Peyer\'s patch and IgA', view: [0.15, 0.45, 1],
    scene: ['µ:peyer'],
    items: [
      { label: 'M cell (microfold cell)', refs: ['µ:peyer:M cell (microfold cell)'], fact: 'Has folds instead of a brush border and no thick sugar coat, and carries particles and microbes from the gut lumen across itself to the immune cells in a pocket beneath: the way antigen enters a patch, which has no incoming lymph vessels.' },
      { label: 'Dendritic cells of the dome', refs: ['µ:peyer:Dendritic cells of the dome'], fact: 'Take the antigen delivered from the lumen and present it to T helper cells; their retinoic acid and IL-6 push B cells towards the antibody class of the mucosae and give them molecules that bring them home to the gut.' },
      { label: 'Germinal centre (switch to IgA)', refs: ['µ:peyer:Germinal centre (switch to IgA)'], fact: 'Where B cells activated by antigen from the lumen multiply and change their antibody class from IgM to the one secreted onto linings, under TGF-β.' },
      { label: 'Efferent lymph vessel', refs: ['µ:peyer:Efferent lymph vessel (to the mesenteric nodes)'], fact: 'The way the newly switched B cells leave the patch: through the mesenteric nodes, the thoracic duct and the blood, back to the lamina propria all along the gut.' },
      { label: 'IgA plasma cells', refs: ['µ:peyer:IgA plasma cells (lamina propria)'], fact: 'Antibody factories under the gut lining, more of them than in the spleen, lymph nodes and bone marrow together, each secreting antibody pairs held by a J chain into the tissue below the epithelium.' },
      { label: 'Polymeric Ig receptor (pIgR)', refs: ['µ:peyer:Polymeric Ig receptor (pIgR)'], fact: 'Made by the absorptive cells, on their basolateral face: it binds antibody pairs by their J chain and carries them across the cell in vesicles (transcytosis); at the top it is cut, and a piece of it stays on the antibody.' },
      { label: 'Secretory IgA', refs: ['µ:peyer:Secretory IgA (with secretory component)'], fact: 'Three to five grams a day reach the gut lumen; it coats bacteria and toxins in the mucus and keeps them off the lining without inflammation (immune exclusion), shielded from digestion by the piece of receptor it keeps. It is also in tears, saliva and breast milk.' },
    ],
    motion: { key: 'peyer', loop: false, phases: [] },
  },
  {
    // sickle cell disease and anaemia, asked on the Blood scene (micro/blood.ts, whose numbers these facts quote: MCV 87 fL
    // computed, microcytic below 80 and macrocytic above 100 fL, anaemia below 13 / 12 g/dL)
    key: 'redcells', label: 'Red cells: sickle cell disease and anaemia', view: [0.3, 0.3, 1],
    scene: ['µ:blood'],
    items: [
      { label: 'Sickled red cell (HbS)', refs: ['µ:blood:Sickled red cell (HbS)'], fact: 'Valine in place of glutamic acid at position 6 of β-globin (Glu6Val), from one changed base, makes this cell\'s haemoglobin. Stiff and bent, it sticks in small vessels (vaso-occlusion, the painful crises) and is destroyed early (a haemolytic anaemia).' },
      { label: 'HbS polymer fibres', refs: ['µ:blood:HbS polymer fibres'], fact: 'Long rods that the altered haemoglobin builds only once it has given up its oxygen, so low oxygen favours them. Fetal haemoglobin does not join them: hydroxyurea helps by raising it.' },
      { label: 'Iron-deficient red cell', refs: ['µ:blood:Iron-deficient red cell'], fact: 'Small (a mean cell volume below 80 fL: microcytic) and pale (hypochromic): the commonest cause of anaemia. Thalassaemia gives small cells too; lack of B12 or folate gives large ones, above 100 fL.' },
      { label: 'Red blood cells', refs: ['µ:blood:Red blood cells'], fact: 'Normal-sized discs: their mean volume, 87 fL, is worked out from the haematocrit (0.47) over the count (5.4 million per µL), between the 80 and 100 fL that divide small from large. Less than 13 g/dL of their haemoglobin in a man, or 12 in a woman, is anaemia.' },
      { label: 'Red cells in a capillary', refs: ['µ:blood:Red cells in a capillary'], fact: 'Here they pass in single file, folded, with no room to spare, and here they give up their oxygen: a stiffened, oxygen-poor cell can stick here or in the small venules just beyond, where blockage usually begins.' },
    ],
  },
  {
    // the phases of a quiet breath are asked on the model as it breathes (bodymotion/breathing.ts)
    key: 'breathing', label: 'Breathing: the chest wall and a quiet breath', view: FRONT,
    scene: ['Lungs.g', 'Trachea', 'Ribs.g', 'Sternum.g', 'Costal cartilages.g', 'Thoracic vertebrae.g', 'Diaphragm'], ghost: ['integumentary'],
    items: [
      { label: 'Diaphragm', refs: ['Diaphragm'], fact: 'The main muscle of inspiration, supplied by the phrenic nerve (C3 to C5). When it contracts its dome flattens and comes down, about 2 cm in a quiet breath, and the chest grows downwards.', view: [0, -0.5, 1] },
      { label: 'External intercostal muscles', refs: ['External intercostal muscles'], fact: 'The outer layer of muscle between the ribs. It contracts in inspiration and lifts the ribs up and out, so the chest grows wider and deeper.', view: [0.9, 0.05, 0.5] },
      { label: 'Internal intercostal muscles', refs: ['Internal intercostal muscles'], fact: 'A deeper layer of muscle between the ribs. It pulls the ribs down in a forced expiration; a quiet expiration needs no muscle at all.', hide: ['External intercostal muscles'], view: [0.9, 0.05, 0.5] },
      { label: 'Ribs', refs: ['Ribs.g'], fact: 'Twelve pairs of curved bones hinged on the spine. In inspiration the upper ones swing forwards and up like a pump handle and the lower ones outwards like a bucket handle.' },
      { label: 'Sternum', refs: ['Sternum.g'], fact: 'The breastbone. The upper ribs carry it forwards and up in inspiration, which deepens the chest from front to back.' },
      { label: 'Costal cartilages', refs: ['Costal cartilages.g'], fact: 'Flexible bars that join the ribs to the breastbone. They bend and twist as the ribs turn, and spring back when the muscles relax.' },
      { label: 'Lungs', refs: ['Lungs.g'], fact: 'Passive in breathing: they have no muscle of their own to move them. They follow the chest wall and the diaphragm because the pressure in the film of fluid around them is below atmospheric (about −4 mmHg).' },
    ],
    motion: { key: 'body:breathing:quiet', loop: true, phases: [] },
  },
  {
    // "which pattern is this": the six states of the breathing motion, read from the model and its spirogram
    key: 'breathpatterns', label: 'Breathing: volumes and patterns', view: FRONT,
    scene: ['Lungs.g', 'Trachea', 'Ribs.g', 'Sternum.g', 'Costal cartilages.g', 'Thoracic vertebrae.g', 'Diaphragm'], ghost: ['integumentary'],
    items: [
      { label: 'Scalene muscles', refs: ['Scalenus anterior muscle', 'Scalenus medius muscle', 'Scalenus posterior muscle'], fact: 'Accessory muscles of inspiration in the neck. In a deep or forced breath they help to lift the top of the chest wall; in a quiet breath the diaphragm does most of the work.', view: [0.8, 0.2, 0.7] },
      { label: 'Abdominal oblique muscles', refs: ['External abdominal oblique muscle', 'Internal abdominal oblique muscle'], fact: 'Muscles of the belly wall. In a forced expiration they squeeze the organs of the belly up against the diaphragm and drive air out past the resting level.', view: [0.8, 0, 0.7] },
      { label: 'Internal intercostal muscles', refs: ['Internal intercostal muscles'], fact: 'Muscles between the ribs that pull the rib cage down and in during a forced expiration, such as the blow of a spirometry test.', view: [0.9, 0.05, 0.5] },
      { label: 'Diaphragm', refs: ['Diaphragm'], fact: 'A dome of muscle under the lungs. In a deep breath it comes down about 6 to 7 cm from its resting place; where air is trapped in the lungs (an obstructive pattern) it already sits low and flat.', view: [0, -0.5, 1] },
      { label: 'Lungs', refs: ['Lungs.g'], fact: 'They hold about 6 litres when full (total lung capacity) and about 1.2 litres that can never be breathed out (residual volume). In fibrosis they are stiff and hold less; in COPD they trap air and hold more.' },
    ],
    motion: { key: 'body:breathing:tour', loop: false, phases: [], ask: 5, unordered: true, what: 'pattern' },
  },
  {
    // ventilation and perfusion down the upright lung: asked on the breathing model's V/Q state (bodymotion/breathing.ts)
    key: 'vqmatch', label: 'Ventilation, perfusion and the A–a gradient', view: FRONT,
    scene: ['Lungs.g', 'Trachea', 'Pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery', 'Diaphragm'], ghost: ['integumentary'],
    items: [
      { label: 'Apex of the lung (upper lobes)', refs: ['Superior lobe of right lung', 'Superior lobe of left lung'], fact: 'Gets less air and much less blood than the bottom of the lung, and because blood falls away faster than air does, its ratio of the two is the highest: nearer inspired air, with a high PO₂ and a low PCO₂, and little blood leaving it. With the highest PO₂ in the lung, it is where reactivated tuberculosis settles.', view: [0.2, 0.4, 1] },
      { label: 'Base of the lung (lower lobes)', refs: ['Inferior lobe of right lung', 'Inferior lobe of left lung'], fact: 'Gets the most air and by far the most blood, so its ratio of the two is the lowest, about a fifth of the top\'s. Most of the blood leaving the lungs comes from here, which is why its lower ratio, and not the top\'s higher one, decides the arterial oxygen: the saturation curve is flat at the top, so well-ventilated regions cannot make up the difference.', view: [0.2, -0.4, 1] },
      { label: 'Trachea and bronchi (anatomical dead space)', refs: ['Trachea'], fact: 'About 150 mL of every breath stays here and exchanges nothing: ventilation with no perfusion at all, the reason deep slow breaths move more fresh air than quick shallow ones of the same minute volume.' },
      { label: 'Pulmonary arteries (hypoxic vasoconstriction)', refs: ['Left pulmonary artery', 'Right pulmonary artery', 'Pulmonary trunk'], fact: 'These narrow where the oxygen around them is low, the opposite of systemic arteries, and so divert blood from badly ventilated lung towards better: the body\'s own correction of a low ventilation-perfusion ratio.', inside: true },
      { label: 'Diaphragm', refs: ['Diaphragm'], fact: 'Its descent delivers most of a quiet breath, and the base gets more of it mainly because the pleural pressure there is less negative, so its alveoli start smaller and expand more. Blood is greater at the base because of gravity.', view: [0, -0.5, 1] },
    ],
    motion: { key: 'body:breathing:vq', loop: true, phases: [] },
  },
  {
    // surfactant, Laplace and compliance, asked on the Alveoli scene (micro/alveolus.ts, whose numbers these facts quote:
    // water 70 mN/m, under 1 mN/m in a small alveolus, made from 24 weeks and mature at 35, L/S 2)
    key: 'surfactant', label: 'Surfactant, compliance and NRDS', view: [0.25, 0.3, 1],
    scene: ['µ:alveolus'],
    items: [
      { label: 'Type II cells', refs: ['µ:alveolus:Type II cells'], fact: 'Rounded, cuboidal ones in the wall of the air sac that make surfactant, about half of it DPPC: from about 24 weeks of gestation, mature at about 35. A lecithin/sphingomyelin ratio in amniotic fluid below 2 to 1 warns that a newborn will lack it; corticosteroids given to the mother before birth hasten it.' },
      { label: 'Alveoli', refs: ['µ:alveolus:Alveoli'], fact: 'Each air sac is pulled smaller by its wet lining with a pressure P = 2T/r (Laplace): with plain water (T about 70 mN/m) small sacs would empty into large ones. Surfactant lowers T most as a sac shrinks (under 1 mN/m when small), so small and large stay open together.' },
      { label: 'Elastic fibres', refs: ['µ:alveolus:Elastic fibres'], fact: 'With the surface tension of the wet lining, they pull the lung back after each breath. Lost in emphysema, the lung becomes too easy to stretch (high compliance, C = ΔV/ΔP) and empties poorly; in fibrosis it is stiff and compliance is low.' },
      { label: 'Pulmonary capillaries', refs: ['µ:alveolus:Pulmonary capillaries'], fact: 'A red cell spends about 0.75 s in them and is loaded within the first 0.25 s. In a premature newborn without surfactant (neonatal respiratory distress syndrome) the sacs collapse at each breath out, and blood passing collapsed sacs leaves without taking up oxygen.' },
      { label: 'Type I cells', refs: ['µ:alveolus:Type I cells'], fact: 'Very flat ones that cover about 95 % of the surface of the air sac, on average 0.36 µm thick: gas crosses through them. They make no surfactant: that is their neighbours\' work.' },
    ],
  },
  {
    key: 'airway', label: 'Lungs and airway', view: FRONT,
    scene: ['Respiratory system.g', 'Diaphragm', 'Thyroid cartilage', 'Cricoid cartilage'],
    items: [
      { label: 'Trachea', refs: ['Trachea'], fact: 'The windpipe. C-shaped rings of cartilage hold it open, and its ciliated lining sweeps mucus and trapped particles up and out.' },
      { label: 'Right main bronchus', refs: ['Right main bronchus'], fact: 'One of the two branches of the trachea. It is wider and more vertical than its partner, so inhaled objects lodge here more often.', hide: ['Lungs.g'], inside: true },
      { label: 'Left main bronchus', refs: ['Left main bronchus'], fact: 'One of the two branches of the trachea. It is longer and more horizontal than its partner because it passes under the aortic arch.', hide: ['Lungs.g'], inside: true },
      { label: 'Lobar and segmental bronchi', refs: ['Bronchi.g'], fact: 'The airways inside the lungs: each main bronchus divides into lobar bronchi, one to each lobe (three on the right, two on the left), and those into the segmental bronchi, ten on the right and eight to ten on the left. They keep dividing into bronchioles, which have smooth muscle but no cartilage, and end in alveoli.', hide: ['Lungs.g'], inside: true },
      { label: 'Right lung, superior lobe', refs: ['Superior lobe of right lung'], fact: 'The top one of the three lobes of the right lung.' },
      { label: 'Right lung, middle lobe', refs: ['Middle lobe of right lung'], fact: 'A lobe that only the right lung has: the left lung has two lobes, which leaves room for the heart.' },
      { label: 'Right lung, inferior lobe', refs: ['Inferior lobe of right lung'], fact: 'The lowest lobe of the right lung, resting on the diaphragm.', view: [-0.8, 0.05, -0.6] },
      { label: 'Left lung, superior lobe', refs: ['Superior lobe of left lung'], fact: 'The upper one of the two lobes of the left lung, with a notch where the heart sits.' },
      { label: 'Left lung, inferior lobe', refs: ['Inferior lobe of left lung'], fact: 'The lower one of the two lobes of the left lung.', view: [0.8, 0.05, -0.6] },
      { label: 'Diaphragm', refs: ['Diaphragm'], fact: 'The main muscle of breathing in. It contracts and flattens, the chest cavity grows, pressure inside falls below atmospheric, and air flows in.', view: [0, -0.5, 1] },
      { label: 'Epiglottis', refs: ['Epiglottis'], fact: 'A flap of elastic cartilage, which bends and springs back, that folds over the opening of the larynx during swallowing, so food goes down the oesophagus and not the airway.', view: [0.6, 0.3, -0.8] },
      { label: 'Larynx (thyroid cartilage)', refs: ['Thyroid cartilage'], fact: 'The largest cartilage of the voice box, which holds the vocal cords.' },
    ],
  },
  {
    // blood round the body: the "Around the body" state of the heartbeat (bodymotion/circulation.ts)
    key: 'circulation', label: 'Circulation: blood round the body', view: FRONT, ghost: ['integumentary'],
    scene: ['Heart.g', 'Aorta.g', 'Pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery', 'Pulmonary veins.g', 'Superior vena cava', 'Inferior vena cava (thoracic part)', 'Inferior vena cava (abdominal part)', 'Hepatic portal vein', 'Left renal artery', 'Right renal artery', 'Internal jugular vein', 'Femoral artery', 'Femoral vein'],
    items: [
      { label: 'Ascending aorta', refs: ['Ascending aorta'], fact: 'Receives everything the left ventricle ejects. Blood moves fastest here: it surges while the aortic valve is open and nearly stops in diastole.', inside: true },
      { label: 'Pulmonary trunk', refs: ['Pulmonary trunk'], fact: 'Carries oxygen-poor blood out of the right ventricle towards the lungs, at a much lower pressure than the aorta (about 25 against 120 mmHg).', inside: true },
      { label: 'Pulmonary veins', refs: ['Pulmonary veins.g'], fact: 'Bring oxygen-rich blood from the lungs to the left atrium: in the adult, the veins that carry the most oxygen.', inside: true },
      { label: 'Hepatic portal vein', refs: ['Hepatic portal vein'], fact: 'Takes blood that has already crossed the capillaries of the gut on to a second capillary bed, in the liver, before it returns to the heart.', inside: true },
      { label: 'Superior vena cava', refs: ['Superior vena cava'], fact: 'Returns oxygen-poor blood from the head, neck and arms to the right atrium, at low pressure; the small pulse it carries from the right atrium is what is seen in the neck as the jugular venous pulse.', inside: true },
      { label: 'Renal arteries', refs: ['Left renal artery', 'Right renal artery'], fact: 'Between them take about a fifth of the cardiac output at rest, for filtering; in hard exercise sympathetic nerves cut this share.', inside: true },
      { label: 'Femoral vein', refs: ['Femoral vein'], fact: 'Returns blood from the leg. The squeeze of the leg muscles on it, with its valves, pushes blood upwards in exercise (the skeletal muscle pump).' },
    ],
    motion: { key: 'body:heartbeat:circuit', loop: true, phases: [] },
  },
  {
    // how blood pressure is held: asked on the baroreflex of standing up (bodymotion/pressure.ts)
    key: 'pressure', label: 'Blood pressure: the baroreflex and RAAS', view: FRONT, ghost: ['integumentary'],
    scene: ['Heart.g', 'Aorta.g', 'Right common carotid artery', 'Left common carotid artery', 'Internal carotid artery', 'Glossopharyngeal nerve (IX)', 'Vagus nerve (X)', 'Medulla oblongata', 'Sympathetic trunk', 'Kidney', 'Liver', 'Suprarenal gland', 'Neurohypophysis'],
    items: [
      { label: 'Carotid sinus', refs: ['Internal carotid artery'], fact: 'A widening at the start of this vessel whose wall holds stretch-gated endings (PIEZO1 and PIEZO2). They fire faster the more the wall is stretched, and report up cranial nerve IX to the medulla.', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Aortic arch', refs: ['Aortic arch'], fact: 'Its wall holds the other set of high-pressure stretch receptors, which report up cranial nerve X; its cells of origin lie in the nodose ganglion.', inside: true },
      { label: 'Nucleus of the solitary tract', refs: ['Nucleus of solitary tract'], fact: 'Where both sets of pressure afferents end in the medulla, releasing glutamate. From here the pathway inhibits the sympathetic drive of the rostral ventrolateral medulla and excites the cardiac vagal neurons.', view: [0.6, 0.3, -0.8], inside: true },
      { label: 'Nucleus ambiguus', refs: ['Nucleus ambiguus'], fact: 'Holds the cardiac parasympathetic neurons: when pressure rises, these fire and slow the heart through acetylcholine on M₂ receptors of the pacemaker.', view: [0.6, 0.3, -0.8], inside: true },
      { label: 'Vagus nerve (X)', refs: ['Vagus nerve (X)'], fact: 'Carries the aortic pressure signal in and the parasympathetic command to the pacemaker out: cut the vagus on both sides and the heart speeds up towards the pacemaker\'s own rate, about 100 a minute.', view: [0.7, 0.2, 0.7] },
      { label: 'Sympathetic trunk', refs: ['Sympathetic trunk'], fact: 'The chain the fast pressure answer leaves by: noradrenaline on β₁ receptors of the pacemaker and the ventricle, and on α₁ receptors of the arterioles and veins.', view: BACK, inside: true },
      { label: 'Sinoatrial (SA) node', refs: ['Sinoatrial (SA) node'], fact: 'The target of both arms of the reflex, and the reason the heart rate answers within a beat or two of a change in pressure.', view: [-0.8, 0.1, 0.7], inside: true },
      { label: 'Kidney', refs: ['Kidney'], fact: 'Holds the juxtaglomerular cells, which release renin when its afferent arteriole is stretched less, when the macula densa sees less salt, or when β₁ receptors are driven; the long-term controller of blood pressure.', inside: true },
      { label: 'Liver', refs: ['Liver'], fact: 'Makes and pours out angiotensinogen all the time: the substrate renin cuts to angiotensin I.', inside: true },
      { label: 'Adrenal glands', refs: ['Suprarenal gland'], fact: 'Angiotensin II drives the zona glomerulosa of the cortex to make aldosterone, which puts more ENaC channels in the collecting duct and so keeps sodium and water.', inside: true },
      { label: 'Posterior pituitary', refs: ['Neurohypophysis'], fact: 'Releases vasopressin when angiotensin II or a rise in plasma osmolality tells it to: water is kept in the collecting ducts, and in large amounts the arterioles narrow.', view: [0.8, 0.1, 0.6], inside: true },
    ],
    motion: { key: 'body:pressure:stand', loop: true, phases: [] },
  },
  {
    // acid–base and the control of breathing: asked on the breathing-control state (bodymotion/acidbase.ts)
    key: 'acidbase', label: 'Acid–base: buffer, chemoreceptors, compensation', view: FRONT, ghost: ['integumentary'],
    scene: ['Respiratory system.g', 'Diaphragm', 'Medulla oblongata', 'Pons', 'Fourth ventricle', 'Vagus nerve (X)', 'Glossopharyngeal nerve (IX)', 'Internal carotid artery', 'Aortic arch', 'Kidney', 'Stomach'],
    items: [
      { label: 'Medulla oblongata', refs: ['Medulla oblongata'], fact: 'Holds the rhythm generator of breathing (the preBötzinger complex) and, on its ventral surface, the chemoreceptors that sense the hydrogen ions made there when CO₂ crosses into the cerebrospinal fluid.', view: [0.8, 0.1, -0.6], inside: true },
      { label: 'Fourth ventricle', refs: ['Fourth ventricle'], fact: 'Part of the CSF system; the central chemoreceptors on the ventral surface of the medulla read the pH of the CSF and brain fluid beside them: CO₂ crosses the blood–brain barrier freely, H⁺ and HCO₃⁻ do not, so a rise in CO₂ acidifies this fluid and breathing speeds up.', view: [0.8, 0.1, -0.6], inside: true },
      { label: 'Pons', refs: ['Pons'], fact: 'Holds the apneustic and pneumotaxic groups, which shape the pattern of breathing set by the rhythm generator below them.', view: [0.8, 0.1, -0.6], inside: true },
      { label: 'Carotid body', refs: ['Internal carotid artery'], fact: 'A peripheral sensor at the fork of the common artery of the neck. It senses H⁺, CO₂ and, unlike the central ones, dissolved oxygen, answering strongly when PaO₂ falls to about 60 mmHg; it supplies a minority of the resting drive to breathe (one review says about 15 %), and reports up cranial nerve IX.', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Aortic bodies', refs: ['Aortic arch'], fact: 'The peripheral chemoreceptors of the chest, which report up cranial nerve X instead of cranial nerve IX.', inside: true },
      { label: 'Vagus nerve (X)', refs: ['Vagus nerve (X)'], fact: 'Carries the lung stretch receptors\' signal that ends a large breath (the Hering–Breuer inflation reflex), as well as the chemoreceptor signal from the chest.', view: [0.7, 0.2, 0.7] },
      { label: 'Diaphragm', refs: ['Diaphragm'], fact: 'What the rhythm finally reaches, by a nerve from the third to the fifth cervical segments; its contraction is the active part of a quiet breath, and blowing off CO₂ is how most of the body\'s acid leaves.', view: [0, -0.5, 1] },
      { label: 'Kidney', refs: ['Kidney'], fact: 'Secretes H⁺ (as ammonium and on phosphate) and reclaims or sheds bicarbonate: the slow arm of pH control, taking days rather than minutes, and the only one that can remove a fixed acid.', inside: true },
      { label: 'Stomach', refs: ['Stomach'], fact: 'Its parietal cells put a bicarbonate ion into the blood for every H⁺ they pump into the lumen, which is why prolonged vomiting leaves a metabolic alkalosis.', inside: true },
    ],
    motion: { key: 'body:acidbase:control', loop: true, phases: [] },
  },
  {
    // the path of air: the airflow drawn on the breathing motion (bodymotion/airflow.ts)
    key: 'airflow', label: 'Airflow: nose and mouth to the alveoli', view: LEFT, ghost: ['integumentary'],
    scene: ['Respiratory system.g', 'Pharynx.g', 'Tongue', 'Soft palate', 'Thyroid cartilage', 'Cricoid cartilage'],
    items: [
      { label: 'Nasal cavity', refs: ['Mucosa of nasal cavity'], fact: 'Air breathed in through the nose is filtered by hairs and mucus here, and warmed and moistened as it passes over the conchae.', view: [0.8, 0.1, 0.6] },
      { label: 'Nasopharynx', refs: ['Nasopharynx'], fact: 'The top of the throat, behind the nose: air passes here, but in swallowing the soft palate rises to close it so that food does not.', inside: true },
      { label: 'Oropharynx', refs: ['Oropharynx'], fact: 'The part of the throat behind the mouth, shared by air and food; air breathed through the mouth joins the nasal route here.', inside: true },
      { label: 'Larynx (thyroid cartilage)', refs: ['Thyroid cartilage'], fact: 'Air passes the vocal folds in the voice box, inside this cartilage, on its way from the throat to the windpipe.' },
      { label: 'Trachea', refs: ['Trachea'], fact: 'At the end of a breath out it is full of air that has been in the alveoli; that stale air is the first to go back in with the next breath (part of the dead space, about 150 mL).' },
      { label: 'Main bronchi', refs: ['Right main bronchus', 'Left main bronchus'], fact: 'The two airways the windpipe divides into, one to each lung; air reaches the alveoli only after many more divisions.', inside: true },
    ],
  },
  {
    // nerve signals to and from the brain, asked on the knee jerk phase by phase (bodymotion/nerves.ts)
    key: 'nervesignals', label: 'Nerve signals: pathways and reflexes', view: FRONT, ghost: ['integumentary'],
    scene: ['Brain.g', 'Spinal cord.g', 'Spinal nerves.g', 'Sacral plexus.g'],
    items: [
      { label: 'Median nerve', refs: ['Median nerve'], fact: 'Carries touch from the thumb side of the palm and the palmar side of the thumb, index, middle and thumb-side half of the ring finger up the arm, in fast myelinated Aβ fibres. It is squeezed at the wrist in carpal tunnel syndrome.' },
      { label: 'Musculocutaneous nerve', refs: ['Musculocutaneous nerve'], fact: 'From the brachial plexus (C5–C7): the motor nerve to biceps and brachialis, the muscles that bend the elbow.' },
      { label: 'Femoral nerve', refs: ['Femoral nerve'], fact: 'Both limbs of the knee-jerk reflex run in it: Ia afferents from the quadriceps spindles in, α motor axons to the quadriceps out (L2–L4).' },
      { label: 'Sciatic nerve', refs: ['Sciatic nerve'], fact: 'The largest nerve of the body (L4–S3): pain from the sole travels up it, and the command to the hamstrings travels down it, in the withdrawal reflex.', view: BACK },
      { label: 'Thalamus', refs: ['Thalamus'], fact: 'The relay for every sensation but smell: in the touch pathway the third neuron starts here and runs to the cortex.', inside: true },
      { label: 'Postcentral gyrus (primary somatosensory cortex)', refs: ['Postcentral gyrus'], fact: 'Where touch and pain from the opposite side of the body are first registered in the cortex, mapped with large hands and lips.' },
      { label: 'Precentral gyrus (primary motor cortex)', refs: ['Precentral gyrus'], fact: 'Upper motor neurons here begin the pathway that crosses at the pyramids and commands the opposite side of the body.' },
      { label: 'Lateral corticospinal tract', refs: ['Lateral corticospinal tract'], fact: 'Carries voluntary motor commands down the cord after they have crossed at the pyramids, to synapse on anterior horn motor neurons.', inside: true },
      { label: 'Cuneate fasciculus', refs: ['Cuneate fasciculus'], fact: 'The part of the dorsal column that carries fine touch and position from the arm and upper trunk (above about T6) up to the medulla, on the same side; it crosses only after its synapse there.', inside: true },
      { label: 'Lateral spinothalamic tract', refs: ['Lateral spinothalamic tract'], fact: 'Carries pain and temperature up the cord on the side opposite the stimulus, its fibres having crossed within a segment or two of where they entered.', inside: true },
    ],
    motion: { key: 'body:nerves:kneephases', loop: true, phases: [] },
  },
  {
    // the twelve cranial nerves: what each does, where it leaves the skull, and what a lesion shows (standard anatomy: Moore, Clinically Oriented Anatomy, ch. 9; OpenStax A&P 2e 13.4)
    key: 'cranialnerves', label: 'Cranial nerves: function, foramen, lesion', view: [0.25, -0.85, 0.6],
    scene: ['Brainstem.g', 'Cranial nerves.g', 'Eyeball.g'],
    items: [
      { label: 'Olfactory nerve (I)', refs: ['Olfactory nerve (I)'], fact: 'Smell: its fibres pass through the cribriform plate of the ethmoid bone, so a fracture of the front of the skull base can take away smell (anosmia) and leak cerebrospinal fluid from the nose. The only sense that does not relay in the thalamus first.' },
      { label: 'Optic nerve (II)', refs: ['Optic nerve (II)'], fact: 'Vision, and the afferent limb of the light reflex: it leaves the orbit by its own canal in the lesser wing of the sphenoid. Damaged on one side, light in that eye narrows neither pupil while light in the other narrows both.' },
      { label: 'Oculomotor nerve (III)', refs: ['Oculomotor nerve (III)'], fact: 'Through the superior orbital fissure to four of the six eye muscles and the levator of the lid, with parasympathetic fibres to the pupil and ciliary muscle. Cut: the eye rests down and out, the lid droops, the pupil is wide (an aneurysm pressing on it takes the pupil first).' },
      { label: 'Trochlear nerve (IV)', refs: ['Trochlear nerve (IV)'], fact: 'The only nerve to leave the back of the brainstem, and the thinnest; through the superior orbital fissure to the superior oblique alone. Cut: double vision looking down and in (reading, stairs), with the head tilted away from the bad side.' },
      { label: 'Trigeminal nerve (V)', refs: ['Trigeminal nerve (V)'], fact: 'Feeling from the face, cornea, mouth and teeth, and the muscles of chewing. Its three divisions leave by the superior orbital fissure, the foramen rotundum and the foramen ovale; its first division is the afferent limb of the corneal reflex.' },
      { label: 'Abducens nerve (VI)', refs: ['Abducens nerve (VI)'], fact: 'Through the superior orbital fissure to the lateral rectus alone. Its long course over the skull base makes it the nerve most often stretched when pressure inside the skull rises: the eye cannot turn out, and images double side by side.' },
      { label: 'Facial nerve (VII)', refs: ['Facial nerve (VII)'], fact: 'The muscles of expression of the face, taste from the front two thirds of the tongue (chorda tympani), the lacrimal, submandibular and sublingual glands, and the stapedius. Enters the internal acoustic meatus, leaves by the stylomastoid foramen. A lesion of the nerve itself (Bell palsy) weakens the whole of one side of the face, the forehead included.' },
      { label: 'Vestibulocochlear nerve (VIII)', refs: ['Vestibulocochlear nerve (VIII)'], fact: 'Hearing and balance, from the cochlea and the vestibular organs, by the internal acoustic meatus. A tumour of its Schwann cells (vestibular schwannoma) causes one-sided hearing loss and tinnitus.' },
      { label: 'Glossopharyngeal nerve (IX)', refs: ['Glossopharyngeal nerve (IX)'], fact: 'Leaves by the jugular foramen: taste and feeling from the back third of the tongue and the pharynx (the afferent limb of the gag reflex), the carotid sinus and carotid body, and parasympathetic fibres to the parotid gland.' },
      { label: 'Vagus nerve (X)', refs: ['Vagus nerve (X)'], fact: 'Leaves by the jugular foramen: the muscles of the palate, pharynx and larynx (the efferent limb of the gag reflex; a lesion lets the uvula deviate away from the weak side and makes the voice hoarse), and most of the parasympathetic supply of the heart, lungs and gut.' },
      { label: 'Accessory nerve (XI)', refs: ['Accessory nerve (XI)'], fact: 'Motor to sternocleidomastoid and trapezius, from the upper cervical cord; climbs through the foramen magnum and leaves by the jugular foramen. Cut in the neck: the shoulder droops and cannot be shrugged on that side.' },
      { label: 'Hypoglossal nerve (XII)', refs: ['Hypoglossal nerve (XII)'], fact: 'Leaves by its own canal to the muscles of the tongue. A lesion makes the tongue, when put out, deviate towards the weak side, which wastes and fasciculates.' },
    ],
  },
  {
    // the eyes moving (bodymotion/vision.ts, eyeMoves): asked on the H test's phases
    key: 'eyemoves', label: 'Eye movements: muscles and nerves', view: [0, 0.35, 1],
    scene: ['Eyeball.g', 'Extra-ocular muscles.g', 'Oculomotor nerve (III)', 'Trochlear nerve (IV)', 'Abducens nerve (VI)', 'Nucleus of oculomotor nerve', 'Nucleus of trochlear nerve', 'Nucleus of abducens nerve'],
    items: [
      { label: 'Lateral rectus', refs: ['Lateral rectus muscle'], fact: 'Turns the eye out (abduction); supplied by the abducens nerve (VI) alone. Weak, the eye cannot look to that side and images double side by side.' },
      { label: 'Medial rectus', refs: ['Medial rectus muscle'], fact: 'Turns the eye in (adduction), the yoke partner of the other eye\'s abductor in side-to-side gaze; its oculomotor neurons are driven in side-to-side gaze by the opposite abducens nucleus through the medial longitudinal fasciculus, so an MLF lesion stops it in gaze but not in convergence.', view: [0, 1, 0.3] },
      { label: 'Superior rectus', refs: ['Superior rectus muscle'], fact: 'Lifts the eye, best when the eye is turned out; tested by looking up and out. Oculomotor nerve (III).', view: [0, 1, 0.3] },
      { label: 'Inferior rectus', refs: ['Inferior rectus muscle'], fact: 'Lowers the eye, best when the eye is turned out; tested by looking down and out. Oculomotor nerve (III).' },
      { label: 'Superior oblique', refs: ['Superior oblique muscle'], fact: 'Its tendon runs through a pulley at the front of the orbit, so it lowers the eye best when the eye is turned in, and twists it inwards; its nerve (IV) leaves the back of the brainstem.', view: [0, 1, 0.3] },
      { label: 'Inferior oblique', refs: ['Inferior oblique muscle'], fact: 'Lifts the eye best when the eye is turned in, and twists it outwards; the only extraocular muscle that does not arise at the apex of the orbit. Oculomotor nerve (III).' },
      { label: 'Abducens nucleus', refs: ['Nucleus of abducens nerve'], fact: 'The centre for side-to-side gaze in the pons: its motor neurons drive the lateral rectus of the same side, and its internuclear neurons cross and climb to the medial rectus neurons of the other eye.', inside: true, view: [0.6, 0.3, -0.8] },
      { label: 'Trochlear nerve (IV)', refs: ['Trochlear nerve (IV)'], fact: 'The only cranial nerve that crosses before it leaves the brainstem, and the only one to leave from its back; it supplies one muscle.', view: [0.3, 0.6, -0.8] },
    ],
    motion: { key: 'body:eyemove:saccades', loop: true, phases: [] },
  },
  {
    // upper against lower motor neuron lesions (bodymotion/nerves.ts, state 06), asked on its phases
    key: 'motorlesions', label: 'Upper and lower motor neuron lesions', view: FRONT, ghost: ['integumentary'],
    scene: ['Brain.g', 'Spinal cord.g', 'Lumbar plexus.g', 'Femoral nerve'],
    items: [
      { label: 'Precentral gyrus (upper motor neurons)', refs: ['Precentral gyrus'], fact: 'Holds the cell bodies of the upper motor neurons of the corticospinal tract; a stroke here gives weakness of the opposite side with, after some days, spasticity and brisk reflexes.' },
      { label: 'Lateral corticospinal tract', refs: ['Lateral corticospinal tract'], fact: 'Cut in the cord: weakness below the lesion on the same side, flaccid at first (spinal shock), then with brisk reflexes, clonus and an up-going big toe on stroking the sole (Babinski), because its fibres have already crossed at the pyramids.', inside: true },
      { label: 'Anterior horn (lower motor neurons)', refs: ['Anterior horn of spinal cord'], fact: 'Its α motor neurons are the final common path to skeletal muscle. Lost (poliomyelitis, spinal muscular atrophy), the muscle is flaccid, its reflex is gone, it wastes and its surviving motor units twitch (fasciculations).', inside: true },
      { label: 'Femoral nerve', refs: ['Femoral nerve'], fact: 'Cut, the quadriceps is flaccid and wastes and the knee jerk is lost: a lower motor neuron lesion, even though the cell bodies are in the cord and not touched.' },
      { label: 'Pyramid of the medulla', refs: ['Pyramid of medulla oblongata'], fact: 'Where most corticospinal fibres cross: an upper motor neuron lesion above it weakens the opposite side of the body, one below it the same side.', inside: true, view: [0.3, -0.6, 1] },
    ],
    motion: { key: 'body:nerves:lesions', loop: true, phases: [] },
  },
  {
    // a hemisection of the cord, Brown-Séquard (bodymotion/nerves.ts, state 07), asked on its phases
    key: 'hemisection', label: 'Cord hemisection (Brown-Séquard) and the long tracts', view: FRONT, ghost: ['integumentary'],
    scene: ['Brain.g', 'Spinal cord.g', 'Femoral nerve', 'Sciatic nerve'],
    items: [
      { label: 'Gracile fasciculus', refs: ['Gracile fasciculus'], fact: 'Vibration, position and fine touch from the leg, rising uncrossed to the medulla: cut on one side, they are lost on the same side below the cut.', inside: true },
      { label: 'Cuneate fasciculus', refs: ['Cuneate fasciculus'], fact: 'The dorsal column of the arm and upper trunk, added lateral to the gracile fasciculus as fibres enter higher up; also uncrossed until the medulla.', inside: true },
      { label: 'Lateral corticospinal tract', refs: ['Lateral corticospinal tract'], fact: 'Already crossed at the pyramids: a hemisection weakens the same side below the cut, flaccid at first (spinal shock), then spastic with brisk reflexes and an up-going big toe.', inside: true },
      { label: 'Lateral spinothalamic tract', refs: ['Lateral spinothalamic tract'], fact: 'Pain and temperature from the other side, its fibres crossed within a segment or two of entering: a hemisection takes them from the opposite side, beginning a segment or two below the cut.', inside: true },
      { label: 'Anterior horn', refs: ['Anterior horn of spinal cord'], fact: 'Destroyed at the level of a hemisection: the muscles of that segment on the same side show lower motor neuron signs, while those below show upper motor neuron signs.', inside: true },
      { label: 'Posterior horn', refs: ['Posterior horn of spinal cord'], fact: 'Where pain fibres synapse before their second neuron crosses; destroyed at the level of a hemisection, it leaves a narrow band of skin on the same side with no sensation at all.', inside: true },
    ],
    motion: { key: 'body:nerves:hemisection', loop: true, phases: [] },
  },
  {
    // dark adaptation and colour vision (bodymotion/vision.ts, state darkadapt), asked on its phases
    key: 'darkadapt', label: 'Vision: dark adaptation and colour blindness', view: [-1, 0.15, 0.25],
    scene: ['Eyeball.g@r', 'Optic nerve (II)@r'],
    items: [
      { label: 'Retina', refs: ['Retina@r'], fact: 'Its rods recover slowly in the dark as rhodopsin is rebuilt from vitamin A: their threshold drops below the cones\' after 5 to 8 minutes (the rod–cone break) and reaches its floor after about forty.', inside: true },
      { label: 'Fovea', refs: ['Fovea centralis@r'], fact: 'Cones only at its centre (the foveola, a few hundred µm across, is rod-free): it sees colour and fine detail in daylight but is blind to the dimmest lights, so a faint star is seen better a little off-centre.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r', 'Macula lutea@r'], view: [-0.5, 0.2, -1], inside: true },
      { label: 'Macula lutea', refs: ['Macula lutea@r'], fact: 'Holds the eye\'s densest cones in its centre, the fovea (around the fovea, still inside the macula, rods already outnumber cones). The cones\' three opsins (S, M, L) make colour vision; the genes for the M and L opsins are on the X chromosome, so red–green colour deficiency affects about 1 in 12 men and 1 in 200 women of Northern European ancestry.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r'], view: [-0.5, 0.2, -1], inside: true },
      { label: 'Iris', refs: ['Iris@r'], fact: 'Widens the pupil in the dark, from about 4.4 to 5.6 mm in young adults: about 1.7 times the light. The rest of the eye\'s great gain in sensitivity in the dark is in the retina.', hide: ['Cornea@r', 'Aqueous humour@r'], inside: true },
    ],
    motion: { key: 'body:vision:darkadapt', loop: true, phases: [] },
  },
  {
    // refractive errors and their lenses (bodymotion/vision.ts, state refraction), asked on its phases
    key: 'refraction', label: 'Vision: short and long sight, presbyopia, astigmatism', view: [-1, 0.15, 0.25],
    scene: ['Eyeball.g@r', 'Optic nerve (II)@r'],
    items: [
      { label: 'Cornea', refs: ['Cornea@r'], fact: 'Does most of the eye\'s focusing; curved more in one direction than the other, it focuses two meridians at two depths (astigmatism), corrected by a cylindrical lens.' },
      { label: 'Lens', refs: ['Lens@r'], fact: 'Stiffens with age: from about 40 it can no longer round up enough for reading (presbyopia), and a plus lens in reading glasses does the focusing it no longer does.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r'], inside: true },
      { label: 'Ciliary muscle', refs: ['Ciliary muscle@r'], fact: 'Still contracts in an older eye looking near, but the stiffened lens it should round up no longer follows.', hide: ['Sclera@r', 'Cornea@r', 'Ciliary body@r'], view: [-0.9, 0.3, 0.5], inside: true },
      { label: 'Fovea', refs: ['Fovea centralis@r'], fact: 'Where a far object\'s light should meet: in a short-sighted eye it meets in front of this spot and is spread again on arrival, so a diverging (minus) lens is needed.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r', 'Macula lutea@r'], view: [-0.5, 0.2, -1], inside: true },
      { label: 'Retina', refs: ['Retina@r'], fact: 'Too close to the lens in a long-sighted (often short) eye, so near objects focus behind it; a converging (plus) lens brings the image forward onto it.', hide: ['Sclera@r', 'Choroid@r'], view: [-0.7, 0.3, -0.8], inside: true },
    ],
    motion: { key: 'body:vision:refraction', loop: true, phases: [] },
  },
  {
    // aqueous humour and glaucoma (bodymotion/aqueous.ts, the eye's state glaucoma), asked on its phases. Göbel et al. 2011; Khazaeni et al. and
    // Tripathy and Zeppieri (StatPearls); Merck Manual Professional, glaucoma pages and drug table (opened)
    key: 'glaucoma', label: 'Vision: aqueous humour and glaucoma', view: [-1, 0.15, 0.25],
    scene: ['Eyeball.g@r', 'Optic nerve (II)@r'],
    items: [
      { label: 'Ciliary processes', refs: ['Ciliary processes@r'], fact: 'Their two-layered epithelium secretes the fluid of the front of the eye into the posterior chamber; β-blockers, carbonic anhydrase inhibitors and α₂ agonists lower eye pressure by making it secrete less.', hide: ['Sclera@r', 'Cornea@r', 'Iris@r'], view: [-0.9, 0.3, 0.5], inside: true },
      { label: 'Iris', refs: ['Iris@r'], fact: 'Pressed against the lens by a mid-dilated pupil, it traps fluid behind it, bows forwards and closes the drainage angle: an acute rise of pressure to 50–80 mm Hg that dilating drops can set off.' },
      { label: 'Optic disc', refs: ['Optic disc@r'], fact: 'Becomes cupped as its nerve fibres are lost when eye pressure stays high for years in the open-angle kind of this disease, while the visual field shrinks from the edges unnoticed.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r'], view: [-0.5, 0.2, -1], inside: true },
      { label: 'Cornea', refs: ['Cornea@r'], fact: 'Its back surface and the root of the iris form the angle where the fluid of the anterior chamber drains, through the trabecular meshwork into the canal of Schlemm.' },
    ],
    motion: { key: 'body:vision:glaucoma', loop: true, phases: [] },
  },
  {
    // what the hypothalamus does (no motion): a card for each structure it drives. Nuclei and their roles: Neuroscience Online (UTHealth Houston),
    // Section 4 ch. 1, opened (paraventricular, arcuate and supraoptic: neuroendocrine; suprachiasmatic: circadian timing, set by the retinohypothalamic
    // tract; ventromedial: appetite, body weight and insulin secretion; preoptic and anterior: autonomic). The lateral area as a feeding centre, leptin on
    // the arcuate nucleus, osmoreceptors and thirst, and the pineal's sympathetic drive are the usual textbook account (Kandel, not opened here)
    key: 'hypothalamus', label: 'Hypothalamus: what it controls', view: [0.6, -0.4, 0.7],
    scene: ['Hypothalamus', 'Hypophysis.g', 'Optic chiasm', 'Pineal gland', 'Thalamus', 'Brainstem.g'],
    items: [
      { label: 'Hypothalamus', refs: ['Hypothalamus'], fact: 'Below the thalamus, round the third ventricle: it keeps the internal state steady. Temperature (preoptic area), water (osmoreceptors driving thirst and ADH), hunger and satiety (lateral area and ventromedial nucleus, leptin acting on the arcuate nucleus), the daily clock (suprachiasmatic nucleus), the autonomic outflow, and the pituitary.', view: [0.6, -0.4, 0.7] },
      { label: 'Posterior pituitary', refs: ['Neurohypophysis'], fact: 'Not a gland of its own: the ends of axons from the supraoptic and paraventricular nuclei of the hypothalamus, which release ADH and oxytocin into the blood.', inside: true },
      { label: 'Anterior pituitary', refs: ['Adenohypophysis'], fact: 'Run by the hypothalamus\'s releasing hormones (TRH, CRH, GnRH, GHRH), carried to it in the hypophyseal portal veins; dopamine from the hypothalamus holds its prolactin down.', inside: true },
      { label: 'Optic chiasm', refs: ['Optic chiasm'], fact: 'The suprachiasmatic nucleus sits just above it: the master clock, set each day by light through a direct path from the retina (the retinohypothalamic tract).', view: [0, -1, 0.3] },
      { label: 'Pineal gland', refs: ['Pineal gland'], fact: 'Makes melatonin in the dark, driven by the suprachiasmatic nucleus through a sympathetic pathway (the superior cervical ganglion): light at night suppresses it.', inside: true },
    ],
  },
  {
    // the autonomic nervous system (bodymotion/autonomic.ts), asked on the sympathetic state's steps
    key: 'autonomic', label: 'Autonomic nervous system: sympathetic and parasympathetic', view: [0.55, 0.12, 1], ghost: ['integumentary'],
    scene: ['Hypothalamus', 'Brainstem.g', 'Spinal cord.g', 'Sympathetic trunk', 'Vagus nerve (X)', 'Oculomotor nerve (III)', 'Facial nerve (VII)', 'Glossopharyngeal nerve (IX)', 'Heart.g', 'Stomach', 'Liver', 'Suprarenal gland', 'Urinary bladder', 'Eyeball.g', 'Parotid gland', 'Lacrimal gland'],
    items: [
      { label: 'Sympathetic trunk', refs: ['Sympathetic trunk'], fact: 'A chain of about 23 ganglia on each side of the vertebral column; preganglionic fibres from T1–L2 enter it by white rami and synapse, climb, descend or pass through, releasing acetylcholine onto nicotinic receptors.', view: BACK, inside: true },
      { label: 'Intermediolateral nucleus (lateral horn)', refs: ['Intermediolateral nucleus'], fact: 'Holds the sympathetic preganglionic cell bodies, from segment T1 to L2 only: the thoracolumbar outflow. The parasympathetic preganglionic neurons of S2–S4 lie in the same lateral position of the sacral grey matter (the sacral parasympathetic nucleus).', inside: true },
      { label: 'Adrenal medulla', refs: ['Suprarenal gland'], fact: 'A modified sympathetic ganglion: preganglionic fibres end on its chromaffin cells, which release mostly epinephrine straight into the blood.', inside: true },
      { label: 'Vagus nerve (X)', refs: ['Vagus nerve (X)'], fact: 'Carries most of the parasympathetic outflow: to the heart (acetylcholine on M₂, slower), the airways and the gut down to about the splenic flexure.', view: [0.7, 0.2, 0.7] },
      { label: 'Oculomotor nerve (III)', refs: ['Oculomotor nerve (III)'], fact: 'Carries parasympathetic fibres from the Edinger–Westphal nucleus to the ciliary ganglion: the pupil narrows and the lens focuses near.' },
      { label: 'Glossopharyngeal nerve (IX)', refs: ['Glossopharyngeal nerve (IX)'], fact: 'Its parasympathetic fibres reach the otic ganglion, which drives the parotid gland.' },
      { label: 'Facial nerve (VII)', refs: ['Facial nerve (VII)'], fact: 'Its parasympathetic fibres drive the lacrimal, submandibular and sublingual glands, by the pterygopalatine and submandibular ganglia.' },
      { label: 'Hypothalamus', refs: ['Hypothalamus'], fact: 'The head of the autonomic system: it drives the sympathetic outflow in fright and cold, and its posterolateral part starts the three-neuron pathway that widens the pupil.', inside: true },
      { label: 'Sinoatrial (SA) node', refs: ['Sinoatrial (SA) node'], fact: 'Sped up by noradrenaline on β₁ receptors, slowed by acetylcholine on M₂ receptors: the target of both divisions at once.', inside: true },
      { label: 'Urinary bladder', refs: ['Urinary bladder'], fact: 'Its wall contracts by pelvic splanchnic nerves (S2–S4, muscarinic) to void; sympathetic fibres from the upper lumbar cord relax the wall (β₃) and close the internal sphincter (α₁) to hold urine.', inside: true },
    ],
    motion: { key: 'body:autonomic:flight', loop: true, phases: [] },
  },
  {
    // urine from blood to voiding, asked on the phase-by-phase state (bodymotion/urinary.ts)
    key: 'urination', label: 'Urine: kidneys, ureters, bladder, reflex', view: FRONT, ghost: ['integumentary'],
    scene: ['Urinary system.g', 'Left renal artery', 'Right renal artery', 'Left renal vein', 'Right renal vein', 'Pelvic splanchnic nerves', 'Pudendal nerve', 'Hypogastric nerve', 'Pons'],
    items: [
      { label: 'Renal arteries', refs: ['Left renal artery', 'Right renal artery'], fact: 'Carry about a fifth of the cardiac output, about a litre a minute at rest, to be filtered: far more than the kidneys need for their own metabolism.' },
      { label: 'Renal cortex', refs: ['Renal cortex', 'Renal columns'], fact: 'Holds every glomerulus: a net pressure of about 10 mmHg filters some 125 mL of plasma a minute (180 L a day) into the capsules here.', hide: ['Kidney'], inside: true },
      { label: 'Renal papillae', refs: ['Renal papillae'], fact: 'The tips of the pyramids, where the collecting ducts open; how much water the ducts have let go under ADH decides how much urine drips from here into the calyces.', hide: KIDNEY_OFF.filter((x) => x !== 'Renal papillae'), inside: true },
      { label: 'Renal pelvis', refs: ['Renal pelvis'], fact: 'The funnel where urine gathers; when it fills, a ring of smooth-muscle contraction starts at its outlet and runs down to the bladder.', hide: KIDNEY_OFF, inside: true },
      { label: 'Ureter', refs: ['Ureter'], fact: 'Carries urine in boluses, each pushed by a peristaltic wave of about 4 cm/s, a few times a minute; it runs obliquely through the bladder wall, which presses it shut as the bladder fills.' },
      { label: 'Urinary bladder (detrusor)', refs: ['Urinary bladder'], fact: 'Stores urine with little rise in pressure; the first urge comes at about 150 mL. In voiding its smooth muscle contracts to acetylcholine on M3 receptors from sacral parasympathetic nerves.' },
      { label: 'Urethra', refs: ['Urethra', 'Female urethra'], fact: 'About 20 cm long in men and 4 cm in women; it has a smooth-muscle (internal) and a skeletal-muscle (external) sphincter, the second under voluntary control.' },
      { label: 'Pelvic splanchnic nerves', refs: ['Pelvic splanchnic nerves'], fact: 'Parasympathetic outflow from S2–S4: they carry the stretch signals in and, in the micturition reflex, the command that contracts the detrusor.', inside: true, sex: 'f' },
      { label: 'Pudendal nerve', refs: ['Pudendal nerve'], fact: 'Somatic motor nerve from Onuf\'s nucleus (S2–S4) that keeps the external urethral sphincter shut; it falls silent when one chooses to void.', inside: true },
      { label: 'Hypogastric nerve', refs: ['Hypogastric nerve'], fact: 'Sympathetic fibres from T11–L2: during filling they relax the detrusor (β3) and close the bladder neck (α1), the guarding reflex.', inside: true, sex: 'f' },
      { label: 'Pons', refs: ['Pons'], fact: 'Holds the micturition centre (Barrington\'s nucleus), which switches the bladder from storing to emptying through a spinobulbospinal reflex.', inside: true },
    ],
    motion: { key: 'body:urinary:phases', loop: true, phases: [] },
  },
  {
    // temperature regulation, asked on the fever (bodymotion/thermo.ts): its phases follow one from another
    key: 'thermo', label: 'Temperature: hot, cold and fever', view: FRONT, ghost: ['integumentary'],
    scene: ['Hypothalamus', 'Thyroid gland', 'Sympathetic trunk', 'Lateral spinothalamic tract', 'Femoral nerve', 'Rectus femoris muscle', 'Vastus lateralis muscle'],
    items: [
      { label: 'Hypothalamus', refs: ['Hypothalamus'], fact: 'The thermostat: its preoptic area compares the core temperature with a set point near 37 °C and drives sweating, the skin\'s vessels and shivering. Pyrogens act here, through prostaglandin E2, to raise the set point in a fever.', inside: true },
      { label: 'Lateral spinothalamic tract', refs: ['Lateral spinothalamic tract'], fact: 'Carries pain and temperature from the skin up the cord, on the side opposite the skin it came from (its fibres cross near where they enter).', inside: true },
      { label: 'Sympathetic trunk', refs: ['Sympathetic trunk'], fact: 'Its chain of ganglia sends fibres to the skin: cholinergic ones to the sweat glands (acetylcholine on M3 receptors) and for active vasodilation, noradrenergic ones that constrict the arterioles and raise the hairs.', inside: true },
      { label: 'Thigh muscles (quadriceps)', refs: ['Rectus femoris muscle', 'Vastus lateralis muscle'], fact: 'Large skeletal muscles that shiver in the cold, or in the chills of a rising fever: involuntary rhythmic contractions that use more energy and so make more heat.', inside: true },
      { label: 'Thyroid gland', refs: ['Thyroid gland'], fact: 'In a lasting cold, TRH and TSH make it release T3 and T4, which raise the basal metabolic rate and heat production in every cell (the calorigenic effect): slow, over weeks.', inside: true },
      { label: 'Fingers and toes (skin)', refs: ['Regions of digits of hand.g', 'Regions of digits of foot.g'], fact: 'In the cold their arterioles constrict most, so they pale first (and freeze first); in the heat their blood flow rises and they give off heat.' },
      { label: 'Skin between the shoulder blades', refs: ['Interscapular region'], fact: 'Under it a newborn keeps brown fat, whose UCP1 lets the mitochondria burn fuel without making ATP: non-shivering heat. It regresses with age; an adult keeps little.', view: [0, 0.1, -1] },
    ],
    motion: { key: 'body:thermo:fever', loop: true, phases: [] },
  },
  {
    // lymph from the tissues back to the blood, asked on the phase-by-phase state (bodymotion/lymph.ts)
    key: 'lymphflow', label: 'Lymph: tissues back to the blood', view: FRONT, ghost: ['integumentary'],
    scene: ['sys:lymphatic', 'Internal jugular vein', 'Left subclavian vein', 'Right subclavian vein', 'Thoracic aorta'],
    items: [
      { label: 'Inguinal lymph nodes', refs: ['Inguinal nodes.g'], fact: 'Receive the lymph of the leg (and of the lower belly wall and the perineum) and filter it before it goes on to the iliac nodes.', inside: true },
      { label: 'Axillary lymph nodes', refs: ['Axillary nodes.g'], fact: 'Filter the lymph of the arm and the chest wall, the breast included; their lymph goes on to the subclavian trunk.', inside: true },
      { label: 'Cervical lymph nodes', refs: ['Lymph nodes of neck.g'], fact: 'Filter the lymph of the head and neck before it reaches the jugular trunk and the venous angle.', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Mesenteric lymph nodes', refs: ['Juxta-intestinal mesenteric nodes', 'Central superior mesenteric nodes'], fact: 'Filter the lymph of the small intestine: after a fatty meal it is milky chyle, carrying chylomicrons from the lacteals.', inside: true },
      { label: 'Left subclavian vein', refs: ['Left subclavian vein'], fact: 'At its junction with the left internal jugular vein (the left venous angle) the thoracic duct pours in the lymph of the lower body and the left upper body.' },
      { label: 'Right subclavian vein', refs: ['Right subclavian vein'], fact: 'At its junction with the right internal jugular vein the right lymphatic duct returns the lymph of the right arm, the right side of the head and the right chest.' },
      { label: 'Thoracic aorta', refs: ['Thoracic aorta'], fact: 'The thoracic duct climbs the posterior mediastinum beside it, between it and the azygos vein, after leaving the cisterna chyli.' },
    ],
    motion: { key: 'body:lymph:phases', loop: true, phases: [] },
  },
  {
    key: 'lobes', label: 'Brain: lobes and surface', view: LEFT,
    scene: ['Brain.g'],
    items: [
      { label: 'Frontal lobe', refs: ['Frontal lobe.g'], fact: 'Planning, judgement, impulse control and voluntary movement. The prefrontal cortex and, usually on the left, Broca\'s area for producing speech are here.' },
      { label: 'Parietal lobe', refs: ['Parietal lobe.g'], fact: 'Processes touch, pressure, temperature and pain from the body, and spatial awareness.' },
      { label: 'Temporal lobe', refs: ['Temporal lobe.g'], fact: 'Hearing, understanding language (Wernicke\'s area, usually on the left), and, deeper in, memory and emotion.' },
      { label: 'Occipital lobe', refs: ['Occipital lobe.g'], fact: 'Vision: the primary visual cortex is at the back of the brain.', view: [0.8, 0.1, -0.7] },
      { label: 'Cerebellum', refs: ['Cerebellum.g'], fact: 'Coordinates movement, posture and balance. Alcohol impairs it, giving clumsiness and slurred speech.', view: [0.8, -0.1, -0.7] },
      { label: 'Precentral gyrus (primary motor cortex)', refs: ['Precentral gyrus'], fact: 'The strip of frontal cortex just in front of the central sulcus. It sends the commands for voluntary movement, laid out as a map of the body.' },
      { label: 'Postcentral gyrus (primary somatosensory cortex)', refs: ['Postcentral gyrus'], fact: 'The strip of parietal cortex just behind the central sulcus. It receives touch from the body, laid out as a map in which the hands and lips take the most room.' },
      { label: 'Pons', refs: ['Pons'], fact: 'The bulge of the brainstem between the midbrain and the medulla. It relays between the cortex and the cerebellum and takes part in sleep and breathing.', view: [0.5, -0.5, 0.7] },
      { label: 'Medulla oblongata', refs: ['Medulla oblongata+'], fact: 'The lowest part of the brainstem, continuous with the spinal cord. It runs breathing, heart rate and blood pressure: damage to these centres on both sides can be fatal.', view: [0.5, -0.5, 0.7] },
    ],
  },
  {
    key: 'midline', label: 'Brain: cut down the middle', view: LEFT,
    scene: ['Brain.g@r', 'Brain.g@m', 'Hypophysis.g', 'Pineal gland'],
    items: [
      { label: 'Corpus callosum', refs: ['Corpus callosum'], fact: 'The thick band of nerve fibres that joins the two hemispheres. When it is cut ("split brain"), each half works without knowing what the other sees.', hide: HALF_OFF },
      { label: 'Thalamus', refs: ['Thalamus@r'], fact: 'The relay station for the senses: every sense except smell passes through here on its way to the cortex.', hide: HALF_OFF },
      { label: 'Hypothalamus', refs: ['Hypothalamus'], fact: 'Keeps the body in balance: hunger, thirst, temperature, sex drive. It controls the pituitary, and so links the nervous system to the endocrine system.', hide: HALF_OFF },
      { label: 'Pituitary gland', refs: ['Hypophysis.g'], fact: 'The "master gland" hanging under the hypothalamus. Its front part releases FSH, LH, ACTH, TSH, prolactin and growth hormone; its back part releases ADH and oxytocin.', hide: HALF_OFF },
      { label: 'Pineal gland', refs: ['Pineal gland'], fact: 'Releases melatonin in the dark, setting the daily (circadian) rhythm.', hide: HALF_OFF, inside: true },
      { label: 'Midbrain', refs: ['Midbrain@r', 'Midbrain.g@r'], fact: 'The top of the brainstem. Its colliculi drive reflexes to sights and sounds, and the substantia nigra, which makes dopamine, is here.', hide: HALF_OFF },
      { label: 'Superior colliculus', refs: ['Superior colliculus@r'], fact: 'The upper pair of bumps on the back of the midbrain: reflexes to things seen, such as turning the eyes towards a flash.', hide: HALF_OFF, view: [0.7, 0.3, -0.7] },
      { label: 'Inferior colliculus', refs: ['Inferior colliculus@r'], fact: 'The lower pair of bumps on the back of the midbrain: reflexes to sounds, such as startling at a bang.', hide: HALF_OFF, view: [0.7, 0.3, -0.7] },
      { label: 'Pons', refs: ['Pons@r'], fact: 'The bulge of the brainstem below the midbrain. It relays between the cortex and the cerebellum.', hide: HALF_OFF },
      { label: 'Medulla oblongata', refs: ['Medulla oblongata+@r'], fact: 'The lowest part of the brainstem: the centres for breathing, heart rate and blood pressure, and reflexes such as swallowing and vomiting.', hide: HALF_OFF },
      { label: 'Cerebellum', refs: ['Cerebellum.g@r'], fact: 'The "little brain" behind the brainstem: balance and the fine timing of movement.', hide: HALF_OFF },
      { label: 'Optic chiasm', refs: ['Optic chiasm'], fact: 'Where the nerves from the two eyes meet. Fibres from the nasal half of each retina cross here, so each side of the brain sees the opposite half of the visual field.', hide: HALF_OFF, view: [0.8, -0.3, 0.6] },
    ],
  },
  {
    key: 'deep', label: 'Brain: limbic system and basal ganglia', view: [0.8, 0.45, 0.6],
    scene: ['Diencephalon.g', 'Brainstem.g', 'Corpus striatum.g', 'Hippocampus', 'Amygdaloid body', 'Fornix', 'Mamillary body', 'Cerebellum.g'],
    items: [
      { label: 'Hippocampus', refs: ['Hippocampus'], fact: 'Turns short-term memories into long-term ones. Damage leaves old memories intact but stops new ones forming (anterograde amnesia).' },
      { label: 'Amygdala', refs: ['Amygdaloid body'], fact: 'Fear, aggression and the emotional weight of memories. It lies deep in the front of the temporal lobe, just in front of the hippocampus.' },
      { label: 'Thalamus', refs: ['Thalamus'], fact: 'The paired relay station at the centre of the brain: sensory signals, except smell, are sorted here and sent on to the cortex.' },
      { label: 'Hypothalamus', refs: ['Hypothalamus'], fact: 'Below the thalamus. It drives feeding, fighting, fleeing and sexual behaviour, and releases the hormones that control the pituitary.', view: [0.6, -0.4, 0.8] },
      { label: 'Basal ganglia', refs: ['Corpus striatum.g'], fact: 'A group of nuclei that make movement smooth and help start it. The loss of dopamine input to them causes Parkinson\'s disease.' },
      { label: 'Fornix', refs: ['Fornix'], fact: 'The arch of fibres that carries output from the hippocampus to the mamillary bodies: part of the limbic circuit for memory.' },
      { label: 'Lateral geniculate nucleus', refs: ['Lateral geniculate body'], fact: 'The part of the thalamus that relays vision: fibres from the optic tract end here, and the next neurons run to the visual cortex.', view: [0.6, -0.3, -0.8] },
      { label: 'Medial geniculate nucleus', refs: ['Medial geniculate body'], fact: 'The part of the thalamus that relays hearing on its way to the auditory cortex.', view: [0.6, -0.3, -0.8] },
    ],
  },
  {
    key: 'eye', label: 'Eye', view: [-0.55, 0.2, 1],
    scene: ['Eyeball.g@r', 'Optic nerve (II)@r', 'Optic chiasm', 'Optic tract@r'],
    items: [
      { label: 'Cornea', refs: ['Cornea@r'], fact: 'The clear window at the front. It does most of the bending of light: more than the lens does.' },
      { label: 'Sclera', refs: ['Sclera@r'], fact: 'The tough white coat that gives the eyeball its shape and protects it.', view: [-1, 0.3, 0.2] },
      { label: 'Aqueous humour', refs: ['Aqueous humour@r'], fact: 'The watery fluid in front of the lens. It is made behind the iris, flows through the pupil and drains at the edge of the cornea; if it cannot drain, the pressure in the eye rises.', hide: ['Cornea@r'], inside: true },
      { label: 'Iris', refs: ['Iris@r'], fact: 'The coloured ring of muscle that sets the size of the pupil: parasympathetic input narrows it, sympathetic input widens it.', hide: ['Cornea@r', 'Aqueous humour@r'], inside: true },
      { label: 'Lens', refs: ['Lens@r'], fact: 'Fine-tunes the focus. It rounds up for near objects and is pulled flat for far ones, so that the image is sharp on the retina (accommodation).', hide: ['Cornea@r', 'Iris@r', 'Aqueous humour@r'], view: [-0.5, 0.2, 1], inside: true },
      { label: 'Ciliary muscle', refs: ['Ciliary muscle@r'], fact: 'A ring of smooth muscle round the lens. When it contracts, the fibres holding the lens go slack and the lens rounds up, to focus on something near.', hide: ['Sclera@r', 'Cornea@r', 'Ciliary body@r'], view: [-0.9, 0.3, 0.5], inside: true },
      { label: 'Zonular fibres (suspensory ligament)', refs: ['Zonular fibres@r'], fact: 'Fine threads that sling the lens from the ring of muscle around it. Taut, they pull the lens flat for distance; slack, they let it round up.', hide: ['Cornea@r', 'Iris@r', 'Aqueous humour@r', 'Sclera@r', 'Ciliary body@r', 'Ciliary muscle@r', 'Ciliary processes@r'], view: [-0.5, 0.2, 1], inside: true },
      { label: 'Choroid', refs: ['Choroid@r'], fact: 'The dark, vascular coat between the white of the eye and the retina. Its vessels feed the rods and cones, and its pigment absorbs stray light.', hide: ['Sclera@r'], view: [-0.7, 0.3, -0.8], inside: true },
      { label: 'Retina', refs: ['Retina@r'], fact: 'The layer of photoreceptors at the back. Rods work in dim light without colour; cones give colour and detail.', hide: ['Sclera@r', 'Choroid@r'], view: [-0.7, 0.3, -0.8], inside: true },
      { label: 'Macula', refs: ['Macula lutea@r'], fact: 'The yellowish spot at the centre of the retina, on the line of sight: the part used for detailed central vision.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r'], view: [-0.5, 0.2, -1], inside: true },
      { label: 'Fovea', refs: ['Fovea centralis@r'], fact: 'The pit at the very centre of gaze: cones packed most tightly, with no rods at all in its central floor (the foveola), each with nearly its own line to the brain. Vision is sharpest here.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r', 'Macula lutea@r'], view: [-0.5, 0.2, -1], inside: true },
      { label: 'Optic disc (blind spot)', refs: ['Optic disc@r'], fact: 'Where the axons of the ganglion cells leave the eye and the retinal vessels enter. There are no rods or cones here, so nothing is seen at this spot.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r', 'Optic nerve (II)@r'], view: [-0.5, 0.2, -1], inside: true },
      { label: 'Vitreous body', refs: ['Vitreous body@r'], fact: 'The clear gel that fills the eyeball behind the lens and keeps the retina pressed in place.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r', 'Macula lutea@r', 'Fovea centralis@r', 'Optic disc@r'], view: [-0.7, 0.3, -0.8], inside: true },
      { label: 'Optic nerve', refs: ['Optic nerve (II)@r'], fact: 'The axons of the retinal ganglion cells, about a million of them, on their way from the eye to the brain. It is a tract of the brain, myelinated by oligodendrocytes.', view: [-0.6, 0.6, -0.6] },
      { label: 'Optic chiasm', refs: ['Optic chiasm'], fact: 'The crossing just above the pituitary where fibres from the nasal half of each retina change sides.', view: [-0.3, 0.9, -0.3] },
    ],
  },
  {
    key: 'ear', label: 'Ear', view: [-1, 0.15, 0.55],
    scene: ['Auditory ossicles.g@r', 'Tympanic membrane@r', 'Auditory tube@r', 'Inner ear.g@r', 'Vestibulocochlear nerve (VIII)@r'],
    items: [
      { label: 'Tympanic membrane (eardrum)', refs: ['Tympanic membrane@r'], fact: 'Vibrates when sound waves reach the end of the ear canal, and passes the vibration to the first of the three little bones.' },
      { label: 'Malleus', refs: ['Malleus@r'], fact: 'The first of the three ossicles (the "hammer"), attached to the eardrum.' },
      { label: 'Incus', refs: ['Incus@r'], fact: 'The middle one of the three ossicles (the "anvil").' },
      { label: 'Stapes', refs: ['Stapes@r'], fact: 'The last and smallest ossicle (the "stirrup"). Its footplate pushes on the oval window, passing the amplified vibration to the fluid of the inner ear.' },
      { label: 'Cochlea', refs: ['Cochlea@r'], fact: 'The coiled organ of hearing. Hair cells on its basilar membrane turn vibration into nerve signals: high pitches near the base, low pitches near the tip.' },
      { label: 'Semicircular canals', refs: ['Anterior semicircular canal@r', 'Posterior semicircular canal@r', 'Lateral semicircular canal@r'], fact: 'Three loops at right angles. Fluid moving in them when the head turns signals rotation: part of the sense of balance.' },
      { label: 'Vestibule', refs: ['Vestibule@r'], fact: 'The chamber between the cochlea and the canals. Its utricle and saccule sense straight-line acceleration and the pull of gravity.' },
      { label: 'Auditory (Eustachian) tube', refs: ['Auditory tube@r'], fact: 'Joins the middle ear to the throat and evens out the air pressure on the two sides of the eardrum.' },
      { label: 'Vestibulocochlear nerve', refs: ['Vestibulocochlear nerve (VIII)@r'], fact: 'Cranial nerve VIII: carries hearing and balance signals from the inner ear to the brainstem.' },
    ],
  },
  // the motions of the senses (bodymotion/vision.ts, hearing.ts), asked on their phases
  {
    key: 'vision', label: 'Vision: focusing near and far', view: [-1, 0.15, 0.25],
    scene: ['Eyeball.g@r', 'Optic nerve (II)@r'],
    items: [
      { label: 'Lens', refs: ['Lens@r'], fact: 'Rounds up when the eye looks at something near: about a third of a millimetre thicker at a young adult\'s near point, its front moving forwards into the anterior chamber.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r'], inside: true },
      { label: 'Ciliary muscle', refs: ['Ciliary muscle@r'], fact: 'Smooth muscle under parasympathetic control (oculomotor nerve, through a ganglion behind the eye). Its contraction narrows the ring round the lens, which slackens the threads holding it.', hide: ['Sclera@r', 'Cornea@r', 'Ciliary body@r'], view: [-0.9, 0.3, 0.5], inside: true },
      { label: 'Zonular fibres', refs: ['Zonular fibres@r'], fact: 'Taut when the eye looks far, pulling the lens flat; slack when the ring of muscle contracts, letting the elastic lens round up.', hide: ['Cornea@r', 'Iris@r', 'Aqueous humour@r', 'Sclera@r'], inside: true },
      { label: 'Iris', refs: ['Iris@r'], fact: 'Its sphincter narrows the pupil both in bright light and when looking near (with convergence and accommodation: the near triad).', hide: ['Cornea@r', 'Aqueous humour@r'], inside: true },
      { label: 'Cornea', refs: ['Cornea@r'], fact: 'Does about two thirds of the eye\'s focusing, but its power is fixed: it cannot change for near objects.' },
      { label: 'Fovea', refs: ['Fovea centralis@r'], fact: 'Where the rays from the object looked at are brought together when the eye is in focus; a near image falls behind it until the lens rounds up.', hide: ['Sclera@r', 'Choroid@r', 'Retina@r', 'Macula lutea@r'], view: [-0.5, 0.2, -1], inside: true },
    ],
    motion: { key: 'body:vision:focus', loop: true, phases: [] },
  },
  {
    key: 'visualpath', label: 'Vision: the pathway to the cortex', view: [0.1, 1, 0.35],
    scene: ['Eyeball.g', 'Optic nerve (II)', 'Optic chiasm', 'Optic tract', 'Lateral geniculate body', 'Accessory nucleus of oculomotor nerve', 'Oculomotor nerve (III)', 'Calcarine sulcus', 'Cuneus', 'Lingual gyrus'],
    items: [
      { label: 'Optic chiasm', refs: ['Optic chiasm'], fact: 'Where the fibres from the nasal half of each retina change sides; pressed from below by a pituitary tumour, both outer halves of the visual field are lost (bitemporal hemianopia).', view: [0, -1, 0.3] },
      { label: 'Optic tract', refs: ['Optic tract'], fact: 'Behind the crossing, each one carries the opposite half of the visual field from both eyes; cut on one side, the same half of the field is lost in both eyes (homonymous hemianopia).', view: [0, -1, 0.3] },
      { label: 'Lateral geniculate body', refs: ['Lateral geniculate body'], fact: 'The thalamic relay of vision: most fibres of the optic tract end here, and its neurons send the optic radiation to the occipital lobe.', view: [0.2, -0.8, -0.5] },
      { label: 'Primary visual cortex (calcarine sulcus)', refs: ['Calcarine sulcus'], fact: 'On the medial face of the occipital lobe: each side sees the opposite half of what the eyes see, with the fovea given a disproportionately large area.', view: [0.9, 0.2, -0.5] },
      { label: 'Edinger–Westphal nucleus', refs: ['Accessory nucleus of oculomotor nerve'], fact: 'Parasympathetic nucleus in the midbrain: driven from both sides by the pretectal nuclei, it narrows both pupils when one eye is lit, and contracts the ciliary muscle for near vision.', view: [0, 0.6, -1] },
      { label: 'Oculomotor nerve (III)', refs: ['Oculomotor nerve (III)'], fact: 'The efferent limb of the pupillary light reflex and of accommodation: its parasympathetic fibres synapse in the ciliary ganglion behind the eye.', view: [0.3, -1, 0.3] },
    ],
    motion: { key: 'body:visualpath:fields', loop: true, phases: [] },
  },
  {
    key: 'hearing', label: 'Hearing: sound into the cochlea', view: [-1, 0.25, 0.2],
    scene: ['Auditory ossicles.g@r', 'Tympanic membrane@r', 'Auditory tube@r', 'Inner ear.g@r', 'Vestibulocochlear nerve (VIII)@r'],
    items: [
      { label: 'Tympanic membrane', refs: ['Tympanic membrane@r'], fact: 'About 69 mm² in area, some twenty times the area of the footplate it drives: concentrating the force on the smaller area raises the pressure about twentyfold (≈ 26 dB).' },
      { label: 'Malleus', refs: ['Malleus@r'], fact: 'Its handle is bound into the eardrum; it turns with the next bone as one lever, about an axis through its anterior process.' },
      { label: 'Incus', refs: ['Incus@r'], fact: 'Its long process is shorter than the handle of the first bone, so the lever gains force (about 1.3 : 1, ≈ 2 dB).' },
      { label: 'Stapes', refs: ['Stapes@r'], fact: 'Rocks in and out of the oval window, setting the perilymph of the scala vestibuli moving.', view: [0.2, 0.35, 1] },
      { label: 'Cochlea', refs: ['Cochlea@r'], fact: 'A travelling wave runs along its basilar membrane from the base and peaks at a place set by the pitch: high near the base, low towards the apex.', view: [0.3, 0.5, 1] },
      { label: 'Lateral semicircular canal', refs: ['Lateral semicircular canal@r'], fact: 'Nearly horizontal: turning the head makes its fluid lag and bend the cupula in its ampulla, and its nerve fires faster for a turn towards its own side.' },
    ],
    motion: { key: 'body:hearing:sound', loop: true, phases: [] },
  },
  {
    key: 'auditorypath', label: 'Hearing: the auditory pathway', view: [0.15, 0.45, -1],
    scene: ['Inner ear.g', 'Vestibulocochlear nerve (VIII)', 'Anterior cochlear nucleus', 'Posterior cochlear nucleus', 'Inferior colliculus', 'Medial geniculate body', 'Transverse temporal gyri'],
    items: [
      { label: 'Vestibulocochlear nerve (VIII)', refs: ['Vestibulocochlear nerve (VIII)'], fact: 'Carries the axons of the spiral ganglion into the brainstem at the junction of the pons and medulla; damaged, it deafens that ear alone.' },
      { label: 'Cochlear nuclei', refs: ['Anterior cochlear nucleus', 'Posterior cochlear nucleus'], fact: 'The first synapse of the auditory pathway, on the same side as the ear; from here fibres go to the superior olives of both sides.', view: [0.2, 0.3, -1] },
      { label: 'Inferior colliculus', refs: ['Inferior colliculus'], fact: 'Midbrain station of hearing, reached by the lateral lemniscus mostly from the opposite ear; it also drives reflex turns of the head towards a sound.', view: [0.1, 0.5, -1] },
      { label: 'Medial geniculate body', refs: ['Medial geniculate body'], fact: 'The thalamic relay of hearing, beside the relay of vision; it projects through the acoustic radiation to the temporal lobe.', view: [0.4, -0.5, -0.8] },
      { label: 'Primary auditory cortex (transverse temporal gyri)', refs: ['Transverse temporal gyri'], fact: 'Heschl\'s gyri on the upper surface of the temporal lobe: they keep the place map of pitch, and each receives both ears, so a lesion on one side deafens neither ear.', view: [0.3, 1, -0.2] },
    ],
    motion: { key: 'body:auditorypath:path', loop: true, phases: [] },
  },
  {
    // hearing loss and the tuning-fork tests (bodymotion/hearing.ts, auditorypath state tests), asked on its phases
    key: 'hearingloss', label: 'Hearing loss: conductive or sensorineural (Rinne, Weber)', view: [0, 0.25, 1],
    scene: ['Auditory ossicles.g', 'Tympanic membrane', 'Inner ear.g', 'Vestibulocochlear nerve (VIII)'],
    items: [
      { label: 'Stapes', refs: ['Stapes@r'], fact: 'Fixed in the oval window by otosclerosis, it stops sound carried through the air: a fork on the mastoid is then heard longer than beside the ear (a negative Rinne).', view: [0.2, 0.35, 1] },
      { label: 'Cochlea', refs: ['Cochlea@r'], fact: 'Damaged, it gives a sensorineural loss: air conduction still beats bone (a positive Rinne), but a fork on top of the head sounds louder in the other ear.', view: [0.3, 0.5, 1] },
      { label: 'Tympanic membrane', refs: ['Tympanic membrane@r'], fact: 'With fluid behind it (otitis media with effusion) the ear has a conductive loss, and a fork on top of the head usually sounds louder on that side (Weber).' },
      { label: 'Vestibulocochlear nerve (VIII)', refs: ['Vestibulocochlear nerve (VIII)@r'], fact: 'Its damage, like the inner ear\'s, is a sensorineural loss: the Weber test is heard on the other side, and the Rinne stays positive.' },
    ],
    motion: { key: 'body:auditorypath:tests', loop: true, phases: [] },
  },
  {
    // the audiogram (bodymotion/audiogram.ts, auditorypath state audiogram): "which hearing loss is this?" on its five ears,
    // each stopped at the end of its panel so that its whole audiogram is drawn; the facts quote the state's rules (Merck,
    // Hearing Loss; Salmon et al., Audiogram Interpretation; Carhart 1971)
    key: 'audiogram', label: 'Hearing loss: reading an audiogram', view: [0, 0.25, 1],
    scene: ['Auditory ossicles.g', 'Tympanic membrane', 'Inner ear.g', 'Vestibulocochlear nerve (VIII)'],
    items: [
      { label: 'Cochlea (high pitches at its base)', refs: ['Cochlea@r'], fact: 'Where the high pitches are heard, at the end nearest the middle ear: lost first with age and with noise, so both air and bone thresholds fall at the right of the audiogram (a slope down after 2 kHz with age, a notch at 4 kHz with noise) with no gap between them.', view: [0.3, 0.5, 1] },
      { label: 'Stapes', refs: ['Stapes@r'], fact: 'Fixed in the oval window, it blocks sound through the air but not through bone: air thresholds fall and bone stays near normal, an air–bone gap, with a small dip of bone around 2 kHz (the Carhart notch).', view: [0.2, 0.35, 1] },
      { label: 'Tympanic membrane', refs: ['Tympanic membrane@r'], fact: 'With fluid behind it, the air thresholds fall across the pitches while bone, which bypasses the middle ear, stays normal: an air–bone gap, the mark of a conductive loss.' },
      { label: 'Vestibulocochlear nerve (VIII)', refs: ['Vestibulocochlear nerve (VIII)@r'], fact: 'Damaged (as by a tumour on it), it gives a sensorineural loss: air and bone thresholds fall together, with no gap between them.' },
    ],
    motion: { key: 'body:auditorypath:audiogram', loop: true, phases: [], ask: 4, unordered: true, what: 'hearing loss', within: 0.97, end: AUDIOGRAM_END },
  },
  {
    // a lumbar puncture and what the fluid shows (bodymotion/csf.ts, lumbar), asked on its phases
    key: 'lumbarpuncture', label: 'Lumbar puncture: where, and reading the CSF', view: [1, 0.15, -0.35],
    scene: ['Vertebra T12', 'Vertebra L1', 'Vertebra L2', 'Vertebra L3', 'Vertebra L4', 'Vertebra L5', 'Intervertebral disc L3-L4', 'Intervertebral disc L4-L5', 'Cauda equina', 'Central canal', 'Anterior horn of spinal cord', 'Posterior horn of spinal cord'],
    items: [
      { label: 'Cauda equina', refs: ['Cauda equina'], fact: 'Roots floating in the fluid below the end of the cord: the needle between L3 and L4 pushes them aside instead of piercing the cord.' },
      { label: 'Spinal cord', refs: ['Anterior horn of spinal cord', 'Posterior horn of spinal cord', 'Central canal'], fact: 'Ends at about the level of L1–L2 in adults, which is why the needle goes in lower down.', inside: true },
      { label: 'Fourth lumbar vertebra (L4)', refs: ['Vertebra L4'], fact: 'Its spinous process lies on the line between the iliac crests: the landmark for the level of the needle, which goes in just above or just below it.' },
      { label: 'Intervertebral disc L3–L4', refs: ['Intervertebral disc L3-L4'], fact: 'Lies in front of the canal at the usual level of the tap: the needle passes between the spinous processes behind it and stops in the fluid well short of it.', inside: true },
    ],
    motion: { key: 'body:lumbar:tap', loop: true, phases: [] },
  },
  {
    // sleep stages and the EEG (bodymotion/sleep.ts, state stages), asked on its phases
    key: 'sleep', label: 'Sleep: stages, EEG waves and REM', view: [1, 0.25, 0.45],
    scene: ['Thalamus', 'Hypothalamus', 'Pineal gland', 'Brainstem.g', 'Optic chiasm', 'Eyeball.g'],
    items: [
      { label: 'Thalamus', refs: ['Thalamus'], fact: 'Its reticular nucleus, in a loop with the cortex, makes the 10–15 Hz bursts (sleep spindles) of stage N2.', inside: true },
      { label: 'Pons', refs: ['Pons'], fact: 'Its dorsal part drives REM sleep and the slack muscles of REM, inhibiting the cord\'s motor neurons through the medulla.' },
      { label: 'Pineal gland', refs: ['Pineal gland'], fact: 'Makes melatonin in the dark, driven by the master clock that sits above the optic chiasm.', inside: true },
      { label: 'Hypothalamus', refs: ['Hypothalamus'], fact: 'Holds the master clock, the suprachiasmatic nucleus, set each day by light from the retina: it times sleep and waking.' },
      { label: 'Eyes', refs: ['Eyeball.g'], fact: 'Dart under the closed lids in the stage whose EEG looks most like waking, while the rest of the body\'s muscles are slack.' },
    ],
    motion: { key: 'body:sleep:stages', loop: true, phases: [] },
  },
  {
    // obstructive and central sleep apnoea (bodymotion/sleep.ts, state apnoea), asked on its phases; the facts quote its
    // sources (Slowik et al. and Rana and Sankari, StatPearls; Merck, Obstructive Sleep Apnea)
    key: 'apnoea', label: 'Sleep apnoea: obstructive or central', view: [1, 0.1, 0.25],
    scene: ['Soft palate', 'Uvula of palate', 'Oropharynx', 'Tongue', 'Medulla oblongata', 'Pons'],
    items: [
      { label: 'Soft palate', refs: ['Soft palate'], fact: 'Loses its tone in sleep and falls back against the throat: airflow stops while the chest and belly keep heaving against the blockage, an obstructive apnoea, until the sleeper rouses with a snort.' },
      { label: 'Oropharynx', refs: ['Oropharynx'], fact: 'The stretch of throat behind the mouth, one of the two places (with the one behind the nose) where the airway collapses in obstructive sleep apnoea; air under pressure through a mask (CPAP) splints it open.', inside: true },
      { label: 'Medulla oblongata', refs: ['Medulla oblongata'], fact: 'With the pons it holds the rhythm generator of breathing; when its drive fades in sleep (heart failure, opioids, a stroke) there is no effort and no airflow: a central apnoea.' },
      { label: 'Tongue', refs: ['Tongue'], fact: 'Slack in sleep, it can sag back towards the throat and narrow the airway, worse lying on the back; an oral appliance that brings the jaw forward pulls it clear.' },
      { label: 'Pons', refs: ['Pons'], fact: 'Shares with the medulla the brainstem\'s drive to breathe: in central apnoea that drive waxes and wanes, and in heart failure the breaths grow and shrink in cycles (Cheyne–Stokes breathing).' },
    ],
    motion: { key: 'body:sleep:apnoea', loop: true, phases: [] },
  },
  {
    // the diffuse neurotransmitter systems (bodymotion/modulators.ts), asked on its phases
    key: 'neurotransmitters', label: 'Neurotransmitter systems: dopamine, serotonin, noradrenaline, ACh', view: [0.85, 0.3, 0.6],
    scene: ['Brainstem.g', 'Thalamus', 'Hypothalamus', 'Hypophysis.g', 'Caudate nucleus', 'Putamen', 'Globus pallidus', 'Septal nuclei', 'Hippocampus', 'Superior frontal gyrus'],
    items: [
      { label: 'Putamen', refs: ['Putamen'], fact: 'Main target of the nigrostriatal dopamine pathway: when the substantia nigra\'s neurons die, the motor deficits of Parkinson disease follow.' },
      { label: 'Caudate nucleus', refs: ['Caudate nucleus'], fact: 'Part of the striatum; where its head meets the putamen lies the nucleus accumbens, the target of mesolimbic dopamine (reward, addiction).' },
      { label: 'Prefrontal cortex', refs: ['Superior frontal gyrus'], fact: 'Reached by mesocortical dopamine from the ventral tegmental area; too little of it goes with the negative symptoms and poor working memory of schizophrenia.' },
      { label: 'Pons', refs: ['Pons'], fact: 'Holds the locus coeruleus, the source of the brain\'s noradrenaline: arousal, wakefulness and attention.' },
      { label: 'Septal nuclei', refs: ['Septal nuclei'], fact: 'The medial septum here sends acetylcholine to the hippocampus; with the nucleus basalis (to the cortex) it is the basal forebrain cholinergic system that wastes in Alzheimer disease.', inside: true },
      { label: 'Hypothalamus', refs: ['Hypothalamus'], fact: 'Its tuberoinfundibular dopamine, carried to the pituitary, holds prolactin down: so drugs that block D2 receptors raise prolactin.' },
    ],
    motion: { key: 'body:modulators:systems', loop: true, phases: [] },
  },
  {
    // language areas and the aphasias (bodymotion/language.ts), asked on its phases. Areas and aphasias: Le et al., Aphasia; Lui and Wroten, Wernicke
    // Aphasia; Stinnett et al., Neuroanatomy, Broca Area; Acharya et al., Conduction Aphasia (StatPearls abstracts, read through Europe PMC)
    key: 'language', label: 'Language: Broca, Wernicke and the aphasias', view: [1, 0.15, 0.05],
    scene: ['Opercular part of inferior frontal gyrus@l', 'Triangular part of inferior frontal gyrus@l', 'Precentral gyrus@l', 'Supramarginal gyrus@l', 'Angular gyrus@l', 'Superior temporal gyrus (Lateral part)@l', 'Temporal plane@l', 'Transverse temporal gyri@l', 'Middle temporal gyrus@l', 'Middle frontal gyrus@l'],
    items: [
      { label: 'Broca\'s area (opercular and triangular parts of the inferior frontal gyrus)', refs: ['Opercular part of inferior frontal gyrus@l', 'Triangular part of inferior frontal gyrus@l'], fact: 'Brodmann areas 44 and 45 of the dominant hemisphere: damaged, speech becomes slow, effortful and telegraphic while comprehension is kept (an expressive, non-fluent aphasia).' },
      // (the atlas has the gyrus as one mesh, so the quiz can light only the whole of it: the label says which part is the area, as the state's spot on its hindmost part shows)
      { label: 'Superior temporal gyrus (its back end is Wernicke\'s area)', refs: ['Superior temporal gyrus (Lateral part)@l'], fact: 'Only the back end of this gyrus, in Brodmann area 22 behind the primary auditory cortex, is the receptive language area, not the whole gyrus: damaged there, speech stays fluent but makes little sense, comprehension and repetition fail, and the patient often does not notice the errors.' },
      { label: 'Supramarginal gyrus', refs: ['Supramarginal gyrus@l'], fact: 'Curves round the end of the lateral fissure; under it runs the tract joining the receptive and expressive language areas, and a lesion here leaves speech fluent and comprehension good but repetition poor (conduction aphasia).' },
      { label: 'Angular gyrus', refs: ['Angular gyrus@l'], fact: 'Relays written language from the visual cortex towards the receptive language area: reading passes through it.' },
      { label: 'Primary auditory cortex (transverse temporal gyri)', refs: ['Transverse temporal gyri@l'], fact: 'Receives spoken language first, hidden in the lateral fissure, and passes it back to the receptive language area beside it.', view: [0.3, 1, -0.2] },
    ],
    motion: { key: 'body:language:areas', loop: true, phases: [] },
  },
  {
    key: 'endocrine', label: 'Endocrine glands', view: FRONT, ghost: ['integumentary'],
    scene: ['Endocrine glands.g', 'Hypothalamus', 'Pancreas+', 'Testis', 'Ovary', 'Thymus.g'],
    items: [
      { label: 'Hypothalamus', refs: ['Hypothalamus'], fact: 'Part of the brain that controls the pituitary. It sends releasing hormones to the front lobe through portal vessels, and makes the ADH and oxytocin that the back lobe releases.', view: [0.8, 0.1, 0.6] },
      { label: 'Anterior pituitary', refs: ['Adenohypophysis'], fact: 'Makes and releases FSH, LH, ACTH, TSH, prolactin, endorphins and growth hormone under the control of hormones from the hypothalamus (most are released by them; prolactin is chiefly held back, by dopamine).', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Posterior pituitary', refs: ['Neurohypophysis'], fact: 'Makes no hormones of its own: it stores and releases ADH (vasopressin) and oxytocin, which are made by neurons whose axons end here.', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Pineal gland', refs: ['Pineal gland'], fact: 'Releases melatonin, which follows the light and dark of the day.', view: [0.8, 0.1, -0.6], inside: true },
      { label: 'Thyroid gland', refs: ['Thyroid gland'], fact: 'Makes T3 and T4, which raise the metabolic rate and need iodine, and calcitonin, which lowers blood calcium.' },
      { label: 'Parathyroid glands', refs: ['Superior parathyroid gland', 'Inferior parathyroid gland'], fact: 'Four small glands that release PTH, which raises blood calcium: bone is broken down, the kidney keeps calcium and activates vitamin D.', view: BACK, inside: true },
      { label: 'Adrenal glands', refs: ['Suprarenal gland'], fact: 'One on top of each kidney. The cortex makes cortisol, aldosterone and sex hormones (steroids); the medulla makes epinephrine and norepinephrine.' },
      { label: 'Pancreas', refs: ['Pancreas+'], fact: 'Its islets release insulin (beta cells) to lower blood glucose, glucagon (alpha cells) to raise it, and somatostatin (delta cells). The rest of the organ makes digestive enzymes.' },
      { label: 'Ovaries', refs: ['Ovary'], sex: 'f', fact: 'Make oestrogen (the follicle, under FSH) and progesterone (the corpus luteum, after the LH surge), and release an egg each cycle.' },
      { label: 'Testes', refs: ['Testis'], sex: 'm', fact: 'Make testosterone (Leydig cells, under LH) and sperm (seminiferous tubules, supported by Sertoli cells under FSH).' },
      { label: 'Thymus', refs: ['Thymus.g'], fact: 'Where T cells mature and are selected. It is largest in childhood and shrinks after puberty.' },
    ],
  },
  {
    // hormones from gland to target, asked on the stress axis (bodymotion/endocrine.ts)
    key: 'hormones', label: 'Hormones: glands, targets and feedback', view: FRONT, ghost: ['integumentary'],
    scene: ['Endocrine glands.g', 'Hypothalamus', 'Pancreas', 'Liver+', 'Kidney'],
    items: [
      { label: 'Hypothalamus', refs: ['Hypothalamus'], fact: 'Starts the stress axis with CRH and the thyroid axis with TRH, sent to the anterior pituitary by the hypophyseal portal vessels; makes ADH and oxytocin, which its axons carry down the stalk. Cortisol and T3/T4 feed back on it.', view: [0.8, 0.1, 0.6] },
      { label: 'Anterior pituitary', refs: ['Adenohypophysis'], fact: 'Answers CRH with ACTH and TRH with TSH, carried in the blood to the adrenal cortex and the thyroid; inhibited by their hormones (negative feedback).', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Posterior pituitary', refs: ['Neurohypophysis'], fact: 'Releases ADH, which makes the collecting ducts insert aquaporins and keep water, when plasma osmolality rises; and oxytocin, the hormone of a positive feedback loop in labour.', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Adrenal glands', refs: ['Suprarenal gland'], fact: 'The medulla releases adrenaline within seconds of a sympathetic nerve signal; the cortex releases cortisol under ACTH, peaking 20 to 40 minutes after a stressor begins.' },
      { label: 'Thyroid gland', refs: ['Thyroid gland'], fact: 'Under TSH it traps iodide and releases mostly T4, which tissues turn into the more active T3; its C cells release calcitonin when calcium is high.' },
      { label: 'Parathyroid glands', refs: ['Superior parathyroid gland', 'Inferior parathyroid gland'], fact: 'Release PTH when blood calcium falls: osteoclasts free calcium from bone, the kidney keeps calcium and makes calcitriol, which raises absorption in the gut.', view: BACK, inside: true },
      { label: 'Pancreas', refs: ['Pancreas'], fact: 'Beta cells answer rising glucose with insulin, alpha cells answer falling glucose with glucagon; both reach the liver first, by the portal vein.' },
      { label: 'Liver', refs: ['Liver+'], fact: 'A target of insulin (stores glucose as glycogen), glucagon and adrenaline (break it down), and cortisol (makes new glucose); it also turns T4 into T3.' },
      { label: 'Kidney', refs: ['Kidney'], fact: 'A target of ADH (water kept), PTH (calcium kept, calcitriol made) and aldosterone; it makes the hormone calcitriol itself.' },
    ],
    motion: { key: 'body:endocrine:stress', loop: true, phases: [] },
  },
  {
    key: 'digestive', label: 'Digestive organs', view: FRONT, ghost: ['integumentary'],
    scene: ['Digestive canal.g', 'Liver+', 'Gallbladder', 'Pancreas+', 'Extrahepatic bile ducts.g', 'Major salivary glands.g', 'Tongue', 'Pharynx.g'],
    items: [
      { label: 'Oesophagus', refs: ['Oesophagus'], fact: 'Carries food from the pharynx to the stomach by waves of muscle contraction (peristalsis). Nothing is digested here.', view: [0.5, 0.1, 0.9] },
      { label: 'Stomach', refs: ['Stomach'], fact: 'Parietal cells release HCl and chief cells release pepsinogen, so protein digestion begins here. Food is churned into chyme.' },
      { label: 'Duodenum', refs: ['Duodenum'], fact: 'The first part of the small intestine, where most chemical digestion takes place. Bile and pancreatic juice enter here, and it releases secretin and CCK.', hide: ['Liver+', 'Gallbladder', 'Colon.g', 'Stomach'], inside: true },
      { label: 'Jejunum', refs: ['Jejunum'], fact: 'The middle part of the small intestine, high on the left, with tall folds and long villi: most nutrients are absorbed here.', hide: ['Colon.g'] },
      { label: 'Ileum', refs: ['Ileum', 'Terminal ileum'], fact: 'The last and longest part of the small intestine, low on the right and in the pelvis. It alone absorbs vitamin B12 (with intrinsic factor) and the bile salts, and has Peyer\'s patches.', hide: ['Colon.g', 'Jejunum'] },
      { label: 'Caecum', refs: ['Caecum'], fact: 'The blind pouch at the start of the large intestine, in the lower right abdomen; the appendix hangs from it and the ileum opens into it.', hide: ['Jejunum', 'Ileum'], view: [-0.5, -0.1, 1] },
      { label: 'Ileocaecal valve', refs: ['Ileocaecal valve'], fact: 'Two lips where the small intestine opens into the large. Usually shut, it opens after a meal (the gastroileal reflex) and stops colonic bacteria from flowing back.', hide: ['Jejunum', 'Ileum', 'Caecum', 'Ascending colon', 'Terminal ileum'], view: [-0.6, -0.1, 1], inside: true },
      { label: 'Pyloric sphincter', refs: ['Pyloric sphincter'], fact: 'A thick ring of smooth muscle at the outlet of the stomach. It lets chyme into the duodenum a few millilitres at a time; overgrown in infants, it causes projectile vomiting.', hide: ['Liver+', 'Gallbladder', 'Transverse colon'], view: [-0.3, 0.2, 1] },
      { label: 'Cystic duct', refs: ['Cystic duct'], fact: 'The duct of the gallbladder. Bile runs up it to be stored and down it when CCK arrives; a stone stuck in it causes biliary colic.', hide: ['Liver+', 'Stomach', 'Transverse colon'], view: [-0.3, -0.2, 1], inside: true },
      { label: 'Common bile duct', refs: ['Bile duct'], fact: 'Formed where the cystic duct joins the common hepatic duct; it carries bile behind the duodenum and through the head of the pancreas to the duodenum. A stone in it causes jaundice.', hide: ['Liver+', 'Stomach', 'Transverse colon', 'Pancreas+'], view: [-0.3, -0.2, 1], inside: true },
      { label: 'Sphincter of Oddi', refs: ['Sphincter of Oddi', 'Hepatopancreatic ampulla (of Vater)'], fact: 'Smooth muscle round the shared outlet of the bile and pancreatic ducts into the duodenum. CCK relaxes it while the gallbladder contracts.', hide: ['Liver+', 'Stomach', 'Transverse colon', 'Pancreas+', 'Duodenum'], view: [-0.3, -0.2, 1], inside: true },
      { label: 'Rectum', refs: ['Rectum'], fact: 'The last part of the large intestine, along the sacrum. Faeces stretching its wall start the defecation reflex.', hide: ['Jejunum', 'Ileum', 'Sigmoid colon'], view: [0.5, -0.2, -1] },
      { label: 'Internal anal sphincter', refs: ['Internal anal sphincter'], fact: 'Involuntary smooth muscle round the upper anal canal that keeps it closed at rest; it relaxes by reflex when the rectum fills, leaving the voluntary outer ring of muscle to decide.', hide: ['Rectum', 'Anal canal'], view: [0, -0.7, -1], inside: true },
      { label: 'Liver', refs: ['Liver+'], fact: 'Makes bile, receives the blood from the gut through the portal vein, stores glycogen, makes urea, albumin and clotting factors, and detoxifies drugs.' },
      { label: 'Gallbladder', refs: ['Gallbladder'], fact: 'Stores and concentrates bile, and squeezes it out when CCK arrives. Bile emulsifies fat: it is not an enzyme.', hide: ['Liver+'], view: [-0.3, -0.3, 1], inside: true },
      { label: 'Pancreas', refs: ['Pancreas+'], fact: 'Releases bicarbonate, which neutralises stomach acid, and amylase, lipase, trypsinogen and chymotrypsinogen into the duodenum.', hide: ['Stomach', 'Liver+', 'Colon.g', 'Jejunum', 'Ileum', 'Gallbladder'], inside: true },
      { label: 'Large intestine (colon)', refs: ['Colon.g'], fact: 'Absorbs water and salts and compacts the waste. Its bacteria make vitamin K and biotin.' },
      { label: 'Appendix', refs: ['Vermiform appendix'], fact: 'A narrow blind tube off the caecum, at the start of the large intestine, with lymphoid tissue in its wall.', hide: ['Jejunum', 'Ileum', 'Terminal ileum'], view: [-0.4, -0.2, 1], inside: true },
      { label: 'Salivary glands', refs: ['Major salivary glands.g'], fact: 'Release saliva with amylase, which starts the digestion of starch in the mouth. (Lingual lipase comes from small serous glands of the tongue, not from these.)', view: [-0.9, 0.1, 0.5] },
      { label: 'Pharynx', refs: ['Pharynx.g'], fact: 'The throat: the shared passage for air and food, behind the nose and mouth.', view: [-0.9, 0.1, -0.4] },
    ],
  },
  {
    // a meal followed through the gut: the stage-by-stage state of the digestion motion (bodymotion/digestion.ts)
    key: 'digestion', label: 'Digestion: a meal, mouth to rectum', view: FRONT, ghost: ['integumentary'],
    scene: ['Digestive canal.g', 'Liver+', 'Gallbladder', 'Pancreas', 'Extrahepatic bile ducts.g', 'Major salivary glands.g', 'Tongue', 'Soft palate', 'Pharynx.g', 'Epiglottis', 'Mandible'],
    items: [
      { label: 'Parotid gland', refs: ['Parotid gland'], fact: 'The largest gland that pours saliva into the mouth, in front of the ear. Its secretion carries amylase, which begins the breakdown of starch while food is chewed.', view: [-0.9, 0.1, 0.5] },
      { label: 'Soft palate', refs: ['Soft palate'], fact: 'Rises in swallowing to seal off the nasopharynx, so that food and drink do not go up into the nose.', view: [-1, 0.1, 0.2], inside: true },
      { label: 'Epiglottis', refs: ['Epiglottis'], fact: 'Folds down over the inlet of the larynx as the larynx rises in swallowing, so that the bolus goes into the oesophagus and not the airway.', view: [-1, 0.1, 0.2], inside: true },
      { label: 'Oesophagus', refs: ['Oesophagus'], fact: 'A muscular tube that carries the bolus down by a wave of contraction behind it and relaxation ahead of it, in under ten seconds; skeletal muscle in the upper third, both kinds in the middle, smooth muscle in the lower third. No digestion happens in it.', view: [0.5, 0.1, 0.9] },
      { label: 'Stomach', refs: ['Stomach'], fact: 'Waves three times a minute churn its contents into chyme; acid (pH 1.5 to 3.5) turns pepsinogen into pepsin, which begins protein digestion. It empties a few millilitres at a time through the pylorus, in 2 to 4 hours.' },
      { label: 'Gallbladder', refs: ['Gallbladder'], fact: 'Contracts when CCK arrives from the duodenum (fat and protein there) and sends stored, concentrated bile down the common bile duct; bile salts emulsify fat.', hide: ['Liver+'], view: [-0.3, -0.3, 1], inside: true },
      { label: 'Pancreas', refs: ['Pancreas'], fact: 'Answers secretin with a juice rich in bicarbonate that neutralises acid chyme, and CCK with amylase, lipase and protease precursors, all poured into the duodenum.', hide: ['Stomach', 'Liver+', 'Colon.g', 'Jejunum', 'Ileum', 'Gallbladder'], inside: true },
      { label: 'Duodenum', refs: ['Duodenum'], fact: 'Receives chyme from the stomach, bile and pancreatic juice; its cells release secretin, CCK and GIP. Segmentation here is fastest, about 12 times a minute.', hide: ['Liver+', 'Gallbladder', 'Colon.g', 'Stomach'], inside: true },
      { label: 'Large intestine (colon)', refs: ['Colon.g'], fact: 'Holds the residue for a day or more (about 35 hours on average with radiopaque markers; textbooks often say 12 to 24): haustral churning every half hour, water and salts absorbed, and a few mass movements a day that push faeces on towards the rectum.' },
    ],
    motion: { key: 'body:digestion:meal', loop: false, phases: [] },
  },
  {
    key: 'excretory', label: 'Kidneys and urinary tract', view: FRONT, ghost: ['integumentary'],
    scene: ['Urinary system.g', 'Left renal artery', 'Right renal artery', 'Left renal vein', 'Right renal vein', 'Abdominal aorta', 'Inferior vena cava (abdominal part)', 'Suprarenal gland'],
    items: [
      { label: 'Kidney', refs: ['Kidney'], fact: 'Filters the blood and makes urine. Each one holds about a million nephrons, and it also sets blood pressure, osmolarity and pH and releases erythropoietin.' },
      { label: 'Renal pelvis', refs: ['Renal pelvis'], fact: 'The funnel inside the kidney that gathers the urine from the calyces and passes it to the ureter.', hide: KIDNEY_OFF, inside: true },
      { label: 'Renal cortex', refs: ['Renal cortex', 'Renal columns'], fact: 'The outer zone of the kidney. Every glomerulus is here, with the proximal and distal convoluted tubules: it is where the blood is filtered.', hide: ['Kidney'], inside: true },
      { label: 'Renal medulla (pyramids)', refs: ['Renal pyramid'], fact: 'The inner zone, in cones. It holds the loops of Henle and the collecting ducts, in fluid that is saltier towards the tips: the gradient that concentrates the urine.', hide: ['Kidney', 'Renal cortex'], inside: true },
      { label: 'Calyces', refs: ['Minor calyces', 'Major calyces'], fact: 'Cups that catch the urine as it drips from the tips of the cones, and the wider tubes they join into on the way to the funnel that leads out.', hide: KIDNEY_OFF, inside: true },
      { label: 'Ureter', refs: ['Ureter'], fact: 'The tube that carries urine from the kidney to the bladder, moved along by peristalsis.' },
      { label: 'Urinary bladder', refs: ['Urinary bladder'], fact: 'Stores urine. Its wall is the detrusor muscle, which contracts under parasympathetic control to empty it.' },
      { label: 'Urethra', refs: ['Urethra', 'Female urethra'], fact: 'The tube from the bladder to the outside. Its internal sphincter is smooth muscle (involuntary) and its external sphincter is skeletal muscle (voluntary).', view: [0.9, 0, 0.4] },
      { label: 'Renal arteries', refs: ['Left renal artery', 'Right renal artery'], fact: 'Bring blood from the aorta to be filtered. Inside the kidney they branch down to the afferent arterioles that feed each glomerulus.' },
      { label: 'Renal veins', refs: ['Left renal vein', 'Right renal vein'], fact: 'Return filtered blood to the inferior vena cava.' },
      { label: 'Adrenal glands', refs: ['Suprarenal gland'], fact: 'Sit on top of the kidneys. Their aldosterone makes the kidney keep sodium and water, which raises blood pressure.' },
    ],
  },
  {
    key: 'reproductive', label: 'Reproductive system (male)', sex: 'm', view: [0.85, 0.05, 0.55], ghost: ['integumentary'],
    scene: ['Genital systems.g', 'Urinary bladder', 'Urethra', 'Pampiniform plexus', 'Cremaster muscle', 'Bulbospongiosus muscle', 'Ischiocavernosus muscle', 'External urethral sphincter'],
    items: [
      { label: 'Testis', refs: ['Testis'], fact: 'Where sperm are made, in the seminiferous tubules, and where testosterone is made. It hangs outside the body because sperm form best a few degrees below body temperature.', hide: ['Scrotum'] },
      { label: 'Epididymis', refs: ['Epididymis'], fact: 'The coiled tube on the back of the testis where sperm are stored and gain the ability to swim.', hide: ['Scrotum'] },
      { label: 'Vas (ductus) deferens', refs: ['Ductus deferens'], fact: 'The muscular tube that carries sperm up from the epididymis, over the bladder, to the ejaculatory duct.' },
      { label: 'Seminal vesicle', refs: ['Seminal gland'], fact: 'Adds an alkaline, fructose-rich fluid that feeds the sperm and carries the proteins that make semen clot: most of the volume of semen.', view: [0.4, 0.2, -0.9] },
      { label: 'Prostate', refs: ['Prostate'], fact: 'Adds a thin, milky, slightly acidic fluid with citrate, zinc and PSA, the enzyme that liquefies the semen clot. The urethra runs through it.' },
      { label: 'Ejaculatory duct', refs: ['Ejaculatory duct'], fact: 'The short duct through the prostate where the vas deferens and the seminal vesicle join before the urethra.', hide: ['Prostate'], view: [0.4, 0.2, -0.9], inside: true },
      { label: 'Urethra', refs: ['Urethra'], fact: 'In the male, the shared final passage for urine and semen.', hide: ['Prostate', 'Corpus spongiosum of penis', 'Glans penis'], inside: true },
      { label: 'Erectile tissue (corpora cavernosa)', refs: ['Corpus cavernosum of penis'], fact: 'Spongy tissue in a thick white tunica albuginea that fills with blood in erection: parasympathetic nerves (S2 to S4) release nitric oxide, which makes cGMP and relaxes the smooth muscle so arterial blood fills the spaces and squeezes the venules shut. PDE5 breaks cGMP down; sildenafil blocks it.' },
      { label: 'Scrotum', refs: ['Scrotum'], fact: 'The pouch of skin and smooth (dartos) muscle that holds the gonads outside the body, 2 to 4 °C below core temperature (OpenStax 27.1); its dartos, with the cremaster, draws the testes up in the cold and relaxes in the heat.', view: [0.2, -0.3, 1] },
      { label: 'Pampiniform plexus', refs: ['Pampiniform plexus'], fact: 'A net of veins wound round the testicular artery in the spermatic cord: cool returning blood takes heat from the incoming arterial blood (countercurrent exchange). Dilated, it is a varicocele, commoner on the left.', hide: ['Scrotum'], view: [0.3, 0, 1] },
      { label: 'Cremaster muscle', refs: ['Cremaster muscle'], fact: 'Loops of skeletal muscle on the spermatic cord that pull the testis up in the cold; stroking the inner thigh makes it contract (a reflex through L1 and L2).', hide: ['Scrotum'], view: [0.3, 0, 1] },
      { label: 'Bulbospongiosus', refs: ['Bulbospongiosus muscle'], fact: 'Skeletal muscle round the bulb of the penis whose rhythmic contractions expel semen (and the last of the urine) from the urethra.', view: [0, -1, 0.3] },
      { label: 'Ischiocavernosus', refs: ['Ischiocavernosus muscle'], fact: 'Skeletal muscle over each crus of the penis, along the ischiopubic ramus; it squeezes the crus and keeps the erection rigid.', view: [0, -1, 0.3] },
      { label: 'External urethral sphincter', refs: ['External urethral sphincter'], fact: 'Voluntary skeletal muscle round the membranous urethra, just below the prostate: it holds urine in and relaxes to let voiding start.', hide: ['Corpus spongiosum of penis', 'Corpus cavernosum of penis'], view: [0.9, -0.3, 0.4], inside: true },
      { label: 'Bulbourethral gland', refs: ['Bulbourethral gland'], fact: 'A pea-sized gland beside the membranous urethra whose mucus (pre-ejaculate) lubricates the urethra before ejaculation.', hide: ['Corpus spongiosum of penis', 'Corpus cavernosum of penis'], view: [0.9, -0.3, 0.4], inside: true },
    ],
  },
  {
    key: 'reproductivef', label: 'Reproductive system (female)', sex: 'f', view: [0.35, 0.15, 1], ghost: ['integumentary'],
    scene: ['Female internal genitalia.g', 'Female external genitalia.g', 'Mammary gland', 'Urinary bladder', 'Female urethra', 'Uterine artery', 'Hip bone', 'Sacrum', 'Levator ani.g'],
    items: [
      { label: 'Ovary', refs: ['Ovary'], sex: 'f', fact: 'The female gonad. Follicles mature here under FSH and one releases its egg after the LH surge; it makes oestrogen, and after ovulation the corpus luteum makes progesterone.' },
      { label: 'Uterine (fallopian) tube', refs: ['Uterine tube'], sex: 'f', fact: 'Carries the egg towards the womb by cilia and smooth muscle. Fertilization normally happens here, in its wide outer part.' },
      { label: 'Fimbriae', refs: ['Fimbriae of uterine tube'], sex: 'f', fact: 'Finger-like fringes that sweep the released egg into the tube. They are not attached to the gonad: the egg crosses a small gap of the abdominal cavity.', inside: true },
      { label: 'Uterus', refs: ['Uterus'], sex: 'f', fact: 'A muscular, pear-shaped organ in which the embryo implants and the fetus grows. Its smooth muscle contracts in labour under oxytocin, in a positive feedback loop.' },
      { label: 'Endometrium', refs: ['Endometrium'], sex: 'f', fact: 'The inner lining of the womb. It thickens under oestrogen, is maintained by progesterone, and is shed as menstruation when progesterone falls.', hide: ['Uterus'], inside: true },
      { label: 'Cervix', refs: ['Cervix of uterus'], sex: 'f', fact: 'The narrow neck at the lower end of the womb, opening into the birth canal. It dilates in labour.', hide: ['Vagina'], view: [0.9, 0.1, -0.5], inside: true },
      { label: 'Vagina', refs: ['Vagina'], sex: 'f', fact: 'The muscular canal that receives sperm and through which the baby is born. Its acidity (about pH 4) is buffered by semen, which the seminal vesicles\' fluid makes alkaline.', view: [0.9, 0.05, -0.5] },
      { label: 'Mammary gland', refs: ['Mammary gland'], sex: 'f', fact: 'Makes milk under prolactin and ejects it under oxytocin; suckling raises both.', view: FRONT },
      { label: 'Female urethra', refs: ['Female urethra'], sex: 'f', fact: 'A short tube that carries urine only, opening in front of the birth canal. In the male the corresponding tube is long and also carries semen.', hide: ['Vagina'], view: [0.9, 0, 0.45], inside: true },
      { label: 'Urinary bladder', refs: ['Urinary bladder'], fact: 'Stores urine. In the female pelvis it lies in front of and below the womb, which rests on its dome.' },
      { label: 'Broad ligament', refs: ['Broad ligament of uterus'], sex: 'f', fact: 'A double sheet of peritoneum from the sides of the womb to the pelvic walls. The tubes run in its upper edge, and the vessels and nerves of the womb between its two layers.' },
      { label: 'Round ligament', refs: ['Round ligament of uterus'], sex: 'f', fact: 'A cord from the womb through the inguinal canal to the labium majus: it holds the womb tipped forward. It is the remnant of the gubernaculum, which in the male drew the testis down.', inside: true },
      { label: 'Suspensory ligament of the ovary', refs: ['Suspensory ligament of ovary'], sex: 'f', fact: 'The fold of peritoneum that brings the gonadal artery and vein down from the abdomen to the female gonad.', inside: true },
      { label: 'Uterine artery', refs: ['Uterine artery'], sex: 'f', fact: 'A branch of the internal iliac artery that crosses over the ureter beside the cervix ("water under the bridge") and climbs the side of the womb.', inside: true },
      // the pelvic floor, prolapse and stress incontinence. Sources opened: OpenStax A&P 2e 11.4 (the levator ani "supports the
      // pelvic viscera" and "resists the pressure produced by contraction of the abdominal muscles";
      // https://openstax.org/books/anatomy-and-physiology-2e/pages/11-4-axial-muscles-of-the-abdominal-wall-and-thorax); Merck
      // Manual Professional, Overview of Pelvic Organ Prolapse (prolapse "results from laxities (similar to hernias) in the
      // ligaments, fascia, and muscles supporting the pelvic organs"; cystocele anterior, rectocele posterior vaginal wall;
      // risk: vaginal parity, obesity, age, chronic raised abdominal pressure) and Uterine and Apical Prolapse (pessary first);
      // Merck Manual Professional, Urinary Incontinence in Adults (stress incontinence with "abrupt increases in
      // intra-abdominal pressure"; pelvic floor weakness after "multiple vaginal deliveries", "the vesicourethral junction
      // descends, the bladder neck and urethra become hypermobile, and pressure in the urethra falls below that of the bladder";
      // Kegel exercises "contracted for 10 seconds, then relaxed for 10 seconds 10 to 15 times 3 times a day"); Wikipedia,
      // Pudendal nerve (damaged "most commonly by childbirth"; over-stretching of the pelvic floor in a "prolonged or difficult
      // childbirth" makes it "vulnerable to stretch-induced neuropathy")
      { label: 'Pelvic floor (levator ani)', refs: ['Levator ani.g'], sex: 'f', fact: 'The sheet of skeletal muscle slung from the pubis to the coccyx (with the coccygeus, the diaphragm of the pelvis): it holds up the bladder, uterus and rectum and resists the push of abdominal pressure. With the fascia under it, it supports the urethra. Weakened, most often by vaginal childbirth (which stretches the muscle and the pudendal nerve, which with the nerve to levator ani supplies the pelvic floor), age, obesity or chronic straining, organs bulge into the vagina (prolapse: the bladder through its front wall, a cystocele; the rectum through its back wall, a rectocele; the uterus down the canal, uterine prolapse), and a cough or sneeze pushes the bladder neck down so that urine leaks (stress urinary incontinence). Kegel exercises, squeezing this muscle, help; a pessary holds up a prolapse.', view: [0.3, -0.5, 1] },
      { label: 'Clitoris', refs: ['Clitoris.g'], sex: 'f', fact: 'Erectile tissue homologous to the penis: a small visible glans, a body, and two long roots fixed along the pubic arch. It is supplied by the end branch of the pudendal nerve.', hide: ['Hip bone'], view: [0.3, -0.5, 1], inside: true },
    ],
  },
  {
    // the vulva and the anus on the skin (pipeline/skin/perineum.py): modelled in-house on this body's scanned organs
    key: 'perineum', label: 'External genitalia and perineum (female)', sex: 'f', view: FROM_BELOW,
    scene: [...VULVA_SURFACE, 'Urogenital region', 'Anal region', 'Perineal body', 'Bulbospongiosus muscle', 'Greater vestibular gland', 'External anal sphincter'],
    items: [
      { label: 'Mons pubis', refs: ['Mons pubis'], sex: 'f', fact: 'The rounded pad of fat over the pubic symphysis, in front of the vulva; it carries the pubic hair after puberty.', view: [0, -0.35, 1] },
      { label: 'Labium majus', refs: ['Labium majus'], sex: 'f', fact: 'The outer fold of skin and fat on each side of the vulva. It develops from the same tissue as the scrotum, and the round ligament of the uterus ends in it.' },
      { label: 'Labium minus', refs: ['Labium minus'], sex: 'f', fact: 'The thin, hairless fold on each side of the vestibule. In front the two split round the clitoris to form its hood.' },
      { label: 'Glans of clitoris', refs: ['Glans of clitoris'], sex: 'f', fact: 'The small, densely innervated tip of an erectile organ that is homologous to the penis, under its hood where the inner folds meet in front.' },
      { label: 'Vestibule', refs: ['Vestibule of vagina'], sex: 'f', fact: 'The space between the inner folds into which the urinary passage and the birth canal both open.' },
      { label: 'External urethral orifice', refs: ['External urethral orifice'], sex: 'f', fact: 'The opening that carries urine only in the female, just in front of the opening of the birth canal; the tube behind it is about 4 cm long.' },
      { label: 'Vaginal orifice', refs: ['Vaginal orifice'], sex: 'f', fact: 'The opening of the birth canal into the back of the vestibule, behind the urinary opening; the greater vestibular glands open beside it.' },
      { label: 'Anus', refs: ['Anus'], fact: 'The opening at the end of the digestive tract, closed by an involuntary (smooth) and a voluntary (skeletal) sphincter.', view: [0, -0.7, -1] },
      // under the skin (pipeline/skin/perineal_muscles.py): the skin of the vulva and perineum is taken away to show them
      { label: 'Perineal body', refs: ['Perineal body'], sex: 'f', fact: 'The fibromuscular knot between the vaginal opening and the anus where the perineal muscles and the anal sphincter meet. It is stretched and often torn in childbirth (a second-degree tear), and an episiotomy, a cut to widen the outlet, starts at its front edge: in the UK and Europe usually mediolateral (about 60 degrees from the midline at crowning), angled away from the anal sphincter, while the midline cut common in the United States runs straight through it.', hide: PERINEUM_SKIN, inside: true },
      { label: 'Bulbospongiosus', refs: ['Bulbospongiosus muscle'], sex: 'f', fact: 'Skeletal muscle over each bulb of the vestibule, from the perineal body forwards to the clitoris: it narrows the vaginal opening. A mediolateral episiotomy cuts it; a pudendal nerve block (S2 to S4, injected beside the ischial spine) numbs it.', hide: PERINEUM_SKIN, inside: true },
      { label: "Greater vestibular (Bartholin's) gland", refs: ['Greater vestibular gland'], sex: 'f', fact: 'A pea-sized gland behind each bulb of the vestibule whose duct opens beside the vaginal orifice and moistens it in arousal; a blocked duct gives a cyst or abscess at the back of the labium majus.', hide: PERINEUM_SKIN, inside: true },
      { label: 'External anal sphincter', refs: ['External anal sphincter'], fact: 'The voluntary ring of skeletal muscle round the anal canal (pudendal nerve). A tear into it in childbirth is third degree, an obstetric anal sphincter injury, repaired at once to prevent faecal incontinence.', hide: PERINEUM_SKIN, inside: true, view: [0, -0.7, -1] },
    ],
  },
  {
    // the path of sperm and the glands, asked on the sperm state of the reproduction motion (bodymotion/reproduction.ts)
    key: 'spermpath', label: 'Sperm: made, matured and carried', sex: 'm', view: [0.85, 0.05, 0.55], ghost: ['integumentary'],
    scene: ['Genital systems.g', 'Urinary bladder', 'Urethra', 'Adenohypophysis', 'Hypothalamus'],
    items: [
      { label: 'Testis', refs: ['Testis'], fact: 'Its seminiferous tubules turn spermatogonia into sperm in about 64 days; Leydig cells between them make testosterone under LH.' },
      { label: 'Epididymis', refs: ['Epididymis'], fact: 'A single duct about 6 m long, coiled on the back of the gonad: sperm spend about 12 days in it, gain the ability to swim, and wait in its tail.' },
      { label: 'Vas (ductus) deferens', refs: ['Ductus deferens'], fact: 'At emission its thick smooth muscle contracts in waves under sympathetic nerves, carrying sperm through the inguinal canal and over the bladder.' },
      { label: 'Seminal vesicle', refs: ['Seminal gland'], fact: 'Adds about 60 % of the volume of semen: a fluid rich in fructose that fuels the sperm.', view: [0.4, 0.2, -0.9] },
      { label: 'Prostate', refs: ['Prostate'], fact: 'A walnut-sized gland round the first part of the urethra; adds a thin, milky, slightly acidic fluid whose enzyme PSA liquefies the clot formed by the seminal vesicles\' proteins.' },
      { label: 'Ejaculatory duct', refs: ['Ejaculatory duct'], fact: 'Formed where the ampulla of the vas meets the duct of the gland that adds fructose; it opens into the prostatic urethra.', hide: ['Prostate'], view: [0.4, 0.2, -0.9], inside: true },
      { label: 'Urethra', refs: ['Urethra'], fact: 'The last passage for semen, driven out by rhythmic contraction of the bulbospongiosus while the internal sphincter keeps it out of the bladder.', hide: ['Prostate', 'Corpus spongiosum of penis', 'Glans penis'], inside: true },
      { label: 'Anterior pituitary', refs: ['Adenohypophysis'], fact: 'Answers pulses of GnRH with LH (to the Leydig cells) and FSH (to the Sertoli cells); held back by testosterone and inhibin.', view: [0.8, 0.1, 0.6], inside: true },
    ],
    motion: { key: 'body:reproduction:sperm', loop: true, phases: [] },
  },
  {
    // the ovarian and uterine cycle, asked on the cycle state of the reproduction motion (bodymotion/reproduction.ts)
    key: 'menstrualcycle', label: 'Menstrual cycle: hormones, ovary and uterus', sex: 'f', view: [0.35, 0.15, 1], ghost: ['integumentary'],
    scene: ['Female internal genitalia.g', 'Urinary bladder', 'Hip bone', 'Sacrum', 'Adenohypophysis', 'Hypothalamus'],
    items: [
      { label: 'Ovary', refs: ['Ovary'], fact: 'Under FSH its follicles grow and make oestradiol; after the LH surge one releases its egg, and the emptied follicle becomes the corpus luteum, which makes progesterone.' },
      { label: 'Uterine (fallopian) tube', refs: ['Uterine tube'], fact: 'Holds the egg in its ampulla for about three days, then passes it quickly through the isthmus; fertilisation usually happens in the ampulla.' },
      { label: 'Fimbriae', refs: ['Fimbriae of uterine tube'], fact: 'Sweep the released egg into the tube; their cilia beat a little faster after ovulation.', inside: true },
      { label: 'Uterus', refs: ['Uterus'], fact: 'Its lining is rebuilt under oestradiol, made secretory under progesterone, and shed when progesterone falls; a blastocyst begins to implant in it about a week after fertilisation, and its hCG reaches the mother\'s urine 8 to 10 days after ovulation.' },
      { label: 'Endometrium', refs: ['Endometrium'], fact: 'Its functional layer is shed in menses, thickens in the proliferative phase and secretes glycogen in the secretory phase; its basal layer stays.', hide: ['Uterus'], inside: true },
      { label: 'Anterior pituitary', refs: ['Adenohypophysis'], fact: 'Releases FSH and LH under GnRH; held down by moderate oestradiol and by progesterone, but driven to the LH surge by high, sustained oestradiol (positive feedback).', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Hypothalamus', refs: ['Hypothalamus'], fact: 'Releases GnRH in pulses into the portal vessels that lead to the gland below it.', view: [0.8, 0.1, 0.6], inside: true },
    ],
    motion: { key: 'body:reproduction:cycle', loop: true, phases: [] },
  },
  {
    key: 'skeleton', label: 'Skeleton', view: FRONT,
    scene: ['sys:skeletal'],
    items: [
      { label: 'Skull (cranium)', refs: ['Cranium.g'], fact: 'Flat bones joined by sutures, which are immovable joints. Part of the axial skeleton; it protects the brain.' },
      { label: 'Mandible', refs: ['Mandible'], fact: 'The lower jaw: the only bone of the skull that moves freely.' },
      { label: 'Cervical vertebrae', refs: ['Cervical vertebrae.g'], fact: 'The seven vertebrae of the neck. The first two, the atlas and the axis, let the head nod and turn.', view: [-0.9, 0.1, 0.4] },
      { label: 'Thoracic vertebrae', refs: ['Thoracic vertebrae.g'], fact: 'The twelve vertebrae that carry the ribs.', view: BACK },
      { label: 'Lumbar vertebrae', refs: ['Lumbar vertebrae.g'], fact: 'The five large vertebrae of the lower back, which carry the most weight.', view: BACK },
      { label: 'Ribs', refs: ['Ribs.g'], fact: 'Twelve pairs of curved bones that protect the heart and lungs and move with every breath. Axial skeleton.' },
      { label: 'Sternum', refs: ['Sternum.g'], fact: 'The breastbone: a flat bone at the front of the chest, with red marrow that makes blood cells.' },
      { label: 'Clavicle', refs: ['Clavicle'], fact: 'The collarbone. With the scapula it forms the pectoral girdle, which joins the arm to the axial skeleton.' },
      { label: 'Scapula', refs: ['Scapula'], fact: 'The shoulder blade: a flat bone on the back of the ribcage that carries the socket of the shoulder joint.', view: BACK },
      { label: 'Humerus', refs: ['Humerus'], fact: 'The single long bone of the upper arm.' },
      { label: 'Radius', refs: ['Radius'], fact: 'The forearm bone on the thumb side. It turns around its neighbour when the palm is turned over.' },
      { label: 'Ulna', refs: ['Ulna'], fact: 'The forearm bone on the little-finger side. Its upper end is the point of the elbow.', view: BACK },
      { label: 'Scaphoid', refs: ['Scaphoid bone'], fact: 'The carpal bone on the thumb side of the proximal row, felt in the floor of the anatomical snuffbox: the most often broken carpal bone, from a fall on the outstretched hand, and an early X-ray can look normal, so snuffbox tenderness is treated as a fracture until shown otherwise. Its blood enters at the far end and runs back, so a break across its waist can cut off the near part, which then dies (avascular necrosis) or fails to unite.', view: [0.3, 0.2, 1] },
      { label: 'Hip bone', refs: ['Hip bone'], fact: 'Forms the pelvic girdle, which joins the leg to the axial skeleton. The socket of the hip joint is in it.' },
      { label: 'Sacrum', refs: ['Sacrum'], fact: 'Five vertebrae fused into one bone at the base of the spine, wedged between the hip bones.', view: BACK },
      { label: 'Femur', refs: ['Femur'], fact: 'The thigh bone: the longest and strongest bone. A long bone, with red marrow in its ends and yellow, fatty marrow in its shaft in the adult.' },
      { label: 'Patella', refs: ['Patella'], fact: 'The kneecap: a sesamoid bone, which forms inside a tendon.' },
      { label: 'Tibia', refs: ['Tibia'], fact: 'The shin bone: the larger, weight-bearing bone of the lower leg.' },
      { label: 'Fibula', refs: ['Fibula'], fact: 'The thin bone on the outer side of the lower leg. It bears little weight and anchors muscles.', view: [-0.8, 0, 0.6] },
    ],
  },
  {
    // the phases of one stride are asked on the model as it walks (bodymotion/gait.ts, the state that stretches each phase alike)
    key: 'gait', label: 'Walking: the gait cycle', view: [1, 0.08, 0.25],
    scene: ['Muscles of lower limb.g', 'Bones of lower limb.g'],
    items: [
      { label: 'Gluteus medius', refs: ['Gluteus medius muscle'], fact: 'Abducts the hip. While one leg stands alone it holds the pelvis level over it; when it is weak the pelvis drops on the side of the swinging leg (Trendelenburg sign); when both sides are weak the walk waddles.', view: [0.8, 0.1, -0.6] },
      { label: 'Gluteus maximus', refs: ['Gluteus maximus muscle'], fact: 'The largest extensor of the hip. It steadies the hip as the heel strikes and weight comes onto the leg, and works hardest in climbing stairs and rising from a chair.', view: BACK },
      { label: 'Iliopsoas', refs: ['Iliopsoas muscle.g'], fact: 'The strongest flexor of the hip, from the lumbar spine and the inside of the pelvis to the lesser trochanter of the femur. After toe off it swings the thigh forwards.', inside: true },
      { label: 'Quadriceps femoris', refs: ['Vastus lateralis muscle', 'Vastus medialis muscle', 'Vastus intermedius muscle', 'Rectus femoris muscle'], fact: 'Straightens the knee. Just after heel strike it lets the knee bend about 15 degrees while lengthening under load (an eccentric contraction), absorbing the shock; when it is weak the knee is locked straight instead.' },
      { label: 'Hamstrings', refs: ['Long head of biceps femoris', 'Short head of biceps femoris', 'Semitendinosus muscle', 'Semimembranosus muscle'], fact: 'Cross the back of the hip and the knee. At the end of swing they contract while lengthening, braking the swinging leg before the heel lands.', view: BACK },
      { label: 'Tibialis anterior', refs: ['Tibialis anterior muscle'], fact: 'Lifts the foot (dorsiflexion). It lowers the foot gently after heel strike and keeps the toes clear in swing; paralysed, as after a common fibular nerve injury, the foot drops and slaps and the knee is lifted high to clear it: steppage gait.' },
      { label: 'Gastrocnemius and soleus', refs: ['Medial head of gastrocnemius', 'Lateral head of gastrocnemius', 'Soleus muscle'], fact: 'Point the foot down (plantarflexion) through the calcaneal (Achilles) tendon. They brake the forward roll of the tibia over the planted foot in mid-stance, and push off as the heel rises.', view: BACK },
    ],
    motion: { key: 'body:gait:phases', loop: true, phases: [] },
  },
  {
    // what each muscle does, its nerve, and the range it moves its joint through (bodymotion/muscledata.ts, where the ranges and nerves are sourced)
    key: 'muscleactions', label: 'Muscle actions, nerves and ranges', view: FRONT,
    scene: ['sys:muscular', 'sys:skeletal'],
    items: [
      { label: 'Biceps brachii', refs: ['Biceps brachii muscle.g'], fact: 'Flexes the elbow (normal range 0 to 150 degrees) and is the strongest supinator of the bent forearm. Nerve: musculocutaneous (C5–C6).' },
      { label: 'Brachialis', refs: ['Brachialis muscle'], fact: 'Lies deep on the front of the arm and flexes the elbow whatever the turn of the forearm. Nerve: musculocutaneous (C5–C6).', inside: true },
      { label: 'Triceps brachii', refs: ['Triceps brachii muscle.g'], fact: 'The only prime mover of elbow extension; it straightens the elbow from full flexion (150 degrees). Nerve: radial (C6–C8), which a fracture of the shaft of the humerus can injure.', view: BACK },
      { label: 'Deltoid', refs: ['Deltoid muscle.g'], fact: 'Abducts the arm from about 15 degrees on (normal range 0 to 180 degrees, about a third of it from the shoulder blade turning, mostly after the first 30 degrees). Nerve: axillary (C5–C6), at risk in a fracture of the surgical neck of the humerus.' },
      { label: 'Supraspinatus', refs: ['Supraspinatus muscle'], fact: 'A rotator cuff muscle that starts abduction of the arm and holds the head of the humerus in its socket; its tendon is the one most often torn. Nerve: suprascapular (C5–C6).', view: [-0.3, 0.8, -0.5] },
      { label: 'Infraspinatus', refs: ['Infraspinatus muscle'], fact: 'A rotator cuff muscle that turns the arm outwards (external rotation, normal range 0 to 90 degrees). Nerve: suprascapular (C5–C6).', view: BACK },
      { label: 'Pronator teres', refs: ['Superficial head of pronator teres', 'Deep head of pronator teres'], fact: 'Turns the palm from facing forwards to facing backwards (pronation, 80 degrees each way from the thumb-up position). Nerve: median (C6–C7).' },
      { label: 'Iliopsoas', refs: ['Iliopsoas muscle.g'], fact: 'Prime mover of hip flexion (normal range 0 to 120 degrees, measured with the knee bent). Nerves: femoral and branches of the lumbar plexus (L1–L3).', inside: true },
      { label: 'Gluteus medius', refs: ['Gluteus medius muscle'], fact: 'Abducts the hip (normal range 0 to 45 degrees) and holds the pelvis level on one leg. Nerve: superior gluteal (L4–S1).', view: [0.8, 0.1, -0.6] },
      { label: 'Quadriceps femoris', refs: ['Vastus lateralis muscle', 'Vastus medialis muscle', 'Vastus intermedius muscle', 'Rectus femoris muscle'], fact: 'Extends the knee, back from as much as 135 degrees of flexion to straight. Nerve: femoral (L2–L4); its tendon reflex is the knee jerk.' },
      { label: 'Hamstrings', refs: ['Long head of biceps femoris', 'Short head of biceps femoris', 'Semitendinosus muscle', 'Semimembranosus muscle'], fact: 'Flex the knee (normal range 0 to 135 degrees) and extend the hip. Nerve: sciatic, mostly its tibial part (L5–S2).', view: BACK },
      { label: 'Tibialis anterior', refs: ['Tibialis anterior muscle'], fact: 'Dorsiflexes the ankle (normal range 0 to 20 degrees) and inverts the foot. Nerve: deep fibular (L4–L5); when it is paralysed the foot drops.' },
      { label: 'Gastrocnemius and soleus', refs: ['Medial head of gastrocnemius', 'Lateral head of gastrocnemius', 'Soleus muscle'], fact: 'Plantarflex the ankle (normal range 0 to 50 degrees) through the calcaneal tendon. Nerve: tibial (S1–S2); their tendon reflex is the ankle jerk.', view: BACK },
      { label: 'Sternocleidomastoid', refs: ['Sternocleidomastoid muscle'], fact: 'One side turns the face to the opposite side (normal neck rotation 0 to 60 degrees each way); both together flex the neck. Nerve: accessory (cranial nerve XI).', view: [-0.7, 0.1, 0.8] },
      { label: 'Serratus anterior', refs: ['Serratus anterior muscle'], fact: 'Holds the shoulder blade on the chest and turns it upwards so that the arm can be raised overhead. Nerve: long thoracic (C5–C7); when it is cut the blade "wings".', view: [0.9, 0.05, 0.3] },
    ],
  },
  {
    // muscles working together in whole-body exercises (bodymotion/exercise.ts and exercisedata.ts, where each EMG number and role is sourced)
    key: 'exercises', label: 'Muscles in exercises: who does what', view: FRONT,
    scene: ['sys:muscular', 'sys:skeletal'],
    items: [
      { label: 'Quadriceps femoris', refs: ['Vastus lateralis muscle', 'Vastus medialis muscle', 'Vastus intermedius muscle', 'Rectus femoris muscle'], fact: 'In a squat these knee extensors are the prime movers: going down they keep working while gravity lengthens them (an eccentric contraction), and coming up they shorten (concentric). The kneecap glides down the femur as they lengthen.' },
      { label: 'Gluteus maximus', refs: ['Gluteus maximus muscle'], fact: 'A prime mover of the squat and of the hip hinge (Romanian deadlift): it extends the hip, lengthening under control as the trunk tips forwards and shortening to stand up. Nerve: inferior gluteal.', view: BACK },
      { label: 'Hamstrings', refs: ['Long head of biceps femoris', 'Semitendinosus muscle', 'Semimembranosus muscle'], fact: 'In a hip hinge (Romanian deadlift) they are stretched across the hip while they work (eccentric), near the long end of their force-length curve, where passive tension rises; eccentric work at long length is what most often makes them sore the next days (DOMS).', view: BACK },
      { label: 'Latissimus dorsi', refs: ['Latissimus dorsi muscle'], fact: 'The prime mover of a chin-up: it pulls the arm down to the trunk (shoulder extension and adduction) so that the body rises to the hands, a closed chain. Surface EMG measured it above 100 % of a maximal test contraction (Youdas 2010).', view: BACK },
      { label: 'Biceps brachii', refs: ['Biceps brachii muscle.g'], fact: 'In a dumbbell curl it shortens to lift (concentric) and keeps working as it lengthens to lower (eccentric): lowering the weight is not done by its antagonist. As it shortens it bulges, because a muscle keeps its volume.' },
      { label: 'Triceps brachii', refs: ['Triceps brachii muscle.g'], fact: 'In a biceps curl it is the antagonist: lengthened but quiet, held down by reciprocal inhibition in the spinal cord. In a push-up it is a prime mover, the most active of the three measured (about 73 % of a maximal contraction, Su 2026).', view: BACK },
      { label: 'Pectoralis major', refs: ['Pectoralis major muscle.g'], fact: 'A prime mover of the push-up with the triceps and the front of the deltoid; its activity is lowest while the body is lowered (the eccentric phase).' },
      { label: 'Serratus anterior', refs: ['Serratus anterior muscle'], fact: 'In a push-up and an overhead press it holds the shoulder blade on the ribs and turns it upwards: a synergist of the arm movement (the scapulohumeral rhythm). Nerve: long thoracic.', view: [0.9, 0.05, 0.3] },
      { label: 'Rectus abdominis', refs: ['Rectus abdominis muscle'], fact: 'In a plank it works without changing length (an isometric contraction), holding the body straight against gravity; measured below 45 % of a maximal contraction in the prone bridge (Ekstrom 2007).' },
      { label: 'Erector spinae', refs: ['Erector spinae.g'], fact: 'A stabiliser (fixator) in the squat and the hip hinge: it holds the spine straight, without moving it, while the hip and knee muscles make the movement.', view: BACK, inside: true },
      { label: 'Soleus', refs: ['Soleus muscle'], fact: 'With the gastrocnemius it lifts the whole body in a heel raise (closed chain: the balls of the feet stay on the floor), shortening up and lengthening down; its antagonist, tibialis anterior, is stretched and quiet.', view: BACK },
      { label: 'Tibialis anterior', refs: ['Tibialis anterior muscle'], fact: 'The antagonist of the heel raise: as the calves lift the body it is lengthened and quiet (reciprocal inhibition).' },
    ],
  },
  {
    key: 'muscles', label: 'Muscles', view: FRONT,
    scene: ['sys:muscular', 'sys:skeletal'],
    items: [
      { label: 'Biceps brachii', refs: ['Biceps brachii muscle.g'], fact: 'Bends (flexes) the elbow. It and the muscle on the back of the upper arm are the textbook antagonistic pair.' },
      { label: 'Triceps brachii', refs: ['Triceps brachii muscle.g'], fact: 'Straightens (extends) the elbow, opposing the muscle on the front of the upper arm.', view: BACK },
      { label: 'Deltoid', refs: ['Deltoid muscle.g'], fact: 'The cap of the shoulder: lifts the arm away from the side (abduction).' },
      { label: 'Pectoralis major', refs: ['Pectoralis major muscle.g'], fact: 'The large chest muscle: pulls the arm forwards and across the body.' },
      { label: 'Rectus abdominis', refs: ['Rectus abdominis muscle'], fact: 'The strap of muscle down the front of the abdomen: bends the trunk forwards and helps forced breathing out.' },
      { label: 'Trapezius', refs: ['Trapezius muscle.g'], fact: 'The kite-shaped muscle of the upper back and neck: moves and steadies the shoulder blade.', view: BACK },
      { label: 'Latissimus dorsi', refs: ['Latissimus dorsi muscle'], fact: 'The broadest muscle of the back: pulls the arm down and back, as in a pull-up.', view: BACK },
      { label: 'Gluteus maximus', refs: ['Gluteus maximus muscle'], fact: 'The largest muscle of the body: extends the hip, as in standing up or climbing.', view: BACK },
      { label: 'Quadriceps', refs: ['Rectus femoris muscle', 'Vastus lateralis muscle', 'Vastus medialis muscle', 'Vastus intermedius muscle'], fact: 'Four muscles on the front of the thigh that straighten the knee. The knee-jerk reflex contracts them.' },
      { label: 'Hamstrings', refs: ['Long head of biceps femoris', 'Short head of biceps femoris', 'Semitendinosus muscle', 'Semimembranosus muscle'], fact: 'Three muscles on the back of the thigh that bend the knee, opposing the muscles on the front.', view: BACK },
      { label: 'Gastrocnemius', refs: ['Medial head of gastrocnemius', 'Lateral head of gastrocnemius'], fact: 'The calf muscle: points the foot down (plantarflexion), as in standing on tiptoe.', view: BACK },
      { label: 'Achilles (calcaneal) tendon', refs: ['Calcaneal tendon'], fact: 'Joins the calf muscles to the heel bone. A tendon joins muscle to bone; a ligament joins bone to bone.', view: BACK },
      { label: 'Sternocleidomastoid', refs: ['Sternocleidomastoid muscle'], fact: 'Runs from behind the ear to the breastbone and collarbone: turns and tilts the head.', view: [-0.7, 0.1, 0.8] },
    ],
  },
  {
    // the immune response to a cut, asked on the phase-by-phase state (bodymotion/immune.ts)
    key: 'immuneresponse', label: 'Immune response: a cut, the node, memory', view: FRONT, ghost: ['integumentary'],
    scene: ['sys:lymphatic', 'Basilic vein@l', 'Brachial artery@l', 'Ulnar artery@l'],
    items: [
      { label: 'Cubital (supratrochlear) lymph nodes', refs: ['Cubital nodes'], fact: 'Just above the elbow on the inner side: the first nodes to receive lymph from the inner side of the forearm and hand, where an infection there is first met by B and T cells.', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Axillary lymph nodes', refs: ['Axillary nodes.g'], fact: 'Receive lymph from the whole arm, directly or after the cubital nodes; effector cells and antibody made in the arm\'s nodes pass through them on the way to the blood.', inside: true },
      { label: 'Thymus', refs: ['Thymus.g'], fact: 'A primary lymphoid organ: T cell precursors from the marrow mature here, and only about 2 percent leave as T cells; the rest fail positive or negative selection.' },
      { label: 'Spleen', refs: ['Spleen'], fact: 'Filters the blood: its red pulp removes old red cells and microbes, and in its white pulp T and B cells respond to antigens carried in the blood.', view: [0.8, 0.1, -0.5] },
      { label: 'Palatine tonsils', refs: ['Palatine tonsil'], fact: 'Lymphoid nodules under the mucosa of the throat, sampling what is breathed in and swallowed.', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Ulnar artery', refs: ['Ulnar artery@l'], fact: 'Brings blood to the forearm: neutrophils and monocytes it carries leave the blood at the inflamed venules beyond it, and later antibody and effector T cells arrive the same way.', view: [0.8, 0.1, 0.6] },
      { label: 'Left subclavian vein', refs: ['Left subclavian vein'], fact: 'Lymph leaving the nodes of the left arm, with the cells and antibody made there, enters the blood near its junction with the internal jugular vein.' },
    ],
    motion: { key: 'body:immune:phases', loop: false, phases: [], ask: 4 },
  },
  {
    key: 'immune', label: 'Lymphatic and immune organs', view: FRONT, ghost: ['integumentary'],
    scene: ['sys:lymphatic'],
    items: [
      { label: 'Spleen', refs: ['Spleen'], fact: 'Filters the blood, removes old red blood cells, stores blood, and is a place where B cells are activated.', view: [0.8, 0.1, -0.5] },
      { label: 'Thymus', refs: ['Thymus.g'], fact: 'Where T cells mature. Cells that react against the body\'s own molecules are removed here.' },
      { label: 'Tonsils', refs: ['Palatine tonsil'], fact: 'Lymphoid tissue at the back of the throat that samples what is breathed in and swallowed.', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Axillary lymph nodes', refs: ['Axillary nodes.g'], fact: 'The nodes of the armpit, which filter lymph from the arm and chest wall. In a node, B and T cells meet antigen and multiply: that is why nodes swell during infection.', inside: true },
      { label: 'Inguinal lymph nodes', refs: ['Inguinal nodes.g'], fact: 'The nodes of the groin, which filter lymph from the leg.', inside: true },
      { label: 'Cervical lymph nodes', refs: ['Lymph nodes of neck.g'], fact: 'The nodes of the neck, which filter lymph from the head: the "swollen glands" of a sore throat.', view: [0.8, 0.1, 0.6], inside: true },
      { label: 'Abdominal lymph nodes', refs: ['Abdominal lymph nodes.g'], fact: 'Nodes around the gut and aorta. Lymph from the small intestine carries absorbed fat, as chylomicrons, on its way to the blood.', inside: true },
    ],
  },
];

/** other names people search by: what they type → what the model calls it */
export const ALIASES: Record<string, string[]> = {
  'Fallopian tube': ['Uterine tube'],
  'Oviduct': ['Uterine tube'],
  'Womb': ['Uterus'],
  'Breast': ['Mammary gland'],
  'Cervix': ['Cervix of uterus'],
  'Bicuspid valve': ['Mitral valve'],
  'Left atrioventricular valve': ['Mitral valve'],
  'Right atrioventricular valve': ['Tricuspid valve'],
  'SA node': ['Sinoatrial (SA) node'],
  'Pacemaker': ['Sinoatrial (SA) node'],
  'AV node': ['Atrioventricular (AV) node'],
  'Atrioventricular bundle': ['Bundle of His (atrioventricular bundle)'],
  'Heart strings': ['Chordae tendineae of mitral valve', 'Chordae tendineae of tricuspid valve'],
  'Chordae tendineae': ['Chordae tendineae of mitral valve', 'Chordae tendineae of tricuspid valve'],
  'Ventricular septum': ['Interventricular septum'],
  'Aorta': ['Ascending aorta', 'Aortic arch', 'Thoracic aorta', 'Abdominal aorta'],
  'Inferior vena cava': ['Inferior vena cava (abdominal part)', 'Inferior vena cava (thoracic part)'],
  'Pituitary gland': ['Adenohypophysis', 'Neurohypophysis'],
  'Anterior pituitary': ['Adenohypophysis'],
  'Posterior pituitary': ['Neurohypophysis'],
  'Adrenal gland': ['Suprarenal gland'],
  'Amygdala': ['Amygdaloid body'],
  'Esophagus': ['Oesophagus'],
  'Small intestine': ['Duodenum', 'Jejunum', 'Ileum'],
  'Cecum': ['Caecum'],
  'Ileocecal valve': ['Ileocaecal valve'],
  'Posterior descending artery': ['Posterior interventricular artery (posterior descending artery)'],
  "Cowper's gland": ['Bulbourethral gland'],
  'Ampulla of Vater': ['Hepatopancreatic ampulla (of Vater)'],
  'Windpipe': ['Trachea'],
  'Voice box (larynx)': ['Thyroid cartilage', 'Cricoid cartilage', 'Arytenoid cartilage', 'Epiglottis'],
  'Larynx': ['Thyroid cartilage', 'Cricoid cartilage', 'Arytenoid cartilage', 'Epiglottis'],
  'Vas deferens': ['Ductus deferens'],
  'Seminal vesicle': ['Seminal gland'],
  'Collarbone': ['Clavicle'],
  'Shoulder blade': ['Scapula'],
  'Breastbone': ['Body of sternum', 'Manubrium of sternum', 'Xiphoid process'],
  'Sternum': ['Body of sternum', 'Manubrium of sternum', 'Xiphoid process'],
  'Kneecap': ['Patella'],
  'Thigh bone': ['Femur'],
  'Shin bone': ['Tibia'],
  'Heel bone': ['Calcaneus'],
  'Pelvis': ['Hip bone', 'Sacrum', 'Coccyx'],
  'Eardrum': ['Tympanic membrane'],
  'Eustachian tube': ['Auditory tube'],
  'Achilles tendon': ['Calcaneal tendon'],
  'Hamstrings': ['Long head of biceps femoris', 'Short head of biceps femoris', 'Semitendinosus muscle', 'Semimembranosus muscle'],
  'Quadriceps': ['Rectus femoris muscle', 'Vastus lateralis muscle', 'Vastus medialis muscle', 'Vastus intermedius muscle'],
  'Calf muscle': ['Medial head of gastrocnemius', 'Lateral head of gastrocnemius', 'Soleus muscle'],
  'Abs': ['Rectus abdominis muscle'],
  'Vagus nerve': ['Vagus nerve (X)'],
  'Optic nerve': ['Optic nerve (II)'],
  'Basal ganglia': ['Caudate nucleus', 'Putamen', 'Globus pallidus'],
  'Motor cortex': ['Precentral gyrus'],
  'Somatosensory cortex': ['Postcentral gyrus'],
  'Portal vein': ['Hepatic portal vein'],
  'Carotid artery': ['Left common carotid artery', 'Right common carotid artery'],
  'Jugular vein': ['Internal jugular vein', 'External jugular vein'],
};
