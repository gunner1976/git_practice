import * as THREE from 'three';
import { box, merge, type MicroPart, type MicroScene } from './kit.ts';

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
  /** foot processes in the same box: the commonest width of a profile cut across and separated from both neighbours (the fullest 100 nm class of 578 profiles); the gaps between processes at that height, quartiles. measured: 200 to 300 nm; 50, 80 and 140 nm (our measurement of the same data set, at 8 nm; over half of the profiles were wider than 500 nm, that is, neighbours not separated) */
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
    { id: 'micro-glo-feet', name: 'Foot processes (a window at full detail)', kind: `window ${G.WINDOW[0]} × ${G.WINDOW[1]} µm · commonest width ${G.FOOT_NM[0]} to ${nm(G.FOOT_NM[1])}`, cls: 'organ', color: [0.62, 0.56, 0.38], ...M('foot_processes', 0, 0.3, 1), open: true,
      clue: 'The fine fingers in which the arms of the wrapping cells end. Fingers of neighbouring cells interlock like the teeth of a zip, and the filtrate passes through the narrow slits left between them.',
      description: `The last branches of the podocytes: fine ridges that lie on the basement membrane of the capillary, those of one cell alternating with those of its neighbour. The filtration slits between them are the last layer the filtrate crosses. Shown: one window, ${G.WINDOW[0]} by ${um(G.WINDOW[1])}, on the front wall of the large capillary, made from the images at 16 nm and thinned far less than the rest (a triangle is about ${um(G.TRIANGLE[1])} long): the real thick arms of podocytes and the foot processes that branch from them, ${G.WINDOW[2]} µm² of cell surface behind a window of ${Math.round(G.WINDOW[0] * G.WINDOW[1])} µm². Where a foot process is cut across and brightness separates it from both its neighbours, its width is most often ${G.FOOT_NM[0]} to ${nm(G.FOOT_NM[1])}, and the gaps between processes at that height are mostly ${G.GAP_NM[0]} to ${nm(G.GAP_NM[2])}; more than half of the processes touch a neighbour and are not separated, so this is not a true average. The membrane that bridges each slit at its base (the slit diaphragm) is far too thin for a surface made this way.` },
    { id: 'micro-glo-capillary', name: 'Glomerular capillaries (the blood side)', kind: `lumen of the large one ${G.LUMEN[0]} × ${um(G.LUMEN[1])}`, cls: 'organ', color: [0.62, 0.16, 0.13], ...M('capillary_lining', -1, 0.1, 0.3), open: true,
      clue: 'The vessels of the filter. An arteriole feeds them and another arteriole, not a vein, drains them, so the pressure of the blood in them stays high and plasma is pushed out through their wall.',
      description: `A tuft of capillaries between two arterioles, the only capillary bed in the body that is. Their wall is the filter: an endothelium full of pores, a basement membrane, and the slits between the foot processes of the podocytes. Size and negative charge keep proteins in. Because an arteriole, not a vein, drains it, the pressure in these capillaries stays high along their whole length. Shown: the real inner face of the capillary walls of this block, wherever tissue faces a space on the blood side: one large capillary that runs the length of the block (cut across whole at the left end, its lumen is ${G.LUMEN[0]} by ${um(G.LUMEN[1])}; the usual figure for a capillary is ${G.CAPILLARY[0]} to ${um(G.CAPILLARY[1])}), part of a second, which the side of the block cuts (the widest ball that fits in what is left of its lumen is ${um(G.SECOND)} across), and slivers of others at the back. They are empty because the kidney was washed through and fixed by perfusion, which also holds them wide open. One sliver at the back, at the left end, still holds what looks like a red blood cell; brightness cannot tell it from tissue, so its surface is drawn with the lining. The pores of the endothelium are too fine for this surface. The two arterioles lie outside the block: see ${drawn}.` },
    { id: 'micro-glo-nucleus', name: 'Nucleus of a podocyte', kind: `whole: ${G.NUCLEUS[0]} × ${G.NUCLEUS[1]} × ${G.NUCLEUS[2]} µm`, cls: 'organ', color: [0.3, 0.3, 0.58], ...M('nucleus', 1, 0, 0.2),
      clue: 'The compartment that holds the DNA of one of the wrapping cells. It sits in the cell body, which bulges into the room where the filtrate collects, between two vessels of the tuft.',
      description: `The nucleus in the cell body of a podocyte. The cell body stands clear of the capillaries, in the urinary space; only the cell's arms and foot processes reach the capillary wall. Shown: the one nucleus of this block that annotators of the data set outlined by hand, cut through its middle by the flat right end of the block (the part beyond the cut is left out, so ${G.NUCLEUS[4]} of its ${G.NUCLEUS[3]} µm³ are here). Whole, it measures ${G.NUCLEUS[0]} by ${G.NUCLEUS[1]} by ${um(G.NUCLEUS[2])}. All of it lies inside what the brightness threshold calls tissue. That the cell is a podocyte is our reading of its place, between two capillaries with urinary space round it: the data set names no cell types. Several other nuclei lie in the block; nobody outlined them, so they are not shown apart from the tissue.` },
    { id: 'micro-glo-cut', name: 'Filtration barrier (the wall, cut)', kind: `blood to urinary space: ${G.WALL_NM[1]} to ${nm(G.WALL_NM[3])} where the wall is thin`, cls: 'organ', color: [0.36, 0.26, 0.28], ...M('cut_faces', -1, 0.2, 0.6), open: true,
      clue: 'Three layers that plasma must cross to become urine: a lining full of pores, a sheet of matrix, and the slits between interlocking cell fingers. Together they hold back blood cells and proteins.',
      description: `What lies between the blood and the urinary space: the endothelium of the capillary, full of pores; the basement membrane; and the slits between the foot processes of the podocytes. Size and negative charge keep proteins in, so the filtrate has everything plasma has except cells and proteins. Shown: the flat faces where the limits of the imaged block, and the one cut made here at its right end, pass through tissue. They are not anatomy, but they show the wall in section: thin where it is this barrier, thick where a podocyte's cell body or the stalk between capillaries is cut. Measured in the window, the shortest way from a capillary's lumen to the urinary space is seldom under ${nm(G.WALL_NM[0])} and usually ${G.WALL_NM[1]} to ${nm(G.WALL_NM[3])}: endothelium, basement membrane and the base of the slits together. The three layers have the same grey in the images, so brightness cannot separate them and the face is one colour. ${pct(G.FILTERING)} of the capillary lining has urinary space within 1 µm of it; the rest faces the stalk or a cell body.` },
    { id: 'micro-glo-space', name: 'Urinary space (empty; the bar is drawn)', kind: `${pct(G.SHARE[1])} of the block · bar ${um(G.BAR)}`, cls: 'organ', color: [0.55, 0.55, 0.55], geometry: bar, label: far(bar, 0, 1, 1),
      clue: `The room inside Bowman's capsule that receives the filtrate as it comes through the walls of the tuft. From it the filtrate runs on into the proximal tubule.`,
      description: `The space of Bowman's capsule, between the podocytes on the capillaries and the outer wall of the capsule. Plasma is pushed out of the capillaries into the space of the capsule: about 125 mL a minute from all the nephrons together (the glomerular filtration rate), 180 L a day. Filtration is driven by blood pressure in the capillaries (about 55 mm Hg), opposed by the pressure in the capsule and by the osmotic pull of the plasma proteins. Shown: none of it, for it is empty in the specimen: everything in front of the podocytes, ${pct(G.SHARE[1])} of the block, is urinary space, all of it one connected room. The drawn bar, ${um(G.BAR)} long, hangs in its widest clear place to give the scale. The outer wall of the capsule and the tubule lie outside the block: they are drawn in ${drawn}.` },
  ];
  const facts = [
    `Scale: ${Math.round(U * 1e6).toLocaleString('en')} times life size. The block is ${um(G.BLOCK[0])} long and about ${um(G.BLOCK[1])} square in section; it leans because the microscope's field drifted as it worked through the tissue. A human renal corpuscle is about ${um(G.CORPUSCLE)} across (${drawn}) and a mouse's is smaller, so this is a small piece of one tuft: one capillary along its length, part of a second, and the podocytes round them.`,
    `Real, and a mouse, not a person: the kidney of a ${G.AGE_MONTHS}-month-old laboratory mouse, washed through and fixed by perfusion, stained with osmium, embedded in resin, and imaged by an electron microscope that mills the block away ${nm(G.VOXEL_NM)} at a time (OpenOrganelle data set jrc_mus-kidney-glomerulus-2, open data). The glomerulus is built the same way in mouse and human; the sizes are a mouse's.`,
    'How the surfaces were made: nobody has marked the parts of this data set. The washed-out capillaries and the urinary space are empty resin and bright; all tissue is darker; one brightness threshold, applied by our own program, separates the two, and every surface here is that boundary. Which empty rooms are blood side and which is urinary space we read from the sections (capillaries are lined by a thin endothelium; the urinary space is faced by foot processes). Only the nucleus was outlined by people. Nothing is modelled except the scale bar.',
    `What was changed: the block is cut flat ${um(G.BLOCK[0])} from its left end, through the nucleus, and the remaining ${um(Math.round((26.5 - G.BLOCK[0]) * 10) / 10)} left out; specks, strands and membrane bubbles floating loose in the spaces are removed; the surfaces are lightly blurred and thinned for a phone, so foot processes show as such only in the window. Nothing is thickened or moved. Perfusion holds the capillaries open at the pressure of the fixing fluid, which need not be the pressure of life.`,
    `Measured in this block: tissue ${pct(G.SHARE[0])}, urinary space ${pct(G.SHARE[1])}, blood side ${pct(G.SHARE[2])}; lumen of the large capillary ${G.LUMEN[0]} by ${um(G.LUMEN[1])}; the wall between blood and urinary space usually ${G.WALL_NM[1]} to ${nm(G.WALL_NM[3])} thick where it filters; foot processes most often ${G.FOOT_NM[0]} to ${nm(G.FOOT_NM[1])} wide. Turn the scene to its left end to look down the large capillary, and to its right end for the cut through the nucleus.`,
    `Not in the data, so not shown: the afferent and efferent arterioles, the outer wall of Bowman's capsule, the tubule, the loop of Henle and the collecting duct, which all lie outside so small a block (see ${drawn}); and, within it, the borders between endothelium, basement membrane, podocyte and the mesangial cells of the stalk, the pores of the endothelium, and the slit diaphragm.`,
  ];
  return { parts, facts };
}

export const scene: MicroScene = {
  key: 'glomerulus', title: 'Glomerulus: a real piece', view: [-0.75, 0.3, 1], organ: ['Kidney', 'Kidneys and bladder'], study: ['excretory'], build: glomerulus,
  names: ["Podocytes", "Foot processes (a window at full detail)", "Glomerular capillaries (the blood side)", "Nucleus of a podocyte", "Filtration barrier (the wall, cut)", "Urinary space (empty; the bar is drawn)"],
  of: () => false,
  blurb: 'A piece of a real glomerulus 22 µm long, from electron microscopy of a mouse kidney: a capillary cut open, the podocytes that wrap it with their interlocking foot processes, and the wall between blood and urine in section.',
};
