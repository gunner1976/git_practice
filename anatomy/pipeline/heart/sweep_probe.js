// What the heartbeat does, for pericardium.py, from the running app: for every state of the heartbeat, the lattice of each
// of its two fields (and a field's finer lattice over part of its box, where it has one) and the factor each is applied
// with at 201 moments of the beat. Open the app at #circulatory, wait until it has loaded, paste this into the browser's console, and save what it downloads as <work>/fields.json. (fields.ts does the
// same in node, without a browser.) Run pericardium.py with it once: it then keeps what the beat sweeps through as
// pipeline/data/heart_sweep.npz (delete that file to work it out again, e.g. after the heartbeat or the heart changes).
(async () => {
  const A = window.anatomy, m = A.motion, e = m.engine, out = {};
  const b64 = (F) => { let s = ''; const b = new Uint8Array(F.buffer, F.byteOffset, F.byteLength); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const states = m.states();
  for (let st = 0; st < states.length; st++) {
    m.setState(st); m.pause();
    const runs = e.fieldRuns;
    const f = runs.map((run) => ({ lo: run.lo.toArray(), size: run.size.toArray(), dims: run.dims, values: b64(run.values), mask: Array.from(run.mask), ...(run.fine ? { fine: { lo: run.fine.lo.toArray(), size: run.fine.size.toArray(), dims: run.fine.dims, values: b64(run.fine.values) } } : {}) }));
    // each field's factor over the beat: read through the engine at the lattice point where that field moves most
    const fac = runs.map((run) => {
      let best = 0, bi = 0;
      for (let i = 0; i < run.values.length; i += 3) { const a = Math.abs(run.values[i]) + Math.abs(run.values[i + 1]) + Math.abs(run.values[i + 2]); if (a > best) { best = a; bi = i / 3; } }
      const [nx, ny, nz] = run.dims, ix = bi % nx, iy = Math.floor(bi / nx) % ny, iz = Math.floor(bi / (nx * ny));
      const p = new A.THREE.Vector3(run.lo.x + (run.size.x * ix) / (nx - 1), run.lo.y + (run.size.y * iy) / (ny - 1), run.lo.z + (run.size.z * iz) / (nz - 1));
      const v = run.values, c = [0, 1, 2].reduce((a, k) => (Math.abs(v[bi * 3 + k]) > Math.abs(v[bi * 3 + a]) ? k : a), 0);
      const saved = e.fieldRuns, o = new A.THREE.Vector3(), k = [];
      e.fieldRuns = [run];
      for (let i = 0; i <= 200; i++) { e.fieldAt(p, i / 200, o); k.push(o.getComponent(c) / v[bi * 3 + c]); }
      e.fieldRuns = saved;
      return k;
    });
    out[st] = { key: m.state().key, f, fac };
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })); a.download = 'fields.json'; a.click();
})();
