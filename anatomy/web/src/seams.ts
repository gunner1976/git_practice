/**
 * Seam test for posed skin. The skin is many patches whose rims meet; in a pose, two vertices of different patches
 * that coincide at rest must still coincide, or a hairline gap shows. Run from the console: `anatomy.seamTest()`.
 * It reports, for the pose on screen, every pair of patches that has come apart by more than `limit` metres.
 */
import type { OrganMesh } from './loader';
import type { Rig } from './motion';

export interface SeamReport { pairs: number; apart: number; worst: { mm: number; count: number; patches: string; at: number[] }[] }

export function seamTest(rig: Rig, skin: OrganMesh[], limit = 0.0008): SeamReport {
  const grid = new Map<string, { mesh: number; now: number[]; wall: number }[]>();
  skin.forEach((m, mesh) => {
    if (/hair|eyebrow|eyelash/i.test(m.userData.organ.name)) return;
    const rest = rig.restOf(m), pos = m.geometry.attributes.position.array as ArrayLike<number>, cls = m.geometry.getAttribute('organ'), moved = rig.isPosed(m);
    for (let i = 0; i < rest.length / 3; i++) {
      const key = `${Math.round(rest[i * 3] * 5000)},${Math.round(rest[i * 3 + 1] * 5000)},${Math.round(rest[i * 3 + 2] * 5000)}`;
      const src = moved ? pos : rest, e = { mesh, now: [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]], wall: Math.round(cls.getX(i) * 255) };
      const l = grid.get(key);
      if (l) l.push(e); else grid.set(key, [e]);
    }
  });
  const worst = new Map<string, { mm: number; count: number; at: number[] }>();
  let pairs = 0, apart = 0;
  for (const l of grid.values()) for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
    if (l[a].mesh === l[b].mesh || l[a].wall !== l[b].wall) continue;
    pairs++;
    const gap = Math.hypot(l[a].now[0] - l[b].now[0], l[a].now[1] - l[b].now[1], l[a].now[2] - l[b].now[2]);
    if (gap < limit) continue;
    apart++;
    const name = [l[a].mesh, l[b].mesh].map((k) => { const o = skin[k].userData.organ; return o.name + (o.side ? `.${o.side}` : ''); }).sort().join(' | ');
    const w = worst.get(name);
    if (!w) worst.set(name, { mm: gap * 1000, count: 1, at: l[a].now.map((x) => +x.toFixed(3)) });
    else { w.count++; if (gap * 1000 > w.mm) { w.mm = gap * 1000; w.at = l[a].now.map((x) => +x.toFixed(3)); } }
  }
  return { pairs, apart, worst: [...worst.entries()].sort((x, y) => y[1].mm - x[1].mm).slice(0, 20).map(([patches, v]) => ({ mm: +v.mm.toFixed(1), count: v.count, patches, at: v.at })) };
}
