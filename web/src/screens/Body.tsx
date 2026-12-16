import { Info, Loader2 } from "lucide-react";
import { useState } from "react";
import BodyFigure from "../components/BodyFigure";
import Segmented from "../components/Segmented";
import Stepper from "../components/Stepper";
import TopBar, { type ScreenProps } from "../components/TopBar";
import { estimateBodyFat, type BodyFatResult } from "../lib/api";
import { bmi, bmiCategory, bodyFatBand, rfm, waistToHeight } from "../lib/body";
import type { Sex } from "../lib/energyBalance";
import { useProfile } from "../lib/profile";

export default function Body({ go }: ScreenProps) {
  const { profile: p, update } = useProfile();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BodyFatResult | null>(
    p.bodyFatPct != null ? { body_fat_pct: p.bodyFatPct, low: p.bodyFatLow ?? p.bodyFatPct - 3, high: p.bodyFatHigh ?? p.bodyFatPct + 3, method: "Saved estimate" } : null,
  );

  const preview = result?.body_fat_pct ?? Math.max(rfm(p.sex, p.heightCm, p.waistCm), 5);
  const fatKg = (p.weightKg * preview) / 100;
  const b = bmi(p.weightKg, p.heightCm);
  const cat = bmiCategory(b);
  const whtr = waistToHeight(p.waistCm, p.heightCm);
  const ageOk = p.age >= 18 && p.age <= 59;

  const change = (patch: Parameters<typeof update>[0]) => {
    update(patch);
    setResult(null);
  };

  async function run() {
    setBusy(true);
    const r = await estimateBodyFat({ sex: p.sex, age: p.age, height_cm: p.heightCm, weight_kg: p.weightKg, waist_cm: p.waistCm });
    setResult(r);
    update({ bodyFatPct: r.body_fat_pct, bodyFatLow: r.low, bodyFatHigh: r.high, saved: true });
    setBusy(false);
  }

  return (
    <div className="screen">
      <TopBar title="Body" go={go} />
      <div className="grid-2" style={{ alignItems: "start" }}>
        <section className="panel" aria-labelledby="m-title" style={{ display: "grid", gap: 16 }}>
          <h2 id="m-title" style={{ fontSize: "var(--t-lg)" }}>Your measurements</h2>
          <Segmented<Sex> label="Sex" value={p.sex} onChange={(sex) => change({ sex })}
            options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} />
          <div className="fields">
            <Stepper label="Age" unit="yrs" value={p.age} min={18} max={80} onChange={(age) => change({ age })} />
            <Stepper label="Height" unit="cm" value={p.heightCm} min={130} max={220} onChange={(heightCm) => change({ heightCm })} />
            <Stepper label="Weight" unit="kg" value={p.weightKg} min={35} max={250} step={0.5} onChange={(weightKg) => change({ weightKg })} />
            <Stepper label="Waist" unit="cm" value={p.waistCm} min={50} max={200} step={0.5} onChange={(waistCm) => change({ waistCm })} />
          </div>
          <p className="notice"><Info size={16} />Measure your waist at navel height after breathing out, tape level and snug.</p>
          <button className="btn btn-primary btn-block" onClick={run} disabled={busy}>
            {busy ? <><Loader2 size={18} className="spin" />Estimating</> : result ? "Estimate again" : "Estimate body fat"}
          </button>
          {!ageOk && <p className="small tone-warn">The model was trained on adults aged 18-59, so treat this estimate with extra caution.</p>}
        </section>

        <section className="panel" aria-labelledby="r-title" style={{ display: "grid", gap: 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(100px, 150px) 1fr", gap: 18, alignItems: "center" }}>
            <BodyFigure sex={p.sex} heightCm={p.heightCm} fatKg={fatKg} leanKg={p.weightKg - fatKg} />
            <div style={{ display: "grid", gap: 6 }}>
              <h2 id="r-title" className="visually-hidden">Results</h2>
              <span className="readout"><span className="label">Estimated body fat</span>
                <span className="value num" style={{ fontSize: "var(--t-3xl)" }}>{result ? result.body_fat_pct.toFixed(1) : "..."}<small>%</small></span>
              </span>
              {result ? (
                <>
                  <span className="small muted num">Likely between {result.low.toFixed(1)}% and {result.high.toFixed(1)}%</span>
                  <span className="pill pill-lean" style={{ justifySelf: "start" }}>{bodyFatBand(p.sex, result.body_fat_pct)}</span>
                </>
              ) : (
                <span className="small muted">Run the estimate to see your range.</span>
              )}
            </div>
          </div>

          <div className="readouts">
            <div className="readout"><span className="value num">{b.toFixed(1)}</span><span className={`label tone-${cat.tone}`}>BMI · {cat.label}</span></div>
            <div className="readout"><span className="value num">{whtr.toFixed(2)}</span><span className={`label ${whtr < 0.5 ? "tone-ok" : "tone-warn"}`}>Waist-to-height {whtr < 0.5 ? "· below 0.5" : "· above 0.5"}</span></div>
            <div className="readout"><span className="value num">{(p.weightKg - fatKg).toFixed(1)}<small>kg</small></span><span className="label">Lean mass</span></div>
          </div>
          {result && <p className="small muted">{result.offline ? "The prediction service is unreachable, so this uses the RFM formula." : result.method === "Saved estimate" ? "Saved on this device." : `Method: ${result.method}.`} An estimate, not a medical measurement.</p>}
          {result && <button className="btn btn-ghost" onClick={() => go("plan")}>Build a plan from this</button>}
        </section>
      </div>
    </div>
  );
}
