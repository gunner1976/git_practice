/**
 * The Hodgkin-Huxley model of the squid giant axon's membrane, integrated here (our own implementation, fourth-order
 * Runge-Kutta). Source of the equations and constants: Hodgkin AL, Huxley AF (1952) A quantitative description of
 * membrane current and its application to conduction and excitation in nerve. J Physiol 117:500-544
 * (https://doi.org/10.1113/jphysiol.1952.sp004764); checked against the curated CellML encoding of the paper in the
 * Physiome Model Repository, licensed CC BY 3.0 (https://models.physiomeproject.org/exposure/5d116522c3b43ccaeb87a1ed10139016/hodgkin_huxley_1952.cellml).
 *
 * The paper writes everything as the displacement from the resting potential (it took depolarization as negative; here u has depolarization positive, in the
 * modern sign convention), so where rest lies is a choice: `REST` puts it at the textbook's -70 mV. The rates are those
 * of the squid axon at 6.3 °C, the temperature of the experiments; they are not scaled to a human axon at 37 °C (the
 * squid model warmed that far with the usual Q10 of 3 no longer fires: see `hhFiresAt`).
 */
export const HH = {
  /** maximum conductances, mS/cm². measured: gNa 120, gK 36, gL 0.3 (Hodgkin and Huxley 1952, Table 3; CellML encoding, CC BY 3.0) */
  G_NA: 120, G_K: 36, G_L: 0.3,
  /** equilibrium potentials as displacements from rest, mV. measured: Na +115, K -12 (measured, representative values); leak +10.613 (chosen by HH so that the resting ionic current is zero) (same) */
  E_NA: 115, E_K: -12, E_L: 10.613,
  /** membrane capacitance, µF/cm². measured: 1 (same) */
  CM: 1,
  /** the temperature the rates are for, °C, and their Q10. measured: 6.3 °C; Q10 of 3 (same paper, the factor φ) */
  T_BASE: 6.3, Q10: 3,
  /** where rest is put, mV: a choice (the model gives only displacements from rest). Drawn from the textbook value: -70 mV (OpenStax Anatomy and Physiology 2e, 12.4) */
  REST_DRAWN: -70,
};

/** the opening and closing rates (per ms) at a displacement u (mV) from rest, at 6.3 °C */
function rates(u: number): [number, number, number, number, number, number] {
  const am = Math.abs(25 - u) < 1e-6 ? 1 : (0.1 * (25 - u)) / (Math.exp((25 - u) / 10) - 1);
  const an = Math.abs(10 - u) < 1e-6 ? 0.1 : (0.01 * (10 - u)) / (Math.exp((10 - u) / 10) - 1);
  return [am, 4 * Math.exp(-u / 18), 0.07 * Math.exp(-u / 20), 1 / (Math.exp((30 - u) / 10) + 1), an, 0.125 * Math.exp(-u / 80)];
}

export interface HHRun {
  /** time (ms), membrane potential (mV, with rest at HH.REST_DRAWN), conductances (mS/cm²) and gates, one sample a step */
  t: number[]; v: number[]; gNa: number[]; gK: number[]; m: number[]; h: number[]; n: number[];
}
/** where a run starts: the time (ms), the potential (mV) and the three gates */
export interface HHStart { t: number; v: number; m: number; h: number; n: number }
/** Integrate for `tmax` ms with an injected current `I(t)` (µA/cm², inward positive here: it depolarizes), from rest or
 *  from `start` (a moment of an earlier run: `hhAt`). */
export function hhRun(I: (t: number) => number, tmax: number, dt = 0.01, celsius = HH.T_BASE, start?: HHStart): HHRun {
  const phi = HH.Q10 ** ((celsius - HH.T_BASE) / 10), r0 = rates(0), t0 = start?.t ?? 0;
  let u = start ? start.v - HH.REST_DRAWN : 0, m = start?.m ?? r0[0] / (r0[0] + r0[1]), h = start?.h ?? r0[2] / (r0[2] + r0[3]), n = start?.n ?? r0[4] / (r0[4] + r0[5]);
  const out: HHRun = { t: [], v: [], gNa: [], gK: [], m: [], h: [], n: [] };
  const f = (t: number, u: number, m: number, h: number, n: number) => {
    const r = rates(u);
    return [(I(t) - HH.G_NA * m ** 3 * h * (u - HH.E_NA) - HH.G_K * n ** 4 * (u - HH.E_K) - HH.G_L * (u - HH.E_L)) / HH.CM,
      phi * (r[0] * (1 - m) - r[1] * m), phi * (r[2] * (1 - h) - r[3] * h), phi * (r[4] * (1 - n) - r[5] * n)];
  };
  const steps = Math.round((tmax - t0) / dt);
  for (let i = 0; i <= steps; i++) {
    const t = t0 + i * dt;
    out.t.push(t); out.v.push(u + HH.REST_DRAWN); out.gNa.push(HH.G_NA * m ** 3 * h); out.gK.push(HH.G_K * n ** 4); out.m.push(m); out.h.push(h); out.n.push(n);
    const a = f(t, u, m, h, n), b = f(t + dt / 2, u + (dt / 2) * a[0], m + (dt / 2) * a[1], h + (dt / 2) * a[2], n + (dt / 2) * a[3]);
    const c = f(t + dt / 2, u + (dt / 2) * b[0], m + (dt / 2) * b[1], h + (dt / 2) * b[2], n + (dt / 2) * b[3]), d = f(t + dt, u + dt * c[0], m + dt * c[1], h + dt * c[2], n + dt * c[3]);
    u += (dt / 6) * (a[0] + 2 * b[0] + 2 * c[0] + d[0]); m += (dt / 6) * (a[1] + 2 * b[1] + 2 * c[1] + d[1]);
    h += (dt / 6) * (a[2] + 2 * b[2] + 2 * c[2] + d[2]); n += (dt / 6) * (a[3] + 2 * b[3] + 2 * c[3] + d[3]);
  }
  return out;
}
/** a rectangular pulse of current */
export const pulse = (t0: number, width: number, amp: number) => (t: number) => (t >= t0 && t < t0 + width ? amp : 0);
/** the times (ms) of the spikes in a run: peaks above 0 mV after `after` */
export function spikes(r: HHRun, after = -1): number[] {
  const out: number[] = [];
  for (let i = 1; i < r.v.length - 1; i++) if (r.t[i] > after && r.v[i] > 0 && r.v[i] >= r.v[i - 1] && r.v[i] > r.v[i + 1]) out.push(r.t[i]);
  return out;
}
/** the smallest amplitude (µA/cm²) of a pulse that fires, found by halving, below `hi` (or Infinity if `hi` does not) */
export function threshold(fires: (amp: number) => boolean, hi: number, steps = 16): number {
  if (!fires(hi)) return Infinity;
  let lo = 0;
  for (let k = 0; k < steps; k++) { const a = (lo + hi) / 2; if (fires(a)) hi = a; else lo = a; }
  return hi;
}
/** does the model still fire (a peak above 0 mV) at this temperature, for a strong brief pulse? */
export const hhFiresAt = (celsius: number) => spikes(hhRun(pulse(1, 0.5, 40), 10, 0.002, celsius)).length > 0;
/** the state of a run at its sample nearest a time, to start another run from */
export function hhAt(r: HHRun, t: number): HHStart {
  let i = 0; while (i < r.t.length - 1 && r.t[i + 1] <= t + 1e-9) i++;
  return { t: r.t[i], v: r.v[i], m: r.m[i], h: r.h[i], n: r.n[i] };
}
