import { useState } from "react";
import type { PowderSummary } from "../lib/data";
import { PROTEIN_LABEL } from "../lib/format";
import { Badge, type Tone } from "./core";

// Product photos come from Open Food Facts at three sizes. Every image has fixed dimensions (no layout shift),
// loads lazily, and falls back to a branded monogram when the photo is missing or fails.

const OFF = "https://images.openfoodfacts.org/images/products/";

export function ProductImage({ img, name, size = 56, eager }: { img: string | null | undefined; name: string; size?: number; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  const mono = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "T";
  return (
    <span className="pframe" style={{ width: size, height: size }}>
      {img && !failed ? (
        <img
          src={`${OFF}${img}.200.jpg`}
          srcSet={`${OFF}${img}.100.jpg 100w, ${OFF}${img}.200.jpg 200w, ${OFF}${img}.400.jpg 400w`}
          sizes={`${size}px`}
          width={size}
          height={size}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="pframe-mono" style={{ fontSize: size * 0.34 }} aria-hidden="true">{mono}</span>
      )}
    </span>
  );
}

export function scoreBand(score: number): { label: string; tone: Tone } {
  if (score >= 75) return { label: "Excellent", tone: "good" };
  if (score >= 60) return { label: "Good", tone: "info" };
  if (score >= 45) return { label: "Fair", tone: "caution" };
  return { label: "Weak", tone: "risk" };
}

/** Score in a small bezel; the band is spelled out so meaning never depends on colour. */
export function Score({ value, size = 44, label = true }: { value: number; size?: number; label?: boolean }) {
  const band = scoreBand(value);
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <span className={`score tone-${band.tone}`} title={`Titan score ${value} of 100: ${band.label}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="score-track" />
        <circle cx={size / 2} cy={size / 2} r={r} className="score-bar" strokeDasharray={`${(value / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        <text x="50%" y="50%" dy="0.35em" textAnchor="middle" className="score-num" style={{ fontSize: size * 0.36 }}>{value}</text>
      </svg>
      {label && <span className="score-label">{band.label}</span>}
      <span className="sr-only">Titan score {value} of 100, {band.label}</span>
    </span>
  );
}

export function CertBadge({ status }: { status: PowderSummary["certification_status"] }) {
  if (status === "verified") return <Badge tone="good">Verified</Badge>;
  if (status === "label_claimed") return <Badge tone="info">Label claim</Badge>;
  return <Badge tone="neutral" icon={false}>Not certified</Badge>;
}

export const typeLabel = (t: string) => PROTEIN_LABEL[t] ?? t.replace(/_/g, " ");
