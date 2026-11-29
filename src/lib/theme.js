// Personal look: colour palette and text size, applied as CSS variables.
export const PALETTES = [
  { id: 'ocean', name: 'Ocean', accent: '#3051d3', hero: '#1f2c78', accentDark: '#7d95ff', heroDark: '#18225f' },
  { id: 'forest', name: 'Forest', accent: '#1d7f57', hero: '#14402f', accentDark: '#4fcf96', heroDark: '#103326' },
  { id: 'sunset', name: 'Sunset', accent: '#d2502f', hero: '#4a1f1a', accentDark: '#ff8a6b', heroDark: '#3a1712' },
  { id: 'berry', name: 'Berry', accent: '#b0306f', hero: '#3d1230', accentDark: '#f47cb3', heroDark: '#311026' },
  { id: 'teal', name: 'Lagoon', accent: '#0f7f8c', hero: '#0d3a42', accentDark: '#4fd0dc', heroDark: '#0a2e34' },
  { id: 'graphite', name: 'Graphite', accent: '#3d4b5f', hero: '#1b222c', accentDark: '#a9b8cc', heroDark: '#151a22' },
  { id: 'amber', name: 'Amber', accent: '#b5670a', hero: '#3d2608', accentDark: '#f0b04f', heroDark: '#302006' },
  { id: 'iris', name: 'Iris', accent: '#5b47c9', hero: '#241a5c', accentDark: '#a597ff', heroDark: '#1d1549' },
];
export const TEXT_SIZES = [
  { id: 'small', name: 'Small', scale: '93%' },
  { id: 'default', name: 'Default', scale: '100%' },
  { id: 'large', name: 'Large', scale: '110%' },
  { id: 'xl', name: 'Extra large', scale: '120%' },
];

export function applyLook({ palette, textSize } = {}) {
  const root = document.documentElement;
  const p = PALETTES.find((x) => x.id === palette) ?? PALETTES[0];
  root.style.setProperty('--p-accent', p.accent);
  root.style.setProperty('--p-hero', p.hero);
  root.style.setProperty('--p-accent-dark', p.accentDark);
  root.style.setProperty('--p-hero-dark', p.heroDark);
  const t = TEXT_SIZES.find((x) => x.id === textSize) ?? TEXT_SIZES[1];
  root.style.setProperty('--text-scale', t.scale);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', p.hero);
}
