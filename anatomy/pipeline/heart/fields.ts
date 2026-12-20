// What the heartbeat does, for pericardium.py, without a browser: builds the app's own heartbeat (web/src/bodymotion/
// heartbeat.ts) in node from the exported meshes, as the app builds it, and writes the lattice of each of its two fields
// (with a field's finer lattice inside part of its box, where it has one) and the factor each is applied with at 201
// moments of every state, in the format of sweep_probe.js.
//   node --experimental-strip-types fields.ts <work>/heart.json <work>/names.json <work>/sac.json <work>/fields.json
// heart.json: `node scripts/export-meshes.mjs heart` (every structure in heart.glb); names.json: {zid: {name, parents}} for
// those structures (from the manifest); sac.json: {pericardium: {v, t}}, the sac the heart is held in (the installed one:
// `node scripts/export-meshes.mjs pericardium <out> pericardium`). The heartbeat reads the sac's floor and rims, and the
// sac is drawn round what the beat sweeps through, so the two are worked out in turn (README, "The pericardium").
import { readFileSync, writeFileSync } from 'node:fs';
const { heartbeat } = await import('../../web/src/bodymotion/heartbeat.ts');
const [heartFile, namesFile, sacFile, out] = process.argv.slice(2);
const H = JSON.parse(readFileSync(heartFile, 'utf8')), N = JSON.parse(readFileSync(namesFile, 'utf8'));
H.pericardium = JSON.parse(readFileSync(sacFile, 'utf8')).pericardium; N.pericardium = { name: 'Pericardium', parents: ['Pericardium.g'] };
const match = (ref: string) => Object.keys(H).filter((k) => N[k] && (ref.endsWith('.g') ? N[k].parents.includes(ref) : N[k].name === ref));
const ctx = {
  sex: 'm',
  points(ref: string, max?: number) { const all: number[] = []; for (const k of match(ref)) all.push(...H[k].v); const n = all.length / 3, step = max ? Math.max(1, Math.floor(n / max)) : 1, o: number[] = []; for (let i = 0; i < n; i++) if (i % step === 0) o.push(all[i * 3], all[i * 3 + 1], all[i * 3 + 2]); return Float32Array.from(o); },
  surfaces(ref: string) { return match(ref).map((k) => ({ positions: Float32Array.from(H[k].v), index: H[k].t })); },
};
const states = heartbeat.build(ctx);
if (!states) throw new Error('the heartbeat could not be built from these meshes');
const at = (c: number[], x: number) => { const n = c.length, f = Math.min(1, Math.max(0, x)) * (n - 1), i = Math.min(n - 2, Math.floor(f)); return c[i] + (c[i + 1] - c[i]) * (f - i); };
const b64 = (F: Float32Array) => Buffer.from(F.buffer, F.byteOffset, F.byteLength).toString('base64');
const res: Record<string, unknown> = {};
states.forEach((s: any, st: number) => {
  const fr = s.motion.tracks.filter((t: any) => t.kind === 'field');
  if (!fr.length) return;
  const lat = (box: number[][], dims: number[], values: ArrayLike<number>) => { const lo = box[0].map((v: number, a: number) => Math.min(v, box[1][a])), hi = box[0].map((v: number, a: number) => Math.max(v, box[1][a])); return { lo, size: hi.map((v: number, a: number) => v - lo[a]), dims, values: b64(Float32Array.from(values)) }; };
  res[st] = { key: s.key, f: fr.map((t: any) => ({ ...lat(t.box, t.dims, t.values), ...(t.fine ? { fine: lat(t.fine.box, t.fine.dims, t.fine.values) } : {}) })),
    fac: fr.map((t: any) => Array.from({ length: 201 }, (_, i) => at(t.curve, i / 200))) };
});
writeFileSync(out, JSON.stringify(res));
console.log('states with a moving heart:', Object.values(res).map((o: any) => o.key).join(' '));
