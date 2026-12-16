import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";

interface Props {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}

/** Large touch-friendly number input: tap +/- or type. Clamps to a safe range on blur. */
export default function Stepper({ label, value, unit, min, max, step = 1, onChange }: Props) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const commit = () => {
    const v = Number(text.replace(",", "."));
    const next = Number.isFinite(v) ? clamp(v) : value;
    onChange(next);
    setText(String(next));
  };
  return (
    <label className="field">
      <span>{label} <span style={{ fontWeight: 500 }}>({unit})</span></span>
      <div className="stepper">
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => onChange(clamp(value - step))}><Minus size={18} /></button>
        <input inputMode="decimal" value={text} aria-label={`${label} in ${unit}`} onChange={(e) => setText(e.target.value)} onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()} />
        <button type="button" aria-label={`Increase ${label}`} onClick={() => onChange(clamp(value + step))}><Plus size={18} /></button>
      </div>
    </label>
  );
}
