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

export function Stat({ label, value, sub }) {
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

// ---------------------------------------------------------------------------
// App building blocks
// ---------------------------------------------------------------------------

// A small, consistent icon set (24px grid, 2px strokes).
const PATHS = {
  today: 'M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M17.7 6.3l1.4-1.4M4.9 19.1l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  practice: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  listen: 'M3 18v-6a9 9 0 0 1 18 0v6M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z',
  progress: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  plan: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  back: 'M15 18l-6-6 6-6',
  chevron: 'M9 18l6-6-6-6',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  redo: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  run: 'M13 4a2 2 0 1 0 4 0 2 2 0 0 0-4 0M7 21l3-6 3 2v5M10 15l1-6 4 3 3-1M8 9l3-1',
  mic: 'M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8',
  flame: 'M12 22c4 0 7-3 7-7 0-3-2-6-4-8 0 3-2 4-3 4 0-3-1-6-4-9 0 4-3 6-3 11 0 5 3 9 7 9z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3',
  flask: 'M9 3h6M10 3v6L4 19a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-10V3',
  brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1',
  dna: 'M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12M8 7h8M8 17h8',
  check: 'M5 12l5 5L20 7',
  apply: 'M9 3h6v3H9zM7 4.5H5V21h14V4.5h-2M8.5 12.5l2.5 2.5 4.5-4.5',
};
export function Icon({ name, size = 22, stroke = 2 }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

// A big tappable action with an icon badge.
export function Tile({ icon, title, sub, onClick, tone = 'blue', badge, disabled, wide }) {
  return (
    <button className={`tile-btn tone-${tone} ${wide ? 'wide' : ''}`} onClick={onClick} disabled={disabled}>
      <span className="tile-icon"><Icon name={icon} /></span>
      <span className="tile-text">
        <b>{title}</b>
        {sub && <span>{sub}</span>}
      </span>
      {badge ? <span className="count-badge">{badge}</span> : null}
    </button>
  );
}

// A grouped-list row (iOS settings style).
export function Row({ icon, tone = 'blue', title, sub, right, onClick, children }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`row ${onClick ? 'tappable' : ''}`} onClick={onClick}>
      {icon && <span className={`row-icon tone-${tone}`}><Icon name={icon} size={18} /></span>}
      <span className="row-main">
        <span className="row-title">{title}</span>
        {sub && <span className="row-sub">{sub}</span>}
        {children}
      </span>
      {right != null && <span className="row-right">{right}</span>}
      {onClick && <span className="row-chev"><Icon name="chevron" size={18} /></span>}
    </Tag>
  );
}

export function Group({ title, children, action }) {
  return (
    <section className="group">
      {(title || action) && <div className="group-head"><h2>{title}</h2>{action}</div>}
      <div className="group-body">{children}</div>
    </section>
  );
}

// Progress ring: value 0–1.
export function Ring({ value, size = 64, label }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label ?? `${Math.round(v * 100)}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ring-track)" strokeWidth="8" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round"
        strokeDasharray={`${c * v} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  );
}
