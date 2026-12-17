import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { usePlatform } from "../app/platform";

// Small, dependency-free charts for analytics: one hue per chart (magnitude, not identity), thin marks,
// rounded data ends, a hover/tap tooltip on every mark, and a text alternative for screen readers.

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/* ---------- horizontal bars with an optional target range ---------- */
export function BarList({ rows, max, target, unit = "", label, color = "var(--brand)" }: {
  rows: { label: string; value: number; note?: string }[]; max?: number; target?: [number, number]; unit?: string; label: string; color?: string;
}) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value), target?.[1] ?? 0);
  return (
    <div className="barlist" role="table" aria-label={label}>
      {rows.map((r) => {
        const inTarget = target && r.value >= target[0] && r.value <= target[1];
        return (
          <div key={r.label} className="barlist-row" role="row" title={`${r.label}: ${r.value}${unit}${r.note ? ` (${r.note})` : ""}`}>
            <span className="barlist-label" role="rowheader">{r.label}</span>
            <span className="barlist-track" role="cell" aria-hidden="true">
              {target && <span className="barlist-target" style={{ left: `${(target[0] / top) * 100}%`, width: `${((target[1] - target[0]) / top) * 100}%` }} />}
              <span className="barlist-bar" style={{ transform: `scaleX(${Math.min(1, r.value / top)})`, background: color }} />
            </span>
            <span className="barlist-value num" role="cell">{r.value}{unit}{target && <span className={`barlist-flag ${inTarget ? "t-good" : "muted"}`}>{inTarget ? " ✓" : ""}</span>}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- calendar heatmap: weeks as columns, Monday-Sunday as rows ---------- */
export function Heatmap({ days, label, describe }: {
  days: { day: number; score: number }[]; label: string; describe: (d: { day: number; score: number }) => string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const DAY = 86_400_000;
  const weekday = (d: number) => (new Date(d * DAY).getUTCDay() + 6) % 7;
  const first = days[0]?.day ?? 0;
  const offset = weekday(first);
  const cols = Math.ceil((days.length + offset) / 7);
  const gap = 3;
  const labelW = 28;
  const cell = width ? Math.max(8, Math.min(22, Math.floor((width - labelW - gap * cols) / cols))) : 14;
  const step = (s: number) => (s <= 0 ? 0 : s < 0.35 ? 1 : s < 0.65 ? 2 : s < 0.9 ? 3 : 4);
  const h = 7 * (cell + gap);
  const hov = days.find((d) => d.day === hover);
  return (
    <div className="heatmap" ref={ref}>
      <svg width={labelW + cols * (cell + gap)} height={h} role="img" aria-label={label} onPointerLeave={() => setHover(null)}>
        {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((t, i) => t && <text key={t} x={0} y={i * (cell + gap) + cell / 2} dy="0.32em" className="heatmap-label">{t}</text>)}
        {days.map((d, i) => {
          const idx = i + offset;
          const x = labelW + Math.floor(idx / 7) * (cell + gap);
          const y = (idx % 7) * (cell + gap);
          return (
            <rect key={d.day} x={x} y={y} width={cell} height={cell} rx={3} className={`heat heat-${step(d.score)}${hover === d.day ? " is-hover" : ""}`}
              onPointerEnter={() => setHover(d.day)} onPointerDown={(e: PointerEvent) => { e.preventDefault(); setHover(d.day); }} />
          );
        })}
      </svg>
      <div className="heatmap-foot">
        <span className="small muted" aria-live="polite">{hov ? describe(hov) : "Hover or tap a day for details."}</span>
        <span className="heatmap-scale small muted" aria-hidden="true">Less{[0, 1, 2, 3, 4].map((s) => <i key={s} className={`heat heat-${s}`} />)}More</span>
      </div>
    </div>
  );
}

/* ---------- scatter: many points in one hue, a highlighted subset in the accent ---------- */
export function Scatter({ points, x, y, label, highlight, onPick, height = 280 }: {
  points: { id: string; x: number; y: number; name: string; hot?: boolean }[];
  x: { label: string; format?: (v: number) => string; min?: number; max?: number };
  y: { label: string; format?: (v: number) => string; min?: number; max?: number };
  label: string; highlight?: string; onPick?: (id: string) => void; height?: number;
}) {
  const platform = usePlatform();
  const mobile = platform === "mobile";
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const prev = useRef<string | null>(null);
  const pad = { l: 44, r: 12, t: 10, b: 40 };
  const fx = x.format ?? ((v: number) => String(Math.round(v)));
  const fy = y.format ?? ((v: number) => String(Math.round(v)));
  const geo = useMemo(() => {
    if (!width || !points.length) return null;
    const x0 = x.min ?? Math.min(...points.map((p) => p.x)), x1 = x.max ?? Math.max(...points.map((p) => p.x));
    const y0 = y.min ?? Math.min(...points.map((p) => p.y)), y1 = y.max ?? Math.max(...points.map((p) => p.y));
    const iw = width - pad.l - pad.r, ih = height - pad.t - pad.b;
    const sx = (v: number) => pad.l + ((v - x0) / (x1 - x0 || 1)) * iw;
    const sy = (v: number) => pad.t + ih - ((v - y0) / (y1 - y0 || 1)) * ih;
    const ticks = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
    return { sx, sy, iw, ih, xt: ticks(x0, x1, mobile ? 3 : 5), yt: ticks(y0, y1, mobile ? 3 : 5) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, width, height, mobile]);
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!geo) return;
    const r = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    let best: string | null = null, bd = 24 * 24;
    for (const p of points) {
      const d = (geo.sx(p.x) - mx) ** 2 + (geo.sy(p.y) - my) ** 2;
      if (d < bd) { bd = d; best = p.id; }
    }
    setHover(best);
  };
  const hp = points.find((p) => p.id === hover);
  return (
    <div className="chart scatter" ref={ref} style={{ minHeight: height }}>
      {geo && (
        <svg width={width} height={height} role="img" aria-label={label} onPointerMove={onMove} onPointerDown={(e) => { prev.current = hover; onMove(e); }} onPointerLeave={() => !mobile && setHover(null)}
          onClick={() => { if (hover && (!mobile || prev.current === hover)) onPick?.(hover); }} style={{ cursor: onPick && hover ? "pointer" : undefined }}>
          {geo.yt.map((t) => (
            <g key={t} className="chart-grid"><line x1={pad.l} x2={width - pad.r} y1={geo.sy(t)} y2={geo.sy(t)} /><text x={pad.l - 8} y={geo.sy(t)} dy="0.32em" textAnchor="end">{fy(t)}</text></g>
          ))}
          {geo.xt.map((t) => <text key={t} className="chart-xlabel" x={geo.sx(t)} y={height - 22} textAnchor="middle">{fx(t)}</text>)}
          <text className="chart-xlabel" x={pad.l + geo.iw / 2} y={height - 4} textAnchor="middle">{x.label}</text>
          <g className="scatter-pts">
            {points.filter((p) => !p.hot).map((p) => <circle key={p.id} cx={geo.sx(p.x)} cy={geo.sy(p.y)} r={2.4} />)}
          </g>
          <g className="scatter-hot">
            {points.filter((p) => p.hot).map((p) => <circle key={p.id} cx={geo.sx(p.x)} cy={geo.sy(p.y)} r={4.5} />)}
          </g>
          {hp && <circle className="scatter-ring" cx={geo.sx(hp.x)} cy={geo.sy(hp.y)} r={7} />}
        </svg>
      )}
      {geo && hp && (
        <div className="chart-tip" style={{ left: Math.min(Math.max(geo.sx(hp.x), 110), width - 110), top: Math.max(0, geo.sy(hp.y) - 64) }}>
          <strong>{hp.name}</strong>
          <span className="num">{x.label}: {fx(hp.x)}</span>
          <span className="num">{y.label}: {fy(hp.y)}</span>
          {onPick && <span className="small muted">{mobile ? "Tap again to open" : "Click to open"}</span>}
        </div>
      )}
      <ul className="chart-legend">
        <li><i className="is-dot" style={{ background: "var(--line-strong)" }} />All powders</li>
        {highlight && <li><i className="is-dot" style={{ background: "var(--brand)" }} />{highlight}</li>}
        <li className="muted">{y.label} (vertical)</li>
      </ul>
    </div>
  );
}
