import { useId } from "react";
import type { Sex } from "../domain/energyBalance";

/**
 * A body silhouette drawn like a DXA scan: lean tissue in green, the fat layer in amber around it.
 * Shape is parametric: lean mass widens the frame, fat mass thickens the outer layer where each sex
 * tends to store it. It is an illustration of proportions, not a likeness.
 */
interface Props {
  sex: Sex;
  heightCm: number;
  fatKg: number;
  leanKg: number;
  className?: string;
  label?: string;
  /** faint outline of another body, e.g. where you start */
  ghost?: { fatKg: number; leanKg: number };
}

// [x half-width of the lean frame, y, fat weight male, fat weight female]
type P = [number, number, number, number];
const OUTER: P[] = [
  [7, 35, 0.15, 0.15], [24.5, 45, 0.25, 0.2], [22.5, 62, 0.6, 0.65], [18, 86, 1.1, 0.65], [20.5, 103, 0.75, 1.05],
  [19.5, 120, 0.65, 1.0], [13.2, 152, 0.25, 0.32], [12.6, 168, 0.3, 0.35], [7.4, 194, 0.06, 0.06], [9, 203, 0, 0],
];
const INNER: P[] = [
  [3, 203, 0, 0], [3.2, 192, 0.04, 0.04], [4.6, 168, 0.25, 0.3], [4.4, 150, 0.2, 0.28], [2.4, 124, 0.5, 0.7], [1, 112, 0.2, 0.2],
];

function geometry(sex: Sex, heightCm: number, fatKg: number, leanKg: number) {
  const h2 = (heightCm / 100) ** 2;
  const lmi = leanKg / h2;                       // lean-mass index, ~14-22
  const fmi = fatKg / h2;                        // fat-mass index, ~2-18
  const ref = sex === "male" ? 19 : 15.5;
  const leanScale = Math.min(Math.max(0.82 + ((lmi - ref) / ref) * 0.9, 0.8), 1.25) * (sex === "male" ? 1.03 : 0.97);
  const fatK = Math.min(Math.max((fmi - 2) * 1.75, 0.5), 28);
  const w = (p: P) => (sex === "male" ? p[2] : p[3]);
  const half = (withFat: boolean) => [
    ...OUTER.map((p) => [p[0] * leanScale + (withFat ? w(p) * fatK : 0.2), p[1]]),
    ...INNER.map((p) => [Math.max(p[0] * leanScale - (withFat ? w(p) * fatK * 0.35 : 0) + 0.4, 0.6), p[1]]),
  ];
  return { half, leanScale, fatK };
}

function closedPath(half: number[][], cx: number): string {
  const right = half.map(([x, y]) => [cx + x, y]);
  const left = [...half].reverse().map(([x, y]) => [cx - x, y]);
  const pts = [...right, ...left];
  // Catmull-Rom -> cubic Bezier, closed
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const t = 0.18;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    d += ` C${c1[0].toFixed(2)},${c1[1].toFixed(2)} ${c2[0].toFixed(2)},${c2[1].toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
  }
  return d + "Z";
}

function arm(cx: number, side: 1 | -1, leanScale: number, fat: number) {
  const sx = cx + side * (22.5 * leanScale + fat * 0.22);
  const up = 6.2 * leanScale + fat * 0.3;
  const lo = 4.2 * leanScale + fat * 0.12;
  const x1 = sx + side * 3, x2 = sx + side * (9 + fat * 0.25), x3 = sx + side * (11 + fat * 0.2);
  return `M${sx},46 C${x1 + side * up},50 ${x2 + side * up * 0.6},78 ${x2 + side * lo * 0.5},100 L${x3 + side * lo * 0.5},120
    C${x3},126 ${x3 - side * lo},126 ${x3 - side * lo * 1.3},120 L${x2 - side * lo * 1.2},100 C${x1 - side * 1},80 ${sx - side * 3},66 ${sx - side * 4},56 Z`;
}

export function BodyFigure({ sex, heightCm, fatKg, leanKg, className, label, ghost }: Props) {
  const id = useId().replace(/:/g, "");
  const cx = 60;
  const { half, leanScale, fatK } = geometry(sex, heightCm, fatKg, leanKg);
  const outer = closedPath(half(true), cx);
  const inner = closedPath(half(false), cx);
  const headR = 13.5;
  return (
    <svg viewBox="0 0 120 210" className={className} role="img" aria-label={label ?? "Body composition illustration"}>
      <defs>
        <linearGradient id={`fat${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--body-fat)" stopOpacity="0.75" />
          <stop offset="1" stopColor="var(--body-fat)" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id={`lean${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--body-lean)" stopOpacity="0.9" />
          <stop offset="1" stopColor="var(--body-lean)" />
        </linearGradient>
        <pattern id={`scan${id}`} width="4" height="2.2" patternUnits="userSpaceOnUse">
          <rect width="4" height="0.7" fill="var(--bg)" opacity="0.16" />
        </pattern>
      </defs>
      <g>
        <path d={arm(cx, 1, leanScale, fatK)} fill={`url(#fat${id})`} />
        <path d={arm(cx, -1, leanScale, fatK)} fill={`url(#fat${id})`} />
        <path d={arm(cx, 1, leanScale, 0)} fill={`url(#lean${id})`} transform={`translate(${-fatK * 0.18} 0)`} />
        <path d={arm(cx, -1, leanScale, 0)} fill={`url(#lean${id})`} transform={`translate(${fatK * 0.18} 0)`} />
        <circle cx={cx} cy={19} r={headR + Math.min(fatK * 0.12, 2)} fill={`url(#fat${id})`} />
        <circle cx={cx} cy={19} r={headR} fill={`url(#lean${id})`} />
        <path d={outer} fill={`url(#fat${id})`} />
        <path d={inner} fill={`url(#lean${id})`} />
        {ghost && (() => {
          const g = geometry(sex, heightCm, ghost.fatKg, ghost.leanKg);
          return (
            <g className="body-ghost" fill="none">
              <path d={closedPath(g.half(true), cx)} />
              <path d={arm(cx, 1, g.leanScale, g.fatK)} />
              <path d={arm(cx, -1, g.leanScale, g.fatK)} />
            </g>
          );
        })()}
        {/* scan lines only over the body, like a DXA image */}
        <g fill={`url(#scan${id})`}>
          <path d={arm(cx, 1, leanScale, fatK)} />
          <path d={arm(cx, -1, leanScale, fatK)} />
          <circle cx={cx} cy={19} r={headR + Math.min(fatK * 0.12, 2)} />
          <path d={outer} />
        </g>
      </g>
    </svg>
  );
}
