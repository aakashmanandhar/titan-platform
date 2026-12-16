import type { PowderSummary } from "../lib/data";

// The Titan Score drawn as its four weighted components, so the number is never a black box.
export const COMPONENTS = [
  { key: "score_protein_density", label: "Protein density", weight: 35, color: "var(--lean)" },
  { key: "score_protein_quality", label: "Protein quality", weight: 25, color: "color-mix(in srgb, var(--lean) 55%, var(--action))" },
  { key: "score_low_sugar", label: "Low sugar", weight: 15, color: "var(--fat)" },
  { key: "score_certification", label: "Certification", weight: 25, color: "var(--action)" },
] as const;

export default function ScoreBar({ p, height = 8 }: { p: PowderSummary; height?: number }) {
  return (
    <div style={{ display: "flex", gap: 2, height, borderRadius: height, overflow: "hidden", background: "var(--surface-2)" }}
      role="img" aria-label={`Titan Score ${p.titan_score} of 100`}>
      {COMPONENTS.map((c) => (
        <div key={c.key} style={{ flex: c.weight, background: "var(--surface-2)", position: "relative" }}>
          <div style={{ position: "absolute", inset: 0, width: `${Math.round((p[c.key] as number) * 100)}%`, background: c.color }} />
        </div>
      ))}
    </div>
  );
}

export function scoreTone(s: number) {
  return s >= 70 ? "var(--lean)" : s >= 50 ? "var(--fat)" : "var(--alert)";
}
