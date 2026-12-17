import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { usePlatform } from "../app/platform";

// Dependency-free SVG charts. Web: hover crosshair + tooltip, 5-7 ticks. Mobile: tap to inspect, 3 ticks.

export interface Point { x: number; y: number }
export interface Series { label: string; color: string; points: Point[]; area?: boolean; dashed?: boolean; dots?: boolean }
export interface Range { label: string; color: string; lo: Point[]; hi: Point[] }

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

function niceTicks(min: number, max: number, count: number) {
  if (min === max) return [min];
  const span = max - min;
  const step0 = span / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

export function LineChart({ series, ranges = [], height = 220, yFormat = (v) => String(Math.round(v)), xFormat = (v) => String(v), band, label, yPad = 0.08, xTitle }: {
  series: Series[]; ranges?: Range[]; height?: number; yFormat?: (v: number) => string; xFormat?: (v: number) => string;
  band?: { y0: number; y1: number; label: string }; label: string; yPad?: number; xTitle?: string;
}) {
  const platform = usePlatform();
  const mobile = platform === "mobile";
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: mobile ? 40 : 48, r: 12, t: 12, b: 28 };

  const all = series.flatMap((s) => s.points).concat(ranges.flatMap((r) => [...r.lo, ...r.hi]));
  const geo = useMemo(() => {
    if (!all.length || !width) return null;
    const xs = all.map((p) => p.x);
    const ys = all.map((p) => p.y).concat(band ? [band.y0, band.y1] : []);
    let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    const span = y1 - y0 || Math.abs(y1) || 1;
    y0 -= span * yPad;
    y1 += span * yPad;
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const iw = width - pad.l - pad.r;
    const ih = height - pad.t - pad.b;
    const sx = (x: number) => pad.l + (x1 === x0 ? iw / 2 : ((x - x0) / (x1 - x0)) * iw);
    const sy = (y: number) => pad.t + ih - ((y - y0) / (y1 - y0)) * ih;
    const yt = niceTicks(y0, y1, mobile ? 3 : 5);
    const xCount = mobile ? 3 : Math.min(7, Math.max(2, Math.floor(iw / 110)));
    const uniq = [...new Set(xs)].sort((a, b) => a - b);
    const xt = uniq.length <= xCount ? uniq : Array.from({ length: xCount }, (_, i) => uniq[Math.round((i / (xCount - 1)) * (uniq.length - 1))]);
    return { sx, sy, yt, xt, uniq, x0, x1, iw, ih };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, ranges, width, height, band, mobile]);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!geo) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    let best = 0;
    geo.uniq.forEach((u, i) => {
      if (Math.abs(geo.sx(u) - x) < Math.abs(geo.sx(geo.uniq[best]) - x)) best = i;
    });
    setHover(geo.uniq[best]);
  };

  const path = (pts: Point[]) => (geo ? pts.map((p, i) => `${i ? "L" : "M"}${geo.sx(p.x).toFixed(1)},${geo.sy(p.y).toFixed(1)}`).join("") : "");
  const hoverRows = hover == null ? [] : series.map((s) => ({ s, p: s.points.find((p) => p.x === hover) })).filter((r) => r.p);
  const hoverRanges = hover == null ? [] : ranges.map((r) => ({ r, lo: r.lo.find((p) => p.x === hover), hi: r.hi.find((p) => p.x === hover) })).filter((x) => x.lo && x.hi);

  return (
    <div className="chart" ref={ref} style={{ minHeight: height }}>
      {geo && (
        <svg width={width} height={height} role="img" aria-label={label} onPointerMove={onMove} onPointerDown={onMove}
          onPointerLeave={() => !mobile && setHover(null)}>
          {band && (
            <g className="chart-band">
              <rect x={pad.l} width={geo.iw} y={geo.sy(band.y1)} height={Math.max(0, geo.sy(band.y0) - geo.sy(band.y1))} />
              <text x={pad.l + 8} y={geo.sy(band.y1) + 14}>{band.label}</text>
            </g>
          )}
          {geo.yt.map((t) => (
            <g key={t} className="chart-grid">
              <line x1={pad.l} x2={width - pad.r} y1={geo.sy(t)} y2={geo.sy(t)} />
              <text x={pad.l - 8} y={geo.sy(t)} dy="0.32em" textAnchor="end">{yFormat(t)}</text>
            </g>
          ))}
          {geo.xt.map((t) => (
            <text key={t} className="chart-xlabel" x={geo.sx(t)} y={height - 8} textAnchor="middle">{xFormat(t)}</text>
          ))}
          {ranges.map((r) => (
            <path key={r.label} className="chart-range" style={{ fill: r.color }}
              d={`${path(r.hi)}${[...r.lo].reverse().map((p) => `L${geo.sx(p.x).toFixed(1)},${geo.sy(p.y).toFixed(1)}`).join("")}Z`} />
          ))}
          {series.map((s) => s.dots ? (
            <g key={s.label} className="chart-dots">
              {s.points.map((p) => <circle key={p.x} cx={geo.sx(p.x)} cy={geo.sy(p.y)} r={2.6} style={{ fill: s.color }} />)}
            </g>
          ) : (
            <g key={s.label} className="chart-series">
              {s.area && s.points.length > 1 && (
                <path d={`${path(s.points)}L${geo.sx(s.points[s.points.length - 1].x)},${pad.t + geo.ih}L${geo.sx(s.points[0].x)},${pad.t + geo.ih}Z`}
                  style={{ fill: s.color }} className="chart-area" />
              )}
              <path d={path(s.points)} style={{ stroke: s.color }} className={`chart-line${s.dashed ? " is-dashed" : ""}`} />
              {s.points.length < 40 && s.points.map((p) => <circle key={p.x} cx={geo.sx(p.x)} cy={geo.sy(p.y)} r={2.5} style={{ fill: s.color }} />)}
            </g>
          ))}
          {hover != null && (
            <g className="chart-cross">
              <line x1={geo.sx(hover)} x2={geo.sx(hover)} y1={pad.t} y2={pad.t + geo.ih} />
              {hoverRows.map(({ s, p }) => <circle key={s.label} cx={geo.sx(p!.x)} cy={geo.sy(p!.y)} r={4.5} style={{ stroke: s.color }} />)}
            </g>
          )}
        </svg>
      )}
      {geo && hover != null && (hoverRows.length > 0 || hoverRanges.length > 0) && (
        <div className="chart-tip" style={{ left: Math.min(Math.max(geo.sx(hover), 80), width - 80) }}>
          <strong className="num">{xFormat(hover)}</strong>
          {hoverRows.map(({ s, p }) => (
            <span key={s.label} className="num"><i style={{ background: s.color }} />{s.label}: {yFormat(p!.y)}</span>
          ))}
          {hoverRanges.map(({ r, lo, hi }) => (
            <span key={r.label} className="num"><i style={{ background: r.color, opacity: 0.4 }} />{r.label}: {yFormat(lo!.y)}–{yFormat(hi!.y)}</span>
          ))}
        </div>
      )}
      {series.length + ranges.length > 1 && (
        <ul className="chart-legend">
          {series.map((s) => <li key={s.label}><i style={{ background: s.color }} className={s.dashed ? "is-dashed" : s.dots ? "is-dot" : ""} />{s.label}</li>)}
          {ranges.map((r) => <li key={r.label}><i style={{ background: r.color }} className="is-range" />{r.label}</li>)}
        </ul>
      )}
      {xTitle && <p className="sr-only">{xTitle}</p>}
    </div>
  );
}

/** Horizontal stacked macro bar: protein / carbs / fat in their fixed colours, labelled. */
export function MacroBar({ protein, carbs, fat, compact }: { protein: number; carbs: number; fat: number; compact?: boolean }) {
  const kcal = protein * 4 + carbs * 4 + fat * 9 || 1;
  const parts = [
    { k: "Protein", v: protein, pct: (protein * 4) / kcal, c: "var(--protein)" },
    { k: "Carbs", v: carbs, pct: (carbs * 4) / kcal, c: "var(--carbs)" },
    { k: "Fat", v: fat, pct: (fat * 9) / kcal, c: "var(--fat)" },
  ];
  return (
    <div className={`macrobar${compact ? " is-compact" : ""}`}>
      <div className="macrobar-track" role="img" aria-label={parts.map((p) => `${p.k} ${Math.round(p.v)} g`).join(", ")}>
        {parts.map((p) => <span key={p.k} style={{ width: `${p.pct * 100}%`, background: p.c }} />)}
      </div>
      {!compact && (
        <ul className="macrobar-legend">
          {parts.map((p) => (
            <li key={p.k}><i style={{ background: p.c }} />{p.k} <strong className="num">{Math.round(p.v)} g</strong></li>
          ))}
        </ul>
      )}
    </div>
  );
}
