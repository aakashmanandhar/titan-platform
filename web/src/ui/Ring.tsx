import { useEffect, useState, type ReactNode } from "react";

/**
 * Progress rings with a watch-bezel scale: 60 ticks around the outside, every fifth one longer.
 * Several rings can be nested (outermost first). The fill animates once on mount.
 */
export interface RingSpec { value: number; max: number; color: string; label: string; display?: string }

export function Rings({ rings, size = 200, stroke = 14, gap = 6, center, bezel = true }: {
  rings: RingSpec[]; size?: number; stroke?: number; gap?: number; center?: ReactNode; bezel?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setArmed(true));
    return () => cancelAnimationFrame(r);
  }, []);
  const c = size / 2;
  const bezelW = bezel ? 10 : 0;
  const summary = rings.map((r) => `${r.label}: ${r.display ?? `${Math.round(r.value)} of ${Math.round(r.max)}`}`).join(", ");

  return (
    <div className="rings" style={{ width: size, height: size }} role="img" aria-label={summary}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        {bezel &&
          Array.from({ length: 60 }, (_, i) => {
            const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
            const long = i % 5 === 0;
            const r1 = c - 1;
            const r2 = c - (long ? 7 : 4);
            return (
              <line key={i} x1={c + r1 * Math.cos(a)} y1={c + r1 * Math.sin(a)} x2={c + r2 * Math.cos(a)} y2={c + r2 * Math.sin(a)}
                className={long ? "bezel-tick is-long" : "bezel-tick"} />
            );
          })}
        {rings.map((r, i) => {
          const radius = c - bezelW - stroke / 2 - i * (stroke + gap) - 2;
          const circ = 2 * Math.PI * radius;
          const frac = Math.max(0, Math.min(1, r.max > 0 ? r.value / r.max : 0));
          return (
            <g key={r.label} transform={`rotate(-90 ${c} ${c})`}>
              <circle cx={c} cy={c} r={radius} className="ring-track" strokeWidth={stroke} style={{ stroke: r.color }} />
              <circle cx={c} cy={c} r={radius} className="ring-fill" strokeWidth={stroke} strokeLinecap="round"
                strokeDasharray={circ} strokeDashoffset={armed ? circ * (1 - frac) : circ} style={{ stroke: r.color }} />
            </g>
          );
        })}
      </svg>
      {center && <div className="rings-center">{center}</div>}
    </div>
  );
}

export function RingLegend({ rings }: { rings: RingSpec[] }) {
  return (
    <ul className="ring-legend">
      {rings.map((r) => (
        <li key={r.label}>
          <span className="legend-dot" style={{ background: r.color }} aria-hidden="true" />
          <span className="grow">{r.label}</span>
          <span className="num">{r.display ?? `${Math.round(r.value)} / ${Math.round(r.max)}`}</span>
        </li>
      ))}
    </ul>
  );
}
