import { useState } from 'react';

// Interactive graphs for the concepts that are easiest to understand by moving them.
// Drawn at phone size (400 × 260) and scaled up on bigger screens.
const VW = 400, VH = 260, L = 44, R = 14, T = 16, B = 38;
const sx = (x, [a, b]) => L + ((x - a) / (b - a)) * (VW - L - R);
const sy = (y, [a, b]) => VH - B - ((y - a) / (b - a)) * (VH - T - B);
const path = (pts, xd, yd) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x, xd).toFixed(1)} ${sy(Math.max(yd[0], Math.min(yd[1], y)), yd).toFixed(1)}`).join('');
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

function Axes({ xd, yd, xt, yt, xLabel, yLabel }) {
  return (
    <g className="gx-axes">
      {yt.map((v) => <g key={`y${v}`}><line x1={L} x2={VW - R} y1={sy(v, yd)} y2={sy(v, yd)} className="gx-grid" /><text x={L - 6} y={sy(v, yd) + 4} textAnchor="end">{v}</text></g>)}
      {xt.map((v) => <text key={`x${v}`} x={sx(v, xd)} y={VH - B + 16} textAnchor="middle">{v}</text>)}
      <line x1={L} x2={VW - R} y1={VH - B} y2={VH - B} className="gx-axis" />
      <line x1={L} x2={L} y1={T} y2={VH - B} className="gx-axis" />
      <text x={(L + VW - R) / 2} y={VH - 4} textAnchor="middle" className="gx-title">{xLabel}</text>
      <text x={12} y={(T + VH - B) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(T + VH - B) / 2})`} className="gx-title">{yLabel}</text>
    </g>
  );
}

function Chips({ options, value, onChange, multi }) {
  return (
    <div className="gx-chips">
      {options.map(([id, label]) => {
        const on = multi ? value.includes(id) : value === id;
        return <button key={id} className={on ? 'on' : ''} aria-pressed={on} onClick={() => onChange(multi ? (on ? value.filter((v) => v !== id) : [...value, id]) : id)}>{label}</button>;
      })}
    </div>
  );
}

// ---------------- Enzyme kinetics ----------------
export function EnzymeGraph() {
  const [type, setType] = useState('competitive');
  const [amount, setAmount] = useState(1);
  const [lb, setLb] = useState(false);
  const Vmax = 100, Km = 2;
  const f = 1 + amount; // (1 + [I]/Ki)
  const app = type === 'competitive' ? { V: Vmax, K: Km * f } : type === 'noncompetitive' ? { V: Vmax / f, K: Km } : type === 'uncompetitive' ? { V: Vmax / f, K: Km / f } : { V: Vmax, K: Km };
  const mm = (V, K) => (s) => (V * s) / (K + s);
  const xd = lb ? [-1.2, 2] : [0, 20], yd = lb ? [0, 0.08] : [0, 110];
  const curve = (V, K) => (lb ? range(-1 / K, 2, 60).map((x) => [x, (K / V) * x + 1 / V]) : range(0, 20, 80).map((s) => [s, mm(V, K)(s)]));
  const note = { none: 'No inhibitor: the reference curve.', competitive: 'Competitive: Km rises, Vmax unchanged. Enough substrate outcompetes the inhibitor.', noncompetitive: 'Noncompetitive: Vmax falls, Km unchanged. Adding substrate can’t rescue it.', uncompetitive: 'Uncompetitive: Vmax and Km both fall by the same factor. The inhibitor binds only the enzyme–substrate complex.' }[type];
  return (
    <figure className="graph">
      <figcaption className="diagram-title">How each inhibitor changes Km and Vmax</figcaption>
      <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label="Enzyme kinetics graph">
        <Axes xd={xd} yd={yd} xt={lb ? [-1, 0, 1, 2] : [0, 5, 10, 15, 20]} yt={lb ? [0, 0.02, 0.04, 0.06, 0.08] : [0, 50, 100]} xLabel={lb ? '1 / [S]' : '[S] (mM)'} yLabel={lb ? '1 / v' : 'Rate v'} />
        {lb && <line x1={sx(0, xd)} x2={sx(0, xd)} y1={T} y2={VH - B} className="gx-axis" />}
        <path d={path(curve(Vmax, Km), xd, yd)} className="gx-ref" />
        {type !== 'none' && <path d={path(curve(app.V, app.K), xd, yd)} className="gx-line" />}
        {!lb && <>
          <line x1={L} x2={VW - R} y1={sy(app.V, yd)} y2={sy(app.V, yd)} className="gx-mark" />
          <text x={VW - R - 4} y={sy(app.V, yd) - 5} textAnchor="end" className="gx-note">Vmax {app.V.toFixed(0)}</text>
          <line x1={sx(app.K, xd)} x2={sx(app.K, xd)} y1={sy(app.V / 2, yd)} y2={VH - B} className="gx-mark" />
          <circle cx={sx(app.K, xd)} cy={sy(app.V / 2, yd)} r="4" className="gx-dot" />
          <text x={sx(app.K, xd) + 6} y={VH - B - 6} className="gx-note">Km {app.K.toFixed(1)}</text>
        </>}
        {lb && <text x={L + 6} y={T + 12} className="gx-note">x-intercept −1/Km · y-intercept 1/Vmax</text>}
      </svg>
      <Chips options={[['none', 'None'], ['competitive', 'Competitive'], ['noncompetitive', 'Noncompetitive'], ['uncompetitive', 'Uncompetitive']]} value={type} onChange={setType} />
      <label className="gx-slider"><span>Inhibitor amount</span><input type="range" min="0" max="3" step="0.25" value={amount} onChange={(e) => setAmount(Number(e.target.value))} /></label>
      <label className="gx-toggle"><input type="checkbox" checked={lb} onChange={(e) => setLb(e.target.checked)} /> Show as a Lineweaver–Burk plot</label>
      <p className="graph-note">{note}</p>
    </figure>
  );
}

// ---------------- Oxygen–hemoglobin curve ----------------
export function OxygenGraph() {
  const [factors, setFactors] = useState(['co2']);
  const [fetal, setFetal] = useState(false);
  const [myo, setMyo] = useState(false);
  const base = 26.8, n = 2.7;
  let p50 = base;
  if (factors.includes('co2')) p50 += 4;
  if (factors.includes('acid')) p50 += 4;
  if (factors.includes('heat')) p50 += 3;
  if (factors.includes('bpg')) p50 += 4;
  if (factors.includes('alk')) p50 -= 4;
  if (factors.includes('cold')) p50 -= 3;
  if (fetal) p50 -= 7;
  const co = factors.includes('co');
  if (co) p50 -= 6;
  const sat = (P, h = p50, cap = co ? 55 : 100) => (cap * P ** n) / (h ** n + P ** n);
  const xd = [0, 100], yd = [0, 100];
  const unloaded = sat(100) - sat(40);
  const right = p50 > base + 0.5, left = p50 < base - 0.5;
  return (
    <figure className="graph">
      <figcaption className="diagram-title">A right shift helps hemoglobin unload oxygen in tissues</figcaption>
      <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label="Oxygen hemoglobin dissociation curve">
        <Axes xd={xd} yd={yd} xt={[0, 20, 40, 60, 80, 100]} yt={[0, 50, 100]} xLabel="PO₂ (mmHg)" yLabel="Hb saturation %" />
        <line x1={sx(40, xd)} x2={sx(40, xd)} y1={T} y2={VH - B} className="gx-mark" /><text x={sx(40, xd) + 4} y={T + 10} className="gx-note">tissues</text>
        <line x1={sx(100, xd) - 1} x2={sx(100, xd) - 1} y1={T} y2={VH - B} className="gx-mark" /><text x={sx(100, xd) - 6} y={T + 10} textAnchor="end" className="gx-note">lungs</text>
        <path d={path(range(0, 100, 100).map((P) => [P, sat(P, base, 100)]), xd, yd)} className="gx-ref" />
        {myo && <path d={path(range(0, 100, 100).map((P) => [P, (100 * P) / (2.8 + P)]), xd, yd)} className="gx-alt" />}
        <path d={path(range(0, 100, 100).map((P) => [P, sat(P)]), xd, yd)} className="gx-line" />
        <circle cx={sx(p50, xd)} cy={sy(sat(p50), yd)} r="4" className="gx-dot" />
        <text x={sx(p50, xd) + 7} y={sy(sat(p50), yd) + 14} className="gx-note">P50 {p50.toFixed(0)}</text>
      </svg>
      <Chips multi options={[['co2', '↑ CO₂'], ['acid', '↓ pH'], ['heat', '↑ Temp'], ['bpg', '↑ 2,3-BPG'], ['alk', '↑ pH'], ['cold', '↓ Temp'], ['co', 'Carbon monoxide']]} value={factors} onChange={setFactors} />
      <label className="gx-toggle"><input type="checkbox" checked={fetal} onChange={(e) => setFetal(e.target.checked)} /> Fetal hemoglobin</label>
      <label className="gx-toggle"><input type="checkbox" checked={myo} onChange={(e) => setMyo(e.target.checked)} /> Compare myoglobin</label>
      <p className="graph-note">
        {right ? 'Shifted right: lower affinity, so more O₂ is released in active tissues (the Bohr effect). ' : left ? 'Shifted left: higher affinity, so O₂ is held more tightly and released less. ' : 'Normal curve. '}
        From lungs to tissues this curve unloads about <b>{unloaded.toFixed(0)}%</b> saturation.{co ? ' Carbon monoxide takes binding sites and makes the rest hold O₂ tighter.' : ''}
      </p>
    </figure>
  );
}

// ---------------- Action potential ----------------
const AP_STEPS = [
  { t: [0, 1], title: 'Resting', na: 'closed', k: 'leak', text: 'At about −70 mV. The Na⁺/K⁺ pump keeps Na⁺ outside and K⁺ inside; K⁺ leak channels set the resting potential.' },
  { t: [1, 1.5], title: 'Reaching threshold', na: 'some open', k: 'leak', text: 'A stimulus depolarizes the membrane to about −55 mV, the threshold. Below it, nothing fires: all or none.' },
  { t: [1.5, 2], title: 'Depolarization', na: 'open', k: 'closed', text: 'Voltage-gated Na⁺ channels open and Na⁺ rushes in, driving the membrane toward +35 mV.' },
  { t: [2, 3], title: 'Repolarization', na: 'inactivated', k: 'open', text: 'Na⁺ channels inactivate and voltage-gated K⁺ channels open; K⁺ flows out and the inside turns negative again. Inactivated Na⁺ channels cause the absolute refractory period.' },
  { t: [3, 4], title: 'Hyperpolarization', na: 'closed (resetting)', k: 'closing slowly', text: 'K⁺ channels close slowly, so the potential undershoots to about −80 mV: the relative refractory period, when only a stronger stimulus can fire.' },
  { t: [4, 5], title: 'Back to rest', na: 'closed', k: 'leak', text: 'Leak channels and the pump restore −70 mV, ready for the next signal.' },
];
const ap = (t) => {
  if (t < 1) return -70;
  if (t < 1.5) return -70 + (t - 1) * 30;
  if (t < 2) return -55 + ((t - 1.5) / 0.5) ** 1.4 * 90;
  if (t < 3) return 35 - ((t - 2) / 1) * 115;
  if (t < 3.5) return -80 + (t - 3) * 0;
  if (t < 5) return -80 + (1 - Math.exp(-(t - 3.5) * 3)) * 10;
  return -70;
};
export function ActionPotentialGraph() {
  const [i, setI] = useState(0);
  const s = AP_STEPS[i];
  const xd = [0, 5], yd = [-90, 45];
  const pts = range(0, 5, 200).map((t) => [t, ap(t)]);
  const seg = pts.filter(([t]) => t >= s.t[0] && t <= s.t[1]);
  return (
    <figure className="graph">
      <figcaption className="diagram-title">An action potential is a sodium rush in, then a potassium rush out</figcaption>
      <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label="Action potential graph">
        <Axes xd={xd} yd={yd} xt={[0, 1, 2, 3, 4, 5]} yt={[-80, -55, 0, 35]} xLabel="Time (ms)" yLabel="Membrane potential (mV)" />
        <line x1={L} x2={VW - R} y1={sy(-55, yd)} y2={sy(-55, yd)} className="gx-mark" /><text x={VW - R - 4} y={sy(-55, yd) - 5} textAnchor="end" className="gx-note">threshold</text>
        <path d={path(pts, xd, yd)} className="gx-ref" />
        <path d={path(seg, xd, yd)} className="gx-line thick" />
      </svg>
      <div className="channels">
        <span><b>Na⁺ channels</b>{s.na}</span>
        <span><b>K⁺ channels</b>{s.k}</span>
      </div>
      <div className="diagram-panel"><b>{i + 1}. {s.title}</b><p>{s.text}</p></div>
      <div className="diagram-controls">
        <button className="btn" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}>Back</button>
        <div className="dots">{AP_STEPS.map((_, j) => <button key={j} className={j === i ? 'on' : ''} onClick={() => setI(j)} aria-label={`Phase ${j + 1}`} />)}</div>
        <button className="btn primary" onClick={() => setI((i + 1) % AP_STEPS.length)}>{i === AP_STEPS.length - 1 ? 'Again' : 'Next'}</button>
      </div>
    </figure>
  );
}

// ---------------- Titration ----------------
export function TitrationGraph() {
  const [pKa, setPKa] = useState(4.8);
  const [strong, setStrong] = useState(false);
  const Ca = 0.1, Va = 25, Cb = 0.1, Veq = (Ca * Va) / Cb;
  const pH = (V) => {
    const nA = Ca * Va, nB = Cb * V, Vt = Va + V;
    if (strong) {
      if (nB < nA - 1e-9) return -Math.log10((nA - nB) / Vt);
      if (nB > nA + 1e-9) return 14 + Math.log10((nB - nA) / Vt);
      return 7;
    }
    if (V === 0) return 0.5 * (pKa - Math.log10(Ca));
    if (nB < nA - 1e-6) return pKa + Math.log10(nB / (nA - nB));
    if (Math.abs(nB - nA) < 1e-6) return 14 - 0.5 * ((14 - pKa) - Math.log10(nA / Vt));
    return 14 + Math.log10((nB - nA) / Vt);
  };
  const xd = [0, 50], yd = [0, 14];
  const pts = range(0, 50, 250).map((V) => [V, Math.max(0, Math.min(14, pH(V)))]);
  const eqpH = pH(Veq);
  return (
    <figure className="graph">
      <figcaption className="diagram-title">At the half-equivalence point, pH equals pKa</figcaption>
      <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label="Titration curve">
        <Axes xd={xd} yd={yd} xt={[0, 12.5, 25, 37.5, 50]} yt={[0, 7, 14]} xLabel="NaOH added (mL)" yLabel="pH" />
        {!strong && <rect x={sx(Veq * 0.1, xd)} y={T} width={sx(Veq * 0.9, xd) - sx(Veq * 0.1, xd)} height={VH - T - B} className="gx-band" />}
        {!strong && <text x={sx(Veq / 2, xd)} y={T + 12} textAnchor="middle" className="gx-note">buffer region</text>}
        <path d={path(pts, xd, yd)} className="gx-line" />
        {!strong && <><circle cx={sx(Veq / 2, xd)} cy={sy(pKa, yd)} r="4" className="gx-dot" /><text x={sx(Veq / 2, xd) + 7} y={sy(pKa, yd) + 14} className="gx-note">pH = pKa {pKa.toFixed(1)}</text></>}
        <circle cx={sx(Veq, xd)} cy={sy(eqpH, yd)} r="4" className="gx-dot" />
        <text x={sx(Veq, xd) + 7} y={sy(eqpH, yd) + 4} className="gx-note">equivalence pH {eqpH.toFixed(1)}</text>
      </svg>
      <Chips options={[['weak', 'Weak acid'], ['strong', 'Strong acid']]} value={strong ? 'strong' : 'weak'} onChange={(v) => setStrong(v === 'strong')} />
      {!strong && <label className="gx-slider"><span>pKa {pKa.toFixed(1)}</span><input type="range" min="3" max="9" step="0.1" value={pKa} onChange={(e) => setPKa(Number(e.target.value))} /></label>}
      <p className="graph-note">{strong ? 'A strong acid with a strong base reaches equivalence at pH 7, with a long, steep jump.' : 'A weak acid’s equivalence point is basic because its conjugate base pulls H⁺ from water. The flat buffer region is centred on pKa, where acid and conjugate base are equal.'}</p>
    </figure>
  );
}

export const GRAPHS_BY_CATEGORY = {
  '1A': [EnzymeGraph], '5E': [EnzymeGraph],
  '3B': [OxygenGraph], '4B': [OxygenGraph],
  '3A': [ActionPotentialGraph], '4C': [ActionPotentialGraph],
  '5A': [TitrationGraph],
};
