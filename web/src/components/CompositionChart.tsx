import type { Week } from "../lib/energyBalance";
import { useWidth } from "../lib/useWidth";

/** Stacked area: lean mass (bottom) and fat mass (top) per week, with a cursor at the current week. */
export default function CompositionChart({ weeks, cursor }: { weeks: Week[]; cursor: number }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const H = W < 480 ? 190 : 240, padL = 34, padR = 22, padB = 26, padT = 10;
  const maxW = Math.max(...weeks.map((w) => w.weightKg));
  const minLean = Math.min(...weeks.map((w) => w.leanKg));
  const yMin = Math.floor((minLean * 0.9) / 5) * 5;
  const yMax = Math.ceil((maxW * 1.02) / 5) * 5;
  const x = (i: number) => padL + (i / Math.max(weeks.length - 1, 1)) * (W - padL - padR);
  const y = (v: number) => padT + (1 - (v - yMin) / (yMax - yMin)) * (H - padT - padB);
  const area = (top: (w: Week) => number, bottom: (w: Week) => number) =>
    `M${weeks.map((w, i) => `${x(i)},${y(top(w))}`).join(" L")} L${[...weeks].reverse().map((w, i) => `${x(weeks.length - 1 - i)},${y(bottom(w))}`).join(" L")} Z`;
  const ticks = [yMin, (yMin + yMax) / 2, yMax].map((v) => Math.round(v));
  const cx = x(cursor);
  return (
    <div ref={ref}>
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: "block", maxWidth: "100%" }} role="img"
      aria-label={`Projected weight from ${weeks[0].weightKg.toFixed(1)} to ${weeks[weeks.length - 1].weightKg.toFixed(1)} kilograms`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--line)" />
          <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{t}</text>
        </g>
      ))}
      <path d={area((w) => w.leanKg, () => yMin)} fill="var(--lean)" opacity="0.85" />
      <path d={area((w) => w.weightKg, (w) => w.leanKg)} fill="var(--fat)" opacity="0.85" />
      {weeks.filter((_, i) => (i % Math.ceil(weeks.length / 6) === 0 && weeks.length - 1 - i >= Math.ceil(weeks.length / 12)) || i === weeks.length - 1).map((w) => (
        <text key={w.week} x={x(w.week)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">{w.week === 0 ? "Now" : `W${w.week}`}</text>
      ))}
      <line x1={cx} x2={cx} y1={padT} y2={H - padB} stroke="var(--ink)" strokeWidth="1.5" />
      <circle cx={cx} cy={y(weeks[cursor].weightKg)} r="4.5" fill="var(--ink)" />
    </svg>
    </div>
  );
}
