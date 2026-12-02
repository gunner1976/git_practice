// Links into the separate 3D Anatomy Explorer artifact. It opens to a system
// from a plain #name hash (claude.ai keeps only plain hashes).
export const ANATOMY_URL = 'https://claude.ai/artifact/47svBQtmBWDo4EpaBFYkkj';

const LABEL = {
  nervous: 'Nervous', endocrine: 'Endocrine', respiratory: 'Respiratory', circulatory: 'Heart and vessels',
  lymphatic: 'Lymphatic', immune: 'Immune', digestive: 'Digestive', excretory: 'Kidneys',
  reproductive: 'Reproductive', muscular: 'Muscles', skeletal: 'Skeleton', skin: 'Skin',
};

// AAMC content categories that cover organ systems.
const BY_CATEGORY = {
  '2C': ['reproductive'],
  '3A': ['nervous', 'endocrine'],
  '3B': ['respiratory', 'circulatory', 'lymphatic', 'immune', 'digestive', 'excretory', 'reproductive', 'muscular', 'skeletal', 'skin'],
  '4B': ['circulatory'],
  '6A': ['nervous'],
};

export const anatomyFor = (category) => (BY_CATEGORY[category] ?? []).map((s) => ({ id: s, label: LABEL[s], href: `${ANATOMY_URL}#${s}` }));
