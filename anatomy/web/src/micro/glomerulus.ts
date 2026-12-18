import * as THREE from 'three';
import { box, merge, type MicroPart, type MicroScene, type Motion, type Vec3 } from './kit.ts';

/**
 * A piece of a real glomerulus: the block "jrc_mus-kidney-glomerulus-2" of OpenOrganelle (HHMI Janelia, CellMap
 * project; CC BY 4.0), the kidney of a MOUSE fixed by perfusion and imaged by focused-ion-beam scanning electron
 * microscopy at 4 nm. The data set has no segmentation of the glomerulus. pipeline/scans/glomerulus/build.py separates
 * tissue from the empty capillaries and urinary space by one brightness threshold and makes a surface of it; the
 * nucleus is the one that annotators of the data set outlined by hand. Nothing is modelled except the scale bar.
 * In micrometres, then enlarged by one factor.
 */
const G = {
  /** metres of the scene per micrometre: 45,000 times life size */
  U: 0.045,
  /** the block shown: long, and the side of the square field that was imaged; the box it leans through, high and deep. measured: 21.8 um long (of the 26.5 um imaged), field 14.8 um square, box 18.6 by 23.2 um (our measurement of the OpenOrganelle data set jrc_mus-kidney-glomerulus-2; https://doi.org/10.25378/janelia.24164004) */
  BLOCK: [21.8, 14.8, 18.6, 23.2] as number[],
  /** the specimen. measured: kidney glomerulus of a wild-type C57BL/6 mouse, 3 months old; perfusion fixation, reduced osmium, Epon; voxels of 4 x 4 x 4 nm (CellMap Project Team et al. 2024, the data set's own record at Janelia's figshare; https://doi.org/10.25378/janelia.24164004) */
  AGE_MONTHS: 3, VOXEL_NM: 4,
  /** shares of the block shown: tissue, urinary space, spaces on the blood side. measured: 38.1%, 29.3%, 32.6% of 4,663 cubic um (our measurement of the same data set, at 32 nm) */
  SHARE: [0.381, 0.293, 0.326] as number[],
  /** the lumen of the large capillary where it is cut across whole (55 sections over 7.4 um of its length): short and long axis, and the circle of equal area; and its volume in the block. measured: 7.0 by 8.8 um, 7.8 um; 1,092 cubic um (our measurement of the same data set) */
  LUMEN: [7.0, 8.8, 7.8, 1092] as number[],
  /** the second capillary, cut by the side of the block: the widest ball that fits in its lumen. measured: 4.4 um (our measurement of the same data set) */
  SECOND: 4.4,
  /** share of the capillary lining that has urinary space within 1 um of it (the filtering wall). measured: 73% (our measurement of the same data set, on a 64 nm grid) */
  FILTERING: 0.73,
  /** the shortest way from the capillary lumen to the urinary space, in a box 3.2 by 4.1 by 3.1 um of the window at 8 nm: 1st percentile, quartiles. measured: 400 nm; 490, 560 and 660 nm (our measurement of the same data set) */
  WALL_NM: [400, 490, 560, 660] as number[],
  /** foot processes in the same box: the commonest width of a profile cut across and separated from both neighbours (the fullest 100 nm class of 578 profiles); the gaps between processes at that height, quartiles. measured: 200 to 300 nm; 50, 80 and 140 nm (our measurement of the same data set, at 8 nm; over half of the profiles were wider than 500 nm: thick arms, neighbours not separated by the threshold, or the line running inside the wall; which, we cannot tell) */
  FOOT_NM: [200, 300] as [number, number], GAP_NM: [50, 80, 140] as number[],
  /** the window of full detail: along the capillary, high; the podocyte surface inside it. measured: 5.1 by 5.7 um; 148 square um (our measurement of the same data set, at 16 nm) */
  WINDOW: [5.1, 5.7, 148] as number[],
  /** the nucleus that annotators outlined, whole: its box and volume; the part on this side of the cut. measured: 6.4 by 7.3 by 5.3 um, 95 cubic um; 46 cubic um (our measurement of the label of ground-truth crop 421 of the same data set) */
  NUCLEUS: [6.4, 7.3, 5.3, 95, 46] as number[],
  /** length of a triangle of the thinned surfaces: the podocytes, the window. measured: about 0.3 um and 0.08 um (square root of twice the mean triangle area, our meshes) */
  TRIANGLE: [0.3, 0.08] as [number, number],
  /** the widest clear place in the urinary space that is seen from the front: its centre in the file's axes, and the radius of the ball that fits. measured: (7.96, -6.39, 1.32) um, 2.63 um (our measurement of the same data set) */
  CLEAR: [7.96, -6.39, 1.32, 2.63] as number[],
  /** the drawn scale bar: its length, and half its thickness (um). A drawing choice */
  BAR: 5, BAR_R: 0.07,
  /** a renal corpuscle across, in a person. measured: average diameter of 200 um (Histology Guide, slide MH-141b kidney; https://www.histologyguide.com/slideview/MH-141b-kidney/16-slide-1.html?page=4), as in the scene "Nephron" */
  CORPUSCLE: 200,
  /** the lumen of a capillary, the usual figure. measured: capillary lumen 5-10 um in diameter (OpenStax Anatomy and Physiology 2e, section 20.1; https://openstax.org/books/anatomy-and-physiology-2e/pages/20-1-structure-and-function-of-blood-vessels), as in the scene "Nephron" */
  CAPILLARY: [5, 10] as [number, number],
};

function glomerulus(scan?: Map<string, THREE.BufferGeometry>) {
  if (!scan) throw new Error('the scene of a real glomerulus needs its file of real data');
  const { U } = G, lift = 1.2;
  const fin = (g: THREE.BufferGeometry) => { g.scale(U, U, U).translate(0, lift, 0); g.computeVertexNormals(); return g; };
  /** the point of a part that lies furthest in a direction: where its label goes */
  const far = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 1) => { const p = g.attributes.position; let b = 0, best = -Infinity; for (let i = 0; i < p.count; i++) { const d = p.getX(i) * dx + p.getY(i) * dy + p.getZ(i) * dz; if (d > best) { best = d; b = i; } } return new THREE.Vector3(p.getX(b), p.getY(b), p.getZ(b)); };
  const M = (name: string, dx: number, dy: number, dz?: number) => { const geometry = fin(scan.get(name)!.clone()); return { geometry, label: far(geometry, dx, dy, dz) }; };
  // the scale bar, drawn: a rod with a tick at each end, hung in the widest clear place of the urinary space
  const [cx, cy, cz] = G.CLEAR, h = G.BAR / 2, r = G.BAR_R;
  const bar = fin(merge([box(cx - h, cy - r, cz - r, cx + h, cy + r, cz + r), box(cx - h - r, cy - 5 * r, cz - r, cx - h + r, cy + 5 * r, cz + r), box(cx + h - r, cy - 5 * r, cz - r, cx + h + r, cy + 5 * r, cz + r)]));
  const pct = (v: number) => `${Math.round(v * 100)}%`, um = (v: number) => `${v} µm`, nm = (v: number) => `${v} nm`, drawn = 'the scene "Nephron"';
  const parts: MicroPart[] = [
    { id: 'micro-glo-podocytes', name: 'Podocytes', kind: 'the outside of the capillaries, facing the urinary space', cls: 'organ', color: [0.6, 0.48, 0.26], ...M('podocytes', 0.4, 0.5, 1), open: true,
      clue: 'Cells with long arms that wrap each vessel of the tuft from the outside. The slits between their interlocking fingers are the last layer of the kidney\'s filter.',
      description: `The cells of the inner layer of Bowman's capsule, which wrap each capillary of the glomerulus. A podocyte's cell body bulges into the urinary space; thick arms run out from it over the capillaries and branch into rows of fine foot processes, which interlock with those of the neighbouring podocytes. The slits between the foot processes are the outermost layer of the filter. Shown: the real outer surface of the tissue of this block wherever it faces the urinary space: the cell bodies, arms and ridges of several podocytes of a mouse, lying on one large capillary that runs the length of the block and on part of a second. Brightness alone cannot tell one podocyte from the next, nor a podocyte from the basement membrane it stands on, so all are one surface. It is thinned for a phone (a triangle is about ${um(G.TRIANGLE[0])} long), which blurs the foot processes into ridges everywhere except in the window of full detail.` },
    { id: 'micro-glo-feet', name: 'Foot processes (a window at full detail)', kind: `window ${G.WINDOW[0]} × ${G.WINDOW[1]} µm · made from the images at 16 nm`, cls: 'organ', color: [0.62, 0.56, 0.38], ...M('foot_processes', 0, 0.3, 1), open: true,
      clue: 'The fine fingers in which the arms of the wrapping cells end. Fingers of neighbouring cells interlock like the teeth of a zip, and the filtrate passes through the narrow slits left between them.',
      description: `The last branches of the podocytes: fine ridges that lie on the basement membrane of the capillary, those of one cell alternating with those of its neighbour. The filtration slits between them are the last layer the filtrate crosses. Shown: one window, ${G.WINDOW[0]} by ${um(G.WINDOW[1])}, on the front wall of the large capillary, made from the images at 16 nm and thinned far less than the rest (a triangle is about ${um(G.TRIANGLE[1])} long): the real thick arms of podocytes and the foot processes that branch from them, ${G.WINDOW[2]} µm² of cell surface behind a window of ${Math.round(G.WINDOW[0] * G.WINDOW[1])} µm². We tried to measure them along lines drawn about half a micrometre outside the capillary lumen. The runs of tissue between two gaps came out at every width from under 100 nm to over 1 µm: the fullest 100 nm class, ${G.FOOT_NM[0]} to ${nm(G.FOOT_NM[1])}, holds only one run in seven, and more than half of the runs are wider than 500 nm (thick arms, neighbours that the threshold does not separate, or the line running inside the wall). So this block gives no trustworthy width for a foot process; published widths in mice are about 250 to 400 nm. The gaps along those lines are ${G.GAP_NM[0]} to ${nm(G.GAP_NM[2])} for the middle half; that is above the base of the slit and wider than the filtration slit itself, which textbooks give as 25 to 40 nm. The membrane that bridges each slit at its base (the slit diaphragm) is far too thin for a surface made this way.` },
    { id: 'micro-glo-capillary', name: 'Glomerular capillaries (the blood side)', kind: `lumen of the large one ${G.LUMEN[0]} × ${um(G.LUMEN[1])}`, cls: 'organ', color: [0.62, 0.16, 0.13], ...M('capillary_lining', -1, 0.1, 0.3), open: true,
      clue: 'The vessels of the filter. An arteriole feeds them and another arteriole, not a vein, drains them, so the pressure inside them stays high and plasma is pushed out through their wall.',
      description: `A tuft of capillaries between two arterioles, the only capillary bed in the body that is. Their wall is the filter: an endothelium full of pores, a basement membrane, and the slits between the foot processes of the podocytes. Size and negative charge keep proteins in. Because an arteriole, not a vein, drains it, the pressure in these capillaries stays high along their whole length. Shown: the real inner face of the capillary walls of this block, wherever tissue faces a space on the blood side: one large capillary that runs the length of the block (cut across whole at the left end, its lumen is ${G.LUMEN[0]} by ${um(G.LUMEN[1])}; the usual figure for a capillary is ${G.CAPILLARY[0]} to ${um(G.CAPILLARY[1])}), part of a second, which the side of the block cuts (the widest ball that fits in what is left of its lumen is ${um(G.SECOND)} across; the same measure for the large capillary gives 5.8 µm), and, at the back, slivers of others together with a few narrow spaces in the stalk that may be collapsed capillaries or gaps in the mesangium (we could not tell which). They are empty, we take it, because the kidney was fixed by perfusion: fixative pumped through the vessels washes the blood out and keeps them open. The record gives no perfusion pressure, so their width here need not be their width in life. One sliver at the back, at the left end, still holds what looks like a red blood cell; brightness cannot tell it from tissue, so its surface is drawn with the lining. The pores of the endothelium are too fine for this surface. The two arterioles lie outside the block: see ${drawn}.` },
    { id: 'micro-glo-nucleus', name: 'Nucleus of a podocyte', kind: `whole: ${G.NUCLEUS[0]} × ${G.NUCLEUS[1]} × ${G.NUCLEUS[2]} µm`, cls: 'organ', color: [0.3, 0.3, 0.58], ...M('nucleus', 1, 0, 0.2),
      clue: 'The compartment that holds the DNA of one of the wrapping cells. It sits in the cell body, which bulges into the room where the filtrate collects, between two vessels of the tuft.',
      description: `The nucleus in the cell body of a podocyte. The cell body stands clear of the capillaries, in the urinary space; only the cell's arms and foot processes reach the capillary wall. Shown: the one nucleus of this block that annotators of the data set outlined by hand, cut through its middle by the flat right end of the block (the part beyond the cut is left out, so ${G.NUCLEUS[4]} of its ${G.NUCLEUS[3]} µm³ are here). Whole, it measures ${G.NUCLEUS[0]} by ${G.NUCLEUS[1]} by ${um(G.NUCLEUS[2])}. All of it lies inside what the brightness threshold calls tissue. That the cell is a podocyte is our reading of its place, between two capillaries with urinary space round it: the data set names no cell types. Several other nuclei lie in the block; nobody outlined them, so they are not shown apart from the tissue.` },
    { id: 'micro-glo-cut', name: 'Filtration barrier (the wall, cut)', kind: `blood to urinary space: ${G.WALL_NM[1]} to ${nm(G.WALL_NM[3])} where the wall is thin`, cls: 'organ', color: [0.36, 0.26, 0.28], ...M('cut_faces', -1, 0.2, 0.6), open: true,
      clue: 'Three layers that plasma must cross to become urine: a lining full of pores, a sheet of matrix, and the slits between interlocking cell fingers. Together they hold back blood cells and proteins.',
      description: `What lies between the blood and the urinary space: the endothelium of the capillary, full of pores; the basement membrane; and the slits between the foot processes of the podocytes. Size and negative charge keep proteins in, so the filtrate has everything plasma has except cells and proteins. Shown: the flat faces where the limits of the imaged block, and the one cut made here at its right end, pass through tissue. They are not anatomy, but they show the wall in section: thin where it is this barrier, thick where a podocyte's cell body or the stalk between capillaries is cut. Measured in the window, the shortest way from a capillary's lumen to the urinary space is seldom under ${nm(G.WALL_NM[0])} and, for the middle half of the wall measured, ${G.WALL_NM[1]} to ${nm(G.WALL_NM[3])}: endothelium, basement membrane and the dark base of the slits together, all of which the threshold counts as tissue. That is thicker than endothelium and basement membrane alone, and it is not the thickness of the basement membrane, which is about 200 nm in a mouse (300 to 350 nm in a person) and cannot be told apart here. All three layers are darker than our one threshold, so it cannot separate them and the face is one colour. ${pct(G.FILTERING)} of the lining of the blood-side spaces has urinary space within 1 µm of it; behind the rest the tissue is thicker, which we take to be the stalk or a cell body.` },
    { id: 'micro-glo-space', name: 'Urinary space (empty; the bar is drawn)', kind: `${pct(G.SHARE[1])} of the block · bar ${um(G.BAR)}`, cls: 'organ', color: [0.55, 0.55, 0.55], geometry: bar, label: far(bar, 0, 1, 1),
      clue: `The room inside Bowman's capsule that receives the filtrate as it comes through the walls of the tuft. From it the filtrate runs on into the proximal tubule.`,
      description: `The space of Bowman's capsule, between the podocytes on the capillaries and the outer wall of the capsule. Plasma is pushed out of the capillaries into the space of the capsule: in a person about 125 mL a minute from all the nephrons of both kidneys together (the glomerular filtration rate), 180 L a day; these and the pressure that follows are human figures, not a mouse's. Filtration is driven by blood pressure in the capillaries (about 55 mm Hg), opposed by the pressure in the capsule and by the osmotic pull of the plasma proteins. Shown: none of it, for it is empty in the specimen: everything in front of the podocytes, ${pct(G.SHARE[1])} of the block, is urinary space, all of it one connected room. The drawn bar, ${um(G.BAR)} long, hangs in its widest clear place to give the scale. The outer wall of the capsule and the tubule lie outside the block: they are drawn in ${drawn}.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString('en')} times life size. The block is ${um(G.BLOCK[0])} long and about ${um(G.BLOCK[1])} square in section; it leans because the imaged field shifts sideways from one slice to the next (the record does not say why). A human renal corpuscle is about ${um(G.CORPUSCLE)} across (${drawn}) and a mouse's is about 90 µm across, so this is a small piece of one tuft: one capillary along its length, part of a second, and the podocytes round them.`,
    `Real, and a mouse, not a person: the kidney of a ${G.AGE_MONTHS}-month-old laboratory mouse, fixed by perfusion (fixative pumped through its blood vessels), stained with osmium, embedded in resin, and imaged by an electron microscope that mills the block away a few nanometres at a time and gives a volume with voxels of ${nm(G.VOXEL_NM)} (OpenOrganelle data set jrc_mus-kidney-glomerulus-2, open data). The glomerulus is built the same way in mouse and human; the sizes are a mouse's.`,
    'How the surfaces were made: nobody has marked the parts of this data set. The washed-out capillaries and the urinary space are empty resin and bright; all tissue is darker; one brightness threshold, applied by our own program, separates the two, and every surface here is that boundary. Which empty rooms are blood side and which is urinary space we read from the sections (capillaries are lined by a thin endothelium; the urinary space is faced by foot processes). Only the nucleus was outlined by people. Nothing is modelled except the scale bar.',
    `What was changed: the block is cut flat ${um(G.BLOCK[0])} from its left end, through the nucleus, and the remaining ${um(Math.round((26.5 - G.BLOCK[0]) * 10) / 10)} left out; specks, strands and membrane bubbles floating loose in the spaces are removed; the surfaces are lightly blurred and thinned for a phone, so foot processes show as such only in the window. Enclosed hollows smaller than 2 µm³ inside the tissue are filled (7.5 µm³ in all). Nothing else is thickened or moved. Perfusion holds the capillaries open at the pressure of the fixing fluid, which need not be the pressure of life.`,
    `Measured in this block: tissue ${pct(G.SHARE[0])}, urinary space ${pct(G.SHARE[1])}, blood side ${pct(G.SHARE[2])}; lumen of the large capillary ${G.LUMEN[0]} by ${um(G.LUMEN[1])}; the shortest way through the wall from a capillary's lumen to the urinary space ${G.WALL_NM[1]} to ${nm(G.WALL_NM[3])} for the middle half of a small box in the window (endothelium, basement membrane and the dark base of the slits together; the basement membrane alone, about 200 nm in a mouse, is not separated); no trustworthy width for the foot processes (see their window). Turn the scene to its left end to look down the large capillary, and to its right end for the cut through the nucleus.`,
    `Not shown, either because it lies outside the block or because one brightness threshold cannot pick it out (the 4 nm images, which we did not read at full resolution, may show some of it): the afferent and efferent arterioles, the outer wall of Bowman's capsule, the tubule, the loop of Henle and the collecting duct, which all lie outside so small a block (see ${drawn}); and, within it, the borders between endothelium, basement membrane, podocyte and the mesangial cells of the stalk, the pores of the endothelium, and the slit diaphragm.`,
  ];
  return { parts, facts };
}

/**
 * Filtration, as motion, drawn on the real shapes. The shapes are data; the movement is not. The crossings below are
 * places where, in this block, a point of the capillary's lining lies 0.35 to 0.75 um from the nearest point of the
 * podocytes' surface (found by our program, spread over the block): blood side first, then urinary side, in micrometres.
 */
const F = {
  /** the net pressure that drives filtration, mm Hg, and the filtrate formed by both human kidneys, mL a minute. reference: about 10; about 125 (OpenStax Anatomy and Physiology 2e, section 25.5; https://openstax.org/books/anatomy-and-physiology-2e/pages/25-5-physiology-of-urine-formation) */
  NFP: 10, GFR: 125,
  /** how long the loop is said to stand for: a drawing choice (a steady flow has no beginning or end) */
  LOOP_S_DRAWN: 60,
  CROSSINGS: [[8.25,-7.68,-4,8.41,-8,-3.6],[-8.14,7.39,4.1,-7.7,6.91,4.38],[-7.76,-6.08,-3.27,-7.84,-5.73,-2.95],[6.31,5.63,1.44,6.87,5.69,1.75],[2.56,1.56,-9,2.5,1.73,-8.33],[-1.5,-0.96,4.28,-1.33,-1.5,4.71],[-5.45,3.41,-3.99,-5,3.03,-3.57],[-9.42,-3.19,5.61,-9.15,-3.57,6.07],[9.39,0.99,-4.21,9.77,0.58,-4.33],[-0.71,-5.03,-6.59,-1.14,-5.36,-6.21],[-0.55,7.94,-0.61,-0.95,7.41,-0.83],[4.71,-3,0.4,4.83,-3.51,0.85],[9.24,-3.58,-9.87,9.34,-3.06,-9.64],[8.62,4.12,-9.58,8.56,4.19,-10.19],[2.75,2.16,-2.3,3.19,2.2,-2.84],[-2.94,-2.7,-1.35,-3.35,-3.01,-1.88],[-8.91,-1.08,0.2,-9.1,-1.61,-0.28],[-5.92,2.68,6.2,-5.46,3.19,6.45],[-9.43,7.03,-1.18,-9.09,7.07,-1.55],[3.87,-3.56,-9.41,4,-2.99,-9.65],[-2.38,3.51,1.81,-2.13,4.14,1.93],[-0.75,6.17,-5.18,-0.72,5.92,-5.57],[2.85,0.99,2.37,3.25,1.16,2.87],[-5.04,7.92,-2.86,-4.79,7.7,-2.29],[-3.07,-0.82,-5.47,-3.58,-0.97,-5.19],[7.27,-2.84,-3.41,7.96,-2.76,-3.45],[1.37,-0.91,-5.51,0.97,-0.68,-6.09],[-6.79,4.03,0.46,-7.04,4.61,0.28],[0.51,-3.62,1.15,1.01,-3.96,1.52],[8.56,4.91,-2.17,9.22,5.11,-1.91],[-1.71,1.98,-2.16,-1.91,2.6,-2.41],[-5.22,-2.75,2.27,-5.13,-3.28,2.2],[2.31,6.74,2.43,1.91,6.79,3.03],[6.62,0.56,-8.2,6.89,0.24,-8.53],[4.18,-6.63,-1.7,3.93,-6.94,-1.1],[-9.47,-5.2,0.83,-9.15,-5.6,1.37]] as number[][],
};
function filtration(): Motion {
  const paths = F.CROSSINGS.map(([ax, ay, az, bx, by, bz]) => { const d = Math.hypot(bx - ax, by - ay, bz - az), n: Vec3 = [(bx - ax) / d, (by - ay) / d, (bz - az) / d];
    return [[ax - n[0] * 1.5, ay - n[1] * 1.5, az - n[2] * 1.5], [ax, ay, az], [bx, by, bz], [bx + n[0] * 1.4, by + n[1] * 1.4, bz + n[2] * 1.4]] as Vec3[]; });
  const nm = `${G.WALL_NM[1]} to ${G.WALL_NM[3]} nm`;
  return {
    kind: 'schematic', seconds: F.LOOP_S_DRAWN, shown: 24, loop: true, span: 'A minute of steady filtering', uneven: true,
    units: { per: G.U, origin: [0, 1.2, 0] },
    note: 'The shapes are real (a mouse glomerulus, by electron microscopy); the movement is drawn. Nothing moved in this fixed tissue and no flow was measured. The dots stand for water and small solutes crossing from the blood side to the urinary side, at places where the wall of this block measures thin; that direction is the textbook one. The dots are drawn thousands of times too large for molecules, and their straight paths are drawn.',
    scale: 'The dots show the direction, not the speed: nothing here is timed.',
    phases: [
      { at: 0, name: 'Blood under pressure', look: ['Glomerular capillaries (the blood side)'],
        text: `Blood reaches these capillaries by the afferent arteriole and leaves by the narrower efferent one, so the pressure inside them is higher than in any other capillaries. Against it stand the pull of the plasma proteins and the pressure of the fluid already in the capsule; what is left over, about ${F.NFP} mm Hg in the human kidney, pushes fluid out through the wall.` },
      { at: 0.34, name: 'Through the three layers of the filter', look: ['Filtration barrier (the wall, cut)', 'Foot processes (a window at full detail)'],
        text: `The filtrate passes the pores of the capillary lining, then the basement membrane, then the slits between the foot processes of the podocytes: here ${nm} in all where the wall is thin. Water, salts, glucose, amino acids and urea go through freely. Nothing is chosen at this step except by size and charge.` },
      { at: 0.67, name: 'What stays behind, and where the filtrate goes', look: ['Podocytes', 'Urinary space (empty; the bar is drawn)'],
        text: `Blood cells and nearly all proteins are too large, and the proteins too negatively charged, to pass: protein or blood in the urine means the filter is damaged. The filtrate collects in the urinary space and runs on into the proximal tubule. In a person the two kidneys make about ${F.GFR} mL of it a minute, and the tubules take almost all of it back.` },
    ],
    tracks: [
      { kind: 'flow', name: 'Filtrate (water and small solutes)', paths, count: 360, radius: 0.24, spread: 0.3, colors: [[1, 0.85, 0.3], [1, 0.95, 0.55]], laps: 6 },
    ],
  };
}

export const scene: MicroScene = {
  key: 'glomerulus', title: 'Glomerulus: a real piece', view: [-0.75, 0.3, 1], organ: ['Kidney', 'Kidneys and bladder'], study: ['excretory'], build: glomerulus, motion: filtration(),
  names: ["Podocytes", "Foot processes (a window at full detail)", "Glomerular capillaries (the blood side)", "Nucleus of a podocyte", "Filtration barrier (the wall, cut)", "Urinary space (empty; the bar is drawn)"],
  of: () => false,
  blurb: 'A 22 µm long piece of a real glomerulus, from electron microscopy of a mouse kidney: a capillary cut open, the podocytes that wrap it with their interlocking foot processes, and the wall between blood and urine in section.',
};
