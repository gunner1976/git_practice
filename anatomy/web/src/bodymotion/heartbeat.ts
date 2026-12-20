/**
 * The heartbeat, on the body itself: the scanned heart contracting (atria, then ventricles), the impulse spreading
 * through the conducting system as a colour, the valves shown open or shut, and a Wiggers diagram (pressures, left
 * ventricular volume, ECG, heart sounds) with a pressure-volume loop (with its ESPVR and EDPVR) and live numbers, in its
 * states: rest, exercise, two conditions, preload and afterload, phase by phase, the right heart, the heart sounds and murmurs.
 *
 * What it is. The shapes are the scanned heart's (Visible Human Male, fitted to this body: README, "The heart"). What
 * moves them is worked out here from published physiology: the volume of the left ventricle over one beat (drawn
 * between textbook landmarks), the fraction of it ejected, and the descent of the base of each ventricle towards its
 * apex in systole, which was measured. Every number is a constant below with its source; a constant that is a drawing
 * choice ends in _DRAWN and says so. Sources opened for this file:
 *   OpenStax Anatomy and Physiology 2e, 19.2, 19.3, 19.4 and 20.2;
 *   Klabunde, Cardiovascular Physiology Concepts (cvphysiology.com), the seven phases of the cardiac cycle;
 *   StatPearls chapters, read as the book XML that Europe PMC serves for each NBK number;
 *   the University of Utah ECG tutorial (ecg.utah.edu, lesson 3);
 *   Andre et al. 2012, Wang et al. 2023, Bombardini et al. 2008, Cuspidi et al. 2023 (open access).
 *
 * How the picture is made (see ../player.ts for the engine):
 *   the ventricles   one `field`: for each ventricle, a frame from its apex to the middle of its inflow valve; the
 *                    cavity measured slice by slice across that axis from the meshes; in systole the base comes down
 *                    towards the apex by the measured excursion and every slice loses the ejected fraction of its
 *                    cavity, the wall keeping its volume (so it thickens: the endocardium moves in further than the
 *                    epicardium); since round 15 only the blood is shrunk, read along rays from each slice's middle, the
 *                    papillary muscles and chordae moving with it keeping their area; since round 16 the field is read
 *                    from a finer lattice round them, and each is given back the volume the move still takes from it.
 *                    The two ventricles' moves are blended by nearness; the atria above the base are pulled down with
 *                    it, fading with height.
 *   the atria        a second `field`: each atrium's cavity drawn larger and smaller about its middle, so that the left
 *                    atrium's volume follows its measured phases, the wall beyond it keeping its volume; since round
 *                    17 read over the interatrial septum from a finer lattice, where the septum is drawn thinner as it
 *                    is stretched, so that it too keeps its volume.
 *   the pericardium  both fields are read against the modelled sac: nothing goes below its floor (the slide along it is
 *                    kept) and the move fades to nothing near its rims, where it is fused to the vessels.
 *   the impulse      `deform` tracks in colour mode: a front that spreads at the published times over the atria, the
 *                    AV node, the bundle of His, the bundle branches, the Purkinje fibres and the ventricles.
 *   the valves       `deform` colour too: each valve is one scanned mesh (ring and cusps together), so its leaflets
 *                    cannot be moved; it is drawn green while it is open.
 */
import { sample, type Curve, type DeformTrack, type FieldTrack, type Motion, type MotionPhase, type Readout, type Track, type TraceTrack, type Vec3 } from '../motionspec.ts';
import type { BodyCtx, BodyMotion, BodyState } from './index.ts';
import { circulationState, heartBloodTrack, measureCirculation, RAP_REST_MMHG, type CircState } from './circulation.ts';

// ---------------------------------------------------------------- timing of one beat at rest (seconds)
/** Heart rate at rest. measured: "An average resting HR would be approximately 75 bpm but could range from 60–100" (OpenStax Anatomy and Physiology 2e, 19.4; https://openstax.org/books/anatomy-and-physiology-2e/pages/19-4-cardiac-physiology) */
const HR_REST = 75;
/** Atrial systole. measured: "Atrial systole lasts approximately 100 ms and ends prior to ventricular systole" (OpenStax A&P 2e, 19.3; https://openstax.org/books/anatomy-and-physiology-2e/pages/19-3-cardiac-cycle); "The atria begin contracting approximately 25 ms after the start of the P wave" (OpenStax A&P 2e, 19.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/19-2-cardiac-muscle-and-electrical-activity) */
const ATRIAL_SYSTOLE = 0.1, ATRIA_AFTER_P = 0.025;
/** Ventricular systole, from the closing of the AV valves to the closing of the semilunar valves. measured: "two phases, lasting a total of 270 ms"; ventricular diastole "lasts approximately 430 ms" (OpenStax A&P 2e, 19.3). At 75 a minute a beat is 800 ms: 270 + 430 + the 100 ms of atrial systole, which is how they are read here */
const V_SYSTOLE = 0.315; // S1 to S2 at rest measured by phonocardiography, 315 ± 45 ms at 71 a minute (Bombardini 2008, table 3); OpenStax\'s 270 ms would put S2 before the T wave\'s peak
/** The path of the impulse. measured: about 50 ms from the SA node to the AV node; about 100 ms through the AV node; about 25 ms from there through the bundle of His and the bundle branches to the Purkinje fibres; the ventricular muscle is all reached "in about 75 ms" (OpenStax A&P 2e, 19.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/19-2-cardiac-muscle-and-electrical-activity). Those steps add to 250 ms; the same section gives the total as about 225 ms */
const SA_TO_AV = 0.05, AV_DELAY = 0.1, HIS_TO_PURKINJE = 0.025, VENTRICLES_REACHED = 0.075;
/** The ECG's normal limits. measured: PR interval 0.12 to 0.20 s, QRS 0.06 to 0.10 s, P wave shorter than 0.12 s, QT at most 0.40 s at 70 a minute, QTc at most 0.40 s (University of Utah ECG tutorial, lesson 3; https://ecg.utah.edu/lesson/3). The PR interval here (175 ms) and QRS (75 ms) come from the conduction times above and fall inside these limits; the QT of 355 ms is drawn inside its limit (QTc by Bazett 0.355/sqrt(0.8) = 0.397 s) */
const QT_REST_DRAWN = 0.355, P_DURATION_DRAWN = 0.09;
/** Where ventricular activation begins. measured: in isolated human hearts, "the earliest" endocardial activation was on the left side of the septum, at its middle, high on the anterior paraseptal wall (just below the attachment of the mitral valve) and on the posterior paraseptal wall about a third of the way from apex to base; the septum is crossed from left to right, the apical and free walls are reached from the inside out, and "the posterobasal area" of the left ventricle and the base of the septum are excited last (Durrer, van Dam, Freud, Janse, Meijler and Arzbaecher 1970, Total excitation of the isolated human heart, Circulation 41:899; not opened here: as the reviewing panel cites it, and the standard account). The band of the septum the front is started from, as shares of the left ventricle's length from apex to base: drawn to that */
const SEPTUM_FIRST: [number, number] = [0.3, 0.55];
/** Bazett's correction, QTc = QT / √RR, used to shorten the QT at a faster rate (the Utah tutorial uses QTc; the formula is the standard one) */
const qtAt = (rr: number) => QT_REST_DRAWN * Math.sqrt(rr / (60 / HR_REST));
/** From the start of the QRS to the closing of the mitral valve (S1), and isovolumetric contraction. Not measured here: Klabunde (https://cvphysiology.com/heart-disease/hd002b, hd002e) describes the phase without a duration; 30 and 50 ms are drawn to the usual textbook figures. IVR_DRAWN (80 ms, the usual textbook figure) is now only where the search for the mitral valve's opening starts and the exercise beat's scale: isovolumetric relaxation itself ends where the relaxing ventricle meets the atrium (TAU_DRAWN below) */
const S1_AFTER_QRS_DRAWN = 0.03, IVC_DRAWN = 0.05, IVR_DRAWN = 0.08;
/**
 * Isovolumetric relaxation: the left ventricle's pressure falls from its value at S2 as one exponential, P = P(S2) e^(−t/τ),
 * the same intrinsic curve on every beat, and the mitral valve opens where it meets the left atrium's pressure (the AV
 * valves open when ventricular pressure falls below atrial: Guyton and Hall, ch. 9). So a raised atrium is met sooner: the
 * A2 to opening-snap interval shortens as left atrial (v wave) pressure rises (Ebringer, Pitt and Anderson 1970, Br Heart J
 * 32:350, PMC487332, as the reviewing panel opened it). measured: τ is the time constant of "a monoexponential fitting
 * with zero asymptote to the LV pressure decay", and "Tau of 48 ms" is an "established threshold" between normal and
 * abnormal relaxation; patients below it averaged 40.2 ± 5.1 ms (Fukuta et al. 2012, Cardiol Res Pract, PMC3332169).
 * Drawn: 37 ms, inside that normal range, which brings this model's resting ventricle from its pressure at S2 to its
 * atrium's v wave in about the textbook 80 ms. In exercise τ is drawn shorter by the share the isovolumetric phases were
 * shortened before (sympathetic drive speeds relaxation: noradrenaline shortened τ in the isolated dog heart, Weiss et al.
 * 1976, J Clin Invest 58:751, abstract)
 */
const TAU_DRAWN = 0.037;
/** The right ventricle relaxes on the same τ, from its own pressure at S2, and the tricuspid valve opens where that curve meets the right atrium (the same rule, Guyton and Hall ch. 9). From its far lower pressure it gets there sooner than the left (about 47 against 79 ms at rest, worked out). No open source found here gives the normal order or gap in milliseconds (Wikipedia's Cardiac cycle and OpenStax A&P 2e 19.3, opened, describe the AV valves opening together), so the text calls gaps under this size "about the same time" and says the order is the model's. Drawn: 5 ms */
const TRI_SAME_MS_DRAWN = 5;
/** How long rapid filling lasts before diastasis, and the share of passive filling it brings. Drawn: Klabunde (https://cvphysiology.com/heart-disease/hd002f, hd002g) describes the two phases without durations */
const RAPID_FILL_TAU_DRAWN = 0.06;
/** T wave: Klabunde puts repolarisation "Approximately 200 msec after the QRS" (https://cvphysiology.com/heart-disease/hd002d); the T is drawn peaking 70 ms before the end of the QT */

// ---------------------------------------------------------------- volumes and pressures at rest
/** End-diastolic volume of the left ventricle. measured: "typically about 120 ml" (Klabunde, https://cvphysiology.com/heart-disease/hd002a); "approximately 130 mL" in OpenStax A&P 2e, 19.3 */
const EDV_REST = 120;
/** Stroke volume and end-systolic volume. measured: ESV "~50 mL", stroke volume "~70 ml" (Klabunde, https://cvphysiology.com/heart-disease/hd002e); SV 70 to 80 mL and ESV 50 to 60 mL in OpenStax A&P 2e, 19.3. Ejection fraction 70/120 = 58 %: "Ejection fractions range from approximately 55–70 percent, with a mean of 58 percent" (OpenStax A&P 2e, 19.4) */
const ESV_REST = 50;
const EF_REST = (EDV_REST - ESV_REST) / EDV_REST;
/** Share of filling brought by atrial systole. measured: "the atrial kick, contributes the remaining 20–30 percent of filling" (OpenStax A&P 2e, 19.3); "about 10% of left ventricular filling when a person is at rest", "up to 40%" at high heart rates (Klabunde, https://cvphysiology.com/heart-disease/hd002a). 20 % is used at rest, 40 % in exercise */
const KICK_REST = 0.2, KICK_FAST = 0.4;
/** Aortic pressure. measured: 120/80 is a normal adult blood pressure (OpenStax A&P 2e, 20.2; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-2-blood-flow-blood-pressure-and-resistance); aorta 120/80 and left ventricle 120/15 mmHg (Pollock and Makaryus, Physiology, Cardiac Cycle, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK459327/) */
const SBP_REST = 120, DBP_REST = 80;
/** Left ventricular end-diastolic pressure. measured: 8 to 12 mmHg (Klabunde, https://cvphysiology.com/heart-disease/hd002a) */
const EDP_REST = 10;
/** Left atrial pressure, read as the wedge pressure. measured: "The normal pulmonary capillary wedge pressure is between 4 and 12 mmHg" (Nair and Lamaa, Pulmonary Capillary Wedge Pressure, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK557748/). The a, c and v waves and the x and y descents are named in Klabunde's phases; their heights here are drawn inside 4 to 12 */
const LA_DRAWN = { base: 7, a: 10, c: 11, x: 4, v: 12, y: 5 };
/** During ejection "ventricular pressure normally exceeds outflow tract pressure by a few mmHg", and falls slightly below it late in ejection (Klabunde, https://cvphysiology.com/heart-disease/hd002c, hd002d): 3 mmHg is drawn */
const EJECT_GRADIENT_DRAWN = 3;
/** The lowest pressure of the left ventricle, early in filling, and the dip and rise at the aortic valve's closing (the incisura and the dicrotic wave, Klabunde hd002e). Drawn */
const LV_MIN_DRAWN = 3, NOTCH_DRAWN = 6, DICROTIC_DRAWN = 3;
/** While the mitral or tricuspid valve is open the ventricle is never more than this below its atrium, so that the atrial a wave shows in the ventricle too, as it does in recorded tracings (a normal open valve holds only a small gradient). Drawn: 1 mmHg */
const AV_GRADIENT_DRAWN = 1;

// ---------------------------------------------------------------- the right heart and the veins at rest
/** Right ventricle, pulmonary artery and right atrium, mmHg. measured: right atrium mean 3 (0 to 8); right ventricle peak-systolic 25 (15 to 30), end-diastolic 4 (0 to 8); pulmonary artery peak-systolic 25 (15 to 30), end-diastolic 9 (4 to 14), mean 15 (9 to 16); left atrium mean 8, a wave 10, v wave 13 (Merck Manual Professional, table "Normal Pressures in the Heart and Great Vessels", adapted from Fowler, Cardiac Diagnosis and Treatment, 3rd ed., 1980, p. 11; https://www.merckmanuals.com/professional/multimedia/table/normal-pressures-in-the-heart-and-great-vessels). The right atrial mean is RAP_REST_MMHG in circulation.ts, which pressure.ts also reads */
const RV_SYS = 25, RV_EDP = 4, PA_SYS = 25, PA_DIA = 9, PA_MEAN_TABLE = 15;
/** The right atrial (central venous) waves: a, atrial contraction; c, the tricuspid valve closing and bulging back; x, atrial relaxation and the tricuspid ring pulled down as the ventricle contracts; v, the atrium filling from the venae cavae while the tricuspid valve is shut; y, the valve opening and the ventricle filling (LITFL, CVP measurement; https://litfl.com/cvp-measurement/, where normal is "0-6mmHg in a spontaneously breathing non-ventilated patient"). The a wave comes "just before the first heart sound or the carotid impulse" and the v wave "just after the carotid pulse" (Stanford Medicine 25, Neck vein examination; https://med.stanford.edu/stanfordmedicine25/the25/neck-exam-jugular-venous-pressure-measurement.html). Their heights are drawn inside the range above so that the mean over the beat comes out near 3 (it is computed and shown); the a wave is drawn above the v, as it usually is on the right (on the left the v is the larger, as Merck's left atrial numbers above say) */
const RA_DRAWN = { base: 2, a: 6, c: 5, x: 1, v: 5, y: 1.5 };
/** The right ventricle's lowest pressure, early in filling. Drawn */
const RV_MIN_DRAWN = 1;
/* The bedside signs named in the right heart's phases (cannon a waves in complete heart block and ventricular tachycardia, absent a waves in atrial fibrillation, a large a wave in tricuspid stenosis and pulmonary hypertension, a large v wave with a pulsatile liver in tricuspid regurgitation, the neck veins falling on inspiration and Kussmaul's sign) are from Stanford Medicine 25 (as above). Pulmonary hypertension: mean pulmonary arterial pressure > 20 mmHg at rest by right heart catheterisation (2022 ESC/ERS guidelines, DOI 10.1093/eurheartj/ehac237; read in reviews that quote its table, e.g. PMC10492255, not the guideline itself) */

// ---------------------------------------------------------------- exercise
/** Heart rate and stroke volume in exercise. measured: "In healthy young individuals, HR may increase to 150 bpm during exercise. SV can also increase from 70 to approximately 130 mL" (OpenStax A&P 2e, 19.4) */
const HR_EX = 150, SV_EX = 130;
/** How systole and diastole share a fast beat. measured, at the peak of exercise stress echocardiography (128 ± 22 a minute): systolic time 315 ± 45 ms at rest and 236 ± 40 ms at peak; diastolic time 541 ± 143 ms and 250 ± 59 ms: "Diastolic time decreased during stress more markedly than systolic time" (Bombardini et al. 2008, Cardiovasc Ultrasound 6:15, table 3; https://pmc.ncbi.nlm.nih.gov/articles/PMC2365937/). That share of systole, 236/486, is taken at 150 a minute */
const EX_SYSTOLE_SHARE = 236 / (236 + 250);
/** How stroke volume rises: end-diastolic volume up a little, end-systolic volume down more. Drawn: the source gives the stroke volume only */
const EDV_EX_DRAWN = 160;
/** Blood pressure in exercise: "sharp increments in systolic BP (SBP) and variable changes in diastolic BP"; a peak above 210 mmHg in men is an exaggerated response (Cuspidi et al. 2023, Rev Cardiovasc Med 24(3):64; https://pmc.ncbi.nlm.nih.gov/articles/PMC11263987/). 170/78 is drawn, well inside a normal response */
const SBP_EX_DRAWN = 170, DBP_EX_DRAWN = 78;
/** The PR interval in exercise: the AV node conducts faster under sympathetic drive. 120 ms, the lower limit of normal (Utah, as above), is drawn */
const PR_EX_DRAWN = 0.12;

// ---------------------------------------------------------------- two conditions
/** Severe aortic stenosis. measured: "a peak velocity of at least 4.0 m/s, a mean gradient of at least 40 mm Hg, and a valve area of 1.0 cm² or less"; the ventricle compensates by concentric hypertrophy; "Diastolic dysfunction with elevated filling pressures precedes any fall in ejection fraction"; a harsh crescendo-decrescendo systolic ejection murmur; a slow-rising, small-volume carotid pulse (pulsus parvus et tardus); a soft or absent aortic component of S2 (Pujari and Agasthi, Aortic Stenosis, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK557628/). The example's numbers are drawn: a mean gradient of 45 mmHg, the volumes of the normal heart, raised filling pressures */
const AS_DRAWN = { gradient: 45, sbp: 112, dbp: 78, edp: 20, la: { base: 15, a: 24, c: 21, x: 11, v: 18, y: 13 } };
/** Heart failure with reduced ejection fraction. measured: HFrEF is an ejection fraction of 40 % or less (Golla, Hajouli and Ludhwani, Heart Failure and Ejection Fraction, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK553115/; Shams, Goyal and Makaryus, Left Ventricular Ejection Fraction, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK459131/: normal 52 to 72 % in men). A third heart sound in an adult "is often pathological ... and caused by ventricular dilation" (Klabunde, https://cvphysiology.com/heart-disease/hd002f). The example's numbers are drawn: a dilated ventricle of 200 mL ejecting 30 %, raised filling pressures, a lower blood pressure, the resting rate kept for comparison */
const HF_DRAWN = { edv: 200, esv: 140, sbp: 104, dbp: 70, edp: 22, la: { base: 18, a: 22, c: 23, x: 16, v: 26, y: 19 } };

// ---------------------------------------------------------------- preload, afterload and contractility on the loop
/** The slope of the end-systolic pressure-volume relationship (ESPVR), end-systolic elastance, mmHg/mL. measured in 20 healthy volunteers: 2.20 (interquartile range 2.00 to 2.60) by cardiac MRI, 3.20 by 2D echocardiography, 2.57 ± 0.60 by 3D echocardiography (Zhankorazova et al. 2026, Sci Rep 16, table 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC12932827/; the table prints no unit, read here as the usual mmHg/mL). The MRI value is used. The line is drawn through the resting loop's end-systolic corner (Klabunde: "The ESPVR is determined by the line intersecting the upper left corners of the loops", https://cvphysiology.com/cardiac-function/cf024), which fixes where it meets the volume axis */
const EES_REST = 2.2;
/** A raised preload, the independent effect (aortic pressure and contractility held): the ventricle fills further and "will eject blood to the same end-systolic volume despite the increase in preload", so the stroke volume rises (Klabunde, https://cvphysiology.com/cardiac-function/cf025: in its figure from 75 to 100 mL, ejection fraction 60 to 67 %). The end-diastolic volume here is drawn 30 mL above rest, as in that figure; the end-diastolic pressure is read off the EDPVR below; the left atrial pressures are drawn raised by as much */
const EDV_PRE_DRAWN = 150;
/** A raised afterload, the independent effect (end-diastolic volume and contractility held): "this will cause a smaller stroke volume and an increase in end-systolic volume" (Klabunde, cf025, as above). The aortic pressure is drawn (150/100, as in hypertension or after a vasoconstrictor); the end-systolic volume is where the ESPVR reaches the end-systolic pressure, worked out */
const SBP_AFTER_DRAWN = 150, DBP_AFTER_DRAWN = 100;

// ---------------------------------------------------------------- heart sounds, drawn
/**
 * The splitting of the second heart sound. Sources, opened: Merck Manual Professional, Cardiac Auscultation
 * (https://www.merckmanuals.com/professional/cardiovascular-disorders/approach-to-the-cardiac-patient/cardiac-auscultation):
 * "S2 splits with inspiration because intrathoracic pressure decreases, drawing more blood into the right ventricle and
 * postponing pulmonic valve closure", "typically audible only during inspiration"; in complete right bundle branch block
 * or pulmonic stenosis S2 "is widely split but still varies with the respiratory cycle"; with a secundum atrial septal
 * defect "P2 is delayed but does not vary with respiration, resulting in a wide fixed split"; in left bundle branch block
 * or aortic stenosis "S2 may split in expiration and be single in inspiration", paradoxical splitting. Dornbush,
 * Turnquest and Rozeik, Physiology, Heart Sounds (StatPearls, NBK541010): the aortic valve closes sooner and A2 is the
 * louder component. Where A2 and P2 fall after the aortic valve's closing in this model's beat, ms, breathing out and
 * breathing in: drawn (the sources give the patterns, not the intervals)
 */
const SPLIT_DRAWN: { name: string; out: [number, number]; in: [number, number] }[] = [
  { name: 'Normal', out: [0, 10], in: [0, 40] },
  { name: 'Right bundle branch block (wide)', out: [0, 45], in: [0, 70] },
  { name: 'Atrial septal defect (wide, fixed)', out: [0, 55], in: [0, 55] },
  { name: 'Left bundle branch block (paradoxical)', out: [45, 5], in: [45, 40] },
];
/**
 * The murmurs, each where it falls in the beat. Sources, opened: aortic stenosis, "a midsystolic, crescendo-decrescendo
 * murmur with radiation toward the neck"; mitral regurgitation, "a holosystolic murmur that is heard best at the apex of
 * the heart, with the sound radiating to the left axilla"; tricuspid regurgitation, "a high-pitched, blowing,
 * holosystolic murmur ... increases with inspiration" (Douedi et al., Mitral Regurgitation, StatPearls, NBK553135); the
 * holosystolic murmur "maintains the same intensity throughout systole and extends from S1 to S2" (Merck, as above);
 * aortic regurgitation, "a high-pitched, blowing, decrescendo early-diastolic sound" that "starts immediately after the
 * second heart sound", with a wide pulse pressure and, at the apex, the Austin Flint rumble (Heaton et al., Aortic
 * Regurgitation, StatPearls, NBK557428); mitral stenosis, "An opening snap occurring shortly after the A2 component", whose
 * interval from A2 "shortens as stenosis becomes more severe", then "a low-pitched, middiastolic rumbling murmur with
 * presystolic accentuation" (Alahmadi et al., Mitral Stenosis, StatPearls, NBK430742); "S1 is loud in mitral stenosis"
 * and diastolic murmurs "are always abnormal" (Merck). The loudness of each murmur is drawn. The opening snap is not
 * placed by a drawn interval: it is the stenosed valve opening, so it falls where the left ventricle's pressure drops
 * below the left atrium's on the mitral-stenosis beat's own curves (worked out below, `snapAt`), and the rumble starts there
 * (the valve opens when ventricular pressure falls below atrial pressure: Guyton and Hall, ch. 9 and 23)
 */
/** The two lesions' pressures on the pressure graph: the left atrial v wave in mitral regurgitation, and the aortic pressure in chronic aortic regurgitation (a widened pulse pressure: Heaton et al., as above), mmHg. Drawn */
const MR_V_DRAWN = 35, AR_DRAWN = { sbp: 150, dbp: 50 };
/** Mitral stenosis in the five-beat murmur tour. measured (as directions and bedside thresholds, not this example's values): "Left atrial (LA) size and pressure increase progressively to compensate for mitral stenosis", "pulmonary venous and capillary pressures also increase"; severe is a "valve area ≤ 1.5 cm2"; balloon commissurotomy is considered with an "exercise-induced mean transmitral gradient > 15 mm Hg or pulmonary capillary occlusion pressure > 25 mm Hg" (Merck Manual Professional, Mitral Stenosis; https://www.merckmanuals.com/professional/cardiovascular-disorders/valvular-disorders/mitral-stenosis); the diastolic gradient between a high left atrial and a normal left ventricular pressure (Guyton and Hall, ch. 23). Drawn: the left atrial waves lifted 15 mmHg (a mean of about 23 over the beat, worked out from the curve; 27 at the v wave), the ventricle held below the atrium in filling by up to 12 mmHg, the left ventricle's own filling pressure normal */
const MS_LIFT_DRAWN = 15, MS_GRADIENT_DRAWN = 12;
/** How bedside manoeuvres change murmurs. measured (as directions, not sizes), from the table "Maneuvers That Aid in Diagnosis of Murmurs" of the Merck Manual Professional, Cardiac Auscultation (https://www.merckmanuals.com/professional/cardiovascular-disorders/approach-to-the-cardiac-patient/cardiac-auscultation): Valsalva "Augments murmur of hypertrophic obstructive cardiomyopathy and mitral valve prolapse" and "Reduces murmurs of aortic stenosis, mitral regurgitation, and tricuspid stenosis"; release of Valsalva "Augments murmurs of aortic stenosis, aortic regurgitation (after 4 or 5 beats)"; squatting "Augments murmurs of aortic regurgitation, aortic stenosis, mitral regurgitation and diastolic murmur of mitral stenosis" and "Reduces murmur of hypertrophic obstructive cardiomyopathy and mitral valve prolapse"; isometric handgrip "Augments murmurs of mitral regurgitation and aortic regurgitation and diastolic murmur of mitral stenosis" and "Reduces murmurs of aortic stenosis, hypertrophic obstructive cardiomyopathy, mitral valve prolapse" */
const MANOEUVRES_MERCK = [
  { name: 'Valsalva (straining)', effect: 'louder: HOCM, MVP · softer: AS, MR' },
  { name: 'Release of Valsalva', effect: 'louder after 4–5 beats: AS, AR' },
  { name: 'Squatting', effect: 'louder: AS, MR, AR, MS · softer: HOCM, MVP' },
  { name: 'Handgrip', effect: 'louder: MR, AR, MS · softer: AS, HOCM, MVP' },
];
/** How a drawn sound is made: a burst of a few cycles, or a murmur's noise under its envelope; the cycles are at about the pitch of life (heart sounds are mostly 20 to a few hundred hertz; these are about 30 to 250), and show because the state is played ten times slower. Drawn */
const burst = (t: number, at: number, dur: number, amp: number) => { const u = (t - at) / dur; return u <= -0.5 || u >= 0.5 ? 0 : amp * Math.cos(Math.PI * u) ** 2 * Math.sin(2 * Math.PI * 3.5 * u); };
const hiss = (t: number, env: number, pitch = 1) => (env <= 0 ? 0 : env * (0.5 * Math.sin(2 * Math.PI * 61 * pitch * t) + 0.3 * Math.sin(2 * Math.PI * 97 * pitch * t + 1.3) + 0.2 * Math.sin(2 * Math.PI * 143 * pitch * t + 2.1)));

// ---------------------------------------------------------------- the moving heart
/** How far the base of each ventricle comes down towards its apex in systole. measured by cardiac MRI in healthy volunteers: mitral annular plane systolic excursion 14.4 mm and tricuspid annular plane systolic excursion 20.7 mm, men (Andre et al. 2012, J Cardiovasc Magn Reson 14(Suppl 1):M3, tables 1 and 2; https://pmc.ncbi.nlm.nih.gov/articles/PMC3305022/). "the apex is relatively stationary" (Wang et al. 2023, Eur Heart J Cardiovasc Imaging 24(10):1384-1393, M-mode MAPSE 14.0 mm septal and 15.5 mm lateral; https://pmc.ncbi.nlm.nih.gov/articles/PMC10531139/). They are the values at the resting ejection fraction; the excursion is drawn in proportion to the fraction ejected */
const MAPSE = 0.0144, TAPSE = 0.0207;
// (Drawn: the right ventricle is asked the left's ejection fraction (the two eject the same stroke volume); on the moved meshes it loses about 45 % at rest, the left 57 % (its scale-up at the bound of GAIN_DRAWN). The right's larger volume is not modelled.)
/** The twist of the left ventricle in systole: seen from the apex the apex turns counterclockwise and the base clockwise, most in the inner layer. measured by tagged MRI in young adults (21 to 35 years): peak apical rotation 8.3 ± 1.4° in the endocardium and 5.5 ± 1.3° in the epicardium, peak basal rotation −5.2 ± 1.3° and −4.2 ± 1.8°, peak twist 12.1 ± 2.6° and 10.4 ± 2.6° (Tavakoli and Sahba 2014, Cardiovasc Diagn Ther 4(2):56, table; https://pmc.ncbi.nlm.nih.gov/articles/PMC3996236/). By 3D speckle tracking: basal −3.24 ± 2.02°, apical 9.08 ± 3.04°, twist 11.70° (Nemes et al. 2021, Quant Imaging Med Surg 11(4):1613; https://pmc.ncbi.nlm.nih.gov/articles/PMC7930670/). Used here: the MRI layers, in degrees, at the end of a resting systole; between apex and base the turn is drawn in proportion to height, and between the inner and the outer layer in proportion to the distance across the wall */
const TWIST = { apexEndo: 8.3, apexEpi: 5.5, baseEndo: -5.2, baseEpi: -4.2 };
/** How far out from the cavity's edge the outer layer's numbers are reached, as a share of the cavity's radius. Drawn (thicker than the left ventricular wall at the end of filling, which is about 0.22 to 0.42 of the cavity's radius: relative wall thickness, Lang et al. 2015, Eur Heart J Cardiovasc Imaging 16:233, table 6) */
const EPI_AT_DRAWN = 0.8;
/** The left atrium over the beat, by cardiac MRI of healthy men (n = 60 of 120, 20 to 80 years): total emptying fraction 58 % (reservoir: from its largest, at the end of ventricular systole, to its smallest, after atrial systole), passive emptying fraction 33 % (conduit: in early diastole, before atrial systole), active emptying fraction 37 % of the volume left before atrial systole (booster pump). The right atrium: 54 %, 34 % and 30 % (Maceira, Cosín-Sales, Prasad and Pennell 2016, J Cardiovasc Magn Reson 18:64, tables 1 and 6; https://pmc.ncbi.nlm.nih.gov/articles/PMC5056480/). Both atria are drawn with the left atrium's: they share one field */
const LA_TEF = 0.58, LA_PEF = 0.33, LA_AEF = 0.37;
/** How much darker red the ventricles are drawn in diastole, when the left coronary arteries fill: coronary flow to the left ventricle peaks in diastole, because the contracting muscle compresses its intramural vessels in systole, most in the inner layer (Physiology, Coronary Circulation, StatPearls; https://www.ncbi.nlm.nih.gov/books/NBK482413/: seen in a search result only, the page could not be opened). Only the direction is sourced: the tint and how much of it are drawn */
const BLUSH_DRAWN: [number, number, number, number] = [0.55, 0.03, 0.06, 0.16];
/** How far above the base the atria and great vessels are still pulled down with it; how far from the heart's surface tissue is still carried whole, and where it is left alone: metres. Drawn */
const BASE_REACH_DRAWN = 0.03, CARRY_DRAWN = 0.004, LET_GO_DRAWN = 0.016;
/** The spacing of the lattice the two fields are worked out on, and of the slices the cavities are measured in: metres. Drawn */
const LATTICE_DRAWN = 0.003, SLICE_DRAWN = 0.0015;
/** The two atria's moves are blended by nearness, each drawing a point towards its own atrium's middle. Where the atria lie back to back (the interatrial septum, their walls about 8 mm from cavity to cavity here) the two moves point opposite ways, and a blend by nearness alone switched from one to the other within a lattice step: the reservoir phase then drew the two septal walls through each other by up to about 9 mm (measured by pipeline/heart/landmarks.py, which places the septum and fossa ovalis there). Within this distance of both atria the weights level off, so the septum is moved as one wall, by the mean of the two moves (it is shared by both atria and bulges little either way). Drawn: metres */
const ATRIA_BLEND_DRAWN = 0.01;
const VENT_BLEND_DRAWN = 0.006;
/** The most of its area a slice may lose (more and its middle closes to a point), and the bounds of the scale-up of each
 * ventricle's loss (see `measure`). The right ventricle's crescent loses far less on the moved meshes than its slices are
 * asked to (the septum moves with the left ventricle, the outflow tract and the ring held near the sac's rims, the fold
 * check's smoothing): asked the resting fraction it loses about 22 %. Where the scale-up asks a slice for more than it
 * can lose, the rest is taken as a larger inward move of the wall (`inward` in `systole`), not a larger descent of the
 * base (which stays the measured TAPSE) nor an outward one. Before round 14 the scale-up stopped at 1.6, where the slices
 * reached their limit, and the right ventricle lost 44 %. Since round 16 the scale-up is worked out four times over (three
 * before), as it settles more slowly with the papillary muscles kept whole. Drawn */
const SLICE_LOSS_MAX_DRAWN = 0.92, GAIN_DRAWN: [number, number] = [0.7, 3.5], GAIN_PASSES_DRAWN = 4;
/** The ventricles' moves are read from each cavity's slices, about the slice's middle. Slice by slice (SLICE_DRAWN apart)
 * the middle of the right ventricle's crescent jumps where the slices reach the tricuspid valve (by about 20 mm within
 * 4 mm of the axis on the male heart: the valve's leaflets close one slice off and the next is cut through the ring), and a
 * move turned about a middle that jumps folds space there (found by pipeline/heart/landmarks.py's Jacobian check: least
 * about −10 over the tricuspid valve in exercise before round 14). So the move is read from the cavity in slabs this
 * thick instead: each slab's area is the mean of its slices' and its middle their area-weighted mean (the middle of the
 * slab's free space), with Gaussian weights of this standard deviation along the axis. The volumes measured are not
 * changed by it. Drawn: metres */
const SLAB_SIGMA_DRAWN = 0.004;
/**
 * Nothing in the heart passes through anything: the map p → p + k·(ventricles' field) + a·(atria's field) must not fold
 * space (its Jacobian determinant above zero) at any share either field is applied with. The ventricles' move, blended
 * from two chambers' slice models, the atria's, blended from two centres, both let go outside the heart and held at the
 * pericardium's floor and rims, change quickly in places (where two chambers' moves meet, at the valve rings, just
 * outside the walls); there the space folded (least determinant over the scanned heart's vertices −10.2, over the
 * landmarks −4.9, before round 14). So once both fields are worked out, the lattice is smoothed where it folds: every
 * lattice cell whose determinant, read at its eight corners as the shader's reading between the points gives it there,
 * falls below FOLD_MIN_DRAWN at any of the shares tried (the largest share of the ventricles' field any state uses, alone
 * and with the atria's field at its largest either way; half of it with the atria at their largest; the atria's field
 * alone either way) has its corners moved FOLD_STEP_DRAWN of the way to the mean of their six neighbours, both fields
 * alike, and the cells round them are checked again; at most FOLD_ROUNDS_DRAWN rounds, or until FOLD_STALL_DRAWN rounds
 * bring no fewer cells. Points held still at the sac's rims stay still; the floor's hold is not put back (the pericardium
 * check, pipeline/heart/pericardium.py, still finds nothing crossing the sac). Drawn (a margin above 0, the share of a
 * step, two limits)
 */
const FOLD_MIN_DRAWN = 0.05, FOLD_STEP_DRAWN = 1, FOLD_ROUNDS_DRAWN = 300, FOLD_STALL_DRAWN = 5;
/**
 * The pericardium holds the beating heart. Its fibrous layer is fused to the central tendon of the diaphragm below and
 * to the great vessels where they leave it, and it does not move with the beat (Omole, Nassereddin and Launico, Anatomy,
 * Thorax, Pericardium, StatPearls 2024, NBK482256: "The broad base overlies and fuses with the central fibrous area of the
 * diaphragm"; its apex is "fused to the roots of the great vessels"). In systole the base comes down while "the apex is relatively stationary" (Wang et al. 2023, above), and the
 * inferior wall slides along the diaphragm instead of pressing into it. So both fields are read against the modelled sac
 * (pipeline/heart/pericardium.py), when it is loaded: no point is moved below the sac's floor (the downward part of its
 * move is taken away, smoothly, as it nears the floor; the slide along the floor is kept), and the move fades to nothing
 * near the sac's rims, where it is fused to the vessels. Distances in metres, drawn: the move is whole beyond
 * PIN_FAR_DRAWN from a rim and nothing within PIN_NEAR_DRAWN; at the floor a point is kept FLOOR_MARGIN_DRAWN above it
 */
const PIN_NEAR_DRAWN = 0.008, PIN_FAR_DRAWN = 0.03, FLOOR_MARGIN_DRAWN = 0.0015;
/** The right ventricle's frame runs from its apex to the middle of the tricuspid valve, so read in it the outflow tract
 * and the pulmonary valve, far off that axis, would come down as far as the tricuspid ring itself and leave the walls
 * round them behind. Within the first of these distances of the pulmonary valve the right ventricle's move is drawn at
 * the share given, rising to the whole of it by the second (metres; all drawn) */
const OUTFLOW_DRAWN = { share: 0.5, near: 0.01, far: 0.03 };
/** The side the heart is looked at from when the beat starts: from the front and a little to the left and above. Drawn */
const VIEW_DRAWN: Vec3 = [0.3, 0.2, 1];

// ---------------------------------------------------------------- small vector helpers
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const smooth = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
function mean(P: Float32Array): Vec3 { const n = P.length / 3, c: Vec3 = [0, 0, 0]; for (let i = 0; i < n; i++) { c[0] += P[i * 3] / n; c[1] += P[i * 3 + 1] / n; c[2] += P[i * 3 + 2] / n; } return c; }
function farthest(P: Float32Array, from: Vec3): Vec3 { let best = -1, k = 0; for (let i = 0; i < P.length; i += 3) { const d = (P[i] - from[0]) ** 2 + (P[i + 1] - from[1]) ** 2 + (P[i + 2] - from[2]) ** 2; if (d > best) { best = d; k = i; } } return [P[k], P[k + 1], P[k + 2]]; }
function extremeAlong(P: Float32Array, dir: Vec3): Vec3 { let best = Infinity, k = 0; for (let i = 0; i < P.length; i += 3) { const d = P[i] * dir[0] + P[i + 1] * dir[1] + P[i + 2] * dir[2]; if (d < best) { best = d; k = i; } } return [P[k], P[k + 1], P[k + 2]]; }
const cat = (...l: Float32Array[]) => { const out = new Float32Array(l.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of l) { out.set(x, o); o += x.length; } return out; };

// ---------------------------------------------------------------- a ventricle: its frame and its cavity, slice by slice
interface Frame { o: Vec3; a: Vec3; e1: Vec3; e2: Vec3; L: number }
function frameOf(apex: Vec3, base: Vec3): Frame {
  const a = unit(sub(base, apex)); let e1 = cross(a, [0, 1, 0]); if (len(e1) < 1e-3) e1 = cross(a, [1, 0, 0]); e1 = unit(e1);
  return { o: apex, a, e1, e2: cross(a, e1), L: len(sub(base, apex)) };
}
const local = (F: Frame, x: number, y: number, z: number): Vec3 => { const d: Vec3 = [x - F.o[0], y - F.o[1], z - F.o[2]]; return [dot(d, F.e1), dot(d, F.e2), dot(d, F.a)]; };
interface Cavity { A: Float32Array; cx: Float32Array; cy: Float32Array; dz: number; volume: number; measured: boolean;
  /** where measured: the free space itself, slice by slice (cubes of `h` across the axis from `lo`, `nx` by `ny` a slice) */
  grid?: { lo: [number, number]; nx: number; ny: number; h: number; free: Uint8Array } }
/**
 * The cavity of a ventricle, measured: the meshes that bound it (its wall, the septum, its two valves) are filled in on a
 * grid of cubes in the ventricle's own frame (inside or outside by counting crossings along a line), and each slice
 * across the axis, from apex to base, gives the free space that the wall encloses: its area and its middle.
 */
function cavity(F: Frame, surfs: { positions: Float32Array; index: ArrayLike<number> }[]): Cavity | null {
  const h = SLICE_DRAWN, lo: Vec3 = [Infinity, Infinity, 0], hi: Vec3 = [-Infinity, -Infinity, F.L];
  const loc = surfs.map((s) => { const P = new Float32Array(s.positions.length); for (let i = 0; i < P.length; i += 3) { const q = local(F, s.positions[i], s.positions[i + 1], s.positions[i + 2]); P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2]; for (let a = 0; a < 2; a++) { lo[a] = Math.min(lo[a], q[a]); hi[a] = Math.max(hi[a], q[a]); } } return P; });
  if (!Number.isFinite(lo[0])) return null;
  for (let a = 0; a < 2; a++) { lo[a] -= 2 * h; hi[a] += 2 * h; }
  const nx = Math.ceil((hi[0] - lo[0]) / h), ny = Math.ceil((hi[1] - lo[1]) / h), nz = Math.max(2, Math.ceil(F.L / h));
  if (nx * ny * nz > 4e6) return null;
  const occ = new Uint8Array(nx * ny * nz), flip = new Uint8Array(nx * ny * nz);
  surfs.forEach((s, m) => {
    const P = loc[m], I = s.index; flip.fill(0);
    for (let t = 0; t + 2 < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ay = P[a + 1], az = P[a + 2], by = P[b + 1], bz = P[b + 2], cy = P[c + 1], cz = P[c + 2];
      const d0 = (by - ay) * (cz - az) - (cy - ay) * (bz - az);
      if (Math.abs(d0) < 1e-14) continue;
      const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - lo[1]) / h - 0.5)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - lo[1]) / h - 0.5));
      const k0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) / h - 0.5)), k1 = Math.min(nz - 1, Math.floor(Math.max(az, bz, cz) / h - 0.5));
      for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
        const y = lo[1] + (j + 0.5) * h, z = (k + 0.5) * h;
        const u = ((y - ay) * (cz - az) - (cy - ay) * (z - az)) / d0, v = ((by - ay) * (z - az) - (y - ay) * (bz - az)) / d0;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const x = P[a] + u * (P[b] - P[a]) + v * (P[c] - P[a]), i = Math.max(0, Math.ceil((x - lo[0]) / h - 0.5));
        if (i < nx) flip[(k * ny + j) * nx + i] ^= 1;
      }
    }
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { let on = 0; const r = (k * ny + j) * nx; for (let i = 0; i < nx; i++) { on ^= flip[r + i]; if (on) occ[r + i] = 1; } }
  });
  const A = new Float32Array(nz), cx = new Float32Array(nz), cy = new Float32Array(nz), n2 = nx * ny;
  const free = new Uint8Array(nz * nx * ny);
  const wall = new Uint8Array(n2), seen = new Int32Array(n2), stack = new Int32Array(n2);
  for (let k = 0; k < nz; k++) {
    const s = occ.subarray(k * n2, (k + 1) * n2);
    // the wall a little thicker (closes pinholes between meshes), then the free space reached from the edge of the slice
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let w = 0; for (let b = -1; b <= 1 && !w; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < ny && s[jj * nx + ii]) { w = 1; break; } } wall[j * nx + i] = w; }
    seen.fill(0); let label = 1, best = 0, bestN = 0;
    const flood = (start: number, mark: number) => { let top = 0, count = 0; stack[top++] = start; seen[start] = mark; while (top) { const q = stack[--top]; count++; const i = q % nx, j = (q / nx) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const r = jj * nx + ii; if (!seen[r] && !wall[r]) { seen[r] = mark; stack[top++] = r; } } } return count; };
    for (let i = 0; i < nx; i++) for (const j of [0, ny - 1]) { const r = j * nx + i; if (!seen[r] && !wall[r]) flood(r, -1); }
    for (let j = 0; j < ny; j++) for (const i of [0, nx - 1]) { const r = j * nx + i; if (!seen[r] && !wall[r]) flood(r, -1); }
    for (let r = 0; r < n2; r++) if (!seen[r] && !wall[r]) { const c = flood(r, ++label); if (c > bestN) { bestN = c; best = label; } }
    if (!best) continue;
    // the largest enclosed space, grown back by the cube taken off, where it is not the wall itself
    let area = 0, sx = 0, sy = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const r = j * nx + i; if (s[r]) continue;
      let near = seen[r] === best;
      for (let b = -1; b <= 1 && !near; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < nx && jj < ny && seen[jj * nx + ii] === best) { near = true; break; } }
      if (near) { area++; sx += lo[0] + (i + 0.5) * h; sy += lo[1] + (j + 0.5) * h; free[k * n2 + r] = 1; }
    }
    A[k] = area * h * h; cx[k] = sx / area; cy[k] = sy / area;
  }
  const C = finish(A, cx, cy, h, true);
  if (C) C.grid = { lo: [lo[0], lo[1]], nx, ny, h, free };
  return C;
}
/** smooth the slices a little, give the empty ones (at the apex) the middle of the nearest, and add up the volume */
function finish(A: Float32Array, cx: Float32Array, cy: Float32Array, dz: number, measured: boolean): Cavity | null {
  const n = A.length, first = A.findIndex((v) => v > 0);
  if (first < 0) return null;
  let lastGood = first;
  for (let k = 0; k < n; k++) { if (A[k] > 0) lastGood = k; else { cx[k] = cx[k < first ? first : lastGood]; cy[k] = cy[k < first ? first : lastGood]; } }
  const s = (X: Float32Array) => { const c = X.slice(); for (let k = 1; k < n - 1; k++) X[k] = (c[k - 1] + 2 * c[k] + c[k + 1]) / 4; };
  s(A); s(cx); s(cy);
  let volume = 0; for (let k = 0; k < n; k++) volume += A[k] * dz;
  return { A, cx, cy, dz, volume: volume * 1e6, measured };
}
/** where there are no surfaces to measure (the check script): a cavity like half an ellipsoid inside the points' extent */
function guessCavity(F: Frame, P: Float32Array): Cavity | null {
  let w = Infinity; const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) { const q = local(F, P[i], P[i + 1], P[i + 2]); for (let a = 0; a < 2; a++) { lo[a] = Math.min(lo[a], q[a]); hi[a] = Math.max(hi[a], q[a]); } }
  w = Math.min(hi[0] - lo[0], hi[1] - lo[1]); if (!(w > 0)) return null;
  const n = Math.max(2, Math.ceil(F.L / SLICE_DRAWN)), A = new Float32Array(n), cx = new Float32Array(n), cy = new Float32Array(n), R = 0.3 * w;
  for (let k = 0; k < n; k++) { const z = (k + 0.5) / n; A[k] = Math.PI * (R * Math.sin(Math.PI * 0.5 * Math.min(1, z / 0.7))) ** 2; }
  return finish(A, cx, cy, F.L / n, false);
}
/** the cavity read in slabs of SLAB_SIGMA_DRAWN: each slice's area the Gaussian-weighted mean of the slices', its middle their area-weighted mean (its volume kept as measured) */
function slabs(C: Cavity): Cavity {
  const n = C.A.length, A = new Float32Array(n), cx = new Float32Array(n), cy = new Float32Array(n), reach = Math.ceil((3 * SLAB_SIGMA_DRAWN) / C.dz);
  for (let k = 0; k < n; k++) {
    let w = 0, a = 0, sx = 0, sy = 0;
    for (let j = Math.max(0, k - reach); j <= Math.min(n - 1, k + reach); j++) { const g = Math.exp(-0.5 * (((j - k) * C.dz) / SLAB_SIGMA_DRAWN) ** 2); w += g; a += g * C.A[j]; sx += g * C.A[j] * C.cx[j]; sy += g * C.A[j] * C.cy[j]; }
    A[k] = a / w; cx[k] = a > 0 ? sx / a : C.cx[k]; cy[k] = a > 0 ? sy / a : C.cy[k];
  }
  return { ...C, A, cx, cy };
}
const profile = (C: Cavity, X: Float32Array, z: number) => { const f = clamp(z / C.dz - 0.5, 0, X.length - 1), i = Math.min(X.length - 2, Math.floor(f)); return X[i] + (X[i + 1] - X[i]) * (f - i); };

interface Ventricle {
  F: Frame; C: Cavity; exc: number;
  /** the cavity read in slabs (SLAB_SIGMA_DRAWN): what the move is worked out from */
  M: Cavity;
  /** a correction to the cavity's loss, so that the moved meshes lose the fraction asked for (the lattice blurs the move a little: see `measure`); and the fraction they then lose, measured, or null where it cannot be */
  gain: number; lost: number | null;
  /** the blood along rays from each slab's middle (see `rays`); null where the cavity was not measured from the meshes */
  rays: Rays | null;
}
/**
 * What a ventricle ejects is blood. Each slab of the cavity is read along `angles` rays from its middle, in `steps`
 * steps of equal area (r² from 0 to the farthest free space, `umax`): `Bn` and `Bf` are how much of the ray so far is
 * blood (in m² of r², added up) within `near` of the papillary muscles and chordae (rising from the first distance to
 * the second) and farther off, and `R` the ray's whole free space over its blood. Blood is the cavity's free space as
 * measured (`cavity`) less the papillary muscles and chordae, which stand in it but are muscle and tendon: in life they
 * keep their volume (the papillary muscles shorten and thicken as they contract) and only the blood round them is
 * ejected; the blood within `margin` of them is counted as less and less blood towards their surface. `systole` shrinks
 * only the blood along a ray, by the slice's loss made up for what does not shrink on the ray (×R), at most `lossNear`
 * of the blood near them (so that the cells beside them do not fold at the exercise share) and `lossFar` of the rest,
 * and moves everything else on the ray keeping its area. The slices are read in slabs as the cavity's middles are
 * (Gaussian weights, SLAB_SIGMA_DRAWN), four samples a step. The papillary muscles and chordae are found on a grid of
 * `cell` metres in the ventricle's frame: the cubes their surfaces pass through and every cube of a slice they enclose
 * (a cube more all round closes small holes between their triangles and is taken off again), and the distance from them
 * by a chamfer. Drawn (`lossNear` 0.8 in round 15, 0.75 since round 16, where the move is read from the finer lattice
 * round them: at 0.8 the blood beside them, at the largest share, folded there before the fold check)
 */
const RAYS_DRAWN = { angles: 64, steps: 64, cell: 0.00075, margin: 0.0015, near: [0.002, 0.006], lossNear: 0.75, lossFar: 0.97 };
interface Rays { Bn: Float32Array; Bf: Float32Array; R: Float32Array; umax: number }
/** the papillary muscles and chordae on a grid in the ventricle's frame: a lookup of the distance from them (0 inside; `pad` metres of the grid round them) */
function solidOf(F: Frame, S: Surf[], pad: number): ((x: number, y: number, z: number) => number) | null {
  const h = RAYS_DRAWN.cell;
  const loc = S.map((x) => { const P = new Float32Array(x.positions.length); for (let i = 0; i < P.length; i += 3) P.set(local(F, x.positions[i], x.positions[i + 1], x.positions[i + 2]), i); return P; });
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const P of loc) for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], P[i + a]); hi[a] = Math.max(hi[a], P[i + a]); }
  if (!Number.isFinite(lo[0])) return null;
  for (let a = 0; a < 3; a++) { lo[a] -= pad + 3 * h; hi[a] += pad + 3 * h; }
  const nx = Math.ceil((hi[0] - lo[0]) / h), ny = Math.ceil((hi[1] - lo[1]) / h), nz = Math.ceil((hi[2] - lo[2]) / h);
  if (nx * ny * nz > 8e6) return null;
  const occ = new Uint8Array(nx * ny * nz), cellOf = (x: number, y: number, z: number) => { const i = Math.floor((x - lo[0]) / h), j = Math.floor((y - lo[1]) / h), k = Math.floor((z - lo[2]) / h); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : (k * ny + j) * nx + i; };
  // the cubes the triangles pass through (each triangle sampled at half a cube)
  S.forEach((x, m) => {
    const P = loc[m], I = x.index;
    for (let t = 0; t + 2 < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, e = Math.max(Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]), Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]), Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1], P[c + 2] - P[b + 2]));
      const ns = Math.max(1, Math.ceil(e / (0.5 * h)));
      for (let u = 0; u <= ns; u++) for (let v = 0; u + v <= ns; v++) { const wu = u / ns, wv = v / ns, w0 = 1 - wu - wv, o = cellOf(w0 * P[a] + wu * P[b] + wv * P[c], w0 * P[a + 1] + wu * P[b + 1] + wv * P[c + 1], w0 * P[a + 2] + wu * P[b + 2] + wv * P[c + 2]); if (o >= 0) occ[o] = 1; }
    }
  });
  // a cube more all round, in each slice what that encloses, and the cube taken off again (keeping the cubes the surfaces pass through)
  const near = (G: Uint8Array, i: number, j: number, k: number, all: boolean) => { for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b, kk = k + c, on = ii >= 0 && jj >= 0 && kk >= 0 && ii < nx && jj < ny && kk < nz && G[(kk * ny + jj) * nx + ii] === 1; if (on !== all) return !all; } return all; };
  const grown = new Uint8Array(occ.length);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) grown[(k * ny + j) * nx + i] = near(occ, i, j, k, false) ? 1 : 0;
  const n2 = nx * ny, outside = new Uint8Array(n2), stack = new Int32Array(n2);
  for (let k = 0; k < nz; k++) {
    const sl = grown.subarray(k * n2, (k + 1) * n2); outside.fill(0); let top = 0;
    const push = (r: number) => { if (!outside[r] && !sl[r]) { outside[r] = 1; stack[top++] = r; } };
    for (let i = 0; i < nx; i++) { push(i); push((ny - 1) * nx + i); }
    for (let j = 0; j < ny; j++) { push(j * nx); push(j * nx + nx - 1); }
    while (top) { const r = stack[--top], i = r % nx, j = (r / nx) | 0; if (i > 0) push(r - 1); if (i < nx - 1) push(r + 1); if (j > 0) push(r - nx); if (j < ny - 1) push(r + nx); }
    for (let r = 0; r < n2; r++) if (!outside[r]) sl[r] = 1;
  }
  const solid = new Uint8Array(occ.length);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = (k * ny + j) * nx + i; solid[o] = occ[o] || (grown[o] && near(grown, i, j, k, true)) ? 1 : 0; }
  // the distance from them, over the grid (a chamfer distance: two passes, each cube taking the least of its neighbours'
  // plus the step to them)
  const D = new Float32Array(solid.length).fill(Infinity);
  for (let o = 0; o < solid.length; o++) if (solid[o]) D[o] = 0;
  const nb: [number, number, number, number][] = [];
  for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (c < 0 || (c === 0 && b < 0) || (c === 0 && b === 0 && a < 0)) nb.push([a, b, c, h * Math.hypot(a, b, c)]);
  for (const sign of [1, -1]) for (let kk = 0; kk < nz; kk++) for (let jj = 0; jj < ny; jj++) for (let ii = 0; ii < nx; ii++) {
    const k = sign > 0 ? kk : nz - 1 - kk, j = sign > 0 ? jj : ny - 1 - jj, i = sign > 0 ? ii : nx - 1 - ii, o = (k * ny + j) * nx + i;
    for (const [a, b, c, d] of nb) { const x = i + a * sign, y = j + b * sign, z = k + c * sign; if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue; const v = D[(z * ny + y) * nx + x] + d; if (v < D[o]) D[o] = v; }
  }
  return (x, y, z) => { const o = cellOf(x, y, z); return o < 0 ? Infinity : D[o]; };
}
function rays(V: Ventricle, S: Surf[]): Rays | null {
  const C = V.C, M = V.M, G = C.grid; if (!G) return null;
  const NA = RAYS_DRAWN.angles, NU = RAYS_DRAWN.steps, n = C.A.length, n2 = G.nx * G.ny, dist = solidOf(V.F, S, RAYS_DRAWN.near[1]);
  const freeAt = (k: number, x: number, y: number) => { const i = Math.floor((x - G.lo[0]) / G.h), j = Math.floor((y - G.lo[1]) / G.h); return i >= 0 && j >= 0 && i < G.nx && j < G.ny && G.free[k * n2 + j * G.nx + i] === 1; };
  // the farthest free space from a slab's middle
  let rmax = 0;
  for (let k = 0; k < n; k++) for (let r = 0; r < n2; r++) if (G.free[k * n2 + r]) rmax = Math.max(rmax, Math.hypot(G.lo[0] + ((r % G.nx) + 0.5) * G.h - M.cx[k], G.lo[1] + (Math.floor(r / G.nx) + 0.5) * G.h - M.cy[k]));
  if (!(rmax > 0)) return null;
  const umax = (rmax + 2 * G.h) ** 2, du = umax / NU, reach = Math.ceil((3 * SLAB_SIGMA_DRAWN) / C.dz), N1 = NU + 1;
  const Bn = new Float32Array(n * NA * N1), Bf = new Float32Array(n * NA * N1), R = new Float32Array(n * NA);
  const sub = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
  for (let k = 0; k < n; k++) {
    const w: number[] = []; let W = 0;
    for (let q = Math.max(0, k - reach); q <= Math.min(n - 1, k + reach); q++) { const g = Math.exp(-0.5 * (((q - k) * C.dz) / SLAB_SIGMA_DRAWN) ** 2); w[q] = g; W += g; }
    for (let j = 0; j < NA; j++) {
      let sn = 0, sf = 0, cav = 0;
      for (let i = 0; i < NU; i++) {
        let bn = 0, bf = 0, space = 0;
        for (const [da, dv] of sub) {
          const th = ((j + da) / NA) * 2 * Math.PI, r = Math.sqrt((i + dv) * du), x = M.cx[k] + r * Math.cos(th), y = M.cy[k] + r * Math.sin(th);
          // the free space read in the slab; how near the papillary muscles and chordae are, in the slab's own slice
          const d = dist ? dist(x, y, (k + 0.5) * C.dz) : Infinity, kept = d <= 0 ? 1 : Math.max(0, 1 - d / RAYS_DRAWN.margin), near = 1 - smooth(RAYS_DRAWN.near[0], RAYS_DRAWN.near[1], d);
          for (let q = Math.max(0, k - reach); q <= Math.min(n - 1, k + reach); q++) if (freeAt(q, x, y)) { const b = (1 - kept) * w[q]; bn += b * near; bf += b * (1 - near); space += w[q]; }
        }
        sn += (bn / (4 * W)) * du; sf += (bf / (4 * W)) * du; cav += (space / (4 * W)) * du;
        Bn[(k * NA + j) * N1 + i + 1] = sn; Bf[(k * NA + j) * N1 + i + 1] = sf;
      }
      R[k * NA + j] = sn + sf > 1e-9 ? cav / (sn + sf) : 1;
    }
  }
  return { Bn, Bf, R, umax };
}
/** `rays` read at a height, a direction from the slab's middle and an r²: the blood so far along the ray, near the papillary muscles and chordae and away from them, and the ray's whole free space over its blood */
function raysAt(V: Ventricle, z: number, rx: number, ry: number, u: number): [number, number, number] {
  const { Bn, Bf, R, umax } = V.rays!, NA = RAYS_DRAWN.angles, NU = RAYS_DRAWN.steps, n = R.length / NA;
  const f = clamp(z / V.M.dz - 0.5, 0, n - 1), k = Math.min(n - 2, Math.floor(f)), fz = f - k;
  const g0 = (Math.atan2(ry, rx) / (2 * Math.PI) + 1) * NA - 0.5, j0 = Math.floor(g0), fa = g0 - j0, a0 = ((j0 % NA) + NA) % NA, a1 = (a0 + 1) % NA;
  const g = (clamp(u, 0, umax) / umax) * NU, i = Math.min(NU - 1, Math.floor(g)), fi = g - i;
  const x = (X: Float32Array, kk: number, a: number) => { const o = (kk * NA + a) * (NU + 1) + i; return X[o] * (1 - fi) + X[o + 1] * fi; };
  const ray = (X: Float32Array, kk: number) => x(X, kk, a0) * (1 - fa) + x(X, kk, a1) * fa, on = (X: Float32Array, kk: number) => X[kk * NA + a0] * (1 - fa) + X[kk * NA + a1] * fa;
  return [ray(Bn, k) * (1 - fz) + ray(Bn, k + 1) * fz, ray(Bf, k) * (1 - fz) + ray(Bf, k + 1) * fz, on(R, k) * (1 - fz) + on(R, k + 1) * fz];
}
/**
 * Where a ventricle's systole carries a point (added to `out` times k), at the end of a beat that ejects the resting
 * fraction. Along the axis: the base comes down by the excursion, the apex stays, everything between in proportion;
 * above the base (the atria, the roots of the great vessels) the pull fades with height. Across it: each slice loses that
 * fraction of its cavity, and keeps the volume of its wall: for a point r from the middle of its slice, r'² = (r² − k)/s,
 * where k is the area lost over π and s the shortening (so the wall, and the volume about the axis, are kept).
 */
function systole(V: Ventricle, p: Vec3, k: number, out: Vec3) {
  const { F, M: C } = V, [x, y, z] = local(F, p[0], p[1], p[2]), L = F.L;
  const reach = z > L ? 1 - smooth(0, BASE_REACH_DRAWN, z - L) : z < 0 ? 1 - smooth(0, 0.01, -z) : 1;
  if (reach <= 0) return;
  // the shortening along the axis (above the base the pull fades with height, so there it is a lengthening: the atria and
  // the roots of the vessels are stretched; below the apex nothing moves along it), which the move across the axis makes
  // up so that the volume is kept
  const up = clamp((z - L) / BASE_REACH_DRAWN, 0, 1), s = z > L ? 1 + (V.exc * 6 * up * (1 - up)) / BASE_REACH_DRAWN : z < 0 ? 1 : 1 - V.exc / L;
  const zc = clamp(z, 0, L);
  const dz = z > L ? -V.exc * reach : z < 0 ? 0 : -(V.exc / L) * z;
  const A = profile(C, C.A, zc), mx = profile(C, C.cx, zc), my = profile(C, C.cy, zc);
  // the loss asked of each slice; what is past the most a slice can lose is taken as the inward move made larger (never
  // past the slice's middle), the descent and any outward move left as they are
  const ask = EF_REST * V.gain, inward = ask > SLICE_LOSS_MAX_DRAWN ? ask / SLICE_LOSS_MAX_DRAWN : 1;
  const ri2 = A / Math.PI, rx = x - mx, ry = y - my, r2 = rx * rx + ry * ry, r = Math.sqrt(r2);
  let dr = 0;
  if (r > 1e-6 && ri2 > 0 && V.rays) {
    // along each ray from the slab's middle only the blood is shrunk; everything else on it (the wall, the papillary
    // muscles and chordae) keeps its area: r'² = (r² − blood lost so far)/s. The blood is asked to lose the slice's loss
    // made up for what does not shrink on the ray (`more`), at most RAYS_DRAWN.lossNear of it near the papillary muscles
    // and chordae and RAYS_DRAWN.lossFar away from them
    const [near, far, more] = raysAt(V, zc, rx, ry, r2), want = ask * reach * more;
    dr = Math.sqrt(Math.max(0, (r2 - Math.min(RAYS_DRAWN.lossNear, want) * near - Math.min(RAYS_DRAWN.lossFar, want) * far) / s)) - r;
  } else if (r > 1e-6 && ri2 > 0) {
    // (no measured cavity: a round one, the wall keeping its volume)
    const kk = Math.min(SLICE_LOSS_MAX_DRAWN, ask) * ri2 * reach, n2 = r2 >= ri2 ? (r2 - kk) / s : r2 * ((ri2 - kk) / s) / ri2;
    dr = Math.sqrt(Math.max(0, n2)) - r; if (dr < 0) dr = Math.max(-r, dr * inward);
  }
  const ux = r > 1e-6 ? rx / r : 0, uy = r > 1e-6 ? ry / r : 0;
  for (let a = 0; a < 3; a++) out[a] += k * (F.e1[a] * ux * dr + F.e2[a] * uy * dr + F.a[a] * dz);
}

/**
 * Where the twist of the left ventricle carries a point at the end of a resting systole (added to `out` times k): a turn
 * about the middle of its slice of the left ventricle's cavity, counterclockwise seen from the apex near the apex and
 * clockwise near the base (in proportion to height between them), the measured endocardial numbers at the cavity's edge
 * and the epicardial ones a wall's thickness out; above the base the turn fades as the base's pull does. Everything in
 * the ventricles' field turns about the left ventricle's axis: the right ventricle is wrapped round the left and goes with it.
 */
function twist(V: Ventricle, p: Vec3, k: number, out: Vec3) {
  const { F, M: C } = V, [x, y, z] = local(F, p[0], p[1], p[2]), L = F.L;
  const reach = z > L ? 1 - smooth(0, BASE_REACH_DRAWN, z - L) : z < 0 ? 1 - smooth(0, 0.01, -z) : 1;
  if (reach <= 0) return;
  const zc = clamp(z, 0, L), h = zc / L, ri = Math.sqrt(profile(C, C.A, zc) / Math.PI), mx = profile(C, C.cx, zc), my = profile(C, C.cy, zc);
  const rx = x - mx, ry = y - my, layer = clamp((Math.hypot(rx, ry) - ri) / Math.max(1e-4, EPI_AT_DRAWN * ri), 0, 1);
  const apex = TWIST.apexEndo + (TWIST.apexEpi - TWIST.apexEndo) * layer, base = TWIST.baseEndo + (TWIST.baseEpi - TWIST.baseEndo) * layer;
  // counterclockwise seen from the apex (looking along the axis towards the base) is a turn about the axis the other way
  const phi = -((apex * (1 - h) + base * h) * Math.PI / 180) * reach, co = Math.cos(phi) - 1, si = Math.sin(phi);
  const dx = rx * co - ry * si, dy = rx * si + ry * co;
  for (let a = 0; a < 3; a++) out[a] += k * (F.e1[a] * dx + F.e2[a] * dy);
}

/** A distance field over the lattice: for each point, the distance to the nearest of `P`, found by passing the nearest seed from neighbour to neighbour (one sweep each way: close enough for weights) */
function distances(P: Float32Array, lo: Vec3, step: Vec3, dims: [number, number, number]): Float32Array { return nearest(P, lo, step, dims).D; }
/** `distances`, with the nearest of `P` to each point of the lattice (its index; −1 where none) */
function nearest(P: Float32Array, lo: Vec3, step: Vec3, dims: [number, number, number]): { D: Float32Array; seed: Int32Array } {
  const [nx, ny, nz] = dims, n = nx * ny * nz, seed = new Int32Array(n).fill(-1), D = new Float32Array(n).fill(Infinity);
  const dist = (ix: number, iy: number, iz: number, s: number) => { const dx = lo[0] + ix * step[0] - P[s * 3], dy = lo[1] + iy * step[1] - P[s * 3 + 1], dz = lo[2] + iz * step[2] - P[s * 3 + 2]; return Math.sqrt(dx * dx + dy * dy + dz * dz); };
  for (let s = 0; s < P.length / 3; s++) {
    const ix = Math.round((P[s * 3] - lo[0]) / step[0]), iy = Math.round((P[s * 3 + 1] - lo[1]) / step[1]), iz = Math.round((P[s * 3 + 2] - lo[2]) / step[2]);
    if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) continue;
    const o = (iz * ny + iy) * nx + ix, d = dist(ix, iy, iz, s); if (d < D[o]) { D[o] = d; seed[o] = s; }
  }
  const nb: number[][] = []; for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (c < 0 || (c === 0 && b < 0) || (c === 0 && b === 0 && a < 0)) nb.push([a, b, c]);
  const pass = (sign: number) => {
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const iz = sign > 0 ? k : nz - 1 - k, iy = sign > 0 ? j : ny - 1 - j, ix = sign > 0 ? i : nx - 1 - i, o = (iz * ny + iy) * nx + ix;
      for (let q = 0; q < nb.length; q++) {
        const jx = ix + nb[q][0] * sign, jy = iy + nb[q][1] * sign, jz = iz + nb[q][2] * sign;
        if (jx < 0 || jy < 0 || jz < 0 || jx >= nx || jy >= ny || jz >= nz) continue;
        const s = seed[(jz * ny + jy) * nx + jx]; if (s < 0 || s === seed[o]) continue;
        const d = dist(ix, iy, iz, s); if (d < D[o]) { D[o] = d; seed[o] = s; }
      }
    }
  };
  pass(1); pass(-1);
  return { D, seed };
}
/** a lattice of moves read at a place, between its points (as the shader reads it) */
function readLattice(F: Float32Array, lo: Vec3, hi: Vec3, dims: [number, number, number], x: number, y: number, z: number): Vec3 {
  const [nx, ny, nz] = dims, out: Vec3 = [0, 0, 0];
  const gx = ((x - lo[0]) / (hi[0] - lo[0])) * (nx - 1), gy = ((y - lo[1]) / (hi[1] - lo[1])) * (ny - 1), gz = ((z - lo[2]) / (hi[2] - lo[2])) * (nz - 1);
  if (gx < 0 || gy < 0 || gz < 0 || gx > nx - 1 || gy > ny - 1 || gz > nz - 1) return out;
  const ix = Math.min(nx - 2, Math.floor(gx)), iy = Math.min(ny - 2, Math.floor(gy)), iz = Math.min(nz - 2, Math.floor(gz)), fx = gx - ix, fy = gy - iy, fz = gz - iz;
  for (let c = 0; c < 8; c++) { const ax = c & 1, ay = (c >> 1) & 1, az = c >> 2, w = (ax ? fx : 1 - fx) * (ay ? fy : 1 - fy) * (az ? fz : 1 - fz), o = (((iz + az) * ny + iy + ay) * nx + ix + ax) * 3; out[0] += w * F[o]; out[1] += w * F[o + 1]; out[2] += w * F[o + 2]; }
  return out;
}
/** at most about n of the points, evenly taken */
const thin = (P: Float32Array, n: number) => { const c = P.length / 3; if (c <= n) return P; const step = c / n, out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = Math.floor(i * step) * 3; out[i * 3] = P[k]; out[i * 3 + 1] = P[k + 1]; out[i * 3 + 2] = P[k + 2]; } return out; };

/**
 * Where a lattice of moves (several fields, each applied with its own share) would fold space, smooth it until it does
 * not (FOLD_MIN_DRAWN, FOLD_STEP_DRAWN, FOLD_ROUNDS_DRAWN above). A cell's determinant is read at its eight corners from
 * its edges, as the shader's reading between the points gives it there; `shares` are the combinations of shares tried;
 * `keep(o)` holds a point still where it must be. Returns the cells found folding, the rounds
 * taken, the cells still below the margin and the least determinant left.
 */
function unfold(F: Float32Array[], shares: number[][], dims: [number, number, number], step: Vec3, keep: (o: number) => void, move: boolean[] = F.map(() => true), maxRounds = FOLD_ROUNDS_DRAWN, near?: Uint8Array) {
  const [nx, ny, nz] = dims, cut = 1 - Math.cbrt(FOLD_MIN_DRAWN), nf = F.length, g = new Float64Array(nf * 36), m = new Float64Array(9);
  const most = F.map((_, f) => Math.max(...shares.map((s) => Math.abs(s[f]))));
  // the least determinant of a cell over its corners and the shares (Infinity: certainly above the margin)
  const cell = (i: number, j: number, k: number, enough = -Infinity) => {
    let bound = 0;
    for (let f = 0; f < nf; f++) {
      const V = F[f]; let big = 0;
      for (let e = 0; e < 4; e++) {
        const b = e & 1, c = e >> 1;
        // x edges at (j+b, k+c), y edges at (i+b, k+c), z edges at (i+b, j+c)
        const x0 = (((k + c) * ny + j + b) * nx + i) * 3, y0 = (((k + c) * ny + j) * nx + i + b) * 3, z0 = ((k * ny + j + c) * nx + i + b) * 3;
        for (let a = 0; a < 3; a++) {
          const gx = (V[x0 + 3 + a] - V[x0 + a]) / step[0], gy = (V[y0 + nx * 3 + a] - V[y0 + a]) / step[1], gz = (V[z0 + nx * ny * 3 + a] - V[z0 + a]) / step[2];
          g[f * 36 + e * 3 + a] = gx; g[f * 36 + 12 + e * 3 + a] = gy; g[f * 36 + 24 + e * 3 + a] = gz;
          big = Math.max(big, Math.abs(gx), Math.abs(gy), Math.abs(gz));
        }
      }
      bound += 3 * big * most[f];
    }
    if (bound < cut) return Infinity;                                     // det(I + E) ≥ (1 − ‖E‖)³
    let least = Infinity;
    for (let corner = 0; corner < 8; corner++) {
      const a = corner & 1, b = (corner >> 1) & 1, c = corner >> 2, ex = (b + 2 * c) * 3, ey = 12 + (a + 2 * c) * 3, ez = 24 + (a + 2 * b) * 3;
      for (const s of shares) {
        m.fill(0); m[0] = m[4] = m[8] = 1;                                // m[row * 3 + col]: row the component, col the direction
        for (let f = 0; f < nf; f++) { const w = s[f], o = f * 36; if (!w) continue; for (let r = 0; r < 3; r++) { m[r * 3] += w * g[o + ex + r]; m[r * 3 + 1] += w * g[o + ey + r]; m[r * 3 + 2] += w * g[o + ez + r]; } }
        const d = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
        if (d < least) { least = d; if (d < enough) return d; }
      }
    }
    return least;
  };
  let bad: number[] = [];
  // (where `near` is given, only the cells with a corner it marks)
  const marked = (i: number, j: number, k: number) => { for (let c = 0; c < 8; c++) if (near![((k + (c >> 2)) * ny + j + ((c >> 1) & 1)) * nx + i + (c & 1)]) return true; return false; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) if ((!near || marked(i, j, k)) && cell(i, j, k, FOLD_MIN_DRAWN) < FOLD_MIN_DRAWN) bad.push((k * ny + j) * nx + i);
  const found = bad.length, mark = new Int32Array(nx * ny * nz), tmp: number[] = [];
  let round = 0, fewest = Infinity, since = 0;
  for (; round < maxRounds && bad.length && since < FOLD_STALL_DRAWN; round++) {
    // the corners of the folding cells, each moved part of the way to the mean of its six neighbours
    const pts: number[] = [], stamp = round + 1;
    for (const ci of bad) {
      const i = ci % nx, j = Math.floor(ci / nx) % ny, k = Math.floor(ci / (nx * ny));
      for (let c = k; c <= k + 1; c++) for (let b = j; b <= j + 1; b++) for (let a = i; a <= i + 1; a++) {
        if (a < 1 || b < 1 || c < 1 || a > nx - 2 || b > ny - 2 || c > nz - 2) continue;
        const o = (c * ny + b) * nx + a; if (mark[o] !== stamp) { mark[o] = stamp; pts.push(o); }
      }
    }
    tmp.length = 0;
    for (const V of F.filter((_, f) => move[f])) for (const o of pts) for (let a = 0; a < 3; a++) {
      const n6 = (V[(o - 1) * 3 + a] + V[(o + 1) * 3 + a] + V[(o - nx) * 3 + a] + V[(o + nx) * 3 + a] + V[(o - nx * ny) * 3 + a] + V[(o + nx * ny) * 3 + a]) / 6;
      tmp.push(V[o * 3 + a] + FOLD_STEP_DRAWN * (n6 - V[o * 3 + a]));
    }
    let t = 0;
    for (const V of F.filter((_, f) => move[f])) for (const o of pts) for (let a = 0; a < 3; a++) V[o * 3 + a] = tmp[t++];
    for (const o of pts) keep(o);
    // the cells round the points moved, checked again
    const next: number[] = [], seen = -stamp;
    for (const o of pts) {
      const i = o % nx, j = Math.floor(o / nx) % ny, k = Math.floor(o / (nx * ny));
      for (let c = k - 1; c <= k; c++) for (let b = j - 1; b <= j; b++) for (let a = i - 1; a <= i; a++) {
        if (a < 0 || b < 0 || c < 0 || a > nx - 2 || b > ny - 2 || c > nz - 2) continue;
        const ci = (c * ny + b) * nx + a; if (mark[ci] === seen) continue; mark[ci] = seen;
        if (cell(a, b, c, FOLD_MIN_DRAWN) < FOLD_MIN_DRAWN) next.push(ci);
      }
    }
    bad = next;
    if (bad.length < fewest) { fewest = bad.length; since = 0; } else since++;
  }
  let least = Infinity; for (const ci of bad) least = Math.min(least, cell(ci % nx, Math.floor(ci / nx) % ny, Math.floor(ci / (nx * ny))));
  return { found, rounds: round, left: bad.length, least, bad };
}

type Surf = { positions: Float32Array; index: ArrayLike<number> };
/**
 * The papillary muscles and chordae keep their volume. In life they are muscle and tendon: the papillary muscles shorten
 * and thicken as they contract, and only the blood round them is ejected. Read along rays (`rays`) the move keeps them
 * nearly whole, but read between the points of a lattice 3 mm apart, with the blood beside them shrunk hard and the fold
 * check smoothing there, they lost a third of their volume at the end of a resting systole and half in exercise (round
 * 15). So (round 16) the ventricles' field is read, round them, from a finer lattice (FINE_DRAWN), where the move along
 * the rays is worked out again at each point; and after the fold check there, each papillary muscle is given back the
 * volume the field still takes from it, measured at the largest share any state uses (the volume its surface encloses,
 * holes closed), by a spread across its long axis about its middle as moved (it thickens as it shortens), whole within
 * GROW_DRAWN[0] of it and fading to nothing by GROW_DRAWN[1]; each strand of chordae likewise about its own axis
 * (STRAND_DRAWN); the fold check again, and all that `rounds` times. The share each is aimed at (`aim`, `aimStrand`, a
 * little over 1) makes up for what the fold check takes back; the volume a part is found to keep is read as no less than
 * `least`, which bounds what one round gives back. Each strand of chordae goes with the papillary muscle it touches
 * (within `touch`), or else the one whose muscle or touching strands it lies nearest. (The tricuspid valve's strands
 * since round 17: STRAND_RV_DRAWN.) Drawn
 */
const PAPILLARY_DRAWN = { touch: 0.0005, rounds: 3, aim: 1.05, aimStrand: 1.1, least: 0.3 };
const GROW_DRAWN: [number, number] = [0.0015, 0.008];
const STRAND_DRAWN: [number, number] = [0.0015, 0.004];
/**
 * The tricuspid valve's chordae hang across the right ventricle's crescent, whose blood is shrunk hardest: at the end of
 * an exercise systole the field took four fifths of their volume from some strands, and with the spread aimed and
 * bounded as the mitral's (a strand losing more than 70 % given back no more than that) they kept 82 % in all (round 16).
 * Since round 17 theirs reaches a little farther (STRAND_RV_DRAWN), aims at 120 % and gives back up to the share
 * `least` lost. Drawn (kept at 92 % in all; wider, or aimed higher, they swelled the mitral chordae through the fold check
 * or took more blood from the right ventricle's ejection)
 */
const STRAND_RV_DRAWN: [number, number] = [0.0015, 0.0042];
const STRAND_RV_AIM_DRAWN = { aim: 1.2, least: 0.2 };
/** a mesh split into its pieces (the triangles that share vertices), each with the points it uses */
function pieces(s: Surf): { surf: Surf; P: Float32Array }[] {
  const n = s.positions.length / 3, par = new Int32Array(n).map((_, i) => i), I = s.index;
  const find = (i: number) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  for (let t = 0; t + 2 < I.length; t += 3) { const a = find(I[t]); par[find(I[t + 1])] = a; par[find(I[t + 2])] = a; }
  const tri = new Map<number, number[]>(), pts = new Map<number, Set<number>>();
  for (let t = 0; t + 2 < I.length; t += 3) { const r = find(I[t]); if (!tri.has(r)) { tri.set(r, []); pts.set(r, new Set()); } tri.get(r)!.push(I[t], I[t + 1], I[t + 2]); for (let e = 0; e < 3; e++) pts.get(r)!.add(I[t + e]); }
  return [...tri.keys()].map((r) => ({ surf: { positions: s.positions, index: tri.get(r)! }, P: Float32Array.from([...pts.get(r)!].flatMap((i) => [s.positions[i * 3], s.positions[i * 3 + 1], s.positions[i * 3 + 2]])) }));
}
/** the least distance between two sets of points */
function gap(A: Float32Array, B: Float32Array): number { let best = Infinity; for (let i = 0; i < A.length; i += 3) for (let j = 0; j < B.length; j += 3) { const d = (A[i] - B[j]) ** 2 + (A[i + 1] - B[j + 1]) ** 2 + (A[i + 2] - B[j + 2]) ** 2; if (d < best) best = d; } return Math.sqrt(best); }
/** the distance from a point to the nearest of `A` */
function gapTo(A: Float32Array, p: Vec3): number { let best = Infinity; for (let i = 0; i < A.length; i += 3) { const d = (A[i] - p[0]) ** 2 + (A[i + 1] - p[1]) ** 2 + (A[i + 2] - p[2]) ** 2; if (d < best) best = d; } return Math.sqrt(best); }
/** the volume a closed surface encloses */
function enclosed(P: Float32Array, I: ArrayLike<number>): number { let v = 0; for (let t = 0; t + 2 < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); } return v / 6; }
/** a surface with its holes closed (each loop of edges that only one triangle uses, fanned from its middle) */
function capHoles(s: Surf): Surf {
  const n = s.positions.length / 3, I = Array.from(s.index), next = new Map<number, number>(), count = new Map<number, number>();
  for (let t = 0; t + 2 < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3], k = Math.min(a, b) * n + Math.max(a, b); count.set(k, (count.get(k) ?? 0) + 1); }
  for (let t = 0; t + 2 < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3]; if (count.get(Math.min(a, b) * n + Math.max(a, b)) === 1) next.set(b, a); }
  if (!next.size) return s;
  const P = Array.from(s.positions), seen = new Set<number>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop: number[] = []; let v: number | undefined = start;
    while (v !== undefined && !seen.has(v)) { seen.add(v); loop.push(v); v = next.get(v); }
    if (loop.length < 3) continue;
    const c = [0, 1, 2].map((a) => loop.reduce((x, i) => x + s.positions[i * 3 + a], 0) / loop.length), ci = P.length / 3; P.push(...c);
    for (let i = 0; i < loop.length; i++) I.push(loop[i], loop[(i + 1) % loop.length], ci);
  }
  return { positions: Float32Array.from(P), index: I };
}
/** the long axis of a set of points (the principal direction of their spread) */
function axisOf(P: Float32Array): Vec3 {
  const n = P.length / 3, c = mean(P), C = new Array(9).fill(0);
  for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) C[r * 3 + q] += (P[i * 3 + r] - c[r]) * (P[i * 3 + q] - c[q]);
  let ax: Vec3 = [1, 0.7, 0.3]; for (let it = 0; it < 60; it++) ax = unit([0, 1, 2].map((r) => C[r * 3] * ax[0] + C[r * 3 + 1] * ax[1] + C[r * 3 + 2] * ax[2]) as Vec3);
  return ax;
}
/**
 * The ventricles' field is read from a second, finer lattice round the papillary muscles and chordae (PAPILLARY_DRAWN):
 * its box on the coarse lattice's points, `margin` beyond them; its points `split` to a coarse step. Within `near[0]` of
 * them its moves are the move along the rays worked out at its own points, going over to the coarse lattice's (read
 * between its points) by `near[1]` and within `band` of the box's faces (on them it is the coarse lattice's, so the two
 * meet). Where its fold check leaves a cell folding, the coarse lattice's move is put back within `back` of its points
 * round it (twice and three times that, if need be). Drawn: metres, and numbers
 */
const FINE_DRAWN = { margin: 0.006, split: 2, band: 0.004, near: [0.002, 0.005], back: 2 };
interface Fine { lo: Vec3; hi: Vec3; dims: [number, number, number]; step: Vec3; vent: Float32Array }
/** the atria's field again, finer, over the interatrial septum (SEPTUM_FINE_DRAWN) */
interface SepFine { lo: Vec3; hi: Vec3; dims: [number, number, number]; step: Vec3; atria: Float32Array }
/** a lattice of numbers read at a place, between its points */
function readScalar(D: Float32Array, lo: Vec3, hi: Vec3, dims: [number, number, number], x: number, y: number, z: number): number {
  const [nx, ny, nz] = dims, g = [(x - lo[0]) / (hi[0] - lo[0]) * (nx - 1), (y - lo[1]) / (hi[1] - lo[1]) * (ny - 1), (z - lo[2]) / (hi[2] - lo[2]) * (nz - 1)].map((v, a) => clamp(v, 0, dims[a] - 1));
  const ix = Math.min(nx - 2, Math.floor(g[0])), iy = Math.min(ny - 2, Math.floor(g[1])), iz = Math.min(nz - 2, Math.floor(g[2])), fx = g[0] - ix, fy = g[1] - iy, fz = g[2] - iz;
  let out = 0;
  for (let c = 0; c < 8; c++) { const ax = c & 1, ay = (c >> 1) & 1, az = c >> 2; out += (ax ? fx : 1 - fx) * (ay ? fy : 1 - fy) * (az ? fz : 1 - fz) * D[((iz + az) * ny + iy + ay) * nx + ix + ax]; }
  return out;
}
/** a papillary muscle: its points and surfaces, and the strands of chordae that hang from it */
type Part = { P: Float32Array; surfs: Surf[]; strands: { P: Float32Array; surf: Surf }[]; rv: boolean };
/** the rims of a surface: the vertices on edges that only one triangle uses (where the sac is open round a vessel) */
function rims(S: Surf[]): Float32Array {
  const out: number[] = [];
  for (const s of S) {
    const I = s.index, n = s.positions.length / 3, count = new Map<number, number>();
    for (let t = 0; t + 2 < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3], k = Math.min(a, b) * n + Math.max(a, b); count.set(k, (count.get(k) ?? 0) + 1); }
    const on = new Uint8Array(n);
    for (const [k, c] of count) if (c === 1) { on[Math.floor(k / n)] = 1; on[k % n] = 1; }
    for (let i = 0; i < n; i++) if (on[i]) out.push(s.positions[i * 3], s.positions[i * 3 + 1], s.positions[i * 3 + 2]);
  }
  return Float32Array.from(out);
}
/** the floor of a surface over the lattice's columns: the height of its lowest point in each column (−Infinity where none) */
function floorOf(S: Surf[], lo: Vec3, step: Vec3, nx: number, nz: number): Float32Array {
  const F = new Float32Array(nx * nz).fill(-Infinity), low = new Float32Array(nx * nz).fill(Infinity);
  for (const s of S) {
    const P = s.positions, I = s.index;
    for (let t = 0; t + 2 < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const x0 = Math.min(P[a], P[b], P[c]), x1 = Math.max(P[a], P[b], P[c]), z0 = Math.min(P[a + 2], P[b + 2], P[c + 2]), z1 = Math.max(P[a + 2], P[b + 2], P[c + 2]);
      const d = (P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (P[b + 2] - P[a + 2]);
      for (let ix = Math.max(0, Math.ceil((x0 - lo[0]) / step[0])); ix <= Math.min(nx - 1, Math.floor((x1 - lo[0]) / step[0])); ix++)
        for (let iz = Math.max(0, Math.ceil((z0 - lo[2]) / step[2])); iz <= Math.min(nz - 1, Math.floor((z1 - lo[2]) / step[2])); iz++) {
          const x = lo[0] + ix * step[0], z = lo[2] + iz * step[2];
          let y: number;
          if (Math.abs(d) < 1e-14) y = Math.min(P[a + 1], P[b + 1], P[c + 1]);
          else { const u = ((x - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (z - P[a + 2])) / d, v = ((P[b] - P[a]) * (z - P[a + 2]) - (x - P[a]) * (P[b + 2] - P[a + 2])) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; y = P[a + 1] + u * (P[b + 1] - P[a + 1]) + v * (P[c + 1] - P[a + 1]); }
          const o = iz * nx + ix; if (y < low[o]) low[o] = y;
        }
    }
  }
  for (let o = 0; o < F.length; o++) if (low[o] < Infinity) F[o] = low[o];
  return F;
}
/** the floor at a place, between the columns; where a column has none, the highest of those round it that have one (on the safe side) */
function floorAt(F: Float32Array, lo: Vec3, step: Vec3, nx: number, nz: number, x: number, z: number): number {
  const gx = clamp((x - lo[0]) / step[0], 0, nx - 1), gz = clamp((z - lo[2]) / step[2], 0, nz - 1), ix = Math.min(nx - 2, Math.floor(gx)), iz = Math.min(nz - 2, Math.floor(gz)), fx = gx - ix, fz = gz - iz;
  const a = F[iz * nx + ix], b = F[iz * nx + ix + 1], c = F[(iz + 1) * nx + ix], d = F[(iz + 1) * nx + ix + 1];
  if (a > -Infinity && b > -Infinity && c > -Infinity && d > -Infinity) return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
  return Math.max(a, b, c, d);
}

/** What is worked out once from the heart as loaded. */
interface Heart {
  lv: Ventricle; rv: Ventricle;
  box: [Vec3, Vec3]; dims: [number, number, number];
  /** the ventricles' field at the end of a resting systole, and the atria's at the height of atrial systole */
  vent: Float32Array; atria: Float32Array;
  /** the ventricles' field again, finer, round the papillary muscles and chordae (FINE_DRAWN) */
  fine: Fine | null;
  /** the atria's field again, finer, over the interatrial septum (SEPTUM_FINE_DRAWN) */
  sepFine: SepFine | null;
  /** landmarks for the colour of the impulse: the SA node, the AV node, the bundle of His, and the axis of the atria's spread */
  sa: Vec3; av: Vec3; his: Vec3; atrAxis: Vec3; atrLen: number; avAt: number;
  /** where the ventricles' front starts: the left side of the septum, a third to a half of the way from apex to base; and the distance from there to the farthest point of the ventricles, which it reaches last */
  sep: Vec3; actLen: number;
  /** the left atrium's cavity as measured (mL), and how much larger the ventricles' field alone makes it at the end of a resting systole (its base pulled down): a ratio, or null where it cannot be measured */
  laVol: number | null; atrGain: number | null;
}
/**
 * An atrium's wall keeps its volume as the atrium fills and empties: atrial myocardium, like the ventricles', is nearly
 * incompressible, so a filling atrium's wall stretches and thins (README, "How the heart moves"). So the atria's field
 * scales only the cavity about the atrium's middle and moves what lies outside it keeping its volume, direction by
 * direction: r'³ = r³ + R³((1 − a)³ − 1), R the distance from the middle to the cavity's edge that way, a the field's
 * share (positive: smaller). The field is applied in proportion to its share, so this holds exactly at one share,
 * `ATRIUM_DRAWN.at` of the largest the atria are drawn larger by, and nearly at the others. R is read from the atrium's
 * wall: the nearest of its points in each of `polar` × `azimuth` directions (a direction with none takes its neighbours'
 * least), less `margin`, then the least over the neighbouring directions (so that a direction does not reach past a
 * wall its neighbours meet). Drawn
 */
const ATRIUM_DRAWN = { polar: 24, azimuth: 48, margin: 0.0005, at: 0.6 };
/** Where both atria lie within the first of these distances (the interatrial septum) their moves are drawn about their middles, as before round 15 (the wall there is shared and the two moves meet head-on: drawn keeping volume, the septum's landmarks were pushed up to 3 mm through the right atrium's lining); by the second, the volume-keeping move. Metres; drawn */
const SEPTUM_DRAWN: [number, number] = [0.008, 0.02];
/**
 * The interatrial septum keeps its volume (round 17). There the two atria's moves are drawn about their middles together
 * (SEPTUM_DRAWN), which carries the septum outwards as the atria fill and stretches it without thinning it: at the
 * atria's fullest its landmarks held up to 156 % of their volume (round 15), and the move there is far from even (the
 * volume of a small piece of its landmark changes by −24 % to +134 %, 5th to 95th percentile). Since round 17 the atria's field is read there from a finer
 * lattice (as the ventricles' is round the papillary muscles), its points `split` to a coarse step, whose points are also
 * drawn across the septum towards its middle surface: the place where it is as far from the left atrium's lining as from
 * the right's, both linings found on the meshes (the vertices of each atrium's wall that look into its cavity: their
 * normals, as the meshes are wound, point from the wall into it). The middle surface moves as before; each point's
 * distance from it is made smaller in proportion (the septum thinner), by as much as brings the volume of the space round
 * it back to `aim` of what it was at `at` of the largest share the atria are drawn larger by (worked out by turns, `turns`
 * of them: where the field as it stands still changes the volume, its Jacobian determinant d read from the differences
 * between the points, the change across that brings d to `aim`, smoothed `smoothG` times, within `bound` per unit of
 * share; the result smoothed `smoothEnd` times, the distances `smoothPhi` times, the direction across `smooth` times). So
 * both linings and what lies between them (and up to `measure` beyond them, where the landmarks stand proud of the
 * linings) move together and keep their volume, nearly, at every share. Within `skin` of either lining the distance from
 * the middle is drawn changing more slowly (by 1 − `skinP`), so the tissue against a lining moves nearly with it. The
 * move across is whole between the linings, fades from into[0] to into[1] into each cavity, and where the septum is
 * thicker than thick[0] fades to nothing by thick[1] (at its rim, where the atria part), as the two linings' normals turn
 * from facing each other (align), and within `band` of the finer lattice's faces (on them it is the coarse lattice's);
 * the box lies `margin` beyond the linings' vertices within reach of the other atrium. Drawn: metres and numbers, found
 * by trying them on the exported meshes against pipeline/heart/landmarks.py's checks (README, "How the heart moves")
 */
const SEPTUM_FINE_DRAWN = { split: 2, at: 0.75, aim: 0.975, turns: 8, relax: 1, bound: [-1, 2.4] as [number, number], measure: 0.002, skin: 0.001, skinP: 0.4, smooth: 4, smoothG: 4, smoothEnd: 4, smoothPhi: 2, into: [0.002, 0.008] as [number, number], thick: [0.012, 0.02] as [number, number], align: [0, 0.5] as [number, number], margin: 0.003, band: 0.003 };
function atriumShape(P: Float32Array, c: Vec3): (d: Vec3) => number {
  const NT = ATRIUM_DRAWN.polar, NP = ATRIUM_DRAWN.azimuth, R = new Float32Array(NT * NP).fill(Infinity);
  const bin = (x: number, y: number, z: number) => { const r = Math.hypot(x, y, z) || 1, t = Math.min(NT - 1, Math.floor((Math.acos(clamp(y / r, -1, 1)) / Math.PI) * NT)), p = Math.floor(((Math.atan2(z, x) / (2 * Math.PI)) + 1) * NP) % NP; return t * NP + p; };
  for (let i = 0; i < P.length; i += 3) { const x = P[i] - c[0], y = P[i + 1] - c[1], z = P[i + 2] - c[2], b = bin(x, y, z); R[b] = Math.min(R[b], Math.hypot(x, y, z)); }
  const nb = (b: number) => { const t = Math.floor(b / NP), p = b % NP, out: number[] = []; for (let dt = -1; dt <= 1; dt++) for (let dp = -1; dp <= 1; dp++) { const tt = t + dt; if (tt < 0 || tt >= NT || (!dt && !dp)) continue; out.push(tt * NP + ((p + dp + NP) % NP)); } return out; };
  for (let pass = 0; pass < NT + NP; pass++) { let empty = 0; const C = R.slice(); for (let b = 0; b < R.length; b++) if (!Number.isFinite(C[b])) { let m = Infinity; for (const q of nb(b)) m = Math.min(m, C[q]); R[b] = m; if (!Number.isFinite(m)) empty++; } if (!empty) break; }
  const E = R.map((v, b) => Math.max(0, Math.min(v, ...nb(b).map((q) => R[q])) - ATRIUM_DRAWN.margin));
  return (d: Vec3) => { const v = E[bin(d[0], d[1], d[2])]; return Number.isFinite(v) ? v : 0; };
}
/** where an atrium's field carries a point, for a share `a` of it (see ATRIUM_DRAWN), over a: the cavity drawn smaller by a, the rest keeping its volume */
function atriumMove(c: Vec3, shape: (d: Vec3) => number, a: number, q: Vec3): Vec3 {
  const d: Vec3 = [q[0] - c[0], q[1] - c[1], q[2] - c[2]], r = len(d), R = shape(d);
  if (r <= R || r < 1e-6) return [-d[0], -d[1], -d[2]];
  const r1 = Math.cbrt(r ** 3 + R ** 3 * ((1 - a) ** 3 - 1)), f = (r1 - r) / (a * r);
  return [d[0] * f, d[1] * f, d[2] * f];
}
const LA_REFS = ['Left atrium', 'Mitral valve', 'Left superior pulmonary vein', 'Left inferior pulmonary vein', 'Right superior pulmonary vein', 'Right inferior pulmonary vein'];
const LV_REFS = ['Left ventricle', 'Interventricular septum', 'Mitral valve', 'Aortic valve'], RV_REFS = ['Right ventricle', 'Interventricular septum', 'Tricuspid valve', 'Pulmonary valve'];
const LV_INSIDE = ['Anterolateral papillary muscle of left ventricle', 'Posteromedial papillary muscle of left ventricle', 'Chordae tendineae of mitral valve'];
const RV_INSIDE = ['Anterior papillary muscle of right ventricle', 'Posterior papillary muscle of right ventricle', 'Septal papillary muscle of right ventricle', 'Chordae tendineae of tricuspid valve'];
function measure(ctx: BodyCtx): Heart | null {
  const pts = (r: string) => ctx.points(r);
  const LV = pts('Left ventricle'), RV = pts('Right ventricle'), LA = pts('Left atrium'), RA = pts('Right atrium'), SEP = pts('Interventricular septum');
  const MV = pts('Mitral valve'), TV = pts('Tricuspid valve'), AV = pts('Aortic valve'), PV = pts('Pulmonary valve');
  if ([LV, RV, LA, RA, MV, TV].some((P) => P.length < 9)) return null;
  // the frames: the left from the point of its wall farthest from the mitral valve to the middle of that valve; the right
  // from its most apical point (along the left's axis) to the middle of the tricuspid valve
  const mv = mean(MV), tv = mean(TV), lvApex = farthest(LV, mv), lvF = frameOf(lvApex, mv);
  const rvApex = extremeAlong(RV, lvF.a), rvF = frameOf(rvApex, tv);
  const surf = (refs: string[]) => (ctx.surfaces ? refs.flatMap((r) => ctx.surfaces!(r)) : []);
  const lvC = (ctx.surfaces && cavity(lvF, surf(LV_REFS))) || guessCavity(lvF, cat(LV, SEP)), rvC = (ctx.surfaces && cavity(rvF, surf(RV_REFS))) || guessCavity(rvF, RV);
  if (!lvC || !rvC) return null;
  let laVol: number | null = null, atrGain: number | null = null;
  const lv: Ventricle = { F: lvF, C: lvC, M: slabs(lvC), exc: MAPSE, gain: 1, lost: null, rays: null }, rv: Ventricle = { F: rvF, C: rvC, M: slabs(rvC), exc: Math.min(TAPSE, 0.4 * rvF.L), gain: 1, lost: null, rays: null };
  // the blood along rays in each cavity (only where it was measured from the meshes), less what stands in it
  if (ctx.surfaces) { lv.rays = rays(lv, LV_INSIDE.flatMap((r) => ctx.surfaces!(r))); rv.rays = rays(rv, RV_INSIDE.flatMap((r) => ctx.surfaces!(r))); }
  // the papillary muscles, each with the strands of chordae that hang from it (PAPILLARY_DRAWN): a strand touching it, or
  // else the one whose muscle or touching strands it lies nearest
  const parts: Part[] = [];
  if (ctx.surfaces) for (const [pms, chords] of [[LV_INSIDE.slice(0, 2), LV_INSIDE[2]], [RV_INSIDE.slice(0, 3), RV_INSIDE[3]]] as const) {
    const groups: Part[] = pms.map((r) => ({ surfs: ctx.surfaces!(r), P: pts(r), strands: [], rv: RV_INSIDE.includes(r) })).filter((g) => g.P.length >= 9);
    if (!groups.length) continue;
    const bits = ctx.surfaces(chords).flatMap(pieces);
    const first = bits.map((b) => { let best = -1, d = PAPILLARY_DRAWN.touch; groups.forEach((g, i) => { const x = gap(b.P, g.P); if (x < d) { d = x; best = i; } }); return best; });
    const reach = groups.map((g, i) => cat(g.P, ...bits.filter((_, j) => first[j] === i).map((b) => b.P)));
    bits.forEach((b, j) => { let best = first[j]; if (best < 0) { let d = Infinity; reach.forEach((R, i) => { const x = gap(b.P, R); if (x < d) { d = x; best = i; } }); } groups[best].strands.push(b); });
    parts.push(...groups);
  }
  // the lattice over the whole heart, with room for the fields to fall to nothing
  const heartAll = pts('Heart.g'), all = heartAll.length >= 9 ? heartAll : cat(LV, RV, LA, RA);
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < all.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], all[i + a]); hi[a] = Math.max(hi[a], all[i + a]); }
  for (let a = 0; a < 3; a++) { lo[a] -= LET_GO_DRAWN + 0.006; hi[a] += LET_GO_DRAWN + 0.006; }
  const dims = [0, 1, 2].map((a) => Math.min(96, Math.max(3, Math.ceil((hi[a] - lo[a]) / LATTICE_DRAWN) + 1))) as [number, number, number];
  const step: Vec3 = [0, 1, 2].map((a) => (hi[a] - lo[a]) / (dims[a] - 1)) as Vec3;
  const lvGroup = thin(cat(LV, SEP, MV, AV, pts('Anterolateral papillary muscle of left ventricle'), pts('Posteromedial papillary muscle of left ventricle'), pts('Chordae tendineae of mitral valve')), 24000);
  const rvGroup = thin(cat(RV, TV, PV, pts('Anterior papillary muscle of right ventricle'), pts('Posterior papillary muscle of right ventricle'), pts('Septal papillary muscle of right ventricle'), pts('Chordae tendineae of tricuspid valve')), 24000);
  const dLV = distances(lvGroup, lo, step, dims), dRV = distances(rvGroup, lo, step, dims), dLA = distances(thin(LA, 16000), lo, step, dims), dRA = distances(thin(RA, 16000), lo, step, dims);
  const dPV = PV.length >= 9 ? distances(thin(PV, 8000), lo, step, dims) : null;
  const la = mean(LA), ra = mean(RA);
  const [nx, ny, nz] = dims, NL = nx * ny * nz, vent = new Float32Array(NL * 3), atria = new Float32Array(NL * 3), m: Vec3 = [0, 0, 0], q: Vec3 = [0, 0, 0];
  const w4s = (d: number) => 1 / (d * d * d * d + ATRIA_BLEND_DRAWN ** 4), w4v = (d: number) => 1 / (d * d * d * d + VENT_BLEND_DRAWN ** 4);
  // the pericardium, where it is loaded with its surfaces: its rims (fused to the vessels) and its floor (on the diaphragm)
  const sac = ctx.surfaces ? ctx.surfaces('Pericardium') : [], rimP = sac.length ? rims(sac) : new Float32Array(0);
  const dRim = rimP.length >= 9 ? distances(rimP, lo, step, dims) : null, floor = sac.length ? floorOf(sac, lo, step, nx, nz) : null;
  // the largest share of a resting systole any state moves the ventricles' field by (exercise), and the largest the
  // atria's field is applied with either way (drawn smaller: at most the booster's share; drawn larger: at most from their
  // smallest to their largest, 1 − ∛(1 / (1 − total emptying fraction))), for the floor
  const kVent = Math.max(...[paramsRest(), paramsExercise(), { edv: HF_DRAWN.edv, esv: HF_DRAWN.esv }].map((p) => (p.edv - p.esv) / (p.edv * EF_REST)));
  const kAtrUp = 1 - Math.cbrt(1 - LA_AEF), kAtrDown = 1 - Math.cbrt(1 / (1 - LA_TEF));
  const atrAt = ATRIUM_DRAWN.at * kAtrDown, laShape = atriumShape(LA, la), raShape = atriumShape(RA, ra);
  /** a soft maximum and minimum (never past the bound: the move is taken away smoothly as it nears it) */
  const smax = (a: number, b: number, e: number) => (a + b + Math.sqrt((a - b) ** 2 + e * e)) / 2, smin = (a: number, b: number, e: number) => -smax(-a, -b, e);
  let floorHeld = 0, pinned = 0, folds = { found: 0, rounds: 0, left: 0, least: Infinity, bad: [] as number[] }, fineFolds = { found: 0, rounds: 0, left: 0, least: Infinity, bad: [] as number[] };
  // the lattice points held still where the sac is fused to the vessels: kept still where the fold check smooths round them
  const held = new Uint8Array(NL);
  const shares = [[kVent, kAtrDown], [kVent, 0], [kVent, kAtrUp], [kVent / 2, kAtrDown], [0, kAtrDown], [0, kAtrUp]];
  const keep = (c: number) => { if (held[c]) for (let a = 0; a < 3; a++) vent[c * 3 + a] = atria[c * 3 + a] = 0; };
  /** the ventricles' move at q (into `out`), given the distances there from each ventricle, the pulmonary valve, the sac's rims and the nearest chamber: each ventricle's move blended by nearness, carried whole near the heart and let go away from it, held near the rims. Returns how far it is held (1: not at all), or −1 where nothing moves */
  const ventAt = (q: Vec3, dl: number, dr: number, dpv: number, drim: number, dmin: number, out: Vec3) => {
    out[0] = out[1] = out[2] = 0;
    const carry = 1 - smooth(CARRY_DRAWN, LET_GO_DRAWN, dmin); if (carry <= 0) return -1;
    const pin = smooth(PIN_NEAR_DRAWN, PIN_FAR_DRAWN, drim), wl = w4v(dl), wr = w4v(dr), W = wl + wr;
    const outflow = 1 - (1 - OUTFLOW_DRAWN.share) * (1 - smooth(OUTFLOW_DRAWN.near, OUTFLOW_DRAWN.far, dpv));
    systole(lv, q, wl / W, out); systole(rv, q, (wr / W) * outflow, out); twist(lv, q, 1, out);
    for (let a = 0; a < 3; a++) out[a] *= carry * pin;
    return pin;
  };
  /** on the floor: at the largest share a point may come down only to the floor under where it then is (less a margin), or not at all if it already lies that low; the two fields are at their largest together (the end of ventricular systole: the base down, the atria at their fullest), so each may use half of that height (close to the floor the point follows it where the move takes it along it, up or down its slope, no steeper than the move itself: it slides on it). For the move V[o..o+2] of a field applied with shares up to k (negative: drawn larger, which moves the lower atrium down); returns whether it was held */
  const onFloor = (q: Vec3, V: Float32Array, o: number, k: number) => {
    if (!floor) return false;
    const fl = (dx: number, dz: number) => floorAt(floor, lo, step, nx, nz, q[0] + dx, q[2] + dz), here = fl(0, 0), near = 1 - smooth(0, 4 * FLOOR_MARGIN_DRAWN, q[1] - here);
    const f = fl(V[o] * k, V[o + 2] * k), kk = Math.abs(k), span = Math.hypot(V[o], V[o + 2]) * kk;
    if (!(f > -Infinity && here > -Infinity)) return false;
    const room = near * clamp(f - here, -span, span) + Math.min(0, here + FLOOR_MARGIN_DRAWN - q[1]) / 2;
    const was = V[o + 1];
    V[o + 1] = k > 0 ? smax(V[o + 1], room / k, 0.0005 / k) : smin(V[o + 1], room / k, 0.0005 / -k);
    return V[o + 1] - was > 1e-5;
  };
  // the fine lattice round the papillary muscles and chordae (FINE_DRAWN): its box on the coarse lattice's points
  let fine: Fine | null = null;
  if (parts.length) {
    const pl: Vec3 = [Infinity, Infinity, Infinity], ph: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const P of parts.flatMap((x) => [x.P, ...x.strands.map((b) => b.P)])) for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { pl[a] = Math.min(pl[a], P[i + a]); ph[a] = Math.max(ph[a], P[i + a]); }
    const i0 = [0, 1, 2].map((a) => clamp(Math.floor((pl[a] - FINE_DRAWN.margin - lo[a]) / step[a]), 1, dims[a] - 3)), i1 = [0, 1, 2].map((a) => clamp(Math.ceil((ph[a] + FINE_DRAWN.margin - lo[a]) / step[a]), i0[a] + 2, dims[a] - 2));
    const fd = [0, 1, 2].map((a) => (i1[a] - i0[a]) * FINE_DRAWN.split + 1) as [number, number, number];
    const flo = [0, 1, 2].map((a) => lo[a] + i0[a] * step[a]) as Vec3, fhi = [0, 1, 2].map((a) => lo[a] + i1[a] * step[a]) as Vec3;
    fine = { lo: flo, hi: fhi, dims: fd, step: [0, 1, 2].map((a) => step[a] / FINE_DRAWN.split) as Vec3, vent: new Float32Array(fd[0] * fd[1] * fd[2] * 3) };
  }
  let fineOn = false;
  /** the ventricles' field at a place, read as the shader reads it: from the fine lattice inside its box */
  const readVent = (x: number, y: number, z: number): Vec3 => (fine && fineOn && x >= fine.lo[0] && y >= fine.lo[1] && z >= fine.lo[2] && x <= fine.hi[0] && y <= fine.hi[1] && z <= fine.hi[2] ? readLattice(fine.vent, fine.lo, fine.hi, fine.dims, x, y, z) : readLattice(vent, lo, hi, dims, x, y, z));
  // over the fine lattice: the distance from the papillary muscles and chordae, and from each papillary muscle; each
  // muscle's long axis and its surfaces with any holes closed; and each strand of chordae with its axis and the points
  // within STRAND_DRAWN[1] of it, with their distances
  const dPart = fine ? distances(cat(...parts.map((x) => x.P), ...parts.flatMap((x) => x.strands.map((b) => b.P))), fine.lo, fine.step, fine.dims) : null;
  const muscles = fine ? parts.map((x) => ({ P: x.P, dist: distances(x.P, fine!.lo, fine!.step, fine!.dims), ax: axisOf(x.P), surfs: x.surfs.map(capHoles) })) : [];
  const strands = fine ? parts.flatMap((x) => x.strands.map(({ P, surf }) => {
    const ST = x.rv ? STRAND_RV_DRAWN : STRAND_DRAWN, f = fine!, b0 = [0, 1, 2].map((a) => Math.max(0, Math.floor((Math.min(...Array.from(P.filter((_, i) => i % 3 === a))) - ST[1] - f.lo[a]) / f.step[a]))), b1 = [0, 1, 2].map((a) => Math.min(f.dims[a] - 1, Math.ceil((Math.max(...Array.from(P.filter((_, i) => i % 3 === a))) + ST[1] - f.lo[a]) / f.step[a])));
    const dist = new Map<number, number>();
    for (let k = b0[2]; k <= b1[2]; k++) for (let j = b0[1]; j <= b1[1]; j++) for (let i = b0[0]; i <= b1[0]; i++) { const d = gapTo(P, [f.lo[0] + i * f.step[0], f.lo[1] + j * f.step[1], f.lo[2] + k * f.step[2]]); if (d < ST[1]) dist.set((k * f.dims[1] + j) * f.dims[0] + i, d); }
    return { P, ax: axisOf(P), surfs: [capHoles(surf)], dist, ST, aim: x.rv ? STRAND_RV_AIM_DRAWN : { aim: PAPILLARY_DRAWN.aimStrand, least: PAPILLARY_DRAWN.least } };
  })) : [];
  /** what each papillary muscle keeps of its volume at the largest share, as the fine lattice last left it */
  const keptAt: number[] = []; let putBack = 0;
  const fill = (withFine = true) => {
    floorHeld = 0; pinned = 0; held.fill(0); vent.fill(0); atria.fill(0);
    for (let iz = 1; iz < nz - 1; iz++) for (let iy = 1; iy < ny - 1; iy++) for (let ix = 1; ix < nx - 1; ix++) {
      const c = (iz * ny + iy) * nx + ix, o = c * 3;
      q[0] = lo[0] + ix * step[0]; q[1] = lo[1] + iy * step[1]; q[2] = lo[2] + iz * step[2];
      const pin = ventAt(q, dLV[c], dRV[c], dPV ? dPV[c] : Infinity, dRim ? dRim[c] : Infinity, Math.min(dLV[c], dRV[c], dLA[c], dRA[c]), m);
      if (pin < 0) continue;
      const carry = 1 - smooth(CARRY_DRAWN, LET_GO_DRAWN, Math.min(dLV[c], dRV[c], dLA[c], dRA[c]));
      // held where the sac is fused to the vessels
      if (pin < 1) pinned++;
      if (pin <= 0) held[c] = 1;
      for (let a = 0; a < 3; a++) vent[o + a] = m[a];
      const dA = Math.min(dLA[c], dRA[c]), dV = Math.min(dLV[c], dRV[c]), mine = dA ** 4, others = dV ** 4, share = others / (others + mine + 1e-18);
      const wa = w4s(dLA[c]), wb = w4s(dRA[c]), WA = wa + wb;
      // (where the atria lie back to back, the septum between them, each atrium's own move is let go for the two drawn
      // about their middles together, as before round 15: SEPTUM_DRAWN)
      const mL = atriumMove(la, laShape, atrAt, q), mR = atriumMove(ra, raShape, atrAt, q), both = 1 - smooth(SEPTUM_DRAWN[0], SEPTUM_DRAWN[1], Math.max(dLA[c], dRA[c]));
      for (let a = 0; a < 3; a++) atria[o + a] = ((wa * (mL[a] + both * (la[a] - q[a] - mL[a])) + wb * (mR[a] + both * (ra[a] - q[a] - mR[a]))) / WA) * share * carry * pin;
      // the ventricles' field at its largest share; the atria's drawn smaller (a positive share) and drawn larger
      if (onFloor(q, vent, o, kVent)) floorHeld++;
      onFloor(q, atria, o, kAtrUp); onFloor(q, atria, o, kAtrDown);
    }
    folds = unfold([vent, atria], shares, dims, step, keep);
    fineOn = withFine && !!fine;
    if (!fine || !withFine) return;
    // the fine lattice (FINE_DRAWN): near the papillary muscles and chordae the ventricles' move worked out again at each
    // of its points (the distances read between the coarse lattice's), elsewhere the coarse lattice read between its points;
    // the fold check over it (the atria's field read from the coarse lattice, and left as it is)
    const f = fine, [fx, fy, fz] = f.dims, FA = new Float32Array(fx * fy * fz * 3), FV = f.vent, sc = (D: Float32Array) => readScalar(D, lo, hi, dims, q[0], q[1], q[2]);
    for (let k = 0; k < fz; k++) for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) {
      const c = (k * fy + j) * fx + i, o = c * 3;
      q[0] = f.lo[0] + i * f.step[0]; q[1] = f.lo[1] + j * f.step[1]; q[2] = f.lo[2] + k * f.step[2];
      const cv = readLattice(vent, lo, hi, dims, q[0], q[1], q[2]), ca = readLattice(atria, lo, hi, dims, q[0], q[1], q[2]);
      for (let a = 0; a < 3; a++) { FV[o + a] = cv[a]; FA[o + a] = ca[a]; }
      const face = Math.min(...[0, 1, 2].map((a) => Math.min(q[a] - f.lo[a], f.hi[a] - q[a]))), b = smooth(0, FINE_DRAWN.band, face) * (1 - smooth(FINE_DRAWN.near[0], FINE_DRAWN.near[1], dPart![c]));
      if (b <= 0) continue;
      const dl = sc(dLV), dr = sc(dRV);
      if (ventAt(q, dl, dr, dPV ? sc(dPV) : Infinity, dRim ? sc(dRim) : Infinity, Math.min(dl, dr, sc(dLA), sc(dRA)), m) < 0) continue;
      const M = new Float32Array(m); onFloor(q, M, 0, kVent);
      for (let a = 0; a < 3; a++) FV[o + a] = cv[a] * (1 - b) + M[a] * b;
    }
    fineFolds = unfold([FV, FA], shares, f.dims, f.step, () => {}, [true, false]);
    // each papillary muscle and strand of chordae given back the volume the field still takes from it (PAPILLARY_DRAWN),
    // measured at the largest share; the fold check again round what was moved; `rounds` times
    const ks = kVent, rd = (p: Vec3) => readLattice(FV, f.lo, f.hi, f.dims, p[0], p[1], p[2]);
    /** what a part keeps of its volume at the share ks (the volume its surfaces enclose), and its middle as moved */
    const keeps = (P: Float32Array, surfs: Surf[]): [number, Vec3] => {
      const n = P.length / 3, cm: Vec3 = [0, 0, 0];
      for (let i = 0; i < n; i++) { const d0 = rd([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); for (let a = 0; a < 3; a++) cm[a] += (P[i * 3 + a] + ks * d0[a]) / n; }
      let v0 = 0, v1 = 0;
      for (const x of surfs) { const Q = Float32Array.from(x.positions); for (let i = 0; i < Q.length; i += 3) { const d = rd([Q[i], Q[i + 1], Q[i + 2]]); for (let a = 0; a < 3; a++) Q[i + a] += ks * d[a]; } v0 += enclosed(x.positions, x.index); v1 += enclosed(Q, x.index); }
      return [v1 / v0, cm];
    };
    for (let round = 0; round < PAPILLARY_DRAWN.rounds; round++) {
      const add = new Float32Array(FV.length);
      /** a spread across `ax` about the moved middle `cm` (as if moved by ks, so that it is that much wider there), by the share `sig`, whole within z0 of the part and fading to nothing by z1, over the lattice points `nodes` */
      const spread = (nodes: Iterable<number>, dist: (o: number) => number, ax: Vec3, cm: Vec3, sig: number, z0: number, z1: number) => {
        for (const o of nodes) {
          const w = 1 - smooth(z0, z1, dist(o)); if (w <= 0) continue;
          const i = o % fx, j = Math.floor(o / fx) % fy, k = Math.floor(o / (fx * fy));
          if (i < 1 || j < 1 || k < 1 || i > fx - 2 || j > fy - 2 || k > fz - 2) continue;
          const qm: Vec3 = [f.lo[0] + i * f.step[0] + ks * FV[o * 3] - cm[0], f.lo[1] + j * f.step[1] + ks * FV[o * 3 + 1] - cm[1], f.lo[2] + k * f.step[2] + ks * FV[o * 3 + 2] - cm[2]], al = dot(qm, ax);
          for (let a = 0; a < 3; a++) add[o * 3 + a] += (w * sig * (qm[a] - al * ax[a])) / ks;
        }
      };
      keptAt.length = 0;
      for (const x of muscles) {
        const [J, cm] = keeps(x.P, x.surfs), sig = Math.sqrt(PAPILLARY_DRAWN.aim / clamp(J, PAPILLARY_DRAWN.least, 3)) - 1;
        keptAt.push(J);
        if (Math.abs(sig) > 0.005) spread(x.dist.keys(), (o) => x.dist[o], x.ax, cm, sig, GROW_DRAWN[0], GROW_DRAWN[1]);
      }
      for (const x of strands) {
        const [J, cm] = keeps(x.P, x.surfs), sig = Math.sqrt(x.aim.aim / clamp(J, x.aim.least, 3)) - 1;
        if (Math.abs(sig) > 0.005) spread(x.dist.keys(), (o) => x.dist.get(o)!, x.ax, cm, sig, x.ST[0], x.ST[1]);
      }
      const moved = new Uint8Array(FV.length / 3);
      for (let i = 0; i < FV.length; i++) if (add[i]) { FV[i] += add[i]; moved[(i / 3) | 0] = 1; }
      fineFolds = unfold([FV, FA], shares, f.dims, f.step, () => {}, [true, false], FOLD_ROUNDS_DRAWN, moved);
    }
    // and once more over the whole of it, as the last word; where cells still fold, the coarse lattice's move put back
    // round them (FINE_DRAWN.back points either way, more each time) and the fold check again there
    fineFolds = unfold([FV, FA], shares, f.dims, f.step, () => {}, [true, false]);
    putBack = 0;
    for (let tries = 1; fineFolds.left && tries <= 3; tries++) {
      const back = new Uint8Array(fx * fy * fz), r = FINE_DRAWN.back * tries;
      for (const ci of fineFolds.bad) { const i = ci % fx, j = Math.floor(ci / fx) % fy, k = Math.floor(ci / (fx * fy)); for (let c = Math.max(0, k - r); c <= Math.min(fz - 1, k + 1 + r); c++) for (let b = Math.max(0, j - r); b <= Math.min(fy - 1, j + 1 + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(fx - 1, i + 1 + r); a++) back[(c * fy + b) * fx + a] = 1; }
      for (let o = 0; o < back.length; o++) if (back[o]) { putBack++; const i = o % fx, j = Math.floor(o / fx) % fy, k = Math.floor(o / (fx * fy)), cv = readLattice(vent, lo, hi, dims, f.lo[0] + i * f.step[0], f.lo[1] + j * f.step[1], f.lo[2] + k * f.step[2]); for (let a = 0; a < 3; a++) FV[o * 3 + a] = cv[a]; }
      fineFolds = unfold([FV, FA], shares, f.dims, f.step, () => {}, [true, false], FOLD_ROUNDS_DRAWN, back);
    }
  };
  fill(!ctx.surfaces);
  /**
   * The atria's field over the interatrial septum, finer, the septum drawn thinner as it is stretched (SEPTUM_FINE_DRAWN):
   * each atrium's lining, the vertices of its wall that look into its cavity (their normals, as the meshes are wound,
   * point from the wall into the cavity) within reach of the other atrium; at each point of the finer lattice the
   * distance past each lining (positive: on the wall's side), from the nearest of its vertices along that vertex's
   * normal; the move across the septum added to the coarse lattice's read between its points; the fold check over it
   */
  let sepFine: SepFine | null = null, sepFolds = { found: 0, rounds: 0, left: 0, least: Infinity, bad: [] as number[] }, sepBack = 0;
  const septum = (): SepFine | null => {
    const S = SEPTUM_FINE_DRAWN, reach = S.thick[1] + S.into[1];
    const lining = (refs: string[], c: Vec3, other: Float32Array) => {
      const P: number[] = [], Nn: number[] = [];
      for (const s of surf(refs)) {
        const X = s.positions, I = s.index, n = new Float32Array(X.length);
        for (let t = 0; t + 2 < I.length; t += 3) {
          const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3, f = cross([X[b] - X[a], X[b + 1] - X[a + 1], X[b + 2] - X[a + 2]], [X[d] - X[a], X[d + 1] - X[a + 1], X[d + 2] - X[a + 2]]);
          for (const v of [a, b, d]) for (let k = 0; k < 3; k++) n[v + k] += f[k];
        }
        for (let i = 0; i < X.length; i += 3) {
          const p: Vec3 = [X[i], X[i + 1], X[i + 2]], nv = unit([n[i], n[i + 1], n[i + 2]]);
          if (dot(nv, sub(c, p)) <= 0 || readScalar(other, lo, hi, dims, p[0], p[1], p[2]) > reach) continue;
          P.push(...p); Nn.push(...nv);
        }
      }
      return { P: Float32Array.from(P), N: Float32Array.from(Nn) };
    };
    const L = lining(['Left atrium'], la, dRA), R = lining(['Right atrium'], ra, dLA);
    if (L.P.length < 9 || R.P.length < 9) return null;
    // the box: round both linings' vertices there, into[1] and `margin` beyond, on the coarse lattice's points
    const pl: Vec3 = [Infinity, Infinity, Infinity], ph: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const P of [L.P, R.P]) for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { pl[a] = Math.min(pl[a], P[i + a]); ph[a] = Math.max(ph[a], P[i + a]); }
    const i0 = [0, 1, 2].map((a) => clamp(Math.floor((pl[a] - S.into[1] - S.margin - lo[a]) / step[a]), 1, dims[a] - 3)), i1 = [0, 1, 2].map((a) => clamp(Math.ceil((ph[a] + S.into[1] + S.margin - lo[a]) / step[a]), i0[a] + 2, dims[a] - 2));
    const fd = [0, 1, 2].map((a) => Math.min(96, (i1[a] - i0[a]) * S.split + 1)) as [number, number, number];
    const flo = [0, 1, 2].map((a) => lo[a] + i0[a] * step[a]) as Vec3, fstep = [0, 1, 2].map((a) => step[a] / S.split) as Vec3, fhi = [0, 1, 2].map((a) => flo[a] + (fd[a] - 1) * fstep[a]) as Vec3;
    const [fx, fy, fz] = fd, n = fx * fy * fz, FA = new Float32Array(n * 3), FV = new Float32Array(n * 3);
    const nL = nearest(L.P, flo, fstep, fd), nR = nearest(R.P, flo, fstep, fd);
    const aS = S.at * kAtrDown, sc = (D: Float32Array) => readScalar(D, lo, hi, dims, q[0], q[1], q[2]);
    // at each point: the coarse lattice's moves read between its points; the place across the septum from its middle
    // (PHI) and its thickness (HH), the direction across it from the left atrium to the right (NN), how much of the move
    // across it is drawn there (WW), and whether the change in volume is measured there (IN: between the linings, or
    // within `measure` of them)
    const PHI = new Float32Array(n), HH = new Float32Array(n), NN = new Float32Array(n * 3), WW = new Float32Array(n), FA0 = new Float32Array(n * 3), IN = new Uint8Array(n);
    for (let k = 0; k < fz; k++) for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) {
      const c = (k * fy + j) * fx + i, o = c * 3;
      q[0] = flo[0] + i * fstep[0]; q[1] = flo[1] + j * fstep[1]; q[2] = flo[2] + k * fstep[2];
      const ca = readLattice(atria, lo, hi, dims, q[0], q[1], q[2]), cv = readVent(q[0], q[1], q[2]);
      for (let a = 0; a < 3; a++) { FA0[o + a] = ca[a]; FV[o + a] = cv[a]; }
      const sl = nL.seed[c], sr = nR.seed[c];
      if (sl < 0 || sr < 0) continue;
      const nl: Vec3 = [L.N[sl * 3], L.N[sl * 3 + 1], L.N[sl * 3 + 2]], nr: Vec3 = [R.N[sr * 3], R.N[sr * 3 + 1], R.N[sr * 3 + 2]];
      // past each lining (positive: on the wall's side); the septum's thickness here
      const uL = dot(sub([L.P[sl * 3], L.P[sl * 3 + 1], L.P[sl * 3 + 2]], q), nl), uR = dot(sub([R.P[sr * 3], R.P[sr * 3 + 1], R.P[sr * 3 + 2]], q), nr);
      const h = uL + uR, depth = Math.max(0, -uL, -uR);
      if (h <= 0) continue;
      const face = Math.min(...[0, 1, 2].map((a) => Math.min(q[a] - flo[a], fhi[a] - q[a])));
      const dla = sc(dLA), dra = sc(dRA), dlv = sc(dLV), drv = sc(dRV), dA = Math.min(dla, dra), dV = Math.min(dlv, drv);
      const share = dV ** 4 / (dV ** 4 + dA ** 4 + 1e-18), carry = 1 - smooth(CARRY_DRAWN, LET_GO_DRAWN, Math.min(dA, dV)), pin = dRim ? smooth(PIN_NEAR_DRAWN, PIN_FAR_DRAWN, sc(dRim)) : 1;
      const both = 1 - smooth(SEPTUM_DRAWN[0], SEPTUM_DRAWN[1], Math.max(dla, dra)), across = unit(sub(nr, nl));
      WW[c] = (1 - smooth(S.into[0], S.into[1], depth)) * (1 - smooth(S.thick[0], S.thick[1], h)) * smooth(S.align[0], S.align[1], -dot(nl, nr)) * smooth(0, S.band, face) * both * share * carry * pin;
      PHI[c] = (uL - uR) / 2; HH[c] = h; IN[c] = depth > S.measure ? 0 : 1;
      for (let a = 0; a < 3; a++) NN[o + a] = across[a];
    }
    /** a field over the lattice smoothed: each inner point towards the mean of its six neighbours */
    const blur = (X: Float32Array, m: number, times: number) => {
      for (let it = 0; it < times; it++) {
        const Y = X.slice();
        for (let k = 1; k < fz - 1; k++) for (let j = 1; j < fy - 1; j++) for (let i = 1; i < fx - 1; i++) { const o = ((k * fy + j) * fx + i) * m; for (let a = 0; a < m; a++) X[o + a] = (2 * Y[o + a] + Y[o + a - m] + Y[o + a + m] + Y[o + a - fx * m] + Y[o + a + fx * m] + Y[o + a - fx * fy * m] + Y[o + a + fx * fy * m]) / 8; }
      }
    };
    // (the nearest vertices' normals change from point to point: the direction across, smoothed)
    blur(NN, 3, S.smooth);
    for (let c = 0; c < n; c++) { const u = unit([NN[c * 3], NN[c * 3 + 1], NN[c * 3 + 2]]); for (let a = 0; a < 3; a++) NN[c * 3 + a] = Number.isFinite(u[a]) ? u[a] : 0; }
    // how hard the septum is drawn together across, per unit of the atria's share (GG), found by turns: where the field
    // as it stands still changes the volume at the share aS (its Jacobian determinant d, read from the differences
    // between the points), the change across that brings it to `aim` (d + t n·adj(J)n = aim: a change t of the stretch
    // across alters the determinant in proportion), smoothed, within `bound`
    const GG = new Float32Array(n), J = new Float64Array(9);
    const apply = () => { for (let c = 0; c < n; c++) { const e = GG[c] * PHI[c] * WW[c]; for (let a = 0; a < 3; a++) FA[c * 3 + a] = FA0[c * 3 + a] + e * NN[c * 3 + a]; } };
    for (let turn = 0; turn < S.turns; turn++) {
      apply();
      const dG = new Float32Array(n);
      for (let k = 1; k < fz - 1; k++) for (let j = 1; j < fy - 1; j++) for (let i = 1; i < fx - 1; i++) {
        const c = (k * fy + j) * fx + i; if (WW[c] <= 0 || !IN[c]) continue;
        const st = [1, fx, fx * fy];
        for (let d = 0; d < 3; d++) for (let a = 0; a < 3; a++) J[a * 3 + d] = (a === d ? 1 : 0) + (aS * (FA[(c + st[d]) * 3 + a] - FA[(c - st[d]) * 3 + a])) / (2 * fstep[d]);
        const det = J[0] * (J[4] * J[8] - J[5] * J[7]) - J[1] * (J[3] * J[8] - J[5] * J[6]) + J[2] * (J[3] * J[7] - J[4] * J[6]);
        // n·adj(J)n, adj(J) the transposed cofactors
        const C = [J[4] * J[8] - J[5] * J[7], J[2] * J[7] - J[1] * J[8], J[1] * J[5] - J[2] * J[4], J[5] * J[6] - J[3] * J[8], J[0] * J[8] - J[2] * J[6], J[2] * J[3] - J[0] * J[5], J[3] * J[7] - J[4] * J[6], J[1] * J[6] - J[0] * J[7], J[0] * J[4] - J[1] * J[3]];
        const nv = [NN[c * 3], NN[c * 3 + 1], NN[c * 3 + 2]]; let cnn = 0; for (let r = 0; r < 3; r++) for (let cc = 0; cc < 3; cc++) cnn += nv[r] * C[r * 3 + cc] * nv[cc];
        if (cnn > 0.1) dG[c] = (S.aim - det) / (aS * cnn);
      }
      blur(dG, 1, S.smoothG);
      for (let c = 0; c < n; c++) GG[c] = clamp(GG[c] + S.relax * dG[c], S.bound[0], S.bound[1]);
    }
    blur(GG, 1, S.smoothEnd); blur(PHI, 1, S.smoothPhi);
    // (within `skin` of either lining the place across is drawn changing more slowly, by 1 − skinP: the tissue against a
    // lining moves nearly with it)
    if (S.skin > 0) for (let c = 0; c < n; c++) { const ph = PHI[c], edge = HH[c] / 2 - S.skin, ex = Math.abs(ph) - edge; if (ex > 0 && edge > 0) PHI[c] = Math.sign(ph) * (edge + Math.min(ex, S.skin) * (1 - S.skinP) + Math.max(0, ex - S.skin)); }
    apply();
    // the fold check over it (the atria's field alone moved), and where it leaves a cell folding, the coarse lattice's move
    // put back round it
    sepFolds = unfold([FV, FA], shares, fd, fstep, () => {}, [false, true]);
    sepBack = 0;
    for (let tries = 1; sepFolds.left && tries <= 3; tries++) {
      const back = new Uint8Array(n), r = FINE_DRAWN.back * tries;
      for (const ci of sepFolds.bad) { const i = ci % fx, j = Math.floor(ci / fx) % fy, k = Math.floor(ci / (fx * fy)); for (let cc = Math.max(0, k - r); cc <= Math.min(fz - 1, k + 1 + r); cc++) for (let b = Math.max(0, j - r); b <= Math.min(fy - 1, j + 1 + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(fx - 1, i + 1 + r); a++) back[(cc * fy + b) * fx + a] = 1; }
      for (let o = 0; o < n; o++) if (back[o]) { sepBack++; const i = o % fx, j = Math.floor(o / fx) % fy, k = Math.floor(o / (fx * fy)), ca = readLattice(atria, lo, hi, dims, flo[0] + i * fstep[0], flo[1] + j * fstep[1], flo[2] + k * fstep[2]); for (let a = 0; a < 3; a++) FA[o * 3 + a] = ca[a]; }
      sepFolds = unfold([FV, FA], shares, fd, fstep, () => {}, [false, true], FOLD_ROUNDS_DRAWN, back);
    }
    // the box cut down to where the move across was drawn, two coarse steps beyond, on the coarse lattice's points (outside
    // that the finer lattice is the coarse one read between its points, so the two still meet on its faces)
    const a0 = [fx, fy, fz], a1 = [-1, -1, -1];
    for (let k = 0; k < fz; k++) for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) if (WW[(k * fy + j) * fx + i] > 0) { const g = [i, j, k]; for (let a = 0; a < 3; a++) { a0[a] = Math.min(a0[a], g[a]); a1[a] = Math.max(a1[a], g[a]); } }
    if (a1[0] < 0) return null;
    const c0 = [0, 1, 2].map((a) => Math.max(0, (Math.floor(a0[a] / S.split) - 2) * S.split)), c1 = [0, 1, 2].map((a) => Math.min(fd[a] - 1, (Math.ceil(a1[a] / S.split) + 2) * S.split));
    const cd = [0, 1, 2].map((a) => c1[a] - c0[a] + 1) as [number, number, number], CA = new Float32Array(cd[0] * cd[1] * cd[2] * 3);
    for (let k = 0; k < cd[2]; k++) for (let j = 0; j < cd[1]; j++) for (let i = 0; i < cd[0]; i++) { const o = ((k * cd[1] + j) * cd[0] + i) * 3, f = (((k + c0[2]) * fy + j + c0[1]) * fx + i + c0[0]) * 3; CA[o] = FA[f]; CA[o + 1] = FA[f + 1]; CA[o + 2] = FA[f + 2]; }
    const clo = [0, 1, 2].map((a) => flo[a] + c0[a] * fstep[a]) as Vec3, chi = [0, 1, 2].map((a) => flo[a] + c1[a] * fstep[a]) as Vec3;
    return { lo: clo, hi: chi, dims: cd, step: fstep, atria: CA };
  };
  // The check: the meshes that bound each cavity, moved by the field as the shader moves them (read between the lattice's
  // points), measured again. Read between its points the field is a little blurred, so the cavity loses less than asked:
  // the loss across the axis is scaled up to make up for it, twice (the fold check's smoothing takes a little more off
  // the first time), and the result measured and kept for the note.
  if (ctx.surfaces) {
    const moved = (refs: string[]) => surf(refs).map((x) => { const P = Float32Array.from(x.positions); for (let i = 0; i < P.length; i += 3) { const d = readVent(P[i], P[i + 1], P[i + 2]); P[i] += d[0]; P[i + 1] += d[1]; P[i + 2] += d[2]; } return { positions: P, index: x.index }; });
    const loss = (V: Ventricle, refs: string[]) => { const C = cavity(V.F, moved(refs)); return C ? 1 - C.volume / V.C.volume : null; };
    const passes = GAIN_PASSES_DRAWN;
    for (let pass = 0; pass <= passes; pass++) {
      const l = loss(lv, LV_REFS), r = loss(rv, RV_REFS);
      lv.lost = l; rv.lost = r;
      if (pass === passes) break;
      if (l && l > 0.05) lv.gain = clamp((lv.gain * EF_REST) / l, GAIN_DRAWN[0], GAIN_DRAWN[1]);
      if (r && r > 0.05) rv.gain = clamp((rv.gain * EF_REST) / r, GAIN_DRAWN[0], GAIN_DRAWN[1]);
      fill(pass === passes - 1);
    }
    sepFine = septum();
    // the left atrium, measured the same way (its wall, the mitral valve and the four pulmonary veins close each slice),
    // as built and as the ventricles' field leaves it at the end of systole: the base's descent alone fills it this much
    // (the moved atrium in a frame moved with it: its valve's middle and its roof as the field carries them)
    const roof = farthest(LA, mv), shift = (p: Vec3): Vec3 => { const d = readVent(p[0], p[1], p[2]); return [p[0] + d[0], p[1] + d[1], p[2] + d[2]]; };
    const laF = frameOf(mv, roof), c0 = cavity(laF, surf(LA_REFS)), c1 = c0 ? cavity(frameOf(shift(mv), shift(roof)), moved(LA_REFS)) : null;
    if (c0 && c1 && c0.volume > 5) { laVol = c0.volume; atrGain = c1.volume / c0.volume; }
    console.info(`heartbeat: pericardium ${sac.length ? `${rimP.length / 3} rim points, ${pinned} lattice points held near them, ${floorHeld} held off its floor` : 'not loaded: the heart is not held by it'}`);
    console.info(`heartbeat: papillary muscles and chordae: ${parts.length} papillary muscles with ${strands.length} strands of chordae, read from a lattice of ${fine ? fine.dims.join(' × ') : 'none'} points; at the largest share the muscles keep ${keptAt.map((x) => Math.round(x * 100) + ' %').join(', ')} of their volume before the last spread`);
    console.info(`heartbeat: fold check: ${folds.found} lattice cells folding or near it, smoothed in ${folds.rounds} rounds; ${folds.left} left (least determinant ${folds.least === Infinity ? 'none' : folds.least.toFixed(2)}); on the fine lattice ${fineFolds.found}, ${fineFolds.rounds} rounds, ${fineFolds.left} left (${fineFolds.least === Infinity ? 'none' : fineFolds.least.toFixed(2)}; ${putBack} of its points given the coarse lattice's move back); over the interatrial septum ${sepFine ? `a lattice of ${sepFine.dims.join(' × ')} points, ${sepFolds.found} cells folding, ${sepFolds.left} left (${sepFolds.least === Infinity ? 'none' : sepFolds.least.toFixed(2)}; ${sepBack} points given the coarse lattice's move back)` : 'none'}`);
    console.info(`heartbeat: left atrium ${c0 ? Math.round(c0.volume) : '?'} mL as built, ×${atrGain?.toFixed(3) ?? '?'} by the base's descent; left ventricle lost ${lv.lost !== null ? Math.round(lv.lost * 100) : "?"} %, right ${rv.lost !== null ? Math.round(rv.lost * 100) : "?"} % (gains ${lv.gain.toFixed(2)}, ${rv.gain.toFixed(2)})`);
  }
  // the impulse's landmarks: the SA node; the AV node; the bundle of His; the atria spread from the SA node, across both,
  // along the line to their farthest point, at the speed that brings the impulse to the AV node in the published time
  const SA = pts('Sinoatrial (SA) node'), AVN = pts('Atrioventricular (AV) node'), HIS = pts('Bundle of His (atrioventricular bundle)');
  const sa = SA.length >= 9 ? mean(SA) : mean(RA), avn = AVN.length >= 9 ? mean(AVN) : tv, his = HIS.length >= 9 ? mean(HIS) : avn;
  const far = farthest(cat(LA, RA), sa), atrAxis = unit(sub(far, sa)), atrLen = Math.max(0.01, dot(sub(far, sa), atrAxis)), avAt = clamp(dot(sub(avn, sa), atrAxis) / atrLen, 0.05, 1);
  // the first ventricular muscle to be excited: the left septal surface about a third to a half of the way up (Durrer et
  // al. 1970, below). The septum's points in that band, the quarter of them nearest the middle of the left ventricle's
  // cavity (its left face); the front spreads from there, and the farthest point of either ventricle is reached last
  let sep: Vec3 = his;
  if (SEP.length >= 9) {
    const band: [number, Vec3][] = [];
    for (let i = 0; i < SEP.length; i += 3) { const [x, y, z] = local(lvF, SEP[i], SEP[i + 1], SEP[i + 2]); if (z < SEPTUM_FIRST[0] * lvF.L || z > SEPTUM_FIRST[1] * lvF.L) continue; band.push([Math.hypot(x - profile(lvC, lvC.cx, z), y - profile(lvC, lvC.cy, z)), [SEP[i], SEP[i + 1], SEP[i + 2]]]); }
    if (band.length >= 4) { band.sort((a, b) => a[0] - b[0]); sep = mean(Float32Array.from(band.slice(0, Math.max(3, Math.floor(band.length / 4))).flatMap((x) => x[1]))); }
  }
  const actLen = Math.max(0.02, len(sub(farthest(cat(thin(LV, 8000), thin(RV, 8000)), sep), sep)));
  return { lv, rv, box: [lo, hi], dims, vent, atria, fine, sepFine, sa, av: avn, his, atrAxis, atrLen, avAt, laVol, atrGain, sep, actLen };
}

// ---------------------------------------------------------------- one beat, as functions of time in it (seconds)
interface Params {
  key: string; hr: number; edv: number; esv: number; kick: number; sbp: number; dbp: number; edp: number; la: typeof LA_DRAWN;
  /** the right side: ventricle systolic and end-diastolic, pulmonary artery systolic and diastolic, the right atrial waves */
  rvs: number; rvedp: number; pas: number; pad: number; ra: typeof RA_DRAWN;
  /** P wave onset to QRS onset; the AV node's share of it; QRS; QT; ventricular systole (S1 to S2); IVC; IVR */
  pr: number; avDelay: number; qrs: number; qt: number; sys: number; ivc: number; ivr: number;
  /** the time constant of isovolumetric relaxation (s): the left ventricle's pressure after S2 is P(S2) e^(−t/τ) until it meets the atrium */
  tau: number;
  /** LV pressure above aortic in ejection: a few mmHg normally; the stenosis' gradient */
  gradient: number; stenosis: boolean;
  /** a stenosed mitral valve: while it is open the ventricle is held this far below the atrium (mmHg; a normal valve holds AV_GRADIENT_DRAWN), and the atrium does not fall to the ventricle's end-diastolic pressure before S1 */
  mitral?: number;
}
interface Beat {
  T: number; s1: number; ao: number; s2: number; mo: number; qrsOn: number; atrOn: number; atrOff: number;
  V(t: number): number; LV(t: number): number; Ao(t: number): number; LA(t: number): number; ECG(t: number): number;
  /** the right ventricle, the pulmonary artery and the right atrium (= the central venous pressure), mmHg; and where the right atrium's waves peak and bottom out */
  RV(t: number): number; PA(t: number): number; RA(t: number): number; raAt: { a: number; c: number; x: number; v: number; y: number };
  /** how far the atria are contracted, 0 to 1 */ atrial(t: number): number;
  /** the left atrium's volume over its smallest (after atrial systole): 1 at its smallest, 1 / (1 − total emptying fraction) at its largest */ la(t: number): number;
  /** the tricuspid valve's opening (s): where the right ventricle's relaxation meets the right atrium */ to: number;
  mitralOpen(t: number): number; tricuspidOpen(t: number): number; aorticOpen(t: number): number;
}
const wrap = (t: number, T: number) => ((t % T) + T) % T;
/** a smooth rise from 0 to 1 between a and b */
const rise = (a: number, b: number, t: number) => smooth(a, b, t);
/** a bump, 0 outside [a, b], 1 at its middle */
const bump = (a: number, b: number, t: number) => (t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a)) ** 2);
/** between landmarks (time, value), a smooth step between each pair */
function landmarks(pts: [number, number][], t: number) { let k = 0; while (k < pts.length - 2 && t > pts[k + 1][0]) k++; const [x0, y0] = pts[k], [x1, y1] = pts[k + 1]; return y0 + (y1 - y0) * smooth(x0, x1, t); }

function beat(p: Params): Beat {
  const T = 60 / p.hr, qrsOn = p.pr, s1 = qrsOn + S1_AFTER_QRS_DRAWN, ao = s1 + p.ivc, s2 = s1 + p.sys;
  const atrOn = ATRIA_AFTER_P, atrOff = ATRIA_AFTER_P + ATRIAL_SYSTOLE, sv = p.edv - p.esv;
  // ---- the aortic pressure at S2 and the ventricle's push over the aorta in ejection (a few mmHg early, slightly below
  // late; with a stenosis, a gradient whose mean over ejection is the stated one)
  const atS2 = p.dbp + (p.sbp - p.dbp) * 0.62;
  const push = (u: number) => (p.stenosis ? p.gradient * (Math.PI / 2) * Math.sin(Math.PI * u) : EJECT_GRADIENT_DRAWN * Math.cos(Math.PI * u));
  // ---- isovolumetric relaxation: one exponential from the pressure at S2 (TAU_DRAWN), the same on every beat
  const pS2 = atS2 + push(1), relax = (t: number) => pS2 * Math.exp(-(t - s2) / p.tau);
  // ---- left atrial pressure: a wave (atrial systole), c wave (the valve bulging back), x descent (the base pulled down),
  // v wave, y descent. The v wave peaks as the mitral valve opens, and the valve opens where the relaxing ventricle meets
  // the atrium: so the opening is found from the atrium's curve with its v wave at the opening found, a few times over
  // (it settles to well under a millisecond), starting from the textbook 80 ms
  const L = p.la;
  // the y descent's trough: 70 ms after the AV valves open (drawn), kept inside the beat so a fast beat's curve ends where the next begins
  const laCurve = (m: number) => { const yA = m + Math.min(0.07, 0.4 * (T - m)); return (t: number) => { t = wrap(t, T); return landmarks([[0, L.base], [atrOn + ATRIAL_SYSTOLE * 0.55, L.a], [s1 - 0.005, p.edp + (p.mitral ?? 0)], [s1 + 0.03, L.c], [ao + 0.09, L.x], [m, L.v], [yA, L.y], [T, L.base]], t); }; };
  const meets = (m: number) => { const la0 = laCurve(m); let t = s2; while (t < s2 + 0.3 && relax(t) > la0(t)) t += 0.0001; return t; };
  let mo = s2 + p.ivr;
  for (let k = 0; k < 8; k++) { const m = meets(mo); if (Math.abs(m - mo) < 0.0001) { mo = m; break; } mo = m; }
  const yAt = mo + Math.min(0.07, 0.4 * (T - mo)), LA = laCurve(mo);
  // ---- volume: ejection (rapid, then reduced), then filling: passive from the mitral valve's opening, the atrial kick on top
  const fillSpan = wrap(s1 - mo, T);
  const passive = (t: number) => { const u = wrap(t - mo, T); if (u >= fillSpan) return 1; return (1 - Math.exp(-u / RAPID_FILL_TAU_DRAWN)) / (1 - Math.exp(-fillSpan / RAPID_FILL_TAU_DRAWN)); };
  const kickAt = (t: number) => { t = wrap(t, T); return t >= atrOn && t < s1 ? rise(atrOn, atrOn + ATRIAL_SYSTOLE, t) : t >= s1 && t < mo ? 1 : 0; };
  /** the share of the stroke volume ejected by this moment of ejection: fast at first, slow at the end. Drawn */
  const ejected = (u: number) => 1 - (1 - u) ** 2.2;
  const V = (t: number) => {
    t = wrap(t, T);
    if (t >= s1 && t < ao) return p.edv;
    if (t >= ao && t < s2) return p.edv - sv * ejected((t - ao) / (s2 - ao));
    if (t >= s2 && t < mo) return p.esv;
    const fill = (1 - p.kick) * passive(t) + p.kick * kickAt(t);
    return p.esv + sv * Math.min(1, fill);
  };
  // ---- aortic pressure: up with ejection to its peak, the incisura at S2, then running off towards diastolic
  const peakAt = ao + (s2 - ao) * (p.stenosis ? 0.55 : 0.35);
  // (after the notch and the dicrotic wave the pressure falls away exponentially, reaching the diastolic value exactly when the valve opens again)
  const Ao = (t: number) => {
    t = wrap(t, T);
    if (t >= ao && t < s2) return landmarks([[ao, p.dbp], [peakAt, p.sbp], [s2, atS2]], t);
    const u = wrap(t - s2, T), span = wrap(ao - s2, T), u0 = 0.042, p0 = atS2 - NOTCH_DRAWN + DICROTIC_DRAWN;
    if (u < 0.012) return atS2 - NOTCH_DRAWN * smooth(0, 0.012, u);
    if (u < u0) return atS2 - NOTCH_DRAWN + DICROTIC_DRAWN * smooth(0.012, u0, u);
    return p0 * (p.dbp / p0) ** ((u - u0) / (span - u0));
  };
  // ---- the right side. The pulmonary artery: the aortic curve scaled to its own diastolic and systolic pressures (the
  // same shape, drawn); the right atrium: the same five landmarks as the left, at its own heights; the right ventricle:
  // as the left, a little above the pulmonary artery in ejection, relaxing as the left does (below) and on its own
  // stiffness in filling. The pulmonary valve is drawn opening and shutting with the aortic (in life it opens a little
  // earlier and shuts a little later, the split of S2, which is not drawn here); the tricuspid valve opens on its own
  // timing, where the right ventricle's relaxation meets the right atrium
  const PA = (t: number) => p.pad + (Ao(t) - p.dbp) * ((p.pas - p.pad) / (p.sbp - p.dbp));
  // ---- the right ventricle's isovolumetric relaxation: the same exponential as the left (the same τ), from the right
  // ventricle's own pressure at S2 (the pulmonary valve's closing, P2, drawn at the same moment as A2), to where it meets
  // the right atrium: there the tricuspid valve opens, and the right atrium's v wave peaks and its y descent begins. Found
  // as the mitral opening is, a few times over from the atrium with its v wave at the opening found
  const rvGrad = EJECT_GRADIENT_DRAWN * ((p.pas - p.pad) / (p.sbp - p.dbp));
  const rS2 = PA(s2) - rvGrad, rvRelax = (t: number) => rS2 * Math.exp(-(t - s2) / p.tau);
  const R = p.ra, yOf = (m: number) => m + Math.min(0.07, 0.4 * (T - m));
  const raCurve = (m: number) => (t: number) => { t = wrap(t, T); return landmarks([[0, R.base], [atrOn + ATRIAL_SYSTOLE * 0.55, R.a], [s1 - 0.005, p.rvedp], [s1 + 0.03, R.c], [ao + 0.09, R.x], [m, R.v], [yOf(m), R.y], [T, R.base]], t); };
  const meetsR = (m: number) => { const ra0 = raCurve(m); let t = s2; while (t < s2 + 0.3 && rvRelax(t) > ra0(t)) t += 0.0001; return t; };
  let to = s2 + p.ivr;
  for (let k = 0; k < 8; k++) { const m = meetsR(to); if (Math.abs(m - to) < 0.0001) { to = m; break; } to = m; }
  const raAt = { a: atrOn + ATRIAL_SYSTOLE * 0.55, c: s1 + 0.03, x: ao + 0.09, v: to, y: yOf(to) };
  const RA = raCurve(to);
  const rvDiastolic = (v: number) => RV_MIN_DRAWN + (p.rvedp - RV_MIN_DRAWN) * Math.max(0, (v - p.esv) / sv) ** 4;
  const RVp = (t: number) => {
    t = wrap(t, T);
    if (t >= s1 && t < ao) return landmarks([[s1, p.rvedp], [ao, p.pad + 1]], t);
    if (t >= ao && t < s2) { const u = (t - ao) / (s2 - ao); return PA(t) + rvGrad * Math.cos(Math.PI * u); }
    if (t >= s2 && t < to) return Math.max(RA(t), rvRelax(t));
    const u = wrap(t - to, T);
    const fillR = (x: number) => Math.max(rvDiastolic(V(x)), RA(x) - AV_GRADIENT_DRAWN);
    if (u < 0.05) return Math.min(RA(t), landmarks([[0, RA(to)], [0.05, fillR(to + 0.05)]], u));
    return Math.min(RA(t), fillR(t));
  };
  // ---- left ventricular pressure
  /** the stiffness of the filling ventricle: pressure rises with the fourth power of the share of filling, from its lowest to the end-diastolic pressure (drawn); the lowest is raised with the end-diastolic pressure */
  const lvMin = LV_MIN_DRAWN + Math.max(0, p.edp - EDP_REST) * 0.5;
  const diastolic = (v: number) => lvMin + (p.edp - lvMin) * Math.max(0, (v - p.esv) / sv) ** 4;
  const LVp = (t: number) => {
    t = wrap(t, T);
    if (t >= s1 && t < ao) return landmarks([[s1, p.edp], [ao, p.dbp + push(0)]], t);
    if (t >= ao && t < s2) { const u = (t - ao) / (s2 - ao); return Ao(t) + push(u); }
    if (t >= s2 && t < mo) return Math.max(LA(t), relax(t));
    // filling: the pressure the volume holds at, reaching the end-diastolic pressure at the mitral valve's closing; just after the valve opens the ventricle is still relaxing
    const u = wrap(t - mo, T);
    const fillL = (x: number) => Math.max(diastolic(V(x)), LA(x) - Math.max(AV_GRADIENT_DRAWN, p.mitral ?? 0));
    // while the valve is open the ventricle never sits above the atrium (blood flows in, not back): capped at the atrial pressure
    if (u < 0.05) return Math.min(LA(t), landmarks([[0, LA(mo)], [0.05, fillL(mo + 0.05)]], u));
    return Math.min(LA(t), fillL(t));
  };
  // ---- the ECG (lead II), millivolts. Amplitudes drawn: P 0.15, Q −0.1, R 1.1, S −0.25, T 0.3
  const tEnd = qrsOn + p.qt, tPeak = tEnd - 0.07;
  const ECG = (t: number) => { t = wrap(t, T); const pd = Math.min(P_DURATION_DRAWN, p.pr - 0.04); return 0.15 * bump(0, pd, t) - 0.1 * bump(qrsOn, qrsOn + p.qrs * 0.3, t) + 1.1 * bump(qrsOn + p.qrs * 0.15, qrsOn + p.qrs * 0.65, t) - 0.25 * bump(qrsOn + p.qrs * 0.55, qrsOn + p.qrs, t) + 0.3 * (t > tPeak - 0.12 && t < tEnd ? (t < tPeak ? smooth(tPeak - 0.12, tPeak, t) : 1 - smooth(tPeak, tEnd, t)) : 0); };
  const atrial = (t: number) => { const u = wrap(t - atrOn, T); return u < ATRIAL_SYSTOLE * 0.6 ? smooth(0, ATRIAL_SYSTOLE * 0.6, u) : 1 - smooth(ATRIAL_SYSTOLE * 0.6, ATRIAL_SYSTOLE * 1.6, u); };
  // ---- the left atrium's volume, as shares of its largest: it fills while the ventricles contract (reservoir), empties
  // passively as the mitral valve opens, with the ventricle's own passive filling (conduit), then actively (booster)
  const vMax = 1, vPre = 1 - LA_PEF, vMin = vPre * (1 - LA_AEF), passiveAt = (t: number) => vMax - (vMax - vPre) * passive(t);
  const atrEnd = atrOn + ATRIAL_SYSTOLE;
  const la = (t: number) => {
    t = wrap(t, T);
    let v: number;
    if (t >= atrOn && t < atrEnd) v = passiveAt(atrOn) + (vMin - passiveAt(atrOn)) * smooth(atrOn, atrEnd, t);
    else if (t >= atrEnd && t < mo) v = vMin + (vMax - vMin) * smooth(atrEnd, mo, t);
    else v = passiveAt(t);
    return v / vMin;
  };
  const mitralOpen = (t: number) => { t = wrap(t, T); return t >= mo || t < s1 ? 1 : 0; };
  const tricuspidOpen = (t: number) => { t = wrap(t, T); return t >= to || t < s1 ? 1 : 0; };
  const aorticOpen = (t: number) => { t = wrap(t, T); return t >= ao && t < s2 ? 1 : 0; };
  return { T, s1, ao, s2, mo, qrsOn, atrOn, atrOff, V, LV: LVp, Ao, LA, ECG, RV: RVp, PA, RA, raAt, to, atrial, la, mitralOpen, tricuspidOpen, aorticOpen };
}
function paramsRest(): Params {
  const T = 60 / HR_REST;
  return { key: 'rest', hr: HR_REST, edv: EDV_REST, esv: ESV_REST, kick: KICK_REST, sbp: SBP_REST, dbp: DBP_REST, edp: EDP_REST, la: LA_DRAWN, rvs: RV_SYS, rvedp: RV_EDP, pas: PA_SYS, pad: PA_DIA, ra: RA_DRAWN, pr: SA_TO_AV + AV_DELAY + HIS_TO_PURKINJE, avDelay: AV_DELAY, qrs: VENTRICLES_REACHED, qt: qtAt(T), sys: V_SYSTOLE, ivc: IVC_DRAWN, ivr: IVR_DRAWN, tau: TAU_DRAWN, gradient: EJECT_GRADIENT_DRAWN, stenosis: false };
}
function paramsExercise(): Params {
  const T = 60 / HR_EX, rest = paramsRest(), sys = EX_SYSTOLE_SHARE * T;
  // the isovolumetric phases shortened as systole and diastole are (drawn)
  return { ...rest, key: 'exercise', hr: HR_EX, edv: EDV_EX_DRAWN, esv: EDV_EX_DRAWN - SV_EX, kick: KICK_FAST, sbp: SBP_EX_DRAWN, dbp: DBP_EX_DRAWN, pr: PR_EX_DRAWN, avDelay: PR_EX_DRAWN - SA_TO_AV - HIS_TO_PURKINJE, qt: qtAt(T), sys, ivc: IVC_DRAWN * (sys / V_SYSTOLE), ivr: IVR_DRAWN * ((T - sys) / (60 / HR_REST - V_SYSTOLE)), tau: TAU_DRAWN * ((T - sys) / (60 / HR_REST - V_SYSTOLE)) };
}

// ---------------------------------------------------------------- the colours of the impulse and of the valves
type Rgba = [number, number, number, number];
const FRONT: Rgba = [1, 0.93, 0.55, 0.95], PLATEAU: Rgba = [1, 0.5, 0.2, 0.2], OPEN: Rgba = [0.3, 1, 0.45, 0.8], NONE: Rgba = [1, 1, 1, 0];
const mix = (a: Rgba, b: Rgba, u: number): Rgba => [0, 1, 2, 3].map((i) => a[i] + (b[i] - a[i]) * u) as Rgba;
/** a muscle's colour a time `d` after the impulse reaches it: a bright front, then a dimmer plateau while it stays depolarised, fading by `hold` (drawn) */
const muscle = (d: number, hold: number): Rgba => (d < 0 ? NONE : d < 0.008 ? mix(NONE, FRONT, d / 0.008) : d < 0.045 ? mix(FRONT, PLATEAU, (d - 0.008) / 0.037) : d < hold ? PLATEAU : d < hold + 0.06 ? mix(PLATEAU, NONE, (d - hold) / 0.06) : NONE);
/** a conducting structure's colour while it carries the impulse, from `on` to `off` */
const carrier = (t: number, on: number, off: number): Rgba => (t < on || t > off + 0.03 ? NONE : t < on + 0.006 ? mix(NONE, FRONT, (t - on) / 0.006) : t < off ? FRONT : mix(FRONT, NONE, (t - off) / 0.03));

// ---------------------------------------------------------------- building the states
/** the heart drawn with a wet surface while it beats (wetlook.ts) */
const WET = ['heart'];
const N = 128, NG = 360;
const fmt = (v: number, d = 0) => v.toFixed(d);
const AORTA = '#e0626b', LVCOL = '#e0a458', LACOL = '#7fc4ff', VOL = '#9ad17f', ECGCOL = '#c9ced6', FAINT = '#8a9099', ESPVR_COL = '#d98ad6', EDPVR_COL = '#6fd0c0';

function build(ctx: BodyCtx): BodyState[] | null {
  const H = measure(ctx);
  if (!H) return null;
  const lvVol = H.lv.C.volume, measured = H.lv.C.measured, lost = H.lv.lost;
  const meshNote = measured ? ` The scanned left ventricle holds about ${Math.round(lvVol)} mL as measured here (slice by slice, from the apex to the mitral ring, papillary muscles counted as space), against the textbook's ${EDV_REST} mL at the end of filling: the picture ejects the textbook's fraction of its own volume${lost !== null ? ` (measured on the moved meshes at the end of a resting systole: ${Math.round(lost * 100)} %, about ${Math.round(lvVol * lost)} mL)` : ''}; the curves and numbers are the textbook's.` : '';
  const atrNote = H.atrGain !== null && H.laVol !== null ? `; the scanned left atrium holds about ${Math.round(H.laVol)} mL as measured here, and the base's descent alone ${H.atrGain >= 1.005 ? `enlarges it ${Math.round((H.atrGain - 1) * 100)} %: its own field adds the rest` : 'leaves its volume about the same here (the stretch along the axis is made up across it, so that its wall keeps its volume): its own field carries the whole change, where in life the descent of the valve plane in ventricular systole is what draws blood into the atria'}` : '; the base\'s descent could not be measured on the atrium here, so its own field carries the whole change';
  const bloodNote = ' Blood: dots in the heart and the roots of its vessels, bright red oxygen-rich and dark red oxygen-poor, at speeds computed as in "Around the body" (flow over each vessel\'s measured section; in the aorta and the pulmonary trunk only while the valves are open; the venae cavae and pulmonary veins steady, drawn); each dot stands for a stream and is drawn far larger than a red cell, shaded like one.';
  const note = (extra = '', lead = 'Computed, not recorded.') => `${lead} The shapes are the scanned heart's (Visible Human Male, fitted to this body), taken to be at the end of filling: the moment it was fixed in is not known. The left ventricle's volume over the beat is drawn between textbook landmarks (OpenStax, Klabunde); each ventricle's base comes down towards its apex by the measured excursion (MRI, Andre 2012) and every slice of its cavity loses the ejected fraction while its wall keeps its volume, so the wall thickens (only the blood is shrunk, along rays from the middle of each slice; the papillary muscles and chordae, which in life keep their volume, shortening and thickening as they contract, are moved by a finer lattice and given back what the move still takes, so that they keep about nine tenths of it or more); the ventricles also twist, the apex counterclockwise and the base clockwise seen from the apex (tagged MRI, Tavakoli 2014: about ${TWIST.apexEndo}° and ${-TWIST.baseEndo}° at the inner layer, less at the outer), following the same curve as the volume (in life the untwisting runs a little ahead of the filling, from isovolumetric relaxation).${meshNote} The atria fill while the ventricles contract and empty in two steps, passively and then by atrial systole (their cavities are drawn larger and smaller and their walls keep their volume, thinning as they fill; the septum between them is drawn thinner as it is stretched, keeping its volume within about a tenth), so that the left atrium's volume follows the measured fractions (MRI, Maceira 2016: ${Math.round(LA_TEF * 100)} % in all, ${Math.round(LA_PEF * 100)} % passively, ${Math.round(LA_AEF * 100)} % of what is left by its contraction${atrNote}); the right atrium is given the same. In diastole the ventricles are tinted a little darker red, as their coronary vessels fill (the direction is sourced, the tint drawn). The impulse is a colour at the published times (OpenStax), not a simulation; in the ventricles it spreads outwards from the left side of the middle of the septum, where activation begins (Durrer 1970), so the apex and the walls beside the septum go before the base, which is last; the septum is its own mesh and has no colour of its own (every colour slot of the shader is in use), so its own left-to-right crossing is told, not shown; the fading at the T wave follows the order of activation, which is not the order of repolarisation. Each valve is one scanned piece (ring and cusps), so it is drawn green while open, not opened. The right ventricle's own volumes are not modelled. The pericardium (see-through) stays still while the heart beats inside it, as the anchored fibrous sac does, and the heart is held by it: no point is moved below its floor on the diaphragm (the inferior wall slides along the floor instead of pressing into it, and the apex hardly moves), and the move fades to nothing where the sac is fused to the great vessels; the outflow tract and the pulmonary valve are drawn coming down half as far as the tricuspid ring (drawn).${extra}`;
  // blood round the body (states 06, 07) and in the heart (01, 02, 04), from the vessels' centre lines (circulation.ts)
  const C = measureCirculation(ctx), female = ctx.sex === 'f';
  const heartAll = ctx.points('Heart.g', 20000), heartMid = heartAll.length >= 9 ? mean(heartAll) : H.lv.F.o;
  const parts = { sa: 'Sinoatrial (SA) node', av: 'Atrioventricular (AV) node', his: 'Bundle of His (atrioventricular bundle)', lbb: 'Left bundle branch', rbb: 'Right bundle branch', purk: 'Purkinje fibres' };

  // the ESPVR at rest: slope EES_REST through the resting loop's end-systolic corner; where it meets the volume axis (V0) follows
  const b00 = beat(paramsRest()), PES_REST = b00.LV(b00.s2), V0 = ESV_REST - PES_REST / EES_REST;
  /** the EDPVR: the pressure the relaxed ventricle holds at each volume, drawn as an exponential through the resting loop's lowest diastolic pressure at its end-systolic volume and its end-diastolic point (its shape is drawn: ventricular filling runs along it, Klabunde cf024) */
  const edpvrK = Math.log(EDP_REST / LV_MIN_DRAWN) / (EDV_REST - ESV_REST), edpvr = (v: number) => LV_MIN_DRAWN * Math.exp(edpvrK * (v - ESV_REST));
  /** the end-systolic pressure of a beat (at the closing of the aortic valve), and the ESPVR's slope through it from V0 */
  const pesOf = (p: Params) => { const b = beat(p); return b.LV(b.s2); }, eesOf = (p: Params) => pesOf(p) / (p.esv - V0);
  /**
   * One state: a beat (or the phase walk), sampled over t. `warp` gives the time in the beat at each t (identity for a
   * real beat); `compare` draws the resting curves grey behind.
   */
  const state = (key: string, name: string, p: Params, o: { kind: Motion['kind']; phases: (b: Beat) => MotionPhase[]; span: string; scale: string; note: string; warp?: (t: number) => number; shown?: number; uneven?: boolean; marks?: (b: Beat) => { x: number; label: string }[]; compare?: boolean; yMax?: number; vMax?: number;
    /** several beats to the cycle, and in place of the graphs and numbers of one beat, blood round the body (circulation.ts) */
    beats?: number; circuit?: (b: Beat) => CircState | null;
    /** blood in and around the heart (circulation.ts), moving with this beat */
    blood?: boolean;
    /** the right heart and the jugular venous pulse in place of the left heart's graphs and numbers */
    right?: boolean;
    /** on the pressure-volume loop: this state's ESPVR (its slope, mmHg/mL, and its name), the resting one grey behind, and the EDPVR */
    espvr?: { slope: number; name: string }; restEspvr?: boolean; edpvr?: boolean;
    /** more graphs after the Wiggers diagram and the loop (heart sounds) */
    extra?: (b: Beat, x: TraceTrack['x'], xs: (s: number) => number, at: (f: (s: number) => number, n?: number) => Curve) => TraceTrack[]; extraOnly?: boolean }): BodyState | null => {
    const beats = o.beats ?? 1, b = beat(p), T = b.T, warp = o.warp ?? ((t: number) => t * T * beats), at = (f: (s: number) => number, n = N): Curve => sample((t) => f(warp(t)), n);
    const sv = p.edv - p.esv, ef = sv / p.edv, co = (sv * p.hr) / 1000;
    // the field curves: the ventricles' share of a resting systole (each ejects its fraction of its own end-diastolic volume), and the atria's contraction
    const ventShare = (s: number) => (p.edv - b.V(s)) / (p.edv * EF_REST), ventCurve = at(ventShare);
    // the atria: their own field makes up what the base's descent does not, so that the left atrium's volume follows the
    // measured phases (the field draws a point towards the atrium's middle by the curve's share: 1 − the linear scale)
    const gMax = 1 / (1 - LA_TEF), G = clamp(H.atrGain ?? 1, 1, gMax);
    const atriaCurve = at((s) => 1 - Math.cbrt(b.la(s) / (1 + (G - 1) * Math.max(0, ventShare(s)))));
    // how much of t a stretch of the beat takes at a moment (for a delay, which the engine takes in t)
    const tOf = (s: number) => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (warp(m) < s) lo = m; else hi = m; } return (lo + hi) / 2; };
    const span = (s0: number, s1: number) => Math.max(1e-4, tOf(Math.min(T - 1e-6, s1)) - tOf(s0));
    // each patch of ventricle stays depolarised for about one cell's action potential, not the whole QT: the QT runs from the
    // first cell's upstroke to the last cell's repolarisation, so a patch holds the QT less the spread of activation (the QRS)
    // and the 60 ms the repolarisation front takes to cross the wall (drawn). At rest this is about 220 ms; the cardiac cell
    // scene's single action potential is longer (about 250 ms) because repolarisation also spreads, which this does not draw
    const hold = p.qt - p.qrs - 0.06;
    // the muscle a little darker red while the coronary arteries fill (from the aortic valve's closing to the next contraction), where the impulse's colour is not shown
    const blushOf = (s: number) => { s = wrap(s, T); return s >= b.s2 ? smooth(b.s2, b.mo + 0.05, s) : 1 - smooth(b.s1 - 0.02, b.ao + 0.02, s); };
    const blushed = (c: Rgba, s: number): Rgba => (c[3] > 0.01 ? c : [BLUSH_DRAWN[0], BLUSH_DRAWN[1], BLUSH_DRAWN[2], BLUSH_DRAWN[3] * blushOf(s)]);
    const colour = (f: (s: number) => Rgba) => Array.from({ length: N }, (_, k) => f(beats > 1 ? wrap(warp(k / (N - 1)), T) : warp(k / (N - 1))));
    const sa = H.sa, his = H.his, lvF = H.lv.F, apex = lvF.o;
    const atrDelay = span(0, SA_TO_AV / H.avAt);         // (the far end of the atria is reached later than the AV node, in proportion to distance)
    const atrHold = 0.11, ventOn = p.pr, ventDelay = span(ventOn, ventOn + p.qrs);
    const tracks: Track[] = [
      { kind: 'field', box: H.box, dims: H.dims, values: H.vent, ...(H.fine ? { fine: { box: [H.fine.lo, H.fine.hi] as [Vec3, Vec3], dims: H.fine.dims, values: H.fine.vent } } : {}), curve: ventCurve, only: ['heart', 'ligament', 'tendon', 'nerve', 'artery', 'vein'] },
      { kind: 'field', box: H.box, dims: H.dims, values: H.atria, ...(H.sepFine ? { fine: { box: [H.sepFine.lo, H.sepFine.hi] as [Vec3, Vec3], dims: H.sepFine.dims, values: H.sepFine.atria } } : {}), curve: atriaCurve, only: ['heart', 'ligament', 'tendon', 'nerve', 'artery', 'vein'] },
      // the impulse: the SA node fires, the atria take it up from there, the AV node holds it, His, the branches, the
      // Purkinje fibres, then the ventricles: from the left side of the middle of the septum outwards, the base last
      { kind: 'deform', part: parts.sa, mode: 'colour', origin: sa, colors: colour((s) => carrier(s, 0, 0.02)), glow: 0.8 },
      ...(['Right atrium', 'Left atrium'] as const).map((part): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: sa, axis: H.atrAxis, length: H.atrLen, colors: colour((s) => muscle(s, atrHold)), glow: 0.35, delay: atrDelay })),
      { kind: 'deform', part: parts.av, mode: 'colour', origin: H.av, colors: colour((s) => carrier(s, SA_TO_AV, SA_TO_AV + p.avDelay)), glow: 0.8 },
      { kind: 'deform', part: parts.his, mode: 'colour', origin: his, colors: colour((s) => carrier(s, SA_TO_AV + p.avDelay, SA_TO_AV + p.avDelay + 0.012)), glow: 0.8 },
      ...[parts.lbb, parts.rbb].map((part): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: his, axis: unit(sub(apex, his)), length: len(sub(apex, his)), colors: colour((s) => carrier(s, SA_TO_AV + p.avDelay + 0.005, SA_TO_AV + p.avDelay + 0.03)), glow: 0.8, delay: span(SA_TO_AV + p.avDelay, p.pr - 0.005) })),
      { kind: 'deform', part: parts.purk, mode: 'colour', origin: apex, axis: lvF.a, length: lvF.L, colors: colour((s) => carrier(s, p.pr - 0.008, p.pr + 0.02)), glow: 0.8, delay: span(p.pr - 0.008, p.pr + 0.012) },
      ...(['Left ventricle', 'Right ventricle'] as const).map((part): DeformTrack => ({ kind: 'deform', part, mode: 'colour', about: 'point', origin: H.sep, axis: lvF.a, length: H.actLen, colors: colour((s) => blushed(muscle(s - ventOn, hold), s)), glow: 0.3, delay: ventDelay })),
      // the valves: green while open (the pulmonary valve taken to move with the aortic; the tricuspid opens on its own timing)
      ...(['Mitral valve', 'Tricuspid valve'] as const).map((part): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: [0, 0, 0], colors: colour((s) => ((part === 'Mitral valve' ? b.mitralOpen(s) : b.tricuspidOpen(s)) ? OPEN : NONE)), glow: 0.25 })),
      ...(['Aortic valve', 'Pulmonary valve'] as const).map((part): DeformTrack => ({ kind: 'deform', part, mode: 'colour', origin: [0, 0, 0], colors: colour((s) => (b.aorticOpen(s) ? OPEN : NONE)), glow: 0.25 })),
    ];
    // the Wiggers diagram and the loop
    const xMax = o.warp ? 5 : +T.toFixed(2), x = o.warp ? { label: 'Phase, each stretched alike', unit: '', min: 0, max: 5 } : { label: 'Time', unit: 's', min: 0, max: xMax };
    const xs = (s: number) => +(tOf(s) * xMax).toFixed(3);
    const sounds = [{ x: xs(b.s1), label: 'S1' }, { x: xs(b.s2), label: 'S2' }, ...(o.marks ? o.marks(b).map((m) => ({ x: xs(m.x), label: m.label })) : [])];
    const rest = o.compare ? beat(paramsRest()) : null, restAt = (f: (s: number) => number) => sample((t) => f((t * (60 / HR_REST))), NG);
    const yMax = o.yMax ?? 160, vMax = o.vMax ?? 160;
    const pv: TraceTrack = { kind: 'trace', title: 'Pressure-volume loop', x: { label: 'LV volume', unit: 'mL', min: 0, max: vMax }, y: { label: 'LV pressure', unit: 'mmHg', min: 0, max: yMax }, height: 128,
      series: [...(rest ? [{ name: 'At rest', color: FAINT, values: restAt(rest.LV), xs: restAt(rest.V) }] : []), { name: 'LV loop', color: LVCOL, values: at(b.LV, NG), xs: at(b.V, NG) }] };
    // the two relationships the loop lives between: the ESPVR (a line from the volume axis at V0 through the end-systolic corner) and the EDPVR
    const line = (slope: number, name: string, color: string) => { const v1 = Math.min(vMax, V0 + yMax / slope); return { name, color, values: [0, slope * (v1 - V0)], xs: [V0, v1], still: true }; };
    if (o.restEspvr) pv.series.unshift(line(EES_REST, 'ESPVR at rest', FAINT));
    if (o.espvr) pv.series.push(line(o.espvr.slope, o.espvr.name, ESPVR_COL));
    if (o.edpvr) { const vs = Array.from({ length: 41 }, (_, k) => ESV_REST - 20 + (k / 40) * (vMax - ESV_REST + 20)).filter((v) => edpvr(v) <= yMax); pv.series.push({ name: 'EDPVR (filling)', color: EDPVR_COL, values: vs.map(edpvr), xs: vs, still: true }); }
    const traces: TraceTrack[] = [
      { kind: 'trace', title: 'Pressures', x, y: { label: 'pressure', unit: 'mmHg', min: 0, max: yMax }, height: 128, times: sounds,
        series: [{ name: 'Aorta', color: AORTA, values: at(b.Ao, NG) }, { name: 'Left ventricle', color: LVCOL, values: at(b.LV, NG) }, { name: 'Left atrium', color: LACOL, values: at(b.LA, NG) }] },
      { kind: 'trace', title: 'Left ventricle', x, y: { label: 'volume', unit: 'mL', min: 0, max: vMax }, height: 84, marks: [{ y: p.edv, label: 'EDV' }, { y: p.esv, label: 'ESV' }],
        series: [{ name: 'LV volume', color: VOL, values: at(b.V, NG) }] },
      { kind: 'trace', title: 'ECG', x, y: { label: 'lead II', unit: 'mV', min: -0.4, max: 1.2 }, height: 72, times: sounds, series: [{ name: 'ECG', color: ECGCOL, values: at(b.ECG, NG) }] },
      pv,
      ...(o.extra ? o.extra(b, x, xs, at) : []),
    ];
    if (o.extraOnly) { traces.splice(1, 1); traces.splice(2, 1); }   // (the pressures, the ECG, then the sounds and what goes with them)
    const items: Readout[] = [
      { label: 'LV volume', unit: 'mL', values: at(b.V) }, { label: 'LV pressure', unit: 'mmHg', values: at(b.LV) }, { label: 'Aortic pressure', unit: 'mmHg', values: at(b.Ao) },
      { label: 'Heart rate', unit: '/min', text: String(p.hr) }, { label: 'Stroke volume', unit: 'mL', text: fmt(sv) }, { label: 'Ejection fraction', unit: '%', text: fmt(ef * 100) },
      { label: 'EDV', unit: 'mL', text: fmt(p.edv) }, { label: 'ESV', unit: 'mL', text: fmt(p.esv) }, { label: 'Cardiac output', unit: 'L/min', text: fmt(co, 1) },
      { label: 'Blood pressure', unit: 'mmHg', text: `${p.sbp}/${p.dbp}` }, { label: 'Systole', unit: 'ms', text: fmt(p.sys * 1000) }, { label: 'Diastole', unit: 'ms', text: fmt((T - p.sys) * 1000) },
    ];
    if (o.circuit) {
      const c = o.circuit(b);
      if (!c) return null;
      tracks.push(...c.tracks);
      return { key, name, motion: { wet: WET, kind: o.kind, seconds: c.seconds, shown: c.seconds, loop: true, span: o.span, note: `${c.note} The heart: ${o.note}`, scale: c.scale, phases: c.phases, tracks } };
    }
    if (o.right) {
      // the right heart: its pressures, the central venous pressure with its waves named where they peak, the ECG, and the two ventricles side by side
      const mean = (f: (s: number) => number) => { let a = 0; const n = 400; for (let k = 0; k < n; k++) a += f(((k + 0.5) / n) * T); return a / n; };
      const raMean = mean(b.RA), paMean = mean(b.PA), laMean = mean(b.LA), pvr = (paMean - laMean) / co;
      const waves = [{ x: xs(b.raAt.a), label: 'a' }, { x: xs(b.raAt.c), label: 'c' }, { x: xs(b.raAt.x), label: 'x' }, { x: xs(b.raAt.v), label: 'v' }, { x: xs(b.raAt.y), label: 'y' }];
      traces.length = 0;
      traces.push(
        { kind: 'trace', title: 'Right heart pressures', x, y: { label: 'pressure', unit: 'mmHg', min: 0, max: 30 }, height: 120, times: sounds,
          series: [{ name: 'Pulmonary artery', color: '#b58cff', values: at(b.PA, NG) }, { name: 'Right ventricle', color: LVCOL, values: at(b.RV, NG) }, { name: 'Right atrium', color: LACOL, values: at(b.RA, NG) }] },
        { kind: 'trace', title: 'Central venous pressure (jugular venous pulse)', x, y: { label: 'pressure', unit: 'mmHg', min: 0, max: 8 }, height: 96, times: waves, marks: [{ y: +raMean.toFixed(1), label: 'mean' }],
          series: [{ name: 'Right atrium = CVP', color: LACOL, values: at(b.RA, NG) }] },
        { kind: 'trace', title: 'ECG', x, y: { label: 'lead II', unit: 'mV', min: -0.4, max: 1.2 }, height: 72, times: sounds, series: [{ name: 'ECG', color: ECGCOL, values: at(b.ECG, NG) }] },
        { kind: 'trace', title: 'Left and right ventricle', x, y: { label: 'pressure', unit: 'mmHg', min: 0, max: yMax }, height: 96, times: sounds,
          series: [{ name: 'Left ventricle', color: FAINT, values: at(b.LV, NG) }, { name: 'Right ventricle', color: LVCOL, values: at(b.RV, NG) }] },
      );
      items.length = 0;
      items.push(
        { label: 'RA (CVP) now', unit: 'mmHg', values: at(b.RA) }, { label: 'RV now', unit: 'mmHg', values: at(b.RV) }, { label: 'PA now', unit: 'mmHg', values: at(b.PA) },
        { label: 'RA mean', unit: 'mmHg', text: fmt(raMean, 1) }, { label: 'RV', unit: 'mmHg', text: `${p.rvs}/${p.rvedp}` }, { label: 'PA', unit: 'mmHg', text: `${p.pas}/${p.pad}` },
        { label: 'PA mean', unit: 'mmHg', text: fmt(paMean, 0) }, { label: 'LA mean', unit: 'mmHg', text: fmt(laMean, 0) }, { label: 'Cardiac output', unit: 'L/min', text: fmt(co, 2) },
        { label: 'PVR', unit: 'mmHg per L/min', text: fmt(pvr, 1) }, { label: 'Heart rate', unit: '/min', text: String(p.hr) }, { label: 'Stroke volume', unit: 'mL', text: fmt(sv) },
      );
      tracks.push(...traces, { kind: 'readout', items, note: `The right heart's pressures are Merck's table of normal values (right ventricle ${p.rvs}/${p.rvedp}, pulmonary artery ${p.pas}/${p.pad} with a mean of ${PA_MEAN_TABLE}, right atrium a mean of ${RAP_REST_MMHG}); the shapes between them, and the heights of the a, c and v waves, are drawn; the means (RA, PA, LA: Merck's are 3, 15 and 8) and the pulmonary vascular resistance, PVR = (PA mean − LA mean) ÷ cardiac output, are computed from the curves; each side ejects the same stroke volume. The central venous pressure is the right atrium's: no valve lies between the atrium and the great veins of the neck.` });
      const motion: Motion = { wet: WET, kind: o.kind, seconds: T, shown: o.shown ?? +(T * 10).toFixed(2), loop: true, span: o.span, note: o.note, scale: o.scale, phases: o.phases(b), tracks };
      return { key, name, motion };
    }
    let withBlood = false;
    if (o.blood && C) { const bt = heartBloodTrack(C, b, { hr: p.hr, sv: p.edv - p.esv, edv: p.edv, beats: 1, exercise: p.hr > HR_REST, female: ctx.sex === 'f' }, heartMid); if (bt) { tracks.push(bt); withBlood = true; } }
    tracks.push(...traces, { kind: 'readout', items, note: 'Volume and pressures follow the curves. Heart rate, volumes and blood pressure are the sources\' values (drawn in part in exercise: EDV and blood pressure; a drawn example in the two conditions); stroke volume, ejection fraction and cardiac output are worked out from them. Systole is S1 to S2.' });
    const motion: Motion = { wet: WET, kind: o.kind, seconds: T, shown: o.shown ?? +(T * 10).toFixed(2), loop: true, span: o.span, note: o.note + (withBlood ? bloodNote : ''), scale: o.scale, uneven: o.uneven, phases: o.phases(b), tracks };
    return { key, name, motion };
  };

  // the phases of a real beat, where each begins in it
  /** where the tricuspid valve opens against the mitral on this beat, in words: the right ventricle relaxes on the same τ from a far lower pressure, so it usually meets its atrium sooner. The order is the model's: the sources opened describe the two AV valves opening together */
  const triVsMitral = (b: Beat) => { const d = Math.round((b.mo - b.to) * 1000); return `On the right the tricuspid valve opens where the right ventricle, relaxing on the same τ from its far lower pressure, meets the right atrium: ${Math.abs(d) < TRI_SAME_MS_DRAWN ? 'at about the same time as the mitral here' : d > 0 ? `${d} ms before the mitral on this model's beat` : `${-d} ms after the mitral on this model's beat`} (the order is worked out, not measured, and the pulmonary valve is drawn shutting with the aortic: in life P2 comes later, more so breathing in (see "S2 splitting"), which shortens this lead and can reverse it; the textbooks opened treat the two valves as opening at about the same time).`; };
  const beatPhases = (b: Beat, p: Params, extra: Partial<Record<'atria' | 'avnode' | 'qrs' | 'ivc' | 'eject' | 'ivr' | 'rapid' | 'slow', string>> = {}): MotionPhase[] => {
    const u = (s: number) => s / b.T, add = (k: keyof typeof extra) => (extra[k] ? ` ${extra[k]}` : '');
    return [
      { at: 0, name: 'SA node fires: P wave', text: `The pacemaker cells of the SA node, in the wall of the right atrium, reach threshold on their own and fire. The impulse spreads through both atria (about ${Math.round(SA_TO_AV * 1000)} ms to reach the AV node): the P wave of the ECG is atrial depolarisation.${add('atria')}`, look: ['Heart.g'], from: VIEW_DRAWN },
      { at: u(SA_TO_AV), name: 'AV node delay; atrial systole', text: `The impulse is held in the AV node (about ${Math.round(p.avDelay * 1000)} ms here), the only electrical path from atria to ventricles, so the atria contract while the ventricles are still relaxed. Atrial systole tops up the ventricles: about ${Math.round(p.kick * 100)} % of their filling (the "atrial kick"); the a wave in the atrial pressure. Mitral and tricuspid valves are open (green).${add('avnode')}` },
      { at: u(SA_TO_AV + p.avDelay), name: 'His–Purkinje: QRS', text: `The bundle of His carries the impulse through the fibrous skeleton into the septum, the bundle branches run down it to the apex, and the Purkinje fibres spread it under the endocardium (about ${Math.round(HIS_TO_PURKINJE * 1000)} ms). The ventricular muscle is reached in about ${Math.round(p.qrs * 1000)} ms: the QRS complex. The septum is excited first, from its left side to its right (the small q wave), then the apex and the free walls from the inner layer outwards, and the base last. The PR interval (${Math.round(p.pr * 1000)} ms) is mostly the AV node's delay.${add('qrs')}` },
      { at: u(b.s1), name: 'Isovolumetric contraction', text: `Ventricular pressure rises above atrial pressure and the AV valves close: the first heart sound, S1 ("lub"). The aortic valve is still shut because ventricular pressure is below aortic, so all four valves are closed and the volume cannot change while pressure climbs fast. The papillary muscles pull the chordae tight so the cusps do not turn back into the atria; they bulge back only a little (the c wave).${add('ivc')}` },
      { at: u(b.ao), name: 'Ejection', text: `Left ventricular pressure passes aortic diastolic pressure (${p.dbp} mmHg), and right ventricular pressure passes pulmonary arterial diastolic pressure (about ${PA_DIA} mmHg; systolic about ${PA_SYS}: see "Right heart and JVP"): the semilunar valves open. Blood is ejected fast at first, then more slowly as the T wave (repolarisation) begins; aortic pressure peaks at the systolic ${p.sbp} mmHg. The base of the heart comes down towards the apex and the walls thicken. Meanwhile the atria fill (x descent, then rising to the v wave).${add('eject')}` },
      { at: u(b.s2), name: 'Isovolumetric relaxation', text: `The ventricles relax, their pressure falls below aortic and the aortic and pulmonary valves snap shut: the second heart sound, S2 ("dub"), and the notch in the aortic trace (incisura). All valves are closed again, until each ventricle falls below its atrium (${Math.abs(Math.round((b.mo - b.to) * 1000)) < TRI_SAME_MS_DRAWN ? 'here the two AV valves open at about the same time' : b.mo > b.to ? 'here the tricuspid, on the right, opens first' : 'here the mitral opens first'}: see Rapid filling); ${p.esv} mL stays in the left ventricle (end-systolic volume). Its pressure falls away as an exponential (time constant τ ${Math.round(p.tau * 1000)} ms here; above about 48 ms relaxation is called impaired) until it drops below the atrium's: here after ${Math.round((b.mo - b.s2) * 1000)} ms. The higher the atrial pressure, the sooner it is met.${add('ivr')}` },
      { at: u(b.mo), name: 'Rapid filling', text: `Ventricular pressure falls below atrial pressure, the AV valves open and blood that collected in the atria during systole rushes in (y descent). Most filling is passive. ${triVsMitral(b)}${add('rapid')}` },
      { at: u(b.mo + Math.min(0.12, (b.T - b.mo) * 0.55)), name: 'Slow filling (diastasis)', text: `As the ventricle fills it becomes stiffer and inflow slows. Aortic pressure runs down towards its diastolic value as blood leaves the arteries for the tissues; the coronary arteries fill mostly now, in diastole.${add('slow')}` },
    ];
  };
  const restScale = 'Between the published landmarks the curves are drawn; the main heights (volumes, 120/80, end-diastolic pressure) are the sources\' values; the atrial waves, the notch and the lowest ventricular pressure are drawn, the shapes between them are not. Isovolumetric contraction is given a drawn 50 ms; isovolumetric relaxation is worked out: the ventricle\'s pressure falls as one exponential (a drawn time constant of 37 ms, inside the normal range) until it meets the atrium\'s, which takes about 80 ms at rest.';

  // ---- 01 at rest
  const pr = paramsRest();
  const rest = state('rest', 'At rest', pr, { blood: true, kind: 'computed', espvr: { slope: EES_REST, name: 'ESPVR (contractility)' }, edpvr: true, span: `One heartbeat at ${HR_REST} a minute`, scale: restScale, note: note(), phases: (b) => beatPhases(b, pr) });

  // ---- 02 exercise
  const pe = paramsExercise();
  const exercise = state('exercise', 'Exercise', pe, { blood: true, kind: 'computed', span: `One heartbeat at ${HR_EX} a minute`, compare: true, yMax: 200, vMax: 180, restEspvr: true, espvr: { slope: eesOf(pe), name: 'ESPVR here: contractility up' },
    scale: `Rate and stroke volume are OpenStax's; how systole and diastole share the beat was measured at 128 a minute (Bombardini 2008) and is taken at 150. End-diastolic volume ${EDV_EX_DRAWN} mL, blood pressure ${SBP_EX_DRAWN}/${DBP_EX_DRAWN}, a PR of ${Math.round(PR_EX_DRAWN * 1000)} ms and the shorter isovolumetric phases are drawn.`,
    note: note(' In exercise the field is moved further than at rest, in proportion to the larger fraction ejected.'),
    phases: (b) => beatPhases(b, pe, {
      atria: `Sympathetic nerves and adrenaline raise the SA node's rate of firing (${HR_EX} a minute here, against ${HR_REST}).`,
      avnode: `Sympathetic drive also speeds the AV node, so the PR interval shortens. With so little time to fill passively, the atrial kick matters more: up to about ${Math.round(KICK_FAST * 100)} % of filling.`,
      eject: `Contractility is up (a positive inotropic effect): the ventricle empties further, to ${pe.esv} mL, and stroke volume rises to ${SV_EX} mL. Cardiac output = heart rate × stroke volume = ${HR_EX} × ${SV_EX} mL ≈ ${fmt((HR_EX * SV_EX) / 1000, 1)} L/min, against ${fmt((HR_REST * (EDV_REST - ESV_REST)) / 1000, 2)} at rest. Systolic pressure rises; diastolic changes little.`,
      slow: `At ${HR_EX} a minute the beat is ${Math.round(6e4 / HR_EX)} ms. Systole has shortened from ${Math.round(V_SYSTOLE * 1000)} to ${Math.round(pe.sys * 1000)} ms, but diastole from ${Math.round((60 / HR_REST - V_SYSTOLE) * 1000)} to ${Math.round((60 / HR_EX - pe.sys) * 1000)} ms: a fast heart rate eats into diastole, which is when the ventricles fill and the coronary arteries are perfused.`,
    }) });

  // ---- 03 aortic stenosis
  const pas: Params = { ...pr, key: 'stenosis', sbp: AS_DRAWN.sbp, dbp: AS_DRAWN.dbp, edp: AS_DRAWN.edp, la: AS_DRAWN.la, gradient: AS_DRAWN.gradient, stenosis: true };
  const stenosis = state('stenosis', 'Aortic stenosis', pas, { kind: 'schematic', span: `One heartbeat at ${HR_REST} a minute, severe aortic stenosis`, compare: true, yMax: 220, vMax: 180,
    marks: (b) => [{ x: b.ao + (b.s2 - b.ao) * 0.55, label: 'murmur' }, { x: b.atrOn + 0.05, label: 'S4' }],
    scale: `An example, not a patient: the thresholds of severe stenosis are StatPearls'; the gradient (mean about ${AS_DRAWN.gradient} mmHg), pressures and the timing of the beat (kept as at rest) are drawn.`,
    note: note(' The scanned heart is not thickened: concentric hypertrophy is described, not drawn.', 'Schematic: an example of severe aortic stenosis, its curves drawn to StatPearls\' thresholds, not recorded from a patient.'),
    phases: (b) => beatPhases(b, pas, {
      atria: `Here the aortic valve is narrowed (severe: a valve area of 1 cm² or less).`,
      avnode: `The thickened, stiff ventricle fills poorly, so the atrium must push harder: a large a wave, and sometimes a fourth heart sound (S4) as blood strikes the stiff wall.`,
      eject: `To push blood through the narrow valve the ventricle must make far more pressure than the aorta receives: the gap between the two traces is the gradient (severe: a mean of 40 mmHg or more). Turbulent flow makes a crescendo-decrescendo systolic ejection murmur. The aortic pulse rises slowly and is small (pulsus parvus et tardus). Over years the wall thickens (concentric hypertrophy), which raises its need for oxygen.`,
      ivr: `S2 is soft, because the stiff aortic cusps barely move as they close. τ is kept at the resting value here: in life the thickened ventricle relaxes more slowly (τ often above 48 ms), which lengthens this phase, while the raised atrial pressure shortens it.`,
    }) });

  // ---- 04 heart failure with reduced ejection fraction
  const phf: Params = { ...pr, key: 'failure', edv: HF_DRAWN.edv, esv: HF_DRAWN.esv, sbp: HF_DRAWN.sbp, dbp: HF_DRAWN.dbp, edp: HF_DRAWN.edp, la: HF_DRAWN.la };
  const efHF = (HF_DRAWN.edv - HF_DRAWN.esv) / HF_DRAWN.edv;
  const failure = state('failure', 'Heart failure (low EF)', phf, { blood: true, kind: 'schematic', span: `One heartbeat at ${HR_REST} a minute, heart failure with reduced ejection fraction`, compare: true, yMax: 160, vMax: 240, restEspvr: true, espvr: { slope: eesOf(phf), name: 'ESPVR here: contractility down' },
    marks: (b) => [{ x: b.mo + 0.06, label: 'S3' }],
    scale: `An example, not a patient: the definition (ejection fraction 40 % or less) is StatPearls'; the volumes, pressures and the timing (kept as at rest) are drawn.`,
    note: note(` Here the picture moves ${Math.round((efHF / EF_REST) * 100)} % as far as at rest, for an ejection fraction of ${Math.round(efHF * 100)} %; the dilation of a failing ventricle is in the numbers and the loop, not in the scanned heart.`, 'Schematic: an example of heart failure with reduced ejection fraction, its curves drawn to StatPearls\' definition, not recorded from a patient.'),
    phases: (b) => beatPhases(b, phf, {
      atria: `Here the left ventricle is weak and dilated, as after a myocardial infarction or in a dilated cardiomyopathy (heart failure with reduced ejection fraction).`,
      avnode: `The ventricle is already overfull: end-diastolic volume ${HF_DRAWN.edv} mL and end-diastolic pressure ${HF_DRAWN.edp} mmHg. That pressure backs up into the left atrium and the lungs (pulmonary congestion, shortness of breath).`,
      eject: `Contractility is low, so the ventricle ejects only ${HF_DRAWN.edv - HF_DRAWN.esv} mL of ${HF_DRAWN.edv}: an ejection fraction of ${Math.round(efHF * 100)} % (40 % or less defines HFrEF). The pressure-volume loop sits far to the right and is narrow. Stroke volume is kept up in part by the larger filling (Frank-Starling, on a flatter curve than normal) and by sympathetic drive.`,
      ivr: `τ is kept at the resting value here: in life a failing ventricle relaxes slowly (τ well above 48 ms), but the high left atrial pressure meets it early, so this phase is short (a restrictive filling pattern).`,
      rapid: `Blood rushing into a dilated ventricle can be heard as a third heart sound (S3), often abnormal in an adult.`,
    }) });

  // ---- preload and afterload, each changed alone (Klabunde's independent effects), on the resting heart
  const lift = (L: typeof LA_DRAWN, by: number) => ({ base: L.base + by, a: L.a + by, c: L.c + by, x: L.x + by, v: L.v + by, y: L.y + by });
  const edpPre = +edpvr(EDV_PRE_DRAWN).toFixed(1);
  const ppre: Params = { ...pr, key: 'preload', edv: EDV_PRE_DRAWN, edp: edpPre, la: lift(LA_DRAWN, edpPre - EDP_REST) };
  const pa0: Params = { ...pr, key: 'afterload', sbp: SBP_AFTER_DRAWN, dbp: DBP_AFTER_DRAWN }, pesAfter = pesOf(pa0), paft: Params = { ...pa0, esv: V0 + pesAfter / EES_REST };
  const sv = (p: Params) => p.edv - p.esv, ef = (p: Params) => Math.round((sv(p) / p.edv) * 100);
  const lines = `The loop lives between two lines. The ESPVR (dashed, pink) is the most pressure the ventricle can hold at each volume at the end of systole at this contractility: a straight line whose slope, the end-systolic elastance (${EES_REST} mmHg/mL here, measured by cardiac MRI in healthy adults), rises with inotropy; it meets the volume axis at about ${Math.round(V0)} mL here. The EDPVR (dashed, green) is the pressure of the relaxed ventricle at each volume: filling runs along it, and its steepness is the ventricle's stiffness (the reciprocal of its compliance).`;
  const preload = state('preload', 'Raised preload', ppre, { kind: 'schematic', span: `One heartbeat at ${HR_REST} a minute, more filling`, compare: true, yMax: 160, vMax: 180, espvr: { slope: EES_REST, name: 'ESPVR (contractility)' }, edpvr: true,
    scale: `An example of one change alone, not a patient: the end-diastolic volume is drawn ${EDV_PRE_DRAWN - EDV_REST} mL above rest (Klabunde's example); its end-diastolic pressure (${edpPre} mmHg) is read off the EDPVR; the end-systolic volume, aortic pressure, rate and contractility are kept as at rest, as in the experiment that separates the three.`,
    note: note(' The heart is moved as far as this larger stroke volume asks of the scanned shape; the larger filling itself is in the numbers and the loop.', 'Schematic: the resting beat with only its filling raised, drawn to the published independent effect of preload, not recorded.'),
    phases: (b) => beatPhases(b, ppre, {
      atria: `Here more blood returns to the heart (a larger blood volume, lying down with the legs raised, or the muscle pump in exercise): the ventricles fill further, to ${EDV_PRE_DRAWN} mL against ${EDV_REST}. That is a raised preload: the stretch of the muscle before it contracts, read at the bedside as end-diastolic volume or pressure. Filling climbs further up the EDPVR, so the end-diastolic pressure rises too, to about ${edpPre} mmHg.`,
      eject: `The Frank–Starling mechanism: the more stretched sarcomeres sit nearer the length at which actin and myosin overlap best and their myofilaments grow more sensitive to calcium, so they contract harder. With aortic pressure and contractility held, the ventricle ejects down to the same end-systolic volume (${ESV_REST} mL) and its corner still sits on the same ESPVR; so the whole extra filling is ejected. Stroke volume ${sv(ppre)} mL against ${sv(pr)}; ejection fraction ${ef(ppre)} % against ${ef(pr)}. The loop is wider to the right. ${lines}`,
      slow: 'In the body the change does not stay alone: a larger stroke volume raises the aortic pressure (afterload) a little, and the reflexes then change rate and contractility.',
    }) });
  const afterload = state('afterload', 'Raised afterload', paft, { kind: 'schematic', span: `One heartbeat at ${HR_REST} a minute, higher aortic pressure`, compare: true, yMax: 200, vMax: 160, espvr: { slope: EES_REST, name: 'ESPVR (contractility)' }, edpvr: true,
    scale: `An example of one change alone, not a patient: aortic pressure is drawn at ${SBP_AFTER_DRAWN}/${DBP_AFTER_DRAWN}; the end-systolic volume is worked out where the ESPVR reaches the new end-systolic pressure; the end-diastolic volume, rate and contractility are kept as at rest.`,
    note: note(' Here the picture moves less than at rest, for the smaller stroke volume.', 'Schematic: the resting beat with only its aortic pressure raised, drawn to the published independent effect of afterload, not recorded.'),
    phases: (b) => beatPhases(b, paft, {
      atria: `Here the aorta holds a higher pressure, ${SBP_AFTER_DRAWN}/${DBP_AFTER_DRAWN} mmHg (as in hypertension, or after a drug that constricts the arterioles): a raised afterload, the load the ventricle must push against. The filling is as at rest.`,
      ivc: `Isovolumetric contraction lasts longer in life, because the ventricle must build up to a higher aortic diastolic pressure (${DBP_AFTER_DRAWN} mmHg) before the aortic valve opens (the timing is kept as at rest here).`,
      eject: `Against a higher pressure the muscle shortens more slowly (the force–velocity relation), and ejection stops sooner: the end-systolic corner slides up the same ESPVR to a higher pressure (${Math.round(pesAfter)} mmHg) and a larger end-systolic volume (${Math.round(paft.esv)} mL against ${ESV_REST}). Stroke volume falls to ${Math.round(sv(paft))} mL and the ejection fraction to ${ef(paft)} %: the loop is taller and narrower. ${lines}`,
      slow: `In the body the blood left behind adds to the next filling, so the preload rises secondarily (Klabunde). The wall stress the muscle works against also grows with the ventricle's radius and falls with its wall thickness (Laplace): concentric hypertrophy in long-standing hypertension or aortic stenosis is the wall thickening to bring that stress back down.`,
    }) });

  // ---- heart sounds: the splitting of S2, and the murmurs, drawn against the resting beat
  const NS = 1400, ROW = 2;
  /** a drawn phonocardiogram: one row per case, each on its own baseline (labelled), the beat's S1 and S2 marked */
  const phono = (b: Beat, x: TraceTrack['x'], xs: (s: number) => number, at: (f: (s: number) => number, n?: number) => Curve, title: string, rows: { label: string; f: (s: number) => number }[]): TraceTrack => {
    const n = rows.length, base = (i: number) => ROW * (n - 1 - i);
    return { kind: 'trace', title, x, y: { label: 'sound, drawn', unit: '', min: -1, max: ROW * n - 1 }, height: 24 * n + 22, times: [{ x: xs(b.s1), label: 'S1' }, { x: xs(b.s2), label: 'S2' }],
      marks: rows.map((r, i) => ({ y: base(i), label: r.label })), series: rows.map((r, i) => ({ name: 'Drawn sound', color: ECGCOL, values: at((s) => base(i) + r.f(wrap(s, b.T)), NS) })) };
  };
  const s1 = (b: Beat, t: number, amp = 0.7) => burst(t, b.s1 + 0.01, 0.06, amp), s2 = (b: Beat, t: number, a2: number, p2: number, aAmp = 0.8, pAmp = 0.5) => burst(t, b.s2 + a2 / 1000, 0.03, aAmp) + burst(t, b.s2 + p2 / 1000, 0.03, pAmp);
  const soundNote = 'Drawn, not recorded: each sound is a short burst and each murmur a band of noise under its envelope, placed where it falls in this model\'s resting beat; the cycles are drawn at about the pitch of real heart sounds (some 30 to 250 hertz: lowest for the rumble of mitral stenosis, highest for aortic regurgitation), played ten times slower with the beat, and the loudness of each is drawn. What is sourced is the timing and the shape (Merck Manual, Cardiac Auscultation; StatPearls chapters on heart sounds, mitral and aortic valve disease).';
  const sounds = state('sounds', 'S2 splitting', pr, { kind: 'schematic', span: `One heartbeat at ${HR_REST} a minute, the second heart sound`, extraOnly: true,
    extra: (b, x, xs, at) => [phono(b, x, xs, at, 'Second heart sound, breathing out and in', SPLIT_DRAWN.flatMap((c) => [
      { label: `${c.name.split(' (')[0]}, out`, f: (t: number) => s1(b, t) + s2(b, t, c.out[0], c.out[1]) },
      { label: 'in', f: (t: number) => s1(b, t) + s2(b, t, c.in[0], c.in[1]) },
    ]))],
    scale: `Played ten times slower than life. The A2–P2 intervals are drawn: ${SPLIT_DRAWN.map((c) => `${c.name.toLowerCase()} ${Math.abs(c.out[1] - c.out[0])} ms out, ${Math.abs(c.in[1] - c.in[0])} ms in`).join('; ')}.`,
    note: note(` ${soundNote}`, 'Schematic: drawn heart sounds on the computed resting beat.'),
    phases: (b) => { const u = (x: number) => wrap(x, b.T) / b.T; return [
      { at: 0, name: 'Two valves, two sounds', text: 'S1 is the closing of the mitral and tricuspid valves, S2 the closing of the aortic (A2) and pulmonary (P2) valves. The aortic valve shuts a little before the pulmonary one, and A2 is the louder, because the aorta holds the higher pressure. The rows of the graph are drawn: one heart sound per row, breathing out and then breathing in.', look: ['Heart.g'], from: VIEW_DRAWN },
      { at: u(b.s2 - 0.06), name: 'Normal: split on breathing in', text: 'Breathing in lowers the pressure in the chest, draws more blood into the right ventricle and delays the closing of the pulmonary valve: P2 moves away from A2 and S2 is heard as two sounds, typically only on inspiration. Breathing out, the two fuse into one. This is physiological splitting.' },
      { at: u(b.s2), name: 'Wide: right bundle branch block', text: 'Anything that delays the right ventricle (complete right bundle branch block, pulmonary stenosis) puts P2 late on every beat: S2 is split even breathing out, and wider still breathing in. It still varies with breathing.' },
      { at: u(b.s2 + 0.05), name: 'Fixed: atrial septal defect', text: 'With a secundum atrial septal defect blood crosses from the left atrium to the right, and the right ventricle carries a large volume whatever the breath (the two atria share the swing of pressure through the hole): P2 is late and the split is wide and does not change with breathing. A ventricular septal defect does not do this.' },
      { at: u(b.s2 + 0.12), name: 'Paradoxical: left bundle branch block', text: 'Anything that delays the left ventricle (left bundle branch block, severe aortic stenosis) puts A2 after P2. Breathing out the two are heard apart (P2 then A2); breathing in, the normal delay of P2 brings it onto A2 and S2 becomes single: the split goes the wrong way with breathing.' },
    ]; } });
  const la = (p: Partial<Params>) => beat({ ...pr, ...p });
  const laMR = la({ la: { ...LA_DRAWN, x: 10, v: MR_V_DRAWN, y: 8 } }), aoAR = la({ sbp: AR_DRAWN.sbp, dbp: AR_DRAWN.dbp });
  /** the mitral-stenosis beat: the atrium lifted, the ventricle held below it in filling (MS_LIFT_DRAWN, MS_GRADIENT_DRAWN) */
  const msBeat = la({ la: lift(LA_DRAWN, MS_LIFT_DRAWN), mitral: MS_GRADIENT_DRAWN });
  /** the opening snap: the first moment after A2 at which the left ventricle has fallen to the left atrium on that beat's curves (the stenosed valve opens), searched in 0.5 ms steps */
  const snapAt = (b: Beat) => { for (let t = b.s2; t < b.s2 + 0.3; t += 0.0005) if (b.LV(t) <= b.LA(t)) return t; return b.mo; };
  const msSnap = snapAt(msBeat), osMs = Math.round((msSnap - msBeat.s2) * 1000);
  /** the drawn sound of each murmur over one beat (seconds into the beat): normal first, then the four lesions; the snap and the rumble's start at the mitral-stenosis beat's crossover, as many ms after A2 as there */
  const murmurRows = (b: Beat): { label: string; f: (t: number) => number }[] => {
    const ej = (t: number) => (t > b.ao && t < b.s2 ? Math.sin(Math.PI * (t - b.ao) / (b.s2 - b.ao)) ** 1.5 : 0);
    const holo = (t: number) => (t > b.s1 && t < b.s2 ? smooth(b.s1, b.s1 + 0.015, t) * (1 - smooth(b.s2 - 0.01, b.s2 + 0.005, t)) : 0);
    const dia = (t: number) => (t > b.s2 ? Math.max(0, 1 - (t - b.s2) / (0.75 * (b.T - b.s2))) ** 1.5 : 0);
    const os = b.s2 + (msSnap - msBeat.s2), rumble = (t: number) => (t > os ? 0.8 * smooth(os, os + 0.015, t) * Math.exp(-(t - os) / 0.12) : 0) + (t > b.atrOn && t < b.s1 ? smooth(b.atrOn, b.s1, t) : 0);
    return [
      { label: 'Normal', f: (t) => s1(b, t) + s2(b, t, 0, 10) },
      { label: 'Aortic stenosis', f: (t) => s1(b, t) + hiss(t, 0.55 * ej(t)) + s2(b, t, 0, 10, 0.25, 0.4) + burst(t, b.atrOn + 0.06, 0.05, 0.3) },
      { label: 'Mitral regurgitation', f: (t) => s1(b, t, 0.5) + hiss(t, 0.45 * holo(t), 1.3) + s2(b, t, 0, 10) },
      { label: 'Aortic regurgitation', f: (t) => s1(b, t, 0.5) + s2(b, t, 0, 10) + hiss(t, 0.45 * dia(t), 1.7) },
      { label: 'Mitral stenosis', f: (t) => s1(b, t, 1) + s2(b, t, 0, 10) + burst(t, os, 0.02, 0.6) + hiss(t, 0.35 * rumble(t), 0.45) },
    ];
  };
  const murmurs = state('murmurs', 'Murmurs', pr, { kind: 'schematic', span: `One heartbeat at ${HR_REST} a minute, the main murmurs`, extraOnly: true,
    extra: (b, x, xs, at) => {
      return [
        phono(b, x, xs, at, 'Murmurs, where they fall in the beat', murmurRows(b)),
        { kind: 'trace', title: 'Left atrium and aorta in two of them (drawn)', x, y: { label: 'pressure', unit: 'mmHg', min: 0, max: 160 }, height: 110, times: [{ x: xs(b.s1), label: 'S1' }, { x: xs(b.s2), label: 'S2' }],
          series: [{ name: 'Aorta', color: AORTA, values: at(b.Ao, NG) }, { name: 'Aorta, aortic regurgitation', color: '#f2a0a6', values: at(aoAR.Ao, NG) }, { name: 'Left atrium', color: LACOL, values: at(b.LA, NG) }, { name: 'Left atrium, mitral regurgitation', color: '#b9e0ff', values: at(laMR.LA, NG) }] },
      ];
    },
    scale: `Played ten times slower than life. Each murmur is drawn on the resting beat's timing; the loudness of each and the pressures of the two lesions (a v wave of ${MR_V_DRAWN} mmHg, an aortic pressure of ${AR_DRAWN.sbp}/${AR_DRAWN.dbp}) are drawn. The opening snap, ${osMs} ms after A2, is placed where the left ventricle falls below the left atrium on the mitral-stenosis beat of the "Five beats" tour.`,
    note: note(` ${soundNote} In this state the heart itself beats as at rest: the lesions are in the sounds and the graphs only.`, 'Schematic: drawn murmurs and pressures on the computed resting beat.'),
    phases: (b) => { const u = (x: number) => wrap(x, b.T) / b.T; return [
      { at: 0, name: 'Murmurs are turbulence', text: 'A murmur is the sound of blood flowing fast and turbulently: through a narrowed valve forwards, or backwards through one that does not close. When it falls in the beat (systole, between S1 and S2, or diastole, after S2) and its shape name the lesion. Systolic murmurs can be innocent; diastolic murmurs are always abnormal.', look: ['Heart.g'], from: VIEW_DRAWN },
      { at: u(b.s1 + 0.01), name: 'Holosystolic: mitral regurgitation', text: 'The mitral valve leaks while the ventricle contracts, from S1 right up to S2, so the murmur is holosystolic (pansystolic) and keeps the same loudness throughout; it is heard best at the apex and spreads to the left axilla. The regurgitant jet adds to the blood returning from the lungs while the atrium cannot empty forwards (the ventricle is in systole): a large v wave in the left atrial pressure (light blue). Tricuspid regurgitation is also holosystolic, at the lower left sternal border, louder on breathing in (more blood returns to the right heart).' },
      { at: u(b.ao + 0.04), name: 'Crescendo–decrescendo: aortic stenosis', text: 'Ejection through a narrowed aortic valve begins after the isovolumetric phase, so the murmur starts a little after S1, swells and fades with the ejected flow (midsystolic, crescendo–decrescendo) and radiates to the neck; A2 is soft, and an S4 may come before S1 as the atrium fills a stiff ventricle. See also the "Aortic stenosis" state.' },
      { at: u(b.s2 + 0.005), name: 'Early diastolic decrescendo: aortic regurgitation', text: 'The aortic valve leaks back into the ventricle as soon as it shuts: a high-pitched, blowing murmur that starts right after S2 and fades as aorta and ventricle come closer in pressure, heard best at the left sternal border with the patient leaning forward. The leak drains the aorta in diastole: a wide pulse pressure (the aortic trace of aortic regurgitation: high in systole, low in diastole). The backward jet can shake the mitral leaflet: a mid-diastolic rumble at the apex, the Austin Flint murmur.' },
      { at: u(b.s2 + osMs / 1000), name: 'Opening snap and rumble: mitral stenosis', text: `A stiff, narrowed mitral valve snaps open under a high left atrial pressure shortly after A2 (the opening snap; the more severe the stenosis, the sooner), then blood forced through it makes a low-pitched mid-diastolic rumble, heard with the bell at the apex, which swells again just before S1 as the atrium contracts (presystolic accentuation; lost in atrial fibrillation). S1 is loud. The snap is placed ${osMs} ms after A2, where the left ventricle falls below the high left atrium on this model's mitral-stenosis beat, and the rumble starts there.` },
    ]; } });

  // ---- the manoeuvres that change a murmur at the bedside, as the murmurs state's numbers (MANOEUVRES_MERCK above)
  if (murmurs) {
    const ro = (murmurs.motion.tracks as Track[]).find((k): k is Extract<Track, { kind: 'readout' }> => k.kind === 'readout');
    if (ro) { ro.items = [...ro.items.filter((r) => r.values), ...MANOEUVRES_MERCK.map((m) => ({ label: m.name, unit: '', text: m.effect, wide: true }))]; ro.note = `Volume and pressures follow the resting beat's curves. How four bedside manoeuvres change the murmurs, as Merck's table "Maneuvers That Aid in Diagnosis of Murmurs" gives them (Cardiac Auscultation, Merck Manual Professional), read, not computed; HOCM is hypertrophic obstructive cardiomyopathy and MVP mitral valve prolapse, neither drawn here. The same table: inspiration "reduces left heart sounds" (the right-sided ones grow, as the phases say).`; }
  }

  // ---- for the quiz: several cases one after another, each named only by what it is (the quiz's bare player hides the
  // names), on the resting heart beating once for each. Not offered as chips: the states above teach the same cases
  const tour = (key: string, name: string, cases: { name: string; text: string }[], o: { span: string; scale: string; note: string; traces: (n: number, at: (f: (s: number) => number, k?: number) => Curve) => TraceTrack[]; items?: (n: number, at: (f: (s: number) => number, k?: number) => Curve) => Readout[]; itemsNote?: string }): BodyState | null => {
    const n = cases.length, T = 60 / pr.hr;
    const st = state(key, name, pr, { kind: 'schematic', beats: n, span: o.span, scale: o.scale, note: o.note, phases: () => cases.map((c, i) => ({ at: i / n, name: c.name, text: c.text, ...(i ? {} : { look: ['Heart.g'], from: VIEW_DRAWN }) })) });
    if (!st) return null;
    const at = (f: (s: number) => number, k = NG * n): Curve => sample((t) => f(t * T * n), k);
    const kept = (st.motion.tracks as Track[]).filter((k) => k.kind !== 'trace' && k.kind !== 'readout');
    const items = o.items?.(n, at);
    st.motion = { ...st.motion, seconds: T * n, shown: +(T * n * 10).toFixed(2), tracks: [...kept, ...o.traces(n, at), ...(items ? [{ kind: 'readout' as const, items, note: o.itemsNote }] : [])] };
    return { ...st, hidden: true };
  };
  /** which case is playing at a moment of the tour (s: seconds into it) */
  const caseAt = (s: number, n: number) => Math.min(n - 1, Math.floor(s / (60 / pr.hr)));
  const during = (i: number, n: number): [number, number] => [i / n, (i + 1) / n];

  // the loop under five conditions: at rest, and preload, afterload and contractility each changed alone, and heart failure
  const pcon: Params = { ...pr, key: 'contractility', esv: V0 + PES_REST / eesOf(pe) };
  const loops = [
    { name: 'At rest', p: pr, text: `The resting loop: filled to ${EDV_REST} mL, emptied to ${ESV_REST} mL, a stroke volume of ${sv(pr)} mL and an ejection fraction of ${ef(pr)} %, its end-systolic corner on the ESPVR of slope ${EES_REST} mmHg/mL.` },
    { name: 'Raised preload', p: ppre, text: `Filled further (${EDV_PRE_DRAWN} mL) with pressure and contractility held: the loop widens to the right, its end-systolic corner stays on the same line at the same volume, and the stroke volume rises to ${sv(ppre)} mL (Frank–Starling); the end-diastolic pressure climbs the EDPVR to ${edpPre} mmHg.` },
    { name: 'Raised afterload', p: paft, text: `A higher aortic pressure (${SBP_AFTER_DRAWN}/${DBP_AFTER_DRAWN}) with filling and contractility held: the loop is taller and narrower, its corner slides up the same ESPVR to a larger end-systolic volume (${Math.round(paft.esv)} mL), and the stroke volume falls to ${Math.round(sv(paft))} mL.` },
    { name: 'Raised contractility', p: pcon, text: `Contractility alone raised (a steeper ESPVR, ${fmt(eesOf(pe), 1)} mmHg/mL, the exercise state's slope, as with sympathetic drive or an inotrope) at the resting filling and pressure: the ventricle empties further, to ${Math.round(pcon.esv)} mL, and the stroke volume rises to ${Math.round(sv(pcon))} mL; the loop widens to the left.` },
    { name: 'Heart failure (reduced ejection fraction)', p: phf, text: `Contractility low (ESPVR slope ${fmt(eesOf(phf), 2)} mmHg/mL) in a dilated ventricle: the loop sits far to the right and is narrow, ${HF_DRAWN.edv} mL filled and ${HF_DRAWN.esv} left, an ejection fraction of ${ef(phf)} %, at a raised filling pressure.` },
  ];
  const lb = loops.map((l) => beat(l.p));
  const pvTour = tour('pvtour', 'Five loops', loops.map((l) => ({ name: l.name, text: l.text })), {
    span: `Five heartbeats at ${HR_REST} a minute, one loop each`,
    scale: 'Played ten times slower than life. The loops are those of the states above (rest, raised preload, raised afterload, heart failure) and one more change alone, contractility raised to the exercise state\'s slope with the resting filling and pressure; the heart itself beats as at rest in all five.',
    note: note(' In this state the heart beats as at rest: the five conditions are in the loop and the numbers only.', 'Schematic: the computed loops of the states above, one after another, for the quiz.'),
    traces: (n, at) => [{ kind: 'trace', title: 'Pressure-volume loop', x: { label: 'LV volume', unit: 'mL', min: 0, max: 240 }, y: { label: 'LV pressure', unit: 'mmHg', min: 0, max: 200 }, height: 150,
      series: [
        { name: 'At rest (for comparison)', color: FAINT, values: at(b00.LV, NG), xs: at(b00.V, NG), still: true },
        ...lb.map((b, i) => ({ name: 'This beat', color: LVCOL, values: at(b.LV), xs: at(b.V), during: during(i, n) })),
        ...loops.map((l, i) => { const k = eesOf(l.p), v1 = Math.min(240, V0 + 200 / k); return { name: 'Its ESPVR', color: ESPVR_COL, values: [0, k * (v1 - V0)], xs: [V0, v1], still: true, during: during(i, n) }; }),
      ] }],
    items: (n, at) => [
      { label: 'EDV', unit: 'mL', values: at((s) => loops[caseAt(s, n)].p.edv, n * 8) }, { label: 'ESV', unit: 'mL', values: at((s) => loops[caseAt(s, n)].p.esv, n * 8) },
      { label: 'Stroke volume', unit: 'mL', values: at((s) => sv(loops[caseAt(s, n)].p), n * 8) }, { label: 'Ejection fraction', unit: '%', values: at((s) => (sv(loops[caseAt(s, n)].p) / loops[caseAt(s, n)].p.edv) * 100, n * 8) },
      { label: 'Aortic systolic', unit: 'mmHg', values: at((s) => loops[caseAt(s, n)].p.sbp, n * 8) }, { label: 'ESPVR slope', unit: 'mmHg/mL', values: at((s) => eesOf(loops[caseAt(s, n)].p), n * 8), digits: 2 },
    ],
    itemsNote: 'Worked out from each loop\'s volumes and pressures, as in the states above (the ESPVR slope through each loop\'s end-systolic corner from V0).',
  });

  // the splitting of S2, one pattern a beat: breathing out and breathing in
  const splitTour = tour('splittour', 'Four splits', SPLIT_DRAWN.map((c, i) => ({ name: sounds?.motion.phases[i + 1]?.name ?? c.name, text: sounds?.motion.phases[i + 1]?.text ?? c.name })), {
    span: `Four heartbeats at ${HR_REST} a minute, one pattern of S2 each`,
    scale: `Played ten times slower than life; the A2–P2 intervals are drawn, as in "S2 splitting".`,
    note: note(` ${soundNote}`, 'Schematic: drawn heart sounds on the computed resting beat, one pattern a beat, for the quiz.'),
    traces: (n, at) => { const b = b00, T = b.T, tIn = at((s) => wrap(s, T), NS * n); return [{ kind: 'trace', title: 'Second heart sound, breathing out and in', x: { label: 'Time in the beat', unit: 's', min: 0, max: +T.toFixed(2) }, y: { label: 'sound, drawn', unit: '', min: -1, max: ROW * 2 - 1 }, height: 70, times: [{ x: +b.s1.toFixed(3), label: 'S1' }, { x: +b.s2.toFixed(3), label: 'S2' }],
      marks: [{ y: ROW, label: 'out' }, { y: 0, label: 'in' }],
      series: SPLIT_DRAWN.flatMap((c, i) => [
        { name: 'Drawn sound', color: ECGCOL, values: at((s) => ROW + s1(b, wrap(s, T)) + s2(b, wrap(s, T), c.out[0], c.out[1]), NS * n), xs: tIn, during: during(i, n) },
        { name: 'Drawn sound', color: ECGCOL, values: at((s) => s1(b, wrap(s, T)) + s2(b, wrap(s, T), c.in[0], c.in[1]), NS * n), xs: tIn, during: during(i, n) },
      ]) }]; },
  });

  // the murmurs, one a beat, beside a normal beat, with the pressures that go with them
  // each beat with its own pressures, in the order of the rows: normal, aortic stenosis (the "Aortic stenosis" state's beat:
  // a slow, small aortic upstroke over a much higher ventricle), mitral regurgitation (the v wave), aortic regurgitation
  // (the wide pulse pressure) and mitral stenosis (a high atrium over a normal ventricle through diastole)
  const mr = murmurRows(b00), mB = [b00, beat(pas), laMR, aoAR, msBeat];
  /** the gradients behind each murmur, worked out from its beat's curves: the ventricle's peak over the aorta in ejection, and the atrium's mean over the ventricle while the mitral valve is open */
  const peakOver = (b: Beat) => { let m = 0; for (let k = 0; k <= 200; k++) { const t = b.ao + ((b.s2 - b.ao) * k) / 200; m = Math.max(m, b.LV(t) - b.Ao(t)); } return m; };
  const meanFill = (b: Beat) => { const span = wrap(b.s1 - b.mo, b.T); let m = 0; for (let k = 0; k < 200; k++) { const t = b.mo + (span * (k + 0.5)) / 200; m += b.LA(t) - b.LV(t); } return m / 200; };
  const maxOf = (f: (t: number) => number, T: number) => { let m = -Infinity; for (let k = 0; k < 400; k++) m = Math.max(m, f((T * k) / 400)); return m; };
  const minOf = (f: (t: number) => number, T: number) => { let m = Infinity; for (let k = 0; k < 400; k++) m = Math.min(m, f((T * k) / 400)); return m; };
  const mG = mB.map((b) => ({ sys: peakOver(b), dia: meanFill(b), laMax: maxOf(b.LA, b.T), pp: maxOf(b.Ao, b.T) - minOf(b.Ao, b.T), aoMax: maxOf(b.Ao, b.T) }));
  const murmurTour = tour('murmurtour', 'Five beats to listen to', mr.map((r, i) => ({ name: r.label === 'Normal' ? 'Normal: S1 and S2 only' : murmurs?.motion.phases.find((p) => p.name.endsWith(r.label.toLowerCase()))?.name ?? r.label, text: r.label === 'Normal' ? 'Two sounds and silence between them: the closing of the AV valves (S1) and of the semilunar valves (S2), with no murmur in systole or diastole.' : murmurs?.motion.phases.find((p) => p.name.endsWith(r.label.toLowerCase()))?.text ?? r.label })), {
    span: `Five heartbeats at ${HR_REST} a minute, one murmur each`,
    scale: `Played ten times slower than life. Each murmur and each lesion's pressures are drawn: aortic stenosis as in the "Aortic stenosis" state (a mean gradient of ${AS_DRAWN.gradient} mmHg), a v wave of ${MR_V_DRAWN} mmHg, an aortic pressure of ${AR_DRAWN.sbp}/${AR_DRAWN.dbp}, and in mitral stenosis the atrium raised ${MS_LIFT_DRAWN} mmHg and held up to ${MS_GRADIENT_DRAWN} mmHg above the ventricle in filling; the gradients are worked out from those curves.`,
    note: note(` ${soundNote}`, 'Schematic: drawn murmurs and pressures on the computed resting beat, one a beat, for the quiz.'),
    traces: (n, at) => { const b = b00, T = b.T, tIn = at((s) => wrap(s, T), NS * n), tG = at((s) => wrap(s, T)); return [
      { kind: 'trace', title: 'This heart against a normal one', x: { label: 'Time in the beat', unit: 's', min: 0, max: +T.toFixed(2) }, y: { label: 'sound, drawn', unit: '', min: -1, max: ROW * 2 - 1 }, height: 70, times: [{ x: +b.s1.toFixed(3), label: 'S1' }, { x: +b.s2.toFixed(3), label: 'S2' }],
        marks: [{ y: ROW, label: 'normal' }, { y: 0, label: 'this heart' }],
        series: [{ name: 'Normal heart, drawn', color: FAINT, values: at((s) => ROW + mr[0].f(wrap(s, T)), NS * n), xs: tIn },
          ...mr.map((r, i) => ({ name: 'Drawn sound', color: ECGCOL, values: at((s) => r.f(wrap(s, T)), NS * n), xs: tIn, during: during(i, n) }))] },
      { kind: 'trace', title: 'Left ventricle, aorta and left atrium (drawn)', x: { label: 'Time in the beat', unit: 's', min: 0, max: +T.toFixed(2) }, y: { label: 'pressure', unit: 'mmHg', min: 0, max: 200 }, height: 120, times: [{ x: +b.s1.toFixed(3), label: 'S1' }, { x: +b.s2.toFixed(3), label: 'S2' }],
        series: [...mB.map((x, i) => ({ name: 'Left ventricle', color: LVCOL, values: at((s) => x.LV(wrap(s, T))), xs: tG, during: during(i, n) })),
          ...mB.map((x, i) => ({ name: 'Aorta', color: AORTA, values: at((s) => x.Ao(wrap(s, T))), xs: tG, during: during(i, n) })),
          ...mB.map((x, i) => ({ name: 'Left atrium', color: LACOL, values: at((s) => x.LA(wrap(s, T))), xs: tG, during: during(i, n) }))] },
    ]; },
    items: (n, at) => [
      { label: 'LV over aorta, systole (peak)', unit: 'mmHg', values: at((s) => mG[caseAt(s, n)].sys, n * 8) },
      { label: 'LA over LV, diastole (mean)', unit: 'mmHg', values: at((s) => mG[caseAt(s, n)].dia, n * 8) },
      { label: 'Left atrium, highest', unit: 'mmHg', values: at((s) => mG[caseAt(s, n)].laMax, n * 8) },
      { label: 'Aortic pulse pressure', unit: 'mmHg', values: at((s) => mG[caseAt(s, n)].pp, n * 8) },
    ],
    itemsNote: 'Worked out from each beat\'s drawn curves: the left ventricle\'s peak excess over the aorta while the aortic valve is open (a few mmHg normally; the gradient of aortic stenosis), the left atrium\'s mean excess over the ventricle while the mitral valve is open (about 1 mmHg normally; the gradient of mitral stenosis), the highest left atrial pressure (the v wave of mitral regurgitation) and the aorta\'s pulse pressure (wide in aortic regurgitation, narrow in aortic stenosis).',
  });

  // ---- 05 phase by phase: the resting beat with each of the five phases stretched to a fifth of the time
  const b0 = beat(pr), cuts = [0, b0.s1, b0.ao, b0.s2, b0.mo, b0.T], each = 4;
  const warp = (t: number) => { const i = Math.min(4, Math.floor(t * 5)), f = t * 5 - i; return cuts[i] + (cuts[i + 1] - cuts[i]) * f; };
  const dur = (i: number) => Math.round((cuts[i + 1] - cuts[i]) * 1000);
  const walk = state('walk', 'Phase by phase', pr, { kind: 'computed', span: 'One heartbeat at rest, phase by phase', uneven: true, shown: each * 5, warp,
    scale: `Each phase is shown for ${each} s whatever its length in life: atrial systole with the impulse's path to the ventricles ${dur(0)} ms, isovolumetric contraction ${dur(1)} ms, ejection ${dur(2)} ms, isovolumetric relaxation ${dur(3)} ms, filling ${dur(4)} ms. ${restScale}`,
    note: note(),
    phases: (b) => [
      { at: 0, name: 'Atrial systole', text: `The SA node fires (P wave) and the atria contract, topping up ventricles that are already about ${100 - Math.round(KICK_REST * 100)} % full. The impulse is held in the AV node, then crosses to the ventricles (QRS). AV valves open, semilunar valves shut. End-diastolic volume is reached: ${EDV_REST} mL, at ${EDP_REST} mmHg.`, look: ['Heart.g'], from: VIEW_DRAWN },
      { at: 0.2, name: 'Isovolumetric contraction', text: `The ventricles contract; the AV valves shut (S1). All four valves are closed: pressure rises steeply, volume stays at ${EDV_REST} mL.` },
      { at: 0.4, name: 'Ejection', text: `Left ventricular pressure exceeds aortic pressure (${DBP_REST} mmHg), and the right ventricle's exceeds pulmonary arterial diastolic pressure (about ${PA_DIA} mmHg): the aortic and pulmonary valves open and ${EDV_REST - ESV_REST} mL is ejected; aortic pressure peaks at ${SBP_REST} mmHg. The T wave comes near its end.` },
      { at: 0.6, name: 'Isovolumetric relaxation', text: `The ventricles relax; the semilunar valves shut (S2, the incisura). All valves closed again: pressure falls steeply, volume stays at the end-systolic ${ESV_REST} mL.` },
      { at: 0.8, name: 'Ventricular filling', text: `Ventricular pressure falls below atrial: the AV valves open and the ventricles fill, fast at first (rapid filling), then slowly (diastasis), until the atria contract again.` },
    ] });

  // ---- 06 the right heart and the neck veins: the resting beat, its right-sided pressures and the jugular venous pulse
  const right = state('right', 'Right heart and JVP', pr, { right: true, kind: 'computed', span: `One heartbeat at ${HR_REST} a minute: the right side`,
    scale: `Played ten times slower than life. The right heart's systolic and diastolic pressures and the right atrium's mean are Merck's normal values; the shapes between them and the heights of the a, c and v waves are drawn. The pulmonary valve is drawn opening and shutting with the aortic; the tricuspid valve opens where the right ventricle's pressure, falling from its value at S2 as the same exponential as the left's (τ ${Math.round(TAU_DRAWN * 1000)} ms), meets the right atrium's: ${Math.round((b00.to - b00.s2) * 1000)} ms after S2 here, against ${Math.round((b00.mo - b00.s2) * 1000)} ms for the mitral (worked out, not measured, with P2 drawn at A2: in life P2 comes 10-40 ms later, more breathing in, which narrows the gap or reverses it; the textbooks opened treat the two AV valves as opening at about the same time).`,
    note: note(' This state shows the right side of the same beat: the heart moves as at rest.'),
    phases: (b) => {
      const u = (x: number) => wrap(x, b.T) / b.T, avg = (f: (s: number) => number) => { let a = 0; for (let k = 0; k < 400; k++) a += f(((k + 0.5) / 400) * b.T); return a / 400; };
      const co = (HR_REST * (EDV_REST - ESV_REST)) / 1000, pam = avg(b.PA), lam = avg(b.LA), pvr = (pam - lam) / co, svr = (DBP_REST + (SBP_REST - DBP_REST) / 3 - RAP_REST_MMHG) / co;
      return [
      { at: 0, name: 'a wave: the right atrium contracts', text: `The SA node fires (P wave) and the right atrium contracts, pushing the last of the filling into the right ventricle and, since no valve guards the great veins, a small wave back up them: the a wave, the highest point of the central venous pressure (about ${RA_DRAWN.a} mmHg here, around a mean of ${RAP_REST_MMHG}). In the neck it comes just before S1 and the carotid pulse. It is missing in atrial fibrillation; it is large where the atrium pushes against resistance (tricuspid stenosis, pulmonary hypertension), and a giant "cannon" a wave appears when the atrium contracts against a closed tricuspid valve (complete heart block, ventricular tachycardia).`, look: ['Heart.g'], from: VIEW_DRAWN },
      { at: u(b.s1), name: 'c wave: the tricuspid valve closes', text: `The ventricle contracts and the tricuspid valve shuts (S1) and bulges back into the atrium: the small c wave. Right ventricular pressure climbs from its end-diastolic ${RV_EDP} mmHg with every valve shut, until it passes the pulmonary artery's diastolic ${PA_DIA} mmHg and the pulmonary valve opens.` },
      { at: u(b.ao + 0.02), name: 'x descent: the base moves down', text: `The right ventricle ejects the same stroke volume as the left (${EDV_REST - ESV_REST} mL) at a fifth of the pressure: ${RV_SYS} mmHg at its peak against 120, because the lungs' vessels offer far less resistance. As it contracts the tricuspid ring is pulled down towards the apex and the relaxed atrium is stretched: atrial pressure falls, the x descent, the main fall of the neck veins, in systole.` },
      { at: u(b.s2 - 0.06), name: 'v wave: the atrium fills', text: `With the tricuspid valve shut, blood from the venae cavae fills the right atrium and its pressure rises to the v wave, which peaks just after S2, as the tricuspid valve opens (just after the carotid pulse). The pulmonary valve shuts (S2). A large v wave (with a pulsatile liver) means blood is leaking back through the tricuspid valve in systole: tricuspid regurgitation.` },
      { at: u(b.to), name: 'y descent: the tricuspid valve opens', text: `After the pulmonary valve shuts the right ventricle's pressure falls away as an exponential (τ ${Math.round(pr.tau * 1000)} ms, as the left's) from its ${fmt(b.RV(b.s2), 0)} mmHg at S2; ${Math.round((b.to - b.s2) * 1000)} ms later it falls below the right atrium's (the top of the v wave), the tricuspid valve opens and the atrium empties into the ventricle: the y descent. Normally the neck veins also sink on breathing in, as the falling pressure in the chest draws blood in; a rise instead (Kussmaul's sign) means the right heart cannot take more filling.` },
      { at: u(b.mo + 0.1), name: 'Reading the numbers', text: `The pressure that drives blood through the lungs is the pulmonary artery's mean less the left atrium's, ${fmt(pam, 0)} − ${fmt(lam, 0)} mmHg here (computed from the curves), for a cardiac output of ${fmt(co, 2)} L/min: the pulmonary vascular resistance is ${fmt(pvr, 1)} mmHg per L/min (Wood units), about a ${Math.round(svr / pvr)}th of the systemic resistance, (MAP − right atrial pressure) ÷ CO = ${fmt(svr, 1)}. Pulmonary hypertension is a mean pulmonary artery pressure above 20 mmHg at rest, measured by right heart catheterisation (2022 ESC/ERS guidelines).` },
    ]; } });

  // ---- 07, 08 around the body: blood leaving the heart, round the body and the lungs, and back (circulation.ts)
  const around = C ? state('circuit', 'Around the body', pr, { kind: 'schematic', span: `Two heartbeats at ${HR_REST} a minute, blood round the body`, scale: '', note: note(), phases: () => [], beats: 2,
    circuit: (b) => circulationState(C, b, { hr: pr.hr, sv: pr.edv - pr.esv, edv: pr.edv, beats: 2, exercise: false, female }) }) : null;
  const aroundEx = C ? state('circuitex', 'Around the body, exercise', pe, { kind: 'schematic', span: `Four heartbeats at ${HR_EX} a minute, blood round the body in hard exercise`, scale: '', note: note(), phases: () => [], beats: 4,
    circuit: (b) => circulationState(C, b, { hr: pe.hr, sv: pe.edv - pe.esv, edv: pe.edv, beats: 4, exercise: true, female }) }) : null;
  return [rest, exercise, stenosis, failure, preload, afterload, walk, right, sounds, murmurs, around, aroundEx, pvTour, splitTour, murmurTour].filter((x): x is BodyState => !!x);
}

export const heartbeat: BodyMotion = {
  key: 'heartbeat', title: 'Heartbeat',
  study: ['circulatory'], organs: ['Heart'],
  needs: ['Heart.g', 'Pericardium'],
  build,
};
