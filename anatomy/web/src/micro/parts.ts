// Which scene a structure of the atlas is made of ("Under the microscope: …"): the tests that several scenes' `of` share, so the
// scenes do not claim each other's structures and agree with the zoom ladder's routes (zoom.ts ENTRY; checked by
// scripts/check-zoom.mjs). A structure's own name or any group it is in counts.
type O = { name: string; system: string; tissue: string; parents: string[] };
const named = (o: O, re: RegExp) => re.test(o.name) || o.parents.some((p) => re.test(p));

/** the cerebellum and its lobules, peduncles and white matter (not the spinocerebellar tracts of the cord, nor the tentorium) */
export const cerebellar = (o: O) => o.system === 'nervous' && /^(brain|white_matter)$/.test(o.tissue) && named(o, /(?<!spino)cerebell/i);
/** the grey and white matter of the spinal cord (its nerve roots are nerve) */
export const ofCord = (o: O) => o.system === 'nervous' && o.tissue !== 'nerve' && named(o, /^spinal cord/i);
/** the six-layered cerebral cortex: the gyri, sulci, lobes and poles of the cerebrum */
export const cortical = (o: O) => o.system === 'nervous' && o.tissue === 'brain' && !cerebellar(o) && !ofCord(o)
  && /gyrus|gyri|sulcus|sulci|lobe$|lobule$|insula|cuneus|occipital pole|temporal pole|temporal plane|lat_fis/i.test(o.name);
/** the ventricles and the aqueduct: spaces of CSF, not tissue */
export const csfSpace = (o: O) => o.system === 'nervous' && /^(lateral|third|fourth) ventricle$|^aqueduct of midbrain$/i.test(o.name);
/** the skin of the palm and sole (and the regions of the sole): thick skin */
export const thick = (o: O) => o.system === 'integumentary' && named(o, /^(palm|sole|heel region|palmar surfaces of digits of hand|plantar surfaces of digits of foot)$/i);
