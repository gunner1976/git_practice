export const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
export const mmss = (s) => {
  const v = Math.max(0, Math.round(s));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
};
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
export const todayISO = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const STATUS_LABEL = {
  'not started': 'Not started',
  'too early to tell': 'Too early',
  struggling: 'Struggling',
  developing: 'Developing',
  strong: 'Strong',
};
export function Status({ value }) {
  return <span className={`chip status-${value.replace(/ /g, '-')}`}>{STATUS_LABEL[value] ?? value}</span>;
}

export function Bar({ value, target, label }) {
  const w = value == null ? 0 : Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="bar" role="img" aria-label={label ?? `${Math.round(w)}%`}>
      <div className="bar-fill" style={{ width: `${w}%` }} />
      {target != null && <div className="bar-target" style={{ left: `${target * 100}%` }} />}
    </div>
  );
}

export function Card({ title, action, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Tile({ label, value, sub }) {
  return (
    <div className="tile">
      <div className="tile-value">{value}</div>
      <div className="tile-label">{label}</div>
      {sub && <div className="tile-sub">{sub}</div>}
    </div>
  );
}

export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}
